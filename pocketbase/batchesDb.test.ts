// 화면이 쓰는 전체 실행 데이터(src/lib/batchesDb.ts)를 진짜 PocketBase(훅 포함)에 붙여 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { EventSource } from 'eventsource'
import type PocketBase from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { projectBatch, startBatch, stopBatch, watchMyBatches } from '../src/lib/batchesDb.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const SITE = 'https://example.com'

describe('batchesDb', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let A: string
  let P: string
  let T: string

  /** A가 전체 실행 한 번을 직접 만들고 T의 결과를 status로 남긴 뒤 끝냄 */
  async function pastBatch(status: 'passed' | 'failed', startedAt: string) {
    const batch = await a.collection('batches').create({ project: P, requestedBy: A, status: 'running', testIds: [T], startedAt })
    await a.collection('runs').create({ project: P, test: T, batch: batch.id, requestedBy: A, title: 't', url: SITE, status, startedAt, durationSec: 1, stepCount: 1, steps: [], logs: [] })
    await a.collection('batches').update(batch.id, { status: 'done', endedAt: startedAt })
    return batch.id
  }

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    a.autoCancellation(false)
    b.autoCancellation(false)
    A = a.authStore.record!.id
    await a.collection('users').update(A, { name: '주인A' })
    P = (await a.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    const su = await server.superuser()
    await su.collection('projects').update(P, { 'members+': b.authStore.record!.id })
    T = (await a.collection('tests').create({ project: P, title: 't', url: SITE, steps: [{ id: 's1', type: 'goto', title: '열기', value: SITE }], createdBy: A, updatedBy: A })).id
    // A의 실행 프로그램이 살아 있다고 적어 둔다(훅이 A의 전체 실행을 넘겨받지 않게)
    await a.collection('runners').create({ user: A, lastSeenAt: new Date(Date.now() + 3600_000).toISOString(), ego: 'ego', claude: '', git: '', claudeMode: 'login', version: '0.1.0' })
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('가장 최근 전체 실행과 직전 비교를 읽는다', async () => {
    await pastBatch('passed', '2026-12-21T01:00:00.000Z')
    const second = await pastBatch('failed', '2026-12-21T02:00:00.000Z')
    const batch = await projectBatch(b, P)
    expect(batch).toMatchObject({ id: second, projectId: P, status: 'done', requestedBy: A, requestedByName: '주인A', testIds: [T] })
    expect(batch!.results).toEqual([expect.objectContaining({ testId: T, status: 'failed', prev: 'passed' })])
    expect(batch!.runIds).toHaveLength(1)
  })

  it('시작하면 전체 실행과 일감을 넣고, 돌고 있으면 다른 멤버는 거절된다', async () => {
    const id = await startBatch(a, { projectId: P, testIds: [T], fingerprints: { [T]: 'abcd1234' }, confirmDanger: false })
    const jobs = await a.collection('jobs').getFullList({ filter: `batch = "${id}"` })
    expect(jobs).toHaveLength(1)
    expect(jobs[0]).toMatchObject({ kind: 'batch', status: 'queued', input: { fingerprints: { [T]: 'abcd1234' }, confirmDanger: false } })
    await expect(startBatch(b, { projectId: P, testIds: [T], fingerprints: {}, confirmDanger: false })).rejects.toThrow('주인A 님이 전체 실행 중입니다.')
  })

  it('멈추면 전체 실행은 stopped, 일감은 cancelled', async () => {
    const running = await projectBatch(a, P)
    const ended: string[] = []
    const unwatch = await watchMyBatches(a, A, (x) => ended.push(`${x.id}:${x.status}`))
    await stopBatch(a, running!.id)
    expect((await a.collection('batches').getOne(running!.id)).status).toBe('stopped')
    expect((await a.collection('jobs').getFullList({ filter: `batch = "${running!.id}"` }))[0].status).toBe('cancelled')
    const deadline = Date.now() + 5000
    while (!ended.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50))
    await unwatch()
    expect(ended).toEqual([`${running!.id}:stopped`])
  })
})

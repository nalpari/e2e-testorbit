// 화면이 쓰는 실행 기록 읽기·구독(src/lib/runsDb.ts)과 실행 요청(src/lib/jobs.ts requestRun)을 진짜 PocketBase에 붙여 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { EventSource } from 'eventsource'
import PocketBase from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { requestRun } from '../src/lib/jobs.ts'
import { fileUrl, getRun, listTestRuns, watchRun, type PbFrame } from '../src/lib/runsDb.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const SITE = 'https://example.com'
const jpg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'f.jpg', { type: 'image/jpeg' })

describe('runsDb', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let A: string
  let P: string
  let T: string
  let runId: string
  let otherRun: string

  const newRun = (startedAt: string) =>
    a.collection('runs').create({ project: P, test: T, requestedBy: A, title: 't', url: SITE, status: 'running', startedAt, durationSec: 0, stepCount: 1, steps: [{ id: 's1', type: 'goto', title: '열기', value: SITE, action: 'goto ' + SITE }], logs: [] })

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    a.autoCancellation(false)
    b.autoCancellation(false)
    A = a.authStore.record!.id
    P = (await a.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    const su = await server.superuser()
    await su.collection('projects').update(P, { 'members+': b.authStore.record!.id })
    T = (await a.collection('tests').create({ project: P, title: 't', url: SITE, steps: [{ id: 's1', type: 'goto', title: '열기', value: SITE }], createdBy: A, updatedBy: A })).id
    runId = (await newRun('2026-12-21T03:00:00.000Z')).id
    otherRun = (await newRun('2026-12-21T04:00:00.000Z')).id
    for (const atSec of [0.2, 0.1]) await a.collection('frames').create({ run: runId, atSec, image: jpg() })
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('멤버가 실행 기록과 녹화 사진을 화면 모양으로 읽는다', async () => {
    const { run, frames, requestedBy, requestedByName } = await getRun(b, runId)
    expect(run).toMatchObject({ id: runId, projectId: P, testId: T, status: 'running', startedAt: '2026-12-21T03:00:00.000Z' })
    expect(run.steps[0].action).toBe('goto ' + SITE)
    expect(frames.map((f) => f.atSec)).toEqual([0.1, 0.2])
    expect(requestedBy).toBe(A)
    expect(requestedByName).toBe('a@test.local') // 이름이 없으면 이메일
    const token = await b.files.getToken()
    expect((await fetch(fileUrl(b, 'frames', frames[0].recordId, frames[0].file, token))).status).toBe(200)
  })

  it('보는 중에 새 사진이 오면 알려 주고, 다른 실행의 사진은 오지 않는다', async () => {
    const got: PbFrame[] = []
    const stop = await watchRun(b, runId, { run: () => {}, frame: (f) => got.push(f) })
    await a.collection('frames').create({ run: otherRun, atSec: 9, image: jpg() })
    await a.collection('frames').create({ run: runId, atSec: 0.3, image: jpg() })
    const deadline = Date.now() + 5000
    while (!got.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50))
    await new Promise((r) => setTimeout(r, 300))
    await stop()
    expect(got.map((f) => f.atSec)).toEqual([0.3])
  })

  it('테스트의 실행 기록은 최근 것부터', async () => {
    expect((await listTestRuns(b, T)).map((r) => r.id)).toEqual([otherRun, runId])
  })

  it('실행을 요청하면 실행 프로그램이 만든 기록 id를 돌려준다', async () => {
    const runner = new PocketBase(server.url)
    runner.autoCancellation(false)
    await runner.collection('users').authWithPassword('a@test.local', 'testpass1234')
    const unsub = await runner.collection('jobs').subscribe('*', (e) => {
      if (e.action === 'create') void runner.collection('jobs').update(e.record.id, { status: 'working', run: runId })
    })
    expect(await requestRun(a, { projectId: P, testId: T, fingerprint: 'abcd1234', confirmDanger: false })).toBe(runId)
    await unsub()
  })

  it('실행 프로그램이 거절하면 그 이유로 실패한다', async () => {
    const runner = new PocketBase(server.url)
    runner.autoCancellation(false)
    await runner.collection('users').authWithPassword('a@test.local', 'testpass1234')
    const unsub = await runner.collection('jobs').subscribe('*', (e) => {
      if (e.action === 'create') void runner.collection('jobs').update(e.record.id, { status: 'failed', error: '확인한 뒤 단계가 바뀌었습니다. 다시 눌러 주세요.' })
    })
    await expect(requestRun(a, { projectId: P, testId: T, fingerprint: 'x', confirmDanger: false })).rejects.toThrow('확인한 뒤 단계가 바뀌었습니다')
    await unsub()
  })
})

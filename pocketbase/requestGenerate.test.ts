// 웹 화면의 단계 만들기 요청(src/lib/jobs.ts)을 진짜 PocketBase에 붙여 확인한다.
// 실행 프로그램 대신 같은 회원의 다른 연결이 일감 상태를 직접 바꾼다. pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { EventSource } from 'eventsource'
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Step } from '../shared/steps.ts'
import { requestGenerate } from '../src/lib/jobs.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const goto: Step = { id: 's1', type: 'goto', title: '열기', value: 'https://example.com' }

describe('requestGenerate', () => {
  let server: TestPb
  let web: PocketBase
  let runner: PocketBase // 가짜 실행 프로그램(같은 회원)
  let P: string

  /** 가짜 실행 프로그램: 새 일감이 생기면 그 일감을 react로 처리한다 */
  async function fakeRunner(react: (job: RecordModel) => Promise<void>) {
    const unsub = await runner.collection('jobs').subscribe('*', (e) => {
      if (e.action === 'create') void react(e.record)
    })
    return unsub
  }

  beforeAll(async () => {
    server = await startTestPb()
    web = await signUp(server.url, 'a@test.local')
    web.autoCancellation(false)
    runner = new PocketBase(server.url)
    runner.autoCancellation(false)
    await runner.collection('users').authWithPassword('a@test.local', 'testpass1234')
    P = (await web.collection('projects').create({ name: 'P', url: 'https://example.com', owner: web.authStore.record!.id, members: [web.authStore.record!.id] })).id
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('결과가 오면 단계를 돌려준다', async () => {
    const unsub = await fakeRunner(async (job) => {
      await runner.collection('jobs').update(job.id, { status: 'working' })
      await runner.collection('jobs').update(job.id, { status: 'done', output: { steps: [goto] } })
    })
    expect(await requestGenerate(web, { projectId: P, url: 'https://example.com', goal: '열기' })).toEqual([goto])
    await unsub()
  })

  it('실패하면 이유를 오류로', async () => {
    const unsub = await fakeRunner(async (job) => {
      await runner.collection('jobs').update(job.id, { status: 'failed', error: 'Ego 없음' })
    })
    await expect(requestGenerate(web, { projectId: P, url: 'https://example.com', goal: '열기' })).rejects.toThrow('Ego 없음')
    await unsub()
  })

  it('취소하면 cancelled로 바꾸고 AbortError', async () => {
    let jobId = ''
    const unsub = await fakeRunner(async (job) => {
      jobId = job.id
      await runner.collection('jobs').update(job.id, { status: 'working' })
    })
    const ac = new AbortController()
    const p = requestGenerate(web, { projectId: P, url: 'https://example.com', goal: '열기' }, ac.signal)
    while (!jobId) await new Promise((r) => setTimeout(r, 50))
    ac.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    const su = await server.superuser()
    expect((await su.collection('jobs').getOne(jobId)).status).toBe('cancelled')
    await unsub()
  })
})

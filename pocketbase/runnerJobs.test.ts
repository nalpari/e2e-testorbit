// 실행 프로그램의 일감 처리(runner/jobs.ts)를 진짜 PocketBase(실시간 구독 포함)에 붙여 확인한다.
// 핸들러는 가짜라 Ego·Claude 없이 돈다. pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { EventSource } from 'eventsource'
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startJobWorker, type JobHandler } from '../runner/jobs.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

// Node에는 EventSource가 없다(실시간 구독에 필요)
;(globalThis as { EventSource?: unknown }).EventSource = EventSource

describe('startJobWorker', () => {
  let server: TestPb
  let a: PocketBase
  let web: PocketBase // 같은 회원의 웹 화면 쪽 연결
  let P: string
  let leftover: string
  let stop: () => Promise<void>
  let handler: JobHandler = async () => ({})

  const newJob = () => web.collection('jobs').create({ kind: 'generate', project: P, requestedBy: a.authStore.record!.id, status: 'queued', input: { url: 'https://example.com', goal: 'x' } })

  /** 일감이 조건을 만족할 때까지(최대 10초) 기다린다 */
  async function until(id: string, ok: (r: RecordModel) => boolean): Promise<RecordModel> {
    const deadline = Date.now() + 10_000
    for (;;) {
      const r = await web.collection('jobs').getOne(id)
      if (ok(r)) return r
      if (Date.now() > deadline) throw new Error(`기다리다 끝남: ${JSON.stringify(r)}`)
      await new Promise((res) => setTimeout(res, 100))
    }
  }

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local', 'testpass1234')
    a.autoCancellation(false)
    web = new PocketBase(server.url)
    await web.collection('users').authWithPassword('a@test.local', 'testpass1234')
    web.autoCancellation(false)
    P = (await web.collection('projects').create({ name: 'P', url: 'https://example.com', owner: a.authStore.record!.id, members: [a.authStore.record!.id] })).id
    // 실행 프로그램을 켜기 전에 작업 중이던 일감 하나(전에 꺼진 실행 프로그램이 남긴 것)
    leftover = (await newJob()).id
    await web.collection('jobs').update(leftover, { status: 'working' })
    stop = await startJobWorker(a, { generate: (job, signal) => handler(job, signal) })
  }, 30_000)

  afterAll(async () => {
    await stop?.()
    await server?.stop()
  })

  it('켜질 때 남은 일감을 정리한다', async () => {
    const r = await until(leftover, (x) => x.status === 'failed')
    expect(r.error).toBe('실행 프로그램이 다시 켜져서 이 작업이 중단됐습니다. 다시 눌러 주세요.')
  })

  it('일감을 받아 결과를 넣는다', async () => {
    handler = async () => ({ steps: [1] })
    const job = await newJob()
    const r = await until(job.id, (x) => x.status === 'done')
    expect(r.output).toEqual({ steps: [1] })
  })

  it('핸들러가 실패하면 이유를 적는다', async () => {
    handler = async () => {
      throw new Error('claude 없음')
    }
    const job = await newJob()
    const r = await until(job.id, (x) => x.status === 'failed')
    expect(r.error).toBe('claude 없음')
  })

  it('취소하면 핸들러의 signal이 끊기고 cancelled가 유지된다', async () => {
    let seen: AbortSignal | null = null
    handler = (_job, signal) =>
      new Promise((_res, rej) => {
        seen = signal
        signal.addEventListener('abort', () => rej(new Error('aborted')))
      })
    const job = await newJob()
    await until(job.id, (x) => x.status === 'working')
    await web.collection('jobs').update(job.id, { status: 'cancelled' })
    const deadline = Date.now() + 10_000
    while (!(seen as AbortSignal | null)?.aborted && Date.now() < deadline) await new Promise((res) => setTimeout(res, 50))
    expect((seen as AbortSignal | null)?.aborted).toBe(true)
    await new Promise((res) => setTimeout(res, 300)) // 실행 프로그램이 상태를 덮어쓰지 않는지 잠깐 본다
    expect((await web.collection('jobs').getOne(job.id)).status).toBe('cancelled')
  })

  it('한 번에 하나씩 처리한다', async () => {
    let active = 0
    let most = 0
    handler = async () => {
      active++
      most = Math.max(most, active)
      await new Promise((res) => setTimeout(res, 200))
      active--
      return {}
    }
    const [j1, j2] = await Promise.all([newJob(), newJob()])
    await until(j1.id, (x) => x.status === 'done')
    await until(j2.id, (x) => x.status === 'done')
    expect(most).toBe(1)
  })
})

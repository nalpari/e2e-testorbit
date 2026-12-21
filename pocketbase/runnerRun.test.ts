// 실행 프로그램의 테스트 실행(runner/run.ts)을 진짜 PocketBase에 붙여 확인한다.
// Ego 대신 가짜 launch가 로컬 수신기로 진행 이벤트를 보내고 사진 파일을 써 둔다. pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { mkdir, writeFile } from 'node:fs/promises'
import { EventSource } from 'eventsource'
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stepsFingerprint } from '../shared/fingerprint.ts'
import type { RunnerEvent } from '../shared/run.ts'
import type { Step } from '../shared/steps.ts'
import { startJobWorker } from '../runner/jobs.ts'
import { startReceiver, type Receiver } from '../runner/receiver.ts'
import { closeOrphanRuns, runJobHandler, type Launch } from '../runner/run.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const SITE = 'https://example.com'
const goto: Step = { id: 's1', type: 'goto', title: '열기', value: SITE }
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

type Cfg = Parameters<Launch>[0]
/** 가짜 Ego: 실행 스크립트(egoRun.ts)처럼 이벤트를 보낸다 */
const post = (cfg: Cfg, ev: RunnerEvent) =>
  fetch(cfg.post, { method: 'POST', headers: { 'content-type': 'application/json', 'x-runner-token': cfg.token }, body: JSON.stringify(ev) })
async function frames(cfg: Cfg, n: number) {
  await mkdir(`${cfg.dir}/frames`, { recursive: true })
  for (let i = 1; i <= n; i++) {
    const file = `f${String(i).padStart(5, '0')}.jpg`
    await writeFile(`${cfg.dir}/frames/${file}`, JPG)
    await post(cfg, { type: 'frame', frame: { atSec: i / 10, file, ptr: { x: 0.5, y: 0.5 } } })
  }
}
async function screenshot(cfg: Cfg) {
  await mkdir(`${cfg.dir}/screenshots`, { recursive: true })
  await writeFile(`${cfg.dir}/screenshots/1.png`, PNG)
}

describe('runJobHandler', () => {
  let server: TestPb
  let a: PocketBase
  let web: PocketBase
  let A: string
  let P: string
  let receiver: Receiver
  let stop: () => Promise<void>
  let launch: Launch = async () => {}

  const newTest = async (steps: Step[]) =>
    (await web.collection('tests').create({ project: P, title: 't', url: SITE, steps, createdBy: A, updatedBy: A })).id
  const runJob = (test: string, steps: Step[], extra: object = {}) =>
    web.collection('jobs').create({ kind: 'run', project: P, test, requestedBy: A, status: 'queued', input: { fingerprint: stepsFingerprint(steps), confirmDanger: false, ...extra } })
  async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean): Promise<T> {
    const deadline = Date.now() + 15_000
    for (;;) {
      const v = await read()
      if (ok(v)) return v
      if (Date.now() > deadline) throw new Error(`기다리다 끝남: ${JSON.stringify(v)}`)
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  const job = (id: string) => () => web.collection('jobs').getOne(id)
  const finished = (j: RecordModel) => ['done', 'failed', 'cancelled'].includes(j.status)

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    a.autoCancellation(false)
    A = a.authStore.record!.id
    web = new PocketBase(server.url)
    web.autoCancellation(false)
    await web.collection('users').authWithPassword('a@test.local', 'testpass1234')
    P = (await web.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    receiver = await startReceiver()
    stop = await startJobWorker(a, { run: runJobHandler(a, receiver, (cfg, signal) => launch(cfg, signal)) })
  }, 30_000)

  afterAll(async () => {
    await stop?.()
    await receiver?.stop()
    await server?.stop()
  })

  it('실행 기록을 만들고 일감에 잇고 결과를 남긴다', async () => {
    launch = async (cfg) => {
      await post(cfg, { type: 'step', index: 0, startSec: 0 })
      await frames(cfg, 3)
      await screenshot(cfg)
      await post(cfg, { type: 'step', index: 0, startSec: 0, durationSec: 0.5, result: 'passed', screenshot: '1.png' })
      await post(cfg, { type: 'end', durationSec: 0.6 })
    }
    const j = await until(job((await runJob(await newTest([goto]), [goto])).id), finished)
    expect(j.status).toBe('done')
    expect(j.output.runId).toBe(j.run)
    const run = await web.collection('runs').getOne(j.run)
    expect(run).toMatchObject({ status: 'passed', durationSec: 0.6, requestedBy: A })
    const fs = await web.collection('frames').getFullList({ filter: `run = "${run.id}"`, sort: 'atSec' })
    expect(fs.map((f) => f.atSec)).toEqual([0.1, 0.2, 0.3])
    expect(fs[0].ptr).toEqual({ x: 0.5, y: 0.5 }) // 마우스 위치(화면의 포인터·클릭 표시)
    expect(run.screenshots).toHaveLength(1)
    expect(run.steps[0].screenshot).toBe(run.screenshots[0])
  })

  it('사진을 다 올린 뒤 끝남으로 바꾼다', async () => {
    launch = async (cfg) => {
      await frames(cfg, 20)
      await post(cfg, { type: 'step', index: 0, startSec: 0, durationSec: 1, result: 'passed' })
      await post(cfg, { type: 'end', durationSec: 2 })
    }
    const j = await until(job((await runJob(await newTest([goto]), [goto])).id), (x) => !!x.run)
    const run = await until(() => web.collection('runs').getOne(j.run), (r) => r.status !== 'running')
    expect(run.status).toBe('passed')
    expect((await web.collection('frames').getFullList({ filter: `run = "${run.id}"` })).length).toBe(20)
  })

  it('실패하면 실패 정보와 스냅숏을 남긴다', async () => {
    launch = async (cfg) => {
      await writeFile(`${cfg.dir}/failure-snapshot.txt`, 'heading "Example Domain"', 'utf8')
      await post(cfg, { type: 'step', index: 0, startSec: 0, durationSec: 1, result: 'failed' })
      await post(cfg, { type: 'failure', failure: { stepId: 's1', message: '글자가 보이지 않습니다', snapshot: 'failure-snapshot.txt' } })
      await post(cfg, { type: 'end', durationSec: 1.2 })
    }
    const j = await until(job((await runJob(await newTest([goto]), [goto])).id), finished)
    const run = await web.collection('runs').getOne(j.run)
    expect(run.status).toBe('failed')
    expect(run.failure.message).toBe('글자가 보이지 않습니다')
    expect(run.failureSnapshot).toBeTruthy()
  })

  it('확인한 뒤 단계가 바뀌었으면 돌리지 않는다', async () => {
    const before = (await web.collection('runs').getFullList()).length
    const j = await until(job((await runJob(await newTest([goto]), [goto], { fingerprint: '00000000' })).id), finished)
    expect(j).toMatchObject({ status: 'failed', error: '확인한 뒤 단계가 바뀌었습니다. 다시 눌러 주세요.' })
    expect((await web.collection('runs').getFullList()).length).toBe(before)
  })

  it('위험 단어를 확인하지 않았으면 돌리지 않는다', async () => {
    const steps: Step[] = [goto, { id: 's2', type: 'click', title: '주문하기', target: 'text=주문하기' }]
    const j = await until(job((await runJob(await newTest(steps), steps)).id), finished)
    expect(j).toMatchObject({ status: 'failed', error: '위험할 수 있는 클릭 단계가 있어 확인이 필요합니다.' })
  })

  it('취소하면 Ego를 멈추고 실패로 남긴다', async () => {
    let seen: AbortSignal | null = null
    launch = (cfg, signal) =>
      new Promise((_res, rej) => {
        seen = signal
        void post(cfg, { type: 'step', index: 0, startSec: 0 })
        signal.addEventListener('abort', () => rej(new Error('killed')))
      })
    const created = await runJob(await newTest([goto]), [goto])
    const j = await until(job(created.id), (x) => !!x.run)
    await web.collection('jobs').update(created.id, { status: 'cancelled' })
    await until(async () => (seen as AbortSignal | null)?.aborted ?? false, (v) => v)
    const run = await until(() => web.collection('runs').getOne(j.run), (r) => r.status !== 'running')
    expect(run.status).toBe('failed')
    expect(run.logs.at(-1).text).toBe('사용자가 실행을 중단했습니다.')
    expect((await web.collection('jobs').getOne(created.id)).status).toBe('cancelled')
  })

  it('켜질 때 남은 실행 기록을 닫는다', async () => {
    const left = await web.collection('runs').create({ project: P, requestedBy: A, title: 't', url: SITE, status: 'running', startedAt: new Date().toISOString(), durationSec: 0, stepCount: 1, steps: [], logs: [] })
    expect(await closeOrphanRuns(a)).toBe(1)
    const r = await web.collection('runs').getOne(left.id)
    expect(r.status).toBe('failed')
    expect(r.logs.at(-1).text).toBe('실행 프로그램이 다시 켜져서 이 실행이 중단됐습니다.')
  })
})

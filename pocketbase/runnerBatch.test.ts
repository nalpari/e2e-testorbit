// 실행 프로그램의 전체 실행(runner/batch.ts)을 진짜 PocketBase에 붙여 확인한다.
// Ego 대신 가짜 launch가 로컬 수신기로 진행 이벤트를 보낸다. pocketbase.exe가 있어야 돈다(pnpm pb:get).
import { EventSource } from 'eventsource'
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stepsFingerprint } from '../shared/fingerprint.ts'
import type { RunnerEvent } from '../shared/run.ts'
import type { Step } from '../shared/steps.ts'
import { batchJobHandler, closeOrphanBatches } from '../runner/batch.ts'
import { startJobWorker } from '../runner/jobs.ts'
import { startReceiver, type Receiver } from '../runner/receiver.ts'
import type { Launch } from '../runner/run.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const SITE = 'https://example.com'
const goto = (title: string): Step => ({ id: 's1', type: 'goto', title, value: SITE })

type Cfg = Parameters<Launch>[0]
const post = (cfg: Cfg, ev: RunnerEvent) =>
  fetch(cfg.post, { method: 'POST', headers: { 'content-type': 'application/json', 'x-runner-token': cfg.token }, body: JSON.stringify(ev) })
/** 가짜 Ego: 단계 하나를 passed/failed로 끝낸다 */
const finish = async (cfg: Cfg, result: 'passed' | 'failed') => {
  await post(cfg, { type: 'step', index: 0, startSec: 0, durationSec: 0.2, result })
  await post(cfg, { type: 'end', durationSec: 0.3 })
}

describe('batchJobHandler', () => {
  let server: TestPb
  let a: PocketBase
  let web: PocketBase
  let A: string
  let P: string
  let receiver: Receiver
  let stop: () => Promise<void>
  let launch: Launch = async () => {}

  async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean): Promise<T> {
    const deadline = Date.now() + 20_000
    for (;;) {
      const v = await read()
      if (ok(v)) return v
      if (Date.now() > deadline) throw new Error(`기다리다 끝남: ${JSON.stringify(v)}`)
      await new Promise((r) => setTimeout(r, 100))
    }
  }

  /** 테스트 3개를 만들고 전체 실행을 시작한다. wrongFp에 든 테스트는 지문을 틀리게 넘긴다 */
  async function startBatch(wrongFp: number[] = []) {
    const tests: RecordModel[] = []
    for (const n of [1, 2, 3]) tests.push(await web.collection('tests').create({ project: P, title: `T${n}`, url: SITE, steps: [goto(`T${n}`)], createdBy: A, updatedBy: A }))
    const fingerprints = Object.fromEntries(tests.map((t, i) => [t.id, wrongFp.includes(i + 1) ? '00000000' : stepsFingerprint(t.steps)]))
    const batch = await web.collection('batches').create({ project: P, requestedBy: A, status: 'running', testIds: tests.map((t) => t.id), startedAt: new Date().toISOString() })
    const job = await web.collection('jobs').create({ kind: 'batch', project: P, batch: batch.id, requestedBy: A, status: 'queued', input: { fingerprints, confirmDanger: false } })
    return { tests, batch, job }
  }
  const runsOf = (batchId: string) => web.collection('runs').getFullList({ filter: `batch = "${batchId}"`, sort: 'startedAt' })

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    a.autoCancellation(false)
    A = a.authStore.record!.id
    web = new PocketBase(server.url)
    web.autoCancellation(false)
    await web.collection('users').authWithPassword('a@test.local', 'testpass1234')
    P = (await web.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    // 훅이 "소식 없는 전체 실행"으로 보지 않게 내 실행 프로그램이 살아 있다고 적어 둔다
    await web.collection('runners').create({ user: A, lastSeenAt: new Date(Date.now() + 3600_000).toISOString(), ego: 'ego', claude: '', git: '', claudeMode: 'login', version: '0.1.0' })
    receiver = await startReceiver()
    stop = await startJobWorker(a, { batch: batchJobHandler(a, receiver, (cfg, signal) => launch(cfg, signal)) })
  }, 30_000)

  afterAll(async () => {
    await stop?.()
    await receiver?.stop()
    await server?.stop()
  })

  it('순서대로 돌리고 실행 기록에 전체 실행을 단다', async () => {
    launch = (cfg) => finish(cfg, 'passed')
    const { tests, batch } = await startBatch()
    const b = await until(() => web.collection('batches').getOne(batch.id), (x) => x.status !== 'running')
    expect(b.status).toBe('done')
    expect(b.current).toBe('')
    expect(b.endedAt).toBeTruthy()
    const runs = await runsOf(batch.id)
    expect(runs.map((r) => r.test)).toEqual(tests.map((t) => t.id))
    expect(runs.every((r) => r.status === 'passed')).toBe(true)
  })

  it('실패해도 계속 돈다', async () => {
    let n = 0
    launch = (cfg) => finish(cfg, ++n === 2 ? 'failed' : 'passed')
    const { batch } = await startBatch()
    await until(() => web.collection('batches').getOne(batch.id), (x) => x.status !== 'running')
    expect((await runsOf(batch.id)).map((r) => r.status)).toEqual(['passed', 'failed', 'passed'])
  })

  it('바뀐 테스트는 건너뛴다', async () => {
    launch = (cfg) => finish(cfg, 'passed')
    const { tests, batch } = await startBatch([2])
    const b = await until(() => web.collection('batches').getOne(batch.id), (x) => x.status !== 'running')
    expect(b.status).toBe('done')
    expect((await runsOf(batch.id)).map((r) => r.test)).toEqual([tests[0].id, tests[2].id])
  })

  it('멈추면 지금 실행을 끝내고 다음으로 가지 않는다', async () => {
    launch = (_cfg, signal) => new Promise((_res, rej) => signal.addEventListener('abort', () => rej(new Error('killed'))))
    const { batch, job } = await startBatch()
    await until(() => runsOf(batch.id), (r) => r.length === 1)
    await web.collection('batches').update(batch.id, { status: 'stopped' })
    await web.collection('jobs').update(job.id, { status: 'cancelled' })
    const runs = await until(() => runsOf(batch.id), (r) => r.length === 1 && r[0].status !== 'running')
    expect(runs[0].status).toBe('failed')
    expect(runs[0].logs.at(-1).text).toBe('사용자가 실행을 중단했습니다.')
    await new Promise((r) => setTimeout(r, 800)) // 다음 테스트로 가지 않는지 잠깐 본다
    expect((await runsOf(batch.id)).length).toBe(1)
    expect((await web.collection('batches').getOne(batch.id)).status).toBe('stopped')
  })

  it('켜질 때 남은 전체 실행을 닫는다', async () => {
    const left = await web.collection('batches').create({ project: P, requestedBy: A, status: 'running', testIds: [], startedAt: new Date().toISOString() })
    expect(await closeOrphanBatches(a)).toBe(1)
    expect((await web.collection('batches').getOne(left.id)).status).toBe('stopped')
  })
})

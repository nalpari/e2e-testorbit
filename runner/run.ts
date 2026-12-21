// run 일감: 테스트 하나를 Ego로 돌리고 진행·녹화 사진·스크린샷·결과를 PocketBase(runs, frames)에 올린다.
// 순서: 단계를 다시 읽어 검사 → 실행 기록 만들기 → Ego 실행 스크립트 띄우기 → 이벤트 반영(사진은 줄 세워 한 장씩) → 다 올린 뒤 끝남.
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import { stepsFingerprint } from '../shared/fingerprint.ts'
import { withSetup } from '../shared/project.ts'
import type { LogLine, RunFailure, RunnerEvent, RunStep } from '../shared/run.ts'
import { describeStep, findDangerWords, type Step } from '../shared/steps.ts'
import { killOnAbort, runEgoScript, waitForExit } from './ego.ts'
import type { JobHandler } from './jobs.ts'
import type { Receiver } from './receiver.ts'

export const CHANGED = '확인한 뒤 단계가 바뀌었습니다. 다시 눌러 주세요.'
export const NEEDS_CONFIRM = '위험할 수 있는 클릭 단계가 있어 확인이 필요합니다.'
const STOPPED_BY_USER = '사용자가 실행을 중단했습니다.'
const ORPHAN = '실행 프로그램이 다시 켜져서 이 실행이 중단됐습니다.'
const SAVE_MS = 500

/** Ego 실행 스크립트 띄우기. signal이 끊기면 프로세스 트리를 끝낸다. 테스트는 가짜를 넣는다 */
export type Launch = (cfg: { runId: string; dir: string; post: string; token: string }, signal: AbortSignal) => Promise<void>

export const egoLaunch: Launch = async (cfg, signal) => {
  const child = runEgoScript(join(import.meta.dirname, 'egoRun.ts'), cfg)
  killOnAbort(child, signal)
  await waitForExit(child)
}

/** 실행 중인 기록 하나: 이벤트를 받아 상태를 고치고, 0.5초마다 저장하고, 파일은 줄 세워 한 장씩 올린다 */
class LiveRun {
  steps: RunStep[]
  logs: LogLine[] = []
  failure: RunFailure | undefined
  durationSec = 0
  ended = false
  private uploads: Promise<unknown> = Promise.resolve()
  private timer: ReturnType<typeof setTimeout> | null = null
  private knownShots = new Set<string>()
  private pb: PocketBase
  private id: string
  private dir: string

  constructor(pb: PocketBase, id: string, dir: string, steps: RunStep[]) {
    this.pb = pb
    this.id = id
    this.dir = dir
    this.steps = steps
  }

  private queue(work: () => Promise<unknown>) {
    this.uploads = this.uploads.then(work).catch((e: Error) => console.error(`실행 ${this.id}: 올리지 못했습니다: ${e.message}`))
  }

  private scheduleSave() {
    this.timer ??= setTimeout(() => {
      this.timer = null
      void this.pb
        .collection('runs')
        .update(this.id, { steps: this.steps, logs: this.logs, failure: this.failure ?? null })
        .catch((e: Error) => console.error(`실행 ${this.id}: 진행을 저장하지 못했습니다: ${e.message}`))
    }, SAVE_MS)
  }

  private file(path: string, name: string, type: string) {
    return readFile(join(this.dir, path)).then((buf) => new File([buf], name, { type }))
  }

  apply(ev: RunnerEvent) {
    switch (ev.type) {
      case 'frame': {
        const { atSec, file, ptr } = ev.frame
        this.queue(async () => this.pb.collection('frames').create({ run: this.id, atSec, ptr: ptr ?? null, image: await this.file(`frames/${file}`, file, 'image/jpeg') }))
        return
      }
      case 'log':
        this.logs.push(ev.line)
        break
      case 'step': {
        const step = this.steps[ev.index]
        if (!step) return
        Object.assign(step, { startSec: ev.startSec, durationSec: ev.durationSec, result: ev.result })
        if (ev.screenshot) {
          const shot = ev.screenshot
          // PocketBase가 파일 이름 뒤에 글자를 붙이므로, 올린 뒤 새로 생긴 이름을 그 단계에 적는다
          this.queue(async () => {
            const rec = await this.pb.collection('runs').update(this.id, { 'screenshots+': await this.file(`screenshots/${shot}`, shot, 'image/png') })
            const stored = (rec.screenshots as string[]).find((n) => !this.knownShots.has(n))
            for (const n of rec.screenshots as string[]) this.knownShots.add(n)
            if (stored) step.screenshot = stored
            this.scheduleSave()
          })
        }
        break
      }
      case 'failure': {
        const { snapshot, ...failure } = ev.failure
        this.failure = failure
        if (snapshot) {
          this.queue(async () => {
            const rec = await this.pb.collection('runs').update(this.id, { failureSnapshot: await this.file(snapshot, snapshot, 'text/plain') })
            this.failure = { ...failure, snapshot: rec.failureSnapshot as string }
            this.scheduleSave()
          })
        }
        break
      }
      case 'end':
        this.durationSec = ev.durationSec
        this.ended = true
        break
    }
    this.scheduleSave()
  }

  log(level: LogLine['level'], text: string) {
    this.logs.push({ atSec: this.durationSec, level, text })
  }

  /** 남은 파일을 다 올린 뒤 마지막 상태를 저장한다 */
  async finish() {
    await this.uploads
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const passed = this.steps.length > 0 && this.steps.every((s) => s.result === 'passed')
    await this.pb.collection('runs').update(this.id, {
      steps: this.steps,
      logs: this.logs,
      failure: this.failure ?? null,
      durationSec: this.durationSec,
      status: passed ? 'passed' : 'failed',
    })
  }
}

/**
 * 테스트 하나 실행. 단계를 다시 읽어 검사 → 실행 기록 만들기 → Ego → 이벤트 반영 → 다 올린 뒤 끝남. 실행 기록 id를 돌려준다.
 * 테스트 하나 실행 일감(runJobHandler)과 전체 실행(runner/batch.ts)이 같이 쓴다
 */
export async function runTest(
  pb: PocketBase,
  receiver: Receiver,
  launch: Launch,
  input: { jobId?: string; projectId: string; testId: string; batchId?: string; fingerprint: string; confirmDanger: boolean },
  signal: AbortSignal,
): Promise<string> {
  // 1) 단계를 PocketBase에서 다시 읽어 검사한다(누른 뒤 다른 멤버가 고쳤을 수 있다)
  const [test, project] = await Promise.all([pb.collection('tests').getOne(input.testId), pb.collection('projects').getOne(input.projectId)])
  const setup = Array.isArray(project.setupSteps) && project.setupSteps.length ? (project.setupSteps as Step[]) : undefined
  const steps = withSetup(setup, test.steps as Step[])
  if (stepsFingerprint(steps) !== input.fingerprint) throw new Error(CHANGED)
  if (findDangerWords(steps).length && !input.confirmDanger) throw new Error(NEEDS_CONFIRM)

  // 2) 실행 기록을 만들고 일감에 잇는다(화면이 이 id로 실행 화면을 연다)
  const runSteps: RunStep[] = steps.map((s) => ({ ...s, action: describeStep(s) }))
  const run = await pb.collection('runs').create({
    project: input.projectId,
    test: input.testId,
    requestedBy: pb.authStore.record!.id,
    ...(input.batchId ? { batch: input.batchId } : {}),
    title: test.title,
    url: test.url,
    status: 'running',
    startedAt: new Date().toISOString(),
    durationSec: 0,
    stepCount: steps.length,
    steps: runSteps,
    logs: [],
  })
  if (input.jobId) await pb.collection('jobs').update(input.jobId, { run: run.id })

  // 3) Ego 실행 스크립트를 띄우고 이벤트를 받는다
  const dir = join(tmpdir(), `testorbit-run-${run.id}`)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'input.json'), JSON.stringify({ url: test.url, steps }), 'utf8')
  const live = new LiveRun(pb, run.id, dir, runSteps)
  const route = receiver.open(run.id, (ev) => live.apply(ev))
  try {
    await launch({ runId: run.id, dir: dir.replaceAll('\\', '/'), post: route.post, token: route.token }, signal)
    if (signal.aborted) live.log('error', STOPPED_BY_USER)
  } catch (e) {
    if (!live.ended) live.log('error', signal.aborted ? STOPPED_BY_USER : `Ego 실행이 비정상 종료되었습니다: ${(e as Error).message}`)
  } finally {
    route.close()
  }

  // 4) 남은 사진을 다 올린 뒤 끝남으로
  await live.finish()
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  return run.id
}

/** run 일감: 테스트 하나 실행 */
export function runJobHandler(pb: PocketBase, receiver: Receiver, launch: Launch = egoLaunch): JobHandler {
  return async (job: RecordModel, signal: AbortSignal) => {
    const input = (job.input ?? {}) as { fingerprint?: string; confirmDanger?: boolean }
    const runId = await runTest(pb, receiver, launch, { jobId: job.id, projectId: job.project, testId: job.test, fingerprint: input.fingerprint ?? '', confirmDanger: input.confirmDanger === true }, signal)
    return { runId }
  }
}

/**
 * 실행 프로그램이 켜질 때: 10분 넘게 남은 임시 실행 폴더(testorbit-run-*)를 지운다. 지운 수를 돌려준다.
 * 멈추기를 누른 순간 Ego가 스크린샷을 쓰고 있으면, 실행 프로그램이 폴더를 지운 직후에 그 사진이 폴더를 다시 만들 수 있다
 */
export async function removeOldRunDirs(root = tmpdir(), olderThanMs = 10 * 60_000): Promise<number> {
  let removed = 0
  for (const name of await readdir(root).catch(() => [] as string[])) {
    if (!name.startsWith('testorbit-run-')) continue
    const dir = join(root, name)
    const info = await stat(dir).catch(() => null)
    if (!info?.isDirectory() || Date.now() - info.mtimeMs < olderThanMs) continue
    await rm(dir, { recursive: true, force: true })
    removed++
  }
  return removed
}

/** 실행 프로그램이 켜질 때: 내가 돌리다 남은 "실행 중" 기록을 실패로 닫는다. 닫은 수를 돌려준다 */
export async function closeOrphanRuns(pb: PocketBase): Promise<number> {
  const me = pb.authStore.record!.id
  const left = await pb.collection('runs').getFullList({ filter: pb.filter('requestedBy = {:me} && status = "running"', { me }) })
  for (const r of left) {
    const logs = [...((r.logs as LogLine[]) ?? []), { atSec: r.durationSec ?? 0, level: 'error', text: ORPHAN }]
    await pb.collection('runs').update(r.id, { status: 'failed', logs })
  }
  return left.length
}

// 실행 관리: 한 번에 하나만 실행하고, 진행 이벤트를 기록(data/runs/<id>/run.json)과 SSE 구독자에게 반영한다.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Frame, RunnerEvent, RunRecord } from '../shared/run.ts'
import { describeStep, type Step } from '../shared/steps.ts'
import { runEgoScript, waitForExit } from '../runner/ego.ts'

// 데스크톱 앱은 TESTORBIT_DATA로 사용자 폴더(AppData)를 넘긴다. 없으면 저장소 안 data/
export const DATA_DIR = process.env.TESTORBIT_DATA || join(import.meta.dirname, '..', 'data')
export const RUNS_DIR = join(DATA_DIR, 'runs')

export type Listener = (event: 'run' | 'frame', data: RunRecord | Frame) => void

interface Current {
  record: RunRecord
  token: string
  listeners: Set<Listener>
  /** 끝나면(저장까지 마친 뒤) 풀린다 */
  done: Promise<void>
  stop?: () => void
  stopped?: boolean
}
let current: Current | null = null

export const isBusy = () => current !== null
export const currentRun = (id: string) => (current?.record.id === id ? current : null)

const runDir = (id: string) => join(RUNS_DIR, id)
export const saveRun = (r: RunRecord) => writeFile(join(runDir(r.id), 'run.json'), JSON.stringify(r, null, 2), 'utf8')

function broadcast(event: 'run' | 'frame', data: RunRecord | Frame) {
  for (const l of current?.listeners ?? []) l(event, data)
}

/** 새 실행 id. 예: 20261215-104233-a1b2 (정렬하면 시간순) */
function newRunId() {
  const d = new Date(Date.now() + 9 * 3600_000).toISOString() // 한국 시간 기준 날짜
  return `${d.slice(0, 10).replaceAll('-', '')}-${d.slice(11, 19).replaceAll(':', '')}-${randomUUID().slice(0, 4)}`
}

export async function startRun(input: { title: string; url: string; steps: Step[]; projectId?: string; testId?: string; batchId?: string }, port: number): Promise<RunRecord> {
  if (current) throw new Error('busy')
  const id = newRunId()
  const record: RunRecord = {
    id,
    title: input.title,
    url: input.url,
    projectId: input.projectId,
    testId: input.testId,
    batchId: input.batchId,
    status: 'running',
    startedAt: new Date().toISOString(),
    durationSec: 0,
    stepCount: input.steps.length,
    steps: input.steps.map((s) => ({ ...s, action: describeStep(s) })),
    logs: [],
    frames: [],
  }
  const run: Current = { record, token: randomUUID(), listeners: new Set(), done: Promise.resolve() }
  current = run
  await mkdir(runDir(id), { recursive: true })
  await writeFile(join(runDir(id), 'input.json'), JSON.stringify({ url: input.url, steps: input.steps }), 'utf8')
  await saveRun(record)

  const child = runEgoScript(join(import.meta.dirname, '..', 'runner', 'egoRun.ts'), {
    runId: id,
    dir: runDir(id).replaceAll('\\', '/'),
    post: `http://127.0.0.1:${port}/internal/runs/${id}/events`,
    token: run.token,
  })
  run.stop = () => child.kill()
  run.done = waitForExit(child)
    .catch((e: Error) => {
      if (record.status === 'running') {
        record.logs.push({ atSec: record.durationSec, level: 'error', text: run.stopped ? '사용자가 실행을 중단했습니다.' : `Ego 실행이 비정상 종료되었습니다: ${e.message}` })
      }
    })
    .finally(async () => {
      if (record.status === 'running') finish(record)
      await saveRun(record)
      broadcast('run', record)
      current = null
    })
  return record
}

/** 실행이 끝나고 기록이 저장될 때까지 기다린다 */
export const waitForRun = (id: string) => currentRun(id)?.done ?? Promise.resolve()

/** 지금 돌고 있는 실행을 중단한다. 없으면 false */
export function stopRun() {
  if (!current?.stop) return false
  current.stopped = true
  current.stop()
  return true
}

function finish(record: RunRecord) {
  record.status = record.steps.every((s) => s.result === 'passed') ? 'passed' : 'failed'
}

/** runner.ts 가 보낸 이벤트 하나를 기록에 반영한다. 토큰이 틀리면 false */
export function applyEvent(id: string, token: string, ev: RunnerEvent): boolean {
  const run = currentRun(id)
  if (!run || run.token !== token) return false
  const r = run.record
  switch (ev.type) {
    case 'frame':
      r.frames.push(ev.frame)
      broadcast('frame', ev.frame)
      return true
    case 'log':
      r.logs.push(ev.line)
      break
    case 'step': {
      const step = r.steps[ev.index]
      if (!step) return true
      Object.assign(step, { startSec: ev.startSec, durationSec: ev.durationSec, result: ev.result, screenshot: ev.screenshot })
      break
    }
    case 'failure':
      r.failure = ev.failure
      break
    case 'end':
      r.durationSec = ev.durationSec
      finish(r)
      break
  }
  if (ev.type !== 'log') void saveRun(r)
  broadcast('run', r)
  return true
}

export async function readRun(id: string): Promise<RunRecord | null> {
  const live = currentRun(id)
  if (live) return live.record
  try {
    const r = JSON.parse(await readFile(join(runDir(id), 'run.json'), 'utf8')) as RunRecord
    if (r.status === 'running') r.status = 'failed' // 서버가 실행 도중 꺼진 기록
    return r
  } catch {
    return null
  }
}

export async function listRuns() {
  const ids = await readdir(RUNS_DIR).catch(() => [] as string[])
  const runs = await Promise.all(ids.map(readRun))
  return runs
    .filter((r): r is RunRecord => r !== null)
    .map(({ steps: _s, logs: _l, frames: _f, failure: _x, analysis: _a, ...summary }) => summary)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

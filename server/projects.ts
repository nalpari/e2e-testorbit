// 프로젝트·테스트 저장(data/projects.json)과 전체 실행(data/batches.json).
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { reorderedTests, retargetTests, withSetup, type BatchRecord, type BatchResult, type Project, type ProjectView, type SourceRepo, type TestCase } from '../shared/project.ts'
import type { Step } from '../shared/steps.ts'
import { DATA_DIR, isBusy, listRuns, readRun, saveRun, startRun, stopRun, waitForRun } from './runs.ts'

const PROJECTS_FILE = join(DATA_DIR, 'projects.json')
const BATCHES_FILE = join(DATA_DIR, 'batches.json')

let projects: Project[] = []
let batches: BatchRecord[] = []

const now = () => new Date().toISOString()
const newId = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`
const saveProjects = () => writeFile(PROJECTS_FILE, JSON.stringify(projects, null, 2), 'utf8')
const saveBatches = () => writeFile(BATCHES_FILE, JSON.stringify(batches, null, 2), 'utf8')

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch {
    return null
  }
}

/** 서버 시작 때 한 번. 프로젝트 파일이 아직 없으면 기존 실행 기록을 주소별 프로젝트로 묶는다 */
export async function loadProjects() {
  await mkdir(DATA_DIR, { recursive: true })
  batches = (await readJson<BatchRecord[]>(BATCHES_FILE)) ?? []
  for (const b of batches) if (b.status === 'running') b.status = 'stopped' // 서버가 전체 실행 도중 꺼진 묶음
  const saved = await readJson<Project[]>(PROJECTS_FILE)
  if (saved) {
    projects = saved
    return
  }
  projects = []
  for (const summary of await listRuns()) {
    const run = await readRun(summary.id)
    if (!run) continue
    let project = projects.find((p) => p.url === run.url)
    if (!project) {
      project = { id: newId('p'), name: new URL(run.url).host, url: run.url, createdAt: run.startedAt, tests: [] }
      projects.push(project)
    }
    let test = project.tests.find((t) => t.title === run.title)
    if (!test) {
      const steps: Step[] = run.steps.map(({ id, type, title, target, value }) => ({ id, type, title, target, value }))
      test = { id: newId('t'), title: run.title, url: run.url, steps, createdAt: run.startedAt, updatedAt: run.startedAt }
      project.tests.push(test)
    }
    run.projectId = project.id
    run.testId = test.id
    await saveRun(run)
  }
  await saveProjects()
}

export const getProject = (id: string) => projects.find((p) => p.id === id) ?? null
export const getTest = (project: Project, id: string) => project.tests.find((t) => t.id === id) ?? null

/** 프로젝트에 테스트별 마지막 실행과 최근 전체 실행 결과(직전 전체 실행의 결과를 prev로)를 붙인다 */
async function view(project: Project): Promise<ProjectView> {
  const runs = await listRuns() // 최근 순
  const mine = batches.filter((b) => b.projectId === project.id)
  const batch = mine.at(-1)
  const resultsOf = (b: BatchRecord): BatchResult[] =>
    b.runIds.flatMap((id) => {
      const r = runs.find((x) => x.id === id)
      return r?.testId ? [{ testId: r.testId, runId: r.id, status: r.status }] : []
    })
  const prev = mine.length > 1 ? resultsOf(mine.at(-2)!) : []
  return {
    ...project,
    tests: project.tests.map((t) => {
      const last = runs.find((r) => r.testId === t.id)
      return { ...t, lastRun: last && { id: last.id, status: last.status, startedAt: last.startedAt, durationSec: last.durationSec } }
    }),
    batch: batch && {
      ...batch,
      results: resultsOf(batch).map((r) => ({ ...r, prev: prev.find((p) => p.testId === r.testId)?.status })),
    },
  }
}

export const listProjectViews = () => Promise.all(projects.map(view))
export async function projectView(id: string) {
  const p = getProject(id)
  return p ? view(p) : null
}

export async function createProject(input: { name: string; url: string; sourceDir?: string; sourceRepo?: SourceRepo }) {
  const p: Project = { id: newId('p'), name: input.name, url: input.url, createdAt: now(), tests: [] }
  if (input.sourceRepo) p.sourceRepo = input.sourceRepo
  else if (input.sourceDir) p.sourceDir = input.sourceDir
  projects.push(p)
  await saveProjects()
  return p
}

/**
 * 주소가 바뀌면 테스트와 공통 시작 단계의 주소도 따라간다. 바뀐 테스트 수를 돌려준다.
 * sourceDir·sourceRepo는 null이면 지우고, 하나를 정하면 다른 하나는 지운다. setupSteps가 빈 배열이면 지운다
 */
export async function updateProject(p: Project, patch: { name?: string; url?: string; sourceDir?: string | null; sourceRepo?: SourceRepo | null; setupSteps?: Step[] }) {
  let retargeted = 0
  if (patch.name) p.name = patch.name
  if (patch.setupSteps) {
    if (patch.setupSteps.length) p.setupSteps = patch.setupSteps
    else delete p.setupSteps
  }
  if (patch.url && patch.url !== p.url) {
    retargeted = retargetTests(p.tests, p.url, patch.url)
    if (p.setupSteps) retargetTests([{ url: '', steps: p.setupSteps } as unknown as TestCase], p.url, patch.url)
    p.url = patch.url
  }
  if (patch.sourceDir === null) delete p.sourceDir
  else if (patch.sourceDir) {
    p.sourceDir = patch.sourceDir
    delete p.sourceRepo
  }
  if (patch.sourceRepo === null) delete p.sourceRepo
  else if (patch.sourceRepo) {
    p.sourceRepo = patch.sourceRepo
    delete p.sourceDir
  }
  await saveProjects()
  return retargeted
}

/** 전체 실행 차례이기도 한 테스트 순서. ids가 순열이 아니면 false */
export async function reorderTests(p: Project, ids: string[]) {
  const next = reorderedTests(p.tests, ids)
  if (!next) return false
  p.tests = next
  await saveProjects()
  return true
}

export async function deleteProject(p: Project) {
  projects = projects.filter((x) => x !== p)
  await saveProjects()
}

export async function createTest(p: Project, input: { title: string; url: string; steps: Step[] }) {
  const t: TestCase = { id: newId('t'), ...input, createdAt: now(), updatedAt: now() }
  p.tests.push(t)
  await saveProjects()
  return t
}

export async function updateTest(t: TestCase, input: { title: string; url: string; steps: Step[] }) {
  Object.assign(t, input, { updatedAt: now() })
  await saveProjects()
}

export async function deleteTest(p: Project, t: TestCase) {
  p.tests = p.tests.filter((x) => x !== t)
  await saveProjects()
}

export const runTest = (p: Project, t: TestCase, port: number, batchId?: string) =>
  startRun({ title: t.title, url: t.url, steps: withSetup(p.setupSteps, t.steps), projectId: p.id, testId: t.id, batchId }, port)

export const currentBatch = () => batches.find((b) => b.status === 'running') ?? null

/** 프로젝트의 테스트를 순서대로 하나씩 돌린다. 실패해도 다음으로 넘어가고, 중단하면 남은 테스트는 건너뛴다 */
export async function startBatch(p: Project, port: number) {
  if (isBusy() || currentBatch()) throw new Error('busy')
  const b: BatchRecord = { id: newId('b'), projectId: p.id, startedAt: now(), status: 'running', testIds: p.tests.map((t) => t.id), runIds: [] }
  batches.push(b)
  await saveBatches()
  void (async () => {
    for (const testId of b.testIds) {
      if (b.status !== 'running') break
      const t = getTest(p, testId)
      if (!t) continue
      b.current = testId
      const run = await runTest(p, t, port, b.id).catch(() => null)
      if (!run) continue
      b.runIds.push(run.id)
      await saveBatches()
      await waitForRun(run.id)
    }
    if (b.status === 'running') b.status = 'done'
    b.current = undefined
    b.endedAt = now()
    await saveBatches()
  })()
  return b
}

export async function stopBatch() {
  const b = currentBatch()
  if (!b) return false
  b.status = 'stopped'
  stopRun()
  await saveBatches()
  return true
}

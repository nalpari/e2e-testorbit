// TestOrbit 로컬 서버. 실행: pnpm server (node가 TypeScript를 바로 실행한다)
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, isAbsolute, join } from 'node:path'
import { branchOk, parseRepo, withSetup, type SourceRepo } from '../shared/project.ts'
import type { RunnerEvent } from '../shared/run.ts'
import { findDangerWords, isHttpUrl, stepError, type Step } from '../shared/steps.ts'
import { analyzeRun } from './analyze.ts'
import { generateSteps } from './generate.ts'
import { exampleProject } from './example.ts'
import { createProject, createTest, currentBatch, deleteProject, deleteTest, getProject, getTest, listProjectViews, loadProjects, projectView, reorderTests, runTest, startBatch, stopBatch, updateProject, updateTest } from './projects.ts'
import { repoError, syncRepo } from './repos.ts'
import { findExport, listExports, removeExport, saveExport } from './exports.ts'
import { findSourceDir } from './sourceDir.ts'
import { applyEvent, currentRun, DATA_DIR, isBusy, listRuns, readRun, RUNS_DIR, type Listener } from './runs.ts'
import { checkTools, refreshPath } from './tools.ts'
import { trusted } from './trust.ts'
import { openPath, revealPath } from './winshell.ts'

const PORT = Number(process.env.PORT) || 4317

let tools = await checkTools()
await loadProjects()
console.log(tools.ego ? `Ego 브라우저 확인: ${tools.ego}` : 'Ego 브라우저(ego-browser)를 찾지 못했습니다. 설치 전에는 테스트를 실행할 수 없습니다.')

const statusInfo = () => {
  const batch = currentBatch()
  return { ego: tools.ego, busy: isBusy() || !!batch, tools, dataDir: DATA_DIR, batch: batch ? { id: batch.id, projectId: batch.projectId } : null }
}

// 실행 기록 파일(녹화 사진, 스크린샷, 실패 스냅숏)의 종류
const types: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

async function sendFile(res: ServerResponse, path: string) {
  const s = await stat(path).catch(() => null)
  if (!s?.isFile()) return json(res, 404, { error: '파일이 없습니다.' })
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'content-length': s.size })
  createReadStream(path).pipe(res)
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > 1_000_000) throw new Error('too large')
  }
  return JSON.parse(body)
}

/** 테스트 입력(제목·주소·단계) 검사. 문제가 없으면 정리된 값을 돌려준다 */
function cleanTest(body: { title?: string; url?: string; steps?: Step[] }): { error: string } | { title: string; url: string; steps: Step[] } {
  const steps = body.steps ?? []
  if (!body.url || !isHttpUrl(body.url)) return { error: 'http:// 또는 https:// 주소만 테스트할 수 있습니다.' }
  if (steps.length === 0 || steps.length > 50) return { error: '단계는 1~50개여야 합니다.' }
  const bad = steps.findIndex((s) => stepError(s, body.url!))
  if (bad >= 0) return { error: `${bad + 1}단계: ${stepError(steps[bad], body.url)}` }
  const clean = steps.map(pickStep)
  return { title: body.title?.trim() || clean[0].title, url: body.url, steps: clean }
}

const pickStep = ({ id, type, title, target, value }: Step): Step => ({ id: String(id), type, title, target, value })

/** 공통 시작 단계 검사(0~20개). 문제가 없으면 정리된 단계를 돌려준다 */
function cleanSetup(steps: unknown, baseUrl: string): { error: string } | { steps: Step[] } {
  if (!Array.isArray(steps) || steps.length > 20) return { error: '공통 시작 단계는 20개까지입니다.' }
  const bad = steps.findIndex((s: Step) => stepError(s, baseUrl))
  if (bad >= 0) return { error: `공통 ${bad + 1}단계: ${stepError(steps[bad] as Step, baseUrl)}` }
  return { steps: (steps as Step[]).map(pickStep) }
}

const busyError = '이미 실행 중인 테스트가 있습니다. 끝난 뒤 다시 실행하세요.'

/** 소스 폴더 검사. 문제가 있으면 그 이유를 돌려준다 */
async function sourceDirError(dir: string) {
  if (!isAbsolute(dir)) return '소스 폴더는 절대 경로여야 합니다.'
  const s = await stat(dir).catch(() => null)
  return s?.isDirectory() ? null : '폴더를 찾을 수 없습니다.'
}

/** GitHub 저장소 입력 검사(접근 가능한지까지). undefined: 안 보냄, null: 지움 */
async function cleanRepo(input: unknown): Promise<{ error: string } | { repo: SourceRepo | null } | undefined> {
  if (input === undefined) return undefined
  if (input === null) return { repo: null }
  const { repo: raw, branch: rawBranch } = (input ?? {}) as { repo?: unknown; branch?: unknown }
  const repo = parseRepo(String(raw ?? ''))
  if (!repo) return { error: 'GitHub 저장소는 owner/repo 또는 https://github.com/owner/repo 모양으로 적어 주세요.' }
  const branch = String(rawBranch ?? '').trim() || undefined
  if (branch && !branchOk(branch)) return { error: '브랜치 이름이 올바르지 않습니다.' }
  const r: SourceRepo = branch ? { repo, branch } : { repo }
  const error = await repoError(r)
  return error ? { error } : { repo: r }
}

const safeName = /^[\w.-]+$/

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const parts = url.pathname.split('/').filter(Boolean)
  try {
    if (!trusted(req)) return json(res, 403, { error: '허용되지 않은 요청입니다.' })

    // 실행기(runner.ts) → 서버
    if (req.method === 'POST' && parts[0] === 'internal' && parts[1] === 'runs' && parts[3] === 'events') {
      const ok = applyEvent(parts[2], String(req.headers['x-runner-token']), (await readBody(req)) as RunnerEvent)
      return json(res, ok ? 200 : 404, {})
    }

    if (parts[0] !== 'api') {
      // 화면은 Next가 띄운다. 이 서버는 /api 와 /internal 만 맡는다
      return json(res, 404, { error: '화면은 Next(pnpm dev 또는 pnpm start)가 띄웁니다.' })
    }

    const route = `${req.method} /${parts.slice(1, 2).join('/')}`
    if (route === 'GET /status') return json(res, 200, statusInfo())
    if (route === 'POST /status' && parts[2] === 'recheck') {
      await refreshPath()
      tools = await checkTools()
      return json(res, 200, statusInfo())
    }

    if (route === 'POST /steps') {
      const { url: target, goal } = (await readBody(req)) as { url?: string; goal?: string }
      if (!target || !isHttpUrl(target)) return json(res, 400, { error: 'http:// 또는 https:// 주소를 입력하세요.' })
      if (!goal?.trim()) return json(res, 400, { error: '테스트할 내용을 적어 주세요.' })
      // 화면이 취소하거나 연결이 끊기면 만드는 작업(Ego·claude)도 멈춘다
      const ac = new AbortController()
      res.on('close', () => {
        if (!res.writableEnded) ac.abort()
      })
      try {
        return json(res, 200, { steps: await generateSteps(target, goal.trim(), ac.signal) })
      } catch (e) {
        if (ac.signal.aborted) return // 응답받을 곳이 없다
        throw e
      }
    }

    // 로컬 주소면 그 포트에서 실행 중인 서버의 프로젝트 폴더를 추정한다(화면이 소스 폴더 칸을 미리 채운다)
    if (route === 'GET /source-dir') return json(res, 200, { dir: await findSourceDir(url.searchParams.get('url') ?? '') })

    if (route === 'GET /projects' && parts.length === 2) return json(res, 200, await listProjectViews())

    if (route === 'POST /projects' && parts.length === 2) {
      const body = (await readBody(req)) as { name?: string; url?: string; sourceDir?: string; sourceRepo?: unknown }
      if (!body.name?.trim()) return json(res, 400, { error: '프로젝트 이름을 적어 주세요.' })
      if (!body.url || !isHttpUrl(body.url)) return json(res, 400, { error: 'http:// 또는 https:// 주소를 입력하세요.' })
      const repo = await cleanRepo(body.sourceRepo)
      if (repo && 'error' in repo) return json(res, 400, repo)
      const sourceDir = repo?.repo ? undefined : body.sourceDir?.trim() || undefined
      const dirError = sourceDir && (await sourceDirError(sourceDir))
      if (dirError) return json(res, 400, { error: dirError })
      return json(res, 201, await createProject({ name: body.name.trim(), url: body.url, sourceDir, sourceRepo: repo?.repo ?? undefined }))
    }

    if (route === 'POST /projects' && parts.length === 3 && parts[2] === 'example') {
      const ex = exampleProject()
      const p = await createProject({ name: ex.name, url: ex.url })
      for (const t of ex.tests) await createTest(p, t)
      return json(res, 201, p)
    }

    if (parts[1] === 'projects' && parts[2]) {
      const project = getProject(parts[2])
      if (!project) return json(res, 404, { error: '프로젝트가 없습니다.' })
      const sub = parts[3]

      if (!sub) {
        if (req.method === 'GET') return json(res, 200, await projectView(project.id))
        if (req.method === 'DELETE') {
          if (currentBatch()?.projectId === project.id) return json(res, 409, { error: '전체 실행이 끝난 뒤 지울 수 있습니다.' })
          await deleteProject(project)
          return json(res, 200, {})
        }
        if (req.method === 'POST') {
          const body = (await readBody(req)) as { name?: string; url?: string; sourceDir?: string; sourceRepo?: unknown; setupSteps?: unknown }
          if (body.url !== undefined && !isHttpUrl(body.url)) return json(res, 400, { error: 'http:// 또는 https:// 주소를 입력하세요.' })
          // setupSteps: 안 보내면 그대로, 빈 배열이면 지움. 주소는 바뀌기 전 주소 기준(저장 뒤 새 주소로 따라 바뀐다)
          const setup = body.setupSteps === undefined ? undefined : cleanSetup(body.setupSteps, project.url)
          if (setup && 'error' in setup) return json(res, 400, setup)
          // sourceDir: 안 보내면 그대로, 빈 문자열이면 지움
          const sourceDir = body.sourceDir === undefined ? undefined : body.sourceDir.trim() || null
          const dirError = sourceDir && (await sourceDirError(sourceDir))
          if (dirError) return json(res, 400, { error: dirError })
          // sourceRepo: 안 보내면 그대로, null이면 지움. 정하면 sourceDir는 지워진다
          const repo = await cleanRepo(body.sourceRepo)
          if (repo && 'error' in repo) return json(res, 400, repo)
          const retargeted = await updateProject(project, { name: body.name?.trim() || undefined, url: body.url, sourceDir, sourceRepo: repo?.repo, setupSteps: setup?.steps })
          return json(res, 200, { project, retargeted })
        }
      }

      if (sub === 'order' && req.method === 'POST') {
        if (currentBatch()?.projectId === project.id) return json(res, 409, { error: '전체 실행이 끝난 뒤 바꿀 수 있습니다.' })
        const { testIds } = (await readBody(req)) as { testIds?: unknown }
        if (!Array.isArray(testIds) || !(await reorderTests(project, testIds.map(String)))) return json(res, 400, { error: '테스트 목록이 맞지 않습니다.' })
        return json(res, 200, { project })
      }

      if (sub === 'run-all' && req.method === 'POST') {
        if (!tools.ego) return json(res, 409, { error: 'Ego 브라우저가 설치되어 있지 않습니다.' })
        if (isBusy() || currentBatch()) return json(res, 409, { error: busyError })
        if (project.tests.length === 0) return json(res, 400, { error: '실행할 테스트가 없습니다.' })
        const { confirmDanger } = (await readBody(req)) as { confirmDanger?: boolean }
        const danger = project.tests.flatMap((t) => {
          const words = findDangerWords(withSetup(project.setupSteps, t.steps))
          return words.length ? [{ testId: t.id, title: t.title, words }] : []
        })
        if (danger.length && confirmDanger !== true) return json(res, 400, { error: '위험할 수 있는 클릭 단계가 있어 확인이 필요합니다.', danger })
        return json(res, 201, { id: (await startBatch(project, PORT)).id })
      }

      if (sub === 'stop' && req.method === 'POST') return json(res, 200, { stopped: await stopBatch() })

      if (sub === 'tests' && req.method === 'POST' && !parts[4]) {
        const input = cleanTest((await readBody(req)) as { title?: string; url?: string; steps?: Step[] })
        if ('error' in input) return json(res, 400, input)
        return json(res, 201, await createTest(project, input))
      }

      if (sub === 'tests' && parts[4]) {
        const test = getTest(project, parts[4])
        if (!test) return json(res, 404, { error: '테스트가 없습니다.' })
        if (parts[5] === 'run' && req.method === 'POST') {
          if (!tools.ego) return json(res, 409, { error: 'Ego 브라우저가 설치되어 있지 않습니다.' })
          if (isBusy() || currentBatch()) return json(res, 409, { error: busyError })
          const { confirmDanger } = (await readBody(req)) as { confirmDanger?: boolean }
          const words = findDangerWords(withSetup(project.setupSteps, test.steps))
          if (words.length && confirmDanger !== true) return json(res, 400, { error: '위험할 수 있는 클릭 단계가 있어 확인이 필요합니다.', danger: [{ testId: test.id, title: test.title, words }] })
          const record = await runTest(project, test, PORT).catch((e: Error) => e)
          if (record instanceof Error) {
            if (record.message === 'busy') return json(res, 409, { error: busyError })
            throw record
          }
          return json(res, 201, { id: record.id })
        }
        if (!parts[5] && req.method === 'POST') {
          const input = cleanTest((await readBody(req)) as { title?: string; url?: string; steps?: Step[] })
          if ('error' in input) return json(res, 400, input)
          await updateTest(test, input)
          return json(res, 200, test)
        }
        if (!parts[5] && req.method === 'DELETE') {
          await deleteTest(project, test)
          return json(res, 200, {})
        }
      }
    }

    if (route === 'GET /runs' && parts.length === 2) return json(res, 200, await listRuns())

    if (req.method === 'POST' && parts[1] === 'runs' && parts[2] && parts[3] === 'export' && !parts[4] && safeName.test(parts[2])) {
      const record = await readRun(parts[2])
      if (!record) return json(res, 404, { error: '실행 기록이 없습니다.' })
      if (record.status === 'running') return json(res, 409, { error: '실행이 끝난 뒤 내보낼 수 있습니다.' })
      return json(res, 201, await saveExport(record))
    }

    if (route === 'GET /exports' && parts.length === 2) return json(res, 200, await listExports())
    if (route === 'POST /open-data-dir') {
      await openPath(DATA_DIR)
      return json(res, 200, {})
    }
    if (parts[1] === 'exports' && parts[2] && safeName.test(parts[2])) {
      const rec = findExport(parts[2])
      if (!rec) return json(res, 404, { error: '내보내기 기록이 없습니다.' })
      if (req.method === 'DELETE' && !parts[3]) {
        await removeExport(rec.id)
        return json(res, 200, {})
      }
      if (req.method === 'POST' && (parts[3] === 'open' || parts[3] === 'reveal')) {
        if (!(await stat(rec.file).catch(() => null))) return json(res, 410, { error: '파일이 없습니다. 지워졌거나 옮겨졌습니다.' })
        await (parts[3] === 'open' ? openPath : revealPath)(rec.file)
        return json(res, 200, {})
      }
    }

    // 실패 원인 찾기: 프로젝트에 소스 폴더가 있어야 한다. 실행기와 무관하므로 다른 실행 중에도 된다
    if (req.method === 'POST' && parts[1] === 'runs' && parts[2] && parts[3] === 'analyze' && safeName.test(parts[2])) {
      const record = await readRun(parts[2])
      if (!record) return json(res, 404, { error: '실행 기록이 없습니다.' })
      if (record.status !== 'failed') return json(res, 400, { error: '실패한 실행만 분석할 수 있습니다.' })
      const project = record.projectId ? getProject(record.projectId) : null
      if (project?.sourceRepo) {
        const r = project.sourceRepo
        const synced = await syncRepo(r).catch((e: Error) => e)
        if (synced instanceof Error) return json(res, 502, { error: `GitHub 저장소를 받아 오지 못했습니다: ${synced.message}` })
        return json(res, 200, { analysis: await analyzeRun(record, synced.dir, { name: r.repo, branch: r.branch, sha: synced.sha }) })
      }
      if (!project?.sourceDir) return json(res, 400, { error: '프로젝트에 소스 폴더나 GitHub 저장소를 적으면 원인을 찾아 줍니다.', needSourceDir: true })
      return json(res, 200, { analysis: await analyzeRun(record, project.sourceDir) })
    }

    if (req.method === 'GET' && parts[1] === 'runs' && parts[2] && safeName.test(parts[2])) {
      const id = parts[2]
      // 녹화 프레임과 단계 스크린샷
      if ((parts[3] === 'frames' || parts[3] === 'screenshots') && parts[4] && safeName.test(parts[4])) return sendFile(res, join(RUNS_DIR, id, parts[3], parts[4]))
      if (parts[3] === 'failure-snapshot.txt' && !parts[4]) return sendFile(res, join(RUNS_DIR, id, parts[3]))

      const record = await readRun(id)
      if (!record) return json(res, 404, { error: '실행 기록이 없습니다.' })
      if (parts[3] !== 'events') return json(res, 200, record)

      // SSE: 실행 중이면 진행 상황(run)과 화면(frame)을 계속 보내고, 끝난 기록은 한 번 보내고 닫는다
      // no-transform: 화면(Next)이 이 응답을 넘겨줄 때 gzip으로 묶으면 실행이 끝날 때까지 한꺼번에 오므로 압축하지 말라고 알린다
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive' })
      const listener: Listener = (event, data) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        if (event === 'run' && 'status' in data && data.status !== 'running') res.end()
      }
      listener('run', record)
      const live = currentRun(id)
      if (!live || record.status !== 'running') return
      live.listeners.add(listener)
      req.on('close', () => live.listeners.delete(listener))
      return
    }

    return json(res, 404, { error: '없는 주소입니다.' })
  } catch (e) {
    console.error(e)
    if (!res.headersSent) json(res, 500, { error: (e as Error).message })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`TestOrbit 서버: http://localhost:${PORT}`))

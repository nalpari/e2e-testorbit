// 실패 원인 분석: 이 PC의 Claude Code가 대상 앱의 소스 폴더를 읽기만 하면서 원인·고칠 곳·고치는 법을 찾는다. 소스는 고치지 않는다.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RunAnalysis, RunRecord } from '../shared/run.ts'
import { describeStep } from '../shared/steps.ts'
import { askClaude } from '../runner/generate.ts'
import { RUNS_DIR, saveRun } from './runs.ts'

export const analysisSchema = {
  type: 'object',
  properties: {
    kind: { enum: ['app', 'test', 'unknown'] },
    cause: { type: 'string' },
    fix: { type: 'string' },
    locations: {
      type: 'array',
      items: { type: 'object', properties: { file: { type: 'string' }, line: { type: 'integer' }, note: { type: 'string' } }, required: ['file', 'note'] },
    },
    readFiles: { type: 'array', items: { type: 'string' } },
  },
  required: ['kind', 'cause', 'fix', 'locations', 'readFiles'],
}

export function buildAnalysisPrompt({ run, snapshot, claudeMd, sourceNote }: { run: RunRecord; snapshot: string | null; claudeMd: string | null; sourceNote?: string }) {
  const f = run.failure
  const steps = run.steps.map((s, i) => `${i + 1}. ${s.title} — ${describeStep(s)}${s.id === f?.stepId ? ' ← 실패' : ''}`).join('\n')
  const logs = run.logs
    .filter((l) => l.level !== 'info')
    .slice(-30)
    .map((l) => `[${l.atSec}s] ${l.text}`)
    .join('\n')
  return `너는 웹 E2E 테스트가 실패한 원인을 찾는 개발자다. 지금 작업 폴더가 테스트 대상 앱의 소스다. Read·Grep·Glob으로 소스를 읽고 원인을 찾아 JSON으로만 답한다. 소스를 고치지 말고 읽기만 한다.

${sourceNote ? `${sourceNote}\n` : ''}판단할 것:
- kind: 앱이 실제로 깨진 것이면 app, 앱은 의도대로 바뀌었는데 테스트가 옛 문구·선택자를 기다리는 것이면 test, 확신이 없으면 unknown.
- cause: 추정 원인 한두 문장(한국어).
- fix: 고치는 방법(한국어). kind가 test면 테스트의 어느 단계를 어떻게 바꿀지, app이면 소스를 어떻게 고칠지.
- locations: 고칠 곳. file은 작업 폴더 기준 상대 경로, line은 줄 번호, note는 그 자리가 왜 관련 있는지 짧게.
- readFiles: 네가 읽은 파일의 상대 경로 목록.

테스트: ${run.title}
시작 주소: ${run.url}

단계:
${steps}

실패: ${f?.message ?? ''}
기대값: ${f?.expected ?? '-'}
실제값: ${f?.actual ?? '-'}

로그:
${logs || '(없음)'}

실패 시점 페이지의 접근성 스냅숏(앞부분):
${snapshot ? snapshot.slice(0, 15000) : '(없음)'}
${claudeMd ? `\n대상 프로젝트의 CLAUDE.md(앞부분):\n${claudeMd.slice(0, 8000)}\n` : ''}`
}

/** Claude가 준 값이 스키마를 벗어나도 화면이 깨지지 않게 다듬는다 */
export function normalizeAnalysis(raw: unknown, createdAt: string): RunAnalysis {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const kind = r.kind === 'app' || r.kind === 'test' ? r.kind : 'unknown'
  const locations = (Array.isArray(r.locations) ? r.locations : []).flatMap((l) => {
    const o = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>
    if (typeof o.file !== 'string' || !o.file) return []
    return [{ file: o.file, ...(Number.isInteger(o.line) ? { line: o.line as number } : {}), note: str(o.note) }]
  })
  const readFiles = (Array.isArray(r.readFiles) ? r.readFiles : []).filter((x): x is string => typeof x === 'string')
  return { kind, cause: str(r.cause), fix: str(r.fix), locations, readFiles, createdAt }
}

const inflight = new Map<string, Promise<RunAnalysis>>()

/** 분석 결과를 실행 기록에 저장한다. 같은 실행의 분석이 이미 돌고 있으면 그 결과를 같이 기다린다. repo: GitHub에서 받은 소스면 그 저장소와 커밋 */
export function analyzeRun(run: RunRecord, sourceDir: string, repo?: { name: string; branch?: string; sha: string }): Promise<RunAnalysis> {
  const running = inflight.get(run.id)
  if (running) return running
  const p = (async () => {
    const snapshot = run.failure?.snapshot ? await readFile(join(RUNS_DIR, run.id, run.failure.snapshot), 'utf8').catch(() => null) : null
    const claudeMd = await readFile(join(sourceDir, 'CLAUDE.md'), 'utf8').catch(() => null)
    const sourceNote = repo && `소스는 GitHub ${repo.name}의 ${repo.branch ?? '기본'} 브랜치 최신 커밋(${repo.sha.slice(0, 7)})이다. 테스트한 서버에 배포된 버전과 다를 수 있으니, 다를 가능성이 원인 판단에 걸리면 cause에 적는다.`
    const raw = await askClaude(buildAnalysisPrompt({ run, snapshot, claudeMd, sourceNote }), { schema: analysisSchema, tools: ['Read', 'Grep', 'Glob'], cwd: sourceDir, timeoutMs: 300000, restricted: true })
    run.analysis = normalizeAnalysis(raw, new Date().toISOString())
    if (repo) run.analysis.repo = { name: repo.name, sha: repo.sha }
    await saveRun(run)
    return run.analysis
  })().finally(() => inflight.delete(run.id))
  inflight.set(run.id, p)
  return p
}

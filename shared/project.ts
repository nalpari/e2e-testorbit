// 프로젝트와 그 안의 테스트. data/projects.json 과 data/batches.json 의 모양.
import type { RunStatus } from './run.ts'
import type { Step } from './steps.ts'

export interface TestCase {
  id: string
  title: string
  /** 시작 주소. 보통 프로젝트 주소와 같다 */
  url: string
  steps: Step[]
  createdAt: string
  updatedAt: string
}

export interface Project {
  id: string
  name: string
  /** 대상 사이트 주소. 새 테스트의 기본 시작 주소 */
  url: string
  /** 이 PC의 소스 폴더(절대 경로). 실패 원인 분석이 읽는다. sourceRepo와 둘 중 하나만 */
  sourceDir?: string
  /** 소스 폴더 대신 GitHub 저장소. 분석할 때 그 브랜치의 최신 커밋을 받아 읽는다 */
  sourceRepo?: SourceRepo
  /** 모든 테스트 앞에 먼저 실행하는 단계(예: 로그인). 없으면 빈 것과 같다 */
  setupSteps?: Step[]
  createdAt: string
  tests: TestCase[]
}

export interface SourceRepo {
  /** owner/name */
  repo: string
  /** 비우면 기본 브랜치 */
  branch?: string
}

/** "owner/repo"나 GitHub 주소에서 owner/repo. GitHub가 아니거나 모양이 틀리면 null */
export function parseRepo(input: string): string | null {
  const m = input.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/)
  return m ? `${m[1]}/${m[2]}` : null
}

/** git에 넘겨도 안전한 브랜치 이름인지 (옵션처럼 보이거나 ..·공백이 든 이름은 거절) */
export const branchOk = (b: string) => /^[\w./-]+$/.test(b) && !b.startsWith('-') && !b.includes('..')

/** 실행할 단계 목록: 공통 시작 단계를 앞에 붙인다. 테스트 단계와 id가 겹치지 않게 하고 제목으로 구분한다 */
export function withSetup(setup: Step[] | undefined, steps: Step[]): Step[] {
  return [...(setup ?? []).map((s) => ({ ...s, id: `setup-${s.id}`, title: `[공통] ${s.title}` })), ...steps]
}

/** ids가 tests의 id를 빠짐·중복 없이 담은 순열이면 그 순서로, 아니면 null */
export function reorderedTests(tests: TestCase[], ids: string[]): TestCase[] | null {
  if (ids.length !== tests.length || new Set(ids).size !== ids.length) return null
  const byId = new Map(tests.map((t) => [t.id, t]))
  const out = ids.map((id) => byId.get(id))
  return out.every((t) => !!t) ? (out as TestCase[]) : null
}

/** 프로젝트 주소가 from → to로 바뀔 때, 테스트 시작 주소와 goto 단계의 주소 앞부분을 따라 바꾼다. 바뀐 테스트 수를 돌려준다 */
export function retargetTests(tests: TestCase[], from: string, to: string): number {
  const prefix = from.replace(/\/$/, '')
  const swap = (v: string) => (v.startsWith(prefix) && /^$|^[/?#]/.test(v.slice(prefix.length)) ? to.replace(/\/$/, '') + v.slice(prefix.length) : null)
  let n = 0
  for (const t of tests) {
    let changed = false
    const u = swap(t.url)
    if (u !== null) {
      t.url = u
      changed = true
    }
    for (const s of t.steps) {
      if (s.type !== 'goto' || !s.value) continue
      const v = swap(s.value)
      if (v !== null) {
        s.value = v
        changed = true
      }
    }
    if (changed) n++
  }
  return n
}

/** 전체 실행 한 번: 프로젝트의 테스트를 순서대로 하나씩 돌린 묶음 */
export interface BatchRecord {
  id: string
  projectId: string
  startedAt: string
  endedAt?: string
  status: 'running' | 'done' | 'stopped'
  testIds: string[]
  runIds: string[]
  /** 지금 돌고 있는 테스트 */
  current?: string
}

/** 화면용: 테스트 + 마지막 실행 */
export interface TestSummary extends TestCase {
  lastRun?: { id: string; status: RunStatus; startedAt: string; durationSec: number }
}

/** 전체 실행 안의 테스트 하나의 결과. prev: 같은 프로젝트의 직전 전체 실행에서 그 테스트의 결과 */
export interface BatchResult {
  testId: string
  runId: string
  status: RunStatus
  prev?: RunStatus
}

/** 화면용: 프로젝트 + 테스트 요약 + 가장 최근 전체 실행 */
export interface ProjectView extends Omit<Project, 'tests'> {
  tests: TestSummary[]
  batch?: BatchRecord & { results: BatchResult[] }
}

/** 직전 전체 실행과 비교: 새로 깨짐(성공→실패)과 다시 됨(실패→성공) */
export function batchChanges(results: BatchResult[]) {
  return {
    broken: results.filter((r) => r.prev === 'passed' && r.status === 'failed'),
    fixed: results.filter((r) => r.prev === 'failed' && r.status === 'passed'),
  }
}

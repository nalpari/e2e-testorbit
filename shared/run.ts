// 실행 기록(data/runs/<id>/run.json)의 모양과, 실행기가 서버로 보내는 진행 이벤트.
import type { Step } from './steps.ts'

export type RunStatus = 'running' | 'passed' | 'failed'
export type StepResult = 'passed' | 'failed'

export interface RunStep extends Step {
  /** 사람이 읽을 한 줄 동작. 예: click text=장바구니 담기 */
  action: string
  /** 실행 시작 기준 초. 아직 시작하지 않은 단계는 없다 */
  startSec?: number
  durationSec?: number
  result?: StepResult
  /** 단계가 끝난 뒤 찍은 스크린샷 파일 이름 (screenshots/ 안) */
  screenshot?: string
}

export interface LogLine {
  atSec: number
  level: 'info' | 'action' | 'error'
  text: string
}

export interface RunFailure {
  stepId: string
  message: string
  expected?: string
  actual?: string
  /** 실패 시점 페이지 접근성 스냅숏 파일 이름 (실행 폴더 안) */
  snapshot?: string
}

/** "원인 찾기" 결과. 이 PC의 Claude Code가 소스 폴더를 읽고 낸 추정 */
export interface RunAnalysis {
  /** app: 앱이 깨짐, test: 테스트가 옛 것, unknown: 판단 못 함 */
  kind: 'app' | 'test' | 'unknown'
  cause: string
  fix: string
  /** 소스 폴더 기준 상대 경로 */
  locations: { file: string; line?: number; note: string }[]
  readFiles: string[]
  createdAt: string
  /** GitHub 저장소를 읽었으면 그 저장소와 커밋 (위치 링크용) */
  repo?: { name: string; sha: string }
}

export interface Frame {
  atSec: number
  /** frames/ 안의 파일 이름 */
  file: string
  /** 그 순간 마우스 위치(화면 너비·높이에 대한 비율 0~1). click: 이 프레임 직전에 누른 곳과 실제로 누른 시각 */
  ptr?: { x: number; y: number; click?: { x: number; y: number; atSec: number } }
}

export interface RunRecord {
  id: string
  title: string
  url: string
  /** 어느 프로젝트의 어느 테스트를 돌린 기록인지 */
  projectId?: string
  testId?: string
  /** 전체 실행의 일부였다면 그 묶음 */
  batchId?: string
  status: RunStatus
  /** ISO 날짜 문자열 */
  startedAt: string
  durationSec: number
  stepCount: number
  steps: RunStep[]
  logs: LogLine[]
  frames: Frame[]
  failure?: RunFailure
  analysis?: RunAnalysis
}

/** 실행기(Ego 안에서 도는 runner.ts) → 서버 */
export type RunnerEvent =
  | { type: 'log'; line: LogLine }
  | { type: 'frame'; frame: Frame }
  | { type: 'step'; index: number; startSec: number; durationSec?: number; result?: StepResult; screenshot?: string }
  | { type: 'failure'; failure: RunFailure }
  | { type: 'end'; durationSec: number }

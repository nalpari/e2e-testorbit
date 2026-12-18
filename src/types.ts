// 화면이 쓰는 데이터 모양. 실행 기록의 원본 모양은 shared/run.ts(서버와 같이 씀)에 있다.
import type { Frame, LogLine, RunAnalysis, RunFailure, RunStatus, StepResult } from '../shared/run.ts'

export type { Frame, LogLine, RunAnalysis, RunStatus }
export type StepStatus = 'pending' | 'running' | 'passed' | 'failed'

/** 소개 페이지의 모의 화면 종류 (실제 실행은 Ego 화면 프레임을 쓴다) */
export type FrameId = 'home' | 'detail' | 'size-selected' | 'added'

export interface TestStep {
  id: string
  title: string
  /** 실제로 할 동작을 사람이 읽을 수 있게 적은 것 */
  action: string
  /** 실행 시작 기준 초. 아직 시작하지 않은 단계는 없다 */
  startSec?: number
  durationSec?: number
  result?: StepResult
  /** 단계가 끝난 뒤 찍은 스크린샷 파일 이름 */
  screenshot?: string
  /** 실제 실행의 단계 종류와 값(키 누르기 표시용). 소개 페이지 모의 단계에는 없다 */
  type?: string
  value?: string
  /** 소개 페이지 모의 화면 전용 */
  frame?: FrameId
  click?: { x: number; y: number }
}

export interface RunSummary {
  id: string
  title: string
  url: string
  projectId?: string
  testId?: string
  batchId?: string
  status: RunStatus
  /** ISO 날짜 문자열 */
  startedAt: string
  durationSec: number
  stepCount: number
}

export interface RunDetail extends RunSummary {
  steps: TestStep[]
  logs: LogLine[]
  frames?: Frame[]
  failure?: RunFailure
  /** "원인 찾기" 결과. 소개 페이지 모의 데이터는 예시 값 */
  analysis?: RunAnalysis
}

/** 내보낸 HTML 파일 한 건 (server/exports.ts의 ExportItem과 같은 모양). size는 바이트 */
export interface ExportItem {
  id: string
  runId: string
  title: string
  file: string
  createdAt: string
  missing: boolean
  size: number
}

// 테스트의 표시 상태: 마지막 실행 결과, 실행 중, 아직 안 돌림.
import type { TestSummary } from '../../shared/project.ts'
import type { RunStatus } from '../types'

export type TestState = RunStatus | 'none'

export function testState(t: TestSummary, runningId?: string): TestState {
  if (t.id === runningId || t.lastRun?.status === 'running') return 'running'
  return t.lastRun?.status ?? 'none'
}

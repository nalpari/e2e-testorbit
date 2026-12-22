import type { BatchRecord, BatchResult } from '../../shared/project.ts'
import type { RunRecord } from '../../shared/run.ts'
import { formatClock } from './timeline'

type SummaryRun = Pick<RunRecord, 'title' | 'url' | 'status' | 'durationSec' | 'failure'> & { steps: { id: string; title: string; result?: string }[] }

/** Slack에 붙여 넣을 실행 요약 (실패하면 실패 단계 줄이 더 붙는다) */
export function runSummaryText(run: SummaryRun): string {
  const passed = run.steps.filter((s) => s.result === 'passed').length
  const lines = [`[TestOrbit] ${run.title} — ${run.status === 'passed' ? '성공' : '실패'}`, `단계 ${passed}/${run.steps.length} 성공 · 걸린 시간 ${formatClock(run.durationSec)} · ${run.url}`]
  const at = run.failure ? run.steps.findIndex((s) => s.id === run.failure!.stepId) : -1
  if (run.failure && at >= 0) lines.push(`실패 단계: ${at + 1}. ${run.steps[at].title} — ${run.failure.message}`)
  return lines.join('\n')
}

/** 전체 실행 요약. 중단됐으면 실행 안 한 테스트 수를 붙인다 */
export function batchSummaryText(projectName: string, batch: BatchRecord & { results: BatchResult[] }, titles: Record<string, string>): string {
  const passed = batch.results.filter((r) => r.status === 'passed').length
  const failed = batch.results.filter((r) => r.status === 'failed')
  const skipped = batch.status === 'stopped' ? ` — 중단됨 (실행 안 한 테스트 ${batch.testIds.length - batch.results.length}개)` : ''
  const lines = [`[TestOrbit] ${projectName} 전체 실행 — 성공 ${passed} / 실패 ${failed.length}${skipped}`]
  if (failed.length) lines.push(`실패: ${failed.map((r) => titles[r.testId] ?? r.testId).join(', ')}`)
  return lines.join('\n')
}

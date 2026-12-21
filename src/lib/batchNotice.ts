import type { PbBatch } from './batchesDb'

/** 전체 실행이 끝났을 때 띄울 알림 글. 끝(done)났을 때만, 중지로 끝났으면 알리지 않는다 */
export function batchNotice(projectName: string, batch: PbBatch): { title: string; body: string } | null {
  if (batch.status !== 'done') return null
  const passed = batch.results.filter((r) => r.status === 'passed').length
  const failed = batch.results.filter((r) => r.status === 'failed').length
  return { title: `전체 실행 끝: ${projectName}`, body: `성공 ${passed} / 실패 ${failed}` }
}

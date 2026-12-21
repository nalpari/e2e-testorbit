// batch 일감: 전체 실행. 프로젝트의 테스트를 순서대로 하나씩 돌린다(설계 §8).
// 실패해도 다음 테스트로 간다. 그 사이 누가 고친 테스트(지문이 다름)나 지워진 테스트는 건너뛴다.
// 멈추기는 웹 화면이 batch를 stopped로, 일감을 cancelled로 바꾼다 → 지금 실행을 끝내고 다음으로 가지 않는다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import type { JobHandler } from './jobs.ts'
import type { Receiver } from './receiver.ts'
import { egoLaunch, runTest, type Launch } from './run.ts'

export function batchJobHandler(pb: PocketBase, receiver: Receiver, launch: Launch = egoLaunch): JobHandler {
  return async (job: RecordModel, signal: AbortSignal) => {
    const batches = pb.collection('batches')
    const batch = await batches.getOne(job.batch)
    const input = (job.input ?? {}) as { fingerprints?: Record<string, string>; confirmDanger?: boolean }
    const runIds: string[] = []
    let stopped = false
    for (const testId of (batch.testIds as string[] | null) ?? []) {
      // 다른 화면에서 멈췄을 수 있다
      if (signal.aborted || (await batches.getOne(batch.id)).status !== 'running') {
        stopped = true
        break
      }
      await batches.update(batch.id, { current: testId })
      try {
        const fingerprint = input.fingerprints?.[testId] ?? ''
        runIds.push(await runTest(pb, receiver, launch, { projectId: job.project, testId, batchId: batch.id, fingerprint, confirmDanger: input.confirmDanger === true }, signal))
      } catch (e) {
        console.error(`전체 실행 ${batch.id}: 테스트 ${testId}를 건너뜁니다: ${(e as Error).message}`)
      }
    }
    if (signal.aborted) stopped = true
    await batches.update(batch.id, { status: stopped ? 'stopped' : 'done', current: '', endedAt: new Date().toISOString() })
    return { batchId: batch.id, runIds }
  }
}

/** 실행 프로그램이 켜질 때: 내가 돌리다 남은 "실행 중" 전체 실행을 멈춤으로 닫는다. 닫은 수를 돌려준다 */
export async function closeOrphanBatches(pb: PocketBase): Promise<number> {
  const me = pb.authStore.record!.id
  const left = await pb.collection('batches').getFullList({ filter: pb.filter('requestedBy = {:me} && status = "running"', { me }) })
  for (const b of left) await pb.collection('batches').update(b.id, { status: 'stopped', current: '', endedAt: new Date().toISOString() })
  return left.length
}

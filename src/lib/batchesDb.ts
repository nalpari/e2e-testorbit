// 전체 실행(batches)을 PocketBase에서 시작·멈추고 읽는다. 화면은 예전과 같은 ProjectView['batch'] 모양을 받는다.
// 프로젝트마다 한 번에 하나만 도는 검사는 PocketBase 훅(pb_hooks/batches.pb.js)이 한다.
// pocketbase/ 의 통합 테스트(node)도 불러오므로 import 에 .ts 를 붙인다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import type { BatchRecord, BatchResult } from '../../shared/project.ts'
import type { RunStatus } from '../../shared/run.ts'

/** 화면용 전체 실행: 결과(실행 기록마다)와 직전 전체 실행의 같은 테스트 결과(prev), 돌린 사람 */
export type PbBatch = BatchRecord & { results: BatchResult[]; requestedBy: string; requestedByName?: string }

const NO_CANCEL = { requestKey: null }
const iso = (d: string) => (d ? d.replace(' ', 'T') : d)

const runsOf = (pb: PocketBase, batchId: string) =>
  pb.collection('runs').getFullList({ filter: pb.filter('batch = {:batchId}', { batchId }), sort: 'startedAt', fields: 'id,test,status', ...NO_CANCEL })

/** 프로젝트의 가장 최근 전체 실행(시작 시각 기준)과 그 앞 전체 실행과의 비교. 한 번도 안 돌렸으면 undefined */
export async function projectBatch(pb: PocketBase, projectId: string): Promise<PbBatch | undefined> {
  const { items } = await pb.collection('batches').getList(1, 2, { filter: pb.filter('project = {:projectId}', { projectId }), sort: '-startedAt', expand: 'requestedBy', ...NO_CANCEL })
  const [latest, previous] = items
  if (!latest) return undefined
  const [runs, before] = await Promise.all([runsOf(pb, latest.id), previous ? runsOf(pb, previous.id) : Promise.resolve([] as RecordModel[])])
  const who = latest.expand?.requestedBy as RecordModel | undefined
  return {
    id: latest.id,
    projectId: latest.project,
    startedAt: iso(latest.startedAt),
    endedAt: latest.endedAt ? iso(latest.endedAt) : undefined,
    status: latest.status,
    testIds: (latest.testIds as string[] | null) ?? [],
    runIds: runs.map((r) => r.id),
    current: latest.current || undefined,
    requestedBy: latest.requestedBy,
    requestedByName: who ? who.name || who.email || undefined : undefined,
    results: runs
      .filter((r) => r.test)
      .map((r) => ({ testId: r.test, runId: r.id, status: r.status as RunStatus, prev: before.find((p) => p.test === r.test)?.status as RunStatus | undefined })),
  }
}

/**
 * 전체 실행 시작: batches 한 줄(훅이 "프로젝트마다 하나"를 검사해 거절하면 그 한국어 문구로 실패) → 내 실행 프로그램에 batch 일감.
 * fingerprints: 테스트마다 누를 때 본 단계 지문. 실행 프로그램이 돌리기 직전에 다시 비교해 바뀐 테스트는 건너뛴다
 */
export async function startBatch(pb: PocketBase, input: { projectId: string; testIds: string[]; fingerprints: Record<string, string>; confirmDanger: boolean }): Promise<string> {
  const me = pb.authStore.record?.id
  const batch = await pb.collection('batches').create(
    { project: input.projectId, requestedBy: me, status: 'running', testIds: input.testIds, startedAt: new Date().toISOString() },
    NO_CANCEL,
  )
  await pb.collection('jobs').create(
    { kind: 'batch', project: input.projectId, batch: batch.id, requestedBy: me, status: 'queued', input: { fingerprints: input.fingerprints, confirmDanger: input.confirmDanger } },
    NO_CANCEL,
  )
  return batch.id
}

/** 멈추기(돌린 사람만, 규칙이 막는다): 전체 실행을 stopped로 바꾸고 그 일감을 취소해 실행 프로그램이 지금 실행을 끝내게 한다 */
export async function stopBatch(pb: PocketBase, batchId: string): Promise<void> {
  await pb.collection('batches').update(batchId, { status: 'stopped', endedAt: new Date().toISOString() }, NO_CANCEL)
  const jobs = await pb.collection('jobs').getFullList({ filter: pb.filter('batch = {:batchId} && (status = "working" || status = "queued")', { batchId }), ...NO_CANCEL })
  for (const j of jobs) await pb.collection('jobs').update(j.id, { status: 'cancelled' }, NO_CANCEL)
}

/** 내 전체 실행이 끝나면(done·stopped) 한 번씩 알려 준다. 구독을 끊는 함수를 돌려준다 */
export async function watchMyBatches(
  pb: PocketBase,
  me: string,
  onEnd: (b: { id: string; projectId: string; status: 'done' | 'stopped' }) => void,
): Promise<() => Promise<void>> {
  const told = new Set<string>()
  return pb.collection('batches').subscribe(
    '*',
    (e) => {
      const { id, project, status } = e.record
      if (e.action !== 'update' || (status !== 'done' && status !== 'stopped') || told.has(id)) return
      told.add(id)
      onEnd({ id, projectId: project, status })
    },
    { filter: pb.filter('requestedBy = {:me}', { me }) },
  )
}

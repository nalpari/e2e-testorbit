// 실행 기록(runs)과 녹화 사진(frames)을 PocketBase에서 읽고 실시간으로 받는다. 화면은 예전과 같은 RunDetail 모양을 받는다.
// 사진·스크린샷은 보호 파일이라 파일 토큰을 붙인 주소로 연다(fileUrl, src/lib/fileToken.ts).
// pocketbase/ 의 통합 테스트(node)도 불러오므로 import 에 .ts 를 붙인다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import type { Frame, RunDetail, RunSummary } from '../types.ts'

/** 화면용 녹화 사진. file은 PocketBase 파일 이름, recordId는 그 사진 레코드 */
export type PbFrame = Frame & { recordId: string }

const NO_CANCEL = { requestKey: null }
const iso = (d: string) => (d ? d.replace(' ', 'T') : d)

function toSummary(r: RecordModel): RunSummary {
  return {
    id: r.id,
    title: r.title,
    url: r.url,
    projectId: r.project,
    testId: r.test || undefined,
    status: r.status,
    startedAt: iso(r.startedAt),
    durationSec: r.durationSec ?? 0,
    stepCount: r.stepCount ?? 0,
  }
}

const toRun = (r: RecordModel): RunDetail => ({ ...toSummary(r), steps: r.steps ?? [], logs: r.logs ?? [], failure: r.failure ?? undefined, analysis: r.analysis ?? undefined })

const toFrame = (f: RecordModel): PbFrame => ({ atSec: f.atSec, file: f.image, ...(f.ptr ? { ptr: f.ptr } : {}), recordId: f.id })

const framesOf = (pb: PocketBase, id: string) => pb.filter('run = {:id}', { id })

/** 실행 기록 하나와 그 녹화 사진(시각 순), 돌린 사람 */
export async function getRun(pb: PocketBase, id: string): Promise<{ run: RunDetail; frames: PbFrame[]; requestedBy: string; requestedByName?: string }> {
  const [r, frames] = await Promise.all([
    pb.collection('runs').getOne(id, { expand: 'requestedBy', ...NO_CANCEL }),
    pb.collection('frames').getFullList({ filter: framesOf(pb, id), sort: 'atSec', fields: 'id,atSec,ptr,image', ...NO_CANCEL }),
  ])
  const who = r.expand?.requestedBy as RecordModel | undefined
  return { run: toRun(r), frames: frames.map(toFrame), requestedBy: r.requestedBy, requestedByName: who ? who.name || who.email || undefined : undefined }
}

/** 실행 기록과 새 녹화 사진을 실시간으로 받는다. 구독을 끊는 함수를 돌려준다 */
export async function watchRun(pb: PocketBase, id: string, on: { run(r: RunDetail): void; frame(f: PbFrame): void }): Promise<() => Promise<void>> {
  const stopRun = await pb.collection('runs').subscribe(id, (e) => on.run(toRun(e.record)))
  const stopFrames = await pb.collection('frames').subscribe(
    '*',
    (e) => {
      if (e.action === 'create') on.frame(toFrame(e.record))
    },
    { filter: framesOf(pb, id) },
  )
  return async () => {
    await Promise.all([stopRun().catch(() => {}), stopFrames().catch(() => {})])
  }
}

const summaryFields = 'id,title,url,project,test,status,startedAt,durationSec,stepCount'

/** 테스트 하나의 실행 기록(최근 것부터) */
export const listTestRuns = async (pb: PocketBase, testId: string): Promise<RunSummary[]> =>
  (await pb.collection('runs').getFullList({ filter: pb.filter('test = {:testId}', { testId }), sort: '-startedAt', fields: summaryFields, ...NO_CANCEL })).map(toSummary)

/** 프로젝트의 실행 기록(최근 것부터). 테스트마다 마지막 실행을 붙일 때 쓴다 */
export const listProjectRuns = async (pb: PocketBase, projectId: string): Promise<RunSummary[]> =>
  (await pb.collection('runs').getFullList({ filter: pb.filter('project = {:projectId}', { projectId }), sort: '-startedAt', fields: summaryFields, ...NO_CANCEL })).map(toSummary)

/** 보호 파일 주소(파일 토큰을 붙임) */
export const fileUrl = (pb: PocketBase, collection: 'runs' | 'frames', recordId: string, file: string, token: string) =>
  `${pb.baseURL.replace(/\/$/, '')}/api/files/${collection}/${recordId}/${encodeURIComponent(file)}?token=${encodeURIComponent(token)}`

/** 내가 이 테스트를 마지막으로 돌린 때(ISO). 한 번도 안 돌렸으면 undefined */
export async function myLastRunAt(pb: PocketBase, testId: string, me: string): Promise<string | undefined> {
  const [last] = (
    await pb.collection('runs').getList(1, 1, { filter: pb.filter('test = {:testId} && requestedBy = {:me}', { testId, me }), sort: '-startedAt', fields: 'startedAt', ...NO_CANCEL })
  ).items
  return last ? iso(last.startedAt) : undefined
}

// 내 일감(jobs)을 실시간으로 받아 한 번에 하나씩 처리한다.
// 웹 화면이 일감을 넣으면(queued) → 작업 중(working) → 핸들러 결과로 끝남(done)이나 실패(failed).
// 웹 화면이 취소(cancelled)하면 그 일감의 signal을 끊어 Ego·claude 프로세스를 끝내게 한다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'

export type JobKind = 'generate' | 'run' | 'batch' | 'analyze'
/** 일감 하나를 처리한다. 돌려준 값이 output이 된다. signal이 끊기면 하던 일을 멈춘다 */
export type JobHandler = (job: RecordModel, signal: AbortSignal) => Promise<unknown>

/** 이보다 오래 기다린 일감은 켜질 때 건너뛴다 */
export const STALE_MS = 10 * 60_000

const NO_HANDLER = '이 실행 프로그램은 아직 이 일을 하지 못합니다.'
const STOPPED = '실행 프로그램이 꺼져서 이 작업이 중단됐습니다. 다시 눌러 주세요.'

/** 켜질 때 남아 있던 일감을 처리하지 않을 이유. 처리해도 되면 null */
export function staleReason(job: { status: string; created: string }, now: number): string | null {
  if (job.status === 'working') return '실행 프로그램이 다시 켜져서 이 작업이 중단됐습니다. 다시 눌러 주세요.'
  if (job.status === 'queued' && now - Date.parse(job.created.replace(' ', 'T')) > STALE_MS) return '오래 기다린 요청이라 처리하지 않았습니다. 다시 눌러 주세요.'
  return null
}

/** 일감 받기를 시작한다. 멈추는 함수(구독을 끊고 지금 일감이 끝나길 기다림)를 돌려준다 */
export async function startJobWorker(pb: PocketBase, handlers: Partial<Record<JobKind, JobHandler>>): Promise<() => Promise<void>> {
  const jobs = pb.collection('jobs')
  const queue: RecordModel[] = []
  const queued = new Set<string>() // 같은 일감을 두 번 줄 세우지 않게
  const controllers = new Map<string, AbortController>()
  let running: Promise<void> | null = null
  let stopped = false

  async function handle(job: RecordModel) {
    const ac = new AbortController()
    controllers.set(job.id, ac)
    try {
      // 줄에서 기다리는 사이 취소됐을 수 있다
      const fresh = await jobs.getOne(job.id)
      if (fresh.status !== 'queued') return
      const handler = handlers[fresh.kind as JobKind]
      if (!handler) return void (await jobs.update(job.id, { status: 'failed', error: NO_HANDLER }))
      await jobs.update(job.id, { status: 'working' })
      try {
        const output = await handler(fresh, ac.signal)
        if (!ac.signal.aborted) await jobs.update(job.id, { status: 'done', output })
      } catch (e) {
        if (!ac.signal.aborted) await jobs.update(job.id, { status: 'failed', error: (e as Error).message })
      }
      // 취소가 working으로 바꾸기 직전에 왔으면 working이 덮어썼을 수 있다. 끊긴 일감은 마지막에 다시 적는다
      if (ac.signal.aborted) await jobs.update(job.id, stopped ? { status: 'failed', error: STOPPED } : { status: 'cancelled' })
    } catch (e) {
      console.error(`일감 ${job.id}을(를) 처리하지 못했습니다: ${(e as Error).message}`)
    } finally {
      controllers.delete(job.id)
    }
  }

  function pump() {
    if (running || stopped) return
    const job = queue.shift()
    if (!job) return
    running = handle(job).finally(() => {
      running = null
      pump()
    })
  }

  function enqueue(job: RecordModel) {
    if (queued.has(job.id)) return
    queued.add(job.id)
    queue.push(job)
    pump()
  }

  // 구독을 먼저 켜고 남은 일감을 읽는다(그 사이 들어온 일감을 놓치지 않게)
  await jobs.subscribe('*', (e) => {
    if (e.action === 'create' && e.record.status === 'queued') enqueue(e.record)
    if (e.action === 'update' && e.record.status === 'cancelled') controllers.get(e.record.id)?.abort()
  })
  const left = await jobs.getFullList({ filter: 'status = "queued" || status = "working"', sort: 'created' })
  for (const job of left) {
    const reason = staleReason(job as unknown as { status: string; created: string }, Date.now())
    if (reason) await jobs.update(job.id, { status: 'failed', error: reason })
    else enqueue(job)
  }

  return async () => {
    stopped = true
    await jobs.unsubscribe('*')
    for (const ac of controllers.values()) ac.abort()
    await running
  }
}

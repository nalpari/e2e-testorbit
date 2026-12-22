// 내 PC 실행 프로그램에 일을 맡긴다: jobs에 일감을 넣고, 그 레코드를 실시간으로 지켜보다가 끝나면 결과를 돌려준다.
// pocketbase/ 의 통합 테스트(node)도 불러오므로 import 에 .ts 를 붙인다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import type { Step } from '../../shared/steps.ts'

const abortError = () => {
  const e = new Error('취소했습니다.')
  e.name = 'AbortError'
  return e
}

/**
 * AI 단계 만들기. 실행 프로그램이 Ego로 페이지를 보고 claude -p로 단계를 만든다.
 * signal이 끊기면(취소, 화면 떠남) 일감을 cancelled로 바꾸고 AbortError로 끝낸다. 실행 프로그램이 그 변화를 보고 프로세스를 끝낸다
 */
export async function requestGenerate(pb: PocketBase, input: { projectId: string; url: string; goal: string }, signal?: AbortSignal): Promise<Step[]> {
  const jobs = pb.collection('jobs')
  const job = await jobs.create(
    { kind: 'generate', project: input.projectId, requestedBy: pb.authStore.record?.id, status: 'queued', input: { url: input.url, goal: input.goal } },
    { requestKey: null },
  )

  return new Promise<Step[]>((resolve, reject) => {
    let finished = false
    let unsub: (() => Promise<void>) | null = null
    const finish = (settle: () => void) => {
      if (finished) return
      finished = true
      signal?.removeEventListener('abort', onAbort)
      void unsub?.().catch(() => {})
      settle()
    }
    const check = (r: RecordModel) => {
      if (r.status === 'done') finish(() => resolve(((r.output as { steps?: Step[] } | null)?.steps ?? []) as Step[]))
      else if (r.status === 'failed') finish(() => reject(new Error(r.error || '실행 프로그램이 이유를 남기지 않았습니다.')))
      else if (r.status === 'cancelled') finish(() => reject(abortError()))
    }
    function onAbort() {
      if (finished) return
      finished = true // 취소 중에 도착한 결과는 무시한다
      void unsub?.().catch(() => {})
      jobs
        .update(job.id, { status: 'cancelled' }, { requestKey: null })
        .catch(() => {})
        .finally(() => reject(abortError()))
    }

    if (signal?.aborted) return onAbort()
    signal?.addEventListener('abort', onAbort, { once: true })
    jobs
      .subscribe(job.id, (e) => check(e.record))
      .then((stop) => {
        unsub = stop
        if (finished) return void stop().catch(() => {})
        // 구독이 켜지기 전에 이미 끝났을 수 있다
        return jobs.getOne(job.id, { requestKey: null }).then(check)
      })
      .catch((e: unknown) => finish(() => reject(e)))
  })
}

/**
 * 테스트 하나 실행. 실행 프로그램이 단계를 다시 읽어 검사한 뒤 실행 기록(runs)을 만들고 일감에 그 id를 적으면 바로 돌려준다
 * (실행 화면이 그 기록을 실시간으로 보여 준다). 실행 프로그램이 거절하면(단계가 바뀜, 위험 단어 확인 없음) 그 이유로 실패한다
 */
export async function requestRun(pb: PocketBase, input: { projectId: string; testId: string; fingerprint: string; confirmDanger: boolean }): Promise<string> {
  const jobs = pb.collection('jobs')
  const job = await jobs.create(
    {
      kind: 'run',
      project: input.projectId,
      test: input.testId,
      requestedBy: pb.authStore.record?.id,
      status: 'queued',
      input: { fingerprint: input.fingerprint, confirmDanger: input.confirmDanger },
    },
    { requestKey: null },
  )
  return new Promise<string>((resolve, reject) => {
    let finished = false
    let unsub: (() => Promise<void>) | null = null
    const finish = (settle: () => void) => {
      if (finished) return
      finished = true
      void unsub?.().catch(() => {})
      settle()
    }
    const check = (r: RecordModel) => {
      if (r.run) finish(() => resolve(r.run as string))
      else if (r.status === 'failed') finish(() => reject(new Error(r.error || '실행 프로그램이 이유를 남기지 않았습니다.')))
      else if (r.status === 'cancelled') finish(() => reject(abortError()))
    }
    jobs
      .subscribe(job.id, (e) => check(e.record))
      .then((stop) => {
        unsub = stop
        if (finished) return void stop().catch(() => {})
        return jobs.getOne(job.id, { requestKey: null }).then(check)
      })
      .catch((e: unknown) => finish(() => reject(e)))
  })
}

/** 실행 멈추기: 그 실행을 돌리고 있는 내 일감을 cancelled로 바꾼다. 실행 프로그램이 Ego를 멈추고 기록을 실패로 닫는다 */
export async function cancelRunJob(pb: PocketBase, runId: string): Promise<void> {
  const mine = await pb.collection('jobs').getFullList({ filter: pb.filter('run = {:runId} && (status = "working" || status = "queued")', { runId }), requestKey: null })
  for (const j of mine) await pb.collection('jobs').update(j.id, { status: 'cancelled' }, { requestKey: null })
}

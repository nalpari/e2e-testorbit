import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { RunCrumb } from '../components/RunCrumb'
import { RunView, StepProgress } from '../components/RunView'
import { btn } from '../components/styles'
import { Loading } from '../components/ui'
import type { Frame, RunDetail } from '../types'

/** 실행 화면: 서버가 SSE로 보내는 진행 상황(run)과 화면 프레임(frame)을 받아 그린다 */
export function LiveRun() {
  const id = useParams<{ id: string }>().id ?? ''
  // key: 다른 실행으로 이동하면 상태를 처음부터 다시 받는다
  return <LiveRunStream key={id} id={id} />
}

function LiveRunStream({ id }: { id: string }) {
  const [run, setRun] = useState<RunDetail | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const es = new EventSource(`/api/runs/${id}/events`)
    let received = false
    es.addEventListener('run', (e) => {
      received = true
      const next = JSON.parse(e.data) as RunDetail
      setRun(next)
      if (next.status !== 'running') es.close() // 끝난 실행은 다시 연결하지 않는다
    })
    es.addEventListener('frame', (e) => {
      const frame = JSON.parse(e.data) as Frame
      setRun((r) => r && { ...r, frames: [...(r.frames ?? []), frame] })
    })
    es.onerror = () => {
      if (!received) {
        es.close()
        setMissing(true)
      }
    }
    return () => es.close()
  }, [id])

  if (missing) return <RunNotFound />
  if (!run) return <Loading>실행 정보를 불러오는 중입니다.</Loading>
  return <LiveRunBody run={run} />
}

function LiveRunBody({ run }: { run: RunDetail }) {
  const done = run.status !== 'running'
  // 실행 중에는 서버가 보낸 가장 늦은 시각(화면 프레임·로그)을 현재 시각으로 쓴다
  const t = done ? run.durationSec : Math.max(0, run.frames?.at(-1)?.atSec ?? 0, run.logs.at(-1)?.atSec ?? 0)
  const failed = run.steps.filter((s) => s.result === 'failed').length

  return (
    <div className="flex flex-col gap-5">
      <RunCrumb run={run} />
      <div className="flex items-start justify-between gap-8">
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-heading font-semibold text-balance" title={run.title}>
            {run.title}
          </h2>
          <p className="mt-1.5 truncate font-mono text-caption text-mute">{run.url}</p>
        </div>
        <div className="flex shrink-0 items-center gap-5 pt-1">
          <StepProgress steps={run.steps} t={t} />
          {done && (
            <Link href={`/app/runs/${run.id}/result`} className={btn.primary}>
              결과 보기
            </Link>
          )}
        </div>
      </div>
      {done && (
        <p role="status" className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-body text-ink ${run.status === 'failed' ? 'border-fail/35 bg-fail/[0.07]' : 'border-pass/35 bg-pass/[0.07]'}`}>
          <span className={`size-1.5 shrink-0 rounded-full ${run.status === 'failed' ? 'bg-fail' : 'bg-pass'}`} aria-hidden="true" />
          {run.status === 'passed'
            ? '실행이 끝났습니다. 모든 단계가 성공했습니다.'
            : `실행이 끝났습니다. ${failed ? `${failed}개 단계가 실패했습니다.` : '끝까지 실행하지 못했습니다.'}${run.failure ? ` ${run.failure.message}` : ''}`}
        </p>
      )}
      <RunView run={run} t={t} finished={done} />
    </div>
  )
}

export function RunNotFound() {
  return (
    <div className="mt-16 flex flex-col items-center gap-4 text-center">
      <p className="text-body text-ink-2">이 실행 기록을 찾을 수 없습니다. 삭제되었거나 주소가 잘못되었습니다.</p>
      <Link href="/app/history" className={btn.secondary}>
        실행 기록으로 가기
      </Link>
    </div>
  )
}

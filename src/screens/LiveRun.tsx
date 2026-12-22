import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { RunCrumb } from '../components/RunCrumb'
import { RunView, StepProgress } from '../components/RunView'
import { btn } from '../components/styles'
import { Loading } from '../components/ui'
import { useFileToken } from '../lib/fileToken'
import { cancelRunJob } from '../lib/jobs'
import { pb } from '../lib/pb'
import { pbErrorMessage } from '../lib/pbErrors'
import { fileUrl, getRun, watchRun, type PbFrame } from '../lib/runsDb'
import { useAuthUser } from '../lib/useAuthUser'
import type { RunDetail } from '../types'

/** 실행 화면: PocketBase의 실행 기록(runs)과 녹화 사진(frames)을 실시간으로 받아 그린다. 같은 프로젝트 멤버도 같이 본다 */
export function LiveRun() {
  const id = useParams<{ id: string }>().id ?? ''
  // key: 다른 실행으로 이동하면 상태를 처음부터 다시 받는다
  return <LiveRunStream key={id} id={id} />
}

type Live = { run: RunDetail; by: string; byName?: string }

/** 처음 읽은 사진과 구독으로 받은 사진이 겹칠 수 있어 같은 사진은 한 번만 넣는다 */
const addFrame = (s: Live, f: PbFrame): Live =>
  (s.run.frames as PbFrame[] | undefined)?.some((x) => x.recordId === f.recordId) ? s : { ...s, run: { ...s.run, frames: [...(s.run.frames ?? []), f] } }

function LiveRunStream({ id }: { id: string }) {
  const [live, setLive] = useState<Live | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let alive = true
    let stop: (() => Promise<void>) | null = null
    getRun(pb, id).then(
      async ({ run, frames, requestedBy, requestedByName }) => {
        if (!alive) return
        setLive({ run: { ...run, frames }, by: requestedBy, byName: requestedByName })
        if (run.status !== 'running') return // 끝난 실행은 구독하지 않는다
        stop = await watchRun(pb, id, {
          run: (r) => setLive((s) => s && { ...s, run: { ...r, frames: s.run.frames } }),
          frame: (f) => setLive((s) => s && addFrame(s, f)),
        })
        if (!alive) void stop()
      },
      () => alive && setMissing(true),
    )
    return () => {
      alive = false
      void stop?.()
    }
  }, [id])

  if (missing) return <RunNotFound />
  if (!live) return <Loading>실행 정보를 불러오는 중입니다.</Loading>
  return <LiveRunBody {...live} />
}

function LiveRunBody({ run, by, byName }: Live) {
  const me = useAuthUser()?.id
  const token = useFileToken()
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState<string | null>(null)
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
          <p className="mt-1 text-caption text-mute">{byName ?? '멤버'}님이 실행{done ? '했습니다' : ' 중'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-5 pt-1">
          <StepProgress steps={run.steps} t={t} />
          {/* 멈추기는 돌린 사람에게만 (그 사람의 실행 프로그램이 Ego를 멈춘다) */}
          {!done && by === me && (
            <button
              type="button"
              className={btn.secondary}
              disabled={stopping}
              onClick={() => {
                setStopping(true)
                setStopError(null)
                cancelRunJob(pb, run.id).catch((e: unknown) => {
                  setStopError(pbErrorMessage(e))
                  setStopping(false)
                })
              }}
            >
              {stopping ? '멈추는 중…' : '멈추기'}
            </button>
          )}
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
      {stopError && (
        <p role="alert" className="text-meta text-fail">
          {stopError}
        </p>
      )}
      <RunView run={run} t={t} finished={done} frameUrl={(f) => (token ? fileUrl(pb, 'frames', (f as PbFrame).recordId, f.file, token) : undefined)} />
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

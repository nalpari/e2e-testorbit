import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useParams } from 'next/navigation'
import type { SourceRepo } from '../../shared/project.ts'
import { CopyButton } from '../components/CopyButton'
import { FailureAnalysis } from '../components/FailureAnalysis'
import { RunCrumb } from '../components/RunCrumb'
import { EXPORTED_EVENT } from '../components/Downloads'
import { DangerConfirm, EditedConfirm } from '../components/StepPreview'
import { StepList } from '../components/RunView'
import { btn } from '../components/styles'
import { FullscreenButton, Loading, Panel, StatusBadge } from '../components/ui'
import { VirtualScreen } from '../components/VirtualScreen'
import { api } from '../lib/api'
import { useFileToken } from '../lib/fileToken'
import { db, pb } from '../lib/pb'
import type { PbProjectView } from '../lib/projectsDb'
import { fileUrl, getRun, type PbFrame } from '../lib/runsDb'
import { activeStepAt, formatClock, frameAt, keyAt, pointerAt } from '../lib/timeline'
import { runSummaryText } from '../lib/summary'
import { playerKey } from '../lib/shortcuts'
import { usePlayback } from '../lib/usePlayback'
import { useRunTest } from '../lib/useRunTest'
import type { ExportItem, RunDetail } from '../types'
import { RunNotFound } from './LiveRun'

export function Result() {
  const id = useParams<{ id: string }>().id ?? ''
  const [run, setRun] = useState<RunDetail | null | 'missing'>(null)
  useEffect(() => {
    getRun(pb, id).then(
      ({ run: r, frames }) => setRun({ ...r, frames }),
      () => setRun('missing'),
    )
  }, [id])
  if (run === 'missing') return <RunNotFound />
  if (!run) return <Loading>실행 기록을 불러오는 중입니다.</Loading>
  return <ResultBody key={run.id} run={run} onChange={setRun} />
}

function ResultBody({ run, onChange }: { run: RunDetail; onChange: (r: RunDetail) => void }) {
  // 다시 실행과 "원인 찾기"에 쓰는 프로젝트. 멤버에서 빠졌거나 못 읽으면 다시 실행 버튼만 막힌다
  const [project, setProject] = useState<PbProjectView | null>(null)
  useEffect(() => {
    if (run.projectId) db.getProject(run.projectId).then(setProject, () => setProject(null))
  }, [run.projectId])
  const runner = useRunTest(project, run.testId)
  const source: { sourceRepo?: SourceRepo } | undefined = project ? { sourceRepo: project.sourceRepo } : undefined
  const token = useFileToken()
  const imageUrl = (collection: 'runs' | 'frames', recordId: string, file: string) => (token ? fileUrl(pb, collection, recordId, file, token) : undefined)
  const total = run.durationSec
  const player = usePlayback(total)
  // 최신 값을 ref로 들고 있어 keydown 리스너는 한 번만 등록한다
  const keyRef = useRef({ player, total })
  useEffect(() => {
    keyRef.current = { player, total }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = playerKey({ key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, target: e.target as HTMLElement | null })
      if (!k) return
      e.preventDefault()
      const { player: p, total: tot } = keyRef.current
      if (k === 'toggle') p.toggle()
      else p.seek(k === 'back' ? Math.max(0, p.t - 5) : Math.min(tot, p.t + 5))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const current = activeStepAt(run.steps, player.t)
  const frame = frameAt(run.frames, player.t)
  const mouse = pointerAt(run.frames, player.t)
  const failedStep = run.failure && run.steps.find((s) => s.id === run.failure!.stepId)
  const passed = run.status === 'passed'
  const playerRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const exportHtml = async () => {
    setExporting(true)
    setExportError('')
    try {
      const detail = await api<ExportItem>(`/runs/${run.id}/export`, {})
      window.dispatchEvent(new CustomEvent(EXPORTED_EVENT, { detail }))
    } catch (e) {
      setExportError((e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <RunCrumb run={run} />
      <Panel className="flex items-center justify-between gap-8 p-6">
        <div className="flex min-w-0 items-start gap-4">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${passed ? 'bg-pass-deep text-pass' : 'bg-fail-deep text-fail-soft'}`} aria-hidden="true">
            <svg viewBox="0 0 20 20" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {passed ? <path d="m5 10.5 3.2 3L15 6.5" /> : <path d="M6.5 6.5l7 7M13.5 6.5l-7 7" />}
            </svg>
          </span>
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-heading font-semibold text-balance" title={run.title}>
              {run.title}
            </h2>
            <dl className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-caption">
              <div className="flex items-center gap-2">
                <dt className="text-mute">결과</dt>
                <dd>
                  <StatusBadge status={passed ? 'passed' : 'failed'} />
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-mute">단계</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {run.steps.filter((s) => s.result === 'passed').length} / {run.steps.length} 성공
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-mute">걸린 시간</dt>
                <dd className="font-mono text-ink tabular-nums">{formatClock(total)}</dd>
              </div>
              <div className="flex min-w-0 gap-2">
                <dt className="text-mute">대상</dt>
                <dd className="truncate font-mono text-orbit">{run.url}</dd>
              </div>
            </dl>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <CopyButton text={runSummaryText(run)} />
          <button type="button" className={btn.secondary} disabled={exporting} onClick={exportHtml}>
            {exporting ? '내보내는 중…' : 'HTML로 내보내기'}
          </button>
          {run.testId && (
            <button type="button" className={btn.primary} disabled={runner.starting || !project} onClick={() => runner.run()}>
              {runner.starting ? '실행 준비 중…' : '다시 실행'}
            </button>
          )}
        </div>
      </Panel>
      {(runner.error || exportError) && (
        <p role="alert" className="rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
          {runner.error || exportError}
        </p>
      )}
      {runner.edited && <EditedConfirm message={runner.edited} onConfirm={() => runner.run(false, true)} onCancel={runner.dismiss} starting={runner.starting} />}
      {runner.danger && <DangerConfirm items={runner.danger} onConfirm={() => runner.run(true, true)} onCancel={runner.dismiss} starting={runner.starting} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel className="self-start p-4">
          <div ref={playerRef} className="player mx-auto w-[90%]">
            <h3 className="sr-only">녹화 영상</h3>
            <VirtualScreen
              url={run.url}
              frame={current.frame}
              image={frame && imageUrl('frames', (frame as PbFrame).recordId, frame.file)}
              pointer={mouse.pointer}
              pointerClick={mouse.click}
              keyPress={keyAt(run.steps, player.t)}
              click={current.click && player.t < (current.startSec ?? 0) + (current.durationSec ?? 0) ? current.click : undefined}
              badge={
                <>
                  <span className="flex h-7 shrink-0 items-center rounded-lg border border-line bg-raised-2 px-2.5 text-caption text-ink-2">녹화 재생</span>
                  <FullscreenButton target={playerRef} />
                </>
              }
            />
            <div className="mt-4 flex items-center gap-3">
              <button type="button" onClick={player.toggle} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-void shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] transition-[background-color,transform] duration-150 hover:bg-white active:scale-95" aria-label={player.playing ? '일시정지' : '재생'}>
                <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden="true">
                  {player.playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 3l8 5-8 5z" />}
                </svg>
              </button>
              <div className="relative flex-1">
                <input
                  type="range"
                  min={0}
                  max={total}
                  step={0.1}
                  value={player.t}
                  onChange={(e) => player.seek(Number(e.target.value))}
                  aria-label="재생 위치"
                  className="scrub w-full"
                  style={{ '--p': `${(player.t / (total || 1)) * 100}%` } as CSSProperties}
                />
                {/* 단계 시작 지점 표시 */}
                <div className="pointer-events-none absolute inset-x-[8px] -bottom-1.5 h-1.5" aria-hidden="true">
                  {run.steps.map((s) => (
                    <span key={s.id} className={`absolute h-1.5 w-px ${s.result === 'failed' ? 'bg-fail' : 'bg-mute'}`} style={{ left: `${((s.startSec ?? 0) / (total || 1)) * 100}%` }} />
                  ))}
                </div>
              </div>
              <span className="shrink-0 text-right whitespace-nowrap text-caption text-ink-2 tabular-nums">
                {formatClock(player.t)} / {formatClock(total)}
              </span>
              <div role="group" aria-label="재생 속도" className="flex shrink-0 rounded-full border border-line p-0.5">
                {[0.5, 1, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => player.setRate(r)}
                    aria-pressed={player.rate === r}
                    className={`h-7 rounded-full px-2 text-caption tabular-nums transition-colors ${player.rate === r ? 'bg-raised-2 text-orbit' : 'text-ink-2 hover:text-ink'}`}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 text-caption text-mute">Space 재생 · ←/→ 5초</p>
          </div>
        </Panel>

        <Panel className="p-4">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 className="text-[15px] leading-[22px] font-semibold">단계 타임라인</h3>
            <span className="font-mono text-caption font-medium text-orbit tabular-nums">{run.steps.length} STEPS</span>
          </div>
          <p className="mb-3 text-meta text-mute">단계를 누르면 녹화의 그 시점으로 이동합니다.</p>
          <StepList steps={run.steps} t={total} selectedId={current.id} onSelect={(s) => player.seek(s.startSec ?? 0)} />
        </Panel>
      </div>

      {run.failure && failedStep && (
        <Panel className="grid gap-6 p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="min-w-0">
            <h3 className="text-title leading-snug font-semibold text-balance">
              실패한 단계: {failedStep.title}
            </h3>
            <p className="mt-2 text-body leading-relaxed text-ink-2">{run.failure.message}</p>
            {(run.failure.expected || run.failure.actual) && (
              <dl className="mt-5 grid gap-px overflow-hidden rounded-xl border border-line bg-line text-meta">
                <div className="bg-deck px-4 py-3">
                  <dt className="text-mute">기대값</dt>
                  <dd className="mt-1 text-ink">{run.failure.expected ?? '-'}</dd>
                </div>
                <div className="bg-deck px-4 py-3">
                  <dt className="text-mute">실제값</dt>
                  <dd className="mt-1 text-fail">{run.failure.actual ?? '-'}</dd>
                </div>
              </dl>
            )}
            <FailureAnalysis run={run} source={source} onAnalyzed={(a) => onChange({ ...run, analysis: a })} />
          </div>
          <figure className="min-w-0">
            <figcaption className="mb-2 text-meta text-mute">실패 시점 스크린샷</figcaption>
            <VirtualScreen url={run.url} frame={failedStep.frame} image={failedStep.screenshot && imageUrl('runs', run.id, failedStep.screenshot)} />
          </figure>
        </Panel>
      )}
    </div>
  )
}

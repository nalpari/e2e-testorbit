// 실행 화면의 본체: 왼쪽 단계 목록, 오른쪽 가상 화면, 아래 로그.
// 앱의 실행 화면과 소개 페이지 히어로가 같은 컴포넌트를 쓴다.
import { useEffect, useRef } from 'react'
import { runFileUrl } from '../lib/api'
import { activeStepAt, formatClock, frameAt, keyAt, pointerAt, stepStatusAt, totalSec } from '../lib/timeline'
import type { Frame, LogLine, RunDetail, TestStep } from '../types'
import { FullscreenButton, StatusBadge, StepNode } from './ui'
import { VirtualScreen } from './VirtualScreen'

/**
 * finished: 실행이 끝났는지. 정하지 않으면 모의 재생처럼 마지막 단계 끝 시각으로 판단한다.
 * frameUrl: 녹화 사진 주소. 정하지 않으면 로컬 서버 주소(소개 페이지 모의 화면은 사진이 없다)
 */
export function RunView({
  run,
  t,
  finished = t >= totalSec(run.steps),
  frameUrl = (f) => runFileUrl(run.id, 'frames', f.file),
}: {
  run: RunDetail
  t: number
  finished?: boolean
  frameUrl?: (f: Frame) => string | undefined
}) {
  const active = activeStepAt(run.steps, t)
  const activeRunning = stepStatusAt(active, t) === 'running'
  const frame = frameAt(run.frames, t)
  const mouse = pointerAt(run.frames, t)
  const screenRef = useRef<HTMLDivElement>(null)

  return (
    <div className="grid min-h-0 grid-cols-[minmax(240px,300px)_1fr] gap-4">
      <StepList steps={run.steps} t={t} />
      <div className="flex min-w-0 flex-col gap-3">
        <div ref={screenRef} className="player">
          <VirtualScreen
            url={run.url}
            frame={active.frame}
            image={frame && frameUrl(frame)}
            pointer={mouse.pointer}
            pointerClick={mouse.click}
            keyPress={keyAt(run.steps, t)}
            click={activeRunning ? active.click : undefined}
            badge={
              <>
                <div className="flex h-7 shrink-0 items-center gap-2 rounded-lg border border-line bg-raised-2 px-2.5 text-caption font-medium text-ink">
                  {finished ? (
                    <span className="text-mute">녹화 끝</span>
                  ) : (
                    <>
                      <span className="rec-dot size-1.5 rounded-full bg-fail" aria-hidden="true" />
                      REC
                    </>
                  )}
                  <span className="text-ink-2 tabular-nums">{formatClock(t)}</span>
                </div>
                {/* 실제 녹화가 있을 때만(소개 페이지 모의 화면에는 없음) */}
                {!!run.frames?.length && <FullscreenButton target={screenRef} />}
              </>
            }
          />
        </div>
        <LogPanel logs={run.logs} t={t} />
      </div>
    </div>
  )
}

export function StepList({ steps, t, onSelect, selectedId }: { steps: TestStep[]; t: number; onSelect?: (s: TestStep) => void; selectedId?: string }) {
  return (
    <ol className="flex min-h-0 flex-col gap-2" aria-label="테스트 단계">
      {steps.map((s, i) => {
        const status = stepStatusAt(s, t)
        const highlight = status === 'running' || s.id === selectedId
        const body = (
          <>
            <StepNode index={i} status={status} />
            <span className="min-w-0 flex-1">
              <span className={`block text-[15px] leading-[22px] font-semibold ${status === 'pending' ? 'text-ink-2' : 'text-ink'}`}>{s.title}</span>
              <span className="block font-mono text-caption text-mute tabular-nums">{s.startSec === undefined ? '--:--' : formatClock(s.startSec)}</span>
            </span>
            <StatusBadge status={status} />
          </>
        )
        // 단계마다 테두리 있는 카드. 지금 단계(또는 고른 단계)는 청록 테두리
        const cls = `flex w-full items-center gap-3 rounded-2xl border bg-raised px-4 py-3 text-left transition-colors duration-150 ${highlight ? 'border-orbit' : 'border-line'}`
        return (
          <li key={s.id}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(s)} className={`${cls} hover:bg-raised-2`} aria-label={`${i + 1}단계 ${s.title}, ${formatClock(s.startSec ?? 0)}로 이동`}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

const levelColor: Record<LogLine['level'], string> = { info: 'text-ink-2', action: 'text-ink', error: 'text-fail' }

function LogPanel({ logs, t }: { logs: LogLine[]; t: number }) {
  const visible = logs.filter((l) => l.atSec <= t)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight // 새 줄이 오면 맨 아래로
  }, [visible.length])

  return (
    <div ref={ref} className="h-[132px] overflow-y-auto rounded-xl border border-line bg-deck px-4 py-3 shadow-[inset_0_1px_3px_rgb(0_0_0/0.4)]" aria-label="실시간 로그" role="log">
      {visible.length === 0 && <div className="text-meta text-mute">브라우저를 준비하고 있습니다.</div>}
      {visible.map((l, i) => (
        <div key={i} className="flex gap-3 font-mono text-caption leading-[1.7]">
          <span className="shrink-0 text-mute tabular-nums">{formatClock(l.atSec)}</span>
          <span className={levelColor[l.level]}>{l.text}</span>
        </div>
      ))}
    </div>
  )
}

/** 단계별 상태를 한 줄 막대로 보여 주는 진행 표시 */
export function StepProgress({ steps, t }: { steps: TestStep[]; t: number }) {
  const done = steps.filter((s) => {
    const st = stepStatusAt(s, t)
    return st === 'passed' || st === 'failed'
  }).length
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" aria-hidden="true">
        {steps.map((s) => {
          const st = stepStatusAt(s, t)
          const color = { pending: 'bg-ink/12', running: 'bg-sun', passed: 'bg-pass', failed: 'bg-fail' }[st]
          return <span key={s.id} className={`h-1.5 w-6 rounded-full transition-colors duration-200 ${color}`} />
        })}
      </div>
      <span className="text-meta whitespace-nowrap text-ink-2 tabular-nums">
        {done} / {steps.length} 단계
      </span>
    </div>
  )
}

// 여러 화면에서 같이 쓰는 작은 부품들.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { StepStatus } from '../types'

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {/* 청록 궤도, 라벤더 테두리 행성, 호박색 위성. public/favicon.svg와 같은 그림 */}
      <svg viewBox="0 0 32 32" className="size-7" fill="none" aria-hidden="true">
        <ellipse cx="16" cy="16" rx="13" ry="5.5" transform="rotate(-24 16 16)" stroke="var(--color-orbit)" strokeWidth="1.5" strokeOpacity="0.85" />
        <circle cx="16" cy="16" r="6" fill="#1b2121" stroke="#bfc4f0" strokeWidth="1.5" />
        <circle cx="26.5" cy="11.2" r="2.2" fill="var(--color-sun)" />
      </svg>
      <span className="font-display text-[18px] font-semibold tracking-[-0.02em]">TestOrbit</span>
    </span>
  )
}

const statusStyle: Record<StepStatus, { label: string; cls: string }> = {
  pending: { label: '대기', cls: 'text-mute border-line' },
  running: { label: '진행 중', cls: 'text-sun border-transparent bg-sun/15' },
  passed: { label: '성공', cls: 'text-pass-soft border-transparent bg-pass-deep' },
  failed: { label: '실패', cls: 'text-fail-soft border-transparent bg-fail-deep' },
}

export function StatusBadge({ status }: { status: StepStatus }) {
  const s = statusStyle[status]
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-caption font-medium ${s.cls}`}>
      {s.label}
    </span>
  )
}

const nodeStyle: Record<StepStatus, string> = {
  pending: 'border-line bg-lilac-deep text-lilac',
  running: 'border-sun/60 bg-sun/15 text-sun',
  passed: 'border-line bg-lilac-deep text-lilac',
  failed: 'border-fail/50 bg-fail-deep text-fail-soft',
}

/** 단계 번호 동그라미. 색은 그 단계의 상태 */
export function StepNode({ index, status }: { index: number; status: StepStatus }) {
  return <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-caption font-medium tabular-nums ${nodeStyle[status]}`}>{index + 1}</span>
}

/** 불러오는 중 표시 */
export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none ${className}`} aria-hidden="true" />
}

/** 화면 전체를 불러오는 동안 보여 주는 한 줄 */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-center gap-2.5 text-body text-mute">
      <Spinner className="text-ink-2" />
      {children}
    </p>
  )
}

export function StatusDot({ status }: { status: StepStatus }) {
  const color = { pending: 'bg-mute/50', running: 'bg-sun', passed: 'bg-pass', failed: 'bg-fail' }[status]
  return <span className={`inline-block size-2 shrink-0 rounded-full ${color}`} aria-hidden="true" />
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  // 그림자 대신 면 색 한 단계와 테두리로 바탕과 나눈다
  return <section className={`rounded-[20px] border border-line bg-panel ${className}`}>{children}</section>
}

/**
 * 고정된 논리 크기(width×height)로 그린 내용을 부모 너비에 맞춰 통째로 축소한다.
 * 가상 화면의 클릭 좌표가 화면 크기와 상관없이 같은 자리에 찍히게 하려는 것.
 */
/** target(녹화 화면 등)을 전체 화면으로 키우는 버튼. Esc로도 나온다. 브라우저가 막아 두면 숨긴다 */
export function FullscreenButton({ target }: { target: RefObject<HTMLElement | null> }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const sync = () => setOn(!!target.current && document.fullscreenElement === target.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [target])
  if (!document.fullscreenEnabled) return null
  const label = on ? '전체 화면 끝내기' : '전체 화면'
  return (
    <button
      type="button"
      onClick={() => (on ? document.exitFullscreen() : target.current?.requestFullscreen())}
      aria-label={label}
      title={label}
      className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-raised-2 text-ink-2 transition-colors hover:text-ink"
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {on ? <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" /> : <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" />}
      </svg>
    </button>
  )
}

export function ScaledFrame({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [width])
  return (
    <div ref={ref} className="relative w-full overflow-hidden" style={{ aspectRatio: `${width} / ${height}` }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  )
}

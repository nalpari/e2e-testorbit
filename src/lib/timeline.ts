import type { Frame, StepStatus, TestStep } from '../types'

/** 녹화 시각 t(초)에 이 단계가 어떤 상태인지. 끝 시각이 아직 없으면 진행 중이다 */
export function stepStatusAt(step: TestStep, t: number): StepStatus {
  if (step.startSec === undefined || t < step.startSec) return 'pending'
  if (step.durationSec === undefined || t < step.startSec + step.durationSec) return 'running'
  return step.result ?? 'pending'
}

/** 시각 t에 화면에 보여야 할 단계: t 이전에 시작한 마지막 단계 (없으면 첫 단계) */
export function activeStepAt(steps: TestStep[], t: number): TestStep {
  return steps.findLast((s) => s.startSec !== undefined && s.startSec <= t) ?? steps[0]
}

/** 전체 실행 길이(초): 끝난 단계 중 가장 늦게 끝난 시각 */
export function totalSec(steps: TestStep[]): number {
  return Math.max(0, ...steps.map((s) => (s.startSec ?? 0) + (s.durationSec ?? 0)))
}

/** 시각 t에 보여 줄 녹화 프레임: t 이전의 마지막 프레임 */
export function frameAt(frames: Frame[] | undefined, t: number): Frame | undefined {
  return frames?.findLast((f) => f.atSec <= t) ?? frames?.[0]
}

/** 시각 t에 클릭 표시를 보여 줄 프레임: t 전 within초 안에 누른 마지막 클릭(누른 시각 기준). 페이지가 바뀐 뒤에도 어디를 눌렀는지 보이게 1초 */
export function clickAt(frames: Frame[] | undefined, t: number, within = 1.0): Frame | undefined {
  return frames?.findLast((f) => !!f.ptr?.click && f.ptr.click.atSec <= t && t - f.ptr.click.atSec <= within)
}

/**
 * 시각 t에 그릴 마우스: 커서 위치와 클릭 표시(누른 자리, key가 바뀌면 다시 뜸).
 * Ego가 마우스를 옮기자마자 누르면 그 전 프레임엔 위치가 없으므로, 클릭을 알아챈 프레임 전까지는 커서를 누른 자리에 둔다
 */
export function pointerAt(frames: Frame[] | undefined, t: number) {
  const frame = frameAt(frames, t)
  const pressed = clickAt(frames, t)
  const click = pressed?.ptr?.click && { x: pressed.ptr.click.x, y: pressed.ptr.click.y, key: pressed.file }
  const early = click && frame && frame.atSec < pressed.atSec
  return { pointer: early ? { x: click.x, y: click.y } : frame?.ptr, click: click || undefined }
}

/** 시각 t에 "Enter!"처럼 보여 줄 키: 키 누르기 단계가 시작한 뒤 within초 동안 */
export function keyAt(steps: TestStep[], t: number, within = 0.8): { key: string; id: string } | undefined {
  const s = steps.findLast((x) => x.type === 'press' && x.startSec !== undefined && x.startSec <= t && t - x.startSec <= within)
  return s?.value ? { key: s.value.trim(), id: s.id } : undefined
}

/** 125초 → "02:05" */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

import { describe, expect, it } from 'vitest'
import { demoRun } from '../mocks/data'
import { activeStepAt, clickAt, formatClock, frameAt, keyAt, pointerAt, stepStatusAt, totalSec } from './timeline'

const steps = demoRun.steps

describe('timeline', () => {
  it('단계 상태가 시각에 따라 대기 → 진행 중 → 결과로 바뀐다', () => {
    const s = steps[1]
    const start = s.startSec!
    expect(stepStatusAt(s, start - 0.1)).toBe('pending')
    expect(stepStatusAt(s, start)).toBe('running')
    expect(stepStatusAt(s, start + s.durationSec!)).toBe(s.result)
  })

  it('실제 실행: 시작하지 않은 단계는 대기, 끝 시각이 없는 단계는 진행 중이다', () => {
    expect(stepStatusAt({ id: 'a', title: '', action: '' }, 99)).toBe('pending')
    expect(stepStatusAt({ id: 'a', title: '', action: '', startSec: 1 }, 99)).toBe('running')
  })

  it('마지막 단계는 끝나면 실패로 표시된다 (데모 실행)', () => {
    const last = steps[steps.length - 1]
    expect(stepStatusAt(last, totalSec(steps))).toBe('failed')
  })

  it('시각에 맞는 현재 단계와 녹화 프레임을 고른다', () => {
    expect(activeStepAt(steps, 0).id).toBe(steps[0].id)
    expect(activeStepAt(steps, steps[3].startSec! + 0.5).id).toBe(steps[3].id)
    expect(activeStepAt(steps, 9999).id).toBe(steps[steps.length - 1].id)
    const frames = [{ atSec: 0.5, file: 'a' }, { atSec: 1, file: 'b' }]
    expect(frameAt(frames, 0)?.file).toBe('a')
    expect(frameAt(frames, 1.4)?.file).toBe('b')
    expect(frameAt(undefined, 1)).toBeUndefined()
  })

  it('시계 형식', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(125.9)).toBe('02:05')
  })
})

describe('clickAt', () => {
  const frames = [
    { atSec: 1, file: 'a', ptr: { x: 0.5, y: 0.5 } },
    { atSec: 1.1, file: 'b', ptr: { x: 0.5, y: 0.5, click: { x: 0.5, y: 0.5, atSec: 1.1 } } },
    { atSec: 1.2, file: 'c', ptr: { x: 0.5, y: 0.5 } },
    { atSec: 3, file: 'd', ptr: { x: 0.2, y: 0.2 } },
  ]
  it('시각 t 전 0.6초 안에 누른 프레임', () => {
    expect(clickAt(frames, 1.1)?.file).toBe('b')
    expect(clickAt(frames, 1.6)?.file).toBe('b')
  })
  it('누르기 전이거나 0.6초가 지났으면 없음', () => {
    expect(clickAt(frames, 1.05)).toBeUndefined()
    expect(clickAt(frames, 1.8)).toBeUndefined()
    expect(clickAt(undefined, 1)).toBeUndefined()
  })
  it('프레임 시각이 아니라 누른 시각부터 센다 (페이지가 바뀐 뒤에 알아챈 클릭)', () => {
    const late = [{ atSec: 2, file: 'n', ptr: { x: 0.3, y: 0.3, click: { x: 0.1, y: 0.1, atSec: 1.6 } } }]
    expect(clickAt(late, 1.7)?.file).toBe('n')
    expect(clickAt(late, 2.3)).toBeUndefined()
  })
})

describe('pointerAt', () => {
  // 1.0s 프레임엔 위치 없음 → 1.2s에 누름(페이지 바뀐 뒤 1.5s 프레임에서 알아챔) → 2.5s 다른 곳으로 이동
  const frames = [
    { atSec: 1, file: 'a' },
    { atSec: 1.5, file: 'b', ptr: { x: 0.4, y: 0.4, click: { x: 0.2, y: 0.3, atSec: 1.2 } } },
    { atSec: 2.5, file: 'c', ptr: { x: 0.9, y: 0.9 } },
  ]
  it('누른 뒤 알아채기 전 프레임에서는 커서를 누른 자리에', () => {
    expect(pointerAt(frames, 1.3)).toEqual({ pointer: { x: 0.2, y: 0.3 }, click: { x: 0.2, y: 0.3, key: 'b' } })
  })
  it('알아챈 프레임부터는 그 프레임의 위치, 링은 누른 자리', () => {
    expect(pointerAt(frames, 1.6)).toEqual({ pointer: { x: 0.4, y: 0.4, click: { x: 0.2, y: 0.3, atSec: 1.2 } }, click: { x: 0.2, y: 0.3, key: 'b' } })
  })
  it('클릭이 끝나면 커서만', () => {
    expect(pointerAt(frames, 2.6)).toEqual({ pointer: { x: 0.9, y: 0.9 }, click: undefined })
    expect(pointerAt(frames, 1.1)).toEqual({ pointer: undefined, click: undefined })
  })
})

describe('keyAt', () => {
  const s = (id: string, type: string, startSec: number, value?: string) => ({ id, type, title: id, action: type, value, startSec, durationSec: 1.8 })
  const steps = [s('a', 'fill', 3.4, '남산'), s('b', 'press', 3.8, 'Enter'), s('c', 'expectText', 5.6, '남산')]
  it('키 누르기 단계가 시작한 뒤 0.8초 동안 그 키', () => {
    expect(keyAt(steps, 3.8)).toEqual({ key: 'Enter', id: 'b' })
    expect(keyAt(steps, 4.5)).toEqual({ key: 'Enter', id: 'b' })
  })
  it('그 전이나 지난 뒤, 다른 종류의 단계에서는 없음', () => {
    expect(keyAt(steps, 3.7)).toBeUndefined()
    expect(keyAt(steps, 4.7)).toBeUndefined()
    expect(keyAt(steps, 5.7)).toBeUndefined()
  })
})

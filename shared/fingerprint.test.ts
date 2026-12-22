import { describe, expect, it } from 'vitest'
import { stepsFingerprint } from './fingerprint.ts'
import type { Step } from './steps.ts'

const goto: Step = { id: 's1', type: 'goto', title: '열기', value: 'https://example.com' }
const see: Step = { id: 's2', type: 'expectText', title: '확인', value: 'Example Domain' }

describe('stepsFingerprint', () => {
  it('같은 단계면 같은 값, id가 달라도 같은 값', () => {
    expect(stepsFingerprint([goto, see])).toBe(stepsFingerprint([goto, see]))
    expect(stepsFingerprint([{ ...goto, id: 'x' }, see])).toBe(stepsFingerprint([goto, see]))
  })
  it('내용이 한 글자만 달라도, 순서가 바뀌어도 다른 값', () => {
    expect(stepsFingerprint([goto, { ...see, value: 'Example Domains' }])).not.toBe(stepsFingerprint([goto, see]))
    expect(stepsFingerprint([see, goto])).not.toBe(stepsFingerprint([goto, see]))
  })
  it('16진수 8자리', () => {
    expect(stepsFingerprint([])).toMatch(/^[0-9a-f]{8}$/)
    expect(stepsFingerprint([goto])).toMatch(/^[0-9a-f]{8}$/)
  })
})

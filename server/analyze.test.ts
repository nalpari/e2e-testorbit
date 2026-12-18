import { describe, expect, it } from 'vitest'
import type { RunRecord } from '../shared/run.ts'
import { buildAnalysisPrompt, normalizeAnalysis } from './analyze.ts'

const run = {
  id: 'r1',
  title: '장바구니',
  url: 'http://localhost:5173',
  status: 'failed',
  startedAt: '',
  durationSec: 3,
  stepCount: 2,
  frames: [],
  steps: [
    { id: 's1', type: 'goto', title: '열기', value: 'http://localhost:5173', action: 'goto', result: 'passed' },
    { id: 's2', type: 'click', title: '담기 누르기', target: 'text=장바구니 담기', action: 'click text=장바구니 담기', result: 'failed' },
  ],
  logs: [{ atSec: 1, level: 'error', text: '실패: 버튼을 찾지 못했습니다' }],
  failure: { stepId: 's2', message: '버튼을 찾지 못했습니다', expected: 'text=장바구니 담기', actual: '없음' },
} as unknown as RunRecord

describe('buildAnalysisPrompt', () => {
  it('실패 단계·오류·기대값·스냅숏·CLAUDE.md가 들어간다', () => {
    const p = buildAnalysisPrompt({ run, snapshot: 'button "담기"', claudeMd: '# 프로젝트 규칙' })
    expect(p).toContain('담기 누르기')
    expect(p).toContain('← 실패')
    expect(p).toContain('버튼을 찾지 못했습니다')
    expect(p).toContain('text=장바구니 담기')
    expect(p).toContain('button "담기"')
    expect(p).toContain('# 프로젝트 규칙')
  })
  it('스냅숏이 없으면 (없음)으로 적는다', () => {
    expect(buildAnalysisPrompt({ run, snapshot: null, claudeMd: null })).toContain('(없음)')
  })
})

describe('normalizeAnalysis', () => {
  it('엉뚱한 값은 안전한 기본값으로', () => {
    const a = normalizeAnalysis({ kind: 'weird', cause: 1, locations: [{ file: 'a.ts', line: '12', note: 'x' }, { note: 'no file' }], readFiles: ['a.ts', 3] }, 'T')
    expect(a).toEqual({ kind: 'unknown', cause: '', fix: '', locations: [{ file: 'a.ts', note: 'x' }], readFiles: ['a.ts'], createdAt: 'T' })
  })
  it('정상 값은 그대로', () => {
    const a = normalizeAnalysis({ kind: 'test', cause: 'c', fix: 'f', locations: [{ file: 'a.ts', line: 3, note: 'n' }], readFiles: [] }, 'T')
    expect(a.kind).toBe('test')
    expect(a.locations[0].line).toBe(3)
  })
})

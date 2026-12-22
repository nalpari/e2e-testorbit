import { describe, expect, it } from 'vitest'
import type { BatchRecord, BatchResult } from '../../shared/project.ts'
import type { RunRecord } from '../../shared/run.ts'
import { batchSummaryText, runSummaryText } from './summary'

const steps = (results: ('passed' | 'failed' | undefined)[]) =>
  results.map((result, i) => ({ id: `s${i}`, title: i === 2 ? '세일 카테고리 주소 확인' : `단계${i}`, result })) as RunRecord['steps']

describe('runSummaryText', () => {
  it('성공 실행', () => {
    const run = { title: '남성 카테고리로 이동', url: 'http://localhost:5173', status: 'passed', durationSec: 2.4, steps: steps(['passed', 'passed', 'passed', 'passed']) } as RunRecord
    expect(runSummaryText(run)).toBe('[TestOrbit] 남성 카테고리로 이동 — 성공\n단계 4/4 성공 · 걸린 시간 00:02 · http://localhost:5173')
  })
  it('실패 실행은 실패 단계 줄이 붙는다', () => {
    const run = {
      title: '세일',
      url: 'http://x',
      status: 'failed',
      durationSec: 5,
      steps: steps(['passed', 'passed', 'failed', undefined]),
      failure: { stepId: 's2', message: "주소에 '/category/sale'가 들어 있지 않습니다." },
    } as RunRecord
    const lines = runSummaryText(run).split('\n')
    expect(lines[0]).toBe('[TestOrbit] 세일 — 실패')
    expect(lines[1]).toBe('단계 2/4 성공 · 걸린 시간 00:05 · http://x')
    expect(lines[2]).toBe("실패 단계: 3. 세일 카테고리 주소 확인 — 주소에 '/category/sale'가 들어 있지 않습니다.")
  })
})

describe('batchSummaryText', () => {
  const titles = { a: '로그인', b: '배너의 세일 상품 보기로 세일 페이지 이동', c: '장바구니' }
  const res = (testId: string, status: BatchResult['status']): BatchResult => ({ testId, runId: `r-${testId}`, status })
  const batch = (status: BatchRecord['status'], results: BatchResult[], testIds = ['a', 'b']) => ({ id: 'b1', projectId: 'p', startedAt: '', status, testIds, runIds: [], results })
  it('끝난 전체 실행', () => {
    expect(batchSummaryText('이랜드몰', batch('done', [res('a', 'passed'), res('b', 'failed')]), titles)).toBe('[TestOrbit] 이랜드몰 전체 실행 — 성공 1 / 실패 1\n실패: 배너의 세일 상품 보기로 세일 페이지 이동')
  })
  it('중단된 전체 실행', () => {
    const first = batchSummaryText('이랜드몰', batch('stopped', [res('a', 'passed')], ['a', 'b', 'c']), titles).split('\n')[0]
    expect(first).toBe('[TestOrbit] 이랜드몰 전체 실행 — 성공 1 / 실패 0 — 중단됨 (실행 안 한 테스트 2개)')
  })
})

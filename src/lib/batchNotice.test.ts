import { describe, expect, it } from 'vitest'
import type { ProjectView } from '../../shared/project.ts'
import type { ServerStatus } from './api'
import { batchNotice, endedBatch } from './batchNotice'

const view = (status: 'running' | 'done' | 'stopped') =>
  ({
    name: '이랜드몰',
    batch: { id: 'b1', status, results: [{ status: 'passed' }, { status: 'failed' }] },
  }) as unknown as ProjectView

describe('batchNotice', () => {
  it('끝난 전체 실행은 알림 글을 만든다', () => {
    expect(batchNotice(view('done'), 'b1')).toEqual({ title: '전체 실행 끝: 이랜드몰', body: '성공 1 / 실패 1' })
  })
  it('중지로 끝났으면 알리지 않는다', () => {
    expect(batchNotice(view('stopped'), 'b1')).toBeNull()
  })
  it('다른 전체 실행이면 알리지 않는다', () => {
    expect(batchNotice(view('done'), 'b2')).toBeNull()
  })
})

describe('endedBatch', () => {
  const A = { id: 'A', projectId: 'p' }
  const st = (batch: typeof A | null) => ({ ego: null, busy: false, tools: {}, dataDir: '', batch }) as unknown as ServerStatus
  it('실행 중 -> 없음: 끝난 실행', () => expect(endedBatch(A, st(null))).toEqual(A))
  it('실행 중 -> 서버 끊김: 끝난 것이 아니다', () => {
    expect(endedBatch(A, 'offline')).toBeNull()
    expect(endedBatch(A, null)).toBeNull()
  })
  it('없음 -> 실행 중: 없다', () => expect(endedBatch(null, st(A))).toBeNull())
  it('같은 실행이 계속 돌면 없다', () => expect(endedBatch(A, st(A))).toBeNull())
  it('A -> B: A가 끝났다', () => expect(endedBatch(A, st({ id: 'B', projectId: 'p' }))).toEqual(A))
})

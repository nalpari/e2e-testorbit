import { describe, expect, it } from 'vitest'
import { batchNotice } from './batchNotice'
import type { PbBatch } from './batchesDb'

const batch = (status: 'running' | 'done' | 'stopped') =>
  ({ id: 'b1', status, results: [{ status: 'passed' }, { status: 'failed' }] }) as unknown as PbBatch

describe('batchNotice', () => {
  it('끝난 전체 실행은 알림 글을 만든다', () => {
    expect(batchNotice('이랜드몰', batch('done'))).toEqual({ title: '전체 실행 끝: 이랜드몰', body: '성공 1 / 실패 1' })
  })
  it('중지로 끝났거나 아직 돌고 있으면 알리지 않는다', () => {
    expect(batchNotice('이랜드몰', batch('stopped'))).toBeNull()
    expect(batchNotice('이랜드몰', batch('running'))).toBeNull()
  })
})

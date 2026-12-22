import { describe, expect, it } from 'vitest'
import { STALE_MS, staleReason } from './jobs.ts'

const now = Date.parse('2026-12-21T06:00:00Z')
const ago = (ms: number) => new Date(now - ms).toISOString().replace('T', ' ') // PocketBase 날짜 모양

describe('staleReason', () => {
  it('켜질 때 작업 중이던 일감은 중단으로 본다', () =>
    expect(staleReason({ status: 'working', created: ago(1000) }, now)).toBe('실행 프로그램이 다시 켜져서 이 작업이 중단됐습니다. 다시 눌러 주세요.'))
  it('10분 넘게 기다린 일감은 건너뛴다', () =>
    expect(staleReason({ status: 'queued', created: ago(STALE_MS + 1000) }, now)).toBe('오래 기다린 요청이라 처리하지 않았습니다. 다시 눌러 주세요.'))
  it('방금 들어온 일감은 처리한다', () => expect(staleReason({ status: 'queued', created: ago(60_000) }, now)).toBeNull())
})

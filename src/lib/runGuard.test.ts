import { describe, expect, it } from 'vitest'
import { editedByOther } from './runGuard.ts'

const members = [
  { id: 'A', name: '주인A', email: 'a@test.local' },
  { id: 'B', name: '멤버B', email: 'b@test.local' },
]
// 이 PC 시간대 기준 12월 21일 낮 12:03 (화면도 이 PC 시간대로 보인다)
const at = (h: number, m: number) => new Date(2026, 11, 21, h, m).toISOString()

describe('editedByOther', () => {
  it('내가 고쳤으면 묻지 않는다', () => expect(editedByOther({ me: 'A', members, test: { updatedBy: 'A', updatedAt: at(12, 3) } })).toBeNull())
  it('다른 멤버가 고친 뒤 내가 안 돌렸으면 묻는다', () =>
    expect(editedByOther({ me: 'A', members, test: { updatedBy: 'B', updatedAt: at(12, 3) } })).toBe('멤버B님이 12월 21일 오후 12:03에 이 테스트를 고쳤습니다. 실행할까요?'))
  it('고친 뒤 내가 돌렸으면 묻지 않는다', () =>
    expect(editedByOther({ me: 'A', members, test: { updatedBy: 'B', updatedAt: at(12, 3) }, myLastRunAt: at(12, 10) })).toBeNull())
  it('내가 돌린 뒤 다른 멤버가 고쳤으면 묻는다', () =>
    expect(editedByOther({ me: 'A', members, test: { updatedBy: 'B', updatedAt: at(12, 30) }, myLastRunAt: at(12, 10) })).toMatch(/^멤버B님이/))
  it('공통 시작 단계를 더 늦게 고쳤으면 그 문구', () =>
    expect(editedByOther({ me: 'A', members, test: { updatedBy: 'B', updatedAt: at(12, 3) }, setup: { by: 'B', at: at(13, 0) } })).toBe(
      '멤버B님이 12월 21일 오후 01:00에 공통 시작 단계를 고쳤습니다. 실행할까요?',
    ))
  it('멤버 목록에 없는 사람이면 "다른 멤버"', () =>
    expect(editedByOther({ me: 'A', members, test: { updatedBy: 'Z', updatedAt: at(12, 3) } })).toMatch(/^다른 멤버님이/))
})

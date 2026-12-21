import { describe, expect, it } from 'vitest'
import { pbErrorMessage } from './pbErrors'

// PocketBase SDK 오류와 같은 모양의 가짜 오류(ClientResponseError는 message에 응답 문구를 담는다)
const err = (status: number, message = '') => ({ status, message, response: { message } })

describe('pbErrorMessage', () => {
  it('PocketBase가 꺼져 있으면 pnpm pb를 안내한다', () =>
    expect(pbErrorMessage(err(0, 'Failed to fetch'))).toBe('PocketBase에 연결하지 못했습니다. 터미널에서 pnpm pb를 실행했는지 확인하세요.'))
  it('404는 프로젝트가 없거나 멤버가 아님', () =>
    expect(pbErrorMessage(err(404, "The requested resource wasn't found."))).toBe('이 프로젝트를 찾을 수 없거나 멤버가 아닙니다.'))
  it('훅이 보낸 한국어 문구는 그대로', () =>
    expect(pbErrorMessage(err(404, '가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.'))).toBe('가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.'))
  it('입력 검사 오류(한국어 Error)도 그대로', () => expect(pbErrorMessage(new Error('단계는 1~50개여야 합니다.'))).toBe('단계는 1~50개여야 합니다.'))
  it('그 밖의 영어 오류는 다시 시도하라고 안내', () =>
    expect(pbErrorMessage(err(400, 'Failed to update record.'))).toBe('저장하지 못했습니다. 잠시 뒤 다시 시도하세요.'))
})

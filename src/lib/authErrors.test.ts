import { describe, expect, it } from 'vitest'
import { authErrorMessage, refreshFailure } from './authErrors'

// PocketBase SDK 오류와 같은 모양의 가짜 오류
const err = (status: number, data: object = {}) => ({ status, response: { data } })

describe('authErrorMessage', () => {
  it('연결 실패', () =>
    expect(authErrorMessage(err(0), 'login')).toBe('PocketBase에 연결하지 못했습니다. 터미널에서 pnpm pb를 실행한 뒤 다시 시도하세요.'))
  it('로그인 실패', () => expect(authErrorMessage(err(400), 'login')).toBe('이메일 또는 비밀번호가 맞지 않습니다.'))
  it('이미 가입한 이메일', () =>
    expect(authErrorMessage(err(400, { email: { code: 'validation_not_unique' } }), 'signup')).toBe('이미 가입한 이메일입니다. 로그인해 주세요.'))
  it('짧은 비밀번호', () =>
    expect(authErrorMessage(err(400, { password: { code: 'validation_min_text_constraint' } }), 'signup')).toBe('비밀번호는 8자 이상이어야 합니다.'))
  it('이메일 형식', () =>
    expect(authErrorMessage(err(400, { email: { code: 'validation_is_email' } }), 'signup')).toBe('이메일 형식이 맞지 않습니다.'))
  it('그 밖의 오류', () => expect(authErrorMessage(new Error('x'), 'signup')).toBe('가입하지 못했습니다. 잠시 뒤 다시 시도하세요.'))
})

describe('refreshFailure', () => {
  it.each([[401], [403], [404]])('%i → signedOut', (s) => expect(refreshFailure(err(s))).toBe('signedOut'))
  it.each([[0], [500]])('%i → offline', (s) => expect(refreshFailure(err(s))).toBe('offline'))
})
import { describe, expect, it } from 'vitest'
import { gateRedirect, hasValidAuthCookie, safeNext } from './authGate'

// 가짜 토큰: 가운데 칸에 내용(JSON)을 base64url 로 넣는다. 서명 칸은 아무 글자
const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.s`
// SDK가 만드는 쿠키 값과 같은 모양
const cookie = (token: string) => encodeURIComponent(JSON.stringify({ token, record: { id: 'u1' } }))
const now = 1_800_000_000

describe('hasValidAuthCookie', () => {
  it('만료 전 로그인 토큰이면 true', () => expect(hasValidAuthCookie(cookie(jwt({ type: 'auth', exp: now + 60 })), now)).toBe(true))
  it('URL 인코딩이 풀린 값도 받는다', () =>
    expect(hasValidAuthCookie(JSON.stringify({ token: jwt({ type: 'auth', exp: now + 60 }) }), now)).toBe(true))
  it.each([
    ['쿠키 없음', undefined],
    ['만료', cookie(jwt({ type: 'auth', exp: now - 1 }))],
    ['로그인 토큰 아님', cookie(jwt({ type: 'file', exp: now + 60 }))],
    ['빈 토큰(로그아웃)', cookie('')],
    ['JSON 아님', 'abc%'],
    ['토큰 모양 아님', cookie('not-a-jwt')],
  ])('%s → false', (_, v) => expect(hasValidAuthCookie(v, now)).toBe(false))
})

describe('safeNext', () => {
  it.each([
    ['/app/runs/r1/result?x=1', '/app/runs/r1/result?x=1'],
    ['/app', '/app'],
    [null, '/app'],
    ['/', '/app'],
    ['//evil.com/app', '/app'],
    ['https://evil.com/app', '/app'],
    ['/apple', '/app'],
    ['/app\\evil', '/app'],
  ])('%s → %s', (input, out) => expect(safeNext(input)).toBe(out))
})

describe('gateRedirect', () => {
  it('로그인 안 하고 앱 화면 → 로그인으로, 원래 주소를 next에', () =>
    expect(gateRedirect('/app/runs/r1/result', '?t=2', false)).toBe('/login?next=%2Fapp%2Fruns%2Fr1%2Fresult%3Ft%3D2'))
  it('로그인 안 하고 로그인·가입·소개 화면 → 그대로', () => {
    expect(gateRedirect('/login', '', false)).toBeNull()
    expect(gateRedirect('/signup', '', false)).toBeNull()
    expect(gateRedirect('/', '', false)).toBeNull()
  })
  it('로그인하고 로그인·가입 화면 → next 또는 /app', () => {
    expect(gateRedirect('/login', '?next=%2Fapp%2Fsettings', true)).toBe('/app/settings')
    expect(gateRedirect('/signup', '', true)).toBe('/app')
    expect(gateRedirect('/login', '?next=https%3A%2F%2Fevil.com', true)).toBe('/app')
  })
  it('로그인하고 앱 화면 → 그대로', () => expect(gateRedirect('/app', '', true)).toBeNull())
})

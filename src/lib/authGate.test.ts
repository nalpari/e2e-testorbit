import { describe, expect, it } from 'vitest'
import { gateRedirect, hasValidAuthCookie, safeNext } from './authGate'

// 쿠키에는 토큰 만료 시각(초)만 들어 있다
const now = 1_800_000_000

describe('hasValidAuthCookie', () => {
  it('만료 전이면 true', () => expect(hasValidAuthCookie(String(now + 60), now)).toBe(true))
  it.each([
    ['쿠키 없음', undefined],
    ['빈 값(로그아웃)', ''],
    ['만료', String(now - 1)],
    ['딱 지금 만료', String(now)],
    ['숫자 아님', 'abc'],
    ['숫자 뒤에 다른 글자', `${now + 60}abc`],
    ['소수·음수', '1.5'],
    ['예전 쿠키 모양(토큰 JSON)', encodeURIComponent(JSON.stringify({ token: 'h.e30.s' }))],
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

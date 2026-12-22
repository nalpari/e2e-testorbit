import { describe, expect, it } from 'vitest'
import { isInAppNav, type NavClick } from './leaveGuard'

const here = 'http://localhost:5180/app/projects/p1/tests/t1/edit'
const click = (over: Partial<NavClick> = {}): NavClick => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
  href: 'http://localhost:5180/app/history',
  target: '',
  download: false,
  ...over,
})

describe('isInAppNav', () => {
  it('같은 앱의 다른 화면으로 가는 왼쪽 클릭이면 true', () => {
    expect(isInAppNav(click(), here)).toBe(true)
    expect(isInAppNav(click({ target: '_self' }), here)).toBe(true)
  })
  it('새 탭, 다른 사이트, 다운로드, 보조 키, 이미 막힌 클릭은 false', () => {
    expect(isInAppNav(click({ target: '_blank' }), here)).toBe(false)
    expect(isInAppNav(click({ href: 'https://example.com/' }), here)).toBe(false)
    expect(isInAppNav(click({ download: true }), here)).toBe(false)
    expect(isInAppNav(click({ ctrlKey: true }), here)).toBe(false)
    expect(isInAppNav(click({ button: 1 }), here)).toBe(false)
    expect(isInAppNav(click({ defaultPrevented: true }), here)).toBe(false)
    expect(isInAppNav(click({ href: null }), here)).toBe(false)
  })
  it('지금 화면과 같은 주소(해시만 다른 경우 포함)면 false', () => {
    expect(isInAppNav(click({ href: here }), here)).toBe(false)
    expect(isInAppNav(click({ href: `${here}#main` }), here)).toBe(false)
  })
})

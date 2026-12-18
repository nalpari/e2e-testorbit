import { describe, expect, it } from 'vitest'
import { matchesQuery, playerKey } from './shortcuts'

const ev = (key: string, over: Record<string, unknown> = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, target: { tagName: 'BODY' }, ...over })

describe('playerKey', () => {
  it('maps Space and arrows', () => {
    expect(playerKey(ev(' '))).toBe('toggle')
    expect(playerKey(ev('ArrowLeft'))).toBe('back')
    expect(playerKey(ev('ArrowRight'))).toBe('forward')
    expect(playerKey(ev('a'))).toBeNull()
  })
  it('ignores modifier combos', () => {
    expect(playerKey(ev('ArrowRight', { ctrlKey: true }))).toBeNull()
    expect(playerKey(ev(' ', { altKey: true }))).toBeNull()
    expect(playerKey(ev(' ', { metaKey: true }))).toBeNull()
  })
  it('playerKey ignores inputs', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON']) expect(playerKey(ev(' ', { target: { tagName } }))).toBeNull()
    expect(playerKey(ev(' ', { target: { tagName: 'DIV', isContentEditable: true } }))).toBeNull()
    expect(playerKey(ev(' ', { target: null }))).toBe('toggle')
  })
})

describe('matchesQuery', () => {
  const run = { title: 'Login Flow', url: 'https://example.com/Signin' }
  it('ignores case and matches title or url', () => {
    expect(matchesQuery(run, 'login')).toBe(true)
    expect(matchesQuery(run, 'SIGNIN')).toBe(true)
    expect(matchesQuery(run, 'nope')).toBe(false)
  })
  it('blank query matches everything', () => {
    expect(matchesQuery(run, '   ')).toBe(true)
    expect(matchesQuery(run, '')).toBe(true)
  })
})

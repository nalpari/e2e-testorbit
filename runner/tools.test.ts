import { describe, expect, it } from 'vitest'
import { firstLine, mergePath } from './tools.ts'

describe('mergePath', () => {
  it('removes duplicates, expands %VAR% and drops empty entries', () => {
    expect(mergePath('C:\\A;C:\\B', 'C:\\B;%USERPROFILE%\\x;')).toBe('C:\\A;C:\\B;' + process.env.USERPROFILE + '\\x')
  })
  it('dedupes case-insensitively, keeping the first spelling and order', () => {
    expect(mergePath('C:\\A;C:\\B', 'c:\\a;C:\\C')).toBe('C:\\A;C:\\B;C:\\C')
  })
})

describe('firstLine', () => {
  it('returns the first non-empty line, trimmed', () => {
    expect(firstLine('ego-browser 0.6\nmore')).toBe('ego-browser 0.6')
  })
  it('returns null for blank output', () => {
    expect(firstLine('  \n')).toBeNull()
  })
})

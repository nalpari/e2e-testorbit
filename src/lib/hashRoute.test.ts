import { describe, expect, it } from 'vitest'
import { hashRoute } from './hashRoute'

describe('hashRoute', () => {
  it('예전 해시 주소를 새 주소로 바꾼다', () => {
    expect(hashRoute('#/app/runs/r1/result')).toBe('/app/runs/r1/result')
    expect(hashRoute('#/app')).toBe('/app')
  })
  it('해시 주소가 아니면 null', () => {
    expect(hashRoute('')).toBeNull()
    expect(hashRoute('#main')).toBeNull()
    expect(hashRoute('#/')).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { stepError } from '../shared/steps.ts'
import { exampleProject } from './example.ts'

describe('exampleProject', () => {
  it('이름이 정해져 있고 테스트가 2개다', () => {
    const p = exampleProject()
    expect(p.name).toBe('예시: 위키백과')
    expect(p.tests).toHaveLength(2)
  })

  it('모든 단계가 검사를 통과한다', () => {
    const p = exampleProject()
    for (const t of p.tests) for (const s of t.steps) expect(stepError(s, p.url), s.title).toBeNull()
  })
})

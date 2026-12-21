import { describe, expect, it } from 'vitest'
import { orderTests } from './projectsDb.ts'

const t = (id: string, createdAt: string) => ({ id, createdAt })
const ids = (xs: { id: string }[]) => xs.map((x) => x.id)

describe('orderTests', () => {
  const tests = [t('a', '2026-01-01'), t('b', '2026-01-02'), t('c', '2026-01-03')]

  it('order대로 놓는다', () => expect(ids(orderTests(tests, ['c', 'a', 'b']))).toEqual(['c', 'a', 'b']))
  it('지운 테스트의 id는 건너뛴다', () => expect(ids(orderTests(tests, ['x', 'b', 'a', 'c']))).toEqual(['b', 'a', 'c']))
  it('order에 없는 테스트는 만든 순서대로 뒤에 붙인다', () => expect(ids(orderTests(tests, ['b']))).toEqual(['b', 'a', 'c']))
  it('같은 id가 두 번 있어도 한 번만', () => expect(ids(orderTests(tests, ['a', 'a', 'b', 'c']))).toEqual(['a', 'b', 'c']))
  it('order가 배열이 아니면 만든 순서', () => {
    expect(ids(orderTests([tests[2], tests[0], tests[1]], null))).toEqual(['a', 'b', 'c'])
  })
})

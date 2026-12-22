import { describe, expect, it } from 'vitest'
import { batchChanges, branchOk, parseRepo, reorderedTests, retargetTests, withSetup, type TestCase } from './project.ts'
import type { Step } from './steps.ts'

const t = (id: string, url = 'http://localhost:5173', goto?: string): TestCase => ({
  id,
  title: id,
  url,
  steps: [{ id: 's1', type: 'goto', title: '열기', value: goto ?? url }],
  createdAt: '',
  updatedAt: '',
})

describe('reorderedTests', () => {
  it('순열이면 새 순서로 돌려준다', () => {
    expect(reorderedTests([t('a'), t('b'), t('c')], ['c', 'a', 'b'])!.map((x) => x.id)).toEqual(['c', 'a', 'b'])
  })
  it('빠지거나 중복되거나 모르는 id면 null', () => {
    const ts = [t('a'), t('b')]
    expect(reorderedTests(ts, ['a'])).toBeNull()
    expect(reorderedTests(ts, ['a', 'a'])).toBeNull()
    expect(reorderedTests(ts, ['a', 'x'])).toBeNull()
  })
})

describe('retargetTests', () => {
  it('시작 주소와 goto 주소의 앞부분을 바꾸고 뒤 경로는 남긴다', () => {
    const ts = [t('a', 'http://localhost:5173', 'http://localhost:5173/cart'), t('b', 'http://localhost:5173/')]
    expect(retargetTests(ts, 'http://localhost:5173/', 'https://uat.example.com')).toBe(2)
    expect(ts[0].url).toBe('https://uat.example.com')
    expect(ts[0].steps[0].value).toBe('https://uat.example.com/cart')
    expect(ts[1].url).toBe('https://uat.example.com/')
  })
  it('다른 호스트는 건드리지 않고 0을 돌려준다', () => {
    const ts = [t('a', 'http://other:3000', '/cart')]
    expect(retargetTests(ts, 'http://localhost:5173', 'https://uat.example.com')).toBe(0)
    expect(ts[0].url).toBe('http://other:3000')
    expect(ts[0].steps[0].value).toBe('/cart')
  })
  it('localhost:51730처럼 앞글자만 같은 주소는 안 바꾼다', () => {
    const ts = [t('a', 'http://localhost:51730')]
    expect(retargetTests(ts, 'http://localhost:5173', 'https://uat.example.com')).toBe(0)
  })
})

describe('withSetup', () => {
  const s = (id: string, title: string): Step => ({ id, type: 'click', title, target: 'text=x' })
  it('공통 단계가 없으면 테스트 단계 그대로', () => {
    const steps = [s('b', '담기')]
    expect(withSetup(undefined, steps)).toEqual(steps)
    expect(withSetup([], steps)).toEqual(steps)
  })
  it('공통 단계를 앞에 붙이고 id와 제목을 구분한다', () => {
    const setup = [s('a', '로그인')]
    const out = withSetup(setup, [s('b', '담기')])
    expect(out.map((x) => [x.id, x.title])).toEqual([
      ['setup-a', '[공통] 로그인'],
      ['b', '담기'],
    ])
    expect(setup[0]).toEqual(s('a', '로그인'))
  })
})

describe('batchChanges', () => {
  const r = (testId: string, status: 'passed' | 'failed' | 'running', prev?: 'passed' | 'failed' | 'running') => ({ testId, runId: `r-${testId}`, status, prev })
  it('직전 성공→이번 실패는 새로 깨짐, 직전 실패→이번 성공은 다시 됨', () => {
    const { broken, fixed } = batchChanges([r('a', 'failed', 'passed'), r('b', 'passed', 'failed'), r('c', 'failed', 'failed'), r('d', 'failed'), r('e', 'running', 'passed'), r('f', 'passed', 'passed')])
    expect(broken.map((x) => x.testId)).toEqual(['a'])
    expect(fixed.map((x) => x.testId)).toEqual(['b'])
  })
})

describe('parseRepo', () => {
  it('owner/repo와 GitHub 주소를 owner/repo로', () => {
    expect(parseRepo('acme/shop')).toBe('acme/shop')
    expect(parseRepo(' https://github.com/acme/shop.git ')).toBe('acme/shop')
    expect(parseRepo('https://github.com/acme/shop/tree/develop')).toBe('acme/shop')
    expect(parseRepo('github.com/acme/my.site')).toBe('acme/my.site')
  })
  it('GitHub가 아니거나 모양이 틀리면 null', () => {
    expect(parseRepo('https://gitlab.com/acme/shop')).toBeNull()
    expect(parseRepo('shop')).toBeNull()
    expect(parseRepo('acme/shop; rm -rf')).toBeNull()
    expect(parseRepo('')).toBeNull()
  })
})

describe('branchOk', () => {
  it('보통 브랜치 이름은 통과, 명령처럼 보이거나 위험한 이름은 거절', () => {
    expect(branchOk('develop')).toBe(true)
    expect(branchOk('release/2026.12')).toBe(true)
    expect(branchOk('-u')).toBe(false)
    expect(branchOk('a..b')).toBe(false)
    expect(branchOk('a b')).toBe(false)
    expect(branchOk('')).toBe(false)
  })
})

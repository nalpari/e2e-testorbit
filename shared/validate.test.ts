import { describe, expect, it } from 'vitest'
import type { Step } from './steps.ts'
import { cleanRepoInput, cleanSetup, cleanTest } from './validate.ts'

const SITE = 'https://example.com'
const goto = (n: number): Step => ({ id: `s${n}`, type: 'goto', title: `열기 ${n}`, value: SITE })
const many = (n: number) => Array.from({ length: n }, (_, i) => goto(i + 1))

describe('cleanTest', () => {
  it('제목이 비면 첫 단계 제목을 쓴다', () => {
    expect(cleanTest({ title: ' ', url: SITE, steps: [goto(1)] })).toEqual({ title: '열기 1', url: SITE, steps: [goto(1)] })
  })
  it('주소가 http(s)가 아니면 거절', () => {
    expect(cleanTest({ url: 'ftp://x', steps: [goto(1)] })).toEqual({ error: 'http:// 또는 https:// 주소만 테스트할 수 있습니다.' })
  })
  it('단계는 1~50개', () => {
    expect(cleanTest({ url: SITE, steps: [] })).toEqual({ error: '단계는 1~50개여야 합니다.' })
    expect(cleanTest({ url: SITE, steps: many(51) })).toEqual({ error: '단계는 1~50개여야 합니다.' })
    expect('error' in cleanTest({ url: SITE, steps: many(50) })).toBe(false)
  })
  it('틀린 단계는 번호와 이유를 알려 준다', () => {
    const r = cleanTest({ url: SITE, steps: [goto(1), { id: 's2', type: 'click', title: '누르기' }] })
    expect(r).toMatchObject({ error: expect.stringMatching(/^2단계: /) })
  })
  it('단계의 다른 값은 버린다', () => {
    const r = cleanTest({ url: SITE, steps: [{ ...goto(1), extra: 1 } as Step] })
    expect('steps' in r && r.steps[0]).toEqual(goto(1))
  })
})

describe('cleanSetup', () => {
  it('0~20개', () => {
    expect(cleanSetup([], SITE)).toEqual({ steps: [] })
    expect(cleanSetup(many(20), SITE)).toEqual({ steps: many(20) })
    expect(cleanSetup(many(21), SITE)).toEqual({ error: '공통 시작 단계는 20개까지입니다.' })
    expect(cleanSetup('x', SITE)).toEqual({ error: '공통 시작 단계는 20개까지입니다.' })
  })
  it('틀린 단계는 "공통 n단계"로 알려 준다', () => {
    expect(cleanSetup([{ id: 's1', type: 'click', title: '누르기' }], SITE)).toMatchObject({ error: expect.stringMatching(/^공통 1단계: /) })
  })
})

describe('cleanRepoInput', () => {
  it('비우면 null', () => expect(cleanRepoInput('  ', 'main')).toBeNull())
  it('owner/repo와 GitHub 주소', () => {
    expect(cleanRepoInput('nalpari/e2e-testorbit', '')).toEqual({ repo: 'nalpari/e2e-testorbit', branch: '' })
    expect(cleanRepoInput('https://github.com/nalpari/e2e-testorbit.git', ' dev ')).toEqual({ repo: 'nalpari/e2e-testorbit', branch: 'dev' })
  })
  it('모양이 틀리면 거절', () => {
    expect(cleanRepoInput('그냥 글자', '')).toEqual({ error: 'GitHub 저장소는 owner/repo 또는 https://github.com/owner/repo 모양으로 적어 주세요.' })
  })
  it('옵션처럼 보이는 브랜치는 거절', () => {
    expect(cleanRepoInput('a/b', '-x')).toEqual({ error: '브랜치 이름이 올바르지 않습니다.' })
  })
})

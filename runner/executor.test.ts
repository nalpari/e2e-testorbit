import { describe, expect, it } from 'vitest'
import { findDangerWords, stepError, type Step } from '../shared/steps.ts'
import { runStep, StepFailure, type EgoPage } from './executor.ts'

/** 호출을 기록하는 가짜 Ego 페이지. fail에 이름을 넣으면 그 메서드가 시간 초과처럼 실패한다 */
function fakePage(fail: string[] = []) {
  const calls: unknown[][] = []
  const rec =
    (name: string) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args.filter((a) => typeof a !== 'function' && typeof a !== 'object')])
      if (fail.includes(name)) throw new Error(`${name} timed out`)
    }
  const page = {
    goto: rec('goto'),
    click: rec('click'),
    fill: rec('fill'),
    press: rec('press'),
    selectOption: rec('selectOption'),
    hover: rec('hover'),
    keyboard: { press: rec('keyboard.press') },
    waitForSelector: rec('waitForSelector'),
    waitForTimeout: rec('waitForTimeout'),
    waitForFunction: rec('waitForFunction'),
    waitForURL: rec('waitForURL'),
    url: async () => 'http://localhost:5173/',
    evaluate: async (_fn: unknown, arg: unknown) => {
      calls.push(['evaluate', arg])
      return null
    },
  } as unknown as EgoPage
  return { page, calls }
}

const base = 'http://localhost:5173'
const step = (s: Partial<Step>): Step => ({ id: 's1', type: 'click', title: '단계', ...s })

describe('단계 실행기', () => {
  it('클릭 직전(멈춘 뒤, 누르기 전)에 beforeClick을 부른다', async () => {
    const { page, calls } = fakePage()
    await runStep(page, step({ type: 'click', target: '#buy' }), base, { beforeClick: () => void calls.push(['beforeClick']) })
    expect(calls).toEqual([['hover', '#buy'], ['waitForTimeout', 500], ['beforeClick'], ['click', '#buy']])
  })

  it('단계 종류마다 맞는 Ego API를 부른다', async () => {
    const { page, calls } = fakePage()
    await runStep(page, step({ type: 'goto', value: '/cart' }), base)
    await runStep(page, step({ type: 'click', target: 'text=장바구니 담기' }), base)
    await runStep(page, step({ type: 'fill', target: '#q', value: '셔츠' }), base)
    await runStep(page, step({ type: 'press', target: '#q', value: 'Enter' }), base)
    await runStep(page, step({ type: 'press', value: 'Escape' }), base)
    await runStep(page, step({ type: 'wait', value: '500' }), base)
    await runStep(page, step({ type: 'wait', target: 'text=완료' }), base)
    await runStep(page, step({ type: 'expectText', value: '담았습니다' }), base)
    await runStep(page, step({ type: 'expectUrl', value: '/cart' }), base)
    expect(calls).toEqual([
      ['goto', 'http://localhost:5173/cart'],
      // 클릭 전에 대상 위로 옮겨 0.5초 멈춘다(녹화에 누르는 곳이 남게)
      ['hover', 'text=장바구니 담기'],
      ['waitForTimeout', 500],
      ['click', 'text=장바구니 담기'],
      ['fill', '#q', '셔츠'],
      ['press', '#q', 'Enter'],
      ['keyboard.press', 'Escape'],
      ['waitForTimeout', 500],
      ['waitForSelector', 'text=완료'],
      ['waitForFunction', '담았습니다'],
      ['waitForURL'],
    ])
  })

  it('http/https가 아닌 주소는 열지 않는다', async () => {
    const { page, calls } = fakePage()
    await expect(runStep(page, step({ type: 'goto', value: 'file:///C:/Windows' }), base)).rejects.toThrow(StepFailure)
    expect(calls).toEqual([])
  })

  it('확인 단계가 실패하면 기대값과 실제값을 남긴다', async () => {
    const { page } = fakePage(['waitForFunction', 'waitForURL'])
    await expect(runStep(page, step({ type: 'expectText', value: '1개' }), base)).rejects.toMatchObject({ expected: "'1개' 글자가 보임" })
    await expect(runStep(page, step({ type: 'expectUrl', value: '/cart' }), base)).rejects.toMatchObject({ actual: 'http://localhost:5173/' })
  })

  it('항목 고르기·보이는지 확인·스크롤', async () => {
    const { page, calls } = fakePage()
    await runStep(page, step({ type: 'select', target: '#size', value: 'M' }), base)
    await runStep(page, step({ type: 'expectVisible', target: 'text=담았습니다' }), base)
    await runStep(page, step({ type: 'scroll', target: 'text=리뷰' }), base)
    await runStep(page, step({ type: 'scroll', value: '600' }), base)
    expect(calls).toEqual([
      ['selectOption', '#size', 'M'],
      ['waitForSelector', 'text=담았습니다'],
      ['hover', 'text=리뷰'],
      ['evaluate', 600],
    ])
  })

  it('보이는지 확인이 실패하면 기대값과 실제값을 남긴다', async () => {
    const { page } = fakePage(['waitForSelector'])
    await expect(runStep(page, step({ type: 'expectVisible', target: '#done' }), base)).rejects.toMatchObject({ expected: '요소가 보임', actual: '보이지 않음 (5초 기다림)' })
  })
})

describe('단계 검사', () => {
  it('종류마다 필요한 값이 없으면 알려 준다', () => {
    expect(stepError(step({ type: 'goto', value: 'https://a.com' }), base)).toBeNull()
    expect(stepError(step({ type: 'goto', value: 'javascript:alert(1)' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'click' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'wait', value: '999999' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'expectText', value: '완료' }), base)).toBeNull()
    expect(stepError(step({ type: 'select', target: '#size' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'select', target: '#size', value: 'M' }), base)).toBeNull()
    expect(stepError(step({ type: 'expectVisible' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'scroll', value: '0' }), base)).not.toBeNull()
    expect(stepError(step({ type: 'scroll', value: '600' }), base)).toBeNull()
    expect(stepError(step({ type: 'scroll', target: 'text=리뷰' }), base)).toBeNull()
  })
})

describe('위험 단어 검사', () => {
  it('클릭 단계의 결제·삭제 같은 낱말을 찾는다', () => {
    const steps = [
      step({ type: 'click', target: 'text=결제하기' }),
      step({ type: 'click', title: 'Delete account', target: '#x' }),
      step({ type: 'click', target: 'loc=role:button[name="장바구니 담기"]' }),
    ]
    expect(findDangerWords(steps)).toEqual(['결제', 'delete'])
  })

  it('클릭이 아닌 단계는 보지 않는다', () => {
    expect(findDangerWords([step({ type: 'expectText', title: '주문 내역 확인', value: '주문' })])).toEqual([])
  })
})

// 단계 실행기: 단계 JSON 하나를 Ego 페이지 API 호출로 바꾼다. AI가 만든 코드는 실행하지 않는다.
import { resolveGotoUrl, type Step } from '../shared/steps.ts'

/** 실행기가 쓰는 Ego Page API의 일부 (ego-browser skill 기준) */
export interface EgoPage {
  goto(url: string, opts?: { timeout?: number }): Promise<unknown>
  click(selector: string, opts?: { timeout?: number; label?: string }): Promise<unknown>
  fill(selector: string, value: string, opts?: { clearFirst?: boolean; timeout?: number }): Promise<unknown>
  press(selector: string, chord: string, opts?: { timeout?: number }): Promise<unknown>
  selectOption(selector: string, value: string, opts?: { timeout?: number }): Promise<unknown>
  /** 대상을 화면 안으로 가져온 뒤 마우스를 올린다 (스크롤 단계에 쓴다) */
  hover(selector: string, opts?: { timeout?: number; label?: string }): Promise<unknown>
  keyboard: { press(chord: string): Promise<unknown> }
  waitForSelector(selector: string, opts?: { timeout?: number; state?: 'visible' }): Promise<unknown>
  waitForTimeout(ms: number): Promise<unknown>
  waitForFunction<A>(fn: (arg: A) => boolean, arg: A, opts?: { timeout?: number }): Promise<unknown>
  waitForURL(matcher: (url: URL) => boolean, opts?: { timeout?: number }): Promise<unknown>
  url(): Promise<string>
  evaluate<R, A>(fn: (arg: A) => R, arg?: A): Promise<R>
}

/** 사람에게 보여 줄 실패. expected/actual은 확인 단계에서만 채운다 */
export class StepFailure extends Error {
  expected?: string
  actual?: string
  constructor(message: string, expected?: string, actual?: string) {
    super(message)
    this.expected = expected
    this.actual = actual
  }
}

const ACTION_TIMEOUT = 5000
/** 클릭 전에 대상 위로 마우스를 옮겨 두고 기다리는 시간. 녹화에 "여기를 누른다"가 보이게(사용자 결정 2026-12-21) */
export const CLICK_PAUSE_MS = 500
const EXPECT_TIMEOUT = 5000

/** 실행 스크립트가 끼어드는 곳. beforeClick: 대상 위에서 멈춘 뒤 누르기 바로 직전(녹화에 클릭 자리를 남기려고) */
export interface StepHooks {
  beforeClick?: () => void
}

export async function runStep(page: EgoPage, step: Step, baseUrl: string, hooks: StepHooks = {}): Promise<void> {
  const target = step.target?.trim() ?? ''
  const value = step.value ?? ''
  switch (step.type) {
    case 'goto': {
      const url = resolveGotoUrl(value.trim(), baseUrl)
      if (!url) throw new StepFailure('http/https 주소만 열 수 있습니다.')
      await page.goto(url, { timeout: 20000 })
      return
    }
    case 'click':
      await page.hover(target, { timeout: ACTION_TIMEOUT, label: step.title.slice(0, 30) })
      await page.waitForTimeout(CLICK_PAUSE_MS)
      hooks.beforeClick?.()
      await page.click(target, { timeout: ACTION_TIMEOUT, label: step.title.slice(0, 30) })
      return
    case 'fill':
      await page.fill(target, value, { clearFirst: true, timeout: ACTION_TIMEOUT })
      return
    case 'select':
      await page.selectOption(target, value, { timeout: ACTION_TIMEOUT })
      return
    case 'scroll':
      if (target) await page.hover(target, { timeout: ACTION_TIMEOUT, label: step.title.slice(0, 30) })
      else await page.evaluate((y: number) => window.scrollBy(0, y), Number(value))
      return
    case 'expectVisible':
      try {
        await page.waitForSelector(target, { state: 'visible', timeout: EXPECT_TIMEOUT })
      } catch {
        throw new StepFailure(`'${target}' 요소가 보이지 않습니다.`, '요소가 보임', '보이지 않음 (5초 기다림)')
      }
      return
    case 'press':
      if (target) await page.press(target, value.trim(), { timeout: ACTION_TIMEOUT })
      else await page.keyboard.press(value.trim())
      return
    case 'wait':
      if (target) await page.waitForSelector(target, { state: 'visible', timeout: 10000 })
      else await page.waitForTimeout(Math.min(Number(value) || 1000, 30000))
      return
    case 'expectText':
      try {
        await page.waitForFunction((text: string) => document.body.innerText.includes(text), value, { timeout: EXPECT_TIMEOUT })
      } catch {
        throw new StepFailure(`화면에서 '${value}' 글자를 찾지 못했습니다.`, `'${value}' 글자가 보임`, '보이지 않음 (5초 기다림)')
      }
      return
    case 'expectUrl':
      try {
        await page.waitForURL((url: URL) => url.href.includes(value), { timeout: EXPECT_TIMEOUT })
      } catch {
        throw new StepFailure(`주소에 '${value}'가 들어 있지 않습니다.`, `주소에 '${value}' 포함`, await page.url())
      }
      return
    default:
      throw new StepFailure('알 수 없는 단계 종류입니다.')
  }
}

export const humanGateMessages = {
  captcha: 'CAPTCHA(사람 확인)가 나왔습니다. 자동으로 풀지 않고 멈췄습니다.',
  login: '로그인 화면이 나왔습니다. Ego 브라우저에서 직접 로그인한 뒤 다시 실행하세요.',
}

/**
 * 로그인·CAPTCHA처럼 사람이 해야 하는 일이 화면에 나왔는지. 우회하지 않고 종류만 알려 준다.
 * 실행기는 CAPTCHA가 보이면 바로 실패로, 로그인 화면은 단계가 실패했을 때 그 이유로 쓴다.
 */
export function humanGate(page: EgoPage): Promise<keyof typeof humanGateMessages | null> {
  return page.evaluate(() => {
    const captcha = document.querySelector('iframe[src*="captcha" i], iframe[title*="captcha" i], [class*="captcha" i], [id*="captcha" i], .cf-turnstile')
    if (captcha) return 'captcha' as const
    const loginUrl = /log-?in|sign-?in|auth/i.test(location.pathname)
    return loginUrl && document.querySelector('input[type="password"]') ? ('login' as const) : null
  })
}

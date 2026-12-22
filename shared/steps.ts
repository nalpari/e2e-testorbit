// 테스트 단계의 모양과 검사. 화면(src)과 서버(server)가 같이 쓴다.

export const stepTypes = ['goto', 'click', 'fill', 'select', 'press', 'scroll', 'wait', 'expectText', 'expectVisible', 'expectUrl'] as const
export type StepType = (typeof stepTypes)[number]

/**
 * 단계 하나. target은 Ego 선택자(`text=...`, `loc=role:...`, CSS), value는 종류마다 뜻이 다르다.
 * goto: value=주소 / click: target / fill: target+value / press: value=키, target=선택(없으면 현재 포커스)
 * wait: target이 있으면 그 요소가 보일 때까지, 없으면 value 밀리초 / expectText: value=보여야 할 글자 / expectUrl: value=주소에 들어 있어야 할 글자
 * select: target=선택 상자, value=고를 항목의 보이는 글자나 값 / expectVisible: target이 보여야 함 / scroll: target이 보이게, 없으면 value 픽셀만큼 아래로
 */
export interface Step {
  id: string
  type: StepType
  title: string
  target?: string
  value?: string
}

export const stepTypeLabels: Record<StepType, string> = {
  goto: '페이지 열기',
  click: '클릭',
  fill: '입력',
  select: '항목 고르기',
  scroll: '스크롤',
  expectVisible: '보이는지 확인',
  press: '키 누르기',
  wait: '기다리기',
  expectText: '글자 확인',
  expectUrl: '주소 확인',
}

/** 화면에서 새 단계를 만들 때 쓰는 id */
export const newStepId = () => `s${crypto.randomUUID().slice(0, 8)}`

export function isHttpUrl(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

/** goto 주소는 절대 주소(http/https)나 대상 URL 기준의 상대 경로("/cart")만 허용한다 */
export function resolveGotoUrl(value: string, baseUrl: string): string | null {
  try {
    const url = new URL(value, baseUrl)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

/** 단계 하나의 문제를 사람이 읽을 문장으로 돌려준다. 문제가 없으면 null */
export function stepError(step: Step, baseUrl: string): string | null {
  if (!stepTypes.includes(step.type)) return '알 수 없는 단계 종류입니다.'
  if (!step.title?.trim()) return '단계 이름을 적어 주세요.'
  const target = step.target?.trim()
  const value = step.value?.trim()
  switch (step.type) {
    case 'goto':
      return value && resolveGotoUrl(value, baseUrl) ? null : 'http:// 또는 https:// 주소(또는 /로 시작하는 경로)를 적어 주세요.'
    case 'click':
      return target ? null : '클릭할 대상을 적어 주세요.'
    case 'fill':
      return target && step.value !== undefined ? null : '입력할 칸과 내용을 적어 주세요.'
    case 'select':
      return target && value ? null : '선택 상자와 고를 항목을 적어 주세요.'
    case 'expectVisible':
      return target ? null : '보여야 하는 요소의 선택자를 적어 주세요.'
    case 'scroll':
      if (target) return null
      return value && Number(value) > 0 && Number(value) <= 10000 ? null : '스크롤할 대상이나 픽셀(1~10000)을 적어 주세요.'
    case 'press':
      return value ? null : '누를 키를 적어 주세요. 예: Enter'
    case 'wait':
      if (target) return null
      return value && Number(value) > 0 && Number(value) <= 30000 ? null : '기다릴 대상이나 시간(1~30000 밀리초)을 적어 주세요.'
    case 'expectText':
    case 'expectUrl':
      return value ? null : '확인할 글자를 적어 주세요.'
  }
}

/** 결과 화면과 단계 목록에 보여 줄 한 줄 설명. 예: click text=장바구니 담기 */
export function describeStep(step: Step): string {
  return [step.type, step.target, step.value].filter((p) => p !== undefined && p !== '').join(' ')
}

// 결제·구매·주문·삭제·탈퇴처럼 되돌리기 어려운 동작을 부를 수 있는 낱말
const dangerWords = ['결제', '구매', '주문', '삭제', '탈퇴', '송금', '해지', 'pay', 'buy', 'purchase', 'checkout', 'order', 'delete', 'remove', 'unsubscribe']

/** 클릭 단계의 대상·이름에 들어 있는 위험 낱말 목록 (없으면 빈 배열) */
export function findDangerWords(steps: Step[]): string[] {
  const found = new Set<string>()
  for (const s of steps) {
    if (s.type !== 'click') continue
    const text = `${s.target ?? ''} ${s.title}`.toLowerCase()
    for (const w of dangerWords) if (text.includes(w)) found.add(w)
  }
  return [...found]
}

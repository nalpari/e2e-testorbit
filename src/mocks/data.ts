// 소개 페이지(Landing)의 데모 실행에 쓰는 모의 데이터. 앱 화면은 로컬 서버의 실제 데이터를 쓴다.
import type { RunDetail, TestStep } from '../types'

/** 새 테스트의 기본 주소: eland-mall 로컬 화면 */
export const exampleUrl = 'http://localhost:5173'
export const examplePrompt =
  '상품 상세 페이지에서 사이즈를 고른 뒤 장바구니에 담고, 장바구니 아이콘의 수량이 1로 바뀌는지 확인해 줘.'

/** 데모 실행: 마지막 단계에서 실패하도록 만든 장바구니 시나리오 (총 24초) */
const demoSteps: TestStep[] = [
  { id: 's1', title: '시작 페이지 열기', action: 'page.goto(대상 URL)', startSec: 0, durationSec: 3, frame: 'home', result: 'passed' },
  { id: 's2', title: '첫 번째 상품 클릭', action: "getByRole('link', { name: '린넨 셔츠' }).click()", startSec: 3, durationSec: 3, frame: 'home', click: { x: 147, y: 250 }, result: 'passed' },
  { id: 's3', title: '상품 상세 페이지 확인', action: "expect(getByRole('heading')).toHaveText('린넨 셔츠')", startSec: 6, durationSec: 3, frame: 'detail', result: 'passed' },
  { id: 's4', title: "사이즈 'M' 선택", action: "getByRole('button', { name: 'M' }).click()", startSec: 9, durationSec: 4, frame: 'detail', click: { x: 642, y: 282 }, result: 'passed' },
  { id: 's5', title: '장바구니 담기 클릭', action: "getByRole('button', { name: '장바구니 담기' }).click()", startSec: 13, durationSec: 4, frame: 'size-selected', click: { x: 750, y: 368 }, result: 'passed' },
  { id: 's6', title: '담기 완료 안내 확인', action: "expect(getByText('장바구니에 담았습니다')).toBeVisible()", startSec: 17, durationSec: 3, frame: 'added', result: 'passed' },
  { id: 's7', title: '장바구니 수량이 1인지 확인', action: "expect(getByTestId('cart-count')).toHaveText('1')", startSec: 20, durationSec: 4, frame: 'added', result: 'failed' },
]

export const demoRun: RunDetail = {
  id: 'run-0142',
  title: '사이즈 선택 후 장바구니 담기',
  url: exampleUrl,
  status: 'failed',
  startedAt: '2026-12-14T16:42:00+09:00',
  durationSec: 24,
  stepCount: demoSteps.length,
  steps: demoSteps,
  logs: [
    { atSec: 0, level: 'info', text: 'Ego 브라우저 작업 공간 열기' },
    { atSec: 0.4, level: 'action', text: 'goto http://localhost:5173' },
    { atSec: 2.6, level: 'info', text: '페이지 로드 완료 (DOMContentLoaded 1.9초)' },
    { atSec: 3.2, level: 'action', text: "click getByRole('link', { name: '린넨 셔츠' })" },
    { atSec: 6.1, level: 'info', text: '상세 페이지로 이동함' },
    { atSec: 7.0, level: 'action', text: "expect heading toHaveText '린넨 셔츠' → 통과" },
    { atSec: 9.4, level: 'action', text: "click getByRole('button', { name: 'M' })" },
    { atSec: 13.3, level: 'action', text: "click getByRole('button', { name: '장바구니 담기' })" },
    { atSec: 17.5, level: 'action', text: "expect getByText('장바구니에 담았습니다') visible → 통과" },
    { atSec: 20.4, level: 'action', text: "expect getByTestId('cart-count') toHaveText '1'" },
    { atSec: 23.8, level: 'error', text: "실패: 기대값 '1', 실제값 '0' (5초 대기 후 시간 초과)" },
  ],
  failure: {
    stepId: 's7',
    message: '장바구니 수량 배지가 0에서 바뀌지 않았습니다.',
    expected: "cart-count = '1'",
    actual: "cart-count = '0'",
  },
  analysis: {
    kind: 'app',
    cause:
      '담기 요청은 성공했고 완료 안내도 떴지만, 헤더의 수량 배지는 페이지를 새로 불러올 때만 다시 그려집니다. 담기 응답 뒤 배지를 갱신하는 이벤트가 발생하지 않은 것으로 보입니다.',
    fix: '장바구니 담기 성공 응답에서 헤더 수량 상태를 갱신하도록 수정하세요. 테스트만 고친다면 배지 확인 전에 page.reload()를 넣을 수 있지만, 실제 사용자도 같은 문제를 겪으므로 앱 수정을 권합니다.',
    locations: [{ file: 'src/components/Header.tsx', line: 42, note: '장바구니 수량 배지' }],
    readFiles: ['src/components/Header.tsx', 'src/api/cart.ts'],
    createdAt: '2026-12-15T05:40:00.000Z',
  },
}

/** "AI가 만든 테스트 단계" 미리보기 (실행 전 검토용) */
export const draftSteps = demoSteps.map(({ id, title, action }) => ({ id, title, action }))

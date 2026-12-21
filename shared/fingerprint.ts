// 단계 지문: 실행 버튼을 누를 때 본 단계와 실행 프로그램이 돌리기 직전에 다시 읽은 단계가 같은지 비교한다.
// 그 사이 다른 멤버가 단계를 고쳤으면 돌리지 않는다(설계 §7). 브라우저와 실행 프로그램이 같이 쓴다.
import type { Step } from './steps.ts'

/** 단계 내용(종류·제목·대상·값)의 FNV-1a 32비트 해시, 16진수 8자리. id는 넣지 않는다 */
export function stepsFingerprint(steps: Step[]): string {
  const text = JSON.stringify(steps.map((s) => [s.type, s.title, s.target ?? '', s.value ?? '']))
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

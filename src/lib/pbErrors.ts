// 프로젝트·테스트를 읽고 쓰다 난 오류를 화면에 보일 한국어 문장으로 바꾼다.
// SDK의 오류 클래스를 불러오지 않고 모양(status, message)만 본다(authErrors.ts와 같은 방식).

/** 저장·읽기 실패 문구 */
export function pbErrorMessage(err: unknown): string {
  const { status, message } = (typeof err === 'object' && err !== null ? err : {}) as { status?: number; message?: unknown }
  // status 0: 요청이 PocketBase에 닿지 못함(꺼져 있거나 주소가 틀림)
  if (status === 0) return 'PocketBase에 연결하지 못했습니다. 터미널에서 pnpm pb를 실행했는지 확인하세요.'
  // 훅(멤버 넣기·빼기)이 보낸 문구와 저장 전 입력 검사 문구는 이미 한국어다
  if (typeof message === 'string' && /[가-힣]/.test(message)) return message
  // 규칙이 막은 보기·고치기·지우기는 404로 온다(없는 것처럼 보임). 보던 중에 멤버에서 빠졌을 때도 이렇다
  if (status === 404) return '이 프로젝트를 찾을 수 없거나 멤버가 아닙니다.'
  return '저장하지 못했습니다. 잠시 뒤 다시 시도하세요.'
}

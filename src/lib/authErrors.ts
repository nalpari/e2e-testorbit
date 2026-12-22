// PocketBase SDK 오류를 화면에 보일 한국어 문장으로 바꾼다.
// SDK의 오류 클래스를 불러오지 않고 모양(status, response.data)만 본다.

interface PbError {
  status?: number
  response?: { data?: Record<string, { code?: string } | undefined> }
}

const asPbError = (err: unknown): PbError => (typeof err === 'object' && err !== null ? (err as PbError) : {})

/** 로그인·가입 실패 문구 */
export function authErrorMessage(err: unknown, kind: 'login' | 'signup'): string {
  const { status, response } = asPbError(err)
  // status 0: 요청이 PocketBase에 닿지 못함(꺼져 있거나 주소가 틀림)
  if (status === 0) return 'PocketBase에 연결하지 못했습니다. 터미널에서 pnpm pb를 실행한 뒤 다시 시도하세요.'
  const data = response?.data ?? {}
  if (kind === 'signup') {
    if (data.email?.code === 'validation_not_unique') return '이미 가입한 이메일입니다. 로그인해 주세요.'
    if (data.email?.code === 'validation_is_email') return '이메일 형식이 맞지 않습니다.'
    if (data.password?.code === 'validation_min_text_constraint') return '비밀번호는 8자 이상이어야 합니다.'
    return '가입하지 못했습니다. 잠시 뒤 다시 시도하세요.'
  }
  // 로그인 실패는 이메일이 없는지 비밀번호가 틀린지 PocketBase가 구분해 주지 않는다(일부러 숨김)
  if (status === 400) return '이메일 또는 비밀번호가 맞지 않습니다.'
  return '로그인하지 못했습니다. 잠시 뒤 다시 시도하세요.'
}

/** 토큰 확인(authRefresh) 실패: 토큰이 거절됐으면 signedOut, 그 밖(연결 실패, 서버 오류)은 offline */
export function refreshFailure(err: unknown): 'signedOut' | 'offline' {
  const { status } = asPbError(err)
  return status === 401 || status === 403 || status === 404 ? 'signedOut' : 'offline'
}

/** 로그인 상태를 복사해 두는 쿠키 이름. 화면(src/lib/pb.ts)이 쓰고 Next 서버(src/proxy.ts)가 읽는다 */
export const AUTH_COOKIE = 'pb_auth'


// 쿠키 값은 URL 인코딩된 JSON 이다. 읽는 쪽에 따라 이미 풀려 있을 수도 있어서 둘 다 받는다
const parseCookie = (value: string): unknown => {
  try {
    return JSON.parse(value)
  } catch {
    return JSON.parse(decodeURIComponent(value))
  }
}

/**
 * pb_auth 쿠키에 만료 전 로그인 토큰이 있는지 본다. 서명은 확인하지 않는다(확인할 열쇠가 없다).
 * 빠른 1차 거르기일 뿐이고, 진짜 권한 검사는 PocketBase 규칙이 한다.
 */
export function hasValidAuthCookie(value: string | undefined, nowSec: number): boolean {
  if (!value) return false
  try {
    const { token } = parseCookie(value) as { token?: unknown }
    if (typeof token !== 'string') return false
    // 토큰은 "머리.내용.서명". 가운데 내용을 base64url 로 풀면 { type, exp, ... }
    const body = token.split('.')[1]
    if (!body) return false
    const payload = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))) as { type?: unknown; exp?: unknown }
    return payload.type === 'auth' && typeof payload.exp === 'number' && payload.exp > nowSec
  } catch {
    return false
  }
}

/** 로그인 뒤 돌아갈 주소. /app 으로 시작하는 이 사이트 안 주소만 받고, 나머지는 /app */
export function safeNext(next: string | null): string {
  if (!next || next.includes('//') || next.includes('\\')) return '/app'
  return next === '/app' || next.startsWith('/app/') || next.startsWith('/app?') ? next : '/app'
}

/** 지금 주소와 로그인 여부로 보낼 곳을 정한다. 그대로 두면 null */
export function gateRedirect(pathname: string, search: string, authed: boolean): string | null {
  const isApp = pathname === '/app' || pathname.startsWith('/app/')
  const isAuthPage = pathname === '/login' || pathname === '/signup'
  if (!authed && isApp) return `/login?next=${encodeURIComponent(pathname + search)}`
  if (authed && isAuthPage) return safeNext(new URLSearchParams(search).get('next'))
  return null
}

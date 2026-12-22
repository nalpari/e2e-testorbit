/**
 * 로그인 토큰의 만료 시각(초)만 담는 쿠키. 화면(src/lib/pb.ts)이 쓰고 Next 서버(src/proxy.ts)가 읽는다.
 * 쿠키는 포트를 가리지 않고 localhost의 모든 서버(테스트 대상 앱 포함)로 가므로 토큰 자체는 넣지 않는다.
 */
export const AUTH_COOKIE = 'testorbit_auth'


/**
 * 쿠키의 만료 시각이 아직 지나지 않았는지 본다. 빠른 1차 거르기일 뿐이고(누구나 쿠키를 만들 수 있다),
 * 진짜 권한 검사는 PocketBase 규칙과 앱 화면의 authRefresh 가 한다.
 */
export function hasValidAuthCookie(value: string | undefined, nowSec: number): boolean {
  if (!value || !/^\d+$/.test(value)) return false
  return Number(value) > nowSec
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

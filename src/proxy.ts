import { NextResponse, type NextRequest } from 'next/server'
import { AUTH_COOKIE, gateRedirect, hasValidAuthCookie } from './lib/authGate'

/**
 * Next 서버가 화면을 보내기 전에 testorbit_auth 쿠키(토큰 만료 시각)로 로그인 여부를 먼저 본다(PocketBase 에는 묻지 않는다).
 * 로그인 안 했으면 /app 화면 대신 로그인 화면으로, 로그인했으면 로그인·가입 화면 대신 앱으로 보낸다.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const authed = hasValidAuthCookie(request.cookies.get(AUTH_COOKIE)?.value, Date.now() / 1000)
  const to = gateRedirect(pathname, search, authed)
  return to ? NextResponse.redirect(new URL(to, request.url)) : NextResponse.next()
}

// 이 주소들에서만 돈다. 소개 페이지(/), 글꼴·그림 파일, /api 는 검사하지 않는다
export const config = { matcher: ['/app/:path*', '/login', '/signup'] }

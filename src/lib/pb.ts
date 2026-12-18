import PocketBase from 'pocketbase'
import { AUTH_COOKIE } from './authGate'

/** PocketBase 주소. 다른 곳의 PocketBase를 쓰려면 NEXT_PUBLIC_PB_URL 을 준다 */
export const PB_URL = process.env.NEXT_PUBLIC_PB_URL ?? 'http://127.0.0.1:8090'

/** 화면 전체가 함께 쓰는 PocketBase 연결 하나. 로그인 상태는 브라우저 localStorage 에 저장된다 */
export const pb = new PocketBase(PB_URL)

// 로그인 상태가 바뀔 때마다 pb_auth 쿠키로 복사한다. Next 서버(src/proxy.ts)가 이 쿠키를 보고
// 로그인 화면으로 보낼지 정한다. 로그아웃하면 SDK가 이미 만료된 쿠키를 만들어 주므로 쿠키도 지워진다.
// 브라우저에서만 한다(Next 서버에는 document 가 없다).
if (typeof document !== 'undefined') {
  pb.authStore.onChange(() => {
    document.cookie = pb.authStore.exportToCookie(
      { httpOnly: false, secure: location.protocol === 'https:', sameSite: 'Lax', path: '/' },
      AUTH_COOKIE,
    )
  }, true)
}
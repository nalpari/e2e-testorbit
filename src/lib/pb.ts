import PocketBase, { getTokenPayload } from 'pocketbase'
import { AUTH_COOKIE } from './authGate'
import { createProjectsDb } from './projectsDb'

/** PocketBase 주소. 다른 곳의 PocketBase를 쓰려면 NEXT_PUBLIC_PB_URL 을 준다 */
export const PB_URL = process.env.NEXT_PUBLIC_PB_URL ?? 'http://127.0.0.1:8090'

/** 화면 전체가 함께 쓰는 PocketBase 연결 하나. 로그인 상태는 브라우저 localStorage 에 저장된다 */
export const pb = new PocketBase(PB_URL)

/** 프로젝트·테스트 읽고 쓰기(화면은 이것만 쓴다) */
export const db = createProjectsDb(pb)

// 로그인 상태가 바뀔 때마다 토큰의 만료 시각만 testorbit_auth 쿠키에 적는다. Next 서버(src/proxy.ts)가 이 쿠키를 보고
// 로그인 화면으로 보낼지 정한다. 토큰 자체는 localStorage 에만 둔다. 쿠키는 포트를 가리지 않고 localhost 의
// 다른 서버(테스트 대상 앱 포함)로도 가기 때문이다. 브라우저에서만 한다(Next 서버에는 document 가 없다).
if (typeof document !== 'undefined') {
  // 예전 방식(토큰과 이메일을 통째로 담던 pb_auth 쿠키)이 남아 있으면 지운다
  document.cookie = 'pb_auth=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  pb.authStore.onChange(() => {
    const exp = pb.authStore.isValid ? Number(getTokenPayload(pb.authStore.token).exp) : 0
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    const expires = exp ? new Date(exp * 1000).toUTCString() : 'Thu, 01 Jan 1970 00:00:00 GMT'
    document.cookie = `${AUTH_COOKIE}=${exp || ''}; Path=/; Expires=${expires}; SameSite=Lax${secure}`
  }, true)
}

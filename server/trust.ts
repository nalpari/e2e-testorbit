import type { IncomingMessage } from 'node:http'

/**
 * 다른 웹사이트가 이 PC의 서버를 쓰지 못하게 막는다(로그인된 Ego 프로필로 실행하고, 기록에 그 화면이 남기 때문).
 * 모든 요청은 Host가 이 PC 주소여야 하고(DNS 리바인딩 방지), POST는 JSON만 받으며 Origin도 이 PC 주소여야 한다.
 * 화면(Next)이 /api 를 넘겨줄 때는 Host가 127.0.0.1:<포트>로 바뀌고 원래 Host가 x-forwarded-host에 담기므로 그것도 본다.
 */
const local = (h?: string) => !h || /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?$/.test(h)

export function trusted(req: IncomingMessage) {
  if (!local(req.headers.host)) return false
  const forwarded = req.headers['x-forwarded-host']
  if (forwarded !== undefined && !local(String(forwarded))) return false
  if (req.method === 'GET') return true
  return local(req.headers.origin) && (req.method !== 'POST' || !!req.headers['content-type']?.startsWith('application/json'))
}

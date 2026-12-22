import type { NextConfig } from 'next'

// 화면은 Next가, 데이터는 로컬 Node 서버(pnpm server)가 맡는다. /api 는 그 서버로 그대로 넘긴다.
// 다른 포트의 서버를 쓰려면 API_ORIGIN 을 준다(next start 는 빌드할 때 정해진 값을 쓴다).
const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:4317'

const config: NextConfig = {
  // 루트 tsconfig.json 은 references 만 가진 묶음 파일이라 Next 가 고쳐 쓰지 않게 화면용 설정을 가리킨다
  typescript: { tsconfigPath: 'tsconfig.app.json' },
  // /api 전달은 기본 30초 동안 응답이 없으면 끊는다. 원인 찾기(저장소 받기 최대 3분 + Claude 최대 5분)와
  // 단계 만들기(Claude 최대 3분)가 그보다 오래 걸리므로 10분으로 늘린다
  experimental: { proxyTimeout: 10 * 60 * 1000 },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }]
  },
  async redirects() {
    return [{ source: '/app/new', destination: '/app', permanent: false }]
  },
}

export default config

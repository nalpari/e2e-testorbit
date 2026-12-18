// 본문·제목: Pretendard 가변 글꼴(Inter 기반 영문 + 한글, 글자 범위별로 필요한 조각만 받는다). 코드·로그: 한글까지 고정폭인 D2Coding
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/d2coding/400.css'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/sora'
import '../index.css'

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { ClientOnly } from '../components/ClientOnly'

export const metadata: Metadata = {
  title: 'TestOrbit: 한국어로 적는 AI 웹 테스트',
  description: '확인할 흐름을 한국어로 적으면 Claude가 테스트 단계를 만들고 Ego 브라우저가 실행하는 로컬 테스트 앱입니다.',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
  openGraph: {
    title: 'TestOrbit',
    description: '한국어로 적으면 AI가 실행하는 웹 테스트 데스크톱 앱',
    type: 'website',
  },
  other: { 'page-type': 'software', 'site-kind': 'software' },
}

export const viewport: Viewport = { themeColor: '#111214' }

// 첫 진입 애니메이션용 클래스. 예전 index.html의 인라인 스크립트를 그대로 옮겼다
const enterScript = "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: 위 스크립트가 React보다 먼저 html에 m-enter 클래스를 붙이므로 html 속성 차이만 넘어간다
    <html lang="ko" data-type="software" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: enterScript }} />
      </head>
      <body style={{ background: '#111214', color: '#dfe1e5' }}>
        <ClientOnly>{children}</ClientOnly>
      </body>
    </html>
  )
}

import type { Tools } from './api'

// 도구마다 설치 안내 주소. Ego는 citrolabs/ego-lite 저장소가 공식 사이트로 가리키는 주소
export const toolItems: { key: keyof Tools; name: string; need: string; href: string }[] = [
  { key: 'ego', name: 'Ego 브라우저', need: '테스트 실행에 필요', href: 'https://lite.ego.app' },
  { key: 'claude', name: 'Claude Code', need: 'AI 단계 만들기·실패 원인 찾기에 필요', href: 'https://claude.com/claude-code' },
  { key: 'git', name: 'git', need: 'GitHub 소스 연결에 필요', href: 'https://git-scm.com/download/win' },
]

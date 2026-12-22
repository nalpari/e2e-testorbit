import type { RunSummary } from '../types'

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'> & { target: { tagName?: string; isContentEditable?: boolean } | null }

const typing = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON']

/** 녹화 플레이어 단축키. 입력 칸·버튼에 포커스가 있거나 조합 키면 null. */
export function playerKey(e: KeyEventLike): 'toggle' | 'back' | 'forward' | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null
  if (e.target && (typing.includes(e.target.tagName ?? '') || e.target.isContentEditable)) return null
  return e.key === ' ' ? 'toggle' : e.key === 'ArrowLeft' ? 'back' : e.key === 'ArrowRight' ? 'forward' : null
}

/** 실행 기록 검색: 테스트 이름이나 주소에 들어 있으면 맞음. 공백뿐이면 전부 맞음. */
export function matchesQuery(run: Pick<RunSummary, 'title' | 'url'>, q: string): boolean {
  const needle = q.trim().toLowerCase()
  return !needle || run.title.toLowerCase().includes(needle) || run.url.toLowerCase().includes(needle)
}

import { useSyncExternalStore } from 'react'
import { pb } from './pb'

export interface AuthUser {
  id: string
  email: string
  name: string
}

let last: AuthUser | null = null

// 같은 회원이면 이전 객체를 그대로 돌려준다. 매번 새 객체를 만들면 React가 끝없이 다시 그린다
function snapshot(): AuthUser | null {
  const r = pb.authStore.isValid ? pb.authStore.record : null
  if (!r) return (last = null)
  if (last && last.id === r.id && last.email === r.email && last.name === r.name) return last
  return (last = { id: r.id, email: String(r.email ?? ''), name: String(r.name ?? '') })
}

const subscribe = (onChange: () => void) => pb.authStore.onChange(onChange)

/** 지금 로그인한 회원. 로그인 안 했으면 null. 로그인·로그아웃(다른 탭 포함)하면 바로 바뀐다 */
export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}

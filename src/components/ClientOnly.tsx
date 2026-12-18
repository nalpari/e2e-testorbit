'use client'
import { useSyncExternalStore, type ReactNode } from 'react'

const noop = () => () => {}

/**
 * 브라우저에서만 자식을 그린다. 화면 코드가 localStorage, document 같은 브라우저 기능을 바로 쓰므로
 * Next 서버에서 미리 그리지 않는다(데이터도 전부 브라우저에서 가져온다).
 */
export function ClientOnly({ children }: { children: ReactNode }) {
  const inBrowser = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
  return inBrowser ? children : null
}

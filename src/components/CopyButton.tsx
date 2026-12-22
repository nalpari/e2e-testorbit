import { useState } from 'react'
import { btn } from './styles'

/** 글을 클립보드에 복사하고 1.5초 동안 "복사됨"을 보인다 */
export function CopyButton({ text, label = '요약 복사' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      // 권한이 없으면 복사만 안 된다
    }
  }
  return (
    <button type="button" className={btn.secondary} onClick={copy}>
      {done ? '복사됨' : label}
    </button>
  )
}

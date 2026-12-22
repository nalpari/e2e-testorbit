import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { ExportItem } from '../types'

export const EXPORTED_EVENT = 'testorbit:exported'

const small =
  'h-8 rounded-full border border-line px-3 text-caption font-medium text-ink transition-colors hover:bg-raised-2 disabled:cursor-not-allowed disabled:text-mute disabled:hover:bg-transparent'

/** 머리글 오른쪽의 다운로드 목록. 내보낸 HTML 파일을 열거나 폴더에서 보여 준다 */
export function Downloads() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<ExportItem[]>([])
  const [fresh, setFresh] = useState<string>()
  const [error, setError] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  const load = useCallback(() => api<ExportItem[]>('/exports').then(setItems, (e: Error) => setError(e.message)), [])

  useEffect(() => {
    const onExported = (e: Event) => {
      const item = (e as CustomEvent<ExportItem>).detail
      setFresh(item.id)
      setError('')
      setOpen(true)
      load()
    }
    window.addEventListener(EXPORTED_EVENT, onExported)
    return () => window.removeEventListener(EXPORTED_EVENT, onExported)
  }, [load])

  const close = useCallback(() => {
    setOpen(false)
    setFresh(undefined)
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      toggle.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  const act = (id: string, what: 'open' | 'reveal') => {
    setError('')
    api(`/exports/${id}/${what}`, {}).catch((e: Error) => {
      setError(e.message)
      load()
    })
  }
  const remove = (id: string) => {
    setError('')
    api(`/exports/${id}`, undefined, 'DELETE').then(() => setItems((l) => l.filter((i) => i.id !== id)), (e: Error) => setError(e.message))
  }

  // 새 항목은 맨 위로
  const sorted = fresh ? [...items.filter((i) => i.id === fresh), ...items.filter((i) => i.id !== fresh)] : items

  return (
    <div ref={root} className="relative">
      <button
        ref={toggle}
        type="button"
        aria-label="다운로드"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setError('')
            load()
          }
          if (open) close()
          else setOpen(true)
        }}
        className="flex size-8 items-center justify-center rounded-full border border-line bg-panel text-ink-2 transition-colors hover:bg-raised-2 hover:text-ink"
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3v9M6.5 8.5 10 12l3.5-3.5M4 16h12" />
        </svg>
      </button>
      {open && (
        <div role="dialog" aria-label="다운로드 목록" className="absolute top-full right-0 z-30 mt-2 w-[360px] rounded-[20px] border border-line bg-panel p-3 shadow-2xl shadow-black/50">
          <h2 className="px-2 pt-1 pb-2 text-body font-semibold">다운로드</h2>
          {error && (
            <p role="alert" className="mb-2 rounded-xl border border-fail/40 bg-fail/10 px-3 py-2 text-caption text-ink">
              {error}
            </p>
          )}
          {sorted.length === 0 ? (
            <p className="px-2 py-6 text-center text-meta text-mute">내보낸 파일이 없습니다</p>
          ) : (
            <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto">
              {sorted.map((i) => (
                <li key={i.id} className={`rounded-2xl border bg-deck p-3 ${i.id === fresh ? 'border-orbit' : 'border-line'} ${i.missing ? 'opacity-60' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 min-w-0 text-body font-medium break-words" title={i.title}>
                      {i.title}
                    </p>
                    <button type="button" aria-label="목록에서 지우기" onClick={() => remove(i.id)} className="-mt-1 -mr-1 flex size-6 shrink-0 items-center justify-center rounded-full text-mute hover:bg-raised-2 hover:text-ink">
                      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <path d="m4 4 8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </div>
                  <p className="mt-1 text-meta text-mute tabular-nums">
                    {new Date(i.createdAt).toLocaleString('ko-KR')} · {i.missing ? '삭제됨' : `${Math.max(1, Math.round(i.size / 1024))} KB`}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className={small} disabled={i.missing} onClick={() => act(i.id, 'open')}>
                      열기
                    </button>
                    <button type="button" className={small} disabled={i.missing} onClick={() => act(i.id, 'reveal')}>
                      폴더에서 보기
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import type { Tools } from '../lib/api'
import { toolItems } from '../lib/tools'

/** 설치되지 않은 도구가 하나라도 있으면 보이는 준비물 카드 */
export function ToolsCard({ tools, onRecheck }: { tools: Tools; onRecheck: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (toolItems.every((i) => tools[i.key])) return null

  const recheck = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await onRecheck()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section role="alert" className="border-b border-sun/40 bg-sun/10 px-8 py-4 text-body text-ink">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold">준비물이 더 필요합니다</h2>
        <button
          type="button"
          onClick={recheck}
          disabled={busy}
          className="h-8 rounded-lg border border-line bg-panel px-3 text-caption font-medium text-ink hover:bg-raised disabled:opacity-60"
        >
          {busy ? '확인하는 중…' : '다시 확인'}
        </button>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {toolItems.map((i) => (
          <li key={i.key} className="text-meta text-ink-2">
            <span className="font-medium text-ink">{i.name}</span> {tools[i.key] ? '있음' : '없음'}
            {!tools[i.key] && (
              <>
                {' '}
                · {i.need} ·{' '}
                <a href={i.href} target="_blank" rel="noreferrer" className="text-orbit underline">
                  설치 안내
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
      {failed && <p className="mt-2 text-meta text-fail">다시 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>}
    </section>
  )
}

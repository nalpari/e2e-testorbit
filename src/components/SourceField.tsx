// 프로젝트 소스 칸: 로컬 폴더나 GitHub 저장소 중 하나를 고른다. 실패 원인 찾기가 읽는다.
import type { Dispatch, SetStateAction } from 'react'
import type { SourceValue } from '../lib/source'
import { useSourceDirSuggestion } from '../lib/useSourceDirSuggestion'
import { field } from './styles'

const kinds = [
  ['local', '로컬 폴더'],
  ['github', 'GitHub'],
] as const

export function SourceField({ id, url, value, onChange }: { id: string; url: string; value: SourceValue; onChange: Dispatch<SetStateAction<SourceValue>> }) {
  // 로컬 주소면 실행 중인 서버의 폴더로 미리 채운다. 그사이 사용자가 적었으면 덮어쓰지 않는다
  const dirFound = useSourceDirSuggestion(url, value.dir, (dir) => onChange((v) => (v.dir ? v : { ...v, dir })))
  const set = (patch: Partial<SourceValue>) => onChange((v) => ({ ...v, ...patch }))
  const input = `${field} h-11 font-mono text-body`
  const hint =
    value.kind === 'github'
      ? '원인을 찾을 때 이 브랜치(비우면 기본 브랜치)의 최신 커밋을 받아 읽습니다. 배포된 버전과 다를 수 있습니다.'
      : dirFound
        ? '이 주소에서 실행 중인 서버의 폴더를 찾아 채웠습니다. 맞는지 확인하세요.'
        : '실패 원인을 찾을 때 이 폴더를 읽습니다. 고치지는 않습니다.'

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-body font-medium text-ink-2">
          소스 <span className="font-normal text-mute">(선택)</span>
        </label>
        <div role="radiogroup" aria-label="소스 위치" className="-my-1 flex rounded-lg border border-line p-0.5">
          {kinds.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={value.kind === k}
              onClick={() => set({ kind: k })}
              className={`rounded-md px-2 py-0.5 text-caption transition-colors ${value.kind === k ? 'bg-raised text-ink' : 'text-mute hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {value.kind === 'github' ? (
        <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] gap-2">
          <input id={id} value={value.repo} onChange={(e) => set({ repo: e.target.value })} placeholder="owner/repo 또는 GitHub 주소" title={value.repo} className={input} />
          <input value={value.branch} onChange={(e) => set({ branch: e.target.value })} placeholder="브랜치" aria-label="브랜치" className={input} />
        </div>
      ) : (
        <input id={id} value={value.dir} onChange={(e) => set({ dir: e.target.value })} placeholder="예: C:\work\my-site" title={value.dir} className={input} />
      )}
      <p className="mt-1.5 text-caption text-mute">{hint}</p>
    </div>
  )
}

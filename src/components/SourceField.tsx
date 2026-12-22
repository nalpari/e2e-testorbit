// 프로젝트 소스 칸: GitHub 저장소와 브랜치. 실패 원인 찾기가 읽는다.
// 여기서는 모양만 검사한다. 저장소에 접근할 수 있는지는 실행하는 PC가 확인한다(3단계).
import type { Dispatch, SetStateAction } from 'react'
import type { SourceValue } from '../lib/source'
import { field } from './styles'

export function SourceField({ id, value, onChange }: { id: string; value: SourceValue; onChange: Dispatch<SetStateAction<SourceValue>> }) {
  const set = (patch: Partial<SourceValue>) => onChange((v) => ({ ...v, ...patch }))
  const input = `${field} h-11 font-mono text-body`

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-body font-medium text-ink-2">
        GitHub 저장소 <span className="font-normal text-mute">(선택)</span>
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] gap-2">
        <input id={id} value={value.repo} onChange={(e) => set({ repo: e.target.value })} placeholder="owner/repo 또는 GitHub 주소" title={value.repo} className={input} />
        <input value={value.branch} onChange={(e) => set({ branch: e.target.value })} placeholder="브랜치" aria-label="브랜치" className={input} />
      </div>
      <p className="mt-1.5 text-caption text-mute">원인을 찾을 때 이 브랜치(비우면 기본 브랜치)의 최신 커밋을 받아 읽습니다. 배포된 버전과 다를 수 있습니다.</p>
    </div>
  )
}

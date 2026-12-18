// 프로젝트 설정: 이름·주소·소스(로컬 폴더나 GitHub)·공통 시작 단계. 주소를 바꾸면 테스트 주소도 따라가므로 저장 전에 한 번 묻는다.
import { useState, type FormEvent } from 'react'
import type { ProjectView } from '../../shared/project.ts'
import { newStepId, stepError, type Step } from '../../shared/steps.ts'
import { api } from '../lib/api'
import { sourcePayload, sourceValue } from '../lib/source'
import { SourceField } from './SourceField'
import { StepEditor } from './StepEditor'
import { btn, field } from './styles'

export function ProjectSettingsForm({ project, onSaved, onCancel }: { project: ProjectView; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(project.name)
  const [url, setUrl] = useState(project.url)
  const [source, setSource] = useState(() => sourceValue(project))
  const [setup, setSetup] = useState<Step[]>(project.setupSteps ?? [])
  const [setupErrors, setSetupErrors] = useState<Record<string, string>>({})

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    // 단계 검사는 저장된 주소 기준(서버와 같게). 주소를 바꾸면 저장 뒤 공통 단계 주소도 따라 바뀐다
    const found = Object.fromEntries(setup.flatMap((s) => (stepError(s, project.url) ? [[s.id, stepError(s, project.url)!]] : [])))
    setSetupErrors(found)
    if (Object.keys(found).length) return
    const n = project.tests.length
    if (url !== project.url && n > 0 && !confirm(`테스트 ${n}개의 주소도 함께 바뀝니다. 계속할까요?`)) return
    setSaving(true)
    setError(null)
    try {
      await api(`/projects/${project.id}`, { name, url, ...sourcePayload(source), setupSteps: setup })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 md:grid-cols-3">
      <div>
        <label htmlFor="ps-name" className="mb-2 block text-body font-medium text-ink-2">
          프로젝트 이름
        </label>
        <input id="ps-name" value={name} onChange={(e) => setName(e.target.value)} className={`${field} h-11`} autoFocus />
      </div>
      <div>
        <label htmlFor="ps-url" className="mb-2 block text-body font-medium text-ink-2">
          대상 사이트 주소
        </label>
        <input id="ps-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} className={`${field} h-11 font-mono text-body`} />
        <p className="mt-1.5 text-caption text-mute">바꾸면 테스트들의 시작 주소도 같이 바뀝니다.</p>
      </div>
      <SourceField id="ps-dir" url={url} value={source} onChange={setSource} />
      <fieldset className="md:col-span-3">
        <legend className="text-body font-medium text-ink-2">
          공통 시작 단계 <span className="font-normal text-mute">(선택)</span>
        </legend>
        <p className="mt-1 text-caption text-mute">모든 테스트 앞에 먼저 실행됩니다. 예: 로그인, 특정 화면으로 이동. 실행 기록에는 [공통]으로 보입니다.</p>
        {setup.length > 0 && (
          <ol className="mt-3 grid gap-2 lg:grid-cols-2">
            {setup.map((s, i) => (
              <StepEditor
                key={s.id}
                index={i}
                step={s}
                error={setupErrors[s.id]}
                onChange={(patch) => setSetup((list) => list.map((x) => (x.id === s.id ? { ...x, ...patch } : x)))}
                onRemove={() => setSetup((list) => list.filter((x) => x.id !== s.id))}
              />
            ))}
          </ol>
        )}
        <button type="button" className={`${btn.secondary} mt-3 h-9 text-body`} disabled={setup.length >= 20} onClick={() => setSetup([...setup, { id: newStepId(), type: setup.length ? 'click' : 'goto', title: '', ...(setup.length ? { target: '' } : { value: project.url }) }])}>
          공통 단계 추가
        </button>
      </fieldset>
      <div className="flex gap-2 md:col-span-3">
        <button type="submit" className={btn.primary} disabled={saving || !name.trim()}>
          {saving ? '저장하는 중…' : '저장'}
        </button>
        <button type="button" className={btn.secondary} onClick={onCancel}>
          취소
        </button>
      </div>
      {error && (
        <p role="alert" className="text-meta text-fail md:col-span-3">
          {error}
        </p>
      )}
    </form>
  )
}

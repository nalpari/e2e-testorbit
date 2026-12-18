import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ProjectView } from '../../shared/project.ts'
import { btn, field } from '../components/styles'
import { Loading, Panel } from '../components/ui'
import { api } from '../lib/api'
import { testState } from '../lib/testState'
import { SourceField } from '../components/SourceField'
import { sourcePayload, sourceValue } from '../lib/source'

const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function Projects() {
  const router = useRouter()
  const [projects, setProjects] = useState<ProjectView[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('http://localhost:5173')
  const [source, setSource] = useState(() => sourceValue())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)


  useEffect(() => {
    api<ProjectView[]>('/projects').then(
      (list) => {
        setProjects(list)
      },
      (e: Error) => setError(e.message),
    )
  }, [])

  async function handleExample() {
    setSaving(true)
    try {
      const p = await api<{ id: string }>('/projects/example', {})
      router.push(`/app/projects/${p.id}`)
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      const p = await api<{ id: string }>('/projects', { name, url, ...sourcePayload(source) })
      router.push(`/app/projects/${p.id}`)
    } catch (err) {
      setFormError((err as Error).message)
      setSaving(false)
    }
  }

  if (error) return <p role="alert" className="text-body text-fail">{error}</p>
  if (!projects) return <Loading>프로젝트를 불러오는 중입니다.</Loading>
  const open = creating || projects.length === 0

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-body text-mute">프로젝트는 테스트할 사이트 하나입니다. 테스트를 모아 두고 한 번에 전체 실행합니다.</p>
        {!open && (
          <button type="button" className={btn.primary} onClick={() => setCreating(true)}>
            새 프로젝트
          </button>
        )}
      </div>

      {open && (
        <Panel className="p-6">
          <form onSubmit={handleCreate} noValidate className="grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="p-name" className="mb-2 block text-body font-medium text-ink-2">
                프로젝트 이름
              </label>
              <input id="p-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 이랜드몰" className={`${field} h-11`} autoFocus />
            </div>
            <div>
              <label htmlFor="p-url" className="mb-2 block text-body font-medium text-ink-2">
                대상 사이트 주소
              </label>
              <input id="p-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://localhost:5173" className={`${field} h-11 font-mono text-body`} />
            </div>
            <SourceField id="p-dir" url={url} value={source} onChange={setSource} />
            <div className="flex gap-2 md:col-span-3">
              <button type="submit" className={btn.primary} disabled={saving || !name.trim()}>
                {saving ? '만드는 중…' : '만들기'}
              </button>
              {projects.length > 0 && (
                <button type="button" className={btn.secondary} onClick={() => setCreating(false)}>
                  취소
                </button>
              )}
            </div>
            {formError && (
              <p role="alert" className="text-meta text-fail md:col-span-3">
                {formError}
              </p>
            )}
          </form>
        </Panel>
      )}

      {projects.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-10">
          <p className="text-center text-body text-mute">아직 프로젝트가 없습니다. 위에서 첫 프로젝트를 만들어 보세요.</p>
          <button type="button" className={btn.secondary} disabled={saving} onClick={handleExample}>
            예시 프로젝트 만들기
          </button>
        </div>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const states = p.tests.map((t) => testState(t))
            const count = (s: string) => states.filter((x) => x === s).length
            const last = p.tests
              .map((t) => t.lastRun?.startedAt)
              .filter((d): d is string => !!d)
              .sort()
              .at(-1)
            return (
              <li key={p.id}>
                <Link href={`/app/projects/${p.id}`} className="group block rounded-2xl">
                  <Panel className="p-5 transition-[border-color,translate] duration-200 group-hover:-translate-y-0.5 group-hover:border-line-strong">
                    <h2 className="truncate text-title font-semibold">{p.name}</h2>
                    <p className="mt-0.5 truncate font-mono text-caption text-mute">{p.url}</p>
                    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-meta text-ink-2">
                      <li>테스트 {p.tests.length}</li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-pass" aria-hidden="true" />
                        성공 {count('passed')}
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-fail" aria-hidden="true" />
                        실패 {count('failed')}
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-mute" aria-hidden="true" />
                        안 돌림 {count('none')}
                      </li>
                    </ul>
                    <p className="mt-2 text-caption text-mute">{last ? `마지막 실행 ${dateFmt.format(new Date(last))}` : '아직 실행하지 않았습니다'}</p>
                  </Panel>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

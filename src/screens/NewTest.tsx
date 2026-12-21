// 테스트 만들기·편집. 프로젝트 안에서 열리며, 저장하면 그 프로젝트의 궤도에 행성이 생긴다.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter, useParams } from 'next/navigation'
import type { TestCase } from '../../shared/project.ts'
import { isHttpUrl, newStepId, stepError, type Step } from '../../shared/steps.ts'
import { Crumb } from '../components/RunCrumb'
import { StepEditor } from '../components/StepEditor'
import { StepPreview } from '../components/StepPreview'
import { btn, field } from '../components/styles'
import { Loading, Spinner, Panel, StepNode } from '../components/ui'
import { requestGenerate } from '../lib/jobs'
import { db, pb } from '../lib/pb'
import { pbErrorMessage } from '../lib/pbErrors'
import type { PbProjectView } from '../lib/projectsDb'
import { runnerBlock, useRunner } from '../lib/runner'
import { useLeaveGuard } from '../lib/useLeaveGuard'
import { examplePrompt } from '../mocks/data'


export function NewTest() {
  const { pid = '', tid } = useParams<{ pid: string; tid?: string }>()
  const [project, setProject] = useState<PbProjectView | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    db.getProject(pid).then(setProject, (e: unknown) => setError(pbErrorMessage(e)))
  }, [pid])
  if (error) return <p role="alert" className="text-body text-fail">{error}</p>
  if (!project) return <Loading>프로젝트를 불러오는 중입니다.</Loading>
  const test = tid ? project.tests.find((t) => t.id === tid) : undefined
  if (tid && !test) return <p className="text-body text-ink-2">이 테스트를 찾을 수 없습니다.</p>
  // key: 다른 테스트로 바뀌면 입력 상태를 처음부터 다시 만든다
  return <TestForm key={tid ?? 'new'} project={project} test={test} />
}

function TestForm({ project, test }: { project: PbProjectView; test?: TestCase }) {
  const router = useRouter()
  const [name, setName] = useState(test?.title ?? '')
  const [url, setUrl] = useState(test?.url ?? project.url)
  const [prompt, setPrompt] = useState('')
  const [steps, setSteps] = useState<Step[] | null>(test?.steps ?? null)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ url?: string; prompt?: string }>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({})
  // 단계 만들기는 내 PC 실행 프로그램(Claude)이 한다. 꺼져 있거나 Claude가 없으면 버튼을 잠그고 이유를 보인다
  const block = runnerBlock(useRunner(), 'claude')

  // 나갈 때 경고: 처음 불러온 값과 달라졌을 때만. 저장하는 동안(saving)은 꺼지므로 저장 성공 직후 이동은 막지 않는다
  const [initial] = useState(() => JSON.stringify([name, url, '', steps]))
  const dirty = !saving && JSON.stringify([name, url, prompt, steps]) !== initial
  useLeaveGuard(dirty, '저장하지 않은 내용이 있습니다. 나갈까요?')

  // 내용을 적거나 예시 문장을 넣으면 '비어 있음' 안내는 바로 사라진다
  const promptError = prompt.trim() ? undefined : errors.prompt

  function checkUrl() {
    const message = isHttpUrl(url) ? undefined : 'http:// 또는 https://로 시작하는 주소를 입력하세요.'
    setErrors((e) => ({ ...e, url: message }))
    return !message
  }

  // 만드는 동안 1초마다 경과 시간을 올린다
  useEffect(() => {
    if (!loading) return
    const t = setInterval(() => setElapsed((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [loading])
  // 화면을 떠나면 서버 작업도 멈춘다
  useEffect(() => () => abortRef.current?.abort(), [])

  async function handleGenerate(e: FormEvent) {
    e.preventDefault()
    const next = {
      url: isHttpUrl(url) ? undefined : 'http:// 또는 https://로 시작하는 주소를 입력하세요.',
      prompt: prompt.trim() ? undefined : '테스트할 내용을 한 문장 이상 적어 주세요.',
    }
    setErrors(next)
    if (next.url || next.prompt || block) return
    const previous = steps
    const ac = new AbortController()
    abortRef.current = ac
    setElapsed(0)
    setLoading(true)
    setSteps(null)
    setNotice(null)
    setStepErrors({})
    try {
      setSteps(await requestGenerate(pb, { projectId: project.id, url, goal: prompt.trim() }, ac.signal))
      setEditing(false)
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setSteps(previous) // 취소: 안내 없이 원래 상태로
        return
      }
      setNotice(`단계를 만들지 못했습니다. ${(err as Error).message}`)
    } finally {
      setLoading(false)
    }
  }

  function handleWrite() {
    if (!checkUrl()) return
    setSteps([{ id: newStepId(), type: 'goto', title: '시작 페이지 열기', value: url }])
    setEditing(true)
    setNotice(null)
    setStepErrors({})
  }

  function updateStep(id: string, patch: Partial<Step>) {
    setSteps((list) => list && list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  async function handleSave() {
    if (!steps?.length || !checkUrl()) return
    const found = Object.fromEntries(steps.flatMap((s) => (stepError(s, url) ? [[s.id, stepError(s, url)!]] : [])))
    setStepErrors(found)
    if (Object.keys(found).length) {
      setEditing(true)
      return
    }
    setSaving(true)
    setNotice(null)
    // 이름을 비우면 테스트할 내용의 앞부분을 이름으로 쓴다
    const title = name.trim() || prompt.trim().slice(0, 40) || steps[0].title
    try {
      // 저장 전 검사(cleanTest)는 db.saveTest가 한다. 틀리면 한국어 문구로 거절된다
      const id = await db.saveTest(project.id, { title, url, steps }, test?.id)
      router.push(`/app/projects/${project.id}/tests/${id}`)
    } catch (err) {
      setNotice(pbErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Crumb items={[{ to: `/app/projects/${project.id}`, label: project.name }, { label: test ? test.title : '새 테스트' }]} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel>
          <form onSubmit={handleGenerate} noValidate className="flex flex-col gap-6 p-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label htmlFor="name" className="mb-2 block text-body font-medium text-ink-2">
                  테스트 이름
                </label>
                <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 장바구니 담기" className={`${field} h-11`} />
                <p className="mt-2 text-meta text-mute">비우면 테스트할 내용의 앞부분을 이름으로 씁니다.</p>
              </div>
              <div>
                <label htmlFor="url" className="mb-2 block text-body font-medium text-ink-2">
                  시작 주소
                </label>
                <div className="relative">
                  <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-mute" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                    <circle cx="8" cy="8" r="6.2" />
                    <path d="M1.8 8h12.4M8 1.8c1.8 1.8 2.6 3.9 2.6 6.2S9.8 12.4 8 14.2C6.2 12.4 5.4 10.3 5.4 8S6.2 3.6 8 1.8Z" />
                  </svg>
                  <input
                    id="url"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="http://localhost:5173"
                    aria-invalid={!!errors.url}
                    aria-describedby={errors.url ? 'url-error' : undefined}
                    className={`${field} h-11 pl-11 font-mono text-body`}
                  />
                </div>
                {errors.url && <p id="url-error" className="mt-2 text-meta text-fail">{errors.url}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="prompt" className="mb-2 block text-body font-medium text-ink-2">
                무엇을 테스트할까요?
              </label>
              <textarea
                id="prompt"
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="예: 상품 목록에서 상품을 열고 사이즈를 고른 뒤 장바구니에 담고, '장바구니에 담았습니다' 안내가 보이는지 확인해 줘."
                aria-invalid={!!promptError}
                aria-describedby={promptError ? 'prompt-error' : 'prompt-hint'}
                className={`${field} resize-y py-3 leading-relaxed`}
              />
              {promptError ? (
                <p id="prompt-error" className="mt-2 text-meta text-fail">{promptError}</p>
              ) : (
                <p id="prompt-hint" className="mt-2 text-meta text-mute">
                  평소 말하듯 적으면 됩니다. 확인할 결과(무엇이 보여야 하는지)를 함께 적으면 단계가 더 정확해집니다.
                </p>
              )}
              {!prompt && (
                <button type="button" onClick={() => setPrompt(examplePrompt)} className="mt-2 text-meta text-orbit underline-offset-4 hover:underline">
                  예시 문장 넣기
                </button>
              )}
            </div>

            {notice && (
              <p role="alert" className="rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
                {notice}
              </p>
            )}

            <div className="-mx-6 -mb-6 flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-line bg-deck/60 px-6 py-4">
              {/* 단계가 없으면 "만들기"가, 단계가 생기면 "저장"이 주 동작이다 */}
              <button type="submit" className={steps ? btn.secondary : btn.primary} disabled={loading || saving || !!block}>
                {loading ? (
                  <>
                    <Spinner />
                    단계를 만드는 중… {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
                  </>
                ) : steps ? (
                  '단계 다시 만들기'
                ) : (
                  '테스트 단계 만들기'
                )}
              </button>
              {loading && (
                <button type="button" className={btn.secondary} onClick={() => abortRef.current?.abort()}>
                  취소
                </button>
              )}
              <button type="button" className={btn.secondary} disabled={loading || saving} onClick={handleWrite}>
                직접 작성
              </button>
              <button type="button" className={`${steps ? btn.primary : btn.secondary} ml-auto`} disabled={!steps?.length || loading || saving} onClick={handleSave}>
                {saving ? '저장하는 중…' : test ? '변경 저장' : '테스트 저장'}
              </button>
              {block && !loading && (
                <p role="status" className="basis-full text-meta text-sun">
                  {block}
                </p>
              )}
              <p className="basis-full text-meta text-mute">
                {loading ? 'Claude가 대상 페이지를 보고 단계를 만들고 있습니다.' : steps ? '저장하면 프로젝트 목록에 들어갑니다. 실행은 테스트 화면에서 합니다.' : '단계를 만들어 검토한 뒤 저장할 수 있습니다.'}
              </p>
            </div>
          </form>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-body font-semibold">테스트 단계</h2>
            {steps && !loading && (
              <button type="button" onClick={() => setEditing(!editing)} className="text-meta text-orbit underline-offset-4 hover:underline" aria-pressed={editing}>
                {editing ? '편집 끝내기' : '편집'}
              </button>
            )}
          </div>
          {loading && (
            <ul className="mt-4 flex flex-col gap-3" aria-label="단계를 만드는 중" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="h-12 animate-pulse rounded-lg bg-raised motion-reduce:animate-none" />
              ))}
            </ul>
          )}
          {!loading && !steps && (
            <ol className="relative mt-5 flex flex-col gap-5">
              {/* 세 단계를 잇는 궤도선 */}
              <span className="absolute top-3 bottom-3 left-[11px] w-px bg-line-strong" aria-hidden="true" />
              {[
                ['대상과 할 일 적기', '왼쪽에 시작 주소와 확인할 내용을 평소 말하듯 적습니다.'],
                ['단계 검토', '‘테스트 단계 만들기’를 누르면 Claude가 대상 페이지를 보고 만든 단계가 여기에 나타납니다. ‘직접 작성’으로 처음부터 쓸 수도 있습니다.'],
                ['저장', '순서와 확인 항목을 검토한 뒤 저장하면 프로젝트 목록에 들어갑니다.'],
              ].map(([title, body], i) => (
                <li key={title} className="relative flex gap-4">
                  <StepNode index={i} status="pending" />
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-body font-medium text-ink">{title}</span>
                    <span className="mt-1 block text-meta leading-relaxed text-mute">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {!loading && steps && (
            <>
              <p className="mt-1 text-meta text-mute">{steps.length}단계입니다. 저장 전에 순서를 확인하세요.</p>
              <div className="mt-4">
                {editing ? (
                  <ol className="flex flex-col gap-2">
                    {steps.map((s, i) => (
                      <StepEditor key={s.id} index={i} step={s} error={stepErrors[s.id]} onChange={(patch) => updateStep(s.id, patch)} onRemove={() => setSteps(steps.filter((x) => x.id !== s.id))} />
                    ))}
                  </ol>
                ) : (
                  <StepPreview steps={steps} errors={stepErrors} />
                )}
              </div>
              {editing && (
                <button type="button" className={`${btn.secondary} mt-3 h-9 w-full text-body`} onClick={() => setSteps([...steps, { id: newStepId(), type: 'click', title: '', target: '' }])}>
                  단계 추가
                </button>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  )
}

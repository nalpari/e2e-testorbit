import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { stepsFingerprint } from '../../shared/fingerprint.ts'
import { batchChanges, withSetup, type ProjectView, type TestSummary } from '../../shared/project.ts'
import { findDangerWords } from '../../shared/steps.ts'
import { CopyButton } from '../components/CopyButton'
import { MembersPanel } from '../components/MembersPanel'
import { ProjectSettingsForm } from '../components/ProjectSettingsForm'
import { Crumb } from '../components/RunCrumb'
import { DangerConfirm, EditedConfirm } from '../components/StepPreview'
import { btn } from '../components/styles'
import { Loading, Panel, StatusBadge } from '../components/ui'
import type { DangerItem } from '../lib/api'
import { projectBatch, startBatch, stopBatch, type PbBatch } from '../lib/batchesDb'
import { db, pb } from '../lib/pb'
import { pbErrorMessage } from '../lib/pbErrors'
import { withLastRuns, type PbProjectView } from '../lib/projectsDb'
import { editedByOther } from '../lib/runGuard'
import { runnerBlock, useRunner } from '../lib/runner'
import { listProjectRuns, myLastRunAt } from '../lib/runsDb'
import { batchSummaryText } from '../lib/summary'
import { testState, type TestState } from '../lib/testState'
import { useAuthUser } from '../lib/useAuthUser'

const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const DISMISSED_KEY = 'testorbit.dismissedBatch'

type View = PbProjectView & { batch?: PbBatch }

/** 프로젝트 + 테스트마다 마지막 실행 + 가장 최근 전체 실행(직전 비교 포함). 실행 기록을 못 읽어도 프로젝트는 보여 준다 */
async function fetchView(pid: string): Promise<View> {
  const [p, runs, batch] = await Promise.all([db.getProject(pid), listProjectRuns(pb, pid).catch(() => []), projectBatch(pb, pid).catch(() => undefined)])
  return { ...withLastRuns(p, runs), batch }
}

export function Project() {
  const pid = useParams<{ pid: string }>().pid ?? ''
  const router = useRouter()
  const me = useAuthUser()?.id ?? ''
  // 전체 실행은 내 PC 실행 프로그램(Ego)이 한다. 꺼져 있거나 Ego가 없으면 버튼을 잠그고 이유를 보인다
  const block = runnerBlock(useRunner(), 'ego')
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [danger, setDanger] = useState<DangerItem[] | null>(null)
  const [edited, setEdited] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY))
  const [settings, setSettings] = useState(false)

  const batch = view?.batch
  const batchRunning = batch?.status === 'running'
  const runningId = batchRunning ? batch.current : view?.tests.find((t) => t.lastRun?.status === 'running')?.id
  const active = batchRunning || !!runningId

  // 실행 중일 때만 1.5초마다 새로 받는다
  useEffect(() => {
    let alive = true
    const load = () =>
      fetchView(pid).then(
        (v) => {
          if (!alive) return
          setView(v)
        },
        (e: unknown) => alive && setError(pbErrorMessage(e)),
      )
    load()
    const timer = active ? setInterval(load, 1500) : undefined
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [pid, active])

  // 다른 멤버가 전체 실행을 시작하거나 멈추면 바로 알도록 이 프로젝트의 전체 실행을 구독한다
  // (위의 1.5초 다시 읽기는 돌고 있는 줄 알 때만 켜지므로, 남이 시작한 것은 이걸로 알아챈다)
  useEffect(() => {
    let alive = true
    let stop: (() => Promise<void>) | null = null
    pb.collection('batches')
      .subscribe('*', () => void fetchView(pid).then((v) => alive && setView(v), () => {}), { filter: pb.filter('project = {:pid}', { pid }) })
      .then(
        (s) => {
          if (alive) stop = s
          else void s()
        },
        () => {},
      )
    return () => {
      alive = false
      void stop?.()
    }
  }, [pid])

  /**
   * 전체 실행. 차례로 확인한다: 다른 멤버가 고친 뒤 내가 아직 안 돌린 테스트들(한 창에 모아) → 위험 단어 테스트들 → 시작.
   * confirmedDanger: 위험 단어 확인 창에서 눌렀나. editOk: 다른 멤버가 고쳤다는 확인 창을 이미 넘겼나
   */
  async function runAll(confirmedDanger = false, editOk = false) {
    if (!view) return
    if (block) return setNotice(block)
    setNotice(null)
    if (!editOk) {
      const titles: string[] = []
      for (const t of view.tests) {
        const lastRun = await myLastRunAt(pb, t.id, me).catch(() => undefined)
        if (editedByOther({ me, members: view.members, test: t, setup: { by: view.setupUpdatedBy, at: view.setupUpdatedAt }, myLastRunAt: lastRun })) titles.push(t.title)
      }
      if (titles.length) return setEdited(`다른 멤버가 고친 뒤 내가 아직 돌리지 않은 테스트가 있습니다: ${titles.join(', ')}. 전체 실행할까요?`)
    }
    setEdited(null)
    const stepsOf = (t: TestSummary) => withSetup(view.setupSteps, t.steps)
    const risky = view.tests.flatMap((t) => {
      const words = findDangerWords(stepsOf(t))
      return words.length ? [{ testId: t.id, title: t.title, words }] : []
    })
    if (risky.length && !confirmedDanger) return setDanger(risky)
    setDanger(null)
    setStarting(true)
    // 끝났을 때 알림을 띄울 수 있게 미리 허락을 받는다
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
    try {
      await startBatch(pb, {
        projectId: pid,
        testIds: view.tests.map((t) => t.id),
        fingerprints: Object.fromEntries(view.tests.map((t) => [t.id, stepsFingerprint(stepsOf(t))])),
        confirmDanger: confirmedDanger,
      })
      setView(await fetchView(pid))
    } catch (e) {
      setNotice(pbErrorMessage(e)) // 다른 멤버가 돌리는 중이면 "○○ 님이 전체 실행 중입니다."
    } finally {
      setStarting(false)
    }
  }

  async function stop() {
    if (!batch) return
    await stopBatch(pb, batch.id).catch((e: unknown) => setNotice(pbErrorMessage(e)))
    setView(await fetchView(pid).catch(() => view))
  }

  /** 테스트 i번을 위(-1)나 아래(1)로. 전체 실행 차례도 같이 바뀐다 */
  async function move(i: number, dir: -1 | 1) {
    const ids = view!.tests.map((t) => t.id)
    ;[ids[i], ids[i + dir]] = [ids[i + dir], ids[i]]
    try {
      await db.reorderTests(view!, ids)
      setView(await fetchView(pid))
    } catch (e) {
      setNotice(pbErrorMessage(e))
    }
  }

  if (error) return <p role="alert" className="text-body text-fail">{error}</p>
  if (!view) return <Loading>프로젝트를 불러오는 중입니다.</Loading>

  const queued = batchRunning ? new Set(batch.testIds.filter((id) => id !== batch.current && !batch.results.some((r) => r.testId === id))) : undefined
  const showSummary = batch && !batchRunning && dismissed !== batch.id
  // 직전 전체 실행에선 됐는데 이번에 깨진 테스트의 실행 id. 그 뒤에 다시 돌렸으면 표시하지 않는다
  const brokenRuns = new Set(batch && !batchRunning ? batchChanges(batch.results).broken.map((r) => r.runId) : [])

  return (
    <div className="flex flex-col gap-5">
      <Crumb items={[{ label: view.name }]} />
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h2 className="truncate text-heading font-semibold">{view.name}</h2>
          <p className="mt-1 truncate font-mono text-caption text-mute">{view.url}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {batchRunning ? (
            <>
              <BatchProgress batch={batch} />
              {/* 멈추기는 돌린 사람에게만. 다른 멤버에게는 누가 돌리는지 보인다 */}
              {batch.requestedBy === me ? (
                <button type="button" className={btn.secondary} onClick={stop}>
                  멈추기
                </button>
              ) : (
                <span className="text-meta whitespace-nowrap text-ink-2">{batch.requestedByName ?? '다른 멤버'} 님이 전체 실행 중</span>
              )}
            </>
          ) : (
            <>
              <button type="button" className={btn.secondary} onClick={() => setSettings((s) => !s)}>
                프로젝트 설정
              </button>
              <Link href={`/app/projects/${pid}/tests/new`} className={btn.secondary}>
                테스트 추가
              </Link>
              <button type="button" className={btn.primary} disabled={!!block || view.tests.length === 0 || starting || !!runningId} onClick={() => runAll()}>
                {starting ? '시작하는 중…' : '전체 실행'}
              </button>
            </>
          )}
        </div>
      </div>

      {block && !batchRunning && !notice && (
        <p role="status" className="text-meta text-sun">
          {block}
        </p>
      )}
      {notice && (
        <p role="alert" className="rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
          {notice}
        </p>
      )}
      {edited && <EditedConfirm message={edited} onConfirm={() => runAll(false, true)} onCancel={() => setEdited(null)} starting={starting} />}
      {danger && <DangerConfirm items={danger} onConfirm={() => runAll(true, true)} onCancel={() => setDanger(null)} starting={starting} />}
      {showSummary && (
        <BatchSummary
          batch={batch}
          projectName={view.name}
          tests={view.tests}
          onDismiss={() => {
            localStorage.setItem(DISMISSED_KEY, batch.id)
            setDismissed(batch.id)
          }}
        />
      )}

      {settings && (
        <Panel className="p-6">
          <ProjectSettingsForm
            project={view}
            me={me}
            onSaved={async () => {
              setSettings(false)
              setView(await fetchView(pid).catch(() => view))
            }}
            onCancel={() => setSettings(false)}
            onDeleted={() => router.push('/app')}
          />
          <div className="mt-6 border-t border-line pt-6">
            <MembersPanel project={view} me={me} onChanged={() => void fetchView(pid).then(setView, (e: unknown) => setNotice(pbErrorMessage(e)))} />
          </div>
        </Panel>
      )}

      <Panel className="p-4">
        <h3 className="px-3 text-body font-semibold">테스트 {view.tests.length}</h3>
        <p className="mt-0.5 px-3 text-meta text-mute">전체 실행은 번호 순서대로 돕니다. 줄 끝의 화살표로 순서를 바꿉니다.</p>
        <ol className="mt-3 flex flex-col">
          {view.tests.map((t, i) => {
            const state = testState(t, runningId)
            return (
              <li key={t.id} className="group flex items-center gap-1">
                <Link href={`/app/projects/${pid}/tests/${t.id}`} className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-raised/60 ${queued?.has(t.id) ? 'opacity-50' : ''}`}>
                  <span className="w-4 shrink-0 text-right text-caption text-mute tabular-nums">{i + 1}</span>
                  <TestDot state={state} />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-body text-ink">{t.title}</span>
                      {t.lastRun && brokenRuns.has(t.lastRun.id) && <span className="shrink-0 rounded-full border border-fail/40 px-2 text-caption leading-5 text-fail">새로 깨짐</span>}
                    </span>
                    <span className="block text-caption text-mute">{t.lastRun ? dateFmt.format(new Date(t.lastRun.startedAt)) : '아직 안 돌림'}</span>
                  </span>
                  <span className="hidden text-caption text-mute tabular-nums sm:block">단계 {t.steps.length}</span>
                  <TestBadge state={state} />
                </Link>
                {/* 순서 바꾸기. 마우스를 올리거나 포커스하면 보인다 */}
                <span className="flex shrink-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                  {([-1, 1] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      aria-label={`${i + 1}번 ${dir < 0 ? '위로' : '아래로'}`}
                      title={batchRunning ? '전체 실행이 끝난 뒤 바꿀 수 있습니다' : undefined}
                      disabled={batchRunning || (dir < 0 ? i === 0 : i === view.tests.length - 1)}
                      onClick={() => move(i, dir)}
                      className="flex size-7 items-center justify-center rounded-md text-mute transition-colors hover:bg-raised hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {dir < 0 ? <path d="M4 10l4-4 4 4" /> : <path d="M4 6l4 4 4-4" />}
                      </svg>
                    </button>
                  ))}
                </span>
              </li>
            )
          })}
        </ol>
        {view.tests.length === 0 && <p className="px-3 py-6 text-center text-body text-mute">아직 테스트가 없습니다.</p>}
        <Link href={`/app/projects/${pid}/tests/new`} className={`${btn.secondary} mt-3 h-9 w-full text-body`}>
          테스트 추가
        </Link>
      </Panel>
    </div>
  )
}

const dotColor: Record<TestState, string> = { passed: 'bg-pass', failed: 'bg-fail', running: 'bg-sun', none: 'bg-mute' }

export function TestDot({ state }: { state: TestState }) {
  return <span className={`size-2.5 shrink-0 rounded-full ${dotColor[state]} ${state === 'running' ? 'shadow-[0_0_8px_var(--color-sun)]' : ''}`} aria-hidden="true" />
}

export function TestBadge({ state }: { state: TestState }) {
  if (state === 'none') return <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-line-strong px-2.5 text-caption font-medium text-mute">안 돌림</span>
  return <StatusBadge status={state} />
}

/** 전체 실행 진행: 테스트마다 점 하나 */
function BatchProgress({ batch }: { batch: NonNullable<ProjectView['batch']> }) {
  const done = batch.results.filter((r) => r.status !== 'running').length
  return (
    <div className="flex items-center gap-3" role="status" aria-label={`전체 실행 중, ${batch.testIds.length}개 중 ${done}개 끝`}>
      <div className="flex gap-1" aria-hidden="true">
        {batch.testIds.map((id) => {
          const r = batch.results.find((x) => x.testId === id)
          const color = id === batch.current || r?.status === 'running' ? 'bg-sun' : r?.status === 'passed' ? 'bg-pass' : r?.status === 'failed' ? 'bg-fail' : 'bg-ink/12'
          return <span key={id} className={`h-1.5 w-4 rounded-full transition-colors duration-200 ${color}`} />
        })}
      </div>
      <span className="text-meta whitespace-nowrap text-ink-2 tabular-nums">
        {done} / {batch.testIds.length}
      </span>
    </div>
  )
}

function BatchSummary({ batch, projectName, tests, onDismiss }: { batch: NonNullable<ProjectView['batch']>; projectName: string; tests: TestSummary[]; onDismiss: () => void }) {
  const passed = batch.results.filter((r) => r.status === 'passed').length
  const failed = batch.results.filter((r) => r.status === 'failed')
  const ok = failed.length === 0 && batch.status === 'done'
  const { broken, fixed } = batchChanges(batch.results)
  const name = (testId: string) => tests.find((t) => t.id === testId)?.title ?? testId
  return (
    <section className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-body text-ink ${ok ? 'border-pass/35 bg-pass/[0.07]' : 'border-fail/35 bg-fail/[0.07]'}`} aria-label="전체 실행 결과">
      <span className={`size-1.5 shrink-0 rounded-full ${ok ? 'bg-pass' : 'bg-fail'}`} aria-hidden="true" />
      <span>
        {batch.status === 'stopped' ? '전체 실행을 멈췄습니다.' : '전체 실행이 끝났습니다.'} {batch.results.length}개 실행, {passed}개 성공
        <span className="ml-2 text-meta text-mute">{dateFmt.format(new Date(batch.startedAt))}</span>
      </span>
      {failed.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="실패한 테스트">
          {failed.map((r) => (
            <li key={r.runId}>
              <Link href={`/app/runs/${r.runId}/result`} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-fail/40 bg-panel px-2.5 text-meta text-fail transition-colors hover:bg-fail/10">
                {broken.includes(r) && <span className="font-semibold">새로 깨짐</span>}
                {name(r.testId)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(broken.length > 0 || fixed.length > 0) && (
        <span className="text-meta text-ink-2">
          지난 전체 실행과 비교:
          {broken.length > 0 && <span className="ml-1.5 font-semibold text-fail">새로 깨짐 {broken.length}</span>}
          {fixed.length > 0 && (
            <span className="ml-1.5 font-semibold text-pass" title={fixed.map((r) => name(r.testId)).join(', ')}>
              다시 됨 {fixed.length}
            </span>
          )}
        </span>
      )}
      <CopyButton text={batchSummaryText(projectName, batch, Object.fromEntries(tests.map((t) => [t.id, t.title])))} />
      <button type="button" onClick={onDismiss} className="ml-auto text-meta text-mute underline-offset-4 hover:text-ink hover:underline">
        닫기
      </button>
    </section>
  )
}

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useParams } from 'next/navigation'
import { Crumb } from '../components/RunCrumb'
import { testState } from '../lib/testState'
import { DangerConfirm, EditedConfirm, StepPreview } from '../components/StepPreview'
import { btn } from '../components/styles'
import { Loading, Panel, StatusBadge } from '../components/ui'
import { db, pb } from '../lib/pb'
import { pbErrorMessage } from '../lib/pbErrors'
import { withLastRuns, type PbProjectView } from '../lib/projectsDb'
import { listTestRuns } from '../lib/runsDb'
import { formatClock } from '../lib/timeline'
import { useRunTest } from '../lib/useRunTest'
import type { RunSummary } from '../types'
import { TestBadge } from './Project'

const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function TestDetail() {
  const { pid = '', tid = '' } = useParams<{ pid: string; tid: string }>()
  const router = useRouter()
  const [view, setView] = useState<PbProjectView | null>(null)
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const runner = useRunTest(view, tid)

  useEffect(() => {
    db.getProject(pid).then(setView, (e: unknown) => setError(pbErrorMessage(e)))
    // 실행 기록을 못 읽어도 테스트는 보이게 기록 칸만 비운다
    listTestRuns(pb, tid).then(setRuns, () => setRuns([]))
  }, [pid, tid])

  async function remove() {
    try {
      await db.deleteTest(tid)
      router.push(`/app/projects/${pid}`)
    } catch (e) {
      setError(pbErrorMessage(e))
    }
  }

  if (error) return <p role="alert" className="text-body text-fail">{error}</p>
  if (!view || !runs) return <Loading>테스트를 불러오는 중입니다.</Loading>
  const test = view.tests.find((t) => t.id === tid)
  if (!test) {
    return (
      <div className="mt-16 flex flex-col items-center gap-4 text-center">
        <p className="text-body text-ink-2">이 테스트를 찾을 수 없습니다. 삭제되었거나 주소가 잘못되었습니다.</p>
        <Link href={`/app/projects/${pid}`} className={btn.secondary}>
          프로젝트로 가기
        </Link>
      </div>
    )
  }

  const state = testState(withLastRuns({ tests: [test] }, runs).tests[0])

  return (
    <div className="flex flex-col gap-5">
      <Crumb items={[{ to: `/app/projects/${pid}`, label: view.name }, { label: test.title }]} />
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="line-clamp-2 text-heading font-semibold text-balance">{test.title}</h2>
            <TestBadge state={state} />
          </div>
          <p className="mt-1 truncate font-mono text-caption text-mute">{test.url}</p>
          <p className="mt-1 text-caption text-mute">
            마지막 수정 {test.updatedByName ? `${test.updatedByName} · ` : ''}
            {dateFmt.format(new Date(test.updatedAt))}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className="h-10 rounded-full px-3 text-body text-mute transition-colors hover:bg-raised hover:text-fail" onClick={() => setConfirmDelete(true)}>
            삭제
          </button>
          <Link href={`/app/projects/${pid}/tests/${tid}/edit`} className={btn.secondary}>
            편집
          </Link>
          <button type="button" className={btn.primary} disabled={!!runner.block || runner.starting || state === 'running'} onClick={() => runner.run()}>
            {runner.starting ? '실행 준비 중…' : '실행'}
          </button>
        </div>
      </div>

      {runner.block && !runner.error && (
        <p role="status" className="text-meta text-sun">
          {runner.block}
        </p>
      )}
      {runner.error && (
        <p role="alert" className="rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
          {runner.error}
        </p>
      )}
      {runner.edited && <EditedConfirm message={runner.edited} onConfirm={() => runner.run(false, true)} onCancel={runner.dismiss} starting={runner.starting} />}
      {runner.danger && <DangerConfirm items={runner.danger} onConfirm={() => runner.run(true, true)} onCancel={runner.dismiss} starting={runner.starting} />}
      {confirmDelete && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
          이 테스트를 지울까요? 실행 기록은 남습니다.
          <button type="button" className={`${btn.primary} ml-auto h-9`} onClick={remove}>
            지우기
          </button>
          <button type="button" className={`${btn.secondary} h-9`} onClick={() => setConfirmDelete(false)}>
            취소
          </button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel className="p-5">
          <h3 className="text-body font-semibold">단계 {test.steps.length}개</h3>
          {!!view.setupSteps?.length && <p className="mt-1 text-meta text-mute">공통 시작 단계 {view.setupSteps.length}개가 먼저 실행됩니다. 프로젝트 설정에서 바꿉니다.</p>}
          <div className="mt-3">
            <StepPreview steps={test.steps} />
          </div>
        </Panel>
        <Panel className="overflow-hidden">
          <h3 className="px-5 pt-5 text-body font-semibold">실행 기록 {runs.length}</h3>
          {runs.length === 0 ? (
            <p className="px-5 py-6 text-body text-mute">아직 실행하지 않았습니다. 오른쪽 위 ‘실행’을 누르면 Ego 브라우저에서 돌아갑니다.</p>
          ) : (
            <table className="mt-3 w-full text-left text-body">
              <thead className="border-y border-line text-meta whitespace-nowrap text-mute">
                <tr>
                  <th className="w-full px-5 py-2.5 font-medium">실행 시각</th>
                  <th className="px-4 py-2.5 font-medium">결과</th>
                  <th className="px-5 py-2.5 text-right font-medium">걸린 시간</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="group cursor-pointer border-b border-line transition-colors duration-150 last:border-0 hover:bg-raised/60" onClick={() => router.push(`/app/runs/${r.id}/${r.status === 'running' ? 'live' : 'result'}`)}>
                    <td className="px-5 py-3">
                      <Link href={`/app/runs/${r.id}/${r.status === 'running' ? 'live' : 'result'}`} className="text-ink transition-colors group-hover:text-sun" onClick={(e) => e.stopPropagation()}>
                        {dateFmt.format(new Date(r.startedAt))}
                      </Link>
                      {r.batchId && <span className="ml-2 text-caption text-mute">전체 실행</span>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3 text-right text-ink-2 tabular-nums">{formatClock(r.durationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  )
}

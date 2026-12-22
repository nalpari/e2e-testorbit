import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { btn, field } from '../components/styles'
import { Loading, Panel, StatusBadge } from '../components/ui'
import { formatClock } from '../lib/timeline'
import { api } from '../lib/api'
import { matchesQuery } from '../lib/shortcuts'
import type { ProjectView } from '../../shared/project.ts'
import type { RunStatus, RunSummary } from '../types'

const filters: { id: Exclude<RunStatus, 'running'> | 'all'; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'passed', label: '성공' },
  { id: 'failed', label: '실패' },
]

const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function History() {
  const router = useRouter()
  const [filter, setFilter] = useState<RunStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  const [projects, setProjects] = useState<ProjectView[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api<RunSummary[]>('/runs').then(setRuns, (e: Error) => setError(e.message))
    api<ProjectView[]>('/projects').then(setProjects, () => {})
  }, [])
  if (!runs) return error ? <p role="alert" className="text-body text-fail">{error}</p> : <Loading>실행 기록을 불러오는 중입니다.</Loading>

  const shown = runs.filter((r) => (filter === 'all' || r.status === filter) && matchesQuery(r, query))
  const projectName = (id?: string) => projects.find((p) => p.id === id)?.name
  // 전체 실행으로 돌린 기록은 묶음 머리글 아래 모아 보여 준다 (기록은 최근 순이라 같은 묶음이 붙어 있다)
  const batchSummary = (batchId: string) => {
    const inBatch = runs.filter((r) => r.batchId === batchId)
    return `${inBatch.filter((r) => r.status === 'passed').length} / ${inBatch.length} 성공`
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-full border border-line bg-panel/70 p-1" role="group" aria-label="결과로 거르기">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`h-8 rounded-full px-4 text-body transition-colors duration-150 ${filter === f.id ? 'bg-raised text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_1px_3px_rgb(0_0_0/0.4)]' : 'text-ink-2 hover:text-ink'}`}
            >
              {f.label}
              <span className="ml-1.5 text-mute tabular-nums">{f.id === 'all' ? runs.length : runs.filter((r) => r.status === f.id).length}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="실행 기록 검색"
          placeholder="테스트 이름이나 주소"
          className={`${field} h-10 max-w-xs`}
        />
      </div>

      <Panel className="overflow-hidden">
        <table className="w-full text-left text-body">
          <thead className="border-b border-line text-meta whitespace-nowrap text-mute">
            <tr>
              <th className="w-full px-5 py-3 font-medium">테스트</th>
              <th className="px-4 py-3 font-medium">결과</th>
              <th className="px-4 py-3 text-right font-medium">단계</th>
              <th className="px-4 py-3 text-right font-medium">걸린 시간</th>
              <th className="px-5 py-3 text-right font-medium">실행 시각</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <Fragment key={r.id}>
              {r.batchId && shown[i - 1]?.batchId !== r.batchId && (
                <tr className="bg-raised/40 text-caption text-mute">
                  <td colSpan={5} className="px-5 py-2">
                    <span className="flex items-center gap-2">
                      전체 실행 · {projectName(r.projectId) ?? ''} · {batchSummary(r.batchId)}
                    </span>
                  </td>
                </tr>
              )}
              <tr
                onClick={() => router.push(`/app/runs/${r.id}/${r.status === 'running' ? 'live' : 'result'}`)}
                className="group cursor-pointer border-b border-line transition-colors duration-150 last:border-0 hover:bg-raised/60"
              >
                <td className="max-w-0 px-5 py-4">
                  {/* 키보드 사용자는 제목 링크로 연다 */}
                  <Link
                    href={`/app/runs/${r.id}/${r.status === 'running' ? 'live' : 'result'}`}
                    className="block truncate text-ink transition-colors duration-150 group-hover:text-sun"
                    title={r.title}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {r.title}
                  </Link>
                  <span className="mt-1 block truncate text-caption text-mute">
                    {projectName(r.projectId) && <span className="mr-2 text-ink-2">{projectName(r.projectId)}</span>}
                    <span className="font-mono">{r.url}</span>
                  </span>
                </td>
                <td className="px-4 py-4">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-4 py-4 text-right text-ink-2 tabular-nums">{r.stepCount}</td>
                <td className="px-4 py-4 text-right text-meta text-ink-2 tabular-nums">{formatClock(r.durationSec)}</td>
                <td className="px-5 py-4 text-right whitespace-nowrap text-ink-2 tabular-nums">{dateFmt.format(new Date(r.startedAt))}</td>
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <div className="flex flex-col items-center gap-4 px-5 py-14 text-center">
            <p className="text-body text-mute">{runs.length === 0 ? '아직 실행 기록이 없습니다. 새 테스트를 만들어 실행해 보세요.' : query.trim() ? '검색 결과가 없습니다.' : '이 조건에 맞는 실행 기록이 없습니다.'}</p>
            {runs.length === 0 && (
              <Link href="/app/new" className={btn.secondary}>
                새 테스트 만들기
              </Link>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}

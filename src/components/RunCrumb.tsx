// 화면 위쪽 경로: 프로젝트 › 프로젝트명 › 테스트명
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { ProjectView } from '../../shared/project.ts'
import { api } from '../lib/api'

export function Crumb({ items }: { items: { to?: string; label: string }[] }) {
  return (
    <nav aria-label="현재 위치" className="flex min-w-0 items-center gap-1.5 text-meta text-mute">
      <Link href="/app" className="shrink-0 transition-colors hover:text-ink">
        프로젝트
      </Link>
      {items.map((it) => (
        <span key={it.label} className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden="true">›</span>
          {it.to ? (
            <Link href={it.to} className="truncate transition-colors hover:text-ink">
              {it.label}
            </Link>
          ) : (
            <span className="truncate text-ink-2">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

/** 실행 기록이 속한 프로젝트와 테스트로 가는 경로. 프로젝트 정보가 없는 기록이면 아무것도 그리지 않는다 */
export function RunCrumb({ run }: { run: { projectId?: string; testId?: string } }) {
  const [project, setProject] = useState<ProjectView | null>(null)
  useEffect(() => {
    if (run.projectId) api<ProjectView>(`/projects/${run.projectId}`).then(setProject, () => setProject(null))
  }, [run.projectId])
  if (!project) return null
  const test = project.tests.find((t) => t.id === run.testId)
  return <Crumb items={[{ to: `/app/projects/${project.id}`, label: project.name }, ...(test ? [{ to: `/app/projects/${project.id}/tests/${test.id}`, label: test.title }] : [])]} />
}

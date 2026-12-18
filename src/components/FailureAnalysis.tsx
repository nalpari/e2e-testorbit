// 실패한 실행의 "원인 찾기": 서버가 소스(로컬 폴더나 GitHub 저장소)를 읽고 낸 추정(종류·원인·고칠 곳·방법)을 보여 준다.
import { useState } from 'react'
import Link from 'next/link'
import type { Project } from '../../shared/project.ts'
import { api } from '../lib/api'
import { githubHref, vscodeHref } from '../lib/editorLink'
import type { RunAnalysis, RunDetail } from '../types'
import { btn } from './styles'
import { Spinner } from './ui'

const kindLabel: Record<RunAnalysis['kind'], string> = { app: '앱이 깨짐', test: '테스트가 옛날 것', unknown: '판단 못 함' }
const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function FailureAnalysis({ run, source, onAnalyzed }: { run: RunDetail; source?: Pick<Project, 'sourceDir' | 'sourceRepo'>; onAnalyzed: (a: RunAnalysis) => void }) {
  const sourceDir = source?.sourceDir
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function analyze() {
    setLoading(true)
    setError(null)
    try {
      onAnalyzed((await api<{ analysis: RunAnalysis }>(`/runs/${run.id}/analyze`, {})).analysis)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  if (!sourceDir && !source?.sourceRepo) {
    return (
      <p className="mt-6 border-t border-line pt-5 text-body text-mute">
        소스 폴더나 GitHub 저장소를 적으면 원인과 고칠 곳을 찾아 줍니다.{' '}
        {run.projectId && (
          <Link href={`/app/projects/${run.projectId}`} className="text-ink underline underline-offset-4">
            프로젝트 설정
          </Link>
        )}
      </p>
    )
  }

  const a = run.analysis
  const button = (
    <button type="button" className={btn.secondary} disabled={loading} onClick={analyze}>
      {loading ? (
        <>
          <Spinner />
          원인을 찾는 중… (1~2분)
        </>
      ) : a ? (
        '다시 분석'
      ) : (
        '원인 찾기'
      )}
    </button>
  )

  return (
    <div className="mt-6 border-t border-line pt-5">
      {a ? (
        <>
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-body font-semibold">
              AI 분석 <span className="ml-2 text-caption font-normal text-mute">{dateFmt.format(new Date(a.createdAt))}</span>
              {a.repo && (
                <span className="ml-2 font-mono text-caption font-normal text-mute">
                  {a.repo.name}@{a.repo.sha.slice(0, 7)}
                </span>
              )}
            </h3>
            {button}
          </div>
          <dl className="mt-4 grid gap-4 text-body">
            <div>
              <dt className="text-caption text-mute">종류</dt>
              <dd className="mt-1">{kindLabel[a.kind]}</dd>
            </div>
            <div>
              <dt className="text-caption text-mute">추정 원인</dt>
              <dd className="mt-1 leading-relaxed">{a.cause}</dd>
            </div>
            {a.locations.length > 0 && (
              <div>
                <dt className="text-caption text-mute">고칠 곳</dt>
                <dd className="mt-1">
                  <ul className="flex flex-col gap-1.5">
                    {a.locations.map((l, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <code className="font-mono text-caption text-ink">
                          {l.file}
                          {l.line ? `:${l.line}` : ''}
                        </code>
                        <span className="text-ink-2">{l.note}</span>
                        {a.repo ? (
                          <a href={githubHref(a.repo.name, a.repo.sha, l.file, l.line)} target="_blank" rel="noreferrer" className="text-caption text-orbit underline underline-offset-4">
                            GitHub에서 보기
                          </a>
                        ) : (
                          sourceDir && (
                            <a href={vscodeHref(sourceDir, l.file, l.line)} className="text-caption text-orbit underline underline-offset-4">
                              VS Code에서 열기
                            </a>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            <div>
              <dt className="text-caption text-mute">고치는 방법</dt>
              <dd className="mt-1 leading-relaxed">{a.fix}</dd>
            </div>
            {a.readFiles.length > 0 && (
              <div>
                <dt className="text-caption text-mute">읽은 파일</dt>
                <dd className="mt-1 font-mono text-caption text-mute">{a.readFiles.join(', ')}</dd>
              </div>
            )}
          </dl>
          <p className="mt-5 text-caption text-mute">AI 분석은 추정입니다. 녹화와 스크린샷으로 확인한 뒤 고치세요.</p>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          {button}
          <span className="text-meta text-mute">
            {source?.sourceRepo ? `GitHub ${source.sourceRepo.repo}의 ${source.sourceRepo.branch ?? '기본'} 브랜치 최신 커밋을 받아 읽고` : '소스 폴더를 읽고'} 원인과 고칠 곳을 찾습니다. 소스는 고치지 않습니다.
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-meta text-fail">
          {error}
        </p>
      )}
    </div>
  )
}

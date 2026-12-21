import type { ReactNode } from 'react'
import { useState } from 'react'
import { Panel } from '../components/ui'
import { toolItems } from '../lib/tools'
import { api, type Tools } from '../lib/api'
import { pb } from '../lib/pb'
import { useRunnerRecord } from '../lib/runner'
import { useServerStatus } from '../lib/serverStatus'
import { useAuthUser } from '../lib/useAuthUser'

export function Settings() {
  const user = useAuthUser()
  const runner = useRunnerRecord()
  const status = useServerStatus()
  const ok = status !== null && status !== 'offline'
  const [openError, setOpenError] = useState('')
  const openDir = () => {
    setOpenError('')
    api('/open-data-dir', {}).catch((e: Error) => setOpenError(`폴더를 열지 못했습니다.${e.message ? ` ${e.message}` : ''}`))
  }
  const toolStatus = (key: keyof Tools) => {
    const v = ok ? status.tools[key] : null
    const text = status === 'offline' ? '로컬 서버에 연결하지 못했습니다.' : status === null ? '확인하는 중…' : (v ?? '설치되어 있지 않습니다.')
    const dot = status === null ? 'bg-mute/60' : status === 'offline' ? 'bg-fail' : v ? 'bg-pass' : 'bg-sun'
    return <ToolStatus dot={dot} text={text} />
  }
  const git = toolItems.find((i) => i.key === 'git')!

  return (
    <Panel className="max-w-3xl divide-y divide-line">
      {/* 로그아웃은 로그인 상태만 비운다. 로그인 화면으로 보내는 일은 AppLayout이 한 곳에서 맡는다 */}
      <Row title="내 계정" description="이 계정으로 로그인되어 있습니다.">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-body text-ink">{user?.name || '이름 없음'}</span>
          <code className="font-mono text-meta text-ink-2">{user?.email}</code>
          <button
            type="button"
            onClick={() => pb.authStore.clear()}
            className="h-8 rounded-lg border border-line bg-panel px-3 text-caption font-medium text-ink hover:bg-raised"
          >
            로그아웃
          </button>
        </div>
      </Row>
      <Row
        title="내 PC 실행 프로그램"
        description={
          <>
            단계 만들기는 이 PC에서 켠 실행 프로그램이 합니다. 터미널에서 <code className="font-mono">pnpm runner</code>로 켜고, 처음 한 번 이 계정으로 로그인합니다.
          </>
        }
      >
        <RunnerStatus runner={runner} />
      </Row>
      <Row
        title="브라우저"
        description="테스트는 Ego 브라우저의 기본 프로필에서 실행됩니다. 로그인된 사이트도 그대로 쓰므로, 실행 전에 단계를 꼭 검토하세요."
      >
        {toolStatus('ego')}
      </Row>
      <Row
        title="AI 단계 생성"
        description={
          <>
            이 PC에 설치된 Claude Code(<code className="font-mono">claude -p</code>)로 단계를 만듭니다. 따로 API 키를 넣을 필요가 없습니다.
          </>
        }
      >
        {toolStatus('claude')}
      </Row>
      <Row title={git.name} description={`${git.need}합니다.`}>
        {toolStatus('git')}
      </Row>
      <Row
        title="저장 위치"
        description="실행 기록, 녹화 프레임, 스크린샷, 내보낸 파일 정보는 아래 폴더에만 저장됩니다. 지우려면 그 폴더를 지우면 됩니다."
      >
        {ok && (
          <div className="flex flex-wrap items-center gap-3">
            <code className="font-mono text-meta break-all text-ink">{status.dataDir}</code>
            <button
              type="button"
              onClick={openDir}
              className="h-8 rounded-lg border border-line bg-panel px-3 text-caption font-medium text-ink hover:bg-raised"
            >
              폴더 열기
            </button>
          </div>
        )}
        {openError && <p className="mt-2 text-meta text-fail">{openError}</p>}
      </Row>
    </Panel>
  )
}

function Row({ title, description, children }: { title: string; description: ReactNode; children?: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-2 px-6 py-5 md:grid-cols-[160px_minmax(0,1fr)]">
      <h2 className="text-body font-semibold">{title}</h2>
      <div className="min-w-0">
        <p className="max-w-[60ch] text-meta leading-relaxed text-mute">{description}</p>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </section>
  )
}

const seenFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

function RunnerStatus({ runner }: { runner: ReturnType<typeof useRunnerRecord> }) {
  const { record, state } = runner
  if (state.kind === 'checking') return <ToolStatus dot="bg-mute/60" text="확인하는 중…" />
  const seen = record ? `마지막 소식 ${seenFmt.format(new Date(record.lastSeenAt.replace(' ', 'T')))}` : '한 번도 켜지 않았습니다.'
  if (state.kind === 'off') return <ToolStatus dot="bg-fail" text={`꺼져 있습니다. ${seen}`} />
  return (
    <div className="flex flex-col gap-1.5">
      <ToolStatus dot="bg-pass" text={`켜져 있습니다. ${seen}`} />
      {toolItems.map((t) => (
        <ToolStatus key={t.key} dot={state.tools[t.key] ? 'bg-pass' : 'bg-sun'} text={`${t.name}: ${state.tools[t.key] || '설치되어 있지 않습니다.'}`} />
      ))}
    </div>
  )
}

function ToolStatus({ dot, text }: { dot: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-meta text-ink">
      <span className={`size-1.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      {text}
    </span>
  )
}

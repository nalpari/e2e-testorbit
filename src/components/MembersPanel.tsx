// 프로젝트 멤버: 누구나 목록을 보고, 주인만 이메일로 넣고 뺀다(PocketBase 훅 pb_hooks/members.pb.js가 다시 확인한다).
import { useState, type FormEvent } from 'react'
import { db } from '../lib/pb'
import { pbErrorMessage } from '../lib/pbErrors'
import type { PbProjectView } from '../lib/projectsDb'
import { btn, field } from './styles'

export function MembersPanel({ project, me, onChanged }: { project: PbProjectView; me: string; onChanged: () => void }) {
  const isOwner = project.owner === me
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(pbErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      await db.addMember(project.id, email)
      setEmail('')
    })
  }

  return (
    <section aria-labelledby="members-title">
      <h3 id="members-title" className="text-body font-medium text-ink-2">
        멤버 {project.members.length}
      </h3>
      <p className="mt-1 text-caption text-mute">
        {isOwner ? '가입한 사람의 이메일을 넣으면 이 프로젝트와 테스트를 같이 보고 고칩니다.' : '멤버를 넣고 빼는 것은 프로젝트 주인만 할 수 있습니다.'}
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-line rounded-xl border border-line">
        {project.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body text-ink">{m.name || '이름 없음'}</span>
              <span className="block truncate font-mono text-caption text-mute">{m.email}</span>
            </span>
            {m.id === project.owner && <span className="shrink-0 rounded-full border border-line-strong px-2.5 text-caption leading-6 text-ink-2">주인</span>}
            {isOwner && m.id !== project.owner && (
              <button type="button" className={`${btn.secondary} h-8 px-3 text-meta`} disabled={busy} onClick={() => void run(() => db.removeMember(project.id, m.id))}>
                빼기
              </button>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <form onSubmit={add} noValidate className="mt-3 flex gap-2">
          <label htmlFor="member-email" className="sr-only">
            넣을 사람의 이메일
          </label>
          <input id="member-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="가입한 이메일" className={`${field} h-10`} />
          <button type="submit" className={btn.secondary} disabled={busy || !email.trim()}>
            넣기
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-meta text-fail">
          {error}
        </p>
      )}
    </section>
  )
}

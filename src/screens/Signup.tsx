import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthField, AuthShell } from '../components/AuthShell'
import { btn } from '../components/styles'
import { authErrorMessage } from '../lib/authErrors'
import { pb } from '../lib/pb'
import { safeNext } from '../lib/authGate'


export function Signup() {
  const router = useRouter()
  // 이미 로그인한 상태로 왔으면(쿠키만 지워진 경우 등) 바로 앱으로 보낸다
  useEffect(() => {
    if (pb.authStore.isValid) router.replace(safeNext(new URLSearchParams(location.search).get('next')))
  }, [router])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== passwordConfirm) {
      setError('비밀번호가 서로 다릅니다.')
      return
    }
    setError('')
    setBusy(true)
    try {
      // 가입한 뒤 바로 로그인까지 한다 (연습 때 PowerShell로 두 번 하던 것)
      // emailVisibility: 같은 프로젝트 멤버에게 이메일이 보이게(멤버 목록). 그 밖의 사람은 규칙상 회원 자체가 안 보인다
      await pb.collection('users').create({ email, password, passwordConfirm, name, emailVisibility: true })
      await pb.collection('users').authWithPassword(email, password)
      //router.replace('/app')
      router.replace(safeNext(new URLSearchParams(location.search).get('next')))

    } catch (err) {
      setError(authErrorMessage(err, 'signup'))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="가입"
      footer={
        <>
          이미 계정이 있나요?{' '}
          <Link href={`/login${location.search}`} className="font-medium text-orbit hover:underline">
            로그인
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <AuthField id="name" label="이름 (선택)" autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <AuthField id="email" label="이메일" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthField id="password" label="비밀번호" hint="8자 이상" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <AuthField id="password-confirm" label="비밀번호 확인" type="password" autoComplete="new-password" required value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} />
        {error && (
          <p role="alert" className="text-meta text-fail">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
          {busy ? '가입하는 중…' : '가입하기'}
        </button>
      </form>
    </AuthShell>
  )
}

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthField, AuthShell } from '../components/AuthShell'
import { btn } from '../components/styles'
import { authErrorMessage } from '../lib/authErrors'
import { pb } from '../lib/pb'
import { safeNext } from '../lib/authGate'


export function Login() {
  const router = useRouter()
  // 이미 로그인한 상태로 왔으면(쿠키만 지워진 경우 등) 바로 앱으로 보낸다
  useEffect(() => {
    if (pb.authStore.isValid) router.replace(safeNext(new URLSearchParams(location.search).get('next')))
  }, [router])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      // 성공하면 SDK가 토큰을 보관하고, pb.ts 의 onChange 가 쿠키로 복사한다
      await pb.collection('users').authWithPassword(email, password)
      //router.replace('/app')
      router.replace(safeNext(new URLSearchParams(location.search).get('next')))

    } catch (err) {
      setError(authErrorMessage(err, 'login'))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="로그인"
      footer={
        <>
          계정이 없나요?{' '}
          <Link href={`/signup${location.search}`} className="font-medium text-orbit hover:underline">
            가입하기
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <AuthField id="email" label="이메일" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthField id="password" label="비밀번호" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && (
          <p role="alert" className="text-meta text-fail">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
          {busy ? '로그인하는 중…' : '로그인'}
        </button>
      </form>
    </AuthShell>
  )
}

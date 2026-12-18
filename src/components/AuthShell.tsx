import Link from 'next/link'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { field } from './styles'
import { Logo, Panel } from './ui'

/** 로그인·가입 화면 공통 틀: 화면 가운데 카드 하나 */
export function AuthShell({ title, children, footer }: { title: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[400px]">
        <Link href="/" className="mb-8 inline-flex rounded-lg text-ink" aria-label="TestOrbit 소개 페이지로">
          <Logo />
        </Link>
        <Panel className="p-8">
          <h1 className="mb-6 text-[20px] leading-[28px] font-semibold">{title}</h1>
          {children}
        </Panel>
        <p className="mt-6 text-center text-meta text-mute">{footer}</p>
      </div>
    </main>
  )
}

/** 이름표 + 입력 칸 (+ 안내 한 줄) */
export function AuthField({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-body font-medium text-ink-2">
        {label}
      </label>
      <input id={id} {...input} className={`${field} h-11`} />
      {hint && <p className="mt-1.5 text-caption text-mute">{hint}</p>}
    </div>
  )
}

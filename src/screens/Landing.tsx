// TestOrbit 소개 페이지. 주 시각물은 앱의 실제 실행 화면 컴포넌트(RunView)다.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { RunView, StepProgress } from '../components/RunView'
import { Logo, Panel, ScaledFrame } from '../components/ui'
import { VirtualScreen } from '../components/VirtualScreen'
import { hashRoute } from '../lib/hashRoute'
import { totalSec } from '../lib/timeline'
import { usePlayback } from '../lib/usePlayback'
import { demoRun, draftSteps, examplePrompt } from '../mocks/data'

const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
}

const ctaPrimary =
  'inline-flex h-12 items-center justify-center rounded-full bg-sun px-7 text-[16px] font-semibold text-void transition-[background-color,transform] duration-200 hover:-translate-y-px hover:opacity-90 active:translate-y-0 active:scale-[0.97]'
const ctaSecondary =
  'inline-flex h-12 items-center justify-center rounded-full border border-line-strong px-7 text-[16px] text-ink transition-[background-color,transform] duration-200 hover:-translate-y-px hover:bg-raised active:translate-y-0 active:scale-[0.97]'

export function Landing() {
  const router = useRouter()
  // 예전 해시 주소(#/app/...)로 들어오면 새 주소로 보낸다
  useEffect(() => {
    const to = hashRoute(location.hash)
    if (to) router.replace(to)
  }, [router])

  return (
    <div className="landing">
      <header className="lp-nav">
        <div className="wrap flex h-full items-center justify-between">
          <a href="#main" onClick={(e) => {
              e.preventDefault() // 주소에 #main을 남기지 않고 직접 포커스를 옮긴다
              document.getElementById('main')?.focus()
            }} className="skip-link">
            본문으로 건너뛰기
          </a>
          <Link href="/" className="rounded-lg text-ink" aria-label="TestOrbit 홈">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2" aria-label="소개 페이지 메뉴">
            <button type="button" onClick={() => scrollToId('how')} className="lp-link hidden sm:inline-flex">
              작동 방식
            </button>
            <button type="button" onClick={() => scrollToId('results')} className="lp-link hidden sm:inline-flex">
              결과 화면
            </button>
            <Link href="/app" className="ml-2 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-void transition-transform duration-200 hover:-translate-y-px active:scale-[0.97]">
              시작하기
            </Link>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <HowItWorks />
        <Results />
      </main>

      <footer className="closing">
        <div className="starfield" aria-hidden="true" />
        <div className="wrap flex flex-col items-start justify-center">
          <h2 className="max-w-[16ch] text-[clamp(40px,5.6vw,80px)] leading-[1.05] font-semibold tracking-[-0.035em]">테스트할 흐름을 한 문장으로 적어 보세요</h2>
          <p className="mt-6 max-w-[46ch] text-[18px] leading-relaxed text-ink-2">
            URL과 확인할 내용을 적으면 바로 테스트 단계 초안이 나옵니다. 실행 전에 검토하고 고칠 수 있습니다.
          </p>
          <Link href="/app" className={`${ctaPrimary} mt-10`}>
            시작하기
          </Link>
          <p className="mt-16 text-[13px] text-mute">TestOrbit, 2026. 이 페이지의 실행 화면은 예시입니다.</p>
        </div>
      </footer>
    </div>
  )
}

function Hero() {
  const total = totalSec(demoRun.steps)
  const player = usePlayback(total, { autoplay: !reducedMotion, loop: true })
  // 움직임 줄이기 설정이면 클릭 표시가 보이는 'M 선택' 단계에 멈춰 둔다
  const t = reducedMotion && !player.playing && player.t === 0 ? 10 : player.t

  return (
    <section className="lp-section hero" aria-labelledby="hero-title" data-enter>
      <div className="starfield" aria-hidden="true" />
      <div className="wrap grid grid-cols-1 content-center items-start gap-6 lg:grid-cols-12 lg:gap-x-6">
        <div className="enter lg:col-span-5 lg:pr-6">
          <h1 id="hero-title" className="text-[clamp(32px,3.8vw,60px)] leading-[1.1] font-semibold tracking-[-0.035em]">
            <span className="block">웹 서비스 팀을 위한</span>
            <span className="block">AI 테스트 앱</span>
          </h1>
          <p className="mt-5 max-w-[40ch] text-[17px] lg:mt-6 lg:text-[18px] leading-relaxed text-ink-2">
            확인하고 싶은 흐름을 한국어로 적으면 Claude가 테스트 단계를 만들고, Ego 브라우저가 실제 사이트에서 실행합니다. 실행 과정은 실시간 화면으로 보고 녹화로 남깁니다.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 lg:mt-9">
            <Link href="/app" className={ctaPrimary}>
              시작하기
            </Link>
            <button type="button" onClick={() => scrollToId('how')} className={ctaSecondary}>
              작동 방식 보기
            </button>
          </div>
          <p className="mt-6 text-[14px] text-mute lg:mt-8">이 PC에서 도는 로컬 앱입니다. API 키 없이 Claude Code와 Ego 브라우저를 씁니다.</p>
        </div>

        <div className="enter enter-late min-w-0 lg:col-span-7">
          <div className="app-frame overflow-hidden rounded-2xl border border-line-strong bg-void/80 shadow-[0_40px_100px_rgb(0_0_0/0.55)]">
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-2">
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{demoRun.title}</span>
              <span className="hidden sm:block">
                <StepProgress steps={demoRun.steps} t={t} />
              </span>
              <button
                type="button"
                onClick={player.toggle}
                aria-label={player.playing ? '데모 일시정지' : '데모 재생'}
                className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-ink-2 transition-colors duration-200 hover:bg-raised hover:text-ink active:scale-95"
              >
                <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden="true">
                  {player.playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 3l8 5-8 5z" />}
                </svg>
              </button>
            </div>
            <div className="p-4" aria-hidden="true" inert>
              <ScaledFrame width={1000} height={622}>
                <div className="w-[1000px] p-1">
                  <RunView run={demoRun} t={t} />
                </div>
              </ScaledFrame>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function HowItWorks() {
  const stages = [
    { title: '흐름을 문장으로 적기', body: '대상 URL과 확인할 내용을 평소 말하듯 적습니다. 무엇이 보여야 성공인지 함께 적으면 됩니다.' },
    { title: '만들어진 단계 검토', body: 'Claude가 클릭, 입력, 확인 단계로 나눈 초안을 실행 전에 읽어 보고 순서를 확인합니다.' },
    { title: '브라우저에서 실행', body: 'Ego 브라우저가 대상 사이트를 열어 단계를 수행하고, 화면과 로그를 실시간으로 보여 줍니다.' },
  ]
  return (
    <section id="how" className="lp-section" aria-labelledby="how-title">
      <div className="wrap grid grid-cols-1 content-center gap-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-5 lg:pr-6">
          <h2 id="how-title" className="max-w-[14ch] text-[clamp(32px,3.6vw,52px)] leading-[1.1] font-semibold tracking-[-0.03em]">
            문장 하나가 테스트 단계가 되는 과정
          </h2>
          <ol className="mt-10 flex flex-col gap-7">
            {stages.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[36px_1fr] gap-4">
                <span className="flex size-9 items-center justify-center rounded-full border border-line-strong font-mono text-[14px] text-sun">{i + 1}</span>
                <div>
                  <h3 className="text-[18px] font-semibold">{s.title}</h3>
                  <p className="mt-1.5 max-w-[44ch] text-[15.5px] leading-relaxed text-ink-2">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <Panel className="app-frame min-w-0 self-center p-6 lg:col-span-7">
          <div className="rounded-xl border border-line bg-deck p-4 text-[15px] leading-relaxed text-ink">{examplePrompt}</div>
          <svg viewBox="0 0 24 24" className="mx-auto my-3 size-5 text-sun" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M12 4v15M6 13l6 6 6-6" />
          </svg>
          <ol className="flex flex-col gap-2" aria-label="AI가 만든 테스트 단계 예시">
            {draftSteps.map((s, i) => (
              <li key={s.id} className="flex gap-3 rounded-lg border border-line bg-deck px-3 py-2">
                <span className="w-4 pt-0.5 text-right font-mono text-[12px] text-mute">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[14px]">{s.title}</span>
                  <code className="block truncate font-mono text-[11.5px] text-mute">{s.action}</code>
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </section>
  )
}

function Results() {
  const failure = demoRun.failure!
  const failedStep = demoRun.steps.find((s) => s.id === failure.stepId)!
  const points = [
    { title: '녹화 영상과 단계 연결', body: '타임라인에서 단계를 누르면 영상이 그 순간으로 이동합니다.' },
    { title: '프로젝트 전체 실행', body: '현업에 넘기기 전에 프로젝트의 테스트를 순서대로 한 번에 돌립니다. 실패해도 끝까지 갑니다.' },
    { title: 'AI 분석', body: '실패하면 소스 폴더를 읽고 추정 원인과 고칠 파일·줄을 알려 줍니다. 소스는 고치지 않습니다.' },
  ]
  return (
    <section id="results" className="lp-section" aria-labelledby="results-title">
      <div className="wrap grid grid-cols-1 content-center gap-12 lg:grid-cols-12 lg:gap-x-6">
        <div className="app-frame order-2 flex min-w-0 flex-col gap-4 lg:order-1 lg:col-span-5 lg:pr-6">
          <VirtualScreen url={demoRun.url} frame={failedStep.frame} />
          <Panel className="p-5">
            <h3 className="text-[15px] font-semibold">AI 분석: {failedStep.title}</h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{demoRun.analysis!.cause}</p>
          </Panel>
        </div>
        <div className="order-1 lg:order-2 lg:col-span-7">
          <h2 id="results-title" className="max-w-[14ch] text-[clamp(32px,3.6vw,52px)] leading-[1.1] font-semibold tracking-[-0.03em]">
            실패한 단계와 원인을 한 화면에서
          </h2>
          <ul className="mt-10 flex flex-col gap-6">
            {points.map((p) => (
              <li key={p.title}>
                <h3 className="text-[18px] font-semibold">{p.title}</h3>
                <p className="mt-1.5 max-w-[44ch] text-[15.5px] leading-relaxed text-ink-2">{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

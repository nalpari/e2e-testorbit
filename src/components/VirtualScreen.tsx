// 원격 브라우저 창처럼 보이는 "가상 화면".
// 실제 실행은 Ego가 보낸 화면 이미지(image)를, 소개 페이지는 직접 그린 모의 쇼핑몰(frame)을 보여 준다.
import type { ReactNode } from 'react'
import type { FrameId } from '../types'
import { ScaledFrame } from './ui'

export const SCREEN_W = 1000
export const SCREEN_H = 625

interface Props {
  url: string
  /** 소개 페이지의 모의 화면 */
  frame?: FrameId
  /** 실제 화면 이미지 주소 (Ego 녹화 프레임이나 단계 스크린샷) */
  image?: string
  /** 클릭 표시를 그릴 논리 좌표. 없으면 표시하지 않음 */
  click?: { x: number; y: number }
  /** 주소창 오른쪽에 둘 배지 (REC, 녹화 재생). 화면 내용을 가리지 않게 창 테두리에 둔다 */
  badge?: ReactNode
  /** 실제 화면 위 마우스 위치(화면 비율 0~1) */
  pointer?: { x: number; y: number }
  /** 방금 누른 곳(화면 비율). key가 바뀌면 "클릭!" 표시가 다시 뜬다 */
  pointerClick?: { x: number; y: number; key: string }
  /** 방금 누른 키(예: Enter). id가 바뀌면 "Enter!" 표시가 다시 뜬다 */
  keyPress?: { key: string; id: string }
}

/** "클릭!"·"Enter!" 표시 모양 */
const actionBadge = 'click-label pointer-events-none absolute rounded-full bg-sun px-2 py-0.5 text-[12px] leading-4 font-semibold whitespace-nowrap text-void shadow-[0_2px_8px_rgb(0_0_0/0.45)]'

export function VirtualScreen({ url, frame, image, click, badge, pointer, pointerClick, keyPress }: Props) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-deck">
      <div className="flex h-11 items-center gap-3 border-b border-line bg-raised px-3">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
        </div>
        <div className="flex h-7 min-w-0 items-center gap-2 rounded-lg border border-line bg-deck px-2.5 text-meta text-ink-2">
          <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-mute" aria-hidden="true">
            <path d="M5 7V5a3 3 0 0 1 6 0v2M4 7h8v6H4z" fill="none" stroke="currentColor" strokeWidth="1.3" />
          </svg>
          <span className="truncate font-mono text-caption">{url}</span>
        </div>
        <span className="flex-1" />
        {badge}
      </div>
      <div className="relative">
        {/* 실제 화면은 Ego 창 비율 그대로 전체를 보여 준다(고정 틀에 맞추면 좌우가 잘린다) */}
        {image ? (
          // 마우스 표시가 이미지와 같은 상자를 쓰도록 이미지 크기에 딱 맞춘다(전체 화면에서도)
          <div className="relative mx-auto w-fit max-w-full">
            <img src={image} alt="" className="block h-auto w-full" />
            {/* 누른 자리는 커서 끝이 가리키고, 글자는 누른 버튼을 가리지 않게 화살표 오른쪽 아래에. 화면 아래 끝 근처면 잘리지 않게 위로 */}
            {pointerClick && (
              <span key={pointerClick.key} className={`${actionBadge} ${pointerClick.y > 0.85 ? '-mt-10' : 'mt-4'} ml-4`} style={{ left: `${pointerClick.x * 100}%`, top: `${pointerClick.y * 100}%` }} aria-hidden="true">
                클릭!
              </span>
            )}
            {/* 키에는 화면 위치가 없으니 커서 옆에, 커서를 모르면 화면 아래 가운데에 */}
            {keyPress && (
              <span
                key={keyPress.id}
                className={`${actionBadge} ${pointer ? 'mt-4 ml-4' : 'bottom-4 left-1/2 -translate-x-1/2'}`}
                style={pointer ? { left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` } : undefined}
                aria-hidden="true"
              >
                {keyPress.key}!
              </span>
            )}
            {pointer && (
              <div
                className="pointer-events-none absolute transition-[left,top] duration-100 ease-linear motion-reduce:transition-none"
                style={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` }}
                aria-hidden="true"
              >
                <svg viewBox="0 0 16 22" className="relative h-[22px] w-4 drop-shadow-[0_1px_2px_rgb(0_0_0/0.5)]">
                  <path d="M1 1v17l4.4-4.2 3 6.7 2.7-1.2-3-6.6H14z" fill="#fff" stroke="#10151a" strokeWidth="1.3" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </div>
        ) : (
          <ScaledFrame width={SCREEN_W} height={SCREEN_H}>
            {frame ? (
              <div key={frame} className="frame-in absolute inset-0">
                <MockStorePage frame={frame} />
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-[22px] text-mute">브라우저 화면을 기다리고 있습니다.</div>
            )}
            {click && (
              <div
                key={`${click.x}-${click.y}`}
                className="click-ring absolute size-14"
                style={{ left: click.x - 28, top: click.y - 28 }}
                aria-hidden="true"
              >
                <span className="absolute inset-[22px] rounded-full bg-sun shadow-[0_0_14px_var(--color-sun)]" />
              </div>
            )}
          </ScaledFrame>
        )}
      </div>
    </div>
  )
}

const products = [
  { name: '린넨 셔츠', price: '39,900원', tone: '#d9cdb8' },
  { name: '코튼 니트', price: '45,900원', tone: '#b9c6cf' },
  { name: '와이드 슬랙스', price: '42,900원', tone: '#c9c2d0' },
  { name: '데님 재킷', price: '69,900원', tone: '#aebdcf' },
]

function Shirt({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 100 100" className="size-1/2" aria-hidden="true">
      <path d="M35 18 20 26 10 44l13 7 6-9v42h42V42l6 9 13-7-10-18-15-8c-2 6-8 10-15 10s-13-4-15-10Z" fill={color} />
    </svg>
  )
}

/** 1000×625 좌표에 맞춰 그린 모의 쇼핑몰. 좌표는 mocks/data.ts의 click 값과 맞물린다. */
function MockStorePage({ frame }: { frame: FrameId }) {
  const cartCount = 0 // 데모 시나리오의 버그: 담아도 0에서 바뀌지 않는다
  return (
    <div className="absolute inset-0 bg-[#f6f5f2] font-sans text-[#22252b]">
      <header className="absolute inset-x-0 top-0 flex h-16 items-center border-b border-[#e3e1dc] bg-white px-10">
        <span className="text-[19px] font-semibold tracking-[-0.02em]">샘플 스토어</span>
        <span className="ml-10 flex h-9 w-[360px] items-center rounded-full bg-[#f0efeb] px-4 text-[13px] text-[#5f636a]">검색어를 입력하세요</span>
        <span className="ml-auto flex gap-6 text-[14px] text-[#555a62]">
          <span>로그인</span>
          <span className="relative">
            장바구니
            <span className="absolute -top-2 -right-4 flex size-5 items-center justify-center rounded-full bg-[#22252b] text-[11px] text-white">{cartCount}</span>
          </span>
        </span>
      </header>

      {frame === 'home' ? (
        <>
          <div className="absolute top-[84px] left-10 text-[15px] font-medium">이번 주 신상품</div>
          {products.map((p, i) => (
            <div key={p.name} className="absolute top-[120px] w-[215px]" style={{ left: 40 + i * 235 }}>
              <div className="flex h-[260px] items-center justify-center rounded-lg bg-white">
                <Shirt color={p.tone} />
              </div>
              <div className="mt-3 text-[15px]">{p.name}</div>
              <div className="mt-1 text-[14px] font-semibold">{p.price}</div>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="absolute top-[100px] left-10 flex h-[480px] w-[440px] items-center justify-center rounded-lg bg-white">
            <Shirt color={products[0].tone} />
          </div>
          <div className="absolute top-[104px] left-[540px] w-[420px]">
            <div className="text-[28px] font-semibold tracking-[-0.02em]">린넨 셔츠</div>
            <div className="mt-2 text-[20px] font-semibold">39,900원</div>
            <div className="mt-[46px] text-[14px] text-[#555a62]">사이즈</div>
          </div>
          {['S', 'M', 'L', 'XL'].map((s, i) => {
            const picked = s === 'M' && frame !== 'detail'
            return (
              <div
                key={s}
                className={`absolute top-[260px] flex h-11 w-[60px] items-center justify-center rounded-md border text-[15px] ${picked ? 'border-[#22252b] bg-[#22252b] text-white' : 'border-[#cfcdc7] bg-white'}`}
                style={{ left: 540 + i * 72 }}
              >
                {s}
              </div>
            )
          })}
          <div className="absolute top-[340px] left-[540px] flex h-14 w-[420px] items-center justify-center rounded-md bg-[#22252b] text-[16px] font-medium text-white">
            장바구니 담기
          </div>
          {frame === 'added' && (
            <div className="absolute top-[412px] left-[540px] flex h-12 w-[420px] items-center justify-center rounded-md border border-[#9fd3b8] bg-[#e8f6ee] text-[15px] text-[#1d5a3c]">
              장바구니에 담았습니다
            </div>
          )}
        </>
      )}
    </div>
  )
}

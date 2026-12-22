// 버튼과 입력칸의 공통 클래스. 모든 화면이 같은 모양을 쓰도록 한 곳에 둔다.
export const btn = {
  primary:
    'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-sun px-5 text-body font-semibold text-on-sun transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-raised-2 disabled:text-mute disabled:opacity-100',
  secondary:
    'inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line bg-panel px-5 text-body font-medium text-ink transition-[background-color,border-color,transform] duration-150 hover:bg-raised-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:text-mute disabled:hover:bg-panel',
}

export const field =
  'w-full rounded-xl border border-line-strong bg-deck px-4 text-body text-ink caret-orbit placeholder:text-mute/80 transition-[border-color,box-shadow] duration-150 hover:border-mute/60 focus:border-orbit/70 focus:shadow-[0_0_0_3px_rgb(105_214_223/0.15)]'

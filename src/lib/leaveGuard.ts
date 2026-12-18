/** 링크 클릭에서 "나갈 때 경고"가 볼 값들 */
export interface NavClick {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  defaultPrevented: boolean
  href: string | null
  target: string
  download: boolean
}

/** 이 앱 안의 다른 화면으로 가는 클릭인가. 새 탭, 다른 사이트, 다운로드, 같은 화면 안 이동은 아니다 */
export function isInAppNav(click: NavClick, current: string): boolean {
  if (click.href === null || click.defaultPrevented || click.download) return false
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false
  if (click.target !== '' && click.target !== '_self') return false
  const to = new URL(click.href, current)
  const here = new URL(current)
  if (to.origin !== here.origin) return false
  to.hash = ''
  here.hash = ''
  return to.href !== here.href
}

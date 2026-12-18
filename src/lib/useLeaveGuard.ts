import { useEffect } from 'react'
import { isInAppNav } from './leaveGuard'

/**
 * active인 동안 이 화면을 떠나려 하면 message로 확인을 받는다.
 * 앱 안 링크 클릭, 뒤로·앞으로 가기, 새로 고침·탭 닫기 세 가지를 막는다(Next에는 react-router의 useBlocker 같은 기능이 없다).
 */
export function useLeaveGuard(active: boolean, message: string) {
  useEffect(() => {
    if (!active) return

    // 링크: capture 단계라 Next Link의 이동보다 먼저 막는다
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!(a instanceof HTMLAnchorElement)) return
      const click = {
        button: e.button,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
        href: a.href,
        target: a.target,
        download: a.hasAttribute('download'),
      }
      if (isInAppNav(click, location.href) && !confirm(message)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }

    // 새로 고침·탭 닫기: 브라우저 기본 확인 창
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()

    // 뒤로·앞으로 가기: 같은 주소의 칸을 하나 더 쌓아 두고, 그 칸을 벗어나면 묻는다.
    // 확인이면 한 번 더 뒤로 가서 실제로 나가고, 취소면 칸을 다시 쌓아 그 자리에 남는다.
    // history.state를 그대로 복사하므로 Next 라우터는 같은 화면으로 본다
    history.pushState(history.state, '', location.href)
    const onPopState = () => {
      if (confirm(message)) {
        window.removeEventListener('popstate', onPopState)
        history.back()
      } else {
        history.pushState(history.state, '', location.href)
      }
    }

    document.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('popstate', onPopState)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('popstate', onPopState)
    }
  }, [active, message])
}

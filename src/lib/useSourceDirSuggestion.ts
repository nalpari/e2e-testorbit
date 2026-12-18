// 소스 폴더 칸 미리 채우기: 주소가 이 PC(localhost)이고 칸이 비어 있으면, 그 포트에서 실행 중인 서버의 프로젝트 폴더를 넣는다.
import { useEffect, useState } from 'react'
import { api } from './api'

const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/

/** 채운 값이 그대로 칸에 있으면 true (안내 문구용) */
export function useSourceDirSuggestion(url: string, value: string, setValue: (dir: string) => void): boolean {
  const [filled, setFilled] = useState<string | null>(null)
  useEffect(() => {
    if (value || !local.test(url)) return
    let alive = true
    // 주소를 타이핑하는 동안은 묻지 않는다
    const timer = setTimeout(() => {
      api<{ dir: string | null }>(`/source-dir?url=${encodeURIComponent(url)}`).then(
        (r) => {
          if (alive && r.dir) {
            setValue(r.dir)
            setFilled(r.dir)
          }
        },
        () => {},
      )
    }, 400)
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // value는 일부러 뺀다: 사용자가 칸을 비우면 주소가 바뀌기 전까지 다시 채우지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])
  return filled !== null && filled === value
}

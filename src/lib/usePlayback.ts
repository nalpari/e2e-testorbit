import { useEffect, useState } from 'react'

/**
 * 0초부터 total초까지 흐르는 재생 시계. 실행 화면의 모의 실시간 재생과 결과 화면의 녹화 플레이어가 같이 쓴다.
 * 백엔드가 생기면 실행 화면은 이 시계 대신 실제 진행 이벤트를 받는다.
 */
export function usePlayback(total: number, { autoplay = false, loop = false } = {}) {
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(autoplay)
  const [rate, setRate] = useState(1) // 재생 속도 배수

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const dt = ((now - last) / 1000) * rate
      last = now
      setT((prev) => {
        const next = prev + dt
        if (next < total) return next
        if (loop) return 0
        setPlaying(false) // 끝에 닿으면 멈춘다 (여러 번 불려도 결과가 같다)
        return total
      })
    }, 100)
    return () => clearInterval(id)
  }, [playing, total, loop, rate])

  function toggle() {
    if (!playing && t >= total) setT(0)
    setPlaying(!playing)
  }

  return { t, playing, toggle, seek: setT, done: t >= total, rate, setRate }
}

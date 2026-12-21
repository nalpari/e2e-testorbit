// 보호 파일(녹화 사진·스크린샷)을 열 때 붙이는 파일 토큰. PocketBase 파일 토큰은 짧게 살아서(기본 3분) 2분마다 새로 받는다.
import { useEffect, useState } from 'react'
import { pb } from './pb'

const REFRESH_MS = 2 * 60_000

/** 파일 토큰. 아직 못 받았으면 빈 글자 */
export function useFileToken(): string {
  const [token, setToken] = useState('')
  useEffect(() => {
    let alive = true
    const load = () => pb.files.getToken({ requestKey: null }).then((t) => alive && setToken(t), () => {})
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])
  return token
}

import { createContext, useContext } from 'react'
import type { ServerStatus } from './api'

/** AppLayout이 가져온 서버 상태 (Ego 설치 여부 등) */
export const ServerStatusContext = createContext<ServerStatus>(null)

export const useServerStatus = () => useContext(ServerStatusContext)

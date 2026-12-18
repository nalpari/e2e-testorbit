import { useEffect, useRef } from 'react'
import type { ProjectView } from '../../shared/project.ts'
import { api, type ServerStatus } from './api'
import { batchNotice, endedBatch } from './batchNotice'

/** 전체 실행을 시작한 화면이 보낸다. 레이아웃이 상태를 다시 읽어 그 실행을 지켜보기 시작한다 */
export const BATCH_STARTED_EVENT = 'testorbit:batch-started'

/** 전체 실행이 끝나면 어느 화면에 있든 알림을 띄운다. 앱에서는 플러그인이 표준 Notification을 Windows 알림으로 바꿔 준다 */
export function useBatchNotify(status: ServerStatus, refresh: () => void) {
  const batchId = status && status !== 'offline' ? status.batch?.id : undefined
  const prev = useRef<{ id: string; projectId: string } | null>(null)

  // 도는 동안 3초마다 상태를 다시 읽는다
  useEffect(() => {
    if (!batchId) return
    const timer = setInterval(refresh, 3000)
    return () => clearInterval(timer)
  }, [batchId, refresh])

  useEffect(() => {
    window.addEventListener(BATCH_STARTED_EVENT, refresh)
    return () => window.removeEventListener(BATCH_STARTED_EVENT, refresh)
  }, [refresh])

  useEffect(() => {
    // 상태를 못 읽은 때는 prev를 그대로 둔다(잠깐 끊겨도 끝난 실행을 놓치지 않게)
    if (status === null || status === 'offline') return
    const ended = endedBatch(prev.current, status)
    prev.current = status.batch
    if (!ended) return
    api<ProjectView>(`/projects/${ended.projectId}`)
      .then((view) => {
        const notice = batchNotice(view, ended.id)
        if (notice && typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(notice.title, { body: notice.body })
      })
      .catch(() => {})
  }, [status])
}

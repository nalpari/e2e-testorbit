import { useEffect } from 'react'
import { batchNotice } from './batchNotice'
import { projectBatch, watchMyBatches } from './batchesDb'
import { db, pb } from './pb'
import { useAuthUser } from './useAuthUser'

/** 전체 실행을 시작한 화면이 보낸다. (Task 5에서 프로젝트 화면이 PocketBase를 직접 읽게 되면 지운다) */
export const BATCH_STARTED_EVENT = 'testorbit:batch-started'

/** 내 전체 실행이 끝나면(실행 프로그램이 done으로 바꿈) 어느 화면에 있든 브라우저 알림을 띄운다 */
export function useBatchNotify() {
  const me = useAuthUser()?.id
  useEffect(() => {
    if (!me) return
    let alive = true
    let stop: (() => Promise<void>) | null = null
    watchMyBatches(pb, me, async ({ projectId, status }) => {
      if (status !== 'done' || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
      try {
        const [project, batch] = await Promise.all([db.getProject(projectId), projectBatch(pb, projectId)])
        const notice = batch && batchNotice(project.name, batch)
        if (notice) new Notification(notice.title, { body: notice.body })
      } catch {
        // 알림을 못 띄워도 화면에는 결과가 보인다
      }
    }).then(
      (s) => {
        if (alive) stop = s
        else void s()
      },
      () => {},
    )
    return () => {
      alive = false
      void stop?.()
    }
  }, [me])
}

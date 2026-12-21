// 테스트 하나 실행 버튼. 누르면 차례로 확인한다: 실행 프로그램이 켜져 있고 Ego가 있나 → 다른 멤버가 고친 뒤 처음인가(확인 창)
// → 위험 단어가 있나(확인 창) → 실행 프로그램에 일감을 넣고, 실행 기록이 생기면 실행 화면으로 간다.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { stepsFingerprint } from '../../shared/fingerprint.ts'
import { withSetup } from '../../shared/project.ts'
import { findDangerWords } from '../../shared/steps.ts'
import type { DangerItem } from './api'
import { requestRun } from './jobs'
import { pb } from './pb'
import { pbErrorMessage } from './pbErrors'
import type { PbProjectView } from './projectsDb'
import { editedByOther } from './runGuard'
import { runnerBlock, useRunner } from './runner'
import { myLastRunAt } from './runsDb'
import { useAuthUser } from './useAuthUser'

export function useRunTest(project: PbProjectView | null, testId: string | undefined) {
  const router = useRouter()
  const me = useAuthUser()?.id ?? ''
  const block = runnerBlock(useRunner(), 'ego')
  const [danger, setDanger] = useState<DangerItem[] | null>(null)
  const [edited, setEdited] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** confirmedDanger: 위험 단어 확인 창에서 눌렀나. editOk: 다른 멤버가 고쳤다는 확인 창을 이미 넘겼나 */
  async function run(confirmedDanger = false, editOk = false) {
    const test = project?.tests.find((t) => t.id === testId)
    if (!project || !test) return
    if (block) return setError(block)
    setError(null)
    if (!editOk) {
      const lastRun = await myLastRunAt(pb, test.id, me).catch(() => undefined)
      const message = editedByOther({ me, members: project.members, test, setup: { by: project.setupUpdatedBy, at: project.setupUpdatedAt }, myLastRunAt: lastRun })
      if (message) return setEdited(message)
    }
    setEdited(null)
    const steps = withSetup(project.setupSteps, test.steps)
    const words = findDangerWords(steps)
    if (words.length && !confirmedDanger) return setDanger([{ testId: test.id, title: test.title, words }])
    setDanger(null)
    setStarting(true)
    try {
      const id = await requestRun(pb, { projectId: project.id, testId: test.id, fingerprint: stepsFingerprint(steps), confirmDanger: confirmedDanger })
      router.push(`/app/runs/${id}/live`)
    } catch (e) {
      setError(pbErrorMessage(e))
      setStarting(false)
    }
  }

  return {
    run,
    danger,
    edited,
    dismiss: () => {
      setDanger(null)
      setEdited(null)
    },
    starting,
    error,
    block,
  }
}

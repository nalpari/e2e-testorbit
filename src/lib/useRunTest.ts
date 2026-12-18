import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, type ApiError, type DangerItem } from './api'

/** 테스트 하나를 실행하고 실행 화면으로 간다. 위험 단어가 있으면 서버가 확인을 요구하므로 danger를 돌려준다 */
export function useRunTest(projectId: string | undefined, testId: string | undefined) {
  const router = useRouter()
  const [danger, setDanger] = useState<DangerItem[] | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(confirmed = false) {
    if (!projectId || !testId) return
    setStarting(true)
    setError(null)
    try {
      const { id } = await api<{ id: string }>(`/projects/${projectId}/tests/${testId}/run`, { confirmDanger: confirmed })
      router.push(`/app/runs/${id}/live`)
    } catch (e) {
      const err = e as ApiError
      if (err.danger) setDanger(err.danger)
      else setError(err.message)
      setStarting(false)
    }
  }

  return { run, danger, dismiss: () => setDanger(null), starting, error }
}

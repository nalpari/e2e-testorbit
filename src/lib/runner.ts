// 내 PC 실행 프로그램(pnpm runner)의 상태. 실행 프로그램이 20초마다 runners 레코드를 고치고, 화면은 그것으로 버튼을 열거나 안내한다.
import { useEffect, useState } from 'react'
import { pb } from './pb'
import { useAuthUser } from './useAuthUser'

/** 이보다 오래 소식이 없으면 꺼진 것으로 본다 */
export const ONLINE_MS = 60_000

type Tools = { ego: string; claude: string; git: string }
type RunnerRecord = { lastSeenAt: string } & Tools

export type RunnerState = { kind: 'checking' } | { kind: 'off' } | { kind: 'ready'; tools: Tools }

/** undefined: 아직 읽는 중, null: 실행 프로그램을 한 번도 켜지 않음 */
export function runnerState(rec: RunnerRecord | null | undefined, now: number): RunnerState {
  if (rec === undefined) return { kind: 'checking' }
  if (!rec || now - Date.parse(rec.lastSeenAt.replace(' ', 'T')) > ONLINE_MS) return { kind: 'off' }
  return { kind: 'ready', tools: { ego: rec.ego, claude: rec.claude, git: rec.git } }
}

/** 이 일을 못 하는 이유(버튼 옆 안내). 할 수 있거나 아직 확인 중이면 null */
export function runnerBlock(state: RunnerState, need: 'claude' | 'ego'): string | null {
  if (state.kind === 'off') return '내 PC 실행 프로그램이 꺼져 있습니다. 터미널에서 pnpm runner로 켜 주세요.'
  if (state.kind !== 'ready') return null
  if (need === 'claude' && !state.tools.claude) return '이 PC에 Claude Code가 없어 단계를 만들 수 없습니다. 설정에서 설치 안내를 보세요.'
  if (need === 'ego' && !state.tools.ego) return '이 PC에 Ego 브라우저가 없어 실행할 수 없습니다. 설정에서 설치 안내를 보세요.'
  return null
}

/** 내 실행 프로그램 레코드(그대로)와 상태. 실시간으로 받고, 꺼짐을 알아채려고 10초마다 다시 계산한다 */
export function useRunnerRecord(): { record: RunnerRecord | null | undefined; state: RunnerState } {
  const me = useAuthUser()?.id
  const [record, setRecord] = useState<RunnerRecord | null | undefined>(undefined)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!me) return
    let alive = true
    const runners = pb.collection('runners')
    runners.getFullList({ requestKey: null }).then(
      (rows) => alive && setRecord((rows[0] as unknown as RunnerRecord) ?? null),
      () => alive && setRecord(null),
    )
    const unsub = runners.subscribe('*', (e) => {
      if (!alive) return
      setRecord(e.record as unknown as RunnerRecord)
      setNow(Date.now())
    })
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => {
      alive = false
      clearInterval(timer)
      void unsub.then((stop) => stop()).catch(() => {})
    }
  }, [me])

  return { record, state: runnerState(record, now) }
}

export const useRunner = (): RunnerState => useRunnerRecord().state

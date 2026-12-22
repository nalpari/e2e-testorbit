// 다른 멤버가 고친 단계를 내가 처음 돌릴 때 묻는다(설계 §7 "다른 멤버가 고친 단계 돌리기").
// 테스트나 공통 시작 단계를 마지막으로 고친 사람이 내가 아니고, 그 뒤로 내가 그 테스트를 돌린 적이 없으면 확인 문구를 돌려준다.
// pocketbase/ 의 통합 테스트(node)도 불러오므로 import 에 .ts 를 붙인다.
import type { Member } from './projectsDb.ts'

const fmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function editedByOther(input: {
  me: string
  members: Member[]
  test: { updatedBy: string; updatedAt: string }
  setup?: { by?: string; at?: string }
  /** 내가 이 테스트를 마지막으로 돌린 때. 없으면 한 번도 안 돌림 */
  myLastRunAt?: string
}): string | null {
  const { me, members, test, setup, myLastRunAt } = input
  const edits: { by: string; at: string; what: string }[] = []
  if (test.updatedBy && test.updatedBy !== me) edits.push({ by: test.updatedBy, at: test.updatedAt, what: '이 테스트' })
  if (setup?.by && setup.at && setup.by !== me) edits.push({ by: setup.by, at: setup.at, what: '공통 시작 단계' })
  const lastRun = myLastRunAt ? Date.parse(myLastRunAt) : -Infinity
  const latest = edits.filter((e) => Date.parse(e.at) > lastRun).sort((x, y) => Date.parse(y.at) - Date.parse(x.at))[0]
  if (!latest) return null
  const who = members.find((m) => m.id === latest.by)
  const name = who?.name || who?.email || '다른 멤버'
  return `${name}님이 ${fmt.format(new Date(latest.at))}에 ${latest.what}를 고쳤습니다. 실행할까요?`
}

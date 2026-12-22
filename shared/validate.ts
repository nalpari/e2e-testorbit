// 테스트·공통 시작 단계·GitHub 저장소 입력 검사. 브라우저(PocketBase에 저장하기 전)와 로컬 서버가 함께 쓴다.
import { branchOk, parseRepo } from './project.ts'
import { isHttpUrl, stepError, type Step } from './steps.ts'

const pickStep = ({ id, type, title, target, value }: Step): Step => ({ id: String(id), type, title, target, value })

/** 테스트 입력(제목·주소·단계) 검사. 문제가 없으면 정리된 값을 돌려준다 */
export function cleanTest(body: { title?: string; url?: string; steps?: Step[] }): { error: string } | { title: string; url: string; steps: Step[] } {
  const steps = body.steps ?? []
  if (!body.url || !isHttpUrl(body.url)) return { error: 'http:// 또는 https:// 주소만 테스트할 수 있습니다.' }
  if (steps.length === 0 || steps.length > 50) return { error: '단계는 1~50개여야 합니다.' }
  const bad = steps.findIndex((s) => stepError(s, body.url!))
  if (bad >= 0) return { error: `${bad + 1}단계: ${stepError(steps[bad], body.url)}` }
  const clean = steps.map(pickStep)
  return { title: body.title?.trim() || clean[0].title, url: body.url, steps: clean }
}

/** 공통 시작 단계 검사(0~20개). 문제가 없으면 정리된 단계를 돌려준다 */
export function cleanSetup(steps: unknown, baseUrl: string): { error: string } | { steps: Step[] } {
  if (!Array.isArray(steps) || steps.length > 20) return { error: '공통 시작 단계는 20개까지입니다.' }
  const bad = steps.findIndex((s: Step) => stepError(s, baseUrl))
  if (bad >= 0) return { error: `공통 ${bad + 1}단계: ${stepError(steps[bad] as Step, baseUrl)}` }
  return { steps: (steps as Step[]).map(pickStep) }
}

/** GitHub 저장소 칸 검사(모양만). 저장소를 비우면 null. 접근할 수 있는지는 실행하는 PC가 확인한다 */
export function cleanRepoInput(repo: string, branch: string): { error: string } | { repo: string; branch: string } | null {
  if (!repo.trim()) return null
  const parsed = parseRepo(repo)
  if (!parsed) return { error: 'GitHub 저장소는 owner/repo 또는 https://github.com/owner/repo 모양으로 적어 주세요.' }
  const b = branch.trim()
  if (b && !branchOk(b)) return { error: '브랜치 이름이 올바르지 않습니다.' }
  return { repo: parsed, branch: b }
}

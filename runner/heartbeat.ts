// 실행 프로그램이 살아 있음과 도구(Ego·Claude·git) 상태를 runners 레코드에 적는다. 웹 화면은 이것으로 버튼을 열거나 안내한다.
import { readFileSync } from 'node:fs'
import type PocketBase from 'pocketbase'
import { checkTools, type Tools } from './tools.ts'

export const RUNNER_VERSION: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

/** 내 runners 레코드를 만들거나(처음) 고친다. 레코드 id를 돌려준다 */
export async function reportStatus(pb: PocketBase, tools: Tools): Promise<string> {
  const user = pb.authStore.record!.id
  const data = {
    lastSeenAt: new Date().toISOString(),
    ego: tools.ego ?? '',
    claude: tools.claude ?? '',
    git: tools.git ?? '',
    claudeMode: 'login',
    version: RUNNER_VERSION,
  }
  const [mine] = await pb.collection('runners').getFullList({ filter: pb.filter('user = {:user}', { user }) })
  if (mine) return (await pb.collection('runners').update(mine.id, data)).id
  return (await pb.collection('runners').create({ user, ...data })).id
}

/** 켤 때 도구를 한 번 점검하고, intervalMs마다 상태를 알린다. 멈추는 함수를 돌려준다 */
export function startHeartbeat(pb: PocketBase, intervalMs = 20_000): () => void {
  let tools: Tools | null = null
  const beat = async () => {
    try {
      tools ??= await checkTools()
      await reportStatus(pb, tools)
    } catch (e) {
      console.error(`상태를 알리지 못했습니다: ${(e as Error).message}`)
    }
  }
  void beat()
  const timer = setInterval(beat, intervalMs)
  return () => clearInterval(timer)
}

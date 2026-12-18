// 로컬 서버(server/) 호출. Next가 /api 를 서버로 넘긴다.

/** 위험 단어가 든 테스트. 서버가 확인을 요구할 때 오류와 함께 보낸다 */
export interface DangerItem {
  testId: string
  title: string
  words: string[]
}

export class ApiError extends Error {
  danger?: DangerItem[]
}

export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST', signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new ApiError(data.error ?? `서버 오류 (${res.status})`)
    err.danger = data.danger
    throw err
  }
  return data as T
}

/** 녹화 프레임(frames)이나 단계 스크린샷(screenshots) 주소 */
export const runFileUrl = (runId: string, kind: 'frames' | 'screenshots', file: string) => `/api/runs/${runId}/${kind}/${file}`

/** 서버 상태. offline은 서버에 연결하지 못한 경우 */
export interface Tools {
  ego: string | null
  claude: string | null
  git: string | null
}
export type ServerStatus =
  | { ego: string | null; busy: boolean; tools: Tools; dataDir: string; batch: { id: string; projectId: string } | null }
  | 'offline'
  | null


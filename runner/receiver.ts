// 로컬 수신기: Ego 안의 실행 스크립트(egoRun.ts)가 보내는 진행 이벤트를 받는다.
// 127.0.0.1의 빈 포트에서만 듣고, 실행마다 따로 정한 토큰이 맞아야 받는다. 로그인 토큰은 Ego 안으로 넘기지 않는다(설계 §8).
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { RunnerEvent } from '../shared/run.ts'

export interface Receiver {
  url: string
  /** 실행 하나의 받는 곳을 연다. post 주소와 토큰을 Ego 스크립트에 넘긴다 */
  open(runId: string, onEvent: (ev: RunnerEvent) => void): { post: string; token: string; close(): void }
  stop(): Promise<void>
}

export async function startReceiver(): Promise<Receiver> {
  const routes = new Map<string, { token: string; onEvent: (ev: RunnerEvent) => void }>()
  const server = createServer(async (req, res) => {
    const id = req.url?.match(/^\/runs\/([\w-]+)\/events$/)?.[1]
    const route = id ? routes.get(id) : undefined
    if (req.method !== 'POST' || !route) return void res.writeHead(404).end()
    if (req.headers['x-runner-token'] !== route.token) return void res.writeHead(403).end()
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 1_000_000) return void res.writeHead(413).end()
    }
    try {
      route.onEvent(JSON.parse(body) as RunnerEvent)
    } catch {
      return void res.writeHead(400).end()
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end('{}')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  return {
    url,
    open(runId, onEvent) {
      const token = randomUUID()
      routes.set(runId, { token, onEvent })
      return { post: `${url}/runs/${runId}/events`, token, close: () => void routes.delete(runId) }
    },
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}

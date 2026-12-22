// 실행 프로그램의 상태 알리기(runner/heartbeat.ts)를 진짜 PocketBase에 붙여 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import type PocketBase from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reportStatus } from '../runner/heartbeat.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

describe('reportStatus', () => {
  let server: TestPb
  let a: PocketBase

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('처음엔 만들고 그다음엔 같은 줄을 고친다', async () => {
    const tools = { ego: 'ego 1', claude: null, git: 'git 2' }
    const first = await reportStatus(a, tools)
    const second = await reportStatus(a, tools)
    expect(second).toBe(first)
    const rows = await a.collection('runners').getFullList()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ user: a.authStore.record!.id, ego: 'ego 1', claude: '', git: 'git 2', claudeMode: 'login' })
    expect(rows[0].version).toBeTruthy()
    expect(rows[0].lastSeenAt).toBeTruthy()
  })
})

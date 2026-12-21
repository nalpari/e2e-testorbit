// batches(전체 실행) 권한·훅 테스트: 멤버는 보고, 돌린 사람만 멈추고, 프로젝트마다 한 번에 하나만 돈다.
// 돌린 사람의 실행 프로그램이 60초 넘게 소식이 없으면 다른 멤버가 넘겨받는다. pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

const SITE = 'https://example.com'

describe('batches 규칙과 훅', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let c: PocketBase
  let A: string
  let B: string
  let C: string
  let P: string
  let T: string

  const batch = (pb: PocketBase, by: string) =>
    pb.collection('batches').create({ project: P, requestedBy: by, status: 'running', testIds: [T], startedAt: new Date().toISOString() })

  /** 내 실행 프로그램이 msAgo 전에 마지막으로 소식을 보낸 것으로 */
  async function runnerSeen(pb: PocketBase, msAgo: number) {
    const user = pb.authStore.record!.id
    const lastSeenAt = new Date(Date.now() - msAgo).toISOString()
    const [mine] = await pb.collection('runners').getFullList({ filter: pb.filter('user = {:user}', { user }) })
    if (mine) await pb.collection('runners').update(mine.id, { lastSeenAt })
    else await pb.collection('runners').create({ user, lastSeenAt, ego: 'ego', claude: '', git: '', claudeMode: 'login', version: '0.1.0' })
  }

  /** 슈퍼유저로 돌고 있는 전체 실행을 모두 끝냄(테스트끼리 섞이지 않게) */
  async function finishAll() {
    const su = await server.superuser()
    for (const r of await su.collection('batches').getFullList({ filter: 'status = "running"' })) await su.collection('batches').update(r.id, { status: 'done' })
  }

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    c = await signUp(server.url, 'c@test.local')
    A = a.authStore.record!.id
    B = b.authStore.record!.id
    C = c.authStore.record!.id
    await a.collection('users').update(A, { name: '주인A' })
    await b.collection('users').update(B, { name: '멤버B' })
    P = (await a.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    const su = await server.superuser()
    await su.collection('projects').update(P, { 'members+': B })
    T = (await a.collection('tests').create({ project: P, title: 't', url: SITE, steps: [{ id: 's1', type: 'goto', title: '열기', value: SITE }], createdBy: A, updatedBy: A })).id
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('멤버는 자기 이름으로 전체 실행을 만들고 남·남의 이름은 못 만든다', async () => {
    await runnerSeen(a, 0)
    expect((await batch(a, A)).status).toBe('running')
    await finishAll()
    await expect(batch(c, C)).rejects.toMatchObject({ status: 400 })
    await expect(batch(b, A)).rejects.toMatchObject({ status: 400 })
  })

  it('같은 프로젝트에 돌고 있으면 다른 멤버는 거절된다', async () => {
    await runnerSeen(a, 0)
    await batch(a, A)
    await expect(batch(b, B)).rejects.toMatchObject({ status: 400, response: { message: '주인A 님이 전체 실행 중입니다.' } })
    await finishAll()
  })

  it('돌린 사람만 멈춘다', async () => {
    await runnerSeen(a, 0)
    const mine = await batch(a, A)
    await expect(b.collection('batches').update(mine.id, { status: 'stopped' })).rejects.toMatchObject({ status: 404 })
    expect((await a.collection('batches').update(mine.id, { status: 'stopped' })).status).toBe('stopped')
  })

  it('소식 없는 전체 실행은 넘겨받는다', async () => {
    await runnerSeen(a, 120_000)
    const old: RecordModel = await batch(a, A)
    expect((await batch(b, B)).status).toBe('running')
    const su = await server.superuser()
    const after = await su.collection('batches').getOne(old.id)
    expect(after.status).toBe('stopped')
    expect(after.endedAt).toBeTruthy()
    await finishAll()
  })

  it('멤버는 보고 남은 못 본다', async () => {
    expect((await b.collection('batches').getFullList()).length).toBeGreaterThan(0)
    expect(await c.collection('batches').getFullList()).toEqual([])
  })

  it('실행 기록과 일감에 전체 실행을 잇는다', async () => {
    await runnerSeen(a, 0)
    const id = (await batch(a, A)).id
    const run = await a.collection('runs').create({ project: P, test: T, requestedBy: A, batch: id, title: 't', url: SITE, status: 'running', startedAt: new Date().toISOString(), durationSec: 0, stepCount: 1, steps: [], logs: [] })
    expect(run.batch).toBe(id)
    const job = await a.collection('jobs').create({ kind: 'batch', project: P, batch: id, requestedBy: A, status: 'queued', input: {} })
    expect(job.batch).toBe(id)
    await finishAll()
  })
})

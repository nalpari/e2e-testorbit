// jobs(일감)·runners(실행 프로그램 상태) 권한 테스트: 같은 프로젝트 멤버여도 남의 일감과 실행 프로그램은 못 본다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

const SITE = 'https://example.com'

describe('jobs·runners 규칙', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let c: PocketBase
  let A: string
  let B: string
  let C: string
  let P: string
  let aJob: RecordModel

  /** by의 이름으로 프로젝트 P에 단계 만들기 일감을 넣는다 */
  const job = (pb: PocketBase, by: string, extra: object = {}) =>
    pb.collection('jobs').create({ kind: 'generate', project: P, requestedBy: by, status: 'queued', input: { url: SITE, goal: '로그인' }, ...extra })

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    c = await signUp(server.url, 'c@test.local')
    A = a.authStore.record!.id
    B = b.authStore.record!.id
    C = c.authStore.record!.id
    P = (await a.collection('projects').create({ name: 'P', url: SITE, owner: A, members: [A] })).id
    const su = await server.superuser()
    await su.collection('projects').update(P, { 'members+': B })
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('멤버는 자기 이름으로 일감을 만든다', async () => {
    aJob = await job(a, A)
    expect(aJob.status).toBe('queued')
  })

  it('남의 이름, 멤버 아닌 프로젝트, queued가 아닌 상태로는 못 만든다', async () => {
    await expect(job(a, B)).rejects.toMatchObject({ status: 400 })
    await expect(job(c, C)).rejects.toMatchObject({ status: 400 })
    await expect(job(a, A, { status: 'working' })).rejects.toMatchObject({ status: 400 })
  })

  it('같은 프로젝트 멤버도 남의 일감은 못 본다', async () => {
    expect(await b.collection('jobs').getFullList()).toEqual([])
    await expect(b.collection('jobs').getOne(aJob.id)).rejects.toMatchObject({ status: 404 })
  })

  it('내 일감의 상태와 결과는 고치지만 요청자·프로젝트·종류는 못 바꾼다', async () => {
    const done = await a.collection('jobs').update(aJob.id, { status: 'done', output: { steps: [] } })
    expect(done.status).toBe('done')
    await expect(a.collection('jobs').update(aJob.id, { requestedBy: B })).rejects.toMatchObject({ status: 404 })
    await expect(a.collection('jobs').update(aJob.id, { kind: 'run' })).rejects.toMatchObject({ status: 404 })
  })

  it('일감은 지울 수 없다', async () => {
    await expect(a.collection('jobs').delete(aJob.id)).rejects.toMatchObject({ status: 403 })
  })

  it('실행 프로그램 상태는 한 사람에 하나, 나만 본다', async () => {
    const status = { lastSeenAt: new Date().toISOString(), ego: 'ego 1', claude: '', git: '', claudeMode: 'login', version: '0.1.0' }
    await a.collection('runners').create({ user: A, ...status })
    await expect(a.collection('runners').create({ user: A, ...status })).rejects.toMatchObject({ status: 400 })
    expect(await b.collection('runners').getFullList()).toEqual([])
    await expect(a.collection('runners').create({ user: B, ...status })).rejects.toMatchObject({ status: 400 })
  })
})

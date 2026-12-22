// runs(실행 기록)·frames(녹화 사진) 권한 테스트: 멤버는 보고, 돌린 사람만 만들고 고치고 올린다. 남은 아무것도 못 본다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

const SITE = 'https://example.com'
const jpg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'f.jpg', { type: 'image/jpeg' })

describe('runs·frames 규칙', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let c: PocketBase
  let A: string
  let B: string
  let C: string
  let P: string
  let T: string
  let aRun: RecordModel
  let frame: RecordModel

  const run = (pb: PocketBase, by: string) =>
    pb.collection('runs').create({ project: P, test: T, requestedBy: by, title: 't', url: SITE, status: 'running', startedAt: new Date().toISOString(), durationSec: 0, stepCount: 1, steps: [], logs: [] })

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
    T = (await a.collection('tests').create({ project: P, title: 't', url: SITE, steps: [{ id: 's1', type: 'goto', title: '열기', value: SITE }], createdBy: A, updatedBy: A })).id
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('멤버는 자기 이름으로 실행 기록을 만들고 남의 이름으로는 못 만든다', async () => {
    aRun = await run(a, A)
    expect(aRun.status).toBe('running')
    await expect(run(a, B)).rejects.toMatchObject({ status: 400 })
    await expect(run(c, C)).rejects.toMatchObject({ status: 400 })
  })

  it('멤버는 실행 기록과 녹화 사진을 보고, 남은 못 본다', async () => {
    frame = await a.collection('frames').create({ run: aRun.id, atSec: 0.1, ptr: { x: 0.5, y: 0.5 }, image: jpg() })
    expect((await b.collection('runs').getFullList()).map((r) => r.id)).toEqual([aRun.id])
    expect((await b.collection('frames').getFullList()).map((f) => f.id)).toEqual([frame.id])
    expect(await c.collection('runs').getFullList()).toEqual([])
    expect(await c.collection('frames').getFullList()).toEqual([])
  })

  it('돌린 사람만 실행 기록을 고치고 사진을 올린다', async () => {
    await expect(b.collection('runs').update(aRun.id, { status: 'passed' })).rejects.toMatchObject({ status: 404 })
    await expect(b.collection('frames').create({ run: aRun.id, atSec: 0.2, image: jpg() })).rejects.toMatchObject({ status: 400 })
    expect((await a.collection('runs').update(aRun.id, { status: 'passed' })).status).toBe('passed')
  })

  it('보호 파일은 토큰 없이 안 열린다', async () => {
    const plain = await fetch(a.files.getURL(frame, frame.image))
    expect(plain.status).toBe(404) // 토큰이 없으면 없는 파일처럼 보인다
    const withToken = await fetch(a.files.getURL(frame, frame.image, { token: await a.files.getToken() }))
    expect(withToken.status).toBe(200)
  })

  it('일감에 테스트와 실행 기록을 잇는다', async () => {
    const job = await a.collection('jobs').create({ kind: 'run', project: P, test: T, requestedBy: A, status: 'queued', input: {} })
    expect((await a.collection('jobs').update(job.id, { run: aRun.id })).run).toBe(aRun.id)
  })

  it('테스트를 지워도 실행 기록은 남는다', async () => {
    await a.collection('tests').delete(T)
    const su = await server.superuser()
    expect((await su.collection('runs').getOne(aRun.id)).test).toBe('')
    expect((await b.collection('runs').getFullList()).map((r) => r.id)).toEqual([aRun.id])
  })
})

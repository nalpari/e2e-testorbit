// 멤버 넣기·빼기 훅(pb_hooks/members.pb.js) 테스트: 주인 A만 이메일로 넣고 뺄 수 있는지 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

describe('멤버 넣기·빼기', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let c: PocketBase
  let A: string
  let B: string
  let p: RecordModel

  const add = (pb: PocketBase, email: string) =>
    pb.send(`/api/testorbit/projects/${p.id}/members`, { method: 'POST', body: { email } })
  const remove = (pb: PocketBase, id: string) =>
    pb.send(`/api/testorbit/projects/${p.id}/members/${id}`, { method: 'DELETE' })

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    c = await signUp(server.url, 'c@test.local')
    A = a.authStore.record!.id
    B = b.authStore.record!.id
    p = await a.collection('projects').create({ name: 'P', url: 'https://example.com', owner: A, members: [A] })
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  // 아래 테스트는 위에서부터 차례로 돈다(B를 넣은 뒤에 빼 본다)
  it('로그인하지 않으면 못 넣는다', async () => {
    await expect(add(new PocketBase(server.url), 'b@test.local')).rejects.toMatchObject({ status: 401 })
  })

  it('멤버가 아니면 프로젝트가 없는 것처럼 보인다', async () => {
    await expect(add(c, 'c@test.local')).rejects.toMatchObject({ status: 404 })
  })

  it('없는 이메일은 먼저 가입하라고 안내한다', async () => {
    await expect(add(a, 'nobody@test.local')).rejects.toMatchObject({
      status: 404,
      response: { message: '가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.' },
    })
  })

  it('주인이 이메일로 넣으면 그 사람이 프로젝트를 본다', async () => {
    expect(await add(a, '  B@Test.local ')).toEqual({ id: B })
    expect((await b.collection('projects').getFullList()).map((x) => x.id)).toEqual([p.id])
  })

  it('이미 멤버면 그대로 둔다', async () => {
    await add(a, 'b@test.local')
    const su = await server.superuser()
    expect((await su.collection('projects').getOne(p.id)).members).toEqual([A, B])
  })

  it('멤버도 주인이 아니면 못 넣고 못 뺀다', async () => {
    await expect(add(b, 'c@test.local')).rejects.toMatchObject({ status: 403 })
    await expect(remove(b, A)).rejects.toMatchObject({ status: 403 })
  })

  it('주인은 자기를 못 뺀다', async () => {
    await expect(remove(a, A)).rejects.toMatchObject({ status: 400 })
  })

  it('주인이 빼면 그 사람은 더는 못 본다', async () => {
    await remove(a, B)
    expect(await b.collection('projects').getFullList()).toEqual([])
    expect((await b.collection('users').getFullList()).map((u) => u.id)).toEqual([B])
  })
})

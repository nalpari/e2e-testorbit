// projects·tests 권한 테스트: A가 만든 프로젝트에 B를 멤버로 넣고, C는 아무것도 못 보는지 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase, { type RecordModel } from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

const SITE = 'https://example.com'
const setupSteps = [{ id: 's1', type: 'goto', title: '열기', value: SITE }]

/** 내가 주인이고 멤버는 나 하나인 프로젝트 */
function mine(pb: PocketBase, name = 'P') {
  const me = pb.authStore.record!.id
  return pb.collection('projects').create({ name, url: SITE, owner: me, members: [me] })
}

/** by가 만들고 고친 것으로 적은 테스트 값 */
const testOf = (project: string, by: string) => ({ project, title: 't', url: SITE, steps: setupSteps, createdBy: by, updatedBy: by })

describe('projects·tests 규칙', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let c: PocketBase
  let A: string
  let B: string
  let C: string
  let p: RecordModel

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    c = await signUp(server.url, 'c@test.local')
    A = a.authStore.record!.id
    B = b.authStore.record!.id
    C = c.authStore.record!.id
    p = await mine(a)
    // 멤버 넣기 훅은 Task 2에서 만든다. 그때까지는 슈퍼유저로 B를 넣어 둔다
    const su = await server.superuser()
    await su.collection('projects').update(p.id, { 'members+': B })
  }, 30_000)

  afterAll(() => server?.stop())

  it('멤버가 아니면 프로젝트가 안 보인다', async () => {
    expect(await c.collection('projects').getFullList()).toEqual([])
    await expect(c.collection('projects').getOne(p.id)).rejects.toMatchObject({ status: 404 })
  })

  it('멤버는 프로젝트를 본다', async () => {
    expect((await b.collection('projects').getFullList()).map((x) => x.id)).toEqual([p.id])
  })

  it('주인을 남으로 적거나 멤버를 여럿으로 시작할 수 없다', async () => {
    await expect(a.collection('projects').create({ name: 'x', url: SITE, owner: B, members: [B] })).rejects.toMatchObject({ status: 400 })
    await expect(a.collection('projects').create({ name: 'x', url: SITE, owner: A, members: [A, B] })).rejects.toMatchObject({ status: 400 })
  })

  it('만든 때와 고친 때가 붙는다', () => {
    expect(p.created).toBeTruthy()
    expect(p.updated).toBeTruthy()
  })

  it('멤버는 이름을 바꾼다', async () => {
    expect((await b.collection('projects').update(p.id, { name: 'P2' })).name).toBe('P2')
  })

  it('주인도 멤버도 일반 수정으로 멤버·주인을 못 바꾼다', async () => {
    await expect(b.collection('projects').update(p.id, { members: [A, B, C] })).rejects.toMatchObject({ status: 404 })
    await expect(a.collection('projects').update(p.id, { members: [A] })).rejects.toMatchObject({ status: 404 })
    await expect(a.collection('projects').update(p.id, { owner: B })).rejects.toMatchObject({ status: 404 })
  })

  it('공통 시작 단계를 고치면 고친 사람이 나여야 한다', async () => {
    await expect(b.collection('projects').update(p.id, { setupSteps })).rejects.toMatchObject({ status: 404 })
    await expect(b.collection('projects').update(p.id, { setupSteps, setupUpdatedBy: A })).rejects.toMatchObject({ status: 404 })
    expect((await b.collection('projects').update(p.id, { setupSteps, setupUpdatedBy: B })).setupUpdatedBy).toBe(B)
  })

  it('멤버는 프로젝트를 못 지운다', async () => {
    await expect(b.collection('projects').delete(p.id)).rejects.toMatchObject({ status: 404 })
  })

  it('같은 프로젝트 멤버의 이메일만 보인다', async () => {
    expect((await b.collection('users').getFullList()).map((u) => u.email).sort()).toEqual(['a@test.local', 'b@test.local'])
    expect((await c.collection('users').getFullList()).map((u) => u.email)).toEqual(['c@test.local'])
    const expanded = await a.collection('projects').getOne(p.id, { expand: 'members' })
    expect(expanded.expand!.members.map((u: RecordModel) => u.email).sort()).toEqual(['a@test.local', 'b@test.local'])
  })

  it('멤버는 자기 이름으로 테스트를 만들고 고친다', async () => {
    const t = await b.collection('tests').create(testOf(p.id, B))
    await expect(b.collection('tests').update(t.id, { title: 'x', updatedBy: A })).rejects.toMatchObject({ status: 404 })
    await expect(b.collection('tests').update(t.id, { title: 'x' })).rejects.toMatchObject({ status: 404 })
    expect((await b.collection('tests').update(t.id, { title: 'x', updatedBy: B })).title).toBe('x')
  })

  it('남의 이름이나 멤버 아닌 사람은 테스트를 못 만든다', async () => {
    await expect(b.collection('tests').create(testOf(p.id, A))).rejects.toMatchObject({ status: 400 })
    await expect(c.collection('tests').create(testOf(p.id, C))).rejects.toMatchObject({ status: 400 })
  })

  it('멤버가 아니면 테스트를 못 보고 못 지운다', async () => {
    const t = await a.collection('tests').create(testOf(p.id, A))
    expect(await c.collection('tests').getFullList()).toEqual([])
    await expect(c.collection('tests').delete(t.id)).rejects.toMatchObject({ status: 404 })
  })

  it('주인이 프로젝트를 지우면 테스트도 지워진다', async () => {
    const q = await mine(a, 'Q')
    await a.collection('tests').create(testOf(q.id, A))
    await a.collection('projects').delete(q.id)
    // 슈퍼유저로 봐야 규칙에 가려진 것이 아니라 정말 지워졌는지 안다
    const su = await server.superuser()
    expect(await su.collection('tests').getFullList({ filter: `project = "${q.id}"` })).toEqual([])
  })
})

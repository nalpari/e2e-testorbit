// 화면이 쓰는 데이터 모듈(src/lib/projectsDb.ts)을 진짜 PocketBase(규칙·훅 포함)에 붙여 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import type PocketBase from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pbErrorMessage } from '../src/lib/pbErrors.ts'
import { createProjectsDb, type ProjectsDb } from '../src/lib/projectsDb.ts'
import type { Step } from '../shared/steps.ts'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

const OLD = 'http://localhost:5173'
const NEW = 'https://staging.example.com'
const goto = (value: string): Step => ({ id: 's1', type: 'goto', title: '열기', value })
const testInput = (title: string) => ({ title, url: OLD, steps: [goto(`${OLD}/login`)] })

describe('projectsDb', () => {
  let server: TestPb
  let a: PocketBase
  let b: PocketBase
  let dbA: ProjectsDb
  let dbB: ProjectsDb
  let pid: string
  let t1: string
  let t2: string

  beforeAll(async () => {
    server = await startTestPb()
    a = await signUp(server.url, 'a@test.local')
    b = await signUp(server.url, 'b@test.local')
    dbA = createProjectsDb(a)
    dbB = createProjectsDb(b)
  }, 30_000)

  afterAll(async () => {
    await server?.stop()
  })

  it('만들고 이메일로 넣으면 B의 목록에 보인다', async () => {
    pid = await dbA.createProject({ name: '  쇼핑몰 ', url: OLD, sourceRepo: 'https://github.com/nalpari/e2e-testorbit', sourceBranch: 'dev' })
    await dbA.addMember(pid, 'B@test.local')
    const [p] = await dbB.listProjects()
    expect(p).toMatchObject({ id: pid, name: '쇼핑몰', owner: a.authStore.record!.id, sourceRepo: { repo: 'nalpari/e2e-testorbit', branch: 'dev' } })
    expect(p.members.map((m) => m.email)).toEqual(['a@test.local', 'b@test.local'])
  })

  it('B가 만든 테스트가 만든 순서대로 보이고 고친 사람 이름이 붙는다', async () => {
    t1 = await dbB.saveTest(pid, testInput('첫째'))
    t2 = await dbB.saveTest(pid, testInput('둘째'))
    const p = await dbA.getProject(pid)
    expect(p.tests.map((t) => t.title)).toEqual(['첫째', '둘째'])
    expect(p.tests[0].updatedByName).toBe('b@test.local') // 가입할 때 이름을 안 적으면 이메일
  })

  it('순서를 바꿔도 테스트의 고친 때는 그대로다', async () => {
    const su = await server.superuser()
    const before = (await su.collection('tests').getOne(t1)).updated
    await dbA.reorderTests(await dbA.getProject(pid), [t2, t1])
    expect((await dbA.getProject(pid)).tests.map((t) => t.id)).toEqual([t2, t1])
    expect((await su.collection('tests').getOne(t1)).updated).toBe(before)
  })

  it('순서 목록이 맞지 않으면 거절한다', async () => {
    await expect(dbA.reorderTests(await dbA.getProject(pid), [t1])).rejects.toThrow('테스트 목록이 맞지 않습니다.')
  })

  it('주인이 주소를 바꾸면 B가 만든 테스트도 따라가고 고친 사람은 주인이 된다', async () => {
    const p = await dbA.getProject(pid)
    const r = await dbA.updateProject(p, { name: p.name, url: NEW, sourceRepo: '', sourceBranch: '', setupSteps: [goto(`${OLD}/login`)] })
    expect(r).toEqual({ retargeted: 2 })
    const after = await dbB.getProject(pid)
    expect(after.url).toBe(NEW)
    expect(after.sourceRepo).toBeUndefined()
    expect(after.setupSteps).toEqual([goto(`${NEW}/login`)])
    for (const t of after.tests) {
      expect(t.url).toBe(NEW)
      expect(t.steps[0].value).toBe(`${NEW}/login`)
      expect(t.updatedByName).toBe('a@test.local')
    }
    const su = await server.superuser()
    expect((await su.collection('projects').getOne(pid)).setupUpdatedBy).toBe(a.authStore.record!.id)
  })

  it('틀린 입력은 저장하기 전에 한국어로 거절한다', async () => {
    await expect(dbA.createProject({ name: ' ', url: NEW })).rejects.toThrow('프로젝트 이름을 적어 주세요.')
    await expect(dbA.saveTest(pid, { title: 'x', url: NEW, steps: [] })).rejects.toThrow('단계는 1~50개여야 합니다.')
    await expect(dbA.createProject({ name: 'x', url: NEW, sourceRepo: '그냥 글자' })).rejects.toThrow(/GitHub 저장소는/)
  })

  it('보던 중에 멤버에서 빠지면 저장할 때 멤버가 아니라고 알려 준다', async () => {
    const stale = await dbB.getProject(pid)
    await dbA.removeMember(pid, b.authStore.record!.id)
    const err = await dbB.saveTest(pid, testInput('고침'), t1).catch((e: unknown) => e)
    expect(pbErrorMessage(err)).toBe('이 프로젝트를 찾을 수 없거나 멤버가 아닙니다.')
    const err2 = await dbB.reorderTests(stale, [t1, t2]).catch((e: unknown) => e)
    expect(pbErrorMessage(err2)).toBe('이 프로젝트를 찾을 수 없거나 멤버가 아닙니다.')
  })

  it('예시 프로젝트는 테스트 2개로 만들어진다', async () => {
    const id = await dbB.createExampleProject()
    const p = await dbB.getProject(id)
    expect(p.name).toBe('예시: 위키백과')
    expect(p.tests).toHaveLength(2)
  })
})

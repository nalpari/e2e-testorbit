// 프로젝트·테스트를 PocketBase에서 읽고 쓴다. 화면은 이 모듈만 거쳐 예전과 같은 ProjectView 모양을 받는다.
// 누가 무엇을 볼 수 있는지는 PocketBase 규칙이 막는다(pocketbase/pb_migrations). 여기서는 저장 전에 입력을 검사하고,
// 만든 사람·고친 사람에 나 자신을 적는다(규칙이 그 값이 나인지 확인한다).
// pocketbase/ 의 통합 테스트(node)도 불러오므로 import 에 .ts 를 붙인다.
import type PocketBase from 'pocketbase'
import type { RecordModel } from 'pocketbase'
import { exampleProject } from '../../shared/example.ts'
import { reorderedTests, retargetTests, type ProjectView, type TestCase, type TestSummary } from '../../shared/project.ts'
import type { RunRecord } from '../../shared/run.ts'
import { isHttpUrl, type Step } from '../../shared/steps.ts'
import { cleanRepoInput, cleanSetup, cleanTest } from '../../shared/validate.ts'

/** 프로젝트 멤버(같은 프로젝트 사람끼리는 이름과 이메일이 보인다) */
export interface Member {
  id: string
  name: string
  email: string
}

/** 화면용 테스트. 마지막으로 고친 사람의 이름이 붙는다(그 사람이 지금도 멤버일 때만) */
export interface PbTest extends TestSummary {
  /** 마지막으로 고친 사람(회원 id) */
  updatedBy: string
  updatedByName?: string
}

/** 화면용 프로젝트. 전체 실행 기록(batch)은 PocketBase에 없어서 아직 비어 있다(실행은 3단계) */
export interface PbProjectView extends Omit<ProjectView, 'tests'> {
  owner: string
  members: Member[]
  tests: PbTest[]
  /** 공통 시작 단계를 마지막으로 고친 사람(회원 id)과 때(ISO) */
  setupUpdatedBy?: string
  setupUpdatedAt?: string
}

// 같은 요청이 겹쳐도 SDK가 앞 요청을 취소하지 않게 한다(React 개발 모드는 화면을 두 번 그려 같은 요청을 두 번 보낸다)
const NO_CANCEL = { requestKey: null }

/**
 * 테스트 순서: order(테스트 id 배열)에 있는 순서대로 놓고, 지운 테스트의 id는 건너뛴다.
 * order에 없는 테스트(순서 저장이 실패했거나 다른 사람이 방금 만든 것)는 만든 순서대로 뒤에 붙인다.
 */
export function orderTests<T extends { id: string; createdAt: string }>(tests: T[], order: unknown): T[] {
  const byCreated = [...tests].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!Array.isArray(order)) return byCreated
  const left = new Map(tests.map((t) => [t.id, t]))
  const out: T[] = []
  for (const id of order) {
    const t = left.get(String(id))
    if (!t) continue
    out.push(t)
    left.delete(t.id)
  }
  return [...out, ...byCreated.filter((t) => left.has(t.id))]
}

/** 로컬 서버의 실행 기록(최근 것부터)에서 테스트마다 마지막 실행을 붙인다 */
export function withLastRuns<P extends { tests: TestSummary[] }>(p: P, runs: Pick<RunRecord, 'id' | 'testId' | 'status' | 'startedAt' | 'durationSec'>[]): P {
  const tests = p.tests.map((t) => {
    const last = runs.find((r) => r.testId === t.id)
    return last ? { ...t, lastRun: { id: last.id, status: last.status, startedAt: last.startedAt, durationSec: last.durationSec } } : t
  })
  return { ...p, tests }
}

/** PocketBase 날짜("2026-12-21 04:00:00.123Z")를 ISO 모양으로. new Date()가 어느 브라우저에서나 읽는다 */
const iso = (d: string) => (d ? d.replace(' ', 'T') : d)

const nameOf = (u: RecordModel | undefined) => (u ? u.name || u.email || undefined : undefined)

function toTest(r: RecordModel): PbTest {
  return { id: r.id, title: r.title, url: r.url, steps: r.steps ?? [], createdAt: iso(r.created), updatedAt: iso(r.updated), updatedBy: r.updatedBy, updatedByName: nameOf(r.expand?.updatedBy) }
}

function toView(r: RecordModel, tests: RecordModel[]): PbProjectView {
  const members: RecordModel[] = r.expand?.members ?? []
  return {
    id: r.id,
    name: r.name,
    url: r.url,
    owner: r.owner,
    members: members.map((u) => ({ id: u.id, name: u.name ?? '', email: u.email ?? '' })),
    sourceRepo: r.sourceRepo ? (r.sourceBranch ? { repo: r.sourceRepo, branch: r.sourceBranch } : { repo: r.sourceRepo }) : undefined,
    setupSteps: Array.isArray(r.setupSteps) && r.setupSteps.length ? r.setupSteps : undefined,
    createdAt: iso(r.created),
    setupUpdatedBy: r.setupUpdatedBy || undefined,
    setupUpdatedAt: r.setupUpdatedAt ? iso(r.setupUpdatedAt) : undefined,
    tests: orderTests(tests.map(toTest), r.testOrder),
  }
}

/** 검사 결과가 오류면 그 문구로 예외를 던진다(화면은 pbErrorMessage로 그대로 보여 준다) */
function ok<T extends object>(r: T | { error: string }): T {
  if ('error' in r) throw new Error(r.error)
  return r
}

function checkProject(name: string, url: string) {
  if (!name.trim()) throw new Error('프로젝트 이름을 적어 주세요.')
  if (!isHttpUrl(url)) throw new Error('http:// 또는 https:// 주소를 입력하세요.')
}

/** GitHub 저장소 칸 → 저장할 값. 비우면 둘 다 빈 글자 */
function sourceFields(repo = '', branch = '') {
  const r = cleanRepoInput(repo, branch)
  if (r && 'error' in r) throw new Error(r.error)
  return { sourceRepo: r?.repo ?? '', sourceBranch: r?.branch ?? '' }
}

export function createProjectsDb(pb: PocketBase) {
  const me = () => {
    const id = pb.authStore.record?.id
    if (!id) throw new Error('로그인이 필요합니다.')
    return id
  }
  const projects = () => pb.collection('projects')
  const tests = () => pb.collection('tests')
  const testsOf = (pid: string, expand = '') => tests().getFullList({ filter: pb.filter('project = {:pid}', { pid }), expand, ...NO_CANCEL })

  /** 테스트를 만들거나(testId 없음) 고친다. 새로 만들면 순서 목록 끝에 붙인다 */
  async function saveTest(pid: string, input: { title: string; url: string; steps: Step[] }, testId?: string): Promise<string> {
    const t = ok(cleanTest(input))
    if (testId) {
      await tests().update(testId, { ...t, updatedBy: me() })
      return testId
    }
    const r = await tests().create({ project: pid, ...t, createdBy: me(), updatedBy: me() })
    // 순서 저장이 실패해도 테스트는 저장됐다. orderTests가 만든 순서대로 뒤에 보여 주므로 오류로 알리지 않는다
    // (알리면 다시 저장해서 같은 테스트가 둘 생길 수 있다)
    try {
      const { testOrder } = await projects().getOne(pid, { fields: 'testOrder', ...NO_CANCEL })
      await projects().update(pid, { testOrder: [...(Array.isArray(testOrder) ? testOrder : []), r.id] })
    } catch {
      // 위 설명대로 넘어간다
    }
    return r.id
  }

  async function createProject(input: { name: string; url: string; sourceRepo?: string; sourceBranch?: string }): Promise<string> {
    checkProject(input.name, input.url)
    const r = await projects().create({
      name: input.name.trim(),
      url: input.url,
      owner: me(),
      members: [me()],
      ...sourceFields(input.sourceRepo, input.sourceBranch),
      setupSteps: [],
      testOrder: [],
    })
    return r.id
  }

  return {
    /** 내가 멤버인 프로젝트들(만든 순서). 테스트 수를 보여 주려고 테스트도 함께 읽는다 */
    async listProjects(): Promise<PbProjectView[]> {
      const [rows, all] = await Promise.all([projects().getFullList({ sort: 'created', expand: 'members', ...NO_CANCEL }), tests().getFullList(NO_CANCEL)])
      return rows.map((r) => toView(r, all.filter((t) => t.project === r.id)))
    },

    async getProject(id: string): Promise<PbProjectView> {
      const [r, ts] = await Promise.all([projects().getOne(id, { expand: 'members', ...NO_CANCEL }), testsOf(id, 'updatedBy')])
      return toView(r, ts)
    },

    createProject,

    /**
     * 프로젝트 설정 저장. 주소가 바뀌면 테스트 시작 주소와 goto 단계, 공통 시작 단계가 따라가고
     * 바뀐 테스트는 고친 사람이 내가 된다. 공통 시작 단계가 바뀐 때만 그 단계의 고친 사람·때를 적는다.
     */
    async updateProject(p: PbProjectView, patch: { name: string; url: string; sourceRepo: string; sourceBranch: string; setupSteps: Step[] }): Promise<{ retargeted: number }> {
      checkProject(patch.name, patch.url)
      const source = sourceFields(patch.sourceRepo, patch.sourceBranch)
      // 공통 시작 단계는 바뀌기 전 주소로 검사한다(저장하면서 새 주소로 따라간다. 예전 서버와 같음)
      const setup = ok(cleanSetup(patch.setupSteps, p.url)).steps
      const retargeted: TestCase[] = []
      if (patch.url !== p.url) {
        retargetTests([{ url: '', steps: setup } as unknown as TestCase], p.url, patch.url)
        // 화면을 연 뒤 다른 멤버가 만든 테스트도 따라가게 지금 목록을 다시 읽는다
        for (const t of (await testsOf(p.id)).map(toTest)) if (retargetTests([t], p.url, patch.url)) retargeted.push(t)
      }
      const setupChanged = JSON.stringify(setup) !== JSON.stringify(p.setupSteps ?? [])
      await projects().update(p.id, {
        name: patch.name.trim(),
        url: patch.url,
        ...source,
        ...(setupChanged ? { setupSteps: setup, setupUpdatedBy: me(), setupUpdatedAt: new Date().toISOString() } : {}),
      })
      for (const t of retargeted) await tests().update(t.id, { url: t.url, steps: t.steps, updatedBy: me() })
      return { retargeted: retargeted.length }
    },

    /** 주인만 지울 수 있다(규칙). 테스트도 함께 지워진다 */
    async deleteProject(id: string): Promise<void> {
      await projects().delete(id)
    },

    /** 주인만(훅). 가입한 이메일이어야 한다 */
    async addMember(pid: string, email: string): Promise<void> {
      await pb.send(`/api/testorbit/projects/${encodeURIComponent(pid)}/members`, { method: 'POST', body: { email }, ...NO_CANCEL })
    },

    /** 주인만(훅). 주인 자신은 뺄 수 없다 */
    async removeMember(pid: string, userId: string): Promise<void> {
      await pb.send(`/api/testorbit/projects/${encodeURIComponent(pid)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE', ...NO_CANCEL })
    },

    saveTest,

    async deleteTest(id: string): Promise<void> {
      await tests().delete(id)
    },

    /** 순서는 프로젝트의 testOrder 하나만 고친다(테스트를 저장하지 않으므로 테스트의 고친 때가 바뀌지 않는다) */
    async reorderTests(p: PbProjectView, ids: string[]): Promise<void> {
      if (!reorderedTests(p.tests, ids)) throw new Error('테스트 목록이 맞지 않습니다.')
      await projects().update(p.id, { testOrder: ids })
    },

    /** 처음 쓰는 사람용 예시 프로젝트(테스트 2개) */
    async createExampleProject(): Promise<string> {
      const ex = exampleProject()
      const id = await createProject({ name: ex.name, url: ex.url })
      for (const t of ex.tests) await saveTest(id, t)
      return id
    },
  }
}

export type ProjectsDb = ReturnType<typeof createProjectsDb>

# 실패 원인 설명 + 테스트 순서 바꾸기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 실패한 실행의 결과 화면에서 버튼 한 번으로 원인·고칠 곳(파일:줄)·고치는 법을 받고, 프로젝트 테스트 순서를 위/아래로 바꾸고, 프로젝트 주소를 바꾸면 테스트 주소가 따라가게 한다.

**Architecture:** 순수 계산(순서 바꾸기 검증, 주소 바꾸기, 분석 프롬프트·결과 정리)은 `shared/`와 `server/analyze.ts`의 순수 함수로 두고 vitest로 검사한다. 분석은 `server/generate.ts`의 `askClaude`를 도구·cwd·제한 시간을 받게 넓혀 `--restricted` 읽기 전용으로 소스 폴더에서 돌린다. 화면은 기존 부품(`Panel`, `btn`, `field`, `api`)만 쓴다.

**Tech Stack:** TypeScript, React 19, react-router(해시), node:http 서버(`node server/index.ts`), vitest, Claude Code CLI 2.1.347(`claude -p --restricted --tools Read,Grep,Glob --json-schema`).

**Spec:** `docs/superpowers/specs/2026-12-15-failure-analysis-and-reorder-design.md`

## Global Constraints

- 한국어 UI·문구. 코드 식별자는 영어.
- 커밋 단계 없음: 사용자가 요청할 때만 커밋한다.
- 소스를 쓰지 않는다. 분석 CLI 도구는 `Read,Grep,Glob`뿐, `--restricted`.
- 분석 시간 제한 300초. 단계 생성은 기존대로 180초.
- 새 의존성 없음. 저장은 `data/` JSON 파일.
- 각 Task 끝에 `pnpm run typecheck && pnpm run lint && pnpm test` 통과.

## Review Focus

1. 소스 폴더를 백슬래시·끝 슬래시로 적어도 VS Code 링크가 `vscode://file/C:/…/src/a.tsx:84` 꼴이어야 한다 → Task 6 `vscodeHref` 테스트.
2. 프로젝트 주소에 끝 슬래시가 있거나 없거나 테스트 주소 앞부분이 바뀌어야 하고, 다른 호스트의 goto는 건드리지 않아야 한다 → Task 1 `retargetTests` 테스트.
3. 옛 실행 기록(실패 스냅숏 파일 없음)도 분석이 돌아야 한다 → Task 4 `buildAnalysisPrompt` 테스트("(없음)").
4. Claude가 `kind`를 빼거나 엉뚱한 값을 주거나 `line`을 문자열로 줘도 화면이 깨지면 안 된다 → Task 4 `normalizeAnalysis` 테스트.
5. 순서 바꾸기 body에 id가 빠지거나 중복되면 저장하면 안 된다 → Task 1 `reorderedTests` 테스트.

---

### Task 1: 공용 타입과 순수 함수

**Files:**
- Modify: `shared/project.ts`, `shared/run.ts`, `src/types.ts`, `src/mocks/data.ts`, `src/pages/Landing.tsx`
- Test: `shared/project.test.ts` (새 파일)

**Interfaces:**
- Produces:
  - `Project.sourceDir?: string`
  - `RunFailure.snapshot?: string` (실행 폴더 안 파일 이름)
  - `interface RunAnalysis { kind: 'app' | 'test' | 'unknown'; cause: string; fix: string; locations: { file: string; line?: number; note: string }[]; readFiles: string[]; createdAt: string }` (`shared/run.ts`에서 export), `RunRecord.analysis?: RunAnalysis`
  - `reorderedTests(tests: TestCase[], ids: string[]): TestCase[] | null` — ids가 tests의 id 순열이 아니면 null
  - `retargetTests(tests: TestCase[], from: string, to: string): number` — 각 테스트의 `url`과 `goto` 단계 `value` 중 `from`(끝 슬래시 무시)으로 시작하는 것을 `to`로 바꾸고, 바뀐 테스트 수를 돌려준다. tests를 직접 고친다.
  - `src/types.ts`: `RunDetail.failure?: RunFailure`, `RunDetail.analysis?: RunAnalysis`, `export type { RunAnalysis }`

- [x] **Step 1: 실패하는 테스트 쓰기** — `shared/project.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { reorderedTests, retargetTests, type TestCase } from './project.ts'

const t = (id: string, url = 'http://localhost:5173', goto?: string): TestCase => ({
  id, title: id, url, steps: [{ id: 's1', type: 'goto', title: '열기', value: goto ?? url }], createdAt: '', updatedAt: '',
})

describe('reorderedTests', () => {
  it('순열이면 새 순서로 돌려준다', () => {
    expect(reorderedTests([t('a'), t('b'), t('c')], ['c', 'a', 'b'])!.map((x) => x.id)).toEqual(['c', 'a', 'b'])
  })
  it('빠지거나 중복되거나 모르는 id면 null', () => {
    const ts = [t('a'), t('b')]
    expect(reorderedTests(ts, ['a'])).toBeNull()
    expect(reorderedTests(ts, ['a', 'a'])).toBeNull()
    expect(reorderedTests(ts, ['a', 'x'])).toBeNull()
  })
})

describe('retargetTests', () => {
  it('시작 주소와 goto 주소의 앞부분을 바꾸고 뒤 경로는 남긴다', () => {
    const ts = [t('a', 'http://localhost:5173', 'http://localhost:5173/cart'), t('b', 'http://localhost:5173/')]
    expect(retargetTests(ts, 'http://localhost:5173/', 'https://uat.example.com')).toBe(2)
    expect(ts[0].url).toBe('https://uat.example.com')
    expect(ts[0].steps[0].value).toBe('https://uat.example.com/cart')
    expect(ts[1].url).toBe('https://uat.example.com/')
  })
  it('다른 호스트는 건드리지 않고 0을 돌려준다', () => {
    const ts = [t('a', 'http://other:3000', '/cart')]
    expect(retargetTests(ts, 'http://localhost:5173', 'https://uat.example.com')).toBe(0)
    expect(ts[0].url).toBe('http://other:3000')
    expect(ts[0].steps[0].value).toBe('/cart')
  })
})
```

- [x] **Step 2: 실패 확인** — `pnpm test -- shared/project.test.ts` → "reorderedTests is not a function" 류로 FAIL
- [x] **Step 3: 구현** — `shared/project.ts`에 `sourceDir?`와 두 함수. `retargetTests`는 `from.replace(/\/$/, '')`를 접두사로 쓰고, `value.startsWith(prefix)`이며 그다음 글자가 없거나 `/`·`?`·`#`일 때만 바꾼다. `shared/run.ts`에 `RunAnalysis`·`snapshot?`·`analysis?`. `src/types.ts` 갱신. `src/mocks/data.ts`의 `failure.analysis`를 `demoRun.analysis`로 옮기고 새 모양(`kind: 'app'`, `locations: [{ file: 'src/components/Header.tsx', line: 42, note: '장바구니 수량 배지' }]`, `readFiles`, `createdAt`)으로. `src/pages/Landing.tsx`의 `failure.analysis!.cause` → `demoRun.analysis!.cause`.
- [x] **Step 4: 통과 확인** — `pnpm test` 전체 PASS, `pnpm run typecheck` 0.

### Task 2: 서버 — 순서 바꾸기, 소스 폴더, 주소 따라가기

**Files:**
- Modify: `server/projects.ts`, `server/index.ts`

**Interfaces:**
- Consumes: Task 1의 `reorderedTests`, `retargetTests`
- Produces:
  - `createProject(input: { name: string; url: string; sourceDir?: string })`
  - `updateProject(p: Project, patch: { name?: string; url?: string; sourceDir?: string | null }): Promise<number>` — url이 바뀌면 `retargetTests`를 돌리고 바뀐 테스트 수를 돌려준다. `sourceDir: null`이면 지운다.
  - `reorderTests(p: Project, ids: string[]): Promise<boolean>` — 순열이 아니면 false, 저장 안 함
  - 라우트: `POST /api/projects` body에 `sourceDir?`; `POST /api/projects/:id` → `{ project, retargeted }`; `POST /api/projects/:id/order` body `{ testIds: string[] }` → 200 `{ project }`, 순열 아니면 400, 그 프로젝트 전체 실행 중이면 409 `'전체 실행이 끝난 뒤 바꿀 수 있습니다.'`
  - `index.ts`에 `async function sourceDirError(dir: string): Promise<string | null>` — 절대 경로가 아니거나 `stat`이 폴더가 아니면 `'폴더를 찾을 수 없습니다.'`

- [x] **Step 1: 구현** — 위 시그니처대로. `sourceDir`가 빈 문자열이면 `null`로 다룬다.
- [x] **Step 2: 손으로 확인** — 서버 재시작 후 curl:
  - `POST /api/projects/p-ca14345f/order` `{"testIds":[…역순…]}` → 200, 다시 원래 순서로 되돌림
  - `POST /api/projects/p-ca14345f` `{"sourceDir":"C:/없는/폴더"}` → 400
  - `POST /api/projects/p-ca14345f` `{"sourceDir":"C:/Users/3TOP_NO_280/Desktop/claude/eland-mall/frontend"}` → 200
- [x] **Step 3:** `pnpm run typecheck && pnpm run lint` 0.

### Task 3: 실행기 — 실패 시점 스냅숏

**Files:**
- Modify: `server/runner.ts`, `server/index.ts`, `server/runs.ts`

**Interfaces:**
- Produces: 실패한 실행 폴더에 `failure-snapshot.txt`; `failure.snapshot = 'failure-snapshot.txt'`; `GET /api/runs/:id/failure-snapshot.txt`(text/plain); `listRuns()` 요약에서 `analysis` 제외.

- [x] **Step 1: 구현** — `RunnerPage`에 `snapshot(): Promise<string>` 추가. 실패 분기에서 `page.snapshot().catch(() => null)` → 있으면 파일로 쓰고 `failure`에 `snapshot` 넣기. `index.ts`의 `types`에 `'.txt': 'text/plain; charset=utf-8'`, 실행 파일 서빙 분기에 `parts[3] === 'failure-snapshot.txt'`. `runs.ts` 150행 구조 분해에 `analysis: _a` 추가.
- [x] **Step 2: 확인** — 실패하는 테스트(2번) 한 번 실행 → `data/runs/<id>/failure-snapshot.txt` 생김, `curl /api/runs/<id>/failure-snapshot.txt` 200.

### Task 4: 서버 — 분석

**Files:**
- Create: `server/analyze.ts`
- Modify: `server/generate.ts`, `server/index.ts`
- Test: `server/analyze.test.ts` (새 파일)

**Interfaces:**
- Consumes: Task 1 `RunAnalysis`, Task 3 `failure.snapshot`
- Produces:
  - `generate.ts`: `export function askClaude(text: string, opts: { schema: object; tools: string[]; cwd: string; timeoutMs: number; restricted?: boolean }): Promise<unknown>` — `restricted`면 `--restricted` 추가, `tools`는 `--tools` 뒤에 쉼표로. `generateSteps`는 `{ schema, tools: [], cwd: tmpdir(), timeoutMs: 180000 }`로 호출.
  - `analyze.ts`:
    - `export const analysisSchema` — `RunAnalysis`에서 `createdAt`을 뺀 JSON 스키마(`kind` enum, `locations[].line` number)
    - `export function buildAnalysisPrompt(input: { run: RunRecord; snapshot: string | null; claudeMd: string | null }): string`
    - `export function normalizeAnalysis(raw: unknown, createdAt: string): RunAnalysis` — kind가 enum 밖이면 `'unknown'`, 문자열 아닌 cause/fix는 `''`, locations는 file 있는 것만, line은 정수일 때만, readFiles는 문자열만
    - `export function analyzeRun(run: RunRecord, project: Project): Promise<RunAnalysis>` — 같은 run.id가 돌고 있으면 그 Promise를 돌려준다. 끝나면 `run.analysis`에 넣고 `saveRun`.
  - 라우트 `POST /api/runs/:id/analyze`: 기록 없음 404, `status !== 'failed'` 400, 프로젝트 없음·`sourceDir` 없음 400 `{ error: '프로젝트에 소스 폴더를 적으면 원인을 찾아 줍니다.', needSourceDir: true }`, 성공 200 `{ analysis }`, 실패 500 `{ error }`.

- [x] **Step 1: 실패하는 테스트** — `server/analyze.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import type { RunRecord } from '../shared/run.ts'
import { buildAnalysisPrompt, normalizeAnalysis } from './analyze.ts'

const run = {
  id: 'r1', title: '장바구니', url: 'http://localhost:5173', status: 'failed', startedAt: '', durationSec: 3, stepCount: 2, frames: [],
  steps: [
    { id: 's1', type: 'goto', title: '열기', value: 'http://localhost:5173', action: 'goto', result: 'passed' },
    { id: 's2', type: 'click', title: '담기 누르기', target: 'text=장바구니 담기', action: 'click text=장바구니 담기', result: 'failed' },
  ],
  logs: [{ atSec: 1, level: 'error', text: '실패: 버튼을 찾지 못했습니다' }],
  failure: { stepId: 's2', message: '버튼을 찾지 못했습니다', expected: 'text=장바구니 담기', actual: '없음' },
} as unknown as RunRecord

describe('buildAnalysisPrompt', () => {
  it('실패 단계·오류·기대값·스냅숏·CLAUDE.md가 들어간다', () => {
    const p = buildAnalysisPrompt({ run, snapshot: 'button "담기"', claudeMd: '# 프로젝트 규칙' })
    expect(p).toContain('담기 누르기')
    expect(p).toContain('버튼을 찾지 못했습니다')
    expect(p).toContain('text=장바구니 담기')
    expect(p).toContain('button "담기"')
    expect(p).toContain('# 프로젝트 규칙')
  })
  it('스냅숏이 없으면 (없음)으로 적는다', () => {
    expect(buildAnalysisPrompt({ run, snapshot: null, claudeMd: null })).toContain('(없음)')
  })
})

describe('normalizeAnalysis', () => {
  it('엉뚱한 값은 안전한 기본값으로', () => {
    const a = normalizeAnalysis({ kind: 'weird', cause: 1, locations: [{ file: 'a.ts', line: '12', note: 'x' }, { note: 'no file' }], readFiles: ['a.ts', 3] }, 'T')
    expect(a).toEqual({ kind: 'unknown', cause: '', fix: '', locations: [{ file: 'a.ts', note: 'x' }], readFiles: ['a.ts'], createdAt: 'T' })
  })
  it('정상 값은 그대로', () => {
    const a = normalizeAnalysis({ kind: 'test', cause: 'c', fix: 'f', locations: [{ file: 'a.ts', line: 3, note: 'n' }], readFiles: [] }, 'T')
    expect(a.kind).toBe('test')
    expect(a.locations[0].line).toBe(3)
  })
})
```

- [x] **Step 2: 실패 확인** — `pnpm test -- server/analyze.test.ts` FAIL(모듈 없음)
- [x] **Step 3: 구현** — 프롬프트는 한국어. 넣는 것: 테스트 제목, 시작 주소, 단계 목록(실패 단계에 `← 실패` 표시), 실패 message/expected/actual, 로그(error·action, 마지막 30줄), 실패 시점 스냅숏(앞 15,000자, 없으면 `(없음)`), 대상 프로젝트 CLAUDE.md(앞 8,000자, 없으면 생략). 지시: "소스 폴더를 Read/Grep/Glob으로 읽어 원인을 찾아라. kind는 app(앱이 깨짐)/test(테스트가 옛 것)/unknown. 파일은 소스 폴더 기준 상대 경로. 읽은 파일을 readFiles에 적어라. JSON만." `analyzeRun`은 `readFile(join(RUNS_DIR, run.id, run.failure.snapshot))`과 `readFile(join(project.sourceDir, 'CLAUDE.md'))`를 각각 `.catch(() => null)`로 읽고, `askClaude(prompt, { schema: analysisSchema, tools: ['Read', 'Grep', 'Glob'], cwd: project.sourceDir, timeoutMs: 300000, restricted: true })`.
- [x] **Step 4: 통과 확인** — `pnpm test` PASS, typecheck 0.
- [x] **Step 5: 실제로 한 번 돌리기** — Task 2에서 소스 폴더를 적은 프로젝트의 실패 실행에 `curl -X POST -H 'content-type: application/json' -H 'origin: http://localhost:4317' http://localhost:4317/api/runs/<id>/analyze -d '{}'` → 200에 `analysis.kind`·`locations`가 들어 있는지. 권한 프롬프트로 멈추지 않는지(300초 안에 끝나는지) 확인.

### Task 5: 화면 — 프로젝트 설정·소스 폴더·순서 바꾸기

**Files:**
- Create: `src/components/ProjectSettingsForm.tsx`
- Modify: `src/pages/Project.tsx`, `src/pages/Projects.tsx`

**Interfaces:**
- Consumes: Task 2 라우트
- Produces: `export function ProjectSettingsForm({ project, onSaved, onCancel }: { project: ProjectView; onSaved: () => void; onCancel: () => void })`

- [x] **Step 1: ProjectSettingsForm** — 칸 3개(이름, 주소, 소스 폴더: `placeholder="예: C:\work\my-site (선택)"`, `font-mono`). 제출 시 주소가 바뀌었고 `project.tests.length > 0`이면 `confirm(`테스트 ${n}개의 주소도 함께 바뀝니다. 계속할까요?`)`. `api(`/projects/${project.id}`, { name, url, sourceDir })` 뒤 `onSaved()`. 오류는 `role="alert"` 한 줄. 기존 새 프로젝트 폼(`Projects.tsx`)과 같은 `field`·`btn` 스타일.
- [x] **Step 2: Project.tsx** — 머리글 버튼 줄(전체 실행 중이 아닐 때)에 `프로젝트 설정`(`btn.secondary`) 추가 → 누르면 목록 패널 위에 `<Panel className="p-6"><ProjectSettingsForm …/></Panel>`. 저장되면 닫고 `setView(await api(…))`. 목록 각 줄: `<li className="flex items-center gap-1">` 안에 기존 `Link`(`flex-1`)와 그 옆 `<span className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">`(li에 `group`)에 버튼 둘: `aria-label={`${i + 1}번 위로`}` / `아래로`, `disabled={batchRunning || i === 0}` / `i === last`, `title={batchRunning ? '전체 실행이 끝난 뒤 바꿀 수 있습니다' : undefined}`. 클릭: ids 배열에서 자리 바꿔 `api(`/projects/${pid}/order`, { testIds })` → `setView(await api(…))`, 오류는 `setNotice`.
- [x] **Step 3: Projects.tsx** — 새 프로젝트 폼에 `소스 폴더` 칸(선택). grid를 `md:grid-cols-[1fr_1fr_1fr_auto]`로.
- [x] **Step 4:** typecheck·lint 0. 브라우저: 설정 열기 → 소스 폴더 저장 → 주소 바꾸기 확인창 → 취소. 순서 ↓ 누르면 번호 바뀜, 새로고침 후 유지.

### Task 6: 화면 — 결과 화면 원인 찾기

**Files:**
- Create: `src/lib/editorLink.ts`, `src/components/FailureAnalysis.tsx`
- Modify: `src/pages/Result.tsx`
- Test: `src/lib/editorLink.test.ts` (새 파일)

**Interfaces:**
- Consumes: Task 1 `RunAnalysis`, Task 4 라우트
- Produces:
  - `export function vscodeHref(sourceDir: string, file: string, line?: number): string`
  - `export function FailureAnalysis({ run, sourceDir, onAnalyzed }: { run: RunDetail; sourceDir?: string; onAnalyzed: (a: RunAnalysis) => void })`

- [x] **Step 1: 실패하는 테스트** — `src/lib/editorLink.test.ts`

```ts
import { expect, it } from 'vitest'
import { vscodeHref } from './editorLink'

it('백슬래시·끝 슬래시를 정리하고 줄 번호를 붙인다', () => {
  expect(vscodeHref('C:\\work\\site\\', 'src/a.tsx', 84)).toBe('vscode://file/C:/work/site/src/a.tsx:84')
})
it('줄 번호가 없으면 파일까지만', () => {
  expect(vscodeHref('/home/u/site', 'src/a.tsx')).toBe('vscode://file//home/u/site/src/a.tsx')
})
```

- [x] **Step 2: 실패 확인 → 구현 → 통과** — `vscodeHref`: 백슬래시를 `/`로, 끝 `/` 제거, `file`의 앞 `/` 제거, `line`이 있으면 `:${line}`.
- [x] **Step 3: FailureAnalysis** — 상태 `idle | loading | error(string)`. `sourceDir`가 없으면 `<p>소스 폴더를 적으면 원인과 고칠 곳을 찾아 줍니다. <Link to={`/app/projects/${run.projectId}`}>프로젝트 설정</Link></p>`. 있으면 `run.analysis`가 없을 때 `원인 찾기`(`btn.secondary`) 버튼, 누르면 `api(`/runs/${run.id}/analyze`, {})` → `onAnalyzed(res.analysis)`; 기다리는 동안 `<Spinner /> 원인을 찾는 중… (1~2분)`; 오류는 `role="alert"` 한 줄 + 버튼 다시 활성. `run.analysis`가 있으면 블록: 제목 `AI 분석` + `createdAt`(dateFmt), `종류`(`app: '앱이 깨짐'`, `test: '테스트가 옛날 것'`, `unknown: '판단 못 함'`), `추정 원인`, `고칠 곳`(각 줄 `<code>{file}{line ? ':' + line : ''}</code> {note} <a href={vscodeHref(…)}>VS Code에서 열기</a>`), `고치는 방법`, `읽은 파일`(쉼표), 꼬리 `AI 분석은 추정입니다. 녹화와 스크린샷으로 확인한 뒤 고치세요.` + `다시 분석` 버튼(같은 호출, 덮어씀).
- [x] **Step 4: Result.tsx** — `ResultBody`에서 `run.projectId`가 있으면 `api<ProjectView>(`/projects/${run.projectId}`)`로 `sourceDir`를 받는다(실패해도 무시). 실패 상세 패널의 옛 `run.failure.analysis` 블록을 `<FailureAnalysis run={run} sourceDir={sourceDir} onAnalyzed={(a) => setRun({ ...run, analysis: a })} />`로 바꾼다(`setRun`은 `Result`에서 prop으로 내려 준다). 실행 중인 다른 테스트가 있어도 버튼은 막지 않는다.
- [x] **Step 5:** typecheck·lint·test 통과. 브라우저: 실패 결과 → 원인 찾기 → 결과 블록 → 새로고침 후 남음. VS Code 링크는 href 형식만 확인(`vscode://file/C:/…/ProductPurchasePanel.tsx:180`), 실제로 누르지는 않음.

### Task 7: 문서와 마무리

**Files:**
- Modify: `README.md`, `PRODUCT.md`, `docs/handoff-2026-12-15.md`

- [x] **Step 1:** README 화면 표에 프로젝트 설정(소스 폴더·주소 따라가기)·순서 바꾸기·원인 찾기 한 줄씩, API 목록에 라우트 3개. PRODUCT.md "Product Purpose"에 원인 찾기 한 문장.
- [x] **Step 2:** `pnpm run build` 0. 브라우저로 프로젝트·결과 화면 최종 스크린샷.
- [x] **Step 3:** Notion 업무일지·인수인계 문서 기록. 커밋은 사용자가 요청하면.

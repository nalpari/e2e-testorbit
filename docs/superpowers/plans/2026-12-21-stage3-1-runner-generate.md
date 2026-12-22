# 3-1단계: 실행 프로그램 뼈대와 AI 단계 만들기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 내 PC에서 `pnpm runner`로 실행 프로그램을 켜면 PocketBase에 로그인해 상태를 알리고, 웹 화면의 "테스트 단계 만들기"가 로컬 서버(:4317) 대신 PocketBase 일감(jobs)을 거쳐 그 실행 프로그램에서 돈다.

**Architecture:** 웹 화면이 `jobs`에 `generate` 일감을 만들고 그 레코드를 실시간 구독한다. 실행 프로그램(`runner/`)은 내 일감을 실시간 구독해 하나씩 처리하고(Ego 스냅숏 + `claude -p`, 지금 `server/generate.ts` 그대로), 결과를 `output`에 넣는다. 실행 프로그램은 20초마다 `runners` 레코드에 살아 있음과 도구 상태를 적고, 웹 화면은 그것으로 버튼을 열거나 안내를 보인다. 실행·전체 실행·원인 찾기는 3-2~3-4에서 옮기며, 그때까지 로컬 서버는 그대로 둔다.

**Tech Stack:** PocketBase 0.43.1(JS 마이그레이션), `pocketbase` JS SDK 0.29.0(브라우저와 Node), `eventsource` 5.1.7(Node 실시간 구독), Node 26(`.ts` 바로 실행), Next.js 16.5.3, React 19.3, vitest 5, oxlint, pnpm

**Spec:** `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md` (§7 jobs·runners, §8 실행 프로그램, §9 테스트 편집·설정, §11, §12의 3단계)

**나누기 (사용자 결정 2026-12-21):** 3단계를 4조각으로 나눈다. 3-1 실행 프로그램 뼈대+로그인+상태+단계 만들기 → 3-2 테스트 하나 실행+실행·결과 화면 → 3-3 전체 실행·멈추기 → 3-4 원인 찾기(로컬 서버 걷어 내기). 조각마다 계획·구현·dev 합치기.

**누가 하나 (사용자 결정 2026-12-21):** 처음에는 Task 0~1만 사용자가 하기로 했다가, 계획을 본 뒤 "3-1은 그냥 너가 진행해줘"로 바꿨다. Task 0~6 모두 Claude가 하고, 고칠 때마다 "어디서 어디로 이어지는지" 흐름을 같이 설명한다(사용자는 흐름을 알고 싶어 함).

## 설계와 달라지는 것 / 미루는 것 (제 선택)

| 설계 | 3-1에서 | 이유 |
| --- | --- | --- |
| `jobs`에 `test`, `run`, `batch` 관계 | 3-1에서는 넣지 않는다. 3-2·3-3 마이그레이션에서 더한다 | `runs`, `batches` 컬렉션이 아직 없어서 관계를 걸 수 없다 |
| `runners.ego/claude/git`은 참/거짓 | 버전 글자(없으면 빈 글자) | 지금 설정 화면과 준비물 카드가 버전을 보여 준다. 빈 글자 = 없음 |
| `runners.claudeMode`, `--api-key` | 3-1은 로그인된 Claude Code만. 필드는 만들고 값은 `login` 고정 | API 키로 `claude -p`가 도는지는 키가 있어야 확인할 수 있다(설계 §4). 3-4 전에 사용자에게 묻는다 |
| `runners.sourceDirs`, `sourceDirStatus` | 3-4(원인 찾기)에서 | 원인 찾기에서만 쓴다 |
| (적혀 있지 않음) | 실행 프로그램이 켜질 때, 10분 넘게 기다린 `queued` 일감과 남아 있던 `working` 일감은 `failed`로 바꾼다 | 꺼져 있던 동안 쌓인 옛 요청이 갑자기 돌거나, 중간에 꺼진 일감이 영원히 "작업 중"으로 남지 않게 |
| `server/`의 실행 코드를 `runner/`로 옮김 | 3-1에서는 `generate.ts`, `snapshot.ts`, `ego.ts`, `tools.ts`만 옮기고, 로컬 서버는 그것을 `../runner/`에서 가져다 쓴다 | 3-2~3-4 동안 로컬 서버가 실행을 계속 맡아야 해서 지우지 않는다 |

## Global Constraints

- PocketBase `0.43.1`, SDK `pocketbase@0.29.0`, `eventsource@5.1.7` 고정.
- 컬렉션과 규칙은 `pocketbase/pb_migrations/`의 JS 마이그레이션으로만 바꾼다. 규칙을 바꾸면 권한 테스트를 함께 바꾼다.
- 새 컬렉션에는 `created`, `updated`(autodate)를 직접 넣는다(2단계에서 확인).
- 규칙이 막을 때: 만들기 400, 보기·고치기·지우기 404, 목록은 빈 결과(2단계에서 확인). 규칙이 `null`(슈퍼유저만)이면 403(1단계에서 확인).
- 로그인 토큰은 `%APPDATA%\TestOrbit\runner.json`에만 둔다. 비밀번호는 저장하지 않는다. 토큰을 Ego나 로그로 넘기지 않는다.
- Ego 스크립트는 지금처럼 `globalThis.TESTORBIT`로 설정을 받는다(Ego는 환경 변수·인자를 못 받음).
- 실행 프로그램은 PC 한 대에서 일감을 한 번에 하나씩 처리한다.
- 살아 있음: 20초마다 `runners.lastSeenAt` 갱신, 웹 화면은 60초 넘게 소식이 없으면 "꺼짐".
- 사용자에게 보이는 글은 모두 한국어. 디자인은 지금 토큰(`btn`, `field`, `Panel`)을 그대로 쓴다.
- 파일마다 원래 줄바꿈(LF/CRLF)을 지킨다. 패키지 관리자는 pnpm.
- PC에 서버·브라우저·실행 프로그램을 띄우거나 끌 때는 먼저 알리고, 끌 때는 띄운 프로세스 번호로 끈다. 사용자가 띄운 것(`pnpm dev` 5180, `pnpm pb` 8090)은 끄지 않는다.
- 커밋은 사용자가 허락했을 때만. 작업 브랜치 → 3-1이 끝나면 dev에 합친다(합치기 전에 묻는다). `main`에 직접 올리지 않는다.

## Review Focus

1. **실행 프로그램이 꺼져 있는데 "테스트 단계 만들기"를 누름:** 일감을 만들지 않고 "내 PC 실행 프로그램이 꺼져 있습니다. 터미널에서 pnpm runner로 켜 주세요."가 버튼 옆에 보인다. → Task 5 `runnerState` 테스트
2. **만드는 중에 "취소"하거나 화면을 떠남:** 일감이 `cancelled`가 되고, 실행 프로그램은 Ego·claude 프로세스를 끝낸다(지금의 `killTree`). 취소된 일감에 결과를 덮어쓰지 않는다. → Task 4 취소 테스트, Task 5 `requestGenerate` 취소 테스트
3. **실행 프로그램을 껐다 켬:** 그동안 쌓인 오래된 요청과 중간에 끊긴 요청이 각각 한국어 이유와 함께 `failed`가 된다. 새 요청은 정상으로 돈다. → Task 4 `staleReason` 테스트
4. **로그인 토큰이 만료됨(5일)이나 PocketBase 데이터를 지움:** 실행 프로그램이 다시 이메일·비밀번호를 묻는다. 엉뚱한 영어 오류로 꺼지지 않는다. → Task 3 `needsLogin` 테스트
5. **다른 사람의 일감·실행 프로그램 상태:** B는 A의 jobs와 runners를 목록에서도, id로도 못 본다(설계 §11). → Task 1 권한 테스트

---

## 파일 구조

| 파일 | 할 일 | 누가 |
| --- | --- | --- |
| `pocketbase/pb_migrations/1797897600_jobs_runners.js` (새로) | jobs·runners 컬렉션과 규칙 | Claude |
| `pocketbase/jobs.test.ts` (새로) | A·B·C 권한 테스트 | Claude |
| `runner/generate.ts`, `runner/snapshot.ts`, `runner/ego.ts`, `runner/tools.ts` (+ 테스트) | `server/`에서 옮김. 내용은 그대로 | Claude |
| `runner/tsconfig.json` (새로), `tsconfig.json` | runner 타입 검사 | Claude |
| `server/index.ts`, `server/runs.ts`, `server/analyze.ts` | 옮긴 파일을 `../runner/`에서 가져옴 | Claude |
| `runner/config.ts` (새로) | runner.json 읽고 쓰기 | Claude |
| `runner/login.ts` (새로) | 터미널에서 주소·이메일·비밀번호 묻고 로그인, 토큰 갱신 | Claude |
| `runner/heartbeat.ts` (새로) | runners 레코드 만들고 20초마다 갱신 | Claude |
| `runner/jobs.ts` (새로) | 내 일감 구독, 하나씩 처리, 취소, 오래된 일감 정리 | Claude |
| `runner/index.ts` (새로), `package.json` | `pnpm runner` 진입점, `eventsource` 의존성 | Claude |
| `src/lib/runner.ts` (새로) | `runnerState`, `useRunner()` | Claude |
| `src/lib/jobs.ts` (새로) | `requestGenerate` | Claude |
| `src/screens/NewTest.tsx`, `src/screens/Settings.tsx` | 단계 만들기를 jobs로, 설정에 실행 프로그램 상태 | Claude |
| `README.md`, `CLAUDE.md`, 설계 문서 | 바뀐 구조 | Claude |

---

### Task 0: 작업 폴더 (Claude)

- [ ] **Step 1: dev 기준 새 작업 폴더**

```powershell
cd C:\Users\3TOP_NO_280\e2e-testorbit
git fetch origin
git worktree add -b feat/stage3-1-runner feat-stage3-1-runner origin/dev
```

- [ ] **Step 2: PocketBase 실행 파일과 데이터 옮기기** — 지금 켜 둔 `pnpm pb`(8090)와 `pnpm dev`(5180)를 먼저 `Ctrl+C`로 끈다(옮기는 폴더를 쓰고 있음).

```powershell
Move-Item feat-stage2-projects\pocketbase\pocketbase.exe feat-stage3-1-runner\pocketbase\
Move-Item feat-stage2-projects\pocketbase\pb_data feat-stage3-1-runner\pocketbase\
```

- [ ] **Step 3: 계획 옮기고 설치·검사**

```powershell
Move-Item main\docs\superpowers\plans\2026-12-21-stage3-1-runner-generate.md feat-stage3-1-runner\docs\superpowers\plans\
cd feat-stage3-1-runner
pnpm install
pnpm test
```

Expected: 테스트 191개 통과(2단계 끝과 같음).

- [ ] **Step 4: 커밋** — `git add docs/superpowers/plans/2026-12-21-stage3-1-runner-generate.md`, `git commit -m "3-1단계 계획: 실행 프로그램 뼈대와 AI 단계 만들기"`

---

### Task 1: jobs·runners 컬렉션과 권한 테스트 (Claude)

**Files:**
- Create: `pocketbase/pb_migrations/1797897600_jobs_runners.js`, `pocketbase/jobs.test.ts`

**Interfaces:**
- Produces (컬렉션):
  - `jobs`: `kind`(select 1개, 필수: `generate`, `run`, `batch`, `analyze`), `project`(관계 projects 1개, 필수, cascadeDelete), `requestedBy`(관계 users 1개, 필수), `status`(select 1개, 필수: `queued`, `working`, `done`, `failed`, `cancelled`), `input`(json), `output`(json), `error`(text), `created`·`updated`(autodate)
  - `runners`: `user`(관계 users 1개, 필수, 고유 인덱스 `CREATE UNIQUE INDEX idx_runners_user ON runners (user)`), `lastSeenAt`(date), `ego`·`claude`·`git`(text, 버전 글자, 없으면 빈 글자), `claudeMode`(select: `login`, `apiKey`), `version`(text), `created`·`updated`(autodate)
- 규칙:
  - jobs 목록·보기: `requestedBy = @request.auth.id`
  - jobs 만들기: `@request.body.requestedBy = @request.auth.id && @request.body.project.members.id ?= @request.auth.id && @request.body.status = 'queued'`
  - jobs 고치기: `requestedBy = @request.auth.id && @request.body.requestedBy:changed = false && @request.body.project:changed = false && @request.body.kind:changed = false`
  - jobs 지우기: 없음(`null`)
  - runners 목록·보기·고치기: `user = @request.auth.id`, 고치기에 `&& @request.body.user:changed = false`
  - runners 만들기: `@request.body.user = @request.auth.id`
  - runners 지우기: 없음(`null`)
  - down: 두 컬렉션을 지운다.

- [ ] **Step 1: 실패하는 테스트** — `pocketbase/jobs.test.ts`. 2단계 `projects.test.ts`처럼 A·B·C 가입, A의 프로젝트 P에 슈퍼유저로 B를 넣는다. `job = (pb, by, extra = {}) => pb.collection('jobs').create({ kind: 'generate', project: P, requestedBy: by, status: 'queued', input: { url: SITE, goal: '로그인' }, ...extra })`.

| 테스트 이름 | 확인 |
| --- | --- |
| 멤버는 자기 이름으로 일감을 만든다 | `job(a, A)` 성공, `status`가 `queued` |
| 남의 이름, 멤버 아닌 프로젝트, queued가 아닌 상태로는 못 만든다 | `job(a, B)`, `job(c, C)`, `job(a, A, { status: 'working' })` 모두 `{ status: 400 }` |
| 같은 프로젝트 멤버도 남의 일감은 못 본다 | B의 `jobs` 목록이 `[]`, `b.collection('jobs').getOne(aJob.id)` → `{ status: 404 }` |
| 내 일감의 상태와 결과는 고치지만 요청자·프로젝트·종류는 못 바꾼다 | `update(aJob.id, { status: 'done', output: { steps: [] } })` 성공, `{ requestedBy: B }`·`{ kind: 'run' }` → `{ status: 404 }` |
| 일감은 지울 수 없다 | `a.collection('jobs').delete(aJob.id)` → `{ status: 403 }`(규칙이 `null`이면 슈퍼유저만, 1단계 users 테스트와 같음) |
| 실행 프로그램 상태는 한 사람에 하나, 나만 본다 | `a`가 `{ user: A, lastSeenAt: now, ego: 'x', claude: '', git: '', claudeMode: 'login', version: '0.1.0' }` 만들기 성공, 한 번 더 → `{ status: 400 }`, `b`의 runners 목록 `[]`, `a`가 `{ user: B }`로 만들기 → `{ status: 400 }` |

- [ ] **Step 2: 실패 확인** — `pnpm test pocketbase/jobs.test.ts` → 404 `Missing or invalid collection context`
- [ ] **Step 3: 마이그레이션 쓰기** — 위 Interfaces대로. `projects`는 `app.findCollectionByNameOrId('projects')`로 찾는다. 인덱스는 `new Collection({ ..., indexes: ['CREATE UNIQUE INDEX idx_runners_user ON runners (user)'] })`.
- [ ] **Step 4: 통과 확인** — `pnpm test pocketbase/` → users 7 + projects 13 + members 8 + projectsDb 8 + jobs 6 = 42개 통과
- [ ] **Step 5: 내 PocketBase에 적용** — `pnpm pb` 다시 켜고 관리 화면에 jobs·runners가 생겼는지 본다.
- [ ] **Step 6: 검사·커밋** — `pnpm typecheck`, `pnpm lint`, `pnpm test`. `git commit -m "jobs·runners 컬렉션과 규칙: 일감과 실행 프로그램 상태는 본인만"`

---

### Task 2: 실행 코드를 runner/로 옮기기 (Claude)

**Files:**
- Move: `server/generate.ts` → `runner/generate.ts`, `server/snapshot.ts` → `runner/snapshot.ts`, `server/ego.ts`·`server/ego.test.ts` → `runner/`, `server/tools.ts`·`server/tools.test.ts` → `runner/`
- Create: `runner/tsconfig.json`(`server/tsconfig.json`과 같은 설정, `include: [".", "../shared"]`)
- Modify: `tsconfig.json`(references에 `{ "path": "./runner" }`), `server/index.ts`·`server/runs.ts`·`server/analyze.ts`와 그 밖에 옮긴 파일을 가져오는 곳(`grep -rn "from './\(generate\|ego\|tools\|snapshot\)" server`)이 `../runner/…`에서 가져오게

**Interfaces:**
- Produces: `runner/generate.ts`의 `generateSteps(url: string, goal: string, signal?: AbortSignal): Promise<Step[]>`, `askClaude(...)`; `runner/tools.ts`의 `checkTools(): Promise<Tools>`, `refreshPath()`; `runner/ego.ts`의 `runEgoScript`, `waitForExit`, `killTree`, `killOnAbort` — 내용은 바꾸지 않는다.

- [ ] **Step 1: `git mv`로 옮기고 import 경로만 고친다** (`../shared/…`는 그대로 맞다)
- [ ] **Step 2: 검사** — `pnpm typecheck`, `pnpm lint`, `pnpm test`(191개 그대로), `pnpm build`
- [ ] **Step 3: 로컬 서버가 실제로 뜨는지** — 다른 포트로 잠깐 띄워 `/api/status` 200, 끈다(2단계 Task 3과 같은 방법)
- [ ] **Step 4: 커밋** — `git commit -m "단계 만들기·Ego·도구 점검 코드를 runner/로 옮김(로컬 서버는 거기서 가져다 씀)"`

---

### Task 3: 로그인과 상태 알리기 (Claude)

**Files:**
- Create: `runner/config.ts`, `runner/config.test.ts`, `runner/login.ts`, `runner/heartbeat.ts`, `pocketbase/runnerHeartbeat.test.ts`
- Modify: `package.json`(`"runner": "node runner/index.ts"`, 의존성 `"eventsource": "5.1.7"`)

**Interfaces:**
- Produces (`runner/config.ts`):
  - `interface RunnerConfig { pbUrl: string; token: string; record: { id: string; email: string } }`
  - `configPath(): string` — `process.env.TESTORBIT_RUNNER_CONFIG` 또는 `join(process.env.APPDATA!, 'TestOrbit', 'runner.json')`
  - `readConfig(path?: string): Promise<RunnerConfig | null>` — 없거나 깨졌으면 null
  - `writeConfig(c: RunnerConfig, path?: string): Promise<void>` — 폴더가 없으면 만든다
- Produces (`runner/login.ts`):
  - `needsLogin(err: unknown): boolean` — status 401·403·404면 true(토큰 거절, 회원 없음), 그 밖(0, 500)은 false
  - `connect(): Promise<PocketBase>` — 설정이 있으면 `authStore.save(token, record)` 후 `authRefresh()`; `needsLogin`이면 다시 묻는다; 연결 실패(status 0)면 `PocketBase(<주소>)에 연결하지 못했습니다. pnpm pb가 켜져 있는지 확인하세요.`를 던진다. 묻는 글: `PocketBase 주소 (Enter = http://127.0.0.1:8090): `, `이메일: `, `비밀번호: `(입력이 화면에 보이지 않게). 로그인 성공 뒤 `writeConfig`(비밀번호 없음).
- Produces (`runner/heartbeat.ts`):
  - `RUNNER_VERSION`(package.json의 `version`)
  - `reportStatus(pb: PocketBase, tools: Tools): Promise<string>` — 내 runners 레코드를 찾아 없으면 만들고 있으면 고친다(`lastSeenAt` = 지금, `ego/claude/git` = 버전 또는 `''`, `claudeMode: 'login'`, `version`). 레코드 id를 돌려준다
  - `startHeartbeat(pb: PocketBase, intervalMs = 20_000): () => void` — 켤 때 `checkTools()` 한 번, 그 뒤 주기마다 `reportStatus`. 멈추는 함수를 돌려준다

- [ ] **Step 1: 실패하는 테스트**
  - `runner/config.test.ts`: 임시 폴더 경로로 `writeConfig` → `readConfig`가 같은 값; 없는 경로 → null; 깨진 JSON → null; 파일에 `password` 글자가 없다
  - `runner/login.test.ts`(같은 파일에 둬도 됨): `needsLogin({status:401})`·403·404 → true, `{status:0}`·`{status:500}`·`new Error()` → false
  - `pocketbase/runnerHeartbeat.test.ts`: `startTestPb` + A 가입 → `reportStatus(a, { ego: 'ego 1', claude: null, git: 'git 2' })` 두 번 → 같은 id, runners 목록 1개, `claude`가 `''`, 두 번째 `lastSeenAt`이 첫 번째 이상
- [ ] **Step 2: 실패 확인** — `pnpm test runner/ pocketbase/runnerHeartbeat`
- [ ] **Step 3: 구현** — Interfaces대로. 비밀번호 숨김은 `node:readline`의 출력 쓰기를 비밀번호 질문 동안 막는 방식(새 의존성 없음).
- [ ] **Step 4: 통과 확인·검사** — `pnpm test`, `pnpm typecheck`, `pnpm lint`
- [ ] **Step 5: 커밋** — `git commit -m "실행 프로그램 로그인(토큰만 저장)과 상태 알리기"`

---

### Task 4: 일감 받기와 단계 만들기 (Claude)

**Files:**
- Create: `runner/jobs.ts`, `runner/index.ts`, `runner/jobs.test.ts`(순수 함수), `pocketbase/runnerJobs.test.ts`(통합)

**Interfaces:**
- Produces (`runner/jobs.ts`):
  - `type JobHandler = (job: RecordModel, signal: AbortSignal) => Promise<unknown>` — 돌려준 값이 `output`
  - `STALE_MS = 10 * 60_000`
  - `staleReason(job: { status: string; created: string }, now: number): string | null` — `working`이면 `실행 프로그램이 다시 켜져서 이 작업이 중단됐습니다. 다시 눌러 주세요.`, `queued`이고 `created`가 `STALE_MS`보다 오래됐으면 `오래 기다린 요청이라 처리하지 않았습니다. 다시 눌러 주세요.`, 그 밖은 null
  - `startJobWorker(pb: PocketBase, handlers: Partial<Record<'generate' | 'run' | 'batch' | 'analyze', JobHandler>>): Promise<() => Promise<void>>` — 켤 때 내 `queued`·`working` 일감을 읽어 `staleReason`이 있으면 `failed` + 그 문구, 나머지는 만든 순서로 줄에 넣는다. 그 뒤 `pb.collection('jobs').subscribe('*', …)`로 새 일감(`create`, `queued`)을 줄에 넣고, `update`에서 `status === 'cancelled'`면 그 일감의 `AbortController.abort()`. 줄은 한 번에 하나: `working` → 핸들러 → `done` + `output`, 예외면 `failed` + `error`(예외 메시지). 취소된 일감은 끝나도 상태를 덮어쓰지 않는다(`done`/`failed`를 쓰기 전에 abort 여부 확인). 처리할 핸들러가 없는 종류는 `failed` + `이 실행 프로그램은 아직 이 일을 하지 못합니다.`. 멈추는 함수는 구독을 끊고 지금 일감이 끝나길 기다린다.
- Produces (`runner/index.ts`): `globalThis.EventSource = EventSource`(`eventsource` 패키지) → `connect()` → `startHeartbeat(pb)` → `startJobWorker(pb, { generate: (job, signal) => generateSteps(job.input.url, job.input.goal, signal).then((steps) => ({ steps })) })` → 켜졌다는 한 줄(`실행 프로그램이 켜졌습니다: <이메일>. 끄려면 Ctrl+C`), `Ctrl+C`에 멈추는 함수들을 부르고 끝낸다.

- [ ] **Step 1: 실패하는 테스트**
  - `runner/jobs.test.ts`: `staleReason`의 세 경우(working, 10분 1초 전 queued, 1분 전 queued → null)
  - `pocketbase/runnerJobs.test.ts`(`globalThis.EventSource` 설정, A 가입, A의 프로젝트 P, 가짜 핸들러):
    - `일감을 받아 결과를 넣는다`: 핸들러가 `{ steps: [1] }` → 일감 `done`, `output`이 `{ steps: [1] }`
    - `핸들러가 실패하면 이유를 적는다`: `throw new Error('claude 없음')` → `failed`, `error`가 `claude 없음`
    - `취소하면 핸들러의 signal이 끊기고 cancelled가 유지된다`: 핸들러가 signal abort까지 기다림 → 웹 쪽(A)이 `status: 'cancelled'`로 고침 → 핸들러 signal `aborted === true`, 최종 상태 `cancelled`
    - `켜질 때 남은 일감을 정리한다`: worker를 켜기 전에 `working` 일감 하나를 만들어 두면(queued로 만든 뒤 working으로 고침) 켠 뒤 `failed`와 중단 문구
    - `한 번에 하나씩`: 일감 2개를 연달아 만들면 핸들러가 겹쳐 돌지 않는다(동시에 도는 수의 최댓값이 1)
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — Interfaces대로
- [ ] **Step 4: 통과 확인·검사** — `pnpm test`, `pnpm typecheck`, `pnpm lint`
- [ ] **Step 5: 실제로 켜 보기** — 띄우기 전에 알린다. `pnpm pb`(사용자 것)가 켜져 있으면 그대로 쓰고 `pnpm runner`를 켜서 로그인 → 관리 화면 runners에 내 레코드, 20초 뒤 `lastSeenAt`이 바뀜 → 관리 화면에서 generate 일감을 하나 만들면(`input: { url: 'https://example.com', goal: '첫 화면 제목 확인' }`) `done`과 단계가 채워진다. 끝나면 실행 프로그램을 PID로 끈다.
- [ ] **Step 6: 커밋** — `git commit -m "실행 프로그램: 내 일감을 구독해 하나씩 처리, 단계 만들기 연결"`

---

### Task 5: 웹 화면에서 단계 만들기를 일감으로 (Claude)

**Files:**
- Create: `src/lib/runner.ts`, `src/lib/runner.test.ts`, `src/lib/jobs.ts`, `pocketbase/requestGenerate.test.ts`
- Modify: `src/screens/NewTest.tsx`, `src/screens/Settings.tsx`

**Interfaces:**
- Consumes: Task 1 컬렉션, Task 4의 실행 프로그램 동작
- Produces (`src/lib/runner.ts`):
  - `ONLINE_MS = 60_000`
  - `type RunnerState = { kind: 'checking' } | { kind: 'off' } | { kind: 'ready'; tools: { ego: string; claude: string; git: string } }`
  - `runnerState(rec: { lastSeenAt: string; ego: string; claude: string; git: string } | null | undefined, now: number): RunnerState` — `undefined` = 아직 확인 중, `null`·`lastSeenAt`이 `ONLINE_MS`보다 오래됨 = off
  - `runnerBlock(state: RunnerState, need: 'claude' | 'ego'): string | null` — off면 `내 PC 실행 프로그램이 꺼져 있습니다. 터미널에서 pnpm runner로 켜 주세요.`, claude가 빈 글자면 `이 PC에 Claude Code가 없어 단계를 만들 수 없습니다. 설정에서 설치 안내를 보세요.`, ego가 빈 글자면 `이 PC에 Ego 브라우저가 없어 실행할 수 없습니다. 설정에서 설치 안내를 보세요.`, 준비됐거나 checking이면 null
  - `useRunner(): RunnerState` — 내 runners 레코드를 읽고 실시간 구독, 10초마다 `now`를 다시 계산(꺼짐을 알아채려고)
- Produces (`src/lib/jobs.ts`):
  - `requestGenerate(pb: PocketBase, input: { projectId: string; url: string; goal: string }, signal?: AbortSignal): Promise<Step[]>` — 일감을 만들고 그 레코드를 구독; `done`이면 `output.steps`, `failed`면 `new Error(error)`, signal이 끊기면 `status: 'cancelled'`로 고치고 `DOMException('AbortError')`처럼 `name === 'AbortError'`인 오류; 끝나면 구독을 끊는다
- 화면:
  - NewTest: `api('/steps', …)` 대신 `requestGenerate(pb, { projectId: project.id, url, goal: prompt.trim() }, ac.signal)`. 경과 시간·취소·"단계를 만들지 못했습니다. {이유}"는 그대로. `runnerBlock(useRunner(), 'claude')`가 있으면 "테스트 단계 만들기" 버튼을 잠그고 그 문구를 버튼 아래에 보인다("직접 작성"은 그대로).
  - Settings: 맨 위 "내 계정" 아래에 "내 PC 실행 프로그램" 줄 — 켜짐/꺼짐과 마지막 소식 시각, 켜졌으면 Ego·Claude·git 버전(없으면 "설치되어 있지 않습니다."). 꺼져 있으면 `pnpm runner` 안내. 기존 브라우저·AI·git 줄은 3-4에서 정리하므로 그대로 둔다.

- [ ] **Step 1: 실패하는 테스트**
  - `src/lib/runner.test.ts`: `runnerState(undefined)` → checking, `null` → off, 61초 전 → off, 5초 전 → ready; `runnerBlock`의 네 문구와 null
  - `pocketbase/requestGenerate.test.ts`(EventSource 설정, A·P, "가짜 실행 프로그램" = A 클라이언트로 같은 일감을 고치는 함수):
    - `결과가 오면 단계를 돌려준다`: 가짜가 `working` → `done, output: { steps: [goto] }` → `[goto]`
    - `실패하면 이유를 오류로`: 가짜가 `failed, error: 'Ego 없음'` → `rejects.toThrow('Ego 없음')`
    - `취소하면 cancelled로 바꾸고 AbortError`: signal abort → `rejects.toMatchObject({ name: 'AbortError' })`, 슈퍼유저로 읽은 상태 `cancelled`
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — Interfaces대로
- [ ] **Step 4: 통과 확인·검사** — `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`
- [ ] **Step 5: 커밋** — `git commit -m "웹 화면의 단계 만들기를 실행 프로그램 일감으로, 설정에 실행 프로그램 상태"`

---

### Task 6: 문서와 실제 확인 (Claude)

**Files:**
- Modify: `README.md`(BOM·CRLF), `CLAUDE.md`(CRLF), `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md`(CRLF)

- [ ] **Step 1: 문서** — README·CLAUDE.md: `pnpm runner`(처음 로그인, 설정 파일 위치, 끄는 법), `runner/` 폴더, jobs·runners, 단계 만들기는 실행 프로그램이 하고 실행·전체 실행·원인 찾기는 아직 로컬 서버. 설계 문서 §12에 3단계 4조각(사용자 결정 2026-12-21)과 위 "설계와 달라지는 것" 표.
- [ ] **Step 2: 실제 화면 확인** — 띄우기 전에 알린다. 진짜 Claude·Ego를 쓰므로 사용자 PocketBase(8090)와 사용자 계정으로 하되, 만든 확인용 프로젝트는 끝나고 지운다(사용자에게 미리 말함). 사용자가 같은 폴더에서 `pnpm dev`를 켜 두었으면 그것을 쓴다.
  1. 실행 프로그램을 끈 채 새 테스트 화면 → 버튼 잠김 + 꺼짐 안내, 설정에 "꺼짐"
  2. `pnpm runner` 켬 → 60초 안에 버튼이 열리고 설정에 버전들
  3. `https://example.com` + "첫 화면에 Example Domain 제목이 보이는지 확인" → 단계가 채워짐(경과 시간 표시)
  4. 한 번 더 눌러 만드는 중에 취소 → 원래 상태로, 관리 화면 jobs에 `cancelled`, Ego 작업 공간·claude 프로세스가 남지 않음
  5. 실행 프로그램을 PID로 끄고 60초 기다림 → 다시 꺼짐 안내
  6. 콘솔 오류 0
- [ ] **Step 3: 마무리 검사** — `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- [ ] **Step 4: 커밋** — `git commit -m "3-1단계 문서: 실행 프로그램과 단계 만들기"`. `dev`에 합치는 것은 사용자에게 묻는다.

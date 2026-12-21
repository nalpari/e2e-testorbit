# 2단계: 프로젝트·멤버·테스트 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로젝트와 테스트를 PocketBase에 저장하고, 프로젝트 주인이 가입한 사람을 이메일로 멤버에 넣으면 그 사람도 같은 프로젝트와 테스트를 보고 고친다. 멤버가 아니면 아무것도 보이지 않는다.

**Architecture:** 브라우저가 PocketBase JS SDK로 `projects`, `tests` 컬렉션을 직접 읽고 쓴다. 권한은 컬렉션 규칙이 막고, 멤버 넣기·빼기만 PocketBase 훅(`pb_hooks`)이 한다. 화면은 `src/lib/projectsDb.ts` 하나를 거쳐 지금과 같은 `ProjectView` 모양을 받으므로 화면 코드는 데이터 부분만 바뀐다. 실행·단계 만들기·전체 실행·원인 찾기·실행 기록은 아직 Node 서버(:4317)를 부르고, PocketBase 프로젝트를 모르므로 3·4단계 전까지 동작하지 않는다(사용자 결정 2026-12-21: 공개 전이니 따로 잠그지 않는다).

**Tech Stack:** PocketBase 0.43.1(JS 마이그레이션, JS 훅), `pocketbase` JS SDK 0.29.0, Next.js 16.5.3, React 19.3, TypeScript 7.0.2, vitest 5, oxlint, pnpm

**Spec:** `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md` (§7 users·projects·tests·훅, §9 화면, §11 권한 테스트, §12의 2단계)

**누가 하나 (사용자 결정 2026-12-21):** Task 0~2(작업 폴더, 컬렉션·규칙, 훅)는 사용자가 단계별 안내를 받아 직접 한다. Task 3~6(화면 연결, 문서, 실제 확인)은 Claude가 하고 보고한다.

## 설계와 달라지는 것 (제 선택, 2026-12-21 임시 PocketBase로 확인)

| 설계 | 바꾼 것 | 이유 |
| --- | --- | --- |
| `tests.sort` 숫자 + 순서 바꾸기 훅(트랜잭션) | `projects.testOrder`(테스트 id 배열, JSON) 하나를 고친다. 훅 없음 | 훅이 테스트마다 `sort`를 저장하면 PocketBase가 그 테스트의 `updated`를 바꾼다. 그러면 3단계의 "B가 12:03에 고쳤습니다" 확인이 순서만 바꾼 것도 고친 것으로 본다. 프로젝트 한 줄만 고치면 테스트는 그대로다 |
| 주인은 일반 수정으로 `members`를 바꿀 수 있다 | `owner`, `members`는 일반 수정으로 아무도 못 바꾼다. 넣기·빼기는 훅으로만 | 주인이 실수로 자기를 빼면 프로젝트가 안 보이게 된다. 훅이 "주인은 못 뺌"을 한 곳에서 검사한다 |
| (적혀 있지 않음) | 가입할 때 `emailVisibility: true`. 지금 있는 회원도 마이그레이션에서 `true`로 | PocketBase는 이 값이 false면 규칙으로 보이는 회원이어도 이메일을 숨긴다(확인함). 회원을 볼 수 있는 사람은 규칙상 같은 프로젝트 멤버뿐이다 |
| (적혀 있지 않음) | 새 컬렉션에 `created`, `updated` 필드를 직접 넣는다 | 마이그레이션 코드로 만들면 PocketBase가 자동으로 붙이지 않는다(확인함) |
| 소스: GitHub 저장소 접근 가능한지 서버가 확인 | 2단계는 모양(`owner/repo`, 브랜치 이름)만 검사한다. 내 PC 폴더 칸은 없앤다 | 브라우저는 git을 못 부른다. 접근 확인과 내 PC 폴더는 3단계 실행 프로그램이 맡는다(설계 §8) |

## Global Constraints

- PocketBase `0.43.1`, SDK `pocketbase@0.29.0` 고정(1단계와 같음).
- 컬렉션과 규칙은 `pocketbase/pb_migrations/`의 JS 마이그레이션으로만 바꾼다. 관리자 화면에서 직접 바꾸지 않는다(바꿔 봤으면 마이그레이션에 옮기고 `pb_data`를 지운 뒤 다시 확인).
- 훅은 `pocketbase/pb_hooks/*.pb.js`. goja 런타임이라 Node API를 못 쓴다. 핸들러 함수 밖의 변수를 핸들러 안에서 쓸 수 없다(PocketBase JS 훅 규칙).
- `pnpm pb`와 권한 테스트 서버 모두 `--hooksDir pocketbase/pb_hooks`를 넘긴다.
- 규칙이 막을 때 PocketBase 응답(확인함): 만들기 400 `Failed to create record.`, 보기·고치기·지우기 404, 목록은 빈 결과. 훅: 로그인 안 함 401, 주인 아님 403, 없는 이메일 404.
- 멤버 넣기 404 문구는 설계 그대로: `가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.`
- 테스트 단계는 1~50개, 공통 시작 단계는 0~20개(지금 서버 검사와 같음). 저장 전에 브라우저가 `shared/`의 같은 검사를 돌린다.
- 사용자에게 보이는 글은 모두 한국어. 디자인은 지금 토큰(`btn`, `field`, `Panel`)을 그대로 쓰고 장식을 더하지 않는다.
- 파일마다 원래 줄바꿈(LF/CRLF)을 지킨다. 패키지 관리자는 pnpm.
- PC에 서버·브라우저를 띄우거나 끌 때는 먼저 알리고, 끌 때는 띄운 프로세스 번호로 끈다.
- 커밋은 사용자가 허락했을 때만 한다. 작업 브랜치 → `dev`에 합치는 흐름(1단계와 같음). `main`에 직접 올리지 않는다.

## Review Focus

1. **보던 중에 멤버에서 빠짐:** B가 프로젝트 화면을 연 채로 A가 B를 빼면, B의 다음 저장·순서 바꾸기는 404를 받는다. "이 프로젝트를 찾을 수 없거나 멤버가 아닙니다"가 보여야 하고 화면이 깨지면 안 된다. → Task 3 `pbErrorMessage` 테스트
2. **이메일을 대충 적음:** 앞뒤 공백, 대문자(`B@Test.local`)로 넣어도 같은 회원을 찾아야 한다. → Task 2 테스트
3. **순서 목록이 어긋남:** 테스트를 지웠는데 `testOrder`에 id가 남았거나, 새 테스트가 `testOrder`에 아직 없으면(두 번 저장 중 두 번째가 실패) 지운 것은 빼고 없는 것은 만든 순서대로 뒤에 붙여 보여 준다. 사라지거나 중복되면 안 된다. → Task 3 `orderTests` 테스트
4. **다른 멤버가 만든 테스트가 있는 프로젝트의 주소 바꾸기:** 주인이든 멤버든 주소를 바꾸면 모든 테스트 주소가 따라가고, 각 테스트의 `updatedBy`는 바꾼 사람이 된다. → Task 3 `updateProject` 통합 테스트
5. **PocketBase가 꺼진 채 프로젝트 목록 열기:** 영어 오류가 아니라 "PocketBase에 연결하지 못했습니다… `pnpm pb`"가 보여야 한다. → Task 3 `pbErrorMessage` 테스트

---

## 파일 구조

| 파일 | 할 일 | 누가 |
| --- | --- | --- |
| `pocketbase/pb_migrations/1797811200_projects_tests.js` (새로) | projects·tests 컬렉션과 규칙, users 보기 규칙, 지금 회원 `emailVisibility` | 사용자 |
| `pocketbase/pb_hooks/members.pb.js` (새로) | 이메일로 멤버 넣기, 멤버 빼기 | 사용자 |
| `pocketbase/paths.ts`, `pocketbase/testServer.ts`, `package.json` | `PB_HOOKS`, `--hooksDir`, 슈퍼유저 클라이언트, 가입 도우미에 `emailVisibility` | 사용자 |
| `pocketbase/projects.test.ts`, `pocketbase/members.test.ts` (새로) | A·B·C 권한 테스트 | 사용자 |
| `shared/validate.ts` (새로, `server/index.ts`에서 옮김) | `cleanTest`, `cleanSetup`, `cleanRepoInput` | Claude |
| `shared/example.ts` (`server/example.ts`에서 옮김) | 예시 프로젝트 데이터 | Claude |
| `src/lib/pbErrors.ts` (새로) | SDK 오류 → 한국어 문구 | Claude |
| `src/lib/projectsDb.ts` (새로) | PocketBase 읽기·쓰기, `ProjectView` 모양으로 바꾸기, 테스트 순서 | Claude |
| `src/screens/Projects.tsx`, `src/components/ProjectSettingsForm.tsx`, `src/components/SourceField.tsx`, `src/lib/source.ts`, `src/components/MembersPanel.tsx`(새로), `src/screens/Signup.tsx` | 목록·만들기·설정·멤버·지우기, 가입 시 이메일 공개 | Claude |
| `src/screens/Project.tsx`, `src/screens/NewTest.tsx`, `src/screens/TestDetail.tsx` | 프로젝트·테스트 읽기·저장·순서·삭제 | Claude |
| `README.md`, `CLAUDE.md`, 설계 문서 | 바뀐 구조 반영 | Claude |

---

### Task 0: 작업 폴더 (사용자)

- [ ] **Step 1: 지금 PocketBase를 끈다** — `pnpm pb`를 띄운 터미널에서 `Ctrl+C`.
- [ ] **Step 2: dev 기준으로 새 작업 폴더를 만든다**

```powershell
cd C:\Users\3TOP_NO_280\e2e-testorbit
git fetch origin
git worktree add -b feat/stage2-projects feat-stage2-projects origin/dev
```

- [ ] **Step 3: PocketBase 실행 파일과 데이터(가입한 계정들)를 옮긴다** — 둘 다 git에 안 올라가는 파일이라 새 폴더에 없다.

```powershell
Move-Item feat-stage1-auth\pocketbase\pocketbase.exe feat-stage2-projects\pocketbase\
Move-Item feat-stage1-auth\pocketbase\pb_data feat-stage2-projects\pocketbase\
```

- [ ] **Step 4: 이 계획 파일을 옮기고 설치한다**

```powershell
Move-Item main\docs\superpowers\plans\2026-12-21-stage2-projects.md feat-stage2-projects\docs\superpowers\plans\
cd feat-stage2-projects
pnpm install
pnpm test
```

Expected: 테스트 140개 통과(1단계 끝과 같음).

- [ ] **Step 5: 커밋** — `git add docs/superpowers/plans/2026-12-21-stage2-projects.md`, `git commit -m "2단계 계획: 프로젝트·멤버·테스트"`

---

### Task 1: projects·tests 컬렉션과 규칙 (사용자)

**Files:**
- Create: `pocketbase/pb_migrations/1797811200_projects_tests.js`, `pocketbase/projects.test.ts`
- Modify: `pocketbase/testServer.ts`

**Interfaces:**
- Produces: 컬렉션 `projects`, `tests`(아래 표). `TestPb.superuser(): Promise<PocketBase>`. `signUp()`은 `emailVisibility: true`로 가입한다.

**projects 필드**

| 이름 | 종류 | 옵션 |
| --- | --- | --- |
| `name` | text | required, max 100 |
| `url` | url | required |
| `owner` | relation → users | required, maxSelect 1 |
| `members` | relation → users | required, maxSelect 999 |
| `sourceRepo`, `sourceBranch` | text | |
| `setupSteps` | json | |
| `setupUpdatedBy` | relation → users | maxSelect 1 |
| `setupUpdatedAt` | date | |
| `testOrder` | json | |
| `created` / `updated` | autodate | onCreate / onCreate+onUpdate |

**projects 규칙** (임시 PocketBase로 확인한 값. `member` = `members.id ?= @request.auth.id`)

| 규칙 | 값 |
| --- | --- |
| list, view | `member` |
| create | `@request.auth.id != '' && @request.body.owner = @request.auth.id && @request.body.members:length = 1 && @request.body.members.id ?= @request.auth.id` |
| update | `member && @request.body.owner:changed = false && @request.body.members:changed = false && (@request.body.setupSteps:changed = false \|\| @request.body.setupUpdatedBy = @request.auth.id)` |
| delete | `owner = @request.auth.id` |

**tests 필드**: `project`(relation → projects, required, maxSelect 1, **cascadeDelete true**), `title`(text, required, max 200), `url`(url, required), `steps`(json, required), `createdBy`·`updatedBy`(relation → users, maxSelect 1), `created`/`updated`(autodate).

**tests 규칙**

| 규칙 | 값 |
| --- | --- |
| list, view, delete | `project.members.id ?= @request.auth.id` |
| create | `@request.body.project.members.id ?= @request.auth.id && @request.body.createdBy = @request.auth.id && @request.body.updatedBy = @request.auth.id` |
| update | `project.members.id ?= @request.auth.id && @request.body.updatedBy = @request.auth.id && @request.body.project:changed = false && @request.body.createdBy:changed = false` |

**users 규칙**: list와 view를 `@request.auth.id != '' && (id = @request.auth.id || projects_via_members.members.id ?= @request.auth.id)`로(로그인했을 때만, 나 자신과 나와 같은 프로젝트에 있는 사람. 앞의 로그인 검사가 없으면 프로젝트가 없는 회원이 비로그인 요청에 보인다). projects를 만든 뒤에 바꾼다. 같은 마이그레이션에서 지금 있는 회원 모두 `emailVisibility = true`로 저장한다. down은 두 컬렉션을 지우고 users 규칙을 `id = @request.auth.id`로 되돌린다.

- [ ] **Step 1: `testServer.ts`에 도우미 추가** — `superuser()`: 슈퍼유저로 로그인한 PocketBase 클라이언트를 돌려준다(`usersCollection()`도 이것을 쓰게). `signUp()`의 `create`에 `emailVisibility: true`를 넣는다(Task 4의 가입 화면과 같게).

- [ ] **Step 2: 실패하는 테스트 쓰기** — `pocketbase/projects.test.ts`. A·B·C 가입, A가 프로젝트 P를 만들고 슈퍼유저가 B를 멤버에 넣는다(멤버 넣기 훅은 Task 2).

```ts
const mine = (pb: PocketBase, name = 'P') =>
  pb.collection('projects').create({ name, url: 'https://example.com', owner: pb.authStore.record!.id, members: [pb.authStore.record!.id] })

describe('projects·tests 규칙', () => {
  // beforeAll: server, a, b, c 가입. p = await mine(a). su = await server.superuser(); await su.collection('projects').update(p.id, { 'members+': B })
  it('멤버가 아니면 프로젝트가 안 보인다', async () => {
    expect(await c.collection('projects').getFullList()).toEqual([])
    await expect(c.collection('projects').getOne(p.id)).rejects.toMatchObject({ status: 404 })
  })
  it('멤버는 프로젝트를 본다', async () => {
    expect((await b.collection('projects').getFullList()).map((x) => x.id)).toEqual([p.id])
  })
  it('주인을 남으로 적거나 멤버를 여럿으로 시작할 수 없다', async () => {
    await expect(a.collection('projects').create({ name: 'x', url: 'https://example.com', owner: B, members: [B] })).rejects.toMatchObject({ status: 400 })
    await expect(a.collection('projects').create({ name: 'x', url: 'https://example.com', owner: A, members: [A, B] })).rejects.toMatchObject({ status: 400 })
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
    const setupSteps = [{ id: 's1', type: 'goto', title: '열기', value: 'https://example.com' }]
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
    expect(expanded.expand!.members.map((u: { email: string }) => u.email).sort()).toEqual(['a@test.local', 'b@test.local'])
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
    expect(await a.collection('tests').getFullList({ filter: `project = "${q.id}"` })).toEqual([])
  })
})
```

`testOf(project, by)` = `{ project, title: 't', url: 'https://example.com', steps: [{ id: 's1', type: 'goto', title: '열기', value: 'https://example.com' }], createdBy: by, updatedBy: by }`.

- [ ] **Step 3: 실패 확인** — `pnpm test pocketbase/projects.test.ts` → `Missing or invalid collection context`(컬렉션이 없음)로 실패.
- [ ] **Step 4: 마이그레이션 쓰기** — 위 표대로 `new Collection({ type: 'base', name, listRule, …, fields: [...] })`, `app.save()`. 두 번째 컬렉션의 관계는 첫 번째를 저장한 뒤 그 `id`로.
- [ ] **Step 5: 통과 확인** — `pnpm test pocketbase/` → users 7개 + projects 13개 통과.
- [ ] **Step 6: 내 PocketBase에 적용 확인** — `pnpm pb` 다시 켜고 관리자 화면에서 projects·tests가 보이는지, 가입해 둔 회원의 `emailVisibility`가 켜졌는지 본다.
- [ ] **Step 7: 검사·커밋** — `pnpm typecheck`, `pnpm lint`, `pnpm test` 통과 뒤 `git commit -m "projects·tests 컬렉션과 규칙, 같은 프로젝트 멤버만 서로 보기"`

---

### Task 2: 멤버 넣기·빼기 훅 (사용자)

**Files:**
- Create: `pocketbase/pb_hooks/members.pb.js`, `pocketbase/members.test.ts`
- Modify: `pocketbase/paths.ts`, `pocketbase/testServer.ts`, `package.json`

**Interfaces:**
- Produces:
  - `POST /api/testorbit/projects/{id}/members` `{ email }` → 200 `{ id: <회원 id> }`
  - `DELETE /api/testorbit/projects/{id}/members/{userId}` → 200 `{}`
  - 둘 다 `$apis.requireAuth('users')`. 프로젝트가 없거나 부른 사람이 멤버가 아니면 404 `프로젝트를 찾을 수 없습니다.`, 멤버지만 주인이 아니면 403 `프로젝트 주인만 멤버를 바꿀 수 있습니다.`
  - 넣기: 이메일은 앞뒤 공백을 지우고 소문자로 찾는다. 없으면 404(설계 문구). 이미 멤버면 그대로 200.
  - 빼기: 주인을 빼려 하면 400 `주인은 멤버에서 뺄 수 없습니다.` 멤버가 아니면 그대로 200.
  - `paths.ts`의 `PB_HOOKS`(= `pocketbase/pb_hooks` 절대 경로).

- [ ] **Step 1: 훅 폴더 연결** — `paths.ts`에 `PB_HOOKS`, `testServer.ts`의 `superuser upsert`와 `serve`에 `--hooksDir PB_HOOKS`, `package.json`의 `pb` 명령 끝에 `--hooksDir pocketbase/pb_hooks`.
- [ ] **Step 2: 실패하는 테스트 쓰기** — `pocketbase/members.test.ts`. A·B·C 가입, A의 프로젝트 P. `add = (pb, email) => pb.send(\`/api/testorbit/projects/${p.id}/members\`, { method: 'POST', body: { email } })`, `remove = (pb, id) => pb.send(\`/api/testorbit/projects/${p.id}/members/${id}\`, { method: 'DELETE' })`.

| 테스트 이름 | 확인 |
| --- | --- |
| 로그인하지 않으면 못 넣는다 | `add(new PocketBase(url), 'b@test.local')` → `{ status: 401 }` |
| 멤버가 아니면 프로젝트가 없는 것처럼 보인다 | `add(c, 'c@test.local')` → `{ status: 404 }` |
| 없는 이메일은 먼저 가입하라고 안내한다 | `add(a, 'nobody@test.local')` → `{ status: 404, response: { message: '가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.' } }` |
| 주인이 이메일로 넣으면 그 사람이 프로젝트를 본다 | `add(a, '  B@Test.local ')` → `{ id: B }`, 이어서 B의 projects 목록에 P |
| 이미 멤버면 그대로 둔다 | 한 번 더 `add(a, 'b@test.local')` → 200, 슈퍼유저로 읽은 `members`가 `[A, B]` |
| 멤버도 주인이 아니면 못 넣고 못 뺀다 | `add(b, 'c@test.local')`, `remove(b, A)` → 둘 다 `{ status: 403 }` |
| 주인은 자기를 못 뺀다 | `remove(a, A)` → `{ status: 400 }` |
| 주인이 빼면 그 사람은 더는 못 본다 | `remove(a, B)` → 200, B의 projects 목록이 빈 배열, B의 users 목록에 A가 없음 |

- [ ] **Step 3: 실패 확인** — `pnpm test pocketbase/members.test.ts` → 404(경로 없음)로 실패.
- [ ] **Step 4: 훅 쓰기** — `routerAdd('POST', …, (e) => { … }, $apis.requireAuth('users'))`, `routerAdd('DELETE', …)`. 쓰는 것: `e.request.pathValue('id')`, `e.requestInfo().body`, `e.auth.id`, `$app.findRecordById`, `$app.findAuthRecordByEmail('users', email)`, `record.get/set('members')`, `$app.save`, `e.json(200, …)`, `new NotFoundError(msg)`, `ForbiddenError`, `BadRequestError`. 못 찾으면 예외가 나므로 `try/catch`로 404를 던진다.
- [ ] **Step 5: 통과 확인** — `pnpm test pocketbase/` → 28개 통과. 대문자 이메일 테스트만 실패하면 우회하지 말고 Claude에게 보여 준다(PocketBase가 이메일을 어떻게 저장하는지 다시 본다).
- [ ] **Step 6: 검사·커밋** — `git commit -m "이메일로 멤버 넣기·빼기 훅"`

---

### Task 3: 데이터 모듈 (Claude)

**Files:**
- Create: `shared/validate.ts`, `shared/validate.test.ts`, `src/lib/pbErrors.ts`, `src/lib/pbErrors.test.ts`, `src/lib/projectsDb.ts`, `src/lib/projectsDb.test.ts`(순수 함수), `pocketbase/projectsDb.test.ts`(통합)
- Move: `server/example.ts` → `shared/example.ts`, `server/example.test.ts` → `shared/example.test.ts`
- Modify: `server/index.ts`(검사 함수와 예시를 `shared/`에서 가져온다)

**Interfaces:**
- Produces (`shared/validate.ts`): `cleanTest(body: { title?: string; url?: string; steps?: Step[] }): { error: string } | { title: string; url: string; steps: Step[] }`, `cleanSetup(steps: unknown, baseUrl: string): { error: string } | { steps: Step[] }` — `server/index.ts`의 것을 그대로 옮김. `cleanRepoInput(repo: string, branch: string): { error: string } | { repo: string; branch: string } | null` — 빈 저장소면 null, 모양이 틀리면 지금 서버와 같은 문구.
- Produces (`src/lib/pbErrors.ts`): `pbErrorMessage(err: unknown): string` — status 0: `PocketBase에 연결하지 못했습니다. 터미널에서 pnpm pb를 실행했는지 확인하세요.`, 404: `이 프로젝트를 찾을 수 없거나 멤버가 아닙니다.`, 응답 메시지가 한글이면 그대로(훅 문구), 나머지: `저장하지 못했습니다. 잠시 뒤 다시 시도하세요.`
- Produces (`src/lib/projectsDb.ts`):
  - `interface Member { id: string; name: string; email: string }`
  - `interface PbProjectView extends ProjectView { owner: string; members: Member[]; sourceBranch?: string }` — `tests`는 `TestSummary[]`(`lastRun` 없음), `batch` 없음. 테스트에 `updatedByName?: string`.
  - `orderTests<T extends { id: string; createdAt: string }>(tests: T[], order: unknown): T[]` — `order`에 있는 순서대로, 없는 id는 건너뛰고, `order`에 없는 테스트는 `createdAt` 오름차순으로 뒤에. `order`가 배열이 아니면 전부 `createdAt` 순.
  - `createProjectsDb(pb: PocketBase)`가 아래를 돌려준다(앱은 `src/lib/pb.ts`의 `pb`로 만든 `db` 하나를 쓴다):
    `listProjects(): Promise<PbProjectView[]>`, `getProject(id: string): Promise<PbProjectView>`, `createProject(input: { name: string; url: string; sourceRepo?: string; sourceBranch?: string }): Promise<string>`, `updateProject(p: PbProjectView, patch: { name: string; url: string; sourceRepo: string; sourceBranch: string; setupSteps: Step[] }): Promise<{ retargeted: number }>`, `deleteProject(id: string): Promise<void>`, `addMember(pid: string, email: string): Promise<void>`, `removeMember(pid: string, userId: string): Promise<void>`, `saveTest(pid: string, input: { title: string; url: string; steps: Step[] }, testId?: string): Promise<string>`, `deleteTest(id: string): Promise<void>`, `reorderTests(p: PbProjectView, ids: string[]): Promise<void>`, `createExampleProject(): Promise<string>`.
  - 규칙: 만들기·고치기에는 항상 `createdBy`/`updatedBy`/`setupUpdatedBy`에 나 자신을 넣는다. `saveTest`가 새 테스트를 만들면 `testOrder`에 id를 덧붙인다. `updateProject`는 주소가 바뀌면 `retargetTests`(shared)로 바뀐 테스트만 `updatedBy`=나로 고치고, `setupSteps`가 바뀐 때만 `setupUpdatedBy`/`setupUpdatedAt`을 보낸다. `reorderTests`는 `reorderedTests`(shared)로 빠짐·중복을 검사하고 틀리면 `테스트 목록이 맞지 않습니다.`를 던진다.

- [ ] **Step 1: 실패하는 테스트** — `shared/validate.test.ts`(단계 0개·51개, 단계 오류 번호 문구, 공통 21개, 저장소 `owner/repo`·GitHub 주소·틀린 모양·`-x` 브랜치), `src/lib/pbErrors.test.ts`(상태 0, 404, 훅 한글 문구 그대로, 영어 400), `src/lib/projectsDb.test.ts`의 `orderTests`(그대로 / 지운 id 무시 / 없는 테스트 뒤에 / order가 null)
- [ ] **Step 2: 실패 확인** — `pnpm test shared/validate src/lib/pbErrors src/lib/projectsDb` → 모듈 없음
- [ ] **Step 3: 구현** — 위 Interfaces대로. `server/index.ts`는 옮긴 함수를 import만 하도록 바꾼다(동작 같음).
- [ ] **Step 4: 통합 테스트** — `pocketbase/projectsDb.test.ts`: `startTestPb()` + A·B 클라이언트로 `createProjectsDb`. 확인: 만들고 → `addMember` → B의 `listProjects`에 보임; B가 `saveTest` 두 번 → `getProject`의 `tests` 순서와 `updatedByName`; `reorderTests`가 테스트의 `updated`를 바꾸지 않음; A가 `updateProject`로 주소를 바꾸면 B가 만든 테스트 주소와 goto 값이 바뀌고 `updatedBy`=A(Review Focus 4); `reorderTests`에 빠진 목록 → 오류 문구; `createExampleProject` → 테스트 2개
- [ ] **Step 5: 통과 확인** — `pnpm test` 전체, `pnpm typecheck`, `pnpm lint`
- [ ] **Step 6: 커밋** — `git commit -m "PocketBase 프로젝트·테스트 데이터 모듈, 검사 함수와 예시를 shared로"`

---

### Task 4: 프로젝트 목록·만들기·설정·멤버 화면 (Claude)

**Files:**
- Create: `src/components/MembersPanel.tsx`
- Modify: `src/screens/Projects.tsx`, `src/components/ProjectSettingsForm.tsx`, `src/components/SourceField.tsx`, `src/lib/source.ts`, `src/screens/Signup.tsx`
- Delete: `src/lib/useSourceDirSuggestion.ts`(내 PC 폴더 칸이 없어져서 쓰는 곳이 없어짐)

**Interfaces:**
- Consumes: Task 3의 `db`, `PbProjectView`, `Member`, `pbErrorMessage`, `cleanRepoInput`, `cleanSetup`; `useAuthUser()`(1단계)
- Produces: `MembersPanel({ project, me, onChanged }: { project: PbProjectView; me: string; onChanged: () => void })`

- [ ] **Step 1: 가입** — `Signup.tsx`의 `create`에 `emailVisibility: true`.
- [ ] **Step 2: 소스 칸** — `SourceField`에서 로컬 폴더 선택과 자동 채우기를 없애고 GitHub 저장소·브랜치만. `SourceValue`는 `{ repo: string; branch: string }`, `sourceValue(p?: { sourceRepo?: …; sourceBranch?: string })`.
- [ ] **Step 3: 프로젝트 목록** — `db.listProjects()`, 만들기 `db.createProject()`(저장소 모양은 `cleanRepoInput`으로 먼저 검사), 예시 `db.createExampleProject()`. 비었을 때 문구(설계 §9): `아직 프로젝트가 없습니다. 새로 만들거나, 프로젝트 주인에게 이메일로 넣어 달라고 하세요.` 오류는 `pbErrorMessage`.
- [ ] **Step 4: 설정 폼** — 저장은 `db.updateProject()`. 주소를 바꿀 때 묻는 창은 그대로. 주인에게만 맨 아래 `프로젝트 지우기`: 확인 창 `「{이름}」과 테스트 {n}개를 지웁니다. 되돌릴 수 없습니다.` → `db.deleteProject()` → `/app`. (실행 기록 개수는 기록이 PocketBase로 오는 4단계에서 붙인다.)
- [ ] **Step 5: 멤버 패널** — 설정 패널 안. 멤버마다 이름(없으면 `이름 없음`)과 이메일, 주인에게 `주인` 표시. 주인에게만 이메일 칸 + `넣기` 버튼, 주인이 아닌 멤버 줄에 `빼기`. 넣기·빼기 뒤 `onChanged()`. 주인이 아닌 사람에게는 목록만.
- [ ] **Step 6: 검사** — `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- [ ] **Step 7: 커밋** — `git commit -m "프로젝트 목록·만들기·설정·멤버 화면을 PocketBase로"`

---

### Task 5: 프로젝트·테스트 화면 (Claude)

**Files:**
- Modify: `src/screens/Project.tsx`, `src/screens/NewTest.tsx`, `src/screens/TestDetail.tsx`

**Interfaces:**
- Consumes: Task 3의 `db.getProject`, `db.saveTest`, `db.deleteTest`, `db.reorderTests`, `cleanTest`, `pbErrorMessage`; Task 4의 `MembersPanel`(Project의 설정 패널 안)

- [ ] **Step 1: 프로젝트 화면** — 읽기는 `db.getProject(pid)`, 순서 바꾸기는 `db.reorderTests`. 전체 실행·멈추기·실행 상태 폴링 코드는 그대로 둔다(3단계에서 바뀜).
- [ ] **Step 2: 테스트 만들기·편집** — 읽기 `db.getProject`, 저장 전 `cleanTest`로 검사(오류 문구는 지금 서버와 같음) → `db.saveTest`. 단계 만들기(`/steps`)는 그대로 둔다.
- [ ] **Step 3: 테스트 상세** — 읽기 `db.getProject`, 지우기 `db.deleteTest`. 제목 아래에 `마지막 수정 {이름} · {날짜}`. 실행 기록(`/runs`)을 못 받아도 화면 전체를 오류로 바꾸지 않고 기록 칸만 비운다(Node 서버가 꺼져 있어도 테스트는 보이게).
- [ ] **Step 4: 검사** — `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- [ ] **Step 5: 커밋** — `git commit -m "프로젝트·테스트 화면을 PocketBase로"`

---

### Task 6: 문서와 실제 확인 (Claude)

**Files:**
- Modify: `README.md`(BOM·CRLF), `CLAUDE.md`(CRLF), `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md`(CRLF)

- [ ] **Step 1: 문서** — README·CLAUDE.md에 projects·tests·훅, `pocketbase/pb_hooks/`, 2단계 동안 실행 버튼이 안 되는 이유. 설계 문서 §7에 위 "설계와 달라지는 것" 다섯 가지와 날짜.
- [ ] **Step 2: 실제 화면 확인** — 띄우기 전에 알린다. `pnpm pb` + `pnpm dev`(5180이 차 있으면 다른 포트). 브라우저 창 3개(A·B·C 계정)로:
  1. A: 프로젝트 만들기 → 테스트 직접 만들기 2개 → 순서 바꾸기 → 새로 고쳐도 순서 유지
  2. A: B의 이메일(대문자 섞어서)로 넣기, 없는 이메일 → 안내 문구
  3. B: 목록에 보임 → 테스트 고치기 → 마지막 수정이 B → 멤버 빼기·지우기 버튼 없음
  4. C: 목록 비어 있음, A 프로젝트 주소를 직접 열면 "찾을 수 없거나 멤버가 아닙니다"
  5. A: 주소 바꾸기 → 테스트 주소 따라감 → B 빼기 → B 화면에서 다음 동작 시 안내 → 프로젝트 지우기
  6. PocketBase를 끄고 목록 열기 → 한국어 연결 안내
  7. 모든 단계에서 콘솔 오류 0
- [ ] **Step 3: 마무리 검사** — `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- [ ] **Step 4: 커밋** — `git commit -m "2단계 문서: 프로젝트·멤버·테스트"`. `dev`에 합치는 것은 사용자에게 묻는다.

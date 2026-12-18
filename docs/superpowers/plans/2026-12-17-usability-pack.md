# 사용자 친화성 10가지 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 설계 문서의 10개 항목(다운로드 목록, 저장 폴더 열기, 요약 복사, 전체 실행 알림, 단계 만들기 취소, 준비물 점검, 예시 프로젝트, 나갈 때 경고, 녹화 단축키, 기록 검색)을 웹판과 데스크톱 앱에 넣는다.

**Architecture:** 파일 저장·목록·열기·폴더 보기·도구 점검은 로컬 서버(`server/`, node:http)가 맡고, 화면(React)은 `/api`로 부른다. Windows 알림만 앱(Tauri) 기능을 쓰고 화면은 표준 `Notification` API로 부른다. 순수 로직(파일 이름, 요약 글, 키 판정, 검색, 알림 문구)은 함수로 떼어 vitest로 검사한다.

**Tech Stack:** React 19 + react-router 해시 라우터, Tailwind v4 토큰(`bg-panel`, `text-orbit` 등), Node 26 TypeScript 그대로 실행, vitest, oxlint, Tauri 2(`tauri-plugin-notification`).

**Spec:** `docs/superpowers/specs/2026-12-17-usability-pack-design.md`

## Global Constraints

- 사용자에게 보이는 글은 전부 한국어. "서버를 다시 시작" 문구는 쓰지 않는다.
- 서버는 요청에서 받은 경로를 열지 않는다. 열기는 내보내기 기록의 `file`과 `DATA_DIR`만.
- 웹판(`npm start`)과 앱 모두 동작. 플랫폼은 Windows만.
- 새 npm 의존성 없음. Rust 쪽은 `tauri-plugin-notification`만 추가.
- 커밋은 사용자가 요청할 때만 한다(사용자 규칙). 각 작업 끝의 "커밋" 단계는 건너뛰고 검사만 한다.
- 모든 작업 끝: `npm run -s typecheck`, `npx oxlint`(경고 0), `npx vitest run`(전부 통과).

## Review Focus

1. 내보낸 뒤 사용자가 파일을 지우거나 옮김 → 목록에 "삭제됨"으로 흐리게, "열기"·"폴더에서 보기"는 비활성(작업 2 테스트 `listExports marks missing files`).
2. 테스트 이름에 `\ / : * ? " < > |`나 아주 긴 글자 → 파일 이름이 안전하게 바뀌고 80자 안(작업 2 테스트 `exportFileName`).
3. 전체 실행이 "중지"로 끝남 → 알림 없음, 요약 복사에는 "중단됨 (실행 안 한 테스트 k개)"(작업 5·6 테스트).
4. 단계 만들기 취소 뒤 바로 다시 만들기 → 이전 `claude` 프로세스가 남지 않음(작업 7 테스트 `killOnAbort`).
5. 검색 칸이나 입력 칸에서 Space·화살표 → 녹화가 움직이지 않음(작업 10 테스트 `playerKey ignores inputs`).

---

### Task 1: 도구 점검과 상태 정보 (서버)

**Files:**
- Create: `server/tools.ts`, `server/tools.test.ts`
- Modify: `server/index.ts`(`ego` 상수 대신 `tools`), `server/ego.ts`(버전 읽기를 `tools.ts`로 옮기면 `egoVersion` 제거)

**Interfaces:**
- Produces: `type Tools = { ego: string | null; claude: string | null; git: string | null }`; `checkTools(): Promise<Tools>`; `refreshPath(): Promise<void>`(레지스트리에서 PATH를 다시 읽어 `process.env.PATH`에 씀); 순수 `mergePath(machine: string, user: string): string`; `firstLine(out: string): string | null`.
- `GET /api/status` → `{ ego: string | null, busy: boolean, tools: Tools, dataDir: string, batch: { id: string; projectId: string } | null }`(`ego`는 `tools.ego`와 같게 남김).
- `POST /api/status/recheck` → `refreshPath()` 후 `checkTools()`로 갱신, 위와 같은 모양 반환.

- [ ] **Step 1: 테스트** `mergePath('C:\\A;C:\\B', 'C:\\B;%USERPROFILE%\\x')`가 `'C:\\A;C:\\B;' + process.env.USERPROFILE + '\\x'`(중복 제거, `%VAR%` 펼침, 빈 항목 제거). `firstLine('ego-browser 0.6\nmore')` → `'ego-browser 0.6'`, `firstLine('  \n')` → `null`.
- [ ] **Step 2:** `npx vitest run server/tools.test.ts` → 실패 확인.
- [ ] **Step 3: 구현.** `checkTools`는 `execFile(cmd, ['--version'], { timeout: 15000, windowsHide: true })` 세 개를 동시에, stdout+stderr의 `firstLine`. `refreshPath`는 PowerShell `[Environment]::GetEnvironmentVariable('Path','Machine')`와 `'User'`를 읽어 `mergePath`. `index.ts`는 시작 시 `let tools = await checkTools()`, 실행 경로의 `if (!ego)`는 `if (!tools.ego)`.
- [ ] **Step 4:** 테스트 통과, 전체 검사.

### Task 2: 내보내기 저장·목록·열기 (서버)

**Files:**
- Create: `server/winshell.ts`, `server/exports.ts`, `server/exports.test.ts`
- Modify: `server/index.ts`

**Interfaces:**
- Produces(`winshell.ts`): `openPath(p: string): Promise<void>`(`explorer.exe p`), `revealPath(p: string): Promise<void>`(`explorer.exe /select,p`), `downloadsDir(): Promise<string>`(PowerShell `(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path`, 실패 시 `join(homedir(),'Downloads')`, 한 번만 계산). explorer.exe는 성공해도 종료 코드 1을 줄 수 있으니 종료 코드로 실패를 판단하지 않고 `error` 이벤트만 실패로 본다.
- Produces(`exports.ts`): `interface ExportRecord { id: string; runId: string; title: string; file: string; createdAt: string }`; `type ExportItem = ExportRecord & { missing: boolean; size: number }`; 순수 `exportFileName(title: string, runId: string): string`; 순수 `addRecord(list: ExportRecord[], rec: ExportRecord, max = 30): ExportRecord[]`(같은 `file`은 빼고 맨 앞에 넣고 max개로 자름); `saveExport(run: RunRecord): Promise<ExportItem>`; `listExports(): Promise<ExportItem[]>`; `findExport(id: string): ExportRecord | undefined`; `removeExport(id: string): Promise<void>`. 기록 파일 `join(DATA_DIR, 'exports.json')`, 저장 폴더 `join(await downloadsDir(), 'TestOrbit')`.
- 경로: `POST /api/runs/:id/export` → 201 `ExportItem`(실행 중이면 409, 기존 GET 경로는 지움), `GET /api/exports` → `ExportItem[]`, `POST /api/exports/:id/open`·`/reveal` → 200 `{}`(기록 없음 404, 파일 없음 410 `{ error: '파일이 없습니다. 지워졌거나 옮겨졌습니다.' }`), `DELETE /api/exports/:id` → 200, `POST /api/open-data-dir` → 200. `:id`는 `safeName` 검사.

- [ ] **Step 1: 테스트** `exportFileName('장바구니: 담기/확인?', '20261217-1')` → `'장바구니_ 담기_확인_-20261217-1.html'`; 120자 제목 → 결과 길이 ≤ 80+`-<runId>.html`; 빈 제목 → `'testorbit-<runId>.html'`. `addRecord`: 31번째를 넣으면 길이 30, 같은 file 재추가 시 하나만 남고 맨 앞. `listExports marks missing files`: 임시 `TESTORBIT_DATA` 폴더에 기록 2개(하나만 실제 파일) → `missing` 값 `[false, true]`.
- [ ] **Step 2:** 실패 확인.
- [ ] **Step 3: 구현** (위 시그니처). 파일 이름: 금지 문자 `[\\/:*?"<>|\u0000-\u001f]`를 `_`로, 앞뒤 공백·점 제거, 제목 80자 자름.
- [ ] **Step 4:** 테스트 통과, 전체 검사. 서버를 4319로 띄워 `curl -X POST .../api/runs/<id>/export` 후 다운로드\TestOrbit에 파일 생김 확인.

### Task 3: 다운로드 목록 화면

**Files:**
- Create: `src/components/Downloads.tsx`
- Modify: `src/components/AppLayout.tsx`(머리글 `ServerChip` 왼쪽에 넣기), `src/pages/Result.tsx`(내보내기 `<a>`를 버튼으로), `src/types.ts`(`ExportItem` 화면용 타입)

**Interfaces:**
- Consumes: Task 2 경로들.
- Produces: `export const EXPORTED_EVENT = 'testorbit:exported'`(detail: `ExportItem`); `Downloads()` 컴포넌트.

- [ ] **Step 1:** `Result.tsx` 버튼: 누르면 `api<ExportItem>(\`/runs/${id}/export\`, {})` → `window.dispatchEvent(new CustomEvent(EXPORTED_EVENT, { detail }))`; 진행 중 글자 "내보내는 중…", 실패 시 기존 오류 영역에 문구.
- [ ] **Step 2:** `Downloads.tsx`: 아이콘 버튼(`aria-label="다운로드"`, `aria-expanded`), 펼침 목록(`role="dialog"`, 오른쪽 위, 폭 360px, `bg-panel border-line rounded-[20px]`). 열 때 `GET /exports`. `EXPORTED_EVENT`를 받으면 목록을 열고 새 항목을 맨 위에 `border-orbit`로 강조. 항목: 제목, `toLocaleString('ko-KR')` 시각, KB 크기, "열기"·"폴더에서 보기" 버튼(missing이면 비활성 + "삭제됨"), × (`aria-label="목록에서 지우기"`). 바깥 클릭·Esc로 닫힘. 빈 목록 "내보낸 파일이 없습니다".
- [ ] **Step 3:** 전체 검사 + 빌드. 웹판을 Ego로 열어 내보내기 → 목록 자동 열림 → 열기·폴더 보기 요청이 200인지 확인(실제 창이 뜨는 것은 사용자 화면이라 요청 결과로 확인).

### Task 4: 준비물 카드와 설정 화면

**Files:**
- Create: `src/components/ToolsCard.tsx`
- Modify: `src/lib/api.ts`(`ServerStatus` 확장), `src/components/AppLayout.tsx`(노란 Ego 배너를 `ToolsCard`로 교체, 상태를 다시 읽는 `recheck` 전달), `src/pages/Settings.tsx`

**Interfaces:**
- Consumes: Task 1 `GET /status`, `POST /status/recheck`.
- Produces: `ServerStatus = { ego: string | null; busy: boolean; tools: Tools; dataDir: string; batch: { id: string; projectId: string } | null } | 'offline' | null`; `useServerStatus()`는 그대로.

- [ ] **Step 1: Ego 공식 설치 페이지 확인.** 웹 검색으로 ego lite(Citro Labs) 공식 다운로드 주소를 찾는다. 공식 출처가 아니면 링크 없이 "Ego 브라우저(ego lite)를 설치하세요".
- [ ] **Step 2:** `ToolsCard`: 하나라도 null이면 보임. 항목 문구 그대로: Ego "테스트 실행에 필요", Claude Code "AI 단계 만들기·실패 원인 찾기에 필요"(`https://claude.com/claude-code`), git "GitHub 소스 연결에 필요"(`https://git-scm.com/download/win`). "다시 확인" 버튼(진행 중 "확인하는 중…"). 링크는 새 창(`target="_blank" rel="noreferrer"`).
- [ ] **Step 3:** 설정: 세 도구 상태 행, "저장 위치" 설명을 `dataDir` 실제 경로(mono)로, "폴더 열기" 버튼(`POST /open-data-dir`).
- [ ] **Step 4:** 전체 검사 + 빌드. 서버를 PATH에서 git을 뺀 상태로 띄워 카드에 git만 "없음", 설정 경로 표시 확인.

### Task 5: 결과 요약 복사

**Files:**
- Create: `src/lib/summary.ts`, `src/lib/summary.test.ts`, `src/components/CopyButton.tsx`
- Modify: `src/pages/Result.tsx`, `src/pages/Project.tsx`(전체 실행 요약 영역)

**Interfaces:**
- Produces: `runSummaryText(run: RunRecord): string`; `batchSummaryText(projectName: string, batch: BatchRecord & { results: BatchResult[] }, titles: Record<string, string>): string`; `CopyButton({ text, label = '요약 복사' })`.

- [ ] **Step 1: 테스트.** 성공 실행 → 정확히 `'[TestOrbit] 남성 카테고리로 이동 — 성공\n단계 4/4 성공 · 걸린 시간 00:02 · http://localhost:5173'`. 실패 실행 → 셋째 줄 `'실패 단계: 3. 세일 카테고리 주소 확인 — 주소에 \'/category/sale\'가 들어 있지 않습니다.'`. 배치 done(성공 1, 실패 1) → 첫 줄 `'[TestOrbit] 이랜드몰 전체 실행 — 성공 1 / 실패 1'`, 다음 줄 `'실패: 배너의 세일 상품 보기로 세일 페이지 이동'`. 배치 stopped(testIds 3, results 1) → 첫 줄 끝 `' — 중단됨 (실행 안 한 테스트 2개)'`. 시간 표기는 기존 `formatClock` 사용.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현. `CopyButton`은 `navigator.clipboard.writeText` 뒤 1.5초 "복사됨".
- [ ] **Step 4:** 테스트 통과, 전체 검사.

### Task 6: 전체 실행 끝 알림

**Files:**
- Create: `src/lib/batchNotice.ts`, `src/lib/batchNotice.test.ts`, `src/lib/useBatchNotify.ts`, `src-tauri/capabilities/default.json`
- Modify: `src/components/AppLayout.tsx`, `src/pages/Project.tsx`(전체 실행 버튼에서 권한 요청), `src-tauri/Cargo.toml`, `src-tauri/src/main.rs`, `src-tauri/tauri.conf.json`

**Interfaces:**
- Consumes: Task 1 `status.batch`.
- Produces: `batchNotice(view: ProjectView, batchId: string): { title: string; body: string } | null`(그 batch가 `done`일 때만, 제목 `전체 실행 끝: <이름>`, 본문 `성공 n / 실패 m`); `useBatchNotify(status: ServerStatus, refresh: () => void)`.

- [ ] **Step 1: 테스트.** done → `{ title: '전체 실행 끝: 이랜드몰', body: '성공 1 / 실패 1' }`; stopped → `null`; 다른 batch id → `null`.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현. `useBatchNotify`: `status.batch`가 있으면 3초마다 `refresh()`; 이전 값에 batch가 있었고 지금 없으면 `GET /projects/<projectId>` → `batchNotice` → `Notification.permission === 'granted'`일 때 `new Notification(title, { body })`. 권한 요청은 전체 실행 버튼 클릭 때 `Notification.permission === 'default'`이면 `Notification.requestPermission()`.
- [ ] **Step 4: 앱.** `tauri-plugin-notification = "2"` 추가, `main.rs`에 `.plugin(tauri_plugin_notification::init())`. capabilities: `{"identifier":"default","windows":["main"],"remote":{"urls":["http://localhost:*"]},"permissions":["notification:default"]}`. 빌드 후 앱에서 표준 `Notification`이 Windows 알림으로 뜨는지 확인. 안 되면 `tauri.conf.json`에 `"withGlobalTauri": true`를 넣고 `window.__TAURI__`가 있을 때 `window.__TAURI__.core.invoke('plugin:notification|notify', { options: { title, body } })`로 보내는 분기를 `useBatchNotify`에 추가.
- [ ] **Step 5:** 테스트 통과, 전체 검사, `cargo clippy` 경고 없음.

### Task 7: 단계 만들기 경과 시간·취소

**Files:**
- Modify: `server/generate.ts`, `server/ego.ts`, `server/index.ts`(`POST /steps`), `src/pages/NewTest.tsx`
- Test: `server/generate.test.ts`(새로)

**Interfaces:**
- Produces: `killOnAbort(child: ChildProcess, signal?: AbortSignal): void`(이미 중단됐으면 바로 kill, 아니면 abort 때 kill, 종료되면 리스너 제거) in `server/ego.ts`; `askClaude(text, { ...기존, signal?: AbortSignal })`; `generateSteps(url, goal, signal?: AbortSignal)`.
- `POST /steps`: `AbortController`를 만들고 `res.on('close', () => { if (!res.writableEnded) ac.abort() })`.

- [ ] **Step 1: 테스트** `killOnAbort`: 가짜 child(`{ kill: vi.fn(), once/on/off EventEmitter }`) — abort 전 kill 0회, abort 뒤 1회; 이미 aborted된 신호면 즉시 1회; child `exit` 뒤 abort해도 0회.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현, `pageSnapshot`과 `askClaude`의 spawn에 연결.
- [ ] **Step 4: 화면.** 로딩 중 `0:42` 형식 경과 시간(1초마다), "취소" 버튼 → `AbortController.abort()`, 취소면 알림 문구 없이 원래 상태로. `api()`에 `signal` 인자를 더한다(`api<T>(path, body?, method?, signal?)`).
- [ ] **Step 5:** 테스트 통과, 전체 검사. 웹판에서 만들기 → 3초 뒤 취소 → `Get-Process claude`가 남지 않음.

### Task 8: 예시 프로젝트

**Files:**
- Create: `server/example.ts`, `server/example.test.ts`
- Modify: `server/index.ts`(`POST /projects/example`), `src/pages/Projects.tsx`(빈 화면 버튼)

**Interfaces:**
- Produces: `exampleProject(): { name: string; url: string; tests: { title: string; url: string; steps: Step[] }[] }`; 경로는 `createProject` + `createTest`로 만들고 201 `Project` 반환.

- [ ] **Step 1: 실제 단계 정하기.** Ego로 `https://ko.wikipedia.org`를 열어 검색 칸 선택자를 확인하고, "서울 문서 열기"(goto → fill 검색 칸 "서울" → press Enter → expectText "서울특별시")가 통과하는 선택자를 정한다. 두 번째 "없는 글자 찾기 (일부러 실패)"는 goto → expectText "이 글자는 없습니다".
- [ ] **Step 2: 테스트** `exampleProject()`의 모든 단계가 `stepError(step, url)`에서 `null`, 이름 `'예시: 위키백과'`, 테스트 2개.
- [ ] **Step 3:** 구현, 빈 화면에 "예시 프로젝트 만들기"(만든 뒤 `/app/projects/<id>`로 이동).
- [ ] **Step 4:** 테스트 통과, 전체 검사. 웹판에서 예시를 만들고 전체 실행 → 성공 1 / 실패 1.

### Task 9: 나갈 때 경고

**Files:**
- Modify: `src/pages/NewTest.tsx`

**Interfaces:**
- 새 이름 없음. `dirty = 지금 값(이름·내용·단계)이 처음 불러온 값과 다름 && !saving && !justSaved`.

- [ ] **Step 1:** `useBlocker(dirty)`가 `blocked`면 `confirm('저장하지 않은 내용이 있습니다. 나갈까요?')` → `proceed()`/`reset()`. `dirty`일 때 `beforeunload`에서 `preventDefault()`. 저장 성공 직후 이동은 막지 않는다.
- [ ] **Step 2:** 전체 검사. 웹판에서 내용 입력 → 사이드바 "실행 기록" → 확인 창, 취소하면 그대로, 저장 후 이동은 바로.

### Task 10: 녹화 단축키와 기록 검색

**Files:**
- Create: `src/lib/shortcuts.ts`, `src/lib/shortcuts.test.ts`
- Modify: `src/pages/Result.tsx`, `src/pages/History.tsx`

**Interfaces:**
- Produces: `playerKey(e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'> & { target: { tagName?: string; isContentEditable?: boolean } | null }): 'toggle' | 'back' | 'forward' | null`; `matchesQuery(run: Pick<RunSummary, 'title' | 'url'>, q: string): boolean`.

- [ ] **Step 1: 테스트** `playerKey`: `' '`→toggle, `ArrowLeft`→back, `ArrowRight`→forward, Ctrl+→ → null; `playerKey ignores inputs`: target tagName `INPUT`/`TEXTAREA`/`SELECT`/`BUTTON` 또는 contentEditable → null. `matchesQuery`: 대소문자 무시, 공백만인 q는 true, 주소 일부로도 맞음.
- [ ] **Step 2:** 실패 확인. **Step 3:** 구현. Result: `window` keydown에서 `playerKey` → toggle / `seek(max(0,t-5))` / `seek(min(total,t+5))`, `preventDefault()`. 재생 막대 아래 작게 "Space 재생 · ←/→ 5초". History: 필터 옆 검색 칸(`aria-label="실행 기록 검색"`, placeholder "테스트 이름이나 주소"), 결과 없으면 "검색 결과가 없습니다".
- [ ] **Step 4:** 테스트 통과, 전체 검사.

### Task 11: 마무리 확인

**Files:**
- Modify: `README.md`(새 기능 한 줄씩, 데스크톱 앱 절의 알림·다운로드 폴더)

- [ ] **Step 1:** 전체 검사 + `npm run -s build` + `cd src-tauri && cargo clippy --release`.
- [ ] **Step 2:** `pnpm app:build` → 사용자에게 알리고 앱을 닫은 뒤 `/S` 설치 → 앱 실행.
- [ ] **Step 3:** 설치한 앱에서: 다운로드 목록(내보내기·목록·열기 요청), 준비물 카드(정상 시 숨김), 예시 프로젝트 전체 실행과 Windows 알림, 단계 만들기 취소. 앱 창 조작이 백그라운드로 안 되는 것은 서버 요청과 웹판(Ego)으로 확인하고, 못 본 것은 보고에 적는다.

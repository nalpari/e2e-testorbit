# 공통 시작 단계 · 지난 실행 비교 · 단계 종류 · HTML 내보내기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로젝트 공통 시작 단계, 직전 전체 실행 대비 새로 깨짐/다시 됨, 단계 종류 3개(select·expectVisible·scroll), 실행 결과 HTML 내보내기를 넣는다.

**Architecture:** 공통 단계는 서버가 실행 시작 때 단계 목록 앞에 붙인다(실행기·기록 무변경). 비교는 서버 `view()`가 `prev`를 붙이고 판정은 `shared/project.ts`의 순수 함수. 내보내기는 서버가 HTML 문자열을 만든다(`server/report.ts`).

**Tech Stack:** Node 26(TS 직접 실행) node:http, React 19, Tailwind v4, vitest, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-16-setup-compare-steps-export-design.md`

## Global Constraints

- UI 글은 모두 한국어. 색은 기존 토큰(pass, fail, sun, mute, ink…)만.
- 공통 단계 최대 20개, id `setup-<id>`, 제목 접두 `[공통] `.
- expectVisible 기다림 5초(`EXPECT_TIMEOUT`). scroll 픽셀 값 1~10000.
- 커밋은 사용자가 요청할 때만(이 계획의 커밋 단계는 건너뛴다).
- 파일은 CRLF일 수 있다. 줄바꿈을 보존해 고친다.

## Review Focus

- 공통 단계가 없는 기존 프로젝트(`setupSteps` 없음): 실행·설정 저장이 예전과 같아야 한다 → Task 1 테스트 `withSetup`에 빈 경우.
- 공통 단계에 위험 낱말(구매 등): 단일·전체 실행 모두 확인을 요구해야 한다 → Task 1에서 서버 위험 검사를 `withSetup` 결과로 한다.
- 직전 묶음에 없던 테스트(새로 추가): 새로 깨짐/다시 됨 어디에도 안 세야 한다 → Task 2 테스트.
- 제목·로그에 `<script>` 같은 글자: 내보낸 HTML에서 이스케이프돼야 한다 → Task 4 테스트.
- 스크린샷 파일이 없는 단계: 내보내기가 실패하지 않고 그 단계만 그림 없이 → Task 4 테스트.

---

### Task 1: 공통 시작 단계

**Files:**
- Modify: `shared/project.ts` (`Project.setupSteps?: Step[]`, `withSetup`), `shared/project.test.ts`
- Modify: `server/projects.ts` (`runTest`가 `withSetup` 사용, `updateProject`에 `setupSteps`, 주소 변경 시 공통 goto도 retarget)
- Modify: `server/index.ts` (POST /projects/:id 의 `setupSteps` 검사, 위험 검사에 공통 단계 포함)
- Create: `src/components/StepEditor.tsx` (NewTest의 `StepEditor`·`fieldsFor`·`newStepId` 이동)
- Modify: `src/pages/NewTest.tsx`, `src/components/ProjectSettingsForm.tsx`, `src/pages/TestDetail.tsx`

**Interfaces:**
- Produces: `withSetup(setup: Step[] | undefined, steps: Step[]): Step[]` — setup 각 단계를 `{ ...s, id: 'setup-' + s.id, title: '[공통] ' + s.title }`로 앞에 붙인다.
- Produces: `StepEditor({ index, step, error, baseUrl?, onChange, onRemove })`, `newStepId(): string` from `src/components/StepEditor.tsx`.

- [ ] Step 1: 테스트 `withSetup`: (a) undefined/[] → steps 그대로, (b) setup 1개 + steps 1개 → 길이 2, 첫 id `setup-a`, 첫 title `[공통] 로그인`, 원본 setup 객체는 바뀌지 않음.
- [ ] Step 2: `pnpm test` 실패 확인 → 구현 → 통과.
- [ ] Step 3: 서버: `runTest`의 steps를 `withSetup(p.setupSteps, t.steps)`로. `run-all`·단일 실행 위험 검사도 같은 목록으로. POST /projects/:id: `setupSteps`가 배열이면 0~20개, 각 `stepError(s, project.url)` 검사(오류는 `공통 ${n}단계: ...`), `cleanTest`처럼 필드만 골라 저장. 빈 배열이면 필드 삭제. `updateProject`에서 주소가 바뀌면 `retargetTests([{ url: '', steps: p.setupSteps }] as TestCase[], …)`로 공통 goto도 바꾼다(반환값 무시).
- [ ] Step 4: UI: NewTest의 StepEditor를 컴포넌트로 옮긴다. 설정 폼에 "공통 시작 단계" 구역: 목록 + 단계 추가 + 안내 "모든 테스트 앞에 먼저 실행됩니다. 예: 로그인". 저장 시 함께 보낸다. 테스트 상세에 공통 단계가 있으면 "공통 시작 단계 N개가 먼저 실행됩니다." 한 줄.
- [ ] Step 5: typecheck·lint·test 통과.

### Task 2: 지난 실행과 비교

**Files:**
- Modify: `shared/project.ts` (`ProjectView.batch.results[]`에 `prev?: RunStatus`, `batchChanges`), `shared/project.test.ts`
- Modify: `server/projects.ts` (`view()`가 직전 묶음 결과로 `prev` 채움)
- Modify: `src/pages/Project.tsx` (요약에 새로 깨짐/다시 됨, 목록 표시)

**Interfaces:**
- Produces: `batchChanges(results: { testId: string; runId: string; status: RunStatus; prev?: RunStatus }[]): { broken: typeof results; fixed: typeof results }` — broken: prev `passed` & status `failed`; fixed: prev `failed` & status `passed`.

- [ ] Step 1: 테스트 `batchChanges`: passed→failed는 broken, failed→passed는 fixed, prev 없음·같은 상태·running은 둘 다 아님.
- [ ] Step 2: 실패 확인 → 구현 → 통과.
- [ ] Step 3: `view()`: 프로젝트 묶음 중 마지막이 `batch`, 그 앞이 `prevBatch`. 결과 만드는 부분을 함수로 빼서 둘 다 계산, `prev`를 testId로 붙인다.
- [ ] Step 4: 요약: broken 있으면 "새로 깨짐 N"(fail 테두리 칩, 각 테스트 링크), fixed 있으면 "다시 됨 N"(pass 글자). 목록: 실행 중이 아니고 테스트의 `lastRun.id`가 broken 결과의 runId면 제목 옆에 "새로 깨짐" 작은 표시.
- [ ] Step 5: typecheck·lint·test 통과.

### Task 3: 단계 종류 3개

**Files:**
- Modify: `shared/steps.ts` (`stepTypes`, `stepTypeLabels`, `stepError`, 주석), `server/executor.ts` (`EgoPage`에 `selectOption`, `hover`; `runStep` 분기), `server/executor.test.ts`, `server/generate.ts` (안내문), `src/components/StepEditor.tsx` (`fieldsFor`)

**Interfaces:**
- `stepTypes`에 `'select' | 'expectVisible' | 'scroll'` 추가. 라벨: `항목 고르기`, `보이는지 확인`, `스크롤`.
- 실행: select → `page.selectOption(target, value, { timeout })`; expectVisible → `waitForSelector(target, { state: 'visible', timeout: EXPECT_TIMEOUT })` 실패 시 `StepFailure('\'${target}\' 요소가 보이지 않습니다.', '요소가 보임', '보이지 않음 (5초 기다림)')`; scroll → target 있으면 `page.hover(target, { timeout, label })`(Ego가 화면 안으로 가져온다), 없으면 `evaluate((y) => window.scrollBy(0, y), Number(value))`.
- 검사: select는 target과 value 필요, expectVisible은 target 필요, scroll은 target 또는 1~10000 픽셀.

- [ ] Step 1: executor 테스트(기존 가짜 page 방식 따름): select가 selectOption을 target·value로 부름, expectVisible 시간 초과 시 expected/actual 있는 StepFailure, scroll 대상 없음 → scrollBy 값. steps 검사 테스트: select value 없음 → 오류, scroll 0 → 오류.
- [ ] Step 2: 실패 확인 → 구현 → 통과.
- [ ] Step 3: 생성 안내문 "정확히 이 10개만"과 세 줄 추가. 편집기 안내 문구.
- [ ] Step 4: typecheck·lint·test 통과.

### Task 4: 결과 HTML 내보내기

**Files:**
- Create: `server/report.ts`, `server/report.test.ts`
- Modify: `server/index.ts` (GET /api/runs/:id/export), `src/pages/Result.tsx` (링크)

**Interfaces:**
- Produces: `renderReport(run: RunRecord, shots: Record<string, string>): string` — shots는 스크린샷 파일 이름 → data URL. 순수 함수.
- Produces: `exportRun(run: RunRecord): Promise<string>` — 단계 스크린샷을 읽어(없으면 건너뜀) `renderReport` 호출.

- [ ] Step 1: 테스트: 제목 `<script>x</script>`가 `&lt;script&gt;`로 나옴, 단계 제목들이 모두 들어감, shots에 있는 단계만 `<img src="data:image/png;base64,`, 실패가 있으면 기대·실제 글자가 들어감.
- [ ] Step 2: 실패 확인 → 구현 → 통과. HTML은 `<!doctype html><html lang="ko">`, 자체 CSS(밝은 바탕), 결과·단계 표·실패·분석·로그·스크린샷.
- [ ] Step 3: 라우트: `parts[3] === 'export'` → `content-type: text/html; charset=utf-8`, `content-disposition: attachment; filename="testorbit-<id>.html"`. 실행 중이면 409.
- [ ] Step 4: 결과 화면 머리에 `<a href="/api/runs/<id>/export" download className={btn.secondary}>HTML로 내보내기</a>`.
- [ ] Step 5: typecheck·lint·test·build 통과.

### Task 5: 런타임 확인

- [ ] 서버(4318)와 화면을 띄워 Ego로: 공통 단계 저장 → 테스트 실행에 `[공통]` 단계가 먼저 보이고 성공, 전체 실행 두 번으로 새로 깨짐 표시, select/scroll/expectVisible 단계가 실제 페이지에서 동작, 내보낸 HTML이 열리고 스크린샷이 보임. 콘솔 오류 없음.

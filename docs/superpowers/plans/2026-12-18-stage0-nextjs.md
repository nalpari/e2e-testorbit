# 0단계: Next.js로 화면 옮기기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vite + react-router 화면을 Next.js 16.5.3(App Router)으로 옮긴다. 화면, 디자인, 동작은 그대로이고, 데이터는 지금의 Node 서버(:4317)에서 계속 받는다.

**Architecture:** Next는 화면만 맡고, `/api/*` 요청은 `next.config.ts`의 `rewrites`로 Node 서버에 그대로 넘긴다. 모든 화면은 브라우저에서만 그린다(루트 레이아웃의 `ClientOnly`). 지금 SPA와 같은 동작이고, `localStorage`나 `document`를 쓰는 화면 코드가 서버에서 깨지지 않는다. 지금 `src/pages/`의 화면 컴포넌트는 `src/screens/`로 옮겨 거의 그대로 쓴다. 주소별 `page.tsx`는 그 화면을 감싸기만 한다.

**Tech Stack:** Next.js 16.5.3(Turbopack), React 19.3, Tailwind v4(`@tailwindcss/postcss`), TypeScript 7.0.2, vitest 5, oxlint, pnpm

**Spec:** `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md` (§5 프런트엔드, §12의 0단계)

## Global Constraints

- Next.js는 `16.5.3`으로 정확히 고정한다(`^` 없이). App Router만 쓴다. Pages Router 폴더(`src/pages/`, `pages/`)를 남기지 않는다.
- 패키지 관리자는 pnpm. 의존성을 바꾸면 `pnpm-lock.yaml`도 함께 바뀐다. npm을 쓰거나 `package-lock.json`을 만들지 않는다.
- TypeScript는 `~7.0.2`를 유지한다. 2026-12-18 임시 폴더 시험에서 Next 16.5.3 + TS 7.0.2 빌드와 타입 검사, `.ts` 확장자 import가 모두 됐다.
- 화면 개발 서버 포트는 지금처럼 `5180`, Node 서버는 `4317`이다. `/api/*`는 `http://127.0.0.1:4317`로 넘긴다. 환경 변수 `API_ORIGIN`이 있으면 그 주소로 넘긴다.
- 사용자에게 보이는 글은 모두 한국어로 둔다. 문구, 디자인 토큰, 동작은 바꾸지 않는다.
- 파일마다 원래 줄바꿈(LF/CRLF)을 지킨다. `README.md`의 UTF-8 BOM도 지킨다.
- `react/only-export-components` 규칙은 유지한다. 공유 상수와 이벤트 이름은 `src/lib/*`에 둔다.
- `src-tauri/`는 건드리지 않는다. 이 단계부터 `pnpm app:build`는 동작하지 않는다(Tauri는 취소, 5단계에서 지움).
- PC에 서버나 브라우저를 띄우거나 끌 때는 먼저 사용자에게 알리고, 끌 때는 띄운 프로세스 번호로 끈다. Ego는 새 작업 공간 이름을 쓰고 `task.finish({ keep: [] })`로 끝낸다.
- 커밋은 사용자가 허락했을 때만 한다. 아래 "커밋" 단계는 허락받은 경우에만 실행한다.

## Review Focus

테스트로 잡히지 않지만 실제로 쓰다가 걸리기 쉬운 것들이다. 모두 Task 5의 실제 화면 확인에 항목으로 넣었다.

1. **새로 고침, 주소 직접 입력:** `/app/runs/<id>/result` 같은 동적 주소에서 F5를 누르거나 주소를 직접 쳐도 화면이 떠야 한다. 지금은 해시 주소라 늘 되던 것이다.
2. **저장 안 한 채 뒤로 가기:** 테스트 편집 중에 브라우저 뒤로 가기를 누르면 지금처럼 "저장하지 않은 내용이 있습니다. 나갈까요?"가 떠야 한다. 취소하면 그 자리에 남아야 한다.
3. **실행 화면 실시간:** 실행 화면의 SSE(`/api/runs/:id/events`)가 Next 전달을 거쳐도 끊기거나 몰려서 오면 안 된다. 시험에서는 0.5초 간격 그대로 왔다.
4. **글꼴과 디자인:** Pretendard, D2Coding, Geist, Sora 글꼴 파일과 Tailwind 토큰이 그대로 적용돼야 한다. 네트워크 404나 기본 글꼴로 바뀌면 안 된다.
5. **브라우저 전용 코드:** `localStorage`, `document.fullscreenEnabled`, `Notification`이 서버 렌더링에서 실행돼 오류가 나면 안 된다. 모든 화면을 `ClientOnly` 안에서 그리므로 막히지만, 콘솔과 서버 로그로 확인한다.

---

## 파일 구조

| 파일 | 할 일 |
| --- | --- |
| `src/lib/pageTitle.ts` (새로) | 주소 → 머리글 제목. 지금의 라우트 `handle.title`을 대신한다 |
| `src/lib/hashRoute.ts` (새로) | 예전 `#/app/...` 주소 → 새 주소 |
| `src/lib/leaveGuard.ts` (새로) | 링크 클릭이 "이 앱 안의 다른 화면으로 이동"인지 판단 |
| `src/lib/useLeaveGuard.ts` (새로) | 나갈 때 경고 훅(링크, 뒤로 가기, 새로 고침·닫기) |
| `src/lib/serverStatus.ts` (새로) | 서버 상태 Context와 `useServerStatus`. 지금 `api.ts`의 `useOutletContext`를 대신한다 |
| `src/components/ClientOnly.tsx` (새로) | 브라우저에서만 자식을 그린다 |
| `src/screens/*.tsx` | 지금 `src/pages/*.tsx`를 옮긴 것. react-router 대신 `next/link`, `next/navigation`을 쓴다 |
| `src/app/**` (새로) | 루트 레이아웃, 주소별 `page.tsx`, `/app` 레이아웃, `not-found.tsx` |
| `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts` (새로) | Next 설정(rewrites, redirects, tsconfig 경로), Tailwind, 테스트 설정 |
| 지움 | `index.html`, `src/main.tsx`, `vite.config.ts` |
| `server/index.ts` | `dist/` 화면 내보내기 코드 제거(Next가 화면을 맡음) |

---

### Task 1: 주소 관련 순수 함수 세 개

프레임워크와 상관없는 계산을 먼저 테스트와 함께 만든다. Task 2와 3이 이것을 쓴다.

**Files:**
- Create: `src/lib/pageTitle.ts`, `src/lib/hashRoute.ts`, `src/lib/leaveGuard.ts`
- Test: `src/lib/pageTitle.test.ts`, `src/lib/hashRoute.test.ts`, `src/lib/leaveGuard.test.ts`

**Interfaces:**
- Produces:
  - `pageTitle(pathname: string): string`
  - `hashRoute(hash: string): string | null`
  - `interface NavClick { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean; href: string | null; target: string; download: boolean }`
  - `isInAppNav(click: NavClick, current: string): boolean`. `current`는 지금 주소 전체(`location.href`)

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/pageTitle.test.ts`
```ts
import { describe, expect, it } from 'vitest'
import { pageTitle } from './pageTitle'

describe('pageTitle', () => {
  it.each([
    ['/app', '프로젝트'],
    ['/app/projects/p1', '프로젝트'],
    ['/app/projects/p1/tests/new', '새 테스트'],
    ['/app/projects/p1/tests/t1', '테스트'],
    ['/app/projects/p1/tests/t1/edit', '테스트 편집'],
    ['/app/runs/r1/live', '실행 화면'],
    ['/app/runs/r1/result', '실행 결과'],
    ['/app/history', '실행 기록'],
    ['/app/settings', '설정'],
    ['/app/settings/', '설정'],
    ['/app/unknown', ''],
  ])('%s → %s', (path, title) => expect(pageTitle(path)).toBe(title))
})
```

`src/lib/hashRoute.test.ts`
```ts
import { describe, expect, it } from 'vitest'
import { hashRoute } from './hashRoute'

describe('hashRoute', () => {
  it('예전 해시 주소를 새 주소로 바꾼다', () => {
    expect(hashRoute('#/app/runs/r1/result')).toBe('/app/runs/r1/result')
    expect(hashRoute('#/app')).toBe('/app')
  })
  it('해시 주소가 아니면 null', () => {
    expect(hashRoute('')).toBeNull()
    expect(hashRoute('#main')).toBeNull()
    expect(hashRoute('#/')).toBeNull()
  })
})
```

`src/lib/leaveGuard.test.ts`
```ts
import { describe, expect, it } from 'vitest'
import { isInAppNav, type NavClick } from './leaveGuard'

const here = 'http://localhost:5180/app/projects/p1/tests/t1/edit'
const click = (over: Partial<NavClick> = {}): NavClick => ({
  button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
  defaultPrevented: false, href: 'http://localhost:5180/app/history', target: '', download: false, ...over,
})

describe('isInAppNav', () => {
  it('같은 앱의 다른 화면으로 가는 왼쪽 클릭이면 true', () => {
    expect(isInAppNav(click(), here)).toBe(true)
    expect(isInAppNav(click({ target: '_self' }), here)).toBe(true)
  })
  it('새 탭, 다른 사이트, 다운로드, 보조 키, 이미 막힌 클릭은 false', () => {
    expect(isInAppNav(click({ target: '_blank' }), here)).toBe(false)
    expect(isInAppNav(click({ href: 'https://example.com/' }), here)).toBe(false)
    expect(isInAppNav(click({ download: true }), here)).toBe(false)
    expect(isInAppNav(click({ ctrlKey: true }), here)).toBe(false)
    expect(isInAppNav(click({ button: 1 }), here)).toBe(false)
    expect(isInAppNav(click({ defaultPrevented: true }), here)).toBe(false)
    expect(isInAppNav(click({ href: null }), here)).toBe(false)
  })
  it('지금 화면과 같은 주소(해시만 다른 경우 포함)면 false', () => {
    expect(isInAppNav(click({ href: here }), here)).toBe(false)
    expect(isInAppNav(click({ href: `${here}#main` }), here)).toBe(false)
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `pnpm vitest run src/lib/pageTitle.test.ts src/lib/hashRoute.test.ts src/lib/leaveGuard.test.ts`
Expected: FAIL (모듈을 찾을 수 없음)

- [ ] **Step 3: 구현**
- `pageTitle`: 끝의 `/`를 떼고 정규식 표 하나로 찾는다. 위 테스트의 9개 주소 모양이 지금 `src/main.tsx`의 `handle.title`과 같다.
- `hashRoute`: `#/`로 시작하고 그 뒤가 비어 있지 않으면 `#`를 뗀 값, 아니면 `null`.
- `isInAppNav`: `new URL(href, current)`의 origin이 `current`와 같고, 해시를 뺀 주소가 다르고, `button === 0`, 보조 키 없음, `target`이 `''` 또는 `_self`, `download` 아님, `defaultPrevented` 아님일 때만 true.

- [ ] **Step 4: 통과 확인**

Run: `pnpm vitest run src/lib/pageTitle.test.ts src/lib/hashRoute.test.ts src/lib/leaveGuard.test.ts`
Expected: PASS. 이어서 `pnpm lint`(경고 0), `pnpm typecheck` 통과.

- [ ] **Step 5: 커밋 (허락받은 경우)**
```bash
git add src/lib/pageTitle.ts src/lib/hashRoute.ts src/lib/leaveGuard.ts src/lib/*.test.ts
git commit -m "주소 제목, 예전 해시 주소, 앱 안 이동 판단 함수 추가"
```

---

### Task 2: Vite + react-router를 Next.js로 바꾸기

한 번에 바꿔야 빌드가 서는 묶음이다. 끝나면 `pnpm build`가 통과하고 모든 화면이 Next 주소로 뜬다. 나갈 때 경고는 이 작업에서 잠깐 `beforeunload`만 남고, Task 3에서 다시 채운다.

**Files:**
- Modify: `package.json`, `tsconfig.app.json`, `tsconfig.node.json`, `.oxlintrc.json`, `.gitignore`
- Create: `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`
- Delete: `index.html`, `src/main.tsx`, `vite.config.ts`
- Move: `src/pages/*.tsx` → `src/screens/*.tsx` (`git mv`)
- Create: `src/components/ClientOnly.tsx`, `src/lib/serverStatus.ts`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/not-found.tsx`, `src/app/app/layout.tsx`, `src/app/app/**/page.tsx` (아래 표)
- Modify: `src/lib/api.ts`, `src/lib/useRunTest.ts`, `src/components/AppLayout.tsx`, `src/components/FailureAnalysis.tsx`, `src/components/RunCrumb.tsx`, `src/screens/*.tsx`

**Interfaces:**
- Consumes: Task 1의 `pageTitle`, `hashRoute`
- Produces:
  - `ServerStatusContext: React.Context<ServerStatus>`, `useServerStatus(): ServerStatus` (`src/lib/serverStatus.ts`). `ServerStatus` 타입은 `api.ts`에 그대로 둔다.
  - `ClientOnly({ children }: { children: React.ReactNode })`

- [ ] **Step 1: 의존성 바꾸기**
```bash
pnpm add next@16.5.3 --save-exact
pnpm add -D @tailwindcss/postcss@^4.3.5 postcss
pnpm remove react-router @vitejs/plugin-react @tailwindcss/vite
```
`vite`는 지우지 않는다. vitest 5.1.2의 peer 의존성이다.

`package.json` scripts:
| 스크립트 | 값 |
| --- | --- |
| `dev` | `next dev -p 5180` |
| `build` | `tsc -b && next build` |
| `start` | `next start -p 5180` |
| `server`, `typecheck`, `lint`, `test`, `app:node`, `app:build` | 그대로 |
| `preview` | 지움 |

- [ ] **Step 2: 설정 파일**
- `next.config.ts`
  - `rewrites`: `/api/:path*` → `${process.env.API_ORIGIN ?? 'http://127.0.0.1:4317'}/api/:path*`
  - `redirects`: `/app/new` → `/app` (`permanent: false`). 지금 라우트의 `<Navigate to="/app">`를 대신한다.
  - `typescript.tsconfigPath`: `'tsconfig.app.json'`. 루트 `tsconfig.json`은 references만 가진 묶음 파일이라 Next가 고쳐 쓰지 못하게 한다.
- `postcss.config.mjs`: `{ plugins: { '@tailwindcss/postcss': {} } }`
- `vitest.config.ts`: 지금 `vite.config.ts`의 `test.exclude`를 그대로 옮기고 `'.next/**'`를 더한다. 주석 두 줄도 옮긴다.
- `tsconfig.app.json`
  - `types`에서 `vite/client`를 뺀다.
  - `"plugins": [{ "name": "next" }]`, `"isolatedModules": true`, `"jsx": "react-jsx"`를 넣는다.
  - `include`에 `next-env.d.ts`, `.next/types/**/*.ts`를 더한다.
  - `next build`가 이 파일에 무엇을 더 써 넣으면, 그 변경을 그대로 둔다.
- `tsconfig.node.json`: `include`를 `["next.config.ts", "vitest.config.ts"]`로 바꾼다.
- `.oxlintrc.json`: `only-export-components` 옵션에 `"allowExportNames": ["metadata", "viewport"]`를 더한다.
- `.gitignore`(CRLF): `/.next/`, `next-env.d.ts`를 더한다.

- [ ] **Step 3: 화면 폴더 옮기기**

`git mv src/pages src/screens`. Next는 `src/pages/`를 Pages Router로 읽기 때문에 이름을 반드시 바꾼다. 다른 파일의 `../pages/` import도 고친다.

- [ ] **Step 4: 공용 부품**
- `src/components/ClientOnly.tsx` (`'use client'`): `useSyncExternalStore`로 서버에서는 `false`, 브라우저에서는 `true`를 받아, true일 때만 `children`을 그린다.
- `src/lib/serverStatus.ts`: `createContext<ServerStatus>(null)`와 `useServerStatus = () => useContext(ServerStatusContext)`. `api.ts`의 `useServerStatus`와 `react-router` import는 지운다. 이것을 쓰던 `Project`, `Settings`, `TestDetail`은 import 경로만 바꾼다.

- [ ] **Step 5: 주소 파일 만들기**

`src/app/layout.tsx` (서버 컴포넌트):
- `src/main.tsx` 위쪽의 글꼴 CSS 6개와 `../index.css` import를 옮긴다. 주석도 함께 옮긴다.
- `metadata`: `index.html`의 title, description, og 3개를 옮긴다. `page-type`, `site-kind`는 `metadata.other`로 옮긴다. favicon은 `/favicon.svg`.
- `viewport`: `themeColor: '#111214'`.
- `<html lang="ko" data-type="software">`, `<body style={{ background: '#111214', color: '#dfe1e5' }}>`.
- `<head>`에 `index.html`의 `m-enter` 인라인 스크립트를 `dangerouslySetInnerHTML`로 그대로 넣는다.
- `body` 안은 `<ClientOnly>{children}</ClientOnly>`.

`src/app/app/layout.tsx` (`'use client'`): `<AppLayout>{children}</AppLayout>`.

`src/app/not-found.tsx` (`'use client'`): 처음 그릴 때 `router.replace('/')`. 지금의 `path: '*'` → `/`와 같은 동작이다.

주소별 `page.tsx`. 모두 `'use client'`로 시작하고 화면 하나만 그린다.

| 파일 | 그리는 화면 |
| --- | --- |
| `src/app/page.tsx` | `Landing` |
| `src/app/app/page.tsx` | `Projects` |
| `src/app/app/projects/[pid]/page.tsx` | `Project` |
| `src/app/app/projects/[pid]/tests/new/page.tsx` | `NewTest` |
| `src/app/app/projects/[pid]/tests/[tid]/page.tsx` | `TestDetail` |
| `src/app/app/projects/[pid]/tests/[tid]/edit/page.tsx` | `NewTest` |
| `src/app/app/runs/[id]/live/page.tsx` | `LiveRun` |
| `src/app/app/runs/[id]/result/page.tsx` | `Result` |
| `src/app/app/history/page.tsx` | `History` |
| `src/app/app/settings/page.tsx` | `Settings` |

- [ ] **Step 6: react-router 호출 바꾸기**

| 지금 | 바꿀 것 |
| --- | --- |
| `import { Link } from 'react-router'`, `<Link to=…>` | `import Link from 'next/link'`, `<Link href=…>` |
| `NavLink` (AppLayout) | `Link`. 활성 여부는 이미 `item.match(pathname)`으로 계산하므로, 함수 children을 그냥 children으로 바꾼다 |
| `useNavigate()` / `navigate(x)` | `useRouter()` / `router.push(x)` (`next/navigation`) |
| `useParams()` | `useParams<{ pid: string; tid?: string }>()` 처럼 화면마다 키를 적는다(`next/navigation`) |
| `useLocation().pathname` | `usePathname()` |
| `useMatches()` + `handle.title` | `pageTitle(usePathname())` |
| `<Outlet context={status} />` | `<ServerStatusContext value={status}>{children}</ServerStatusContext>`. `AppLayout`은 `children`을 props로 받는다 |
| `useBlocker` (NewTest) | 이 작업에서는 `useBlocker`와 그 `useEffect`만 지운다. `beforeunload` 코드는 남긴다. Task 3이 대신할 훅을 넣는다 |

추가로 바꿀 것:
- `Landing`: 마운트될 때 `hashRoute(location.hash)`가 값을 주면 `router.replace(그 값)`. 건너뛰기 링크 주석의 "해시 라우터라"는 사실과 달라지므로 "주소에 #main을 남기지 않고"로 고친다.
- `AppLayout`의 서버 연결 실패 안내 `npm run server`를 `pnpm server`로 고친다. pnpm 전환 때 빠뜨린 것이다.
- `src/lib/api.ts` 위쪽 주석 "개발 중에는 vite가 /api 를 서버로 넘긴다"를 "Next가 /api 를 서버로 넘긴다"로 고친다.

- [ ] **Step 7: 지우기**

`git rm index.html src/main.tsx vite.config.ts`. `dist/`는 git에 없으니 폴더만 지운다(빌드 결과물).

- [ ] **Step 8: 확인**

Run: `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
Expected:
- 모두 통과하고 lint 경고는 0이다.
- 테스트는 지금 81개 + Task 1의 새 테스트.
- `next build` 출력의 Route 표에 위 10개 주소와 `/_not-found`가 보인다.
- `react-router`를 검색하면 `src/`에 아무것도 나오지 않는다.

- [ ] **Step 9: 커밋 (허락받은 경우)**
```bash
git add -A
git commit -m "화면을 Next.js 16.5.3 App Router로 옮기기: Vite·react-router 제거, /api는 Node 서버로 전달"
```

---

### Task 3: 나갈 때 경고 되살리기

**Files:**
- Create: `src/lib/useLeaveGuard.ts`
- Modify: `src/screens/NewTest.tsx`

**Interfaces:**
- Consumes: Task 1의 `isInAppNav`, `NavClick`
- Produces: `useLeaveGuard(active: boolean, message: string): void`

- [ ] **Step 1: `useLeaveGuard` 구현**

`active`가 true인 동안 세 가지를 막는다.

1. **링크 클릭:** `document`에 capture 단계 `click` 리스너를 단다.
   - 클릭한 곳에서 가장 가까운 `a[href]`를 찾아 `NavClick`을 만든다.
   - `isInAppNav(click, location.href)`가 true이고 `confirm(message)`가 false면 `preventDefault()`와 `stopPropagation()`을 부른다. capture 단계라서 Next `Link`의 이동보다 먼저 막힌다.
2. **새로 고침, 탭 닫기:** `beforeunload`에서 `preventDefault()`. NewTest에 있던 코드를 이 훅으로 옮긴다.
3. **뒤로·앞으로 가기:** 이 단계의 알고리즘은 아래와 같다.
   - `active`가 true가 되면 `history.pushState(history.state, '', location.href)`로 같은 주소의 칸을 하나 더 쌓는다.
   - `popstate`가 오면 `confirm(message)`를 묻는다.
   - 확인이면 리스너를 떼고 `history.back()`을 한 번 더 불러 실제로 나간다.
   - 취소면 `history.pushState(history.state, '', location.href)`로 칸을 다시 쌓아 그 자리에 남는다.
   - `history.state`를 그대로 복사하므로 Next 라우터가 같은 화면으로 인식한다.
4. `active`가 false가 되거나 화면을 떠나면 리스너를 모두 뗀다. 쌓아 둔 칸은 되돌리지 않는다. 뒤로 가기 한 번이 같은 화면에 머무는 것은 받아들인다.

- [ ] **Step 2: NewTest에 연결**

`useLeaveGuard(dirty && !justSaved.current, '저장하지 않은 내용이 있습니다. 나갈까요?')`. Task 2에서 남겨 둔 `beforeunload` `useEffect`는 지운다. 저장 직후의 `router.push`는 지금처럼 `justSaved`로 막지 않는다.

`justSaved`는 ref라서 값이 바뀌어도 다시 그리지 않는다. 그래서 저장 직후 `router.push` 전에 `active`가 false가 되어야 한다. 지금 코드는 저장 중 `saving`이 true라 `dirty`가 false가 되므로 그대로 맞는다. 다르게 동작하면 그 순서를 맞춘다.

- [ ] **Step 3: 확인**

Run: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` (모두 통과, lint 경고 0)

실제 동작은 Task 5에서 링크, 뒤로 가기, 새로 고침 세 가지로 확인한다.

- [ ] **Step 4: 커밋 (허락받은 경우)**
```bash
git add src/lib/useLeaveGuard.ts src/screens/NewTest.tsx
git commit -m "나갈 때 경고를 Next용 훅으로 되살리기: 링크·뒤로 가기·새로 고침"
```

---

### Task 4: Node 서버의 화면 내보내기 정리와 문서

**Files:**
- Modify: `server/index.ts`, `README.md`(BOM), `CLAUDE.md`

- [ ] **Step 1: 서버 정리**

`server/index.ts`에서 `DIST` 상수와 `parts[0] !== 'api'` 분기 안의 `dist` 파일 보내기를 지운다. 대신 `/api`, `/internal`이 아닌 요청에는 `json(res, 404, { error: '화면은 Next(pnpm dev 또는 pnpm start)가 띄웁니다.' })`를 돌려준다. 이 변경으로 쓰이지 않게 된 import(`sendFile`, `safeName` 등)가 있으면 함께 지운다. 다른 곳에서 쓰면 남긴다.

- [ ] **Step 2: 문서**
- `README.md`, `CLAUDE.md`의 명령 표와 설명을 바꾼다.
  - `pnpm dev`: Next 개발 서버 :5180. `/api`를 :4317로 넘긴다.
  - `pnpm build`: `tsc -b && next build`.
  - `pnpm start`: Next 서버 :5180. 빌드가 먼저 필요하고, `pnpm server`도 따로 띄워야 한다.
  - `API_ORIGIN`: 다른 포트의 Node 서버를 쓸 때.
- CLAUDE.md Architecture의 UI 설명을 바꾼다.
  - "react-router `createHashRouter`(`#/app/...`)" → "Next.js App Router(`src/app/`, 주소 `/app/...`), 화면 컴포넌트는 `src/screens/`, 모두 `ClientOnly`로 브라우저에서만 그림"
  - Vite proxy 설명 → Next rewrites
  - `vitest`의 제외 폴더에 `.next/**` 추가
- Tauri 관련 문단에는 "0단계부터 동작하지 않음, 5단계에서 삭제 예정" 한 줄만 더한다.

- [ ] **Step 3: 확인**

Run: `pnpm typecheck`, `pnpm lint`, `pnpm test`

이어서 서버 확인을 한다. 사용자에게 먼저 알린 뒤 `PORT=4399 pnpm server`를 띄우고, 두 가지를 본다.
- `curl -s http://127.0.0.1:4399/api/status` → 200
- `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:4399/` → 404

확인 후 그 프로세스 번호로 끈다.

- [ ] **Step 4: 커밋 (허락받은 경우)**
```bash
git add server/index.ts README.md CLAUDE.md
git commit -m "Node 서버의 dist 화면 내보내기 제거, README·CLAUDE.md를 Next 기준으로 갱신"
```

---

### Task 5: 실제 화면에서 지금 기능 전부 확인

**Files:** 없음 (확인만. 문제가 나오면 그 원인 파일을 고치고 해당 Task의 확인을 다시 돌린다)

- [ ] **Step 1: 띄우기**

사용자에게 띄울 것과 포트를 먼저 알린다. 사용자가 4317에 쓰는 서버를 건드리지 않도록, 확인용 Node 서버는 `PORT=4399`로 띄운다.

1. `PORT=4399 pnpm server`
2. `API_ORIGIN=http://127.0.0.1:4399 pnpm build`
3. `API_ORIGIN=http://127.0.0.1:4399 pnpm start` (rewrites는 빌드할 때 정해지므로 build와 start 모두에 준다)

- [ ] **Step 2: Ego로 화면 확인**

Ego 새 작업 공간(예: `testorbit-stage0-check`)에서 `http://localhost:5180`을 연다. 아래를 하나씩 해 보고, 화면마다 콘솔 오류가 없는지 본다.

| 확인 | 기대 |
| --- | --- |
| 소개 페이지 `/` | 디자인·글꼴 그대로, "본문으로 건너뛰기" 동작, 앱으로 가는 버튼 |
| `/#/app/history` 열기 | `/app/history`로 바뀐다 |
| `/app/new`, `/없는주소` | 각각 `/app`, `/`로 간다 |
| 예시 프로젝트 만들기 → 프로젝트 화면 | 머리글 제목 "프로젝트", 왼쪽 메뉴 활성 표시 |
| 새 테스트 → 단계 만들기(Claude) → 경과 시간 → 취소 | 지금과 같다 |
| 단계 만들기 완료 → 저장 | 저장 직후 이동에 경고가 없다 |
| 편집 중 왼쪽 메뉴 클릭 / 뒤로 가기 / 새로 고침 | 세 경우 모두 경고. 취소하면 그 자리, 확인하면 이동 |
| 테스트 실행 → 실행 화면 | 화면이 실시간으로 바뀐다(SSE) |
| 결과 화면 | 녹화 재생, 속도 조절, Space·좌우 화살표, 요약 복사, HTML 내보내기와 다운로드 목록 |
| 실패 테스트 → 원인 찾기 | 지금과 같다 |
| 전체 실행 → 끝 알림 → 직전 비교 | 지금과 같다 |
| 실행 기록 검색 | 지금과 같다 |
| 설정, 준비물 카드 "다시 확인" | 지금과 같다 |
| 결과 화면과 테스트 편집 화면에서 F5 | 같은 화면이 다시 뜬다 |
| 개발자 도구 네트워크 | 글꼴·CSS 404 없음 |

- [ ] **Step 3: 개발 서버도 확인**

`pnpm start`를 끄고 `API_ORIGIN=http://127.0.0.1:4399 pnpm dev`로 띄운다. `/app`과 실행 화면 하나를 열어 콘솔 오류가 없는지 본다.

- [ ] **Step 4: 정리**
- Ego 작업 공간은 `task.finish({ keep: [] })`로 끝낸다.
- 띄운 Node 서버와 Next 서버를 각각 프로세스 번호로 끄고, 4399와 5180 포트가 닫혔는지 확인한다.
- 확인 중 만든 예시 프로젝트와 실행 기록은 `data/`에 남는다. 지울지 사용자에게 묻는다.

- [ ] **Step 5: 보고**

확인한 항목과 결과, 확인하지 못한 항목(예: Claude 응답이 늦어 끝까지 못 본 것)을 사용자에게 알리고 업무일지에 적는다.

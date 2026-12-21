# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

TestOrbit: you describe a web flow in Korean, Claude Code (`claude -p`) turns it into test steps, and the **Ego browser** (`ego-browser` CLI) runs them. A Next.js (App Router) UI talks to a local Node server on the same PC, and sign-up/login, projects, tests and members go to PocketBase 0.43.1. AI step generation, single test runs and batch runs go through PocketBase jobs to the per-PC runner (`pnpm runner`, `runner/`); run records, recorded frames and batches live in PocketBase (`runs`, `frames`, `batches`) and members watch them live (stage 3-3 of the web + PocketBase migration; stage 3 is split into 3-1 generate, 3-2 run + live/result screens, 3-3 batch/stop, 3-4 analyze + removing the Node server). Failure analysis, the history screen and HTML export still call the Node server, which does not know PocketBase projects, so they fail; that is accepted until 3-4/stage 4. The Windows desktop app (Tauri) is cancelled: it no longer builds since the Next migration, and `src-tauri/` is deleted in stage 5 of the web + PocketBase migration (`docs/superpowers/specs/2026-12-17-web-pocketbase-design.md`). All user-facing text is Korean. The target platform is Windows only: the server calls PowerShell, `explorer.exe` and `taskkill`.

## Commands

The package manager is pnpm (`packageManager` in `package.json`). `pnpm-lock.yaml` is the lockfile; commit it with dependency changes. Don't use npm or add `package-lock.json`. In Windows PowerShell, use `pnpm.cmd` if script execution is blocked. `pnpm-workspace.yaml` lists packages exempted from pnpm's minimum-release-age check; pnpm added `next@16.5.3` and its `@next/*` packages there because they were a day old when installed.

| Task | Command |
| --- | --- |
| Install dependencies | `pnpm install` |
| Download PocketBase 0.43.1 into `pocketbase/pocketbase.exe` (sha256-checked, skips if present) | `pnpm pb:get` |
| Runner on this PC: logs in to PocketBase once (token only, in `%APPDATA%\TestOrbit\runner.json`; `TESTORBIT_RUNNER_CONFIG` overrides the path), reports status every 20 s, takes my jobs one at a time | `pnpm runner` |
| PocketBase on 127.0.0.1:8090 (data `pocketbase/pb_data`, applies `pocketbase/pb_migrations` on start, loads `pocketbase/pb_hooks`) | `pnpm pb` |
| Typecheck, then build the UI with Next (`.next/`) | `pnpm build` |
| Serve the built UI on :5180 (needs `pnpm build` first, and `pnpm server` for the API) | `pnpm start` |
| Server only (Node runs the `.ts` files directly, no build step) | `pnpm server` (`PORT=4319 node server/index.ts` for another port) |
| UI dev server :5180 (Next rewrites `/api` to :4317; set `API_ORIGIN=http://127.0.0.1:4319` for another server port, also at build time for `pnpm start`) | `pnpm dev` |
| Typecheck (UI and server projects) | `pnpm typecheck` |
| Lint (oxlint, should print no warnings) | `pnpm lint` |
| All tests | `pnpm test` |
| One test file / one test | `pnpm vitest run server/exports.test.ts` / `pnpm vitest run -t "exportFileName"` |
| Build the desktop installer (broken since the Next migration) | `pnpm app:build` → `src-tauri/target/release/bundle/nsis/TestOrbit_<ver>_x64-setup.exe` |
| Rust lint | `cd src-tauri && cargo clippy --release` |

- Vitest (`vitest.config.ts`) skips `data/**` (cloned repos), `src-tauri/**` (the build copies `server/` into `target/`) and `.next/**`.
- oxlint skips `site/assets/**`.
- `pocketbase/*.test.ts` (users, projects, members, projectsDb) start their own PocketBase in a temp dir on a free port (`pocketbase/testServer.ts`, with migrations and hooks) and need `pocketbase.exe`; they never touch `pocketbase/pb_data`. Add a permission test whenever a collection rule or hook changes.
- Node 23.6+ is required (TypeScript type stripping). Imports use explicit `.ts` extensions.

## Architecture

**Three code roots share types through `shared/`.** `src/` is the React 19 UI on Next.js 16.5.3 App Router: routes are `src/app/**/page.tsx` (paths `/app/...`), each a thin `'use client'` wrapper around a screen in `src/screens/`. The root layout wraps everything in `ClientOnly`, so screens render only in the browser (they use `localStorage`, `document` directly). Never create `src/pages/`: Next reads it as the Pages Router. Old `#/app/...` links are redirected by the landing screen (`src/lib/hashRoute.ts`). Next has no route blocker, so the unsaved-changes prompt is `src/lib/useLeaveGuard.ts`. Tailwind v4 (via `@tailwindcss/postcss`) tokens are declared in `src/index.css` `@theme`. `next.config.ts` points Next at `tsconfig.app.json` (the root `tsconfig.json` only holds references). `server/` is a plain `node:http` server; all routing is in `server/index.ts`. `shared/` holds the Project/Test/Run/Step shapes, step validation (`stepError`) and the danger-word check, and both sides import it. `server/tsconfig.json` and `tsconfig.app.json` both include `shared`.

**Auth (PocketBase, stage 1):**
- The browser talks to PocketBase directly through one SDK client, `pb` in `src/lib/pb.ts` (`pocketbase@0.29.0`, pinned). Its `authStore` (token) lives only in localStorage; every change writes just the token's `exp` (seconds) into the `testorbit_auth` cookie. Never put the token in a cookie: cookies ignore ports, so it would be sent to every localhost server, including the app under test. `pb.ts` also deletes the legacy `pb_auth` cookie.
- `src/proxy.ts` (Next 16's renamed middleware) runs before `/app/:path*`, `/login`, `/signup`. It only reads the cookie and checks that `exp` is in the future (`hasValidAuthCookie` in `src/lib/authGate.ts`); it never calls PocketBase, and anyone can forge the cookie. Real authorization is PocketBase's collection rules. `next` after login is limited to `/app...` paths by `safeNext`.
- `AppLayout` calls `authRefresh()` once on mount: a rejected token clears the store (and so the cookie) and the layout redirects to plain `/login` (no `next`, so re-login lands on `/app`); a network failure only shows a banner. It also redirects whenever `useAuthUser()` becomes null (logout, logout in another tab). Logout is just `pb.authStore.clear()`. Login/Signup forward to the app on mount if `pb.authStore.isValid`.
- Rule changes go in `pocketbase/pb_migrations/*.js` (JS migrations, applied on `pnpm pb`), never only through the admin UI. Hooks are `pocketbase/pb_hooks/*.pb.js` (goja, no Node APIs; a handler cannot see variables declared outside it). `pocketbase.exe` and `pb_data/` are gitignored. PocketBase 0.43.1 is not on GitHub releases (repo archived at 0.40.6); the URL and sha256 are in `pocketbase/paths.ts`.

**Projects, tests, members (PocketBase, stage 2):**
- Screens never call PocketBase collections directly; they use `db` from `src/lib/pb.ts` (`createProjectsDb` in `src/lib/projectsDb.ts`), which returns the old `ProjectView` shape plus `owner`, `members` and each test's `updatedByName`. Show errors with `pbErrorMessage` (`src/lib/pbErrors.ts`). Inputs are checked before saving with `shared/validate.ts`, the same checks the Node server uses.
- Rules (migration `1797811200_projects_tests.js`): only members see a project and its tests; rule-denied view/update/delete come back as 404, create as 400. `owner`/`members` cannot change through a normal update; only the hook `pb_hooks/members.pb.js` adds/removes members (owner only, owner cannot be removed). Writes must set `createdBy`/`updatedBy`/`setupUpdatedBy` to the caller. Users are visible only to themselves and co-members (`@request.auth.id != ''` guard, otherwise logged-out requests see users with no project).
- Test order is `projects.testOrder` (array of test ids), not a field on each test, so reordering never bumps a test's `updated` (stage 3 asks "B changed this at 12:03, run anyway?"). `orderTests` drops stale ids and appends unknown tests by creation time.
- New collections made in JS migrations get no `created`/`updated` unless they are declared as `autodate` fields.

**Runner and jobs (stage 3-1):**
- The web UI never calls the runner directly. It creates a `jobs` record (`kind`, `project`, `requestedBy` = me, `status: 'queued'`, `input`) and subscribes to it (`requestGenerate` in `src/lib/jobs.ts`). The runner (`runner/jobs.ts`) subscribes to my jobs, runs one at a time (`queued` → `working` → `done` with `output` / `failed` with a Korean `error`), and aborts the handler's `AbortSignal` when the UI sets `cancelled`. A cancelled job is never overwritten with a result. On start, `working` jobs and `queued` jobs older than 10 minutes become `failed` (`staleReason`).
- `runners` has one record per user (unique index). The runner updates `lastSeenAt` and tool versions (empty string = missing) every 20 s; the UI treats > 60 s as off (`runnerState`/`runnerBlock`/`useRunner` in `src/lib/runner.ts`) and locks the generate button with the reason. jobs and runners are visible only to their owner, even to co-members.
- Node has no `EventSource`; `runner/index.ts` and the realtime tests set `globalThis.EventSource` from the `eventsource` package (5.1.7, pinned). The runner client turns off SDK auto-cancellation.
- `runner/generate.ts`, `ego.ts`, `snapshot.ts`, `tools.ts` moved from `server/`; the Node server imports them from `../runner/` until 3-4.

**Server security model (`server/index.ts`):**
- `trusted(req)` (`server/trust.ts`) rejects every request whose Host is not localhost (DNS-rebinding guard). Requests proxied by Next arrive with Host `127.0.0.1:<port>` and the original Host in `x-forwarded-host`, so that header must be localhost too. Next itself binds to `localhost` (`-H localhost` in the `dev`/`start` scripts); its default `0.0.0.0` would expose `/api` to the LAN.
- POSTs must be JSON and come from a localhost Origin. The UI's `api()` helper (`src/lib/api.ts`) always sends JSON, even an empty `{}`.
- The server never opens a path taken from a request. Open/reveal only uses paths it saved itself, through the export records in `server/exports.ts`, or `DATA_DIR`.

**How a test run works (runner, stage 3-2):**
1. The UI (`useRunTest`) checks the runner is on and has Ego, asks if another member edited the test since my last run (`editedByOther`), asks about danger words, then creates a `run` job with `stepsFingerprint(withSetup(setup, steps))` (`shared/fingerprint.ts`) and `confirmDanger`.
2. `runner/run.ts` re-reads the test and project from PocketBase; a different fingerprint fails the job with "확인한 뒤 단계가 바뀌었습니다. 다시 눌러 주세요.", unconfirmed danger words fail it too. Otherwise it creates the `runs` record, writes its id to `jobs.run` (the UI opens the live screen on it), and launches `runner/egoRun.ts` in Ego.
3. Events from Ego go to the runner's local receiver (`runner/receiver.ts`, 127.0.0.1, per-run token). Frames are uploaded one by one as `frames` records (a queue, in order); screenshots go to `runs.screenshots` (PocketBase renames files, so the stored name is written back to the step); progress is saved at most every 0.5 s. The final status is written only after every queued upload finished.
4. Screenshots, frames and the failure snapshot are protected files: the UI opens them with a file token that `useFileToken` refreshes every 2 minutes (`fileUrl` in `src/lib/runsDb.ts`).
5. Cancelling: killing `ego-browser` does not stop the script inside Ego, and after that its network calls go nowhere (checked 2026-12-21). So `egoRun.ts` also stops itself when the runner deletes the run's temp folder (`input.json` gone). On start the runner closes my leftover `running` records as failed (`closeOrphanRuns`).

**How a test run works (old Node server, unused by the UI since 3-3, removed in 3-4):**
1. `runs.ts` starts one run at a time. It spawns `ego-browser nodejs -e "<config>; await import(runner.ts)"` via `runEgoScript` in `ego.ts`. Ego can't receive env vars or args, so config is passed as `globalThis.TESTORBIT` with non-ASCII escaped.
2. `runner/egoRun.ts` runs **inside Ego's Node**. It executes steps with `executor.ts`, records frames by CDP screenshot about every 100 ms plus pointer data, and POSTs events back to `/internal/runs/:id/events` with a per-run token.
3. The server stores each run under `DATA_DIR/runs/<id>/` (`run.json`, `frames/`, `screenshots/`) and streams it to the UI over SSE.
4. Ego is not Playwright. Selectors are Ego's own format (`text=…`, `loc=role:…[name="…"]`, CSS) and must match exactly one visible element.

**Batch ("전체 실행") runs (stage 3-3):** the project screen creates a `batches` record then a `batch` job (`startBatch` in `src/lib/batchesDb.ts`), with each test's step fingerprint. The hook `pocketbase/pb_hooks/batches.pb.js` allows one `running` batch per project and rejects with "<name> 님이 전체 실행 중입니다."; if that batch's requester's runner has been silent for more than 60 s it marks it `stopped` and lets the new one in. `runner/batch.ts` runs the tests in order through `runTest` (`runner/run.ts`, shared with single runs), tags each run with `batch`, keeps going after failures, skips tests whose fingerprint changed, and stops when the batch is `stopped` or its job `cancelled` (only the requester may update a batch). The project screen reads the latest batch plus the one before for "새로 깨짐/다시 됨" (`projectBatch`), polls every 1.5 s while running and subscribes to the project's batches so one started by another member shows up without a reload, and only the requester sees 멈추기. `useBatchNotify` subscribes to my batches and shows the end notification. Click steps hover the target and wait `CLICK_PAUSE_MS` (500, user decision) before clicking; `egoRun.ts` reads the pointer every 30 ms apart from screenshots and marks the click itself right before clicking (cross-site navigation wipes the page's own record); the UI shows the click mark for 1 s (above the cursor near the bottom edge). On start the runner also deletes `testorbit-run-*` temp folders older than 10 minutes (a screenshot written right after a stop can recreate one).

**Claude integration** goes through `askClaude()` in `generate.ts`: `claude -p` with a JSON schema and no API key.
- Step generation first takes an Ego page snapshot.
- Failure analysis (`analyze.ts`) runs with `--restricted` and read-only tools inside the project's source folder. That folder is either local, auto-detected from the process listening on a localhost port (`sourceDir.ts`), or a GitHub repo shallow-cloned into `DATA_DIR/repos` with `gh` credentials (`repos.ts`).
- Cancelling a request aborts it; `killOnAbort`/`killTree` in `ego.ts` run `taskkill /T /F` on the process tree.

**Data location:** `DATA_DIR` (exported from `server/runs.ts`) is `TESTORBIT_DATA` if set, otherwise the repo's `data/` (gitignored). The desktop app sets `TESTORBIT_DATA` to `%APPDATA%\dev.testorbit.desktop`. **Exported HTML reports** go to the real Windows Downloads folder (`shell:Downloads`) under `TestOrbit\`.

**Desktop app (`src-tauri/`, cancelled, no longer builds):**
- `src/main.rs` picks a free port and spawns the bundled `node.exe server/index.ts`. Bundled resources are `node.exe`, `server/`, `shared/`, `dist/` and `package.json`.
- It then navigates the window to `http://localhost:<port>/#/app`. There is no Tauri IPC except notifications: `tauri-plugin-notification` bridges the standard `window.Notification`, and `capabilities/default.json` allows remote `http://localhost:*` for that permission only.
- `pnpm app:node` copies the build machine's `node.exe` into `src-tauri/bin/` (gitignored).
- Known limit: if the app is killed rather than closed (e.g. by the installer), the node server is orphaned.

**Windows specifics already handled; keep them:**
- PowerShell output is read with `[Console]::OutputEncoding=[Text.Encoding]::UTF8;` prefixed. Korean Windows otherwise returns CP949-garbled paths.
- `explorer.exe` is called with `windowsVerbatimArguments` and `/select,"<path>"`.
- "다시 확인" (recheck) re-reads PATH from the registry and merges it into `process.env.PATH`.

## Conventions

- Many files are CRLF and some are LF. Preserve each file's line endings when editing.
- `react/only-export-components` is enforced. Share constants and event names from `src/lib/*` (non-component modules), not from component files.
- Design and planning docs live in `docs/superpowers/{specs,plans}/`. `PRODUCT.md` has the product direction. The marketing page is a standalone static site in `site/`, served with `npx serve site`.

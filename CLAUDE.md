# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

TestOrbit: you describe a web flow in Korean, Claude Code (`claude -p`) turns it into test steps, and the **Ego browser** (`ego-browser` CLI) runs them. A Next.js (App Router) UI talks to a local Node server on the same PC, and sign-up/login go to PocketBase 0.43.1 (stage 1 of the web + PocketBase migration; projects, tests and runs still live on the Node server until stage 2–3). The Windows desktop app (Tauri) is cancelled: it no longer builds since the Next migration, and `src-tauri/` is deleted in stage 5 of the web + PocketBase migration (`docs/superpowers/specs/2026-12-17-web-pocketbase-design.md`). All user-facing text is Korean. The target platform is Windows only: the server calls PowerShell, `explorer.exe` and `taskkill`.

## Commands

The package manager is pnpm (`packageManager` in `package.json`). `pnpm-lock.yaml` is the lockfile; commit it with dependency changes. Don't use npm or add `package-lock.json`. In Windows PowerShell, use `pnpm.cmd` if script execution is blocked. `pnpm-workspace.yaml` lists packages exempted from pnpm's minimum-release-age check; pnpm added `next@16.5.3` and its `@next/*` packages there because they were a day old when installed.

| Task | Command |
| --- | --- |
| Install dependencies | `pnpm install` |
| Download PocketBase 0.43.1 into `pocketbase/pocketbase.exe` (sha256-checked, skips if present) | `pnpm pb:get` |
| PocketBase on 127.0.0.1:8090 (data `pocketbase/pb_data`, applies `pocketbase/pb_migrations` on start) | `pnpm pb` |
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
- `pocketbase/users.test.ts` starts its own PocketBase in a temp dir on a free port (`pocketbase/testServer.ts`) and needs `pocketbase.exe`; it never touches `pocketbase/pb_data`. Add a permission test there whenever a collection rule changes.
- Node 23.6+ is required (TypeScript type stripping). Imports use explicit `.ts` extensions.

## Architecture

**Three code roots share types through `shared/`.** `src/` is the React 19 UI on Next.js 16.5.3 App Router: routes are `src/app/**/page.tsx` (paths `/app/...`), each a thin `'use client'` wrapper around a screen in `src/screens/`. The root layout wraps everything in `ClientOnly`, so screens render only in the browser (they use `localStorage`, `document` directly). Never create `src/pages/`: Next reads it as the Pages Router. Old `#/app/...` links are redirected by the landing screen (`src/lib/hashRoute.ts`). Next has no route blocker, so the unsaved-changes prompt is `src/lib/useLeaveGuard.ts`. Tailwind v4 (via `@tailwindcss/postcss`) tokens are declared in `src/index.css` `@theme`. `next.config.ts` points Next at `tsconfig.app.json` (the root `tsconfig.json` only holds references). `server/` is a plain `node:http` server; all routing is in `server/index.ts`. `shared/` holds the Project/Test/Run/Step shapes, step validation (`stepError`) and the danger-word check, and both sides import it. `server/tsconfig.json` and `tsconfig.app.json` both include `shared`.

**Auth (PocketBase, stage 1):**
- The browser talks to PocketBase directly through one SDK client, `pb` in `src/lib/pb.ts` (`pocketbase@0.29.0`, pinned). Its `authStore` (token) lives only in localStorage; every change writes just the token's `exp` (seconds) into the `testorbit_auth` cookie. Never put the token in a cookie: cookies ignore ports, so it would be sent to every localhost server, including the app under test. `pb.ts` also deletes the legacy `pb_auth` cookie.
- `src/proxy.ts` (Next 16's renamed middleware) runs before `/app/:path*`, `/login`, `/signup`. It only reads the cookie and checks that `exp` is in the future (`hasValidAuthCookie` in `src/lib/authGate.ts`); it never calls PocketBase, and anyone can forge the cookie. Real authorization is PocketBase's collection rules. `next` after login is limited to `/app...` paths by `safeNext`.
- `AppLayout` calls `authRefresh()` once on mount: a rejected token clears the store (and so the cookie) and the layout redirects to plain `/login` (no `next`, so re-login lands on `/app`); a network failure only shows a banner. It also redirects whenever `useAuthUser()` becomes null (logout, logout in another tab). Logout is just `pb.authStore.clear()`. Login/Signup forward to the app on mount if `pb.authStore.isValid`.
- Rule changes go in `pocketbase/pb_migrations/*.js` (JS migrations, applied on `pnpm pb`), never only through the admin UI. `pocketbase.exe` and `pb_data/` are gitignored. PocketBase 0.43.1 is not on GitHub releases (repo archived at 0.40.6); the URL and sha256 are in `pocketbase/paths.ts`.

**Server security model (`server/index.ts`):**
- `trusted(req)` (`server/trust.ts`) rejects every request whose Host is not localhost (DNS-rebinding guard). Requests proxied by Next arrive with Host `127.0.0.1:<port>` and the original Host in `x-forwarded-host`, so that header must be localhost too. Next itself binds to `localhost` (`-H localhost` in the `dev`/`start` scripts); its default `0.0.0.0` would expose `/api` to the LAN.
- POSTs must be JSON and come from a localhost Origin. The UI's `api()` helper (`src/lib/api.ts`) always sends JSON, even an empty `{}`.
- The server never opens a path taken from a request. Open/reveal only uses paths it saved itself, through the export records in `server/exports.ts`, or `DATA_DIR`.

**How a test run works:**
1. `runs.ts` starts one run at a time. It spawns `ego-browser nodejs -e "<config>; await import(runner.ts)"` via `runEgoScript` in `ego.ts`. Ego can't receive env vars or args, so config is passed as `globalThis.TESTORBIT` with non-ASCII escaped.
2. `runner.ts` runs **inside Ego's Node**. It executes steps with `executor.ts`, records frames by CDP screenshot about every 100 ms plus pointer data, and POSTs events back to `/internal/runs/:id/events` with a per-run token.
3. The server stores each run under `DATA_DIR/runs/<id>/` (`run.json`, `frames/`, `screenshots/`) and streams it to the UI over SSE.
4. Ego is not Playwright. Selectors are Ego's own format (`text=…`, `loc=role:…[name="…"]`, CSS) and must match exactly one visible element.

**Batch ("전체 실행") runs** a project's tests in order. Logic is in `projects.ts`; records are in `DATA_DIR/projects.json` and `batches.json`. While a batch runs, the UI layout polls `/api/status`. It learns a batch started from the `testorbit:batch-started` window event and fires the end-of-batch notification (`src/lib/useBatchNotify.ts`, `batchNotice.ts`).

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

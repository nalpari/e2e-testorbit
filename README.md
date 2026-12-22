# TestOrbit

웹앱을 AI로 테스트하는 앱입니다. 대상 URL과 확인할 내용을 한국어로 적으면 Claude가 테스트 단계를 만들고, **Ego 브라우저**가 그 단계를 실행합니다. 실행하는 동안 오른쪽 "가상 화면"에 실제 브라우저 화면이 실시간으로 나오고, 끝나면 녹화 재생, 단계 타임라인, 실패 단계의 스크린샷을 봅니다.

## 현재 상태

- **웹 화면(Next.js) + PocketBase + 내 PC 실행 프로그램 + 이 PC에서 도는 로컬 서버(Node)**입니다. 화면은 Next가 띄우고, 가입·로그인과 프로젝트·테스트·멤버는 PocketBase가 맡습니다. AI 단계 만들기, 테스트 실행, 전체 실행은 내 PC 실행 프로그램(`pnpm runner`)이 PocketBase의 일감(jobs)을 받아 합니다. 실행 기록·녹화 사진·전체 실행은 PocketBase(runs, frames, batches)에 올라가서 같은 프로젝트 멤버가 실시간으로 같이 봅니다. 전체 실행은 프로젝트마다 한 번에 하나이고, 멈추기는 돌린 사람만 합니다(웹 + PocketBase 전환 3-3단계까지, `docs/superpowers/specs/2026-12-17-web-pocketbase-design.md`). 원인 찾기·실행 기록 화면·HTML 내보내기는 아직 로컬 서버를 불러서 동작하지 않습니다(3-4, 4단계에서 옮김). Windows 데스크톱 앱(Tauri)은 취소했습니다(아래 "데스크톱 앱").
- 브라우저는 Ego 브라우저(ego lite, `ego-browser` CLI)의 기본 프로필을 씁니다. 로그인된 사이트도 그대로 쓰므로 실행 전에 단계를 꼭 검토하세요.
- AI 단계 생성은 이 PC에 설치된 Claude Code CLI(`claude -p`)를 씁니다. API 키는 필요 없습니다.
- 실행 기록은 `data/runs/<실행 id>/`에만 저장합니다(`run.json`, `frames/`, `screenshots/`). git에는 올라가지 않습니다.
- 이메일·비밀번호로 가입하고 로그인합니다. 로그인하지 않으면 앱 화면(`/app/...`)에 들어가지 못하고 로그인 화면으로 갑니다. 프로젝트 주인이 가입한 사람의 이메일로 멤버를 넣으면 그 사람도 같은 프로젝트와 테스트를 보고 고칩니다. 멤버가 아니면 아무것도 보이지 않습니다. 클라우드, 결제는 아직 없습니다.

사용 편의 기능:

- 내보낸 HTML 파일은 Windows `다운로드\TestOrbit` 폴더에 저장됩니다. 화면의 다운로드 목록에서 열기, 폴더에서 보기를 할 수 있고, 지운 파일은 "삭제됨"으로 흐리게 보입니다.
- 설정 화면에서 데이터 폴더 위치를 보고 "폴더 열기"로 엽니다.
- 전체 실행 결과 요약을 한 번에 복사할 수 있습니다.
- 전체 실행이 끝나면 알립니다. 앱은 Windows 알림, 웹판은 브라우저 알림 권한을 허용했을 때입니다. 중지로 끝나면 알리지 않습니다.
- "테스트 단계 만들기"는 경과 시간을 보여 주고 "취소"할 수 있습니다. 취소하면 Ego와 `claude` 프로세스도 함께 끝냅니다.
- 프로젝트가 하나도 없으면 버튼 한 번으로 예시 프로젝트(위키백과, 통과 1개와 일부러 실패하는 1개)를 만듭니다.
- 편집 중 저장하지 않은 변경이 있으면 이동·새로고침 전에 확인합니다.
- 녹화 재생 단축키: Space 재생·정지, 왼쪽·오른쪽 화살표 5초 이동 (입력 칸에서는 무시).
- 실행 기록은 테스트 이름이나 주소로 검색합니다.

## 준비물

- Node.js 23.6 이상 (서버를 TypeScript 그대로 실행합니다. 이 PC는 26)
- Ego 브라우저: 터미널에서 `ego-browser --version`이 동작해야 합니다. 없으면 화면 위쪽에 설치 안내가 뜨고 실행 버튼이 막힙니다.
- Claude Code CLI: `claude --version`이 동작해야 AI 단계 생성을 쓸 수 있습니다. ("직접 작성"은 없어도 됩니다.)

위 도구(Ego, Claude Code, git) 중 없는 것이 있으면 화면 위쪽에 "준비물" 카드가 뜨고, 모두 있으면 숨습니다. 설치한 뒤 "다시 확인"을 누르면 다시 점검합니다.

## 실행 방법

패키지 관리자는 pnpm입니다. Windows PowerShell에서 스크립트 실행이 막혀 있으면 `pnpm` 대신 `pnpm.cmd`를 씁니다.

터미널 네 개를 씁니다. PocketBase, 실행 프로그램, 로컬 서버, 화면입니다.

```powershell
pnpm install
pnpm pb:get               # 처음 한 번: PocketBase 0.43.1을 받아 sha256을 확인하고 pocketbase\pocketbase.exe로 꺼냄
pnpm pb                   # 터미널 1: PocketBase (http://127.0.0.1:8090, 데이터는 pocketbase\pb_data)
pnpm runner               # 터미널 2: 내 PC 실행 프로그램. 처음 한 번 PocketBase 주소·이메일·비밀번호를 묻는다
pnpm server                # 터미널 3: 로컬 서버 (포트 4317)
pnpm build; pnpm start     # 터미널 4: 화면 http://localhost:5180
```

http://localhost:5180/signup 에서 가입하면 앱으로 들어갑니다. 화면은 `/api` 요청을 로컬 서버(4317)로 넘기고, 가입·로그인은 브라우저가 PocketBase(8090)와 직접 합니다.

PocketBase 관리 화면(http://127.0.0.1:8090/_/)을 보려면 처음 `pnpm pb`를 켰을 때 터미널에 나오는 링크로 관리자 계정을 만들거나, `pocketbase\pocketbase.exe superuser upsert <이메일> <비밀번호> --dir pocketbase\pb_data`를 씁니다. 앱 기능에는 필요 없습니다. `pocketbase\pb_data`를 지우면 회원과 프로젝트·테스트가 모두 사라지고 처음 상태가 됩니다.

화면을 고치면서 볼 때는 터미널 2에서 `pnpm build; pnpm start` 대신 `pnpm dev`(고치면 바로 반영)를 씁니다.

로컬 서버를 다른 포트로 띄웠다면(`PORT=4319 pnpm server`) 화면 쪽에 `API_ORIGIN=http://127.0.0.1:4319`를 줍니다. `pnpm start`는 빌드할 때의 값을 쓰므로 `pnpm build`에도 같이 줍니다.

그 밖의 명령:

| 명령 | 하는 일 |
| --- | --- |
| `pnpm pb:get` | PocketBase 0.43.1 받기. 이미 있으면 건너뜀 |
| `pnpm runner` | 내 PC 실행 프로그램. 로그인 토큰만 `%APPDATA%\TestOrbit\runner.json`에 저장(비밀번호는 저장 안 함, 만료되면 다시 물음). 20초마다 상태(Ego·Claude·git 버전)를 알리고, 내 일감(단계 만들기, 테스트 실행, 전체 실행)을 받아 하나씩 처리. 클릭 단계는 대상 위로 마우스를 옮겨 0.5초 멈춘 뒤 눌러서 녹화에 클릭 자리가 남음. 끄려면 `Ctrl+C`. 꺼져 있으면 화면의 "테스트 단계 만들기"와 "실행"이 잠기고 안내가 나옴. 실행 도중 꺼졌으면 다음에 켤 때 그 실행 기록을 실패로 닫음 |
| `pnpm pb` | PocketBase 띄우기. `pocketbase/pb_migrations`의 규칙 변경을 자동으로 적용하고 `pocketbase/pb_hooks`의 훅(멤버 넣기·빼기)을 읽음 |
| `pnpm build` | 타입 검사(화면, 서버) 후 Next로 화면 빌드(`.next/`) |
| `pnpm start` | 빌드한 화면을 http://localhost:5180 에 띄움 (로컬 서버는 따로 `pnpm server`) |
| `pnpm typecheck` | 타입 검사만 |
| `pnpm lint` | oxlint로 코드 검사 |
| `pnpm test` | 테스트 (재생 타이밍, 단계 실행기, 위험 단어 검사, 로그인 검사, PocketBase 권한). 권한 테스트는 임시 폴더에 PocketBase를 따로 띄우므로 `pocketbase.exe`가 있어야 합니다 |

## 데스크톱 앱 (Windows)

> 웹 + PocketBase 전환으로 취소했습니다. 화면을 Next.js로 옮긴 뒤로는 빌드되지 않고, 전환 5단계에서 `src-tauri/`를 지웁니다. 아래는 예전 설명입니다.

Tauri 창이 같이 넣은 `node.exe`로 로컬 서버를 띄우고 그 주소를 엽니다. 서버 코드는 웹판과 같습니다.

- 만들기: Rust(cargo)가 있어야 합니다. `pnpm app:build` → `src-tauri/target/release/bundle/nsis/TestOrbit_<버전>_x64-setup.exe`
  - 빌드하는 PC의 `node.exe`를 `src-tauri/bin/`에 복사해 넣습니다(`pnpm app:node`, git 제외).
- 설치하면 `%LOCALAPPDATA%\TestOrbit`에 깔리고, 기록은 `%APPDATA%\dev.testorbit.desktop`(`projects.json`, `runs/`, `repos/`)에 저장합니다. 저장소의 `data/`와는 따로입니다.
- 서버 포트는 켤 때마다 빈 포트를 받습니다(개발용 4317과 겹치지 않음).
- Ego 브라우저, Claude Code CLI, git은 앱에 들어 있지 않습니다. 위 "준비물"이 그대로 필요합니다.
- 전체 실행이 끝나면 Windows 알림을 띄웁니다(알림 플러그인 `tauri-plugin-notification`). 내보낸 파일은 `다운로드\TestOrbit` 폴더에 저장됩니다.
- 자동 업데이트와 코드 서명은 아직 없습니다. 설치할 때 Windows 경고가 뜰 수 있습니다.

## 테스트 단계

단계는 정확히 10종류이고, 서버의 고정된 실행기(`server/executor.ts`)가 단계 JSON을 Ego API 호출로 바꿉니다. AI가 만든 코드를 그대로 실행하지 않습니다.

| 종류 | 대상(target) | 값(value) |
| --- | --- | --- |
| `goto` 페이지 열기 | | 주소 (http/https, 또는 `/cart` 같은 경로) |
| `click` 클릭 | 선택자 | |
| `fill` 입력 | 입력칸 선택자 | 넣을 글자 |
| `select` 항목 고르기 | 선택 상자 선택자 | 고를 항목의 보이는 글자나 값 |
| `scroll` 스크롤 | 보이게 할 요소 선택자 (선택) | 또는 아래로 픽셀 (1~10000) |
| `press` 키 누르기 | 선택자 (선택) | 키, 예: `Enter` |
| `wait` 기다리기 | 보일 때까지 기다릴 선택자 (선택) | 또는 밀리초 |
| `expectText` 글자 확인 | | 화면에 보여야 할 글자 |
| `expectVisible` 보이는지 확인 | 보여야 하는 요소 선택자 | |
| `expectUrl` 주소 확인 | | 주소에 들어 있어야 할 글자 |

선택자는 Ego 형식입니다: `text=장바구니 담기`, `text="정확한 글자"`, `loc=role:button[name='담기']`, `loc=href:/products/p001`, CSS.

프로젝트 설정의 **공통 시작 단계**(최대 20개, 예: 로그인)는 모든 테스트 앞에 먼저 실행되고, 실행 기록에는 `[공통]`으로 보입니다.

안전 장치:

- 단계는 "테스트 단계 만들기"(AI), 생성 후 "편집", "직접 작성" 세 가지로 만들고, 화면에서 검토한 뒤 "실행"을 눌러야 시작합니다.
- 클릭 단계에 결제·구매·주문·삭제·탈퇴(pay, buy, purchase, order, delete, remove 등)가 들어 있으면 한 번 더 확인받습니다.
- 대상 주소는 http/https만 받습니다. 한 번에 하나만 실행합니다.
- 단계 하나가 실패하면 그 자리에서 멈추고, 실패 이유와 스크린샷을 남깁니다. 자동 재시도는 하지 않습니다.
- CAPTCHA가 나오면 풀지 않고 실패로 멈춥니다. 단계가 실패했을 때 로그인 화면이면 그 이유를 남깁니다.

## 화면 목록

| 주소 | 화면 | 내용 |
| --- | --- | --- |
| `/` | 소개 페이지 | TestOrbit 설명. 모의 데모 실행이 재생됩니다. 로그인 없이 열립니다. |
| `/login`, `/signup` | 로그인, 가입 | 이메일과 비밀번호. 로그인하면 원래 보려던 앱 화면(`?next=`)으로 돌아갑니다. |
| `/app` | 프로젝트 목록 | 프로젝트 카드(테스트 수, 성공·실패 수, 마지막 실행). 새 프로젝트 만들기. |
| `/app/projects/:pid` | 프로젝트 | 테스트 목록(번호, 마지막 결과, 단계 수), 줄 끝 화살표로 순서 바꾸기(전체 실행 차례). 전체 실행(순서대로 하나씩, 실패해도 계속, 멈추기)과 결과 요약. 지난 전체 실행과 비교해 새로 깨진 테스트와 다시 된 테스트를 표시. 프로젝트 설정(이름·주소·GitHub 저장소·공통 시작 단계, 주소를 바꾸면 테스트 주소도 따라감)과 멤버(주인만 이메일로 넣고 빼기, 주인만 프로젝트 지우기). 저장소는 모양(`owner/repo`, 브랜치 이름)만 검사한다. 원인 찾기 때 이 PC의 `gh` 로그인으로 그 브랜치 최신 커밋을 `data/repos`에 받아 읽는다(토큰 저장 없음). |
| `/app/projects/:pid/tests/new`, `…/:tid/edit` | 테스트 만들기·편집 | 이름, 시작 주소, "무엇을 테스트할까요?", AI 단계 생성, 단계 편집과 직접 작성, 저장. |
| `/app/projects/:pid/tests/:tid` | 테스트 | 마지막으로 고친 사람과 때, 단계 목록, 이 테스트의 실행 기록, 실행·편집·삭제. 다른 멤버가 고친 뒤 처음 실행하면 "○○님이 … 고쳤습니다. 실행할까요?"를 먼저 묻는다. |
| `/app/runs/:id/live` | 실행 화면 | 단계 진행 상황, 오른쪽 실시간 Ego 화면, 아래 로그, 누가 돌리는지 (PocketBase 실시간 구독). 같은 프로젝트 멤버도 같이 본다. 멈추기는 돌린 사람에게만 보인다. |
| `/app/runs/:id/result` | 실행 결과 | 성공/실패, 녹화 재생(플립북), 단계 타임라인, 실패 상세와 스크린샷, 다시 실행, HTML로 내보내기(단계·로그·스크린샷을 담은 파일 하나, 녹화는 빠짐). 실패했고 프로젝트에 소스(폴더나 GitHub)가 있으면 "원인 찾기": 이 PC의 Claude Code가 소스를 읽기만 하고(`--restricted`) 종류(앱이 깨짐/테스트가 옛 것)·원인·고칠 파일:줄·방법을 적어 줍니다. 소스는 고치지 않습니다. |
| `/app/history` | 실행 기록 | `data/runs`의 실행 목록. 전체/성공/실패로 거르고, 전체 실행은 묶음 머리글 아래 모입니다. |
| `/app/settings` | 설정 | 내 계정(이름, 이메일, 로그아웃), Ego 연결 상태, AI 생성 방식, 저장 위치 안내. |

예전 해시 주소(`/#/app/...`)로 열면 새 주소로 바뀝니다. 로그인하지 않았으면 로그인 화면을 거쳐 그 화면으로 갑니다.

## 폴더 구조

```
shared/               화면과 서버가 같이 쓰는 프로젝트·테스트·실행 기록 모양, 단계 검사, 위험 단어 검사, 입력 검사(validate.ts), 예시 프로젝트(example.ts)
server/
  index.ts            로컬 서버 (node:http): /api/status, /api/steps, /api/projects…(order, 설정), /api/runs, /api/runs/:id/analyze, SSE, 빌드된 화면
  analyze.ts          실패 원인 분석 (claude -p --restricted, 읽기 도구만)
  projects.ts         프로젝트·테스트 저장(data/projects.json), 전체 실행(data/batches.json), 기존 기록 자동 묶기
  runs.ts             실행 관리 (한 번에 하나, data/runs 저장, SSE 전달)
  exports.ts          HTML 내보내기 저장(다운로드\TestOrbit)과 목록, 파일 이름 정리
  winshell.ts         파일 열기, 폴더에서 보기 (Windows 탐색기)
runner/               내 PC 실행 프로그램 (pnpm runner)
  index.ts            진입점: 로그인 → 상태 알리기 → 일감 받기
  login.ts, config.ts 로그인과 토큰 저장(%APPDATA%\TestOrbit\runner.json)
  heartbeat.ts        20초마다 runners 레코드에 상태
  jobs.ts             내 일감 실시간 구독, 한 번에 하나, 취소, 켜질 때 남은 일감 정리 (테스트 있음)
  batch.ts            전체 실행: 테스트를 순서대로(실패해도 계속, 그 사이 고친 테스트는 건너뜀), 멈추기, 켜질 때 남은 전체 실행 닫기
  run.ts              테스트 실행: 단계를 다시 읽어 지문·위험 단어 검사 → runs 만들기 → Ego → 진행·사진·스크린샷 올리기 → 끝남
  receiver.ts         Ego 안의 실행 스크립트가 보내는 진행 이벤트를 받는 곳(127.0.0.1, 실행마다 토큰)
  egoRun.ts           Ego 안에서 도는 실행 스크립트 (실시간 화면 프레임, 단계별 스크린샷). 로컬 서버도 가져다 씀
  executor.ts         단계 실행기 (테스트 있음)
  generate.ts         AI 단계 생성 (시작 페이지 스냅숏 + claude -p). 로컬 서버도 가져다 씀
  snapshot.ts, ego.ts Ego CLI 호출 도우미. 로컬 서버도 가져다 씀
  tools.ts            준비물(ego-browser, claude, git) 설치 점검. 로컬 서버도 가져다 씀
pocketbase/
  pb_migrations/      컬렉션과 규칙 변경(JS 마이그레이션). pnpm pb가 켜질 때 적용
  pb_hooks/           PocketBase 훅. members.pb.js: 주인이 이메일로 멤버 넣기·빼기
  paths.ts            PocketBase 버전, 받는 주소, sha256, 경로
  testServer.ts       권한 테스트용 임시 PocketBase 띄우기
  users.test.ts, projects.test.ts, members.test.ts  권한 테스트(회원, 프로젝트·테스트, 멤버 훅)
  projectsDb.test.ts  화면의 데이터 모듈을 진짜 PocketBase에 붙여 확인
  jobs.test.ts        일감·실행 프로그램 상태 권한 테스트
  runnerHeartbeat.test.ts, runnerJobs.test.ts, requestGenerate.test.ts  실행 프로그램과 화면의 일감 흐름을 진짜 PocketBase(실시간 구독)로 확인
  runs.test.ts        실행 기록·녹화 사진 권한(보호 파일 포함)
  runnerRun.test.ts, runsDb.test.ts  테스트 실행(가짜 Ego)과 화면의 실행 기록 읽기·구독
  pocketbase.exe, pb_data/  실행 파일과 데이터 — git 제외
scripts/pb-get.ts     pnpm pb:get
src/
  proxy.ts            Next 서버가 화면을 보내기 전에 testorbit_auth 쿠키(토큰 만료 시각만)로 로그인 여부를 먼저 봄 (PocketBase에는 묻지 않음)
  app/                주소별 page.tsx (Next.js App Router). 모든 화면은 ClientOnly로 브라우저에서만 그린다
  screens/            화면별 컴포넌트
  components/         사이드바 레이아웃, 가상 화면, 실행 화면 본체, 작은 공용 부품
  lib/                PocketBase 연결(pb.ts, 토큰은 localStorage에만 두고 만료 시각만 testorbit_auth 쿠키에), 프로젝트·테스트 읽고 쓰기(projectsDb.ts, 테스트 있음), PocketBase 오류 문구(pbErrors.ts), 로그인 검사(authGate.ts, 테스트 있음), 서버 호출, 재생 시각 계산(테스트 있음), 재생 시계, 요약 글, 녹화 단축키, 전체 실행 알림 문구, 준비물 목록(테스트 있음)
  mocks/data.ts       소개 페이지 데모용 모의 데이터
src-tauri/            데스크톱 앱 껍데기 (node.exe로 서버를 띄우고 창에서 연다)
data/                 실행 기록(runs/), 예전 프로젝트·테스트(projects.json, 2단계부터 화면은 쓰지 않음), 전체 실행(batches.json) — git 제외
```

참고: Ego는 화면 전송(`Page.startScreencast`)의 `Page.screencastFrameAck`를 막아서 프레임이 3장에서 멈춥니다. 그래서 실시간 화면은 CDP `Page.captureScreenshot`(JPEG)을 초당 약 4장 찍어 만듭니다.

`PRODUCT.md`에는 제품 방향(사용자, 원칙, 브랜드 약속)을 적어 두었습니다.

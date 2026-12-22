// Ego 브라우저 안(`ego-browser nodejs`)에서 도는 실행 스크립트. 서버가 실행 한 번마다 하나씩 띄운다.
// ego-browser의 출력은 끝날 때 한꺼번에 나오므로, 진행 상황은 서버로 직접 POST 한다.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import type { Frame, RunnerEvent, StepResult } from '../shared/run.ts'
import { describeStep, type Step } from '../shared/steps.ts'
import { humanGate, humanGateMessages, runStep, StepFailure, type EgoPage } from './executor.ts'

interface RunnerPage extends EgoPage {
  cdp(method: string, params?: object, opts?: { timeout?: number }): Promise<{ data?: string; result?: { value?: unknown } }>
  screenshot(opts: { path: string }): Promise<string>
  snapshot(): Promise<string>
}
interface EgoTask {
  page(label: string): RunnerPage
  finish(opts: { keep: string[] }): Promise<unknown>
}
declare const taskSpace: (name: string) => Promise<EgoTask>

const cfg = (globalThis as unknown as { TESTORBIT: { runId: string; dir: string; post: string; token: string } }).TESTORBIT
const input = JSON.parse(await readFile(`${cfg.dir}/input.json`, 'utf8')) as { url: string; steps: Step[] }

const t0 = Date.now()
const sec = () => Math.round((Date.now() - t0) / 100) / 10

// 이벤트 순서를 지키려고 한 줄로 이어서 보낸다
let chain: Promise<unknown> = Promise.resolve()
// 받는 쪽이 이 실행을 닫았다(멈추기·취소). 이 스크립트는 Ego 안에서 돌아서 밖에서 ego-browser 프로세스를 끝내도 멈추지 않고,
// 그 뒤로는 바깥과의 통신도 끊긴다(2026-12-21 확인). 그래서 실행 프로그램이 지우는 임시 폴더의 input.json이 없어졌는지도 본다
let stopped = false
const gone = () => access(`${cfg.dir}/input.json`).then(() => false, () => true)
const checkStopped = async () => (stopped ||= await gone())
function send(ev: RunnerEvent) {
  chain = chain
    .then(() => fetch(cfg.post, { method: 'POST', headers: { 'content-type': 'application/json', 'x-runner-token': cfg.token }, body: JSON.stringify(ev) }))
    .then((res) => {
      if (res.status === 403 || res.status === 404) stopped = true
    })
    .catch(() => {})
}
const log = (level: 'info' | 'action' | 'error', text: string) => send({ type: 'log', line: { atSec: sec(), level, text } })

await mkdir(`${cfg.dir}/frames`, { recursive: true })
await mkdir(`${cfg.dir}/screenshots`, { recursive: true })

const task = await taskSpace(`TestOrbit ${cfg.runId}`)
const page = task.page('p1')
log('info', 'Ego 브라우저 작업 공간을 열었습니다.')

// 마우스 위치: 페이지마다 포인터 이벤트 기록기를 심는다(Ego는 실제 마우스 이벤트로 움직이고 누른다). 화면 비율로 남긴다.
// 누르자마자 페이지가 바뀌면 기록이 사라지므로 sessionStorage에도 적어, 같은 사이트의 다음 페이지가 이어받는다
const pointerScript = `(() => {
  const K = '__testorbitPtr'
  try { window[K] = JSON.parse(sessionStorage.getItem(K)) } catch {}
  const rec = (e, down) => {
    const x = e.clientX / innerWidth, y = e.clientY / innerHeight
    window[K] = { x, y, down: down ? { t: Date.now(), x, y } : window[K]?.down }
    try { sessionStorage.setItem(K, JSON.stringify(window[K])) } catch {}
  }
  addEventListener('pointermove', (e) => rec(e, false), true)
  addEventListener('pointerdown', (e) => rec(e, true), true)
})()`
await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: pointerScript }).catch(() => {})

// 마우스 위치는 사진보다 훨씬 자주(30ms) 따로 읽는다. 사진은 초당 몇 장뿐이라, 누르자마자 다른 사이트로 넘어가면
// 누른 순간을 놓친다(다른 사이트로 가면 페이지에 적어 둔 기록도 지워진다). 읽은 값은 다음 사진에 붙인다
let recording = true
const r4 = (v: number) => Math.round(v * 10000) / 10000
let latest: { x: number; y: number } | undefined // 페이지가 바뀌어 위치를 모르면 마지막 위치를 유지
let pendingClick: { x: number; y: number; atSec: number } | undefined // 아직 사진에 붙이지 않은 클릭
// 실행 스크립트가 직접 적은 클릭의 시각(ms). 링크를 누르면 페이지가 바로 넘어가 페이지 쪽 기록을 못 읽을 때가 많아서,
// 단계 실행기가 누르기 직전에 알려 주면 그때 마우스 위치(이미 대상 위)로 클릭을 남긴다. 같은 클릭을 페이지 쪽에서 또 알아채면 건너뛴다
let scriptClickAt = 0
const pointerPoller = (async () => {
  let lastDown: number | undefined // 마지막으로 알아챈 클릭의 시각(ms)
  while (recording && !(await checkStopped())) {
    // 페이지 이동 중에도 멈추지 않게 page.evaluate 대신 CDP로 읽는다
    const read = await page.cdp('Runtime.evaluate', { expression: 'window.__testorbitPtr ?? null', returnByValue: true }, { timeout: 1000 }).catch(() => null)
    const p = (read?.result?.value ?? null) as { x: number; y: number; down?: { t: number; x: number; y: number } } | null
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      latest = { x: r4(p.x), y: r4(p.y) }
      // 새 클릭: 누른 시각은 페이지가 잰 값(같은 PC 시계)이라 페이지가 바뀐 뒤에 알아채도 제자리에 보인다
      if (p.down && p.down.t !== lastDown) {
        lastDown = p.down.t
        // 실행 스크립트가 이미 적은 클릭이면 다시 남기지 않는다
        if (Math.abs(p.down.t - scriptClickAt) > 1500) {
          pendingClick = { x: r4(p.down.x), y: r4(p.down.y), atSec: Math.min(sec(), Math.max(0, Math.round((p.down.t - t0) / 100) / 10)) }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 30))
  }
})()

// 실시간 화면: Ego가 screencastFrameAck를 막아 화면 전송이 3장에서 멈추므로, CDP 스크린샷을 반복해 찍는다
const recorder = (async () => {
  let n = 0
  while (recording && !(await checkStopped())) {
    const started = Date.now()
    try {
      const shot = await page.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 50 }, { timeout: 3000 })
      let ptr: Frame['ptr'] = latest
      if (pendingClick) {
        ptr = { ...(latest ?? { x: pendingClick.x, y: pendingClick.y }), click: pendingClick }
        pendingClick = undefined
      }
      if (shot.data) {
        const file = `f${String(++n).padStart(5, '0')}.jpg`
        await writeFile(`${cfg.dir}/frames/${file}`, Buffer.from(shot.data, 'base64'))
        send({ type: 'frame', frame: ptr ? { atSec: sec(), file, ptr } : { atSec: sec(), file } })
      }
    } catch {
      // 페이지 이동 중에는 잠깐 못 찍을 수 있다. 다음 차례에 다시 찍는다
    }
    await new Promise((r) => setTimeout(r, Math.max(0, 100 - (Date.now() - started))))
  }
})()

try {
  for (const [index, step] of input.steps.entries()) {
    if (await checkStopped()) break
    const startSec = sec()
    send({ type: 'step', index, startSec })
    log('action', describeStep(step))
    let result: StepResult = 'passed'
    let failure: StepFailure | undefined
    try {
      await runStep(page, step, input.url, {
        beforeClick: () => {
          // 대상 위에서 0.5초 멈춘 뒤라 마우스는 이미 누를 자리에 있다
          scriptClickAt = Date.now()
          if (latest) pendingClick = { ...latest, atSec: sec() }
        },
      })
      if ((await humanGate(page).catch(() => null)) === 'captcha') throw new StepFailure(humanGateMessages.captcha)
    } catch (e) {
      result = 'failed'
      failure = e instanceof StepFailure ? e : new StepFailure(String((e as Error)?.message ?? e).split('\n')[0])
      if ((await humanGate(page).catch(() => null)) === 'login') failure = new StepFailure(humanGateMessages.login, undefined, failure.message)
    }
    if (await checkStopped()) break // 멈춘 실행은 스크린샷을 남기지 않는다
    const screenshot = `${index + 1}.png`
    await page.screenshot({ path: `${cfg.dir}/screenshots/${screenshot}` }).catch(() => {})
    send({ type: 'step', index, startSec, durationSec: Math.max(0.1, Math.round((sec() - startSec) * 10) / 10), result, screenshot })
    if (failure) {
      log('error', `실패: ${failure.message}`)
      // 실패 시점의 페이지 구조를 남겨 "원인 찾기"가 읽게 한다. 못 찍어도 실행 결과에는 영향 없음
      const snapshot = await page
        .snapshot()
        .then((s) => writeFile(`${cfg.dir}/failure-snapshot.txt`, s, 'utf8').then(() => 'failure-snapshot.txt'))
        .catch(() => undefined)
      send({ type: 'failure', failure: { stepId: step.id, message: failure.message, expected: failure.expected, actual: failure.actual, snapshot } })
      break
    }
  }
} catch (e) {
  log('error', `실행기 오류: ${(e as Error)?.message ?? e}`)
} finally {
  recording = false
  await recorder
  await pointerPoller
  send({ type: 'end', durationSec: sec() })
  await chain
  await task.finish({ keep: [] })
}

// ego-browser CLI 부르기
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/**
 * Ego 안에서 TS 스크립트 하나를 실행한다. 스크립트는 globalThis.TESTORBIT 으로 설정을 받는다.
 * (ego-browser nodejs 는 환경 변수와 인자를 넘겨 주지 않는다)
 */
export function runEgoScript(scriptPath: string, config: object) {
  // 명령줄에는 ASCII만 싣는다 (한글 등은 \uXXXX 로)
  const json = JSON.stringify(config).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  const code = `globalThis.TESTORBIT = ${json}; await import(${JSON.stringify(pathToFileURL(scriptPath).href)})`
  return spawn('ego-browser', ['nodejs', '-e', code], { windowsHide: true })
}

/** 끝날 때까지 기다리고, 실패하면 출력 끝부분을 담아 던진다 */
export function waitForExit(child: ReturnType<typeof spawn>): Promise<void> {
  let output = ''
  child.stdout?.on('data', (d) => (output += d))
  child.stderr?.on('data', (d) => (output += d))
  return new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(output.trim().slice(-500) || `ego-browser 종료 코드 ${code}`))))
  })
}

/** 프로세스를 끝낸다. Windows는 child.kill()이 자식 프로세스까지 끝내지 못해 taskkill로 트리째 끝낸다 */
export function killTree(child: ChildProcess) {
  if (process.platform === 'win32' && child.pid) {
    // child.kill()을 먼저 하면 부모가 사라져 /T가 자식을 못 찾는다. taskkill이 실패할 때만 kill()
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, (err) => err && child.kill())
  } else child.kill()
}

/** signal이 중단되면 child를 끝낸다. 이미 중단된 신호면 바로, child가 먼저 끝나면 리스너를 걷는다 */
export function killOnAbort(child: ChildProcess, signal?: AbortSignal) {
  if (!signal) return
  if (signal.aborted) return killTree(child)
  const onAbort = () => killTree(child)
  signal.addEventListener('abort', onAbort, { once: true })
  child.once('exit', () => signal.removeEventListener('abort', onAbort))
}

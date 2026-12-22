// 로컬 주소(localhost:포트)의 소스 폴더 추정: 그 포트를 쓰는 프로세스의 실행 명령에서 프로젝트 루트를 찾는다.
// 화면은 이 값을 칸에 미리 채우기만 하고, 저장은 사용자가 확인한 뒤에 한다.
import { execFile } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { win32 } from 'node:path'

const markers = ['package.json', 'pom.xml', 'build.gradle', 'build.gradle.kts', '.git']

/** 실행 명령의 절대 경로들(실행 파일 자체는 빼고)에서 위로 올라가며 표시 파일이 있는 첫 폴더. 없으면 null */
export function projectRootFromCommandLine(cmd: string, has: (dir: string, name: string) => boolean): string | null {
  const tokens = [...cmd.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]).slice(1)
  const paths = tokens
    .flatMap((t) => t.split(';')) // 자바 클래스패스
    .map((t) => t.replace(/^--?[\w-]+=/, '').replaceAll('/', '\\'))
    .filter((t) => /^[A-Za-z]:\\/.test(t))
  for (const p of paths) {
    // node_modules 안의 도구(vite 등)는 그 앞이 프로젝트다
    let dir = win32.normalize(p.split(/\\node_modules\\/i)[0])
    for (;;) {
      if (markers.some((m) => has(dir, m))) return dir
      const up = win32.dirname(dir)
      if (up === dir) break
      dir = up
    }
  }
  return null
}

const localHost = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** url이 이 PC 주소면 그 포트를 듣는 프로세스의 프로젝트 폴더. 못 찾으면 null */
export async function findSourceDir(url: string): Promise<string | null> {
  // shortcut: Windows(PowerShell)만 지원, 맥·리눅스 배포 때 lsof/ps로 확장
  if (process.platform !== 'win32') return null
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (!localHost.test(u.hostname)) return null
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80))
  const script = `$c = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { (Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)").CommandLine }`
  const cmd = await new Promise<string>((resolve) =>
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 15000, windowsHide: true }, (err, stdout) => resolve(err ? '' : stdout.trim())),
  )
  const dir = cmd && projectRootFromCommandLine(cmd, (d, m) => existsSync(win32.join(d, m)))
  if (!dir) return null
  try {
    return realpathSync.native(dir) // 3TOP_N~1 같은 짧은 이름을 원래 이름으로
  } catch {
    return dir
  }
}

// 필요한 도구(ego-browser, claude, git) 설치 점검
import { execFile } from 'node:child_process'

export type Tools = { ego: string | null; claude: string | null; git: string | null }

/** 출력의 첫 비어 있지 않은 줄 (없으면 null) */
export function firstLine(out: string): string | null {
  return out.split('\n').map((l) => l.trim()).find(Boolean) ?? null
}

/** 컴퓨터 PATH와 사용자 PATH를 합친다. %VAR% 펼치고, 빈 항목·중복(대소문자 무시) 제거 */
export function mergePath(machine: string, user: string): string {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of `${machine};${user}`.split(';')) {
    const p = raw.replace(/%([^%]+)%/g, (m, v: string) => process.env[v] ?? m).trim()
    if (p && !seen.has(p.toLowerCase())) {
      seen.add(p.toLowerCase())
      out.push(p)
    }
  }
  return out.join(';')
}

const version = (cmd: string) =>
  new Promise<string | null>((resolve) => {
    // 버전이 stderr로 나오는 도구도 있다
    execFile(cmd, ['--version'], { timeout: 15000, windowsHide: true }, (err, stdout, stderr) => {
      resolve(err ? null : firstLine(`${stdout}${stderr}`))
    })
  })

export async function checkTools(): Promise<Tools> {
  const [ego, claude, git] = await Promise.all([version('ego-browser'), version('claude'), version('git')])
  return { ego, claude, git }
}

const readPath = (scope: 'Machine' | 'User') =>
  new Promise<string>((resolve) => {
    execFile('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;[Environment]::GetEnvironmentVariable('Path','${scope}')`], { timeout: 15000, windowsHide: true }, (err, stdout) => {
      resolve(err ? '' : stdout.trim())
    })
  })

/** 새로 설치한 도구를 찾도록 레지스트리의 PATH를 다시 읽어 이 프로세스에 반영한다 */
export async function refreshPath(): Promise<void> {
  const [machine, user] = await Promise.all([readPath('Machine'), readPath('User')])
  if (machine || user) process.env.PATH = mergePath(`${machine};${user}`, process.env.PATH ?? '')
}

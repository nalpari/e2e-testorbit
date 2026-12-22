// Windows 셸 도움: 탐색기로 열기, 다운로드 폴더 찾기
import { execFile, spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

// explorer.exe는 성공해도 종료 코드 1을 줄 수 있어, 종료 코드는 보지 않고 실행 실패(error)만 실패로 본다
const explorer = (args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const p = spawn('explorer.exe', args, { stdio: 'ignore', windowsHide: false, windowsVerbatimArguments: true })
    p.once('error', reject)
    p.once('spawn', () => resolve())
    p.unref()
  })

// 인자를 그대로 넘기므로(verbatim) 공백이 있는 경로는 직접 따옴표로 감싼다
export const openPath = (p: string) => explorer([`"${p}"`])
export const revealPath = (p: string) => explorer([`/select,"${p}"`])

// PowerShell은 콘솔 코드 페이지(CP949)로 출력하므로 UTF-8로 맞춰야 한글 경로가 깨지지 않는다
let downloads: string | undefined
export const downloadsDir = () =>
  downloads
    ? Promise.resolve(downloads)
    : new Promise<string>((resolve) => {
        execFile('powershell', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8;(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"], { timeout: 15000, windowsHide: true }, (err, stdout) => {
          const found = err ? '' : stdout.trim()
          if (found) downloads = found // 성공한 값만 캐시한다
          resolve(found || join(homedir(), 'Downloads'))
        })
      })

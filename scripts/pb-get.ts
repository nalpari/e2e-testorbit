// pnpm pb:get: 고정한 PocketBase를 받아 sha256을 확인하고 pocketbase/pocketbase.exe 만 꺼낸다.
// 이미 같은 버전이 있으면 아무것도 하지 않는다.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PB_DIR, PB_EXE, PB_SHA256, PB_VERSION, PB_ZIP_URL } from '../pocketbase/paths.ts'

if (existsSync(PB_EXE) && execFileSync(PB_EXE, ['--version'], { encoding: 'utf8' }).includes(PB_VERSION)) {
  console.log(`PocketBase ${PB_VERSION}이 이미 있습니다: ${PB_EXE}`)
  process.exit(0)
}

console.log(`PocketBase ${PB_VERSION} 받는 중… ${PB_ZIP_URL}`)
const res = await fetch(PB_ZIP_URL)
if (!res.ok) {
  console.error(`받지 못했습니다 (HTTP ${res.status}).`)
  process.exit(1)
}
const zip = Buffer.from(await res.arrayBuffer())
const hash = createHash('sha256').update(zip).digest('hex')
if (hash !== PB_SHA256) {
  console.error(`받은 파일의 sha256이 다릅니다. 풀지 않고 멈춥니다.\n  기대: ${PB_SHA256}\n  실제: ${hash}`)
  process.exit(1)
}

const zipPath = join(PB_DIR, 'pocketbase.zip')
await writeFile(zipPath, zip)
// Windows 기본 tar(bsdtar)는 zip도 푼다. Git Bash의 tar는 zip을 못 풀어서 System32의 것을 직접 쓴다
const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
execFileSync(tar, ['-xf', zipPath, '-C', PB_DIR, 'pocketbase.exe'])
await rm(zipPath)
console.log(`받았습니다: ${PB_EXE}`)

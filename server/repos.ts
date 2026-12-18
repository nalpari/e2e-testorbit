// GitHub 저장소를 소스로 쓸 때: 이 PC의 gh 로그인으로 그 브랜치의 최신 커밋만 data/repos 에 받아 둔다(읽기 전용으로 쓴다).
// TestOrbit은 토큰을 저장하지 않는다. git이 인증이 필요하면 `gh auth git-credential`에 묻는다.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { SourceRepo } from '../shared/project.ts'
import { DATA_DIR } from './runs.ts'

const REPOS_DIR = join(DATA_DIR, 'repos')
// 다른 자격 증명 도우미(창이 뜨는 것)는 끄고 gh만 쓴다. 비밀번호 묻는 창도 띄우지 않는다
const auth = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential']

function git(args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile('git', [...auth, ...args], { cwd, timeout: 180000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) =>
      err ? reject(new Error((stderr || err.message).trim().split('\n').at(-1))) : resolve(stdout.trim()),
    ),
  )
}

const url = (r: SourceRepo) => `https://github.com/${r.repo}.git`

/** 저장소와 브랜치에 접근할 수 있으면 null, 아니면 사람이 읽을 이유 */
export async function repoError(r: SourceRepo): Promise<string | null> {
  try {
    const out = await git(['ls-remote', url(r), r.branch ? `refs/heads/${r.branch}` : 'HEAD'])
    return out ? null : `'${r.branch}' 브랜치가 없습니다.`
  } catch {
    return '저장소에 접근할 수 없습니다. 이름을 확인하고, 비공개 저장소면 이 PC에서 gh auth login 으로 로그인하세요.'
  }
}

const queue = new Map<string, Promise<unknown>>()

/** 그 브랜치의 최신 커밋을 받아 폴더와 커밋을 돌려준다. 같은 저장소는 한 번에 하나씩 */
export function syncRepo(r: SourceRepo): Promise<{ dir: string; sha: string }> {
  const dir = join(REPOS_DIR, r.repo.replace('/', '__'))
  const job = (queue.get(dir) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      if (!existsSync(join(dir, '.git'))) {
        await mkdir(dir, { recursive: true })
        await git(['init', '-q'], dir)
        await git(['remote', 'add', 'origin', url(r)], dir)
      }
      await git(['fetch', '-q', '--depth', '1', 'origin', r.branch ? `refs/heads/${r.branch}` : 'HEAD'], dir)
      await git(['checkout', '-q', '--force', '--detach', 'FETCH_HEAD'], dir)
      return { dir, sha: await git(['rev-parse', 'HEAD'], dir) }
    })
  queue.set(dir, job)
  return job
}

// 권한 테스트용 PocketBase. 임시 폴더와 빈 포트로 띄우고, 저장소의 마이그레이션을 적용한다.
// 개발용 PocketBase(pnpm pb, pocketbase/pb_data)와는 데이터가 섞이지 않는다.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import PocketBase, { type CollectionModel } from 'pocketbase'
import { PB_EXE, PB_HOOKS, PB_MIGRATIONS } from './paths.ts'

export interface TestPb {
  url: string
  /** 슈퍼유저로 로그인한 클라이언트. 규칙을 거치지 않고 테스트 준비를 할 때 쓴다 */
  superuser(): Promise<PocketBase>
  /** users 컬렉션 설정(슈퍼유저로 읽음). 규칙이 아닌 설정값을 확인할 때 쓴다 */
  usersCollection(): Promise<CollectionModel>

  stop(): Promise<void>
}

// 테스트 PocketBase 안에서만 쓰는 슈퍼유저. 테스트가 끝나면 폴더째 지워진다
const SU_EMAIL = 'superuser@test.local'
const SU_PASSWORD = 'test-superuser-pass'

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo
      srv.close(() => resolve(port))
    })
  })
}

export async function startTestPb(): Promise<TestPb> {
  if (!existsSync(PB_EXE)) throw new Error('pocketbase.exe가 없습니다. 먼저 pnpm pb:get을 실행하세요.')
  const dir = await mkdtemp(join(tmpdir(), 'testorbit-pb-'))
  execFileSync(PB_EXE, ['superuser', 'upsert', SU_EMAIL, SU_PASSWORD, '--dir', dir, '--migrationsDir', PB_MIGRATIONS, '--hooksDir', PB_HOOKS], { stdio: 'ignore' })
  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  const child = spawn(PB_EXE, ['serve', '--http', `127.0.0.1:${port}`, '--dir', dir, '--migrationsDir', PB_MIGRATIONS, '--hooksDir', PB_HOOKS, '--dev=false'], {
    stdio: 'ignore',
  })

  const stop = async () => {
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
    // 프로세스가 끝난 직후에는 Windows가 파일을 잠깐 잡고 있을 수 있어 몇 번 다시 시도한다
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }

  // /api/health 가 200 이 될 때까지 최대 10초 기다린다
  const deadline = Date.now() + 10_000
  for (;;) {
    if (child.exitCode !== null) {
      await stop()
      throw new Error(`테스트 PocketBase가 바로 꺼졌습니다(종료 코드 ${child.exitCode}).`)
    }
    const ok = await fetch(`${url}/api/health`).then((r) => r.ok, () => false)
    if (ok) break
    if (Date.now() > deadline) {
      await stop()
      throw new Error('테스트 PocketBase가 10초 안에 뜨지 않았습니다.')
    }
    await new Promise((r) => setTimeout(r, 100))
  }

   const superuser = async () => {
    const su = new PocketBase(url)
    await su.collection('_superusers').authWithPassword(SU_EMAIL, SU_PASSWORD)
    return su
  }

  return {
    url,
    superuser,
    async usersCollection() {
      return (await superuser()).collections.getOne('users')
    },
    stop,
  }
}

/** 가입한 뒤 로그인까지 한 클라이언트 */
export async function signUp(url: string, email: string, password = 'testpass1234'): Promise<PocketBase> {
  const pb = new PocketBase(url)
  await pb.collection('users').create({ email, password, passwordConfirm: password, emailVisibility: true })
  await pb.collection('users').authWithPassword(email, password)
  return pb
}

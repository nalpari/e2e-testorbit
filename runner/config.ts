// 실행 프로그램 설정 파일(%APPDATA%\TestOrbit\runner.json): PocketBase 주소와 로그인 토큰. 비밀번호는 저장하지 않는다.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export interface RunnerConfig {
  pbUrl: string
  token: string
  record: { id: string; email: string }
}

/** 설정 파일 위치. 테스트는 TESTORBIT_RUNNER_CONFIG로 다른 곳을 쓴다 */
export const configPath = () => process.env.TESTORBIT_RUNNER_CONFIG || join(process.env.APPDATA ?? '.', 'TestOrbit', 'runner.json')

/** 없거나 깨졌으면 null (처음부터 다시 로그인) */
export async function readConfig(path = configPath()): Promise<RunnerConfig | null> {
  try {
    const c = JSON.parse(await readFile(path, 'utf8')) as RunnerConfig
    return c.pbUrl && c.token && c.record?.id ? c : null
  } catch {
    return null
  }
}

export async function writeConfig(c: RunnerConfig, path = configPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(c, null, 2), 'utf8')
}

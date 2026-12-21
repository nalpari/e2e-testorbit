// 실행 프로그램 로그인: 저장해 둔 토큰으로 이어서 쓰고, 없거나 거절되면 터미널에서 주소·이메일·비밀번호를 묻는다.
import { createInterface } from 'node:readline/promises'
import PocketBase, { type RecordModel } from 'pocketbase'
import { configPath, readConfig, writeConfig } from './config.ts'

const DEFAULT_URL = 'http://127.0.0.1:8090'

/** 토큰이 거절됐거나 회원이 없어졌으면 true(다시 로그인). 연결 실패·서버 오류는 false */
export function needsLogin(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status
  return status === 401 || status === 403 || status === 404
}

/**
 * 입력한 PocketBase 주소를 정리한다. 뒤에 붙은 경로(/_/ 등)와 빈칸은 떼고 "http(s)://호스트:포트"만 남긴다.
 * 모양이 틀리면 null(http:// 없음, 127.0.0.1.8090처럼 쌍점 대신 점)
 */
export function normalizePbUrl(input: string): string | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  // 숫자와 점으로만 된 호스트는 IPv4여야 한다(점이 세 개)
  if (/^[\d.]+$/.test(url.hostname) && url.hostname.split('.').length !== 4) return null
  return url.origin
}

const statusOf = (err: unknown) => (err as { status?: number } | null)?.status

function connectError(url: string, err: unknown): Error {
  if (statusOf(err) === 0) return new Error(`PocketBase(${url})에 연결하지 못했습니다. pnpm pb가 켜져 있는지 확인하세요.`)
  return err instanceof Error ? err : new Error(String(err))
}

function client(url: string) {
  const pb = new PocketBase(url)
  pb.autoCancellation(false) // 실행 프로그램은 같은 요청을 여러 번 보내도 앞 요청을 취소하지 않는다
  return pb
}

/** 비밀번호를 화면에 보이지 않게 한 줄 읽는다 */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    process.stdout.write(question)
    let value = ''
    stdin.setRawMode?.(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.off('data', onData)
          stdin.setRawMode?.(false)
          stdin.pause()
          process.stdout.write('\n')
          return resolve(value)
        }
        if (ch === '\u0003') {
          stdin.setRawMode?.(false)
          return reject(new Error('취소했습니다.'))
        }
        if (ch === '\b' || ch === '\u007f') value = value.slice(0, -1)
        else value += ch
      }
    }
    stdin.on('data', onData)
  })
}

async function loginInteractive(lastUrl: string | undefined, path: string): Promise<PocketBase> {
  for (;;) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const typed = (await rl.question(`PocketBase 주소 (Enter = ${lastUrl ?? DEFAULT_URL}): `)).trim() || lastUrl || DEFAULT_URL
    const url = normalizePbUrl(typed)
    if (!url) {
      rl.close()
      console.log(`주소 모양이 맞지 않습니다: ${typed}. 예: ${DEFAULT_URL}`)
      lastUrl = undefined
      continue
    }
    const email = (await rl.question('이메일: ')).trim()
    rl.close()
    const password = await askHidden('비밀번호: ')
    const pb = client(url)
    try {
      await pb.collection('users').authWithPassword(email, password)
      await writeConfig({ pbUrl: url, token: pb.authStore.token, record: { id: pb.authStore.record!.id, email } }, path)
      return pb
    } catch (e) {
      const wrongPassword = statusOf(e) === 400
      console.log(wrongPassword ? '이메일 또는 비밀번호가 맞지 않습니다. 다시 입력해 주세요.' : connectError(url, e).message)
      // 연결이 안 된 주소는 다음 질문의 기본값으로 다시 내밀지 않는다
      lastUrl = wrongPassword ? url : undefined
    }
  }
}

/** 로그인된 PocketBase 연결. 켤 때마다 토큰을 갱신한다(유효기간 5일) */
export async function connect(path = configPath()): Promise<PocketBase> {
  const saved = await readConfig(path)
  if (saved) {
    const pb = client(saved.pbUrl)
    pb.authStore.save(saved.token, saved.record as unknown as RecordModel)
    try {
      await pb.collection('users').authRefresh()
      await writeConfig({ ...saved, token: pb.authStore.token }, path)
      return pb
    } catch (e) {
      if (!needsLogin(e)) throw connectError(saved.pbUrl, e)
      console.log('로그인이 만료됐습니다. 다시 로그인해 주세요.')
    }
  }
  return loginInteractive(saved?.pbUrl, path)
}

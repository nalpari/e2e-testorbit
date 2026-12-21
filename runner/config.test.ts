import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readConfig, writeConfig, type RunnerConfig } from './config.ts'
import { needsLogin, normalizePbUrl } from './login.ts'

describe('runner.json', () => {
  let dir: string
  const config: RunnerConfig = { pbUrl: 'http://127.0.0.1:8090', token: 'tok', record: { id: 'u1', email: 'a@test.local' } }

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'testorbit-runner-'))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('쓴 값을 그대로 읽고, 폴더가 없으면 만든다', async () => {
    const path = join(dir, 'TestOrbit', 'runner.json')
    await writeConfig(config, path)
    expect(await readConfig(path)).toEqual(config)
    expect(await readFile(path, 'utf8')).not.toMatch(/password/i)
  })

  it('없거나 깨진 파일은 null', async () => {
    expect(await readConfig(join(dir, 'none.json'))).toBeNull()
    const broken = join(dir, 'broken.json')
    await writeFile(broken, '{ 깨짐', 'utf8')
    expect(await readConfig(broken)).toBeNull()
  })
})

describe('needsLogin', () => {
  it.each([[401], [403], [404]])('%i → 다시 로그인', (status) => expect(needsLogin({ status })).toBe(true))
  it.each([[0], [500]])('%i → 로그인 문제가 아님', (status) => expect(needsLogin({ status })).toBe(false))
  it('그 밖의 오류 → false', () => expect(needsLogin(new Error('x'))).toBe(false))
})

describe('normalizePbUrl', () => {
  it('뒤에 붙은 경로와 빈칸을 떼고 주소만 남긴다', () => {
    expect(normalizePbUrl(' http://127.0.0.1:8090/_/ ')).toBe('http://127.0.0.1:8090')
    expect(normalizePbUrl('http://127.0.0.1:8090/')).toBe('http://127.0.0.1:8090')
    expect(normalizePbUrl('https://pb.example.com')).toBe('https://pb.example.com')
  })
  it('모양이 틀리면 null', () => {
    expect(normalizePbUrl('http://127.0.0.1.8090')).toBeNull() // 쌍점 대신 점
    expect(normalizePbUrl('127.0.0.1:8090')).toBeNull() // http:// 없음
    expect(normalizePbUrl('그냥 글자')).toBeNull()
  })
})

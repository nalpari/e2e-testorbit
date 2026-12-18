import type { IncomingMessage } from 'node:http'
import { describe, expect, it } from 'vitest'
import { trusted } from './trust.ts'

const req = (method: string, headers: Record<string, string>) => ({ method, headers }) as unknown as IncomingMessage
const json = { 'content-type': 'application/json' }

describe('trusted', () => {
  it('이 PC 주소로 온 요청은 받는다', () => {
    expect(trusted(req('GET', { host: 'localhost:4317' }))).toBe(true)
    expect(trusted(req('POST', { host: '127.0.0.1:4317', origin: 'http://localhost:5180', ...json }))).toBe(true)
  })
  it('Host가 다른 주소면 막는다 (DNS 리바인딩)', () => {
    expect(trusted(req('GET', { host: 'evil.example:4317' }))).toBe(false)
  })
  it('다른 사이트에서 보낸 POST와 JSON이 아닌 POST는 막는다', () => {
    expect(trusted(req('POST', { host: 'localhost:4317', origin: 'https://evil.example', ...json }))).toBe(false)
    expect(trusted(req('POST', { host: 'localhost:4317', origin: 'http://localhost:5180', 'content-type': 'text/plain' }))).toBe(false)
  })
  it('화면(Next)이 넘겨준 요청은 원래 Host(x-forwarded-host)도 이 PC 주소여야 한다', () => {
    // Next 전달은 Host를 127.0.0.1:4317로 바꾸고 원래 Host를 x-forwarded-host에 담는다
    expect(trusted(req('GET', { host: '127.0.0.1:4317', 'x-forwarded-host': 'localhost:5180' }))).toBe(true)
    expect(trusted(req('GET', { host: '127.0.0.1:4317', 'x-forwarded-host': 'evil.example:5180' }))).toBe(false)
    expect(trusted(req('GET', { host: '127.0.0.1:4317', 'x-forwarded-host': '192.168.0.10:5180' }))).toBe(false)
    expect(trusted(req('POST', { host: '127.0.0.1:4317', 'x-forwarded-host': 'evil.example:5180', origin: 'http://localhost:5180', ...json }))).toBe(false)
  })
})

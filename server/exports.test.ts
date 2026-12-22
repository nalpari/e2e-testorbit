import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { addRecord, exportFileName, type ExportRecord } from './exports.ts'

const rec = (file: string): ExportRecord => ({ id: file, runId: 'r', title: 't', file, createdAt: '2026-12-17T00:00:00Z' })

describe('exportFileName', () => {
  it('바꿔야 할 글자를 _로 바꾼다', () => {
    expect(exportFileName('장바구니: 담기/확인?', '20261217-1')).toBe('장바구니_ 담기_확인_-20261217-1.html')
  })
  it('제목은 80자까지', () => {
    const n = exportFileName('가'.repeat(120), '20261217-1')
    expect(n.length).toBeLessThanOrEqual(80 + '-20261217-1.html'.length)
  })
  it('빈 제목', () => {
    expect(exportFileName('  ', '20261217-1')).toBe('testorbit-20261217-1.html')
  })
})

describe('addRecord', () => {
  it('최대 30개', () => {
    let list: ExportRecord[] = []
    for (let i = 0; i < 31; i++) list = addRecord(list, rec(`f${i}`))
    expect(list).toHaveLength(30)
    expect(list[0].file).toBe('f30')
  })
  it('같은 file은 하나만 남고 맨 앞', () => {
    const list = addRecord(addRecord(addRecord([], rec('a')), rec('b')), rec('a'))
    expect(list.map((r) => r.file)).toEqual(['a', 'b'])
  })
})

describe('listExports', () => {
  const dir = mkdtemp(join(tmpdir(), 'testorbit-exp-'))
  afterEach(() => vi.unstubAllEnvs())
  afterAll(async () => rm(await dir, { recursive: true, force: true }))
  it('marks missing files', async () => {
    const d = await dir
    vi.stubEnv('TESTORBIT_DATA', d)
    vi.resetModules()
    const real = join(d, 'real.html')
    await writeFile(real, 'x')
    await writeFile(join(d, 'exports.json'), JSON.stringify([rec(real), rec(join(d, 'gone.html'))]))
    const { listExports } = await import('./exports.ts')
    expect((await listExports()).map((e) => e.missing)).toEqual([false, true])
  })
  it('깨진 기록(JSON이지만 배열 아님)은 빈 목록, 던지지 않음', async () => {
    const d = await dir
    vi.stubEnv('TESTORBIT_DATA', d)
    vi.resetModules()
    await writeFile(join(d, 'exports.json'), '{}')
    const { listExports } = await import('./exports.ts')
    expect(await listExports()).toEqual([])
  })
  it('깨진 기록을 고쳐 쓰기 전에 .bak으로 남긴다', async () => {
    const d = await dir
    vi.stubEnv('TESTORBIT_DATA', d)
    vi.resetModules()
    await writeFile(join(d, 'exports.json'), 'not json')
    const { removeExport } = await import('./exports.ts')
    await removeExport('x')
    expect(await readFile(join(d, 'exports.json.bak'), 'utf8')).toBe('not json')
  })
})

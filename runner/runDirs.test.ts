import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { removeOldRunDirs } from './run.ts'

describe('removeOldRunDirs', () => {
  let root: string
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'testorbit-rundirs-'))
  })
  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('10분 넘게 남은 실행 폴더만 지우고, 다른 폴더와 최근 폴더는 둔다', async () => {
    const old = join(root, 'testorbit-run-old')
    const fresh = join(root, 'testorbit-run-fresh')
    const other = join(root, 'something-else')
    for (const d of [old, fresh, other]) {
      await mkdir(join(d, 'screenshots'), { recursive: true })
      await writeFile(join(d, 'screenshots', '1.png'), 'x')
    }
    const longAgo = new Date(Date.now() - 20 * 60_000)
    await utimes(old, longAgo, longAgo)
    await utimes(other, longAgo, longAgo)
    expect(await removeOldRunDirs(root)).toBe(1)
    expect((await readdir(root)).sort()).toEqual(['something-else', 'testorbit-run-fresh'])
  })
})

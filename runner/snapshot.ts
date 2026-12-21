// Ego 브라우저 안에서 도는 짧은 스크립트: 대상 URL을 열고 접근성 스냅숏을 파일로 남긴다.
// AI가 실제 화면의 글자와 역할을 보고 선택자를 고르도록 단계 생성 전에 한 번 돈다.
import { writeFile } from 'node:fs/promises'

interface SnapshotPage {
  goto(url: string, opts?: { timeout?: number }): Promise<unknown>
  snapshot(opts?: { scope?: 'full_page' }): Promise<string>
}
interface EgoTask {
  page(label: string): SnapshotPage
  finish(opts: { keep: string[] }): Promise<unknown>
}
declare const taskSpace: (name: string) => Promise<EgoTask>

const cfg = (globalThis as unknown as { TESTORBIT: { url: string; out: string; name: string } }).TESTORBIT
const task = await taskSpace(cfg.name)
try {
  const page = task.page('p1')
  await page.goto(cfg.url, { timeout: 20000 })
  await writeFile(cfg.out, await page.snapshot({ scope: 'full_page' }), 'utf8')
} finally {
  await task.finish({ keep: [] })
}

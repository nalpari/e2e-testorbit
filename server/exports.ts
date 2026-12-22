// 내보내기 기록: 다운로드\TestOrbit에 HTML을 저장하고 data/exports.json에 목록을 남긴다
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RunRecord } from '../shared/run.ts'
import { exportRun } from './report.ts'
import { DATA_DIR } from './runs.ts'
import { downloadsDir } from './winshell.ts'

export interface ExportRecord { id: string; runId: string; title: string; file: string; createdAt: string }
export type ExportItem = ExportRecord & { missing: boolean; size: number }

const FILE = join(DATA_DIR, 'exports.json')

// 파일 이름에 못 쓰는 제어 문자도 지우는 것이 목적이라 의도된 정규식
export function exportFileName(title: string, runId: string): string {
  // eslint-disable-next-line no-control-regex
  const name = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().replace(/^\.+|\.+$/g, '').trim().slice(0, 80).trim()
  return name ? `${name}-${runId}.html` : `testorbit-${runId}.html`
}

export function addRecord(list: ExportRecord[], rec: ExportRecord, max = 30): ExportRecord[] {
  return [rec, ...list.filter((r) => r.file !== rec.file)].slice(0, max)
}

function read(): ExportRecord[] {
  try {
    const data: unknown = JSON.parse(readFileSync(FILE, 'utf8'))
    return Array.isArray(data) ? (data as ExportRecord[]) : []
  } catch {
    return []
  }
}
async function write(list: ExportRecord[]) {
  // 깨진 기록 파일은 덮어쓰기 전에 .bak으로 남긴다(없는 파일은 그냥 새로 만든다)
  const old = await readFile(FILE, 'utf8').catch(() => null)
  const valid = (() => {
    try {
      return Array.isArray(JSON.parse(old ?? '[]'))
    } catch {
      return false
    }
  })()
  if (old !== null && !valid) await writeFile(`${FILE}.bak`, old, 'utf8')
  await writeFile(FILE, JSON.stringify(list, null, 2), 'utf8')
}

const item = async (r: ExportRecord): Promise<ExportItem> => {
  const s = await stat(r.file).catch(() => null)
  return { ...r, missing: !s, size: s?.size ?? 0 }
}

export async function saveExport(run: RunRecord): Promise<ExportItem> {
  const dir = join(await downloadsDir(), 'TestOrbit')
  await mkdir(dir, { recursive: true })
  const file = join(dir, exportFileName(run.title, run.id))
  await writeFile(file, await exportRun(run), 'utf8')
  const rec: ExportRecord = { id: randomUUID().slice(0, 8), runId: run.id, title: run.title, file, createdAt: new Date().toISOString() }
  await mkdir(DATA_DIR, { recursive: true })
  await write(addRecord(read(), rec))
  return item(rec)
}

export const listExports = () => Promise.all(read().map(item))

export const findExport = (id: string) => read().find((r) => r.id === id)

export const removeExport = (id: string) => write(read().filter((r) => r.id !== id))

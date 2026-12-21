// AI 단계 생성: 대상 페이지 스냅숏을 찍고, 이 PC의 Claude Code CLI(`claude -p`)에게 단계 JSON을 받아 온다.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stepTypes, type Step } from '../shared/steps.ts'
import { killOnAbort, killTree, runEgoScript, waitForExit } from './ego.ts'

const schema = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { enum: stepTypes },
          title: { type: 'string' },
          target: { type: 'string' },
          value: { type: 'string' },
        },
        required: ['type', 'title'],
      },
    },
  },
  required: ['steps'],
}

async function pageSnapshot(url: string, signal?: AbortSignal): Promise<string> {
  const id = randomUUID().slice(0, 8)
  const out = join(tmpdir(), `testorbit-snapshot-${id}.txt`).replaceAll('\\', '/')
  const child = runEgoScript(join(import.meta.dirname, 'snapshot.ts'), { url, out, name: `TestOrbit snapshot ${id}` })
  killOnAbort(child, signal)
  await waitForExit(child)
  try {
    return await readFile(out, 'utf8')
  } finally {
    await rm(out, { force: true })
  }
}

function prompt(url: string, goal: string, snapshot: string) {
  return `너는 웹 E2E 테스트 단계를 만드는 도우미다. 아래 목표를 확인하는 테스트 단계를 JSON으로만 답한다.

대상 URL: ${url}
목표: ${goal}

단계 종류(정확히 이 10개만):
- goto: value=열 주소(대상 URL 기준 상대 경로 가능). 첫 단계는 대상 URL을 여는 goto.
- click: target=클릭할 요소의 선택자
- fill: target=입력칸 선택자, value=넣을 글자
- select: target=선택 상자(<select>) 선택자, value=고를 항목의 보이는 글자나 값
- scroll: target=화면 안으로 가져올 요소 선택자, 또는 value=아래로 스크롤할 픽셀(최대 10000). 클릭·입력은 알아서 스크롤하므로 그 앞에는 넣지 않는다
- press: value=키(예: Enter), target=선택(없으면 현재 포커스)
- wait: target=보일 때까지 기다릴 선택자, 또는 value=밀리초(최대 30000)
- expectText: value=화면에 보여야 하는 글자
- expectVisible: target=화면에 보여야 하는 요소의 선택자
- expectUrl: value=주소에 들어 있어야 하는 글자

선택자 형식(Ego 브라우저): text=글자(부분 일치, 대소문자 무시), text="정확한 글자", loc=role:button[name='이름'], loc=role:link[name*='일부'], loc=css:.class, CSS 선택자.
선택자는 정확히 한 요소에 맞아야 한다. 같은 글자가 여러 곳에 있으면 role과 이름으로 좁히거나 ">> nth=0" 을 붙인다.
title은 사람이 읽을 짧은 한국어 문장. 목표의 결과를 expectText, expectVisible, expectUrl 중 하나로 마지막에 확인한다. 단계는 3~12개.
결제·주문·삭제처럼 되돌릴 수 없는 동작은 목표에 분명히 있을 때만 넣는다.

시작 페이지의 접근성 스냅숏(앞부분):
${snapshot.slice(0, 15000)}`
}

/**
 * claude -p 를 실행해 구조화된 결과(structured_output)를 받는다.
 * tools가 비면 도구 없이 돈다. restricted면 사용자·프로젝트 설정과 훅을 무시하고 파일 도구를 cwd 안으로 가둔다
 */
export function askClaude(text: string, opts: { schema: object; tools: string[]; cwd: string; timeoutMs: number; restricted?: boolean; signal?: AbortSignal }): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(opts.schema), '--tools', opts.tools.join(','), '--strict-mcp-config', '--no-session-persistence']
    if (opts.restricted) args.push('--restricted')
    const child = spawn('claude', args, { cwd: opts.cwd, windowsHide: true })
    let out = ''
    let err = ''
    const timer = setTimeout(() => killTree(child), opts.timeoutMs)
    killOnAbort(child, opts.signal)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', (e) => reject(new Error(`claude 실행 실패: ${e.message}`)))
    child.on('close', (code) => {
      clearTimeout(timer)
      try {
        const res = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: unknown }
        if (res.is_error || !res.structured_output) throw new Error(res.result || '빈 응답')
        resolve(res.structured_output)
      } catch (e) {
        reject(new Error(`claude 응답을 읽지 못했습니다 (종료 코드 ${code}): ${(e as Error).message} ${err.slice(-300)}`.trim()))
      }
    })
    child.stdin.end(text)
  })
}

export async function generateSteps(url: string, goal: string, signal?: AbortSignal): Promise<Step[]> {
  const snapshot = await pageSnapshot(url, signal).catch((e: Error) => `(스냅숏을 찍지 못했습니다: ${e.message.slice(0, 200)})`)
  signal?.throwIfAborted() // 스냅숏 단계에서 취소됐으면 claude를 시작하지 않는다
  const out = (await askClaude(prompt(url, goal, snapshot), { schema, tools: [], cwd: tmpdir(), timeoutMs: 180000, signal })) as { steps: Omit<Step, 'id'>[] }
  return out.steps.map((s, i) => ({ id: `s${i + 1}`, type: s.type, title: s.title, target: s.target || undefined, value: s.value || undefined }))
}

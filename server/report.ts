// 실행 결과를 HTML 파일 하나로 내보낸다. 단계 스크린샷을 안에 담아 서버 없이 열린다(녹화 프레임은 넣지 않는다).
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RunAnalysis, RunRecord } from '../shared/run.ts'
import { RUNS_DIR } from './runs.ts'

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => entities[c])
const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
const kindLabel: Record<RunAnalysis['kind'], string> = { app: '앱이 깨짐', test: '테스트가 옛날 것', unknown: '판단 못 함' }

/** shots: 스크린샷 파일 이름 → data URL. 없는 단계는 그림 없이 */
export function renderReport(run: RunRecord, shots: Record<string, string>): string {
  const passed = run.status === 'passed'
  const ok = run.steps.filter((s) => s.result === 'passed').length
  const started = new Date(run.startedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
  const steps = run.steps
    .map((s, i) => {
      const result = s.result === 'passed' ? '<span class="pass">성공</span>' : s.result === 'failed' ? '<span class="fail">실패</span>' : '<span class="mute">실행 안 함</span>'
      const shot = s.screenshot && shots[s.screenshot]
      return `<tr><td class="num">${i + 1}</td><td>${esc(s.title)}<div class="code">${esc(s.action)}</div></td><td>${result}</td><td class="num">${s.durationSec !== undefined ? `${s.durationSec}초` : ''}</td></tr>${shot ? `<tr class="shot"><td></td><td colspan="3"><img src="${shot}" alt="${i + 1}단계 뒤 화면" loading="lazy"></td></tr>` : ''}`
    })
    .join('')
  const f = run.failure
  const failed = f && run.steps.find((s) => s.id === f.stepId)
  const failure = f
    ? `<section><h2>실패</h2><p>${failed ? `${run.steps.indexOf(failed) + 1}단계 “${esc(failed.title)}”: ` : ''}${esc(f.message)}</p>${f.expected || f.actual ? `<dl><dt>기대</dt><dd>${esc(f.expected)}</dd><dt>실제</dt><dd>${esc(f.actual)}</dd></dl>` : ''}</section>`
    : ''
  const a = run.analysis
  const analysis = a
    ? `<section><h2>원인 분석 <small>(AI 추정)</small></h2><dl><dt>판단</dt><dd>${kindLabel[a.kind]}</dd><dt>원인</dt><dd>${esc(a.cause)}</dd><dt>고치는 법</dt><dd>${esc(a.fix)}</dd></dl>${a.locations.length ? `<ul>${a.locations.map((l) => `<li><span class="code">${esc(l.file)}${l.line ? `:${l.line}` : ''}</span> ${esc(l.note)}</li>`).join('')}</ul>` : ''}</section>`
    : ''
  const logs = run.logs.map((l) => `<div class="${l.level === 'error' ? 'fail' : ''}"><span class="mute">${clock(l.atSec)}</span> ${esc(l.text)}</div>`).join('')

  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(run.title)} · TestOrbit 실행 결과</title>
<style>
body{font-family:Pretendard,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:#1d1e21;background:#fff;max-width:960px;margin:40px auto;padding:0 24px;line-height:1.6;font-size:14px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 8px}small{font-weight:400;color:#6b6e75}
.meta{display:flex;flex-wrap:wrap;gap:4px 24px;color:#45484e}.meta b{font-weight:600}
.pass{color:#0f7b55;font-weight:600}.fail{color:#c2362b;font-weight:600}.mute{color:#8a8d94}
table{width:100%;border-collapse:collapse}td{border-top:1px solid #e6e7ea;padding:8px 6px;vertical-align:top}.num{width:1%;white-space:nowrap;color:#6b6e75;font-variant-numeric:tabular-nums}
.shot td{border-top:0;padding-top:0}img{max-width:100%;border:1px solid #e6e7ea;border-radius:6px}
.code,.logs{font-family:D2Coding,Consolas,monospace;font-size:12px;color:#6b6e75}.logs div{white-space:pre-wrap}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:0}dt{color:#6b6e75}dd{margin:0}
footer{margin-top:40px;color:#8a8d94;font-size:12px}
</style></head><body>
<h1>${esc(run.title)}</h1>
<div class="meta"><span>결과 <b class="${passed ? 'pass' : 'fail'}">${passed ? '성공' : '실패'}</b></span><span>단계 <b>${ok} / ${run.steps.length}</b> 성공</span><span>걸린 시간 <b>${clock(run.durationSec)}</b></span><span>실행 <b>${esc(started)}</b></span><span>대상 <span class="code">${esc(run.url)}</span></span></div>
${failure}${analysis}
<section><h2>단계</h2><table>${steps}</table></section>
<section><h2>로그</h2><div class="logs">${logs}</div></section>
<footer>TestOrbit에서 내보냄 · 실행 ${esc(run.id)}</footer>
</body></html>`
}

/** 실행 폴더의 단계 스크린샷을 읽어 담는다. 없는 파일은 건너뛴다 */
export async function exportRun(run: RunRecord): Promise<string> {
  const shots: Record<string, string> = {}
  for (const s of run.steps) {
    if (!s.screenshot || !/^[\w.-]+$/.test(s.screenshot)) continue
    const data = await readFile(join(RUNS_DIR, run.id, 'screenshots', s.screenshot)).catch(() => null)
    if (data) shots[s.screenshot] = `data:image/png;base64,${data.toString('base64')}`
  }
  return renderReport(run, shots)
}

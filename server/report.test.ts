import { describe, expect, it } from 'vitest'
import type { RunRecord } from '../shared/run.ts'
import { renderReport } from './report.ts'

const run = {
  id: 'r1',
  title: '<script>alert(1)</script> 장바구니',
  url: 'http://localhost:5173',
  status: 'failed',
  startedAt: '2026-12-16T05:00:00.000Z',
  durationSec: 3,
  stepCount: 2,
  frames: [],
  steps: [
    { id: 's1', type: 'goto', title: '열기', value: 'http://localhost:5173', action: 'goto http://localhost:5173', result: 'passed', screenshot: '1.png' },
    { id: 's2', type: 'click', title: '담기 누르기', target: 'text=담기', action: 'click text=담기', result: 'failed', screenshot: '2.png' },
  ],
  logs: [{ atSec: 1, level: 'error', text: '실패: <b>버튼</b>' }],
  failure: { stepId: 's2', message: '버튼을 찾지 못했습니다', expected: '버튼이 보임', actual: '없음' },
} as unknown as RunRecord

describe('renderReport', () => {
  const html = renderReport(run, { '1.png': 'data:image/png;base64,AAAA' })
  it('제목과 로그의 HTML을 이스케이프한다', () => {
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; 장바구니')
    expect(html).toContain('&lt;b&gt;버튼&lt;/b&gt;')
  })
  it('단계와 실패 내용이 들어간다', () => {
    expect(html).toContain('열기')
    expect(html).toContain('담기 누르기')
    expect(html).toContain('버튼을 찾지 못했습니다')
    expect(html).toContain('버튼이 보임')
  })
  it('스크린샷이 있는 단계만 그림을 담는다', () => {
    expect(html.match(/<img /g)).toHaveLength(1)
    expect(html).toContain('src="data:image/png;base64,AAAA"')
  })
})

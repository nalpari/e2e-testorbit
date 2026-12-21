import { describe, expect, it } from 'vitest'
import { ONLINE_MS, runnerBlock, runnerState } from './runner.ts'

const now = Date.parse('2026-12-21T06:00:00Z')
const seen = (msAgo: number, tools = { ego: 'ego 1', claude: 'claude 2', git: 'git 3' }) => ({ lastSeenAt: new Date(now - msAgo).toISOString().replace('T', ' '), ...tools })

describe('runnerState', () => {
  it('아직 못 읽었으면 확인 중', () => expect(runnerState(undefined, now)).toEqual({ kind: 'checking' }))
  it('레코드가 없으면 꺼짐', () => expect(runnerState(null, now)).toEqual({ kind: 'off' }))
  it('60초 넘게 소식이 없으면 꺼짐', () => expect(runnerState(seen(ONLINE_MS + 1000), now)).toEqual({ kind: 'off' }))
  it('방금 소식이 있으면 준비됨과 도구', () =>
    expect(runnerState(seen(5000), now)).toEqual({ kind: 'ready', tools: { ego: 'ego 1', claude: 'claude 2', git: 'git 3' } }))
})

describe('runnerBlock', () => {
  const ready = (claude: string, ego = 'ego 1') => runnerState(seen(1000, { ego, claude, git: '' }), now)
  it('꺼져 있으면 pnpm runner 안내', () =>
    expect(runnerBlock({ kind: 'off' }, 'claude')).toBe('내 PC 실행 프로그램이 꺼져 있습니다. 터미널에서 pnpm runner로 켜 주세요.'))
  it('Claude가 없으면 단계 만들기 막음', () =>
    expect(runnerBlock(ready(''), 'claude')).toBe('이 PC에 Claude Code가 없어 단계를 만들 수 없습니다. 설정에서 설치 안내를 보세요.'))
  it('Ego가 없으면 실행 막음', () => expect(runnerBlock(ready('c', ''), 'ego')).toBe('이 PC에 Ego 브라우저가 없어 실행할 수 없습니다. 설정에서 설치 안내를 보세요.'))
  it('준비됐거나 확인 중이면 막지 않음', () => {
    expect(runnerBlock(ready('c'), 'claude')).toBeNull()
    expect(runnerBlock({ kind: 'checking' }, 'claude')).toBeNull()
  })
})

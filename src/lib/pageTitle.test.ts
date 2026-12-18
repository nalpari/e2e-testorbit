import { describe, expect, it } from 'vitest'
import { pageTitle } from './pageTitle'

describe('pageTitle', () => {
  it.each([
    ['/app', '프로젝트'],
    ['/app/projects/p1', '프로젝트'],
    ['/app/projects/p1/tests/new', '새 테스트'],
    ['/app/projects/p1/tests/t1', '테스트'],
    ['/app/projects/p1/tests/t1/edit', '테스트 편집'],
    ['/app/runs/r1/live', '실행 화면'],
    ['/app/runs/r1/result', '실행 결과'],
    ['/app/history', '실행 기록'],
    ['/app/settings', '설정'],
    ['/app/settings/', '설정'],
    ['/app/unknown', ''],
  ])('%s → %s', (path, title) => expect(pageTitle(path)).toBe(title))
})

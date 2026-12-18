// 화면 위쪽 머리글 제목. 주소 모양마다 하나씩 정한다
const titles: [RegExp, string][] = [
  [/^\/app$/, '프로젝트'],
  [/^\/app\/projects\/[^/]+$/, '프로젝트'],
  [/^\/app\/projects\/[^/]+\/tests\/new$/, '새 테스트'],
  [/^\/app\/projects\/[^/]+\/tests\/[^/]+$/, '테스트'],
  [/^\/app\/projects\/[^/]+\/tests\/[^/]+\/edit$/, '테스트 편집'],
  [/^\/app\/runs\/[^/]+\/live$/, '실행 화면'],
  [/^\/app\/runs\/[^/]+\/result$/, '실행 결과'],
  [/^\/app\/history$/, '실행 기록'],
  [/^\/app\/settings$/, '설정'],
]

export function pageTitle(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return titles.find(([re]) => re.test(path))?.[1] ?? ''
}

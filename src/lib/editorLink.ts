/** VS Code에서 파일의 그 줄을 여는 링크. 예: vscode://file/C:/work/site/src/a.tsx:84 */
export function vscodeHref(sourceDir: string, file: string, line?: number) {
  const dir = sourceDir.replaceAll('\\', '/').replace(/\/+$/, '')
  return `vscode://file/${dir}/${file.replace(/^\/+/, '')}${line ? `:${line}` : ''}`
}

/** GitHub에서 분석한 커밋의 파일 그 줄을 여는 링크 */
export function githubHref(repo: string, sha: string, file: string, line?: number) {
  return `https://github.com/${repo}/blob/${sha}/${file.replace(/^\/+/, '')}${line ? `#L${line}` : ''}`
}

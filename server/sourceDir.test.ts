import { describe, expect, it } from 'vitest'
import { projectRootFromCommandLine } from './sourceDir.ts'

// 가짜 파일 시스템: 표시 파일이 있는 폴더 목록
const fs = (...dirs: string[]) => (dir: string, name: string) => dirs.includes(`${dir}\\${name}`)

describe('projectRootFromCommandLine', () => {
  it('vite: node_modules 앞 폴더', () => {
    const cmd = '"node"   "C:\\work\\shop\\frontend\\node_modules\\.bin\\\\..\\vite\\bin\\vite.js" --port 5173'
    expect(projectRootFromCommandLine(cmd, fs('C:\\work\\shop\\frontend\\package.json'))).toBe('C:\\work\\shop\\frontend')
  })
  it('Spring Boot: 클래스패스의 target\\classes에서 pom.xml이 있는 폴더', () => {
    const cmd = '"C:\\Program Files\\Java\\jdk-21\\bin\\java.exe" -cp C:\\work\\shop\\backend\\target\\classes;C:\\Users\\me\\.m2\\repository\\a.jar com.shop.App'
    expect(projectRootFromCommandLine(cmd, fs('C:\\work\\shop\\backend\\pom.xml'))).toBe('C:\\work\\shop\\backend')
  })
  it('실행 파일 자체의 경로는 보지 않는다', () => {
    expect(projectRootFromCommandLine('"C:\\tools\\app\\node.exe" server/index.ts', fs('C:\\tools\\app\\package.json'))).toBeNull()
  })
  it('절대 경로가 없거나 표시 파일을 못 찾으면 null', () => {
    expect(projectRootFromCommandLine('node server/index.ts', fs())).toBeNull()
    expect(projectRootFromCommandLine('node C:/temp/x/site.mjs', fs())).toBeNull()
  })
})

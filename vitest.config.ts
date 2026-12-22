import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  // data/repos 에 받아 둔 다른 저장소의 테스트, 앱 빌드 폴더에 복사된 server/ 테스트는 돌리지 않는다
  test: { exclude: [...configDefaults.exclude, 'data/**', 'src-tauri/**', '.next/**'] },
})

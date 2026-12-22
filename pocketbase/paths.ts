// PocketBase 버전·받는 주소와 이 저장소 안 경로. pnpm pb:get 과 권한 테스트가 함께 쓴다.
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PB_VERSION = '0.43.1'
// GitHub 릴리스에는 0.40.6까지만 있다(저장소 보관됨). pocketbase.io 문서가 안내하는 주소
export const PB_ZIP_URL = `https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_windows_amd64.zip`
// 2026-12-18에 위 주소에서 받은 zip의 sha256
export const PB_SHA256 = '79083543857919f18bb53a946f1635393ddfa48d0d0d1914c43e6f611dc0e91f'

/** 저장소의 pocketbase/ 폴더 */
export const PB_DIR = fileURLToPath(new URL('.', import.meta.url))
export const PB_EXE = join(PB_DIR, 'pocketbase.exe')
export const PB_MIGRATIONS = join(PB_DIR, 'pb_migrations')
export const PB_HOOKS = join(PB_DIR, 'pb_hooks')


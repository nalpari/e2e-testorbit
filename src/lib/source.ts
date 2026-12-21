// 프로젝트 소스 입력값: GitHub 저장소와 브랜치. 내 PC 폴더는 3단계 실행 프로그램이 맡는다.
import type { SourceRepo } from '../../shared/project.ts'

export interface SourceValue {
  repo: string
  branch: string
}

export const sourceValue = (p?: { sourceRepo?: SourceRepo }): SourceValue => ({
  repo: p?.sourceRepo?.repo ?? '',
  branch: p?.sourceRepo?.branch ?? '',
})

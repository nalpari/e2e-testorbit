// 프로젝트 소스 입력값: 로컬 폴더나 GitHub 저장소 중 하나.
import type { Project } from '../../shared/project.ts'

export interface SourceValue {
  kind: 'local' | 'github'
  dir: string
  repo: string
  branch: string
}

export const sourceValue = (p?: Pick<Project, 'sourceDir' | 'sourceRepo'>): SourceValue => ({
  kind: p?.sourceRepo ? 'github' : 'local',
  dir: p?.sourceDir ?? '',
  repo: p?.sourceRepo?.repo ?? '',
  branch: p?.sourceRepo?.branch ?? '',
})

/** 서버로 보낼 값. 고른 쪽만 남기고 다른 쪽은 지운다(빈 값이면 둘 다 지움) */
export const sourcePayload = (v: SourceValue) =>
  v.kind === 'github' ? { sourceDir: '', sourceRepo: v.repo.trim() ? { repo: v.repo.trim(), branch: v.branch.trim() } : null } : { sourceDir: v.dir, sourceRepo: null }

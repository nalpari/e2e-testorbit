// 아직 실행하지 않은 단계 목록. 새 테스트 검토와 테스트 상세가 같이 쓴다.
import { describeStep, type Step } from '../../shared/steps.ts'
import { btn } from './styles'
import { StepNode } from './ui'

export function StepPreview({ steps, errors = {} }: { steps: Step[]; errors?: Record<string, string> }) {
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s.id} className={`relative flex gap-3 rounded-xl border px-3 py-2.5 ${errors[s.id] ? 'border-fail/50 bg-fail/[0.05]' : 'border-transparent'}`}>
          {i < steps.length - 1 && <span className="absolute top-[39px] -bottom-[15px] left-[24.5px] w-px bg-line-strong" aria-hidden="true" />}
          <StepNode index={i} status="pending" />
          <span className="min-w-0 pt-0.5">
            <span className="block text-body">{s.title}</span>
            <code className="mt-0.5 block truncate font-mono text-caption text-mute" title={describeStep(s)}>
              {describeStep(s)}
            </code>
          </span>
        </li>
      ))}
    </ol>
  )
}

/** 위험할 수 있는 클릭 단계 확인. 실행 전에 한 번만 묻는다 */
export function DangerConfirm({ items, onConfirm, onCancel, starting }: { items: { testId: string; title: string; words: string[] }[]; onConfirm: () => void; onCancel: () => void; starting: boolean }) {
  return (
    <div role="alert" className="rounded-xl border border-fail/40 bg-fail/10 px-4 py-3 text-body text-ink">
      <p>되돌리기 어려운 동작일 수 있는 클릭 단계가 있습니다. Ego 브라우저의 로그인된 프로필에서 실행되므로 실제 결제·주문·삭제가 일어날 수 있습니다. 그래도 실행할까요?</p>
      <ul className="mt-2 flex flex-col gap-1 text-meta text-ink-2">
        {items.map((d) => (
          <li key={d.testId}>
            {d.title} <span className="text-mute">({d.words.join(', ')})</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button type="button" className={btn.primary} onClick={onConfirm} disabled={starting}>
          확인하고 실행
        </button>
        <button type="button" className={btn.secondary} onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  )
}

/** 다른 멤버가 고친 테스트를 처음 돌릴 때 확인(설계 §7). message는 runGuard.editedByOther의 문구 */
export function EditedConfirm({ message, onConfirm, onCancel, starting }: { message: string; onConfirm: () => void; onCancel: () => void; starting: boolean }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-sun/40 bg-sun/10 px-4 py-3 text-body text-ink">
      {message}
      <span className="flex gap-2 sm:ml-auto">
        <button type="button" className={`${btn.primary} h-9`} onClick={onConfirm} disabled={starting}>
          실행
        </button>
        <button type="button" className={`${btn.secondary} h-9`} onClick={onCancel}>
          취소
        </button>
      </span>
    </div>
  )
}

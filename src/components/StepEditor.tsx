// 단계 하나를 고치는 칸. 테스트 편집과 프로젝트의 공통 시작 단계가 같이 쓴다.
import { stepTypeLabels, stepTypes, type Step, type StepType } from '../../shared/steps.ts'
import { field } from './styles'

/** 단계 종류마다 보여 줄 입력칸과 안내 문구 */
const fieldsFor: Record<StepType, { target?: string; value?: string }> = {
  goto: { value: '주소 예: http://localhost:5173/cart 또는 /cart' },
  click: { target: '선택자 예: text=장바구니 담기' },
  fill: { target: '입력칸 선택자 예: loc=role:textbox', value: '넣을 글자' },
  select: { target: '선택 상자 선택자 예: select[name=size]', value: '고를 항목의 글자나 값 예: M' },
  scroll: { target: '보이게 할 요소 선택자 (선택)', value: '또는 아래로 픽셀 예: 600' },
  expectVisible: { target: '보여야 하는 요소 선택자 예: text=담았습니다' },
  press: { target: '선택자 (비우면 현재 포커스)', value: '키 예: Enter' },
  wait: { target: '보일 때까지 기다릴 선택자 (선택)', value: '또는 밀리초 예: 1000' },
  expectText: { value: '화면에 보여야 하는 글자' },
  expectUrl: { value: '주소에 들어 있어야 하는 글자 예: /cart' },
}

const small = `${field} h-9 text-meta`

export function StepEditor({ index, step, error, onChange, onRemove }: { index: number; step: Step; error?: string; onChange: (patch: Partial<Step>) => void; onRemove: () => void }) {
  const f = fieldsFor[step.type]
  const n = index + 1
  return (
    <li className={`flex flex-col gap-2 rounded-lg border bg-deck p-3 ${error ? 'border-fail/50' : 'border-line'}`}>
      <div className="flex items-center gap-2">
        <span className="w-4 text-right text-caption text-mute tabular-nums">{n}</span>
        <select
          value={step.type}
          onChange={(e) => {
            const type = e.target.value as StepType
            // 새 종류에 없는 칸의 값은 지운다
            onChange({ type, target: fieldsFor[type].target ? step.target : undefined, value: fieldsFor[type].value ? step.value : undefined })
          }}
          className={small}
          aria-label={`${n}단계 종류`}
        >
          {stepTypes.map((t) => (
            <option key={t} value={t}>
              {stepTypeLabels[t]} ({t})
            </option>
          ))}
        </select>
        <button type="button" onClick={onRemove} className="h-9 shrink-0 rounded-lg px-2 text-meta text-mute hover:bg-raised hover:text-fail" aria-label={`${n}단계 삭제`}>
          삭제
        </button>
      </div>
      <input value={step.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="단계 이름 예: 장바구니 담기 누르기" className={small} aria-label={`${n}단계 이름`} />
      {f.target && <input value={step.target ?? ''} onChange={(e) => onChange({ target: e.target.value })} placeholder={f.target} className={`${small} font-mono`} aria-label={`${n}단계 대상`} />}
      {f.value && <input value={step.value ?? ''} onChange={(e) => onChange({ value: e.target.value })} placeholder={f.value} className={`${small} font-mono`} aria-label={`${n}단계 값`} />}
      {error && <p className="text-caption text-fail">{error}</p>}
    </li>
  )
}

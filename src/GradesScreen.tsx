import type { AppData } from './types'
import { WeeklyGradesCard } from './WeeklyGradesCard'

type Props = {
  data: AppData
  onChange?: (next: AppData) => void
  readOnly?: boolean
}

export function GradesScreen({ data, onChange, readOnly }: Props) {
  return (
    <div className="screen">
      <header className="screen-head">
        <div className="screen-head-row">
          <p className="eyebrow">{readOnly ? 'Награды' : 'Родитель'}</p>
        </div>
        <h1>Оценки</h1>
        <p className="sub">Выплаты за оценки за неделю</p>
      </header>

      <WeeklyGradesCard
        data={data}
        onChange={readOnly ? undefined : onChange}
        readOnly={readOnly}
      />
    </div>
  )
}

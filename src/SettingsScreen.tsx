import { FamilySyncCard } from './FamilySyncCard'
import type { FamilyStatus } from './familySync'
import type { UserRole } from './types'

type Props = {
  role: UserRole
  family: FamilyStatus
  firebaseReady: boolean
  onCreateFamily: () => Promise<void>
  onJoinFamily: (code: string) => Promise<void>
  onLeaveFamily: () => void
  onRefreshFamily?: () => void
  onChangeRole: (role: UserRole) => void
  onGoHome: () => void
}

export function SettingsScreen({
  role,
  family,
  firebaseReady,
  onCreateFamily,
  onJoinFamily,
  onLeaveFamily,
  onRefreshFamily,
  onChangeRole,
  onGoHome,
}: Props) {
  return (
    <div className="screen">
      <header className="screen-head">
        <div className="screen-head-row">
          <p className="eyebrow">Настройки</p>
          <div className="screen-head-actions">
            <button type="button" className="btn ghost" onClick={onGoHome}>
              ← На главную
            </button>
          </div>
        </div>
        <h1>Ещё</h1>
      </header>

      <section className="card">
        <h2>Режим</h2>
        <p className="hint">
          Сейчас: {role === 'parent' ? 'родитель' : 'ребёнок'}
        </p>
        <div className="row-gap">
          {role === 'child' ? (
            <button
              type="button"
              className="btn"
              onClick={() => onChangeRole('parent')}
            >
              Переключить на родителя (пин-код)
            </button>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => onChangeRole('child')}
            >
              Переключить на ребёнка
            </button>
          )}
        </div>
      </section>

      <FamilySyncCard
        family={family}
        firebaseReady={firebaseReady}
        onCreate={onCreateFamily}
        onJoin={onJoinFamily}
        onLeave={onLeaveFamily}
        onRefresh={onRefreshFamily}
        joinPreferred={role === 'parent'}
      />
    </div>
  )
}

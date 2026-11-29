import type { TabId, UserRole } from './types'

type NavTab = { id: TabId; label: string; icon: string }

const CHILD_TABS: NavTab[] = [
  { id: 'exercises', label: 'Зарядка', icon: './nav/exercises.png?v=20' },
  { id: 'chew', label: 'Жевание', icon: './nav/chew.png?v=20' },
  { id: 'grades', label: 'Оценки', icon: './nav/rewards.png?v=20' },
]

const PARENT_TABS: NavTab[] = [
  { id: 'grades', label: 'Оценки', icon: './nav/rewards.png?v=20' },
  { id: 'exercises', label: 'Зарядка', icon: './nav/exercises.png?v=20' },
  { id: 'chew', label: 'Жевание', icon: './nav/chew.png?v=20' },
]

type Props = {
  active: TabId
  role: UserRole
  onChange: (tab: TabId) => void
}

export function BottomNav({ active, role, onChange }: Props) {
  const tabs = role === 'parent' ? PARENT_TABS : CHILD_TABS
  return (
    <nav
      className="bottom-nav"
      aria-label="Главное меню"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
    >
      {tabs.map((tab) => (
        <button
          key={`${role}-${tab.id}`}
          type="button"
          className={active === tab.id ? 'nav-btn active' : 'nav-btn'}
          aria-label={tab.label}
          aria-current={active === tab.id ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
        >
          <img className="nav-icon" src={tab.icon} alt="" draggable={false} />
          <span className="nav-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  )
}

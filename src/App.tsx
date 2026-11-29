import { useCallback, useEffect, useState } from 'react'
import { BottomNav } from './BottomNav'
import { ChewDiaryScreen } from './ChewDiaryScreen'
import { ExercisesScreen } from './ExercisesScreen'
import { GradesScreen } from './GradesScreen'
import { ParentPinDialog } from './ParentPinDialog'
import { RoleSetupScreen } from './RoleSetupScreen'
import { ScreenHeadActions } from './ScreenHeadActions'
import { SettingsScreen } from './SettingsScreen'
import type { TabId, UserRole } from './types'
import { useAppData } from './useAppData'
import { useUserRole } from './useUserRole'
import './App.css'

function homeTabFor(role: UserRole): TabId {
  return role === 'parent' ? 'grades' : 'exercises'
}

function App() {
  const {
    data,
    setData,
    family,
    createFamilyCloud,
    joinFamilyCloud,
    leaveFamilyCloud,
    refreshFamily,
    firebaseReady,
  } = useAppData()
  const { role, setRole } = useUserRole()
  const [tab, setTab] = useState<TabId>(() =>
    role === 'parent' ? 'grades' : 'exercises',
  )
  const [parentPinOpen, setParentPinOpen] = useState(false)
  const isParent = role === 'parent'
  const showNav = tab !== 'settings'
  const homeTab = role ? homeTabFor(role) : 'exercises'

  const changeRole = useCallback(
    (next: UserRole) => {
      if (next === 'parent' && role !== 'parent') {
        setParentPinOpen(true)
        return
      }
      setRole(next)
      setTab(homeTabFor(next))
    },
    [role, setRole],
  )

  useEffect(() => {
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [tab])

  if (!role) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav">
          <RoleSetupScreen onChoose={setRole} />
        </main>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <main
        className={[
          showNav ? 'app-main' : 'app-main no-nav',
          showNav ? 'has-head-actions' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {showNav ? (
          <div className="app-head-actions">
            <ScreenHeadActions onOpenSettings={() => setTab('settings')} />
          </div>
        ) : null}
        {tab === 'grades' ? (
          <GradesScreen
            data={data}
            onChange={setData}
            readOnly={!isParent}
          />
        ) : null}
        {tab === 'exercises' ? (
          <ExercisesScreen
            data={data}
            onChange={setData}
            readOnly={isParent}
          />
        ) : null}
        <div hidden={tab !== 'chew'} inert={tab !== 'chew'}>
          <ChewDiaryScreen
            data={data}
            onChange={setData}
            readOnly={isParent}
            active={tab === 'chew'}
          />
        </div>
        {tab === 'settings' ? (
          <SettingsScreen
            role={role}
            family={family}
            firebaseReady={firebaseReady}
            onCreateFamily={createFamilyCloud}
            onJoinFamily={joinFamilyCloud}
            onLeaveFamily={leaveFamilyCloud}
            onRefreshFamily={refreshFamily}
            onChangeRole={changeRole}
            onGoHome={() => setTab(homeTab)}
          />
        ) : null}
      </main>
      {showNav ? (
        <div className="app-bottom-bar">
          <BottomNav active={tab} role={role} onChange={setTab} />
        </div>
      ) : null}
      <ParentPinDialog
        open={parentPinOpen}
        onSuccess={() => {
          setParentPinOpen(false)
          setRole('parent')
          setTab('grades')
        }}
        onCancel={() => setParentPinOpen(false)}
      />
    </div>
  )
}

export default App

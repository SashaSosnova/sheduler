import { useEffect, useMemo, useState } from 'react'
import {
  activeExercises,
  applyMustDoFlags,
  closeOpenWorkoutSession,
  ensureOpenWorkoutSession,
  exerciseGroupNames,
  formatDuration,
  formatPlayTime,
  groupExercises,
  groupGearNeeds,
  isExerciseDayDone,
  moveExerciseToPosition,
  normalizeDayLog,
  parseTimerRounds,
  schoolDayPlanFromData,
  todayKey,
  uid,
  workoutDurationSec,
} from './data'
import { stampPerfectAt } from './progress'
import { playDing } from './sound'
import { Timer } from './Timer'
import type { AppData, Exercise, WorkoutSession } from './types'

type Props = {
  data: AppData
  onChange: (next: AppData) => void
  /** Parent: list + manage; child: wizard */
  readOnly?: boolean
}

export function ExercisesScreen({
  data,
  onChange,
  readOnly = false,
}: Props) {
  const key = todayKey()
  const day = normalizeDayLog(key, data.days[key])
  const routine = activeExercises(data.exercises)

  const doneCount = routine.filter((e) => day.exercisesDone[e.id]).length
  const total = routine.length
  const workoutSec = workoutDurationSec(day)
  const groups = useMemo(() => groupExercises(routine), [routine])
  const allDone = total > 0 && doneCount === total

  const [activeGroup, setActiveGroup] = useState<string | null>(null)
  const [skippedInPass, setSkippedInPass] = useState<Set<string>>(
    () => new Set(),
  )

  const groupItems = useMemo(() => {
    if (!activeGroup) return []
    return groups.find((g) => g.group === activeGroup)?.items ?? []
  }, [activeGroup, groups])

  const groupPending = groupItems.filter((e) => !day.exercisesDone[e.id])
  const current =
    groupPending.find((e) => !skippedInPass.has(e.id)) ?? null
  const currentIndexInGroup = current
    ? groupItems.findIndex((e) => e.id === current.id)
    : -1
  const groupDoneCount = groupItems.filter((e) => day.exercisesDone[e.id])
    .length

  function commitDay(partial: Partial<typeof day>) {
    const next = stampPerfectAt(
      day,
      normalizeDayLog(key, { ...day, ...partial }),
      schoolDayPlanFromData(data),
    )
    onChange({
      ...data,
      days: {
        ...data.days,
        [key]: next,
      },
    })
  }

  // Wizard state is not persisted — close a dangling approach on enter/picker.
  useEffect(() => {
    if (readOnly || activeGroup) return
    const sessions = day.workoutSessions ?? []
    if (!sessions.some((s) => s.endedAt == null)) return
    commitDay({
      workoutSessions: closeOpenWorkoutSession(sessions, Date.now()),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, activeGroup, key])

  function patchDayExercises(
    exercisesDone: Record<string, boolean>,
    timersHonored: Record<string, boolean>,
    opts?: { closeSession?: boolean },
  ) {
    const now = Date.now()
    const everyDone =
      routine.length > 0 && routine.every((e) => exercisesDone[e.id])
    const anyDone = routine.some((e) => exercisesDone[e.id])

    let workoutStartedAt = day.workoutStartedAt
    let workoutFinishedAt = day.workoutFinishedAt
    let workoutSessions: WorkoutSession[] = day.workoutSessions ?? []

    if (!anyDone) {
      workoutStartedAt = null
      workoutFinishedAt = null
      workoutSessions = []
    } else {
      if (workoutStartedAt == null) workoutStartedAt = now
      workoutSessions = ensureOpenWorkoutSession(workoutSessions, now)
      if (opts?.closeSession || everyDone) {
        workoutSessions = closeOpenWorkoutSession(workoutSessions, now)
      }
      if (everyDone) {
        workoutFinishedAt = workoutFinishedAt ?? now
      } else {
        workoutFinishedAt = null
      }
    }

    if (everyDone && day.workoutFinishedAt == null) {
      playDing()
    }

    commitDay({
      exercisesDone,
      timersHonored,
      workoutStartedAt,
      workoutFinishedAt,
      workoutSessions,
      exercisePartial: false,
      ...applyMustDoFlags(
        day,
        { exercise: everyDone },
        everyDone ? (workoutFinishedAt ?? now) : now,
      ),
    })
  }

  function markDone(ex: Exercise, withTimer: boolean) {
    if (readOnly) return
    const exercisesDone = { ...day.exercisesDone, [ex.id]: true }
    const timersHonored = { ...day.timersHonored }
    if (withTimer) timersHonored[ex.id] = true

    const everyDone =
      routine.length > 0 && routine.every((e) => exercisesDone[e.id])
    const groupFullyDone = groupItems.every((e) => exercisesDone[e.id])
    const remainingInPass = groupItems.filter(
      (e) =>
        !exercisesDone[e.id] &&
        !skippedInPass.has(e.id) &&
        e.id !== ex.id,
    )

    patchDayExercises(exercisesDone, timersHonored, {
      closeSession: everyDone || groupFullyDone || remainingInPass.length === 0,
    })

    if (everyDone || groupFullyDone || remainingInPass.length === 0) {
      setActiveGroup(null)
      setSkippedInPass(new Set())
    }
  }

  function skipCurrent() {
    if (!current) return
    const nextSkipped = new Set(skippedInPass)
    nextSkipped.add(current.id)
    const remaining = groupItems.filter(
      (e) => !day.exercisesDone[e.id] && !nextSkipped.has(e.id),
    )
    if (remaining.length === 0) {
      const now = Date.now()
      commitDay({
        workoutSessions: closeOpenWorkoutSession(
          day.workoutSessions ?? [],
          now,
        ),
      })
      setActiveGroup(null)
      setSkippedInPass(new Set())
      return
    }
    setSkippedInPass(nextSkipped)
  }

  function backToBlocks() {
    const now = Date.now()
    commitDay({
      workoutSessions: closeOpenWorkoutSession(day.workoutSessions ?? [], now),
    })
    setActiveGroup(null)
    setSkippedInPass(new Set())
  }

  function openGroup(group: string) {
    setActiveGroup(group)
    setSkippedInPass(new Set())
  }

  if (readOnly) {
    return (
      <ParentExerciseScreen
        data={data}
        onChange={onChange}
        day={day}
        dayKey={key}
        doneCount={doneCount}
        total={total}
        workoutSec={workoutSec}
        groups={groups}
      />
    )
  }

  const showTime =
    workoutSec != null &&
    (allDone || (day.workoutSessions?.length ?? 0) > 0)

  return (
    <div className="screen ex-wizard-screen">
      <header className="screen-head">
        <div className="screen-head-row">
          <p className="eyebrow">Зарядка · ДЗ №37</p>
        </div>
        <h1>Комплекс упражнений</h1>
        <p className="sub">
          {allDone
            ? `Готово · ${total} из ${total}`
            : `${doneCount} из ${total}`}
        </p>
        {showTime ? (
          <p className="sub workout-time">
            {allDone
              ? `Сегодня зарядка заняла ${formatPlayTime(workoutSec!)}`
              : `Чистое время · ${formatPlayTime(workoutSec!)}`}
          </p>
        ) : null}
      </header>

      <div
        className="ex-wizard-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={doneCount}
        aria-label="Прогресс зарядки"
      >
        <div
          className="ex-wizard-progress-bar"
          style={{ width: total ? `${(doneCount / total) * 100}%` : '0%' }}
        />
      </div>

      {allDone ? (
        <div className="card ex-wizard-card ex-wizard-complete">
          <p className="ex-wizard-complete-title">Зарядка сделана</p>
          <p className="ex-wizard-complete-sub">
            Все {total} упражнений отмечены. Можно отдыхать.
          </p>
        </div>
      ) : activeGroup && current ? (
        <>
          <div className="ex-wizard-nav">
            <button type="button" className="linkish" onClick={backToBlocks}>
              ← К блокам
            </button>
            <span className="ex-wizard-nav-meta">
              {groupDoneCount} из {groupItems.length} в блоке
            </span>
          </div>
          <WizardStep
            key={current.id}
            exercise={current}
            step={currentIndexInGroup + 1}
            total={groupItems.length}
            onDone={() => markDone(current, false)}
            onTimerDone={() => markDone(current, true)}
            onSkip={skipCurrent}
          />
        </>
      ) : (
        <BlockPicker
          groups={groups}
          exercisesDone={day.exercisesDone}
          onPick={openGroup}
        />
      )}
    </div>
  )
}

function BlockPicker({
  groups,
  exercisesDone,
  onPick,
}: {
  groups: ReturnType<typeof groupExercises>
  exercisesDone: Record<string, boolean>
  onPick: (group: string) => void
}) {
  return (
    <div className="ex-block-picker">
      <p className="ex-block-picker-hint">Выбери блок</p>
      <ul className="ex-block-list">
        {groups.map(({ group, items }) => {
          const done = items.filter((e) => exercisesDone[e.id]).length
          const complete = done === items.length && items.length > 0
          const gear = groupGearNeeds(group, items)
          return (
            <li key={group}>
              <button
                type="button"
                className={`ex-block-card${complete ? ' is-complete' : ''}`}
                onClick={() => onPick(group)}
                disabled={complete}
              >
                <span className="ex-block-card-body">
                  <span className="ex-block-card-title">{group}</span>
                  <span className="ex-block-card-meta">
                    {complete
                      ? 'Готово'
                      : `${done} из ${items.length}`}
                  </span>
                  {!complete && gear.length > 0 ? (
                    <span className="ex-block-gear" aria-label="Понадобится">
                      {gear.map((label) => (
                        <span key={label} className="ex-block-gear-chip">
                          {label}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
                {complete ? (
                  <span className="ex-block-done-check" aria-hidden>
                    ✓
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function WizardStep({
  exercise,
  step,
  total,
  onDone,
  onTimerDone,
  onSkip,
}: {
  exercise: Exercise
  step: number
  total: number
  onDone: () => void
  onTimerDone: () => void
  onSkip?: () => void
}) {
  const note = exercise.notes.trim()
  const hasTimer = exercise.durationSec > 0
  const rounds = hasTimer ? parseTimerRounds(exercise.reps) : 1

  return (
    <div className="card ex-wizard-card">
      <p className="ex-wizard-step">
        Упражнение {step} из {total}
      </p>
      <p className="ex-wizard-group">{exercise.group}</p>
      <h2 className="ex-wizard-name">{exercise.name}</h2>
      {note ? <p className="ex-wizard-desc">{note}</p> : null}

      <div className="ex-wizard-meta">
        {exercise.reps ? (
          <span className="pill muted">{exercise.reps}</span>
        ) : null}
        {hasTimer ? (
          <span className="pill muted">
            {rounds > 1
              ? `${formatDuration(exercise.durationSec)} × ${rounds}`
              : formatDuration(exercise.durationSec)}
          </span>
        ) : null}
      </div>

      {hasTimer ? (
        <Timer
          key={exercise.id}
          persistKey={exercise.id}
          seconds={exercise.durationSec}
          rounds={rounds}
          onFinish={onTimerDone}
        />
      ) : (
        <button type="button" className="btn primary wide" onClick={onDone}>
          Сделано
        </button>
      )}
      {onSkip ? (
        <button type="button" className="btn wide muted-btn" onClick={onSkip}>
          Пропустить
        </button>
      ) : null}
    </div>
  )
}

function ParentExerciseScreen({
  data,
  onChange,
  day,
  dayKey,
  doneCount,
  total,
  workoutSec,
  groups,
}: {
  data: AppData
  onChange: (next: AppData) => void
  day: ReturnType<typeof normalizeDayLog>
  dayKey: string
  doneCount: number
  total: number
  workoutSec: number | null
  groups: ReturnType<typeof groupExercises>
}) {
  const [addOpen, setAddOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  /** New exercise kept local until first Save (with order). */
  const [draftExercise, setDraftExercise] = useState<Exercise | null>(null)
  const groupOptions = exerciseGroupNames(data.exercises)
  const manageGroups = useMemo(
    () => groupExercises(data.exercises),
    [data.exercises],
  )
  const [monthCursor, setMonthCursor] = useState(() => {
    const [y, m] = dayKey.split('-').map(Number)
    return { year: y, month: m - 1 }
  })
  const calendarCells = useMemo(() => {
    const { year, month } = monthCursor
    const first = new Date(year, month, 1)
    const startPad = (first.getDay() + 6) % 7 // Monday-first
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const today = todayKey()
    const cells: {
      key: string
      dayNum: number | null
      date: string | null
      done: boolean
      isToday: boolean
      future: boolean
    }[] = []
    for (let i = 0; i < startPad; i++) {
      cells.push({
        key: `pad-${i}`,
        dayNum: null,
        date: null,
        done: false,
        isToday: false,
        future: false,
      })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const date = todayKey(new Date(year, month, d))
      cells.push({
        key: date,
        dayNum: d,
        date,
        done: isExerciseDayDone(data, date),
        isToday: date === today,
        future: date > today,
      })
    }
    return cells
  }, [data, monthCursor])
  const monthTitle = useMemo(() => {
    const label = new Date(
      monthCursor.year,
      monthCursor.month,
      1,
    ).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    return label.charAt(0).toUpperCase() + label.slice(1)
  }, [monthCursor])
  const editingExercise =
    draftExercise && draftExercise.id === editingId
      ? draftExercise
      : editingId
        ? (data.exercises.find((e) => e.id === editingId) ?? null)
        : null
  const editingIndex = draftExercise && draftExercise.id === editingId
    ? data.exercises.length
    : editingId
      ? data.exercises.findIndex((e) => e.id === editingId)
      : -1
  const editingTotal =
    draftExercise && draftExercise.id === editingId
      ? data.exercises.length + 1
      : data.exercises.length

  function saveExercise(next: Exercise, orderPos: number) {
    const base =
      draftExercise && draftExercise.id === next.id
        ? [...data.exercises, next]
        : data.exercises.map((ex) => (ex.id === next.id ? next : ex))
    onChange({
      ...data,
      exercises: moveExerciseToPosition(base, next.id, orderPos),
    })
    setDraftExercise(null)
    setEditingId(null)
  }

  function deleteExercise(id: string) {
    if (draftExercise?.id === id) {
      setDraftExercise(null)
      setEditingId(null)
      return
    }
    const ex = data.exercises.find((e) => e.id === id)
    if (!ex?.custom) return
    onChange({
      ...data,
      exercises: data.exercises.filter((e) => e.id !== id),
    })
    setEditingId(null)
  }

  function addExercise(ex: Omit<Exercise, 'id' | 'custom' | 'enabled'>) {
    const next: Exercise = {
      ...ex,
      id: uid(),
      custom: true,
      enabled: true,
    }
    // Don't sync yet — wait for Save with order position.
    setDraftExercise(next)
    setAddOpen(false)
    setEditingId(next.id)
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div className="screen-head-row">
          <p className="eyebrow">Родитель · ДЗ №37</p>
        </div>
        <h1>Зарядка</h1>
        <p className="sub">
          Сегодня {doneCount} из {total}
          {day.mustDo.exercise &&
          (doneCount === 0 ||
            (total > 0 && doneCount === total && workoutSec == null))
            ? ' · отметил родитель'
            : ''}
        </p>
        {workoutSec != null &&
        (doneCount === total || (day.workoutSessions?.length ?? 0) > 0) ? (
          <p className="sub workout-time">
            Сегодня зарядка заняла {formatPlayTime(workoutSec)}
          </p>
        ) : null}
      </header>

      <section className="card">
        <div className="card-title-row">
          <h2>Календарь</h2>
          <div className="row-gap">
            <button
              type="button"
              className="calendar-nav"
              aria-label="Предыдущий месяц"
              onClick={() =>
                setMonthCursor((prev) => {
                  const d = new Date(prev.year, prev.month - 1, 1)
                  return { year: d.getFullYear(), month: d.getMonth() }
                })
              }
            >
              ‹
            </button>
            <button
              type="button"
              className="calendar-nav"
              aria-label="Следующий месяц"
              onClick={() =>
                setMonthCursor((prev) => {
                  const d = new Date(prev.year, prev.month + 1, 1)
                  return { year: d.getFullYear(), month: d.getMonth() }
                })
              }
            >
              ›
            </button>
          </div>
        </div>
        <p className="hint" style={{ marginTop: 4 }}>
          {monthTitle} · зелёный = зарядка сделана
        </p>
        <div className="calendar-weekdays" aria-hidden>
          {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="calendar-grid" role="grid" aria-label="Календарь зарядки">
          {calendarCells.map((cell) =>
            cell.dayNum == null ? (
              <div key={cell.key} className="calendar-day out" />
            ) : (
              <div
                key={cell.key}
                className={[
                  'calendar-day',
                  cell.done ? 'exercise-done' : '',
                  cell.isToday ? 'today' : '',
                  cell.future ? 'future' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={
                  cell.done
                    ? `${cell.dayNum}, зарядка сделана`
                    : String(cell.dayNum)
                }
              >
                <span className="calendar-day-num">{cell.dayNum}</span>
              </div>
            ),
          )}
        </div>
      </section>

      <div className="parent-ex-groups">
        {groups.map(({ group, items }) => {
          const groupDone = items.filter((ex) => day.exercisesDone[ex.id]).length
          return (
            <details key={group} className="parent-ex-group">
              <summary className="parent-ex-group-head">
                <span className="parent-ex-group-title">{group}</span>
                <span className="pill">
                  {groupDone}/{items.length}
                </span>
              </summary>
              <ul className="parent-ex-list">
                {items.map((ex) => {
                  const checked = Boolean(day.exercisesDone[ex.id])
                  return (
                    <li
                      key={ex.id}
                      className={`parent-ex-row ${checked ? 'is-done' : ''}`}
                    >
                      <label className="parent-ex-item">
                        <input type="checkbox" checked={checked} disabled />
                        <span className="ex-name">{ex.name}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })}
      </div>

      <section className="card">
        <div className="card-title-row">
          <h2>Состав комплекса</h2>
          <button
            type="button"
            className={addOpen ? 'pill' : 'pill muted'}
            onClick={() => {
              setEditingId(null)
              setDraftExercise(null)
              setAddOpen((v) => !v)
            }}
          >
            {addOpen ? 'Закрыть' : '+ Добавить'}
          </button>
        </div>
        <p className="hint">
          Нажми упражнение, чтобы изменить, отключить или задать номер в
          порядке. Отключённые скрыты у ребёнка.
        </p>
        {addOpen ? (
          <AddExerciseForm
            groupOptions={groupOptions}
            onAdd={addExercise}
            onCancel={() => setAddOpen(false)}
          />
        ) : null}
        {editingExercise && editingIndex >= 0 ? (
          <ExerciseEditCard
            key={editingExercise.id}
            exercise={editingExercise}
            index={editingIndex}
            total={editingTotal}
            groupOptions={groupOptions}
            onSave={saveExercise}
            onDelete={
              editingExercise.custom
                ? () => deleteExercise(editingExercise.id)
                : undefined
            }
            onClose={() => {
              setDraftExercise(null)
              setEditingId(null)
            }}
          />
        ) : (
          <div className="parent-ex-groups" style={{ marginTop: 12 }}>
            {manageGroups.map(({ group, items }) => (
              <details key={group} className="parent-ex-group" open>
                <summary className="parent-ex-group-head">
                  <span className="parent-ex-group-title">{group}</span>
                  <span className="pill muted">
                    {items.filter((e) => e.enabled !== false).length}/
                    {items.length}
                  </span>
                </summary>
                <ul className="parent-ex-list">
                  {items.map((ex) => {
                    const pos =
                      data.exercises.findIndex((e) => e.id === ex.id) + 1
                    const on = ex.enabled !== false
                    return (
                      <li key={ex.id}>
                        <button
                          type="button"
                          className={`ex-compose-row ${on ? '' : 'is-disabled'}`}
                          onClick={() => {
                            setAddOpen(false)
                            setEditingId(ex.id)
                          }}
                        >
                          <span className="ex-compose-pos">{pos}</span>
                          <span className="ex-compose-body">
                            <span className="ex-compose-name">{ex.name}</span>
                            <span className="ex-compose-meta">
                              {ex.custom ? 'своё' : null}
                              {ex.custom && !on ? ' · ' : null}
                              {!on ? 'отключено' : null}
                              {(ex.custom || !on) && ex.reps ? ' · ' : null}
                              {ex.reps || null}
                            </span>
                          </span>
                          <span className="ex-compose-chevron" aria-hidden>
                            ›
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function ExerciseEditCard({
  exercise,
  index,
  total,
  groupOptions,
  onSave,
  onDelete,
  onClose,
}: {
  exercise: Exercise
  index: number
  total: number
  groupOptions: string[]
  onSave: (next: Exercise, orderPos: number) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(exercise.name)
  const [group, setGroup] = useState(exercise.group)
  const [useCustomGroup, setUseCustomGroup] = useState(
    () => !groupOptions.includes(exercise.group),
  )
  const [customGroup, setCustomGroup] = useState(() =>
    groupOptions.includes(exercise.group) ? '' : exercise.group,
  )
  const [reps, setReps] = useState(exercise.reps)
  const [durationSec, setDurationSec] = useState(String(exercise.durationSec))
  const [notes, setNotes] = useState(exercise.notes)
  const [enabled, setEnabled] = useState(exercise.enabled !== false)
  const [orderPos, setOrderPos] = useState(String(index + 1))

  const resolvedGroup = useCustomGroup
    ? customGroup.trim() || group || 'Другое'
    : group

  function save() {
    const trimmed = name.trim()
    if (!trimmed) return
    const pos = Number(orderPos.replace(/[^\d]/g, '')) || index + 1
    onSave(
      {
        ...exercise,
        name: trimmed,
        group: resolvedGroup,
        reps: reps.trim(),
        notes: notes.trim(),
        durationSec: Number(durationSec) || 0,
        enabled,
      },
      pos,
    )
  }

  return (
    <div className="ex-edit-card">
      <div className="card-title-row">
        <h3>Упражнение</h3>
        <button type="button" className="pill muted" onClick={onClose}>
          Назад к списку
        </button>
      </div>
      <label className="check-row ex-edit-enabled">
        <input
          type="checkbox"
          checked={enabled}
          onChange={() => setEnabled((v) => !v)}
        />
        <span>В комплексе у ребёнка</span>
      </label>
      <label className="field">
        <span>Порядок в комплексе (1–{total})</span>
        <input
          inputMode="numeric"
          value={orderPos}
          onChange={(e) =>
            setOrderPos(e.target.value.replace(/[^\d]/g, '').slice(0, 3))
          }
        />
      </label>
      <label className="field">
        <span>Название</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Группа</span>
        <select
          value={useCustomGroup ? '__custom' : group}
          onChange={(e) => {
            if (e.target.value === '__custom') {
              setUseCustomGroup(true)
              setCustomGroup(group)
            } else {
              setUseCustomGroup(false)
              setGroup(e.target.value)
            }
          }}
        >
          {groupOptions.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value="__custom">Своя группа…</option>
        </select>
      </label>
      {useCustomGroup ? (
        <label className="field">
          <span>Название группы</span>
          <input
            value={customGroup}
            onChange={(e) => setCustomGroup(e.target.value)}
          />
        </label>
      ) : null}
      <label className="field">
        <span>Повторы / подходы</span>
        <input
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          placeholder="например: 10 раз"
        />
      </label>
      <label className="field">
        <span>Таймер (сек, 0 = без таймера)</span>
        <input
          inputMode="numeric"
          value={durationSec}
          onChange={(e) =>
            setDurationSec(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
          }
        />
      </label>
      <label className="field">
        <span>Описание</span>
        <textarea
          className="ex-edit-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Как выполнять"
        />
      </label>
      <div className="row-gap">
        <button
          type="button"
          className="btn primary"
          disabled={!name.trim()}
          onClick={save}
        >
          Сохранить
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Отмена
        </button>
      </div>
      {onDelete ? (
        <button
          type="button"
          className="btn ghost ex-edit-delete"
          onClick={() => {
            if (window.confirm('Удалить это упражнение из комплекса?')) {
              onDelete()
            }
          }}
        >
          Удалить упражнение
        </button>
      ) : (
        <p className="hint">
          Базовое упражнение нельзя удалить — только отключить.
        </p>
      )}
    </div>
  )
}

function AddExerciseForm({
  groupOptions,
  onAdd,
  onCancel,
}: {
  groupOptions: string[]
  onAdd: (ex: Omit<Exercise, 'id' | 'custom' | 'enabled'>) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [group, setGroup] = useState(groupOptions[0] ?? 'Другое')
  const [customGroup, setCustomGroup] = useState('')
  const [useCustomGroup, setUseCustomGroup] = useState(false)
  const [reps, setReps] = useState('')
  const [durationSec, setDurationSec] = useState('0')
  const [notes, setNotes] = useState('')

  const resolvedGroup = useCustomGroup
    ? customGroup.trim() || 'Другое'
    : group

  return (
    <div className="ex-add-form">
      <label className="field">
        <span>Название</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Например: Язык к носу"
        />
      </label>
      <label className="field">
        <span>Группа</span>
        <select
          value={useCustomGroup ? '__custom' : group}
          onChange={(e) => {
            if (e.target.value === '__custom') {
              setUseCustomGroup(true)
            } else {
              setUseCustomGroup(false)
              setGroup(e.target.value)
            }
          }}
        >
          {groupOptions.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value="__custom">Своя группа…</option>
        </select>
      </label>
      {useCustomGroup ? (
        <label className="field">
          <span>Название группы</span>
          <input
            value={customGroup}
            onChange={(e) => setCustomGroup(e.target.value)}
            placeholder="Группа"
          />
        </label>
      ) : null}
      <label className="field">
        <span>Повторы / подходы</span>
        <input
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          placeholder="например: 10 раз"
        />
      </label>
      <label className="field">
        <span>Таймер (сек, 0 = без таймера)</span>
        <input
          inputMode="numeric"
          value={durationSec}
          onChange={(e) =>
            setDurationSec(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
          }
        />
      </label>
      <label className="field">
        <span>Заметки</span>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Как выполнять"
        />
      </label>
      <div className="row-gap">
        <button
          type="button"
          className="btn primary"
          disabled={!name.trim()}
          onClick={() =>
            onAdd({
              name: name.trim(),
              group: resolvedGroup,
              reps: reps.trim(),
              durationSec: Number(durationSec) || 0,
              notes: notes.trim(),
            })
          }
        >
          Добавить
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}

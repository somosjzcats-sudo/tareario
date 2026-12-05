import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { useCollection } from '../lib/useCollection'
import { newId } from '../lib/ids'
import type { Activity, Habit, HabitLog, Improvement, ImprovementStatus, Meeting, OneOff, OneOffStatus, PersonId } from '../lib/types'
import { logId } from '../lib/habits'

/** Datos de las secciones nuevas de la casa (puntuales, hábitos,
 * actividades, reuniones…). Vive aparte de DataContext, que se ocupa del reparto de las
 * tareas que se repiten. */
interface HomeCtx {
  oneOffs: OneOff[]
  oneOffsLoading: boolean
  oneOffsError: string | null
  createOneOff: (data: { title: string; assignedTo: PersonId; dueDate: string | null }) => Promise<OneOff>
  updateOneOff: (item: OneOff) => Promise<void>
  setOneOffStatus: (item: OneOff, status: OneOffStatus) => Promise<void>
  addOneOffNote: (item: OneOff, author: PersonId, text: string) => Promise<void>
  deleteOneOff: (id: string) => Promise<void>

  habits: Habit[]
  habitLogs: HabitLog[]
  saveHabit: (h: Habit) => Promise<void>
  deleteHabit: (id: string) => Promise<void>
  /** Marca/desmarca un hábito diario o semanal para una persona y día. */
  toggleHabit: (h: Habit, person: PersonId, date: string) => Promise<void>
  /** Suma (o resta) a un hábito mensual de cantidad (p.ej. un libro más). */
  addHabitCount: (h: Habit, person: PersonId, date: string, delta: number) => Promise<void>

  activities: Activity[]
  saveActivity: (a: Activity) => Promise<void>
  deleteActivity: (id: string) => Promise<void>

  improvements: Improvement[]
  saveImprovement: (i: Improvement) => Promise<void>
  setImprovementStatus: (i: Improvement, status: ImprovementStatus) => Promise<void>
  deleteImprovement: (id: string) => Promise<void>

  meetings: Meeting[]
  saveMeeting: (m: Meeting) => Promise<void>

  homeLoading: boolean
  homeError: string | null
}

const Ctx = createContext<HomeCtx | null>(null)

export function HomeProvider({ children }: { children: ReactNode }) {
  const oneOffCol = useCollection<OneOff>('oneoff')
  const { put, remove } = oneOffCol
  const habitCol = useCollection<Habit>('habit')
  const logCol = useCollection<HabitLog>('habitlog')
  const activityCol = useCollection<Activity>('activity')
  const improvementCol = useCollection<Improvement>('improvement')
  const meetingCol = useCollection<Meeting>('meeting')
  const logs = logCol.items
  const putLog = logCol.put
  const removeLog = logCol.remove
  const putImprovement = improvementCol.put

  const toggleHabit = useCallback<HomeCtx['toggleHabit']>(
    async (h, person, date) => {
      const id = logId(h.id, person, date)
      if (logs.some((l) => l.id === id)) await removeLog(id)
      else await putLog({ id, habitId: h.id, person, date, count: 1 })
    },
    [logs, putLog, removeLog],
  )

  const addHabitCount = useCallback<HomeCtx['addHabitCount']>(
    async (h, person, date, delta) => {
      const id = logId(h.id, person, date)
      const cur = logs.find((l) => l.id === id)?.count ?? 0
      const next = Math.max(0, cur + delta)
      if (next === 0) await removeLog(id)
      else await putLog({ id, habitId: h.id, person, date, count: next })
    },
    [logs, putLog, removeLog],
  )

  const setImprovementStatus = useCallback<HomeCtx['setImprovementStatus']>(
    (i, status) => putImprovement({ ...i, status, closedAt: status === 'trying' ? null : (i.closedAt ?? new Date().toISOString()) }),
    [putImprovement],
  )

  const createOneOff = useCallback<HomeCtx['createOneOff']>(
    async ({ title, assignedTo, dueDate }) => {
      const item: OneOff = {
        id: newId('p'),
        title,
        assignedTo,
        dueDate,
        status: 'pending',
        notes: [],
        createdAt: new Date().toISOString(),
        doneAt: null,
      }
      await put(item)
      return item
    },
    [put],
  )

  const setOneOffStatus = useCallback<HomeCtx['setOneOffStatus']>(
    (item, status) =>
      put({ ...item, status, doneAt: status === 'done' ? (item.doneAt ?? new Date().toISOString()) : null }),
    [put],
  )

  const addOneOffNote = useCallback<HomeCtx['addOneOffNote']>(
    (item, author, text) =>
      put({ ...item, notes: [...item.notes, { id: newId('n'), date: new Date().toISOString(), author, text }] }),
    [put],
  )

  return (
    <Ctx.Provider
      value={{
        oneOffs: oneOffCol.items,
        oneOffsLoading: oneOffCol.loading,
        oneOffsError: oneOffCol.error,
        createOneOff,
        updateOneOff: put,
        setOneOffStatus,
        addOneOffNote,
        deleteOneOff: remove,
        habits: habitCol.items,
        habitLogs: logs,
        saveHabit: habitCol.put,
        deleteHabit: habitCol.remove,
        toggleHabit,
        addHabitCount,
        activities: activityCol.items,
        saveActivity: activityCol.put,
        deleteActivity: activityCol.remove,
        improvements: improvementCol.items,
        saveImprovement: putImprovement,
        setImprovementStatus,
        deleteImprovement: improvementCol.remove,
        meetings: meetingCol.items,
        saveMeeting: meetingCol.put,
        homeLoading: habitCol.loading || activityCol.loading || meetingCol.loading,
        homeError: habitCol.error ?? logCol.error ?? activityCol.error ?? improvementCol.error ?? meetingCol.error,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useHome() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useHome debe usarse dentro de <HomeProvider>')
  return ctx
}

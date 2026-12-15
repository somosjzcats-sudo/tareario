import { addDays, format, startOfDay } from 'date-fns'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  buildDateIndex,
  canCompleteNow,
  computeOccurrenceWindow,
  computeRedistribution,
  isDateInVacation,
  isVacationTolerant,
  neighborDatesFromIndex,
  nextFreeDateAfterVacation,
  type OccurrenceWindow,
  type VacationRange,
} from '../lib/availability'
import { computeWeeklyTargetShare, type WeeklyTargetInfo } from '../lib/gamification'
import { starsForOccurrence } from '../lib/stars'
import { generateOccurrences, type ChorePerson } from '../lib/schedule'
import { collection } from '../lib/collections'
import { isAbsent, type Absence } from '../lib/members'
import { useMembers } from './MembersContext'
import { store } from '../lib/store'
import { supabaseConfigured } from '../lib/supabase'
import { useAuth } from './AuthContext'
import type { Occurrence, PersonId, TaskDef } from '../lib/types'

const WINDOW_FWD_DAYS = 42

const absenceCol = collection<Absence>('absence')

/** Primer día real de uso de la app: el origen. Nunca debe existir (ni
 * generarse) ninguna ocurrencia con fecha anterior a esta — de antes no hay
 * nada que repartir, porque la app todavía no existía para nosotros. */
const APP_ORIGIN_DATE = '2026-09-19'
const APP_ORIGIN_DATE_OBJ = new Date(`${APP_ORIGIN_DATE}T00:00:00`)

/** Ids de las ocurrencias pendientes que sobran porque ya hay otra de la
 * misma tarea el mismo día. Se conserva primero la hecha, luego la perdida y,
 * entre pendientes, la creada antes. */
function duplicatePendingIds(occs: Occurrence[]): string[] {
  const rank = (o: Occurrence) => (o.status === 'done' ? 0 : o.status === 'missed' ? 1 : 2)
  const groups = new Map<string, Occurrence[]>()
  for (const o of occs) {
    const key = `${o.taskId}_${o.date}`
    const g = groups.get(key)
    if (g) g.push(o)
    else groups.set(key, [o])
  }
  const out: string[] = []
  for (const g of groups.values()) {
    if (g.length < 2) continue
    const sorted = [...g].sort((a, b) => rank(a) - rank(b) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
    for (const o of sorted.slice(1)) if (o.status === 'pending') out.push(o.id)
  }
  return out
}

function todayStr() {
  return format(new Date(), 'yyyy-MM-dd')
}

export interface OccurrenceAvailability {
  ok: boolean
  reason?: 'too-early' | 'expired'
  window: OccurrenceWindow
  onVacation: boolean
}

interface DataCtx {
  loading: boolean
  error: string | null
  demoMode: boolean
  tasks: TaskDef[]
  tasksById: Map<string, TaskDef>
  occurrences: Occurrence[]
  vacations: VacationRange[]
  /** Ausencias de cada persona (viajes, días fuera…). */
  absences: Absence[]
  availabilityById: Map<string, OccurrenceAvailability>
  weeklyTarget: WeeklyTargetInfo
  /** Fecha (yyyy-MM-dd) desde la que cuentan las estadísticas/puntos, o null
   * si cuenta todo el historial. Las ocurrencias de antes quedan intactas
   * (se siguen viendo día a día en Semana) pero no entran en Estadísticas. */
  statsStartDate: string | null
  /** occurrences ya filtradas por statsStartDate, listas para pasar a las
   * funciones de gamification.ts */
  statsOccurrences: Occurrence[]
  refresh: () => Promise<void>
  completeOccurrence: (id: string, by: PersonId) => Promise<void>
  uncompleteOccurrence: (id: string) => Promise<void>
  reassignOccurrence: (id: string, to: PersonId) => Promise<void>
  saveTasks: (tasks: TaskDef[]) => Promise<void>
  upsertTask: (task: TaskDef) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  regenerateFuture: (nextTasks?: TaskDef[]) => Promise<void>
  addVacation: (v: VacationRange) => Promise<void>
  removeVacation: (id: string) => Promise<void>
  saveAbsence: (a: Absence) => Promise<void>
  removeAbsence: (id: string) => Promise<void>
  /** Reinicia los contadores/estadísticas para que solo cuenten desde esta
   * fecha en adelante (por defecto, hoy). No borra ni toca las ocurrencias. */
  resetStatsFrom: (date?: string) => Promise<void>
  /** Vuelve a contar todo el historial (quita el reinicio). */
  clearStatsReset: () => Promise<void>
}

const Ctx = createContext<DataCtx | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const { requiresLogin, session, loading: authLoading, household } = useAuth()
  const { members, ready: membersReady } = useMembers()
  // El reparto usa siempre la lista de miembros más reciente.
  const peopleRef = useRef<ChorePerson[]>([])
  peopleRef.current = members.map((m) => ({ id: m.id, weight: m.chores }))
  const [absences, setAbsences] = useState<Absence[]>([])
  const [tasks, setTasks] = useState<TaskDef[]>([])
  const [occurrences, setOccurrences] = useState<Occurrence[]>([])
  const [vacations, setVacations] = useState<VacationRange[]>([])
  const [statsStartDate, setStatsStartDate] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  const statsOccurrences = useMemo(
    () => (statsStartDate ? occurrences.filter((o) => o.date >= statsStartDate) : occurrences),
    [occurrences, statsStartDate],
  )

  const weeklyTarget = useMemo(() => computeWeeklyTargetShare(), [])

  // Disponibilidad (ventana de holgura) de cada ocurrencia, calculada una
  // vez para toda la lista y consumida tanto por completeOccurrence como por
  // la UI (checkboxes bloqueados/etiquetas de "disponible desde…").
  const availabilityById = useMemo(() => {
    const map = new Map<string, OccurrenceAvailability>()
    const dateIndex = buildDateIndex(occurrences)
    const now = new Date()
    for (const o of occurrences) {
      const task = tasksById.get(o.taskId)
      if (!task) continue
      const neighbors = neighborDatesFromIndex(dateIndex, o.taskId, o.date)
      const window = computeOccurrenceWindow(task, o.date, neighbors)
      const check = canCompleteNow(task, o.date, window, vacations, now)
      map.set(o.id, { ok: check.ok, reason: check.reason, window, onVacation: isDateInVacation(o.date, vacations) })
    }
    return map
  }, [occurrences, tasksById, vacations])

  const runMaintenance = useCallback(
    async (
      currentTasks: TaskDef[],
      currentOccs: Occurrence[],
      currentVacations: VacationRange[],
      currentAbsences: Absence[],
    ) => {
      const people = peopleRef.current
      const now = new Date()
      const tasksByIdLocal = new Map(currentTasks.map((t) => [t.id, t]))

      // 0. Purga de ocurrencias de antes del origen de la app (19/09). No
      //    deberían poder crearse (ver el paso 3, que ya no genera hacia
      //    atrás), pero si queda alguna de antes de este ajuste, se limpia
      //    aquí: no tiene sentido que exista una tarea de un día en que la
      //    app ni se usaba, y además contaminaría los cálculos de holgura de
      //    las tareas cercanas si se dejara ahí.
      const staleIds = currentOccs.filter((o) => o.date < APP_ORIGIN_DATE).map((o) => o.id)
      if (staleIds.length > 0) {
        await store.deleteOccurrences(staleIds)
        currentOccs = currentOccs.filter((o) => o.date >= APP_ORIGIN_DATE)
      }

      // 0b. Quitar duplicados (misma tarea, mismo día). No deberían existir,
      //     pero mientras la app solo leía las primeras 1000 ocurrencias de
      //     Supabase pudo volver a crear alguna que ya estaba (p. ej. una que
      //     se había corrido de fecha). Nunca se borra una hecha o perdida:
      //     solo sobran las pendientes repetidas, y si todas están
      //     pendientes se queda la más antigua.
      const dupIds = duplicatePendingIds(currentOccs)
      if (dupIds.length > 0) {
        await store.deleteOccurrences(dupIds)
        const dupSet = new Set(dupIds)
        currentOccs = currentOccs.filter((o) => !dupSet.has(o.id))
      }

      // 1. Vacaciones: esos días no hay tareas de casa para nadie.
      //    - Las diarias y semanales pendientes o perdidas que caen dentro se
      //      quitan (no penalizan). Las semanales las vuelve a colocar el
      //      generador en otro día libre de esa semana, si lo hay.
      //    - Las mensuales pendientes se corren al primer día libre después,
      //      para no perderlas durante meses.
      //    Lo que ya se hizo se respeta siempre.
      if (currentVacations.length > 0) {
        const dropIds: string[] = []
        for (const o of currentOccs) {
          if (o.status === 'done') continue
          if (!isDateInVacation(o.date, currentVacations)) continue
          const task = tasksByIdLocal.get(o.taskId)
          if (!task) continue
          if (isVacationTolerant(task)) {
            dropIds.push(o.id)
            continue
          }
          if (o.status !== 'pending') continue
          const newDate = nextFreeDateAfterVacation(o.date, o.taskId, currentOccs, currentVacations)
          if (newDate !== o.date) {
            await store.updateOccurrence(o.id, { date: newDate })
            o.date = newDate
          }
        }
        if (dropIds.length > 0) {
          await store.deleteOccurrences(dropIds)
          const dropSet = new Set(dropIds)
          currentOccs = currentOccs.filter((o) => !dropSet.has(o.id))
        }
      }

      // 1b. Ausencias: a quien no está no se le deja nada ese día. Lo de
      //     días pasados que no hizo deja de contar; lo de hoy pasa a otra
      //     persona que esté; lo de mañana en adelante se quita y el
      //     generador lo reparte de nuevo entre los que estén.
      if (currentAbsences.length > 0) {
        const today = todayStr()
        const dropIds: string[] = []
        for (const o of currentOccs) {
          if (o.status === 'done' || !isAbsent(o.assignedTo, o.date, currentAbsences)) continue
          if (o.date === today && o.status === 'pending') {
            const other = people.find((p) => p.weight > 0 && p.id !== o.assignedTo && !isAbsent(p.id, today, currentAbsences))
            if (other) {
              await store.updateOccurrence(o.id, { assignedTo: other.id })
              o.assignedTo = other.id
              continue
            }
          }
          dropIds.push(o.id)
        }
        if (dropIds.length > 0) {
          await store.deleteOccurrences(dropIds)
          const dropSet = new Set(dropIds)
          currentOccs = currentOccs.filter((o) => !dropSet.has(o.id))
        }
      }

      // 2. Marcar como perdidas las pendientes cuya ventana de disponibilidad
      //    ya ha caducado (diarias: a las 10:00 del día siguiente; semanales/
      //    mensuales: según su holgura respecto a la ocurrencia vecina).
      //    Nada de lo que cae en vacaciones caduca.
      const dateIndex = buildDateIndex(currentOccs)
      const toMiss: Occurrence[] = []
      for (const o of currentOccs) {
        if (o.status !== 'pending') continue
        const task = tasksByIdLocal.get(o.taskId)
        if (!task) continue
        if (isDateInVacation(o.date, currentVacations) || isAbsent(o.assignedTo, o.date, currentAbsences)) continue
        const neighbors = neighborDatesFromIndex(dateIndex, o.taskId, o.date)
        const window = computeOccurrenceWindow(task, o.date, neighbors)
        if (now >= window.expiresAt) toMiss.push(o)
      }
      for (const o of toMiss) {
        await store.updateOccurrence(o.id, { status: 'missed' })
        o.status = 'missed'
      }

      // 3. Generar ocurrencias que falten en la ventana [hoy, hoy+42]. Nunca
      //    se genera hacia atrás (ni ayer, ni antes): un reajuste por editar
      //    o añadir una tarea no tiene por qué —ni debe— crear ni tocar nada
      //    de un día que ya ha pasado, tampoco de hoy si ya existe (eso lo
      //    protege `existingKeys`; lo de hoy en sí nunca se borra, ver
      //    `regenerateFuture`). Como suelo absoluto, tampoco antes del origen
      //    de la app (19/09), aunque en la práctica "hoy" ya lo cubre siempre.
      const start = new Date(Math.max(startOfDay(new Date()).getTime(), APP_ORIGIN_DATE_OBJ.getTime()))
      const end = addDays(new Date(), WINDOW_FWD_DAYS)
      // Importante: la clave "ya cubierta" se construye con taskId+FECHA
      // ACTUAL, no con el `id` guardado. El `id` se pone al crear la
      // ocurrencia (`${taskId}_${date}`) y ya no cambia aunque luego se
      // recoloque su fecha (redistribución o recolocación por vacaciones);
      // si aquí comparásemos por `id`, el generador no reconocería la nueva
      // fecha como cubierta y crearía una ocurrencia duplicada para el mismo
      // día.
      const existingKeys = new Set(currentOccs.map((o) => `${o.taskId}_${o.date}`))
      // Para que el reparto de lo que falta por generar tenga en cuenta lo
      // que YA está fijado esta semana (típicamente hoy, que nunca se toca
      // al reajustar por editar/añadir tareas; ver `regenerateFuture`) y no
      // empiece a contar minutos desde cero como si esos días no existieran.
      const existingOccurrences = currentOccs.map((o) => ({
        date: o.date,
        assignedTo: o.assignedTo,
        minutes: tasksByIdLocal.get(o.taskId)?.minutes ?? 0,
      }))

      // Reparto semanal por minutos, según el peso de cada miembro (ya no
      // se castiga a nadie con más carga por una semana floja).
      const draft = generateOccurrences(currentTasks, {
        start,
        end,
        existingKeys,
        people: people.length > 0 ? people : undefined,
        absences: currentAbsences,
        vacations: currentVacations,
        existingOccurrences,
      })
      if (draft.length === 0) return currentOccs

      const nowIso = new Date().toISOString()
      const newOccs: Occurrence[] = draft.map((d) => ({
        id: d.id,
        taskId: d.taskId,
        date: d.date,
        assignedTo: d.assignedTo,
        status: 'pending',
        completedBy: null,
        completedAt: null,
        points: 0,
        createdAt: nowIso,
      }))
      await store.insertOccurrences(newOccs)
      return [...currentOccs, ...newOccs]
    },
    [],
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [t, o, v, statsStart, ab] = await Promise.all([
        store.getTasks(),
        store.getOccurrences(),
        store.getVacations(),
        store.getStatsStartDate(),
        absenceCol.list(),
      ])
      const finalOccs = await runMaintenance(t, o, v, ab)
      setTasks(t)
      setVacations(v)
      setAbsences(ab)
      setStatsStartDate(statsStart)
      setOccurrences([...finalOccs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido cargando datos')
    } finally {
      setLoading(false)
    }
  }, [runMaintenance])

  useEffect(() => {
    // Con login real, esperamos a saber si hay sesión antes de tocar datos.
    if (requiresLogin && authLoading) return
    if (!membersReady) return
    if (requiresLogin && (!session || !household)) {
      setTasks([])
      setOccurrences([])
      setLoading(false)
      return
    }
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requiresLogin, authLoading, session, household?.id, membersReady])

  // Si la pestaña se queda abierta y cruza la medianoche sin que nada más
  // dispare un refresco, "hoy" cambia pero `occurrences`/`availabilityById`
  // se quedan con los datos y la disponibilidad calculada de ANTES de
  // medianoche — y una tarea que hace un minuto era "de mañana" (con su
  // ventana de disponibilidad aún cerrada) pasaría a mostrarse como la de
  // hoy pero todavía bloqueada ("disponible desde" ese mismo día de hoy),
  // porque nadie ha vuelto a calcular nada desde que cambió el día. Para que
  // no haga falta recargar la página a mano, vigilamos el cambio de fecha
  // (al volver a la pestaña, o como mucho cada minuto) y refrescamos.
  useEffect(() => {
    let lastDay = todayStr()
    const checkDayChange = () => {
      const current = todayStr()
      if (current !== lastDay) {
        lastDay = current
        refresh()
      }
    }
    const intervalId = window.setInterval(checkDayChange, 60_000)
    document.addEventListener('visibilitychange', checkDayChange)
    window.addEventListener('focus', checkDayChange)
    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', checkDayChange)
      window.removeEventListener('focus', checkDayChange)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh])

  const completeOccurrence = useCallback(
    async (id: string, by: PersonId) => {
      const occ = occurrences.find((o) => o.id === id)
      if (!occ) return
      const task = tasksById.get(occ.taskId)
      if (!task) return

      if (occ.status === 'missed') {
        throw new Error(
          task.frequency === 'daily'
            ? 'Esta tarea diaria ya caducó: las diarias se pierden si no se marcan antes de las 10:00 del día siguiente.'
            : 'Esta tarea ya caducó y se dio por perdida.',
        )
      }
      const avail = availabilityById.get(id)
      if (avail && !avail.ok) {
        if (task.frequency === 'daily') {
          throw new Error('Esta tarea diaria ya caducó: las diarias se pierden si no se marcan antes de las 10:00 del día siguiente.')
        }
        if (avail.reason === 'too-early') {
          throw new Error(`Todavía no toca: esta tarea se puede marcar a partir del ${avail.window.earliestDate}.`)
        }
        throw new Error(`Esta tarea ya caducó: el plazo terminaba el ${avail.window.latestDate}.`)
      }

      // Las estrellas de la tarea se guardan también en `points`.
      const points = starsForOccurrence(task, { assignedTo: occ.assignedTo, completedBy: by })
      const patch = { status: 'done' as const, completedBy: by, completedAt: new Date().toISOString(), points }
      await store.updateOccurrence(id, patch)
      setOccurrences((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))

      // Si se ha completado tarde (fuera de su día original), intentamos
      // correr un poco la siguiente ocurrencia de la misma tarea, para que el
      // ritmo real no se comprima y siga sin poder solaparse con la de
      // después. Es un ajuste de un solo paso, no en cadena.
      const today = todayStr()
      if (today > occ.date && task.frequency !== 'daily') {
        const future = occurrences
          .filter((o) => o.taskId === occ.taskId && o.date > occ.date && o.status === 'pending')
          .sort((a, b) => (a.date < b.date ? -1 : 1))
          .map((o) => ({ id: o.id, date: o.date }))
        const redis = computeRedistribution(task, occ.date, today, future)
        if (redis) {
          await store.updateOccurrence(redis.id, { date: redis.date })
          setOccurrences((prev) => prev.map((o) => (o.id === redis.id ? { ...o, date: redis.date } : o)))
        }
      }
    },
    [occurrences, tasksById, availabilityById],
  )

  const uncompleteOccurrence = useCallback(async (id: string) => {
    const patch = { status: 'pending' as const, completedBy: null, completedAt: null, points: 0 }
    await store.updateOccurrence(id, patch)
    setOccurrences((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
  }, [])

  const reassignOccurrence = useCallback(async (id: string, to: PersonId) => {
    await store.updateOccurrence(id, { assignedTo: to })
    setOccurrences((prev) => prev.map((o) => (o.id === id ? { ...o, assignedTo: to } : o)))
  }, [])

  const saveTasks = useCallback(async (next: TaskDef[]) => {
    await store.saveTasks(next)
    setTasks(next)
  }, [])

  /** Reajusta el reparto futuro (tras editar/añadir/borrar una tarea). El
   * reparto de HOY nunca se toca —incluidas las tareas de hoy ya marcadas
   * como hechas por adelantado—, para no trastocar lo que ya está en marcha;
   * solo se borran y regeneran las pendientes de mañana en adelante. */
  const regenerateFuture = useCallback(async (nextTasks?: TaskDef[]) => {
    const today = todayStr()
    const toDelete = occurrences.filter((o) => o.status === 'pending' && o.date > today).map((o) => o.id)
    if (toDelete.length > 0) await store.deleteOccurrences(toDelete)
    // Las tareas fijas de hoy que aún están pendientes sí se pasan a su
    // persona: el resto de hoy no se toca.
    for (const o of occurrences) {
      if (o.status !== 'pending' || o.date !== today) continue
      const fixed = (nextTasks ?? tasks).find((t) => t.id === o.taskId)?.fixedPerson
      if (fixed && o.assignedTo !== fixed && peopleRef.current.some((p) => p.id === fixed) && !isAbsent(fixed, today, absences)) await store.updateOccurrence(o.id, { assignedTo: fixed })
    }
    await refresh()
  }, [occurrences, tasks, absences, refresh])

  const upsertTask = useCallback(
    async (task: TaskDef) => {
      const exists = tasks.some((t) => t.id === task.id)
      const next = exists ? tasks.map((t) => (t.id === task.id ? task : t)) : [...tasks, task]
      await store.saveTasks(next)
      setTasks(next)
      // Reajuste automático: al añadir/editar una tarea, el reparto futuro
      // se recalcula solo (ya no hace falta pulsar un botón).
      await regenerateFuture(next)
    },
    [tasks, regenerateFuture],
  )

  const deleteTask = useCallback(
    async (id: string) => {
      await store.deleteTask(id)
      setTasks((prev) => prev.filter((t) => t.id !== id))
      setOccurrences((prev) => prev.filter((o) => o.taskId !== id))
      await regenerateFuture()
    },
    [regenerateFuture],
  )

  // Al añadir o quitar unas vacaciones se repasa todo: esos días se quedan
  // sin tareas (y lo que ya se había dado por perdido deja de contar), y al
  // quitarlas se vuelven a repartir los días que quedan libres.
  const addVacation = useCallback(
    async (v: VacationRange) => {
      const next = [...vacations, v].sort((a, b) => (a.start < b.start ? -1 : 1))
      await store.saveVacations(next)
      setVacations(next)
      await refresh()
    },
    [vacations, refresh],
  )

  const removeVacation = useCallback(
    async (id: string) => {
      const next = vacations.filter((v) => v.id !== id)
      await store.saveVacations(next)
      setVacations(next)
      await refresh()
    },
    [vacations, refresh],
  )

  // Igual con las ausencias: al guardarlas se reparte de nuevo lo que tenía
  // esa persona esos días.
  const saveAbsence = useCallback(
    async (a: Absence) => {
      await absenceCol.put(a)
      await refresh()
    },
    [refresh],
  )
  const removeAbsence = useCallback(
    async (id: string) => {
      const a = absences.find((x) => x.id === id)
      await absenceCol.remove(id)
      // Al quitarla, lo que quedó repartido entre los demás desde mañana se
      // vuelve a repartir contando con esa persona.
      if (a) {
        const today = todayStr()
        const toDelete = occurrences.filter((o) => o.status === 'pending' && o.date > today && o.date >= a.start && o.date <= a.end).map((o) => o.id)
        if (toDelete.length > 0) await store.deleteOccurrences(toDelete)
      }
      await refresh()
    },
    [absences, occurrences, refresh],
  )

  const resetStatsFrom = useCallback(async (date?: string) => {
    const from = date ?? todayStr()
    await store.saveStatsStartDate(from)
    setStatsStartDate(from)
  }, [])

  const clearStatsReset = useCallback(async () => {
    await store.saveStatsStartDate(null)
    setStatsStartDate(null)
  }, [])

  const value: DataCtx = {
    loading,
    error,
    demoMode: !supabaseConfigured,
    tasks,
    tasksById,
    occurrences,
    vacations,
    absences,
    availabilityById,
    weeklyTarget,
    statsStartDate,
    statsOccurrences,
    refresh,
    completeOccurrence,
    uncompleteOccurrence,
    reassignOccurrence,
    saveTasks,
    upsertTask,
    deleteTask,
    regenerateFuture,
    addVacation,
    removeVacation,
    saveAbsence,
    removeAbsence,
    resetStatsFrom,
    clearStatsReset,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useData() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useData debe usarse dentro de DataProvider')
  return ctx
}

export { todayStr }

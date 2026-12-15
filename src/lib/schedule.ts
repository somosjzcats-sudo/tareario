import {
  addDays,
  differenceInCalendarMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSaturday,
  isSunday,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import type { Occurrence, PersonId, TaskDef } from './types'
import { hashString } from './hash'
import { isDateInVacation, type VacationRange } from './availability'
import { isAbsent, type Absence } from './members'

const EPOCH = new Date(2020, 0, 1)
const WEEKEND_DAYS = [6, 0] // sábado, domingo (getDay())

/** Orden de preferencia de días (0=domingo..6=sábado) para colocar tareas
 * semanales/mensuales evitando amontonar en fin de semana. Se rota por tarea
 * para que no todas caigan siempre en el mismo día. */
function weekdayPreference(seed: number): number[] {
  const base = [2, 3, 4, 1, 5, 6, 0] // mar, mié, jue, lun, vie, sáb, dom
  const rot = seed % base.length
  return [...base.slice(rot), ...base.slice(0, rot)]
}

// lunes..domingo, en términos de getDay() (0=domingo..6=sábado)
const WEEK_ORDER_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0]

/** Elige `count` días de la semana repartidos de forma uniforme (p.ej. F2 =
 * martes y viernes, no lunes y martes), en vez de agruparlos. `seed` rota el
 * punto de partida para que no todas las tareas con el mismo `count` caigan
 * siempre en los mismos días, sin romper el reparto uniforme. */
function evenlySpacedDows(count: number, seed: number): number[] {
  if (count <= 1) return []
  const rotation = seed % WEEK_ORDER_FROM_MONDAY.length
  const rotated = [...WEEK_ORDER_FROM_MONDAY.slice(rotation), ...WEEK_ORDER_FROM_MONDAY.slice(0, rotation)]
  const slotIndexes = Array.from({ length: count }, (_, i) => Math.round((i + 0.5) * (7 / count)) % 7)
  return slotIndexes.map((i) => rotated[i])
}

export function mondayOf(date: Date) {
  return startOfWeek(date, { weekStartsOn: 1 })
}

export function weekKeyOf(dateStr: string): string {
  return format(mondayOf(new Date(dateStr + 'T00:00:00')), 'yyyy-MM-dd')
}

/** ¿Debe activarse esta tarea mensual en este mes, según su intervalMonths? */
function isMonthlyTaskActiveInMonth(task: TaskDef, monthDate: Date): boolean {
  const interval = task.intervalMonths ?? 1
  if (interval <= 1) return true
  const offset = hashString(task.id) % interval
  const monthsSinceEpoch = differenceInCalendarMonths(monthDate, EPOCH)
  return ((monthsSinceEpoch - offset) % interval + interval) % interval === 0
}

function fixedDowFor(task: TaskDef, seed: number): number | null {
  if (task.fixedDay === undefined || task.fixedDay === null) return null
  if (task.fixedDay === 'weekend') return WEEKEND_DAYS[seed % WEEKEND_DAYS.length]
  return task.fixedDay
}

/** Elige `count` fechas dentro de [weekStart, weekStart+6]. Si la tarea tiene
 * día fijo, todas las ocurrencias caen ese día (o se alterna sábado/domingo
 * si el día fijo es "fin de semana"). Si no, reparte evitando fin de semana
 * cuando es posible. */
function pickDatesInWeek(weekStart: Date, count: number, seed: number, task: TaskDef): Date[] {
  const fixedDow = fixedDowFor(task, seed + hashString(weekKeyOfDate(weekStart)))
  if (fixedDow !== null) {
    const diff = (fixedDow - 1 + 7) % 7
    return [addDays(weekStart, diff)]
  }
  const dows = count <= 1 ? [weekdayPreference(seed)[0]] : evenlySpacedDows(count, seed)
  const dates = dows.map((dow) => {
    const diff = (dow - 1 + 7) % 7
    return addDays(weekStart, diff)
  })
  return dates.sort((a, b) => a.getTime() - b.getTime())
}

function weekKeyOfDate(d: Date) {
  return format(d, 'yyyy-MM-dd')
}

/** Elige `count` fechas dentro de un mes, repartidas en semanas distintas. Si
 * la tarea tiene día fijo, busca ese día de la semana dentro de cada bloque. */
function pickDatesInMonth(monthDate: Date, count: number, seed: number, task: TaskDef): Date[] {
  const first = startOfMonth(monthDate)
  const last = endOfMonth(monthDate)
  const days = eachDayOfInterval({ start: first, end: last })
  const weeks = new Map<string, Date[]>()
  for (const d of days) {
    const key = format(mondayOf(d), 'yyyy-MM-dd')
    if (!weeks.has(key)) weeks.set(key, [])
    weeks.get(key)!.push(d)
  }
  const weekBuckets = [...weeks.values()]
  const pref = weekdayPreference(seed)
  const dates: Date[] = []
  for (let i = 0; i < count; i++) {
    const bucket = weekBuckets[Math.floor((i * weekBuckets.length) / count)]
    const fixedDow = fixedDowFor(task, seed + i)
    let chosen: Date | undefined
    if (fixedDow !== null) {
      chosen = bucket.find((d) => getDay(d) === fixedDow)
    }
    if (!chosen) {
      for (const dow of pref) {
        chosen = bucket.find((d) => getDay(d) === dow && !dates.some((x) => x.getTime() === d.getTime()))
        if (chosen) break
      }
    }
    dates.push(chosen ?? bucket[Math.min(i, bucket.length - 1)])
  }
  return dates.sort((a, b) => a.getTime() - b.getTime())
}

interface Placement {
  taskId: string
  date: string
  minutes: number
  room: string
  fixedPerson?: PersonId
}

interface BuildOptions {
  start: Date
  end: Date
  existingKeys: Set<string> // `${taskId}_${date}` ya presentes, no se duplican
  /** Periodos de vacaciones conocidos: dentro no se coloca ninguna tarea
   * (ver addPlacement). */
  vacations?: VacationRange[]
}

/** Primera fase: decide en qué FECHA cae cada ocurrencia (sin decidir
 * todavía quién la hace). Respeta día fijo, evita fin de semana cuando hay
 * margen, y reparte semanales/mensuales dentro de su periodo. */
function buildPlacements(tasks: TaskDef[], opts: BuildOptions): Placement[] {
  const placements: Placement[] = []
  const active = tasks.filter((t) => t.active)
  const seen = new Set<string>()

  function addPlacement(task: TaskDef, date: Date) {
    let d = date
    let dateStr = format(d, 'yyyy-MM-dd')
    // Vacaciones: esos días no hay tareas de casa para nadie.
    //  - Diarias: ese día no se genera.
    //  - Semanales: se busca otro día libre de la misma semana (lunes a
    //    domingo), primero hacia delante; si no hay, esa semana no toca.
    //  - Mensuales: se corren al primer día libre después, para no perderlas
    //    durante meses.
    if (opts.vacations && opts.vacations.length > 0 && isDateInVacation(dateStr, opts.vacations)) {
      if (task.frequency === 'daily') return
      if (task.frequency === 'weekly') {
        const monday = mondayOf(d)
        const candidates: Date[] = []
        // Primero los días que quedan de la semana; si no hay, los de antes
        // (pero nunca antes de lo que se está generando, p. ej. de hoy).
        for (let i = 1; i < 7; i++) candidates.push(addDays(d, i))
        for (let i = 1; i < 7; i++) candidates.push(addDays(d, -i))
        const free = candidates.find((c) => {
          const cs = format(c, 'yyyy-MM-dd')
          return mondayOf(c).getTime() === monday.getTime() && c >= opts.start && !isDateInVacation(cs, opts.vacations!) && !seen.has(`${task.id}_${cs}`) && !opts.existingKeys.has(`${task.id}_${cs}`)
        })
        if (!free) return
        d = free
        dateStr = format(d, 'yyyy-MM-dd')
      } else {
        let guard = 0
        while (isDateInVacation(dateStr, opts.vacations) && guard < 90) {
          const v = opts.vacations.find((v) => dateStr >= v.start && dateStr <= v.end)!
          d = addDays(new Date(v.end + 'T00:00:00'), 1)
          dateStr = format(d, 'yyyy-MM-dd')
          guard++
        }
      }
    }
    if (d < opts.start || d > opts.end) return
    const key = `${task.id}_${dateStr}`
    if (opts.existingKeys.has(key) || seen.has(key)) return
    seen.add(key)
    placements.push({ taskId: task.id, date: dateStr, minutes: task.minutes, room: task.room, fixedPerson: task.fixedPerson })
  }

  const days = eachDayOfInterval({ start: opts.start, end: opts.end })

  for (const day of days) {
    for (const t of active.filter((t) => t.frequency === 'daily')) addPlacement(t, day)
  }

  const weekStarts = new Set<string>()
  for (const day of days) weekStarts.add(format(mondayOf(day), 'yyyy-MM-dd'))
  for (const weekStartStr of weekStarts) {
    const weekStart = new Date(weekStartStr + 'T00:00:00')
    for (const t of active.filter((t) => t.frequency === 'weekly')) {
      const seed = hashString(t.id)
      const dates = pickDatesInWeek(weekStart, t.timesPerPeriod, seed, t)
      for (const d of dates) addPlacement(t, d)
    }
  }

  const monthStarts = new Set<string>()
  for (const day of days) monthStarts.add(format(startOfMonth(day), 'yyyy-MM-dd'))
  for (const monthStartStr of monthStarts) {
    const monthStart = new Date(monthStartStr + 'T00:00:00')
    for (const t of active.filter((t) => t.frequency === 'monthly')) {
      if (!isMonthlyTaskActiveInMonth(t, monthStart)) continue
      const seed = hashString(t.id)
      const dates = pickDatesInMonth(monthStart, t.timesPerPeriod, seed, t)
      for (const d of dates) addPlacement(t, d)
    }
  }

  return placements
}

export interface DraftOccurrence {
  id: string
  taskId: string
  date: string
  assignedTo: PersonId
  minutes: number
}

/** Quién entra en el reparto y con cuánto peso (1 = carga completa, 0.5 =
 * la mitad de minutos, 0 = solo sus tareas fijas). */
export interface ChorePerson {
  id: PersonId
  weight: number
}

export interface GenerateOptions extends BuildOptions {
  /** Miembros del hogar y su peso en el reparto. Por defecto, Zaira y Jef a
   * partes iguales. */
  people?: ChorePerson[]
  /** Ausencias: esos días a esa persona no se le asigna nada. */
  absences?: Absence[]
  /** Ocurrencias que YA existen y no se van a (re)crear aquí — p.ej. las de
   * hoy, que no se tocan al reajustar el reparto por editar/añadir tareas —
   * pero cuyos minutos ya cuentan para el total semanal de su semana. Sin
   * esto, el reparto de lo que falta por generar esa misma semana empezaría
   * a contar los minutos desde cero, como si esos días no existieran, y
   * podría descompensar el resto de la semana. */
  existingOccurrences?: { date: string; assignedTo: PersonId; minutes: number }[]
}

/**
 * Genera las ocurrencias que faltan entre `start` y `end` (ambos inclusive)
 * para el catálogo de tareas dado.
 *
 * Reglas clave:
 * - Todas las tareas del MISMO día y la MISMA habitación se asignan siempre
 *   a la MISMA persona (no tiene sentido que uno limpie la mesa y otro el
 *   polvo del salón el mismo día) — esto también enlaza automáticamente una
 *   tarea diaria con una semanal/mensual de la misma sala si coinciden ese
 *   día.
 * - El objetivo de equilibrio es el TOTAL DE MINUTOS POR SEMANA de cada
 *   persona, en proporción a su peso: con pesos 1, 1 y 0.5, el tercero
 *   hace la mitad de minutos que cada uno de los otros dos.
 * - Quien está ausente un día no recibe nada ese día (ni sus tareas fijas,
 *   que pasan a otra persona).
 */
export function generateOccurrences(tasks: TaskDef[], opts: GenerateOptions): DraftOccurrence[] {
  const placements = buildPlacements(tasks, opts)
  const people = (opts.people ?? [{ id: 'zaira', weight: 1 }, { id: 'jef', weight: 1 }])
  const absences = opts.absences ?? []
  const ids = people.map((p) => p.id)
  const weightOf = new Map(people.map((p) => [p.id, p.weight]))

  // Agrupar por fecha, y dentro de cada fecha por habitación.
  const byDate = new Map<string, Placement[]>()
  for (const p of placements) {
    if (!byDate.has(p.date)) byDate.set(p.date, [])
    byDate.get(p.date)!.push(p)
  }
  const sortedDates = [...byDate.keys()].sort()

  // Minutos ya comprometidos por semana en ocurrencias que no pasan por
  // aquí (p.ej. las de hoy, preservadas al reajustar). El reparto de lo
  // nuevo de esa misma semana arranca desde este punto, no desde cero.
  const existingWeekTotals = new Map<string, Map<PersonId, number>>()
  for (const o of opts.existingOccurrences ?? []) {
    const wk = weekKeyOf(o.date)
    if (!existingWeekTotals.has(wk)) existingWeekTotals.set(wk, new Map())
    const m = existingWeekTotals.get(wk)!
    m.set(o.assignedTo, (m.get(o.assignedTo) ?? 0) + o.minutes)
  }

  let weekTotals = new Map<PersonId, number>()
  let currentWeekKey: string | null = null
  let rr = 0 // para desempatar por turnos

  function pickPerson(date: string): PersonId {
    const present = ids.filter((id) => !isAbsent(id, date, absences))
    let pool = present.filter((id) => (weightOf.get(id) ?? 0) > 0)
    // Si los que hacen tareas no están, que lo haga quien esté; y si no hay
    // nadie, el reparto normal (son días que en la práctica serán
    // vacaciones o se reasignarán a mano).
    if (pool.length === 0) pool = present
    if (pool.length === 0) pool = ids.filter((id) => (weightOf.get(id) ?? 0) > 0)
    if (pool.length === 0) pool = ids
    const score = (id: PersonId) => (weekTotals.get(id) ?? 0) / Math.max(weightOf.get(id) ?? 0, 0.05)
    let best: PersonId[] = []
    let bestScore = Infinity
    for (const id of pool) {
      const sc = score(id)
      if (sc < bestScore - 0.0001) {
        best = [id]
        bestScore = sc
      } else if (Math.abs(sc - bestScore) < 0.0001) best.push(id)
    }
    const pick = best[rr % best.length]
    rr += 1
    return pick
  }

  const draft: DraftOccurrence[] = []

  for (const dateStr of sortedDates) {
    const wk = weekKeyOf(dateStr)
    if (wk !== currentWeekKey) {
      currentWeekKey = wk
      weekTotals = new Map(existingWeekTotals.get(wk) ?? [])
    }

    const byRoom = new Map<string, Placement[]>()
    for (const p of byDate.get(dateStr)!) {
      if (!byRoom.has(p.room)) byRoom.set(p.room, [])
      byRoom.get(p.room)!.push(p)
    }
    // orden determinista: habitaciones con más carga primero
    const roomGroups = [...byRoom.entries()].sort((a, b) => {
      const sumA = a[1].reduce((s, p) => s + p.minutes, 0)
      const sumB = b[1].reduce((s, p) => s + p.minutes, 0)
      return sumB - sumA || a[0].localeCompare(b[0])
    })

    // Tareas fijas por persona: van siempre a su persona (si es del hogar y
    // ese día está). Si una sala tiene alguna tarea fija ese día, el resto
    // de tareas de esa sala ese día se van con ella (regla de "misma sala,
    // misma persona"). Estos grupos se asignan primero, y los libres
    // equilibran después los minutos.
    const fixedOk = (p: Placement) => !!p.fixedPerson && ids.includes(p.fixedPerson) && !isAbsent(p.fixedPerson, dateStr, absences)
    const anchored = roomGroups.filter(([, g]) => g.some(fixedOk))
    const free = roomGroups.filter(([, g]) => !g.some(fixedOk))

    const add = (id: PersonId, minutes: number) => weekTotals.set(id, (weekTotals.get(id) ?? 0) + minutes)

    for (const [, groupPlacements] of anchored) {
      const anchor = groupPlacements.find(fixedOk)!.fixedPerson!
      for (const p of groupPlacements) {
        const assignedTo = fixedOk(p) ? p.fixedPerson! : anchor
        add(assignedTo, p.minutes)
        draft.push({ id: `${p.taskId}_${p.date}`, taskId: p.taskId, date: p.date, assignedTo, minutes: p.minutes })
      }
    }

    for (const [, groupPlacements] of free) {
      const assignedTo = pickPerson(dateStr)
      add(assignedTo, groupPlacements.reduce((s, p) => s + p.minutes, 0))
      for (const p of groupPlacements) {
        draft.push({ id: `${p.taskId}_${p.date}`, taskId: p.taskId, date: p.date, assignedTo, minutes: p.minutes })
      }
    }
  }

  return draft.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export function isWeekend(dateStr: string): boolean {
  const d = new Date(dateStr + 'T00:00:00')
  return isSaturday(d) || isSunday(d)
}

export type { Occurrence }

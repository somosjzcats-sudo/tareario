import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { isDateInVacation, type VacationRange } from './availability'
import type { HabitLog, Occurrence, OneOff, PersonId, TaskDef } from './types'
import { everyone } from './members'

/**
 * Estrellas ⭐: la gamificación positiva que sustituye a los puntos.
 *
 * - Se ganan haciendo tareas (por tamaño), cumpliendo hábitos y terminando
 *   puntuales. Nunca se quitan por fallar: lo que no se hace, no suma.
 * - Se gastan en la tienda de premios del hogar.
 * - Además, todo lo ganado llena el tarro común (una meta compartida).
 * - Las rachas dan cofres sorpresa; cada semana hay un comodín para que un
 *   mal día no rompa la racha, y los días de vacaciones la dejan en pausa.
 *
 * Lo ganado se calcula siempre a partir del historial (tareas hechas,
 * hábitos, puntuales); solo se guardan aparte los canjes y los cofres
 * abiertos. Así no hay un saldo que se pueda desincronizar.
 */

/** Tareas pequeñas 1 ⭐, medianas 2 ⭐, grandes 3 ⭐. */
export function taskStars(minutes: number): number {
  if (minutes <= 10) return 1
  if (minutes <= 30) return 2
  return 3
}
export function sizeLabel(minutes: number): string {
  return minutes <= 10 ? 'Rápida' : minutes <= 30 ? 'Media' : 'Grande'
}

/** +1 ⭐ de «gracias» por hacer una tarea que era de otra persona. */
export const THANKS_BONUS = 1
export const HABIT_STARS = 1
export const DEFAULT_ONEOFF_STARS = 3
/** Un cofre cada 7 días seguidos de racha… */
export const STREAK_CHEST_DAYS = 7
/** …y otro cada 25 tareas hechas. */
export const TASKS_PER_CHEST = 25

/** Estrellas que da una tarea hecha por `by`. */
export function starsForOccurrence(task: TaskDef | undefined, o: Pick<Occurrence, 'assignedTo' | 'completedBy'>): number {
  const base = taskStars(task?.minutes ?? 0)
  return base + (o.completedBy && o.completedBy !== o.assignedTo ? THANKS_BONUS : 0)
}

export interface Reward {
  id: string
  name: string
  emoji: string
  cost: number
  createdAt: string
}

/** Un canje: un premio de la tienda o lo que tocó en un cofre. */
export interface Redemption {
  id: string
  person: PersonId
  name: string
  emoji: string
  /** Estrellas gastadas (0 si salió de un cofre). */
  cost: number
  source: 'shop' | 'chest'
  createdAt: string
  /** Cuándo se disfrutó; mientras sea null, está «por disfrutar». */
  enjoyedAt: string | null
  /** Los canjes de los peques esperan a que un admin los apruebe. Sin
   * estado = aprobado (los de los adultos, al momento). Uno rechazado
   * devuelve las estrellas. */
  status?: 'pending' | 'approved' | 'rejected'
  decidedBy?: PersonId | null
  decidedAt?: string | null
}

export function isWaiting(r: Redemption) {
  return r.status === 'pending'
}
export function isRejected(r: Redemption) {
  return r.status === 'rejected'
}

export type ChestPrize = { kind: 'stars'; stars: number } | { kind: 'reward'; name: string; emoji: string }

export interface ChestOpen {
  id: string
  person: PersonId
  openedAt: string
  prize: ChestPrize
}

/** Meta del tarro común. Se llena con todo lo que ganáis desde `startDate`. */
export interface JarGoal {
  id: string
  name: string
  emoji: string
  target: number
  startDate: string // yyyy-MM-dd
  createdAt: string
  doneAt: string | null
}

export const SUGGESTED_REWARDS: Omit<Reward, 'id' | 'createdAt'>[] = [
  { name: 'Antojo dulce', emoji: '🍫', cost: 20 },
  { name: 'Elijo la peli', emoji: '🎬', cost: 30 },
  { name: 'Elijo la cena', emoji: '🍕', cost: 40 },
  { name: 'Me libro de fregar un día', emoji: '🧽', cost: 50 },
  { name: 'Masaje de 15 minutos', emoji: '💆', cost: 60 },
  { name: 'Mañana de dormir sin despertador', emoji: '😴', cost: 70 },
  { name: 'Desayuno en la cama', emoji: '🥐', cost: 80 },
  { name: 'Elijo el plan del finde', emoji: '🗺️', cost: 150 },
]

export const SUGGESTED_JARS: { name: string; emoji: string; target: number }[] = [
  { name: 'Cena en el japonés', emoji: '🍣', target: 300 },
  { name: 'Tarde de spa', emoji: '🧖', target: 500 },
  { name: 'Escapada de finde', emoji: '🏕️', target: 1200 },
]

export interface StarSources {
  occurrences: Occurrence[]
  tasksById: Map<string, TaskDef>
  habitLogs: HabitLog[]
  oneOffs: OneOff[]
  redemptions: Redemption[]
  chests: ChestOpen[]
  vacations: VacationRange[]
  /** Día desde el que cuentan las estrellas (el estreno del sistema). */
  start: string
  today: string
}

export interface Earning {
  person: PersonId
  date: string
  stars: number
  kind: 'task' | 'habit' | 'oneoff'
}

/** Todo lo ganado (sin contar cofres), de los dos, desde `start`. */
export function earnings(src: StarSources): Earning[] {
  const out: Earning[] = []
  for (const o of src.occurrences) {
    if (o.status !== 'done' || o.date < src.start) continue
    const by = o.completedBy ?? o.assignedTo
    out.push({ person: by, date: o.date, stars: starsForOccurrence(src.tasksById.get(o.taskId), o), kind: 'task' })
  }
  for (const l of src.habitLogs) {
    if (l.count <= 0 || l.date < src.start) continue
    out.push({ person: l.person, date: l.date, stars: HABIT_STARS, kind: 'habit' })
  }
  for (const o of src.oneOffs) {
    if (o.status !== 'done' || !o.doneAt) continue
    const date = format(new Date(o.doneAt), 'yyyy-MM-dd')
    if (date < src.start) continue
    const people: PersonId[] = o.assignedTo === 'both' ? everyone() : [o.assignedTo]
    for (const p of people) out.push({ person: p, date, stars: o.stars ?? DEFAULT_ONEOFF_STARS, kind: 'oneoff' })
  }
  return out
}

export interface StreakInfo {
  current: number
  best: number
  /** Veces que la racha llegó a un múltiplo de 7 (cada una, un cofre). */
  milestones: number
  /** ¿Queda el comodín de esta semana? */
  wildcardLeft: boolean
}

/** Racha de días al día con las tareas asignadas. Un día malo por semana se
 * salva con el comodín; los días de vacaciones o sin tareas no cuentan ni la
 * rompen. Hoy solo suma cuando ya está todo hecho. */
export function computeStreak(src: StarSources, person: PersonId): StreakInfo {
  const byDate = new Map<string, Occurrence[]>()
  for (const o of src.occurrences) {
    if (o.assignedTo !== person || o.date < src.start || o.date > src.today) continue
    const list = byDate.get(o.date)
    if (list) list.push(o)
    else byDate.set(o.date, [o])
  }
  let run = 0
  let best = 0
  let milestones = 0
  const usedWildcard = new Set<string>()
  const weekKey = (d: string) => format(startOfWeek(parseISO(d), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  let d = parseISO(src.start)
  const end = parseISO(src.today)
  while (d <= end) {
    const ds = format(d, 'yyyy-MM-dd')
    d = addDays(d, 1)
    const items = byDate.get(ds)
    if (!items || items.length === 0 || isDateInVacation(ds, src.vacations)) continue
    const allDone = items.every((o) => o.status === 'done')
    if (allDone) {
      run += 1
      best = Math.max(best, run)
      if (run % STREAK_CHEST_DAYS === 0) milestones += 1
      continue
    }
    if (ds === src.today) continue // hoy aún hay tiempo
    const wk = weekKey(ds)
    if (!usedWildcard.has(wk)) {
      usedWildcard.add(wk) // el comodín salva la racha, pero ese día no suma
      continue
    }
    run = 0
  }
  return { current: run, best, milestones, wildcardLeft: !usedWildcard.has(weekKey(src.today)) }
}

export interface StarSummary {
  person: PersonId
  earned: number
  fromTasks: number
  fromHabits: number
  fromOneOffs: number
  fromChests: number
  spent: number
  balance: number
  thisWeek: number
  tasksDone: number
  streak: StreakInfo
  chestsEarned: number
  chestsOpened: number
  chestsAvailable: number
}

export function summarize(src: StarSources, person: PersonId): StarSummary {
  const mine = earnings(src).filter((e) => e.person === person)
  const sum = (kind: Earning['kind']) => mine.filter((e) => e.kind === kind).reduce((s, e) => s + e.stars, 0)
  const fromTasks = sum('task')
  const fromHabits = sum('habit')
  const fromOneOffs = sum('oneoff')
  const myChests = src.chests.filter((c) => c.person === person)
  const fromChests = myChests.reduce((s, c) => s + (c.prize.kind === 'stars' ? c.prize.stars : 0), 0)
  const spent = src.redemptions.filter((r) => r.person === person && !isRejected(r)).reduce((s, r) => s + r.cost, 0)
  const earned = fromTasks + fromHabits + fromOneOffs + fromChests
  const weekStart = format(startOfWeek(parseISO(src.today), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const thisWeek = mine.filter((e) => e.date >= weekStart).reduce((s, e) => s + e.stars, 0)
  const tasksDone = mine.filter((e) => e.kind === 'task').length
  const streak = computeStreak(src, person)
  const chestsEarned = streak.milestones + Math.floor(tasksDone / TASKS_PER_CHEST)
  return {
    person,
    earned,
    fromTasks,
    fromHabits,
    fromOneOffs,
    fromChests,
    spent,
    balance: earned - spent,
    thisWeek,
    tasksDone,
    streak,
    chestsEarned,
    chestsOpened: myChests.length,
    chestsAvailable: Math.max(0, chestsEarned - myChests.length),
  }
}

/** Lo que lleva el tarro: lo ganado por todos (sin cofres) desde que empezó la meta. */
export function jarProgress(src: StarSources, goal: JarGoal): number {
  return earnings(src)
    .filter((e) => e.date >= goal.startDate)
    .reduce((s, e) => s + e.stars, 0)
}

/** Sorteo de un cofre: casi siempre estrellas, a veces un premio pequeño
 * gratis de la tienda, y alguna vez el gordo. */
export function rollChest(rewards: Reward[], rand: () => number = Math.random): ChestPrize {
  const r = rand()
  const small = rewards.filter((x) => x.cost <= 50)
  if (r < 0.12) return { kind: 'stars', stars: 15 }
  if (r < 0.37 && small.length > 0) {
    const pick = small[Math.floor(rand() * small.length)]
    return { kind: 'reward', name: pick.name, emoji: pick.emoji }
  }
  const amounts = [3, 5, 8]
  return { kind: 'stars', stars: amounts[Math.floor(rand() * amounts.length)] }
}

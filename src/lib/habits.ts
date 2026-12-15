import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import type { Habit, HabitLog, PersonId } from './types'
import { everyone } from './members'

export function habitPeople(h: Habit): PersonId[] {
  return h.who === 'both' ? everyone() : [h.who]
}

export function logId(habitId: string, person: PersonId, date: string) {
  return `${habitId}_${person}_${date}`
}

export function countIn(logs: HabitLog[], habitId: string, person: PersonId, from: string, to: string) {
  return logs
    .filter((l) => l.habitId === habitId && l.person === person && l.date >= from && l.date <= to)
    .reduce((s, l) => s + l.count, 0)
}

/** Racha de días seguidos cumplidos (para hábitos diarios), contando hacia
 * atrás desde hoy (si hoy aún no está marcado, desde ayer). */
export function streak(logs: HabitLog[], habitId: string, person: PersonId, today: string): number {
  const days = new Set(logs.filter((l) => l.habitId === habitId && l.person === person && l.count > 0).map((l) => l.date))
  let d = parseISO(today)
  if (!days.has(today)) d = addDays(d, -1)
  let n = 0
  while (days.has(format(d, 'yyyy-MM-dd'))) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** Texto corto de progreso para hoy: "racha: 6 días", "2 de 3 esta semana",
 * "1 de 2 libros este mes". */
export function progressLabel(h: Habit, logs: HabitLog[], person: PersonId, today: string): string {
  if (h.target.kind === 'daily') {
    const s = streak(logs, h.id, person, today)
    return s > 0 ? `racha: ${s} ${s === 1 ? 'día' : 'días'}` : 'empieza hoy'
  }
  if (h.target.kind === 'weekly') {
    const from = format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), 'yyyy-MM-dd')
    return `${countIn(logs, h.id, person, from, today)} de ${h.target.times} esta semana`
  }
  const from = format(startOfMonth(parseISO(today)), 'yyyy-MM-dd')
  return `${countIn(logs, h.id, person, from, today)} de ${h.target.amount} ${h.target.unit} este mes`
}

/** Cumplimiento en un periodo [from, to] para la retro: "5 de 7". */
export function compliance(h: Habit, logs: HabitLog[], person: PersonId, from: string, to: string): { done: number; goal: number } {
  const days = differenceInCalendarDays(parseISO(to), parseISO(from)) + 1
  const done = countIn(logs, h.id, person, from, to)
  if (h.target.kind === 'daily') return { done: Math.min(done, days), goal: days }
  if (h.target.kind === 'weekly') return { done, goal: Math.max(1, Math.round((h.target.times * days) / 7)) }
  // mensual: objetivo del mes en curso (al final de `to`)
  const mFrom = format(startOfMonth(parseISO(to)), 'yyyy-MM-dd')
  const mTo = format(endOfMonth(parseISO(to)), 'yyyy-MM-dd')
  return { done: countIn(logs, h.id, person, mFrom, mTo), goal: h.target.amount }
}

export function targetLabel(h: Habit): string {
  if (h.target.kind === 'daily') return 'cada día'
  if (h.target.kind === 'weekly') return `${h.target.times} veces por semana`
  return `${h.target.amount} ${h.target.unit} al mes`
}

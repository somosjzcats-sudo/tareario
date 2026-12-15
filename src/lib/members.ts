import type { PersonId } from './types'

/**
 * Miembros del hogar: los adultos, los niños, los abuelos… Cada uno con su
 * nombre, emoji y color, su papel y cuánto entra en el reparto de tareas.
 *
 * Con Supabase vienen de la tabla `members` (el «cuánto entra en el
 * reparto» se guarda aparte en app_config, para no tener que tocar SQL).
 * En modo demo, de localStorage.
 *
 * Además de en MembersContext, la lista vive en un registro de módulo para
 * que las funciones puras (estrellas, hábitos…) sepan quiénes son «todos».
 */
export type Role = 'admin' | 'adult' | 'kid'

export interface HouseMember {
  id: PersonId
  name: string
  emoji: string
  color: string
  role: Role
  active: boolean
  /** Tiene cuenta propia para entrar. Sin cuenta = perfil que se usa desde
   * el móvil de un adulto (lo normal para niños). */
  hasAccount: boolean
  /** Cuánto entra en el reparto automático de tareas de casa: 0 = nada (solo
   * sus tareas fijas), 0.5 = la mitad que un adulto, 1 = carga completa. */
  chores: number
}

export interface MemberConf {
  id: PersonId
  chores: number
}

/** Ausencia de una persona (un viaje de trabajo, unos días con los
 * abuelos…): esos días no se le asignan tareas ni se le cuentan como
 * perdidas; se reparten entre los demás. */
export interface Absence {
  id: string
  person: PersonId
  start: string // yyyy-MM-dd
  end: string // yyyy-MM-dd
  note: string
}

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', adult: 'Adulto', kid: 'Peque' }
export const ROLE_EMOJI: Record<Role, string> = { admin: '👑', adult: '🧑', kid: '🧒' }

export const MEMBER_COLORS = ['#D55181', '#3987E5', '#E07B00', '#1E9E6A', '#8B5CF6', '#D9480F', '#0E8F8C', '#B4538F']
export const MEMBER_EMOJIS = ['🦊', '🐻', '🐱', '🐶', '🐰', '🐼', '🦁', '🐸', '🐨', '🦄', '🐯', '🐧', '🐵', '🦉', '🐢', '🐙', '👵', '👴', '👧', '👦']

export const CHORE_OPTIONS: { value: number; label: string; hint: string }[] = [
  { value: 1, label: 'Completa', hint: 'Como un adulto' },
  { value: 0.5, label: 'Media', hint: 'La mitad de minutos' },
  { value: 0.25, label: 'Un poquito', hint: 'Una cuarta parte' },
  { value: 0, label: 'Nada', hint: 'Solo sus tareas fijas' },
]

export function defaultChores(role: Role) {
  return role === 'kid' ? 0 : 1
}

export const DEFAULT_MEMBERS: HouseMember[] = [
  { id: 'zaira', name: 'Zaira', emoji: '🦊', color: '#D55181', role: 'admin', active: true, hasAccount: true, chores: 1 },
  { id: 'jef', name: 'Jef', emoji: '🐻', color: '#3987E5', role: 'admin', active: true, hasAccount: true, chores: 1 },
]

let registry: HouseMember[] = DEFAULT_MEMBERS

export function setMemberRegistry(list: HouseMember[]) {
  registry = list.length > 0 ? list : DEFAULT_MEMBERS
}

/** Miembros activos, en orden. */
export function activeMembers(): HouseMember[] {
  return registry.filter((m) => m.active)
}

/** Ids de todos los miembros activos (lo que significa «todos»). */
export function everyone(): PersonId[] {
  return activeMembers().map((m) => m.id)
}

export function personInfo(id: PersonId): HouseMember {
  return registry.find((m) => m.id === id) ?? { id, name: id, emoji: '🙂', color: '#8A8A99', role: 'adult', active: false, hasAccount: false, chores: 0 }
}

/** «los dos» si sois dos, «todos» si sois más. */
export function allLabel(capital = false) {
  const s = activeMembers().length > 2 ? 'todos' : 'los dos'
  return capital ? s[0].toUpperCase() + s.slice(1) : s
}

export function isAbsent(person: PersonId, date: string, absences: Absence[]) {
  return absences.some((a) => a.person === person && a.start <= date && a.end >= date)
}

/** Id corto a partir del nombre («Lucía» → «lucia»), sin repetir. */
export function memberIdFor(name: string, taken: string[]): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 20) || 'miembro'
  let id = base
  for (let i = 2; taken.includes(id) || id === 'both'; i++) id = `${base}-${i}`
  return id
}

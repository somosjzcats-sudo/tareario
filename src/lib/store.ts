import { PAGE_SIZE, hid, supabase, supabaseConfigured } from './supabase'
import type { Occurrence, PersonId, TaskDef } from './types'
import type { VacationRange } from './availability'
import { TASKS as SEED_TASKS } from '../data/tasks'

export interface Store {
  getTasks(): Promise<TaskDef[]>
  saveTasks(tasks: TaskDef[]): Promise<void>
  deleteTask(id: string): Promise<void>
  getOccurrences(): Promise<Occurrence[]>
  insertOccurrences(occs: Occurrence[]): Promise<void>
  updateOccurrence(id: string, patch: Partial<Occurrence>): Promise<void>
  deleteOccurrences(ids: string[]): Promise<void>
  getVacations(): Promise<VacationRange[]>
  saveVacations(vacations: VacationRange[]): Promise<void>
  getStatsStartDate(): Promise<string | null>
  saveStatsStartDate(date: string | null): Promise<void>
}

// ---------------- LocalStorage (modo demo / sin Supabase configurado) ----------------

const LS_TASKS = 'tareario:tasks'
const LS_OCC = 'tareario:occurrences'
const LS_VACATIONS = 'tareario:vacations'
const LS_STATS_START = 'tareario:statsStartDate'
const LS_FIXED_INIT = 'tareario:fixedPeopleInit'

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeLS<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // almacenamiento no disponible, ignoramos (modo demo)
  }
}

class LocalStore implements Store {
  async getTasks() {
    const existing = readLS<TaskDef[] | null>(LS_TASKS, null)
    let tasks = existing && existing.length ? existing : SEED_TASKS
    if (!readLS<boolean>(LS_FIXED_INIT, false)) {
      const map = defaultFixedPeople(tasks)
      tasks = tasks.map((t) => (map[t.id] ? { ...t, fixedPerson: map[t.id] } : t))
      writeLS(LS_FIXED_INIT, true)
    }
    writeLS(LS_TASKS, tasks)
    return tasks
  }
  async saveTasks(tasks: TaskDef[]) {
    writeLS(LS_TASKS, tasks)
  }
  async deleteTask(id: string) {
    const tasks = readLS<TaskDef[]>(LS_TASKS, [])
    writeLS(LS_TASKS, tasks.filter((t) => t.id !== id))
    const occs = readLS<Occurrence[]>(LS_OCC, [])
    writeLS(LS_OCC, occs.filter((o) => o.taskId !== id))
  }
  async getOccurrences() {
    return readLS<Occurrence[]>(LS_OCC, [])
  }
  async insertOccurrences(occs: Occurrence[]) {
    const current = readLS<Occurrence[]>(LS_OCC, [])
    const byId = new Map(current.map((o) => [o.id, o]))
    for (const o of occs) if (!byId.has(o.id)) byId.set(o.id, o)
    writeLS(LS_OCC, [...byId.values()])
  }
  async updateOccurrence(id: string, patch: Partial<Occurrence>) {
    const current = readLS<Occurrence[]>(LS_OCC, [])
    const next = current.map((o) => (o.id === id ? { ...o, ...patch } : o))
    writeLS(LS_OCC, next)
  }
  async deleteOccurrences(ids: string[]) {
    const current = readLS<Occurrence[]>(LS_OCC, [])
    const idSet = new Set(ids)
    writeLS(LS_OCC, current.filter((o) => !idSet.has(o.id)))
  }
  async getVacations() {
    return readLS<VacationRange[]>(LS_VACATIONS, [])
  }
  async saveVacations(vacations: VacationRange[]) {
    writeLS(LS_VACATIONS, vacations)
  }
  async getStatsStartDate() {
    return readLS<string | null>(LS_STATS_START, null)
  }
  async saveStatsStartDate(date: string | null) {
    writeLS(LS_STATS_START, date)
  }
}

// ---------------- Tareas fijas por persona ----------------

/** Tareas que se fijan a una persona la primera vez que se carga la app con
 * esta función (lo acordado: la cama siempre para Jef y el baño diario
 * siempre para Zaira). Después se cambian desde Ajustes. */
export function defaultFixedPeople(tasks: TaskDef[]): Record<string, PersonId> {
  const map: Record<string, PersonId> = {}
  for (const t of tasks) {
    if (t.frequency !== 'daily') continue
    if (t.room === 'Habitación' && t.title === 'Cama') map[t.id] = 'jef'
    else if (t.room === 'Baño') map[t.id] = 'zaira'
  }
  return map
}

// ---------------- Supabase ----------------

function fixedDayToDb(fixedDay: TaskDef['fixedDay']): string | null {
  if (fixedDay === undefined || fixedDay === null) return null
  return String(fixedDay)
}
function fixedDayFromDb(value: unknown): TaskDef['fixedDay'] {
  if (value === null || value === undefined || value === '') return undefined
  if (value === 'weekend') return 'weekend'
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function toDbTask(t: TaskDef) {
  return {
    id: t.id,
    room: t.room,
    title: t.title,
    detail: t.detail ?? null,
    frequency: t.frequency,
    interval_months: t.intervalMonths ?? 1,
    times_per_period: t.timesPerPeriod,
    minutes: t.minutes,
    active: t.active,
    fixed_day: fixedDayToDb(t.fixedDay),
  }
}
function fromDbTask(r: Record<string, unknown>): TaskDef {
  return {
    id: r.id as string,
    room: r.room as string,
    title: r.title as string,
    detail: (r.detail as string) ?? undefined,
    frequency: r.frequency as TaskDef['frequency'],
    intervalMonths: (r.interval_months as number) ?? 1,
    timesPerPeriod: r.times_per_period as number,
    minutes: r.minutes as number,
    fixedDay: fixedDayFromDb(r.fixed_day),
    active: r.active as boolean,
  }
}
function toDbOcc(o: Occurrence) {
  return {
    id: o.id,
    task_id: o.taskId,
    date: o.date,
    assigned_to: o.assignedTo,
    status: o.status,
    completed_by: o.completedBy,
    completed_at: o.completedAt,
    points: o.points,
  }
}
function fromDbOcc(r: Record<string, unknown>): Occurrence {
  return {
    id: r.id as string,
    taskId: r.task_id as string,
    date: r.date as string,
    assignedTo: r.assigned_to as Occurrence['assignedTo'],
    status: r.status as Occurrence['status'],
    completedBy: (r.completed_by as Occurrence['completedBy']) ?? null,
    completedAt: (r.completed_at as string) ?? null,
    points: (r.points as number) ?? 0,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  }
}

class SupabaseStore implements Store {
  async getTasks() {
    const { data, error } = await supabase.from('tasks').select('*').eq('household_id', hid())
    if (error) throw error
    // Un hogar nuevo empieza sin tareas: las elige del catálogo al entrar
    // (ver CatalogPicker). Antes se copiaba aquí la lista de Zaira y Jef.
    if (!data || data.length === 0) return []
    const tasks: TaskDef[] = data.map(fromDbTask)
    // La persona fija de cada tarea se guarda aparte, en app_config, para no
    // tener que cambiar el esquema de la tabla tasks.
    const fixed = await supabase.from('app_config').select('value').eq('household_id', hid()).eq('key', 'task_fixed_people').maybeSingle()
    if (fixed.error) throw fixed.error
    let map = fixed.data?.value as Record<string, PersonId> | undefined
    // Las fijas de serie (la cama para Jef, el baño para Zaira) solo tienen
    // sentido con la lista original de su casa.
    if (!map && tasks.some((t) => SEED_TASKS.some((s) => s.id === t.id))) {
      map = defaultFixedPeople(tasks)
      await supabase.from('app_config').upsert({ household_id: hid(), key: 'task_fixed_people', value: map }, { onConflict: 'household_id,key' })
    }
    const fixedMap = map ?? {}
    return tasks.map((t) => (fixedMap[t.id] ? { ...t, fixedPerson: fixedMap[t.id] } : { ...t, fixedPerson: undefined }))
  }
  async saveTasks(tasks: TaskDef[]) {
    const { error } = await supabase.from('tasks').upsert(tasks.map((t) => ({ ...toDbTask(t), household_id: hid() })), { onConflict: 'household_id,id' })
    if (error) throw error
    const map: Record<string, PersonId> = {}
    for (const t of tasks) if (t.fixedPerson) map[t.id] = t.fixedPerson
    const res = await supabase.from('app_config').upsert({ household_id: hid(), key: 'task_fixed_people', value: map }, { onConflict: 'household_id,key' })
    if (res.error) throw res.error
  }
  async deleteTask(id: string) {
    // occurrences se borran en cascada por la FK definida en supabase/schema.sql
    const { error } = await supabase.from('tasks').delete().eq('household_id', hid()).eq('id', id)
    if (error) throw error
  }
  async getOccurrences() {
    // Supabase devuelve como mucho 1000 filas por consulta. Con meses de uso
    // hay bastantes más ocurrencias, así que hay que pedirlas por páginas:
    // si no, las más recientes (hoy, ayer…) no llegaban nunca a la app, que
    // las volvía a crear como pendientes y el histórico salía vacío.
    const rows: Record<string, unknown>[] = []
    for (let from = 0; ; ) {
      const { data, error } = await supabase
        .from('occurrences')
        .select('*')
        .eq('household_id', hid())
        .order('date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      rows.push(...data)
      from += data.length
    }
    return rows.map(fromDbOcc)
  }
  async insertOccurrences(occs: Occurrence[]) {
    if (occs.length === 0) return
    const { error } = await supabase.from('occurrences').upsert(occs.map((o) => ({ ...toDbOcc(o), household_id: hid() })), { onConflict: 'household_id,id', ignoreDuplicates: true })
    if (error) throw error
  }
  async updateOccurrence(id: string, patch: Partial<Occurrence>) {
    const dbPatch: Record<string, unknown> = {}
    if (patch.assignedTo !== undefined) dbPatch.assigned_to = patch.assignedTo
    if (patch.status !== undefined) dbPatch.status = patch.status
    if (patch.completedBy !== undefined) dbPatch.completed_by = patch.completedBy
    if (patch.completedAt !== undefined) dbPatch.completed_at = patch.completedAt
    if (patch.points !== undefined) dbPatch.points = patch.points
    if (patch.date !== undefined) dbPatch.date = patch.date
    const { error } = await supabase.from('occurrences').update(dbPatch).eq('household_id', hid()).eq('id', id)
    if (error) throw error
  }
  async deleteOccurrences(ids: string[]) {
    // En tandas: con cientos de ids la URL del borrado se hace demasiado
    // larga y el servidor la rechaza (pasaba al «Forzar regeneración»).
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('occurrences').delete().eq('household_id', hid()).in('id', ids.slice(i, i + 100))
      if (error) throw error
    }
  }
  async getVacations(): Promise<VacationRange[]> {
    const { data, error } = await supabase.from('app_config').select('value').eq('household_id', hid()).eq('key', 'vacations').maybeSingle()
    if (error) throw error
    return (data?.value as VacationRange[] | undefined) ?? []
  }
  async saveVacations(vacations: VacationRange[]) {
    const { error } = await supabase.from('app_config').upsert({ household_id: hid(), key: 'vacations', value: vacations }, { onConflict: 'household_id,key' })
    if (error) throw error
  }
  async getStatsStartDate(): Promise<string | null> {
    const { data, error } = await supabase.from('app_config').select('value').eq('household_id', hid()).eq('key', 'stats_start_date').maybeSingle()
    if (error) throw error
    return (data?.value as string | undefined) ?? null
  }
  async saveStatsStartDate(date: string | null) {
    if (date === null) {
      const { error } = await supabase.from('app_config').delete().eq('household_id', hid()).eq('key', 'stats_start_date')
      if (error) throw error
      return
    }
    const { error } = await supabase.from('app_config').upsert({ household_id: hid(), key: 'stats_start_date', value: date }, { onConflict: 'household_id,key' })
    if (error) throw error
  }
}

export const store: Store = supabaseConfigured ? new SupabaseStore() : new LocalStore()

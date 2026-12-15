import { PAGE_SIZE, supabase } from './supabase'
import { APP_NAME } from './brand'

/** Llamadas a las funciones de supabase/migration_fase4.sql. */

function friendly(e: { message: string; code?: string } | null): Error | null {
  if (!e) return null
  if (e.code === 'PGRST202' || /function .* does not exist|Could not find the function/i.test(e.message)) {
    return new Error('Falta un paso en Supabase: ejecuta supabase/migration_fase4.sql en el SQL Editor.')
  }
  return new Error(e.message)
}

export async function acceptInvitation(code: string, name?: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_invitation', { p_code: code.trim().toUpperCase(), p_name: name?.trim() || null })
  const err = friendly(error)
  if (err) throw err
  return data as string
}

export async function createInvitation(household: string, opts: { memberId?: string | null; role?: 'admin' | 'adult' | 'kid'; name?: string | null }): Promise<string> {
  const { data, error } = await supabase.rpc('create_invitation', {
    p_household: household,
    p_member_id: opts.memberId ?? null,
    p_role: opts.role ?? 'adult',
    p_name: opts.name ?? null,
  })
  const err = friendly(error)
  if (err) throw err
  return data as string
}

export async function createHousehold(name: string, emoji: string, adminName: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_household', { p_name: name, p_emoji: emoji, p_admin_name: adminName || null })
  const err = friendly(error)
  if (err) throw err
  return data as string
}

export interface HouseholdOverview {
  id: string
  name: string
  emoji: string
  created_at: string
  members: number
  accounts: number
  tasks: number
  done_7d: number
  last_done: string | null
  open_invites: number
  admin_code: string | null
}

export async function platformHouseholds(): Promise<HouseholdOverview[]> {
  const { data, error } = await supabase.rpc('platform_households')
  const err = friendly(error)
  if (err) throw err
  return (data ?? []) as HouseholdOverview[]
}

export async function updateHousehold(id: string, patch: { name: string; emoji: string }) {
  const { error } = await supabase.from('households').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Enlace que abre la app lista para crear la cuenta con ese código. */
export function inviteLink(code: string) {
  return `${window.location.origin}${window.location.pathname}?invite=${code}`
}

const PENDING = 'tareario:pendingInvite'
export const pendingInvite = {
  get: () => {
    try {
      return localStorage.getItem(PENDING)
    } catch {
      return null
    }
  },
  set: (code: string, name: string) => localStorage.setItem(PENDING, JSON.stringify({ code, name })),
  clear: () => localStorage.removeItem(PENDING),
  read(): { code: string; name: string } | null {
    const raw = this.get()
    if (!raw) return null
    try {
      return JSON.parse(raw) as { code: string; name: string }
    } catch {
      return null
    }
  },
}

/** Código de ?invite= en la URL, si viene. */
export function inviteFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('invite')
  } catch {
    return null
  }
}

/* ── Fase 5a: alta propia, borrar y descargar ─────────────────────────── */

function friendly5a(e: { message: string; code?: string } | null): Error | null {
  if (!e) return null
  if (e.code === 'PGRST202' || /function .* does not exist|Could not find the function/i.test(e.message)) {
    return new Error('Falta un paso en Supabase: ejecuta supabase/migration_fase5a.sql en el SQL Editor.')
  }
  return new Error(e.message)
}

/** Crea un hogar nuevo con la cuenta conectada como admin. */
export async function createMyHousehold(opts: { name: string; emoji?: string; myName?: string; myEmoji?: string }): Promise<string> {
  const { data, error } = await supabase.rpc('create_my_household', {
    p_name: opts.name.trim(),
    p_emoji: opts.emoji || '🏠',
    p_my_name: opts.myName?.trim() || null,
    p_my_emoji: opts.myEmoji || '🙂',
  })
  const err = friendly5a(error)
  if (err) throw err
  return data as string
}

export async function deleteMyHousehold() {
  const err = friendly5a((await supabase.rpc('delete_my_household')).error)
  if (err) throw err
}

export async function deleteMyAccount() {
  const err = friendly5a((await supabase.rpc('delete_my_account')).error)
  if (err) throw err
}

async function allRows(table: string, household: string, order: string[]) {
  const rows: Record<string, unknown>[] = []
  for (let from = 0; ; ) {
    let q = supabase.from(table).select('*').eq('household_id', household)
    for (const o of order) q = q.order(o, { ascending: true })
    const { data, error } = await q.range(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    if (!data || data.length === 0) break
    rows.push(...data)
    from += data.length
    if (data.length < PAGE_SIZE) break
  }
  return rows
}

/** Todos los datos del hogar en un solo objeto, para descargarlos. */
export async function exportHousehold(household: string) {
  const [h, members, tasks, occurrences, config] = await Promise.all([
    supabase.from('households').select('*').eq('id', household).maybeSingle(),
    allRows('members', household, ['id']),
    allRows('tasks', household, ['id']),
    allRows('occurrences', household, ['date', 'id']),
    allRows('app_config', household, ['key']),
  ])
  if (h.error) throw new Error(h.error.message)
  return {
    exportado: new Date().toISOString(),
    app: APP_NAME,
    hogar: h.data,
    // Los ids de cuenta no aportan nada fuera de la app.
    miembros: members.map(({ user_id, ...m }) => ({ ...m, tiene_cuenta: !!user_id })),
    tareas: tasks,
    historial: occurrences,
    ajustes: config,
  }
}

/** Hogar que hay que crear en cuanto la cuenta entre (si al darse de alta
 * había que confirmar el email primero). */
const PENDING_HOME = 'tareario:pendingHousehold'
export interface PendingHome {
  name: string
  emoji: string
  myName: string
  myEmoji: string
}
export const pendingHousehold = {
  set: (h: PendingHome) => localStorage.setItem(PENDING_HOME, JSON.stringify(h)),
  clear: () => localStorage.removeItem(PENDING_HOME),
  read(): PendingHome | null {
    try {
      const raw = localStorage.getItem(PENDING_HOME)
      return raw ? (JSON.parse(raw) as PendingHome) : null
    } catch {
      return null
    }
  },
}

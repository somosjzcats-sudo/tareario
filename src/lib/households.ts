import { supabase } from './supabase'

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

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { collection } from '../lib/collections'
import { DEFAULT_MEMBERS, defaultChores, personInfo, setMemberRegistry, type HouseMember, type MemberConf, type Role } from '../lib/members'
import { hid, supabase, supabaseConfigured } from '../lib/supabase'
import type { PersonId } from '../lib/types'
import { useAuth } from './AuthContext'

interface MembersCtx {
  ready: boolean
  error: string | null
  /** Todos, también los desactivados (para mostrar el historial). */
  allMembers: HouseMember[]
  /** Los activos. */
  members: HouseMember[]
  info: (id: PersonId) => HouseMember
  saveMember: (m: HouseMember) => Promise<void>
  reload: () => Promise<void>
}

const Ctx = createContext<MembersCtx | null>(null)

type MemberRow = Omit<HouseMember, 'chores'>

const localMembers = collection<MemberRow>('member')
const confs = collection<MemberConf>('memberconf')

async function loadRows(): Promise<MemberRow[]> {
  if (!supabaseConfigured) {
    const rows = await localMembers.list()
    return rows.length > 0 ? rows : DEFAULT_MEMBERS.map(({ chores: _c, ...r }) => r)
  }
  const { data, error } = await supabase
    .from('members')
    .select('id, name, emoji, color, role, active, user_id')
    .eq('household_id', hid())
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    emoji: (r.emoji as string) ?? '🙂',
    color: (r.color as string | null) ?? '#8A8A99',
    role: r.role as Role,
    active: r.active as boolean,
    hasAccount: !!r.user_id,
  }))
}

export function MembersProvider({ children }: { children: ReactNode }) {
  const { requiresLogin, session, loading: authLoading, household } = useAuth()
  const [allMembers, setAllMembers] = useState<HouseMember[]>(DEFAULT_MEMBERS)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const [rows, cs] = await Promise.all([loadRows(), confs.list()])
      const list = rows.map((r) => ({ ...r, chores: cs.find((c) => c.id === r.id)?.chores ?? defaultChores(r.role) }))
      setMemberRegistry(list)
      setAllMembers(list)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los miembros')
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    if (requiresLogin && (authLoading || !session || !household)) return
    void reload()
  }, [requiresLogin, authLoading, session, household?.id, reload])

  const saveMember = useCallback(
    async (m: HouseMember) => {
      if (supabaseConfigured) {
        const { error: err } = await supabase
          .from('members')
          .upsert({ household_id: hid(), id: m.id, name: m.name, emoji: m.emoji, color: m.color, role: m.role, active: m.active }, { onConflict: 'household_id,id' })
        if (err) throw new Error(err.message.includes('row-level security') ? 'Solo quien administra el hogar puede cambiar los miembros.' : err.message)
      } else {
        const { chores: _c, ...row } = m
        // En demo, la primera vez se guardan también los de serie.
        const existing = await localMembers.list()
        if (existing.length === 0) for (const d of allMembers) if (d.id !== m.id) await localMembers.put((({ chores: _x, ...r }) => r)(d))
        await localMembers.put(row)
      }
      await confs.put({ id: m.id, chores: m.chores })
      const next = allMembers.some((x) => x.id === m.id) ? allMembers.map((x) => (x.id === m.id ? m : x)) : [...allMembers, m]
      setMemberRegistry(next)
      setAllMembers(next)
    },
    [allMembers],
  )

  const members = useMemo(() => allMembers.filter((m) => m.active), [allMembers])
  // `info` cambia de identidad cuando cambia la lista, para que los useMemo
  // que dependen de ella se recalculen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const info = useCallback((id: PersonId) => personInfo(id), [allMembers])

  return <Ctx.Provider value={{ ready: ready || (requiresLogin && !session), error, allMembers, members, info, saveMember, reload }}>{children}</Ctx.Provider>
}

export function useMembers() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useMembers debe usarse dentro de MembersProvider')
  return ctx
}

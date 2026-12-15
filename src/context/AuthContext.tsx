import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { setCurrentHousehold, supabase, supabaseConfigured } from '../lib/supabase'
import type { PersonId } from '../lib/types'
import { acceptInvitation, createMyHousehold, deleteMyAccount, deleteMyHousehold, pendingHousehold, pendingInvite } from '../lib/households'
import { TERMS_VERSION } from '../lib/legal'

interface AuthCtx {
  /** true si esta instalación usa Supabase y por tanto requiere login real */
  requiresLogin: boolean
  loading: boolean
  session: Session | null
  /** Miembro del hogar de la cuenta conectada. */
  authPerson: PersonId | null
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  /** Crear una cuenta nueva (para entrar con un código de invitación).
   * needsConfirm = Supabase ha mandado un email para confirmarla. */
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsConfirm: boolean }>
  /** Usar un código de invitación con la cuenta conectada. */
  joinWithCode: (code: string, name?: string) => Promise<void>
  /** Crear un hogar propio con la cuenta conectada (queda como admin). */
  createHome: (opts: { name: string; emoji: string; myName: string; myEmoji: string }) => Promise<void>
  /** Mandar el email para elegir una contraseña nueva. */
  resetPassword: (email: string) => Promise<{ error: string | null }>
  /** La cuenta ha entrado desde el enlace de «he olvidado la contraseña». */
  recovering: boolean
  updatePassword: (password: string) => Promise<{ error: string | null }>
  /** Borrar la cuenta (y el hogar, si era su única cuenta). */
  deleteAccount: () => Promise<void>
  /** Borrar el hogar entero (solo admins). */
  deleteHousehold: () => Promise<void>
  /** Volver a leer el hogar de la cuenta (tras cambiarlo). */
  reloadMembership: () => Promise<void>
  /** Hogar de la cuenta conectada (null en modo demo o si no tiene). */
  household: Household | null
  /** Su perfil dentro del hogar. */
  member: Member | null
  /** Superadmin de la app (puede ver todos los hogares). */
  isPlatformAdmin: boolean
  /** Si no se pudo saber el hogar (p. ej. falta la migración de Supabase). */
  householdError: string | null
}

export interface Household {
  id: string
  name: string
  emoji: string
}
export interface Member {
  id: string
  name: string
  emoji: string
  role: 'admin' | 'adult' | 'kid'
}

interface Membership {
  userId: string
  household: Household | null
  member: Member | null
  isPlatformAdmin: boolean
  error: string | null
}

/** Busca el hogar y el perfil de la cuenta, y si es superadmin. */
async function loadMembership(userId: string): Promise<Membership> {
  const m = await supabase
    .from('members')
    .select('household_id, id, name, emoji, role, households(name, emoji)')
    .eq('user_id', userId)
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (m.error) {
    const missing = m.error.code === '42P01' || m.error.code === 'PGRST205' || /members/.test(m.error.message)
    return {
      userId,
      household: null,
      member: null,
      isPlatformAdmin: false,
      error: missing ? 'Falta preparar la base de datos para hogares: ejecuta supabase/migration_multihogar.sql en Supabase.' : m.error.message,
    }
  }
  const pa = await supabase.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle()
  const row = m.data as { household_id: string; id: string; name: string; emoji: string; role: Member['role']; households: { name: string; emoji: string } | null } | null
  if (!row) return { userId, household: null, member: null, isPlatformAdmin: !!pa.data, error: null }
  return {
    userId,
    household: { id: row.household_id, name: row.households?.name ?? 'Mi hogar', emoji: row.households?.emoji ?? '🏠' },
    member: { id: row.id, name: row.name, emoji: row.emoji, role: row.role },
    isPlatformAdmin: !!pa.data,
    error: null,
  }
}

/** Dirección de la app sin parámetros (a donde vuelven los enlaces de los emails). */
function appUrl() {
  return window.location.origin + window.location.pathname
}

const Ctx = createContext<AuthCtx | null>(null)

function personFromSession(session: Session | null): PersonId | null {
  const p = session?.user?.user_metadata?.person
  return p === 'zaira' || p === 'jef' ? p : null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(supabaseConfigured)
  const [membership, setMembership] = useState<Membership | null>(null)
  const [recovering, setRecovering] = useState(false)
  const userId = session?.user?.id ?? null

  useEffect(() => {
    if (!supabaseConfigured || !userId) {
      setCurrentHousehold(null)
      return
    }
    let cancelled = false
    void (async () => {
      let ms = await loadMembership(userId)
      // Si se creó la cuenta con un código y había que confirmar el email,
      // el código se usa ahora, al entrar por primera vez.
      const pending = pendingInvite.read()
      if (!ms.household && !ms.error && pending) {
        try {
          await acceptInvitation(pending.code, pending.name)
          ms = await loadMembership(userId)
        } catch (e) {
          ms = { ...ms, error: null }
          console.warn('No se pudo usar el código pendiente', e)
        }
        pendingInvite.clear()
      }
      // Igual con un hogar propio pedido al darse de alta.
      const home = pendingHousehold.read()
      if (!ms.household && !ms.error && home) {
        try {
          await createMyHousehold(home)
          ms = await loadMembership(userId)
        } catch (e) {
          console.warn('No se pudo crear el hogar pendiente', e)
        }
        pendingHousehold.clear()
      }
      if (cancelled) return
      setCurrentHousehold(ms.household?.id ?? null)
      setMembership(ms)
    })()
    return () => {
      cancelled = true
    }
  }, [userId])

  async function reloadMembership() {
    if (!userId) return
    const ms = await loadMembership(userId)
    setCurrentHousehold(ms.household?.id ?? null)
    setMembership(ms)
  }

  async function joinWithCode(code: string, name?: string) {
    await acceptInvitation(code, name)
    await reloadMembership()
  }

  async function createHome(opts: { name: string; emoji: string; myName: string; myEmoji: string }) {
    await createMyHousehold(opts)
    await reloadMembership()
  }

  async function resetPassword(email: string) {
    if (!supabaseConfigured) return { error: 'Supabase no está configurado.' }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() })
    return { error: error ? error.message : null }
  }

  async function updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (!error) setRecovering(false)
    return { error: error ? error.message : null }
  }

  async function deleteAccount() {
    await deleteMyAccount()
    pendingInvite.clear()
    pendingHousehold.clear()
    // La cuenta ya no existe: basta con olvidar la sesión en este dispositivo.
    await supabase.auth.signOut({ scope: 'local' })
    window.location.replace(appUrl())
  }

  async function deleteHousehold() {
    await deleteMyHousehold()
    // Empezar de cero: así no queda nada del hogar borrado en memoria.
    window.location.replace(appUrl())
  }

  async function signUp(email: string, password: string) {
    if (!supabaseConfigured) return { error: 'Supabase no está configurado.', needsConfirm: false }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: appUrl(),
        // Queda guardado cuándo aceptó la privacidad y las condiciones.
        data: { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() },
      },
    })
    if (error) return { error: error.message, needsConfirm: false }
    return { error: null, needsConfirm: !data.session }
  }

  // Mientras no sabemos el hogar de esta cuenta, seguimos «cargando»: así
  // nada intenta leer datos sin saber de qué hogar son.
  const current = membership && membership.userId === userId ? membership : null
  const membershipLoading = supabaseConfigured && !!userId && !current

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(next)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  async function signIn(email: string, password: string) {
    if (!supabaseConfigured) return { error: 'Supabase no está configurado.' }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }

  async function signOut() {
    if (!supabaseConfigured) return
    await supabase.auth.signOut()
  }

  const value: AuthCtx = {
    requiresLogin: supabaseConfigured,
    loading: loading || membershipLoading,
    // Sin hogar no hay datos que enseñar: se trata como sesión sin
    // configurar (ver App).
    session,
    authPerson: current?.member ? current.member.id : current?.household ? personFromSession(session) : null,
    household: current?.household ?? null,
    member: current?.member ?? null,
    isPlatformAdmin: current?.isPlatformAdmin ?? false,
    householdError: current?.error ?? null,
    signIn,
    signOut,
    signUp,
    joinWithCode,
    createHome,
    resetPassword,
    recovering,
    updatePassword,
    deleteAccount,
    deleteHousehold,
    reloadMembership,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}

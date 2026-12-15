import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { useMembers } from './MembersContext'
import type { PersonId } from '../lib/types'

interface ProfileCtx {
  /** Quién está usando la app ahora en este dispositivo. */
  me: PersonId | null
  /** Con login: la persona de la cuenta conectada (aunque ahora esté usando
   * la app un peque desde su móvil). */
  accountPerson: PersonId | null
  /** A quién se puede cambiar desde aquí: en demo, a cualquiera; con login,
   * a ti y a los perfiles sin cuenta (niños, abuelos…). */
  switchable: PersonId[]
  canSwitch: boolean
  setMe: (p: PersonId) => void
  clear: () => void
}

const Ctx = createContext<ProfileCtx | null>(null)

const LS_KEY = 'tareario:me'
const LS_ACTING = 'tareario:acting'

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { requiresLogin, authPerson, signOut } = useAuth()
  const { members, ready } = useMembers()
  const [localMe, setLocalMe] = useState<PersonId | null>(() => {
    try {
      return localStorage.getItem(requiresLogin ? LS_ACTING : LS_KEY)
    } catch {
      return null
    }
  })

  const switchable = useMemo(
    () => (requiresLogin ? members.filter((m) => m.id === authPerson || !m.hasAccount).map((m) => m.id) : members.map((m) => m.id)),
    [requiresLogin, members, authPerson],
  )

  // Si el perfil guardado ya no existe (o no se puede usar desde esta
  // cuenta), se olvida.
  useEffect(() => {
    if (ready && localMe && !switchable.includes(localMe)) {
      localStorage.removeItem(requiresLogin ? LS_ACTING : LS_KEY)
      setLocalMe(null)
    }
  }, [ready, localMe, switchable, requiresLogin])

  function setMe(p: PersonId) {
    if (!switchable.includes(p)) return
    if (requiresLogin && p === authPerson) {
      localStorage.removeItem(LS_ACTING)
      setLocalMe(null)
      return
    }
    localStorage.setItem(requiresLogin ? LS_ACTING : LS_KEY, p)
    setLocalMe(p)
  }
  function clear() {
    if (requiresLogin) {
      localStorage.removeItem(LS_ACTING)
      void signOut()
      return
    }
    localStorage.removeItem(LS_KEY)
    setLocalMe(null)
  }

  const valid = localMe && (!ready || switchable.includes(localMe)) ? localMe : null
  const me = requiresLogin ? (authPerson ? (valid ?? authPerson) : null) : valid

  return (
    <Ctx.Provider value={{ me, accountPerson: requiresLogin ? authPerson : me, switchable, canSwitch: switchable.length > 1, setMe, clear }}>
      {children}
    </Ctx.Provider>
  )
}

export function useProfile() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useProfile debe usarse dentro de ProfileProvider')
  return ctx
}

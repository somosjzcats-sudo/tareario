import { useState } from 'react'
import NavBar, { type Tab } from './components/NavBar'
import Sidebar from './components/Sidebar'
import ProfilePicker from './components/ProfilePicker'
import Login from './components/Login'
import TodayView from './components/TodayView'
import WeekView from './components/WeekView'
import PendientesView from './components/PendientesView'
import ReunionView from './components/ReunionView'
import HabitosView from './components/Habits'
import MasView from './components/MasView'
import CompraView, { MenuMeetingStep, type CocinaSub } from './components/CompraView'
import type { MeetingStep } from './components/ReunionView'
import StatsView from './components/StatsView'
import PremiosView, { PremiosMeetingStep } from './components/PremiosView'
import Celebrate from './components/Celebrate'
import SettingsView from './components/SettingsView'
import { useProfile } from './context/ProfileContext'
import { useData } from './context/DataContext'
import { useAuth } from './context/AuthContext'
import { inviteFromUrl } from './lib/households'
import { personInfo } from './lib/members'
import CatalogPicker from './components/CatalogPicker'
import LegalPage, { LegalLinks } from './components/LegalPages'
import { legalPageFromUrl } from './lib/legal'
import { EmojiRow, HOME_EMOJIS, ME_EMOJIS, fieldClass, fieldStyle, translateAuthError } from './components/Login'

const MEETING_EXTRA_STEPS: MeetingStep[] = [
  { id: 'menu', name: 'Menú', emoji: '🍽️', minutes: 8, render: (m) => <MenuMeetingStep from={m.planStart} to={m.planEnd} /> },
  { id: 'premios', name: 'Premios', emoji: '🎁', minutes: 3, render: () => <PremiosMeetingStep /> },
]

function JoinWithCode() {
  const { joinWithCode } = useAuth()
  const [code, setCode] = useState(inviteFromUrl() ?? '')
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!code.trim()) return
        setBusy(true)
        setErr(null)
        try {
          await joinWithCode(code, name)
        } catch (ex) {
          setErr(ex instanceof Error ? ex.message : 'No se pudo usar el código')
        } finally {
          setBusy(false)
        }
      }}
      className="w-full max-w-xs space-y-2 text-left"
    >
      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código de invitación" aria-label="Código de invitación" className="w-full rounded-lg px-3 py-2.5 text-sm tracking-widest font-semibold" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }} />
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" aria-label="Tu nombre" className="w-full rounded-lg px-3 py-2.5 text-sm" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }} />
      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
      <button type="submit" disabled={busy || !code.trim()} className="w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
        {busy ? 'Entrando…' : 'Unirme al hogar'}
      </button>
    </form>
  )
}

function CreateHome() {
  const { createHome } = useAuth()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🏠')
  const [myName, setMyName] = useState('')
  const [myEmoji, setMyEmoji] = useState('🙂')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setErr('Ponle un nombre a tu hogar.')
        setBusy(true)
        setErr(null)
        try {
          await createHome({ name, emoji, myName, myEmoji })
        } catch (ex) {
          setErr(ex instanceof Error ? ex.message : 'No se pudo crear el hogar')
        } finally {
          setBusy(false)
        }
      }}
      className="w-full max-w-xs space-y-2 text-left"
    >
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Nombre de tu hogar" aria-label="Nombre de tu hogar" className={`w-full ${fieldClass}`} style={fieldStyle} />
      <EmojiRow label="Emoji del hogar" options={HOME_EMOJIS} value={emoji} onChange={setEmoji} />
      <input value={myName} onChange={(e) => setMyName(e.target.value)} maxLength={40} placeholder="Tu nombre" aria-label="Tu nombre" className={`w-full ${fieldClass}`} style={fieldStyle} />
      <EmojiRow label="Tu emoji" options={ME_EMOJIS} value={myEmoji} onChange={setMyEmoji} />
      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
        {busy ? 'Creando tu hogar…' : 'Crear mi hogar'}
      </button>
    </form>
  )
}

function NewPassword() {
  const { updatePassword } = useAuth()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center safe-top safe-bottom">
      <div className="text-5xl">🔑</div>
      <h1 className="text-xl font-semibold">Elige tu contraseña nueva</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setErr(null)
          const { error } = await updatePassword(pw)
          setBusy(false)
          if (error) setErr(translateAuthError(error))
        }}
        className="w-full max-w-xs space-y-2 text-left"
      >
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Contraseña nueva (mínimo 8 caracteres)
          <input type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={fieldClass} style={fieldStyle} />
        </label>
        {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {busy ? 'Guardando…' : 'Guardar y entrar'}
        </button>
      </form>
    </div>
  )
}

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="text-sm text-[color:var(--color-text-dim)]">Cargando…</span>
    </div>
  )
}

export default function App() {
  const { me } = useProfile()
  const { error, loading: dataLoading, tasks } = useData()
  const [skipCatalog, setSkipCatalog] = useState(false)
  const { requiresLogin, loading: authLoading, session, authPerson, signOut, household, householdError, recovering } = useAuth()
  const [tab, setTab] = useState<Tab>('hoy')
  const [cocinaSub, setCocinaSub] = useState<CocinaSub>('menu')
  const [legalPage] = useState(legalPageFromUrl)

  if (legalPage) return <LegalPage page={legalPage} />

  if (requiresLogin) {
    if (authLoading) return <Spinner />
    if (!session) return <Login />
    if (recovering) return <NewPassword />
    if (!authPerson) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center safe-top safe-bottom">
          <div className="text-4xl">{householdError || household ? '⚠️' : '🏡'}</div>
          <h1 className="text-lg font-semibold">{householdError ? 'Falta un paso en Supabase' : !household ? 'Tu cuenta aún no tiene hogar' : 'Cuenta sin configurar'}</h1>
          <p className="text-sm text-[color:var(--color-text-dim)] max-w-sm">
            {householdError
              ? householdError
              : !household
                ? 'Crea tu hogar o, si te han pasado un código de invitación, únete al de tu familia.'
                : 'Tu cuenta ha iniciado sesión pero no tiene asignado a quién pertenece (qué miembro del hogar es). Pide a quien configuró Supabase que lo revise.'}
          </p>
          {!householdError && !household && (
            <>
              <CreateHome />
              <p className="text-xs font-semibold text-[color:var(--color-text-dim)] mt-2">o únete con un código</p>
              <JoinWithCode />
            </>
          )}
          {(householdError || household) && (
            <p className="text-xs text-[color:var(--color-text-dim)] max-w-sm">
              Si ya lo has arreglado en Supabase, cierra sesión y vuelve a entrar.
            </p>
          )}
          <button
            onClick={() => void signOut()}
            className="mt-1 text-sm font-medium px-4 py-2 rounded-lg"
            style={{ background: 'var(--color-surface-2)', color: 'var(--color-text)' }}
          >
            Cerrar sesión
          </button>
          <LegalLinks />
        </div>
      )
    }
  } else if (!me) {
    return <ProfilePicker />
  }

  // Hogar recién creado: lo primero es elegir sus tareas del catálogo.
  if (requiresLogin && household && !dataLoading && !error && tasks.length === 0 && !skipCatalog && tab !== 'ajustes') {
    const isAdmin = !!me && personInfo(me).role === 'admin'
    return (
      <div className="min-h-screen safe-top px-4 md:px-8 pt-6 md:pt-10 pb-32 max-w-md md:max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold mb-1" style={{ fontFamily: 'var(--font-heading)' }}>
          ¡Bienvenidos a {household.emoji} {household.name}!
        </h1>
        {isAdmin ? (
          <>
            <p className="text-sm text-[color:var(--color-text-dim)] mb-4">Vamos a elegir las tareas de casa. La app las repartirá sola entre todos.</p>
            <CatalogPicker welcome />
            <button onClick={() => { setSkipCatalog(true); setTab('ajustes') }} className="mt-4 text-sm underline text-[color:var(--color-text-dim)]">
              Prefiero crearlas yo desde cero
            </button>
          </>
        ) : (
          <p className="text-sm text-[color:var(--color-text-dim)]">Quien administra vuestro hogar está eligiendo las tareas. En cuanto estén, las verás aquí. 🧹</p>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen safe-top">
      <Sidebar active={tab} onChange={setTab} cocinaSub={cocinaSub} onCocinaSub={(s) => { setCocinaSub(s); setTab('compra') }} />
      <div className="md:pl-56">
        {error && (
          <div className="px-4 py-2 text-xs text-center" style={{ background: 'var(--color-danger)', color: 'var(--color-on-accent)' }}>
            Error cargando datos: {error}
          </div>
        )}
        {tab === 'hoy' && <TodayView onGoTo={setTab} />}
        {tab === 'semana' && <WeekView />}
        {tab === 'pendientes' && <PendientesView />}
        {tab === 'compra' && <CompraView sub={cocinaSub} onSub={setCocinaSub} />}
        {tab === 'reunion' && <ReunionView extraSteps={MEETING_EXTRA_STEPS} />}
        {tab === 'habitos' && <HabitosView />}
        {tab === 'mas' && <MasView onGoTo={setTab} />}
        {tab === 'stats' && <StatsView />}
        {tab === 'premios' && <PremiosView />}
        {tab === 'ajustes' && <SettingsView />}
      </div>
      <NavBar active={tab} onChange={setTab} />
      <Celebrate />
    </div>
  )
}

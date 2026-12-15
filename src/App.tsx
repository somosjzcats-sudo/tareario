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

const MEETING_EXTRA_STEPS: MeetingStep[] = [
  { id: 'menu', name: 'Menú', emoji: '🍽️', minutes: 8, render: (m) => <MenuMeetingStep from={m.planStart} to={m.planEnd} /> },
  { id: 'premios', name: 'Premios', emoji: '🎁', minutes: 3, render: () => <PremiosMeetingStep /> },
]

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="text-sm text-[color:var(--color-text-dim)]">Cargando…</span>
    </div>
  )
}

export default function App() {
  const { me } = useProfile()
  const { error } = useData()
  const { requiresLogin, loading: authLoading, session, authPerson, signOut, household, householdError } = useAuth()
  const [tab, setTab] = useState<Tab>('hoy')
  const [cocinaSub, setCocinaSub] = useState<CocinaSub>('menu')

  if (requiresLogin) {
    if (authLoading) return <Spinner />
    if (!session) return <Login />
    if (!authPerson) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center safe-top safe-bottom">
          <div className="text-4xl">⚠️</div>
          <h1 className="text-lg font-semibold">{householdError ? 'Falta un paso en Supabase' : !household ? 'Tu cuenta aún no tiene hogar' : 'Cuenta sin configurar'}</h1>
          <p className="text-sm text-[color:var(--color-text-dim)] max-w-sm">
            {householdError
              ? householdError
              : !household
                ? 'Has iniciado sesión, pero tu cuenta no es miembro de ningún hogar. Pide a quien administra tu hogar que te añada.'
                : 'Tu cuenta ha iniciado sesión pero no tiene asignado a quién pertenece (qué miembro del hogar es). Pide a quien configuró Supabase que lo revise.'}
          </p>
          <p className="text-xs text-[color:var(--color-text-dim)] max-w-sm">
            Si ya lo has arreglado en Supabase, cierra sesión y vuelve a entrar.
          </p>
          <button
            onClick={() => void signOut()}
            className="mt-1 text-sm font-medium px-4 py-2 rounded-lg"
            style={{ background: 'var(--color-surface-2)', color: 'var(--color-text)' }}
          >
            Cerrar sesión
          </button>
        </div>
      )
    }
  } else if (!me) {
    return <ProfilePicker />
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

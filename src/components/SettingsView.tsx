import { useMemo, useState } from 'react'
import { ROOMS } from '../data/tasks'
import { useData } from '../context/DataContext'
import { useProfile } from '../context/ProfileContext'
import { personInfo } from '../lib/members'
import { useAuth } from '../context/AuthContext'
import TaskEditor from './TaskEditor'
import MembersSettings from './MembersSettings'
import HouseholdSettings from './HouseholdSettings'
import AccountData from './AccountData'
import CatalogPicker from './CatalogPicker'
import type { TaskDef } from '../lib/types'

const FREQ_META: Record<TaskDef['frequency'], { label: string; icon: string; color: string }> = {
  daily: { label: 'Diaria', icon: '🔁', color: 'var(--color-freq-daily)' },
  weekly: { label: 'Semanal', icon: '📅', color: 'var(--color-freq-weekly)' },
  monthly: { label: 'Mensual', icon: '🗓️', color: 'var(--color-freq-monthly)' },
}
const FREQ_FILTERS = ['all', 'daily', 'weekly', 'monthly'] as const
type FreqFilter = (typeof FREQ_FILTERS)[number]
const ACTIVE_FILTERS = ['all', 'active', 'paused'] as const
type ActiveFilter = (typeof ACTIVE_FILTERS)[number]

const DOW_LABEL = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

function fixedDayLabel(t: TaskDef): string | null {
  if (t.fixedDay === undefined || t.fixedDay === null) return null
  if (t.fixedDay === 'weekend') return '📌 finde'
  return `📌 ${DOW_LABEL[t.fixedDay]}`
}

function FreqBadge({ frequency }: { frequency: TaskDef['frequency'] }) {
  const meta = FREQ_META[frequency]
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
      style={{ background: meta.color, color: 'var(--color-on-accent)' }}
    >
      <span aria-hidden>{meta.icon}</span>
      {meta.label}
    </span>
  )
}

function newVacationId(): string {
  return `vac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

export default function SettingsView() {
  const { tasks, upsertTask, deleteTask, regenerateFuture, demoMode, vacations, addVacation, removeVacation } = useData()
  const { me, setMe, canSwitch, switchable, accountPerson } = useProfile()
  const { requiresLogin, session, signOut, household, member, isPlatformAdmin } = useAuth()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [fromCatalog, setFromCatalog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [savedMsg, setSavedMsg] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [filterRoom, setFilterRoom] = useState<string>('all')
  const [filterFreq, setFilterFreq] = useState<FreqFilter>('all')
  const [filterActiveState, setFilterActiveState] = useState<ActiveFilter>('all')
  const [filterText, setFilterText] = useState('')
  const [vacStart, setVacStart] = useState('')
  const [vacEnd, setVacEnd] = useState('')
  const [vacLabel, setVacLabel] = useState('')
  const [vacError, setVacError] = useState<string | null>(null)
  const [vacBusy, setVacBusy] = useState(false)

  const knownRooms = useMemo(() => [...new Set(tasks.map((t) => t.room))], [tasks])

  const filtersActive =
    filterRoom !== 'all' || filterFreq !== 'all' || filterActiveState !== 'all' || filterText.trim() !== ''

  function clearFilters() {
    setFilterRoom('all')
    setFilterFreq('all')
    setFilterActiveState('all')
    setFilterText('')
  }

  const filteredTasks = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    return tasks.filter((t) => {
      if (filterRoom !== 'all' && t.room !== filterRoom) return false
      if (filterFreq !== 'all' && t.frequency !== filterFreq) return false
      if (filterActiveState === 'active' && !t.active) return false
      if (filterActiveState === 'paused' && t.active) return false
      if (q && !t.title.toLowerCase().includes(q) && !(t.detail ?? '').toLowerCase().includes(q)) return false
      return true
    })
  }, [tasks, filterRoom, filterFreq, filterActiveState, filterText])

  const byRoom = useMemo(() => {
    const map = new Map<string, TaskDef[]>()
    for (const t of filteredTasks) {
      if (!map.has(t.room)) map.set(t.room, [])
      map.get(t.room)!.push(t)
    }
    return map
  }, [filteredTasks])

  async function handleSave(task: TaskDef) {
    setBusy(true)
    setSaveError(null)
    try {
      await upsertTask(task)
      setEditingId(null)
      setCreating(false)
      setSavedMsg(true)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Error desconocido al guardar la tarea.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id: string) {
    setBusy(true)
    setSaveError(null)
    try {
      await deleteTask(id)
      setEditingId(null)
      setSavedMsg(true)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Error desconocido al borrar la tarea.')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleActive(t: TaskDef) {
    setBusy(true)
    setSaveError(null)
    try {
      await upsertTask({ ...t, active: !t.active })
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Error desconocido al guardar la tarea.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRegenerate() {
    setBusy(true)
    setSaveError(null)
    try {
      await regenerateFuture()
      setSavedMsg(true)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Error desconocido al regenerar el reparto.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddVacation() {
    setVacError(null)
    if (!vacStart || !vacEnd) {
      setVacError('Indica fecha de inicio y de fin.')
      return
    }
    if (vacEnd < vacStart) {
      setVacError('La fecha de fin no puede ser anterior a la de inicio.')
      return
    }
    setVacBusy(true)
    try {
      await addVacation({ id: newVacationId(), start: vacStart, end: vacEnd, label: vacLabel.trim() || undefined })
      setVacStart('')
      setVacEnd('')
      setVacLabel('')
    } catch (e) {
      setVacError(e instanceof Error ? e.message : 'Error desconocido al guardar las vacaciones.')
    } finally {
      setVacBusy(false)
    }
  }

  async function handleRemoveVacation(id: string) {
    setVacBusy(true)
    setVacError(null)
    try {
      await removeVacation(id)
    } catch (e) {
      setVacError(e instanceof Error ? e.message : 'Error desconocido al borrar las vacaciones.')
    } finally {
      setVacBusy(false)
    }
  }

  const totalMinutesDaily = tasks.filter((t) => t.active && t.frequency === 'daily').reduce((s, t) => s + t.minutes, 0)

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-5xl mx-auto">
      <header className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Ajustes ⚙️</h1>
          <p className="text-xs text-[color:var(--color-text-dim)]">Catálogo de tareas, minutos y reparto</p>
        </div>
        <button
          onClick={() => {
            setCreating(true)
            setEditingId(null)
            setSaveError(null)
          }}
          className="text-sm font-semibold px-3 py-2 rounded-lg shrink-0"
          style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
        >
          + Nueva tarea
        </button>
      </header>

      {demoMode && (
        <div className="rounded-xl border px-3 py-2.5 mb-4 text-xs" style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-warn)', color: 'var(--color-warn)' }}>
          Modo demo: los datos se guardan solo en este dispositivo (localStorage) porque Supabase no está configurado todavía. Mira el README para conectar Supabase y compartir el calendario entre vuestros móviles y el PC.
        </div>
      )}

      <section className="mb-5 md:max-w-xl">
        <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide mb-2">Cuenta</h2>
        {requiresLogin && (
          <div
            className="rounded-lg border px-3 py-2.5 mb-2 flex items-center justify-between gap-3"
            style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{accountPerson ? `${personInfo(accountPerson).emoji} ${personInfo(accountPerson).name}` : '—'}</p>
              <p className="text-[11px] text-[color:var(--color-text-dim)] truncate">{session?.user?.email}</p>
              {household && (
                <p className="text-[11px] text-[color:var(--color-text-dim)] truncate">
                  {household.emoji} {household.name}
                  {member?.role === 'admin' ? ' · admin del hogar' : ''}
                  {isPlatformAdmin ? ' · superadmin' : ''}
                </p>
              )}
            </div>
            <button
              onClick={() => void signOut()}
              className="text-xs font-medium px-3 py-1.5 rounded-lg shrink-0"
              style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}
            >
              Cerrar sesión
            </button>
          </div>
        )}
        {canSwitch && (
          <>
            <p className="text-[11px] text-[color:var(--color-text-dim)] mb-1.5">
              {requiresLogin ? '¿Quién usa la app ahora en este dispositivo? Los peques sin cuenta pueden usar tu móvil.' : '¿Quién eres en este dispositivo?'}
            </p>
            <div className="flex gap-2 flex-wrap">
              {switchable.map((id) => (
                <button
                  key={id}
                  onClick={() => setMe(id)}
                  aria-pressed={me === id}
                  className="rounded-full border px-3 py-1.5 text-sm font-medium"
                  style={{
                    borderColor: personInfo(id).color,
                    background: me === id ? personInfo(id).color : 'transparent',
                    color: me === id ? 'var(--color-on-accent)' : personInfo(id).color,
                  }}
                >
                  {personInfo(id).emoji} {personInfo(id).name}
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      <HouseholdSettings />
      <MembersSettings />
      <AccountData />

      <section className="mb-4">
        <p className="text-xs text-[color:var(--color-text-dim)]">
          Carga diaria activa: <strong className="text-[color:var(--color-text)]">{totalMinutesDaily} min/día</strong> combinados en tareas diarias (objetivo ≈ 60 min/día entre todos, el resto lo reparten las tareas semanales/mensuales).
        </p>
      </section>

      <section className="mb-5 md:max-w-2xl">
        <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide mb-2">🌴 Vacaciones / pausa</h2>
        <p className="text-[11px] text-[color:var(--color-text-dim)] mb-2">
          Esos días no hay tareas de casa para nadie y nada cuenta como perdido. Las semanales se mueven a otro día
          libre de la misma semana, si lo hay, y las mensuales al primer día libre después. La racha se queda en
          pausa: ni sube ni se rompe.
        </p>

        {vacations.length > 0 && (
          <div className="flex flex-col gap-1.5 mb-2">
            {vacations.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
              >
                <span className="text-xs">
                  {v.start} → {v.end}
                  {v.label && <span className="text-[color:var(--color-text-dim)]"> · {v.label}</span>}
                </span>
                <button
                  onClick={() => handleRemoveVacation(v.id)}
                  disabled={vacBusy}
                  className="text-[11px] px-2 py-1 rounded-md shrink-0"
                  style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-[color:var(--color-text-dim)] flex flex-col gap-1">
            Inicio
            <input
              type="date"
              value={vacStart}
              onChange={(e) => setVacStart(e.target.value)}
              className="rounded-lg px-2 py-1.5 text-sm text-[color:var(--color-text)]"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            />
          </label>
          <label className="text-[11px] text-[color:var(--color-text-dim)] flex flex-col gap-1">
            Fin
            <input
              type="date"
              value={vacEnd}
              onChange={(e) => setVacEnd(e.target.value)}
              className="rounded-lg px-2 py-1.5 text-sm text-[color:var(--color-text)]"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            />
          </label>
          <label className="text-[11px] text-[color:var(--color-text-dim)] flex flex-col gap-1 flex-1 min-w-[120px]">
            Etiqueta (opcional)
            <input
              type="text"
              value={vacLabel}
              onChange={(e) => setVacLabel(e.target.value)}
              placeholder="p.ej. Viaje a la playa"
              className="rounded-lg px-2 py-1.5 text-sm text-[color:var(--color-text)]"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            />
          </label>
          <button
            onClick={handleAddVacation}
            disabled={vacBusy}
            className="text-xs font-semibold px-3 py-2 rounded-lg shrink-0"
            style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
          >
            + Añadir
          </button>
        </div>
        {vacError && <p className="text-xs mt-1.5" style={{ color: 'var(--color-danger)' }}>{vacError}</p>}
      </section>

      <div className="mb-4">
        <button onClick={() => setFromCatalog((v) => !v)} aria-expanded={fromCatalog} className="text-sm font-semibold px-3 py-2 rounded-lg" style={{ background: 'var(--color-surface-2)' }}>
          📚 {fromCatalog ? 'Cerrar el catálogo' : 'Añadir tareas del catálogo'}
        </button>
        {fromCatalog && (
          <div className="mt-3">
            <CatalogPicker onDone={() => setFromCatalog(false)} />
          </div>
        )}
      </div>

      {creating && (
        <div className="mb-5">
          <TaskEditor knownRooms={knownRooms} onCancel={() => setCreating(false)} onSave={handleSave} externalError={saveError} />
        </div>
      )}

      <section className="mb-4 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="🔍 Buscar tarea…"
            className="flex-1 min-w-[140px] rounded-lg px-3 py-1.5 text-sm text-[color:var(--color-text)]"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          />
          <select
            value={filterRoom}
            onChange={(e) => setFilterRoom(e.target.value)}
            className="rounded-lg px-2 py-1.5 text-sm text-[color:var(--color-text)]"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <option value="all">Todas las salas</option>
            {knownRooms.map((r) => (
              <option key={r} value={r}>
                {ROOMS[r]?.emoji ?? '🏷️'} {r}
              </option>
            ))}
          </select>
          {filtersActive && (
            <button onClick={clearFilters} className="text-xs underline text-[color:var(--color-text-dim)] shrink-0">
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">
            {FREQ_FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilterFreq(f)}
                className="text-[11px] px-2.5 py-1.5 rounded-full font-medium inline-flex items-center gap-1"
                style={{
                  background: filterFreq === f ? (f === 'all' ? 'var(--color-accent)' : FREQ_META[f].color) : 'var(--color-surface-2)',
                  color: filterFreq === f ? 'var(--color-on-accent)' : 'var(--color-text-dim)',
                }}
              >
                {f === 'all' ? 'Todas' : <>{FREQ_META[f].icon} {FREQ_META[f].label}</>}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {ACTIVE_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => setFilterActiveState(s)}
                className="text-[11px] px-2.5 py-1.5 rounded-full font-medium"
                style={{
                  background: filterActiveState === s ? 'var(--color-accent)' : 'var(--color-surface-2)',
                  color: filterActiveState === s ? 'var(--color-on-accent)' : 'var(--color-text-dim)',
                }}
              >
                {s === 'all' ? 'Todas' : s === 'active' ? 'Activas' : 'Pausadas'}
              </button>
            ))}
          </div>
          {filtersActive && (
            <span className="text-[11px] text-[color:var(--color-text-dim)]">
              {filteredTasks.length} de {tasks.length} tareas
            </span>
          )}
        </div>
      </section>

      {filteredTasks.length === 0 && (
        <p className="text-sm text-[color:var(--color-text-dim)] text-center py-10">
          No hay tareas que coincidan con los filtros.
        </p>
      )}

      {[...byRoom.entries()].map(([room, roomTasks]) => (
        <section key={room} className="mb-5">
          <h3 className="text-sm font-semibold mb-2">{ROOMS[room]?.emoji ?? '🏷️'} {room}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {roomTasks.map((t) =>
              editingId === t.id ? (
                <div key={t.id} className="md:col-span-2">
                  <TaskEditor
                    task={t}
                    knownRooms={knownRooms}
                    onCancel={() => setEditingId(null)}
                    onSave={handleSave}
                    onDelete={() => handleDelete(t.id)}
                    externalError={saveError}
                  />
                </div>
              ) : (
                <div
                  key={t.id}
                  className="rounded-lg border px-3 py-2 flex flex-col gap-1"
                  style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm ${!t.active ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>{t.title}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleToggleActive(t)}
                        disabled={busy}
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{ background: t.active ? 'var(--color-accent)' : 'var(--color-surface-2)', color: t.active ? 'var(--color-on-accent)' : 'var(--color-text-dim)' }}
                      >
                        {t.active ? 'Activa' : 'Pausada'}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(t.id)
                          setCreating(false)
                          setSaveError(null)
                        }}
                        aria-label="Editar tarea"
                        className="w-7 h-7 rounded-md flex items-center justify-center text-xs"
                        style={{ background: 'var(--color-surface-2)' }}
                      >
                        ✏️
                      </button>
                    </div>
                  </div>
                  {t.detail && <p className="text-[11px] text-[color:var(--color-text-dim)]">{t.detail}</p>}
                  <div className="flex items-center gap-2 text-[11px] text-[color:var(--color-text-dim)] flex-wrap">
                    <FreqBadge frequency={t.frequency} />
                    {t.frequency === 'monthly' && (t.intervalMonths ?? 1) > 1 && <span>cada {t.intervalMonths} meses</span>}
                    {t.timesPerPeriod > 1 && <span>×{t.timesPerPeriod}/periodo</span>}
                    <span>{t.minutes} min</span>
                    {fixedDayLabel(t) && <span>{fixedDayLabel(t)}</span>}
                    {t.fixedPerson && (
                      <span style={{ color: personInfo(t.fixedPerson).color }}>
                        {personInfo(t.fixedPerson).emoji} siempre {personInfo(t.fixedPerson).name}
                      </span>
                    )}
                  </div>
                </div>
              ),
            )}
          </div>
        </section>
      ))}

      <div
        className="sticky bottom-16 md:static mt-4 pt-2 pb-1 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-end"
        style={{ background: 'linear-gradient(to top, var(--color-bg) 70%, transparent)' }}
      >
        <p className="text-[11px] text-center md:text-right text-[color:var(--color-text-dim)] md:mr-2">
          El reparto futuro se reajusta solo al añadir, editar o borrar tareas.
        </p>
        <button
          onClick={handleRegenerate}
          disabled={busy}
          className="w-full md:w-auto rounded-xl px-4 py-2.5 text-sm font-medium border"
          style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
        >
          🔄 Forzar regeneración ahora
        </button>
        {savedMsg && <p className="text-[11px] text-center md:self-center text-[color:var(--color-accent)]">Guardado ✓</p>}
      </div>
    </div>
  )
}

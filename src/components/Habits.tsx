import { useState } from 'react'
import { useHome } from '../context/HomeContext'
import { useProfile } from '../context/ProfileContext'
import { allLabel, personInfo } from '../lib/members'
import { PersonOptions } from './People'
import { todayStr } from '../context/DataContext'
import { countIn, habitPeople, logId, progressLabel, targetLabel } from '../lib/habits'
import { newId } from '../lib/ids'
import type { Habit, HabitTarget, PersonId, Who } from '../lib/types'
import { format, parseISO, startOfMonth, subDays } from 'date-fns'
import { es } from 'date-fns/locale'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

/** Fila de hábitos de hoy para una persona: un botón redondo por hábito. */
export function HabitsBar({ person, onManage }: { person: PersonId; onManage?: () => void }) {
  const { habits, habitLogs, toggleHabit, addHabitCount } = useHome()
  const today = todayStr()
  // Se pueden marcar días anteriores (hasta una semana atrás) por si se olvidó.
  const [day, setDay] = useState(today)
  const lastDays = Array.from({ length: 7 }, (_, i) => format(subDays(parseISO(today), i), 'yyyy-MM-dd'))
  const dayName = (d: string, i: number) => (i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : format(parseISO(d), 'EEE d', { locale: es }))
  const mine = habits.filter((h) => !h.archived && habitPeople(h).includes(person))
  if (mine.length === 0) {
    return (
      <button onClick={onManage} className="w-full text-left text-xs rounded-xl border border-dashed px-3 py-3 text-[color:var(--color-text-dim)]" style={{ borderColor: 'var(--color-border)' }}>
        🌱 Todavía no tienes hábitos. Pulsa aquí para añadir uno, como salir a andar antes del trabajo.
      </button>
    )
  }
  return (
    <div className="space-y-2">
    <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Día que marcas">
      {lastDays.map((d, i) => {
        const done = mine.filter((h) => habitLogs.some((l) => l.id === logId(h.id, person, d))).length
        return (
          <button key={d} onClick={() => setDay(d)} aria-pressed={day === d} className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize" style={{ background: day === d ? personInfo(person).color : 'var(--color-surface)', color: day === d ? 'var(--color-on-accent)' : 'var(--color-text-dim)', border: '1px solid var(--color-border)' }}>
            {dayName(d, i)}{done > 0 ? ` · ${done}✓` : ''}
          </button>
        )
      })}
    </div>
    {day !== today && <p className="text-[11px] text-[color:var(--color-text-dim)]">✏️ Estás marcando el {format(parseISO(day), "EEEE d", { locale: es })}. <button onClick={() => setDay(today)} className="underline">Volver a hoy</button></p>}
    <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
      {mine.map((h) => {
        const monthly = h.target.kind === 'monthly'
        const doneToday = habitLogs.some((l) => l.id === logId(h.id, person, day))
        const monthCount = monthly ? countIn(habitLogs, h.id, person, format(startOfMonth(parseISO(day)), 'yyyy-MM-dd'), day) : 0
        const goal = h.target.kind === 'monthly' ? h.target.amount : 0
        const filled = monthly ? monthCount >= goal : doneToday
        return (
          <div key={h.id} className="rounded-2xl border p-2.5 flex flex-col items-center gap-1.5 text-center" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <button
              onClick={() => void (monthly ? addHabitCount(h, person, day, 1) : toggleHabit(h, person, day))}
              aria-pressed={monthly ? undefined : doneToday}
              aria-label={monthly ? `Sumar uno a ${h.name}` : `${doneToday ? 'Desmarcar' : 'Marcar'} ${h.name}`}
              className="w-12 h-12 rounded-full flex items-center justify-center text-xl transition"
              style={{
                border: `2.5px ${monthly ? 'dashed' : 'solid'} ${personInfo(person).color}`,
                background: filled ? personInfo(person).color : 'transparent',
              }}
            >
              {monthly ? <span className="text-sm font-bold">{monthCount}/{goal}</span> : doneToday ? '✓' : h.emoji}
            </button>
            <span className="text-xs font-medium leading-tight">{h.emoji} {h.name}</span>
            <span className="text-[10px] text-[color:var(--color-text-dim)]">{progressLabel(h, habitLogs, person, today)}</span>
            {monthly && monthCount > 0 && (
              <button onClick={() => void addHabitCount(h, person, day, -1)} className="text-[10px] underline text-[color:var(--color-text-dim)]">
                quitar uno
              </button>
            )}
          </div>
        )
      })}
    </div>
    </div>
  )
}

const EMOJIS = ['🚶‍♀️', '📚', '💧', '🧘', '🏃', '🥗', '😴', '🦷', '🎨', '🎸', '🌱', '✍️']

export default function HabitosView() {
  const { habits, habitLogs, saveHabit, deleteHabit } = useHome()
  const { me } = useProfile()
  const [editing, setEditing] = useState<Habit | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const today = todayStr()
  const list = habits.filter((h) => showArchived || !h.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-4xl mx-auto">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[color:var(--color-text-dim)]">Lo que queréis cuidar</p>
          <h1 className="text-xl font-semibold">Hábitos 🌱</h1>
        </div>
        <button onClick={() => setEditing('new')} className="text-sm font-semibold px-4 py-2 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          ➕ Nuevo hábito
        </button>
      </header>

      {me && (
        <section className="mb-6 space-y-2">
          <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">Hoy</h2>
          <HabitsBar person={me} onManage={() => setEditing('new')} />
        </section>
      )}

      {editing && (
        <HabitForm
          habit={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={async (h) => {
            await saveHabit(h)
            setEditing(null)
          }}
          onDelete={editing !== 'new' ? async () => { await deleteHabit(editing.id); setEditing(null) } : undefined}
        />
      )}

      {habits.length === 0 && !editing && (
        <button
          onClick={() =>
            void saveHabit({ id: newId('h'), name: 'Salir a andar antes del trabajo', emoji: '🚶‍♀️', who: 'both', target: { kind: 'daily' }, archived: false, createdAt: new Date().toISOString() })
          }
          className="mb-4 text-sm rounded-xl border px-3 py-3 w-full text-left"
          style={{ borderColor: 'var(--color-accent)', color: 'var(--color-accent)' }}
        >
          ✨ Añadir «🚶‍♀️ Salir a andar antes del trabajo» para {allLabel()}, cada día
        </button>
      )}

      <section className="space-y-2">
        {list.map((h) => (
          <div key={h.id} className="rounded-xl border p-3 flex items-center gap-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)', opacity: h.archived ? 0.6 : 1 }}>
            <span className="text-2xl">{h.emoji}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{h.name}</p>
              <p className="text-[11px] text-[color:var(--color-text-dim)]">
                {targetLabel(h)} · {h.who === 'both' ? `${allLabel()} (cada uno su check)` : personInfo(h.who).name}
                {h.archived ? ' · archivado' : ''}
              </p>
              <p className="text-[11px] mt-0.5 flex gap-3 flex-wrap">
                {habitPeople(h).map((p) => (
                  <span key={p} style={{ color: personInfo(p).color }}>
                    {personInfo(p).name}: {progressLabel(h, habitLogs, p, today)}
                  </span>
                ))}
              </p>
            </div>
            <button onClick={() => setEditing(h)} className="text-xs px-2 py-1 rounded-md" style={{ background: 'var(--color-surface-2)' }}>
              ✏️ Editar
            </button>
          </div>
        ))}
      </section>
      {habits.some((h) => h.archived) && (
        <button onClick={() => setShowArchived((s) => !s)} className="mt-3 text-xs underline text-[color:var(--color-text-dim)]">
          {showArchived ? 'Ocultar archivados' : 'Ver archivados'}
        </button>
      )}
    </div>
  )
}

function HabitForm({ habit, onCancel, onSave, onDelete }: { habit: Habit | null; onCancel: () => void; onSave: (h: Habit) => Promise<void>; onDelete?: () => Promise<void> }) {
  const [name, setName] = useState(habit?.name ?? '')
  const [emoji, setEmoji] = useState(habit?.emoji ?? '🌱')
  const [who, setWho] = useState<Who>(habit?.who ?? 'both')
  const [kind, setKind] = useState<HabitTarget['kind']>(habit?.target.kind ?? 'daily')
  const [times, setTimes] = useState(habit?.target.kind === 'weekly' ? habit.target.times : 3)
  const [amount, setAmount] = useState(habit?.target.kind === 'monthly' ? habit.target.amount : 2)
  const [unit, setUnit] = useState(habit?.target.kind === 'monthly' ? habit.target.unit : 'libros')
  const [archived, setArchived] = useState(habit?.archived ?? false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function save() {
    if (!name.trim()) return setErr('Ponle un nombre.')
    const target: HabitTarget =
      kind === 'daily' ? { kind } : kind === 'weekly' ? { kind, times: Math.max(1, times) } : { kind, amount: Math.max(1, amount), unit: unit.trim() || 'veces' }
    try {
      await onSave({ id: habit?.id ?? newId('h'), name: name.trim(), emoji, who, target, archived, createdAt: habit?.createdAt ?? new Date().toISOString() })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar')
    }
  }

  return (
    <div className="rounded-xl border p-3 mb-4 space-y-3" style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-accent)' }}>
      <p className="text-xs font-semibold" style={{ color: 'var(--color-accent)' }}>{habit ? 'Editar hábito' : 'Nuevo hábito'}</p>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="p.ej. Salir a andar antes del trabajo" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <div role="group" aria-label="Emoji" className="flex flex-wrap gap-1.5">
        {EMOJIS.map((e) => (
          <button key={e} type="button" onClick={() => setEmoji(e)} aria-pressed={emoji === e} className="w-9 h-9 rounded-lg text-lg" style={{ background: emoji === e ? 'var(--color-surface)' : 'transparent', border: `1px solid ${emoji === e ? 'var(--color-accent)' : 'var(--color-border)'}` }}>
            {e}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Para quién
          <select value={who} onChange={(e) => setWho(e.target.value as Who)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
            <PersonOptions both bothLabel={`${allLabel(true)} (cada uno marca el suyo)`} include={who} />
          </select>
        </label>
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Objetivo
          <select value={kind} onChange={(e) => setKind(e.target.value as HabitTarget['kind'])} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
            <option value="daily">Cada día</option>
            <option value="weekly">Unas veces por semana</option>
            <option value="monthly">Una cantidad al mes</option>
          </select>
        </label>
        {kind === 'weekly' && (
          <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
            Veces por semana
            <input type="number" min={1} max={7} value={times} onChange={(e) => setTimes(Number(e.target.value) || 1)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
          </label>
        )}
        {kind === 'monthly' && (
          <>
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              Cantidad al mes
              <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value) || 1)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
            </label>
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              De qué
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="libros" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
            </label>
          </>
        )}
      </div>
      {habit && (
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Archivado (deja de salir en Hoy, se guarda el historial)
        </label>
      )}
      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
      <div className="flex gap-2 justify-end flex-wrap">
        {onDelete &&
          (confirmDelete ? (
            <span className="flex items-center gap-2 text-xs mr-auto">
              ¿Borrar «{habit?.name}»?
              <button onClick={() => setConfirmDelete(false)} className="px-2 py-1 rounded-md" style={{ background: 'var(--color-surface)' }}>No</button>
              <button onClick={() => void onDelete()} className="px-2 py-1 rounded-md font-semibold" style={{ background: 'var(--color-danger)', color: 'var(--color-on-accent)' }}>Sí, borrar</button>
            </span>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="text-xs underline text-[color:var(--color-text-dim)] mr-auto">🗑️ Borrar</button>
          ))}
        <button onClick={onCancel} className="text-sm px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface)' }}>Cancelar</button>
        <button onClick={() => void save()} className="text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>Guardar</button>
      </div>
    </div>
  )
}

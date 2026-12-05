import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { useHome } from '../context/HomeContext'
import { PEOPLE_INFO, useProfile } from '../context/ProfileContext'
import { newId } from '../lib/ids'
import type { Activity, Who } from '../lib/types'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

export function whoLabel(who: Who) {
  return who === 'both' ? 'los dos' : PEOPLE_INFO[who].name
}
export function whoColor(who: Who) {
  return who === 'both' ? 'var(--color-accent)' : PEOPLE_INFO[who].color
}

/** Actividad con check y notas (si no se pudo hacer o hubo un problema). */
export function ActivityItem({ activity, showDate }: { activity: Activity; showDate?: boolean }) {
  const { saveActivity, deleteActivity } = useHome()
  const { me } = useProfile()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const a = activity

  return (
    <div className="rounded-xl border" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <button
          onClick={() => void saveActivity({ ...a, done: !a.done })}
          aria-pressed={a.done}
          aria-label={a.done ? `Desmarcar ${a.title}` : `Marcar ${a.title} como hecha`}
          className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-sm"
          style={{ border: `2px solid ${whoColor(a.who)}`, background: a.done ? whoColor(a.who) : 'transparent', color: 'var(--color-on-accent)' }}
        >
          {a.done ? '✓' : ''}
        </button>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex-1 min-w-0 text-left">
          <span className={`block text-sm font-medium ${a.done ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>{a.title}</span>
          <span className="block text-[11px] text-[color:var(--color-text-dim)]">
            {showDate && <>{format(parseISO(a.date), "EEE d", { locale: es })} · </>}
            {a.time ? `${a.time} · ` : ''}
            <span style={{ color: whoColor(a.who) }}>{whoLabel(a.who)}</span>
            {a.notes.length > 0 && ` · 💬 ${a.notes.length}`}
          </span>
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3 space-y-2 border-t pt-2" style={{ borderColor: 'var(--color-border)' }}>
          {a.notes.map((n) => (
            <p key={n.id} className="text-xs rounded-lg px-2.5 py-1.5" style={{ background: 'var(--color-surface-2)' }}>
              <span style={{ color: PEOPLE_INFO[n.author].color }}>{PEOPLE_INFO[n.author].name}:</span> {n.text}
            </p>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!note.trim()) return
              void saveActivity({ ...a, notes: [...a.notes, { id: newId('n'), date: new Date().toISOString(), author: me ?? 'zaira', text: note.trim() }] })
              setNote('')
            }}
            className="flex gap-2"
          >
            <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota" placeholder="¿Algún problema? Déjalo anotado" className="flex-1 rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
            <button type="submit" className="text-xs font-semibold px-3 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>Añadir</button>
          </form>
          <div className="text-right">
            {confirmDelete ? (
              <span className="text-xs inline-flex gap-2 items-center">
                ¿Borrar «{a.title}»?
                <button onClick={() => setConfirmDelete(false)} className="px-2 py-1 rounded-md" style={{ background: 'var(--color-surface-2)' }}>No</button>
                <button onClick={() => void deleteActivity(a.id)} className="px-2 py-1 rounded-md font-semibold" style={{ background: 'var(--color-danger)', color: 'var(--color-on-accent)' }}>Sí, borrar</button>
              </span>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="text-[11px] underline text-[color:var(--color-text-dim)]">🗑️ Borrar actividad</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Formulario para apuntar una actividad en un día. */
export function ActivityForm({ defaultDate, minDate, maxDate, onDone }: { defaultDate: string; minDate?: string; maxDate?: string; onDone?: () => void }) {
  const { saveActivity } = useHome()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState('')
  const [who, setWho] = useState<Who>('both')
  const [err, setErr] = useState<string | null>(null)

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!title.trim()) return setErr('Ponle un nombre.')
        try {
          await saveActivity({ id: newId('a'), title: title.trim(), date, time: time || null, who, done: false, notes: [], createdAt: new Date().toISOString() })
          setTitle('')
          setTime('')
          setErr(null)
          onDone?.()
        } catch (ex) {
          setErr(ex instanceof Error ? ex.message : 'No se pudo guardar')
        }
      }}
      className="rounded-xl border p-3 grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-end"
      style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-border)' }}
    >
      <label className="col-span-2 md:col-span-1 text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Actividad
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="p.ej. 🦷 Dentista de Jef" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Día
        <input type="date" value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Hora (opcional)
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Quién
        <select value={who} onChange={(e) => setWho(e.target.value as Who)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
          <option value="both">Los dos</option>
          <option value="zaira">Zaira</option>
          <option value="jef">Jef</option>
        </select>
      </label>
      <button type="submit" className="text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
        ➕ Añadir
      </button>
      {err && <p className="col-span-2 md:col-span-5 text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
    </form>
  )
}

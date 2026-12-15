import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { DEFAULT_ONEOFF_STARS } from '../lib/stars'
import { useHome } from '../context/HomeContext'
import { useProfile } from '../context/ProfileContext'
import { allLabel, everyone, personInfo } from '../lib/members'
import { PersonOptions } from './People'
import { todayStr } from '../context/DataContext'
import { isFor, type Activity, type OneOff, type OneOffStatus, type PersonId, type Who } from '../lib/types'
import { whoColor, whoLabel } from './Activities'

export const STATUS_INFO: Record<OneOffStatus, { label: string; emoji: string; color: string }> = {
  doing: { label: 'En marcha', emoji: '🚀', color: 'var(--color-warn)' },
  pending: { label: 'Pendiente', emoji: '⏳', color: 'var(--color-text-dim)' },
  blocked: { label: 'Bloqueada', emoji: '🧱', color: 'var(--color-danger)' },
  done: { label: 'Hecha', emoji: '✅', color: 'var(--color-accent)' },
}
const STATUS_ORDER: OneOffStatus[] = ['doing', 'pending', 'blocked', 'done']

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

function WhoSelect({ value, onChange, label }: { value: Who; onChange: (w: Who) => void; label?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Who)} aria-label={label} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
      <PersonOptions include={value} />
      <option value="both">{allLabel(true)} 💞</option>
    </select>
  )
}

function activityShort(a: Activity) {
  const d = format(parseISO(a.date), 'd MMM', { locale: es })
  return `${a.title} (${d}${a.endDate && a.endDate !== a.date ? ` – ${format(parseISO(a.endDate), 'd MMM', { locale: es })}` : ''})`
}

/** Elegir el evento de la agenda al que va ligada una puntual. */
function ActivitySelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { activities } = useHome()
  const today = todayStr()
  const options = activities
    .filter((a) => a.id === value || (a.endDate ?? a.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Evento relacionado" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
      <option value="">Sin evento</option>
      {options.map((a) => <option key={a.id} value={a.id}>📅 {activityShort(a)}</option>)}
    </select>
  )
}

export function dueLabel(item: OneOff, today = todayStr()): { text: string; tone: 'late' | 'today' | 'normal' } | null {
  if (!item.dueDate) return null
  if (item.status === 'done') return { text: `para el ${shortDate(item.dueDate)}`, tone: 'normal' }
  if (item.dueDate < today) return { text: `vencida (${shortDate(item.dueDate)})`, tone: 'late' }
  if (item.dueDate === today) return { text: 'vence hoy', tone: 'today' }
  return { text: `para el ${shortDate(item.dueDate)}`, tone: 'normal' }
}

function shortDate(d: string) {
  return format(parseISO(d), 'd MMM', { locale: es })
}

/** Las hechas se ven 7 días (para la retro) y luego pasan a "archivadas". */
function isRecentlyDone(item: OneOff) {
  if (item.status !== 'done' || !item.doneAt) return false
  return Date.now() - new Date(item.doneAt).getTime() < 7 * 86400000
}

export default function PendientesView() {
  const { oneOffs, oneOffsLoading, oneOffsError, createOneOff } = useHome()
  const { me } = useProfile()
  const [who, setWho] = useState<'all' | PersonId>('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)

  const visible = useMemo(() => oneOffs.filter((o) => who === 'all' || isFor(o, who)), [oneOffs, who])
  const groups = STATUS_ORDER.map((status) => ({
    status,
    items: visible
      .filter((o) => o.status === status && (status !== 'done' || showArchived || isRecentlyDone(o)))
      .sort((a, b) => (a.dueDate ?? '9999') .localeCompare(b.dueDate ?? '9999') || a.createdAt.localeCompare(b.createdAt)),
  })).filter((g) => g.items.length > 0)
  const archivedCount = visible.filter((o) => o.status === 'done' && !isRecentlyDone(o)).length
  const current = oneOffs.find((o) => o.id === selected) ?? null

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-5xl mx-auto">
      <header className="mb-4 flex items-end justify-between gap-3 flex-wrap">
        <div>
          <p className="text-xs text-[color:var(--color-text-dim)]">Tareas puntuales</p>
          <h1 className="text-xl font-semibold">Pendientes 📌</h1>
        </div>
        <button
          onClick={() => setCreating((c) => !c)}
          className="text-sm font-semibold px-4 py-2 rounded-lg"
          style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
        >
          {creating ? 'Cerrar' : '➕ Nueva puntual'}
        </button>
      </header>

      {creating && (
        <NewOneOffForm
          defaultPerson={me ?? everyone()[0]}
          onCancel={() => setCreating(false)}
          onCreate={async (data) => {
            const item = await createOneOff(data)
            setCreating(false)
            setSelected(item.id)
          }}
        />
      )}

      <div role="group" aria-label="Filtrar por persona" className="flex gap-2 mb-4 flex-wrap">
        {['all', ...everyone()].map((k) => (
          <button
            key={k}
            onClick={() => setWho(k)}
            aria-pressed={who === k}
            className="text-xs font-medium px-3 py-1.5 rounded-full border"
            style={{
              borderColor: who === k ? 'var(--color-text)' : 'var(--color-border)',
              background: who === k ? 'var(--color-surface-2)' : 'transparent',
              color: k === 'all' ? 'var(--color-text)' : personInfo(k).color,
            }}
          >
            {k === 'all' ? 'Todas' : `${personInfo(k).emoji} ${personInfo(k).name}`}
          </button>
        ))}
      </div>

      {oneOffsError && <p className="text-xs mb-3" style={{ color: 'var(--color-danger)' }}>⚠️ {oneOffsError}</p>}
      {oneOffsLoading && <p className="text-sm text-[color:var(--color-text-dim)]">Cargando…</p>}
      {!oneOffsLoading && groups.length === 0 && (
        <p className="text-sm text-[color:var(--color-text-dim)] italic py-4">
          No hay puntuales. Crea una con «Nueva puntual» o en la reunión semanal. ✨
        </p>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:gap-6 md:items-start">
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.status} className="space-y-2">
              <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: STATUS_INFO[g.status].color }}>
                {STATUS_INFO[g.status].emoji} {STATUS_INFO[g.status].label}
                <span className="text-xs text-[color:var(--color-text-dim)] font-normal">{g.items.length}</span>
              </h2>
              {g.items.map((o) => (
                <div key={o.id}>
                  <OneOffRow item={o} selected={selected === o.id} onClick={() => setSelected(selected === o.id ? null : o.id)} />
                  {selected === o.id && (
                    <div className="md:hidden mt-2">
                      <OneOffDetail item={o} onDeleted={() => setSelected(null)} />
                    </div>
                  )}
                </div>
              ))}
            </section>
          ))}
          {archivedCount > 0 && (
            <button onClick={() => setShowArchived((s) => !s)} className="text-xs underline text-[color:var(--color-text-dim)]">
              {showArchived ? 'Ocultar las hechas hace más de una semana' : `Ver ${archivedCount} hechas hace más de una semana`}
            </button>
          )}
        </div>
        <div className="hidden md:block md:sticky md:top-6">
          {current ? (
            <OneOffDetail item={current} onDeleted={() => setSelected(null)} />
          ) : (
            groups.length > 0 && (
              <p className="text-sm text-[color:var(--color-text-dim)] italic p-6 rounded-xl border border-dashed" style={{ borderColor: 'var(--color-border)' }}>
                Elige una puntual para ver sus notas y cómo va. 💬
              </p>
            )
          )}
        </div>
      </div>
    </div>
  )
}

export function OneOffRow({ item, selected, onClick }: { item: OneOff; selected?: boolean; onClick?: () => void }) {
  const { activities } = useHome()
  const linked = item.activityId ? activities.find((a) => a.id === item.activityId) : undefined
  const due = dueLabel(item)
  const lastNote = item.notes[item.notes.length - 1]
  return (
    <button
      onClick={onClick}
      aria-expanded={selected}
      className="w-full text-left rounded-xl border px-3 py-2.5 flex items-start gap-3 transition"
      style={{ background: 'var(--color-surface)', borderColor: selected ? 'var(--color-text)' : 'var(--color-border)' }}
    >
      <span
        className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
        title={whoLabel(item.assignedTo)}
        style={{ background: item.assignedTo === 'both' ? `linear-gradient(135deg, ${everyone().map((p, i, a) => `${personInfo(p).color} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(', ')})` : whoColor(item.assignedTo), color: 'var(--color-on-accent)' }}
      >
        {item.assignedTo === 'both' ? '💞' : personInfo(item.assignedTo).emoji}
      </span>
      <span className="flex-1 min-w-0">
        <span className={`block text-sm font-medium ${item.status === 'done' ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>{item.title}</span>
        <span className="block text-[11px] text-[color:var(--color-text-dim)] truncate">
          {STATUS_INFO[item.status].emoji} {STATUS_INFO[item.status].label} · ⭐ {item.stars ?? DEFAULT_ONEOFF_STARS}
          {linked ? ` · 📅 ${linked.title}` : ''}
          {lastNote ? ` · «${lastNote.text}»` : ''}
        </span>
      </span>
      {due && (
        <span
          className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
          style={{
            background: 'var(--color-surface-2)',
            color: due.tone === 'late' ? 'var(--color-danger)' : due.tone === 'today' ? 'var(--color-warn)' : 'var(--color-text-dim)',
          }}
        >
          {due.text}
        </span>
      )}
    </button>
  )
}

export function NewOneOffForm({
  defaultPerson,
  defaultDueDate = '',
  activityId: fixedActivityId,
  onCancel,
  onCreate,
}: {
  defaultPerson: Who
  defaultDueDate?: string
  /** Si viene, la puntual queda ligada a ese evento (y no se pregunta). */
  activityId?: string
  onCancel: () => void
  onCreate: (data: { title: string; assignedTo: Who; dueDate: string | null; activityId: string | null; stars: number }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [stars, setStars] = useState(DEFAULT_ONEOFF_STARS)
  const [assignedTo, setAssignedTo] = useState<Who>(defaultPerson)
  const [dueDate, setDueDate] = useState(defaultDueDate)
  const [activityId, setActivityId] = useState(fixedActivityId ?? '')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setErr('Ponle un título.')
      return
    }
    setSaving(true)
    try {
      await onCreate({ title: title.trim(), assignedTo, dueDate: dueDate || null, activityId: activityId || null, stars })
      setTitle('')
      setSaving(false)
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'No se pudo guardar')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border p-3 mb-4 grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_auto] gap-2.5 items-end" style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-accent)' }}>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Qué hay que hacer
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="p.ej. comprar el regalo de mi hermano" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Para
        <WhoSelect value={assignedTo} onChange={setAssignedTo} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Fecha objetivo (opcional)
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
      </label>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Estrellas al terminarla
        <select value={stars} onChange={(e) => setStars(Number(e.target.value))} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
          {[1, 2, 3, 5, 8].map((n) => (
            <option key={n} value={n}>{'⭐'.repeat(Math.min(n, 3))} {n}</option>
          ))}
        </select>
      </label>
      {!fixedActivityId && (
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1 md:col-span-2">
          Para preparar un evento (opcional)
          <ActivitySelect value={activityId} onChange={setActivityId} />
        </label>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="text-sm px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface)' }}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className="text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {saving ? 'Guardando…' : 'Crear'}
        </button>
      </div>
      {err && <p className="text-xs md:col-span-4" style={{ color: 'var(--color-danger)' }}>{err}</p>}
    </form>
  )
}

export function OneOffDetail({ item, onDeleted }: { item: OneOff; onDeleted?: () => void }) {
  const { setOneOffStatus, addOneOffNote, updateOneOff, deleteOneOff } = useHome()
  const { me } = useProfile()
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const { activities } = useHome()
  const [assignedTo, setAssignedTo] = useState<Who>(item.assignedTo)
  const [dueDate, setDueDate] = useState(item.dueDate ?? '')
  const [activityId, setActivityId] = useState(item.activityId ?? '')
  const linked = item.activityId ? activities.find((a) => a.id === item.activityId) : undefined
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const run = async (fn: () => Promise<void>) => {
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar')
    }
  }

  return (
    <div className="rounded-xl border p-4 space-y-4" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      {editing ? (
        <div className="space-y-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Título" className="w-full rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
          <div className="grid grid-cols-2 gap-2">
            <WhoSelect value={assignedTo} onChange={setAssignedTo} label="Para" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label="Fecha objetivo" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
          </div>
          <ActivitySelect value={activityId} onChange={setActivityId} />
          <div className="flex gap-2 justify-end">
            <button onClick={() => setEditing(false)} className="text-xs px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface-2)' }}>Cancelar</button>
            <button
              onClick={() =>
                run(async () => {
                  if (!title.trim()) throw new Error('Ponle un título.')
                  await updateOneOff({ ...item, title: title.trim(), assignedTo, dueDate: dueDate || null, activityId: activityId || null })
                  setEditing(false)
                })
              }
              className="text-xs font-semibold px-3 py-1.5 rounded-lg"
              style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
            >
              Guardar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{item.title}</h2>
            <p className="text-xs text-[color:var(--color-text-dim)]">
              <span style={{ color: whoColor(item.assignedTo) }}>{item.assignedTo === 'both' ? `💞 ${allLabel(true)}` : `${personInfo(item.assignedTo).emoji} ${personInfo(item.assignedTo).name}`}</span>
              {' · '}
              {item.dueDate ? `Fecha objetivo: ${shortDate(item.dueDate)}` : 'Sin fecha'}
            </p>
            {linked && <p className="text-xs mt-1">📅 Para preparar: <strong>{activityShort(linked)}</strong></p>}
          </div>
          <button onClick={() => setEditing(true)} className="text-xs px-2 py-1 rounded-md shrink-0" style={{ background: 'var(--color-surface-2)' }}>
            ✏️ Editar
          </button>
        </div>
      )}

      <div role="group" aria-label="Estado" className="flex flex-wrap gap-1.5">
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            onClick={() => run(() => setOneOffStatus(item, s))}
            aria-pressed={item.status === s}
            className="text-xs px-2.5 py-1.5 rounded-full border"
            style={{
              borderColor: item.status === s ? STATUS_INFO[s].color : 'var(--color-border)',
              background: item.status === s ? 'var(--color-surface-2)' : 'transparent',
              color: item.status === s ? STATUS_INFO[s].color : 'var(--color-text-dim)',
              fontWeight: item.status === s ? 600 : 400,
            }}
          >
            {STATUS_INFO[s].emoji} {STATUS_INFO[s].label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--color-text-dim)]">💬 Cómo va</h3>
        {item.notes.length === 0 && <p className="text-xs italic text-[color:var(--color-text-dim)]">Todavía no hay notas.</p>}
        <ol className="space-y-1.5">
          {item.notes.map((n) => (
            <li key={n.id} className="text-sm rounded-lg px-3 py-2 flex gap-3" style={{ background: 'var(--color-surface-2)' }}>
              <span className="text-[11px] shrink-0 w-14 pt-0.5" style={{ color: personInfo(n.author).color }}>
                {format(new Date(n.date), 'd MMM', { locale: es })}
              </span>
              <span className="whitespace-pre-wrap">{n.text}</span>
            </li>
          ))}
        </ol>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim()) return
            void run(async () => {
              await addOneOffNote(item, me ?? (item.assignedTo === 'both' ? everyone()[0] : item.assignedTo), note.trim())
              setNote('')
            })
          }}
          className="flex gap-2 items-end"
        >
          <label className="flex-1 text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
            Nueva nota de avance
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="p.ej. pedido hecho, llega el martes" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)] resize-y" style={inputStyle} />
          </label>
          <button type="submit" className="text-sm font-semibold px-3 py-2 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
            Añadir
          </button>
        </form>
      </div>

      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}

      <div className="pt-2 border-t flex justify-end" style={{ borderColor: 'var(--color-border)' }}>
        {confirmDelete ? (
          <span className="flex items-center gap-2 text-xs">
            ¿Borrar «{item.title}»?
            <button onClick={() => setConfirmDelete(false)} className="px-2 py-1 rounded-md" style={{ background: 'var(--color-surface-2)' }}>No</button>
            <button
              onClick={() => run(async () => { await deleteOneOff(item.id); onDeleted?.() })}
              className="px-2 py-1 rounded-md font-semibold"
              style={{ background: 'var(--color-danger)', color: 'var(--color-on-accent)' }}
            >
              Sí, borrar
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="text-xs text-[color:var(--color-text-dim)] underline">
            🗑️ Borrar puntual
          </button>
        )}
      </div>
    </div>
  )
}

import { addDays, eachDayOfInterval, endOfWeek, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState, type ReactNode } from 'react'
import { useData, todayStr } from '../context/DataContext'
import { useHome } from '../context/HomeContext'
import { useProfile } from '../context/ProfileContext'
import { everyone, personInfo } from '../lib/members'
import { compliance, habitPeople } from '../lib/habits'
import { newId } from '../lib/ids'
import { activityOn, activityOverlaps, type Improvement, type ImprovementStatus, type Meeting, type PersonId, type RetroKind } from '../lib/types'
import { ActivityForm, ActivityItem } from './Activities'
import { NewOneOffForm, OneOffDetail, OneOffRow } from './PendientesView'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

/** Pasos de la reunión. `extraSteps` permite añadir pasos desde fuera (el
 * menú, en la fase 3) sin tocar este fichero más que para registrarlos. */
export interface MeetingStep {
  id: string
  name: string
  emoji: string
  minutes: number
  render: (m: Meeting) => ReactNode
}

function ymd(d: Date) {
  return format(d, 'yyyy-MM-dd')
}
function dayLabel(d: string) {
  return format(parseISO(d), "EEEE d 'de' MMMM", { locale: es })
}

/** Días que planifica una reunión: desde mañana hasta el domingo de la
 * semana siguiente (unos 10-11 días si es miércoles). */
export function planRangeFor(date: string) {
  const d = parseISO(date)
  return { planStart: ymd(addDays(d, 1)), planEnd: ymd(endOfWeek(addDays(d, 7), { weekStartsOn: 1 })) }
}

export default function ReunionView({ extraSteps = [] }: { extraSteps?: MeetingStep[] }) {
  const { meetings, saveMeeting } = useHome()
  const today = todayStr()
  const current = meetings.find((m) => m.date === today) ?? null
  const [step, setStep] = useState(0)
  const [showHistory, setShowHistory] = useState(false)

  const previous = useMemo(
    () => meetings.filter((m) => m.date < today && m.closedAt).sort((a, b) => b.date.localeCompare(a.date)),
    [meetings, today],
  )

  const steps: MeetingStep[] = [
    { id: 'retro', name: 'Retro', emoji: '🌈', minutes: 5, render: (m) => <RetroStep meeting={m} lastMeeting={previous[0] ?? null} /> },
    { id: 'agenda', name: 'Agenda', emoji: '📅', minutes: 5, render: (m) => <AgendaStep meeting={m} /> },
    ...extraSteps,
    { id: 'puntuales', name: 'Puntuales', emoji: '📌', minutes: 5, render: () => <OneOffStep /> },
    { id: 'reparto', name: 'Reparto', emoji: '⚖️', minutes: 2, render: (m) => <SplitStep meeting={m} onClose={() => saveMeeting({ ...m, closedAt: new Date().toISOString() })} /> },
  ]
  const safeStep = Math.min(step, steps.length - 1)

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-6xl mx-auto">
      <header className="mb-4 flex items-end justify-between gap-3 flex-wrap">
        <div>
          <p className="text-xs text-[color:var(--color-text-dim)] first-letter:uppercase">
            {current ? `${dayLabel(current.date)} · planificamos del ${format(parseISO(current.planStart), 'd')} al ${format(parseISO(current.planEnd), "d 'de' MMMM", { locale: es })}` : 'Reunión semanal'}
          </p>
          <h1 className="text-xl font-semibold">Nuestra reunión ☕</h1>
        </div>
        {previous.length > 0 && (
          <button onClick={() => setShowHistory((s) => !s)} className="text-xs underline text-[color:var(--color-text-dim)]">
            {showHistory ? 'Volver a la reunión' : `📜 Reuniones anteriores (${previous.length})`}
          </button>
        )}
      </header>

      {showHistory ? (
        <History meetings={previous} />
      ) : !current ? (
        <div className="rounded-2xl border p-6 text-center space-y-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-3xl">☕</p>
          <p className="text-sm">
            {previous[0] ? `La última reunión fue el ${dayLabel(previous[0].date)}.` : 'Todavía no habéis hecho ninguna reunión con la app.'}
          </p>
          <button
            onClick={() => void saveMeeting({ id: newId('m'), date: today, ...planRangeFor(today), retro: [], closedAt: null })}
            className="text-sm font-semibold px-5 py-2.5 rounded-lg"
            style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
          >
            Empezar la reunión de hoy
          </button>
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 md:items-start">
          <nav aria-label="Pasos de la reunión" className="flex md:flex-col gap-1.5 overflow-x-auto mb-4 md:mb-0 md:sticky md:top-6">
            {steps.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setStep(i)}
                aria-current={i === safeStep ? 'step' : undefined}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm shrink-0 text-left border"
                style={{
                  borderColor: i === safeStep ? 'var(--color-accent)' : 'var(--color-border)',
                  background: i === safeStep ? 'var(--color-surface-2)' : 'transparent',
                  color: i < safeStep ? 'var(--color-accent)' : 'var(--color-text)',
                }}
              >
                <span>{i < safeStep ? '✓' : s.emoji}</span>
                <span className="flex flex-col">
                  <span className="font-medium">{s.name}</span>
                  <span className="hidden md:block text-[10px] text-[color:var(--color-text-dim)]">{s.minutes} min</span>
                </span>
              </button>
            ))}
            <p className="hidden md:block text-[11px] text-[color:var(--color-text-dim)] mt-2 px-1">
              Podéis saltar cualquier paso. Si un miércoles no hay reunión, la siguiente revisa todo lo que pasó desde la anterior.
            </p>
          </nav>
          <main className="rounded-2xl border p-4 md:p-6 space-y-5" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <h2 className="text-lg font-semibold">
              {steps[safeStep].emoji} {steps[safeStep].name}
            </h2>
            {steps[safeStep].render(current)}
            <div className="flex justify-between pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
              <button disabled={safeStep === 0} onClick={() => setStep(safeStep - 1)} className="text-sm px-4 py-2 rounded-lg disabled:opacity-40" style={{ background: 'var(--color-surface-2)' }}>
                ← Anterior
              </button>
              {safeStep < steps.length - 1 && (
                <button onClick={() => setStep(safeStep + 1)} className="text-sm font-semibold px-4 py-2 rounded-lg" style={{ background: 'var(--color-text)', color: 'var(--color-bg)' }}>
                  Siguiente →
                </button>
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  )
}

function Tile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-xl p-3" style={{ background: 'var(--color-surface-2)' }}>
      <p className="text-[11px] font-semibold" style={{ color }}>{label}</p>
      <p className="text-2xl font-semibold mt-0.5">{value}</p>
    </div>
  )
}

const IMPROVEMENT_INFO: Record<ImprovementStatus, { label: string; color: string }> = {
  trying: { label: '🧪 Probando', color: 'var(--color-warn)' },
  works: { label: '💚 Funciona', color: 'var(--color-accent)' },
  dropped: { label: '🍂 Descartada', color: 'var(--color-text-dim)' },
}

function RetroStep({ meeting, lastMeeting }: { meeting: Meeting; lastMeeting: Meeting | null }) {
  const { occurrences, tasksById } = useData()
  const { habits, habitLogs, activities, oneOffs, improvements, saveImprovement, setImprovementStatus, deleteImprovement, saveMeeting } = useHome()
  const { me } = useProfile()
  const from = lastMeeting ? lastMeeting.date : ymd(addDays(parseISO(meeting.date), -7))
  const to = ymd(addDays(parseISO(meeting.date), -1))

  const chorePct = (p: PersonId) => {
    const list = occurrences.filter((o) => o.assignedTo === p && o.date >= from && o.date <= to && tasksById.has(o.taskId))
    if (list.length === 0) return '–'
    return `${Math.round((list.filter((o) => o.status === 'done').length / list.length) * 100)} %`
  }
  const acts = activities.filter((a) => activityOverlaps(a, from, to))
  const closed = oneOffs.filter((o) => o.doneAt && o.doneAt.slice(0, 10) >= from && o.doneAt.slice(0, 10) <= meeting.date)
  const stillOpen = oneOffs.filter((o) => o.status !== 'done').length
  const activeHabits = habits.filter((h) => !h.archived)
  const openImprovements = improvements.filter((i) => i.status === 'trying' && i.meetingId !== meeting.id)
  const recentClosed = improvements.filter((i) => i.status !== 'trying' && i.closedAt && i.closedAt.slice(0, 10) === meeting.date && i.meetingId !== meeting.id)

  const addRetro = (kind: RetroKind, text: string) =>
    kind === 'try'
      ? saveImprovement({ id: newId('i'), text, status: 'trying', meetingId: meeting.id, createdAt: new Date().toISOString(), closedAt: null })
      : saveMeeting({ ...meeting, retro: [...meeting.retro, { id: newId('r'), kind, text, author: me ?? everyone()[0] }] })
  const removeRetro = (id: string) => saveMeeting({ ...meeting, retro: meeting.retro.filter((r) => r.id !== id) })

  return (
    <div className="space-y-5">
      <p className="text-xs text-[color:var(--color-text-dim)]">
        Desde el {format(parseISO(from), "d 'de' MMMM", { locale: es })} hasta ayer.
      </p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {everyone().map((p) => (
          <Tile key={p} label={`${personInfo(p).emoji} ${personInfo(p).name}, tareas de casa`} value={chorePct(p)} color={personInfo(p).color} />
        ))}
        <Tile label="🎯 Actividades hechas" value={`${acts.filter((a) => a.done).length} de ${acts.length}`} color="var(--color-accent)" />
        <Tile label="📌 Puntuales cerradas" value={`${closed.length} (quedan ${stillOpen})`} color="var(--color-warn)" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
          <h3 className="text-sm font-semibold">🌱 Hábitos</h3>
          {activeHabits.length === 0 ? (
            <p className="text-xs italic text-[color:var(--color-text-dim)]">Sin hábitos todavía. Se crean en Más › Hábitos.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[color:var(--color-text-dim)]">
                  <th className="font-medium py-1">Hábito</th>
                  {everyone().map((p) => <th key={p} className="font-medium py-1" style={{ color: personInfo(p).color }}>{personInfo(p).name}</th>)}
                </tr>
              </thead>
              <tbody>
                {activeHabits.map((h) => (
                  <tr key={h.id} className="border-t" style={{ borderColor: 'var(--color-border)' }}>
                    <td className="py-1.5">{h.emoji} {h.name}</td>
                    {everyone().map((p) => {
                      if (!habitPeople(h).includes(p)) return <td key={p} className="text-[color:var(--color-text-dim)]">–</td>
                      const c = compliance(h, habitLogs, p, from, to)
                      return <td key={p}>{c.done} de {c.goal}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
          <h3 className="text-sm font-semibold">🧪 Mejoras que estamos probando</h3>
          {openImprovements.length + recentClosed.length === 0 && <p className="text-xs italic text-[color:var(--color-text-dim)]">Ninguna. Las que propongáis hoy en «Probamos» aparecerán aquí la próxima vez.</p>}
          {[...openImprovements, ...recentClosed].map((i) => (
            <ImprovementRow key={i.id} item={i} onStatus={(s) => void setImprovementStatus(i, s)} />
          ))}
        </section>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <RetroColumn title="😊 Ha ido bien" bg="color-mix(in srgb, var(--color-accent) 14%, transparent)" items={meeting.retro.filter((r) => r.kind === 'good').map((r) => ({ id: r.id, text: r.text }))} onAdd={(t) => addRetro('good', t)} onRemove={removeRetro} />
        <RetroColumn title="🌧️ No ha ido tan bien" bg="color-mix(in srgb, var(--color-danger) 14%, transparent)" items={meeting.retro.filter((r) => r.kind === 'bad').map((r) => ({ id: r.id, text: r.text }))} onAdd={(t) => addRetro('bad', t)} onRemove={removeRetro} />
        <RetroColumn
          title="💡 Probamos esta semana"
          bg="color-mix(in srgb, var(--color-freq-monthly) 16%, transparent)"
          items={improvements.filter((i) => i.meetingId === meeting.id).map((i) => ({ id: i.id, text: i.text }))}
          onAdd={(t) => addRetro('try', t)}
          onRemove={(id) => deleteImprovement(id)}
        />
      </div>
    </div>
  )
}

function ImprovementRow({ item, onStatus }: { item: Improvement; onStatus: (s: ImprovementStatus) => void }) {
  return (
    <div className="space-y-1.5 pb-2 border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
      <p className="text-sm">{item.text}</p>
      <div role="group" aria-label="Estado de la mejora" className="flex gap-1.5 flex-wrap">
        {(Object.keys(IMPROVEMENT_INFO) as ImprovementStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => onStatus(s)}
            aria-pressed={item.status === s}
            className="text-[11px] px-2 py-1 rounded-full border"
            style={{ borderColor: item.status === s ? IMPROVEMENT_INFO[s].color : 'var(--color-border)', color: item.status === s ? IMPROVEMENT_INFO[s].color : 'var(--color-text-dim)' }}
          >
            {IMPROVEMENT_INFO[s].label}
          </button>
        ))}
      </div>
    </div>
  )
}

function RetroColumn({ title, bg, items, onAdd, onRemove }: { title: string; bg: string; items: { id: string; text: string }[]; onAdd: (t: string) => Promise<void>; onRemove: (id: string) => Promise<void> }) {
  const [text, setText] = useState('')
  return (
    <section className="rounded-xl p-3 space-y-2" style={{ background: bg }}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.map((n) => (
        <p key={n.id} className="text-sm rounded-lg px-2.5 py-2 flex gap-2 items-start" style={{ background: 'var(--color-surface)' }}>
          <span className="flex-1">{n.text}</span>
          <button onClick={() => void onRemove(n.id)} aria-label={`Quitar «${n.text}»`} className="text-xs text-[color:var(--color-text-dim)]">✕</button>
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          void onAdd(text.trim()).then(() => setText(''))
        }}
        className="flex gap-1.5"
      >
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label={`Añadir a ${title}`} placeholder="Escribe y pulsa Intro" className="flex-1 min-w-0 rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        <button type="submit" className="text-xs font-semibold px-2.5 rounded-lg" style={{ background: 'var(--color-surface)' }}>Añadir</button>
      </form>
    </section>
  )
}

function AgendaStep({ meeting }: { meeting: Meeting }) {
  const { activities, oneOffs } = useHome()
  const days = eachDayOfInterval({ start: parseISO(meeting.planStart), end: parseISO(meeting.planEnd) }).map(ymd)
  const inRange = activities.filter((a) => activityOverlaps(a, meeting.planStart, meeting.planEnd)).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <div className="grid gap-1.5 min-w-[640px]" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const acts = inRange.filter((a) => activityOn(a, d))
            const due = oneOffs.filter((o) => o.dueDate === d && o.status !== 'done')
            return (
              <div key={d} className="rounded-lg p-1.5 min-h-[110px] flex flex-col gap-1" style={{ background: 'var(--color-surface-2)' }}>
                <span className="text-[10px] uppercase text-[color:var(--color-text-dim)]">{format(parseISO(d), 'EEE', { locale: es })}</span>
                <span className="text-base font-semibold leading-none">{format(parseISO(d), 'd')}</span>
                {acts.map((a) => <span key={a.id} className="text-[10px] rounded px-1 py-0.5 leading-tight" style={{ background: 'color-mix(in srgb, var(--color-accent) 20%, transparent)' }}>{a.time ? `${a.time} ` : ''}{a.title}</span>)}
                {due.map((o) => <span key={o.id} className="text-[10px] rounded px-1 py-0.5 leading-tight" style={{ background: 'color-mix(in srgb, var(--color-warn) 20%, transparent)' }}>📌 {o.title}</span>)}
              </div>
            )
          })}
        </div>
      </div>
      <ActivityForm defaultDate={meeting.planStart} minDate={meeting.planStart} maxDate={meeting.planEnd} />
      <div className="space-y-1.5">
        {inRange.map((a) => <ActivityItem key={a.id} activity={a} showDate />)}
      </div>
      <p className="text-[11px] text-[color:var(--color-text-dim)]">Si os vais todos de viaje, apuntadlo en Ajustes › Vacaciones. Si solo falta alguien unos días, en Ajustes › Ausencias: sus tareas se reparten entre los demás.</p>
    </div>
  )
}

function OneOffStep() {
  const { oneOffs, createOneOff } = useHome()
  const { me } = useProfile()
  const [open, setOpen] = useState<string | null>(null)
  const list = oneOffs.filter((o) => o.status !== 'done').sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
  return (
    <div className="space-y-4">
      <p className="text-xs text-[color:var(--color-text-dim)]">Repasad las abiertas y dejad una nota de cómo van. Después cread las nuevas de estos días.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {list.map((o) => (
          <div key={o.id} className="space-y-2">
            <OneOffRow item={o} selected={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)} />
            {open === o.id && <OneOffDetail item={o} onDeleted={() => setOpen(null)} />}
          </div>
        ))}
      </div>
      {list.length === 0 && <p className="text-sm italic text-[color:var(--color-text-dim)]">No hay puntuales abiertas. 🎉</p>}
      <NewOneOffForm defaultPerson={me ?? everyone()[0]} onCancel={() => undefined} onCreate={async (d) => void (await createOneOff(d))} />
    </div>
  )
}

function SplitStep({ meeting, onClose }: { meeting: Meeting; onClose: () => Promise<void> }) {
  const { occurrences, tasksById, tasks } = useData()
  const mins: Record<PersonId, number> = Object.fromEntries(everyone().map((p) => [p, 0]))
  for (const o of occurrences) {
    if (o.date < meeting.planStart || o.date > meeting.planEnd) continue
    mins[o.assignedTo] = (mins[o.assignedTo] ?? 0) + (tasksById.get(o.taskId)?.minutes ?? 0)
  }
  const total = Object.values(mins).reduce((s, m) => s + m, 0) || 1
  const fixed = tasks.filter((t) => t.active && t.fixedPerson)
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {everyone().map((p) => (
          <div key={p} className="flex items-center gap-3">
            <span className="w-20 text-sm font-semibold truncate" style={{ color: personInfo(p).color }}>{personInfo(p).emoji} {personInfo(p).name}</span>
            <div className="flex-1 h-5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-2)' }}>
              <div className="h-full rounded-full" style={{ width: `${Math.round((mins[p] / total) * 100)}%`, background: personInfo(p).color }} />
            </div>
            <span className="w-16 text-sm text-right">{mins[p]} min</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-[color:var(--color-text-dim)]">
        Solo cuentan las tareas de casa (las puntuales y las actividades van aparte). Si algo no os cuadra, se cambia a mano en Semana.
      </p>
      {fixed.length > 0 && (
        <p className="text-xs">
          📌 Siempre fijas:{' '}
          {fixed.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ', '}
              {t.title} ({t.room}) <span style={{ color: personInfo(t.fixedPerson!).color }}>→ {personInfo(t.fixedPerson!).name}</span>
            </span>
          ))}
        </p>
      )}
      <div className="rounded-xl p-4 flex items-center justify-between gap-3 flex-wrap" style={{ background: 'color-mix(in srgb, var(--color-accent) 16%, transparent)' }}>
        <span className="text-base font-medium">{meeting.closedAt ? '🎉 ¡Reunión cerrada! Todo está ya en Hoy y en Semana.' : '¿Todo listo para estos días? ✨'}</span>
        {!meeting.closedAt && (
          <button onClick={() => void onClose()} className="text-sm font-semibold px-4 py-2 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
            Cerrar la reunión
          </button>
        )}
      </div>
    </div>
  )
}

function History({ meetings }: { meetings: Meeting[] }) {
  const { improvements } = useHome()
  return (
    <div className="space-y-3">
      {meetings.map((m) => {
        const imps = improvements.filter((i) => i.meetingId === m.id)
        return (
          <details key={m.id} className="rounded-xl border p-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <summary className="cursor-pointer text-sm font-medium capitalize">☕ {dayLabel(m.date)}</summary>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 text-sm">
              <div>
                <p className="text-xs font-semibold mb-1">😊 Ha ido bien</p>
                {m.retro.filter((r) => r.kind === 'good').map((r) => <p key={r.id}>• {r.text}</p>)}
              </div>
              <div>
                <p className="text-xs font-semibold mb-1">🌧️ No ha ido tan bien</p>
                {m.retro.filter((r) => r.kind === 'bad').map((r) => <p key={r.id}>• {r.text}</p>)}
              </div>
              <div>
                <p className="text-xs font-semibold mb-1">💡 Probamos</p>
                {imps.map((i) => <p key={i.id}>• {i.text} <span className="text-[11px]" style={{ color: IMPROVEMENT_INFO[i.status].color }}>{IMPROVEMENT_INFO[i.status].label}</span></p>)}
              </div>
            </div>
          </details>
        )
      })}
    </div>
  )
}

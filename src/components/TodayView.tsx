import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { useData, todayStr } from '../context/DataContext'
import { useProfile } from '../context/ProfileContext'
import { everyone, personInfo } from '../lib/members'
import TaskCard from './TaskCard'
import { activityOn, isFor, type PersonId } from '../lib/types'
import type { Tab } from './NavBar'
import { useHome } from '../context/HomeContext'
import { OneOffDetail, OneOffRow } from './PendientesView'
import { HabitsBar } from './Habits'
import { ActivityItem } from './Activities'
import { MealLine } from './Menu'
import { useStars } from '../context/StarsContext'
import { JarCard } from './PremiosView'

export default function TodayView({ onGoTo }: { onGoTo?: (t: Tab) => void } = {}) {
  const { occurrences, tasksById, availabilityById, completeOccurrence, uncompleteOccurrence, reassignOccurrence, loading } = useData()
  const { me } = useProfile()
  const today = todayStr()
  const { oneOffs, activities } = useHome()
  const todaysActivities = activities
    .filter((a) => activityOn(a, today) && (a.who === 'both' || a.who === me))
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  const [openOneOff, setOpenOneOff] = useState<string | null>(null)
  const myOpenOneOffs = oneOffs.filter((o) => !!me && isFor(o, me) && o.status !== 'done')
  const dueOneOffs = myOpenOneOffs
    .filter((o) => o.dueDate && o.dueDate <= today)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  const otherOneOffs = myOpenOneOffs.length - dueOneOffs.length

  const todays = useMemo(() => occurrences.filter((o) => o.date === today), [occurrences, today])

  const mine = todays.filter((o) => o.assignedTo === me)
  const theirs = todays.filter((o) => o.assignedTo !== me)

  const summary = (list: typeof todays) => {
    const total = list.length
    const done = list.filter((o) => o.status === 'done').length
    const minutes = list.reduce((s, o) => s + (tasksById.get(o.taskId)?.minutes ?? 0), 0)
    const minutesDone = list.filter((o) => o.status === 'done').reduce((s, o) => s + (tasksById.get(o.taskId)?.minutes ?? 0), 0)
    return { total, done, minutes, minutesDone }
  }

  const mySummary = summary(mine)
  // Los demás del hogar: con dos, la otra persona; con más, cada uno con
  // su tarjeta (solo los que tienen algo hoy, para no llenar la pantalla).
  const all = everyone()
  const others: PersonId[] = [
    ...all.filter((p) => p !== me && (all.length <= 2 || theirs.some((o) => o.assignedTo === p))),
    ...[...new Set(theirs.map((o) => o.assignedTo))].filter((p) => !all.includes(p)),
  ]

  const dateLabel = format(new Date(), "EEEE, d 'de' MMMM", { locale: es })
  const { summaries, celebrate } = useStars()
  const myStars = me ? summaries[me] : null

  // Al marcar tu última tarea del día, ¡fiesta!
  const completeMine = async (id: string, fallback: PersonId) => {
    await completeOccurrence(id, me ?? fallback)
    const left = mine.filter((o) => o.id !== id && o.status !== 'done').length
    if (mine.length > 0 && left === 0) celebrate({ emoji: '🏆', title: '¡Día completado!', text: 'Todas tus tareas de hoy, hechas. +1 día de racha 🔥' })
  }

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-4xl mx-auto">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[color:var(--color-text-dim)] first-letter:uppercase">{dateLabel}</p>
          <h1 className="text-xl font-semibold">{me ? `¡Hola, ${personInfo(me).name}! ☀️` : 'Hoy ☀️'}</h1>
        </div>
        {myStars && (
          <button
            onClick={() => onGoTo?.('premios')}
            className="shrink-0 rounded-full px-3.5 py-2 text-base font-bold active:scale-95 transition"
            style={{ background: 'var(--color-star)', color: '#3B2F3A', boxShadow: '0 3px 0 #D49E00' }}
            aria-label={`Tienes ${myStars.balance} estrellas. Ir a Premios`}
          >
            ⭐ {myStars.balance}
          </button>
        )}
      </header>

      {myStars && (
        <div className="grid md:grid-cols-[2fr_1fr] gap-3 mb-5 md:max-w-2xl">
          <JarCard compact onOpen={() => onGoTo?.('premios')} />
          <button onClick={() => onGoTo?.('premios')} className="rounded-3xl p-3 text-left text-sm font-bold flex md:flex-col gap-2 justify-center" style={{ background: 'var(--color-star-soft)' }}>
            <span className="px-3 py-1.5 rounded-full bg-white">🔥 {myStars.streak.current} {myStars.streak.current === 1 ? 'día' : 'días'} de racha</span>
            <span className="px-3 py-1.5 rounded-full bg-white">{myStars.chestsAvailable > 0 ? `🎁 ${myStars.chestsAvailable} ${myStars.chestsAvailable === 1 ? 'cofre' : 'cofres'} por abrir` : myStars.streak.wildcardLeft ? '🧊 comodín listo' : `+${myStars.thisWeek} ⭐ esta semana`}</span>
          </button>
        </div>
      )}

      {loading && <p className="text-sm text-[color:var(--color-text-dim)]">Cargando…</p>}

      {me && (
        <div className="grid grid-cols-2 md:max-w-md gap-3 mb-5">
          <SummaryCard title="Tú" color={personInfo(me).color} done={mySummary.done} total={mySummary.total} minutesDone={mySummary.minutesDone} minutes={mySummary.minutes} />
          {others.map((p) => {
            const ps = summary(theirs.filter((o) => o.assignedTo === p))
            return (
              <SummaryCard
                key={p}
                title={`${personInfo(p).emoji} ${personInfo(p).name}`}
                color={personInfo(p).color}
                done={ps.done}
                total={ps.total}
                minutesDone={ps.minutesDone}
                minutes={ps.minutes}
              />
            )
          })}
        </div>
      )}

      <div className="mb-5 md:max-w-md"><MealLine date={today} big /></div>

      {me && (
        <section className="space-y-2 mb-6">
          <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">🌱 Tus hábitos</h2>
          <HabitsBar person={me} onManage={() => onGoTo?.('habitos')} />
        </section>
      )}

      {todaysActivities.length > 0 && (
        <section className="space-y-2 mb-6">
          <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">📅 Agenda de hoy</h2>
          <div className="md:grid md:grid-cols-2 md:gap-3 space-y-2 md:space-y-0">
            {todaysActivities.map((a) => <ActivityItem key={a.id} activity={a} />)}
          </div>
        </section>
      )}

      {(dueOneOffs.length > 0 || otherOneOffs > 0) && (
        <section className="space-y-2 mb-6">
          <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">📌 Tus puntuales para hoy</h2>
          {dueOneOffs.length === 0 && <EmptyNote text="Ninguna puntual vence hoy." />}
          <div className="md:grid md:grid-cols-2 md:gap-3 space-y-2 md:space-y-0">
            {dueOneOffs.map((o) => (
              <div key={o.id} className="space-y-2">
                <OneOffRow item={o} selected={openOneOff === o.id} onClick={() => setOpenOneOff(openOneOff === o.id ? null : o.id)} />
                {openOneOff === o.id && <OneOffDetail item={o} onDeleted={() => setOpenOneOff(null)} />}
              </div>
            ))}
          </div>
          {otherOneOffs > 0 && (
            <button onClick={() => onGoTo?.('pendientes')} className="text-xs font-medium underline" style={{ color: 'var(--color-accent)' }}>
              {otherOneOffs === 1 ? '1 puntual más abierta' : `${otherOneOffs} puntuales más abiertas`} en Pendientes →
            </button>
          )}
        </section>
      )}

      <div className="md:grid md:grid-cols-2 md:gap-6 md:items-start">
      <section className="space-y-2 mb-6">
        <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">🧹 Tus tareas</h2>
        {mine.length === 0 && <EmptyNote text="Nada asignado a ti hoy. 🎉" />}
        {mine
          .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
          .map((o) => {
            const t = tasksById.get(o.taskId)
            if (!t) return null
            return (
              <TaskCard
                key={o.id}
                occurrence={o}
                task={t}
                availability={availabilityById.get(o.id)}
                onComplete={(id) => completeMine(id, o.assignedTo)}
                onUncomplete={uncompleteOccurrence}
                onReassign={reassignOccurrence}
              />
            )
          })}
      </section>

      {(others.length > 0 ? others : [null]).map((p) => {
        const list = p ? theirs.filter((o) => o.assignedTo === p) : theirs
        return (
      <section key={p ?? 'nadie'} className="space-y-2 mb-5">
        <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide">
          {p ? `${personInfo(p).emoji} Tareas de ${personInfo(p).name}` : 'Tareas de los demás'}
        </h2>
        {list.length === 0 && <EmptyNote text="Sin tareas asignadas hoy." />}
        {list
          .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
          .map((o) => {
            const t = tasksById.get(o.taskId)
            if (!t) return null
            return (
              <TaskCard
                key={o.id}
                occurrence={o}
                task={t}
                availability={availabilityById.get(o.id)}
                onComplete={(id) => completeOccurrence(id, me ?? o.assignedTo)}
                onUncomplete={uncompleteOccurrence}
                onReassign={reassignOccurrence}
              />
            )
          })}
      </section>
        )
      })}
      </div>
    </div>
  )
}

function SummaryCard({ title, color, done, total, minutesDone, minutes }: { title: string; color: string; done: number; total: number; minutesDone: number; minutes: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 100
  return (
    <div className="rounded-xl border p-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-bold" style={{ color }}>{pct === 100 && total > 0 ? '🎉 ' : ''}{title}</span>
        <span className="text-xs text-[color:var(--color-text-dim)]">{done}/{total}</span>
      </div>
      <div className="h-1.5 rounded-full mb-1.5" style={{ background: 'var(--color-surface-2)' }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      <p className="text-[11px] text-[color:var(--color-text-dim)]">{minutesDone} / {minutes} min</p>
    </div>
  )
}

function EmptyNote({ text }: { text: string }) {
  return <p className="text-xs text-[color:var(--color-text-dim)] italic py-2">{text}</p>
}

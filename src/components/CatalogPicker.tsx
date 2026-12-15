import { useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { ROOMS } from '../data/tasks'
import { CATALOG, catalogToTask, type CatalogTask } from '../data/catalog'

const FREQ: Record<CatalogTask['frequency'], string> = { daily: '🔁 diaria', weekly: '📅 semanal', monthly: '🗓️ mensual' }

function perWeek(t: CatalogTask) {
  const times = t.timesPerPeriod ?? 1
  if (t.frequency === 'daily') return t.minutes * 7
  if (t.frequency === 'weekly') return t.minutes * times
  return (t.minutes * times) / 4.3 / (t.intervalMonths ?? 1)
}

/** Elegir tareas del catálogo: al empezar un hogar (`welcome`) o, después,
 * para añadir las que falten (Ajustes). */
export default function CatalogPicker({ welcome, onDone }: { welcome?: boolean; onDone?: () => void }) {
  const { tasks, saveTasks, regenerateFuture } = useData()
  const have = useMemo(() => new Set(tasks.map((t) => t.id)), [tasks])
  const available = CATALOG.filter((t) => !have.has(`cat-${t.key}`))
  const [picked, setPicked] = useState<Set<string>>(() => new Set(welcome ? available.filter((t) => t.common).map((t) => t.key) : []))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const rooms = [...new Set(available.map((t) => t.room))]
  const chosen = available.filter((t) => picked.has(t.key))
  const minutesWeek = Math.round(chosen.reduce((s, t) => s + perWeek(t), 0))

  const toggle = (key: string) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  async function save() {
    if (chosen.length === 0) return
    setBusy(true)
    setErr(null)
    try {
      const next = [...tasks, ...chosen.map(catalogToTask)]
      await saveTasks(next)
      await regenerateFuture(next)
      setPicked(new Set())
      onDone?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudieron guardar las tareas')
    } finally {
      setBusy(false)
    }
  }

  if (available.length === 0) return <p className="text-sm italic text-[color:var(--color-text-dim)]">Ya tenéis todas las tareas del catálogo. 🎉</p>

  return (
    <div className="space-y-4">
      {welcome && (
        <p className="text-sm text-[color:var(--color-text-dim)]">
          Marcad las tareas que se hacen en vuestra casa. Ya van marcadas las más habituales. Después podréis cambiar minutos y
          días, y crear las vuestras en Ajustes.
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {rooms.map((room) => {
          const list = available.filter((t) => t.room === room)
          const all = list.every((t) => picked.has(t.key))
          return (
            <section key={room} className="rounded-2xl border p-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold">
                  {ROOMS[room]?.emoji ?? '🏷️'} {room}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setPicked((cur) => {
                      const next = new Set(cur)
                      for (const t of list) {
                        if (all) next.delete(t.key)
                        else next.add(t.key)
                      }
                      return next
                    })
                  }
                  className="text-[11px] underline text-[color:var(--color-text-dim)]"
                >
                  {all ? 'Ninguna' : 'Todas'}
                </button>
              </div>
              <ul className="space-y-1">
                {list.map((t) => (
                  <li key={t.key}>
                    <label className="flex items-start gap-2 text-sm cursor-pointer py-0.5">
                      <input type="checkbox" checked={picked.has(t.key)} onChange={() => toggle(t.key)} className="mt-1" />
                      <span className="flex-1">
                        {t.title}
                        <span className="block text-[11px] text-[color:var(--color-text-dim)]">
                          {FREQ[t.frequency]}
                          {(t.timesPerPeriod ?? 1) > 1 ? ` ×${t.timesPerPeriod}` : ''}
                          {(t.intervalMonths ?? 1) > 1 ? ` cada ${t.intervalMonths} meses` : ''} · {t.minutes} min
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>⚠️ {err}</p>}
      <div className="sticky bottom-20 md:bottom-4 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap shadow-lg" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
        <span className="text-sm">
          <strong>{chosen.length}</strong> tareas · unos <strong>{minutesWeek}</strong> min a la semana entre todos
        </span>
        <button onClick={() => void save()} disabled={busy || chosen.length === 0} className="text-sm font-semibold px-4 py-2 rounded-full disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {busy ? 'Repartiendo…' : welcome ? `✨ Empezar con estas ${chosen.length}` : `➕ Añadir ${chosen.length}`}
        </button>
      </div>
    </div>
  )
}

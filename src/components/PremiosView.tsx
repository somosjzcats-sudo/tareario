import { useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useStars } from '../context/StarsContext'
import { useProfile } from '../context/ProfileContext'
import { everyone, personInfo } from '../lib/members'
import { todayStr } from '../context/DataContext'
import { newId } from '../lib/ids'
import { STREAK_CHEST_DAYS, SUGGESTED_JARS, SUGGESTED_REWARDS, TASKS_PER_CHEST, isRejected, isWaiting, type Reward } from '../lib/stars'
import type { PersonId } from '../lib/types'

const card = { background: 'var(--color-surface)', borderColor: 'var(--color-border)' }
const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const SOFT = ['#FFE1EC', '#E3F8F4', '#FFF0C2', '#ECE6FF', '#FFE6D5', '#E0F0FF']

export default function PremiosView() {
  const { me } = useProfile()
  const { summaries, rewards, redemptions, redeem, setEnjoyed, decide, saveReward, deleteReward } = useStars()
  const [managing, setManaging] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!me) return null
  const mine = summaries[me]
  const others: PersonId[] = everyone().filter((p) => p !== me)
  const isKid = personInfo(me).role === 'kid'
  const isAdmin = personInfo(me).role === 'admin'
  const waiting = redemptions.filter(isWaiting)
  const pending = redemptions.filter((r) => !r.enjoyedAt && !isWaiting(r) && !isRejected(r))
  const enjoyed = redemptions.filter((r) => r.enjoyedAt && !isRejected(r)).slice(0, 8)

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo guardar')
    }
  }

  async function addSuggested() {
    const have = new Set(rewards.map((r) => r.name.toLowerCase()))
    for (const s of SUGGESTED_REWARDS) {
      if (have.has(s.name.toLowerCase())) continue
      await saveReward({ ...s, id: newId('premio'), createdAt: new Date().toISOString() })
    }
  }

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-5xl mx-auto">
      <header className="mb-4">
        <h1 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Premios 🎁</h1>
        <p className="text-sm text-[color:var(--color-text-dim)]">Cada tarea, hábito y puntual te da estrellas. Gástalas aquí y llenad juntos el tarro.</p>
      </header>

      {err && <p className="text-xs mb-3" style={{ color: 'var(--color-danger)' }}>⚠️ {err}</p>}

      <div className="grid md:grid-cols-3 gap-3 mb-6">
        <div className="rounded-3xl p-4 text-white" style={{ background: personInfo(me).color }}>
          <p className="text-sm font-semibold opacity-90">Tu monedero 👛</p>
          <p className="text-4xl font-bold leading-tight" style={{ fontFamily: 'var(--font-heading)' }}>⭐ {mine.balance}</p>
          <p className="text-sm opacity-95">+{mine.thisWeek} esta semana</p>
          <p className="text-xs opacity-90 mt-2">
            Tareas {mine.fromTasks} · Hábitos {mine.fromHabits} · Puntuales {mine.fromOneOffs}
            {mine.fromChests > 0 ? ` · Cofres ${mine.fromChests}` : ''} · Gastado {mine.spent}
          </p>
          {others.length > 0 && (
            <p className="text-xs opacity-90 mt-1">
              {others.map((p) => `${personInfo(p).emoji} ${personInfo(p).name} ⭐ ${summaries[p].balance}`).join(' · ')}
            </p>
          )}
        </div>
        <JarCard />
        <ChestCard person={me} />
      </div>

      <section className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-heading)' }}>La tienda</h2>
          {!isKid && (
            <button onClick={() => setManaging((m) => !m)} className="text-sm font-semibold px-3 py-2 rounded-full" style={{ background: 'var(--color-surface-2)' }}>
              {managing ? 'Listo' : '✏️ Editar premios'}
            </button>
          )}
        </div>
        {rewards.length === 0 && (
          <div className="rounded-2xl border border-dashed p-4 text-center space-y-2" style={{ borderColor: 'var(--color-border)' }}>
            <p className="text-sm">Todavía no hay premios. Empezad con unas ideas y cambiadlas a vuestro gusto.</p>
            <button onClick={() => run(addSuggested)} className="text-sm font-semibold px-4 py-2 rounded-full" style={{ background: 'var(--color-star)', color: '#3B2F3A' }}>
              ✨ Añadir ideas de premios
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {rewards.map((r, i) =>
            managing ? (
              <RewardEditor key={r.id} reward={r} onSave={(x) => run(() => saveReward(x))} onDelete={() => run(() => deleteReward(r.id))} />
            ) : (
              <div key={r.id} className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: SOFT[i % SOFT.length] }}>
                <span className="text-3xl leading-none">{r.emoji}</span>
                <span className="text-sm font-bold leading-snug flex-1">{r.name}</span>
                <button
                  disabled={mine.balance < r.cost}
                  onClick={() => run(() => redeem(me, r))}
                  className="text-sm font-bold px-3 py-2 rounded-full disabled:cursor-not-allowed"
                  style={{ background: mine.balance < r.cost ? 'rgba(255,255,255,.7)' : 'var(--color-star)', color: '#3B2F3A' }}
                >
                  {mine.balance < r.cost ? `Te faltan ${r.cost - mine.balance} ⭐` : isKid ? `Pedir · ${r.cost} ⭐` : `Canjear · ${r.cost} ⭐`}
                </button>
              </div>
            ),
          )}
          {managing && <NewReward onSave={(x) => run(() => saveReward(x))} />}
        </div>
        {managing && rewards.length > 0 && (
          <button onClick={() => run(addSuggested)} className="mt-3 text-xs underline text-[color:var(--color-text-dim)]">
            Añadir las ideas sugeridas que falten
          </button>
        )}
      </section>

      {waiting.length > 0 && (
        <section className="mb-6">
          <h2 className="text-lg font-bold mb-2" style={{ fontFamily: 'var(--font-heading)' }}>Esperando el sí 🙋</h2>
          <p className="text-xs text-[color:var(--color-text-dim)] mb-2">
            {isAdmin ? 'Los canjes de los peques necesitan que un admin diga que sí. Si dices que no, recuperan sus estrellas.' : 'Un admin tiene que aprobarlo. Mientras, las estrellas quedan apartadas.'}
          </p>
          <div className="space-y-2">
            {waiting.map((r) => (
              <div key={r.id} className="rounded-2xl border-2 px-3 py-2.5 flex items-center gap-3 flex-wrap" style={{ borderColor: personInfo(r.person).color, background: 'var(--color-surface)' }}>
                <span className="text-2xl">{r.emoji}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold">{r.name}</span>
                  <span className="block text-xs text-[color:var(--color-text-dim)]">
                    {personInfo(r.person).emoji} {personInfo(r.person).name} · {r.cost} ⭐ · {format(new Date(r.createdAt), "d 'de' MMM", { locale: es })}
                  </span>
                </span>
                {isAdmin ? (
                  <span className="flex gap-2">
                    <button onClick={() => run(() => decide(r, false, me))} className="text-sm font-semibold px-3 py-2 rounded-full" style={{ background: 'var(--color-surface-2)' }}>
                      Ahora no
                    </button>
                    <button onClick={() => run(() => decide(r, true, me))} className="text-sm font-semibold px-3 py-2 rounded-full" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
                      ¡Sí! 👍
                    </button>
                  </span>
                ) : (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'var(--color-star-soft)' }}>⏳ Esperando</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <section>
          <h2 className="text-lg font-bold mb-2" style={{ fontFamily: 'var(--font-heading)' }}>Por disfrutar</h2>
          {pending.length === 0 && <p className="text-sm text-[color:var(--color-text-dim)] italic">Nada pendiente. ¡A por el primer canje!</p>}
          <div className="space-y-2">
            {pending.map((r) => (
              <div key={r.id} className="rounded-2xl border-2 border-dashed px-3 py-2.5 flex items-center gap-3" style={{ borderColor: personInfo(r.person).color, background: 'var(--color-surface)' }}>
                <span className="text-2xl">{r.emoji}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold">{r.name}</span>
                  <span className="block text-xs text-[color:var(--color-text-dim)]">
                    {personInfo(r.person).name} · {r.source === 'chest' ? 'salió en un cofre' : `${r.cost} ⭐`} · {format(new Date(r.createdAt), "d 'de' MMM", { locale: es })}
                  </span>
                </span>
                <button onClick={() => run(() => setEnjoyed(r, true))} className="text-sm font-semibold px-3 py-2 rounded-full" style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
                  ¡Disfrutado!
                </button>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold mb-2" style={{ fontFamily: 'var(--font-heading)' }}>Ya disfrutados</h2>
          {enjoyed.length === 0 && <p className="text-sm text-[color:var(--color-text-dim)] italic">Aquí irán los premios que ya hayáis disfrutado.</p>}
          <div className="space-y-1.5">
            {enjoyed.map((r) => (
              <div key={r.id} className="flex items-center gap-2 text-sm">
                <span>{r.emoji}</span>
                <span className="flex-1">{r.name}</span>
                <span className="text-xs" style={{ color: personInfo(r.person).color }}>{personInfo(r.person).name}</span>
                <button onClick={() => run(() => setEnjoyed(r, false))} className="text-xs underline text-[color:var(--color-text-dim)]" title="Volver a «por disfrutar»">deshacer</button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function RewardEditor({ reward, onSave, onDelete }: { reward: Reward; onSave: (r: Reward) => void; onDelete: () => void }) {
  const [name, setName] = useState(reward.name)
  const [emoji, setEmoji] = useState(reward.emoji)
  const [cost, setCost] = useState(String(reward.cost))
  const changed = name !== reward.name || emoji !== reward.emoji || cost !== String(reward.cost)
  return (
    <div className="rounded-2xl border p-3 flex flex-col gap-2" style={card}>
      <div className="flex gap-2">
        <input aria-label="Emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="w-12 rounded px-2 py-1.5 text-base text-center" style={inputStyle} />
        <input aria-label="Precio en estrellas" type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} className="w-full rounded px-2 py-1.5 text-base" style={inputStyle} />
      </div>
      <input aria-label="Premio" value={name} onChange={(e) => setName(e.target.value)} className="rounded px-2 py-1.5 text-base" style={inputStyle} />
      <div className="flex gap-2">
        <button onClick={onDelete} className="text-xs px-2 py-1.5 rounded-lg" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>Borrar</button>
        <button
          disabled={!changed || !name.trim() || !(Number(cost) > 0)}
          onClick={() => onSave({ ...reward, name: name.trim(), emoji: emoji.trim() || '🎁', cost: Math.round(Number(cost)) })}
          className="flex-1 text-xs font-semibold px-2 py-1.5 rounded-lg disabled:opacity-50"
          style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
        >
          Guardar
        </button>
      </div>
    </div>
  )
}

function NewReward({ onSave }: { onSave: (r: Reward) => void }) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🎁')
  const [cost, setCost] = useState('40')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || !(Number(cost) > 0)) return
        onSave({ id: newId('premio'), name: name.trim(), emoji: emoji.trim() || '🎁', cost: Math.round(Number(cost)), createdAt: new Date().toISOString() })
        setName('')
      }}
      className="rounded-2xl border-2 border-dashed p-3 flex flex-col gap-2"
      style={{ borderColor: 'var(--color-accent)' }}
    >
      <p className="text-xs font-semibold">➕ Premio nuevo</p>
      <div className="flex gap-2">
        <input aria-label="Emoji del premio nuevo" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="w-12 rounded px-2 py-1.5 text-base text-center" style={inputStyle} />
        <input aria-label="Precio del premio nuevo" type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} className="w-full rounded px-2 py-1.5 text-base" style={inputStyle} />
      </div>
      <input aria-label="Nombre del premio nuevo" value={name} onChange={(e) => setName(e.target.value)} placeholder="p. ej. Elijo la música del coche" className="rounded px-2 py-1.5 text-base" style={inputStyle} />
      <button type="submit" className="text-xs font-semibold px-2 py-1.5 rounded-lg" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>Añadir</button>
    </form>
  )
}

/** El tarro común: se llena con todo lo que gana el hogar. */
export function JarCard({ compact = false, onOpen }: { compact?: boolean; onOpen?: () => void }) {
  const { jar, jarAmount, jarDone, saveJar, completeJar } = useStars()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🍣')
  const [target, setTarget] = useState('300')

  const start = (g: { name: string; emoji: string; target: number }) =>
    saveJar({ id: newId('tarro'), ...g, startDate: todayStr(), createdAt: new Date().toISOString(), doneAt: null })

  if (!jar) {
    if (compact)
      return onOpen ? (
        <button onClick={onOpen} className="rounded-3xl p-4 text-white text-left font-bold w-full" style={{ background: 'var(--color-jar)' }}>
          🫙 Elegid una meta para el tarro de casa →
        </button>
      ) : null
    return (
      <div className="rounded-3xl p-4 text-white space-y-2" style={{ background: 'var(--color-jar)' }}>
        <p className="text-sm font-semibold">Tarro de casa 🫙</p>
        <p className="text-sm">{jarDone.length > 0 ? `¡Ya habéis llenado ${jarDone.length}! ¿Cuál es la siguiente meta?` : 'Elegid una meta para hacer juntos.'}</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_JARS.map((s) => (
            <button key={s.name} onClick={() => void start(s)} className="text-xs font-bold px-3 py-2 rounded-full" style={{ background: 'white', color: '#3B2F3A' }}>
              {s.emoji} {s.name} · {s.target} ⭐
            </button>
          ))}
        </div>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim() || !(Number(target) > 0)) return
              void start({ name: name.trim(), emoji: emoji.trim() || '🫙', target: Math.round(Number(target)) })
            }}
            className="flex flex-wrap gap-2"
          >
            <input aria-label="Emoji de la meta" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="w-12 rounded px-2 py-1.5 text-base text-center text-[color:var(--color-text)]" />
            <input aria-label="Meta" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuestra meta" className="flex-1 min-w-32 rounded px-2 py-1.5 text-base text-[color:var(--color-text)]" />
            <input aria-label="Estrellas para llenarlo" type="number" min={1} value={target} onChange={(e) => setTarget(e.target.value)} className="w-20 rounded px-2 py-1.5 text-base text-[color:var(--color-text)]" />
            <button type="submit" className="text-xs font-bold px-3 py-2 rounded-full" style={{ background: 'var(--color-star)', color: '#3B2F3A' }}>Empezar</button>
          </form>
        ) : (
          <button onClick={() => setEditing(true)} className="text-xs underline">O inventad la vuestra</button>
        )}
      </div>
    )
  }

  const pct = Math.min(100, Math.round((jarAmount / jar.target) * 100))
  const full = jarAmount >= jar.target
  const Wrapper = onOpen ? 'button' : 'div'
  return (
    <Wrapper onClick={onOpen} className={`rounded-3xl p-4 text-white flex gap-4 items-center text-left w-full ${compact ? '' : 'min-h-36'}`} style={{ background: 'var(--color-jar)' }}>
      <div className="relative shrink-0 overflow-hidden" style={{ width: compact ? 56 : 72, height: compact ? 72 : 92, border: '3px solid white', borderRadius: '14px 14px 22px 22px', background: 'rgba(255,255,255,.15)' }} aria-hidden="true">
        <div className="absolute inset-x-0 bottom-0 transition-all duration-700" style={{ height: `${pct}%`, background: 'var(--color-star)' }} />
        <div className="absolute inset-x-0 top-1.5 text-center text-xl">{jar.emoji}</div>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold opacity-90">Tarro de casa</p>
        <p className="text-lg font-bold leading-tight" style={{ fontFamily: 'var(--font-heading)' }}>{jar.name}</p>
        <div className="mt-2 h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.25)' }}>
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: 'var(--color-star)' }} />
        </div>
        <p className="mt-1 text-sm font-bold">{Math.min(jarAmount, jar.target)} de {jar.target} ⭐{full ? ' · ¡lleno!' : ` · faltan ${jar.target - jarAmount}`}</p>
        {full && !compact && (
          <button onClick={() => void completeJar()} className="mt-2 text-sm font-bold px-3 py-2 rounded-full" style={{ background: 'var(--color-star)', color: '#3B2F3A' }}>
            🎉 ¡Lo celebramos!
          </button>
        )}
      </div>
    </Wrapper>
  )
}

/** Cofres sorpresa: uno cada 7 días de racha y otro cada 25 tareas. */
export function ChestCard({ person }: { person: PersonId }) {
  const { summaries, openChest } = useStars()
  const s = summaries[person]
  const [opening, setOpening] = useState(false)
  const toNextStreak = STREAK_CHEST_DAYS - (s.streak.current % STREAK_CHEST_DAYS)
  const toNextTasks = TASKS_PER_CHEST - (s.tasksDone % TASKS_PER_CHEST)
  return (
    <div className="rounded-3xl p-4 space-y-2" style={{ background: 'var(--color-star-soft)' }}>
      <p className="text-sm font-semibold">Cofres sorpresa 🎁</p>
      <div className="flex gap-2 flex-wrap text-sm font-bold">
        <span className="px-3 py-1.5 rounded-full bg-white">🔥 {s.streak.current} {s.streak.current === 1 ? 'día' : 'días'} de racha</span>
        <span className="px-3 py-1.5 rounded-full bg-white" title="Un día malo por semana no rompe la racha">{s.streak.wildcardLeft ? '🧊 comodín listo' : '🧊 comodín usado'}</span>
      </div>
      <p className="text-xs text-[color:var(--color-text-dim)]">
        Próximo cofre: en {toNextStreak} {toNextStreak === 1 ? 'día' : 'días'} de racha o en {toNextTasks} {toNextTasks === 1 ? 'tarea' : 'tareas'}.
      </p>
      <button
        disabled={s.chestsAvailable === 0 || opening}
        onClick={async () => {
          setOpening(true)
          try {
            await openChest(person)
          } finally {
            setOpening(false)
          }
        }}
        className="w-full text-sm font-bold px-3 py-2.5 rounded-full disabled:opacity-60"
        style={{ background: s.chestsAvailable > 0 ? 'var(--color-zaira)' : 'white', color: s.chestsAvailable > 0 ? 'white' : 'var(--color-text-dim)' }}
      >
        {s.chestsAvailable > 0 ? `Abrir cofre (${s.chestsAvailable}) ✨` : 'Sin cofres por abrir'}
      </button>
    </div>
  )
}

/** Paso «Premios» de la reunión: lo ganado esta semana, lo que queda por
 * disfrutar y cómo va el tarro. */
export function PremiosMeetingStep() {
  const { summaries, redemptions } = useStars()
  const pending = redemptions.filter((r) => !r.enjoyedAt && !isRejected(r))
  const people: PersonId[] = everyone()
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {people.map((p) => (
          <div key={p} className="rounded-2xl p-3 text-white" style={{ background: personInfo(p).color }}>
            <p className="text-sm font-semibold">{personInfo(p).emoji} {personInfo(p).name}</p>
            <p className="text-2xl font-bold" style={{ fontFamily: 'var(--font-heading)' }}>+{summaries[p].thisWeek} ⭐</p>
            <p className="text-xs opacity-95">esta semana · saldo {summaries[p].balance} · 🔥 {summaries[p].streak.current}</p>
          </div>
        ))}
      </div>
      <JarCard compact />
      <div>
        <p className="text-sm font-semibold mb-1">Por disfrutar</p>
        {pending.length === 0 ? (
          <p className="text-sm text-[color:var(--color-text-dim)] italic">Nada pendiente.</p>
        ) : (
          <ul className="text-sm space-y-1">
            {pending.map((r) => (
              <li key={r.id}>{r.emoji} {r.name} · <span style={{ color: personInfo(r.person).color }}>{personInfo(r.person).name}</span>{isWaiting(r) ? ' · ⏳ falta el sí' : ''}</li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-[color:var(--color-text-dim)]">¿Algún premio nuevo para la tienda o una meta nueva para el tarro? Se cambian en Premios.</p>
    </div>
  )
}

import { addDays, eachDayOfInterval, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { todayStr } from '../context/DataContext'
import { useHome } from '../context/HomeContext'
import { newId } from '../lib/ids'
import { freezerFor, ingredientsFor, norm } from '../lib/menu'
import type { MealKind, MenuDay, Recipe } from '../lib/types'
import { RecipeEditor, ShopTag } from './Recipes'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

function ymd(d: Date) {
  return format(d, 'yyyy-MM-dd')
}

const KIND_INFO: Record<MealKind, { emoji: string; label: string; bg: string }> = {
  cook: { emoji: '🍳', label: 'Cocinar', bg: 'var(--color-meal-cook)' },
  tupper: { emoji: '🥡', label: 'Tupper', bg: 'var(--color-meal-tupper)' },
  free: { emoji: '✏️', label: 'A mano', bg: 'var(--color-meal-free)' },
  out: { emoji: '🍴', label: 'Fuera', bg: 'var(--color-meal-out)' },
}

export function mealText(m: MenuDay | undefined, recipesById: Map<string, Recipe>) {
  if (!m) return null
  if (m.kind === 'cook') {
    const r = m.recipeId ? recipesById.get(m.recipeId) : undefined
    return { emoji: r?.emoji ?? '🍳', text: r?.name ?? 'Receta borrada' }
  }
  if (m.kind === 'tupper') return { emoji: '🥡', text: `Tupper${m.text ? ` de ${m.text}` : ''}` }
  if (m.kind === 'out') return { emoji: '🍴', text: m.text || 'Comemos fuera' }
  return { emoji: '✏️', text: m.text || 'Algo rico' }
}

export function useRecipesById() {
  const { recipes } = useHome()
  return useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])
}

/** Línea pequeña con la comida del día, para Hoy y Semana. */
export function MealLine({ date, big }: { date: string; big?: boolean }) {
  const { menu } = useHome()
  const recipesById = useRecipesById()
  const m = menu.find((x) => x.date === date)
  const t = mealText(m, recipesById)
  if (!t || !m) return null
  return (
    <div className={`flex items-center gap-2 rounded-2xl ${big ? 'px-4 py-3' : 'px-3 py-2'}`} style={{ background: KIND_INFO[m.kind].bg }}>
      <span className={big ? 'text-3xl' : 'text-lg'}>{t.emoji}</span>
      <span className="min-w-0">
        {big && <span className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--color-text-dim)]">Hoy comemos</span>}
        <span className={`block ${big ? 'text-base' : 'text-sm'} font-semibold truncate`}>{t.text}</span>
      </span>
      {m.kind === 'cook' && (recipesById.get(m.recipeId ?? '')?.servings ?? 1) > 1 && (
        <span className="ml-auto text-[11px] font-semibold whitespace-nowrap">🧊 +{(recipesById.get(m.recipeId ?? '')?.servings ?? 1) - 1}</span>
      )}
    </div>
  )
}

/** Elegir qué se come un día: receta (o crear una nueva), tupper, a mano o fuera. */
export function MealPicker({ date, onDone }: { date: string; onDone: () => void }) {
  const { menu, recipes, freezer, setMeal } = useHome()
  const current = menu.find((m) => m.date === date)
  const [kind, setKind] = useState<MealKind>(current?.kind ?? 'cook')
  const [query, setQuery] = useState('')
  const [text, setText] = useState(current?.kind === 'free' || current?.kind === 'out' ? current.text ?? '' : '')
  const [creating, setCreating] = useState(false)
  const tuppers = freezerFor(freezer, date, current?.freezerId)
  const found = recipes.filter((r) => !query.trim() || norm(r.name).includes(norm(query))).sort((a, b) => a.name.localeCompare(b.name))

  const pick = async (meal: Omit<MenuDay, 'id' | 'date'> | null) => {
    await setMeal(date, meal)
    onDone()
  }

  if (creating) {
    return (
      <RecipeEditor
        initialName={query}
        onCancel={() => setCreating(false)}
        onSaved={(r) => void pick({ kind: 'cook', recipeId: r.id, text: null, freezerId: null })}
      />
    )
  }

  return (
    <div className="rounded-2xl border p-3 space-y-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex gap-1.5 flex-wrap" role="tablist" aria-label="Tipo de comida">
        {(Object.keys(KIND_INFO) as MealKind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className="px-3 py-1.5 rounded-full text-xs font-semibold" style={{ background: kind === k ? KIND_INFO[k].bg : 'transparent', border: `1px solid ${kind === k ? 'transparent' : 'var(--color-border)'}` }}>
            {KIND_INFO[k].emoji} {KIND_INFO[k].label}
          </button>
        ))}
      </div>

      {kind === 'cook' && (
        <div className="space-y-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 Buscar en el recetario" aria-label="Buscar receta" className="w-full rounded-xl px-3 py-2 text-sm" style={inputStyle} autoFocus />
          <div className="max-h-56 overflow-y-auto space-y-1">
            {found.map((r) => (
              <button key={r.id} onClick={() => void pick({ kind: 'cook', recipeId: r.id, text: null, freezerId: null })} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-sm" style={{ background: current?.recipeId === r.id ? 'var(--color-meal-cook)' : 'var(--color-surface-2)' }}>
                <span className="text-xl">{r.emoji}</span>
                <span className="flex-1 truncate">{r.name}</span>
                {r.servings > 1 && <span className="text-[11px] text-[color:var(--color-text-dim)]">🥡 da para {r.servings}</span>}
              </button>
            ))}
            {found.length === 0 && <p className="text-xs italic text-[color:var(--color-text-dim)] px-1">{recipes.length === 0 ? 'Aún no hay recetas.' : 'Ninguna receta coincide.'}</p>}
          </div>
          <button onClick={() => setCreating(true)} className="text-xs font-semibold" style={{ color: 'var(--color-accent)' }}>
            ➕ Crear receta nueva{query.trim() ? ` «${query.trim()}»` : ''}
          </button>
        </div>
      )}

      {kind === 'tupper' && (
        <div className="space-y-2">
          {tuppers.length === 0 && <p className="text-xs text-[color:var(--color-text-dim)]">El congelador está vacío para ese día 🧊. Cocina algo que dé para varias comidas o añade tuppers a mano en el congelador.</p>}
          <div className="flex flex-wrap gap-2">
            {tuppers.map((f) => (
              <button key={f.id} onClick={() => void pick({ kind: 'tupper', recipeId: f.recipeId, text: f.name, freezerId: f.id })} className="px-3 py-2 rounded-xl text-sm font-medium" style={{ background: current?.freezerId === f.id ? 'var(--color-meal-tupper)' : 'var(--color-surface-2)' }}>
                {f.emoji} {f.name} <span className="text-[11px] text-[color:var(--color-text-dim)]">×{f.portions}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {(kind === 'free' || kind === 'out') && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void pick({ kind, recipeId: null, text: text.trim() || null, freezerId: null })
          }}
          className="flex gap-2"
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'out' ? 'Comida con la familia, restaurante…' : 'Ensalada, sobras…'} aria-label="Qué se come" className="flex-1 rounded-xl px-3 py-2 text-sm" style={inputStyle} autoFocus />
          <button type="submit" className="px-3 py-2 rounded-xl text-sm font-semibold" style={{ background: 'var(--color-accent)', color: 'white' }}>Poner</button>
        </form>
      )}

      <div className="flex justify-between text-xs">
        {current ? <button onClick={() => void pick(null)} style={{ color: 'var(--color-danger)' }}>🗑️ Quitar la comida</button> : <span />}
        <button onClick={onDone} className="text-[color:var(--color-text-dim)]">Cerrar</button>
      </div>
    </div>
  )
}

/** Menú de un rango de días (comidas). */
export function MenuPlanner({ from, to, collapseAfter }: { from: string; to: string; collapseAfter?: number }) {
  const { menu } = useHome()
  const recipesById = useRecipesById()
  const [editing, setEditing] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const today = todayStr()
  const days = eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).map(ymd)

  return (
    <div className="space-y-1.5">
      {days.map((d, idx) => {
        const m = menu.find((x) => x.date === d)
        const t = mealText(m, recipesById)
        const date = parseISO(d)
        const weekend = date.getDay() === 0 || date.getDay() === 6
        return (
          <div key={d} className={`space-y-1.5 ${collapseAfter && !expanded && idx >= collapseAfter ? 'hidden md:block' : ''}`}>
            <button onClick={() => setEditing(editing === d ? null : d)} aria-expanded={editing === d} className="w-full flex items-center gap-3 rounded-2xl px-3 py-2 text-left border" style={{ background: m ? KIND_INFO[m.kind].bg : 'var(--color-surface)', borderColor: m ? 'transparent' : 'var(--color-border)', borderStyle: m ? 'solid' : 'dashed' }}>
              <span className="w-12 shrink-0 text-center leading-tight">
                <span className="block text-[10px] font-semibold uppercase" style={{ color: d === today ? 'var(--color-accent)' : 'var(--color-text-dim)' }}>{format(date, 'EEE', { locale: es })}</span>
                <span className="block text-lg font-bold" style={{ color: d === today ? 'var(--color-accent)' : undefined }}>{format(date, 'd')}</span>
              </span>
              {t ? (
                <>
                  <span className="text-2xl">{t.emoji}</span>
                  <span className="flex-1 min-w-0 text-sm font-semibold truncate">{t.text}</span>
                  {m?.kind === 'cook' && (recipesById.get(m.recipeId ?? '')?.servings ?? 1) > 1 && <span className="text-[11px] font-semibold whitespace-nowrap">🧊 +{(recipesById.get(m.recipeId ?? '')?.servings ?? 1) - 1}</span>}
                </>
              ) : (
                <span className="flex-1 text-sm text-[color:var(--color-text-dim)]">{weekend ? '➕ ¿Batchcooking? Elige comida' : '➕ Elegir comida'}</span>
              )}
            </button>
            {editing === d && <MealPicker date={d} onDone={() => setEditing(null)} />}
          </div>
        )
      })}
      {collapseAfter && !expanded && days.length > collapseAfter && (
        <button onClick={() => setExpanded(true)} className="md:hidden w-full text-xs font-semibold py-1.5" style={{ color: 'var(--color-accent)' }}>
          Ver {days.length - collapseAfter} días más ↓
        </button>
      )}
    </div>
  )
}

/** El congelador: tuppers disponibles, con + / − y alta manual. */
export function FreezerBox() {
  const { freezer, saveFreezer, deleteFreezer } = useHome()
  const [name, setName] = useState('')
  const [portions, setPortions] = useState(1)
  const items = freezer.filter((f) => f.portions > 0).sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  const empty = freezer.filter((f) => f.portions <= 0 && !f.fromDay)

  return (
    <div className="rounded-2xl border p-3 space-y-2" style={{ background: 'var(--color-freezer)', borderColor: 'var(--color-border)' }}>
      <h3 className="text-sm font-semibold">🧊 Congelador</h3>
      {items.length === 0 && <p className="text-xs text-[color:var(--color-text-dim)]">Vacío. Al cocinar una receta que da para varias comidas, lo que sobra aparece aquí.</p>}
      <ul className="space-y-1">
        {items.map((f) => (
          <li key={f.id} className="flex items-center gap-2 text-sm rounded-xl px-2 py-1" style={{ background: 'var(--color-surface)' }}>
            <span className="text-lg">{f.emoji}</span>
            <span className="flex-1 truncate">{f.name}{f.fromDay ? <span className="text-[10px] text-[color:var(--color-text-dim)]"> · {format(parseISO(f.fromDay), 'd MMM', { locale: es })}</span> : null}</span>
            <button onClick={() => void saveFreezer({ ...f, portions: f.portions - 1 })} aria-label={`Quitar un tupper de ${f.name}`} className="w-7 h-7 rounded-lg" style={{ background: 'var(--color-surface-2)' }}>−</button>
            <span className="w-5 text-center font-semibold">{f.portions}</span>
            <button onClick={() => void saveFreezer({ ...f, portions: f.portions + 1 })} aria-label={`Añadir un tupper de ${f.name}`} className="w-7 h-7 rounded-lg" style={{ background: 'var(--color-surface-2)' }}>+</button>
          </li>
        ))}
      </ul>
      {empty.length > 0 && (
        <button onClick={() => empty.forEach((f) => void deleteFreezer(f.id))} className="text-[11px] underline text-[color:var(--color-text-dim)]">Limpiar los que se acabaron ({empty.length})</button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void saveFreezer({ id: newId('fz'), recipeId: null, name: name.trim(), emoji: '🥡', portions: Math.max(1, portions), fromDay: null, addedAt: new Date().toISOString() })
          setName('')
          setPortions(1)
        }}
        className="flex gap-1.5"
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Añadir tupper a mano" aria-label="Nombre del tupper" className="flex-1 min-w-0 rounded-xl px-2.5 py-1.5 text-xs" style={inputStyle} />
        <input type="number" min={1} value={portions} onChange={(e) => setPortions(Number(e.target.value) || 1)} aria-label="Raciones" className="w-14 rounded-xl px-2 py-1.5 text-xs" style={inputStyle} />
        <button type="submit" disabled={!name.trim()} className="px-2.5 rounded-xl text-xs font-semibold disabled:opacity-50" style={{ background: 'var(--color-accent)', color: 'white' }}>➕</button>
      </form>
    </div>
  )
}

/** «Generar lista»: junta los ingredientes de las recetas del rango, deja
 * quitar lo que ya hay en casa y lo añade a la lista de la compra. */
export function GenerateList({ from, to, onAdded }: { from: string; to: string; onAdded?: () => void }) {
  const { menu, addToShopping } = useHome()
  const recipesById = useRecipesById()
  const [open, setOpen] = useState(false)
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<number | null>(null)
  const days = menu.filter((m) => m.date >= from && m.date <= to)
  const lines = useMemo(() => ingredientsFor(days, recipesById), [days, recipesById])
  const cooking = days.filter((d) => d.kind === 'cook').length
  const chosen = lines.filter((l) => !skip.has(l.key))

  if (!open) {
    return (
      <div className="space-y-1">
        <button onClick={() => { setOpen(true); setAdded(null); setSkip(new Set()) }} disabled={lines.length === 0} className="w-full px-4 py-2.5 rounded-2xl text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--color-accent)', color: 'white' }}>
          🛒 Generar lista de la compra
        </button>
        <p className="text-[11px] text-center text-[color:var(--color-text-dim)]">
          {added !== null ? `✅ ${added} artículos añadidos a la lista` : lines.length === 0 ? 'Pon recetas con ingredientes en el menú para generar la lista.' : `${lines.length} ingredientes de ${cooking} ${cooking === 1 ? 'comida' : 'comidas'} (del ${format(parseISO(from), 'd MMM', { locale: es })} al ${format(parseISO(to), 'd MMM', { locale: es })})`}
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border p-3 space-y-2" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <h3 className="text-sm font-semibold">🛒 ¿Qué hay que comprar?</h3>
      <p className="text-[11px] text-[color:var(--color-text-dim)]">Desmarca lo que ya tenéis en casa.</p>
      <ul className="space-y-1 max-h-72 overflow-y-auto">
        {lines.map((l) => (
          <li key={l.key}>
            <label className="flex items-center gap-2 text-sm px-1 py-1 rounded-lg">
              <input type="checkbox" checked={!skip.has(l.key)} onChange={() => setSkip((s) => { const n = new Set(s); if (n.has(l.key)) n.delete(l.key); else n.add(l.key); return n })} className="w-4 h-4 accent-[color:var(--color-accent)]" />
              <span className={`flex-1 ${skip.has(l.key) ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>
                {l.name}{l.qty ? <span className="text-[color:var(--color-text-dim)]"> · {l.qty}</span> : null}
                <span className="block text-[10px] text-[color:var(--color-text-dim)]">{l.from.join(', ')}</span>
              </span>
              <ShopTag shop={l.shop} />
            </label>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <button onClick={() => setOpen(false)} className="px-3 py-2 text-sm text-[color:var(--color-text-dim)]">Cancelar</button>
        <button
          disabled={chosen.length === 0}
          onClick={async () => {
            await addToShopping(chosen)
            setAdded(chosen.length)
            setOpen(false)
            onAdded?.()
          }}
          className="px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50"
          style={{ background: 'var(--color-accent)', color: 'white' }}
        >
          Añadir {chosen.length} a la lista
        </button>
      </div>
    </div>
  )
}

/** Rango por defecto del menú en Compra: desde hoy, 14 días. */
export function defaultMenuRange(offsetWeeks = 0) {
  const start = addDays(parseISO(todayStr()), offsetWeeks * 7)
  return { from: ymd(start), to: ymd(addDays(start, 13)) }
}

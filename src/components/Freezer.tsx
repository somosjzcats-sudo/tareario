import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { todayStr } from '../context/DataContext'
import { useHome } from '../context/HomeContext'
import { newId } from '../lib/ids'
import { FOOD_EMOJI_GROUPS, GENERIC_FOOD_EMOJIS, categoryOf, guessCategory, findInFreezer, foodEmoji, freezerIngredients, guessFoodEmoji, norm, shopMemory } from '../lib/menu'
import { DRAWERS, FOOD_CATEGORIES, drawerName, type DrawerFill, type DrawerId, type FoodCategory, type FreezerItem, type FreezerKind } from '../lib/types'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const BASE_UNITS = ['bolsas', 'raciones', 'paquetes', 'filetes', 'unidades']
const KIND_INFO: Record<FreezerKind, { emoji: string; label: string; plural: string; bg: string }> = {
  tupper: { emoji: '🥡', label: 'Tupper de comida', plural: 'Tuppers', bg: 'var(--color-meal-tupper)' },
  ingredient: { emoji: '🥩', label: 'Ingrediente', plural: 'Ingredientes', bg: 'var(--color-meal-cook)' },
}

export const kindOf = (f: FreezerItem): FreezerKind => f.kind ?? 'tupper'

function ageLabel(f: FreezerItem, today: string) {
  const since = f.frozenOn ?? f.fromDay ?? f.addedAt.slice(0, 10)
  const days = differenceInCalendarDays(parseISO(today), parseISO(since))
  if (days < 0) return { text: `se cocina el ${format(parseISO(since), 'd MMM', { locale: es })}`, old: false }
  if (days === 0) return { text: 'de hoy', old: false }
  if (days < 7) return { text: `hace ${days} ${days === 1 ? 'día' : 'días'}`, old: false }
  if (days < 60) return { text: `hace ${Math.round(days / 7)} sem`, old: false }
  return { text: `hace ${Math.round(days / 30)} meses`, old: days > 90 }
}

function qtyLabel(f: FreezerItem) {
  const unit = f.unit?.trim() || (kindOf(f) === 'tupper' ? (f.portions === 1 ? 'tupper' : 'tuppers') : '')
  return `${f.portions}${unit ? ' ' + unit : ''}`
}

/** Selector de cajón con la forma del congelador: 2 columnas × 3 filas. */
function DrawerPicker({ value, onChange }: { value: DrawerId | null; onChange: (d: DrawerId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 max-w-xs" role="radiogroup" aria-label="Cajón">
      {DRAWERS.map((d) => (
        <button
          type="button"
          key={d.id}
          role="radio"
          aria-checked={value === d.id}
          onClick={() => onChange(d.id)}
          className="px-2 py-2 rounded-xl text-xs font-semibold"
          style={{ background: value === d.id ? 'var(--color-jef)' : 'var(--color-freezer)', color: value === d.id ? 'var(--color-on-accent)' : 'var(--color-text)', border: '1px solid var(--color-border)' }}
        >
          {d.short}
        </button>
      ))}
    </div>
  )
}

/** Formulario para meter algo en el congelador (o editarlo). */
function FreezerForm({ item, defaultDrawer, onDone }: { item?: FreezerItem; defaultDrawer: DrawerId | null; onDone: () => void }) {
  const { saveFreezer, recipes, shopping, freezer } = useHome()
  const [name, setName] = useState(item?.name ?? '')
  const [emoji, setEmoji] = useState(item && !GENERIC_FOOD_EMOJIS.includes(item.emoji) ? item.emoji : '')
  const [picking, setPicking] = useState(false)
  const [kind, setKind] = useState<FreezerKind>(item ? kindOf(item) : 'tupper')
  const [qty, setQty] = useState(item?.portions ?? 1)
  const [unit, setUnit] = useState(item?.unit ?? '')
  // Unidades: las de siempre más las que ya se han usado; crece sola.
  const units = useMemo(() => {
    const seen = new Map<string, string>()
    for (const u of [...BASE_UNITS, ...freezer.map((f) => f.unit ?? '')]) if (u.trim()) seen.set(norm(u), u.trim())
    return [...seen.values()]
  }, [freezer])
  const [customUnit, setCustomUnit] = useState(false)
  const [category, setCategory] = useState<FoodCategory | null>(item?.category ?? null)
  const shownCategory = category ?? guessCategory(name)
  const [drawer, setDrawer] = useState<DrawerId | null>(item?.drawer ?? defaultDrawer)
  const [frozenOn, setFrozenOn] = useState(item?.frozenOn ?? item?.fromDay ?? todayStr())
  const [note, setNote] = useState(item?.note ?? '')
  const [saved, setSaved] = useState<string | null>(null)
  const suggestions = useMemo(() => {
    const list = kind === 'tupper' ? recipes.map((r) => r.name) : [...shopMemory(recipes, shopping).keys(), ...recipes.flatMap((r) => r.ingredients.map((i) => i.name))]
    return [...new Set(list.map((x) => x.trim()).filter(Boolean))]
  }, [kind, recipes, shopping])
  const matchedRecipe = kind === 'tupper' ? recipes.find((r) => norm(r.name) === norm(name)) : undefined
  const shownEmoji = emoji || matchedRecipe?.emoji || guessFoodEmoji(name, kind === 'tupper' ? '🥡' : '🧊')

  async function save(another: boolean) {
    if (!name.trim()) return
    const recipe = recipes.find((r) => norm(r.name) === norm(name))
    await saveFreezer({
      id: item?.id ?? newId('fz'),
      recipeId: item?.recipeId ?? (kind === 'tupper' ? recipe?.id ?? null : null),
      name: name.trim(),
      emoji: emoji || (kind === 'tupper' && recipe ? recipe.emoji : shownEmoji),
      portions: Math.max(0, qty),
      fromDay: item?.fromDay ?? null,
      addedAt: item?.addedAt ?? new Date().toISOString(),
      kind,
      drawer,
      unit: unit.trim() || null,
      frozenOn: frozenOn || null,
      note: note.trim() || null,
      category: kind === 'ingredient' ? shownCategory : null,
    })
    if (another) {
      setSaved(name.trim())
      setName('')
      setEmoji('')
      setPicking(false)
      setCustomUnit(false)
      setCategory(null)
      setUnit('')
      setQty(1)
      setNote('')
    } else onDone()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save(false)
      }}
      className="rounded-2xl border p-4 space-y-3"
      style={{ background: 'var(--color-surface)', borderColor: 'var(--color-jef)' }}
    >
      <div className="flex gap-1.5" role="radiogroup" aria-label="Qué es">
        {(Object.keys(KIND_INFO) as FreezerKind[]).map((k) => (
          <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className="flex-1 px-3 py-2 rounded-xl text-sm font-semibold" style={{ background: kind === k ? KIND_INFO[k].bg : 'transparent', border: `1px solid ${kind === k ? 'transparent' : 'var(--color-border)'}` }}>
            {KIND_INFO[k].emoji} {KIND_INFO[k].label}
          </button>
        ))}
      </div>

      <label className="block text-xs font-medium space-y-1">
        <span>Qué es</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPicking((p) => !p)} aria-expanded={picking} aria-label="Elegir emoji" title="Elegir emoji" className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-2xl relative" style={{ background: 'var(--color-freezer)', outline: picking ? '2px solid var(--color-jef)' : 'none' }}>
            {shownEmoji}
            <span className="absolute -bottom-1 -right-1 text-[10px] rounded-full w-4 h-4 flex items-center justify-center" style={{ background: 'var(--color-surface)' }}>✏️</span>
          </button>
          <input list="freezer-suggest" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'tupper' ? 'Lentejas, albóndigas…' : 'Pechugas de pollo, guisantes…'} className="flex-1 min-w-0 rounded-xl px-3 py-2 text-base" style={inputStyle} autoFocus={!item} />
        </div>
        {picking && (
          <div className="rounded-xl p-2 space-y-1.5 mt-1" style={{ background: 'var(--color-freezer)' }}>
            {FOOD_EMOJI_GROUPS.map((g) => (
              <div key={g.label}>
                <p className="text-[10px] font-semibold text-[color:var(--color-text-dim)] mb-0.5">{g.label}</p>
                <div className="flex flex-wrap gap-0.5">
                  {g.emojis.map((em) => (
                    <button type="button" key={em} onClick={() => { setEmoji(em); setPicking(false) }} aria-pressed={shownEmoji === em} className="w-9 h-9 rounded-lg text-xl" style={{ background: shownEmoji === em ? 'var(--color-surface)' : 'transparent' }}>{em}</button>
                  ))}
                </div>
              </div>
            ))}
            {emoji && <button type="button" onClick={() => { setEmoji(''); setPicking(false) }} className="text-[11px] underline text-[color:var(--color-text-dim)]">Que lo elija solo según el nombre</button>}
          </div>
        )}
        <datalist id="freezer-suggest">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
      </label>

      {kind === 'ingredient' && (
        <div className="text-xs font-medium space-y-1">
          <span className="block">Tipo {category === null && name.trim() ? <span className="font-normal text-[color:var(--color-text-dim)]">(lo he adivinado, cámbialo si no es)</span> : null}</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de ingrediente">
            {FOOD_CATEGORIES.map((c) => (
              <button type="button" key={c.id} role="radio" aria-checked={shownCategory === c.id} onClick={() => setCategory(c.id)} className="px-2.5 py-1.5 rounded-full text-xs font-semibold" style={{ background: shownCategory === c.id ? 'var(--color-meal-cook)' : 'transparent', border: `1px solid ${shownCategory === c.id ? 'var(--color-warn)' : 'var(--color-border)'}` }}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-end">
        <div className="text-xs font-medium space-y-1">
          <span className="block">Cantidad</span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setQty((q) => Math.max(0, q - 1))} aria-label="Uno menos" className="w-10 h-10 rounded-xl text-lg font-bold" style={{ background: 'var(--color-surface-2)' }}>−</button>
            <input type="number" min={0} value={qty} onChange={(e) => setQty(Number(e.target.value) || 0)} aria-label="Cantidad" className="w-14 h-10 rounded-xl text-center text-base font-semibold" style={inputStyle} />
            <button type="button" onClick={() => setQty((q) => q + 1)} aria-label="Uno más" className="w-10 h-10 rounded-xl text-lg font-bold" style={{ background: 'var(--color-surface-2)' }}>+</button>
          </div>
        </div>
        <div className="text-xs font-medium space-y-1 flex-1 min-w-[7rem]">
          <span className="block">Unidad</span>
          {customUnit ? (
            <span className="flex gap-1">
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="p.ej. tarrinas" aria-label="Unidad nueva" className="flex-1 min-w-0 h-10 rounded-xl px-3 text-sm" style={inputStyle} autoFocus />
              <button type="button" onClick={() => { setCustomUnit(false); if (!unit.trim()) setUnit('') }} className="px-2 h-10 rounded-xl text-xs" style={{ background: 'var(--color-surface-2)' }} aria-label="Volver a la lista">✓</button>
            </span>
          ) : (
            <select
              value={units.some((u) => u === unit) ? unit : ''}
              onChange={(e) => {
                if (e.target.value === '__new') { setUnit(''); setCustomUnit(true) } else setUnit(e.target.value)
              }}
              aria-label="Unidad"
              className="w-full h-10 rounded-xl px-2 text-sm"
              style={inputStyle}
            >
              <option value="">Ninguna</option>
              {units.map((u) => <option key={u} value={u}>{u}</option>)}
              <option value="__new">➕ Otra…</option>
            </select>
          )}
        </div>
        <label className="text-xs font-medium space-y-1">
          <span className="block">Congelado el</span>
          <input type="date" value={frozenOn} onChange={(e) => setFrozenOn(e.target.value)} className="h-10 rounded-xl px-2 text-sm" style={inputStyle} />
        </label>
      </div>

      <div className="text-xs font-medium space-y-1">
        <span className="block">¿En qué cajón?</span>
        <DrawerPicker value={drawer} onChange={setDrawer} />
      </div>

      <label className="block text-xs font-medium space-y-1">
        <span>Nota (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="sin sal, para 2, del cumple…" className="w-full rounded-xl px-3 py-2 text-sm" style={inputStyle} />
      </label>

      {saved && <p className="text-xs" style={{ color: 'var(--color-accent)' }}>✅ {saved} guardado. ¿Qué más metes?</p>}
      <div className="flex flex-wrap gap-2 justify-end">
        <button type="button" onClick={onDone} className="px-3 py-2 rounded-xl text-sm" style={{ color: 'var(--color-text-dim)' }}>{saved ? 'Ya está' : 'Cancelar'}</button>
        {!item && <button type="button" disabled={!name.trim()} onClick={() => void save(true)} className="px-3 py-2 rounded-xl text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--color-surface-2)' }}>Guardar y meter otro</button>}
        <button type="submit" disabled={!name.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--color-jef)', color: 'var(--color-on-accent)' }}>{item ? 'Guardar cambios' : 'Guardar'}</button>
      </div>
    </form>
  )
}

/** Una cosa del congelador: − / + grandes y, al tocarla, editar, moverla de cajón o pasarla a la compra. */
function FreezerRow({ item, showDrawer }: { item: FreezerItem; showDrawer?: boolean }) {
  const { saveFreezer, deleteFreezer, addToShopping, shopping, recipes } = useHome()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [added, setAdded] = useState(false)
  const today = todayStr()
  const age = ageLabel(item, today)
  const empty = item.portions <= 0
  const inList = shopping.some((s) => !s.bought && norm(s.name) === norm(item.name))
  const shop = shopMemory(recipes, shopping).get(norm(item.name)) ?? ''

  if (editing) return <FreezerForm item={item} defaultDrawer={item.drawer ?? null} onDone={() => setEditing(false)} />

  return (
    <li className="rounded-2xl border" style={{ background: empty ? 'var(--color-surface-2)' : 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex items-center gap-2.5 p-2.5">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-2.5 text-left">
          <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-2xl" style={{ background: KIND_INFO[kindOf(item)].bg, opacity: empty ? 0.5 : 1 }}>{foodEmoji(item.name, item.emoji)}</span>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold truncate ${empty ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>{item.name}</span>
            <span className="block text-[11px] text-[color:var(--color-text-dim)] truncate">
              {empty ? '¡Se acabó!' : qtyLabel(item)}
              {showDrawer && <> · 🧊 {drawerName(item.drawer, true)}</>}
              {' · '}
              <span style={{ color: age.old ? 'var(--color-danger)' : undefined }}>{age.old ? '⚠️ ' : ''}{age.text}</span>
              {item.note ? ` · ${item.note}` : ''}
            </span>
          </span>
        </button>
        <button onClick={() => void saveFreezer({ ...item, portions: Math.max(0, item.portions - 1) })} disabled={empty} aria-label={`Sacar uno de ${item.name}`} className="w-10 h-10 shrink-0 rounded-xl text-lg font-bold disabled:opacity-40" style={{ background: 'var(--color-surface-2)' }}>−</button>
        <span className="w-6 text-center font-bold text-base">{item.portions}</span>
        <button onClick={() => void saveFreezer({ ...item, portions: item.portions + 1 })} aria-label={`Meter uno más de ${item.name}`} className="w-10 h-10 shrink-0 rounded-xl text-lg font-bold" style={{ background: 'var(--color-freezer)' }}>+</button>
      </div>
      {(open || empty) && (
        <div className="px-3 pb-3 pt-1 space-y-2.5">
          {open && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-[color:var(--color-text-dim)]">Mover a otro cajón</p>
              <DrawerPicker value={item.drawer ?? null} onChange={(d) => void saveFreezer({ ...item, drawer: d })} />
            </div>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            {kindOf(item) === 'ingredient' && (
              <button
                disabled={inList || added}
                onClick={async () => {
                  await addToShopping([{ key: norm(item.name), name: item.name, qty: null, shop, from: ['congelador'] }])
                  setAdded(true)
                }}
                className="px-3 py-2 rounded-xl font-semibold disabled:opacity-60"
                style={{ background: 'var(--color-accent-soft)' }}
              >
                {inList || added ? '✅ Ya está en la compra' : '🛒 Añadir a la compra'}
              </button>
            )}
            {open && <button onClick={() => setEditing(true)} className="px-3 py-2 rounded-xl font-semibold" style={{ background: 'var(--color-surface-2)' }}>✏️ Editar</button>}
            <button onClick={() => void deleteFreezer(item.id)} className="px-3 py-2 rounded-xl font-semibold" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
              {empty ? '🗑️ Quitar de la lista' : '🗑️ Ya no está'}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

function fillColor(fill: number) {
  return fill >= 85 ? 'var(--color-danger)' : fill >= 60 ? 'var(--color-warn)' : 'var(--color-accent)'
}

function FillBar({ fill }: { fill: number | undefined }) {
  if (fill === undefined) return null
  return (
    <span className="flex items-center gap-1.5 w-full" title={`Lleno al ${fill} %`}>
      <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(59,47,58,0.08)' }}>
        <span className="block h-full rounded-full" style={{ width: `${fill}%`, background: fillColor(fill) }} />
      </span>
      <span className="text-[10px] font-bold" style={{ color: fillColor(fill) }}>{fill}%</span>
    </span>
  )
}

/** Cómo de lleno está un cajón, a ojo: botones rápidos y una barra para afinar. */
function DrawerFillEditor({ drawer, fill, onChange }: { drawer: DrawerId; fill: number | undefined; onChange: (f: DrawerFill) => void }) {
  const [draft, setDraft] = useState<number | null>(null)
  const value = draft ?? fill ?? 0
  const set = (n: number) => {
    setDraft(null)
    onChange({ id: drawer, fill: n, updatedAt: new Date().toISOString() })
  }
  return (
    <div className="rounded-2xl border p-3 space-y-2" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold">📏 ¿Cómo de lleno está?</p>
        <span className="text-sm font-bold" style={{ color: fillColor(value) }}>{fill === undefined && draft === null ? 'sin medir' : `${value}%`}</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={() => draft !== null && set(draft)}
        onKeyUp={() => draft !== null && set(draft)}
        onBlur={() => draft !== null && set(draft)}
        aria-label={`Lleno del cajón ${drawerName(drawer)}`}
        className="w-full"
        style={{ accentColor: fillColor(value) }}
      />
      <div className="flex gap-1.5" role="group" aria-label="Llenado rápido">
        {[0, 25, 50, 75, 100].map((n) => (
          <button key={n} onClick={() => set(n)} aria-pressed={fill === n} className="flex-1 py-1.5 rounded-xl text-xs font-semibold" style={{ background: fill === n ? fillColor(n) : 'var(--color-surface-2)', color: fill === n ? 'var(--color-on-accent)' : 'var(--color-text)' }}>
            {n === 0 ? 'Vacío' : n === 100 ? 'Lleno' : `${n}%`}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Inventario del congelador por cajones. */
export default function FreezerView() {
  const { freezer, recipes, drawerFills, saveDrawerFill } = useHome()
  const fillOf = (d: DrawerId) => drawerFills.find((x) => x.id === d)?.fill
  const [drawer, setDrawer] = useState<DrawerId | 'all'>('all')
  const [filter, setFilter] = useState<'all' | FreezerKind>('all')
  const [cat, setCat] = useState<FoodCategory | null>(null)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  const visible = freezer.filter(
    (f) =>
      (filter === 'all' || kindOf(f) === filter) &&
      (!cat || (kindOf(f) === 'ingredient' && categoryOf(f) === cat)) &&
      (!query.trim() || norm(f.name).includes(norm(query)) || norm(f.note ?? '').includes(norm(query))) &&
      (f.portions > 0 || !f.fromDay),
  )
  const inDrawer = (d: DrawerId | null) => visible.filter((f) => (f.drawer ?? null) === d)
  const unplaced = freezer.filter((f) => !f.drawer && f.portions > 0)
  const shownList = (drawer === 'all' ? visible : inDrawer(drawer)).sort((a, b) => Number(a.portions <= 0) - Number(b.portions <= 0) || a.name.localeCompare(b.name))
  const tuppers = freezer.filter((f) => kindOf(f) === 'tupper').reduce((s, f) => s + Math.max(0, f.portions), 0)
  const ingredients = freezer.filter((f) => kindOf(f) === 'ingredient' && f.portions > 0).length

  // Recetas que se pueden hacer con lo que hay congelado.
  const ideas = useMemo(() => {
    const ings = freezerIngredients(freezer)
    if (ings.size === 0) return []
    return recipes
      .map((r) => ({ r, uses: [...new Set(r.ingredients.flatMap((i) => findInFreezer(i.name, ings).map((f) => f.name)))] }))
      .filter((x) => x.uses.length > 0)
      .sort((a, b) => b.uses.length - a.uses.length)
      .slice(0, 6)
  }, [freezer, recipes])

  return (
    <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6 md:items-start space-y-4 md:space-y-0">
      <section className="space-y-3 md:sticky md:top-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-[color:var(--color-text-dim)]">🥡 {tuppers} {tuppers === 1 ? 'tupper' : 'tuppers'} · 🥩 {ingredients} {ingredients === 1 ? 'ingrediente' : 'ingredientes'}</p>
          <button onClick={() => setAdding(true)} className="px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background: 'var(--color-jef)', color: 'var(--color-on-accent)' }}>➕ Meter algo</button>
        </div>

        {/* El congelador: dos columnas de tres cajones, como el de verdad. */}
        <div className="rounded-3xl p-2.5 space-y-2" style={{ background: 'linear-gradient(180deg, #EEF6FF, #E1EDFC)', border: '2px solid #CFE0F7' }}>
          <button onClick={() => setDrawer('all')} aria-pressed={drawer === 'all'} className="w-full rounded-xl py-1.5 text-xs font-semibold" style={{ background: drawer === 'all' ? 'var(--color-jef)' : 'rgba(255,255,255,0.7)', color: drawer === 'all' ? 'var(--color-on-accent)' : 'var(--color-text)' }}>
            🧊 Todo el congelador{drawerFills.length > 0 ? ` · al ${Math.round(DRAWERS.reduce((t, d) => t + (fillOf(d.id) ?? 0), 0) / DRAWERS.length)}%` : ''}
          </button>
          <div className="grid grid-cols-2 gap-2">
            {DRAWERS.map((d) => {
              const items = freezer.filter((f) => f.drawer === d.id && f.portions > 0)
              const active = drawer === d.id
              return (
                <button
                  key={d.id}
                  onClick={() => setDrawer(active ? 'all' : d.id)}
                  aria-pressed={active}
                  className="rounded-2xl p-2.5 text-left min-h-[84px] flex flex-col gap-1"
                  style={{ background: active ? 'white' : 'rgba(255,255,255,0.6)', outline: active ? '2.5px solid var(--color-jef)' : 'none', boxShadow: '0 2px 0 #CFE0F7 inset' }}
                >
                  <span className="flex items-center justify-between w-full">
                    <span className="text-xs font-bold">{d.name}</span>
                    <span className="text-[11px] font-semibold text-[color:var(--color-text-dim)]">{items.length}</span>
                  </span>
                  <FillBar fill={fillOf(d.id)} />
                  <span className="text-lg leading-tight tracking-tight">{items.length === 0 ? <span className="text-[11px] text-[color:var(--color-text-dim)]">vacío</span> : items.slice(0, 7).map((f) => foodEmoji(f.name, f.emoji)).join('')}{items.length > 7 ? '…' : ''}</span>
                </button>
              )
            })}
          </div>
        </div>

        {unplaced.length > 0 && (
          <p className="text-xs rounded-xl px-3 py-2" style={{ background: 'var(--color-meal-cook)' }}>
            📦 {unplaced.length === 1 ? 'Hay 1 cosa sin cajón' : `Hay ${unplaced.length} cosas sin cajón`} (de batchcooking del menú). Ábrela abajo y elige dónde va.
          </p>
        )}

        {ideas.length > 0 && (
          <div className="rounded-2xl border p-3 space-y-1.5" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <h3 className="text-sm font-semibold">💡 Recetas con lo que hay</h3>
            {ideas.map(({ r, uses }) => (
              <p key={r.id} className="text-xs">{r.emoji} <strong>{r.name}</strong> <span className="text-[color:var(--color-text-dim)]">· usa {uses.join(', ')}</span></p>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        {drawer !== 'all' && <DrawerFillEditor key={drawer} drawer={drawer} fill={fillOf(drawer)} onChange={(f) => void saveDrawerFill(f)} />}
        {adding && <FreezerForm defaultDrawer={drawer === 'all' ? null : drawer} onDone={() => setAdding(false)} />}
        <div className="flex gap-2 flex-wrap">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 ¿Queda pollo?" aria-label="Buscar en el congelador" className="flex-1 min-w-[10rem] rounded-xl px-3 py-2 text-sm" style={inputStyle} />
          <div className="flex gap-1" role="group" aria-label="Filtrar">
            {(['all', 'tupper', 'ingredient'] as const).map((k) => (
              <button key={k} onClick={() => { setFilter(k); if (k === 'tupper') setCat(null) }} aria-pressed={filter === k} className="px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: filter === k ? 'var(--color-text)' : 'var(--color-surface)', color: filter === k ? 'var(--color-bg)' : 'var(--color-text)', border: '1px solid var(--color-border)' }}>
                {k === 'all' ? 'Todo' : `${KIND_INFO[k].emoji} ${KIND_INFO[k].plural}`}
              </button>
            ))}
          </div>
        </div>
        {filter !== 'tupper' && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Tipo de ingrediente">
            {FOOD_CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCat(cat === c.id ? null : c.id)} aria-pressed={cat === c.id} className="shrink-0 px-2.5 py-1.5 rounded-full text-xs font-semibold" style={{ background: cat === c.id ? 'var(--color-meal-cook)' : 'var(--color-surface)', border: `1px solid ${cat === c.id ? 'var(--color-warn)' : 'var(--color-border)'}` }}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        )}
        <h2 className="text-sm font-semibold uppercase tracking-wide">{drawer === 'all' ? '🧊 Todo el congelador' : `🧊 ${drawerName(drawer)}`}</h2>
        {shownList.length === 0 && (
          <div className="rounded-2xl border border-dashed p-6 text-center space-y-1" style={{ borderColor: 'var(--color-border)' }}>
            <p className="text-3xl">🧊</p>
            <p className="text-sm font-semibold">{query ? `No hay «${query}»` : 'Aquí no hay nada'}</p>
            <p className="text-xs text-[color:var(--color-text-dim)]">Pulsa «Meter algo» para apuntar lo que guardas.</p>
          </div>
        )}
        {drawer === 'all' && !query ? (
          [...DRAWERS.map((d) => ({ id: d.id as DrawerId | null, name: d.name })), { id: null, name: 'Sin colocar' }].map(({ id, name }) => {
            const list = shownList.filter((f) => (f.drawer ?? null) === id)
            if (list.length === 0) return null
            return (
              <div key={name} className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[color:var(--color-text-dim)]">{id ? '🗄️' : '📦'} {name}</h3>
                <ul className="space-y-1.5">{list.map((f) => <FreezerRow key={f.id} item={f} />)}</ul>
              </div>
            )
          })
        ) : (
          <ul className="space-y-1.5">{shownList.map((f) => <FreezerRow key={f.id} item={f} showDrawer={drawer === 'all'} />)}</ul>
        )}
      </section>
    </div>
  )
}

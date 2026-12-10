import { useMemo, useState } from 'react'
import { useHome } from '../context/HomeContext'
import { knownShops, norm, shopColor, shopEmoji, shopLabel, shopMemory } from '../lib/menu'
import { newId } from '../lib/ids'
import { defaultMenuRange, FreezerBox, GenerateList, MenuPlanner } from './Menu'
import { RecipesView } from './Recipes'
import FreezerView from './Freezer'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

/** Lista de la compra con check de comprado y filtro por súper. */
export function ShoppingList() {
  const { shopping, recipes, saveShopping, deleteShopping } = useHome()
  const [filter, setFilter] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [shop, setShop] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const shops = useMemo(() => knownShops(recipes, shopping), [recipes, shopping])
  const memory = useMemo(() => shopMemory(recipes, shopping), [recipes, shopping])

  const inList = useMemo(() => [...new Set(shopping.map((s) => shopLabel(s.shop)))].sort(), [shopping])
  const visible = shopping.filter((s) => !filter || shopLabel(s.shop) === filter)
  const groups = useMemo(() => {
    const g = new Map<string, typeof visible>()
    for (const s of [...visible].sort((a, b) => Number(a.bought) - Number(b.bought) || a.name.localeCompare(b.name))) {
      const k = shopLabel(s.shop)
      if (!g.has(k)) g.set(k, [])
      g.get(k)!.push(s)
    }
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [visible])
  const pending = shopping.filter((s) => !s.bought).length
  const bought = shopping.filter((s) => s.bought)

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void saveShopping({ id: newId('c'), name: name.trim(), qty: qty.trim() || null, shop: shop.trim() || (filter && filter !== 'Sin súper' ? filter : ''), bought: false, from: [], addedAt: new Date().toISOString() })
          setName('')
          setQty('')
          setShop('')
        }}
        className="grid grid-cols-[1fr_5rem] md:grid-cols-[1fr_5rem_8rem_auto] gap-1.5"
      >
        <datalist id="shops-list-buy">{shops.map((s) => <option key={s} value={s} />)}</datalist>
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => !shop && memory.get(norm(name)) && setShop(memory.get(norm(name))!)} placeholder="➕ Añadir algo a la lista" aria-label="Artículo" className="rounded-xl px-3 py-2 text-sm min-w-0" style={inputStyle} />
        <input value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Cant." aria-label="Cantidad" className="rounded-xl px-2.5 py-2 text-sm min-w-0" style={inputStyle} />
        <input value={shop} onChange={(e) => setShop(e.target.value)} list="shops-list-buy" placeholder="Súper" aria-label="Súper" className="rounded-xl px-2.5 py-2 text-sm min-w-0" style={inputStyle} />
        <button type="submit" disabled={!name.trim()} className="px-3 py-2 rounded-xl text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--color-accent)', color: 'white' }}>Añadir</button>
      </form>

      {inList.length > 1 && (
        <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Filtrar por súper">
          <button onClick={() => setFilter(null)} aria-pressed={!filter} className="px-3 py-1 rounded-full text-xs font-semibold" style={{ background: !filter ? 'var(--color-text)' : 'var(--color-surface)', color: !filter ? 'var(--color-bg)' : 'var(--color-text)', border: '1px solid var(--color-border)' }}>
            Todo · {pending}
          </button>
          {inList.map((s) => (
            <button key={s} onClick={() => setFilter(filter === s ? null : s)} aria-pressed={filter === s} className="px-3 py-1 rounded-full text-xs font-semibold" style={{ background: shopColor(s === 'Sin súper' ? '' : s), outline: filter === s ? '2px solid var(--color-text)' : 'none' }}>
              {shopEmoji(s === 'Sin súper' ? '' : s)} {s} · {shopping.filter((x) => !x.bought && shopLabel(x.shop) === s).length}
            </button>
          ))}
        </div>
      )}

      {shopping.length === 0 && (
        <div className="rounded-2xl border border-dashed p-6 text-center space-y-1" style={{ borderColor: 'var(--color-border)' }}>
          <p className="text-3xl">🛒</p>
          <p className="text-sm font-semibold">La lista está vacía</p>
          <p className="text-xs text-[color:var(--color-text-dim)]">Genérala desde el menú o añade cosas a mano.</p>
        </div>
      )}

      {groups.map(([s, items]) => (
        <section key={s} className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}>
          <h3 className="px-3 py-2 text-sm font-semibold" style={{ background: shopColor(s === 'Sin súper' ? '' : s) }}>
            {shopEmoji(s === 'Sin súper' ? '' : s)} {s} <span className="font-normal text-[color:var(--color-text-dim)]">· {items.filter((i) => !i.bought).length} por comprar</span>
          </h3>
          <ul>
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-2.5 px-3 py-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                <button onClick={() => void saveShopping({ ...i, bought: !i.bought })} aria-pressed={i.bought} aria-label={i.bought ? `Desmarcar ${i.name}` : `Marcar ${i.name} como comprado`} className="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-xs" style={{ border: '2px solid var(--color-accent)', background: i.bought ? 'var(--color-accent)' : 'transparent', color: 'white' }}>
                  {i.bought ? '✓' : ''}
                </button>
                <span className={`flex-1 min-w-0 text-sm ${i.bought ? 'line-through text-[color:var(--color-text-dim)]' : ''}`}>
                  {i.name}{i.qty ? <span className="text-[color:var(--color-text-dim)]"> · {i.qty}</span> : null}
                  {i.from.length > 0 && <span className="block text-[10px] text-[color:var(--color-text-dim)] truncate">para {i.from.join(', ')}</span>}
                </span>
                <button onClick={() => void deleteShopping(i.id)} aria-label={`Quitar ${i.name}`} className="w-7 h-7 rounded-lg text-xs text-[color:var(--color-text-dim)]">✕</button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {bought.length > 0 && (
        <div className="flex justify-end gap-2 text-xs">
          {confirmClear ? (
            <>
              <span className="text-[color:var(--color-text-dim)]">¿Quitar {bought.length} comprados?</span>
              <button onClick={() => setConfirmClear(false)}>No</button>
              <button onClick={() => { bought.forEach((b) => void deleteShopping(b.id)); setConfirmClear(false) }} className="font-semibold" style={{ color: 'var(--color-danger)' }}>Quitar comprados</button>
            </>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="underline text-[color:var(--color-text-dim)]">🧹 Quitar lo comprado ({bought.length})</button>
          )}
        </div>
      )}
    </div>
  )
}

export type CocinaSub = 'menu' | 'recetas' | 'congelador' | 'lista'
export const COCINA_SUBS: { id: CocinaSub; emoji: string; label: string }[] = [
  { id: 'menu', emoji: '🍽️', label: 'Menú' },
  { id: 'recetas', emoji: '📖', label: 'Recetas' },
  { id: 'congelador', emoji: '🧊', label: 'Congelador' },
  { id: 'lista', emoji: '🛒', label: 'Lista' },
]

/** Pestaña Cocina: menú, recetario, congelador y lista de la compra. */
export default function CompraView({ sub, onSub }: { sub: CocinaSub; onSub: (s: CocinaSub) => void }) {
  const setSub = onSub
  const { shopping } = useHome()
  const pending = shopping.filter((s) => !s.bought).length
  const [offset, setOffset] = useState(0)
  const { from, to } = defaultMenuRange(offset)

  return (
    <div className="px-4 md:px-8 pt-4 md:pt-8 pb-24 md:pb-10 max-w-md md:max-w-6xl mx-auto">
      <header className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <h1 className="text-xl font-semibold">Cocina 🍳</h1>
        <div className="grid grid-cols-4 md:flex w-full md:w-auto rounded-2xl md:rounded-full p-1 gap-1" role="tablist" style={{ background: 'var(--color-surface-2)' }}>
          {COCINA_SUBS.map((t) => (
            <button key={t.id} role="tab" aria-selected={sub === t.id} onClick={() => setSub(t.id)} className="flex flex-col md:flex-row items-center gap-0.5 md:gap-1.5 px-1 md:px-3.5 py-1.5 rounded-xl md:rounded-full text-[11px] md:text-sm font-semibold whitespace-nowrap" style={{ background: sub === t.id ? 'var(--color-surface)' : 'transparent', color: sub === t.id ? 'var(--color-text)' : 'var(--color-text-dim)' }}>
              <span className="text-lg md:text-base leading-none">{t.emoji}</span>
              <span>{t.label}{t.id === 'lista' && pending > 0 ? ` · ${pending}` : ''}</span>
            </button>
          ))}
        </div>
      </header>

      {sub === 'recetas' ? (
        <RecipesView />
      ) : sub === 'congelador' ? (
        <FreezerView />
      ) : sub === 'lista' ? (
        <div className="max-w-2xl space-y-3">
          <ShoppingList />
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6 space-y-6 md:space-y-0 md:items-start">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-[color:var(--color-text-dim)]">🍽️ Menú de comidas</h2>
              <div className="flex items-center gap-1 text-xs">
                <button onClick={() => setOffset((o) => o - 1)} aria-label="Semana anterior" className="w-7 h-7 rounded-lg" style={{ background: 'var(--color-surface)' }}>‹</button>
                <span className="capitalize text-[color:var(--color-text-dim)]">{format(parseISO(from), 'd MMM', { locale: es })} – {format(parseISO(to), 'd MMM', { locale: es })}</span>
                <button onClick={() => setOffset((o) => o + 1)} aria-label="Semana siguiente" className="w-7 h-7 rounded-lg" style={{ background: 'var(--color-surface)' }}>›</button>
              </div>
            </div>
            <MenuPlanner from={from} to={to} collapseAfter={7} />
          </section>
          <section className="space-y-3">
            <GenerateList from={from} to={to} />
            <button onClick={() => setSub('lista')} className="w-full text-xs font-semibold" style={{ color: 'var(--color-accent)' }}>🛒 Ver la lista de la compra{pending > 0 ? ` (${pending} por comprar)` : ''} →</button>
            <FreezerBox onOpen={() => setSub('congelador')} />
          </section>
        </div>
      )}
    </div>
  )
}

/** Paso «Menú» de la reunión: planificar las comidas del rango y generar la lista. */
export function MenuMeetingStep({ from, to }: { from: string; to: string }) {
  return (
    <div className="md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-5 space-y-4 md:space-y-0 md:items-start">
      <MenuPlanner from={from} to={to} />
      <div className="space-y-3">
        <FreezerBox />
        <GenerateList from={from} to={to} />
      </div>
    </div>
  )
}

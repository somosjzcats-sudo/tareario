import { useMemo, useState } from 'react'
import { useHome } from '../context/HomeContext'
import { newId } from '../lib/ids'
import { knownShops, norm, shopColor, shopEmoji, shopLabel, shopMemory } from '../lib/menu'
import type { Ingredient, Recipe } from '../lib/types'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const FOOD_EMOJIS = ['🍲', '🥘', '🍝', '🍛', '🥗', '🍗', '🐟', '🥩', '🌮', '🍕', '🍳', '🥔', '🫘', '🍚', '🥦', '🍜', '🥙', '🧆', '🍔', '🥟']

/** Formulario de receta: nombre, emoji, para cuántas comidas da e
 * ingredientes con cantidad opcional y súper. Cada ingrediente recuerda su
 * súper de la última vez. */
export function RecipeEditor({ recipe, initialName = '', onSaved, onCancel }: { recipe?: Recipe | null; initialName?: string; onSaved: (r: Recipe) => void; onCancel: () => void }) {
  const { recipes, shopping, saveRecipe } = useHome()
  const [name, setName] = useState(recipe?.name ?? initialName)
  const [emoji, setEmoji] = useState(recipe?.emoji ?? '🍲')
  const [servings, setServings] = useState(recipe?.servings ?? 1)
  const [notes, setNotes] = useState(recipe?.notes ?? '')
  const [ings, setIngs] = useState<Ingredient[]>(recipe?.ingredients.length ? recipe.ingredients : [{ name: '', qty: null, shop: '' }])
  const [saving, setSaving] = useState(false)
  const shops = useMemo(() => knownShops(recipes, shopping), [recipes, shopping])
  const memory = useMemo(() => shopMemory(recipes, shopping), [recipes, shopping])
  const knownNames = useMemo(() => [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.name.trim())).filter(Boolean))], [recipes])

  const setIng = (i: number, patch: Partial<Ingredient>) => setIngs((cur) => cur.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    const r: Recipe = {
      id: recipe?.id ?? newId('r'),
      name: name.trim(),
      emoji,
      servings: Math.max(1, servings),
      notes: notes.trim(),
      ingredients: ings.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim(), qty: i.qty?.trim() || null, shop: i.shop.trim() })),
      createdAt: recipe?.createdAt ?? new Date().toISOString(),
    }
    try {
      await saveRecipe(r)
      onSaved(r)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border p-4 space-y-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
      <div className="flex gap-2 items-end">
        <label className="flex-1 text-xs font-medium space-y-1">
          <span>Nombre de la receta</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Lentejas con verduras" className="w-full rounded-xl px-3 py-2 text-sm" style={inputStyle} autoFocus />
        </label>
        <label className="w-28 text-xs font-medium space-y-1">
          <span>Comidas 🥡</span>
          <input type="number" min={1} max={20} value={servings} onChange={(e) => setServings(Number(e.target.value) || 1)} className="w-full rounded-xl px-3 py-2 text-sm" style={inputStyle} />
        </label>
      </div>
      <p className="text-[11px] text-[color:var(--color-text-dim)]">
        {servings > 1 ? `Da para ${servings} comidas: al cocinarla, ${servings - 1} van al congelador 🧊` : 'Si da para más de una comida (batchcooking), sube el número y lo que sobre irá al congelador.'}
      </p>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Emoji">
        {FOOD_EMOJIS.map((em) => (
          <button type="button" key={em} onClick={() => setEmoji(em)} aria-pressed={emoji === em} className="w-9 h-9 rounded-xl text-lg" style={{ background: emoji === em ? 'var(--color-surface-2)' : 'transparent', outline: emoji === em ? '2px solid var(--color-accent)' : 'none' }}>
            {em}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">🥕 Ingredientes</p>
        <datalist id="shops-list">{shops.map((s) => <option key={s} value={s} />)}</datalist>
        <datalist id="ing-list">{knownNames.map((s) => <option key={s} value={s} />)}</datalist>
        {ings.map((ing, i) => (
          <div key={i} className="grid grid-cols-[1fr_5.5rem_auto] md:grid-cols-[1fr_6rem_9rem_auto] gap-1.5 items-center">
            <input
              aria-label="Ingrediente"
              list="ing-list"
              value={ing.name}
              onChange={(e) => setIng(i, { name: e.target.value })}
              onBlur={() => !ing.shop && memory.get(norm(ing.name)) && setIng(i, { shop: memory.get(norm(ing.name)) })}
              placeholder="Ingrediente"
              className="rounded-xl px-2.5 py-1.5 text-sm min-w-0"
              style={inputStyle}
            />
            <input aria-label="Cantidad" value={ing.qty ?? ''} onChange={(e) => setIng(i, { qty: e.target.value })} placeholder="Cantidad" className="rounded-xl px-2.5 py-1.5 text-sm min-w-0" style={inputStyle} />
            <input aria-label="Súper" list="shops-list" value={ing.shop} onChange={(e) => setIng(i, { shop: e.target.value })} placeholder="Súper" className="rounded-xl px-2.5 py-1.5 text-sm min-w-0 col-span-2 md:col-span-1 order-last md:order-none" style={inputStyle} />
            <button type="button" onClick={() => setIngs((cur) => cur.filter((_, j) => j !== i))} aria-label={`Quitar ${ing.name || 'ingrediente'}`} className="w-8 h-8 rounded-lg text-sm text-[color:var(--color-text-dim)]">✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setIngs((cur) => [...cur, { name: '', qty: null, shop: '' }])} className="text-xs font-semibold" style={{ color: 'var(--color-accent)' }}>
          ➕ Añadir ingrediente
        </button>
      </div>

      <label className="block text-xs font-medium space-y-1">
        <span>Notas (opcional)</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Truquillos, tiempo de cocción…" className="w-full rounded-xl px-3 py-2 text-sm" style={inputStyle} />
      </label>

      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-3 py-2 rounded-xl text-sm" style={{ color: 'var(--color-text-dim)' }}>Cancelar</button>
        <button type="submit" disabled={!name.trim() || saving} className="px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--color-accent)', color: 'white' }}>
          {saving ? 'Guardando…' : recipe ? 'Guardar cambios' : 'Guardar receta'}
        </button>
      </div>
    </form>
  )
}

export function ShopTag({ shop }: { shop: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: shopColor(shop), color: 'var(--color-text)' }}>
      {shopEmoji(shop)} {shopLabel(shop)}
    </span>
  )
}

/** Recetario: buscar, crear, editar y borrar recetas. */
export function RecipesView() {
  const { recipes, deleteRecipe, menu } = useHome()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const list = useMemo(
    () => recipes.filter((r) => !query.trim() || norm(r.name).includes(norm(query)) || r.ingredients.some((i) => norm(i.name).includes(norm(query)))).sort((a, b) => a.name.localeCompare(b.name)),
    [recipes, query],
  )
  const timesCooked = (id: string) => menu.filter((m) => m.kind === 'cook' && m.recipeId === id).length

  if (editing) {
    return <RecipeEditor recipe={editing === 'new' ? null : editing} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 Buscar receta o ingrediente" aria-label="Buscar receta" className="flex-1 rounded-xl px-3 py-2 text-sm" style={inputStyle} />
        <button onClick={() => setEditing('new')} className="px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap" style={{ background: 'var(--color-accent)', color: 'white' }}>➕ Nueva</button>
      </div>
      {recipes.length === 0 && (
        <div className="rounded-2xl border border-dashed p-6 text-center space-y-2" style={{ borderColor: 'var(--color-border)' }}>
          <p className="text-3xl">📖</p>
          <p className="text-sm font-semibold">Aún no hay recetas</p>
          <p className="text-xs text-[color:var(--color-text-dim)]">Crea la primera aquí o directamente desde el menú: los ingredientes irán solos a la lista de la compra.</p>
        </div>
      )}
      {recipes.length > 0 && list.length === 0 && <p className="text-xs italic text-[color:var(--color-text-dim)]">Ninguna receta coincide con «{query}».</p>}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {list.map((r) => {
          const open = openId === r.id
          const n = timesCooked(r.id)
          return (
            <div key={r.id} className="rounded-2xl border" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
              <button onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open} className="w-full flex items-center gap-3 p-3 text-left">
                <span className="text-3xl">{r.emoji}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">{r.name}</span>
                  <span className="block text-[11px] text-[color:var(--color-text-dim)]">
                    {r.ingredients.length} ingredientes{r.servings > 1 ? ` · 🥡 da para ${r.servings}` : ''}{n > 0 ? ` · cocinada ${n} ${n === 1 ? 'vez' : 'veces'}` : ''}
                  </span>
                </span>
              </button>
              {open && (
                <div className="px-3 pb-3 space-y-2 border-t pt-2" style={{ borderColor: 'var(--color-border)' }}>
                  <ul className="space-y-1">
                    {r.ingredients.map((i, k) => (
                      <li key={k} className="flex items-center gap-2 text-xs">
                        <span className="flex-1">{i.name}{i.qty ? <span className="text-[color:var(--color-text-dim)]"> · {i.qty}</span> : null}</span>
                        <ShopTag shop={i.shop} />
                      </li>
                    ))}
                  </ul>
                  {r.notes && <p className="text-xs rounded-lg px-2.5 py-1.5" style={{ background: 'var(--color-surface-2)' }}>📝 {r.notes}</p>}
                  <div className="flex gap-3 justify-end text-xs">
                    {confirmDelete === r.id ? (
                      <>
                        <span className="text-[color:var(--color-text-dim)]">¿Borrar «{r.name}»?</span>
                        <button onClick={() => setConfirmDelete(null)}>No</button>
                        <button onClick={() => void deleteRecipe(r.id)} className="font-semibold" style={{ color: 'var(--color-danger)' }}>Borrar receta</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => setConfirmDelete(r.id)} style={{ color: 'var(--color-danger)' }}>🗑️ Borrar</button>
                        <button onClick={() => setEditing(r)} className="font-semibold" style={{ color: 'var(--color-accent)' }}>✏️ Editar</button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

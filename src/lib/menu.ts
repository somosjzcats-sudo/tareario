import type { FreezerItem, Ingredient, MenuDay, Recipe, ShoppingItem } from './types'

export const DEFAULT_SHOPS = ['Mercadona', 'Lidl', 'Mercado']
export const NO_SHOP = 'Sin súper'

const SHOP_COLORS = ['#FCE4EC', '#E1EDFC', '#E3F6EC', '#FFF0DC', '#EFE6FB', '#FFF8C9', '#FDE2D6']
const SHOP_EMOJIS: Record<string, string> = { mercadona: '🛒', lidl: '🧺', mercado: '🥕', carrefour: '🛍️', aldi: '🧺', dia: '🏪', fruteria: '🍎', 'frutería': '🍎', carniceria: '🥩', 'carnicería': '🥩', panaderia: '🥖', 'panadería': '🥖' }

export function norm(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function shopLabel(shop: string) {
  return shop.trim() || NO_SHOP
}

export function shopColor(shop: string) {
  const key = norm(shop)
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return SHOP_COLORS[h % SHOP_COLORS.length]
}

export function shopEmoji(shop: string) {
  return SHOP_EMOJIS[norm(shop)] ?? (shop.trim() ? '🏬' : '❔')
}

/** Todos los súper conocidos: los de siempre más los que aparecen en recetas y lista. */
export function knownShops(recipes: Recipe[], shopping: ShoppingItem[]) {
  const seen = new Map<string, string>()
  for (const s of DEFAULT_SHOPS) seen.set(norm(s), s)
  for (const r of recipes) for (const i of r.ingredients) if (i.shop.trim()) seen.set(norm(i.shop), i.shop.trim())
  for (const i of shopping) if (i.shop.trim()) seen.set(norm(i.shop), i.shop.trim())
  return [...seen.values()]
}

/** Recuerda en qué súper se compra cada ingrediente (el último que se usó). */
export function shopMemory(recipes: Recipe[], shopping: ShoppingItem[]) {
  const mem = new Map<string, string>()
  const all: { name: string; shop: string; at: string }[] = []
  for (const r of recipes) for (const i of r.ingredients) all.push({ name: i.name, shop: i.shop, at: r.createdAt })
  for (const s of shopping) all.push({ name: s.name, shop: s.shop, at: s.addedAt })
  all.sort((a, b) => a.at.localeCompare(b.at))
  for (const x of all) if (x.shop.trim()) mem.set(norm(x.name), x.shop.trim())
  return mem
}

export interface ListLine {
  key: string
  name: string
  qty: string | null
  shop: string
  from: string[]
}

/** Junta cantidades: «200 g» + «300 g» = «500 g»; si no se pueden sumar se ponen con «+». */
export function mergeQty(a: string | null, b: string | null): string | null {
  if (!a) return b
  if (!b) return a
  const re = /^\s*(\d+(?:[.,]\d+)?)\s*(.*)$/
  const ma = a.match(re)
  const mb = b.match(re)
  if (ma && mb && norm(ma[2]) === norm(mb[2])) {
    const n = parseFloat(ma[1].replace(',', '.')) + parseFloat(mb[1].replace(',', '.'))
    const num = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
    return `${num}${ma[2] ? ' ' + ma[2].trim() : ''}`
  }
  return `${a} + ${b}`
}

/** Ingredientes de las recetas que se cocinan en esos días, juntando los repetidos. */
export function ingredientsFor(days: MenuDay[], recipesById: Map<string, Recipe>): ListLine[] {
  const lines = new Map<string, ListLine>()
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.kind !== 'cook' || !d.recipeId) continue
    const r = recipesById.get(d.recipeId)
    if (!r) continue
    for (const ing of r.ingredients) addLine(lines, ing, r.name)
  }
  return [...lines.values()]
}

function addLine(lines: Map<string, ListLine>, ing: Ingredient, from: string) {
  if (!ing.name.trim()) return
  const key = norm(ing.name)
  const cur = lines.get(key)
  if (cur) {
    cur.qty = mergeQty(cur.qty, ing.qty)
    if (!cur.from.includes(from)) cur.from.push(from)
    if (!cur.shop && ing.shop) cur.shop = ing.shop
  } else {
    lines.set(key, { key, name: ing.name.trim(), qty: ing.qty?.trim() || null, shop: ing.shop.trim(), from: [from] })
  }
}

/** Tuppers que se pueden comer ese día (ya cocinados antes y con raciones). */
export function freezerFor(freezer: FreezerItem[], date: string, keepId?: string | null) {
  return freezer.filter((f) => (f.kind ?? 'tupper') === 'tupper' && (f.portions > 0 || f.id === keepId) && (!f.fromDay || f.fromDay < date))
}

/** Ingredientes que hay en el congelador, por nombre normalizado. */
export function freezerIngredients(freezer: FreezerItem[]) {
  const m = new Map<string, FreezerItem[]>()
  for (const f of freezer) {
    if ((f.kind ?? 'tupper') !== 'ingredient' || f.portions <= 0) continue
    const k = norm(f.name)
    if (!m.has(k)) m.set(k, [])
    m.get(k)!.push(f)
  }
  return m
}

/** ¿Este ingrediente de receta está en el congelador? (coincidencia flexible:
 * «Pechuga de pollo» casa con «pollo»). */
export function findInFreezer(name: string, ingredients: Map<string, FreezerItem[]>) {
  const n = norm(name)
  if (!n) return []
  const exact = ingredients.get(n)
  if (exact) return exact
  for (const [k, list] of ingredients) {
    if (k.length >= 4 && (n.includes(k) || k.includes(n))) return list
  }
  return []
}

const FOOD_EMOJI: [RegExp, string][] = [
  [/pollo|pechuga|muslo|alita/, '🍗'], [/ternera|carne|filete|hamburguesa|chuleta|cerdo|lomo/, '🥩'], [/pescado|merluza|salmon|bacalao|atun|lubina|dorada/, '🐟'],
  [/gamba|langostino|marisco|calamar|sepia|pulpo/, '🦐'], [/guisante|judia|verdura|brocoli|espinaca|acelga|menestra/, '🥦'], [/pan|baguette|barra/, '🥖'],
  [/fruta|fresa|frambuesa|arandano|mango/, '🍓'], [/helado/, '🍨'], [/pizza/, '🍕'], [/lenteja|garbanzo|alubia|cocido|potaje/, '🍲'],
  [/caldo|sopa|crema/, '🥣'], [/arroz|paella/, '🍚'], [/pasta|lasaña|macarron|espagueti/, '🍝'], [/croqueta/, '🧆'], [/empanada|empanadilla/, '🥟'],
  [/salchicha|chorizo/, '🌭'], [/queso/, '🧀'], [/hielo/, '🧊'], [/tomate|sofrito/, '🍅'], [/cebolla|ajo/, '🧅'], [/pimiento/, '🫑'],
]
export function guessFoodEmoji(name: string, fallback = '🥡') {
  const n = norm(name)
  return FOOD_EMOJI.find(([re]) => re.test(n))?.[1] ?? fallback
}

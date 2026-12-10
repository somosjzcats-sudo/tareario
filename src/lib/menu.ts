import type { FoodCategory, FreezerItem, Ingredient, MenuDay, Recipe, ShoppingItem } from './types'

export const DEFAULT_SHOPS = ['Mercadona', 'Lidl', 'Mercado']
/** Sin súper concreto: se puede comprar en cualquiera (lo normal). */
export const NO_SHOP = 'Cualquiera'

/** Colores por súper: fondo suave y color fuerte para el borde/punto. */
const FIXED_SHOP_COLORS: Record<string, { bg: string; fg: string }> = {
  mercadona: { bg: '#DDF3E4', fg: '#199E70' },
  lidl: { bg: '#DCEBFF', fg: '#2F6FD6' },
  mercado: { bg: '#FFE9D2', fg: '#D9822B' },
  carrefour: { bg: '#E6E0FF', fg: '#5B4FC9' },
}
const SHOP_PALETTE: { bg: string; fg: string }[] = [
  { bg: '#FCE4EC', fg: '#D55181' },
  { bg: '#FFF6C7', fg: '#B8930B' },
  { bg: '#D9F5F2', fg: '#1A9C90' },
  { bg: '#FDE0DC', fg: '#D64545' },
  { bg: '#EFE6FB', fg: '#8B5CD6' },
  { bg: '#E8F6D5', fg: '#5E9E1F' },
  { bg: '#E0F0FA', fg: '#2B8CC4' },
  { bg: '#FBE7D9', fg: '#B5652E' },
]
const ANY_SHOP_COLOR = { bg: '#F1ECEA', fg: '#7A6672' }
const SHOP_EMOJIS: Record<string, string> = { mercadona: '🏪', lidl: '🧺', mercado: '🥕', carrefour: '🛍️', aldi: '🧺', dia: '🏪', fruteria: '🍎', 'frutería': '🍎', carniceria: '🥩', 'carnicería': '🥩', panaderia: '🥖', 'panadería': '🥖' }

export function norm(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function isAnyShop(shop: string) {
  const k = norm(shop)
  return !k || k === norm(NO_SHOP) || k === 'sin super'
}

export function shopLabel(shop: string) {
  return isAnyShop(shop) ? NO_SHOP : shop.trim()
}

export function shopColors(shop: string) {
  if (isAnyShop(shop)) return ANY_SHOP_COLOR
  const key = norm(shop)
  if (FIXED_SHOP_COLORS[key]) return FIXED_SHOP_COLORS[key]
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return SHOP_PALETTE[h % SHOP_PALETTE.length]
}

export function shopColor(shop: string) {
  return shopColors(shop).bg
}

export function shopEmoji(shop: string) {
  return isAnyShop(shop) ? '🛒' : (SHOP_EMOJIS[norm(shop)] ?? '🏬')
}

/** Todos los súper conocidos: los de siempre más los que aparecen en recetas y lista. */
export function knownShops(recipes: Recipe[], shopping: ShoppingItem[]) {
  const seen = new Map<string, string>()
  for (const s of DEFAULT_SHOPS) seen.set(norm(s), s)
  for (const r of recipes) for (const i of r.ingredients) if (!isAnyShop(i.shop)) seen.set(norm(i.shop), i.shop.trim())
  for (const i of shopping) if (!isAnyShop(i.shop)) seen.set(norm(i.shop), i.shop.trim())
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

// Del más concreto al más general: gana la primera coincidencia.
const FOOD_EMOJI: [RegExp, string][] = [
  // Platos
  [/lasana|macarron|espagueti|tallarin|pasta|ravioli|canelon|fideo/, '🍝'], [/pizza/, '🍕'], [/hamburguesa/, '🍔'], [/croqueta|falafel/, '🧆'],
  [/empanadilla|gyoza|dumpling|wonton/, '🥟'], [/empanada/, '🥧'], [/paella|arroz|risotto/, '🍚'], [/curry/, '🍛'], [/ramen|udon/, '🍜'],
  [/taco|fajita|burrito|nacho/, '🌮'], [/sushi|maki/, '🍣'], [/tortilla|huevo/, '🍳'], [/lenteja|garbanzo|alubia|judion|fabada|cocido|potaje|estofado|guiso|puchero/, '🍲'],
  [/caldo|sopa|crema|pure|gazpacho|salmorejo/, '🥣'], [/albondiga/, '🧆'], [/ensalada/, '🥗'], [/bocadillo|sandwich/, '🥪'], [/kebab|shawarma/, '🥙'],
  [/patata|papa/, '🥔'], [/boniato/, '🍠'],
  // Carnes y pescados
  [/gamba|langostino|camaron/, '🦐'], [/calamar|sepia|chipiron|pulpo/, '🦑'], [/mejillon|almeja|berberecho|ostra/, '🦪'], [/cangrejo|centollo|buey de mar/, '🦀'], [/bogavante|langosta/, '🦞'],
  [/salmon|merluza|bacalao|atun|lubina|dorada|rape|pescado|sardina|boqueron|caballa|trucha|lenguado|emperador|pescadilla/, '🐟'],
  [/pollo|pechuga|muslo|contramuslo|alita|pavo|codorniz|pato/, '🍗'], [/bacon|panceta|beicon/, '🥓'], [/salchicha|chorizo|morcilla|longaniza|butifarra|frankfurt/, '🌭'],
  [/jamon/, '🍖'], [/costilla|chuleta|cordero|codillo/, '🍖'], [/ternera|carne|filete|picada|solomillo|entrecot|cerdo|lomo|secreto|presa|carrillera|rabo|ossobuco/, '🥩'],
  // Verdura y fruta
  [/brocoli|coliflor|romanesco/, '🥦'], [/espinaca|acelga|kale|lechuga|repollo|col\b|grelo/, '🥬'], [/judia verde|vaina|guisante|haba|edamame/, '🫛'],
  [/zanahoria/, '🥕'], [/maiz/, '🌽'], [/pimiento/, '🫑'], [/guindilla|chile|jalapeno/, '🌶️'], [/berenjena/, '🍆'], [/calabacin|pepino/, '🥒'],
  [/calabaza/, '🎃'], [/champinon|seta|boletus|nisca/, '🍄'], [/cebolla|puerro|cebolleta/, '🧅'], [/ajo/, '🧄'], [/tomate|sofrito/, '🍅'], [/aguacate|guacamole/, '🥑'],
  [/verdura|menestra|salteado|wok/, '🥦'], [/fresa/, '🍓'], [/frambuesa|arandano|mora|frutos rojos|frutos del bosque/, '🫐'], [/cereza/, '🍒'],
  [/mango/, '🥭'], [/pina/, '🍍'], [/platano|banana/, '🍌'], [/melocoton|nectarina|albaricoque/, '🍑'], [/manzana/, '🍎'], [/pera\b/, '🍐'],
  [/uva/, '🍇'], [/limon/, '🍋'], [/naranja|mandarina/, '🍊'], [/kiwi/, '🥝'], [/coco/, '🥥'], [/sandia/, '🍉'], [/melon/, '🍈'], [/fruta/, '🍓'],
  // Panadería, dulces, varios
  [/croissant|cruasan/, '🥐'], [/baguette|barra|chapata|pan\b|panecillo|mollete/, '🥖'], [/bagel/, '🥯'], [/gofre|waffle/, '🧇'], [/tortita|crepe|pancake/, '🥞'],
  [/helado|polo/, '🍨'], [/tarta|pastel|bizcocho/, '🍰'], [/magdalena|muffin|cupcake/, '🧁'], [/galleta/, '🍪'], [/chocolate/, '🍫'], [/donut|rosquilla/, '🍩'],
  [/queso/, '🧀'], [/mantequilla/, '🧈'], [/leche|nata/, '🥛'], [/hielo|cubito/, '🧊'], [/hierba|perejil|albahaca|cilantro|eneldo/, '🌿'], [/pesto/, '🌿'],
  [/masa|hojaldre|obleas/, '🫓'], [/cerveza/, '🍺'], [/vino/, '🍷'],
]
/** Emojis genéricos: si una cosa lleva uno de estos, se intenta adivinar uno mejor por el nombre. */
export const GENERIC_FOOD_EMOJIS = ['🥡', '🧊', '🍽️']

export function guessFoodEmoji(name: string, fallback = '🥡') {
  const n = norm(name)
  return FOOD_EMOJI.find(([re]) => re.test(n))?.[1] ?? fallback
}

/** El emoji a mostrar: el elegido, o uno adivinado si el guardado es genérico. */
export function foodEmoji(name: string, emoji: string | null | undefined, fallback = '🥡') {
  if (emoji && !GENERIC_FOOD_EMOJIS.includes(emoji)) return emoji
  return guessFoodEmoji(name, emoji || fallback)
}

/** Paleta de emojis de comida para elegir a mano, por grupos. */
export const FOOD_EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  { label: 'Platos', emojis: ['🍲', '🥘', '🍛', '🍝', '🍜', '🍚', '🥣', '🥗', '🍳', '🧆', '🥟', '🥧', '🍕', '🍔', '🌮', '🌯', '🥙', '🥪', '🍣', '🍱', '🥡'] },
  { label: 'Carne y pescado', emojis: ['🍗', '🥩', '🍖', '🥓', '🌭', '🐟', '🐠', '🦐', '🦑', '🐙', '🦪', '🦀', '🦞', '🥚'] },
  { label: 'Verdura', emojis: ['🥦', '🥬', '🫛', '🥕', '🌽', '🫑', '🌶️', '🍆', '🥒', '🎃', '🍄', '🧅', '🧄', '🍅', '🥑', '🥔', '🍠', '🫘', '🌿'] },
  { label: 'Fruta', emojis: ['🍓', '🫐', '🍒', '🥭', '🍍', '🍌', '🍑', '🍎', '🍐', '🍇', '🍋', '🍊', '🥝', '🥥', '🍉', '🍈'] },
  { label: 'Pan y dulce', emojis: ['🥖', '🍞', '🥐', '🥯', '🫓', '🧇', '🥞', '🍨', '🍦', '🍰', '🎂', '🧁', '🍪', '🍫', '🍩', '🧀', '🧈', '🥛', '🧊'] },
]

const CATEGORY_RULES: [RegExp, FoodCategory][] = [
  [/gamba|langostino|camaron|calamar|sepia|chipiron|pulpo|mejillon|almeja|berberecho|cangrejo|bogavante|salmon|merluza|bacalao|atun|lubina|dorada|rape|pescado|sardina|boqueron|caballa|trucha|lenguado|emperador|pescadilla|pollo|pechuga|muslo|alita|pavo|pato|bacon|panceta|salchicha|chorizo|morcilla|jamon|costilla|chuleta|cordero|ternera|carne|filete|picada|solomillo|cerdo|lomo|secreto|presa|carrillera|albondiga|hamburguesa|huevo|tofu|seitan|tempeh|lenteja|garbanzo|alubia/, 'protein'],
  [/fresa|frambuesa|arandano|mora|frutos rojos|frutos del bosque|cereza|mango|pina|platano|banana|melocoton|nectarina|albaricoque|manzana|pera\b|uva|limon|naranja|mandarina|kiwi|coco|sandia|melon|fruta|acai|smoothie/, 'fruit'],
  [/brocoli|coliflor|espinaca|acelga|kale|repollo|judia verde|vaina|guisante|haba|edamame|zanahoria|maiz|pimiento|berenjena|calabacin|calabaza|champinon|seta|cebolla|puerro|ajo|tomate|sofrito|verdura|menestra|alcachofa|esparrago|patata|boniato|hierba|perejil|albahaca|cilantro/, 'veg'],
  [/pan\b|barra|baguette|chapata|croissant|bagel|masa|hojaldre|pasta|arroz|fideo|tortita|gofre/, 'carbs'],
]
export function guessCategory(name: string): FoodCategory {
  const n = norm(name)
  return CATEGORY_RULES.find(([re]) => re.test(n))?.[1] ?? 'other'
}
export function categoryOf(f: FreezerItem): FoodCategory {
  return f.category ?? guessCategory(f.name)
}

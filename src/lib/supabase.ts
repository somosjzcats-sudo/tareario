import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anonKey)

// Si no hay configuración, exportamos un cliente "vacío" para que la app no
// explote durante el desarrollo antes de configurar Supabase; DataContext
// detecta `supabaseConfigured` y usa un modo local de demostración.
export const supabase = supabaseConfigured
  ? createClient(url as string, anonKey as string)
  : (null as unknown as ReturnType<typeof createClient>)

/** Máximo de filas que Supabase devuelve en una sola consulta (lo demás
 * hay que pedirlo por páginas con `.range`). */
export const PAGE_SIZE = 1000

/** Hogar de la cuenta conectada. Todas las lecturas y escrituras de
 * Supabase van filtradas por él: las reglas de la base de datos ya impiden
 * tocar otro hogar, pero un superadmin puede LEER varios, así que la app
 * tiene que pedir siempre solo el suyo. Lo fija AuthContext al entrar. */
let currentHouseholdId: string | null = null
export function setCurrentHousehold(id: string | null) {
  currentHouseholdId = id
}
export function hid(): string {
  if (!currentHouseholdId) throw new Error('Todavía no se sabe a qué hogar perteneces.')
  return currentHouseholdId
}

import { supabase, supabaseConfigured } from './supabase'

/**
 * Almacén genérico para las secciones nuevas (puntuales, hábitos, recetas…).
 *
 * Con Supabase, cada elemento es una fila de la tabla `app_config` que ya
 * existe, con clave `<tipo>:<id>`. Así no hace falta crear tablas nuevas ni
 * ejecutar ningún SQL para usar estas secciones, y cada elemento se guarda
 * por separado (si los dos editáis cosas distintas a la vez, no os pisáis).
 *
 * Sin Supabase (modo demo), se guarda en localStorage.
 */
export interface Collection<T extends { id: string }> {
  list(): Promise<T[]>
  put(item: T): Promise<void>
  remove(id: string): Promise<void>
}

function localCollection<T extends { id: string }>(kind: string): Collection<T> {
  const key = `tareario:col:${kind}`
  const read = (): T[] => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as T[]
    } catch {
      return []
    }
  }
  const write = (items: T[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(items))
    } catch {
      // almacenamiento no disponible (modo demo), ignoramos
    }
  }
  return {
    async list() {
      return read()
    },
    async put(item) {
      const items = read()
      const i = items.findIndex((x) => x.id === item.id)
      if (i >= 0) items[i] = item
      else items.push(item)
      write(items)
    },
    async remove(id) {
      write(read().filter((x) => x.id !== id))
    },
  }
}

function supabaseCollection<T extends { id: string }>(kind: string): Collection<T> {
  const prefix = `${kind}:`
  return {
    async list() {
      const { data, error } = await supabase.from('app_config').select('key, value').like('key', `${prefix}%`)
      if (error) throw error
      return (data ?? []).map((r) => r.value as T)
    },
    async put(item) {
      const { error } = await supabase.from('app_config').upsert({ key: prefix + item.id, value: item })
      if (error) throw error
    },
    async remove(id) {
      const { error } = await supabase.from('app_config').delete().eq('key', prefix + id)
      if (error) throw error
    },
  }
}

export function collection<T extends { id: string }>(kind: string): Collection<T> {
  return supabaseConfigured ? supabaseCollection<T>(kind) : localCollection<T>(kind)
}

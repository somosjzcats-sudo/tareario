import { useCallback, useEffect, useMemo, useState } from 'react'
import { collection } from './collections'
import { useAuth } from '../context/AuthContext'

/**
 * Estado sincronizado de una colección (puntuales, hábitos…). Carga al
 * entrar y cada vez que se vuelve a la pestaña, para ver lo que haya
 * cambiado tu pareja desde otro dispositivo. Los cambios se ven al momento
 * (se aplican en pantalla antes de guardar) y se deshacen si el guardado
 * falla.
 */
export function useCollection<T extends { id: string }>(kind: string) {
  const { requiresLogin, session, loading: authLoading, household } = useAuth()
  const col = useMemo(() => collection<T>(kind), [kind])
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setItems(await col.list())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando datos')
    } finally {
      setLoading(false)
    }
  }, [col])

  useEffect(() => {
    if (requiresLogin && (authLoading || !session || !household)) return
    void reload()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [requiresLogin, authLoading, session, household?.id, reload])

  const put = useCallback(
    async (item: T) => {
      let previous: T[] = []
      setItems((cur) => {
        previous = cur
        const i = cur.findIndex((x) => x.id === item.id)
        return i >= 0 ? cur.map((x) => (x.id === item.id ? item : x)) : [...cur, item]
      })
      try {
        await col.put(item)
      } catch (e) {
        setItems(previous)
        setError(e instanceof Error ? e.message : 'No se pudo guardar')
        throw e
      }
    },
    [col],
  )

  const remove = useCallback(
    async (id: string) => {
      let previous: T[] = []
      setItems((cur) => {
        previous = cur
        return cur.filter((x) => x.id !== id)
      })
      try {
        await col.remove(id)
      } catch (e) {
        setItems(previous)
        setError(e instanceof Error ? e.message : 'No se pudo borrar')
        throw e
      }
    },
    [col],
  )

  return { items, loading, error, put, remove, reload }
}

import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { useCollection } from '../lib/useCollection'
import { newId } from '../lib/ids'
import type { OneOff, OneOffStatus, PersonId } from '../lib/types'

/** Datos de las secciones nuevas de la casa (de momento, las tareas
 * puntuales). Vive aparte de DataContext, que se ocupa del reparto de las
 * tareas que se repiten. */
interface HomeCtx {
  oneOffs: OneOff[]
  oneOffsLoading: boolean
  oneOffsError: string | null
  createOneOff: (data: { title: string; assignedTo: PersonId; dueDate: string | null }) => Promise<OneOff>
  updateOneOff: (item: OneOff) => Promise<void>
  setOneOffStatus: (item: OneOff, status: OneOffStatus) => Promise<void>
  addOneOffNote: (item: OneOff, author: PersonId, text: string) => Promise<void>
  deleteOneOff: (id: string) => Promise<void>
}

const Ctx = createContext<HomeCtx | null>(null)

export function HomeProvider({ children }: { children: ReactNode }) {
  const oneOffCol = useCollection<OneOff>('oneoff')
  const { put, remove } = oneOffCol

  const createOneOff = useCallback<HomeCtx['createOneOff']>(
    async ({ title, assignedTo, dueDate }) => {
      const item: OneOff = {
        id: newId('p'),
        title,
        assignedTo,
        dueDate,
        status: 'pending',
        notes: [],
        createdAt: new Date().toISOString(),
        doneAt: null,
      }
      await put(item)
      return item
    },
    [put],
  )

  const setOneOffStatus = useCallback<HomeCtx['setOneOffStatus']>(
    (item, status) =>
      put({ ...item, status, doneAt: status === 'done' ? (item.doneAt ?? new Date().toISOString()) : null }),
    [put],
  )

  const addOneOffNote = useCallback<HomeCtx['addOneOffNote']>(
    (item, author, text) =>
      put({ ...item, notes: [...item.notes, { id: newId('n'), date: new Date().toISOString(), author, text }] }),
    [put],
  )

  return (
    <Ctx.Provider
      value={{
        oneOffs: oneOffCol.items,
        oneOffsLoading: oneOffCol.loading,
        oneOffsError: oneOffCol.error,
        createOneOff,
        updateOneOff: put,
        setOneOffStatus,
        addOneOffNote,
        deleteOneOff: remove,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useHome() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useHome debe usarse dentro de <HomeProvider>')
  return ctx
}

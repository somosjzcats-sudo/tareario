import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { useCollection } from '../lib/useCollection'
import { newId } from '../lib/ids'
import type { Activity, DrawerFill, FreezerItem, Habit, HabitLog, Improvement, ImprovementStatus, Meeting, MenuDay, OneOff, OneOffStatus, PersonId, Who, Recipe, ShoppingItem } from '../lib/types'
import { mergeQty, norm, type ListLine } from '../lib/menu'
import { logId } from '../lib/habits'

/** Datos de las secciones nuevas de la casa (puntuales, hábitos,
 * actividades, reuniones…). Vive aparte de DataContext, que se ocupa del reparto de las
 * tareas que se repiten. */
interface HomeCtx {
  oneOffs: OneOff[]
  oneOffsLoading: boolean
  oneOffsError: string | null
  createOneOff: (data: { title: string; assignedTo: Who; dueDate: string | null; activityId?: string | null; stars?: number }) => Promise<OneOff>
  updateOneOff: (item: OneOff) => Promise<void>
  setOneOffStatus: (item: OneOff, status: OneOffStatus) => Promise<void>
  addOneOffNote: (item: OneOff, author: PersonId, text: string) => Promise<void>
  deleteOneOff: (id: string) => Promise<void>

  habits: Habit[]
  habitLogs: HabitLog[]
  saveHabit: (h: Habit) => Promise<void>
  deleteHabit: (id: string) => Promise<void>
  /** Marca/desmarca un hábito diario o semanal para una persona y día. */
  toggleHabit: (h: Habit, person: PersonId, date: string) => Promise<void>
  /** Suma (o resta) a un hábito mensual de cantidad (p.ej. un libro más). */
  addHabitCount: (h: Habit, person: PersonId, date: string, delta: number) => Promise<void>

  activities: Activity[]
  saveActivity: (a: Activity) => Promise<void>
  deleteActivity: (id: string) => Promise<void>

  improvements: Improvement[]
  saveImprovement: (i: Improvement) => Promise<void>
  setImprovementStatus: (i: Improvement, status: ImprovementStatus) => Promise<void>
  deleteImprovement: (id: string) => Promise<void>

  meetings: Meeting[]
  saveMeeting: (m: Meeting) => Promise<void>

  recipes: Recipe[]
  saveRecipe: (r: Recipe) => Promise<void>
  deleteRecipe: (id: string) => Promise<void>

  menu: MenuDay[]
  /** Pone la comida de un día. Se ocupa del congelador: una receta de
   * batchcooking deja tuppers y comer de tupper descuenta uno. */
  setMeal: (date: string, meal: Omit<MenuDay, 'id' | 'date'> | null) => Promise<void>

  freezer: FreezerItem[]
  saveFreezer: (f: FreezerItem) => Promise<void>
  deleteFreezer: (id: string) => Promise<void>

  drawerFills: DrawerFill[]
  saveDrawerFill: (d: DrawerFill) => Promise<void>

  shopping: ShoppingItem[]
  saveShopping: (i: ShoppingItem) => Promise<void>
  deleteShopping: (id: string) => Promise<void>
  /** Añade líneas a la lista, juntándolas con lo que ya está sin comprar. */
  addToShopping: (lines: ListLine[]) => Promise<void>

  homeLoading: boolean
  homeError: string | null
}

const Ctx = createContext<HomeCtx | null>(null)

export function HomeProvider({ children }: { children: ReactNode }) {
  const oneOffCol = useCollection<OneOff>('oneoff')
  const { put, remove } = oneOffCol
  const habitCol = useCollection<Habit>('habit')
  const logCol = useCollection<HabitLog>('habitlog')
  const activityCol = useCollection<Activity>('activity')
  const improvementCol = useCollection<Improvement>('improvement')
  const meetingCol = useCollection<Meeting>('meeting')
  const logs = logCol.items
  const putLog = logCol.put
  const removeLog = logCol.remove
  const putImprovement = improvementCol.put
  const recipeCol = useCollection<Recipe>('recipe')
  const menuCol = useCollection<MenuDay>('menu')
  const freezerCol = useCollection<FreezerItem>('freezer')
  const shopCol = useCollection<ShoppingItem>('shop')
  const drawerCol = useCollection<DrawerFill>('drawer')
  const menu = menuCol.items
  const freezer = freezerCol.items
  const recipes = recipeCol.items
  const shopping = shopCol.items
  const putMenu = menuCol.put
  const removeMenu = menuCol.remove
  const putFreezer = freezerCol.put
  const removeFreezer = freezerCol.remove
  const putShop = shopCol.put

  const setMeal = useCallback<HomeCtx['setMeal']>(
    async (date, meal) => {
      const prev = menu.find((m) => m.date === date)
      // Deshacer lo que hizo la comida anterior en el congelador.
      if (prev?.kind === 'tupper' && prev.freezerId && prev.freezerId !== meal?.freezerId) {
        const f = freezer.find((x) => x.id === prev.freezerId)
        if (f) await putFreezer({ ...f, portions: f.portions + 1 })
      }
      const batchId = 'fz_' + date
      const prevBatch = freezer.find((x) => x.id === batchId)
      const recipe = meal?.kind === 'cook' && meal.recipeId ? recipes.find((r) => r.id === meal.recipeId) : undefined
      const keepsBatch = recipe && recipe.servings > 1 && prevBatch?.recipeId === recipe.id
      if (prevBatch && !keepsBatch) await removeFreezer(batchId)

      if (!meal) {
        if (prev) await removeMenu(prev.id)
        return
      }
      if (recipe && recipe.servings > 1 && !keepsBatch) {
        await putFreezer({ id: batchId, recipeId: recipe.id, name: recipe.name, emoji: recipe.emoji, portions: recipe.servings - 1, fromDay: date, addedAt: new Date().toISOString(), kind: 'tupper', drawer: null, frozenOn: date })
      }
      if (meal.kind === 'tupper' && meal.freezerId && meal.freezerId !== prev?.freezerId) {
        const f = freezer.find((x) => x.id === meal.freezerId)
        if (f) await putFreezer({ ...f, portions: Math.max(0, f.portions - 1) })
      }
      await putMenu({ id: date, date, ...meal })
    },
    [menu, freezer, recipes, putFreezer, removeFreezer, putMenu, removeMenu],
  )

  const addToShopping = useCallback<HomeCtx['addToShopping']>(
    async (lines) => {
      for (const l of lines) {
        const same = shopping.find((s) => !s.bought && norm(s.name) === norm(l.name))
        if (same) {
          await putShop({ ...same, qty: mergeQty(same.qty, l.qty), shop: same.shop || l.shop, from: [...new Set([...same.from, ...l.from])] })
        } else {
          await putShop({ id: newId('c'), name: l.name, qty: l.qty, shop: l.shop, bought: false, from: l.from, addedAt: new Date().toISOString() })
        }
      }
    },
    [shopping, putShop],
  )

  const toggleHabit = useCallback<HomeCtx['toggleHabit']>(
    async (h, person, date) => {
      const id = logId(h.id, person, date)
      if (logs.some((l) => l.id === id)) await removeLog(id)
      else await putLog({ id, habitId: h.id, person, date, count: 1 })
    },
    [logs, putLog, removeLog],
  )

  const addHabitCount = useCallback<HomeCtx['addHabitCount']>(
    async (h, person, date, delta) => {
      const id = logId(h.id, person, date)
      const cur = logs.find((l) => l.id === id)?.count ?? 0
      const next = Math.max(0, cur + delta)
      if (next === 0) await removeLog(id)
      else await putLog({ id, habitId: h.id, person, date, count: next })
    },
    [logs, putLog, removeLog],
  )

  const setImprovementStatus = useCallback<HomeCtx['setImprovementStatus']>(
    (i, status) => putImprovement({ ...i, status, closedAt: status === 'trying' ? null : (i.closedAt ?? new Date().toISOString()) }),
    [putImprovement],
  )

  const createOneOff = useCallback<HomeCtx['createOneOff']>(
    async ({ title, assignedTo, dueDate, activityId = null, stars }) => {
      const item: OneOff = {
        id: newId('p'),
        title,
        assignedTo,
        dueDate,
        activityId,
        ...(stars ? { stars } : {}),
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
        habits: habitCol.items,
        habitLogs: logs,
        saveHabit: habitCol.put,
        deleteHabit: habitCol.remove,
        toggleHabit,
        addHabitCount,
        activities: activityCol.items,
        saveActivity: activityCol.put,
        deleteActivity: activityCol.remove,
        improvements: improvementCol.items,
        saveImprovement: putImprovement,
        setImprovementStatus,
        deleteImprovement: improvementCol.remove,
        meetings: meetingCol.items,
        saveMeeting: meetingCol.put,
        recipes,
        saveRecipe: recipeCol.put,
        deleteRecipe: recipeCol.remove,
        menu,
        setMeal,
        freezer,
        saveFreezer: putFreezer,
        deleteFreezer: removeFreezer,
        drawerFills: drawerCol.items,
        saveDrawerFill: drawerCol.put,
        shopping,
        saveShopping: putShop,
        deleteShopping: shopCol.remove,
        addToShopping,
        homeLoading: habitCol.loading || activityCol.loading || meetingCol.loading,
        homeError: habitCol.error ?? logCol.error ?? activityCol.error ?? improvementCol.error ?? meetingCol.error ?? recipeCol.error ?? menuCol.error ?? freezerCol.error ?? shopCol.error,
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

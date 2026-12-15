export type Frequency = 'daily' | 'weekly' | 'monthly'

/** Id de un miembro del hogar ('zaira', 'jef', 'lucia'…). Ver lib/members.ts. */
export type PersonId = string

export interface Person {
  id: PersonId
  name: string
  color: string
}

export interface TaskDef {
  id: string
  room: string
  title: string
  detail?: string
  frequency: Frequency
  /** Para tareas mensuales que no son todos los meses: 2 = cada 2 meses, 3 = cada 3, 6 = cada 6 */
  intervalMonths?: number
  /** F2, F3... veces que se repite dentro del periodo (semana o mes) */
  timesPerPeriod: number
  /** minutos estimados por ejecución */
  minutes: number
  active: boolean
  /** Fija esta tarea a un día concreto de la semana (0=domingo..6=sábado,
   * como Date.getDay()), o a "weekend" para que caiga en sábado o domingo
   * (alternando). Solo aplica a tareas semanales o mensuales. */
  fixedDay?: number | 'weekend'
  /** Si está puesta, esta tarea se asigna SIEMPRE a esta persona (p.ej. la
   * cama para Jef). El resto se equilibra alrededor. Se puede cambiar a mano
   * en una ocurrencia concreta igual que cualquier otra. */
  fixedPerson?: PersonId
}

export type OccurrenceStatus = 'pending' | 'done' | 'missed'

export interface Occurrence {
  id: string
  taskId: string
  date: string // YYYY-MM-DD
  assignedTo: PersonId
  status: OccurrenceStatus
  completedBy: PersonId | null
  completedAt: string | null
  points: number
  createdAt: string
}

export interface RoomInfo {
  name: string
  emoji: string
}

/** Estado de una tarea puntual (de una sola vez, sin repetición). */
export type OneOffStatus = 'pending' | 'doing' | 'blocked' | 'done'

export interface OneOffNote {
  id: string
  date: string // ISO
  author: PersonId
  text: string
}

/** Tarea puntual: se crea a mano (normalmente en la reunión semanal), tiene
 * responsable, fecha objetivo opcional, un estado y un hilo de notas de
 * avance. No entra en el reparto automático ni cuenta minutos. */
export interface OneOff {
  id: string
  title: string
  /** Una persona o los dos. */
  assignedTo: Who
  dueDate: string | null // YYYY-MM-DD
  /** Evento de la agenda que prepara (un viaje, una comida especial…). */
  activityId?: string | null
  /** Estrellas que da al terminarla (por defecto 3). */
  stars?: number
  status: OneOffStatus
  notes: OneOffNote[]
  createdAt: string
  doneAt: string | null
}

/** Para quién es algo compartido (hábitos, actividades, puntuales): una
 * persona o 'both' = todos los miembros del hogar (los dos, si sois dos). */
export type Who = PersonId | 'both'

/** Objetivo de un hábito: diario, X veces por semana, o una cantidad al mes
 * (p.ej. leer 2 libros al mes: se va sumando, 1 de 2). */
export type HabitTarget =
  | { kind: 'daily' }
  | { kind: 'weekly'; times: number }
  | { kind: 'monthly'; amount: number; unit: string }

export interface Habit {
  id: string
  name: string
  emoji: string
  who: Who
  target: HabitTarget
  archived: boolean
  createdAt: string
}

/** Un check de un hábito: cada persona marca el suyo, aunque el hábito sea
 * de los dos (uno puede cumplirlo y el otro no). id = habitId_persona_fecha */
export interface HabitLog {
  id: string
  habitId: string
  person: PersonId
  date: string // YYYY-MM-DD
  count: number
}

/** Actividad con día (y hora opcional): una cena, el dentista, un plan.
 * Se marca con check y se le pueden poner notas si hubo algún problema. */
export interface Activity {
  id: string
  title: string
  date: string // YYYY-MM-DD
  /** Último día, si dura varios (un viaje, un sarao de finde…). */
  endDate?: string | null
  time: string | null // HH:mm
  who: Who
  done: boolean
  notes: OneOffNote[]
  createdAt: string
}

export type ImprovementStatus = 'trying' | 'works' | 'dropped'

/** Mejora acordada en una retro. Sigue apareciendo en las reuniones
 * siguientes hasta que se marca como que funciona o se descarta. */
export interface Improvement {
  id: string
  text: string
  status: ImprovementStatus
  meetingId: string
  createdAt: string
  closedAt: string | null
}

export type RetroKind = 'good' | 'bad' | 'try'

export interface RetroNote {
  id: string
  kind: RetroKind
  text: string
  author: PersonId
}

/** Una reunión semanal: su fecha, los días que planifica y su retro. */
export interface Meeting {
  id: string
  date: string // YYYY-MM-DD (normalmente miércoles)
  planStart: string
  planEnd: string
  retro: RetroNote[]
  closedAt: string | null
}

// ── Fase 3: menú, recetas, congelador y compra ──────────────────────

export interface Ingredient {
  name: string
  /** Cantidad libre («500 g», «2»), opcional. */
  qty: string | null
  /** Supermercado donde se compra (Mercadona, Lidl…). */
  shop: string
}

export interface Recipe {
  id: string
  name: string
  emoji: string
  /** Para cuántas comidas da. Más de 1 = batchcooking: lo que sobra va al congelador. */
  servings: number
  ingredients: Ingredient[]
  /** Notas con formato sencillo (pasos, negrita, enlaces): ver RichNotes. */
  notes: string
  createdAt: string
  /** Receta estrella: para ocasiones especiales o invitados. */
  star?: boolean
  category?: RecipeCategory | null
}

export type RecipeCategory = 'carne' | 'pescado' | 'verdura' | 'ensalada' | 'legumbre' | 'pasta' | 'sopa' | 'huevo' | 'aperitivo' | 'postre' | 'otro'
export const RECIPE_CATEGORIES: { id: RecipeCategory; label: string; emoji: string }[] = [
  { id: 'carne', label: 'Carnes', emoji: '🥩' },
  { id: 'pescado', label: 'Pescados', emoji: '🐟' },
  { id: 'verdura', label: 'Verduras', emoji: '🥦' },
  { id: 'ensalada', label: 'Ensaladas', emoji: '🥗' },
  { id: 'legumbre', label: 'Legumbres', emoji: '🫘' },
  { id: 'pasta', label: 'Pasta y arroz', emoji: '🍝' },
  { id: 'sopa', label: 'Sopas y cremas', emoji: '🥣' },
  { id: 'huevo', label: 'Huevos', emoji: '🍳' },
  { id: 'aperitivo', label: 'Aperitivos', emoji: '🧀' },
  { id: 'postre', label: 'Postres', emoji: '🍰' },
  { id: 'otro', label: 'Otros', emoji: '🍽️' },
]

/** cook = se cocina una receta · tupper = se come del congelador ·
 * free = algo apuntado a mano (sin receta) · out = comemos fuera. */
export type MealKind = 'cook' | 'tupper' | 'free' | 'out'

export interface MenuDay {
  /** La fecha (yyyy-MM-dd): hay como mucho una comida por día. */
  id: string
  date: string
  kind: MealKind
  recipeId: string | null
  /** Texto para «free» u «out». */
  text: string | null
  /** De qué tupper del congelador sale (kind = tupper). */
  freezerId: string | null
}

export interface FreezerItem {
  id: string
  recipeId: string | null
  name: string
  emoji: string
  portions: number
  /** Día del menú en que se cocinó (si vino de ahí). */
  fromDay: string | null
  addedAt: string
  /** Tupper de comida hecha o ingrediente suelto (carne, verdura…). Por defecto, tupper. */
  kind?: FreezerKind
  /** Cajón del congelador; null = aún sin colocar. */
  drawer?: DrawerId | null
  /** Unidad de la cantidad para ingredientes («bolsas», «filetes», «g»…). */
  unit?: string | null
  /** Día en que se congeló (yyyy-MM-dd), para saber cuánto lleva dentro. */
  frozenOn?: string | null
  note?: string | null
  /** Para ingredientes: proteína, verdura, fruta… Si falta, se adivina por el nombre. */
  category?: FoodCategory | null
}

export type FoodCategory = 'protein' | 'veg' | 'fruit' | 'carbs' | 'other'
export const FOOD_CATEGORIES: { id: FoodCategory; label: string; emoji: string }[] = [
  { id: 'protein', label: 'Proteína', emoji: '🥩' },
  { id: 'veg', label: 'Verdura', emoji: '🥦' },
  { id: 'fruit', label: 'Fruta', emoji: '🍓' },
  { id: 'carbs', label: 'Pan, pasta y arroz', emoji: '🥖' },
  { id: 'other', label: 'Otros', emoji: '🧁' },
]

export type FreezerKind = 'tupper' | 'ingredient'

/** Lo lleno que está un cajón (0-100), puesto a ojo. id = DrawerId */
export interface DrawerFill {
  id: DrawerId
  fill: number
  updatedAt: string
}
export type DrawerId = 'l1' | 'l2' | 'l3' | 'r1' | 'r2' | 'r3'
export const DRAWERS: { id: DrawerId; name: string; short: string }[] = [
  { id: 'l1', name: 'Izquierda arriba', short: 'Izq. arriba' },
  { id: 'r1', name: 'Derecha arriba', short: 'Der. arriba' },
  { id: 'l2', name: 'Izquierda medio', short: 'Izq. medio' },
  { id: 'r2', name: 'Derecha medio', short: 'Der. medio' },
  { id: 'l3', name: 'Izquierda abajo', short: 'Izq. abajo' },
  { id: 'r3', name: 'Derecha abajo', short: 'Der. abajo' },
]
export function drawerName(id: DrawerId | null | undefined, short = false) {
  const d = DRAWERS.find((x) => x.id === id)
  return d ? (short ? d.short : d.name) : 'Sin colocar'
}

export interface ShoppingItem {
  id: string
  name: string
  qty: string | null
  shop: string
  bought: boolean
  /** Recetas de las que sale (para mostrarlo en la lista). */
  from: string[]
  addedAt: string
}

/** ¿La actividad ocupa ese día? (las de varios días, todos los de su rango) */
export function activityOn(a: Activity, date: string) {
  return a.date <= date && (a.endDate ?? a.date) >= date
}
/** ¿La actividad cae (aunque sea en parte) dentro del rango? */
export function activityOverlaps(a: Activity, from: string, to: string) {
  return a.date <= to && (a.endDate ?? a.date) >= from
}
/** ¿Esta puntual es (también) de esta persona? */
export function isFor(o: { assignedTo: Who }, person: PersonId) {
  return o.assignedTo === 'both' || o.assignedTo === person
}

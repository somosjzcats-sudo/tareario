export type Frequency = 'daily' | 'weekly' | 'monthly'

export type PersonId = 'zaira' | 'jef'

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
  assignedTo: PersonId
  dueDate: string | null // YYYY-MM-DD
  status: OneOffStatus
  notes: OneOffNote[]
  createdAt: string
  doneAt: string | null
}

/** Para quién es algo que pueden compartir los dos (hábitos, actividades). */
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

import type { Frequency, TaskDef } from '../lib/types'

/**
 * Catálogo de tareas predefinidas para hogares nuevos. Al empezar, cada
 * hogar marca las que le sirven (y luego añade las suyas en Ajustes). Las
 * marcadas con `common` salen ya seleccionadas.
 */
export interface CatalogTask {
  key: string
  room: string
  title: string
  detail?: string
  frequency: Frequency
  minutes: number
  timesPerPeriod?: number
  intervalMonths?: number
  fixedDay?: TaskDef['fixedDay']
  common?: boolean
}

const c = (key: string, room: string, title: string, frequency: Frequency, minutes: number, extra: Partial<CatalogTask> = {}): CatalogTask => ({ key, room, title, frequency, minutes, ...extra })

export const CATALOG: CatalogTask[] = [
  // Cocina
  c('coc-fregar-platos', 'Cocina', 'Platos y lavavajillas', 'daily', 10, { detail: 'Fregar o cargar el lavavajillas y vaciarlo', common: true }),
  c('coc-encimera', 'Cocina', 'Encimera y fogones', 'daily', 5, { common: true }),
  c('coc-suelo', 'Cocina', 'Barrer la cocina', 'daily', 5, { common: true }),
  c('coc-basura', 'Cocina', 'Sacar la basura y el reciclaje', 'daily', 5, { common: true }),
  c('coc-fregar-suelo', 'Cocina', 'Fregar el suelo', 'weekly', 10, { timesPerPeriod: 2, common: true }),
  c('coc-micro', 'Cocina', 'Microondas y campana', 'weekly', 10),
  c('coc-nevera', 'Cocina', 'Limpiar la nevera', 'monthly', 20, { common: true }),
  c('coc-horno', 'Cocina', 'Limpiar el horno', 'monthly', 25, { intervalMonths: 2 }),
  c('coc-armarios', 'Cocina', 'Frentes de armarios y azulejos', 'monthly', 15),

  // Salón
  c('sal-recoger', 'Salón', 'Recoger el salón', 'daily', 5, { common: true }),
  c('sal-polvo', 'Salón', 'Quitar el polvo', 'weekly', 12, { common: true }),
  c('sal-aspirar', 'Salón', 'Aspirar y fregar', 'weekly', 15, { common: true }),
  c('sal-sofa', 'Salón', 'Aspirar el sofá y lavar fundas', 'monthly', 15),
  c('sal-cristales', 'Salón', 'Cristales y ventanas', 'monthly', 20, { intervalMonths: 2 }),

  // Baño
  c('ban-lavabo', 'Baño', 'Lavabo y espejo', 'daily', 3, { common: true }),
  c('ban-vater', 'Baño', 'Váter', 'weekly', 5, { timesPerPeriod: 2, common: true }),
  c('ban-ducha', 'Baño', 'Ducha o bañera a fondo', 'weekly', 10, { common: true }),
  c('ban-suelo', 'Baño', 'Fregar el suelo del baño', 'weekly', 5, { common: true }),
  c('ban-toallas', 'Baño', 'Cambiar las toallas', 'weekly', 3, { common: true }),
  c('ban-azulejos', 'Baño', 'Azulejos y juntas', 'monthly', 20),

  // Dormitorios
  c('dor-camas', 'Dormitorios', 'Hacer las camas', 'daily', 3, { common: true }),
  c('dor-sabanas', 'Dormitorios', 'Cambiar las sábanas', 'weekly', 10, { fixedDay: 'weekend', common: true }),
  c('dor-aspirar', 'Dormitorios', 'Aspirar y fregar dormitorios', 'weekly', 15, { common: true }),
  c('dor-polvo', 'Dormitorios', 'Polvo de mesitas y estanterías', 'weekly', 8),
  c('dor-armarios', 'Dormitorios', 'Ordenar armarios', 'monthly', 20, { intervalMonths: 3 }),

  // Peques
  c('peq-juguetes', 'Cuarto de los peques', 'Recoger los juguetes', 'daily', 5),
  c('peq-mochila', 'Cuarto de los peques', 'Preparar la mochila del cole', 'daily', 5),
  c('peq-mesa', 'Cuarto de los peques', 'Poner y quitar la mesa', 'daily', 5),
  c('peq-cuarto', 'Cuarto de los peques', 'Ordenar su cuarto a fondo', 'weekly', 15),

  // Ropa
  c('rop-lavadora', 'Ropa', 'Poner una lavadora y tenderla', 'weekly', 15, { timesPerPeriod: 3, common: true }),
  c('rop-doblar', 'Ropa', 'Recoger, doblar y guardar la ropa', 'weekly', 15, { timesPerPeriod: 2, common: true }),
  c('rop-planchar', 'Ropa', 'Planchar', 'weekly', 20),

  // Mascotas
  c('mas-comida', 'Mascotas', 'Comida y agua', 'daily', 3),
  c('mas-paseo', 'Mascotas', 'Paseo', 'daily', 20),
  c('mas-arena', 'Mascotas', 'Limpiar el arenero', 'daily', 3),
  c('mas-cama', 'Mascotas', 'Lavar camas y mantas', 'monthly', 10),

  // Terraza y jardín
  c('ter-plantas', 'Terraza', 'Regar las plantas', 'weekly', 5, { timesPerPeriod: 2 }),
  c('ter-suelo', 'Terraza', 'Barrer la terraza', 'weekly', 10),
  c('jar-cesped', 'Jardín', 'Cortar el césped', 'monthly', 40, { timesPerPeriod: 2 }),

  // General y compra
  c('gen-entrada', 'General', 'Recibidor y zapatos', 'weekly', 5),
  c('gen-puertas', 'General', 'Puertas e interruptores', 'monthly', 15),
  c('gen-cristales', 'General', 'Ventanas de toda la casa', 'monthly', 30, { intervalMonths: 3 }),
  c('com-compra', 'Compra', 'Hacer la compra', 'weekly', 45, { common: true }),
  c('com-colocar', 'Compra', 'Colocar la compra', 'weekly', 10),
]

export function catalogToTask(t: CatalogTask): TaskDef {
  return {
    id: `cat-${t.key}`,
    room: t.room,
    title: t.title,
    detail: t.detail,
    frequency: t.frequency,
    minutes: t.minutes,
    timesPerPeriod: t.timesPerPeriod ?? 1,
    intervalMonths: t.intervalMonths,
    fixedDay: t.fixedDay,
    active: true,
  }
}

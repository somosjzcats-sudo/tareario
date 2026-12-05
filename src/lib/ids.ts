export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function newTaskId(room: string, title: string): string {
  const base = slugify(`${room}-${title}`) || 'tarea'
  const rand = Math.random().toString(36).slice(2, 6)
  return `custom-${base}-${rand}`
}

/** Id aleatorio corto para elementos sueltos (puntuales, notas…). */
export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

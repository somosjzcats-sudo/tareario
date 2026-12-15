import { activeMembers, allLabel, personInfo } from '../lib/members'
import type { PersonId } from '../lib/types'

/** Opciones de un <select> de persona: cada miembro activo y, si se pide,
 * «Los dos» / «Todos». */
export function PersonOptions({ both, bothLabel, include }: { both?: boolean; bothLabel?: string; include?: PersonId | null }) {
  const list = activeMembers()
  const extra = include && include !== 'both' && !list.some((m) => m.id === include) ? [personInfo(include)] : []
  return (
    <>
      {both && <option value="both">{bothLabel ?? allLabel(true)}</option>}
      {[...list, ...extra].map((m) => (
        <option key={m.id} value={m.id}>
          {m.emoji} {m.name}
        </option>
      ))}
    </>
  )
}

/** Círculo con el emoji (o la inicial) de la persona, en su color. */
export function Avatar({ id, size = 28, initial }: { id: PersonId; size?: number; initial?: boolean }) {
  const p = personInfo(id)
  return (
    <span
      aria-hidden
      className="rounded-full inline-flex items-center justify-center shrink-0 font-bold"
      style={{ width: size, height: size, background: p.color, color: 'var(--color-on-accent)', fontSize: initial ? size * 0.45 : size * 0.55 }}
    >
      {initial ? p.name.slice(0, 1) : p.emoji}
    </span>
  )
}

import type { Tab } from './NavBar'

const ITEMS: { id: Tab; emoji: string; label: string; sub: string }[] = [
  { id: 'premios', emoji: '🎁', label: 'Premios', sub: 'Tu monedero, la tienda, el tarro y los cofres' },
  { id: 'reunion', emoji: '☕', label: 'Reunión', sub: 'La reunión del miércoles y su historial' },
  { id: 'habitos', emoji: '🌱', label: 'Hábitos', sub: 'Crear y revisar vuestros hábitos' },
  { id: 'stats', emoji: '📊', label: 'Estadísticas', sub: 'Cumplimiento, rachas y reparto' },
  { id: 'ajustes', emoji: '⚙️', label: 'Ajustes', sub: 'Tareas, vacaciones y cuenta' },
]

/** Pantalla «Más» del móvil: lo que se usa menos a menudo. */
export default function MasView({ onGoTo }: { onGoTo: (t: Tab) => void }) {
  return (
    <div className="px-4 pt-4 pb-24 max-w-md mx-auto">
      <h1 className="text-xl font-semibold mb-4">Más ✨</h1>
      <div className="grid grid-cols-2 gap-3">
        {ITEMS.map((it) => (
          <button key={it.id} onClick={() => onGoTo(it.id)} className="rounded-2xl border p-4 text-left flex flex-col gap-1" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <span className="text-3xl">{it.emoji}</span>
            <span className="text-sm font-semibold">{it.label}</span>
            <span className="text-[11px] text-[color:var(--color-text-dim)]">{it.sub}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

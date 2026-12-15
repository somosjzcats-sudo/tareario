import { useEffect, useMemo } from 'react'
import { useStars } from '../context/StarsContext'

const PIECES = ['⭐', '✨', '🎉', '💖', '🌟', '🎊']

/** Confeti y una tarjeta grande cuando pasa algo bueno (tarea hecha, canje,
 * cofre, tarro lleno). Se cierra sola o al tocarla. */
export default function Celebrate() {
  const { celebration, dismissCelebration } = useStars()

  useEffect(() => {
    if (!celebration) return
    const t = window.setTimeout(dismissCelebration, 2600)
    return () => window.clearTimeout(t)
  }, [celebration, dismissCelebration])

  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        emoji: PIECES[i % PIECES.length],
        left: Math.round(Math.random() * 100),
        delay: Math.random() * 0.5,
        dx: `${Math.round(Math.random() * 80 - 40)}px`,
        size: 16 + Math.round(Math.random() * 14),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [celebration?.key],
  )

  if (!celebration) return null
  return (
    <div className="fixed inset-0 z-50 overflow-hidden" onClick={dismissCelebration} role="status" aria-live="polite">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, fontSize: p.size, ['--dx' as string]: p.dx }}
          aria-hidden="true"
        >
          {p.emoji}
        </span>
      ))}
      <div className="absolute inset-x-0 top-1/3 flex justify-center px-6 pointer-events-none">
        <div
          key={celebration.key}
          className="pop-in rounded-3xl px-6 py-5 text-center shadow-xl max-w-xs"
          style={{ background: 'var(--color-surface)', border: '3px solid var(--color-star)' }}
        >
          <div className="text-5xl leading-none mb-2">{celebration.emoji}</div>
          <p className="text-xl font-bold" style={{ fontFamily: 'var(--font-heading)' }}>{celebration.title}</p>
          {celebration.text && <p className="text-sm text-[color:var(--color-text-dim)] mt-1">{celebration.text}</p>}
        </div>
      </div>
    </div>
  )
}

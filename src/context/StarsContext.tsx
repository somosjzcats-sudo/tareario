import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useCollection } from '../lib/useCollection'
import { newId } from '../lib/ids'
import {
  jarProgress,
  rollChest,
  summarize,
  type ChestOpen,
  type ChestPrize,
  type JarGoal,
  type Redemption,
  type Reward,
  type StarSources,
  type StarSummary,
} from '../lib/stars'
import type { PersonId } from '../lib/types'
import { todayStr, useData } from './DataContext'
import { useMembers } from './MembersContext'
import { personInfo } from '../lib/members'
import { useHome } from './HomeContext'

interface StarsConfig {
  id: 'main'
  /** Día de estreno de las estrellas: lo de antes no cuenta. */
  start: string
}

export interface Celebration {
  key: number
  emoji: string
  title: string
  text?: string
}

interface StarsCtx {
  ready: boolean
  start: string
  summaries: Record<PersonId, StarSummary>
  rewards: Reward[]
  saveReward: (r: Reward) => Promise<void>
  deleteReward: (id: string) => Promise<void>
  redemptions: Redemption[]
  redeem: (person: PersonId, reward: Reward) => Promise<void>
  setEnjoyed: (r: Redemption, enjoyed: boolean) => Promise<void>
  /** Aprobar o rechazar el canje de un peque (lo hace un admin). */
  decide: (r: Redemption, approve: boolean, by: PersonId) => Promise<void>
  chests: ChestOpen[]
  openChest: (person: PersonId) => Promise<ChestPrize | null>
  jar: JarGoal | null
  jarDone: JarGoal[]
  jarAmount: number
  saveJar: (g: JarGoal) => Promise<void>
  completeJar: () => Promise<void>
  celebration: Celebration | null
  celebrate: (c: Omit<Celebration, 'key'>) => void
  dismissCelebration: () => void
}

const Ctx = createContext<StarsCtx | null>(null)

export function StarsProvider({ children }: { children: ReactNode }) {
  const { occurrences, tasksById, vacations } = useData()
  const { habitLogs, oneOffs } = useHome()
  const { allMembers } = useMembers()
  const configCol = useCollection<StarsConfig>('starsconfig')
  const rewardCol = useCollection<Reward>('reward')
  const redemptionCol = useCollection<Redemption>('redemption')
  const chestCol = useCollection<ChestOpen>('chest')
  const jarCol = useCollection<JarGoal>('jar')
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const counter = useRef(0)

  const config = configCol.items.find((c) => c.id === 'main')
  const putConfig = configCol.put
  // La primera vez que se abre la app con estrellas, se apunta el estreno.
  useEffect(() => {
    if (configCol.loading || configCol.error || config) return
    void putConfig({ id: 'main', start: todayStr() }).catch(() => undefined)
  }, [configCol.loading, configCol.error, config, putConfig])

  const start = config?.start ?? todayStr()
  const today = todayStr()

  const src: StarSources = useMemo(
    () => ({
      occurrences,
      tasksById,
      habitLogs,
      oneOffs,
      redemptions: redemptionCol.items,
      chests: chestCol.items,
      vacations,
      start,
      today,
    }),
    [occurrences, tasksById, habitLogs, oneOffs, redemptionCol.items, chestCol.items, vacations, start, today],
  )

  const summaries = useMemo(() => {
    const out: Record<PersonId, StarSummary> = {}
    for (const m of allMembers) out[m.id] = summarize(src, m.id)
    return new Proxy(out, { get: (t, k: string) => t[k] ?? summarize(src, k) })
  }, [src, allMembers])

  const jar = useMemo(
    () => jarCol.items.filter((g) => !g.doneAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0] ?? null,
    [jarCol.items],
  )
  const jarDone = useMemo(
    () => jarCol.items.filter((g) => g.doneAt).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
    [jarCol.items],
  )
  const jarAmount = jar ? jarProgress(src, jar) : 0

  const celebrate = useCallback((c: Omit<Celebration, 'key'>) => {
    counter.current += 1
    setCelebration({ ...c, key: counter.current })
  }, [])
  const dismissCelebration = useCallback(() => setCelebration(null), [])

  const putRedemption = redemptionCol.put
  const redeem = useCallback(
    async (person: PersonId, reward: Reward) => {
      if (summaries[person].balance < reward.cost) throw new Error('No hay estrellas suficientes todavía.')
      const needsOk = personInfo(person).role === 'kid'
      await putRedemption({
        id: newId('canje'),
        person,
        name: reward.name,
        emoji: reward.emoji,
        cost: reward.cost,
        source: 'shop',
        createdAt: new Date().toISOString(),
        enjoyedAt: null,
        ...(needsOk ? { status: 'pending' as const } : {}),
      })
      celebrate(
        needsOk
          ? { emoji: reward.emoji, title: '¡Pedido!', text: `${reward.name}: ahora falta que un admin diga que sí. Las estrellas quedan apartadas.` }
          : { emoji: reward.emoji, title: '¡Canjeado!', text: `${reward.name} queda por disfrutar.` },
      )
    },
    [summaries, putRedemption, celebrate],
  )

  const setEnjoyed = useCallback(
    (r: Redemption, enjoyed: boolean) => putRedemption({ ...r, enjoyedAt: enjoyed ? new Date().toISOString() : null }),
    [putRedemption],
  )

  const decide = useCallback(
    (r: Redemption, approve: boolean, by: PersonId) =>
      putRedemption({ ...r, status: approve ? 'approved' : 'rejected', decidedBy: by, decidedAt: new Date().toISOString() }),
    [putRedemption],
  )

  const putChest = chestCol.put
  const openChest = useCallback(
    async (person: PersonId) => {
      if (summaries[person].chestsAvailable <= 0) return null
      const prize = rollChest(rewardCol.items)
      const now = new Date().toISOString()
      await putChest({ id: newId('cofre'), person, openedAt: now, prize })
      if (prize.kind === 'reward') {
        await putRedemption({ id: newId('canje'), person, name: prize.name, emoji: prize.emoji, cost: 0, source: 'chest', createdAt: now, enjoyedAt: null })
      }
      celebrate(
        prize.kind === 'stars'
          ? { emoji: '🎁', title: `¡+${prize.stars} ⭐!`, text: 'Estrellas de regalo para tu monedero.' }
          : { emoji: prize.emoji, title: '¡Premio sorpresa!', text: `${prize.name}, gratis y por disfrutar.` },
      )
      return prize
    },
    [summaries, rewardCol.items, putChest, putRedemption, celebrate],
  )

  const putJar = jarCol.put
  const completeJar = useCallback(async () => {
    if (!jar) return
    await putJar({ ...jar, doneAt: new Date().toISOString() })
    celebrate({ emoji: jar.emoji, title: '¡Tarro lleno!', text: `Toca disfrutar: ${jar.name}.` })
  }, [jar, putJar, celebrate])

  const value: StarsCtx = {
    ready: !configCol.loading,
    start,
    summaries,
    rewards: [...rewardCol.items].sort((a, b) => a.cost - b.cost),
    saveReward: rewardCol.put,
    deleteReward: rewardCol.remove,
    redemptions: [...redemptionCol.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    redeem,
    setEnjoyed,
    decide,
    chests: chestCol.items,
    openChest,
    jar,
    jarDone,
    jarAmount,
    saveJar: putJar,
    completeJar,
    celebration,
    celebrate,
    dismissCelebration,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStars() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useStars debe usarse dentro de StarsProvider')
  return ctx
}

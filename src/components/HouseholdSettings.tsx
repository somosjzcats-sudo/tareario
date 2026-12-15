import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { createHousehold, inviteLink, platformHouseholds, updateHousehold, type HouseholdOverview } from '../lib/households'
import { APP_NAME } from '../lib/brand'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const h2 = 'text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide mb-2'
const HOUSE_EMOJIS = ['🏠', '🏡', '🐱', '🐶', '🌻', '🌈', '⭐', '🍀', '🦄', '🐝', '🌵', '🏰']

/** Código + enlace para compartir, con botón de copiar. */
export function InviteBox({ code, who, onClose }: { code: string; who?: string; onClose?: () => void }) {
  const link = inviteLink(code)
  const [copied, setCopied] = useState(false)
  const text = `¡Te invito a ${APP_NAME}${who ? `, ${who}` : ''}! Abre ${link} y crea tu cuenta con el código ${code}`
  return (
    <div className="rounded-xl border-2 border-dashed p-3 space-y-2" style={{ borderColor: 'var(--color-accent)', background: 'var(--color-accent-soft)' }}>
      <p className="text-xs text-[color:var(--color-text-dim)]">Código de invitación{who ? ` para ${who}` : ''} (un solo uso):</p>
      <p className="text-2xl font-bold tracking-[0.25em] select-all" style={{ fontFamily: 'var(--font-heading)' }}>
        {code}
      </p>
      <p className="text-[11px] break-all text-[color:var(--color-text-dim)] select-all">{link}</p>
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
          className="text-sm font-semibold px-3 py-1.5 rounded-full"
          style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
        >
          {copied ? '✓ Copiado' : '📋 Copiar mensaje'}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold px-3 py-1.5 rounded-full" style={{ background: 'var(--color-surface)' }}>
          💬 WhatsApp
        </a>
        {onClose && (
          <button type="button" onClick={onClose} className="text-sm px-3 py-1.5 rounded-full" style={{ background: 'var(--color-surface)' }}>
            Cerrar
          </button>
        )}
      </div>
    </div>
  )
}

/** Ajustes › Tu hogar (nombre y emoji) y, para superadmins, el panel de hogares. */
export default function HouseholdSettings() {
  const { requiresLogin, household, member, isPlatformAdmin } = useAuth()
  if (!requiresLogin || !household) return null
  return (
    <>
      {member?.role === 'admin' && <HouseholdName />}
      {isPlatformAdmin && <PlatformPanel />}
    </>
  )
}

function HouseholdName() {
  const { household, reloadMembership } = useAuth()
  const [name, setName] = useState(household?.name ?? '')
  const [emoji, setEmoji] = useState(household?.emoji ?? '🏠')
  const [msg, setMsg] = useState<string | null>(null)
  if (!household) return null
  const changed = name.trim() !== household.name || emoji !== household.emoji
  return (
    <section className="mb-5 md:max-w-2xl">
      <h2 className={h2}>{household.emoji} Tu hogar</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          try {
            await updateHousehold(household.id, { name: name.trim(), emoji })
            await reloadMembership()
            setMsg('Guardado ✓')
          } catch (ex) {
            setMsg(ex instanceof Error ? ex.message : 'No se pudo guardar')
          }
        }}
        className="rounded-xl border p-3 space-y-2"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Nombre del hogar
          <input value={name} onChange={(e) => { setName(e.target.value); setMsg(null) }} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        </label>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Emoji del hogar">
          {HOUSE_EMOJIS.map((x) => (
            <button key={x} type="button" onClick={() => { setEmoji(x); setMsg(null) }} aria-pressed={emoji === x} className="w-8 h-8 rounded-lg text-lg" style={{ outline: emoji === x ? '2px solid var(--color-accent)' : 'none' }}>
              {x}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={!changed} className="text-sm font-semibold px-3 py-1.5 rounded-lg disabled:opacity-50" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
            Guardar
          </button>
          {msg && <span className="text-xs text-[color:var(--color-text-dim)]">{msg}</span>}
        </div>
      </form>
    </section>
  )
}

function PlatformPanel() {
  const { household } = useAuth()
  const [list, setList] = useState<HouseholdOverview[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🏡')
  const [admin, setAdmin] = useState('')
  const [newCode, setNewCode] = useState<{ code: string; who: string } | null>(null)
  const [showCode, setShowCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setList(await platformHouseholds())
      setErr(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudieron cargar los hogares')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const f = (d: string) => format(parseISO(d), "d MMM yyyy", { locale: es })

  return (
    <section className="mb-5 md:max-w-3xl">
      <h2 className={h2}>🛠️ Superadmin: hogares</h2>
      <p className="text-[11px] text-[color:var(--color-text-dim)] mb-2">
        Solo lo veis vosotros. Desde aquí se crean hogares piloto: al crear uno sale un código para su admin, que crea su cuenta con él
        y elige sus tareas. Podéis ver cómo va cada hogar, pero no cambiar sus datos.
      </p>
      {err && <p className="text-xs mb-2" style={{ color: 'var(--color-danger)' }}>⚠️ {err}</p>}
      {list && (
        <div className="overflow-x-auto rounded-xl border mb-3" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}>
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-left text-[11px] text-[color:var(--color-text-dim)]">
                <th className="font-medium px-3 py-2">Hogar</th>
                <th className="font-medium px-2 py-2 text-right">Miembros</th>
                <th className="font-medium px-2 py-2 text-right">Cuentas</th>
                <th className="font-medium px-2 py-2 text-right">Tareas</th>
                <th className="font-medium px-2 py-2 text-right">Hechas 7 días</th>
                <th className="font-medium px-3 py-2">Última</th>
              </tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr key={h.id} className="border-t align-top" style={{ borderColor: 'var(--color-border)' }}>
                  <td className="px-3 py-2">
                    <span className="font-semibold">
                      {h.emoji} {h.name}
                    </span>
                    {h.id === household?.id && <span className="text-[11px] text-[color:var(--color-text-dim)]"> (el vuestro)</span>}
                    <span className="block text-[11px] text-[color:var(--color-text-dim)]">desde el {f(h.created_at)}</span>
                    {h.admin_code && (
                      <button onClick={() => setShowCode(showCode === h.id ? null : h.id)} className="text-[11px] underline" style={{ color: 'var(--color-accent)' }}>
                        {h.accounts === 0 ? '⏳ Su admin aún no ha entrado · ver código' : 'Ver código de admin pendiente'}
                      </button>
                    )}
                    {showCode === h.id && h.admin_code && (
                      <div className="mt-2">
                        <InviteBox code={h.admin_code} onClose={() => setShowCode(null)} />
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{h.members}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{h.accounts}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{h.tasks}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{h.done_7d}</td>
                  <td className="px-3 py-2 text-[11px] text-[color:var(--color-text-dim)]">{h.last_done ? f(h.last_done) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {newCode && (
        <div className="mb-3">
          <InviteBox code={newCode.code} who={newCode.who || undefined} onClose={() => setNewCode(null)} />
        </div>
      )}

      {creating ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!name.trim()) return setErr('Ponle un nombre al hogar.')
            setBusy(true)
            setErr(null)
            try {
              const code = await createHousehold(name.trim(), emoji, admin.trim())
              setNewCode({ code, who: admin.trim() })
              setCreating(false)
              setName('')
              setAdmin('')
              await load()
            } catch (ex) {
              setErr(ex instanceof Error ? ex.message : 'No se pudo crear el hogar')
            } finally {
              setBusy(false)
            }
          }}
          className="rounded-xl border p-3 space-y-2"
          style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-border)' }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              Nombre del hogar
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="p.ej. Casa de Marta y Pablo" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
            </label>
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              Nombre de su admin (opcional)
              <input value={admin} onChange={(e) => setAdmin(e.target.value)} placeholder="p.ej. Marta" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
            </label>
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Emoji del hogar">
            {HOUSE_EMOJIS.map((x) => (
              <button key={x} type="button" onClick={() => setEmoji(x)} aria-pressed={emoji === x} className="w-8 h-8 rounded-lg text-lg" style={{ outline: emoji === x ? '2px solid var(--color-accent)' : 'none' }}>
                {x}
              </button>
            ))}
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setCreating(false)} className="text-sm px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface)' }}>
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="text-sm font-semibold px-4 py-1.5 rounded-lg disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
              {busy ? 'Creando…' : 'Crear hogar'}
            </button>
          </div>
        </form>
      ) : (
        <button onClick={() => setCreating(true)} className="w-full rounded-xl border border-dashed px-3 py-2.5 text-sm font-semibold" style={{ borderColor: 'var(--color-accent)', color: 'var(--color-accent)' }}>
          ➕ Crear un hogar piloto
        </button>
      )}
    </section>
  )
}

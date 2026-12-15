import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { exportHousehold } from '../lib/households'
import { APP_NAME } from '../lib/brand'
import { hid } from '../lib/supabase'
import { LegalLinks } from './LegalPages'

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function slug(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'hogar'
}

/** Para borrar hay que escribir una palabra: así no se borra nada sin querer. */
function DangerConfirm({ what, word, detail, onConfirm, onCancel }: { what: string; word: string; detail: string; onConfirm: () => Promise<void>; onCancel: () => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const ok = typed.trim().toLowerCase() === word.toLowerCase()
  return (
    <div className="rounded-lg border p-3 mt-2 space-y-2" style={{ borderColor: 'var(--color-danger)', background: 'var(--color-surface)' }}>
      <p className="text-sm font-semibold" style={{ color: 'var(--color-danger)' }}>{what}</p>
      <p className="text-xs text-[color:var(--color-text-dim)]">{detail} No se puede deshacer.</p>
      <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
        Escribe «{word}» para confirmar
        <input value={typed} onChange={(e) => setTyped(e.target.value)} className="rounded-lg px-3 py-2 text-sm text-[color:var(--color-text)]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }} />
      </label>
      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}
      <div className="flex gap-2">
        <button
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            try {
              await onConfirm()
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'No se pudo borrar')
              setBusy(false)
            }
          }}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-50"
          style={{ background: 'var(--color-danger)', color: 'var(--color-on-accent)' }}
        >
          {busy ? 'Borrando…' : what}
        </button>
        <button onClick={onCancel} className="text-xs font-medium px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface-2)' }}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

export default function AccountData() {
  const { requiresLogin, household, member, deleteAccount, deleteHousehold } = useAuth()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<null | 'account' | 'household'>(null)
  const isAdmin = member?.role === 'admin'

  async function handleExport() {
    setBusy(true)
    setErr(null)
    try {
      const date = new Date().toISOString().slice(0, 10)
      if (requiresLogin) {
        const data = await exportHousehold(hid())
        download(`${slug(APP_NAME)}-${slug(household?.name ?? 'hogar')}-${date}.json`, data)
      } else {
        // Modo sin cuenta: todo está en este navegador.
        const data: Record<string, unknown> = {}
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)
          if (!k) continue
          const v = localStorage.getItem(k)
          try {
            data[k] = v ? JSON.parse(v) : v
          } catch {
            data[k] = v
          }
        }
        download(`${slug(APP_NAME)}-${date}.json`, { exportado: new Date().toISOString(), app: APP_NAME, datos: data })
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudieron descargar los datos')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-5 md:max-w-xl">
      <h2 className="text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide mb-2">🔐 Tus datos</h2>
      <div className="rounded-lg border px-3 py-2.5 space-y-2" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-[color:var(--color-text-dim)]">Un archivo con todas las tareas, el historial, los miembros y los ajustes{requiresLogin ? ' del hogar' : ''}.</p>
          <button onClick={() => void handleExport()} disabled={busy} className="text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0 disabled:opacity-60" style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
            {busy ? 'Preparando…' : '⬇️ Descargar los datos'}
          </button>
        </div>
        {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{err}</p>}

        {requiresLogin && (
          <div className="pt-2 border-t flex flex-wrap gap-2" style={{ borderColor: 'var(--color-border)' }}>
            <button onClick={() => setConfirm('account')} className="text-xs font-medium px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
              Borrar mi cuenta
            </button>
            {isAdmin && household && (
              <button onClick={() => setConfirm('household')} className="text-xs font-medium px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
                Borrar el hogar entero
              </button>
            )}
          </div>
        )}
        {confirm === 'account' && (
          <DangerConfirm
            what="Borrar mi cuenta"
            word="borrar"
            detail="Se borra tu cuenta. Si eres la única cuenta del hogar, se borra también el hogar con todos sus datos; si no, tu perfil se queda en el hogar sin cuenta y, si eras la única admin, otra persona adulta pasa a serlo."
            onConfirm={deleteAccount}
            onCancel={() => setConfirm(null)}
          />
        )}
        {confirm === 'household' && household && (
          <DangerConfirm
            what="Borrar el hogar entero"
            word={household.name}
            detail={`Se borran ${household.name}, sus miembros, tareas, historial, estrellas, premios, menú y ajustes, para todas las personas del hogar. Las cuentas siguen existiendo, sin hogar.`}
            onConfirm={deleteHousehold}
            onCancel={() => setConfirm(null)}
          />
        )}
      </div>
      <LegalLinks className="mt-3 !justify-start" />
    </section>
  )
}

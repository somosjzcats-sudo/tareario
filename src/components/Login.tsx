import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { inviteFromUrl, pendingInvite } from '../lib/households'

const fieldStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }

function translate(error: string) {
  if (error === 'Invalid login credentials') return 'Email o contraseña incorrectos.'
  if (/already registered/i.test(error)) return 'Ya hay una cuenta con ese email. Entra con ella y luego usa el código.'
  if (/Password should be at least/i.test(error)) return 'La contraseña tiene que tener al menos 6 caracteres.'
  if (/Email not confirmed/i.test(error)) return 'Falta confirmar el email: abre el enlace que te ha llegado y vuelve a entrar.'
  if (/Signups not allowed/i.test(error)) return 'Ahora mismo no se pueden crear cuentas nuevas. Avisa a quien te invitó.'
  if (/rate limit/i.test(error)) return 'Demasiados intentos seguidos. Espera un rato y vuelve a probar.'
  return error
}

export default function Login() {
  const { signIn, signUp } = useAuth()
  const urlCode = inviteFromUrl()
  const [mode, setMode] = useState<'in' | 'up'>(urlCode ? 'up' : 'in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState(urlCode ?? '')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    if (mode === 'in') {
      const { error } = await signIn(email.trim(), password)
      setBusy(false)
      if (error) setError(translate(error))
      return
    }
    if (!code.trim()) {
      setBusy(false)
      return setError('Escribe el código de invitación que te han pasado.')
    }
    // El código se guarda antes: se usa en cuanto la cuenta entra (ahora
    // mismo, o al volver tras confirmar el email).
    pendingInvite.set(code.trim().toUpperCase(), name.trim())
    const { error, needsConfirm } = await signUp(email.trim(), password)
    setBusy(false)
    if (error) {
      pendingInvite.clear()
      return setError(translate(error))
    }
    if (needsConfirm) setSent(true)
  }

  if (sent) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center safe-top safe-bottom">
        <div className="text-5xl">📬</div>
        <h1 className="text-xl font-semibold">Mira tu email</h1>
        <p className="text-sm text-[color:var(--color-text-dim)] max-w-sm">
          Te hemos mandado un enlace a <strong>{email}</strong> para confirmar la cuenta. Ábrelo en este mismo dispositivo y
          entrarás directamente en tu hogar.
        </p>
        <button onClick={() => { setSent(false); setMode('in') }} className="text-sm underline text-[color:var(--color-text-dim)]">
          Ya la he confirmado, quiero entrar
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 safe-top safe-bottom">
      <div className="text-center space-y-2">
        <div className="text-4xl">{mode === 'in' ? '🏠🔒' : '🏠✨'}</div>
        <h1 className="text-2xl font-semibold">Tareario</h1>
        <p className="text-[color:var(--color-text-dim)] text-sm">
          {mode === 'in' ? 'Entra con tu cuenta para ver el calendario' : 'Crea tu cuenta con el código que te han pasado'}
        </p>
      </div>

      <div role="tablist" className="flex gap-1 p-1 rounded-full w-full max-w-sm" style={{ background: 'var(--color-surface-2)' }}>
        {(['in', 'up'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => { setMode(m); setError(null) }}
            className="flex-1 rounded-full py-2 text-sm font-semibold"
            style={{ background: mode === m ? 'var(--color-surface)' : 'transparent', color: mode === m ? 'var(--color-text)' : 'var(--color-text-dim)' }}
          >
            {m === 'in' ? 'Entrar' : 'Tengo un código'}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-3">
        {mode === 'up' && (
          <>
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              Código de invitación
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoCapitalize="characters"
                placeholder="p.ej. K7MX4PQA"
                className="rounded-lg px-3 py-2.5 text-sm tracking-widest font-semibold text-[color:var(--color-text)]"
                style={fieldStyle}
              />
            </label>
            <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
              Tu nombre (como te verán en casa)
              <input value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg px-3 py-2.5 text-sm text-[color:var(--color-text)]" style={fieldStyle} />
            </label>
          </>
        )}
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Email
          <input type="email" required autoFocus={!urlCode} value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg px-3 py-2.5 text-sm text-[color:var(--color-text)]" style={fieldStyle} />
        </label>
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          {mode === 'in' ? 'Contraseña' : 'Elige una contraseña (mínimo 6 caracteres)'}
          <input type="password" required minLength={mode === 'up' ? 6 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-lg px-3 py-2.5 text-sm text-[color:var(--color-text)]" style={fieldStyle} />
        </label>

        {error && (
          <p className="text-xs rounded-lg px-3 py-2" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="w-full rounded-xl py-2.5 text-sm font-semibold" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {busy ? (mode === 'in' ? 'Entrando…' : 'Creando la cuenta…') : mode === 'in' ? 'Entrar' : 'Crear cuenta y entrar'}
        </button>
      </form>

      <p className="text-xs text-[color:var(--color-text-dim)] text-center max-w-xs">
        {mode === 'in'
          ? '¿Te han invitado a un hogar? Pulsa «Tengo un código».'
          : 'Si ya tienes cuenta, entra con ella y te pedirá el código.'}
      </p>
    </div>
  )
}

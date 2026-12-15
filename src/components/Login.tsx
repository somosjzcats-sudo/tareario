import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { inviteFromUrl, pendingHousehold, pendingInvite } from '../lib/households'
import { APP_EMOJI, APP_NAME, APP_TAGLINE } from '../lib/brand'
import { legalHref } from '../lib/legal'
import { LegalLinks } from './LegalPages'

export const fieldStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
export const fieldClass = 'rounded-lg px-3 py-2.5 text-sm text-[color:var(--color-text)]'
export const HOME_EMOJIS = ['🏠', '🏡', '🐱', '🐶', '🌻', '🍓', '🌈', '⭐', '🦊', '🐻', '🐰', '🌵']
export const ME_EMOJIS = ['🙂', '🦊', '🐻', '🐰', '🐼', '🦁', '🐸', '🦄', '🐙', '🌸', '🍀', '⚡']

export function translateAuthError(error: string) {
  if (error === 'Invalid login credentials') return 'Email o contraseña incorrectos.'
  if (/already registered/i.test(error)) return 'Ya hay una cuenta con ese email. Entra con ella.'
  if (/Password should be at least/i.test(error)) return 'La contraseña tiene que tener al menos 8 caracteres.'
  if (/Email not confirmed/i.test(error)) return 'Falta confirmar el email: abre el enlace que te ha llegado y vuelve a entrar.'
  if (/Signups not allowed/i.test(error)) return 'Ahora mismo no se pueden crear cuentas nuevas. Vuelve a probar más adelante.'
  if (/rate limit|too many/i.test(error)) return 'Demasiados intentos seguidos. Espera un rato y vuelve a probar.'
  if (/same.*password|different from the old/i.test(error)) return 'La contraseña nueva tiene que ser distinta de la anterior.'
  return error
}

export function EmojiRow({ options, value, onChange, label }: { options: string[]; value: string; onChange: (e: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 flex-wrap">
      {options.map((e) => (
        <button
          type="button"
          key={e}
          role="radio"
          aria-checked={value === e}
          aria-label={e}
          onClick={() => onChange(e)}
          className="w-9 h-9 rounded-full text-lg flex items-center justify-center"
          style={{ background: value === e ? 'var(--color-accent-soft)' : 'transparent', outline: value === e ? '2px solid var(--color-accent)' : 'none' }}
        >
          {e}
        </button>
      ))}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
      {label}
      {children}
    </label>
  )
}

const FEATURES: [string, string, string][] = [
  ['👀', 'Todo a la vista', 'Lo que hay que hacer en casa lo ve toda la familia, no solo quien siempre se acuerda.'],
  ['⚖️', 'Reparto entre iguales', 'La app reparte la carga según el tiempo de cada tarea y lo que puede hacer cada cual.'],
  ['⭐', 'Estrellas y un tarro común', 'Cada tarea da estrellas para premios que elegís juntos y para un plan en familia. Sin castigos.'],
  ['🍽️', 'Menú y lista de la compra', 'Planificad las comidas y la lista se hace sola con las recetas.'],
  ['🗓️', 'Reunión semanal', 'Diez minutos guiados para decidir juntos la semana y ver qué mejorar.'],
  ['👧', 'Peques sin móvil', 'Los peques usan el móvil de un adulto y sus canjes esperan vuestro visto bueno.'],
]

type Mode = 'new' | 'code' | 'in' | 'forgot'
const SEEN = 'tareario:hasAccount'

export default function Login() {
  const { signIn, signUp, resetPassword } = useAuth()
  const urlCode = inviteFromUrl()
  const [mode, setMode] = useState<Mode>(() => {
    if (urlCode) return 'code'
    try {
      return localStorage.getItem(SEEN) ? 'in' : 'new'
    } catch {
      return 'new'
    }
  })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState(urlCode ?? '')
  const [name, setName] = useState('')
  const [myEmoji, setMyEmoji] = useState('🙂')
  const [homeName, setHomeName] = useState('')
  const [homeEmoji, setHomeEmoji] = useState('🏠')
  const [terms, setTerms] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<null | 'confirm' | 'reset'>(null)
  const [busy, setBusy] = useState(false)

  function go(m: Mode) {
    setMode(m)
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'forgot') {
      setBusy(true)
      const { error } = await resetPassword(email.trim())
      setBusy(false)
      if (error) return setError(translateAuthError(error))
      return setSent('reset')
    }
    if (mode === 'in') {
      setBusy(true)
      const { error } = await signIn(email.trim(), password)
      setBusy(false)
      if (error) return setError(translateAuthError(error))
      try {
        localStorage.setItem(SEEN, '1')
      } catch {
        /* sin almacenamiento, da igual */
      }
      return
    }
    if (mode === 'code' && !code.trim()) return setError('Escribe el código de invitación que te han pasado.')
    if (mode === 'new' && !homeName.trim()) return setError('Ponle un nombre a tu hogar.')
    if (!terms) return setError('Para crear la cuenta tienes que aceptar la privacidad y las condiciones.')
    setBusy(true)
    // Lo que hay que hacer al entrar se guarda antes: se hace en cuanto la
    // cuenta entra (ahora mismo, o al volver tras confirmar el email).
    pendingInvite.clear()
    pendingHousehold.clear()
    if (mode === 'code') pendingInvite.set(code.trim().toUpperCase(), name.trim())
    else pendingHousehold.set({ name: homeName.trim(), emoji: homeEmoji, myName: name.trim(), myEmoji })
    const { error, needsConfirm } = await signUp(email.trim(), password)
    setBusy(false)
    if (error) {
      pendingInvite.clear()
      pendingHousehold.clear()
      return setError(translateAuthError(error))
    }
    try {
      localStorage.setItem(SEEN, '1')
    } catch {
      /* da igual */
    }
    if (needsConfirm) setSent('confirm')
  }

  if (sent) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center safe-top safe-bottom">
        <div className="text-5xl">📬</div>
        <h1 className="text-xl font-semibold">Mira tu email</h1>
        <p className="text-sm text-[color:var(--color-text-dim)] max-w-sm">
          {sent === 'confirm' ? (
            <>Te hemos mandado un enlace a <strong>{email}</strong> para confirmar la cuenta. Ábrelo en este mismo dispositivo y entrarás directamente en tu hogar.</>
          ) : (
            <>Si hay una cuenta con <strong>{email}</strong>, te llegará un enlace para elegir una contraseña nueva. Mira también en correo no deseado.</>
          )}
        </p>
        <button onClick={() => { setSent(null); go('in') }} className="text-sm underline text-[color:var(--color-text-dim)]">
          Volver a entrar
        </button>
      </div>
    )
  }

  const tabs: [Mode, string][] = [
    ['new', 'Crear mi hogar'],
    ['code', 'Tengo un código'],
    ['in', 'Entrar'],
  ]
  const signingUp = mode === 'new' || mode === 'code'
  const submitLabel = busy
    ? { new: 'Creando tu hogar…', code: 'Creando la cuenta…', in: 'Entrando…', forgot: 'Enviando…' }[mode]
    : { new: 'Crear mi hogar', code: 'Crear cuenta y entrar', in: 'Entrar', forgot: 'Enviarme el enlace' }[mode]

  return (
    <div className="min-h-screen safe-top safe-bottom">
      <div className="px-5 py-8 md:py-14">
        <div className="max-w-5xl mx-auto md:grid md:grid-cols-[1.1fr_1fr] md:gap-12 md:items-start">
          <header className="text-center md:text-left mb-6">
            <div className="text-5xl mb-2">{APP_EMOJI}✨</div>
            <h1 className="text-4xl md:text-5xl font-bold" style={{ fontFamily: 'var(--font-heading)' }}>{APP_NAME}</h1>
            <p className="text-base md:text-lg mt-2 text-[color:var(--color-text-dim)]">{APP_TAGLINE}</p>
            <ul className="hidden md:grid grid-cols-2 gap-3 mt-8">
              {FEATURES.map(([emoji, title, text]) => (
                <li key={title} className="rounded-2xl p-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <div className="text-2xl">{emoji}</div>
                  <p className="text-sm font-semibold mt-1">{title}</p>
                  <p className="text-xs text-[color:var(--color-text-dim)] mt-0.5 leading-relaxed">{text}</p>
                </li>
              ))}
            </ul>
          </header>

          <main className="w-full max-w-sm mx-auto md:max-w-none rounded-3xl p-4 md:p-6" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            {mode !== 'forgot' ? (
              <div role="tablist" className="flex gap-1 p-1 rounded-full mb-4" style={{ background: 'var(--color-surface-2)' }}>
                {tabs.map(([m, label]) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => go(m)}
                    className="flex-1 rounded-full py-2 text-xs sm:text-sm font-semibold"
                    style={{ background: mode === m ? 'var(--color-surface)' : 'transparent', color: mode === m ? 'var(--color-text)' : 'var(--color-text-dim)' }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mb-4">
                <h2 className="text-lg font-semibold">¿Has olvidado la contraseña?</h2>
                <p className="text-xs text-[color:var(--color-text-dim)]">Escribe tu email y te mandamos un enlace para elegir una nueva.</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'new' && (
                <>
                  <Field label="Nombre de tu hogar">
                    <input value={homeName} onChange={(e) => setHomeName(e.target.value)} maxLength={60} placeholder="p.ej. Casa Martín López" className={fieldClass} style={fieldStyle} />
                  </Field>
                  <EmojiRow label="Emoji del hogar" options={HOME_EMOJIS} value={homeEmoji} onChange={setHomeEmoji} />
                </>
              )}
              {mode === 'code' && (
                <Field label="Código de invitación">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    autoCapitalize="characters"
                    placeholder="p.ej. K7MX4PQA"
                    className={`${fieldClass} tracking-widest font-semibold`}
                    style={fieldStyle}
                  />
                </Field>
              )}
              {signingUp && (
                <>
                  <Field label="Tu nombre (como te verán en casa)">
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={fieldClass} style={fieldStyle} />
                  </Field>
                  {mode === 'new' && <EmojiRow label="Tu emoji" options={ME_EMOJIS} value={myEmoji} onChange={setMyEmoji} />}
                </>
              )}
              <Field label="Email">
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} style={fieldStyle} />
              </Field>
              {mode !== 'forgot' && (
                <Field label={signingUp ? 'Elige una contraseña (mínimo 8 caracteres)' : 'Contraseña'}>
                  <input
                    type="password"
                    required
                    autoComplete={signingUp ? 'new-password' : 'current-password'}
                    minLength={signingUp ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={fieldClass}
                    style={fieldStyle}
                  />
                </Field>
              )}
              {signingUp && (
                <label className="flex gap-2 items-start text-xs text-[color:var(--color-text-dim)]">
                  <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5" />
                  <span>
                    Tengo al menos 14 años y acepto la{' '}
                    <a className="underline" href={legalHref('privacidad')} target="_blank" rel="noreferrer">privacidad</a> y las{' '}
                    <a className="underline" href={legalHref('condiciones')} target="_blank" rel="noreferrer">condiciones</a>.
                  </span>
                </label>
              )}

              {error && (
                <p role="alert" className="text-xs rounded-lg px-3 py-2" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
                  {error}
                </p>
              )}

              <button type="submit" disabled={busy} className="w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
                {submitLabel}
              </button>
            </form>

            <p className="text-xs text-[color:var(--color-text-dim)] text-center mt-3">
              {mode === 'in' && (
                <button className="underline" onClick={() => go('forgot')}>¿Has olvidado la contraseña?</button>
              )}
              {mode === 'forgot' && (
                <button className="underline" onClick={() => go('in')}>Volver a entrar</button>
              )}
              {mode === 'new' && 'Gratis mientras esté en pruebas. Luego podrás invitar a tu familia.'}
              {mode === 'code' && 'Si ya tienes cuenta, entra con ella y te pedirá el código.'}
            </p>
          </main>
        </div>

        <ul className="md:hidden grid grid-cols-2 gap-2 mt-8 max-w-sm mx-auto">
          {FEATURES.map(([emoji, title]) => (
            <li key={title} className="rounded-2xl p-3 text-center" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <div className="text-2xl">{emoji}</div>
              <p className="text-xs font-semibold mt-1">{title}</p>
            </li>
          ))}
        </ul>

        <LegalLinks className="mt-8" />
      </div>
    </div>
  )
}

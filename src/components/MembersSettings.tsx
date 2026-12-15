import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { todayStr, useData } from '../context/DataContext'
import { useMembers } from '../context/MembersContext'
import { useProfile } from '../context/ProfileContext'
import { newId } from '../lib/ids'
import {
  CHORE_OPTIONS,
  MEMBER_COLORS,
  MEMBER_EMOJIS,
  ROLE_EMOJI,
  ROLE_LABEL,
  defaultChores,
  memberIdFor,
  personInfo,
  type HouseMember,
  type Role,
} from '../lib/members'
import { Avatar, PersonOptions } from './People'
import { InviteBox } from './HouseholdSettings'
import { createInvitation } from '../lib/households'

const inputStyle = { background: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const h2 = 'text-sm font-semibold text-[color:var(--color-text-dim)] uppercase tracking-wide mb-2'

function choreLabel(v: number) {
  return CHORE_OPTIONS.find((o) => o.value === v)?.label ?? `${Math.round(v * 100)} %`
}

/** Ajustes › Miembros del hogar y Ausencias. */
export default function MembersSettings() {
  return (
    <>
      <MembersSection />
      <AbsencesSection />
    </>
  )
}

function MembersSection() {
  const { allMembers, saveMember, error } = useMembers()
  const { regenerateFuture } = useData()
  const { requiresLogin, member, household } = useAuth()
  const { me, accountPerson } = useProfile()
  const [editing, setEditing] = useState<HouseMember | 'new' | null>(null)
  const [invite, setInvite] = useState<{ key: string; code: string; who?: string } | null>(null)
  const [inviteErr, setInviteErr] = useState<string | null>(null)

  async function invitar(key: string, opts: { memberId?: string; role?: 'adult' | 'kid' | 'admin'; who?: string }) {
    if (!household) return
    setInviteErr(null)
    try {
      const code = await createInvitation(household.id, { memberId: opts.memberId ?? null, role: opts.role ?? 'adult', name: opts.who ?? null })
      setInvite({ key, code, who: opts.who })
    } catch (e) {
      setInviteErr(e instanceof Error ? e.message : 'No se pudo crear la invitación')
    }
  }
  const canManage = (!requiresLogin || member?.role === 'admin') && (!me || personInfo(me).role !== 'kid')
  const admins = allMembers.filter((m) => m.active && m.role === 'admin')

  async function save(m: HouseMember) {
    const before = allMembers.find((x) => x.id === m.id)
    await saveMember(m)
    // Si cambia quién entra en el reparto (o cuánto), se reparte de nuevo de
    // mañana en adelante.
    if (!before || before.chores !== m.chores || before.active !== m.active) await regenerateFuture()
    setEditing(null)
  }

  return (
    <section className="mb-5 md:max-w-2xl">
      <h2 className={h2}>👨‍👩‍👧 Miembros del hogar</h2>
      <p className="text-[11px] text-[color:var(--color-text-dim)] mb-2">
        Cada uno gana sus estrellas. El reparto de tareas de casa va según «cuánto reparto»: los peques empiezan en «nada» y
        solo hacen las tareas que les fijéis (en cada tarea, «Siempre para»). Los canjes de los peques esperan el sí de un admin.
      </p>
      {error && <p className="text-xs mb-2" style={{ color: 'var(--color-danger)' }}>⚠️ {error}</p>}
      <div className="space-y-2">
        {allMembers.map((m) =>
          editing !== 'new' && editing?.id === m.id ? (
            <MemberForm
              key={m.id}
              member={m}
              isSelf={m.id === accountPerson}
              lastAdmin={admins.length === 1 && admins[0].id === m.id}
              takenIds={allMembers.map((x) => x.id)}
              onCancel={() => setEditing(null)}
              onSave={save}
            />
          ) : (
            <div key={m.id} className="space-y-2">
            <div className="rounded-xl border px-3 py-2.5 flex items-center gap-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)', opacity: m.active ? 1 : 0.55 }}>
              <Avatar id={m.id} size={36} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate" style={{ color: m.color }}>
                  {m.name}
                  {m.id === me ? ' (tú)' : ''}
                </p>
                <p className="text-[11px] text-[color:var(--color-text-dim)]">
                  {ROLE_EMOJI[m.role]} {ROLE_LABEL[m.role]} · reparto: {choreLabel(m.chores)} · {m.hasAccount ? '🔑 con cuenta' : 'sin cuenta (usa el móvil de un adulto)'}
                  {m.active ? '' : ' · desactivado'}
                </p>
              </div>
              {canManage && requiresLogin && !m.hasAccount && m.active && (
                <button onClick={() => void invitar(m.id, { memberId: m.id, role: m.role, who: m.name })} title={`Darle cuenta propia a ${m.name}`} className="text-xs font-semibold px-2.5 py-1.5 rounded-md" style={{ background: 'var(--color-surface-2)' }}>
                  📨 Invitar
                </button>
              )}
              {canManage && (
                <button onClick={() => setEditing(m)} aria-label={`Editar a ${m.name}`} className="w-8 h-8 rounded-md flex items-center justify-center text-sm" style={{ background: 'var(--color-surface-2)' }}>
                  ✏️
                </button>
              )}
            </div>
            {invite?.key === m.id && <InviteBox code={invite.code} who={invite.who} onClose={() => setInvite(null)} />}
            </div>
          ),
        )}
        {editing === 'new' ? (
          <MemberForm takenIds={allMembers.map((x) => x.id)} onCancel={() => setEditing(null)} onSave={save} usedColors={allMembers.map((m) => m.color)} />
        ) : (
          canManage && (
            <button onClick={() => setEditing('new')} className="w-full rounded-xl border border-dashed px-3 py-2.5 text-sm font-semibold" style={{ borderColor: 'var(--color-accent)', color: 'var(--color-accent)' }}>
              ➕ Añadir a alguien (un peque, los abuelos…)
            </button>
          )
        )}
      </div>
      {canManage && requiresLogin && (
        <div className="mt-2 space-y-2">
          <button onClick={() => void invitar('nuevo', { role: 'adult' })} className="w-full rounded-xl border border-dashed px-3 py-2.5 text-sm font-semibold" style={{ borderColor: 'var(--color-border)' }}>
            📨 Invitar a un adulto con su propia cuenta
          </button>
          {invite?.key === 'nuevo' && <InviteBox code={invite.code} onClose={() => setInvite(null)} />}
        </div>
      )}
      {inviteErr && <p className="text-xs mt-2" style={{ color: 'var(--color-danger)' }}>⚠️ {inviteErr}</p>}
      {!canManage && <p className="text-[11px] text-[color:var(--color-text-dim)] mt-2">Solo quien administra el hogar puede añadir o cambiar miembros.</p>}
      {canManage && requiresLogin && (
        <p className="text-[11px] text-[color:var(--color-text-dim)] mt-2">
          Los miembros sin cuenta usan la app desde el móvil de un adulto (Ajustes › Cuenta › ¿Quién usa la app ahora?). Con «📨 Invitar» les das un código para que creen su propia cuenta y entren desde su móvil.
        </p>
      )}
    </section>
  )
}

function MemberForm({
  member,
  takenIds,
  usedColors = [],
  isSelf,
  lastAdmin,
  onCancel,
  onSave,
}: {
  member?: HouseMember
  takenIds: string[]
  usedColors?: string[]
  isSelf?: boolean
  lastAdmin?: boolean
  onCancel: () => void
  onSave: (m: HouseMember) => Promise<void>
}) {
  const [name, setName] = useState(member?.name ?? '')
  const [emoji, setEmoji] = useState(member?.emoji ?? '🐰')
  const [color, setColor] = useState(member?.color ?? MEMBER_COLORS.find((c) => !usedColors.includes(c)) ?? MEMBER_COLORS[2])
  const [role, setRole] = useState<Role>(member?.role ?? 'kid')
  const [chores, setChores] = useState(member?.chores ?? defaultChores('kid'))
  const [choresTouched, setChoresTouched] = useState(!!member)
  const [active, setActive] = useState(member?.active ?? true)
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setErr('Ponle un nombre.')
        if (lastAdmin && (role !== 'admin' || !active)) return setErr('Tiene que quedar al menos un admin en el hogar.')
        setSaving(true)
        setErr(null)
        try {
          await onSave({
            id: member?.id ?? memberIdFor(name.trim(), takenIds),
            name: name.trim(),
            emoji,
            color,
            role,
            active,
            hasAccount: member?.hasAccount ?? false,
            chores,
          })
        } catch (ex) {
          setErr(ex instanceof Error ? ex.message : 'No se pudo guardar')
        } finally {
          setSaving(false)
        }
      }}
      className="rounded-xl border p-3 space-y-3"
      style={{ background: 'var(--color-surface-2)', borderColor: color }}
    >
      <div className="flex items-end gap-2">
        <span className="w-11 h-11 rounded-full flex items-center justify-center text-2xl shrink-0" style={{ background: color }} aria-hidden>
          {emoji}
        </span>
        <label className="flex-1 text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Nombre
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="p.ej. Lucía" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        </label>
      </div>

      <fieldset>
        <legend className="text-xs text-[color:var(--color-text-dim)] mb-1">Emoji</legend>
        <div className="flex flex-wrap gap-1">
          {MEMBER_EMOJIS.map((x) => (
            <button key={x} type="button" onClick={() => setEmoji(x)} aria-pressed={emoji === x} aria-label={`Emoji ${x}`} className="w-8 h-8 rounded-lg text-lg" style={{ background: emoji === x ? 'var(--color-surface)' : 'transparent', outline: emoji === x ? `2px solid ${color}` : 'none' }}>
              {x}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs text-[color:var(--color-text-dim)] mb-1">Color</legend>
        <div className="flex flex-wrap gap-1.5">
          {MEMBER_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c} aria-label={`Color ${c}`} className="w-7 h-7 rounded-full" style={{ background: c, outline: color === c ? '3px solid var(--color-text)' : 'none', outlineOffset: 2 }} />
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Papel
          <select
            value={role}
            onChange={(e) => {
              const r = e.target.value as Role
              setRole(r)
              if (!choresTouched) setChores(defaultChores(r))
            }}
            className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]"
            style={inputStyle}
          >
            <option value="admin">👑 Admin (gestiona el hogar y aprueba canjes)</option>
            <option value="adult">🧑 Adulto</option>
            <option value="kid">🧒 Peque (sus canjes necesitan aprobación)</option>
          </select>
        </label>
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Cuánto reparto de tareas de casa
          <select
            value={chores}
            onChange={(e) => {
              setChores(Number(e.target.value))
              setChoresTouched(true)
            }}
            className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]"
            style={inputStyle}
          >
            {CHORE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label} · {o.hint}
              </option>
            ))}
          </select>
        </label>
      </div>

      {member && !isSelf && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Activo (si lo desactivas, deja de recibir tareas; su historial y sus estrellas se quedan)
        </label>
      )}

      {err && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>⚠️ {err}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="text-sm px-3 py-1.5 rounded-lg" style={{ background: 'var(--color-surface)' }}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className="text-sm font-semibold px-4 py-1.5 rounded-lg disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {saving ? 'Guardando…' : member ? 'Guardar' : '➕ Añadir'}
        </button>
      </div>
    </form>
  )
}

function AbsencesSection() {
  const { absences, saveAbsence, removeAbsence } = useData()
  const { me } = useProfile()
  const { members } = useMembers()
  const today = todayStr()
  const [person, setPerson] = useState(me ?? members[0]?.id ?? '')
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(today)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const upcoming = absences.filter((a) => a.end >= today).sort((a, b) => a.start.localeCompare(b.start))
  const f = (d: string) => format(parseISO(d), "EEE d 'de' MMM", { locale: es })

  return (
    <section className="mb-5 md:max-w-2xl">
      <h2 className={h2}>🧳 Ausencias</h2>
      <p className="text-[11px] text-[color:var(--color-text-dim)] mb-2">
        Cuando alguien no está unos días (un viaje de trabajo, unos días con los abuelos…), sus tareas de esos días pasan a los
        demás y no le cuenta nada como perdido. Si os vais todos, mejor usad Vacaciones.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!person) return setErr('Elige quién.')
          if (end < start) return setErr('La vuelta no puede ser antes de la ida.')
          setBusy(true)
          setErr(null)
          try {
            await saveAbsence({ id: newId('aus'), person, start, end, note: note.trim() })
            setNote('')
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : 'No se pudo guardar')
          } finally {
            setBusy(false)
          }
        }}
        className="rounded-xl border p-3 grid grid-cols-2 md:grid-cols-[1fr_1fr_1fr_1.4fr_auto] gap-2 items-end mb-2"
        style={{ background: 'var(--color-surface-2)', borderColor: 'var(--color-border)' }}
      >
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Quién
          <select value={person} onChange={(e) => setPerson(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle}>
            <PersonOptions include={person} />
          </select>
        </label>
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Desde
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        </label>
        <label className="text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Hasta
          <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        </label>
        <label className="col-span-2 md:col-span-1 text-xs text-[color:var(--color-text-dim)] flex flex-col gap-1">
          Nota (opcional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="p.ej. ✈️ Congreso en Lisboa" className="rounded px-2 py-1.5 text-sm text-[color:var(--color-text)]" style={inputStyle} />
        </label>
        <button type="submit" disabled={busy} className="col-span-2 md:col-span-1 text-sm font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60" style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}>
          {busy ? 'Repartiendo…' : '➕ Añadir'}
        </button>
        {err && <p className="col-span-2 md:col-span-5 text-xs" style={{ color: 'var(--color-danger)' }}>⚠️ {err}</p>}
      </form>
      {upcoming.length === 0 ? (
        <p className="text-xs italic text-[color:var(--color-text-dim)]">No hay ausencias apuntadas.</p>
      ) : (
        <ul className="space-y-1.5">
          {upcoming.map((a) => (
            <li key={a.id} className="rounded-lg border px-3 py-2 flex items-center gap-2 text-sm" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
              <Avatar id={a.person} size={26} />
              <span className="flex-1 min-w-0">
                <span className="font-semibold" style={{ color: personInfo(a.person).color }}>{personInfo(a.person).name}</span>{' '}
                <span className="text-[color:var(--color-text-dim)]">
                  {a.start === a.end ? f(a.start) : `${f(a.start)} → ${f(a.end)}`}
                  {a.note ? ` · ${a.note}` : ''}
                </span>
              </span>
              <button onClick={() => void removeAbsence(a.id)} aria-label="Quitar ausencia" className="text-xs px-2 py-1 rounded-md" style={{ background: 'var(--color-surface-2)' }}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

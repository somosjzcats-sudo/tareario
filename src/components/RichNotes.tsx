import { useRef, useState, type ReactNode } from 'react'

/**
 * Notas con formato sencillo (estilo Markdown, sin HTML):
 *   ## Título · **negrita** · *cursiva* · 1. pasos · - lista · [texto](enlace)
 * Los enlaces sueltos (https://…) también se convierten en enlace, y los de
 * YouTube/Instagram/TikTok se muestran como «▶️ Ver vídeo».
 * Se pinta con elementos de React, nunca con innerHTML.
 */

const VIDEO_HOSTS = /(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|vimeo\.com)/i

function safeUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : null
}

function linkLabel(url: string, text?: string) {
  if (text) return text
  if (VIDEO_HOSTS.test(url)) return '▶️ Ver vídeo'
  try {
    return `🔗 ${new URL(url).hostname.replace(/^www\./, '')}`
  } catch {
    return url
  }
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|(https?:\/\/[^\s)]+)/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const k = `${keyBase}-${i++}`
    if (m[2]) out.push(<strong key={k}>{m[2]}</strong>)
    else if (m[4]) out.push(<em key={k}>{m[4]}</em>)
    else {
      const url = safeUrl(m[7] ?? m[8])
      const label = linkLabel(m[7] ?? m[8], m[6])
      out.push(
        url ? (
          <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: 'var(--color-jef)' }}>
            {label}
          </a>
        ) : (
          m[0]
        ),
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const flush = () => {
    if (!list) return
    const items = list.items.map((it, j) => <li key={j}>{inline(it, `l${blocks.length}-${j}`)}</li>)
    blocks.push(
      list.ordered ? (
        <ol key={blocks.length} className="list-decimal pl-5 space-y-1">{items}</ol>
      ) : (
        <ul key={blocks.length} className="list-disc pl-5 space-y-0.5">{items}</ul>
      ),
    )
    list = null
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    const ul = line.match(/^\s*[-*•]\s+(.*)$/)
    if (ol || ul) {
      const ordered = !!ol
      if (!list || list.ordered !== ordered) {
        flush()
        list = { ordered, items: [] }
      }
      list.items.push((ol ?? ul)![1])
      continue
    }
    flush()
    if (!line.trim()) continue
    const h = line.match(/^#{1,3}\s+(.*)$/)
    if (h) blocks.push(<p key={blocks.length} className="font-heading font-semibold text-sm mt-1">{inline(h[1], `h${blocks.length}`)}</p>)
    else blocks.push(<p key={blocks.length}>{inline(line, `p${blocks.length}`)}</p>)
  }
  flush()
  return <div className="space-y-1.5 text-xs leading-relaxed">{blocks}</div>
}

/** Textarea con botones para dar formato sin saberse la sintaxis. */
export function RichTextEditor({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [linking, setLinking] = useState<{ url: string; s: number; e: number } | null>(null)

  const wrap = (before: string, after = before, fallback = 'texto') => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const sel = value.slice(s, e) || fallback
    const next = value.slice(0, s) + before + sel + after + value.slice(e)
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(s + before.length, s + before.length + sel.length)
    })
  }

  const prefixLines = (kind: 'ol' | 'ul' | 'h') => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const start = value.lastIndexOf('\n', s - 1) + 1
    const endIdx = value.indexOf('\n', e)
    const end = endIdx === -1 ? value.length : endIdx
    const chunk = value.slice(start, end) || (kind === 'h' ? 'Título' : 'Paso')
    const lines = chunk.split('\n').map((l, i) => {
      const clean = l.replace(/^\s*(\d+[.)]|[-*•]|#{1,3})\s+/, '')
      return kind === 'ol' ? `${i + 1}. ${clean}` : kind === 'ul' ? `- ${clean}` : `## ${clean}`
    })
    const next = value.slice(0, start) + lines.join('\n') + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => el.focus())
  }

  const startLink = () => {
    const el = ref.current
    setLinking({ url: '', s: el?.selectionStart ?? value.length, e: el?.selectionEnd ?? value.length })
  }
  const addLink = () => {
    if (!linking) return
    const url = linking.url.trim()
    if (!safeUrl(url)) return
    const text = value.slice(linking.s, linking.e)
    const md = text ? `[${text}](${url})` : url
    const before = value.slice(0, linking.s)
    onChange(before + (before && !before.endsWith('\n') && !text ? '\n' : '') + md + value.slice(linking.e))
    setLinking(null)
  }

  const btn = 'h-8 min-w-8 px-2 rounded-lg text-xs font-semibold'
  const btnStyle = { background: 'var(--color-surface-2)' }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Formato">
        <button type="button" onClick={() => wrap('**')} className={btn} style={btnStyle} title="Negrita" aria-label="Negrita"><strong>N</strong></button>
        <button type="button" onClick={() => wrap('*')} className={btn} style={btnStyle} title="Cursiva" aria-label="Cursiva"><em>C</em></button>
        <button type="button" onClick={() => prefixLines('h')} className={btn} style={btnStyle} title="Título">🔠 Título</button>
        <button type="button" onClick={() => prefixLines('ol')} className={btn} style={btnStyle} title="Pasos numerados">1️⃣ Pasos</button>
        <button type="button" onClick={() => prefixLines('ul')} className={btn} style={btnStyle} title="Lista">• Lista</button>
        <button type="button" onClick={startLink} className={btn} style={btnStyle} title="Enlace a vídeo o web">🔗 Enlace</button>
      </div>
      {linking && (
        <div className="flex gap-1.5">
          <input
            autoFocus
            type="url"
            value={linking.url}
            onChange={(e) => setLinking({ ...linking, url: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink() } }}
            placeholder="Pega el enlace: https://…"
            aria-label="Enlace"
            className="flex-1 min-w-0 rounded-xl px-3 py-1.5 text-sm"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          />
          <button type="button" onClick={addLink} disabled={!safeUrl(linking.url.trim())} className="px-3 rounded-xl text-xs font-semibold disabled:opacity-50" style={{ background: 'var(--color-jef)', color: 'var(--color-on-accent)' }}>Añadir</button>
          <button type="button" onClick={() => setLinking(null)} className="px-2 rounded-xl text-xs" aria-label="Cancelar enlace">✕</button>
        </div>
      )}
      <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={6} placeholder={placeholder} className="w-full rounded-xl px-3 py-2 text-sm font-mono" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }} />
      {value.trim() && (
        <details className="rounded-xl px-3 py-2" style={{ background: 'var(--color-surface-2)' }}>
          <summary className="text-[11px] font-semibold cursor-pointer text-[color:var(--color-text-dim)]">👀 Ver cómo queda</summary>
          <div className="pt-2"><RichText text={value} /></div>
        </details>
      )}
    </div>
  )
}

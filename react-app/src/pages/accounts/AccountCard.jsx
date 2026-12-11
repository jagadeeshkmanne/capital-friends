// Family & accounts: the pieces every tab is built from.
//   AccountCard   one person, account, policy or loan: badge, name and edit pencil on top, then its details two to a
//                 row (label above value; numbers people share have a copy button), then "More details", which opens in
//                 place. Cards in a row line up: their tops, details and "More details" lines each share a row.
//   TabBar        the tab's count and its green Add button.   Stats: a tab's three figures (Insurance, Loans).
//   AccountsEmpty nothing added yet: a picture, one line, the Add button.
// Values come already formatted and masked by the tab. A field is { label, value, copy, tone, wide, note }:
//   copy: the real value the copy button copies (also while Mask data is on); tone: 'rose' | 'big';
//   wide: spans both columns (email, notes); note: a small second line under the value.
import { Copy, Pencil, ChevronDown, Plus } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { copyText } from './accountKit'

export function AccountCard({ badge, title, sub, chip, onEdit, fields, more = [], foot }) {
  const shown = fields.filter(Boolean), extra = more.filter(Boolean)
  const Icon = badge.icon
  return (
    <article className={foot ? 'ac-k f' : 'ac-k'}>
      <header className="ac-kh">
        <span className={`ac-lg${badge.icon ? ' sq' : ''}`} style={{ '--c': badge.color }} aria-hidden="true">{Icon ? <Icon /> : badge.text}</span>
        <span className="ac-t">
          <b>{title}</b>
          <small><span>{sub}</span>{chip && <em className="ac-chip" style={{ '--c': chip.color }}>{chip.text}</em>}</small>
        </span>
        <button type="button" className="ac-edit" onClick={onEdit} aria-label={`Edit ${title}`} title="Edit"><Pencil /></button>
      </header>
      <dl className="ac-kd">{shown.map((f) => <Field key={f.label} {...f} />)}</dl>
      {foot}
      {extra.length > 0 ? (
        <details className="ac-more">
          <summary><span className="ac-mt" /><i className="n">{extra.length}</i><ChevronDown /></summary>
          <dl className="ac-kd">{extra.map((f) => <Field key={f.label} {...f} />)}</dl>
        </details>
      ) : <span />}
    </article>
  )
}

function Field({ label, value, copy, tone, wide, note }) {
  const { showToast } = useToast()
  const none = value == null || value === ''
  const doCopy = async () => {
    if (await copyText(String(copy))) showToast(`${label} copied`)
    else showToast('Could not copy. Select the text and copy it instead.', 'error')
  }
  return (
    <div className={wide ? 'ac-wide' : undefined}>
      <dt>
        <span>{label}</span>
        {copy && !none && <button type="button" className="ac-cp" onClick={doCopy} aria-label={`Copy ${label}`} title={`Copy ${label}`}><Copy /></button>}
      </dt>
      <dd className={none ? 'none' : tone}><span>{none ? 'Not added' : value}{!none && note && <small>{note}</small>}</span></dd>
    </div>
  )
}

/** an email address, which may break after the @ on a narrow card */
export function Email({ text }) {
  const s = String(text || ''), at = s.indexOf('@')
  return at > 0 ? <>{s.slice(0, at + 1)}<wbr />{s.slice(at + 1)}</> : s
}

/** "4 accounts": the number bold, the word after it */
export function Count({ n, one, many }) {
  return <><b className="n">{n}</b> {n === 1 ? one : many}</>
}

export function TabBar({ children, addLabel, onAdd }) {
  return (
    <div className="ac-bar">
      <span>{children}</span>
      <button type="button" className="ac-add" onClick={onAdd}><Plus />{addLabel}</button>
    </div>
  )
}

/** items: [{ label, value, unit: '/yr', tone: 'rose', empty: 'None' }]; a missing value shows the empty word, dimmed */
export function Stats({ items }) {
  return (
    <div className="ac-stats">
      {items.map((s) => (
        <div key={s.label}>
          <small>{s.label}</small>
          {s.value != null ? <b className={`n${s.tone ? ` ${s.tone}` : ''}`}>{s.value}{s.unit && <em>{s.unit}</em>}</b> : <b className="na">{s.empty || 'Not added'}</b>}
        </div>
      ))}
    </div>
  )
}

export function AccountsEmpty({ kind, title, text, addLabel, onAdd }) {
  return (
    <div className="ac-empty">
      <span className="ac-thumb">{THUMBS[kind]}</span>
      <p><b>{title}</b>{text}</p>
      <button type="button" className="ac-add" onClick={onAdd}><Plus />{addLabel}</button>
    </div>
  )
}

// the empty-state pictures: one for each tab
const THUMBS = {
  family: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#a78bfa" fillOpacity=".16" /><circle cx="27" cy="27" r="8" fill="#c4b5fd" />
      <path d="M13 52c0-8 6.3-13 14-13s14 5 14 13Z" fill="#a78bfa" /><circle cx="47" cy="31" r="6.5" fill="#fbcfe8" /><path d="M36 54c0-6.6 5-11 11-11s11 4.4 11 11Z" fill="#f472b6" />
      <circle cx="56" cy="20" r="7" fill="#00b386" /><path d="M56 16.5v7M52.5 20h7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg>
  ),
  bank: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#38bdf8" fillOpacity=".15" /><path d="M14 30 36 17l22 13Z" fill="#7dd3fc" />
      <rect x="17" y="32" width="38" height="3" rx="1.5" fill="#bae6fd" /><rect x="20" y="37" width="5" height="14" rx="1.5" fill="#e2e8f0" />
      <rect x="30" y="37" width="5" height="14" rx="1.5" fill="#e2e8f0" /><rect x="40" y="37" width="5" height="14" rx="1.5" fill="#e2e8f0" />
      <rect x="15" y="53" width="42" height="4" rx="2" fill="#7dd3fc" /><circle cx="54" cy="52" r="9" fill="#00b386" /><path d="M54 48v8M50 52h8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>
  ),
  investment: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#60a5fa" fillOpacity=".15" /><rect x="13" y="24" width="44" height="31" rx="6" fill="#e2e8f0" />
      <path d="M28 24v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4" stroke="#93c5fd" strokeWidth="3" fill="none" />
      <path d="M19 45l8-7 7 4 12-10" stroke="#00b386" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="46" cy="32" r="3" fill="#00b386" /></svg>
  ),
  insurance: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#22d3ee" fillOpacity=".14" /><path d="M36 13 54 20v14c0 11-7.6 19.6-18 23-10.4-3.4-18-12-18-23V20Z" fill="#a5f3fc" />
      <path d="M36 19 49 24v10c0 8-5.3 14.4-13 17.2C28.3 48.4 23 42 23 34V24Z" fill="#22d3ee" /><path d="M36 44s-7-4.1-7-9a3.6 3.6 0 0 1 7-1.6 3.6 3.6 0 0 1 7 1.6c0 4.9-7 9-7 9Z" fill="#fff" /></svg>
  ),
  loans: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#fb7185" fillOpacity=".14" /><path d="M14 35 32 20l18 15v20H14Z" fill="#fecdd3" />
      <path d="M11 37 32 19l21 18" stroke="#fb7185" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="27" y="42" width="10" height="13" rx="1.5" fill="#e11d48" />
      <circle cx="52" cy="48" r="6" fill="none" stroke="#fbbf24" strokeWidth="3" /><path d="M52 54v6M52 58h3" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" /></svg>
  ),
}

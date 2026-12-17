// Safety plan: the people the family calls first (saved in Settings › SafetyPlan.contacts), and the editor for them.
import { useState } from 'react'
import { Pencil, FolderOpen, Plus, X } from 'lucide-react'
import { useData } from '../../../context/DataContext'
import { useMask } from '../../../context/MaskContext'
import { useToast } from '../../../context/ToastContext'
import Modal, { FormActions } from '../../../components/Modal'
import { telOf } from '../../../data/insuranceEmergency'
import { readSafety, safetyValue, SAFETY_KEY, firstName } from '../../../utils/safetyPlan'
import { folderLink } from '../../../services/drive'

const TONES = ['em', 'bl', 'ro', 'vi', 'am', 'cy']
const MAX = 8

export function Contacts({ m, family, mt, mv, onEdit }) {
  const list = m.s.contacts
  const folder = m.s.folder?.id
  const names = m.docs.sharedNames.map((n) => mt(firstName(n)))
  return (
    <div className="sp-card sp-box">
      <div className="sp-bh"><span>Emergency contacts</span>{!family && <button type="button" className="sp-add" onClick={onEdit}><Pencil />{list.length ? 'Edit' : 'Add'}</button>}</div>
      {list.length || folder ? (
        <ul className="sp-ppl">
          {list.map((c, i) => (
            <li key={c.id || i}>
              <span className={`av ${TONES[i % TONES.length]}`}>{String(c.name || '?').trim().charAt(0).toUpperCase()}</span>
              <span className="sp-tx"><b>{mv(c.name, 'name')}</b>{c.who && <small>{mt(c.who)}</small>}</span>
              {c.phone ? <a href={telOf(c.phone)}>{mv(c.phone, 'mobile')}</a> : <span />}
            </li>
          ))}
          {folder && (
            <li className="fold">
              <span className="av bl"><FolderOpen /></span>
              <span className="sp-tx"><b>Family documents</b><small>{names.length ? `Opens for ${names.join(', ')}` : 'Only you can open it'}</small></span>
              <a href={folderLink(folder)} target="_blank" rel="noopener noreferrer">Open</a>
            </li>
          )}
        </ul>
      ) : <p className="sp-empty">{family ? 'No contacts added yet.' : 'Add the two or three people your family should call first: someone who knows your money, your insurance agent, your doctor.'}</p>}
    </div>
  )
}

/** add, change or remove the people to call: name, who they are, phone */
export function ContactsEditor({ open, onClose, m }) {
  return (
    <Modal open={open} onClose={onClose} title="Emergency contacts" wide>
      {open && <Editor m={m} onClose={onClose} />}
    </Modal>
  )
}

function Editor({ m, onClose }) {
  const { settings, updateSettings } = useData()
  const { masked } = useMask() || {}
  const blur = masked ? ' sensitive-blur' : ''   // "Mask sensitive data": names and phones blurred, as in the other forms
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const blank = () => ({ id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: '', who: '', phone: '' })
  const [rows, setRows] = useState(() => (m.s.contacts.length ? m.s.contacts.map((c) => ({ ...blank(), ...c })) : [blank(), blank()]))
  const [err, setErr] = useState('')
  const set = (i, k, v) => setRows((p) => p.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  async function save() {
    const keep = rows.map((r) => ({ id: r.id, name: r.name.trim(), who: r.who.trim(), phone: r.phone.trim() })).filter((r) => r.name || r.phone)
    if (keep.some((r) => !r.name)) { setErr('Each person needs a name'); return }
    setErr('')
    showBlockUI('Saving...')
    try {
      await updateSettings({ [SAFETY_KEY]: safetyValue({ ...readSafety(settings), contacts: keep }) })
      showToast('Saved')
      onClose()
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }
  return (
    <div className="sp-ce">
      <p className="sp-ce-in">The people your family should call first. They show at the top of the plan and in the monthly email.</p>
      {rows.map((r, i) => (
        <div key={r.id} className="sp-ce-r">
          <input className={blur.trim() || undefined} value={r.name} onChange={(e) => set(i, 'name', e.target.value)} placeholder="Name" aria-label={`Person ${i + 1}: name`} />
          <input className={blur.trim() || undefined} value={r.who} onChange={(e) => set(i, 'who', e.target.value)} placeholder="Who they are, e.g., brother, knows our money" aria-label={`Person ${i + 1}: who they are`} />
          <input className={blur.trim() || undefined} value={r.phone} onChange={(e) => set(i, 'phone', e.target.value)} placeholder="Phone" inputMode="tel" aria-label={`Person ${i + 1}: phone`} />
          <button type="button" className="x" onClick={() => setRows((p) => p.filter((_, j) => j !== i))} aria-label={`Remove person ${i + 1}`}><X /></button>
        </div>
      ))}
      {rows.length < MAX && <button type="button" className="sp-ce-add" onClick={() => setRows((p) => [...p, blank()])}><Plus />Add a person</button>}
      {err && <p className="cf-field-error text-xs text-rose-500">{err}</p>}
      <FormActions bar onCancel={onClose} onSubmit={save} submitLabel="Save" />
    </div>
  )
}

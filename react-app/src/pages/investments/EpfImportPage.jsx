// Import the EPF passbook (/investments/import-epf): one PDF a year and employer, all at once. They are read on this device
// (utils/epf/passbook.js), put together, checked that every year adds up, shown year by year, and saved as the person's EPF:
// a new entry, or the one they have, brought up to date.
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Globe, Download, FileStack, Upload, CheckCircle2, AlertTriangle, ExternalLink, X } from 'lucide-react'
import '../../components/forms/statement-guide.css'
import './others/epf.css'
import { FormSelect, FormInput, FormActions } from '../../components/Modal'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { matchMemberName } from '../../utils/nameMatch'
import { parsePassbook, joinPassbooks, epfEntry, savedEpf, withPut } from '../../utils/epf/passbook'
import { kindOf } from '../../utils/otherKinds'
import { isHeld } from '../../utils/held'
import { dynOf } from './others/model'
import EpfYears from './others/EpfYears'

const HOME = '/investments/epf'
const rs = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`
const fy = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`
const STEPS = [
  [Globe, 'Sign in at EPFO', <><a href="https://passbook.epfindia.gov.in/MemberPassBook/Login" target="_blank" rel="noreferrer noopener">passbook.epfindia.gov.in<ExternalLink size={12} /></a> with the UAN and password. It can also ask for an OTP from your mobile.</>],
  [Download, 'Download each year', <>Pick the employer (Member ID), then <b>Download Passbook</b> as a PDF. One PDF is one year, so get every year.</>],
  [FileStack, 'Upload them all together', <>Any order, more than one employer too. The files are read on this device.</>],
]

export default function EpfImportPage() {
  const navigate = useNavigate()
  const { activeMembers, otherInvList, addOtherInvestment, updateOtherInvestment } = useData()
  const { mv } = useMask()
  const { showToast } = useToast()
  const input = useRef(null)
  const [books, setBooks] = useState([])        // passbooks read
  const [bad, setBad] = useState([])            // [{ file, why }]
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), [saving, setSaving] = useState(false)
  const [owner, setOwner] = useState(''), [put, setPut] = useState(null), [fresh, setFresh] = useState(false)   // fresh: keep the EPF they have and add this one

  async function read(files) {
    const list = [...(files || [])]
    if (!list.length) return
    setBusy(true)
    const got = [], wrong = []
    const { readPdfLines } = await import('../../utils/cas/casPdf')
    for (const f of list) {
      try { const b = parsePassbook((await readPdfLines(f)).lines); if (b) got.push(b); else wrong.push({ file: f.name, why: 'not an EPF member passbook' }) } catch (e) { wrong.push({ file: f.name, why: e?.needsPassword ? 'locked with a password: download it again from EPFO, it has none' : e.message || 'could not be read' }) }
    }
    const people = new Set([...books, ...got].map((b) => b.uan || b.name))
    if (people.size > 1) { wrong.push({ file: 'More than one person', why: 'import one person at a time' }); setBad(wrong); setBusy(false); return }
    if (got.length && !owner) setOwner(matchMemberName(activeMembers || [], got[0].name, '')?.memberId || '')
    setBooks([...books, ...got]); setBad(wrong); setBusy(false)
  }
  const a = useMemo(() => (books.length ? joinPassbooks(books) : null), [books])
  const had = useMemo(() => (otherInvList || []).find((i) => isHeld(i) && kindOf(i) === 'epf' && i.familyMemberId === owner) || null, [otherInvList, owner])
  const into = fresh ? null : had, given = put ?? String((into && dynOf(into).movedPut) || ''), entry = useMemo(() => (books.length && owner ? epfEntry(books, { had: into, dyn: into ? dynOf(into) : {}, movedPut: Number(given) || 0, owner, ownerName: (activeMembers || []).find((m) => m.memberId === owner)?.memberName || '', employer: a?.employer || '' }) : null), [books, owner, into, given, activeMembers, a])
  const all = entry ? savedEpf(entry.dynamicFields) : withPut(a, given)      // with the years saved before
  const members = (activeMembers || []).map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))
  async function save() {
    setSaving(true)
    try {
      await (into ? updateOtherInvestment(into.investmentId, entry) : addOtherInvestment(entry))
      showToast(into ? 'EPF updated from the passbook' : 'EPF added from the passbook'); navigate(HOME)
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { setSaving(false) }
  }

  return (
    <div className="si">
      {!a && <section className="si-card"><h2>Your EPF passbook, and where it is</h2><div className="sg"><ol>{STEPS.map((s, i) => { const Icon = s[0]; return <li key={s[1]}><i><Icon size={18} /></i><div><b><small>{i + 1}</small>{s[1]}</b><p>{s[2]}</p></div></li> })}</ol>
        <p className="sg-n">Is the PF with your company’s own trust? EPFO then has no passbook with the full balance. <b>Add it by hand</b> on the EPF page.</p></div></section>}
      <section className="si-card">
        <div className={`si-drop${over ? ' over' : ''}${a ? ' small' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files) }}>
          <button type="button" className={a ? 'si-again' : 'si-pick'} disabled={busy} onClick={() => input.current?.click()}><Upload size={a ? 15 : 17} />{busy ? 'Reading…' : a ? 'Add more passbooks' : 'Choose passbook PDFs'}</button>
          {a ? <span className="si-file"><CheckCircle2 size={16} className="ep-ok" />{a.books} {a.books === 1 ? 'passbook' : 'passbooks'} read{a.adds ? ', every year adds up' : ''}</span> : <p>or drop them here, all the years at once. You see everything before anything is saved.</p>}
          <input ref={input} type="file" multiple accept="application/pdf,.pdf" className="hidden" onChange={(e) => { read(e.target.files); e.target.value = '' }} />
        </div>
        {bad.map((b) => <p key={b.file} className="ep-bad"><AlertTriangle size={14} /><span><b>{b.file}</b>: {b.why}</span><button type="button" onClick={() => setBad(bad.filter((x) => x !== b))} aria-label="Hide"><X size={14} /></button></p>)}
        {a && (<>
          <div className="ep-top">
            <div><span>Balance</span><b>{mv(rs(all.value), 'amount')}</b><small>{all.upto ? `up to ${new Date(`${all.upto}-02`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : ''}</small></div>
            <div><span>Your share</span><b>{mv(rs(all.you), 'amount')}</b></div><div><span>Employer’s share</span><b>{mv(rs(all.employerShare), 'amount')}</b></div><div><span>Interest</span>{all.gain == null ? <><b>Not known</b><small>see the moved money below</small></> : <b className="ep-ok">{mv(rs(all.gain), 'amount')}</b>}</div>
          </div>
          {all.gaps.map((g, i) => <p key={i} className="ep-bad"><AlertTriangle size={14} /><span>{g.late ? <>The passbook of <b>{fy(g.late)}</b> was printed before its interest was added. Download that year again to see it.</> : <><b>{g.from === g.to ? fy(g.from) : `${fy(g.from)} to ${fy(g.to)}`}</b> {g.from === g.to ? 'is' : 'are'} missing. The balance is right; add {g.from === g.to ? 'it' : 'them'} to see every year.</>}</span></p>)}
          <EpfYears a={all} mv={mv} />
          {all.foreign > 0 && <div className="ep-put"><span><b>{mv(rs(all.foreign), 'amount')} was moved in</b> from the company’s own PF trust, or from an account whose passbook is not here. How much of it did you and the company put in?<small>It is on the company’s yearly PF slip. The rest is shown as interest. Leave it empty if you don’t know it now.</small></span><label><FormInput type="number" inputMode="decimal" value={given} onChange={setPut} placeholder="Put in, both together" aria-label="How much of the moved money was put in" />{Number(given) > all.foreign && <small className="amb">More than what was moved in</small>}</label></div>}
          <div className="ep-who"><label><span>Whose EPF is it?</span><FormSelect value={owner} onChange={(v) => { setOwner(v); setFresh(false) }} options={members} placeholder="Pick the family member" /></label>
            {had && <div className="sx-q"><span>There is already <b>{mv(had.investmentName, 'name')}</b> of {mv(rs(had.currentValue), 'amount')}.</span><button type="button" className={fresh ? '' : 'on'} aria-pressed={!fresh} onClick={() => setFresh(false)}>Update it</button><button type="button" className={fresh ? 'on' : ''} aria-pressed={fresh} onClick={() => setFresh(true)}>Keep it, add this too</button></div>}
          </div>
          {all.pension > 0 && <p className="ep-n">The pension share (EPS), {mv(rs(all.pension), 'amount')}, is not in the balance: it pays a monthly pension after 58.</p>}
          <FormActions onCancel={() => navigate(HOME)} onSubmit={save} loading={saving} disabled={!entry} submitLabel={into ? 'Update EPF' : 'Save EPF'} />
        </>)}
      </section>
    </div>
  )
}

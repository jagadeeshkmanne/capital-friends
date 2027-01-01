// Import the NPS statement (/investments/import-nps): the NPS site's own Transaction Statement, one file a year and tier, all at once.
// They are read on this device (utils/nps/statement.js), put together, shown, and saved as the person's NPS: every contribution with
// its date (so the yearly return is known), both tiers, and today's units. A new entry, or the one they have, brought up to date.
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Globe, FileText, Download, Upload, CheckCircle2, AlertTriangle, ExternalLink, X } from 'lucide-react'
import '../../components/forms/statement-guide.css'
import './others/epf.css'
import { FormSelect, FormActions } from '../../components/Modal'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { useNps } from '../../hooks/useNps'
import { matchMemberName } from '../../utils/nameMatch'
import { parseCSV, readXlsx } from '../../utils/holdingsImport'
import { NPS_CLASS, readScheme } from '../../utils/nps'
import { joinNps, npsEntry, parseNpsStatement } from '../../utils/nps/statement'
import { paidReturn, readPaid } from '../../utils/payments'
import { kindOf } from '../../utils/otherKinds'
import { isHeld } from '../../utils/held'
import { dynOf } from './others/model'

const HOME = '/investments/nps'
const rs = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`, fy = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const STEPS = [
  [Globe, 'Sign in to your NPS account', <>With your PRAN, on <a href="https://www.npscra.proteantech.in/" target="_blank" rel="noreferrer noopener">npscra.proteantech.in<ExternalLink size={12} /></a>. If your account is with KFintech or CAMS, on their site.</>],
  [FileText, 'Open the Transaction Statement', <>It is under <b>Investment Summary</b>. Pick the tier and the financial year, then <b>Generate Statement</b>.</>],
  [Download, 'Save it as Excel, every year', <>One file is one year. Get every year since you joined, and Tier 2 if you have it. Then upload them all together.</>],
]
/** the rows of a downloaded file: CSV, .xlsx, or a web page saved with an Excel name */
async function rowsOf(f) {
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer())
  if (b[0] === 0x25 && b[1] === 0x50) throw new Error('this is the PDF. Download the Excel one from the same page')
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('an old kind of Excel file. Open it, save it as .xlsx or .csv, and pick that one')
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(await f.arrayBuffer())
  const text = (await f.text()).replace(/^\uFEFF/, '')
  return /<table/i.test(text) ? [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('tr')].map((tr) => [...tr.cells].map((c) => c.textContent)) : parseCSV(text)
}

export default function NpsImportPage() {
  const navigate = useNavigate()
  const { activeMembers, otherInvList, addOtherInvestment, updateOtherInvestment } = useData()
  const { mv } = useMask()
  const { showToast } = useToast()
  const { rows, failed } = useNps()
  const input = useRef(null)
  const [read, setRead] = useState([]), [bad, setBad] = useState([])
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), [saving, setSaving] = useState(false)
  const [owner, setOwner] = useState(''), [fresh, setFresh] = useState(false)   // fresh: keep the NPS they have and add this one

  async function take(files) {
    const list = [...(files || [])]
    if (!list.length) return
    setBusy(true)
    const got = [], wrong = []
    for (const f of list) {
      try { const s = parseNpsStatement(await rowsOf(f)); if (s) got.push(s); else wrong.push({ file: f.name, why: 'not an NPS Transaction Statement' }) } catch (e) { wrong.push({ file: f.name, why: e.message || 'could not be read' }) }
    }
    if (new Set([...read, ...got].map((s) => s.key || s.name)).size > 1) { setBad([...wrong, { file: 'More than one person', why: 'import one person at a time' }]); setBusy(false); return }
    if (got.length && !owner) setOwner(matchMemberName(activeMembers || [], got[0].name, '')?.memberId || '')
    setRead([...read, ...got]); setBad(wrong); setBusy(false)
  }
  const a = useMemo(() => (read.length ? joinNps(read) : null), [read])
  const had = useMemo(() => (otherInvList || []).find((i) => isHeld(i) && kindOf(i) === 'nps' && i.familyMemberId === owner) || null, [otherInvList, owner])
  const into = fresh ? null : had, ready = !!rows || failed
  const made = useMemo(() => (a && ready ? npsEntry(a, { had: into, dyn: into ? dynOf(into) : {}, owner, ownerName: (activeMembers || []).find((m) => m.memberId === owner)?.memberName || '', rows: rows || [] }) : null), [a, ready, into, owner, activeMembers, rows])
  const paid = made ? readPaid(made.dynamicFields) : [], back = made && !made.short ? paidReturn(paid, made.currentValue) : null, gain = made ? made.currentValue - made.investedAmount : 0
  const members = (activeMembers || []).map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))
  async function save() {
    const { short: _s, unknown: _u, ...entry } = made
    setSaving(true)
    try {
      await (into ? updateOtherInvestment(into.investmentId, entry) : addOtherInvestment(entry))
      showToast(into ? 'NPS updated from the statement' : 'NPS added from the statement'); navigate(HOME)
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { setSaving(false) }
  }

  return (
    <div className="si">
      {!a && <section className="si-card"><h2>Your NPS statement, and where it is</h2><div className="sg"><ol>{STEPS.map((s, i) => { const Icon = s[0]; return <li key={s[1]}><i><Icon size={18} /></i><div><b><small>{i + 1}</small>{s[1]}</b><p>{s[2]}</p></div></li> })}</ol>
        <p className="sg-n">Need only the units? They are in the NSDL or CDSL statement too, without the contributions: <Link to="/investments/import-statement?from=nps">import that one</Link>.</p></div></section>}
      <section className="si-card">
        <div className={`si-drop${over ? ' over' : ''}${a ? ' small' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}>
          <button type="button" className={a ? 'si-again' : 'si-pick'} disabled={busy} onClick={() => input.current?.click()}><Upload size={a ? 15 : 17} />{busy ? 'Reading…' : a ? 'Add more years' : 'Choose the statements'}</button>
          {a ? <span className="si-file"><CheckCircle2 size={16} className="ep-ok" />{a.files} {a.files === 1 ? 'statement' : 'statements'} read{a.tiers.every((t) => t.adds) ? ', all units add up' : ''}</span> : <p>or drop them here, all the years at once. They are read on this device, and you see everything before anything is saved.</p>}
          <input ref={input} type="file" multiple accept=".csv,.xlsx,.xls,text/csv" className="hidden" onChange={(e) => { take(e.target.files); e.target.value = '' }} />
        </div>
        {bad.map((b) => <p key={b.file} className="ep-bad"><AlertTriangle size={14} /><span><b>{b.file}</b>: {b.why}</span><button type="button" onClick={() => setBad(bad.filter((x) => x !== b))} aria-label="Hide"><X size={14} /></button></p>)}
        {a && !made && <p className="ep-n">Looking up today’s NPS prices…</p>}
        {made && (<>
          <div className="ep-top">
            <div><span>Value</span><b>{mv(rs(made.currentValue), 'amount')}</b><small>{made.unknown || failed ? `on ${day(a.tiers[0].on)}` : 'at today’s NPS price'}</small></div>
            <div><span>You put in</span><b>{mv(rs(made.investedAmount), 'amount')}</b><small>{paid.filter((p) => p.a > 0).length} contributions</small></div>
            <div><span>Growth</span><b className={gain >= 0 ? 'ep-ok' : ''}>{mv(rs(gain), 'amount')}</b></div>
            <div><span>Return a year</span>{back != null ? <b className="ep-ok">{(back * 100).toFixed(1)}%</b> : <><b>Not known</b><small>{made.short ? 'some years are missing' : 'after three months'}</small></>}</div>
          </div>
          {a.tiers.flatMap((t) => t.gaps.map((g) => [t, g])).map(([t, [x, y]]) => <p key={`${t.tier}${x}`} className="ep-bad"><AlertTriangle size={14} /><span>Tier {t.tier}: <b>{x === y ? fy(x) : `${fy(x)} to ${fy(y)}`}</b> {x === y ? 'is' : 'are'} missing. Add {x === y ? 'it' : 'them'} to see every contribution.</span></p>)}
          {made.short > 0 && !a.tiers.some((t) => t.gaps.length) && <p className="ep-bad"><AlertTriangle size={14} /><span><b>{mv(rs(made.short), 'amount')} went in before {fy(Math.min(...a.tiers.map((t) => t.years[0])))}</b>, by this statement. Add the earlier years to see the yearly return. The value is right without them.</span></p>}
          {a.tiers.some((t) => !t.adds) && <p className="ep-bad"><AlertTriangle size={14} /><span>The units of a scheme do not add up in one of the files. Please download that year again.</span></p>}
          {made.unknown > 0 && <p className="ep-bad"><AlertTriangle size={14} /><span>{made.unknown === 1 ? 'One scheme is' : `${made.unknown} schemes are`} not in NPS Trust’s price list, so the value stays as on the statement. Pick {made.unknown === 1 ? 'it' : 'them'} by hand on the NPS page.</span></p>}
          <div className="nps-two">{a.tiers.map((t) => (
            <div key={t.tier} className="ep-y nt n">
              <div className="h"><span>Tier {t.tier} · {day(t.on)}</span><span>Units</span><span>Value</span></div>
              {t.schemes.map((s) => { const w = readScheme(s.name); return <div key={s.name}><b><i style={{ background: NPS_CLASS[w.cls][1] }} />{w.name}<small>{w.house}</small></b><span>{mv(s.units.toLocaleString('en-IN', { maximumFractionDigits: 4 }), 'units')}</span><strong>{mv(rs(s.value), 'amount')}</strong></div> })}
              <div className="h"><span>Year</span><span>Contributions</span><span>Put in</span></div>
              {[...t.years].reverse().map((y) => { const l = t.paid.filter((p) => p.d >= `${y}-04-01` && p.d <= `${y + 1}-03-31`), inn = l.filter((p) => p.a > 0), out = l.filter((p) => p.a < 0).reduce((s, p) => s + p.a, 0), boss = inn.reduce((s, p) => s + (p.boss || 0), 0); return <div key={y}><b>{fy(y)}</b><span>{inn.length}</span><strong>{mv(rs(inn.reduce((s, p) => s + p.a, 0)), 'amount')}{boss > 0 && <small>employer {mv(rs(boss), 'amount')}</small>}{out < 0 && <small className="down">out {mv(rs(-out), 'amount')}</small>}</strong></div> })}
            </div>
          ))}</div>
          <div className="ep-who"><label><span>Whose NPS is it?</span><FormSelect value={owner} onChange={(v) => { setOwner(v); setFresh(false) }} options={members} placeholder="Pick the family member" /></label>
            {had && <div className="sx-q"><span>There is already <b>{mv(had.investmentName, 'name')}</b> of {mv(rs(had.currentValue), 'amount')}.</span><button type="button" className={fresh ? '' : 'on'} aria-pressed={!fresh} onClick={() => setFresh(false)}>Update it</button><button type="button" className={fresh ? 'on' : ''} aria-pressed={fresh} onClick={() => setFresh(true)}>Keep it, add this too</button></div>}
          </div>
          <FormActions onCancel={() => navigate(HOME)} onSubmit={save} loading={saving} disabled={!owner} submitLabel={into ? 'Update NPS' : 'Save NPS'} />
        </>)}
      </section>
    </div>
  )
}

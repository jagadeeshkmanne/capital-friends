// Import bank and card statements (/accounts/import-statement): several files at once, PDF, Excel or CSV. Each is read on this device and shows what
// was found, whether it adds up, whose account it is, and how many entries are new. A locked one asks for its password (the app first tries the
// family's own details, here). Names nobody knows are sorted once. Only the entries are saved, to the family's own sheet.
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, CircleCheck, CircleX, CreditCard, Download, FileUp, Landmark, LoaderCircle, LockKeyhole, ShieldCheck, TriangleAlert, Upload, UserPlus, X } from 'lucide-react'
import '../investments/mf/mf.css'
import '../reports/reports.css'
import './spending/spending.css'
import Modal, { FormInput, FormSelect } from '../../components/Modal'
import MemberForm from '../../components/forms/MemberForm'
import PageLoading from '../../components/PageLoading'
import { useConfirm } from '../../context/ConfirmContext'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import useSpending from '../../hooks/useSpending'
import { saveFile } from '../../utils/saveFile'
import { catOf } from '../../utils/spending'
import { importId, ownMoves } from '../../utils/spendStore'
import { matchMemberName } from '../../utils/nameMatch'
import { accountOf, onlyNew, toEntries, unknownNames, withNo } from '../../utils/statement/entries'
import { Locked, openStatement } from '../../utils/statement/open'
import { HINT_BANKS, bankInName, guesses, hintFor } from '../../utils/statement/passwords'
import { useFmt } from '../investments/mf/ui'
import { CatIcon } from './spending/CatIcon'
import PickColumns from './spending/PickColumns'
import SortNames from './spending/SortNames'

const HOME = '/accounts/budget?tab=spending', MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (d) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`, Span = ({ a, b }) => <>{day(a)}{a.slice(0, 4) !== b.slice(0, 4) && ` ${a.slice(0, 4)}`} to {day(b)}<i className="yr"> {b.slice(0, 4)}</i></>
const WHY = { scan: 'This PDF is a picture of a statement. Download the statement itself from your bank, as PDF or Excel.', table: 'No entries were found in it. Try the Excel or CSV file from your bank, or our own file below.', empty: 'No entries were found in it. Try the PDF from your bank, or our own file below.' }, NEW = '+'
let no = 0

export default function ImportSpendingPage() {
  const navigate = useNavigate(), { activeMembers, activeBanks, addMember } = useData(), S = useSpending(), { mv } = useMask(), { rs } = useFmt(), { showToast, showBlockUI, hideBlockUI } = useToast(), confirm = useConfirm(), [adding, setAdding] = useState(null)   // { id, name }: someone who is not in the family yet, for this file
  const [files, setFiles] = useState([]), [picks, setPicks] = useState({}), [over, setOver] = useState(false), [saving, setSaving] = useState(false), typed = useRef([]), input = useRef(null), people = activeMembers || [], banks = activeBanks || []
  const patch = (id, x) => setFiles((l) => l.map((f) => (f.id === id ? { ...f, ...x } : f)))

  async function read(id, file, { password = '', pick = null } = {}) {
    patch(id, { state: 'reading' })
    try {
      const r = await openStatement(file, { passwords: password ? [password, ...typed.current] : typed.current, tries: guesses({ people, accounts: banks, file: file.name }), pick })
      if (password) typed.current = [...new Set([password, ...typed.current])]
      const a = accountOf(r, { saved: S.accounts, banks, people }); patch(id, { state: r.why === 'columns' ? 'columns' : r.rows.length ? 'ok' : 'none', r, acc: a.name, who: a.who, named: a.named, known: a.known.map((k) => k.name), own: a.name }); return true
    } catch (e) { patch(id, e instanceof Locked ? { state: 'locked', wrong: !!password } : { state: 'bad', error: e.message }); return false }
  }
  async function take(list) {
    const fresh = [...(list || [])].slice(0, 40).filter((f) => !files.some((x) => x.file.name === f.name && x.file.size === f.size && x.file.lastModified === f.lastModified)).map((file) => ({ id: ++no, file, state: 'reading' })); if (input.current) input.current.value = ''
    if (!fresh.length) return; setFiles((l) => [...l, ...fresh]); for (const f of fresh) await read(f.id, f.file)
  }
  // a password that opened one file may open the others
  async function unlock(f, password) { if (!(await read(f.id, f.file, { password }))) return; for (const x of files) if (x.id !== f.id && x.state === 'locked') await read(x.id, x.file) }

  // whose it is: as found or picked, or a member added since with the name on the statement
  const list = useMemo(() => files.map((f) => (f.who || !f.named ? f : { ...f, who: matchMemberName(people, f.named)?.memberId || '' })), [files, people]), ready = useMemo(() => list.filter((f) => f.state === 'ok' && f.acc), [list]), ask = list.filter((f) => f.state === 'ok' && (!f.acc || (people.length > 0 && !f.who))).length
  const sets = useMemo(() => { const learned = { ...S.rules, ...Object.fromEntries(Object.entries(picks).map(([k, c]) => [k.replace(/\|(\d)$/, (m, d) => (d === '1' ? '+' : '')), c])) }; return onlyNew(ready.map((f) => ({ id: f.id, acc: f.acc, entries: toEntries(f.r, { acc: f.acc, who: f.who, learned, people, list: S.list }) })), S.list) }, [ready, S.list, S.rules, picks, people])
  const fileOf = new Map(), of = new Map(sets.map((s) => [s.id, s])), before = useMemo(() => onlyNew(ready.map((f) => ({ id: f.id, acc: f.acc, entries: toEntries(f.r, { acc: f.acc, who: f.who, learned: S.rules, people, list: S.list }) })), S.list), [ready, S.list, S.rules, people]), names = useMemo(() => unknownNames(before.flatMap((s) => s.fresh)), [before])
  const fresh = sets.flatMap((s, i) => s.fresh.map((e) => ({ e, i }))).map(({ e, i }) => { fileOf.set(e, i + 1); return e }), there = sets.reduce((n, s) => n + s.there.length, 0), busy = files.some((f) => f.state === 'reading'), waiting = files.filter((f) => f.state === 'locked' || f.state === 'columns').length

  // the ones that need something come first, once all are read
  const inOrder = busy ? list : [...list].sort((a, b) => (b.state === 'locked' || b.state === 'columns' ? 1 : 0) - (a.state === 'locked' || a.state === 'columns' ? 1 : 0))

  async function save() {
    if (waiting && !(await confirm(`${waiting === 1 ? 'One file is' : `${waiting} files are`} not read yet. Save the others now?`, { title: 'Save without them', confirmLabel: 'Save' }))) return
    setSaving(true)
    try {
      // the same sum out of one account and into another is the family's own money moving: both sides, also one that was saved before
      const moved = new Set(ownMoves([...S.list.filter((e) => e.date >= (fresh[0]?.date || '').slice(0, 8)), ...fresh])), now = new Date(), salt = String(Math.floor(Math.random() * 1000)).padStart(3, '0'), put = fresh.map((e) => { const o = { ...e, imp: importId(fileOf.get(e), now, salt), ...(moved.has(e) ? { cat: 'self' } : {}) }; delete o.sure; return o }), olds = S.list.filter((e) => moved.has(e)).map((e) => e.id)
      const rules = {}; for (const x of names) if (picks[x.id]) rules[x.key] = picks[x.id]
      const r = await S.add({ entries: put, rules, accounts: Object.fromEntries(ready.map((f) => [f.acc, { who: f.who || '', kind: f.r.kind }])) }); if (olds.length) await S.edit([{ ids: olds, set: { cat: 'self' } }]).catch(() => { /* they stay as they are */ })
      // what was imported before this person was in the family is theirs too
      const lost = ready.filter((f) => f.who).map((f) => ({ ids: S.list.filter((e) => e.acc === f.acc && !e.who && e.by !== 'hand').map((e) => e.id), set: { who: f.who } })).filter((c) => c.ids.length); if (lost.length) await S.edit(lost).catch(() => { /* Imported › Whose can do it */ })
      navigate(HOME, { replace: true, state: { added: { n: r.added, there: there + r.there, imps: r.imps } } })
    } catch (e) { showToast(e.message || 'Could not save. Please try again.', 'error'); setSaving(false) }
  }
  // someone on a statement who is not in the family yet: added here, and the statement is theirs
  async function addPerson(data) { showBlockUI('Saving...'); try { const r = await addMember(data), name = data.memberName.trim(); if (r?.success === false) throw new Error(r.message || ''); setFiles((l) => l.map((f) => (f.id === adding.id || (adding.name && f.named === adding.name && !f.who) ? { ...f, who: r?.memberId || '', named: name } : f))); setAdding(null); if (r?.inviteWarning) showToast(`Added. The sheet was not shared with this email: ${r.inviteWarning}`, 'warning', 6000); else showToast(`${name.split(/\s+/)[0]} is in your family now`) } catch (e) { showToast(e.message || 'Could not add. Please try again.', 'error') } finally { hideBlockUI() } }
  const template = () => saveFile(new Blob(['\ufeffDate,Details,Money out,Money in,Balance\r\n05-12-2026,Swiggy,450,,24550\r\n07-12-2026,Salary,,85000,109550\r\n'], { type: 'text/csv' }), 'Capital Friends statement.csv')

  if (S.error) return <div className="mf-page"><div className="mf-card sp-empty"><b>{S.error}</b><div><button type="button" className="mf-btn" onClick={S.again}>Try again</button></div></div></div>
  if (!S.ready) return <PageLoading title="Getting ready" cards={2} />
  const Drop = <div className={`is-drop${over ? ' over' : ''}${files.length ? ' s' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}>
    {!files.length && <Upload size={26} />}{!files.length && <b>Bank and card statements, as many as you like</b>}<button type="button" className="mf-btn pri" onClick={() => input.current?.click()}><FileUp size={16} />{files.length ? 'Add more files' : 'Choose files'}</button><span>{files.length ? 'PDF, Excel or CSV' : 'PDF, Excel or CSV. Different banks and months can go together.'}</span>
    <input ref={input} type="file" multiple hidden accept=".pdf,.xls,.xlsx,.csv,.tsv,.txt,.html,.htm,application/pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => take(e.target.files)} data-testid="statements" /></div>
  return (
    <div className="mf-page is">
      {Drop}
      {!files.length && <div className="is-how"><div><Landmark size={18} /><span><b>Where to get them</b>In your bank&apos;s app or net banking, open Statements and download a PDF or Excel file. Card statements are in the card section.</span></div><div><LockKeyhole size={18} /><span><b>With a password?</b>Bring the file as it is. The app tries your family&apos;s own details, or you type it once.</span></div><div><ShieldCheck size={18} /><span><b>Read on this device</b>The files and passwords are never uploaded. Only the entries go to your own Google Sheet.</span></div></div>}
      {inOrder.map((f) => <FileCard key={f.id} f={f} set={of.get(f.id)} people={people} mv={mv} rs={rs} onPatch={(x) => patch(f.id, x)} onDrop={() => setFiles((l) => l.filter((x) => x.id !== f.id))} onUnlock={(p) => unlock(f, p)} onPick={(pick) => read(f.id, f.file, { pick })} onAddMember={() => setAdding({ id: f.id, name: f.named || '' })} />)}
      {names.length > 0 && <section className="mf-card is-sort"><h3>What were these for?</h3><p>{names.length === 1 ? 'One name is' : `${names.length} names are`} new to the app. Pick once and it remembers. You can also leave them for later.</p><SortNames names={names} value={picks} onPick={(x, k) => setPicks((o) => ({ ...o, [x.id]: k }))} rs={rs} mv={mv} /></section>}
      {(files.length === 0 || files.some((f) => f.state === 'none' || f.state === 'bad')) && <button type="button" className="is-own" onClick={template}><Download size={16} /><span><b>Your bank&apos;s file cannot be read?</b>Put the entries in our own file and choose it here: Date, Details, Money out, Money in, Balance.</span></button>}
      {files.length > 0 && <div className="is-bar"><span className="n">{busy ? 'Reading…' : fresh.length ? <><b>{fresh.length} new {fresh.length === 1 ? 'entry' : 'entries'}</b>{there > 0 && ` · ${there} here already`}{ask > 0 ? <em> · pick whose {ask === 1 ? 'one of them is' : `${ask} of them are`}</em> : waiting > 0 && ` · ${waiting} ${waiting === 1 ? 'file waits' : 'files wait'} for you`}</> : there > 0 && !waiting ? <b>All {there} entries are here already</b> : ask ? <b>Pick whose it is</b> : waiting ? <b>{waiting} {waiting === 1 ? 'file waits' : 'files wait'} for you</b> : <b>Nothing to save yet</b>}</span><button type="button" className="mf-btn" onClick={() => navigate(HOME)}>Cancel</button><button type="button" className="mf-btn pri" disabled={!fresh.length || busy || saving || ask > 0} onClick={save}>{saving ? 'Saving…' : 'Save'}</button></div>}
      <Modal open={!!adding} onClose={() => setAdding(null)} title="Add Family Member" wide>{adding && <MemberForm name={adding.name} onSave={addPerson} onCancel={() => setAdding(null)} />}</Modal>
    </div>
  )
}

function FileCard({ f, set, people, mv, rs, onPatch, onDrop, onUnlock, onPick, onAddMember }) {
  const [show, setShow] = useState(false), [n, setN] = useState(12), r = f.r, I = r?.kind === 'card' ? CreditCard : Landmark, p = r?.proof, off = new Set(p?.off || []), rows = set?.entries || []
  const proof = !p ? null : p.ok ? [CircleCheck, 'ok', p.how === 'balance' ? 'Every entry fits the balance' : 'It adds up to the bill'] : p.ok === null ? [Check, '', 'The file has no balance to check with'] : p.how === 'balance' ? [TriangleAlert, 'warn', `${off.size || p.of - p.good} of ${p.of} do not fit the balance. Please look at ${off.size === 1 ? 'it' : 'them'}.`] : [TriangleAlert, 'warn', 'It could not be checked with the bill. Please look through the entries.'], P = proof?.[0]
  const names = [...new Set([...(f.own ? [f.own] : []), ...(f.known || []), ...(f.acc && f.acc !== NEW ? [f.acc] : [])])]
  return (
    <section className={`mf-card is-f ${f.state}`}>
      <header>{f.state === 'reading' ? <LoaderCircle size={20} className="spin" /> : f.state === 'ok' ? <i className="is-i"><I size={17} /></i> : f.state === 'locked' ? <i className="is-i lock"><LockKeyhole size={16} /></i> : f.state === 'columns' ? <i className="is-i lock"><TriangleAlert size={16} /></i> : <i className="is-i bad"><CircleX size={17} /></i>}
        <span className="t"><b>{f.state === 'ok' ? f.acc || r.bank || 'Statement' : f.file.name}</b><small className="n">{f.state === 'reading' ? 'Reading…' : f.state === 'ok' ? <>{r.rows.length} entries · <Span a={r.from} b={r.to} /></> : f.state === 'locked' ? 'Needs its password' : f.state === 'columns' ? 'Show the app which column is which' : f.state === 'none' ? WHY[r.why] || WHY.table : f.error}</small></span>
        {set && <span className="is-n n">{set.fresh.length ? <b>{set.fresh.length} new</b> : <b className="old">Nothing new</b>}{set.there.length > 0 && set.fresh.length > 0 && <small>{set.there.length} here already</small>}</span>}
        <button type="button" onClick={onDrop} aria-label={`Leave out ${f.file.name}`}><X size={17} /></button></header>
      {f.state === 'locked' && <Lock f={f} onUnlock={onUnlock} />}
      {f.state === 'columns' && <PickColumns grid={r.grid} onRead={onPick} />}
      {f.state === 'ok' && <>
        <div className="is-two">
          <label className={f.acc ? '' : 'need'}><span>Account</span>{f.acc !== undefined && f.naming ? <FormInput value={f.said ?? ''} onChange={(v) => onPatch({ said: v, acc: withNo(v, r.last4) })} placeholder="e.g., HDFC savings" autoFocus /> : <FormSelect value={f.acc} onChange={(v) => onPatch(v === NEW ? { acc: '', naming: true } : { acc: v })} placeholder="Which account is it?" options={[...names.map((x) => ({ value: x, label: x })), { value: NEW, label: 'Another account…' }]} />}</label>
          <label className={f.who ? '' : 'need'}><span>Whose</span><FormSelect value={f.who} onChange={(v) => (v === NEW ? onAddMember() : onPatch({ who: v }))} placeholder="Whose is it?" options={[...people.map((m) => ({ value: m.memberId, label: mv(m.memberName, 'name') })), { value: NEW, label: people.length ? 'Someone else, add to family…' : 'Add to family…' }]} /></label>
        </div>
        {f.named && !f.who && <div className="is-new"><UserPlus size={17} /><span>On the statement: <b>{mv(f.named, 'name')}</b>, not in your family yet.</span><button type="button" onClick={onAddMember}>Add to family</button></div>}
        <div className="is-p">{P && <span className={proof[1]}><P size={15} />{proof[2]}</span>}{rows.length > 0 && <button type="button" aria-expanded={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'See'} the entries<ChevronDown size={15} /></button>}</div>
        {show && <div className="is-l">{rows.slice(0, n).map((e, i) => <div key={i} className={off.has(i) ? 'off' : ''}><span className="d n">{day(e.date)}</span><CatIcon k={e.cat} small /><span className="t"><b>{mv(e.name, 'name')}</b><small>{catOf(e.cat).name}{set.there.includes(e) ? ' · here already' : ''}</small></span><span className={`v n${e.amount > 0 ? ' up' : ''}`}>{e.amount > 0 ? '+' : ''}{rs(Math.abs(e.amount))}</span></div>)}{rows.length > n && <button type="button" className="rp-more" onClick={() => setN(n + 50)}>Show more · {rows.length - n} left</button>}</div>}
      </>}
    </section>
  )
}

function Lock({ f, onUnlock }) {
  const [v, setV] = useState(''), [bank, setBank] = useState(() => bankInName(f.file.name)), h = hintFor(bank), card = /card|credit/i.test(f.file.name), say = h && (card ? h.card || h.account : h.account || h.card)
  return (
    <form className="is-lock" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onUnlock(v.trim()) }}>
      <div><FormInput type="text" value={v} onChange={setV} placeholder="The file's password" aria-label="The file's password" autoComplete="off" autoCapitalize="none" spellCheck={false} /><button type="submit" className="mf-btn pri" disabled={!v.trim()}>Open</button></div>
      {f.wrong && <p className="bad" role="alert">That password does not open it. Capital and small letters matter.</p>}
      <p>{say ? <><b>{bank}</b> usually takes {say}.{!card && h.card && h.account && h.card !== h.account ? <> For a card: {h.card}.</> : null}</> : 'The bank’s email says how its password is made: often your Customer ID, or letters of your name with your date of birth.'}</p>
      <label><span>Bank</span><FormSelect value={bank} onChange={setBank} placeholder="Which bank is it?" options={HINT_BANKS.map((b) => ({ value: b, label: b }))} /></label>
    </form>
  )
}

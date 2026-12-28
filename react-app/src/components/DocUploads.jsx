// A record's documents, on its own form: a member's PAN, Aadhaar and the rest (into their own folder), a policy's document
// and e-card, a loan's sanction letter, the property papers, an account's statement (into Family › Insurance, Loans,
// Property, Investments) in the family's Google Drive folder (pages/accounts/safety/useDocStore.js). The Safety plan's Documents tab lists them all and opens
// this form for one that is missing (?ask=doc~person~key): that one is marked here, with a note on what to upload.
// One of member, policy, loan, property, account: the record as saved (a new one gets its papers once it is saved).
// A member's optional papers are not listed until one is added ("Add another document"); the rest list every paper.
import { useEffect, useRef, useState } from 'react'
import { Check, Upload, Plus, Lock, Trash2, CircleAlert, ExternalLink } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useDocStore, useFolderState } from '../pages/accounts/safety/useDocStore'
import { memberDocs, policyDocs, loanDocs, propertyDocs, accountDocs, folderOf, FAMILY_TYPES } from '../utils/safetyPlan'
import { fileLink } from '../services/drive'
import './doc-uploads.css'

/** the document the plan sent the family here for: { person, key }, or null */
function askedFor() {
  if (typeof window === 'undefined') return null
  const a = new URLSearchParams(window.location.search).get('ask') || ''
  const [k, person, ...key] = a.split('~')
  return k === 'doc' && person && key.length ? { person, key: key.join('~') } : null
}

/** the record's papers, or why there are none yet: { docs, empty, types } */
function papersOf({ member, policy, loan, property, account }, data, extra) {
  if (member) return member.memberId ? { docs: memberDocs(member, extra), types: true } : { empty: 'Save the member first: then their PAN, Aadhaar and other papers can be added here.' }
  if (policy) return policy.policyId ? { docs: policyDocs(policy, data.members) } : { empty: 'Save the policy first: then the policy document can be added here.' }
  if (loan) return loan.liabilityId ? { docs: loanDocs(loan, { loans: data.liabilityList, otherInvList: data.otherInvList, members: data.members }) } : { empty: 'Save the loan first: then the sanction letter can be added here.' }
  if (property) return { docs: propertyDocs(property, data.members) }
  if (account) return account.accountId ? { docs: accountDocs(account, data.members) } : { empty: 'Save the account first: then its statement can be added here.' }
  return {}
}

/** a key for a paper the family names: x and the time, short */
const newKey = () => `x${Date.now().toString(36)}`

/** "Add another document": a type from the list (PAN, Voter ID, Passport...), or one they name; then its file */
export function AddPaper({ person, spare, onPick, adding, setAdding, own, setOwn }) {
  if (adding === 'other') return (
    <div className="du-add">
      <input className="kd-in" autoFocus value={own} onChange={(e) => setOwn(e.target.value)} placeholder="e.g., Car RC, Gas connection, Rent agreement" aria-label="Name of the document"
        onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(''); setOwn('') } }} />
      <button type="button" className="du-b up" disabled={!own.trim()} onClick={() => onPick({ person, key: newKey(), label: own.trim(), newOwn: true })}><Upload />Choose file</button>
      <button type="button" className="du-lk" onClick={() => { setAdding(''); setOwn('') }}>Cancel</button>
    </div>
  )
  return (
    <label className="du-add">
      <Plus />
      <select className="kd-in" value="" onChange={(e) => { const k = e.target.value; if (k === 'other') setAdding('other'); else { const d = spare.find((x) => x.key === k); if (d) onPick(d) } }} aria-label="Add another document">
        <option value="">Add another document</option>
        {spare.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
        <option value="other">Another document (name it)</option>
      </select>
    </label>
  )
}

/** in the Documents tab, a paper to add from the list, or one they name: a person's own (into their folder), or the
 *  family's (family: marriage certificate, ration card, a Will's copy, a car's RC; into Family › Other papers) */
export function AddPaperFor({ member, family = false }) {
  const store = useDocStore()
  const [adding, setAdding] = useState('')
  const [own, setOwn] = useState('')
  const pending = useRef(null)
  const fileRef = useRef(null)
  if ((!family && !member?.memberId) || !store.canUpload) return null
  const s = store.s
  const person = family ? 'family' : member.memberId
  const listed = (d) => (!!d.req && !(s.skip?.[d.person] || []).includes(d.key)) || (s.need?.[d.person] || []).includes(d.key) || !!s.docs?.[d.person]?.[d.key]?.id
  const types = family ? FAMILY_TYPES.map(([key, label, why]) => ({ person, key, label, why, at: { page: 'safety' } })) : memberDocs(member, s.extra).filter((d) => !d.own)
  const spare = types.filter((d) => !listed(d))
  const pick = (d) => { pending.current = d; fileRef.current?.click() }
  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    const d = pending.current
    pending.current = null
    if (f && d && (await store.upload(d.person, d, f, !!d.newOwn))) { setAdding(''); setOwn('') }
  }
  return (<>
    <AddPaper person={person} spare={spare} onPick={pick} adding={adding} setAdding={setAdding} own={own} setOwn={setOwn} />
    <input ref={fileRef} type="file" accept="application/pdf,image/*" hidden onChange={onFile} />
  </>)
}

export default function DocUploads({ title = 'Documents', ...record }) {
  const data = useData()
  const store = useDocStore()
  const { canUpload, upload, remove, placeOf, s } = store
  // a folder deleted from Drive took its files with it: they show as not there (the next upload starts a new folder)
  const gone = useFolderState(s.folder?.id, canUpload) === 'gone'
  const fileOf = (person, key) => (gone ? null : store.fileOf(person, key))
  const { docs, empty, types = false } = papersOf(record, data || {}, s.extra)
  const [asked] = useState(askedFor)
  const [adding, setAdding] = useState('')        // the type picked in "Add another document" ('other': one they name)
  const [own, setOwn] = useState('')
  const pending = useRef(null)
  const fileRef = useRef(null)
  const hlRef = useRef(null)
  const has = (d) => !!fileOf(d.person, d.key)?.id
  const skipped = (d) => (s.skip?.[d.person] || []).includes(d.key)
  // needed: one every person should have (unless they do not have it), or one the family marked as needed
  const need = (d) => (!!d.req && !skipped(d)) || (s.need?.[d.person] || []).includes(d.key)
  // a member's optional papers show once added (uploaded, or marked as needed); the rest are in the list to add from
  const rows = (docs || []).filter((d) => !types || need(d) || d.own || has(d) || (asked && asked.person === d.person && asked.key === d.key))
  const spare = types ? (docs || []).filter((d) => !rows.includes(d) && !d.own) : []
  const hit = asked && rows.find((d) => d.person === asked.person && d.key === asked.key)
  const hitKey = hit ? `${hit.person}:${hit.key}` : ''
  useEffect(() => { if (hitKey) setTimeout(() => hlRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250) }, [hitKey])

  const pick = (d) => { pending.current = d; fileRef.current?.click() }
  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    const d = pending.current
    pending.current = null
    if (!f || !d) return
    if (await upload(d.person, d, f, !!d.newOwn)) { setAdding(''); setOwn('') }
  }
  if (!docs) return empty ? <div className="du"><div className="du-h"><b>{title}</b></div><p className="du-note">{empty}</p></div> : null
  if (!docs.length) return null
  const person = docs[0]?.person
  const where = person ? placeOf(folderOf(person, docs[0].key)) : 'the family folder'
  return (
    <div className="du">
      <div className="du-h"><b>{title}</b><small>In {where} in {canUpload ? 'your' : 'the family’s'} Google Drive{canUpload && !(hit && !has(hit)) && <span className="du-k"> · photo or PDF</span>}</small></div>
      {hit && !has(hit) && <p className="du-ask"><CircleAlert /><span>Upload the {hit.label} here: <span className="du-k">a photo or a PDF.</span></span></p>}
      <ul className="du-l">
        {rows.map((d) => {
          const file = fileOf(d.person, d.key), on = !!file?.id, isHit = hit === d
          return (
            <li key={`${d.person}:${d.key}`} ref={isHit ? hlRef : undefined} className={`du-r${isHit ? ' hl' : ''}`}>
              <span className="du-n"><b>{d.label}</b>{d.why && <small>{d.why}{types && !on && need(d) && d.req && canUpload && <> · <button type="button" className="du-lk"
                onClick={() => store.skipDoc(d.person, d.key, true)}>Doesn’t have one</button></>}</small>}</span>
              <span className={`du-pl ${on ? 'y' : need(d) ? 'n' : 'o'}`}>{on ? <><Check />Uploaded</> : need(d) ? 'Needed' : 'Optional'}</span>
              <span className="du-a">
                {on && <a className="du-b" href={fileLink(file.id)} target="_blank" rel="noopener noreferrer">View<ExternalLink /></a>}
                {canUpload && <button type="button" className={`du-b${on ? '' : ' up'}`} onClick={() => pick(d)}>{on ? 'Replace' : <><Upload />Upload</>}</button>}
                {canUpload && (on || d.own) && <button type="button" className="du-x" aria-label={`Remove ${d.label}`} onClick={() => remove(d.person, d, !!d.own)}><Trash2 /></button>}
              </span>
            </li>
          )
        })}
      </ul>
      {types && canUpload && <AddPaper person={person} spare={spare} onPick={pick} adding={adding} setAdding={setAdding} own={own} setOwn={setOwn} />}
      {!canUpload && <p className="du-note"><Lock />The family folder is in another member’s Google Drive: only they can add files.</p>}
      <input ref={fileRef} type="file" accept="application/pdf,image/*" hidden onChange={onFile} />
    </div>
  )
}

// Safety plan › Documents: every paper the family needs in one compact list (utils/safetyPlan.js documentList): each
// person's own (PAN, Aadhaar, licence, education), and the family's kind by kind (Insurance, Loans, Property,
// Investments, Other papers). Each is kept with its own record and uploaded on that record's form
// (components/DocUploads.jsx): a missing one's Upload opens that form with a note on what to add. The files are in one
// Google Drive folder in the owner's Drive, named for the family, with the family's sheet in it: a folder for each person
// and Family with a folder for each kind (useDocStore.js). Only the people picked in Share can open it; the app keeps no
// copy. On opening, the folder is looked up once: if it was deleted or put in the trash, the page says so; otherwise
// everything is put in its place (tidy). One person at a time, then Family (a tab each, with how many needed papers are in).
// What is too private to upload (where the property papers or the original Will are, how to open the phone) is never
// written down: the owner only ticks that the family knows.
// Family view shows what is there, each with View, and where the rest of what the family needs is kept.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderOpen, Check, Upload, Share2, Lock, Pencil, CircleAlert, ExternalLink, Users, Camera } from 'lucide-react'
import { useData } from '../../../context/DataContext'
import { useToast } from '../../../context/ToastContext'
import { useMask } from '../../../context/MaskContext'
import Modal, { FormActions, FormField, FormInput } from '../../../components/Modal'
import { readSafety, safetyValue, SAFETY_KEY, firstName, isKid, docLink } from '../../../utils/safetyPlan'
import { folderState, restoreFolder, sharedWith, shareWith, unshare, fileLink, folderLink, OLD_FOLDER_NAME } from '../../../services/drive'
import { useDocStore, markFolder } from './useDocStore'
import { AddPaperFor } from '../../../components/DocUploads'


export default function Documents({ m, family, mt, answer }) {
  const navigate = useNavigate()
  const store = useDocStore()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const { members } = useData()
  const { list, counts: listed, canUpload, sharedNames, folderOwner } = m.docs
  const s = m.s
  const [sharing, setSharing] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('share') === '1')
  const [places, setPlaces] = useState(false)
  const [state, setState] = useState(null)      // the folder in Drive: 'ok' | 'trashed' | 'gone'
  const [who, setWho] = useState(null)          // whose papers are shown (null: the first with one missing)
  const folderId = s.folder?.id
  const owner = (members || []).find((x) => String(x.email || '').toLowerCase() === folderOwner)
  const tidy = useRef(store.tidy)
  const labels = useRef({})   // each paper's name now, so its file is named the same in Drive
  useEffect(() => {
    tidy.current = store.tidy
    labels.current = Object.fromEntries(list.flatMap((p) => p.groups.flatMap((g) => g.docs.map((d) => [`${d.person}:${d.key}`, d.label]))))
  })
  const [folderName, setFolderName] = useState('')

  // is the folder still there? (once per opening; only the person whose Drive holds it can look) Then the files
  // uploaded before each person had a folder move into theirs.
  useEffect(() => {
    if (!folderId || !canUpload) return undefined
    let live = true
    folderState(folderId).then((f) => {
      if (!live) return
      const v = !f ? 'gone' : f.trashed ? 'trashed' : 'ok'
      setState(v); markFolder(folderId, v)
      if (f?.name) setFolderName(f.name)
      if (f && !f.trashed) tidy.current(labels.current)
    }).catch(() => {})
    return () => { live = false }
  }, [folderId, canUpload])

  // a folder deleted from Drive took its files with it: they show as not there (the next upload starts a new one)
  const gone = state === 'gone'
  const counts = gone ? { ...listed, have: 0, per: Object.fromEntries(Object.entries(listed.per).map(([k, v]) => [k, { ...v, have: 0 }])) } : listed
  const fileOf = (person, d) => (gone ? null : s.docs?.[person]?.[d.key] || null)
  async function restore() {
    showBlockUI('Restoring the folder...')
    try { await restoreFolder(folderId); setState('ok'); markFolder(folderId, 'ok'); showToast('The folder is back in your Drive') } catch (err) { showToast(err.message || 'Could not restore it', 'error') } finally { hideBlockUI() }
  }
  // a paper kept for everyone (no record of its own): uploaded right here, into the Family folder
  const fileRef = useRef(null)
  const pending = useRef(null)
  const pick = (d) => { pending.current = d; fileRef.current?.click() }
  async function onFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    const d = pending.current
    pending.current = null
    if (f && d) await store.upload('family', d, f, !!d.newOwn)
  }

  const shareText = sharedNames.length ? `opens for ${sharedNames.map((n) => mt(firstName(n))).join(', ')}` : 'only you can open it'
  const spouse = m.spouse
  const pct = counts.need ? Math.round((counts.have / counts.need) * 100) : 100
  const knows = s.knows || {}
  // each tab: a person's own papers, or the family's kind by kind (Family view: only what is there)
  const groups = list.map((p) => {
    const sections = p.groups.map((g) => ({ ...g, docs: g.docs.filter((d) => !family || fileOf(p.key, d)?.id) })).filter((g) => g.docs.length)
    return { p, sections, docs: sections.flatMap((g) => g.docs) }
  }).filter((g) => g.docs.length || (g.p.family && !family))
  const missingIn = (g) => g.docs.some((d) => d.req && !fileOf(g.p.key, d)?.id)
  // a property (or a home loan) in the app: its soft copy is a paper like any other; where the originals are, the family knows
  const hasProperty = list.some((p) => p.family && p.groups.some((g) => g.docs.some((d) => d.key === 'property')))
  const sel = groups.find((g) => g.p.key === who) || groups.find(missingIn) || groups[0]
  return (
    <section className="sp-card">
      <div className="sp-sh">
        <span className="sp-ic lg bl"><FolderOpen /></span>
        <span className="sp-tx"><b>Family documents</b><small>{folderId ? `“${!folderName || folderName === OLD_FOLDER_NAME ? store.topName : folderName}” in ${canUpload ? 'your' : `${owner ? mt(firstName(owner.memberName)) : 'the family'}’s`} Google Drive: a folder for each person, and Family for insurance, loans, property and more · ${shareText}` : 'Upload one to start a folder in your Google Drive: a folder for each person'}</small></span>
        <span className="sp-hbs">
          {folderId && !gone && <a className="sp-ob sp-shb" href={folderLink(folderId)} target="_blank" rel="noopener noreferrer">Open folder<ExternalLink /></a>}
          {!family && folderId && canUpload && !gone && <button type="button" className="sp-ob sp-shb" onClick={() => setSharing(true)}><Share2 />Share</button>}
        </span>
      </div>
      {state === 'trashed' && !family && <div className="sp-note"><CircleAlert /><span>The folder is in your Google Drive&rsquo;s trash.</span><button type="button" onClick={restore}>Restore it</button></div>}
      {state === 'gone' && !family && <div className="sp-note"><CircleAlert /><span>The folder is no longer in your Google Drive. The next upload starts a new one; share it again after that.</span></div>}
      {!canUpload && !family && <div className="sp-note"><Lock /><span>The folder is in {owner ? mt(firstName(owner.memberName)) : 'another family member'}&rsquo;s Google Drive, so only they can add files.</span></div>}
      {!family && counts.need > 0 && (
        <div className="sp-dprog"><b>{counts.have} of {counts.need}</b><span className="bar"><i style={{ width: `${pct}%` }} /></span><small>needed papers uploaded</small></div>
      )}
      {!family && canUpload && !gone && <p className="sp-dtip"><Camera />A phone photo or a PDF of each paper is enough.</p>}

      {groups.length > 0 ? (<>
        <div className="sp-dpk" role="tablist" aria-label="Whose papers">
          {groups.map((g, i) => {
            const c = counts.per[g.p.key] || { have: 0, need: 0 }
            return (
              <button key={g.p.key} type="button" role="tab" aria-selected={g === sel} className={g === sel ? 'on' : ''} onClick={() => setWho(g.p.key)}>
                <span className={`av ${g.p.family ? 'fam' : `t${i % 5}`}`}>{g.p.family ? <Users /> : String(mt(firstName(g.p.name)) || '?').charAt(0).toUpperCase()}</span>
                <span className="nm">{g.p.family ? 'Family' : mt(firstName(g.p.name))}</span>
                {!family && c.need > 0 && <small className={c.have >= c.need ? 'ok' : ''}>{c.have}/{c.need}</small>}
              </button>
            )
          })}
        </div>
        <div className="sp-dt" role="table" aria-label={`${sel.p.family ? 'Family' : mt(firstName(sel.p.name))}’s documents`}>
          <div className="sp-dth" role="row"><span role="columnheader">Document</span><span role="columnheader">Status</span><span /></div>
          {sel.sections.flatMap((g) => [sel.p.family && <div key={`h:${g.folder}`} className="sp-dgh" role="row"><b>{g.title}</b><small>{g.docs.length}</small></div>, ...g.docs.map((d) => {
            const p = sel.p, file = fileOf(p.key, d), on = !!file?.id
            const here = d.at?.page === 'safety'
            return (
              <div key={d.key} className="sp-dr" role="row">
                <span className="sp-dn" role="cell"><b>{mt(d.label)}</b>{d.why && <small>{d.why}{!family && !on && d.req && d.at?.page === 'family' && canUpload && <> · <button type="button" className="sp-nl"
                  onClick={() => store.skipDoc(p.key, d.key, true)}>Doesn’t have one</button></>}</small>}</span>
                <span role="cell" className="sp-dsc"><span className={`sp-pl ${on ? 'y' : d.req ? 'n' : 'o'}`}>{on ? <><Check />Uploaded</> : d.req ? 'Needed' : 'Optional'}</span></span>
                <span role="cell" className="sp-da">
                  {on ? <a className="sp-db" href={fileLink(file.id)} target="_blank" rel="noopener noreferrer">View</a>
                    : family ? null : (here ? (canUpload && <button type="button" className="sp-db up" onClick={() => pick({ ...d })}><Upload />Upload</button>)
                      : <button type="button" className="sp-db up" onClick={() => navigate(docLink(d))}><Upload />Upload</button>)}
                </span>
              </div>
            )
          })])}
          {sel.p.family && !sel.docs.length && <p className="sp-empty sp-dempty">Insurance, loans and the home’s papers show here once they are in the app.</p>}
        </div>
      </>) : <p className="sp-empty sp-dempty">{family ? 'No documents uploaded yet.' : 'Add the family in Members: then each person’s papers are listed here.'}</p>}

      {!family && canUpload && sel && !gone && (
        <div className="sp-dopt">
          {sel.p.family ? <AddPaperFor family /> : <AddPaperFor member={(members || []).find((x) => x.memberId === sel.p.key)} />}
        </div>
      )}

      <div className="sp-dgh sp-dgw"><b>Where things are kept</b></div>
      <Where title="Will" what="Does your family know where the original is?" note={s.places?.will} knows={knows.will === 'yes'} family={family} mt={mt}
        onKnow={answer ? () => answer('knows', 'will', 'yes') : null} onEdit={() => setPlaces(true)} />
      {hasProperty && <Where title="Original property papers" what="The sale deed and tax receipts: does your family know where they are?" note={s.places?.property}
        knows={knows.property === 'yes'} family={family} mt={mt} onKnow={answer ? () => answer('knows', 'property', 'yes') : null} onEdit={() => setPlaces(true)} />}
      <Where title="Phones and email" what="Does your family know how to open them?" note={s.places?.devices} knows={knows.devices === 'yes'} family={family} mt={mt}
        onKnow={answer ? () => answer('knows', 'devices', 'yes') : null} onEdit={() => setPlaces(true)} />
      <div className="sp-dr">
        <span className="sp-dn"><b>Capital Friends</b><small>{spouse ? (spouse.email ? `${mt(firstName(spouse.memberName))} signs in with their own Google account` : `Add ${mt(firstName(spouse.memberName))}’s email in Members, so they can sign in`) : 'Each member signs in with their own Google account'}</small></span>
        <span className="sp-dsc"><span className={`sp-pl ${spouse?.email ? 'y' : 'n'}`}>{spouse?.email ? <><Check />Ready</> : 'Not yet'}</span></span>
        <span className="sp-da">{!family && spouse && !spouse.email && <button type="button" className="sp-db up" onClick={() => navigate(`/accounts/family?edit=${spouse.memberId}&ask=fam:${spouse.memberId}:email`)}>Add</button>}</span>
      </div>
      <div className="sp-dr">
        <span className="sp-dn"><b>{canUpload ? 'Google account' : `${owner ? mt(firstName(owner.memberName)) : 'The folder owner'}’s Google account`}</b>
          <small>Google’s Inactive Account Manager passes {canUpload ? 'your' : 'that'} Drive to the family</small></span>
        <span className="sp-dsc"><span className={`sp-pl ${s.iam === 'yes' ? 'y' : 'n'}`}>{s.iam === 'yes' ? <><Check />Set up</> : 'Not yet'}</span></span>
        <span className="sp-da">{!family && canUpload && (s.iam === 'yes'
          ? answer && <button type="button" className="sp-db" onClick={() => answer('iam', null, '')}>Undo</button>
          : <a className="sp-db up" href="https://myaccount.google.com/inactive" target="_blank" rel="noopener noreferrer">Set up<ExternalLink /></a>)}</span>
      </div>
      <div className="sp-privacy"><Lock /><span>The files stay in your own Google Drive, in a folder only the people you pick can open. Capital Friends keeps no copy, and emails carry only the folder&rsquo;s link.</span></div>

      <input ref={fileRef} type="file" accept="application/pdf,image/*" hidden onChange={onFile} />
      <Modal open={sharing} onClose={() => setSharing(false)} title="Share the documents folder">
        {sharing && <ShareSheet m={m} folderId={folderId} onClose={() => setSharing(false)} />}
      </Modal>
      <Modal open={places} onClose={() => setPlaces(false)} title="Where things are kept">
        {places && <PlacesSheet s={s} hasProperty={hasProperty} onClose={() => setPlaces(false)} />}
      </Modal>
    </section>
  )
}

/** a paper kept for everyone (a car's RC, a rent agreement): named, then its file picked */

// a phone number written in a note ("Mrs Rao (98480 55667)"), hidden like the others while Mask sensitive data is on
const hideNumbers = (t) => String(t).replace(/\d[\d\s-]{5,}\d/g, (x) => `${'•'.repeat(Math.max(3, x.replace(/\D/g, '').length - 3))}${x.replace(/\D/g, '').slice(-3)}`)
/** where something is kept: only that the family knows (and a note, if the owner wants one) */
function Where({ title, what, note, knows, family, onKnow, onEdit, mt }) {
  const { masked } = useMask() || {}
  const ok = knows || !!note
  return (
    <div className="sp-dr">
      <span className="sp-dn"><b>{title}</b><small>{note ? <span className={masked ? 'sensitive-blur' : undefined}>{mt(masked ? hideNumbers(note) : note)}</span> : knows ? 'Your family knows' : what}</small></span>
      <span className="sp-dsc"><span className={`sp-pl ${ok ? 'y' : 'n'}`}>{ok ? <><Check />Family knows</> : 'Not yet'}</span></span>
      <span className="sp-da">{!family && (ok ? <button type="button" className="sp-db" onClick={onEdit}><Pencil />Edit</button>
        : onKnow && <button type="button" className="sp-db up" onClick={onKnow}><Check />They know</button>)}</span>
    </div>
  )
}

/** pick who can open the folder: family members with an email; Google emails them the link */
function ShareSheet({ m, folderId, onClose }) {
  const { settings, updateSettings, members } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const { mv } = useMask()
  const now = new Set(m.s.folder?.shared || [])
  const withEmail = (x) => String(x.email || '').includes('@') && String(x.email).toLowerCase() !== m.me
  // everyone in Members with an email (grown-ups get it by themselves; a child only when ticked here, or at 18), and anyone
  // it is shared with now (even if no longer in Members) so they can be taken off
  const people = (members || []).filter((x) => withEmail(x) && (x.status !== 'Inactive' || now.has(x.memberId)))
  const [pick, setPick] = useState(() => new Set(now))
  async function save() {
    showBlockUI('Sharing...')
    try {
      const perms = await sharedWith(folderId)
      const byEmail = Object.fromEntries(perms.filter((x) => x.emailAddress).map((x) => [x.emailAddress.toLowerCase(), x]))
      for (const x of people) {
        const e = String(x.email).toLowerCase(), now = byEmail[e]
        if (pick.has(x.memberId) && !now) await shareWith(folderId, x.email)
        if (!pick.has(x.memberId) && now && now.role !== 'owner') await unshare(folderId, now.id)
      }
      const next = readSafety(settings)
      // a grown-up taken off here stays off (the app shares with grown-ups by itself); ticked again, they are back
      const low = (e) => String(e || '').trim().toLowerCase()
      const offNow = people.filter((x) => !pick.has(x.memberId) && x.status !== 'Inactive' && !isKid(x)).map((x) => low(x.email))
      const onNow = new Set(people.filter((x) => pick.has(x.memberId)).map((x) => low(x.email)))
      const noShare = [...new Set([...(next.folder?.noShare || []).map(low).filter((e) => !onNow.has(e)), ...offNow])]
      const sharedAs = Object.fromEntries(people.filter((x) => pick.has(x.memberId)).map((x) => [x.memberId, low(x.email)]))
      next.folder = { ...next.folder, shared: [...pick].filter((id) => people.some((x) => x.memberId === id)), sharedAs, noShare }
      await updateSettings({ [SAFETY_KEY]: safetyValue(next) })
      showToast(pick.size ? 'Shared. Google emails them the link.' : 'Only you can open it now')
      onClose()
    } catch (err) { showToast(err.message || 'Could not share it', 'error') } finally { hideBlockUI() }
  }
  return (
    <div className="sp-ds">
      <p className="sp-ds-n">They can open everything in the folder: each person’s papers, the Family folder, and your family sheet. Google emails them the link.</p>
      <p className="sp-ds-n">Every grown-up in Members with an email gets it by themselves, as soon as they are added. A child gets it at 18 (by the date of birth in Members), or now if you tick them. Untick anyone who should not.</p>
      {people.length ? people.map((x) => (
        <label key={x.memberId} className="kd-ck sp-sh-r"><input type="checkbox" checked={pick.has(x.memberId)} onChange={(e) => setPick((p) => { const n = new Set(p); if (e.target.checked) n.add(x.memberId); else n.delete(x.memberId); return n })} />
          <span><b>{mv(x.memberName, 'name')}</b><small>{mv(x.email, 'email')}{x.status === 'Inactive' ? ' · no longer in Members' : isKid(x) ? ' · a child' : ''}</small></span></label>
      )) : <p className="sp-ds-n">Add an email for your spouse or another grown-up in Members first.</p>}
      <FormActions bar onCancel={onClose} onSubmit={save} submitLabel="Save" disabled={!people.length} />
    </div>
  )
}

/** what the family knows (the Will's original, the phone and email), and an optional note; never a password */
function PlacesSheet({ s, hasProperty, onClose }) {
  const { settings, updateSettings } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const [will, setWill] = useState(s.places?.will || '')
  const [devices, setDevices] = useState(s.places?.devices || '')
  const [kw, setKw] = useState(s.knows?.will === 'yes')
  const [kd, setKd] = useState(s.knows?.devices === 'yes')
  const [prop, setProp] = useState(s.places?.property || '')
  const [kp, setKp] = useState(s.knows?.property === 'yes')
  async function save() {
    showBlockUI('Saving...')
    try {
      const next = readSafety(settings)
      next.places = { ...next.places, will: will.trim(), devices: devices.trim(), ...(hasProperty ? { property: prop.trim() } : {}) }
      next.knows = { ...next.knows, will: kw ? 'yes' : '', devices: kd ? 'yes' : '', ...(hasProperty ? { property: kp ? 'yes' : '' } : {}) }
      await updateSettings({ [SAFETY_KEY]: safetyValue(next) })
      showToast('Saved')
      onClose()
    } catch (err) { showToast(err.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }
  return (
    <div className="space-y-4">
      <p className="sp-ds-n">Some things are too private to write down anywhere. Tell your family, then tick here: the plan only needs to know that they know.</p>
      <label className="kd-ck"><input type="checkbox" checked={kw} onChange={(e) => setKw(e.target.checked)} />My family knows where the original Will is</label>
      <label className="kd-ck"><input type="checkbox" checked={kd} onChange={(e) => setKd(e.target.checked)} />My family knows how to open my phone and email</label>
      {hasProperty && <label className="kd-ck"><input type="checkbox" checked={kp} onChange={(e) => setKp(e.target.checked)} />My family knows where the original property papers are</label>}
      <FormField label="A note for the family (optional)"><FormInput sensitive value={will} onChange={setWill} placeholder="e.g., Ask our lawyer, Mrs Rao" /></FormField>
      <FormField label="About the phone and email (optional)"><FormInput sensitive value={devices} onChange={setDevices} placeholder="e.g., Ananya knows where the sealed envelope is" /></FormField>
      {hasProperty && <FormField label="About the property papers (optional)"><FormInput sensitive value={prop} onChange={setProp} placeholder="e.g., Ananya knows; a copy is with our lawyer" /></FormField>}
      <p className="sp-ds-n">Never write a password, PIN or locker number here.</p>
      <FormActions bar onCancel={onClose} onSubmit={save} submitLabel="Save" />
    </div>
  )
}

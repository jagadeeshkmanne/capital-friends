// The part of the PPF form that reads a file: our Excel template, or the account's statement from the bank. It is read on this device (utils/ppf/file.js)
import { useRef, useState } from 'react'
import { CheckCircle2, Download, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react'
import { FormInput } from '../Modal'
import { saveFile } from '../../utils/saveFile'
import { Locked, readPpfFile, template } from '../../utils/ppf/file'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
// said: what was read, worked out by the form: { text, note, warn, bad: [{ row, why }] }
export default function PpfFile({ onRead, said }) {
  const input = useRef(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [lock, setLock] = useState(null), [pw, setPw] = useState('')
  async function read(file, passwords = []) {
    if (!file) return
    setBusy(true); setErr('')
    try { onRead(await readPpfFile(file, { passwords })); setLock(null); setPw('') } catch (e) {
      if (e instanceof Locked) { setLock(file); setErr(passwords.length ? 'That password does not open it. Please try again.' : '') } else { setLock(null); setErr(e?.message || 'This file could not be read.') }
    } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  const get = async () => { try { await saveFile(new Blob([await template()], { type: XLSX }), 'PPF deposits.xlsx') } catch { setErr('The template could not be saved on this device.') } }
  return (
    <div className="ppf-f">
      <p><FileSpreadsheet size={18} /><span><b>Or from a file</b><small>Your bank’s PPF statement (PDF, Excel or CSV), or our Excel template for a passbook. What is here already is not added twice.</small></span></p>
      <div><button type="button" disabled={busy} onClick={() => input.current?.click()}><Upload size={15} />{busy ? 'Reading…' : 'Choose a file'}</button><button type="button" onClick={get}><Download size={15} />Get the template</button></div>
      <input ref={input} type="file" hidden accept=".xlsx,.xls,.csv,.pdf,.txt" aria-label="PPF file" onChange={(e) => read(e.target.files?.[0])} />
      {lock && <form onSubmit={(e) => { e.preventDefault(); if (pw) read(lock, [pw]) }}><FormInput type="password" value={pw} onChange={setPw} placeholder="Its password" /><button type="submit" disabled={!pw || busy}>Open</button></form>}
      {lock && !err && <small className="h">This PDF has a password. Your bank’s email says what it is. It is used once and not kept.</small>}
      {err && <p className="w"><TriangleAlert size={15} /><span>{err}</span></p>}
      {said && !err && !lock && <div aria-live="polite"><p className="ok"><CheckCircle2 size={15} /><span>{said.text}{said.note && <small>{said.note}</small>}</span></p>
        {said.warn && <p className="w"><TriangleAlert size={15} /><span>{said.warn}</span></p>}
        {said.bad.length > 0 && <p className="w"><TriangleAlert size={15} /><span>Not read: {said.bad.slice(0, 4).map((b) => `row ${b.row} (${b.why})`).join(', ')}{said.bad.length > 4 ? ` and ${said.bad.length - 4} more` : ''}.</span></p>}</div>}
    </div>
  )
}

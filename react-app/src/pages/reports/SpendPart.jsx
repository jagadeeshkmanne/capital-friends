// Spending in a report: what came in and went out, by kind, by month, by shop … from the statements (Income & expenses › Actual spending). The
// tables are the ones of its PDF and Excel file (utils/spendTables.js), drawn as they are. It loads only when it is ticked.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useFmt } from '../investments/mf/ui'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], FEW = 15
const Head = ({ I, title, note }) => <header className="rp-h"><I size={17} /><h2>{title}</h2>{note && <small>{note}</small>}<span className="g" /></header>
export function Spending({ S, spend, title, I, phone, mv }) {
  const { inr, rs } = useFmt(), amt = phone ? inr : rs
  if (S.error) return <><Head I={I} title={title} /><div className="mf-card rp-e">{S.error} <button type="button" className="rp-link" onClick={S.again}>Try again</button></div></>
  if (!S.ready) return <><Head I={I} title={title} /><div className="mf-card rp-e">Loading your spending…</div></>
  if (!S.list.length) return <><Head I={I} title={title} /><div className="mf-card rp-e">No spending yet. <Link className="rp-link" to="/accounts/import-statement">Import a bank or card statement</Link></div></>
  const { top, tables, name } = spend
  return (
    <><Head I={I} title={title} note={name} />
      <div className="mf-card rp-g n"><div className="rp-sumr">{top.map(([n, x]) => <span key={n}>{n === 'Left' && x < 0 ? 'Short' : n} <b className={x < 0 ? 'down' : ''}>{amt(Math.abs(x))}</b></span>)}</div></div>
      <div className="rp-tbs">{tables.map((t) => <Table key={t.key} t={t} amt={amt} phone={phone} mv={mv} />)}</div></>
  )
}
function Table({ t, amt, phone, mv }) {
  const [all, setAll] = useState(false), cols = t.cols.map((c, i) => ({ ...c, i })).filter((c) => !phone || !c.no), body = t.rows.filter((r) => r.kind !== 'net'), foot = t.rows.filter((r) => r.kind === 'net'), rows = all ? body : body.slice(0, FEW)
  const show = (v, c) => (v == null || v === '' ? '' : c.k === 'rs' ? amt(v) : c.k === 'pct' ? `${v >= 10 || v === 0 ? Math.round(v) : v.toFixed(1)}%` : c.k === 'date' ? `${v.getDate()} ${MON[v.getMonth()]}${phone ? '' : ` ${v.getFullYear()}`}` : c.k === 'num' ? v.toLocaleString('en-IN') : /^(name|person|account or card)$/i.test(c.t) ? mv(v, 'name') : v), cls = (c) => (c.k === 'text' || (c.k === 'date' && !c.i) ? 'l' : undefined)
  const line = (r, k) => <tr key={k} className={r.kind === 'net' ? 'net' : undefined}>{cols.map((c) => <td key={c.i} className={cls(c)}>{!c.i && r.color && <i style={{ background: r.color }} />}{show(r.cells[c.i], c)}</td>)}</tr>
  return (
    <section className={`mf-card rp-tb n${t.narrow ? ' half' : ''}`}><h3>{t.title}{t.note && <small>{t.note}</small>}</h3>
      <table><thead><tr>{cols.map((c) => <th key={c.i} className={cls(c)}>{c.t}</th>)}</tr></thead><tbody>{rows.map(line)}{foot.map((r, i) => line(r, `f${i}`))}</tbody></table>
      {body.length > FEW && <button type="button" className="rp-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${body.length}`}</button>}</section>
  )
}

// An Excel or CSV file whose columns have names the app does not know: its first rows, with what each column is over it. The app guesses from
// what is in them; the person corrects it once.
import { useMemo, useState } from 'react'
import { guessColumns } from '../../../utils/statement/sheets'

const KINDS = [['', 'Not needed'], ['date', 'Date'], ['text', 'Details'], ['out', 'Money out'], ['in', 'Money in'], ['amt', 'Amount'], ['mark', 'Dr or Cr'], ['bal', 'Balance']]
export default function PickColumns({ grid, onRead }) {
  const g = useMemo(() => guessColumns(grid), [grid]), [at, setAt] = useState(g.kinds), rows = grid.slice(g.first, g.first + 5), set = (i, k) => setAt((a) => a.map((x, j) => (j === i ? k : k && x === k ? '' : x))), fine = at.includes('date') && (at.includes('amt') || at.includes('out') || at.includes('in'))
  return (
    <div className="is-cols"><div><table><thead><tr>{at.map((k, i) => <th key={i}><select value={k} onChange={(e) => set(i, e.target.value)} aria-label={`Column ${i + 1}`} className={k ? 'on' : ''}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></th>)}</tr></thead><tbody>{rows.map((r, j) => <tr key={j}>{at.map((_, i) => <td key={i}>{String(r[i] ?? '').slice(0, 40)}</td>)}</tr>)}</tbody></table></div>
      <p>{fine ? 'Right? Then read it.' : 'Pick the date, and the money out and in (or one amount).'}</p><button type="button" className="mf-btn pri" disabled={!fine} onClick={() => onRead({ row: g.first - 1, ...Object.fromEntries(at.map((k, i) => [k, i]).filter(([k]) => k)) })}>Read it</button></div>
  )
}

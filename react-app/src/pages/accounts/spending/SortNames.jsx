// Names nobody has sorted yet, the biggest first: pick what each was for, and the next one opens by itself. What is picked is remembered for
// the same name. names: [{ id, name, n, total, into, texts }]; value: { id: category }.
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { catOf } from '../../../utils/spending'
import CatPicker, { CatIcon } from './CatIcon'

export default function SortNames({ names, value, onPick, few = 6, rs, mv }) {
  const [open, setOpen] = useState(() => names[0]?.id || ''), [all, setAll] = useState(false), shown = all ? names : names.slice(0, few)
  const pick = (x, k) => { onPick(x, k); setOpen(shown.find((y) => y.id !== x.id && !value[y.id])?.id || '') }
  return (
    <div className="sn">
      {shown.map((x) => { const c = value[x.id], on = open === x.id; return (
        <div key={x.id} className={`sn-r${on ? ' on' : ''}`}>
          <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : x.id)}><CatIcon k={c || 'other'} /><span className="t"><b>{mv(x.name, 'name')}</b><small className="n">{x.n > 1 ? `${x.n} times · ` : ''}{rs(x.total)}{x.into ? ' came in' : ''}</small></span>{c ? <em>{catOf(c).name}</em> : <em className="ask">Pick</em>}<ChevronDown size={16} /></button>
          {on && <div className="sn-in"><p>{mv(x.texts[0], 'name')}</p><CatPicker value={c} onPick={(k) => pick(x, k)} into={x.into} /></div>}
        </div>) })}
      {names.length > few && <button type="button" className="rp-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${names.length - few} more`}</button>}
    </div>
  )
}

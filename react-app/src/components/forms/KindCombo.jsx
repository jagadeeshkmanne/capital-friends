// "What for": one field that is both a list and a box to type in. Tap it and every kind shows; type and the list
// narrows (by name and by everyday words: "petrol" finds Fuel & travel). Pick one, or just type your own name:
// a name that matches no kind is saved as Other with that name. Under the field, where it will be counted.
// The list opens in the form's flow, not floating: a dialog would cut off a floating list.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, Search } from 'lucide-react'
import { detectKind, kindMatches } from '../../utils/budget'
import { useMask } from '../../context/MaskContext'

export default function KindCombo({ kinds, words, icons, name, kind, onType, onPick, placeholder, groupOf, fallbackIcon }) {
  const { masked } = useMask() || {}   // a line's name can name a person ("Salary – Ravi"): blurred like the other forms' fields
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [query, setQuery] = useState(null)   // null: show every kind (the field still shows a picked name)
  const box = useRef(null), list = useRef(null), id = useId()
  const shown = useMemo(() => kindMatches(kinds.filter(([k]) => k !== 'other'), words, query || ''), [kinds, words, query])
  const typed = String(query || '').trim()
  const exact = typed && kinds.some(([, n]) => n.toLowerCase() === typed.toLowerCase())
  const rows = [...shown.map(([k, n]) => ({ k, n })), ...(typed && !exact ? [{ k: 'custom', n: typed }] : [])]
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => { if (box.current && !box.current.contains(e.target)) { setOpen(false); setQuery(null) } }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [hi, open])

  const choose = (r) => {
    if (r.k === 'custom') onType(r.n, detectKind(kinds, words, r.n))
    else onPick(r.k)
    setOpen(false); setQuery(null)
  }
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setHi((h) => Math.min(rows.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
    else if (e.key === 'Enter' && open && rows[hi]) { e.preventDefault(); choose(rows[hi]) }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQuery(null) }   // closes the list, not the dialog
    else if (e.key === 'Tab' && open) { setOpen(false); setQuery(null) }   // on to the next field: what was typed stays
  }
  const Icon = String(name || '').trim() ? icons[kind] || fallbackIcon : Search
  const label = (kinds.find(([k]) => k === kind) || [])[1] || 'Other'
  const group = groupOf ? groupOf(kind) : ''
  return (
    <div className="kc" ref={box}>
      <div className={`kc-field${open ? ' open' : ''}`}>
        <span className="kc-ic" aria-hidden="true">{Icon && <Icon />}</span>
        <input id={id} className={masked && !open ? 'sensitive-blur' : undefined} role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list" autoComplete="off"
          value={query ?? name} placeholder={placeholder}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKey}
          onChange={(e) => { const v = e.target.value; setQuery(v); setHi(0); setOpen(true); onType(v, detectKind(kinds, words, v)) }} />
        <button type="button" className="kc-chev" tabIndex={-1} aria-label="Show all" onClick={() => { setQuery(null); setHi(0); setOpen((o) => !o) }}><ChevronDown /></button>
      </div>
      {open && rows.length > 0 && (
        <ul className="kc-list" role="listbox" id={`${id}-l`} ref={list}>
          {rows.map((r, i) => {
            const I = r.k === 'custom' ? Plus : icons[r.k] || fallbackIcon
            return (
              <li key={r.k + r.n} role="option" aria-selected={i === hi} className={r.k === 'custom' ? 'custom' : ''}
                onPointerDown={(e) => e.preventDefault()} onClick={() => choose(r)} onMouseEnter={() => setHi(i)}>
                <span className="kc-oi">{I && <I />}</span>
                <span className="kc-on">{r.k === 'custom' ? <>Use &ldquo;{r.n}&rdquo;</> : r.n}</span>
                {r.k !== 'custom' && r.k === kind && !query && <Check className="kc-ok" />}
                {r.k === 'custom' && <small>{(() => { const d = detectKind(kinds, words, r.n); return d === 'other' ? 'as Other' : `counts as ${(kinds.find(([k]) => k === d) || [])[1]}` })()}</small>}
              </li>
            )
          })}
        </ul>
      )}
      {!open && String(name || '').trim() && <p className="kc-as">Counted as <b>{label}</b>{group ? <> &middot; {group}</> : null}</p>}
    </div>
  )
}

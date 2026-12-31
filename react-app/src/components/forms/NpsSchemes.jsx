// The schemes of an NPS account: the fund house, the scheme (its tier, its class, and how it was opened) and the units, as
// the NPS statement prints them. Each is priced from NPS Trust's list, so the account's value follows the market by itself.
import { Plus, X } from 'lucide-react'
import { FormSelect, FormInput } from '../Modal'
import { npsHouses, npsHolding } from '../../utils/nps'

const CLS = ['E', 'C', 'G', 'A', 'X'], PLAN = ['regular', 'direct', 'gs'], SAY = { regular: '', direct: ' · Direct', gs: ' · Govt staff' }
const rs = (v, d = 0) => `\u20b9${v.toLocaleString('en-IN', { maximumFractionDigits: d })}`
const day = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }
const options = (rows, house) => rows.filter((r) => r.house === house)
  .sort((a, b) => a.tier - b.tier || CLS.indexOf(a.cls) - CLS.indexOf(b.cls) || PLAN.indexOf(a.plan) - PLAN.indexOf(b.plan) || a.name.localeCompare(b.name))
  .map((r) => ({ value: r.id, label: `Tier ${r.tier} · ${r.name}${SAY[r.plan]}` }))

export default function NpsSchemes({ value, onChange, rows, error }) {
  const list = value.length ? value : [{ id: '', units: '' }]
  const set = (k, patch) => onChange(list.map((s, i) => (i === k ? { ...s, ...patch } : s)))
  const houses = npsHouses(rows).map((h) => ({ value: h, label: h })), h = npsHolding(list, rows)
  return (
    <div className="rounded-lg bg-[var(--bg-inset)] p-3 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-[var(--text-secondary)]">Schemes and units</p>
        {h.total > 0 && <p className="text-xs text-[var(--text-muted)]">Today <b className="text-sm font-semibold text-emerald-400 tabular-nums">{rs(h.total)}</b></p>}
      </div>
      {list.map((s, k) => {
        const row = h.list[k]?.row, house = s.house || row?.house || ''
        return (
          <div key={k} className="grid grid-cols-[1fr_auto] gap-2 border-t border-[var(--border-light)] pt-3 first-of-type:border-0 first-of-type:pt-0">
            <div className="grid grid-cols-2 sm:grid-cols-[1fr_1.7fr_1fr] gap-2 min-w-0">
              <FormSelect value={house} onChange={(v) => set(k, { house: v, id: '' })} options={houses} placeholder="Fund house" />
              <FormInput type="number" inputMode="decimal" value={s.units} onChange={(v) => set(k, { units: v })} placeholder="Units" aria-label="Units" className="sm:order-3" />
              <div className="col-span-2 sm:col-span-1 min-w-0"><FormSelect value={s.id} onChange={(v) => set(k, { id: v })} options={house ? options(rows, house) : []} placeholder={house ? 'Tier and scheme' : 'Pick the fund house first'} /></div>
              {row && <p className="col-span-2 sm:col-span-3 text-[11.5px] text-[var(--text-dim)] tabular-nums">{rs(row.nav, 4)} a unit on {day(row.on)}{Number(s.units) > 0 && <> · <b className="font-semibold text-[var(--text-secondary)]">{rs(h.list[k].value)}</b></>}</p>}
            </div>
            <button type="button" aria-label="Take this scheme out" onClick={() => onChange(list.filter((_, i) => i !== k))} className={`self-start mt-2 p-1 text-[var(--text-dim)] hover:text-[var(--text-primary)] ${list.length > 1 || s.id ? '' : 'invisible'}`}><X size={16} /></button>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => onChange([...list, { id: '', units: '', house: list[list.length - 1]?.house || h.list[list.length - 1]?.row?.house || '' }])} className="flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"><Plus size={14} />Add another scheme</button>
        <span className="text-[11px] text-[var(--text-dim)]">All of it is in your NPS statement</span>
      </div>
      {error && <p className="text-xs text-[var(--accent-rose)]">{error}</p>}
    </div>
  )
}

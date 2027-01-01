// NPS: one account with its split (equity, company bonds, government bonds), then Tier 1 and Tier 2, every scheme with its units,
// today's price and value; and every scheme of the family in one list. Prices are NPS Trust's of the last working day.
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import './epf.css'
import { NPS_CLASS } from '../../../utils/nps'
import { Tap, useFmt, ListTools, Hl } from '../mf/ui'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (iso) => { const [, m, d] = String(iso).split('-').map(Number); return m && d ? `${d} ${MON[m - 1]}` : '' }
const ORDER = ['E', 'C', 'G', 'A', 'X'], PLAN = { direct: 'Direct', gs: 'Govt staff', regular: '' }
const TIERS = [[1, 'Tier 1', 'For retirement'], [2, 'Tier 2', 'Take out any time']]
const price = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
const units = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 4 })
const first = (s) => String(s || '').trim().split(/\s+/)[0]
const nameOf = (row) => `${row.name}${PLAN[row.plan] ? ` · ${PLAN[row.plan]}` : ''}`

export function NpsDetail({ r, mv, edit }) {
  const { inr } = useFmt()
  const list = (r.nps?.list || []).filter((s) => s.row && s.units > 0), sum = list.reduce((s, x) => s + x.value, 0)
  const by = ORDER.map((c) => ({ c, v: list.filter((s) => s.row.cls === c).reduce((s, x) => s + x.value, 0) })).filter((x) => x.v > 0)
  const share = (v) => { const p = (v / sum) * 100; return p < 1 ? '<1%' : `${Math.round(p)}%` }
  return (
    <section className="mf-card np one">
      {list.length > 0 ? (<>
        <div className="np-split">
          <div className="oi-split" role="img" aria-label={by.map((x) => `${NPS_CLASS[x.c][0]} ${share(x.v)}`).join(', ')}>{by.map((x) => <i key={x.c} style={{ flexGrow: Math.max(x.v / sum, 0.006), background: NPS_CLASS[x.c][1] }} />)}</div>
          <div className="oi-leg n">{by.map((x) => <span key={x.c}><i style={{ background: NPS_CLASS[x.c][1] }} />{NPS_CLASS[x.c][0]} <b>{share(x.v)}</b></span>)}</div>
        </div>
        <div className="np-tiers">{TIERS.map(([t, name, say]) => {
          const mine = list.filter((s) => s.row.tier === t).sort((a, b) => ORDER.indexOf(a.row.cls) - ORDER.indexOf(b.row.cls) || b.value - a.value)
          return mine.length > 0 && (
            <div key={t} className="np-t">
              <div className="np-th"><b>{name}</b><span>{say}</span><em className="n">{inr(mine.reduce((s, x) => s + x.value, 0))}</em></div>
              {mine.map((s) => (
                <div key={s.id} className="np-r"><i style={{ background: NPS_CLASS[s.row.cls][1] }} /><span><b>{nameOf(s.row)}</b><small className="n">{mv(units(s.units), 'units')} units × {price(s.row.nav)}</small></span><strong className="n">{inr(s.value)}</strong></div>
              ))}
            </div>
          )
        })}</div>
        <p className="np-f">{r.monthly > 0 && <>{inr(r.monthly)} goes in every month · </>}Price of {day(r.nps.on)}, from NPS Trust{!r.paid.length && <> · <Link className="ep-ask" to="/investments/import-nps">Import your NPS statement</Link> or <button type="button" className="ep-ask" onClick={() => edit(r.i)}>add your past payments</button> to see the yearly return</>}{r.short > 0 && <> · {inr(r.short)} of contributions are from years that are not here. <Link className="ep-ask" to="/investments/import-nps">Add those statements</Link> to see the yearly return</>}</p>
      </>) : (
        <button type="button" className="np-add" onClick={() => edit(r.i)}><Plus size={16} /><span><b>Add the schemes and units once</b><small>Then the value follows the daily NPS price by itself. They are on the NPS statement.</small></span></button>
      )}
    </section>
  )
}

/** every scheme of every account, as Mutual Funds lists its funds */
export function NpsSchemeList({ schemes, everyone, mv, open }) {
  const { inr } = useFmt()
  const total = schemes.reduce((s, x) => s + x.value, 0), pc = (x) => `${Math.round((x.value / total) * 100)}%`
  const say = (x) => [`Tier ${x.tier}`, x.row.house, everyone && x.who && mv(first(x.who), 'name')].filter(Boolean).join(' · ')
  const Dot = ({ x }) => <i className="oi-ic" style={{ '--c': NPS_CLASS[x.row.cls][1] }}><b>{x.row.cls === 'X' ? 'N' : x.row.cls}</b></i>
  return (
    <ListTools group="oi-nps" items={schemes.map((x) => ({ ...x, sortName: x.row.name, nav: x.row.nav }))} sorts={['value', 'name']} ph="Search scheme, pension fund or person" noun={['scheme', 'schemes']} text={(x) => `${x.row.name} ${x.row.house} tier ${x.tier} ${x.who}`}
      render={(x, terms) => (
        <Tap key={x.key} className="mf-card mf-pc" onClick={() => open({ p: x.i.investmentId })}>
          <div className="mf-pch"><Dot x={x} /><span className="t"><b><Hl text={nameOf(x.row)} terms={terms} /></b><small>{say(x)}</small></span><ChevronRight size={16} /></div>
          <div className="mf-pcv n"><b>{inr(x.value)}</b><span>{pc(x)} of the NPS</span></div>
          <div className="mf-kp n"><div><small>Units</small><b>{mv(units(x.units), 'units')}</b></div><div><small>Price</small><b>{price(x.row.nav)}</b></div><div><small>Price of</small><b>{day(x.row.on)}</b></div></div>
        </Tap>
      )}
      table={{ key: (x) => x.key, open: (x) => open({ p: x.i.investmentId }), cols: [['value', 'Value'], ['units', 'Units'], ['nav', 'Price today'], ['share', 'Share']], widths: { units: 'minmax(110px, 1fr)', nav: 'minmax(110px, 1fr)', share: '70px' },
        name: (x, terms) => <div className="mf-tn2"><Dot x={x} /><span className="t"><b><Hl text={nameOf(x.row)} terms={terms} /></b><small className="mut">{say(x)}</small></span></div>,
        cell: (key, x) => (key === 'value' ? <b>{inr(x.value)}</b> : key === 'units' ? <>{mv(units(x.units), 'units')}</> : key === 'nav' ? <>{price(x.row.nav)}<small className="mut">{day(x.row.on)}</small></> : <>{pc(x)}</>) }} />
  )
}

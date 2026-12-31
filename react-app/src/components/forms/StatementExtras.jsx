// Bonds, government securities, gold bonds and NPS found in a depository statement (utils/cas/dematExtras.js): whose they are,
// a tick for each, whether it is new or updates the one already here, and the details the statement does not say.
import { ScrollText, Coins, Umbrella, Landmark } from 'lucide-react'
import { FormSelect } from '../Modal'
import { formatINR } from '../../data/familyData'
import './statement-guide.css'

const KIND = { bond: ['#60a5fa', ScrollText], gov: ['#60a5fa', Landmark], gold: ['#fbbf24', Coins], nps: ['#34d399', Umbrella] }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : '' }
const rs = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const PAYS = { Monthly: 'every month', Quarterly: 'every 3 months', 'Half-yearly': 'every 6 months', Yearly: 'every year', 'At maturity': 'at maturity' }
function about(x, mv) {
  if (x.kind === 'nps') return x.schemes.map((s) => `${s.row ? `Tier ${s.row.tier} · ${s.row.name}` : s.name}: ${s.units.toLocaleString('en-IN')} units × ${rs(s.nav)}`)
  const qty = x.kind === 'gold' ? `${x.qty} g` : `${x.qty} ${x.qty === 1 ? 'bond' : 'bonds'}`
  return [`${mv(qty, 'text')} × ${rs(x.price)}`, [x.rate > 0 && `${x.rate}% interest${x.pays ? `, paid ${PAYS[x.pays] || x.pays}` : ''}`, x.matures && `matures ${day(x.matures)}`].filter(Boolean).join(' · ')].filter(Boolean)
}

export default function StatementExtras({ items, gone = [], owner, ownerOptions, onOwner, off, onTick, paid, onPaid, fix, onFix, onLink, npsSeen, loadingNps, mv }) {
  if (!items.length && !gone.length && !npsSeen) return null
  const total = items.reduce((s, x) => s + x.value, 0)
  return (
    <section className="sx" aria-label="Bonds, gold bonds and NPS">
      <div className="sx-h">
        <div><b>Bonds, gold bonds and NPS</b><p>{items.length ? <>{items.length} found · {mv(formatINR(total), 'amount')} · each goes to its own page</> : npsSeen ? 'Found on the summary page of the statement' : 'None in this statement'}</p></div>
        {items.length + gone.length > 0 && <div className="who"><FormSelect value={owner} onChange={onOwner} options={ownerOptions} placeholder="Whose are they?" /></div>}
      </div>
      {items.map((x) => {
        const [c, I] = KIND[x.kind], on = !off.has(x.key), f = fix[x.key] || {}
        return (
          <div key={x.key} className={`sx-r${on ? '' : ' off'}`} onClick={(e) => { if (!e.target.closest('.sx-f, .sx-q, input')) onTick(x.key, !on) }}>
            <input type="checkbox" checked={on} onChange={(e) => onTick(x.key, e.target.checked)} aria-label={`Import ${x.name}`} />
            <i style={{ '--c': c }}><I size={18} /></i>
            <div className="sx-t"><b>{mv(x.name, 'name')}</b>{about(x, mv).map((t) => <small key={t}>{t}</small>)}
              <em className={x.had ? 'up' : ''}>{x.older ? 'The app has a later value' : x.same ? 'Already up to date' : x.had ? 'Updates the one you have' : 'New'}</em>
              {x.kind === 'nps' && x.unknown > 0 && <small>{loadingNps ? 'Looking up today’s prices…' : `${x.unknown} ${x.unknown === 1 ? 'scheme is' : 'schemes are'} not in the price list: only the value is saved. Pick the schemes on the NPS page.`}</small>}
            </div>
            <div className="sx-v">{mv(formatINR(x.value), 'amount')}<small>value</small></div>
            {x.ask && <div className="sx-q"><span>Same as <b>{mv(x.ask.name, 'name')}</b>, which you added by hand?</span><button type="button" className={x.had ? 'on' : ''} aria-pressed={!!x.had} onClick={() => onLink(x.key, true)}>Yes</button><button type="button" className={x.had ? '' : 'on'} aria-pressed={!x.had} onClick={() => onLink(x.key, false)}>No, another one</button></div>}
            {on && !x.same && !x.older && <div className="sx-f">
              {x.missing.includes('rate') && <label className="amb">Interest rate % a year<input type="number" inputMode="decimal" value={f.rate || ''} placeholder="Not in this statement" onChange={(e) => onFix(x.key, { rate: e.target.value })} /></label>}
              {x.missing.includes('matures') && <label className="amb">Maturity date<input type="date" value={f.matures || ''} onChange={(e) => onFix(x.key, { matures: e.target.value })} /></label>}
              <label>{x.kind === 'nps' ? 'You put in so far' : 'You paid in total'} (₹)<input type="number" inputMode="decimal" value={paid[x.key] ?? (Number(x.had?.investedAmount) > 0 ? x.had.investedAmount : '')} placeholder="If you know it" onChange={(e) => onPaid(x.key, e.target.value)} /></label>
            </div>}
          </div>
        )
      })}
      {gone.some((g) => !g.merged) && <p className="sx-note"><b>Not in this statement any more.</b> Tick the ones that have matured or were sold: they move to history and leave your net worth.</p>}
      {gone.map((g) => (
        <div key={g.key} className={`sx-r${g.on ? '' : ' off'}`} onClick={(e) => { if (!e.target.closest('input')) onTick(g.key, !g.on) }}>
          <input type="checkbox" checked={g.on} onChange={(e) => onTick(g.key, e.target.checked)} aria-label={g.merged ? `Join ${g.name} with the NPS above` : `${g.name} has matured or was sold`} />
          <i style={{ '--c': '#94a3b8' }}>{g.merged ? <Umbrella size={18} /> : <ScrollText size={18} />}</i>
          <div className="sx-t"><b>{mv(g.name, 'name')}</b><small>{g.merged ? 'The statement has all the NPS money, and it goes to the one above. Kept as it is, this would count twice.' : g.matures ? `${g.matured ? 'Matured' : 'Matures'} ${day(g.matures)}` : 'No maturity date saved'}</small><em className="gone">{g.merged ? 'Join into one' : g.matured ? 'Matured' : 'Sold?'}</em></div>
          <div className="sx-v">{mv(formatINR(g.value), 'amount')}<small>last value</small></div>
        </div>
      ))}
      {npsSeen && <p className="sx-note"><b>NPS is in this statement too</b>, in a table the app can’t read yet. Add it on the NPS page: pick the schemes and type the units once, and the value follows the daily price.</p>}
    </section>
  )
}

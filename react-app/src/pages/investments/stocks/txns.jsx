// Stock transactions, the same list on the Stocks home, a portfolio and a stock: newest first, grouped by month with the
// money that went in and came out. Tap one for its details, to change it or to delete it.
import { useMemo, useState } from 'react'
import { Search, X, Pencil, Trash2, ChevronRight } from 'lucide-react'
import { MONTHS, parseD } from '../mf/model'
import { useFmt, Tap, Pop, useUrlTab } from '../mf/ui'
import { useListFilter } from '../filter/ListFilter'
import { txnGroups } from '../filter/groups'
import { afterClose } from '../../../utils/backClose'
import { price } from './model'

const num = (v) => Number(v) || 0
const TYPES = [['B', 'Bought'], ['S', 'Sold']]

/** raw: transactions; now(t): the stock's price today (or 0); pname(id); showStock / showPort: what each row names;
 *  open: { stock(t) or null }; onEdit(t), onDelete(id) */
export function StockTxns({ raw, now, pname, portBy = null, mv, showStock = true, showPort = false, openStock, onEdit, onDelete, onImport }) {
  const { inr, rs } = useFmt()
  const [sp, setT] = useUrlTab()
  const [q, setQ] = useState('')
  const [n, setN] = useState(30)
  const [sel, setSel] = useState(null)
  const items = useMemo(() => (raw || []).map((t, i) => ({ t, i, pid: t.portfolioId, d: parseD(t.date), sell: String(t.type || '').toUpperCase() === 'SELL', a: num(t.netAmount) || num(t.totalAmount), u: num(t.quantity), p: num(t.pricePerShare) }))
    .filter((x) => x.d).sort((a, b) => b.d - a.d || b.i - a.i), [raw])
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  const pool = items.filter((x) => { const s = `${x.t.companyName} ${x.t.symbol} ${pname(x.t.portfolioId)}`.toLowerCase(); return terms.every((w) => s.includes(w)) })
  const filter = useListFilter({ items, groups: txnGroups(items, { kinds: TYPES, kindOf: (x) => (x.sell ? 'S' : 'B'), what: showStock ? ['Stock', (x) => x.t.symbol, (x) => x.t.companyName || x.t.symbol] : null, portBy: showPort ? portBy : null, mv }), sp, setT: (x) => { setT(x); setN(30) }, noun: ['transaction', 'transactions'] })
  const list = pool.filter(filter.keep), shown = list.slice(0, n)
  if (!items.length) return <div className="mf-card mf-empty"><span>No transactions yet.</span>{onImport && <button type="button" className="mf-btn pri" onClick={onImport}>Import your tradebook</button>}</div>
  const months = []
  shown.forEach((x) => { const k = `${MONTHS[x.d.getMonth()]} ${x.d.getFullYear()}`, last = months[months.length - 1]; if (last && last[0] === k) last[1].push(x); else months.push([k, [x]]) })
  const inOut = (xs) => { const i = xs.filter((x) => !x.sell).reduce((s, x) => s + x.a, 0), o = xs.filter((x) => x.sell).reduce((s, x) => s + x.a, 0); return [i ? `in ${inr(i)}` : '', o ? `out ${inr(o)}` : ''].filter(Boolean).join(' · ') }
  const then = (fn) => { setSel(null); afterClose(fn) }   // the details close first, then the next window opens
  const s = sel, up = s && !s.sell && now(s.t) > 0 && s.p > 0 ? ((now(s.t) - s.p) / s.p) * 100 : null
  const k = (a, b) => <div><span>{a}</span><b>{b}</b></div>
  return (
    <div className="mf-tx">
      {(filter.button || (items.length > 30 && showStock)) && (
        <div className="mf-tools mf-txt">
          {filter.button}
          {items.length > 30 && showStock ? (
            <label className="mf-srch">
              <Search size={17} />
              <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(30) }} enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder="Search stock or portfolio" aria-label="Search transactions" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
              {q && <button type="button" className="clr" onClick={() => setQ('')} aria-label="Clear search"><X size={15} /></button>}
            </label>
          ) : <span className="mf-count">{items.length.toLocaleString('en-IN')} transactions</span>}
        </div>
      )}
      {filter.tags}{filter.panel}
      {(filter.n > 0 || terms.length > 0) && list.length > 0 && <div className="mf-card mf-txsum n"><b>{list.length.toLocaleString('en-IN')} {list.length === 1 ? 'transaction' : 'transactions'}</b><span>{inOut(list)}</span></div>}
      {months.map(([m, xs]) => (
        <div key={m} className="mf-sec">
          <div className="mf-sech"><h3>{m}</h3><span className="n">{inOut(xs)}</span></div>
          <div className="mf-card mf-list">
            {xs.map((x) => {
              const cur = now(x.t), since = !x.sell && cur > 0 && x.p > 0 ? ((cur - x.p) / x.p) * 100 : null, gl = num(x.t.realizedPL)
              return (
                <Tap key={x.t.transactionId || x.i} className="mf-txr" onClick={() => setSel(x)}>
                  <span className="dt n"><b>{x.d.getDate()}</b>{MONTHS[x.d.getMonth()]}</span>
                  <span className="md">
                    {showStock && <span className="fn"><span className="t">{x.t.companyName || x.t.symbol}</span></span>}
                    <span className="sub" style={showStock ? undefined : { marginTop: 0 }}>
                      <span className={`mf-typ ${x.sell ? 'R' : 'L'}`}>{x.sell ? 'Sold' : 'Bought'}</span>
                      {showPort && <span>{pname(x.t.portfolioId)}</span>}
                      <span className={showStock ? 'n un' : 'n'}>{x.u.toLocaleString('en-IN', { maximumFractionDigits: 3 })} @ {price(x.p)}</span>
                    </span>
                  </span>
                  <span className="rt n">
                    <b className={x.sell ? 'down' : 'up'}>{x.sell ? '−' : '+'}{rs(x.a)}</b>
                    {x.sell ? (gl ? <small className={gl >= 0 ? 'up' : 'down'}>{gl >= 0 ? 'gain' : 'loss'} {rs(Math.abs(gl))}</small> : null)
                      : since != null ? <small className={since >= 0 ? 'up' : 'down'} title="The price since this purchase">{since >= 0 ? '▲' : '▼'}{Math.abs(since).toFixed(1)}%</small> : null}
                  </span>
                </Tap>
              )
            })}
          </div>
        </div>
      ))}
      {!list.length && <div className="mf-card mf-empty"><span>No transactions {terms.length ? `match “${q}”` : 'fit what you picked'}.</span>{!terms.length && filter.n > 0 && <button type="button" className="mf-btn" onClick={filter.clear}>Clear filter</button>}</div>}
      {list.length > 0 && (
        <div className="mf-txfoot">
          <span className="n">Showing {shown.length.toLocaleString('en-IN')} of {list.length.toLocaleString('en-IN')}</span>
          {shown.length < list.length ? <button type="button" className="mf-btn" onClick={() => setN(n + 50)}>Load {Math.min(50, list.length - shown.length)} more</button> : <span className="dim">That is all</span>}
        </div>
      )}
      <Pop open={!!s} onClose={() => setSel(null)} title={s ? `${s.d.getDate()} ${MONTHS[s.d.getMonth()]} ${s.d.getFullYear()}` : ''}>
        {s && (
          <>
            <div className="mf-txd">
              <div className="h"><b>{s.t.companyName || s.t.symbol}<small className="mf-ptag">{s.t.symbol}</small></b><span className={`mf-typ ${s.sell ? 'R' : 'L'}`}>{s.sell ? 'Sold' : 'Bought'}</span></div>
              <div className="g n">
                {k('Portfolio', pname(s.t.portfolioId))}
                {k('Amount', <span className={s.sell ? 'down' : 'up'}>{s.sell ? '−' : '+'}{rs(s.a)}</span>)}
                {k('Shares', s.u.toLocaleString('en-IN', { maximumFractionDigits: 3 }))}
                {k('Price', price(s.p))}
                {num(s.t.brokerage) > 0 && k('Brokerage', rs(s.t.brokerage))}
                {s.sell && num(s.t.realizedPL) ? k(num(s.t.realizedPL) >= 0 ? 'Gain' : 'Loss', <span className={num(s.t.realizedPL) >= 0 ? 'up' : 'down'}>{rs(Math.abs(num(s.t.realizedPL)))}</span>) : null}
                {up != null && k('Price since', <span className={up >= 0 ? 'up' : 'down'}>{up >= 0 ? '▲' : '▼'}{Math.abs(up).toFixed(1)}%</span>)}
              </div>
            </div>
            {s.t.notes && <p className="mf-txsrc">{s.t.notes}</p>}
            <div className="mf-txacts">
              {openStock?.can(s.t) && <button type="button" className="mf-opt" onClick={() => then(() => openStock.go(s.t))}><span>Open stock</span><small>{s.t.symbol}</small><ChevronRight size={16} /></button>}
              {s.t.transactionId && <button type="button" className="mf-opt" onClick={() => then(() => onEdit(s.t))}><Pencil size={16} /><span style={{ flex: 1 }}>Change this transaction</span></button>}
              {s.t.transactionId && <button type="button" className="mf-opt down" onClick={() => then(() => onDelete(s.t.transactionId))}><Trash2 size={16} /><span style={{ flex: 1 }}>Delete this transaction</span></button>}
            </div>
          </>
        )}
      </Pop>
    </div>
  )
}

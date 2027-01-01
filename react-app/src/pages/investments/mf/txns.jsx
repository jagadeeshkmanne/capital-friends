// Transactions, the same list on the Mutual Funds home, a portfolio, a fund and a closed portfolio.
//   Newest first, grouped by month with the money that came in and went out that month.
//   Funds you hold / All (funds you have sold are only under All), the filter (dates, type, portfolio, fund …), 30 at a time.
//   A sale and a buy of the same amount in one portfolio (same day, or a switch within 4 days) show as one move,
//   each pointing to the other fund. Tap one for its details. Nothing to add: they come in with the CAMS import.
import { useMemo, useState } from 'react'
import { Search, X, Lock, Trash2, ChevronRight } from 'lucide-react'
import { useMask } from '../../../context/MaskContext'
import { folioOf, maskFolio } from '../../../utils/folio'
import { splitHouse } from '../../../utils/fundLabel'
import { parseD, isSell, MONTHS, DAY } from './model'
import { Screen } from '../../../components/native'
import { afterClose } from '../../../utils/backClose'
import { useFmt, Tap, Pop, pc, FName, useUrlTab } from './ui'
import { useListFilter } from '../filter/ListFilter'
import { txnGroups } from '../filter/groups'

const num = (v) => Number(v) || 0
const SUB = (t) => String(t.transactionType || '').toUpperCase()
/** S SIP · L lump sum · R redeemed · I switch in · O switch out · D dividend reinvested */
function kindOf(t) {
  const s = SUB(t)
  if (/SWITCH|STP|TRANSFER/.test(s)) return isSell(t) ? 'O' : 'I'
  if (isSell(t)) return 'R'
  if (/SIP/.test(s)) return 'S'
  if (/DIV/.test(s)) return 'D'
  return 'L'
}
const PAIR = { R: 'L', L: 'R', O: 'I', I: 'O' }
const isImported = (t) => /folio|^(CAMS|KFin|NSDL|CDSL|demat)/i.test(String(t?.notes || ''))

/** Every transaction with its date, kind, whether the fund is still held there, full exits and paired moves. */
function useTxns(raw, v) {
  return useMemo(() => {
    const held = new Set(v.ports.flatMap((q) => q.pos.map((x) => `${x.pid}::${x.code}`)))
    const list = (raw || []).map((t, i) => {
      const d = parseD(t.date), code = String(t.fundCode || ''), k = kindOf(t)
      return { t, i, d, day: d ? Math.round(d.getTime() / DAY) : 0, code, pid: t.portfolioId, k, sell: isSell(t), a: num(t.totalAmount), u: num(t.units), nav: num(t.price),
        gl: num(t.gainLoss), held: held.has(`${t.portfolioId}::${code}`), nowNav: v.fundBy(code)?.nav || 0, name: String(t.fundName || '').trim(), ...v.parts(t.fundName), full: false, move: null, initial: SUB(t) === 'INITIAL', swp: /SWP/.test(SUB(t)) }
    }).filter((x) => x.d)
    // full exits: run the units of each fund in each portfolio forward in time
    const run = {}
    ;[...list].sort((a, b) => a.day - b.day || a.sell - b.sell || a.i - b.i).forEach((x) => {
      const key = `${x.pid}::${x.code}`
      run[key] = (run[key] || 0) + (x.sell ? -x.u : x.u)
      if (x.sell && run[key] < 0.01) { x.full = true; run[key] = 0 }
    })
    // moves: a sale and a buy of the same amount in one portfolio
    const byPid = {}
    list.forEach((x) => { if (PAIR[x.k]) (byPid[x.pid] = byPid[x.pid] || []).push(x) })
    Object.values(byPid).forEach((xs) => {
      xs.sort((a, b) => a.day - b.day)
      xs.forEach((x) => {
        if (x.move) return
        const sw = x.k === 'O' || x.k === 'I'
        const o = xs.find((y) => y !== x && !y.move && y.k === PAIR[x.k] && y.code !== x.code && Math.abs(y.day - x.day) <= (sw ? 4 : 0) && Math.abs(y.a - x.a) <= Math.max(2, x.a * 0.003))
        if (o) { x.move = o; o.move = x }
      })
    })
    return list.sort((a, b) => b.day - a.day || b.i - a.i)
  }, [raw, v])
}

/** What a transaction is called: "SIP", "Redeemed · full", "Moved out" */
function labelOf(x) {
  const full = x.sell && x.full ? ' · full' : ''
  if (x.move) return (x.k === 'R' ? 'Moved out' : x.k === 'L' ? 'Moved in' : x.k === 'O' ? 'Switched out' : 'Switched in') + full
  if (x.k === 'R') return (x.swp ? 'SWP' : 'Redeemed') + (x.full ? ' · full' : x.swp ? '' : ' · part')
  if (x.k === 'O') return 'Switch out' + full
  if (x.k === 'I') return 'Switch in'
  if (x.k === 'S') return 'SIP'
  if (x.k === 'D') return 'Dividend reinvested'
  return x.initial ? 'Opening' : 'Lump sum'
}
const chipOf = (x) => (x.move ? (x.sell ? 'O' : 'I') : x.k === 'D' ? 'L' : x.k)
const TYPES = [['S', 'SIP'], ['L', 'Lump sum'], ['R', 'Redeemed'], ['X', 'Switches & moves'], ['D', 'Dividends']]
const typeOf = (x) => (x.move || x.k === 'I' || x.k === 'O' ? 'X' : x.k)

/**
 * The list. scope: 'mf' (every portfolio), 'p' (one portfolio), 'f' (one fund), 'closed' (a closed portfolio).
 * items come from useTxns; pname(id) names a portfolio; ports: show the portfolio on each row of a fund in several;
 * openFund / openPort: { can(x), go(x) } to open those pages from the details; onDelete(id) for ones added by hand.
 */
export function TxnList({ items, scope, pname, ports, openFund, openPort, onDelete, portBy = null, dn, mv }) {
  const { inr, rs } = useFmt()
  const [which, setWhich] = useState('held')
  const [sp, setT] = useUrlTab()
  const [q, setQ] = useState('')
  const [n, setN] = useState(30)
  const [sel, setSel] = useState(null)
  const seg = scope === 'mf' || scope === 'p'
  const nHeld = seg ? items.filter((x) => x.held).length : 0
  const heldOnly = seg && which === 'held' && nHeld > 0 && nHeld < items.length
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  const textOf = (x) => `${x.name} ${x.t.fundName || ''} ${scope === 'mf' ? pname(x.pid) : ''}`.toLowerCase()
  const pool = heldOnly ? items.filter((x) => x.held) : items
  const filter = useListFilter({ items: pool, groups: txnGroups(pool, { kinds: TYPES, kindOf: typeOf, what: scope === 'f' ? null : ['Fund', (x) => x.code, (x) => x.base || x.name], portBy: scope === 'mf' || (scope === 'f' && ports) ? portBy : null, dn, mv }), sp, setT: (x) => { setT(x); setN(30) }, noun: ['transaction', 'transactions'] })
  const list = pool.filter((x) => filter.keep(x) && terms.every((t) => textOf(x).includes(t))), shown = list.slice(0, n)
  const months = []
  shown.forEach((x) => { const k = `${MONTHS[x.d.getMonth()]} ${x.d.getFullYear()}`, last = months[months.length - 1]; if (last && last[0] === k) last[1].push(x); else months.push([k, [x]]) })
  const inOut = (xs) => {
    const own = xs.filter((x) => !x.move && x.k !== 'I' && x.k !== 'O' && x.k !== 'D')
    const i = own.filter((x) => !x.sell).reduce((s, x) => s + x.a, 0), o = own.filter((x) => x.sell).reduce((s, x) => s + x.a, 0)
    const m = xs.filter((x) => (x.move || x.k === 'I' || x.k === 'O') && x.sell).reduce((s, x) => s + x.a, 0)
    return [i ? `in ${inr(i)}` : '', o ? `out ${inr(o)}` : '', m ? `moved ${inr(m)}` : ''].filter(Boolean).join(' · ')
  }
  const sold = seg ? new Set(items.filter((x) => !x.held).map((x) => `${x.pid}::${x.code}`)).size : 0
  if (!items.length) return <div className="mf-card mf-empty"><span>No transactions yet. They come in with your CAMS import.</span></div>
  const showFund = scope !== 'f', showPort = scope === 'mf' || (scope === 'f' && ports)
  return (
    <div className="mf-tx">
      {seg && nHeld > 0 && nHeld < items.length && (
        <div className="mf-seg" role="tablist">
          <button type="button" role="tab" aria-selected={which === 'held'} className={which === 'held' ? 'on' : ''} onClick={() => { setWhich('held'); setN(30) }}>Funds you hold · <span className="n">{nHeld.toLocaleString('en-IN')}</span></button>
          <button type="button" role="tab" aria-selected={which === 'all'} className={which === 'all' ? 'on' : ''} onClick={() => { setWhich('all'); setN(30) }}>All · <span className="n">{items.length.toLocaleString('en-IN')}</span></button>
        </div>
      )}
      {(filter.button || (items.length > 30 && scope !== 'f')) && (
        <div className="mf-tools mf-txt">
          {filter.button}
          {items.length > 30 && scope !== 'f' ? (
            <label className="mf-srch">
              <Search size={17} />
              <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(30) }} enterKeyHint="search" autoComplete="off" spellCheck={false}
                placeholder={scope === 'mf' ? 'Search fund or portfolio' : 'Search fund'} aria-label="Search transactions" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
              {q && <button type="button" className="clr" onClick={() => setQ('')} aria-label="Clear search"><X size={15} /></button>}
            </label>
          ) : <span className="mf-count">{pool.length.toLocaleString('en-IN')} transactions</span>}
        </div>
      )}
      {filter.tags}{filter.panel}
      {(filter.n > 0 || terms.length > 0) && list.length > 0 && <div className="mf-card mf-txsum n"><b>{list.length.toLocaleString('en-IN')} {list.length === 1 ? 'transaction' : 'transactions'}</b><span>{inOut(list)}</span></div>}
      {heldOnly && sold > 0 && <p className="mf-note" style={{ margin: '8px 4px 0' }}>Only funds you hold today. {sold === 1 ? 'The fund you sold is' : `The ${sold} funds you sold are`} under All.</p>}
      {months.map(([m, xs]) => (
        <div key={m} className="mf-sec">
          <div className="mf-sech"><h3>{m}</h3><span className="n">{inOut(xs)}</span></div>
          <div className="mf-card mf-list">
            {xs.map((x) => {
              const nowNav = x.nowNav, since = !x.sell && nowNav && x.nav ? ((nowNav - x.nav) / x.nav) * 100 : null
              return (
                <Tap key={x.i} className="mf-txr" onClick={() => setSel(x)}>
                  <span className="dt n"><b>{x.d.getDate()}</b>{MONTHS[x.d.getMonth()]}</span>
                  <span className="md">
                    {showFund && <span className="fn"><span className="t">{x.base}{x.dup && <small className="mf-ptag in">{x.tag}</small>}</span>{!x.held && scope !== 'closed' && <span className="mf-sold">sold</span>}</span>}
                    <span className="sub" style={showFund ? undefined : { marginTop: 0 }}>
                      <span className={`mf-typ ${chipOf(x)}`}>{labelOf(x)}</span>
                      {showPort && <span>{pname(x.pid)}</span>}
                      {x.move && <span className="mv">{x.sell ? 'to' : 'from'} {x.move.base}{x.move.dup ? ` (${x.move.tag})` : ''}</span>}
                      <span className="n un">{x.u.toLocaleString('en-IN', { maximumFractionDigits: 3 })} units @ ₹{x.nav.toFixed(2)}</span>
                    </span>
                  </span>
                  <span className="rt n">
                    <b className={x.sell ? 'down' : 'up'}>{x.sell ? '−' : '+'}{rs(x.a)}</b>
                    {x.sell ? (x.gl ? <small className={x.gl >= 0 ? 'up' : 'down'}>{x.gl >= 0 ? 'gain' : 'loss'} {rs(Math.abs(x.gl))}</small> : null)
                      : since != null ? <small className={since >= 0 ? 'up' : 'down'} title={`NAV ${since >= 0 ? 'up' : 'down'} ${Math.abs(since).toFixed(1)}% since this buy`}><span className="nv">NAV </span>{since >= 0 ? '▲' : '▼'}{Math.abs(since).toFixed(1)}% since</small> : null}
                  </span>
                </Tap>
              )
            })}
          </div>
        </div>
      ))}
      {!list.length && <div className="mf-card mf-empty"><span>No transactions {terms.length ? `match “${q}”` : 'fit what you picked'}.</span>{terms.length > 0 ? <button type="button" className="mf-btn" onClick={() => setQ('')}>Clear search</button> : filter.n > 0 && <button type="button" className="mf-btn" onClick={filter.clear}>Clear filter</button>}</div>}
      {list.length > 0 && (
        <div className="mf-txfoot">
          <span className="n">Showing {shown.length.toLocaleString('en-IN')} of {list.length.toLocaleString('en-IN')}</span>
          {shown.length < list.length ? <button type="button" className="mf-btn" onClick={() => setN(n + 50)}>Load {Math.min(50, list.length - shown.length)} more</button> : <span className="dim">That is all</span>}
        </div>
      )}
      {items.some((x) => x.move) && <p className="mf-note">A sale and a buy of the same amount in one portfolio (the same day, or a switch within 4 days) show as one move, each pointing to the other fund.</p>}
      <TxnDetail x={sel} onClose={() => setSel(null)} pname={pname} openFund={openFund} openPort={scope === 'mf' || scope === 'f' ? openPort : null} onDelete={onDelete} rs={rs} />
    </div>
  )
}

/** One transaction's details: a bottom sheet on a phone, a small window on a laptop */
function TxnDetail({ x, onClose, pname, openFund, openPort, onDelete, rs }) {
  const { masked } = useMask()
  // close first: the next page comes in once the sheet (and its Back entry) is gone
  const then = (fn) => { onClose(); afterClose(fn) }
  const t = x?.t
  const imp = t ? isImported(t) : false
  const folio = t ? folioOf([t]) : null
  const since = x && !x.sell && x.nowNav && x.nav ? ((x.nowNav - x.nav) / x.nav) * 100 : null
  const k = (a, b) => <div><span>{a}</span><b>{b}</b></div>
  const canFund = x && openFund && openFund.can(x)
  return (
    <Pop open={!!x} onClose={onClose} title={x ? `${x.d.getDate()} ${MONTHS[x.d.getMonth()]} ${x.d.getFullYear()}` : ''}>
      {x && (
        <>
          <div className="mf-txd">
            <div className="h"><b>{x.base}{x.tag && <small className="mf-ptag">{x.tag}</small>}</b><span className={`mf-typ ${chipOf(x)}`}>{labelOf(x)}</span></div>
            <div className="g n">
              {k('Portfolio', pname(x.pid))}
              {k('Amount', <span className={x.sell ? 'down' : 'up'}>{x.sell ? '−' : '+'}{rs(x.a)}</span>)}
              {k('Units', x.u.toLocaleString('en-IN', { maximumFractionDigits: 3 }))}
              {k('NAV', `₹${x.nav.toFixed(4).replace(/0{1,2}$/, '')}`)}
              {x.sell && x.gl ? k(x.gl >= 0 ? 'Gain' : 'Loss', <span className={x.gl >= 0 ? 'up' : 'down'}>{rs(Math.abs(x.gl))}</span>) : null}
              {since != null && k('NAV since', <span className={since >= 0 ? 'up' : 'down'}>{since >= 0 ? '▲' : '▼'}{Math.abs(since).toFixed(1)}%</span>)}
              {x.move && k(x.sell ? 'Went to' : 'Came from', `${x.move.base}${x.move.tag ? ` · ${x.move.tag}` : ''}`)}
              {folio && k('Folio', masked ? maskFolio(folio) : folio)}
            </div>
          </div>
          <p className="mf-txsrc">{imp ? <><Lock size={13} />From your CAMS statement, so it can't be edited. If it looks wrong, check it in CAMS and import again.</> : 'Added by hand. Your next import replaces it with the real entry.'}</p>
          <div className="mf-txacts">
            {canFund && <button type="button" className="mf-opt" onClick={() => then(() => openFund.go(x))}><span>Open fund</span><small>{x.base}</small><ChevronRight size={16} /></button>}
            {openPort && openPort.can(x) && <button type="button" className="mf-opt" onClick={() => then(() => openPort.go(x))}><span>Open portfolio</span><small>{pname(x.pid)}</small><ChevronRight size={16} /></button>}
            {!imp && onDelete && t.transactionId && <button type="button" className="mf-opt down" onClick={() => then(() => onDelete(t.transactionId))}><Trash2 size={16} /><span style={{ flex: 1 }}>Delete this transaction</span></button>}
          </div>
        </>
      )}
    </Pop>
  )
}

/** The list wired to the Mutual Funds pages: names, opening a fund or a portfolio, deleting one added by hand */
export function MFTxns({ raw, v, props, open, scope }) {
  const items = useTxns(raw, v)
  const shut = (id) => v.closed.find((p) => p.portfolioId === id), closedName = (id) => shut(id)?.portfolioName
  const portOf = (id) => v.portBy(id) || (shut(id) ? { name: shut(id).portfolioName, owner: shut(id).ownerName, p: shut(id) } : null)
  const pname = (id) => props.dn(v.portBy(id)?.name || closedName(id) || '')
  const openFund = scope === 'f' ? null : {
    can: (x) => !!v.fundBy(x.code),
    go: (x) => {
      const f = v.fundBy(x.code), here = f.pos.find((y) => y.pid === x.pid)
      if (here) open({ p: here.pid, f: here.code })
      else if (f.pos.length > 1) open({ fund: f.code })
      else open({ p: f.pos[0].pid, f: f.pos[0].code })
    },
  }
  const openPort = { can: (x) => !!(v.portBy(x.pid) || closedName(x.pid)), go: (x) => open({ p: x.pid }) }
  const ports = scope === 'f' && new Set(items.map((x) => x.pid)).size > 1
  return <TxnList items={items} scope={scope} pname={pname} ports={ports} openFund={openFund} openPort={openPort} onDelete={props.onDeleteTxn} portBy={portOf} dn={props.dn} mv={props.mv} />
}

/** A closed portfolio: everything in it is sold. What it booked, then its transactions. */
export function MFClosed({ c, v, props, back, open }) {
  const { inr } = useFmt()
  const txns = c.txns || []
  const items = useTxns(txns, v)
  const real = num(c.realizedPL)
  const inn = items.filter((x) => !x.sell && !x.move && x.k !== 'I' && x.k !== 'D').reduce((s, x) => s + x.a, 0)
  const out = items.filter((x) => x.sell && !x.move && x.k !== 'O').reduce((s, x) => s + x.a, 0)
  const first = items[items.length - 1]?.d, last = items[0]?.d
  const span = first && last ? `${MONTHS[first.getMonth()]} ${first.getFullYear()} – ${MONTHS[last.getMonth()]} ${last.getFullYear()}` : ''
  const k = (a, b, cls) => <div><span>{a}</span><b className={cls}>{b}</b></div>
  return (
    <Screen k={'cl' + c.portfolioId} title={props.dn(c.portfolioName || '')} subtitle={['Closed', props.mv(c.ownerName || '', 'name'), span].filter(Boolean).join(' · ')} onBack={back}>
      <div className="mf-page">
        <div className="mf-card mf-sum">
          <div className="mf-vb"><span className="mf-lab">Realised profit</span><div className={`mf-big n ${real >= 0 ? 'up' : 'down'}`}>{inr(real, 1)}</div>
            <div className="mf-chips"><span className="mf-chip">Everything sold</span></div></div>
          <div className="mf-kv n">{k('Put in', inr(inn))}{k('Taken out', inr(out))}{k('Funds', new Set(items.map((x) => x.code)).size)}{k('Transactions', items.length.toLocaleString('en-IN'))}</div>
        </div>
        <p className="mf-note">Kept for its history and the profit it booked.{items.some((x) => x.move || x.k === 'I' || x.k === 'O') ? ' Switches and moves between its funds are not counted as put in or taken out.' : ''}</p>
        <MFTxns raw={txns} v={v} props={props} open={open} scope="closed" />
      </div>
    </Screen>
  )
}

/** Funds you no longer hold anywhere: what each booked, newest sale first */
function useSold(v, portfolioData) {
  return useMemo(() => {
    const held = new Set(v.funds.map((f) => f.code))
    const by = new Map()
    ;(portfolioData || []).forEach((p) => (p.txns || []).forEach((t) => {
      const code = String(t.fundCode || '')
      if (!code || held.has(code)) return
      const d = parseD(t.date)
      if (!d) return
      const o = by.get(code) || { code, name: String(t.fundName || '').trim(), ...v.parts(t.fundName), house: splitHouse(t.fundName || '').house || '', full: t.fundName || '', pids: new Set(), first: d, last: d, inn: 0, out: 0, gl: 0, n: 0, txns: [] }
      o.pids.add(t.portfolioId); o.n++; o.txns.push(t)
      if (d < o.first) o.first = d
      if (d > o.last) o.last = d
      if (isSell(t)) { o.out += num(t.totalAmount); o.gl += num(t.gainLoss) } else o.inn += num(t.totalAmount)
      by.set(code, o)
    }))
    return [...by.values()].filter((o) => o.out > 0).sort((a, b) => b.last - a.last)
  }, [v, portfolioData])
}
const span = (a, b) => `${MONTHS[a.getMonth()]} ${a.getFullYear()}${a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() ? '' : ` – ${MONTHS[b.getMonth()]} ${b.getFullYear()}`}`

/** The list under the funds: every fund sold, kept for the profit it booked */
export function SoldFunds({ v, props, open }) {
  const { inr } = useFmt()
  const sold = useSold(v, props.portfolioData)
  if (!sold.length) return null
  const pname = (id) => props.dn(v.portBy(id)?.name || v.closed.find((p) => p.portfolioId === id)?.portfolioName || '')
  return (
    <details className="mf-closed">
      <summary>Sold funds <em>{sold.length}</em></summary>
      <div className="mf-card mf-list">
        {sold.map((o) => (
          <Tap key={o.code} className="mf-row" onClick={() => open({ sold: o.code })}>
            <span className="nm"><FName x={o} dense /><small className="n">{[o.house, [...o.pids].map(pname).filter(Boolean).join(', ')].filter(Boolean).join(' · ')} · sold {MONTHS[o.last.getMonth()]} {o.last.getFullYear()}</small></span>
            <span className="vl n"><b className={o.gl >= 0 ? 'up' : 'down'}>{inr(o.gl, 1)}</b><small className="mut">realised</small></span>
          </Tap>
        ))}
      </div>
      <p className="mf-note">Funds you no longer hold in any portfolio, with the profit they booked. Open one for its transactions.</p>
    </details>
  )
}

/** A fund sold out of every portfolio: what it booked, then its transactions */
export function MFSold({ code, v, props, open, back }) {
  const { inr } = useFmt()
  const o = useSold(v, props.portfolioData).find((x) => x.code === code)
  if (!o) return <Screen k={'sd' + code} title="Sold fund" onBack={back}><div className="mf-page"><div className="mf-card mf-empty"><span>This fund is not in your transactions.</span></div></div></Screen>
  const yrs = (o.last - o.first) / (365.25 * DAY)
  const k = (a, b) => <div><span>{a}</span><b>{b}</b></div>
  return (
    <Screen k={'sd' + code} title={o.base} subtitle={[o.tag, 'Sold', span(o.first, o.last)].filter(Boolean).join(' · ')} onBack={back}>
      <div className="mf-page">
        <div className="mf-card mf-sum">
          <div className="mf-vb"><span className="mf-lab">Realised profit</span><div className={`mf-big n ${o.gl >= 0 ? 'up' : 'down'}`}>{inr(o.gl, 1)}</div>
            <div className="mf-chips"><span className="mf-chip">Sold out of every portfolio</span>{o.inn > 0 && <span className="mf-chip n">{o.gl >= 0 ? '▲' : '▼'}{pc(Math.abs((o.gl / o.inn) * 100))} on the money put in</span>}</div></div>
          <div className="mf-kv n">{k('Put in', inr(o.inn))}{k('Taken out', inr(o.out))}{k('Held', yrs >= 1 ? `${yrs.toFixed(1)} years` : `${Math.max(1, Math.round(yrs * 12))} months`)}{k('Transactions', o.n)}</div>
        </div>
        <p className="mf-note">{o.full}. Put in and taken out include switches into and out of this fund.</p>
        <MFTxns raw={o.txns} v={v} props={props} open={open} scope="f" />
      </div>
    </Screen>
  )
}

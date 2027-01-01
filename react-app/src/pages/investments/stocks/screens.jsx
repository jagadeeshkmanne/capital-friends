// Stocks screens: home (every portfolio), one portfolio, one stock. They are built from the Mutual Funds pieces
// (../mf/ui.jsx): the same summary card, actions, tabs, search, sort, tables on a laptop and cards on a phone.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, FolderPlus, TrendingDown, Pencil, ChevronRight, Briefcase, Layers, ReceiptText, CirclePlus, CalendarDays } from 'lucide-react'
import { Screen, setPhoneBar } from '../../../components/native'
import { Summary, Strip, Tabs, useUrlTab, ListTools, Trio, Tap, Avatar, Hl, Below, PortName, VsLine, useFmt, pc, rate, saveSort, TCOLS, COL } from '../mf/ui'
import { KindTotal, VsBars } from '../mf/kindUI'
import { useListFilter } from '../filter/ListFilter'
import { stockGroups } from '../filter/groups'
import { heldOverYear, MONTHS } from '../mf/model'
import { parseDate } from '../../../utils/mfMetrics'
import { WHY } from '../../../utils/stockReturns'
import { StockTxns } from './txns'
import { price } from './model'

const IMPORT = '/investments/stocks/import-trades'
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`
const words = (x) => `${x.name} ${x.code} ${x.sector}`
const Rate = ({ o, k = 'xirr' }) => { const x = rate(o[k]); return x == null ? <span className="dim" title={WHY[o.why === 'too-new' ? 'new' : o.why] || ''}>{k === 'xirr' && o.why === 'too-new' ? 'Too new' : '—'}</span> : pc(x) }

/** a stock's second line: how many, at what average, and the price now */
const Line = ({ x, card }) => <small className="mf-ptag n">{x.units.toLocaleString('en-IN', { maximumFractionDigits: 3 })}{card ? ` · avg ${price(x.avg)}` : ' shares'} · now {price(x.price)}</small>
function StockName({ x, terms }) {
  return (
    <div className="mf-tn2" title={`${x.name} · ${x.code}`}><Avatar name={x.name} />
      <span className="t"><b><Hl text={x.name} terms={terms} /></b><Line x={x} /></span>
    </div>
  )
}
function StockCard({ x, terms, onOpen }) {
  const { inr } = useFmt()
  return (
    <Tap className="mf-card mf-pc" onClick={onOpen} title={x.code}>
      <div className="mf-pch"><Avatar name={x.name} /><span className="t"><b><Hl text={x.name} terms={terms} /></b><Line x={x} card /></span><ChevronRight size={16} /></div>
      <div className="mf-pcv n"><b>{inr(x.value)}</b><span>invested {inr(x.moneyIn)}</span></div>
      <Trio o={x} sm />
      <div className="mf-kp k4 n">
        <div><small>Current cost</small><b>{inr(x.cost)}</b></div>
        <div><small>XIRR</small><b><Rate o={x} /></b></div>
        <div><small>CAGR</small><b><Rate o={x} k="cagr" /></b></div>
        <div><small>Below high</small><b><Below v={x.below} amb={20} /></b></div>
      </div>
      {x.vs && <VsLine vs={x.vs} own={x.xirr} />}
      {x.yr != null && <div className="mf-vs n"><span>Below its 52-week high</span><em><Below v={x.yr} amb={20} /></em></div>}
    </Tap>
  )
}
function PortCard({ q, terms, onOpen, mv }) {
  const { inr } = useFmt()
  return (
    <Tap className="mf-card mf-pc" onClick={onOpen}>
      <div className="mf-pch" title={[mv(q.owner, 'name'), q.platform].filter(Boolean).join(' · ')}><Avatar name={mv(q.owner, 'name') || q.name} /><span className="t"><b><Hl text={q.name} terms={terms} /></b></span><ChevronRight size={16} /></div>
      <div className="mf-pcv n"><b>{inr(q.value)}</b>{q.value > 0 && <span>invested {inr(q.moneyIn)}</span>}</div>
      {(q.value > 0 || q.realised !== 0) && <>
        <Trio o={q} sm />
        <div className="mf-kp k4 n">
          <div><small>Current cost</small><b>{inr(q.cost)}</b></div>
          <div><small>XIRR</small><b><Rate o={q} /></b></div>
          <div><small>CAGR</small><b><Rate o={q} k="cagr" /></b></div>
          <div><small>Stocks</small><b>{q.pos.length}</b></div>
        </div>
        {q.vs && <VsLine vs={q.vs} own={q.xirr} />}
      </>}
    </Tap>
  )
}

/** Some stocks came from a holdings file, without their purchase dates: their XIRR and CAGR stay empty */
function NoDates({ n }) {
  const navigate = useNavigate()
  if (!n) return null
  return (
    <div className="mf-card mf-cams amb" style={{ marginTop: 12 }}><CalendarDays size={16} /><span>{plural(n, 'stock has', 'stocks have')} no purchase dates, so XIRR and CAGR are empty.{' '}
      <button type="button" className="mf-lnk" onClick={() => navigate(IMPORT)}>Import your tradebook</button></span></div>
  )
}
const Empty = ({ text, action, onClick }) => <div className="mf-card mf-empty"><span>{text}</span><button type="button" className="mf-btn pri" onClick={onClick}><FileUp size={16} />{action}</button></div>
const stockSorts = ['value', 'invested', 'profit', 'profitPct', 'xirr', 'cagr', 'ahead', 'below', 'yr', 'name']
const ADD_TIP = 'Write down one buy or sell. It only records it here: nothing is bought or sold at your broker.'
const TIP = 'What the same money, on the same dates, would have made in a Nifty 500 index fund, the 500 biggest companies together. Green: you did better than the market. Red: the market did.'
const STOCKS = ['stock', 'stocks']
const stockTable = (open) => ({ key: (x) => x.key, open, cols: [...TCOLS, COL.bench, COL.below], benchTip: TIP, name: (x, terms) => <StockName x={x} terms={terms} /> })

/** what the transactions list needs from the page */
const txnProps = (v, props, open) => ({
  now: (t) => v.stockBy(t.symbol)?.price || 0, pname: (id) => v.portBy(id)?.name || '', portBy: v.portBy, mv: props.mv, onEdit: (t) => props.setModal({ editTxn: t }), onDelete: props.onDeleteTxn,
  openStock: { can: (t) => !!v.portBy(t.portfolioId)?.pos.some((x) => x.code === t.symbol), go: (t) => open({ p: t.portfolioId, s: t.symbol }) },
})

// ── home: every portfolio ──
export function StocksHome({ v, props, open }) {
  const navigate = useNavigate()
  const [sp, setT] = useUrlTab()
  const many = v.ports.length > 1
  const tab = ['portfolios', 'stocks', 'txns'].includes(sp.get('tab')) ? sp.get('tab') : many ? 'portfolios' : 'stocks'
  const setTab = (t) => setT({ tab: t === (many ? 'portfolios' : 'stocks') ? null : t })
  const sub = `${plural(v.stocks.length, 'stock')} · ${plural(v.ports.length, 'portfolio')}`
  useEffect(() => { setPhoneBar({ subtitle: sub }); return () => setPhoneBar(null) }, [sub])
  const [inl, setInl] = useState(false)
  const low = v.stocks.filter((x) => x.below >= 20).length
  const acts = [
    { icon: FileUp, label: 'Import', title: 'Import a tradebook, a holdings file or a CDSL / NSDL statement', onClick: () => navigate(IMPORT) },
    { icon: CirclePlus, label: 'Add transaction', title: ADD_TIP, onClick: () => props.setModal({ addTxn: { pid: many ? '' : v.ports[0]?.id } }) },
    { icon: FolderPlus, label: 'New portfolio', short: true, onClick: () => props.setModal('addPortfolio') },
    v.stocks.length > 0 && { icon: TrendingDown, label: 'Below high', short: true, n: low || '', title: 'Stocks 20% or more below their all-time high', onClick: () => { saveSort('stocks', { by: 'below', dir: -1 }); setT({ tab: 'stocks' }) } },
  ]
  const stocks = v.stocks.map((x) => ({ ...x, sortName: x.name })), filter = useListFilter({ items: stocks, groups: stockGroups(v, stocks, { mv: props.mv, sizeOf: props.sizeOf }), sp, setT, noun: STOCKS })
  const openStock = (x) => (x.pos.length > 1 ? open({ s: x.code }) : open({ p: x.pos[0].pid, s: x.code }))
  if (!v.ports.length) return <div className="mf-page"><Empty text="No stocks yet. Import your broker's tradebook, or a CDSL / NSDL statement." action="Import stocks" onClick={() => navigate(IMPORT)} />
    <p className="mf-note">Or <button type="button" className="mf-lnk" onClick={() => props.setModal('addPortfolio')}>create a portfolio</button> and add your transactions one by one.</p></div>
  return (
    <div className="mf-page">
      <Summary o={v.tot} />
      {!inl && <Strip items={acts} />}
      <Tabs items={[['portfolios', 'Portfolios', v.ports.length, Briefcase], ['stocks', 'Stocks', v.stocks.length, Layers], ['txns', 'Transactions', null, ReceiptText]]} cur={tab} onPick={setTab} actions={acts} onInline={setInl} />
      <div className="mf-tabbody">
        {tab === 'txns' ? <StockTxns raw={v.txns} showPort={many} {...txnProps(v, props, open)} onImport={() => navigate(IMPORT)} />
          : tab === 'portfolios' ? (
            <ListTools key="sports" group="sports" items={v.ports.map((q) => ({ ...q, sortName: q.name }))} sorts={['value', 'invested', 'profit', 'profitPct', 'xirr', 'cagr', 'ahead', 'name']} ph="Search portfolio, person or stock" noun={['portfolio', 'portfolios']}
              text={(q) => `${q.name} ${props.mv(q.owner, 'name')} ${q.platform} ${q.pos.map(words).join(' ')}`}
              render={(q, terms) => <PortCard key={q.id} q={q} terms={terms} mv={props.mv} onOpen={() => open({ p: q.id })} />}
              table={{ key: (q) => q.id, open: (q) => open({ p: q.id }), cols: [...TCOLS, COL.bench], benchTip: TIP, name: (q, terms) => <PortName q={q} terms={terms} name={q.name} owner={props.mv(q.owner, 'name')} fundText={words} /> }} />
          ) : (
            <ListTools key="stocks" group="stocks" items={stocks} sorts={stockSorts} ph="Search stock or portfolio" noun={STOCKS} filter={{ ...filter, node: <KindTotal items={stocks} cur={filter} group={v.group} tip={TIP} /> }}
              text={(x) => `${words(x)} ${x.pos.map((y) => `${v.portBy(y.pid)?.name} ${props.mv(v.portBy(y.pid)?.owner || '', 'name')}`).join(' ')}`}
              render={(x, terms) => <StockCard key={x.key} x={x} terms={terms} onOpen={() => openStock(x)} />} table={stockTable(openStock)}
              empty={<Empty text="No stocks held just now. Import your tradebook, or add a transaction." action="Import stocks" onClick={() => navigate(IMPORT)} />} />
          )}
        {tab !== 'txns' && <NoDates n={v.undated} />}
        {tab === 'stocks' && v.stocks.some((x) => x.pos.length > 1) && <p className="mf-note">A stock in more than one portfolio shows once here; open it to see each portfolio.</p>}
        {tab !== 'txns' && <Sold v={v} open={open} />}
        {tab === 'portfolios' && props.onDeleteAll && <p className="mf-note"><button type="button" className="mf-lnk" onClick={props.onDeleteAll}>Delete all stocks…</button></p>}
      </div>
    </div>
  )
}

/** Stocks no longer held in any portfolio, with the profit they booked */
function Sold({ v, open }) {
  const { inr } = useFmt()
  if (!v.sold.length) return null
  return (
    <details className="mf-closed">
      <summary>Sold stocks <em>{v.sold.length}</em></summary>
      <div className="mf-card mf-list">
        {v.sold.map((o) => (
          <Tap key={o.code} className="mf-row" onClick={() => open({ sold: o.code })}>
            <span className="nm"><b>{o.name}</b><small className="n">{o.code}{o.last ? ` · sold ${MONTHS[o.last.getMonth()]} ${o.last.getFullYear()}` : ''}</small></span>
            <span className="vl n"><b className={o.gl >= 0 ? 'up' : 'down'}>{inr(o.gl, 1)}</b><small className="mut">realised</small></span>
          </Tap>
        ))}
      </div>
    </details>
  )
}
export function StockSold({ o, v, props, open, back }) {
  const { inr } = useFmt()
  return (
    <Screen k={'sold' + o.code} title={o.name} subtitle={`${o.code} · sold`} onBack={back}>
      <div className="mf-page">
        <div className="mf-card mf-sum"><div className="mf-vb"><span className="mf-lab">Profit booked</span><div className={`mf-big n ${o.gl >= 0 ? 'up' : 'down'}`}>{inr(o.gl, 1)}</div></div></div>
        <StockTxns raw={o.txns} showStock={false} showPort={v.ports.length > 1} {...txnProps(v, props, open)} />
      </div>
    </Screen>
  )
}

// ── one portfolio ──
export function StockPortfolio({ q, v, props, open, back, toList }) {
  const navigate = useNavigate()
  const [sp, setT] = useUrlTab()
  const tab = sp.get('tab') === 'txns' ? 'txns' : 'stocks'
  const [inl, setInl] = useState(false)
  const { setModal } = props, folder = q.p
  const stocks = q.pos.map((x) => ({ ...x, sortName: x.name })), filter = useListFilter({ items: stocks, groups: stockGroups(v, stocks, { q, sizeOf: props.sizeOf }), sp, setT, noun: STOCKS })
  const right = useMemo(() => (
    <button type="button" onClick={() => setModal({ editPortfolio: folder })} aria-label="Edit portfolio" title="Edit portfolio"
      className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/5"><Pencil size={17} /></button>
  ), [folder, setModal])
  const acts = [
    { icon: FileUp, label: 'Import', title: 'Import a tradebook, a holdings file or a CDSL / NSDL statement', onClick: () => navigate(IMPORT) },
    { icon: CirclePlus, label: 'Add transaction', title: ADD_TIP, onClick: () => props.setModal({ addTxn: { pid: q.id } }) },
  ]
  const id = q.p.clientId && q.p.clientId !== '—' ? props.mv(q.p.clientId, 'clientId') : ''
  return (
    <Screen k={q.id} title={q.name} subtitle={[props.mv(q.owner, 'name'), q.platform, id].filter(Boolean).join(' · ')} onBack={back} right={right}>
      <div className="mf-page">
        <Summary o={q} />
        {!inl && <Strip items={acts} />}
        <Tabs items={[['ports', 'Portfolios', v.ports.length, Briefcase], ['stocks', 'Stocks', q.pos.length, Layers], ['txns', 'Transactions', q.txns.length, ReceiptText]]} cur={tab} onPick={(t) => (t === 'ports' ? toList() : setT({ tab: t === 'stocks' ? null : t }))} actions={acts} onInline={setInl} />
        <div className="mf-tabbody">
          {tab === 'txns' ? <StockTxns raw={q.txns} {...txnProps(v, props, open)} onImport={() => navigate(IMPORT)} />
            : <ListTools key={'ps' + q.id} group="pstocks" items={stocks} sorts={stockSorts} ph="Search stock in this portfolio" noun={STOCKS} text={words} filter={{ ...filter, node: <KindTotal items={stocks} cur={filter} group={v.group} tip={TIP} /> }}
              render={(x, terms) => <StockCard key={x.key} x={x} terms={terms} onOpen={() => open({ p: q.id, s: x.code })} />} table={stockTable((x) => open({ p: q.id, s: x.code }))}
              empty={<Empty text="No stocks in this portfolio just now." action="Import stocks" onClick={() => navigate(IMPORT)} />} />}
          {tab === 'stocks' && <NoDates n={q.undated} />}
        </div>
      </div>
    </Screen>
  )
}

// ── one stock: x (in one portfolio, or over all of them) ──
export function StockPage({ x, v, props, open, back }) {
  const { inr } = useFmt()
  const navigate = useNavigate()
  const q = x.pid ? v.portBy(x.pid) : null, all = x.pos || []
  const first = x.txns.map((t) => parseDate(t.date)).filter(Boolean).sort((a, b) => a - b)[0]
  const held = x.why === 'dates' || x.why === 'history' ? null : heldOverYear(x.txns.map((t) => ({ ...t, units: t.quantity })))
  const low = x.low, own = low?.inr !== false   // a foreign stock's highs are in its own currency: only how far below
  const yrHigh = own ? low?.yrHigh || 0 : 0, allHigh = own ? low?.allHigh || 0 : 0, top = Math.max(allHigh, yrHigh, x.price, x.avg) * 1.02, base = Math.min(x.avg || x.price, x.price) * 0.9
  const X = (val) => (top > base ? ((val - base) / (top - base)) * 100 : 50), up = x.price >= x.avg, c = up ? 'var(--mf-up)' : 'var(--mf-down)'
  const acts = [
    { icon: FileUp, label: 'Import', title: 'Import a tradebook, a holdings file or a CDSL / NSDL statement', onClick: () => navigate(IMPORT) },
    { icon: CirclePlus, label: 'Add transaction', title: ADD_TIP, onClick: () => props.setModal({ addTxn: { pid: x.pid || all[0]?.pid, stock: x.h } }) },
  ]
  return (
    <Screen k={x.key} title={x.name} subtitle={q ? `In ${q.name}` : `In all ${all.length} portfolios`} onBack={back}>
      <div className="mf-page">
        <div className="mf-card mf-fh"><div className="mf-fht"><Avatar name={x.name} /><span style={{ minWidth: 0 }}><small>{[x.code, x.exchange, x.sector, first ? `held since ${MONTHS[first.getMonth()]} ${first.getFullYear()}` : ''].filter(Boolean).join(' · ')}</small></span></div></div>
        <div className="mf-fgrid">
          <div className="mf-fcol">
            <Summary o={x} bench={x.vs ? <VsBars vs={x.vs} own={x.xirr} name="This stock" /> : x.why && x.why !== 'too-new' ? <div className="mf-vsb"><p>{WHY[x.why]}</p></div> : null} />
            <Strip items={acts} />
          </div>
          <div className="mf-card mf-navc">
            <div className="mf-sech" style={{ margin: '0 0 12px' }}><h3>Shares and price</h3><span className="n">{plural(x.units.toLocaleString('en-IN', { maximumFractionDigits: 3 }), 'share')}</span></div>
            <div className="mf-nbar">
              <i style={{ left: `${Math.min(X(x.avg), X(x.price))}%`, width: `${Math.abs(X(x.price) - X(x.avg))}%`, background: c }} />
              <u style={{ left: `${X(x.avg)}%`, background: 'var(--mf-violet)' }} />{allHigh > 0 && <u style={{ left: `${X(allHigh)}%`, background: 'var(--text-primary)' }} />}
              <u className="now" style={{ left: `${X(x.price)}%`, background: c }} />
            </div>
            <div className="mf-nlab n">
              <div><span><i style={{ background: 'var(--mf-violet)' }} />Your average</span><b>{price(x.avg)}</b></div>
              <div><span><i style={{ background: c }} />Price now</span><b className={up ? 'up' : 'down'}>{price(x.price)}</b></div>
              <div><span><i style={{ background: 'var(--text-primary)' }} />All-time high</span><b>{allHigh > 0 ? price(allHigh) : '—'}</b><small><Below v={x.below} amb={20} /></small></div>
            </div>
            <div className="mf-held n">
              {x.yr != null && <span>52-week high <b>{yrHigh > 0 ? `${price(yrHigh)} · ` : ''}<Below v={x.yr} amb={20} /></b></span>}
              {held && <span title="Counted first in, first out. Shares held over a year are taxed as long term when sold.">Held over a year <b>{inr(held.share * x.value)}</b></span>}
              {held && <span>Under a year <b>{inr((1 - held.share) * x.value)}</b></span>}
            </div>
          </div>
        </div>
        {!x.pid && all.length > 1 && (
          <div className="mf-sec">
            <div className="mf-sech"><h3>In your portfolios</h3></div>
            <div className="mf-card mf-list">
              {all.map((y) => (
                <Tap key={y.key} className="mf-cr" onClick={() => open({ p: y.pid, s: y.code })}>
                  <span style={{ minWidth: 0 }}><b>{v.portBy(y.pid)?.name}</b><small className="n">{inr(y.value)} · {plural(y.units.toLocaleString('en-IN'), 'share')} · XIRR <Rate o={y} /></small></span><ChevronRight size={16} />
                  <div style={{ gridColumn: '1 / -1' }}><Trio o={y} sm /></div>
                </Tap>
              ))}
            </div>
          </div>
        )}
        <div className="mf-sec"><div className="mf-sech"><h3>Transactions</h3><span className="n">{x.txns.length}</span></div></div>
        <StockTxns raw={x.txns} showStock={false} showPort={!x.pid} {...txnProps(v, props, open)} openStock={null} />
      </div>
    </Screen>
  )
}

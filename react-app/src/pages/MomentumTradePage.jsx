import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { ArrowUpRight, Check, ChevronDown, ChevronUp, X } from 'lucide-react'
import PageLoading from '../components/PageLoading'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { getPaperBook } from '../services/api'
import { kiteName, idleSales, ruleBook, planOrders, baskets, openKite, accountFrom, effectiveAccount, cashState, addCash, holdingsView, istNow, marketWindow, parseRupees, nextWeekday, netSale, LIMIT_CHOICES, MIN_TOPUP, ruleNav, NAV_BASE } from '../utils/momentumTrade'
import './momentum-trade.css'

// Hidden page (/momentum-trade), the owner only: the stock rule (book H) as orders for his own Zerodha account.
// The morning job (paper.py look_ahead) says what the paper book will hold after today's close; this page turns that into
// whole-share orders for the account (utils/momentumTrade.js) and opens Kite with them filled in (Kite Publisher basket).
// It never places an order: every order is approved in Kite. The account is one stock portfolio in the app (the day's
// Zerodha tradebook imported into it), plus the cash typed here and the orders sent today. Rule output, not advice.
const LS = 'cf-momentum-trade'
const inr = (v) => '₹' + Math.round(v || 0).toLocaleString('en-IN')
const lakh = (v) => { const a = Math.abs(v || 0); return a >= 9999500 ? `₹${(v / 1e7).toFixed(2)} Cr` : a >= 99995 ? `₹${(v / 1e5).toFixed(2)} L` : inr(v) }
const px2 = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = (v) => Number(v || 0).toLocaleString('en-IN')
const pc = (v) => `${Math.round((v || 0) * 100)}%`
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (iso) => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00Z'); return isNaN(d) ? '' : `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}` }
const clock = (mins) => `${((Math.floor(mins / 60) + 11) % 12) + 1}:${String(mins % 60).padStart(2, '0')} ${mins < 720 ? 'am' : 'pm'}`
const atLabel = (ms) => { const t = istNow(new Date(ms)); return clock(t.mins) }
const madeLabel = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const t = istNow(d); return `${dayLabel(t.day)} ${clock(t.mins)}` }
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5)
const monthAfter = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return nextWeekday(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10)) }
const shortDay = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return isNaN(d) ? '' : `${d.getUTCDate()} ${MON[d.getUTCMonth()]}` }
const addDay = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const nextMonday = (iso) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7)); return d.toISOString().slice(0, 10) }
const readLS = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {} } catch { return {} } }
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
const kindWord = (k) => (k === 'gold' ? 'gold' : k === 'liquid' ? 'liquid fund' : '')
const label = (o) => {
  const k = kindWord(o.kind) || (o.rank && o.group !== 'exit' ? `rank ${o.rank}` : '')
  return [o.why && k && o.why.startsWith(k) ? '' : k, o.isNew ? 'new' : '', o.why, o.ser ? `${kiteName(o)} in Kite` : ''].filter(Boolean).join(' · ')
}

export default function MomentumTradePage() {
  const { isAdmin, user } = useAuth()
  const { stockPortfolios, stockHoldings, stockTransactions, settings, updateSettings, activeMembers, activeInvestmentAccounts, addStockPortfolio } = useData()
  const [data, setData] = useState(undefined)
  const [err, setErr] = useState('')
  const [cfg, setCfg] = useState(() => ({ portfolioId: '', cash: null, sent: {}, own: {}, limitPct: 2, kiteKey: '', ts: 0, ...readLS() }))
  const [ist, setIst] = useState(() => istNow())
  const [investText, setInvestText] = useState('')      // Invest new money: the amount being typed
  const [keyText, setKeyText] = useState(null)          // the Kite key box while it is open
  const [showAll, setShowAll] = useState(false)
  const [tab, setTab] = useState(null)                  // 'holdings' | 'stocks' | 'today' (the orders); null = by what there is to do
  const [pickPf, setPickPf] = useState(false)
  const [ownAdd, setOwnAdd] = useState(null)            // { sym, qty } while adding own shares
  const [making, setMaking] = useState('')              // the portfolio being made: '' | 'busy' | an error
  const [acctPick, setAcctPick] = useState('')
  const keyBox = useRef(null)
  const investBox = useRef(null)
  const savedTs = useRef(cfg.ts)
  const lock = useRef({})
  const lastSend = useRef(0)                            // a tap right after a send never undoes it

  // the snapshot: on opening, every 10 minutes, and when the tab comes back (a page left open gets the new list)
  const load = useCallback((quiet) => getPaperBook().then((d) => { setData(d || null); setErr('') }).catch((e) => { if (!quiet) setErr(e.message || 'Could not load') }), [])
  useEffect(() => {
    if (!isAdmin) return undefined
    load(false)
    const t = setInterval(() => load(true), 600000)
    const v = () => { if (document.visibilityState === 'visible') { setIst(istNow()); load(true) } }
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v) }
  }, [isAdmin, load])
  useEffect(() => { const t = setInterval(() => setIst(istNow()), 20000); return () => clearInterval(t) }, [])
  // the set-up is kept in the family sheet too, so the phone and the laptop agree: the newer copy wins
  useEffect(() => {
    if (!settings?.MomentumTrade) return
    try { const s = JSON.parse(settings.MomentumTrade); if (s && (s.ts || 0) > savedTs.current) { savedTs.current = s.ts; setCfg((c) => ((s.ts || 0) > (c.ts || 0) ? { ...c, ...s } : c)) } } catch { /* an unreadable copy is ignored */ }
  }, [settings?.MomentumTrade])
  useEffect(() => {
    if (!cfg.ts || cfg.ts === savedTs.current) return undefined
    try { localStorage.setItem(LS, JSON.stringify(cfg)) } catch { /* private window */ }
    const t = setTimeout(() => { savedTs.current = cfg.ts; Promise.resolve(updateSettings?.({ MomentumTrade: JSON.stringify(cfg) })).catch(() => { /* kept on this device */ }) }, 700)
    return () => clearTimeout(t)
  }, [cfg, updateSettings])
  const save = (patch) => setCfg((c) => ({ ...c, ...(typeof patch === 'function' ? patch(c) : patch), ts: Date.now() }))

  const rule = useMemo(() => (data ? ruleBook(data) : null), [data])
  const portfolios = useMemo(() => (stockPortfolios || []).filter((p) => p.status !== 'Inactive'), [stockPortfolios])
  const portfolio = portfolios.find((p) => p.portfolioId === cfg.portfolioId) || null
  const missingPf = !!cfg.portfolioId && !portfolio
  const today = ist.day
  const listDay = rule?.source === 'ahead' && rule.forDay ? rule.forDay : nextWeekday(today)
  const trading = ist.dow >= 1 && ist.dow <= 5 && !(rule?.source === 'ahead' && rule.forDay > today)   // a weekday the list is not for: a holiday
  const acct = useMemo(() => accountFrom(portfolio?.portfolioId || '', stockHoldings, stockTransactions, rule || {}), [portfolio, stockHoldings, stockTransactions, rule])
  const fillDay = (t) => {
    const open = t.dow >= 1 && t.dow <= 5 && !(rule?.source === 'ahead' && rule.forDay > t.day)
    if (open && t.mins < 930) return t.day
    return rule?.source === 'ahead' && rule.forDay > t.day ? rule.forDay : nextWeekday(addDay(t.day, 1))
  }
  // the money counts for one trading day: the day the orders placed now fill (after 3:30 pm, the next one)
  const moneyDay = fillDay(ist)
  const eff = useMemo(() => {
    const e = effectiveAccount(acct, cfg, listDay, moneyDay)   // money entered counts on its own day only
    const held = { ...e.held }
    Object.entries(cfg.own || {}).forEach(([s, q]) => { if (held[s] != null) { held[s] = Math.max(0, held[s] - (Number(q) || 0)); if (!held[s]) delete held[s] } })
    return { ...e, held }
  }, [acct, cfg, listDay, moneyDay])
  // money invested today goes out in full (MIN_ORDER at a time); leftovers from rounding otherwise wait for the next rule trade
  const investedToday = useMemo(() => { const c = cashState(cfg); return c.day === moneyDay && c.amount > 0 }, [cfg, moneyDay])
  const plan = useMemo(() => (rule?.ok ? planOrders(rule, { held: eff.held, px: acct.px, cash: eff.cash }, { limitPct: cfg.limitPct, pending: eff.pending.length, spendAll: investedToday }) : null), [rule, eff, acct, cfg.limitPct, investedToday])
  // the day an order sent now fills on: today until 3:30 pm on a trading day; after that (or on a holiday) the next one

  if (!isAdmin) return <Navigate to="/dashboard" replace />
  if (err) return <p className="text-sm text-[var(--accent-rose)] p-4">{err}</p>
  if (data === undefined || stockPortfolios === null) return <PageLoading title="Loading today’s orders" />
  if (!rule?.ok || !plan) return <p className="text-sm text-[var(--text-dim)] p-4">{rule?.note || 'No snapshot of the stock rule yet. It appears after the next morning run.'}</p>

  const win = marketWindow(ist, trading)
  const how = win.variety || 'amo'
  const warnSet = new Set(acct.warns.map((w) => w.sym))
  const checkOrders = plan.sells.concat(plan.buys).filter((o) => warnSet.has(o.sym))       // a share count that does not add up: by hand
  const sells = plan.sells.filter((o) => !warnSet.has(o.sym)), buys = plan.buys.filter((o) => !warnSet.has(o.sym))
  const orders = sells.concat(buys)
  const shownDays = [...new Set([listDay, fillDay(ist)])]               // today's orders, and any sent after the close for the next day
  const sentBatches = shownDays.flatMap((d) => { const r = cfg.sent?.[d]; return r && !r.none ? (r.batches || []).map((b) => ({ ...b, day: d })) : [] })
  const sentOrders = sentBatches.flatMap((b) => (b.orders || []).map(([side, sym, qty, limit]) => ({ side, sym, qty, limit, at: b.at })))
  const sentHead = `Sent to Kite · ${sentOrders.length} · counted as placed until you import the tradebook`
  const sentSells = sentOrders.filter((o) => o.side === 'SELL'), sentBuys = sentOrders.filter((o) => o.side === 'BUY')
  const lastAt = (list) => (list.length ? atLabel(Math.max(...list.map((o) => o.at))) : '')
  const oldList = rule.source === 'ahead' && rule.forDay < today
  const oldClose = rule.source === 'ahead' && daysBetween(rule.asof, rule.forDay) > 5
  const waitList = rule.source !== 'ahead' || oldList
  // sold on an earlier day and not bought back yet: asked once, before any order of today (one stock is about 4% of the account, so from 2% of it)
  const idle = portfolio ? idleSales(acct, cfg, moneyDay, 0.02 * Object.entries(eff.held).reduce((x, [s, q]) => x + q * (rule.px[s] || acct.px[s] || 0), 0)) : null
  const useIdle = () => { save((c) => ({ cash: addCash(c, idle.amount, moneyDay, Date.now()), idleOff: idle.day })); setTab('today') }
  const block = rule.source !== 'ahead' ? 'Today’s list is not in, so nothing can be sent from this page.'
    : oldList ? `This list was for ${dayLabel(rule.forDay)}. Today’s comes by 7:45 am on a trading day.`
    : oldClose ? `This list was worked out from the ${dayLabel(rule.asof)} close, more than 5 days before ${dayLabel(rule.forDay)}: check the morning run.`
    : missingPf ? 'The portfolio chosen for this account is not in the app any more: choose it again under Account.'
    : idle ? 'First choose above what to do with the money from your last sales: the orders depend on it.'
    : !win.variety ? `${win.note}.` : ''
  const bks = baskets(orders)
  const sellB = bks.filter((b) => b.side === 'SELL'), buyB = bks.filter((b) => b.side === 'BUY')
  // the sales go first. A buy that needs their money waits until they can have filled: 9:15 am to 3:30 pm on a trading day
  // (an after-market buy is checked against the cash when it is placed, before any sale has filled)
  const saleMoney = eff.pending.filter((p) => p.side === 'SELL' && p.day === moneyDay).reduce((x, p) => x + netSale(p.qty, p.limit), 0)   // this day's sales only, as the money counts
  const marketOpen = trading && ist.mins >= 555 && ist.mins < 930
  const buyWait = saleMoney > 0 && plan.buyCost > eff.cash - saleMoney + 1 && !marketOpen
  const buyWhy = sellB.length ? 'send the sales first' : buyWait ? (trading && ist.mins < 555 ? 'after 9:15 am, once the sales have filled' : `when the market opens (${dayLabel(fillDay(ist))}, after 9:15 am), once the sales have filled`) : ''
  const noKey = !cfg.kiteKey

  const send = (b) => {
    if (noKey) { setKeyText(''); setTimeout(() => keyBox.current?.focus(), 60); return }
    const now = Date.now()
    if (lock.current[b.id] && now - lock.current[b.id] < 4000) return      // a double tap sends once
    const t = istNow()                                                      // the clock as of the tap, not of the last refresh
    const w = marketWindow(t, trading)
    if (!w.variety || block || (b.side === 'BUY' && (sellB.length || buyWait))) return
    lock.current[b.id] = now; lastSend.current = now
    openKite(b.orders, cfg.kiteKey, w.variety)
    const D = fillDay(t)
    save((c) => {
      const keep = Object.fromEntries(Object.entries(c.sent || {}).filter(([d]) => daysBetween(d, D) <= 14))
      const rec = keep[D] && !keep[D].none ? keep[D] : { batches: [] }
      return { sent: { ...keep, [D]: { batches: [...(rec.batches || []), { at: now, orders: b.orders.map((o) => [o.side, o.sym, o.qty, o.limit]) }] } } }
    })
  }
  // a basket sent to Kite counts as placed (nothing to tap). If it was not placed, Undo takes back the last basket sent
  // on that side, and its orders show again; with two baskets sent, a second Undo takes back the one before
  const sentOf = (side) => sentBatches.filter((b) => b.orders?.[0]?.[0] === side)
  const undoLast = (side) => {
    if (Date.now() - lastSend.current < 5000) return          // the second tap of a double tap
    const last = sentOf(side).reduce((m, b) => (!m || b.at > m.at ? b : m), null)
    if (!last) return
    save((c) => { const rec = c.sent?.[last.day]; return rec?.batches ? { sent: { ...c.sent, [last.day]: { ...rec, batches: rec.batches.filter((b) => b.at !== last.at) } } } : {} })
  }
  const undoDays = (days) => save((c) => ({ sent: Object.fromEntries(Object.entries(c.sent || {}).filter(([d]) => !days.includes(d))) }))
  const kiteBtn = (b, off, why) => (
    <button key={b.id} type="button" className={`lt-btn ${b.side === 'SELL' ? 'sell' : 'buy'}`} disabled={off} onClick={() => send(b)} title={off ? why || block : 'Opens Kite in a new tab with these orders filled in'}>
      {b.side === 'SELL' ? 'Sell' : 'Buy'} {b.of > 1 ? `${b.n === 1 ? 'first' : 'next'} ${b.orders.length}` : b.orders.length} in Kite<ArrowUpRight size={15} />
    </button>)
  const sum = (list) => list.reduce((x, o) => x + (o.amount ?? o.qty * o.limit), 0)
  const what = (list) => (list.every((o) => (o.kind || 'stock') === 'stock') ? 'stock' : 'holding')

  // the steps: sell, buy, then bring the app up to date
  const steps = []
  const ask = (side) => { const list = sentOf(side), last = list.reduce((m, b) => (!m || b.at > m.at ? b : m), null)
    return <span className="lt-ask"> · Not placed in Kite? <button type="button" className="lt-link" onClick={() => undoLast(side)}>Undo{list.length > 1 && last ? ` the last ${last.orders.length}` : ''}</button></span> }
  // what was sent stays listed (with its undo) above what is still to send, so a basket never placed in Kite can be undone
  if (sentSells.length) steps.push({ key: 'sold', done: true, title: `${plural(sentSells.length, 'sale')} sent to Kite`, sub: <>{lakh(sum(sentSells))} · at {lastAt(sentSells)}{ask('SELL')}</> })
  if (sellB.length) steps.push({ key: 'sell', title: `Sell ${plural(sells.length, what(sells))}`, sub: `${lakh(sum(sells))} · ${block && !waitList ? block.replace(/\.$/, '') : sellB.length > 1 ? `10 orders at a time, so ${sellB.length} taps` : 'opens Kite, orders filled in'}`, acts: sellB.map((b) => kiteBtn(b, !!block)) })
  if (sentBuys.length) steps.push({ key: 'bought', done: true, title: `${plural(sentBuys.length, 'buy', 'buys')} sent to Kite`, sub: <>{lakh(sum(sentBuys))} · at {lastAt(sentBuys)}{ask('BUY')}</> })
  if (buyB.length) steps.push({ key: 'buy', title: `Buy ${plural(buys.length, what(buys))}`, sub: `${lakh(sum(buys))} · ${buyWhy || (buyB.length > 1 ? `10 orders at a time, so ${buyB.length} taps` : 'opens Kite, orders filled in')}`, acts: buyB.map((b) => kiteBtn(b, !!block || !!buyWhy, buyWhy)) })
  if (steps.length || eff.openDays.length) steps.push({ key: 'import', title: 'Update the app', sub: 'Import the day’s Zerodha tradebook after the market closes',
    acts: [<Link key="imp" to="/investments/stocks/import-trades" className="lt-btn plain">Import tradebook</Link>] })
  if (eff.openDays.length) steps.unshift(steps.pop())            // an earlier day still open: the import comes first
  const nowKey = (steps.find((s) => !s.done) || {}).key

  const firstDay = plan.firstDay && !sentOrders.length
  const noCash = firstDay && !investedToday
  const missing = plan.missing || [], missingNeed = Math.ceil(missing.reduce((x, m) => x + m.need, 0))
  const useNeed = () => { setInvestText(String(missingNeed)); setTimeout(() => investBox.current?.focus(), 0) }
  const pill = waitList ? ['wait', 'Waiting for today’s list']
    : oldClose ? ['wait', 'Check the morning run']
    : missingPf ? ['act', 'Choose the portfolio']
    : idle ? ['act', 'Sale money not used yet']
    : noCash ? ['act', 'Enter an amount to invest']
    : !orders.length && missing.length ? ['act', `Not bought yet · ${missing.length}`]
    : !orders.length && sentOrders.length ? ['ok', 'Sent to Kite · import tonight']
    : plan.mode === 'none' && !checkOrders.length ? ['ok', 'No orders today']
    : plan.mode === 'start' ? ['act', `Start · ${plural(orders.length, 'order')}`]
    : plan.mode === 'topup' ? ['act', `Invest new money · ${plural(orders.length, 'order')}`]
    : plan.mode === 'catchup' ? ['act', `Catch up · ${plural(orders.length, 'order')}`]
    : rule.kind === 'rebalance' ? ['act', `Rebalance · ${dayLabel(listDay)}`]
    : rule.kind === 'split' ? ['act', `Change of split · ${dayLabel(listDay)}`]
    : ['act', plural(orders.length, 'order')]

  // the cash: as typed, less the trades and the orders sent since
  const typed = eff.typed
  const setCash = (txt) => {
    const v = parseRupees(txt)
    if (!Number.isFinite(v)) return
    save({ cash: { amount: v, day: moneyDay, at: Date.now(), adds: [] } })
  }
  // Invest new money: orders for the amount typed (the money is added to what the page counts; any time, orders out or not)
  const investAmt = parseRupees(investText)
  const invest = () => {
    if (!(investAmt > 0)) return
    if (!typed.day) setCash(String(investAmt))
    else save((c) => ({ cash: addCash(c, investAmt, moneyDay, Date.now()) }))
    setInvestText(''); setTab('today')
  }
  // the Momentum portfolio: made here under the owner's Zerodha account, then each day's tradebook goes into it
  const self = (activeMembers || []).find((m) => m.relationship === 'Self') || (activeMembers || []).find((m) => user?.email && m.email === user.email) || (activeMembers || [])[0]
  const demat = (activeInvestmentAccounts || []).filter((a) => a.memberId === self?.memberId && /demat|trading|broker/i.test(a.accountType || '') && !/mutual|amc/i.test(a.accountType || ''))
    .sort((x, y) => (/zerodha/i.test(y.platformBroker || y.accountName || '') ? 1 : 0) - (/zerodha/i.test(x.platformBroker || x.accountName || '') ? 1 : 0))
  const named = portfolios.find((p) => /^momentum$/i.test(String(p.portfolioName || '').trim()))
  const linkPf = (id) => {
    const patch = { portfolioId: id }
    if (id && !cashState(cfg).day) patch.cash = { amount: 0, day: today, at: Date.now(), known: accountFrom(id, stockHoldings, stockTransactions, rule).txs.filter((t) => t.day >= today).map((t) => t.key), before: [] }
    save(patch)
  }
  const makePortfolio = async () => {
    const acc = demat.find((a) => a.accountId === acctPick) || demat[0]
    if (!acc || !self) return
    setMaking('busy')
    try {
      const r = await addStockPortfolio({ portfolioName: 'Momentum', investmentAccountId: acc.accountId, ownerId: self.memberId })
      const id = r?.portfolioId || r?.data?.portfolioId
      if (!id) throw new Error(r?.error || 'The portfolio was not made')
      linkPf(id); setMaking('')
    } catch (e) { setMaking(e.message || 'The portfolio was not made') }
  }

  // own shares: the owner's, not the rule's; the page leaves them out
  const ownList = Object.entries(cfg.own || {}).filter(([, q]) => q > 0)
  const ownChoices = Object.keys(acct.held).filter((s) => rule.everHeld.has(s) || rule.targets.some((t) => t.sym === s)).sort()

  // the boxes at the top: only what the imported tradebook holds (orders sent to Kite are not holdings until then)
  const kindOfSym = (x) => (x === rule.gold ? 'gold' : x === rule.liq ? 'liquid' : 'stock')
  const real = { stock: 0, gold: 0, liquid: 0 }
  Object.entries(acct.held).forEach(([x, q]) => {
    const own = Number(cfg.own?.[x]) || 0, n = Math.max(0, q - own)
    if (n > 0 && (rule.everHeld.has(x) || rule.targets.some((t) => t.sym === x))) real[kindOfSym(x)] += n * (rule.px[x] || acct.px[x] || 0)
  })
  const realHeld = real.stock + real.gold + real.liquid
  const share = (k) => (realHeld > 0 ? `${((real[k] / realHeld) * 100).toFixed(1)}%` : '0.0%')
  const ruleShare = { stock: rule.split.FUND, gold: rule.split.GOLD, liquid: rule.split.LIQ }
  const hasLiquid = (rule.split.LIQ || 0) >= 0.01 || real.liquid > 0
  const mini = (l, v, sub, cls = '') => <div className={`lt-mini ${cls}`} key={l}><div className="lt-ml">{l}</div><div className="lt-mv">{v}</div><div className="lt-ms">{sub}</div></div>
  // the split is checked on the first trading day of each week: while today's list is still to come, that can be its own day
  const nextCheck = waitList && listDay >= today && new Date(listDay + 'T00:00:00Z').getUTCDay() === 1 ? listDay : nextMonday(today > listDay ? today : listDay)
  const KEEP = rule.keep              // a held stock stays while in the top KEEP
  const afterList = rule.next || (rule.weekly ? addDay(listDay, 7) : monthAfter(listDay))         // the picks after this list's own
  const nextList = !waitList && rule.kind === 'rebalance' ? afterList : data.next_rebalance && data.next_rebalance >= listDay ? data.next_rebalance : afterList
  const soonOut = plan.soonOut.map((x) => x.sym)
  const stay = plan.rows.filter((r) => !r.order && !r.skip)
  const keyOk = /^[a-z0-9]{6,40}$/i.test((keyText || '').trim())

  const tr = (o) => (
    <tr key={o.side + o.sym}>
      <td><span className={`lt-tag ${o.side === 'SELL' ? 's' : 'b'}`}>{o.side}</span><span className="lt-sym">{o.sym}</span><span className="lt-why">{label(o)}</span></td>
      <td>{num(o.held)}</td><td>{num(o.after)}</td><td><b>{num(o.qty)}</b></td><td>{px2(o.limit)}</td><td>{inr(o.amount)}</td>
    </tr>)
  const rw = (o) => (
    <div className="lt-row" key={o.side + o.sym}>
      <div className="a"><span className={`lt-tag ${o.side === 'SELL' ? 's' : 'b'}`}>{o.side}</span>{o.sym}</div><div className="q">{num(o.qty)} sh</div>
      <div className="c">{[label(o), o.held > 0 && o.after > 0 ? `hold ${num(o.held)} → ${num(o.after)}` : ''].filter(Boolean).join(' · ')}</div><div className="d">{`${px2(o.limit)} · ${inr(o.amount)}`}</div>
    </div>)
  const handRows = plan.byHand.map((o) => ({ ...o, text: `${o.side === 'SELL' ? 'sell' : 'buy'} about ${inr(o.amount)} by hand · ${o.note}` }))
    .concat(checkOrders.map((o) => ({ side: o.side, sym: o.sym, amount: o.amount, text: `the app’s share count does not add up after a split or bonus: check it in Kite, then ${o.side === 'SELL' ? 'sell' : 'buy'} by hand` })))
  const grp = (side, list) => `${side === 'SELL' ? 'Sell first' : sells.length ? 'Then buy' : 'Buy'} · ${list.length} · ${inr(sum(list))}`
  const gapText = (r) => (r.skip?.noPrice ? 'no price' : r.skip?.soonOut ? `not bought: below rank ${KEEP}` : r.skip ? 'one share is too dear' : r.target === r.held ? 'in line' : `${inr(Math.abs(r.target - r.held) * r.px)} ${r.target > r.held ? 'short' : 'over'}`)
  const rowWhat = (r) => (r.order ? `${r.order.side === 'SELL' ? 'sell' : 'buy'} ${num(r.order.qty)} today` : gapText(r))
  const detail = (
    <div className="lt-detail">
      <div className="lt-scroll"><table className="lt-table"><thead><tr><th>Holding</th><th>You hold</th><th>The rule’s share</th><th>Difference</th></tr></thead><tbody>
        {plan.rows.map((r) => <tr key={r.sym}><td><span className="lt-sym">{r.sym}</span><span className="lt-why">{kindWord(r.kind) || (r.rank ? `rank ${r.rank}` : '')}</span></td><td>{num(r.held)}</td><td>{num(r.target)} <span className="lt-dim">· {inr(r.w * plan.value)}</span></td><td>{rowWhat(r)}</td></tr>)}
      </tbody></table></div>
      <div className="lt-rows">{plan.rows.map((r) => <div className="lt-row" key={r.sym}><div className="a">{r.sym}</div><div className="q">{num(r.held)} of {num(r.target)}</div><div className="c">{kindWord(r.kind) || (r.rank ? `rank ${r.rank}` : '')}</div><div className="d">{rowWhat(r)}</div></div>)}</div>
    </div>)

  // ---- the rule's stocks: its holdings after today's trades, with what the paper book paid and made
  const bk = data.books?.H || {}
  const bh = Object.fromEntries((rule.restart ? [] : bk.holdings || []).map((h) => [h[0], h]))      // the paper book starts again today: nothing of the old one counts
  const ranked = rule.targets.some((t) => t.kind === 'stock' && t.rank != null)
  const kOrd = (r) => (r.kind === 'liquid' ? 3e6 : r.kind === 'gold' ? 2e6 : r.rank ?? 1e6)
  const month = rule.targets.map((t) => {
    const h = bh[t.sym], last = t.px || h?.[3] || 0, buy = h?.[2] || 0
    // rank0: its place in the ranking when it was bought (a stock bought today: the same ranking as now)
    return { sym: t.sym, kind: t.kind, rank: t.rank, rank0: h ? h[9] ?? null : t.kind === 'stock' ? t.rank : null, group: rule.ser?.[t.sym] || '', w: t.w, since: h?.[8] || '', buy, last, ret: buy > 0 && last > 0 ? (last / buy - 1) * 100 : null,
      isNew: rule.ruleTrades[t.sym]?.side === 'BUY' && !h, goes: t.kind === 'stock' && (t.rank > KEEP || (ranked && t.rank == null)) }
  }).sort((x, y) => kOrd(x) - kOrd(y) || (x.sym < y.sym ? -1 : 1))
  const outToday = rule.source === 'ahead' && !rule.restart ? (bk.holdings || []).map((h) => h[0]).filter((x) => !rule.targets.some((t) => t.sym === x) && x !== 'LIQUIDCASE') : []
  const picked = rule.kind === 'rebalance' && !waitList ? listDay : [...(bk.trades || [])].reverse().find((t) => /monthly|weekly/i.test(t[6] || ''))?.[0] || ''
  const nStocks = month.filter((r) => r.kind === 'stock').length
  const tone = (v) => (v == null ? '' : v >= 0 ? 'up' : 'down')
  const pct1 = (v) => (v == null ? '–' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`)
  // the two ranks side by side, once the bot sends the rank of the day it was bought
  const moved = month.filter((r) => r.kind === 'stock' && r.rank == null && r.group)
  const twoRanks = month.some((r) => r.kind === 'stock' && r.rank0 != null)
  const why0 = (r) => (r.kind !== 'stock' || r.rank != null ? '' : r.group ? `NSE moved it to ${r.group}` : 'no longer in the 1,000 stocks')
  const mName = (r) => (r.kind === 'gold' ? 'gold' : r.kind === 'liquid' ? 'liquid fund' : r.rank == null ? why0(r) : twoRanks ? '' : `rank ${r.rank}`)
  const mPhone = (r) => (r.kind !== 'stock' || !twoRanks || r.rank0 == null ? mName(r) : r.rank == null ? `rank ${r.rank0} → out` : r.rank0 === r.rank ? `rank ${r.rank}` : `rank ${r.rank0} → ${r.rank}`)
  const mTagPhone = (r) => [r.isNew ? 'new today' : '', r.goes ? 'goes next pick' : ''].filter(Boolean).join(' · ')
  const rankNowCell = (r) => (r.kind !== 'stock' ? '' : r.rank == null ? <span className="lt-out">out</span>
    : <span className="lt-rk"><i className={r.rank0 == null || r.rank0 === r.rank ? '' : r.rank < r.rank0 ? 'up' : 'down'}>{r.rank0 == null || r.rank0 === r.rank ? '' : `${r.rank < r.rank0 ? '▲' : '▼'} ${Math.abs(r.rank - r.rank0)}`}</i><b>{r.rank}</b></span>)
  const mTag = (r) => [r.isNew ? 'new today' : '', r.goes ? 'goes at the next pick' : ''].filter(Boolean).join(' · ')
  const stocksTab = (
    <div className="lt-card">
      <div className="lt-hd"><h3>{rule.weekly ? 'This week’s stocks' : 'This month’s stocks'} · {nStocks}{month.some((r) => r.kind !== 'stock') ? ' + gold' : ''}</h3>
        <span className="lt-as">{picked ? <>Picked {dayLabel(picked)} · </> : ''}next pick <b>{dayLabel(nextList)}</b></span></div>
      <div className="lt-scroll"><table className="lt-table"><thead><tr><th>Holding</th><th>Share</th><th>Since</th>{twoRanks && <><th>Rank when bought</th><th>Rank now</th></>}<th>Bought at</th><th>Last close</th><th>Return</th></tr></thead><tbody>
        {month.map((r) => <tr key={r.sym}><td><span className="lt-sym">{r.sym}</span><span className="lt-why">{[mName(r), mTag(r)].filter(Boolean).join(' · ')}</span></td>
          <td>{(r.w * 100).toFixed(1)}%</td><td>{r.since ? shortDay(r.since) : r.isNew ? 'today' : '–'}</td>{twoRanks && <><td>{r.kind === 'stock' ? r.rank0 ?? '–' : ''}</td><td>{rankNowCell(r)}</td></>}<td>{r.buy ? px2(r.buy) : '–'}</td><td>{r.last ? px2(r.last) : '–'}</td><td className={tone(r.ret)}>{pct1(r.ret)}</td></tr>)}
      </tbody></table></div>
      <div className="lt-rows">{twoRanks && <div className="lt-rgrp">Rank when bought → rank now · share</div>}{month.map((r) => <div className="lt-row" key={r.sym}><div className="a">{r.sym}</div><div className={`q ${tone(r.ret)}`}>{pct1(r.ret)}</div>
        <div className="c">{[mPhone(r), `${(r.w * 100).toFixed(1)}%`, mTagPhone(r)].filter(Boolean).join(' · ')}</div><div className="d">{r.since ? `since ${shortDay(r.since)}` : r.isNew ? 'new today' : ''}</div></div>)}</div>
      {ranked && <div className="lt-more note"><span>Rank 1 is the strongest of the 1,000 most traded stocks, worked out again every day. The ranks you don’t see here belong to stocks the rule does not hold: most of them were already strong three months ago (it buys only fresh ones), or have moved up since the last picks.</span></div>}
      {moved.length > 0 && <div className="lt-more note"><span>{moved.map((r) => r.sym).join(', ')}: NSE moved {moved.length === 1 ? 'it' : 'them'} to its trade-to-trade group ({[...new Set(moved.map((r) => r.group))].join(', ')}). The rule ranks only NSE’s normal group (EQ), so {moved.length === 1 ? 'it has' : 'they have'} no rank now and {moved.length === 1 ? 'goes' : 'go'} at the next pick.</span></div>}
      {outToday.length > 0 && <div className="lt-more note"><span>Sold today: {outToday.join(', ')}.</span></div>}
      <div className="lt-more note"><span>The rule’s paper book{rule.source === 'ahead' ? ` after the ${dayLabel(listDay)} trades` : ''}: return is from the price it paid to the last close. Your own prices are under Your holdings.</span></div>
    </div>)

  // ---- your holdings: the Momentum portfolio as money (imported trades only), like the Mutual Funds page
  const hv = holdingsView(acct, (x) => rule.px[x] || acct.px[x] || 0, today)
  const hvRows = [...hv.rows].sort((x, y) => y.value - x.value)
  const holdingsTab = !portfolio ? (
    <div className="lt-card"><div className="lt-okbox"><div className="tick idle">…</div><div className="a">No portfolio yet</div><div className="b">Create or choose the Momentum portfolio above; its holdings show here once the day’s tradebook is imported.</div></div></div>
  ) : !hvRows.length ? (
    <div className="lt-card"><div className="lt-okbox"><div className="tick idle">…</div><div className="a">No holdings yet</div><div className="b">After your first buys fill, import the day’s Zerodha tradebook into {portfolio.portfolioName} (Stocks → Import trades); they show here then.</div></div></div>
  ) : (<>
    <div className="lt-card lt-strip five">
      {mini('Current value', inr(hv.value), <>{plural(hvRows.length, 'holding')}</>)}
      {mini('Invested', inr(hv.invested), 'what they cost')}
      {mini('Returns', <span className={tone(hv.ret)}>{hv.ret >= 0 ? '+' : '−'}{inr(Math.abs(hv.ret))}</span>, <span className={tone(hv.retPct)}>{pct1(hv.retPct)}</span>)}
      {mini('Booked on sales', inr(hv.booked), 'profit from shares sold')}
      {mini('XIRR', hv.xirr == null || !hv.firstDay || daysBetween(hv.firstDay, today) < 365 ? '–' : pct1(hv.xirr * 100), hv.firstDay && daysBetween(hv.firstDay, today) < 365 ? 'shown after a year' : 'a year, on the trades')}
    </div>
    <div className="lt-card">
      <div className="lt-scroll"><table className="lt-table"><thead><tr><th>Stock</th><th>Shares</th><th>Avg cost</th><th>Last price</th><th>Invested</th><th>Value</th><th>Returns</th></tr></thead><tbody>
        {hvRows.map((r) => <tr key={r.sym}><td><span className="lt-sym">{r.sym}</span><span className="lt-why">{r.since ? `since ${shortDay(r.since)}` : ''}</span></td><td>{num(r.shares)}</td><td>{px2(r.avg)}</td><td>{r.price ? px2(r.price) : '–'}</td><td>{inr(r.cost)}</td><td>{inr(r.value)}</td>
          <td className={tone(r.ret)}>{r.ret >= 0 ? '+' : '−'}{inr(Math.abs(r.ret))} <span className="lt-dim">{pct1(r.retPct)}</span></td></tr>)}
      </tbody></table></div>
      <div className="lt-rows">{hvRows.map((r) => <div className="lt-row" key={r.sym}><div className="a">{r.sym}</div><div className={`q ${tone(r.ret)}`}>{r.ret >= 0 ? '+' : '−'}{inr(Math.abs(r.ret))}</div>
        <div className="c">{num(r.shares)} sh · avg {px2(r.avg)} · now {r.price ? px2(r.price) : '–'}</div><div className={`d ${tone(r.retPct)}`}>{inr(r.value)} · {pct1(r.retPct)}</div></div>)}</div>
      {eff.pending.length > 0 && <div className="lt-more note"><span>Orders sent to Kite show here after you import the day’s tradebook.</span></div>}
    </div>
  </>)
  // opens on the orders when there is something to place, else on the holdings (this month's stocks for an empty account)
  const tabNow = tab || ((orders.length + handRows.length > 0 || missing.length > 0) && !missingPf ? 'today' : hvRows.length ? 'holdings' : 'stocks')
  const tabs = [['holdings', 'Your holdings', 'Holdings'], ['stocks', rule.weekly ? 'This week’s stocks' : 'This month’s stocks', rule.weekly ? 'This week' : 'This month'], ['today', 'Orders to place', 'Orders']]   // the short names on a phone

  // the whole rule as a fund: its NAV from ₹10, its highest day, and the levels where extra money can go in
  const fund = ruleNav(data)
  const navDay = (d) => `${shortDay(d)}${d.slice(0, 4) === fund.day.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`}`      // the year only when it is not this one
  const navStrip = fund.on ? (
    <div className="lt-card lt-strip">
      {mini('Rule NAV', px2(fund.nav), fund.cagr == null ? <><span className={tone(fund.ret)}>{pct1(fund.ret)}</span> since {navDay(fund.start)}</>
        : <>CAGR <span className={tone(fund.cagr)}>{pct1(fund.cagr)}</span> since {navDay(fund.start)}</>)}
      {mini('Highest NAV', px2(fund.top.nav), `on ${navDay(fund.top.day)}`)}
      {mini('Below its highest', fund.day === fund.top.day ? '0%' : pct1(Math.min(fund.below, -0.1)), fund.day === fund.top.day ? 'at its highest now' : `at the ${shortDay(fund.day)} close`)}
      {fund.hit ? mini('Extra money', `${fund.hit.pct}% fall reached`, fund.next ? `next ${px2(fund.next.nav)}, ${fund.next.pct}% below` : 'the last level', 'hit')
        : mini('Extra money at', px2(fund.next.nav), `${fund.next.pct}% below its highest`)}
    </div>
  ) : (
    <div className="lt-card lt-strip one">
      {mini('Rule NAV', px2(NAV_BASE), `${today < fund.from ? `starts ${dayLabel(fund.from)}` : today === fund.from ? 'starts today' : 'the first NAV comes the next morning'} · the whole rule as one price, like a mutual fund`)}
    </div>)

  return (
    <div className="lt">
      <div className="lt-head">
        <h2>Momentum trade <span>· your Zerodha account · only you</span></h2>
        <span className={`lt-pill ${pill[0]}`}>{pill[1]}</span>
      </div>

      {eff.openDays.length > 0 && <div className="lt-warn">
        <span>Orders sent to Kite for <b>{dayLabel(eff.openDays[eff.openDays.length - 1])}</b> are not in your tradebook yet. Import that day’s tradebook{!portfolio ? ' into the Momentum portfolio' : ''}; until then they count as placed.</span>
        <button type="button" className="lt-link" onClick={() => undoDays(eff.openDays)}>Didn’t place them? Undo</button>
      </div>}
      {idle && <div className="lt-warn"><span><b>{inr(idle.amount)} from your {dayLabel(idle.day)} sales is not used yet.</b> It should still be in your Kite cash.</span>
        <span className="lt-two"><button type="button" className="lt-btn buy sm" onClick={useIdle}>Use it now</button><button type="button" className="lt-btn plain sm" onClick={() => save({ idleOff: idle.day })}>Leave it out</button></span></div>}
      {block && !idle && <div className="lt-warn"><span>{block}{rule.source !== 'ahead' ? ` What follows is the paper book as it stood at the ${dayLabel(rule.asof)} close${rule.note ? ` (${rule.note})` : ''}, for reference.` : ''}</span></div>}
      {!data.guarded && <div className="lt-warn"><span><b>Not protected yet.</b> The list reaches the app through an address that still takes a post from anyone. Set PAPER_TOKEN (GitHub and the master script) before you trade on it.</span></div>}
      {eff.unfilled.length > 0 && <div className="lt-warn info"><span>Did not fill on {dayLabel(eff.unfilled[eff.unfilled.length - 1].day)}: {[...new Set(eff.unfilled.map((u) => u.sym))].join(', ')}. {orders.length ? 'In today’s orders again where still needed.' : missing.length ? 'Its money is back in your Kite cash: enter it in “Invest new money” to buy again.' : ''}</span></div>}
      {acct.notes.length > 0 && <div className="lt-warn info"><span>{acct.notes.map((n) => `${n.sym}: ${num(n.to)} shares after the split or bonus of ${dayLabel(n.day)} (the tradebook shows ${num(n.from)})`).join('; ')}.</span></div>}
      {plan.foreign.length > 0 && <div className="lt-warn info"><span>{plan.foreign.map((f) => f.sym).join(', ')} {plan.foreign.length === 1 ? 'is' : 'are'} in this portfolio and never came from the rule: left alone and not counted.</span></div>}
      {plan.noPrice.length > 0 && <div className="lt-warn"><span>No price for {plan.noPrice.join(', ')}: left as {plan.noPrice.length === 1 ? 'it is' : 'they are'}. Check {plan.noPrice.length === 1 ? 'it' : 'them'} in Kite.</span></div>}

      {!portfolio && !missingPf && <div className="lt-card lt-key">
        <div className="t">{named ? 'Link the Momentum portfolio' : 'One-time set-up: the Momentum portfolio'}</div>
        <div className="s">This page reads your holdings from one portfolio in Stocks. Each evening, import the day’s Zerodha tradebook into it (Stocks → Import trades).{named ? '' : demat.length ? ` It is made under ${self?.memberName || 'you'}, ${demat[0].accountName || 'your Zerodha account'}.` : ''}</div>
        <div className="r">
          {named ? <button type="button" className="lt-btn plain" onClick={() => linkPf(named.portfolioId)}>Link “{named.portfolioName}”</button>
            : demat.length ? <>
              {demat.length > 1 && <select className="lt-sel big" value={acctPick || demat[0].accountId} onChange={(e) => setAcctPick(e.target.value)} aria-label="The demat account">{demat.map((a) => <option key={a.accountId} value={a.accountId}>{a.accountName}</option>)}</select>}
              <button type="button" className="lt-btn plain" disabled={making === 'busy'} onClick={makePortfolio}>{making === 'busy' ? 'Making it…' : 'Create the Momentum portfolio'}</button></>
            : <Link to="/accounts" className="lt-btn plain">Add your Zerodha account first</Link>}
          {portfolios.length > 0 && <button type="button" className="lt-link" onClick={() => setPickPf(true)}>or choose another portfolio</button>}
        </div>
        {making && making !== 'busy' && <div className="s err">{making}</div>}
      </div>}

      {(keyText !== null || noKey) && <div className="lt-card lt-key">
        <div className="t">{cfg.kiteKey ? 'Change the Kite key' : 'One-time set-up: the Kite button needs your Kite Publisher key'}</div>
        <div className="s">Free from Zerodha. On developers.kite.trade create an app of type <b>Publisher</b> with the redirect URL <code>https://capitalfriends.in/momentum-trade</code>, then paste its API key here (never the secret). It only lets this page open Kite with orders filled in; you approve every order in Kite.</div>
        <div className="r"><input ref={keyBox} className="lt-input" placeholder="API key" value={keyText ?? ''} onChange={(e) => setKeyText(e.target.value.trim().slice(0, 40))} autoComplete="off" spellCheck={false} />
          <button type="button" className="lt-btn plain" disabled={!keyOk} onClick={() => { save({ kiteKey: keyText.trim() }); setKeyText(null) }}>Save</button>
          {keyText !== null && cfg.kiteKey && <button type="button" className="lt-link" onClick={() => setKeyText(null)}>Cancel</button>}</div>
      </div>}

      {navStrip}

      <div className={`lt-card lt-strip${hasLiquid ? '' : ' three'}`}>
        {mini('Holdings', inr(realHeld), pickPf
          ? <select className="lt-sel" autoFocus aria-label="The portfolio this account is in" value={portfolio ? portfolio.portfolioId : ''} onChange={(e) => { linkPf(e.target.value); setPickPf(false) }} onBlur={() => setPickPf(false)}>
              <option value="">None yet: cash only</option>
              {portfolios.map((p) => <option key={p.portfolioId} value={p.portfolioId}>{p.portfolioName}</option>)}
            </select>
          : <><span className="lt-pf" title={portfolio?.portfolioName || ''}>{portfolio ? portfolio.portfolioName : missingPf ? 'portfolio not found' : 'no portfolio yet'}</span>{portfolios.length > 0 && <button type="button" className="lt-link" onClick={() => setPickPf(true)}>{portfolio ? 'Change' : 'Choose'}</button>}</>, 'acct')}
        {mini('Stocks', inr(real.stock), <>{share('stock')} now · rule <b>{pc(ruleShare.stock)}</b></>)}
        {mini('Gold', inr(real.gold), <>{share('gold')} now · rule <b>{pc(ruleShare.gold)}</b></>)}
        {hasLiquid && mini('Liquid fund', inr(real.liquid), <>{share('liquid')} now · rule <b>{pc(ruleShare.liquid)}</b></>)}
      </div>

      {portfolio && <form className="lt-card lt-invest" onSubmit={(e) => { e.preventDefault(); invest() }}>
        <div className="t">Invest new money<span>{typed.day && typed.amount > 0 ? <> · {inr(typed.amount)} entered{moneyDay === today ? ' today' : ` for ${dayLabel(moneyDay)}`}{eff.cash >= 1 && eff.cash < typed.amount ? (orders.length ? `, ${inr(eff.cash)} of it not sent yet` : `, ${inr(eff.cash)} left over`) : ''} <button type="button" className="lt-link" onClick={() => save({ cash: null })}>Clear</button></> : ' · orders for this amount, split the rule’s way'}</span></div>
        <div className="r"><input ref={investBox} className="lt-input" inputMode="decimal" placeholder="₹ amount" aria-label="Amount to invest" value={investText} onChange={(e) => setInvestText(e.target.value.slice(0, 16))} />
          <button type="submit" className="lt-btn buy" disabled={!(investAmt > 0)}>Show orders</button></div>
      </form>}

      <div className="lt-tabs" role="tablist">{tabs.map(([k, l, sl]) => <button key={k} type="button" role="tab" aria-label={l} aria-selected={tabNow === k} className={`lt-tab${tabNow === k ? ' on' : ''}`} onClick={() => setTab(k)}><span className="lt-tl">{l}</span><span className="lt-ts">{sl}</span>{k === 'today' && !idle && orders.length + handRows.length + missing.length > 0 ? <span className="lt-cnt">{orders.length + handRows.length || missing.length}</span> : null}</button>)}</div>

      {tabNow === 'today' && <>
      {idle ? <div className="lt-card"><div className="lt-more note"><span>Your orders show here once you choose what to do with that money.</span></div></div> : <>
      {steps.length > 0 && !missingPf && <div className="lt-steps">
        {steps.map((s, i) => (
          <div key={s.key} className={`lt-step ${s.key === nowKey ? 'now' : s.done ? 'done' : 'wait'}${(s.acts || []).length > 1 ? ' multi' : ''}`}>
            <div className="lt-num">{s.done ? <Check size={15} /> : i + 1}</div><div className="lt-st">{s.title}</div><div className="lt-ss">{s.sub}</div>
            <div className="lt-acts">{s.done ? null : s.acts}</div>
          </div>))}
      </div>}

      {!missingPf && orders.length + handRows.length > 0 ? (
        <div className="lt-card">
          <div className="lt-hd">
            <h3>Orders {block ? '' : 'today '}· {orders.length + handRows.length}</h3>
            <div className="r">
              <label title="How far from the last close the limit price may be"><span>Limit price, from the last close</span><select className="lt-sel" value={cfg.limitPct} onChange={(e) => save({ limitPct: Number(e.target.value) })}>{LIMIT_CHOICES.map((p) => <option key={p} value={p}>{p}%</option>)}</select></label>
              <span className="lt-as" title="Before 8:58 am and from 4 pm Zerodha takes an after-market order and places it when the market opens. From 9:00 am to 3:30 pm it is a normal order.">Sends as <b>{!win.variety ? '—' : how === 'amo' ? 'after-market' : 'normal'}</b></span>
            </div>
          </div>
          <div className="lt-scroll"><table className="lt-table"><thead><tr><th>Stock</th><th>You hold</th><th>After</th><th>Order</th><th>Limit price</th><th>Amount</th></tr></thead><tbody>
            {sells.length > 0 && <><tr className="grp"><td colSpan={6}>{grp('SELL', sells)}</td></tr>{sells.map(tr)}</>}
            {buys.length > 0 && <><tr className="grp"><td colSpan={6}>{grp('BUY', buys)}</td></tr>{buys.map(tr)}</>}
            {handRows.length > 0 && <><tr className="grp"><td colSpan={6}>By hand in Kite · {handRows.length}</td></tr>{handRows.map((o) => <tr key={'h' + o.side + o.sym} className="skip"><td colSpan={6}><span className="lt-tag k">CHECK</span><span className="lt-sym">{o.sym}</span><span className="lt-why">{o.text}</span></td></tr>)}</>}
            {plan.skipped.map((k) => <tr key={'k' + k.sym} className="skip"><td><span className="lt-tag k">SKIP</span><span className="lt-sym">{k.sym}</span><span className="lt-why">one share costs {inr(k.price)}; its part of your money is {inr(k.slot)}</span></td><td>0</td><td>0</td><td>0</td><td /><td /></tr>)}
            {sentOrders.length > 0 && <><tr className="grp"><td colSpan={6}>{sentHead}</td></tr>{sentOrders.map((o, i) => <tr key={'s' + i} className="skip"><td><span className="lt-tag k">SENT</span><span className="lt-sym">{o.sym}</span><span className="lt-why">{o.side === 'SELL' ? 'sell' : 'buy'} · sent {atLabel(o.at)}</span></td><td /><td /><td><b>{num(o.qty)}</b></td><td>{px2(o.limit)}</td><td>{inr(o.qty * o.limit)}</td></tr>)}</>}
          </tbody></table></div>
          <div className="lt-rows">
            {sells.length > 0 && <><div className="lt-rgrp">{grp('SELL', sells)}</div>{sells.map(rw)}</>}
            {buys.length > 0 && <><div className="lt-rgrp">{grp('BUY', buys)}</div>{buys.map(rw)}</>}
            {handRows.length > 0 && <><div className="lt-rgrp">By hand in Kite · {handRows.length}</div>{handRows.map((o) => <div className="lt-row skip" key={'h' + o.side + o.sym}><div className="a"><span className="lt-tag k">CHECK</span>{o.sym}</div><div className="q" /><div className="c wide">{o.text}</div></div>)}</>}
            {plan.skipped.map((k) => <div className="lt-row skip" key={'k' + k.sym}><div className="a"><span className="lt-tag k">SKIP</span>{k.sym}</div><div className="q">0 sh</div><div className="c wide">One share costs {inr(k.price)}; its part of your money is {inr(k.slot)}.</div></div>)}
            {sentOrders.length > 0 && <><div className="lt-rgrp">{sentHead}</div>{sentOrders.map((o, i) => <div className="lt-row skip" key={'s' + i}><div className="a"><span className="lt-tag k">SENT</span>{o.sym}</div><div className="q">{num(o.qty)} sh</div><div className="c">{o.side === 'SELL' ? 'sell' : 'buy'} · sent {atLabel(o.at)}</div><div className="d">{`${px2(o.limit)} · ${inr(o.qty * o.limit)}`}</div></div>)}</>}
          </div>
          {soonOut.length > 0 && <div className="lt-more note"><span>{soonOut.join(', ')} {soonOut.length === 1 ? 'is' : 'are'} below rank {KEEP}: not bought now, as the rule sells {soonOut.length === 1 ? 'it' : 'them'} at the next picks ({dayLabel(nextList)}). {soonOut.length === 1 ? 'Its' : 'Their'} part waits as cash till then.</span></div>}
          <div className="lt-more" title="If every order fills at its limit price; they usually fill nearer the last close, which leaves a little more."><span>Cash left after these orders</span><b>{inr(plan.cashAfter)}</b></div>
          {stay.length > 0 && <button type="button" className="lt-more btn" onClick={() => setShowAll((v) => !v)}><span>{plural(stay.length, 'holding')} {stay.length === 1 ? 'stays as it is' : 'stay as they are'}</span><b className="sky">{showAll ? 'Hide' : 'Show'} {showAll ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</b></button>}
          {showAll && detail}
        </div>
      ) : (
        <div className="lt-card">
          <div className="lt-okbox"><div className={`tick${noCash || (missing.length && !waitList && !oldClose && !missingPf) ? ' todo' : waitList || oldClose || missingPf ? ' idle' : ''}`}>{noCash || (missing.length && !waitList && !oldClose && !missingPf) ? '₹' : waitList || oldClose || missingPf ? '…' : <Check size={18} />}</div>
            <div className="a">{missingPf ? 'Choose the portfolio' : waitList ? 'Waiting for today’s list' : oldClose ? 'Check the morning run' : noCash ? 'Enter an amount to invest' : missing.length ? `Not bought yet: ${missing.map((m) => m.sym).join(', ')}` : sentOrders.length ? 'Everything for today is sent to Kite' : 'No orders to place today'}</div>
            <div className="b">{missingPf ? 'The portfolio chosen for this account is not in the app any more: choose it under Account, then the orders show here.'
              : waitList ? 'The morning run makes it by 7:45 am on a trading day; the orders show here then. Nothing to send before that.'
              : oldClose ? `This list was worked out from the ${dayLabel(rule.asof)} close. The orders show once a list from the last close is in.`
              : noCash ? 'Type it in “Invest new money” above: the page then shows the buy orders for it, every holding of the rule in the rule’s shares, in whole shares.'
              : missing.length ? <>{missing.length === 1 ? 'It is' : 'They are'} in the rule’s list but not in your account (an order that did not fill keeps its money in Kite). Buying {missing.length === 1 ? 'it' : 'them'} needs about <b>{inr(missingNeed)}</b>: enter the cash Kite shows in “Invest new money”. <button type="button" className="lt-link" onClick={useNeed}>Use {inr(missingNeed)}</button></>
              : sentOrders.length ? `${plural(sentOrders.length, 'order')} sent at ${lastAt(sentOrders)}. Check in Kite that they filled, and import the tradebook after the market closes.`
              : <>Your account matches the rule: {pc(rule.split.FUND)} stocks, {pc(rule.split.GOLD)} gold{(rule.split.LIQ || 0) >= 0.01 ? `, ${pc(rule.split.LIQ)} liquid fund` : ''}.{plan.largest ? ` Largest difference ${inr(plan.largest.value)} (${plan.largest.sym}).` : ''}{eff.cash >= 1 && eff.cash < MIN_TOPUP ? ` ${inr(eff.cash)} of today’s money is left: too little for an order, it stays in your Kite cash.` : ''}{soonOut.length ? ` ${soonOut.join(', ')} ${soonOut.length === 1 ? 'is' : 'are'} below rank ${KEEP}: not bought now, as the next rebalance sells ${soonOut.length === 1 ? 'it' : 'them'}; that part waits as cash.` : ''}{plan.skipped.length ? ` ${plan.skipped.map((k) => k.sym).join(', ')}: one share costs more than twice its part, so not bought.` : ''}</>}</div>
          </div>
          {!orders.length && sentOrders.length > 0 && <div className="lt-scroll"><table className="lt-table"><tbody><tr className="grp"><td colSpan={4}>{sentHead}</td></tr>{sentOrders.map((o, i) => <tr key={'s' + i} className="skip"><td><span className="lt-tag k">SENT</span><span className="lt-sym">{o.sym}</span><span className="lt-why">{o.side === 'SELL' ? 'sell' : 'buy'} · sent {atLabel(o.at)}</span></td><td><b>{num(o.qty)}</b></td><td>{px2(o.limit)}</td><td>{inr(o.qty * o.limit)}</td></tr>)}</tbody></table></div>}
          <div className="lt-more"><span>Next list of stocks</span><b>{dayLabel(nextList)}, by 7:45 am</b></div>
          <div className="lt-more"><span>Next check of the stocks / gold split</span><b>{dayLabel(nextCheck)}</b></div>
          {!plan.firstDay && <button type="button" className="lt-more btn" onClick={() => setShowAll((v) => !v)}><span>Your account against the rule, holding by holding</span><b className="sky">{showAll ? 'Hide' : 'Show'} {showAll ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</b></button>}
          {showAll && !plan.firstDay && detail}
        </div>
      )}

      {(ownList.length > 0 || ownAdd || ownChoices.length > 0) && <div className="lt-card lt-own">
        <div className="t">Your own shares <span>· in this portfolio but not the rule’s; the page leaves them out</span></div>
        <div className="r">
          {ownList.map(([s, q]) => <span key={s} className="lt-chip">{s} {num(q)}<button type="button" aria-label={`Remove ${s}`} onClick={() => save((c) => { const o = { ...(c.own || {}) }; delete o[s]; return { own: o } })}><X size={12} /></button></span>)}
          {ownAdd ? <>
            <select className="lt-sel big" value={ownAdd.sym} onChange={(e) => setOwnAdd({ ...ownAdd, sym: e.target.value })} aria-label="Stock">{ownChoices.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <input className="lt-input small" inputMode="numeric" placeholder="shares" value={ownAdd.qty} onChange={(e) => setOwnAdd({ ...ownAdd, qty: e.target.value.replace(/[^0-9]/g, '').slice(0, 8) })} />
            <button type="button" className="lt-btn plain" disabled={!ownAdd.sym || !(Number(ownAdd.qty) > 0)} onClick={() => { save((c) => ({ own: { ...(c.own || {}), [ownAdd.sym]: Number(ownAdd.qty) } })); setOwnAdd(null) }}>Save</button>
            <button type="button" className="lt-link" onClick={() => setOwnAdd(null)}>Cancel</button>
          </> : ownChoices.length > 0 && <button type="button" className="lt-link" onClick={() => setOwnAdd({ sym: ownChoices[0], qty: '' })}>Add</button>}
          {!ownList.length && !ownAdd && <span className="lt-dim">None. Add a stock only if some of its shares in this portfolio are yours, not the rule’s.</span>}
        </div>
      </div>}

      </>}
      </>}
      {tabNow === 'stocks' && stocksTab}
      {tabNow === 'holdings' && holdingsTab}

      <p className="lt-note">You approve every order in Kite yourself; this page never places one. Limit orders near the last close: one that does not fill shows here again the next morning. {data.ahead?.made && rule.source === 'ahead' ? `List made ${madeLabel(data.ahead.made)} from the ${dayLabel(rule.asof)} close. ` : ''}Rule output, not advice.
        {cfg.kiteKey && keyText === null && <button type="button" className="lt-link" onClick={() => { setKeyText(''); setTimeout(() => keyBox.current?.focus(), 60) }}>Change the Kite key</button>}</p>
    </div>
  )
}

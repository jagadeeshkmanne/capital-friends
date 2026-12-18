// Need money (/need-money): someone needs money now. One card: type the amount, then two tabs (utils/needMoney.js):
//   Plan       only the places to take it from, in order: how much from each (tap an amount to change it), what it
//              costs and when it reaches the bank
//   Not used   one line per kind of investment the plan did not use (mutual funds, stocks, FDs, locked in, gold...),
//              each with its reasons in a few words, so nobody wonders why their FD was not picked
// Or borrow against funds and FDs instead, with a check on whether the EMI fits (Income & expenses). Under the card,
// the market (which decides the order) and an FD that matures within a month, since waiting for it costs nothing.
// A plan only: nothing is changed. Funds update from the next CAMS statement, FDs on Other Investments.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, TrendingDown, HelpCircle, CalendarClock, Landmark, PieChart, CandlestickChart, Wallet, Lock, Gem, Building2, Target, Package, Plus, X, HandCoins } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { useMask } from '../context/MaskContext'
import PageLoading from '../components/PageLoading'
import { resolvePortfolioOwners } from '../utils/fundsDashboard'
import { moneySources, rankSources, takeMoney, marketOf, borrowOptions, emiFor, GOOD_MARKET_BELOW } from '../utils/needMoney'
import { useBudget } from '../hooks/useBudget'
import { useGoalPool } from '../hooks/useGoalPoolSync'
import { lockedValues } from '../utils/goalSetAside'
import { nameParts } from './investments/mf/model'
import './need-money.css'

// amounts in full, so a column reads straight down
const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const num = (v) => Number(String(v ?? '').replace(/[,₹\s]/g, '')) || 0
const DAY = 864e5
// an FD that matures within this many days counts as ready, with no penalty: money from a fund takes 2 to 3 working days anyway
const READY_DAYS = 3
// an FD that matures within this many days is worth waiting for, so the page names it
const SOON_DAYS = 31
const dShort = (d) => `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}`
// what taking it out costs, in a few words
function costOf(l) {
  if (l.manual) return l.loss ? 'books a loss, no tax on it' : 'tax on any gain'
  if (l.cls === 'cash' || l.cls === 'fd-due') return 'no cost'
  if (l.cls === 'fd-break') return 'a small cut in its interest'
  if (l.cls === 'liquid') return 'almost no cost'
  const g = l.value > 0 ? (l.gain / l.value) * l.take : 0
  if (!(g > 0)) return 'no gain, no tax'
  if (l.cls === 'equity') return l.lt >= 0.99 ? `gain ${rs(g)}, long term` : `gain ${rs(g)}, part short term (may have a 1% exit load)`
  if (l.cls === 'stock') return `gain ${rs(g)}, taxed as capital gains`
  return `gain ${rs(g)}, taxed`
}
// why this place, shortened for a line
const WHY = [
  [/^Above its target/, 'above its target, held over a year'],
  [/^Cash in savings/, 'cash'],
  [/^Matures before/, 'matures before you need it'],
  [/^Liquid fund/, 'liquid fund'],
  [/^Arbitrage fund/, 'arbitrage fund, low risk'],
  [/^Hybrid, multi-asset or debt fund: kept/, 'steadier fund, kept for after equity'],
  [/^Hybrid, multi-asset or debt fund: steadier/, 'steadier fund, before equity'],
  [/^FD broken early: costs its penalty \(add/, 'FD broken early (add its maturity date)'],
  [/^FD broken early/, 'FD broken early'],
]
const whyShort = (w) => { const s = String(w || ''); const hit = WHY.find(([re]) => re.test(s)); return hit ? hit[1] : s.replace(/: good market$/, '').replace(/^Equity fund in profit/, 'in profit').replace(/^Stock in profit/, 'stock in profit') }
// the slowest place used decides when the money is all in the bank
const REACH_ORDER = [/today/, /same or next/, /next working day/, /1 to 2/, /2 to 3/, /matures/]
const REACH_TEXT = ['today', 'today or the next day', 'the next working day', '1–2 working days', '2–3 working days', 'when the FD matures']
const reachShort = (r) => String(r || '').replace(/^in /, '').replace(/(\d) to (\d) working days/, '$1–$2 days').replace('the next working day after you sell', 'next working day')
  .replace('the same or next working day', 'same or next day').replace('next working day', 'next day').replace(/^when it matures on /, 'matures ')

/**
 * Not used, and why: one line per kind of investment (mutual funds, stocks, FDs, locked in, gold, property, kept for
 * goals), each with its reasons in a few words. Every place the plan did not use is counted in exactly one line; no
 * list of each fund.
 * Returns [{ key, label, icon, value, why }].
 */
function notUsed(spare, skipped, market, soon) {
  const good = market === 'good'
  const rows = {}
  const row = (key, label, icon) => (rows[key] ||= { key, label, icon, value: 0, why: [] })
  const add = (key, label, icon, items, why) => {
    const list = items.filter((s) => s.value >= 1)
    if (!list.length) return
    const r = row(key, label, icon)
    r.value += list.reduce((t, s) => t + s.value, 0)
    const w = typeof why === 'function' ? why(list) : why
    if (w && !r.why.includes(w)) r.why.push(w)
  }
  const mfs = (s) => String(s.key).startsWith('mf:'), sts = (s) => String(s.key).startsWith('st:')
  const goal = (s) => /^(Locked|Used) for /.test(s.why)
  const loss = (list) => `${list.length} in a loss, never sold`
  // could have been used, but the plan did not need them
  add('mf', 'Mutual funds', PieChart, spare.filter((s) => s.kind === 'mf' && s.cls === 'equity'), good ? 'not needed for this amount' : 'equity kept invested while the market is down')
  add('mf', 'Mutual funds', PieChart, spare.filter((s) => s.kind === 'mf' && s.cls === 'debt'), good ? 'hybrid and debt funds kept for after equity' : 'not needed for this amount')
  add('mf', 'Mutual funds', PieChart, spare.filter((s) => s.kind === 'mf' && ['liquid', 'arbitrage'].includes(s.cls)), 'not needed for this amount')
  add('st', 'Stocks', CandlestickChart, spare.filter((s) => s.kind === 'stock'), good ? 'not needed for this amount' : 'kept invested while the market is down')
  add('fd', 'FDs', Landmark, spare.filter((s) => s.kind === 'fd'), `breaking one early cuts its interest, so FDs come ${good ? 'last' : 'after steadier funds'}`)
  if (soon) row('fd', 'FDs', Landmark).why.push(`${soon.name} matures on ${dShort(soon.maturity)}: wait for it and it costs nothing`)
  add('cash', 'Cash', Wallet, spare.filter((s) => s.kind === 'cash'), 'not needed for this amount')
  // left out, whatever the amount
  add('mf', 'Mutual funds', PieChart, skipped.filter((s) => mfs(s) && / in loss/.test(s.why)), loss)
  add('mf', 'Mutual funds', PieChart, skipped.filter((s) => mfs(s) && /^ELSS/.test(s.why)), 'ELSS units still locked')
  add('mf', 'Mutual funds', PieChart, skipped.filter((s) => mfs(s) && /^Gold/.test(s.why)), 'gold funds not used for quick money')
  add('mf', 'Mutual funds', PieChart, skipped.filter((s) => mfs(s) && /^Not sure/.test(s.why)), 'kind of fund not known')
  add('st', 'Stocks', CandlestickChart, skipped.filter((s) => sts(s) && / in loss/.test(s.why)), loss)
  add('fd', 'FDs', Landmark, skipped.filter((s) => /^Tax-saver FD/.test(s.why)), 'tax-saver FDs locked for 5 years')
  const goals = skipped.filter(goal)
  const names = [...new Set(goals.flatMap((s) => ((s.why.match(/^(?:Locked|Used) for (.+?):/) || [])[1] || '').split(', ').filter(Boolean)))]
  add('goal', 'Kept for goals', Target, goals, names.length ? `for ${names.join(', ')}, as the date is near` : 'for a goal whose date is near')
  const locked = skipped.filter((s) => /is locked in, so it is left out$/.test(s.why))
  const kinds = [...new Set(locked.map((s) => s.sub).filter(Boolean))]
  add('lock', kinds.length ? kinds.join(', ') : 'Locked in', Lock, locked, "locked in, can't be taken out early")
  add('gold', 'Gold and silver', Gem, skipped.filter((s) => !mfs(s) && /^Gold/.test(s.why)), 'not used for quick money; you can sell it if you must')
  add('prop', 'Property', Building2, skipped.filter((s) => /^Property/.test(s.why)), 'takes months to sell')
  add('lent', 'Money lent', HandCoins, skipped.filter((s) => /^Money lent/.test(s.why)), 'comes back only when they pay it')
  add('other', 'Others', Package, skipped.filter((s) => !mfs(s) && !sts(s) && /^Not something/.test(s.why)), 'not quick to take out')
  return ['mf', 'st', 'fd', 'cash', 'goal', 'lock', 'gold', 'prop', 'lent', 'other'].map((k) => rows[k]).filter((r) => r && r.value >= 1)
    .map((r) => ({ ...r, why: r.why.join(' · ') }))
}

export default function NeedMoneyPage() {
  const navigate = useNavigate()
  const { mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, investmentAccounts, members, goalList } = useData()
  // money locked for a goal whose date is near, or ticked as withdrawn for a closed goal, is not used here (utils/goalSetAside.js)
  const pool = useGoalPool()
  const locked = useMemo(() => lockedValues({ ...pool.aside, ...pool.held }, goalList || []), [pool.aside, pool.held, goalList])
  const { selectedMember } = useFamily()
  const { mv } = useMask()
  const budget = useBudget()
  // ?amount=300000: opened from a goal that is short (the rest to find)
  const [amount, setAmount] = useState(() => { try { const a = Number(new URLSearchParams(window.location.search).get('amount')); return a > 0 ? Math.round(a).toLocaleString('en-IN') : '' } catch { return '' } })
  const [set, setSet] = useState({})
  const [editing, setEditing] = useState(null)   // the place whose amount is being typed
  const [adding, setAdding] = useState(false)    // the list of other places to add by hand is open
  const [way, setWay] = useState('take')  // the two ways to get the money: take it out, or borrow against it
  const [tab, setTab] = useState('plan')  // 'plan': where to take it from · 'not': what is not used, and why
  const [now] = useState(() => new Date())

  const needBy = useMemo(() => new Date(now.getTime() + READY_DAYS * DAY), [now])
  const src = useMemo(() => {
    if (!mfHoldings || !otherInvList) return null
    return moneySources({ mfHoldings, mfPortfolios: resolvePortfolioOwners(mfPortfolios, investmentAccounts, members), mfTransactions, stockHoldings,
      stockPortfolios, otherInvList, member: selectedMember, needBy, now, locked })
  }, [mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, investmentAccounts, members, selectedMember, needBy, now, locked])
  // equity funds and stocks: a family with only stocks (no high on record) gets "Market not known", never "good"
  const market = useMemo(() => (src ? marketOf(src.sources.filter((s) => s.cls === 'equity' || s.cls === 'stock')) : null), [src])
  const ranked = useMemo(() => (src ? rankSources(src, market.state) : null), [src, market])
  const need = num(amount)
  // places that can be added by hand: besides the ones the plan did not need, funds and stocks in a loss, gold and funds
  // of an unknown kind (left out by the rules, but not locked in). Used only for the amount typed on them.
  const extra = useMemo(() => (ranked ? ranked.skipped.filter((s) => / in loss|^Gold|^Not sure/.test(s.why) && s.value >= 1).map((s) => {
    const k = String(s.key), kind = k.startsWith('mf:') ? 'mf' : k.startsWith('st:') ? 'stock' : 'other'
    return { ...s, kind, cls: 'manual', manual: true, loss: / in loss/.test(s.why), gain: 0,
      reach: kind === 'mf' ? 'in 2 to 3 working days' : kind === 'stock' ? 'the next working day after you sell' : '' }
  }) : []), [ranked])
  const order = useMemo(() => (ranked ? [...ranked.order, ...extra] : []), [ranked, extra])
  const plan = useMemo(() => (ranked ? takeMoney(order, need, { set }) : null), [ranked, order, need, set])

  if (!src) return <PageLoading title="Loading your investments" />
  const who = selectedMember && selectedMember !== 'all' ? mv((members || []).find((m) => m.memberId === selectedMember)?.memberName || '', 'name') : ''
  // the plan: every place it takes from, and any place whose amount was typed by hand (even 0, so it can be changed back)
  const used = plan.lines.filter((l) => l.take > 0 || l.fixed)
  const taking = used.filter((l) => l.take > 0)
  const spare = plan.lines.filter((l) => !(l.take > 0) && !l.fixed && !l.manual)
  // what can be added by hand: every place not in the plan, by kind
  const addable = plan.lines.filter((l) => !(l.take > 0) && !l.fixed && !l.off)
  const KINDS = [['mf', 'Mutual funds'], ['stock', 'Stocks'], ['fd', 'FDs'], ['cash', 'Cash'], ['other', 'Gold and others']]
  const addGroups = KINDS.map(([k, label]) => [label, addable.filter((l) => (KINDS.some(([kk]) => kk === l.kind) ? l.kind : 'other') === k)]).filter(([, list]) => list.length)
  const addPlace = (key) => { setSet((p) => ({ ...p, [key]: 0 })); setEditing(key); setAdding(false) }
  const unset = (key) => setSet((p) => { const n = { ...p }; delete n[key]; return n })
  const why = (l) => (l.manual ? (l.loss ? `${(String(l.why).match(/^(\d+)% in loss/) || [])[1] || ''}% in a loss` : /^Gold/.test(l.why) ? 'gold' : 'kind of fund not known') : whyShort(l.why))
  const usable = ranked.order.reduce((t, s) => t + s.value, 0)
  const borrow = borrowOptions(src.sources)
  const canBorrow = borrow.mf > 0 || borrow.fd > 0
  const emi = emiFor(need || 0)
  const t = budget.t
  const name = (l) => (l.kind === 'mf' ? nameParts(l.name).base : l.name)
  const put = (key, v) => setSet((p) => ({ ...p, [key]: num(v) }))   // 0 (or empty) leaves the place out
  const reset = Object.keys(set).length > 0
  const slowest = taking.reduce((w, l) => Math.max(w, REACH_ORDER.findIndex((re) => re.test(String(l.reach || ''))) + 1), 0)
  const gain = taking.reduce((x, l) => x + (l.value > 0 && l.gain > 0 && !['cash', 'fd-due', 'fd-break', 'liquid'].includes(l.cls) ? (l.gain / l.value) * l.take : 0), 0)
  // an FD the plan does not use that matures within a month: waiting for it costs nothing
  const soonFd = spare.filter((s) => s.cls === 'fd-break' && s.maturity && s.maturity - now <= SOON_DAYS * DAY).sort((a, b) => a.maturity - b.maturity)[0]
  const inUse = new Set(used.map((l) => l.key))
  const groups = need > 0 ? notUsed(spare, ranked.skipped.filter((s) => !inUse.has(s.key)), market.state, soonFd) : []
  const emiFits = !budget.started || !(t.income > 0) ? '' : emi <= t.emiOk ? 'ok' : emi <= t.emiStretch ? 'amb' : 'bad'
  const below = market.below != null ? ` (equity ${market.below.toFixed(1)}% below its high; within ${GOOD_MARKET_BELOW}% counts as good)` : ''
  const cur = tab === 'not' && groups.length ? 'not' : 'plan'

  return (
    <div className="nd-page">
      <div className="nd-box">
        <div className="nd-top">
          <label className="nd-amt">
            <span className="l">How much do you need?<em>{who ? `${who}'s money` : "Everyone's money"}</em></span>
            <span className="nd-in"><i>₹</i><input inputMode="numeric" value={amount} placeholder="e.g. 3,00,000" aria-label="Amount you need"
              onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ''); setAmount(v ? Number(v).toLocaleString('en-IN') : ''); setSet({}); setEditing(null) }} /></span>
          </label>
          {canBorrow && (
            <div className="nd-seg" role="tablist" aria-label="Two ways to get the money">
              <button type="button" role="tab" aria-selected={way === 'take'} onClick={() => setWay('take')}>Take it out</button>
              <button type="button" role="tab" aria-selected={way === 'borrow'} onClick={() => setWay('borrow')}>
                Borrow against it{market.state === 'down' && <i className="dot" title="Better while the market is down" />}</button>
            </div>
          )}
        </div>

        {way === 'take' && (need > 0 ? <>
          <div className="nd-tabs" role="tablist" aria-label="The plan, and what it does not use">
            <button type="button" role="tab" aria-selected={cur === 'plan'} onClick={() => setTab('plan')}>Plan<i>{taking.length}</i></button>
            {groups.length > 0 && <button type="button" role="tab" aria-selected={cur === 'not'} onClick={() => setTab('not')}>Not used, and why</button>}
          </div>

          {cur === 'plan' && <>
            {used.length ? used.map((l, i) => (
              <div key={l.key} className={`nd-r${l.take > 0 ? '' : ' off'}`}>
                <span className="no">{i + 1}</span>
                <span className="nm">
                  <span className="t">{name(l)}</span>
                  <small>{[l.sub, why(l), costOf(l), reachShort(l.reach)].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="amt">
                  {editing === l.key
                    ? <TakeIn l={l} set={set} put={put} done={() => setEditing(null)} />
                    : <button type="button" className="v" onClick={() => setEditing(l.key)} title="Change this amount">{rs(l.take)}</button>}
                  <small>of {rs(l.value)}{l.fixed && <button type="button" className="nd-x" onClick={() => unset(l.key)} title="Back to the plan's own amount" aria-label={`Undo the amount typed for ${name(l)}`}><X /></button>}</small>
                </span>
              </div>
            )) : <p className="nd-none">Nothing can be taken out quickly.</p>}
            {addGroups.length > 0 && (
              <div className="nd-add">
                <button type="button" className="nd-addb" aria-expanded={adding} onClick={() => setAdding((v) => !v)}><Plus />Add another place to take money from</button>
                {adding && (
                  <div className="nd-pick">
                    {addGroups.map(([label, list]) => (
                      <div key={label} className="nd-pg">
                        <p className="nd-ph">{label}</p>
                        {list.map((l) => (
                          <button key={l.key} type="button" className="nd-pi" onClick={() => addPlace(l.key)}>
                            <span className="nm"><span className="t">{name(l)}</span><small className={l.loss ? 'amb' : ''}>{[l.sub, why(l)].filter(Boolean).join(' · ')}</small></span>
                            <span className="v">{rs(l.value)}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className={`nd-sum${plan.short > 0 ? ' short' : ''}`}>
              <span>{plan.short > 0 ? `Short by ${rs(plan.short)}` : 'Total'}
                <small>{slowest > 0 ? `in your bank in ${REACH_TEXT[slowest - 1]} · ` : ''}{gain > 0 ? `gain about ${rs(gain)} is taxed` : 'no gain to tax'}
                  {reset && <> · <button type="button" className="nd-link" onClick={() => { setSet({}); setEditing(null) }}>back to the plan</button></>}</small></span>
              <b>{rs(plan.total)}</b>
            </div>
          </>}

          {cur === 'not' && groups.map((g) => (
            <div key={g.key} className="nd-r nd-nu">
              <span className="no ic"><g.icon /></span>
              <span className="nm"><span className="t">{g.label}</span><small>{g.why}</small></span>
              <span className="amt"><span className="v">{rs(g.value)}</span></span>
            </div>
          ))}
        </> : (
          <p className="nd-empty">Type how much you need: you will see where to take it from, how much from each, and what it costs.
            {usable > 0 && <> Up to <b>{rs(usable)}</b> can be taken out quickly{canBorrow ? <>, or borrow up to <b>{rs(borrow.mf + borrow.fd)}</b> against your funds and FDs</> : ''}.</>}</p>
        ))}

        {way === 'borrow' && canBorrow && <>
          <p className="nd-h">Borrow against your investments · they stay invested</p>
          {borrow.mf > 0 && (
            <div className="nd-r">
              <span className="no ic"><PieChart /></span>
              <span className="nm"><span className="t">Loan against mutual funds</span><small>about half of equity funds, 80% of debt funds · about 10 to 11% a year</small></span>
              <span className="amt"><b className="v">{rs(borrow.mf)}</b><small>up to</small></span>
            </div>
          )}
          {borrow.fd > 0 && (
            <div className="nd-r">
              <span className="no ic"><Landmark /></span>
              <span className="nm"><span className="t">Loan against FD</span><small>90% of your FDs · usually 1 to 2% above the FD's rate; the FD keeps running</small></span>
              <span className="amt"><b className="v">{rs(borrow.fd)}</b><small>up to</small></span>
            </div>
          )}
          {need > 0 && (
            <div className={`nd-sum emi ${emiFits}`}>
              <span>{rs(emi)} a month
                <small>repays {rs(need)} in 12 months at about 10.5%.{' '}
                  {!emiFits ? 'Add your income & expenses to see whether it fits.'
                    : emiFits === 'ok' ? 'It fits: your SIPs keep going and all EMIs stay within 40% of take-home.'
                      : emiFits === 'amb' ? 'It fits only if you cut SIPs for a while, which pushes your goals back.'
                        : 'It does not fit: taking money out is safer than this loan.'}</small></span>
              {!emiFits && <button type="button" className="cf-hl" onClick={() => navigate('/accounts/budget')}>Add income & expenses</button>}
            </div>
          )}
        </>}
      </div>

      {market.state !== 'none' && (
        <p className={`nd-note ${market.state}`}>
          {market.state === 'good' ? <TrendingUp /> : market.state === 'down' ? <TrendingDown /> : <HelpCircle />}
          <span>{market.state === 'good'
            ? <><b>Good market</b>{below}: cash and liquid funds first, then a part from each equity fund in profit, so your mix stays the same; FDs last.</>
            : market.state === 'down'
              ? <><b>Market is down</b>{below}: cash, liquid and steadier funds and FDs first; equity only if that is not enough. Borrowing may be better than selling now.</>
              : <><b>Market not known</b> (most of your equity has no high on record yet): cash, liquid and steadier funds and FDs first; equity only if that is not enough.</>}</span>
        </p>
      )}
      {way === 'take' && need > 0 && soonFd && (
        <p className="nd-note soon"><CalendarClock /><span><b>{soonFd.name}</b> ({rs(soonFd.value)}) matures on {dShort(soonFd.maturity)}. If you can wait till then, take it from there at no cost.</span></p>
      )}
      <p className="nd-fine">A plan from fixed rules on {who ? `${who}'s` : "your family's"} own data, not advice: nothing changes until you do it yourself. Tap an amount to change it; the rest comes from the next places. The first ₹1.25 lakh of long-term equity gains a year is tax-free. After you take it out, import your CAMS statement and update any FD on Other Investments.</p>
    </div>
  )
}

/** the amount to take from one place, typed by hand: it is kept, and the rest comes from the next places */
function TakeIn({ l, set, put, done }) {
  const typed = set[l.key] != null
  return (
    <span className="nd-in nd-sm">
      <i>₹</i>
      <input inputMode="numeric" autoFocus value={typed ? (num(set[l.key]) ? num(set[l.key]).toLocaleString('en-IN') : '') : l.take > 0 ? l.take.toLocaleString('en-IN') : ''} placeholder="Amount"
        aria-label={`Amount from ${l.name}`} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') done() }}
        onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ''); put(l.key, v) }} />
    </span>
  )
}

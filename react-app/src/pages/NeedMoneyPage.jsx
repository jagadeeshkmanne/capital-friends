// Need money (/need-money): someone needs money now. Type the amount and when; one compact table then shows every place
// the family's money is, in three parts (utils/needMoney.js):
//   Take out from   what the plan uses, in order, with what it costs and when it reaches the bank; each amount can be changed
//   Can also use    every other place it could come from, next in line first (type an amount to use one instead)
//   Not used        what is left out and why (locked in, property, gold, funds in a loss)
// Then borrowing against funds or FDs instead, with a check on whether the EMI fits (Income & expenses).
// A plan only: nothing is changed. Funds update from the next CAMS statement, FDs on Other Investments.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, TrendingDown, HandCoins, Info, HelpCircle } from 'lucide-react'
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
const WHEN = [['today', 'Today', 0], ['week', 'In a week', 7], ['month', 'In a month', 30]]
const num = (v) => Number(String(v ?? '').replace(/[,₹\s]/g, '')) || 0
// what taking it out costs, in a few words
function costOf(l) {
  if (l.cls === 'cash' || l.cls === 'fd-due') return 'no cost'
  if (l.cls === 'fd-break') return 'a small cut in its interest'
  if (l.cls === 'liquid') return 'almost no cost'
  const g = l.value > 0 ? (l.gain / l.value) * l.take : 0
  if (!(g > 0)) return 'no gain, no tax'
  if (l.cls === 'equity') return l.lt >= 0.99 ? `gain ${rs(g)}, long term` : `gain ${rs(g)}, part short term (may have a 1% exit load)`
  if (l.cls === 'stock') return `gain ${rs(g)}, taxed as capital gains`
  return `gain ${rs(g)}, taxed`
}
// why this place, shortened for a table line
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
// why a place is left out, shortened for a table line
const SKIP = [
  [/is locked in, so it is left out$/, 'locked in'], [/^Property/, 'property: takes months to sell'], [/^Gold and silver are not used/, 'gold and silver: not used here'],
  [/^Gold moves with its own market/, 'gold fund: not used here'], [/^ELSS/, 'ELSS: locked for 3 years'], [/^Not sure what kind of fund/, 'kind of fund not known'],
  [/^Not something to take out quickly/, 'not quick to take out'], [/: selling now would make the loss real$/, (s) => s.replace(': selling now would make the loss real', ': selling makes the loss real')],
]
const skipShort = (w) => { const s = String(w || ''); const hit = SKIP.find(([re]) => re.test(s)); return hit ? (typeof hit[1] === 'function' ? hit[1](s) : hit[1]) : s }
// the slowest place used decides when the money is all in the bank
const REACH_ORDER = [/today/, /same or next/, /next working day/, /1 to 2/, /2 to 3/, /matures/]
const REACH_TEXT = ['today', 'today or the next day', 'the next working day', '1–2 working days', '2–3 working days', 'when the FD matures']
const reachShort = (r) => String(r || '').replace(/^in /, '').replace(/(\d) to (\d) working days/, '$1–$2 days').replace('the next working day after you sell', 'next working day')
  .replace('the same or next working day', 'same or next day').replace('next working day', 'next day').replace(/^when it matures on /, 'matures ')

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
  const [when, setWhen] = useState('today')
  const [set, setSet] = useState({})
  const [tab, setTab] = useState('use')   // 'use': the plan and every place it can use · 'not': what is left out and why
  const [way, setWay] = useState('take')  // the two ways to get the money: take it out, or borrow against it
  const [now] = useState(() => new Date())

  const needBy = useMemo(() => new Date(now.getTime() + (WHEN.find((w) => w[0] === when)?.[2] || 0) * 864e5), [now, when])
  const src = useMemo(() => {
    if (!mfHoldings || !otherInvList) return null
    return moneySources({ mfHoldings, mfPortfolios: resolvePortfolioOwners(mfPortfolios, investmentAccounts, members), mfTransactions, stockHoldings,
      stockPortfolios, otherInvList, member: selectedMember, needBy, now, locked })
  }, [mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, investmentAccounts, members, selectedMember, needBy, now, locked])
  // equity funds and stocks: a family with only stocks (no high on record) gets "Market not known", never "good"
  const market = useMemo(() => (src ? marketOf(src.sources.filter((s) => s.cls === 'equity' || s.cls === 'stock')) : null), [src])
  const ranked = useMemo(() => (src ? rankSources(src, market.state) : null), [src, market])
  const need = num(amount)
  const plan = useMemo(() => (ranked ? takeMoney(ranked.order, need, { set }) : null), [ranked, need, set])

  if (!src) return <PageLoading title="Loading your investments" />
  const who = selectedMember && selectedMember !== 'all' ? mv((members || []).find((m) => m.memberId === selectedMember)?.memberName || '', 'name') : ''
  const used = plan.lines.filter((l) => l.take > 0)
  const spare = plan.lines.filter((l) => !(l.take > 0))
  const usable = ranked.order.reduce((t, s) => t + s.value, 0)
  const notUsed = ranked.skipped.reduce((t, s) => t + s.value, 0)
  const borrow = borrowOptions(src.sources)
  const emi = emiFor(need || 0)
  const t = budget.t
  const name = (l) => (l.kind === 'mf' ? nameParts(l.name).base : l.name)
  const put = (key, v) => setSet((p) => ({ ...p, [key]: num(v) }))   // 0 (or empty) leaves the place out
  const reset = Object.keys(set).length > 0
  // the two ways, side by side: what taking it out costs and when it arrives; what borrowing gives and its EMI
  const canBorrow = borrow.mf > 0 || borrow.fd > 0
  const slowest = used.reduce((w, l) => Math.max(w, REACH_ORDER.findIndex((re) => re.test(String(l.reach || ''))) + 1), 0)
  const gain = used.reduce((x, l) => x + (l.value > 0 && l.gain > 0 && !['cash', 'fd-due', 'fd-break', 'liquid'].includes(l.cls) ? (l.gain / l.value) * l.take : 0), 0)

  return (
    <div className="nd-page">
      <p className="nd-intro">What you could take out, in what order, and what it costs: fixed rules on {who ? `${who}'s` : "your family's"} own data, not advice. Nothing changes until you do it yourself.</p>

      <div className="nd-card nd-ask">
        <label className="nd-amt"><span>How much do you need?</span>
          <span className="nd-in"><i>₹</i><input inputMode="numeric" value={amount} placeholder="e.g. 3,00,000" aria-label="Amount you need"
            onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ''); setAmount(v ? Number(v).toLocaleString('en-IN') : ''); setSet({}) }} /></span></label>
        <div className="nd-when"><span>When?</span>
          <div className="nd-seg" role="radiogroup" aria-label="When do you need it">
            {WHEN.map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={when === k} onClick={() => setWhen(k)}>{label}</button>)}
          </div></div>
        <p className="nd-who">{who ? `${who}'s money only` : "Everyone's money"} · change it with the family picker at the top</p>
      </div>

      {market.state !== 'none' && (
        <div className={`nd-market ${market.state}`}>
          {market.state === 'good' ? <TrendingUp /> : market.state === 'down' ? <TrendingDown /> : <HelpCircle />}
          {market.state === 'unknown'
            ? <p><b>Market not known</b>: most of your equity has no all-time high on record yet, so the careful order is used. Safe money and FDs first; equity only if that is not enough, never one in a loss.</p>
            : <p><b>{market.state === 'good' ? 'Good market' : 'Market is down'}</b>
              {market.below != null ? `: your equity funds are ${market.below.toFixed(1)}% below their high on average (within ${GOOD_MARKET_BELOW}% counts as good). ` : '. '}
              {market.state === 'good' ? 'Safe money first, then equity funds in profit, starting with ones above their target.' : 'Safe money and FDs first; equity only if that is not enough, never one in a loss.'}</p>}
        </div>
      )}

      {canBorrow && (
        <div className="nd-ways" role="tablist" aria-label="Two ways to get the money">
          <button type="button" role="tab" aria-selected={way === 'take'} className="nd-way take" onClick={() => setWay('take')}>
            <span className="k">Take it out</span>
            <b className="n">{need > 0 ? rs(plan.total) : rs(usable)}</b>
            <small>{need > 0 ? `From ${used.length} place${used.length === 1 ? '' : 's'}${slowest ? `, in your bank in ${REACH_TEXT[slowest - 1]}` : ''}` : 'Can be taken out quickly'}</small>
            <small>{need > 0 ? (gain > 0 ? `Gain about ${rs(gain)} is taxed` : 'No gain to tax') : 'Sells some investments'}</small>
          </button>
          <button type="button" role="tab" aria-selected={way === 'borrow'} className={`nd-way borrow${market.state === 'down' ? ' hint' : ''}`} onClick={() => setWay('borrow')}>
            <span className="k">Borrow against them{market.state === 'down' && <em>Better in a fall</em>}</span>
            <b className="n">up to {rs(borrow.mf + borrow.fd)}</b>
            <small>{need > 0 ? `EMI about ${rs(emi)} a month for 12 months` : 'A loan against your funds or FDs'}</small>
            <small>Your investments stay invested</small>
          </button>
        </div>
      )}

      {way === 'take' && <>
      <div className="nd-tbl" role="table" aria-label="Where the money can come from">
        <div className="nd-tabs" role="tablist" aria-label="Places">
          <button type="button" role="tab" aria-selected={tab === 'use'} onClick={() => setTab('use')}>{need > 0 ? 'Plan' : 'Can be used'} <i className="n">{need > 0 ? rs(plan.total) : spare.length}</i></button>
          <button type="button" role="tab" aria-selected={tab === 'not'} onClick={() => setTab('not')}>Not used <i className="n">{ranked.skipped.length}</i></button>
        </div>
        <div className="nd-th" role="row"><span role="columnheader">{tab === 'not' ? 'Left out, and why' : need > 0 ? 'Where' : 'Where your money is'}</span><span role="columnheader" className="n h">You have</span><span role="columnheader" className="n">{tab === 'not' ? '' : 'Take out'}</span></div>

        {tab === 'use' && need > 0 && (
          <Group title="Take out from" tone="use" have={used.reduce((x, l) => x + l.value, 0)} take={plan.total}
            note={plan.short > 0 ? `${rs(plan.short)} short` : `${used.length} place${used.length === 1 ? '' : 's'}`} short={plan.short > 0}>
            {used.map((l) => (
              <Line key={l.key} name={name(l)} have={l.value}
                note={[l.sub, reachShort(l.reach)].filter(Boolean).join(' · ')}
                note2={`${whyShort(l.why)} · ${costOf(l)}`}
                take={<TakeIn l={l} set={set} put={put} />} />
            ))}
          </Group>
        )}

        {tab === 'use' && <Group title={need > 0 ? 'Can also use' : 'You can use'} tone="can" have={spare.reduce((x, l) => x + l.value, 0)} note={`${spare.length} place${spare.length === 1 ? '' : 's'}, next in line first`}
          empty={need > 0 ? 'Every place that can be used is used.' : 'Nothing that can be taken out quickly.'}>
          {spare.map((l) => (
            <Line key={l.key} name={name(l)} have={l.value} dim={need > 0}
              note={[l.sub, whyShort(l.why), reachShort(l.reach)].filter(Boolean).join(' · ')}
              take={need > 0 ? <TakeIn l={l} set={set} put={put} /> : null} />
          ))}
        </Group>}

        {tab === 'not' && <Group title="Not used" tone="not" have={notUsed} note="locked in, kept for a goal, property, gold, or a fund in a loss" empty="Nothing left out.">
          {ranked.skipped.map((s) => (
            <Line key={s.key} name={nameParts(s.name).base} have={s.value} dim note={[s.sub, skipShort(s.why)].filter(Boolean).join(' · ')} />
          ))}
        </Group>}

        {tab === 'use' && <div className={`nd-tot${plan.short > 0 ? ' short' : ''}`} role="row">
          <span role="cell">{need > 0 ? (plan.short > 0 ? `Short by ${rs(plan.short)}` : 'Total') : 'Can be taken out quickly'}</span>
          <b role="cell" className="n h">{rs(usable)}</b>
          <b role="cell" className="n">{need > 0 ? rs(plan.total) : rs(usable)}</b>
        </div>}
      </div>
      <p className="nd-foot"><Info /><span>{need > 0 ? 'Change any amount in Take out and the rest comes from the next places; 0 leaves one out.' : 'Type how much you need: the plan fills in Take out.'}
        {reset && <> <button type="button" className="nd-link" onClick={() => setSet({})}>Back to the plan</button></>}
        {' '}Long-term gains on equity funds: the first ₹1.25 lakh a year is tax-free. After you take it out, import your CAMS statement and update any FD on Other Investments. This page never changes your data.</span></p>
      </>}

      {way === 'borrow' && canBorrow && (
        <div className="nd-tbl nd-borrow" role="table" aria-label="Borrow instead">
          <div className="nd-gh" role="row"><span role="cell"><b><HandCoins />Borrow against your investments</b></span><span role="cell" className="n h" /><span role="cell" className="n">Up to</span></div>
          <p className="nd-sub">Your investments stay invested and keep growing. Useful when the market is down, or when you can repay soon.</p>
          {borrow.mf > 0 && <Line name="Loan against mutual funds" note="about half of equity funds, 80% of debt funds · interest about 10 to 11% a year" take={<b className="n">{rs(borrow.mf)}</b>} />}
          {borrow.fd > 0 && <Line name="Loan against FD" note="90% of your FDs · usually 1 to 2% above the FD's rate; the FD keeps running" take={<b className="n">{rs(borrow.fd)}</b>} />}
          {need > 0 && (
            <div className={`nd-emi ${!budget.started || !(t.income > 0) ? '' : emi <= t.emiOk ? 'ok' : emi <= t.emiStretch ? 'amb' : 'bad'}`}>
              <p><b>{rs(emi)} a month</b> repays {rs(need)} in 12 months at about 10.5%.{' '}
                {!budget.started || !(t.income > 0) ? 'Add your income & expenses to see whether that fits.'
                  : emi <= t.emiOk ? 'It fits: your SIPs keep going and all EMIs stay within 40% of take-home.'
                    : emi <= t.emiStretch ? 'It fits only if you cut SIPs for a while, which pushes your goals back.'
                      : 'It does not fit: spending, EMIs and SIPs would be more than your take-home. Taking money out is safer than this loan.'}</p>
              {(!budget.started || !(t.income > 0)) && <button type="button" className="cf-hl" onClick={() => navigate('/accounts/budget')}>Add income & expenses</button>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** one part of the table: its title, what it holds and what is taken from it */
function Group({ title, tone, have, take, note, short, empty, children }) {
  const kids = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean)
  return (
    <div className={`nd-g ${tone}`} role="rowgroup">
      <div className="nd-gh" role="row">
        <span role="cell"><b>{title}</b>{note && <small className={short ? 'short' : ''}>{note}</small>}</span>
        <b role="cell" className="n h">{have > 0 ? rs(have) : ''}</b>
        <b role="cell" className="n">{take > 0 ? rs(take) : ''}</b>
      </div>
      {kids.length ? kids : <p className="nd-none">{empty}</p>}
    </div>
  )
}

/** one place: its name and a short note (two lines for the places used), what it holds, what is taken */
function Line({ name, note, note2, have, take, dim }) {
  return (
    <div className={`nd-ln${dim ? ' dim' : ''}`} role="row">
      <span role="cell" className="nm"><span className="t">{name}</span>{note && <small>{note}</small>}{note2 && <small className="c">{note2}</small>}</span>
      <span role="cell" className="n h">{have > 0 ? rs(have) : ''}</span>
      <span role="cell" className="n tk">
        {take ?? <><span className="nd-dash h">—</span>{have > 0 && <span className="ph nd-hv">{rs(have)}</span>}</>}
        {take != null && have > 0 && <small className="ph">of {rs(have)}</small>}
      </span>
    </div>
  )
}

/** the amount to take from one place: typed by hand it is kept, and the rest comes from the next places */
function TakeIn({ l, set, put }) {
  const typed = set[l.key] != null
  return (
    <span className={`nd-in nd-sm${typed ? ' typed' : ''}`}>
      <i>₹</i>
      <input inputMode="numeric" value={typed ? num(set[l.key]).toLocaleString('en-IN') : l.take > 0 ? l.take.toLocaleString('en-IN') : ''} placeholder="0"
        aria-label={`Amount from ${l.name}`} onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ''); put(l.key, v) }} />
    </span>
  )
}

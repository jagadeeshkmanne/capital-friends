// Drifted funds, the rebalance plan and targets.
//   Drifted (home): only the funds more than their portfolio's limit away from target, grouped by portfolio.
//   Rebalance (a portfolio): the three ways to fix it side by side (Change SIPs, Lump sum, Sell & buy) with what each
//     costs or why it can't fix it, then one list of the funds to change with their action. Same rules as before
//     (utils/rebalancePlan); it is the maths for the user's own targets, never advice.
//   Targets (a portfolio): the share wanted in each fund; saves only when they add up to 100%.
import { useMemo, useState } from 'react'
import { Target, Repeat, FileUp, ArrowLeftRight, Check, Ban, AlertTriangle, Plus, Trash2 } from 'lucide-react'
import { useIsPhone } from '../../../components/native'
import { useData } from '../../../context/DataContext'
import { useToast } from '../../../context/ToastContext'
import FundSearchInput from '../../../components/forms/FundSearchInput'
import { planSIP, planLumpsum, planBuySell } from '../../../utils/rebalancePlan'
import { splitHouse } from '../../../utils/fundLabel'
import { useFmt, pc, Tap, Badge, SubScreen } from './ui'

/** One drifted fund: where it is against its target (a 0% target means the plan is to sell it), as a bar with the target marked */
function DriftRow({ x, right, onOpen }) {
  const t = x.target || 0, over = x.now > t, gap = `${over ? '▲' : '▼'}${pc(Math.abs(x.now - t))}`
  return (
    <Tap className="mf-row mf-rbr" onClick={onOpen}>
      <span className="nm"><b>{x.name}</b>
        <small className="n">{pc(x.now)} now · target {pc(t, 0)}{right ? <> · <span className={over ? 'amb' : 'blu'}>{gap}</span></> : null}{!right && (x.lsStop || x.sipStop) ? ' · fund house stopped new money' : ''}</small>
        <span className="mf-tgtb"><i style={{ width: `${Math.min(100, x.now)}%`, background: over ? 'var(--mf-amber)' : 'var(--mf-blue)' }} /><u style={{ left: `${Math.min(100, t)}%` }} /></span>
      </span>
      {right || <span className="vl n"><b className={over ? 'amb' : 'blu'}>{gap}</b><small className="mut">{over ? 'over' : 'under'}</small></span>}
    </Tap>
  )
}

// ── home: every drifted fund, by portfolio (two portfolios to a row on a laptop) ──
export function MFDrifted({ v, props, open, back }) {
  const { inr } = useFmt()
  const withFunds = v.ports.filter((q) => q.pos.length)
  const ps = withFunds.filter((q) => q.tsum && q.off.length), n = ps.reduce((s, q) => s + q.off.length, 0)
  const onT = withFunds.filter((q) => q.tsum && !q.off.length), noT = withFunds.filter((q) => !q.tsum)
  return (
    <SubScreen k="drifted" width={980} title="Drifted" subtitle={n ? `${n} fund${n > 1 ? 's' : ''} off target in ${ps.length} portfolio${ps.length > 1 ? 's' : ''}` : 'Every fund on target'} onBack={back}>
      <div className="mf-page">
        {ps.length ? (
          <div className="mf-dgrid">
            {ps.map((q) => (
              <div key={q.id} className="mf-sec">
                <div className="mf-sech"><h3>{props.dn(q.name)}</h3><span className="n">{q.off.length} of {q.pos.length} off · {inr(q.value)}</span></div>
                <div className="mf-card mf-list">
                  {q.off.map((x) => <DriftRow key={x.key} x={x} onOpen={() => open({ p: q.id, f: x.key })} />)}
                  <button type="button" className="mf-rbgo" onClick={() => open({ p: q.id, v: 'rebal' })}>Rebalance plan ›</button>
                </div>
              </div>
            ))}
          </div>
        ) : <div className="mf-card mf-msg ok" style={{ marginTop: 4 }}><Check size={20} /><span><b>Nothing drifted.</b> Every fund is within its limit of its target.</span></div>}
        <p className="mf-note">Only funds further from their target than their portfolio's limit show here, and funds you still hold at a 0% target.
          {onT.length > 0 && ` On target: ${onT.map((q) => props.dn(q.name)).join(', ')}.`}
          {noT.length > 0 && <> No targets yet: {noT.map((q, i) => <span key={q.id}>{i ? ', ' : ''}<button type="button" className="mf-lnk" onClick={() => open({ p: q.id, v: 'targets' })}>{props.dn(q.name)}</button></span>)}.</>}
        </p>
      </div>
    </SubScreen>
  )
}

const OPT = { sip: ['Change SIPs', Repeat], lump: ['Lump sum', FileUp], move: ['Sell & buy', ArrowLeftRight] }
const ORDER = ['sip', 'lump', 'move']
const names = (xs) => xs.map((x) => x.name).join(', ')
const many = (xs, one, more) => (xs.length > 1 ? more : one)

// ── one portfolio: how to fix its drift ──
// The plans are the app's own maths (utils/rebalancePlan, the same as before): a fund whose fund house stopped SIPs or
// lump sums gets none, and the money is worked out for the other funds. On a laptop the choice sits on the left and
// the funds it changes on the right.
export function MFRebalance({ q, v, props, open, back }) {
  const { inr, rs } = useFmt()
  const { sips } = v
  const [how, setHow] = useState(null)
  const [typed, setTyped] = useState('')
  const hs = useMemo(() => q.pos.map((x) => x.h), [q])
  const sipT = q.p.sipTarget || sips.portfolios[q.id] || 0
  const P = useMemo(() => ({
    sip: planSIP({ ...q.p, sipTarget: sipT }, hs, q.value),
    lump: planLumpsum(q.p, hs, q.value, typed),
    move: planBuySell(q.p, hs, q.value),
  }), [q, hs, sipT, typed])
  const name = props.dn(q.name)
  const tOk = Math.abs(q.tsum - 100) < 0.5
  const zeroT = q.pos.filter((x) => !x.target)   // held at a 0% target: the plan is to sell it
  const msg = (I, body, cls = '') => <div className={`mf-card mf-msg ${cls}`}><I size={20} /><span>{body}</span></div>
  const posOf = (h) => q.pos.find((x) => x.h === h)
  if (!q.pos.length) return <SubScreen k={'rb' + q.id} width={1040} title="Rebalance" subtitle={name} onBack={back}><div className="mf-page mf-narrow">{msg(Target, <>No funds in this portfolio yet, so there is nothing to rebalance.</>)}</div></SubScreen>
  if (!q.tsum) return <SubScreen k={'rb' + q.id} width={1040} title="Rebalance" subtitle={name} onBack={back}><div className="mf-page mf-narrow">{msg(Target, <>No targets set yet, so there is nothing to rebalance to. <button type="button" className="mf-lnk" onClick={() => open({ p: q.id, v: 'targets' })}>Set targets</button></>)}</div></SubScreen>
  if (!q.off.length) return <SubScreen k={'rb' + q.id} width={1040} title="Rebalance" subtitle={name} onBack={back}><div className="mf-page mf-narrow">{msg(Check, <><b>Nothing drifted.</b> Every fund is within {pc(q.th, 0)} of its target, so there is nothing to rebalance.</>, 'ok')}</div></SubScreen>

  // a plan works when its maths gives one: new SIPs that differ from the usual ones, a lump sum some fund with a target
  // still takes, or the sales and buys
  const lumpOpen = q.pos.some((x) => x.target > 0 && !x.lsStop)
  // SIPs: the plan's monthly SIP for each fund against the one going in now (from CAMS). A fund whose fund house stopped
  // new SIPs is left as it is (null); a fund at a 0% target gets none.
  const sipNow = (x) => (x.sip?.running ? Number(x.sip.perMonth) || 0 : 0)
  const sipWant = (x) => { if (x.sipStop) return null; const r = P.sip.rows?.find((y) => y.h === x.h); return r ? r.suggestedSIP : 0 }
  const sipDiff = P.sip.status === 'ok' ? q.pos.filter((x) => { const w = sipWant(x); return w != null && Math.abs(w - sipNow(x)) >= 1 }) : []
  const works = (h) => (h === 'sip' ? sipDiff.length > 0 : P[h].status === 'ok' && (h !== 'lump' || lumpOpen))
  const does = (h) => works(h) && (h === 'lump' ? P.lump.total >= 1 : h === 'move' ? P.move.rows.length > 0 : true)
  const cur = how || ORDER.find(does) || ORDER.find(works) || 'move', plan = P[cur], ok = works(cur)
  const alt = ORDER.filter((h) => h !== cur && works(h)).map((h) => OPT[h][0])
  const tryAlt = alt.length ? ` Try ${alt.join(' or ')}.` : ''

  const card = (h) => {
    const pl = P[h], good = works(h), [label, I] = OPT[h]
    const [big, sub, cls] = good
      ? h === 'sip' ? [<>{inr(pl.total)}<small>/mo</small></>, 'New split · no tax · slow', '']
        : h === 'lump' ? (pl.total >= 1 ? [inr(pl.total), 'Nothing sold · no tax', ''] : ['Any amount', 'Type it to split it', ''])
          : [inr(pl.rows.filter((r) => r.amount > 0 && !r.isBlocked).reduce((s, r) => s + r.amount, 0)), 'Fixes it now · tax may apply', '']
      : pl.status === 'noSipTarget' ? ['No SIP', 'No monthly SIP set', ' nc']
        : pl.status === 'balanced' || (h === 'sip' && pl.status === 'ok') ? ['No change', h === 'sip' ? 'SIPs already fit' : 'Each under ₹500', ' nc']
          : ["Can't fix", 'See why', ' no']
    return (
      <button key={h} type="button" className={`mf-opt3${h === cur ? ' on' : ''}${cls}`} onClick={() => setHow(h)}>
        <span className="h"><I size={16} />{label}</span><b className="n">{big}</b><small>{sub}</small>
      </button>
    )
  }

  // the action for one fund under the picked plan: [text, colour, small line]
  const act = (x) => {
    const stopped = cur === 'sip' ? x.sipStop : x.lsStop
    if (cur === 'move') {
      const r = plan.rows?.find((y) => y.h === x.h)
      if (r) return r.isExit ? [`Sell all ${inr(-r.amount)}`, 'down', 'target 0%'] : r.isBlocked ? ['No change', 'dim', 'fund house stopped'] : [`${r.amount > 0 ? 'Buy' : 'Sell'} ${inr(Math.abs(r.amount))}`, r.amount > 0 ? 'up' : 'down', `→ ${pc(r.target)}`]
    }
    if (cur === 'lump') {
      const r = plan.rows?.find((y) => y.h === x.h)
      if (r && r.invest >= 1) return [`Add ${inr(r.invest)}`, 'up', `→ ${pc(r.newPct)}`]
    }
    if (cur === 'sip') {
      const w = sipWant(x), now = sipNow(x)
      if (w == null) return ['No change', 'dim', 'fund house stopped']
      if (Math.abs(w - now) >= 1) return [w ? `${rs(w)} a month` : 'Pause SIP', w > now ? 'up' : 'down', now ? `now ${rs(now)}` : 'new SIP']
      return ['No change', 'dim', now ? `${rs(now)} a month` : !x.target ? 'target 0%' : '']
    }
    if (stopped) return ['No change', 'dim', 'fund house stopped']
    return ['No change', 'dim', !x.target ? 'target 0%' : '']
  }

  let list, side = null, note = null
  if (ok) {
    const touched = cur === 'move' ? plan.rows.map((r) => r.h) : cur === 'lump' ? plan.rows.filter((r) => r.invest >= 1).map((r) => r.h) : sipDiff.map((x) => x.h)
    const shown = [...new Set([...q.off.map((x) => x.h), ...touched])].map(posOf).filter(Boolean)
    const stoppedHere = (plan.blocked || []).map((r) => posOf(r.h)).filter(Boolean)
    const overNow = q.off.filter((x) => x.now > (x.target || 0))
    list = (
      <div className="mf-sec">
        <div className="mf-sech"><h3>Funds to change</h3><span className="n">{q.off.length} of {q.pos.length} drifted</span></div>
        <div className="mf-card mf-list">
          {shown.map((x) => { const [a, c, s2] = act(x); return <DriftRow key={x.key} x={x} onOpen={() => open({ p: q.id, f: x.key })} right={<span className="vl n"><b className={c}>{a}</b><small className={c === 'dim' && s2 && s2 !== 'target 0%' ? 'amb' : 'mut'}>{s2}</small></span>} /> })}
        </div>
      </div>
    )
    if (cur === 'lump') {
      side = (
        <div className="mf-card mf-amt">
          <span>Amount to add</span>
          <label><b>₹</b><input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^0-9]/g, ''))} placeholder={Math.round(plan.suggested || plan.amount || 0).toLocaleString('en-IN')} aria-label="Amount to add" /></label>
          <small>{typed ? (plan.isPartial ? 'Less than the worked-out amount: split by how short each fund is' : 'Your amount, split by how short each fund is') : plan.suggested > 0 ? 'Worked out from your targets. Type your own amount to change it.' : 'Type an amount: it is split by how short each fund is'}</small>
        </div>
      )
    }
    const stopTxt = stoppedHere.length ? `${names(stoppedHere)} ${many(stoppedHere, 'has', 'have')} ${cur === 'sip' ? 'new SIPs' : 'lump sums'} stopped by the fund house, so ${cur === 'move' ? 'it stays as it is and the other targets are scaled up to fill 100%' : 'the money goes to the other funds'}. ` : ''
    note = cur === 'sip' ? `${stopTxt}Your SIP is split by your targets: a fund short of its target gets more for now, one over it none. Compared with the SIPs going in now, from CAMS.`
      : cur === 'lump' ? `${stopTxt}${overNow.length ? `Adding money brings ${names(overNow)} down only slowly, as the others grow; Sell & buy does it now. ` : ''}Nothing is sold, so no tax.`
        : `${stopTxt}Funds within the limit are left as they are. Selling may have tax.`
  } else {
    const short = q.pos.filter((x) => x.target > 0 && x.now < x.target && x.sipStop)
    const why = plan.status === 'noSipTarget'
      ? <><b>No monthly SIP for this portfolio.</b> Add a SIP target in <button type="button" className="mf-lnk" onClick={() => props.setModal({ editPortfolio: q.p })}>Edit</button>, or pick another way.</>
      : cur === 'sip' && (plan.status === 'balanced' || plan.status === 'ok')
        ? <><b>Your SIPs already fit.</b> {plan.status === 'balanced' ? `Every fund with a target is within ${pc(q.th, 0)} of it.` : 'The SIPs going in now match the plan.'}{short.length ? ` ${names(short)} ${many(short, 'is', 'are')} short of ${many(short, 'its target', 'their targets')}, but the fund house stopped new SIPs.` : ''}{zeroT.length ? ` ${names(zeroT)} ${many(zeroT, 'has', 'have')} a 0% target: ${zeroT.some((x) => sipNow(x) > 0) ? `${many(zeroT, 'its', 'their')} SIP can stop, and ` : ''}${many(zeroT, 'its', 'their')} share falls slowly as the others grow.` : ''}{tryAlt}</>
        : plan.status === 'balanced'
          ? <><b>Nothing worth moving.</b> Each change would be under ₹500.</>
          : plan.status === 'noTakers'
            ? <><b>Changing SIPs can't fix this.</b> {short.length ? `${names(short)} ${many(short, 'is', 'are')} short of ${many(short, 'its target', 'their targets')}, but the fund house stopped new SIPs.` : 'No fund can take more SIP money.'}{zeroT.length ? ` ${names(zeroT)} ${many(zeroT, 'has', 'have')} a 0% target, so ${many(zeroT, 'it gets', 'they get')} no SIP.` : ''}{tryAlt}</>
            : cur === 'lump' && !lumpOpen
              ? <><b>A lump sum can't fix this.</b> The fund house stopped lump sums in every fund with a target.{tryAlt}</>
              : <><b>{OPT[cur][0]} can't fix this.</b>{tryAlt}</>
    side = msg(plan.status === 'balanced' || plan.status === 'ok' ? Check : Ban, why)
    list = (
      <div className="mf-sec"><div className="mf-sech"><h3>Drifted</h3><span className="n">{q.off.length} of {q.pos.length} funds</span></div>
        <div className="mf-card mf-list">{q.off.map((x) => <DriftRow key={x.key} x={x} onOpen={() => open({ p: q.id, f: x.key })} />)}</div></div>
    )
  }
  const tail = ' Worked out from your own targets, not advice. Your next import updates this.'
  return (
    <SubScreen k={'rb' + q.id} width={1040} title="Rebalance" subtitle={name} onBack={back}>
      <div className="mf-page">
        {!tOk && msg(AlertTriangle, <><b>Targets add up to {Math.round(q.tsum)}%.</b> The plans below use them as they are.{zeroT.length ? ` ${names(zeroT)} ${many(zeroT, 'has', 'have')} a 0% target, so a plan can only sell ${many(zeroT, 'it', 'them')}.` : ''} Set targets to 100% for the right plan.<br /><button type="button" className="mf-btn pri" style={{ marginTop: 10, height: 32 }} onClick={() => open({ p: q.id, v: 'targets' })}>Set targets</button></>, 'amb')}
        <div className="mf-2col">
          <div className="a-side">
            <div className="mf-sec">
              <div className="mf-sech"><h3>How to fix it</h3><span>pick one</span></div>
              <div className="mf-opts">{ORDER.map(card)}</div>
            </div>
            {side}
            <p className="mf-note lap-only">{note}{tail}</p>
          </div>
          <div className="a-main">{list}<p className="mf-note ph-only">{note}{tail}</p></div>
        </div>
      </div>
    </SubScreen>
  )
}

// ── one portfolio: targets ──
export function MFTargets({ q, props, back }) {
  const { inr } = useFmt()
  const { updateHoldingAllocations } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  // every row of the portfolio goes back when saving, as the sheet removes a row with no units that is left out:
  // held funds, planned ones (can be removed here) and sold ones (shown only while they still have a target)
  const [rows, setRows] = useState(() => [
    ...q.pos.map((x) => ({ x, kind: 'held', schemeCode: x.h.schemeCode || x.code, fundName: x.h.fundName, target: x.target, isNew: false })),
    ...q.zero.filter((y) => !y.sold || y.target > 0).map((y) => ({ x: null, kind: y.sold ? 'sold' : 'planned', schemeCode: y.h.schemeCode || y.code, fundName: y.h.fundName, target: y.target, isNew: false })),
  ])
  const codeOf = (y) => String(y.h.schemeCode || y.code)
  const kept = q.zero.filter((y) => y.sold && !(y.target > 0) && !rows.some((r) => String(r.schemeCode) === codeOf(y)))
    .map((y) => ({ schemeCode: y.h.schemeCode || y.code, fundName: y.h.fundName, targetAllocationPct: y.target, isNew: false }))
  const [adding, setAdding] = useState(false)
  const [newFund, setNewFund] = useState(null)
  const total = rows.reduce((s, r) => s + (Number(r.target) || 0), 0), r100 = Math.round(total * 10) / 10, ok = Math.abs(total - 100) < 0.05
  const set = (code, val) => setRows((prev) => prev.map((r) => (r.schemeCode === code ? { ...r, target: Math.max(0, Math.min(100, Math.round((Number(val) || 0) * 100) / 100)) } : r)))
  async function save() {
    if (!ok) return
    showBlockUI('Saving targets...')
    try {
      await updateHoldingAllocations(q.id, [...rows.map((r) => ({ schemeCode: r.schemeCode, fundName: r.fundName, targetAllocationPct: Number(r.target) || 0, isNew: r.isNew })), ...kept])
      showToast('Targets saved'); back()
    } catch (err) { showToast(err.message || 'Could not save the targets', 'error') } finally { hideBlockUI() }
  }
  const isPhone = useIsPhone()
  const help = `The share of this portfolio each fund should be. The rebalance plan works toward these, and a fund more than ${pc(q.th, 0)} away from its target counts as drifted. A fund you still hold can't be removed: set its target to 0% to plan to sell it. A planned fund can be taken out with the bin.`
  const color = ok ? 'var(--mf-up)' : total > 100 ? 'var(--mf-down)' : 'var(--mf-amber)'
  const bar = useMemo(() => (
    <div className={isPhone ? 'mf-page mf-savebar' : 'mf-savebar'}>
      <span className="n" style={{ color }}>{ok ? '100% set' : `${r100}% · needs 100%`}</span>
      <button type="button" className="mf-btn" onClick={back}>Cancel</button>
      <button type="button" className="mf-btn pri" disabled={!ok} onClick={save}>Save targets</button>
    </div>
  ), [ok, r100, rows, isPhone])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <SubScreen k={'tg' + q.id} width={760} title="Targets" subtitle={props.dn(q.name)} onBack={back} footer={bar}>
      <div className="mf-page">
        <div className="mf-2col tg">
        <div className="a-side">
        <div className="mf-card mf-tsum">
          <div className="h"><span>Targets add up to</span><b className="n" style={{ color }}>{r100}%</b></div>
          <div className="bar"><i style={{ width: `${Math.min(100, total)}%`, background: color }} /></div>
          <small style={{ color: ok ? 'var(--text-muted)' : color }}>{ok ? 'Ready. The rebalance plan uses these.' : total > 100 ? `${Math.round((total - 100) * 10) / 10}% too much. Bring it down to 100%.` : `Set ${Math.round((100 - total) * 10) / 10}% more so it adds up to 100%.`}</small>
        </div>
        <p className="mf-note lap-only">{help}</p>
        </div>
        <div className="a-main">
        <div className="mf-card mf-list">
          {rows.map((r) => {
            const x = r.x, off = x && r.target > 0 && Math.abs(x.now - r.target) > q.th
            return (
              <div key={r.schemeCode} className={`mf-trow${off ? ' off' : ''}`}>
                <Badge house={splitHouse(r.fundName).house} name={r.fundName} />
                <span className="mf-tn"><b>{x ? x.name : r.fundName}</b><small className="n">{x ? <><span className="nw">Now {pc(x.now)}</span> · {inr(x.value)}{total > 0 && !(Number(r.target) > 0) ? <span className="amb"> · at 0%, plans sell it</span> : null}</>
                  : r.kind === 'sold' ? <span className="amb">Sold · set it to 0%</span> : r.isNew ? 'New · planned' : 'Planned · not bought yet'}</small></span>
                <span className="mf-stp n">
                  <button type="button" aria-label="Less" onClick={() => set(r.schemeCode, (Number(r.target) || 0) - 1)}>−</button>
                  <label><input inputMode="decimal" value={r.target} onChange={(e) => set(r.schemeCode, e.target.value.replace(/[^0-9.]/g, ''))} aria-label={`Target for ${x ? x.name : r.fundName}`} /><em>%</em></label>
                  <button type="button" aria-label="More" onClick={() => set(r.schemeCode, (Number(r.target) || 0) + 1)}>+</button>
                  {!x && r.kind !== 'sold' && <button type="button" aria-label="Remove fund" title="Take it out of this portfolio's plan" className="rm" onClick={() => setRows((prev) => prev.filter((y) => y.schemeCode !== r.schemeCode))}><Trash2 size={16} /></button>}
                </span>
              </div>
            )
          })}
          {adding ? (
            <div className="mf-add">
              <FundSearchInput value={newFund} onSelect={(f) => setNewFund(f.schemeCode ? f : null)} placeholder="Search fund to add..." />
              <div className="row">
                <button type="button" className="mf-btn pri" disabled={!newFund || rows.some((r) => r.schemeCode === newFund?.schemeCode)}
                  onClick={() => { const had = q.zero.some((y) => codeOf(y) === String(newFund.schemeCode)); setRows((prev) => [...prev, { x: null, kind: 'planned', schemeCode: newFund.schemeCode, fundName: newFund.fundName, target: 0, isNew: !had }]); setNewFund(null); setAdding(false) }}>Add</button>
                <button type="button" className="mf-btn" onClick={() => { setAdding(false); setNewFund(null) }}>Cancel</button>
              </div>
            </div>
          ) : <button type="button" className="mf-more" onClick={() => setAdding(true)}><Plus size={15} style={{ display: 'inline', verticalAlign: '-3px' }} /> Add a fund you plan to buy</button>}
        </div>
        <p className="mf-note ph-only">{help}</p>
        </div>
        </div>
      </div>
    </SubScreen>
  )
}


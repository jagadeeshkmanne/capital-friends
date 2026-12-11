// Before a statement is imported: a goal whose money is locked and whose date has come (or whose locked units this
// statement shows sold) gets one answer first: "withdrawn" (tick what was used, the goal closes) or "not yet" (it
// stays locked). The Import button waits for the answers, so a sale in the statement is never read the wrong way.
import { useEffect, useState } from 'react'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import { useGoalClose } from '../../hooks/useGoalClose'
import { useMaskText } from '../../hooks/useMaskText'
import { formatINR } from '../../data/familyData'
import { goalIcon } from '../../utils/goalStatus'
import { LockView, AsideCtx, GOALS_HOME_CSS } from './GoalsHome'
import { goalsToAsk } from '../../utils/goalLockView'

const L = (v) => formatINR(Math.round(v || 0))
export default function GoalsImportGate({ preview, onReady }) {
  const { todo, pool } = useGoalsPlan()
  const closeGoal = useGoalClose()
  const mt = useMaskText()
  const [answer, setAnswer] = useState({})   // goalId -> 'later' | 'open' (ticking) | 'closed'
  const ask = goalsToAsk(todo, pool?.aside, preview)
  const pending = ask.filter((x) => answer[x.s.goal.goalId] !== 'later' && answer[x.s.goal.goalId] !== 'closed')
  useEffect(() => { onReady(pending.length === 0) }, [pending.length, onReady])
  const closed = Object.entries(answer).filter(([, v]) => v === 'closed').length
  if (!ask.length && !closed) return null
  const close = (gid) => async (g, how, opts) => { const ok = await closeGoal(g, how, opts); if (ok) setAnswer((a) => ({ ...a, [gid]: 'closed' })); return ok }
  return (
    <AsideCtx.Provider value={pool?.aside || {}}>
      <div className="g2 ig">
        <style>{GOALS_HOME_CSS + IG_CSS}</style>
        <div className={`ig-h ${pending.length ? 'warn' : 'ok'}`}>
          <b>{pending.length ? `First, ${pending.length === 1 ? 'one goal' : `${pending.length} goals`} ready to withdraw` : '✓ Goals answered'}</b>
          <span>{pending.length ? 'Did you withdraw money for it? Answer before importing, so the statement is read the right way.' : 'You can import now.'}</span>
        </div>
        {ask.map(({ s, sold }) => {
          const g = s.goal, gid = g.goalId, a = answer[gid], has = pool?.aside?.[gid]?.now ?? s.has
          const past = new Date(g.targetDate) <= new Date()
          return (
            <div key={gid} className="ig-g">
              <div className="ig-gh">
                <span className="ig-i">{goalIcon(g)}</span>
                <span className="ig-n"><b>{mt(g.goalName)}</b><small>{L(has)} locked · {past ? 'date reached' : `due ${new Date(g.targetDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}{sold.rs >= 1000 ? ` · this statement shows ${L(sold.rs)} of it sold` : ''}</small></span>
                {a === 'later' && <span className="ig-a">Not yet · stays locked <button type="button" onClick={() => setAnswer({ ...answer, [gid]: undefined })}>Change</button></span>}
                {a === 'closed' && <span className="ig-a ok">✓ Closed</span>}
                {(!a || a === 'open') && <span className="ig-b">{!a && <button type="button" className="p" onClick={() => setAnswer({ ...answer, [gid]: 'open' })}>Yes, I withdrew</button>}<button type="button" onClick={() => setAnswer({ ...answer, [gid]: 'later' })}>Not yet</button></span>}
              </div>
              {a === 'open' && <div className="rb ig-l"><LockView s={s} mt={mt} closeGoal={close(gid)} navigate={() => {}} closeOnly soldNow={sold.units} /></div>}
            </div>
          )
        })}
      </div>
    </AsideCtx.Provider>
  )
}

const IG_CSS = `
.ig{display:flex;flex-direction:column;gap:8px}
.ig-h{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:12px;border:1px solid var(--border)}
.ig-h.warn{border-color:color-mix(in srgb,#f59e0b 45%,transparent);background:color-mix(in srgb,#f59e0b 7%,transparent)}.ig-h.warn b{color:#fbbf24}
.ig-h.ok{border-color:color-mix(in srgb,#10b981 35%,transparent);background:color-mix(in srgb,#10b981 6%,transparent)}.ig-h.ok b{color:#34d399}
.ig-h b{font-size:14px}.ig-h span{font-size:12.5px;color:var(--text-muted)}
.ig-g{border:1px solid var(--border);border-radius:12px;background:var(--bg-card);overflow:hidden}
.ig-gh{display:flex;align-items:center;gap:10px;padding:10px 12px;flex-wrap:wrap}
.ig-i{font-size:18px}.ig-n{flex:1;min-width:0;display:flex;flex-direction:column}.ig-n b{font-size:14px;color:var(--text-primary)}.ig-n small{font-size:12px;color:var(--text-dim)}
.ig-b{display:flex;gap:6px}.ig-b button,.ig-a button{padding:6px 12px;border-radius:9px;font-size:12.5px;font-weight:600;border:1px solid var(--border);color:var(--text-secondary,var(--text-primary));background:var(--bg-card)}
.ig-b button.p{background:#059669;border-color:transparent;color:#fff}
.ig-a{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-muted)}.ig-a.ok{color:#34d399;font-weight:600}.ig-a button{padding:3px 9px}
.ig-l{border-top:1px solid var(--border)}
`

import { useState } from 'react'
import { Target, GraduationCap, Umbrella, Home, ShieldCheck, RotateCcw, ArrowRight } from 'lucide-react'
import GoalForm from '../components/forms/GoalForm'
import { buildGoalPlan } from '../utils/goalPlan'
import { PlanByYear, GoalHelp, GP_CSS, L } from './goals/GoalsPlanPage'
import { GoalTabs, GoalsStrip, GOALS_HOME_CSS } from './goals/GoalsHome'

// Public goal planner. It runs in a frame inside /goal-planner/, a static page made by seo/gen.py with the same
// layout as the calculators. Inside: the app's own Add Goal form, then the goal's plan with the app's own tabs
// (Year by year, How it works). Nothing is stored and nothing touches a signed-in user's data.
const TYPES = [
  ['Retirement', 'Retirement', Umbrella],
  ['Child Education', 'Education', GraduationCap],
  ['Home Purchase', 'House', Home],
  ['Emergency Fund', 'Emergency', ShieldCheck],
  ['Custom', 'Any goal', Target],
]

// the plan the app would show for this goal if it held no money yet: the SIP it needs goes in from today
function guestPlan(data) {
  // the form hands "Withdraw over N years" and "Repeats" as extras (the app keeps them in Settings, see goalExtras.js)
  const { _extras: ex = {}, ...rest } = data
  const goal = { ...rest, goalId: 'guest', goalName: data.goalName || data.goalType, isActive: true, status: 'Active',
    payYears: Math.max(1, Math.round(Number(ex.payYears) || 1)), repeatYears: Math.max(0, Math.round(Number(ex.repeat) || 0)) }
  const plan = buildGoalPlan({ goals: [goal], attribution: {}, mfHoldings: [], mappings: [], eqOf: () => 0 })
  return plan.goals[0] || null
}

// same rule as the app (AuthContext): a token, or a remembered user who did not sign out
function signedIn() {
  try { return !!localStorage.getItem('cf_access_token') || (!!localStorage.getItem('cf_user_profile') && localStorage.getItem('cf_idb_stale') !== '1') } catch { return false }
}
// analytics live in the page around the frame (public/ga.js); the frame itself sends nothing of its own
function ga(...a) { try { (window.parent && window.parent.gtag ? window.parent.gtag : window.gtag)?.(...a) } catch { /* no analytics */ } }
// ask the page around the frame to bring the planner's top into view (after the plan opens or the form comes back)
function toTop() { try { if (window.parent !== window) window.parent.postMessage({ cfgp: 'top' }, location.origin) } catch { /* not framed */ } }

const X_CSS = `
.gpx{padding:14px;color:var(--text-primary)}
.gpx-types{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:12px}
.gpx-types button{display:flex;align-items:center;justify-content:center;gap:7px;height:40px;padding:0 10px;border-radius:10px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-muted);font:inherit;font-size:13px;font-weight:600;white-space:nowrap}
.gpx-types button:hover{color:var(--text-primary);border-color:rgba(0,179,134,.5)}
.gpx-types button[aria-selected="true"]{border-color:#00b386;background:rgba(0,179,134,.16);color:#fff}
.gpx-types svg{flex:none}
.gpx-form{border:1px solid var(--border);border-radius:14px;background:var(--bg-card);padding:14px 16px}
.gpx-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.gpx-h b{display:block;font-size:18px;font-weight:700;color:#fff;line-height:1.3}
.gpx-h small{display:block;font-size:12.5px;color:var(--text-muted);margin-top:2px}
.gpx-h button{display:inline-flex;align-items:center;gap:6px;flex:none;height:36px;padding:0 12px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:transparent;color:var(--text-secondary);font:inherit;font-size:13px;font-weight:600}
.gpx-h button:hover{color:#fff;border-color:rgba(255,255,255,.3)}
.gpx .gl-strip{margin-bottom:12px}
.gpx .gp-panel.gd-body{margin:0}
.gpx-go{display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 12px;margin-top:12px;padding:12px 16px;border-radius:12px;background:linear-gradient(135deg,rgba(0,179,134,.24),rgba(0,179,134,.08));border:1px solid rgba(0,179,134,.5);color:#fff;text-decoration:none}
.gpx-go span{font-weight:700;font-size:14.5px}
.gpx-go small{grid-row:2;font-size:12px;color:var(--text-muted)}
.gpx-go svg{grid-row:1/3;grid-column:2;color:#5fe0bd}
.gpx-go:hover{border-color:#00b386;text-decoration:none}
@media(max-width:600px){
 .gpx{padding:10px}
 .gpx-types{display:flex;overflow-x:auto;scrollbar-width:none;margin:0 -10px 10px;padding:0 10px}
 .gpx-types::-webkit-scrollbar{display:none}
 .gpx-types button{flex:none}
 .gpx-form{padding:12px}
 .gpx-h{align-items:flex-start}
 .gpx-h b{font-size:16.5px}
}
`

export default function GoalPlannerPage() {
  const [type, setType] = useState('Retirement')
  const [n, setN] = useState(0)          // remount key: a new type, or "plan another goal"
  const [done, setDone] = useState(null)
  const [tab, setTab] = useState('years')
  const signed = signedIn()

  const onSave = async (data) => {
    setDone({ data, p: guestPlan(data) })
    setTab('years')
    ga('event', 'goal_planner_plan', { goal_type: data.goalType })
    setTimeout(toTop, 60)
  }
  const again = () => { setDone(null); setN(n + 1); setTimeout(toTop, 60) }

  const p = done?.p, g = p?.goal
  const yr = g ? new Date(g.targetDate).getFullYear() : null
  const pay = Math.max(1, Number(g?.payYears) || 1)
  const name = done ? (done.data.goalName || done.data.goalType) : ''

  return (
    <div className="cf-app gpx" style={{ fontFamily: "'Inter', sans-serif" }}>
      <style>{GP_CSS + GOALS_HOME_CSS + X_CSS}</style>
      {!done && (
        <div className="gpx-types" role="tablist" aria-label="Goal type">
          {TYPES.map(([k, label, Icon]) => (
            <button key={k} type="button" role="tab" aria-selected={type === k} onClick={() => { setType(k); setN(n + 1) }}><Icon size={15} />{label}</button>
          ))}
        </div>
      )}
      {done ? (
        <div className="gpx-plan">
          <div className="gpx-h">
            <div><b>{name}{yr ? ` · ${yr}` : ''}</b><small>{p ? (pay > 1 ? `Paid over ${pay} years from ${yr}` : `Due in ${yr}`) + ` · ${p.yearsLeft} ${p.yearsLeft === 1 ? 'year' : 'years'} to go` : 'Set a target date to see the plan'}</small></div>
            <button type="button" onClick={again}><RotateCcw size={14} /> Plan another goal</button>
          </div>
          {p ? (
            <>
              <GoalsStrip cells={[
                { label: 'Goal amount', value: L(p.target), note: pay > 1 ? `over ${pay} years from ${yr}` : `in ${yr}, with inflation` },
                { label: 'SIP needed', value: p.sipNeeded > 0 ? `${L(p.sipNeeded)}/mo` : 'None', note: 'from today, with nothing saved yet' },
                p.bucketMode
                  ? { label: 'Equity today', value: '3 buckets', note: 'retirement is under 5 years away' }
                  : { label: 'Equity today', value: `${p.eqTarget}%`, note: `${100 - p.eqTarget}% in debt and safe funds` },
              ]} />
              <div className="gp-panel gd-body">
                <GoalTabs value={tab} onChange={setTab} options={[['years', 'Year by year'], ['help', 'How it works']]} />
                {tab === 'years' && <PlanByYear p={p} bare />}
                {tab === 'help' && <GoalHelp p={p} />}
              </div>
            </>
          ) : null}
          <a className="gpx-go" href={signed ? '/dashboard' : '/#signin'} target="_top" onClick={(e) => {
            ga('event', 'app_cta', { place: 'planner', signed: signed ? 'yes' : 'no' })
            // not signed in: Google's sign-in opens right here (the page around the frame has it, public/seo/signin.js)
            try { if (!signed && window.parent !== window && window.parent.cfSignIn && window.parent.cfSignIn()) e.preventDefault() } catch { /* the home page instead */ }
          }}>
            <span>{signed ? 'Add this goal in your app' : 'Run this plan on your real funds'}</span>
            <small>{signed ? 'Goals → Add goal: the same form, counted against your own money' : 'Sign in free with Google · your data stays in your own Google Drive'}</small>
            <ArrowRight size={18} />
          </a>
        </div>
      ) : (
        <div className="gpx-form">
          <GoalForm key={`${type}-${n}`} defaultType={type} onSave={onSave} onCancel={again} submitLabel="See the year-by-year plan →" />
        </div>
      )}
    </div>
  )
}

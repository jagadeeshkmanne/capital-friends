// Home's tiles (tileModel.js works them out): four groups of four, each tile its page's key number, one line, and an
// orange count of what waits there (what to do or decide is listed above them: NeedsYou.jsx). A tap opens that page. On a phone they sit four to a row like the More menu
// (name and number); wider, two and then four to a row with the line under the number.
import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, CreditCard, HandCoins, ShieldPlus, PieChart, CandlestickChart, Gem, Target, LifeBuoy, TreePalm, Scale, ChartColumn, Banknote, Bell, ClipboardCheck, FileUp } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useBudget } from '../../hooks/useBudget'
import { useLastImport } from '../../hooks/useLastImport'
import { useFundNav } from '../../hooks/useFundNav'
import { useBenchHistories } from '../../utils/benchmarks'
import { checkupAuto, checkupAnswers, checkupScore } from '../../utils/checkupScore'
import { buildTiles, vsIndexOf } from './tileModel'
import './home-tiles.css'

const ICONS = { ShieldCheck, CreditCard, HandCoins, ShieldPlus, PieChart, CandlestickChart, Gem, Target, LifeBuoy, TreePalm, Scale, ChartColumn, Banknote, Bell, ClipboardCheck, FileUp }

function Tile({ t, onGo }) {
  const Icon = ICONS[t.icon] || Target
  return (
    <button type="button" className={`ht-t${t.act ? ' act' : ''}${t.muted ? ' mute' : ''}`} style={{ '--c': t.color }} onClick={() => onGo(t.to)} data-tile={t.key}>
      <span className="ht-ic" aria-hidden="true"><Icon />{t.badge > 0 && <i className="ht-bd n">{t.badge > 99 ? '99+' : t.badge}</i>}</span>
      <span className="ht-b">
        <span className="ht-n"><span className="ht-lg">{t.name}</span><span className="ht-sm">{t.label}</span></span>
        <span className={`ht-x n${t.neg ? ' neg' : ''}`}><span className="ht-lg">{t.value}</span><span className="ht-sm">{t.short}</span></span>
        <span className={`ht-y n${t.tone ? ` ${t.tone}` : ''}`}>{t.sub}</span>
        {t.badge > 0 && <span className="ht-sr">, {t.badge} to do</span>}
      </span>
    </button>
  )
}

// the funds against the indexes needs every fund's daily NAVs: it starts a moment after Home shows, so Home is never
// slower for it (the Mutual Funds page shares the same copy)
function useLater(ms) {
  const [on, setOn] = useState(false)
  useEffect(() => { const id = setTimeout(() => setOn(true), ms); return () => clearTimeout(id) }, [ms])
  return on
}
function VsProbe({ onDone }) {
  const { data, loading, error } = useFundNav(null)
  const [hs] = useBenchHistories()
  const r = vsIndexOf(data, hs)
  const state = r || (error || (!loading && data) ? { state: 'none' } : { state: 'wait' })
  const sig = JSON.stringify(state)
  useEffect(() => { onDone(JSON.parse(sig)) }, [sig, onDone])
  return null
}

export default function HomeTiles({ data, xirr, actions, goals, todo, upcoming, plan, navigate }) {
  const { insurancePolicies, goalList, otherInvList, healthCheckAnswers, healthCheckAnswersReady, healthCheckCompleted, healthCheckSkipped } = useData()
  const { b, t } = useBudget()
  const hasMF = data.mfCurrentValue > 0
  const lastImport = useLastImport(hasMF)
  const later = useLater(1200)
  const [vs, setVs] = useState(null)
  // the Checkup's score once it has been taken (or answers were saved); before that the tile asks to take it
  // (skipped for now is not taken; while the saved answers are being read the tile waits, so it never shows a part score)
  const taken = (healthCheckCompleted === true && !healthCheckSkipped) || Object.values(healthCheckAnswers || {}).some(Boolean)
  const checkup = useMemo(() => (!taken ? null : !healthCheckAnswers && !healthCheckAnswersReady ? { wait: true }
    : checkupScore(checkupAnswers(checkupAuto({ insurancePolicies, goalList, otherInvList }), healthCheckAnswers))),
  [taken, insurancePolicies, goalList, otherInvList, healthCheckAnswers, healthCheckAnswersReady])
  const has = !!((b?.income || []).length || (b?.expenses || []).length)
  const groups = useMemo(() => buildTiles({
    data, xirr, budget: { t, has }, plan, actions,
    goals: { plans: goals || [], todo }, vs: hasMF ? (vs || { state: 'wait' }) : { state: 'none' }, checkup, upcoming, lastImport,
  }), [data, xirr, t, has, plan, actions, goals, todo, hasMF, vs, checkup, upcoming, lastImport])
  return (<>
    {later && hasMF && <VsProbe onDone={setVs} />}
    <div className="ht">
      {groups.map((g) => (
        <section key={g.key} className="ht-g" aria-label={g.title}>
          <h2 className="ht-gt">{g.title}</h2>
          <div className="ht-grid">{g.tiles.map((x) => <Tile key={x.key} t={x} onGo={(to) => navigate(to)} />)}</div>
        </section>
      ))}
    </div>
  </>)
}

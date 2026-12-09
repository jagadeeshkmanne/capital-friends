// The Family NAV in the header: a small chart of the last month, "NAV 17.64" and the day's change in a green or red chip.
// On every laptop page and on the phone's Home bar; it opens the Family NAV page. Shows the last result at once and works
// it out again in the background (hooks/useFamilyNav).
import { Link, useLocation } from 'react-router-dom'
import { useFamilyNav } from '../hooks/useFamilyNav'
import { useHasMarketMoney } from '../hooks/useBudget'

function Spark({ pts, up }) {
  if (!pts || pts.length < 2) return null
  const lo = Math.min(...pts), hi = Math.max(...pts), w = 42, h = 16, span = hi - lo || 1
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 1 - ((v - lo) / span) * (h - 2)).toFixed(1)}`).join(' ')
  return <svg className="cf-np-sp" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={d} fill="none" stroke={up ? '#5fe0bd' : '#f08a9b'} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>
}

export default function FamilyNavPill({ phone = false }) {
  const { pathname } = useLocation()
  const has = useHasMarketMoney()
  const { summary } = useFamilyNav({ background: true })
  if (!has || !summary || !(summary.nav > 0)) return null
  const d1 = summary.d1
  const up = d1 == null || d1 >= 0
  const month = summary.spark?.length > 1 ? summary.spark[summary.spark.length - 1] >= summary.spark[0] : up
  return (
    <Link to="/family-nav" className={`cf-navpill${phone ? ' ph' : ''}${pathname === '/family-nav' ? ' on' : ''}`}
      aria-label={`Family NAV ${summary.nav.toFixed(2)}${d1 == null ? '' : `, ${up ? 'up' : 'down'} ${Math.abs(d1 * 100).toFixed(2)}% on the day`}`} title="Family NAV: your funds, stocks and gold followed like one fund">
      {!phone && <Spark pts={summary.spark} up={month} />}
      <span className="cf-np-v"><small>{phone ? 'NAV' : 'Family NAV'}</small><b>{summary.nav.toFixed(2)}</b></span>
      {d1 != null && <span className={`cf-np-ch ${up ? 'up' : 'dn'}`}>{up ? '▲' : '▼'} {Math.abs(d1 * 100).toFixed(2)}%</span>}
    </Link>
  )
}

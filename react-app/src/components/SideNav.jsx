import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Newspaper,
  Home, PieChart, CandlestickChart, Layers, LayoutGrid, Target, Bell, ClipboardCheck, Users, HandCoins, Banknote, Wheat, ShieldCheck,
  CreditCard, FileChartColumn, Settings, MessageSquareText, TrendingUp, CalendarCheck, BookUser, LineChart, FlaskConical, Compass, Inbox, ChevronDown, Wrench, ShieldPlus, ArrowLeftRight,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { openFeedback } from './FeedbackForm'
import { KIND_PATHS } from '../utils/otherKinds'
import { SecondAddressLine } from './SecondAddress'
import './shell.css'
import { useCanTakeOut } from '../hooks/useBudget'
import { usePlanChecks } from '../hooks/usePlanChecks'

// Web side menu (1024px and wider; phones have the bottom bar and the Menu page). Always open:
// Home, then Family, Investments and Planning; at the foot, always in view: Settings, Feedback, and under them the second address of the app.
// The rows share the height there is (shell.css), so that every page is in sight without a scroll, on a small laptop too.
// A small amber dot marks a page with details the plans still need (Keep your details up to date: utils/planChecks.js).
// Each icon has its page's colour (the same as on the phone's Menu page), one green highlight for the page you are on. A page can ask for a thin icon strip or no menu
// (present mode): useSideNavOverride('rail' | 'hidden').

const LOGO_ICON = `${import.meta.env.BASE_URL}logo-mark.png`   // trimmed, the same mark as the home page

// [path, name, icon, colour (phone menu tiles), other paths that light it, 'soon']
const GROUPS = [
  { key: 'invest', title: 'Investments', icon: TrendingUp, items: [
    // All Funds and Import statement are part of Mutual Funds (tabs and buttons on that page), so it stays lit there
    // every kind has its own page, one tap away in the row of icons on top of them (InvestTabs)
    ['/investments/all', 'All investments', LayoutGrid, '#2dd4bf', ['/investments/other', ...KIND_PATHS]],
    ['/investments/mutual-funds', 'Mutual Funds', PieChart, '#8b5cf6', ['/investments/funds', '/import']],
    ['/investments/stocks', 'Stocks', CandlestickChart, '#818cf8'],
    ['/sif', 'SIF', Layers, '#94a3b8', null, 'soon']] },
  { key: 'plan', title: 'Planning', icon: CalendarCheck, items: [
    ['/goals', 'Goals', Target, '#f472b6', ['/retirement-buckets']], ['/need-money', 'Need money', Banknote, '#fcd34d'], ['/tax-harvesting', 'Tax harvesting', Wheat, '#facc15'], ['/reminders', 'Reminders', Bell, '#fbbf24'], ['/news', 'News', Newspaper, '#7cb4ff'],
    ['/health-check', 'Financial Checkup', ClipboardCheck, '#34d399']] },
  { key: 'family', title: 'Family', icon: BookUser, items: [
    // members, bank accounts and investment accounts are the three tabs of the first page; the others are pages of their own
    ['/accounts/family', 'Members & accounts', Users, '#a78bfa', ['/accounts/bank', '/accounts/investment']],
    ['/accounts/insurance', 'Insurance', ShieldCheck, '#22d3ee'], ['/accounts/loans', 'Loans', CreditCard, '#fb7185'], ['/accounts/budget', 'Income & expenses', HandCoins, '#fbbf24', ['/accounts/import-statement']],
    ['/accounts/safety', 'Safety plan', ShieldPlus, '#34d399']] },
]
export const REPORTS = ['/reports', 'Reports', FileChartColumn, '#5fe0bd']   // under Home: it covers the family, the investments and the loans
export { GROUPS as NAV_GROUPS }   // the phone's Menu page lists the same groups
export const ADMIN_PAGES = [['/admin/paper', 'Stock rule', LineChart, '#a3e635'], ['/admin/fund-rule', 'Fund rule', FlaskConical, '#38bdf8'], ['/admin/found-us', 'Found us', Compass, '#34d399'], ['/admin/feedback', 'Feedback page', Inbox, '#a78bfa'], ['/admin/users', 'Users', Users, '#f472b6']]
export const RESEARCH_PAGES = ADMIN_PAGES.slice(0, 2)   // research viewers: the two rule pages only
export const TRADE_PAGE = ['/momentum-trade', 'Momentum trade', ArrowLeftRight, '#fbbf24']   // the owner's own account: its own menu item, never shared

// ── page override: a page with its own side panel asks for the thin strip ('rail') or no menu ('hidden') ──
let override = null
const listeners = new Set()
export function useSideNavOverride(mode) {
  useEffect(() => {
    override = mode || null; listeners.forEach((f) => f(override))
    return () => { override = null; listeners.forEach((f) => f(null)) }
  }, [mode])
}

// The laptop menu: every page in sight, nothing folded: Family first, then Investments and Planning. SIF waits until it
// is ready, and the admin pages are one item in the line above the foot (a tab row on top of them switches between them).
// The phone keeps its Menu page with every tile (NAV_GROUPS above).
const WEB_GROUPS = ['family', 'invest', 'plan'].map((k) => GROUPS.find((g) => g.key === k)).map((g) => ({ ...g, items: g.items.filter((it) => !it[5]) }))
// the pages a dot can mark, and the part of the list each one holds
export const AREA_OF = { '/accounts/family': 'family', '/goals': 'goals', '/accounts/budget': 'budget', '/accounts/loans': 'loans', '/accounts/insurance': 'insurance', '/investments/all': 'other', '/accounts/safety': 'safety' }

export default function SideNav() {
  const { pathname } = useLocation()
  const { isAdmin, isResearch } = useAuth()
  const canTake = useCanTakeOut()          // Need money: only with money that can be taken out quickly (not EPF, PPF, property alone)
  const { counts } = usePlanChecks()      // pages with details the plans still need get a dot
  const [ov, setOv] = useState(override)
  useEffect(() => { listeners.add(setOv); return () => { listeners.delete(setOv) } }, [])
  // a very short window can still need a scroll: then a fade and a "More pages" button say so
  const navRef = useRef(null)
  const [more, setMore] = useState({ up: false, down: false })
  useEffect(() => {
    const el = navRef.current
    if (!el) return undefined
    const check = () => { const up = el.scrollTop > 4, down = el.scrollTop + el.clientHeight < el.scrollHeight - 4; setMore((m) => (m.up === up && m.down === down ? m : { up, down })) }
    check()
    el.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', check); ro.disconnect() }
  }, [ov, isAdmin, isResearch, canTake])
  if (ov === 'hidden') return null

  const hit = (to) => pathname === to || pathname.startsWith(to + '/')
  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const row = ([to, label, Icon, color, also, soon]) => (soon
    ? <span key={to} className="sm-it soon" title={`${label}: coming soon`}><Icon size={18} /><span className="sm-t">{label}</span><em className="sm-t">Soon</em></span>
    : (
      <NavLink key={to} to={to} title={counts[AREA_OF[to]] ? `${label}: ${counts[AREA_OF[to]]} to update` : label} className={() => `sm-it${hit(to) || (also || []).some(hit) ? ' on' : ''}`}>
        <Icon size={18} style={color ? { '--c': color } : undefined} /><span className="sm-t">{label}</span>{counts[AREA_OF[to]] > 0 && <i className="sm-dot" aria-label={`${counts[AREA_OF[to]]} to update`} />}
      </NavLink>
    ))

  return (
    <aside className={`sm${ov === 'rail' ? ' rail' : ''}`} aria-label="Main menu">
      <Link to="/dashboard" className="sm-brand" title="Capital Friends">
        <img src={LOGO_ICON} alt="" />
        <span className="sm-t sm-word"><b>Capital</b> <em>Friends</em></span>
      </Link>
      <nav ref={navRef} className="sm-nav" data-up={more.up || undefined} data-down={more.down || undefined}>
        {row(['/dashboard', 'Home', Home, '#5fe0bd'])}
        {row(REPORTS)}
        {WEB_GROUPS.map((g) => (
          <div key={g.key} className="sm-grp">
            <p className="sm-h">{g.title}</p>
            {g.items.filter(([to]) => canTake || to !== '/need-money').map(row)}
          </div>
        ))}
      </nav>
      {more.down && ov !== 'rail' && (
        <button type="button" className="sm-more" onClick={() => navRef.current?.scrollBy({ top: 220, behavior: 'smooth' })} aria-label="More pages below">More pages <ChevronDown size={14} /></button>
      )}
      <div className="sm-foot">
        {/* only the owner (and research viewers) see this line */}
        {isAdmin && row([TRADE_PAGE[0], 'Trade', TRADE_PAGE[2], TRADE_PAGE[3]])}
        {admin.length > 0 && row([admin[0][0], isAdmin ? 'Admin' : 'Research', Wrench, '#38bdf8', ['/admin']])}
        {row(['/settings', 'Settings', Settings, '#a5b4cb'])}
        <button type="button" id="cf-feedback-btn" className="sm-it" onClick={() => openFeedback('rate')} title="Feedback: report a problem, share an idea or rate the app">
          <MessageSquareText size={18} style={{ '--c': '#a78bfa' }} /><span className="sm-t">Feedback</span>
        </button>
        {ov !== 'rail' && <SecondAddressLine />}
      </div>
    </aside>
  )
}

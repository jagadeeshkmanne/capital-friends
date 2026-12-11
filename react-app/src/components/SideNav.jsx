import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import {
  Home, PieChart, CandlestickChart, Layers, Gem, Target, Bell, ClipboardCheck, Users, HandCoins, Banknote, Landmark, Briefcase, ShieldCheck,
  CreditCard, Settings, MessageSquareText, TrendingUp, CalendarCheck, BookUser, LineChart, FlaskConical, Compass, Inbox, Activity, ChevronDown, Wrench,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { openFeedback } from './FeedbackForm'
import './shell.css'
import { useCanTakeOut, useHasMarketMoney } from '../hooks/useBudget'

// Web side menu (1024px and wider; phones have the bottom bar and the Menu page). Always open:
// Home, then Investments, Planning and Family & accounts, with Settings and Help & Feedback at the foot.
// Plain icons, one green highlight for the page you are on. A page can ask for a thin icon strip or no menu
// (present mode): useSideNavOverride('rail' | 'hidden').

const LOGO_ICON = `${import.meta.env.BASE_URL}logo-new.png`

// [path, name, icon, colour (phone menu tiles), other paths that light it, 'soon']
const GROUPS = [
  { key: 'invest', title: 'Investments', icon: TrendingUp, items: [
    // All Funds and Import statement are part of Mutual Funds (tabs and buttons on that page), so it stays lit there
    ['/family-nav', 'Family NAV', Activity, '#34d399'],
    ['/investments/mutual-funds', 'Mutual Funds', PieChart, '#8b5cf6', ['/investments/funds', '/import']],
    ['/investments/stocks', 'Stocks', CandlestickChart, '#818cf8'],
    ['/sif', 'SIF', Layers, '#94a3b8', null, 'soon'],
    ['/investments/other', 'Other Investments', Gem, '#2dd4bf']] },
  { key: 'plan', title: 'Planning', icon: CalendarCheck, items: [
    ['/goals', 'Goals', Target, '#f472b6', ['/retirement-buckets']], ['/need-money', 'Need money', Banknote, '#fcd34d'], ['/reminders', 'Reminders', Bell, '#fbbf24'],
    ['/health-check', 'Financial Checkup', ClipboardCheck, '#34d399']] },
  { key: 'family', title: 'Family & accounts', icon: BookUser, items: [
    // the six tabs of one page (/accounts/…): each item opens its tab
    ['/accounts/family', 'Family', Users, '#a78bfa'], ['/accounts/bank', 'Bank Accounts', Landmark, '#38bdf8'], ['/accounts/investment', 'Investment Accounts', Briefcase, '#60a5fa'],
    ['/accounts/insurance', 'Insurance', ShieldCheck, '#22d3ee'], ['/accounts/loans', 'Loans', CreditCard, '#fb7185'], ['/accounts/budget', 'Income & expenses', HandCoins, '#fbbf24']] },
]
export { GROUPS as NAV_GROUPS }   // the phone's Menu page lists the same groups
export const ADMIN_PAGES = [['/admin/paper', 'Stock rule', LineChart, '#a3e635'], ['/admin/fund-rule', 'Fund rule', FlaskConical, '#38bdf8'], ['/admin/found-us', 'Found us', Compass, '#34d399'], ['/admin/feedback', 'Feedback page', Inbox, '#a78bfa'], ['/admin/users', 'Users', Users, '#f472b6']]
export const RESEARCH_PAGES = ADMIN_PAGES.slice(0, 2)   // research viewers: the two rule pages only

// ── page override: a page with its own side panel asks for the thin strip ('rail') or no menu ('hidden') ──
let override = null
const listeners = new Set()
export function useSideNavOverride(mode) {
  useEffect(() => {
    override = mode || null; listeners.forEach((f) => f(override))
    return () => { override = null; listeners.forEach((f) => f(null)) }
  }, [mode])
}

// The laptop menu: every page in sight, nothing folded. Family & accounts is one item (its six tabs are on that page),
// SIF waits until it is ready, and the admin pages are one item at the foot (a tab row on top of them switches between them).
// The phone keeps its Menu page with every tile (NAV_GROUPS above).
const FAMILY_ITEM = ['/accounts/family', 'Family & accounts', BookUser, '#a78bfa', ['/accounts']]
const WEB_GROUPS = GROUPS.filter((g) => g.key !== 'family').map((g) => ({ ...g, items: g.items.filter((it) => !it[5]) }))

export default function SideNav() {
  const { pathname } = useLocation()
  const { isAdmin, isResearch } = useAuth()
  const canTake = useCanTakeOut()          // Need money: only with money that can be taken out quickly (not EPF, PPF, property alone)
  const hasMarket = useHasMarketMoney()    // Family NAV: funds, stocks or gold to follow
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
  }, [ov, isAdmin, isResearch, canTake, hasMarket])
  if (ov === 'hidden') return null

  const hit = (to) => pathname === to || pathname.startsWith(to + '/')
  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const row = ([to, label, Icon, , also, soon]) => (soon
    ? <span key={to} className="sm-it soon" title={`${label}: coming soon`}><Icon size={18} /><span className="sm-t">{label}</span><em className="sm-t">Soon</em></span>
    : (
      <NavLink key={to} to={to} title={label} className={() => `sm-it${hit(to) || (also || []).some(hit) ? ' on' : ''}`}>
        <Icon size={18} /><span className="sm-t">{label}</span>
      </NavLink>
    ))

  return (
    <aside className={`sm${ov === 'rail' ? ' rail' : ''}`} aria-label="Main menu">
      <Link to="/dashboard" className="sm-brand" title="Capital Friends">
        <img src={LOGO_ICON} alt="" />
        <span className="sm-t sm-word"><b>Capital</b> <em>Friends</em></span>
      </Link>
      <nav ref={navRef} className="sm-nav" data-up={more.up || undefined} data-down={more.down || undefined}>
        {row(['/dashboard', 'Home', Home])}
        {row(FAMILY_ITEM)}
        {WEB_GROUPS.map((g) => (
          <div key={g.key} className="sm-grp">
            <p className="sm-h">{g.title}</p>
            {g.items.filter(([to]) => (canTake || to !== '/need-money') && (hasMarket || to !== '/family-nav')).map(row)}
          </div>
        ))}
      </nav>
      {more.down && ov !== 'rail' && (
        <button type="button" className="sm-more" onClick={() => navRef.current?.scrollBy({ top: 220, behavior: 'smooth' })} aria-label="More pages below">More pages <ChevronDown size={14} /></button>
      )}
      <div className="sm-foot">
        {admin.length > 0 && <div className="sm-adm">{row([admin[0][0], isAdmin ? 'Admin · only you' : 'Research', Wrench, '', ['/admin']])}</div>}
        {row(['/settings', 'Settings', Settings])}
        <button type="button" id="cf-feedback-btn" className="sm-it" onClick={() => openFeedback('rate')} title="Help & Feedback: report a problem, share an idea or rate the app">
          <MessageSquareText size={18} /><span className="sm-t">Help &amp; Feedback</span>
        </button>
      </div>
    </aside>
  )
}

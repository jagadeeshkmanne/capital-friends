import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import {
  Home, PieChart, CandlestickChart, Layers, Gem, Target, Bell, ClipboardCheck, Users, HandCoins, Banknote, Landmark, Briefcase, ShieldCheck,
  CreditCard, Settings, MessageSquareText, TrendingUp, CalendarCheck, BookUser, LineChart, FlaskConical, Compass, Inbox, Activity, ChevronDown,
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
export const ADMIN_PAGES = [['/admin/paper', 'Stock rule', LineChart, '#a3e635'], ['/admin/fund-rule', 'Fund rule', FlaskConical, '#38bdf8'], ['/admin/found-us', 'Found us', Compass, '#34d399'], ['/admin/feedback', 'Feedback page', Inbox, '#a78bfa']]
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

export default function SideNav() {
  const { pathname } = useLocation()
  const { isAdmin, isResearch } = useAuth()
  const canTake = useCanTakeOut()          // Need money: only with money that can be taken out quickly (not EPF, PPF, property alone)
  const hasMarket = useHasMarketMoney()    // Family NAV: funds, stocks or gold to follow
  const [ov, setOv] = useState(override)
  useEffect(() => { listeners.add(setOv); return () => { listeners.delete(setOv) } }, [])
  // Every group the screen has room for is open, from the top; the ones that do not fit show just their title, so every
  // part of the app is in sight without scrolling. The group holding this page is always open. A tap on a title opens or
  // closes it (that choice is kept until the page is reloaded).
  const groupOf = (path) => [...GROUPS, { key: 'admin', items: isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : [] }]
    .find((g) => g.items.some(([to, , , , also]) => path === to || path.startsWith(to + '/') || (also || []).some((a) => path === a || path.startsWith(a + '/'))))?.key || null
  const here = groupOf(pathname)
  const [manual, setManual] = useState({})                                   // a title tapped: open or closed by hand
  const [fit, setFit] = useState(() => new Set(GROUPS.map((g) => g.key)))   // the groups there is room for
  // a laptop's scroll bar hides itself, so the menu says when more pages are below (or above): a fade, and a "More" button
  const navRef = useRef(null)
  const [more, setMore] = useState({ up: false, down: false })
  useEffect(() => {
    const el = navRef.current
    if (!el) return undefined
    const check = () => { const up = el.scrollTop > 4, down = el.scrollTop + el.clientHeight < el.scrollHeight - 4; setMore((m) => (m.up === up && m.down === down ? m : { up, down })) }
    check()
    el.addEventListener('scroll', check, { passive: true })
    el.addEventListener('transitionend', check)   // a group finished opening or closing
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', check); el.removeEventListener('transitionend', check); ro.disconnect() }
  }, [ov, isAdmin, isResearch, canTake, hasMarket])
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav || ov === 'rail') return undefined
    const calc = () => {
      const groups = [...nav.querySelectorAll('.sm-grp')]
      const body = (el) => el.querySelector('.sm-items > div')?.scrollHeight || 0
      const fixed = [...nav.children].filter((c) => !c.classList.contains('sm-grp')).reduce((t, c) => t + c.offsetHeight + 2, 0)
      let room = nav.clientHeight - 18 - fixed - groups.reduce((t, g) => t + (g.querySelector('.sm-g')?.offsetHeight || 30) + 7, 0)
      const open = new Set()
      const mine = groups.find((g) => g.dataset.key === here)
      if (mine) { room -= body(mine); open.add(here) }
      for (const g of groups) {
        const k = g.dataset.key
        if (k === here) continue
        const h = body(g)
        if (h > room) break   // this one and the ones under it show just their titles
        open.add(k); room -= h
      }
      setFit((prev) => (prev.size === open.size && [...open].every((k) => prev.has(k)) ? prev : open))
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [ov, here, isAdmin, isResearch, canTake, hasMarket])
  const isOpen = (k) => ov === 'rail' || (k in manual ? manual[k] : k === here || fit.has(k))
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
        {[...GROUPS, ...(admin.length ? [{ key: 'admin', title: isAdmin ? 'Admin · only you' : 'Research', items: admin }] : [])].map((g) => {
          const open = isOpen(g.key)
          const items = g.items.filter(([to]) => (canTake || to !== '/need-money') && (hasMarket || to !== '/family-nav'))
          return (
            <div key={g.key} data-key={g.key} className={`sm-grp${g.key === 'admin' ? ' adm' : ''}${open ? ' open' : ''}`}>
              <button type="button" className="sm-g" aria-expanded={open} onClick={() => setManual((m) => ({ ...m, [g.key]: !open }))}
                title={open ? undefined : g.items.map(([, label]) => label).join(' · ')}>
                <span>{g.title}</span><ChevronDown size={13} />
              </button>
              <div className="sm-items" inert={!open || undefined}><div>{items.map(row)}</div></div>
            </div>
          )
        })}
      </nav>
      {more.down && ov !== 'rail' && (
        <button type="button" className="sm-more" onClick={() => navRef.current?.scrollBy({ top: 220, behavior: 'smooth' })} aria-label="More pages below">More pages <ChevronDown size={14} /></button>
      )}
      <div className="sm-foot">
        {row(['/settings', 'Settings', Settings])}
        <button type="button" id="cf-feedback-btn" className="sm-it" onClick={() => openFeedback('rate')} title="Help & Feedback: report a problem, share an idea or rate the app">
          <MessageSquareText size={18} /><span className="sm-t">Help &amp; Feedback</span>
        </button>
      </div>
    </aside>
  )
}

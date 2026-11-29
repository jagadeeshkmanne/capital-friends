import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Users, Landmark, Briefcase, PieChart, CandlestickChart, Gem, ShieldCheck, CreditCard, Target, Bell,
  HeartPulse, BookUser, TrendingUp, CalendarCheck, KeyRound, LineChart, FlaskConical, Compass, Inbox, Settings, MessageSquareText, Pin,
  Eye, EyeOff, Sun, Moon, LogOut, ChevronsUpDown, ChevronDown, Check,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFamily } from '../context/FamilyContext'
import { useMask } from '../context/MaskContext'
import { useTheme } from '../context/ThemeContext'
import useAlerts from '../hooks/useAlerts'
import { openFeedback } from './FeedbackForm'

// Web side menu (screens 1024px and wider; phones use the bottom tab bar). Everything that used to sit in the profile
// menu has a direct place here: "Viewing as" on top, the pages in groups, Feedback + Settings, the "Always show menu"
// switch, and the account card (hide amounts, light / dark, sign out).
// Always show menu (on by default): the menu stays open beside the page. Off: a thin icon strip; hovering it opens the
// menu over the page without moving it. A page with its own side panel can ask for the thin strip, or no menu (present
// mode): useSideNavOverride('rail' | 'hidden').
// Nothing needs scrolling: when the screen is too short for every group, groups fold (accordion). The group of the page
// you are on stays open, and the others fold in COLLAPSE_ORDER only as far as needed. A tap on a group name opens or folds it.

const LOGO_ICON = `${import.meta.env.BASE_URL}logo-new.png`
const PIN_KEY = 'cf_sidenav_pinned'

const GROUPS = [
  { key: 'family', title: 'Family & accounts', icon: BookUser, items: [
    ['/family', 'Family Members', Users, '#a78bfa'], ['/accounts/bank', 'Bank Accounts', Landmark, '#38bdf8'], ['/accounts/investment', 'Investment Accounts', Briefcase, '#60a5fa'],
    ['/insurance', 'Insurance', ShieldCheck, '#22d3ee'], ['/liabilities', 'Liabilities', CreditCard, '#fb7185']] },
  { key: 'invest', title: 'Investments', icon: TrendingUp, items: [
    // All Funds and Import statement are part of Mutual Funds (tabs and buttons on that page), so it stays lit there
    ['/investments/mutual-funds', 'Mutual Funds', PieChart, '#8b5cf6', ['/investments/funds', '/import']], ['/investments/stocks', 'Stocks', CandlestickChart, '#818cf8'],
    ['/investments/other', 'Other Investments', Gem, '#2dd4bf']] },
  { key: 'plan', title: 'Planning', icon: CalendarCheck, items: [
    ['/goals', 'Goals', Target, '#f472b6'], ['/reminders', 'Reminders', Bell, '#fbbf24'], ['/health-check', 'Health Check', HeartPulse, '#34d399']] },
]
export { GROUPS as NAV_GROUPS }   // the phone tab bar is built from these, so both stay the same
export const ADMIN_PAGES = [['/admin/paper', 'Stock rule', LineChart, '#a3e635'], ['/admin/fund-rule', 'Fund rule', FlaskConical, '#38bdf8'], ['/admin/found-us', 'Found us', Compass, '#34d399'], ['/admin/feedback', 'Feedback page', Inbox, '#a78bfa']]
export const RESEARCH_PAGES = ADMIN_PAGES.slice(0, 2)   // research viewers: the two rule pages only
const COLLAPSE_ORDER = ['admin', 'family', 'plan', 'invest']   // short screen: fold these first
const ROW = 30, HEAD = 28, PAD = 12   // heights in px; must match .csn-it, .csn-g and .csn-nav padding below

// ── page override: a page with its own side panel asks for the thin strip ('rail') or no menu ('hidden') ──
let override = null
const listeners = new Set()
export function useSideNavOverride(mode) {
  useEffect(() => {
    override = mode || null; listeners.forEach((f) => f(override))
    return () => { override = null; listeners.forEach((f) => f(null)) }
  }, [mode])
}

const readPin = () => {
  try { const v = localStorage.getItem(PIN_KEY); if (v === '0') return false } catch { /* ignore */ }
  return true   // shown by default; the switch turns it into the thin strip
}

// each page's icon on a soft tile of its own colour (the same colours as the phone's More menu)
const Tile = ({ I, c }) => <span className="csn-ic" style={{ background: `${c}24`, color: c }}><I size={15} strokeWidth={2.1} /></span>

export default function SideNav() {
  const { pathname } = useLocation()
  const { user, signOut, isAdmin, isResearch } = useAuth()
  const { selectedMember, setSelectedMember, familyMembers = [] } = useFamily()
  const { masked, toggleMask, mv } = useMask()
  const { theme, toggle } = useTheme()
  const { criticalAlerts = [], upcomingReminders = [] } = useAlerts() || {}
  const [pinned, setPinned] = useState(readPin)
  const [ov, setOv] = useState(override)
  const [who, setWho] = useState(false)
  const [want, setWant] = useState(null)              // group opened last by a tap
  const [shut, setShut] = useState(() => new Set())   // groups folded by a tap
  const [avail, setAvail] = useState(100000)          // height the page list may use
  const whoRef = useRef(null)
  const roRef = useRef(null)

  // measure the room for the page list (it does not depend on what is open, so no loop)
  const navRef = useCallback((el) => {
    roRef.current?.disconnect(); roRef.current = null
    if (!el) return
    const measure = () => setAvail(el.clientHeight)
    measure()
    if (typeof ResizeObserver !== 'undefined') { roRef.current = new ResizeObserver(measure); roRef.current.observe(el) }
  }, [])
  useEffect(() => () => roRef.current?.disconnect(), [])

  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const groups = admin.length ? [...GROUPS, { key: 'admin', title: isAdmin ? 'Admin · only you' : 'Research', icon: KeyRound, items: admin }] : GROUPS
  const hit = (to) => pathname === to || pathname.startsWith(to + '/')
  const lit = (to, also) => hit(to) || (also || []).some(hit)
  const activeKey = groups.find((g) => g.items.some(([to, , , , also]) => lit(to, also)))?.key || (pathname === '/accounts' ? 'family' : null)

  useEffect(() => { listeners.add(setOv); return () => { listeners.delete(setOv) } }, [])
  useEffect(() => { try { localStorage.setItem(PIN_KEY, pinned ? '1' : '0') } catch { /* ignore */ } }, [pinned])
  useEffect(() => {
    setWho(false); setWant(null)
    if (activeKey) setShut((s) => { if (!s.has(activeKey)) return s; const n = new Set(s); n.delete(activeKey); return n })
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!who) return
    const off = (e) => { if (!whoRef.current?.contains(e.target)) setWho(false) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [who])

  if (ov === 'hidden') return null
  const open = pinned && ov !== 'rail'          // open beside the page

  // which groups are open: all that fit; the page's group and the one just tapped stay open
  const need = (s) => ROW + PAD + groups.reduce((h, g) => h + HEAD + (s.has(g.key) ? g.items.length * ROW : 0), 0)
  const opened = new Set(groups.filter((g) => !shut.has(g.key) || g.key === want).map((g) => g.key))
  const keep = new Set([want, activeKey].filter(Boolean))
  for (const k of COLLAPSE_ORDER) { if (need(opened) <= avail + 1) break; if (!keep.has(k)) opened.delete(k) }
  if (need(opened) > avail + 1 && want && activeKey && want !== activeKey) opened.delete(activeKey)
  for (const k of [...COLLAPSE_ORDER].reverse()) {   // then open again any folded group that still fits
    if (opened.has(k) || shut.has(k) || !groups.some((g) => g.key === k)) continue
    opened.add(k); if (need(opened) > avail + 1) opened.delete(k)
  }
  const tapGroup = (k) => {
    if (opened.has(k)) { setShut((s) => new Set(s).add(k)); if (want === k) setWant(null) }
    else { setShut((s) => { const n = new Set(s); n.delete(k); return n }); setWant(k) }
  }

  const reminders = criticalAlerts.length + upcomingReminders.length
  const member = familyMembers.find((m) => m.memberId === selectedMember)
  const name = user?.name ? mv(user.name, 'name') : 'You'

  return (
    <aside className={`csn${open ? ' open' : ''}`} aria-label="Main menu">
      <style>{CSS}</style>
      <div className="csn-p">
        <Link to="/dashboard" className="csn-brand" title="Capital Friends">
          <img src={LOGO_ICON} alt="" />
          <span className="csn-t csn-word"><b>Capital</b> <em>Friends</em></span>
        </Link>

        <div className="csn-who" ref={whoRef}>
          <button type="button" className="csn-whob" onClick={() => setWho(!who)} aria-expanded={who} title="Viewing as">
            <span className="csn-wi">{member ? <i className="csn-av sm">{(mv(member.memberName, 'name') || '?').charAt(0).toUpperCase()}</i> : <Users size={17} />}</span>
            <span className="csn-t csn-wt"><b>{member ? mv(member.memberName, 'name') : 'Everyone'}</b><small>{member ? (member.relationship || 'Family member') : 'Viewing all family members'}</small></span>
            <ChevronsUpDown size={15} className="csn-t csn-chev" />
          </button>
          {who && (
            <div className="csn-pop" role="menu">
              <p>Viewing as</p>
              <button type="button" className={selectedMember === 'all' ? 'on' : ''} onClick={() => { setSelectedMember('all'); setWho(false) }}>
                <i className="csn-av all"><Users size={15} /></i><span><b>Everyone</b><small>All family members</small></span>{selectedMember === 'all' && <Check size={16} />}
              </button>
              {familyMembers.map((m) => (
                <button key={m.memberId} type="button" className={selectedMember === m.memberId ? 'on' : ''} onClick={() => { setSelectedMember(m.memberId); setWho(false) }}>
                  <i className="csn-av">{(mv(m.memberName, 'name') || '?').charAt(0).toUpperCase()}</i>
                  <span><b>{mv(m.memberName, 'name')}</b><small>{m.relationship || 'Family member'}</small></span>{selectedMember === m.memberId && <Check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <nav className="csn-nav" ref={navRef}>
          <NavLink to="/dashboard" title="Dashboard" className={({ isActive }) => `csn-it${isActive ? ' on' : ''}`}>
            <Tile I={LayoutDashboard} c="#8b5cf6" /><span className="csn-t">Dashboard</span>
          </NavLink>
          {groups.map((g) => {
            const isOpen = opened.has(g.key)
            const GI = g.icon
            const count = g.items.some(([to]) => to === '/reminders') ? reminders : 0
            return (
              <div key={g.key} className={`csn-grp${isOpen ? ' open' : ''}${g.key === activeKey ? ' act' : ''}${g.key === 'admin' ? ' adm' : ''}`}>
                <button type="button" className="csn-g" onClick={() => tapGroup(g.key)} aria-expanded={isOpen} title={isOpen ? g.title : `${g.title}: show pages`}>
                  <GI size={18} className="csn-gi" />
                  <span className="csn-t">{g.title}</span>
                  {!isOpen && count > 0 && <em className="csn-bdg">{count}</em>}
                  <ChevronDown size={14} className="csn-t csn-chev" />
                </button>
                {isOpen && g.items.map(([to, label, Icon, c, also]) => (
                  <NavLink key={to} to={to} title={label} className={({ isActive }) => `csn-it${isActive || (also || []).some(hit) ? ' on' : ''}`}>
                    <Tile I={Icon} c={c} /><span className="csn-t">{label}</span>
                    {to === '/reminders' && reminders > 0 && <em className="csn-bdg">{reminders}</em>}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="csn-foot">
          <div className="csn-duo">
            <button type="button" id="cf-feedback-btn" className="csn-fb" onClick={() => openFeedback('rate')} title="Feedback: rate the app, report a problem or share an idea">
              <MessageSquareText size={16} /><span className="csn-t">Feedback</span>
            </button>
            <NavLink to="/settings" title="Settings" className={({ isActive }) => `csn-set${isActive ? ' on' : ''}`}>
              <Settings size={16} /><span className="csn-t">Settings</span>
            </NavLink>
          </div>
          {ov !== 'rail' && (
            <button type="button" className="csn-pin" role="switch" aria-checked={pinned} onClick={() => setPinned(!pinned)} title="Always show menu">
              <Pin size={16} /><span className="csn-t">Always show menu</span><i className="csn-t csn-sw"><b /></i>
            </button>
          )}
          <div className="csn-acct">
            <i className="csn-av">{(name || 'Y').charAt(0).toUpperCase()}</i>
            <span className="csn-t csn-meta"><b>{name}</b><small>{user?.email ? mv(user.email, 'email') : ''}</small></span>
            <span className="csn-t csn-acts">
              <button type="button" onClick={toggleMask} className={masked ? 'on' : ''} title={masked ? 'Show amounts' : 'Hide amounts'}>{masked ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              <button type="button" onClick={toggle} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
              <button type="button" onClick={signOut} className="out" title="Sign out"><LogOut size={16} /></button>
            </span>
          </div>
        </div>
      </div>
    </aside>
  )
}

// --x is 1 when the menu shows in full (open, or the strip while hovered / tabbed into), 0 for the thin strip.
// :has() rules are kept apart so a browser without :has() still gets the open menu and hover.
const CSS = `
.csn { --rail:68px; --wide:248px; --x:0; position:relative; z-index:20; flex:none; width:var(--rail); transition:width .2s ease }
.csn.open { --x:1; width:var(--wide) }
.csn:not(.open):hover { --x:1; z-index:40 }
.csn:not(.open):has(:focus-visible) { --x:1; z-index:40 }
.csn:not(.open):has(.csn-pop) { --x:1; z-index:40 }
.csn *, .csn *::before, .csn *::after { box-sizing:border-box }
.csn-p { position:absolute; inset:0 auto 0 0; width:calc(var(--rail) + var(--x) * (var(--wide) - var(--rail))); display:flex; flex-direction:column; background:var(--bg-sidebar); border-right:1px solid var(--border); overflow:hidden; transition:width .18s ease calc(var(--x) * .1s), box-shadow .18s ease }
.csn:not(.open):hover .csn-p { box-shadow:12px 0 40px rgba(0,0,0,.28) }
.csn:not(.open):has(:focus-visible) .csn-p { box-shadow:12px 0 40px rgba(0,0,0,.28) }
.csn .csn-t { opacity:var(--x); transition:opacity .12s ease calc(var(--x) * .12s); white-space:nowrap }
/* the brand row is exactly as tall as the page's top bar, so their bottom lines meet */
.csn-brand { display:flex; align-items:center; gap:10px; height:57px; padding:0 18px; flex:none; border-bottom:1px solid var(--border); text-decoration:none }
.csn-brand img { width:32px; height:32px; object-fit:contain; flex:none }
.csn-word { font-family:'Poppins', sans-serif; font-size:16px; letter-spacing:-.01em }
.csn-word b { font-weight:700; color:var(--text-primary) } .csn-word em { font-style:normal; font-weight:800; color:#10b981 }
/* cards in the menu look like the cards on the page */
.csn-who { position:relative; margin:8px 10px 4px; flex:none }
.csn-whob { display:flex; align-items:center; gap:10px; width:100%; height:44px; padding:0 8px; border:1px solid var(--border); border-radius:12px; background:var(--bg-card); color:var(--text-primary); cursor:pointer; text-align:left; font:inherit }
.csn-whob:hover { border-color:rgba(139,92,246,.35) }
.csn-wi { width:30px; height:30px; flex:none; display:grid; place-items:center; border-radius:9px; background:rgba(139,92,246,.14); color:var(--fb-ink, #a78bfa) }
.csn-wt { min-width:0; flex:1; line-height:1.25 } .csn-wt b { display:block; font-size:13.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis } .csn-wt small { display:block; font-size:11.5px; color:var(--text-dim) }
.csn-chev { flex:none; color:var(--text-dim) }
.csn-pop { position:absolute; left:0; top:calc(100% + 4px); width:228px; max-height:60vh; overflow:auto; padding:6px; border:1px solid var(--border); border-radius:12px; background:var(--bg-dropdown); box-shadow:0 16px 40px rgba(0,0,0,.3); z-index:5 }
.csn-pop p { margin:4px 8px 6px; font-size:11px; font-weight:600; color:var(--text-dim) }
.csn-pop button { display:flex; align-items:center; gap:10px; width:100%; padding:6px 8px; border:0; border-radius:9px; background:transparent; color:var(--text-primary); cursor:pointer; text-align:left; font:inherit }
.csn-pop button:hover { background:var(--bg-hover) } .csn-pop button.on { background:rgba(139,92,246,.14) } .csn-pop button > span { flex:1; min-width:0 }
.csn-pop b { display:block; font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap } .csn-pop small { font-size:11.5px; color:var(--text-dim) } .csn-pop svg { flex:none; color:#8b5cf6 }
.csn-av { width:30px; height:30px; flex:none; border-radius:50%; display:grid; place-items:center; background:linear-gradient(135deg,#8b5cf6,#6366f1); color:#fff; font-weight:700; font-style:normal; font-size:13px }
.csn-av.sm { width:26px; height:26px; font-size:12px } .csn-av.all { background:rgba(139,92,246,.14); color:var(--fb-ink, #a78bfa) }
.csn-nav { flex:1; min-height:0; display:flex; flex-direction:column; overflow-y:auto; overflow-x:hidden; padding:4px 10px 8px; scrollbar-width:thin }
.csn-grp { display:flex; flex-direction:column; flex:none }
/* rows: icons sit on one line down the middle of the thin strip */
.csn-it { position:relative; flex:none; display:flex; align-items:center; gap:11px; width:100%; height:28px; margin-top:2px; padding:0 10px 0 12px; border:0; border-radius:8px; background:transparent; color:var(--text-muted); font:inherit; font-size:14px; font-weight:500; text-decoration:none; cursor:pointer; text-align:left }
.csn-it svg { flex:none; opacity:.9 } .csn-it:hover { background:var(--bg-hover); color:var(--text-primary) }
.csn-it.on { background:rgba(139,92,246,.14); color:var(--text-primary); font-weight:600 }
.csn-it.on svg { opacity:1 }
.csn-ic { width:24px; height:24px; flex:none; display:grid; place-items:center; border-radius:7px }
.csn-it.on .csn-ic { box-shadow:0 0 0 1px currentColor inset }
.csn-g { position:relative; flex:none; display:flex; align-items:center; gap:6px; width:100%; height:20px; margin-top:8px; padding:0 10px 0 15px; border:0; border-radius:6px; background:transparent; color:var(--text-dim); font:inherit; cursor:pointer; text-align:left }
.csn-g .csn-t { font-size:12px; font-weight:600; letter-spacing:.01em }
.csn-g:hover { color:var(--text-primary) }
.csn-g .csn-chev { margin-left:auto; opacity:calc(var(--x) * .7); transition:transform .15s, opacity .12s }
.csn-grp:not(.open) .csn-chev { transform:rotate(-90deg) }
.csn-grp.adm .csn-g { color:#0ea5e9 }
.csn-gi { position:absolute; left:15px; top:1px; opacity:calc(1 - var(--x)); transition:opacity .12s; color:var(--text-muted) }
.csn-grp.open .csn-gi { display:none }
.csn-grp.act:not(.open) .csn-gi { color:var(--fb-ink, #a78bfa) }
.csn-grp.open .csn-g::after { content:''; position:absolute; left:16px; right:16px; top:50%; height:1px; background:var(--border); opacity:calc(1 - var(--x)); transition:opacity .12s }
.csn-bdg { position:absolute; top:3px; left:calc(28px + var(--x) * 166px); min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:#f43f5e; color:#fff; font:700 10px/16px Inter, system-ui, sans-serif; font-style:normal; text-align:center; transition:left .18s }
.csn-g .csn-bdg { top:2px; left:calc(28px + var(--x) * 150px) }
.csn-foot { flex:none; display:flex; flex-direction:column; gap:6px; padding:8px 10px 10px; border-top:1px solid var(--border) }
/* Feedback and Settings: pills like the ones in the top bar */
.csn-duo { display:flex; gap:6px; height:32px }
.csn-duo > * { flex:1 0 48px; min-width:48px; display:flex; align-items:center; gap:9px; height:32px; padding:0 12px 0 15px; border:1px solid var(--border); border-radius:999px; background:transparent; color:var(--text-muted); font:inherit; font-size:13px; font-weight:600; text-decoration:none; cursor:pointer; overflow:hidden }
.csn-duo svg { flex:none }
.csn-fb { border-color:rgba(139,92,246,.4) !important; background:rgba(139,92,246,.1) !important; color:var(--fb-ink, #c4b5fd) !important }
.csn-fb:hover { background:rgba(139,92,246,.18) !important } .csn-set:hover, .csn-set.on { background:var(--bg-hover); color:var(--text-primary) }
.csn-pin { display:flex; align-items:center; gap:11px; width:100%; height:26px; padding:0 12px 0 16px; border:0; border-radius:8px; background:transparent; color:var(--text-dim); font:inherit; font-size:12.5px; cursor:pointer }
.csn-pin:hover { color:var(--text-primary) } .csn-pin svg { flex:none }
.csn-sw { margin-left:auto; flex:none; width:30px; height:17px; border-radius:999px; background:rgba(100,116,139,.45); position:relative; font-style:normal }
.csn-sw b { position:absolute; top:2px; left:2px; width:13px; height:13px; border-radius:50%; background:#fff; transition:left .15s }
.csn-pin[aria-checked="true"] .csn-sw { background:#8b5cf6 } .csn-pin[aria-checked="true"] .csn-sw b { left:15px }
.csn-acct { display:flex; align-items:center; gap:9px; height:46px; padding:0 6px 0 8px; border:1px solid var(--border); border-radius:12px; background:var(--bg-card) }
.csn-meta { min-width:0; flex:1; line-height:1.25 } .csn-meta b { display:block; font-size:13px; font-weight:600; color:var(--text-primary); overflow:hidden; text-overflow:ellipsis }
.csn-meta small { display:block; font-size:11px; color:var(--text-dim); overflow:hidden; text-overflow:ellipsis }
.csn-acts { display:flex; gap:1px; flex:none }
.csn-acts button { width:27px; height:27px; display:grid; place-items:center; border:0; border-radius:8px; background:transparent; color:var(--text-muted); cursor:pointer }
.csn-acts button:hover { background:var(--bg-hover); color:var(--text-primary) } .csn-acts button.on { color:#f59e0b } .csn-acts button.out:hover { color:#f43f5e }
@media (prefers-reduced-motion:reduce) { .csn, .csn-p, .csn .csn-t, .csn-bdg { transition:none } }
`

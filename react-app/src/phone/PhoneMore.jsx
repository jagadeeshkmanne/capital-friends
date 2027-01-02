// More (the last tab on the bottom bar): every page that is not on the bar, as a grid of icon tiles, four to a row,
// so the whole app is visible at a glance. The pages come from the laptop's side menu (NAV_GROUPS), so both always
// list the same pages. App (settings, feedback) and Capital Friends (channel, support, about) are tiles too.
// Your own things (Viewing as, Hide amounts, Sign out) are on your avatar, not here.
import { useNavigate } from 'react-router-dom'
import './ionic-setup'
import { FileUp, Layers, Settings, Info, Instagram, Youtube, Linkedin, Lock, FileText, CircleAlert, Lightbulb, Smile } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { GetHelpRow } from '../components/GetHelp'
import { SecondAddressLine } from '../components/SecondAddress'
import { INSTAGRAM_URL } from '../components/getHelpLinks'
import { openFeedback } from '../components/FeedbackForm'
import { YOUTUBE_URL, LINKEDIN_URL } from '../components/FollowCard'
import { NAV_GROUPS, REPORTS, ADMIN_PAGES, RESEARCH_PAGES, TRADE_PAGE, AREA_OF } from '../components/SideNav'
import { useCanTakeOut } from '../hooks/useBudget'
import { usePlanChecks } from '../hooks/usePlanChecks'

// on the bottom bar already
const ON_BAR = ['/dashboard', '/investments/mutual-funds', '/investments/stocks', '/goals']
// one or two short words, so every tile is the same height
const SHORT = {
  '/investments/all': 'All', '/health-check': 'Checkup', '/accounts/family': 'Members', '/accounts/budget': 'Income & expenses',
  '/accounts/insurance': 'Insurance', '/accounts/loans': 'Loans', '/accounts/safety': 'Safety plan', '/admin/feedback': 'Feedback',
}

const Tile = ({ label, I, c, onClick, soon, href, dot }) => {
  const inner = (
    <>
      <span className="cf-menu-ic" style={{ background: `${c}22`, color: c }}><I size={18} strokeWidth={1.9} />{dot > 0 && <i className="cf-menu-dot" aria-label={`${dot} to update`} />}</span>
      <span className="cf-menu-lb">{label}{soon && <em>Soon</em>}</span>
    </>
  )
  // a link that leaves the app (YouTube, LinkedIn) opens in a new tab
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className="cf-menu-tile">{inner}</a>
  return <button type="button" onClick={soon ? undefined : onClick} className={`cf-menu-tile${soon ? ' soon' : ''}`} aria-disabled={soon || undefined}>{inner}</button>
}
const Head = ({ children }) => <h2 className="cf-menu-head">{children}</h2>

export default function PhoneMore() {
  const navigate = useNavigate()
  const { isAdmin, isResearch } = useAuth()
  const canTake = useCanTakeOut()          // Need money: only with money that can be taken out quickly
  const { counts } = usePlanChecks()      // a dot on the pages with details the plans still need
  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const tiles = (items) => items.filter(([to]) => !ON_BAR.includes(to) && (canTake || to !== '/need-money')).map(([to, label, I, c, , soon]) => (
    <Tile key={to} label={SHORT[to] || label} I={I} c={c || '#94a3b8'} soon={soon === 'soon'} onClick={() => navigate(to)} dot={counts[AREA_OF[to]] || 0} />
  ))
  const group = (key) => NAV_GROUPS.find((g) => g.key === key)?.items || []
  return (
    <div className="cf-menu pb-8">
      <GetHelpRow />
      <SecondAddressLine className="more" />
      {isAdmin && (<>
        <Head>Trading · only you</Head>
        <div className="cf-menu-grid"><Tile label={TRADE_PAGE[1]} I={TRADE_PAGE[2]} c={TRADE_PAGE[3]} onClick={() => navigate(TRADE_PAGE[0])} /></div>
      </>)}
      {admin.length > 0 && (<>
        <Head>{isAdmin ? 'Admin · only you' : 'Research · shared with you'}</Head>
        <div className="cf-menu-grid">{tiles(admin)}</div>
      </>)}
      <Head>Family</Head>
      <div className="cf-menu-grid">{tiles([REPORTS, ...group('family')])}</div>
      <Head>Investments</Head>
      <div className="cf-menu-grid">
        {tiles(group('invest'))}
        <Tile label="All funds" I={Layers} c="#34d399" onClick={() => navigate('/investments/funds')} />
        <Tile label="Import" I={FileUp} c="#a78bfa" onClick={() => navigate('/import')} />
      </div>
      <Head>Planning</Head>
      <div className="cf-menu-grid">{tiles(group('plan'))}</div>

      <Head>App</Head>
      <div className="cf-menu-grid">
        <Tile label="Settings" I={Settings} c="#94a3b8" onClick={() => navigate('/settings')} />
        <Tile label="Report issue" I={CircleAlert} c="#f87171" onClick={() => openFeedback('issue')} />
        <Tile label="Request feature" I={Lightbulb} c="#fbbf24" onClick={() => openFeedback('feature')} />
        <Tile label="Rate app" I={Smile} c="#a78bfa" onClick={() => openFeedback('rate')} />
      </div>

      <Head>Capital Friends</Head>
      <div className="cf-menu-grid">
        <Tile label="YouTube" I={Youtube} c="#ef4444" href={YOUTUBE_URL} />
        <Tile label="LinkedIn" I={Linkedin} c="#4a9be8" href={LINKEDIN_URL} />
        <Tile label="Instagram" I={Instagram} c="#f472b6" href={INSTAGRAM_URL} />
        <Tile label="About" I={Info} c="#c4b5fd" onClick={() => navigate('/about')} />
        <Tile label="Privacy" I={Lock} c="#94a3b8" onClick={() => navigate('/privacy')} />
        <Tile label="Terms" I={FileText} c="#94a3b8" onClick={() => navigate('/terms')} />
      </div>

      <p className="cf-menu-foot">Capital Friends v1.0 · Your data, your Drive</p>
    </div>
  )
}

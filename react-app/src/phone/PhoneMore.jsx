// More (the last tab on the bottom bar): every page that is not on the bar, as a grid of icon tiles, four to a row,
// so the whole app is visible at a glance. The pages come from the laptop's side menu (NAV_GROUPS), so both always
// list the same pages. App (settings, feedback) and Capital Friends (channel, support, about) are tiles too.
// Your own things (Viewing as, Hide amounts, Sign out) are on your avatar, not here.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './ionic-setup'
import { FileUp, Layers, Settings, Info, Heart, Youtube, Instagram, Lock, FileText, CircleAlert, Lightbulb, Smile } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import DonateDialog from '../components/DonateDialog'
import { openFeedback } from '../components/FeedbackForm'
import { YOUTUBE_URL, INSTAGRAM_URL } from '../components/FollowCard'
import { NAV_GROUPS, ADMIN_PAGES, RESEARCH_PAGES } from '../components/SideNav'
import { useCanTakeOut, useHasMarketMoney } from '../hooks/useBudget'

// on the bottom bar already
const ON_BAR = ['/dashboard', '/investments/mutual-funds', '/investments/stocks', '/goals']
// one or two short words, so every tile is the same height
const SHORT = {
  '/investments/other': 'Others', '/health-check': 'Checkup', '/accounts/family': 'Family', '/accounts/bank': 'Bank',
  '/accounts/investment': 'Investment', '/accounts/insurance': 'Insurance', '/accounts/loans': 'Loans', '/admin/feedback': 'Feedback',
}

const Tile = ({ label, I, c, onClick, soon, href }) => {
  const inner = (
    <>
      <span className="cf-menu-ic" style={{ background: `${c}22`, color: c }}><I size={18} strokeWidth={1.9} /></span>
      <span className="cf-menu-lb">{label}{soon && <em>Soon</em>}</span>
    </>
  )
  // a link that leaves the app (YouTube, Instagram) opens in a new tab
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className="cf-menu-tile">{inner}</a>
  return <button type="button" onClick={soon ? undefined : onClick} className={`cf-menu-tile${soon ? ' soon' : ''}`} aria-disabled={soon || undefined}>{inner}</button>
}
const Head = ({ children }) => <h2 className="cf-menu-head">{children}</h2>

export default function PhoneMore() {
  const navigate = useNavigate()
  const [donate, setDonate] = useState(false)
  const { isAdmin, isResearch } = useAuth()
  const canTake = useCanTakeOut()          // Need money: only with money that can be taken out quickly
  const hasMarket = useHasMarketMoney()    // Family NAV: funds, stocks or gold to follow
  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const tiles = (items) => items.filter(([to]) => !ON_BAR.includes(to) && (canTake || to !== '/need-money') && (hasMarket || to !== '/family-nav')).map(([to, label, I, c, , soon]) => (
    <Tile key={to} label={SHORT[to] || label} I={I} c={c || '#94a3b8'} soon={soon === 'soon'} onClick={() => navigate(to)} />
  ))
  const group = (key) => NAV_GROUPS.find((g) => g.key === key)?.items || []
  return (
    <div className="cf-menu pb-8">
      {admin.length > 0 && (<>
        <Head>{isAdmin ? 'Admin · only you' : 'Research · shared with you'}</Head>
        <div className="cf-menu-grid">{tiles(admin)}</div>
      </>)}
      <Head>Investments</Head>
      <div className="cf-menu-grid">
        {tiles(group('invest'))}
        <Tile label="All funds" I={Layers} c="#34d399" onClick={() => navigate('/investments/funds')} />
        <Tile label="Import" I={FileUp} c="#a78bfa" onClick={() => navigate('/import')} />
      </div>
      <Head>Planning</Head>
      <div className="cf-menu-grid">{tiles(group('plan'))}</div>
      <Head>Family &amp; accounts</Head>
      <div className="cf-menu-grid">{tiles(group('family'))}</div>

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
        <Tile label="Instagram" I={Instagram} c="#ec4899" href={INSTAGRAM_URL} />
        <Tile label="Support us" I={Heart} c="#f59e0b" onClick={() => setDonate(true)} />
        <Tile label="About" I={Info} c="#c4b5fd" onClick={() => navigate('/about')} />
        <Tile label="Privacy" I={Lock} c="#94a3b8" onClick={() => navigate('/privacy')} />
        <Tile label="Terms" I={FileText} c="#94a3b8" onClick={() => navigate('/terms')} />
      </div>

      <p className="cf-menu-foot">Capital Friends v1.0 · Your data, your Drive</p>
      <DonateDialog open={donate} onClose={() => setDonate(false)} />
    </div>
  )
}

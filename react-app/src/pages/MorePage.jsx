import { lazy, Suspense } from 'react'
import { useIsPhone } from '../components/native'
const PhoneMore = lazy(() => import('../phone/PhoneMore'))
import { useNavigate } from 'react-router-dom'
import { Bell, Settings, Info, Instagram, Zap, Users, Briefcase, Shield, BarChart3, Package, CreditCard, ChevronRight, FileUp } from 'lucide-react'
import { openGetHelp } from '../components/getHelpLinks'
import FollowCard from '../components/FollowCard'

const navItems = [
  { label: 'Family Members', desc: 'Manage family profiles', icon: Users, path: '/family', color: 'bg-violet-500/15 text-violet-400' },
  { label: 'Investment Accounts', desc: 'Demat & trading accounts', icon: Briefcase, path: '/accounts/investment', color: 'bg-blue-500/15 text-blue-400' },
  { label: 'Insurance', desc: 'Life & health policies', icon: Shield, path: '/insurance', color: 'bg-cyan-500/15 text-cyan-400' },
  { label: 'Import Statement', desc: 'All your mutual funds from a CAMS PDF', icon: FileUp, path: '/import', color: 'bg-violet-500/15 text-violet-400', badge: 'NEW' },
  { label: 'Stocks', desc: 'Stock portfolio holdings', icon: BarChart3, path: '/investments/stocks', color: 'bg-indigo-500/15 text-indigo-400' },
  { label: 'Other Investments', desc: 'FD, PPF, Gold, NPS & more', icon: Package, path: '/investments/other', color: 'bg-teal-500/15 text-teal-400' },
  { label: 'Liabilities', desc: 'Loans & outstanding balances', icon: CreditCard, path: '/liabilities', color: 'bg-rose-500/15 text-rose-400' },
  { label: 'Reminders', desc: 'View and manage reminders', icon: Bell, path: '/reminders', color: 'bg-amber-500/15 text-[var(--accent-amber)]' },
]

const toolItems = [
  { label: 'Health Check', desc: 'Financial health questionnaire', icon: Zap, path: '/health-check', color: 'bg-emerald-500/15 text-emerald-400' },
  { label: 'Settings', desc: 'App configuration', icon: Settings, path: '/settings', color: 'bg-slate-500/15 text-[var(--text-muted)]' },
  { label: 'About', desc: 'Capital Friends v2.0', icon: Info, path: '/about', color: 'bg-violet-500/15 text-[var(--accent-violet)]' },
]

function NavItem({ item, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3.5 py-3 hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] transition-colors text-left"
    >
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
        <item.icon size={17} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[var(--text-primary)]">{item.label}{item.badge && <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">{item.badge}</span>}</p>
        <p className="text-xs text-[var(--text-dim)]">{item.desc}</p>
      </div>
      <ChevronRight size={14} className="text-[var(--text-dim)] shrink-0" />
    </button>
  )
}

export default function MorePage() {
  const navigate = useNavigate()
  const phone = useIsPhone()
  if (phone) return <Suspense fallback={null}><PhoneMore /></Suspense>

  return (
    <div className="space-y-5">
      <h1 className="hidden lg:block text-base font-bold text-[var(--text-primary)]">More</h1>

      {/* Navigate section */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] px-1">Your money</p>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden divide-y divide-[var(--border-light)]">
          {navItems.map((item) => (
            <NavItem key={item.label} item={item} onClick={() => navigate(item.path)} />
          ))}
        </div>
      </div>

      {/* Tools & Settings section */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] px-1">Tools & settings</p>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden divide-y divide-[var(--border-light)]">
          {toolItems.map((item) => (
            <NavItem key={item.label} item={item} onClick={() => navigate(item.path)} />
          ))}
        </div>
      </div>

      <FollowCard />

      {/* Get help: message us on Instagram (replaced Donate, 21 Dec 2026) */}
      <button
        onClick={openGetHelp}
        className="w-full text-left rounded-xl border border-pink-500/25 p-4 hover:border-pink-500/45 transition-colors"
        style={{ background: 'linear-gradient(135deg, rgba(236,72,153,0.07) 0%, rgba(139,92,246,0.05) 100%)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-pink-500/15">
            <Instagram size={20} className="text-pink-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-pink-400">Get help · message us</p>
            <p className="text-xs text-[var(--text-dim)] mt-0.5">A question, a problem or an idea? Message Capital Friends on Instagram. I read and reply to every message.</p>
          </div>
          <ChevronRight size={14} className="text-pink-400/60 shrink-0" />
        </div>
      </button>

      {/* phones: the site footer lives here */}
      <div className="lg:hidden flex items-center justify-center gap-4 pt-1 pb-2 text-xs text-[var(--text-dim)]">
        <a href="#/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy') }}>Privacy</a>
        <a href="#/terms" onClick={(e) => { e.preventDefault(); navigate('/terms') }}>Terms</a>
        <span>Capital Friends v1.0</span>
      </div>
    </div>
  )
}

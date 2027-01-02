// Phone app shell built with Ionic (Material look, Capital Friends colours).
// Top app bar (title / back / actions), scrolling content, footer actions + bottom tab bar.
// Desktop never loads this file (Layout lazy-loads it below 1024 px).
import { Suspense, useEffect, useRef, useState } from 'react'
import PageLoading from '../components/PageLoading'
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { keepsScroll } from '../utils/scrollKeep'
import { motion } from 'motion/react'
import {
  IonApp, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonFooter,
  IonTabBar, IonTabButton, IonLabel, IonBadge, IonRefresher, IonRefresherContent,
} from '@ionic/react'
import { Home, PieChart, CandlestickChart, LayoutGrid, Target, ChevronLeft, Bell, X, Sparkles } from 'lucide-react'
import './ionic-setup'
import { usePhoneBar } from '../components/native'
import { mobileTitle, isTabPath } from '../components/Header'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import useActionItems, { useUnseenActions } from '../hooks/useActionItems'
import { useInstall } from '../components/InstallApp'
import './phone-shell.css'
import DailyUpdatesBanner from '../components/DailyUpdatesBanner'
import SavedBar from '../components/SavedBar'
import { PushBanner } from '../components/PushCard'
import GoalsReachBanner from '../components/GoalsReachBanner'
import { SheetCare } from '../components/SheetBackup'
import KeepUpToDate from '../components/KeepUpToDate'
import FolderShare from '../pages/accounts/safety/useFolderShare'
import PhoneProfile from './PhoneProfile'
import MarketTicker from '../components/MarketTicker'
import InvestTabs from '../components/InvestTabs'
import { hasInvestTabs } from '../utils/otherKinds'


// the bottom bar: Home, the three places used most, and More (every other page, as a grid of icon tiles).
// Your own things (Viewing as, Hide amounts, Sign out) are on your avatar at the top.
const TABS = [
  { key: 'home', label: 'Home', icon: Home, root: '/dashboard' },
  { key: 'funds', label: 'Mutual Funds', icon: PieChart, root: '/investments/mutual-funds', also: ['/investments/funds'] },
  { key: 'stocks', label: 'Stocks', icon: CandlestickChart, root: '/investments/stocks' },
  { key: 'goals', label: 'Goals', icon: Target, root: '/goals', also: ['/retirement-buckets'] },
  { key: 'more', label: 'More', icon: LayoutGrid, root: '/more' },
]
const under = (path, p) => path === p || path.startsWith(p + '/')
// the tabs of one page (Family & accounts: /accounts/bank, /accounts/loans …) change in place, without the page sliding in again
const pageKey = (path) => (under(path, '/accounts') ? '/accounts' : path)
// a page opened from More (Others, Family & accounts, Reminders …) keeps More lit
const tabOf = (path) => TABS.find((t) => [t.root, ...(t.also || [])].some((p) => under(path, p)))?.key || 'more'
const tabTop = (path) => TABS.find((t) => t.key === tabOf(path))?.root || '/more'   // a page opened from More goes back to More

const LOGO = `${import.meta.env.BASE_URL}logo-mark.png`
// step-by-step screens keep the whole height: no bottom tab bar there
const FOCUS = /^\/(ask|health-check|import|investments\/stocks\/import-trades|investments\/import-(statement|epf))/
// admin / research pages: a row of chips to hop between them (replaces the page, so Back still goes to More)
const ADMIN_TABS = [['/admin/fund-rule', 'Fund rule'], ['/admin/paper', 'Stock rule'], ['/admin/found-us', 'Found us'], ['/admin/feedback', 'Feedback']]

export default function PhoneLayout() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const bar = usePhoneBar()
  const content = useRef(null)
  const { settling, refreshData } = useData()
  const { showToast } = useToast()
  // pull to refresh: the spinner goes after at most 2 s; a longer load carries on with a line at the top, then says
  // it is done, or why it could not
  const [pulling, setPulling] = useState(false)
  const pullRefresh = (e) => {
    let done = false
    const finish = () => { if (!done) { done = true; e.detail.complete() } }
    const slow = setTimeout(finish, 2000)
    setPulling(true)
    Promise.resolve(refreshData(true, { rethrow: true }))
      .then(() => showToast('Your data is up to date'))
      .catch((err) => showToast(/^popup_/.test(err?.message || '') ? 'Tap Update to get the latest data' : /sign in|authenticat/i.test(err?.message || '') ? 'Your Google sign-in has ended. Sign in again to get the latest data.' : `Could not refresh: ${err?.message || 'try again'}`, 'error'))
      .finally(() => { clearTimeout(slow); finish(); setPulling(false) })
  }
  const actions = useActionItems()
  const unseen = useUnseenActions(actions)   // something not yet seen on the Action Items page: the bell rings

  // native-style page change: tabs cross-fade, opening a page slides in from the right, Back slides from the left
  const navType = useNavigationType()
  const prevPath = useRef(pathname)
  const first = prevPath.current === pathname // first page after load: no slide
  const tabTap = useRef(false)   // a bottom tab was tapped: cross-fade like a tab change, from any screen
  const kind = first ? 'none' : tabTap.current || (isTabPath(pathname) && isTabPath(prevPath.current)) ? 'fade' : navType === 'POP' ? 'back' : 'push'
  useEffect(() => { prevPath.current = pathname; tabTap.current = false }, [pathname])
  const from = { none: false, fade: { opacity: 0 }, push: { x: '30%', opacity: 0 }, back: { x: '-25%', opacity: 0 } }[kind]

  // every new page (or pushed screen) starts at the top; a tab inside a page keeps its place (utils/scrollKeep)
  useEffect(() => { if (!keepsScroll(pathname + search)) content.current?.scrollToTop?.(0) }, [pathname, search])

  const sub = bar?.onBack || !isTabPath(pathname)
  const back = () => (bar?.onBack ? bar.onBack() : window.history.state?.idx > 0 ? navigate(-1) : navigate(tabTop(pathname)))
  // top tabs (Invest, Family) show on their pages, not on a page opened from them
  const title = bar?.title || mobileTitle(pathname)
  // tapping the tab you are on goes back to its top
  const openTab = (t) => {
    tabTap.current = true
    if (t.key === tabOf(pathname)) {
      if (pathname + search !== t.root) navigate(t.root); else content.current?.scrollToTop?.(300)
      return
    }
    navigate(t.root)
  }
  // swipe from the left edge to go back, like a phone app
  const backRef = useRef(back); backRef.current = sub ? back : null
  useEffect(() => {
    let x0 = null, y0 = 0
    const start = (e) => { const t = e.touches[0]; x0 = t.clientX <= 24 ? t.clientX : null; y0 = t.clientY }
    const end = (e) => {
      if (x0 == null) return
      const t = e.changedTouches[0]
      if (t.clientX - x0 > 70 && Math.abs(t.clientY - y0) < 60) backRef.current?.()
      x0 = null
    }
    window.addEventListener('touchstart', start, { passive: true }); window.addEventListener('touchend', end)
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchend', end) }
  }, [])
  const active = tabOf(pathname)
  // the bottom tab bar stays on every screen, pushed ones too (the right tab lit), except step-by-step screens and pages
  // with their own bottom buttons
  const showTabs = !bar?.footer && !FOCUS.test(pathname)
  const { user, isAdmin, isResearch } = useAuth()
  const [me, setMe] = useState(false)   // your avatar: the profile sheet
  const initial = String(user?.name || user?.email || 'Y').charAt(0).toUpperCase()
  const adminTabs = pathname.startsWith('/admin/') ? (isAdmin ? ADMIN_TABS : isResearch ? ADMIN_TABS.slice(0, 2) : []) : []
  // the floating + sits just above whatever the bottom holds (the tab bar, the install strip, a page's own buttons)
  const footRef = useRef(null)
  const [footH, setFootH] = useState(0)
  useEffect(() => {
    const el = footRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => setFootH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <IonApp className="cf-phone" style={{ '--cf-fab-bottom': footH > 0 ? `calc(${footH + 14}px - env(safe-area-inset-bottom))` : showTabs ? '84px' : '20px' }}>
      <div className="ion-page">
        <IonHeader id="cf-phone-header" className="ion-no-border cf-phone-header">
          <IonToolbar>
            <IonButtons slot="start">
              {sub
                ? <IonButton onClick={back} aria-label="Back" className="cf-icon-btn"><ChevronLeft size={26} /></IonButton>
                : pathname === '/dashboard' ? <img src={LOGO} alt="" className="h-6 w-auto ml-3" /> : <span className="w-2" />}
            </IonButtons>
            <IonTitle className={sub ? 'cf-title cf-title-sub' : pathname === '/dashboard' ? 'cf-title cf-title-home' : 'cf-title'}>
              <div className="truncate">{title}</div>
              {bar?.subtitle && <div className="cf-subtitle truncate">{bar.subtitle}</div>}
            </IonTitle>
            <IonButtons slot="end">
              {!bar?.right && !FOCUS.test(pathname) && <IonButton className="cf-ask" fill="clear" onClick={() => navigate('/ask')} aria-label="Ask AI"><span><Sparkles size={14} />Ask AI</span></IonButton>}
              {bar?.right ? bar.right : (
                <IonButton className="cf-icon-btn" onClick={() => navigate('/action-items')} aria-label={actions.length ? `Action items: ${actions.length}` : 'Action items'}>
                  <span className="relative"><span key={unseen} className={`cf-bell${unseen ? ' rings' : ''}`}><Bell size={21} /></span>{actions.length > 0 && <IonBadge color="danger" className="cf-badge">{actions.length}</IonBadge>}</span>
                </IonButton>
              )}
              <IonButton className="cf-icon-btn" onClick={() => setMe(true)} aria-label="You: viewing as, hide amounts, settings, sign out"><span className="w-8 h-8 rounded-full bg-violet-500 text-white flex items-center justify-center text-[13px] font-bold">{initial}</span></IonButton>
            </IonButtons>
          </IonToolbar>
          {/* the market strip: on every screen except the step-by-step ones, which keep the whole height */}
          {!FOCUS.test(pathname) && <MarketTicker phone />}
        </IonHeader>

        <IonContent ref={content} className="cf-phone-content">
          {refreshData && (
            <IonRefresher slot="fixed" onIonRefresh={pullRefresh}>
              <IonRefresherContent />
            </IonRefresher>
          )}
          <div className="px-4 pt-2 pb-6">
            {pulling && !settling && (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
                Getting your latest data…
              </div>
            )}
            {settling && (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs text-[var(--text-primary)]">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-violet-400 border-t-transparent animate-spin" />
                Updating your fund values. Up to a minute after an import.
              </div>
            )}
            <SavedBar />
            {hasInvestTabs(pathname) && !bar?.onBack && <InvestTabs />}
            <SheetCare />
            <DailyUpdatesBanner><PushBanner /></DailyUpdatesBanner>
            <GoalsReachBanner />
            <KeepUpToDate />
            <FolderShare />
            {adminTabs.length > 0 && (
              <div className="-mx-4 px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                {adminTabs.map(([to, label]) => {
                  const on = pathname === to || pathname.startsWith(to + '/')
                  return (
                    <button key={to} type="button" onClick={() => { if (!on) navigate(to, { replace: true }) }}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors ${on ? 'bg-violet-500/15 border-violet-500/40' : 'border-[var(--border)] text-[var(--text-muted)]'}`}
                      style={on ? { color: 'var(--fb-ink)' } : undefined}>{label}</button>
                  )
                })}
              </div>
            )}
            <motion.div key={pageKey(pathname)} initial={from} animate={{ x: 0, opacity: 1 }} transition={kind === 'fade' ? { duration: 0.16 } : { type: 'spring', stiffness: 420, damping: 40, mass: 0.8 }}>
              <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
            </motion.div>
          </div>
        </IonContent>

        <IonFooter ref={footRef} className="ion-no-border cf-phone-footer">
          {bar?.footer && <div className="cf-footer-actions">{bar.footer}</div>}
          {showTabs && <InstallStrip />}
          {showTabs && <IonTabBar selectedTab={active} className="cf-tabbar">
            {TABS.map(({ key, label, icon: I }) => (
              <IonTabButton key={key} tab={key} selected={active === key} onClick={(e) => { e.preventDefault(); openTab(TABS.find((t) => t.key === key)) }}>
                <span className={`cf-tab-pill ${active === key ? 'on' : ''}`}><I size={22} strokeWidth={active === key ? 2.3 : 1.8} /></span>
                <IonLabel>{label}</IonLabel>
              </IonTabButton>
            ))}
          </IonTabBar>}
          {!showTabs && <div style={{ height: 'env(safe-area-inset-bottom)' }} />}
        </IonFooter>
      </div>
      <PhoneProfile open={me} onClose={() => setMe(false)} />
    </IonApp>
  )
}

// install: on every page, just above the bottom bar, until the app is installed. "X" hides it for two weeks.
const SNOOZE = 'cf-install-snooze'
function InstallStrip() {
  const inst = useInstall()
  const [hidden, setHidden] = useState(() => { try { return Date.now() < Number(localStorage.getItem(SNOOZE) || 0) } catch { return false } })
  if (inst.installed || hidden || !(inst.canPrompt || inst.ios)) return null
  const later = () => { try { localStorage.setItem(SNOOZE, String(Date.now() + 14 * 864e5)) } catch { /* private mode */ } setHidden(true) }
  return (
    <div className="cf-inst">
      <p><b>Install Capital Friends</b>{inst.canPrompt ? 'Free · No ads · Opens like an app' : 'Tap Share, then Add to Home Screen'}</p>
      {inst.canPrompt && <button type="button" className="cf-inst-btn" onClick={inst.install}>Install</button>}
      <button type="button" className="cf-inst-x" aria-label="Not now" onClick={later}><X size={16} /></button>
    </div>
  )
}

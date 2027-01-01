import { useEffect, lazy, Suspense } from 'react'
import PageLoading from './PageLoading'
import { prefetchPages } from '../pageImports'
import { useIsPhone } from './native'
const PhoneLayout = lazy(() => import('../phone/PhoneLayout')), AskPanel = lazy(() => import('../pages/ask/AskPanel'))   // the chat loads when it is opened
import { Outlet, useLocation } from 'react-router-dom'
import { keepsScroll } from '../utils/scrollKeep'
import { useRef as useRefScroll, useLayoutEffect as useLayoutEffectScroll } from 'react'
import { useScreenMask } from '../hooks/useScreenMask'
import { useGoalPoolSync } from '../hooks/useGoalPoolSync'
import TopBar from './TopBar'
import { useAsk } from '../pages/ask/askStore'
import MarketTicker from './MarketTicker'
import { ActionItemsProvider } from '../hooks/useActionItems'
import BottomNav from './BottomNav'
import MobileMenu from './MobileMenu'
import BrandedLoading from './BrandedLoading'
import GetHelpHost from './GetHelp'
import FoundUsDialog from './FoundUsDialog'
import FeedbackHost from './FeedbackForm'
import FeedbackAsk from './FeedbackAsk'
import { PushBanner, PushKeeper } from './PushCard'
import FeedbackTip from './FeedbackTip'
import SideNav from './SideNav'
import AdminTabs from './AdminTabs'
import InvestTabs from './InvestTabs'
import { hasInvestTabs } from '../utils/otherKinds'
import DailyUpdatesBanner from './DailyUpdatesBanner'
import GoalsReachBanner from './GoalsReachBanner'
import KeepUpToDate from './KeepUpToDate'
import FolderShare from '../pages/accounts/safety/useFolderShare'
import { useData } from '../context/DataContext'

export default function Layout() {
  // pages scroll inside <main>, not the window: go back to the top whenever the page (path) changes
  const mainRef = useRefScroll(null)
  const { pathname, search } = useLocation()
  useScreenMask()
  useGoalPoolSync()
  useEffect(() => prefetchPages(), [])   // the main pages, in the background once the app is open
  // (a tab inside a page keeps its place: see utils/scrollKeep)
  useLayoutEffectScroll(() => { if (keepsScroll(pathname + search)) return; if (mainRef.current) mainRef.current.scrollTop = 0; window.scrollTo(0, 0) }, [pathname, search])

  const { loading, error, settling } = useData()
  const phone = useIsPhone(), asking = useAsk().open

  if (loading) {
    return <BrandedLoading />
  }

  if (error) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[var(--bg-base)]">
        <div className="flex flex-col items-center gap-4 text-center px-6">
          <img src={`${import.meta.env.BASE_URL}logo-new.png`} alt="Capital Friends" className="h-16 w-auto opacity-50" />
          <p className="text-rose-400 text-sm font-medium">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-violet-600 hover:bg-violet-500 text-white transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  // phones: Ionic app shell (native app bar, tab bar, sheets)
  if (phone) return <ActionItemsProvider><Suspense fallback={<BrandedLoading />}><PhoneLayout /></Suspense><FoundUsDialog /><FeedbackAsk /><PushKeeper /><FeedbackHost /><FeedbackTip /><GetHelpHost /></ActionItemsProvider>

  return (
    <ActionItemsProvider>
    <div className="cf-app flex h-dvh bg-[var(--bg-base)] overflow-hidden">
      <SideNav />
      <div className="cf-col flex-1 min-w-0 flex flex-col">
      <TopBar />
      <MarketTicker />

      <main ref={mainRef} className="flex-1 overflow-y-auto overscroll-y-contain pb-24 lg:pb-0">
        <div className="px-3 sm:px-4 py-3 sm:py-4 w-full max-w-7xl mx-auto">
          {settling && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs text-[var(--text-primary)]">
              <span className="inline-block h-3 w-3 rounded-full border-2 border-violet-400 border-t-transparent animate-spin" />
              Updating your fund values. After an import your sheet needs up to a minute to work out every NAV and value.
            </div>
          )}
          {hasInvestTabs(pathname) && <InvestTabs />}
          <DailyUpdatesBanner><PushBanner /></DailyUpdatesBanner>
          <GoalsReachBanner />
          <KeepUpToDate />
          <FolderShare />
          {pathname.startsWith('/admin/') && <AdminTabs />}
          <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
        </div>

      </main>

      <BottomNav />
      <MobileMenu />


      </div>
      {asking && <Suspense fallback={null}><AskPanel /></Suspense>}
      <GetHelpHost />
      <FoundUsDialog />
      <FeedbackAsk />
      <PushKeeper />
      <FeedbackHost />
      <FeedbackTip />
    </div>
    </ActionItemsProvider>
  )
}

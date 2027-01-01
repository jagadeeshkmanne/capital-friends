import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import PageLoading from './components/PageLoading'
import ProtectedRoute from './components/ProtectedRoute'
import HomePage from './components/HomePage'
import LandingPage from './pages/LandingPage'
import Placeholder from './pages/Placeholder'
import { page } from './pageImports'
// Every page of the app loads the first time it is opened (see pageImports.js); the layouts show "Loading" meanwhile.
// The home page stays in the first download, so a visitor sees it at once.
const AccountsPage = lazy(page.AccountsPage)
const OtherInvestments = lazy(page.OtherInvestments)
const MutualFundsPage = lazy(page.MutualFundsPage)
const FundsDashboardPage = lazy(page.FundsDashboardPage)
const StocksPage = lazy(page.StocksPage)
const RetirementBucketsPage = lazy(page.RetirementBucketsPage)
const GoalsPlanPage = lazy(page.GoalsPlanPage)
const MorePage = lazy(page.MorePage)
const ActionItemsPage = lazy(page.ActionItemsPage)
const SettingsPage = lazy(page.SettingsPage)
const RemindersPage = lazy(page.RemindersPage)
const ReportsPage = lazy(page.ReportsPage)
const HealthCheckPage = lazy(page.HealthCheckPage)
const AboutPage = lazy(page.AboutPage)
const TestPage = lazy(page.TestPage)
const Dashboard = lazy(page.Dashboard)
const DonatePage = lazy(page.DonatePage)
const PrivacyPolicy = lazy(page.PrivacyPolicy)
const TermsAndConditions = lazy(page.TermsAndConditions)
// Statement import (beta): loaded only when opened, so the PDF reader is not in the main bundle
const ImportStatementPage = lazy(() => import('./pages/ImportStatementPage'))
// the 3-month check of what was typed in by hand: loaded when opened
const CheckPage = lazy(() => import('./pages/CheckPage'))
const PaperBookPage = lazy(() => import('./pages/PaperBookPage'))
const FoundUsAdminPage = lazy(() => import('./pages/FoundUsAdminPage'))
const FeedbackAdminPage = lazy(() => import('./pages/FeedbackAdminPage'))
const UsersAdminPage = lazy(() => import('./pages/UsersAdminPage'))
const FundRulePage = lazy(() => import('./pages/FundRulePage'))
const MomentumTradePage = lazy(() => import('./pages/MomentumTradePage'))
const NeedMoneyPage = lazy(() => import('./pages/NeedMoneyPage'))
// Import stocks (beta): every stock file in one page, open to every signed-in user
const StockTradesImportPage = lazy(() => import('./pages/investments/StockTradesImportPage'))
const ImportSpendingPage = lazy(() => import('./pages/accounts/ImportSpendingPage'))
const EpfImportPage = lazy(() => import('./pages/investments/EpfImportPage'))
const NewsPage = lazy(() => import('./pages/NewsPage'))
const TaxHarvestPage = lazy(() => import('./pages/TaxHarvestPage'))
const AskPage = lazy(() => import('./pages/ask/AskPage'))
const NpsImportPage = lazy(() => import('./pages/investments/NpsImportPage'))
const StatementImportPage = lazy(() => import('./pages/investments/StatementImportPage'))

export default function App() {
  return (
    <Routes>
      {/* Home: Landing if not logged in, Dashboard if logged in */}
      <Route index element={<HomePage />} />
      <Route path="login" element={<LandingPage v2 />} />
      <Route path="new-home" element={<LandingPage v2 preview />} />
      <Route path="donate" element={<Suspense fallback={<PageLoading />}><DonatePage /></Suspense>} />
      <Route path="privacy" element={<Suspense fallback={<PageLoading />}><PrivacyPolicy /></Suspense>} />
      <Route path="terms" element={<Suspense fallback={<PageLoading />}><TermsAndConditions /></Suspense>} />

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          {/* Dashboard */}
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="action-items" element={<ActionItemsPage />} />

          {/* Family & accounts: one page, a tab for each part (family, bank, investment, insurance, loans), each its own address */}
          <Route path="accounts/import-statement" element={<Suspense fallback={<PageLoading />}><ImportSpendingPage /></Suspense>} />
          <Route path="accounts/:tab" element={<AccountsPage />} />
          <Route path="accounts" element={<Navigate to="/accounts/bank" replace />} />
          <Route path="family" element={<Navigate to="/accounts/family" replace />} />
          <Route path="insurance" element={<Navigate to="/accounts/insurance" replace />} />
          <Route path="liabilities" element={<Navigate to="/accounts/loans" replace />} />

          {/* Investments */}
          <Route path="investments/mutual-funds" element={<MutualFundsPage />} />
          <Route path="investments/funds" element={<FundsDashboardPage />} />
          <Route path="investments/stocks" element={<StocksPage />} />
          <Route path="investments/import-epf" element={<Suspense fallback={<PageLoading />}><EpfImportPage /></Suspense>} />
          <Route path="news" element={<Suspense fallback={<PageLoading />}><NewsPage /></Suspense>} />
          <Route path="ask" element={<Suspense fallback={<PageLoading />}><AskPage /></Suspense>} />
          <Route path="investments/import-nps" element={<Suspense fallback={<PageLoading />}><NpsImportPage /></Suspense>} />
          <Route path="investments/import-statement" element={<Suspense fallback={<PageLoading />}><StatementImportPage /></Suspense>} />
          <Route path="investments/stocks/import-trades" element={<Suspense fallback={<PageLoading />}><StockTradesImportPage /></Suspense>} />
          <Route path="investments" element={<Navigate to="/investments/all" replace />} />
          {/* all of them, and a page for each kind: EPF, PPF, NPS, deposits, gold … (utils/otherKinds.js); /investments/other is the old address */}
          <Route path="investments/:kind" element={<OtherInvestments />} />

          {/* Goals */}
          {/* one Goals page (summary, to do, timeline, goal cards); old links to the classic page open it */}
          <Route path="goals" element={<GoalsPlanPage />} />
          <Route path="goals/classic" element={<Navigate to="/goals" replace />} />
          <Route path="goals/plan" element={<Navigate to="/goals" replace />} />
          <Route path="goals/plan/:goalId" element={<GoalsPlanPage />} />
          <Route path="retirement-buckets" element={<RetirementBucketsPage />} />

          {/* Reports & Tools */}
          <Route path="reports" element={<ReportsPage />} />
          <Route path="need-money" element={<Suspense fallback={<PageLoading />}><NeedMoneyPage /></Suspense>} />
          <Route path="tax-harvesting" element={<Suspense fallback={<PageLoading />}><TaxHarvestPage /></Suspense>} />
          {/* Family NAV is now the NAV of the mutual funds: Mutual Funds → Performance */}
          <Route path="family-nav" element={<Navigate to="/investments/mutual-funds?tab=perf" replace />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="health-check" element={<HealthCheckPage />} />
          <Route path="check" element={<Suspense fallback={<PageLoading />}><CheckPage /></Suspense>} />
          <Route path="about" element={<AboutPage />} />
          <Route path="test" element={<TestPage />} />

          {/* Settings */}
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/:tab" element={<SettingsPage />} />
          <Route path="import" element={<Suspense fallback={<PageLoading />}><ImportStatementPage /></Suspense>} />
          <Route path="admin/paper" element={<Suspense fallback={<PageLoading />}><PaperBookPage /></Suspense>} />
          <Route path="admin/found-us" element={<Suspense fallback={<PageLoading />}><FoundUsAdminPage /></Suspense>} />
          <Route path="admin/feedback" element={<Suspense fallback={<PageLoading />}><FeedbackAdminPage /></Suspense>} />
          <Route path="admin/users" element={<Suspense fallback={<PageLoading />}><UsersAdminPage /></Suspense>} />
          <Route path="admin/fund-rule" element={<Suspense fallback={<PageLoading />}><FundRulePage /></Suspense>} />
          <Route path="momentum-trade" element={<Suspense fallback={<PageLoading />}><MomentumTradePage /></Suspense>} />

          {/* More (mobile) */}
          <Route path="more" element={<MorePage />} />

          {/* 404 */}
          <Route path="*" element={<Placeholder />} />
        </Route>
      </Route>
    </Routes>
  )
}

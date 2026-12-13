import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import PageLoading from './components/PageLoading'
import ProtectedRoute from './components/ProtectedRoute'
import HomePage from './components/HomePage'
import LandingPage from './pages/LandingPage'
import Placeholder from './pages/Placeholder'
import AccountsPage from './pages/accounts/AccountsPage'
import OtherInvestmentsTab from './pages/accounts/OtherInvestmentsTab'
import MutualFundsPage from './pages/investments/MutualFundsPage'
import FundsDashboardPage from './pages/investments/FundsDashboardPage'
import StocksPage from './pages/investments/StocksPage'
import RetirementBucketsPage from './pages/goals/RetirementBucketsPage'
import GoalsPlanPage from './pages/goals/GoalsPlanPage'
import MorePage from './pages/MorePage'
import ActionItemsPage from './pages/ActionItemsPage'
import SettingsPage from './pages/SettingsPage'
import RemindersPage from './pages/RemindersPage'
import ReportsPage from './pages/ReportsPage'
import HealthCheckPage from './pages/HealthCheckPage'
import AboutPage from './pages/AboutPage'
import TestPage from './pages/TestPage'
import Dashboard from './pages/dashboard/Dashboard'
import DonatePage from './pages/DonatePage'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsAndConditions from './pages/TermsAndConditions'
// Statement import (beta): loaded only when opened, so the PDF reader is not in the main bundle
const ImportStatementPage = lazy(() => import('./pages/ImportStatementPage'))
const PaperBookPage = lazy(() => import('./pages/PaperBookPage'))
const FoundUsAdminPage = lazy(() => import('./pages/FoundUsAdminPage'))
const FeedbackAdminPage = lazy(() => import('./pages/FeedbackAdminPage'))
const UsersAdminPage = lazy(() => import('./pages/UsersAdminPage'))
const FundRulePage = lazy(() => import('./pages/FundRulePage'))
const NeedMoneyPage = lazy(() => import('./pages/NeedMoneyPage'))
// Import stocks (beta): every stock file in one page, open to every signed-in user
const StockTradesImportPage = lazy(() => import('./pages/investments/StockTradesImportPage'))

export default function App() {
  return (
    <Routes>
      {/* Home: Landing if not logged in, Dashboard if logged in */}
      <Route index element={<HomePage />} />
      <Route path="login" element={<LandingPage v2 />} />
      <Route path="new-home" element={<LandingPage v2 preview />} />
      <Route path="donate" element={<DonatePage />} />
      <Route path="privacy" element={<PrivacyPolicy />} />
      <Route path="terms" element={<TermsAndConditions />} />

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          {/* Dashboard */}
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="action-items" element={<ActionItemsPage />} />

          {/* Family & accounts: one page, a tab for each part (family, bank, investment, insurance, loans), each its own address */}
          <Route path="accounts/:tab" element={<AccountsPage />} />
          <Route path="accounts" element={<Navigate to="/accounts/bank" replace />} />
          <Route path="family" element={<Navigate to="/accounts/family" replace />} />
          <Route path="insurance" element={<Navigate to="/accounts/insurance" replace />} />
          <Route path="liabilities" element={<Navigate to="/accounts/loans" replace />} />

          {/* Investments */}
          <Route path="investments/mutual-funds" element={<MutualFundsPage />} />
          <Route path="investments/funds" element={<FundsDashboardPage />} />
          <Route path="investments/stocks" element={<StocksPage />} />
          <Route path="investments/stocks/import-trades" element={<Suspense fallback={<PageLoading />}><StockTradesImportPage /></Suspense>} />
          <Route path="investments/other" element={<OtherInvestmentsTab />} />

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
          {/* Family NAV is now the NAV of the mutual funds: Mutual Funds → Performance */}
          <Route path="family-nav" element={<Navigate to="/investments/mutual-funds?tab=perf" replace />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="health-check" element={<HealthCheckPage />} />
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

          {/* More (mobile) */}
          <Route path="more" element={<MorePage />} />

          {/* 404 */}
          <Route path="*" element={<Placeholder />} />
        </Route>
      </Route>
    </Routes>
  )
}

// The app's pages, each one loaded the first time it is opened, so the first screen downloads far less. A few seconds
// after the app opens, the main ones are fetched in the background, so moving between them is still instant.
export const page = {
  Dashboard: () => import('./pages/dashboard/Dashboard'),
  ActionItemsPage: () => import('./pages/ActionItemsPage'),
  AccountsPage: () => import('./pages/accounts/AccountsPage'),
  OtherInvestmentsTab: () => import('./pages/accounts/OtherInvestmentsTab'),
  MutualFundsPage: () => import('./pages/investments/MutualFundsPage'),
  FundsDashboardPage: () => import('./pages/investments/FundsDashboardPage'),
  StocksPage: () => import('./pages/investments/StocksPage'),
  GoalsPlanPage: () => import('./pages/goals/GoalsPlanPage'),
  RetirementBucketsPage: () => import('./pages/goals/RetirementBucketsPage'),
  ReportsPage: () => import('./pages/ReportsPage'),
  RemindersPage: () => import('./pages/RemindersPage'),
  HealthCheckPage: () => import('./pages/HealthCheckPage'),
  AboutPage: () => import('./pages/AboutPage'),
  TestPage: () => import('./pages/TestPage'),
  SettingsPage: () => import('./pages/SettingsPage'),
  MorePage: () => import('./pages/MorePage'),
  DonatePage: () => import('./pages/DonatePage'),
  PrivacyPolicy: () => import('./pages/PrivacyPolicy'),
  TermsAndConditions: () => import('./pages/TermsAndConditions'),
}

// fetched in the background once the app is open: the pages people move between most
const MAIN = ['Dashboard', 'MutualFundsPage', 'GoalsPlanPage', 'StocksPage', 'AccountsPage', 'OtherInvestmentsTab', 'ActionItemsPage', 'SettingsPage']
let started = false
export function prefetchPages() {
  if (started || typeof window === 'undefined') return undefined
  const c = navigator.connection
  if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return undefined   // data saver or a slow network: only on demand
  const run = () => { if (started) return; started = true; MAIN.forEach((k) => page[k]().catch(() => {})) }
  const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 4000 }) : run()), 3000)
  return () => clearTimeout(t)
}

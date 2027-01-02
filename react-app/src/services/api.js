/**
 * Capital Friends - API Service Layer
 *
 * Communicates with GAS via the Apps Script Execution API.
 * Each API call runs as the authenticated user (true privacy).
 * Uses OAuth access tokens (not ID tokens).
 */

// GAS IDs — Script ID for devMode, Deployment ID for production
import { track } from './track'

const SCRIPT_ID = import.meta.env.VITE_GAS_SCRIPT_ID || ''
const DEPLOYMENT_ID = import.meta.env.VITE_GAS_DEPLOYMENT_ID || ''

const TOKEN_KEY = 'cf_access_token'
const TOKEN_EXPIRY_KEY = 'cf_token_expiry'
const USER_NAME_KEY = 'cf_user_name'

// ── Token Management ──

export function getStoredToken() {
  const expiry = localStorage.getItem(TOKEN_EXPIRY_KEY)
  if (expiry && Date.now() > Number(expiry)) {
    clearToken()
    return null
  }
  return localStorage.getItem(TOKEN_KEY)
}

export function storeToken(accessToken, expiresInSeconds = 3500, grantedScopes) {
  localStorage.setItem(TOKEN_KEY, accessToken)
  localStorage.setItem(TOKEN_EXPIRY_KEY, String(Date.now() + expiresInSeconds * 1000))
  // which permissions this token carries (Google lets people skip some): read back when a call fails for one
  if (typeof grantedScopes === 'string') localStorage.setItem(TOKEN_KEY + '_scopes', grantedScopes)
}
export function getGrantedScopes() { return (localStorage.getItem(TOKEN_KEY + '_scopes') || '').split(/\s+/).filter(Boolean) }

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_EXPIRY_KEY)
  localStorage.removeItem(TOKEN_KEY + '_scopes')
  localStorage.removeItem(USER_NAME_KEY)
}

export function isTokenValid() {
  return !!getStoredToken()
}

export function setStoredUserName(name) {
  localStorage.setItem(USER_NAME_KEY, name)
}

function getStoredUserName() {
  return localStorage.getItem(USER_NAME_KEY) || ''
}

// ── Token Refresh (set by AuthContext) ──

let _refreshTokenFn = null

export function setTokenRefreshFn(fn) {
  _refreshTokenFn = fn
}

// ── Family sheet picker (set by FilePickerGate) ──
// With the drive.file permission a family member must pick the owner's sheet once
// in the Google Picker. The backend then answers NEEDS_FILE_PICKER (code 428).

let _filePickerHandler = null

// ── Re-consent (set by AuthContext) ──
// When the app asks Google for a new permission, the silent refresh can't show the
// consent popup (browsers block popups without a click). The handler shows a button.

let _reauthHandler = null

export function setReauthHandler(fn) {
  _reauthHandler = fn
}

// ── Sign-in ended (set by AuthContext) ──
// Google's sign-in lasts about an hour. When it has run out and cannot be renewed quietly, a call waits while the app
// asks the user to sign in again (a button: browsers open Google's window only from a click), then carries on.
let _sessionEndedHandler = null
export function setSessionEndedHandler(fn) {
  _sessionEndedHandler = fn
}

export function setFilePickerHandler(fn) {
  _filePickerHandler = fn
}

// ── Open with the saved copy (set by AuthContext; utils/savedCopy.js) ──
// Google's sign-in has run out and the app shows the copy kept on this device. What the app asks for by itself then fails quietly: only the
// person's own taps (Update, a save, a page that needs the server) open Google's window or the one asking to sign in again.
let _saved = false, _tap = -1e9
export const setSaved = (v) => { _saved = !!v }
export const inSaved = () => _saved
/** the person tapped already, in the notification itself: what follows may ask to sign in */
export const tapped = () => { _tap = performance.now() }
// a tap in the last seconds (a browser that cannot tell: yes, as before)
const byTap = () => performance.now() - _tap < 5000 || navigator.userActivation?.isActive !== false
const WAIT = 'Tap Update to get the latest.'
const BY_ITSELF = new Set(['data:init', 'data:load-all', 'data:sync-if-stale', 'data:check-freshness', 'data:market', 'settings:list', 'income:apply', 'triggers:status',
  'import:enabled', 'nps:schemes', 'nav:history', 'stock:highs', 'push:key', 'healthcheck:get', 'healthcheck:status'])

// ── API Call (Apps Script Execution API) ──

// A save can send back the updated lists it changed ('fresh'); DataContext shows them at once.
let _freshHandler = null
export function setFreshHandler(fn) { _freshHandler = fn }

// Apps Script refuses a call when the signed-in token lacks a permission the code needs (a box left unticked on
// Google's consent screen): "You do not have permission to call UrlFetchApp.fetch. Required permissions: https://..."
function missingScopeIn(msg) {
  const m = /Required permissions?:\s*(https:\/\/www\.googleapis\.com\/auth\/[\w.]+)/i.exec(String(msg || ''))
  return m ? m[1] : (/do not have permission to call/i.test(String(msg || '')) ? 'https://www.googleapis.com/auth/script.external_request' : null)
}
// a renewal that never answers (Google's window blocked) gives up after 30 s instead of keeping the call waiting
const inTime = (p, ms = 30000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('Sign-in took too long')), ms))])

/** A token for calling a Google API straight from the browser (Google Drive for the family documents): the stored one,
 *  or a new one when it has run out, as callAPI does. Throws when nobody is signed in. */
export async function freshToken() {
  let token = getStoredToken()
  if (!token && _saved && !byTap()) throw new Error(WAIT)
  if (!token && _refreshTokenFn) { try { await inTime(_refreshTokenFn()) } catch { /* still signed out */ } token = getStoredToken() }
  if (!token && _sessionEndedHandler) { try { await _sessionEndedHandler() } catch { /* they signed out instead */ } token = getStoredToken() }
  if (!token) throw new Error('Not authenticated. Please sign in.')
  return token
}
/** a new token after Google said the old one ended (401) */
export async function renewToken() {
  if (_refreshTokenFn) { try { await inTime(_refreshTokenFn()) } catch { /* keep the old one */ } }
  return getStoredToken()
}

export async function callAPI(action, params = {}, retry = true, pickerTried = false, consentTried = false) {
  let token = getStoredToken()
  if (!token && _saved && (BY_ITSELF.has(action) || !byTap())) throw new Error(WAIT)
  // The sign-in lasts about an hour. When it has run out and this call comes from a tap or a pull to refresh, renew it
  // now (a browser lets Google's sign-in window open only then); otherwise say so as before.
  if (!token && _refreshTokenFn && typeof navigator !== 'undefined' && navigator.userActivation?.isActive) {
    try { await inTime(_refreshTokenFn()) } catch { /* still signed out */ }
    token = getStoredToken()
  }
  // still none: the window asking to sign in again, over the page; the call carries on once signed in
  if (!token && _sessionEndedHandler) {
    try { await _sessionEndedHandler() } catch { /* they signed out instead */ }
    token = getStoredToken()
  }
  if (!token) throw new Error(_saved ? 'This needs your Google sign-in. Nothing was changed.' : 'Not authenticated. Please sign in.')

  // devMode: true uses Script ID (latest saved, owner only)
  // devMode: false uses Deployment ID (published, all users)
  const devMode = import.meta.env.DEV
  const apiId = devMode ? SCRIPT_ID : (DEPLOYMENT_ID || SCRIPT_ID)
  const response = await fetch(
    `https://script.googleapis.com/v1/scripts/${apiId}:run`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        function: 'apiRouter',
        devMode,
        parameters: [{ action, params, userName: getStoredUserName() }],
      }),
    }
  )

  const data = await response.json()

  // Handle Apps Script API-level errors (auth, permission, quota)
  if (data.error) {
    // Token expired or permission denied — try silent refresh
    if (retry && (data.error.code === 401 || data.error.code === 403 ||
        data.error.status === 'UNAUTHENTICATED' || data.error.status === 'PERMISSION_DENIED')) {
      if (_refreshTokenFn) {
        try {
          await inTime(_refreshTokenFn())
          return callAPI(action, params, false, pickerTried) // retry once
        } catch {
          // Silent refresh failed: the sign-in has ended (401): ask to sign in again; otherwise a new permission may
          // need the user's OK (403)
          const ended = data.error.code === 401 || data.error.status === 'UNAUTHENTICATED'
          const ask = ended && _sessionEndedHandler ? _sessionEndedHandler : _reauthHandler
          if (ask) {
            try {
              if (ended) clearToken()
              await ask()
              return callAPI(action, params, false, pickerTried)
            } catch {
              // user closed it — fall through to throw
            }
          }
        }
      }
    }

    // Script execution error (runtime error in GAS code)
    if (data.error.details && data.error.details.length > 0) {
      const detail = data.error.details[0]
      const sc = missingScopeIn(detail.errorMessage)
      if (sc && !consentTried && _reauthHandler) {
        // a permission was unticked at sign-in: ask for it (button → Google consent) and retry once
        try { await _reauthHandler(sc); return callAPI(action, params, false, pickerTried, true) } catch { /* user said Later */ }
        throw new Error('Capital Friends needs the Google permission "Connect to an external service" for this. Sign out, sign in again and tick every permission box.')
      }
      throw new Error(detail.errorMessage || 'Script execution error')
    }

    throw new Error(data.error.message || 'API error')
  }

  // Successful execution — extract result from response
  if (data.response && data.response.result !== undefined) {
    const result = data.response.result
    if (result && !result.success && result.needsFilePicker && !pickerTried && _filePickerHandler) {
      const picked = await _filePickerHandler(result)
      if (picked) return callAPI(action, params, retry, true)
    }
    if (result && !result.success) {
      const sc = missingScopeIn(result.error)
      if (sc && !consentTried && _reauthHandler) {
        try { await _reauthHandler(sc); return callAPI(action, params, false, pickerTried, true) } catch { /* user said Later */ }
        throw new Error('Capital Friends needs the Google permission "Connect to an external service" for this. Sign out, sign in again and tick every permission box.')
      }
      const err = new Error(result.needsFilePicker ? 'Please open your family sheet to continue.' : (result.error || 'Unknown error'))
      err.code = result.code
      throw err
    }
    const returnedData = result ? result.data : null
    if (result && result.fresh && _freshHandler) { try { _freshHandler(result.fresh) } catch { /* the normal reload still runs */ } }
    // GAS CRUD functions return { success: false, message } inside data — check inner result
    if (returnedData && returnedData.success === false) {
      throw new Error(returnedData.error || returnedData.message || 'Operation failed')
    }
    return returnedData
  }

  throw new Error('Unexpected response format')
}

// ── Convenience Methods ──

// The daily jobs (price sync, family email, reminders) can only be installed by Google's own web-app page, opened
// in a new window as the signed-in user (the Apps Script API cannot create triggers). Call this directly from a
// click handler, or browsers block the window. Returns the URL so the caller can show a fallback link.
export function triggerInstallUrl() {
  if (!DEPLOYMENT_ID) return null
  let email = ''
  try { email = JSON.parse(localStorage.getItem('cf_user_profile') || '{}').email || '' } catch {}
  const q = email ? `&expected=${encodeURIComponent(email)}&authuser=${encodeURIComponent(email)}` : ''
  return `https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec?action=installTriggers${q}`
}
/** the same site and app on a free address (deploy.sh, github-copy/), should capitalfriends.in not open one day */
export const SECOND_ADDRESS = 'https://jagadeeshkmanne.github.io'
export function installUserTriggers() {
  const url = triggerInstallUrl()
  if (!url) { console.error('No GAS Deployment ID found for triggers'); return null }
  const width = 460, height = 520
  const left = window.screen.width / 2 - width / 2, top = window.screen.height / 2 - height / 2
  let w = null
  try { w = window.open(url, 'install_triggers', `width=${width},height=${height},top=${top},left=${left}`) } catch {}
  return w // null when the browser blocked it: show the link instead
}

// Auth
export const getMe = () => callAPI('auth:me')
// whether the account was made just now, as auth:me said in this page load (null: the profile came from this browser's copy).
// The first load after signing in then skips the separate 'is this a new account' call (DataContext).
let _meIsNew = null
export const setMeIsNew = (v) => { _meIsNew = v }
export const meIsNew = () => _meIsNew
export const getSharedMembers = () => callAPI('auth:shared-members')
export const inviteFamilyMember = (email, name) => callAPI('auth:invite', { email, name })
export const removeFamilyMember = (email) => callAPI('auth:remove-member', { email })

// Fast init: verify/create spreadsheet, returns immediately
export const initUser = () => callAPI('data:init')
// Bulk load
export const loadAllData = () => callAPI('data:load-all')
// daily NAV history of funds, downloaded on Google's side (gas-webapp NavHistory.js): see utils/navHistory.js
export const getNavHistoryBatch = (codes, fresh = false) => callAPI('nav:history', { codes, fresh })

// Family Members
export const getMembers = () => callAPI('members:list')
export const createMember = (data) => callAPI('member:create', data)
export const updateMember = (data) => callAPI('member:update', data)
export const deleteMember = (memberId) => callAPI('member:delete', { memberId })

// Bank Accounts
export const getBanks = () => callAPI('banks:list')
export const createBank = (data) => callAPI('bank:create', data)
export const updateBank = (data) => callAPI('bank:update', data)
export const deleteBank = (accountId) => callAPI('bank:delete', { accountId })

// Investment Accounts
export const getInvestmentAccounts = () => callAPI('invaccounts:list')
export const createInvestmentAccount = (data) => callAPI('invacct:create', data)
export const updateInvestmentAccount = (data) => callAPI('invacct:update', data)
export const deleteInvestmentAccount = (accountId) => callAPI('invacct:delete', { accountId })

// MF Portfolios
export const getMFPortfolios = () => callAPI('portfolios:list')
export const createMFPortfolio = (data) => callAPI('portfolio:create', data)
export const updateMFPortfolio = (data) => callAPI('portfolio:update', data)
export const deleteMFPortfolio = (portfolioId) => callAPI('portfolio:delete', { portfolioId })

// MF Holdings & Transactions
export const getPortfolioHoldings = (portfolioId) => callAPI('portfolio:holdings', { portfolioId })
export const investMF = (data) => callAPI('mf:invest', data)
export const redeemMF = (data) => callAPI('mf:redeem', data)
export const redeemMFBulk = (redemptions) => callAPI('mf:redeem-bulk', { redemptions })
export const switchMF = (data) => callAPI('mf:switch', data)
export const executeMFPlan = (switches, redemptions) => callAPI('mf:plan-batch', { switches, redemptions })
export const updateAllocations = (portfolioId, allocations) => callAPI('mf:allocations-update', { portfolioId, allocations })
// Original Target % (portfolio sheet column V): 'save' keeps the user's own targets before a goal changes them, 'restore' brings them back
export const originalTargets = (portfolioId, mode) => callAPI('mf:original-targets', { portfolioId, mode })
export const toggleLumpsumRestricted = (portfolioId, fundCode, restricted) => callAPI('mf:lumpsum-restricted', { portfolioId, fundCode, restricted })
export const toggleSipRestricted = (portfolioId, fundCode, restricted) => callAPI('mf:sip-restricted', { portfolioId, fundCode, restricted })
export const searchFunds = (query) => callAPI('funds:search', { query })
export const getAllFunds = () => callAPI('funds:all')
export const saveAssetAllocation = (data) => callAPI('asset-allocation:save', data)

// Goals
export const getGoals = () => callAPI('goals:list')
export const createGoal = (data) => callAPI('goal:create', data)
export const updateGoal = (goalId, data) => callAPI('goal:update', { goalId, ...data })
export const deleteGoal = (goalId) => callAPI('goal:delete', { goalId })
export const getGoalMappings = () => callAPI('goal:mappings-list')
export const updateGoalMappings = (goalId, mappings) => callAPI('goal:mappings-update', { goalId, mappings })

// Insurance
export const getInsurance = () => callAPI('insurance:list')
export const createInsurance = (data) => callAPI('insurance:create', data)
export const updateInsurance = (data) => callAPI('insurance:update', data)
export const deleteInsurance = (policyId) => callAPI('insurance:delete', { policyId })

// Liabilities
export const getLiabilities = () => callAPI('liabilities:list')
export const createLiability = (data) => callAPI('liability:create', data)
export const updateLiability = (data) => callAPI('liability:update', data)
export const deleteLiability = (liabilityId) => callAPI('liability:delete', { liabilityId })

// Other Investments
export const getOtherInvestments = () => callAPI('otherinv:list')
export const createOtherInvestment = (data) => callAPI('otherinv:create', data)
export const getNpsSchemes = () => callAPI('nps:schemes')
export const updateOtherInvestment = (data) => callAPI('otherinv:update', data)
export const deleteOtherInvestment = (investmentId) => callAPI('otherinv:delete', { investmentId })

// Stock Portfolios
export const getStockPortfolios = () => callAPI('stock-portfolios:list')
export const createStockPortfolio = (data) => callAPI('stock-portfolio:create', data)
export const updateStockPortfolio = (data) => callAPI('stock-portfolio:update', data)
export const deleteStockPortfolio = (portfolioId) => callAPI('stock-portfolio:delete', { portfolioId })

// Stock Data
export const getAllStocks = () => callAPI('stocks:all')
export const getStockPrice = (symbol) => callAPI('stock:price', { symbol })
// US stocks / ETFs (EXCHANGE:TICKER): name, $ price, today's dollar rate and the rate on a date
export const getUsQuote = (symbol, date) => callAPI('stock:us-quote', { symbol, date })
// Any Google Finance symbol (NASDAQ:AAPL, LON:VOD, BOM:517015): name, price in its currency, rupee rate (today / on a date)
export const getQuote = (symbol, date) => callAPI('stock:quote', { symbol, date })
// { SYMBOL: [price, 52-week high, all-time high] } from Google Finance, a few stocks at a time: see utils/stockHighs.js
export const getStockHighs = (symbols, quick = false) => callAPI('stock:highs', { symbols, quick })
// US stocks and ETFs for the search: [[symbol, ticker, name, exchange, type]]
export const getUsStocks = () => callAPI('stocks:us-list')
// Testing clean-up: removes every stock portfolio, transaction and holding of this family
export const deleteAllStocks = () => callAPI('stocks:delete-all', { confirm: 'DELETE' })

// Stock Transactions
export const buyStock = (data) => callAPI('stock:buy', data)
export const importStocks = (data) => callAPI('stock:import', data)
export const importStockTrades = (data) => callAPI('stock:import-trades', data)
export const sellStock = (data) => callAPI('stock:sell', data)
export const getStockHoldings = (portfolioId) => callAPI('stock:holdings', { portfolioId })
export const getStockTransactions = (portfolioId) => callAPI('stock:transactions', { portfolioId })

// MF Transaction Edit/Delete
export const deleteMFTransaction = (transactionId) => callAPI('mf-transaction:delete', { transactionId })
export const editMFTransaction = (data) => callAPI('mf-transaction:edit', data)
export const deleteFundFromPortfolio = (portfolioId, fundCode) => callAPI('mf:delete-fund', { portfolioId, fundCode })

// Stock Transaction Edit/Delete
export const editStockTransaction = (data) => callAPI('stock-transaction:edit', data)
export const deleteStockTransaction = (transactionId) => callAPI('stock-transaction:delete', { transactionId })

// Bulk Data (for cache refresh)
export const getAllMFHoldings = () => callAPI('mf-holdings:list')
export const getAllMFTransactions = () => callAPI('mf-transactions:list')
export const getAllStockHoldings = () => callAPI('stock-holdings:list-all')
export const getAllStockTransactions = () => callAPI('stock-transactions:list-all')

// Reminders
export const getReminders = () => callAPI('reminders:list')
export const createReminder = (data) => callAPI('reminder:create', data)
export const updateReminder = (data) => callAPI('reminder:update', data)
export const deleteReminder = (reminderId) => callAPI('reminder:delete', { reminderId })

// Health Check
export const getHealthCheckStatus = () => callAPI('healthcheck:status')
export const saveHealthCheck = (answers) => callAPI('healthcheck:save', answers)
export const getHealthCheckAnswers = () => callAPI('healthcheck:get')

// Settings
export const getSettings = () => callAPI('settings:list')
// Monthly retirement income (gas-webapp/IncomePlan.js)
export const applyIncome = () => callAPI('income:apply')
export const markRefillDone = (data) => callAPI('income:refill-done', data)
export const saveSettings = (data) => callAPI('settings:update', data)
export const saveFoundUs = (data) => callAPI('survey:found-us', data)
export const sendFeedback = (data) => callAPI('feedback:send', data)
export const saveRating = (data) => callAPI('rating:save', data)
export const skipRating = () => callAPI('rating:skip')
export const checkinDone = (answer) => callAPI('checkin:done', { answer })

// Master Data Refresh
export const refreshMasterData = () => callAPI('data:refresh-master')
export const checkDataFreshness = () => callAPI('data:check-freshness')
// Background safety net: refreshes NAV/master data only if the master DB is newer than this user's copy
export const syncMasterIfStale = () => callAPI('data:sync-if-stale')
// Are this user's daily update + email jobs switched on? { sync, email, emailConfigured, reminders } or { unknown }
export const getDailyJobsStatus = () => callAPI('triggers:status')

// Notifications on the phone, also when the app is closed (gas-webapp Push.js): see utils/push.js
export const getPushKey = () => callAPI('push:key')
export const pushOn = (device) => callAPI('push:on', device)
export const pushOff = (which) => callAPI('push:off', which)
export const pushTest = () => callAPI('push:test', {})
// Ask AI with Google's Gemini (gas-webapp AskAI.js): the person's own key stays on the server; a question goes there in codes (utils/askAI.js)
export const askStatus = () => callAPI('ask:status')
export const askKey = (key) => callAPI('ask:key', key ? { key } : {})   // saves and tests a new key, or tests the saved one
export const askForget = () => callAPI('ask:forget')
export const askSay = (x) => callAPI('ask:say', x)
// Actual spending (Income & expenses): entries of bank and card statements, and cash added by hand
export const getSpending = (from) => callAPI('spending:list', from ? { from } : {})
export const addSpending = (data) => callAPI('spending:add', data)
export const editSpending = (data) => callAPI('spending:edit', data)
export const deleteSpending = (data) => callAPI('spending:delete', data)
export const sheetCheck = (id) => callAPI('sheet:check', { id }, true, true)   // what is in a copy of the family's sheet
export const sheetUse = (id) => callAPI('sheet:use', { id }, true, true)       // go on with that one from now on
export const pushStart = () => callAPI('push:start')   // keeps today's NAVs, so tomorrow's news has something to compare with

// Email Reports
export const sendDashboardEmail = () => callAPI('email:send-report-now')
export const sendDashboardPDF = (pdfBase64, fileName) => callAPI('email:send-dashboard-pdf', { pdfBase64, fileName })

// Diagnostics (for testing in browser console)
export const checkTriggers = () => callAPI('test:triggers')
export const runDiagnostics = () => callAPI('test:diagnose')

// Expose callAPI on window for browser console debugging
if (typeof window !== 'undefined') {
  window._cf = { callAPI, checkTriggers: () => callAPI('test:triggers'), diagnose: () => callAPI('test:diagnose') }
}

// Market Data
export const getMarketData = () => callAPI('data:market')

// Hidden admin page: private paper-trading book
export const getPaperBook = () => callAPI('admin:paper-book')
export const getPaperLive = (symbols) => callAPI('admin:paper-live', { symbols })
export const getFoundUsStats = () => callAPI('admin:found-us')
export const getFeedbackAdmin = () => callAPI('admin:feedback')
export const getUsersAdmin = () => callAPI('admin:users')
export const getResearchViewers = () => callAPI('admin:research-viewers')
export const setResearchViewers = (emails) => callAPI('admin:research-viewers', { set: emails })

// Statement import (beta, only for accounts in the server's IMPORT_BETA_EMAILS list)
export const importEnabled = () => callAPI('import:enabled')
export const importPreview = (statement, mapping) => callAPI('import:preview', { statement, mapping })
export const importSave = (statement, mapping, token, accounts) => callAPI('import:save', { statement, mapping, token, accounts })
  .then((r) => { track('cams_import'); return r })
export const importStatus = () => callAPI('import:status')
export const importUndo = (importId) => callAPI('import:undo', { importId })
export const importMoveFund = (fromPortfolioId, toPortfolioId, code, folio) => callAPI('import:move-fund', { fromPortfolioId, toPortfolioId, code, folio })

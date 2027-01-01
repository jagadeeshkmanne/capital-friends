import { useState, useEffect, lazy, Suspense } from 'react'
import { useIsPhone } from '../components/native'
const SettingsPhone = lazy(() => import('./SettingsPhone'))
import { useNavigate, useParams, Navigate } from 'react-router-dom'
import { Moon, Sun, Mail, BellRing, ChevronDown, ChevronRight, RefreshCw, Database, User, LogOut, Zap, EyeOff, Eye, CloudDownload, Instagram, Send, Palette, FileUp, ExternalLink } from 'lucide-react'
import SettingsTabs, { SETTINGS_TABS } from './SettingsTabs'
import { openGetHelp } from '../components/getHelpLinks'
import { useTheme } from '../context/ThemeContext'
import { useData } from '../context/DataContext'
import { useAuth } from '../context/AuthContext'
import { useMask } from '../context/MaskContext'
import { useToast } from '../context/ToastContext'
import * as api from '../services/api'
import SheetBackup from '../components/SheetBackup'
import { clearStocksCache } from '../components/forms/StockSearchInput'
import { suggestCasDay } from '../utils/incomePlan'
import PushCard from '../components/PushCard'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Settings, in four tabs (SettingsTabs): Account, Data & sync, Email reports, Alerts. /settings opens Account.
export default function SettingsPage() {
  // phones: Android-style settings screen
  const phone = useIsPhone()
  const { tab = 'account' } = useParams()
  if (!SETTINGS_TABS.some(([k]) => k === tab)) return <Navigate to="/settings/account" replace />
  return phone ? <Suspense fallback={null}><SettingsPhone tab={tab} /></Suspense> : <SettingsDesktop tab={tab} />
}

function SettingsDesktop({ tab }) {
  const navigate = useNavigate()
  const { theme, toggle } = useTheme()
  const { members, settings, updateSettings, updateMember, healthCheckCompleted, healthCheckSkipped, refreshData, isRefreshing, refreshSettings } = useData()
  // Daily updates: show whether they are on (the Turn on window installs them; check again when you come back)
  const [daily, setDaily] = useState(null) // null = checking, true / false
  const [jobs, setJobs] = useState(null)   // {sync, email, emailConfigured, reminders, lastEmail}
  const [installLink, setInstallLink] = useState(null) // shown when the browser blocked the install window
  useEffect(() => {
    let alive = true
    const check = () => api.getDailyJobsStatus().then((r) => { if (alive) { setDaily(r && !r.unknown ? !!r.sync : null); setJobs(r && !r.unknown ? r : null) } }).catch(() => { if (alive) setDaily(null) })
    check()
    window.addEventListener('focus', check)
    return () => { alive = false; window.removeEventListener('focus', check) }
  }, [])
  const { user, signOut } = useAuth()
  const { masked, toggleMask, mv } = useMask()
  const { showToast } = useToast()

  const activeMembers = (members || []).filter((m) => m.status === 'Active')   // members is null until the family's data has loaded

  // Local form state (synced from backend settings)
  const [emailFreq, setEmailFreq] = useState('Daily')
  const [emailHour, setEmailHour] = useState('09')
  const [emailDay, setEmailDay] = useState('Monday')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Send email now
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState(null) // 'sent' | 'error'

  // Data refresh state
  const [refreshing, setRefreshing] = useState(false)
  const [refreshResult, setRefreshResult] = useState(null)

  // Statement import (beta): the entry is shown only to accounts the server has switched on
  const [importBeta, setImportBeta] = useState(false)
  useEffect(() => {
    let alive = true
    api.importEnabled().then((r) => { if (alive) setImportBeta(!!r?.enabled) }).catch(() => {})
    return () => { alive = false }
  }, [])

  // Sync local state from backend settings when they load
  useEffect(() => {
    if (!settings || !Object.keys(settings).length) return
    if (settings.EmailFrequency) setEmailFreq(settings.EmailFrequency)
    if (settings.EmailHour != null) setEmailHour(String(settings.EmailHour).padStart(2, '0'))
    if (settings.EmailDayOfWeek != null) setEmailDay(DAY_NAMES[Number(settings.EmailDayOfWeek)] || 'Monday')
  }, [settings])

  async function handleSave() {
    setSaving(true)
    setSaved(false)
    try {
      const dayIndex = DAY_NAMES.indexOf(emailDay)
      await updateSettings({
        EmailFrequency: emailFreq === 'None' ? 'None' : emailFreq,
        EmailConfigured: emailFreq === 'None' ? 'FALSE' : 'TRUE',
        EmailHour: String(parseInt(emailHour, 10)),
        EmailMinute: '0',
        EmailDayOfWeek: String(dayIndex >= 0 ? dayIndex : 1),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      showToast(err.message || 'Failed to save', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleRefresh() {
    setRefreshing(true)
    setRefreshResult(null)
    try {
      const result = await api.refreshMasterData()
      clearStocksCache() // stock search and import pick up the refreshed list (new stocks and ETFs)
      setRefreshResult(result)
      // the sheet now has today's NAVs: load the funds again so the app shows them (and "Last" updates)
      await Promise.all([refreshData(true), refreshSettings?.()])
    } catch (err) {
      setRefreshResult({ error: err.message })
    } finally {
      setRefreshing(false)
    }
  }

  function formatLastSync(ts) {
    if (!ts) return 'Never'
    try {
      const d = new Date(ts)
      if (isNaN(d.getTime())) return 'Unknown'
      const now = Date.now()
      const mins = Math.floor((now - d.getTime()) / (1000 * 60))
      if (mins < 1) return 'Just now'
      if (mins < 60) return mins + ' min ago'
      const hrs = Math.floor(mins / 60)
      if (hrs < 24) return hrs + 'h ago'
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    } catch {
      return 'Unknown'
    }
  }

  return (
    <div className="ac-page" style={{ maxWidth: 720 }}>
      <SettingsTabs tab={tab} />
      {tab === 'account' && <div className="space-y-4">
      {/* Account */}
      <Card>
        <CardHeader icon={<User size={14} />} title="Account" />
        <div className="px-4 py-4 space-y-3">
          <Row label="Signed in as">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[200px]">{mv(user?.email, 'email') || '—'}</p>
          </Row>
          <Row label="Name">
            <p className="text-xs font-semibold text-[var(--text-primary)]">{user?.name || '—'}</p>
          </Row>
          {user?.sheetId && (
            <Row label="Your Google Sheet">
              <a href={`https://docs.google.com/spreadsheets/d/${user.sheetId}/edit`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:underline">Open in Google Sheets <ExternalLink size={11} /></a>
            </Row>
          )}
          <div className="pt-1">
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-500 border border-red-200 dark:border-red-800/40 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              <LogOut size={12} />
              Sign Out
            </button>
          </div>
        </div>
      </Card>

      {/* Preferences — privacy (the app is dark only) */}
      <Card>
        <CardHeader icon={<Palette size={14} />} title="Preferences" />
        <div className="px-4 py-4 space-y-3">
          <Row label="Mask sensitive data">
            <button
              onClick={toggleMask}
              className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${masked ? 'bg-amber-500' : 'bg-[var(--bg-inset)] border border-[var(--border)]'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${masked ? 'left-[18px] bg-white' : 'left-0.5 bg-[var(--text-dim)]'}`} />
            </button>
          </Row>
          <p className="text-xs text-[var(--text-dim)]">
            Hides PAN, Aadhaar, mobile, email & account numbers. Use the {masked ? <EyeOff size={10} className="inline text-amber-400" /> : <Eye size={10} className="inline" />} icon in the header to quickly toggle.
          </p>
          {masked && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <EyeOff size={13} className="text-amber-400 shrink-0" />
              <p className="text-xs text-amber-400 font-medium">Data masking active — safe for screen sharing</p>
            </div>
          )}
        </div>
      </Card>

      {/* Financial Health Check */}
      <button onClick={() => navigate('/health-check')}
              className="w-full text-left bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden hover:bg-[var(--bg-hover)] transition-colors">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-amber-500/15">
            <Zap size={15} className="text-amber-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Financial Health Check</p>
            <p className="text-xs text-[var(--text-dim)]">
              {healthCheckCompleted && !healthCheckSkipped ? 'Update your answers any time' : 'Take the health check questionnaire'}
            </p>
          </div>
          {healthCheckCompleted && !healthCheckSkipped && <span className="text-xs font-bold text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-500/10 shrink-0">Done</span>}
          <ChevronRight size={14} className="text-[var(--text-dim)] shrink-0" />
        </div>
      </button>

      {/* Support Developer */}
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

      </div>}
      {tab === 'data' && <div className="space-y-4">
      {/* Data & Sync */}
      <Card>
        <CardHeader icon={<Database size={14} />} title="Data & Sync" />
        <div className="px-4 py-4 space-y-4">
          {/* Sync App Data */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">Sync App Data</p>
              <p className="text-xs text-[var(--text-dim)] mt-0.5">Re-fetch all data from your Google Sheet</p>
            </div>
            <button
              onClick={() => refreshData(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              <CloudDownload size={12} className={isRefreshing ? 'animate-pulse' : ''} />
              {isRefreshing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>

          <div className="border-t border-[var(--border-light)]" />

          {/* Refresh Market Data */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">Refresh Market Data</p>
                <p className="text-xs text-[var(--text-dim)] mt-0.5">Update MF NAVs, all-time highs, stock prices and the stock & ETF list</p>
              </div>
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
                {refreshing ? 'Refreshing...' : 'Refresh Now'}
              </button>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--text-dim)]">
              <span>Last: <span className="font-medium text-[var(--text-muted)]">{formatLastSync(settings?.masterDataLastSync)}</span></span>
              {settings?._stale && (
                <span className="font-bold text-amber-600 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-xs">STALE</span>
              )}
              {settings?._navDataDate && (
                <span>NAV: <span className="font-medium text-[var(--text-muted)]">{settings?._navDataDate}</span></span>
              )}
            </div>
          </div>
          {refreshResult && (
            <div className={`text-xs px-3 py-2 rounded-lg ${refreshResult.error ? 'bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400' : 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400'}`}>
              {refreshResult.error
                ? 'Failed: ' + refreshResult.error
                : `Done — MF: ${refreshResult.mf?.count || 0} | ATH: ${refreshResult.ath?.count || 0} | Stocks: ${refreshResult.stocks?.count || 0} (${refreshResult.duration})`
              }
            </div>
          )}

          <div className="h-px bg-[var(--border-light)] w-full my-4"></div>

          {/* Background jobs: price sync, family email, reminders (installed by Google's one-time window) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">Daily updates
                  {daily === true && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">ON</span>}
                  {daily === false && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">OFF</span>}
                </p>
                <p className="text-xs text-[var(--text-dim)] mt-0.5">Updates your fund prices and sends your summary email every day, even when the app is closed</p>
              </div>
              <button
                onClick={() => { const w = api.installUserTriggers(); setInstallLink(w ? null : api.triggerInstallUrl()) }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bg-card)] border border-[var(--border-light)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 whitespace-nowrap"
              >
                {daily ? 'Turn on again' : 'Turn on'}
              </button>
            </div>
            {installLink && (
              <p className="text-xs text-amber-400">Your browser blocked the window. <a href={installLink} target="_blank" rel="noopener" className="underline font-semibold">Open it here</a>, sign in as {user?.email}, then come back.</p>
            )}
            {jobs && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                {[['Price updates', jobs.sync, '3 times a day'],
                  ['Family email', jobs.email, jobs.emailConfigured ? 'at the time below' : 'off in Email reports'],
                  ['Reminders', jobs.reminders, 'SIPs, premiums, FDs']].map(([l, on, sub]) => (
                  <div key={l} className="flex items-center gap-2 rounded-lg border border-[var(--border-light)] px-2.5 py-1.5">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${on ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    <div className="min-w-0"><p className="text-xs font-semibold text-[var(--text-primary)]">{l} <span className={on ? 'text-emerald-400' : 'text-amber-400'}>{on ? 'on' : 'off'}</span></p><p className="text-[11px] text-[var(--text-dim)] truncate">{sub}</p></div>
                  </div>
                ))}
              </div>
            )}
            {jobs && (
              <button onClick={() => { setJobs(null); api.getDailyJobsStatus().then((r) => { setDaily(r && !r.unknown ? !!r.sync : null); setJobs(r && !r.unknown ? r : null) }).catch(() => setDaily(null)) }}
                className="text-[11px] font-semibold text-[var(--text-dim)] hover:text-[var(--text-primary)] underline">Check again</button>
            )}
            {jobs?.lastSync && (
              <p className={`text-xs ${jobs.lastSync.ok ? 'text-[var(--text-dim)]' : 'text-amber-400'}`}>
                Last background update: {new Date(jobs.lastSync.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                {jobs.lastSync.ok ? '' : ` · failed: ${jobs.lastSync.error || 'unknown error'}`}
              </p>
            )}
            {jobs && (jobs.stuck || jobs.emailStuck) && (
              <p className="text-xs text-amber-400">Google has not run your {jobs.stuck ? 'daily update' : 'family email'} for more than a day, although it is switched on. Press Turn on again: it re-asks Google for permission and reinstalls the jobs. If it keeps happening, email capital.friends.dev@gmail.com.</p>
            )}
            {jobs?.lastEmail && (
              <p className={`text-xs ${jobs.lastEmail.ok ? 'text-[var(--text-dim)]' : 'text-amber-400'}`}>
                Last scheduled email: {new Date(jobs.lastEmail.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                {jobs.lastEmail.ok ? ` · sent to ${jobs.lastEmail.sent} ${jobs.lastEmail.sent === 1 ? 'person' : 'people'}` : ` · failed: ${jobs.lastEmail.error || 'unknown error'}`}
              </p>
            )}
            {jobs && jobs.authorized === false && (
              <p className="text-xs text-amber-400">Google permission missing for the background jobs (one box was unticked at sign-in). <a href={jobs.authUrl || '#'} target="_blank" rel="noopener" className="underline font-semibold">Allow on Google</a>, tick every box, then press Turn on again.</p>
            )}
            {jobs && !jobs.sync && jobs.authorized !== false && (
              <p className="text-xs text-[var(--text-dim)]">Not turned on yet{jobs.account ? ` for ${jobs.account}` : ''}. Press Turn on: a small Google window opens; sign in there with the same account and keep it open until it says all three are on.</p>
            )}
            {jobs && jobs.sync && jobs.emailConfigured && !jobs.email && (
              <p className="text-xs text-amber-400">The email schedule is not installed. Press Turn on again and keep the window open until it says all three are on.</p>
            )}
          </div>

          {importBeta && (
            <>
              <div className="h-px bg-[var(--border-light)] w-full my-4"></div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Import statement <span className="text-[10px] font-semibold px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400">NEW</span></p>
                  <p className="text-xs text-[var(--text-dim)] mt-0.5">Bring all mutual fund transactions from a CAMS statement PDF</p>
                </div>
                <button
                  onClick={() => navigate('/import')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bg-card)] border border-[var(--border-light)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <FileUp size={12} /> Open
                </button>
              </div>
            </>
          )}
        </div>
      </Card>
      <SheetBackup />

      </div>}
      {tab === 'email' && <div className="space-y-4">
      {/* Email Reports */}
      <Card>
        <CardHeader icon={<Mail size={14} />} title="Email Reports" />
        <div className="px-4 py-4 space-y-3">
          {/* Schedule */}
          <Row label="Frequency">
            <Select value={emailFreq} onChange={setEmailFreq} options={['Daily', 'Weekly', 'Monthly', 'None']} />
          </Row>
          {emailFreq !== 'None' && (
            <Row label="Send time">
              <Select value={emailHour} onChange={setEmailHour} options={
                Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
              } suffix=":00" />
            </Row>
          )}
          {emailFreq === 'Weekly' && (
            <Row label="Day">
              <Select value={emailDay} onChange={setEmailDay} options={DAY_NAMES.slice(1).concat(DAY_NAMES[0])} />
            </Row>
          )}
          <p className="text-[11.5px] leading-snug text-[var(--text-dim)]">The Family Financial Blueprint: what the family has and where it is. Every three months, and when the plan changes, it brings the family safety plan as a PDF.</p>
          <div className="flex justify-end pt-1">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : saved ? 'Saved!' : 'Save'}
            </button>
          </div>

          {/* Member email toggles */}
          {activeMembers.length > 0 && (
            <div className="border-t border-[var(--border-light)] pt-3">
              <p className="text-xs text-[var(--text-dim)] mb-2">Send report to</p>
              <div className="space-y-2">
                {activeMembers.map((m) => (
                  <MemberEmailToggle key={m.memberId} member={m} onToggle={updateMember} />
                ))}
              </div>
            </div>
          )}
          {activeMembers.length === 0 && (
            <p className="text-xs text-[var(--text-dim)] pt-1">Add family members to configure email recipients.</p>
          )}

          {/* Send Now */}
          <div className="border-t border-[var(--border-light)] pt-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Send Report Now</p>
                <p className="text-xs text-[var(--text-dim)]">Send wealth report to all enabled members</p>
              </div>
              <button
                onClick={async () => {
                  setSendingEmail(true)
                  setEmailStatus(null)
                  try {
                    await api.sendDashboardEmail()
                    setEmailStatus('sent')
                    setTimeout(() => setEmailStatus(null), 5000)
                  } catch (e) {
                    setEmailStatus('error')
                    setTimeout(() => setEmailStatus(null), 5000)
                  } finally {
                    setSendingEmail(false)
                  }
                }}
                disabled={sendingEmail}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
                style={{
                  background: emailStatus === 'sent' ? 'rgba(16,185,129,0.1)' : emailStatus === 'error' ? 'rgba(248,113,113,0.1)' : 'rgba(139,92,246,0.1)',
                  color: emailStatus === 'sent' ? '#34d399' : emailStatus === 'error' ? '#f87171' : '#a78bfa',
                  border: `1px solid ${emailStatus === 'sent' ? 'rgba(16,185,129,0.2)' : emailStatus === 'error' ? 'rgba(248,113,113,0.2)' : 'rgba(139,92,246,0.2)'}`,
                }}
              >
                {sendingEmail ? <RefreshCw size={12} className="animate-spin" /> : <Send size={12} />}
                {sendingEmail ? 'Sending...' : emailStatus === 'sent' ? 'Sent!' : emailStatus === 'error' ? 'Failed' : 'Send Now'}
              </button>
            </div>
          </div>
        </div>
      </Card>

      </div>}
      {tab === 'alerts' && <div className="space-y-4">
      {/* Alerts & reminders: separate from the family report email */}
      <PushCard />
      <AlertsCard />

      </div>}
    </div>
  )
}

/* ── Reusable sub-components ── */

/** Alert emails, each with its own switch: retirement bucket / income actions, and the monthly CAS reminder. */
function AlertsCard() {
  const { settings, updateSettings, mfTransactions } = useData()
  const { showToast } = useToast()
  const sug = suggestCasDay(mfTransactions || [])
  const [buckets, setBuckets] = useState('ON')
  const [goalsAl, setGoalsAl] = useState('ON')
  const [to, setTo] = useState('self')
  const [cas, setCas] = useState('ON')
  const [casDay, setCasDay] = useState(String(sug.day))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!settings) return
    setBuckets(String(settings.AlertsBuckets || 'ON').toUpperCase())
    setGoalsAl(String(settings.AlertsGoals || 'ON').toUpperCase())
    setTo(settings.AlertsTo || 'self')
    setCas(String(settings.CasReminder || 'ON').toUpperCase())
    if (settings.CasReminderDay) setCasDay(String(settings.CasReminderDay))
  }, [settings])
  const save = async () => {
    setSaving(true)
    try {
      await updateSettings({ AlertsBuckets: buckets, AlertsGoals: goalsAl, AlertsTo: to, CasReminder: cas, CasReminderDay: String(casDay) })
      setSaved(true); setTimeout(() => setSaved(false), 2000)
    } catch (e) { showToast(e.message || 'Failed to save', 'error') } finally { setSaving(false) }
  }
  const Toggle = ({ on, set }) => (
    <button type="button" onClick={() => set(on === 'ON' ? 'OFF' : 'ON')} aria-pressed={on === 'ON'}
      className={`w-9 h-5 rounded-full relative transition-colors ${on === 'ON' ? 'bg-violet-600' : 'bg-[var(--border)]'}`}>
      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${on === 'ON' ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  )
  return (
    <Card>
      <CardHeader icon={<BellRing size={14} />} title="Alerts & Reminders" />
      <div className="px-4 py-4 space-y-4">
        <p className="text-xs text-[var(--text-dim)]">One Action required email, only when something needs doing and at most once a day: dates coming up or late, goal steps, these alerts and the checkup. One date gets 8 emails at most; the bell on the Reminders page switches off its emails. Turn a part off below. It needs Daily updates ON.</p>
        <div className="space-y-1">
          <Row label="Retirement & income alerts"><Toggle on={buckets} set={setBuckets} /></Row>
          <p className="text-[11px] text-[var(--text-dim)]">Bucket refill due, Income running low or short, FD matured, EPF, check your savings balance. Comes back every week, 4 times at most, until it's done.</p>
        </div>
        <div className="space-y-1">
          <Row label="Goal de-risk alerts"><Toggle on={goalsAl} set={setGoalsAl} /></Row>
          <p className="text-[11px] text-[var(--text-dim)]">When a goal within 5 years holds more than 20 points more equity than its glide path, or all goals together are 10 points off. Comes back every 14 days, 4 times at most, until it's back in line.</p>
        </div>
        <div className="space-y-1">
          <Row label="Monthly statements reminder"><Toggle on={cas} set={setCas} /></Row>
          {cas === 'ON' && (
            <Row label="Day of the month">
              <Select value={casDay} onChange={setCasDay} options={Array.from({ length: 28 }, (_, i) => String(i + 1))} />
            </Row>
          )}
          <p className="text-[11px] text-[var(--text-dim)]">The CAS of your mutual funds, and your bank and card statements if you import them. {sug.sipDays.length
            ? `Your SIPs run on the ${sug.sipDays.join(', ')}. Day ${sug.day} gives the statement time to include them.`
            : 'Pick a few days after your SIP dates, so the statement includes them.'}</p>
        </div>
        <Row label="Send alerts to">
          <Select value={to === 'all' ? 'Everyone on the report' : 'Only me'} onChange={(v) => setTo(v === 'Only me' ? 'self' : 'all')} options={['Only me', 'Everyone on the report']} />
        </Row>
        <div className="flex justify-end">
          <button onClick={save} disabled={saving} className="px-4 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors disabled:opacity-50">{saving ? 'Saving...' : saved ? 'Saved!' : 'Save'}</button>
        </div>
      </div>
    </Card>
  )
}

function Card({ children }) {
  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
      {children}
    </div>
  )
}

function CardHeader({ icon, title }) {
  return (
    <div className="px-4 py-2.5 border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
      <div className="flex items-center gap-2">
        <span className="text-[var(--text-muted)]">{icon}</span>
        <h3 className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">{title}</h3>
      </div>
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-xs text-[var(--text-dim)] shrink-0">{label}</p>
      {children}
    </div>
  )
}

function Select({ value, onChange, options, suffix }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none pl-3 pr-7 py-1.5 text-xs font-semibold bg-[var(--bg-inset)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-violet-500 cursor-pointer"
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}{suffix || ''}</option>
        ))}
      </select>
      <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-dim)] pointer-events-none" />
    </div>
  )
}

function MemberEmailToggle({ member, onToggle }) {
  const { mv } = useMask()
  const propOn = member.includeInEmailReports === 'Yes' || member.includeInEmailReports === true
  const [localOn, setLocalOn] = useState(propOn)
  const [toggling, setToggling] = useState(false)

  // Sync from props when member data refreshes
  useEffect(() => { setLocalOn(propOn) }, [propOn])

  async function handleToggle() {
    const newVal = !localOn
    setLocalOn(newVal) // Optimistic UI update
    setToggling(true)
    try {
      await onToggle(member.memberId, { ...member, includeInEmailReports: newVal ? 'Yes' : 'No' })
    } catch {
      setLocalOn(!newVal) // Revert on error
    } finally {
      setToggling(false)
    }
  }

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 rounded-full bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-violet-600">{member.memberName?.charAt(0)?.toUpperCase()}</span>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{mv(member.memberName, 'name')}</p>
          {member.email && <p className="text-xs text-[var(--text-dim)] truncate">{mv(member.email, 'email')}</p>}
        </div>
      </div>
      <button
        onClick={handleToggle}
        disabled={toggling}
        className={`relative w-9 h-5 rounded-full transition-colors shrink-0 disabled:opacity-50 ${localOn ? 'bg-violet-500' : 'bg-[var(--bg-inset)] border border-[var(--border)]'}`}
      >
        <span className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${localOn ? 'left-[18px] bg-white' : 'left-0.5 bg-[var(--text-dim)]'}`} />
      </button>
    </div>
  )
}

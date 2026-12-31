import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import * as api from '../services/api'
import { openFeedback } from './FeedbackForm'
import { popupOpen } from './FoundUsDialog'

// The app's own feedback question, asked by itself: "How is Capital Friends working for you?" (faces on top, then an
// optional problem / idea / comment, one screen: FeedbackForm). The server decides when (askCheckin in auth:me,
// gas-webapp/AppFeedback.js): 7 days after signing up, then every 30 days; "Not now" asks again 7 days later.
// After the welcome question is answered, and once the app has been calm (no pop-up open, tab visible) for 20 seconds.
const BUSY = /^\/(health-check|import|investments\/stocks\/import-trades|investments\/import-(statement|epf)|admin)/
const LOCAL_KEY = 'cf_feedback_asked'   // asked in this browser in the last 3 days: let the server's answer catch up
let asked = false                        // once per page load

export default function FeedbackAsk() {
  const { user } = useAuth()
  const { loading, healthCheckCompleted, settings, settingsAt, settling } = useData()
  const { pathname } = useLocation()
  const kind = user?.askCheckin || user?.askRating ? 'ask' : ''
  const ready = !!kind && !loading && healthCheckCompleted === true && settingsAt > 0 && !!settings?.FoundUsVia && !settling && !BUSY.test(pathname)

  useEffect(() => {
    if (!ready || asked) return
    try { if (Date.now() - Number(localStorage.getItem(LOCAL_KEY) || 0) < 3 * 86400000) return } catch { /* ignore */ }
    let calm = 0
    const t = setInterval(() => {
      if (document.hidden || popupOpen()) { calm = 0; return }
      calm += 1000
      if (calm < 20000 || asked) return
      clearInterval(t)
      asked = true
      try { localStorage.setItem(LOCAL_KEY, String(Date.now())) } catch { /* ignore */ }
      openFeedback('rate', { ask: true, onClose: (sent) => { api.checkinDone(sent ? 'ok' : 'later').catch(() => {}) } })
    }, 1000)
    return () => clearInterval(t)
  }, [ready, kind])

  return null
}

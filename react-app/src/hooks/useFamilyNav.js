// The Family NAV for its page and the small figure in the header: the funds' NAV histories (kept a day in this browser,
// utils/navHistory.js) and the server's stocks & gold rows, worked out once and shared by everything that shows it.
// The header shows the last result at once (kept in this browser) and works it out again in the background, at most
// every three hours.
import { useEffect, useSyncExternalStore } from 'react'
import { useData } from '../context/DataContext'
import * as api from '../services/api'
import { getNavHistories } from '../utils/navHistory'
import { buildFamilyNav } from '../utils/familyNav'

const KEY = 'cf_family_nav'   // { at, nav, d1, asOf }: the last result, for the header before anything loads
const FRESH = 3 * 3600e3
let state = { data: null, loading: false, error: null, at: 0, sig: '' }
const subs = new Set()
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
const getState = () => state
function put(p) { state = { ...state, ...p }; subs.forEach((f) => f()) }
// the last month of the line, for the header's small chart
const sparkOf = (d) => d.series.slice(-23).map((p) => Math.round(p.nav * 1000) / 1000)
function kept() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } }

let running = null
let retried = false   // one quiet retry a session when some funds' prices did not download
function load(mfTransactions, sig, force = false) {
  if (running) return running
  if (!force && state.sig === sig && state.data && Date.now() - state.at < FRESH) return Promise.resolve()
  put({ loading: true, error: null })
  running = (async () => {
    try {
      const codes = [...new Set((mfTransactions || []).map((t) => String(t.fundCode || '').trim()).filter(Boolean))]
      const [navMap, rows] = await Promise.all([getNavHistories(codes), api.getFamilyNav().catch(() => [])])
      const data = buildFamilyNav({ mfTransactions, navMap, rows: Array.isArray(rows) ? rows : [] })
      put({ data, loading: false, at: Date.now(), sig })
      // some funds' daily prices did not download (the free history service refuses bursts): try once more in a minute
      if (data?.missing?.length && !retried) { retried = true; setTimeout(() => { running = null; load(mfTransactions, sig, true) }, 60000) }
      try {
        if (data) localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), nav: data.last.nav, d1: data.prev ? data.last.nav / data.prev.nav - 1 : null, asOf: data.asOf, spark: sparkOf(data) }))
        else localStorage.removeItem(KEY)
      } catch { /* private mode: worked out again next time */ }
    } catch (e) {
      put({ loading: false, error: e?.message || 'Could not work out the Family NAV' })
    } finally { running = null }
  })()
  return running
}

/** { data, loading, error, summary: { nav, d1, asOf } | null, reload }. background: wait a few seconds after the page opens. */
export function useFamilyNav({ background = false } = {}) {
  const { mfTransactions } = useData()
  const snap = useSyncExternalStore(subscribe, getState)
  const sig = mfTransactions ? `${mfTransactions.length}:${mfTransactions[mfTransactions.length - 1]?.transactionId || ''}` : ''
  useEffect(() => {
    if (!mfTransactions) return undefined
    if (!background) { load(mfTransactions, sig); return undefined }
    const t = setTimeout(() => load(mfTransactions, sig), 4000)
    return () => clearTimeout(t)
  }, [mfTransactions, sig, background])
  const d = snap.data
  const summary = d ? { nav: d.last.nav, d1: d.prev ? d.last.nav / d.prev.nav - 1 : null, asOf: d.asOf, spark: sparkOf(d) } : (mfTransactions && !mfTransactions.length ? null : kept())
  return { ...snap, summary, reload: () => load(mfTransactions, sig, true) }
}

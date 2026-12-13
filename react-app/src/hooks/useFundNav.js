// The mutual fund NAV (Mutual Funds → Insights → NAV): the family's mutual funds followed like one fund, worked out in
// this browser from the CAMS transactions and each fund's daily NAV (utils/navHistory.js, kept a day in this browser).
// Worked out once and shared, again when the transactions change, and otherwise at most every three hours.
// (It used to follow stocks, gold, FDs and EPF too; their values are typed in or recorded once a day, so growth and new
// money could not be told apart reliably. Mutual funds have every transaction with its date, so this part is exact.)
import { useEffect, useSyncExternalStore } from 'react'
import { useData } from '../context/DataContext'
import { getNavHistories } from '../utils/navHistory'
import { buildFamilyNav } from '../utils/familyNav'

try { localStorage.removeItem('cf_family_nav') } catch { /* the old header figure: no longer shown */ }

const FRESH = 3 * 3600e3
let state = { data: null, loading: false, error: null, at: 0, sig: '' }
const subs = new Set()
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
const getState = () => state
function put(p) { state = { ...state, ...p }; subs.forEach((f) => f()) }

let running = null
let retried = false   // one quiet retry a session when some funds' prices did not download
function load(mfTransactions, sig, force = false) {
  if (running) return running
  if (!force && state.sig === sig && state.data && Date.now() - state.at < FRESH) return Promise.resolve()
  put({ loading: true, error: null })
  running = (async () => {
    try {
      const codes = [...new Set((mfTransactions || []).map((t) => String(t.fundCode || '').trim()).filter(Boolean))]
      const navMap = await getNavHistories(codes)
      const data = buildFamilyNav({ mfTransactions, navMap, rows: [] })
      put({ data, loading: false, at: Date.now(), sig })
      // some funds' daily prices did not download (the free history service refuses bursts): try once more in a minute
      if (data?.missing?.length && !retried) { retried = true; setTimeout(() => { running = null; load(mfTransactions, sig, true) }, 60000) }
    } catch (e) {
      put({ loading: false, error: e?.message || 'Could not work out the NAV' })
    } finally { running = null }
  })()
  return running
}

/** { data, loading, error, at, reload } for the family's mutual funds. */
export function useFundNav() {
  const { mfTransactions } = useData()
  const snap = useSyncExternalStore(subscribe, getState)
  const sig = mfTransactions ? `${mfTransactions.length}:${mfTransactions[mfTransactions.length - 1]?.transactionId || ''}` : ''
  useEffect(() => { if (mfTransactions) load(mfTransactions, sig) }, [mfTransactions, sig])
  return { ...snap, reload: () => load(mfTransactions, sig, true) }
}

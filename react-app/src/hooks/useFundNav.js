// The mutual fund NAV: the family's mutual funds, or one portfolio's, followed like one fund (utils/familyNav.js). Worked
// out in this browser from the CAMS transactions and each fund's daily NAV (utils/navHistory.js, kept a day in this browser).
// The daily NAVs are loaded once for all the family's funds and shared: the whole family and each portfolio are worked
// out from the same copy. Each is worked out once and shared, again when the transactions change, and otherwise at most
// every three hours. The result is also kept in this browser's copy of the family's data (services/idb.js, wiped at sign
// out), so the next visit shows it at once and works it out again quietly behind it (once a day, or when the
// transactions change).
// (It used to follow stocks, gold, FDs and EPF too; their values are typed in or recorded once a day, so growth and new
// money could not be told apart reliably. Mutual funds have every transaction with its date, so this part is exact.)
import { useEffect, useSyncExternalStore } from 'react'
import { useData } from '../context/DataContext'
import { getNavHistories } from '../utils/navHistory'
import { buildFamilyNav } from '../utils/familyNav'
import * as idb from '../services/idb'

try { localStorage.removeItem('cf_family_nav') } catch { /* the old header figure: no longer shown */ }

const FRESH = 3 * 3600e3
const EMPTY = { data: null, loading: false, error: null, at: 0, sig: '' }
let scopes = {}   // 'all' or a portfolio id -> { data, loading, error, at, sig }
const subs = new Set()
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
function put(key, p) { scopes = { ...scopes, [key]: { ...(scopes[key] || EMPTY), ...p } }; subs.forEach((f) => f()) }

// the daily NAVs of every fund the family ever held, shared by every scope
let navs = { map: null, at: 0, sig: '', running: null }
function loadNavs(codes, force) {
  const sig = codes.join(',')
  if (navs.running) return navs.running
  if (!force && navs.map && navs.sig === sig && Date.now() - navs.at < FRESH) return Promise.resolve(navs.map)
  navs.running = getNavHistories(codes)
    .then((map) => { navs = { map, at: Date.now(), sig, running: null }; return map })
    .catch((e) => { navs.running = null; throw e })
  return navs.running
}

const today = () => new Date().toISOString().slice(0, 10)
const saved = (key) => idb.get('fundNav:' + key).catch(() => null)
const save = (key, rec) => { try { idb.put('fundNav:' + key, rec) } catch { /* not kept: worked out again next time */ } }

const running = {}
const lastArgs = {}   // what each scope was last worked out from: the quiet retry works them all out again
let retried = false   // one quiet retry a session when some funds' prices did not download
function load(key, mfTransactions, pid, sig, force = false) {
  lastArgs[key] = { mfTransactions, pid, sig }
  if (running[key]) return running[key]
  const cur = scopes[key]
  if (!force && cur && cur.sig === sig && cur.data && Date.now() - cur.at < FRESH) return Promise.resolve()
  put(key, { loading: true, error: null })
  running[key] = (async () => {
    try {
      // the last result kept in this browser: shown at once; worked out again only when it is from another day, the
      // transactions changed, or a fresh one was asked for
      if (!force && !scopes[key]?.data) {
        const rec = await saved(key)
        if (rec?.data?.series?.length && rec.sig === sig) {
          put(key, { data: rec.data, at: rec.at, sig })
          if (rec.day === today() && Date.now() - rec.at < FRESH) { put(key, { loading: false }); return }
          put(key, { loading: true })
        }
      }
      const codes = [...new Set((mfTransactions || []).map((t) => String(t.fundCode || '').trim()).filter(Boolean))].sort()
      const map = await loadNavs(codes, force)
      const tx = pid ? (mfTransactions || []).filter((t) => t.portfolioId === pid) : mfTransactions
      const data = buildFamilyNav({ mfTransactions: tx, navMap: map, rows: [] })
      put(key, { data, loading: false, at: Date.now(), sig })
      if (data) save(key, { sig, day: today(), at: Date.now(), data })
      // some funds' daily prices did not download: try once more in a minute, for every scope on screen so far
      if (data?.missing?.length && !retried) {
        retried = true
        setTimeout(() => {
          navs.at = 0
          Object.entries(lastArgs).forEach(([k, a]) => { delete running[k]; load(k, a.mfTransactions, a.pid, a.sig, true) })
        }, 60000)
      }
    } catch (e) {
      put(key, { loading: false, error: e?.message || 'Could not work out the NAV' })
    } finally { delete running[key] }
  })()
  return running[key]
}

/** { data, loading, error, at, reload }: the family's mutual funds, or one portfolio's (pid). */
export function useFundNav(pid = null) {
  const { mfTransactions } = useData()
  const key = pid || 'all'
  const snap = useSyncExternalStore(subscribe, () => scopes[key] || EMPTY)
  const sig = mfTransactions ? `${mfTransactions.length}:${mfTransactions[mfTransactions.length - 1]?.transactionId || ''}` : ''
  useEffect(() => { if (mfTransactions) load(key, mfTransactions, pid, sig) }, [mfTransactions, sig, key, pid])
  return { ...snap, reload: () => load(key, mfTransactions, pid, sig, true) }
}

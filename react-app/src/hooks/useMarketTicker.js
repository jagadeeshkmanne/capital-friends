import { useEffect, useState } from 'react'
import { MARKET_FEED_URL, parseMarketFeed, freshRows } from '../utils/marketFeed'

const KEY = 'cf_ticker_v1'
const EVERY = 5 * 60 * 1000

function readCache() {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && Array.isArray(c.rows) && c.at > 0 ? c : null } catch { return null }
}
function writeCache(rows) {
  try { localStorage.setItem(KEY, JSON.stringify({ rows, at: Date.now() })) } catch { /* private window: this visit only */ }
}

/**
 * The market strip's rows. The ones last seen show at once; fresh ones are read a moment after the page is up (never
 * before it), then every 5 minutes while the page is in view. A reply that fails or makes no sense changes nothing.
 */
export function useMarketTicker() {
  const [rows, setRows] = useState(() => freshRows(readCache()?.rows))
  useEffect(() => {
    let alive = true, first = 0, timer = 0, ctl = null
    const load = () => {
      if (document.visibilityState === 'hidden') return
      ctl?.abort()
      ctl = typeof AbortController === 'undefined' ? null : new AbortController()
      const mine = ctl
      const stop = setTimeout(() => mine?.abort(), 10000)
      fetch(MARKET_FEED_URL, { cache: 'no-store', signal: mine?.signal })
        .then((r) => (r.ok ? r.text() : ''))
        .then((t) => {
          const got = parseMarketFeed(t)
          if (!alive || !got.length) return
          writeCache(got)
          setRows(freshRows(got))
        })
        .catch(() => { /* offline, or the sheet did not answer: the strip keeps what it has */ })
        .finally(() => clearTimeout(stop))
    }
    const age = () => Date.now() - (readCache()?.at || 0)
    const wait = age() < EVERY ? EVERY - age() : 1200
    first = setTimeout(() => { load(); timer = setInterval(load, EVERY) }, wait)
    const seen = () => { if (document.visibilityState === 'visible' && age() >= EVERY) load() }
    document.addEventListener('visibilitychange', seen)
    return () => { alive = false; clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', seen); ctl?.abort() }
  }, [])
  return rows
}

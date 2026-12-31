// The 52-week and all-time highs of the stocks held, from Google Finance through our server (gas-webapp Stocks.js
// getStockHighs). Asked for only while Stocks is open, after the page has shown, and kept in this browser:
//   once a day, the price and the 52-week high of every stock, in one quick question;
//   once a month (and for a new stock), its all-time high: every price since 1995, which takes Google a while. In between,
//   a new 52-week high above it is the new all-time high.
import { useEffect, useMemo, useState } from 'react'
import { getStockHighs } from '../services/api'

const STORE = 'cf.stockhighs.v1', MONTH = 30 * 864e5, QUICK = 40, FULL = 8
const read = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {} } catch { return {} } }
const write = (by) => { try { localStorage.setItem(STORE, JSON.stringify(by)) } catch { /* shown for this visit only */ } }

/** a holding's symbol as Google Finance writes it: NSE:TCS, BOM:500325, NASDAQ:AAPL */
export const gfOf = (h) => {
  const s = String(h.gfSymbol || '').trim().toUpperCase()
  if (s) return s.replace(/^BSE:(?=\d{6}$)/, 'BOM:')
  const x = String(h.symbol || '').trim().toUpperCase()
  return x.includes(':') || !x ? x : `NSE:${x}`
}

// kept: { 'NSE:TCS': [when it was last asked, price, 52-week high, all-time high, when the all-time high was asked] }
const day = (t) => new Date(t).toDateString()
/** what to ask for now: quick (asked today already: nothing) and full (new, or its all-time high is a month old) */
export function whatToAsk(kept, symbols, now = Date.now()) {
  const quick = [], full = []
  for (const s of symbols) {
    const r = kept[s]
    if (r && day(r[0]) === day(now)) continue
    if (r && r[3] > 0 && now - (r[4] || r[0]) < MONTH) quick.push(s); else full.push(s)
  }
  return { quick, full }
}
/** a stock's row after a quick answer [price, 52-week high]; null when its past prices were changed (a split or a bonus
 *  takes the 52-week high down at once), so its all-time high has to be asked again */
export function afterQuick(row, got, now = Date.now()) {
  const [, , was, all, at] = row, high = Number(got?.[1]) || 0
  if (!(high > 0) || (was > 0 && high < was * 0.7)) return null
  return [now, got[0], high, Math.max(all, high), at || row[0]]
}

/** (holding) => [price, 52-week high, all-time high] or null, for the holdings given */
export function useStockHighs(holdings) {
  const [by, setBy] = useState(read)
  const want = useMemo(() => [...new Set((holdings || []).map(gfOf).filter(Boolean))].sort().join(','), [holdings])
  useEffect(() => {
    let on = true
    const save = (rows) => { const next = { ...read(), ...rows }; write(next); if (on) setBy(next) }
    ;(async () => {
      const { quick, full } = whatToAsk(read(), want.split(',').filter(Boolean))
      try {
        for (let i = 0; on && i < quick.length; i += QUICK) {
          const part = quick.slice(i, i + QUICK), got = await getStockHighs(part, true), kept = read(), rows = {}
          for (const s of part) if (Array.isArray(got?.[s])) { const r = afterQuick(kept[s], got[s]); if (r) rows[s] = r; else full.push(s) }
          save(rows)
        }
        for (let i = 0; on && i < full.length; i += FULL) {
          const part = full.slice(i, i + FULL), got = await getStockHighs(part), now = Date.now(), rows = {}
          for (const s of part) if (Array.isArray(got?.[s])) rows[s] = [now, ...got[s].slice(0, 3), now]
          save(rows)
        }
      } catch { /* the highs stay empty, or the last ones kept */ }
    })()
    return () => { on = false }
  }, [want])
  return useMemo(() => (h) => { const r = by[gfOf(h)]; return r ? r.slice(1, 4) : null }, [by])
}

// The 52-week and all-time highs of the stocks held, from Google Finance through our server (gas-webapp Stocks.js
// getStockHighs). Kept in this browser for 6 hours; older ones stay on the screen while the new ones come.
import { useEffect, useMemo, useState } from 'react'
import { getStockHighs } from '../services/api'

const STORE = 'cf.stockhighs.v1', KEEP = 6 * 3600e3, BATCH = 8
const read = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {} } catch { return {} } }
const write = (by) => { try { localStorage.setItem(STORE, JSON.stringify(by)) } catch { /* shown for this visit only */ } }

/** a holding's symbol as Google Finance writes it: NSE:TCS, BOM:500325, NASDAQ:AAPL */
export const gfOf = (h) => {
  const s = String(h.gfSymbol || '').trim().toUpperCase()
  if (s) return s.replace(/^BSE:(?=\d{6}$)/, 'BOM:')
  const x = String(h.symbol || '').trim().toUpperCase()
  return x.includes(':') || !x ? x : `NSE:${x}`
}

/** (holding) => [price, 52-week high, all-time high] or null, for the holdings given */
export function useStockHighs(holdings) {
  const [by, setBy] = useState(read)
  const want = useMemo(() => [...new Set((holdings || []).map(gfOf).filter(Boolean))].sort().join(','), [holdings])
  useEffect(() => {
    let on = true
    const kept = read()
    const todo = want.split(',').filter((s) => s && !(kept[s] && Date.now() - kept[s][0] < KEEP))
    ;(async () => {
      for (let i = 0; on && i < todo.length; i += BATCH) {
        const part = todo.slice(i, i + BATCH)
        let got = null
        try { got = await getStockHighs(part) } catch { return }   // the highs stay empty, or yesterday's
        const next = { ...read() }, at = Date.now()
        for (const s of part) if (Array.isArray(got?.[s])) next[s] = [at, ...got[s]]
        write(next)
        if (on) setBy(next)
      }
    })()
    return () => { on = false }
  }, [want])
  return useMemo(() => (h) => { const r = by[gfOf(h)]; return r ? r.slice(1) : null }, [by])
}

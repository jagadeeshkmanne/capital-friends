import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMarketTicker } from '../hooks/useMarketTicker'
import { tickerItems, feedNote } from '../utils/marketFeed'
import './market-ticker.css'

const SPEED = 42   // px a second: slow enough to read a price as it passes

/**
 * The slim market strip under the top bar: indexes, gold, silver and Bitcoin, moving right to left.
 * It shows only once prices are in hand and nothing waits for it. The move is a CSS transform (no script runs per
 * frame); it stops under the pointer, while a finger is on it, and for people who ask for less motion.
 */
export default function MarketTicker({ phone = false }) {
  const rows = useMarketTicker()
  const items = useMemo(() => tickerItems(rows), [rows])
  const view = useRef(null)
  const firstSet = useRef(null)
  const letGo = useRef(0)
  const [fit, setFit] = useState({ reps: 1, secs: 80 })
  const [held, setHeld] = useState(false)

  // how many copies fill the screen, and how long one pass takes at a steady speed
  useLayoutEffect(() => {
    const measure = () => {
      const w = firstSet.current?.offsetWidth || 0
      const v = view.current?.clientWidth || 0
      if (!w || !v) return
      const reps = Math.max(1, Math.ceil(v / w))
      const secs = Math.max(20, Math.round((w * reps) / SPEED / 4) * 4)   // steps of 4 s: a digit more or less does not restart it
      setFit((f) => (f.reps === reps && f.secs === secs ? f : { reps, secs }))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [items])
  useEffect(() => () => clearTimeout(letGo.current), [])

  if (!items.length) return null
  const hold = () => { clearTimeout(letGo.current); setHeld(true) }
  const release = () => { clearTimeout(letGo.current); letGo.current = setTimeout(() => setHeld(false), 1500) }
  const note = feedNote()
  return (
    <div className={`mkt${phone ? ' mkt-phone' : ''}${held ? ' held' : ''}`} role="group" aria-label={`Market prices. ${note}.`}
      onPointerDown={hold} onPointerUp={release} onPointerCancel={release} onPointerLeave={release}>
      <div className="mkt-view" ref={view}>
        <div className="mkt-track" style={{ animationDuration: `${fit.secs}s` }}>
          {Array.from({ length: fit.reps * 2 }, (_, i) => (
            <ul key={i} className="mkt-set" ref={i === 0 ? firstSet : undefined} aria-hidden={i > 0 ? true : undefined}>
              {items.map((it) => (
                <li key={it.key} className="mkt-i">
                  <span className="mkt-n">{it.name}</span>
                  <span className="mkt-p">{it.price}</span>
                  {it.change && <span className={`mkt-c ${it.dir}`}>{it.change}</span>}
                </li>
              ))}
              <li className="mkt-i mkt-note">{note}</li>
            </ul>
          ))}
        </div>
      </div>
    </div>
  )
}

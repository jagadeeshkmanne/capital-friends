// NPS Trust's scheme list with today's prices (utils/nps.js), read once a session and only by the pages that need it.
import { useEffect, useState } from 'react'
import * as api from '../services/api'
import { npsRows } from '../utils/nps'

const KEY = 'cf.nps.v1', KEEP = 6 * 3600e3
let mem = null
const saved = () => { try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return s && Date.now() - s.at < KEEP ? s.answer : null } catch { return null } }

/** { rows, failed }: rows is null while it loads (or when this server does not have the list yet) */
export function useNps(on = true) {
  const [st, setSt] = useState(() => { if (!mem) { const a = saved(); if (a) mem = npsRows(a) } return { rows: mem, failed: false } })
  useEffect(() => {
    if (!on || mem) return undefined
    let alive = true
    api.getNpsSchemes().then((a) => {
      if (!a?.list?.length) throw new Error('empty')
      mem = npsRows(a)
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), answer: a })) } catch { /* not kept */ }
      if (alive) setSt({ rows: mem, failed: false })
    }).catch(() => { if (alive) setSt({ rows: null, failed: true }) })
    return () => { alive = false }
  }, [on])
  return st
}

// The gain the family can still take free of tax this financial year (utils/taxHarvest.js), for Home and the reminder. It is
// kept in the setting TaxLeft, { gain, to }, so that the daily email knows it too: saved only when it changed by ₹20,000.
import { useEffect, useMemo, useRef, useState } from 'react'
import { inSaved } from '../services/api'
import { useData } from '../context/DataContext'
import { readTax, TAX_KEY } from '../utils/autoReminders'
import { totalOf, yearOf } from '../utils/taxHarvest'
import { useTaxHarvest } from './useTaxHarvest'

// the year's last working day: a sale on a weekend counts for the next one
const lastDay = (d) => { const x = new Date(d); while (x.getDay() % 6 === 0) x.setDate(x.getDate() - 1); return x }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, STEP = 20000

/** { gain, later, to, name, show, soon } for the person picked on top; show: in the last three months of the year, with enough to take; soon: in March */
export function useTaxLeft() {
  const [season] = useState(() => yearOf(new Date()).days <= 90)   // before January only what is known already is used, without asking for more
  const { settings, updateSettings } = useData(), { ready, known, year, total, everyone } = useTaxHarvest(season), busy = useRef(false)
  const all = useMemo(() => Math.floor(totalOf(everyone).gain / 1000) * 1000, [everyone]), to = iso(lastDay(year.to)), was = readTax(settings)
  const stale = ready && known && !!settings && (was.to !== to ? all >= STEP : Math.abs((was.gain || 0) - all) >= STEP)
  useEffect(() => {
    if (!stale || busy.current) return undefined
    const t = setTimeout(() => { if (inSaved()) return; busy.current = true; updateSettings({ [TAX_KEY]: JSON.stringify({ gain: all, to }) }).catch(() => {}).finally(() => { busy.current = false }) }, 6000)
    return () => clearTimeout(t)
  }, [stale, all, to, updateSettings])
  return useMemo(() => ({ gain: total.gain, later: total.later, to: year.to, name: year.name, show: ready && known && year.days <= 90 && total.gain >= STEP, soon: year.days <= 31 }), [ready, known, year, total])
}

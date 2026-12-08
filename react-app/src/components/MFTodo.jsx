import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, PieChart, X, Check, ExternalLink, ChevronRight, Pencil } from 'lucide-react'
import Modal from './Modal'
import FundAllocationForm from './forms/FundAllocationForm'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { splitFundName } from '../data/familyData'
import { supersededCount } from '../utils/publishedHoldings'
import { importStatus } from '../services/api'

// Mutual Funds reminders (laptop: one card with a row each on the Mutual Funds page; phone: two rows on top of the list):
//  1. import the newest CAMS statement again: once a month, a week after a SIP instalment should have come (units are
//     allotted 1-3 working days after the SIP date; a week covers weekends and holidays), until that instalment is in
//     the app. Without SIPs: 30 days after the last import (new switches, sales)
//  2. funds whose breakdown (equity / debt / gold split, market cap, India / global) is not added yet, so the
//     asset allocation is only a guess from the fund's name, or was last updated 1.5 months ago or more (funds change
//     what they hold every month). The list (FundBreakdownDialog) shows every fund with
//     its state, the Morningstar steps and Add / Edit.
// "Later" hides a reminder for a week on this device. The list also opens from the "No breakdown" tags on All Funds
// and the net worth box (/investments/mutual-funds?breakdown=1).

const DAY = 86400000
const DUE_DAYS = 30, LATER_DAYS = 7, READY_DAYS = 7, STALE_DAYS = 45
const LAST_KEY = 'cf_last_import'   // { at: date of the last import, checked: when the server was last asked }
const SNOOZE = { import: 'cf_import_due_snooze', breakdown: 'cf_breakdown_snooze' }

const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const readJSON = (k) => { try { return JSON.parse(read(k) || 'null') } catch { return null } }
const snoozed = (which) => Number(read(SNOOZE[which])) > Date.now()
const snooze = (which) => write(SNOOZE[which], String(Date.now() + LATER_DAYS * DAY))

/** The import page calls this after a successful import, so the reminder goes away at once. */
export function markImported() { write(LAST_KEY, JSON.stringify({ at: new Date().toISOString(), checked: Date.now() })) }

const hasSplit = (a) => !!a?.assetAllocation && Object.values(a.assetAllocation).some((v) => Number(v) > 0)

/** Every fund held (units > 0) in these holdings, with whether its breakdown has been added, when it was last
 *  updated, and whether that was 1.5 months ago or more (stale: worth checking again). */
export function useFundBreakdown(holdings) {
  const { assetAllocations } = useData()
  return useMemo(() => {
    const byCode = new Map((assetAllocations || []).filter(hasSplit).map((a) => [String(a.fundCode), a]))
    const done = new Set(byCode.keys())
    const now = Date.now()
    const map = new Map()
    ;(holdings || []).forEach((h) => {
      const code = String(h.fundCode || h.schemeCode || '')
      if (!code || !(Number(h.units) > 0) || map.has(code)) return
      const a = byCode.get(code)
      const up = a?.updatedAt ? new Date(a.updatedAt) : null
      const updatedAt = up && !Number.isNaN(up.getTime()) ? up : null
      const source = a?.source === 'api' ? 'api' : a ? 'manual' : ''
      map.set(code, {
        fundCode: code, fundName: h.fundName || '', done: !!a, source, asOf: a?.asOf || '', fundHouse: a?.fundHouse || '', updatedAt,
        // only a split the family typed in goes stale; one from the open data is replaced every month on its own
        stale: !!(a && source === 'manual' && updatedAt && now - updatedAt.getTime() >= STALE_DAYS * DAY),
      })
    })
    const funds = [...map.values()].sort((a, b) => a.fundName.localeCompare(b.fundName))
    return { funds, missing: funds.filter((f) => !f.done), stale: funds.filter((f) => f.stale), done }
  }, [holdings, assetAllocations])
}

/** When the last CAMS import was (null: never, or unknown). Asks the server at most once a day on each device. */
function useLastImport(imported) {
  const [at, setAt] = useState(() => readJSON(LAST_KEY)?.at || null)
  useEffect(() => {
    if (!imported) return undefined
    const cached = readJSON(LAST_KEY)
    if (cached && Date.now() - (Number(cached.checked) || 0) < DAY) { setAt(cached.at || null); return undefined }
    let on = true
    importStatus().then((s) => {
      // 'yyyy-MM-dd HH:mm:ss' (the sheet's time zone): the newest import that is in the data now
      const last = (s?.history || []).filter((h) => h.status === 'DONE').map((h) => String(h.started || '').trim().replace(' ', 'T')).filter(Boolean).sort().pop() || null
      write(LAST_KEY, JSON.stringify({ at: last, checked: Date.now() }))
      if (on) setAt(last)
    }).catch(() => { /* the server could not say: no reminder */ })
    return () => { on = false }
  }, [imported])
  const d = at ? new Date(at) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}

// a date in the app's formats (dd/MM/yyyy from the sheet, or ISO)
function toDate(v) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || ''))
  const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(v)
  return v && !Number.isNaN(d.getTime()) ? d : null
}
// the same day next month (the 31st becomes the month's last day)
const nextMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()))

const STOPPED_DAYS = 45   // no SIP instalment in the 45 days before the data's date: that SIP has stopped

/** SIP instalments that should be in the statement by now but are not in the app. `asOf` is the date the data is
 *  complete to (the last import; if unknown, the newest transaction). A fund's SIP instalments are its purchases typed
 *  SIP (the import marks them from the statement); a fund with an ongoing SIP amount but no SIP-typed purchase uses its
 *  purchases. A SIP is running if its last instalment is within 45 days before asOf (the type alone cannot tell a
 *  stopped SIP). For each running SIP: the first instalment after asOf (same day of the month), once a week has passed
 *  since that date. Returns the running SIPs' count and the missing instalments, oldest first. */
export function sipsDue(transactions, holdings, asOf, now = Date.now()) {
  const isBuy = (t) => t.type === 'BUY' && !/^(SWITCH|DIVIDEND)$/i.test(String(t.transactionType || ''))
  const isSip = (t) => t.type === 'BUY' && /SIP/i.test(String(t.transactionType || ''))
  const newest = (list) => list.map((t) => toDate(t.date)).filter(Boolean).sort((x, y) => y - x)[0] || null
  const upTo = asOf || newest(transactions || [])
  const out = []
  let running = 0
  if (!upTo) return { running, due: out }
  const seen = new Set()
  ;(holdings || []).forEach((h) => {
    if (!(Number(h.units) > 0)) return
    const code = String(h.fundCode || h.schemeCode || '')
    const key = `${h.portfolioId}::${code}`
    if (seen.has(key)) return
    seen.add(key)
    const mine = (transactions || []).filter((t) => t.portfolioId === h.portfolioId && String(t.fundCode || '') === code)
    const sips = mine.filter(isSip)
    const list = sips.length ? sips : Number(h.ongoingSIP) > 0 ? mine.filter(isBuy) : []
    const last = newest(list)
    if (!last || upTo - last > STOPPED_DAYS * DAY) return
    running += 1
    let next = nextMonth(last)
    while (next <= upTo) next = nextMonth(next)
    if (now - next.getTime() >= READY_DAYS * DAY) out.push({ fundName: h.fundName || '', date: next })
  })
  return { running, due: out.sort((x, y) => x.date - y.date) }
}

/** Reminder 1: imported before, and a running SIP's instalment should be in the statement but is not in the app (with
 *  no running SIPs: the last import is 30 days old or more). */
export function useImportDue(transactions, holdings) {
  const imported = useMemo(() => (transactions || []).some((t) => /^CAMS · folio/.test(String(t.notes || ''))), [transactions])
  const last = useLastImport(imported)
  const [later, setLater] = useState(() => snoozed('import'))
  const days = last ? Math.max(0, Math.floor((Date.now() - last.getTime()) / DAY)) : null
  const lastMs = last ? last.getTime() : null
  const { running, due: sips } = useMemo(() => sipsDue(transactions, holdings, lastMs ? new Date(lastMs) : null), [transactions, holdings, lastMs])
  return {
    due: imported && (running > 0 ? sips.length > 0 : days != null && days >= DUE_DAYS) && !later,
    last, days, sips,
    later: () => { snooze('import'); setLater(true) },
  }
}

// what the import reminder says: the missing SIPs, or how old the last import is
function importText(d) {
  const lastBit = d.last ? `Last import ${dayText(d.last)}` : ''
  if (d.sips?.length) {
    const n = d.sips.length, from = dayText(d.sips[0].date)
    return [`${n === 1 ? `Your ${splitFundName(d.sips[0].fundName).main} SIP of ${from} is` : `SIPs of ${n} funds since ${from} are`} in your CAMS statement by now, not in the app yet`, lastBit].filter(Boolean).join(' · ')
  }
  return [d.last ? `${lastBit}, ${ago(d.days)}` : '', 'new SIPs, switches and sales'].filter(Boolean).join(' · ')
}

/** Reminder 2: some funds have no breakdown yet, or theirs is 1.5 months old or more. */
export function useBreakdownTodo(missing, stale = []) {
  const [later, setLater] = useState(() => snoozed('breakdown'))
  return { show: (missing.length > 0 || stale.length > 0) && !later, later: () => { snooze('breakdown'); setLater(true) } }
}

// what the breakdown reminder says (missing ones first; old ones to check)
function breakdownText(missingCount, staleCount) {
  if (missingCount) {
    return {
      title: `${plural(missingCount, 'fund')} ${missingCount === 1 ? 'is' : 'are'} not in the open data yet${staleCount ? `, ${staleCount} to update` : ''}`,
      text: `Every other fund's split comes from the fund house's own monthly disclosure. ${missingCount === 1 ? 'This one is not covered' : 'These are not covered'} yet, so the app is guessing from the name. Copy the split from the fund's factsheet: about a minute.${staleCount ? ' The ones you typed in yourself are worth a look too.' : ''}`,
      action: 'Add breakdown',
    }
  }
  return {
    title: `${plural(staleCount, 'fund breakdown')} older than 1.5 months`,
    text: 'These are splits you typed in yourself, and funds change what they hold every month. The ones that come from the open data update on their own.',
    action: 'Update breakdown',
  }
}

export const monthText = (m) => {
  const p = String(m || '').match(/^(\d{4})-(\d{2})$/)
  if (!p) return String(m || '')
  return new Date(Number(p[1]), Number(p[2]) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}
export const dayText = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
const ago = (n) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

const BTN = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors'
const PRIMARY = `${BTN} bg-violet-600 hover:bg-violet-500 text-white`
const QUIET = `${BTN} text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`

/** Laptop: the reminders as quiet notification lines (a soft tint, what to do and why on one line, a text link to do
 *  it, × for later). Nothing when none is due. */
export function MFTodoCards({ importDue, breakdown, missingCount, staleCount = 0, onBreakdown }) {
  const navigate = useNavigate()
  if (!importDue.due && !breakdown.show) return null
  const line = (key, tone, I, title, text, action, onAction, onLater, more = '') => (
    <div key={key} className={`flex items-center gap-3 rounded-lg border px-3.5 py-2 ${tone.box}`}>
      <I size={15} className={`shrink-0 ${tone.icon}`} />
      <p className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-muted)]" title={`${title}. ${text}${more}`}>
        <span className="font-semibold text-[var(--text-primary)]">{title}</span><span className="text-[var(--text-dim)]"> · </span>{text}
      </p>
      <button type="button" onClick={onAction} className={`inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold hover:underline underline-offset-4 ${tone.link}`}>
        {action} <ChevronRight size={13} />
      </button>
      <button type="button" onClick={onLater} aria-label="Later" title="Later (remind me in a week)"
        className="shrink-0 rounded p-1 text-[var(--text-dim)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">
        <X size={14} />
      </button>
    </div>
  )
  const AMBER = { box: 'border-amber-500/20 bg-amber-500/[0.06]', icon: 'text-amber-400', link: 'text-amber-400' }
  const SKY = { box: 'border-sky-500/20 bg-sky-500/[0.06]', icon: 'text-sky-400', link: 'text-sky-400' }
  return (
    <div className="flex flex-col gap-1.5">
      {importDue.due && line('imp', AMBER, FileUp, 'Import your latest statement', importText(importDue),
        'Import statement', () => navigate('/import'), importDue.later, '. Nothing already in the app is added twice.')}
      {breakdown.show && (() => {
        const b = breakdownText(missingCount, staleCount)
        return line('bd', SKY, PieChart, b.title, b.text, b.action, onBreakdown, breakdown.later)
      })()}
    </div>
  )
}

/** Phone: the same two reminders as compact rows (tap: do it, ×: later). */
export function MFTodoRows({ importDue, breakdown, missingCount, staleCount = 0, onBreakdown }) {
  const navigate = useNavigate()
  if (!importDue.due && !breakdown.show) return null
  const row = (key, color, I, title, sub, onTap, onLater) => (
    <div key={key} role="button" tabIndex={0} onClick={onTap} onKeyDown={(e) => { if (e.key === 'Enter') onTap() }}
      className="w-full flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-3.5 py-3 text-left active:bg-[var(--bg-hover)] cursor-pointer">
      <span className="w-9 h-9 rounded-xl shrink-0 grid place-items-center" style={{ background: `${color}24`, color }}><I size={18} /></span>
      <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[var(--text-primary)]">{title}</span><span className="block text-[13px] text-[var(--text-muted)]">{sub}</span></span>
      <button type="button" onClick={(e) => { e.stopPropagation(); onLater() }} aria-label="Later" className="p-1.5 -mr-1 rounded-full"><X size={16} className="text-[var(--text-dim)]" /></button>
    </div>
  )
  return (
    <div className="flex flex-col gap-2 mt-2">
      {importDue.due && row('imp', '#f59e0b', FileUp, 'Import your latest statement', importDue.sips?.length ? `${importDue.sips.length === 1 ? 'Your SIP of' : `SIPs of ${importDue.sips.length} funds since`} ${dayText(importDue.sips[0].date)} not in the app yet` : `${importDue.last ? `Last import ${dayText(importDue.last)} · ` : ''}new SIPs and switches`, () => navigate('/import'), importDue.later)}
      {breakdown.show && row('bd', '#8b5cf6', PieChart, missingCount ? `${plural(missingCount, 'fund')} without breakdown` : `${plural(staleCount, 'breakdown')} to update`,
        missingCount ? `Add the split from Morningstar${staleCount ? ` · ${staleCount} to update` : ''}` : 'Older than 1.5 months: check on Morningstar', onBreakdown, breakdown.later)}
    </div>
  )
}

// a web search that lands on the fund's page on morningstar.in
const morningstar = (name) => `https://www.google.com/search?q=${encodeURIComponent(`${splitFundName(name).main} morningstar.in portfolio`)}`

// the form to add / edit one fund's breakdown (the same form as a portfolio's Fund Breakdown tab)
function useBreakdownEditor() {
  const { assetAllocations, updateAssetAllocation } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const [edit, setEdit] = useState(null)
  async function save(data) {
    showBlockUI('Saving breakdown...')
    try {
      await updateAssetAllocation(data)
      showToast('Breakdown saved')
      setEdit(null)
    } catch (err) {
      showToast(err.message || 'Could not save the breakdown', 'error')
    } finally {
      hideBlockUI()
    }
  }
  const form = (
    <Modal open={!!edit} onClose={() => setEdit(null)} title="Fund breakdown" maxWidth="max-w-4xl">
      {edit && (
        <FundAllocationForm
          fund={edit}
          initial={(assetAllocations || []).find((a) => String(a.fundCode) === edit.fundCode)}
          onSave={save}
          onCancel={() => setEdit(null)}
        />
      )}
    </Modal>
  )
  return { edit, setEdit, form }
}

// a fund's own split in a few words: "Equity 65% · Debt 30% · Commodities 5%"
function splitText(a) {
  return Object.entries(a?.assetAllocation || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v >= 0.5)
    .sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round(v)}%`).join(' · ')
}

/** The funds with their split (the ones the data does not cover first): progress, and Add on those. */
function FundBreakdownList({ funds, onEdit, wide, cols = 1 }) {   // cols 2: the phone list in two columns (laptop)
  const { assetAllocations, assetAllocationsOwn, publishedHoldings } = useData()
  const superseded = useMemo(() => supersededCount(assetAllocationsOwn, publishedHoldings), [assetAllocationsOwn, publishedHoldings])
  const rank = (f) => (!f.done ? 0 : f.stale ? 1 : 2)
  const list = useMemo(() => [...(funds || [])].sort((a, b) => rank(a) - rank(b) || a.fundName.localeCompare(b.fundName)), [funds])
  const left = list.filter((f) => !f.done).length
  const staleN = list.filter((f) => f.stale).length
  const doneN = list.length - left
  const step = (n, t, s) => (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] px-3 py-2.5">
      <p className="text-[13px] font-semibold text-[var(--text-primary)]"><span className="text-[var(--accent-violet)] mr-1.5">{n}</span>{t}</p>
      <p className="text-xs text-[var(--text-dim)] mt-0.5 leading-snug">{s}</p>
    </div>
  )
  return (
    <div className="space-y-4">
      {wide && list.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-[var(--text-primary)]">{doneN} of {list.length} funds have their breakdown</p>
            {(left > 0 || staleN > 0) && <p className="text-xs font-semibold text-amber-400">{[left > 0 && `${left} to add`, staleN > 0 && `${staleN} to update`].filter(Boolean).join(' · ')}</p>}
          </div>
          <div className="h-1.5 rounded-full bg-[var(--bg-inset)] overflow-hidden"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(doneN / list.length) * 100}%` }} /></div>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            {left
              ? 'These funds are not in the open data yet, so the app guesses their equity, debt and gold split from the name. Copy it from the fund\'s factsheet and your asset allocation will be right.'
              : staleN > 0 ? 'The splits you typed in yourself are worth checking after 1.5 months. The ones from the open data update on their own.'
              : 'Every fund has its split, and the ones from the fund houses\' own monthly disclosures update themselves.'}
          </p>
          {superseded > 0 && (
            <p className="text-xs text-[var(--text-dim)] leading-relaxed">
              {superseded === 1 ? 'The numbers you typed in for one fund are' : `The numbers you typed in for ${superseded} funds are`} no longer used: {superseded === 1 ? 'that fund now comes' : 'those funds now come'} from the fund house&rsquo;s own monthly disclosure. Your rows stay in your sheet.
            </p>
          )}
        </div>
      )}
      {/* only for the few funds the open data does not cover */}
      {left > 0 && !wide && <p className="mx-1 text-[11.5px] leading-snug text-slate-400">{left === 1 ? '1 fund isn’t' : `${left} funds aren’t`} in the open data yet, so the app guesses {left === 1 ? 'its' : 'their'} split from the name. Find {left === 1 ? 'it' : 'them'} on Morningstar › Portfolio and copy the numbers.</p>}
      {left > 0 && wide && (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {step(1, 'Find the fund', 'on morningstar.in (the link under each fund searches for it)')}
        {step(2, 'Portfolio tab', 'open the fund\'s Portfolio page')}
        {step(3, 'Copy the numbers', 'asset allocation and market cap (Large, Mid, Small, Others)')}
      </div>
      )}
      {wide ? (
        <div className="space-y-2">
          {list.map((f) => <FundBreakdownCard key={f.fundCode} f={f} a={(assetAllocations || []).find((a) => String(a.fundCode) === f.fundCode)} onEdit={onEdit} />)}
          {!list.length && <p className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-6 text-sm text-center text-[var(--text-dim)]">No funds yet.</p>}
        </div>
      ) : (
      <div className={`overflow-hidden rounded-2xl border ${cols === 2 ? 'grid grid-cols-2' : ''}`} style={{ background: '#182039', borderColor: '#242d4a' }}>
        {list.map((f, i) => {
          return (
            <div key={f.fundCode} className="flex items-center gap-2.5 px-3 py-2.5" style={{ ...(i >= cols ? { borderTop: '1px solid #222a44' } : {}), ...(cols === 2 && i % 2 ? { borderLeft: '1px solid #222a44' } : {}) }}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-slate-100">{splitFundName(f.fundName).main}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px]">
                  <span className={f.done && !f.stale ? 'text-slate-400' : 'text-amber-400'}>{!f.done ? 'Not added yet · guessed from name' : f.stale ? 'Older than 1.5 months' : splitText((assetAllocations || []).find((a) => String(a.fundCode) === f.fundCode)) || (f.source === 'api' ? 'From the data' : 'Added')}</span>
                  {f.source === 'api' ? (f.asOf ? <><span className="text-slate-500">·</span><span className="text-slate-500">{monthText(f.asOf)} disclosure</span></> : null) : (<>
                    <span className="text-slate-500">·</span>
                    <a href={morningstar(f.fundName)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold" style={{ color: '#00b386' }}>Morningstar <ExternalLink size={10} /></a>
                  </>)}
                </p>
              </div>
              {f.source !== 'api' && (
                <button type="button" onClick={() => onEdit(f)} className="h-8 shrink-0 rounded-lg px-3 text-[12.5px] font-bold"
                  style={f.done && !f.stale ? { border: '1px solid #2a3456', color: '#5fe0bd' } : { background: '#00b386', color: '#fff' }}>{f.done ? (f.stale ? 'Update' : 'Edit') : 'Add'}</button>
              )}
            </div>
          )
        })}
        {!list.length && <p className="px-4 py-6 text-sm text-center text-[var(--text-dim)]">No funds yet.</p>}
      </div>
      )}
    </div>
  )
}

// colours of the breakdown chips (the same as the Portfolio breakdown charts)
const ASSET_C = { Equity: '#8b5cf6', Debt: '#0ea5e9', Cash: '#2dd4bf', Commodities: '#eab308', 'Real Estate': '#f97316', Other: '#94a3b8' }
const CAP_C = { Large: '#3b82f6', Mid: '#f59e0b', Small: '#ef4444', Others: '#94a3b8', Giant: '#6366f1', Micro: '#ec4899' }
const GEO_C = { India: '#f97316', Global: '#06b6d4' }
// the parts above zero, in the usual order (any other name after them)
function parts(o, order) {
  const at = (k) => { const i = order ? order.indexOf(k) : -1; return i < 0 ? 99 : i }
  return Object.entries(o || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v > 0).sort((x, y) => at(x[0]) - at(y[0]))
}
const Chip = ({ k, v, colors }) => (
  <span className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs tabular-nums" style={{ background: `${colors[k] || '#94a3b8'}18` }}>
    <span className="h-2 w-2 rounded-full" style={{ background: colors[k] || '#94a3b8' }} />
    <span style={{ color: colors[k] || '#94a3b8' }}>{k}</span>
    <span className="text-[var(--text-secondary)]">{v}%</span>
  </span>
)
const Part = ({ title, children }) => (
  <div className="rounded-lg px-2.5 py-2" style={{ background: 'rgba(128,128,128,0.04)', border: '1px solid rgba(128,128,128,0.08)' }}>
    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">{title}</span>
    {children}
  </div>
)

/** Laptop: a card per fund (the same card in the Fund breakdown tab and in a portfolio's Fund Breakdown tab): its name
 *  and the Morningstar link, then its asset allocation and market cap (geography under the name); Add when missing. */
function FundBreakdownCard({ f, a, onEdit }) {
  const name = splitFundName(f.fundName)
  const head = (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{name.main}</p>
      {name.plan && <p className="text-xs text-[var(--text-dim)]">{name.plan}</p>}
    </div>
  )
  const link = (
    <a href={morningstar(f.fundName)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-violet)] hover:underline">
      Find on Morningstar <ExternalLink size={11} />
    </a>
  )
  if (!f.done) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-[var(--bg-card)] px-3.5 py-3">
        <div className="min-w-0 flex-1">
          {head}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs"><span className="font-semibold text-amber-400">Missing</span><span className="text-[var(--text-dim)]">·</span>{link}</p>
        </div>
        <button type="button" onClick={() => onEdit(f)} className={`${PRIMARY} shrink-0 justify-center min-w-[72px]`}>Add <ChevronRight size={13} /></button>
      </div>
    )
  }
  const asset = parts(a?.assetAllocation, Object.keys(ASSET_C))
  const cap = parts(a?.equityAllocation, Object.keys(CAP_C))
  const geo = parts(a?.geoAllocation, Object.keys(GEO_C))
  return (
    <div className={`grid grid-cols-3 gap-3 rounded-xl border bg-[var(--bg-card)] px-3 py-2.5 ${f.stale ? 'border-amber-500/25' : 'border-[var(--border)]'}`}>
      <div className="flex h-full min-w-0 flex-col">
        <div className="flex items-start justify-between gap-1">
          {head}
          {/* a quiet Edit button, only where the family's own numbers are the ones in use */}
          {f.source !== 'api' && (
            <button type="button" onClick={() => onEdit(f)} title="Edit this fund's breakdown"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-300">
              <Pencil size={12} className="text-violet-400/80" /> Edit
            </button>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {f.source === 'api'
            ? <span className="text-[var(--text-dim)]">From {f.fundHouse || 'the fund house'}&rsquo;s own{f.asOf ? ` ${monthText(f.asOf)}` : ''} disclosure</span>
            : link}
          {f.source !== 'api' && f.updatedAt && <><span className="text-[var(--text-dim)]">·</span>
            <span className={f.stale ? 'font-semibold text-amber-400' : 'text-[var(--text-dim)]'}>{f.stale ? 'To update · ' : ''}Updated {dayText(f.updatedAt)}</span></>}
        </p>
        {geo.length > 0 && (
          <div className="mt-auto pt-1.5">
            <Part title="Geography"><div className="flex flex-wrap gap-1">{geo.map(([k, v]) => <Chip key={k} k={k} v={v} colors={GEO_C} />)}</div></Part>
          </div>
        )}
      </div>
      <Part title="Asset Allocation"><div className="flex flex-col gap-0.5">{asset.map(([k, v]) => <Chip key={k} k={k} v={v} colors={ASSET_C} />)}</div></Part>
      {cap.length > 0 && <Part title="Market Cap"><div className="flex flex-col gap-0.5">{cap.map(([k, v]) => <Chip key={k} k={k} v={v} colors={CAP_C} />)}</div></Part>}
    </div>
  )
}

/** Laptop: the Fund breakdown tab of Mutual Funds (every fund, Add / Edit). */
export function FundBreakdownPanel({ funds, wide = true, cols }) {   // wide: laptop cards; phones pass false (cols 2: in two columns)
  const ed = useBreakdownEditor()
  return (<><FundBreakdownList funds={funds} onEdit={ed.setEdit} wide={wide} cols={cols} />{ed.form}</>)
}

/** Phone (and a quick look from elsewhere): the same list as a sheet / dialog. */
export function FundBreakdownDialog({ open, onClose, funds }) {
  const ed = useBreakdownEditor()
  const { setEdit } = ed
  useEffect(() => { if (!open) setEdit(null) }, [open, setEdit])
  const left = (funds || []).filter((f) => !f.done).length
  return (<>
    <Modal open={open && !ed.edit} onClose={onClose} title={left ? `Fund breakdown · ${left} to add` : 'Fund breakdown'} wide>
      <div className="space-y-4">
        <FundBreakdownList funds={funds} onEdit={setEdit} />
        <div className="flex justify-end"><button type="button" onClick={onClose} className={`${BTN} border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] px-4 py-2`}>Done</button></div>
      </div>
    </Modal>
    {ed.form}
  </>)
}

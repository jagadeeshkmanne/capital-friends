import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { RefreshCw, CircleAlert, Lightbulb, ExternalLink } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getFeedbackAdmin } from '../services/api'
import { FACES } from '../components/FeedbackForm'
import PageLoading from '../components/PageLoading'

// Hidden admin page (/admin/feedback): how people feel about Capital Friends (the 5-face rating) and every issue /
// feature report sent from the app. Only the admin email gets data (checked on the server too).
// Ratings: each person's latest answer counts. Reports also arrive by email with their screenshots.

const FACE = Object.fromEntries(FACES.map((f) => [f.s, f]))
const TABS = [['', 'All'], ['rating', 'Ratings'], ['low', 'Low ratings'], ['issue', 'Issues'], ['feature', 'Features']]
const fmtDate = (d) => { const x = new Date(d); return isNaN(x) ? (d || '—') : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) }

export default function FeedbackAdminPage() {
  const { isAdmin } = useAuth()
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('')

  function load() {
    setBusy(true); setErr('')
    getFeedbackAdmin().then((d) => setData(d || null)).catch((e) => setErr(e.message || 'Could not load')).finally(() => setBusy(false))
  }
  useEffect(() => { if (isAdmin) load() }, [isAdmin])

  const rows = useMemo(() => data?.rows || [], [data])
  const latest = useMemo(() => {   // each person's latest rating (rows come newest first)
    const seen = new Set(), out = []
    for (const r of rows) {
      const who = r.email || r.name || r.date
      if (r.type === 'rating' && r.score && !seen.has(who)) { seen.add(who); out.push(r) }
    }
    return out
  }, [rows])
  const counts = useMemo(() => { const c = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; latest.forEach((r) => { c[r.score] = (c[r.score] || 0) + 1 }); return c }, [latest])
  const list = useMemo(() => rows.filter((r) => !tab || (tab === 'low' ? r.type === 'rating' && r.score <= 3 : r.type === tab)), [rows, tab])

  if (!isAdmin) return <Navigate to="/dashboard" replace />
  if (!data && !err) return <PageLoading title="Loading feedback" />

  const avg = latest.length ? latest.reduce((s, r) => s + r.score, 0) / latest.length : 0
  const issues = rows.filter((r) => r.type === 'issue').length
  const features = rows.filter((r) => r.type === 'feature').length
  const users = data?.users?.users, families = data?.users?.families
  const max = Math.max(1, ...Object.values(counts))

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">What people say</h1>
          <p className="text-xs text-[var(--text-dim)] mt-0.5">Ratings, issues and feature requests sent from the app. Only you can see this page.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {data?.sheetUrl && (
            <a href={data.sheetUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] no-underline">
              <ExternalLink size={13} /> Sheet
            </a>
          )}
          <button onClick={load} disabled={busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50">
            <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {err && <p className="text-sm text-rose-400">{err}</p>}

      {data && (<>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Average rating" value={latest.length ? `${avg.toFixed(1)} / 5` : '—'} />
          <Stat label="People rated" value={users ? `${latest.length} of ${users}` : latest.length}
            sub={users ? `${users} people signed in${families ? ` · ${families} families` : ''}` : null} />
          <Stat label="Issues" value={issues} />
          <Stat label="Feature requests" value={features} />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-3">
            How they feel <span className="font-normal text-xs text-[var(--text-dim)]">· latest answer per person{data.skipped ? ` · ${data.skipped} closed it without answering` : ''}</span>
          </h2>
          {!latest.length && <p className="text-sm text-[var(--text-dim)] py-4 text-center">No ratings yet. People are asked 14 days after they sign up, and anyone can use "Rate the app" in the menu.</p>}
          {data.checkin && Object.values(data.checkin).some(Boolean) && (
            <p className="text-xs text-[var(--text-dim)] mb-3">Monthly question, latest per person: <b className="text-emerald-400">{data.checkin.ok + data.checkin.issue + data.checkin.idea} answered</b> · {data.checkin.later} said not now</p>
          )}
          {latest.length > 0 && (
            <div className="space-y-2">
              {[5, 4, 3, 2, 1].map((s) => {
                const f = FACE[s], Icon = f.Icon
                return (
                  <div key={s} className="flex items-center gap-2 text-sm">
                    <Icon size={17} style={{ color: f.c }} className="shrink-0" />
                    <span className="w-28 shrink-0 text-[var(--text-primary)]">{f.label}</span>
                    <div className="flex-1 h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${counts[s] ? Math.max(3, (counts[s] / max) * 100) : 0}%`, background: f.c }} />
                    </div>
                    <span className="w-8 text-right tabular-nums font-semibold text-[var(--text-primary)]">{counts[s]}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {TABS.map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${tab === k ? 'bg-violet-500/15 text-violet-400' : 'text-[var(--text-dim)] hover:text-[var(--text-muted)]'}`}>{label}</button>
            ))}
          </div>
          {!list.length && <p className="text-sm text-[var(--text-dim)] py-3 text-center">Nothing here yet.</p>}
          <div className="divide-y divide-[var(--border-light)]">
            {list.map((r, i) => <Row key={i} r={r} />)}
          </div>
        </div>

        <p className="text-xs text-[var(--text-dim)]">Issues and feature requests also arrive by email at capital.friends.dev@gmail.com with their screenshots; here you see the first 500 characters. Everything is kept in a private Google Sheet in your Drive (the Sheet button).</p>
      </>)}
    </div>
  )
}

function Row({ r }) {
  const f = r.type === 'rating' ? FACE[r.score] : null
  const Icon = f ? f.Icon : r.type === 'issue' ? CircleAlert : Lightbulb
  const color = f ? f.c : r.type === 'issue' ? '#f87171' : '#fbbf24'
  const label = f ? f.label : r.type === 'issue' ? 'Issue' : 'Feature'
  const meta = [r.page, r.device, r.files ? `${r.files} file${r.files > 1 ? 's' : ''} in the email` : ''].filter(Boolean).join(' · ')
  return (
    <div className="py-2.5 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color }}><Icon size={14} />{label}</span>
        <span className="text-xs text-[var(--text-dim)] tabular-nums">{fmtDate(r.date)}</span>
        <span className="min-w-0 truncate text-xs text-[var(--text-muted)]">
          {r.name}{r.email ? <>{r.name ? ' · ' : ''}<a href={`mailto:${r.email}`} className="text-violet-400 no-underline">{r.email}</a></> : null}
        </span>
      </div>
      {r.message
        ? <p className="mt-1 text-[var(--text-primary)] whitespace-pre-wrap break-words">{r.message}</p>
        : <p className="mt-1 text-xs text-[var(--text-dim)]">No note</p>}
      {meta && <p className="mt-0.5 text-[11px] text-[var(--text-dim)]">{meta}</p>}
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-3">
      <p className="text-xs text-[var(--text-dim)]">{label}</p>
      <p className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">{value}</p>
      {sub && <p className="text-[11px] text-[var(--text-dim)] mt-0.5">{sub}</p>}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { RefreshCw, ArrowDown, ArrowUp, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getUsersAdmin } from '../services/api'
import PageLoading from '../components/PageLoading'

// Hidden admin page (/admin/users): everyone who has signed in to Capital Friends, from the user registry:
// name, email, the day they joined and the last time they signed in. Only the admin email gets data
// (checked on the server too).

const PER_PAGE = 25
const DAY = 86400000
const fmt = (d) => {
  if (!d) return '—'
  const x = new Date(d)
  return isNaN(x) ? String(d) : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function UsersAdminPage() {
  const { isAdmin } = useAuth()
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: 'created', dir: -1 }) // newest first
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (!isAdmin) return undefined
    let live = true
    getUsersAdmin().then((d) => { if (live) setData(d || null) }).catch((e) => { if (live) setErr(e.message || 'Could not load') })
    return () => { live = false }
  }, [isAdmin])
  function refresh() {
    setBusy(true); setErr('')
    getUsersAdmin().then((d) => setData(d || null)).catch((e) => setErr(e.message || 'Could not load')).finally(() => setBusy(false))
  }

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const all = data?.users || []
    const list = s ? all.filter((u) => u.email.includes(s) || (u.name || '').toLowerCase().includes(s)) : all
    const k = sort.key
    return [...list].sort((a, b) => ((a[k] || '') < (b[k] || '') ? -1 : (a[k] || '') > (b[k] || '') ? 1 : 0) * sort.dir)
  }, [data, q, sort])

  const stats = useMemo(() => {
    const all = data?.users || []
    const now = data?.at ? new Date(data.at).getTime() : 0 // the server's time, so the counts match the list
    const within = (d) => !!d && now - new Date(d).getTime() <= 30 * DAY
    return {
      families: all.filter((u) => u.role === 'owner').length,
      new30: all.filter((u) => within(u.created)).length,
      active30: all.filter((u) => within(u.lastLogin)).length,
    }
  }, [data])

  if (!isAdmin) return <Navigate to="/dashboard" replace />
  if (!data && !err) return <PageLoading title="Loading users" />

  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE))
  const p = Math.min(page, pages - 1)
  const shown = rows.slice(p * PER_PAGE, (p + 1) * PER_PAGE)
  const onSort = (key) => { setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: -1 })); setPage(0) }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">Users</h1>
          <p className="text-xs text-[var(--text-dim)] mt-0.5">Everyone who has signed in to Capital Friends. Only you can see this page.</p>
        </div>
        <button onClick={refresh} disabled={busy} className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50">
          <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {err && <p className="text-sm text-rose-400">{err}</p>}

      {data && (<>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Users" value={(data.users || []).length} />
          <Stat label="Families" value={stats.families} />
          <Stat label="Joined in last 30 days" value={stats.new30} />
          <Stat label="Active in last 30 days" value={stats.active30} />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
          <label className="relative block mb-3">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder="Search name or email"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg text-sm bg-[var(--bg-inset)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-violet-400" />
          </label>

          <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem_7rem] gap-x-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-dim)] border-b border-[var(--border-light)]">
            <span>Name</span><span>Email</span>
            <SortBtn k="created" label="Registered" sort={sort} onSort={onSort} />
            <SortBtn k="lastLogin" label="Last sign-in" sort={sort} onSort={onSort} />
          </div>
          <div className="sm:hidden flex items-center justify-end gap-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-dim)] border-b border-[var(--border-light)]">
            <SortBtn k="created" label="Registered" sort={sort} onSort={onSort} />
            <SortBtn k="lastLogin" label="Last sign-in" sort={sort} onSort={onSort} />
          </div>

          {!shown.length && <p className="text-sm text-[var(--text-dim)] py-6 text-center">{q ? 'No one matches that search.' : 'No users yet.'}</p>}
          <div className="divide-y divide-[var(--border-light)]">
            {shown.map((u) => {
              const note = [
                u.role === 'member' && `family member${u.invitedBy ? ` of ${u.invitedBy}` : ''}`,
                u.role === 'owner' && u.family > 1 && `${u.family} people in this family`,
                u.status === 'Suspended' && 'suspended',
              ].filter(Boolean).join(' · ')
              return (
                <div key={u.email} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem_7rem] gap-x-3 py-2 items-baseline">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">{u.name || '—'}</p>
                    <p className="sm:hidden truncate text-xs text-[var(--text-muted)]">{u.email}</p>
                    {note && <p className="truncate text-[11px] text-[var(--text-dim)]">{note}</p>}
                  </div>
                  <p className="hidden sm:block truncate text-sm text-[var(--text-muted)]" title={u.email}>{u.email}</p>
                  <p className="text-xs tabular-nums text-[var(--text-dim)] text-right sm:text-left">
                    {fmt(u.created)}<span className="sm:hidden block">last {fmt(u.lastLogin)}</span>
                  </p>
                  <p className="hidden sm:block text-xs tabular-nums text-[var(--text-dim)]">{fmt(u.lastLogin)}</p>
                </div>
              )
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 mt-1 border-t border-[var(--border-light)] text-xs text-[var(--text-dim)]">
            <span className="tabular-nums">{rows.length ? `${p * PER_PAGE + 1}–${Math.min(rows.length, (p + 1) * PER_PAGE)} of ${rows.length}` : '0 users'}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(p - 1)} disabled={p === 0} className="flex items-center gap-0.5 px-2 py-1 rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40">
                <ChevronLeft size={14} /> Prev
              </button>
              <span className="tabular-nums px-1.5">{p + 1} / {pages}</span>
              <button onClick={() => setPage(p + 1)} disabled={p >= pages - 1} className="flex items-center gap-0.5 px-2 py-1 rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40">
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </>)}
    </div>
  )
}

function SortBtn({ k, label, sort, onSort }) {
  const on = sort.key === k
  const Icon = sort.dir < 0 ? ArrowDown : ArrowUp
  return (
    <button onClick={() => onSort(k)} className={`inline-flex items-center gap-1 text-left uppercase tracking-wide ${on ? 'text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'}`}>
      {label}{on && <Icon size={12} />}
    </button>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-3">
      <p className="text-xs text-[var(--text-dim)]">{label}</p>
      <p className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">{value}</p>
    </div>
  )
}

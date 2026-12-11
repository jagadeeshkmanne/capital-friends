import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { RefreshCw, ArrowDown, ArrowUp, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getUsersAdmin } from '../services/api'
import PageLoading from '../components/PageLoading'

// Hidden admin page (/admin/users): every family that uses Capital Friends, from the user registry. One row per
// family (the people who share one family sheet): the owner first, then the family members, with the day the family
// joined and the last time anyone in it signed in. Only the admin email gets data (checked on the server too).

const PER_PAGE = 20
const DAY = 86400000
const ms = (d) => { const x = d ? new Date(d).getTime() : NaN; return isNaN(x) ? 0 : x }
const fmt = (d) => {
  const x = typeof d === 'number' ? new Date(d) : d ? new Date(d) : null
  return x && !isNaN(x) && x.getTime() > 0 ? x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
}
const first = (name) => String(name || '').split(' ')[0]

/** The users grouped by family sheet: owner first, then members by the day they joined. */
function familiesOf(users) {
  const by = new Map()
  ;(users || []).forEach((u) => { const k = u.fam || `u:${u.email}`; if (!by.has(k)) by.set(k, []); by.get(k).push(u) })
  return [...by.entries()].map(([key, people]) => {
    people.sort((a, b) => ((b.role === 'owner') - (a.role === 'owner')) || (ms(a.created) - ms(b.created)))
    // the family joined when its owner did (members come later); without an owner, its earliest person
    const joined = people[0].role === 'owner' && ms(people[0].created) ? ms(people[0].created) : Math.min(...people.map((p) => ms(p.created) || Infinity))
    const last = people.reduce((m, p) => (ms(p.lastLogin) > ms(m?.lastLogin) ? p : m), null)
    return { key, head: people[0], others: people.slice(1), people, created: isFinite(joined) ? joined : 0, last: last && ms(last.lastLogin) ? last : null }
  })
}

export default function UsersAdminPage() {
  const { isAdmin } = useAuth()
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: 'created', dir: -1 }) // newest families first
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

  const families = useMemo(() => familiesOf(data?.users), [data])
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const list = s ? families.filter((f) => f.people.some((p) => p.email.includes(s) || (p.name || '').toLowerCase().includes(s))) : families
    const val = (f) => (sort.key === 'created' ? f.created : ms(f.last?.lastLogin))
    return [...list].sort((a, b) => (val(a) - val(b)) * sort.dir)
  }, [families, q, sort])

  const stats = useMemo(() => {
    const now = data?.at ? ms(data.at) : 0 // the server's time, so the counts match the list
    const within = (t) => t > 0 && now - t <= 30 * DAY
    return {
      users: (data?.users || []).length,
      new30: families.filter((f) => within(f.created)).length,
      active30: families.filter((f) => within(ms(f.last?.lastLogin))).length,
    }
  }, [data, families])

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
          <p className="text-xs text-[var(--text-dim)] mt-0.5">Every family using Capital Friends, with the people who share it. Only you can see this page.</p>
        </div>
        <button onClick={refresh} disabled={busy} className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50">
          <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {err && <p className="text-sm text-rose-400">{err}</p>}

      {data && (<>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Families" value={families.length} />
          <Stat label="People" value={stats.users} />
          <Stat label="New families, last 30 days" value={stats.new30} />
          <Stat label="Active families, last 30 days" value={stats.active30} />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
          <label className="relative block mb-3">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder="Search name or email"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg text-sm bg-[var(--bg-inset)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-violet-400" />
          </label>

          <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_5rem_7rem_8rem] gap-x-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-dim)] border-b border-[var(--border-light)]">
            <span>Family</span><span>People</span>
            <SortBtn k="created" label="Joined" sort={sort} onSort={onSort} />
            <SortBtn k="lastLogin" label="Last active" sort={sort} onSort={onSort} />
          </div>
          <div className="sm:hidden flex items-center justify-end gap-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-dim)] border-b border-[var(--border-light)]">
            <SortBtn k="created" label="Joined" sort={sort} onSort={onSort} />
            <SortBtn k="lastLogin" label="Last active" sort={sort} onSort={onSort} />
          </div>

          {!shown.length && <p className="text-sm text-[var(--text-dim)] py-6 text-center">{q ? 'No one matches that search.' : 'No users yet.'}</p>}
          <div className="divide-y divide-[var(--border-light)]">
            {shown.map((f) => (
              <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_5rem_7rem_8rem] gap-x-3 py-2.5 items-baseline">
                <div className="min-w-0">
                  <p className="truncate text-sm">
                    <span className="font-semibold text-[var(--text-primary)]">{f.head.name || '—'}</span>
                    <span className="hidden sm:inline ml-2 text-xs text-[var(--text-muted)]">{f.head.email}</span>
                    {f.head.role !== 'owner' && f.others.length > 0 && <span className="ml-1.5 text-[11px] text-[var(--text-dim)]">(owner not found)</span>}
                    {f.head.status === 'Suspended' && <span className="ml-1.5 text-[11px] text-rose-400">suspended</span>}
                  </p>
                  <p className="sm:hidden truncate text-xs text-[var(--text-muted)]">{f.head.email}</p>
                  {f.others.length > 0 && <p className="truncate text-[11px] text-[var(--text-dim)]">{f.head.lastLogin ? `last signed in ${fmt(f.head.lastLogin)}` : 'not signed in yet'}</p>}
                  {f.others.map((m) => (
                    <p key={m.email} className="truncate text-xs text-[var(--text-muted)] mt-1 pl-3 border-l border-[var(--border)]">
                      {m.name || '—'} <span className="text-[var(--text-dim)]">{m.email}</span>
                      <span className="text-[var(--text-dim)]"> · {m.lastLogin ? `last ${fmt(m.lastLogin)}` : 'invited, not signed in yet'}</span>
                    </p>
                  ))}
                  <p className="sm:hidden text-[11px] text-[var(--text-dim)] mt-0.5">{f.people.length === 1 ? '1 person' : `${f.people.length} people`}</p>
                </div>
                <p className="hidden sm:block text-xs tabular-nums text-[var(--text-dim)]">{f.people.length === 1 ? '1 person' : `${f.people.length} people`}</p>
                <p className="text-xs tabular-nums text-[var(--text-dim)] text-right sm:text-left">
                  {fmt(f.created)}<span className="sm:hidden block">last {f.last ? fmt(f.last.lastLogin) : '—'}</span>
                </p>
                <p className="hidden sm:block text-xs tabular-nums text-[var(--text-dim)]">
                  {f.last ? fmt(f.last.lastLogin) : '—'}
                  {f.last && f.people.length > 1 && <span className="block truncate">{first(f.last.name) || f.last.email}</span>}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 mt-1 border-t border-[var(--border-light)] text-xs text-[var(--text-dim)]">
            <span className="tabular-nums">{rows.length ? `${p * PER_PAGE + 1}–${Math.min(rows.length, (p + 1) * PER_PAGE)} of ${rows.length} ${rows.length === 1 ? 'family' : 'families'}` : '0 families'}</span>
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

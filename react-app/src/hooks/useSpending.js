// The family's actual spending (Income & expenses › Actual spending, the import page, Reports). It is loaded the first time one of them asks for it,
// the last two years first, and kept while the app is open; the rest of the app never waits for it. A change is shown at once and put back
// when the sheet did not take it.
import { useCallback, useEffect, useState } from 'react'
import * as api from '../services/api'
import { useAuth } from '../context/AuthContext'
import { fromRow } from '../utils/spendStore'

const NEW = () => ({ who: '', list: [], rules: {}, accounts: {}, ready: false, busy: false, error: '', from: '', first: '' })
let S = NEW(); const heard = new Set(), put = (x) => { S = { ...S, ...x }; heard.forEach((f) => f({})) }
const since = (now = new Date()) => `${now.getFullYear() - (now.getMonth() < 3 ? 2 : 1)}-04-01`   // the financial year before this one, and on
const plain = (e) => (/unknown action/i.test(e?.message || '') ? 'This part is not ready on the server yet. Please try again in a few minutes.' : e?.message || 'Could not load your spending.')

async function load(who, from = since()) {
  if (S.busy) return; put({ busy: true, error: '' })
  try { const r = await api.getSpending(from); if (S.who !== who) return; put({ list: (r?.rows || []).map(fromRow), rules: r?.rules || {}, accounts: r?.accounts || {}, first: r?.first || '', from, ready: true, busy: false }) } catch (e) { if (S.who === who) put({ busy: false, error: plain(e) }) }
}

export default function useSpending(want = true) {
  const { user, savedAt } = useAuth() || {}, who = user?.email || 'me', [, draw] = useState({})
  useEffect(() => { heard.add(draw); return () => { heard.delete(draw) } }, [])
  useEffect(() => { if (S.who !== who) { S = { ...NEW(), who } } if (want && !S.ready && !S.busy && !S.error) load(who) }, [want, who])
  useEffect(() => { if (!savedAt && want && S.who === who && S.error && !S.ready) load(who) }, [savedAt]) // eslint-disable-line react-hooks/exhaustive-deps -- signed in again
  const mine = S.who === who ? S : NEW()

  /** entries (new ones, each with its statement's import id), whose accounts they are and what was learned. Many go in parts. Returns { added: n, there, imps (to undo it) } */
  const add = useCallback(async ({ entries, accounts = {}, rules = {} }) => {
    const out = { added: 0, there: 0, imps: [] }
    for (let i = 0; i < Math.max(1, entries.length); i += 1500) { const r = await api.addSpending({ entries: entries.slice(i, i + 1500), ...(i ? {} : { accounts, rules }) }); out.added += r.added.length; out.there += r.there }
    out.imps = [...new Set(entries.map((e) => e.imp).filter(Boolean))]
    const oldest = entries.reduce((m, e) => (e.date < m ? e.date : m), S.from || since()); await load(who, oldest < (S.from || since()) ? oldest : S.from || since()); return out
  }, [who])
  /** changes: [{ ids, set }] */
  const edit = useCallback(async (changes, rules = {}) => {
    const old = S.list, oldRules = S.rules, of = new Map(); for (const c of changes) for (const id of c.ids) of.set(id, { ...of.get(id), ...c.set })
    put({ list: old.map((e) => (of.has(e.id) ? { ...e, ...of.get(e.id) } : e)), rules: { ...oldRules, ...rules } })
    try { await api.editSpending({ changes, rules }) } catch (e) { put({ list: old, rules: oldRules }); throw new Error(plain(e)) }
  }, [])
  /** some entries, whole statements (imps), all of an account, or everything */
  const remove = useCallback(async ({ ids = [], imps = [], acc = '', all = false }) => {
    const old = S.list, hit = new Set(ids); put({ list: old.filter((e) => !all && !hit.has(e.id) && !(e.imp && imps.includes(e.imp)) && !(acc && e.acc === acc)) })
    try { await api.deleteSpending({ ids, imps, acc, all }) } catch (e) { put({ list: old }); throw new Error(plain(e)) }
  }, [])
  const all = useCallback(() => load(who, '2000-01-01'), [who]), again = useCallback(() => load(who, S.from || since()), [who])
  return { ...mine, whole: mine.ready && (!mine.first || mine.first >= mine.from), add, edit, remove, all, again }
}

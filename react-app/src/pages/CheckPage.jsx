// The 3-month check (utils/quarterlyCheck.js): what was typed in by hand and not updated or confirmed for 3 months,
// grouped, each with "Still right" or its own form to update it. When the last one is done, the check is finished and
// the bell asks again in 3 months.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CalendarCheck2, ChevronRight, Gem, HandCoins, CreditCard, ShieldCheck, Users } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { useMask } from '../context/MaskContext'
import PageLoading from '../components/PageLoading'
import { checkItems, confirmed, readCheck, CHECK_KEY, CHECK_DAYS, GROUPS } from '../utils/quarterlyCheck'
import { toDay, dateText, addMonths } from '../utils/moneyLent'
import './check.css'

const ICON = { Investments: Gem, 'Money lent': HandCoins, Loans: CreditCard, Insurance: ShieldCheck, Family: Users }

export default function CheckPage() {
  const { otherInvList, liabilityList, insurancePolicies, settings, updateSettings, updateOtherInvestment } = useData()
  const { showToast } = useToast()
  const { mv } = useMask()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState([])   // confirmed here, shown ticked until the page is left
  const loaded = !!(otherInvList && insurancePolicies && liabilityList && settings)
  const due = useMemo(() => (loaded ? checkItems({ otherInvList, liabilityList, insurancePolicies, settings }) : null), [loaded, otherInvList, liabilityList, insurancePolicies, settings])
  // the list as it was when the page opened: a row confirmed here stays, ticked, until the page is left
  const [all, setAll] = useState(null)
  useEffect(() => { if (due && !all) setAll(due) }, [due, all])
  // nothing to check (updated on their own pages since): the check counts as done, so the bell waits 3 months
  const marked = useRef(false)
  useEffect(() => {
    if (!all || all.length || marked.current) return
    const last = toDay(readCheck(settings).last)
    if (!last || (Date.now() - last) / 864e5 >= CHECK_DAYS) { marked.current = true; updateSettings({ [CHECK_KEY]: confirmed(settings, [], new Date(), true) }).catch(() => {}) }
  }, [all, settings, updateSettings])
  if (!all) return <PageLoading title="Loading" />
  const left = all.filter((it) => !done.includes(it.key))
  const total = all.length
  const last = readCheck(settings).last
  const next = last ? dateText(addMonths(toDay(last), 3)) : ''

  async function ok(it) {
    setBusy(it.key)
    try {
      // an Other Investment is saved again, so its Last Updated is today (its own "3 months old" note goes too)
      if (it.kind === 'other') {
        const i = otherInvList.find((x) => x.investmentId === it.id)
        if (i) await updateOtherInvestment(i.investmentId, { ...i, familyMember: i.familyMemberId })
      }
      const finished = left.length === 1
      await updateSettings({ [CHECK_KEY]: confirmed(settings, [it.key], new Date(), finished) })
      setDone((d) => [...d, it.key])
      if (finished) showToast('All checked. The next check is in 3 months.')
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { setBusy('') }
  }

  return (
    <div className="ck">
      <section className="ck-top">
        <span className="ck-ic"><CalendarCheck2 /></span>
        <span className="ck-tt"><b>3-month check</b>
          <small>Values, loans and policies you typed in. Your net worth, goals and safety plan use them, so check they are still right.</small></span>
        {total > 0 && (
          <span className="ck-pr" aria-label={`${total - left.length} of ${total} checked`}>
            <b className="n">{total - left.length}<i>/{total}</i></b><span className="ck-bar"><i style={{ width: `${((total - left.length) / total) * 100}%` }} /></span>
          </span>
        )}
      </section>

      {left.length === 0 ? (
        <section className="ck-done">
          <span className="ck-dic"><Check /></span>
          <b>Everything is up to date</b>
          <small>{next ? `The next check is around ${next}.` : `Things are asked again ${CHECK_DAYS / 30} months after they were last updated.`}</small>
          <button type="button" className="ck-btn" onClick={() => navigate('/dashboard')}>Back to Home</button>
        </section>
      ) : GROUPS.map((g) => {
        const rows = all.filter((it) => it.group === g)
        if (!rows.length) return null
        const I = ICON[g]
        return (
          <section key={g} className="ck-card" aria-label={g}>
            <h2 className="ck-h"><I aria-hidden="true" />{g}<span>{rows.filter((r) => !done.includes(r.key)).length || 'done'}</span></h2>
            {rows.map((it) => {
              const isDone = done.includes(it.key)
              return (
                <div key={it.key} className={`ck-row${isDone ? ' done' : ''}`}>
                  <span className="ck-tx">
                    <b>{it.group === 'Money lent' || it.group === 'Investments' ? mv(it.title, 'name') : it.title}</b>
                    <small className="n">{it.detail}</small>
                    {!isDone && <small className="ck-q">{it.ask} <em>· {it.age}</em></small>}
                  </span>
                  {isDone ? <span className="ck-ok"><Check />Checked</span> : (
                    <span className="ck-acts">
                      <button type="button" className="ck-btn" disabled={!!busy} onClick={() => ok(it)}>{busy === it.key ? 'Saving…' : <><Check />{it.ok}</>}</button>
                      <button type="button" className="ck-lk" onClick={() => navigate(it.to)}>{it.update}<ChevronRight /></button>
                    </span>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}

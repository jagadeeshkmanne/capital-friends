// Family & accounts › Income & expenses: the money that comes in and goes out each month, so the plans fit real life.
//   Top: take-home, spending (expenses + EMIs + premiums) and what is left, then one bar of where the take-home goes.
//   "What this means for your plans": the emergency fund, what carries on after retiring, what is left each month.
//   Then one compact table, a line per item with its amount a month (and a year on a wider screen): the family's income
//   (after tax) and expenses added here, and what the app fills in from the other pages (EMIs, premiums, SIPs,
//   PPF/NPS/RD contributions), which is changed on those pages. Left over at the bottom.
// Saved in the Settings tab (utils/budget.js), so it needs no new set-up and works for every existing user.
// Keeping it right: income from work must say whose it is (the plans need to know whose income would stop), and each
//   line remembers the day it was last confirmed. A line not confirmed for 6 months shows in "Check your income and
//   expenses": one list to correct the amounts that changed and confirm the rest (Home's Action Items links to it).
import { isHeld } from '../../utils/held'
import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Briefcase, Building2, House, Palmtree, Percent, Wallet, Store, Laptop, HeartHandshake, BookOpen, ShoppingCart, Zap, Wifi, HandHeart, School, GraduationCap, Fuel, HeartPulse,
  Users, CreditCard, Utensils, Receipt, Landmark, PiggyBank, LifeBuoy, Plus, CalendarCheck } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import Modal, { FormField, FormInput, FormSelect, FormActions } from '../../components/Modal'
import PageLoading from '../../components/PageLoading'
import { Stats } from './AccountCard'
import { exactINR } from './accountKit'
import { formatINR } from '../../data/familyData'
import { budgetValue, newId, perMonth, INCOME_KINDS, EXPENSE_KINDS, IRREGULAR, EDU, EMI_COMFORT, kindName, BUDGET_KEY, KIND_WORDS,
  EARNED, needsWhose, guessMember, monthsSinceCheck, ymd } from '../../utils/budget'
import { retireNeed, untilText } from '../../utils/retireNeed'
import { agoText } from '../../utils/stale'
import KindCombo from '../../components/forms/KindCombo'
import { useBudget } from '../../hooks/useBudget'

const ICON = {
  income: { salary: Briefcase, business: Store, freelance: Laptop, rent: House, pension: Palmtree, interest: Percent, family: HeartHandshake, other: Wallet },
  expense: { groceries: ShoppingCart, rent: House, power: Zap, phone: Wifi, maid: HandHeart, maintenance: Building2, school: School, college: GraduationCap,
    travel: Fuel, medical: HeartPulse, parents: Users, loan: CreditCard, fun: Utensils, other: Receipt, tuition: BookOpen },
}
// the three figures on top, short enough for a phone: ₹3.60 L, ₹47.8K, ₹9,000
const short = (n) => (n >= 1e5 ? formatINR(n) : n >= 1e4 ? `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : exactINR(n))
// the bar: where the take-home goes
const PARTS = [['spend', 'Expenses', '#f08a9b'], ['emi', 'EMIs', '#fb923c'], ['premium', 'Insurance', '#22d3ee'], ['invest', 'Investing', '#5fe0bd']]

export default function BudgetTab() {
  const { settings, updateSettings, otherInvList, goalList, members } = useData()
  const { mv } = useMask()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const [form, setForm] = useState(null)   // null | { type: 'income' | 'expense', row, kind }

  const { b, auto, t, need, retireYear, retireFor, live, gone, check } = useBudget()
  // a line's "ended …": the year its own "until I retire" ran to (its person's retirement), or its last year
  const endedText = (r) => `ended ${r.till === 'retire' ? retireFor(r) || '' : r.till}`
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const loc = useLocation()
  // "Update plan" in Actual spending: the line opens with what is really spent filled in, and nothing changes until Save
  const plan = loc.state?.plan, [planned, setPlanned] = useState(false)
  if (plan && settings && !planned) { setPlanned(true); const inc = !!plan.income, list = inc ? b.income : b.expenses, kinds = inc ? INCOME_KINDS : EXPENSE_KINDS, k = plan.kinds[0], row = list.filter((r) => live(r) && plan.kinds.includes(r.kind) && (!inc || !r.member || r.member === plan.who)).sort((x, y) => perMonth(y) - perMonth(x))[0]; setForm({ type: inc ? 'income' : 'expense', row: row ? { ...row, amount: plan.amount, per: 'month' } : { kind: k, name: inc && k === 'other' ? plan.name : kindName(kinds, k), member: inc ? plan.who : '', amount: plan.amount, per: 'month', till: inc ? kinds.find((x) => x[0] === k)?.[2] || 'always' : 'always' } }) }
  const asked = params.get('check') === '1'   // Home's Action Items and the up-to-date list open it ("?check=1")
  const [reviewing, setReviewing] = useState(asked)
  // asked again while this page is already open (a new visit to ?check=1): open it again
  const [askedAt, setAskedAt] = useState(asked ? loc.key : null)
  if (asked && askedAt !== loc.key) { setAskedAt(loc.key); setReviewing(true) }
  if (!settings) return <section id="ac-panel" className="ac-panel" role="tabpanel"><PageLoading title="Loading income & expenses" /></section>

  const who = (id) => { const m = (members || []).find((x) => x.memberId === id); return m ? mv(m.memberName, 'name') : '' }
  const goal = (type) => (goalList || []).find((g) => g.goalType === type && g.isActive !== false)
  const emGoal = goal('Emergency Fund'), retGoal = goal('Retirement')
  const months = Number(emGoal?.emergencyMonths) || 6
  const started = b.income.length > 0 || b.expenses.length > 0

  async function save(type, row) {
    const key = type === 'income' ? 'income' : 'expenses', list = b[key]
    const line = { ...row, checked: ymd() }   // saved now, so confirmed today
    const next = { ...b, [key]: row.id ? list.map((r) => (r.id === row.id ? line : r)) : [...list, { ...line, id: newId(type[0]) }] }
    showBlockUI('Saving...')
    try {
      await updateSettings({ [BUDGET_KEY]: budgetValue(next) })
      showToast(row.id ? 'Saved' : `${type === 'income' ? 'Income' : 'Expense'} added`)
      setForm(null)
    } catch (err) {
      showToast(err.message || 'Could not save', 'error')
    } finally { hideBlockUI() }
  }
  async function remove(type, row) {
    if (!(await confirm(`Take ${row.name} out of your ${type === 'income' ? 'income' : 'expenses'}?`, { title: 'Remove', confirmLabel: 'Remove' }))) return
    const key = type === 'income' ? 'income' : 'expenses'
    showBlockUI('Removing...')
    try {
      await updateSettings({ [BUDGET_KEY]: budgetValue({ ...b, [key]: b[key].filter((r) => r.id !== row.id) }) })
      showToast('Removed')
      setForm(null)
    } catch (err) {
      showToast(err.message || 'Could not remove', 'error')
    } finally { hideBlockUI() }
  }

  /** the check: new amounts and whose, the lines that stopped taken out; every line looked at is confirmed today */
  async function saveCheck(edits) {
    const today = ymd()
    const fix = (list) => list.filter((r) => !edits[r.id]?.removed).map((r) => {
      const e = edits[r.id]
      return e ? { ...r, amount: e.amount, ...(e.member ? { member: e.member } : {}), checked: today } : r
    })
    const changed = Object.keys(edits).filter((id) => edits[id].changed).length
    showBlockUI('Saving...')
    try {
      await updateSettings({ [BUDGET_KEY]: budgetValue({ income: fix(b.income), expenses: fix(b.expenses) }) })
      showToast(changed ? `Saved ${changed} change${changed === 1 ? '' : 's'}` : 'Checked: all still right')
      setReviewing(false)
    } catch (err) {
      showToast(err.message || 'Could not save', 'error')
    } finally { hideBlockUI() }
  }

  // after retiring: what the home spends for life, less the rent or pension that keeps coming; what ends later counts only
  // while it lasts (utils/retireNeed.js; without a retirement goal, only what has no end)
  const nd = need || retireNeed({ b, auto, by: {}, gone }, { from: '2100-01-01' })
  const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '')
  const when = retireYear ? ` (${retireYear})` : ''
  const after = {
    title: nd.spend > 0 && nd.pay === 0 ? `After you retire${when}: rent or pension pays for everything` : `After you retire${when}: ${nd.inc > 0 ? 'your savings pay ' : ''}${exactINR(nd.pay)} a month${nd.inc > 0 ? '' : ', for life'}`,
    text: ["In today's money.", nd.inc > 0 && `You will spend ${exactINR(nd.spend)} a month and ${exactINR(nd.inc)} keeps coming in (${list(nd.incNames.slice(0, 3))}).`,
      nd.some.length > 0 && `${list(nd.some.slice(0, 3).map((x) => `${x.name} (${untilText(x.end)})`))} ${nd.some.length > 1 ? 'count' : 'counts'} only while ${nd.some.length > 1 ? 'they last' : 'it lasts'}.`,
      'What ends before then, term cover and work travel are left out.',
      Number(retGoal?.monthlyExpenses) > 0 && `Your retirement goal uses ${exactINR(Number(retGoal.monthlyExpenses))} a month.`].filter(Boolean).join(' '),
  }

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-budget">
      <Stats items={[
        { label: 'Take-home', value: t.income > 0 ? short(t.income) : null, unit: '/mo', empty: 'Not added' },
        { label: 'Spending', value: t.out > 0 ? short(t.out) : null, unit: '/mo', empty: 'Not added' },
        { label: t.income > 0 && t.spare < 0 ? 'Short' : 'Left over', value: t.income > 0 ? short(Math.abs(t.spare)) : null, unit: '/mo', tone: t.spare < 0 ? 'rose' : undefined, empty: '—' },
      ]} />

      {t.income > 0 && <Flow t={t} />}

      {check.rows.length > 0 && (
        <div className="ie-chk">
          <CalendarCheck aria-hidden="true" />
          <span><b>Check your income and expenses</b>
            <small>{[check.stale > 0 && `${check.stale} ${check.stale === 1 ? 'amount' : 'amounts'} not checked in 6 months`,
              check.whose > 0 && `${check.whose === 1 ? '1 income doesn\'t' : `${check.whose} incomes don't`} say whose`].filter(Boolean).join(' · ')}</small></span>
          <button type="button" className="ac-add" onClick={() => setReviewing(true)}>Check now</button>
        </div>
      )}

      <div className="ie-main">
      {!started ? (
        <div className="ie-intro">
          <b>Add your monthly income and expenses</b>
          <p>It takes two minutes, and your plans then use your real numbers instead of guesses:</p>
          <ul>
            <li><LifeBuoy /><span><b>Emergency fund</b> sized to {months} months of what you really spend</span></li>
            <li><Palmtree /><span><b>Retirement</b> counts only what your savings must pay: rent and pension are taken off, and school fees or loans count only while they last.</span></li>
            <li><PiggyBank /><span><b>Each month</b>: what is left after spending, EMIs and what you invest</span></li>
          </ul>
          <p className="dim">EMIs, insurance premiums and SIPs are already filled in below from your other pages. It all stays in your own Google Sheet.</p>
          <div className="ie-introb">
            <button type="button" className="ac-add" onClick={() => setForm({ type: 'income' })}><Plus />Add income</button>
            <button type="button" className="ie-ghost" onClick={() => setForm({ type: 'expense' })}><Plus />Add expense</button>
          </div>
        </div>
      ) : (
        <div className="ie-plans">
          <h3>What this means for your plans</h3>
          {t.out > 0 && <Plan icon={LifeBuoy} title={`Emergency fund: ${exactINR(t.out * months)}`}
            text={`${months} months of spending, EMIs and premiums included.${Number(emGoal?.targetAmount) > 0 ? ` Your Emergency Fund goal is ${exactINR(Number(emGoal.targetAmount))}.` : ''}`} />}
          {t.out > 0 && <Plan icon={Palmtree} title={after.title} text={after.text} />}
          {t.income > 0 && <Plan icon={Landmark} tone={t.spare <= 0 || t.emiShare > EMI_COMFORT ? 'amb' : undefined}
            title={t.spare <= 0 ? 'No room for a new EMI' : t.emiOk > 0 ? `A new EMI up to ${exactINR(Math.floor(t.emiOk / 100) * 100)} a month fits` : t.emiStretch > 0 ? `A new EMI fits only if you cut SIPs` : 'No room for a new EMI within 40%'}
            text={[
              t.spare <= 0 ? 'Spending, EMIs and what you invest already use all your take-home, so a new loan would leave you short every month.'
                : t.emiOk > 0 ? 'Keeps your SIPs going and all EMIs within 40% of take-home, a common comfort limit (banks often lend up to 50 to 60%).'
                  : t.emiStretch > 0 ? `Up to ${exactINR(Math.floor(t.emiStretch / 100) * 100)} a month, only by cutting SIPs, which pushes your goals back.` : '',
              t.emiOk > 0 && t.emiStretch > t.emiOk ? `Up to ${exactINR(Math.floor(t.emiStretch / 100) * 100)} only by cutting SIPs, which pushes your goals back.` : '',
              t.emi > 0 ? `Your EMIs today are ${Math.round(t.emiShare * 100)}% of take-home${t.emiShare > EMI_COMFORT ? ', above the usual 40%' : ''}.` : '',
            ].filter(Boolean).join(' ')} />}
          {t.income > 0 && <Plan icon={PiggyBank} tone={t.spare < 0 ? 'rose' : undefined}
            title={t.spare >= 0 ? `${exactINR(t.spare)} a month is left over` : `${exactINR(-t.spare)} a month more than you take home`}
            text={t.spare >= 0 ? 'After spending, EMIs, premiums and what you invest every month.' : 'Spending, EMIs, premiums and investing add up to more than your take-home. Check the amounts, or what can wait.'} />}
        </div>
      )}

      {/* one compact table: what comes in, what goes out, what is invested, what is left (a month; a year on wider screens) */}
      <div className="ie-tbl" role="table" aria-label="Income and expenses">
        <div className="ie-th" role="row"><span role="columnheader">Every month</span><span role="columnheader" className="n">a month</span><span role="columnheader" className="n y">a year</span></div>

        <Group title="Take-home" total={t.income} onAdd={() => setForm({ type: 'income' })} tone="in"
          empty="Salary, business or freelance earnings, rent, pension: what reaches the bank, after tax and PF.">
          {[...b.income.filter(live), ...b.income.filter((r) => !live(r))].map((r) => (
            <Line key={r.id} name={r.name || kindName(INCOME_KINDS, r.kind)} ended={!live(r)} month={perMonth(r)}
              warn={gone(r) ? 'Whose now? Not counted' : live(r) && needsWhose(r) ? 'Whose?' : ''}
              note={[gone(r) ? `${who(r.member) || 'Someone'} is no longer in Members` : who(r.member), gone(r) ? '' : live(r) ? tillShort(r.till, retireFor(r)) : endedText(r)].filter(Boolean).join(' · ')}
              onClick={() => setForm({ type: 'income', row: r })} />
          ))}
        </Group>

        <Group title="Expenses" total={t.out} onAdd={() => setForm({ type: 'expense' })} tone="out" empty="Groceries, rent, school fees… Add what the family spends.">
          {[['Household', b.expenses.filter((r) => live(r) && !EDU.has(r.kind))], ["Kids' education", b.expenses.filter((r) => live(r) && EDU.has(r.kind))]].map(([label, rows]) => rows.length > 0 && (
            <Sub key={label} title={label} total={rows.reduce((x, r) => x + perMonth(r), 0)}>
              {rows.map((r) => <Line key={r.id} name={r.name || kindName(EXPENSE_KINDS, r.kind)} month={perMonth(r)} note={tillShort(r.till, retireFor(r))} onClick={() => setForm({ type: 'expense', row: r })} />)}
            </Sub>
          ))}
          {[['emi', 'EMIs', '/accounts/loans'], ['premium', 'Insurance premiums', '/accounts/insurance']].map(([g, label, to]) => {
            const rows = auto.filter((r) => r.group === g)
            return rows.length > 0 && (
              <Sub key={g} title={label} total={rows.reduce((x, r) => x + r.month, 0)}>
                {rows.map((r) => <Line key={r.key} name={r.name} month={r.month} onClick={() => navigate(to)}
                  note={[g === 'premium' ? (r.sub || '').split(' · ')[0] : r.sub, r.endText === 'until you retire' ? tillShort('retire', retireYear) : r.endText === 'always' ? '' : r.endText].filter(Boolean).join(' · ')} />)}
              </Sub>
            )
          })}
          {b.expenses.some((r) => !live(r)) && (
            <Sub title="Ended" note="not counted">
              {b.expenses.filter((r) => !live(r)).map((r) => <Line key={r.id} ended name={r.name || kindName(EXPENSE_KINDS, r.kind)} month={perMonth(r)} note={gone(r) ? `${who(r.member) || 'Someone'} is no longer in Members` : endedText(r)} onClick={() => setForm({ type: 'expense', row: r })} />)}
            </Sub>
          )}
        </Group>

        <Group title="Investing" total={t.invest} tone="inv" empty="No SIPs or monthly contributions yet: SIPs come from Mutual Funds (your CAMS statement, or the SIP on a fund), PPF, NPS and RD from Other Investments.">
          {auto.filter((r) => r.group === 'invest').map((r) => (
            <Line key={r.key} name={r.name} note={r.key === 'sip' ? r.sub.replace(', from your statement', '') : String(r.name).toLowerCase().includes(String(r.sub || '').toLowerCase()) ? '' : r.sub} month={r.month}
              onClick={() => navigate(r.key === 'sip' ? '/investments/mutual-funds' : '/investments/other')} />
          ))}
        </Group>

        {t.income > 0 && (
          <div className={`ie-left${t.spare < 0 ? ' short' : ''}`} role="row">
            <span role="cell">{t.spare < 0 ? 'Short every month' : 'Left over'}</span>
            <b role="cell" className="n">{rs(Math.abs(t.spare))}</b>
            <b role="cell" className="n y">{rs(Math.abs(t.spare) * 12)}</b>
          </div>
        )}
      </div>
      <p className="ie-foot">EMIs and premiums come from Loans and Insurance, SIPs from Mutual Funds: tap one to change it there.
        {(otherInvList || []).some((i) => /^(epf|vpf)\b/i.test(i.investmentType || '') && isHeld(i)) ? ' EPF is taken from the salary before it reaches the bank, so it is not counted.' : ''}</p>
      </div>
    </section>

    <Modal open={reviewing && check.rows.length > 0} onClose={() => setReviewing(false)} title="Check your income and expenses">
      {reviewing && check.rows.length > 0 && <CheckLines rows={check.rows} members={members || []} mv={mv} retireYear={retireYear} onSave={saveCheck} onCancel={() => setReviewing(false)} />}
    </Modal>

    <Modal open={!!form} onClose={() => setForm(null)} title={form ? `${form.row && (form.row.id || !plan) ? 'Edit' : 'Add'} ${form.type === 'income' ? 'income' : 'expense'}` : ''}>
      {form && <RowForm key={form.row?.id || `${form.type}:${form.kind || ''}`} type={form.type} initial={form.row} kind={form.kind} members={members || []} mv={mv} retireYear={retireYear}
        eduGoal={(goalList || []).some((g) => g.goalType === 'Child Education' && g.isActive !== false)}
        onSave={(row) => save(form.type, row)} onDelete={form.row && (form.row.id || !plan) ? () => remove(form.type, form.row) : undefined} onCancel={() => setForm(null)} />}
    </Modal>
  </>)
}

/** where the take-home goes, as one bar with its parts named under it */
function Flow({ t }) {
  const parts = PARTS.map(([k, label, c]) => [label, t[k], c]).filter(([, v]) => v > 0)
  const total = Math.max(t.income, t.out + t.invest)
  return (
    <div className="ie-flow">
      <div className="ie-bar" role="img" aria-label="Where your take-home goes">
        {parts.map(([label, v, c]) => <i key={label} style={{ width: `${(v / total) * 100}%`, background: c }} />)}
        {t.spare > 0 && <i style={{ width: `${(t.spare / total) * 100}%` }} className="left" />}
      </div>
      <div className="ie-legend n">
        {parts.map(([label, v, c]) => <span key={label}><u style={{ background: c }} />{label} <b>{Math.round((v / t.income) * 100)}%</b></span>)}
        {t.spare > 0 && <span><u className="left" />Left over <b>{Math.round((t.spare / t.income) * 100)}%</b></span>}
      </div>
    </div>
  )
}

function Plan({ icon: I, title, text, tone }) {
  return <div className={`ie-plan${tone ? ` ${tone}` : ''}`}><I /><span><b>{title}</b><small>{text}</small></span></div>
}

/** the table's amounts, in full so a column reads straight down: ₹1,56,000 */
const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
/** "until 2033", "until you retire", "" for always (short, for the table) */
const tillShort = (till, retireYear) => (till === 'retire' ? `until ${retireYear || 'you retire'}` : /^\d{4}$/.test(String(till || '')) ? `until ${till}` : '')

/** one part of the table: its title with the month's total (and an Add), then its lines */
function Group({ title, total, onAdd, tone, empty, children }) {
  const kids = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean)
  return (
    <div className={`ie-g ${tone || ''}`} role="rowgroup">
      <div className="ie-gh" role="row">
        <span role="cell"><b>{title}</b>{onAdd && <button type="button" className="ie-addl" onClick={onAdd}><Plus />Add</button>}</span>
        <b role="cell" className="n">{total > 0 ? rs(total) : '—'}</b>
        <b role="cell" className="n y">{total > 0 ? rs(total * 12) : ''}</b>
      </div>
      {kids.length ? kids : <p className="ie-none">{empty}</p>}
    </div>
  )
}
/** a sub-part (Household, EMIs…): a small heading with its total */
function Sub({ title, note, total, children }) {
  return (
    <div className="ie-sub" role="rowgroup">
      <div className="ie-sh" role="row"><span role="cell">{title}{note && <small> · {note}</small>}</span>
        <span role="cell" className="n">{total > 0 ? rs(total) : ''}</span><span role="cell" className="n y">{total > 0 ? rs(total * 12) : ''}</span></div>
      {children}
    </div>
  )
}
/** one line: name with a short note beside it, the month's amount, the year's */
function Line({ name, note, month, onClick, ended, warn }) {
  return (
    <button type="button" className={`ie-ln${ended ? ' ended' : ''}`} onClick={onClick} role="row">
      <span role="cell" className="nm"><span className="t">{name}</span>{warn && <small className="warn">{warn}</small>}{note && <small>{note}</small>}</span>
      <span role="cell" className="n">{rs(month)}</span>
      <span role="cell" className="n y">{rs(month * 12)}</span>
    </button>
  )
}

/** add or change one income or expense: what it is, how much (a month or a year) and until when */
function RowForm({ type, initial, kind: startKind, members, mv, retireYear, eduGoal, onSave, onDelete, onCancel }) {
  const kinds = type === 'income' ? INCOME_KINDS : EXPENSE_KINDS
  const defaults = (k) => {
    const d = kinds.find((x) => x[0] === k) || kinds[kinds.length - 1]
    return type === 'income' ? { per: d[3] || 'month', till: d[2] } : { per: d[2], till: d[3] }
  }
  const active = members.filter((m) => m.status !== 'Inactive')
  const first = initial || (() => { const k = startKind || 'other', d = defaults(k); return { kind: k, name: startKind ? kindName(kinds, k) : '', member: active.length === 1 ? active[0].memberId : '', amount: '', per: d.per, till: d.till } })()
  const [f, setF] = useState({ ...first, amount: first.amount === '' ? '' : String(first.amount), year: /^\d{4}$/.test(String(first.till || '')) ? String(first.till) : '',
    tillKind: /^\d{4}$/.test(String(first.till || '')) || first.till === '' ? 'year' : first.till })
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})   // per / until changed by hand: a new kind no longer resets them
  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); if (k === 'per' || k === 'tillKind') setTouched((t) => ({ ...t, [k]: true })) }
  // a kind's usual "a month / a year" and "until when", for a new line the person has not set by hand
  const withDefaults = (p, k) => {
    if (initial || k === p.kind) return { ...p, kind: k }
    const d = defaults(k)
    return { ...p, kind: k, per: touched.per ? p.per : d.per, tillKind: touched.tillKind ? p.tillKind : (d.till === '' ? 'year' : d.till) }
  }
  const pickKind = (k) => setF((p) => ({ ...withDefaults(p, k), name: kindName(kinds, k) }))
  // typed: the name as typed, counted under the kind its words point to (none: Other); "Salary Ananya" also says whose
  const typeName = (v, k) => setF((p) => ({ ...withDefaults(p, k), name: v, member: p.member || (type === 'income' ? guessMember(v, active) : '') }))
  const earned = type === 'income' && EARNED.has(f.kind)   // income from work: whose it is must be known
  const now = new Date().getFullYear()
  const tills = type === 'income' ? [['retire', 'Until I retire'], ['always', 'Always'], ['year', 'Until a year']] : [['always', 'Always'], ['retire', 'Until I retire'], ['year', 'Until a year']]

  function submit() {
    const e = {}
    const amount = Number(String(f.amount).replace(/[,₹\s]/g, ''))
    if (!String(f.name || '').trim()) e.name = type === 'income' ? 'Pick one, or type what it is' : 'Pick one, or type what it is for'
    if (!(amount > 0)) e.amount = 'Enter the amount'
    if (earned && !f.member) e.member = 'Pick whose income this is'
    if (f.tillKind === 'year' && !(/^\d{4}$/.test(f.year) && +f.year >= now && +f.year <= now + 80)) e.year = `A year from ${now}`
    setErrors(e)
    if (Object.keys(e).length) return
    onSave({ id: initial?.id, kind: f.kind, name: (f.name || '').trim() || kindName(kinds, f.kind), member: type === 'income' ? f.member || '' : '', amount, per: f.per,
      till: f.tillKind === 'year' ? f.year : f.tillKind })
  }

  return (
    <div className="space-y-4 ie-form">
      <div className={type === 'income' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
        <FormField label={type === 'income' ? 'What is it' : 'What for'} required error={errors.name}>
          <KindCombo kinds={kinds} words={KIND_WORDS[type]} icons={ICON[type]} fallbackIcon={Receipt} name={f.name} kind={f.kind}
            placeholder={type === 'income' ? 'Salary, rent, pension…' : 'Groceries, school fees, petrol…'}
            groupOf={type === 'expense' ? (k) => (EDU.has(k) ? "Kids' education" : 'Household') : null}
            onPick={pickKind} onType={typeName} />
        </FormField>
        {type === 'income' && (
          <FormField label={earned ? 'Whose' : 'Whose (optional)'} required={earned} error={errors.member}>
            <FormSelect value={f.member} onChange={(v) => set('member', v)} placeholder={earned ? 'Pick one' : 'The family'} options={active.map((m) => ({ value: m.memberId, label: mv(m.memberName, 'name') }))} />
          </FormField>
        )}
      </div>
      <FormField label={type === 'income' ? 'Take-home: what reaches your bank' : 'Amount'} required error={errors.amount}>
        <div className="ie-amt">
          <FormInput type="number" inputMode="numeric" value={f.amount} onChange={(v) => set('amount', v)} placeholder={type === 'income' ? (f.per === 'year' ? 'e.g., 1800000' : 'e.g., 150000') : (f.per === 'year' ? 'e.g., 120000' : 'e.g., 15000')} />
          <div className="ie-seg" role="radiogroup" aria-label="How often">
            {[['month', 'a month'], ['year', 'a year']].map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={f.per === k} onClick={() => set('per', k)}>{label}</button>)}
          </div>
        </div>
        {type === 'income' && IRREGULAR.has(f.kind) && <p className="ie-hint">Changes month to month? Give what you take home in a year, after tax. The app spreads it over 12 months.</p>}
        {f.per === 'year' && Number(f.amount) > 0 && <p className="ie-hint">{exactINR(Number(f.amount) / 12)} a month</p>}
      </FormField>
      <FormField label="Until when" error={errors.year}>
        <div className="ie-seg wide" role="radiogroup" aria-label="Until when">
          {tills.map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={f.tillKind === k} onClick={() => set('tillKind', k)}>{label}</button>)}
        </div>
        {f.tillKind === 'year' && <div className="ie-year"><FormInput type="number" inputMode="numeric" value={f.year} onChange={(v) => set('year', v)} placeholder={`e.g., ${now + 6}`} /></div>}
        <p className="ie-hint">{f.tillKind === 'retire' ? `Stops when you retire${retireYear ? ` (${retireYear}, from your retirement goal)` : ''}.`
          : f.tillKind === 'always' ? (type === 'income' ? 'Carries on after you retire, like rent or a pension.' : 'Carries on after you retire too.')
            : EDU.has(f.kind) ? 'The year the youngest child finishes.' : 'The last year you expect it.'}</p>
        {f.kind === 'college' && eduGoal && <p className="ie-hint">Saving now for college later? That is your Child Education goal. Add college fees here only while you are paying them.</p>}
      </FormField>
      <FormActions bar onCancel={onCancel} onSubmit={submit} submitLabel={initial ? 'Save' : 'Add'} onDelete={onDelete} deleteLabel="Remove" />
    </div>
  )
}

/**
 * "Check your income and expenses": the lines not confirmed for 6 months (or never), and income from work that does not
 * say whose it is. Each shows its amount, ready to correct; income from work asks whose (guessed from its name when it
 * names one person). "Stopped?" takes a line out. Saving confirms every line here today, changed or not.
 */
function CheckLines({ rows, members, mv, onSave, onCancel }) {
  const active = members.filter((m) => m.status !== 'Inactive')
  const [v, setV] = useState(() => Object.fromEntries(rows.map(({ r, whose }) => [r.id, {
    amount: String(r.amount),
    member: whose ? guessMember(r.name, active) || (active.length === 1 ? active[0].memberId : '') : '',
    removed: false,
  }])))
  const [errors, setErrors] = useState({})
  const set = (id, k, val) => setV((p) => ({ ...p, [id]: { ...p[id], [k]: val } }))
  const amountOf = (id) => Number(String(v[id].amount).replace(/[,₹\s]/g, ''))
  const isChanged = ({ r }) => v[r.id].removed || amountOf(r.id) !== Number(r.amount)   // whose is saved too, but is not counted
  const changed = rows.filter(isChanged).length
  const who = (id) => { const m = members.find((x) => x.memberId === id); return m ? mv(m.memberName, 'name').split(' ')[0] : '' }
  const when = (r) => {
    const m = monthsSinceCheck(r)
    return m == null ? 'not checked yet' : `${r.checked ? 'checked' : 'added'} ${agoText(m)}`
  }

  function submit() {
    const e = {}
    rows.forEach(({ r, whose }) => {
      if (v[r.id].removed) return
      if (!(amountOf(r.id) > 0)) e[`${r.id}:a`] = 'Enter the amount'
      if (whose && !v[r.id].member) e[`${r.id}:m`] = 'Pick whose income this is'
    })
    setErrors(e)
    if (Object.keys(e).length) return
    onSave(Object.fromEntries(rows.map((x) => [x.r.id, { amount: amountOf(x.r.id), member: x.whose ? v[x.r.id].member : '', removed: v[x.r.id].removed, changed: isChanged(x) }])))
  }

  const groups = [['income', 'Income'], ['expense', 'Expenses']].map(([k, label]) => [label, rows.filter((x) => x.type === k)]).filter(([, l]) => l.length)
  return (
    <div className="ie-rv">
      <p className="ie-rv-in">Pay and prices change. Correct any amount that is different now. The rest are saved as still right.</p>
      {groups.map(([label, list]) => (
        <div key={label} className="ie-rv-g">
          <h4>{label}</h4>
          {list.map(({ r, type, stale, whose }) => {
            const x = v[r.id]
            const name = r.name || kindName(type === 'income' ? INCOME_KINDS : EXPENSE_KINDS, r.kind)
            return (
              <div key={r.id} className={`ie-rv-r${x.removed ? ' off' : ''}`}>
                <div className="ie-rv-n">
                  <b>{name}</b>
                  <small>{x.removed ? 'Taken out when you save' : [!whose && who(r.member), stale ? when(r) : ''].filter(Boolean).join(' · ')}
                    <button type="button" className="ie-rv-stop" onClick={() => set(r.id, 'removed', !x.removed)}>{x.removed ? 'Undo' : 'Stopped?'}</button></small>
                  {whose && !x.removed && (
                    <label className="ie-rv-who"><span>Whose</span>
                      <FormSelect value={x.member} onChange={(val) => set(r.id, 'member', val)} placeholder="Pick one" options={active.map((m) => ({ value: m.memberId, label: mv(m.memberName, 'name') }))} />
                    </label>
                  )}
                  {errors[`${r.id}:m`] && <p className="cf-field-error text-xs text-rose-500">{errors[`${r.id}:m`]}</p>}
                </div>
                <div className="ie-rv-a">
                  <FormInput type="number" inputMode="numeric" value={x.amount} onChange={(val) => set(r.id, 'amount', val)} disabled={x.removed} aria-label={`${name}, ${r.per === 'year' ? 'a year' : 'a month'}`} />
                  <small>{amountOf(r.id) > 0 ? `${rs(amountOf(r.id))} ` : ''}{r.per === 'year' ? 'a year' : 'a month'}</small>
                  {errors[`${r.id}:a`] && <p className="cf-field-error text-xs text-rose-500">{errors[`${r.id}:a`]}</p>}
                </div>
              </div>
            )
          })}
        </div>
      ))}
      <FormActions bar onCancel={onCancel} onSubmit={submit} submitLabel={changed ? `Save ${changed} change${changed === 1 ? '' : 's'}` : 'All still right'} />
    </div>
  )
}

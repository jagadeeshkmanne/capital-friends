// Family & accounts › Income & expenses: the money that comes in and goes out each month, so the plans fit real life.
//   Top: take-home, spending (expenses + EMIs + premiums) and what is left, then one bar of where the take-home goes.
//   "What this means for your plans": the emergency fund, what carries on after retiring, what is left each month.
//   Then one compact table, a line per item with its amount a month (and a year on a wider screen): the family's income
//   (after tax) and expenses added here, and what the app fills in from the other pages (EMIs, premiums, SIPs,
//   PPF/NPS/RD contributions), which is changed on those pages. Left over at the bottom.
// Saved in the Settings tab (utils/budget.js), so it needs no new set-up and works for every existing user.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Briefcase, Building2, House, Palmtree, Percent, Wallet, Store, Laptop, HeartHandshake, BookOpen, ShoppingCart, Zap, Wifi, HandHeart, School, GraduationCap, Fuel, HeartPulse,
  Users, CreditCard, Utensils, Receipt, Landmark, PiggyBank, LifeBuoy, Plus } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import Modal, { FormField, FormInput, FormSelect, FormActions } from '../../components/Modal'
import PageLoading from '../../components/PageLoading'
import { Stats } from './AccountCard'
import { exactINR } from './accountKit'
import { formatINR } from '../../data/familyData'
import { budgetValue, newId, perMonth, INCOME_KINDS, EXPENSE_KINDS, IRREGULAR, EDU, EMI_COMFORT, kindName, BUDGET_KEY } from '../../utils/budget'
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

  const { b, auto, t, retireYear, live } = useBudget()
  const navigate = useNavigate()
  if (!settings) return <section id="ac-panel" className="ac-panel" role="tabpanel"><PageLoading title="Loading income & expenses" /></section>

  const who = (id) => { const m = (members || []).find((x) => x.memberId === id); return m ? mv(m.memberName, 'name') : '' }
  const goal = (type) => (goalList || []).find((g) => g.goalType === type && g.isActive !== false)
  const emGoal = goal('Emergency Fund'), retGoal = goal('Retirement')
  const months = Number(emGoal?.emergencyMonths) || 6
  const started = b.income.length > 0 || b.expenses.length > 0

  async function save(type, row) {
    const key = type === 'income' ? 'income' : 'expenses', list = b[key]
    const next = { ...b, [key]: row.id ? list.map((r) => (r.id === row.id ? row : r)) : [...list, { ...row, id: newId(type[0]) }] }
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

  // loans still running after retiring are part of what carries on: say which
  const lateEmi = auto.filter((r) => r.group === 'emi' && r.after > 0).map((r) => `${r.name} EMI (${r.endText})`)

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-budget">
      <Stats items={[
        { label: 'Take-home', value: t.income > 0 ? short(t.income) : null, unit: '/mo', empty: 'Not added' },
        { label: 'Spending', value: t.out > 0 ? short(t.out) : null, unit: '/mo', empty: 'Not added' },
        { label: t.income > 0 && t.spare < 0 ? 'Short' : 'Left over', value: t.income > 0 ? short(Math.abs(t.spare)) : null, unit: '/mo', tone: t.spare < 0 ? 'rose' : undefined, empty: '—' },
      ]} />

      {t.income > 0 && <Flow t={t} />}

      <div className="ie-main">
      {!started ? (
        <div className="ie-intro">
          <b>Add your monthly income and expenses</b>
          <p>It takes two minutes, and your plans then use your real numbers instead of guesses:</p>
          <ul>
            <li><LifeBuoy /><span><b>Emergency fund</b> sized to {months} months of what you really spend</span></li>
            <li><Palmtree /><span><b>Retirement</b> counts only what carries on after you retire. School fees, term cover and loans that end before then are left out.</span></li>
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
          {t.out > 0 && <Plan icon={Palmtree} title={`After you retire${retireYear ? ` (${retireYear})` : ''}: ${exactINR(t.after)} a month carries on`}
            text={`In today's money. School fees, term cover, work travel and loans that end before then are left out.${lateEmi.length ? ` It includes your ${lateEmi.join(' and ')}.` : ''}${Number(retGoal?.monthlyExpenses) > 0 ? ` Your retirement goal uses ${exactINR(Number(retGoal.monthlyExpenses))} a month.` : ''}`} />}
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
              note={[who(r.member), live(r) ? tillShort(r.till, retireYear) : `ended ${r.till === 'retire' ? retireYear || '' : r.till}`].filter(Boolean).join(' · ')}
              onClick={() => setForm({ type: 'income', row: r })} />
          ))}
        </Group>

        <Group title="Expenses" total={t.out} onAdd={() => setForm({ type: 'expense' })} tone="out" empty="Groceries, rent, school fees… Add what the family spends.">
          {[['Household', b.expenses.filter((r) => live(r) && !EDU.has(r.kind))], ["Kids' education", b.expenses.filter((r) => live(r) && EDU.has(r.kind))]].map(([label, rows]) => rows.length > 0 && (
            <Sub key={label} title={label} total={rows.reduce((x, r) => x + perMonth(r), 0)}>
              {rows.map((r) => <Line key={r.id} name={r.name || kindName(EXPENSE_KINDS, r.kind)} month={perMonth(r)} note={tillShort(r.till, retireYear)} onClick={() => setForm({ type: 'expense', row: r })} />)}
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
              {b.expenses.filter((r) => !live(r)).map((r) => <Line key={r.id} ended name={r.name || kindName(EXPENSE_KINDS, r.kind)} month={perMonth(r)} note={`ended ${r.till === 'retire' ? retireYear || '' : r.till}`} onClick={() => setForm({ type: 'expense', row: r })} />)}
            </Sub>
          )}
        </Group>

        <Group title="Investing" total={t.invest} tone="inv" empty="No SIPs or monthly contributions yet: SIPs come from your CAMS statement, PPF, NPS and RD from Other Investments.">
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
      <p className="ie-foot">EMIs and premiums come from Loans and Insurance, SIPs from your CAMS statement: tap one to change it there.
        {(otherInvList || []).some((i) => /^(epf|vpf)\b/i.test(i.investmentType || '') && i.status !== 'Inactive') ? ' EPF is taken from the salary before it reaches the bank, so it is not counted.' : ''}</p>
      </div>
    </section>

    <Modal open={!!form} onClose={() => setForm(null)} title={form ? `${form.row ? 'Edit' : 'Add'} ${form.type === 'income' ? 'income' : 'expense'}` : ''}>
      {form && <RowForm key={form.row?.id || `${form.type}:${form.kind || ''}`} type={form.type} initial={form.row} kind={form.kind} members={members || []} mv={mv} retireYear={retireYear}
        eduGoal={(goalList || []).some((g) => g.goalType === 'Child Education' && g.isActive !== false)}
        onSave={(row) => save(form.type, row)} onDelete={form.row ? () => remove(form.type, form.row) : undefined} onCancel={() => setForm(null)} />}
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
function Line({ name, note, month, onClick, ended }) {
  return (
    <button type="button" className={`ie-ln${ended ? ' ended' : ''}`} onClick={onClick} role="row">
      <span role="cell" className="nm"><span className="t">{name}</span>{note && <small>{note}</small>}</span>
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
  const first = initial || (() => { const k = startKind || kinds[0][0], d = defaults(k); return { kind: k, name: kindName(kinds, k), member: '', amount: '', per: d.per, till: d.till } })()
  const [f, setF] = useState({ ...first, amount: first.amount === '' ? '' : String(first.amount), year: /^\d{4}$/.test(String(first.till || '')) ? String(first.till) : '',
    tillKind: /^\d{4}$/.test(String(first.till || '')) || first.till === '' ? 'year' : first.till })
  const [errors, setErrors] = useState({})
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const pickKind = (k) => {
    const d = defaults(k)
    setF((p) => ({ ...p, kind: k, name: !p.name || p.name === kindName(kinds, p.kind) ? kindName(kinds, k) : p.name, per: initial ? p.per : d.per,
      tillKind: initial ? p.tillKind : (d.till === '' ? 'year' : d.till) }))
  }
  const now = new Date().getFullYear()
  const tills = type === 'income' ? [['retire', 'Until I retire'], ['always', 'Always'], ['year', 'Until a year']] : [['always', 'Always'], ['retire', 'Until I retire'], ['year', 'Until a year']]

  function submit() {
    const e = {}
    const amount = Number(String(f.amount).replace(/[,₹\s]/g, ''))
    if (!(amount > 0)) e.amount = 'Enter the amount'
    if (f.tillKind === 'year' && !(/^\d{4}$/.test(f.year) && +f.year >= now && +f.year <= now + 80)) e.year = `A year from ${now}`
    setErrors(e)
    if (Object.keys(e).length) return
    onSave({ id: initial?.id, kind: f.kind, name: (f.name || '').trim() || kindName(kinds, f.kind), member: type === 'income' ? f.member || '' : '', amount, per: f.per,
      till: f.tillKind === 'year' ? f.year : f.tillKind })
  }

  return (
    <div className="space-y-4 ie-form">
      <FormField label={type === 'income' ? 'What is it' : 'What for'}>
        <div className="ie-kinds">
          {kinds.map(([k, name]) => {
            const I = ICON[type][k] || Receipt
            return <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => pickKind(k)}><I />{name}</button>
          })}
        </div>
      </FormField>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Name">
          <FormInput value={f.name} onChange={(v) => set('name', v)} placeholder={kindName(kinds, f.kind)} />
        </FormField>
        {type === 'income' && (
          <FormField label="Whose (optional)">
            <FormSelect value={f.member} onChange={(v) => set('member', v)} placeholder="The family" options={members.filter((m) => m.status !== 'Inactive').map((m) => ({ value: m.memberId, label: mv(m.memberName, 'name') }))} />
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

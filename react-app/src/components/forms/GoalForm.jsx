import { readGoalExtras, REPEAT_OPTIONS, PAY_OPTIONS, payYearsOf, defaultPayYears, retPayOf } from '../../utils/goalExtras'
import { retireNeed, retirementTarget, payForLife, payAt, extraOf, monthIndex, untilText } from '../../utils/retireNeed'
import { getSWR, LIFE_EXPECTANCY } from '../../utils/retirementSwr'
import { useState, useMemo, useEffect } from 'react'
import { ChevronRight, ChevronLeft, Target, DollarSign, CheckCircle2, TrendingUp, AlertTriangle, Info } from 'lucide-react'
import { FormField, FormInput, FormDateInput, FormSelect, FormTextarea, FormActions, DeleteButton } from '../Modal'
import { useData } from '../../context/DataContext'
import { formatINR } from '../../data/familyData'
import { getGoalAllocation } from '../../data/glidePath'
import { useMask } from '../../context/MaskContext'
import { planOne } from '../../utils/goalFlow'
import { useBudget, budgetFor } from '../../hooks/useBudget'

const GOAL_TYPES = [
  'Retirement', 'Emergency Fund', 'Child Education', 'Home Purchase',
  'Car', 'Travel', 'Wedding', 'Custom',
].map((t) => ({ value: t, label: t }))

// Default inflation & CAGR per goal type (India-specific)
const TYPE_DEFAULTS = {
  'Retirement':      { inflation: 6,  cagr: 12 },
  'Emergency Fund':  { inflation: 0,  cagr: 7  },
  'Child Education': { inflation: 10, cagr: 12 },
  'Home Purchase':   { inflation: 8,  cagr: 12 },
  'Wedding':         { inflation: 6,  cagr: 12 },
  'Car':             { inflation: 5,  cagr: 10 },
  'Travel':          { inflation: 6,  cagr: 10 },
  'Custom':          { inflation: 6,  cagr: 12 },
}

const STEPS = [
  { label: 'Basics', icon: Target },
  { label: 'Financials', icon: DollarSign },
  { label: 'Review', icon: CheckCircle2 },
]

// Safe Withdrawal Rate based on post-retirement duration (assumes life expectancy 85): utils/retirementSwr.js, shared
// with the retirement buckets so they read the same spending back from the target

// Extract DOB from member dynamicFields (checks common key names)
const DOB_KEYS = ['dob', 'date of birth', 'dateofbirth', 'birthday', 'birth date', 'date_of_birth']
function getMemberDOB(member) {
  if (!member?.dynamicFields) return null
  const key = Object.keys(member.dynamicFields).find(k => DOB_KEYS.includes(k.toLowerCase().trim()))
  if (!key) return null
  const d = new Date(member.dynamicFields[key])
  return isNaN(d.getTime()) ? null : d
}

// yyyy-mm-dd of a date in the person's own time zone (the day a retirement goal's expenses are "today")
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Age instead of date of birth: a whole age is saved as 1 January of the birth year (current year - age),
// so retirement falls on 1 January of the retirement year. A date of birth saved earlier is kept as it is.
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
function ageToApproxDob(age) {
  const a = Math.floor(Number(age))
  if (!(a > 0 && a < 110)) return ''
  return `${new Date().getFullYear() - a}-01-01`
}
function dobToAge(dob) {
  if (!dob) return ''
  const d = new Date(dob)
  return isNaN(d.getTime()) ? '' : String(Math.floor((Date.now() - d.getTime()) / YEAR_MS))
}

function toDateInputValue(value) {
  if (!value) return ''
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10)
  const date = new Date(value)
  return isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

function findGoalMember(initial, members) {
  const list = members || []
  if (initial?.familyMemberId) {
    const byId = list.find((member) => member.memberId === initial.familyMemberId)
    if (byId) return byId
  }

  const savedName = String(initial?.familyMemberName || initial?.familyMember || '').trim().toLowerCase()
  if (savedName) {
    const byName = list.find((member) => String(member.memberName || '').trim().toLowerCase() === savedName)
    if (byName) return byName
  }

  if (!savedName || savedName === 'family' || savedName === 'self') {
    return list.find((member) => String(member.relationship || '').toLowerCase() === 'self') || null
  }
  return null
}

function retirementAgeAtDate(dob, targetDate) {
  if (!dob || !targetDate) return ''
  const birth = new Date(dob)
  const target = new Date(targetDate)
  if (isNaN(birth.getTime()) || isNaN(target.getTime())) return ''
  const age = Math.round((target.getTime() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
  return age > 0 ? String(age) : ''
}

// under a goal's monthly expenses: where the number came from, or a link to use the one from Income & expenses
function BudgetHint({ budget, type, value, onUse }) {
  if (type !== 'Retirement' && type !== 'Emergency Fund') return null
  const n = budgetFor(budget, type)
  const what = type === 'Retirement' ? 'what you will spend every month for life' : 'what you spend a month, EMIs and premiums included'
  const text = (v) => (v < 100000 ? `₹${v.toLocaleString('en-IN')}` : formatINR(v))
  if (!n) return <p className="text-xs text-[var(--text-dim)] mt-1">Tip: add your income and expenses (Family → Income & expenses) and this fills in by itself.</p>
  if (String(n) === String(value)) return <p className="text-xs text-[var(--text-muted)] mt-1">From your Income & expenses: {what}. Change it if you like.</p>
  return (
    <p className="text-xs text-[var(--text-muted)] mt-1">Your Income & expenses says {text(n)} ({what}).{' '}
      <button type="button" className="font-semibold text-[#5fe0bd] hover:underline" onClick={() => onUse(String(n))}>Use {text(n)}</button></p>
  )
}

const rs = (v) => (v < 100000 ? `₹${Math.round(v).toLocaleString('en-IN')}` : formatINR(v))

/** Retirement: rent or a pension pays part of the month, so savings pay only the rest */
function RetIncomeField({ value, onChange, need, left, error }) {
  const names = (need?.incNames || []).slice(0, 2).join(', ')
  return (
    <FormField label="Rent or pension that keeps coming" error={error}>
      <FormInput type="number" value={value} onChange={onChange} placeholder="a month, e.g., 12000" />
      {left > 0 && String(left) !== String(value) ? (
        <p className="text-xs text-[var(--text-muted)] mt-1">Your Income & expenses says {rs(left)} a month{names ? ` (${names})` : ''}.{' '}
          <button type="button" className="font-semibold text-[#5fe0bd] hover:underline" onClick={() => onChange(String(left))}>Count {rs(left)}</button></p>
      ) : left > 0 ? <p className="text-xs text-[var(--text-muted)] mt-1">From your Income & expenses{names ? `: ${names}` : ''}.</p>
        : <p className="text-xs text-[var(--text-dim)] mt-1">Rent, a pension, family support. Not interest on your own savings: that comes from the same money.</p>}
    </FormField>
  )
}

/** ... and what that leaves for savings to pay, with the lines that end later (school fees until 2032) */
function RetPaysLine({ ret, lines, on, onToggle }) {
  if (!ret || !(ret.spend > 0)) return null
  const later = lines.filter((x) => x.amount > 0), helps = lines.filter((x) => x.amount < 0)
  const say = (l) => l.slice(0, 3).map((x) => `${x.name} ${rs(Math.abs(x.amount))} a month ${untilText(x.end)}`).join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : '')
  return (
    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 space-y-1.5">
      <p className="text-[13px] text-[var(--text-secondary)]">{ret.inc > 0 ? <>{rs(ret.spend)} spent − {rs(ret.inc)} coming in = </> : null}<b className="text-[var(--text-primary)]">{ret.pay > 0 ? `your savings pay ${rs(ret.pay)} a month` : 'your savings pay nothing for life'}</b>{on && ret.now !== ret.pay ? `, ${rs(ret.now)} at first` : ''}</p>
      {lines.length > 0 && (
        <label className="flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
          <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" />
          <span>Count what ends later, only while it lasts: {[later.length ? say(later) : '', helps.length ? `${say(helps)} coming in` : ''].filter(Boolean).join('; ')}{on && Math.abs(ret.extra) >= 1000 ? <b className="text-[var(--text-secondary)]"> ({ret.extra > 0 ? '+' : '−'}{formatINR(Math.abs(ret.extra))} in all)</b> : ''}</span>
        </label>
      )}
    </div>
  )
}

export default function GoalForm({ initial, onSave, onDelete, onCancel, linkingContent, defaultType, live, submitLabel, pooled = false }) {
  const { mv } = useMask()
  const isEdit = !!initial
  const { activeMembers, settings, goalList } = useData()
  // Income & expenses: a new retirement or emergency fund goal starts from it (always editable)
  const budget = useBudget()
  // repeats / paid over years (kept in Settings → GoalExtras, see utils/goalExtras.js)
  const initEx = (initial?.goalId && readGoalExtras(settings)[initial.goalId]) || {}
  // a retirement goal's monthly amount as it was made: spending, rent / pension taken off, lines that end later
  const initPay = initial ? retPayOf(initial, initEx) : null
  // rent and pension from Income & expenses, less what another retirement goal (the other parent's) already counts
  const incLeft = (need) => {
    const all = readGoalExtras(settings)
    const used = (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false && g.goalId !== initial?.goalId).reduce((t, g) => t + (retPayOf(g, all[g.goalId])?.inc || 0), 0)
    return Math.max(0, (need?.inc || 0) - used)
  }
  const incNow = (type) => (type === 'Retirement' && budget?.started ? incLeft(retireNeed(budget)) : 0)
  const [repeat, setRepeat] = useState(String(initEx.repeat || 0))
  // an education goal starts at "Over 4 years" (college fees are paid a year at a time); any goal can change it
  const [payYears, setPayYears0] = useState(String(initial ? payYearsOf(initial, initial.goalId && readGoalExtras(settings)[initial.goalId]) : defaultPayYears({ goalType: defaultType })))
  const [payPicked, setPayPicked] = useState(false)
  const setPayYears = (v) => { setPayPicked(true); setPayYears0(v) }
  const memberOptions = (activeMembers || []).map((m) => ({
    value: m.memberId,
    label: m.relationship ? `${mv(m.memberName, 'name')} (${m.relationship})` : m.memberName,
  }))

  const [step, setStep] = useState(0)
  const [form, setForm] = useState(() => {
    if (isEdit) {
      // 0% is a choice too (only a missing value means 6%)
      const inflation = (initial.expectedInflation === null || initial.expectedInflation === undefined || initial.expectedInflation === '' || !Number.isFinite(Number(initial.expectedInflation)) ? 0.06 : Number(initial.expectedInflation)) * 100
      const cagr = (initial.expectedCAGR || 0.12) * 100

      // Use stored initialCost if available; fall back to reverse-calculating from inflated target
      let todaysCost = initial.initialCost || 0
      if (!todaysCost) {
        const yearsToGo = initial.targetDate
          ? Math.max(0, (new Date(initial.targetDate) - new Date()) / (365.25 * 24 * 60 * 60 * 1000))
          : 0
        const inflationRate = inflation / 100
        todaysCost = initial.targetAmount || 0
        if (inflationRate > 0 && yearsToGo > 0 && initial.goalType !== 'Emergency Fund') {
          todaysCost = initial.targetAmount / Math.pow(1 + inflationRate, yearsToGo)
        }
      }

      // Look up memberId from familyMemberName (backend only stores the name, not the ID)
      const matchedMember = findGoalMember(initial, activeMembers)

      // Back-calculate retirement age from targetDate + member DOB (retirementAge is not stored in GAS)
      let storedRetirementAge = ''
      if (initial.goalType === 'Retirement' && initial.targetDate) {
        const dob = getMemberDOB(matchedMember)
        if (dob) {
          storedRetirementAge = retirementAgeAtDate(dob, initial.targetDate)
        }
      }
      let editDob = ''
      if (initial.goalType === 'Retirement' && matchedMember) {
        const dob = getMemberDOB(matchedMember)
        if (dob) editDob = toDateInputValue(dob)
      }

      return {
        goalType: initial.goalType || '',
        goalName: initial.goalName || '',
        familyMemberId: matchedMember?.memberId || '',
        todaysCost: Math.round(todaysCost).toString(),
        targetDate: toDateInputValue(initial.targetDate),
        lumpsum: (initial.lumpsumInvested || 0).toString(),
        monthlySIP: (initial.monthlyInvestment || 0).toString(),
        inflation: inflation.toString(),
        cagr: cagr.toString(),
        priority: initial.priority || 'Medium',
        notes: initial.notes || '',
        // Retirement / Emergency specific
        monthlyExpenses: ((initPay ? initPay.spend : initial.monthlyExpenses) || '').toString(),
        otherIncome: initPay?.inc ? String(initPay.inc) : '',
        withLater: !!initPay?.some?.length,
        emergencyMonths: (initial.emergencyMonths || 6).toString(),
        // Retirement age
        retirementAge: (storedRetirementAge || initial.retirementAge || '').toString(),
        dob: toDateInputValue(initial.dob) || editDob,
        currentAge: dobToAge(toDateInputValue(initial.dob) || editDob) || (initial.retirementAge && initial.targetDate
          ? String(Math.max(0, Math.round(Number(initial.retirementAge) - Math.max(0, (new Date(initial.targetDate) - new Date()) / YEAR_MS))))
          : ''),
      }
    }

    return {
      goalType: defaultType || '', // a quick-start choice on the empty Goals page
      goalName: '',
      familyMemberId: '',
      todaysCost: '',
      targetDate: '',
      lumpsum: '',
      monthlySIP: '',
      inflation: '6',
      cagr: '12',
      priority: 'Medium',
      notes: '',
      monthlyExpenses: budgetFor(budget, defaultType) ? String(budgetFor(budget, defaultType)) : '',
      otherIncome: incNow(defaultType) ? String(incNow(defaultType)) : '',
      withLater: true,
      emergencyMonths: '6',
      retirementAge: '60',
      dob: '',
      currentAge: '',
    }
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  // picking the type of a new goal: retirement and emergency fund start their monthly expenses from Income & expenses
  // (unless something else was typed in)
  function pickType(v) {
    setForm((f) => {
      const was = budgetFor(budget, f.goalType), now = budgetFor(budget, v)
      const auto = !isEdit && (!f.monthlyExpenses || (was && f.monthlyExpenses === String(was)))
      const wasInc = incNow(f.goalType), nowInc = incNow(v), autoInc = !isEdit && (!f.otherIncome || (wasInc && f.otherIncome === String(wasInc)))
      return { ...f, goalType: v, monthlyExpenses: auto ? (now ? String(now) : '') : f.monthlyExpenses, otherIncome: autoInc ? (nowInc ? String(nowInc) : '') : f.otherIncome }
    })
    if (!payPicked) setPayYears0(String(defaultPayYears({ goalType: v }))) // education: over 4 years, until changed by hand
    setErrors((e) => ({ ...e, goalType: undefined }))
  }

  // "Your age today": keeps an approximate date of birth in step, so everything else works as before
  function setAge(val) {
    setForm((f) => ({ ...f, currentAge: val, dob: ageToApproxDob(val) }))
    setErrors((e) => ({ ...e, currentAge: undefined, targetDate: undefined }))
  }

  // Auto-set inflation & CAGR when goal type changes (only for new goals)
  useEffect(() => {
    if (isEdit || !form.goalType) return
    const defaults = TYPE_DEFAULTS[form.goalType] || TYPE_DEFAULTS['Custom']
    setForm((f) => ({
      ...f,
      inflation: defaults.inflation.toString(),
      cagr: defaults.cagr.toString(),
    }))
  }, [form.goalType, isEdit])

  const isRetirement = form.goalType === 'Retirement'
  const isEmergency = form.goalType === 'Emergency Fund'

  // Older goals did not persist retirement fields. Hydrate them from the
  // selected family member once member data is available.
  useEffect(() => {
    if (!isEdit || !isRetirement) return
    const member = findGoalMember(initial, activeMembers)
    const memberDob = getMemberDOB(member)
    const resolvedDob = toDateInputValue(initial?.dob) || toDateInputValue(memberDob)
    const resolvedAge = retirementAgeAtDate(resolvedDob, initial?.targetDate)
      || (initial?.retirementAge ? String(initial.retirementAge) : '')

    setForm((current) => {
      const next = { ...current }
      let changed = false
      if (!next.familyMemberId && member?.memberId) {
        next.familyMemberId = member.memberId
        changed = true
      }
      if (!next.dob && resolvedDob) {
        next.dob = resolvedDob
        if (!next.currentAge) next.currentAge = dobToAge(resolvedDob)
        changed = true
      }
      if (resolvedAge && next.retirementAge !== resolvedAge) {
        next.retirementAge = resolvedAge
        changed = true
      }
      return changed ? next : current
    })
  }, [activeMembers, initial, isEdit, isRetirement])

  // Retirement: derive member DOB + age for auto date calculation
  const selectedMember = isRetirement
    ? (activeMembers || []).find(m => m.memberId === form.familyMemberId)
    : null
  const memberDOB = selectedMember ? getMemberDOB(selectedMember) : null
  const effectiveDOB = memberDOB || (form.dob ? new Date(form.dob) : null)
  const memberCurrentAge = effectiveDOB
    ? Math.floor((Date.now() - effectiveDOB.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
    : null

  // Auto-set targetDate for Retirement when age inputs or member change
  useEffect(() => {
    if (!isRetirement) return
    const retAge = Number(form.retirementAge)
    if (!retAge || retAge <= 0) return

    if (memberDOB) {
      // Preferred: calculate from DOB
      const curAge = Math.floor((Date.now() - memberDOB.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      if (retAge <= curAge) {
        // Retire now — set target date to today
        setForm(f => ({ ...f, targetDate: new Date().toISOString().split('T')[0] }))
        return
      }
      const d = new Date(memberDOB)
      d.setFullYear(d.getFullYear() + retAge)
      setForm(f => ({ ...f, targetDate: d.toISOString().split('T')[0] }))
    } else {
      // Fallback: calculate from DOB input in form
      if (!form.dob) return
      const dobDate = new Date(form.dob)
      const curAge = Math.floor((Date.now() - dobDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      if (retAge <= curAge) {
        setForm(f => ({ ...f, targetDate: new Date().toISOString().split('T')[0] }))
        return
      }
      const d = new Date(dobDate)
      d.setFullYear(d.getFullYear() + retAge)
      setForm(f => ({ ...f, targetDate: d.toISOString().split('T')[0] }))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.retirementAge, form.dob, form.familyMemberId, isRetirement])

  // Retirement: what Income & expenses says savings must pay from that day (rent and pension off, lines that end later)
  const need = useMemo(() => (isRetirement && budget?.started ? retireNeed(budget, { from: form.targetDate, who: form.familyMemberId }) : null),
    [isRetirement, budget, form.targetDate, form.familyMemberId])
  // the lines that end later; with nothing in Income & expenses, the ones the goal was saved with
  const laterLines = useMemo(() => (need ? need.some : (initPay?.some || []).filter((x) => x.end >= monthIndex(new Date()))), [need]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Calculations ──
  const calc = useMemo(() => {
    const inflationRate = (Number(form.inflation) || 0) / 100
    const cagrRate = (Number(form.cagr) || 0) / 100
    const lumpsum = Number(form.lumpsum) || 0
    const monthlyExp = Number(form.monthlyExpenses) || 0
    const emoMonths = Number(form.emergencyMonths) || 6

    // Years to goal
    const yearsToGo = form.targetDate
      ? Math.max(0, (new Date(form.targetDate) - new Date()) / (365.25 * 24 * 60 * 60 * 1000))
      : 0
    const months = Math.round(yearsToGo * 12)

    // Calculate inflated target based on goal type
    let todaysCost = 0
    let inflatedTarget = 0
    let ret = null

    if (isRetirement) {
      // what savings pay a year for life ÷ the safe withdrawal rate (25x for 4%, 33x for 3%), and what ends later for the
      // months it lasts (utils/retireNeed.js)
      const p = { spend: monthlyExp, inc: Math.max(0, Number(form.otherIncome) || 0), some: form.withLater ? laterLines : [] }
      const day = form.targetDate ? new Date(form.targetDate) : new Date(), m0 = monthIndex(day > new Date() ? day : new Date())
      ret = { ...p, pay: payForLife(p), now: payAt(p, m0), extra: extraOf(p, m0) }
      todaysCost = retirementTarget({ ...p, retirementAge: Number(form.retirementAge) || 60, inflation: inflationRate, targetDate: form.targetDate }).today
      inflatedTarget = todaysCost * Math.pow(1 + inflationRate, yearsToGo)
    } else if (isEmergency) {
      todaysCost = monthlyExp * emoMonths
      inflatedTarget = todaysCost
    } else {
      todaysCost = Number(form.todaysCost) || 0
      inflatedTarget = inflationRate > 0 && yearsToGo > 0
        ? todaysCost * Math.pow(1 + inflationRate, yearsToGo)
        : todaysCost
    }

    inflatedTarget = Math.round(inflatedTarget)

    const linkedCurrentValue = isEdit ? (live ? Math.max(0, Number(live.has) || 0) : (Number(initial?.currentValue) || 0)) : 0
    // This goal on its own, on its own path (utils/goalFlow.js): the part in equity grows at the return typed here,
    // the part in debt at 7%, EPF / PPF / NPS at 8%, and less stays in equity as the date comes near. So the SIP and
    // the lump sum shown here are the same as the plan uses once the goal is saved.
    const n = isRetirement || isEmergency ? 1 : Math.max(1, Number(payYears) || 1)
    const shape = { goalType: form.goalType, expectedCAGR: cagrRate, expectedInflation: inflationRate, payYears: n }
    // a saved lump sum may already be part of the money the goal holds: the larger one counts, never both
    let existingValue = Math.max(linkedCurrentValue, lumpsum)
    // editing a goal in the money pool: what it really has today (its EPF / PPF / NPS too) and the SIP counted for it
    const pooled = !!live && isEdit && !isEmergency
    const lockedSip = pooled ? Math.max(0, Number(live.lockedSip) || 0) : 0
    if (pooled) existingValue = Math.max(0, Number(live.has) || 0)
    const one = planOne(shape, { years: yearsToGo, target: inflatedTarget, has: existingValue,
      locked: pooled ? live.locked : 0, lockedSip, sip: pooled ? Math.max(0, (Number(live.sip) || 0) - lockedSip) : 0 })
    // a few rupees short is on plan (the goal page's band)
    const short = one.lump > (pooled ? Math.max(1000, 0.02 * one.need) : 0.5)
    const requiredSIP = short ? Math.ceil(one.sip) : 0
    const requiredLumpsum = short ? Math.round(one.lump) : 0
    const coversGoal = pooled ? !short : existingValue > 0 && !short
    const futureExistingValue = Math.round(one.atDate)

    // Projection: what happens if you follow the required SIP
    const fvRequiredSIP = requiredSIP > 0 ? Math.max(0, one.atDateSip) : 0
    const planTotalInvested = Math.round(existingValue + requiredSIP * months)
    const planReturns = Math.round(inflatedTarget - planTotalInvested)

    const retAge = isRetirement ? (Number(form.retirementAge) || 60) : null
    const swr = isRetirement ? getSWR(retAge) : null
    const postRetYears = isRetirement ? Math.max(5, LIFE_EXPECTANCY - retAge) : null

    return {
      todaysCost, inflatedTarget, yearsToGo, months,
      existingValue, linkedCurrentValue,
      fvLumpsum: futureExistingValue,
      requiredSIP, fvRequiredSIP: Math.round(fvRequiredSIP),
      planTotalInvested, planReturns, lumpsumCoversGoal: coversGoal, requiredLumpsum,
      hasTarget: inflatedTarget > 0,
      swr, postRetYears, ret,
    }
  }, [form.todaysCost, form.targetDate, form.lumpsum,
      form.inflation, form.cagr, form.monthlyExpenses, form.otherIncome, form.withLater, laterLines, form.emergencyMonths,
      form.retirementAge, form.goalType, isRetirement, isEmergency, isEdit, initial?.currentValue, live?.has, live?.sip, live?.locked, live?.lockedSip, payYears])

  // ── Validation ──
  function validateStep(s) {
    const e = {}
    if (s === 0) {
      if (!form.goalType) e.goalType = 'Required'
      if (!form.goalName.trim()) e.goalName = 'Required'
    }
    if (s === 1) {
      if (!form.targetDate) e.targetDate = 'Required'
      if (isRetirement && !memberDOB && !form.dob && !form.targetDate) e.currentAge = 'Enter your age'
      if (isRetirement) {
        if (!form.retirementAge || Number(form.retirementAge) <= 0) e.retirementAge = 'Required'
        if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) e.monthlyExpenses = 'Required'
        else if (!(calc.todaysCost > 0)) e.otherIncome = 'This pays for all of it, so no retirement goal is needed'
      } else if (isEmergency) {
        if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) e.monthlyExpenses = 'Required'
      } else {
        if (!form.todaysCost || Number(form.todaysCost) <= 0) e.todaysCost = 'Must be > 0'
      }
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function validateAll() {
    const e = {}
    if (!form.goalType) e.goalType = 'Required'
    if (!form.goalName.trim()) e.goalName = 'Required'
    if (!form.targetDate) e.targetDate = 'Required'
    if (isRetirement && !memberDOB && !form.dob && !form.targetDate) e.currentAge = 'Enter your age'
    if (isRetirement) {
      if (!form.retirementAge || Number(form.retirementAge) <= 0) e.retirementAge = 'Required'
      if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) e.monthlyExpenses = 'Required'
      else if (!(calc.todaysCost > 0)) e.otherIncome = 'This pays for all of it, so no retirement goal is needed'
    } else if (isEmergency) {
      if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) e.monthlyExpenses = 'Required'
    } else {
      if (!form.todaysCost || Number(form.todaysCost) <= 0) e.todaysCost = 'Must be > 0'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function handleNext() {
    if (!validateStep(step)) return
    setStep((s) => Math.min(s + 1, 2))
  }

  // Signed in (`pooled`), the money and the SIPs are one pot for all goals: a goal has no SIP or lump sum of its own, so
  // the form shows none. A note says where the one amount for all goals is (the Goals page).

  async function handleSubmit() {
    if (!validateAll()) return
    const memberName = form.familyMemberId
      ? activeMembers.find((m) => m.memberId === form.familyMemberId)?.memberName || 'Family'
      : 'Family'
    setSaving(true)
    try {
      await onSave({
        goalType: form.goalType,
        goalName: form.goalName,
        familyMemberId: form.familyMemberId || '',
        familyMember: memberName,
        targetAmount: calc.inflatedTarget,
        targetDate: form.targetDate,
        priority: form.priority,
        notes: form.notes,
        expectedInflation: (Number(form.inflation) || 0) / 100,
        expectedCAGR: (Number(form.cagr) || 0) / 100,
        monthlyInvestment: calc.requiredSIP || 0,
        lumpsumInvested: Number(form.lumpsum) || 0,
        // retirement: what savings pay for life (rent and pension off); what it was made from is kept in the extras
        monthlyExpenses: isRetirement ? calc.ret.pay : isEmergency ? Number(form.monthlyExpenses) || 0 : undefined,
        emergencyMonths: isEmergency ? Number(form.emergencyMonths) || 6 : undefined,
        isRetirement: isRetirement,
        initialCost: (!isRetirement && !isEmergency) ? calc.todaysCost : undefined,
        retirementAge: isRetirement ? (Number(form.retirementAge) || undefined) : undefined,
        dob: isRetirement ? (form.dob || undefined) : undefined,
        // (only when the saved settings are loaded, so an early save can't wipe a goal's Repeats / Paid)
        _extras: initial && !settings ? undefined : isRetirement ? { repeat: 0, payYears: 1, asOf: localDay(new Date()), spend: calc.ret.spend, inc: calc.ret.inc, some: calc.ret.some, noInc: !(calc.ret.inc > 0) && !!initEx.noInc } : isEmergency ? { repeat: 0, payYears: 1 } : { repeat: Number(repeat) || 0, payYears: Number(payYears) || 1, picked: true, ...(initEx.orig ? { orig: initEx.orig } : {}) },
      })
    } finally { setSaving(false) }
  }

  // Computed for review
  const memberName = form.familyMemberId
    ? activeMembers.find((m) => m.memberId === form.familyMemberId)?.memberName || 'Family'
    : 'Family'

  // ── Link-only mode: skip form, show just the linking content ──
  if (linkingContent) return <>{linkingContent}</>

  // ── Edit mode: single form ──
  if (isEdit) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Goal Type" required error={errors.goalType}>
            <FormSelect value={form.goalType} onChange={pickType} options={GOAL_TYPES} placeholder="Select type..." />
          </FormField>
          <FormField label="Goal Name" required error={errors.goalName}>
            <FormInput sensitive value={form.goalName} onChange={(v) => set('goalName', v)} placeholder="e.g., Retirement Fund (2045)" />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="For" error={errors.familyMemberId}>
            <FormSelect value={form.familyMemberId} onChange={(v) => set('familyMemberId', v)} options={memberOptions} placeholder="Family (Default)" />
          </FormField>
          <FormField label={isRetirement ? 'Target Date (auto-calculated)' : 'Target Date'} required error={errors.targetDate}>
            {isRetirement
              ? <p className="text-sm font-semibold text-[var(--text-primary)] px-3 py-2 rounded-lg bg-[var(--bg-inset)]">{form.targetDate ? form.targetDate.split('T')[0] : '—'}</p>
              : <FormDateInput value={form.targetDate} onChange={(v) => set('targetDate', v)} maxDate={null} />}
          </FormField>
          {form.goalType === 'Child Education' && <ChildAgeHelper member={(activeMembers || []).find((m) => m.memberId === form.familyMemberId)} onDate={(v) => set('targetDate', v)} hasDate={!!initial?.targetDate} date={form.targetDate} />}
        </div>

        {/* Type-specific fields */}
        {(isRetirement || isEmergency) ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isRetirement && (
              <>
                <FormField label="Retire at Age" required error={errors.retirementAge}>
                  <FormInput type="number" value={form.retirementAge} onChange={(v) => set('retirementAge', v)} placeholder="60" />
                </FormField>
                {memberDOB ? (
                  <div className="flex flex-col justify-center px-3 py-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                    <p className="text-xs font-semibold text-emerald-400">DOB: {memberDOB.toISOString().split('T')[0]}</p>
                    <p className="text-xs text-[var(--text-muted)]">Age {memberCurrentAge} · Retiring in {Math.round(calc.yearsToGo)} yrs</p>
                  </div>
                ) : (
                  <FormField label="Your Age Today" required error={errors.currentAge}>
                    <FormInput type="number" value={form.currentAge} onChange={setAge} placeholder="e.g., 40" />
                    {form.currentAge && calc.yearsToGo > 0 && <p className="text-xs text-[var(--text-muted)] mt-1">Retiring in about {Math.round(calc.yearsToGo)} yrs</p>}
                  </FormField>
                )}
              </>
            )}
            <FormField label={isRetirement ? 'Monthly Expenses (Today)' : 'Monthly Expenses'} required error={errors.monthlyExpenses}>
              <FormInput type="number" value={form.monthlyExpenses} onChange={(v) => set('monthlyExpenses', v)} placeholder="e.g., 50000" />
              <BudgetHint budget={budget} type={form.goalType} value={form.monthlyExpenses} onUse={(v) => set('monthlyExpenses', v)} />
            </FormField>
            {isRetirement && <RetIncomeField value={form.otherIncome} onChange={(v) => set('otherIncome', v)} need={need} left={incLeft(need)} error={errors.otherIncome} />}
            {isRetirement && <div className="sm:col-span-2"><RetPaysLine ret={calc.ret} lines={laterLines} on={form.withLater} onToggle={(v) => set('withLater', v)} /></div>}
            {isEmergency && (
              <FormField label="Emergency Months">
                <FormInput type="number" value={form.emergencyMonths} onChange={(v) => set('emergencyMonths', v)} placeholder="6" />
              </FormField>
            )}
          </div>
        ) : (
          <FormField label="Today's Cost" required error={errors.todaysCost}>
            <FormInput type="number" value={form.todaysCost} onChange={(v) => set('todaysCost', v)} placeholder="e.g., 1000000" />
          </FormField>
        )}

        <div className={`grid grid-cols-1 ${pooled ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
          <FormField label="Inflation %">
            <FormInput type="number" value={form.inflation} onChange={(v) => set('inflation', v)} placeholder="6" />
          </FormField>
          <FormField label="Return on equity %">
            <FormInput type="number" value={form.cagr} onChange={(v) => set('cagr', v)} placeholder="12" />
          </FormField>
          {/* one pot: the money comes from Money for goals, not from an amount typed here */}
          {!pooled && (
            <FormField label="Lumpsum Invested">
              <FormInput type="number" value={form.lumpsum} onChange={(v) => set('lumpsum', v)} placeholder="0" />
            </FormField>
          )}
        </div>
        <ReturnHint />

        {/* Inflated target info */}
        {calc.hasTarget && (
          <InflatedInfo calc={calc} inflation={form.inflation} isRetirement={isRetirement} isEmergency={isEmergency} />
        )}

        {/* SIP projection + Glide Path (edit mode) */}
        {calc.hasTarget && calc.months > 0 ? (
          pooled ? <PotNote isEdit={isEdit} compact /> : <ProjectionPanel calc={calc} lumpsum={form.lumpsum} compact />
        ) : isRetirement && calc.hasTarget ? (
          <RetireNowPanel calc={calc} lumpsum={form.lumpsum} />
        ) : (
          <MissingFieldsHint form={form} isRetirement={isRetirement} isEmergency={isEmergency} calc={calc} />
        )}
        {calc.hasTarget && calc.yearsToGo > 0 && form.goalType && (
          <GlidePathRecommendation goalType={form.goalType} yearsLeft={calc.yearsToGo} payYears={Number(payYears) || 1} cagr={(Number(form.cagr) || 12) / 100} inflation={(Number(form.inflation) || 0) / 100} />
        )}

        {/* Linking section (passed from GoalsPage) */}
        {linkingContent}

        {!isRetirement && !isEmergency && form.goalType && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Repeats">
              <FormSelect value={repeat} onChange={setRepeat} options={REPEAT_OPTIONS} />
              <p className="text-[11px] text-[var(--text-dim)] mt-1">Yearly trip, school fees, insurance premium: when you close it, the next one is added for you.</p>
            </FormField>
            <FormField label="Withdraw">
              <FormSelect value={payYears} onChange={setPayYears} options={PAY_OPTIONS} />
              <p className="text-[11px] text-[var(--text-dim)] mt-1">College fees over 4 years: one payment a year from the goal date, each a little more than the last (fees rise with inflation). Each year's part gets its own safe / growth mix, so later years stay in growth longer and the goal needs less today.</p>
            </FormField>
          </div>
        )}
        <FormField label="Notes">
          <FormTextarea value={form.notes} onChange={(v) => set('notes', v)} placeholder="Optional notes..." rows={2} />
        </FormField>
        {!linkingContent && (
          <div className="flex items-center justify-between">
            {onDelete ? <DeleteButton onClick={onDelete} /> : <div />}
            <FormActions onCancel={onCancel} onSubmit={handleSubmit} submitLabel="Update Goal" loading={saving} />
          </div>
        )}
      </div>
    )
  }

  // ── Wizard mode: 3 steps ──
  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center gap-1 mb-2">
        {STEPS.map((s, i) => {
          const Icon = s.icon
          const isActive = i === step
          const isDone = i < step
          return (
            <div key={s.label} className="flex items-center flex-1">
              <button
                onClick={() => { if (i < step) setStep(i) }}
                className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  isActive ? 'text-teal-300' : isDone ? 'text-emerald-400 cursor-pointer' : 'text-[var(--text-dim)]'
                }`}
              >
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border ${
                  isActive ? 'border-teal-300 bg-teal-400/15' : isDone ? 'border-emerald-400 bg-emerald-500/15' : 'border-[var(--border)] bg-[var(--bg-inset)]'
                }`}>
                  {isDone ? <CheckCircle2 size={12} /> : <Icon size={12} />}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-px mx-2 ${isDone ? 'bg-emerald-400/40' : 'bg-[var(--border)]'}`} />
              )}
            </div>
          )
        })}
      </div>

      {/* Step 1: Basics */}
      {step === 0 && (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">Tell us about your financial goal</p>
          <FormField label="Goal Type" required error={errors.goalType}>
            <FormSelect value={form.goalType} onChange={pickType} options={GOAL_TYPES} placeholder="Select type..." />
          </FormField>
          {form.goalType && (
            <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-light)]">
              <TrendingUp size={12} className="text-[var(--text-dim)] shrink-0" />
              <p className="text-xs text-[var(--text-muted)]">
                Default: {TYPE_DEFAULTS[form.goalType]?.inflation || 6}% inflation, {TYPE_DEFAULTS[form.goalType]?.cagr || 12}% return on equity
                {isRetirement && ' · SWR-based corpus calculation'}
                {isEmergency && ' · No inflation applied'}
              </p>
            </div>
          )}
          <FormField label="Goal Name" required error={errors.goalName}>
            <FormInput sensitive value={form.goalName} onChange={(v) => set('goalName', v)} placeholder="e.g., Retirement Fund (2045)" />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="For" error={errors.familyMemberId}>
              <FormSelect value={form.familyMemberId} onChange={(v) => set('familyMemberId', v)} options={memberOptions} placeholder="Family (Default)" />
            </FormField>
          </div>
          {!isRetirement && !isEmergency && form.goalType && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Repeats">
                <FormSelect value={repeat} onChange={setRepeat} options={REPEAT_OPTIONS} />
                <p className="text-[11px] text-[var(--text-dim)] mt-1">Yearly trip, school fees, insurance premium: when you close it, the next one is added for you.</p>
              </FormField>
              <FormField label="Withdraw">
                <FormSelect value={payYears} onChange={setPayYears} options={PAY_OPTIONS} />
                <p className="text-[11px] text-[var(--text-dim)] mt-1">College fees over 4 years: one payment a year from the goal date, each a little more than the last (fees rise with inflation). Each year's part gets its own safe / growth mix, so later years stay in growth longer and the goal needs less today.</p>
              </FormField>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Financials + Live Calculator */}
      {step === 1 && (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">
            {isRetirement ? 'Set your retirement timeline and monthly expenses' :
             isEmergency ? 'Set your emergency fund requirements' :
             'Set your target and investment plan'}
          </p>

          {/* Target Date + Type-specific primary fields */}
          {(isRetirement || isEmergency) ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isRetirement ? (
                <>
                  {/* Retire at Age + Current Age (if no DOB) */}
                  <FormField label="Retire at Age" required error={errors.retirementAge}>
                    <FormInput type="number" value={form.retirementAge} onChange={(v) => set('retirementAge', v)} placeholder="60" />
                  </FormField>
                  {memberDOB ? (
                    <div className="flex flex-col justify-center px-3 py-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                      <p className="text-xs font-semibold text-emerald-400">DOB detected</p>
                      <p className="text-xs text-[var(--text-muted)]">Currently {memberCurrentAge} yrs · Retiring in {Math.round(calc.yearsToGo)} yrs</p>
                    </div>
                  ) : (
                    <FormField label="Your Age Today" required error={errors.currentAge}>
                      <FormInput type="number" value={form.currentAge} onChange={setAge} placeholder="e.g., 40" />
                      {form.currentAge && calc.yearsToGo > 0 && <p className="text-xs text-[var(--text-muted)] mt-1">Retiring in about {Math.round(calc.yearsToGo)} yrs</p>}
                    </FormField>
                  )}
                  <FormField label="Target Date (auto-calculated)" error={errors.targetDate}>
                    <p className="text-sm font-semibold text-[var(--text-primary)] px-3 py-2 rounded-lg bg-[var(--bg-inset)]">{form.targetDate ? form.targetDate.split('T')[0] : '—'}</p>
                  </FormField>
                  <FormField label="Monthly Expenses (Today)" required error={errors.monthlyExpenses}>
                    <FormInput type="number" value={form.monthlyExpenses} onChange={(v) => set('monthlyExpenses', v)} placeholder="e.g., 50000" />
                    <BudgetHint budget={budget} type={form.goalType} value={form.monthlyExpenses} onUse={(v) => set('monthlyExpenses', v)} />
                  </FormField>
                  <RetIncomeField value={form.otherIncome} onChange={(v) => set('otherIncome', v)} need={need} left={incLeft(need)} error={errors.otherIncome} />
                  <div className="sm:col-span-2"><RetPaysLine ret={calc.ret} lines={laterLines} on={form.withLater} onToggle={(v) => set('withLater', v)} /></div>
                </>
              ) : (
                <>
                  <FormField label="Target Date" required error={errors.targetDate}>
                    <FormDateInput value={form.targetDate} onChange={(v) => set('targetDate', v)} maxDate={null} />
                  </FormField>
                  <FormField label="Monthly Expenses (Today)" required error={errors.monthlyExpenses}>
                    <FormInput type="number" value={form.monthlyExpenses} onChange={(v) => set('monthlyExpenses', v)} placeholder="e.g., 50000" />
                    <BudgetHint budget={budget} type={form.goalType} value={form.monthlyExpenses} onUse={(v) => set('monthlyExpenses', v)} />
                  </FormField>
                  <FormField label="Emergency Fund (Months)">
                    <FormInput type="number" value={form.emergencyMonths} onChange={(v) => set('emergencyMonths', v)} placeholder="6" />
                  </FormField>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {form.goalType === 'Child Education' && <ChildAgeHelper member={(activeMembers || []).find((m) => m.memberId === form.familyMemberId)} onDate={(v) => set('targetDate', v)} hasDate={!!initial?.targetDate} date={form.targetDate} />}
              <FormField label="Target Date" required error={errors.targetDate}>
                <FormDateInput value={form.targetDate} onChange={(v) => set('targetDate', v)} maxDate={null} />
              </FormField>
              <FormField label="Today's Cost" required error={errors.todaysCost}>
                <FormInput type="number" value={form.todaysCost} onChange={(v) => set('todaysCost', v)} placeholder="e.g., 1000000" />
              </FormField>
            </div>
          )}

          {/* Inflation & CAGR */}
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Inflation Rate (%)${isEmergency ? ' — N/A' : ''}`}>
              <FormInput type="number" value={form.inflation} onChange={(v) => set('inflation', v)} placeholder="6" />
            </FormField>
            <FormField label="Expected return on equity %">
              <FormInput type="number" value={form.cagr} onChange={(v) => set('cagr', v)} placeholder="12" />
            </FormField>
          </div>
          <ReturnHint />

          {/* Inflated target info */}
          {calc.hasTarget && (
            <InflatedInfo calc={calc} inflation={form.inflation} isRetirement={isRetirement} isEmergency={isEmergency} />
          )}

          {/* Lumpsum investment (one pot: the money comes from Money for goals, not from an amount typed here) */}
          {!pooled && (
            <FormField label="Lumpsum You Plan to Invest (Optional)">
              <FormInput type="number" value={form.lumpsum} onChange={(v) => set('lumpsum', v)} placeholder="e.g., 500000" />
            </FormField>
          )}

          {/* What it takes: for all goals together (signed in), or this goal's SIP / lump sum (the public planner) */}
          {calc.hasTarget && calc.months > 0 ? (
            pooled ? <PotNote isEdit={isEdit} /> : <ProjectionPanel calc={calc} lumpsum={form.lumpsum} />
          ) : isRetirement && calc.hasTarget ? (
            <RetireNowPanel calc={calc} lumpsum={form.lumpsum} />
          ) : (
            <MissingFieldsHint form={form} isRetirement={isRetirement} isEmergency={isEmergency} calc={calc} />
          )}

          {/* Glide Path Recommendation */}
          {calc.hasTarget && calc.yearsToGo > 0 && form.goalType && (
            <GlidePathRecommendation goalType={form.goalType} yearsLeft={calc.yearsToGo} payYears={Number(payYears) || 1} cagr={(Number(form.cagr) || 12) / 100} inflation={(Number(form.inflation) || 0) / 100} />
          )}

          <FormField label="Notes">
            <FormTextarea value={form.notes} onChange={(v) => set('notes', v)} placeholder="Optional notes..." rows={2} />
          </FormField>
        </div>
      )}

      {/* Step 3: Review */}
      {step === 2 && (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">Review your goal before saving</p>

          <div className="bg-[var(--bg-inset)] rounded-lg border border-[var(--border-light)] p-4 space-y-3">
            <ReviewRow label="Goal" value={form.goalName} bold />
            <ReviewRow label="Type" value={form.goalType} color="emerald" />
            <ReviewRow label="Member" value={memberName} />

            <div className="border-t border-[var(--border-light)] pt-3 space-y-2">
              {(isRetirement || isEmergency) && (
                <ReviewRow label="Monthly Expenses" value={formatINR(Number(form.monthlyExpenses) || 0)} />
              )}
              {isRetirement && calc.ret?.inc > 0 && (
                <ReviewRow label="Rent / pension that keeps coming" value={`−${formatINR(calc.ret.inc)}`} />
              )}
              {isRetirement && calc.ret?.inc > 0 && (
                <ReviewRow label="Your savings pay a month" value={formatINR(calc.ret.pay)} bold />
              )}
              {isRetirement && calc.swr && (
                <ReviewRow label="SWR" value={`${calc.swr.pct}% (${calc.swr.multiplier}x · ${calc.postRetYears} yrs)`} color="emerald" />
              )}
              {isEmergency && (
                <ReviewRow label="Emergency Months" value={form.emergencyMonths} />
              )}
              {!isRetirement && !isEmergency && (
                <ReviewRow label="Today's Cost" value={formatINR(calc.todaysCost)} />
              )}
              <ReviewRow label="Inflation" value={`${form.inflation}% p.a.`} />
              <ReviewRow label="Return on equity" value={`${form.cagr}% p.a.`} />
              <ReviewRow label="Future Value (Inflated)" value={formatINR(calc.inflatedTarget)} bold color="emerald" />
            </div>

            <div className="border-t border-[var(--border-light)] pt-3 space-y-2">
              {!pooled && <ReviewRow label="Lumpsum" value={formatINR(Number(form.lumpsum) || 0)} />}
              {isRetirement && calc.months === 0 ? (
                <ReviewRow label="Needed now" value={formatINR(calc.requiredLumpsum)} color="emerald" />
              ) : pooled ? null : (
                <ReviewRow label="Required SIP" value={`${formatINR(calc.requiredSIP)}/mo`} color="emerald" />
              )}
              <ReviewRow label="Target Date" value={Number.isFinite(new Date(form.targetDate).getTime()) ? new Date(form.targetDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : form.targetDate} />
              <ReviewRow label="Time Remaining" value={calc.yearsToGo > 0 ? `${calc.yearsToGo.toFixed(1)} years` : '—'} />
            </div>
          </div>

          {/* Projection summary */}
          {calc.hasTarget && calc.months > 0 && (
            pooled ? <PotNote isEdit={isEdit} compact /> : <ProjectionPanel calc={calc} lumpsum={form.lumpsum} compact />
          )}
          {isRetirement && calc.hasTarget && calc.months === 0 && (
            <RetireNowPanel calc={calc} lumpsum={form.lumpsum} />
          )}

          {/* Glide Path on review */}
          {calc.hasTarget && calc.yearsToGo > 0 && form.goalType && (
            <GlidePathRecommendation goalType={form.goalType} yearsLeft={calc.yearsToGo} payYears={Number(payYears) || 1} cagr={(Number(form.cagr) || 12) / 100} inflation={(Number(form.inflation) || 0) / 100} />
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-light)]">
        <div>
          {step > 0 && (
            <button onClick={() => setStep((s) => s - 1)} className="flex items-center gap-1 px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-hover)] transition-colors">
              <ChevronLeft size={14} /> Back
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onCancel} className="px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-hover)] transition-colors">
            Cancel
          </button>
          {step < 2 ? (
            <button onClick={handleNext} className="flex items-center gap-1 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors">
              Next <ChevronRight size={14} />
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={saving} className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              {saving ? 'Saving...' : (submitLabel || 'Create Goal')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── Sub-components ── */

// Child Education: work out the target date from the child's age today and when the course starts
// (Indian academic year: courses start around June). Only the target date is saved.
const COURSES = [
  { value: '18', label: 'Graduation (B.Tech, MBBS, B.Com…) · starts at 18' },
  { value: '22', label: 'Post-graduation (M.Tech, MBA, MS…) · starts at 22' },
  { value: '15', label: 'Class 11–12 / coaching · starts at 15' },
]
function ChildAgeHelper({ member, onDate, hasDate, date }) {
  const dobAge = (() => { const d = getMemberDOB(member); return d ? dobToAge(toDateInputValue(d)) : '' })()
  const [age, setAge] = useState(dobAge || '')
  const [start, setStart] = useState('18')
  const [touched, setTouched] = useState(false) // an existing goal's date is changed only when you type here
  useEffect(() => { if (dobAge) setAge(dobAge) }, [dobAge])
  const years = Number(start) - Number(age)
  const ok = age !== '' && Number(age) >= 0 && Number(age) < 30
  const year = new Date().getFullYear() + Math.max(0, years)
  useEffect(() => { if (ok && (touched || !hasDate)) onDate(`${year}-06-01`) }, [ok, year, touched]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-inset)] p-3">
      <FormField label="Child's age today">
        <FormInput type="number" value={age} onChange={(v) => { setTouched(true); setAge(v) }} placeholder="e.g., 8" />
      </FormField>
      <FormField label="Course">
        <FormSelect value={start} onChange={(v) => { setTouched(true); setStart(v) }} options={COURSES} />
      </FormField>
      <p className="sm:col-span-2 text-xs text-[var(--text-muted)]">
        {ok && (touched || !hasDate) ? (years > 0 ? `Starts in about ${years} year${years > 1 ? 's' : ''}: target date set to June ${year}. You can still change the date.` : 'The course starts this year or has already started: target date set to June this year.') : hasDate && ok ? `Your saved date is kept${date && !isNaN(new Date(date)) ? ` (${new Date(date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}: your child will be about ${Number(age) + Math.round((new Date(date) - new Date()) / (365.25 * 864e5))} then)` : ''}. Change the age or course only if you want a new date.` : 'Enter the age to set the target date automatically, or pick the date yourself.'}
      </p>
    </div>
  )
}

function InflatedInfo({ calc, inflation, isRetirement, isEmergency }) {
  if (isEmergency) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/5 border border-blue-500/15">
        <p className="text-xs text-[var(--text-muted)]">
          Emergency Fund: <span className="font-bold text-[var(--text-primary)]">{formatINR(calc.inflatedTarget)}</span>
          <span className="text-[var(--text-dim)]"> (no inflation applied)</span>
        </p>
      </div>
    )
  }

  if (isRetirement && calc.swr) {
    // what savings pay a month (rent / pension taken off), today and grown to the retirement date; what ends later apart
    const grown = calc.todaysCost > 0 ? calc.inflatedTarget / calc.todaysCost : 1
    const monthlyExpNow = Math.round(calc.ret.pay)
    const monthlyExpAtRetirement = Math.round(calc.ret.pay * grown)
    const annualExpAtRetirement = monthlyExpAtRetirement * 12
    const laterAtRetirement = Math.round(calc.ret.extra * grown)
    const from = calc.ret.inc > 0 ? 'From your savings' : 'Monthly expenses'
    const retireAge = LIFE_EXPECTANCY - calc.postRetYears
    const isRetireNow = calc.yearsToGo < 0.1
    return (
      <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/15 p-3 space-y-3">
        <p className="text-sm font-bold uppercase tracking-wider text-emerald-400">Your Retirement Corpus</p>

        {/* Expense flow */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-dim)]">{from} <span className="text-[var(--text-muted)]">today</span></span>
            <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(monthlyExpNow)}/mo</span>
          </div>
          {!isRetireNow && (
            <>
              <div className="flex items-center gap-2 px-1">
                <div className="flex-1 border-t border-dashed border-emerald-500/30" />
                <span className="text-xs text-emerald-400 whitespace-nowrap">{inflation}% inflation × {calc.yearsToGo.toFixed(0)} yrs</span>
                <div className="flex-1 border-t border-dashed border-emerald-500/30" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--text-dim)]">{from} <span className="text-[var(--text-muted)]">at retirement (age {retireAge})</span></span>
                <span className="text-xs font-semibold text-amber-400 tabular-nums">{formatINR(monthlyExpAtRetirement)}/mo</span>
              </div>
            </>
          )}
        </div>

        {/* Corpus calc */}
        <div className="border-t border-emerald-500/15 pt-2.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">{isRetireNow ? 'Corpus needed now' : 'Corpus needed at retirement'}</p>
            <span className="text-sm font-bold text-emerald-400 tabular-nums shrink-0">{formatINR(calc.inflatedTarget)}</span>
          </div>
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 space-y-2">
            <p className="text-sm font-bold text-emerald-400 uppercase tracking-wider">What is Safe Withdrawal Rate (SWR)?</p>
            <p className="text-xs text-[var(--text-dim)] leading-relaxed">
              At retirement, a <span className="text-emerald-300 font-semibold">{calc.swr.pct}% starting withdrawal</span>{' '}
              provides about <span className="text-amber-400 font-semibold">{formatINR(annualExpAtRetirement)}/yr</span>.{' '}
              Later withdrawals may rise with inflation while the remaining corpus stays invested. Capital Friends uses{' '}
              <span className="text-[var(--text-muted)] font-semibold">{calc.postRetYears} years</span> (age {retireAge}→{LIFE_EXPECTANCY}) as the planning horizon; actual longevity depends on returns, inflation, fees, taxes, asset allocation and spending changes.
            </p>
            <p className="text-xs text-[var(--text-dim)]">
              Corpus = {formatINR(annualExpAtRetirement)}/yr ÷ {calc.swr.pct}%{Math.abs(laterAtRetirement) >= 1000 ? ` ${laterAtRetirement > 0 ? '+' : '−'} ${formatINR(Math.abs(laterAtRetirement))} for what ends later` : ''} ={' '}
              <span className="text-emerald-400 font-bold">{formatINR(calc.inflatedTarget)}</span>{' '}
              <span className="text-[var(--text-dim)]">({calc.swr.multiplier}× {calc.ret.inc > 0 ? 'what your savings pay in a year' : 'your annual expenses'})</span>
            </p>
          </div>
        </div>

        {/* SWR reference table — compact grid */}
        <div className="border-t border-emerald-500/15 pt-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-[var(--text-dim)] mb-2">Planning withdrawal assumptions by retirement horizon</p>
          <div className="grid grid-cols-5 gap-1 text-center">
            {SWR_TIERS.map((tier) => {
              const isActive = calc.postRetYears >= tier.postRet &&
                calc.postRetYears < (SWR_TIERS[SWR_TIERS.indexOf(tier) - 1]?.postRet ?? Infinity)
              return (
                <div key={tier.ageRange} className={`rounded px-1 py-1.5 text-xs space-y-0.5 ${
                  isActive ? 'bg-emerald-500/20' : ''}`}>
                  <div className={`font-semibold ${isActive ? 'text-emerald-300' : 'text-[var(--text-dim)]'}`}>{tier.ageRange}</div>
                  <div className={`font-bold ${isActive ? 'text-emerald-400' : 'text-[var(--text-dim)]'}`}>{tier.rate}</div>
                  <div className={isActive ? 'text-[var(--text-muted)]' : 'text-[var(--text-dim)]'}>{tier.multiplier}×</div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15">
      <div>
        <p className="text-sm font-semibold text-[var(--text-dim)] uppercase tracking-wider">Today's Cost</p>
        <p className="text-xs font-semibold text-[var(--text-secondary)]">{formatINR(calc.todaysCost)}</p>
      </div>
      <div className="text-center">
        <p className="text-xs text-[var(--text-dim)]">{inflation}% x {calc.yearsToGo.toFixed(1)}yrs</p>
        <ChevronRight size={12} className="text-emerald-400 mx-auto" />
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold text-emerald-400 uppercase tracking-wider">Future Value</p>
        <p className="text-xs font-bold text-[var(--text-primary)]">{formatINR(calc.inflatedTarget)}</p>
      </div>
    </div>
  )
}

// Retiring now (retirement age = current age): there is no time left for a SIP,
// so show what the corpus should be today, what is already there, and the gap.
function RetireNowPanel({ calc, lumpsum }) {
  const have = Math.max(calc.linkedCurrentValue || 0, Number(lumpsum) || 0)
  const gap = Math.max(0, calc.inflatedTarget - have)
  return (
    <div className="rounded-lg border p-3 space-y-2 bg-emerald-500/5 border-emerald-500/15">
      <p className="text-sm font-bold uppercase tracking-wider text-emerald-400">Retiring now</p>
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--text-dim)]">Corpus needed today</span>
        <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums">{formatINR(calc.inflatedTarget)}</span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--text-dim)]">{calc.linkedCurrentValue > 0 ? 'Linked investments' : 'Lumpsum you have'}</span>
        <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(have)}</span>
      </div>
      {gap > 0 ? (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-2 flex items-center justify-between gap-2">
          <p className="text-xs text-amber-300">Still needed now (no time left for a SIP)</p>
          <p className="text-sm font-bold text-amber-400 tabular-nums shrink-0">{formatINR(gap)}</p>
        </div>
      ) : (
        <p className="text-sm font-bold text-emerald-400">What you have covers this goal</p>
      )}
      <p className="text-xs text-[var(--text-dim)]">Link your investments to this goal, then see its buckets and monthly income in the retirement card on the Goals page.</p>
    </div>
  )
}

function MissingFieldsHint({ form, isRetirement, isEmergency, calc }) {
  const missing = []
  if (!form.targetDate) missing.push('Target Date')
  if (isRetirement) {
    if (!form.retirementAge || Number(form.retirementAge) <= 0) missing.push('Retirement Age')
    if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) missing.push('Monthly Expenses')
  } else if (isEmergency) {
    if (!form.monthlyExpenses || Number(form.monthlyExpenses) <= 0) missing.push('Monthly Expenses')
  } else {
    if (!form.todaysCost || Number(form.todaysCost) <= 0) missing.push("Today's Cost")
  }
  if (!form.inflation && form.inflation !== 0) missing.push('Inflation %')
  if (!form.cagr && form.cagr !== 0) missing.push('Return on equity %')

  if (missing.length === 0) return null
  return (
    <div className="rounded-lg border border-dashed border-[var(--border-light)] p-3 text-center">
      <p className="text-xs text-[var(--text-dim)]">
        Enter <span className="text-[var(--text-muted)] font-medium">{missing.join(', ')}</span> to see what it takes
      </p>
    </div>
  )
}

/** Under the return field: what the plan counts for the money that is not in equity. */
function ReturnHint() {
  return <p className="text-[11px] text-[var(--text-dim)] -mt-1.5">The return is for the part in equity. Debt is counted at 7% a year and EPF / PPF / NPS at 8%, and more moves to debt as the date comes near, so the plan does not promise too much.</p>
}

/**
 * Signed in: the money and the SIPs are one pot for all goals, so a goal has no SIP or lump sum of its own. The form
 * shows no amount to invest (a number here, next to the one on the Goals page, only confused people): a note says
 * where the one amount for all goals is.
 */
function PotNote({ isEdit, compact }) {
  return (
    <div className={`rounded-lg border ${compact ? 'p-3' : 'p-4'} bg-[var(--bg-inset)] border-[var(--border-light)] flex items-start gap-2.5`}>
      <Info size={15} className="text-[var(--accent-blue)] shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--text-primary)]">No SIP or lump sum is set for one goal</p>
        <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-relaxed">Your money and SIPs are shared by all your goals. After you {isEdit ? 'save the change' : 'save this goal'}, the Goals page shows what all goals together need: one lump sum, or one SIP a month, with the funds to put it in.</p>
      </div>
    </div>
  )
}

function ProjectionPanel({ calc, lumpsum, compact }) {
  const lsNum = Number(lumpsum) || 0
  const hasLinkedValue = calc.linkedCurrentValue > 0
  const fundingLabel = hasLinkedValue ? 'Current linked investments' : 'Lumpsum'
  const coveredLabel = hasLinkedValue
    ? 'Current linked investments cover this goal!'
    : 'Lumpsum alone covers this goal!'
  const sipLabel = hasLinkedValue ? 'Additional SIP' : 'SIP Required'
  const lumpsumLabel = hasLinkedValue || lsNum > 0 ? 'Additional Lumpsum' : 'Lumpsum Today'

  if (compact) {
    return (
      <div className="rounded-lg border p-3 bg-emerald-500/5 border-emerald-500/15">
        {calc.lumpsumCoversGoal ? (
          <div>
            <p className="text-sm font-bold text-emerald-400">{coveredLabel}</p>
            {hasLinkedValue && (
              <p className="mt-1 text-xs text-[var(--text-dim)]">
                {formatINR(calc.linkedCurrentValue)} linked is included in this projection.
              </p>
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-center">
                <p className="text-xs text-emerald-400 font-semibold mb-0.5">{sipLabel}</p>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">{formatINR(calc.requiredSIP)}<span className="text-xs font-normal">/mo</span></p>
              </div>
              <div className="text-center">
                <p className="text-xs text-amber-400 font-semibold mb-0.5">{lumpsumLabel}</p>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">{formatINR(calc.requiredLumpsum)}</p>
              </div>
            </div>
            {hasLinkedValue && (
              <p className="mt-2 text-center text-xs text-[var(--text-dim)]">
                After including {formatINR(calc.linkedCurrentValue)} already linked.
              </p>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-lg border p-4 space-y-3 bg-emerald-500/5 border-emerald-500/15">

      {/* Two options: SIP vs Lumpsum */}
      {calc.lumpsumCoversGoal ? (
        <div className="flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-400" />
          <p className="text-sm font-bold text-emerald-400">{coveredLabel}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg p-3 bg-emerald-500/10 border border-emerald-500/20 text-center">
            <p className="text-xs text-emerald-400 font-semibold mb-1">{sipLabel}</p>
            <p className="text-base font-bold text-[var(--text-primary)] tabular-nums">{formatINR(calc.requiredSIP)}<span className="text-xs font-normal text-[var(--text-dim)]">/mo</span></p>
          </div>
          <div className="rounded-lg p-3 bg-amber-500/10 border border-amber-500/20 text-center">
            <p className="text-xs text-amber-400 font-semibold mb-1">{lumpsumLabel}</p>
            <p className="text-base font-bold text-[var(--text-primary)] tabular-nums">{formatINR(calc.requiredLumpsum)}</p>
          </div>
        </div>
      )}

      {/* Breakdown */}
      {calc.planTotalInvested > 0 && (
        <div className="border-t border-[var(--border-light)] pt-3 space-y-1.5">
          {calc.existingValue > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-dim)]">{fundingLabel} {formatINR(calc.existingValue)} grows to</span>
              <span className="text-xs font-semibold text-emerald-400 tabular-nums">{formatINR(calc.fvLumpsum)}</span>
            </div>
          )}
          {calc.requiredSIP > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-dim)]">SIP {formatINR(calc.requiredSIP)}/mo × {calc.months} months</span>
              <span className="text-xs font-semibold text-blue-400 tabular-nums">{formatINR(calc.fvRequiredSIP)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-dim)]">Total You Invest</span>
            <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(calc.planTotalInvested)}</span>
          </div>
          {calc.planReturns > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-dim)]">Wealth Created</span>
              <span className="text-xs font-semibold text-emerald-400 tabular-nums">+{formatINR(calc.planReturns)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const SWR_TIERS = [
  { label: 'Retire ≤45', ageRange: '≤45', postRet: 40, rate: '3.0%', multiplier: '33×', note: 'Very early' },
  { label: 'Retire 46–50', ageRange: '46–50', postRet: 35, rate: '3.3%', multiplier: '30×', note: 'Early' },
  { label: 'Retire 51–60', ageRange: '51–60', postRet: 25, rate: '4.0%', multiplier: '25×', note: 'Standard' },
  { label: 'Retire 61–67', ageRange: '61–67', postRet: 18, rate: '5.0%', multiplier: '20×', note: 'Late' },
  { label: 'Retire 68+', ageRange: '68+', postRet: 0, rate: '6.0%', multiplier: '17×', note: 'Very late' },
]

function SWRPanel({ swr, postRetYears }) {
  return (
    <div className="sm:col-span-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15 px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold uppercase tracking-wider text-emerald-400">Why this corpus size?</p>
        <span className="text-xs font-bold text-[var(--text-primary)]">{swr.pct}% SWR · {swr.multiplier}×</span>
      </div>
      <p className="text-xs text-[var(--text-dim)] leading-relaxed">
        Your corpus must last <span className="text-[var(--text-muted)] font-semibold">~{postRetYears} years</span> (retire → age {LIFE_EXPECTANCY}).
        Capital Friends uses <span className="text-[var(--text-muted)] font-semibold">{swr.pct}%</span> as a planning assumption for this horizon, which produces a starting corpus of about <span className="text-[var(--text-muted)] font-semibold">{swr.multiplier}×</span> annual expenses.
        <span className="text-emerald-400"> This is a rule of thumb, not a guarantee; stress-test lower rates and review the plan regularly.</span>
      </p>

      {/* SWR reference table */}
      <div className="border-t border-emerald-500/15 pt-2">
        <p className="text-sm font-semibold uppercase tracking-wider text-[var(--text-dim)] mb-1.5">Planning withdrawal assumptions by retirement horizon</p>
        <div className="space-y-0.5">
          {SWR_TIERS.map((tier) => {
            const isActive = postRetYears >= tier.postRet &&
              postRetYears < (SWR_TIERS[SWR_TIERS.indexOf(tier) - 1]?.postRet ?? Infinity)
            return (
              <div key={tier.ageRange}
                className={`flex items-center justify-between px-2 py-1 rounded text-xs transition-colors ${
                  isActive ? 'bg-emerald-500/20 text-[var(--text-primary)]' : 'text-[var(--text-dim)]'
                }`}>
                <span className={isActive ? 'font-semibold' : ''}>{tier.ageRange}</span>
                <span className="flex items-center gap-3">
                  <span className={isActive ? 'text-emerald-400 font-bold' : ''}>{tier.rate}</span>
                  <span className={isActive ? 'font-bold' : ''}>{tier.multiplier} annual exp</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${isActive ? 'bg-emerald-500/30 text-emerald-300' : 'bg-[var(--bg-inset)] text-[var(--text-dim)]'}`}>
                    {tier.note}
                  </span>
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function GlidePathRecommendation({ goalType, yearsLeft, payYears = 1, cagr, inflation = 0 }) {
  const rec = getGoalAllocation({ goalType, payYears, expectedCAGR: cagr, expectedInflation: inflation }, yearsLeft)
  const labelColor = rec.label === 'Short-term' ? '#60a5fa'
    : rec.label === 'Medium-term' ? '#fbbf24'
    : rec.label === 'Long-term' ? '#34d399' : '#94a3b8'

  return (
    <div className="rounded-lg border p-3 space-y-2 bg-blue-500/5 border-blue-500/15">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp size={12} className="text-blue-400" />
          <span className="text-sm font-bold uppercase tracking-wider text-blue-400">Suggested Allocation</span>
        </div>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: `${labelColor}15`, color: labelColor }}>
          {rec.label}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-2 rounded-full overflow-hidden flex" style={{ background: 'var(--bg-inset)' }}>
          <div className="h-full rounded-l-full" style={{ width: `${rec.equity}%`, background: '#10b981' }} />
          <div className="h-full rounded-r-full" style={{ width: `${rec.debt}%`, background: '#60a5fa' }} />
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-xs text-[var(--text-dim)]">Equity {rec.equity}%</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-blue-400" />
            <span className="text-xs text-[var(--text-dim)]">Debt {rec.debt}%</span>
          </div>
        </div>
        <span className="text-xs text-[var(--text-dim)]">{yearsLeft.toFixed(1)} yrs</span>
      </div>
      <p className="text-xs text-[var(--text-dim)]">
        {rec.label === 'Safety' ? 'Keep in liquid/debt funds for instant access.' :
         rec.label === 'Short-term' ? 'Focus on debt/hybrid funds to preserve capital.' :
         rec.label === 'Medium-term' ? 'Balanced mix — gradually shift to debt as deadline nears.' :
         'Growth-oriented — can take higher equity exposure.'}
        {rec.parts && ` Paid over ${rec.parts.length} years: each year's part has its own mix (${rec.parts.map((p) => `year ${p.part} ${p.equity}%`).join(', ')} equity).`}
      </p>
    </div>
  )
}

function ReviewRow({ label, value, bold, color, badge }) {
  const textClass = color === 'emerald' ? 'text-emerald-400' :
    'text-[var(--text-primary)]'

  if (badge) {
    const badgeClass = badge === 'rose' ? 'bg-rose-500/15 text-rose-400' :
      badge === 'blue' ? 'bg-blue-500/15 text-blue-400' :
      'bg-amber-500/15 text-amber-400'
    return (
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--text-dim)]">{label}</span>
        <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${badgeClass}`}>{value}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-[var(--text-dim)]">{label}</span>
      <span className={`text-xs ${bold ? 'font-bold text-sm' : 'font-semibold'} ${textClass}`}>{value}</span>
    </div>
  )
}

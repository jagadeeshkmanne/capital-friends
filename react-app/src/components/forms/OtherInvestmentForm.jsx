import { useState, useEffect } from 'react'
import { useData } from '../../context/DataContext'
import { formatINR } from '../../data/familyData'
import { FormField, FormInput, FormSelect, FormTextarea, FormActions, DeleteButton, FormDateInput } from '../Modal'
import { useMask } from '../../context/MaskContext'
import { useFamily } from '../../context/FamilyContext'
import { useMetalPrices, metalLiveValue } from '../../utils/metals'
import { CONTRIB_TYPES_RE } from '../../utils/portfolioSip'
import { OFFICIAL_RATES } from '../../utils/fixedIncome'
import DocUploads from '../DocUploads'
import AskNote from '../AskNote'
import MoneyLentForm from './MoneyLentForm'
import NpsSchemes from './NpsSchemes'
import Payments from './Payments'
import { readPaid, packPaid, paidSum } from '../../utils/payments'
import BondForm from './BondForm'
import GoldBondForm from './GoldBondForm'
import DepositForm from './DepositForm'
import { isDepositType } from '../../utils/deposits'
import PpfForm from './PpfForm'
import { isPpfType } from '../../utils/ppf'
import { kindByKey, kindOf } from '../../utils/otherKinds'
import { isBondType } from '../../utils/bondType'
import { useNps } from '../../hooks/useNps'
import { npsHolding } from '../../utils/nps'

// a date from the form (yyyy-mm-dd) or the sheet (dd/mm/yyyy) as yyyy-mm-dd, so two dates compare
const dayKey = (v) => { const t = String(v || '').trim(), m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t.slice(0, 10) }

const INVESTMENT_TYPES = [
  { value: 'Cash / Savings', category: 'Cash' },
  { value: 'Fixed Deposit', category: 'Debt' },
  { value: 'Sweep-in FD', category: 'Cash' },
  { value: 'PPF', category: 'Debt' },
  { value: 'EPF', category: 'Debt' },
  { value: 'NPS', category: 'Debt' },
  { value: 'Sovereign Gold Bond', category: 'Gold' },
  { value: 'Physical Gold', category: 'Gold' },
  { value: 'Digital Gold', category: 'Gold' },
  { value: 'Real Estate', category: 'Property' },
  { value: 'Bonds', category: 'Debt' },
  { value: 'Recurring Deposit', category: 'Debt' },
  { value: 'Physical Silver', category: 'Silver' },
  { value: 'Digital Silver', category: 'Silver' },
  { value: 'Equity', category: 'Equity' },              // shares held elsewhere, foreign equity, PMS… (counted as equity)
  { value: 'ESOP / RSU', category: 'Equity' },
  { value: 'Unlisted Shares', category: 'Equity' },
  { value: 'Crypto', category: 'Alternative' },
  { value: 'Money lent', category: 'Lent' },          // to family or friends: its own form (MoneyLentForm), what is owed worked out daily
  { value: 'Other', category: 'Other' },
]

const LOAN_SUGGESTIONS = {
  'Real Estate': 'Home Loan',
}

const TYPE_WORDS = { 'Physical Gold': 'Jewellery, coins, bars', 'Digital Gold': 'Digital gold', 'Sovereign Gold Bond': 'Gold bond (SGB)', 'Physical Silver': 'Silver', 'Digital Silver': 'Digital silver', 'Fixed Deposit': 'Fixed deposit', 'Recurring Deposit': 'Recurring deposit', 'Unlisted Shares': 'Unlisted shares' }
const TYPE_OPTIONS = INVESTMENT_TYPES.map((t) => ({ value: t.value, label: t.value }))
const CATEGORY_OPTIONS = ['Equity', 'Debt', 'Cash', 'Gold', 'Silver', 'Property', 'Alternative', 'Other'].map((c) => ({ value: c, label: c }))
const STATUS_OPTIONS = [
  { value: 'Active', label: 'Active' },
  { value: 'Sold', label: 'Sold' },
  { value: 'Matured', label: 'Matured' },
  { value: 'Inactive', label: 'Inactive' },
]

// Gold/Silver purity factors
// factor = share of the 24K / 999 market rate (the live rate is already for 24K / 999)
const GOLD_PURITY = [
  { value: '24K', label: '24K (99.9%)', factor: 1 },
  { value: '22K', label: '22K (91.6%)', factor: 0.9166 },
  { value: '18K', label: '18K (75.0%)', factor: 0.75 },
  { value: '14K', label: '14K (58.5%)', factor: 0.585 },
]
const SILVER_PURITY = [
  { value: '999', label: '999 Fine (99.9%)', factor: 1 },
  { value: '925', label: '925 Sterling (92.5%)', factor: 0.925 },
]

function isGoldType(type) {
  return ['Physical Gold', 'Digital Gold', 'Sovereign Gold Bond'].includes(type)
}
function isSilverType(type) {
  return ['Physical Silver', 'Digital Silver'].includes(type) || (type && type.toLowerCase().includes('silver'))
}
function isMetalType(type) {
  return isGoldType(type) || isSilverType(type)
}

// dynamicFields may arrive as an object, a JSON string, or (older rows) a JSON string inside a JSON string
function parseDynamic(v) {
  try {
    let d = v || {}
    if (typeof d === 'string') d = JSON.parse(d)
    if (typeof d === 'string') d = JSON.parse(d)
    return d && typeof d === 'object' ? d : {}
  } catch { return {} }
}

export default function OtherInvestmentForm({ initial, onSave, onDelete, onCancel, presetType = '' }) {
  const { mv } = useMask()
  const { activeMembers, liabilityList } = useData()
  const { selectedMember } = useFamily()
  const isEdit = !!initial

  function getCategory(type) {
    return INVESTMENT_TYPES.find((t) => t.value === type)?.category || 'Other'
  }

  // Parse dynamic fields from initial data
  const initDynamic = parseDynamic(initial?.dynamicFields)

  const initType = initial?.investmentType || presetType || ''
  const isStandardType = !initType || INVESTMENT_TYPES.some(t => t.value === initType)

  const [form, setForm] = useState({
    investmentType: isStandardType ? initType : 'Other',
    investmentCategory: initial?.investmentCategory || (presetType ? getCategory(presetType) : ''),
    investmentName: initial?.investmentName || '',
    customType: isStandardType ? (initial?.customType || '') : initType,
    // whose it is: the person picked at the top of the app, or the only member, is filled in
    familyMemberId: initial?.familyMemberId || (selectedMember && selectedMember !== 'all' ? selectedMember : (activeMembers || []).length === 1 ? activeMembers[0].memberId : ''),
    investedAmount: initial?.investedAmount || '',
    currentValue: initial?.currentValue || '',
    linkedLiabilityIds: initial?.linkedLiabilityId ? initial.linkedLiabilityId.split(',').map(s => s.trim()).filter(Boolean) : [],
    status: initial?.status || 'Active',
    notes: initial?.notes || '',
  })

  // Metal-specific fields
  const [weightGrams, setWeightGrams] = useState(initDynamic.weightGrams || '')
  const [maturityDate, setMaturityDate] = useState(initDynamic.maturityDate || '')
  const [startDate, setStartDate] = useState(initDynamic.startDate || '')
  const [rate, setRate] = useState(initDynamic.interestRate ? String(initDynamic.interestRate) : '')
  const [monthly, setMonthly] = useState(initDynamic.monthlyContribution ? String(initDynamic.monthlyContribution) : '')
  const [purity, setPurity] = useState(initDynamic.purity || '')
  // NPS by its units: [{ id, units }], priced from NPS Trust's list
  const [schemes, setSchemes] = useState(Array.isArray(initDynamic.schemes) ? initDynamic.schemes : [])
  const isNps = /^nps$/i.test(form.investmentType || ''), nps = useNps(isNps)
  const npsNow = isNps && nps.rows ? npsHolding(schemes, nps.rows) : null
  // each payment with its date: what was put in is then worked out, and the yearly return
  const [paid, setPaid] = useState(() => readPaid(initDynamic)), putIn = isNps && paid.length ? Math.max(0, paidSum(paid)) : 0
  const isBond = isBondType(form.investmentType)
  const [calculatedValue, setCalculatedValue] = useState(null)
  const [showQuickLoan, setShowQuickLoan] = useState(false)
  const [quickLoan, setQuickLoan] = useState({
    lenderName: '',
    outstandingBalance: '',
    emiAmount: '',
    interestRate: '',
  })
  // Auto-calculate metal value from weight × purity × today's live rate (same rule as the list and the server)
  const metalPrices = useMetalPrices()
  useEffect(() => {
    if (!isMetalType(form.investmentType) || !weightGrams || Number(weightGrams) <= 0) {
      setCalculatedValue(null)
      return
    }
    const v = metalLiveValue(form.investmentType, { weightGrams: Number(weightGrams), purity }, metalPrices)
    setCalculatedValue(v > 0 ? v : null)
  }, [form.investmentType, weightGrams, purity, metalPrices])

  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function setType(val) {
    setForm((f) => ({ ...f, investmentType: val, investmentCategory: getCategory(val) }))
    setErrors((e) => ({ ...e, investmentType: undefined }))
  }

  function setQL(key, val) {
    setQuickLoan((f) => ({ ...f, [key]: val }))
  }

  function validate() {
    const e = {}
    if (!form.investmentType) e.investmentType = 'Required'
    if (form.investmentType === 'Other' && !form.customType?.trim()) e.customType = 'Specify the type'
    if (!form.investmentName.trim()) e.investmentName = 'Required'
    if (!form.familyMemberId && (activeMembers || []).length) e.familyMemberId = 'Pick whose it is'
    
    // currentValue is required UNLESS it's a metal type with a positive weight
    const hasMetalWeight = isMetalType(form.investmentType) && Number(weightGrams) > 0
    const worked = npsNow?.total > 0   // NPS by its units: worked out, nothing to type
    if (!hasMetalWeight && !worked && (!form.currentValue || Number(form.currentValue) < 0)) {
      e.currentValue = 'Required'
    }

    if (isNps && schemes.some((s) => (Number(s.units) > 0) !== !!s.id)) e.schemes = 'Each scheme needs its name and its units'
    // gold and silver need their grams: price moves are growth, more grams are new money (the price is kept up to date)
    if (isMetalType(form.investmentType) && !(Number(weightGrams) > 0)) e.weightGrams = 'Enter the grams'
    // an FD needs its maturity date: plans use it to know when its money is free (no early-withdrawal penalty)
    if (/fixed deposit|^fd$/i.test(form.investmentType) && !maturityDate) e.maturityDate = 'Required for an FD'
    // its rate and start date are optional (for your records); when given they must make sense
    if (/fixed deposit|^fd$/i.test(form.investmentType)) {
      if (rate !== '' && rate != null && !(Number(rate) > 0 && Number(rate) < 20)) e.rate = 'Enter its rate, e.g., 7.25'
      if (startDate && maturityDate && dayKey(startDate) >= dayKey(maturityDate)) e.startDate = 'Before the maturity date'
    }
    if (showQuickLoan) {
      if (!quickLoan.lenderName.trim()) e.qlLender = 'Required'
      if (!quickLoan.outstandingBalance || Number(quickLoan.outstandingBalance) <= 0) e.qlOutstanding = 'Must be > 0'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit() {
    if (!validate()) return
    
    // Auto-fill currentValue if it's a metal type and we have a calculated value, but user left it blank
    let finalCurrentValue = Number(form.currentValue) || 0
    if (isMetalType(form.investmentType) && calculatedValue !== null && !finalCurrentValue) {
      finalCurrentValue = calculatedValue
    }

    if (npsNow?.total > 0) finalCurrentValue = Math.round(npsNow.total * 100) / 100

    const data = {
      ...form,
      investmentType: form.investmentType === 'Other' ? form.customType.trim() : form.investmentType,
      familyMember: form.familyMemberId, // GAS expects 'familyMember'
      investedAmount: putIn || Number(form.investedAmount) || 0,
      currentValue: finalCurrentValue,
      linkedLiabilityId: form.linkedLiabilityIds.join(','), // Convert array back to comma-separated for GAS
    }
    delete data.linkedLiabilityIds // Don't send the array version
    delete data.customType
    // Include metal dynamic fields if applicable
    if (isMetalType(form.investmentType)) {
      // send as an object: the server stores it as JSON (stringifying here saved it twice-encoded)
      data.dynamicFields = {
        weightGrams: Number(weightGrams) || 0,
        purity: purity || '',
      }
    }
    // FD maturity date: the retirement buckets use it ("matures in March, it refills Income")
    if (/fixed deposit|^fd$/i.test(form.investmentType) && maturityDate) data.dynamicFields = { ...(data.dynamicFields || {}), maturityDate }
    // an FD's rate and start date; EPF / PPF / RD's rate (blank = the official one): kept for your records
    if (/fixed deposit|^fd$/i.test(form.investmentType)) data.dynamicFields = { ...(data.dynamicFields || {}), ...(startDate ? { startDate } : {}), ...(Number(rate) > 0 ? { interestRate: Number(rate) } : {}) }
    // EPF / PPF / NPS / RD: the money that goes in every month counts like a SIP for its goal
    if (CONTRIB_TYPES_RE.test(form.investmentType || '')) {
      const { interestRate: _old, ...keep } = initDynamic   // a rate cleared here goes back to the official one
      data.dynamicFields = { ...keep, ...(data.dynamicFields || {}), monthlyContribution: Number(monthly) || 0, ...(Number(rate) > 0 ? { interestRate: Number(rate) } : {}) }
    }
    if (isNps) data.dynamicFields = { ...(data.dynamicFields || {}), schemes: schemes.filter((s) => s.id && Number(s.units) > 0).map((s) => ({ id: s.id, units: Number(s.units) })), paid: packPaid(paid) }
    if (showQuickLoan && quickLoan.lenderName) {
      data.quickLoan = {
        liabilityType: LOAN_SUGGESTIONS[form.investmentType] || 'Personal Loan',
        lender: quickLoan.lenderName,       // GAS expects 'lender'
        outstanding: Number(quickLoan.outstandingBalance) || 0, // GAS expects 'outstanding'
        emiAmount: Number(quickLoan.emiAmount) || 0,
        interestRate: Number(quickLoan.interestRate) || 0,
      }
    }
    setSaving(true)
    try { await onSave(data) } finally { setSaving(false) }
  }

  // Liability options for linking
  const activeLiabilities = (liabilityList || []).filter((l) => l.status !== 'Inactive')

  const memberOptions = (activeMembers || []).map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))

  // added from a kind's page (gold, deposits …): its own types as buttons, not the list of every type there is
  const mine = presetType && !initial ? (kindByKey(kindOf({ investmentType: presetType }))?.types || []).filter((t) => INVESTMENT_TYPES.some((x) => x.value === t)) : []
  const types = mine.length > 1 && mine.includes(presetType) && <div className="ty" role="group" aria-label="What is it?">{mine.map((t) => <button key={t} type="button" aria-pressed={form.investmentType === t} onClick={() => setType(t)}>{TYPE_WORDS[t] || t}</button>)}</div>

  // a government gold bond: its series is picked, the value follows the gold price
  if (form.investmentType === 'Sovereign Gold Bond') return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />{types}
      <GoldBondForm initial={initial} member={form.familyMemberId} memberOptions={memberOptions} onSave={onSave} onDelete={onDelete} onCancel={onCancel} />
    </div>
  )

  // a deposit: worked out from its amount, rate and dates
  if (isDepositType(form.investmentType)) return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />{types}
      <DepositForm key={/recurring/i.test(form.investmentType) ? 'rd' : 'fd'} type={form.investmentType} initial={initial} member={form.familyMemberId} memberOptions={memberOptions} onSave={onSave} onDelete={onDelete} onCancel={onCancel} />
    </div>
  )

  // a PPF: worked out from the day it was opened and its deposits
  if (isPpfType(form.investmentType)) return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />
      <PpfForm initial={initial} member={form.familyMemberId} memberOptions={memberOptions} onSave={onSave} onDelete={onDelete} onCancel={onCancel} />
    </div>
  )

  // a bond: found by its company or ISIN, the rest fills in
  if (isBond) return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />{types}
      <BondForm onGold={initial ? undefined : () => setType('Sovereign Gold Bond')} initial={initial} member={form.familyMemberId} memberOptions={memberOptions} onSave={onSave} onDelete={onDelete} onCancel={onCancel} />
    </div>
  )

  // money lent to family or friends: its own fields (who, when, interest, how it comes back), what is owed worked out
  if (form.investmentType === 'Money lent') return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />
      <MoneyLentForm initial={initial} onSave={onSave} onDelete={onDelete} onCancel={onCancel}
        typeField={<FormField label="Investment Type"><FormSelect value={form.investmentType} onChange={setType} options={TYPE_OPTIONS} /></FormField>} />
    </div>
  )

  return (
    <div className="space-y-4">
      <AskNote id={initial?.investmentId} />
      {types || (mine.length !== 1 && <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Investment Type" required error={errors.investmentType}>
          <FormSelect value={form.investmentType} onChange={setType} options={TYPE_OPTIONS} placeholder="Select type..." />
        </FormField>
        <FormField label="Category">
          <FormSelect value={form.investmentCategory} onChange={(v) => set('investmentCategory', v)} options={CATEGORY_OPTIONS} placeholder="Auto-selected..." />
        </FormField>
      </div>)}

      {form.investmentType === 'Other' && (
        <FormField label="Custom Type" required error={errors.customType}>
          <FormInput value={form.customType || ''} onChange={(v) => set('customType', v)} placeholder="e.g., Art, Collectibles, ULIP..." />
        </FormField>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Investment Name" required error={errors.investmentName}>
          <FormInput sensitive value={form.investmentName} onChange={(v) => set('investmentName', v)} placeholder={{ gold: 'e.g., Gold chain', deposits: 'e.g., HDFC FD - 7.5%', property: 'e.g., Flat in Kondapur', epf: 'e.g., EPF - Ravi', ppf: 'e.g., PPF - SBI', nps: 'e.g., NPS - Ravi', cash: 'e.g., HDFC savings' }[kindOf(form)] || 'A name you will know it by'} />
        </FormField>
        <FormField label="Family Member" required error={errors.familyMemberId}>
          <FormSelect value={form.familyMemberId} onChange={(v) => set('familyMemberId', v)} options={memberOptions} placeholder="Whose is it?" />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Invested Amount">
          {putIn > 0
            ? <div className="flex h-[38px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg-inset)] px-3 text-sm tabular-nums text-[var(--text-primary)]">{formatINR(putIn)}<span className="ml-2 text-[11px] text-[var(--text-dim)]">from the payments below</span></div>
            : <FormInput type="number" value={form.investedAmount} onChange={(v) => set('investedAmount', v)} placeholder="e.g., 500000" />}
        </FormField>
        <FormField label="Current Value" required={!isMetalType(form.investmentType)} error={errors.currentValue}>
          {npsNow?.total > 0
            ? <div className="flex h-[38px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg-inset)] px-3 text-sm tabular-nums text-[var(--text-primary)]">{formatINR(npsNow.total)}<span className="ml-2 text-[11px] text-[var(--text-dim)]">worked out below</span></div>
            : <FormInput type="number" value={form.currentValue} onChange={(v) => set('currentValue', v)} placeholder="e.g., 537500" />}
        </FormField>
      </div>

      {isNps && nps.rows && <NpsSchemes value={schemes} onChange={(v) => { setSchemes(v); setErrors((e) => ({ ...e, schemes: undefined, currentValue: undefined })) }} rows={nps.rows} error={errors.schemes} />}
      {CONTRIB_TYPES_RE.test(form.investmentType || '') && (
        <FormField label="Monthly contribution (optional)">
          <FormInput type="number" value={monthly} onChange={setMonthly} placeholder={/epf|vpf/i.test(form.investmentType) ? 'yours + employer, e.g., 7200' : 'e.g., 5000'} />
          <p className="text-[11px] text-[var(--text-dim)] mt-1">What goes in every month. Your goals count it like a SIP, so retirement doesn't look short when it isn't.</p>
        </FormField>
      )}

      {isNps && <Payments value={paid} onChange={setPaid} tiers monthly={monthly} />}

      {/fixed deposit|^fd$/i.test(form.investmentType) && (
        <FormField label="Maturity date" required error={errors.maturityDate}>
          <FormDateInput value={maturityDate} onChange={setMaturityDate} maxDate={null} />
          <p className="text-[11px] text-[var(--text-dim)] mt-1">When the FD pays out. Plans use it to know when this money is free without the early-withdrawal penalty.</p>
        </FormField>
      )}
      {/fixed deposit|^fd$/i.test(form.investmentType) && (
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Interest rate (% a year)" error={errors.rate}>
            <FormInput type="number" inputMode="decimal" value={rate} onChange={setRate} placeholder="e.g., 7.25" />
          </FormField>
          <FormField label="Start date" error={errors.startDate}>
            <FormDateInput value={startDate} onChange={setStartDate} />
          </FormField>
          <p className="col-span-2 -mt-1 text-[11px] text-[var(--text-dim)]">Optional, for your records.</p>
        </div>
      )}
      {/^(epf|vpf|ppf|sukanya|ssy|recurring deposit|rd)\b/i.test(form.investmentType || '') && (
        <FormField label="Interest rate (% a year)">
          <FormInput type="number" inputMode="decimal" value={rate} onChange={setRate}
            placeholder={(() => { const k = /^epf|^vpf/i.test(form.investmentType) ? 'EPF' : /^ppf/i.test(form.investmentType) ? 'PPF' : /sukanya|ssy/i.test(form.investmentType) ? 'SSY' : ''; return k ? `${OFFICIAL_RATES[k]} (the official rate)` : 'e.g., 7' })()} />
          <p className="text-[11px] text-[var(--text-dim)] mt-1">Optional, for your records. Leave it blank for the official rate.</p>
        </FormField>
      )}

      {/* Metal Weight & Purity fields */}
      {isMetalType(form.investmentType) && (
        <div className="p-3 bg-[var(--bg-inset)] rounded-lg space-y-3">
          <p className="text-sm font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            {isGoldType(form.investmentType) ? 'Gold' : 'Silver'} Details
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Weight (grams)" required error={errors.weightGrams}>
              <FormInput type="number" value={weightGrams} onChange={setWeightGrams} placeholder="e.g., 50" />
            </FormField>
            <FormField label="Purity">
              <FormSelect
                value={purity}
                onChange={setPurity}
                options={(isGoldType(form.investmentType) ? GOLD_PURITY : SILVER_PURITY).map((p) => ({ value: p.value, label: p.label }))}
                placeholder="Select purity..."
              />
            </FormField>
          </div>
          {calculatedValue !== null && (
            <div className="flex items-center justify-between bg-[var(--bg-card)] rounded-lg px-3 py-2 border border-[var(--border)]">
              <div>
                <p className="text-xs text-[var(--text-dim)]">Estimated market value</p>
                <p className="text-sm font-bold text-emerald-400 tabular-nums">{formatINR(calculatedValue)}</p>
              </div>
              <button
                type="button"
                onClick={() => set('currentValue', String(calculatedValue))}
                className="text-xs font-semibold text-violet-400 hover:text-violet-300 px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20 transition-colors"
              >
                Use this value
              </button>
            </div>
          )}
        </div>
      )}

      {/* Linked Loans */}
      {(LOAN_SUGGESTIONS[form.investmentType]) && (
        <div className="border-t border-[var(--border-light)] pt-4">
          <p className="text-sm font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Linked Loans</p>

          {/* Show already linked loans */}
          {form.linkedLiabilityIds.length > 0 && (
            <div className="space-y-1.5 mb-3">
              {form.linkedLiabilityIds.map(id => {
                const loan = activeLiabilities.find(l => l.liabilityId === id)
                if (!loan) return null
                return (
                  <div key={id} className="flex items-center justify-between bg-[var(--bg-inset)] rounded-lg px-3 py-2 border border-[var(--border)]">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-primary)]">{loan.liabilityType} — {loan.lenderName}</p>
                      <p className="text-xs text-[var(--accent-rose)] tabular-nums">{formatINR(loan.outstandingBalance)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => set('linkedLiabilityIds', form.linkedLiabilityIds.filter(x => x !== id))}
                      className="text-xs text-[var(--text-dim)] hover:text-[var(--accent-rose)] transition-colors px-2 py-1"
                    >
                      Remove
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Add existing loan dropdown */}
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <FormSelect
                value=""
                onChange={(v) => { if (v && !form.linkedLiabilityIds.includes(v)) { set('linkedLiabilityIds', [...form.linkedLiabilityIds, v]); setShowQuickLoan(false) } }}
                options={[
                  { value: '', label: 'Link an existing loan...' },
                  ...activeLiabilities
                    .filter(l => !form.linkedLiabilityIds.includes(l.liabilityId))
                    .map(l => ({ value: l.liabilityId, label: `${l.liabilityType} — ${l.lenderName} (${formatINR(l.outstandingBalance)})` }))
                ]}
              />
            </div>
          </div>

          {/* Quick loan creation */}
          {!isEdit && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setShowQuickLoan(!showQuickLoan)}
                className="text-xs font-semibold text-violet-400 hover:text-violet-300 transition-colors"
              >
                {showQuickLoan ? '— Cancel quick loan' : `+ Create new loan (${LOAN_SUGGESTIONS[form.investmentType]})`}
              </button>
            </div>
          )}

          {showQuickLoan && (
            <div className="mt-3 p-3 bg-[var(--bg-inset)] rounded-lg space-y-3">
              <p className="text-sm font-semibold text-[var(--text-muted)] uppercase tracking-wider">Quick Loan</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Lender" required error={errors.qlLender}>
                  <FormInput value={quickLoan.lenderName} onChange={(v) => setQL('lenderName', v)} placeholder="e.g., HDFC Bank" />
                </FormField>
                <FormField label="Outstanding Balance" required error={errors.qlOutstanding}>
                  <FormInput type="number" value={quickLoan.outstandingBalance} onChange={(v) => setQL('outstandingBalance', v)} placeholder="e.g., 3500000" />
                </FormField>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="EMI (monthly)">
                  <FormInput type="number" value={quickLoan.emiAmount} onChange={(v) => setQL('emiAmount', v)} placeholder="e.g., 32000" />
                </FormField>
                <FormField label="Interest Rate %">
                  <FormInput type="number" value={quickLoan.interestRate} onChange={(v) => setQL('interestRate', v)} placeholder="e.g., 8.5" />
                </FormField>
              </div>
            </div>
          )}
        </div>
      )}

      {isEdit && (
        <FormField label="Status">
          <FormSelect value={form.status} onChange={(v) => set('status', v)} options={STATUS_OPTIONS} />
        </FormField>
      )}

      <FormField label="Notes">
        <FormTextarea value={form.notes} onChange={(v) => set('notes', v)} placeholder="Additional information..." />
      </FormField>

      {isEdit && <DocUploads property={initial} />}
      <div className="flex items-center justify-between">
        {isEdit && onDelete ? <DeleteButton onClick={onDelete} /> : <div />}
        <FormActions onCancel={onCancel} onSubmit={handleSubmit} submitLabel={isEdit ? 'Update' : 'Add Investment'} loading={saving} />
      </div>
    </div>
  )
}

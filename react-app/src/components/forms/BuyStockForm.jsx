import { useState, useMemo, useEffect } from 'react'
import { getQuote } from '../../services/api'
import { isForeignSymbol } from './StockSearchInput'
import { ccyPrefix } from '../../utils/currency'
import { useData } from '../../context/DataContext'
import { useFamily } from '../../context/FamilyContext'
import { formatINR } from '../../data/familyData'
import { FormField, FormInput, FormDateInput, FormSelect, FormActions } from '../Modal'
import { useMask } from '../../context/MaskContext'
import StockSearchInput from './StockSearchInput'

export default function BuyStockForm({ portfolioId, initialData, existingHolding, onSave, onCancel, submitLabel = 'Buy Stock' }) {
  const { stockPortfolios, stockHoldings } = useData()
  const { selectedMember } = useFamily()
  const { mv } = useMask()

  // Filter portfolios by header's selected member
  const activePortfolios = useMemo(() => {
    const active = (stockPortfolios || []).filter((p) => p.status === 'Active')
    return selectedMember === 'all' ? active : active.filter((p) => p.ownerId === selectedMember)
  }, [stockPortfolios, selectedMember])

  const [form, setForm] = useState({
    portfolioId: portfolioId || initialData?.portfolioId || '',
    symbol: initialData?.symbol || '',
    companyName: initialData?.companyName || '',
    exchange: initialData?.exchange || 'NSE',
    date: initialData?.date || new Date().toISOString().split('T')[0],
    quantity: initialData?.quantity || '',
    pricePerShare: initialData?.pricePerShare || '',
    brokerage: initialData?.brokerage || '0',
    notes: initialData?.notes || '',
  })
  const [errors, setErrors] = useState({})
  // Foreign stocks (US, UK …): enter the price in its own currency; the app turns it into ₹ with that day's rate
  const us = isForeignSymbol(form.symbol)
  const [ccy, setCcy] = useState('USD')
  const [usd, setUsd] = useState('')
  const [fx, setFx] = useState('')
  const [fxBusy, setFxBusy] = useState(false)
  useEffect(() => {
    if (!us || !form.date) return
    let alive = true
    setFxBusy(true)
    getQuote(form.symbol, form.date).then((q) => { if (!alive) return; if (q?.currency) setCcy(q.currency); if (q?.fxOnDate > 0) setFx(String(Math.round(q.fxOnDate * 10000) / 10000)) }).catch(() => {}).finally(() => alive && setFxBusy(false))
    return () => { alive = false }
  }, [us, form.symbol, form.date])
  useEffect(() => {
    if (!us) return
    const v = (Number(usd) || 0) * (Number(fx) || 0)
    if (v > 0) setForm((f) => ({ ...f, pricePerShare: String(Math.round(v * 100) / 100) }))
  }, [us, usd, fx])
  const [saving, setSaving] = useState(false)

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const totalAmount = useMemo(() => {
    const qty = Number(form.quantity) || 0
    const price = Number(form.pricePerShare) || 0
    return qty * price
  }, [form.quantity, form.pricePerShare])

  const netAmount = useMemo(() => {
    return totalAmount + (Number(form.brokerage) || 0)
  }, [totalAmount, form.brokerage])

  function validate() {
    const e = {}
    if (!form.portfolioId) e.portfolioId = 'Required'
    if (!form.symbol.trim()) e.symbol = 'Required'
    if (!form.companyName.trim()) e.companyName = 'Required'
    if (!form.date) e.date = 'Required'
    if (!form.quantity || Number(form.quantity) <= 0) e.quantity = 'Must be > 0'
    if (!form.pricePerShare || Number(form.pricePerShare) <= 0) e.pricePerShare = 'Must be > 0'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit() {
    if (!validate()) return
    setSaving(true)
    const usNote = us && Number(usd) > 0 && Number(fx) > 0 ? `${ccy} ${usd} at ₹${fx} per ${ccy}` : ''
    try { await onSave(usNote ? { ...form, notes: [usNote, form.notes].filter(Boolean).join(' · ') } : form) } finally { setSaving(false) }
  }

  const portfolioOptions = activePortfolios.map((p) => {
    const name = p.portfolioName?.replace(/^PFL-/, '') || p.portfolioName
    const maskedName = mv(name, 'name')
    const label = p.ownerName ? `${maskedName} (${mv(p.ownerName, 'name')})` : maskedName
    return { value: p.portfolioId, label }
  })

  return (
    <div className="space-y-4">
      <FormField label="Portfolio" required error={errors.portfolioId}>
        <FormSelect value={form.portfolioId} onChange={(v) => set('portfolioId', v)} options={portfolioOptions} placeholder="Select portfolio..." />
      </FormField>

      <FormField label="Stock" required error={errors.symbol}>
        <StockSearchInput
          value={form.symbol ? { symbol: form.symbol, companyName: form.companyName, sector: form.sector, price: form.currentPrice } : null}
          onSelect={(stock) => {
            setForm((f) => ({
              ...f,
              symbol: stock.symbol || '',
              companyName: stock.companyName || '',
              sector: stock.sector || '',
              currentPrice: stock.price || f.currentPrice || 0,
            }))
            setErrors((e) => ({ ...e, symbol: undefined, companyName: undefined }))
          }}
          placeholder="Search by symbol or company name..."
        />
      </FormField>

      {existingHolding && (
        <div className="bg-[var(--bg-accent)]/10 rounded-lg px-3 py-2.5 border border-[var(--border-light)]">
          <p className="text-xs font-medium text-[var(--text-secondary)] mb-1">Existing Position</p>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
            <span className="text-[var(--text-secondary)]">Qty: <strong className="text-[var(--text-primary)]">{existingHolding.quantity}</strong></span>
            <span className="text-[var(--text-secondary)]">Avg: <strong className="text-[var(--text-primary)]">{formatINR(existingHolding.avgPrice)}</strong></span>
            <span className="text-[var(--text-secondary)]">CMP: <strong className="text-[var(--text-primary)]">{formatINR(existingHolding.currentPrice)}</strong></span>
            <span className="text-[var(--text-secondary)]">Value: <strong className="text-[var(--text-primary)]">{formatINR(existingHolding.currentValue)}</strong></span>
            {(() => {
              const pl = existingHolding.unrealizedPL ?? (existingHolding.currentValue - existingHolding.totalInvestment) ?? 0
              return (
                <span className={pl >= 0 ? 'text-green-500' : 'text-red-500'}>
                  P&L: <strong>{pl >= 0 ? '+' : ''}{formatINR(pl)}</strong>
                </span>
              )
            })()}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="Purchase Date" required error={errors.date}>
          <FormDateInput value={form.date} onChange={(v) => set('date', v)} />
        </FormField>
        <FormField label="Quantity (Shares)" required error={errors.quantity}>
          <FormInput type="number" value={form.quantity} onChange={(v) => set('quantity', v)} placeholder="e.g., 100" />
        </FormField>
        {us && (<>
          <FormField label={`Price per share (${ccyPrefix(ccy)})`} required>
            <FormInput type="number" value={usd} onChange={setUsd} placeholder="e.g., 185.20" />
          </FormField>
          <FormField label={fxBusy ? `${ccy} rate (₹ per ${ccy}) · checking…` : `${ccy} rate (₹ per ${ccy}) that day`}>
            <FormInput type="number" value={fx} onChange={setFx} placeholder="e.g., 83.10" />
          </FormField>
        </>)}
        <FormField label={us ? "Price per Share in ₹ (worked out)" : "Price per Share (₹)"} required error={errors.pricePerShare}>
          <FormInput type="number" value={form.pricePerShare} onChange={(v) => set('pricePerShare', v)} placeholder="e.g., 2500" />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Brokerage (₹)">
          <FormInput type="number" value={form.brokerage} onChange={(v) => set('brokerage', v)} placeholder="0" />
        </FormField>
        <div className="flex flex-col justify-end">
          <div className="bg-[var(--bg-inset)] rounded-lg px-3 py-2 border border-[var(--border-light)]">
            <p className="text-xs text-[var(--text-dim)]">Total Amount</p>
            <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">{formatINR(totalAmount)}</p>
            {Number(form.brokerage) > 0 && (
              <p className="text-xs text-[var(--text-muted)] tabular-nums">Net: {formatINR(netAmount)}</p>
            )}
          </div>
        </div>
      </div>

      <FormField label="Notes">
        <FormInput value={form.notes} onChange={(v) => set('notes', v)} placeholder="Optional notes..." />
      </FormField>

      <FormActions onCancel={onCancel} onSubmit={handleSubmit} submitLabel={submitLabel} loading={saving} />
    </div>
  )
}

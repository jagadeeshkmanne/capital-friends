import { useEffect, useRef } from 'react'
import { X, Calendar, ArrowLeft } from 'lucide-react'
import { useMask } from '../context/MaskContext'
import { lazy, Suspense } from 'react'
import { useIsPhone } from './native'
const PhoneSheet = lazy(() => import('../phone/PhoneSheet'))
const DatePicker = lazy(() => import('./DatePickerLazy'))   // loads the first time a date field is shown

export default function Modal(props) {
  // phones: every dialog in the app opens as a bottom sheet you can drag down to close
  const phone = useIsPhone()
  if (phone) return <Suspense fallback={null}><PhoneSheet open={!!props.open} onClose={props.onClose} title={props.title} full={!props.sheet}>{props.children}</PhoneSheet></Suspense>
  return <DesktopModal {...props} />
}

function DesktopModal({ open, onClose, title, children, wide, maxWidth, maxHeight }) {
  const overlayRef = useRef(null)

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose() }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // phones: the dialog opens as a full page (back arrow + title, like an app screen); the phone's Back button closes it
  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 1023.98px)').matches
  const closeRef = useRef(onClose); closeRef.current = onClose
  useEffect(() => {
    if (!open || !phone) return
    const tag = 'cf-modal-' + Math.random().toString(36).slice(2)
    window.history.pushState({ ...(window.history.state || {}), cfModal: tag }, '')
    const onPop = () => closeRef.current?.()
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (window.history.state?.cfModal === tag) window.history.back() // closed with a button: drop the entry we added
    }
  }, [open, phone])

  if (!open) return null

  if (phone) return (
    <div className="cf-mpage fixed inset-0 z-50 flex flex-col bg-[var(--bg-base)] animate-slide-up">
      <div className="flex items-center gap-1 h-[52px] px-2 border-b border-[var(--border)] bg-[var(--bg-header)] shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <button onClick={onClose} aria-label="Back" className="p-2 rounded-full text-[var(--text-primary)] active:bg-[var(--bg-hover)]"><ArrowLeft size={22} /></button>
        <h2 className="text-[17px] font-bold text-[var(--text-primary)] truncate">{title}</h2>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">{children}</div>
    </div>
  )

  // the dialog always fits the screen: a tall one starts higher, and none goes below the bottom edge (its body scrolls)
  const mh = Number((maxHeight || '').match(/max-h-\[(\d+)vh\]/)?.[1]) || 80
  const top = mh > 80 ? 4 : 10
  return (
    <div ref={overlayRef} className="fixed inset-0 z-50 flex items-start justify-center px-4" style={{ paddingTop: `${top}vh` }} onClick={(e) => { if (e.target === overlayRef.current) onClose() }}>
      <div className="fixed inset-0 bg-black/60" />
      <div className={`relative bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl w-full ${maxWidth || (wide ? 'max-w-2xl' : 'max-w-lg')} flex flex-col animate-fade-in`} style={{ maxHeight: `min(${mh}vh, calc(100vh - ${top}vh - 16px))` }}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-light)] shrink-0">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors">
            <X size={16} />
          </button>
        </div>
        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>
      </div>
    </div>
  )
}

// Reusable form field components
export function FormField({ label, required, error, children }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="cf-field-error text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  )
}

export function FormInput({ value, onChange, placeholder, type = 'text', sensitive, ...props }) {
  const { masked } = useMask()
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--sidebar-active-text)] focus:ring-1 focus:ring-[var(--sidebar-active-text)] transition-colors ${sensitive && masked ? 'sensitive-blur' : ''}`}
      {...props}
    />
  )
}

function parseFormDate(value) {
  if (!value) return null
  const v = String(value).trim()
  let d
  const dmy = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]))
  else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) d = new Date(v + 'T00:00:00')
  else d = new Date(v)
  return isNaN(d.getTime()) ? null : d
}

export function FormDateInput({ value, onChange, sensitive, ...props }) {
  const { masked } = useMask()
  // Convert date string to Date object for react-datepicker
  // Handles both YYYY-MM-DD and ISO strings (2045-12-31T00:00:00.000Z)
  // Also accepts dd/MM/yyyy (what some backend lists send); an unparseable value shows empty
  // instead of crashing the date picker ("Invalid time value").
  const dateValue = parseFormDate(value)

  function handleChange(date) {
    if (!date) { onChange(''); return }
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    onChange(`${y}-${m}-${d}`)
  }

  const cls = `w-full px-3 py-2 pr-9 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--sidebar-active-text)] focus:ring-1 focus:ring-[var(--sidebar-active-text)] transition-colors ${sensitive && masked ? 'sensitive-blur' : ''}`
  // while the picker loads (a moment, the first time), the same box shows the date
  const still = <input readOnly className={cls} placeholder="Select date" value={dateValue ? dateValue.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''} />
  return (
    <div className="relative cf-datepicker">
      <Suspense fallback={still}><DatePicker
        selected={dateValue}
        onChange={handleChange}
        dateFormat="dd MMM yyyy"
        maxDate={new Date()}
        showMonthDropdown
        showYearDropdown
        dropdownMode="select"
        placeholderText="Select date"
        className={cls}
        {...props}
      /></Suspense>
      <Calendar size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-dim)] pointer-events-none" />
    </div>
  )
}

export function FormSelect({ value, onChange, options, placeholder }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--sidebar-active-text)] focus:ring-1 focus:ring-[var(--sidebar-active-text)] transition-colors"
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  )
}

export function FormTextarea({ value, onChange, placeholder, rows = 3 }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--sidebar-active-text)] focus:ring-1 focus:ring-[var(--sidebar-active-text)] transition-colors resize-none"
    />
  )
}

export function FormCheckbox({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-[var(--border-input)] bg-[var(--bg-input)] text-violet-500 focus:ring-violet-500"
      />
      <span className="text-sm text-[var(--text-secondary)]">{label}</span>
    </label>
  )
}

// Cancel and Save at the foot of a form (Save in the app's green).
//   bar: the newer layout. One row across the whole dialog that stays in view while a long form scrolls (laptop), with
//        Deactivate on its left when onDelete is given. On a phone, Cancel and Save sit at the bottom of the screen and
//        Deactivate is a full-width button at the end of the form. Without bar: the older layout, where the form places
//        Deactivate itself.
export function FormActions({ onCancel, onSubmit, submitLabel = 'Save', loading, disabled, bar, onDelete, deleteLabel = 'Deactivate' }) {
  // a field the form says is wrong may be scrolled out of sight: bring the first one into view, so Save never seems to do nothing
  const submit = async (e) => {
    const box = e.currentTarget.closest('.cf-form-page, .cf-mpage, .overflow-y-auto') || document
    await onSubmit?.()
    requestAnimationFrame(() => box.querySelector('.cf-field-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  const cancel = (
    <button type="button" onClick={onCancel} disabled={loading} className="max-lg:flex-1 max-lg:h-12 max-lg:text-[15px] max-lg:rounded-xl max-lg:border max-lg:border-[var(--border-input)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40">
      Cancel
    </button>
  )
  const save = (
    <button type="button" onClick={submit} disabled={loading || disabled} className="max-lg:flex-1 max-lg:h-12 max-lg:text-[15px] max-lg:rounded-xl max-lg:justify-center px-5 py-2 text-xs font-semibold text-white bg-[#00b386] hover:bg-[#00a07a] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5">
      {loading && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
      {loading ? 'Saving...' : submitLabel}
    </button>
  )
  if (!bar) {
    return (
      <div className="cf-form-actions flex items-center justify-end gap-2 pt-4 mt-4 border-t border-[var(--border-light)] max-lg:gap-3">
        {cancel}{save}
      </div>
    )
  }
  return (
    <>
      {onDelete && (
        <button type="button" onClick={onDelete} disabled={loading} className="lg:hidden w-full h-12 rounded-xl border border-rose-500/30 text-[15px] font-semibold text-rose-400 active:bg-rose-500/10 transition-colors disabled:opacity-40">
          {deleteLabel}
        </button>
      )}
      <div className="cf-form-actions flex items-center gap-2 max-lg:gap-3 border-t border-[var(--border-light)] lg:sticky lg:bottom-[-16px] lg:z-[1] lg:-mx-5 lg:-mb-4 lg:px-5 lg:pt-3 lg:pb-4 lg:bg-[var(--bg-card)]">
        {onDelete && (
          <button type="button" onClick={onDelete} disabled={loading} className="max-lg:hidden -ml-3 px-3 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors disabled:opacity-40">
            {deleteLabel}
          </button>
        )}
        <div className="flex items-center gap-2 ml-auto max-lg:ml-0 max-lg:w-full max-lg:gap-3">{cancel}{save}</div>
      </div>
    </>
  )
}

export function DeleteButton({ onClick, label = 'Deactivate' }) {
  return (
    <button onClick={onClick} className="px-4 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors">
      {label}
    </button>
  )
}

import { createContext, useContext, useState, useCallback, useRef, lazy, Suspense } from 'react'
import { useIsPhone } from '../components/native'
const PhoneToasts = lazy(() => import('../phone/PhoneOverlays').then((m) => ({ default: m.PhoneToasts })))
const PhoneLoading = lazy(() => import('../phone/PhoneOverlays').then((m) => ({ default: m.PhoneLoading })))
import { CheckCircle2, XCircle, AlertTriangle, X } from 'lucide-react'

const ToastContext = createContext()

// Error toasts get a Report button: opens the issue form (FeedbackForm, listening for 'cf:feedback') with the error written in
const reportError = (message) => window.dispatchEvent(new CustomEvent('cf:feedback', { detail: { kind: 'issue', text: `I got this error: "${message}"\n\nWhat I was doing: ` } }))

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [blockUI, setBlockUI] = useState(null)
  const idRef = useRef(0)
  const phone = useIsPhone()

  const showToast = useCallback((message, type = 'success', duration) => {
    const id = ++idRef.current
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration ?? (type === 'error' ? 7000 : 3000))   // errors stay longer: time to tap Report
  }, [])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showBlockUI = useCallback((message = 'Saving...') => {
    setBlockUI(message)
  }, [])

  const hideBlockUI = useCallback(() => {
    setBlockUI(null)
  }, [])

  return (
    <ToastContext.Provider value={{ showToast, showBlockUI, hideBlockUI }}>
      {children}

      {phone && <Suspense fallback={null}><PhoneLoading message={blockUI} /><PhoneToasts toasts={toasts} dismiss={dismiss} report={reportError} /></Suspense>}
      {/* Block UI overlay */}
      {!phone && blockUI && (
        <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 bg-[var(--bg-card)] rounded-xl px-8 py-6 border border-[var(--border)] shadow-2xl">
            <span className="w-7 h-7 border-[2.5px] border-violet-400/30 border-t-violet-400 rounded-full animate-spin" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">{blockUI}</span>
          </div>
        </div>
      )}

      {/* Toast container */}
      {!phone && toasts.length > 0 && (
        <div className="fixed top-[calc(env(safe-area-inset-top)+60px)] lg:top-auto lg:bottom-6 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 items-center pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-xl border text-sm font-medium animate-fade-in ${
                t.type === 'error'
                  ? 'bg-rose-500/15 border-rose-500/30 text-[var(--accent-rose)]'
                  : t.type === 'warning'
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              }`}
              style={{ backdropFilter: 'blur(12px)' }}
            >
              {t.type === 'error' ? <XCircle size={16} /> : t.type === 'warning' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
              <span>{t.message}</span>
              {t.type === 'error' && window.cfFeedbackReady && (
                <button onClick={() => { dismiss(t.id); reportError(t.message) }} className="ml-1 px-2 py-0.5 rounded-md border border-rose-400/40 text-xs font-semibold hover:bg-rose-500/15 transition-colors">Report</button>
              )}
              <button onClick={() => dismiss(t.id)} className="ml-1 opacity-60 hover:opacity-100 transition-opacity">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}

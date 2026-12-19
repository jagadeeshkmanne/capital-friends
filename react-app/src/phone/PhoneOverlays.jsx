// Native (Ionic) alert, toast and loading for phones. The app's Confirm / Toast contexts render these below 1024 px.
import { createPortal } from 'react-dom'
import { IonAlert, IonToast } from '@ionic/react'
import { BrandSpinner } from '../components/BrandedLoading'
import './ionic-setup'

export function PhoneConfirm({ dialog, onConfirm, onCancel }) {
  return (
    <IonAlert isOpen={!!dialog} header={dialog?.title} message={dialog?.message} cssClass="cf-alert" backdropDismiss
      onDidDismiss={(e) => (e.detail.role === 'confirm' ? onConfirm() : onCancel())}
      buttons={[
        { text: dialog?.cancelLabel || 'Cancel', role: 'cancel' },
        { text: dialog?.confirmLabel || 'OK', role: 'confirm', cssClass: dialog?.destructive ? 'cf-alert-danger' : 'cf-alert-primary' },
      ]} />
  )
}

const COLOR = { error: 'danger', warning: 'warning', success: 'success' }
export function PhoneToasts({ toasts, dismiss, report }) {
  return toasts.map((t) => (
    <IonToast key={t.id} isOpen message={t.message} position="top" positionAnchor="cf-phone-header" duration={0}
      color={COLOR[t.type] || 'success'} className="cf-toast" swipeGesture="vertical" onDidDismiss={() => dismiss(t.id)}
      buttons={t.type === 'error' && report && window.cfFeedbackReady ? [{ text: 'Report', handler: () => report(t.message) }] : undefined} />
  ))
}

// a busy wait (saving, importing): the app's own loader over the screen, above any open sheet
export function PhoneLoading({ message }) {
  if (!message || typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[60000] flex items-center justify-center bg-black/55 backdrop-blur-[2px] px-8" role="status" aria-live="polite">
      <div className="flex max-w-[300px] flex-col items-center gap-3 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-7 py-5 text-center shadow-2xl">
        <BrandSpinner size={56} />
        <span className="text-[14px] font-semibold leading-snug text-[var(--ion-text-color)]">{message}</span>
      </div>
    </div>,
    document.body,
  )
}

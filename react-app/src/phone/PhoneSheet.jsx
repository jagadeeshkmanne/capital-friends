// Phone dialogs. Big ones (forms, lists) open as a full page with a back arrow, like an app screen;
// small ones open as a bottom sheet you can swipe down. Capital Friends colours.
import { useEffect, useRef, useState } from 'react'
import { IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent } from '@ionic/react'
import './ionic-setup'
import { X, ArrowLeft } from 'lucide-react'
import { useBackClose } from '../utils/backClose'

export default function PhoneSheet({ open, onClose, title, children, full }) {
  useBackClose(!!open, onClose)   // the phone's Back closes it
  // Ionic says when the sheet has finished sliding away. Closed by the person (swiped down, tapped outside): the page is
  // told. Closed by the page itself: nothing more to do. Telling it then would undo what the page did next, e.g. a list
  // and the form opened from it sharing one state: the list closing would wipe the form that just opened.
  const openRef = useRef(open)
  const closeRef = useRef(onClose)
  useEffect(() => { openRef.current = open; closeRef.current = onClose })
  // While it slides away it keeps what it showed (the page may have cleared it already): no flash of an "Add …" title or
  // an empty page. Once it has gone, its content is taken away, so it opens fresh next time.
  const [last, setLast] = useState(null)
  if (open && (!last || last.title !== title || last.children !== children)) setLast({ title, children })
  const shown = open ? { title, children } : last || { title, children: null }
  const gone = () => { setLast(null); if (openRef.current) closeRef.current?.() }
  const body = shown.children
  if (full) {
    return (
      <IonModal isOpen={!!open} onDidDismiss={gone} className="cf-page-modal">
        <IonHeader className="ion-no-border">
          <IonToolbar>
            <IonButtons slot="start"><IonButton onClick={onClose} className="cf-icon-btn" aria-label="Back"><ArrowLeft size={24} /></IonButton></IonButtons>
            <IonTitle className="cf-title">{shown.title}</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding cf-form-page">{body}<div style={{ height: 'calc(env(safe-area-inset-bottom) + 96px)' }} /></IonContent>
      </IonModal>
    )
  }
  return (
    <IonModal isOpen={!!open} onDidDismiss={gone} breakpoints={[0, 0.6, 1]} initialBreakpoint={0.6} handle className="cf-sheet">
      <IonHeader className="ion-no-border">
        <IonToolbar style={{ '--background': 'var(--ion-background-color)', '--border-width': 0, '--padding-start': '12px' }}>
          <IonTitle className="cf-title" style={{ fontSize: 19 }}>{shown.title}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose} color="medium" aria-label="Close"><X size={22} /></IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{body}<div style={{ height: 'calc(env(safe-area-inset-bottom) + 16px)' }} /></IonContent>
    </IonModal>
  )
}

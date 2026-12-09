// Your avatar (top right on a phone): your own things in a sheet. Who you are, whose money you are looking at,
// hide amounts, settings, help and sign out. The app's pages are on More (the last tab), not here.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IonList, IonItem, IonLabel, IonListHeader, IonToggle, IonModal, IonContent, IonButton, IonRadioGroup, IonRadio, IonNote } from '@ionic/react'
import './ionic-setup'
import { Settings, MessageSquareText, Lock, LogOut, X, ChevronDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFamily } from '../context/FamilyContext'
import { useMask } from '../context/MaskContext'
import { openFeedback } from '../components/FeedbackForm'
import { useBackClose, afterClose } from '../utils/backClose'

const Icon = ({ I, c }) => (
  <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${c}22`, color: c }}><I size={19} /></span>
)

export default function PhoneProfile({ open, onClose }) {
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const { selectedMember, setSelectedMember, familyMembers = [] } = useFamily()
  const { masked, toggleMask, mv } = useMask()
  const [who, setWho] = useState(false)
  const member = familyMembers.find((m) => m.memberId === selectedMember)
  const initial = String(user?.name || user?.email || 'Y').charAt(0).toUpperCase()
  useBackClose(!!open, onClose)   // the phone's Back closes it
  const go = (to) => { onClose(); afterClose(() => navigate(to)) }
  return (
    <IonModal isOpen={open} onDidDismiss={onClose} breakpoints={[0, 0.62, 1]} initialBreakpoint={0.62} handle className="cf-sheet">
      <IonContent>
        <div className="flex items-center justify-between px-4 pt-3">
          <h2 className="text-[20px] font-bold">You</h2>
          <IonButton fill="clear" color="medium" onClick={onClose} aria-label="Close"><X size={22} /></IonButton>
        </div>
        <IonList inset lines="none" className="cf-inset">
          <IonItem>
            <span slot="start" className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-500 text-[17px] font-bold text-white">{initial}</span>
            <IonLabel>
              <h2 className="!font-semibold">{user?.name ? mv(user.name, 'name') : 'You'}</h2>
              <button type="button" onClick={() => setWho(!who)} className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--ion-color-primary)]">
                Viewing as {member ? mv(member.memberName, 'name') : 'Everyone'} <ChevronDown size={14} />
              </button>
            </IonLabel>
          </IonItem>
        </IonList>
        {who && (
          <IonList inset lines="inset" className="cf-inset">
            <IonRadioGroup value={selectedMember} onIonChange={(e) => { setSelectedMember(e.detail.value); setWho(false) }}>
              <IonItem><IonRadio value="all" justify="space-between">Everyone<IonNote className="block text-xs">All family members</IonNote></IonRadio></IonItem>
              {familyMembers.map((m) => (
                <IonItem key={m.memberId}><IonRadio value={m.memberId} justify="space-between">{mv(m.memberName, 'name')}{m.relationship && <IonNote className="block text-xs">{m.relationship}</IonNote>}</IonRadio></IonItem>
              ))}
            </IonRadioGroup>
          </IonList>
        )}
        <IonListHeader className="!pl-5"><IonLabel className="cf-group">Your app</IonLabel></IonListHeader>
        <IonList inset lines="inset" className="cf-inset">
          <IonItem><Icon I={Lock} c="#94a3b8" /><IonToggle checked={masked} onIonChange={toggleMask}>Hide Amounts</IonToggle></IonItem>
          <IonItem button detail onClick={() => go('/settings')}><Icon I={Settings} c="#94a3b8" /><IonLabel>Settings</IonLabel></IonItem>
          <IonItem button detail onClick={() => { onClose(); afterClose(() => openFeedback('rate')) }}><Icon I={MessageSquareText} c="#a78bfa" /><IonLabel>Help &amp; Feedback</IonLabel></IonItem>
          <IonItem button onClick={() => { onClose(); signOut() }}><Icon I={LogOut} c="#f08a9b" /><IonLabel color="danger">Sign Out</IonLabel></IonItem>
        </IonList>
        <p className="pt-4 pb-6 text-center text-[12px] text-[var(--ion-color-medium)]">Capital Friends · Your data, your Drive</p>
      </IonContent>
    </IonModal>
  )
}

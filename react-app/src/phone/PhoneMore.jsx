// Menu (your avatar on a phone): everything that is not on the bottom bar, in the same groups as the laptop's side menu.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IonList, IonItem, IonLabel, IonListHeader, IonToggle, IonModal, IonContent, IonButton, IonRadioGroup, IonRadio, IonNote, IonBadge } from '@ionic/react'
import './ionic-setup'
import { Settings, MessageSquareText, Lock, LogOut, X, ChevronDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFamily } from '../context/FamilyContext'
import { useMask } from '../context/MaskContext'
import DonateDialog from '../components/DonateDialog'
import { openFeedback } from '../components/FeedbackForm'
import { YOUTUBE_URL, INSTAGRAM_URL } from '../components/FollowCard'
import { NAV_GROUPS, ADMIN_PAGES, RESEARCH_PAGES } from '../components/SideNav'

const Icon = ({ I, c }) => (
  <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl" style={c ? { background: `${c}22`, color: c } : { background: 'rgba(148,163,184,.12)', color: 'var(--ion-color-medium)' }}>
    <I size={19} />
  </span>
)

function Group({ title, children }) {
  return (
    <>
      <IonListHeader className="!pl-5"><IonLabel className="cf-group">{title}</IonLabel></IonListHeader>
      <IonList inset lines="inset" className="cf-inset">{children}</IonList>
    </>
  )
}

export default function PhoneMore() {
  const navigate = useNavigate()
  const { user, signOut, isAdmin, isResearch } = useAuth()
  const { selectedMember, setSelectedMember, familyMembers = [] } = useFamily()
  const { masked, toggleMask, mv } = useMask()
  const [who, setWho] = useState(false)
  const [donate, setDonate] = useState(false)

  const group = (key) => NAV_GROUPS.find((g) => g.key === key)?.items || []
  const sif = group('invest').find((it) => it[5] === 'soon')
  const admin = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  const member = familyMembers.find((m) => m.memberId === selectedMember)
  const initial = String(user?.name || user?.email || 'Y').charAt(0).toUpperCase()
  const page = ([to, label, I, c]) => (
    <IonItem key={to} button detail onClick={() => navigate(to)}><Icon I={I} c={c} /><IonLabel>{label}</IonLabel></IonItem>
  )

  return (
    <div className="-mx-4 pb-6">
      <IonList inset lines="none" className="cf-inset">
        <IonItem>
          <span slot="start" className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-500 text-[17px] font-bold text-white">{initial}</span>
          <IonLabel>
            <h2 className="!font-semibold">{user?.name ? mv(user.name, 'name') : 'You'}</h2>
            <button type="button" onClick={() => setWho(true)} className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--ion-color-primary)]">
              Viewing as {member ? mv(member.memberName, 'name') : 'Everyone'} <ChevronDown size={14} />
            </button>
          </IonLabel>
        </IonItem>
      </IonList>

      {admin.length > 0 && <Group title={isAdmin ? 'Admin · only you' : 'Research · shared with you'}>{admin.map(page)}</Group>}
      <Group title="Family & accounts">{group('family').map(page)}</Group>
      {/* Goals is on the bottom bar */}
      <Group title="Planning">{group('plan').filter(([to]) => to !== '/goals').map(page)}</Group>
      <Group title="More">
        {sif && <IonItem><Icon I={sif[2]} /><IonLabel color="medium">SIF</IonLabel><IonBadge slot="end" color="medium">Soon</IonBadge></IonItem>}
        {page(['/settings', 'Settings', Settings, '#94a3b8'])}
        <IonItem button detail onClick={() => openFeedback('rate')}><Icon I={MessageSquareText} c="#a78bfa" /><IonLabel>Help &amp; Feedback</IonLabel></IonItem>
      </Group>
      <Group title="You">
        <IonItem><Icon I={Lock} c="#94a3b8" /><IonToggle checked={masked} onIonChange={toggleMask}>Hide Amounts</IonToggle></IonItem>
        <IonItem button onClick={signOut}><Icon I={LogOut} c="#f08a9b" /><IonLabel color="danger">Sign Out</IonLabel></IonItem>
      </Group>

      <p className="pt-5 text-center text-[12.5px] text-[var(--ion-color-medium)]">
        <button type="button" onClick={() => navigate('/about')}>About</button> · <button type="button" onClick={() => navigate('/privacy')}>Privacy</button> ·{' '}
        <button type="button" onClick={() => navigate('/terms')}>Terms</button> · <button type="button" onClick={() => setDonate(true)}>Donate</button>
      </p>
      <p className="pt-2 text-center text-[12.5px] text-[var(--ion-color-medium)]">
        <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">YouTube</a> · <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>
      </p>
      <p className="pt-3 text-center text-[12px] text-[var(--ion-color-medium)]">Capital Friends v1.0 · Your data, your Drive</p>

      <IonModal isOpen={who} onDidDismiss={() => setWho(false)} breakpoints={[0, 0.6, 1]} initialBreakpoint={0.6} handle className="cf-sheet">
        <IonContent>
          <div className="flex items-center justify-between px-4 pt-3">
            <h2 className="text-[20px] font-bold">Viewing as</h2>
            <IonButton fill="clear" color="medium" onClick={() => setWho(false)} aria-label="Close"><X size={22} /></IonButton>
          </div>
          <IonList inset lines="inset" className="cf-inset">
            <IonRadioGroup value={selectedMember} onIonChange={(e) => { setSelectedMember(e.detail.value); setWho(false) }}>
              <IonItem><IonRadio value="all" justify="space-between">Everyone<IonNote className="block text-xs">All family members</IonNote></IonRadio></IonItem>
              {familyMembers.map((m) => (
                <IonItem key={m.memberId}><IonRadio value={m.memberId} justify="space-between">{mv(m.memberName, 'name')}{m.relationship && <IonNote className="block text-xs">{m.relationship}</IonNote>}</IonRadio></IonItem>
              ))}
            </IonRadioGroup>
          </IonList>
        </IonContent>
      </IonModal>
      <DonateDialog open={donate} onClose={() => setDonate(false)} />
    </div>
  )
}

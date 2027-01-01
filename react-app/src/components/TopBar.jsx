import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Sparkles, Bell, ChevronDown, ChevronLeft, ChevronRight, Check, Users, Download, Eye, EyeOff, LogOut } from 'lucide-react'
import { useFamily } from '../context/FamilyContext'
import { useAuth } from '../context/AuthContext'
import { useMask } from '../context/MaskContext'
import { useInstall } from './InstallApp'
import { openAsk } from '../pages/ask/askStore'
import { desktopTitle } from './Header'
import { trailOf } from '../utils/navTrail'
import { usePhoneBar } from './native'
import useActionItems, { useUnseenActions } from '../hooks/useActionItems'
import { GetHelpPill } from './GetHelp'
import { openGetHelp, INSTAGRAM_URL } from './getHelpLinks'
import { YOUTUBE_URL, LINKEDIN_URL } from './FollowCard'
import './shell.css'

// Web top bar: the page's name, then whose money you are viewing, Install app, the bell (opens the Action Items page,
// its count is the same list as on Home), Get help (Instagram) and your avatar (Hide Amounts, Sign Out, About · Privacy · Terms · Get help). The pages are in the side menu.
export default function TopBar() {
  const { pathname, search } = useLocation()
  const bar = usePhoneBar(), above = trailOf(pathname, search), inner = above.length > 0 && !!bar?.title   // inner: an account opened inside a page (EPF › Ravi Verma)
  const trail = inner ? [...above, [desktopTitle(pathname), pathname]] : above     // the pages above this one
  const { selectedMember, setSelectedMember, familyMembers = [] } = useFamily()
  const { user, signOut } = useAuth()
  const { masked, toggleMask, mv } = useMask()
  const inst = useInstall()
  const actions = useActionItems()
  const unseen = useUnseenActions(actions)   // something not yet seen on the Action Items page: the bell rings
  const [open, setOpen] = useState(null)        // 'who' | 'me'

  // one pop-up at a time; a click outside, Esc or a new page closes it
  useEffect(() => { setOpen(null) }, [pathname])
  useEffect(() => {
    if (!open) return undefined
    const off = (e) => { if (!e.target.closest?.('.tb-pop-at')) setOpen(null) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(null) }
    document.addEventListener('pointerdown', off)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc) }
  }, [open])

  const toggle = (k) => setOpen(open === k ? null : k)
  const member = familyMembers.find((m) => m.memberId === selectedMember)
  const initial = String(user?.name || user?.email || 'Y').charAt(0).toUpperCase()

  return (
    <header className="tb">
      {trail.length > 0 && (
        <nav className="tb-trail" aria-label="Where you are">
          <Link to={trail[trail.length - 1][1]} className="tb-back" onClick={(e) => { if (inner && bar.onBack) { e.preventDefault(); bar.onBack() } }} aria-label={`Back to ${trail[trail.length - 1][0]}`} title={`Back to ${trail[trail.length - 1][0]}`}><ChevronLeft size={20} /></Link>
          {trail.map(([name, to]) => <span key={to}><Link to={to}>{name}</Link><ChevronRight size={15} aria-hidden="true" /></span>)}
        </nav>
      )}
      <h1 className="tb-title">{inner ? bar.title : desktopTitle(pathname)}{inner && bar.subtitle && <> <small>{bar.subtitle}</small></>}</h1>
      <span className="tb-grow" />

      <div className="tb-pop-at">
        <button type="button" className="tb-who" aria-expanded={open === 'who'} onClick={() => toggle('who')} title="Viewing as">
          <span>{member ? mv(member.memberName, 'name') : 'Everyone'}</span><ChevronDown size={14} />
        </button>
        {open === 'who' && (
          <div className="tb-pop tb-whopop" role="menu">
            <p className="tb-cap">Viewing as</p>
            <button type="button" className={selectedMember === 'all' ? 'on' : ''} onClick={() => { setSelectedMember('all'); setOpen(null) }}>
              <i className="tb-av all"><Users size={14} /></i><span><b>Everyone</b><small>All family members</small></span>{selectedMember === 'all' && <Check size={16} />}
            </button>
            {familyMembers.map((m) => (
              <button type="button" key={m.memberId} className={selectedMember === m.memberId ? 'on' : ''} onClick={() => { setSelectedMember(m.memberId); setOpen(null) }}>
                <i className="tb-av">{String(mv(m.memberName, 'name') || '?').charAt(0).toUpperCase()}</i>
                <span><b>{mv(m.memberName, 'name')}</b><small>{m.relationship || 'Family member'}</small></span>
                {selectedMember === m.memberId && <Check size={16} />}
              </button>
            ))}
          </div>
        )}
      </div>

      {!inst.installed && inst.canPrompt && (
        <button type="button" className="tb-inst" onClick={inst.install}><Download size={15} />Install app <small>· free, no ads</small></button>
      )}

      {pathname !== '/ask' && <button type="button" className="tb-ask" onClick={openAsk}><Sparkles size={15} />Ask AI</button>}

      <GetHelpPill />

      <Link to="/action-items" className={`tb-ib${pathname === '/action-items' ? ' on' : ''}`} aria-label={actions.length ? `Action items: ${actions.length}` : 'Action items'}>
        <span key={unseen} className={`cf-bell${unseen ? ' rings' : ''}`}><Bell size={19} /></span>{actions.length > 0 && <b>{actions.length}</b>}
      </Link>

      <div className="tb-pop-at">
        <button type="button" className="tb-avatar" aria-label="Your account" aria-expanded={open === 'me'} onClick={() => toggle('me')}>{initial}</button>
        {open === 'me' && (
          <div className="tb-pop tb-mepop" role="menu">
            <div className="tb-me">
              <i className="tb-av big">{initial}</i>
              <span><b>{user?.name ? mv(user.name, 'name') : 'You'}</b><small>{user?.email ? mv(user.email, 'email') : ''}</small></span>
            </div>
            <button type="button" className="tb-mi" role="switch" aria-checked={masked} onClick={toggleMask}>
              {masked ? <EyeOff size={17} /> : <Eye size={17} />}<span>Hide Amounts</span><i className="tb-sw"><b /></i>
            </button>
            <button type="button" className="tb-mi out" onClick={signOut}><LogOut size={17} /><span>Sign Out</span></button>
            <p className="tb-legal">
              <Link to="/about">About</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · <button type="button" onClick={() => { setOpen(null); openGetHelp() }}>Get help</button>
            </p>
            <p className="tb-legal">
              <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">YouTube</a> · <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a> · <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </p>
          </div>
        )}
      </div>

    </header>
  )
}

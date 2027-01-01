// "Notifications on this phone": turn them on or off here, send a test, and see the other devices that get them.
//   <PushCard />        Settings › Alerts: everything
//   <PushCard slim />   Reminders: one line, only while they are off on this device; "X" hides it for a month
//   <PushKeeper />      once in the app: opens a tapped notification's page, and puts a device with a changed address back
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDownToLine, BellOff, BellRing, CalendarClock, IndianRupee, MonitorSmartphone, RotateCw, Settings2, Share, SquarePlus, TrendingUp, X } from 'lucide-react'
import './push.css'
import * as api from '../services/api'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { canPush, isIos, keepOn, onHomeScreen, onNotificationTap, pushState, readDevices, readWhat, thisSub, turnOff, turnOn } from '../utils/push'

const LATER = 'cf-push-later', hidden = () => { try { return Date.now() < Number(localStorage.getItem(LATER) || 0) } catch { return false } }
const dmy = (d) => { const [y, m, k] = String(d || '').split('-'); return k ? `${Number(k)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}` : '' }

function usePush() {
  const { settings, refreshSettings, updateSettings } = useData(), { showToast } = useToast()
  const [address, setAddress] = useState(undefined), [permission, setPermission] = useState(() => (canPush() ? Notification.permission : 'denied')), [busy, setBusy] = useState(''), key = useRef(null)
  useEffect(() => { let alive = true; if (!canPush()) { setAddress(null); return } const look = () => thisSub().then((s) => { if (alive) { setAddress(s?.endpoint || null); setPermission(Notification.permission) } }); look(); window.addEventListener('focus', look); return () => { alive = false; window.removeEventListener('focus', look) } }, [])
  const devices = readDevices(settings), state = settings && address !== undefined ? pushState({ can: canPush(), permission, ios: isIos(), home: onHomeScreen(), here: devices.some((d) => d.e === address) }) : 'wait'
  // the app's public key, asked for before the tap: an iPhone shows its question only straight from a tap
  const askKey = () => (key.current ||= api.getPushKey().then((r) => r.key).catch((e) => { key.current = null; throw e }))
  useEffect(() => { if (state === 'off') askKey().catch(() => {}) }, [state])  
  const run = async (what, f) => { setBusy(what); try { await f() } catch (e) { showToast(e?.message || 'Could not do it. Please try again.', 'error') } finally { setBusy('') } }
  return { state, busy, devices, here: devices.find((d) => d.e === address), phone: isIos() || /android/i.test(navigator.userAgent),
    on: () => run('on', async () => { const r = await turnOn(askKey()); setPermission(Notification.permission); if (r.said !== 'granted') { if (r.said === 'denied') showToast('Blocked in this browser. Settings › Alerts shows how to allow them.'); return } setAddress(r.address); await refreshSettings(); showToast(r.test?.sent ? 'Notifications are on. A test is on its way.' : 'Notifications are on.'); api.pushStart().catch(() => { /* the daily run does it */ }) }),
    what: readWhat(settings), pick: (k) => run(`w${k}`, async () => { const w = readWhat(settings); await updateSettings({ PushWhat: JSON.stringify({ ...w, [k]: w[k] ? 0 : 1 }) }) }),
    off: () => run('off', async () => { await turnOff(); setAddress(null); await refreshSettings(); showToast('Notifications are off on this device.') }),
    remove: (d) => run(d.id, async () => { await api.pushOff({ id: d.id }); await refreshSettings(); showToast(`Removed: ${d.n}`) }),
    test: () => run('test', async () => { const r = await api.pushTest(); await refreshSettings(); showToast(r.sent ? 'Sent. It comes in a few seconds.' : 'It could not be sent. Turn notifications off and on again.', r.sent ? undefined : 'error') }) }
}

/** what can be sent: each with its own switch */
const WHAT = [['due', <CalendarClock key="i" size={17} />, 'Dates', 'Premiums, renewals, FD maturity, EMIs. Also the day before'], ['day', <TrendingUp key="i" size={17} />, 'Your funds, up or down', 'Tuesday to Saturday, when the new NAVs are in'], ['low', <ArrowDownToLine key="i" size={17} />, 'A fund well below its high', 'When it passes 10%, 15%, 20% …, at most once a week'], ['rs', <IndianRupee key="i" size={17} />, 'Show amounts', 'They can then be read on a locked screen']]

/** the browser was told no: it does not let any site ask again, so the person allows it there. The card looks again when they come back */
const Blocked = () => {
  const ios = isIos(), android = /android/i.test(navigator.userAgent), app = onHomeScreen()
  const steps = ios ? [[<Settings2 key="i" size={15} />, <>Open the iPhone&apos;s <b>Settings</b>, then <b>Notifications</b></>], [<BellRing key="i" size={15} />, <>Choose <b>Capital Friends</b> and allow them</>]]
    : android && app ? [[<Settings2 key="i" size={15} />, <>Hold the app&apos;s icon and open <b>App info</b></>], [<BellRing key="i" size={15} />, <>Open <b>Notifications</b> and allow them</>]]
      : [[<Settings2 key="i" size={15} />, <>{android ? 'Tap' : 'Click'} the small icon just before the address <b>capitalfriends.in</b></>], [<BellRing key="i" size={15} />, <>{android ? <>Open <b>Permissions</b>, then <b>Notifications</b></> : <b>Notifications</b>}, and choose <b>Allow</b></>]]
  return <ol className="pn-steps">{steps.map(([icon, t], i) => <li key={i}>{icon}<span>{t}</span></li>)}<li><RotateCw size={15} /><span>Come back here and tap <b>Turn on</b></span></li></ol>
}
const Home = () => <ol className="pn-steps"><li><Share size={15} /><span>Tap <b>Share</b> in Safari</span></li><li><SquarePlus size={15} /><span>Choose <b>Add to Home Screen</b></span></li><li><BellRing size={15} /><span>Open Capital Friends from there and turn them on here</span></li></ol>

export default function PushCard({ slim }) {
  const p = usePush(), { showToast } = useToast(), [gone, setGone] = useState(hidden), it = p.phone ? 'phone' : 'computer', [steps, setSteps] = useState(false)
  if (slim) {
    if (gone || !(p.state === 'off' || p.state === 'home')) return null
    const later = () => { try { localStorage.setItem(LATER, String(Date.now() + 30 * 864e5)) } catch { /* private window */ } setGone(true); showToast('You can turn them on any time in Settings › Alerts.') }
    return (
      <div className="pn slim"><span className="pn-i"><BellRing size={17} /></span><span className="pn-t"><b>Get these on your {it}</b><small>Also when the app is closed</small></span>
        <button type="button" className="pn-b" disabled={!!p.busy} onClick={p.state === 'home' ? () => setSteps(!steps) : p.on}>{p.state === 'home' ? 'How' : p.busy ? 'Turning on…' : 'Turn on'}</button><button type="button" className="pn-x" aria-label="Not now" onClick={later}><X size={17} /></button>
        {steps && <Home />}</div>
    )
  }
  const others = p.devices.filter((d) => d !== p.here)
  return (
    <div className="pn">
      <span className={`pn-i${p.state === 'on' ? ' on' : ''}`}>{p.state === 'blocked' || p.state === 'none' ? <BellOff size={18} /> : <BellRing size={18} />}</span>
      <span className="pn-t"><b>{p.state === 'on' ? `Notifications are on for this ${it}` : `Notifications on this ${it}`}</b>
        <small>{p.state === 'blocked' ? 'They were blocked here before, and a browser does not let an app ask twice. To allow them:'
          : p.state === 'none' ? 'This browser cannot show them. Open capitalfriends.in in Chrome, Edge, Firefox or Safari.'
            : p.state === 'home' ? 'An iPhone shows them for an app on its Home Screen:'
              : 'Also when the app is closed. Two a day at most.'}</small></span>
      {p.state === 'off' && <button type="button" className="pn-b" disabled={!!p.busy} onClick={p.on}>{p.busy === 'on' ? 'Turning on…' : 'Turn on'}</button>}
      {p.state === 'on' && <span className="pn-a"><button type="button" className="pn-b line" disabled={!!p.busy} onClick={p.test}>{p.busy === 'test' ? 'Sending…' : 'Send a test'}</button><button type="button" className="pn-b line" disabled={!!p.busy} onClick={p.off}>{p.busy === 'off' ? 'Turning off…' : 'Turn off'}</button></span>}
      {p.state === 'home' && <Home />}{p.state === 'blocked' && <Blocked />}
      {p.devices.length > 0 && <div className="pn-w" role="group" aria-label="What to send">{WHAT.map(([k, icon, t, s]) => <button key={k} type="button" role="switch" aria-checked={!!p.what[k]} disabled={(k === 'rs' && !p.what.day) || p.busy === `w${k}`} onClick={() => p.pick(k)}>{icon}<span><b>{t}</b><small>{s}</small></span><i /></button>)}</div>}
      {others.length > 0 && <ul className="pn-d">{others.map((d) => <li key={d.id}><MonitorSmartphone size={15} /><span>{d.n}{' '}{d.at && <small>since {dmy(d.at)}</small>}</span><button type="button" disabled={!!p.busy} onClick={() => p.remove(d)}>{p.busy === d.id ? 'Removing…' : 'Remove'}</button></li>)}</ul>}
      {p.state === 'on' && p.phone && !isIos() && <p className="pn-h">Not coming? In the phone&apos;s Settings, open Apps, Chrome (or Capital Friends): allow Notifications, and set Battery to Unrestricted.</p>}
    </div>
  )
}

export function PushKeeper() {
  const { settings, refreshSettings } = useData(), navigate = useNavigate(), done = useRef(false)
  useEffect(() => onNotificationTap((path) => navigate(path)), [navigate])
  useEffect(() => { if (!settings || done.current) return; done.current = true; keepOn(settings).then((put) => { if (put) refreshSettings() }).catch(() => {}) }, [settings]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

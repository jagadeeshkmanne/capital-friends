// "Notifications on this phone": turn them on or off here, send a test, and see the other devices that get them.
//   <PushCard />        Settings › Alerts: everything
//   <PushCard slim />   Reminders: one line, only while they are off on this device; "X" hides it for a month
//   <PushBanner />      the same line on Home, for a family that has something to be reminded of
//   <PushKeeper />      once in the app: opens a tapped notification's page, and puts a device with a changed address back
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Newspaper, ArrowDownToLine, BellOff, BellRing, CalendarClock, FileUp, IndianRupee, MonitorSmartphone, RotateCw, Settings2, Share, SquarePlus, TrendingUp, TriangleAlert, X } from 'lucide-react'
import './push.css'
import * as api from '../services/api'
import Modal from './Modal'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { appKey, canPush, isIos, keepOn, onHomeScreen, onNotificationTap, pushState, readDevices, readWhat, thisSub, turnOff, turnOn, waiting, warnsOfSpam } from '../utils/push'

const LATER = 'cf-push-later', hidden = () => { try { return Date.now() < Number(localStorage.getItem(LATER) || 0) } catch { return false } }
const dmy = (d) => { const [y, m, k] = String(d || '').split('-'); return k ? `${Number(k)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}` : '' }

function usePush() {
  const { settings, refreshSettings, updateSettings } = useData(), { showToast } = useToast()
  const [address, setAddress] = useState(undefined), [permission, setPermission] = useState(() => (canPush() ? Notification.permission : 'denied')), [busy, setBusy] = useState(''), [help, setHelp] = useState(false)
  useEffect(() => { let alive = true; if (!canPush()) { setAddress(null); return } const look = () => thisSub().then((s) => { if (alive) { setAddress(s?.endpoint || null); setPermission(Notification.permission) } }); look(); window.addEventListener('focus', look); return () => { alive = false; window.removeEventListener('focus', look) } }, [settings?.PushDevices])   // also when PushKeeper has just given this device a new address
  const devices = readDevices(settings), state = settings && address !== undefined ? pushState({ can: canPush(), permission, ios: isIos(), home: onHomeScreen(), here: devices.some((d) => d.e === address) || waiting(address) }) : 'wait'
  // the app's public key, asked for before the tap: an iPhone shows its question only straight from a tap
  useEffect(() => { if (state === 'off') appKey().catch(() => {}) }, [state])
  const run = async (what, f) => { setBusy(what); try { await f() } catch (e) { showToast(e?.message || 'Could not do it. Please try again.', 'error') } finally { setBusy('') } }
  return { state, busy, devices, help, setHelp, here: devices.find((d) => d.e === address), phone: isIos() || /android/i.test(navigator.userAgent),
    on: () => run('on', async () => { const r = await turnOn(appKey()); setPermission(Notification.permission); if (r.said !== 'granted') { if (r.said === 'denied') showToast('Blocked in this browser. Settings › Alerts shows how to allow them.'); return } setAddress(r.address); setHelp(warnsOfSpam()); showToast('Notifications are on. A test is on its way.')
      // the sheet is told behind it: it can take a minute, and the next open does it when this does not
      r.saving.then(async (x) => { await refreshSettings(); if (!x.test?.sent) showToast('They are on, but the test could not be sent. Try Send a test in Settings › Alerts.', 'error'); await api.pushStart() }).catch(() => { /* keepOn and the daily run do it */ }) }),
    what: readWhat(settings), pick: (k) => run(`w${k}`, async () => { const w = readWhat(settings); await updateSettings({ PushWhat: JSON.stringify({ ...w, [k]: w[k] ? 0 : 1 }) }) }),
    off: () => run('off', async () => { await turnOff(); setAddress(null); await refreshSettings(); showToast('Notifications are off on this device.') }),
    remove: (d) => run(d.id, async () => { await api.pushOff({ id: d.id }); await refreshSettings(); showToast(`Removed: ${d.n}`) }),
    test: () => run('test', async () => { const r = await api.pushTest(); await refreshSettings(); showToast(r.sent ? 'Sent. It comes in a few seconds.' : 'It could not be sent. Turn notifications off and on again.', r.sent ? undefined : 'error') }) }
}

/** what can be sent: each with its own switch */
const WHAT = [['due', <CalendarClock key="i" size={17} />, 'Dates', 'Premiums, renewals, FD maturity, EMIs. Also the day before'], ['day', <TrendingUp key="i" size={17} />, 'Your funds, up or down', 'Tuesday to Saturday, when the new NAVs are in'], ['low', <ArrowDownToLine key="i" size={17} />, 'A fund well below its high', 'When it passes 10%, 15%, 20% …, at most once a week'], ['news', <Newspaper key="i" size={17} />, 'News about what you hold', 'From RBI and SEBI. Only when it is about you, once a day at most'], ['add', <FileUp key="i" size={17} />, 'Statements to add', 'Once a month: the CAS of your funds, and bank and cards if you import them'], ['rs', <IndianRupee key="i" size={17} />, 'Show amounts', 'They can then be read on a locked screen']]

/** the browser was told no: it does not let any site ask again, so the person allows it there. The card looks again when they come back */
const Blocked = () => {
  const ios = isIos(), android = /android/i.test(navigator.userAgent), app = onHomeScreen()
  const steps = ios ? [[<Settings2 key="i" size={15} />, <>Open the iPhone&apos;s <b>Settings</b>, then <b>Notifications</b></>], [<BellRing key="i" size={15} />, <>Choose <b>Capital Friends</b> and allow them</>]]
    : android && app ? [[<Settings2 key="i" size={15} />, <>Hold the app&apos;s icon and open <b>App info</b></>], [<BellRing key="i" size={15} />, <>Open <b>Notifications</b> and allow them</>]]
      : [[<Settings2 key="i" size={15} />, <>{android ? 'Tap' : 'Click'} the small icon just before the address <b>capitalfriends.in</b></>], [<BellRing key="i" size={15} />, <>{android ? <>Open <b>Permissions</b>, then <b>Notifications</b></> : <b>Notifications</b>}, and choose <b>Allow</b></>]]
  return <ol className="pn-steps">{steps.map(([icon, t], i) => <li key={i}>{icon}<span>{t}</span></li>)}<li><RotateCw size={15} /><span>Come back here and tap <b>Turn on</b></span></li></ol>
}
const Home = () => <ol className="pn-steps"><li><Share size={15} /><span>Tap <b>Share</b> in Safari</span></li><li><SquarePlus size={15} /><span>Choose <b>Add to Home Screen</b></span></li><li><BellRing size={15} /><span>Open Capital Friends from there and turn them on here</span></li></ol>

/** Chrome on Android: what its "Possible spam" is, and the two taps that end it. Shown right after they are turned on, when the test comes */
const Note = ({ n, title, last, children }) => <figure><div><p><TriangleAlert size={13} />Chrome · capitalfriends.in</p><b>{title}</b><span><i>Unsubscribe</i><em>{last}</em></span></div><figcaption><u>{n}</u>{children}</figcaption></figure>
function SpamHelp({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="One last step" sheet>
      <div className="pn-sp">
        <p>A test is on its way: pull down from the top of your screen. It can take a minute.</p>
        <p>Capital Friends is a website, not a Play Store app. So Chrome may show this first message as <b>Possible spam</b>. It is safe, and it is from us. Two taps, only once:</p>
        <div className="pn-two"><Note n="1" title="Possible spam" last="Show notification">Tap <b>Show notification</b></Note><Note n="2" title="Reminders are set up" last="Always allow">Tap <b>Always allow</b></Note></div>
        <button type="button" className="pn-b" onClick={onClose}>Done</button>
      </div>
    </Modal>
  )
}

export default function PushCard({ slim, home }) {
  const p = usePush(), { showToast } = useToast(), [gone, setGone] = useState(hidden), it = p.phone ? 'phone' : 'computer', [steps, setSteps] = useState(false)
  if (slim) {
    if (gone || !(p.state === 'off' || p.state === 'home')) return p.help ? <SpamHelp open onClose={() => p.setHelp(false)} /> : null
    const later = () => { try { localStorage.setItem(LATER, String(Date.now() + 30 * 864e5)) } catch { /* private window */ } setGone(true); showToast('You can turn them on any time in Settings › Alerts.') }
    return (
      <div className={`pn slim${home ? ' top' : ''}`}><span className="pn-i"><BellRing size={17} /></span><span className="pn-t"><b>{home ? `Reminders on your ${it}` : `Get these on your ${it}`}</b><small>{home ? <>Premiums, EMIs, FDs, funds<i>. Also when the app is closed</i></> : 'Also when the app is closed'}</small></span>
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
      {p.state === 'off' && warnsOfSpam() && <p className="pn-h note"><TriangleAlert size={15} /><span>Capital Friends is a website, not a Play Store app. So Chrome may first show our message as <b>&quot;Possible spam&quot;</b>. It is safe, and it is from us: tap <b>Show notification</b>, then <b>Always allow</b>. You do this only once.</span></p>}
      {p.state === 'home' && <Home />}{p.state === 'blocked' && <Blocked />}
      {p.devices.length > 0 && <div className="pn-w" role="group" aria-label="What to send">{WHAT.map(([k, icon, t, s]) => <button key={k} type="button" role="switch" aria-checked={!!p.what[k]} disabled={(k === 'rs' && !p.what.day) || p.busy === `w${k}`} onClick={() => p.pick(k)}>{icon}<span><b>{t}</b><small>{s}</small></span><i /></button>)}</div>}
      {others.length > 0 && <ul className="pn-d">{others.map((d) => <li key={d.id}><MonitorSmartphone size={15} /><span>{d.n}{' '}{d.at && <small>since {dmy(d.at)}</small>}</span><button type="button" disabled={!!p.busy} onClick={() => p.remove(d)}>{p.busy === d.id ? 'Removing…' : 'Remove'}</button></li>)}</ul>}
      {p.state === 'on' && warnsOfSpam() && <p className="pn-h">It says &quot;Possible spam&quot;? <button type="button" onClick={() => p.setHelp(true)}>Two taps end it</button></p>}
      <SpamHelp open={p.help} onClose={() => p.setHelp(false)} />
      {p.state === 'on' && p.phone && !isIos() && <p className="pn-h">Not coming? In the phone&apos;s Settings, open Apps, Chrome (or Capital Friends): allow Notifications, and set Battery to Unrestricted.</p>}
    </div>
  )
}

/** on Home, when there is something to be reminded of: most people never open Settings */
export function PushBanner() {
  const { pathname } = useLocation(), { mfHoldings, stockHoldings, otherInvList, liabilityList, insurancePolicies } = useData()
  return pathname === '/dashboard' && [mfHoldings, stockHoldings, otherInvList, liabilityList, insurancePolicies].some((l) => l?.length) ? <PushCard slim home /> : null
}

export function PushKeeper() {
  const { settings, settingsAt, refreshSettings } = useData(), navigate = useNavigate(), done = useRef(false)
  useEffect(() => onNotificationTap((path) => navigate(path)), [navigate])
  useEffect(() => { if (!settings || !settingsAt || done.current) return; done.current = true; keepOn(settings).then((put) => { if (put) refreshSettings() }).catch(() => {}) }, [settings, settingsAt]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// Notifications on this phone or computer, also when the app is closed. The browser gives this device an address; the family's own
// sheet keeps it (Settings › PushDevices), and the day's reminders go to it with the daily email (gas-webapp/Push.js).
import * as api from '../services/api'

const FLAG = 'cf-push'   // '1' where the person turned them on, so a changed address is given again by itself
const flag = { on: () => { try { return localStorage.getItem(FLAG) === '1' } catch { return false } }, set: (v) => { try { if (v) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG) } catch { /* private window */ } } }

/** the devices in the sheet: [{ id, n (name), e (address), at }] */
export function readDevices(settings) { try { const l = JSON.parse(settings?.PushDevices || '[]'); return Array.isArray(l) ? l.filter((d) => d?.id && d.e) : [] } catch { return [] } }

/** was "Yes, paid" tapped in a notification on this device a moment ago, for this date? public/sw.js leaves the note; it is read once */
export async function wasTapped(key) {
  try {
    const c = await caches.open('cf-tap'), r = await c.match('/tapped'); if (!r) return false
    const m = await r.json(); await c.delete('/tapped')
    return m.key === key && Date.now() - m.at < 15 * 60e3   // time to sign in
  } catch { return false }
}

/** which notifications the family wants, all but the amounts on at first (Settings › PushWhat): { due, day, low, rs } */
export function readWhat(settings) { let w = {}; try { w = JSON.parse(settings?.PushWhat || '{}') || {} } catch { /* as at first */ } return { due: 1, day: 1, low: 1, rs: 0, ...w } }

/**
 * what this device can do: 'on' · 'off' · 'blocked' (the browser was told no) · 'home' (an iPhone shows them only for an app on its Home
 * Screen) · 'none' (this browser cannot)
 */
export function pushState({ can, permission, ios, home, here }) {
  if (!can) return ios && !home ? 'home' : 'none'
  if (permission === 'denied') return 'blocked'
  return here && permission === 'granted' ? 'on' : 'off'
}

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const onHomeScreen = () => !!(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** "Chrome on Android", "the app on iPhone": how Settings names this device */
export function deviceName(ua = navigator.userAgent, home = onHomeScreen(), ios = isIos()) {
  const os = ios ? (/ipad/i.test(ua) || !/iphone/i.test(ua) ? 'iPad' : 'iPhone') : /android/i.test(ua) ? 'Android' : /cros/i.test(ua) ? 'Chromebook' : /windows/i.test(ua) ? 'Windows' : /mac os/i.test(ua) ? 'Mac' : /linux/i.test(ua) ? 'Linux' : 'this device'
  const by = home ? 'The app' : /edg/i.test(ua) ? 'Edge' : /samsungbrowser/i.test(ua) ? 'Samsung Internet' : /opr\//i.test(ua) ? 'Opera' : /firefox|fxios/i.test(ua) ? 'Firefox' : /chrome|crios/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Browser'
  return `${by} on ${os}`
}

const bytes = (b64) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)) }
const sameKey = (sub, key) => { const k = sub.options?.applicationServerKey; if (!k) return true; const a = new Uint8Array(k), b = bytes(key); return a.length === b.length && a.every((x, i) => x === b[i]) }
async function worker() {
  if (!(await navigator.serviceWorker.getRegistration('/'))) await navigator.serviceWorker.register('/sw.js')
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('The browser did not get ready. Reload the page and try again.')), 8000))])
}
/** this device's address now, or null */
export async function thisSub() { try { const reg = await navigator.serviceWorker.getRegistration('/'); return (await reg?.pushManager?.getSubscription()) || null } catch { return null } }

async function subscribe(key, test) {
  const reg = await worker(); let sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })
  const j = sub.toJSON(), r = await api.pushOn({ address: sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, name: deviceName(), test })
  flag.set(true)
  return { ...r, address: sub.endpoint }
}
/** from a tap on "Turn on": asks the browser first (it must come straight from the tap), then tells the sheet. key: a promise of the app's public key */
export async function turnOn(key) {
  const said = await Notification.requestPermission()
  if (said !== 'granted') return { said }
  return { said, ...(await subscribe(await key, true)) }
}
/** this device stops: in the browser and in the sheet */
export async function turnOff() {
  const sub = await thisSub(); flag.set(false)
  if (!sub) return
  const address = sub.endpoint; try { await sub.unsubscribe() } catch { /* already gone */ }
  await api.pushOff({ address })
}
/**
 * before signing out: a phone nobody is signed in on must not show this family's reminders. The browser forgets its address here; the sheet is
 * told only while the sign-in still works (never a Google window in the middle of signing out), and else drops it at the next try. 2.5 seconds at most
 */
export async function forgetDevice() {
  if (!canPush() || !flag.on()) return
  const all = async () => { const sub = await thisSub(), address = sub?.endpoint; flag.set(false); if (!sub) return; await sub.unsubscribe(); if (api.isTokenValid()) await api.pushOff({ address }) }
  await Promise.race([all().catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
}
/** once after the app opens: a device that had them on but is no longer in the sheet (the browser changed its address) is put back */
export async function keepOn(settings) {
  if (!canPush() || !flag.on() || Notification.permission !== 'granted') return false
  const sub = await thisSub(); if (sub && readDevices(settings).some((d) => d.e === sub.endpoint)) return false
  await subscribe((await api.getPushKey()).key, false); return true
}
/** a tap on a notification while the app is open: the service worker asks the app to open the page */
export function onNotificationTap(open) {
  if (!('serviceWorker' in navigator)) return () => {}
  const f = (e) => { if (e.data?.type !== 'cf-open') return; e.ports?.[0]?.postMessage('ok'); if (/^\/(?!\/)/.test(e.data.path || '')) open(e.data.path) }
  navigator.serviceWorker.addEventListener('message', f); return () => navigator.serviceWorker.removeEventListener('message', f)
}

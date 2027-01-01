// Capital Friends service worker: it makes the site installable as an app, and shows its notifications when the app is closed.
// It keeps no page and answers nothing itself, so every open loads the latest deploy and nothing can go stale.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})

// A notification from the family's own daily check (gas-webapp/Push.js): { title, body, url, tag, kind, bars, list, act }. kind: its
// colour picture (/n/…png); bars: [[fund, % of the day]] and list: [[kind, name, when]], drawn as a small picture where the browser shows
// one; act: [[button, page or '']]. Every message is shown: phones switch notifications off for an app that receives one and shows nothing.
const KINDS = { up: '📈', down: '📉', low: '⬇️', shield: '🛡️', late: '⚠️', bank: '🏦', home: '🏠', card: '💳', bell: '🔔', file: '📄', news: '📰' }
// Safari (iPhone, iPad, Mac) shows only the app's own icon: an emoji says the kind there
const SAFARI = /safari/i.test(navigator.userAgent) && !/chrome|chromium|android|edg|firefox/i.test(navigator.userAgent)
// Chrome on a Mac uses the Mac's own notifications, which have no room for a picture
const PICTURES = 'image' in Notification.prototype && !/macintosh/i.test(navigator.userAgent)
self.addEventListener('push', (e) => {
  let m = {}
  try { m = (e.data && e.data.json()) || {} } catch { m = {} }
  e.waitUntil((async () => {
    const title = String(m.title || 'Capital Friends'), kind = KINDS[m.kind] ? m.kind : '', options = { body: String(m.body || 'Open the app to see what needs doing'), icon: kind ? `/n/${kind}.png` : '/pwa-192.png', badge: '/badge-96.png', tag: String(m.tag || 'cf'), renotify: true, data: { url: String(m.url || '/') } }
    const act = (Array.isArray(m.act) ? m.act : []).slice(0, 2), list = Array.isArray(m.list) ? m.list : [], bars = Array.isArray(m.bars) ? m.bars : []
    if ('actions' in Notification.prototype && act.length) { options.actions = act.map(([t], i) => ({ action: String(i), title: String(t) })); options.data.act = act.map(([, u]) => String(u || '')) }
    if (PICTURES && (bars.length > 1 || list.length)) { const image = await Promise.race([(list.length ? dates(list) : movers(bars)).catch(() => ''), new Promise((r) => setTimeout(() => r(''), 2500))]); if (image) options.image = image }
    if (list.length && !options.image) options.body = list.map(([k, n, w]) => `${KINDS[k] || '🔔'} ${n}${w ? ` · ${w}` : ''}`).join('\n')
    await self.registration.showNotification(SAFARI && kind ? `${title} ${KINDS[kind]}` : title, options)
  })())
})

// the pictures are 2 to 1, the shape phones show
const W = 720, H = 360, FONT = 'system-ui, Roboto, sans-serif'
function paper() { const c = new OffscreenCanvas(W, H), x = c.getContext('2d'), bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#10182c'); bg.addColorStop(1, '#14223a'); x.fillStyle = bg; x.fillRect(0, 0, W, H); x.textBaseline = 'middle'; return [c, x] }
function fit(x, text, most) { let t = String(text); while (x.measureText(t).width > most && t.length > 4) t = `${t.replace(/…$/, '').slice(0, -1)}…`; return t }
async function png(c) { const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return `data:image/png;base64,${btoa(s)}` }

/** the dates as a list: its colour picture, the name, and when */
const COLOUR = { up: '#4fd1a1', down: '#f78a9c', low: '#8ea7ff', shield: '#5cc8ff', late: '#ff9f5a', bank: '#fbbf24', home: '#a78bfa', card: '#a78bfa', bell: '#fbbf24', file: '#22d3ee', news: '#7cb4ff' }
async function dates(list) {
  const [c, x] = paper(), l = list.slice(0, 4), row = Math.min(108, (H - 24) / l.length), top = (H - row * l.length) / 2
  const icons = await Promise.all(l.map(([k]) => (KINDS[k] ? fetch(`/n/${k}.png`).then((r) => r.blob()).then((b) => createImageBitmap(b)).catch(() => null) : null)))
  l.forEach(([k, n, w], i) => {
    const y = top + row * (i + 0.5), colour = COLOUR[k] || '#94a3b8'; if (i) { x.fillStyle = '#22304d'; x.fillRect(30, y - row / 2, W - 60, 2) }
    if (w) { if (icons[i]) x.drawImage(icons[i], 30, y - 28, 56, 56); else { x.fillStyle = `${colour}55`; x.beginPath(); x.roundRect(30, y - 28, 56, 56, 15); x.fill() } }
    x.font = `700 25px ${FONT}`; const wide = w ? x.measureText(w).width + 36 : 0; if (w) { x.fillStyle = `${colour}2e`; x.beginPath(); x.roundRect(W - 30 - wide, y - 22, wide, 44, 22); x.fill(); x.fillStyle = colour; x.textAlign = 'center'; x.fillText(w, W - 30 - wide / 2, y + 1) }
    x.font = `500 29px ${FONT}`; x.textAlign = 'left'; x.fillStyle = w ? '#e6ebf6' : '#a3aec6'; x.fillText(fit(x, n, W - 150 - wide), 106, y + 1)
  })
  return png(c)
}

/** the day's biggest movers as bars: green up, red down */
async function movers(bars) {
  const list = bars.slice(0, 4).map(([n, v]) => [String(n), Number(v) || 0]), [c, x] = paper(), most = Math.max(0.1, ...list.map(([, v]) => Math.abs(v))), row = (H - 56) / list.length
  list.forEach(([n, v], i) => {
    const y = 28 + row * (i + 0.5), up = v >= 0; x.font = `500 27px ${FONT}`; x.fillStyle = '#c9d2e5'; x.textAlign = 'left'; x.fillText(fit(x, n, 292), 34, y)
    x.fillStyle = up ? '#3cc795' : '#ef7488'; x.beginPath(); x.roundRect(346, y - 10, Math.max(8, (Math.abs(v) / most) * 228), 20, 10); x.fill()
    x.font = `700 28px ${FONT}`; x.fillStyle = up ? '#4fd1a1' : '#f78a9c'; x.textAlign = 'right'; x.fillText(`${up ? '+' : '−'}${Math.abs(v).toFixed(1)}%`, W - 34, y)
  })
  return png(c)
}

// A tap, or one of its buttons, opens a page: in the app if it is open already (it changes the page itself, nothing is loaded again),
// else in a new window. "Not yet" only closes it. "Yes, paid" leaves a note on this device (the cache cf-tap, read once by
// utils/push.js), so the app marks it without asking again; the same link from anywhere else always asks first.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const data = e.notification.data || {}, page = e.action ? (data.act || [])[Number(e.action)] : data.url || '/'; if (e.action && !page) return
  const to = new URL(page || '/', self.location.origin), url = to.origin === self.location.origin ? to.href : self.location.origin
  const mark = e.action ? to.searchParams.get('done') : ''
  e.waitUntil((async () => {
    if (mark) { try { await (await caches.open('cf-tap')).put('/tapped', new Response(JSON.stringify({ key: mark, at: Date.now() }))) } catch { /* then the app asks */ } }
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(self.location.origin))
    for (const c of open) {
      const ok = await new Promise((done) => { const ch = new MessageChannel(); ch.port1.onmessage = () => done(true); setTimeout(() => done(false), 400); c.postMessage({ type: 'cf-open', path: to.pathname + to.search }, [ch.port2]) })
      if (ok) { try { await c.focus() } catch { /* the phone does it */ } return }
    }
    await self.clients.openWindow(url)
  })())
})

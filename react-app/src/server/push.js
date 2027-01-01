// Notifications on a phone or computer, also when the app is closed (gas-webapp/Push.js sends them). Standard Web Push, with no
// other company's service to sign up for: the phone keeps its own line to Google, Apple or Mozilla, and they pass the message
// on. It is locked for that one device before it leaves (RFC 8291), so they carry it without being able to read it, and it is
// signed with the app's own key (RFC 8292), so nobody else can send one.
//   keys(random)   a new key pair for the app, made once: { pub, priv }
//   request(device, message, { keys, random, now, ttl, urgent }) → { headers, bytes } to post to the device's address
// random(n) gives n random numbers from 0 to 255: Apps Script has no crypto.getRandomValues, so the caller brings them.
import { p256, gcm, hmac, sha256 } from './vendor/noble-push.js'
import { pushText } from '../utils/pushText'
import { fundNews } from '../utils/fundNews'
import { heldBy, newsFor, newsPush } from '../utils/familyNews'

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export function b64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0)
    s += ABC[n >> 18] + ABC[(n >> 12) & 63] + (i + 1 < bytes.length ? ABC[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? ABC[n & 63] : '')
  }
  return s
}
export function unb64(text) {
  const s = String(text || '').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'), out = []
  let n = 0, bits = 0
  for (const c of s) {
    const v = ABC.indexOf(c); if (v < 0) throw new Error('Not base64')
    n = ((n << 6) | v) & 0xffffff; bits += 6
    if (bits >= 8) { bits -= 8; out.push((n >> bits) & 255) }
  }
  return Uint8Array.from(out)
}
/** text to UTF-8 (Apps Script has no TextEncoder); half of a cut emoji becomes "?" instead of an error */
export function utf8(text) {
  const s = String(text).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '?').replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1?'), e = encodeURIComponent(s), out = []
  for (let i = 0; i < e.length; i++) { if (e[i] === '%') { out.push(parseInt(e.substr(i + 1, 2), 16)); i += 2 } else out.push(e.charCodeAt(i)) }
  return Uint8Array.from(out)
}
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }
const mac = (key, ...parts) => hmac(sha256, key, join(...parts))
const newPrivate = (random) => { for (let i = 0; i < 20; i++) { const k = Uint8Array.from(random(32)); if (k.length === 32 && p256.utils.isValidPrivateKey(k)) return k } throw new Error('No random numbers') }

export function keys(random) { const priv = newPrivate(random); return { pub: b64(p256.getPublicKey(priv, false)), priv: b64(priv) } }

/** RFC 8291: the message, locked for the device with a key used once. own, salt: only for the tests */
export function lock(text, p256dh, auth, { random, own, salt } = {}) {
  const theirs = unb64(p256dh), secret = unb64(auth), mine = own || newPrivate(random), pub = p256.getPublicKey(mine, false), s = salt || Uint8Array.from(random(16)), one = Uint8Array.of(1)
  if (theirs.length !== 65 || secret.length !== 16) throw new Error('Not a device key')
  const shared = p256.getSharedSecret(mine, theirs, false).slice(1, 33)
  const ikm = mac(mac(secret, shared), utf8('WebPush: info'), Uint8Array.of(0), theirs, pub, one), prk = mac(s, ikm)
  const key = mac(prk, utf8('Content-Encoding: aes128gcm'), Uint8Array.of(0), one).slice(0, 16), nonce = mac(prk, utf8('Content-Encoding: nonce'), Uint8Array.of(0), one).slice(0, 12)
  return join(s, Uint8Array.of(0, 0, 16, 0, 65), pub, gcm(key, nonce).encrypt(join(utf8(text), Uint8Array.of(2))))
}
/** RFC 8292: says who is sending, for this push service only, for 12 hours */
export function signed(address, { pub, priv }, now, from = 'https://capitalfriends.in') {
  const aud = (/^https:\/\/[^/]+/.exec(address) || [])[0]; if (!aud) throw new Error('Not an address')
  const part = (o) => b64(utf8(JSON.stringify(o))), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: from })}`
  return `vapid t=${head}.${b64(p256.sign(sha256(utf8(head)), unb64(priv)).toCompactRawBytes())}, k=${pub}`
}
export function request(device, message, { keys: k, random, now = Date.now(), ttl = 86400, urgent = false }) {
  const bytes = lock(JSON.stringify(message), device.p, device.a, { random })
  return { headers: { Authorization: signed(device.e, k, now), 'Content-Encoding': 'aes128gcm', TTL: String(ttl), Urgency: urgent ? 'high' : 'normal' },
    bytes: Array.from(bytes, (b) => (b > 127 ? b - 256 : b)) }   // Apps Script's bytes go from -128 to 127
}
export { pushText, fundNews }
/** RBI's and SEBI's releases about what the family holds, as one message: items (the public list), data { otherInvestments, stockHoldings,
 *  bankAccounts, liabilities, mfHoldings }, seen (the ids sent before) → { msg, seen } (utils/familyNews.js) */
export const familyNews = (items, data, seen, now) => newsPush(newsFor(items, heldBy(data)).mine, seen, now)

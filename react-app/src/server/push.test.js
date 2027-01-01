/* global Buffer */
import { describe, it, expect } from 'vitest'
import crypto from 'node:crypto'
import { b64, keys, lock, request, signed, unb64, utf8 } from './push'
import { pushText } from '../utils/pushText'

const random = (n) => [...crypto.randomBytes(n)]
const B = (u) => Buffer.from(u)
/** opens a locked message the way a browser does, with Node's own crypto (none of the app's code) */
function open(body, device) {
  const b = B(body), salt = b.subarray(0, 16), rs = b.readUInt32BE(16), n = b[20], pub = b.subarray(21, 21 + n), data = b.subarray(21 + n)
  const shared = device.ecdh.computeSecret(pub), h = (k, d) => crypto.createHmac('sha256', k).update(d).digest()
  const ikm = h(h(device.auth, shared), Buffer.concat([Buffer.from('WebPush: info\0'), device.ecdh.getPublicKey(), pub, Buffer.from([1])])), prk = h(salt, ikm)
  const d = crypto.createDecipheriv('aes-128-gcm', h(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16), h(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12))
  d.setAuthTag(data.subarray(-16)); const text = Buffer.concat([d.update(data.subarray(0, -16)), d.final()])
  return { rs, end: text[text.length - 1], text: text.subarray(0, -1).toString('utf8') }
}
const device = () => { const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); return { ecdh, auth: crypto.randomBytes(16) } }

describe('a notification, locked and signed', () => {
  it('gives the exact bytes of the example in RFC 8291', () => {
    const own = unb64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt = unb64('DGv6ra1nlYgDCS1FRnbzlw')
    const out = lock('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { own, salt })
    expect(b64(out)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  })
  it('opens on the device it was locked for, with any text', () => {
    for (const text of ['LIC premium', 'घर का लोन · తెలుగు · 🎉', 'x'.repeat(2500)]) {
      const d = device(), m = open(lock(text, b64(d.ecdh.getPublicKey()), b64(d.auth), { random }), d)
      expect(m.text).toBe(text); expect(m.end).toBe(2); expect(m.rs).toBe(4096)
    }
  })
  it('does not open on another device', () => {
    const d = device(), other = device(), body = lock('secret', b64(d.ecdh.getPublicKey()), b64(d.auth), { random })
    expect(() => open(body, other)).toThrow()
  })
  it('is signed by the app, for that push service only', () => {
    const k = keys(random), now = Date.UTC(2027, 0, 1), head = signed('https://web.push.apple.com/abc', k, now), [, t, pub] = /^vapid t=([^,]+), k=(.+)$/.exec(head)
    const [h, c, s] = t.split('.'), raw = unb64(pub)
    const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)) }, format: 'jwk' })
    expect(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, B(unb64(s)))).toBe(true)
    expect(JSON.parse(B(unb64(h)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(B(unb64(c)))).toEqual({ aud: 'https://web.push.apple.com', exp: now / 1000 + 43200, sub: 'https://capitalfriends.in' })
  })
  it('gives what Apps Script sends: signed bytes and the four headers', () => {
    const d = device(), r = request({ e: 'https://fcm.googleapis.com/fcm/send/x', p: b64(d.ecdh.getPublicKey()), a: b64(d.auth) }, { title: 'Hi' }, { keys: keys(random), random })
    expect(Math.min(...r.bytes)).toBeGreaterThanOrEqual(-128); expect(Math.max(...r.bytes)).toBeLessThanOrEqual(127)
    expect(JSON.parse(open(r.bytes.map((b) => b & 255), d).text)).toEqual({ title: 'Hi' })
    expect(Object.keys(r.headers).sort()).toEqual(['Authorization', 'Content-Encoding', 'TTL', 'Urgency'])
  })
  it('refuses what is not a device key', () => { expect(() => lock('x', 'AAAA', 'AAAA', { random })).toThrow(); expect(() => signed('http://x', keys(random), 0)).toThrow() })
  it('reads and writes base64 and UTF-8 like everyone else', () => {
    for (let n = 0; n < 40; n++) { const b = crypto.randomBytes(n); expect(b64(b)).toBe(b.toString('base64url')); expect(B(unb64(b.toString('base64')))).toEqual(b) }
    for (const s of ['', 'a', 'é₹', '😀', 'अ']) expect(B(utf8(s))).toEqual(Buffer.from(s))
    expect(B(utf8('a\uD83D')).toString()).toBe('a?')
  })
})

describe('what it says about dates', () => {
  const D = (d) => new Date(2027, 0, d), P = (x) => ({ key: 'ins:P1:2027-01-08', title: 'Term insurance premium', kind: 'premium', life: true, by: 'Life Insurance Corporation of India', ask: 'paid', days: 7, date: D(8), ...x }), DONE = '/reminders?done=ins%3AP1%3A2027-01-08'
  const say = (x) => { const m = pushText({ due: [x] }); return [m.title, m.body, m.kind, (m.act || []).map((b) => b[0]).join('|')] }, R = (x) => P({ title: 'Health insurance renewal', life: false, by: 'Star Health and Allied Insurance Co Ltd', ask: 'renewed', ...x })
  it('a premium: before, on the day, and the question after it', () => {
    expect(pushText({ due: [P()] })).toEqual({ title: 'LIC premium in 7 days', body: 'By 8 Jan, so that the cover goes on', url: '/reminders', kind: 'shield', act: [['Paid already', DONE]] })
    expect(say(P({ days: 0 }))).toEqual(['LIC premium is due today', 'The cover goes on once it is paid', 'shield', 'Paid'])
    expect(pushText({ due: [P({ days: -3, date: D(1) })] })).toEqual({ title: 'Did you pay the LIC premium?', body: 'It was due 3 days ago, on 1 Jan', url: '/reminders', kind: 'late', act: [['Yes, paid', DONE], ['Not yet', '']] })
    expect(say(P({ by: 'HDFC Life', days: 1 }))).toEqual(['HDFC Life premium is due tomorrow', 'On 8 Jan. A payment can take a day to arrive', 'shield', 'Paid already']); expect(say(P({ by: '', days: -1 }))[0]).toBe('Did you pay the Term insurance premium?')
  })
  it('a renewal, a deposit, an EMI, the family\'s own', () => {
    expect(say(R({ days: 1 }))).toEqual(['Health insurance renewal is due tomorrow', 'On 8 Jan. The cover goes on once it is renewed', 'shield', 'Renewed already']); expect(say(R())).toEqual(['Health insurance renewal in 7 days', 'By 8 Jan, so that the cover goes on', 'shield', 'Renewed already']); expect(say(R({ days: -3 }))).toEqual(['Did you renew the health insurance?', 'It ended 3 days ago. No cover until it is renewed', 'late', 'Yes, renewed|Not yet'])
    expect(say({ title: 'SBI FD matures', kind: 'maturity', days: 1, date: D(2) })).toEqual(['SBI FD matures tomorrow', 'On 2 Jan · renew it or take it out', 'bank', '']); expect(say({ title: 'SBI FD matures', kind: 'maturity', days: -3 })).toEqual(['SBI FD matured 3 days ago', 'Say in the app where the money went', 'bank', ''])
    expect(say({ title: 'Home Loan EMI', kind: 'emi', by: 'SBI', days: 3, date: D(5) })).toEqual(['Home Loan EMI in 3 days', 'SBI · on 5 Jan · keep it in the bank', 'home', '']); expect(say({ title: 'Car Loan EMI', kind: 'emi', days: 3, date: D(5) })).toEqual(['Car Loan EMI in 3 days', 'On 5 Jan · keep it in the bank', 'card', ''])
    expect(say({ key: 'rem:1:2027-01-03', title: 'School fees', kind: 'own', ask: 'done', days: 2, date: D(3) })).toEqual(['School fees in 2 days', 'On 3 Jan', 'bell', 'Done already']); expect(say({ key: 'rem:1:2027-01-03', title: 'School fees', kind: 'own', ask: 'done', days: -3, date: D(3) })).toEqual(['School fees: done?', 'It was 3 days ago, on 3 Jan', 'bell', 'Done|Not yet'])
    expect(say({ title: 'Kids college: its date', days: 30, date: D(31) })).toEqual(['Kids college goal in 30 days', 'On 31 Jan', 'bell', ''])
  })
  it('several: how many, and a small list', () => {
    const l = [P({ days: 7 }), { title: 'SBI FD matures', kind: 'maturity', days: 9 }, { title: 'Home Loan EMI', kind: 'emi', days: 12 }]
    expect(pushText({ due: l })).toEqual({ title: '3 dates are coming up', body: 'The nearest: LIC premium in 7 days', url: '/reminders', kind: 'shield', list: [['shield', 'LIC premium', '7 days'], ['bank', 'SBI FD matures', '9 days'], ['home', 'Home Loan EMI', '12 days']] })
    const m = pushText({ due: [{ title: 'SBI FD matures', kind: 'maturity', days: -3 }, { title: 'PPF matures', kind: 'maturity', days: -1 }, { title: 'A', days: 0 }, { title: 'B', days: 1 }, { title: 'C', days: 2 }, { title: 'D', days: 2 }] }); expect([m.title, m.body, m.kind]).toEqual(['2 late, 4 coming up', 'First: SBI FD matured 3 days ago', 'bank']); expect(m.list).toEqual([['bank', 'SBI FD matured', '3 days ago'], ['bank', 'PPF matured', '1 day ago'], ['bell', 'A', 'Today'], ['bell', 'and 3 more', '']])
    expect(pushText({ due: [P({ days: -3 }), R({ days: -2 })] })).toMatchObject({ title: '2 dates are late', body: 'First: LIC premium: 3 days late', kind: 'late' })
  })
  it('one to pay by tomorrow, or not marked, is never hidden in a list', () => {
    const emi = { title: 'Home Loan EMI', kind: 'emi', days: 3, date: D(4) }, fd = { title: 'SBI FD matures', kind: 'maturity', days: -4, date: D(1) }
    expect(pushText({ due: [P({ days: 1 }), emi] })).toMatchObject({ title: 'LIC premium is due tomorrow', body: 'On 8 Jan. A payment can take a day to arrive\nAlso: Home Loan EMI in 3 days', kind: 'shield', act: [['Paid already', DONE]] })
    const m = pushText({ due: [fd, P({ days: -3, date: D(1) }), emi] }); expect(m).toMatchObject({ title: 'Did you pay the LIC premium?', body: 'It was due 3 days ago, on 1 Jan\nAlso: SBI FD matured 4 days ago, and 1 more', act: [['Yes, paid', DONE], ['Not yet', '']] }); expect(m.list).toBe(undefined)
  })
  it('last month’s statements, once a month: on their own, or with the dates', () => {
    const both = { month: 'December', cas: true, spend: true }, two = [['Mutual funds', '/import'], ['Bank and cards', '/accounts/import-statement']]
    expect(pushText({ count: 1, add: both })).toEqual({ title: 'December statements can be added', body: 'Mutual funds, and bank and cards', url: '/import', kind: 'file', act: two })
    expect(pushText({ count: 3, add: { ...both, spend: false } })).toEqual({ title: 'December statements can be added', body: 'The CAMS statement of your mutual funds\nAlso: 2 more things to do', url: '/import', kind: 'file' }); expect(pushText({ count: 1, add: { ...both, cas: false } })).toMatchObject({ body: 'Your bank and card statements', url: '/accounts/import-statement' })
    expect(pushText({ due: [P()], add: both }).body).toBe('By 8 Jan, so that the cover goes on\nAlso: December statements can be added')
    const m = pushText({ due: [1, 2, 3, 4].map((d) => ({ title: `Date ${d}`, days: d + 1 })), add: both }); expect(m.title).toBe('4 dates are coming up'); expect(m.list.map((x) => x[1])).toEqual(['Date 1', 'Date 2', 'and 2 more', 'December statements']); expect(m.list[3]).toEqual(['file', 'December statements', 'To add'])
  })
  it('no word that sounds like a push to pay', () => { const all = []; for (const days of [-3, 0, 1, 7]) for (const x of [P({ days }), R({ days }), { title: 'SBI FD matures', kind: 'maturity', days }, { title: 'Home Loan EMI', kind: 'emi', days }]) { const m = pushText({ due: [x] }); all.push(`${m.title} ${m.body} ${(m.act || []).map((b) => b[0]).join(' ')}`) } expect(all.filter((t) => /pay (now|today|by)|renew (now|today)|urgent|hurry|last chance|!|₹|click|free|win\b/i.test(t))).toEqual([]) })
  it('says how many things when no date is near', () => { expect(pushText({ count: 3, first: 'make your goal money safer' })).toEqual({ title: '3 things to do', body: 'Make your goal money safer', url: '/action-items', kind: 'bell' }); expect(pushText({ count: 1, first: 'your monthly mutual fund statement' }).title).toBe('1 thing to do') })
})

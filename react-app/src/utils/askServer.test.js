// The server part of Ask AI (gas-webapp/AskAI.js) with a stand-in for Google: keys, limits, the next model, and what never comes back
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const FILE = path.resolve(process.cwd(), '../gas-webapp/AskAI.js'), KEY = 'AQ.Ab8RN6-good_key-0123456789-4f2K', NOW = new Date('2027-01-01T12:00:00Z')
function server(google, props = {}) {
  const cache = {}, calls = [], D = class extends Date { constructor(...a) { super(...(a.length ? a : [NOW])) } }
  const ctx = vm.createContext({ Date: D, PropertiesService: { getUserProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v }, deleteProperty: (k) => { delete props[k] } }) }, CacheService: { getUserCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v }, remove: (k) => { delete cache[k] } }) },
    Utilities: { formatDate: (d, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d) }, UrlFetchApp: { fetch: (url, o) => { const c = { url, body: o.payload ? JSON.parse(o.payload) : null, key: o.headers['x-goog-api-key'] }; calls.push(c); const r = google(c); return { getResponseCode: () => r[0], getContentText: () => (typeof r[1] === 'string' ? r[1] : JSON.stringify(r[1])) } } } })
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx); return { props, calls, run: (f, p) => JSON.parse(JSON.stringify(vm.runInContext(`${f}(${JSON.stringify(p ?? null)})`, ctx))) }
}
const said = (t) => [200, { status: 'completed', steps: [{ type: 'thought', content: [{ type: 'text', text: 'hidden' }] }, { type: 'model_output', content: [{ type: 'text', text: t }] }] }], no = (code, e) => [code, { error: e }], day = no(429, { code: 'quota_exceeded', message: 'You have exceeded your daily quota.' }), Q = { rules: 'RULES', text: 'FACTS [A1] QUESTION: ok?' }

describe('the key', () => {
  it('is saved only after Gemini answered with it, and never comes back', () => {
    const s = server(() => said('OK')); expect(s.run('askStatus_')).toMatchObject({ on: false, last4: '' }); const r = s.run('askKey_', { key: ` ${KEY}\n` }); expect(r).toMatchObject({ ok: true, last4: '4f2K' }); expect(JSON.stringify([r, s.run('askStatus_')])).not.toContain('good_key'); expect(s.props.ASK_GEMINI_KEY).toBe(KEY); expect(s.calls[0].key).toBe(KEY)
    expect(s.run('askForget_')).toMatchObject({ on: false }); expect(s.props).toEqual({})
  })
  it('says why it is not good', () => {
    for (const [g, why] of [[no(401, { code: 'authentication', message: 'The API key is missing, invalid, or expired.' }), 'key'], [no(400, { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] }), 'key'], [no(403, { code: 'permission_denied', message: 'Your API key does not have permission' }), 'closed'], [no(503, { code: 'service_unavailable' }), 'busy'], [[502, '<html>'], 'busy']]) { const s = server(() => g); expect(s.run('askKey_', { key: KEY })).toMatchObject({ ok: false, why }); expect(s.props).toEqual({}) }
    const s = server(() => said('OK')); for (const key of ['hello', 'a key with spaces in the middle of it', '<script>alert(1)</script>xxxxxxxx']) expect(s.run('askKey_', { key })).toMatchObject({ ok: false, why: 'shape' }); expect(s.calls).toEqual([])
  })
  it('a key of a paid project without credit: says so at the first try, and is not kept', () => {
    for (const g of [no(402, { code: 'payment_required', message: 'Your prepayment credits are depleted. Please go to AI Studio' }), no(402, { code: 402, status: 'RESOURCE_EXHAUSTED', message: 'Your prepayment credits are depleted.' }), no(429, { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Your prepayment credits are depleted.' })]) { const s = server(() => g); expect(s.run('askKey_', { key: KEY })).toMatchObject({ ok: false, why: 'billing' }); expect(s.calls).toHaveLength(1); expect(s.props).toEqual({}); const t = server(() => g, { ASK_GEMINI_KEY: KEY }); expect(t.run('askSay_', Q)).toMatchObject({ ok: false, why: 'billing' }) }
    // the free plan's own limit speaks of billing too: that one is a limit
    expect(server(() => no(429, { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota, please check your plan and billing details.', details: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] })).run('askKey_', { key: KEY })).toMatchObject({ saved: true, why: 'limit' })
  })
  it('passes on Google’s words when the reason is not clear, without the key', () => { const r = server(() => no(503, { message: `The model is overloaded ${KEY}` })).run('askKey_', { key: KEY }); expect(r).toMatchObject({ why: 'busy', code: 503, said: 'The model is overloaded (key)' }) })
  it('a good key with no questions left today is kept', () => { const s = server(() => day), r = s.run('askKey_', { key: KEY }); expect(r).toMatchObject({ ok: false, saved: true, why: 'limit', until: '2027-01-02T08:00:00.000Z' }); expect(s.props.ASK_GEMINI_KEY).toBe(KEY) })
  it('tests the saved key again, and keeps it when Google is only busy', () => { const s = server(() => no(503, {}), { ASK_GEMINI_KEY: KEY }); expect(s.run('askKey_')).toMatchObject({ ok: false, why: 'busy' }); expect(s.props.ASK_GEMINI_KEY).toBe(KEY) })
})

describe('a question', () => {
  const on = (g) => server(g, { ASK_GEMINI_KEY: KEY })
  it('goes to the better model, asks Google to keep nothing, and brings back only the answer', () => { const s = on(() => said('SAY: yes')); expect(s.run('askSay_', Q)).toMatchObject({ ok: true, text: 'SAY: yes', model: 'gemini-3.8-flash' }); expect(s.calls).toHaveLength(1); expect(s.calls[0].url).toMatch(/\/v1beta\/interactions$/); expect(s.calls[0].body).toMatchObject({ store: false, input: Q.text, system_instruction: 'RULES' }) })
  it('a few words under a topic go to the smaller model first', () => { const s = on(() => said('x')); expect(s.run('askSay_', { ...Q, light: true }).model).toBe('gemini-3.5-flash-lite') })
  it('moves on when one model is used up for the day, and remembers it', () => {
    const s = on((c) => (c.body.model === 'gemini-3.8-flash' ? day : said('ok'))); expect(s.run('askSay_', Q).model).toBe('gemini-3.5-flash-lite'); expect(s.calls).toHaveLength(2); s.run('askSay_', Q); expect(s.calls).toHaveLength(3)
  })
  it('all used up: says until when, 1:30 in the afternoon in India', () => { const s = on(() => day); expect(s.run('askSay_', Q)).toMatchObject({ ok: false, why: 'limit', until: '2027-01-02T08:00:00.000Z' }); const n = s.calls.length; s.run('askSay_', Q); s.run('askSay_', Q); expect(s.calls.length - n).toBeLessThanOrEqual(1) })
  it('a limit Google does not explain is a minute, and the third in a row a day', () => { const s = on(() => no(429, { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Resource has been exhausted.' })); expect([1, 2, 3].map(() => s.run('askSay_', Q).why)).toEqual(['minute', 'minute', 'limit']) })
  it('busy, gone or an old kind of request: tries the next way', () => {
    expect(on((c) => (c.body.model === 'gemini-3.8-flash' ? no(503, {}) : said('ok'))).run('askSay_', Q).ok).toBe(true); expect(on((c) => (c.body.model === 'gemini-3.8-flash' ? no(404, { code: 'model_not_found' }) : said('ok'))).run('askSay_', Q).ok).toBe(true)
    const s = on((c) => (/interactions$/.test(c.url) ? no(400, { code: 'invalid_request', message: 'Unknown name "input"' }) : [200, { candidates: [{ content: { parts: [{ text: 'hm', thought: true }, { text: 'SAY: old way' }] }, finishReason: 'STOP' }] }])); expect(s.run('askSay_', Q)).toMatchObject({ ok: true, text: 'SAY: old way' }); expect(s.calls[1].url).toMatch(/gemini-3\.8-flash:generateContent$/)
  })
  it('a key Google takes back, no key, no answer', () => { expect(on(() => no(401, {})).run('askSay_', Q)).toMatchObject({ ok: false, why: 'key' }); expect(server(() => said('x')).run('askSay_', Q)).toMatchObject({ ok: false, why: 'none' }); expect(on(() => [200, { status: 'completed', steps: [] }]).run('askSay_', Q)).toMatchObject({ ok: false, why: 'empty' }) })
  it('does not send a text with a rupee amount, a PAN, an e-mail or a long number', () => { for (const t of ['I have ₹5,000', 'Rs 20000', 'ABCDE1234F', 'a.b@example.com', 'account 123456789012', 'call 98765 43210']) { const s = on(() => said('x')); expect(s.run('askSay_', { text: t })).toMatchObject({ ok: false, why: 'private' }); expect(s.calls).toEqual([]) } expect(on(() => said('x')).run('askSay_', { text: 'above ₹1.25 lakh, 12.5%; from 2027 to 2034; A12 3.45, A13 0.0123' }).ok).toBe(true) })
})

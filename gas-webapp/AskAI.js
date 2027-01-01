/**
 * Ask AI: a typed question goes to Google's Gemini, with the person's own free key.
 * The app sends its text here already written in codes ([A1] for an amount, [P1] for a person: react-app/src/utils/askAI.js),
 * so names, amounts and account numbers are not in it. This file looks at it once more before it leaves (askPrivate_).
 * The key is kept in the person's own user properties: no other user's run of this script can read it, and it is never sent back to the app.
 */
var ASK_KEY_ = 'ASK_GEMINI_KEY';
var ASK_URL_ = 'https://generativelanguage.googleapis.com/v1beta/';
// the better one first; each has its own free limit a day, so the next one carries on when the first is used up or gone
var ASK_MODELS_ = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest'];

/** { on, last4 } */
function askStatus_() {
  var k = PropertiesService.getUserProperties().getProperty(ASK_KEY_) || '';
  return { success: true, on: !!k, last4: k ? k.slice(-4) : '' };
}

/**
 * Saves a key, or tests the saved one again: one small real question goes to Gemini, and only an answer counts as working.
 * p: { key } for a new key, nothing for the saved one. → { ok, last4 } or { ok: false, why, code }
 */
function askKey_(p) {
  var P = PropertiesService.getUserProperties(), fresh = String((p && p.key) || '').trim(), k = fresh || P.getProperty(ASK_KEY_) || '';
  if (!k) return { success: true, ok: false, why: 'none' };
  if (!/^[\w.\-]{20,200}$/.test(k)) return { success: true, ok: false, why: 'shape' };
  var r = null, limit = false;
  for (var i = 0; i < ASK_MODELS_.length && i < 3; i++) {
    r = askOne_(k, ASK_MODELS_[i], 'Answer with one word.', 'Say OK.');
    if (r.text || r.why === 'key' || r.why === 'closed' || r.why === 'billing') break;
    if (r.why === 'limit') limit = true;
  }
  // a good key whose free questions are used up for today is kept too; the app says so
  if (!r.text && !limit) return { success: true, ok: false, why: r.why, code: r.code, said: r.said || '' };
  if (fresh) { P.setProperty(ASK_KEY_, fresh); askRest_(true); }
  return { success: true, ok: !!r.text, saved: true, why: r.text ? '' : 'limit', until: r.text ? '' : askMidnight_().toISOString(), last4: k.slice(-4) };
}

function askForget_() {
  PropertiesService.getUserProperties().deleteProperty(ASK_KEY_);
  askRest_(true);
  return { success: true, on: false, last4: '' };
}

/**
 * One question. p: { rules, text }, both in codes.
 * light: a few words under the app's own answer, so the smaller model goes first and the better one is kept for typed questions.
 * → { ok: true, text, model } or { ok: false, why: 'none'|'private'|'key'|'closed'|'billing'|'limit' (of the day, until)|'minute'|'busy'|'empty', code }
 */
function askSay_(p) {
  var key = PropertiesService.getUserProperties().getProperty(ASK_KEY_);
  if (!key) return { success: true, ok: false, why: 'none' };
  var rules = String((p && p.rules) || '').slice(0, 12000), text = String((p && p.text) || '').slice(0, 60000);
  if (!text || askPrivate_(text)) return { success: true, ok: false, why: text ? 'private' : 'empty' };
  var rest = askRest_(), last = null, tried = 0, order = p.light ? [ASK_MODELS_[1], ASK_MODELS_[0]].concat(ASK_MODELS_.slice(2)) : ASK_MODELS_;
  for (var i = 0; i < order.length; i++) {
    var m = order[i];
    if (rest[m]) continue;   // used up for today
    if (++tried > 3) break;
    var r = askOne_(key, m, rules, text);
    if (r.text) { CacheService.getUserCache().remove('ask:again'); return { success: true, ok: true, text: r.text, model: m }; }
    last = r;
    if (r.why === 'key' || r.why === 'closed' || r.why === 'billing') return { success: true, ok: false, why: r.why, code: r.code };
    if (r.why === 'limit' && r.day) askRest_(false, m);
  }
  if (last && last.why !== 'limit') return { success: true, ok: false, why: last.why, code: last.code };
  // used up for the day, or only too many questions in a minute? Google does not always say; the third such answer in a row counts as the day
  var c = CacheService.getUserCache(), n = Number(c.get('ask:again') || 0) + 1, day = !last || !!last.day || n >= 3;
  c.put('ask:again', String(day ? 0 : n), 900);
  return { success: true, ok: false, why: day ? 'limit' : 'minute', code: last ? last.code : 429, until: day ? askMidnight_().toISOString() : '' };
}

/** Google's newer call first; when it says the request itself is wrong, the older one, which takes the plain text only */
function askOne_(key, model, rules, text) {
  var r = askFetch_(key, 'post', 'interactions', { model: model, system_instruction: rules, input: text, generation_config: { max_output_tokens: 8000, thinking_level: 'low' }, store: false });
  var why = r.code === 200 ? '' : askWhy_(r);
  if (why === 'request') {
    r = askFetch_(key, 'post', 'models/' + model + ':generateContent', { contents: [{ role: 'user', parts: [{ text: rules + '\n\n' + text }] }] });
    why = r.code === 200 ? '' : askWhy_(r);
  }
  if (why) return { why: why === 'request' ? 'busy' : why, code: r.code, day: why === 'limit' && askDaily_(r), said: askSaid_(r, key) };
  var said = askText_(r.body);
  return said ? { text: said } : { why: 'empty', code: 200 };
}

/** the words of the answer, from either kind of reply (the model's own notes are left out) */
function askText_(b) {
  var out = [];
  ((b && b.steps) || []).forEach(function (s) { if (s && s.type === 'model_output') (s.content || []).forEach(function (c) { if (c && c.type === 'text' && c.text) out.push(c.text); }); });
  if (!out.length) ((b && b.outputs) || []).forEach(function (o) { if (o && o.type === 'text' && o.text) out.push(o.text); });   // the same call, before May 2026
  if (!out.length) { var c = b && b.candidates && b.candidates[0]; ((c && c.content && c.content.parts) || []).forEach(function (x) { if (x && x.text && !x.thought) out.push(x.text); }); }
  return out.join('').trim();
}

function askFetch_(key, method, path, body) {
  try {
    var o = { method: method, headers: { 'x-goog-api-key': key }, muteHttpExceptions: true };
    if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
    var res = UrlFetchApp.fetch(ASK_URL_ + path, o), b = null;
    try { b = JSON.parse(res.getContentText()); } catch (e) { /* not JSON: an error page */ }
    return { code: res.getResponseCode(), body: b };
  } catch (e) {
    if (/permission/i.test(String(e && e.message))) throw e;   // the app asks for the Google permission and tries again
    return { code: 0, body: null };
  }
}

/** why Google said no, in one word. Both spellings of its errors are read: authentication / UNAUTHENTICATED … */
function askWhy_(r) {
  var e = (r.body && r.body.error) || {}, t = [e.status, e.code, e.message, JSON.stringify(e.details || '')].join(' ');
  if (r.code === 402 || /payment_required|prepayment|credits are depleted/i.test(t)) return 'billing';   // a key of a paid project with no credit: the free plan is off there
  if (r.code === 429) return 'limit';
  if (r.code === 401 || /API[ _]?KEY[ _]?(NOT[ _])?(IN)?VALID|API key (is missing|expired)|authentication/i.test(t)) return 'key';
  if (/location is not supported|not available in your country/i.test(t)) return 'busy';   // Google's own servers run this: the next try can come from another place
  if (r.code === 403) return 'closed';
  if (r.code === 400) return 'request';
  return 'busy';   // 404: this model is gone; 500 and 503: too many people at once
}
/** Google's own words, short, for someone who has to find out why (never the key) */
function askSaid_(r, key) { var e = (r.body && r.body.error) || {}; return String(e.message || '').split(key).join('(key)').replace(/\s+/g, ' ').trim().slice(0, 160); }
function askDaily_(r) { var t = JSON.stringify((r.body && r.body.error) || {}); return /quota_exceeded|PerDay|per day|daily/i.test(t); }

/** the models used up for today: kept until Google's day ends (six hours at most, the longest a cache keeps) */
function askRest_(clear, add) {
  var c = CacheService.getUserCache(), v = {};
  if (clear) { c.remove('ask:rest'); return v; }
  try { v = JSON.parse(c.get('ask:rest') || '{}'); } catch (e) { v = {}; }
  if (add) { v[add] = 1; c.put('ask:rest', JSON.stringify(v), Math.max(60, Math.min(21600, Math.round((askMidnight_() - new Date()) / 1000)))); }
  return v;
}
/** the free limit of a day starts again at midnight in California */
function askMidnight_() {
  var now = new Date(), p = Utilities.formatDate(now, 'America/Los_Angeles', 'HH:mm:ss').split(':');
  return new Date(now.getTime() + 864e5 - ((+p[0]) * 3600 + (+p[1]) * 60 + (+p[2])) * 1000);
}

/** a last look at what leaves: a rupee amount, a PAN, an e-mail, or a long number should not be in it */
function askPrivate_(t) {
  return /(₹|\brs\.?|\binr)\s*\d/i.test(t.replace(/₹(1\.25 lakh|5 lakh|1\.5 lakh|50,000|2 lakh)/g, '')) || /\b[A-Z]{5}\d{4}[A-Z]\b/i.test(t) || /[\w.+-]+@[\w-]+\.\w/.test(t) || /\d(?:[ -]?\d){7,}/.test(t);
}

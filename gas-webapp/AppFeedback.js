/**
 * HOW DO YOU LIKE CAPITAL FRIENDS? - a 5-face rating with an optional note.
 *
 * The app asks each person by itself once, when they open it 14+ days after signing up (askRating_ in auth:me).
 * Closing it without answering asks once more 30 days later; after that only "Rate the app" in the menu.
 * Ratings, and a copy of every issue / feature report (first 500 characters; files stay in the email), go to the
 * admin's private feedback spreadsheet through the master DB endpoint (master-mf-db/AppFeedback.js).
 * A tiny marker per person in Script Properties ("rt:<email>" = score|date|skips|skipDate) remembers who answered.
 *
 * "Anything not working for you?" check-in: 5 days after signing up, then every 30 days ("Ask me later": 7 days),
 * with Report an issue / I have an idea / Everything works (askCheckin_ in auth:me; marker "ck:<email>" =
 * date|answer|count). Never on the same visit as the rating question, and 7+ days apart from it.
 * Admin page: /admin/feedback (feedbackAdmin_ below).
 */
var RATING_FIRST_ASK_DAYS_ = 14, RATING_ASK_AGAIN_DAYS_ = 30;
var CHECKIN_FIRST_DAYS_ = 5, CHECKIN_EVERY_DAYS_ = 30, CHECKIN_LATER_DAYS_ = 7, PROMPT_GAP_DAYS_ = 7;

function daysSince_(iso) {
  var t = iso ? new Date(iso).getTime() : 0;
  return t ? (Date.now() - t) / 86400000 : Infinity;
}

function checkinMark_(email) {
  var p = String(PropertiesService.getScriptProperties().getProperty('ck:' + email) || '').split('|');
  return { at: p[0] || '', answer: p[1] || '', n: Number(p[2]) || 0 };
}

function ratingMark_(email) {
  var p = String(PropertiesService.getScriptProperties().getProperty('rt:' + email) || '').split('|');
  return { score: Number(p[0]) || 0, at: p[1] || '', skips: Number(p[2]) || 0, skipAt: p[3] || '' };
}

function setRatingMark_(email, m) {
  PropertiesService.getScriptProperties().setProperty('rt:' + email, [m.score || 0, m.at || '', m.skips || 0, m.skipAt || ''].join('|'));
}

function feedbackEmail_(userRecord) {
  return String((userRecord && userRecord.email) || Session.getActiveUser().getEmail() || '').toLowerCase();
}

/** auth:me - should the app ask this person how they like it now? Never throws. */
function askRating_(userRecord) {
  try {
    var email = feedbackEmail_(userRecord);
    var since = userRecord && userRecord.createdDate ? new Date(userRecord.createdDate).getTime() : 0;
    if (!email || !since || Date.now() - since < RATING_FIRST_ASK_DAYS_ * 86400000) return false;
    var m = ratingMark_(email);
    if (m.score || m.skips >= 2) return false;
    if (m.skips === 1 && Date.now() - new Date(m.skipAt).getTime() < RATING_ASK_AGAIN_DAYS_ * 86400000) return false;
    if (daysSince_(checkinMark_(email).at) < PROMPT_GAP_DAYS_) return false;   // a check-in was shown lately
    return true;
  } catch (e) {
    return false;
  }
}

/** auth:me - time for "Anything not working for you?"? Never on a visit that asks for the rating. Never throws. */
function askCheckin_(userRecord) {
  try {
    var email = feedbackEmail_(userRecord);
    if (!email || !userRecord.createdDate || daysSince_(userRecord.createdDate) < CHECKIN_FIRST_DAYS_) return false;
    if (askRating_(userRecord)) return false;
    var r = ratingMark_(email);
    if (daysSince_(r.at) < PROMPT_GAP_DAYS_ || daysSince_(r.skipAt) < PROMPT_GAP_DAYS_) return false;
    var c = checkinMark_(email);
    return !c.at || daysSince_(c.at) >= (c.answer === 'later' ? CHECKIN_LATER_DAYS_ : CHECKIN_EVERY_DAYS_);
  } catch (e) {
    return false;
  }
}

/** checkin:done - { answer: ok | issue | idea | later } (the issue / idea itself is sent with the normal form) */
function checkinDone_(params, userRecord) {
  var email = feedbackEmail_(userRecord);
  var answer = ({ ok: 1, issue: 1, idea: 1, later: 1 })[params && params.answer] ? params.answer : 'later';
  if (!email) return { saved: false };
  var c = checkinMark_(email);
  PropertiesService.getScriptProperties().setProperty('ck:' + email, [new Date().toISOString().slice(0, 10), answer, c.n + 1].join('|'));
  return { saved: true };
}

/** POST to the master DB admin endpoint (AppStats.js has the URL); returns its data or throws. */
function feedbackMaster_(payload) {
  var secret = PropertiesService.getScriptProperties().getProperty('MASTER_DB_ADMIN_SECRET');
  if (!secret) throw new Error('Feedback is not set up yet');
  payload.secret = secret;
  var res = UrlFetchApp.fetch(APPSTATS_MASTER_URL_, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify(payload)
  });
  var j = {};
  try { j = JSON.parse(res.getContentText()); } catch (e) { /* not JSON */ }
  if (!j.success) throw new Error(j.error || 'Could not reach the feedback store right now');
  return j.data || {};
}

/** One row in the private feedback sheet, with the person's name and email. Throws when it could not be saved. */
function logFeedback_(row, userRecord) {
  row.email = feedbackEmail_(userRecord);
  row.name = (userRecord && userRecord.displayName) || '';
  return feedbackMaster_({ action: 'feedbackAdd', row: row });
}

/** rating:save - { score 1-5, note, page, device, version } */
function saveRating_(params, userRecord) {
  var score = Math.round(Number(params && params.score));
  if (!(score >= 1 && score <= 5)) throw new Error('Please pick a face');
  var cache = CacheService.getUserCache(), sent = Number(cache.get('rating_sent') || 0);
  if (sent >= 5) throw new Error('Thank you! You have already sent a few today.');
  logFeedback_({
    type: 'rating', score: score,
    message: String(params.note || '').replace(/\r/g, '').trim().slice(0, 500),
    page: String(params.page || '').slice(0, 120),
    device: String(params.device || '').slice(0, 80),
    version: String(params.version || '').slice(0, 40)
  }, userRecord);
  cache.put('rating_sent', String(sent + 1), 24 * 3600);
  try {
    var email = feedbackEmail_(userRecord), m = ratingMark_(email);
    m.score = score; m.at = new Date().toISOString().slice(0, 10);
    setRatingMark_(email, m);
  } catch (e) { log('saveRating_ marker failed (ignored): ' + e.message); }
  return { saved: true };
}

/** rating:skip - closed the question without answering: asked once more 30 days later, then never by itself. */
function skipRating_(params, userRecord) {
  var email = feedbackEmail_(userRecord);
  if (!email) return { skipped: false };
  var m = ratingMark_(email);
  if (m.score) return { skipped: false };
  m.skips = (m.skips || 0) + 1;
  m.skipAt = new Date().toISOString().slice(0, 10);
  setRatingMark_(email, m);
  return { skipped: true, skips: m.skips };
}

/** admin:feedback - every rating and report (newest first), the sheet's link, and how many people use the app. */
function feedbackAdmin_() {
  var data = feedbackMaster_({ action: 'feedbackList', limit: 2000 });
  var users = null;
  try { users = countAppUsers_(); } catch (e) { /* ignore */ }
  var all = PropertiesService.getScriptProperties().getProperties(), skipped = 0, checkin = { ok: 0, issue: 0, idea: 0, later: 0 };
  Object.keys(all).forEach(function (k) {
    var p = String(all[k]).split('|');
    if (k.indexOf('rt:') === 0 && !Number(p[0]) && Number(p[2])) skipped++;
    if (k.indexOf('ck:') === 0 && checkin.hasOwnProperty(p[1])) checkin[p[1]]++;   // each person's latest check-in answer
  });
  return { rows: data.rows || [], sheetUrl: data.url || '', users: users, skipped: skipped, checkin: checkin, at: new Date().toISOString() };
}

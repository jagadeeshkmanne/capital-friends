/**
 * PUSH.GS - notifications on a phone or computer, also when the app is closed
 *
 * Who gets them: every device where the person tapped "Turn on" (the Reminders page, or Settings > Alerts). The device's own
 *   address is in this family's sheet: Settings['PushDevices'] = [{ id, n: its name, e: address, p, a: its keys, at: day added }].
 * What and when, each with its own switch (Settings['PushWhat'] = { due, day, low, add, news, rs }; only rs is off at first):
 *   due  dates (premium, maturity, EMI …): with the day's Action required email (ActionEmail.js), about 10 in the morning
 *   day  the funds are up or down: once for each day of NAVs (Tuesday to Saturday), at the first of the three daily runs (10 am, 1 pm,
 *        4 pm) that has almost all of them; low: a fund that passes 10%, 15% … below its high, once each (utils/fundNews.js)
 *   news RBI or SEBI put out something about what the family holds (a gold bond's price, limits on their bank, an order about a company):
 *        once a day at most, each release once (utils/familyNews.js). The list is public; what they hold is compared with it here
 *   add  once a month, that last month's statements can be imported (the day is in Settings > Alerts): on its own, or a line of 'due'
 *   rs   amounts too. Without it there is never an amount: it shows on a locked screen
 *   So two a day at most, one about dates and one about the funds, and rarely a third, the news. And a test when a device is added or asks for one.
 * How: PushCode.js locks the message for that one device and signs it with the app's own key, so Google, Apple or Mozilla
 *   carry it without being able to read it, and nobody else can send one. The key pair is made once, the first time anyone
 *   turns notifications on, and stays in this project's Script Properties (PUSH_KEYS). Only its public half leaves.
 * Every function here ends in "_", so none can be called from outside except through WebApp.js, for the caller's own sheet.
 */
var PUSH_MAX_ = 10;
// the browsers' own notification services: Chrome, Edge, Firefox and Safari. Anything else is not a device's address
var PUSH_HOST_ = /^https:\/\/(?:fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\//i;

/** n random numbers, 0 to 255: SHA-256 over fresh UUIDs, which Google makes with its secure random generator */
function pushRandom_(n) {
  var out = [];
  while (out.length < n) {
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, [Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), out.length].join('|'), Utilities.Charset.UTF_8)
      .forEach(function (b) { out.push(b & 255); });
  }
  return out.slice(0, n);
}

/** the app's key pair { pub, priv }, made the first time */
function pushKeys_() {
  insideOnly_();
  var P = PropertiesService.getScriptProperties(), v = P.getProperty('PUSH_KEYS');
  if (v) return JSON.parse(v);
  var lock = LockService.getScriptLock(); lock.waitLock(15000);   // two people at the same moment: one pair
  try {
    v = P.getProperty('PUSH_KEYS'); if (v) return JSON.parse(v);
    var k = cfPush_().keys(pushRandom_);
    P.setProperty('PUSH_KEYS', JSON.stringify(k));
    return k;
  } finally { lock.releaseLock(); }
}

function pushDevices_() { var l = incomeJson_(getSetting('PushDevices'), []); return Array.isArray(l) ? l.filter(function (d) { return d && d.e && d.p && d.a; }) : []; }
function pushSave_(list) { updateSetting('PushDevices', JSON.stringify(list)); }
function pushId_(address) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, address, Utilities.Charset.UTF_8).slice(0, 6).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
/** one change to the list at a time */
function pushChange_(change) {
  var lock = null; try { lock = LockService.getUserLock(); lock.tryLock(10000); } catch (e) { lock = null; }
  try { var next = change(pushDevices_()); pushSave_(next); return next; } finally { if (lock) try { lock.releaseLock(); } catch (e2) {} }
}

/** 'push:on': this device wants notifications. { address, p256dh, auth, name, test: true to send one now } */
function pushOn_(params) {
  var e = String(params.address || ''), p = String(params.p256dh || ''), a = String(params.auth || '');
  if (e.length > 1500 || !PUSH_HOST_.test(e) || !/^[\w-]{86,88}=*$/.test(p) || !/^[\w-]{22}=*$/.test(a)) throw new Error('This browser gave an address the app does not know. Please try Chrome, Edge, Firefox or Safari.');
  var id = pushId_(e), name = String(params.name || '').replace(/[^\w .,()-]/g, '').slice(0, 60) || 'A device';
  pushChange_(function (list) {
    return [{ id: id, n: name, e: e, p: p, a: a, at: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd') }].concat(list.filter(function (d) { return d.e !== e; })).slice(0, PUSH_MAX_);
  });
  return { id: id, test: params.test ? pushTest_({ id: id }) : null };
}

/** 'push:off': by its id (Settings lists the devices) or its address */
function pushOff_(params) {
  var left = pushChange_(function (list) { return list.filter(function (d) { return d.id !== params.id && d.e !== params.address; }); });
  return { left: left.length };
}

/** 'push:test': one to this device, or to all of them */
function pushTest_(params) {
  return pushSend_({ title: 'Reminders are set up', body: 'Your premium, EMI and FD dates will come here the day before', url: '/settings/alerts', tag: 'cf-test', kind: 'bell' }, params && params.id);
}

/**
 * Sends one message to the family's devices (or only the one with this id). A device that is gone (the app was removed, or
 * notifications were switched off in the browser) is taken off the list. Returns { sent, gone, failed: [codes] }.
 */
function pushSend_(msg, id) {
  var list = pushDevices_().filter(function (d) { return !id || d.id === id; }), out = { sent: 0, gone: 0, failed: [] };
  if (!list.length) return out;
  var keys = pushKeys_(), push = cfPush_(), gone = {};
  list.forEach(function (d) {
    try {
      var r = push.request(d, msg, { keys: keys, random: pushRandom_, now: Date.now(), ttl: 86400, urgent: true });
      var res = UrlFetchApp.fetch(d.e, { method: 'post', contentType: 'application/octet-stream', headers: r.headers, payload: r.bytes, muteHttpExceptions: true });
      var code = res.getResponseCode();
      if (code >= 200 && code < 300) out.sent++;
      else if (code === 404 || code === 410) gone[d.id] = true;
      else { out.failed.push(code); log('push to ' + d.n + ': ' + code + ' ' + String(res.getContentText()).slice(0, 200)); }
    } catch (e) { out.failed.push(0); log('push to ' + d.n + ': ' + e); }
  });
  out.gone = Object.keys(gone).length;
  if (out.gone) pushChange_(function (l) { return l.filter(function (d) { return !gone[d.id]; }); });
  return out;
}

/** which notifications are wanted: { due, day, low, add, rs } as 1 or 0 */
function pushWhat_() { return Object.assign({ due: 1, day: 1, low: 1, add: 1, news: 1, rs: 0 }, incomeJson_(getSetting('PushWhat'), {})); }

/**
 * The day's dates (ActionEmail.js). due: the dates this email is about; count: everything to do; first: the first other thing; cas: the month's
 * statements (casDueToday_), or null
 */
function pushDay_(due, count, first, cas) {
  var what = pushWhat_(), add = cas && what.add ? { month: cas.month, cas: cas.funds !== false, spend: !!(cas.banks || []).length } : null;
  if (!pushDevices_().length || !(what.due || add)) return 0;
  if (!what.due) { due = []; count = 1; }
  var m = cfPush_().pushText({ add: add, due: (due || []).map(function (x) { return { key: x.key, title: x.title, days: x.days, date: x.date, kind: x.kind, life: x.life, flow: x.flow, by: x.by, ask: x.ask }; }), count: count, first: first });
  m.tag = 'cf-' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  return pushSend_(m).sent;
}

/**
 * The news of the funds: called by each of the three daily runs (MasterDataSync.dailyUserSync), after the new NAVs are in.
 * Settings['FundNews'] keeps the NAVs of the last message, so the next one is compared with them. start: only keep today's NAVs
 * ('push:start', right after the first device is added), so the first message comes the next day.
 */
function pushNews_(start, today) {
  var what = pushWhat_();
  if (!pushDevices_().length || !(what.day || what.low)) return { sent: 0, why: 'off' };
  var seen = incomeJson_(getSetting('FundNews'), null);
  if (start && seen && seen.nav) return { sent: 0, why: 'started before' };
  today = today || new Date();
  var hour = Number(Utilities.formatDate(today, 'Asia/Kolkata', 'H'));
  var holdings = (getAllMFHoldings() || []).map(function (h) { return { fundCode: h.fundCode, fundName: h.fundName, units: h.units, currentNav: h.currentNav, navDate: h.navDate, belowATHPct: h.belowATHPct }; });
  var r = cfPush_().fundNews(JSON.parse(JSON.stringify(holdings)), seen, { now: today, last: hour >= 15, what: what, rupees: what.rs ? formatEmailRupees : null });
  if (r.seen && r.seen !== seen) updateSetting('FundNews', JSON.stringify(r.seen));
  if (!r.msg || start) return { sent: 0, why: r.why };
  var m = { title: r.msg.title, body: r.msg.body, url: r.msg.url, kind: r.msg.kind, bars: r.msg.bars, tag: 'cf-funds' };
  return { sent: pushSend_(m).sent, why: r.why };
}

/**
 * RBI's and SEBI's news about what this family holds: called by each of the three daily runs, after the fund news. The list is public
 * (capital-friends-india-mf-data, v1/news). Settings['NewsSent'] = { on: the day of the last message, ids: the releases already sent }.
 */
function pushFamilyNews_(today) {
  if (!pushDevices_().length || !pushWhat_().news) return { sent: 0, why: 'off' };
  today = today || new Date();
  var day = Utilities.formatDate(today, 'Asia/Kolkata', 'yyyy-MM-dd'), was = incomeJson_(getSetting('NewsSent'), {});
  if (was.on === day) return { sent: 0, why: 'sent today' };
  var res = UrlFetchApp.fetch(CFH_API + '/news/latest.json', { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { sent: 0, why: 'no list: ' + res.getResponseCode() };
  var items = (JSON.parse(res.getContentText()) || {}).items || [];
  var data = { otherInvestments: getAllInvestments() || [], stockHoldings: getAllStockHoldingsData() || [], bankAccounts: getAllBankAccounts() || [], liabilities: getAllLiabilities() || [],
    mfHoldings: (getAllMFHoldings() || []).map(function (h) { return { fundName: h.fundName, units: h.units }; }) };
  var r = cfPush_().familyNews(items, JSON.parse(JSON.stringify(data)), was.ids || [], today);
  if (!r.msg) return { sent: 0, why: 'nothing new' };
  updateSetting('NewsSent', JSON.stringify({ on: day, ids: r.seen }));
  return { sent: pushSend_({ title: r.msg.title, body: r.msg.body, url: r.msg.url, kind: r.msg.kind, tag: 'cf-news' }).sent, why: 'sent' };
}

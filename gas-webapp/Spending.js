/**
 * SPENDING.GS - what really came in and went out (Income & expenses > Actual spending)
 *
 * The app reads the bank and card statements on the person's own device (react-app/src/utils/statement) and sends only the entries here. They
 * are kept in the family's own sheet, tab 'Spending', one row each: Date | Name | Amount (+ in, - out) | Category | One-off | Account | Person |
 * Statement text | Balance | From | Note | Entry ID | Member ID | Import. Passwords and the statement files are never sent.
 * Each statement's entries share an Import id (I<time>-<file>-<number>), so the Imported list can take a whole statement out.
 * Settings['SpendRules'] = { a name's key: its category } (what was picked once is used for the next ones), Settings['SpendAccounts'] =
 * { account: { who: member id, kind } } (whose account it is). Which entries are there already: SpendRules.js, the same code as the app's.
 * Every function here ends in "_": only WebApp.js calls them, for the caller's own sheet.
 */
var SPEND_SHEET_ = 'Spending', SPEND_MOST_ = 4000;

function spendSheet_(create) {
  var sh = getSheet(SPEND_SHEET_);
  if (sh || !create) return sh;
  var H = cfSpend_().COLUMNS;
  sh = getSpreadsheet().insertSheet(SPEND_SHEET_);
  sh.getRange(1, 1, 1, H.length).setValues([H]).setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
  ['A:B', 'D:H', 'J:N'].forEach(function (c) { sh.getRange(c).setNumberFormat('@'); });   // text stays text: dates as 2026-12-09, and nothing becomes a formula
  sh.getRange('C:C').setNumberFormat('#,##0.00'); sh.getRange('I:I').setNumberFormat('#,##0.00');
  sh.setFrozenRows(1);
  try { sh.setColumnWidth(2, 200); sh.setColumnWidth(8, 320); } catch (e) { /* only looks */ }
  return sh;
}
/** only the tabs this needs, read together: the first read of one would bring every small tab along */
function spendWarm_() { var ss = getSpreadsheet(); if (ss.preload) ss.preload([SPEND_SHEET_, CONFIG.settingsSheet, CONFIG.familyMembersSheet].filter(function (n) { return !!ss.getSheetByName(n); })); }
function spendRead_(sh) { var n = sh ? sh.getLastRow() - 1 : 0; return n > 0 ? sh.getRange(2, 1, n, cfSpend_().COLUMNS.length).getValues() : []; }
function spendDay_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd') : String(v || '').slice(0, 10); }
function spendJson_(name) { var v = incomeJson_(getSetting(name), {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function spendLocked_(fn) { var lock = null; try { lock = LockService.getUserLock(); lock.waitLock(20000); } catch (e) { lock = null; } try { return fn(); } finally { if (lock) try { lock.releaseLock(); } catch (e2) {} } }

/** 'spending:list': every entry (since a day, if given), the day of the oldest one, what is remembered, and whose accounts they are */
function spendList_(params) {
  spendWarm_();
  var from = String((params && params.from) || ''), first = '', rows = spendRead_(spendSheet_(false)).map(function (r) { r[0] = spendDay_(r[0]); return r; }).filter(function (r) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0])) return false; if (!first || r[0] < first) first = r[0]; return r[0] >= from;
  });
  return { rows: rows, first: first, rules: spendJson_('SpendRules'), accounts: spendJson_('SpendAccounts') };
}

/** 'spending:add': { entries, accounts, rules }. Entries of a statement that are there already are left out; each statement has its own import id, so it
 *  can be taken out again. Returns { added: ids, there } */
function spendAdd_(params) {
  var list = (params.entries || []).slice(0, SPEND_MOST_ + 1);
  if (list.length > SPEND_MOST_) throw new Error('Please import at most ' + SPEND_MOST_ + ' entries at once.');
  return spendLocked_(function () {
    spendWarm_();
    var R = cfSpend_(), people = {}; (getAllFamilyMembers() || []).forEach(function (m) { people[m.memberId] = m.memberName; });
    var good = list.filter(function (e) { return e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date)) && isFinite(Number(e.amount)) && Number(e.amount) !== 0; }), hand = good.filter(function (e) { return e.by === 'hand'; }), stmt = good.filter(function (e) { return e.by !== 'hand'; });
    var sh = spendSheet_(true), days = stmt.map(function (e) { return e.date; }).sort(), old = stmt.length ? spendRead_(sh).map(function (r) { r[0] = spendDay_(r[0]); return R.fromRow(r); }).filter(function (e) { return e.date >= days[0] && e.date <= days[days.length - 1]; }) : [];
    var res = R.newOnes(stmt, old), put = res.fresh.concat(hand), stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMddHHmmss'), imp = stmt.length ? 'I' + stamp : '';
    if (put.length) {
      var at = sh.getLastRow() + 1, need = at + put.length - 1 - sh.getMaxRows(); if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 200);
      var out = put.map(function (e, i) { e.id = 'S' + stamp + '-' + (i + 1); e.imp = e.by === 'hand' ? '' : /^I\d{14}-\d{1,3}-\d{3}$/.test(String(e.imp)) ? e.imp : imp; return R.toRow(e, people[e.who] || ''); });
      [[1, 2], [4, 5], [10, 5]].forEach(function (c) { sh.getRange(at, c[0], out.length, c[1]).setNumberFormat('@'); });   // also where the sheet had to grow
      sh.getRange(at, 1, out.length, out[0].length).setValues(out);
    }
    if (params.rules && Object.keys(params.rules).length) updateSetting('SpendRules', JSON.stringify(Object.assign(spendJson_('SpendRules'), params.rules)));
    if (params.accounts && Object.keys(params.accounts).length) updateSetting('SpendAccounts', JSON.stringify(Object.assign(spendJson_('SpendAccounts'), params.accounts)));
    return { added: put.map(function (e) { return e.id; }), there: res.there.length };
  });
}

/** 'spending:edit': { changes: [{ ids, set: { cat, one, name, note, who, date, amount, acc } }], rules } (or one change as { ids, set }) */
function spendEdit_(params) {
  var of = {}, n = 0; (params.changes || [{ ids: params.ids, set: params.set }]).forEach(function (c) { (c.ids || []).forEach(function (i) { of[i] = Object.assign({}, of[i], c.set); }); });
  return spendLocked_(function () {
    spendWarm_();
    var sh = spendSheet_(false), R = cfSpend_(), people = {}; (getAllFamilyMembers() || []).forEach(function (m) { people[m.memberId] = m.memberName; });
    spendRead_(sh).forEach(function (r, i) {
      var set = of[r[11]]; if (!set) return; r[0] = spendDay_(r[0]); var e = R.fromRow(r);
      ['cat', 'one', 'name', 'note', 'who', 'date', 'amount', 'acc'].forEach(function (k) { if (set[k] !== undefined) e[k] = set[k]; });
      var next = R.toRow(e, people[e.who] || r[6]); sh.getRange(i + 2, 1, 1, next.length).setValues([next]); n++;
    });
    if (params.rules && Object.keys(params.rules).length) updateSetting('SpendRules', JSON.stringify(Object.assign(spendJson_('SpendRules'), params.rules)));
    return { changed: n };
  });
}

/** 'spending:delete': { ids }, { imps: whole statements }, { acc: all of an account } or { all: true } */
function spendDelete_(params) {
  var ids = {}, imps = {}; (params.ids || []).forEach(function (i) { ids[i] = true; }); (params.imps || []).forEach(function (i) { imps[i] = true; });
  return spendLocked_(function () {
    spendWarm_();
    var sh = spendSheet_(false), rows = spendRead_(sh), n = 0;
    for (var i = rows.length - 1; i >= 0; i--) {   // from the bottom, a run of neighbours at once
      var go = function (r) { return r && (params.all === true || ids[r[11]] || (r[13] && imps[r[13]]) || (params.acc && r[5] === params.acc)); }; if (!go(rows[i])) continue;
      var k = i; while (k > 0 && go(rows[k - 1])) k--; sh.deleteRows(k + 2, i - k + 1); n += i - k + 1; i = k;
    }
    return { deleted: n };
  });
}

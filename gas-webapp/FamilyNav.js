/**
 * Family NAV: one row a day of the family's stocks and gold (quantity × price), so the app can draw the family's NAV
 * line with them. Mutual funds are worked out in the app from the CAMS transactions and AMFI's NAV history, so they
 * are not recorded here (react-app/src/utils/familyNav.js).
 *
 * Like a mutual fund's NAV, new money must not move the line: each row also keeps the day's "flow", what came in or
 * went out (shares bought or sold, grams added or taken off), valued at that day's price. The app turns the flow into
 * units at that day's NAV, so only price moves change the NAV.
 *
 * One row per day (India time). The daily sync runs at 10 AM, 1 PM and 4 PM and each run updates today's row, so a
 * day ends with the 4 PM prices (after the market closes). The app's 'familynav:list' also writes today's row when it
 * is missing or more than 2 hours old, so a family whose daily jobs did not run still gets one when they open the app.
 * The first row counts everything as new money: stocks and gold join the line without a jump.
 *
 * A share split or bonus (more shares at a lower price) is not new money: when the number of shares changes by a usual
 * ratio (2, 3, 5, 10, 1.5 …) and the price has fallen by the same ratio since the shares last changed, the change is
 * taken as a split. A price that does not load (the sheet shows #N/A or Loading…) keeps the stock at its last price for up
 * to 5 days, so a glitch is not taken as a sale and a buy back. Gold and silver count only items with a weight (grams),
 * valued like the app (metalLiveValue_).
 *
 * Fixed income (FDs, RDs, EPF, VPF, PPF, Sukanya) has no market price but a known interest rate, so it is followed too,
 * when its details are complete (react-app/src/utils/fixedIncome.js has the same rules):
 *   FD: from its start date at its own rate, compounded every quarter, until the maturity date; then it is paid out
 *       (it leaves as money out). Needs the amount, rate, start date and maturity date.
 *   EPF, VPF, PPF, Sukanya (and RD, with its own rate): the balance you typed plus the interest earned but not yet
 *       credited, at the official rate (EPF 8.25%, PPF 7.1%, Sukanya 8.2%) unless you set one. They credit interest
 *       once a year, so the app adds it a little every day. A new balance you type is money in or out, never growth:
 *       if it has gone up by most of the interest waiting to be credited, the yearly credit is in it, and only the
 *       interest since 1 April is still waiting; otherwise it is your contributions, and the waiting interest stays.
 *   Anything else you change (a rate, a date, the amount) is money in or out on that day; a record deleted, sold or
 *   matured leaves as money out. So nothing you type moves the NAV: only prices and interest do.
 *
 * Sheet 'FamilyNAV' (hidden): Date | Stocks | Stocks flow | Gold & silver | Gold & silver flow | Snapshot | Updated |
 *   Fixed income | Fixed income flow
 */
var FNAV_SHEET_ = 'FamilyNAV';
var FNAV_HEADERS_ = ['Date', 'Stocks', 'Stocks flow', 'Gold & silver', 'Gold & silver flow', 'Snapshot', 'Updated', 'Fixed income', 'Fixed income flow'];
// the official rates (% a year): EPF and VPF for 2025-26; PPF and Sukanya for Oct–Dec 2026. A rate set on the investment wins.
var FNAV_RATES_ = { EPF: 8.25, VPF: 8.25, PPF: 7.1, SSY: 8.2 };
var FNAV_SPLITS_ = [1.5, 2, 3, 4, 5, 10, 20, 50, 1 / 2, 1 / 5, 1 / 10];
var FNAV_CARRY_DAYS_ = 5;   // a held stock whose price does not load keeps its last price this many days

function fnavSheet_(create) {
  var sh = getSheet(FNAV_SHEET_);
  if (sh || !create) return sh;
  sh = getSpreadsheet().insertSheet(FNAV_SHEET_);
  sh.getRange(1, 1, 1, FNAV_HEADERS_.length).setValues([FNAV_HEADERS_]).setFontWeight('bold');
  sh.getRange('A:A').setNumberFormat('@');   // dates stay as text: 2026-12-09
  sh.setFrozenRows(1);
  try { sh.hideSheet(); } catch (e) { /* a single visible sheet cannot be hidden: fine */ }
  return sh;
}

function fnavDay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd');
  return String(v || '').slice(0, 10);
}

function fnavRound_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

/** 'yyyy-MM-dd' (or a Date / dd/MM/yyyy) as whole days since 1970, for interest by the day */
function fnavDays_(v) {
  if (!v) return NaN;
  if (v instanceof Date) return Math.floor(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()) / 864e5);
  var s = String(v).trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5);
  m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (m) return Math.floor(Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5);
  var d = new Date(s);
  return isNaN(d.getTime()) ? NaN : Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
}
/** the day 1 April of the financial year a day falls in */
function fnavFyStart_(day) {
  var d = new Date(day * 864e5), y = d.getUTCFullYear();
  return Math.floor(Date.UTC(d.getUTCMonth() >= 3 ? y : y - 1, 3, 1) / 864e5);
}

/**
 * What kind of fixed income an investment is, with what the NAV needs ({ kind: 'deposit' | 'balance', ... }), or null.
 * missing: what to add before it counts (an empty list when it is complete).
 */
function fnavFixedSpec_(i) {
  if (/^(inactive|closed|sold|matured|redeemed)/i.test(String(i.status || ''))) return null;
  var type = String(i.investmentType || ''), name = String(i.investmentName || ''), df = i.dynamicFields || {};
  var rate = Number(df.interestRate) || 0, missing = [];
  if (/fixed deposit|^fd$/i.test(type)) {
    var P = Number(i.investedAmount) || Number(i.currentValue) || 0, start = fnavDays_(df.startDate), end = fnavDays_(df.maturityDate);
    if (!(P > 0)) missing.push('amount');
    if (!(rate > 0)) missing.push('interest rate');
    if (!isFinite(start)) missing.push('start date');
    if (!isFinite(end)) missing.push('maturity date');
    return { kind: 'deposit', P: P, r: rate, s: start, m: end, missing: missing };
  }
  var key = /\bvpf\b/i.test(type + ' ' + name) ? 'VPF' : /\bepf\b|provident/i.test(type) ? 'EPF' : /\bppf\b/i.test(type) ? 'PPF'
    : /sukanya|\bssy\b/i.test(type + ' ' + name) ? 'SSY' : /recurring|^rd$/i.test(type) ? 'RD' : '';
  if (!key) return null;
  var B = Number(i.currentValue) || 0;
  if (!(B > 0)) missing.push('balance');
  if (key === 'RD' && !(rate > 0)) missing.push('interest rate');
  return { kind: 'balance', B: B, r: rate || FNAV_RATES_[key] || 0, missing: missing };
}
/** an FD's value on a day: quarterly compounding from its start; 0 before it starts and after it matures */
function fnavDepositValue_(sp, day) {
  if (!(day >= sp.s) || day > sp.m) return 0;
  return sp.P * Math.pow(1 + sp.r / 400, (4 * (day - sp.s)) / 365.25);
}

/**
 * Today's fixed income: { value, flow, state } from today's investments and yesterday's state (the last row's snapshot).
 * state: { id: { k: 'd', P, r, s, m } } for an FD, { id: { k: 'b', B, W, r, d } } for a balance (W: the interest
 * waiting to be credited; d: the day it was last worked out).
 */
function fnavFixed_(investments, prev, today) {
  var state = {}, value = 0, flow = 0, first = !prev;
  prev = prev || {};
  (investments || []).forEach(function (i) {
    var sp = fnavFixedSpec_(i);
    if (!sp || sp.missing.length) return;
    var id = String(i.investmentId), old = prev[id];
    if (sp.kind === 'deposit') {
      var v = fnavDepositValue_(sp, today);
      if (!(v > 0)) return;   // not started yet, or matured: not in the NAV (a matured FD left as money out)
      var now = { k: 'd', P: sp.P, r: sp.r, s: sp.s, m: sp.m };
      if (!old || old.k !== 'd') flow += v;   // new (or now complete): joins as money in
      else if (old.P !== now.P || old.r !== now.r || old.s !== now.s || old.m !== now.m) flow += v - fnavDepositValue_(old, Math.min(today, old.m));   // changed: the difference
      state[id] = now; value += v;
      return;
    }
    // a balance: what you typed, and the interest waiting to be credited
    var B = sp.B, W;
    if (!old || old.k !== 'b') {
      W = B * sp.r / 100 * (today - fnavFyStart_(today)) / 365;   // new: the interest earned since 1 April is waiting
      flow += B + W;
    } else {
      W = old.W + old.B * old.r / 100 * Math.max(0, today - old.d) / 365;   // the interest since it was last worked out
      if (Math.abs(B - old.B) > 0.5) {
        // a new balance: the yearly credit is in it if it went up by most of the waiting interest
        var up = B - old.B, Wnew = up >= 0.6 * W && W > 0 ? B * sp.r / 100 * (today - fnavFyStart_(today)) / 365 : W;
        flow += (B + Wnew) - (old.B + W);
        W = Wnew;
      }
    }
    state[id] = { k: 'b', B: B, W: W, r: sp.r, d: today };
    value += B + W;
  });
  // gone (deleted, sold, matured, or its details removed): its value leaves as money out
  Object.keys(prev).forEach(function (id) {
    if (state[id]) return;
    var o = prev[id];
    flow -= o.k === 'd' ? fnavDepositValue_(o, Math.min(today, o.m)) : o.B + o.W + o.B * o.r / 100 * Math.max(0, today - o.d) / 365;
  });
  return { value: value, flow: first ? value : flow, state: state };   // the first row: all of it joins
}

/** Today's stocks (exchange:symbol -> [quantity, price], price 0 when it did not load) and gold & silver (value, and grams
 *  of 24K / 999 at today's price). */
function fnavHoldings_(invs) {
  var stocks = {}, sv = 0;
  (getAllStockHoldingsData() || []).forEach(function (h) {
    var q = Number(h.quantity) || 0, p = Number(h.currentPrice) || 0;
    if (!(q > 0) || !h.symbol) return;   // a price that did not load stays 0 here: fnavRecord_ carries the last one
    var k = String(h.exchange || 'NSE').toUpperCase() + ':' + String(h.symbol).toUpperCase();
    var cur = stocks[k];
    stocks[k] = [(cur ? cur[0] : 0) + q, p > 0 ? p : (cur ? cur[1] : 0)];
  });
  Object.keys(stocks).forEach(function (k) { sv += stocks[k][0] * stocks[k][1]; });
  var prices = {};
  try { prices = getLiveMetalPrices() || {}; } catch (e) { prices = {}; }
  var gv = 0, agv = 0;
  (invs || getAllInvestments() || []).forEach(function (i) {
    if (/^(inactive|closed|sold|matured|redeemed)/i.test(String(i.status || ''))) return;
    var df = i.dynamicFields || {};
    if (!(Number(df.weightGrams) > 0)) return;   // no weight: its value is typed in by hand, so it stays out
    var v = metalLiveValue_(i.investmentType, df, prices);
    if (!(v > 0)) return;
    if (/silver/i.test(String(i.investmentType || ''))) agv += v; else gv += v;
  });
  return { stocks: stocks, sv: sv, gv: gv, agv: agv, g24: Number(prices.gold24) || 0, s999: Number(prices.silver999) || 0 };
}

/** Writes (or updates) today's row. Returns the row, or null when there is nothing to record. */
function fnavRecord_() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(5000)) return null;   // another run is writing it
  try {
    var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    var sh = fnavSheet_(false);
    var last = sh ? sh.getLastRow() : 0;
    // the last few rows: today's (if written already) and the one before today, whose snapshot today is measured against
    var tail = last >= 2 ? sh.getRange(Math.max(2, last - 4), 1, Math.min(5, last - 1), FNAV_HEADERS_.length).getValues() : [];
    var first = Math.max(2, last - 4), todayRow = 0, prev = null;
    for (var i = tail.length - 1; i >= 0; i--) {
      var d = fnavDay_(tail[i][0]);
      if (d === today) { todayRow = first + i; continue; }
      if (d && d < today) { prev = tail[i]; break; }
    }
    var invs = [];
    try { invs = getAllInvestments() || []; } catch (e) { invs = []; }
    var h = fnavHoldings_(invs);
    var psFi = null;
    try { psFi = prev ? (JSON.parse(prev[5] || 'null') || {}).fi || null : null; } catch (e) { psFi = null; }
    var fx = fnavFixed_(invs, prev ? (psFi || {}) : null, fnavDays_(today));
    if (prev && !psFi) fx.flow = fx.value;   // rows written before fixed income was followed: it joins today
    if (!prev && !todayRow && !(h.sv > 0) && !(h.gv + h.agv > 0) && !(fx.value > 0)) return null;   // nothing to follow yet
    var ps = null;
    try { ps = prev ? JSON.parse(prev[5] || 'null') : null; } catch (e) { ps = null; }
    // a price that did not load today: the stock keeps yesterday's price (c: for how many days). Missing longer than
    // FNAV_CARRY_DAYS_, or new today with no price yet: left out until it has one (it leaves or joins as money: no jump)
    var carried = {};
    Object.keys(h.stocks).forEach(function (k) {
      if (h.stocks[k][1] > 0) return;
      var was = ps && ps.s && ps.s[k], n = ((ps && ps.c && ps.c[k]) || 0) + 1;
      if (was && was[1] > 0 && n <= FNAV_CARRY_DAYS_) { h.stocks[k][1] = was[1]; carried[k] = n; }
      else delete h.stocks[k];
    });
    h.sv = 0;
    Object.keys(h.stocks).forEach(function (k) { h.sv += h.stocks[k][0] * h.stocks[k][1]; });
    var snap = { s: {}, a: {}, c: carried, g: h.g24 ? h.gv / h.g24 : 0, ag: h.s999 ? h.agv / h.s999 : 0, fi: fx.state };
    var sFlow = 0, gFlow = 0;
    Object.keys(h.stocks).forEach(function (k) {
      var now = h.stocks[k], was = ps && ps.s && ps.s[k];
      // the price when the number of shares last changed: how a split shows up later
      var anchor = was && Math.abs(now[0] - was[0]) < 1e-9 ? (ps.a && ps.a[k]) || was[1] : now[1];
      snap.s[k] = [now[0], now[1]];
      snap.a[k] = anchor;
    });
    if (!ps) {
      sFlow = h.sv; gFlow = h.gv + h.agv;   // the first row: all of it joins as new money
    } else {
      var keys = {};
      Object.keys(h.stocks).forEach(function (k) { keys[k] = 1; });
      Object.keys(ps.s || {}).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        var now = h.stocks[k] || [0, 0], was = (ps.s || {})[k] || [0, 0];
        var dq = now[0] - was[0];
        if (Math.abs(dq) < 1e-9) return;
        if (now[0] > 0 && was[0] > 0) {
          var r = now[0] / was[0], pa = (ps.a && ps.a[k]) || was[1];
          var isSplit = FNAV_SPLITS_.some(function (x) { return Math.abs(r / x - 1) < 0.02; }) && now[1] > 0 && Math.abs((pa / now[1]) / r - 1) < 0.15;
          if (isSplit) return;
        }
        sFlow += dq * (now[1] || was[1]);   // sold everything: at its last price
      });
      gFlow = (snap.g - (Number(ps.g) || 0)) * h.g24 + (snap.ag - (Number(ps.ag) || 0)) * h.s999;
    }
    var row = [today, fnavRound_(h.sv), fnavRound_(sFlow), fnavRound_(h.gv + h.agv), fnavRound_(gFlow), JSON.stringify(snap), new Date(), fnavRound_(fx.value), fnavRound_(fx.flow)];
    sh = sh || fnavSheet_(true);
    if (todayRow) sh.getRange(todayRow, 1, 1, row.length).setValues([row]);
    else sh.getRange(Math.max(2, sh.getLastRow() + 1), 1, 1, row.length).setValues([row]);
    return row;
  } finally {
    lock.releaseLock();
  }
}

/**
 * The app's 'familynav:list': every row as { d, s, sf, g, gf }. Writes today's row first when it is missing or more than
 * 2 hours old (a family whose daily jobs did not run). Never throws: [] when there is nothing yet.
 */
function getFamilyNavRows_() {
  try {
    var sh = fnavSheet_(false);
    var last = sh ? sh.getLastRow() : 0;
    var lastRow = last >= 2 ? sh.getRange(last, 1, 1, FNAV_HEADERS_.length).getValues()[0] : null;
    var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    var old = !lastRow || fnavDay_(lastRow[0]) !== today || !(lastRow[6] instanceof Date) || (Date.now() - lastRow[6].getTime() > 2 * 3600 * 1000);
    if (old) { try { fnavRecord_(); } catch (e) { log('fnavRecord_ (on open): ' + e.message); } }
    sh = fnavSheet_(false);
    last = sh ? sh.getLastRow() : 0;
    if (last < 2) return [];
    // one row a day (two people opening the app at the same moment could each write one: the later wins)
    var byDay = {}, order = [];
    sh.getRange(2, 1, last - 1, FNAV_HEADERS_.length).getValues().forEach(function (r) {
      var d = fnavDay_(r[0]);
      if (!d) return;
      if (!(d in byDay)) order.push(d);
      byDay[d] = { d: d, s: Number(r[1]) || 0, sf: Number(r[2]) || 0, g: Number(r[3]) || 0, gf: Number(r[4]) || 0, f: Number(r[7]) || 0, ff: Number(r[8]) || 0 };
    });
    return order.sort().map(function (d) { return byDay[d]; });
  } catch (e) {
    log('getFamilyNavRows_: ' + e.message);
    return [];
  }
}

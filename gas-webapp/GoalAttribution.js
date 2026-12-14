/**
 * GOAL ATTRIBUTION + GLIDE PATH — same rules as the app (react-app/src/data/glidePath.js, utils/goalAttribution.js).
 * Keep the two in step: the family email, the goal de-risk alert and the app's goal cards must show the same mix.
 * react-app/src/utils/serverGoals.test.js runs this file next to the app's own code on the same families and
 * fails when a number differs: run it (cd react-app && npx vitest run src/utils/serverGoals.test.js) after a change.
 *
 * A portfolio can be linked to several goals (the app's "Money for goals" pool writes those links). Each goal gets
 * its allocation % of the portfolio, but the safe (debt-like) holdings go first to the goals that need them most
 * (lowest target equity), so a near goal is not told to "move to debt" when the shared portfolio already holds it.
 */
var GLIDE_PATH_ = [
  { maxYears: 1, equity: 10, label: 'Short-term' },
  { maxYears: 3, equity: 30, label: 'Short-term' },
  { maxYears: 5, equity: 50, label: 'Medium-term' },
  { maxYears: 7, equity: 65, label: 'Medium-term' },
  { maxYears: 10, equity: 75, label: 'Long-term' },
  { maxYears: Infinity, equity: 85, label: 'Long-term' }
];
var GOAL_YEAR_MS_ = 365.25 * 24 * 60 * 60 * 1000;

function goalRecommended_(goalType, yearsLeft) {
  if (goalType === 'Emergency Fund') return { equity: 0, debt: 100, label: 'Safety' };
  if (goalType === 'Retirement') {
    var y = Math.max(0, Number(yearsLeft) || 0);
    var e = y <= 5 ? 75 : y >= 10 ? 85 : Math.round(75 + 2 * (y - 5));
    return { equity: e, debt: 100 - e, label: y <= 5 ? 'Retirement buckets' : 'Long-term' };
  }
  var st = GLIDE_PATH_.filter(function (s) { return yearsLeft <= s.maxYears; })[0];
  return { equity: st.equity, debt: 100 - st.equity, label: st.label };
}

/** A goal paid over several years (payYears > 1): each year's part follows its own glide path, weighted by the
 *  money it needs today (later parts are bigger, as fees rise with the goal's inflation, but are spent later). */
function goalAllocation_(goal, yearsLeft) {
  var type = goal && goal.goalType, n = Math.max(1, Math.round(Number(goal && goal.payYears) || 1));
  if (n === 1 || type === 'Retirement' || type === 'Emergency Fund') return goalRecommended_(type, yearsLeft);
  var y = Number(yearsLeft) || 0, r = Number(goal.expectedCAGR) > 0 ? Number(goal.expectedCAGR) : 0.12, w = 0, eq = 0;
  var infl = Math.max(0, Number(goal.expectedInflation) || 0);
  for (var k = 0; k < n; k++) {
    var yk = y + k, e = yk > 0 ? goalRecommended_(type, yk).equity : 0, wk = Math.pow(1 + infl, k) / Math.pow(1 + r, Math.max(0, yk));
    w += wk; eq += wk * e;
  }
  var equity = Math.round(eq / w);
  return { equity: equity, debt: 100 - equity, label: equity >= 75 ? 'Long-term' : equity >= 50 ? 'Medium-term' : 'Short-term' };
}

function goalSpendsOverYears_(goal) {
  return Math.round(Number(goal && goal.payYears) || 1) > 1 && goal.goalType !== 'Retirement' && goal.goalType !== 'Emergency Fund';
}

/** The amounts of a goal paid over several years: the goal amount is in first-year prices, so the first part is
 *  amount / n and each later part grows with the goal's inflation. One-time goals: [amount]. (glidePath.js payParts) */
function goalPayParts_(goal, amount) {
  var n = Math.max(1, Math.round(Number(goal && goal.payYears) || 1));
  if (n === 1 || goal.goalType === 'Retirement' || goal.goalType === 'Emergency Fund') return [amount];
  var infl = Math.max(0, Number(goal.expectedInflation) || 0), out = [];
  for (var k = 0; k < n; k++) out.push((amount / n) * Math.pow(1 + infl, k));
  return out;
}

/** The goals with payYears on each (Settings > GoalExtras, { goalId: { payYears, picked, orig } }): the years a goal
 *  is paid over. Kept as saved when it was chosen in the goal form, when the goal is part-paid, or when it is more
 *  than 1; otherwise an education goal is paid over 4 years. (react-app/src/utils/goalExtras.js withGoalExtras) */
function goalsWithExtras_(goals, extras) {
  extras = extras || {};
  return (goals || []).map(function (g) {
    var e = extras[g.goalId];
    var n = Math.max(1, Math.round(Number(e && e.payYears) || 1));
    var payYears = e && (e.picked || e.orig || n > 1) ? n : (/education/i.test(String(g.goalType || '')) ? 4 : 1);
    return payYears > 1 ? Object.assign({}, g, { payYears: payYears }) : g;
  });
}

/** Target equity share (0..1) for a goal today; goals due now and the emergency fund: 0. A retirement goal keeps its
 *  mix after its date too (the money must last for decades; its buckets then decide), so a retired person's
 *  emergency fund keeps the safe money. */
function goalTargetEquity_(goal, now) {
  if (!goal || !goal.targetDate) return null;
  var yl = (new Date(goal.targetDate) - (now || new Date())) / GOAL_YEAR_MS_;
  if (goal.goalType === 'Emergency Fund') return 0;
  if (goal.goalType === 'Retirement') return (goalAllocation_(goal, Math.max(0, yl)).equity || 0) / 100;
  if (!(yl > 0 || (goalSpendsOverYears_(goal) && yl > -1))) return 0;
  return (goalAllocation_(goal, yl).equity || 0) / 100;
}

var GOAL_GOLD_RX_ = /gold|silver|\bsgb\b|sovereign/i;
function goalIsGold_(h) { return GOAL_GOLD_RX_.test([h && h.category, h && h.fundName, h && h.schemeName, h && h.investmentType, h && h.investmentCategory].join(' ')); }
/** Growth share of a fund (equity + gold / commodities count as growth, as in the app). */
function goalRiskFraction_(h, allocMap) {
  if (goalIsGold_(h)) return 1;
  var d = allocMap && allocMap[h.schemeCode || h.fundCode];
  if (d) return Math.max(0, Math.min(1, ((Number(d.Equity) || 0) + (Number(d.Gold) || 0) + (Number(d.Commodities) || 0)) / 100));
  if (h.category === 'Equity' || h.category === 'ELSS' || h.category === 'Index') return 1;
  if (h.category === 'Hybrid') return 0.65;
  if (h.category === 'Multi-Asset') return 0.5;
  return 0;
}

/** { goalId: { total, equity, items } } for the goals, from the saved goal links. Same algorithm as the app. */
function attributeGoals_(goals, mappings, mfHoldings, stockHoldings, otherInvList, allocMap, now) {
  var out = {}, ids = {}, tgt = {}, rank = {};
  (goals || []).forEach(function (g) {
    ids[g.goalId] = true; out[g.goalId] = { total: 0, equity: 0, items: [] };
    var t = goalTargetEquity_(g, now); tgt[g.goalId] = (t === null || !isFinite(t)) ? 1 : Math.max(0, Math.min(1, t));
    // among goals that want the same mix: the emergency fund takes the safe money first, then the nearest date
    rank[g.goalId] = g.goalType === 'Emergency Fund' ? -Infinity : (new Date(g.targetDate).getTime() || 0);
  });
  var byRank = function (a, b) { return rank[a] === rank[b] ? 0 : rank[a] < rank[b] ? -1 : 1; };
  var bySource = {};
  (mappings || []).forEach(function (m) {
    if (!ids[m.goalId]) return;
    var pct = Math.max(0, Number(m.allocationPct) || 0); if (!pct) return;
    (bySource[m.portfolioId] = bySource[m.portfolioId] || []).push({ goalId: m.goalId, share: pct / 100 });
  });
  var sources = Object.keys(bySource).map(function (pid) {
    var items = (mfHoldings || []).filter(function (h) { return h.portfolioId === pid && Number(h.units) > 0; })
      .map(function (h) { return { kind: 'mf', key: pid + '::' + (h.schemeCode || h.fundCode), holding: h, value: Number(h.currentValue) || 0, eq: goalRiskFraction_(h, allocMap) }; });
    if (!items.length) items = (stockHoldings || []).filter(function (h) { return h.portfolioId === pid && Number(h.quantity) > 0; })
      .map(function (h) { return { kind: 'stock', key: pid + '::' + h.symbol, holding: h, value: Number(h.currentValue) || 0, eq: 1 }; });
    if (!items.length) {
      var inv = (otherInvList || []).filter(function (i) { return i.investmentId === pid; })[0];
      if (inv) items = [{ kind: 'other', key: pid + '::other', holding: inv, value: Number(inv.currentValue) || 0, eq: inv.investmentCategory === 'Equity' || goalIsGold_(inv) ? 1 : 0 }];
    }
    items = items.filter(function (it) { return it.value > 0; });
    var totalValue = items.reduce(function (s, it) { return s + it.value; }, 0);
    var shareSum = bySource[pid].reduce(function (s, l) { return s + l.share; }, 0);
    return { pid: pid, items: items, totalValue: totalValue, scale: shareSum > 1 ? 1 / shareSum : 1 };
  }).filter(function (x) { return x.items.length; });
  // a goal's safe money is counted across all it holds (EPF / PPF / NPS, FDs and cash are debt too): a portfolio gives
  // it only the debt it still misses. Deposits and shares first, then the mutual fund portfolios.
  var allOf = {}, debtAll = {};
  sources.forEach(function (x) { bySource[x.pid].forEach(function (l) { allOf[l.goalId] = (allOf[l.goalId] || 0) + x.totalValue * l.share * x.scale; }); });
  var kindRank = function (x) { return x.items[0].kind === 'other' ? 0 : x.items[0].kind === 'stock' ? 1 : 2; };
  sources = sources.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return (kindRank(a) - kindRank(b)) || (a.i - b.i); });
  sources.forEach(function (src) {
    var pid = src.pid, items = src.items, totalValue = src.totalValue, scale = src.scale;
    var left = items.map(function (it) { return it.value; });
    var links = bySource[pid].slice().sort(function (a, b) { return (tgt[a.goalId] - tgt[b.goalId]) || byRank(a.goalId, b.goalId) || (b.share - a.share) || String(a.goalId).localeCompare(String(b.goalId)); });
    var levels = [];
    items.forEach(function (it) { var lv = Math.round(it.eq * 1000) / 1000; if (levels.indexOf(lv) < 0) levels.push(lv); });
    levels.sort(function (a, b) { return a - b; });
    var groups = levels.map(function (lv) { return items.map(function (_, i) { return i; }).filter(function (i) { return Math.round(items[i].eq * 1000) / 1000 === lv; }); });
    links.forEach(function (l) {
      var budget = totalValue * l.share * scale, taken = 0, debtGot = 0, g = out[l.goalId];
      var take = function (i, x) {
        if (x <= 1e-9) return;
        left[i] -= x; taken += x; debtGot += x * (1 - items[i].eq);
        var ex = g.items.filter(function (y) { return y.key === items[i].key; })[0];
        if (ex) { ex.value += x; ex.fraction = ex.value / items[i].value; }
        else g.items.push({ kind: items[i].kind, portfolioId: pid, key: items[i].key, holding: items[i].holding, value: x, eq: items[i].eq, fraction: x / items[i].value });
      };
      var takeGroup = function (grp, amount) {
        var avail = grp.reduce(function (t, i) { return t + left[i]; }, 0);
        if (avail <= 1e-9 || amount <= 1e-9) return;
        var x = Math.min(amount, avail);
        grp.forEach(function (i) { take(i, (left[i] / avail) * x); });
      };
      var wantDebt = Math.min(budget, Math.max(0, (allOf[l.goalId] || 0) * (1 - tgt[l.goalId]) - (debtAll[l.goalId] || 0)));
      for (var gi = 0; gi < groups.length; gi++) {
        var need = wantDebt - debtGot, room = budget - taken;
        if (need <= 1e-6 || room <= 1e-6) break;
        var d = 1 - items[groups[gi][0]].eq;
        if (d <= 1e-9) break;
        takeGroup(groups[gi], Math.min(need / d, room));
      }
      takeGroup(items.map(function (_, i) { return i; }).filter(function (i) { return items[i].eq >= 0.5; }), budget - taken);
      for (var gj = groups.length - 1; gj >= 0; gj--) {
        if (budget - taken <= 1e-6) break;
        takeGroup(groups[gj], budget - taken);
      }
      out[l.goalId].total += taken; out[l.goalId].equity += taken - debtGot;
      debtAll[l.goalId] = (debtAll[l.goalId] || 0) + debtGot;
    });
  });
  return out;
}

// ══════════════════════════════════════════════════════════════════════
// A GOAL'S MONEY MONTH BY MONTH — the app's simulator (react-app/src/utils/goalFlow.js). Keep in step.
// A goal's money does not earn one flat return: the app moves it from equity to debt as the date comes near, and
// debt earns less. The part in equity grows at the goal's own return, debt at 7%, EPF / PPF / NPS at 8% (both never
// faster than the goal's own return). One period is about a month; a SIP instalment lands at the end of each.
// ══════════════════════════════════════════════════════════════════════
var GOAL_DEBT_RETURN_ = 0.07, GOAL_LOCKED_RETURN_ = 0.08, GOAL_SIM_STEPS_ = 50, GOAL_LOCK_DAYS_ = 30;

/** The goal's path from today: { T, n, N, dt, eq[k], pay[k], gE, gD, gL, total, parts } (goalFlow.js goalPath). */
function goalPath_(goal, now, years, target) {
  var raw = years != null ? years : (new Date(goal && goal.targetDate) - now) / GOAL_YEAR_MS_;
  var T = isFinite(raw) && raw > 0 ? raw : 0;
  var amount = Number(target != null ? target : (goal && goal.targetAmount)) || 0;
  var rE = Math.max(0, Number(goal && goal.expectedCAGR) || 0.12), rD = Math.min(GOAL_DEBT_RETURN_, rE), rL = Math.min(GOAL_LOCKED_RETURN_, rE);
  var parts = goalPayParts_(goal, amount);
  var n = T > 0 ? Math.max(1, Math.round(T * 12)) : 0;
  var N = n + 12 * (parts.length - 1);
  var dt = n > 0 ? T / n : 0;
  var eq = [], pay = [], k;
  for (k = 0; k <= N; k++) { eq.push(0); pay.push(0); }
  for (k = 1; k <= n; k++) eq[k] = goalAllocation_(goal, T - (k - 1) * dt).equity / 100;
  for (k = n + 1; k <= N; k++) {
    var paid = Math.floor((k - n - 1) / 12) + 1;   // parts already paid; the rest follow the path of the next one
    eq[k] = goalAllocation_(Object.assign({}, goal, { payYears: parts.length - paid }), (n + 12 * paid - (k - 1)) / 12).equity / 100;
  }
  parts.forEach(function (a, j) { pay[n + 12 * j] += a; });
  var g = function (r) { return [Math.pow(1 + r, dt), Math.pow(1 + r, 1 / 12)]; };
  return { T: T, n: n, N: N, dt: dt, eq: eq, pay: pay, gE: g(rE), gD: g(rD), gL: g(rL), total: parts.reduce(function (t, a) { return t + a; }, 0), parts: parts };
}

/**
 * Runs the path and returns what is left at the end (>= 0: every payment was covered). goalFlow.js runGoal.
 * o: { free (money that can move), locked (EPF / PPF / NPS), sip (a number, or an array by period), cap (at most this
 *      much of the SIP each period), plus (a level amount on top, for the first plusUntil periods), lockedSip }
 */
function goalRun_(path, o) {
  o = o || {};
  var n = path.n, N = path.N, eq = path.eq, pay = path.pay, gE = path.gE, gD = path.gD, gL = path.gL;
  var sip = o.sip == null ? 0 : o.sip, cap = o.cap == null ? Infinity : o.cap, plus = o.plus || 0;
  var plusUntil = o.plusUntil == null ? Infinity : o.plusUntil, lockedSip = o.lockedSip || 0;
  var level = typeof sip === 'number' ? Math.min(sip, cap) : null;
  var F = (o.free || 0) - pay[0], L = o.locked || 0;
  for (var k = 1; k <= N; k++) {
    var i = k <= n ? 0 : 1;
    // equity only in the money that can move; a shortfall (F < 0) keeps compounding like the rest
    var e = F > 0 ? Math.min(F, eq[k] * (F + L)) : eq[k] * F;
    F = e * gE[i] + (F - e) * gD[i];
    L *= gL[i];
    if (k <= n) { F += (level != null ? level : Math.min(sip[k] || 0, cap)) + (k <= plusUntil ? plus : 0); L += lockedSip; }
    if (pay[k]) F -= pay[k];
  }
  return F + L;
}

// the smallest x in [lo, hi] where ok(x) holds (ok is false below it and true from it on)
function goalLeast_(ok, lo, hi) {
  for (var i = 0; i < GOAL_SIM_STEPS_; i++) { var mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}
function goalWith_(o, more) { return Object.assign({}, o || {}, more); }

/** Money that can move the goal should hold today so that it (with these SIPs and its locked money) pays for itself. */
function goalNeedFree_(path, o) {
  var end = function (f) { return goalRun_(path, goalWith_(o, { free: f })); };
  if (end(0) >= 0) return 0;
  return goalLeast_(function (f) { return end(f) >= 0; }, 0, path.total);
}

/** The level monthly amount, on top of its SIPs, that covers the goal by its date (0: covered; null: the date has
 *  come). o.plusUntil: it can be paid for this many months only (until the family retires). */
function goalSipToCover_(path, o) {
  if (!(path.n > 0)) return null;
  var base = (o && o.plus) || 0;
  var end = function (c) { return goalRun_(path, goalWith_(o, { plus: base + c })); };
  if (end(0) >= 0) return 0;
  var months = Math.max(1, Math.min(path.n, o && o.plusUntil != null ? o.plusUntil : Infinity));
  return goalLeast_(function (c) { return end(c) >= 0; }, 0, path.total / months + 1);
}

/** How much of a monthly stream the goal has to take: at most `cap` of what is there each month (sip[k]).
 *  Infinity when all of it is not enough, 0 when it needs none, else the smallest cap that covers it. */
function goalCapToCover_(path, o) {
  var end = function (c) { return goalRun_(path, goalWith_(o, { cap: c })); };
  if (end(0) >= 0) return 0;
  if (end(Infinity) < 0) return Infinity;
  var top = 0, sip = o && o.sip;
  if (typeof sip === 'number') top = sip;
  else for (var k = 1; k <= path.n; k++) top = Math.max(top, (sip && sip[k]) || 0);
  return goalLeast_(function (c) { return end(c) >= 0; }, 0, top);
}

/** A goal covered by its EPF / PPF / NPS alone: how much of that it needs today (0 when the contributions cover it). */
function goalLockedNeed_(path, o) {
  var locked = (o && o.locked) || 0, lockedSip = (o && o.lockedSip) || 0;
  var end = function (x) { return goalRun_(path, { free: 0, locked: x, lockedSip: lockedSip }); };
  if (end(0) >= 0) return 0;
  if (end(locked) < 0) return locked;
  return goalLeast_(function (x) { return end(x) >= 0; }, 0, locked);
}

/** A goal's running SIP: its share of the ongoing SIPs of the funds it holds, plus its share of the monthly
 *  contributions to EPF / PPF / NPS / RD (dynamicFields.monthlyContribution). */
/**
 * The SIPs found in the imported statement (CAMS marks each instalment as SIP), per 'portfolioId::fundCode':
 * { running, perMonth }. Same rule as the app's react-app/src/utils/sipDetect.js: change both together.
 */
function goalSipsFromStatement_(txns) {
  var DAY = 864e5, STOPPED_DAYS = 45, WINDOW_DAYS = 100;
  var PER_MONTH = { daily: 21.7, weekly: 4.33, fortnightly: 2.17, monthly: 1, quarterly: 1 / 3 };
  function toD(v) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || ''));
    var d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(v);
    return v && !isNaN(d.getTime()) ? d : null;
  }
  function freq(gap) {
    if (gap == null) return 'monthly';
    if (gap <= 2) return 'daily';
    if (gap <= 10) return 'weekly';
    if (gap <= 20) return 'fortnightly';
    if (gap <= 45) return 'monthly';
    return 'quarterly';
  }
  var newest = null, byFund = {};
  (txns || []).forEach(function (t) {
    var d = toD(t.date);
    if (d && (!newest || d > newest)) newest = d;
    if (!d || String(t.type).toUpperCase() !== 'BUY' || !/SIP/i.test(String(t.transactionType || ''))) return;
    var k = t.portfolioId + '::' + t.fundCode;
    (byFund[k] = byFund[k] || []).push({ d: d, amt: Number(t.totalAmount) || 0 });
  });
  var funds = {};
  Object.keys(byFund).forEach(function (k) {
    var list = byFund[k].sort(function (a, b) { return a.d - b.d; });
    var last = list[list.length - 1];
    var running = !!newest && newest - last.d <= STOPPED_DAYS * DAY;
    var recent = list.filter(function (x) { return last.d - x.d <= WINDOW_DAYS * DAY; });
    var gaps = recent.slice(1).map(function (x, i) { return (x.d - recent[i].d) / DAY; }).filter(function (g) { return g > 0.5; });
    var sorted = gaps.slice().sort(function (a, b) { return a - b; });
    var gap = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    var f = freq(gap);
    var span = recent.length > 1 ? (last.d - recent[0].d) / DAY + (gap || 30.44) : null;
    var perMonth = span && (f === 'daily' || f === 'weekly' || f === 'fortnightly')
      ? recent.reduce(function (t, x) { return t + x.amt; }, 0) / (span / 30.44) : last.amt * PER_MONTH[f];
    funds[k] = { running: running, perMonth: Math.round(perMonth) };
  });
  return funds;
}

/**
 * The SIP running in each fund, for the goal numbers: the same SIPs as the app (react-app/src/utils/portfolioSip.js
 * withPortfolioSip: change both together).
 *   1. A portfolio whose statement has SIP instalments: each fund's SIP is the one found there; a stopped SIP counts 0.
 *   2. Other portfolios: the typed Ongoing SIP (column K); when no fund has one, the portfolio's SIP target shared by value.
 */
function goalHoldingsWithSip_(holdings, portfolios, txns) {
  if (!holdings || !holdings.length) return holdings;
  var found = txns && txns.length ? goalSipsFromStatement_(txns) : {};
  var fromStatement = {};
  Object.keys(found).forEach(function (k) { fromStatement[k.split('::')[0]] = true; });
  var keyOf = function (h) { return h.portfolioId + '::' + String(h.schemeCode || h.fundCode || ''); };
  var out = holdings.map(function (h) {
    if (!fromStatement[h.portfolioId]) return h;
    var f = found[keyOf(h)];
    var v = f && f.running ? f.perMonth : 0;
    return (Number(h.ongoingSIP) || 0) === v ? h : Object.assign({}, h, { ongoingSIP: v });
  });
  (portfolios || []).forEach(function (p) {
    var sipTarget = Number(p.sipTarget) || 0;
    if (sipTarget < 100 || p.status === 'Inactive' || fromStatement[p.portfolioId]) return;
    var hs = out.filter(function (h) { return h.portfolioId === p.portfolioId && Number(h.units) > 0; });
    if (!hs.length || hs.some(function (h) { return (Number(h.ongoingSIP) || 0) > 0; })) return;
    var takers = hs.filter(function (h) { return !h.sipRestricted; });
    if (!takers.length) return;
    var total = takers.reduce(function (t, h) { return t + (Number(h.currentValue) || 0); }, 0);
    takers.forEach(function (h) {
      out[out.indexOf(h)] = Object.assign({}, h, { ongoingSIP: Math.round(total > 0 ? sipTarget * (Number(h.currentValue) || 0) / total : sipTarget / takers.length) });
    });
  });
  return out;
}

function goalRunningSip_(att) {
  return ((att && att.items) || []).reduce(function (t, it) {
    if (it.kind === 'mf') return t + (Number(it.holding && it.holding.ongoingSIP) || 0) * (it.fraction || 0);
    if (it.kind !== 'other') return t;
    var d = it.holding && it.holding.dynamicFields;
    if (typeof d === 'string') { try { d = JSON.parse(d || '{}'); } catch (e) { d = {}; } }
    var c = Number(d && d.monthlyContribution) || 0;
    if (!(c > 0)) return t;
    var cur = Number(it.holding && it.holding.currentValue) || 0;
    var f = it.fraction != null ? it.fraction : (cur > 0 ? Math.min(1, (Number(it.value) || 0) / cur) : 1);
    return t + c * f;
  }, 0);
}

// ══════════════════════════════════════════════════════════════════════
// FAMILY PLAN — the exact switches the app's Goals page shows under "To do this month"
// (react-app/src/utils/familyPlan.js + the 'switch' and 'protect' steps of utils/goalTodo.js). Keep in step.
// ══════════════════════════════════════════════════════════════════════
var FAMILY_BAND_ = 10;
var GOAL_RET_ONLY_ = ['epf', 'ppf', 'nps', 'vpf', 'sukanya samriddhi', 'sukanya', 'ssy'];
function goalIsElss_(h) { return /elss/i.test((h && h.category) || '') || /\b(elss|tax ?saver)\b/i.test((h && h.fundName) || ''); }
function goalNavOf_(h) { return Number(h.currentNav) || ((Number(h.currentValue) || 0) / (Number(h.units) || 1)) || 0; }

// ══════════════════════════════════════════════════════════════════════
// ONE POT — which investments are in "Money for goals", the SIPs as one stream for all goals, and each goal's plan
// (react-app/src/utils/goalPool.js poolItems, hooks/useGoalsPlan.js, utils/goalPlan.js buildGoalPlan in pool mode).
// The money itself is shared by the app (it saves the goal links); here the saved links are read. Keep in step.
// ══════════════════════════════════════════════════════════════════════
var GOAL_LEFT_OUT_ = ['esop / rsu', 'esop', 'rsu', 'other', 'sovereign gold bond', 'sgb', 'digital gold', 'digital silver'];
var GOAL_NOT_LIQUID_ = ['real estate', 'property', 'land', 'plot', 'house', 'flat', 'apartment', 'physical gold', 'gold', 'physical silver', 'silver', 'unlisted shares', 'crypto'];
function goalNorm_(x) { return String(x || '').trim().toLowerCase(); }

/** How an Other Investment is treated: 'pool' | 'retirement' (EPF / PPF / NPS) | 'out' (can be switched on) | 'locked'. */
function goalOtherKind_(inv) {
  var t = goalNorm_(inv && inv.investmentType), c = goalNorm_(inv && inv.investmentCategory);
  if (GOAL_RET_ONLY_.indexOf(t) >= 0) return 'retirement';
  if (GOAL_LEFT_OUT_.indexOf(t) >= 0) return 'out';
  if (GOAL_NOT_LIQUID_.indexOf(t) >= 0 || ['property', 'gold', 'silver', 'alternative'].indexOf(c) >= 0) return 'locked';
  return 'pool';
}

/** ₹ a month going into an Other Investment (EPF, PPF, NPS, RD): dynamicFields.monthlyContribution. */
function goalMonthlyContribution_(inv) {
  var d = inv && inv.dynamicFields;
  if (typeof d === 'string') { try { d = JSON.parse(d || '{}'); } catch (e) { d = {}; } }
  var v = Number(d && d.monthlyContribution) || 0;
  return v > 0 ? v : 0;
}

/**
 * The mutual fund portfolios and other investments, with whether each is in "Money for goals" (the app's poolItems()).
 * choice: Settings > GoalsPool { off: [ids], on: [ids] }. A son's / daughter's own money is left out unless switched
 * on, or unless that child has a goal of their own. mfPortfolios: open, active ones, with ownerName.
 * @returns [{ id, type: 'MF' | 'Other', owner, kind, included, monthly }]
 */
function goalPoolItems_(mfPortfolios, otherInvList, choice, members, goals) {
  var off = {}, on = {};
  ((choice && choice.off) || []).forEach(function (id) { off[id] = true; });
  ((choice && choice.on) || []).forEach(function (id) { on[id] = true; });
  var withGoal = {}, kids = {};
  (goals || []).forEach(function (g) { withGoal[goalNorm_(g.familyMemberName)] = true; });
  (members || []).forEach(function (m) {
    if (/^(son|daughter)$/i.test(String(m.relationship || '').trim()) && !withGoal[goalNorm_(m.memberName)]) kids[goalNorm_(m.memberName)] = true;
  });
  var items = [];
  (mfPortfolios || []).forEach(function (p) { if (p.status !== 'Inactive') items.push({ id: p.portfolioId, type: 'MF', owner: p.ownerName, kind: 'pool', monthly: 0 }); });
  (otherInvList || []).forEach(function (i) {
    if (i.status !== 'Active') return;
    var eq = goalNorm_(i.investmentCategory) === 'equity' || /gold|silver|sgb|sovereign/i.test(String(i.investmentType || '') + ' ' + String(i.investmentCategory || '')) ? 1 : 0;
    items.push({ id: i.investmentId, type: 'Other', owner: i.familyMemberName, kind: goalOtherKind_(i), monthly: goalMonthlyContribution_(i), eq: eq });
  });
  return items.map(function (it) {
    var kid = it.kind === 'pool' && !!it.owner && !!kids[goalNorm_(it.owner)];
    var kind = kid ? 'out' : it.kind;
    var included = kind === 'locked' ? false : kind === 'retirement' ? true : kind === 'out' ? !!on[it.id] : !off[it.id];
    return { id: it.id, type: it.type, owner: it.owner, kind: kind, included: included, monthly: it.monthly, eq: it.eq || 0 };
  });
}

/**
 * One stream of SIPs for all goals: every SIP running in the mutual funds that are in Money for goals, and the monthly
 * money into its deposits (an RD). EPF / PPF / NPS contributions stay with their retirement goal. A person's SIPs are
 * counted until that person retires (their own retirement goal; none of their own: the family's first retirement),
 * since there is no salary to run them from after that. No retirement goal: no end. (hooks/useGoalsPlan.js)
 * @returns { stream: [{ amount, months }], sipMonths, debtStream } sipMonths: how long a SIP added today can run;
 *   debtStream: ₹ a month of it into debt / liquid funds (it fills the emergency fund first)
 */
function goalSipStream_(goals, mfHoldings, poolItems, now, eqOf) {
  var rets = (goals || []).filter(function (g) { return g.goalType === 'Retirement' && new Date(g.targetDate) > now; })
    .sort(function (a, b) { return new Date(a.targetDate) - new Date(b.targetDate); });
  var monthsTo = function (owner) {
    var g = rets.filter(function (x) { return goalNorm_(x.familyMemberName) && goalNorm_(x.familyMemberName) === goalNorm_(owner); })[0] || rets[0];
    return g ? Math.max(1, Math.round(((new Date(g.targetDate) - now) / GOAL_YEAR_MS_) * 12)) : Infinity;
  };
  var included = {}, ownerOf = {};
  (poolItems || []).forEach(function (i) { if (i.included) included[i.id] = true; ownerOf[i.id] = i.owner; });
  var byEnd = {}, order = [];
  var flows = function (owner, amount) {
    if (!(amount > 0)) return;
    var m = monthsTo(owner), k = String(m);
    if (byEnd[k] == null) { byEnd[k] = 0; order.push(m); }
    byEnd[k] += amount;
  };
  var debtStream = 0;
  (mfHoldings || []).forEach(function (h) {
    if (!(included[h.portfolioId] && Number(h.units) > 0)) return;
    flows(ownerOf[h.portfolioId], Number(h.ongoingSIP) || 0);
    if (eqOf && eqOf(h) < 0.2) debtStream += Number(h.ongoingSIP) || 0;
  });
  (poolItems || []).forEach(function (i) {
    if (!(i.included && i.type === 'Other' && i.kind === 'pool')) return;
    flows(i.owner, Number(i.monthly) || 0);
    if (!(i.eq > 0)) debtStream += Number(i.monthly) || 0;
  });
  return { stream: order.map(function (m) { return { amount: byEnd[String(m)], months: m }; }), sipMonths: monthsTo(null), included: included, debtStream: debtStream };
}

function goalRound500_(x) { return Math.ceil(x / 500) * 500; }

/**
 * The plans for the active goals as the app builds them (buildGoalPlan, pool mode): what each goal holds (from the
 * saved goal links), what it needs today with the family's SIPs counted, and whether it is short.
 *  - The SIPs are one stream: the nearest goal takes first, each a level amount (only what it needs) until its own
 *    date; all of it not enough = the goal is short.
 *  - need: the emergency fund in full, any day; a goal whose date has come (or whose money is locked, 30 days before
 *    it): its amount; else what it should hold today on its own path.
 * opt: { stream: [{ amount, months }], sipMonths, debtStream }
 *  - an emergency fund that is short and that the SIPs into debt funds fill within a year is 'filling': it takes that
 *    part of the SIPs first, for a year (the app's shareStream / efRate)
 * @returns plans sorted nearest first: { goal, years, isRet, ef, multi, due, has, att, eqTarget, eqNow, bucketMode,
 *   locked, lockedSip, target, need, gap, state: 'due' | 'achieved' | 'short' | 'extra' | 'onplan', sip, addSip }
 */
function goalPlans_(goals, att, now, opt) {
  opt = opt || {};
  var plusUntil = opt.sipMonths > 0 ? opt.sipMonths : Infinity;
  var plans = (goals || []).filter(function (g) { return g.targetDate && isFinite(new Date(g.targetDate).getTime()); }).map(function (g) {
    var toDate = Math.max(0, (new Date(g.targetDate) - now) / GOAL_YEAR_MS_);
    var ef = g.goalType === 'Emergency Fund';
    var years = ef ? Math.max(1, toDate) : toDate;   // an emergency fund is needed any day: its date never "comes"
    var target = Number(g.targetAmount) || 0;
    var a = att[g.goalId] || { total: 0, equity: 0, items: [] };
    var has = a.total;
    var isRet = g.goalType === 'Retirement', multi = goalSpendsOverYears_(g);
    var eqTarget = years > 0 || isRet || multi ? goalAllocation_(g, years).equity : 0;
    // its money is locked from a month before its date: ready to withdraw from then
    var lockSoon = !isRet && !ef && years > 0 && years * 365.25 <= GOAL_LOCK_DAYS_;
    var due = years <= 0 || lockSoon;
    if (due && !isRet && !multi) eqTarget = 0;
    // EPF / PPF / NPS in its money (counted as debt, never sold) and what goes into them every month
    var lockedItems = (a.items || []).filter(function (it) { return it.kind === 'other' && goalOtherKind_(it.holding) === 'retirement'; });
    var locked = Math.min(has, lockedItems.reduce(function (t, it) { return t + (Number(it.value) || 0); }, 0));
    var lockedSip = goalRunningSip_({ items: lockedItems });
    var path = goalPath_(g, now, years, target);
    return { goal: g, years: years, isRet: isRet, ef: ef, multi: multi, due: due, lockSoon: lockSoon, target: target, has: has, att: a,
      eqTarget: eqTarget, eqNow: a.total > 0 ? Math.round(a.equity / a.total * 100) : null, bucketMode: isRet && years <= 5,
      locked: locked, lockedSip: lockedSip, path: path,
      flow: { free: has - locked, locked: locked, lockedSip: lockedSip, sip: 0, cap: Infinity, plus: 0, plusUntil: plusUntil } };
  });
  // the stream, month by month: what is counted in month k
  var parts = (opt.stream || []).filter(function (x) { return x && x.amount > 0; });
  var streamAt = function (k) { return parts.reduce(function (t, x) { return t + (k <= (x.months == null ? Infinity : x.months) ? x.amount : 0); }, 0); };
  // an emergency fund that is short, filled within a year by the SIPs into debt funds, takes that part first
  var debtStream = Math.max(0, Number(opt.debtStream) || 0);
  var efp = plans.filter(function (p) { return p.ef; })[0] || null;
  var efShort = efp ? Math.max(0, efp.target - efp.has) : 0;
  var efFills = !!efp && efShort > Math.max(1000, 0.02 * efp.target) && 12 * debtStream >= efShort - 1;
  // nearest goal first: each takes a level amount (only what it needs) from what the nearer goals leave in each month
  var order = plans.filter(function (p) { return !p.ef && !p.due && p.years > 0; }).sort(function (x, y) { return x.years - y.years; });
  var maxN = Math.max(13, order.reduce(function (m, p) { return Math.max(m, p.path.n); }, 0)), used = [], k;
  for (k = 0; k <= maxN + 1; k++) used.push(k >= 1 && k <= 12 && efFills ? Math.min(streamAt(k), efShort / 12) : 0);
  order.forEach(function (p) {
    var n = p.path.n, avail = [0];
    for (var j = 1; j <= n; j++) avail.push(Math.max(0, streamAt(j) - used[j]));
    var flow = goalWith_(p.flow, { sip: avail });
    flow.cap = goalCapToCover_(p.path, flow);
    p.flow = flow;
    for (var m = 1; m <= n; m++) used[m] += Math.min(avail[m], flow.cap);
  });
  plans.forEach(function (p) {
    var need;
    if (p.ef || (p.due && !p.multi)) need = p.target;   // the emergency fund in full, any day; a goal whose date has come
    else if (p.due) need = p.locked + goalNeedFree_(p.path, { locked: p.locked, lockedSip: p.lockedSip });   // paid over years
    else {
      var f = goalNeedFree_(p.path, p.flow);
      // covered without any money that can move (its EPF / PPF / NPS, or its SIPs, are enough): what it needs of those
      need = f > 0 ? p.locked + f : p.locked > 0 ? goalLockedNeed_(p.path, p.flow) : 0;
    }
    var gap = p.has - need, tol = Math.max(1000, 0.02 * need);
    // a goal that already holds its full amount before its date is covered ("achieved")
    var achieved = p.years > 0 && p.target > 0 && p.has >= p.target * 0.98;
    p.need = need; p.gap = gap;
    p.state = p.due ? 'due' : achieved ? 'achieved' : gap < -tol ? 'short' : gap > tol ? 'extra' : 'onplan';
    p.fillMonths = 0;
    if (p.ef && efFills && p.state === 'short') { p.state = 'filling'; p.fillMonths = Math.max(1, Math.ceil(-gap / Math.max(1, debtStream))); }
    p.sip = Math.round((typeof p.flow.sip === 'number' ? 0 : Math.min(p.flow.sip[1] || 0, p.flow.cap)) + p.lockedSip);
    p.addSip = 0;
    if (p.state === 'short') {
      // the level amount on top of its SIPs that closes the gap by its date (an emergency fund: within the year)
      p.addSip = goalRound500_(p.ef ? -gap / Math.max(1, Math.min(12, plusUntil)) : (goalSipToCover_(p.path, p.flow) || 0));
    }
  });
  var usedNow = used.length > 1 ? used[1] : 0;
  var out = plans.sort(function (x, y) { return x.years - y.years; });
  out.stream = streamAt(1); out.spareSip = Math.max(0, streamAt(1) - usedNow); out.sipMonths = plusUntil; out.efRate = efFills ? efShort / 12 : 0;
  return out;
}

/**
 * Which goals are short today, all together (the app's "Add money", hooks/useGoalsPlan.js addMoneyFor). The money and
 * the SIPs are one pot, so there is no SIP or lump sum per goal. The app works out the one amount (or SIP) on the whole
 * plan, since new money fills the emergency fund and the nearest goals first; the emails name the goals and send to it.
 *   short: a goal with time left that misses money; a goal whose date has come or is locked, or a retired goal, that
 *   holds less than it needs (the same as utils/goalStatus.js); an emergency fund being filled is not short.
 * @returns { any, goals: [{ goalId, goalName, gap }] }
 */
function goalShortToday_(p) {
  var tol = Math.max(1000, 0.02 * (p.target || 0));
  if (p.state === 'due' && !p.isRet) { var dueNeed = Number(p.goal.payYears) > 1 && p.need > 0 ? p.need : (p.target || 0); var d = Math.max(0, dueNeed - (p.has || 0) - (p.withdrawn || 0)); return d > tol ? d : 0; }
  if (p.isRet && p.years <= 0) { var r = Math.max(0, (p.target || 0) - (p.has || 0)); return r > 1000 ? r : 0; }
  return p.state === 'short' ? -p.gap : 0;
}
function goalAddMoney_(plans) {
  var goals = (plans || []).map(function (p) { return { p: p, gap: goalShortToday_(p) }; }).filter(function (x) { return x.gap >= 1000; })
    .map(function (x) { return { goalId: x.p.goal.goalId, goalName: x.p.goal.goalName, gap: x.gap, ef: !!x.p.ef }; });   // ef: the email says "to refill"
  return { any: goals.length > 0, goals: goals };
}

// Tax on selling mutual fund units for goals (react-app/src/utils/familyTax.js). Fund houses redeem the oldest units
// first (FIFO). Equity funds: units held over a year pay 12.5% on gains above ₹1.25 lakh a year for each person; units
// held a year or less pay 20%. The plan sells, for each person, units held over a year first and keeps each person's
// long-term gains inside their own ₹1.25 lakh where it can. Keep in step.
var GOAL_LTCG_FREE_ = 125000;
function goalParseDay_(v) {
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || '').trim());
  var d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
/** The units of one fund still held (FIFO), split into held over a year and under, with their cost. */
function goalLotsOf_(txns, today) {
  var lots = [];
  (txns || []).map(function (t) {
    var u = Number(t.units) || 0;
    var p = Number(t.price) || (u > 0 && Number(t.totalAmount || t.amount) ? Number(t.totalAmount || t.amount) / u : 0);
    return { d: goalParseDay_(t.date), u: u, p: p, sell: String(t.type || '').toUpperCase() !== 'BUY' };
  }).filter(function (t) { return t.d && t.u > 0; }).sort(function (a, b) { return a.d - b.d; }).forEach(function (t) {
    if (!t.sell) { lots.push({ d: t.d, u: t.u, p: t.p }); return; }
    var u = t.u;
    while (u > 1e-6 && lots.length) { var l = lots[0], k = Math.min(u, l.u); l.u -= k; u -= k; if (l.u <= 1e-6) lots.shift(); }
  });
  var old = lots.filter(function (l) { return (today - l.d) / 864e5 >= 365; });
  var sum = function (ls, f) { return ls.reduce(function (t, l) { return t + f(l); }, 0); };
  return { units: sum(lots, function (l) { return l.u; }), oldUnits: sum(old, function (l) { return l.u; }),
    cost: sum(lots, function (l) { return l.u * l.p; }), oldCost: sum(old, function (l) { return l.u * l.p; }) };
}
/** For each holding ('portfolioId::schemeCode'): the share of its units held over a year, and the gain in each ₹ sold
 *  from the old units and from the newer ones. Without transactions: all units count as old. */
function goalTaxInfo_(mfHoldings, mfTransactions, today) {
  var byKey = {}, out = {};
  (mfTransactions || []).forEach(function (t) { var k = t.portfolioId + '::' + t.fundCode; (byKey[k] = byKey[k] || []).push(t); });
  (mfHoldings || []).forEach(function (h) {
    var key = h.portfolioId + '::' + String(h.schemeCode || h.fundCode || '');
    var nav = Number(h.currentNav) || ((Number(h.currentValue) || 0) / (Number(h.units) || 1)) || 0;
    var avg = Number(h.avgNav) || ((Number(h.units) || 0) > 0 ? (Number(h.investment) || 0) / Number(h.units) : 0);
    var gain = function (cost, units) { return nav > 0 && units > 0 ? Math.max(0, (units * nav - cost) / (units * nav)) : 0; };
    var L = byKey[key] ? goalLotsOf_(byKey[key], today) : null;
    if (!L || !(L.units > 0)) { out[key] = { oldShare: 1, gOld: avg > 0 && nav > 0 ? Math.max(0, 1 - avg / nav) : 0, gNew: 0 }; return; }
    out[key] = { oldShare: Math.min(1, L.oldUnits / L.units), gOld: gain(L.oldCost, L.oldUnits), gNew: gain(L.cost - L.oldCost, L.units - L.oldUnits) };
  });
  return out;
}

/** familyPlan() of the app. cashItems: idle cash for the "too little equity" case. ownerOf: { portfolioId: person }
 *  (a sale and its buy stay in one person's name); taxOf: goalTaxInfo_() (which units to sell first). */
function familyPlan_(plans, mfHoldings, included, cashItems, eqOf, lockedIds, ownerOf, taxOf, efCredit) {
  var eqHeld = function (p) { return Math.max(0, ((p.att && p.att.equity) || 0) - (p.ef ? Math.max(0, efCredit || 0) : 0)); };
  // retirement in its last 5 years and after follows its own 3 buckets: its money is not part of this equity / debt
  // check, so the two never ask for opposite moves
  var live = (plans || []).filter(function (p) { return p.has > 0 && !p.bucketMode; });
  var per = live.map(function (p) {
    var items = (p.att && p.att.items) || [];
    var locked = items.filter(function (it) { return lockedIds[it.portfolioId]; }).reduce(function (t, it) { return t + it.value; }, 0);
    var want = Math.min(p.has - locked, p.has * (p.eqTarget || 0) / 100);
    return { p: p, items: items, gap: eqHeld(p) - want };
  });
  var P = live.reduce(function (t, p) { return t + p.has; }, 0);
  var haveE = live.reduce(function (t, p) { return t + eqHeld(p); }, 0);
  // When the goals are short, "Add money" brings what is missing, into the kind that is short first. So money moves
  // between equity and debt only for what that new money does not fix: the check is on what the goals NEED today
  // (a short goal's missing money too, and a goal that holds nothing yet), not only on what they hold. With no goal
  // short this is the same as comparing what they hold with its own target.
  var needAll = 0, needE = 0;
  (plans || []).filter(function (q) { return !q.bucketMode; }).forEach(function (p) {
    var need = Math.max(p.has || 0, p.need || 0);
    if (!(need > 0)) return;
    var lk = ((p.att && p.att.items) || []).filter(function (it) { return lockedIds[it.portfolioId]; }).reduce(function (t, it) { return t + it.value; }, 0);
    needAll += need; needE += Math.min(need - lk, need * (p.eqTarget || 0) / 100);
  });
  var overE = haveE - needE, overD = (P - haveE) - (needAll - needE);   // more than needed, in equity and in debt
  // too much equity: only what is over moves to debt (new money fills the rest of the debt). Too little equity:
  // only the debt that is over moves (new money brings the rest of the equity). Both short: nothing moves.
  var gapAll = overE > 0 ? overE : overD > 0 ? -overD : 0;
  var out = { P: P, haveEq: P ? haveE / P * 100 : 0, needEq: P ? (haveE - gapAll) / P * 100 : 0, gap: gapAll, steps: [] };
  if (!(P > 0) || Math.abs(gapAll) / P * 100 < FAMILY_BAND_) { out.status = 'ok'; return out; }
  var tooMuchEq = gapAll > 0;
  var givers = per.filter(function (x) { return tooMuchEq ? x.gap > 0 : x.gap < 0 && (x.p.years == null ? 99 : x.p.years) > 5; });
  var share = {};
  givers.forEach(function (x) { x.items.forEach(function (it) {
    if (it.kind === 'mf' && !lockedIds[it.portfolioId]) { var k = it.portfolioId + '::' + (it.holding.schemeCode || it.holding.fundCode); share[k] = Math.min(1, (share[k] || 0) + (it.fraction || 0)); }
  }); });
  var keyOf = function (h) { return h.portfolioId + '::' + (h.schemeCode || h.fundCode); };
  var giveGap = givers.reduce(function (t, x) { return t + Math.abs(x.gap); }, 0);
  var cashOf = {};
  givers.forEach(function (x) { x.items.forEach(function (it) { if (it.kind === 'other') cashOf[it.portfolioId] = (cashOf[it.portfolioId] || 0) + it.value; }); });
  var myCash = (cashItems || []).map(function (c) { return Object.assign({}, c, { value: Math.min(c.value, cashOf[c.id] || 0) }); }).filter(function (c) { return c.value > 0; });
  var pv = {};
  var H = (mfHoldings || []).filter(function (h) { return included[h.portfolioId] && Number(h.units) > 0; });
  H.forEach(function (h) { pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0); });
  var F = H.map(function (h) {
    var v = Number(h.currentValue) || 0, t = Number(h.targetAllocationPct) || 0, sh = share[keyOf(h)] || 0;
    var cur = pv[h.portfolioId] > 0 ? v / pv[h.portfolioId] * 100 : 0;
    return { h: h, v: v, mine: v * sh, sh: sh, eq: eqOf(h), sipAll: Number(h.ongoingSIP) || 0, over: t > 0 ? cur - t : 0, overRs: t > 0 ? Math.max(0, v - t / 100 * pv[h.portfolioId]) * sh : 0, underRs: t > 0 ? Math.max(0, t / 100 * pv[h.portfolioId] - v) : 0 };
  });
  var start = Math.min(Math.abs(gapAll), giveGap), left = start, band = FAMILY_BAND_ / 100 * P;
  var fromKind = function (f) { return (tooMuchEq ? f.eq >= 0.5 : f.eq < 0.5) && f.sh > 0; };
  var toKind = function (f) { return tooMuchEq ? f.eq < 0.5 : f.eq >= 0.5; };
  var destIn = function (pid) {
    return F.filter(function (f) { return toKind(f) && !f.h.lumpsumRestricted && (!pid || f.h.portfolioId === pid); })
      .sort(function (a, b) { return (b.underRs - a.underRs) || (b.v - a.v); })[0] || null;
  };
  if (!tooMuchEq && left > band) {
    for (var ci = 0; ci < myCash.length; ci++) {
      var c = myCash[ci];
      if (left <= band) break;
      var amt = Math.floor(Math.min(c.value, left) / 1000) * 1000;
      if (amt < 5000) continue;
      var dests = F.filter(function (f) { return f.eq >= 0.5 && !f.h.lumpsumRestricted; }).sort(function (a, b) { return (b.underRs - a.underRs) || (b.v - a.v); }).slice(0, 3);
      if (!dests.length) { out.steps.push({ t: 'lump', from: c, fund: null, amount: amt, wantSafe: false }); left -= amt; continue; }
      var W = dests.reduce(function (t, f) { return t + (f.underRs || f.v); }, 0), rest0 = amt;
      dests.forEach(function (f, i) { var a = i === dests.length - 1 ? rest0 : Math.floor(amt * (f.underRs || f.v) / W / 100) * 100; rest0 -= a; if (a > 0) out.steps.push({ t: 'lump', from: c, fund: f.h, portfolioId: f.h.portfolioId, amount: a }); });
      left -= amt;
    }
  }
  // last resort: one net switch, per person (a sale and its buy in the same name)
  if (left > band) {
    var ownerKey = function (pid) { return (ownerOf && ownerOf[pid]) || pid; };
    var tx = function (f) { return (taxOf && taxOf[keyOf(f.h)]) || { oldShare: 1, gOld: 0, gNew: 0 }; };
    // what can be sold: the giving goals' share of each fund of that kind, never ELSS
    // a fund with a SIP running keeps a little (its SIP goes on, and a fund sold to its last unit drops out of the plan)
    var C = F.filter(function (f) { return fromKind(f) && !goalIsElss_(f.h) && f.mine > 0; })
      .map(function (f) { var t = tx(f), max = f.sipAll > 0 ? Math.max(0, Math.min(f.mine, f.v - Math.max(1000, 0.01 * f.v))) : f.mine; return { f: f, max: max, owner: ownerKey(f.h.portfolioId), old: max * t.oldShare, gOld: t.gOld, gNew: t.gNew, sold: 0 }; })
      .filter(function (c) { return c.max > 0; });
    // inside a person: funds most above your target first, then the ones held longest
    var byOrder = function (x, y) { return (y.f.overRs - x.f.overRs) || (y.old - x.old) || (y.f.v - x.f.v); };
    var need = Math.min(left, C.reduce(function (t, c) { return t + c.max; }, 0) * 0.9);   // never every last unit
    var take = function (c, amount) { var x = Math.max(0, Math.min(amount, c.max - c.sold, need)); c.sold += x; need -= x; return x; };
    var owners = [];
    C.forEach(function (c) { if (owners.indexOf(c.owner) < 0) owners.push(c.owner); });
    // a. selling equity: each person's units held over a year, while their gains stay inside their ₹1.25 lakh
    if (tooMuchEq && taxOf) {
      owners.forEach(function (o) {
        var room = GOAL_LTCG_FREE_, list = C.filter(function (c) { return c.owner === o; }).sort(byOrder);
        for (var i = 0; i < list.length; i++) {
          if (need < 500 || room <= 0) break;
          var c = list[i], avail = c.old - c.sold;
          if (avail > 0) room -= take(c, c.gOld > 0 ? Math.min(avail, room / c.gOld) : avail) * Math.max(0, c.gOld);
        }
      });
    }
    // b. then other units held over a year, c. newer units last; the largest first, fewest sales
    var all1 = C.slice().sort(byOrder), q;
    for (q = 0; q < all1.length; q++) { if (need < 500) break; take(all1[q], all1[q].old - all1[q].sold); }
    var all2 = C.slice().sort(byOrder);
    for (q = 0; q < all2.length; q++) { if (need < 500) break; take(all2[q], all2[q].max - all2[q].sold); }
    // the sells, and for each person one buy of the same total in their own name
    owners.forEach(function (o) {
      var mine = C.filter(function (c) { return c.owner === o && c.sold >= 500; });
      if (!mine.length) return;
      mine.forEach(function (c) {
        var nav = goalNavOf_(c.f.h);
        out.steps.push({ t: 'sell', fund: c.f.h, portfolioId: c.f.h.portfolioId, owner: ownerOf ? o : undefined, value: c.sold, units: nav > 0 ? c.sold / nav : null, nav: nav });
      });
      var sold = mine.reduce(function (t, c) { return t + c.sold; }, 0);
      var mainPid = mine.slice().sort(function (x, y) { return y.sold - x.sold; })[0].f.h.portfolioId;
      // buy: a fund of the needed kind the same person already holds (most below its target), else one of their choice
      var dest = F.filter(function (f) { return toKind(f) && !f.h.lumpsumRestricted && ownerKey(f.h.portfolioId) === o; })
        .sort(function (x, y) { return (y.underRs - x.underRs) || ((y.h.portfolioId === mainPid ? 1 : 0) - (x.h.portfolioId === mainPid ? 1 : 0)) || (y.v - x.v); })[0] || null;
      out.steps.push({ t: 'buy', fund: dest ? dest.h : null, portfolioId: dest ? dest.h.portfolioId : mainPid, owner: ownerOf ? o : undefined, value: sold, wantSafe: tooMuchEq });
      left -= sold;
    });
  }
  out.status = out.steps.some(function (x) { return x.t !== 'note'; }) ? 'steps' : 'ok';
  out.doable = Math.max(0, start - left);
  out.after = Math.max(0, Math.abs(gapAll) - out.doable);
  return out;
}

/** ₹ of each goal's extra equity that this month's switches to safe funds already fix: Emergency Fund first, then the
 *  nearest goals, each up to its extra equity (the app's coveredBySwitches() in utils/goalTodo.js). */
function goalCoveredBySwitches_(plans, steps) {
  var left = (steps || []).filter(function (x) { return x.t === 'switch' && x.toSafe; }).reduce(function (t, x) { return t + (Number(x.total) || 0); }, 0);
  var out = {};
  if (!(left > 0)) return out;
  var isEF = function (p) { return p.goal && p.goal.goalType === 'Emergency Fund' ? 1 : 0; };
  var yrs = function (p) { return p.years == null ? 99 : p.years; };
  var order = (plans || []).filter(function (p) { return p.has > 0 && p.eqNow != null && p.state !== 'due' && !p.bucketMode; })
    .sort(function (a, b) { return (isEF(b) - isEF(a)) || (yrs(a) - yrs(b)); });
  for (var i = 0; i < order.length && left > 0; i++) {
    var p = order[i];
    var extra = Math.max(0, ((p.eqNow - (p.eqTarget || 0)) / 100) * p.has);
    var c = Math.min(left, extra);
    if (c > 0) { out[p.goal.goalId] = c; left -= c; }
  }
  return out;
}

/** The 'switch' and 'protect' steps of the app's goalTodo(): exact funds, units to sell and the fund to buy. */
function goalSwitchSteps_(plans, family, opt) {
  opt = opt || {};
  var mfHoldings = opt.mfHoldings || [], included = opt.included || null, ownerOf = opt.ownerOf || null, efCredit = opt.efCredit || 0;
  var eqOf = opt.eqOf || function (h) { var it = (plans || []).reduce(function (a, q) { return a.concat((q.att && q.att.items) || []); }, []).filter(function (x) { return x.kind === 'mf' && x.holding === h; })[0]; return it ? it.eq : 1; };
  var steps = [];
  var fkey = function (h) { return (h && h.portfolioId) + '::' + ((h && (h.schemeCode || h.fundCode || h.fundName)) || ''); };
  if (family && family.status === 'steps') {
    var byWho = {}, order = [];
    family.steps.filter(function (x) { return x.t === 'sell' || x.t === 'buy'; }).forEach(function (s) {
      var k = s.owner || s.portfolioId;
      if (!byWho[k]) { byWho[k] = { owner: s.owner, sells: [], buys: [] }; order.push(k); }
      byWho[k][s.t === 'sell' ? 'sells' : 'buys'].push(s);
    });
    order.forEach(function (k) {
      var g = byWho[k];
      if (!g.sells.length) return;
      steps.push({ t: 'switch', owner: g.owner, portfolioId: g.sells[0].portfolioId, sells: g.sells.map(function (s) { return Object.assign({}, s, { units: s.units != null ? s.units : (goalNavOf_(s.fund) ? s.value / goalNavOf_(s.fund) : null) }); }),
        buys: g.buys, total: g.sells.reduce(function (t, s) { return t + s.value; }, 0), toSafe: !!(g.buys[0] && g.buys[0].wantSafe) });
    });
  }
  var sold = {};
  steps.forEach(function (st) { st.sells.forEach(function (r) { sold[fkey(r.fund)] = (sold[fkey(r.fund)] || 0) + (r.value || 0); }); });
  // This month's switches to safe funds already make the nearest goals safer (the pool gives new safe money to the
  // Emergency Fund first, then to the nearest goals), so "Make it safer" only covers what they leave — never the
  // same extra equity twice. Same as the app's coveredBySwitches() in utils/goalTodo.js.
  var coveredOf = goalCoveredBySwitches_(plans, steps);
  // the funds a "Make it safer" buy can go to: held in the money for goals (and any goal's own funds)
  var safeFunds = [], seen = {};
  (mfHoldings || []).filter(function (h) { return included && included[h.portfolioId] && Number(h.units) > 0; })
    .concat((plans || []).reduce(function (a, q) { return a.concat(((q.att && q.att.items) || []).filter(function (it) { return it.kind === 'mf'; }).map(function (it) { return it.holding; })); }, []))
    .forEach(function (h) { var k = fkey(h); if (h && !seen[k]) { seen[k] = true; safeFunds.push(h); } });
  var liquidLike = function (h) { return /liquid|overnight|money market|ultra short|low duration/i.test(String((h && h.category) || '') + ' ' + String((h && h.fundName) || '')) ? 1 : 0; };
  (plans || []).forEach(function (p) {
    // the emergency fund is needed any day, whatever date was typed on it
    if (p.isRet || p.state === 'due' || !(p.years > 0) || (!p.ef && p.years > 5) || p.eqNow == null) return;
    // the emergency fund: the debt SIPs already running fill it first, so what they replace within a year needs no sale
    var extra = ((p.eqNow - p.eqTarget) / 100) * p.has - (coveredOf[p.goal.goalId] || 0) - (p.ef ? Math.max(0, efCredit || 0) : 0);
    var over = p.has > 0 ? (extra / p.has) * 100 : 0;
    var amount = Math.round(extra / 1000) * 1000;
    if (over <= 20 || amount < 25000) return;
    var eqMf = ((p.att && p.att.items) || []).filter(function (it) { return it.kind === 'mf' && it.eq >= 0.65 && it.value > 0.5 && !goalIsElss_(it.holding); }).sort(function (a, b) { return b.value - a.value; });
    // one step per person: what is sold in a person's funds is bought back in that person's name (their tax, their PAN)
    var byOwner = {}, owners = [];
    eqMf.forEach(function (it) { var o = (ownerOf && ownerOf[it.portfolioId]) || it.portfolioId; if (!byOwner[o]) { byOwner[o] = []; owners.push(o); } byOwner[o].push(it); });
    var sumOf = function (o) { return byOwner[o].reduce(function (t, it) { return t + it.value; }, 0); };
    owners = owners.map(function (o, i) { return { o: o, i: i }; }).sort(function (a, b) { return (sumOf(b.o) - sumOf(a.o)) || (a.i - b.i); }).map(function (x) { return x.o; });
    var left = amount, mine = [];
    owners.forEach(function (owner) {
      if (left < 1000) return;
      var sells = [];
      byOwner[owner].forEach(function (it) {
        if (left < 1000) return;
        var free = Math.min(it.value, (Number(it.holding.currentValue) || 0) - (sold[fkey(it.holding)] || 0));
        var v = Math.min(left, free);
        if (v < 1000) return;
        sold[fkey(it.holding)] = (sold[fkey(it.holding)] || 0) + v;
        var nav = goalNavOf_(it.holding);
        sells.push({ fund: it.holding, portfolioId: it.portfolioId, value: v, units: nav ? v / nav : null, all: v >= (Number(it.holding.currentValue) || 0) - 1 });
        left -= v;
      });
      if (!sells.length) return;
      // buy: a debt fund this person already holds (in the same portfolio first, a liquid-type fund first)
      var pid = sells[0].portfolioId;
      var debt = safeFunds.filter(function (h) { return !h.lumpsumRestricted && (((ownerOf && ownerOf[h.portfolioId]) || h.portfolioId) === owner) && eqOf(h) < 0.2; })
        .sort(function (x, y) { return ((y.portfolioId === pid) - (x.portfolioId === pid)) || (liquidLike(y) - liquidLike(x)) || ((Number(y.currentValue) || 0) - (Number(x.currentValue) || 0)); })[0] || null;
      mine.push({ t: 'protect', goal: p.goal, portfolioId: pid, owner: owner, eqNow: p.eqNow, eqTarget: p.eqTarget, years: p.years, total: sells.reduce(function (t, x) { return t + x.value; }, 0), sells: sells, buy: debt });
    });
    mine.forEach(function (x) { if (mine.length > 1) x.split = true; steps.push(x); });
  });
  return steps;
}

/**
 * Everything the emails need about goals, from the same data the family email reads: each goal's plan (the app's
 * numbers), what all goals together need ("Add money"), and this month's switches.
 * opt: { mfPortfolios (open, active, with ownerName), members, choice (Settings > GoalsPool, parsed), mfTransactions }
 * @returns { att, plans, byId: { goalId: plan }, add: { lump, sip, sipStops, goals }, family, steps }
 */
function goalMoves_(goals, mappings, mfHoldings, stockHoldings, otherInvList, allocMap, now, opt) {
  opt = opt || {};
  var att = attributeGoals_(goals, mappings, mfHoldings, stockHoldings, otherInvList, allocMap, now);
  var items = goalPoolItems_(opt.mfPortfolios, otherInvList, opt.choice, opt.members, goals);
  var eqOf = function (h) { return goalRiskFraction_(h, allocMap); };
  var st = goalSipStream_(goals, mfHoldings, items, now, eqOf);
  var plans = goalPlans_(goals, att, now, { stream: st.stream, sipMonths: st.sipMonths, debtStream: st.debtStream });
  var lockedIds = {};
  (otherInvList || []).forEach(function (i) { if (GOAL_RET_ONLY_.indexOf(goalNorm_(i.investmentType)) >= 0) lockedIds[i.investmentId] = true; });
  // goals whose money is locked for their date wait to be withdrawn: they take no part in the equity / safe moves
  // whose name each portfolio is in (a sale and its buy stay with one person), and which units are old enough to sell first
  var ownerOf = {};
  items.forEach(function (i) { if (i.type === 'MF') ownerOf[i.id] = String(i.owner || '').trim() || i.id; });
  var taxOf = goalTaxInfo_(mfHoldings, opt.mfTransactions || [], now);
  // the emergency fund's equity that the debt SIPs already running replace within a year: not moved
  var efp = plans.filter(function (p) { return p.ef; })[0];
  var efCredit = efp ? Math.max(0, 12 * (st.debtStream || 0) - Math.max(0, (efp.target || 0) - (efp.has || 0))) : 0;
  var family = familyPlan_(plans.filter(function (p) { return !(p.state === 'due' && !p.isRet); }), mfHoldings, st.included, [], eqOf, lockedIds, ownerOf, taxOf, efCredit);
  var byId = {};
  plans.forEach(function (p) { byId[p.goal.goalId] = p; });
  return { att: att, plans: plans, byId: byId, add: goalAddMoney_(plans), family: family,
    steps: goalSwitchSteps_(plans, family, { mfHoldings: mfHoldings, included: st.included, ownerOf: ownerOf, efCredit: efCredit, eqOf: eqOf }) };
}

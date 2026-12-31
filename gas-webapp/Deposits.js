// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/deposits.js.
// The app's own sums for fixed and recurring deposits: depositsToday_ in OtherInvestments.js uses them.
function cfDeposits_() {
  if (cfDeposits_.m) return cfDeposits_.m;
var CFDeposits = (() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/server/deposits.js
  var deposits_exports = {};
  __export(deposits_exports, {
    withDepositsToday: () => withDepositsToday2
  });

  // src/utils/held.js
  var isHeld = (i) => !!i && (!i.status || i.status === "Active");

  // src/utils/deposits.js
  var parse = (raw) => {
    try {
      let d = raw || {};
      if (typeof d === "string") d = JSON.parse(d);
      if (typeof d === "string") d = JSON.parse(d);
      return d && typeof d === "object" ? d : {};
    } catch (e) {
      return {};
    }
  };
  var num = (v) => Number(v) || 0;
  var two = (n) => String(n).padStart(2, "0");
  var TIMES = { Monthly: 12, Quarterly: 4, "Half-yearly": 2, Yearly: 1 };
  var isRd = (type) => /recurring|^rd$/i.test(String(type || ""));
  var isDepositType = (type) => /^(fixed deposit|fd|recurring deposit|rd|sweep-?in fd)$/i.test(String(type || "").trim());
  function ymd(v) {
    if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : `${v.getFullYear()}-${two(v.getMonth() + 1)}-${two(v.getDate())}`;
    const t = String(v || "").trim(), a = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), b = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t);
    return a ? `${a[1]}-${a[2]}-${a[3]}` : b ? `${b[3]}-${two(b[2])}-${two(b[1])}` : "";
  }
  var parts = (d) => d.split("-").map(Number);
  var serial = (d) => {
    const [y, m, k] = parts(d);
    return Math.round(Date.UTC(y, m - 1, k) / 864e5);
  };
  var days = (a, b) => serial(b) - serial(a);
  function plusMonths(d, n) {
    const [y, m, k] = parts(d), t = y * 12 + m - 1 + n, Y = Math.floor(t / 12), M = t % 12 + 1, last = new Date(Date.UTC(Y, M, 0)).getUTCDate();
    return `${Y}-${two(M)}-${two(Math.min(k, last))}`;
  }
  function monthsTo(a, b) {
    const [y1, m1] = parts(a), [y2, m2] = parts(b);
    let n = (y2 - y1) * 12 + m2 - m1;
    while (n > 0 && plusMonths(a, n) > b) n--;
    return n;
  }
  function yearPart(a, b) {
    let s = 0;
    for (let y = Number(a.slice(0, 4)); y <= Number(b.slice(0, 4)); y++) {
      const from = a > `${y}-01-01` ? a : `${y}-01-01`, to = b < `${y + 1}-01-01` ? b : `${y + 1}-01-01`;
      if (to > from) s += days(from, to) / (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365);
    }
    return s;
  }
  function termsOf(i) {
    const d = parse(i == null ? void 0 : i.dynamicFields), rd = isRd(i == null ? void 0 : i.investmentType);
    return {
      rd,
      amount: rd ? num(d.monthlyContribution) : num(i == null ? void 0 : i.investedAmount),
      rate: num(d.interestRate),
      start: ymd(d.startDate),
      end: ymd(d.maturityDate),
      paidOut: !rd && d.interestTo === "bank",
      added: rd || d.interestTo === "deposit",
      every: TIMES[d.interestEvery] ? d.interestEvery : "Quarterly",
      atEnd: num(d.maturityAmount),
      eachTyped: num(d.interestEach),
      byHand: d.valueByHand === true
    };
  }
  var missingOf = (t) => [!(t.amount > 0) && "amount", !(t.rate > 0) && "rate", !t.start && "start", !(t.end && t.end > t.start) && "end", !t.paidOut && !t.added && "interest"].filter(Boolean);
  function grow(p, t, from, to) {
    const m = TIMES[t.every], r = t.rate / 100, step = 12 / m;
    if (to <= from) return p;
    if (t.end <= plusMonths(t.start, 6)) return p * (1 + r * yearPart(from, to));
    const k = Math.floor(monthsTo(from, to) / step);
    return p * Math.pow(1 + r / m, k) * (1 + r * yearPart(plusMonths(from, k * step), to));
  }
  var instalments = (t) => Math.max(1, monthsTo(t.start, new Date((serial(t.end) + 3) * 864e5).toISOString().slice(0, 10)));
  function growRd(t, to, n) {
    const whole = to >= t.end ? n : Math.min(n, monthsTo(t.start, to)), part = to >= t.end ? 0 : days(plusMonths(t.start, whole), to) / 30.4375;
    let v = 0;
    for (let k = 0; k < n && plusMonths(t.start, k) <= to; k++) v += t.amount * Math.pow(1 + t.rate / 400, (whole - k + part) / 3);
    return v;
  }
  function depositOn(i, on = /* @__PURE__ */ new Date()) {
    const t = termsOf(i), missing = missingOf(t), day = ymd(on);
    if (missing.length) return { ok: false, t, missing };
    const n = t.rd ? instalments(t) : 0, end = t.end, m = TIMES[t.every], r = t.rate / 100;
    const calcEnd = t.rd ? growRd(t, end, n) : t.paidOut ? t.amount : grow(t.amount, t, t.start, end), all = t.rd ? t.amount * n : t.amount;
    const k = !t.paidOut && t.atEnd > all && calcEnd > all ? (t.atEnd - all) / (calcEnd - all) : 1;
    const put = (d) => {
      if (d < t.start) return 0;
      if (!t.rd) return t.amount;
      let c = 0;
      while (c < n && plusMonths(t.start, c) <= d) c++;
      return t.amount * c;
    };
    const pays = t.paidOut ? Math.floor(monthsTo(t.start, end) / (12 / m)) : 0, each = t.paidOut ? t.eachTyped || t.amount * payRate(t) : 0;
    const paidBy = (d) => {
      let c = 0;
      while (c < pays && plusMonths(t.start, (c + 1) * (12 / m)) <= d) c++;
      return c;
    };
    const valueOn = (x) => {
      const d = x > end ? end : x, p = put(d);
      if (d < t.start) return 0;
      if (t.paidOut) {
        const c = paidBy(d);
        return d >= end ? t.amount : t.amount + t.amount * r * yearPart(plusMonths(t.start, c * (12 / m)), d);
      }
      const v = p + ((t.rd ? growRd(t, d, n) : grow(t.amount, t, t.start, d)) - p) * k;
      return t.rd ? v : Math.min(v, all + (calcEnd - all) * k);
    };
    const tail = t.paidOut ? t.amount * r * yearPart(plusMonths(t.start, pays * (12 / m)), end) : 0, receivedBy = (d) => t.paidOut ? paidBy(d) * each + (d >= end ? tail : 0) : 0;
    const value = valueOn(day), putIn = put(day > end ? end : day), received = receivedBy(day), atEnd = t.paidOut ? t.amount : t.atEnd > all ? t.atEnd : calcEnd, total = atEnd - all + receivedBy(end);
    const years = [];
    for (let y = Number(t.start.slice(0, 4)) - (t.start.slice(5) < "04-01" ? 1 : 0); `${y}-04-01` <= end; y++) {
      const a = `${y}-03-31` < t.start ? t.start : `${y}-03-31`, b = `${y + 1}-03-31` > end ? end : `${y + 1}-03-31`, first = `${y}-03-31` < t.start;
      const v0 = first ? 0 : valueOn(a), v1 = valueOn(b), p0 = first ? 0 : put(a), p1 = put(b), c0 = first ? 0 : receivedBy(a), c1 = receivedBy(b);
      years.push({ fy: y, interest: v1 - v0 - (p1 - p0) + (c1 - c0), put: p1 - p0, value: v1, done: b < day, now: a <= day && day <= b });
    }
    const next = t.paidOut && day < end ? { on: paidBy(day) < pays ? plusMonths(t.start, (paidBy(day) + 1) * (12 / m)) : end, amount: paidBy(day) < pays ? each : tail } : t.rd && day < end && put(day) < all ? { on: plusMonths(t.start, put(day) / t.amount), amount: t.amount } : null;
    return {
      ok: true,
      t,
      value,
      putIn,
      received,
      earned: value - putIn + received,
      atEnd,
      total,
      all,
      each,
      n,
      nPaid: t.rd ? Math.round(putIn / t.amount) : 0,
      years,
      next,
      started: day >= t.start,
      matured: day >= end,
      daysLeft: days(day, end),
      part: Math.min(1, Math.max(0, days(t.start, day) / days(t.start, end))),
      // what 100 becomes in a year when the interest stays in: the figure that compares one deposit with another
      yearly: yearlyOf(t, k, all, atEnd, end, each)
    };
  }
  function payRate(t) {
    const R = t.rate / 1200;
    return t.every === "Monthly" ? t.rate / 400 / ((1 + R) ** 2 + (1 + R) + 1) : t.rate / 100 / TIMES[t.every];
  }
  function yearlyOf(t, k, all, atEnd, end, each) {
    const T = yearPart(t.start, end);
    if (t.paidOut) return Math.pow(1 + each / t.amount, TIMES[t.every]) - 1;
    if (!t.rd) return T >= 1 ? Math.pow(atEnd / all, 1 / T) - 1 : (atEnd / all - 1) / T;
    if (k === 1) return Math.pow(1 + t.rate / 400, 4) - 1;
    let lo = 0, hi = 0.5;
    const n = instalments(t);
    for (let q = 0; q < 60; q++) {
      const mid = (lo + hi) / 2;
      let v = 0;
      for (let j = 0; j < n; j++) v += t.amount * Math.pow(1 + mid, (n - j) / 12);
      if (v > atEnd) hi = mid;
      else lo = mid;
    }
    return lo;
  }
  var worksItself = (i) => isDepositType(i == null ? void 0 : i.investmentType) && isHeld(i) && !termsOf(i).byHand && missingOf(termsOf(i)).length === 0;
  function withDepositsToday(list, now = /* @__PURE__ */ new Date()) {
    if (!Array.isArray(list) || !list.some(worksItself)) return list;
    return list.map((i) => {
      if (!worksItself(i)) return i;
      const d = depositOn(i, now);
      return d.started ? __spreadValues(__spreadProps(__spreadValues({}, i), { currentValue: Math.round(d.value) }), d.t.rd ? { investedAmount: Math.round(d.putIn) } : {}) : i;
    });
  }

  // src/utils/mfMetrics.js
  var MS_PER_YEAR = 365.25 * 864e5;
  function computeXIRR(flows) {
    const cashFlows = (flows || []).filter((cf) => cf.date && Number.isFinite(cf.amount)).sort((a, b) => a.date - b.date);
    if (cashFlows.length < 2) return null;
    if (!cashFlows.some((cf) => cf.amount < 0) || !cashFlows.some((cf) => cf.amount > 0)) return null;
    const d0 = cashFlows[0].date;
    const days2 = cashFlows.map((cf) => (cf.date - d0) / MS_PER_YEAR);
    if (days2[days2.length - 1] < 1 / 365) return null;
    const f = (r) => cashFlows.reduce((s, cf, i) => s + cf.amount / Math.pow(1 + r, days2[i]), 0);
    const df = (r) => cashFlows.reduce((s, cf, i) => s + -days2[i] * cf.amount / Math.pow(1 + r, days2[i] + 1), 0);
    let rate = 0.1;
    for (let i = 0; i < 100; i++) {
      const fVal = f(rate);
      const dfVal = df(rate);
      if (Math.abs(dfVal) < 1e-10) break;
      const newRate = rate - fVal / dfVal;
      if (!Number.isFinite(newRate)) break;
      if (Math.abs(newRate - rate) < 1e-7) return newRate;
      rate = newRate;
      if (rate < -0.99) break;
    }
    if (rate > -0.99 && Math.abs(f(rate)) < 1) return rate;
    let lo = -0.99, hi = 10;
    if (!(f(lo) * f(hi) < 0)) return null;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  }

  // src/utils/payments.js
  var two2 = (n) => String(n).padStart(2, "0");
  var byDate = (a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || 0) - (b.t || 0);
  var readPaid = (dyn) => (Array.isArray(dyn == null ? void 0 : dyn.paid) ? dyn.paid : []).map((p) => ({ d: String((p == null ? void 0 : p[0]) || ""), a: Number(p == null ? void 0 : p[1]) || 0, t: Number(p == null ? void 0 : p[2]) || 0 })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.a).sort(byDate);
  function goingTo(g, now = /* @__PURE__ */ new Date()) {
    if (!(Number(g == null ? void 0 : g.a) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String((g == null ? void 0 : g.next) || ""))) return { paid: [], going: null };
    const every = [1, 3, 12].includes(Number(g.every)) ? Number(g.every) : 1, day = Number(g.day) || Number(g.next.slice(8)), at = (k2) => {
      const n = Number(g.next.slice(0, 4)) * 12 + Number(g.next.slice(5, 7)) - 1 + k2 * every, y = Math.floor(n / 12), m = n % 12 + 1;
      return `${y}-${two2(m)}-${two2(Math.min(day, new Date(y, m, 0).getDate()))}`;
    };
    const today = `${now.getFullYear()}-${two2(now.getMonth() + 1)}-${two2(now.getDate())}`, paid = [];
    let k = 0;
    while (at(k) <= today && k < 720) paid.push({ d: at(k++), a: Number(g.a), t: Number(g.t) || 0 });
    return { paid, going: __spreadValues({ a: Number(g.a), every, day, next: at(k) }, g.t ? { t: g.t } : {}) };
  }
  function addPaid(list, more) {
    const had = new Set(list.map((x) => `${x.d}|${x.t || 0}|${x.a < 0}`));
    return [...list, ...more.filter((x) => !had.has(`${x.d}|${x.t || 0}|${x.a < 0}`))].sort(byDate);
  }
  function paidReturn(list, value, now = /* @__PURE__ */ new Date()) {
    if (!list.length || !(value > 0)) return null;
    const flows = list.map((x) => ({ date: /* @__PURE__ */ new Date(`${x.d}T00:00:00`), amount: -x.a })), first = Math.min(...flows.map((f) => +f.date));
    if ((now - first) / 864e5 < 90) return null;
    const r = computeXIRR([...flows, { date: now, amount: value }]);
    return r != null && Number.isFinite(r) && r > -0.95 && r < 5 ? r : null;
  }

  // src/utils/ppf.js
  var PPF_RATES = [
    ["1986-04", 12],
    ["2000-01", 11],
    ["2001-03", 9.5],
    ["2002-03", 9],
    ["2003-03", 8],
    ["2011-12", 8.6],
    ["2012-04", 8.8],
    ["2013-04", 8.7],
    ["2016-04", 8.1],
    ["2016-10", 8],
    ["2017-04", 7.9],
    ["2017-07", 7.8],
    ["2018-01", 7.6],
    ["2018-10", 8],
    ["2019-07", 7.9],
    ["2020-04", 7.1]
  ];
  var PPF_MAX = 15e4;
  var PPF_MIN = 500;
  var rateOn = (month, own = []) => {
    let r = PPF_RATES[0][1], at = "";
    for (const [from, x] of PPF_RATES) if (from <= month) {
      r = x;
      at = from;
    }
    for (const [from, x] of own) if (from <= month && from >= at) {
      r = x;
      at = from;
    }
    return r;
  };
  var ratesOf = (raw) => (Array.isArray(raw) ? raw : []).map((x) => [String((x == null ? void 0 : x[0]) || ""), Number(x == null ? void 0 : x[1])]).filter(([m, r]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && r > 0 && r <= 20).sort((a, b) => a[0] < b[0] ? -1 : 1);
  var two3 = (n) => String(n).padStart(2, "0");
  var num2 = (v) => Number(v) || 0;
  var ymd2 = (d) => `${d.getFullYear()}-${two3(d.getMonth() + 1)}-${two3(d.getDate())}`;
  function isoDay(v) {
    const t = String(v || "").trim(), m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t), y = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return m ? `${m[3]}-${two3(m[2])}-${two3(m[1])}` : y ? y[0] : "";
  }
  var fyOf = (d) => {
    const [y, m] = d.split("-").map(Number);
    return m >= 4 ? y : y - 1;
  };
  var yearEnd = (fy) => `${fy + 1}-03-31`;
  var maturesOn = (opened) => `${fyOf(opened) + 16}-04-01`;
  var partFrom = (opened) => `${fyOf(opened) + 6}-04-01`;
  var dynOf = (i) => {
    try {
      let d = (i == null ? void 0 : i.dynamicFields) || {};
      if (typeof d === "string") d = JSON.parse(d);
      if (typeof d === "string") d = JSON.parse(d);
      return d && typeof d === "object" ? d : {};
    } catch (e) {
      return {};
    }
  };
  var isPpfType = (type) => /^ppf\b|public provident/i.test(String(type || "").trim());
  function termsOf2(i, now = /* @__PURE__ */ new Date()) {
    const d = dynOf(i), b = d.base, opened = isoDay(d.openedOn), g = goingTo(d.going, now), stop = opened && d.extended !== "with" ? maturesOn(opened) : "9999", base = b && num2(b.v) > 0 && Number.isInteger(Number(b.fy)) ? { fy: Number(b.fy), v: num2(b.v), put: num2(b.put) } : null;
    return {
      opened,
      base,
      paid: addPaid(readPaid(d), g.paid.filter((x) => x.d < stop)).filter((x) => !base || x.d > yearEnd(base.fy)),
      going: g.going && g.going.next < stop ? g.going : null,
      bank: d.bankInterest && typeof d.bankInterest === "object" ? d.bankInterest : {},
      rates: ratesOf(d.rates),
      extended: d.extended === "with" || d.extended === "without" ? d.extended : "",
      monthly: num2(d.monthlyContribution)
    };
  }
  function yearOf(fy, open, rows, until, own) {
    let interest = 0, months = 0, k = 0, bal = open;
    for (let q = 0; q < 12; q++) {
      const y = q < 9 ? fy : fy + 1, m = (q + 3) % 12 + 1, key = `${y}-${two3(m)}`, end = `${key}-${two3(new Date(y, m, 0).getDate())}`;
      while (k < rows.length && rows[k].d <= `${key}-05`) bal += rows[k++].a;
      let low = bal;
      while (k < rows.length && rows[k].d <= end) {
        bal += rows[k++].a;
        low = Math.min(low, bal);
      }
      if (end > until) continue;
      interest += Math.max(0, low) * rateOn(key, own) / 1200;
      months += 1;
    }
    return { interest, months, bal };
  }
  function ppfOn(i, now = /* @__PURE__ */ new Date()) {
    var _a;
    const t = termsOf2(i, now), today = ymd2(now), missing = [...t.opened && t.opened <= today ? [] : ["opened"], ...t.base || t.paid.some((x) => x.d <= today) ? [] : ["money"]];
    if (missing.length) return { ok: false, missing, t };
    const paid = t.paid.filter((x) => x.d <= today), thisFy = fyOf(today), fy0 = fyOf(t.opened), years = [];
    let open = t.base ? t.base.v : 0;
    for (let fy = t.base ? t.base.fy + 1 : Math.min(fy0, fyOf(paid[0].d)); fy <= thisFy; fy++) {
      const rows = paid.filter((x) => fyOf(x.d) === fy), done = yearEnd(fy) <= today, w = yearOf(fy, open, rows, today, t.rates), own = num2(t.bank[fy]);
      const interest = done ? own > 0 ? own : Math.round(w.interest + 4e-8) : w.interest, put2 = rows.reduce((s, x) => s + Math.max(0, x.a), 0), out = rows.reduce((s, x) => s + Math.max(0, -x.a), 0);
      years.push({ fy, open, put: put2, out, interest, worked: Math.round(w.interest + 4e-8), bank: done && own > 0, months: w.months, close: w.bal + (done ? interest : 0), now: !done, over: fy >= 2014 && put2 > PPF_MAX });
      open = w.bal + (done ? interest : 0);
    }
    const last = years[years.length - 1] || null, live = !!(last == null ? void 0 : last.now), soFar = live ? last.interest : 0, book = last ? last.close : t.base.v, value = book + soFar;
    const end = maturesOn(t.opened), part = partFrom(t.opened), matured = end <= today, endFy = fy0 + 16, nextFy = `${thisFy + 1}-04-01`;
    const n = matured ? Math.floor((thisFy - endFy) / 5) + 1 : 0, block = matured ? { n, from: `${endFy + 5 * (n - 1)}-04-01`, to: `${endFy + 5 * n}-04-01` } : null, next = matured ? block.to : end;
    for (const y of years) y.short = !y.now && y.fy >= fy0 && (y.fy < endFy || t.extended === "with") && y.put < PPF_MIN;
    const nowRow = years.find((y) => y.fy === thisFy) || { put: 0, out: 0 }, taken = nowRow.out > 0;
    const closeOf = (fy) => {
      var _a2, _b;
      return t.base && fy === t.base.fy ? t.base.v : (_b = (_a2 = years.find((y) => y.fy === fy && !y.now)) == null ? void 0 : _a2.close) != null ? _b : null;
    };
    let take;
    if (!matured && today < part) take = { amount: 0, from: part, say: "early" };
    else if (matured && !t.extended) take = { amount: Math.floor(book), say: "all" };
    else if (taken) take = { amount: 0, from: nextFy, say: "taken" };
    else if (matured && t.extended === "without") take = { amount: Math.floor(book), say: "any" };
    else if (matured) {
      const at = endFy + 5 * (n - 1) - 1, start = closeOf(at), used = paid.filter((x) => x.a < 0 && x.d >= block.from).reduce((s, x) => s - x.a, 0);
      take = start != null ? { amount: Math.max(0, Math.floor(Math.min(start * 0.6 - used, book))), say: "sixty" } : { amount: null, say: "sixty", needs: at };
    } else {
      const a = closeOf(thisFy - 4), b = closeOf(thisFy - 1);
      take = a != null && b != null ? { amount: Math.floor(Math.min(a, b) / 2), say: "half" } : { amount: null, say: "half", needs: a == null ? thisFy - 4 : thisFy - 1 };
    }
    const lend = thisFy >= fy0 + 2 && thisFy <= fy0 + 5 ? closeOf(thisFy - 2) : null, sum = paid.reduce((s, x) => s + x.a, 0), put = t.base && !(t.base.put > 0) ? null : (((_a = t.base) == null ? void 0 : _a.put) || 0) + sum;
    const lastPut = [...years].reverse().find((y) => !y.now && y.put > 0) || years.find((y) => y.put > 0), each = matured && t.extended !== "with" ? 0 : t.going ? t.going.a * 12 / t.going.every : (lastPut == null ? void 0 : lastPut.put) || t.monthly * 12;
    const earns = (d) => {
      const [, m, k] = d.split("-").map(Number);
      return (12 - (m + 8) % 12 - (k > 5 ? 1 : 0)) / 12;
    };
    const mine = lastPut ? paid.filter((x) => x.a > 0 && fyOf(x.d) === lastPut.fy) : [], weight = mine.length ? mine.reduce((s, x) => s + x.a * earns(x.d), 0) / mine.reduce((s, x) => s + x.a, 0) : 6.5 / 12;
    const rate = rateOn(today.slice(0, 7), t.rates), later = rateOn("9999-12", t.rates), r = later / 100;
    const share = (a, b) => Math.min(1, Math.max(0, (Date.parse(today) - Date.parse(a)) / (Date.parse(b) - Date.parse(a))));
    let atEnd = value;
    if (live) for (let q = last.months; q < 12; q++) atEnd += book * rateOn(`${q < 9 ? thisFy : thisFy + 1}-${two3((q + 3) % 12 + 1)}`, t.rates) / 1200;
    for (let fy = thisFy + 1; fy < fyOf(next); fy++) atEnd = atEnd * (1 + r) + each * (1 + r * weight);
    return {
      ok: true,
      missing: [],
      t,
      value,
      book,
      soFar,
      put,
      earned: put == null ? value - t.base.v - sum : value - put,
      years,
      rate,
      opened: t.opened,
      matures: end,
      partFrom: part,
      matured,
      block,
      next,
      daysLeft: Math.round((Date.parse(next) - Date.parse(today)) / 864e5),
      part: share(matured ? block.from : t.opened, next),
      // the form to go on with deposits is taken for one year after it matures
      formBy: matured && !t.extended && thisFy === endFy ? yearEnd(endFy) : "",
      thisYear: { fy: thisFy, put: nowRow.put, left: Math.max(0, PPF_MAX - nowRow.put), min: nowRow.put >= PPF_MIN, closed: matured && t.extended !== "with" },
      take,
      loan: lend != null ? Math.floor(lend / 4) : 0,
      ahead: { each, atEnd: Math.round(atEnd), rate: later },
      xirr: paidReturn(t.base ? [{ d: yearEnd(t.base.fy), a: t.base.v }, ...paid] : paid, value, now),
      since: t.base ? yearEnd(t.base.fy) : ""
    };
  }
  var worksItself2 = (i) => isPpfType(i == null ? void 0 : i.investmentType) && (!i.status || i.status === "Active");
  function withPpfToday(list, now = /* @__PURE__ */ new Date()) {
    if (!Array.isArray(list) || !list.some(worksItself2)) return list;
    return list.map((i) => {
      const p = worksItself2(i) ? ppfOn(i, now) : null;
      if (!(p == null ? void 0 : p.ok)) return i;
      const d = __spreadProps(__spreadValues({}, dynOf(i)), { maturityDate: p.next });
      return __spreadProps(__spreadValues(__spreadProps(__spreadValues({}, i), { currentValue: Math.round(p.value) }), p.put > 0 ? { investedAmount: Math.round(p.put) } : {}), { dynamicFields: typeof i.dynamicFields === "string" ? JSON.stringify(d) : d });
    });
  }

  // src/server/deposits.js
  var withDepositsToday2 = (list, now = /* @__PURE__ */ new Date()) => withPpfToday(withDepositsToday(list, now), now);
  return __toCommonJS(deposits_exports);
})();
  return (cfDeposits_.m = CFDeposits);
}

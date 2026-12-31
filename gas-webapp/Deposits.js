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
    withDepositsToday: () => withDepositsToday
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
  return __toCommonJS(deposits_exports);
})();
  return (cfDeposits_.m = CFDeposits);
}

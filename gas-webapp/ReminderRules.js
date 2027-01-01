// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/reminders.js.
// The app's own dates to remind of, and how many emails each gets: ActionEmail.js uses them.
function cfReminders_() {
  if (cfReminders_.m) return cfReminders_.m;
var CFReminders = (() => {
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

  // src/server/reminders.js
  var reminders_exports = {};
  __export(reminders_exports, {
    forMail: () => forMail2,
    mailStage: () => mailStage
  });

  // src/utils/moneyLent.js
  var DAY = 864e5;
  var num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var isLent = (i) => /^money lent$/i.test(String((i == null ? void 0 : i.investmentType) || "").trim());
  function toDay(v) {
    if (!v) return null;
    if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  var dayText = (d) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "";
  function addMonths(d, n) {
    const y = d.getFullYear(), m = d.getMonth() + n;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(d.getDate(), last));
  }
  function monthsBetween(a, b) {
    if (!a || !b || b <= a) return 0;
    let whole = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (addMonths(a, whole) > b) whole -= 1;
    const rest = Math.round((b - addMonths(a, whole)) / DAY);
    return whole + rest / 30;
  }
  var daysBetween = (a, b) => a && b && b > a ? Math.round((b - a) / DAY) : 0;
  function lentDyn(i) {
    let d = (i == null ? void 0 : i.dynamicFields) || {};
    try {
      if (typeof d === "string") d = JSON.parse(d);
      if (typeof d === "string") d = JSON.parse(d);
    } catch (e) {
      d = {};
    }
    d = d && typeof d === "object" ? d : {};
    const received = (Array.isArray(d.received) ? d.received : []).map((p) => ({ date: dayText(toDay(p == null ? void 0 : p.date)), amount: num(p == null ? void 0 : p.amount) })).filter((p) => p.date && p.amount > 0);
    return __spreadProps(__spreadValues({}, d), {
      rateKind: ["year", "month"].includes(d.rateKind) ? d.rateKind : "none",
      rate: num(d.rate),
      backKind: ["once", "monthly"].includes(d.backKind) ? d.backKind : "open",
      monthly: num(d.monthly),
      received
    });
  }
  var yearRate = (kind, rate) => kind === "month" ? num(rate) * 12 : kind === "year" ? num(rate) : 0;
  function lentNow(i, now = /* @__PURE__ */ new Date()) {
    const d = lentDyn(i), today = toDay(now);
    const given = Math.max(0, num(i == null ? void 0 : i.investedAmount));
    const givenOn = toDay(d.givenOn);
    const r = yearRate(d.rateKind, d.rate) / 100;
    const grow = (p, a, b) => !givenOn || !(r > 0) ? 0 : d.rateKind === "month" ? p * (r / 12) * monthsBetween(a, b) : p * r * (daysBetween(a, b) / 365);
    const pays = d.received.map((p) => ({ date: toDay(p.date), amount: p.amount })).filter((p) => p.date <= today).sort((a, b) => a.date - b.date);
    let left = given, due = 0, earned = 0, at = givenOn || today;
    for (const p of pays) {
      const upTo = p.date > at ? p.date : at;
      const add2 = grow(left, at, upTo);
      due += add2;
      earned += add2;
      at = upTo;
      const toInterest = Math.min(p.amount, due);
      due -= toInterest;
      left = Math.max(0, left - (p.amount - toInterest));
    }
    const add = grow(left, at, today > at ? today : at);
    due += add;
    earned += add;
    const received = pays.reduce((t, p) => t + p.amount, 0);
    const status = String((i == null ? void 0 : i.status) || "Active");
    const closed = status === "Repaid" || status === "Written off" ? status : "";
    const owed = closed ? 0 : Math.max(0, Math.round(left + due));
    let next = null, missed = 0;
    if (!closed && owed > 0) {
      if (d.backKind === "once") next = toDay(d.dueDate);
      else if (d.backKind === "monthly" && d.monthly > 0) {
        const first = toDay(d.firstDue) || (givenOn ? addMonths(givenOn, 1) : null);
        if (first) {
          const paidFor = Math.floor((received + 0.5) / d.monthly);
          next = addMonths(first, paidFor);
          let k = paidFor;
          while (k < paidFor + 600 && addMonths(first, k) < today) {
            missed += 1;
            k += 1;
          }
        }
      }
    }
    const late = next && next < today ? daysBetween(next, today) : 0;
    const ahead = next && next >= today ? daysBetween(today, next) : null;
    return {
      given,
      givenOn,
      rate: yearRate(d.rateKind, d.rate),
      rateKind: d.rateKind,
      interest: Math.round(earned),
      interestDue: Math.round(due),
      left: Math.round(left),
      received,
      owed,
      closed,
      plan: d.backKind,
      due: next,
      late,
      soon: ahead != null && ahead <= 7,
      inDays: ahead,
      monthly: d.monthly,
      missed,
      dyn: d
    };
  }
  var isFamilyLoan = (l) => /^from family or friend$/i.test(String((l == null ? void 0 : l.liabilityType) || "").trim());
  var loanLabel = (l) => isFamilyLoan(l) ? `Loan from ${String((l == null ? void 0 : l.lenderName) || "").trim() || "family"}` : (l == null ? void 0 : l.liabilityType) || "Loan";
  var asLent = (l) => {
    const d = lentDyn(l);
    return { investedAmount: Number(d.amount) || 0, status: (l == null ? void 0 : l.status) === "Closed" || (l == null ? void 0 : l.status) === "Inactive" ? "Repaid" : "Active", dynamicFields: d };
  };
  var loanNow = (l, now = /* @__PURE__ */ new Date()) => lentNow(asLent(l), now);

  // src/data/insuranceEmergency.js
  var fromOffice = (policy) => String((policy && policy.dynamicFields || {}).employer || "") === "yes";
  var isHealth = (type) => ["health", "health insurance"].includes(String(type || "").toLowerCase());
  var isLife = (type) => ["term life", "life insurance", "term"].includes(String(type || "").toLowerCase());

  // src/utils/insurance.js
  var DAY2 = 864e5;
  var num2 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  function dynOf(p) {
    let d = p == null ? void 0 : p.dynamicFields;
    try {
      if (typeof d === "string") d = JSON.parse(d || "{}");
    } catch (e) {
      d = {};
    }
    return d && typeof d === "object" ? d : {};
  }
  var MONTHS = { Monthly: 1, Quarterly: 3, "Half-Yearly": 6, "Half Yearly": 6, "One time": 0 };
  var premiumMonths = (p) => {
    var _a;
    return (_a = MONTHS[p == null ? void 0 : p.premiumFrequency]) != null ? _a : 12;
  };
  function payTerm(p) {
    const x = dynOf(p), years = num2(x.payYears), from = toDay(x.startDate), m = premiumMonths(p);
    if (!isLife(p == null ? void 0 : p.policyType) || !(years > 0) || !from || !m) return null;
    const end = addMonths(from, years * 12);
    return { years, last: addMonths(from, years * 12 - m), over: new Date(end.getFullYear(), end.getMonth(), end.getDate() - 12) };
  }
  function premiumsLeft(p, now = /* @__PURE__ */ new Date()) {
    var _a;
    const t = payTerm(p), next = (_a = dueOf(p, now)) == null ? void 0 : _a.date;
    if (!t) return null;
    if (!next) return 0;
    let n = 0;
    while (addMonths(next, n * premiumMonths(p)) < t.over) n++;
    return n;
  }
  var noticeOf = (p) => {
    const m = isLife(p == null ? void 0 : p.policyType) ? premiumMonths(p) : 12;
    return m === 1 ? 3 : m === 3 ? 15 : isHealth(p == null ? void 0 : p.policyType) ? 45 : 30;
  };
  function dueOf(p, now = /* @__PURE__ */ new Date()) {
    var _a;
    const x = dynOf(p), life = isLife(p == null ? void 0 : p.policyType), today = toDay(now), ends = life ? toDay(x.maturityDate) : null, months = life ? premiumMonths(p) : 12, first = toDay(x.renewalDate);
    if (!first || !months) return null;
    const once = /travel/i.test((p == null ? void 0 : p.policyType) || ""), rolls = months === 1, notice = noticeOf(p);
    let date = first;
    for (let k = 1; !once; k++) {
      const next = addMonths(first, k * months);
      if (rolls ? date >= today : Math.round((next - today) / DAY2) > notice) break;
      date = next;
    }
    if (ends && date >= ends || date >= ((_a = payTerm(p)) == null ? void 0 : _a.over)) return null;
    return { date, days: Math.round((date - today) / DAY2), months, late: date < today && !once, once, rolls };
  }
  function endOf(p, now = /* @__PURE__ */ new Date()) {
    const d = isLife(p == null ? void 0 : p.policyType) ? toDay(dynOf(p).maturityDate) : null;
    return d && { date: d, days: Math.round((d - toDay(now)) / DAY2) };
  }

  // src/utils/autoReminders.js
  var DAY3 = 864e5;
  var num3 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var txt = (v) => String(v != null ? v : "").trim();
  function dynOf2(x) {
    let d = x == null ? void 0 : x.dynamicFields;
    try {
      if (typeof d === "string") d = JSON.parse(d || "{}");
      if (typeof d === "string") d = JSON.parse(d);
    } catch (e) {
      d = {};
    }
    return d && typeof d === "object" ? d : {};
  }
  var live = (x) => !(x == null ? void 0 : x.status) || x.status === "Active";
  function nextMonthly(day, today) {
    const at = (y, m) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
    const t = at(today.getFullYear(), today.getMonth());
    return t >= today ? t : at(today.getFullYear(), today.getMonth() + 1);
  }
  var isPPF = (i) => /^ppf\b|public provident/i.test(txt(i == null ? void 0 : i.investmentType));
  var hasMaturity = (type) => /fixed deposit|^fd\b|recurring|^rd\b|bond|debenture|\bncd\b|^sgb\b|^nsc\b|^kvp\b|kisan vikas|national savings|time deposit|post office|^scss\b|senior citizen|sukanya|^ssy\b/i.test(txt(type));
  function ppfMaturity(openedOn) {
    const d = toDay(openedOn);
    return d ? new Date(d.getFullYear() + (d.getMonth() >= 3 ? 1 : 0) + 15, 3, 1) : null;
  }
  function maturityOf(i, today = toDay(/* @__PURE__ */ new Date())) {
    const d = dynOf2(i);
    if (isPPF(i)) {
      let at2 = toDay(d.maturityDate) || ppfMaturity(d.openedOn), block = false;
      if (!at2) return null;
      while (at2 < today) {
        at2 = addMonths(at2, 60);
        block = true;
      }
      return { date: at2, block };
    }
    const at = hasMaturity(i == null ? void 0 : i.investmentType) ? toDay(d.maturityDate) : null;
    return at && { date: at, block: false };
  }
  var ORD = (n) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
  var EVERY = { 0: "once", 1: "every month", 3: "every 3 months", 6: "every 6 months", 12: "every year" };
  var dayOfMonth = (n) => `${ORD(n)} of every month`;
  var POLICY = {
    Health: "Health insurance renewal",
    Motor: "Motor insurance renewal",
    "Home Insurance": "Home insurance renewal",
    Travel: "Travel insurance ends",
    "Personal Accident": "Accident cover renewal",
    "Term Life": "Term insurance premium",
    "Life Insurance": "Life insurance premium"
  };
  var isLife2 = (p) => /life/i.test(txt(p == null ? void 0 : p.policyType));
  var isTerm = (p) => /term/i.test(txt(p == null ? void 0 : p.policyType));
  function sipDay(txns, today) {
    const from = addMonths(today, -13), n = {};
    for (const t of txns) {
      const d = toDay(t.date);
      if (d && d >= from && d <= today) n[d.getDate()] = (n[d.getDate()] || 0) + 1;
    }
    const best = Object.entries(n).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return best ? Number(best[0]) : 0;
  }
  var cleanFund = (s) => txt(s).replace(/\s*[-–(].*$/, "").replace(/\s+(direct|regular)\b.*$/i, "");
  var SAME = { "Loan EMI": "emi", "Insurance Renewal": "premium", "FD Maturity": "maturity", "SIP Due Date": "sip" };
  var LATE_DAYS = [3, 10, 17, 24];
  var ALL = ["n", "w", "e", "d", "l1", "l2", "l3", "l4"];
  var QUARTER = ALL.slice(0, 6);
  var MONTH = ["n", "e", "l1"];
  function mailStage({ days, notice = 7, stages = ALL }) {
    const late = LATE_DAYS.filter((n) => -days >= n).length;
    const now = days > notice ? "" : days === 1 && stages.includes("e") ? "e" : days > 7 ? "n" : days > 0 ? notice > 7 ? "w" : "n" : !late ? "d" : -days < LATE_DAYS[LATE_DAYS.length - 1] + 7 ? `l${late}` : "";
    return stages.includes(now) ? now : "";
  }
  function nextStage(r) {
    const now = mailStage(r);
    for (let k = 1; k <= 3; k++) {
      const s = mailStage(__spreadProps(__spreadValues({}, r), { days: r.days - k }));
      if (s && s !== now) return ["e", "d", "l1"].includes(s) ? "" : s;
    }
    return "";
  }
  var inMail = (r) => r.mail && r.days <= r.notice + 3 && r.days > -31 && (r.days >= 0 || !r.rolls);
  function autoReminders(d, now = /* @__PURE__ */ new Date()) {
    var _a, _b;
    const today = toDay(now), out = [];
    const mailOf = readMail(d.settings);
    const add = (r) => out.push(__spreadProps(__spreadValues({
      sub: "",
      who: "",
      whoName: "",
      amount: 0,
      every: 0,
      flow: "out",
      when: EVERY[r.every || 0],
      stages: r.rolls ? ["n"] : r.every === 1 ? MONTH : ALL
    }, r), {
      days: Math.round((r.date - today) / DAY3),
      mail: mailOf[r.id] != null ? !!mailOf[r.id] : r.kind !== "sip"
    }));
    const each = (list, fn) => {
      for (const x of list || []) {
        try {
          fn(x);
        } catch (e) {
        }
      }
    };
    each(d.liabilityList, (l) => {
      if (!live(l) || !(num3(l.outstandingBalance) > 0)) return;
      const who = { ref: l, who: txt(l.familyMemberId), whoName: txt(l.familyMemberName), to: `/accounts/loans?edit=${l.liabilityId}` };
      if (isFamilyLoan(l)) {
        const s = loanNow(l, today);
        if (s.due && s.owed > 0) add(__spreadValues({
          id: `owe:${l.liabilityId}`,
          kind: "owe",
          title: `Pay ${txt(l.lenderName) || "family"} back`,
          sub: txt(s.dyn.relation),
          date: s.due,
          amount: Math.round(s.plan === "monthly" && s.monthly > 0 ? Math.min(s.monthly, s.owed) : s.owed),
          every: s.plan === "monthly" ? 1 : 0,
          notice: 7,
          own: true,
          key: `flend:${l.liabilityId}:${dayText(s.due)}`
        }, who));
        return;
      }
      const day = Math.round(num3(dynOf2(l).emiDay));
      if (!(num3(l.emiAmount) > 0) || !(day >= 1 && day <= 31)) return;
      const date = nextMonthly(day, today);
      add(__spreadValues({ id: `emi:${l.liabilityId}`, kind: "emi", title: `${loanLabel(l)} EMI`, sub: txt(l.lenderName), date, amount: num3(l.emiAmount), every: 1, when: dayOfMonth(day), day, notice: 3, rolls: true }, who));
    });
    each(d.insurancePolicies, (p) => {
      var _a2;
      if (!live(p) || fromOffice(p)) return;
      const due = dueOf(p, now), end = endOf(p, now), life = isLife2(p);
      const who = { ref: p, who: txt(p.memberId), whoName: txt(p.insuredMember), sub: [txt(p.company), txt(p.policyName), due && premiumsLeft(p, now) === 1 && "the last premium"].filter(Boolean).join(" · "), to: `/accounts/insurance?edit=${p.policyId}` };
      if (due && !(due.once && due.days < 0)) add(__spreadValues(__spreadValues({
        id: `prem:${p.policyId}`,
        kind: "premium",
        life,
        title: POLICY[p.policyType] || "Insurance renewal",
        date: due.date,
        amount: num3(p.premium),
        every: due.once ? 0 : due.months,
        notice: noticeOf(p),
        rolls: due.rolls,
        until: ((_a2 = payTerm(p)) == null ? void 0 : _a2.over) || (end == null ? void 0 : end.date),
        key: `ins:${p.policyId}:${dayText(due.date)}`
      }, due.once ? { stages: ["w", "e"] } : due.months === 3 ? { stages: QUARTER } : {}), who));
      if (end) add(__spreadValues({ id: `end:${p.policyId}`, kind: "end", title: isTerm(p) ? "Term cover ends" : "Life policy matures", date: end.date, flow: isTerm(p) ? "" : "in", amount: isTerm(p) ? 0 : num3(p.sumAssured), notice: 30 }, who));
    });
    each(d.otherInvList, (i) => {
      if (!live(i)) return;
      const who = { ref: i, who: txt(i.familyMemberId), whoName: txt(i.familyMemberName), to: `/investments/${isLent(i) ? "lent" : isPPF(i) ? "ppf" : /bond|debenture|\bncd\b/i.test(txt(i.investmentType)) ? "bonds" : /fixed deposit|^fd\b|recurring|^rd\b/i.test(txt(i.investmentType)) ? "deposits" : "more"}?p=${i.investmentId}` };
      if (isLent(i)) {
        const s = lentNow(i, today);
        if (s.due && s.owed > 0) add(__spreadValues({
          id: `lent:${i.investmentId}`,
          kind: "lent",
          title: `${txt(i.investmentName) || "Money lent"} to pay back`,
          sub: txt(s.dyn.relation),
          date: s.due,
          flow: "in",
          amount: Math.round(s.plan === "monthly" && s.monthly > 0 ? Math.min(s.monthly, s.owed) : s.owed),
          every: s.plan === "monthly" ? 1 : 0,
          notice: 7,
          own: true
        }, who));
        return;
      }
      const m = maturityOf(i, today);
      if (!m) return;
      const name = txt(i.investmentName) || txt(i.investmentType);
      add(__spreadValues({
        id: `mat:${i.investmentId}`,
        kind: "maturity",
        title: m.block ? `${name}: 5-year block ends` : `${name} matures`,
        sub: name.toLowerCase().includes(txt(i.investmentType).toLowerCase()) ? "" : txt(i.investmentType),
        date: m.date,
        flow: "in",
        amount: num3(i.currentValue),
        notice: 30,
        key: `mat:${i.investmentId}:${dayText(m.date)}`
      }, who));
    });
    const tax = readTax(d.settings);
    if (tax.gain >= 2e4 && tax.to && toDay(tax.to) >= today) add({ id: "tax", kind: "tax", title: "This year’s tax-free gain ends", sub: "sell by then and buy the same back", date: toDay(tax.to), when: "every year", notice: 21, stages: ["n", "w"], rolls: true, flow: "", key: `tax:${tax.to}`, to: "/tax-harvesting" });
    const owner = Object.fromEntries((d.mfPortfolios || []).map((p) => [p.portfolioId, p])), byKey = {};
    for (const h of d.mfHoldings || []) if (num3(h.ongoingSIP) > 0) byKey[`${h.portfolioId}|${h.schemeCode || h.fundCode}`] = { h, t: [] };
    for (const t of d.mfTransactions || []) {
      const g = byKey[`${t.portfolioId}|${t.schemeCode || t.fundCode}`];
      if (g && /SIP/i.test(txt(t.transactionType)) && txt(t.type).toUpperCase() !== "SELL") g.t.push(t);
    }
    const sips = {};
    for (const { h, t } of Object.values(byKey)) {
      const day = sipDay(t, today), p = owner[h.portfolioId];
      if (!day || p && p.status === "Inactive") continue;
      const k = `${txt(p == null ? void 0 : p.ownerId)}:${day}`, g = sips[k] || (sips[k] = { day, p, amount: 0, names: /* @__PURE__ */ new Set() });
      g.amount += num3(h.ongoingSIP);
      g.names.add(cleanFund(h.schemeName || h.fundName));
    }
    for (const [k, g] of Object.entries(sips)) {
      const names = [...g.names];
      add({
        id: `sip:${k}`,
        kind: "sip",
        title: names.length === 1 ? `SIP: ${names[0]}` : `${names.length} SIPs`,
        sub: names.length > 1 ? `${names[0]} and ${names.length - 1} more` : "",
        who: txt((_a = g.p) == null ? void 0 : _a.ownerId),
        whoName: txt((_b = g.p) == null ? void 0 : _b.ownerName),
        date: nextMonthly(g.day, today),
        amount: Math.round(g.amount),
        every: 1,
        when: dayOfMonth(g.day),
        day: g.day,
        notice: 2,
        rolls: true,
        to: "/investments/mutual-funds?tab=funds"
      });
    }
    const typed = (d.reminderList || []).filter((r) => SAME[r.reminderType] && r.isActive !== false && r.status !== "Completed").map((r) => `${SAME[r.reminderType]}|${dayText(ownDay(r, now))}`);
    return out.filter((r) => !typed.includes(`${r.kind}|${dayText(r.date)}`)).map((r) => __spreadValues({ key: `${r.id}:${dayText(r.date)}` }, r)).sort((a, b) => a.date - b.date || b.amount - a.amount);
  }
  var FREQ = { Monthly: 1, Quarterly: 3, "Half-Yearly": 6, Yearly: 12 };
  var STEP = { Daily: 1, Weekly: 7 };
  var ownNotice = (r) => r.advanceNoticeDays === 0 || r.advanceNoticeDays === "0" ? 0 : num3(r.advanceNoticeDays) || 7;
  var ownAt = (r, k) => {
    const d = toDay(r.dueDate), n = STEP[r.frequency];
    return n ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + k * n) : addMonths(d, k * FREQ[r.frequency]);
  };
  function ownDay(r, now = /* @__PURE__ */ new Date()) {
    const first = toDay(r == null ? void 0 : r.dueDate), today = toDay(now), end = toDay(r == null ? void 0 : r.recurrenceEndDate);
    if (!first) return null;
    if (!FREQ[r.frequency] && !STEP[r.frequency]) return first;
    let date = first;
    for (let k = 1; ; k++) {
      const next = ownAt(r, k);
      if (STEP[r.frequency] ? date >= today : Math.round((next - today) / DAY3) > ownNotice(r)) break;
      if (end && next > end) return STEP[r.frequency] ? null : date;
      date = next;
    }
    return date;
  }
  var OWN_STAGES = { Daily: [], Weekly: ["d"], Monthly: MONTH, Quarterly: QUARTER };
  function ownReminders(list, now = /* @__PURE__ */ new Date(), settings) {
    const today = toDay(now), mailOf = readMail(settings), out = [];
    for (const r of list || []) {
      try {
        const date = r.isActive !== false && !["Completed", "Cancelled"].includes(r.status) ? ownDay(r, now) : null;
        if (!date) continue;
        const every = FREQ[r.frequency] || 0, id = `own:${r.reminderId}`;
        out.push({
          id,
          kind: "own",
          title: txt(r.title),
          sub: txt(r.description) || (r.reminderType === "Custom" ? "" : txt(r.reminderType)),
          who: txt(r.familyMemberId),
          whoName: txt(r.familyMemberName || r.familyMember),
          date,
          days: Math.round((date - today) / DAY3),
          every,
          when: STEP[r.frequency] ? `every ${STEP[r.frequency] === 1 ? "day" : "week"}` : EVERY[every],
          amount: 0,
          flow: "",
          notice: ownNotice(r),
          stages: r.frequency === "Monthly" && !ownNotice(r) ? ["d", "l1"] : OWN_STAGES[r.frequency] || ALL,
          mail: mailOf[id] != null ? !!mailOf[id] : true,
          to: "/reminders",
          key: `rem:${r.reminderId}:${dayText(date)}`,
          ref: r
        });
      } catch (e) {
      }
    }
    return out;
  }
  var allReminders = (d, now = /* @__PURE__ */ new Date()) => [...autoReminders(d, now), ...ownReminders(d.reminderList, now, d.settings)].sort((a, b) => a.date - b.date || b.amount - a.amount);
  var forMail = (d, now = /* @__PURE__ */ new Date()) => allReminders(d, now).filter(inMail).map((r) => __spreadProps(__spreadValues({}, r), { stage: mailStage(r), next: nextStage(r) })).filter((r) => r.days <= r.notice || r.next);
  var TAX_KEY = "TaxLeft";
  function readTax(settings) {
    try {
      const t = JSON.parse((settings == null ? void 0 : settings[TAX_KEY]) || "{}");
      return t && typeof t === "object" ? t : {};
    } catch (e) {
      return {};
    }
  }
  var MAIL_KEY = "ReminderMail";
  function readMail(settings) {
    try {
      const m = JSON.parse((settings == null ? void 0 : settings[MAIL_KEY]) || "{}");
      return m && typeof m === "object" ? m : {};
    } catch (e) {
      return {};
    }
  }

  // src/server/reminders.js
  var LATE = {
    premium: (r) => r.life ? "A late premium can end the cover. Paid already? Tap Paid in Reminders." : "Without a renewal there is no cover. Renewed already? Tap Renewed in Reminders.",
    maturity: () => "Where did the money go? Say it in the app, so your net worth stays right.",
    end: (r) => r.flow === "in" ? "Ask the insurer for the money, then close the policy in the app." : "Close the policy in the app, or add the new one.",
    lent: () => "Money received? Add it in the app.",
    owe: () => "Paid already? Add the payment in the app.",
    own: () => "Done already? Tap Done in Reminders."
  };
  var forMail2 = (d, now) => forMail(d, now).map((r) => {
    var _a, _b, _c;
    return {
      title: r.title,
      sub: r.kind === "own" ? "your reminder" : [r.sub, r.kind === "emi" ? "keep it in the bank account" : ""].filter(Boolean).join(" · "),
      member: r.whoName,
      date: r.date,
      days: r.days,
      amount: r.amount,
      key: r.key,
      stage: r.stage,
      next: r.next,
      say: r.days < 0 ? ((_a = LATE[r.kind]) == null ? void 0 : _a.call(LATE, r)) || "" : "",
      last: r.rolls ? "" : [...r.stages].pop() || "",
      kind: r.kind,
      life: !!r.life,
      flow: r.flow || "",
      ask: r.rolls ? "" : r.kind === "premium" ? r.life ? "paid" : "renewed" : r.kind === "own" ? "done" : "",
      by: String((r.kind === "premium" ? (_b = r.ref) == null ? void 0 : _b.company : r.kind === "emi" ? (_c = r.ref) == null ? void 0 : _c.lenderName : "") || "").trim()
    };
  });
  return __toCommonJS(reminders_exports);
})();
  return (cfReminders_.m = CFReminders);
}

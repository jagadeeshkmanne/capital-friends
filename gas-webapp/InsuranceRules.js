// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/insurance.js.
// The app's own rules for insurance dates and top-ups: EmailTemplate.js uses them.
function cfInsurance_() {
  if (cfInsurance_.m) return cfInsurance_.m;
var CFInsurance = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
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

  // src/server/insurance.js
  var insurance_exports = {};
  __export(insurance_exports, {
    deductibleOf: () => deductibleOf,
    dueOf: () => dueOf,
    endOf: () => endOf,
    isLife: () => isLife,
    kindWord: () => kindWord
  });

  // src/utils/moneyLent.js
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
  function addMonths(d, n) {
    const y = d.getFullYear(), m = d.getMonth() + n;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(d.getDate(), last));
  }

  // src/data/insuranceEmergency.js
  var isHealth = (type) => ["health", "health insurance"].includes(String(type || "").toLowerCase());
  var isLife = (type) => ["term life", "life insurance", "term"].includes(String(type || "").toLowerCase());

  // src/utils/insurance.js
  var DAY = 864e5;
  var num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  function dynOf(p) {
    let d = p == null ? void 0 : p.dynamicFields;
    try {
      if (typeof d === "string") d = JSON.parse(d || "{}");
    } catch (e) {
      d = {};
    }
    return d && typeof d === "object" ? d : {};
  }
  var HEALTH_KINDS = { base: ["Base policy", "Pays first"], topup: ["Top-up", "Pays above its deductible, each hospital bill on its own"], super: ["Super top-up", "Pays above its deductible, all bills of the year added up"] };
  var healthKind = (p) => ["topup", "super"].includes(dynOf(p).healthKind) ? dynOf(p).healthKind : "base";
  var deductibleOf = (p) => healthKind(p) === "base" ? 0 : num(dynOf(p).deductible);
  var MONTHS = { Monthly: 1, Quarterly: 3, "Half-Yearly": 6, "Half Yearly": 6, "One time": 0 };
  var premiumMonths = (p) => {
    var _a;
    return (_a = MONTHS[p == null ? void 0 : p.premiumFrequency]) != null ? _a : 12;
  };
  function payTerm(p) {
    const x = dynOf(p), years = num(x.payYears), from = toDay(x.startDate), m = premiumMonths(p);
    if (!isLife(p == null ? void 0 : p.policyType) || !(years > 0) || !from || !m) return null;
    const end = addMonths(from, years * 12);
    return { years, last: addMonths(from, years * 12 - m), over: new Date(end.getFullYear(), end.getMonth(), end.getDate() - 12) };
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
      if (rolls ? date >= today : Math.round((next - today) / DAY) > notice) break;
      date = next;
    }
    if (ends && date >= ends || date >= ((_a = payTerm(p)) == null ? void 0 : _a.over)) return null;
    return { date, days: Math.round((date - today) / DAY), months, late: date < today && !once, once, rolls };
  }
  function endOf(p, now = /* @__PURE__ */ new Date()) {
    const d = isLife(p == null ? void 0 : p.policyType) ? toDay(dynOf(p).maturityDate) : null;
    return d && { date: d, days: Math.round((d - toDay(now)) / DAY) };
  }

  // src/server/insurance.js
  var kindWord = (p) => isHealth(p == null ? void 0 : p.policyType) && healthKind(p) !== "base" ? HEALTH_KINDS[healthKind(p)][0] : "";
  return __toCommonJS(insurance_exports);
})();
  return (cfInsurance_.m = CFInsurance);
}

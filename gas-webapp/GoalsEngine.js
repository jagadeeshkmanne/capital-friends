// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/goalsForEmail.js.
// The app's own goals code, for the family email: cfGoalsEngine_().forEmail(data) (EmailReports.js).
function cfGoalsEngine_() {
  if (cfGoalsEngine_.m) return cfGoalsEngine_.m;
var CFGoals = (() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj2, key, value) => key in obj2 ? __defProp(obj2, key, { enumerable: true, configurable: true, writable: true, value }) : obj2[key] = value;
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

  // src/server/goalsForEmail.js
  var goalsForEmail_exports = {};
  __export(goalsForEmail_exports, {
    forEmail: () => forEmail,
    lending: () => lending,
    safety: () => safety
  });

  // src/data/glidePath.js
  var GLIDE_PATH = [
    { maxYears: 1, equity: 10, label: "Short-term" },
    { maxYears: 3, equity: 30, label: "Short-term" },
    { maxYears: 5, equity: 50, label: "Medium-term" },
    { maxYears: 7, equity: 65, label: "Medium-term" },
    { maxYears: 10, equity: 75, label: "Long-term" },
    { maxYears: Infinity, equity: 85, label: "Long-term" }
  ];
  function getRecommendedAllocation(goalType, yearsLeft) {
    if (goalType === "Emergency Fund") return { equity: 0, debt: 100, label: "Safety" };
    if (goalType === "Retirement") {
      const y = Math.max(0, Number(yearsLeft) || 0);
      const equity = y <= 5 ? 75 : y >= 10 ? 85 : Math.round(75 + 2 * (y - 5));
      return { equity, debt: 100 - equity, label: y <= 5 ? "Retirement buckets" : "Long-term" };
    }
    const step2 = GLIDE_PATH.find((s) => yearsLeft <= s.maxYears);
    return { equity: step2.equity, debt: 100 - step2.equity, label: step2.label };
  }
  var BUCKET_BUILD_YEARS = 5;
  function followsBucketPlan(goalType, yearsLeft) {
    return goalType === "Retirement" && Number(yearsLeft) <= BUCKET_BUILD_YEARS;
  }
  function payParts(goal, amount = Number(goal == null ? void 0 : goal.targetAmount) || 0) {
    const n = Math.max(1, Math.round(Number(goal == null ? void 0 : goal.payYears) || 1));
    if (n === 1 || (goal == null ? void 0 : goal.goalType) === "Retirement" || (goal == null ? void 0 : goal.goalType) === "Emergency Fund") return [amount];
    const i = Math.max(0, Number(goal == null ? void 0 : goal.expectedInflation) || 0);
    return Array.from({ length: n }, (_, k) => amount / n * Math.pow(1 + i, k));
  }
  function getGoalAllocation(goal, yearsLeft) {
    const type = goal == null ? void 0 : goal.goalType;
    const n = Math.max(1, Math.round(Number(goal == null ? void 0 : goal.payYears) || 1));
    if (n === 1 || type === "Retirement" || type === "Emergency Fund") return getRecommendedAllocation(type, yearsLeft);
    const y = Number(yearsLeft) || 0;
    const r = Number(goal == null ? void 0 : goal.expectedCAGR) > 0 ? Number(goal.expectedCAGR) : 0.12;
    const i = Math.max(0, Number(goal == null ? void 0 : goal.expectedInflation) || 0);
    let w = 0, eq = 0;
    const parts = [];
    for (let k = 0; k < n; k++) {
      const yk = y + k;
      const e = yk > 0 ? getRecommendedAllocation(type, yk).equity : 0;
      const wk = Math.pow(1 + i, k) / Math.pow(1 + r, Math.max(0, yk));
      parts.push({ part: k + 1, yearsLeft: yk, equity: e, weight: wk });
      w += wk;
      eq += wk * e;
    }
    const equity = Math.round(eq / w);
    const label = equity >= 75 ? "Long-term" : equity >= 50 ? "Medium-term" : "Short-term";
    return { equity, debt: 100 - equity, label, parts };
  }
  function spendsOverYears(goal) {
    return Math.round(Number(goal == null ? void 0 : goal.payYears) || 1) > 1 && (goal == null ? void 0 : goal.goalType) !== "Retirement" && (goal == null ? void 0 : goal.goalType) !== "Emergency Fund";
  }

  // src/utils/goalAttribution.js
  var EQUITY_CATS = /* @__PURE__ */ new Set(["Equity", "ELSS", "Index"]);
  var YEAR_MS = 365.25 * 24 * 60 * 60 * 1e3;
  function goalTargetEquity(goal, now = /* @__PURE__ */ new Date()) {
    if (!(goal == null ? void 0 : goal.targetDate)) return null;
    const yearsLeft = (new Date(goal.targetDate) - now) / YEAR_MS;
    if (goal.goalType === "Emergency Fund") return 0;
    if (goal.goalType === "Retirement") return (getGoalAllocation(goal, Math.max(0, yearsLeft)).equity || 0) / 100;
    if (!(yearsLeft > 0 || spendsOverYears(goal) && yearsLeft > -1)) return 0;
    return (getGoalAllocation(goal, yearsLeft).equity || 0) / 100;
  }
  function attributeFamilyGoals({ goals, mappings, mfHoldings, stockHoldings, otherInvList, allocMap, now = /* @__PURE__ */ new Date() }) {
    const rankOf = (g) => g.goalType === "Emergency Fund" ? -Infinity : new Date(g.targetDate).getTime() || 0;
    return attributeGoals({ goals, targetOf: (g) => goalTargetEquity(g, now), rankOf, mappings, mfHoldings, stockHoldings, otherInvList, allocMap });
  }
  var GOLD_RX = /gold|silver|\bsgb\b|sovereign/i;
  function isGoldHolding(h) {
    return GOLD_RX.test(`${(h == null ? void 0 : h.category) || ""} ${(h == null ? void 0 : h.fundName) || ""} ${(h == null ? void 0 : h.schemeName) || ""} ${(h == null ? void 0 : h.investmentType) || ""} ${(h == null ? void 0 : h.investmentCategory) || ""}`);
  }
  function riskFraction(h, allocMap) {
    if (isGoldHolding(h)) return 1;
    const detailed = allocMap == null ? void 0 : allocMap[h.schemeCode || h.fundCode];
    if (detailed) return Math.max(0, Math.min(1, ((Number(detailed.Equity) || 0) + (Number(detailed.Gold) || 0) + (Number(detailed.Commodities) || 0)) / 100));
    return equityFraction(h, allocMap);
  }
  function equityFraction(h, allocMap) {
    const detailed = allocMap == null ? void 0 : allocMap[h.schemeCode || h.fundCode];
    if (detailed) return Math.max(0, Math.min(1, (Number(detailed.Equity) || 0) / 100));
    if (EQUITY_CATS.has(h.category)) return 1;
    if (h.category === "Hybrid") return 0.65;
    if (h.category === "Multi-Asset") return 0.5;
    return 0;
  }
  function attributeGoals({ goals, targetOf, rankOf, mappings, mfHoldings, stockHoldings, otherInvList, allocMap }) {
    const out = {};
    const goalIds = new Set((goals || []).map((g) => g.goalId));
    (goals || []).forEach((g) => {
      out[g.goalId] = { total: 0, equity: 0, items: [] };
    });
    const tgt = {};
    (goals || []).forEach((g) => {
      const t = targetOf ? targetOf(g) : null;
      tgt[g.goalId] = t === null || t === void 0 || !Number.isFinite(t) ? 1 : Math.max(0, Math.min(1, t));
    });
    const rank = {};
    (goals || []).forEach((g) => {
      rank[g.goalId] = rankOf ? rankOf(g) : 0;
    });
    const byRank = (a, b) => rank[a] === rank[b] ? 0 : rank[a] < rank[b] ? -1 : 1;
    const bySource = {};
    (mappings || []).forEach((m) => {
      if (!goalIds.has(m.goalId)) return;
      const pct = Math.max(0, Number(m.allocationPct) || 0);
      if (!pct) return;
      (bySource[m.portfolioId] = bySource[m.portfolioId] || []).push({ goalId: m.goalId, share: pct / 100 });
    });
    const sources = Object.keys(bySource).map((pid) => {
      let items = (mfHoldings || []).filter((h) => h.portfolioId === pid && Number(h.units) > 0).map((h) => ({ kind: "mf", key: `${pid}::${h.schemeCode || h.fundCode}`, holding: h, value: Number(h.currentValue) || 0, eq: riskFraction(h, allocMap) }));
      if (!items.length) {
        items = (stockHoldings || []).filter((h) => h.portfolioId === pid && Number(h.quantity) > 0).map((h) => ({ kind: "stock", key: `${pid}::${h.symbol}`, holding: h, value: Number(h.currentValue) || 0, eq: 1 }));
      }
      if (!items.length) {
        const inv = (otherInvList || []).find((i) => i.investmentId === pid);
        if (inv) items = [{ kind: "other", key: `${pid}::other`, holding: inv, value: Number(inv.currentValue) || 0, eq: inv.investmentCategory === "Equity" || isGoldHolding(inv) ? 1 : 0 }];
      }
      items = items.filter((it) => it.value > 0);
      const totalValue = items.reduce((s, it) => s + it.value, 0);
      const shareSum = bySource[pid].reduce((s, l) => s + l.share, 0);
      return { pid, items, totalValue, scale: shareSum > 1 ? 1 / shareSum : 1 };
    }).filter((x) => x.items.length);
    const allOf = {}, debtAll = {};
    for (const x of sources) for (const l of bySource[x.pid]) allOf[l.goalId] = (allOf[l.goalId] || 0) + x.totalValue * l.share * x.scale;
    const kindRank = (x) => x.items[0].kind === "other" ? 0 : x.items[0].kind === "stock" ? 1 : 2;
    sources.sort((a, b) => kindRank(a) - kindRank(b));
    sources.forEach(({ pid, items, totalValue, scale }) => {
      const left = items.map((it) => it.value);
      const links = bySource[pid].slice().sort((a, b) => tgt[a.goalId] - tgt[b.goalId] || byRank(a.goalId, b.goalId) || b.share - a.share || String(a.goalId).localeCompare(String(b.goalId)));
      const eqLevels = [...new Set(items.map((it) => Math.round(it.eq * 1e3) / 1e3))].sort((a, b) => a - b);
      const groups = eqLevels.map((lv) => items.map((_, i) => i).filter((i) => Math.round(items[i].eq * 1e3) / 1e3 === lv));
      links.forEach((l) => {
        const budget = totalValue * l.share * scale;
        const g = out[l.goalId];
        let taken = 0, debtGot = 0;
        const take = (i, x) => {
          if (x <= 1e-9) return;
          left[i] -= x;
          taken += x;
          debtGot += x * (1 - items[i].eq);
          const ex = g.items.find((y) => y.key === items[i].key);
          if (ex) {
            ex.value += x;
            ex.fraction = ex.value / items[i].value;
          } else g.items.push({ kind: items[i].kind, portfolioId: pid, key: items[i].key, holding: items[i].holding, value: x, eq: items[i].eq, fraction: x / items[i].value });
        };
        const takeGroup = (grp, amount) => {
          const avail = grp.reduce((t, i) => t + left[i], 0);
          if (avail <= 1e-9 || amount <= 1e-9) return;
          const x = Math.min(amount, avail);
          grp.forEach((i) => take(i, left[i] / avail * x));
        };
        const wantDebt = Math.min(budget, Math.max(0, (allOf[l.goalId] || 0) * (1 - tgt[l.goalId]) - (debtAll[l.goalId] || 0)));
        for (const grp of groups) {
          const need = wantDebt - debtGot, room = budget - taken;
          if (need <= 1e-6 || room <= 1e-6) break;
          const d = 1 - items[grp[0]].eq;
          if (d <= 1e-9) break;
          takeGroup(grp, Math.min(need / d, room));
        }
        takeGroup(items.map((_, i) => i).filter((i) => items[i].eq >= 0.5), budget - taken);
        for (const grp of groups.slice().reverse()) {
          const room = budget - taken;
          if (room <= 1e-6) break;
          takeGroup(grp, room);
        }
        g.total += taken;
        g.equity += taken - debtGot;
        debtAll[l.goalId] = (debtAll[l.goalId] || 0) + debtGot;
      });
    });
    return out;
  }

  // src/utils/sipDetect.js
  var DAY = 864e5;
  var STOPPED_DAYS = 45;
  var WINDOW_DAYS = 100;
  function toDate(v) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || ""));
    const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(v);
    return v && !Number.isNaN(d.getTime()) ? d : null;
  }
  var median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  function freqOf(gap) {
    if (gap == null) return { key: "monthly", label: "monthly" };
    if (gap <= 2) return { key: "daily", label: "daily" };
    if (gap <= 10) return { key: "weekly", label: "weekly" };
    if (gap <= 20) return { key: "fortnightly", label: "fortnightly" };
    if (gap <= 45) return { key: "monthly", label: "monthly" };
    return { key: "quarterly", label: "quarterly" };
  }
  var PER_MONTH = { daily: 21.7, weekly: 4.33, fortnightly: 2.17, monthly: 1, quarterly: 1 / 3 };
  function detectSips(transactions, asOf) {
    const sips = (transactions || []).filter((t) => String(t.type).toUpperCase() === "BUY" && /SIP/i.test(String(t.transactionType || "")));
    const newest = asOf || (transactions || []).map((t) => toDate(t.date)).filter(Boolean).sort((a, b) => b - a)[0];
    const byFund = {};
    for (const t of sips) {
      const d = toDate(t.date);
      if (!d) continue;
      const k = `${t.portfolioId}::${t.fundCode}`;
      (byFund[k] || (byFund[k] = [])).push({ d, amt: Number(t.totalAmount) || 0 });
    }
    const funds = {}, portfolios = {};
    for (const [k, list] of Object.entries(byFund)) {
      list.sort((a, b) => a.d - b.d);
      const last = list[list.length - 1];
      const running = !!newest && newest - last.d <= STOPPED_DAYS * DAY;
      const recent = list.filter((x) => last.d - x.d <= WINDOW_DAYS * DAY);
      const gaps = recent.slice(1).map((x, i) => (x.d - recent[i].d) / DAY).filter((g) => g > 0.5);
      const gap = median(gaps);
      const f = freqOf(gap);
      const span = recent.length > 1 ? (last.d - recent[0].d) / DAY + (gap || 30.44) : null;
      const perMonth3 = span && (f.key === "daily" || f.key === "weekly" || f.key === "fortnightly") ? recent.reduce((s, x) => s + x.amt, 0) / (span / 30.44) : last.amt * PER_MONTH[f.key];
      funds[k] = { running, frequency: f.key, label: f.label, amount: last.amt, perMonth: Math.round(perMonth3), last: last.d, count: list.length };
      if (running) {
        const pid = k.split("::")[0];
        portfolios[pid] = (portfolios[pid] || 0) + Math.round(perMonth3);
      }
    }
    return { funds, portfolios };
  }

  // src/utils/portfolioSip.js
  var keyOf = (h) => `${h.portfolioId}::${String(h.schemeCode || h.fundCode || "")}`;
  function withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) {
    if (!Array.isArray(mfHoldings) || !mfHoldings.length) return mfHoldings;
    const found = Array.isArray(mfTransactions) && mfTransactions.length ? detectSips(mfTransactions).funds : {};
    const fromStatement = new Set(Object.keys(found).map((k) => k.split("::")[0]));
    let out = mfHoldings;
    if (fromStatement.size) {
      out = mfHoldings.map((h) => {
        if (!fromStatement.has(h.portfolioId)) return h;
        const f = found[keyOf(h)];
        const v = f && f.running ? f.perMonth : 0;
        return (Number(h.ongoingSIP) || 0) === v ? h : __spreadProps(__spreadValues({}, h), { ongoingSIP: v });
      });
      if (out.every((h, i) => h === mfHoldings[i])) out = mfHoldings;
    }
    if (!Array.isArray(mfPortfolios)) return out;
    const fill = {};
    for (const p of mfPortfolios) {
      const sipTarget = Number(p.sipTarget) || 0;
      if (sipTarget < 100 || p.status === "Inactive" || fromStatement.has(p.portfolioId)) continue;
      const hs = out.filter((h) => h.portfolioId === p.portfolioId && Number(h.units) > 0);
      if (!hs.length || hs.some((h) => (Number(h.ongoingSIP) || 0) > 0)) continue;
      const takers = hs.filter((h) => !h.sipRestricted);
      const total = takers.reduce((t, h) => t + (Number(h.currentValue) || 0), 0);
      if (!takers.length) continue;
      for (const h of takers) fill[keyOf(h)] = total > 0 ? sipTarget * (Number(h.currentValue) || 0) / total : sipTarget / takers.length;
    }
    if (!Object.keys(fill).length) return out;
    return out.map((h) => {
      const v = fill[keyOf(h)];
      return v != null ? __spreadProps(__spreadValues({}, h), { ongoingSIP: Math.round(v) }) : h;
    });
  }
  var CONTRIB_TYPES_RE = /^(epf|vpf|ppf|nps|sukanya|ssy|recurring deposit|rd)\b/i;
  function monthlyContribution(inv) {
    if (!inv) return 0;
    let d = inv.dynamicFields;
    if (typeof d === "string") {
      try {
        d = JSON.parse(d || "{}");
      } catch (e) {
        d = {};
      }
    }
    const v = Number(d && d.monthlyContribution) || 0;
    return v > 0 ? v : 0;
  }
  function itemsMonthly(items) {
    return (items || []).reduce((t, it) => {
      var _a, _b, _c;
      if (it.kind === "mf") return t + (Number((_a = it.holding) == null ? void 0 : _a.ongoingSIP) || 0) * (it.fraction || 0);
      if (it.kind !== "other") return t;
      const c = monthlyContribution(it.holding);
      if (!c) return t;
      const cur = Number((_b = it.holding) == null ? void 0 : _b.currentValue) || 0;
      return t + c * ((_c = it.fraction) != null ? _c : cur > 0 ? Math.min(1, (Number(it.value) || 0) / cur) : 1);
    }, 0);
  }

  // src/utils/held.js
  var isHeld = (i) => !!i && (!i.status || i.status === "Active");

  // src/utils/retirementSwr.js
  var LIFE_EXPECTANCY = 85;
  function getSWR(retirementAge) {
    const postRet = Math.max(5, LIFE_EXPECTANCY - (Number(retirementAge) || 60));
    if (postRet >= 40) return { rate: 0.03, pct: "3.0", multiplier: 33, label: "Very early retirement" };
    if (postRet >= 35) return { rate: 0.033, pct: "3.3", multiplier: 30, label: "Early retirement" };
    if (postRet >= 25) return { rate: 0.04, pct: "4.0", multiplier: 25, label: "30-year planning baseline" };
    if (postRet >= 18) return { rate: 0.05, pct: "5.0", multiplier: 20, label: "Late retirement" };
    return { rate: 0.06, pct: "6.0", multiplier: 17, label: "Very late retirement" };
  }

  // src/utils/goalExtras.js
  var amt = (v) => Math.max(0, Math.round(Number(v) || 0));
  var someOf = (list) => (Array.isArray(list) ? list : []).filter((x) => x && Number(x.amount) && Number(x.end) > 0).slice(0, 12).map((x) => ({ name: String(x.name || "").slice(0, 40), amount: Math.round(Number(x.amount)), end: Math.round(Number(x.end)) }));
  function readGoalExtras(settings) {
    try {
      const o = JSON.parse((settings == null ? void 0 : settings.GoalExtras) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }
  var defaultPayYears = (g) => /education/i.test(String((g == null ? void 0 : g.goalType) || "")) ? 4 : 1;
  function payYearsOf(g, e) {
    const n = Math.max(1, Math.round(Number(e == null ? void 0 : e.payYears) || 1));
    return e && (e.picked || e.orig || n > 1) ? n : defaultPayYears(g);
  }
  function retPayOf(g, e) {
    if ((g == null ? void 0 : g.goalType) !== "Retirement" || !(amt(e == null ? void 0 : e.spend) > 0)) return null;
    const spend = amt(e.spend), inc = amt(e.inc);
    if (Math.abs(Math.max(0, spend - inc) - (Number(g.monthlyExpenses) || 0)) > 1) return null;
    return { spend, inc, some: someOf(e.some) };
  }
  function withGoalExtras(goalList, settings) {
    if (!Array.isArray(goalList)) return goalList;
    const ex = readGoalExtras(settings);
    let changed = false;
    const out = goalList.map((g) => {
      const e = ex[g.goalId];
      const repeatYears = Math.max(0, Math.round(Number(e == null ? void 0 : e.repeat) || 0)), payYears = payYearsOf(g, e);
      const orig = (e == null ? void 0 : e.orig) && Number(e.orig.amount) > 0 ? { origAmount: Number(e.orig.amount), origPayYears: Math.max(1, Number(e.orig.payYears) || 1) } : {};
      const asOf = (e == null ? void 0 : e.asOf) && /^\d{4}-\d{2}-\d{2}/.test(String(e.asOf)) ? { expenseAsOf: String(e.asOf).slice(0, 10) } : {};
      const retPay = retPayOf(g, e);
      if (!(repeatYears || payYears > 1 || orig.origAmount || asOf.expenseAsOf || retPay)) return g;
      changed = true;
      return __spreadValues(__spreadValues(__spreadValues(__spreadProps(__spreadValues({}, g), { repeatYears, payYears }), orig), asOf), retPay ? { retPay } : {});
    });
    return changed ? out : goalList;
  }
  function withGoalMembers(goalList, members) {
    if (!Array.isArray(goalList)) return goalList;
    const byName = {};
    for (const m of members || []) {
      const n = String(m.memberName || "").trim().toLowerCase();
      if (n && m.memberId) byName[n] = m.memberId;
      if (String(m.relationship || "").toLowerCase() === "self" && m.memberId && !byName.self) byName.self = m.memberId;
    }
    return goalList.map((g) => {
      if (g.familyMemberId) return g;
      const id = byName[String(g.familyMemberName || "").trim().toLowerCase()];
      return id ? __spreadProps(__spreadValues({}, g), { familyMemberId: id }) : g;
    });
  }

  // src/utils/retireNeed.js
  var num = (v) => Number(v) || 0;
  var YEAR_MS2 = 365.25 * 864e5;
  var WORK = /* @__PURE__ */ new Set(["salary", "business", "freelance"]);
  var monthIndex = (d) => d.getFullYear() * 12 + d.getMonth();
  var yearEnd = (y) => y * 12 + 11;
  var perMonth = (r) => r.per === "year" ? num(r.amount) / 12 : num(r.amount);
  var to100 = (v) => Math.round(v / 100) * 100;
  var payAt = ({ spend = 0, inc = 0, some = [] }, m) => Math.max(0, num(spend) - num(inc) + (some || []).reduce((t, x) => t + (x.end >= m ? num(x.amount) : 0), 0));
  var payForLife = ({ spend = 0, inc = 0 }) => Math.max(0, num(spend) - num(inc));
  function extraOf(p, m0) {
    const last = Math.max(-1, ...((p == null ? void 0 : p.some) || []).map((x) => x.end)), life = payForLife(p || {});
    let t = 0;
    for (let m = m0; m <= Math.min(last, m0 + 720); m++) t += payAt(p, m) - life;
    return Math.round(t);
  }
  function retireNeed({ b, auto, by, gone } = {}, { from, who = "" } = {}, now = /* @__PURE__ */ new Date()) {
    var _a;
    const day2 = from ? new Date(from) : now;
    const m0 = monthIndex(day2 > now ? day2 : now);
    const endOf = (r) => {
      const till = WORK.has(r.kind) && !/^\d{4}$/.test(String(r.till || "")) ? "retire" : r.till;
      if (till === "retire") return who && r.member && r.member !== who && (by == null ? void 0 : by[r.member]) ? yearEnd(by[r.member]) : -1;
      return /^\d{4}$/.test(String(till || "")) ? yearEnd(+till) : Infinity;
    };
    const lines = [];
    for (const r of (b == null ? void 0 : b.expenses) || []) if (!(gone == null ? void 0 : gone(r))) lines.push({ name: r.name || "Other", amount: perMonth(r), end: endOf(r), typed: true });
    for (const r of auto || []) {
      if (r.group === "emi") lines.push({ name: /emi$|^loan from/i.test(r.name) ? r.name : `${r.name} EMI`, amount: num(r.month), end: (_a = r.endMonth) != null ? _a : Infinity });
      else if (r.group === "premium") lines.push({ name: r.name, amount: num(r.month), end: num(r.after) > 0 ? Infinity : -1 });
    }
    for (const r of (b == null ? void 0 : b.income) || []) if (!(gone == null ? void 0 : gone(r)) && r.kind !== "interest") lines.push({ name: r.name || "Income", amount: -perMonth(r), end: endOf(r) });
    const life = lines.filter((x) => x.end === Infinity);
    const spend = to100(life.reduce((t, x) => t + Math.max(0, x.amount), 0)), inc = to100(life.reduce((t, x) => t + Math.max(0, -x.amount), 0));
    const some = lines.filter((x) => x.end !== Infinity && x.end >= m0 && Math.abs(x.amount) >= 1).map((x) => ({ name: x.name, amount: Math.round(x.amount), end: x.end })).sort((x, y) => x.end - y.end);
    const p = { spend, inc, some };
    return __spreadProps(__spreadValues({}, p), { typed: to100(life.reduce((t, x) => t + (x.typed ? x.amount : 0), 0)), incNames: life.filter((x) => x.amount < 0).map((x) => x.name), pay: payForLife(p), now: payAt(p, m0), extra: extraOf(p, m0) });
  }
  function rateOf(goal) {
    var _a, _b;
    if (num(goal == null ? void 0 : goal.retirementAge) > 0) return getSWR(goal.retirementAge).rate;
    const monthly2 = num(goal == null ? void 0 : goal.monthlyExpenses), target = num(goal == null ? void 0 : goal.targetAmount);
    const day2 = new Date(goal == null ? void 0 : goal.targetDate), asOf = new Date((goal == null ? void 0 : goal.expenseAsOf) || (goal == null ? void 0 : goal.createdDate));
    if (monthly2 > 0 && target > 0 && !((_b = (_a = goal == null ? void 0 : goal.retPay) == null ? void 0 : _a.some) == null ? void 0 : _b.length) && !isNaN(day2) && !isNaN(asOf)) {
      const r = 12 * monthly2 * Math.pow(1 + num(goal.expectedInflation), Math.max(0, (day2 - asOf) / YEAR_MS2)) / target;
      if (r >= 0.028 && r <= 0.065) return r;
    }
    return getSWR(60).rate;
  }
  function livingShare(goal, years, now = /* @__PURE__ */ new Date()) {
    var _a;
    if (!(years > 0)) return 0;
    const target = num(goal == null ? void 0 : goal.targetAmount), rate = rateOf(goal);
    const p = goal == null ? void 0 : goal.retPay;
    if (!((_a = p == null ? void 0 : p.some) == null ? void 0 : _a.length) || !(target > 0)) return Math.min(1, rate * years);
    const day2 = new Date(goal.targetDate), m0 = monthIndex(day2 > now ? day2 : now);
    let first2 = 0;
    for (let k = 0; k < Math.round(years * 12); k++) first2 += payAt(p, m0 + k);
    const all = 12 * payForLife(p) / rate + extraOf(p, m0);
    return all > 0 ? Math.max(0, Math.min(1, first2 / all)) : 0;
  }

  // src/utils/retirementBuckets.js
  var EQUITY_CATEGORY_WORDS = [
    "equity",
    "elss",
    "index",
    "large cap",
    "mid cap",
    "small cap",
    "flexi cap",
    "multi cap",
    "focused",
    "value",
    "contra",
    "dividend yield",
    "sectoral",
    "thematic",
    "international",
    // Name-only signals (the app's category is often just "Other" for these).
    "flexicap",
    "multicap",
    "midcap",
    "smallcap",
    "largecap",
    "large & mid",
    "factor",
    "momentum",
    "quality",
    "low volatility",
    "alpha",
    "nasdaq",
    "s&p",
    "nifty",
    "sensex",
    "etf",
    "global",
    "us equity",
    "tax saver"
  ];
  var B1_CATEGORY_WORDS = [
    "liquid",
    "overnight",
    "money market",
    "money manager",
    "ultra short",
    "ultra-short",
    "low duration",
    "short duration",
    "cash"
  ];
  var B2_CATEGORY_WORDS = [
    "hybrid",
    "multi-asset",
    "multi asset",
    "balanced advantage",
    "dynamic asset allocation",
    "equity savings",
    "arbitrage",
    "debt",
    "gilt",
    "medium duration",
    "long duration",
    "corporate bond",
    "banking & psu",
    "credit risk",
    "floater",
    // Name-only signals
    "bond",
    "g-sec",
    "gsec",
    "government securities",
    "sdl",
    "asset allocation",
    "conservative",
    "income fund",
    "accrual",
    "dynamic bond"
  ];
  var DEBT_INDEX_WORDS = ["sdl", "g-sec", "gsec", "gilt", "government securities", "bond", "crisil ibx", "target maturity", "psu", "debt", "t-bill", "treasury"];
  var GROWTH_HYBRID_WORDS = ["aggressive hybrid", "equity hybrid", "equity & debt", "equity and debt", "aggressive"];
  var COMMODITY_WORDS = ["gold", "silver", "commodit", "precious metal"];
  var YEAR_MS3 = 365.25 * 24 * 60 * 60 * 1e3;
  var DAY_MS = 24 * 60 * 60 * 1e3;
  function includesAny(value, words) {
    const normalized = String(value || "").trim().toLowerCase();
    return words.some((word) => normalized.includes(word));
  }
  function validDate(value, fallback) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date : fallback;
  }
  function yearsBetween(from, to) {
    return Math.max(0, (to.getTime() - from.getTime()) / YEAR_MS3);
  }
  function expenseAsOf(goal, planDate = /* @__PURE__ */ new Date()) {
    const createdDate = validDate(goal == null ? void 0 : goal.createdDate, planDate);
    const saved = validDate(goal == null ? void 0 : goal.expenseAsOf, null);
    if (saved && saved <= new Date(planDate.getTime() + 2 * DAY_MS)) return saved;
    const todayExpense = Number(goal == null ? void 0 : goal.monthlyExpenses) || 0;
    const inflation = Math.max(0, Number(goal == null ? void 0 : goal.expectedInflation) || 0);
    const target = Number(goal == null ? void 0 : goal.targetAmount) || 0;
    const targetDate = validDate(goal == null ? void 0 : goal.targetDate, null);
    if (!(todayExpense > 0) || !(inflation > 0) || !(target > 0) || !targetDate) return createdDate;
    const atRetirement = target * getSWR(goal == null ? void 0 : goal.retirementAge).rate / 12;
    const years = Math.log(atRetirement / todayExpense) / Math.log(1 + inflation);
    if (!Number.isFinite(years)) return createdDate;
    const day2 = new Date(targetDate.getTime() - years * YEAR_MS3);
    if (day2 < new Date(createdDate.getTime() - 60 * DAY_MS) || day2 > new Date(planDate.getTime() + 2 * DAY_MS)) return createdDate;
    return day2;
  }
  function getRetirementExpenseBasis(goal, planDate = /* @__PURE__ */ new Date()) {
    var _a, _b;
    const forLife = Number(goal == null ? void 0 : goal.monthlyExpenses) || 0;
    const inflation = Math.max(0, Number(goal == null ? void 0 : goal.expectedInflation) || 0);
    const asOf = expenseAsOf(goal, planDate);
    const targetDate = validDate(goal == null ? void 0 : goal.targetDate, planDate);
    const expenseDate = targetDate > planDate ? targetDate : planDate;
    const inflationYears = yearsBetween(asOf, expenseDate);
    const some = ((_b = (_a = goal == null ? void 0 : goal.retPay) == null ? void 0 : _a.some) == null ? void 0 : _b.length) ? goal.retPay : null, m0 = monthIndex(expenseDate);
    const todayExpense = some ? Math.max(forLife, payAt(some, m0)) : forLife;
    const grown = Math.pow(1 + inflation, inflationYears);
    return {
      todayExpense,
      monthlyExpense: todayExpense * grown,
      at: some ? (k) => payAt(some, m0 + k) * grown : null,
      inflation,
      inflationYears,
      expenseDate,
      asOf
    };
  }
  function growthShareOf(allocation) {
    if (!allocation) return null;
    const known = Object.values(allocation).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    if (known < 50) return null;
    const growth = (Number(allocation.Equity) || 0) + (Number(allocation.Gold) || 0) + (Number(allocation.Commodities) || 0);
    return Math.max(0, Math.min(1, growth / 100));
  }
  var whole = (bucket, reason, equity, confidence) => ({ bucket, reason, equity, confidence, shares: bucket ? { [bucket]: 1 } : null });
  function classifyRetirementHolding(holding, assetAllocation) {
    const category = (holding == null ? void 0 : holding.category) || "";
    const name = (holding == null ? void 0 : holding.fundName) || (holding == null ? void 0 : holding.schemeName) || "";
    const text = `${category} ${name}`;
    if (includesAny(text, B1_CATEGORY_WORDS)) {
      return whole("b1", category && category !== "Other" ? category : "Liquid fund", 0, "category");
    }
    const allocation = assetAllocation || null;
    const metal = allocation ? (Number(allocation.Gold) || 0) + (Number(allocation.Commodities) || 0) : 0;
    if (metal >= 50) return whole("b3", "Gold/silver", 0, "allocation");
    const growth = growthShareOf(allocation);
    if (growth !== null) {
      const pct = Math.round(growth * 100);
      if (growth >= 0.98) return whole("b3", `${pct}% equity`, 100, "allocation");
      if (growth <= 0.02) return whole("b2", "Debt and cash", 0, "allocation");
      return {
        bucket: growth >= 0.5 ? "b3" : "b2",
        reason: `${pct}% equity · ${100 - pct}% debt and cash`,
        equity: growth * 100,
        confidence: "allocation",
        shares: { b2: 1 - growth, b3: growth }
      };
    }
    const cat = category.trim().toLowerCase();
    if ((cat === "index" || includesAny(name, ["index", "etf"])) && includesAny(name, DEBT_INDEX_WORDS)) {
      return whole("b2", "Bond index fund", 0, "name");
    }
    if (cat === "equity" || cat === "elss" || cat === "index") return whole("b3", category, 100, "category");
    if (cat === "debt" || cat === "gilt" || cat === "multi-asset") return __spreadProps(__spreadValues({}, whole("b2", category, null, "category")), { equity: cat === "multi-asset" ? 50 : 0 });
    if (cat === "hybrid") {
      return includesAny(name, GROWTH_HYBRID_WORDS) ? whole("b3", "Aggressive hybrid", 75, "category") : whole("b2", category, 40, "category");
    }
    if (cat === "commodity" || includesAny(text, COMMODITY_WORDS)) {
      return whole("b3", "Gold/silver", 0, "category");
    }
    if (includesAny(text, GROWTH_HYBRID_WORDS)) return whole("b3", "Aggressive hybrid", 75, "name");
    if (includesAny(text, B2_CATEGORY_WORDS)) return whole("b2", category && category !== "Other" ? category : "Hybrid/debt (from name)", 40, "name");
    if (includesAny(text, EQUITY_CATEGORY_WORDS)) return whole("b3", category && category !== "Other" ? category : "Equity (from name)", 100, "name");
    return { bucket: null, reason: category || "Category unavailable", equity: null, confidence: "review", shares: null };
  }
  function classifyOtherInvestment(investment) {
    const type = String((investment == null ? void 0 : investment.investmentType) || "").trim();
    const category = String((investment == null ? void 0 : investment.investmentCategory) || "").trim().toLowerCase();
    const name = String((investment == null ? void 0 : investment.investmentName) || "");
    const t = type.toLowerCase();
    const savings = t === "cash / savings" || /\bsavings?\b|current account/.test(t);
    if (/\b(epf|ppf|nps|vpf)\b|provident|superannuation/i.test(`${type} ${name}`) || /pension|annuity/i.test(type) || !savings && /pension/i.test(name)) {
      return { bucket: "b2", reason: type || "Locked (EPF / PPF / NPS)", equity: 0, confidence: "type", locked: true };
    }
    if (/sweep/.test(t)) return { bucket: "b1", reason: "Sweep-in FD", equity: 0, confidence: "type" };
    if (t === "fixed deposit" || t === "fd") return { bucket: "b2", reason: "Fixed deposit (refills Income when it matures)", equity: 0, confidence: "type" };
    if (savings || category === "cash") return { bucket: "b1", reason: "Cash / savings", equity: 0, confidence: "type" };
    if (["bonds"].includes(t)) return { bucket: "b2", reason: type, equity: 0, confidence: "type" };
    if (category === "gold" || category === "silver" || includesAny(t, COMMODITY_WORDS)) return { bucket: "b3", reason: "Gold/silver", equity: 0, confidence: "type" };
    if (category === "equity") return { bucket: "b3", reason: type || "Equity", equity: 100, confidence: "type" };
    if (category === "debt") return { bucket: "b2", reason: type || "Debt", equity: 0, confidence: "type" };
    if (category === "property") return { bucket: null, reason: "Property (not used for income)", equity: 0, confidence: "review" };
    return { bucket: null, reason: type || "Other", equity: null, confidence: "review" };
  }

  // src/utils/mfMetrics.js
  var MS_PER_YEAR = 365.25 * 864e5;
  function parseDate(d) {
    if (!d) return null;
    if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
    const s = String(d);
    const ddmm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (ddmm) return new Date(Number(ddmm[3]), Number(ddmm[2]) - 1, Number(ddmm[1]));
    const parsed = new Date(s);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  // src/utils/goalSetAside.js
  var LOCK_DAYS = 30;
  var DAY2 = 864e5;
  var num2 = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  var norm = (s) => String(s || "").trim().toLowerCase();
  var ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  var dayOf = (s) => {
    const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = parseDate(s);
    return d && Number.isFinite(d.getTime()) ? d : null;
  };
  var plusDays = (d, n) => new Date(d.getTime() + n * DAY2);
  function readSetAside(settings) {
    try {
      const o = JSON.parse((settings == null ? void 0 : settings.GoalSetAside) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }
  function lockStatus({ setAside, mfTransactions = [], stockTransactions = [], ownerOf = () => "" }) {
    const amt2 = (t, u) => num2(t.totalAmount) || u * num2(t.price);
    const sells = [
      ...(mfTransactions || []).filter((t) => t.type === "SELL").map((t) => ({ k: `${t.portfolioId}::${t.fundCode}`, pid: t.portfolioId, d: parseDate(t.date), u: num2(t.units), name: t.fundName, sw: /switch/i.test(t.transactionType || ""), t })),
      ...(stockTransactions || []).filter((t) => t.type === "SELL").map((t) => ({ k: `${t.portfolioId}::${t.symbol}`, pid: t.portfolioId, d: parseDate(t.date), u: num2(t.quantity), name: t.symbol, sw: false, t }))
    ].filter((r) => r.d && r.u > 0).map((r) => __spreadProps(__spreadValues({}, r), { a: amt2(r.t, r.u), left: r.u })).sort((x, y) => x.d - y.d);
    const buys = (mfTransactions || []).filter((t) => t.type === "BUY" && !/sip|dividend/i.test(t.transactionType || "")).map((t) => ({ k: `${t.portfolioId}::${t.fundCode}`, pid: t.portfolioId, d: parseDate(t.date), u: num2(t.units), name: t.fundName, sw: /switch/i.test(t.transactionType || ""), a: amt2(t, num2(t.units)) })).filter((b) => b.d && b.u > 0 && b.a > 0).map((b) => __spreadProps(__spreadValues({}, b), { left: b.a }));
    const out = {};
    const locks = Object.entries(setAside || {}).filter(([, sa]) => !(sa == null ? void 0 : sa.spent) && Array.isArray(sa == null ? void 0 : sa.items) && sa.items.length && dayOf(sa.date)).sort((a, b) => dayOf(a[1].date) - dayOf(b[1].date));
    for (const [gid, sa] of locks) {
      const from = dayOf(sa.date);
      const units = {};
      for (const e of sa.items) if (num2(e.units) > 0) units[e.id] = (units[e.id] || 0) + num2(e.units);
      const st = { units, withdrawn: 0, sales: [], moved: [] };
      for (const s of sells) {
        if (s.d < from || !(units[s.k] > 1e-4) || !(s.left > 1e-4)) continue;
        const c = Math.min(units[s.k], s.left);
        s.left -= c;
        units[s.k] -= c;
        let rs2 = s.a * (c / s.u);
        st.sales.push({ id: s.k, name: s.name, date: ymd(s.d), units: c, amount: Math.round(rs2) });
        const who = norm(ownerOf(s.pid));
        const mine = (b) => b.pid === s.pid || !!who && norm(ownerOf(b.pid)) === who;
        const fits = (b) => s.sw && b.sw && b.left > 1 && mine(b) && b.d >= plusDays(s.d, -1) && b.d <= plusDays(s.d, 5);
        for (const b of buys.filter(fits).sort((x, y) => Math.abs(x.d - s.d) - Math.abs(y.d - s.d))) {
          if (rs2 <= 1) break;
          const take = Math.min(rs2, b.left);
          b.left -= take;
          rs2 -= take;
          const u = b.u * (take / b.a);
          units[b.k] = (units[b.k] || 0) + u;
          st.moved.push({ from: s.k, to: b.k, name: b.name, date: ymd(b.d), units: u, amount: Math.round(take) });
        }
        st.withdrawn += Math.max(0, rs2);
      }
      st.withdrawn = Math.round(st.withdrawn);
      out[gid] = st;
    }
    return out;
  }
  var lockNeed = (g) => {
    const n = Math.max(1, Math.round(Number(g == null ? void 0 : g.payYears) || 1));
    return Math.round(n > 1 ? payParts(g)[0] : Number(g == null ? void 0 : g.targetAmount) || 0);
  };
  function lockedValues(aside, goals = null) {
    var _a;
    const out = {};
    for (const [gid, a] of Object.entries(aside || {})) {
      const name = goals ? (a == null ? void 0 : a.goalName) || ((_a = goals.find((g) => g.goalId === gid)) == null ? void 0 : _a.goalName) || "a goal" : null;
      for (const r of (a == null ? void 0 : a.rows) || []) {
        if (!(r.value > 0)) continue;
        if (!goals) {
          out[r.id] = (out[r.id] || 0) + r.value;
          continue;
        }
        const x = out[r.id] = out[r.id] || { value: 0, goals: [], spent: false };
        x.value += r.value;
        if (a == null ? void 0 : a.spent) x.spent = true;
        if (!x.goals.includes(name)) x.goals.push(name);
      }
    }
    return out;
  }

  // src/utils/goalFlow.js
  var DEBT_RETURN = 0.07;
  var LOCKED_RETURN = 0.08;
  var YEAR_MS4 = 365.25 * 24 * 60 * 60 * 1e3;
  var STEPS = 50;
  var equityReturn = (goal) => Math.max(0, Number(goal == null ? void 0 : goal.expectedCAGR) || 0.12);
  function goalPath(goal, { now = /* @__PURE__ */ new Date(), years, target, debtReturn = DEBT_RETURN, lockedReturn = LOCKED_RETURN } = {}) {
    const raw = years != null ? years : (new Date(goal == null ? void 0 : goal.targetDate) - now) / YEAR_MS4;
    const T = Number.isFinite(raw) && raw > 0 ? raw : 0;
    const amount = Number(target != null ? target : goal == null ? void 0 : goal.targetAmount) || 0;
    const rE = equityReturn(goal), rD = Math.min(Math.max(0, debtReturn), rE), rL = Math.min(Math.max(0, lockedReturn), rE);
    const parts = payParts(goal, amount);
    const n = T > 0 ? Math.max(1, Math.round(T * 12)) : 0;
    const N = n + 12 * (parts.length - 1);
    const dt = n > 0 ? T / n : 0;
    const eq = new Float64Array(N + 1), pay = new Float64Array(N + 1);
    for (let k = 1; k <= n; k++) eq[k] = getGoalAllocation(goal, T - (k - 1) * dt).equity / 100;
    for (let k = n + 1; k <= N; k++) {
      const paid = Math.floor((k - n - 1) / 12) + 1;
      eq[k] = getGoalAllocation(__spreadProps(__spreadValues({}, goal), { payYears: parts.length - paid }), (n + 12 * paid - (k - 1)) / 12).equity / 100;
    }
    parts.forEach((a, j) => {
      pay[n + 12 * j] += a;
    });
    const g = (r) => [Math.pow(1 + r, dt), Math.pow(1 + r, 1 / 12)];
    return { T, n, N, dt, eq, pay, gE: g(rE), gD: g(rD), gL: g(rL), total: parts.reduce((t, a) => t + a, 0), parts, rE, rD, rL };
  }
  function runGoal(path, { free = 0, locked = 0, sip = 0, cap = Infinity, plus = 0, plusUntil = Infinity, lockedSip = 0, trace = false } = {}) {
    const { n, N, eq, pay, gE, gD, gL } = path;
    const level = typeof sip === "number" ? Math.min(sip, cap) : null;
    let F = free - pay[0], L3 = locked;
    const rows = trace ? [{ before: free + locked, after: F + L3, eq: 0, locked }] : null;
    for (let k = 1; k <= N; k++) {
      const i = k <= n ? 0 : 1;
      const e = F > 0 ? Math.min(F, eq[k] * (F + L3)) : eq[k] * F;
      const held2 = rows ? F + L3 > 0 ? Math.max(0, e) / (F + L3) : 0 : 0;
      F = e * gE[i] + (F - e) * gD[i];
      L3 *= gL[i];
      if (k <= n) {
        F += (level != null ? level : Math.min(sip[k] || 0, cap)) + (k <= plusUntil ? plus : 0);
        L3 += lockedSip;
      }
      const before = F + L3;
      if (pay[k]) F -= pay[k];
      if (rows) rows.push({ before, after: F + L3, eq: held2, locked: L3 });
    }
    return { end: F + L3, free: F, locked: L3, rows };
  }
  function least(ok, lo, hi) {
    for (let i = 0; i < STEPS; i++) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }
  function needFree(path, o = {}) {
    const end = (f) => runGoal(path, __spreadProps(__spreadValues({}, o), { free: f, trace: false })).end;
    if (end(0) >= 0) return 0;
    return least((f) => end(f) >= 0, 0, path.total);
  }
  function sipToCover(path, o = {}) {
    var _a;
    if (!(path.n > 0)) return null;
    const end = (c) => runGoal(path, __spreadProps(__spreadValues({}, o), { plus: (o.plus || 0) + c, trace: false })).end;
    if (end(0) >= 0) return 0;
    const months = Math.max(1, Math.min(path.n, (_a = o.plusUntil) != null ? _a : Infinity));
    return least((c) => end(c) >= 0, 0, path.total / months + 1);
  }
  function capToCover(path, o = {}) {
    var _a;
    const end = (c) => runGoal(path, __spreadProps(__spreadValues({}, o), { cap: c, trace: false })).end;
    if (end(0) >= 0) return 0;
    if (end(Infinity) < 0) return Infinity;
    let top = 0;
    if (typeof o.sip === "number") top = o.sip;
    else for (let k = 1; k <= path.n; k++) top = Math.max(top, ((_a = o.sip) == null ? void 0 : _a[k]) || 0);
    return least((c) => end(c) >= 0, 0, top);
  }
  function lockedNeed(path, { locked = 0, lockedSip = 0 } = {}) {
    const end = (x) => runGoal(path, { free: 0, locked: x, lockedSip }).end;
    if (end(0) >= 0) return 0;
    if (end(locked) < 0) return locked;
    return least((x) => end(x) >= 0, 0, locked);
  }

  // src/utils/mfClosed.js
  function isClosedPortfolio(p, holdings, txns) {
    if (!p) return false;
    const mine = (holdings || []).filter((h) => h.portfolioId === p.portfolioId);
    if (!mine.length) return false;
    if (mine.some((h) => Number(h.units) > 0 || Number(h.targetAllocationPct) > 0)) return false;
    if (Math.abs(Number(p.realizedPL) || 0) < 1) return false;
    const initial = Number(p.initialInvestment) || 0;
    if (initial > 0 && Math.abs((Number(p.totalInvestment) || 0) - initial) < 1) return false;
    if (txns && !txns.some((t) => t.portfolioId === p.portfolioId && t.type === "SELL")) return false;
    return true;
  }
  var openPortfolios = (portfolios, holdings, txns) => (portfolios || []).filter((p) => !isClosedPortfolio(p, holdings, txns));

  // src/utils/goalPool.js
  var YEAR_MS5 = 365.25 * 24 * 60 * 60 * 1e3;
  var INCOME_MONTHS = 24;
  var OPENS_AT_RETIREMENT = ["epf", "vpf", "ppf"];
  var RET_ONLY = ["epf", "ppf", "nps", "vpf", "sukanya samriddhi", "sukanya", "ssy"];
  var LEFT_OUT = ["esop / rsu", "esop", "rsu", "other", "sovereign gold bond", "sgb", "digital gold", "digital silver"];
  var LOCKED = [
    "real estate",
    "property",
    "land",
    "plot",
    "house",
    "flat",
    "apartment",
    "physical gold",
    "gold",
    "physical silver",
    "silver",
    "unlisted shares",
    "crypto",
    "money lent"
  ];
  var norm2 = (s) => String(s || "").trim().toLowerCase();
  function otherKind(inv) {
    const t = norm2(inv == null ? void 0 : inv.investmentType), c = norm2(inv == null ? void 0 : inv.investmentCategory);
    if (RET_ONLY.includes(t)) return "retirement";
    if (LEFT_OUT.includes(t)) return "out";
    if (LOCKED.includes(t) || ["property", "gold", "silver", "alternative"].includes(c)) return "locked";
    return "pool";
  }
  function lockedWhy(inv) {
    const s = `${norm2(inv == null ? void 0 : inv.investmentType)} ${norm2(inv == null ? void 0 : inv.investmentCategory)}`;
    if (/real estate|property|land|plot|house|flat|apartment/.test(s)) return "Real estate";
    if (/gold/.test(s)) return "Gold";
    if (/silver/.test(s)) return "Silver";
    if (/unlisted/.test(s)) return "Unlisted shares";
    if (/crypto|alternative/.test(s)) return "Crypto";
    if (/money lent/.test(s)) return "Money lent: it comes back only when they pay";
    return "";
  }
  function poolItems({ mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, eqOf, choice = {}, kidNames = [], kidGoalNames = [], retired = () => false }) {
    const off = new Set(choice.off || []), on2 = new Set(choice.on || []);
    const kids = new Set((kidNames || []).map(norm2));
    const kidsWithGoal = new Set((kidGoalNames || []).map(norm2));
    const items = [];
    for (const p of openPortfolios((mfPortfolios || []).filter((x) => x.status !== "Inactive"), mfHoldings)) {
      const hs = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && Number(h.units) > 0);
      const value = hs.reduce((t, h) => t + (Number(h.currentValue) || 0), 0);
      const eq = value > 0 ? hs.reduce((t, h) => t + (Number(h.currentValue) || 0) * eqOf(h), 0) / value : 0;
      const parts = hs.map((h) => {
        var _a;
        return { key: String(h.schemeCode || h.fundCode || h.fundName || ""), value: Number(h.currentValue) || 0, units: Number(h.units) || 0, eq: eqOf(h), cash: ((_a = classifyRetirementHolding(h).shares) == null ? void 0 : _a.b1) === 1 };
      }).filter((x) => x.value > 0);
      items.push({ id: p.portfolioId, type: "MF", name: String(p.portfolioName || "").replace(/^PFL-/, ""), owner: p.ownerName, value, eq, kind: "pool", parts });
    }
    for (const p of (stockPortfolios || []).filter((x) => x.status !== "Inactive")) {
      const hs = (stockHoldings || []).filter((h) => h.portfolioId === p.portfolioId && !(Number(h.quantity) <= 0));
      const value = hs.reduce((t, h) => t + (Number(h.currentValue) || 0), 0);
      const parts = hs.map((h) => ({ key: String(h.symbol || ""), value: Number(h.currentValue) || 0, units: Number(h.quantity) || 0, eq: 1 })).filter((x) => x.value > 0);
      items.push({ id: p.portfolioId, type: "Stock", name: p.portfolioName || "Stocks", owner: p.ownerName, value, eq: 1, kind: "pool", parts });
    }
    for (const i of (otherInvList || []).filter((x) => x.status === "Active")) {
      const opened = OPENS_AT_RETIREMENT.includes(norm2(i.investmentType)) && retired(i.familyMemberName);
      const kind = opened ? "pool" : otherKind(i);
      items.push({
        id: i.investmentId,
        type: "Other",
        name: i.investmentName || i.investmentType,
        owner: i.familyMemberName,
        value: Number(i.currentValue) || 0,
        eq: norm2(i.investmentCategory) === "equity" || /gold|silver|sgb|sovereign/i.test(`${i.investmentType} ${i.investmentCategory}`) ? 1 : 0,
        kind,
        otherType: i.investmentType,
        locked: kind === "retirement",
        why: kind === "locked" ? lockedWhy(i) : "",
        monthly: monthlyContribution(i),
        // ₹ a month going into it (EPF / PPF / NPS / RD), when the person entered it
        // cash that came from an EPF / PPF / NPS payout ("Received") stays retirement's money first
        fromRetirement: opened || kind === "pool" && /^from (epf|ppf|nps|vpf)/i.test(String(i.notes || "")),
        opened,
        cash: kind === "pool" && classifyOtherInvestment(i).bucket === "b1"
      });
    }
    return items.map((it) => {
      const kid = it.kind === "pool" && !!it.owner && kids.has(norm2(it.owner));
      const kind = kid ? "out" : it.kind;
      const kidGoal = !kid && it.kind === "pool" && !!it.owner && kidsWithGoal.has(norm2(it.owner));
      if (kind === "locked") return __spreadProps(__spreadValues({}, it), { kind, kid, included: false });
      if (kind === "retirement") return __spreadProps(__spreadValues({}, it), { kind, kid, included: true });
      return __spreadProps(__spreadValues({}, it), { kind, kid, kidGoal, included: kind === "out" ? on2.has(it.id) : !off.has(it.id) });
    });
  }
  var validDate2 = (d) => !!d && Number.isFinite(new Date(d).getTime());
  var yearsTo = (g, now) => (new Date(g.targetDate) - now) / YEAR_MS5;
  var isEF = (g) => g.goalType === "Emergency Fund";
  var NEAR_YEARS = 5;
  var isRet = (g) => g.goalType === "Retirement";
  var dueSoon = (g, years) => !isRet(g) && !isEF(g) && !spendsOverYears(g) && years * 365.25 <= LOCK_DAYS;
  function goalWant(g, now = /* @__PURE__ */ new Date(), { locked = 0, lockedSip = 0 } = {}) {
    const years = Math.max(0, yearsTo(g, now) || 0);
    const target = Number(g.targetAmount) || 0;
    if (dueSoon(g, years)) return { want: target, eq: 0, years, target };
    const want = (years > 0 || Number(g.payYears) > 1) && !isEF(g) ? locked + needFree(goalPath(g, { now, years, target }), { locked, lockedSip }) : target;
    const eq = isEF(g) || years <= 0 && !isRet(g) && !spendsOverYears(g) ? 0 : getGoalAllocation(g, years).equity / 100;
    return { want, eq, years, target };
  }
  function sharePool({ goals, items, now = /* @__PURE__ */ new Date(), reserved = [], setAside = {}, lock = {}, otherKnown = true }) {
    var _a, _b, _c;
    const live2 = (goals || []).filter((g) => g.isActive !== false && validDate2(g.targetDate) && Number(g.targetAmount) > 0);
    const its = [];
    for (const i of (items || []).filter((x) => x.included && x.value > 0)) {
      const parts = (i.parts || []).filter((p) => p.value > 0);
      if (parts.length) parts.forEach((p) => its.push(__spreadProps(__spreadValues({}, i), { id: `${i.id}::${p.key}`, parent: i.id, peq: i.eq, value: p.value, units: p.units, eq: p.eq, cash: !!p.cash, left: p.value })));
      else its.push(__spreadProps(__spreadValues({}, i), { parent: i.id, left: i.value }));
    }
    const take = {};
    const meta = {};
    for (const g of live2) {
      meta[g.goalId] = __spreadProps(__spreadValues({}, goalWant(g, now)), { got: 0, gotSafe: 0, gotEq: 0 });
      take[g.goalId] = {};
    }
    const give = (g, it, x) => {
      if (!(x > 0.5)) return 0;
      const v = Math.min(x, it.left);
      if (!(v > 0.5)) return 0;
      it.left -= v;
      take[g.goalId][it.id] = (take[g.goalId][it.id] || 0) + v;
      const m = meta[g.goalId];
      m.got += v;
      m.gotSafe += v * (1 - it.eq);
      m.gotEq += v * it.eq;
      return v;
    };
    const past = (g) => !isRet(g) && !isEF(g) && yearsTo(g, now) <= 0;
    const pastLast = () => 0;
    const capOrder = live2.slice().sort((a, b) => pastLast(a, b) || isEF(b) - isEF(a) || yearsTo(a, now) - yearsTo(b, now));
    const near = (g) => !isRet(g) && !isEF(g) && yearsTo(g, now) <= NEAR_YEARS;
    const byDate = live2.slice().sort((a, b) => pastLast(a, b) || near(b) - near(a) || isEF(b) - isEF(a) || yearsTo(a, now) - yearsTo(b, now));
    const farFirst = live2.slice().sort((a, b) => pastLast(a, b) || yearsTo(b, now) - yearsTo(a, now));
    const pool = its.filter((i) => i.kind !== "retirement");
    const safeKey = (i) => i.eq + (i.opened ? 0.2 : 0);
    const safeItems = pool.filter((i) => i.eq < 0.5).sort((a, b) => safeKey(a) - safeKey(b));
    const eqItems = pool.filter((i) => i.eq >= 0.5).sort((a, b) => b.eq - a.eq);
    const room = (g) => {
      var _a2;
      const m = meta[g.goalId];
      return Math.max(0, ((_a2 = m.cap) != null ? _a2 : m.want) - m.got);
    };
    const own = (g, it) => !!g.familyMemberName && !!it.owner && norm2(it.owner) === norm2(g.familyMemberName);
    const mineFirst = (g, list) => list.filter((it) => own(g, it)).concat(list.filter((it) => !own(g, it)));
    let ownOnly = false;
    const from = (g, list, amount) => {
      let need = Math.min(amount, room(g));
      for (const it of mineFirst(g, list)) {
        if (need <= 0.5) break;
        if (ownOnly && !own(g, it)) break;
        need -= give(g, it, need);
      }
    };
    const fromSafe = (g, list, safeNeed) => {
      let need = safeNeed;
      for (const it of mineFirst(g, list)) {
        if (need <= 0.5 || room(g) <= 0.5) break;
        const d = 1 - it.eq;
        if (d <= 0) continue;
        need -= give(g, it, Math.min(need / d, room(g))) * d;
      }
    };
    const kept = /* @__PURE__ */ new Set();
    const aside = {};
    const lockGiven = {};
    const usedDrop = {};
    const lockItem = (id) => {
      var _a2, _b2;
      const it = its.find((i) => i.id === id);
      if (it) return it;
      const k = id.indexOf("::"), pid = id.slice(0, k), code = id.slice(k + 2);
      const who = norm2(((_a2 = its.find((i) => i.parent === pid)) == null ? void 0 : _a2.owner) || ((_b2 = (items || []).find((i) => i.id === pid)) == null ? void 0 : _b2.owner));
      return k > 0 && who ? its.find((i) => i.parent !== pid && i.id.slice(i.id.indexOf("::") + 2) === code && norm2(i.owner) === who) : void 0;
    };
    const held2 = {};
    for (const [key, sa] of Object.entries(setAside || {}).filter(([, x]) => (x == null ? void 0 : x.spent) && Array.isArray(x.items)).sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)))) {
      let now2 = 0;
      const rows = [];
      const hold = (it, v) => {
        const x = Math.min(it.left, v);
        if (x > 0.5) {
          it.left -= x;
          now2 += x;
        }
        return x > 0.5 ? x : 0;
      };
      for (const e of sa.items) {
        const it = e.units > 0 ? lockItem(e.id) : its.find((i) => i.id === e.id);
        if (!it) continue;
        if (e.units > 0) {
          const drop2 = Math.max(0, (Number(e.unitsAt) || e.units) - it.units - (usedDrop[e.id] || 0));
          const gone2 = Math.min(e.units, drop2);
          usedDrop[e.id] = (usedDrop[e.id] || 0) + gone2;
          const u = e.units - gone2, px = it.units > 0 ? it.value / it.units : 0;
          const v2 = u > 1e-4 && px > 0 ? hold(it, Math.min(u, it.units) * px) : 0;
          if (v2) rows.push({ id: it.id, kind: "units", units: u, value: v2, eq: it.eq });
          continue;
        }
        const base = Number(e.value) || 0;
        const drop = Math.max(0, (Number(e.total) || base) - it.value - (usedDrop[e.id] || 0));
        const gone = Math.min(base, drop);
        usedDrop[e.id] = (usedDrop[e.id] || 0) + gone;
        const v = hold(it, base - gone);
        if (v) rows.push({ id: e.id, kind: "other", value: v });
      }
      held2[key] = { spent: true, goalId: sa.goalId, goalName: sa.goalName, date: sa.date, now: now2, rows };
    }
    const dayOfLock = (g) => {
      var _a2;
      return String(((_a2 = setAside == null ? void 0 : setAside[g.goalId]) == null ? void 0 : _a2.date) || "");
    };
    for (const g of live2.slice().sort((a, b) => dayOfLock(a).localeCompare(dayOfLock(b)))) {
      const sa = setAside == null ? void 0 : setAside[g.goalId];
      if (!sa || sa.spent || !Array.isArray(sa.items) || !sa.items.length) continue;
      const multi = spendsOverYears(g);
      const st = lock == null ? void 0 : lock[g.goalId];
      const given = lockGiven[g.goalId] = {};
      const left = (st == null ? void 0 : st.units) || Object.fromEntries(sa.items.filter((e) => e.units > 0).map((e) => [e.id, Number(e.units)]));
      let was = 0, now2 = 0, withdrawn = Number(st == null ? void 0 : st.withdrawn) || 0, cashLeft = 0;
      const rows = [];
      for (const e of sa.items) {
        const base = Number(e.value) || 0;
        was += base;
        if (e.units > 0) continue;
        const it = its.find((i) => i.id === e.id);
        if (!it) {
          if (otherKnown) withdrawn += base;
          else cashLeft += base;
          rows.push({ id: e.id, kind: "other", locked: base, value: 0, gone: otherKnown ? base : 0 });
          continue;
        }
        const drop = Math.max(0, (Number(e.total) || base) - it.value - (usedDrop[e.id] || 0));
        const gone = Math.min(base, drop);
        usedDrop[e.id] = (usedDrop[e.id] || 0) + gone;
        withdrawn += gone;
        const v = give(g, it, Math.min(it.left, base - gone));
        now2 += v;
        cashLeft += base - gone;
        given[e.id] = (given[e.id] || 0) + v;
        rows.push({ id: e.id, kind: "other", locked: base, value: v, gone });
      }
      for (const [id, u] of Object.entries(left)) {
        if (!(u > 1e-4)) continue;
        const it = lockItem(id);
        const px = it && it.units > 0 ? it.value / it.units : 0;
        const v = px > 0 ? give(g, it, Math.min(it.left, Math.min(u, it.units) * px)) : 0;
        now2 += v;
        if (it) given[it.id] = (given[it.id] || 0) + v;
        rows.push({ id: it ? it.id : id, kind: "units", units: u, value: v, eq: it ? it.eq : 0, moved: !sa.items.some((e) => e.id === id) });
      }
      withdrawn = Math.round(withdrawn);
      const unitsLeft = Object.values(left).reduce((t, u) => t + (u > 1e-4 ? u : 0), 0);
      const need = lockNeed(g);
      const done = withdrawn > 0 && (withdrawn >= need * 0.98 || unitsLeft <= 1e-3 && cashLeft < 1);
      aside[g.goalId] = {
        was,
        now: now2,
        withdrawn,
        need,
        done,
        goneShare: was > 0 ? Math.min(1, withdrawn / was) : 0,
        date: sa.date,
        rows: rows.sort((a, b) => {
          var _a2, _b2;
          return ((_a2 = a.eq) != null ? _a2 : 0) - ((_b2 = b.eq) != null ? _b2 : 0) || b.value - a.value;
        }),
        sales: (st == null ? void 0 : st.sales) || [],
        moved: (st == null ? void 0 : st.moved) || []
      };
      if (multi) meta[g.goalId].want = Math.max(0, meta[g.goalId].want - withdrawn);
      else {
        meta[g.goalId].want = Math.max(0, meta[g.goalId].want - withdrawn);
        if (need - now2 - withdrawn <= Math.max(1e3, need * 0.01)) kept.add(g.goalId);
      }
    }
    for (const g of live2.filter(past)) {
      if (kept.has(g.goalId) || aside[g.goalId]) continue;
      const ms = (reserved || []).filter((m) => m.goalId === g.goalId && Number(m.allocationPct) > 0);
      if (!ms.length) continue;
      kept.add(g.goalId);
      for (const m of ms) {
        const subs = its.filter((i) => i.parent === m.portfolioId).sort((x, y) => x.eq - y.eq);
        let need = subs.reduce((t, it) => t + it.value, 0) * Number(m.allocationPct) / 100;
        for (const it of subs) {
          if (need <= 0.5) break;
          need -= give(g, it, Math.min(it.left, need));
        }
      }
    }
    const open = (g) => !kept.has(g.goalId);
    const rets = byDate.filter(isRet);
    const retOf = (it) => rets.find((g) => own(g, it)) || rets[0];
    const lockedSip = {};
    for (const it of its.filter((i) => i.kind === "retirement")) {
      const g = retOf(it);
      if (g) {
        const v = give(g, it, it.left);
        lockedSip[g.goalId] = (lockedSip[g.goalId] || 0) + (Number(it.monthly) || 0) * (it.value > 0 ? v / it.value : 0);
      }
    }
    for (const g of rets) {
      const m = meta[g.goalId];
      if (m.got > 0 && open(g)) m.want = goalWant(g, now, { locked: m.got, lockedSip: lockedSip[g.goalId] || 0 }).want;
    }
    const hasRetired = (g) => !!g && isRet(g) && yearsTo(g, now) <= 0;
    for (const it of its.filter((i) => i.fromRetirement && !hasRetired(retOf(i)))) {
      const g = retOf(it);
      if (g) {
        const m = meta[g.goalId];
        give(g, it, Math.max(0, m.want - m.got));
      }
    }
    for (const it of its.filter((i) => i.kidGoal)) for (const g of byDate) {
      if (open(g) && own(g, it)) give(g, it, Math.min(it.left, room(g)));
    }
    let avail = its.filter((i) => i.kind !== "retirement").reduce((t, i) => t + i.left, 0);
    for (const [g, share] of paidInOrder(capOrder, now)) {
      if (!open(g)) continue;
      const m = meta[g.goalId], cap = (_a = m.cap) != null ? _a : m.got;
      const x = Math.min(avail, Math.max(0, m.want * share - cap));
      m.cap = cap + x;
      avail -= x;
    }
    for (const g of rets.filter((r) => hasRetired(r) && open(r))) {
      from(g, pool.filter((i) => i.cash), Math.max(0, getRetirementExpenseBasis(g, now).monthlyExpense * INCOME_MONTHS));
      for (const it of its.filter((i) => i.fromRetirement && retOf(i) === g)) give(g, it, room(g));
    }
    for (const g of byDate) {
      if (!open(g)) continue;
      const m = meta[g.goalId];
      fromSafe(g, safeItems, m.want * (1 - m.eq) - m.gotSafe);
    }
    for (const round of [true, false]) {
      ownOnly = round;
      for (const g of farFirst) {
        if (isEF(g) || !open(g)) continue;
        const m = meta[g.goalId];
        from(g, eqItems, m.want * m.eq - m.gotEq);
      }
    }
    ownOnly = false;
    for (const g of byDate) {
      if (!open(g)) continue;
      const m = meta[g.goalId];
      from(g, isEF(g) ? safeItems : m.eq < 0.5 ? [...safeItems, ...eqItems] : [...eqItems, ...safeItems], m.want - m.got);
    }
    for (const g of byDate) {
      if (isEF(g) || !open(g)) continue;
      const m = meta[g.goalId];
      if (m.got < m.want - 0.5) {
        m.cap = Math.max((_b = m.cap) != null ? _b : 0, m.want);
        from(g, m.eq < 0.5 ? [...safeItems, ...eqItems] : [...eqItems, ...safeItems], m.want - m.got);
      }
    }
    for (const [gid, a] of Object.entries(aside)) {
      const g = live2.find((x) => x.goalId === gid);
      if (!g || kept.has(gid) || spendsOverYears(g)) continue;
      for (const [id, v] of Object.entries(take[gid])) {
        const extra2 = v - (((_c = lockGiven[gid]) == null ? void 0 : _c[id]) || 0);
        if (!(extra2 > 0.5)) continue;
        const it = its.find((i) => i.id === id);
        if (!it) continue;
        const u = it.units > 0 ? extra2 / it.value * it.units : 0;
        const same = a.rows.find((x) => x.id === id);
        if (same) {
          same.value += extra2;
          if (u) same.units = (Number(same.units) || 0) + u;
          same.topUp = (same.topUp || 0) + extra2;
        } else a.rows.push(u ? { id, kind: "units", units: u, value: extra2, eq: it.eq, topUp: extra2 } : { id, kind: "other", locked: extra2, value: extra2, gone: 0, topUp: extra2 });
        a.now += extra2;
        a.topUp = (a.topUp || 0) + extra2;
      }
      a.rows.sort((x, y) => {
        var _a2, _b2;
        return ((_a2 = x.eq) != null ? _a2 : 0) - ((_b2 = y.eq) != null ? _b2 : 0) || y.value - x.value;
      });
    }
    const bySub = {};
    for (const g of live2) bySub[g.goalId] = Object.entries(take[g.goalId]).map(([id, v]) => {
      const it = its.find((i) => i.id === id);
      return { id, value: Math.round(v), units: it && it.units > 0 ? Math.round(v / it.value * it.units * 1e4) / 1e4 : 0, eq: it ? it.eq : 0, total: it ? Math.round(it.value) : 0 };
    }).filter((x) => x.value > 0);
    const itemOf = Object.fromEntries((items || []).map((i) => [i.id, i]));
    const parentOf = Object.fromEntries(its.map((i) => [i.id, i.parent]));
    for (const g of live2) {
      const t = {};
      for (const [id, v] of Object.entries(take[g.goalId])) {
        const p = parentOf[id] || id;
        t[p] = (t[p] || 0) + v;
      }
      take[g.goalId] = t;
    }
    const mappings = [];
    for (const g of live2) for (const [id, v] of Object.entries(take[g.goalId])) {
      const it = itemOf[id];
      if (!it || !(it.value > 0)) continue;
      const pct = Math.round(v / it.value * 1e4) / 100;
      if (pct >= 0.01) mappings.push({ goalId: g.goalId, portfolioId: id, allocationPct: pct, investmentType: it.type });
    }
    const freeIts = its.filter((i) => i.kind !== "retirement" && i.left > 0.5);
    const extra = freeIts.reduce((t, i) => t + i.left, 0);
    const extraEq = freeIts.reduce((t, i) => t + i.left * i.eq, 0);
    const ex = {};
    for (const i of freeIts) {
      const e = ex[i.parent] || (ex[i.parent] = { id: i.parent, name: i.name, type: i.type, value: 0, eqv: 0, opened: !!i.opened });
      e.value += i.left;
      e.eqv += i.left * i.eq;
    }
    const extraItems = Object.values(ex).map((e) => ({ id: e.id, name: e.name, type: e.type, value: e.value, eq: e.value > 0 ? e.eqv / e.value : 0, opened: e.opened }));
    return { mappings, take, bySub, aside, held: held2, byGoal: meta, left: its.reduce((t, i) => t + i.left, 0), extra, extraEq, extraItems };
  }
  function paidInOrder(goals, now = /* @__PURE__ */ new Date()) {
    const rets = goals.filter(isRet), out = [];
    goals.forEach((g, i) => {
      if (isRet(g)) return;
      const lastPay = Math.max(0, yearsTo(g, now)) + Math.max(1, Number(g.payYears) || 1) - 1;
      for (const r of rets) if (goals.indexOf(r) < i) {
        const s = livingShare(r, lastPay - Math.max(0, yearsTo(r, now)), now);
        if (s > 0) out.push([r, s]);
      }
      out.push([g, 1]);
    });
    return [...out, ...rets.map((r) => [r, 1])];
  }

  // src/utils/goalPlan.js
  var BAND = 5;
  var YEAR_MS6 = 365.25 * 24 * 60 * 60 * 1e3;
  var SAFE_MAX = 0.2;
  var EQ_MIN = 0.7;
  var monthlyRate = (r) => Math.pow(1 + Math.max(0, r), 1 / 12) - 1;
  var round500 = (x) => Math.ceil(x / 500) * 500;
  function splitSip({ att, amount, mfHoldings }) {
    if (!(amount > 0)) return [];
    const items = ((att == null ? void 0 : att.items) || []).filter((it) => it.kind === "mf" && it.value > 0);
    if (!items.length) return [];
    const byP = {};
    for (const it of items) (byP[it.portfolioId] = byP[it.portfolioId] || []).push(it);
    const total = items.reduce((t, it) => t + it.value, 0);
    let parts = [];
    for (const [pid, its] of Object.entries(byP)) {
      const M = amount * its.reduce((t, it) => t + it.value, 0) / total;
      const all = (mfHoldings || []).filter((h) => h.portfolioId === pid);
      const tsum = all.reduce((t, h) => t + (Number(h.targetAllocationPct) || 0), 0);
      if (tsum >= 99 && tsum <= 101) {
        const tg = all.filter((h) => (Number(h.targetAllocationPct) || 0) > 0 && !h.sipRestricted);
        const ts = tg.reduce((t, h) => t + Number(h.targetAllocationPct), 0);
        const V = tg.reduce((t, h) => t + (Number(h.currentValue) || 0), 0);
        const after = V + M;
        const gap = tg.map((h) => Math.max(0, Number(h.targetAllocationPct) / ts * after - (Number(h.currentValue) || 0)));
        const G = gap.reduce((t, x) => t + x, 0);
        if (G >= M) tg.forEach((h, i) => {
          if (gap[i] > 0) parts.push({ fund: h, w: M * gap[i] / G });
        });
        else {
          const rest2 = M - G;
          tg.forEach((h, i) => parts.push({ fund: h, w: gap[i] + rest2 * (Number(h.targetAllocationPct) / ts) }));
        }
      } else {
        const ok = its.filter((it) => {
          var _a;
          return !((_a = it.holding) == null ? void 0 : _a.sipRestricted);
        });
        const v = ok.reduce((t, it) => t + it.value, 0);
        for (const it of ok) parts.push({ fund: it.holding, w: M * it.value / v });
      }
    }
    const merged = {};
    for (const x of parts) {
      if (!(x.w > 0)) continue;
      const k = x.fund.portfolioId + "::" + (x.fund.schemeCode || x.fund.fundCode);
      merged[k] = merged[k] ? __spreadProps(__spreadValues({}, merged[k]), { w: merged[k].w + x.w }) : __spreadValues({}, x);
    }
    parts = Object.values(merged);
    for (let guard = 0; guard < 20; guard++) {
      const W2 = parts.reduce((t, x) => t + x.w, 0);
      const small = parts.filter((x) => x.w / W2 * amount < 500);
      if (!small.length || small.length === parts.length) break;
      parts = parts.filter((x) => !small.includes(x));
    }
    const W = parts.reduce((t, x) => t + x.w, 0);
    const out = parts.map((x) => ({ fund: x.fund, amount: Math.floor(x.w / W * amount / 100) * 100 })).sort((a, b) => b.amount - a.amount);
    const rest = amount - out.reduce((t, x) => t + x.amount, 0);
    if (out.length) out[0].amount += rest;
    return out.filter((x) => x.amount > 0);
  }
  function sipForAmount({ amountToday, years, annualReturn }) {
    if (!(amountToday > 0) || !(years > 0)) return 0;
    const rm = monthlyRate(annualReturn), n = Math.max(1, Math.round(years * 12));
    const fv = amountToday * Math.pow(1 + annualReturn, years);
    const factor = rm > 0 ? (Math.pow(1 + rm, n) - 1) / rm : n;
    return round500(fv / factor);
  }
  function projectValue({ has, sip, annualReturn, years }) {
    if (!(years > 0)) return has;
    const rm = monthlyRate(annualReturn), n = Math.round(years * 12);
    return has * Math.pow(1 + annualReturn, years) + (rm > 0 ? sip * (Math.pow(1 + rm, n) - 1) / rm : sip * n);
  }
  var navOf = (h) => Number(h.currentNav) || (Number(h.currentValue) || 0) / (Number(h.units) || 1) || 0;
  function switchSteps({ att, targetEq, mfHoldings, eqOf }) {
    const total = (att == null ? void 0 : att.total) || 0;
    if (!(total > 0)) return [];
    const actual = att.equity / total;
    const diff = actual - targetEq;
    if (Math.abs(diff) * 100 < BAND) return [];
    const out = [];
    let remaining = Math.abs(diff) * total;
    const over = diff > 0;
    const items = att.items.filter((it) => it.kind === "mf" && it.value > 0).filter((it) => over ? it.eq > SAFE_MAX : it.eq < EQ_MIN).sort((a, b) => over ? b.eq - a.eq || b.value - a.value : a.eq - b.eq || b.value - a.value);
    for (const it of items) {
      if (remaining < 500) break;
      const pool = (mfHoldings || []).filter((h) => h.portfolioId === it.portfolioId && Number(h.units) > 0);
      const dest = pool.filter((h) => over ? eqOf(h) <= SAFE_MAX : eqOf(h) >= EQ_MIN).sort((a, b) => (Number(b.currentValue) || 0) - (Number(a.currentValue) || 0))[0] || null;
      const destEq = dest ? eqOf(dest) : over ? 0 : 1;
      const perRupee = over ? it.eq - destEq : destEq - it.eq;
      if (perRupee <= 0.05) continue;
      const sellValue = Math.min(it.value, remaining / perRupee);
      const nav = navOf(it.holding);
      const maxUnits = (Number(it.holding.units) || 0) * (it.fraction || 1);
      const units = nav > 0 ? Math.min(maxUnits, sellValue / nav) : null;
      out.push({ portfolioId: it.portfolioId, from: it.holding, to: dest, sellValue, units, nav, buyValue: sellValue });
      remaining -= sellValue * perRupee;
    }
    return out;
  }
  var isLockedItem = (it) => it.kind === "other" && otherKind(it.holding) === "retirement";
  function shareStream(plans, streamAt, efRate = 0) {
    const order = plans.filter((p) => !p.ef && !p.due && p.years > 0).sort((a, b) => a.years - b.years);
    const used = new Float64Array(Math.max(13, order.reduce((m, p) => Math.max(m, p.path.n), 0)) + 2);
    if (efRate > 0) for (let k = 1; k <= 12; k++) used[k] = Math.min(streamAt(k), efRate);
    for (const p of order) {
      const n = p.path.n, avail = new Float64Array(n + 1);
      for (let k = 1; k <= n; k++) avail[k] = Math.max(0, streamAt(k) - used[k]);
      const cap = capToCover(p.path, __spreadProps(__spreadValues({}, p.flow), { sip: avail }));
      p.flow = __spreadProps(__spreadValues({}, p.flow), { sip: avail, cap });
      for (let k = 1; k <= n; k++) used[k] += Math.min(avail[k], cap);
    }
    return used;
  }
  function buildGoalPlan({ goals, attribution, mfHoldings, mappings, eqOf, now = /* @__PURE__ */ new Date(), pool = false, stream = 0, sipMonths = Infinity, debtStream = 0 }) {
    var _a;
    const plusUntil = pool && sipMonths > 0 ? sipMonths : Infinity;
    const plans = (goals || []).filter((g) => g.targetDate && Number.isFinite(new Date(g.targetDate).getTime())).map((g) => {
      const toDate2 = Math.max(0, (new Date(g.targetDate) - now) / YEAR_MS6);
      const ef = g.goalType === "Emergency Fund";
      const years = ef ? pool ? Math.max(1, toDate2) : toDate2 < 1 / 12 ? 1 : toDate2 : toDate2;
      const r = Number(g.expectedCAGR) || 0.12;
      const target = Number(g.targetAmount) || 0;
      const att = (attribution == null ? void 0 : attribution[g.goalId]) || { total: 0, equity: 0, items: [] };
      const plannedSip = Number(g.monthlyInvestment) || 0;
      const has = att.total > 0 || pool ? att.total : Number(g.currentValue) || 0;
      const isRet2 = g.goalType === "Retirement", multi = spendsOverYears(g);
      const rec = __spreadValues({}, years > 0 || isRet2 || multi ? getGoalAllocation(g, years) : { equity: 0 });
      const bucketMode = isRet2 && followsBucketPlan(g.goalType, years);
      const eqNow = att.total > 0 ? Math.round(att.equity / att.total * 100) : null;
      const lockSoon = !isRet2 && !ef && years > 0 && years * 365.25 <= LOCK_DAYS;
      const due = years <= 0 || lockSoon;
      if (due && !isRet2 && !multi) rec.equity = 0;
      const lockedItems = (att.items || []).filter(isLockedItem);
      const locked = Math.min(has, lockedItems.reduce((t, it) => t + (Number(it.value) || 0), 0));
      const lockedSip = itemsMonthly(lockedItems);
      const ownSip = itemsMonthly(att.items);
      const path = goalPath(g, { now, years, target });
      const flow = { free: has - locked, locked, lockedSip, sip: pool ? 0 : Math.max(0, ownSip - lockedSip), cap: Infinity, plus: 0, plusUntil };
      return { goal: g, plannedSip, years, yearsLeft: Math.ceil(years - 1e-9), r, target, has, eqNow, eqTarget: rec.equity, bucketMode, isRet: isRet2, ef, multi, due, lockSoon, locked, lockedSip, ownSip, path, flow, att };
    });
    const parts = !pool ? [] : Array.isArray(stream) ? stream.filter((x) => x && x.amount > 0) : [{ amount: Math.max(0, Number(stream) || 0), months: Infinity }];
    const streamAt = (k) => parts.reduce((t, x) => {
      var _a2;
      return t + (k <= ((_a2 = x.months) != null ? _a2 : Infinity) ? x.amount : 0);
    }, 0);
    const S = streamAt(1);
    const efp = pool ? plans.find((p) => p.ef) : null;
    const efShort = efp ? Math.max(0, efp.target - efp.has) : 0;
    const efFills = efShort > Math.max(1e3, 0.02 * ((efp == null ? void 0 : efp.target) || 0)) && 12 * Math.max(0, Number(debtStream) || 0) >= efShort - 1;
    const used = pool ? shareStream(plans, streamAt, efFills ? efShort / 12 : 0) : null;
    for (const p of plans) {
      const { path, flow, years, target, has, isRet: isRet2, ef, multi, due, locked, lockedSip } = p;
      let need;
      if (pool && ef || due && !multi) need = target;
      else if (due) need = locked + needFree(path, { locked, lockedSip });
      else {
        const f = needFree(path, flow);
        need = f > 0 ? locked + f : locked > 0 ? lockedNeed(path, flow) : 0;
      }
      const gap = has - need;
      const tol = Math.max(1e3, 0.02 * need);
      const achieved = pool && years > 0 && target > 0 && has >= target * 0.98;
      let state = due ? "due" : achieved ? "achieved" : gap < -tol ? "short" : gap > tol ? "extra" : "onplan";
      let fillMonths = 0;
      if (ef && efFills && state === "short") {
        state = "filling";
        fillMonths = Math.max(1, Math.ceil(-gap / Math.max(1, Number(debtStream) || 0)));
      }
      const sip = Math.round(pool ? (typeof flow.sip === "number" ? 0 : Math.min(flow.sip[1] || 0, flow.cap)) + lockedSip : p.ownSip);
      const steps = [];
      if (pool) {
        if (state === "due" && has > 0 && !isRet2) steps.push({ t: "ready" });
      } else if (!p.bucketMode && years > 0 && p.eqNow !== null) {
        for (const sw of switchSteps({ att: p.att, targetEq: p.eqTarget / 100, mfHoldings, eqOf })) steps.push(__spreadValues({ t: "switch" }, sw));
      }
      if (p.bucketMode) steps.push({ t: "buckets" });
      let addSip = 0;
      if (state === "short") {
        addSip = round500(pool && ef ? -gap / Math.max(1, Math.min(12, plusUntil)) : sipToCover(path, flow) || 0);
        const wantEq = p.eqTarget >= 50;
        const split = splitSip({ att: p.att, amount: addSip, mfHoldings });
        const sipFund = split.length ? split[0].fund : ((_a = (p.att.items || []).filter((it) => it.kind === "mf" && (wantEq ? it.eq >= EQ_MIN : it.eq <= SAFE_MAX)).sort((a, b) => b.value - a.value)[0]) == null ? void 0 : _a.holding) || null;
        steps.push({ t: "sip", amount: addSip, lump: -gap, sipFrom: sip, sipTo: sip + addSip, fund: sipFund, wantEq, split });
      }
      const sipNeeded = years > 0 ? round500(sipToCover(path, { free: flow.free, locked, lockedSip, plusUntil }) || 0) : 0;
      Object.assign(p, { sip, sipNeeded, need, gap, state, fillMonths, steps, addSip, lumpToday: state === "short" ? -gap : 0 });
    }
    const donors = pool ? [] : plans.filter((p) => p.state === "extra" && p.sip > 0 && p.years > 0);
    for (const rcv of plans.filter((p) => p.addSip > 0).sort((a, b) => a.years - b.years)) {
      for (const d of donors) {
        const free = Math.min(d.sip - (d.moved || 0), sipForAmount({ amountToday: d.gap, years: d.years, annualReturn: d.r }) - (d.moved || 0));
        const take = Math.min(free, rcv.addSip - (rcv.fromOthers || 0));
        if (take < 500) continue;
        d.moved = (d.moved || 0) + take;
        rcv.fromOthers = (rcv.fromOthers || 0) + take;
        d.steps.push({ t: "move", amount: take, to: rcv.goal, sipFrom: d.sip, sipTo: d.sip - d.moved });
        const s = rcv.steps.find((x) => x.t === "sip");
        if (s) (s.from = s.from || []).push({ goal: d.goal, amount: take });
      }
    }
    plans.forEach((p) => {
      const realSteps = p.steps.filter((s) => s.t !== "buckets");
      p.status = p.state === "short" && p.years <= 3 ? "off" : realSteps.length ? "step" : "good";
      p.road = goalRoad(p);
    });
    plans.sort((a, b) => a.years - b.years);
    return { goals: plans, portfolios: portfolioView({ plans, mappings }), stream: S, spareSip: used ? Math.max(0, S - used[1]) : 0, streamAt, sipMonths: plusUntil, efRate: efFills ? efShort / 12 : 0 };
  }
  function portfolioView({ plans, mappings }) {
    const byP = {};
    for (const p of plans) for (const it of p.att.items || []) {
      const e = byP[it.portfolioId] = byP[it.portfolioId] || { portfolioId: it.portfolioId, value: 0, equity: 0, need: 0, goals: {} };
      e.value += it.value;
      e.equity += it.value * it.eq;
      const gg = e.goals[p.goal.goalId] = e.goals[p.goal.goalId] || { goal: p.goal, value: 0, targetPct: p.eqTarget };
      gg.value += it.value;
    }
    return Object.values(byP).map((e) => {
      const goals = Object.values(e.goals).sort((a, b) => a.targetPct - b.targetPct);
      const targetPct = e.value > 0 ? Math.round(goals.reduce((s, g) => s + g.value * g.targetPct, 0) / e.value) : null;
      return { portfolioId: e.portfolioId, value: e.value, equityPct: e.value > 0 ? Math.round(e.equity / e.value * 100) : null, targetPct, goals, linkedGoals: (mappings || []).filter((m) => m.portfolioId === e.portfolioId).length };
    }).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  }
  function goalRoad(p, nowYear = (/* @__PURE__ */ new Date()).getFullYear()) {
    const g = p.goal, endYear = new Date(g.targetDate).getFullYear();
    const sip = p.sip + (p.addSip || 0) - (p.moved || 0);
    const stops = [{ k: "today", y: nowYear, yl: Math.max(0, endYear - nowYear), v: p.has, eq: p.eqTarget }];
    let held2 = p.eqTarget, quiet = [];
    const flush = () => {
      if (quiet.length) {
        stops.push({ k: "quiet", y0: quiet[0].y, y: quiet[quiet.length - 1].y, eq0: quiet[0].eq, eq: quiet[quiet.length - 1].eq });
        quiet = [];
      }
    };
    const val = (y) => projectValue({ has: p.has, sip, annualReturn: p.r, years: y - nowYear });
    let bucket = null;
    if (p.isRet) {
      const exp = getRetirementExpenseBasis(g);
      bucket = { monthly: exp.monthlyExpense, income: exp.monthlyExpense * 24, stability: exp.monthlyExpense * 60 };
    }
    for (let y = nowYear + 1; y <= endYear; y++) {
      const yl = endYear - y;
      if (y === endYear) {
        flush();
        stops.push({ k: "goal", y, yl: 0, v: Math.max(val(y), 0), target: p.target, bucket });
        break;
      }
      if (p.isRet && yl <= 5) {
        flush();
        if (!stops.find((s) => s.k === "bucket")) stops.push({ k: "bucket", y0: y, y: endYear - 1, yl, v: val(endYear - 1), quarters: (endYear - y) * 4, bucket });
        continue;
      }
      const eq = years2eq(g, yl);
      if (p.isRet && yl === 10) {
        flush();
        stops.push({ k: "ease", y, yl, v: val(y), eq: 75, eq0: 85 });
        continue;
      }
      if (held2 - eq >= BAND) {
        flush();
        stops.push({ k: "safer", y, yl, v: val(y), eq0: held2, eq, amount: val(y) * (held2 - eq) / 100 });
        held2 = eq;
        continue;
      }
      quiet.push({ y, eq });
    }
    if (p.isRet) stops.push({ k: "spend", y: endYear + 1, bucket });
    return stops;
  }
  var years2eq = (g, yl) => getGoalAllocation(g, Math.max(0.01, yl)).equity;

  // src/utils/familyTax.js
  var LTCG_FREE = 125e3;
  var LTCG_RATE = 0.125;
  var STCG_RATE = 0.2;
  var DAY3 = 864e5;
  function parseD(s) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(s || "").trim());
    const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  function lotsOf(txns, today = /* @__PURE__ */ new Date()) {
    const lots = [];
    [...txns || []].map((t) => {
      const u = Number(t.units) || 0;
      const p = Number(t.price) || (u > 0 && Number(t.totalAmount || t.amount) ? Number(t.totalAmount || t.amount) / u : 0);
      return { d: parseD(t.date), u, p, sell: String(t.type || "").toUpperCase() !== "BUY" };
    }).filter((t) => t.d && t.u > 0).sort((a, b) => a.d - b.d).forEach((t) => {
      if (!t.sell) {
        lots.push({ d: t.d, u: t.u, p: t.p });
        return;
      }
      let u = t.u;
      while (u > 1e-6 && lots.length) {
        const l = lots[0], k = Math.min(u, l.u);
        l.u -= k;
        u -= k;
        if (l.u <= 1e-6) lots.shift();
      }
    });
    const old = lots.filter((l) => (today - l.d) / DAY3 >= 365);
    const sum = (ls, f) => ls.reduce((t, l) => t + f(l), 0);
    return { units: sum(lots, (l) => l.u), oldUnits: sum(old, (l) => l.u), cost: sum(lots, (l) => l.u * l.p), oldCost: sum(old, (l) => l.u * l.p) };
  }
  function taxInfo({ mfHoldings, mfTransactions, today = /* @__PURE__ */ new Date() }) {
    const byKey = {};
    for (const t of mfTransactions || []) (byKey[`${t.portfolioId}::${t.fundCode}`] = byKey[`${t.portfolioId}::${t.fundCode}`] || []).push(t);
    const out = {};
    for (const h of mfHoldings || []) {
      const code = String(h.schemeCode || h.fundCode || ""), key = `${h.portfolioId}::${code}`;
      const nav = Number(h.currentNav) || (Number(h.currentValue) || 0) / (Number(h.units) || 1) || 0;
      const avg = Number(h.avgNav) || ((Number(h.units) || 0) > 0 ? (Number(h.investment) || 0) / Number(h.units) : 0);
      const gain = (cost, units) => nav > 0 && units > 0 ? Math.max(0, (units * nav - cost) / (units * nav)) : 0;
      const L3 = byKey[key] ? lotsOf(byKey[key], today) : null;
      if (!L3 || !(L3.units > 0)) {
        out[key] = { oldShare: 1, gOld: avg > 0 && nav > 0 ? Math.max(0, 1 - avg / nav) : 0, gNew: 0 };
        continue;
      }
      const young = L3.units - L3.oldUnits;
      out[key] = { oldShare: Math.min(1, L3.oldUnits / L3.units), gOld: gain(L3.oldCost, L3.oldUnits), gNew: gain(L3.cost - L3.oldCost, young) };
    }
    return out;
  }
  function taxOn({ ltGain = 0, stGain = 0 }) {
    return Math.max(0, ltGain - LTCG_FREE) * LTCG_RATE + Math.max(0, stGain) * STCG_RATE;
  }

  // src/utils/familyPlan.js
  var FAMILY_BAND = 10;
  var isLocked = (h) => /elss/i.test(h.category || "") || /\b(elss|tax ?saver)\b/i.test(h.fundName || "");
  var navOf2 = (h) => Number(h.currentNav) || (Number(h.currentValue) || 0) / (Number(h.units) || 1) || 0;
  function familyPlan({ plans, mfHoldings, included, cashItems = [], eqOf, lockedIds = /* @__PURE__ */ new Set(), ownerOf = null, taxOf = null, lockedRs = {}, efCredit = 0 }) {
    var _a;
    const eqHeld = (p) => {
      var _a2;
      return Math.max(0, (((_a2 = p.att) == null ? void 0 : _a2.equity) || 0) - (p.ef ? Math.max(0, efCredit) : 0));
    };
    const buckets = (plans || []).filter((p) => p.has > 0 && p.bucketMode);
    const live2 = (plans || []).filter((p) => p.has > 0 && !p.bucketMode);
    const per = live2.map((p) => {
      var _a2;
      const items = ((_a2 = p.att) == null ? void 0 : _a2.items) || [];
      const locked2 = items.filter((it) => lockedIds.has(it.portfolioId)).reduce((t, it) => t + it.value, 0);
      const want = Math.min(p.has - locked2, p.has * (p.eqTarget || 0) / 100);
      const have = eqHeld(p);
      return { p, items, gap: have - want, locked: locked2, want, have };
    });
    const P = live2.reduce((t, p) => t + p.has, 0);
    const haveE = live2.reduce((t, p) => t + eqHeld(p), 0);
    let needAll = 0, needE = 0;
    for (const p of (plans || []).filter((q) => !q.bucketMode)) {
      const need = Math.max(p.has || 0, p.need || 0);
      if (!(need > 0)) continue;
      const lk = (((_a = p.att) == null ? void 0 : _a.items) || []).filter((it) => lockedIds.has(it.portfolioId)).reduce((t, it) => t + it.value, 0);
      needAll += need;
      needE += Math.min(need - lk, need * (p.eqTarget || 0) / 100);
    }
    const overE = haveE - needE, overD = P - haveE - (needAll - needE);
    const gapAll = overE > 0 ? overE : overD > 0 ? -overD : 0;
    const locked = per.reduce((t, x) => t + x.locked, 0);
    const split = {
      eqNeed: haveE - gapAll,
      eqHave: haveE,
      locked,
      debtNeed: P - locked - (haveE - gapAll),
      debtHave: P - locked - haveE,
      buckets: buckets.reduce((t, p) => t + p.has, 0),
      bucketGoals: buckets.map((p) => p.goal)
    };
    const out = { P, haveEq: P ? haveE / P * 100 : 0, needEq: P ? (haveE - gapAll) / P * 100 : 0, gap: gapAll, steps: [], split };
    if (!(P > 0) || Math.abs(gapAll) / P * 100 < FAMILY_BAND) {
      out.status = "ok";
      return out;
    }
    const tooMuchEq = gapAll > 0;
    const givers = per.filter((x) => {
      var _a2;
      return tooMuchEq ? x.gap > 0 : x.gap < 0 && ((_a2 = x.p.years) != null ? _a2 : 99) > 5;
    });
    const share = {};
    for (const x of givers) for (const it of x.items) if (it.kind === "mf" && !lockedIds.has(it.portfolioId)) {
      const k = it.portfolioId + "::" + (it.holding.schemeCode || it.holding.fundCode);
      share[k] = Math.min(1, (share[k] || 0) + (it.fraction || 0));
    }
    const keyOf2 = (h) => h.portfolioId + "::" + (h.schemeCode || h.fundCode);
    const giveGap = givers.reduce((t, x) => t + Math.abs(x.gap), 0);
    const cashOf = {};
    for (const x of givers) for (const it of x.items) if (it.kind === "other") cashOf[it.portfolioId] = (cashOf[it.portfolioId] || 0) + it.value;
    const myCash = cashItems.map((c) => __spreadProps(__spreadValues({}, c), { value: Math.min(c.value, cashOf[c.id] || 0) })).filter((c) => c.value > 0);
    const pv = {};
    const H = (mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0);
    for (const h of H) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0);
    const F = H.map((h) => {
      const v = Number(h.currentValue) || 0, t = Number(h.targetAllocationPct) || 0, sh = share[keyOf2(h)] || 0, free = Math.max(0, v - (Number(lockedRs[keyOf2(h)]) || 0));
      const cur = pv[h.portfolioId] > 0 ? v / pv[h.portfolioId] * 100 : 0;
      return { h, v, mine: Math.min(v * sh, free), sh, eq: eqOf(h), sip: (Number(h.ongoingSIP) || 0) * sh, sipAll: Number(h.ongoingSIP) || 0, over: t > 0 ? cur - t : 0, overRs: t > 0 ? Math.max(0, v - t / 100 * pv[h.portfolioId]) * sh : 0, underRs: t > 0 ? Math.max(0, t / 100 * pv[h.portfolioId] - v) : 0 };
    });
    const start = Math.min(Math.abs(gapAll), giveGap);
    let left = start;
    const band = FAMILY_BAND / 100 * P;
    const fromKind = (f) => (tooMuchEq ? f.eq >= 0.5 : f.eq < 0.5) && f.sh > 0;
    const toKind = (f) => tooMuchEq ? f.eq < 0.5 : f.eq >= 0.5;
    const destIn = (pid, mode = "lump") => F.filter((f) => toKind(f) && !(mode === "sip" ? f.h.sipRestricted : f.h.lumpsumRestricted) && (!pid || f.h.portfolioId === pid)).sort((a, b) => b.underRs - a.underRs || b.v - a.v)[0] || null;
    const sipFrom = F.filter((f) => fromKind(f) && f.sip >= 500).sort((a, b) => b.over - a.over || b.sip - a.sip);
    const sipTotal = sipFrom.reduce((t, f) => t + f.sip, 0);
    if (false) {
      let monthly2 = Math.min(sipTotal, ceil500(left / MONTHS));
      const cuts = [];
      for (const f of sipFrom) {
        if (monthly2 < 500) break;
        const c = Math.floor(Math.min(monthly2, f.sip) / 500) * 500;
        if (c >= 500) {
          cuts.push({ f, c });
          monthly2 -= c;
        }
      }
      const moved = cuts.reduce((t, x) => t + x.c, 0);
      if (moved >= 500) {
        for (const { f, c } of cuts) out.steps.push({ t: "sip-cut", fund: f.h, portfolioId: f.h.portfolioId, from: f.sipAll, to: f.sipAll - c });
        const byDest = {};
        for (const { f, c } of cuts) {
          const pid = f.h.portfolioId;
          const d = destIn(pid, "sip");
          const k = d ? pid + "::" + d.h.schemeCode : pid + "::none";
          byDest[k] = byDest[k] || { d, pid, amount: 0 };
          byDest[k].amount += c;
        }
        for (const { d, pid, amount } of Object.values(byDest)) out.steps.push({ t: "sip-add", fund: (d == null ? void 0 : d.h) || null, portfolioId: pid, from: (d == null ? void 0 : d.sipAll) || 0, to: ((d == null ? void 0 : d.sipAll) || 0) + amount, amount, wantSafe: tooMuchEq });
        out.steps.push({ t: "note", text: `For the next ${MONTHS} months. This moves about ₹${Math.round(moved * MONTHS).toLocaleString("en-IN")}.` });
        left -= moved * MONTHS;
      }
    }
    if (!tooMuchEq && left > band) {
      for (const c of myCash) {
        if (left <= band) break;
        const amt2 = Math.floor(Math.min(c.value, left) / 1e3) * 1e3;
        if (amt2 < 5e3) continue;
        const dests = F.filter((f) => f.eq >= 0.5 && !f.h.lumpsumRestricted).sort((a, b) => b.underRs - a.underRs || b.v - a.v).slice(0, 3);
        if (!dests.length) {
          out.steps.push({ t: "lump", from: c, fund: null, amount: amt2, wantSafe: false });
          left -= amt2;
          continue;
        }
        const W = dests.reduce((t, f) => t + (f.underRs || f.v), 0);
        let rest = amt2;
        dests.forEach((f, i) => {
          const a = i === dests.length - 1 ? rest : Math.floor(amt2 * (f.underRs || f.v) / W / 100) * 100;
          rest -= a;
          if (a > 0) out.steps.push({ t: "lump", from: c, fund: f.h, portfolioId: f.h.portfolioId, amount: a });
        });
        left -= amt2;
      }
    }
    if (left > band) {
      const ownerKey = (pid) => ownerOf && ownerOf[pid] || pid;
      const tx = (f) => taxOf && taxOf[keyOf2(f.h)] || { oldShare: 1, gOld: 0, gNew: 0 };
      const C = F.filter((f) => fromKind(f) && !isLocked(f.h) && f.mine > 0).map((f) => {
        const t = tx(f), max = f.sipAll > 0 ? Math.max(0, Math.min(f.mine, f.v - Math.max(1e3, 0.01 * f.v))) : f.mine;
        return { f, max, owner: ownerKey(f.h.portfolioId), old: max * t.oldShare, gOld: t.gOld, gNew: t.gNew, sold: 0 };
      }).filter((c) => c.max > 0);
      const order = (a, b) => b.f.overRs - a.f.overRs || b.old - a.old || b.f.v - a.f.v;
      let need = Math.min(left, C.reduce((t, c) => t + c.max, 0) * 0.9);
      const take = (c, amount) => {
        const a = Math.max(0, Math.min(amount, c.max - c.sold, need));
        c.sold += a;
        need -= a;
        return a;
      };
      const owners = [...new Set(C.map((c) => c.owner))];
      if (tooMuchEq && taxOf) {
        for (const o of owners) {
          let room = LTCG_FREE;
          for (const c of C.filter((x) => x.owner === o).sort(order)) {
            if (need < 500 || room <= 0) break;
            const avail = c.old - c.sold;
            if (avail > 0) room -= take(c, c.gOld > 0 ? Math.min(avail, room / c.gOld) : avail) * Math.max(0, c.gOld);
          }
        }
      }
      for (const c of [...C].sort(order)) {
        if (need < 500) break;
        take(c, c.old - c.sold);
      }
      for (const c of [...C].sort(order)) {
        if (need < 500) break;
        take(c, c.max - c.sold);
      }
      for (const o of owners) {
        const mine = C.filter((c) => c.owner === o && c.sold >= 500);
        if (!mine.length) continue;
        let lt = 0, st = 0, eqSold = 0;
        for (const c of mine) {
          const nav = navOf2(c.f.h), fromOld = Math.min(c.sold, c.old), fromNew = c.sold - fromOld;
          out.steps.push({ t: "sell", fund: c.f.h, portfolioId: c.f.h.portfolioId, owner: ownerOf ? o : void 0, value: c.sold, units: nav > 0 ? c.sold / nav : null, nav, held: fromNew < 1 ? "over a year" : fromOld < 1 ? "under a year" : "partly under a year" });
          if (c.f.eq >= 0.65) {
            lt += fromOld * c.gOld;
            st += fromNew * c.gNew;
            eqSold += c.sold;
          }
        }
        const sold = mine.reduce((t, c) => t + c.sold, 0);
        const mainPid = mine.slice().sort((a, b) => b.sold - a.sold)[0].f.h.portfolioId;
        const dest = F.filter((f) => toKind(f) && !f.h.lumpsumRestricted && ownerKey(f.h.portfolioId) === o).sort((a, b) => b.underRs - a.underRs || (b.h.portfolioId === mainPid) - (a.h.portfolioId === mainPid) || b.v - a.v)[0] || null;
        const tax = tooMuchEq && taxOf ? { ltGain: lt, stGain: st, tax: taxOn({ ltGain: lt, stGain: st }), other: sold - eqSold } : null;
        out.steps.push({ t: "buy", fund: (dest == null ? void 0 : dest.h) || null, portfolioId: dest ? dest.h.portfolioId : mainPid, owner: ownerOf ? o : void 0, value: sold, wantSafe: tooMuchEq, tax });
        left -= sold;
      }
    }
    out.status = out.steps.some((x) => x.t !== "note") ? "steps" : "ok";
    out.doable = Math.max(0, start - left);
    out.after = Math.max(0, Math.abs(gapAll) - out.doable);
    return out;
  }

  // src/data/familyData.js
  function formatINR(num10) {
    if (num10 == null || num10 === "") return "₹0";
    if (num10 < 0) return `-${formatINR(-num10)}`;
    if (num10 >= 9999500) return `₹${(Math.round(num10 / 1e5) / 100).toFixed(2)} Cr`;
    if (num10 >= 99500) return `₹${(Math.round(num10 / 1e3) / 100).toFixed(2)} L`;
    if (num10 >= 1e3) return `₹${(num10 / 1e3).toFixed(0)}K`;
    return `₹${num10.toLocaleString("en-IN")}`;
  }

  // src/utils/goalStatus.js
  var L = (v) => formatINR(Math.round(v || 0));
  var MONTH_MS = 30.44 * 864e5;
  function monthsPast(goal, now = /* @__PURE__ */ new Date()) {
    const t = new Date(goal == null ? void 0 : goal.targetDate).getTime();
    return Number.isFinite(t) && t < now.getTime() ? Math.floor((now.getTime() - t) / MONTH_MS) : 0;
  }
  function agoText(months) {
    if (months < 1) return "this month";
    const y = Math.floor(months / 12), m = months % 12;
    return `${y ? `${y} yr${y > 1 ? "s" : ""}${m ? " " : ""}` : ""}${m ? `${m} month${m > 1 ? "s" : ""}` : ""} ago`;
  }
  function goalStatus(p, now = /* @__PURE__ */ new Date()) {
    const g = p.goal || {};
    const retired = !!p.isRet && p.years <= 0;
    const due = p.state === "due" && !p.isRet;
    const past = monthsPast(g, now);
    const tol = Math.max(1e3, 0.02 * (p.target || 0));
    const dueNeed = Number(g.payYears) > 1 && p.need > 0 ? p.need : p.target || 0;
    const dueShort = due ? Math.max(0, dueNeed - (p.has || 0) - (p.withdrawn || 0)) : 0;
    const retShort = retired ? Math.max(0, (p.target || 0) - (p.has || 0)) : 0;
    let tone = "ok", badge = "On track", gap = ["ok", "On track"], gapNote = "nothing to add", short = 0;
    const ahead = due && p.years > 0;
    const at = ahead ? "Locked" : "Date reached";
    if (due) {
      if ((p.has || 0) < 1) {
        tone = "warn";
        badge = `${at} · nothing saved`;
        gap = ["warn", `${L(dueNeed)} short`];
        gapNote = "move the date or the amount";
        short = dueNeed;
      } else if (dueShort > tol) {
        tone = "warn";
        badge = `${at} · ${L(dueShort)} short`;
        gap = ["warn", `${L(dueShort)} short`];
        gapNote = "use it, or move the date";
        short = dueShort;
      } else {
        tone = "due";
        badge = "Ready to withdraw";
        gap = ["ok", "Ready"];
        gapNote = "nothing to add";
      }
    } else if (retired) {
      if (retShort > 1e3) {
        tone = "warn";
        badge = `Retired · ${L(retShort)} short`;
        gap = ["warn", `${L(retShort)} short`];
        gapNote = "of the goal amount";
        short = retShort;
      } else {
        badge = "Retired · on track";
      }
    } else if (p.state === "short") {
      tone = "warn";
      short = -p.gap;
      if (g.goalType === "Emergency Fund") {
        badge = `Refill · ${L(short)} to go`;
        gap = ["warn", `${L(short)} to go`];
        gapNote = "refill it from new money, within a year";
      } else {
        badge = `${L(short)} short`;
        gap = ["warn", badge];
        gapNote = "today";
      }
    } else if (p.state === "filling") {
      const m = Math.max(1, p.fillMonths || 12);
      badge = `Filling · ${L(-p.gap)} to go`;
      gap = ["ok", `${L(-p.gap)} to go`];
      gapNote = `your SIPs fill it in about ${m} month${m > 1 ? "s" : ""}`;
    } else if (p.state === "achieved") {
      badge = "Fully funded 🎉";
      gap = ["ok", "Covered"];
      gapNote = "the full amount is allocated";
    } else if (p.state === "extra" && p.gap > Math.max(1e4, 0.05 * (p.target || 0))) {
      badge = `On track · ${L(p.gap)} ahead`;
      gap = ["ok", `${L(p.gap)} ahead`];
      gapNote = "more than needed today";
    }
    const ef = g.goalType === "Emergency Fund";
    const when = ef ? "needed any time" : retired ? past >= 12 ? `retired ${Math.floor(past / 12)} yr${past >= 24 ? "s" : ""} ago` : "retired" : ahead ? ((d) => `in ${d} day${d > 1 ? "s" : ""} · locked`)(Math.max(1, Math.round(p.years * 365.25))) : due ? `date reached ${agoText(past)}` : p.years < 1 ? ((m) => `${m} month${m > 1 ? "s" : ""} left`)(Math.max(1, Math.round(p.years * 12))) : ((y) => `${y} year${y > 1 ? "s" : ""} left`)(Math.round(p.years * 2) / 2);
    const needNote = due ? "the goal amount" : ef ? "all of it, today" : (p.sip || 0) > 0 ? `with your SIP ${L(p.sip)}/mo` : "no SIP running";
    return { tone, badge, gap, gapNote, short, due, retired, overdue: due && past >= 1 ? past : 0, when, needNote };
  }
  function goalNeed(p) {
    const g = (p == null ? void 0 : p.goal) || {};
    if ((p == null ? void 0 : p.state) === "due" && !p.isRet) return Math.max(0, (Number(g.payYears) > 1 && p.need > 0 ? p.need : p.target || 0) - (p.withdrawn || 0));
    return (p == null ? void 0 : p.need) || 0;
  }

  // src/utils/familyRoad.js
  var INCOME_MONTHS2 = 24;
  var STABILITY_MONTHS = 60;
  var INCOME_BUILD_YEARS = 2;
  function lockedShare(p) {
    var _a;
    const locked = (((_a = p == null ? void 0 : p.att) == null ? void 0 : _a.items) || []).filter((it) => it.kind === "other" && otherKind(it.holding) === "retirement").reduce((t, it) => t + (it.value || 0), 0);
    return (p == null ? void 0 : p.has) > 0 ? Math.min(1, locked / p.has) : 0;
  }
  function goalNeedSplit(p) {
    var _a;
    const need = goalNeed(p);
    const locked = Math.min(need, ((p == null ? void 0 : p.has) || 0) * lockedShare(p));
    let eq;
    if (p == null ? void 0 : p.bucketMode) {
      const monthly2 = getRetirementExpenseBasis(p.goal).monthlyExpense || 0;
      const safe = monthly2 * (STABILITY_MONTHS + (((_a = p.years) != null ? _a : 0) <= INCOME_BUILD_YEARS ? INCOME_MONTHS2 : 0));
      eq = monthly2 > 0 ? Math.max(0, need - safe) : need * 0.75;
    } else eq = need * ((p == null ? void 0 : p.eqTarget) || 0) / 100;
    eq = Math.max(0, Math.min(eq, need - locked));
    return { need, eq, debt: need - eq, locked };
  }
  function allGoalsToday(plans) {
    var _a;
    const rows = (plans || []).map((p) => __spreadValues({ p }, goalNeedSplit(p)));
    let need = 0, eqNeed = 0, has = 0, eqHave = 0, locked = 0, short = 0, bucketDebtShort = 0;
    const bucketGoals = [];
    for (const r of rows) {
      const h = Math.min(r.p.has || 0, Math.max(r.need, 0)), e = Math.min(h, ((_a = r.p.att) == null ? void 0 : _a.equity) || 0);
      need += r.need;
      eqNeed += r.eq;
      has += h;
      eqHave += e;
      locked += Math.min(h, (r.p.has || 0) * lockedShare(r.p));
      short += goalStatus(r.p).short || 0;
      if (r.p.bucketMode) {
        bucketGoals.push(r.p.goal);
        bucketDebtShort += Math.max(0, r.debt - (h - e));
      }
    }
    return { rows, need, has, short, eqNeed, debtNeed: need - eqNeed, eqHave, debtHave: has - eqHave, locked, bucketDebtShort, bucketGoals };
  }

  // src/utils/needMoney.js
  var DAY4 = 864e5;
  var num3 = (v) => Number(v) || 0;
  var GOOD_MARKET_BELOW = 10;
  var LOCKED_RE = /\b(epf|ppf|nps|vpf|sukanya|ssy|sgb|sovereign gold|provident|pension|superannuation|gratuity)\b/i;
  var parseDate2 = (s) => {
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(String(s || "").trim());
    const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  var parseDyn = (v) => {
    if (v && typeof v === "object") return v;
    try {
      return JSON.parse(v || "{}") || {};
    } catch (e) {
      return {};
    }
  };
  function heldOver(txns, days, now = /* @__PURE__ */ new Date()) {
    const lots = [];
    [...txns || []].map((t) => ({ d: parseDate2(t.date), u: num3(t.units), sell: String(t.type || "").toUpperCase() !== "BUY" })).filter((t) => t.d && t.u > 0).sort((a, b) => a.d - b.d).forEach((t) => {
      if (!t.sell) {
        lots.push({ d: t.d, u: t.u });
        return;
      }
      let u = t.u;
      while (u > 1e-6 && lots.length) {
        const l = lots[0], k = Math.min(u, l.u);
        l.u -= k;
        u -= k;
        if (l.u <= 1e-6) lots.shift();
      }
    });
    const all = lots.reduce((s, l) => s + l.u, 0);
    if (!(all > 0)) return null;
    return lots.filter((l) => (now - l.d) / DAY4 >= days).reduce((s, l) => s + l.u, 0) / all;
  }
  function marketOf(equityFunds) {
    const all = equityFunds.filter((f) => f.value > 0);
    const totAll = all.reduce((s, f) => s + f.value, 0);
    if (!totAll) return { state: "none", below: null };
    const w = all.filter((f) => f.below != null);
    const tot = w.reduce((s, f) => s + f.value, 0);
    const below = tot ? w.reduce((s, f) => s + f.value * f.below, 0) / tot : null;
    if (tot < totAll / 2) return { state: "unknown", below };
    return { state: below <= GOOD_MARKET_BELOW ? "good" : "down", below };
  }
  function moneySources({ mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, member, needBy, now = /* @__PURE__ */ new Date(), locked = {} }) {
    var _a;
    const sources = [], skipped = [];
    const keep = (id, key, name, sub, value) => {
      const lk = locked[id];
      if (!lk || !(lk.value > 0) || !(value > 0)) return 0;
      const v = Math.min(value, lk.value);
      skipped.push({ key: `${key}:goal`, name, sub, value: v, why: lk.spent ? `Used for ${lk.goals.join(", ")}: you closed that goal, so it is not counted here` : `Locked for ${lk.goals.join(", ")}: its date is near, so this money is kept for it` });
      return v;
    };
    const mine = (owner) => !member || member === "all" || owner === member;
    const ports = new Map((mfPortfolios || []).filter((p) => p.status !== "Inactive").map((p) => [p.portfolioId, p]));
    const tx = {};
    for (const t of mfTransactions || []) {
      const k = `${t.portfolioId}::${t.fundCode}`;
      (tx[k] || (tx[k] = [])).push(t);
    }
    const portValue = {};
    for (const h of mfHoldings || []) if (num3(h.units) > 0) portValue[h.portfolioId] = (portValue[h.portfolioId] || 0) + num3(h.currentValue);
    for (const h of mfHoldings || []) {
      const p = ports.get(h.portfolioId);
      if (!p || !(num3(h.units) > 0) || !mine(p.ownerId)) continue;
      const code = String(h.schemeCode || h.fundCode || ""), key = `mf:${h.portfolioId}::${code}`;
      const value = num3(h.currentValue), cost = num3(h.investment), name = String(h.fundName || "").trim();
      const sub = p.portfolioName || "";
      const c = classifyRetirementHolding(h);
      const text = `${h.category || ""} ${name}`.toLowerCase();
      let cls = c.bucket === "b1" ? "liquid" : /arbitrage/.test(text) ? "arbitrage" : c.bucket === "b2" ? "debt" : c.bucket === "b3" ? "equity" : null;
      if (/gold|silver|commodit/.test(text)) cls = "gold";
      const lt = heldOver(tx[`${h.portfolioId}::${code}`], 365, now);
      let avail = value;
      if (/elss|tax saver|long term equity/.test(text)) {
        const free = (_a = heldOver(tx[`${h.portfolioId}::${code}`], 3 * 365, now)) != null ? _a : 0;
        if (free < 1) skipped.push({ key: key + ":lock", name, sub, value: value * (1 - free), why: "ELSS: units bought in the last 3 years are still locked" });
        avail = value * free;
      }
      if (!cls) {
        skipped.push({ key, name, sub, value, why: "Not sure what kind of fund it is, so it is left out" });
        continue;
      }
      if (cls === "gold") {
        skipped.push({ key, name, sub, value, why: "Gold moves with its own market, so it is not used here. Selling it takes 2 working days if you need to." });
        continue;
      }
      avail -= keep(`${h.portfolioId}::${code}`, key, name, sub, avail);
      if (!(avail > 0)) continue;
      const target = num3(h.targetAllocationPct), pv = portValue[h.portfolioId] || 0;
      const over = target > 0 && pv > 0 ? Math.max(0, value - pv * target / 100) : 0;
      sources.push({
        key,
        kind: "mf",
        cls,
        name,
        sub,
        value: avail,
        gain: (value - cost) * (avail / (value || 1)),
        gainPct: cost > 0 ? (value - cost) / cost * 100 : null,
        // no all-time high on record (the server then sends 0% below) is not known, not "at its high"
        below: "athNav" in h && !(num3(h.athNav) > 0) || h.belowATHPct == null || h.belowATHPct === "" ? null : num3(h.belowATHPct),
        over: Math.min(over, avail),
        lt: lt != null ? lt : 0,
        reach: cls === "liquid" ? "next working day" : cls === "equity" ? "in 2 to 3 working days" : "in 1 to 2 working days"
      });
    }
    const sports = new Map((stockPortfolios || []).filter((p) => p.status !== "Inactive").map((p) => [p.portfolioId, p]));
    for (const s of stockHoldings || []) {
      const p = sports.get(s.portfolioId);
      if (!p || !(num3(s.quantity) > 0) || !mine(p.ownerId)) continue;
      const all = num3(s.currentValue), cost = num3(s.totalInvestment) || num3(s.avgBuyPrice) * num3(s.quantity);
      const value = all - keep(`${s.portfolioId}::${s.symbol}`, `st:${s.portfolioId}::${s.symbol}`, s.companyName || s.symbol, p.portfolioName || "", all);
      if (!(value > 0)) continue;
      sources.push({
        key: `st:${s.portfolioId}::${s.symbol}`,
        kind: "stock",
        cls: "stock",
        name: s.companyName || s.symbol,
        sub: p.portfolioName || "",
        value,
        gain: (all - cost) * (value / (all || 1)),
        gainPct: cost > 0 ? (value - cost) / cost * 100 : null,
        below: null,
        over: 0,
        lt: 0,
        reach: "the next working day after you sell"
      });
    }
    for (const i of otherInvList || []) {
      if (i.status && i.status !== "Active" || !mine(i.familyMemberId)) continue;
      const type = String(i.investmentType || ""), name = i.investmentName || type;
      const key = `oi:${i.investmentId}`;
      const value = num3(i.currentValue) - keep(i.investmentId, key, name, type, num3(i.currentValue));
      if (!(value > 0)) continue;
      if (/cash|saving/i.test(type) || /sweep/i.test(type)) {
        sources.push({ key, kind: "cash", cls: "cash", name, sub: type, value, gain: 0, reach: "today" });
        continue;
      }
      if (/fixed deposit|^fd$/i.test(type)) {
        if (/tax/i.test(`${type} ${name}`)) {
          skipped.push({ key, name, sub: type, value, why: "Tax-saver FD: locked for 5 years" });
          continue;
        }
        const m = parseDate2(parseDyn(i.dynamicFields).maturityDate);
        if (m && m <= needBy) sources.push({ key, kind: "fd", cls: "fd-due", name, sub: type, value, gain: 0, maturity: m, reach: `when it matures on ${m.getDate()} ${m.toLocaleString("en-GB", { month: "short" })}` });
        else sources.push({ key, kind: "fd", cls: "fd-break", name, sub: type, value, gain: 0, maturity: m, reach: "the same or next working day", noDate: !m });
        continue;
      }
      if (LOCKED_RE.test(`${type} ${name}`)) {
        skipped.push({ key, name, sub: type, value, why: `${type || "It"} is locked in, so it is left out` });
        continue;
      }
      if (/real estate|property|land|plot|flat|house/i.test(type)) {
        skipped.push({ key, name, sub: type, value, why: "Property: it can take months to sell" });
        continue;
      }
      if (/gold|silver/i.test(type)) {
        skipped.push({ key, name, sub: type, value, why: "Gold and silver are not used here. You can sell them if you need to." });
        continue;
      }
      if (/money lent/i.test(type)) {
        skipped.push({ key, name, sub: type, value, why: "Money lent comes back only when they pay it" });
        continue;
      }
      skipped.push({ key, name, sub: type, value, why: "Not something to take out quickly" });
    }
    return { sources, skipped };
  }
  var belowText = (b, pre = "") => b == null ? "" : b < 0.05 ? ", at its high" : `, ${pre}${b.toFixed(1)}% below its high`;
  function rankSources({ sources, skipped }, market) {
    const out = [], skip = [...skipped];
    const eq = sources.filter((s) => s.cls === "equity" || s.cls === "stock");
    const inLoss = eq.filter((s) => s.gain < 0);
    inLoss.forEach((s) => skip.push({
      key: s.key,
      name: s.name,
      sub: s.sub,
      value: s.value,
      why: `${Math.abs(s.gainPct || 0).toFixed(0)}% in loss${market === "down" ? " and the market is down" : ""}: selling now would make the loss real`
    }));
    const inProfit = eq.filter((s) => s.gain >= 0);
    const add = (list, why) => list.forEach((s) => out.push(__spreadProps(__spreadValues({}, s), { why: typeof why === "function" ? why(s) : why })));
    const by = (f) => (a, b) => f(a) - f(b);
    add(sources.filter((s) => s.cls === "cash"), "Cash in savings: no cost");
    add(sources.filter((s) => s.cls === "fd-due").sort(by((s) => s.maturity)), "Matures before you need the money: no penalty");
    add(sources.filter((s) => s.cls === "liquid").sort(by((s) => -s.value)), "Liquid fund: in your bank the next working day, almost no cost");
    add(sources.filter((s) => s.cls === "arbitrage").sort(by((s) => -s.value)), "Arbitrage fund: low risk, in 1 to 2 working days");
    const stable = sources.filter((s) => s.cls === "debt").sort(by((s) => -s.value));
    const stableWhy = market === "good" ? "Hybrid, multi-asset or debt fund: kept for after equity while the market is good" : "Hybrid, multi-asset or debt fund: steadier, so it goes before equity while the market is down";
    const breakFd = sources.filter((s) => s.cls === "fd-break").sort(by((s) => s.value));
    const fdWhy = (s) => s.noDate ? "FD broken early: costs its penalty (add its maturity date on Other Investments)" : "FD broken early: costs its penalty, a small cut in its interest";
    if (market === "good") {
      const over = inProfit.filter((s) => s.kind === "mf" && s.over > 0 && s.lt >= 0.99).sort(by((s) => -s.over));
      over.forEach((s) => out.push(__spreadProps(__spreadValues({}, s), { value: s.over, gain: s.gain * s.over / s.value, key: s.key + ":over", why: "Above its target and held over a year: long-term gains, and it brings the portfolio back to its target" })));
      add(
        inProfit.map((s) => over.includes(s) ? __spreadProps(__spreadValues({}, s), { value: s.value - s.over, gain: s.gain * (s.value - s.over) / s.value }) : s).filter((s) => s.value > 1).sort(by((s) => {
          var _a;
          return (_a = s.below) != null ? _a : 100;
        })),
        (s) => `${s.kind === "stock" ? "Stock" : "Equity fund"} in profit${belowText(s.below)}: good market`
      );
      add(stable, stableWhy);
      add(breakFd, fdWhy);
    } else {
      add(stable, stableWhy);
      add(breakFd, fdWhy);
      add(inProfit.sort(by((s) => {
        var _a;
        return (_a = s.below) != null ? _a : 100;
      })), (s) => `In profit${belowText(s.below, "only ")}: used only because the safer money is not enough`);
    }
    return { order: out.map((s, i) => __spreadProps(__spreadValues({}, s), { step: i + 1 })), skipped: skip };
  }
  function borrowOptions(sources) {
    const eq = sources.filter((s) => s.kind === "mf" && s.cls === "equity").reduce((t, s) => t + s.value, 0);
    const debt = sources.filter((s) => s.kind === "mf" && s.cls !== "equity").reduce((t, s) => t + s.value, 0);
    const fd = sources.filter((s) => s.kind === "fd").reduce((t, s) => t + s.value, 0);
    return { mf: eq * 0.5 + debt * 0.8, fd: fd * 0.9 };
  }

  // src/utils/goalTodo.js
  var isLocked2 = (h) => /elss/i.test((h == null ? void 0 : h.category) || "") || /\b(elss|tax ?saver)\b/i.test((h == null ? void 0 : h.fundName) || "");
  var fkey = (h) => `${h == null ? void 0 : h.portfolioId}::${(h == null ? void 0 : h.schemeCode) || (h == null ? void 0 : h.fundCode) || (h == null ? void 0 : h.fundName)}`;
  var navOf3 = (h) => Number(h.currentNav) || (Number(h.currentValue) || 0) / (Number(h.units) || 1) || 0;
  function portfolioFor(p, { mfHoldings, poolItems: poolItems2, mfPortfolios }) {
    var _a, _b;
    const byP = {};
    for (const it of ((_a = p.att) == null ? void 0 : _a.items) || []) if (it.kind === "mf") byP[it.portfolioId] = (byP[it.portfolioId] || 0) + it.value;
    const used = Object.entries(byP).sort((a, b) => b[1] - a[1])[0];
    if (used) return used[0];
    const mf = (poolItems2 || []).filter((i) => i.type === "MF" && i.included && (mfHoldings || []).some((h) => h.portfolioId === i.id) && !isClosedPortfolio((mfPortfolios || []).find((p2) => p2.portfolioId === i.id), mfHoldings));
    const who = String(p.goal.familyMemberName || "").trim().toLowerCase();
    const own = mf.filter((i) => who && String(i.owner || "").trim().toLowerCase() === who).sort((a, b) => b.value - a.value)[0];
    return ((_b = own || mf.sort((a, b) => b.value - a.value)[0]) == null ? void 0 : _b.id) || null;
  }
  function coveredBySwitches(plans, steps) {
    let left = (steps || []).filter((x) => x.t === "switch" && x.toSafe).reduce((t, x) => t + (Number(x.total) || 0), 0);
    const out = {};
    if (!(left > 0)) return out;
    const isEF2 = (p) => {
      var _a;
      return ((_a = p.goal) == null ? void 0 : _a.goalType) === "Emergency Fund";
    };
    const order = (plans || []).filter((p) => p.has > 0 && p.eqNow != null && p.state !== "due" && !p.bucketMode).sort((a, b) => {
      var _a, _b;
      return isEF2(b) - isEF2(a) || ((_a = a.years) != null ? _a : 99) - ((_b = b.years) != null ? _b : 99);
    });
    for (const p of order) {
      if (left <= 0) break;
      const extra = Math.max(0, (p.eqNow - (p.eqTarget || 0)) / 100 * p.has);
      const c = Math.min(left, extra);
      if (c > 0) {
        out[p.goal.goalId] = c;
        left -= c;
      }
    }
    return out;
  }
  function switchCovers(todo, p) {
    var _a;
    if (!(p == null ? void 0 : p.goal) || p.isRet || p.state === "due" || !(p.years > 0)) return 0;
    const c = Number((_a = todo == null ? void 0 : todo.covered) == null ? void 0 : _a[p.goal.goalId]) || 0;
    return c >= 25e3 ? c : 0;
  }
  function ownGaps(plans) {
    const short = (plans || []).filter((p) => p.state === "short" && -p.gap >= 1e3 && p.years > 0);
    if (!short.length) return null;
    const parts = short.map((p) => ({ p, goal: p.goal, gap: -p.gap }));
    const sip = short.reduce((t, p) => t + Math.max(0, Math.ceil((p.addSip || 0) / 100) * 100), 0);
    return {
      lump: short.reduce((t, p) => t + Math.round(-p.gap / 100) * 100, 0),
      sip,
      sipDebt: null,
      now: 0,
      nowGoals: [],
      sipStops: short.some((p) => {
        var _a, _b;
        return Number.isFinite((_a = p.flow) == null ? void 0 : _a.plusUntil) && (((_b = p.path) == null ? void 0 : _b.n) || 0) > p.flow.plusUntil;
      }),
      parts
    };
  }
  var SAFE_MAX2 = 0.2;
  var EQ_MIN2 = 0.65;
  var liquidLike = (h) => /liquid|overnight|money market|ultra short|low duration/i.test(`${(h == null ? void 0 : h.category) || ""} ${(h == null ? void 0 : h.fundName) || ""}`) ? 1 : 0;
  function goalTodo({ plans, family, poolItems: poolItems2 = [], mfHoldings = [], mfPortfolios = [], otherInvList = [], lockedRs = {}, eqOf = null, addMoney = null, efCredit = 0 }) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const steps = [];
    const included = new Set(poolItems2.filter((i) => i.included).map((i) => i.id));
    const portSip = (pid) => {
      var _a2;
      return Number((_a2 = (mfPortfolios || []).find((x) => x.portfolioId === pid)) == null ? void 0 : _a2.sipTarget) || 0;
    };
    const ownerOfP = Object.fromEntries((poolItems2 || []).map((i) => [i.id, String(i.owner || "").trim() || i.id]));
    const eqH = (h) => {
      var _a2;
      return eqOf ? eqOf(h) : (_a2 = (plans || []).flatMap((q) => {
        var _a3;
        return ((_a3 = q.att) == null ? void 0 : _a3.items) || [];
      }).find((it) => it.kind === "mf" && fkey(it.holding) === fkey(h))) == null ? void 0 : _a2.eq;
    };
    for (const p of plans || []) {
      if (p.state !== "due" || p.isRet || !(p.has > 0)) continue;
      const rows = (((_a = p.att) == null ? void 0 : _a.items) || []).filter((it) => it.value > 0.5).map((it) => {
        var _a2, _b2, _c2, _d2, _e2;
        if (it.kind === "mf") {
          const u = (Number(it.holding.units) || 0) * ((_a2 = it.fraction) != null ? _a2 : 1);
          return { kind: "mf", name: it.holding.fundName, portfolioId: it.portfolioId, units: u, all: ((_b2 = it.fraction) != null ? _b2 : 1) > 0.999, value: it.value, holding: it.holding };
        }
        if (it.kind === "stock") return { kind: "stock", name: it.holding.symbol || it.holding.stockName, portfolioId: it.portfolioId, units: (Number(it.holding.quantity) || 0) * ((_c2 = it.fraction) != null ? _c2 : 1), value: it.value, holding: it.holding };
        return { kind: "other", name: ((_d2 = it.holding) == null ? void 0 : _d2.investmentName) || ((_e2 = it.holding) == null ? void 0 : _e2.investmentType) || "Investment", value: it.value, holding: it.holding };
      }).sort((a, b) => b.value - a.value);
      steps.push({ t: "ready", goal: p.goal, has: p.has, rows });
    }
    const shortAt = steps.length;
    if ((family == null ? void 0 : family.status) === "steps") {
      const lumps = family.steps.filter((s) => s.t === "lump");
      const byCash = {};
      for (const s of lumps) {
        const k = ((_b = s.from) == null ? void 0 : _b.id) || "cash";
        (byCash[k] = byCash[k] || { from: s.from, rows: [] }).rows.push(s);
      }
      for (const g of Object.values(byCash)) steps.push({ t: "cash", from: g.from, rows: g.rows, total: g.rows.reduce((t, r) => t + r.amount, 0) });
      const byWho = {};
      for (const s of family.steps.filter((x) => x.t === "sell" || x.t === "buy")) (byWho[s.owner || s.portfolioId] = byWho[s.owner || s.portfolioId] || { owner: s.owner, sells: [], buys: [] })[s.t === "sell" ? "sells" : "buys"].push(s);
      for (const g of Object.values(byWho)) if (g.sells.length) steps.push({ t: "switch", owner: g.owner, portfolioId: g.sells[0].portfolioId, sells: g.sells.map((s) => {
        var _a2;
        return __spreadProps(__spreadValues({}, s), { units: (_a2 = s.units) != null ? _a2 : navOf3(s.fund) ? s.value / navOf3(s.fund) : null });
      }), buys: g.buys, total: g.sells.reduce((t, s) => t + s.value, 0), toSafe: !!((_c = g.buys[0]) == null ? void 0 : _c.wantSafe), tax: ((_d = g.buys[0]) == null ? void 0 : _d.tax) || null });
    }
    const sold = __spreadValues({}, lockedRs);
    for (const st of steps.filter((x) => x.t === "switch")) for (const r of st.sells) sold[fkey(r.fund)] = (sold[fkey(r.fund)] || 0) + (r.value || 0);
    const coveredOf = coveredBySwitches(plans, steps);
    const safeFunds = (() => {
      const seen = /* @__PURE__ */ new Set(), out = [];
      const all = [...(mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0), ...(plans || []).flatMap((q) => {
        var _a2;
        return ((_a2 = q.att) == null ? void 0 : _a2.items) || [];
      }).filter((it) => it.kind === "mf").map((it) => it.holding)];
      for (const h of all) {
        const k = fkey(h);
        if (h && !seen.has(k)) {
          seen.add(k);
          out.push(h);
        }
      }
      return out;
    })();
    const helped = (plans || []).filter((p) => switchCovers({ covered: coveredOf }, p) > 0).map((p) => p.goal);
    for (const st of steps) if (st.t === "switch" && st.toSafe && helped.length) st.helps = helped;
    const whyOf = (p, amount) => ({ goal: p.goal, amount, years: p.years, eqNow: p.eqNow, eqTarget: p.eqTarget, isRet: !!p.isRet });
    const toSafe = steps.filter((x) => x.t === "switch" && x.toSafe);
    if (toSafe.length) {
      const why = (plans || []).filter((p) => (coveredOf[p.goal.goalId] || 0) >= 1e3).sort((a, b) => {
        var _a2, _b2;
        return ((_a2 = a.years) != null ? _a2 : 99) - ((_b2 = b.years) != null ? _b2 : 99);
      }).map((p) => whyOf(p, coveredOf[p.goal.goalId]));
      const total = toSafe.reduce((t, x) => t + (Number(x.total) || 0), 0);
      Object.assign(toSafe[0], { why, whyRest: Math.max(0, total - why.reduce((t, w) => t + w.amount, 0)), whyAll: toSafe.length > 1 });
    }
    const toEq = steps.filter((x) => x.t === "switch" && !x.toSafe || x.t === "cash");
    if (toEq.length) {
      const why = (plans || []).filter((p) => p.has > 0 && p.eqNow != null && p.eqTarget != null && !p.bucketMode && p.state !== "due" && p.eqTarget - p.eqNow > 10).sort((a, b) => {
        var _a2, _b2;
        return ((_a2 = b.years) != null ? _a2 : 0) - ((_b2 = a.years) != null ? _b2 : 0);
      }).map((p) => whyOf(p, (p.eqTarget - p.eqNow) / 100 * p.has));
      Object.assign(toEq[0], { why, whyRest: 0, whyAll: toEq.length > 1, wants: true });
    }
    for (const p of plans || []) {
      if (p.isRet || p.state === "due" || !(p.years > 0) || !p.ef && p.years > 5 || p.eqNow == null) continue;
      const extra = (p.eqNow - p.eqTarget) / 100 * p.has - (coveredOf[p.goal.goalId] || 0) - (p.ef ? Math.max(0, efCredit) : 0);
      const over = p.has > 0 ? extra / p.has * 100 : 0;
      const amount = Math.round(extra / 1e3) * 1e3;
      if (over <= 20 || amount < 25e3) continue;
      const eqMf = (((_e = p.att) == null ? void 0 : _e.items) || []).filter((it) => it.kind === "mf" && it.eq >= 0.65 && it.value > 0.5 && !isLocked2(it.holding)).sort((a, b) => b.value - a.value);
      const byOwner = {};
      for (const it of eqMf) (byOwner[ownerOfP[it.portfolioId] || it.portfolioId] = byOwner[ownerOfP[it.portfolioId] || it.portfolioId] || []).push(it);
      const groups = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, it) => t + it.value, 0) - a[1].reduce((t, it) => t + it.value, 0));
      let left = amount;
      const mine = [];
      for (const [owner, its] of groups) {
        if (left < 1e3) break;
        const sells = [];
        for (const it of its) {
          if (left < 1e3) break;
          const free = Math.min(it.value, (Number(it.holding.currentValue) || 0) - (sold[fkey(it.holding)] || 0));
          const v = Math.min(left, free);
          if (v < 1e3) continue;
          sold[fkey(it.holding)] = (sold[fkey(it.holding)] || 0) + v;
          const nav = navOf3(it.holding);
          sells.push({ fund: it.holding, portfolioId: it.portfolioId, value: v, units: nav ? v / nav : null, all: v >= (Number(it.holding.currentValue) || 0) - 1 });
          left -= v;
        }
        if (!sells.length) continue;
        const pid = sells[0].portfolioId;
        const debt = safeFunds.filter((h) => {
          var _a2;
          return !h.lumpsumRestricted && (ownerOfP[h.portfolioId] || h.portfolioId) === owner && ((_a2 = eqH(h)) != null ? _a2 : 1) < SAFE_MAX2;
        }).sort((x, y) => (y.portfolioId === pid) - (x.portfolioId === pid) || liquidLike(y) - liquidLike(x) || (Number(y.currentValue) || 0) - (Number(x.currentValue) || 0))[0] || null;
        mine.push({ t: "protect", goal: p.goal, portfolioId: pid, owner, eqNow: p.eqNow, eqTarget: p.eqTarget, years: p.years, total: sells.reduce((t, x) => t + x.value, 0), sells, buy: debt });
      }
      if (!mine.length) {
        const movable = (((_f = p.att) == null ? void 0 : _f.items) || []).filter((it) => it.value > 0.5 && (it.eq || 0) >= 0.2 && !(it.kind === "mf" && isLocked2(it.holding))).reduce((t, it) => t + it.value * (it.eq || 0), 0);
        const can = Math.round(Math.min(amount, movable) / 1e3) * 1e3;
        if (can >= 25e3) steps.push({ t: "warn", goal: p.goal, eqNow: p.eqNow, eqTarget: p.eqTarget, years: p.years, total: can });
        continue;
      }
      for (const x of mine) steps.push(mine.length > 1 ? __spreadProps(__spreadValues({}, x), { split: true }) : x);
    }
    const efP = (plans || []).find((p) => p.ef && p.state === "short");
    const efNeed = efP ? Math.round(-efP.gap / 1e3) * 1e3 : 0;
    if (efNeed >= 25e3) {
      const eqFunds = (mfHoldings || []).filter((h) => {
        var _a2;
        return included.has(h.portfolioId) && Number(h.units) > 0 && ((_a2 = eqH(h)) != null ? _a2 : 0) >= EQ_MIN2 && !isLocked2(h);
      });
      const belowOf = (h) => "athNav" in h && !(Number(h.athNav) > 0) || h.belowATHPct == null || h.belowATHPct === "" ? null : Number(h.belowATHPct);
      const mk = marketOf(eqFunds.map((h) => ({ value: Number(h.currentValue) || 0, below: belowOf(h) })));
      if (mk.state === "good") {
        const pv = {};
        for (const h of mfHoldings || []) if (Number(h.units) > 0) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0);
        const overOf = (h) => {
          const t = Number(h.targetAllocationPct) || 0;
          return t > 0 && pv[h.portfolioId] > 0 ? (Number(h.currentValue) || 0) - pv[h.portfolioId] * t / 100 : 0;
        };
        const cands = eqFunds.map((h) => ({ h, free: (Number(h.currentValue) || 0) - (sold[fkey(h)] || 0) })).filter((x) => x.free >= 1e3).sort((a, b) => overOf(b.h) - overOf(a.h) || b.free - a.free);
        const byOwner = {};
        for (const c of cands) {
          const o = ownerOfP[c.h.portfolioId] || c.h.portfolioId;
          (byOwner[o] = byOwner[o] || []).push(c);
        }
        const groups = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, c) => t + c.free, 0) - a[1].reduce((t, c) => t + c.free, 0));
        let left = efNeed;
        const mine = [];
        for (const [owner, cs] of groups) {
          if (left < 1e3) break;
          const sells = [];
          for (const c of cs) {
            if (left < 1e3) break;
            const v = Math.min(left, c.free);
            if (v < 1e3) continue;
            sold[fkey(c.h)] = (sold[fkey(c.h)] || 0) + v;
            const nav = navOf3(c.h);
            sells.push({ fund: c.h, portfolioId: c.h.portfolioId, value: v, units: nav ? v / nav : null, all: v >= (Number(c.h.currentValue) || 0) - 1 });
            left -= v;
          }
          if (!sells.length) continue;
          const pid = sells[0].portfolioId;
          const buy = safeFunds.filter((h) => {
            var _a2;
            return !h.lumpsumRestricted && (ownerOfP[h.portfolioId] || h.portfolioId) === owner && ((_a2 = eqH(h)) != null ? _a2 : 1) < SAFE_MAX2;
          }).sort((x, y) => (y.portfolioId === pid) - (x.portfolioId === pid) || liquidLike(y) - liquidLike(x) || (Number(y.currentValue) || 0) - (Number(x.currentValue) || 0))[0] || null;
          mine.push({ t: "refill", optional: true, goal: efP.goal, portfolioId: pid, owner, total: sells.reduce((t, x) => t + x.value, 0), sells, buy, below: mk.below, need: efNeed });
        }
        for (const x of mine) steps.push(mine.length > 1 ? __spreadProps(__spreadValues({}, x), { split: true }) : x);
      }
    }
    const am = addMoney || ownGaps(plans);
    let extraSip = 0;
    if (am && am.lump > 0) {
      const all = allGoalsToday(plans);
      const lump = am.lump, sip = am.sip;
      extraSip = sip;
      const moved = steps.reduce((t, x) => t + (x.t === "protect" || x.t === "warn" ? x.total || 0 : x.t === "switch" ? (x.toSafe ? 1 : -1) * (x.total || 0) : x.t === "cash" ? -(x.total || 0) : 0), 0);
      let toDebt = Math.min(lump, Math.round(Math.max(0, ((_g = am.debtNeed) != null ? _g : all.debtNeed) - all.debtHave - moved) / 100) * 100);
      const sliver = Math.min(Math.max(5e3, 0.02 * lump), lump * 0.25);
      if (toDebt < sliver) toDebt = 0;
      else if (lump - toDebt < sliver) toDebt = lump;
      const toEq2 = lump - toDebt;
      let sipDebt = Math.min(sip, Math.max(0, Math.round((am.sipDebt != null ? am.sipDebt : lump > 0 ? sip * toDebt / lump : 0) / 100) * 100));
      if (sipDebt < 500) sipDebt = 0;
      else if (sip - sipDebt < 500) sipDebt = sip;
      const sipEq = sip - sipDebt;
      const openIds = new Set((poolItems2 || []).filter((i) => i.type === "MF" && i.included && !isClosedPortfolio((mfPortfolios || []).find((x) => x.portfolioId === i.id), mfHoldings)).map((i) => i.id));
      const held2 = (mfHoldings || []).filter((h) => openIds.has(h.portfolioId) && Number(h.units) > 0);
      const debtFund = (mode) => held2.filter((h) => {
        const e = eqH(h);
        return e != null && e < SAFE_MAX2 && !(mode === "sip" ? h.sipRestricted : h.lumpsumRestricted);
      }).sort((x, y) => liquidLike(y) - liquidLike(x) || (Number(y.currentValue) || 0) - (Number(x.currentValue) || 0))[0] || null;
      const takesSip = (pid) => held2.some((h) => {
        var _a2;
        return h.portfolioId === pid && !h.sipRestricted && ((_a2 = eqH(h)) != null ? _a2 : 1) >= EQ_MIN2;
      });
      const sipPortfolio = (pid) => {
        if (pid && takesSip(pid)) return pid;
        const who = pid ? ownerOfP[pid] : null;
        const cands = [...openIds].filter(takesSip).sort((x, y) => (ownerOfP[y] === who) - (ownerOfP[x] === who) || held2.filter((h) => h.portfolioId === y).reduce((t, h) => t + (Number(h.currentValue) || 0), 0) - held2.filter((h) => h.portfolioId === x).reduce((t, h) => t + (Number(h.currentValue) || 0), 0));
        return cands[0] || null;
      };
      const funds = {}, ports = {};
      const addBuy = (fund, amount, k) => {
        if (!(amount > 0)) return;
        const key = fund ? fkey(fund) : `none::${k}`;
        (funds[key] = funds[key] || { fund, portfolioId: (fund == null ? void 0 : fund.portfolioId) || null, amount: 0, kind: k }).amount += amount;
      };
      addBuy(debtFund("lump"), toDebt, "debt");
      const parts = (am.parts || []).filter((x) => x.gap >= 1e3);
      const eqParts = parts.filter((x) => x.p && !x.p.ef && x.p.state === "short" && x.p.years > 0);
      const base = eqParts.length ? eqParts : parts.filter((x) => x.p);
      const W = base.reduce((t, x) => t + x.gap, 0) || 1;
      let eqLeft = toEq2, sipLeft = sipEq;
      base.forEach((x, i) => {
        const last = i === base.length - 1;
        const eqLump = last ? eqLeft : Math.min(eqLeft, Math.round(toEq2 * x.gap / W / 100) * 100);
        const eqSip = last ? sipLeft : Math.min(sipLeft, Math.round(sipEq * x.gap / W / 100) * 100);
        eqLeft -= eqLump;
        sipLeft -= eqSip;
        const pid = portfolioFor(x.p, { mfHoldings, poolItems: poolItems2, mfPortfolios });
        const hs = (mfHoldings || []).filter((h) => {
          var _a2;
          return h.portfolioId === pid && Number(h.units) > 0 && !h.lumpsumRestricted && ((_a2 = eqH(h)) != null ? _a2 : 1) >= EQ_MIN2;
        });
        const att = { items: hs.map((h) => ({ kind: "mf", portfolioId: pid, holding: h, value: Number(h.currentValue) || 1 })) };
        const buys = pid && eqLump > 0 && hs.length ? splitSip({ att, amount: eqLump, mfHoldings: hs }) : [];
        for (const b of buys) addBuy(b.fund, b.amount, "equity");
        if (eqLump > 0 && !buys.length) addBuy(null, eqLump, "equity");
        const sp = sipPortfolio(pid), k = sp || "";
        if (eqSip > 0) (ports[k] = ports[k] || { portfolioId: sp, sip: 0, sipFrom: sp ? portSip(sp) : 0, kind: "equity" }).sip += eqSip;
      });
      if (!base.length && toEq2 > 0) addBuy(null, toEq2, "equity");
      let rows = Object.values(ports).filter((r) => r.sip > 0);
      if (!rows.length && sipEq > 0) rows = [{ portfolioId: null, sip: sipEq, sipFrom: 0, kind: "equity" }];
      if (sipDebt > 0) {
        const f = debtFund("sip");
        rows.unshift({ portfolioId: (f == null ? void 0 : f.portfolioId) || null, fund: f, sip: sipDebt, sipFrom: f ? Number(f.ongoingSIP) || 0 : 0, kind: "debt" });
      }
      let move = null;
      if (((_h = am.move) == null ? void 0 : _h.amount) >= 500) {
        const pv = {};
        for (const h of mfHoldings || []) if (Number(h.units) > 0) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0);
        const overOf = (h) => {
          const t = Number(h.targetAllocationPct) || 0;
          return t > 0 && pv[h.portfolioId] > 0 ? (Number(h.currentValue) || 0) / pv[h.portfolioId] * 100 - t : 0;
        };
        const sips = held2.filter((h) => {
          var _a2;
          return (Number(h.ongoingSIP) || 0) > 0 && ((_a2 = eqH(h)) != null ? _a2 : 1) >= EQ_MIN2;
        });
        const byOwner = {};
        for (const h of sips) {
          const o = ownerOfP[h.portfolioId] || h.portfolioId;
          (byOwner[o] = byOwner[o] || []).push(h);
        }
        const owners = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, h) => t + Number(h.ongoingSIP), 0) - a[1].reduce((t, h) => t + Number(h.ongoingSIP), 0));
        let left = am.move.amount;
        const rowsM = [];
        for (const [owner, hs] of owners) {
          if (left < 500) break;
          const debt = held2.filter((h) => {
            var _a2;
            return (ownerOfP[h.portfolioId] || h.portfolioId) === owner && !h.sipRestricted && ((_a2 = eqH(h)) != null ? _a2 : 1) < SAFE_MAX2;
          }).sort((x, y) => liquidLike(y) - liquidLike(x) || (Number(y.currentValue) || 0) - (Number(x.currentValue) || 0))[0] || null;
          const same = (h) => debt && h.portfolioId === debt.portfolioId ? 1 : 0;
          const cuts = [];
          for (const h of hs.slice().sort((a, b) => same(b) - same(a) || overOf(b) - overOf(a) || Number(b.ongoingSIP) - Number(a.ongoingSIP))) {
            if (left < 500) break;
            const from = Number(h.ongoingSIP) || 0;
            const cut = left >= from ? from : Math.floor(Math.min(left, from - 500) / 500) * 500;
            if (cut < 500 && cut !== from) continue;
            cuts.push({ fund: h, portfolioId: h.portfolioId, from, to: from - cut, cut });
            left -= cut;
          }
          if (!cuts.length) continue;
          const pid = cuts[0].portfolioId;
          rowsM.push({ owner, portfolioId: (debt == null ? void 0 : debt.portfolioId) || pid, debt, from: debt ? Number(debt.ongoingSIP) || 0 : 0, amount: cuts.reduce((t, c) => t + c.cut, 0), cuts });
        }
        const total = rowsM.reduce((t, r) => t + r.amount, 0);
        const newSip = am.move.newSip + Math.max(0, Math.ceil((am.move.amount - total) / 500) * 500);
        if (total >= 500 && newSip + 500 <= sip) move = __spreadProps(__spreadValues({}, am.move), { total, rows: rowsM, newSip });
      }
      steps.splice(shortAt, 0, {
        t: "short",
        goals: parts.map((x) => x.goal),
        gap: parts.reduce((t, x) => t + x.gap, 0),
        sip,
        lump,
        now: am.now || 0,
        nowGoals: am.nowGoals || [],
        debtNeed: (_i = am.debtNeed) != null ? _i : all.debtNeed,
        efSip: Math.min(sipDebt, am.efSip || 0),
        toDebt,
        toEq: toEq2,
        moved,
        sipStops: !!am.sipStops,
        sipRows: rows.filter((r) => r.sip > 0),
        move,
        buys: Object.values(funds).sort((x, y) => (x.kind === "debt" ? -1 : 0) - (y.kind === "debt" ? -1 : 0) || y.amount - x.amount),
        parts: parts.map((x) => ({ goal: x.goal, gap: x.gap, now: !!x.now, portfolioId: x.p ? portfolioFor(x.p, { mfHoldings, poolItems: poolItems2, mfPortfolios }) : null }))
      });
    }
    const runningSip = Math.round((mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0).reduce((t, h) => t + (Number(h.ongoingSIP) || 0), 0));
    const banner = am && am.lump > 0 && extraSip >= Math.max(5e3, runningSip * 0.25) ? { runningSip, extraSip, needSip: runningSip + extraSip, shortBy: am.lump } : null;
    const runningContrib = Math.round((otherInvList || []).filter((i) => included.has(i.investmentId)).reduce((t, i) => t + monthlyContribution(i), 0));
    return { steps, banner, runningSip, runningContrib, covered: coveredOf };
  }

  // src/utils/portfolioOwners.js
  var flat = (s) => String(s != null ? s : "").toLowerCase().replace(/\s+/g, " ").trim().replace(/ -$/, "");
  function accountOf(p, accounts) {
    const key = flat(p == null ? void 0 : p.investmentAccountId), l = accounts || [];
    if (!key) return null;
    const named = l.filter((a) => flat(a.accountName)), best = (q) => q.sort((x, y) => flat(y.accountName).length - flat(x.accountName).length)[0];
    const sure = l.find((a) => flat(a.accountId) === key) || named.find((a) => flat(`${a.accountName} - ${a.platformBroker || ""}`) === key) || l.find((a) => a.accountClientId && flat(a.accountClientId) === key) || named.find((a) => flat(a.accountName) === key) || best(named.filter((a) => key.startsWith(`${flat(a.accountName)} - `)));
    if (sure) return sure;
    const at = key.lastIndexOf(" - "), same = at > 0 ? l.filter((a) => flat(a.platformBroker) === key.slice(at + 3)) : [];
    return same.length && same.every((a) => a.memberId === same[0].memberId) ? same[0] : null;
  }
  var memberOf = (v, people) => {
    const k = flat(v);
    return k ? people.find((m) => flat(m.memberId) === k) || people.find((m) => flat(m.memberName) === k) || null : null;
  };
  function personIn(text, people) {
    const said = new Set(flat(text).split(/[^\p{L}\p{N}]+/u)), hit = people.filter((m) => {
      const w = flat(m.memberName).split(" ")[0];
      return w.length > 2 && said.has(w);
    });
    return hit.length === 1 ? hit[0] : null;
  }
  function withPortfolioOwners(portfolios, investmentAccounts, members) {
    if (!portfolios) return portfolios;
    const people = members || [];
    return portfolios.map((p) => {
      const own = memberOf(p.ownerId, people);
      if (own) return own.memberId === p.ownerId && p.ownerName ? p : __spreadProps(__spreadValues({}, p), { ownerId: own.memberId, ownerName: p.ownerName || own.memberName || "" });
      const a = accountOf(p, investmentAccounts), m = a && (memberOf(a.memberId, people) || memberOf(a.memberName, people)) || ((a == null ? void 0 : a.memberId) ? null : personIn(p.investmentAccountId, people));
      if (m) return __spreadProps(__spreadValues({}, p), { ownerId: m.memberId, ownerName: p.ownerName || m.memberName || "" });
      return p.ownerId || !(a == null ? void 0 : a.memberId) ? p : __spreadProps(__spreadValues({}, p), { ownerId: a.memberId, ownerName: p.ownerName || a.memberName || "" });
    });
  }

  // src/utils/fundsDashboard.js
  function resolvePortfolioOwners(mfPortfolios, investmentAccounts, members) {
    const accounts = investmentAccounts || [];
    const people = members || [];
    return (mfPortfolios || []).filter((p) => p.status !== "Inactive").map((p) => {
      const account = accountOf(p, accounts);
      const ownerId = p.ownerId && people.some((m) => m.memberId === p.ownerId) ? p.ownerId : (account == null ? void 0 : account.memberId) || p.ownerId || "";
      const member = ownerId ? people.find((m) => m.memberId === ownerId) : null;
      return __spreadProps(__spreadValues({}, p), { ownerId, ownerName: (member == null ? void 0 : member.memberName) || p.ownerName || "" });
    });
  }

  // src/utils/goalsCompute.js
  function readPoolChoice(settings) {
    try {
      const c = JSON.parse((settings == null ? void 0 : settings.GoalsPool) || "{}");
      return { off: Array.isArray(c.off) ? c.off : [], on: Array.isArray(c.on) ? c.on : [] };
    } catch (e) {
      return { off: [], on: [] };
    }
  }
  function computeGoalPool(d) {
    const { goalList, mfPortfolios, mfHoldings: rawHoldings, stockPortfolios, stockHoldings, otherInvList, assetAllocations, settings, members, investmentAccounts, goalPortfolioMappings: savedLinks, mfTransactions, stockTransactions } = d;
    const mfHoldings = withPortfolioSip(rawHoldings, mfPortfolios, d.mfTransactions);
    const allocMap = {};
    (assetAllocations || []).forEach((a) => {
      if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation;
    });
    const eqOf = (h) => riskFraction(h, allocMap);
    const choice = readPoolChoice(settings);
    const goals = (withGoalExtras(goalList, settings) || []).filter((g) => g.isActive !== false);
    const people = members || [];
    const mfP = resolvePortfolioOwners(mfPortfolios, investmentAccounts, people);
    const stP = (stockPortfolios || []).map((p) => {
      var _a;
      return __spreadProps(__spreadValues({}, p), { ownerName: p.ownerName || ((_a = people.find((m) => m.memberId === p.ownerId)) == null ? void 0 : _a.memberName) || "" });
    });
    const withGoal = new Set(goals.map((g) => String(g.familyMemberName || "").trim().toLowerCase()));
    const kidNames = people.filter((m) => /^(son|daughter)$/i.test(String(m.relationship || "").trim()) && !withGoal.has(String(m.memberName || "").trim().toLowerCase())).map((m) => m.memberName);
    const kidGoalNames = people.filter((m) => /^(son|daughter)$/i.test(String(m.relationship || "").trim()) && withGoal.has(String(m.memberName || "").trim().toLowerCase())).map((m) => m.memberName);
    const rets = goals.filter((g) => g.goalType === "Retirement" && Number.isFinite(new Date(g.targetDate).getTime())), today = /* @__PURE__ */ new Date();
    const retired = (owner) => {
      const own = rets.filter((g) => nm(g.familyMemberName) && nm(g.familyMemberName) === nm(owner)), l = own.length ? own : rets;
      return l.length > 0 && l.every((g) => new Date(g.targetDate) <= today);
    };
    const items = poolItems({ mfPortfolios: mfP, mfHoldings, stockPortfolios: stP, stockHoldings, otherInvList, eqOf, choice, kidNames, kidGoalNames, retired });
    const reserved = savedLinks || [];
    const setAside = readSetAside(settings);
    const ownerOf = (pid) => {
      var _a;
      return ((_a = items.find((i) => i.id === pid)) == null ? void 0 : _a.owner) || "";
    };
    const lock = lockStatus({ setAside, mfTransactions, stockTransactions, ownerOf });
    const otherKnown = Array.isArray(otherInvList) && otherInvList.length > 0;
    const shared = sharePool({ goals, items, reserved, setAside, lock, otherKnown });
    return __spreadValues({ items, choice, eqOf, allocMap, lock }, shared);
  }
  function poolAttribution(raw, pool) {
    const goals = (withGoalExtras(raw == null ? void 0 : raw.goalList, raw == null ? void 0 : raw.settings) || []).filter((g) => g.isActive !== false);
    const mfHoldings = withPortfolioSip(raw == null ? void 0 : raw.mfHoldings, raw == null ? void 0 : raw.mfPortfolios, raw == null ? void 0 : raw.mfTransactions);
    const allocMap = {};
    ((raw == null ? void 0 : raw.assetAllocations) || []).forEach((a) => {
      if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation;
    });
    return attributeFamilyGoals({ goals, mappings: (pool == null ? void 0 : pool.mappings) || [], mfHoldings, stockHoldings: raw == null ? void 0 : raw.stockHoldings, otherInvList: raw == null ? void 0 : raw.otherInvList, allocMap });
  }
  var YEAR = 365.25 * 864e5;
  var nm = (x) => String(x || "").trim().toLowerCase();
  var c100 = (x) => Math.ceil(x / 100) * 100;
  var c500 = (x) => Math.ceil(x / 500) * 500;
  function planCore(raw, pool) {
    var _a;
    const { goalList: rawGoals, mfHoldings: rawHoldings, assetAllocations, mfPortfolios, mfTransactions, settings } = raw;
    const goalList = withGoalExtras(rawGoals, settings);
    if (!goalList) return null;
    const mfHoldings = withPortfolioSip(rawHoldings, mfPortfolios, mfTransactions);
    const goalPortfolioMappings = pool.mappings;
    const allocMap = {};
    (assetAllocations || []).forEach((a) => {
      if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation;
    });
    const active2 = goalList.filter((g) => g.isActive !== false);
    const attribution = poolAttribution(raw, pool);
    const eqOf = (h) => riskFraction(h, allocMap);
    const included = new Set(pool.items.filter((i) => i.included).map((i) => i.id));
    const now = /* @__PURE__ */ new Date();
    const rets = active2.filter((g) => g.goalType === "Retirement" && new Date(g.targetDate) > now).sort((a, b) => new Date(a.targetDate) - new Date(b.targetDate));
    const monthsTo = (owner) => {
      const g = rets.find((x) => nm(x.familyMemberName) && nm(x.familyMemberName) === nm(owner)) || rets[0];
      return g ? Math.max(1, Math.round((new Date(g.targetDate) - now) / YEAR * 12)) : Infinity;
    };
    const ownerOfItem = Object.fromEntries(pool.items.map((i) => [i.id, i.owner]));
    const byEnd = {};
    const flows = (owner, amount) => {
      if (amount > 0) {
        const m = monthsTo(owner);
        byEnd[m] = (byEnd[m] || 0) + amount;
      }
    };
    let debtStream = 0;
    let eqStream = 0;
    for (const h of mfHoldings || []) if (included.has(h.portfolioId) && Number(h.units) > 0) {
      flows(ownerOfItem[h.portfolioId], Number(h.ongoingSIP) || 0);
      if (eqOf(h) < 0.2) debtStream += Number(h.ongoingSIP) || 0;
      else if (eqOf(h) >= 0.65) eqStream += Number(h.ongoingSIP) || 0;
    }
    for (const i of pool.items) if (i.included && i.type === "Other" && i.kind === "pool") {
      flows(i.owner, Number(i.monthly) || 0);
      if (!(i.eq > 0)) debtStream += Number(i.monthly) || 0;
    }
    const stream = Object.entries(byEnd).map(([m, amount]) => ({ amount, months: m === "Infinity" ? Infinity : Number(m) }));
    const args = { goals: active2, attribution, mfHoldings, mappings: goalPortfolioMappings, eqOf, pool: true, stream, sipMonths: monthsTo(null), debtStream };
    const plan = buildGoalPlan(args);
    for (const p of plan.goals) {
      const a = (_a = pool.aside) == null ? void 0 : _a[p.goal.goalId];
      if (a) p.withdrawn = a.withdrawn || 0;
    }
    return { plan, args, goalList, mfHoldings, active: active2, allocMap, eqOf, included, goalPortfolioMappings, debtStream, eqStream };
  }
  function withNewMoney(raw, amount) {
    const fd = { investmentId: "__new_money__", investmentName: "New money", investmentType: "Fixed Deposit", investmentCategory: "Debt", familyMemberName: "", currentValue: amount, investedAmount: amount, status: "Active", dynamicFields: {} };
    return __spreadProps(__spreadValues({}, raw), { otherInvList: [...raw.otherInvList || [], fd] });
  }
  function addMoneyFor(raw, pool, core) {
    const shortOf = (p) => goalStatus(p).short || 0;
    const total = (c) => c ? c.plan.goals.reduce((t, p) => t + shortOf(p), 0) : 0;
    const goals = core.plan.goals;
    const s0 = total(core);
    if (!(s0 >= 1e3)) return null;
    const run = (amount) => {
      const d = withNewMoney(raw, amount);
      return planCore(d, computeGoalPool(d));
    };
    let lump = c100(s0), after = null;
    for (let i = 0; i < 6; i++) {
      after = run(lump);
      const r = total(after);
      if (r < 500) break;
      lump = c100(lump + r);
    }
    const needAfter = after ? allGoalsToday(after.plan.goals) : null;
    const nowGoals = goals.filter((p) => (p.state === "due" || p.isRet && p.years <= 0) && shortOf(p) >= 1e3);
    const ef = goals.find((p) => p.ef && p.state === "short");
    const efShort = ef ? -ef.gap : 0;
    if (nowGoals.length && ef) nowGoals.unshift(ef);
    const now = c100(nowGoals.reduce((t, p) => t + shortOf(p), 0));
    const efSip = ef && !nowGoals.length ? c500(Math.max(0, efShort / 12 - (core.debtStream || 0))) : 0;
    const fut = (plan) => plan.goals.filter((p) => !p.ef && p.state === "short" && p.years > 0);
    const base = now > 0 ? run(now) : core;
    const short0 = base ? fut(base.plan) : [];
    let sipFut = 0;
    if (short0.length) {
      const a = __spreadProps(__spreadValues({}, base.args), { stream: [...base.args.stream, ...efSip > 0 ? [{ amount: efSip, months: base.args.sipMonths }] : []], debtStream: (base.args.debtStream || 0) + efSip });
      const open = (goals2) => goals2.some((p) => !p.ef && p.state !== "due" && p.years > 0 && p.gap < -100);
      const ok = (x) => !open(buildGoalPlan(__spreadProps(__spreadValues({}, a), { stream: [...a.stream, { amount: x, months: a.sipMonths }] })).goals);
      let lo = 0, hi = Math.max(500, short0.reduce((t, p) => t + (p.addSip || 0), 0));
      for (let i = 0; i < 6 && !ok(hi); i++) {
        lo = hi;
        hi *= 2;
      }
      for (let i = 0; i < 24 && hi - lo > 100; i++) {
        const mid = (lo + hi) / 2;
        if (ok(mid)) hi = mid;
        else lo = mid;
      }
      sipFut = c500(hi);
    }
    let move = null;
    if (efSip > 0) {
      const want = Math.max(0, efShort / 12 - (core.debtStream || 0));
      const amount = Math.min(c500(want), Math.floor((core.eqStream || 0) / 500) * 500);
      if (amount >= 500) {
        const rest = c500(Math.max(0, want - amount));
        const aR = __spreadProps(__spreadValues({}, base.args), { stream: [...base.args.stream, ...rest > 0 ? [{ amount: rest, months: base.args.sipMonths }] : []], debtStream: (base.args.debtStream || 0) + amount + rest });
        const shortR = (goals2) => goals2.some((p) => !p.ef && p.state !== "due" && p.years > 0 && p.gap < -100);
        const okR = (x) => !shortR(buildGoalPlan(__spreadProps(__spreadValues({}, aR), { stream: [...aR.stream, ...x > 0 ? [{ amount: x, months: aR.sipMonths }] : []] })).goals);
        let more = 0;
        if (!okR(0)) {
          let lo = 0, hi = Math.max(500, sipFut);
          for (let i = 0; i < 8 && !okR(hi); i++) {
            lo = hi;
            hi *= 2;
          }
          for (let i = 0; i < 24 && hi - lo > 100; i++) {
            const mid = (lo + hi) / 2;
            if (okR(mid)) hi = mid;
            else lo = mid;
          }
          more = c500(hi);
        }
        move = { amount, months: 12, rest, more, newSip: rest + more };
      }
    }
    const w = short0.reduce((t, p) => t + (p.addSip || 0), 0);
    const debtShare = w > 0 ? short0.reduce((t, p) => t + (p.addSip || 0) * (1 - (p.eqTarget || 0) / 100), 0) / w : 0;
    const sipStops = short0.some((p) => {
      var _a, _b;
      return Number.isFinite((_a = p.flow) == null ? void 0 : _a.plusUntil) && (((_b = p.path) == null ? void 0 : _b.n) || 0) > p.flow.plusUntil;
    });
    const parts = goals.filter((p) => shortOf(p) >= 1e3).map((p) => ({ p, goal: p.goal, gap: shortOf(p), now: nowGoals.includes(p) })).sort((x, y) => y.now - x.now || (y.p.ef ? 1 : 0) - (x.p.ef ? 1 : 0) || x.p.years - y.p.years);
    return {
      lump,
      sip: sipFut + efSip,
      sipFut,
      efSip,
      sipDebt: efSip + sipFut * debtShare,
      now,
      nowGoals: nowGoals.map((p) => p.goal),
      sipStops,
      parts,
      debtNeed: needAfter ? needAfter.debtNeed : null,
      move
    };
  }
  function computeGoalsPlan(raw, pool) {
    const core = planCore(raw, pool);
    if (!core) return { plan: null, todo: null, pool };
    const { plan, mfHoldings, active: active2, allocMap, eqOf, included, goalPortfolioMappings } = core;
    const { otherInvList, mfPortfolios, mfTransactions } = raw;
    const efTake = new Set(goalPortfolioMappings.filter((m) => {
      var _a;
      return ((_a = active2.find((g) => g.goalId === m.goalId)) == null ? void 0 : _a.goalType) === "Emergency Fund";
    }).map((m) => m.portfolioId));
    const cashItems = pool.items.filter((i) => i.included && i.type === "Other" && /cash|saving/i.test(i.otherType || "") && !efTake.has(i.id));
    const ownerOf = Object.fromEntries(pool.items.filter((i) => i.type === "MF").map((i) => [i.id, String(i.owner || "").trim() || i.id]));
    const taxOf = taxInfo({ mfHoldings, mfTransactions });
    const lockedRs = lockedValues(__spreadValues(__spreadValues({}, pool.aside), pool.held));
    const ef = plan.goals.find((p) => p.ef);
    const efCredit = ef ? Math.max(0, 12 * (core.debtStream || 0) - Math.max(0, (ef.target || 0) - (ef.has || 0))) : 0;
    plan.family = familyPlan({ plans: plan.goals.filter((p) => !(p.state === "due" && !p.isRet)), mfHoldings, included, cashItems, eqOf, lockedIds: new Set(pool.items.filter((i) => i.locked).map((i) => i.id)), ownerOf, taxOf, lockedRs, efCredit });
    plan.extra = pool.extra || 0;
    const addMoney = addMoneyFor(raw, pool, core);
    const todo = goalTodo({ plans: plan.goals, family: plan.family, poolItems: pool.items, mfHoldings, mfPortfolios, otherInvList, lockedRs, eqOf, addMoney, efCredit });
    return { plan, todo, pool, active: active2, allocMap };
  }

  // src/utils/moneyLent.js
  var DAY5 = 864e5;
  var num4 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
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
    let whole2 = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (addMonths(a, whole2) > b) whole2 -= 1;
    const rest = Math.round((b - addMonths(a, whole2)) / DAY5);
    return whole2 + rest / 30;
  }
  var daysBetween = (a, b) => a && b && b > a ? Math.round((b - a) / DAY5) : 0;
  function lentDyn(i) {
    let d = (i == null ? void 0 : i.dynamicFields) || {};
    try {
      if (typeof d === "string") d = JSON.parse(d);
      if (typeof d === "string") d = JSON.parse(d);
    } catch (e) {
      d = {};
    }
    d = d && typeof d === "object" ? d : {};
    const received = (Array.isArray(d.received) ? d.received : []).map((p) => ({ date: dayText(toDay(p == null ? void 0 : p.date)), amount: num4(p == null ? void 0 : p.amount) })).filter((p) => p.date && p.amount > 0);
    return __spreadProps(__spreadValues({}, d), {
      rateKind: ["year", "month"].includes(d.rateKind) ? d.rateKind : "none",
      rate: num4(d.rate),
      backKind: ["once", "monthly"].includes(d.backKind) ? d.backKind : "open",
      monthly: num4(d.monthly),
      received
    });
  }
  var yearRate = (kind, rate) => kind === "month" ? num4(rate) * 12 : kind === "year" ? num4(rate) : 0;
  function lentNow(i, now = /* @__PURE__ */ new Date()) {
    const d = lentDyn(i), today = toDay(now);
    const given = Math.max(0, num4(i == null ? void 0 : i.investedAmount));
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
        const first2 = toDay(d.firstDue) || (givenOn ? addMonths(givenOn, 1) : null);
        if (first2) {
          const paidFor = Math.floor((received + 0.5) / d.monthly);
          next = addMonths(first2, paidFor);
          let k = paidFor;
          while (k < paidFor + 600 && addMonths(first2, k) < today) {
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
  function withLentToday(list, now = /* @__PURE__ */ new Date()) {
    if (!Array.isArray(list) || !list.some(isLent)) return list;
    return list.map((i) => {
      if (!isLent(i)) return i;
      const s = lentNow(i, now);
      return s.closed ? __spreadProps(__spreadValues({}, i), { currentValue: 0 }) : __spreadProps(__spreadValues({}, i), { currentValue: s.owed });
    });
  }
  var isFamilyLoan = (l) => /^from family or friend$/i.test(String((l == null ? void 0 : l.liabilityType) || "").trim());
  var asLent = (l) => {
    const d = lentDyn(l);
    return { investedAmount: Number(d.amount) || 0, status: (l == null ? void 0 : l.status) === "Closed" || (l == null ? void 0 : l.status) === "Inactive" ? "Repaid" : "Active", dynamicFields: d };
  };
  var loanNow = (l, now = /* @__PURE__ */ new Date()) => lentNow(asLent(l), now);
  function withFamilyLoansToday(list, now = /* @__PURE__ */ new Date()) {
    if (!Array.isArray(list) || !list.some(isFamilyLoan)) return list;
    return list.map((l) => isFamilyLoan(l) && l.status === "Active" ? __spreadProps(__spreadValues({}, l), { outstandingBalance: loanNow(l, now).owed }) : l);
  }

  // src/data/insuranceEmergency.js
  var EMERGENCY_KEYS = ["agentName", "agentPhone", "helpline", "papersAt", "familyNote"];
  function emergencyOf(policy) {
    const d = policy && policy.dynamicFields || {};
    return Object.fromEntries(EMERGENCY_KEYS.map((k) => {
      var _a;
      return [k, String((_a = d[k]) != null ? _a : "").trim()];
    }));
  }
  var fromOffice = (policy) => String((policy && policy.dynamicFields || {}).employer || "") === "yes";
  var isHealth = (type) => ["health", "health insurance"].includes(String(type || "").toLowerCase());
  var isLife = (type) => ["term life", "life insurance", "term"].includes(String(type || "").toLowerCase());

  // src/utils/insurance.js
  var num5 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  function dynOf(p) {
    let d = p == null ? void 0 : p.dynamicFields;
    try {
      if (typeof d === "string") d = JSON.parse(d || "{}");
    } catch (e) {
      d = {};
    }
    return d && typeof d === "object" ? d : {};
  }
  var live = (p) => ((p == null ? void 0 : p.status) || "Active") === "Active";
  function coversOf(p) {
    const c = dynOf(p).covers, l = Array.isArray(c) ? c.map(String).filter(Boolean) : [];
    return l.length ? l : (p == null ? void 0 : p.memberId) ? [String(p.memberId)] : [];
  }
  var coversPerson = (p, id) => coversOf(p).includes(id);
  var healthKind = (p) => ["topup", "super"].includes(dynOf(p).healthKind) ? dynOf(p).healthKind : "base";
  var deductibleOf = (p) => healthKind(p) === "base" ? 0 : num5(dynOf(p).deductible);
  function healthOrder(policies, id) {
    const mine = (policies || []).filter((p) => live(p) && isHealth(p.policyType) && (!id || coversPerson(p, id)));
    const base = mine.filter((p) => healthKind(p) === "base").sort((a, b) => fromOffice(b) - fromOffice(a) || num5(b.sumAssured) - num5(a.sumAssured));
    const tops = mine.filter((p) => healthKind(p) !== "base").sort((a, b) => deductibleOf(a) - deductibleOf(b) || num5(b.sumAssured) - num5(a.sumAssured));
    const steps = [], gaps = [];
    let at = 0;
    for (const p of [...base, ...tops]) {
      const from = Math.max(at, deductibleOf(p)), to = from + num5(p.sumAssured);
      if (from > at) gaps.push({ from: at, to: from });
      steps.push({ p, kind: healthKind(p), office: fromOffice(p), from, to });
      at = to;
    }
    return { steps, gaps, total: steps.reduce((s, x) => s + num5(x.p.sumAssured), 0) };
  }
  function healthGroups(policies, ids) {
    const by = /* @__PURE__ */ new Map(), bare = [];
    for (const id of ids || []) {
      const o = healthOrder(policies, id);
      if (!o.steps.length) {
        bare.push(id);
        continue;
      }
      const key = o.steps.map((s) => s.p.policyId).join("|");
      if (!by.has(key)) by.set(key, __spreadValues({ people: [] }, o));
      by.get(key).people.push(id);
    }
    return { groups: [...by.values()].sort((a, b) => b.steps.length - a.steps.length || b.people.length - a.people.length), bare };
  }
  function coverWords(policies, people, inr) {
    const health = (policies || []).filter((p) => live(p) && isHealth(p.policyType)), name = Object.fromEntries((people || []).map((m) => [m.memberId, String(m.memberName || "").trim().split(/\s+/)[0]]));
    if (!health.length || people.length > 1 && !health.every((p) => Array.isArray(dynOf(p).covers))) return [];
    const { groups, bare } = healthGroups(health, people.map((m) => m.memberId)), and2 = (l) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`, who = (ids) => and2(ids.map((id) => name[id]));
    if (!groups.length || groups.length === 1 && groups[0].steps.length < 2 && !bare.length) return [];
    const say = (s, k) => `${k ? "then " : ""}${policyWords(s.p)}${s.office ? " from the office" : ""} ${s.kind === "base" ? `(${inr(num5(s.p.sumAssured))})` : `above ${inr(s.from)}`}`;
    return [...groups.map((g) => ({ who: who(g.people), text: g.steps.map(say).join(", ") })), ...bare.length ? [{ who: who(bare), text: "no health cover in the app" }] : []];
  }
  function policyWords(p) {
    const c = String((p == null ? void 0 : p.company) || "").trim(), n = String((p == null ? void 0 : p.policyName) || "").trim();
    return !c || !n ? n || c || String((p == null ? void 0 : p.policyType) || "") : n.toLowerCase().startsWith(c.toLowerCase().split(/\s+/)[0]) ? n : `${c} ${n}`;
  }
  var MONTHS = { Monthly: 1, Quarterly: 3, "Half-Yearly": 6, "Half Yearly": 6, "One time": 0 };
  var premiumMonths = (p) => {
    var _a;
    return (_a = MONTHS[p == null ? void 0 : p.premiumFrequency]) != null ? _a : 12;
  };
  function payTerm(p) {
    const x = dynOf(p), years = num5(x.payYears), from = toDay(x.startDate), m = premiumMonths(p);
    if (!isLife(p == null ? void 0 : p.policyType) || !(years > 0) || !from || !m) return null;
    const end = addMonths(from, years * 12);
    return { years, last: addMonths(from, years * 12 - m), over: new Date(end.getFullYear(), end.getMonth(), end.getDate() - 12) };
  }
  function paidUp(p, now = /* @__PURE__ */ new Date()) {
    const t = payTerm(p), next = toDay(dynOf(p).renewalDate);
    return !!t && (next || toDay(now)) >= t.over;
  }

  // src/utils/budget.js
  var BUDGET_KEY = "Budget";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var num6 = (v) => Number(v) || 0;
  function loanMonthsLeft(balance, emi, ratePct) {
    const b = num6(balance), e = num6(emi), r = num6(ratePct) / 1200;
    if (b <= 0 || e <= 0) return null;
    if (r <= 0) return Math.ceil(b / e);
    const x = 1 - r * b / e;
    return x <= 0 ? Infinity : Math.ceil(-Math.log(x) / Math.log(1 + r));
  }
  function readBudget(settings) {
    try {
      const b = JSON.parse((settings == null ? void 0 : settings[BUDGET_KEY]) || "{}") || {};
      const rows = (l) => Array.isArray(l) ? l.filter((r) => r && r.id && num6(r.amount) > 0) : [];
      return { income: rows(b.income), expenses: rows(b.expenses) };
    } catch (e) {
      return { income: [], expenses: [] };
    }
  }
  var perMonth2 = (r) => r.per === "year" ? num6(r.amount) / 12 : num6(r.amount);
  var retireGoals = (goalList) => (goalList || []).filter((g) => g.goalType === "Retirement" && g.isActive !== false).map((g) => ({ who: g.familyMemberId || "", y: new Date(g.targetDate).getFullYear() })).filter((x) => x.y > 1900);
  function retireYearOf(goalList, now = /* @__PURE__ */ new Date()) {
    const ys = retireGoals(goalList).map((x) => x.y).filter((y) => y >= now.getFullYear());
    return ys.length ? Math.min(...ys) : null;
  }
  function retireYears(goalList) {
    const by = {};
    for (const x of retireGoals(goalList)) if (x.who && (!by[x.who] || x.y < by[x.who])) by[x.who] = x.y;
    return by;
  }
  function isLive(r, retireYear, now = /* @__PURE__ */ new Date(), by = null) {
    const y = now.getFullYear();
    if (r.till === "retire") {
      const ry = by && r.member && by[r.member] || retireYear;
      return !ry || y <= ry;
    }
    if (/^\d{4}$/.test(String(r.till || ""))) return y <= +r.till;
    return true;
  }
  var goesOn = (till) => !(till === "retire" || /^\d{4}$/.test(String(till || "")));
  var WORK_COVER = /term|life/i;
  var PER_YEAR = { Monthly: 12, Quarterly: 4, "Half-Yearly": 2, "Half Yearly": 2, Annual: 1, Yearly: 1, "One time": 0 };
  function autoRows({ liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, now = /* @__PURE__ */ new Date() }) {
    var _a;
    const rows = [];
    for (const l of liabilityList || []) {
      if (l.status === "Inactive" || l.status === "Closed" || !(num6(l.emiAmount) > 0)) continue;
      const n = loanMonthsLeft(l.outstandingBalance, l.emiAmount, l.interestRate);
      const end = n == null || n === Infinity ? null : new Date(now.getFullYear(), now.getMonth() + n, 1);
      const fam = /^from family or friend$/i.test(String(l.liabilityType || "").trim());
      rows.push({
        key: `emi:${l.liabilityId}`,
        group: "emi",
        name: fam ? `Loan from ${l.lenderName || "family"}` : l.liabilityType || "Loan",
        sub: fam ? "Paid back monthly" : l.lenderName || "",
        month: num6(l.emiAmount),
        till: end ? String(end.getFullYear()) : "always",
        endMonth: end ? end.getFullYear() * 12 + end.getMonth() : null,
        endText: end ? `until ${MON[end.getMonth()]} ${end.getFullYear()}` : "no end date at this EMI",
        after: !end ? num6(l.emiAmount) : 0
      });
    }
    for (const p of insurancePolicies || []) {
      if (p.status && p.status !== "Active") continue;
      const yr = paidUp(p) ? 0 : num6(p.premium) * ((_a = PER_YEAR[p.premiumFrequency]) != null ? _a : 1);
      if (!(yr > 0)) continue;
      const work = WORK_COVER.test(p.policyType || "");
      rows.push({
        key: `ins:${p.policyId}`,
        group: "premium",
        name: p.policyName || p.policyType || "Policy",
        sub: [p.policyType, p.company].filter(Boolean).join(" · "),
        month: yr / 12,
        yearly: yr,
        endText: work ? "until you retire" : "always",
        after: work ? 0 : yr / 12
      });
    }
    let sipTotal = 0, sipN = 0;
    if (Array.isArray(mfHoldings)) {
      const off = new Set((mfPortfolios || []).filter((p) => p.status === "Inactive").map((p) => p.portfolioId));
      const going = (withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) || []).filter((h) => !off.has(h.portfolioId) && num6(h.units) > 0 && num6(h.ongoingSIP) > 0);
      sipTotal = going.reduce((t, h) => t + num6(h.ongoingSIP), 0);
      sipN = going.length;
    } else {
      const running = Object.values(detectSips(mfTransactions || []).funds || {}).filter((s) => s == null ? void 0 : s.running);
      sipTotal = running.reduce((t, s) => t + num6(s.perMonth), 0);
      sipN = running.length;
    }
    if (sipTotal > 0) rows.push({ key: "sip", group: "invest", name: "Mutual fund SIPs", sub: `${sipN} SIP${sipN === 1 ? "" : "s"} going in`, month: sipTotal, endText: "", after: 0 });
    for (const i of otherInvList || []) {
      if (i.status && i.status !== "Active" || !CONTRIB_TYPES_RE.test(i.investmentType || "") || /^(epf|vpf)\b/i.test(i.investmentType || "")) continue;
      const c = monthlyContribution(i);
      if (c > 0) rows.push({ key: `inv:${i.investmentId}`, group: "invest", name: i.investmentName || i.investmentType, sub: i.investmentType, month: c, endText: "", after: 0 });
    }
    return rows;
  }
  var EMI_COMFORT = 0.4;
  function budgetTotals(b, auto, retireYear, now = /* @__PURE__ */ new Date(), { by = null, gone = null } = {}) {
    const sum = (l, f = (r) => r.month) => l.reduce((t, r) => t + f(r), 0);
    const live2 = (l) => l.filter((r) => isLive(r, retireYear, now, by) && !(gone && gone(r)));
    const income = sum(live2(b.income), perMonth2);
    const spend = sum(live2(b.expenses), perMonth2);
    const emi = sum(auto.filter((r) => r.group === "emi"));
    const premium = sum(auto.filter((r) => r.group === "premium"));
    const invest = sum(auto.filter((r) => r.group === "invest"));
    const out = spend + emi + premium;
    const after = sum(live2(b.expenses).filter((r) => goesOn(r.till)), perMonth2) + sum(auto, (r) => r.after || 0);
    const spare = income - out - invest;
    const cap = income * EMI_COMFORT - emi;
    const emiOk = income > 0 ? Math.max(0, Math.min(spare, cap)) : 0;
    const emiStretch = income > 0 ? Math.max(0, Math.min(spare + invest, cap)) : 0;
    return { income, spend, emi, premium, invest, out, spare, after, emiShare: income > 0 ? emi / income : null, emiOk, emiStretch };
  }
  var EARNED = /* @__PURE__ */ new Set(["salary", "business", "freelance"]);
  var CHECK_MONTHS = 6;
  function checkedOn(r, now = /* @__PURE__ */ new Date()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String((r == null ? void 0 : r.checked) || ""));
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3]);
      if (d.getTime() <= now.getTime() + 864e5) return d;
    }
    const id = String((r == null ? void 0 : r.id) || "");
    const t = /^[a-z][0-9a-z]{8}/.test(id) ? parseInt(id.slice(1, 9), 36) : NaN;
    return t >= Date.UTC(2024, 0, 1) && t <= now.getTime() + 864e5 ? new Date(t) : null;
  }
  function monthsSinceCheck(r, now = /* @__PURE__ */ new Date()) {
    const d = checkedOn(r, now);
    return d ? Math.max(0, Math.floor((now - d) / (30.44 * 864e5))) : null;
  }
  var needsWhose = (r) => EARNED.has(r == null ? void 0 : r.kind) && !(r == null ? void 0 : r.member);
  function linesToCheck(b, retireYear, now = /* @__PURE__ */ new Date(), { by = null, ids = null } = {}) {
    const old = (r) => {
      const m = monthsSinceCheck(r, now);
      return m == null || m >= CHECK_MONTHS;
    };
    const goneOf = (r) => !!(ids && r.member && !ids.has(r.member));
    const pick = (list, type) => (list || []).filter((r) => isLive(r, retireYear, now, by)).map((r) => ({ r, type, stale: old(r), gone: goneOf(r), whose: type === "income" && (needsWhose(r) || goneOf(r)) })).filter((x) => x.stale || x.whose);
    const rows = [...pick(b == null ? void 0 : b.income, "income"), ...pick(b == null ? void 0 : b.expenses, "expense")];
    return { rows, stale: rows.filter((x) => x.stale).length, whose: rows.filter((x) => x.whose).length };
  }

  // src/utils/budgetModel.js
  function budgetModel({ settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members, now = /* @__PURE__ */ new Date() }) {
    const b = readBudget(settings);
    const retireYear = retireYearOf(goalList, now), by = retireYears(goalList);
    const ids = members ? new Set(members.filter((m) => m.status !== "Inactive").map((m) => m.memberId)) : null;
    const gone = (r) => !!(ids && (r == null ? void 0 : r.member) && !ids.has(r.member));
    const auto = autoRows({ liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, now });
    const live2 = (r) => isLive(r, retireYear, now, by) && !gone(r);
    const rets = (goalList || []).filter((g) => g.goalType === "Retirement" && g.isActive !== false && Number.isFinite(new Date(g.targetDate).getTime())).sort((x, y) => new Date(x.targetDate) - new Date(y.targetDate));
    const first2 = rets.find((g) => new Date(g.targetDate) > now) || rets[rets.length - 1];
    const need = first2 ? retireNeed({ b, auto, by, gone }, { from: first2.targetDate, who: first2.familyMemberId || "" }, now) : null;
    return {
      b,
      auto,
      need,
      t: budgetTotals(b, auto, retireYear, now, { by, gone }),
      retireYear,
      by,
      retireFor: (r) => (r == null ? void 0 : r.member) && by[r.member] || retireYear,
      live: live2,
      gone,
      started: b.income.length + b.expenses.length > 0,
      ready: !!settings,
      check: linesToCheck(b, retireYear, now, { by, ids })
    };
  }

  // src/utils/bucketRefill.js
  var DAY_MS2 = 24 * 60 * 60 * 1e3;

  // src/utils/bucketCheck.js
  function lastsYears(total, monthly2, inflation = 0.06, ret = 0.08, at = null) {
    if (at) return lastsAt(total, at, inflation, ret);
    if (!(monthly2 > 0)) return 99;
    const r = Math.pow(1 + ret, 1 / 12) - 1;
    let c = Math.max(0, Number(total) || 0), e = monthly2, m = 0;
    while (m < 720) {
      if (c < e) return Math.round((m + c / e) / 12);
      c = (c - e) * (1 + r);
      m++;
      if (m % 12 === 0) e *= 1 + inflation;
    }
    return 60;
  }
  function lastsAt(total, at, inflation, ret) {
    const r = Math.pow(1 + ret, 1 / 12) - 1;
    let c = Math.max(0, Number(total) || 0);
    for (let m = 0; m < 720; m++) {
      const e = at(m) * Math.pow(1 + inflation, Math.floor(m / 12));
      if (e > 0 && c < e) return Math.round((m + c / e) / 12);
      c = (c - e) * (1 + r);
    }
    return 60;
  }

  // src/utils/safetyPlan.js
  var SAFETY_KEY = "SafetyPlan";
  var num7 = (v) => Number(v) || 0;
  var obj = (o) => o && typeof o === "object" && !Array.isArray(o) ? o : {};
  var FAMILY_PAPER = /^(pol|card|loan|stmt|acct):|^(property|will|marriage|ration)$/;
  function settle(docs, list = false) {
    var _a, _b;
    const out = {};
    for (const [p, l] of Object.entries(obj(docs))) {
      if (list) {
        out[p] || (out[p] = []);
        for (const k of Array.isArray(l) ? l : []) {
          const to = p !== "family" && FAMILY_PAPER.test(k) ? "family" : p;
          out[to] = [.../* @__PURE__ */ new Set([...out[to] || [], k])];
        }
        continue;
      }
      out[p] || (out[p] = {});
      for (const [k, f] of Object.entries(obj(l))) {
        const to = p !== "family" && FAMILY_PAPER.test(k) ? "family" : p;
        if (to !== p && ((_b = (_a = out.family) == null ? void 0 : _a[k]) == null ? void 0 : _b.id)) continue;
        out[to] = __spreadProps(__spreadValues({}, out[to] || {}), { [k]: f });
      }
    }
    return out;
  }
  function readSafety(settings) {
    let s = {};
    try {
      s = JSON.parse((settings == null ? void 0 : settings[SAFETY_KEY]) || "{}") || {};
    } catch (e) {
      s = {};
    }
    return {
      contacts: (Array.isArray(s.contacts) ? s.contacts : []).filter((c) => c && String(c.name || "").trim()),
      where: obj(s.where),
      loans: obj(s.loans),
      folder: obj(s.folder),
      docs: settle(s.docs),
      need: settle(s.need, true),
      extra: obj(s.extra),
      iam: s.iam === "yes" ? "yes" : "",
      places: obj(s.places),
      pol: obj(s.pol),
      knows: obj(s.knows),
      skip: obj(s.skip)
    };
  }
  var KID = /^(son|daughter|child|kid|grandson|granddaughter)$/i;
  var DOB_KEYS = ["dob", "date of birth", "dateofbirth", "birthday", "birth date", "date_of_birth"];
  function birthOf(m) {
    let d = m == null ? void 0 : m.dynamicFields;
    if (typeof d === "string") {
      try {
        d = JSON.parse(d || "{}");
      } catch (e) {
        d = {};
      }
    }
    const k = Object.keys(d || {}).find((x) => DOB_KEYS.includes(x.toLowerCase().trim()));
    const t = k ? new Date(d[k]) : null;
    return t && !Number.isNaN(t.getTime()) ? t : null;
  }
  function isKid(m, now = /* @__PURE__ */ new Date()) {
    const b = birthOf(m);
    if (b) {
      const age = now.getFullYear() - b.getFullYear() - (now < new Date(now.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
      return age < 18;
    }
    return KID.test(String((m == null ? void 0 : m.relationship) || "").trim());
  }
  var firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  var loanName = (l) => {
    const t = String((l == null ? void 0 : l.liabilityType) || "loan");
    if (/^from family or friend$/i.test(t.trim())) return `loan from ${String((l == null ? void 0 : l.lenderName) || "").trim() || "family"}`;
    return /^other$/i.test(t) ? `${(l == null ? void 0 : l.lenderName) || "Other"} loan` : [l == null ? void 0 : l.lenderName, t.toLowerCase()].filter(Boolean).join(" ");
  };
  var isOpenLoan = (l) => !["Inactive", "Closed"].includes(l == null ? void 0 : l.status) && num7(l == null ? void 0 : l.outstandingBalance) > 0;
  var active = (list) => (list || []).filter((x) => x && x.status !== "Inactive");
  var DOC_TYPES = {
    adult: [
      ["pan", "PAN card", 1, "Banks and insurers ask for it in every claim"],
      ["aadhaar", "Aadhaar card", 1, "ID and address proof"],
      ["voter", "Voter ID", 0, "ID and address proof"],
      ["passport", "Passport", 0, "ID, and for travel"],
      ["licence", "Driving licence", 0, "ID"],
      ["class10", "Class 10 certificate", 0, "Proof of the date of birth"],
      ["class12", "Class 12 certificate", 0, "For studies and jobs"],
      ["degree", "Degree certificate", 0, "For jobs and visas"],
      ["pg", "Post-graduation certificate", 0, "For jobs and visas"]
    ],
    child: [
      ["birth", "Birth certificate", 1, "For school, a passport, and to claim as a nominee"],
      ["aadhaar", "Aadhaar card", 1, "Their ID"],
      ["pan", "PAN card", 1, "A minor’s PAN: for investments and a bank account in their name"],
      ["passport", "Passport", 0, "ID, and for travel"],
      ["class10", "Class 10 certificate", 0, "Proof of the date of birth"],
      ["school", "School certificates", 0, "For admissions"]
    ]
  };
  var FAMILY_TYPES = [
    ["marriage", "Marriage certificate", "A spouse may be asked for it in a claim"],
    ["ration", "Ration card", "Address proof for the family"],
    ["will", "Will (copy)", "Who gets what. Where the original is: under “Where things are kept”"]
  ];
  var FAMILY_FOLDERS = { insurance: "Insurance", loans: "Loans", property: "Property", investments: "Investments", lent: "Money lent", papers: "Other papers" };
  var kindWord = (t) => /health/i.test(t || "") ? "health" : /term/i.test(t || "") ? "term" : /life/i.test(t || "") ? "life" : String(t || "").toLowerCase();
  var lakh = (v) => v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(2)} L` : `₹${Math.round(v).toLocaleString("en-IN")}`;
  var HOME_LOAN = /home|housing|property|mortgage/i;
  var PROPERTY = /real estate|property|land|house|flat|plot/i;
  var insuredOf = (p, members) => {
    var _a;
    return (p == null ? void 0 : p.memberId) || ((_a = (members || []).find((x) => String(x.memberName || "").trim() && String(x.memberName).trim() === String((p == null ? void 0 : p.insuredMember) || "").trim())) == null ? void 0 : _a.memberId) || "";
  };
  function memberDocs(m, extra = {}) {
    const who = m.memberId, at = { page: "family", id: who };
    const types = (isKid(m) ? DOC_TYPES.child : DOC_TYPES.adult).map(([key, label, req, why]) => ({ person: who, key, label, req: !!req, why, at }));
    return [...types, ...(extra[who] || []).filter((d) => d && d.key && d.label).map((d) => ({ person: who, key: d.key, label: d.label, own: true, at }))];
  }
  var of = (id, members) => {
    var _a;
    const n = firstName((_a = (members || []).find((x) => x.memberId === id)) == null ? void 0 : _a.memberName);
    return n ? ` (${n})` : "";
  };
  function policyDocs(p, members) {
    const who = insuredOf(p, members), at = { page: "insurance", id: p.policyId }, o = of(who, members);
    return [
      {
        person: "family",
        key: `pol:${p.policyId}`,
        label: `${[p.company, kindWord(p.policyType)].filter(Boolean).join(" ")} policy${o}`,
        req: true,
        at,
        why: Number(p.sumAssured) > 0 ? `To claim the ${lakh(Number(p.sumAssured))} cover` : "To make a claim"
      },
      .../health/i.test(p.policyType || "") ? [{ person: "family", key: `card:${p.policyId}`, label: `${p.company || "Health"} e-card${o}`, req: true, why: "For cashless at the hospital", at }] : []
    ];
  }
  var propertyDoc = (at) => ({ person: "family", key: "property", label: "Property papers (soft copy)", req: true, why: "Sale deed and tax receipts: to sell it or pass it on", at });
  var homeOf = (loans, otherInvList) => {
    const prop = (otherInvList || []).filter(isHeld).find((i) => PROPERTY.test(i.investmentType || ""));
    const loan = (loans || []).find((l) => isOpenLoan(l) && HOME_LOAN.test(l.liabilityType || ""));
    return prop ? { page: "other", id: prop.investmentId } : loan ? { page: "loans", id: loan.liabilityId } : null;
  };
  function loanDocs(l, { loans, otherInvList, members } = {}) {
    const at = { page: "loans", id: l.liabilityId }, o = of(l.familyMemberId, members);
    if (/^from family or friend$/i.test(String(l.liabilityType || "").trim())) return [{
      person: "family",
      key: `loan:${l.liabilityId}`,
      label: `Borrowed from ${l.lenderName || "family"}: promissory note${o}`,
      why: "What was borrowed, and on what terms",
      at
    }];
    const home = homeOf(loans || [l], otherInvList);
    return [
      { person: "family", key: `loan:${l.liabilityId}`, label: `${l.lenderName || l.liabilityType || "Loan"} sanction letter${o}`, req: true, why: "To close the loan, or claim its own cover", at },
      { person: "family", key: `stmt:${l.liabilityId}`, label: `${l.lenderName || "Loan"} statement${o}`, why: "What is owed today", at },
      ...(home == null ? void 0 : home.page) === "loans" && home.id === l.liabilityId ? [propertyDoc(at)] : []
    ];
  }
  var lentDocs = (i, members) => /^money lent$/i.test(String((i == null ? void 0 : i.investmentType) || "").trim()) && i.investmentId ? [{
    person: "family",
    key: `lent:${i.investmentId}`,
    label: `Money lent to ${i.investmentName || "someone"}: proof${of(i.familyMemberId, members)}`,
    why: "A promissory note or the transfer receipt, if the money has to be asked for",
    at: { page: "other", id: i.investmentId }
  }] : [];
  var accountDocs = (a, members) => (a == null ? void 0 : a.accountId) ? [{
    person: "family",
    key: `acct:${a.accountId}`,
    label: `${a.platformBroker || a.accountName || "Account"} statement${of(a.memberId, members)}`,
    why: "Every holding in the account",
    at: { page: "investment", id: a.accountId }
  }] : [];
  function documentList({ members, policies, loans, otherInvList, accounts, need = {}, extra = {}, have = {}, skip = {} }) {
    const shown = (d) => {
      var _a, _b;
      return d.req || d.own || (need[d.person] || []).includes(d.key) || !!((_b = (_a = have[d.person]) == null ? void 0 : _a[d.key]) == null ? void 0 : _b.id);
    };
    const mark = (list) => list.map((d) => __spreadProps(__spreadValues({}, d), { req: !!d.req && !(skip[d.person] || []).includes(d.key) || (need[d.person] || []).includes(d.key) })).filter(shown);
    const out = active(members).map((m) => ({
      key: m.memberId,
      name: m.memberName,
      kid: isKid(m),
      groups: [{ title: `About ${firstName(m.memberName)}`, folder: m.memberId, docs: mark(memberDocs(m, extra)) }].filter((g) => g.docs.length)
    }));
    const fam = [];
    const add = (folder, docs) => {
      const d = mark(docs);
      if (d.length) fam.push({ title: FAMILY_FOLDERS[folder], folder, docs: d });
    };
    add("insurance", (policies || []).filter((p) => (p.status || "Active") === "Active").flatMap((p) => policyDocs(p, members)));
    add("loans", (loans || []).filter(isOpenLoan).flatMap((l) => loanDocs(l, { loans, otherInvList, members }).filter((d) => d.key !== "property")));
    const home = homeOf(loans, otherInvList);
    if (home) add("property", [propertyDoc(home)]);
    add("investments", (accounts || []).filter((a) => a && a.status !== "Inactive").flatMap((a) => accountDocs(a, members)));
    add("lent", (otherInvList || []).filter((i) => !i.status || i.status === "Active").flatMap((i) => lentDocs(i, members)));
    add("papers", [
      ...FAMILY_TYPES.map(([key, label, why]) => ({ person: "family", key, label, why, at: { page: "safety" } })),
      ...(extra.family || []).filter((d) => d && d.key && d.label).map((d) => ({ person: "family", key: d.key, label: d.label, own: true, at: { page: "safety" } }))
    ]);
    out.push({ key: "family", name: "Family", family: true, groups: fam });
    return out;
  }
  var docIn = (person, d, docs = {}) => {
    var _a, _b;
    return !!((_b = (_a = docs[person]) == null ? void 0 : _a[d.key]) == null ? void 0 : _b.id);
  };
  function documentCounts(list, docs = {}, knows = {}) {
    const per = {};
    let have = 0, need = 0;
    for (const p of list) {
      const req = p.groups.flatMap((g) => g.docs).filter((d) => d.req);
      const h = req.filter((d) => docIn(p.key, d, docs, knows)).length;
      per[p.key] = { have: h, need: req.length };
      have += h;
      need += req.length;
    }
    return { per, have, need };
  }
  var SAFE_RETURN = 0.07;
  var monthly = (1 + SAFE_RETURN) ** (1 / 12) - 1;
  var BANK_LOAN = /home|housing|car|vehicle|two.?wheeler|bike|education|student|personal|business|gold|property|mortgage|\blap\b/i;
  function loanChoice(l, cover, zero = false) {
    const P = num7(l.outstandingBalance), E = num7(l.emiAmount), rate = num7(l.interestRate), i = rate / 1200;
    const name = loanName(l);
    const base = { id: l.liabilityId, name, type: l.liabilityType || "", P, rate, emi: E, member: l.familyMemberId || "" };
    if (cover === "yes") return __spreadProps(__spreadValues({}, base), { verdict: "insurer", why: "Its own loan cover pays it off: tell the bank and that insurer" });
    if (!(P > 0)) return null;
    const dear = Math.round(rate * 100) - Math.round(SAFE_RETURN * 1e4) >= 200;
    if (!(rate > 0)) {
      if (BANK_LOAN.test(l.liabilityType || "") && !zero) return __spreadProps(__spreadValues({}, base), { verdict: "check", why: "Add its interest rate on Loans to work this out" });
      if (!(E > 0)) return __spreadProps(__spreadValues({}, base), { verdict: "keep", why: "It has no interest: pay it back as agreed" });
      const n0 = Math.ceil(P / E), keepNeeds0 = E * (1 - (1 + monthly) ** -n0) / monthly;
      return __spreadProps(__spreadValues({}, base), { months: n0, interestLeft: 0, keepNeeds: keepNeeds0, saving: keepNeeds0 - P, verdict: "keep", why: "It has no interest: keep paying it as agreed" });
    }
    if (!(E > 0) && /^from family or friend$/i.test(String(l.liabilityType || "").trim()))
      return Math.round(rate * 100) > Math.round(SAFE_RETURN * 1e4) ? __spreadProps(__spreadValues({}, base), { verdict: "close", why: `${rate}% is more than the 7% money earns safely` }) : __spreadProps(__spreadValues({}, base), { verdict: "keep", why: `At ${rate}% it costs less than money earns safely: pay it back as agreed` });
    if (!(E > 0)) return dear ? __spreadProps(__spreadValues({}, base), { verdict: "close", why: `${rate}% is well above the 7% money earns safely` }) : __spreadProps(__spreadValues({}, base), { verdict: "check", why: "Add its EMI on Loans to work this out" });
    if (E <= i * P) return __spreadProps(__spreadValues({}, base), { verdict: "close", never: true, why: "Its EMI does not even pay the interest, so at this EMI it never ends (check the EMI on Loans)" });
    const n = Math.log(E / (E - i * P)) / Math.log(1 + i);
    const interestLeft = E * n - P;
    const keepNeeds = E * (1 - (1 + monthly) ** -n) / monthly;
    const saving = keepNeeds - P;
    const worth = Math.max(5e4, 0.02 * P);
    let verdict, why;
    if (dear) {
      verdict = "close";
      why = `${rate}% is well above the 7% money earns safely`;
    } else if (saving >= worth) {
      verdict = "close";
      why = "Closing it costs less than keeping it, with no risk";
    } else if (interestLeft < worth) {
      verdict = "keep";
      why = "Most of its interest is already paid";
    } else {
      verdict = "keep";
      why = `At ${rate}% it costs about what money earns safely`;
    }
    return __spreadProps(__spreadValues({}, base), { months: Math.ceil(n), interestLeft, keepNeeds, saving, verdict, why });
  }
  function loanChoices(loans, answers = {}, who = null) {
    return (loans || []).filter(isOpenLoan).map((l) => {
      const a = answers[l.liabilityId] || {};
      return loanChoice(l, who == null || (l.familyMemberId || "") === who ? a.cover : "", a.zero === "yes");
    }).filter(Boolean).sort((a, b) => b.rate - a.rate);
  }
  function presentValue(yearly, years, ret = 0.08, inflation = 0.06) {
    if (!(yearly > 0) || !(years > 0)) return 0;
    const q = (1 + inflation) / (1 + ret);
    return Math.abs(ret - inflation) < 1e-9 ? yearly * years / (1 + ret) : yearly * (1 - q ** years) / (ret - inflation);
  }
  function lastsSeries(total, yearly, inflation = 0.06, ret = 0.08) {
    const n = yearly.length;
    if (!n || !(yearly[n - 1] > 0)) return 99;
    const r = Math.pow(1 + ret, 1 / 12) - 1;
    let c = Math.max(0, Number(total) || 0), m = 0;
    while (m < 720) {
      const y = Math.floor(m / 12);
      const e = (y < n ? yearly[y] : yearly[n - 1] * (1 + inflation) ** (y - n + 1)) / 12;
      if (!(e > 0)) {
        m++;
        c *= 1 + r;
        continue;
      }
      if (c < e) return Math.round((m + c / e) / 12);
      c = (c - e) * (1 + r);
      m++;
    }
    return 60;
  }
  function termPlan({ cover, loans, goalsShort, spend, income, sips, years = 15, series = null }) {
    let left = num7(cover);
    const close = [];
    for (const d of loans || []) {
      if (d.verdict === "close" && left >= d.P) {
        close.push(d);
        left -= d.P;
      }
    }
    const emiGone = [...close, ...(loans || []).filter((d) => d.verdict === "insurer")].reduce((t, d) => t + d.emi, 0);
    const home = Math.max(0, num7(spend) - emiGone);
    const idsOf = (list) => new Set(list.map((d) => d.id));
    const insurer = (loans || []).filter((d) => d.verdict === "insurer");
    const emisLeft = (y, ids) => Object.entries(y.emis || {}).reduce((t, [id, v]) => t + (ids.has(id) ? 0 : v), 0);
    const gaps = (ids) => series.map((y, k) => Math.max(0, (y.spend - y.income) * (1 + 0.06) ** k + emisLeft(y, ids)) * 12);
    const pv = (yearly) => yearly.reduce((t, v, k) => t + v / (1 + 0.08) ** (k + 1), 0);
    const homeNeed = (series == null ? void 0 : series.length) ? pv(gaps(idsOf([...close, ...insurer]))) : presentValue(Math.max(0, home - num7(income)) * 12, years);
    const forHome = Math.min(left, homeNeed);
    left -= forHome;
    const goals = Math.min(left, Math.max(0, num7(goalsShort)));
    left -= goals;
    const kept = forHome + left;
    const topUp = Math.max(0, home + num7(sips) - num7(income));
    const worth = (loans || []).filter((d) => d.verdict === "close");
    const homeAll = Math.max(0, num7(spend) - [...worth, ...(loans || []).filter((d) => d.verdict === "insurer")].reduce((t, d) => t + d.emi, 0));
    const allIds = idsOf([...worth, ...insurer]);
    const homeNeedAll = (series == null ? void 0 : series.length) ? pv(gaps(allIds)) : presentValue(Math.max(0, homeAll - num7(income)) * 12, years);
    const worthTotal = worth.reduce((t, d) => t + d.P, 0);
    const needed = worthTotal + homeNeedAll + Math.max(0, num7(goalsShort));
    return {
      cover: num7(cover),
      close,
      closeTotal: close.reduce((t, d) => t + d.P, 0),
      goals,
      kept,
      forHome,
      homeNeed,
      homeNeedAll,
      home,
      topUp,
      needed,
      shortBy: Math.max(0, needed - num7(cover)),
      worthTotal,
      homeGapAll: Math.max(0, homeAll - num7(income)),
      spare: Math.max(0, num7(income) - home - num7(sips)),
      emiGone,
      lasts: kept > 0 && home > 0 ? (series == null ? void 0 : series.length) ? lastsSeries(kept, series.map((y, k) => (y.spend * (1 + 0.06) ** k + emisLeft(y, idsOf([...close, ...insurer]))) * 12)) : lastsYears(kept, home, 0.06, 0.08) : 0
    };
  }
  function placeAsk(i) {
    const t = String((i == null ? void 0 : i.investmentType) || "");
    if (/^(ppf|sukanya|ssy|rd|recurring deposit|post office|kvp|nsc|scss)\b/i.test(t)) return "Which bank or post office?";
    if (/physical gold|jewel|silver|gold coin|gold bar/i.test(t) || /gold/i.test(t) && !/fund|etf|sgb|bond|digital/i.test(t)) return "Kept where?";
    return "";
  }

  // src/utils/planChecks.js
  var HEALTH_LOW = 5e5;

  // src/utils/safetyModel.js
  var num8 = (v) => Number(v) || 0;
  var on = (x) => x && x.status !== "Inactive";
  var held = (x) => x && (!x.status || x.status === "Active");
  var SAFE_KINDS = /* @__PURE__ */ new Set(["cash", "fd-due", "liquid", "arbitrage", "debt", "fd-break"]);
  var RETIRE = /^(epf|vpf|ppf|nps|scss|atal)/i;
  var GOLD = /gold|silver/i;
  var DEPOSIT = /fixed deposit|^fd\b|recurring|^rd\b|post office|kvp|nsc|bond|sukanya|^ssy\b/i;
  var PROPERTY2 = /real estate|property|land|house|flat|plot/i;
  var dynOf2 = (d) => {
    if (d && typeof d === "object") return d;
    try {
      return JSON.parse(d || "{}") || {};
    } catch (e) {
      return {};
    }
  };
  function withoutSips(d, who, mine) {
    return __spreadProps(__spreadValues({}, d), {
      mfHoldings: (d.mfHoldings || []).map((h) => mine.has(h.portfolioId) ? __spreadProps(__spreadValues({}, h), { ongoingSIP: 0, sipAmount: 0 }) : h),
      mfPortfolios: (d.mfPortfolios || []).map((p) => mine.has(p.portfolioId) ? __spreadProps(__spreadValues({}, p), { sipTarget: 0 }) : p),
      mfTransactions: (d.mfTransactions || []).filter((t) => !(mine.has(t.portfolioId) && /SIP/i.test(t.transactionType || ""))),
      otherInvList: (d.otherInvList || []).map((i) => i.familyMemberId === who && monthlyContribution(i) > 0 ? __spreadProps(__spreadValues({}, i), { dynamicFields: __spreadProps(__spreadValues({}, dynOf2(i.dynamicFields)), { monthlyContribution: 0 }) }) : i)
    });
  }
  function withNumbers(items, terms) {
    return (items || []).map((it) => {
      const x = it.key.startsWith("ins:term:") && terms.find((t) => t.none && t.who === it.who);
      if (!x || !(x.income > 0)) return it;
      const nm2 = String(x.name || "").trim().split(/\s+/)[0] || "this earner";
      const need = x.tp.needed >= 1e3 ? ` The family would need about ${formatINR(Math.round(x.tp.needed))}` : " The rest of the income would carry the home";
      return __spreadProps(__spreadValues({}, it), { detail: `If something happens to ${nm2}, ₹${Math.round(x.income).toLocaleString("en-IN")} a month stops.${need}` });
    });
  }
  function safetyModel({
    settings,
    members,
    insurancePolicies,
    liabilityList,
    otherInvList,
    mfHoldings,
    mfPortfolios,
    mfTransactions,
    stockHoldings,
    stockPortfolios,
    investmentAccounts,
    banks,
    goalList,
    assetAllocations,
    goalPortfolioMappings,
    stockTransactions,
    user,
    budget,
    plan,
    pool,
    checks,
    now = /* @__PURE__ */ new Date()
  }) {
    var _a, _b, _c, _d;
    if (!settings || !members || !mfHoldings || !otherInvList || !budget.ready) return null;
    const s = readSafety(settings);
    const people = members.filter(on);
    const byId = Object.fromEntries(members.map((m) => [m.memberId, m]));
    const nameOf = (id) => {
      var _a2;
      return ((_a2 = byId[id]) == null ? void 0 : _a2.memberName) || "";
    };
    const others = (otherInvList || []).filter(held);
    const pols = (insurancePolicies || []).filter((p) => (p.status || "Active") === "Active").map((p) => __spreadProps(__spreadValues({}, p), { em: emergencyOf(p) }));
    const big = (a, b) => num8(b.sumAssured) - num8(a.sumAssured);
    const health = healthOrder(pols).steps.map((s2) => s2.p);
    const healthCover = health.reduce((t2, p) => t2 + num8(p.sumAssured), 0);
    const healthLow = healthCover > 0 && healthCover < HEALTH_LOW;
    const covers = coverWords(pols, people, (n) => formatINR(n).replace(".00", ""));
    const term = pols.filter((p) => isLife(p.policyType)).sort(big);
    const goals = (plan == null ? void 0 : plan.goals) || [];
    const efp = goals.find((p) => p.goal.goalType === "Emergency Fund");
    const ef = efp ? { has: Math.max(0, Math.min(num8(efp.has), num8(efp.target))), target: num8(efp.target), name: efp.goal.goalName } : null;
    const all = allGoalsToday(goals);
    const goalsShort = Math.max(0, all.need - all.has);
    const equityGoals = all.rows.filter((r) => r.eq > 1e3 && r.p.goal.goalType !== "Emergency Fund").sort((a, b) => b.eq - a.eq).map((r) => r.p.goal.goalName);
    const shortGoals = all.rows.map((r) => ({ name: r.p.goal.goalName, short: Math.max(0, r.need - Math.min(num8(r.p.has), r.need)), ef: r.p.goal.goalType === "Emergency Fund", ret: !!r.p.isRet })).filter((g) => g.short > 1e3).sort((a, b) => b.short - a.short);
    const owners = resolvePortfolioOwners(mfPortfolios, investmentAccounts, members);
    const locked = lockedValues(__spreadValues(__spreadValues({}, (pool == null ? void 0 : pool.aside) || {}), (pool == null ? void 0 : pool.held) || {}), goalList || []);
    const src = moneySources({
      mfHoldings,
      mfPortfolios: owners,
      mfTransactions,
      stockHoldings,
      stockPortfolios,
      otherInvList,
      member: "all",
      needBy: new Date(now.getTime() + 3 * 864e5),
      now,
      locked
    });
    const market = marketOf(src.sources.filter((x) => x.cls === "equity" || x.cls === "stock"));
    const order = rankSources(src, market.state).order.filter((x) => x.value >= 1);
    const safeTotal = order.filter((x) => SAFE_KINDS.has(x.cls)).reduce((t2, x) => t2 + x.value, 0);
    const safeAfterEf = Math.max(0, safeTotal - ((ef == null ? void 0 : ef.has) || 0));
    const growthTotal = order.filter((x) => !SAFE_KINDS.has(x.cls)).reduce((t2, x) => t2 + x.value, 0);
    const borrow = borrowOptions(src.sources);
    const ownerOf = Object.fromEntries(owners.map((p) => [p.portfolioId, p.ownerId]));
    const sipBy = {};
    const addSip = (who, v) => {
      if (v > 0) sipBy[who || "family"] = (sipBy[who || "family"] || 0) + v;
    };
    for (const h of withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) || []) if (num8(h.units) > 0 && h.portfolioId in ownerOf) addSip(ownerOf[h.portfolioId], num8(h.ongoingSIP));
    for (const i of others) if (CONTRIB_TYPES_RE.test(i.investmentType || "") && !/^(epf|vpf)\b/i.test(i.investmentType || "")) addSip(i.familyMemberId, monthlyContribution(i));
    const sipAll = Object.values(sipBy).reduce((t2, v) => t2 + v, 0);
    const t = budget.t;
    const liveIncome = budget.b.income.filter(budget.live);
    const incomeBy = {};
    let incomeAll = 0;
    for (const r of liveIncome) {
      const v = perMonth2(r);
      incomeAll += v;
      if (EARNED.has(r.kind) && r.member) incomeBy[r.member] = (incomeBy[r.member] || 0) + v;
    }
    const unknownWhose = liveIncome.filter((r) => EARNED.has(r.kind) && !r.member).length;
    const unknownIncome = liveIncome.filter((r) => EARNED.has(r.kind) && !r.member).reduce((t2, r) => t2 + perMonth2(r), 0);
    const earners = people.filter((m) => incomeBy[m.memberId] > 0).map((m) => {
      const own = incomeBy[m.memberId], rest2 = incomeAll - own - unknownIncome;
      const pause = Math.min(sipAll, Math.max(0, t.out + sipAll - rest2));
      const gap = Math.max(0, t.out - rest2);
      return { id: m.memberId, name: m.memberName, own, rest: rest2, pause, gap, efMonths: gap > 0 && (ef == null ? void 0 : ef.target) > 0 ? Math.floor(ef.target / gap) : null };
    }).sort((a, b) => b.gap - a.gap || b.own - a.own);
    const loans = loanChoices(liabilityList, s.loans);
    const nomineeOf = (v) => {
      var _a2;
      const t2 = String(v || "").trim();
      return ((_a2 = byId[t2]) == null ? void 0 : _a2.memberName) || t2;
    };
    const whoOf = (p) => {
      var _a2;
      return p.memberId || ((_a2 = members.find((x) => String(x.memberName || "").trim() && String(x.memberName).trim() === String(p.insuredMember || "").trim())) == null ? void 0 : _a2.memberId) || "";
    };
    const byWho = {};
    for (const p of term) {
      const who = whoOf(p);
      if (who && byId[who] && (isKid(byId[who], now) && !(incomeBy[who] > 0) || byId[who].status === "Inactive")) continue;
      (byWho[_a = who || p.policyId] || (byWho[_a] = [])).push(p);
    }
    for (const x of people) if (incomeBy[x.memberId] > 0 && !byWho[x.memberId]) byWho[x.memberId] = [];
    const premOf = (p) => {
      var _a2;
      return ((_a2 = budget.auto.find((r) => r.key === `ins:${p.policyId}`)) == null ? void 0 : _a2.month) || 0;
    };
    const m0 = now.getFullYear() * 12 + now.getMonth();
    const part = (endMonth, k) => endMonth == null ? 1 : Math.max(0, Math.min(12, endMonth - (m0 + 12 * k))) / 12;
    const lineEnd = (r) => {
      var _a2, _b2;
      if ((_a2 = budget.gone) == null ? void 0 : _a2.call(budget, r)) return -Infinity;
      const y = r.till === "retire" ? ((_b2 = budget.by) == null ? void 0 : _b2[r.member]) || budget.retireYear : /^\d{4}$/.test(String(r.till || "")) ? +r.till : null;
      return y ? (y + 1) * 12 : null;
    };
    const seriesFor = (who, ownPrem, years) => Array.from({ length: years }, (_, k) => {
      var _a2;
      const sum2 = (l) => l.reduce((t2, r) => {
        const e = lineEnd(r);
        return t2 + (e === -Infinity ? 0 : perMonth2(r) * part(e, k));
      }, 0);
      let spend = sum2(budget.b.expenses);
      const emis = {};
      for (const r of budget.auto) {
        if (r.group === "emi") emis[r.key.slice(4)] = r.month * part((_a2 = r.endMonth) != null ? _a2 : null, k);
        if (r.group === "premium" && !ownPrem.has(r.key)) spend += r.month;
      }
      const income = sum2(budget.b.income.filter((r) => !(EARNED.has(r.kind) && (!r.member || r.member === who))));
      return { spend, income, emis };
    });
    const terms = Object.entries(byWho).map(([key, ps]) => {
      var _a2, _b2;
      const p = ps[0] || null, who = p ? whoOf(p) : key;
      const cover = ps.reduce((t2, x) => t2 + num8(x.sumAssured), 0);
      const lifePrem = ps.reduce((t2, x) => t2 + premOf(x), 0);
      const rest2 = incomeAll - (incomeBy[who] || 0) - unknownIncome, restSips = sipAll - (sipBy[who] || 0);
      const mine = new Set(Object.keys(ownerOf).filter((id) => ownerOf[id] === who));
      let short = goalsShort, shortList = shortGoals;
      if (sipBy[who] > 0 || others.some((i) => i.familyMemberId === who && monthlyContribution(i) > 0)) {
        const d2 = withoutSips({
          goalList,
          mfHoldings,
          stockHoldings,
          otherInvList,
          assetAllocations,
          mfPortfolios,
          mfTransactions,
          settings,
          stockPortfolios,
          members,
          investmentAccounts,
          goalPortfolioMappings,
          stockTransactions
        }, who, mine);
        const all2 = allGoalsToday(((_b2 = (_a2 = computeGoalsPlan(d2, computeGoalPool(d2))) == null ? void 0 : _a2.plan) == null ? void 0 : _b2.goals) || []);
        short = Math.max(0, all2.need - all2.has);
        shortList = all2.rows.map((r) => ({ name: r.p.goal.goalName, short: Math.max(0, r.need - Math.min(num8(r.p.has), r.need)) })).filter((g) => g.short > 1e3).sort((a, b) => b.short - a.short);
      }
      const years = budget.retireYear ? Math.max(5, budget.retireYear - now.getFullYear()) : 15;
      const mineLoans = loanChoices(liabilityList, s.loans, who);
      const tp = termPlan({
        cover,
        loans: mineLoans,
        goalsShort: short,
        spend: t.out - lifePrem,
        income: rest2,
        sips: restSips,
        years,
        series: seriesFor(who, new Set(ps.map((x) => `ins:${x.policyId}`)), years)
      });
      const passes = others.filter((i) => i.familyMemberId === who && /^(epf|vpf|nps)\b/i.test(i.investmentType || "") && num8(i.currentValue) > 0);
      const next = people.find((m) => m.memberId !== who && !isKid(m) && incomeBy[m.memberId] > 0);
      const companies = [...new Set(ps.map((x) => x.company || x.policyName).filter(Boolean))];
      return {
        key,
        p,
        ps,
        who,
        none: !ps.length,
        name: nameOf(who),
        nominee: p ? nomineeOf(p.nominee) : "",
        loans: mineLoans,
        tp,
        rest: rest2,
        restSips,
        passes,
        next,
        short,
        shortList,
        companies,
        income: incomeBy[who] || 0,
        word: ps.length && ps.every((x) => /term/i.test(x.policyType || "")) ? "term cover" : "life cover",
        untilYear: now.getFullYear() + years
      };
    });
    const val = (x) => num8(x.currentValue);
    const mfVal = {};
    for (const h of mfHoldings) if (num8(h.units) > 0) mfVal[h.portfolioId] = (mfVal[h.portfolioId] || 0) + num8(h.currentValue);
    const accounts = {};
    for (const p of owners) {
      const v = mfVal[p.portfolioId] || 0;
      if (v < 1) continue;
      const a = (investmentAccounts || []).find((x) => x.accountId === p.investmentAccountId);
      const key = (a == null ? void 0 : a.accountId) || p.investmentAccountId || p.portfolioId;
      const row = accounts[key] || (accounts[key] = { key, name: (a == null ? void 0 : a.platformBroker) || (a == null ? void 0 : a.accountName) || p.investmentAccountName || "Mutual funds", who: p.ownerId, ports: [], value: 0 });
      row.ports.push({ name: String(p.portfolioName || "").replace(/^PFL-/, ""), value: v });
      row.value += v;
    }
    const mf = Object.values(accounts).sort((a, b) => b.value - a.value);
    const stocks = (stockPortfolios || []).filter(on).map((p) => {
      const hs = (stockHoldings || []).filter((h) => h.portfolioId === p.portfolioId && num8(h.quantity) > 0);
      return { key: p.portfolioId, name: p.investmentAccountName || p.portfolioName || "Demat", who: p.ownerId, n: hs.length, value: hs.reduce((t2, h) => t2 + val(h), 0) };
    }).filter((x) => x.value >= 1);
    const bankRows = (banks || []).filter((b) => b && b.status !== "Inactive").map((b) => ({ key: b.accountId, name: b.bankName || b.accountName, branch: b.branchName || "", type: b.accountType || "", who: b.memberId }));
    const kind = (re) => others.filter((i) => re.test(i.investmentType || "") && val(i) >= 1);
    const retire = kind(RETIRE), gold = kind(GOLD).filter((i) => !RETIRE.test(i.investmentType || ""));
    const deposits = kind(DEPOSIT).filter((i) => !RETIRE.test(i.investmentType || "") && !GOLD.test(i.investmentType || ""));
    const property = kind(PROPERTY2);
    const lent = others.filter(isLent).map((i) => ({ i, s: lentNow(i) })).filter((x) => x.s.owed > 0).sort((a, b) => b.s.owed - a.s.owed);
    const used = new Set([...retire, ...gold, ...deposits, ...property, ...lent.map((x) => x.i)].map((i) => i.investmentId));
    const rest = others.filter((i) => !used.has(i.investmentId) && val(i) >= 1);
    const owe = (liabilityList || []).filter(isOpenLoan);
    const sum = (l, f) => l.reduce((t2, x) => t2 + f(x), 0);
    const money2 = {
      mf,
      stocks,
      banks: bankRows,
      deposits,
      retire,
      gold,
      property,
      rest,
      owe,
      lent,
      have: sum(mf, (x) => x.value) + sum(stocks, (x) => x.value) + sum(others, val),
      owes: sum(owe, (l) => num8(l.outstandingBalance)),
      ask: (i) => {
        var _a2, _b2;
        return placeAsk(i) && !String(((_a2 = s.where) == null ? void 0 : _a2[i.investmentId]) || "").trim() && ((_b2 = s.knows) == null ? void 0 : _b2[i.investmentId]) !== "yes" ? placeAsk(i) : "";
      }
    };
    const list = documentList({ members, policies: insurancePolicies, loans: liabilityList, otherInvList, accounts: investmentAccounts, need: s.need, extra: s.extra, have: s.docs, skip: s.skip });
    const counts = documentCounts(list, s.docs, s.knows);
    const me = String((user == null ? void 0 : user.email) || "").toLowerCase();
    const folderOwner = String(((_b = s.folder) == null ? void 0 : _b.owner) || "").toLowerCase();
    const canUpload = !((_c = s.folder) == null ? void 0 : _c.id) || !folderOwner || folderOwner === me;
    const sharedNames = (((_d = s.folder) == null ? void 0 : _d.shared) || []).map(nameOf).filter(Boolean);
    const spouse = people.find((m) => /spouse|wife|husband|partner/i.test(m.relationship || "")) || people.find((m) => !isKid(m) && !/^self$/i.test(m.relationship || ""));
    return {
      s,
      people,
      nameOf,
      health,
      healthCover,
      healthLow,
      covers,
      term,
      terms,
      ef,
      all,
      goalsShort,
      equityGoals,
      shortGoals,
      market: market.state,
      order,
      safeTotal,
      safeAfterEf,
      growthTotal,
      borrow,
      sipBy,
      sipAll,
      t,
      incomeAll,
      incomeBy,
      earners,
      unknownWhose,
      unknownIncome,
      loans,
      money: money2,
      started: budget.started,
      docs: { list, counts, canUpload, sharedNames, folderOwner },
      checks: withNumbers(checks.items, terms),
      checksDone: checks.done || [],
      spouse,
      me
    };
  }

  // src/server/safetyForEmail.js
  var num9 = (v) => Number(v) || 0;
  var L2 = (n) => formatINR(Math.round(n || 0));
  var grouped = (n) => {
    const s = String(Math.round(Math.abs(n || 0))), last = s.slice(-3), head = s.slice(0, -3);
    return (n < 0 ? "-" : "") + (head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," : "") + last;
  };
  var rs = (n) => `₹${grouped(n)}`;
  var first = firstName;
  var and = (list) => list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  var yearsText = (months) => {
    const y = Math.round((months || 0) / 12);
    return y < 1 ? "under a year" : `${y} year${y === 1 ? "" : "s"}`;
  };
  var monthsText = (n) => n < 1 ? "less than a month" : `${n} month${n === 1 ? "" : "s"}`;
  var upper = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  var famLoan = (d) => /^from family or friend$/i.test(String((d == null ? void 0 : d.type) || (d == null ? void 0 : d.liabilityType) || "").trim());
  var MON2 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS2 = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var day = (d) => d && !isNaN(d.getTime()) ? `${d.getDate()} ${MON2[d.getMonth()]} ${d.getFullYear()}` : "";
  var dynOf3 = (d) => {
    if (d && typeof d === "object") return d;
    try {
      return JSON.parse(d || "{}") || {};
    } catch (e) {
      return {};
    }
  };
  var baseName = (s) => String(s || "").replace(/\s*[-–—(|:]\s*(direct|regular|dir|reg)\b[\s\S]*$/i, "").trim() || String(s || "");
  var fundName = (x) => x.kind === "mf" ? baseName(x.name) : x.name;
  var portName = (name, owner) => {
    const f = firstName(owner);
    return f ? String(name).replace(new RegExp(`^${f}\\s*[·\\-–:]\\s*`, "i"), "") : name;
  };
  var step = (title, text, extra) => __spreadValues({ title, text: text || "" }, extra || {});
  var firstSentence = (t) => {
    const i = String(t || "").search(/\.\s/);
    return i < 0 ? String(t || "") : String(t).slice(0, i + 1);
  };
  function dueWords(s) {
    if (s.closed === "Repaid") return "Fully repaid";
    if (s.closed) return "Written off";
    if (!(s.owed > 0)) return "Nothing owed";
    const monthly2 = s.plan === "monthly" && s.monthly > 0 ? `${rs(s.monthly)} a month · ` : "";
    if (!s.due) return s.plan === "monthly" ? `${rs(s.monthly)} a month` : "No fixed date";
    if (s.late > 0) return `${monthly2}${s.missed > 1 ? `${s.missed} payments late` : `${s.late} day${s.late === 1 ? "" : "s"} late`}`;
    if (s.inDays === 0) return `${monthly2}due today`;
    if (s.soon) return `${monthly2}due in ${s.inDays} day${s.inDays === 1 ? "" : "s"}`;
    return `${monthly2}${s.plan === "monthly" ? "next" : "due"} ${day(s.due)}`;
  }
  function safeWords(order) {
    const has = (c) => order.some((x) => x.cls === c);
    const funds = [has("liquid") && "liquid", has("arbitrage") && "arbitrage", ...has("debt") ? ["debt", "hybrid"] : []].filter(Boolean);
    const fds = order.filter((x) => x.cls === "fd-due" || x.cls === "fd-break").length;
    const head = [has("cash") && "savings", funds.length && `${funds.length > 1 ? funds.slice(0, -1).join(", ") + " and " + funds[funds.length - 1] : funds[0]} funds`].filter(Boolean);
    return upper(head.join(", ") + (fds ? `${head.length ? ", then " : ""}the FD${fds > 1 ? "s" : ""}` : ""));
  }
  function hospital(m) {
    const p = m.health[0], others = m.health.slice(1);
    const [one, ...more] = m.order;
    const efShort = m.ef ? Math.max(0, m.ef.target - m.ef.has) : 0;
    const ins = p ? p.company || p.policyName : "";
    const pay = one && step(
      `If you have to pay the hospital, take it from ${fundName(one)}`,
      `${L2(one.value)} is there; it reaches the bank ${one.reach}. For more, Need money in the app shows what to sell.`,
      { notes: [
        `For what the cover does not pay: a deposit, items it leaves out, or the whole bill before a reimbursement claim. Sell only what the bill needs, from ${fundName(one)} first${more.length > 0 ? `, then ${and(more.slice(0, 2).map((x) => `${fundName(x)} (${L2(x.value)})`))}${more.length > 2 ? `, and ${more.length - 2} more` : ""}` : ""}.`,
        `This order is what Need money says today${m.market === "good" ? ": the market is near its high, so equity in profit comes before the debt funds" : m.market === "down" ? ": the market is down, so the safer money goes first and equity in a loss is not sold" : ""}. On the day it follows that day’s market and gives the exact units.`,
        m.equityGoals.length > 0 && `Equity funds are for ${and(m.equityGoals.slice(0, 3))}: Need money never sells them in a loss.${m.borrow.mf >= 1e5 ? ` A loan against the mutual funds gives up to ${L2(m.borrow.mf)} without selling.` : ""}`
      ].filter(Boolean) }
    );
    const steps = p ? [
      m.covers.length > 0 && step("Use the covers in this order", "Show the first one’s card at the hospital. When it is used up, claim the rest from the next one.", { notes: m.covers.map((c) => `${c.who}: ${c.text}.`) }),
      step(`Go to a hospital on ${ins}’s list`, `Then ${ins} pays the covered bill directly (cashless). At the insurance (TPA) desk, ask for cashless.`),
      step(
        "Show the e-card and a photo ID",
        `${p.em.familyNote ? firstSentence(p.em.familyNote) : `The health card from ${ins}.`} Aadhaar, PAN or a driving licence works as the ID.`,
        {
          notes: [String(p.em.familyNote || "").slice(firstSentence(p.em.familyNote).length).trim(), p.em.papersAt && !/^https?:/i.test(p.em.papersAt) ? `Papers: ${p.em.papersAt}` : ""].filter(Boolean),
          link: /^https?:/i.test(p.em.papersAt || "") ? { href: p.em.papersAt, text: "Open the policy papers" } : null
        }
      ),
      step("Call the claim helpline the same day", "Tell them about the admission, and write down the claim number.", { call: p.em.helpline || "" }),
      pay,
      step("Keep every bill", "If cashless is not possible, claim it back after discharge: bills, receipts, test reports and the discharge summary.")
    ] : [
      step("Go to the nearest good hospital", "There is no health insurance in the app, so the family pays the bill."),
      pay,
      step("Keep every bill", "An employer’s cover may pay some of it back: bills, receipts, test reports and the discharge summary.")
    ];
    return {
      key: "hosp",
      icon: "hospital",
      title: "Someone is in hospital",
      sub: p ? `${ins}${p.policyName && p.company ? ` · ${p.policyName}` : ""} · ${L2(p.sumAssured)} cover${others.length ? ` · also ${and(others.map((o) => `${o.company || o.policyName} ${L2(o.sumAssured)}`))}` : ""}${m.healthLow ? " · low cover" : ""}` : "No health insurance in the app yet",
      call: (p == null ? void 0 : p.em.helpline) || "",
      steps: steps.filter(Boolean),
      foot: m.ef && efShort > 1e3 ? `${m.ef.has < 1 ? "The emergency fund is empty." : `The emergency fund is at ${Math.round(m.ef.has / m.ef.target * 100)}%.`} Fill it, so a hospital bill comes from there first: ${L2(efShort)} to add.` : ""
    };
  }
  function incomeStops(m) {
    const worst = m.earners[0], t = m.t;
    const steps = [
      m.sipAll > 0 && (!worst || worst.pause > 0) && step(
        "Pause the SIPs, don’t cancel them",
        worst ? `If ${first(worst.name)}’s income stops, ${worst.pause >= m.sipAll - 1 ? "pause all of them" : `pausing ${rs(Math.ceil(worst.pause / 1e3) * 1e3)} of them is enough`}. Restart them when the income is back.` : "Restart them when the income is back.",
        {
          value: worst ? rs(Math.min(m.sipAll, Math.ceil(worst.pause / 1e3) * 1e3)) : rs(m.sipAll),
          valueSub: "a month",
          notes: m.earners.length > 1 ? m.earners.map((e) => `If ${first(e.name)}’s income stops: ${e.pause >= m.sipAll - 1 ? `pause all of them (${rs(m.sipAll)})` : e.pause > 0 ? `pausing ${rs(Math.ceil(e.pause / 1e3) * 1e3)} of them is enough` : "no need to pause any"}.`) : []
        }
      ),
      m.ef && step(
        "Pay the gap from the emergency fund",
        (worst == null ? void 0 : worst.gap) > 0 && worst.efMonths != null ? `Once full, it covers the gap for ${monthsText(worst.efMonths)}. It is filled from new money, never by selling equity in a falling market.` : "It is kept for the months that need it.",
        {
          value: m.ef.has < 1 ? "empty" : L2(m.ef.has),
          valueSub: m.ef.has < m.ef.target - 1e3 ? `${L2(m.ef.target - m.ef.has)} to add` : "",
          notes: (worst == null ? void 0 : worst.gap) > 0 && worst.efMonths != null ? [`${L2(m.ef.target)} ÷ ${rs(worst.gap)} a month = ${worst.efMonths < 1 ? "" : "about "}${monthsText(worst.efMonths)}.`] : []
        }
      ),
      m.safeAfterEf > 0 && step(
        `Longer? ${safeWords(m.order)}`,
        `${(worst == null ? void 0 : worst.gap) > 0 ? `${upper(monthsText(Math.floor(m.safeAfterEf / worst.gap)))} more, beyond the emergency fund. ` : ""}On the day, Need money picks the order and gives the exact units. Equity is never sold in a loss.`,
        { value: L2(m.safeAfterEf), notes: [`${and(m.order.filter((x) => !["equity", "stock"].includes(x.cls)).slice(0, 4).map((x) => fundName(x)))}. Some of it may be kept for a goal; using it moves that goal later.`] }
      ),
      m.safeAfterEf <= 0 && m.growthTotal > 0 && step(
        "Longer? Equity funds, only in profit",
        `${(worst == null ? void 0 : worst.gap) > 0 ? `${upper(monthsText(Math.floor(m.growthTotal / worst.gap)))} more, beyond the emergency fund. ` : ""}There is no liquid or debt fund to use first; Need money sells only what is in profit.`,
        { value: L2(m.growthTotal) }
      ),
      t.emi + t.premium > 0 && step("Keep paying the EMIs and premiums", "Missing them costs more than any fund earns.", { value: rs(t.emi + t.premium), valueSub: "a month" })
    ].filter(Boolean);
    const stats = m.earners.slice(0, 3).map((e) => ({ label: `If ${first(e.name)}’s income stops`, value: e.gap > 0 ? `−${rs(e.gap)}/mo` : "Covered", tone: e.gap > 0 ? "ro" : "em" }));
    const note = m.earners.length ? "" : !m.started ? "Income and expenses are not in the app yet, so this shows only the general steps." : m.unknownWhose > 0 ? "Some salary or business income does not say whose it is yet." : "No income from work in Income & expenses: pension, rent and interest carry on, so nothing here stops if someone cannot work.";
    return {
      key: "inc",
      icon: "income",
      title: "An income stops for a while",
      sub: "A job change, an illness, a break",
      big: m.started ? { value: rs(t.out), label: "the home spends a month" } : null,
      stats,
      note,
      steps
    };
  }
  function termCover(m, x) {
    const { tp } = x;
    const pays = `${and(x.companies) || "the insurer"} ${x.companies.length > 1 ? "pay" : "pays"}`;
    const nominee = x.nominee || (x.next ? x.next.memberName : "");
    const nomFirst = nominee ? first(nominee) : "the nominee";
    const steps = [
      ...x.ps.map((q) => step(
        q.em.agentName ? `Claim: call ${q.em.agentName}, the ${q.company || ""} agent` : `Claim: call ${q.company || "the insurer"}`,
        `${q.em.agentName && q.em.helpline ? `Or the helpline ${q.em.helpline}. ` : ""}${x.ps.length > 1 ? `${L2(q.sumAssured)} cover. ` : ""}The insurer asks for the claim form, the policy, the death certificate, and ${nominee ? `${first(nominee)}’s` : "the nominee’s"} PAN, Aadhaar and bank details. The family documents folder has copies.`,
        { call: q.em.agentPhone || q.em.helpline || "", notes: q.em.papersAt && !/^https?:/i.test(q.em.papersAt) ? [`Papers: ${q.em.papersAt}`] : [] }
      )),
      step("Park the money in a liquid fund", `Make no big decision for 3 months. It earns while the family settles; agents and relatives can wait.${x.passes.length > 0 ? ` ${and(x.passes.map((i) => `${i.investmentType} (${L2(i.currentValue)})`))} also ${x.passes.length === 1 ? "comes" : "come"} to ${nomFirst} and ${x.passes.length === 1 ? "stays" : "stay"} for retirement.` : ""}`),
      ...x.loans.map((d) => {
        const shut = tp.close.some((c) => c.id === d.id);
        const title = d.verdict === "insurer" ? `${upper(d.name)}: its own cover pays it` : shut ? `Close the ${d.name}` : d.verdict === "check" ? `Check the ${d.name}` : `Keep the ${d.name}`;
        const line = [d.rate > 0 ? `${d.rate}%` : "", d.emi > 0 && `${famLoan(d) ? `the ${rs(d.emi)} a month` : `the EMI of ${rs(d.emi)}`} ${shut || d.verdict === "insurer" ? "stops" : "carries on"}`].filter(Boolean).join(", ");
        return step(title, `${upper(line ? `${line}. ` : "")}${d.why}.`, {
          value: L2(d.P),
          valueSub: shut && d.saving > 0 ? `saves ${L2(d.saving)}` : d.verdict === "keep" ? "kept" : d.verdict === "check" ? "to check" : "",
          compare: d.keepNeeds > 0 ? { close: L2(d.P), keep: L2(d.keepNeeds), keepWhat: famLoan(d) ? "monthly payments" : "EMIs", win: shut ? "close" : "keep" } : null,
          notes: [
            d.months ? `${upper(yearsText(d.months))} and ${L2(d.interestLeft)} of interest were still left.${d.verdict !== "check" && d.verdict !== "insurer" ? " Loans are closed dearest first; one with little interest left, or a rate near 7%, is kept." : ""}` : "",
            d.verdict === "close" && !shut ? "The cover is not enough to close it after the dearer loans." : ""
          ].filter(Boolean)
        });
      }),
      tp.goals > 0 && step("Fill the goals", `${and(x.shortList.slice(0, 3).map((g) => `${g.name} ${L2(g.short)}`))}${x.shortList.length > 3 ? ` and ${x.shortList.length - 3} more` : ""}. ${tp.goals < x.short - 1e3 ? "The rest has to come from new money, or a goal moves later." : x.name ? `Every goal stays on plan without ${first(x.name)}’s SIPs.` : "Every goal stays on plan."}`, { value: L2(tp.goals) }),
      tp.kept > 0 && !m.started && step("Keep the rest for the home", "Income and expenses are not in the app yet, so how long it lasts is not worked out.", { value: L2(tp.kept), valueSub: "kept" }),
      tp.kept > 0 && m.started && (x.next && x.rest > 0 ? step(
        `${first(x.next.memberName)}’s income pays the home`,
        `${tp.emiGone > 0 ? "Without the EMI the home spends" : "The home spends"} ${rs(tp.home)} a month; the family’s other income is ${rs(x.rest)}. ${tp.topUp > 0 ? `An SWP of ${rs(tp.topUp)} a month from the money kept keeps the SIPs going.` : `${rs(tp.spare)} a month is left over.`}`,
        { value: L2(tp.kept), valueSub: "kept", notes: [
          x.restSips > 0 ? `SIPs of ${rs(x.restSips)} carry on.` : "",
          tp.forHome > 1e3 ? `${L2(tp.forHome)} of it pays what the home needs beyond that income, until ${x.untilYear}, before the goals are filled.` : "",
          tp.lasts > 0 ? `If nobody earns, the ${L2(tp.kept)} pays all home spending, rising 6% a year, for about ${tp.lasts} year${tp.lasts === 1 ? "" : "s"}.` : ""
        ].filter(Boolean) }
      ) : step(
        "The money kept pays the home",
        `${rs(tp.home)} a month, rising 6% a year. Take it as a monthly SWP from a debt or hybrid fund.`,
        { value: L2(tp.kept), valueSub: "kept", notes: [
          tp.lasts > 0 ? `At 8% a year it pays all home spending for about ${tp.lasts} year${tp.lasts === 1 ? "" : "s"}.` : "",
          tp.forHome > 1e3 && tp.goals < x.short - 1e3 ? "The home comes first: the goals get what is left after it." : ""
        ].filter(Boolean) }
      )),
      step("Say no to", "Agents’ new policies, “guaranteed” schemes, and lending the money.")
    ].filter(Boolean);
    const split = [["Loans closed", tp.closeTotal, "ro"], ["Goals filled", tp.goals, "vi"], ["Kept for the home", tp.kept, "em"]].filter(([, v]) => v > 0).map(([label, v, tone]) => ({ label, value: L2(v), amount: Math.round(v), tone }));
    return {
      key: `term:${x.key}`,
      icon: "term",
      title: `When ${pays} the ${x.word}`,
      who: x.name,
      sub: nominee ? `To ${nominee}${x.nominee ? ", the nominee" : ""} · tax-free` : "The nominee is not on the policy in the app",
      big: { value: L2(tp.cover), label: `${x.word}${x.ps.length > 1 ? `, ${x.ps.length} policies` : ""}` },
      note: tp.shortBy > 1e3 ? `The cover is ${L2(tp.shortBy)} short. Closing the loans worth closing,${tp.homeNeedAll > 0 ? ` paying the home until ${x.untilYear},` : ""} and keeping every goal on plan needs ${L2(tp.needed)}.` : "",
      split: { label: "Where the money goes", total: L2(tp.cover), amount: Math.round(tp.cover), parts: split },
      steps
    };
  }
  function noCover(m, x) {
    const { tp } = x;
    const nm2 = first(x.name) || "this earner";
    const worth = x.loans.filter((d) => d.verdict === "close");
    const none = tp.needed < 1e3;
    const yearly = x.income * 12;
    const parts = [["Loans closed", tp.worthTotal, "ro"], [`The home until ${x.untilYear}`, tp.homeNeedAll, "em"], ["Goals kept on plan", Math.max(0, x.short), "vi"]].filter(([, v]) => v > 1e3).map(([label, v, tone]) => ({ label, value: L2(v), amount: Math.round(v), tone }));
    const rows = [
      worth.length > 0 && {
        title: worth.length === 1 ? `Close the ${worth[0].name}` : `Close ${worth.length} loans`,
        sub: worth.length > 1 ? upper(and(worth.map((d) => d.name))) : [worth[0].rate > 0 && `${worth[0].rate}%`, worth[0].emi > 0 && (famLoan(worth[0]) ? `${rs(worth[0].emi)} a month stops` : `EMI ${rs(worth[0].emi)} stops`)].filter(Boolean).join(" · "),
        value: L2(tp.worthTotal)
      },
      tp.homeNeedAll > 1e3 && { title: `Pay the home until ${x.untilYear}`, sub: `${rs(tp.homeGapAll)} a month more than the rest of the income, rising 6% a year`, value: L2(tp.homeNeedAll) },
      x.short > 1e3 && { title: "Keep every goal on plan", sub: `Without ${nm2}’s SIPs`, value: L2(x.short) },
      none && { title: "The rest of the income pays the home", sub: `${rs(x.rest)} a month carries on, and every goal stays on plan`, value: "" },
      yearly > 0 && { title: "The common guide: 10 to 15 times the yearly income", sub: `${L2(yearly * 10)} to ${L2(yearly * 15)} for ${nm2}, who earns ${L2(yearly)} a year`, value: "" }
    ].filter(Boolean);
    return {
      key: `term:${x.key}`,
      icon: "nocover",
      title: `No term cover for ${nm2}`,
      who: x.name,
      sub: `If ${nm2} passes away, ${rs(x.income)} a month of income stops`,
      big: { value: none ? "Nothing" : L2(tp.needed), label: none ? "more needed today" : "cover needed", tone: none ? "em" : "am" },
      split: parts.length ? { label: "What it would pay for", total: L2(tp.needed), amount: Math.round(tp.needed), parts } : null,
      rows
    };
  }
  function money(m) {
    const { money: mo } = m;
    const who = (id) => first(m.nameOf(id));
    const whose = (name, id) => {
      const w = id ? who(id) : "";
      return w && !String(name || "").toLowerCase().includes(first(m.nameOf(id)).toLowerCase()) ? w : "";
    };
    const v = (i) => num9(i.currentValue);
    const where = (i) => {
      var _a;
      return String(((_a = m.s.where) == null ? void 0 : _a[i.investmentId]) || "").trim();
    };
    const kept = (i) => placeAsk(i) && !/bank/i.test(placeAsk(i));
    const knows = (i) => {
      var _a;
      return ((_a = m.s.knows) == null ? void 0 : _a[i.investmentId]) === "yes";
    };
    const hint = (i) => {
      const t = String(i.investmentType || ""), d = dynOf3(i.dynamicFields);
      if (/^(epf|vpf)\b/i.test(t)) return "Through the employer · the UAN is on the payslip";
      if (/^nps\b/i.test(t)) return "The PRAN is on the NPS statement";
      if (/fixed deposit|^fd\b/i.test(t) && d.maturityDate) {
        const md = new Date(d.maturityDate);
        return isNaN(md.getTime()) ? t : `Matures ${day(md)}`;
      }
      if (num9(d.weightGrams) > 0) return `${d.weightGrams} g${d.purity ? `, ${d.purity}` : ""}`;
      return t;
    };
    const other = (i) => ({
      title: i.investmentName || i.investmentType,
      who: whose(i.investmentName, i.familyMemberId),
      sub: [kept(i) ? knows(i) || where(i) ? "Your family knows where it is" : "" : where(i), hint(i)].filter(Boolean).join(" · "),
      value: L2(v(i))
    });
    const sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
    const group = (title, total, rows, hintText) => rows.length ? { title, total: total > 0 ? L2(total) : "", rows, hint: hintText || "" } : null;
    const groups = [
      group("Mutual funds", sum(mo.mf, (x) => x.value), mo.mf.map((a) => ({
        title: a.name,
        who: whose(a.name, a.who),
        sub: a.ports.map((p) => `${portName(p.name, m.nameOf(a.who))} ${L2(p.value)}`).join(", "),
        value: L2(a.value)
      })), mo.mf.length ? "Every fund, from any app, is on one CAMS and KFintech statement by PAN." : ""),
      group("Shares", sum(mo.stocks, (x) => x.value), mo.stocks.map((s) => ({ title: s.name, who: who(s.who), sub: `${s.n} ${s.n === 1 ? "company" : "companies"} · CDSL or NSDL statement by PAN`, value: L2(s.value) }))),
      group("Banks and deposits", sum(mo.deposits, v), [
        ...mo.banks.map((b) => ({ title: `${b.name}${b.branch ? `, ${b.branch}` : ""}`, who: who(b.who), sub: b.type, value: "" })),
        ...mo.deposits.map(other)
      ]),
      group("Retirement savings", sum(mo.retire, v), mo.retire.map(other)),
      group("Gold", sum(mo.gold, v), mo.gold.map(other)),
      group("Property", sum(mo.property, v), mo.property.map(other)),
      group("Other investments", sum(mo.rest, v), mo.rest.map(other)),
      group("Owed to the family", sum(mo.lent, (x) => x.s.owed), mo.lent.map(({ i, s }) => ({
        title: i.investmentName || "Money lent",
        who: String(s.dyn.relation || "").trim(),
        sub: [`Lent ${rs(s.given)}${s.givenOn ? ` on ${day(s.givenOn)}` : ""}`, dueWords(s), String(s.dyn.phone || "").trim()].filter(Boolean).join(" · "),
        value: L2(s.owed)
      }))),
      group("The family owes", mo.owes, mo.owe.map((l) => {
        const d = m.loans.find((x) => x.id === l.liabilityId);
        const sub = famLoan(l) ? (() => {
          const s = loanNow(l);
          return [String(s.dyn.relation || "").trim(), dueWords(s), s.rate > 0 ? `${s.rate}% a year` : "no interest", String(s.dyn.phone || "").trim()].filter(Boolean).join(" · ");
        })() : [num9(l.interestRate) > 0 && `${l.interestRate}%`, num9(l.emiAmount) > 0 && `EMI ${rs(l.emiAmount)}`, (d == null ? void 0 : d.months) && (Math.round(d.months / 12) < 1 ? "under a year left" : `about ${yearsText(d.months)} left`)].filter(Boolean).join(" · ");
        return { title: upper(loanName(l)), who: l.familyMemberId ? who(l.familyMemberId) : "", sub, value: L2(l.outstandingBalance), tone: "ro" };
      }))
    ].filter(Boolean);
    return {
      key: "money",
      icon: "money",
      title: "Where the money is",
      sub: "From Investments, Bank accounts and Loans in the app",
      stats: [{ label: "The family has", value: L2(mo.have), tone: "em" }, { label: "The family owes", value: mo.owes > 0 ? L2(mo.owes) : "Nothing", tone: mo.owes > 0 ? "ro" : "" }],
      groups
    };
  }
  function documents(m, folderUrl) {
    var _a, _b, _c, _d, _e, _f;
    const s = m.s;
    const fileOf = (person, d) => {
      var _a2, _b2;
      return ((_b2 = (_a2 = s.docs) == null ? void 0 : _a2[person]) == null ? void 0 : _b2[d.key]) || null;
    };
    const people = m.docs.list.map((p) => {
      const docs = p.groups.flatMap((g) => g.docs.map((d) => ({ d, g })));
      const have = docs.filter(({ d }) => {
        var _a2;
        return (_a2 = fileOf(p.key, d)) == null ? void 0 : _a2.id;
      });
      const missing = docs.filter(({ d }) => {
        var _a2;
        return d.req && !((_a2 = fileOf(p.key, d)) == null ? void 0 : _a2.id);
      });
      return {
        name: p.family ? "Family" : first(p.name),
        family: !!p.family,
        docs: have.map(({ d, g }) => ({ label: d.label, group: p.family ? g.title : "", href: `https://drive.google.com/file/d/${encodeURIComponent(fileOf(p.key, d).id)}/view` })),
        missing: missing.map(({ d }) => d.label)
      };
    }).filter((p) => p.docs.length || p.missing.length);
    const knows = s.knows || {};
    const places = [
      { label: "The original Will", text: String(((_a = s.places) == null ? void 0 : _a.will) || "").trim() || (knows.will === "yes" ? "Your family knows" : ""), ok: !!(String(((_b = s.places) == null ? void 0 : _b.will) || "").trim() || knows.will === "yes") },
      m.docs.list.some((p) => p.family && p.groups.some((g) => g.docs.some((d) => d.key === "property"))) && { label: "The original property papers", text: String(((_c = s.places) == null ? void 0 : _c.property) || "").trim() || (knows.property === "yes" ? "Your family knows" : ""), ok: !!(String(((_d = s.places) == null ? void 0 : _d.property) || "").trim() || knows.property === "yes") },
      { label: "Phones and email", text: String(((_e = s.places) == null ? void 0 : _e.devices) || "").trim() || (knows.devices === "yes" ? "Your family knows how to open them" : ""), ok: !!(String(((_f = s.places) == null ? void 0 : _f.devices) || "").trim() || knows.devices === "yes") }
    ].filter(Boolean);
    return {
      key: "docs",
      icon: "docs",
      title: "Documents",
      sub: folderUrl ? "In the family documents folder in Google Drive" : "The family documents folder is not set up yet",
      folder: folderUrl,
      people,
      places,
      counts: { have: m.docs.counts.have, need: m.docs.counts.need }
    };
  }
  function safety(raw, nowMs, ownerEmail) {
    var _a, _b, _c;
    const now = nowMs ? new Date(nowMs) : /* @__PURE__ */ new Date();
    const d = __spreadProps(__spreadValues({}, raw), {
      mfHoldings: (raw.mfHoldings || []).map((h) => h.schemeCode ? h : __spreadProps(__spreadValues({}, h), { schemeCode: h.fundCode })),
      goalList: withGoalMembers(raw.goalList || [], raw.members || []),
      mfPortfolios: withPortfolioOwners(raw.mfPortfolios || [], raw.investmentAccounts, raw.members),
      otherInvList: withLentToday(raw.otherInvList || [], now),
      liabilityList: withFamilyLoansToday(raw.liabilityList || [], now)
    });
    if (!d.settings || !(d.members || []).length) return null;
    const pool = computeGoalPool(d);
    const plan = ((_a = computeGoalsPlan(d, pool)) == null ? void 0 : _a.plan) || null;
    const budget = budgetModel({
      settings: d.settings,
      liabilityList: d.liabilityList,
      insurancePolicies: d.insurancePolicies,
      mfTransactions: d.mfTransactions,
      mfHoldings: d.mfHoldings,
      mfPortfolios: d.mfPortfolios,
      otherInvList: d.otherInvList,
      goalList: d.goalList,
      members: d.members,
      now
    });
    const m = safetyModel(__spreadProps(__spreadValues({}, d), { user: { email: ownerEmail || "" }, budget, plan, pool, checks: { items: [], done: [] }, now }));
    if (!m) return null;
    const folderUrl = ((_b = m.s.folder) == null ? void 0 : _b.id) ? `https://drive.google.com/drive/folders/${encodeURIComponent(m.s.folder.id)}` : "";
    const self = (d.members || []).find((x) => /^self$/i.test(x.relationship || "")) || (d.members || [])[0];
    const surname = String((self == null ? void 0 : self.memberName) || "").trim().split(/\s+/).slice(1).pop() || "";
    const sections = [hospital(m), incomeStops(m), ...m.terms.map((x) => x.none ? noCover(m, x) : termCover(m, x)), money(m), documents(m, folderUrl)];
    const out = {
      family: surname ? `${surname} family` : "Your family",
      month: `${MONTHS2[now.getMonth()]} ${now.getFullYear()}`,
      contacts: m.s.contacts.map((c) => ({ name: String(c.name || "").trim(), who: String(c.who || "").trim(), phone: String(c.phone || "").trim() })),
      folder: folderUrl ? { url: folderUrl, opensFor: m.docs.sharedNames.map(first) } : null,
      sections,
      foot: "From your own numbers: 7% for debt, 8% for a mix, 6% inflation. A plan to check with someone you trust, not investment advice."
    };
    out.sig = JSON.stringify([
      out.contacts,
      m.health.concat(m.term).map((p) => [
        p.policyId,
        p.company,
        p.policyNumber,
        p.nominee,
        num9(p.sumAssured),
        p.em.helpline,
        p.em.agentPhone,
        p.em.papersAt,
        ...healthKind(p) !== "base" || coversOf(p).length > 1 ? [healthKind(p), deductibleOf(p), coversOf(p)] : []
      ]),
      (d.liabilityList || []).filter((l) => l.status !== "Closed" && l.status !== "Inactive").map((l) => [l.liabilityId, l.liabilityType, l.lenderName]),
      m.s.places,
      ((_c = m.s.folder) == null ? void 0 : _c.id) || "",
      Object.keys(m.s.docs || {}).map((k) => [k, Object.keys(m.s.docs[k] || {}).sort()]),
      (d.members || []).filter((x) => x.status !== "Inactive").map((x) => x.memberId)
    ]);
    return out;
  }

  // src/server/goalsForEmail.js
  var r0 = (x) => Math.round(Number(x) || 0);
  function forEmail(raw) {
    var _a, _b;
    const d = __spreadProps(__spreadValues({}, raw), {
      // as the app's data store has them (context/DataContext.jsx)
      mfHoldings: (raw.mfHoldings || []).map((h) => h.schemeCode ? h : __spreadProps(__spreadValues({}, h), { schemeCode: h.fundCode })),
      goalList: withGoalMembers(raw.goalList || [], raw.members || []),
      mfPortfolios: withPortfolioOwners(raw.mfPortfolios || [], raw.investmentAccounts, raw.members)
    });
    const pool = computeGoalPool(d);
    const r = computeGoalsPlan(d, pool);
    if (!r.plan) return null;
    const plans = r.plan.goals;
    const byId = {};
    for (const p of plans) byId[p.goal.goalId] = p;
    const steps = ((_a = r.todo) == null ? void 0 : _a.steps) || [];
    const s = steps.find((x) => x.t === "short") || null;
    const add = {
      any: !!s,
      running: r0((_b = r.todo) == null ? void 0 : _b.runningSip),
      goals: s ? s.parts.map((x) => ({ goalId: x.goal.goalId, goalName: x.goal.goalName, gap: r0(x.gap), ef: x.goal.goalType === "Emergency Fund", now: !!x.now })) : [],
      lump: r0(s == null ? void 0 : s.lump),
      sip: r0(s == null ? void 0 : s.sip),
      efSip: r0(s == null ? void 0 : s.efSip),
      now: r0(s == null ? void 0 : s.now),
      toDebt: r0(s == null ? void 0 : s.toDebt),
      toEq: r0(s == null ? void 0 : s.toEq),
      sipStops: !!(s == null ? void 0 : s.sipStops),
      buys: s ? s.buys : [],
      sipRows: s ? s.sipRows : [],
      move: (s == null ? void 0 : s.move) || null
    };
    return { byId, plans, mappings: pool.mappings, family: r.plan.family, steps, all: allGoalsToday(plans), add };
  }
  var dayOf2 = (d) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "";
  function lending(raw, nowMs) {
    const now = nowMs ? new Date(nowMs) : /* @__PURE__ */ new Date();
    const row = (id, name, member, s) => ({
      id,
      name: String(name || "").trim(),
      member: member || "",
      relation: String(s.dyn.relation || "").trim(),
      phone: String(s.dyn.phone || "").trim(),
      given: r0(s.given),
      givenOn: dayOf2(s.givenOn),
      owed: r0(s.owed),
      interestDue: r0(s.interestDue),
      rate: Number(s.rate) || 0,
      plan: s.plan,
      monthly: r0(s.monthly),
      dueOn: dayOf2(s.due),
      late: s.late || 0,
      missed: s.missed || 0,
      inDays: s.inDays == null ? null : s.inDays,
      soon: !!s.soon,
      received: r0(s.received)
    });
    const lent = (raw.otherInvList || []).filter((i) => isLent(i) && (!i.status || i.status === "Active")).map((i) => row(i.investmentId, i.investmentName, i.familyMemberName, lentNow(i, now))).filter((x) => x.owed > 0);
    const borrowed = (raw.liabilityList || []).filter((l) => isFamilyLoan(l) && l.status === "Active").map((l) => row(l.liabilityId, l.lenderName, l.familyMemberName, loanNow(l, now))).filter((x) => x.owed > 0);
    return { lent, borrowed };
  }
  return __toCommonJS(goalsForEmail_exports);
})();
  return (cfGoalsEngine_.m = CFGoals);
}

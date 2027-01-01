// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/spend.js.
// Actual spending: the rows of its tab, and which entries are there already. Spending.js uses it.
function cfSpend_() {
  if (cfSpend_.m) return cfSpend_.m;
var CFSpend = (() => {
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

  // src/server/spend.js
  var spend_exports = {};
  __export(spend_exports, {
    COLUMNS: () => COLUMNS,
    fromRow: () => fromRow,
    newOnes: () => newOnes,
    toRow: () => toRow
  });

  // src/utils/spending.js
  var SPEND_CATS = [
    ["groceries", "Groceries", "#34d399", "out"],
    ["eating", "Eating out", "#fb923c", "out"],
    ["home", "Rent & home", "#60a5fa", "out"],
    ["bills", "Bills & recharges", "#fbbf24", "out"],
    ["fuel", "Fuel & travel", "#38bdf8", "out"],
    ["shopping", "Shopping", "#f472b6", "out"],
    ["kids", "Kids & school", "#22d3ee", "out"],
    ["health", "Health", "#f87171", "out"],
    ["trips", "Trips", "#a78bfa", "out"],
    ["fun", "Fun & subscriptions", "#c084fc", "out"],
    ["family", "Family & gifts", "#fda4af", "out"],
    ["emi", "Loan EMIs", "#fb7185", "out"],
    ["insurance", "Insurance", "#2dd4bf", "out"],
    ["tax", "Tax & bank charges", "#a3a3a3", "out"],
    ["cash", "Cash withdrawn", "#94a3b8", "out"],
    ["cardbill", "Card bills", "#818cf8", "out"],
    ["other", "Not sorted yet", "#64748b", "out"],
    ["salary", "Salary", "#34d399", "in"],
    ["interest", "Interest & dividends", "#5eead4", "in"],
    ["refund", "Refunds", "#93c5fd", "in"],
    ["income", "Other money in", "#86efac", "in"],
    ["invest", "Investing", "#5fe0bd", "inv"],
    ["self", "Own transfer", "#64748b", "skip"],
    ["card", "Card bill paid", "#64748b", "skip"],
    ["lent", "Lent or borrowed", "#64748b", "skip"]
  ].map(([key, name, color, is]) => ({ key, name, color, is }));
  var BY = Object.fromEntries(SPEND_CATS.map((c) => [c.key, c]));

  // src/utils/spendStore.js
  var num = (v) => Number(v) || 0;
  var two = (v) => Math.round(num(v) * 100);
  var NAME = Object.fromEntries(SPEND_CATS.map((c) => [c.key, c.name]));
  var KEY = Object.fromEntries(SPEND_CATS.map((c) => [c.name.toLowerCase(), c.key]));
  var COLUMNS = ["Date", "Name", "Amount", "Category", "One-off", "Account", "Person", "Statement text", "Balance", "From", "Note", "Entry ID", "Member ID", "Import"];
  var words = (s, n = 200) => String(s != null ? s : "").replace(/[\r\n\t]+/g, " ").replace(/^[\s=+@'"-]+/, "").slice(0, n);
  var toRow = (e, person = "") => [e.date, words(e.name, 80) || "Entry", num(e.amount), NAME[e.cat] || NAME.other, e.one ? "Yes" : "", words(e.acc, 60), words(person, 60), words(e.text, 300), e.bal === null || e.bal === void 0 || e.bal === "" ? "" : num(e.bal), e.by === "hand" ? "By hand" : "Statement", words(e.note, 200), e.id, e.who || "", e.imp || ""];
  var fromRow = (r) => ({ date: String(r[0]).slice(0, 10), name: String(r[1] || ""), amount: num(r[2]), cat: KEY[String(r[3]).trim().toLowerCase()] || "other", one: /^y/i.test(String(r[4])), acc: String(r[5] || ""), text: String(r[7] || ""), bal: r[8] === "" || r[8] == null ? null : num(r[8]), by: /hand/i.test(String(r[9])) ? "hand" : "statement", note: String(r[10] || ""), id: String(r[11] || ""), who: String(r[12] || ""), imp: String(r[13] || "") });
  function newOnes(rows, existing) {
    var _a, _b;
    const at = /* @__PURE__ */ new Map(), key = (e) => `${e.acc}|${e.date}|${two(e.amount)}`;
    for (const e of existing || []) {
      if (e.by === "hand") continue;
      const k = key(e), l = at.get(k);
      if (l) l.push((_a = e.bal) != null ? _a : null);
      else at.set(k, [(_b = e.bal) != null ? _b : null]);
    }
    const fresh = [], there = [];
    for (const e of rows) {
      const l = at.get(key(e));
      let i = -1;
      if (l == null ? void 0 : l.length) {
        if (e.bal == null) i = l.length - 1;
        else {
          i = l.findIndex((b) => b != null && two(b) === two(e.bal));
          if (i < 0) i = l.findIndex((b) => b == null);
        }
      }
      if (i >= 0) {
        l.splice(i, 1);
        there.push(e);
      } else fresh.push(e);
    }
    return { fresh, there };
  }
  return __toCommonJS(spend_exports);
})();
  return (cfSpend_.m = CFSpend);
}

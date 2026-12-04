/**
 * ============================================================================
 * FUNDHOLDINGSAPI.GS - Fund splits from the open India mutual fund data
 * ============================================================================
 * What a fund holds is a public fact, the same as its NAV, so the app does not ask a family to type it in and does
 * not keep a copy in their sheet. The browser reads the published files itself (react-app/src/utils/publishedHoldings.js);
 * this file is the same thing for the parts that run on the server, which is the email report.
 *
 * The data is https://github.com/jagadeeshkmanne/capital-friends-india-mf-data - every fund house's monthly
 * portfolio disclosure, read and published as plain JSON on GitHub Pages. No key, no sign-up, nothing to set up.
 *
 * What the family typed in always wins: a fund with a row in the AssetAllocations sheet is left exactly as it is.
 */

var CFH_API = 'https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/v1';
var CFH_BATCH = 40;   // funds asked for in one go

/**
 * One published fund file -> the three splits the app uses.
 *
 * Arbitrage counts with debt: a stock bought and sold forward at the same time earns a short-term interest return,
 * not a stock return. Market cap is AMFI's half-yearly list, which is the only classification India has: large is
 * the top 100 companies, mid is 101-250, small is 251 onwards, and "Others" is equity not on that list at all
 * (a company that listed after it was drawn up, an unlisted holding, a foreign stock).
 */
function cfhSplit_(doc) {
  var s = doc.lookThrough || doc;   // a fund of funds: what the funds it holds actually hold
  var a = s.assets, c = s.marketCap;
  // the published market cap is a share of the whole fund (an aggressive hybrid with 74% in stocks has cap slices
  // adding to 74); the app reads a cap split as a share of the stocks themselves, so it is rescaled to add to 100
  var capSum = (c.large || 0) + (c.mid || 0) + (c.small || 0) + (c.others || 0);
  var eq = (a.equityIndia || 0) + (a.equityAbroad || 0);
  // a stock AMFI's list does not place in large, mid or small still belongs in the split - a foreign one above all,
  // since the list only covers Indian companies
  var others = (c.others || 0) + Math.max(0, eq - capSum);
  var capBase = Math.max(capSum, eq);
  var ofCap = function (v) { return capBase > 0 ? ((v || 0) / capBase) * 100 : 0; };
  // geography the same way: the published block covers every asset, while the app shows where the stocks are
  var ofEquity = function (v) { return eq > 0 ? ((v || 0) / eq) * 100 : 0; };
  var round = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
  // a bucket is kept when it is not zero, negatives included: a scheme's cash is negative when it owes more than it
  // holds, and dropping that would make the rest add up to more than the fund
  var keep = function (o) { var out = {}; Object.keys(o).forEach(function (k) { if (Math.abs(o[k]) > 0.004) out[k] = round(o[k]); }); return out; };
  return {
    month: doc.scheme ? doc.scheme.month : '',
    scheme: doc.scheme ? doc.scheme.name : (doc.name || ''),
    fundHouse: doc.fundHouse ? doc.fundHouse.name : '',
    lookThrough: !!doc.lookThrough,
    asset: keep({
      Equity: a.equityIndia + a.equityAbroad,
      Debt: a.debt + a.moneyMarket + a.arbitrage,
      Cash: a.cash,
      'Real Estate': a.reit,
      Commodities: a.gold + a.silver,
      Other: a.other + a.fundUnits
    }),
    equity: keep({ Large: ofCap(c.large), Mid: ofCap(c.mid), Small: ofCap(c.small), Others: ofCap(others) }),
    geo: keep({ India: ofEquity(a.equityIndia), Global: ofEquity(a.equityAbroad) })
  };
}

/** One JSON file. Returns null when it is not there (a fund the data does not cover) or cannot be read. */
function cfhGet_(path) {
  try {
    var res = UrlFetchApp.fetch(CFH_API + path, { muteHttpExceptions: true, followRedirects: true });
    return res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null;
  } catch (e) { log('Holdings data ' + path + ': ' + e.message); return null; }
}

/** Several fund files at once. Returns { code: doc }, leaving out the funds the data does not cover. */
function cfhGetFunds_(codes) {
  var out = {};
  for (var i = 0; i < codes.length; i += CFH_BATCH) {
    var part = codes.slice(i, i + CFH_BATCH), res = [];
    var reqs = part.map(function (c) { return { url: CFH_API + '/latest/funds/' + c + '.json', muteHttpExceptions: true }; });
    try { res = UrlFetchApp.fetchAll(reqs); } catch (e) { log('Holdings data batch: ' + e.message); return out; }
    for (var j = 0; j < part.length; j++) {
      try { if (res[j] && res[j].getResponseCode() === 200) out[part[j]] = JSON.parse(res[j].getContentText()); } catch (e) { /* not covered */ }
    }
  }
  return out;
}

/**
 * Every held fund's split: the published one where the data covers the fund, the family's own row where it does not.
 * The published one comes first because it is the fund house's own monthly disclosure and it is replaced every month;
 * a row the family typed in is for the few funds the data has nothing for.
 *
 * Same shape either way, so everything downstream is unchanged; a published row carries source: 'api' and
 * asOf: '2026-10' as well. Nothing here writes to the sheet, and any failure (no network, the data moved) simply
 * returns the rows that were passed in, so the report is never worse off than before.
 */
function cfhWithPublished_(own, holdings) {
  try {
    var names = {}, ask = [];
    (holdings || []).forEach(function (h) {
      var code = String(h.schemeCode || h.fundCode || '').trim();
      if (!code || names[code] !== undefined) return;
      names[code] = h.fundName || '';
      ask.push(code);
    });
    if (!ask.length) return own || [];

    var docs = cfhGetFunds_(ask), out = [], added = 0;
    Object.keys(docs).forEach(function (code) {
      var split = cfhSplit_(docs[code]);
      out.push({
        fundCode: code, fundName: docs[code].name || names[code] || '',
        assetAllocation: split.asset, equityAllocation: split.equity, geoAllocation: split.geo,
        updatedAt: '', source: 'api', asOf: split.month, scheme: split.scheme, fundHouse: split.fundHouse,
        lookThrough: split.lookThrough
      });
      added++;
    });
    // the family's own rows, for the funds the data does not cover
    (own || []).forEach(function (a) { if (a && a.fundCode && !docs[String(a.fundCode)]) out.push(a); });
    log('Fund splits: ' + added + ' of ' + ask.length + ' held fund(s) from the open data' +
        (ask.length - added ? ', ' + (ask.length - added) + ' not covered yet' : ''));
    return out;
  } catch (e) { log('cfhWithPublished_: ' + e.message); return own || []; }
}

/**
 * What the published data says about one fund. Returns null when it is not covered.
 * Used by the app when a family wants to see where a split came from, and handy for checking a fund by hand.
 */
function getPublishedAllocation(fundCode) {
  var doc = cfhGet_('/latest/funds/' + String(fundCode).trim() + '.json');
  if (!doc) return null;
  var split = cfhSplit_(doc);
  return {
    fundCode: String(fundCode), fundName: doc.name || '', scheme: split.scheme, fundHouse: split.fundHouse,
    month: split.month, lookThrough: split.lookThrough,
    assetAllocation: split.asset, equityAllocation: split.equity, geoAllocation: split.geo,
    source: doc.scheme ? doc.scheme.path : '', credit: doc.credit || ''
  };
}

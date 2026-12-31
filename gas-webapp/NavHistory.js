/**
 * Daily NAV history of mutual funds, for the app's NAV, the journey line and the fund charts.
 *
 * The app used to download it in the browser, straight from api.mfapi.in. That site does not always send the header
 * that lets a web page read its answer, and then the browser refuses it ("blocked by CORS policy"), so the NAV kept
 * waiting. Here, on Google's side, there is no such limit (the master database reads the same site for the all-time
 * highs). One copy of each fund is kept for 6 hours and shared by every family that holds it.
 *
 * Returns { code: { t0, dt, n, c } | null }, oldest first: t0 = the first day (days since 1 Jan 1970), dt = days from the
 * one before for every later NAV, n = the NAVs, c = AMFI's category for the fund (left out when the site has none).
 * null: the site had nothing for that fund just now.
 */
var NAVH_MAX = 12;            // funds in one call
var NAVH_TTL = 6 * 3600;      // seconds a shared copy is kept (the longest CacheService allows)

function getNavHistories_(codes, fresh) {
  var list = [];
  (codes || []).forEach(function (c) {
    c = String(c || '').trim();
    if (/^\d{3,8}$/.test(c) && list.indexOf(c) < 0) list.push(c);
  });
  list = list.slice(0, NAVH_MAX);
  var out = {}, need = [];
  var cache = CacheService.getScriptCache();
  if (!fresh) {
    var hit = {};
    try { hit = cache.getAll(list.map(function (c) { return 'navh_' + c; })) || {}; } catch (e) { hit = {}; }
    list.forEach(function (c) {
      var s = hit['navh_' + c];
      if (s) { try { out[c] = JSON.parse(s); return; } catch (e) { /* download it again */ } }
      need.push(c);
    });
  } else {
    need = list.slice();
  }
  if (!need.length) return out;

  var res = UrlFetchApp.fetchAll(need.map(function (c) {
    return { url: 'https://api.mfapi.in/mf/' + c, muteHttpExceptions: true };
  }));
  var keep = {};
  res.forEach(function (r, i) {
    var c = need[i];
    out[c] = null;
    if (r.getResponseCode() !== 200) return;
    try {
      var doc = JSON.parse(r.getContentText()), rows = doc.data || [];
      var pts = [];
      rows.forEach(function (x) {
        var p = String(x.date).split('-');   // dd-mm-yyyy
        var d = Math.round(Date.UTC(+p[2], +p[1] - 1, +p[0]) / 864e5), v = parseFloat(x.nav);
        if (d > 0 && v > 0) pts.push([d, v]);
      });
      if (!pts.length) return;
      pts.sort(function (a, b) { return a[0] - b[0]; });
      var h = { t0: pts[0][0], dt: [], n: [pts[0][1]] }, prev = pts[0][0];
      for (var k = 1; k < pts.length; k++) {
        if (pts[k][0] === prev) continue;   // the same day twice: the first one stays
        h.dt.push(pts[k][0] - prev);
        h.n.push(pts[k][1]);
        prev = pts[k][0];
      }
      if (doc.meta && doc.meta.scheme_category) h.c = String(doc.meta.scheme_category);   // AMFI's category ("Equity Scheme - Flexi Cap Fund"), for the type filter on Funds
      out[c] = h;
      var s = JSON.stringify(h);
      if (s.length < 95000) keep['navh_' + c] = s;   // CacheService keeps up to 100 KB a fund
    } catch (e) {
      log('NAV history for ' + c + ': ' + e.message);
    }
  });
  try { if (Object.keys(keep).length) cache.putAll(keep, NAVH_TTL); } catch (e) { /* not kept: the next call downloads again */ }
  return out;
}

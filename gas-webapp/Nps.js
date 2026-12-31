/**
 * ============================================================================
 * NPS: the price of every scheme, Tier 1 and Tier 2, from NPS Trust's own list
 * ============================================================================
 *
 * NPS Trust publishes one public list with the latest price (NAV) of every scheme of every pension fund. This script
 * reads it for the family, straight from NPS Trust, and keeps it for 6 hours. An NPS entered by its units (its
 * dynamicFields.schemes: [{ id: 'SM008001', units: 1234.5678 }]) is then valued at the latest price wherever the app uses
 * it, as gold entered by weight is. When the list does not come, the value last saved in the sheet stays.
 *
 * Since April 2026 a scheme can have three prices: through a bank or broker (no word, or POP), direct (DIRECT) and
 * government staff (GS). Each has a code of its own in the list, so units times the price of that code is exact.
 */

var NPS_LIST_URL_ = 'https://npstrust.org.in/nav-report-excel';
var NPS_KEEP_SECONDS_ = 21600;

/** The list as text → { on: '2026-12-30' (the newest price date), list: [[code, pension fund, scheme, price, date], …] } */
function npsParse_(text) {
  var lines = String(text || '').split(/\r?\n/), head = (lines[0] || '').split('\t').map(function (h) { return h.trim().toUpperCase(); });
  var at = { on: head.indexOf('DATE OF NAV'), house: head.indexOf('PFM NAME'), id: head.indexOf('SCHEME ID'), name: head.indexOf('SCHEME NAME'), nav: head.indexOf('NAV VALUE') };
  if (at.on < 0 || at.house < 0 || at.id < 0 || at.name < 0 || at.nav < 0) throw new Error('NPS Trust\'s price list has a new layout');
  var list = [], on = '';
  for (var i = 1; i < lines.length; i++) {
    var c = lines[i].split('\t');
    var id = String(c[at.id] || '').trim(), nav = Number(c[at.nav]), day = String(c[at.on] || '').trim();
    if (!/^SM\d{6}$/.test(id) || !(nav > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    var tidy = function (s) { return String(s || '').replace(/\\[nrt]/g, ' ').replace(/\s+/g, ' ').trim(); };
    list.push([id, tidy(c[at.house]), tidy(c[at.name]), nav, day]);
    if (day > on) on = day;
  }
  if (!list.length) throw new Error('NPS Trust\'s price list is empty');
  return { on: on, list: list };
}

function npsList_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('nps1');
  if (hit) return JSON.parse(hit);
  var res = UrlFetchApp.fetch(NPS_LIST_URL_, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error('NPS Trust answered ' + res.getResponseCode());
  var out = npsParse_(res.getContentText('UTF-8'));
  try { cache.put('nps1', JSON.stringify(out), NPS_KEEP_SECONDS_); } catch (e) { /* too big to keep: read again next time */ }
  return out;
}

/** For the app: every scheme to pick from, with its price and date */
function getNpsSchemes() { return npsList_(); }

/** { SM008001: 55.0825, … } */
function npsPrices_() {
  var p = {};
  npsList_().list.forEach(function (r) { p[r[0]] = r[3]; });
  return p;
}

/** An NPS account's value today: units times price over its schemes; 0 when it has no units, or a price is missing */
function npsLiveValue_(dynamicFields, prices) {
  var rows = dynamicFields && Array.isArray(dynamicFields.schemes) ? dynamicFields.schemes : [], sum = 0;
  for (var i = 0; i < rows.length; i++) {
    var units = Number(rows[i] && rows[i].units), price = prices && prices[rows[i] && rows[i].id];
    if (!(units > 0)) continue;
    if (!(price > 0)) return 0;
    sum += units * price;
  }
  return Math.round(sum * 100) / 100;
}

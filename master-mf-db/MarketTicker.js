/**
 * ============================================================================
 * MARKET TICKER FEED: the prices behind the slim ticker strip at the top of the app
 * ============================================================================
 *
 * A timer runs refreshMarketTicker every 10 minutes. In NSE hours it updates every time; outside them about every
 * 30 minutes (gold, silver and Bitcoin still move). Each update:
 *   1. reads the Indian indexes and Bitcoin from GOOGLEFINANCE formulas kept in the hidden tab _MarketLive
 *      (GOOGLEFINANCE only works as a sheet formula; the formulas are written again each time so Sheets works them out
 *      afresh),
 *   2. reads gold and silver from api.gold-api.com about every 15 minutes: the same source and India premium as the
 *      app's own gold value (gas-webapp Utilities.js getLiveMetalPrices), so the strip and a family's gold agree,
 *   3. writes plain values to the tab Market_Ticker.
 * The app reads Market_Ticker straight from the browser through this sheet's public gviz address (as the landing page
 * reads App_Stats), so no family's own script runs for the ticker.
 *
 * - Index change is Google's own figure (against the previous close). Gold, silver and Bitcoin have none, so theirs is
 *   against the last price seen on the previous India day (blank until the first midnight has passed).
 * - A price that does not come keeps its last good row with its old time; the app leaves out rows that are a day old.
 * - Prices are delayed (Google: up to 20 minutes).
 *
 * One-time set-up: run installMarketTickerTrigger once from the editor. removeMarketTickerTrigger stops it.
 */

var TICKER = {
  live: '_MarketLive',                       // hidden tab: the GOOGLEFINANCE formulas
  out: 'Market_Ticker',                      // public tab: plain values the app reads
  head: ['key', 'name', 'type', 'price', 'changePct', 'asOf'],
  stateKey: 'TICKER_STATE',                  // Script property: previous-day prices for gold, silver and Bitcoin
  idleEveryMs: 28 * 60 * 1000,               // outside NSE hours: about every 30 minutes
  metalsEveryMs: 14 * 60 * 1000,             // gold and silver: about every 15 minutes
  premium: { GOLD: 1.175, SILVER: 1.10 },    // India retail over international spot: keep equal to METAL_PREMIUM_ in gas-webapp
  gramsPerOz: 31.1034768
};

/** What the strip shows, in order. An index lists the Google Finance symbols to try: the first that answers is used. */
var TICKER_ITEMS = [
  { key: 'NIFTY50', type: 'index', tries: [['INDEXNSE:NIFTY_50', 'Nifty 50']] },
  { key: 'SENSEX', type: 'index', tries: [['INDEXBOM:SENSEX', 'Sensex']] },
  { key: 'BANKNIFTY', type: 'index', tries: [['INDEXNSE:NIFTY_BANK', 'Bank Nifty']] },
  { key: 'GOLD', type: 'metal', name: 'Gold 24K' },      // rupees a gram
  { key: 'SILVER', type: 'metal', name: 'Silver' },       // rupees a gram
  { key: 'NEXT50', type: 'index', tries: [['INDEXNSE:NIFTY_NEXT_50', 'Nifty Next 50']] },
  // Google Finance has no Midcap 150 or Midcap 100 index and no smallcap index at all (looked up 28 Dec 2026), so the
  // strip shows Midcap 50 and no smallcap line. To add one later, list its symbols here: the first that answers is used.
  { key: 'MIDCAP', type: 'index', tries: [['INDEXNSE:NIFTY_MIDCAP_50', 'Midcap 50']] },
  { key: 'NIFTY100', type: 'index', tries: [['INDEXNSE:NIFTY_100', 'Nifty 100']] },
  { key: 'NIFTY500', type: 'index', tries: [['INDEXNSE:NIFTY_500', 'Nifty 500']] },
  { key: 'IT', type: 'index', tries: [['INDEXNSE:NIFTY_IT', 'Nifty IT']] },
  { key: 'PHARMA', type: 'index', tries: [['INDEXNSE:NIFTY_PHARMA', 'Nifty Pharma']] },
  { key: 'AUTO', type: 'index', tries: [['INDEXNSE:NIFTY_AUTO', 'Nifty Auto']] },
  { key: 'FINSERV', type: 'index', tries: [['INDEXNSE:NIFTY_FIN_SERVICE', 'Fin Services']] },
  { key: 'FMCG', type: 'index', tries: [['INDEXNSE:NIFTY_FMCG', 'Nifty FMCG']] },
  { key: 'METAL', type: 'index', tries: [['INDEXNSE:NIFTY_METAL', 'Nifty Metal']] },
  { key: 'REALTY', type: 'index', tries: [['INDEXNSE:NIFTY_REALTY', 'Nifty Realty']] },
  { key: 'ENERGY', type: 'index', tries: [['INDEXNSE:NIFTY_ENERGY', 'Nifty Energy']] },
  { key: 'BTC', type: 'crypto', name: 'Bitcoin' }
];
/** Bitcoin in rupees; if Google does not give that pair, Bitcoin in dollars times the dollar rate. */
var TICKER_FX = ['CURRENCY:BTCINR', 'CURRENCY:BTCUSD', 'CURRENCY:USDINR'];

/** The timer calls this. It never throws: a failed update keeps the last good prices, and the app hides old ones. */
function refreshMarketTicker() { return tickerRun_(false); }

/** Run from the editor to update now, whatever the time. */
function refreshMarketTickerNow() { return tickerRun_(true); }

/** Run once from the editor. Replaces any earlier timer for refreshMarketTicker and does the first update. */
function installMarketTickerTrigger() {
  removeMarketTickerTrigger();
  ScriptApp.newTrigger('refreshMarketTicker').timeBased().everyMinutes(10).create();
  var first = refreshMarketTickerNow();
  Logger.log('Timer set: refreshMarketTicker every 10 minutes. First update: ' + first);
  return 'installed. ' + first;
}

/** Stops the timer. The Market_Ticker tab stays as it is; the app hides the strip once the prices are a day old. */
function removeMarketTickerTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'refreshMarketTicker') ScriptApp.deleteTrigger(t);
  });
  return 'removed';
}

function tickerRun_(force) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(500)) return 'skipped: another run is going';
  try {
    var r = tickerRefresh_(force);
    if (r !== 'not due') Logger.log('Market ticker: ' + r);
    return r;
  } catch (e) {
    Logger.log('Market ticker failed: ' + (e && e.message));
    return 'failed: ' + (e && e.message);
  } finally {
    lock.releaseLock();
  }
}

function tickerRefresh_(force) {
  var now = new Date();
  var props = PropertiesService.getScriptProperties();
  var st = tickerState_(props);
  var clock = tickerClock_(now);
  if (!force && !tickerDue_(st, now.getTime(), clock)) return 'not due';
  var ss = SpreadsheetApp.getActiveSpreadsheet();   // this script is bound to the master DB
  var live = tickerReadLive_(ss, (st.n || 0) % 2 === 1);
  var newDay = st.day !== clock.day;
  var metals = (force || newDay || !st.metalsAt || now.getTime() - st.metalsAt >= TICKER.metalsEveryMs) ? tickerMetals_() : null;
  var built = tickerBuild_(live, metals, tickerReadOut_(ss), st, now.getTime(), clock.day);
  tickerWriteOut_(ss, built.rows);
  props.setProperty(TICKER.stateKey, JSON.stringify(built.state));
  return 'updated ' + built.answered + ' of ' + TICKER_ITEMS.length + (built.missing.length ? '; no answer for ' + built.missing.join(', ') : '');
}

/** NSE hours (with a margin either side, so the opening and the final close are caught): every run. Otherwise every half hour. */
function tickerDue_(st, nowMs, clock) {
  var open = clock.dow <= 5 && clock.mins >= 9 * 60 && clock.mins <= 15 * 60 + 50;
  return open || !st.at || nowMs - st.at >= TICKER.idleEveryMs;
}

function tickerClock_(now) {
  var p = Utilities.formatDate(now, 'Asia/Kolkata', 'yyyy-MM-dd|u|H|m').split('|');   // u: 1 = Monday ... 7 = Sunday
  return { day: p[0], dow: Number(p[1]), mins: Number(p[2]) * 60 + Number(p[3]) };
}

function tickerState_(props) {
  var st = null;
  try { st = JSON.parse(props.getProperty(TICKER.stateKey) || 'null'); } catch (e) { st = null; }
  return st && typeof st === 'object' ? st : {};
}

/** A finite number, or null ('' and "Loading..." are null). */
function tickerNum_(v) {
  var n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  return isFinite(n) ? n : null;
}
function tickerRound_(n) { return Math.round(n * 100) / 100; }

function tickerSymbols_() {
  var out = [];
  TICKER_ITEMS.forEach(function (it) { (it.tries || []).forEach(function (t) { if (out.indexOf(t[0]) === -1) out.push(t[0]); }); });
  TICKER_FX.forEach(function (s) { if (out.indexOf(s) === -1) out.push(s); });
  return out;
}

/**
 * Writes the formulas, waits for Google, and returns { symbol: { price, changePct, prevClose } } (null where no answer).
 * flip changes the formula text on every other run: Sheets works a changed formula out again, an unchanged one it may not.
 */
function tickerReadLive_(ss, flip) {
  var syms = tickerSymbols_();
  var sh = ss.getSheetByName(TICKER.live);
  if (!sh) { sh = ss.insertSheet(TICKER.live); sh.hideSheet(); }
  var tail = flip ? '+0' : '*1';
  var rows = syms.map(function (s, i) {
    var a = 'A' + (i + 2);
    if (s.indexOf('CURRENCY:') === 0) return [s, '=IFERROR(GOOGLEFINANCE(' + a + ')' + tail + ',"")', '', ''];
    return [s,
      '=IFERROR(GOOGLEFINANCE(' + a + ',"price")' + tail + ',"")',
      '=IFERROR(GOOGLEFINANCE(' + a + ',"changepct")' + tail + ',"")',
      '=IFERROR(GOOGLEFINANCE(' + a + ',"closeyest")' + tail + ',"")'];
  });
  sh.getRange(1, 1, 1, 4).setValues([['symbol', 'price', 'changePct', 'prevClose']]);
  var rng = sh.getRange(2, 1, rows.length, 4);
  rng.setValues(rows);
  var extra = sh.getLastRow() - (rows.length + 1);
  if (extra > 0) sh.getRange(rows.length + 2, 1, extra, 4).clearContent();
  SpreadsheetApp.flush();

  // GOOGLEFINANCE answers a moment after the formula is written: read, and read again while more answers are arriving
  var vals = [], got = -1, waits = [1500, 2000, 2500];
  for (var w = 0; w < waits.length; w++) {
    Utilities.sleep(waits[w]);
    vals = rng.getValues();
    var n = vals.filter(function (r) { return tickerNum_(r[1]) > 0; }).length;
    if (n === rows.length || (n > 0 && n === got)) break;
    got = n;
  }
  var live = {};
  vals.forEach(function (r) {
    var price = tickerNum_(r[1]);
    live[String(r[0])] = { price: price > 0 ? price : null, changePct: tickerNum_(r[2]), prevClose: tickerNum_(r[3]) };
  });
  return live;
}

/** Gold (24K) and silver (999), rupees per gram at India retail level; 0 when the price did not come. */
function tickerMetals_() {
  function spot(sym) {
    try {
      var r = UrlFetchApp.fetch('https://api.gold-api.com/price/' + sym + '/INR', { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) return 0;
      var j = JSON.parse(r.getContentText());
      return j && j.price > 0 ? j.price / TICKER.gramsPerOz : 0;
    } catch (e) {
      Logger.log('Market ticker: ' + sym + ' price did not come: ' + e.message);
      return 0;
    }
  }
  var gold = spot('XAU'), silver = spot('XAG');
  return {
    GOLD: gold ? Math.round(gold * TICKER.premium.GOLD) : 0,
    SILVER: silver ? Math.round(silver * TICKER.premium.SILVER * 100) / 100 : 0
  };
}

function tickerBtc_(live) {
  var inr = live['CURRENCY:BTCINR'];
  if (inr && inr.price > 0) return Math.round(inr.price);
  var usd = live['CURRENCY:BTCUSD'], fx = live['CURRENCY:USDINR'];
  return usd && fx && usd.price > 0 && fx.price > 0 ? Math.round(usd.price * fx.price) : 0;
}

/** The rows now in Market_Ticker, by key: a price that does not come this time keeps its last good row. */
function tickerReadOut_(ss) {
  var map = {};
  var sh = ss.getSheetByName(TICKER.out);
  if (!sh || sh.getLastRow() < 2) return map;
  sh.getRange(2, 1, sh.getLastRow() - 1, TICKER.head.length).getValues().forEach(function (r) {
    if (r[0] !== '') map[String(r[0])] = r;
  });
  return map;
}

function tickerWriteOut_(ss, rows) {
  var sh = ss.getSheetByName(TICKER.out) || ss.insertSheet(TICKER.out);
  var all = [TICKER.head].concat(rows);
  sh.getRange(1, 1, all.length, TICKER.head.length).setValues(all);
  var extra = sh.getLastRow() - all.length;
  if (extra > 0) sh.getRange(all.length + 1, 1, extra, TICKER.head.length).clearContent();
}

function tickerCopy_(o) {
  var c = {};
  if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (tickerNum_(o[k]) > 0) c[k] = Number(o[k]); });
  return c;
}

/**
 * The rows to write and the state to keep. No sheet or network here, so it can be checked on its own.
 *   live   { symbol: { price, changePct, prevClose } } from tickerReadLive_
 *   metals { GOLD, SILVER } or null when they were not read this time
 *   old    { key: row } from tickerReadOut_
 *   st     the saved state: { n, at, metalsAt, day, last: { key: price }, prev: { key: price } }
 */
function tickerBuild_(live, metals, old, st, nowMs, day) {
  var state = {
    n: (Number(st.n) || 0) + 1, at: nowMs, metalsAt: Number(st.metalsAt) || 0, day: st.day || day,
    last: tickerCopy_(st.last), prev: tickerCopy_(st.prev)
  };
  if (state.day !== day) {
    // a new India day: yesterday's last prices become "previous close". After a gap of more than a day and a half
    // there is no honest previous close, so no change is shown until the next midnight.
    state.prev = st.at && nowMs - Number(st.at) <= 36 * 3600 * 1000 ? tickerCopy_(state.last) : {};
    state.day = day;
  }
  var answered = 0, missing = [];
  var rows = TICKER_ITEMS.map(function (it) {
    var row = null;
    if (it.type === 'index') {
      for (var i = 0; i < it.tries.length && !row; i++) {
        var v = live[it.tries[i][0]];
        if (!v || !(v.price > 0)) continue;
        var cp = v.changePct;
        if (cp === null && v.prevClose > 0) cp = (v.price / v.prevClose - 1) * 100;
        if (cp !== null && Math.abs(cp) > 20) cp = null;   // not a real one-day move for an index
        row = [it.key, it.tries[i][1], it.type, tickerRound_(v.price), cp === null ? '' : tickerRound_(cp), nowMs];
      }
    } else {
      var p = it.key === 'BTC' ? tickerBtc_(live) : (metals ? metals[it.key] : 0);
      if (p > 0) {
        var was = state.prev[it.key];
        var ch = was > 0 ? (p / was - 1) * 100 : null;
        if (ch !== null && Math.abs(ch) > 30) ch = null;
        state.last[it.key] = p;
        row = [it.key, it.name, it.type, p, ch === null ? '' : tickerRound_(ch), nowMs];
      }
    }
    if (row) { answered++; return row; }
    var keep = old[it.key];
    var notRead = it.type === 'metal' && !metals;        // gold and silver are read every 15 minutes, not every run
    if (!notRead) missing.push(it.key);
    if (keep && tickerNum_(keep[3]) > 0) return keep.slice(0, TICKER.head.length);
    return [it.key, it.name || it.tries[0][1], it.type, '', '', ''];
  });
  if (metals && (metals.GOLD > 0 || metals.SILVER > 0)) state.metalsAt = nowMs;
  return { rows: rows, state: state, answered: answered, missing: missing };
}

/**
 * FUND HOLDINGS - monthly job: what every fund holds (stocks, bonds, cash...), its asset split, large / mid / small split
 * and India / abroad split, read from each fund house's SEBI monthly portfolio file.
 *
 * Separate from the daily NAV job and safe to add: this file only adds functions. It reads MF_Data (one read) to match each
 * scheme to the AMFI fund codes of its plans, and never writes to the master DB sheet: the master DB sheet is large (adding a tab
 * to it timed out), so these tabs live in their own Google Sheet, "Capital Friends - Fund Holdings", which setup creates in the
 * master DB's Drive folder (its id is in Script Properties as FH_BOOK_ID):
 *
 *   MF_Holdings_Sources  one row per fund house: Enabled, URL format, scheme codes, disclosure page, last month, status
 *   MF_Breakdown         one row per scheme (latest month): asset split, large / mid / small, India / abroad, fund codes
 *   MF_Holdings          every holding of every scheme (latest 2 months): name, ISIN, industry / rating, asset, weight, market cap,
 *                        and how much of a stock is hedged by short futures (an arbitrage position, not real equity)
 *   MF_MarketCap         AMFI's large / mid / small list by ISIN, refreshed when AMFI posts a new half-year list
 *   MF_Holdings_Log      one line per file or problem
 *
 * How a file is found: the URL format is filled in for the month and each scheme code, e.g.
 *   https://amc.ppfas.com/downloads/portfolio-disclosure/{YYYY}/{CODE}_PPFAS_Monthly_Portfolio_Report_{Month}_{DD}_{YYYY}.xlsx
 *   Placeholders: {YYYY} {YY} {MM} {M} {Month} {MONTH} {month} {Mon} {MON} {mon} {DD} {D} (last day of the month) {CODE}
 *   Codes cell: "PPFCF=Parag Parikh Flexi Cap Fund; PPLF=Parag Parikh Liquid Fund" (the name after = is optional).
 * The disclosure page is only a backup: it finds a new scheme's code, and this month's links when the format stops working.
 * .xlsx is read directly; .xls goes through a temporary Google Sheet (as TrendlyneData.js does); a .zip of files works too.
 *
 * One-time: run fundHoldingsSetup() from the Apps Script editor (creates the holdings sheet with its tabs, adds the fund houses
 * from MF_Data and a daily trigger, then fetches the latest month; the log shows the sheet's link). fundHoldingsRunNow() fetches again.
 * The daily trigger fetches last month's files for every enabled fund house that doesn't have them yet (SEBI's deadline
 * is the 10th) and emails the script owner only when something needs a look.
 */
var FH_CFG = {
  tabs: { src: 'MF_Holdings_Sources', breakdown: 'MF_Breakdown', holdings: 'MF_Holdings', mcap: 'MF_MarketCap', log: 'MF_Holdings_Log' },
  bookName: 'Capital Friends - Fund Holdings',   // the Google Sheet that holds the tabs above
  mfSheet: 'MF_Data',          // in the master DB, read only: A = Fund Code, B = Fund Name, F = Fund House
  hour: 13,                    // daily trigger hour (IST)
  budgetMs: 4 * 60 * 1000,     // no new fund house after 4 minutes (Apps Script stops a run at 6); a follow-up run continues
  keepMonths: 2,               // months of holdings kept per scheme (latest + previous, for "what changed")
  logKeep: 3000,               // log lines kept
  missingMailDay: 15,          // from this day, an enabled fund house still without last month's files is emailed (once a month)
  mcapPage: 'https://www.amfiindia.com/otherdata/categorisation-of-stocks',
  mcapFallback: 'https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx'
};

var FH_HEAD = {
  src: ['Fund House', 'Enabled', 'URL Format', 'Codes', 'Disclosure Page', 'Last Month', 'Status', 'Checked', 'Notes'],
  breakdown: ['Scheme ID', 'Scheme', 'Fund House', 'Fund Codes', 'Month', 'Equity India %', 'Equity Abroad %', 'Arbitrage %',
    'Debt %', 'Money Market %', 'Cash %', 'REIT/InvIT %', 'Gold %', 'Silver %', 'Fund Units %', 'Other %',
    'Large Cap %', 'Mid Cap %', 'Small Cap %', 'Cap Unknown %', 'India %', 'Abroad %', 'Stocks', 'Total %', 'Source', 'Updated'],
  holdings: ['Scheme ID', 'Month', 'Holding', 'ISIN', 'Industry / Rating', 'Asset', 'Weight %', 'Market Cap', 'Hedged %'],
  mcap: ['ISIN', 'Company', 'Market Cap', 'Rank', 'List'],
  log: ['Time', 'Month', 'Fund House', 'Scheme', 'Status', 'HTTP', 'URL', 'Detail']
};

// Rules that work today. A fund house in MF_Data whose name contains the key gets this rule, Enabled, at setup.
var FH_SEED = [
  { key: 'PPFAS',
    format: 'https://amc.ppfas.com/downloads/portfolio-disclosure/{YYYY}/{CODE}_PPFAS_Monthly_Portfolio_Report_{Month}_{DD}_{YYYY}.xlsx',
    codes: 'PPFCF=Parag Parikh Flexi Cap Fund; PPLCF=Parag Parikh Large Cap Fund; PPTSF=Parag Parikh ELSS Tax Saver Fund; ' +
      'PPCHF=Parag Parikh Conservative Hybrid Fund; PPDAAF=Parag Parikh Dynamic Asset Allocation Fund; ' +
      'PPAF=Parag Parikh Arbitrage Fund; PPLF=Parag Parikh Liquid Fund' }
];

// Each fund house's monthly portfolio page, as listed on AMFI's portfolio disclosure page. Key = words in the MF_Data name.
var FH_AMFI_PAGES = [
  ['360 ONE', 'https://www.360.one/asset/mutual-funds/downloads/'],
  ['Abakkus', 'https://www.abakkusmf.com/statutory-disclosures.html'],
  ['Aditya Birla', 'https://mutualfund.adityabirlacapital.com/forms-and-downloads/portfolio'],
  ['AlphaGrep', 'https://www.alphagrepmf.ai/disclosures'],
  ['Angel One', 'https://www.angelonemf.com/downloads'],
  ['Axis', 'https://www.axismf.com/statutory-disclosures'],
  ['Bajaj Finserv', 'https://www.bajajamc.com/downloads?statutory-disclosures='],
  ['Bandhan', 'https://bandhanmutual.com/downloads/disclosures'],
  ['Bank of India', 'https://www.boimf.in/investor-corner#t2'],
  ['Baroda BNP', 'https://www.barodabnpparibasmf.in/downloads/monthly-portfolio-scheme'],
  ['Canara Robeco', 'https://www.canararobeco.com/documents/statutory-disclosures/scheme-dashboard/scheme-monthly-portfolio/'],
  ['Capitalmind', 'https://capitalmindmf.com/statutory-disclosures.html'],
  ['Carnelian', 'https://carnelianmf.com/statutory-disclosures'],
  ['Choice', 'https://choicemf.com/disclosures/monthly-portfolio'],
  ['DSP', 'https://www.dspim.com/about-us/mandatory-disclosure/portfolio-disclosures'],
  ['Edelweiss', 'https://www.edelweissmf.com/statutory#Portfolio-of-Schemes'],
  ['Franklin', 'https://www.franklintempletonindia.com/investor/reports?firstFilter-12'],
  ['Groww', 'https://growwmf.in/statutory-disclosure/portfolio'],
  ['HDFC', 'https://www.hdfcfund.com/statutory-disclosure/portfolio/monthly-portfolio'],
  ['Helios', 'https://www.heliosmf.in/portfolio-disclosure/'],
  ['HSBC', 'https://www.assetmanagement.hsbc.co.in/en/mutual-funds/investor-resources/information-library'],
  ['ICICI', 'https://www.icicipruamc.com/news-and-media/downloads?currentTabFilter=Disclosures&&subCatTabFilter=MonthlyPortfolioDisclosures'],
  ['Invesco', 'https://invescomutualfund.com/literature-and-form?tab=Complete'],
  ['ITI', 'https://www.itiamc.com/statuory-disclosure'],
  ['Jio BlackRock', 'https://www.jioblackrockamc.com/statutory-disclosure/disclosures/monthly-portfolio-disclosure'],
  ['JM Financial', 'https://www.jmfinancialmf.com/downloads/Portfolio-Disclosure'],
  ['Kotak', 'https://www.kotakmf.com/Information/forms-and-downloads'],
  ['LIC', 'https://www.licmf.com/downloads/monthly-portfolio'],
  ['Mahindra Manulife', 'https://www.mahindramanulife.com/downloads#mandatory-disclosures'],
  ['Mirae', 'https://www.miraeassetmf.co.in/downloads/portfolio'],
  ['Monarch', 'https://www.monarchamc.in/forms-downloads/portfolio-holdings/monthly'],
  ['Motilal Oswal', 'https://www.motilaloswalmf.com/downloads/scheme-portfolio-details'],
  ['Navi', 'https://navi.com/mutual-fund/downloads/portfolio'],
  ['Nippon', 'https://mf.nipponindiaim.com/investor-service/downloads/factsheet-portfolio-and-other-disclosures'],
  ['NJ', 'https://downloads.njmutualfund.com/njmf_download.php?nme=127'],
  ['Old Bridge', 'https://oldbridgemf.com/statutory-disclosures.html'],
  ['PGIM', 'https://www.pgimindia.com/mutual-funds/disclosures/Portfolios/Monthly-Portfolio'],
  ['PPFAS', 'https://amc.ppfas.com/downloads/portfolio-disclosure/'],
  ['quant', 'https://quantmutual.com/statutory-disclosures'],
  ['Quantum', 'https://www.quantumamc.com/portfolio/combined/-1/1/0/0'],
  ['Samco', 'https://www.samcomf.com/StatutoryDisclosure'],
  ['SBI', 'https://www.sbimf.com/portfolios'],
  ['Shriram', 'https://www.shriramamc.in/investor-statutory-disclosures'],
  ['Sundaram', 'https://www.sundarammutual.com/Monthly-Fortnightly-Adhoc-Portfolios'],
  ['Tata', 'https://www.tatamutualfund.com/schemes-related'],
  ['Taurus', 'https://taurusmutualfund.com/monthly-portfolio'],
  ['Trust', 'https://www.trustmf.com/disclosures?activeTab=portfolio-disclosures'],
  ['Unifi', 'https://unifimf.com/statutorydocuments/#monthly-portfolio-disclosure'],
  ['Union', 'https://www.unionmf.com/about-us/downloads/monthly-portfolio'],
  ['UTI', 'https://www.utimf.com/downloads/consolidate-all-portfolio-disclosure'],
  ['Wealth Company', 'https://www.wealthcompanyamc.in/literature-forms/portfolio-documents/monthly/'],
  ['WhiteOak', 'https://mf.whiteoakamc.com/regulatory-disclosures/scheme-portfolios'],
  ['Zerodha', 'https://www.zerodhafundhouse.com/resources/disclosures']
];

var FH_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var FH_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
var FH_ASSET_KEY = { 'Equity': 'eqIn', 'Foreign Equity': 'eqAb', 'Debt': 'debt', 'Money Market': 'mm', 'Cash': 'cash',
  'REIT/InvIT': 'reit', 'Gold': 'gold', 'Silver': 'silver', 'Fund Units': 'units', 'Other': 'other' };

/* =============================== run from the editor / triggers =============================== */

/** One-time: adds the tabs and the fund houses, sets the daily trigger, then fetches the latest month. Safe to run again. */
function fundHoldingsSetup() {
  var master = SpreadsheetApp.getActiveSpreadsheet();
  var book = fhBook_(master);
  var tabs = fhTabs_(book);
  var added = fhSyncFundHouses_(tabs.src, fhReadMfData_(master));
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'fundHoldingsDailyCheck') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('fundHoldingsDailyCheck').timeBased().atHour(FH_CFG.hour).everyDays(1).create();
  Logger.log('Fund holdings: sheet ready - ' + book.getUrl() + ' - ' + added.length + ' fund houses added, daily trigger at ' + FH_CFG.hour + ':00 IST. Fetching now...');
  fhRun_({ manual: true });
}

/** Fetches the latest month for every enabled fund house again (no email; see the Log tab and the execution log). */
function fundHoldingsRunNow() { fhRun_({ manual: true }); }

/** Daily trigger. */
function fundHoldingsDailyCheck() { fhRun_({ manual: false }); }

/** One-off trigger made by a run that ran out of time: carries on with the fund houses still waiting. */
function fundHoldingsContinue() { fhRun_({ manual: false }); }

/* =============================== the run =============================== */

function fhRun_(opt) {
  var props = PropertiesService.getScriptProperties();
  var t0 = Date.now(), busy = Number(props.getProperty('FH_RUNNING') || 0);
  if (busy && t0 - busy < 7 * 60 * 1000) { Logger.log('Fund holdings: another run is still going - skipped'); return; }
  props.setProperty('FH_RUNNING', String(t0));
  var ss = SpreadsheetApp.getActiveSpreadsheet();   // the master DB: only MF_Data is read
  var R = { t0: t0, log: [], problems: [], manual: !!opt.manual, ok: 0 };
  var target = fhPrevMonth_(fhMonthOf_(new Date()));
  var book = null, tabs = null, srcs = [], done = { schemes: [], src: [] }, stopped = false;
  try {
    fhDeleteTriggers_('fundHoldingsContinue');
    book = fhBook_(ss);
    tabs = fhTabs_(book);
    var mf = fhReadMfData_(ss);
    var added = fhSyncFundHouses_(tabs.src, mf);
    if (added.length && !added.first) R.problems.push('New fund house in MF_Data, no holdings rule yet: ' + added.join(', ') + ' (MF_Holdings_Sources tab)');
    fhMcapCheck_(tabs.mcap, R, target);
    var mcap = fhMcapMap_(tabs.mcap);
    srcs = fhReadSources_(tabs.src);
    for (var i = 0; i < srcs.length; i++) {
      var s = srcs[i];
      if (!s.enabled || !s.format) continue;
      if (!R.manual && s.lastMonth >= fhKey_(target)) continue;
      if (Date.now() - t0 > FH_CFG.budgetMs) { stopped = true; break; }
      var res = fhFundHouse_(s, target, mf, mcap, R);
      fhCollect_(s, res, done, R);
    }
  } catch (e) {
    R.problems.push('The run stopped: ' + (e && e.message || e));
    fhLog_(R, fhKey_(target), '', '', 'ERROR', '', '', String(e && e.stack || e).slice(0, 500));
  }
  try {
    if (tabs) fhFlush_(tabs, done, R);
  } catch (e2) {
    R.problems.push('Saving failed, nothing was changed for this run: ' + (e2 && e2.message || e2));
    fhLog_(R, fhKey_(target), '', '', 'ERROR', '', '', 'save: ' + String(e2 && e2.stack || e2).slice(0, 500));
  }
  if (stopped) {
    try { ScriptApp.newTrigger('fundHoldingsContinue').timeBased().after(60 * 1000).create(); fhLog_(R, fhKey_(target), '', '', 'INFO', '', '', 'Out of time - continuing in a minute'); }
    catch (e3) { R.problems.push('Could not schedule the follow-up run: ' + e3.message); }
  }
  try { fhMissingCheck_(srcs, target, R); } catch (e4) { Logger.log('missing check: ' + e4.message); }
  try { if (book) fhWriteLog_(book, R.log); } catch (e5) { Logger.log('Fund holdings log not written: ' + e5.message); }
  props.deleteProperty('FH_RUNNING');
  fhMail_(R, target, book || ss);
  Logger.log('Fund holdings: ' + R.ok + ' schemes saved' + (stopped ? ', more in the follow-up run' : '') +
    (R.problems.length ? '. To look at:\n- ' + R.problems.join('\n- ') : '. No problems.'));
}

/** One fund house: last month, or the month before when last month isn't out yet and we don't have that one either. */
function fhFundHouse_(s, target, mf, mcap, R) {
  var months = [target], prev = fhPrevMonth_(target);
  if (R.manual || !s.lastMonth || s.lastMonth < fhKey_(prev)) months.push(prev);
  var res = null;
  for (var i = 0; i < months.length; i++) {
    res = fhTryMonth_(s, months[i], R);
    if (res.status !== 'NOT_PUBLISHED') break;
  }
  res.schemes.forEach(function (sc) { fhFinishScheme_(s, sc, res.month, mf, mcap, R); });
  return res;
}

/** Download and read every scheme file of one fund house for one month. Status: OK, PARTIAL, NOT_PUBLISHED or ERROR. */
function fhTryMonth_(s, m, R) {
  var key = fhKey_(m), out = { status: 'ERROR', month: key, schemes: [], newCodes: [], detail: '' };
  var hasCode = /\{CODE\}/.test(s.format);
  var list = hasCode ? s.codes.slice() : [{ code: '', name: '' }];
  if (!list.length) { out.detail = 'The URL format has {CODE} but the Codes cell is empty'; fhLog_(R, key, s.name, '', 'ERROR', '', s.format, out.detail); return out; }
  var missing = [], errors = 0, probeMissed = false, seen = {};
  for (var i = 0; i < list.length; i++) {
    var k = list[i], url = fhFill_(s.format, m, k.code);
    var got = fhFile_(url, k, s, key, R);
    if (got.missing) {
      if (i === 0) { probeMissed = true; break; }   // the first scheme isn't there: not published yet (or the format changed)
      missing.push(k); continue;
    }
    if (!got.ok) { errors++; continue; }
    seen[k.code] = 1;
    out.schemes = out.schemes.concat(got.schemes);
  }
  // The disclosure page: a new scheme's code, or this month's links when the URL format didn't work.
  if (s.page && (hasCode || probeMissed)) {
    var links = fhPageLinks_(s.page, s.format, m, R, s.name);
    if (probeMissed && links.length) fhLog_(R, key, s.name, '', 'CHECK', '', s.page, 'The URL format gave no file but the page has ' + links.length + ' links for the month - check the URL format');
    links.forEach(function (L) {
      if (seen[L.code]) return;
      var known = fhFindCode_(list, L.code);
      if (!probeMissed && known && missing.indexOf(known) < 0) return;   // already tried (saved, or failed for another reason)
      var got2 = fhFile_(L.url, { code: L.code, name: known ? known.name : L.title }, s, key, R);
      if (!got2.ok) { if (!got2.missing) errors++; return; }
      seen[L.code] = 1;
      out.schemes = out.schemes.concat(got2.schemes);
      if (known) missing.splice(missing.indexOf(known), 1);
      else if (L.code) { out.newCodes.push({ code: L.code, name: L.title }); fhLog_(R, key, s.name, L.code, 'NEW_CODE', '', L.url, 'New scheme added to the Codes cell: ' + (L.title || L.code)); }
    });
  }
  missing.forEach(function (k) { fhLog_(R, key, s.name, k.code, 'MISSING', '', fhFill_(s.format, m, k.code), 'No file for this scheme this month (closed or renamed?)'); });
  if (!out.schemes.length) {
    out.status = probeMissed && !errors ? 'NOT_PUBLISHED' : 'ERROR';
    out.detail = probeMissed ? 'No ' + fhLabel_(m) + ' file yet' : 'No scheme could be read';
    return out;
  }
  out.status = errors || missing.length ? 'PARTIAL' : 'OK';
  out.detail = out.schemes.length + ' schemes' + (missing.length ? ', missing: ' + missing.map(function (k) { return k.code; }).join(' ') : '') + (errors ? ', ' + errors + ' could not be read' : '');
  return out;
}

/** One file: download, then every sheet with a holdings table becomes a scheme (a per-scheme file keeps its first one). */
function fhFile_(url, k, s, key, R) {
  var d = fhDownload_(url);
  if (d.missing) return { missing: true, ok: false };
  if (!d.ok) { fhLog_(R, key, s.name, k.code, 'ERROR', d.http, url, d.detail || 'download failed'); return { ok: false }; }
  try {
    var schemes = [];
    fhBooks_(d.blob, d.kind, d.url, 0).forEach(function (bk) {
      bk.sheets.forEach(function (sh) {
        var p = fhParseSheet_(sh.rows);
        if (!p || !p.rows.length) return;
        schemes.push({ code: k.code || fhCleanCode_(sh.name), codeName: k.name || '', fileName: p.name, url: d.url, rows: p.rows });
      });
    });
    if (k.code && schemes.length > 1) schemes = schemes.slice(0, 1);
    if (!schemes.length) { fhLog_(R, key, s.name, k.code, 'ERROR', d.http, d.url, 'No holdings table found (needs ISIN and "% to net assets" columns)'); return { ok: false }; }
    return { ok: true, schemes: schemes };
  } catch (e) {
    fhLog_(R, key, s.name, k.code, 'ERROR', d.http, d.url, 'Could not read the file: ' + e.message);
    return { ok: false };
  }
}

/** Classify, scale, total and match one scheme. A scheme whose total is far from 100% is not saved (bad = reason). */
function fhFinishScheme_(s, sc, month, mf, mcap, R) {
  var hs = sc.rows;
  hs.forEach(function (h) { h.asset = fhAsset_(h); });
  var sum = 0;
  hs.forEach(function (h) { if (h.asset !== 'Derivative') sum += Math.abs(h.w); });
  if (sum > 0 && sum < 2.5) hs.forEach(function (h) { h.w = h.w * 100; });   // weights given as fractions (0.0812 = 8.12%)
  fhHedge_(hs);
  sc.b = fhBreakdown_(hs, mcap);
  sc.name = sc.codeName || sc.fileName || sc.code;
  sc.house = s.name;
  sc.id = s.name + '|' + (sc.code || sc.name);
  sc.month = month;
  sc.fundCodes = fhMatch_(mf, s.name, sc.name);
  if (sc.b.total < 90 || sc.b.total > 110) {
    sc.bad = 'Weights add up to ' + sc.b.total + '% - not saved (the file layout may be different)';
    fhLog_(R, month, s.name, sc.code || sc.name, 'ERROR', '', sc.url, sc.bad);
    return;
  }
  if (!sc.fundCodes.length) fhLog_(R, month, s.name, sc.code || sc.name, 'NO_MATCH', '', sc.url, 'No MF_Data fund matches "' + sc.name + '" - saved without fund codes; put the AMFI name after = in the Codes cell');
  fhLog_(R, month, s.name, sc.code || sc.name, 'OK', 200, sc.url, sc.name + ': ' + hs.length + ' rows, equity ' + sc.b.eqIn + '% India + ' + sc.b.eqAb + '% abroad, total ' + sc.b.total + '%');
}

/** Holds a fund house's result until fhFlush_ writes everything (the Sources row is updated only after its data is saved). */
function fhCollect_(s, res, done, R) {
  var good = res.schemes.filter(function (sc) { return !sc.bad; });
  var bad = res.schemes.length - good.length;
  good.forEach(function (sc) { done.schemes.push(sc); });
  var codes = null;
  if (res.newCodes.length) codes = s.codesRaw.replace(/[;\s]+$/, '') + (s.codesRaw.trim() ? '; ' : '') + res.newCodes.map(function (c) { return c.code + (c.name ? '=' + c.name : ''); }).join('; ');
  var status;
  if (good.length) status = 'OK ' + fhLabel_(fhParseKey_(res.month)) + ': ' + good.length + ' schemes' + (res.status === 'PARTIAL' || bad ? ' (' + res.detail + (bad ? ', ' + bad + ' not saved' : '') + ')' : '');
  else if (res.status === 'NOT_PUBLISHED') status = 'Waiting: ' + res.detail;
  else status = 'ERROR: ' + (res.detail || 'see the Log tab');
  done.src.push({ row: s.row, src: s, last: good.length ? res.month : null, status: status, codes: codes });
}

/* =============================== saving =============================== */

function fhFlush_(tabs, done, R) {
  if (done.schemes.length) {
    fhSaveHoldings_(tabs.holdings, done.schemes);
    fhSaveBreakdown_(tabs.breakdown, done.schemes);
    R.ok += done.schemes.length;
  }
  var now = new Date();
  done.src.forEach(function (u) {
    if (u.codes !== null) tabs.src.getRange(u.row, 4).setValue(u.codes);
    if (u.last) { tabs.src.getRange(u.row, 6).setValue(u.last); u.src.lastMonth = u.last; }
    tabs.src.getRange(u.row, 7, 1, 2).setValues([[u.status, now]]);
  });
}

function fhSaveHoldings_(sheet, schemes) {
  var head = FH_HEAD.holdings.length, last = sheet.getLastRow();
  var old = last > 1 ? sheet.getRange(2, 1, last - 1, head).getValues() : [];
  var replace = {};
  schemes.forEach(function (sc) { replace[sc.id + '\u0001' + sc.month] = 1; });
  var rows = old.filter(function (r) { return r[0] && !replace[r[0] + '\u0001' + fhMonthStr_(r[1])]; })
    .map(function (r) { r[1] = fhMonthStr_(r[1]); return r; });
  schemes.forEach(function (sc) {
    sc.rows.forEach(function (h) {
      rows.push([sc.id, sc.month, h.name, h.isin, h.ind, h.asset, fhRound_(h.w, 4), h.cap || '', h.hedged ? fhRound_(h.hedged, 4) : '']);
    });
  });
  var months = {};   // keep the latest keepMonths months of each scheme
  rows.forEach(function (r) { var m = months[r[0]] = months[r[0]] || {}; m[r[1]] = 1; });
  var keep = {};
  Object.keys(months).forEach(function (id) {
    Object.keys(months[id]).sort().reverse().slice(0, FH_CFG.keepMonths).forEach(function (mo) { keep[id + '\u0001' + mo] = 1; });
  });
  rows = rows.filter(function (r) { return keep[r[0] + '\u0001' + r[1]]; });
  rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : (b[6] || 0) - (a[6] || 0); });
  fhWriteRows_(sheet, rows, head, last);
}

function fhSaveBreakdown_(sheet, schemes) {
  var head = FH_HEAD.breakdown.length, last = sheet.getLastRow();
  var rows = last > 1 ? sheet.getRange(2, 1, last - 1, head).getValues().filter(function (r) { return r[0]; }) : [];
  var at = {};
  rows.forEach(function (r, i) { r[4] = fhMonthStr_(r[4]); r[3] = String(r[3]); at[r[0]] = i; });
  var now = new Date();
  schemes.forEach(function (sc) {
    var b = sc.b;
    var row = [sc.id, sc.name, sc.house, sc.fundCodes.join(', '), sc.month, b.eqIn, b.eqAb, b.arb, b.debt, b.mm, b.cash, b.reit,
      b.gold, b.silver, b.units, b.other, b.large, b.mid, b.small, b.capNA, b.india, b.abroad, b.stocks, b.total, sc.url, now];
    if (at[sc.id] !== undefined && rows[at[sc.id]][4] > sc.month) return;   // never replace a newer month with an older one
    if (at[sc.id] !== undefined) rows[at[sc.id]] = row; else { at[sc.id] = rows.length; rows.push(row); }
  });
  rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  fhWriteRows_(sheet, rows, head, last);
}

function fhWriteRows_(sheet, rows, width, last) {
  if (last > 1) sheet.getRange(2, 1, last - 1, width).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, width).setValues(rows);
}

function fhLog_(R, month, house, scheme, status, http, url, detail) {
  R.log.push([new Date(), month || '', house || '', scheme || '', status, http || '', url || '', String(detail || '').slice(0, 1000)]);
  if (status === 'ERROR' || status === 'NO_MATCH' || status === 'CHECK') R.problems.push((house ? house + (scheme ? ' / ' + scheme : '') + ': ' : '') + String(detail || status).slice(0, 300));
}

function fhWriteLog_(ss, lines) {
  if (!lines.length) return;
  var sh = ss.getSheetByName(FH_CFG.tabs.log); if (!sh) return;
  var w = FH_HEAD.log.length;
  sh.getRange(sh.getLastRow() + 1, 1, lines.length, w).setValues(lines);
  var n = sh.getLastRow() - 1;
  if (n > FH_CFG.logKeep + 500) sh.deleteRows(2, n - FH_CFG.logKeep);
}

/* =============================== tabs, fund houses, sources =============================== */

/** The holdings sheet: opened by its id (Script Properties FH_BOOK_ID), or created in the master DB's folder the first time. */
function fhBook_(master) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('FH_BOOK_ID');
  if (id) {
    try { return fhRetry_(function () { return SpreadsheetApp.openById(id); }); }
    catch (e) { throw new Error('Could not open the holdings sheet (' + id + '): ' + e.message + '. If it was deleted, remove FH_BOOK_ID in Project Settings > Script Properties and run fundHoldingsSetup again.'); }
  }
  var book = SpreadsheetApp.create(FH_CFG.bookName);
  props.setProperty('FH_BOOK_ID', book.getId());
  try {
    var parents = DriveApp.getFileById(master.getId()).getParents();
    if (parents.hasNext()) DriveApp.getFileById(book.getId()).moveTo(parents.next());
  } catch (e2) { Logger.log('Holdings sheet left in My Drive: ' + e2.message); }
  return book;
}

/** The five tabs of the holdings sheet, created when missing; a tab without its header row gets it. */
function fhTabs_(book) {
  var t = FH_CFG.tabs, out = {}, all = book.getSheets();
  var blank = all.length === 1 && !book.getSheetByName(t.src) && all[0].getLastRow() === 0 ? all[0] : null;   // a new file's empty Sheet1
  [['src', t.src, [6]], ['breakdown', t.breakdown, [4, 5]], ['holdings', t.holdings, [2, 4]], ['mcap', t.mcap, [1]], ['log', t.log, [2]]].forEach(function (x) {
    var sh = book.getSheetByName(x[1]);
    if (!sh && blank && x[0] === 'src') sh = blank.setName(x[1]);
    if (!sh) sh = book.insertSheet(x[1], book.getNumSheets());
    if (sh.getLastRow() === 0) {
      var head = FH_HEAD[x[0]];
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      sh.setFrozenRows(1);
      x[2].forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); });   // months and codes stay text
    }
    out[x[0]] = sh;
  });
  return out;
}

/** Adds a row for every fund house in MF_Data that isn't in the Sources tab yet. Returns the names added (.first = tab was empty). */
function fhSyncFundHouses_(sheet, mf) {
  var last = sheet.getLastRow();
  var have = {};
  if (last > 1) sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { if (r[0]) have[String(r[0]).trim().toLowerCase()] = 1; });
  var add = [], names = [];
  Object.keys(mf.houses).sort().forEach(function (house) {
    if (have[house.toLowerCase()]) return;
    var seed = null;
    FH_SEED.forEach(function (x) { if (fhHasWords_(house, x.key)) seed = x; });
    add.push([house, !!seed, seed ? seed.format : '', seed ? seed.codes : '', fhAmfiPage_(house), '', seed ? 'Ready' : 'Needs a rule', '', '']);
    names.push(house);
  });
  if (add.length) {
    sheet.getRange(last + 1, 1, add.length, FH_HEAD.src.length).setValues(add);
    sheet.getRange(last + 1, 2, add.length, 1).insertCheckboxes();
  }
  names.first = last < 2;
  return names;
}

function fhAmfiPage_(house) {
  var best = null;
  FH_AMFI_PAGES.forEach(function (p) { if (fhHasWords_(house, p[0]) && (!best || p[0].length > best[0].length)) best = p; });
  return best ? best[1] : '';
}

function fhHasWords_(text, words) {
  return new RegExp('(^|[^a-z0-9])' + fhEsc_(words.toLowerCase()) + '($|[^a-z0-9])').test(String(text).toLowerCase());
}

function fhReadSources_(sheet) {
  var last = sheet.getLastRow(), out = [];
  if (last < 2) return out;
  sheet.getRange(2, 1, last - 1, FH_HEAD.src.length).getValues().forEach(function (r, i) {
    if (!r[0]) return;
    var en = r[1] === true || /^(true|yes|y|1|on)$/i.test(String(r[1]).trim());
    var codesRaw = String(r[3] || '');
    out.push({ row: i + 2, name: String(r[0]).trim(), enabled: en, format: String(r[2] || '').trim(), codesRaw: codesRaw,
      codes: fhParseCodes_(codesRaw), page: String(r[4] || '').trim(), lastMonth: fhMonthStr_(r[5]) });
  });
  return out;
}

/** "PPFCF=Parag Parikh Flexi Cap Fund; PPLF" -> [{code:'PPFCF', name:'Parag Parikh Flexi Cap Fund'}, {code:'PPLF', name:''}] */
function fhParseCodes_(raw) {
  return String(raw || '').split(/[;\n]+/).map(function (p) {
    var i = p.indexOf('=');
    return { code: (i < 0 ? p : p.slice(0, i)).trim(), name: i < 0 ? '' : p.slice(i + 1).trim() };
  }).filter(function (c) { return c.code; });
}

function fhFindCode_(list, code) {
  for (var i = 0; i < list.length; i++) if (String(list[i].code).toLowerCase() === String(code).toLowerCase()) return list[i];
  return null;
}

/** MF_Data -> { byHouse: {house lower: [{code, norm}]}, houses: {name: 1} }. SIFs (codes from 900000000) are left out. */
function fhReadMfData_(ss) {
  var out = { byHouse: {}, houses: {} };
  var rows = fhRetry_(function () {
    var sh = ss.getSheetByName(FH_CFG.mfSheet), n = sh ? sh.getLastRow() : 0;
    return n < 2 ? [] : sh.getRange(2, 1, n - 1, 6).getValues();
  });
  rows.forEach(function (r) {
    var code = Number(r[0]), name = String(r[1] || ''), house = String(r[5] || '').trim();
    if (!code || code >= 900000000 || !name || !house) return;
    var k = house.toLowerCase();
    (out.byHouse[k] = out.byHouse[k] || []).push({ code: String(code), norm: fhNorm_(name) });
    out.houses[house] = 1;
  });
  return out;
}

/* =============================== market cap list (AMFI) =============================== */

/** Once a month: if AMFI has posted a newer large / mid / small list, replace MF_MarketCap with it. */
function fhMcapCheck_(sheet, R, target) {
  var props = PropertiesService.getScriptProperties();
  var have = sheet.getLastRow() > 1;
  if (have && !R.manual && props.getProperty('FH_MCAP_CHECKED') === fhKey_(target)) return;
  props.setProperty('FH_MCAP_CHECKED', fhKey_(target));
  var url = fhMcapLatestUrl_();
  if (!url) { if (have) return; url = FH_CFG.mcapFallback; }
  if (have && url === props.getProperty('FH_MCAP_URL')) return;
  var d = fhDownload_(url);
  if (!d.ok) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'Download failed' + (d.detail ? ': ' + d.detail : '')); return; }
  var list = null;
  try {
    fhBooks_(d.blob, d.kind, url, 0).forEach(function (bk) { bk.sheets.forEach(function (sh) { if (!list) list = fhParseMcap_(sh.rows); }); });
  } catch (e) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'Could not read the file: ' + e.message); return; }
  if (!list || list.length < 1000) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'List not recognised (' + (list ? list.length : 0) + ' rows) - kept the old one'); return; }
  var label = fhMcapLabel_(url);
  var rows = list.map(function (x) { return [x.isin, x.name, x.cap, x.rank, label]; });
  var last = sheet.getLastRow();
  fhWriteRows_(sheet, rows, FH_HEAD.mcap.length, last);
  props.setProperty('FH_MCAP_URL', url);
  var n = { Large: 0, Mid: 0, Small: 0 };
  list.forEach(function (x) { n[x.cap]++; });
  fhLog_(R, '', 'AMFI', 'Market cap list', 'OK', 200, url, list.length + ' stocks (' + n.Large + ' large, ' + n.Mid + ' mid, ' + n.Small + ' small), ' + label);
}

/** The newest list's .xlsx link on AMFI's page, by the half-year end in its file name ('' when the page can't be read). */
function fhMcapLatestUrl_() {
  var html = fhGetText_(FH_CFG.mcapPage);
  if (!html) return '';
  var best = '', bestKey = '', first = '';
  fhAnchors_(html, FH_CFG.mcapPage).forEach(function (a) {
    var u = fhDecode_(a.url);
    if (!/\.xlsx(\?|#|$)/i.test(u) || !/market\s*_?capitali[sz]ation|marketcap/i.test(u)) return;
    if (!first) first = a.url;
    var k = fhMcapPeriod_(u);
    if (k > bestKey) { bestKey = k; best = a.url; }
  });
  return best || first;
}

/** 'YYYY-06' / 'YYYY-12' from a list's file name, '' when it has none. */
function fhMcapPeriod_(u) {
  u = fhDecode_(u);
  var m = u.match(/(30|31)[\s_-]*(jun|june|dec|december)[a-z]*[\s_-]*(20\d\d)/i);
  if (m) return m[3] + (/^jun/i.test(m[2]) ? '-06' : '-12');
  m = u.match(/(jan|jul)[a-z]*\s*-\s*(jun|dec)[a-z]*\s*(20\d\d)/i);
  if (m) return m[3] + (/^jun/i.test(m[2]) ? '-06' : '-12');
  return '';
}

function fhMcapLabel_(url) {
  var p = fhMcapPeriod_(url);
  return p ? (p.slice(5) === '06' ? 'Jan-Jun ' : 'Jul-Dec ') + p.slice(0, 4) : fhDecode_(url).replace(/^.*\//, '');
}

/** AMFI's sheet -> [{isin, name, cap: Large|Mid|Small, rank}] or null when the layout isn't recognised. */
function fhParseMcap_(rows) {
  for (var r = 0; r < Math.min(rows.length, 20); r++) {
    var row = rows[r] || [], cI = -1, cC = -1, cN = -1, cR = -1;
    for (var c = 0; c < row.length; c++) {
      var t = fhStr_(row[c]).toLowerCase();
      if (!t) continue;
      if (cI < 0 && /\bisin\b/.test(t)) cI = c;
      else if (cC < 0 && /categori/.test(t)) cC = c;
      else if (cR < 0 && /^(sr|s)\.?\s*no|^rank/.test(t)) cR = c;
      else if (cN < 0 && /company|name/.test(t)) cN = c;
    }
    if (cI < 0 || cC < 0) continue;
    var out = [];
    for (var i = r + 1; i < rows.length; i++) {
      var x = rows[i] || [], isin = fhStr_(x[cI]).toUpperCase().replace(/\s+/g, ''), cat = fhStr_(x[cC]).toLowerCase();
      if (!/^IN[A-Z0-9]{9}\d$/.test(isin)) continue;
      var cap = /large/.test(cat) ? 'Large' : /mid/.test(cat) ? 'Mid' : /small/.test(cat) ? 'Small' : '';
      if (!cap) continue;
      out.push({ isin: isin, name: cN >= 0 ? fhStr_(x[cN]) : '', cap: cap, rank: cR >= 0 ? fhNum_(x[cR]) || '' : '' });
    }
    return out;
  }
  return null;
}

function fhMcapMap_(sheet) {
  var map = {}, last = sheet.getLastRow();
  if (last < 2) return map;
  sheet.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) { if (r[0]) map[String(r[0]).trim()] = r[2]; });
  return map;
}

/* =============================== fetching =============================== */

/** { ok, missing, http, url, blob, kind: 'zip' | 'xls' }. A 404 (or a web page instead of a file) also tries .xls <-> .xlsx. */
function fhDownload_(url) {
  var tries = [url], alt = fhAltExt_(url);
  if (alt) tries.push(alt);
  var last = { ok: false, missing: true, http: '', url: url };
  for (var i = 0; i < tries.length; i++) {
    var res;
    try { res = UrlFetchApp.fetch(tries[i], { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': FH_UA } }); }
    catch (e) { return { ok: false, missing: false, http: '', url: tries[i], detail: 'Fetch failed: ' + e.message }; }
    var code = res.getResponseCode();
    if (code === 200) {
      var blob = res.getBlob(), kind = fhSniff_(blob.getBytes());
      if (kind) return { ok: true, missing: false, http: 200, url: tries[i], blob: blob, kind: kind };
      last = { ok: false, missing: true, http: 200, url: tries[i], detail: 'A web page came back instead of a file' };
      continue;
    }
    if (code === 404 || code === 410 || code === 403) { last = { ok: false, missing: true, http: code, url: tries[i] }; continue; }
    return { ok: false, missing: false, http: code, url: tries[i], detail: 'HTTP ' + code };
  }
  return last;
}

function fhAltExt_(url) {
  var m = String(url).match(/^([^?#]*?)\.(xlsx|xls)([?#].*)?$/i);
  if (!m) return '';
  return m[1] + (m[2].toLowerCase() === 'xlsx' ? '.xls' : '.xlsx') + (m[3] || '');
}

function fhSniff_(b) {
  if (!b || b.length < 4) return '';
  var x = function (i) { return b[i] & 255; };
  if (x(0) === 0x50 && x(1) === 0x4B && x(2) === 3 && x(3) === 4) return 'zip';
  if (x(0) === 0xD0 && x(1) === 0xCF && x(2) === 0x11 && x(3) === 0xE0) return 'xls';
  return '';
}

function fhGetText_(url) {
  try {
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': FH_UA } });
    return res.getResponseCode() === 200 ? res.getContentText() : '';
  } catch (e) { return ''; }
}

/** This month's file links on a fund house's page that fit its URL format: [{url, code, title}]. */
function fhPageLinks_(page, format, m, R, house) {
  var html = fhGetText_(page);
  if (!html) { fhLog_(R, fhKey_(m), house, '', 'INFO', '', page, 'Disclosure page could not be read (only needed for new schemes)'); return []; }
  return fhLinksIn_(html, page, format, m);
}

function fhLinksIn_(html, page, format, m) {
  var re = fhFormatRegex_(format, m), out = [], seen = {};
  fhAnchors_(html, page).forEach(function (a) {
    var plain = a.url.replace(/[?#].*$/, ''), mm = re.exec(fhDecode_(plain)) || re.exec(plain);
    if (!mm) return;
    var code = mm[1] || '', k = code.toLowerCase() + '|' + plain.toLowerCase();
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ url: a.url, code: code, title: (a.title || a.text || '').replace(/\s+/g, ' ').trim() });
  });
  return out;
}

/** The URL format as a regex for one month: {CODE} is captured, {DD} may be any day, the extension may be .xls / .xlsx / .zip. */
function fhFormatRegex_(format, m) {
  var path = String(format).replace(/^https?:\/\/[^\/]+/i, ''), src = '', code = false;
  path.split(/(\{[A-Za-z]+\})/).forEach(function (p) {
    var ph = p.match(/^\{([A-Za-z]+)\}$/);
    if (!ph) { src += fhEsc_(p); return; }
    if (ph[1] === 'CODE') { src += code ? '[A-Za-z0-9_-]+?' : '([A-Za-z0-9][A-Za-z0-9_-]*?)'; code = true; return; }
    if (ph[1] === 'DD' || ph[1] === 'D') { src += '\\d{1,2}'; return; }
    src += fhEsc_(fhFill_(p, m, ''));
  });
  src = src.replace(/\\\.xlsx?$/i, '\\.(?:xlsx|xls|zip)');
  return new RegExp('^https?://[^/]+' + src + '$', 'i');
}

function fhAnchors_(html, base) {
  var out = [], re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi, m;
  while ((m = re.exec(html))) {
    var href = fhAttr_(m[1], 'href');
    if (!href || /^(#|javascript:|mailto:)/i.test(href)) continue;
    out.push({ url: fhAbs_(fhXml_(href).trim(), base), title: fhXml_(fhAttr_(m[1], 'title')), text: fhXml_(m[2].replace(/<[^>]+>/g, ' ')).trim() });
  }
  return out;
}

function fhAbs_(href, base) {
  if (/^https?:\/\//i.test(href)) return href;
  var b = String(base).match(/^(https?:)\/\/([^\/?#]+)([^?#]*)/i);
  if (!b) return href;
  if (href.indexOf('//') === 0) return b[1] + href;
  if (href.charAt(0) === '/') return b[1] + '//' + b[2] + href;
  return b[1] + '//' + b[2] + b[3].replace(/[^\/]*$/, '') + href;
}

/* =============================== reading files =============================== */

/** A downloaded file -> [{file, sheets: [{name, rows}]}]. A zip that isn't a workbook is read as a bundle of workbooks. */
function fhBooks_(blob, kind, name, depth) {
  if (kind === 'xls') return [{ file: name, sheets: fhReadXls_(blob) }];
  var parts = Utilities.unzip(blob.setContentType('application/zip')), files = {};
  parts.forEach(function (p) { files[p.getName()] = p; });
  if (files['xl/workbook.xml']) {
    var read = function (n) { return files[n] ? files[n].getDataAsString('UTF-8') : null; };
    return [{ file: name, sheets: fhXlsxSheets_(read, Object.keys(files)) }];
  }
  var out = [];
  if (depth > 0) return out;
  parts.forEach(function (p) {
    var n = p.getName();
    if (!/\.xlsx?$/i.test(n) || /(^|\/)(__MACOSX|\.)/.test(n)) return;
    var k = fhSniff_(p.getBytes());
    if (k) out = out.concat(fhBooks_(p, k, n, 1));
  });
  return out;
}

/** .xls: open as a temporary Google Sheet, read every tab, delete the copy. */
function fhReadXls_(blob) {
  var file = Drive.Files.insert({ title: '_fund_holdings_temp_' + Date.now(), mimeType: MimeType.GOOGLE_SHEETS }, blob, { convert: true });
  try {
    return SpreadsheetApp.openById(file.id).getSheets().map(function (sh) { return { name: sh.getName(), rows: sh.getDataRange().getValues() }; });
  } finally {
    try { Drive.Files.remove(file.id); } catch (e) { Logger.log('Temporary file not removed: ' + e.message); }
  }
}

/** .xlsx parts (read(path) -> text) -> [{name, rows}] in workbook order. Plain text parsing, no Drive. */
function fhXlsxSheets_(read, names) {
  var shared = fhSharedStrings_(read('xl/sharedStrings.xml') || '');
  var wb = read('xl/workbook.xml') || '', rels = read('xl/_rels/workbook.xml.rels') || '', relMap = {}, sheets = [], m;
  var rre = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/g;
  while ((m = rre.exec(rels))) { var id = fhAttr_(m[1], 'Id'), tg = fhAttr_(m[1], 'Target'); if (id && tg) relMap[id] = tg; }
  var sre = /<(?:\w+:)?sheet\b([^>]*?)\/?>/g;
  while ((m = sre.exec(wb))) {
    var rid = fhAttr_(m[1], 'r:id');
    if (!rid) { var mm = m[1].match(/\s[\w.-]+:id\s*=\s*["']([^"']+)["']/); rid = mm ? mm[1] : ''; }
    var t = relMap[rid];
    if (!t) continue;
    sheets.push({ name: fhXml_(fhAttr_(m[1], 'name')), path: t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '') });
  }
  if (!sheets.length) {
    names.filter(function (n) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(n); }).sort().forEach(function (p) { sheets.push({ name: p.replace(/^.*\/|\.xml$/g, ''), path: p }); });
  }
  return sheets.map(function (s) { var x = read(s.path); return { name: s.name, rows: x ? fhSheetRows_(x, shared) : [] }; });
}

function fhSharedStrings_(xml) {
  var out = [], re = /<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g, m;
  while ((m = re.exec(xml))) out.push(fhTexts_((m[1] || '').replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
  return out;
}

function fhTexts_(xml) {
  var s = '', re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g, m;
  while ((m = re.exec(xml))) s += m[1] || '';
  return fhXml_(s);
}

/** One worksheet's XML -> rows of cell values (strings, numbers, booleans; '' for empty). */
function fhSheetRows_(xml, shared) {
  var rows = [], rre = /<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, m;
  while ((m = rre.exec(xml))) {
    var cells = [], cre = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, c, col = 0;
    while ((c = cre.exec(m[1] || ''))) {
      var ref = fhAttr_(c[1], 'r'), t = fhAttr_(c[1], 't'), body = c[2] || '';
      if (ref) col = fhColIdx_(ref);
      var vm = body.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/), v = '';
      if (t === 's') v = vm ? (shared[Number(vm[1])] || '') : '';
      else if (t === 'inlineStr') v = fhTexts_(body);
      else if (t === 'str' || t === 'e') v = vm ? fhXml_(vm[1]) : '';
      else if (t === 'b') v = vm ? vm[1] === '1' : '';
      else if (vm) { var num = Number(vm[1]); v = vm[1] !== '' && isFinite(num) ? num : fhXml_(vm[1]); }
      cells[col] = v;
      col++;
    }
    for (var i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
    rows.push(cells);
  }
  return rows;
}

function fhColIdx_(ref) {
  var s = String(ref).toUpperCase().replace(/[^A-Z]/g, ''), n = 0;
  for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
  return n - 1;
}

/* =============================== the holdings table =============================== */

/** Rows of one sheet -> { name: scheme name from the top rows, rows: [{name, isin, ind, qty, w, head}] } or null.
 *  A "Derivatives" table below the Grand Total (as PPFAS gives its futures) is read too: its short futures are the hedge. */
function fhParseSheet_(rows) {
  var H = fhHeader_(rows);
  if (!H) return null;
  var out = [], major = '', minor = '', mode = 'main', D = null;
  for (var r = H.r + 1; r < rows.length; r++) {
    var row = rows[r] || [], first = '';
    for (var c = 0; c < row.length && !first; c++) if (typeof row[c] === 'string' && row[c].trim()) first = row[c].replace(/\s+/g, ' ').trim();
    if (mode === 'after') { D = fhDerivHeader_(row); if (D) { mode = 'deriv'; minor = ''; } continue; }
    if (mode === 'deriv') {
      if (/^total\b/i.test(first) || /^(#|\$|~|\^|notes?\b|\d+\.\s)/i.test(first)) break;
      var dn = fhStr_(row[D.name]) || first, dw = fhNum_(row[D.w]);
      if (/\btotal\b/i.test(first)) continue;
      if (dw === null) { if (dn) minor = dn; continue; }   // "Index / Stock Futures", "Index / Stock Options"
      if (/\b(futures?|options?|swaps?)\b/i.test(dn)) out.push({ name: dn, isin: '', ind: '', qty: D.qty >= 0 ? fhNum_(row[D.qty]) : null, w: dw, head: ('derivatives | ' + minor).toLowerCase() });
      continue;
    }
    var name = H.name >= 0 ? fhStr_(row[H.name]) : '';
    var isin = fhStr_(row[H.isin]).toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) isin = '';
    var w = fhNum_(row[H.w]);
    if (!name && !first && w === null) continue;
    if (/^grand\s*total/i.test(name) || /^grand\s*total/i.test(first)) { mode = 'after'; continue; }
    if (!isin && (/\btotal\b/i.test(name) || /^(sub\s*)?total\b/i.test(first))) continue;
    if (!isin && w === null) {   // a section heading
      var hd = name || first;
      if (fhIsMajor_(hd)) { major = hd; minor = ''; } else minor = hd;
      continue;
    }
    if (w === null) continue;
    if (!name) name = first;
    if (!name && !isin) continue;
    out.push({ name: name, isin: isin, ind: H.ind >= 0 ? fhStr_(row[H.ind]) : '', qty: H.qty >= 0 ? fhNum_(row[H.qty]) : null, w: w,
      head: (major + ' | ' + minor).toLowerCase() });
  }
  return { name: fhTitle_(rows, H.r), rows: out };
}

/** The header row: needs an ISIN column and a "% to net assets" (or NAV / AUM) column. */
function fhHeader_(rows) {
  for (var r = 0; r < Math.min(rows.length, 60); r++) {
    var row = rows[r] || [], H = { r: r, isin: -1, w: -1, name: -1, ind: -1, qty: -1 };
    for (var c = 0; c < row.length; c++) {
      var t = typeof row[c] === 'string' ? row[c].replace(/\s+/g, ' ').trim() : '';
      if (!t) continue;
      if (H.isin < 0 && /\bisin\b/i.test(t)) H.isin = c;
      else if (H.w < 0 && /%|percent/i.test(t) && /net\s*assets?|\bnav\b|\baum\b|to\s*net|of\s*net/i.test(t)) H.w = c;
      else if (H.ind < 0 && /industry|rating|sector/i.test(t)) H.ind = c;
      else if (H.qty < 0 && /quantity|\bqty\b|no\.?\s*of\s*(shares|units)/i.test(t)) H.qty = c;
      else if (H.name < 0 && /name|instrument|security|issuer|company|scrip/i.test(t) && !/value|yield|ytm|ytc/i.test(t)) H.name = c;
    }
    if (H.isin >= 0 && H.w >= 0) {
      if (H.name < 0) H.name = H.isin > 0 ? H.isin - 1 : -1;
      return H;
    }
  }
  return null;
}

/** The header of a derivatives table below the Grand Total: an instrument name column and a % column, no ISIN needed. */
function fhDerivHeader_(row) {
  var D = { name: -1, w: -1, qty: -1 };
  for (var c = 0; c < (row || []).length; c++) {
    var t = typeof row[c] === 'string' ? row[c].replace(/\s+/g, ' ').trim() : '';
    if (!t) continue;
    if (D.w < 0 && /%|percent/i.test(t) && /net\s*assets?|\bnav\b|\baum\b|to\s*net|of\s*net/i.test(t)) D.w = c;
    else if (D.qty < 0 && /quantity|\bqty\b/i.test(t)) D.qty = c;
    else if (D.name < 0 && /name|instrument/i.test(t) && !/value|yield/i.test(t)) D.name = c;
  }
  return D.w >= 0 && D.name >= 0 ? D : null;
}

function fhIsMajor_(t) {
  var s = String(t).trim();
  if (/^\(?[a-h]\)|^\(?[a-h]\.\s|^\((i|ii|iii|iv|v|vi)\)/.test(s)) return false;   // (a) Listed..., (b) Unlisted...: a sub-heading
  s = s.replace(/^\s*([ivx]+|\d+|[a-z])[\.\)]\s*/i, '');
  return /^(equity|debt|money\s*market|derivative|others?\b|units|mutual\s*fund|investment|reits?\b|invits?\b|real\s*estate|infrastructure\s*investment|treasury|government|central\s*government|state\s*government|fixed\s*deposit|deposits?\b|cash|gold|silver|exchange\s*traded|foreign|overseas|international|preference|warrants?|treps|tri-?\s?party|reverse\s*repo|net\s*(current|receivable)|bonds?\b|debentures?|commercial\s*paper|certificate|securiti[sz]ed|alternative\s*investment|short\s*term\s*deposit)/i.test(s);
}

/** The scheme's name from the rows above the table ('' when there's none). */
function fhTitle_(rows, h) {
  for (var r = 0; r < Math.min(h, 15); r++) {
    var row = rows[r] || [];
    for (var c = 0; c < row.length; c++) {
      var t = typeof row[c] === 'string' ? row[c].replace(/\s+/g, ' ').trim() : '';
      if (!t || t.length > 300) continue;
      var p = t.match(/portfolio\s+(?:statement\s+)?(?:of|for)\s+(.+?)\s+(?:as\s+(?:on|at)|for\s+the\s+(?:month|period))/i);
      if (p) t = p[1];
      else if (/as\s+(on|at)\b|^(monthly\s+)?portfolio|asset\s+management|\btrustee|^name\s+of\s+the\s+mutual\s+fund/i.test(t)) continue;
      t = t.replace(/^(name\s*of\s*(the\s*)?scheme|scheme\s*name)\s*[:\-]?\s*/i, '').replace(/\s*\(.*$/, '').replace(/\s*[-\u2013:,]\s*an?\s+open[\s-]*ended.*$/i, '').trim();
      if (!/fund|scheme|etf|fof\b|plan\b/i.test(t) || /mutual\s*fund$/i.test(t)) continue;
      if (t === t.toUpperCase()) t = t.toLowerCase().replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); }).replace(/\b(Elss|Etf|Fof|Psu|Bse|Nse|Us|Esg|Mnc|Nasdaq|Sbi|Hdfc|Icici|Uti|Dsp|Lic|Ppfas)\b/g, function (x) { return x.toUpperCase(); });
      return t;
    }
  }
  return '';
}

/** What a holding is: Equity, Foreign Equity, Debt, Money Market, Cash, REIT/InvIT, Gold, Silver, Fund Units, Derivative, Other. */
function fhAsset_(h) {
  var n = String(h.name || '').toLowerCase(), hd = String(h.head || '').toLowerCase(), i = String(h.isin || '').toUpperCase();
  var ty = i.slice(7, 9), all = n + ' | ' + hd, foreign = !!i && !/^IN/.test(i);
  if ((/derivative|\bfutures?\b|\boptions?\b|\bswaps?\b/.test(hd) || /\bfutures?\b|\bfut\b|\bswaps?\b|\b(call|put)\s+options?\b/.test(n)) &&
      !/margin|\bcash\b|treps|repo|receivable|payable/.test(n)) return 'Derivative';
  if (/^IN[0-8]/.test(i)) return /t-?\s?bills?\b|treasury|\bdtb\b|\btb\b|cash\s*management/.test(all) ? 'Money Market' : 'Debt';   // government
  if (/^IN[E9]/.test(i) && ty === '01') return 'Equity';                       // Indian shares (IN9 = partly paid)
  if (/^INE/.test(i) && (ty === '25' || ty === '23')) return 'REIT/InvIT';
  if (/^INE/.test(i) && (ty === '14' || ty === '16')) return 'Money Market';   // commercial paper, certificate of deposit
  if (/\breits?\b|\binvits?\b|real\s*estate\s*investment|infrastructure\s*investment\s*trust/.test(all)) return 'REIT/InvIT';
  if (/^INF/.test(i) || /mutual\s*fund|units\s*of|exchange\s*traded|\betfs?\b|fund\s*of\s*funds?|\bfofs?\b|overseas\s*fund|ucits/.test(hd) ||
      (foreign && /\betfs?\b|ucits|\bfund\b/.test(n))) {
    if (/\bgold\b/.test(n)) return 'Gold';
    if (/\bsilver\b/.test(n)) return 'Silver';
    return foreign ? 'Foreign Equity' : 'Fund Units';
  }
  if (!/^INE/.test(i) && !foreign) {
    if (/\btreps\b|tri-?\s?party|reverse\s*repo|\brepo\b|\bcblo\b|net\s*current|receivable|payable|\bcash\b|margin|call\s*money|collateral|clearing\s*corporation/.test(all)) return 'Cash';
    if (/fixed\s*deposit|term\s*deposit|\bfds?\b|deposits?\s*(with|placed)/.test(all)) return 'Cash';
  }
  if (/\bgold\b/.test(n) && !/equity|share/.test(hd)) return 'Gold';
  if (/\bsilver\b/.test(n) && !/equity|share/.test(hd)) return 'Silver';
  if (/certificate\s*of\s*deposit|commercial\s*paper|money\s*market|t-?\s?bills?\b|treasury\s*bill|re-?discount/.test(all)) return 'Money Market';
  if (/debt|\bbonds?\b|debentures?|\bncds?\b|non[\s-]*convertible|government\s*securit|\bg-?secs?\b|state\s*development|\bsdls?\b|securiti[sz]ed|pass\s*through|\bptcs?\b|zero\s*coupon|perpetual/.test(all)) return 'Debt';
  if (foreign || /foreign|overseas|international|\badrs?\b|\bgdrs?\b/.test(hd)) return 'Foreign Equity';
  if (/equity|\bshares?\b|\bstocks?\b|listed|awaiting\s*listing|preference|warrants?|\brights\b/.test(all) || /^INE/.test(i)) return 'Equity';
  return 'Other';
}

/** How much of each Indian stock is hedged by short futures (h.hedged, % of the fund): that part is an arbitrage position.
 *  A future is matched to its stock by name; a short future that matches none (an index future, a name written differently)
 *  hedges the remaining Indian stocks in proportion. With no futures in the file, stocks under an "Arbitrage" heading are hedged. */
function fhHedge_(hs) {
  var eq = hs.filter(function (h) { return h.asset === 'Equity'; });
  var shorts = hs.filter(function (h) { return h.asset === 'Derivative' && (h.w < 0 || (h.qty !== null && h.qty < 0)); });
  var arbHead = function (h) { return /arbitrage|hedged/.test(h.head || ''); }, pool = 0, free = 0;
  eq.forEach(function (h) { h.hedged = 0; h.key = fhCoKey_(h.name); });
  shorts.forEach(function (f) {
    var amt = Math.abs(f.w), k = fhCoKey_(fhFutBase_(f.name));
    var c = k ? eq.filter(function (h) { return h.key === k; }) : [];
    if (!c.length && k) {   // "RELIANCE INDUSTRIES LTD-NOV2026": the longest stock name the future's name starts with
      var best = 0;
      eq.forEach(function (h) { if (h.key && k.indexOf(h.key) === 0 && h.key.length > best) best = h.key.length; });
      if (best > 3) c = eq.filter(function (h) { return h.key.length === best && k.indexOf(h.key) === 0; });
    }
    c.sort(function (a, b) { return (arbHead(b) ? 1 : 0) - (arbHead(a) ? 1 : 0); });
    c.forEach(function (h) { var x = Math.min(amt, h.w - h.hedged); if (x > 0) { h.hedged += x; amt -= x; } });
    pool += amt;
  });
  if (!shorts.length) eq.forEach(function (h) { if (arbHead(h) && h.w > 0) h.hedged = h.w; });
  eq.forEach(function (h) { free += Math.max(h.w - h.hedged, 0); });
  if (pool > 0 && free > 0) { var k2 = Math.min(1, pool / free); eq.forEach(function (h) { h.hedged += Math.max(h.w - h.hedged, 0) * k2; }); }
  eq.forEach(function (h) { delete h.key; });
}

/** "Reliance Industries Limited November 2026 Future" -> "Reliance Industries Limited" */
function fhFutBase_(n) {
  return String(n || '').replace(/\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s'-]*\d{2,4}\b.*$/i, '').replace(/\b(fut|futures?|options?)\b.*$/i, '');
}

/** A company name without Limited / Ltd / The / punctuation, for matching a future to its stock. */
function fhCoKey_(n) {
  return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(limited|ltd|the|company|co|corporation|corp|inc)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, '');
}

/** % split of one scheme. Hedged stock (fhHedge_) counts as Arbitrage, not Equity, and is left out of large / mid / small.
 *  Large / mid / small also count REITs / InvITs, as AMFI's list and the factsheets do. */
function fhBreakdown_(hs, mcap) {
  var b = { eqIn: 0, eqAb: 0, arb: 0, debt: 0, mm: 0, cash: 0, reit: 0, gold: 0, silver: 0, units: 0, other: 0,
    large: 0, mid: 0, small: 0, capNA: 0, india: 0, abroad: 0, total: 0, stocks: 0 };
  hs.forEach(function (h) {
    if (h.asset === 'Derivative') return;
    var net = h.w - (h.hedged || 0);
    if (h.asset === 'Equity') { b.eqIn += net; b.arb += h.hedged || 0; } else b[FH_ASSET_KEY[h.asset] || 'other'] += h.w;
    b.total += h.w;
    if ((h.asset === 'Equity' && net > 0.0001) || h.asset === 'Foreign Equity') b.stocks++;
    if (h.asset === 'Equity' || h.asset === 'REIT/InvIT') {
      var cap = mcap[h.isin] || '', v = h.asset === 'Equity' ? net : h.w;
      if (cap) h.cap = cap;
      if (cap === 'Large') b.large += v; else if (cap === 'Mid') b.mid += v; else if (cap === 'Small') b.small += v;
      else if (h.asset === 'Equity') b.capNA += v;
    }
    if (h.isin && !/^IN/.test(h.isin)) b.abroad += h.w;
  });
  b.india = b.total - b.abroad;
  Object.keys(b).forEach(function (k) { if (k !== 'stocks') b[k] = fhRound_(b[k], 2); });
  return b;
}

/* =============================== matching to MF_Data =============================== */

/** A scheme name without plan / option words, spaces or punctuation: "Parag Parikh Flexi Cap Fund - Direct Plan - Growth" -> "paragparikhflexicap" */
function fhNorm_(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ')
    .replace(/income\s+distribution\s+cum\s+capital\s+withdrawal/g, ' ').replace(/non[\s-]*cumulative/g, ' ')
    .replace(/\b(direct|regular|plan|option|options|growth|idcw|dividend|div|payout|pay\s*out|reinvestment|re-investment|reinvest|transfer|sweep|bonus|daily|weekly|fortnightly|monthly|quarterly|half\s*yearly|yearly|annual|cumulative|institutional|retail|super|the|fund|scheme|mutual|of|and)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/** AMFI fund codes (all plans / options) of one scheme of one fund house. */
function fhMatch_(mf, house, name) {
  var list = mf.byHouse[String(house).toLowerCase()] || [], key = fhNorm_(name);
  if (!key) return [];
  var exact = list.filter(function (x) { return x.norm === key; });
  if (exact.length) return exact.map(function (x) { return x.code; });
  var groups = {};
  list.forEach(function (x) {
    if (x.norm && (x.norm.indexOf(key) === 0 || key.indexOf(x.norm) === 0)) (groups[x.norm] = groups[x.norm] || []).push(x.code);
  });
  var ks = Object.keys(groups);
  return ks.length === 1 ? groups[ks[0]] : [];
}

/* =============================== email =============================== */

function fhMissingCheck_(srcs, target, R) {
  var day = Number(Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd')), key = fhKey_(target);
  if (day < FH_CFG.missingMailDay) return;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('FH_MISSING_MAILED') === key) return;
  var late = srcs.filter(function (s) { return s.enabled && s.format && !(s.lastMonth >= key); }).map(function (s) { return s.name; });
  if (!late.length) return;
  R.problems.push('Still no ' + fhLabel_(target) + ' holdings file (late, or the URL format changed): ' + late.join(', '));
  props.setProperty('FH_MISSING_MAILED', key);
}

/** At most one email a day, only when something needs a look, never for a manual run. Same MailApp call as FundRule.js. */
function fhMail_(R, target, ss) {
  if (!R.problems.length || R.manual) return;
  var props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  if (props.getProperty('FH_MAIL_DAY') === today) return;
  try {
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(),
      subject: '⚠️ Fund holdings: ' + R.problems.length + ' to look at (' + fhLabel_(target) + ')',
      body: 'The monthly fund holdings job needs a look:\n\n- ' + R.problems.slice(0, 40).join('\n- ') +
        (R.problems.length > 40 ? '\n- ... and ' + (R.problems.length - 40) + ' more' : '') +
        '\n\nDetails: the MF_Holdings_Log tab. Rules (URL format, codes): the MF_Holdings_Sources tab.\n' + ss.getUrl()
    });
    props.setProperty('FH_MAIL_DAY', today);
  } catch (e) { Logger.log('Fund holdings email not sent: ' + e.message); }
}

/* =============================== small helpers =============================== */

function fhFill_(fmt, m, code) {
  var name = FH_MONTHS[m.m - 1], dd = new Date(m.y, m.m, 0).getDate();
  var map = { YYYY: String(m.y), YY: String(m.y).slice(2), MM: ('0' + m.m).slice(-2), M: String(m.m), Month: name, MONTH: name.toUpperCase(),
    month: name.toLowerCase(), Mon: name.slice(0, 3), MON: name.slice(0, 3).toUpperCase(), mon: name.slice(0, 3).toLowerCase(),
    DD: ('0' + dd).slice(-2), D: String(dd), CODE: code || '' };
  return String(fmt).replace(/\{([A-Za-z]+)\}/g, function (all, k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : all; });
}

function fhMonthOf_(d) { var s = Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM'); return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) }; }
function fhPrevMonth_(m) { return m.m === 1 ? { y: m.y - 1, m: 12 } : { y: m.y, m: m.m - 1 }; }
function fhKey_(m) { return m.y + '-' + ('0' + m.m).slice(-2); }
function fhParseKey_(k) { return { y: Number(String(k).slice(0, 4)), m: Number(String(k).slice(5, 7)) }; }
function fhLabel_(m) { return FH_MONTHS[m.m - 1].slice(0, 3) + ' ' + m.y; }
function fhMonthStr_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2);
  var s = String(v || '').trim();
  return /^\d{4}-\d{2}$/.test(s) ? s : '';
}
function fhStr_(v) { return v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function fhNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  var s = v.replace(/[,\s$^#*~@\u20b9]/g, '').replace(/%$/, '');
  var neg = /^\(.*\)$/.test(s);
  if (neg) s = s.slice(1, -1);
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  var n = parseFloat(s);
  return neg ? -n : n;
}
function fhRound_(v, d) { var f = Math.pow(10, d); return Math.round((Number(v) || 0) * f) / f; }
function fhEsc_(s) { return String(s).replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }
function fhAttr_(attrs, name) {
  var m = String(attrs).match(new RegExp('(?:^|\\s)' + fhEsc_(name) + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i'));
  return m ? (m[1] !== undefined ? m[1] : m[2]) : '';
}
function fhXml_(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, function (all, e) {
    var l = e.toLowerCase();
    if (l === 'amp') return '&'; if (l === 'lt') return '<'; if (l === 'gt') return '>'; if (l === 'quot') return '"'; if (l === 'apos') return "'"; if (l === 'nbsp') return ' ';
    var n = l.charAt(1) === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
    return isNaN(n) ? all : String.fromCharCode(n);
  }).replace(/_x([0-9A-Fa-f]{4})_/g, function (all, h) { return String.fromCharCode(parseInt(h, 16)); });
}
function fhDecode_(u) { try { return decodeURI(u); } catch (e) { return u; } }
function fhCleanCode_(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
/** Runs fn, trying again twice (after 5 s, then 10 s) when Google says the spreadsheet service timed out or is busy. */
function fhRetry_(fn) {
  for (var i = 0; ; i++) {
    try { return fn(); } catch (e) {
      if (i >= 2 || !/timed out|service error|try again|internal error|unavailable/i.test(e && e.message || '')) throw e;
      Utilities.sleep(5000 * (i + 1));
    }
  }
}

function fhDeleteTriggers_(handler) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === handler) ScriptApp.deleteTrigger(t); });
}

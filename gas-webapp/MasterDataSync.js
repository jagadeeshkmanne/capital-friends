/**
 * ============================================================================
 * MASTER DATA SYNC - Copy & Refresh Reference Data from Master DB
 * ============================================================================
 *
 * The master database (owned by the developer) contains public market data:
 * - MF_Data: ~8,500+ mutual fund NAVs, names, categories
 * - MF_ATH: All-Time High NAV tracking for mutual funds
 * - Stock_Data: ~5,292 NSE stocks
 *
 * IMPORTANT: Master DB must be shared as "Anyone with the link can view"
 * so that any authenticated user can read it via SpreadsheetApp.openById().
 *
 * Data flow:
 * 1. Master DB is updated daily by scheduled triggers (mfapi.in, NSE data)
 * 2. User's sheet gets a SNAPSHOT during signup (createAllSheets)
 * 3. On each app load (loadAllData), we check freshness and auto-refresh
 * 4. Users can also manually trigger a refresh
 *
 * ============================================================================
 */

// ============================================================================
// FRESHNESS CHECK
// ============================================================================

/**
 * Check if master data needs refreshing (older than 24 hours).
 * Uses the Settings sheet to track last sync timestamp.
 * @returns {boolean} true if data is stale and needs refresh
 */
function isMasterDataStale() {
  try {
    var sheet = getSheet(CONFIG.settingsSheet);
    if (!sheet) return true;

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return true;

    var data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === 'masterDataLastSync') {
        var lastSync = new Date(data[i][1]);
        var hoursSince = (Date.now() - lastSync.getTime()) / (1000 * 60 * 60);
        return hoursSince > 24;
      }
    }

    return true; // No sync timestamp found — needs refresh
  } catch (e) {
    log('Error checking data freshness: ' + e.message);
    return true;
  }
}

/**
 * Update the last sync timestamp in Settings sheet.
 */
function updateSyncTimestamp() {
  try {
    var sheet = getSheet(CONFIG.settingsSheet);
    if (!sheet) return;

    var lastRow = sheet.getLastRow();
    var found = false;

    if (lastRow >= 2) {
      var data = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < data.length; i++) {
        if (data[i][0] === 'masterDataLastSync') {
          sheet.getRange(i + 2, 2).setValue(new Date().toISOString());
          found = true;
          break;
        }
      }
    }

    if (!found) {
      var newRow = Math.max(lastRow + 1, 2);
      sheet.getRange(newRow, 1, 1, 2).setValues([['masterDataLastSync', new Date().toISOString()]]);
    }
  } catch (e) {
    log('Error updating sync timestamp: ' + e.message);
  }
}

// ============================================================================
// OPEN MASTER DB (read-only)
// ============================================================================

/**
 * Open the master database spreadsheet (read-only).
 * Master DB must be shared as "Anyone with the link can view".
 * @returns {Spreadsheet} The master DB spreadsheet
 */
function openMasterDB() {
  return SpreadsheetApp.openById(CONFIG.masterDbId);
}

// ============================================================================
// COPY FUNCTIONS (called during sheet setup)
// ============================================================================

/**
 * Copy mutual fund data from master DB to user's MutualFundData sheet.
 * @param {Sheet} targetSheet - The user's MutualFundData sheet
 */
function copyMFDataFromMasterDB(targetSheet) {
  log('Copying MF data from master DB...');

  // Read from the public master DB (no spreadsheets scope / Sheets API quota needed)
  var data = masterRows_(CONFIG.masterMFDataSheet, 8); // Max 8 columns (A-H)
  if (!data.length) { log('Master DB MF_Data is empty'); return 0; }
  var lastCol = data[0].length;

  // Write to user's sheet (starting at row 2, after headers)
  if (data.length > 0) {
    ensureRows_(targetSheet, data.length + 1);
    targetSheet.getRange(2, 1, data.length, lastCol).setValues(data);
  }

  log('Copied ' + data.length + ' MF records from master DB');
  return data.length;
}

/**
 * Copy ATH data from master DB to user's MF_ATH_Data sheet.
 * @param {Sheet} targetSheet - The user's MF_ATH_Data sheet
 */
function copyATHDataFromMasterDB(targetSheet) {
  log('Copying ATH data from master DB...');

  // Columns A-G (F and G are formula results in the master DB; we get their values)
  var data = masterRows_(CONFIG.masterATHSheet, 7);
  if (!data.length) { log('Master DB MF_ATH is empty'); return 0; }

  // Write to user's sheet (all 7 columns as plain values)
  if (data.length > 0) {
    ensureRows_(targetSheet, data.length + 1);
    targetSheet.getRange(2, 1, data.length, data[0].length).setValues(data);
  }

  log('Copied ' + data.length + ' ATH records from master DB');
  return data.length;
}

/**
 * Copy stock data from master DB to user's StockMasterData sheet.
 * @param {Sheet} targetSheet - The user's StockMasterData sheet
 */
function copyStockDataFromMasterDB(targetSheet) {
  log('Copying stock data from master DB...');

  var data = masterRows_(CONFIG.masterStockDataSheet, 10); // Max 10 columns (A-J)
  if (!data.length) { log('Master DB Stock_Data is empty'); return 0; }
  var lastCol = data[0].length;

  // Write to user's sheet
  if (data.length > 0) {
    ensureRows_(targetSheet, data.length + 1);
    targetSheet.getRange(2, 1, data.length, lastCol).setValues(data);
  }

  log('Copied ' + data.length + ' stock records from master DB');
  return data.length;
}

/**
 * Replace a user's reference tab with fresh master rows WITHOUT emptying it first:
 * download → overwrite from row 2 → clear only the rows left over below. If the download fails or
 * comes back empty, the old data stays (a half-finished refresh can never leave NAVs blank).
 */
/** Grow a tab to at least `rows` rows (the values API can't write past the grid). */
function ensureRows_(sheet, rows) {
  var need = rows - sheet.getMaxRows();
  if (need > 0) sheet.insertRowsAfter(sheet.getMaxRows(), need + 100);
}

// ============================================================================
// HELD-ONLY FUND LISTS
// The user's MutualFundData / MF_ATH_Data tabs only feed the portfolio sheets' VLOOKUP formulas, so they
// keep just the funds this family uses (a few dozen rows instead of ~15,000): refreshes take seconds and the
// sheet recalculates fast. Searching and checking funds read the shared master copy (see MasterSource.js).
// ============================================================================

/**
 * Scheme codes used in any portfolio sheet (column A from row 4), as strings. Throws if it can't tell.
 * One Sheets API call for all portfolios (pending writes are sent first so new rows are seen).
 */
function heldFundCodes_() {
  flushSheets_();
  var ids = getAllPortfolios().map(function (p) { return p.portfolioId; }).filter(Boolean);
  var codes = {};
  if (!ids.length) return codes;
  var res = casRetry_(function () {
    return Sheets.Spreadsheets.Values.batchGet(_currentUserSpreadsheetId, { ranges: ids.map(function (id) { return "'" + id + "'!A4:A"; }), valueRenderOption: 'UNFORMATTED_VALUE' });
  });
  ((res && res.valueRanges) || []).forEach(function (vr) {
    ((vr && vr.values) || []).forEach(function (r) {
      var c = String(r && r[0] !== undefined && r[0] !== null ? r[0] : '').trim();
      if (/^\d+(\.0+)?$/.test(c)) codes[String(parseInt(c, 10))] = true;
    });
  });
  return codes;
}
var HELD_ONLY_TABS_ = { MutualFundData: 8, MF_ATH_Data: 7 };

/**
 * Master rows for the given codes only. Asks the master DB for just those rows (a query that returns in a
 * second or two); only if that fails is the full shared copy downloaded and filtered, as before.
 * The full copies took 2-3 minutes each in the background jobs, which hit the 6-minute limit (15 Oct 2026).
 */
function masterRowsForCodes_(userTab, codes) {
  var m = USER_MASTER_TABS_[userTab];
  if (m && Object.keys(codes).length && Object.keys(codes).length <= 300) {
    try { return masterRowsByCodes_(m[0], m[1], codes); } catch (e) { log('masterRowsForCodes_ ' + userTab + ': ' + e.message + ' - using the full copy'); }
  }
  var rows = userMasterTabSource_(userTab) || [];
  return rows.filter(function (r) { return codes[String(parseInt(String(r[0]).trim(), 10))]; });
}

/** Codes actually present in the user's own tabs, one call for all (the adapter serves these tabs from the master copy). */
function userTabsCodes_(tabs) {
  var res = casRetry_(function () {
    return Sheets.Spreadsheets.Values.batchGet(_currentUserSpreadsheetId, { ranges: tabs.map(function (t) { return "'" + t + "'!A2:A"; }), valueRenderOption: 'UNFORMATTED_VALUE' });
  });
  var out = {};
  tabs.forEach(function (t, i) {
    var vals = (res && res.valueRanges && res.valueRanges[i] && res.valueRanges[i].values) || [], have = {};
    vals.forEach(function (r) { var c = String(r && r[0] !== undefined ? r[0] : '').trim(); if (c) have[String(parseInt(c, 10))] = true; });
    out[t] = { have: have, rows: vals.length }; // rows = last used row - 1 (the API stops at the last value)
  });
  return out;
}

/**
 * Rewrite the user's tab with today's master rows for the held funds only.
 * If the held funds can't be read, the full list is copied as before (never leave formulas without data).
 */
function replaceHeldTabFromMaster_(sheet, userTab, masterTab, numCols, label) {
  var codes;
  try { codes = heldFundCodes_(); } catch (e) { log('held funds unreadable (' + e.message + '): full ' + label + ' copy'); return replaceTabFromMaster_(sheet, masterTab, numCols, label); }
  var tq = Date.now();
  var data = masterRowsForCodes_(userTab, codes);
  log(label + ': ' + data.length + ' held rows fetched in ' + (Date.now() - tq) + 'ms');
  var total = +masterRowCount_(masterTab, CacheService.getScriptCache()) || 0;   // cheap count query (cached 10 min)
  if (Object.keys(codes).length && !data.length) { log('Master ' + masterTab + ' returned no rows for the held funds: kept existing ' + label); return 0; }
  var cols = numCols, t0 = Date.now();
  data = data.map(function (r) { var x = r.slice(0, cols); while (x.length < cols) x.push(''); return x; });
  if (data.length) { ensureRows_(sheet, data.length + 1); sheet.getRange(2, 1, data.length, cols).setValues(data); }
  var extra = sheet.getMaxRows() - (data.length + 1);
  if (extra > 0) sheet.getRange(data.length + 2, 1, extra, Math.min(cols, sheet.getMaxColumns())).clearContent();
  // A tab that once held the full list (~15,000 rows) is shrunk once, so every later clear is tiny
  if (extra > 1500) { try { sheet.deleteRows(data.length + 2 + 500, extra - 500); log(label + ' tab shrunk by ' + (extra - 500) + ' empty rows'); } catch (e) { log(label + ' tab shrink skipped: ' + e.message); } }
  log('Refreshed ' + data.length + ' held ' + label + ' rows (of ' + (total || '?') + ' in master) in ' + (Date.now() - t0) + 'ms write');
  return data.length;
}

/**
 * Add any held fund missing from the user's tabs (a fund just bought, switched into or imported).
 * Cheap: one small read per tab, writes only the missing rows. Returns the number of rows added.
 */
function ensureHeldFundsListed_() {
  var added = 0, codes;
  try { codes = heldFundCodes_(); } catch (e) { log('ensureHeldFundsListed_: ' + e.message); return 0; }
  if (!Object.keys(codes).length) return 0;
  var tabs = Object.keys(HELD_ONLY_TABS_).filter(function (t) { return !!getSheet(t); }), present;
  if (!tabs.length) return 0;
  try { present = userTabsCodes_(tabs); } catch (e) { log('ensureHeldFundsListed_ read: ' + e.message); return 0; }
  tabs.forEach(function (userTab) {
    try {
      var sheet = getSheet(userTab);
      var got = present[userTab], have = got.have, missing = {};
      Object.keys(codes).forEach(function (c) { if (!have[c]) missing[c] = true; });
      if (!Object.keys(missing).length) return;
      var cols = HELD_ONLY_TABS_[userTab];
      var rows = masterRowsForCodes_(userTab, missing).map(function (r) { var x = r.slice(0, cols); while (x.length < cols) x.push(''); return x; });
      if (!rows.length) return;
      var start = got.rows + 2; // first empty row after the last listed fund
      ensureRows_(sheet, start + rows.length);
      sheet.getRange(start, 1, rows.length, cols).setValues(rows);
      added += rows.length;
      log('Added ' + rows.length + ' fund rows to ' + userTab);
    } catch (e) { log('ensureHeldFundsListed_ ' + userTab + ': ' + e.message); }
  });
  return added;
}

function replaceTabFromMaster_(sheet, masterTab, numCols, label) {
  var data = masterRows_(masterTab, numCols);
  if (!data || !data.length) { log('Master ' + masterTab + ' empty or unreadable: kept existing ' + label); return 0; }
  var cols = data[0].length;
  // The master grows (new funds, new stocks and ETFs): make room first, or the write fails past the grid
  ensureRows_(sheet, data.length + 1);
  sheet.getRange(2, 1, data.length, cols).setValues(data);
  var extra = sheet.getMaxRows() - (data.length + 1);
  if (extra > 0) sheet.getRange(data.length + 2, 1, extra, Math.min(cols, sheet.getMaxColumns())).clearContent();
  log('Refreshed ' + data.length + ' ' + label + ' rows from master DB');
  return data.length;
}

// ============================================================================
// REFRESH FUNCTIONS (called on demand or auto-refresh)
// ============================================================================

/**
 * Refresh mutual fund data from master DB.
 * Clears existing data and re-copies from master DB.
 * @returns {Object} { success, count }
 */
function refreshMutualFundData() {
  var sheet = getSheet(CONFIG.mutualFundDataSheet);
  if (!sheet) {
    throw new Error('MutualFundData sheet not found');
  }
  var count = replaceHeldTabFromMaster_(sheet, CONFIG.mutualFundDataSheet, CONFIG.masterMFDataSheet, 8, 'MF') || 0;
  return { success: true, count: count };
}

/**
 * Refresh ATH data from master DB.
 * @returns {Object} { success, count }
 */
function refreshATHData() {
  var sheet = getSheet(CONFIG.mfATHDataSheet);
  if (!sheet) {
    throw new Error('MF_ATH_Data sheet not found');
  }
  var count = replaceHeldTabFromMaster_(sheet, CONFIG.mfATHDataSheet, CONFIG.masterATHSheet, 7, 'ATH') || 0;
  return { success: true, count: count };
}

/**
 * Refresh stock data from master DB.
 * @returns {Object} { success, count }
 */
function refreshStockData() {
  var sheet = getSheet(CONFIG.stockMasterDataSheet);
  if (!sheet) {
    throw new Error('StockMasterData sheet not found');
  }
  var count = replaceTabFromMaster_(sheet, CONFIG.masterStockDataSheet, 10, 'stock') || 0;
  return { success: count > 0, count: count };
}

/**
 * Refresh ALL master data (MF + ATH + Stocks).
 * Called automatically when data is stale (>24h), or manually by user.
 * @returns {Object} { success, mf, ath, stocks, duration }
 */
function refreshAllMasterData() {
  var startTime = Date.now();
  try { clearMasterTabCache_(); } catch (e) { log('clearMasterTabCache_ failed: ' + e.message); }
  log('Starting full master data refresh...');

  var results = {
    mf: { success: false, count: 0 },
    ath: { success: false, count: 0 },
    stocks: { success: false, count: 0 }
  };

  try {
    results.mf = refreshMutualFundData();
  } catch (e) {
    log('Error refreshing MF data: ' + e.message);
    results.mf = { success: false, error: e.message };
  }

  try {
    results.ath = refreshATHData();
  } catch (e) {
    log('Error refreshing ATH data: ' + e.message);
    results.ath = { success: false, error: e.message };
  }

  try {
    // The stock list (~5,000 rows) is the slow part; a background run must finish well inside Apps Script's 6 minutes
    if (Date.now() - startTime > 150000) { log('Stock refresh skipped: ' + Math.round((Date.now() - startTime) / 1000) + 's used already'); results.stocks = { success: false, skipped: true }; }
    else results.stocks = refreshStockData();
  } catch (e) {
    log('Error refreshing stock data: ' + e.message);
    results.stocks = { success: false, error: e.message };
  }

  // Update sync timestamp
  updateSyncTimestamp();

  var duration = Math.round((Date.now() - startTime) / 1000);
  log('Master data refresh complete in ' + duration + 's');

  return {
    success: true,
    mf: results.mf,
    ath: results.ath,
    stocks: results.stocks,
    duration: duration + 's'
  };
}

/**
 * Auto-refresh master data if stale.
 * Called during loadAllData() — transparent to the user.
 * @returns {Object|null} Refresh results if refreshed, null if data was fresh
 */
function autoRefreshMasterDataIfStale() {
  if (!isMasterDataStale()) {
    return null; // Data is fresh, no refresh needed
  }

  log('Master data is stale (>24h). Auto-refreshing...');
  return refreshAllMasterData();
}

/**
 * Ensure user sync triggers match the current schedule (10, 13, 16).
 * If the user has old triggers (e.g., 6, 9, 12, 15), re-install them.
 * Uses a Settings flag to avoid checking every single load.
 */
function ensureSyncTriggersUpdated() {
  try {
    var sheet = getSheet(CONFIG.settingsSheet);
    if (!sheet) return;

    // Check if we already migrated triggers
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
      for (var i = 0; i < data.length; i++) {
        if (data[i][0] === 'syncTriggersVersion' && data[i][1] === 'v2') {
          return; // Already updated
        }
      }
    }

    // Re-install triggers with new schedule
    log('Migrating sync triggers to v2 schedule (10, 13, 16)...');
    installDailyTriggerForUser();

    // Mark as migrated
    var newRow = Math.max(sheet.getLastRow() + 1, 2);
    sheet.getRange(newRow, 1, 1, 2).setValues([['syncTriggersVersion', 'v2']]);
    log('Sync triggers migrated successfully');
  } catch (e) {
    log('ensureSyncTriggersUpdated error (non-blocking): ' + e.toString());
  }
}

// ============================================================================
// DAILY TRIGGER (runs automatically for each user)
// ============================================================================

/**
 * Install data sync triggers for the current user.
 * Runs 3 times daily: 10 AM, 1 PM, 4 PM (30 min after master DB refresh).
 * This ensures NAV data is always fresh throughout the trading day.
 * The trigger runs as the user who installed it — so it has access
 * to their spreadsheet automatically.
 *
 * Email is handled separately by sendScheduledDailyEmail trigger (Triggers.js).
 */
function installDailyTriggerForUser() {
  removeStaleTriggers_();
  // Remove any existing sync triggers to avoid duplicates
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'dailyUserSync') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  // Create 3 daily sync triggers: 10 AM, 1 PM, 4 PM
  // Staggered 30 min after master DB refresh (9, 12, 15) to ensure fresh data
  var syncHours = [10, 13, 16];
  for (var h = 0; h < syncHours.length; h++) {
    ScriptApp.newTrigger('dailyUserSync')
      .timeBased()
      .atHour(syncHours[h])
      .nearMinute(0)
      .everyDays(1)
      .create();
  }
  try { updateSetting('TriggersInstalledAt', new Date().toISOString()); } catch (e) {}
}

/**
 * Data sync handler — runs automatically via time-driven trigger (3x daily).
 * When triggered, Session.getEffectiveUser() returns the user who installed it.
 * This function ONLY syncs data — email is handled by a separate trigger.
 */
function dailyUserSync() {
  entry_();
  try {
    var email = Session.getEffectiveUser().getEmail();
    if (!email) {
      log('dailyUserSync: No user email available');
      return;
    }

    log('Data sync started for: ' + email);

    // Look up user in registry
    var userRecord = findUserByEmail(email);
    if (!userRecord || userRecord.status !== 'Active') {
      log('dailyUserSync: User not found or not active: ' + email);
      return;
    }

    // Set spreadsheet context
    _currentUserSpreadsheetId = userRecord.spreadsheetId;

    // Refresh master data (MF NAVs, ATH, Stocks)
    var result = refreshAllMasterData();
    log('Data sync complete for ' + email + ': ' + JSON.stringify(result));
    recordSyncRun_(true, '');

    // Monthly retirement income: take this month's amount from savings / sweep-in FD (IncomePlan.js)
    try { var inc = applyMonthlyIncome(); if (inc.applied.length) log('Monthly income: ' + JSON.stringify(inc.applied)); } catch (e) { log('applyMonthlyIncome error: ' + e); }
    // One "Action required" email when something needs doing (ActionEmail.js): dates coming up, the goals' steps, the
    // retirement buckets, the month's statement, the checkup. It replaces the separate bucket, statement and goal emails.
    try { var ae = sendActionEmail_(); if (ae.sent) log('Action email sent: ' + JSON.stringify(ae)); } catch (e) { log('sendActionEmail_ error: ' + e); }
    // The news of the funds on the phones where notifications are on (Push.js): up or down, or well below a high
    try { var pn = pushNews_(); if (pn.sent) log('Fund news sent: ' + JSON.stringify(pn)); } catch (e) { log('pushNews_ error: ' + e); }
    // RBI's and SEBI's news about what they hold (Push.js): once a day at most
    try { var fn = pushFamilyNews_(); if (fn.sent) log('Family news sent: ' + JSON.stringify(fn)); } catch (e) { log('pushFamilyNews_ error: ' + e); }

  } catch (e) {
    log('dailyUserSync error: ' + e.toString());
    try { recordSyncRun_(false, String(e.message || e)); } catch (e2) {}
  }
}

/** Settings['SyncLastRun'] = {at, ok, error}: the last background sync, shown in the app (Settings, dashboard). */
function recordSyncRun_(ok, error) {
  updateSetting('SyncLastRun', JSON.stringify({ at: new Date().toISOString(), ok: !!ok, error: String(error || '').slice(0, 200) }));
}

// Handler names the app no longer uses. A trigger left behind from an older version keeps firing (and failing)
// every day on the user's account, so every install and every status check removes them.
var STALE_TRIGGER_HANDLERS_ = ['dailyScreenerRun', 'hourlyPriceCheck', 'sendDailyEmailReport', 'sendWeeklyEmailReport', 'updateAllMFInvestmentsNAV'];
function removeStaleTriggers_() {
  var removed = 0;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (STALE_TRIGGER_HANDLERS_.indexOf(t.getHandlerFunction()) !== -1) { ScriptApp.deleteTrigger(t); removed++; }
    });
  } catch (e) { log('removeStaleTriggers_: ' + e.message); }
  if (removed) log('Removed ' + removed + ' stale trigger(s)');
  return removed;
}

// ============================================================================
// SAFETY NET: refresh on app open when this user's copy is older than the master
// ============================================================================

/**
 * Called by the app in the background after the dashboard loads ('data:sync-if-stale').
 * Refreshes this user's MutualFundData / MF_ATH_Data / StockMasterData only if the master DB has
 * been refreshed since this user's last copy. Covers users whose background triggers did not run.
 * @returns {Object} { refreshed: boolean, reason, ...refreshAllMasterData() result when refreshed }
 */
/**
 * Which of this user's reference tabs is missing rows compared with the master DB ('' when all complete).
 * Cheap: the master row counts are cached 10 minutes; then one read of the last expected cell per tab.
 */
function userMasterTabsIncomplete_() {
  try {
    var cache = CacheService.getScriptCache(), ranges = [], names = [], missing = [];
    var meta = casRetry_(function () { return Sheets.Spreadsheets.get(_currentUserSpreadsheetId, { fields: 'sheets(properties(title,gridProperties(rowCount)))' }); });
    var gridRows = {};
    (meta.sheets || []).forEach(function (sh) { gridRows[sh.properties.title] = (sh.properties.gridProperties || {}).rowCount || 0; });
    Object.keys(USER_MASTER_TABS_).forEach(function (userTab) {
      if (!(userTab in gridRows)) return;
      if (HELD_ONLY_TABS_[userTab]) return;                    // holds only this family's funds: checked by ensureHeldFundsListed_                       // tab not set up for this user: nothing to heal here
      var n = +masterRowCount_(USER_MASTER_TABS_[userTab][0], cache);
      if (!(n > 0)) return;
      if (gridRows[userTab] < n + 1) { missing.push(userTab); return; } // tab too small to hold the master rows
      ranges.push("'" + userTab + "'!A" + (n + 1)); names.push(userTab);
    });
    if (!ranges.length) return missing.join(', ');
    var res = casRetry_(function () { return Sheets.Spreadsheets.Values.batchGet(_currentUserSpreadsheetId, { ranges: ranges, valueRenderOption: 'UNFORMATTED_VALUE' }); });
    (res.valueRanges || []).forEach(function (vr, i) {
      var v = vr && vr.values && vr.values[0] && vr.values[0][0];
      if (v === undefined || v === null || v === '') missing.push(names[i]);
    });
    return missing.join(', ');
  } catch (e) {
    log('userMasterTabsIncomplete_: ' + e.message);
    return '';
  }
}

function syncMasterDataIfStale() {
  var lastSync = getMasterDataLastSync_();
  var masterUpdated = null;
  try { masterUpdated = getMasterLastUpdated_(); } catch (e) { log('syncMasterDataIfStale: master time unavailable: ' + e.message); }

  var stale, reason;
  if (!lastSync) { stale = true; reason = 'never synced'; }
  else if (masterUpdated) { stale = masterUpdated.getTime() > lastSync.getTime(); reason = stale ? 'master updated ' + masterUpdated.toISOString() : 'up to date'; }
  else { stale = (Date.now() - lastSync.getTime()) > 8 * 3600 * 1000; reason = stale ? 'older than 8h' : 'recent'; } // master time unknown
  // Self-heal: a user's copy that is empty or shorter than the master (a refresh that failed half-way,
  // or the master gained funds / stocks / ETFs) is refreshed even when the timestamps say "up to date".
  if (!stale) { var gap = userMasterTabsIncomplete_(); if (gap) { stale = true; reason = 'incomplete: ' + gap; } }
  if (!stale) { var addedRows = ensureHeldFundsListed_(); return { refreshed: false, reason: reason, addedFunds: addedRows }; }

  // One refresh at a time per user (two open tabs must not both copy 15,000 rows)
  var lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return { refreshed: false, reason: 'refresh already running' };
  try {
    var result = refreshAllMasterData();
    result.refreshed = true;
    result.reason = reason;
    return result;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Which of this user's own background jobs exist (installable triggers are per user).
 * Used by the app to ask, in plain words, to switch on daily updates when they are missing.
 * Never throws: { unknown: true } when it can't tell, so the app doesn't nag.
 */
function getMyDailyJobsStatus() {
  try {
    removeStaleTriggers_();
    var names = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    var emailOn = false;
    try { emailOn = isEmailConfigured(); } catch (e) {}
    var parse = function (k) { try { var v = getSetting(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
    var lastSync = parse('SyncLastRun'), installedAt = null;
    try { var ia = getSetting('TriggersInstalledAt'); installedAt = ia ? new Date(ia) : null; } catch (e) {}
    var hasSync = names.indexOf('dailyUserSync') !== -1;
    // "stuck": the trigger exists, was installed more than 36 h ago, and no background sync has succeeded in the last 36 h.
    // That is what a trigger Google refuses to start looks like from inside (nothing of ours runs, so nothing else can record it).
    var H36 = 36 * 3600 * 1000, now = Date.now();
    var lastOk = lastSync && lastSync.ok ? new Date(lastSync.at).getTime() : 0;
    var oldEnough = installedAt && !isNaN(installedAt.getTime()) ? (now - installedAt.getTime() > H36) : !!lastSync; // never recorded an install: judge only if a run was ever recorded
    var stuck = hasSync && oldEnough && (now - lastOk > H36);
    var lastEmail = parse('EmailLastRun'), hasEmail = names.indexOf('sendScheduledDailyEmail') !== -1;
    var lastEmailOk = lastEmail && lastEmail.ok ? new Date(lastEmail.at).getTime() : 0;
    // The family email runs on its own schedule: Daily, Weekly, or Monthly (every family moved to Monthly in Dec 2026).
    // It is "stuck" only when a whole gap of its schedule plus 36 h has passed with no good run. Judged on 36 h alone,
    // a monthly email looked stuck 36 h after every install, so the "daily updates have stopped" banner came back daily.
    var freq = 'Daily';
    try { freq = String(getSetting('EmailFrequency') || 'Daily'); } catch (e) {}
    var EMAIL_GAP = (freq === 'Monthly' ? 31 : freq === 'Weekly' ? 7 : 0) * 24 * 3600 * 1000 + H36;
    var emailOldEnough = installedAt && !isNaN(installedAt.getTime()) ? (now - installedAt.getTime() > EMAIL_GAP) : !!lastEmail;
    var emailStuck = hasEmail && emailOn && emailOldEnough && (now - lastEmailOk > EMAIL_GAP);
    return {
      sync: hasSync,
      lastSync: lastSync,
      stuck: !!stuck,
      emailStuck: !!emailStuck,
      email: names.indexOf('sendScheduledDailyEmail') !== -1,
      emailConfigured: emailOn,
      reminders: names.indexOf('checkAndSendReminders') !== -1,
      lastEmail: lastEmail,
      // has this user granted every permission the background jobs need? (a scope unticked at sign-in makes sends fail)
      authorized: (function () { try { return ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL).getAuthorizationStatus() !== ScriptApp.AuthorizationStatus.REQUIRED; } catch (e) { return null; } })(),
      authUrl: (function () { try { var a = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL); return a.getAuthorizationStatus() === ScriptApp.AuthorizationStatus.REQUIRED ? a.getAuthorizationUrl() : null; } catch (e) { return null; } })(),
      account: (function () { try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; } })()
    };
  } catch (e) {
    log('getMyDailyJobsStatus: ' + e.message);
    return { unknown: true };
  }
}

/** This user's last master-data copy time (Settings 'masterDataLastSync'), or null. */
function getMasterDataLastSync_() {
  try {
    var sheet = getSheet(CONFIG.settingsSheet);
    if (!sheet || sheet.getLastRow() < 2) return null;
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === 'masterDataLastSync') {
        var d = new Date(data[i][1]);
        return isNaN(d.getTime()) ? null : d;
      }
    }
  } catch (e) { log('getMasterDataLastSync_: ' + e.message); }
  return null;
}

/** When the master DB last refreshed its MF data (MF_Metadata 'Last Updated'). Cached 10 min for all users. */
function getMasterLastUpdated_() {
  var cache = CacheService.getScriptCache(), key = 'masterLastUpdated_v1';
  var hit = cache.get(key);
  if (hit) return new Date(+hit);
  var rows = masterRows_('MF_Metadata', 2);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === 'Last Updated') {
      var d = rows[i][1] instanceof Date ? rows[i][1] : new Date(rows[i][1]);
      if (isNaN(d.getTime())) return null;
      cache.put(key, String(d.getTime()), 600);
      return d;
    }
  }
  return null;
}

// ============================================================================
// END OF MASTERDATASYNC.JS
// ============================================================================

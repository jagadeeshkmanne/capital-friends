/**
 * ============================================================================
 * CAPITAL FRIENDS V2 - Web App API (Standalone GAS Project)
 * ============================================================================
 *
 * This is the standalone web app version of Capital Friends.
 * It serves as a REST API for the React frontend.
 * Each user gets their own spreadsheet — privacy by isolation.
 *
 * Developer: Jagadeesh Manne
 * Email: jagadeesh.k.manne@gmail.com
 * UPI: jagadeeshmanne.hdfc@kphdfc
 * Version: 2.0-webapp
 *
 * ============================================================================
 */

// ============================================================================
// GLOBAL CONFIGURATION
// ============================================================================

const CONFIG = {
  // Sheet Names
  familyMembersSheet: 'FamilyMembers',
  bankAccountsSheet: 'BankAccounts',
  investmentAccountsSheet: 'InvestmentAccounts',
  portfolioMetadataSheet: 'AllPortfolios',
  assetAllocationsSheet: 'AssetAllocations',
  mutualFundDataSheet: 'MutualFundData',
  transactionHistorySheet: 'TransactionHistory',
  otherInvestmentsSheet: 'OtherInvestments',
  investmentTypesSheet: 'InvestmentTypes',
  insuranceSheet: 'Insurance',
  liabilitiesSheet: 'Liabilities',
  liabilityTypesSheet: 'LiabilityTypes',
  // Stock-related sheets
  stockPortfoliosSheet: 'StockPortfolios',
  stockTransactionsSheet: 'StockTransactions',
  stockHoldingsSheet: 'StockHoldings',
  stockMasterDataSheet: 'StockMasterData',
  // Goals-related sheets
  goalsSheet: 'Goals',
  goalPortfolioMappingSheet: 'GoalPortfolioMapping',
  remindersSheet: 'Reminders',
  settingsSheet: 'Settings',
  questionnaireSheet: 'Questionnaire',
  // ATH data sheet (imported from master DB)
  mfATHDataSheet: 'MF_ATH_Data',

  // Master Database (public reference data — must be shared as "Anyone with the link can view")
  masterDbId: '1pSvGDFTgcCkW6Fk9P2mZ5FSpROVClz7Vu0sW9JnPz9s',
  masterMFDataSheet: 'MF_Data',        // Mutual fund NAVs (~8,500+ funds)
  masterATHSheet: 'MF_ATH',            // All-Time High NAV data
  masterStockDataSheet: 'Stock_Data',   // Stock data (~5,292 NSE stocks)
  // Admin
  adminEmail: 'jagadeesh.k.manne@gmail.com',

  // App Settings
  appName: 'Capital Friends',
  appVersion: '2.0-webapp',

  // Default Values
  defaultCurrency: '\u20B9',
  defaultDateFormat: 'dd/MM/yyyy',

  // Email Settings
  emailEnabled: true,

  // Color Scheme
  colors: {
    primary: '#6366f1',
    secondary: '#7c3aed',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#3b82f6',
    gray: '#6b7280'
  }
};

// ============================================================================
// WEB APP CONTEXT
// ============================================================================

/**
 * Global variable set by WebApp.js before routing to any business logic function.
 * This is the spreadsheet ID for the currently authenticated user.
 */
var _currentUserSpreadsheetId = null;

// ============================================================================
// GLOBAL HELPER FUNCTIONS
// ============================================================================

/**
 * Get the user's spreadsheet (context-aware)
 * In web app mode, opens user's spreadsheet by ID (set by WebApp.js doPost)
 */
function getSpreadsheet() {
  if (_currentUserSpreadsheetId) {
    if (useSheetsApi_()) {
      // drive.file-safe path: Sheets API adapter (see SheetsAdapter.js), one instance per execution
      if (!_ssAdapter || _ssAdapterId !== _currentUserSpreadsheetId) {
        if (_ssAdapter) _ssAdapter.flush();
        _ssAdapter = SheetsAdapter.openById(_currentUserSpreadsheetId);
        _ssAdapterId = _currentUserSpreadsheetId;
      }
      _ssAdapter.autoFlush = !_inApiRequest;
      return _ssAdapter;
    }
    return SpreadsheetApp.openById(_currentUserSpreadsheetId);
  }
  throw new Error('No spreadsheet context. Call must come through WebApp doPost.');
}

// ---------------------------------------------------------------------------
// Sheets API switch (drive.file migration)
// The spreadsheets scope is removed, so the Sheets API path is the default for everyone.
// Script Property USE_SHEETS_API = 'off' brings back the old SpreadsheetApp path, but ONLY
// works if the spreadsheets scope is added back to appsscript.json + React SCOPES.
// ---------------------------------------------------------------------------
var _ssAdapter = null, _ssAdapterId = null, _useSheetsApi = null, _inApiRequest = false;

function useSheetsApi_() {
  if (_useSheetsApi !== null) return _useSheetsApi;
  // Only 'off' turns the new path off (any old value such as an email list is ignored,
  // because without the spreadsheets scope the old path cannot work).
  var flag = (PropertiesService.getScriptProperties().getProperty('USE_SHEETS_API') || '').trim().toLowerCase();
  _useSheetsApi = flag !== 'off';
  return _useSheetsApi;
}

/** Send queued sheet changes now (replaces SpreadsheetApp.flush()). */
function flushSheets_() {
  if (_ssAdapter) { _ssAdapter.flush(); return; }
  if (!useSheetsApi_()) SpreadsheetApp.flush();
}

/** Create a user spreadsheet (Sheets API when the switch is on). Returns an object with getId(). */
function createUserSpreadsheet_(title) {
  return useSheetsApi_() ? SheetsAdapter.create(title) : SpreadsheetApp.create(title);
}

/** Open any spreadsheet by id on the active path (sharing etc.). */
function openSpreadsheetById_(id) {
  return useSheetsApi_() ? SheetsAdapter.openById(id) : SpreadsheetApp.openById(id);
}

/**
 * Can the current user open this spreadsheet?
 * Returns 'ok', 'missing' (deleted / no access) or 'error' (anything else, e.g. a
 * temporary Google error - callers must NOT treat that as missing).
 * With drive.file, a family member sees 'missing' until they pick the file once in
 * the Google Picker.
 */
function spreadsheetAccess_(id) {
  try {
    if (useSheetsApi_()) casRetry_(function () { return Sheets.Spreadsheets.get(id, { fields: 'spreadsheetId' }); });
    else SpreadsheetApp.openById(id);
    return 'ok';
  } catch (e) {
    var msg = String(e && e.message || e);
    if (/not found|404|does not exist|permission|403|Requested entity was not found|PERMISSION_DENIED/i.test(msg)) return 'missing';
    log('spreadsheetAccess_ error for ' + id + ': ' + msg);
    return 'error';
  }
}

/** Conditional-format rule builder that works on both paths. */
function newConditionalFormatRule_() {
  return useSheetsApi_() ? SheetsAdapter.newConditionalFormatRule() : SpreadsheetApp.newConditionalFormatRule();
}

/**
 * Get a sheet by name
 */
function getSheet(sheetName) {
  const spreadsheet = getSpreadsheet();
  return spreadsheet.getSheetByName(sheetName);
}

/**
 * Check if a sheet exists
 */
function sheetExists(sheetName) {
  const spreadsheet = getSpreadsheet();
  return spreadsheet.getSheetByName(sheetName) !== null;
}

/**
 * Get current timestamp
 */
function getCurrentTimestamp() {
  return new Date();
}

/**
 * Format date for display
 */
function formatDate(date, format) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), format || CONFIG.defaultDateFormat);
}

/**
 * Format currency for display
 */
function formatCurrency(amount) {
  if (amount === null || amount === undefined || amount === '') return '';
  const num = parseFloat(amount);
  if (isNaN(num)) return '';
  return CONFIG.defaultCurrency + ' ' + num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Generate unique ID with prefix
 */
function generateId(prefix, existingIds) {
  let maxId = 0;
  for (let i = 0; i < existingIds.length; i++) {
    const id = existingIds[i];
    if (id && id.toString().startsWith(prefix + '-')) {
      // The number is everything after "<prefix>-" (prefixes like 'TXN-STK' contain a dash themselves).
      // Only a pure number counts, so 'TXN' never picks up 'TXN-STK-…' ids.
      const rest = id.toString().slice(prefix.length + 1);
      const num = /^\d+$/.test(rest) ? parseInt(rest, 10) : NaN;
      if (!isNaN(num) && num > maxId) {
        maxId = num;
      }
    }
  }
  return prefix + '-' + String(maxId + 1).padStart(3, '0');
}

/**
 * Toast/UI functions — no-ops in web app mode (no spreadsheet UI)
 * These exist so business logic files that call them don't break.
 */
function showSuccess(message) { log('SUCCESS: ' + message); }
function showError(message) { log('ERROR: ' + message); }
function showInfo(message) { log('INFO: ' + message); }
function showWarning(message) { log('WARNING: ' + message); }

/**
 * Log message
 */
function log(message) {
  Logger.log('[' + new Date().toISOString() + '] ' + message);
}

// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================

function isValidEmail(email) {
  if (!email) return false;
  var re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

function isValidPhone(phone) {
  if (!phone) return false;
  var re = /^\d{10}$/;
  return re.test(phone.toString().replace(/\D/g, ''));
}

function isValidPAN(pan) {
  if (!pan) return false;
  var re = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  return re.test(pan.toUpperCase());
}

function isValidAadhar(aadhar) {
  if (!aadhar) return false;
  var re = /^\d{12}$/;
  return re.test(aadhar.toString().replace(/\D/g, ''));
}

function isRequired(value, fieldName) {
  if (!value || value.toString().trim() === '') {
    throw new Error(fieldName + ' is required');
  }
  return true;
}

// ============================================================================
// SHEET FORMATTING (used by Setup.js when creating template sheets)
// ============================================================================

function addDeveloperCredit(sheet, columnCount) {
  sheet.appendRow(['']);
  var creditCell = sheet.getRange(1, 1, 1, columnCount);
  creditCell.merge();
  creditCell.setValue('Developed by Jagadeesh Manne | jagadeesh.k.manne@gmail.com | Questions? Instagram: @capitalfriends.in');
  creditCell.setFontSize(9);
  creditCell.setFontColor('#6b7280');
  creditCell.setFontWeight('bold');
  creditCell.setHorizontalAlignment('center');
  creditCell.setBackground('#f5f5f5');
  var protection = creditCell.protect().setDescription('Developer Credit - Do not delete');
  protection.setWarningOnly(true);
  return sheet;
}

function formatHeaderRow(sheet, headerRange, rowHeight) {
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#4a5568');
  headerRange.setFontColor('#ffffff');
  headerRange.setFontSize(10);
  headerRange.setWrap(true);
  headerRange.setVerticalAlignment('middle');
  headerRange.setBorder(true, true, true, true, true, true, '#2d3748', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  if (rowHeight) {
    sheet.setRowHeight(2, rowHeight || 40);
  }
  return sheet;
}

function applyStandardFormatting(sheet) {
  sheet.setFrozenRows(2);
  var maxRows = sheet.getMaxRows();
  var maxCols = sheet.getMaxColumns();
  sheet.getRange(1, 1, maxRows, maxCols).setFontSize(9);
  return sheet;
}

function applyDataRowFormatting(sheet, startRow, endRow, numCols) {
  if (!sheet || startRow < 3) return sheet;
  var rowCount = endRow - startRow + 1;
  if (rowCount <= 0) return sheet;
  try {
    var dataRange = sheet.getRange(startRow, 1, rowCount, numCols);
    dataRange.setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
    dataRange.setVerticalAlignment('middle');
    log('Formatted rows ' + startRow + ' to ' + endRow + ' in sheet ' + sheet.getName());
  } catch (error) {
    log('Error formatting rows in ' + sheet.getName() + ': ' + error.toString());
  }
  return sheet;
}

// ============================================================================
// SETTINGS HELPERS
// ============================================================================

/**
 * Get a single setting value from the Settings sheet.
 * Used by Triggers.js and ReminderNotifications.js for reading email/reminder config.
 */
function getSetting(settingName) {
  var sheet = getSheet(CONFIG.settingsSheet);
  if (!sheet) return null;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 2) return null;
  var data = sheet.getRange(3, 1, lastRow - 2, 2).getValues();
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === settingName) return data[i][1];
  }
  return null;
}

/**
 * Set a single setting value in the Settings sheet.
 * Updates existing key or appends new row.
 */
function updateSetting(settingName, value) {
  var sheet = getSheet(CONFIG.settingsSheet);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow >= 3) {
    var data = sheet.getRange(3, 1, lastRow - 2, 1).getValues();
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === settingName) {
        sheet.getRange(i + 3, 2).setValue(value);
        return;
      }
    }
  }
  // Not found — append new row
  var newRow = Math.max(lastRow + 1, 3);
  sheet.getRange(newRow, 1, 1, 2).setValues([[settingName, value]]);
}

/**
 * Get the current user's email address.
 * Used by ReminderNotifications.js as the "from" address.
 */
function getFromEmailAddress() {
  return Session.getEffectiveUser().getEmail();
}

// ============================================================================
// END OF CODE.JS (Web App Version)
// ============================================================================

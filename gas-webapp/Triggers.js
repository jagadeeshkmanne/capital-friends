/**
 * ============================================================================
 * TRIGGERS.GS - Event Triggers for Capital Friends V2
 * ============================================================================
 */

/**
 * Manual trigger installer — run from Script Editor.
 * Sets spreadsheet context automatically before installing triggers.
 */
function manualInstallTriggers() {
  entry_();
  var email = Session.getEffectiveUser().getEmail();
  var userRecord = findUserByEmail(email);
  if (!userRecord) {
    Logger.log('User not found: ' + email);
    return;
  }
  _currentUserSpreadsheetId = userRecord.spreadsheetId;
  Logger.log('Context set for: ' + email + ' → ' + userRecord.spreadsheetId);
  installTriggers();
}

/**
 * Install all required triggers programmatically
 * Called automatically during ONE-CLICK SETUP
 * Can also be run manually via manualInstallTriggers()
 */
function installTriggers(showMessage = true) {
  // First, remove any existing onEdit triggers to avoid duplicates
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => {
    if (trigger.getHandlerFunction() === 'onEdit') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  // Install onEdit trigger (requires spreadsheet context)
  // In webapp mode, use _currentUserSpreadsheetId; skip if no context available
  var ssId = _currentUserSpreadsheetId;
  if (ssId) {
    try {
      ScriptApp.newTrigger('onEdit')
        .forSpreadsheet(ssId)
        .onEdit()
        .create();
    } catch (e) {
      Logger.log('Could not install onEdit trigger: ' + e.message);
    }
  } else {
    Logger.log('Skipping onEdit trigger — no spreadsheet context (webapp mode)');
  }

  // Install email schedule trigger if configured
  installEmailScheduleTrigger();

  // Install reminder notification trigger (daily check at 8 AM)
  installReminderTrigger();

  // Only show message if called manually from menu
  if (showMessage) {
    showSuccess('Triggers installed successfully! You can now click "✏️ Edit" buttons in sheets.');
  }
}

/**
 * Install email report trigger based on Settings
 * Supports Daily, Weekly, and Monthly frequencies
 */
function installEmailScheduleTrigger() {
  try {
    // Remove any existing email triggers first
    const triggers = ScriptApp.getProjectTriggers();
    triggers.forEach(trigger => {
      if (trigger.getHandlerFunction() === 'sendScheduledDailyEmail') {
        ScriptApp.deleteTrigger(trigger);
      }
    });

    // Check if email is configured
    const emailConfigured = getSetting('EmailConfigured');

    if (!emailConfigured || emailConfigured.toString().toUpperCase() !== 'TRUE') {
      Logger.log('Email not configured, skipping email trigger installation');
      return;
    }

    // Get frequency setting (default to Daily)
    const frequency = getSetting('EmailFrequency') || 'Daily';

    // Get time settings (defaults: 9 AM)
    const emailHour = parseInt(getSetting('EmailHour') || '9');
    const emailMinute = parseInt(getSetting('EmailMinute') || '0');

    let trigger = null;

    if (frequency === 'Daily') {
      // Create daily trigger at specified time
      trigger = ScriptApp.newTrigger('sendScheduledDailyEmail')
        .timeBased()
        .everyDays(1)
        .atHour(emailHour)
        .nearMinute(emailMinute)
        .create();

      Logger.log('Daily email trigger installed for ' + emailHour + ':' + (emailMinute < 10 ? '0' + emailMinute : emailMinute));

    } else if (frequency === 'Weekly') {
      // Get day of week (0 = Sunday, 6 = Saturday)
      const dayOfWeek = parseInt(getSetting('EmailDayOfWeek') || '0');

      // Map to ScriptApp day constants
      const days = [
        ScriptApp.WeekDay.SUNDAY,
        ScriptApp.WeekDay.MONDAY,
        ScriptApp.WeekDay.TUESDAY,
        ScriptApp.WeekDay.WEDNESDAY,
        ScriptApp.WeekDay.THURSDAY,
        ScriptApp.WeekDay.FRIDAY,
        ScriptApp.WeekDay.SATURDAY
      ];

      trigger = ScriptApp.newTrigger('sendScheduledDailyEmail')
        .timeBased()
        .onWeekDay(days[dayOfWeek])
        .atHour(emailHour)
        .nearMinute(emailMinute)
        .create();

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      Logger.log('Weekly email trigger installed for ' + dayNames[dayOfWeek] + ' at ' + emailHour + ':' + (emailMinute < 10 ? '0' + emailMinute : emailMinute));

    } else if (frequency === 'Monthly') {
      // Get day of month (1-28)
      const dayOfMonth = parseInt(getSetting('EmailDayOfMonth') || '1');

      trigger = ScriptApp.newTrigger('sendScheduledDailyEmail')
        .timeBased()
        .onMonthDay(dayOfMonth)
        .atHour(emailHour)
        .nearMinute(emailMinute)
        .create();

      Logger.log('Monthly email trigger installed for day ' + dayOfMonth + ' at ' + emailHour + ':' + (emailMinute < 10 ? '0' + emailMinute : emailMinute));
    }

  } catch (error) {
    Logger.log('Error installing email schedule trigger: ' + error.toString());
  }
}

/**
 * Remove daily email report trigger
 */
function removeEmailScheduleTrigger() {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    triggers.forEach(trigger => {
      if (trigger.getHandlerFunction() === 'sendScheduledDailyEmail') {
        ScriptApp.deleteTrigger(trigger);
      }
    });
    Logger.log('Daily email trigger removed');
  } catch (error) {
    Logger.log('Error removing email schedule trigger: ' + error.toString());
  }
}

/**
 * Scheduled daily email function
 * Called automatically by time-based trigger
 */
function sendScheduledDailyEmail() {
  entry_();
  try {
    Logger.log('=== SCHEDULED EMAIL STARTED at ' + new Date().toLocaleTimeString('en-IN') + ' ===');

    // Time-based triggers run without spreadsheet context.
    // We must look up the trigger owner's spreadsheet first.
    var email = Session.getEffectiveUser().getEmail();
    if (!email) {
      Logger.log('sendScheduledDailyEmail: No user email available from trigger');
      return;
    }

    var userRecord = findUserByEmail(email);
    if (!userRecord || userRecord.status !== 'Active') {
      Logger.log('sendScheduledDailyEmail: User not found or not active: ' + email);
      return;
    }

    // Set spreadsheet context so all business logic functions can access the user's sheets
    _currentUserSpreadsheetId = userRecord.spreadsheetId;
    Logger.log('Spreadsheet context set for: ' + email + ' (' + userRecord.spreadsheetId + ')');

    // Make sure the email uses today's NAVs, even if this user's sync trigger did not run
    try {
      var sync = syncMasterDataIfStale();
      Logger.log('Pre-email NAV check: ' + (sync.refreshed ? 'refreshed (' + sync.reason + ')' : sync.reason));
    } catch (syncErr) {
      Logger.log('Pre-email NAV refresh skipped: ' + syncErr.toString());
    }

    // From Dec 2026 the Family Financial Blueprint comes once a month (on the 1st): what needs doing comes in its own
    // Action required email (ActionEmail.js), so a daily report only got ignored. A family still on Daily moves to
    // Monthly once; they can choose Daily again in Settings > Email reports and it stays.
    if (String(getSetting('EmailFrequency') || 'Daily') === 'Daily' && String(getSetting('EmailMovedMonthly') || '') !== 'yes') {
      updateSetting('EmailFrequency', 'Monthly');
      if (!getSetting('EmailDayOfMonth')) updateSetting('EmailDayOfMonth', '1');
      updateSetting('EmailMovedMonthly', 'yes');
      installEmailScheduleTrigger();   // the daily trigger becomes a monthly one
      var dom = parseInt(getSetting('EmailDayOfMonth') || '1', 10);
      if (new Date().getDate() !== dom) { Logger.log('Family report moved to monthly (day ' + dom + ')'); return; }
    }

    // Use the unified dashboard email report (same as manual send from React Settings)
    const result = sendDashboardEmailReport('daily', true);

    if (result && result.success) {
      Logger.log('Scheduled email sent successfully to ' + (result.sentCount || 0) + ' recipients');
      recordEmailRun_(true, result.sentCount || 0, '');
    } else {
      Logger.log('Scheduled email failed: ' + (result ? result.error : 'Unknown error'));
      recordEmailRun_(false, 0, result ? result.error : 'Unknown error');
    }

  } catch (error) {
    Logger.log('Error in scheduled email: ' + error.toString());
    try { recordEmailRun_(false, 0, String(error.message || error)); } catch (e2) {}
  }
}

/** Settings['EmailLastRun'] = {at, ok, sent, error}: shown in the app's Settings so "I get no email" has an answer. */
function recordEmailRun_(ok, sent, error) {
  var msg = String(error || '');
  if (/gmail|mail service|permission|authoriz/i.test(msg)) msg = 'Gmail permission missing. Sign out, sign in again and allow all four permissions.';
  updateSetting('EmailLastRun', JSON.stringify({ at: new Date().toISOString(), ok: !!ok, sent: sent || 0, error: msg.slice(0, 200) }));
}

/**
 * onEdit trigger - handles clicks on action buttons in sheets
 */
function onEdit(e) {
  if (!e) return;

  const sheet = e.range.getSheet();
  const sheetName = sheet.getName();
  const row = e.range.getRow();
  const col = e.range.getColumn();

  // Handle FamilyMembers sheet actions
  if (sheetName === CONFIG.familyMembersSheet) {
    handleFamilyMemberEdit(sheet, row, col);
  }

  // Handle Settings sheet changes - auto-update email triggers
  if (sheetName === CONFIG.settingsSheet) {
    handleSettingsEdit(sheet, row, col);
  }

  // Handle BankAccounts sheet actions (future)
  // if (sheetName === CONFIG.bankAccountsSheet) {
  //   handleBankAccountEdit(sheet, row, col);
  // }

  // Handle InvestmentAccounts sheet actions (future)
  // if (sheetName === CONFIG.investmentAccountsSheet) {
  //   handleInvestmentAccountEdit(sheet, row, col);
  // }
}

/**
 * Handle clicks on FamilyMembers sheet
 */
function handleFamilyMemberEdit(sheet, row, col) {
  // Column A (1) is the Actions column
  if (col === 1 && row >= 3) {
    const memberId = sheet.getRange(row, 2).getValue(); // Column B has Member ID

    if (memberId) {
      // Open edit dialog
      showEditFamilyMemberDialog(memberId);
    }
  }
}

/**
 * Handle edits on Settings sheet
 * Auto-updates email triggers when email-related settings change
 */
function handleSettingsEdit(sheet, row, col) {
  // Only respond to edits in the Value column (Column B = 2)
  if (col !== 2 || row < 3) return;

  try {
    // Get the setting name from Column A
    const settingName = sheet.getRange(row, 1).getValue();

    // Email-related settings that require trigger updates
    const emailSettings = [
      'EmailConfigured',
      'EmailFrequency',
      'EmailHour',
      'EmailMinute',
      'EmailDayOfWeek',
      'EmailDayOfMonth'
    ];

    // If an email setting was changed, reinstall the trigger
    if (emailSettings.includes(settingName)) {
      Logger.log('Email setting changed: ' + settingName + ', updating triggers...');
      Utilities.sleep(100);
      installEmailScheduleTrigger();
      Logger.log('Email trigger updated successfully');
    }
  } catch (error) {
    Logger.log('Error handling settings edit: ' + error.toString());
  }
}

// ============================================================================
// END OF TRIGGERS.GS
// ============================================================================

/**
 * Old handler name. Some users still have an hourly trigger from an old version that
 * calls this function, which no longer exists, so it fails every hour.
 * When it fires now, it removes that leftover trigger for the user it runs as.
 * It touches only triggers whose handler is 'hourlyPriceCheck'.
 */
function hourlyPriceCheck() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'hourlyPriceCheck') ScriptApp.deleteTrigger(t);
  });
}

/**
 * APP FEEDBACK - "How do you like Capital Friends?" ratings and a copy of every issue / feature report sent from the app.
 *
 * Kept in a PRIVATE spreadsheet in the admin's Drive ("Capital Friends - feedback (private)"), created on first use;
 * its id is saved in this project's Script Properties (FEEDBACK_SHEET_ID). Never in the master DB spreadsheet itself:
 * that one is public (the landing page reads App_Stats from it) and feedback carries names and emails.
 * Written and read only through the secret-protected admin endpoint (AdminWebApp.js: feedbackAdd / feedbackList),
 * called by gas-webapp/AppFeedback.js.
 */
var FEEDBACK_HEAD_ = ['Date', 'Type', 'Score', 'Message', 'Name', 'Email', 'Page', 'Device', 'App version', 'Files'];

function feedbackSheet_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('FEEDBACK_SHEET_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('Capital Friends - feedback (private)');
    props.setProperty('FEEDBACK_SHEET_ID', ss.getId());
  }
  var sh = ss.getSheetByName('Feedback');
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName('Feedback');
    sh.getRange(1, 1, 1, FEEDBACK_HEAD_.length).setValues([FEEDBACK_HEAD_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Plain text for a cell: trimmed to max characters and never read as a formula. */
function feedbackCell_(v, max) {
  var s = String(v == null ? '' : v).replace(/\r/g, '').slice(0, max || 200);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** One row: { type: rating|issue|feature, score (rating 1-5), message, name, email, page, device, version, files } */
function feedbackAdd_(row) {
  row = row || {};
  var type = ({ rating: 1, issue: 1, feature: 1 })[row.type] ? row.type : '';
  if (!type) throw new Error('Unknown feedback type');
  var score = '';
  if (type === 'rating') {
    score = Math.round(Number(row.score));
    if (!(score >= 1 && score <= 5)) throw new Error('Score must be 1 to 5');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    feedbackSheet_().appendRow([new Date(), type, score, feedbackCell_(row.message, 500), feedbackCell_(row.name, 80),
      feedbackCell_(String(row.email || '').toLowerCase(), 120), feedbackCell_(row.page, 120), feedbackCell_(row.device, 80),
      feedbackCell_(row.version, 40), Math.max(0, Math.floor(Number(row.files) || 0))]);
  } finally {
    lock.releaseLock();
  }
  return { saved: true };
}

/** Newest first (up to limit rows, default 2000) and the sheet's link for the admin page. */
function feedbackList_(limit) {
  if (!PropertiesService.getScriptProperties().getProperty('FEEDBACK_SHEET_ID')) return { rows: [], url: '' };
  var sh = feedbackSheet_(), last = sh.getLastRow(), n = last - 1;
  var url = sh.getParent().getUrl();
  if (n <= 0) return { rows: [], url: url };
  var take = Math.min(n, Math.max(1, Math.min(Number(limit) || 2000, 5000)));
  var vals = sh.getRange(last - take + 1, 1, take, FEEDBACK_HEAD_.length).getValues().reverse();
  var rows = vals.map(function (r) {
    return { date: r[0] instanceof Date ? r[0].toISOString() : String(r[0] || ''), type: String(r[1] || ''), score: Number(r[2]) || 0,
      message: String(r[3] || ''), name: String(r[4] || ''), email: String(r[5] || ''), page: String(r[6] || ''),
      device: String(r[7] || ''), version: String(r[8] || ''), files: Number(r[9]) || 0 };
  });
  return { rows: rows, url: url };
}

/**
 * PAPER BOOK — private paper-trading snapshot for the admin page (/admin/paper in the app)
 *
 * paperSave: posted by the scheduled paper-trading run (it only accepts this one JSON shape; with PAPER_TOKEN set in
 *            Script properties, only a post that carries the token). Stored as a file in the deployer's Drive, never
 *            in a sheet tab.
 * paperGet:  needs the admin secret; called by gas-webapp for the admin only.
 */
var PAPER_FILE_ = 'capital-friends-paper-book.json';

function paperFile_() {
  var it = DriveApp.getFilesByName(PAPER_FILE_);
  return it.hasNext() ? it.next() : null;
}

function paperSave_(data, guarded) {
  if (!data || data.kind !== 'momentum-gold-paper' || !data.books || !data.updated) throw new Error('Bad paper book');
  data.guarded = !!guarded;                    // saved by a post that carried PAPER_TOKEN (see AdminWebApp.js)
  data.saved = new Date().toISOString();
  var txt = JSON.stringify(data);
  if (txt.length > 200000) throw new Error('Paper book too large');
  var f = paperFile_();
  if (f) f.setContent(txt); else DriveApp.createFile(PAPER_FILE_, txt, 'application/json');
  var mailed = false;
  if (guarded) {
    try { mailed = paperOrdersMail_(data); } catch (e) { Logger.log('Orders email failed: ' + e.message); }
  }
  return { saved: true, updated: data.updated, mailed: mailed };
}

/**
 * Momentum trade (20 Dec 2026): on a morning the stock rule trades, one email to the owner with the stocks to sell and
 * buy, once per trading day. Only for a snapshot saved with PAPER_TOKEN (so a stranger's post can never send it). The
 * orders for the owner's own account (quantities, limit prices) are on the app's Momentum trade page.
 */
function paperOrdersMail_(data) {
  var a = data.ahead;
  if (!a || a.error || a.asof !== data.updated || !a['for'] || !a.trades || !a.trades.length) return false;
  // on an NSE holiday the list is already for the next trading day: that morning's run sends the email, not this one
  if (a['for'] !== Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd')) return false;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('PAPER_ORDERS_MAILED') === a['for']) return false;
  var names = function (side) {
    var seen = {}, out = [];
    a.trades.forEach(function (t) { if (t[0] === side && !seen[t[1]]) { seen[t[1]] = 1; out.push(t[1]); } });
    return out.sort();
  };
  var sell = names('SELL'), buy = names('BUY'), w = a.split || {};
  var pc = function (v) { return Math.round((v || 0) * 100) + '%'; };
  var day = Utilities.formatDate(new Date(a['for'] + 'T12:00:00+05:30'), 'Asia/Kolkata', 'EEE d MMM');
  var what = [sell.length ? 'sell ' + sell.length : '', buy.length ? 'buy ' + buy.length : ''].filter(String).join(', ');
  var body = 'The stock rule trades today, ' + day + ' (' + (a.kind === 'rebalance' ? (a.pick === 'weekly' ? 'weekly picks' : 'monthly picks') : 'change of split') +
    '), worked out from the ' + a.asof + ' close.\n\n' +
    (sell.length ? 'Sell: ' + sell.join(', ') + '\n' : '') + (buy.length ? 'Buy: ' + buy.join(', ') + '\n' : '') +
    'Split: ' + pc(w.FUND) + ' stocks / ' + pc(w.GOLD) + ' gold / ' + pc(w.LIQ) + ' liquid fund\n\n' +
    'The orders for your account, with quantities and limit prices: https://capitalfriends.in/momentum-trade\n' +
    'Sell first; buy after the sales have filled. Rule output for your own account - information, not advice.';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: '🔔 Momentum trade today (' + day + '): ' + what, body: body });
  props.setProperty('PAPER_ORDERS_MAILED', a['for']);
  return true;
}

function paperGet_() {
  var f = paperFile_();
  return f ? JSON.parse(f.getBlob().getDataAsString()) : null;
}

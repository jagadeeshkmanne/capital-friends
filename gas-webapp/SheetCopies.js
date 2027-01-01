/**
 * ============================================================================
 * The family's sheet can be changed to another one: a new sheet made from a copy
 * (the app makes it in the owner's own Google Drive, see react-app utils/sheetCopies.js).
 * For when the sheet was deleted, or to go back to an older day. Only the owner can.
 * Nothing is deleted or written here: the family's records get the new sheet's id,
 * and the new sheet is shared with the same people.
 * ============================================================================
 */

/** What is in a sheet, to see before it is used. Throws when it is not a Capital Friends sheet. */
function sheetCheck_(id) {
  id = String(id || '').trim();
  if (!/^[\w-]{20,120}$/.test(id)) throw new Error('This is not a Google Sheet.');
  if (spreadsheetAccess_(id) !== 'ok') throw new Error('The app cannot open this file. Please choose it again.');
  var was = _currentUserSpreadsheetId;
  _currentUserSpreadsheetId = id;
  try {
    var must = [CONFIG.familyMembersSheet, CONFIG.portfolioMetadataSheet, CONFIG.goalsSheet, CONFIG.settingsSheet];
    if (must.some(function (n) { return !sheetExists(n); })) throw new Error('This is not a Capital Friends sheet.');
    // the rows with something in their first column, below the headings (two rows; three in AllPortfolios)
    var count = function (name, head) {
      var s = getSheet(name), last = s ? s.getLastRow() : 0, h = head || 2;
      return last <= h ? 0 : s.getRange(h + 1, 1, last - h, 1).getValues().filter(function (r) { return String(r[0]).trim() !== ''; }).length;
    };
    return { id: id, people: count(CONFIG.familyMembersSheet), funds: count(CONFIG.portfolioMetadataSheet, 3), stocks: count(CONFIG.stockPortfoliosSheet),
      others: count(CONFIG.otherInvestmentsSheet), policies: count(CONFIG.insuranceSheet), loans: count(CONFIG.liabilitiesSheet) };
  } finally { _currentUserSpreadsheetId = was; }
}

/** From now on the family uses this sheet. → { spreadsheetId, family: [names it was shared with], notShared: [emails] } */
function sheetUse_(me, id) {
  if (me.role !== 'owner') throw new Error('Only the person who owns the sheet can do this.');
  id = String(id || '').trim();
  var old = me.spreadsheetId;
  if (id === old) throw new Error('The app uses this sheet already.');
  sheetCheck_(id);
  if (getSharedMembers(id).length) throw new Error('Another Capital Friends account uses this sheet. Make your own copy of it first.');
  var book = openSpreadsheetById_(id), owner = String(book.getOwner().getEmail() || '').toLowerCase();
  if (owner && owner !== me.email.toLowerCase()) throw new Error('This sheet belongs to ' + owner + '. Make your own copy of it first.');

  var family = [], notShared = [];
  getSharedMembers(old).forEach(function (m) {
    if (m.email.toLowerCase() === me.email.toLowerCase()) return;
    var r = findUserByEmail(m.email);
    if (!r || r.spreadsheetId !== old) return;
    try { book.addEditor(m.email); family.push(m.displayName || m.email); } catch (e) { notShared.push(m.email); log('sheetUse_: could not share with ' + m.email + ': ' + e.message); }
    r.spreadsheetId = id;
    saveUserRecord(m.email, r);
  });
  var mine = findUserByEmail(me.email) || me;
  mine.spreadsheetId = id;
  mine.status = 'Active';
  saveUserRecord(me.email, mine);
  _currentUserSpreadsheetId = id;
  log('Sheet changed for ' + me.email + ': ' + old + ' -> ' + id);
  return { spreadsheetId: id, family: family, notShared: notShared };
}

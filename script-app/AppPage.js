/**
 * ============================================================================
 * The app itself on the script's own link: the same app as on the website, with no
 * website needed. These functions are only in that one deployment (see script-app/README.md);
 * the deployment that the website calls does not have them.
 * ============================================================================
 */

/** The page. Everything in it runs as the person who opened it. With ?in=gh it is for the copy of the site at GitHub, which shows it inside its own /app page (github-copy/app.html). */
function appPage_(e) {
  var inside = !!(e && e.parameter && e.parameter['in'] === 'gh');
  var email = Session.getActiveUser().getEmail() || '', r = email ? findUserByEmail(email) : null;
  if (r && r.status === 'Suspended') return doorPage_();
  var me = { email: email, name: (r && r.displayName) || email.split('@')[0], role: (r && r.role) || 'owner', sheetId: (r && r.spreadsheetId) || '' };
  var js = function (x) { return JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ''); };
  var html = HtmlService.createHtmlOutputFromFile('app_page').getContent();
  html = html.split('{{INSIDE}}').join(String(inside)).split('{{ME}}').join(js(me));
  var page = HtmlService.createHtmlOutput(html).setTitle('Capital Friends').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // No other website can show this page inside its own; that is Google's rule. Only for ?in=gh it is allowed, and then the page first asks who is around it
  // and shows nothing to anyone but our own copy at GitHub (page.html, "inside").
  return inside ? page.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL) : page;
}

/** One piece of the app's files: "app_3". They are the same for everyone and hold no one's data. */
function appPart(name) {
  if (!/^(app|pdf)_\d{1,2}$/.test(String(name))) throw new Error('No such file.');
  return HtmlService.createHtmlOutputFromFile('part_' + name).getContent();
}

/** The caller's own token, for the files this app keeps in their Google Drive (family documents, backups). */
function appToken() {
  return { token: ScriptApp.getOAuthToken(), seconds: 2700 };
}

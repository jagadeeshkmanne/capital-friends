/**
 * The Family safety plan as a PDF, attached to the Family Financial Blueprint email every three months, and sooner when
 * the plan changes (a new contact, policy, loan, document or note). What it says is worked out by the app's own code
 * (react-app/src/server/safetyForEmail.js, in GoalsEngine.js): the same steps and numbers as Capital Friends >
 * Safety plan > Family view, so the family has it on paper and offline even if they never open the app.
 * Passwords, PINs and full account numbers are never in it; long numbers in typed notes are masked (_maskSecrets).
 */

var SAFETY_PDF_KEY_ = 'SafetyPdfSent';   // Settings: { at: ISO date, sig: what the plan said }
var SAFETY_PDF_DAYS_ = 85;               // every third monthly email

/** The plan's sections, from the same lists the app loads (WebApp.js loadAllData); null if it can't be worked out. */
function safetyPlanForPdf_() {
  var take = function (fn) { try { return fn() || []; } catch (e) { log('Safety plan PDF: ' + (fn.name || 'list') + ' skipped: ' + e.message); return []; } };
  var settings = {};
  try { settings = getAllSettings() || {}; } catch (e) { settings = {}; }
  var raw = {
    members: take(getAllFamilyMembers), banks: take(getAllBankAccounts), investmentAccounts: take(getAllInvestmentAccounts),
    mfPortfolios: take(getAllPortfoliosStrict_), mfHoldings: take(getAllMFHoldings), mfTransactions: take(getAllMFTransactions),
    goalList: take(getAllGoals), goalPortfolioMappings: take(function getGoalMappings() { return getGoalPortfolioMappings(); }),
    insurancePolicies: take(getAllInsurancePolicies), liabilityList: take(getAllLiabilities), otherInvList: take(getAllInvestmentsStrict_),
    stockPortfolios: take(getAllStockPortfoliosStrict_), stockHoldings: take(getAllStockHoldingsData), stockTransactions: take(getAllStockTransactionsData),
    assetAllocations: take(getAllAssetAllocationsData), settings: settings
  };
  var owner = '';
  try { owner = Session.getEffectiveUser().getEmail() || ''; } catch (e) { owner = ''; }
  return cfGoalsEngine_().safety(JSON.parse(JSON.stringify(raw)), Date.now(), owner);
}

/** Is a new copy due? Always on a send asked for by hand; else the first time, every 85 days, or when the plan changed. */
function safetyPdfDue_(reportType, sig) {
  if (reportType === 'manual') return true;
  var last = {};
  try { last = JSON.parse(getSetting(SAFETY_PDF_KEY_) || '{}') || {}; } catch (e) { last = {}; }
  if (!last.at) return true;
  var days = (Date.now() - new Date(last.at).getTime()) / 864e5;
  return !(days < SAFETY_PDF_DAYS_) || (!!sig && last.sig !== sig);
}

function recordSafetyPdf_(sig) {
  try { updateSetting(SAFETY_PDF_KEY_, JSON.stringify({ at: new Date().toISOString(), sig: String(sig || '') })); } catch (e) { log('Safety plan PDF: not recorded: ' + e.message); }
}

/** The PDF itself (a Blob), or null. sp: safetyPlanForPdf_() */
function safetyPdfBlob_(sp) {
  if (!sp) return null;
  var name = 'Family safety plan - ' + sp.family + ' - ' + sp.month;
  return Utilities.newBlob(safetyPdfHTML_(sp), MimeType.HTML, name + '.html').getAs(MimeType.PDF).setName(name + '.pdf');
}

// ── the page: plain tables and inline styles, which Google's PDF converter keeps as they are ──
var SPDF_TONE_ = { ro: '#e11d48', em: '#059669', vi: '#7c3aed', am: '#b45309', bl: '#2563eb', '': '#0f172a' };
// each kind of section's colour (its top line, its step numbers)
var SPDF_TONE_OF_ = { hospital: 'ro', income: 'am', term: 'em', nocover: 'am', money: 'em', docs: 'bl' };

function spdfEsc_(s) { return _escHtml(String(s == null ? '' : s)); }
function spdfNote_(s) { return _maskSecrets(spdfEsc_(s)); }
function spdfTel_(n) { var t = String(n || '').trim(); return t ? '<a href="' + _telHref(t) + '" style="color:#047857;font-weight:700;text-decoration:none;white-space:nowrap">' + spdfEsc_(t) + '</a>' : ''; }

/** a small-capitals label */
function spdfLab_(t, top) { return '<div style="font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin:' + (top == null ? 14 : top) + 'px 0 6px">' + t + '</div>'; }

/** a bar split into coloured parts, with each part named under it */
function spdfSplit_(sp) {
  if (!sp || !sp.parts || !sp.parts.length) return '';
  var total = sp.parts.reduce(function (t, p) { return t + (p.amount || 0); }, 0) || 1;
  var h = '<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;border-collapse:collapse"><tr>'
    + '<td style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.6px;padding-bottom:5px">' + spdfEsc_(sp.label) + '</td>'
    + '<td align="right" style="font-size:11px;font-weight:700;color:#0f172a;padding-bottom:5px">' + spdfEsc_(sp.total) + '</td></tr></table>';
  h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr>';
  sp.parts.forEach(function (p) {
    var w = Math.max(1, Math.round((p.amount || 0) / total * 100));
    h += '<td style="width:' + w + '%;height:8px;background:' + SPDF_TONE_[p.tone || ''] + ';font-size:1px;line-height:1px">&nbsp;</td>';
  });
  h += '</tr></table><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:6px"><tr>';
  sp.parts.forEach(function (p) {
    h += '<td style="font-size:10.5px;color:#475569;padding-right:10px"><span style="color:' + SPDF_TONE_[p.tone || ''] + ';font-size:12px">&#9632;</span> '
      + spdfEsc_(p.label) + ' <b style="color:#0f172a">' + spdfEsc_(p.value) + '</b></td>';
  });
  return h + '</tr></table>';
}

/** numbered steps: the number, what to do and why, the number that goes with it */
function spdfSteps_(steps, tone) {
  var col = SPDF_TONE_[tone || 'ro'];
  var h = '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:10px">';
  (steps || []).forEach(function (s, i) {
    var bt = i ? 'border-top:1px solid #eef2f7;' : '';
    var body = '<div style="font-size:12px;font-weight:700;color:#0f172a">' + spdfEsc_(s.title) + '</div>'
      + (s.text ? '<div style="font-size:11px;color:#475569;line-height:1.5;margin-top:2px">' + spdfNote_(s.text) + '</div>' : '');
    if (s.call) body += '<div style="font-size:11px;margin-top:3px">Call ' + spdfTel_(s.call) + '</div>';
    if (s.link && s.link.href) body += '<div style="font-size:11px;margin-top:3px"><a href="' + spdfEsc_(s.link.href) + '" style="color:#047857;font-weight:700">' + spdfEsc_(s.link.text) + '</a></div>';
    if (s.compare) {
      var win = function (k) { return s.compare.win === k ? 'border:1px solid #059669;background:#ecfdf5' : 'border:1px solid #e2e8f0;background:#ffffff'; };
      body += '<table cellspacing="0" cellpadding="0" style="border-collapse:separate;border-spacing:0;margin-top:6px"><tr>'
        + '<td style="' + win('close') + ';padding:5px 9px;font-size:10.5px;color:#475569"><b style="color:#0f172a">Close: ' + spdfEsc_(s.compare.close) + '</b><br>once, no risk</td><td style="width:6px"></td>'
        + '<td style="' + win('keep') + ';padding:5px 9px;font-size:10.5px;color:#475569"><b style="color:#0f172a">Keep: ' + spdfEsc_(s.compare.keep) + '</b><br>set aside at 7% to pay the ' + spdfEsc_(s.compare.keepWhat) + '</td></tr></table>';
    }
    (s.notes || []).forEach(function (n) { body += '<div style="font-size:10.5px;color:#64748b;line-height:1.5;margin-top:3px">' + spdfNote_(n) + '</div>'; });
    h += '<tr style="page-break-inside:avoid">'
      + '<td style="' + bt + 'width:26px;vertical-align:top;padding:8px 0"><div style="width:18px;height:18px;line-height:18px;border-radius:9px;background:' + col + ';color:#ffffff;font-size:10px;font-weight:700;text-align:center">' + (i + 1) + '</div></td>'
      + '<td style="' + bt + 'vertical-align:top;padding:8px 10px 8px 0">' + body + '</td>'
      + '<td align="right" style="' + bt + 'vertical-align:top;padding:8px 0;white-space:nowrap">' + (s.value ? '<div style="font-size:12px;font-weight:700;color:#0f172a">' + spdfEsc_(s.value) + '</div>' : '')
      + (s.valueSub ? '<div style="font-size:10px;color:#64748b">' + spdfEsc_(s.valueSub) + '</div>' : '') + '</td></tr>';
  });
  return h + '</table>';
}

/** rows of what, whose, a detail, and the amount */
function spdfRows_(rows) {
  var h = '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">';
  (rows || []).forEach(function (r, i) {
    var bt = i ? 'border-top:1px solid #eef2f7;' : '';
    h += '<tr style="page-break-inside:avoid"><td style="' + bt + 'vertical-align:top;padding:6px 10px 6px 0"><div style="font-size:11.5px;font-weight:600;color:#0f172a">' + spdfEsc_(r.title)
      + (r.who ? ' <span style="font-weight:400;color:#64748b">&middot; ' + spdfEsc_(r.who) + '</span>' : '') + '</div>'
      + (r.sub ? '<div style="font-size:10.5px;color:#64748b;margin-top:1px">' + spdfNote_(r.sub) + '</div>' : '') + '</td>'
      + '<td align="right" style="' + bt + 'vertical-align:top;padding:6px 0;font-size:11.5px;font-weight:700;color:' + (r.tone === 'ro' ? '#be123c' : '#0f172a') + ';white-space:nowrap">' + spdfEsc_(r.value || '') + '</td></tr>';
  });
  return h + '</table>';
}

/** one section: its heading with the big number, a note, the stats, the split, then its steps or rows */
function spdfSection_(s) {
  var tone = SPDF_TONE_OF_[s.icon] || '';
  var h = '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;border:1px solid #e2e8f0;border-top:3px solid ' + SPDF_TONE_[tone] + ';border-radius:8px;margin:0 0 14px;page-break-inside:auto"><tr><td style="padding:12px 14px">';
  h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr>'
    + '<td style="vertical-align:top"><div style="font-size:15px;font-weight:800;color:#0f172a">' + spdfEsc_(s.title) + '</div>'
    + (s.sub ? '<div style="font-size:11px;color:#64748b;margin-top:2px">' + spdfEsc_(s.sub) + '</div>' : '') + '</td>';
  if (s.big) h += '<td align="right" style="vertical-align:top;white-space:nowrap"><div style="font-size:16px;font-weight:800;color:' + SPDF_TONE_[s.big.tone || (s.icon === 'term' ? 'em' : '')] + '">' + spdfEsc_(s.big.value) + '</div>'
    + '<div style="font-size:10px;color:#64748b">' + spdfEsc_(s.big.label) + '</div></td>';
  else if (s.call) h += '<td align="right" style="vertical-align:top;font-size:11px;white-space:nowrap">Helpline<br>' + spdfTel_(s.call) + '</td>';
  h += '</tr></table>';
  if (s.note) h += '<div style="margin-top:10px;background:#fffbeb;border-left:3px solid #b45309;padding:7px 10px;font-size:11px;color:#78350f;line-height:1.5">' + spdfNote_(s.note) + '</div>';
  if (s.stats && s.stats.length) {
    h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:10px;background:#f8fafc"><tr>';
    s.stats.forEach(function (st, i) {
      h += '<td style="width:' + Math.floor(100 / s.stats.length) + '%;padding:8px 10px;vertical-align:top;' + (i ? 'border-left:1px solid #e2e8f0;' : '') + '"><div style="font-size:9.5px;color:#64748b;font-weight:600">' + spdfEsc_(st.label) + '</div>'
        + '<div style="font-size:13px;font-weight:800;color:' + SPDF_TONE_[st.tone || ''] + ';margin-top:2px">' + spdfEsc_(st.value) + '</div></td>';
    });
    h += '</tr></table>';
  }
  if (s.split) h += spdfSplit_(s.split);
  if (s.steps) h += spdfSteps_(s.steps, tone === 'em' ? 'em' : tone);
  if (s.rows) h += '<div style="margin-top:8px">' + spdfRows_(s.rows) + '</div>';
  if (s.groups) s.groups.forEach(function (g) {
    h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:12px;border-bottom:1px solid #e2e8f0"><tr>'
      + '<td style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.6px;padding-bottom:4px">' + spdfEsc_(g.title) + '</td>'
      + '<td align="right" style="font-size:11px;font-weight:700;color:#0f172a;padding-bottom:4px">' + spdfEsc_(g.total || '') + '</td></tr></table>' + spdfRows_(g.rows)
      + (g.hint ? '<div style="font-size:10px;color:#64748b;margin-top:2px">' + spdfEsc_(g.hint) + '</div>' : '');
  });
  if (s.key === 'docs') h += spdfDocs_(s);
  if (s.foot) h += '<div style="margin-top:8px;background:#fff1f2;padding:7px 10px;font-size:11px;color:#9f1239">' + spdfEsc_(s.foot) + '</div>';
  return h + '</td></tr></table>';
}

/** Documents: each person's papers in the folder (with links), what is still missing, and where the originals are */
function spdfDocs_(s) {
  var h = '';
  if (s.folder) h += '<div style="margin-top:8px;font-size:11.5px"><a href="' + spdfEsc_(s.folder) + '" style="color:#047857;font-weight:700">Open the family documents folder</a>'
    + ' <span style="color:#64748b">in Google Drive' + (s.counts && s.counts.need ? ' &middot; ' + s.counts.have + ' of ' + s.counts.need + ' needed papers are in it' : '') + '</span></div>';
  (s.people || []).forEach(function (p) {
    h += spdfLab_(spdfEsc_(p.name), 12);
    var cells = (p.docs || []).map(function (d) { return '<span style="color:#059669">&#9679;</span> <a href="' + spdfEsc_(d.href) + '" style="color:#0f172a;text-decoration:none">' + spdfEsc_(d.label) + '</a>'; })
      .concat((p.missing || []).map(function (l) { return '<span style="color:#94a3b8">&#9675; ' + spdfEsc_(l) + ' &middot; not in the folder yet</span>'; }));
    h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">';
    for (var i = 0; i < cells.length; i += 2) {
      h += '<tr><td style="width:50%;font-size:11px;padding:2px 8px 2px 0;vertical-align:top">' + cells[i] + '</td><td style="width:50%;font-size:11px;padding:2px 0;vertical-align:top">' + (cells[i + 1] || '') + '</td></tr>';
    }
    h += '</table>';
  });
  if (s.places && s.places.length) {
    h += spdfLab_('Where the originals are', 14) + spdfRows_(s.places.map(function (pl) {
      return { title: pl.label, sub: pl.text || 'Not written down yet', value: '' };
    }));
  }
  return h;
}

/** the logo as a data: link (the converter then needs no download); '' if it can't be read */
function spdfLogo_() {
  try {
    var r = UrlFetchApp.fetch(CF_LOGO_MARK_, { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) return 'data:image/png;base64,' + Utilities.base64Encode(r.getBlob().getBytes());
  } catch (e) { log('Safety plan PDF: logo skipped: ' + e.message); }
  return '';
}

/** The whole PDF page */
function safetyPdfHTML_(sp) {
  var logo = spdfLogo_();
  var h = '<html><head><meta charset="utf-8"><style>@page{size:A4;margin:14mm 12mm}body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0}a{color:#047857}</style></head><body>';
  // the header: the app's name, what this is and whose, and why it matters
  h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#0a0f1f"><tr>'
    + '<td style="padding:12px 14px;vertical-align:middle">' + (logo ? '<img src="' + logo + '" width="50" height="24" alt="" style="vertical-align:middle;border:0"> ' : '')
    + '<span style="font-size:15px;font-weight:700;color:#e2e8f0;vertical-align:middle">Capital <span style="color:#34d399">Friends</span></span></td>'
    + '<td align="right" style="padding:12px 14px;vertical-align:middle;color:#cbd5e1;font-size:11px">Family safety plan<br><b style="color:#ffffff;font-size:12px">' + spdfEsc_(sp.family) + ' &middot; ' + spdfEsc_(sp.month) + '</b></td></tr></table>';
  h += '<div style="margin:12px 2px 12px;font-size:11.5px;color:#334155;line-height:1.55">What to do on a hard day, worked out from your family&rsquo;s own numbers in Capital Friends. '
    + 'Keep it with your important papers: a new copy comes every three months, and sooner when the plan changes. Passwords, PINs and full account numbers are never in it.</div>';
  // call first, and the documents folder
  if ((sp.contacts && sp.contacts.length) || sp.folder) {
    h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;border:1px solid #e2e8f0;border-top:3px solid #e11d48;border-radius:8px;margin:0 0 14px"><tr><td style="padding:10px 14px">';
    h += '<div style="font-size:15px;font-weight:800;color:#0f172a">Call first</div>';
    h += '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:6px">';
    (sp.contacts || []).forEach(function (c, i) {
      var bt = i ? 'border-top:1px solid #eef2f7;' : '';
      h += '<tr><td style="' + bt + 'padding:6px 0;font-size:12px;font-weight:700;color:#0f172a">' + spdfEsc_(c.name) + '</td>'
        + '<td style="' + bt + 'padding:6px 10px;font-size:11px;color:#64748b">' + spdfNote_(c.who) + '</td>'
        + '<td align="right" style="' + bt + 'padding:6px 0;font-size:12.5px">' + spdfTel_(c.phone) + '</td></tr>';
    });
    if (sp.folder) {
      var bt2 = (sp.contacts || []).length ? 'border-top:1px solid #eef2f7;' : '';
      h += '<tr><td style="' + bt2 + 'padding:6px 0;font-size:12px;font-weight:700;color:#0f172a">Family documents</td>'
        + '<td style="' + bt2 + 'padding:6px 10px;font-size:11px;color:#64748b">' + (sp.folder.opensFor && sp.folder.opensFor.length ? 'Opens for ' + spdfEsc_(sp.folder.opensFor.join(', ')) : 'In Google Drive') + '</td>'
        + '<td align="right" style="' + bt2 + 'padding:6px 0;font-size:11.5px"><a href="' + spdfEsc_(sp.folder.url) + '" style="color:#047857;font-weight:700">Open the folder</a></td></tr>';
    }
    h += '</table></td></tr></table>';
  }
  (sp.sections || []).forEach(function (s) { h += spdfSection_(s); });
  h += '<div style="font-size:10px;color:#64748b;line-height:1.5;margin:4px 2px 0">' + spdfEsc_(sp.foot) + ' Made by Capital Friends from your own Google Sheet on '
    + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd MMM yyyy') + '. The plan in the app is always the latest: ' + '<a href="' + CF_SAFETY_URL_ + '">' + CF_SAFETY_URL_.replace('https://', '') + '</a></div>';
  return h + '</body></html>';
}

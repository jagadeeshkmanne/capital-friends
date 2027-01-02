/**
 * EmailTemplate.js — Family Wealth Dashboard HTML Email (Light Professional Theme)
 *
 * buildDashboardPDFHTML(data)  — Light-themed HTML matching email preview
 * buildSimpleEmailBody(...)    — Compact email body with financial highlights
 */

// ── Helpers ──

var _imageBase64Cache = {};

function _getImageBase64(url) {
  if (_imageBase64Cache[url]) return _imageBase64Cache[url];
  try {
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return '';
    var b = r.getBlob();
    var uri = 'data:' + (b.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(b.getBytes());
    _imageBase64Cache[url] = uri;
    return uri;
  } catch (e) { return ''; }
}

function _escHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function _fmtDate(ds) {
  if (!ds) return '-';
  try {
    var d = new Date(ds);
    if (isNaN(d.getTime())) return String(ds);
    return Utilities.formatDate(d, 'Asia/Kolkata', 'dd MMM yyyy');
  } catch (e) { return String(ds); }
}

function _fmtCur(amount) { return formatEmailCurrency(amount); }
/** Money lent or borrowed from family or friends: when the next money is due, in words, as the app says it
    (a row of d.lending: plan, monthly, dueOn, late, missed, inDays, soon) */
function _lendDue(x) {
  if (!x) return '';
  var m = x.plan === 'monthly' && x.monthly > 0 ? formatEmailRupees(x.monthly) + ' a month' : '';
  if (!x.dueOn) return m || 'no fixed date';
  var pre = m ? m + ' &middot; ' : '';
  if (x.late > 0) return pre + (x.missed > 1 ? x.missed + ' payments late' : x.late + ' day' + (x.late === 1 ? '' : 's') + ' late');
  if (x.inDays === 0) return pre + 'due today';
  if (x.soon) return pre + 'due in ' + x.inDays + ' day' + (x.inDays === 1 ? '' : 's');
  return pre + (x.plan === 'monthly' ? 'next ' : 'due ') + _fmtDate(x.dueOn);
}
/** its row in d.lending (lent or borrowed) by id, or null */
function _lendRow(d, kind, id) {
  var l = d && d.lending && d.lending[kind];
  for (var i = 0; l && i < l.length; i++) if (l[i].id === id) return l[i];
  return null;
}
function _plColor(v) { return v >= 0 ? '#059669' : '#dc2626'; }
function _plSign(v) { return v >= 0 ? '+' : ''; }

// Emails can be forwarded or read on shared devices: never print full PAN / mobile.
function _maskPan(p) { p = String(p || '').trim(); return p.length >= 6 ? p.slice(0, 2) + 'XXXXX' + p.slice(-3) : (p ? 'XXXX' : '-'); }
function _maskMobile(m) { m = String(m || '').replace(/\D/g, ''); return m.length >= 4 ? 'XXXXXX' + m.slice(-4) : '-'; }

// email: first letter + dots + last letter before @ (j•••••h@gmail.com); ids: last 4 only (XXXX-7731)
function _maskEmail(e) { e = String(e || '').trim(); var at = e.indexOf('@'); if (at < 1) return e ? '•••' : '-'; var u = e.slice(0, at); return (u.length <= 2 ? u.charAt(0) + '•' : u.charAt(0) + '•••••' + u.charAt(u.length - 1)) + e.slice(at); }
function _maskId(v) { v = String(v || '').trim(); if (!v) return '-'; return v.length > 4 ? 'XXXX-' + v.slice(-4) : 'XXXX'; }
var _APP_LINK = 'https://capitalfriends.in/?from=email';
function _maskedNote(what) {
  return '<div style="font-size:12px;color:#64748b;margin:-8px 0 18px 2px">&#128274; ' + what + ' are masked in this email. <a href="' + _APP_LINK + '" style="color:#059669;font-weight:700;text-decoration:none">Open Capital Friends</a> to see the full details.</div>';
}
function _appCard() {
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;margin-top:6px"><tbody>';
  h += '<tr><td style="padding:16px 18px 0 18px;text-align:center"><img src="https://capitalfriends.in/email/directory.png" width="420" alt="" style="display:block;width:100%;max-width:420px;height:auto;margin:0 auto;border:0"></td></tr>';
  h += '<tr><td style="padding:6px 18px 0 18px;text-align:center"><div style="font-size:15px;font-weight:700;color:#0f172a">The complete record is in the app</div><div style="font-size:12.5px;color:#64748b;line-height:1.55;margin-top:4px">Full account numbers, client IDs, PAN and contact details, for every member, kept in your own Google Drive. Sign in with the family Google account.</div></td></tr>';
  h += '<tr><td style="padding:14px 18px 18px 18px;text-align:center"><table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tbody><tr><td style="background:#10b981;border-radius:8px"><a href="' + _APP_LINK + '" style="display:inline-block;padding:11px 24px;font-size:13.5px;font-weight:700;color:#06281b;text-decoration:none">Open Capital Friends &rarr;</a></td></tr></tbody></table></td></tr>';
  h += '</tbody></table>';
  return h;
}

function _maskAadhar(a) {
  if (!a) return '-';
  var s = String(a).replace(/\D/g, '');
  return s.length >= 4 ? 'XXXX-XXXX-' + s.slice(-4) : s;
}

function _fmtCurShort(amount) {
  if (!amount || isNaN(amount)) return '\u20B90';
  var neg = amount < 0, abs = Math.abs(amount), fmt;
  if (abs >= 10000000) { var cr = abs / 10000000; fmt = '\u20B9' + (cr >= 100 ? cr.toFixed(0) : cr.toFixed(cr === Math.floor(cr) ? 0 : 1)) + 'Cr'; }
  else if (abs >= 100000) { var lk = abs / 100000; fmt = '\u20B9' + (lk >= 100 ? lk.toFixed(0) : lk.toFixed(lk === Math.floor(lk) ? 0 : 1)) + 'L'; }
  else if (abs >= 1000) { var k = abs / 1000; fmt = '\u20B9' + (k >= 100 ? k.toFixed(0) : k.toFixed(k === Math.floor(k) ? 0 : 1)) + 'K'; }
  else fmt = '\u20B9' + abs.toFixed(0);
  return neg ? '-' + fmt : fmt;
}

function _hexBg(hex, alpha) {
  var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

// ── Light Theme Constants ──

var _ASSET_COLORS = {
  Equity: '#7c3aed', Debt: '#2563eb', Gold: '#d97706', Commodities: '#d97706',
  'Real Estate': '#f97316', Hybrid: '#6366f1', Cash: '#94a3b8', Other: '#94a3b8'
};
var _MEMBER_COLORS = ['#7c3aed', '#db2777', '#2563eb', '#d97706', '#059669', '#dc2626'];

var _QUEST_CONFIG = {
  'Health Insurance': { sev: 'CRITICAL', col: '#dc2626', title: 'No Health Insurance', desc: 'Get minimum \u20B95L coverage per family member. \u20B910L+ recommended for comprehensive protection.' },
  'Term Insurance': { sev: 'CRITICAL', col: '#dc2626', title: 'No Term Insurance', desc: 'Get 10-15x annual income as term cover. Critical for family financial security.' },
  'Emergency Fund': { sev: 'WARNING', col: '#d97706', title: 'No Emergency Fund', desc: 'Build 6-12 months of expenses as emergency fund before investing.' },
  'Family Awareness': { sev: 'WARNING', col: '#d97706', title: 'Family Not Aware of Finances', desc: 'Share this report with your family. Ensure at least one family member knows all account details.' },
  'Will': { sev: 'WARNING', col: '#d97706', title: 'Registered Will Not Created', desc: 'Create a registered Will for smooth asset transfer. One-time cost \u20B95,000\u201310,000.' },
  'Nominees': { sev: 'WARNING', col: '#d97706', title: 'Nominees Not Updated', desc: 'Add/update nominees on all bank accounts, investments, insurance, PF, PPF.' },
  'Goals': { sev: 'WARNING', col: '#d97706', title: 'Financial Goals Not Set', desc: 'Set clear financial goals with target amounts and dates to track progress.' }
};

// Section header helper
function _secH(label, accent, badge) {
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:16px"><tbody><tr>';
  h += '<td style="width:3px"><div style="width:3px;height:14px;background:' + accent + ';border-radius:2px"></div></td>';
  h += '<td style="padding-left:10px;font-size:13px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:1.5px">' + _escHtml(label) + '</td>';
  if (badge) h += '<td align="right">' + badge + '</td>';
  h += '</tr></tbody></table>';
  return h;
}


// ── In an emergency: for each health and life policy, whom to call, where the papers are, the holder's own note and
// the plain steps. The steps hold for any insurer (no company's own process); the contacts are what the holder added
// in the app's policy form (the policy's Dynamic Fields: agentName, agentPhone, helpline, papersAt, familyNote).
var _SOS_STEPS = {
  health: [
    ['Ask for cashless', 'At a network hospital, show the health card or e-card and a photo ID at the insurance (TPA) desk.'],
    ['Call the claim helpline', 'Call early, and write down the claim number.'],
    ['Not cashless?', 'Pay, keep every original bill and report, and claim within the time the policy allows.']
  ],
  life: [
    ['Tell the insurer', 'On the claim helpline, at a branch or on their website. The agent can help.'],
    ['Keep the papers ready', 'Death certificate, the policy, the nominee\'s photo ID and address proof, a cancelled cheque. After an accident: the FIR too.'],
    ['Submit the claim', 'On the insurer\'s claim form, and keep the claim number. Delayed? Their grievance team, then the Ombudsman.']
  ]
};
function _sosKind(t) {
  t = String(t || '').toLowerCase();
  if (t === 'health' || t === 'health insurance') return 'health';
  if (t === 'term life' || t === 'life insurance' || t === 'term') return 'life';
  return '';
}
function _telHref(n) { return 'tel:' + String(n || '').replace(/(?!^\+)[^\d]/g, ''); }

// one look for the whole section: small-capital labels, rows with a thin line between them, equal columns
var _SOS_LAB = 'font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:1px';
function _sosLabel(t, top) { return '<div style="' + _SOS_LAB + ';margin:' + (top == null ? 20 : top) + 'px 0 8px">' + t + '</div>'; }
function _sosInitials(n) {
  var w = String(n || '').replace(/^(mr|mrs|ms|dr)\.?\s+/i, '').trim().split(/\s+/);
  return (((w[0] || '')[0] || '') + (w.length > 1 ? (w[w.length - 1][0] || '') : '')).toUpperCase();
}
var _SOS_NONE = '<span style="color:#94a3b8;font-weight:500">Not added</span>';

/** Whom to call first: a tile each, two to a row, the same height side by side. */
function _sosContacts(contacts) {
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
  for (var i = 0; i < contacts.length; i += 2) {
    if (i) h += '<tr><td colspan="3" style="height:10px;line-height:10px;font-size:0">&nbsp;</td></tr>';
    h += '<tr>';
    for (var j = i; j < i + 2; j++) {
      if (j > i) h += '<td style="width:4%;font-size:0">&nbsp;</td>';
      var c = contacts[j];
      if (!c) { h += '<td style="width:48%"></td>'; continue; }
      var ph = String(c.phone || '').trim();
      h += '<td style="width:48%;vertical-align:top;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px">'
        + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
        + '<td style="width:46px;vertical-align:top"><div style="width:36px;height:36px;line-height:36px;border-radius:50%;background:#ffe4e6;color:#e11d48;font-size:13px;font-weight:700;text-align:center">' + _escHtml(_sosInitials(c.name)) + '</div></td>'
        + '<td style="vertical-align:top"><div style="font-size:14px;font-weight:700;color:#1e293b">' + _escHtml(String(c.name).trim()) + '</div>'
        + '<div style="font-size:12px;color:#64748b;line-height:1.45;margin-top:1px">' + (c.who ? _escHtml(String(c.who).trim()) : '&nbsp;') + '</div>'
        + (ph ? '<a href="' + _telHref(ph) + '" style="display:inline-block;margin-top:6px;font-size:15px;font-weight:700;color:#059669;text-decoration:none;white-space:nowrap">&#128222; ' + _escHtml(ph) + '</a>'
          : '<div style="margin-top:6px;font-size:12px;color:#94a3b8">No phone number added</div>')
        + '</td></tr></tbody></table></td>';
    }
    h += '</tr>';
  }
  return h + '</tbody></table>';
}

/** Rows of icon | label | what it is, with a thin line between them. */
function _sosRows(rows) {
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate"><tbody>';
  for (var i = 0; i < rows.length; i++) {
    var bt = i ? 'border-top:1px solid #f1f5f9;' : '';
    h += '<tr><td style="' + bt + 'width:24px;padding:10px 0 10px 14px;vertical-align:top;font-size:15px;line-height:20px">' + rows[i][0] + '</td>'
      + '<td style="' + bt + 'width:160px;padding:10px 12px 10px 10px;vertical-align:top;font-size:13px;font-weight:700;color:#1e293b;line-height:20px">' + rows[i][1] + '</td>'
      + '<td style="' + bt + 'padding:10px 14px 10px 0;vertical-align:top;font-size:13px;color:#475569;line-height:20px">' + rows[i][2] + '</td></tr>';
  }
  return h + '</tbody></table>';
}

/** The three steps: a number, what to do, and one line on how. */
function _sosSteps(kind) {
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
  for (var i = 0; i < _SOS_STEPS[kind].length; i++) {
    var s = _SOS_STEPS[kind][i], bt = i ? 'border-top:1px solid #f1f5f9;' : '';
    h += '<tr><td style="' + bt + 'width:32px;padding:9px 0;vertical-align:top"><div style="width:22px;height:22px;line-height:22px;border-radius:50%;background:#e11d48;color:#ffffff;font-size:12px;font-weight:700;text-align:center">' + (i + 1) + '</div></td>'
      + '<td style="' + bt + 'width:160px;padding:9px 12px 9px 0;vertical-align:top;font-size:13px;font-weight:700;color:#1e293b;line-height:22px">' + _escHtml(s[0]) + '</td>'
      + '<td style="' + bt + 'padding:10px 0 9px;vertical-align:top;font-size:13px;color:#475569;line-height:20px">' + _escHtml(s[1]) + '</td></tr>';
  }
  return h + '</tbody></table>';
}

/** One health or term policy: its facts in a row, whom to call and where the papers are side by side, the holder's note, the steps. */
function _sosPolicy(p, memNames, kind, holder, withNote) {
  var df = p.dynamicFields || {};
  var str = function (v) { return String(v == null ? '' : v).trim(); };
  var agentName = str(df.agentName), agentPhone = str(df.agentPhone), helpline = str(df.helpline), papers = str(df.papersAt), note = str(df.familyNote);
  var nominee = memNames[p.nominee] || p.nominee || '';
  var cover = parseFloat(p.sumAssured) || 0;
  var health = kind === 'health', col = health ? '#059669' : '#7c3aed';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;margin-bottom:12px"><tbody><tr><td style="padding:14px 16px">';
  // the policy, its kind and its cover
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="vertical-align:middle"><span style="font-size:15px;font-weight:700;color:#1e293b">' + (health ? '&#127973;' : '&#128737;&#65039;') + ' ' + _escHtml(p.policyName || p.policyType) + '</span>'
    + ' <span style="background:' + _hexBg(col, 0.1) + ';color:' + col + ';font-size:11px;font-weight:700;padding:2px 7px;border-radius:4px;white-space:nowrap">' + (health ? 'Health' : 'Term life') + '</span></td>'
    + (cover ? '<td align="right" style="vertical-align:middle;white-space:nowrap;padding-left:10px"><span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px">Cover&nbsp;</span><span style="font-size:15px;font-weight:700;color:#1e293b">' + _fmtCur(cover) + '</span></td>' : '')
    + '</tr></tbody></table>';
  // what the claim desk asks first: the insurer, the policy number, who is insured, the nominee
  var facts = [['Insurer', _escHtml(p.company || '')], ['Policy no.', p.policyNumber ? '<span style="font-family:monospace">' + _escHtml(String(p.policyNumber)) + '</span>' : ''],
    ['Insured', _escHtml(p.insuredMember || '')], ['Nominee', _escHtml(nominee)]];
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:12px;background:#f8fafc;border-radius:8px"><tbody><tr>';
  for (var f = 0; f < facts.length; f++) {
    h += '<td style="width:25%;vertical-align:top;padding:9px 12px;' + (f ? 'border-left:1px solid #e2e8f0;' : '') + '">'
      + '<div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">' + facts[f][0] + '</div>'
      + '<div style="font-size:13px;font-weight:600;color:#1e293b;line-height:1.4">' + (facts[f][1] || _SOS_NONE) + '</div></td>';
  }
  h += '</tr></tbody></table>';
  // whom to call | where the papers are
  var calls = [];
  if (agentPhone) calls.push([agentPhone, _escHtml(agentName || 'The agent') + ' &middot; agent']);
  if (helpline) calls.push([helpline, _escHtml(p.company || 'Insurer') + ' claim helpline']);
  var callH = '';
  for (var c = 0; c < calls.length; c++) {
    callH += '<div style="' + (c ? 'margin-top:8px' : '') + '"><a href="' + _telHref(calls[c][0]) + '" style="font-size:14px;font-weight:700;color:#059669;text-decoration:none;white-space:nowrap">&#128222; ' + _escHtml(calls[c][0]) + '</a>'
      + '<div style="font-size:12px;color:#64748b;margin-top:1px">' + calls[c][1] + '</div></div>';
  }
  if (!callH) callH = '<div style="font-size:12.5px;color:#475569;line-height:1.5">The number on the ' + (health ? 'health card or the policy' : 'policy') + ', or on ' + _escHtml(p.company || 'the insurer') + '\'s own website. Fake helplines are common in search results.</div>';
  var papersH = /^https?:\/\/\S+$/i.test(papers) ? '<a href="' + _escHtml(papers) + '" style="font-size:13px;font-weight:700;color:#059669;text-decoration:none">Open the policy papers &rsaquo;</a>'
    : papers ? '<div style="font-size:13px;color:#1e293b;line-height:1.5;white-space:pre-wrap">' + _maskSecrets(_escHtml(papers)) + '</div>'
    : '<div style="font-size:13px">' + _SOS_NONE + '</div>';
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px"><tbody><tr>'
    + '<td style="width:50%;vertical-align:top;padding-right:14px"><div style="' + _SOS_LAB + ';margin-bottom:8px">Call to claim</div>' + callH + '</td>'
    + '<td style="width:50%;vertical-align:top;padding-left:14px;border-left:1px solid #e2e8f0"><div style="' + _SOS_LAB + ';margin-bottom:8px">Where the papers are</div>' + papersH + '</td>'
    + '</tr></tbody></table>';
  if (note) {
    h += '<div style="margin-top:14px;background:#f0fdf4;border-left:3px solid #059669;border-radius:0 8px 8px 0;padding:9px 12px;font-size:13px;color:#1e293b;line-height:1.5;white-space:pre-wrap">'
      + '<b style="color:#047857">' + (!withNote && holder ? _escHtml(holder) + '&rsquo;s note: ' : 'Note: ') + '</b>' + _maskSecrets(_escHtml(note)) + '</div>';
  }
  h += _sosLabel(health ? 'If someone is in hospital' : 'To claim the term cover', 16) + _sosSteps(kind);
  return h + '</td></tr></tbody></table>';
}

// The family's safety plan (Capital Friends > Safety plan) opens "In an emergency": whom to call first, the family
// documents folder in Google Drive, the notes the family wrote (where the original Will is), and a link to the plan
// itself (what to do if someone is in hospital or an income stops). Passwords and PINs never belong in it; long numbers
// (account, card, Aadhaar) and PANs are masked here in case one was typed in.
var _SOS_CARD_STYLE = 'background:#ffffff;border:1px solid #e2e8f0;border-top:4px solid #e11d48;border-radius:12px;margin-bottom:20px;';
var CF_SAFETY_URL_ = 'https://capitalfriends.in/accounts/safety';
function _safetyBlock(sp, holder) {
  sp = sp || {};
  var contacts = (sp.contacts || []).filter(function (c) { return c && String(c.name || '').trim(); });
  var h = _sosLabel('Call first', 0);
  if (contacts.length) h += _sosContacts(contacts);
  else {
    h += '<div style="font-size:13px;color:#475569;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:12px 14px;line-height:1.55">Not added yet. '
      + (holder ? _escHtml(holder) + ', add' : 'Add') + ' the people your family should call first in Capital Friends &rsaquo; Safety plan.</div>';
  }
  var rows = [], pl = sp.places || {};
  if (String(pl.will || '').trim()) rows.push(['&#128220;', 'The original Will', _maskSecrets(_escHtml(String(pl.will).trim()))]);
  if (String(pl.devices || '').trim()) rows.push(['&#128241;', 'Phone and email', _maskSecrets(_escHtml(String(pl.devices).trim()))]);
  if (sp.folder && sp.folder.id) {
    rows.push(['&#128193;', 'Family documents', '<a href="https://drive.google.com/drive/folders/' + encodeURIComponent(sp.folder.id) + '" style="color:#059669;font-weight:700;text-decoration:none;white-space:nowrap">Open the folder &rsaquo;</a>'
      + ' <span style="color:#64748b">PAN, Aadhaar, policies, property papers</span>']);
  }
  if (rows.length) h += _sosLabel('Where things are') + _sosRows(rows);
  // the whole plan, step by step, in the app
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;background:#fff1f2;border-radius:10px"><tbody><tr>'
    + '<td style="padding:12px 14px;vertical-align:middle;font-size:12.5px;color:#475569;line-height:1.5"><b style="font-size:13px;color:#1e293b">The family safety plan</b><br>Step by step: a hospital stay, an income that stops, the term cover, where the money is.'
    + (sp.pdf ? '<br><b style="color:#be123c">Attached to this email as a PDF:</b> keep it with your important papers.' : '') + '</td>'
    + '<td align="right" style="padding:12px 14px 12px 0;vertical-align:middle;white-space:nowrap"><a href="' + CF_SAFETY_URL_ + '" style="display:inline-block;background:#e11d48;color:#ffffff;padding:9px 14px;border-radius:8px;font-size:13px;font-weight:700;text-decoration:none">Open the plan &rsaquo;</a></td>'
    + '</tr></tbody></table>';
  return h;
}

/** Masks what should never be in an email: PANs, and long numbers like account, card and Aadhaar numbers (not phone numbers or 1800 helplines). */
function _maskSecrets(s) {
  return String(s)
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;')
    .replace(/\d(?:[ -]?\d){10,18}/g, function (m) { var dg = m.replace(/\D/g, ''); return /^1(800|860)/.test(dg) ? m : '&bull;&bull;&bull;&bull;' + dg.slice(-4); });
}

function _emergencySection(policies, memNames, holder, cardStyle, opts) {
  var list = [];
  for (var i = 0; i < (policies || []).length; i++) if (_sosKind(policies[i].policyType)) list.push(policies[i]);
  var withNote = !!(opts && opts.show);
  if (!list.length && !withNote) return '';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + cardStyle + '"><tbody><tr><td style="padding:20px">';
  h += _secH('In an emergency', '#e11d48', withNote ? '<span style="background:rgba(225,29,72,0.08);color:#e11d48;font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px">IMPORTANT</span>' : '');
  h += '<div style="font-size:13px;color:#475569;line-height:1.5;margin:-6px 0 16px">If ' + (holder ? _escHtml(holder) : 'the policy holder') + ' is in hospital or can&rsquo;t be reached, start here.</div>';
  if (withNote) h += _safetyBlock(opts.safety, holder);
  if (list.length) {
    h += _sosLabel('Insurance: how to claim', withNote ? 22 : 0);
    for (var k = 0; k < list.length; k++) h += _sosPolicy(list[k], memNames, _sosKind(list[k].policyType), holder, withNote);
  }
  if (withNote) h += '<div style="font-size:11.5px;color:#94a3b8;margin-top:4px">Passwords, PINs and full account numbers are never in this email.</div>';
  h += '</td></tr></tbody></table>';
  return h;
}


// ══════════════════════════════════════════════════════════════════════
// MAIN TEMPLATE
// ══════════════════════════════════════════════════════════════════════


// All goals together need more money: the three choices (once, a month, or move SIPs for a year), the optional refill
// when the market is good, and a button to the steps. flat: without its own border (inside the action email's goals card).
function _goalAddBoxHTML(goalAdd, flat, opts) {
  opts = opts || {};   // noHead: the action email has its own heading; noButton: one button at the end of its card
  var h = '';
  var gaAcc = '#7c3aed', gaInk = '#1e293b', gaSoft = '#94a3b8';
  var gaFirst = function (name) { return String(name || '').split(' ')[0]; };
  // inside the action email's numbered steps the three ways are choices, not steps: outlined circles
  var gaCircle = function (n) { return opts.noHead
    ? '<span style="display:inline-block;width:18px;height:18px;border-radius:50%;border:1.5px solid #c4b5fd;color:' + gaAcc + ';font-size:10px;font-weight:700;line-height:18px;text-align:center">' + n + '</span>'
    : '<span style="display:inline-block;width:20px;height:20px;border-radius:50%;background:' + gaAcc + ';color:#ffffff;font-size:11px;font-weight:700;line-height:20px;text-align:center">' + n + '</span>'; };
  var gaRows = [];
  var gaRow = function (title, line, sub, amt, per) {
    var top = gaRows.length ? 'border-top:1px solid #f1f5f9;' : '';
    gaRows.push('<tr><td style="' + top + 'width:28px;padding:12px 0;vertical-align:top">' + gaCircle(gaRows.length + 1) + '</td>'
      + '<td style="' + top + 'padding:12px 10px;vertical-align:top"><div style="font-size:13px;font-weight:600;color:' + gaInk + '">' + title + '</div>'
      + (line ? '<div style="font-size:12px;color:#475569;margin-top:2px;line-height:1.45">' + line + '</div>' : '')
      + (sub ? '<div style="font-size:11px;color:' + gaSoft + ';margin-top:1px;line-height:1.45">' + sub + '</div>' : '') + '</td>'
      + '<td style="' + top + 'padding:12px 0;vertical-align:top;text-align:right;white-space:nowrap"><span style="font-size:15px;font-weight:700;color:' + gaInk + '">' + amt + '</span>'
      + (per ? '<span style="font-size:11px;color:' + gaSoft + '">' + per + '</span>' : '') + '</td></tr>');
  };
  var gaFund = function (fund, kind) { return fund ? _escHtml(fund) : (kind === 'debt' ? 'a debt or liquid fund of your choice' : 'an equity fund of your choice'); };
  if (goalAdd.lump > 0) {
    var buys = goalAdd.buys || [];
    if (buys.length === 1) gaRow('Add once', 'into ' + gaFund(buys[0].fund, buys[0].kind), _escHtml(buys[0].portfolio || ''), formatEmailRupees(goalAdd.lump));
    else {
      // one line for the debt part and one for the equity part, not a line per fund
      var lumpLines = ['debt', 'equity'].map(function (k) {
        var bs = buys.filter(function (b) { return b.kind === k; });
        if (!bs.length) return '';
        var amt = bs.reduce(function (t, b) { return t + b.amount; }, 0);
        var ports = bs.map(function (b) { return b.portfolio; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
        var where = bs.length === 1 ? gaFund(bs[0].fund, k) : bs.length + ' ' + k + ' funds';
        return formatEmailRupees(amt) + ' in ' + where + (ports.length === 1 ? ' <span style="color:' + gaSoft + '">&middot; ' + _escHtml(ports[0]) + '</span>' : '');
      }).filter(Boolean);
      gaRow('Add once', lumpLines.join('<br>'), '', formatEmailRupees(goalAdd.lump));
    }
  }
  if (goalAdd.sip > 0) {
    var sipLines = (goalAdd.sipRows || []).map(function (r) {
      var change = ' ' + formatEmailRupees(r.from) + ' &rarr; ' + formatEmailRupees(r.from + r.add);
      if (r.kind === 'debt') return r.fund && r.from > 0 ? 'SIP in ' + _escHtml(r.fund) + change : formatEmailRupees(r.add) + ' SIP in ' + gaFund(r.fund, 'debt');
      return r.portfolio && r.from > 0 ? _escHtml(r.portfolio) + ' SIP' + change : formatEmailRupees(r.add) + ' SIP in ' + (r.portfolio ? _escHtml(r.portfolio) : 'an equity fund');
    });
    gaRow('Add every month', sipLines.join('<br>'), goalAdd.efSip > 0 ? formatEmailRupees(goalAdd.efSip) + ' of it refills the emergency fund in a year' : '', formatEmailRupees(goalAdd.sip), '/mo');
  }
  var mvo = goalAdd.move;
  if (mvo) {
    var mvLine = mvo.rows.map(function (r) {
      var who = r.owner ? _escHtml(gaFirst(r.owner)) + '\'s ' : '';
      var what = r.cuts.length === 1 ? who + _escHtml(r.cuts[0].fund) + ' SIP' : r.cuts.length + ' of ' + (who || 'your ') + 'equity SIPs';
      return what + ' &rarr; ' + (r.fund ? _escHtml(r.fund) : 'a liquid fund');
    }).join('<br>');
    gaRow('Move SIPs for a year', mvLine, mvo.newSip > 0 ? '+ ' + formatEmailRupees(mvo.newSip) + '/mo new money for the other goals' : 'no new money needed', formatEmailRupees(mvo.total), '/mo');
  }
  h += flat ? '<div>' : '<div style="margin-top:14px;border:1px solid #e2e8f0;border-radius:10px;background:#ffffff;padding:14px 14px 12px">';
  if (!opts.noHead) h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="width:30px;vertical-align:top"><div style="width:30px;height:30px;border-radius:50%;background:#f5f3ff;color:' + gaAcc + ';font-size:15px;font-weight:700;line-height:30px;text-align:center">&#8377;</div></td>'
    + '<td style="vertical-align:top;padding-left:10px"><div style="font-size:14px;font-weight:700;color:' + gaInk + '">Your goals need more money</div>'
    + '<div style="font-size:12px;color:#64748b;margin-top:3px;line-height:1.5">' + goalAdd.goals.map(function (x) { return _escHtml(x.goalName) + ' <b style="color:#334155">' + formatEmailRupees(x.gap) + '</b>' + (x.ef ? ' to refill' : ' short'); }).join(' &middot; ') + '</div></td>'
    + '</tr></tbody></table>';
  if (gaRows.length) {
    if (!opts.noHead) h += '<div style="font-size:10px;font-weight:700;letter-spacing:.8px;color:' + gaSoft + ';margin:14px 0 2px">' + (gaRows.length > 1 ? 'PICK ONE' : 'WHAT TO DO') + '</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>' + gaRows.join('') + '</tbody></table>';
  } else {
    // the server's own copy of the rules ran (no amounts): the app has them
    h += '<div style="font-size:12px;color:#475569;margin-top:10px;line-height:1.5">The app works out one amount for all of them: once, or a SIP a month, and the funds to put it in.</div>';
  }
  var rf = goalAdd.refill;
  if (rf) {
    var rfFrom = [], rfTo = [];
    rf.steps.forEach(function (st) {
      st.sells.forEach(function (x) { if (rfFrom.indexOf(x.fund) < 0) rfFrom.push(x.fund); });
      var to = st.buy || 'a liquid fund'; if (rfTo.indexOf(to) < 0) rfTo.push(to);
    });
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border-radius:8px;margin-top:10px"><tbody><tr>'
      + '<td style="width:14px;padding:11px 0 0 12px;vertical-align:top"><div style="width:8px;height:8px;border-radius:50%;background:#10b981"></div></td>'
      + '<td style="padding:8px 12px 8px 8px;font-size:12px;color:#475569;line-height:1.5"><b style="color:' + gaInk + '">Optional &middot; the market is good:</b> refill the emergency fund now by moving '
      + '<b style="color:' + gaInk + '">' + formatEmailRupees(rf.total) + '</b> from ' + rfFrom.map(_escHtml).join(', ') + ' to ' + rfTo.map(_escHtml).join(', ') + '.</td></tr></tbody></table>';
  }
  if (!opts.noButton) h += '<div style="margin-top:12px"><a href="https://capitalfriends.in/goals?tab=month" style="display:inline-block;background:' + gaAcc + ';color:#ffffff;font-size:12px;font-weight:600;text-decoration:none;padding:9px 16px;border-radius:6px">See the steps in Capital Friends &rarr;</a></div>';
  h += '</div>';
  return h;
}

// ══════════════════════════════════════════════════════════════════════
// HEADER AND FOOTER OF EVERY EMAIL: the website's (capitalfriends.in) look
// ══════════════════════════════════════════════════════════════════════
var CF_SITE_ = 'https://capitalfriends.in';
var CF_SECOND_ = 'https://jagadeeshkmanne.github.io';   // the same site and app on a free address, should CF_SITE_ not open one day
var CF_LOGO_MARK_ = CF_SITE_ + '/logo-mark.png';   // the site header's logo: its C and F are white, for the dark band
var CF_FONT_ = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";

/**
 * The header of every email, as the app's top bar: one slim row in the app's dark navy with the logo, Capital Friends
 * and the app's green button. Under it, on the page, the email's title with its date, and one line on what it is.
 * opts: { title, right (the date), line (HTML) }; none: the bar only.
 */
function _cfHeaderHTML(opts) {
  opts = opts || {};
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0a0f1f;border-radius:12px;margin-bottom:14px"><tbody><tr><td style="padding:10px 12px 10px 14px">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="vertical-align:middle"><a href="' + CF_SITE_ + '" style="text-decoration:none"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="vertical-align:middle;padding-right:9px"><img src="' + CF_LOGO_MARK_ + '" alt="Capital Friends" width="59" height="28" style="display:block;border:0;width:59px;height:28px"></td>'
    + '<td style="vertical-align:middle;font-family:' + CF_FONT_ + ';font-size:16px;font-weight:700;letter-spacing:-0.3px;color:#e2e8f0;white-space:nowrap">Capital <span style="color:#34d399">Friends</span></td>'
    + '</tr></tbody></table></a></td>'
    + '<td align="right" style="vertical-align:middle;padding-left:8px"><a href="' + CF_SITE_ + '/dashboard" style="display:inline-block;background:#00b386;color:#ffffff;font-family:' + CF_FONT_ + ';font-size:13px;font-weight:700;text-decoration:none;padding:7px 12px;border-radius:8px;white-space:nowrap">Open app &rsaquo;</a></td>'
    + '</tr></tbody></table></td></tr></tbody></table>';
  if (opts.title) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 16px"><tbody><tr>'
      + '<td style="vertical-align:bottom;padding:0 4px;font-family:' + CF_FONT_ + ';font-size:20px;font-weight:800;letter-spacing:-0.4px;color:#0f172a;line-height:1.2">' + opts.title + '</td>'
      + '<td align="right" style="vertical-align:bottom;padding:0 4px 2px;font-size:12.5px;font-weight:600;color:#64748b;white-space:nowrap">' + (opts.right || '') + '</td></tr>'
      + (opts.line ? '<tr><td colspan="2" style="padding:5px 4px 0;font-size:13px;color:#475569;line-height:1.5">' + opts.line + '</td></tr>' : '')
      + '</tbody></table>';
  }
  return h;
}

/** The site's footer, made for email: the brand and what the app is, the second address to write down, the links, who made it, then why this email came. */
function _cfFooterHTML(why, manage) {
  var pill = 'display:inline-block;padding:5px 12px;border-radius:999px;border:1px solid #334155;color:#cbd5e1;font-size:12px;font-weight:600;text-decoration:none;margin:0 6px 6px 0;white-space:nowrap';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0a0f1f;border-radius:12px;margin-top:4px"><tbody><tr><td style="padding:20px">';
  h += '<a href="' + CF_SITE_ + '" style="text-decoration:none"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="vertical-align:middle;padding-right:9px"><img src="' + CF_LOGO_MARK_ + '" alt="Capital Friends" width="57" height="27" style="display:block;border:0;width:57px;height:27px"></td>'
    + '<td style="vertical-align:middle;font-family:' + CF_FONT_ + ';font-size:16px;font-weight:700;letter-spacing:-0.3px;color:#ffffff;white-space:nowrap">Capital <span style="color:#34d399">Friends</span></td>'
    + '</tr></tbody></table></a>';
  h += '<div style="font-size:13px;color:#94a3b8;line-height:1.55;margin:10px 0 12px">Free, open-source family net worth and portfolio tracker for India. Your data stays in your own Google Drive.</div>';
  h += '<div style="margin:0 0 14px;padding:10px 14px;border:1px solid #10b981;border-radius:10px;background:#0c2a26;font-size:12.5px;color:#cbd5e1;line-height:1.55">Please note this down: <a href="' + CF_SECOND_ + '" style="color:#34d399;font-size:14.5px;font-weight:700;text-decoration:underline;white-space:nowrap">' + CF_SECOND_.replace('https://', '') + '</a><br>If capitalfriends.in cannot be renewed one day, open this address. It is the same app with your same data.</div>';
  h += '<div><a href="https://www.youtube.com/@capitalfriendsin" style="' + pill + '">YouTube</a>'
    + '<a href="https://www.linkedin.com/in/jagadeesh-manne/" style="' + pill + '">LinkedIn</a>'
    + '<a href="https://github.com/jagadeeshkmanne/capital-friends" style="' + pill + '">GitHub</a>'
    + '<a href="https://www.instagram.com/capitalfriends.in/" style="' + pill + ';border-color:#9d174d;color:#f472b6">Questions? Message us on Instagram</a></div>';
  h += '<a href="' + CF_SITE_ + '/about-me/" style="display:inline-block;margin-top:8px;padding:5px 14px 5px 5px;border-radius:999px;background:#0f172a;border:1px solid #1f2937;text-decoration:none">'
    + '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tbody><tr>'
    + '<td style="vertical-align:middle;padding-right:9px"><img src="' + CF_SITE_ + '/about-me/jagadeesh-manne.jpg" alt="" width="30" height="30" style="display:block;border:0;width:30px;height:30px;border-radius:50%"></td>'
    + '<td style="vertical-align:middle"><div style="font-size:12.5px;font-weight:700;color:#e2e8f0">Made by Jagadeesh Manne</div><div style="font-size:11.5px;color:#94a3b8">Lead Software Engineer &middot; About me &rsaquo;</div></td>'
    + '</tr></tbody></table></a>';
  h += '<div style="border-top:1px solid #1f2937;margin-top:16px;padding-top:14px;font-size:12px;color:#64748b;line-height:1.6">'
    + (why ? '<span style="color:#94a3b8">' + why + '</span>' + (manage ? ' <a href="' + CF_SITE_ + manage[0] + '" style="color:#34d399;font-weight:600;text-decoration:none;white-space:nowrap">' + manage[1] + ' &rsaquo;</a>' : '') + '<br>' : '')
    + 'Made from your own Google Sheet on ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd MMM yyyy') + '. Capital Friends is a tracking tool, not a SEBI-registered investment adviser: information only, not investment advice.</div>';
  h += '</td></tr></tbody></table>';
  return h;
}

function buildDashboardPDFHTML(data) {
  var d = data || {};
  // One template, three emails (d.mode):
  //   'blueprint' (default) the weekly Family Financial Blueprint: what the family has and where, and what to do if
  //                         something happens. No performance and no to-dos.
  //   'action'              Action required: only what needs doing (dates coming up, goal steps, funds below their
  //                         high, rebalance, the monthly statement, the checkup). Sent only when there is something.
  //   'full'                the old report with everything (d.blueprint === false).
  var mode = d.mode || (d.blueprint === false ? 'full' : 'blueprint');
  var bp = mode === 'blueprint', act = mode === 'action', full = mode === 'full';

  // ── Extract data ──
  var netWorth = d.netWorth || 0, totalAssets = d.totalAssets || 0;
  var totalLiabilities = d.totalLiabilities || 0, totalEMI = d.totalEMI || 0;
  var lifeCover = d.lifeCover || 0, healthCover = d.healthCover || 0;
  var assetClassList = d.assetClassList || [], allocByType = d.allocByType || [];
  var buyOpportunities = d.buyOpportunities || [], rebalanceItems = d.rebalanceItems || [];
  var activeInsurance = d.activeInsurance || [], activeLiabilities = d.activeLiabilities || [];
  var activeGoals = d.activeGoals || [];
  var familyMembers = d.familyMembers || [];
  var sosHolder = '';
  for (var shi0 = 0; shi0 < familyMembers.length; shi0++) if (familyMembers[shi0].relationship === 'Self') { sosHolder = familyMembers[shi0].memberName; break; }
  var bankAccounts = d.bankAccounts || [], investmentAccounts = d.investmentAccounts || [];
  var allMFPortfolios = d.allMFPortfoliosFlat || [], allStockPortfolios = d.allStockPortfoliosFlat || [];
  var allOtherInvestments = d.allOtherInvestments || [];
  var membersData = d.membersData || [];
  var generatedAt = d.generatedAt || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy');
  var questionnaireData = d.questionnaireData || null;

  // ── Reusable styles ──
  var _cs = 'background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:20px;';
  var _th = 'padding:6px 8px;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;';
  var _thL = _th + 'text-align:left;';
  var _thR = _th + 'text-align:right;';
  var _td = 'padding:6px 8px;font-size:13px;color:#475569;';
  var _tdR = _td + 'text-align:right;';
  var _tdB = 'padding:6px 8px;font-size:13px;font-weight:600;color:#1e293b;text-align:right;';
  var _tdMono = 'padding:6px 8px;font-size:13px;font-family:monospace;color:#475569;';
  var _rowBd = 'border-bottom:1px solid #e2e8f0';

  // ── Investment account lookup ──
  var iaLookup = {};
  for (var iai = 0; iai < investmentAccounts.length; iai++) iaLookup[investmentAccounts[iai].accountId] = investmentAccounts[iai];

  // ── Build per-member data ──
  var memberMap = {};
  for (var fmi = 0; fmi < familyMembers.length; fmi++) {
    var fm = familyMembers[fmi];
    memberMap[fm.memberId] = { member: fm, mfPortfolios: [], stockPortfolios: [], otherInvestments: [], liabilities: [], insurance: [], bankAccts: [] };
  }
  for (var mi = 0; mi < allMFPortfolios.length; mi++) {
    var mp = allMFPortfolios[mi];
    if (mp.ownerId && memberMap[mp.ownerId]) memberMap[mp.ownerId].mfPortfolios.push(mp);
  }
  for (var si = 0; si < allStockPortfolios.length; si++) {
    var sp = allStockPortfolios[si];
    if (sp.ownerId && memberMap[sp.ownerId]) memberMap[sp.ownerId].stockPortfolios.push(sp);
  }
  for (var oi = 0; oi < allOtherInvestments.length; oi++) {
    var inv = allOtherInvestments[oi];
    if (inv.familyMemberId && memberMap[inv.familyMemberId]) memberMap[inv.familyMemberId].otherInvestments.push(inv);
  }
  for (var li = 0; li < activeLiabilities.length; li++) {
    var lb = activeLiabilities[li];
    if (lb.familyMemberId && memberMap[lb.familyMemberId]) memberMap[lb.familyMemberId].liabilities.push(lb);
  }
  for (var ii = 0; ii < activeInsurance.length; ii++) {
    var ins = activeInsurance[ii];
    if (ins.memberId && memberMap[ins.memberId]) memberMap[ins.memberId].insurance.push(ins);
  }
  for (var bai = 0; bai < bankAccounts.length; bai++) {
    var ba = bankAccounts[bai];
    if (ba.memberId && memberMap[ba.memberId]) memberMap[ba.memberId].bankAccts.push(ba);
  }

  // ── Member name lookup ──
  var memNames = {};
  for (var mnli = 0; mnli < familyMembers.length; mnli++) memNames[familyMembers[mnli].memberId] = familyMembers[mnli].memberName;

  // ── Precompute per-member totals (for Family Breakdown) ──
  var memberTotals = [];
  var totalFamilyNW = 0;
  for (var mti = 0; mti < familyMembers.length; mti++) {
    var mtm = familyMembers[mti];
    var mtd = memberMap[mtm.memberId] || { mfPortfolios: [], stockPortfolios: [], otherInvestments: [], liabilities: [] };
    var mtMF = 0, mtStk = 0, mtOth = 0, mtLiab = 0;
    for (var j = 0; j < mtd.mfPortfolios.length; j++) mtMF += parseFloat(mtd.mfPortfolios[j].currentValue) || 0;
    for (var j2 = 0; j2 < mtd.stockPortfolios.length; j2++) mtStk += parseFloat(mtd.stockPortfolios[j2].currentValue) || 0;
    for (var j3 = 0; j3 < mtd.otherInvestments.length; j3++) mtOth += parseFloat(mtd.otherInvestments[j3].currentValue) || 0;
    for (var j4 = 0; j4 < mtd.liabilities.length; j4++) mtLiab += parseFloat(mtd.liabilities[j4].outstandingBalance) || 0;
    var mtNW = mtMF + mtStk + mtOth - mtLiab;
    totalFamilyNW += mtNW;
    memberTotals.push({ memberId: mtm.memberId, name: mtm.memberName, assets: mtMF + mtStk + mtOth, liabilities: mtLiab, netWorth: mtNW });
  }
  // money the net worth counts that is not linked to anyone in Members now (e.g. someone removed): its own row, so the
  // breakdown adds up to the net worth at the top
  var restNW = netWorth - totalFamilyNW;
  if (memberTotals.length && Math.abs(restNW) >= 1) {
    memberTotals.push({ memberId: '_others', name: 'Others', assets: restNW, liabilities: 0, netWorth: restNW });
    totalFamilyNW += restNW;
  }


  // ══════════════════════════════════════════════════════════════════
  // BUILD HTML
  // ══════════════════════════════════════════════════════════════════
  var h = '';
  h += '<div style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;background-color:#f8fafc">';
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc"><tbody><tr><td style="padding:16px">';

  // 1. HEADER: the website's band, then this email's title, whom it is for, when, and what it is
  var hdDay = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'EEE, d MMM yyyy');
  var hdFamily = sosHolder ? String(sosHolder).trim().split(/\s+/).slice(-1)[0] + ' family' : 'Your family';
  if (act) {
    var nAct = d.actionCount || 0;
    h += _cfHeaderHTML(nAct > 0
      ? { title: 'Action required', right: hdDay, line: '<b style="color:#b45309">' + nAct + ' thing' + (nAct === 1 ? '' : 's') + ' to do</b> &middot; the most urgent first'
          + (buyOpportunities.length ? ', something good to know at the end' : '') + '. Your Family Financial Blueprint still comes once a month.' }
      : { title: 'Good to know', right: hdDay, line: '<b>Nothing to do.</b> Some of your funds are well below their highest price: details below.' });
  } else if (bp) {
    h += _cfHeaderHTML({ title: 'Family Financial Blueprint',
      line: '<b style="color:#0f172a">' + _escHtml(hdFamily) + ' &middot; ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'MMMM yyyy') + '.</b> Everything your family owns and owes, and where it is: keep this email. <a href="#in-an-emergency" style="color:#e11d48;font-weight:700;text-decoration:none;white-space:nowrap">In an emergency, see the end &darr;</a>' });
  } else {
    h += _cfHeaderHTML({ title: 'Family Financial Report', right: hdDay,
      line: '<b style="color:#0f172a">' + _escHtml(hdFamily) + '</b> &middot; a complete record of your family\'s money: every bank account, investment, insurance policy, loan and goal. Store it safely.' });
  }
  // the action email: what needs doing first
  if (act) h += _dueSoonHTML(d.dueSoon) + _goalActionsHTML(d.goalAdd, d.goalSteps, d.goalMoves) + (d.bucketItems && d.bucketItems.length ? bucketActionsHTML_(d.bucketItems) : '');

  // ══════════════════════════════════════════════════════════════════
  // 1C. CRITICAL ALERTS (Questionnaire "No" items)
  // ══════════════════════════════════════════════════════════════════
  if (full && questionnaireData && questionnaireData.hasData) {
    var noItems = [];
    var answers = questionnaireData.answers || [];
    
    // Check if user has added term/health insurance manually to suppress questionnaire alerts
    var hasTerm = false;
    var hasHealth = false;
    if (d.activeInsurance && d.activeInsurance.length > 0) {
      for (var i = 0; i < d.activeInsurance.length; i++) {
        var pType = (d.activeInsurance[i].policyType || '').toLowerCase();
        if (pType === 'term life' || pType === 'life insurance') hasTerm = true;
        if (pType === 'health' || pType === 'health insurance') hasHealth = true;
      }
    }
    
    for (var qi = 0; qi < answers.length; qi++) {
      if (answers[qi].answer !== 'Yes') {
        var qLabel = answers[qi].shortLabel || answers[qi].question;
        // Suppress Health/Term alerts if they added the insurance in the app
        if (hasTerm && qLabel.indexOf('Term') > -1) continue;
        if (hasHealth && qLabel.indexOf('Health') > -1) continue;
        
        var qcfg = _QUEST_CONFIG[qLabel];
        if (qcfg) noItems.push(qcfg);
      }
    }
    if (noItems.length > 0) {
      var qScore = questionnaireData.yesCount || 0;
      var qTotal = questionnaireData.totalQuestions || 7;
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
      h += _secH('Critical Alerts', '#dc2626', '<span style="background:rgba(220,38,38,0.08);color:#dc2626;font-size:12px;font-weight:700;padding:3px 10px;border-radius:5px">Score: ' + qScore + '/' + qTotal + '</span>');
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
      for (var ni = 0; ni < noItems.length; ni++) {
        var nit = noItems[ni];
        var isLast = ni === noItems.length - 1;
        h += '<tr><td style="padding:10px 12px;' + (isLast ? '' : 'border-bottom:1px solid #f1f5f9;') + '">';
        h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
        h += '<td style="width:28px;vertical-align:top"><div style="width:22px;height:22px;background:' + _hexBg(nit.col, 0.1) + ';border-radius:50%;text-align:center;line-height:22px;font-size:12px">&#9888;</div></td>';
        h += '<td style="vertical-align:top;padding-left:8px">';
        h += '<div style="font-size:13px;font-weight:700;color:' + nit.col + ';margin-bottom:2px">' + _escHtml(nit.title) + '</div>';
        h += '<div style="font-size:12px;color:#64748b;line-height:1.4">' + _escHtml(nit.desc) + '</div>';
        h += '</td>';
        h += '<td style="width:70px;vertical-align:middle;text-align:right"><span style="background:' + _hexBg(nit.col, 0.08) + ';color:' + nit.col + ';font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px">' + nit.sev + '</span></td>';
        h += '</tr></tbody></table></td></tr>';
      }
      h += '</tbody></table></td></tr></tbody></table>';
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // 1D. MONTHLY RETIREMENT INCOME (IncomePlan.js)
  // ══════════════════════════════════════════════════════════════════
  if (full && d.incomeItems && d.incomeItems.length) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
    h += _secH('Monthly Income', '#059669', '');
    for (var ii = 0; ii < d.incomeItems.length; ii++) {
      var it = d.incomeItems[ii], icol = it.type === 'warning' ? '#d97706' : '#059669';
      h += '<div style="padding:8px 0;' + (ii ? 'border-top:1px solid #f1f5f9;' : '') + '"><div style="font-size:13px;font-weight:700;color:' + icol + '">' + _escHtml(it.title) + '</div>';
      h += '<div style="font-size:12px;color:#64748b;line-height:1.4">' + _escHtml(it.description) + '</div></div>';
    }
    h += '</td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 2. NET WORTH
  // ══════════════════════════════════════════════════════════════════
  if (!act) {
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td>';
  // Header bar
  h += '<div style="padding:14px 24px;border-bottom:1px solid rgba(0,0,0,0.05);background:rgba(128,128,128,0.04);border-radius:12px 12px 0 0">';
  h += '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
  h += '<td style="width:3px"><div style="width:3px;height:14px;background:#94a3b8;border-radius:2px"></div></td>';
  h += '<td style="padding-left:10px;font-size:13px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:1.5px">Net Worth</td>';
  h += '</tr></tbody></table></div>';
  // Content
  h += '<div style="padding:28px 24px 24px">';
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px"><tbody><tr>';
  h += '<td style="vertical-align:bottom"><div style="font-size:34px;font-weight:700;color:#1e293b;line-height:1.1;margin-bottom:6px">' + _fmtCur(netWorth) + '</div></td>';
  h += '<td style="vertical-align:top;text-align:right">';
  h += '<div style="font-size:13px;color:#64748b">Total Assets</div><div style="font-size:18px;font-weight:600;color:#475569;margin-bottom:8px">' + _fmtCur(totalAssets) + '</div>';
  h += '<div style="font-size:13px;color:#64748b">Liabilities</div><div style="font-size:18px;font-weight:600;color:#dc2626">' + _fmtCur(totalLiabilities) + '</div>';
  h += '</td></tr></tbody></table>';
  // Asset class bar
  if (assetClassList.length > 0) {
    h += '<div style="margin-bottom:10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-radius:5px;overflow:hidden"><tbody><tr style="height:10px">';
    for (var bi = 0; bi < assetClassList.length; bi++) {
      var bc = assetClassList[bi];
      if ((bc.pct || 0) <= 0) continue;
      var bColor = bc.color || bc.fill || (_ASSET_COLORS[bc.name] || '#94a3b8');
      var bRad = '';
      if (bi === 0) bRad = 'border-radius:5px 0 0 5px;';
      if (bi === assetClassList.length - 1) bRad += 'border-radius:0 5px 5px 0;';
      if (assetClassList.length === 1) bRad = 'border-radius:5px;';
      if (bi > 0) h += '<td style="width:2px"></td>';
      h += '<td style="width:' + bc.pct.toFixed(1) + '%;background:' + bColor + ';' + bRad + '"></td>';
    }
    h += '</tr></tbody></table></div>';
    // Legend
    h += '<div style="line-height:1.9">';
    for (var bli = 0; bli < assetClassList.length; bli++) {
      var blc = assetClassList[bli];
      if ((blc.pct || 0) <= 0) continue;
      var blColor = blc.color || blc.fill || (_ASSET_COLORS[blc.name] || '#94a3b8');
      h += '<span style="display:inline-block;margin-right:16px;font-size:13px;color:#475569;font-weight:500;white-space:nowrap">';
      h += '<span style="display:inline-block;width:8px;height:8px;background:' + blColor + ';border-radius:50%;vertical-align:middle;margin-right:4px"></span>';
      h += _escHtml(blc.name) + ' ' + Math.round(blc.pct) + '%</span>';
    }
    h += '</div>';
  }
  h += '</div></td></tr></tbody></table>';

  }

  // ══════════════════════════════════════════════════════════════════
  // 3. ASSET ALLOCATION (with SVG donut)
  // ══════════════════════════════════════════════════════════════════
  var allocItems = allocByType.length > 0 ? allocByType : assetClassList;
  if (!act && allocItems.length > 0) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td>';
    // Header bar
    h += '<div style="padding:14px 24px;border-bottom:1px solid rgba(0,0,0,0.05);background:rgba(128,128,128,0.04);border-radius:12px 12px 0 0">';
    h += '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    h += '<td style="width:3px"><div style="width:3px;height:14px;background:#94a3b8;border-radius:2px"></div></td>';
    h += '<td style="padding-left:10px;font-size:13px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:1.5px">Asset Allocation</td>';
    h += '</tr></tbody></table></div>';
    // Content
    h += '<div style="padding:24px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    // LEFT: QuickChart.io donut (PNG image, renders in Gmail) + Assets/Liabilities
    h += '<td style="width:40%;vertical-align:top;padding-right:24px">';
    // Build QuickChart.io donut URL — PNG renders in Gmail unlike SVG
    var _qcData = [], _qcColors = [];
    for (var _qi = 0; _qi < allocItems.length; _qi++) {
      var _qit = allocItems[_qi];
      if ((_qit.pct || 0) <= 0) continue;
      _qcData.push(+(_qit.pct).toFixed(1));
      _qcColors.push(_qit.color || _qit.fill || (_ASSET_COLORS[_qit.name] || '#94a3b8'));
    }
    var _qcConfig = {
      type: 'doughnut',
      data: { datasets: [{ data: _qcData, backgroundColor: _qcColors, borderWidth: 3, borderColor: '#ffffff' }] },
      options: {
        plugins: {
          doughnutlabel: { labels: [
            { text: 'NET WORTH', font: { size: 10, weight: 'bold' }, color: '#475569' },
            { text: _fmtCur(netWorth), font: { size: 16, weight: 'bold' }, color: '#1e293b' }
          ]},
          legend: { display: false }
        },
        cutout: '70%'
      }
    };
    var _qcUrl = 'https://quickchart.io/chart?v=2&w=220&h=220&bkg=white&c=' + encodeURIComponent(JSON.stringify(_qcConfig));
    h += '<div style="text-align:center;padding:0 0 16px">';
    h += '<img src="' + _qcUrl + '" width="220" height="220" alt="Asset Allocation" style="display:block;margin:0 auto">';
    h += '</div>';
    // Assets + Liabilities cards
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    h += '<td style="width:48%;background:rgba(139,92,246,0.08);border-radius:8px;padding:12px;text-align:center">';
    h += '<div style="font-size:13px;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Assets</div>';
    h += '<div style="font-size:14px;font-weight:700;color:#1e293b">' + _fmtCur(totalAssets) + '</div></td>';
    h += '<td style="width:4%"></td>';
    h += '<td style="width:48%;background:rgba(244,63,94,0.08);border-radius:8px;padding:12px;text-align:center">';
    h += '<div style="font-size:13px;color:#e11d48;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Liabilities</div>';
    h += '<div style="font-size:14px;font-weight:700;color:#e11d48">' + _fmtCur(totalLiabilities) + '</div>';
    var loanCount = activeLiabilities.length;
    h += '<div style="font-size:13px;color:#64748b;margin-top:3px">' + loanCount + ' Loan' + (loanCount !== 1 ? 's' : '') + '</div></td>';
    h += '</tr></tbody></table></td>';

    // RIGHT: Breakdown rows
    h += '<td style="width:60%;vertical-align:top">';
    for (var ati = 0; ati < allocItems.length; ati++) {
      var at = allocItems[ati];
      if ((at.pct || 0) <= 0) continue;
      var atColor = at.color || at.fill || (_ASSET_COLORS[at.name] || '#94a3b8');
      h += '<div style="background:rgba(0,0,0,0.03);border-radius:8px;padding:10px 14px;margin-bottom:6px">';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
      h += '<td style="vertical-align:middle;width:12px"><div style="width:8px;height:8px;background:' + atColor + ';border-radius:50%"></div></td>';
      h += '<td style="padding-left:8px;font-size:13px;color:#475569;font-weight:500;white-space:nowrap">' + _escHtml(at.name) + '</td>';
      h += '<td align="right" style="font-size:13px;color:#475569;font-weight:600;padding-right:10px;white-space:nowrap">' + _fmtCur(at.value) + '</td>';
      h += '<td align="right" style="width:50px"><div style="background:rgba(0,0,0,0.05);color:' + atColor + ';font-size:10px;font-weight:600;padding:2px 8px;border-radius:5px;text-align:center">' + Math.round(at.pct) + '%</div></td>';
      h += '</tr></tbody></table></div>';
    }
    // Loans row
    if (totalLiabilities > 0) {
      h += '<div style="background:rgba(248,113,113,0.06);border-radius:8px;padding:10px 14px;margin-top:4px">';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
      h += '<td style="vertical-align:middle;width:12px"><div style="width:8px;height:8px;background:#dc2626;border-radius:50%"></div></td>';
      h += '<td style="padding-left:8px;font-size:13px;color:#dc2626;font-weight:500">' + loanCount + ' Loan' + (loanCount !== 1 ? 's' : '') + '</td>';
      h += '<td align="right" style="font-size:13px;color:#dc2626;font-weight:600;white-space:nowrap">&minus;' + _fmtCur(totalLiabilities) + '</td>';
      h += '</tr></tbody></table></div>';
    }
    h += '</td></tr></tbody></table></div></td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 3B. FAMILY BREAKDOWN
  // ══════════════════════════════════════════════════════════════════
  if (!act && memberTotals.length > 1) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
    h += _secH('Family Breakdown', '#db2777');
    // Colored bar
    h += '<div style="margin-bottom:12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-radius:5px;overflow:hidden"><tbody><tr style="height:10px">';
    for (var fbi = 0; fbi < memberTotals.length; fbi++) {
      var fbPct = totalFamilyNW > 0 ? (memberTotals[fbi].netWorth / totalFamilyNW * 100) : (100 / memberTotals.length);
      var fbColor = _MEMBER_COLORS[fbi % _MEMBER_COLORS.length];
      var fbRad = '';
      if (fbi === 0) fbRad = 'border-radius:5px 0 0 5px;';
      if (fbi === memberTotals.length - 1) fbRad += 'border-radius:0 5px 5px 0;';
      if (fbi > 0) h += '<td style="width:2px"></td>';
      h += '<td style="width:' + Math.max(1, fbPct).toFixed(0) + '%;background:' + fbColor + ';' + fbRad + '"></td>';
    }
    h += '</tr></tbody></table></div>';
    // Member rows
    for (var fri = 0; fri < memberTotals.length; fri++) {
      var frm = memberTotals[fri];
      var frColor = _MEMBER_COLORS[fri % _MEMBER_COLORS.length];
      var frPct = totalFamilyNW > 0 ? (frm.netWorth / totalFamilyNW * 100) : 0;
      h += '<div style="background:rgba(0,0,0,0.03);border-radius:8px;padding:12px 14px;margin-bottom:6px">';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
      h += '<td style="vertical-align:middle;width:12px"><div style="width:8px;height:8px;background:' + frColor + ';border-radius:50%"></div></td>';
      h += '<td style="padding-left:8px;font-size:13px;color:#1e293b;font-weight:600">' + _escHtml(frm.name) + '</td>';
      h += '<td align="right" style="font-size:13px;color:#1e293b;font-weight:700;padding-right:10px">' + _fmtCur(frm.netWorth) + '</td>';
      h += '<td align="right" style="width:50px"><div style="background:rgba(0,0,0,0.05);color:' + frColor + ';font-size:10px;font-weight:600;padding:2px 8px;border-radius:5px;text-align:center">' + Math.round(frPct) + '%</div></td>';
      h += '</tr></tbody></table></div>';
    }
    h += '</td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 5. BUY OPPORTUNITIES
  // ══════════════════════════════════════════════════════════════════
  if (full && buyOpportunities.length > 0) {   // the action email shows them last, under Good to know (_goodToKnowHTML)
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
    h += _secH('Funds below their all-time high', '#d97706');
    h += '<div style="font-size:13px;color:#64748b;line-height:1.5;margin:-4px 0 12px">Funds you hold, now well below their highest NAV. If you planned to add money to them, the price is lower now.</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate"><tbody>';
    h += '<tr style="background:#f8fafc"><td style="padding:8px 10px;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase">Fund</td><td style="padding:8px 10px;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;text-align:right">Below its high</td></tr>';
    for (var boi = 0; boi < buyOpportunities.length; boi++) {
      var bo = buyOpportunities[boi];
      var boColor = bo.isStrongBuy ? '#ea580c' : '#b45309';
      var boLabel = bo.isStrongBuy ? 'FAR BELOW HIGH' : 'BELOW HIGH';
      h += '<tr><td style="padding:10px;border-top:1px solid #f1f5f9;vertical-align:top"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(bo.fundName) + (bo.isNew ? ' <span style="background:rgba(22,163,74,0.1);color:#15803d;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:2px">NEW</span>' : '') + '</div>'
        + '<div style="font-size:12px;color:#64748b;margin-top:2px">' + (bo.portfolios && bo.portfolios.length ? bo.portfolios.map(_escHtml).join(', ') : _escHtml(bo.portfolioName)) + '</div></td>'
        + '<td style="padding:10px;border-top:1px solid #f1f5f9;text-align:right;vertical-align:top;white-space:nowrap"><div style="font-size:14px;font-weight:700;color:' + boColor + '">&minus;' + bo.belowATHPct.toFixed(1) + '%</div>'
        + '<div style="margin-top:4px"><span style="background:' + _hexBg(boColor, 0.08) + ';color:' + boColor + ';font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px">' + boLabel + '</span></div></td></tr>';
    }
    h += '</tbody></table></td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 6. REBALANCE REQUIRED
  // ══════════════════════════════════════════════════════════════════
  if (!bp && rebalanceItems.length > 0) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
    h += _secH('Portfolio rebalance', '#2563eb');
    h += '<div style="font-size:13px;color:#64748b;line-height:1.5;margin:-4px 0 12px">Inside each portfolio: funds whose share has moved past its limit from the target you set.</div>';
    // one box per portfolio: its name, then its funds
    var rbGroups = [], rbAt = {};
    for (var rbi = 0; rbi < rebalanceItems.length; rbi++) {
      var rbk = rebalanceItems[rbi].portfolioId || rebalanceItems[rbi].portfolioName;
      if (rbAt[rbk] == null) { rbAt[rbk] = rbGroups.length; rbGroups.push([]); }
      rbGroups[rbAt[rbk]].push(rebalanceItems[rbi]);
    }
    for (var rgi = 0; rgi < rbGroups.length; rgi++) {
      var rg = rbGroups[rgi], rg0 = rg[0];
      var rgOwner = rg0.ownerName && String(rg0.portfolioName || '').indexOf(String(rg0.ownerName).split(' ')[0]) < 0 ? rg0.ownerName : '';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;margin-top:' + (rgi ? '10px' : '0') + '"><tbody>';
      h += '<tr style="background:#f8fafc"><td style="padding:8px 10px;font-size:12px;font-weight:700;color:#334155">' + _escHtml([rg0.portfolioName, rgOwner].filter(function (x) { return x; }).join(' \u00b7 ')) + '</td>'
        + '<td style="padding:8px 10px;font-size:11px;color:#64748b;text-align:right;white-space:nowrap">' + _escHtml([rg0.platform, rg0.threshold ? 'limit ' + rg0.threshold + '%' : ''].filter(function (x) { return x; }).join(' \u00b7 ')) + '</td></tr>';
      for (var rbj = 0; rbj < rg.length; rbj++) {
        var rb = rg[rbj];
        var rbBlocked = rb.lumpsumRestricted && rb.sipRestricted;
        var rbAction = rb.drift > 0 ? 'SELL' : (rbBlocked ? 'BLOCKED' : rb.lumpsumRestricted ? 'SIP ONLY' : rb.sipRestricted ? 'LUMPSUM ONLY' : 'BUY');
        var rbColor = rb.drift > 0 ? '#dc2626' : (rbBlocked ? '#dc2626' : (rb.lumpsumRestricted || rb.sipRestricted) ? '#d97706' : '#059669');
        h += '<tr><td style="padding:10px;border-top:1px solid #f1f5f9;vertical-align:middle"><span style="background:' + _hexBg(rbColor, 0.08) + ';color:' + rbColor + ';font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px">' + rbAction + '</span> '
          + '<span style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(rb.fundName) + '</span></td>'
          + '<td style="padding:10px;border-top:1px solid #f1f5f9;text-align:right;vertical-align:middle;white-space:nowrap;font-size:13px;color:#475569"><b style="color:#1e293b">' + rb.currentPct + '%</b> &rarr; ' + rb.targetPct + '%</td></tr>';
      }
      h += '</tbody></table>';
    }
    if (d.rebalanceSkipped && d.rebalanceSkipped.length) h += '<div style="font-size:12px;color:#94a3b8;line-height:1.5;margin-top:10px">Not shown this time: ' + d.rebalanceSkipped.map(_escHtml).join(', ') + '. The goals&rsquo; move above changes ' + (d.rebalanceSkipped.length > 1 ? 'them' : 'it') + '; check again after your next statement.</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="display:none"><tbody>';
    h += '</tbody></table></td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 7. PER-MEMBER CARDS
  // ══════════════════════════════════════════════════════════════════
  for (var mci = 0; !act && mci < familyMembers.length; mci++) {
    var mem = familyMembers[mci];
    var md2 = memberMap[mem.memberId] || { mfPortfolios: [], stockPortfolios: [], otherInvestments: [], liabilities: [], insurance: [], bankAccts: [] };
    var mColor = _MEMBER_COLORS[mci % _MEMBER_COLORS.length];
    var mt = memberTotals[mci] || { assets: 0, liabilities: 0, netWorth: 0 };

    // Member totals
    var mMFInv = 0, mMFCur = 0, mStkInv = 0, mStkCur = 0, mOthCur = 0, mLiab = mt.liabilities;
    for (var mpi = 0; mpi < md2.mfPortfolios.length; mpi++) { mMFInv += parseFloat(md2.mfPortfolios[mpi].totalInvestment) || 0; mMFCur += parseFloat(md2.mfPortfolios[mpi].currentValue) || 0; }
    for (var msi = 0; msi < md2.stockPortfolios.length; msi++) { mStkInv += parseFloat(md2.stockPortfolios[msi].totalInvestment) || 0; mStkCur += parseFloat(md2.stockPortfolios[msi].currentValue) || 0; }
    for (var moi = 0; moi < md2.otherInvestments.length; moi++) { mOthCur += parseFloat(md2.otherInvestments[moi].currentValue) || 0; }
    var mTotalAssets = mt.assets;
    var mNetWorth = mt.netWorth;
    var mPortCount = md2.mfPortfolios.length + md2.stockPortfolios.length;
    var mTermCover = 0;
    for (var mii = 0; mii < md2.insurance.length; mii++) { if (md2.insurance[mii].policyType === 'Term Life') mTermCover += parseFloat(md2.insurance[mii].sumAssured) || 0; }
    // the blueprint leaves out a member with nothing in their name (a child, say): the family breakdown shows them at ₹0
    if (bp && !mTotalAssets && !mLiab && !mPortCount && !md2.otherInvestments.length && !md2.insurance.length && !md2.bankAccts.length) continue;

    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';

    // Member name header
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid #e2e8f0"><tbody><tr>';
    h += '<td style="font-size:20px;font-weight:700;color:' + mColor + '">' + _escHtml(mem.memberName) + '</td>';
    h += '<td align="right" style="font-size:14px;font-weight:500;color:#64748b;vertical-align:bottom">Financial Summary</td>';
    h += '</tr></tbody></table>';

    // Financial Summary + Personal Details box
    h += '<div style="margin-bottom:20px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc"><tbody><tr><td style="padding:16px">';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    // LEFT: Financial Summary
    h += '<td style="width:50%;vertical-align:top;padding-right:16px">';
    h += '<div style="font-size:13px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:12px">Financial Summary</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    h += '<td style="width:50%;vertical-align:middle;padding-right:10px">';
    h += '<div style="margin-bottom:12px"><div style="font-size:10px;color:#64748b;font-weight:600;text-transform:uppercase;margin-bottom:3px">Total Assets</div><div style="font-size:16px;font-weight:700;color:#059669">' + _fmtCur(mTotalAssets) + '</div></div>';
    h += '<div style="margin-bottom:12px"><div style="font-size:10px;color:#64748b;font-weight:600;text-transform:uppercase;margin-bottom:3px">Liabilities</div><div style="font-size:16px;font-weight:700;color:#dc2626">' + _fmtCur(mLiab) + '</div></div>';
    h += '<div><div style="font-size:10px;color:#64748b;font-weight:600;text-transform:uppercase;margin-bottom:3px">Term Cover</div><div style="font-size:16px;font-weight:700;color:#7c3aed">' + (mTermCover > 0 ? _fmtCur(mTermCover) : '<span style="color:#64748b;font-style:italic">None</span>') + '</div></div>';
    h += '</td>';
    h += '<td style="width:50%;vertical-align:middle;padding-left:10px;border-left:2px solid #2563eb;text-align:center">';
    h += '<div style="font-size:13px;color:#64748b;font-weight:700;text-transform:uppercase;margin-bottom:6px;white-space:nowrap">Net Worth</div>';
    h += '<div style="font-size:22px;font-weight:800;color:#2563eb;white-space:nowrap">' + _fmtCur(mNetWorth) + '</div>';
    h += '<div style="font-size:13px;color:#64748b;margin-top:6px">' + mPortCount + ' Portfolio' + (mPortCount !== 1 ? 's' : '') + '</div>';
    h += '</td></tr></tbody></table></td>';
    // RIGHT: Personal Details
    h += '<td style="width:50%;vertical-align:top;padding-left:16px;border-left:1px solid #e2e8f0">';
    h += '<div style="font-size:13px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:12px">Personal Details</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
    h += '<td style="width:50%;vertical-align:top;padding-right:8px">';
    h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px;margin-bottom:10px"><div style="font-size:13px;color:#64748b;font-weight:700;text-transform:uppercase;margin-bottom:4px">Email</div><div style="font-size:13px;color:#1e293b;font-weight:600;word-break:break-all">' + _escHtml(_maskEmail(mem.email)) + '</div></div>';
    h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px"><div style="font-size:13px;color:#64748b;font-weight:700;text-transform:uppercase;margin-bottom:4px">PAN</div><div style="font-size:13px;color:#1e293b;font-weight:600;font-family:monospace">' + _escHtml(_maskPan(mem.pan)) + '</div></div>';
    h += '</td><td style="width:50%;vertical-align:top;padding-left:8px">';
    h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px;margin-bottom:10px"><div style="font-size:13px;color:#64748b;font-weight:700;text-transform:uppercase;margin-bottom:4px">Mobile</div><div style="font-size:13px;color:#1e293b;font-weight:600;font-family:monospace">' + _escHtml(_maskMobile(mem.mobile)) + '</div></div>';
    h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px"><div style="font-size:13px;color:#64748b;font-weight:700;text-transform:uppercase;margin-bottom:4px">Aadhar</div><div style="font-size:13px;color:#1e293b;font-weight:600;font-family:monospace">' + _maskAadhar(mem.aadhar) + '</div></div>';
    h += '</td></tr></tbody></table></td>';
    h += '</tr></tbody></table></td></tr></tbody></table></div>';
    h += _maskedNote('Email, mobile, PAN and Aadhaar');

    // ── Mutual Funds ──
    if (md2.mfPortfolios.length > 0) {
      h += '<div style="font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;padding-left:2px">&#9679; Mutual Funds</div>';
      for (var mpi2 = 0; mpi2 < md2.mfPortfolios.length; mpi2++) {
        var mp2 = md2.mfPortfolios[mpi2];
        var mpF = mp2.funds || [];
        var mpia = mp2.investmentAccountId ? iaLookup[mp2.investmentAccountId] : null;
        var mpcid = mpia && mpia.clientId ? _maskId(mpia.clientId) : '';
        var psI = parseFloat(mp2.totalInvestment) || 0, psC = parseFloat(mp2.currentValue) || 0;
        var psUPL = parseFloat(mp2.unrealizedPL) || 0;
        var psRPL = parseFloat(mp2.realizedPL) || 0;
        var psTPL = parseFloat(mp2.totalPL) || 0;
        var psTPP = parseFloat(mp2.totalPLPct) || (psI > 0 ? (psTPL / psI * 100) : 0);

        // ── Redesigned MF portfolio card ──
        h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-top:3px solid #7c3aed;border-radius:10px;margin-bottom:16px;overflow:hidden">';
        // Header: name + platform left | current value + returns badge right
        h += '<div style="padding:14px 16px;border-bottom:1px solid #f1f5f9">';
        h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
        h += '<td style="vertical-align:middle">';
        h += '<div style="font-size:16px;font-weight:700;color:#7c3aed">' + _escHtml(mp2.portfolioName) + '</div>';
        var iaD = [];
        if (mp2.platformBroker) iaD.push(_escHtml(mp2.platformBroker));
        if (mpcid) iaD.push('<span style="font-family:monospace;font-size:12px">' + _escHtml(mpcid) + '</span>');
        if (mpia && mpia.accountType) iaD.push(_escHtml(mpia.accountType));
        if (iaD.length > 0) h += '<div style="font-size:13px;color:#94a3b8;margin-top:3px">' + iaD.join(' &middot; ') + '</div>';
        h += '</td>';
        var _mfRtColor = _plColor(psTPP), _mfRtSign = psTPP >= 0 ? '+' : '';
        h += '<td align="right" style="vertical-align:middle;padding-left:12px">';
        h += '<div style="font-size:20px;font-weight:700;color:#1e293b;line-height:1">' + _fmtCur(psC) + '</div>';
        if (!bp) h += '<div style="margin-top:4px"><span style="display:inline-block;background:' + _hexBg(_mfRtColor, 0.1) + ';color:' + _mfRtColor + ';font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px">' + _mfRtSign + psTPP.toFixed(1) + '% returns</span></div>';
        h += '</td>';
        h += '</tr></tbody></table></div>';
        // Stats strip: Invested | Unr.P&L | Real.P&L | Total P&L
        if (!bp) {
        h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-bottom:1px solid #f1f5f9"><tbody><tr>';
        var _mfStats = [
          { l: 'Invested', v: _fmtCurShort(psI), c: '#64748b' },
          { l: 'Unr. P&amp;L', v: _plSign(psUPL) + _fmtCurShort(Math.abs(psUPL)), c: _plColor(psUPL) },
          { l: 'Real. P&amp;L', v: _plSign(psRPL) + _fmtCurShort(Math.abs(psRPL)), c: _plColor(psRPL) },
          { l: 'Total P&amp;L', v: _plSign(psTPL) + _fmtCurShort(Math.abs(psTPL)), c: _plColor(psTPL) }
        ];
        for (var _msi = 0; _msi < _mfStats.length; _msi++) {
          if (_msi > 0) h += '<td style="width:1px;background:#f1f5f9"></td>';
          h += '<td style="padding:10px 14px;text-align:center;background:#fafafa">';
          h += '<div style="font-size:10px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">' + _mfStats[_msi].l + '</div>';
          h += '<div style="font-size:14px;font-weight:700;color:' + _mfStats[_msi].c + '">' + _mfStats[_msi].v + '</div>';
          h += '</td>';
        }
        h += '</tr></tbody></table>';
        }
        // Fund holdings table
        if (mpF.length > 0) {
          var _mfThS = 'padding:8px 10px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #f1f5f9;background:#fafafa';
          h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
          h += '<tr>';
          h += '<th style="' + _mfThS + ';text-align:left">Fund</th>';
          h += '<th style="' + _mfThS + ';text-align:right' + (bp ? ';width:20%' : '') + '">Units</th>';
          if (!bp) h += '<th style="' + _mfThS + ';text-align:right">NAV (Cur/Avg)</th>';
          if (!bp) h += '<th style="' + _mfThS + ';text-align:right">All-time high / below</th>';
          if (!bp) h += '<th style="' + _mfThS + ';text-align:right">Alloc (Cur/Tgt)</th>';
          h += '<th style="' + _mfThS + ';text-align:right' + (bp ? ';width:20%' : '') + '">' + (bp ? 'Value' : 'Amount (Cur/Inv)') + '</th>';
          if (!bp) h += '<th style="' + _mfThS + ';text-align:right">P&amp;L</th>';
          h += '</tr>';
          for (var fi = 0; fi < mpF.length; fi++) {
            var f = mpF[fi], fI = parseFloat(f.investment) || 0, fC = parseFloat(f.currentValue) || 0;
            var fPL = fC - fI, fPP = fI > 0 ? (fPL / fI * 100) : 0;
            var fU = parseFloat(f.units) || 0;
            var fCurNav = parseFloat(f.currentNav) || (fU > 0 ? fC / fU : 0);
            var fAvgNav = parseFloat(f.avgNav) || (fU > 0 ? fI / fU : 0);
            var fCurAlloc = parseFloat(f.currentAllocationPct) || 0;
            var fTgtAlloc = parseFloat(f.targetAllocationPct) || 0;
            var fATH = parseFloat(f.athNav) || 0;
            var fBelowATH = parseFloat(f.belowATHPct) || 0;
            var fATHColor = fBelowATH >= 20 ? '#b91c1c' : fBelowATH >= 10 ? '#c2410c' : fBelowATH >= 5 ? '#b45309' : fBelowATH >= 1 ? '#a16207' : '#94a3b8';
            var fATHW = fBelowATH >= 5 ? '700' : '600';
            var fPLColor = _plColor(fPL);
            h += '<tr style="border-bottom:1px solid #f8fafc;' + (fi % 2 === 1 ? 'background:#fafafa' : '') + '">';
            h += '<td style="padding:8px 10px;font-size:13px;color:#1e293b;font-weight:500">' + _escHtml(f.fundName);
            if (f.planName) h += '<div style="font-size:12px;color:#94a3b8;font-weight:400;margin-top:2px">' + _escHtml(f.planName) + '</div>';
            h += '</td>';
            h += '<td style="padding:8px 10px;font-size:13px;color:#64748b;text-align:right">' + fU.toFixed(2) + '</td>';
            if (!bp) h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:600;color:#1e293b">\u20B9' + fCurNav.toFixed(2) + '</div><div style="font-size:12px;color:#94a3b8">\u20B9' + fAvgNav.toFixed(2) + '</div></td>';
            if (!bp) { h += '<td style="padding:8px 10px;text-align:right">';
            if (fATH > 0) {
              h += '<div style="font-size:13px;font-weight:600;color:#1e293b">\u20B9' + fATH.toFixed(2) + '</div>';
              if (fBelowATH > 0) h += '<div style="font-size:12px;font-weight:' + fATHW + ';color:' + fATHColor + '">\u2193' + fBelowATH.toFixed(1) + '%</div>';
            } else { h += '<span style="font-size:12px;color:#e2e8f0">\u2014</span>'; }
            h += '</td>'; }
            if (!bp) h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:600;color:#1e293b">' + fCurAlloc.toFixed(1) + '%</div><div style="font-size:12px;color:#94a3b8">' + fTgtAlloc.toFixed(1) + '%</div></td>';
            if (!bp) h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _fmtCur(fC) + '</div><div style="font-size:12px;color:#94a3b8">' + _fmtCur(fI) + '</div></td>';
            else h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#1e293b;text-align:right">' + _fmtCur(fC) + '</td>';
            if (!bp) h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:' + fPLColor + '">' + _plSign(fPL) + _fmtCur(Math.abs(fPL)) + '</div><div style="font-size:12px;font-weight:600;color:' + fPLColor + '">' + _plSign(fPP) + fPP.toFixed(1) + '%</div></td>';
            h += '</tr>';
          }
          h += '</tbody></table>';
        }
        h += '</div>'; // close MF portfolio card
      }
    }

    // ── Stocks ──
    if (md2.stockPortfolios.length > 0) {
      h += '<div style="font-size:11px;font-weight:700;color:#2563eb;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;padding-left:2px">&#9679; Stocks</div>';
      for (var msi2 = 0; msi2 < md2.stockPortfolios.length; msi2++) {
        var msp = md2.stockPortfolios[msi2];
        var msH = msp.holdings || [];
        var msia = msp.investmentAccountId ? iaLookup[msp.investmentAccountId] : null;
        var mscid = msia && msia.clientId ? _maskId(msia.clientId) : '';
        var ssI = parseFloat(msp.totalInvestment) || 0, ssC = parseFloat(msp.currentValue) || 0;
        var ssPL = ssC - ssI, ssPP = ssI > 0 ? (ssPL / ssI * 100) : 0;

        // ── Redesigned stock portfolio card ──
        h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-top:3px solid #2563eb;border-radius:10px;margin-bottom:16px;overflow:hidden">';
        // Header: name + platform left | current value + returns badge right
        h += '<div style="padding:14px 16px;border-bottom:1px solid #f1f5f9">';
        h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
        h += '<td style="vertical-align:middle">';
        h += '<div style="font-size:16px;font-weight:700;color:#2563eb">' + _escHtml(msp.portfolioName || msp.platformBroker) + '</div>';
        var stkD = [];
        if (msp.platformBroker) stkD.push(_escHtml(msp.platformBroker));
        if (mscid) stkD.push('<span style="font-family:monospace;font-size:12px">' + _escHtml(mscid) + '</span>');
        if (msia && msia.accountType) stkD.push(_escHtml(msia.accountType));
        if (stkD.length > 0) h += '<div style="font-size:13px;color:#94a3b8;margin-top:3px">' + stkD.join(' &middot; ') + '</div>';
        h += '</td>';
        var _sRtColor = _plColor(ssPP), _sRtSign = ssPP >= 0 ? '+' : '';
        h += '<td align="right" style="vertical-align:middle;padding-left:12px">';
        h += '<div style="font-size:20px;font-weight:700;color:#1e293b;line-height:1">' + _fmtCur(ssC) + '</div>';
        if (!bp) h += '<div style="margin-top:4px"><span style="display:inline-block;background:' + _hexBg(_sRtColor, 0.1) + ';color:' + _sRtColor + ';font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px">' + _sRtSign + ssPP.toFixed(1) + '% returns</span></div>';
        h += '</td>';
        h += '</tr></tbody></table></div>';
        // Stats strip: Invested | P&L
        if (!bp) {
        h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-bottom:1px solid #f1f5f9"><tbody><tr>';
        var _stkStats2 = [
          { l: 'Invested', v: _fmtCurShort(ssI), c: '#64748b' },
          { l: 'P&amp;L', v: _plSign(ssPL) + _fmtCurShort(Math.abs(ssPL)), c: _plColor(ssPL) }
        ];
        for (var _ssi = 0; _ssi < _stkStats2.length; _ssi++) {
          if (_ssi > 0) h += '<td style="width:1px;background:#f1f5f9"></td>';
          h += '<td style="padding:10px 14px;text-align:center;background:#fafafa">';
          h += '<div style="font-size:10px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">' + _stkStats2[_ssi].l + '</div>';
          h += '<div style="font-size:14px;font-weight:700;color:' + _stkStats2[_ssi].c + '">' + _stkStats2[_ssi].v + '</div>';
          h += '</td>';
        }
        h += '</tr></tbody></table>';
        }
        // Stock holdings table
        if (msH.length > 0) {
          var _sthS = 'padding:8px 10px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #f1f5f9;background:#fafafa';
          h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
          h += '<tr>';
          h += '<th style="' + _sthS + ';text-align:left">Stock</th>';
          h += '<th style="' + _sthS + ';text-align:left' + (bp ? ';width:22%' : '') + '">Symbol</th>';
          h += '<th style="' + _sthS + ';text-align:right' + (bp ? ';width:12%' : '') + '">Qty</th>';
          if (!bp) h += '<th style="' + _sthS + ';text-align:right">Avg Price</th>';
          if (!bp) h += '<th style="' + _sthS + ';text-align:right">LTP</th>';
          h += '<th style="' + _sthS + ';text-align:right' + (bp ? ';width:20%' : '') + '">' + (bp ? 'Value' : 'Current Value') + '</th>';
          if (!bp) h += '<th style="' + _sthS + ';text-align:right">P&amp;L</th>';
          h += '</tr>';
          for (var shi = 0; shi < msH.length; shi++) {
            var sk = msH[shi], skI = parseFloat(sk.totalInvestment) || 0, skC = parseFloat(sk.currentValue) || 0;
            var skPL = parseFloat(sk.unrealizedPL) || (skC - skI), skPP = parseFloat(sk.unrealizedPLPct) || (skI > 0 ? (skPL / skI * 100) : 0);
            var skPLColor = _plColor(skPL);
            h += '<tr style="border-bottom:1px solid #f8fafc;' + (shi % 2 === 1 ? 'background:#fafafa' : '') + '">';
            h += '<td style="padding:8px 10px;font-size:13px;color:#1e293b;font-weight:500">' + _escHtml(sk.companyName) + '</td>';
            h += '<td style="padding:8px 10px;font-size:13px;font-family:monospace;font-weight:600;color:#475569">' + _escHtml(sk.symbol) + '</td>';
            h += '<td style="padding:8px 10px;font-size:13px;color:#64748b;text-align:right">' + (parseFloat(sk.quantity) || 0) + '</td>';
            if (!bp) h += '<td style="padding:8px 10px;font-size:13px;color:#64748b;text-align:right">\u20B9' + (parseFloat(sk.avgBuyPrice) || 0).toLocaleString('en-IN') + '</td>';
            if (!bp) h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#1e293b;text-align:right">\u20B9' + (parseFloat(sk.currentPrice) || 0).toLocaleString('en-IN') + '</td>';
            h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#1e293b;text-align:right">' + _fmtCur(skC) + '</td>';
            if (!bp) h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:' + skPLColor + '">' + _plSign(skPL) + _fmtCur(Math.abs(skPL)) + '</div><div style="font-size:12px;font-weight:600;color:' + skPLColor + '">' + _plSign(skPP) + skPP.toFixed(1) + '%</div></td>';
            h += '</tr>';
          }
          h += '</tbody></table>';
        }
        h += '</div>'; // close stock portfolio card
      }
    }

    // ── Other Investments ──
    if (md2.otherInvestments.length > 0) {
      h += '<div style="font-size:11px;font-weight:700;color:#d97706;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;padding-left:2px">&#9679; Other Investments</div>';
      h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-top:3px solid #d97706;border-radius:10px;margin-bottom:16px;overflow:hidden">';
      var _oiThS = 'padding:8px 10px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #f1f5f9;background:#fafafa';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
      h += '<tr><th style="' + _oiThS + ';text-align:left;width:20%">Type</th><th style="' + _oiThS + ';text-align:left">Name</th><th style="' + _oiThS + ';text-align:left;width:14%">Category</th><th style="' + _oiThS + ';text-align:right;width:20%">' + (bp ? 'Value' : 'Current Value') + '</th></tr>';
      var moiTotal = 0;
      for (var moi2 = 0; moi2 < md2.otherInvestments.length; moi2++) {
        var moiv = md2.otherInvestments[moi2];
        var moiC2 = parseFloat(moiv.currentValue) || 0;
        moiTotal += moiC2;
        var cat = /^money lent$/i.test(String(moiv.investmentType || '').trim()) ? 'Lent' : (moiv.assetClass || moiv.category || 'Other');
        var catColor = _ASSET_COLORS[cat] || '#94a3b8';
        h += '<tr style="border-bottom:1px solid #f8fafc;' + (moi2 % 2 === 1 ? 'background:#fafafa' : '') + '">';
        h += '<td style="padding:8px 10px;font-size:13px;color:#64748b">' + _escHtml(moiv.investmentType) + '</td>';
        var lentR = /^money lent$/i.test(String(moiv.investmentType || '').trim()) ? _lendRow(d, 'lent', moiv.investmentId) : null;
        h += '<td style="padding:8px 10px;font-size:13px;color:#1e293b;font-weight:500">' + _escHtml(moiv.investmentName)
          + (lentR ? '<div style="font-size:11.5px;color:#64748b;font-weight:400;margin-top:2px;line-height:1.45">' + [lentR.relation && _escHtml(lentR.relation), 'lent ' + formatEmailRupees(lentR.given) + (lentR.givenOn ? ' on ' + _fmtDate(lentR.givenOn) : ''), _lendDue(lentR)].filter(function (x) { return x; }).join(' &middot; ') + '</div>' : '') + '</td>';
        h += '<td style="padding:8px 10px"><span style="background:' + _hexBg(catColor, 0.08) + ';color:' + catColor + ';font-size:10px;font-weight:600;padding:2px 6px;border-radius:3px">' + _escHtml(cat) + '</span></td>';
        h += '<td style="padding:8px 10px;font-size:13px;font-weight:700;color:#1e293b;text-align:right">' + _fmtCur(moiC2) + '</td></tr>';
      }
      h += '<tr style="background:#fafafa;border-top:2px solid #f1f5f9"><td colspan="3" style="padding:8px 10px;font-size:13px;font-weight:600;color:#64748b">Total Other Investments</td>';
      h += '<td style="padding:8px 10px;font-size:14px;font-weight:700;color:#1e293b;text-align:right">' + _fmtCur(moiTotal) + '</td></tr>';
      h += '</tbody></table></div>';
    }

    // ── Liabilities (inside member card) ──
    if (md2.liabilities.length > 0) {
      h += '<div style="font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;padding-left:2px">&#9679; Liabilities</div>';
      h += '<div style="background:#ffffff;border:1px solid #e2e8f0;border-top:3px solid #dc2626;border-radius:10px;margin-bottom:16px;overflow:hidden">';
      var _lbThS = 'padding:8px 10px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #f1f5f9;background:#fafafa';
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>';
      h += '<tr><th style="' + _lbThS + ';text-align:left">Loan</th><th style="' + _lbThS + ';text-align:right;width:20%">Outstanding</th><th style="' + _lbThS + ';text-align:right;width:20%">EMI</th><th style="' + _lbThS + ';text-align:right;width:14%">Interest</th></tr>';
      var mLiabTot = 0, mEmiTot = 0;
      for (var mli = 0; mli < md2.liabilities.length; mli++) {
        var mlb = md2.liabilities[mli];
        var mlBal = parseFloat(mlb.outstandingBalance) || 0;
        var mlEmi = parseFloat(mlb.emiAmount) || 0;
        mLiabTot += mlBal;
        mEmiTot += mlEmi;
        h += '<tr style="border-bottom:1px solid #f8fafc;' + (mli % 2 === 1 ? 'background:#fafafa' : '') + '">';
        // money borrowed from family or friends: from whom, and when it is paid back; a bank loan: the lender and its account
        var famR = /^from family or friend$/i.test(String(mlb.liabilityType || '').trim()) ? _lendRow(d, 'borrowed', mlb.liabilityId) : null;
        var lSub = famR ? [_escHtml(mlb.lenderName), famR.relation && _escHtml(famR.relation), _lendDue(famR)]
          : [_escHtml(mlb.lenderName), mlb.loanAccountNumber ? 'A/C ' + _escHtml(_maskId(String(mlb.loanAccountNumber))) : ''];
        h += '<td style="padding:8px 10px"><div style="font-size:13px;font-weight:600;color:#1e293b">' + (famR ? 'Borrowed' : _escHtml(mlb.liabilityType)) + '</div>'
          + '<div style="font-size:11.5px;color:#64748b;margin-top:2px;line-height:1.45">' + lSub.filter(function (x) { return x; }).join(' &middot; ') + '</div></td>';
        h += '<td style="padding:8px 10px;font-size:13px;font-weight:700;color:#dc2626;text-align:right">' + _fmtCur(mlBal) + '</td>';
        h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:600;color:#1e293b">' + (mlEmi > 0 ? _fmtCur(mlEmi) : '\u2014') + '</div>' + (mlEmi > 0 ? '<div style="font-size:11px;color:#94a3b8">/month</div>' : '') + '</td>';
        h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#b45309;text-align:right">' + (mlb.interestRate ? mlb.interestRate + '%' : '\u2014') + '</td></tr>';
      }
      h += '<tr style="background:#fafafa;border-top:2px solid #f1f5f9">';
      h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#64748b">Total Outstanding</td>';
      h += '<td style="padding:8px 10px;font-size:14px;font-weight:700;color:#dc2626;text-align:right">' + _fmtCur(mLiabTot) + '</td>';
      h += '<td style="padding:8px 10px;font-size:13px;font-weight:600;color:#1e293b;text-align:right">' + (mEmiTot > 0 ? _fmtCur(mEmiTot) : '\u2014') + '</td>';
      h += '<td style="padding:8px 10px;font-size:12px;color:#94a3b8;text-align:right">' + md2.liabilities.length + ' loan' + (md2.liabilities.length !== 1 ? 's' : '') + '</td></tr>';
      h += '</tbody></table></div>';
    }

    h += '</td></tr></tbody></table>'; // close member card
  }

  // ══════════════════════════════════════════════════════════════════
  // 8. GOALS — the same numbers and words as the app's Goals page
  // The money and the SIPs are one pot for all goals: each goal shows what is allocated to it, what it needs today
  // and its status. There is no SIP or lump sum per goal: one amount for all goals together, under the list.
  // ══════════════════════════════════════════════════════════════════
  var goalHealth = data.goalHealth || {};
  var goalAdd = data.goalAdd || { any: false, goals: [] };
  if (full && activeGoals.length > 0) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
    h += _secH('Financial Goals', '#7c3aed');

    var anyPlan = false, anyShort = false;
    for (var gi = 0; gi < activeGoals.length; gi++) {
      var g = activeGoals[gi];
      var gTarget = parseFloat(g.targetAmount) || 0;
      var gh = goalHealth[g.goalId];
      // the app's numbers when the report has them (goalHealth); else the plain progress saved with the goal
      var gCurrent = gh && gh.has != null ? gh.has : (parseFloat(g.currentValue) || 0);
      var gNeed = gh && gh.need != null ? gh.need : gTarget;
      var gProgress = gh ? (gNeed >= 1 ? Math.min(100, (gCurrent / gNeed) * 100) : 100)
        : g.fixedProgressPercent !== undefined ? Math.min(100, g.fixedProgressPercent) : (gTarget > 0 ? Math.min(100, (gCurrent / gTarget) * 100) : 0);
      var gLabel = (gh && gh.status) || g.computedStatus || (gProgress >= 100 ? 'ACHIEVED' : gProgress >= 75 ? 'ALMOST' : gProgress >= 40 ? 'ON TRACK' : 'BEHIND');
      var gColor = gLabel === 'ACHIEVED' ? '#059669' : gLabel === 'ON TRACK' ? '#059669' : gLabel === 'ALMOST' || gLabel === 'DUE' ? '#d97706' : '#ea580c';
      var labelColor = gh ? (gh.label === 'Short-term' ? '#3b82f6' : gh.label === 'Medium-term' ? '#d97706' : gh.label === 'Long-term' ? '#059669' : '#64748b') : '#64748b';
      var gap = gh && gh.gap != null ? gh.gap : Math.max(0, gTarget - gCurrent);
      if (gh) { anyPlan = true; if (gh.status === 'BEHIND') anyShort = true; }

      h += '<div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px;' + (gi < activeGoals.length - 1 ? 'margin-bottom:12px' : '') + '">';

      // Row 1: Name + Status badge
      h += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">';
      h += '<div>';
      h += '<span style="font-size:14px;font-weight:700;color:#1e293b">' + _escHtml(g.goalName) + '</span>';
      if (gh) h += ' <span style="font-size:10px;font-weight:700;color:' + labelColor + ';background:' + _hexBg(labelColor, 0.1) + ';padding:2px 6px;border-radius:10px;margin-left:4px">' + gh.label + '</span>';
      h += '</div>';
      h += '<span style="background:' + _hexBg(gColor, 0.08) + ';color:' + gColor + ';font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px;white-space:nowrap">'
        + (gh && gh.statusText ? _escHtml(gh.statusText) : gProgress.toFixed(0) + '% &middot; ' + gLabel) + '</span>';
      h += '</div>';

      // Row 2: Type + Target Date (an emergency fund has no date to wait for)
      h += '<div style="font-size:12px;color:#64748b;margin-bottom:10px">' + _escHtml(g.goalType);
      if (gh && gh.ef) h += ' &middot; needed any time';
      else {
        h += ' &middot; Target: ' + _fmtDate(g.targetDate);
        if (gh && gh.yearsLeft > 0) h += ' &middot; ' + (gh.yearsLeft < 1 ? Math.max(1, Math.round(gh.yearsLeft * 12)) + ' months left' : gh.yearsLeft.toFixed(1) + ' yrs left');
        if (gh && gh.paidOverYears > 1) h += ' &middot; paid over ' + gh.paidOverYears + ' years';
      }
      h += '</div>';

      // Progress bar: what is allocated, of what it needs today
      h += '<div style="background:#f1f5f9;border-radius:4px;height:6px;margin-bottom:10px;overflow:hidden"><div style="height:6px;border-radius:4px;background:' + gColor + ';width:' + Math.min(gProgress, 100).toFixed(0) + '%"></div></div>';

      // Stats row: Allocated today | Needed today | Goal amount
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:8px"><tbody><tr>';
      if (gh) {
        var buildsIt = gNeed < 1 && gCurrent < 1;   // far away: the SIPs alone build it
        h += '<td style="font-size:11px;color:#64748b">Allocated today<br><span style="font-size:13px;font-weight:600;color:#1e293b">' + _fmtCur(gCurrent) + '</span></td>';
        h += '<td style="font-size:11px;color:#64748b;text-align:center">Needed today<br><span style="font-size:13px;font-weight:600;color:#1e293b">' + (buildsIt ? 'Your SIPs build it' : _fmtCur(gNeed)) + '</span></td>';
        h += '<td style="font-size:11px;color:#64748b;text-align:right">Goal amount<br><span style="font-size:13px;font-weight:600;color:#1e293b">' + _fmtCur(gTarget) + '</span></td>';
      } else {
        h += '<td style="font-size:11px;color:#64748b">Current<br><span style="font-size:13px;font-weight:600;color:#1e293b">' + _fmtCur(gCurrent) + '</span></td>';
        h += '<td style="font-size:11px;color:#64748b;text-align:center">Target<br><span style="font-size:13px;font-weight:600;color:#1e293b">' + _fmtCur(gTarget) + '</span></td>';
        h += '<td style="font-size:11px;color:#64748b;text-align:right">Gap<br><span style="font-size:13px;font-weight:600;color:' + (gap > 0 ? '#d97706' : '#059669') + '">' + (gap > 0 ? _fmtCur(gap) : 'On track') + '</span></td>';
      }
      h += '</tr></tbody></table>';

      // Allocation health (if available)
      if (gh) {
        h += '<div style="background:#f8fafc;border-radius:6px;padding:8px 10px">';
        h += '<div style="font-size:11px;color:#64748b;margin-bottom:4px">' + (gh.bucketMode ? 'Follows its 3 retirement buckets (Income, Stability, Growth)' : 'Its plan for now: <strong>' + gh.recommendedEquity + '% Equity</strong> &middot; <strong>' + gh.recommendedDebt + '% Debt</strong>') + '</div>';
        if (gh.isMapped && gh.actualEquity !== null) {
          // Allocation bar
          h += '<div style="display:flex;align-items:center;gap:6px">';
          var barBg = gh.needsAttention ? '#fef3c7' : '#f1f5f9';
          var eqColor = gh.needsAttention ? '#ef4444' : '#8b5cf6';
          var dtColor = gh.needsAttention ? '#d97706' : '#3b82f6';
          h += '<div style="flex:1;height:5px;border-radius:3px;overflow:hidden;display:flex;background:' + barBg + '">';
          h += '<div style="width:' + gh.actualEquity + '%;height:5px;background:' + eqColor + '"></div>';
          h += '<div style="width:' + (100 - gh.actualEquity) + '%;height:5px;background:' + dtColor + '"></div>';
          h += '</div>';
          h += '<span style="font-size:11px;font-weight:600;color:' + (gh.needsAttention ? '#d97706' : '#64748b') + '">' + gh.actualEquity + '% Equity now</span>';
          h += '</div>';
          if (gh.tooRisky) {
            // only when the app also asks to make it safer (the de-risk email and the Goals page list the switch)
            h += '<div style="font-size:11px;color:#d97706;margin-top:4px">&#9888; ' + gh.mismatch + ' points more equity than its plan for the time left. The Goals page in the app lists the switch.</div>';
          }
        }
        if (!gh.isMapped) {
          h += '<div style="font-size:11px;color:#94a3b8">' + (gh.status === 'BEHIND' ? 'No money allocated to it yet' : gNeed < 1 ? 'Nothing needed for it today' : 'No money allocated to it yet') + '</div>';
        }
        h += '</div>';
      }

      h += '</div>'; // close goal card
    }

    // All goals together: one amount to add (the money and the SIPs are shared, so there is no SIP per goal), worked
    // out on the whole plan by the app's goals code. Three choices, pick one: once, every month, or move SIPs for a year,
    // each with its amount and where it goes; the units and every SIP change are in the app (Goals → Action needed).
    if (goalAdd.any) {
      h += _goalAddBoxHTML(goalAdd, false);
    } else if (anyPlan && !anyShort) {
      h += '<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:10px 14px;margin-top:12px;font-size:12px;color:#065f46">&#10003; <strong>All goals together have what they need today.</strong> Nothing to add'
        + (goalAdd.running > 0 ? '; keep your SIPs running (' + _fmtCur(goalAdd.running) + ' a month).' : '.') + '</div>';
    }
    h += '</td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 8b. FUND PERFORMANCE (Top Gainers + Losers)
  // ══════════════════════════════════════════════════════════════════
  var topGainers = data.topGainers || [];
  var topLosers = data.topLosers || [];
  var topPortfolios = data.topPortfolios || [];
  var bottomPortfolios = data.bottomPortfolios || [];

  if (full && (topGainers.length > 0 || topLosers.length > 0 || topPortfolios.length > 0 || bottomPortfolios.length > 0)) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';

    // Fund Performance
    if (topGainers.length > 0 || topLosers.length > 0) {
      h += _secH('Fund Performance', '#8b5cf6');
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px"><tbody>';

      if (topGainers.length > 0) {
        h += '<tr><td colspan="3" style="padding:8px 10px;font-size:11px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.5px;background:#f0fdf4;border-radius:8px 8px 0 0">&#x2197; Top Gainers</td></tr>';
        for (var tgi = 0; tgi < topGainers.length; tgi++) {
          var tg = topGainers[tgi];
          var tgName = _splitFundName ? _splitFundName(tg.fundName) : tg.fundName;
          h += '<tr' + (tgi < topGainers.length - 1 || topLosers.length > 0 ? ' style="' + _rowBd + '"' : '') + '>';
          h += '<td style="padding:8px 10px"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(tgName) + '</div>';
          if (tg.portfolios && tg.portfolios.length > 0) {
            h += '<div style="margin-top:2px">';
            for (var pi = 0; pi < tg.portfolios.length; pi++) {
              h += '<span style="font-size:10px;color:#64748b;background:#f1f5f9;padding:1px 5px;border-radius:3px;margin-right:3px">' + _escHtml(tg.portfolios[pi]) + '</span>';
            }
            h += '</div>';
          }
          h += '</td>';
          h += '<td style="padding:8px 10px;font-size:12px;color:#64748b;text-align:right">' + _fmtCur(tg.investment) + '</td>';
          h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:#059669">+' + tg.plPct.toFixed(1) + '%</div><div style="font-size:11px;color:#059669">+' + _fmtCur(tg.pl) + '</div></td>';
          h += '</tr>';
        }
      }

      if (topLosers.length > 0) {
        h += '<tr><td colspan="3" style="padding:8px 10px;font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.5px;background:#fef2f2">&#x2198; Top Losers</td></tr>';
        for (var tli = 0; tli < topLosers.length; tli++) {
          var tl = topLosers[tli];
          var tlName = _splitFundName ? _splitFundName(tl.fundName) : tl.fundName;
          h += '<tr' + (tli < topLosers.length - 1 ? ' style="' + _rowBd + '"' : '') + '>';
          h += '<td style="padding:8px 10px"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(tlName) + '</div>';
          if (tl.portfolios && tl.portfolios.length > 0) {
            h += '<div style="margin-top:2px">';
            for (var pli = 0; pli < tl.portfolios.length; pli++) {
              h += '<span style="font-size:10px;color:#64748b;background:#f1f5f9;padding:1px 5px;border-radius:3px;margin-right:3px">' + _escHtml(tl.portfolios[pli]) + '</span>';
            }
            h += '</div>';
          }
          h += '</td>';
          h += '<td style="padding:8px 10px;font-size:12px;color:#64748b;text-align:right">' + _fmtCur(tl.investment) + '</td>';
          h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:#dc2626">' + tl.plPct.toFixed(1) + '%</div><div style="font-size:11px;color:#dc2626">' + _fmtCur(tl.pl) + '</div></td>';
          h += '</tr>';
        }
      }
      h += '</tbody></table>';
    }

    // Portfolio Performance
    if (topPortfolios.length > 0 || bottomPortfolios.length > 0) {
      h += _secH('Portfolio Performance', '#d97706');
      h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px"><tbody>';

      if (topPortfolios.length > 0) {
        h += '<tr><td colspan="3" style="padding:8px 10px;font-size:11px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.5px;background:#f0fdf4;border-radius:8px 8px 0 0">&#x2197; Top Performing</td></tr>';
        for (var tpi = 0; tpi < topPortfolios.length; tpi++) {
          var tp = topPortfolios[tpi];
          h += '<tr' + (tpi < topPortfolios.length - 1 || bottomPortfolios.length > 0 ? ' style="' + _rowBd + '"' : '') + '>';
          h += '<td style="padding:8px 10px"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(tp.portfolioName) + '</div><div style="font-size:11px;color:#94a3b8">' + _escHtml(tp.ownerName) + '</div></td>';
          h += '<td style="padding:8px 10px;font-size:12px;color:#64748b;text-align:right">' + _fmtCur(tp.invested) + '</td>';
          h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:#059669">+' + tp.plPct.toFixed(1) + '%</div><div style="font-size:11px;color:#059669">+' + _fmtCur(tp.pl) + '</div></td>';
          h += '</tr>';
        }
      }

      if (bottomPortfolios.length > 0) {
        h += '<tr><td colspan="3" style="padding:8px 10px;font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.5px;background:#fef2f2">&#x2198; Underperforming</td></tr>';
        for (var bpi = 0; bpi < bottomPortfolios.length; bpi++) {
          var botP = bottomPortfolios[bpi];
          h += '<tr' + (bpi < bottomPortfolios.length - 1 ? ' style="' + _rowBd + '"' : '') + '>';
          h += '<td style="padding:8px 10px"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(botP.portfolioName) + '</div><div style="font-size:11px;color:#94a3b8">' + _escHtml(botP.ownerName) + '</div></td>';
          h += '<td style="padding:8px 10px;font-size:12px;color:#64748b;text-align:right">' + _fmtCur(botP.invested) + '</td>';
          h += '<td style="padding:8px 10px;text-align:right"><div style="font-size:13px;font-weight:700;color:#dc2626">' + botP.plPct.toFixed(1) + '%</div><div style="font-size:11px;color:#dc2626">' + _fmtCur(botP.pl) + '</div></td>';
          h += '</tr>';
        }
      }
      h += '</tbody></table>';
    }

    h += '</td></tr></tbody></table>';
  }

  // ══════════════════════════════════════════════════════════════════
  // 9. ACCOUNT DIRECTORY
  // ══════════════════════════════════════════════════════════════════
  if (!act) {
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + _cs + '"><tbody><tr><td style="padding:20px">';
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:6px"><tbody><tr>';
  h += '<td style="width:3px"><div style="width:3px;height:14px;background:#059669;border-radius:2px"></div></td>';
  h += '<td style="padding-left:10px;font-size:13px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:1.5px">Account Directory</td>';
  h += '</tr></tbody></table>';
  h += '<div style="font-size:13px;color:#64748b;margin-bottom:16px">Who holds what, and where to call. Confidential numbers are masked here and shown in full only inside the app.</div>';

  // Bank Accounts
  if (bankAccounts.length > 0) {
    h += '<div style="font-size:13px;font-weight:600;color:#059669;margin-bottom:8px">&#127974; Bank Accounts</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px"><tbody>';
    h += '<tr style="background:#f1f5f9"><th style="' + _thL + 'width:18%">Member</th><th style="' + _thL + 'width:18%">Bank</th><th style="' + _thL + 'width:22%">Account No</th><th style="' + _thL + 'width:16%">Type</th><th style="' + _thL + 'width:26%">Branch</th></tr>';
    for (var bki = 0; bki < bankAccounts.length; bki++) {
      var bk = bankAccounts[bki];
      var bkMN = memNames[bk.memberId] || '-';
      var bkAN = bk.accountNumber || ''; if (bkAN.length > 4) bkAN = 'XXXX-' + bkAN.slice(-4);
      h += '<tr' + (bki < bankAccounts.length - 1 ? ' style="' + _rowBd + '"' : '') + '>';
      h += '<td style="' + _td + '">' + _escHtml(bkMN) + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;color:#1e293b;font-weight:600">' + _escHtml(bk.bankName) + '</td>';
      h += '<td style="' + _tdMono + '">' + _escHtml(bkAN) + '</td>';
      h += '<td style="' + _td + '">' + _escHtml(bk.accountType || '-') + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;color:#64748b">' + _escHtml(bk.branch || '-') + '</td></tr>';
    }
    h += '</tbody></table>';
    h += _maskedNote('Account numbers');
  }

  // Investment Accounts
  if (investmentAccounts.length > 0) {
    h += '<div style="font-size:13px;font-weight:600;color:#7c3aed;margin-bottom:8px">&#128200; Investment Accounts</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px"><tbody>';
    h += '<tr style="background:#f1f5f9"><th style="' + _thL + 'width:18%">Member</th><th style="' + _thL + 'width:18%">Platform</th><th style="' + _thL + 'width:18%">Client ID</th><th style="' + _thL + 'width:16%">Type</th><th style="' + _thL + 'width:30%">Registered Email</th></tr>';
    for (var iak = 0; iak < investmentAccounts.length; iak++) {
      var ia = investmentAccounts[iak];
      var iaMN = memNames[ia.memberId] || '-';
      h += '<tr' + (iak < investmentAccounts.length - 1 ? ' style="' + _rowBd + '"' : '') + '>';
      h += '<td style="' + _td + '">' + _escHtml(iaMN) + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;color:#1e293b;font-weight:600">' + _escHtml(ia.platform) + '</td>';
      h += '<td style="' + _tdMono + '">' + _escHtml(_maskId(ia.clientId)) + '</td>';
      h += '<td style="' + _td + '">' + _escHtml(ia.accountType || '-') + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;color:#64748b">' + _escHtml(_maskEmail(ia.email)) + '</td></tr>';
    }
    h += '</tbody></table>';
    h += _maskedNote('Client IDs and registered emails');
  }

  // Insurance Policies
  if (activeInsurance.length > 0) {
    var insTypeColors = { 'Health': '#059669', 'Term Life': '#7c3aed', 'Term': '#7c3aed', 'Vehicle': '#2563eb', 'Motor': '#2563eb', 'Home': '#d97706', 'Travel': '#db2777' };
    h += '<div style="font-size:13px;font-weight:600;color:#b45309;margin-bottom:8px">&#128737; Insurance Policies</div>';
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px"><tbody>';
    h += '<tr style="background:#f1f5f9"><th style="' + _thL + 'width:42%">Policy</th><th style="' + _thR + 'width:17%">Cover</th><th style="' + _thR + 'width:21%">Premium</th><th style="' + _thL + 'width:20%">Nominee</th></tr>';
    for (var ipi = 0; ipi < activeInsurance.length; ipi++) {
      var ip = activeInsurance[ipi];
      var ipMN = ip.insuredMember || memNames[ip.memberId] || '-';
      var ipColor = insTypeColors[ip.policyType] || '#64748b';
      var nominee = memNames[ip.nominee] || ip.nominee || (ip.dynamicFields ? (ip.dynamicFields['Nominee'] || ip.dynamicFields['nominee'] || '') : '') || '-';
      var premAmt = parseFloat(ip.premium) || 0;
      var premHtml = premAmt > 0 ? _fmtCur(premAmt) : '-';
      var premFreq = ip.premiumFrequency || '';
      var premDue = ip.premiumDueDate || ip.renewalDate || '', ipDueSay = 'Due: ', ipKind = '', ipEnds = '', ipAbove = 0;
      // the policy's own dates, and whether it is a top-up (the app's rules: react-app utils/insurance.js, in InsuranceRules.js)
      try {
        var ipR = cfInsurance_(), ipD = ipR.dueOf(ip, new Date()), ipE = ipR.endOf(ip, new Date());
        if (ipD) { premDue = ipD.date; ipDueSay = ipR.isLife(ip.policyType) ? 'Due: ' : 'Valid until '; }
        if (ipE) ipEnds = 'Ends: ' + _fmtDate(ipE.date);
        ipKind = ipR.kindWord(ip); ipAbove = ipR.deductibleOf(ip);
      } catch (eIpR) {}
      if (premFreq || premDue || ipEnds) {
        var premD = [];
        if (premFreq) premD.push(_escHtml(premFreq));
        if (premDue) premD.push(ipDueSay + _fmtDate(premDue));
        if (ipEnds) premD.push(ipEnds);
        premHtml += '<div style="font-size:13px;color:#64748b">' + premD.join(' &middot; ') + '</div>';
      }
      h += '<tr' + (ipi < activeInsurance.length - 1 ? ' style="' + _rowBd + '"' : '') + '>';
      h += '<td style="padding:8px"><div style="font-size:13px;color:#1e293b;font-weight:600">' + _escHtml(ip.company) + ' <span style="background:' + _hexBg(ipColor, 0.08) + ';color:' + ipColor + ';font-size:10px;font-weight:600;padding:2px 5px;border-radius:3px;white-space:nowrap">' + _escHtml(ipKind || ip.policyType) + '</span></div>'
        + '<div style="font-size:11.5px;color:#64748b;margin-top:2px;line-height:1.45">' + [_escHtml(ipMN), ip.policyNumber ? 'No. <span style="font-family:monospace">' + _escHtml(ip.policyNumber) + '</span>' : ''].filter(function (x) { return x; }).join(' &middot; ') + '</div></td>';
      h += '<td style="padding:6px 8px;font-size:13px;font-weight:600;color:#1e293b;text-align:right">' + _fmtCur(ip.sumAssured) + (ipAbove > 0 ? '<div style="font-size:11.5px;font-weight:400;color:#64748b">above ' + _fmtCur(ipAbove) + '</div>' : '') + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;color:#475569;text-align:right">' + premHtml + '</td>';
      h += '<td style="padding:6px 8px;font-size:13px;font-weight:600;color:#b45309">' + _escHtml(nominee) + '</td></tr>';
    }
    h += '</tbody></table>';
    h += '<div style="font-size:12px;color:#64748b;margin:8px 0 18px 2px">Policy numbers and nominees are shown in full on purpose: at claim time these are the first things asked for.</div>';
  }

  h += _appCard();
  h += '</td></tr></tbody></table>'; // close Account Directory
  }

  // In an emergency, at the end (the blueprint's note at the top points here), with the family's safety plan at its top
  if (bp) h += '<a name="in-an-emergency" id="in-an-emergency"></a>' + _emergencySection(activeInsurance, memNames, sosHolder, _SOS_CARD_STYLE, { safety: d.safety, show: true });
  else if (full) h += _emergencySection(activeInsurance, memNames, sosHolder, _cs);
  // the action email ends with the monthly statement and the checkup
  if (act) h += _casCardHTML(d.cas) + _checkupHTML(d.checkup) + _goodToKnowHTML(buyOpportunities);

  // FOOTER: the website's, and why this email came
  h += _cfFooterHTML(act ? 'You get this only when something needs doing, at most once a day.' : bp ? 'The Family Financial Blueprint comes once a month to everyone in your family list.' : 'This report comes to everyone in your family list.',
    act ? ['/settings/alerts', 'Choose what it covers'] : ['/settings/email', 'Change who gets it and how often']);

  // Close wrapper
  h += '</td></tr></tbody></table></div>';
  return h;
}


// ══════════════════════════════════════════════════════════════════════
// SIMPLE EMAIL BODY (inline — not the PDF attachment)
// ══════════════════════════════════════════════════════════════════════

function _emailMetricCard(label, value, pl, accentColor) {
  var plHtml = '';
  if (pl !== null && pl !== undefined) {
    var plCol = pl >= 0 ? '#059669' : '#dc2626';
    var plSgn = pl >= 0 ? '+' : '';
    plHtml = '<div style="font-size:11px;color:' + plCol + ';margin-top:2px;">' + plSgn + formatEmailCurrency(pl) + '</div>';
  }
  return '<td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;border-top:3px solid ' + accentColor + ';"><div style="font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#6b7280;">' + _escHtml(label) + '</div><div style="font-size:16px;font-weight:700;color:#0f172a;margin-top:2px;">' + value + '</div>' + plHtml + '</td>';
}

function buildSimpleEmailBody(recipientName, dashData, familyHeadName) {
  var greeting = getTimeBasedGreeting();
  var date = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy');
  var name = recipientName || '';
  var d = dashData || {};
  var ff = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
  var familyLabel = 'Your Family';
  if (familyHeadName) { var pts = familyHeadName.trim().split(/\s+/); familyLabel = (pts.length > 1 ? pts[pts.length - 1] : pts[0]) + ' Family'; }
  var nw = d.netWorth || 0, ta = d.totalAssets || 0, tl = d.totalLiabilities || 0;
  var mfI = parseFloat(d.mfInvested) || 0, mfC = parseFloat(d.mfCurrentValue) || 0;
  var skI = parseFloat(d.stkInvested) || 0, skC = parseFloat(d.stkCurrentValue) || 0;
  var oC = parseFloat(d.otherCurrentValue) || 0;
  var eL = _getImageBase64('https://capitalfriends.in/email/logo.png');
  var h = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="margin:0;padding:0;font-family:' + ff + ';background-color:#f0f4f8;"><div style="margin:0 auto;padding:0;">';
  h += '<div style="background:linear-gradient(135deg,#059669 0%,#047857 50%,#065f46 100%);padding:32px 28px 24px;text-align:center;">';
  h += (eL ? '<img src="' + eL + '" alt="Capital Friends" style="height:44px;width:auto;display:inline-block;margin-bottom:8px;filter:brightness(0) invert(1);" />' : '<div style="margin-bottom:8px;"><span style="font-size:24px;font-weight:800;color:#fff;">Capital</span><span style="font-size:24px;font-weight:800;color:#a7f3d0;">Friends</span></div>');
  h += '<div style="font-size:11px;color:rgba(255,255,255,0.7);letter-spacing:0.5px;">FAMILY PORTFOLIO MANAGER</div></div>';
  h += '<div style="background:#065f46;padding:12px 28px;text-align:center;"><span style="font-size:13px;color:rgba(255,255,255,0.6);">' + _escHtml(date) + '</span><span style="color:rgba(255,255,255,0.3);margin:0 8px;">\u2022</span><span style="font-size:13px;font-weight:700;color:#fff;">' + _escHtml(familyLabel) + '</span></div>';
  h += '<div style="background:#fff;padding:28px;"><p style="margin:0 0 20px;font-size:16px;color:#1e293b;font-weight:600;">' + greeting + (name ? ', ' + _escHtml(name) : '') + '</p>';
  h += '<p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.6;">Here\'s your ' + _escHtml(familyLabel) + ' financial summary for <strong>' + _escHtml(date) + '</strong>. Scroll down for the complete report.</p>';
  h += '<div style="background:linear-gradient(135deg,#ecfdf5 0%,#f0fdf4 100%);border:1px solid #bbf7d0;border-radius:12px;padding:20px 24px;margin-bottom:20px;text-align:center;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#6b7280;margin-bottom:6px;">Net Worth</div><div style="font-size:32px;font-weight:800;color:#065f46;">' + formatEmailCurrency(nw) + '</div></div>';
  h += '<table cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-bottom:20px;"><tr>' + _emailMetricCard('Mutual Funds', formatEmailCurrency(mfC), mfC - mfI, '#10b981') + '<td style="width:12px;"></td>' + _emailMetricCard('Stocks', formatEmailCurrency(skC), skC - skI, '#3b82f6') + '<td style="width:12px;"></td>' + _emailMetricCard('Other Inv.', formatEmailCurrency(oC), null, '#8b5cf6') + '</tr></table>';
  if (tl > 0) h += '<table cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-bottom:20px;"><tr><td style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;"><div style="font-size:11px;color:#991b1b;text-transform:uppercase;letter-spacing:0.5px;">Total Liabilities</div><div style="font-size:18px;font-weight:700;color:#dc2626;margin-top:2px;">' + formatEmailCurrency(tl) + '</div></td><td style="width:12px;"></td><td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;"><div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;">Total Investments</div><div style="font-size:18px;font-weight:700;color:#0f172a;margin-top:2px;">' + formatEmailCurrency(ta) + '</div></td></tr></table>';
  h += '</div>';
  h += '<div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 28px;"><table cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr><td style="vertical-align:middle;text-align:left;">' + (eL ? '<img src="' + eL + '" alt="Capital Friends" style="height:30px;width:auto;display:block;margin-bottom:6px;" />' : '') + '<div style="font-size:11px;color:#94a3b8;margin-top:4px;">Built with love by Jagadeesh Manne</div></td></tr></table></div></div></body></html>';
  return h;
}

function getTimeBasedGreeting() {
  var now = new Date(), ist = new Date(now.getTime() + (now.getTimezoneOffset() * 60000) + 19800000);
  var hr = ist.getHours();
  return hr < 12 ? 'Good Morning' : hr < 17 ? 'Good Afternoon' : 'Good Evening';
}

function formatEmailCurrency(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return '\u20B90';
  var neg = amount < 0, abs = Math.abs(amount), fmt;
  if (abs >= 10000000) fmt = '\u20B9' + (abs / 10000000).toFixed(2) + ' Cr';
  else if (abs >= 100000) fmt = '\u20B9' + (abs / 100000).toFixed(2) + ' L';
  else if (abs >= 1000) fmt = '\u20B9' + (abs / 1000).toFixed(2) + ' K';
  else fmt = '\u20B9' + (abs === Math.floor(abs) ? abs.toFixed(0) : abs.toFixed(2));
  return neg ? '-' + fmt : fmt;
}

/** Rupees the way the app writes them: ₹38,500 under a lakh (Indian grouping), ₹7.04 L and ₹1.20 Cr above. */
function formatEmailRupees(amount) {
  var n = Math.round(Number(amount) || 0), neg = n < 0, abs = Math.abs(n), fmt;
  if (abs >= 10000000) fmt = '₹' + (abs / 10000000).toFixed(2) + ' Cr';
  else if (abs >= 100000) fmt = '₹' + (abs / 100000).toFixed(2) + ' L';
  else { var t = String(abs); fmt = '₹' + (t.length > 3 ? t.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + t.slice(-3) : t); }
  return neg ? '-' + fmt : fmt;
}

function formatCurrencyForEmail(amount) { return formatEmailCurrency(amount); }
function buildConsolidatedEmailBody(data, reportType) { return buildDashboardPDFHTML(data); }
function buildConsolidatedEmailBodyInlineStyles(data, reportType) { return buildDashboardPDFHTML(data); }

/**
 * ============================================================================
 * ACTIONEMAIL.GS - "Action required": one email for everything that needs doing
 * ============================================================================
 * The family gets two emails. The Family Financial Blueprint (EmailTemplate.js, once a month) says what the family
 * has, where it is, and what to do if something happens. This one comes only when something needs doing, at most
 * once a day: dates coming up or late (premiums and renewals, EMIs, what matures, their own reminders), the goals' steps (add money,
 * make goal money safer), the retirement buckets, funds that just crossed a level below their all-time high,
 * portfolios to rebalance, the monthly statement, and the checkup (a missing nominee, the family emergency note).
 *
 * It uses the same template and look as the blueprint: buildDashboardPDFHTML(data) with data.mode = 'action'.
 */

var AE_CARD_ = 'background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:20px;';
var AE_TH_ = 'padding:8px 10px;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;background:#f8fafc';
var AE_TD_ = 'padding:10px;font-size:13px;color:#334155;border-top:1px solid #f1f5f9;vertical-align:top';
var AE_DAY_ = 864e5;
var AE_REMINDERS_URL_ = 'https://capitalfriends.in/reminders';

function _aeCard(inner) {
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + AE_CARD_ + '"><tbody><tr><td style="padding:20px">' + inner + '</td></tr></tbody></table>';
}
function _aeBadge(text, col) {
  return '<span style="background:' + _hexBg(col, 0.08) + ';color:' + col + ';font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px;white-space:nowrap">' + text + '</span>';
}
function _aeDay(d) { return Utilities.formatDate(d, 'Asia/Kolkata', 'd MMM'); }
function _aeIn(days) { return days < 0 ? (-days === 1 ? '1 day late' : -days + ' days late') : days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'; }

/** The note at the top: how many things to do (funds below their high are not counted: there is nothing to do). */
function _actionNoteHTML(count, toKnow) {
  var todo = count > 0;
  var bg = todo ? '#fffbeb' : '#eff6ff', bd = todo ? '#fde68a' : '#bfdbfe', col = todo ? '#b45309' : '#1d4ed8';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:' + bg + ';border:1px solid ' + bd + ';border-radius:10px;margin-bottom:16px"><tbody><tr><td style="padding:14px 18px">';
  h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody><tr>';
  h += '<td style="vertical-align:top;width:28px;padding-right:10px"><div style="font-size:18px;line-height:1">' + (todo ? '&#128276;' : '&#128161;') + '</div></td>';
  h += '<td style="vertical-align:top"><div style="font-size:13px;font-weight:700;color:' + col + ';margin-bottom:4px">'
    + (todo ? 'Action required &middot; ' + count + ' thing' + (count === 1 ? '' : 's') + ' to do' : 'Good to know &middot; nothing to do') + '</div>';
  h += '<div style="font-size:13px;color:#64748b;line-height:1.5">' + (todo
    ? 'Everything that needs doing, in one email, the most urgent first.' + (toKnow ? ' At the end, something good to know.' : '') + ' Your Family Financial Blueprint still comes once a month.'
    : 'Nothing needs doing. Some of your funds are well below their highest price: details below.') + '</div>';
  h += '</td></tr></tbody></table></td></tr></tbody></table>';
  return h;
}

/**
 * The dates: the ones this email is about (it.now) in a table, the late first; the others that are open in one small line, so
 * nobody reads the same thing twice as something new. Two columns, so it fits a phone.
 */
function _dueSoonHTML(items) {
  if (!items || !items.length) return '';
  var now = items.filter(function (it) { return it.now; }), rest = items.filter(function (it) { return !it.now; });
  var h = _secH('Dates', '#d97706', now.length ? _aeBadge(now.length + ' date' + (now.length > 1 ? 's' : ''), '#d97706') : '');
  var td = 'padding:10px;border-top:1px solid #f1f5f9;vertical-align:top';
  if (now.length) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate"><tbody>'
      + '<tr style="background:#f8fafc"><td style="' + AE_TH_ + '">What</td><td style="' + AE_TH_ + ';text-align:right">Date</td></tr>';
    now.forEach(function (it) {
      var col = it.days <= 1 ? '#dc2626' : it.days <= 7 ? '#d97706' : '#64748b';   // late, today or tomorrow: red
      var sub = [it.member, it.sub, it.amount ? formatEmailRupees(it.amount) : ''].filter(function (x) { return x; }).map(_escHtml).join(' &middot; ');
      h += '<tr><td style="' + td + '"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(it.title) + '</div>' + (sub ? '<div style="font-size:12px;color:#64748b;margin-top:2px;line-height:1.45">' + sub + '</div>' : '')
        + (it.say ? '<div style="font-size:12px;color:#b91c1c;margin-top:3px;line-height:1.45">' + _escHtml(it.say) + '</div>' : '')
        + (it.isLast ? '<div style="font-size:12px;color:#64748b;margin-top:3px;line-height:1.45">This is the last email about it. It stays in the app until you mark it.</div>' : '') + '</td>'
        + '<td style="' + td + ';text-align:right;white-space:nowrap"><div style="font-size:13px;font-weight:700;color:#1e293b">' + _aeDay(it.date) + '</div><div style="font-size:12px;color:' + col + ';margin-top:2px">' + _aeIn(it.days) + '</div></td></tr>';
    });
    h += '</tbody></table>';
  }
  if (rest.length) h += '<div style="font-size:12.5px;color:#64748b;line-height:1.6;margin-top:' + (now.length ? '10' : '0') + 'px"><strong style="color:#475569">Also open:</strong> '
    + rest.map(function (it) { return _escHtml(it.title) + ' (' + _aeDay(it.date) + (it.days < 0 ? ', late' : '') + ')'; }).join(', ') + '.</div>';
  h += '<div style="margin-top:12px"><a href="' + AE_REMINDERS_URL_ + '" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:9px 14px;border-radius:8px">Open Reminders &rsaquo;</a></div>';
  return _aeCard(h);
}

/** A numbered step heading, as in the app's "This month" card. */
function _aeStepHead(n, title, sub) {
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 10px"><tbody><tr>'
    + '<td style="width:30px;vertical-align:top"><span style="display:inline-block;width:22px;height:22px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;line-height:22px;text-align:center">' + n + '</span></td>'
    + '<td style="vertical-align:top"><div style="font-size:14px;font-weight:700;color:#1e293b;line-height:1.4">' + title + '</div>'
    + (sub ? '<div style="font-size:12.5px;color:#64748b;line-height:1.5;margin-top:2px">' + sub + '</div>' : '') + '</td></tr></tbody></table>';
}

/** Units with Indian grouping and 3 decimals: 10723.6764 -> 10,723.676 */
function _aeUnits(u) {
  var t = (Math.floor(Number(u) * 1000) / 1000).toFixed(3).split('.');
  var i = t[0], last3 = i.slice(-3), rest = i.slice(0, -3);
  return (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3 + '.' + t[1];
}

/**
 * Financial goals, as the app's Goals > This month card: the same actions in the same order, each for all goals
 * together. 1. Rebalance (equity to debt, one table per person), 2. Add money (pick one of three ways).
 */
function _goalActionsHTML(goalAdd, steps, moves) {
  var hasAdd = goalAdd && goalAdd.any, list = steps || [];
  if (!hasAdd && !list.length) return '';
  var n = (list.length ? 1 : 0) + (hasAdd ? 1 : 0), k = 0;
  var h = _secH('Financial goals', '#7c3aed', _aeBadge(n + ' action' + (n > 1 ? 's' : ''), '#7c3aed'));
  h += '<div style="font-size:13px;color:#64748b;line-height:1.5;margin:-4px 0 16px">' + (n > 1 ? 'Do them in this order. ' : '') + 'Each one is for all your goals together: the money is shared, so these are the exact funds to use.</div>';
  if (list.length) {
    var total = list.reduce(function (t, st) { return t + (st.total || 0); }, 0);
    var helps = [];
    list.forEach(function (st) { (st.goalName ? [st.goalName] : []).concat(st.helps || []).forEach(function (g) { if (g && helps.indexOf(g) < 0) helps.push(g); }); });
    h += _aeStepHead(++k, 'Rebalance: move ' + formatEmailRupees(total) + ' from equity to debt',
      helps.length ? 'Makes ' + helps.map(escHtml_).join(', ') + ' safer: money needed soon should not be in equity, where a fall just before its date would hurt.'
        : 'All goals together hold more equity than their plan.');
    h += '<div style="margin:0 0 4px">';
    list.forEach(function (st, i) { h += _goalStepHTML(st, i); });
    h += '<div style="font-size:12px;color:#94a3b8;line-height:1.5;margin-top:8px">Import your latest statement first, so the units are today&rsquo;s. Sell in units, then buy with that money in the same person&rsquo;s name.</div></div>';
  }
  if (hasAdd) {
    if (list.length) h += '<div style="border-top:1px solid #f1f5f9;margin:16px 0"></div>';
    var debtFirst = (goalAdd.buys || []).some(function (b) { return b.kind === 'debt'; });
    h += _aeStepHead(++k, 'Add money: pick one', 'Either one is enough. It counts for all goals together' + (debtFirst ? ': it goes into debt or liquid funds first, because that is what your goals are short of today.' : '.'));
    h += _goalAddBoxHTML(goalAdd, true, { noHead: true, noButton: true });
  }
  h += '<div style="margin-top:16px"><a href="https://capitalfriends.in/goals?tab=month" style="display:inline-block;background:#7c3aed;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 16px;border-radius:8px">See the steps in Capital Friends &rsaquo;</a></div>';
  return _aeCard(h);
}

/** One person's part of the rebalance: what to sell (in units) and what to buy, in their name. Two columns, so it fits a phone. */
function _goalStepHTML(st, i) {
  var where = [st.portfolioName, st.owner && st.portfolioName.indexOf(String(st.owner).split(' ')[0]) < 0 ? st.owner : '', st.platform].filter(function (x) { return x; }).join(' · ');
  var td = 'padding:10px;border-top:1px solid #f1f5f9;vertical-align:top';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;margin-top:' + (i ? '10px' : '0') + '"><tbody>'
    + '<tr style="background:#f8fafc"><td style="padding:8px 10px;font-size:12px;font-weight:700;color:#334155">' + escHtml_(where) + '</td>'
    + '<td style="padding:8px 10px;font-size:12px;font-weight:700;color:#334155;text-align:right;white-space:nowrap">' + formatEmailRupees(st.total) + '</td></tr>';
  (st.sells || []).forEach(function (r) {
    h += '<tr><td style="' + td + '">' + _aeBadge('SELL', '#dc2626') + ' <span style="font-size:13px;font-weight:600;color:#1e293b">' + escHtml_(_splitFundName(r.fundName)) + '</span></td>'
      + '<td style="' + td + ';text-align:right;white-space:nowrap"><div style="font-size:13px;font-weight:700;color:#1e293b">' + (r.units == null ? '&ndash;' : (r.all ? 'all ' : '') + _aeUnits(r.units) + ' <span style="font-weight:400;color:#64748b">units</span>') + '</div>'
      + '<div style="font-size:12px;color:#64748b;margin-top:1px">&asymp; ' + formatEmailRupees(r.value) + '</div></td></tr>';
  });
  h += '<tr><td style="' + td + '">' + _aeBadge('BUY', '#059669') + ' <span style="font-size:13px;font-weight:600;color:#1e293b">' + (st.buyFund ? escHtml_(_splitFundName(st.buyFund)) : 'A liquid or debt fund of your choice') + '</span>'
    + '<div style="font-size:12px;color:#64748b;margin-top:3px">with the money from the sale</div></td>'
    + '<td style="' + td + ';text-align:right;white-space:nowrap"><div style="font-size:13px;font-weight:700;color:#059669">' + formatEmailRupees(st.total) + '</div></td></tr>';
  return h + '</tbody></table>';
}

/** The monthly statement: ask CAMS for it, then import it. */
function _casCardHTML(cas) {
  if (!cas) return '';
  var funds = cas.funds !== false, banks = cas.banks || [];
  var h = _secH(banks.length ? cas.month + ' statements' : 'Monthly statement', '#7c3aed');
  (funds ? casSteps_() : []).concat(banks.length ? [bankSteps_(cas.month, banks)] : []).forEach(function (it, i) {
    h += '<div style="padding:' + (i ? '10px' : '0') + ' 0 10px;' + (i ? 'border-top:1px solid #f1f5f9;' : '') + '"><div style="font-size:13px;font-weight:700;color:#1e293b">' + escHtml_(it.title) + '</div>'
      + '<div style="font-size:13px;color:#475569;line-height:1.5;margin-top:2px">' + escHtml_(it.description) + '</div></div>';
  });
  if (cas.since && funds) h += '<div style="font-size:12px;color:#94a3b8;margin:2px 0 12px">' + escHtml_(cas.since) + '</div>';
  var btn = function (url, bg, text) { return '<a href="' + url + '" style="display:inline-block;background:' + bg + ';color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:9px 14px;border-radius:8px;margin:0 8px 8px 0">' + text + ' &rsaquo;</a>'; };
  if (funds) h += btn(CAMS_CAS_URL_, '#0f172a', 'Open CAMS') + btn(APP_IMPORT_URL_, '#7c3aed', banks.length ? 'Import mutual funds' : 'Import in Capital Friends');
  if (banks.length) h += btn(APP_BANKS_URL_, '#7c3aed', 'Import bank and cards');
  return _aeCard(h);
}

/** The checkup: what the family is missing (cover, nominees, the emergency note, a Will). */
function _checkupHTML(items) {
  if (!items || !items.length) return '';
  var h = _secH('Financial checkup', '#dc2626');
  items.forEach(function (it, i) {
    h += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="' + (i ? 'border-top:1px solid #f1f5f9;' : '') + '"><tbody><tr>'
      + '<td style="width:30px;padding:10px 0;vertical-align:top"><div style="width:22px;height:22px;background:' + _hexBg(it.col, 0.1) + ';border-radius:50%;text-align:center;line-height:22px;font-size:12px">&#9888;</div></td>'
      + '<td style="padding:10px 8px;vertical-align:top"><div style="font-size:13px;font-weight:700;color:' + it.col + ';margin-bottom:2px">' + _escHtml(it.title) + '</div><div style="font-size:12px;color:#64748b;line-height:1.45">' + _escHtml(it.desc) + '</div></td>'
      + '<td style="padding:10px 0;vertical-align:middle;text-align:right;width:84px">' + _aeBadge(it.sev, it.col) + '</td></tr></tbody></table>';
  });
  return _aeCard(h);
}

/**
 * Good to know (nothing to do): funds the family holds that are well below their highest NAV. Last in the email,
 * after a divider, in calm colours, so nobody reads it as an alarm or as advice to buy.
 */
function _goodToKnowHTML(list) {
  if (!list || !list.length) return '';
  var h = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 16px"><tbody><tr>'
    + '<td style="border-top:1px solid #cbd5e1;width:40%"></td>'
    + '<td style="padding:0 12px;white-space:nowrap;font-size:11px;font-weight:700;letter-spacing:1.2px;color:#64748b;text-align:center">GOOD TO KNOW &middot; NOTHING TO DO</td>'
    + '<td style="border-top:1px solid #cbd5e1;width:40%"></td></tr></tbody></table>';
  var c = _secH('Funds below their high', '#2563eb');
  c += '<div style="font-size:13px;color:#64748b;line-height:1.5;margin:-4px 0 12px">Funds you hold whose price (NAV) is well below its highest. Markets go up and down, so this is normal. If you were already planning to add money to one of them, it costs less now.</div>';
  c += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate"><tbody>'
    + '<tr style="background:#f8fafc"><td style="' + AE_TH_ + '">Fund</td><td style="' + AE_TH_ + ';text-align:right">Below its high</td></tr>';
  list.forEach(function (bo) {
    c += '<tr><td style="padding:10px;border-top:1px solid #f1f5f9;vertical-align:top"><div style="font-size:13px;font-weight:600;color:#1e293b">' + _escHtml(bo.fundName)
      + (bo.isNew ? ' <span style="background:#eff6ff;color:#1d4ed8;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:2px">NEW</span>' : '') + '</div>'
      + '<div style="font-size:12px;color:#64748b;margin-top:2px">' + (bo.portfolios && bo.portfolios.length ? bo.portfolios.map(_escHtml).join(', ') : _escHtml(bo.portfolioName)) + '</div></td>'
      + '<td style="padding:10px;border-top:1px solid #f1f5f9;text-align:right;vertical-align:top;white-space:nowrap;font-size:14px;font-weight:700;color:#334155">' + bo.belowATHPct.toFixed(1) + '%</td></tr>';
  });
  c += '</tbody></table>';
  return h + _aeCard(c);
}

// ── The monthly statement ────────────────────────────────────────────────

/** The two steps of the monthly statement, as in the old reminder email. */
function casSteps_() {
  return [
    { title: '1. Ask CAMS for your statement', description: 'On the CAMS website choose Detailed statement, the period from your last import (or 01-Jan-2000), with zero-balance folios, and your email. It arrives as a PDF with your password.' },
    { title: '2. Import it in Capital Friends', description: 'Mutual Funds \u2192 Import statement: choose the PDF, type the password. New SIPs, SWPs and switches are added; nothing you have is duplicated.' }
  ];
}

var APP_BANKS_URL_ = 'https://capitalfriends.in/accounts/import-statement';
/** last month's bank and card statements (Income & expenses > Actual spending), in the words of the two steps above */
function bankSteps_(month, accounts) {
  return { title: 'Bank and card statements', description: 'Download ' + month + '\u2019s from your bank\u2019s app (PDF, Excel or CSV) and import them in Income & expenses \u2192 Actual spending. Not in yet: ' + accounts.slice(0, 6).join(', ') + (accounts.length > 6 ? ' and ' + (accounts.length - 6) + ' more' : '') + '.' };
}
/**
 * The accounts whose statements the family imports (Spending.js) and whose newest import was before this month began, so last month is not in
 * or not whole. Those nobody imported for four months are left alone.
 */
function banksDue_(today) {
  var sh = getSheet(SPEND_SHEET_); if (!sh) return [];
  var tz = Session.getScriptTimeZone(), day = function (back) { return Utilities.formatDate(new Date(today.getFullYear(), today.getMonth() - back, 1, 12), tz, 'yyyyMMdd'); }, start = day(0), old = day(4), last = {};
  spendRead_(sh).forEach(function (r) { var m = /^I(\d{8})/.exec(String(r[13] || '')); if (m && r[5] && !(last[r[5]] > m[1])) last[r[5]] = m[1]; });
  return Object.keys(last).filter(function (a) { return last[a] < start && last[a] >= old; }).sort();
}

/**
 * Are last month's statements due today? On the day chosen in Settings (else 5 days after the last SIP date of the month, or the 10th),
 * once a month, for what the family imports: the CAS of the funds, and bank and cards. Returns { day, since, month: 'December',
 * funds: true | false, banks: [accounts] } or null.
 */
function casDueToday_(today) {
  today = today || new Date();
  if (String(getSetting('CasReminder') || 'ON').toUpperCase() !== 'ON') return null;
  if (settingDay_(getSetting('CasReminderSent'), 'yyyy-MM') === Utilities.formatDate(today, Session.getScriptTimeZone(), 'yyyy-MM')) return null;
  var txAll = []; try { txAll = getAllMFTransactions() || []; } catch (e) { }
  var sipMax = 0, yearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()), last = null;
  txAll.forEach(function (t) {
    var d = incomeParseDay_(t.date); if (!d) return;
    if (!last || d > last) last = d;
    if (String(t.type).toUpperCase() === 'BUY' && /SIP/i.test(t.transactionType || '') && d >= yearAgo && d.getDate() > sipMax) sipMax = d.getDate();
  });
  var day = Math.min(28, Math.max(1, parseInt(getSetting('CasReminderDay'), 10) || (sipMax ? sipMax + 5 : 10)));
  if (today.getDate() < day) return null;
  var banks = []; try { banks = banksDue_(today); } catch (eBanks) { log('banksDue_: ' + eBanks); }
  if (!txAll.length && !banks.length) return null;
  return { day: day, since: last ? 'Your last statement in the app ends on ' + incomeFmtDate_(last) + '.' : '', funds: txAll.length > 0, banks: banks,
    month: Utilities.formatDate(new Date(today.getFullYear(), today.getMonth() - 1, 15), Session.getScriptTimeZone(), 'MMMM') };
}

// ── What goes in it ──────────────────────────────────────────────────────

/**
 * The dates coming up or late, by the app's own rules (react-app utils/autoReminders.js, in ReminderRules.js): premiums and
 * renewals, EMIs, what matures, money lent or borrowed, and the family's own reminders. Each says which of its emails is due.
 */
function dueDates_(today) {
  try {
    var d = { insurancePolicies: getAllInsurancePolicies() || [], otherInvList: getAllInvestments() || [], liabilityList: getAllLiabilities() || [], reminderList: getAllReminders() || [], settings: { ReminderMail: getSetting('ReminderMail') || '', TaxLeft: getSetting('TaxLeft') || '' } };
    return cfReminders_().forMail(JSON.parse(JSON.stringify(d)), today || new Date());
  } catch (e) { log('dueDates_: ' + e); return []; }
}

/**
 * Everything that needs doing today, from the report data (buildDashboardReportData). The email is sent only when
 * this has something new or due today; the rules for that are in sendActionEmail_.
 */
function buildActionEmailData_(rep, today) {
  today = today || new Date();
  var t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var daysTo = function (v) { var d = v instanceof Date ? v : new Date(v); if (isNaN(d.getTime())) return null; return { d: d, n: Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t0) / AE_DAY_) }; };
  var due = dueDates_(today);
  (rep.activeGoals || []).forEach(function (g) {
    if (g.status === 'Achieved' || g.goalType === 'Emergency Fund' || !g.targetDate) return;
    var x = daysTo(g.targetDate); if (!x || x.n < -30 || x.n > 90) return;
    var stage = 'n'; try { stage = cfReminders_().mailStage({ days: x.n, notice: 90 }); } catch (eStage) {}
    due.push({ title: (g.goalName || 'Goal') + ': its date', sub: x.n > 0 ? 'Goals in the app shows the withdraw steps' : 'Withdraw in the app, then mark it done', member: '', date: x.d, days: x.n, amount: 0, key: 'goal:' + g.goalId + ':' + g.targetDate, stage: stage });
  });
  due.sort(function (a, b) { return a.days - b.days; });

  var steps = (rep.goalMoves && rep.goalMoves.steps) || [];
  var buckets = []; try { buckets = bucketActionItems_(today) || []; } catch (e) { buckets = []; }
  var cas = casDueToday_(today);
  // the checkup: what the family would miss most on a bad day
  var check = [], pol = rep.activeInsurance || [];
  var ptype = function (p) { return String(p.policyType || '').toLowerCase(); };
  if (!(rep.safety && (rep.safety.contacts || []).length))
    check.push({ sev: 'IMPORTANT', col: '#dc2626', title: 'Add whom your family should call first', desc: 'The people your family should call on a hard day. They open "In an emergency" in the Family Financial Blueprint every family member gets. Capital Friends: Family > Safety plan.' });
  if (!pol.some(function (p) { return ptype(p) === 'term life' || ptype(p) === 'life insurance'; }))
    check.push({ sev: 'CRITICAL', col: '#dc2626', title: 'No term life insurance', desc: 'Your family would lose your income. A term plan of 10 to 15 times your yearly income covers it.' });
  if (!(rep.healthCover > 0)) check.push({ sev: 'CRITICAL', col: '#dc2626', title: 'No health insurance', desc: 'One hospital stay can use up years of savings. A family floater of at least 10 lakh covers most of it.' });
  else if (rep.healthCover < 500000) check.push({ sev: 'WARNING', col: '#d97706', title: 'Health cover is ' + formatEmailRupees(rep.healthCover), desc: 'A single hospital stay can cost more than this. A top-up policy raises the cover for a small premium.' });
  pol.forEach(function (p) {
    if (/term|life|health/.test(ptype(p)) && !String(p.nominee || '').trim())
      check.push({ sev: 'WARNING', col: '#d97706', title: 'No nominee on ' + (p.policyName || p.policyType), desc: (p.company ? p.company + ' ' : 'The insurer ') + 'needs a nominee for a quick claim. Add one with the insurer, then in Capital Friends.' });
  });
  var buy = rep.buyOpportunities || [];
  // a portfolio that the goals' move changes this time is left out of Portfolio rebalance: the move sells its funds,
  // so its fund shares change; its rebalance shows again after the next statement
  var touched = {};
  steps.forEach(function (st) { if (st.portfolioId) touched[st.portfolioId] = st.portfolioName; (st.sells || []).forEach(function (r) { if (r.portfolioId) touched[r.portfolioId] = r.portfolioName; }); });
  var reb = (rep.rebalanceItems || []).filter(function (r) { return !touched[r.portfolioId]; });
  var rebSkipped = []; (rep.rebalanceItems || []).forEach(function (r) { if (touched[r.portfolioId] && rebSkipped.indexOf(r.portfolioName) < 0) rebSkipped.push(r.portfolioName); });
  var count = due.length + (rep.goalAdd && rep.goalAdd.any ? 1 : 0) + steps.length + buckets.length + (reb.length ? 1 : 0) + (cas ? 1 : 0) + check.length;
  return { mode: 'action', dueSoon: due, goalSteps: steps, bucketItems: buckets, cas: cas, checkup: check, rebalanceItems: reb, rebalanceSkipped: rebSkipped, actionCount: count };
}

// ── When it is sent ──────────────────────────────────────────────────────
// One "Action required" email instead of the separate bucket, statement, goal de-risk and reminder emails. It goes to
// the person who looks after the money (alertRecipients_), at most once a day, and only when there is a reason. A date is a
// reason 8 times at most: when its notice starts, a week before, the day before, on its day, and while nobody marks it as paid or
// done, 3, 10, 17 and 24 days after it (an EMI or a monthly premium: once a month). Then it stays in the app only. A new goal step, bucket
// action, statement or checkup item is a reason once; one still open comes back after a while, a few times (below), never
// every day. Funds below their high never send it on their own: they come along at the end as "good to know".
// The switches in Settings > Alerts & reminders still work, and each date has its own on the Reminders page.
// Settings['ActionEmailSent'] = { day: 'yyyy-mm-dd' (the last email), keys: { key: { first, last, n (times it was in one) } } }.
var ACTION_REMIND_ = { step: { every: 14, max: 4 }, bucket: { every: 7, max: 4 }, add: { every: 30, max: 3 }, reb: { every: 30, max: 3 } };
var AE_STAGES_ = ['n', 'w', 'e', 'd', 'l1', 'l2', 'l3', 'l4'];   // the emails of one date (react-app utils/autoReminders.js, mailStage)
function actionEmailOn_() { return String(getSetting('ActionEmail') || 'ON').toUpperCase() !== 'OFF'; }

/** every open item's key, how often it may come back (days; 0: never) and how many times in all. was: its key before Jan 2027 */
function actionEmailKeys_(rep, ad) {
  var out = [], R = ACTION_REMIND_;
  (ad.dueSoon || []).forEach(function (it) { if (it.stage) out.push({ k: it.key + ':' + it.stage, every: 0, was: it.stage === 'n' ? it.key : it.stage === 'd' ? it.key + ':day' : '' }); });
  (ad.goalSteps || []).forEach(function (st) { out.push({ k: st.t === 'protect' ? 'goal:' + st.goalId + ':eq' + st.eqTarget : 'family:' + st.portfolioId, every: R.step.every, max: R.step.max }); });
  if (rep.goalAdd && rep.goalAdd.any) out.push({ k: 'add:' + Math.round((Number(rep.goalAdd.lump) || 0) / 50000), every: R.add.every, max: R.add.max });   // a much bigger shortfall is new
  (ad.bucketItems || []).forEach(function (it) { out.push({ k: 'bucket:' + it.key, every: R.bucket.every, max: R.bucket.max }); });
  if (ad.cas) out.push({ k: 'cas:' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM'), every: 0 });
  (ad.rebalanceItems || []).forEach(function (r) { out.push({ k: 'reb:' + r.portfolioId, every: R.reb.every, max: R.reb.max }); });
  (ad.checkup || []).forEach(function (c) { out.push({ k: 'check:' + c.title, every: 0, quiet: true }); });
  return out;
}

/**
 * Called by the daily background job (MasterDataSync.dailyUserSync). Returns { sent, reason }.
 * @param today  for tests; @param dry  true: work it out, send nothing, save nothing (returns the email too)
 */
function sendActionEmail_(today, dry) {
  today = today || new Date();
  if (!actionEmailOn_()) return { sent: 0, reason: 'off' };
  var tz = Session.getScriptTimeZone(), todayKey = Utilities.formatDate(today, tz, 'yyyy-MM-dd');
  var mem = incomeJson_(getSetting('ActionEmailSent'), {});
  var seen = (mem && mem.keys) || {};
  if (mem.day === todayKey && !dry) return { sent: 0, reason: 'sent today' };   // the sync runs 3 times a day
  var rep = buildDashboardReportData();
  if (!rep) return { sent: 0, reason: 'no data' };
  var ad = buildActionEmailData_(rep, today);
  // the switches in Settings > Alerts & reminders
  if (String(getSetting('AlertsBuckets') || 'ON').toUpperCase() === 'OFF') ad.bucketItems = [];
  if (String(getSetting('AlertsGoals') || 'ON').toUpperCase() === 'OFF') { ad.goalSteps = []; rep = Object.assign({}, rep, { goalAdd: { any: false, goals: [] } }); }
  var keys = actionEmailKeys_(rep, ad);
  keys.forEach(function (x) { if (!seen[x.k] && x.was && seen[x.was]) seen[x.k] = seen[x.was]; });   // sent before these keys: not new
  var ago = function (day) { return day ? Math.round((today - new Date(day + 'T00:00:00')) / 864e5) : 1e9; };
  var fresh = keys.filter(function (x) { return !seen[x.k] && !x.quiet; });
  var newCheck = keys.filter(function (x) { return x.quiet && !seen[x.k]; });
  var again = keys.filter(function (x) { return seen[x.k] && x.every > 0 && ago(seen[x.k].last) >= x.every && (seen[x.k].n || 1) < x.max; });
  // forget what is done, so if it comes back it is new again (a date that is still open keeps all its emails)
  var next = {}; keys.forEach(function (x) { if (seen[x.k]) next[x.k] = seen[x.k]; });
  (ad.dueSoon || []).forEach(function (it) { AE_STAGES_.forEach(function (s) { var k = it.key + ':' + s; if (seen[k]) next[k] = seen[k]; }); });
  var send = fresh.length > 0 || again.length > 0 || newCheck.length > 0;
  if (!send) { if (!dry) updateSetting('ActionEmailSent', JSON.stringify({ day: mem.day || '', keys: next })); return { sent: 0, reason: 'nothing new' }; }
  // the dates this email is about, and those whose own email would come in the next 3 days (said here, not again on their own);
  // the others that are open go in one line
  var isFresh = {}; fresh.forEach(function (x) { isFresh[x.k] = true; });
  ad.dueSoon = (ad.dueSoon || []).map(function (it) {
    var stage = isFresh[it.key + ':' + it.stage] ? it.stage : '';
    if (it.next && !next[it.key + ':' + it.next]) { stage = it.next; keys.push({ k: it.key + ':' + it.next }); }
    return Object.assign({}, it, { now: !!stage, isLast: !!stage && it.days < 0 && stage === it.last });
  }).filter(function (it) { return it.now || it.days <= 0 || it.stage || next[it.key + ':n']; });
  var dueNow = ad.dueSoon.filter(function (it) { return it.now; });
  ad.actionCount = dueNow.length + (rep.goalAdd && rep.goalAdd.any ? 1 : 0) + (ad.goalSteps || []).length + (ad.bucketItems || []).length
    + ((ad.rebalanceItems || []).length ? 1 : 0) + (ad.cas ? 1 : 0) + (ad.checkup || []).length;
  var html = buildDashboardPDFHTML(Object.assign({}, rep, ad));
  var first = dueNow[0], firstTitle = first ? first.title + (first.days < 0 ? ' (' + _aeIn(first.days) + ')' : '') : (ad.goalSteps || []).length ? 'make your goal money safer' : rep.goalAdd && rep.goalAdd.any ? 'your goals need more money'
    : (ad.bucketItems || []).length ? ad.bucketItems[0].title : ad.cas ? (ad.cas.banks || []).length ? 'add the ' + ad.cas.month + ' statements' : 'your monthly mutual fund statement' : (ad.rebalanceItems || []).length ? 'rebalance a portfolio' : (ad.checkup || [])[0] ? ad.checkup[0].title : 'something to do';
  var reminder = !fresh.length && !newCheck.length;
  var subject = 'Capital Friends' + (reminder ? ' reminder' : '') + ': ' + ad.actionCount + ' thing' + (ad.actionCount === 1 ? '' : 's') + ' to do' + ' \u00b7 ' + firstTitle;
  if (dry) return { sent: 0, reason: 'dry', subject: subject, html: html, fresh: fresh.map(function (x) { return x.k; }), again: again.map(function (x) { return x.k; }) };
  // the same news on every phone and computer where notifications are on (Push.js); it never stops the email
  var pushed = 0; try { pushed = pushDay_(dueNow, ad.actionCount, firstTitle, ad.cas); } catch (e) { log('pushDay_: ' + e); }
  var recipients = alertRecipients_();
  if (!recipients.length && !pushed) return { sent: 0, reason: 'no recipient' };
  var text = 'You have ' + ad.actionCount + ' thing(s) to do. Open Capital Friends to see them: https://capitalfriends.in/action-items';
  var n = 0;
  recipients.forEach(function (r) {
    try { GmailApp.sendEmail(r.email, subject, text, { htmlBody: html, name: 'Capital Friends' }); n++; }
    catch (e) { log('sendActionEmail_ to ' + r.email + ': ' + e); }
  });
  if (n || pushed) {
    keys.forEach(function (x) { var r0 = next[x.k]; next[x.k] = { first: r0 ? r0.first : todayKey, last: todayKey, n: (r0 ? r0.n || 1 : 0) + 1 }; });
    updateSetting('ActionEmailSent', JSON.stringify({ day: todayKey, keys: next }));
    // the month's statement is now asked for in here: the old reminder's own note says it was sent
    if (ad.cas) updateSetting('CasReminderSent', Utilities.formatDate(today, tz, 'yyyy-MM'));
  }
  return { sent: n, pushed: pushed, reason: reminder ? 'reminder' : 'new', keys: keys.length };
}

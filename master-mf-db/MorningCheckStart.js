/**
 * Starts the momentum-screener GitHub job ("Morning check") on weekday mornings.
 *
 * GitHub's own schedule (7:35 and 8:35 am) can start hours late (21 Dec 2026: 2:14 pm and 3:39 pm), while a job started
 * through GitHub's API begins within seconds. A daily Apps Script timer at about 7:30 am India time (Google runs it within
 * 15 minutes either side) calls startMorningCheck. GitHub's schedule stays as the backup; a second run the same morning
 * does no harm (it stops, or finds nothing new).
 *
 * Needs the Script property GITHUB_DISPATCH_TOKEN: a fine-grained GitHub token for the momentum-screener repository only,
 * with "Actions: Read and write". If the token is missing, expired or refused, the run fails and Google emails the failure.
 *
 * One-time set-up: run installMorningCheckTrigger once from the editor.
 */
var MORNING_CHECK_URL = 'https://api.github.com/repos/jagadeeshkmanne/momentum-screener/actions/workflows/morning.yml/dispatches';

function startMorningCheck() {
  var dow = Number(Utilities.formatDate(new Date(), 'Asia/Kolkata', 'u'));   // 1 = Monday ... 7 = Sunday
  if (dow > 5) return 'weekend: nothing to start';
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_DISPATCH_TOKEN');
  if (!token) throw new Error('GITHUB_DISPATCH_TOKEN is not set (Project Settings > Script properties)');
  var res = UrlFetchApp.fetch(MORNING_CHECK_URL, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify({ ref: 'main' })
  });
  var code = res.getResponseCode();
  if (code !== 204) throw new Error('GitHub did not start the Morning check: HTTP ' + code + ' ' + res.getContentText().slice(0, 200));
  Logger.log('Morning check started');
  return 'started';
}

/** Run once from the editor. Replaces any earlier timer for startMorningCheck. */
function installMorningCheckTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'startMorningCheck') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('startMorningCheck').timeBased().atHour(7).nearMinute(30).everyDays(1).inTimezone('Asia/Kolkata').create();
  Logger.log('Timer set: startMorningCheck every day at about 7:30 am India time (weekends skipped)');
  return 'installed';
}

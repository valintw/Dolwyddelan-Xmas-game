/**
 * Dolwyddelan Christmas Adventure: score table.
 *
 * Paste this into Extensions > Apps Script on a Google Sheet, then deploy it
 * as a web app (Execute as: Me, Who has access: Anyone). The game posts a
 * finished score here and reads back the top of the table.
 *
 * The sheet gets a "Scores" tab with these columns:
 *   When | Name | Score | Difficulty | Minutes | Hints | Hide
 * To hide a score from the public table, type anything in its Hide cell.
 * Deleting the row works too.
 *
 * Scores come from players' browsers, so this is an honour system: the checks
 * below stop junk and obvious nonsense, not a determined cheat.
 */

var SHEET_NAME = 'Scores';
var HEADERS = ['When', 'Name', 'Score', 'Difficulty', 'Minutes', 'Hints', 'Hide'];
var DIFFICULTIES = ['easy', 'medium', 'hard'];
var MAX_SCORE = 50000;   // well above a full game on Hard
var MAX_NAME = 20;
var TOP = 20;            // how many rows the game shows

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cleanName_(raw) {
  var name = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);
  // Stop a name being read as a spreadsheet formula.
  if (/^[=+\-@]/.test(name)) name = "'" + name;
  return name;
}

/** The game posts { name, score, diff, ms, hints } as JSON. */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e && e.postData && e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Could not read that score.' });
  }
  if (!data || typeof data !== 'object') return json_({ ok: false, error: 'Could not read that score.' });

  var name = cleanName_(data.name);
  var score = Math.floor(Number(data.score));
  var diff = String(data.diff || '').toLowerCase();
  var ms = Number(data.ms);
  var hints = Math.floor(Number(data.hints));

  if (!name || name === 'You') return json_({ ok: false, error: 'Please give a name.' });
  if (DIFFICULTIES.indexOf(diff) < 0) return json_({ ok: false, error: 'Unknown difficulty.' });
  if (!(score >= 0 && score <= MAX_SCORE)) return json_({ ok: false, error: 'That score does not look right.' });
  if (!(ms >= 0 && ms < 7 * 24 * 3600000)) return json_({ ok: false, error: 'That time does not look right.' });
  if (!(hints >= 0 && hints < 1000)) hints = 0;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    getSheet_().appendRow([new Date(), name, score, diff, Math.max(1, Math.round(ms / 60000)), hints, '']);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}

/** The game asks for the top scores with a plain GET. */
function doGet(e) {
  var rows = getSheet_().getDataRange().getValues().slice(1);
  var list = rows
    .filter(function (r) { return r[1] !== '' && r[2] !== '' && !String(r[6] || '').trim(); })
    .map(function (r) {
      var when = r[0] instanceof Date ? r[0].toISOString() : String(r[0]);
      return { when: when, name: String(r[1]).replace(/^'/, ''), score: Number(r[2]) || 0, diff: String(r[3]), minutes: Number(r[4]) || 0, hints: Number(r[5]) || 0 };
    })
    .sort(function (a, b) { return b.score - a.score || a.minutes - b.minutes || (a.when < b.when ? -1 : 1); })
    .slice(0, TOP);
  return json_({ ok: true, scores: list });
}

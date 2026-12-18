/**
 * Dolwyddelan Christmas Adventure: score table.
 *
 * Paste this into Extensions > Apps Script on a Google Sheet, then deploy it
 * as a web app (Execute as: Me, Who has access: Anyone). The game posts
 * scores here and reads back the top of the table.
 *
 * The sheet gets a "Scores" tab with these columns:
 *   When | Name | Score | Difficulty | Minutes | Hints | Hide | Run | Status | Scene | Language
 * Each game has its own Run id. Players who opt in update their row as they
 * go, so one game is one row. To hide a score from the public table, type
 * anything in its Hide cell. Deleting the row works too.
 *
 * Scores come from players' browsers, so this is an honour system: the checks
 * below stop junk and obvious nonsense, not a determined cheat.
 */

var SHEET_NAME = 'Scores';
var HEADERS = ['When', 'Name', 'Score', 'Difficulty', 'Minutes', 'Hints', 'Hide', 'Run', 'Status', 'Scene', 'Language'];
var COL = { when: 1, name: 2, score: 3, diff: 4, minutes: 5, hints: 6, hide: 7, run: 8, status: 9, scene: 10, lang: 11 };
var DIFFICULTIES = ['easy', 'medium', 'hard'];
var MAX_SCORE = 50000;   // well above a full game on Hard
var MAX_NAME = 20;
var TOP = 20;            // how many rows the game shows
var WANDERED_MS = 24 * 3600000;  // unfinished and quiet this long: "wandered off"

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < HEADERS.length) {
    // Sheets made by the first version of this script lack the newer columns.
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Basic name filter for the village score table (English and Welsh). Not clever, just enough to stop the obvious.
var RUDE_PART = ['fuck', 'fuk', 'fvck', 'fck', 'phuck', 'shit', 'cunt', 'kunt', 'wank', 'bollock', 'bolock', 'twat', 'nigg', 'nigga', 'fagg', 'bitch', 'whore', 'slut', 'bastard', 'bastad', 'dickhead', 'asshole', 'arsehole', 'motherf', 'cocksuck', 'jizz', 'spastic', 'retard', 'rapist', 'paedo', 'pedo', 'nonce', 'ffwc', 'ffyc', 'cachu', 'cotsyn', 'pidyn', 'twlldin', 'hitler', 'nazi'];
var RUDE_WORD = ['cock', 'cocks', 'prick', 'piss', 'arse', 'ass', 'tits', 'titty', 'fag', 'pussy', 'rape', 'paki', 'coon', 'spaz', 'cum', 'dildo', 'porn', 'sex', 'cont', 'coc', 'bolocs'];
function rudeName(t) {
  var s = String(t || '').toLowerCase();
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  s = s.replace(/[0@4]/g, function (c) { return c === '0' ? 'o' : 'a'; }).replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/8/g, 'b');
  var words = s.split(/[^a-z]+/).filter(Boolean), flat = words.join(''), squash = flat.replace(/(.)\1+/g, '$1');
  if (RUDE_PART.some(function (w) { return flat.indexOf(w) >= 0 || squash.indexOf(w) >= 0; })) return true;
  return words.concat([flat]).some(function (w) { return RUDE_WORD.indexOf(w) >= 0; });
}

function cleanText_(raw, max) {
  var t = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
  // Stop text being read as a spreadsheet formula.
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t;
}

/**
 * The game posts { run, name, score, diff, ms, hints, done, scene, lang } as JSON.
 * A known run id updates that game's row; a new one adds a row.
 */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e && e.postData && e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Could not read that score.' });
  }
  if (!data || typeof data !== 'object') return json_({ ok: false, error: 'Could not read that score.' });

  var name = cleanText_(data.name, MAX_NAME);
  var score = Math.floor(Number(data.score));
  var diff = String(data.diff || '').toLowerCase();
  var ms = Number(data.ms);
  var hints = Math.floor(Number(data.hints));
  var run = String(data.run || '');
  var done = data.done === true;
  var scene = cleanText_(data.scene, 60);
  var lang = data.lang === 'cy' ? 'Cymraeg' : 'English';

  if (!name || name === 'You') return json_({ ok: false, error: 'Please give a name.' });
  if (rudeName(name)) return json_({ ok: false, error: 'Let’s keep it friendly. Try another name.' });
  if (DIFFICULTIES.indexOf(diff) < 0) return json_({ ok: false, error: 'Unknown difficulty.' });
  if (!(score >= 0 && score <= MAX_SCORE)) return json_({ ok: false, error: 'That score does not look right.' });
  if (!(ms >= 0 && ms < 7 * 24 * 3600000)) return json_({ ok: false, error: 'That time does not look right.' });
  if (!/^[a-z0-9]{8,32}$/.test(run)) run = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  if (!(hints >= 0 && hints < 1000)) hints = 0;

  var row = [new Date(), name, score, diff, Math.max(1, Math.round(ms / 60000)), hints, '', run, done ? 'finished' : 'playing', done ? '' : scene, lang];

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = getSheet_();
    var last = sh.getLastRow();
    var found = last > 1 ? sh.getRange(2, COL.run, last - 1, 1).createTextFinder(run).matchEntireCell(true).findNext() : null;
    if (found) {
      var r = found.getRow();
      var old = sh.getRange(r, 1, 1, HEADERS.length).getValues()[0];
      if (old[COL.status - 1] === 'finished') return json_({ ok: true, run: run });  // a finished game stays as it was
      row[COL.hide - 1] = old[COL.hide - 1];   // keep any moderation
      sh.getRange(r, 1, 1, HEADERS.length).setValues([row]);
    } else {
      sh.appendRow(row);
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, run: run });
}

/**
 * The game asks for the top scores with a plain GET. Passing ?run=<id> marks
 * that game's row with you: true. Run ids are never sent back, because a run
 * id is what lets a game update its row.
 */
function doGet(e) {
  var now = Date.now(), mine = String((e && e.parameter && e.parameter.run) || '');
  var rows = getSheet_().getDataRange().getValues().slice(1);
  var list = rows
    .filter(function (r) { return r[COL.name - 1] !== '' && r[COL.score - 1] !== '' && !String(r[COL.hide - 1] || '').trim(); })
    .map(function (r) {
      var w = r[COL.when - 1], t = w instanceof Date ? w.getTime() : Date.parse(w) || 0;
      var st = String(r[COL.status - 1] || 'finished');   // rows from the first version were all finished games
      if (st === 'playing' && now - t > WANDERED_MS) st = 'wandered';
      return {
        when: t ? new Date(t).toISOString() : '',
        name: String(r[COL.name - 1]).replace(/^'/, ''),
        score: Number(r[COL.score - 1]) || 0,
        diff: String(r[COL.diff - 1]),
        minutes: Number(r[COL.minutes - 1]) || 0,
        hints: Number(r[COL.hints - 1]) || 0,
        you: !!mine && String(r[COL.run - 1] || '') === mine,
        status: st
      };
    })
    .sort(function (a, b) { return b.score - a.score || a.minutes - b.minutes || (a.when < b.when ? -1 : 1); })
    .slice(0, TOP);
  return json_({ ok: true, scores: list });
}

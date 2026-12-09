// Checks the score table end to end without Google: runs leaderboard/Code.gs
// against a fake spreadsheet, serves the game from a different port (so the
// browser treats it as cross-origin, like the real site), then posts and reads
// scores through the game's own buttons. Run from the tools folder:
//   node score-table-test.js
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const API = 8801, SITE = 8800;

// Fake Apps Script environment.
const rows = []; let made = false;
const sheet = { appendRow: r => rows.push(r.slice()), setFrozenRows() {}, getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }) };
const gs = { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => (made ? sheet : null), insertSheet: () => { made = true; return sheet; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Date, JSON, Math, String, Number };
vm.createContext(gs); vm.runInContext(fs.readFileSync(path.join(root, 'leaderboard/Code.gs'), 'utf8'), gs);

let preflights = 0;
const api = http.createServer((req, res) => {
  // Apps Script can't answer preflight requests, so the game must never trigger one.
  if (req.method === 'OPTIONS') { preflights++; res.writeHead(405); return res.end(); }
  let body = ''; req.on('data', c => (body += c)); req.on('end', () => {
    const out = req.method === 'POST' ? gs.doPost({ postData: { contents: body } }) : gs.doGet({});
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(out.s);
  });
});

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/var SCORES_URL = '[^']*';/, `var SCORES_URL = 'http://127.0.0.1:${API}/exec';`)
  .replace("  state = freshState(); resetSheep(); renderInv(); setScene('square');",
    "  window.__end = function (sc) { state.score = sc; state.playMs = 1500000; state.diff = 'medium'; credits(); };\n  state = freshState(); resetSheep(); renderInv(); setScene('square');");
const site = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html); });

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failed++; };
const post = body => new Promise(r => { const q = http.request({ port: API, method: 'POST', path: '/exec', headers: { 'Content-Type': 'text/plain' } }, s => { let d = ''; s.on('data', c => (d += c)); s.on('end', () => r(JSON.parse(d))); }); q.end(body); });

(async () => {
  await new Promise(r => api.listen(API, r)); await new Promise(r => site.listen(SITE, r));
  try {
    check((await post(JSON.stringify({ name: 'Urien', score: 4200, diff: 'hard', ms: 2400000, hints: 0 }))).ok, 'script accepts a normal score');
    check(!(await post(JSON.stringify({ name: 'Cheat', score: 999999, diff: 'hard', ms: 1, hints: 0 }))).ok, 'script refuses an impossible score');
    check(!(await post(JSON.stringify({ name: '', score: 5, diff: 'easy', ms: 1, hints: 0 }))).ok, 'script refuses a blank name');
    check(!(await post('not json')).ok, 'script refuses junk');
    await post(JSON.stringify({ name: '=1+1', score: 10, diff: 'easy', ms: 60000, hints: 0 }));
    check(rows[rows.length - 1][1] === "'=1+1", 'formula-looking names are stored as plain text');

    const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${SITE}/`); await p.waitForTimeout(300);
    await p.click('#crawlSkip'); await p.waitForTimeout(3600);
    check(await p.isVisible('#scoresBtn'), 'Score table button shows when SCORES_URL is set');
    await p.click('#scoresBtn'); await p.waitForTimeout(800);
    check((await p.$$('table.board tbody tr')).length === 2, 'table lists the scores');
    await p.click('#boardClose'); await p.waitForTimeout(300);
    await p.evaluate(() => __end(3000)); await p.waitForTimeout(400);
    check(await p.isVisible('#boardName'), 'credits ask for a name when none was given');
    await p.fill('#boardName', 'Megan'); await p.click('#boardGo'); await p.waitForTimeout(1200);
    check(/table/.test(await p.textContent('#boardMsg')), 'posting from the credits works');
    check(/Megan/.test(await p.$eval('tr.you', e => e.textContent).catch(() => '')), 'the new score is highlighted');
    check(preflights === 0, 'no preflight requests (Apps Script cannot answer them)');
    check(!errs.length, 'no page errors ' + errs.join(' '));
    await b.close();
  } finally { api.close(); site.close(); }
  process.exit(failed ? 1 : 0);
})();

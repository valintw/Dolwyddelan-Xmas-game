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
// rows[0] is the header row, like a real sheet. Ranges are 1-based.
const rows = []; let made = false;
const range = (r, c, nr, nc) => ({
  getValues: () => rows.slice(r - 1, r - 1 + nr).map(x => { const o = []; for (let i = 0; i < nc; i++) o.push(x[c - 1 + i] === undefined ? '' : x[c - 1 + i]); return o; }),
  setValues: v => v.forEach((x, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; x.forEach((y, j) => { rows[r - 1 + i][c - 1 + j] = y; }); }),
  createTextFinder: t => ({ matchEntireCell() { return this; }, findNext() { for (let i = r - 1; i < r - 1 + nr; i++) if (String(rows[i] && rows[i][c - 1]) === t) return { getRow: () => i + 1 }; return null; } })
});
const sheet = { appendRow: r => rows.push(r.slice()), setFrozenRows() {}, getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
  getRange: (r, c, nr = 1, nc = 1) => range(r, c, nr, nc), getDataRange: () => range(1, 1, rows.length, Math.max(0, ...rows.map(r => r.length))) };
const gs = { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => (made ? sheet : null), insertSheet: () => { made = true; return sheet; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { getUuid: () => require('crypto').randomUUID() }, Date, JSON, Math, String, Number };
vm.createContext(gs); vm.runInContext(fs.readFileSync(path.join(root, 'leaderboard/Code.gs'), 'utf8'), gs);

let preflights = 0;
const api = http.createServer((req, res) => {
  // Apps Script can't answer preflight requests, so the game must never trigger one.
  if (req.method === 'OPTIONS') { preflights++; res.writeHead(405); return res.end(); }
  let body = ''; req.on('data', c => (body += c)); req.on('end', () => {
    const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    const out = req.method === 'POST' ? gs.doPost({ postData: { contents: body } }) : gs.doGet({ parameter: q });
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
const get = q => new Promise(r => http.get({ port: API, path: '/exec?top=1' + (q || '') }, s => { let d = ''; s.on('data', c => (d += c)); s.on('end', () => r(JSON.parse(d))); }));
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
    // One game, several updates: still one row, and a finished game can't be changed afterwards.
    const n0 = rows.length;
    await post(JSON.stringify({ run: 'abcdef0123456789', name: 'Dewi', score: 50, diff: 'easy', ms: 60000, hints: 0, scene: 'The square' }));
    await post(JSON.stringify({ run: 'abcdef0123456789', name: 'Dewi', score: 400, diff: 'easy', ms: 600000, hints: 1, scene: 'The pub' }));
    check(rows.length === n0 + 1 && rows[rows.length - 1][2] === 400 && rows[rows.length - 1][8] === 'playing', 'updates to one game change its row instead of adding rows');
    await post(JSON.stringify({ run: 'abcdef0123456789', name: 'Dewi', score: 900, diff: 'easy', ms: 900000, hints: 1, done: true }));
    await post(JSON.stringify({ run: 'abcdef0123456789', name: 'Dewi', score: 49999, diff: 'easy', ms: 900000, hints: 1 }));
    check(rows[rows.length - 1][2] === 900 && rows[rows.length - 1][8] === 'finished', 'a finished game stays as it was');
    const pub = await get('');
    check(pub.scores.every(x => !('run' in x)) && !JSON.stringify(pub).includes('abcdef0123456789'), 'run ids are never sent to viewers');
    check((await get('&run=abcdef0123456789')).scores.filter(x => x.you).length === 1, 'asking with your run id marks your row');

    const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${SITE}/`); await p.waitForTimeout(300);
    check(await p.isVisible('#liveOpt'), 'start screen offers live score updates');
    await p.check('#crawlLive'); await p.click('#crawlSkip'); await p.waitForTimeout(400);
    check(/name/.test(await p.textContent('#liveMsg')) && await p.isVisible('#crawlStart'), 'opting in without a name asks for one');
    const before = rows.length;
    await p.fill('#crawlName', 'Megan'); await p.click('#crawlSkip'); await p.waitForTimeout(3600);
    for (let i = 0; i < 3; i++) { await p.click('#dialogue'); await p.waitForTimeout(150); }
    await p.click('#mapBtn'); await p.waitForTimeout(300);
    await p.mouse.click(...await (async () => { const bb = await p.locator('canvas').boundingBox(); return [bb.x + bb.width * 0.5, bb.y + bb.height * 0.5]; })());
    await p.waitForTimeout(2500);
    check(rows.length === before + 1 && rows[rows.length - 1][1] === 'Megan' && rows[rows.length - 1][8] === 'playing', 'moving scene puts an opted-in player on the table');
    const liveRow = rows.length - 1;
    await p.evaluate(() => __end(3000)); await p.waitForTimeout(1500);
    check(rows.length === before + 1 && rows[liveRow][8] === 'finished' && rows[liveRow][2] === 3375, 'finishing updates the same row as finished');
    check(/your-row|Megan/.test(await p.$eval('tr.you', e => e.textContent).catch(() => '')), 'credits highlight your live row');
    await p.click('#againBtn'); await p.waitForTimeout(3000);
    await p.reload(); await p.waitForTimeout(300); await p.uncheck('#crawlLive'); await p.fill('#crawlName', ''); await p.click('#crawlSkip'); await p.waitForTimeout(3600);
    check(await p.isVisible('#scoresBtn'), 'Score table button shows when SCORES_URL is set');
    await p.click('#scoresBtn'); await p.waitForTimeout(800);
    check((await p.$$('table.board tbody tr')).length >= 3, 'table lists the scores');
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

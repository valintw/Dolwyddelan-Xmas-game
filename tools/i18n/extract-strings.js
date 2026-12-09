// Pulls every piece of English the player can see out of index.html into
// lang/strings.csv: one row per line, with who says it or where it appears.
// Welsh already in the CSV is kept, so this can be re-run after editing the game.
//
//   cd tools/i18n && npm install && node extract-strings.js
//
// Columns: English | Welsh | Where | Notes
// The English column is the key the game looks lines up by, so leave it as it is.
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), walk = require('acorn-walk');
const csv = require('./csv.js');

const root = path.join(__dirname, '..', '..');
const htmlPath = path.join(root, 'index.html');
const csvPath = path.join(root, 'lang', 'strings.csv');
const html = fs.readFileSync(htmlPath, 'utf8');

const found = new Map();   // English -> { where: Set, order }
let order = 0;
function add(text, where) {
  if (typeof text !== 'string') return;
  const t = text.trim(); if (!t) return;
  if (!found.has(t)) found.set(t, { where: new Set(), order: order++ });
  if (where) found.get(t).where.add(where);
}

/* ---------- fixed text in the page (elements marked data-i18n) ---------- */
const body = html.slice(html.indexOf('<body') >= 0 ? html.indexOf('<body') : 0, html.lastIndexOf('<script type="application/json"'));
for (const m of body.matchAll(/<(\w+)([^>]*\bdata-i18n\b(?!-)[^>]*)>([\s\S]*?)<\/\1>/g)) {
  const id = (m[2].match(/\bid="([^"]+)"/) || [])[1];
  add(m[3], 'Page text' + (id ? ' (' + id + ')' : ''));
}
for (const m of body.matchAll(/<(\w+)([^>]*\bdata-i18n-attr="([^"]+)"[^>]*)>/g)) {
  for (const a of m[3].split(',')) { const v = (m[2].match(new RegExp('\\b' + a + '="([^"]*)"')) || [])[1]; if (v) add(v, 'Page text (' + a + ')'); }
}

/* ---------- text in the game code ---------- */
const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
const ast = acorn.parse(js, { ecmaVersion: 2020, locations: true });

// Calls whose string arguments are code, not text.
const CODE_CALLS = new Set(['$', 'setScene', 'sfx', 'convo', 'give', 'take', 'has', 'addEventListener', 'removeEventListener', 'createElement', 'querySelector',
  'querySelectorAll', 'getElementById', 'add', 'remove', 'toggle', 'contains', 'v', 'voice', 'getItem', 'setItem', 'removeItem', 'matchMedia', 'setAttribute',
  'getAttribute', 'removeAttribute', 'split', 'join', 'replace', 'indexOf', 'test', 'match', 'fetch', 'setProperty', 'getPropertyValue', 'closest', 'createLinearGradient',
  'addColorStop', 'setMimeType', 'insertAdjacentHTML', 'lock', 'fs', 'rect', 'circle', 'ellipse', 'rrect', 'poly', 'vgrad', 'glow', 'mountain', 'stoneWall', 'person',
  'updateMusic', 'themeFor', 'Blob', 'encodeURIComponent', 'hashLine', 'mood']);
// Object keys whose values are code or colours.
const CODE_KEYS = new Set(['coat', 'hat', 'hatCol', 'hair', 'scarf', 'beard', 'glove', 'apron', 'mode', 'next', 'type', 'id', 'look2', 'col', 'colour', 'color', 'style',
  'skin', 'shoes', 'legs', 'trousers', 'dress', 'shawl', 'tie', 'theme', 'era', 'scene', 'method', 'headers', 'diff', 'run', 'key', 'cls', 'icon', 'side', 'pose', 'item', 'band', 'mood']);
const isText = v => /[A-Za-z]/.test(v) && !/^#[0-9a-f]{3,8}$/i.test(v) && !/^rgba?\(/.test(v) && !/^[a-z0-9_\-.]+$/.test(v)
  && !/^[A-G][#b]?m?7?$/.test(v) && !/^\d/.test(v) && !/\dpx\b/.test(v) && !/^https?:/.test(v) && !/^[A-Za-z]+\/[A-Za-z]+/.test(v)
  && !/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(v) && !/^(Escape|Enter|AbortError|BUTTON|A|SPAN|You)$/.test(v) && !/^\w+>\w+$/.test(v) && !/^[\w-]+:[\w-]+/.test(v) && !/[{};]\s*$/.test(v) && !/<\/?[a-z]/i.test(v.replace(/<\/?b>/g, ''));

// Name of the conversation (TREES key) or function a node sits in, for the Where column.
function placeOf(anc) {
  for (let i = anc.length - 1; i >= 0; i--) {
    const a = anc[i], p = anc[i - 1];
    if (a.type === 'Property' && p && p.type === 'ObjectExpression' && anc[i - 2] && anc[i - 2].type === 'VariableDeclarator' && anc[i - 2].id.name === 'TREES') return 'Talking to ' + (a.key.name || a.key.value);
    if (a.type === 'FunctionDeclaration') return 'in ' + a.id.name + '()';
  }
  return '';
}
function speakerOf(arr) {
  const s = arr.elements[0];
  if (!s || s.type !== 'Literal' || typeof s.value !== 'string' || arr.elements.length > 3) return null;
  return s.value === '' || (s.value.length <= 24 && !/[.?!…:>]/.test(s.value) && /^[A-Z]/.test(s.value)) ? s.value : null;
}
// Text joined together with + can't be translated piece by piece: report it so it can be rewritten with TF().
const fragments = [];
function inJoin(anc) {
  for (let i = anc.length - 2; i >= 0; i--) {
    const a = anc[i];
    if (a.type === 'BinaryExpression' && a.operator === '+') return true;
    if (a.type === 'ConditionalExpression' || a.type === 'LogicalExpression' || a.type === 'ParenthesizedExpression') continue;
    return false;
  }
  return false;
}

walk.fullAncestor(ast, (node, anc) => {
  if (node.type !== 'Literal' || typeof node.value !== 'string') return;
  const p = anc[anc.length - 2], gp = anc[anc.length - 3], v = node.value;
  // Explicit: T('...') and TF('...') always count, whatever they look like.
  if (p.type === 'CallExpression' && p.arguments[0] === node && p.callee.type === 'Identifier' && (p.callee.name === 'T' || p.callee.name === 'TF')) {
    add(v, (placeOf(anc) || 'Game text') + (/\{\w+\}/.test(v) ? '' : '')); return;
  }
  if (!isText(v)) return;
  if (p.type === 'CallExpression') { const c = p.callee; const n = c.name || (c.property && c.property.name); if (CODE_CALLS.has(n)) return; }
  if (p.type === 'NewExpression') return;
  if (p.type === 'BinaryExpression' && p.operator !== '+') return;
  if (inJoin(anc)) { fragments.push(v + '   [line ' + node.loc.start.line + ']'); return; }   // fragments of joined-up text must be wrapped in T()/TF() as whole sentences
  if (p.type === 'SwitchCase' || p.type === 'MemberExpression') return;
  if (p.type === 'Property') { if (p.key === node) return; const k = p.key.name || p.key.value; if (CODE_KEYS.has(k)) return; }
  if (p.type === 'AssignmentExpression' && p.left.type === 'MemberExpression') { const k = p.left.property.name; if (/^(font|fillStyle|strokeStyle|textAlign|textBaseline|className|lineCap|lineJoin|globalCompositeOperation|filter|cursor|type|src|href|id|value|display|transform|background|color)$/.test(k)) return; }
  let where = placeOf(anc);
  if (p.type === 'ArrayExpression') {
    const sp = speakerOf(p);
    if (p.elements[0] === node && sp !== null && p.elements.length >= 2 && p.elements[1] && p.elements[1].type === 'Literal') where = 'Speaker name';
    else if (sp !== null && sp !== v) where = (sp ? 'Said by ' + sp : 'Narration') + (where ? ', ' + where : '');
  } else if (p.type === 'Property') {
    const k = p.key.name || p.key.value;
    where = ({ t: 'Player choice', name: 'Item name', look: 'Item description', label: 'Place or label', note: 'Start screen note' }[k] || 'Game text') + (where ? ', ' + where : '');
  } else if (p.type === 'CallExpression') {
    const n = p.callee.name || (p.callee.property && p.callee.property.name);
    where = ({ spot: 'Name of something you can tap', exitSpot: 'Way out of a scene', pinSpot: 'Map pin', fillText: 'Painted in the picture', bubble: 'Speech bubble in the picture',
      card: 'Title card', BYE: 'Player choice (goodbye)', toast: 'Pop-up message', status: 'Status line', itShow: 'Silent film card', pin: 'Map pin', lineTo: 'Cutscene line' }[n] || 'Game text') + (where ? ', ' + where : '');
  } else if (p.type === 'ReturnStatement' || p.type === 'ConditionalExpression' || p.type === 'LogicalExpression') {
    const fn = (anc.slice().reverse().find(a => a.type === 'FunctionDeclaration') || {}).id;
    where = fn && fn.name === 'goal' ? 'Goal' : fn && fn.name === 'hint' ? 'Hint' : (where || 'Game text');
  }
  add(v, where || 'Game text');
});

/* ---------- merge with the existing CSV, keeping Welsh ---------- */
const old = new Map();
if (fs.existsSync(csvPath)) {
  const rows = csv.parse(fs.readFileSync(csvPath, 'utf8'));
  const head = rows.shift().map(h => h.trim().toLowerCase());
  const iE = head.indexOf('english'), iW = head.indexOf('welsh'), iN = head.indexOf('notes');
  for (const r of rows) if (r[iE]) old.set(r[iE].trim(), { welsh: r[iW] || '', notes: iN >= 0 ? r[iN] || '' : '' });
}
// Signs painted across more than one line: the translator needs to see the pieces together.
const SPLIT = {
  'RAIL REPLACE-': 'Painted sign, line 3 of 4: SAFLE BWS / YN LLE TRÊN / RAIL REPLACE- / MENT BUS STOP. The Welsh is already on the sign, so this can stay in English.',
  'MENT BUS STOP': 'Painted sign, line 4 of 4: SAFLE BWS / YN LLE TRÊN / RAIL REPLACE- / MENT BUS STOP. The Welsh is already on the sign, so this can stay in English.'
};
function notes(t) {
  const n = [];
  const ph = [...new Set((t.match(/\{\w+\}/g) || []))];
  if (ph.includes('{name}')) n.push("{name} becomes the player's name.");
  const other = ph.filter(x => x !== '{name}');
  if (other.length) n.push('Keep ' + other.join(' ') + ' exactly as written; the game fills ' + (other.length > 1 ? 'them' : 'it') + ' in.');
  if (/<b>/.test(t)) n.push('Keep the <b> and </b> around the same words.');
  if (/<br>/.test(t)) n.push('Keep the <br> line break.');
  if (SPLIT[t]) n.push(SPLIT[t]);
  const alone = { You: 'Label over the player\'s lines when they have not given a name.', you: 'Fills {player} in "Continue as {player}" when there is no name.', love: 'Fills {name} when the player has not given a name: a friendly form of address (cariad?).' };
  if (alone[t]) n.push(alone[t]);
  return n.join(' ');
}
const rows = [...found.entries()].sort((a, b) => a[1].order - b[1].order).map(([en, info]) => {
  const prev = old.get(en) || {};
  const auto = notes(en);
  const kept = prev.notes && prev.notes !== auto ? prev.notes : auto;
  return [en, prev.welsh || '', [...info.where].slice(0, 3).join('; '), kept];
});
const gone = [...old.entries()].filter(([en, o]) => o.welsh && !found.has(en));
fs.mkdirSync(path.dirname(csvPath), { recursive: true });
fs.writeFileSync(csvPath, csv.write([['English', 'Welsh', 'Where', 'Notes'], ...rows]));
const done = rows.filter(r => r[1]).length;
console.log(`Wrote ${rows.length} lines to lang/strings.csv (${done} already in Welsh).`);
if (gone.length) {
  console.log(`${gone.length} translated line(s) no longer match anything in the game (the English was probably edited). They are listed in lang/unused-translations.csv.`);
  fs.writeFileSync(path.join(root, 'lang', 'unused-translations.csv'), csv.write([['English', 'Welsh'], ...gone.map(([en, o]) => [en, o.welsh])]));
}
if (process.argv.includes('--fragments')) { console.log(fragments.length + ' pieces of joined-up text:'); fragments.forEach(f => console.log('  ' + f)); }

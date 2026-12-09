#!/usr/bin/env node
// Puts the Welsh from lang/strings.csv into index.html.
//
//   node import-welsh.js            check the translations and copy them in
//   node import-welsh.js --ready    the same, and show the Cymraeg / English choice to players
//   node import-welsh.js --check    only check; change nothing
//
// A row whose Welsh breaks something the game needs (a {placeholder}, a <b> tag)
// is left out and listed, so the game shows the English for that line instead.
const fs = require('fs');
const path = require('path');
const csv = require('./csv');

const ROOT = path.join(__dirname, '..', '..');
const CSV = path.join(ROOT, 'lang', 'strings.csv');
const HTML = path.join(ROOT, 'index.html');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check'), ready = args.includes('--ready');

const rows = csv.parse(fs.readFileSync(CSV, 'utf8'));
const head = rows.shift().map(h => h.trim().toLowerCase());
const iEn = head.indexOf('english'), iCy = head.indexOf('welsh');
if (iEn < 0 || iCy < 0) { console.error('strings.csv needs English and Welsh columns.'); process.exit(1); }

const marks = t => ({
  vars: (t.match(/\{\w+\}/g) || []).sort().join(' '),
  tags: (t.match(/<\/?(b|br)\b[^>]*>/gi) || []).map(x => x.toLowerCase().replace(/\s+/g, '')).sort().join(' ')
});

const dict = {}, problems = [], warnings = [];
let total = 0;
for (const r of rows) {
  const en = r[iEn], cy = (r[iCy] || '').trim();
  if (!en) continue;
  total++;
  if (!cy) continue;
  const a = marks(en), b = marks(cy);
  if (a.vars !== b.vars) { problems.push([en, `needs ${a.vars || 'no {placeholders}'}, has ${b.vars || 'none'}`]); continue; }
  if (a.tags !== b.tags) { problems.push([en, `needs ${a.tags || 'no tags'}, has ${b.tags || 'none'}`]); continue; }
  if (/[<>]/.test(cy.replace(/<\/?(b|br)\b[^>]*>/gi, ''))) { problems.push([en, 'has a stray < or >']); continue; }
  if (dict[en] && dict[en] !== cy) warnings.push([en, 'appears twice with different Welsh; using the later one']);
  if (/[.?!…]$/.test(en.trim()) !== /[.?!…]$/.test(cy)) warnings.push([en, 'ends differently from the English (full stop, question mark…)']);
  dict[en] = cy;
}

const n = Object.keys(dict).length;
console.log(`Welsh for ${n} of ${total} lines (${Math.round(n / Math.max(1, total) * 100)}%).`);
if (problems.length) {
  console.log(`\n${problems.length} left out, so they will show in English:`);
  for (const [en, why] of problems) console.log(`  - "${en.slice(0, 70)}${en.length > 70 ? '…' : ''}": ${why}`);
}
if (warnings.length) {
  console.log(`\n${warnings.length} to look at (copied in anyway):`);
  for (const [en, why] of warnings) console.log(`  - "${en.slice(0, 70)}${en.length > 70 ? '…' : ''}": ${why}`);
}
if (checkOnly) process.exit(problems.length ? 1 : 0);

let html = fs.readFileSync(HTML, 'utf8');
const block = /(<script type="application\/json" id="lang-cy">)[\s\S]*?(<\/script>)/;
if (!block.test(html)) { console.error('Could not find the lang-cy block in index.html.'); process.exit(1); }
// < is written as < so no line can close the script tag early.
const json = JSON.stringify(dict, Object.keys(dict).sort(), 0).replace(/</g, '\\u003c');
html = html.replace(block, (m, a, b) => a + json + b);
if (ready) html = html.replace(/var WELSH_READY = false;/, 'var WELSH_READY = true;');
fs.writeFileSync(HTML, html);
console.log(`\nCopied into index.html${ready ? ', and the language choice is now on the start screen' : ''}.`);
if (!ready && !/var WELSH_READY = true;/.test(html)) console.log('Players will not see Cymraeg yet. Add ?lang=cy to the address to try it, or run again with --ready.');

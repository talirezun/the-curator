#!/usr/bin/env node
/**
 * v4.12.0 (C-12): fixing garbled original-file names — src/brain/raw-names.js,
 * raw-store.js renameRawSource, health-undo.js's rename entry, /api/raw-names.
 *
 *   §1 Detection corpus: the owner's byte pattern (c3 a2 c2 80 c2 99), decomposed
 *      accents, a lone é, correct UTF-8, C1-only noise, controls in the repair.
 *   §2 Preview and basis: items, summaries, skips (target-exists, read-only),
 *      mirrors left out of an all-domains plan; the basis moves when a summary does.
 *   §3 Apply over a real Express dispatch: files renamed, ONE manifest record
 *      appended per file (old lines kept), each summary's source line changed and
 *      every other byte identical; a stale basis is 409 and renames nothing.
 *   §4 renameRawSource refuses: no undo record, an existing target, a symlink,
 *      a path-shaped name.
 *   §5 Undo all-or-nothing: names, manifest and summaries back byte-for-byte; a
 *      renamed file changed since refuses the whole undo and moves nothing.
 *   §6 A crash part-way through the undo is finished by recovery.
 *   §7 A summary whose source line cannot be rewritten alone is left and named.
 *
 * Isolated: CURATOR_TEST_USER_DATA_DIR + a domains override; no network.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, symlinkSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(path.join(os.tmpdir(), 'raw-names-'));
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user-data');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
mkdirSync(process.env.HOME, { recursive: true });
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const { __setDomainsDirOverride } = await imp('src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const rn = await imp('src/brain/raw-names.js');
const store = await imp('src/brain/raw-store.js');
const undo = await imp('src/brain/health-undo.js');
const express = (await import('express')).default;
const router = (await imp('src/routes/raw-names.js')).default;

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; return; }
  fail++;
  console.log(`  FAIL ${name}${detail !== undefined ? '\n       ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

// The owner's real pattern: "Block Labs’ OCC.pdf" read as latin1.
const GOOD = 'Block Labs’ OCC.pdf';
const BAD = Buffer.from(GOOD, 'utf8').toString('latin1');

function tree(dir) {
  const out = {};
  const walk = (d, pre) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const rel = pre ? pre + '/' + n.name : n.name;
      if (n.isDirectory()) walk(path.join(d, n.name), rel);
      else out[rel] = readFileSync(path.join(d, n.name)).toString('base64');
    }
  };
  walk(dir, '');
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function mkDomain(name, { readonly = false, files = {}, summaries = {}, manifest = [] } = {}) {
  const d = path.join(DOMAINS, name);
  mkdirSync(path.join(d, 'raw'), { recursive: true });
  mkdirSync(path.join(d, 'wiki', 'summaries'), { recursive: true });
  writeFileSync(path.join(d, 'CLAUDE.md'), readonly ? '---\nreadonly: true\n---\n# mirror\n' : '# ' + name + '\n');
  for (const [n, c] of Object.entries(files)) writeFileSync(path.join(d, 'raw', n), c);
  for (const [n, c] of Object.entries(summaries)) writeFileSync(path.join(d, 'wiki', 'summaries', n), c);
  if (manifest.length) writeFileSync(path.join(d, 'wiki', '.raw-manifest.jsonl'), manifest.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return d;
}
const summary = (src, extra = '') => `---\ntype: summary\nsource: ${src}\ndate: 2026-11-01\ntags: [type/summary]\ncreated: 2026-11-01\n---\n\n# A summary\n\nBody line.${extra}\n`;

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 detection corpus');
ok(Buffer.from(BAD, 'utf8').toString('hex').includes('c3a2c280c299'), 'fixture carries the owner byte pattern c3a2c280c299');
ok(rn.repairedName(BAD) === GOOD, 'owner pattern repairs to the curly apostrophe', rn.repairedName(BAD));
const decomposed = 'Café notes.pdf';
const decBad = Buffer.from(decomposed, 'utf8').toString('latin1');
ok(rn.repairedName(decBad) === decomposed, 'decomposed accent restored as sent (no normalisation)');
ok(rn.repairedName(decBad).normalize('NFC') !== rn.repairedName(decBad), 'the repair is NOT NFC-normalised');
ok(rn.repairedName('café.pdf') === null, 'a lone é (0xE9) is not garbled');
ok(rn.repairedName(GOOD) === null, 'correct UTF-8 is not garbled');
ok(rn.repairedName('plain.pdf') === null, 'ASCII is not garbled');
ok(rn.repairedName('noise\u0085\u0099.pdf') === null, 'C1-only noise is not garbled');
ok(rn.repairedName(Buffer.from('a‮b.pdf', 'utf8').toString('latin1')) === null, 'a repair carrying a bidi control is refused');
ok(rn.repairedName(Buffer.from('a\u0085b.pdf', 'utf8').toString('latin1')) === null, 'a repair carrying a C1 control is refused');
ok(rn.repairedName(Buffer.from('a⁄b.pdf', 'utf8').toString('latin1')) !== null, 'a fraction slash (not a separator) repairs');
ok(rn.repairedName('') === null && rn.repairedName(null) === null, 'empty and null are not garbled');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 preview and basis');
const REC = { filename: BAD, sha256: 'x'.repeat(64), bytes: 7, ingestedAt: '2026-11-01T00:00:00.000Z', summaryPath: 'summaries/block-labs-occ.md', completed: true };
mkDomain('early', {
  files: { [BAD]: 'PDFDATA', [decBad]: 'second', 'clean.pdf': 'c' },
  summaries: { 'block-labs-occ.md': summary(BAD, `\n\nMentions ${BAD} in the body.`), 'other.md': summary('clean.pdf') },
  manifest: [{ ...REC, completed: false }, REC],
});
mkDomain('shared-team', { readonly: true, files: { [BAD]: 'mirror' } });
mkDomain('clash', { files: { [BAD]: 'one', [GOOD]: 'already' } });

let plan = await rn.planRawNames();
const early = plan.items.filter((i) => i.domain === 'early');
ok(early.length === 2, 'two garbled names found in early', JSON.stringify(plan.items));
const it = early.find((i) => i.from === BAD);
ok(it && it.to === GOOD && it.bytes === 7 && it.skip === null, 'item: from, to, bytes, no skip', JSON.stringify(it));
ok(it && JSON.stringify(it.summaries) === '["summaries/block-labs-occ.md"]', 'item names its summary');
ok(it && it.mentionedInText === 1, 'body mention counted');
ok(!plan.items.some((i) => i.domain === 'shared-team'), 'a read-only mirror is not in the all-domains plan');
const clash = plan.items.find((i) => i.domain === 'clash');
ok(clash && clash.skip === 'target-exists', 'target-exists skip', JSON.stringify(clash));
ok(/^rn-[0-9a-f]{40}$/.test(plan.basis), 'basis shape');
ok(plan.fixable === 2 && plan.count === 3, 'count and fixable', `${plan.count}/${plan.fixable}`);
const mirrorPlan = await rn.planRawNames({ domain: 'shared-team' });
ok(mirrorPlan.items.length === 1 && mirrorPlan.items[0].skip === 'read-only' && mirrorPlan.fixable === 0, 'a mirror asked for by name: read-only skip');
const sumAbs = path.join(DOMAINS, 'early', 'wiki', 'summaries', 'block-labs-occ.md');
const sumBefore = readFileSync(sumAbs, 'utf8');
writeFileSync(sumAbs, sumBefore + 'x');
ok((await rn.planRawNames()).basis !== plan.basis, 'basis moves when a summary changes');
writeFileSync(sumAbs, sumBefore);
ok((await rn.planRawNames()).basis === plan.basis, 'basis returns with the bytes');
ok(await rn.countGarbledNames('early') === 2, 'countGarbledNames early = 2');
ok(await rn.countGarbledNames('nope-missing') === 0, 'countGarbledNames absent raw = 0');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 renameRawSource refusals');
ok((await store.renameRawSource('early', BAD, GOOD)).reason === 'no-undo', 'outside an undo record: refused, nothing renamed');
ok(existsSync(path.join(DOMAINS, 'early', 'raw', BAD)), '… the file is still there');
const r1 = await undo.withHealthUndo('clash', { kind: 't' }, () => store.renameRawSource('clash', BAD, GOOD));
ok(r1.reason === 'target-exists', 'existing target refused', JSON.stringify(r1));
ok(readFileSync(path.join(DOMAINS, 'clash', 'raw', GOOD), 'utf8') === 'already', '… target untouched');
ok((await undo.withHealthUndo('early', { kind: 't' }, () => store.renameRawSource('early', BAD, '../x.pdf'))).reason === 'unsafe', 'path-shaped target refused');
ok((await undo.withHealthUndo('early', { kind: 't' }, () => store.renameRawSource('early', '../CLAUDE.md', 'x.md'))).reason === 'unsafe', 'path-shaped source refused');
symlinkSync(path.join(DOMAINS, 'early', 'CLAUDE.md'), path.join(DOMAINS, 'early', 'raw', 'linkÃ©.pdf'));
ok((await undo.withHealthUndo('early', { kind: 't' }, () => store.renameRawSource('early', 'linkÃ©.pdf', 'linké.pdf'))).ok === false && existsSync(path.join(DOMAINS, 'early', 'raw', 'link\u00c3\u00a9.pdf')), 'a symlinked original refused');
rmSync(path.join(DOMAINS, 'early', 'raw', 'linkÃ©.pdf'));
ok((await undo.listHealthChanges('early')).length === 0, 'refusals leave no undo record');
// Audit mutant 10: the recorder itself refuses a rename whose source is not a
// direct child of this domain's raw/ (CLAUDE.md, beside raw/).
{
  const { writeRecorder } = await imp('src/brain/atomic-write.js');
  let code = null;
  try {
    await undo.withHealthUndo('early', { kind: 't' }, () => writeRecorder.getStore().recordRename(
      path.join(DOMAINS, 'early', 'CLAUDE.md'), path.join(DOMAINS, 'early', 'raw', 'x.pdf'), { sha256: 'a'.repeat(64), size: 1 }));
  } catch (e) { code = e.code; }
  ok(code === 'undo-copy-failed', 'recordRename refuses a source outside raw/', String(code));
  ok((await undo.listHealthChanges('early')).length === 0, '… and leaves no undo record');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 apply over the route');
const app = express();
app.use(express.json());
app.use('/api/raw-names', router);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const port = server.address().port;
function req(method, url, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const rq = http.request({ host: '127.0.0.1', port, method, path: url, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(b) }); } catch (e) { reject(e); } });
    });
    rq.on('error', reject);
    if (data) rq.write(data);
    rq.end();
  });
}
const before = tree(path.join(DOMAINS, 'early'));
const manifestBefore = readFileSync(path.join(DOMAINS, 'early', 'wiki', '.raw-manifest.jsonl'), 'utf8');
const prev = await req('GET', '/api/raw-names/preview?domain=early');
ok(prev.status === 200 && prev.body.fixable === 2, 'preview 200', JSON.stringify(prev.body));
ok(!('_fixable' in prev.body), 'preview does not leak the internal plan');
const bad = await req('POST', '/api/raw-names/fix', { basis: 'nope' });
ok(bad.status === 400 && bad.body.code === 'invalid-basis', 'bad basis 400');
const stale = await req('POST', '/api/raw-names/fix', { domain: 'early', basis: 'rn-' + '0'.repeat(40) });
ok(stale.status === 409 && stale.body.code === 'rename-basis-stale', 'stale basis 409', JSON.stringify(stale.body));
ok(same(tree(path.join(DOMAINS, 'early')), before), '… and nothing changed on disk');
const fix = await req('POST', '/api/raw-names/fix', { domain: 'early', basis: prev.body.basis });
ok(fix.status === 200 && fix.body.fixed === 2, 'fix 200, 2 fixed', JSON.stringify(fix.body));
ok(fix.body.undo && fix.body.undo.length === 1 && fix.body.undo[0].domain === 'early', 'one undo record for the domain');
const rawNow = readdirSync(path.join(DOMAINS, 'early', 'raw')).sort();
ok(rawNow.includes(GOOD) && rawNow.includes(decomposed) && !rawNow.includes(BAD) && !rawNow.includes(decBad), 'files renamed', JSON.stringify(rawNow));
ok(readFileSync(path.join(DOMAINS, 'early', 'raw', GOOD), 'utf8') === 'PDFDATA', 'content unchanged');
const manifestNow = readFileSync(path.join(DOMAINS, 'early', 'wiki', '.raw-manifest.jsonl'), 'utf8');
ok(manifestNow.startsWith(manifestBefore), 'manifest: old lines kept, byte-identical prefix');
const added = manifestNow.slice(manifestBefore.length).trim().split('\n').map((l) => JSON.parse(l));
ok(added.length === 2, 'manifest: one record appended per renamed file', JSON.stringify(added));
const a1 = added.find((r) => r.filename === GOOD);
ok(a1 && a1.renamedFrom === BAD && a1.sha256 === REC.sha256 && a1.summaryPath === REC.summaryPath && a1.completed === true, 'manifest record follows the newest old record', JSON.stringify(a1));
const found = await store.findManifestRecord('early', GOOD);
ok(found && found.renamedFrom === BAD, 'findManifestRecord finds the new name');
const sumNow = readFileSync(sumAbs, 'utf8');
const lb = sumBefore.split('\n'), la = sumNow.split('\n');
ok(lb.length === la.length && la.filter((l, i) => l !== lb[i]).length === 1, 'summary: exactly one line differs');
ok(la.includes('source: ' + GOOD), 'summary: source line names the repaired file');
ok(sumNow.includes(`Mentions ${BAD} in the body.`), 'summary: body mention left as it was');
ok(readFileSync(path.join(DOMAINS, 'early', 'wiki', 'summaries', 'other.md'), 'utf8') === summary('clean.pdf'), 'other summary untouched');
const changes = await undo.listHealthChanges('early');
ok(changes.length === 1 && changes[0].kind === 'raw-rename' && /Fixed 2 garbled file names/.test(changes[0].title), 'listed in Recent changes', JSON.stringify(changes));
ok(changes[0] && Array.isArray(changes[0].renamed) && changes[0].renamed.length === 2, 'the change names its renames');
const src = await store.sourceForSummary('early', 'summaries/block-labs-occ.md');
ok(src && src.found === true, '"Show original" resolves the repaired name', JSON.stringify(src));

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 undo all-or-nothing');
const afterFix = tree(path.join(DOMAINS, 'early'));
writeFileSync(path.join(DOMAINS, 'early', 'raw', GOOD), 'EDITED');
const chk = await undo.checkHealthUndo('early', changes[0].id);
ok(chk.ok === false && chk.conflicts.some((c) => c.why === 'renamed-file-changed'), 'a renamed file changed since: check refuses', JSON.stringify(chk));
let threw = null;
try { await undo.undoHealthChange('early', changes[0].id); } catch (e) { threw = e; }
ok(threw && threw.code === 'undo-conflict', 'undo refused with undo-conflict', threw && threw.message);
const afterRefusal = tree(path.join(DOMAINS, 'early'));
afterFix['raw/' + GOOD] = Buffer.from('EDITED').toString('base64');
ok(same(afterRefusal, afterFix), 'the refusal moved nothing (manifest and summaries stay fixed)');
writeFileSync(path.join(DOMAINS, 'early', 'raw', GOOD), 'PDFDATA');
writeFileSync(path.join(DOMAINS, 'early', 'raw', BAD), 'squatter');
const chk2 = await undo.checkHealthUndo('early', changes[0].id);
ok(chk2.ok === false, 'the old name taken again: check refuses');
rmSync(path.join(DOMAINS, 'early', 'raw', BAD));
const done = await undo.undoHealthChange('early', changes[0].id);
ok(done.status === 'undone', 'undo succeeds');
ok(same(tree(path.join(DOMAINS, 'early')), before), 'the whole domain is byte-identical to before the fix');

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 a crash mid-undo is finished by recovery');
const prev2 = await req('GET', '/api/raw-names/preview?domain=early');
const fix2 = await req('POST', '/api/raw-names/fix', { domain: 'early', basis: prev2.body.basis });
ok(fix2.status === 200 && fix2.body.fixed === 2, 'fixed again');
const id2 = fix2.body.undo[0].id;
undo.__setUndoFaultForTest({ restore: async (i) => { if (i >= 3) throw new Error('simulated crash'); } });
let crashed = null;
try { await undo.undoHealthChange('early', id2); } catch (e) { crashed = e; }
undo.__setUndoFaultForTest(null);
ok(crashed && /simulated crash/.test(crashed.message), 'the undo stopped part-way');
const mid = readdirSync(path.join(DOMAINS, 'early', 'raw'));
ok(mid.includes(GOOD) || mid.includes(decomposed), 'part-way: at least one rename not yet back', JSON.stringify(mid));
await undo.recoverHealthUndo('early');
ok(same(tree(path.join(DOMAINS, 'early')), before), 'recovery finished the undo: byte-identical to before');
const list2 = await undo.listHealthChanges('early');
ok(list2.find((c) => c.id === id2)?.status === 'undone', 'the record reads undone');

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 a summary that cannot be rewritten alone');
ok(rn.rewriteSourceLine(summary(BAD), BAD, GOOD) === summary(GOOD), 'rewriteSourceLine changes only the value');
ok(rn.rewriteSourceLine(summary('"' + BAD + '"'), BAD, GOOD) === summary('"' + GOOD + '"'), 'quoting kept');
ok(rn.rewriteSourceLine(summary('other.pdf'), BAD, GOOD) === null, 'a different source is left alone');
ok(rn.rewriteSourceLine('no frontmatter\nsource: ' + BAD + '\n', BAD, GOOD) === null, 'a body "source:" line is never rewritten');

// ── §8 ───────────────────────────────────────────────────────────────────
section('§8 the Health door fixes ITS domain (audit F1): the real flow over the real route');
{
  const GB = await imp('src/public/next/views/sync/garbled.js');
  ok(JSON.stringify(GB.fixBody('alpha', 'rn-x')) === '{"basis":"rn-x","domain":"alpha"}' && JSON.stringify(GB.fixBody(null, 'rn-x')) === '{"basis":"rn-x"}',
    'fixBody: the preview’s scope rides with its basis');
  const A = Buffer.from('Café alpha.pdf', 'utf8').toString('latin1');
  const B2 = Buffer.from('Café beta.pdf', 'utf8').toString('latin1');
  mkDomain('alpha', { files: { [A]: 'a' } });
  mkDomain('beta', { files: { [B2]: 'b' } });
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, o) => realFetch('http://127.0.0.1:' + port + url, o);
  try {
    const states = [];
    const flow = GB.createGarbledFlow({ domain: 'alpha', count: 1, onChange: (st) => states.push(st.phase) });
    await flow.act('preview');
    ok(flow.state.phase === 'preview' && flow.state.preview.items.length === 1 && flow.state.preview.items[0].domain === 'alpha', 'the Health door previews only its domain', JSON.stringify(flow.state.preview));
    await flow.act('fix');
    ok(flow.state.phase === 'done' && /Fixed 1 file name/.test(flow.state.outcome.title), 'Fix (pressed in the Health door) fixes it — not "Something changed since the preview"', JSON.stringify({ phase: flow.state.phase, stale: flow.state.stale, error: flow.state.error }));
    ok(readdirSync(path.join(DOMAINS, 'alpha', 'raw')).includes('Café alpha.pdf'), '… alpha’s file renamed');
    ok(readdirSync(path.join(DOMAINS, 'beta', 'raw')).includes(B2), '… beta (another domain) untouched');
  } finally { globalThis.fetch = realFetch; }
}

// ── §9 ───────────────────────────────────────────────────────────────────
section('§9 one domain fails, another is fixed (audit F5): both said, the failed one leaves no record');
{
  const D2 = path.join(TMP, 'domains2');
  mkdirSync(D2, { recursive: true });
  __setDomainsDirOverride(D2);
  const mk2 = (name, files, sums) => {
    const d = path.join(D2, name);
    mkdirSync(path.join(d, 'raw'), { recursive: true }); mkdirSync(path.join(d, 'wiki', 'summaries'), { recursive: true });
    writeFileSync(path.join(d, 'CLAUDE.md'), '# Domain: ' + name.toUpperCase() + ' Notes\n');
    for (const [n, c] of Object.entries(files)) writeFileSync(path.join(d, 'raw', n), c);
    for (const [n, c] of Object.entries(sums)) writeFileSync(path.join(d, 'wiki', 'summaries', n), c);
  };
  const g = (x) => Buffer.from(x, 'utf8').toString('latin1');
  mk2('gamma', { [g('Café g.pdf')]: 'x' }, { 's.md': summary(g('Café g.pdf')) });
  mk2('delta', { [g('Café d1.pdf')]: 'y', [g('Café d2.pdf')]: 'z' }, { 's.md': summary(g('Café d1.pdf')) });
  // delta's originals list is a FOLDER, so its append fails after its first rename.
  mkdirSync(path.join(D2, 'delta', 'wiki', '.raw-manifest.jsonl'));
  const deltaBefore = tree(path.join(D2, 'delta'));
  const pv = await req('GET', '/api/raw-names/preview');
  ok(pv.body.fixable === 3, 'preview over both domains', JSON.stringify(pv.body));
  const fx = await req('POST', '/api/raw-names/fix', { basis: pv.body.basis });
  ok(fx.status === 200 && fx.body.ok === true && fx.body.fixed === 1, 'the answer is ok with what WAS fixed', JSON.stringify(fx.body));
  ok(Array.isArray(fx.body.undo) && fx.body.undo.length === 1 && fx.body.undo[0].domain === 'gamma', '… and gamma’s undo record', JSON.stringify(fx.body.undo));
  ok(Array.isArray(fx.body.failed) && fx.body.failed.length === 1 && fx.body.failed[0].domain === 'delta' && fx.body.failed[0].name === 'DELTA Notes' && typeof fx.body.failed[0].error === 'string',
    '… and failed: [{domain: delta, name, error}]', JSON.stringify(fx.body.failed));
  ok(readdirSync(path.join(D2, 'gamma', 'raw')).includes('Café g.pdf'), 'gamma fixed');
  ok(same(tree(path.join(D2, 'delta')), deltaBefore), 'delta put back byte-for-byte');
  ok((await undo.listHealthChanges('delta')).length === 0, 'delta’s record, whose net effect is nothing, is dropped (no "Fixed 0 … undone" row)', JSON.stringify(await undo.listHealthChanges('delta')));
  ok((await undo.listHealthChanges('gamma')).length === 1, 'gamma’s record stays (Undo for 30 days)');
  const SM = await imp('src/public/next/views/sync/model.js');
  const w = SM.garbledOutcomeWords(fx.body);
  ok(w && w.title === 'Fixed 1 file name.' && /The names in DELTA Notes could not be fixed/.test(w.line) && /nothing there was renamed/.test(w.line) && w.tone === 'attention',
    'the drawer says both: what was fixed and which domain failed (by its name)', JSON.stringify(w));
  // Every domain failed → not ok, still named.
  const only = await req('GET', '/api/raw-names/preview?domain=delta');
  const fx2 = await req('POST', '/api/raw-names/fix', { domain: 'delta', basis: only.body.basis });
  ok(fx2.status === 500 && fx2.body.ok === false && fx2.body.failed && fx2.body.failed[0].domain === 'delta' && /^Nothing was renamed/.test(fx2.body.error), 'all failed: 500, nothing renamed, named', JSON.stringify(fx2.body));
  // R2 (fix round 2): when the put-back ITSELF fails, never "Nothing was renamed".
  undo.__setUndoFaultForTest({ restore: async () => { throw new Error('simulated crash'); } });
  const only3 = await req('GET', '/api/raw-names/preview?domain=delta');
  const fx3 = await req('POST', '/api/raw-names/fix', { domain: 'delta', basis: only3.body.basis });
  undo.__setUndoFaultForTest(null);
  ok(fx3.status === 500 && fx3.body.failed && fx3.body.failed[0].putBack === false && !/Nothing was renamed/.test(fx3.body.error) && /may be half-renamed — check again/.test(fx3.body.error),
    'R2: a domain that could not be put back is "some names may be half-renamed — check again", never "Nothing was renamed"', JSON.stringify(fx3.body));
  __setDomainsDirOverride(DOMAINS);
}

// ── §10 ──────────────────────────────────────────────────────────────────
section('§10 a source line with trailing spaces is updated too (audit L5); an edge-space name is said (L6)');
{
  const t = '---\ntype: summary\nsource: ' + BAD + '  \n---\n# x\n';
  ok(rn.rewriteSourceLine(t, BAD, GOOD) === '---\ntype: summary\nsource: ' + GOOD + '  \n---\n# x\n', 'trailing spaces kept, the name changed');
  mkDomain('nbsp', { files: { [Buffer.from('voilà', 'utf8').toString('latin1')]: 'n' } });
  const p = await rn.planRawNames({ domain: 'nbsp' });
  ok(p.items.length === 1 && p.items[0].skip === 'name-has-edge-space', 'a garbled "à" (ends in a no-break space) is skipped as name-has-edge-space', JSON.stringify(p.items));
  const SM = await imp('src/public/next/views/sync/model.js');
  const m = SM.garbledPreviewModel({ items: [{ domain: 'x', from: 'a', to: 'b', skip: 'name-has-edge-space' }, { domain: 'x', from: 'c', to: 'd', skip: 'some-new-code' }] });
  ok(/space/.test(m.items[0].skip) && !/[a-z]+-[a-z]+-/.test(m.items[1].skip) && m.items[1].skip !== 'some-new-code', 'skip words are plain; an unknown code is never shown raw', JSON.stringify(m.items));
}

// ── §11 ──────────────────────────────────────────────────────────────────
section('§11 R4: a domain whose raw/ is a link is skipped in the plan, in plain words');
{
  const d = mkDomain('linked');
  rmSync(path.join(d, 'raw'), { recursive: true, force: true });
  const outside = path.join(TMP, 'outside-raw');
  mkdirSync(outside, { recursive: true });
  writeFileSync(path.join(outside, BAD), 'o');
  symlinkSync(outside, path.join(d, 'raw'));
  const p = await rn.planRawNames({ domain: 'linked' });
  ok(p.items.length === 1 && p.items[0].skip === 'raw-is-link' && p.fixable === 0, 'R4: a linked raw/ is previewed as skipped (raw-is-link), never as fixable', JSON.stringify(p.items));
  const SM = await imp('src/public/next/views/sync/model.js');
  const m = SM.garbledPreviewModel({ items: [{ domain: 'linked', from: 'a', to: 'b', skip: 'raw-is-link' }] });
  ok(/is a link to another place/.test(m.items[0].skip), 'R4: the preview says it in plain words', m.items[0].skip);
  ok(readdirSync(outside).includes(BAD), 'R4: nothing outside the domain was touched');
  rmSync(d, { recursive: true, force: true });
}

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-raw-names: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

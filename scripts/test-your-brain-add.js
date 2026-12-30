#!/usr/bin/env node
/**
 * scripts/test-your-brain-add.js — OFFLINE
 *
 * "Your brain" › a domain › Add (owner-approved 2026-12-02: B-9, PROPOSAL Y5 and
 * Y-S6; acceptance picture y4-domain-add.png). The hosted ingest panel is one card
 * (the drop field, the staged files each with its OWN price, ONE priced button) and
 * one list under it (Added recently, whose rows open the run's report in the drawer).
 *
 * ── WHAT THIS PINS ────────────────────────────────────────────────────────
 *   §1  SERVER, per-file prices: the estimate's `perFile` covers every accepted
 *       file, in the run's order, and its lows and highs sum to the batch total;
 *       a file that will make no AI call is $0 in both.
 *   §2  SERVER, Added recently: log.md entries parsed (other kinds skipped),
 *       newest first, enriched by the single-file record and a batch item only
 *       when title AND day match, each used once; the route refuses an unknown
 *       domain and reads a real domain's log.
 *   §3  Staging draws a price per row: a skeleton while it is worked out, then
 *       each file's own figure from `perFile`.
 *   §4  ONE AI-paid button carries the total — the sum of the rows' lows and
 *       highs — and it is the tab's only primary; nothing staged, no primary.
 *   §5  Y-S6: the press does not await an estimate. With a current staged price
 *       the FIRST request after the press is the upload (single file: POST
 *       /api/ingest; two or more: POST /api/ingest-queue); while the price is
 *       still being worked out the press sends nothing.
 *   §6  Progress runs in the row: a progress event patches the row's own cell
 *       and the pane is not repainted.
 *   §7  Added recently: newest first, the just-finished run on top (once), and a
 *       row's press opens a drawer payload carrying the report (kicker, title,
 *       new / updated sections, notes, what it cost).
 *   §8  NEVER-HIDE: a run's notes (the pipeline's warnings) are on the ROW;
 *       the just-finished outcome is announced (role=status); the tokens behind the ⓘ.
 *
 * ── METHOD ────────────────────────────────────────────────────────────────
 * Server: the REAL exported functions over a temp domains dir (__setDomainsDirOverride,
 * __setUserDataDirOverride; the provider key is a placeholder, no request is made).
 * View: views/ingest.js is loaded the way test-next-ingest-dropzone.js loads it
 * (imports stripped, the REAL shared modules supplied, app.js's few shell functions
 * stubbed), mounted as the hosted section, and driven through its own functions and
 * its own delegated click listener; the markup is read with the pro-guard parser.
 */
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './test-helpers/net-globals.js';
import { parseHtml, textOf, proGuardFaults } from './test-helpers/pro-guard.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label); }
}
const eq = (a, b, label) => ok(a === b, label + (a === b ? '' : ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'));
const section = (t) => console.log('\n' + t);
const near = (a, b) => Math.abs(a - b) < 2e-6;

// ════════════════════════════════════════════════════════════════════════
// SERVER
// ════════════════════════════════════════════════════════════════════════
const { __setUserDataDirOverride } = await import('../src/brain/paths.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const { createDomain, wikiPath } = await import('../src/brain/files.js');
const { estimateIngestQueueCost, __testing: queueTesting } = await import('../src/brain/ingest-queue.js');
const { parseIngestLog, composeRecent, recentIngests } = await import('../src/brain/ingest-recent.js');

const tmpRoot = await mkdtemp(path.join(tmpdir(), 'curator-your-brain-add-'));
const userDataDir = path.join(tmpRoot, 'userdata');
const domainsDir = path.join(tmpRoot, 'domains');
await mkdir(userDataDir, { recursive: true });
await mkdir(domainsDir, { recursive: true });
__setUserDataDirOverride(userDataDir);
__setDomainsDirOverride(domainsDir);
await writeFile(path.join(userDataDir, '.curator-config.json'), JSON.stringify({
  geminiApiKey: 'offline-test-placeholder-no-request-is-ever-made', activeProvider: 'gemini',
}, null, 2));
delete process.env.LLM_MODEL;
if (queueTesting && typeof queueTesting.__resetInMemoryState === 'function') queueTesting.__resetInMemoryState();
await createDomain('addtab', 'Add Tab', 'A throwaway domain for the Add tab suite.', 'generic');

section('§1 the estimate prices each file (perFile), and the files sum to the total');
{
  const files = [{ name: 'small.md', size: 3000 }, { name: 'big.pdf', size: 90000 }, { name: 'mid.txt', size: 20000 }];
  const est = await estimateIngestQueueCost('addtab', files);
  ok(Array.isArray(est.perFile), '§1 the estimate carries a perFile list');
  eq(est.perFile.length, 3, '§1 …one entry per accepted file');
  eq(est.perFile.map((e) => e.name).join(','), est.files.accepted.join(','), '§1 …in the order the run will process them (largest first, like files.accepted)');
  ok(est.perFile.every((e) => typeof e.usdLow === 'number' && typeof e.usdHigh === 'number' && e.usdLow <= e.usdHigh && e.usdLow > 0),
    '§1 …each a priced range (low ≤ high, above zero) for a priced model');
  const lo = est.perFile.reduce((n, e) => n + e.usdLow, 0);
  const hi = est.perFile.reduce((n, e) => n + e.usdHigh, 0);
  ok(near(lo, est.estimate.usdLow) && near(hi, est.estimate.usdHigh),
    '§1 the per-file lows and highs sum to the batch estimate (' + lo.toFixed(6) + ' / ' + hi.toFixed(6) + ' vs ' + est.estimate.usdLow + ' / ' + est.estimate.usdHigh + ')');
  ok(est.perFile.every((e) => Number.isFinite(e.inputTokens) && Number.isFinite(e.calls) && e.calls >= 1), '§1 each entry carries its tokens and planned AI calls (Pro reads them)');
  const sizes = Object.fromEntries(files.map((f) => [f.name, f.size]));
  ok(est.perFile.every((e) => e.bytes === sizes[e.name]), '§1 each entry carries its size, so a staged row is matched by name AND size');
  // A rejected file is not priced and not in perFile.
  const withBad = await estimateIngestQueueCost('addtab', [...files, { name: 'notes.docx', size: 100 }]);
  eq(withBad.perFile.length, 3, '§1 a rejected file (.docx) is not in perFile');
  // A file already read (same sha256, completed) is $0 and named in noCall, in both places.
  const rawDir = path.join(domainsDir, 'addtab', 'raw');
  await mkdir(rawDir, { recursive: true });
  await writeFile(path.join(rawDir, 'small.md'), 'x'.repeat(3000));
  const est2 = await estimateIngestQueueCost('addtab', files, { overwrite: false });
  const skipped = est2.perFile.find((e) => e.name === 'small.md');
  ok(skipped && skipped.noCall === true && skipped.usdLow === 0 && skipped.usdHigh === 0 && skipped.calls === 0,
    '§1 a file that will be skipped (already in raw/, no overwrite) is $0 with noCall, as the total counts it');
  const lo2 = est2.perFile.reduce((n, e) => n + e.usdLow, 0);
  ok(near(lo2, est2.estimate.usdLow), '§1 …and the sum still equals the batch total');
  await rm(path.join(rawDir, 'small.md'));
}

section('§2 Added recently, from log.md (enriched by what this computer still knows)');
{
  const LOG = [
    '# Ingest Log — addtab',
    '## [2026-11-20] ingest | Colossus at Bletchley Park',
    'Pages created or updated:',
    '  - summaries/colossus.md',
    '  - entities/tommy-flowers.md',
    '## [2026-11-25] repair | colossus.md',
    'The summary gained its missing title. No AI call.',
    '## [2026-11-28] ingest | Babbage notes',
    'Pages created or updated:',
    '  - summaries/babbage-notes.md',
    '',
    'Warnings:',
    '  - Dropping concepts/engine.md — redirected to canonical concepts/analytical-engine.md; content will merge.',
    '## [2026-11-30] ingest | On Computable Numbers',
    'Pages created or updated:',
    '  - summaries/on-computable-numbers.md',
    '  - entities/alan-turing.md',
    '  - concepts/turing-machine.md',
  ].join('\n');
  const entries = parseIngestLog(LOG);
  eq(entries.length, 3, '§2 three ingest entries parsed; the repair entry is skipped');
  eq(entries[1].notes.length, 1, '§2 an entry\'s Warnings are read as its notes');
  eq(entries[2].pages.length, 3, '§2 an entry\'s pages are read');
  const rows = composeRecent(entries, [], [], 'addtab');
  eq(rows.map((r) => r.title).join(' | '), 'On Computable Numbers | Babbage notes | Colossus at Bletchley Park', '§2 newest first');
  ok(rows[0].created === null && rows[0].pagesWritten === 3 && rows[0].fullReport === false,
    '§2 a log-only row says pages WRITTEN and does not guess a new/updated split');
  // Enrichment: a single-file record (same title, same local day) and a batch item.
  const day = (iso) => { const d = new Date(iso); const p = (x) => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const fin = Date.parse('2026-11-30T12:00:00');
  const entries2 = parseIngestLog(LOG.replace('2026-11-30', day(fin)).replace('2026-11-28', day('2026-11-28T15:00:00')));
  const activity = [{ id: 'a1', domain: 'addtab', status: 'done', finishedAt: fin, filename: 'turing-1936.pdf', result: {
    title: 'On Computable Numbers', changes: [{ canonPath: 'summaries/on-computable-numbers.md', status: 'created' }, { canonPath: 'entities/alan-turing.md', status: 'updated' }],
    warnings: [], warningsTotal: 0, spent: { usd: 0.031, estimated: false, modelLabel: 'Flash Lite' }, tokenUsage: { inputTokens: 1000, outputTokens: 200, calls: 2 } } },
    { id: 'a2', domain: 'other', status: 'done', finishedAt: fin, result: { title: 'Babbage notes', changes: [] } }];
  const jobs = [{ domain: 'addtab', spentUsd: 0.05, items: [
    { status: 'done', name: 'babbage.md', finishedAt: '2026-11-28T15:00:00', result: { title: 'Babbage notes', changeCounts: { created: 4, updated: 2, unchanged: 0 }, warningCount: 1 } },
    { status: 'failed', name: 'x.md', finishedAt: '2026-11-28T15:01:00', result: null },
  ] }];
  const rows2 = composeRecent(entries2, activity, jobs, 'addtab');
  ok(rows2[0].fullReport && rows2[0].created === 1 && rows2[0].updated === 1 && rows2[0].source === 'turing-1936.pdf' && rows2[0].spent && rows2[0].spent.usd === 0.031,
    '§2 the single-file record ENRICHES the matching row: new/updated split, source file, spend');
  ok(rows2[1].created === 4 && rows2[1].updated === 2 && rows2[1].ranIn === 'batch' && rows2[1].batch && rows2[1].batch.files === 2,
    '§2 a batch item enriches its row with its counts, and says it ran in a batch');
  ok(rows2[2].fullReport === false && rows2[2].created === null, '§2 a row nothing on this computer matches stays log-only');
  const nextDay = [{ ...activity[0], finishedAt: fin + 26 * 3600 * 1000 }];
  const wrongDay = composeRecent(entries2, nextDay, [], 'addtab');
  ok(wrongDay[0].fullReport === false, '§2 a record whose DAY differs is not attached to a same-titled entry');
  const twice = composeRecent(parseIngestLog(LOG + '\n## [' + day(fin) + '] ingest | On Computable Numbers\nPages created or updated:\n  - summaries/x.md'), activity, [], 'addtab');
  eq(twice.filter((r) => r.fullReport).length, 1, '§2 a record enriches ONE row, never two');

  // The real file + the route.
  await writeFile(path.join(wikiPath('addtab'), 'log.md'), LOG + '\n');
  const fromDisk = await recentIngests('addtab');
  eq(fromDisk.length, 3, '§2 recentIngests reads the domain\'s real log.md');
  const router = (await import('../src/routes/ingest.js')).default;
  const layer = router.stack.find((l) => l.route && l.route.path === '/recent' && l.route.methods.get);
  ok(!!layer, '§2 GET /api/ingest/recent exists');
  const drive = async (q) => {
    const out = {};
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { out.status = this.statusCode; out.body = b; return this; } };
    await layer.route.stack[0].handle({ query: q }, res);
    return out;
  };
  const good = await drive({ domain: 'addtab' });
  ok(good.status === 200 && good.body.ok === true && good.body.recent.length === 3, '§2 the route answers a real domain with its rows');
  const bad = await drive({ domain: '../addtab' });
  eq(bad.status, 404, '§2 the route refuses a domain that is not in the list (no path is built from it)');
  const none = await drive({});
  eq(none.status, 400, '§2 …and a request with no domain');
}

// ════════════════════════════════════════════════════════════════════════
// THE VIEW
// ════════════════════════════════════════════════════════════════════════
const viewSrc = readFileSync(path.join(ROOT, 'src/public/next/views/ingest.js'), 'utf8');
const stripped = viewSrc
  .replace(/^import\s[\s\S]*?;$/gm, '')
  .replace(/^export\s+(?=function\s)/gm, '')
  .replace(/^export\s*\{[^}]*\};?$/gm, '');

const mods = {};
for (const m of ['ingest-queue-logic', 'hard-data', 'text', 'format-usd', 'format', 'explainer', 'progress-ring',
  'loading-gate', 'age', 'sidebar', 'depth-bar', 'ai-run', 'net', 'button', 'row', 'labels', 'status', 'notice',
  'skeleton', 'drawer', 'section', 'source-types', 'model-notice']) {
  mods[m] = await import('../src/public/next/shared/' + m + '.js');
}
const kitIcons = await import('../src/public/next/shared/icons.js');
const { writingWords } = await import('../src/public/next/shared/words.js');

function makeEl(id) {
  return {
    id, innerHTML: '', listeners: {},
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); },
    contains: () => false, focus() {}, isConnected: true,
  };
}

function loadView() {
  const calls = { fetch: [], reader: [], renders: 0 };
  const registry = new Map();
  const doc = {
    getElementById: (id) => registry.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
    activeElement: null, body: {}, hidden: false,
  };
  const win = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
  let fetchImpl = null;
  let busyLabel = null;
  const flat = {};
  for (const mod of Object.values(mods)) Object.assign(flat, mod);
  const provided = {
    ...flat,
    kitIcon: kitIcons.icon,
    registerView: () => {}, setSidebar: () => {}, setMain: () => {},
    eyebrow: (t) => '<div>' + t + '</div>', emptyCard: (o) => '<div>' + (o && o.title) + '</div>',
    escapeHtml: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    icon: () => '<svg></svg>',
    isCurrentMount: () => true, reportAsyncMountFailure: () => {}, reportAsyncActionFailure: () => {},
    beginDomainWrite: () => () => {}, isDomainWriteBusy: (d) => !!(busyLabel && d === 'addtab'), getDomainWriteLabel: (d) => (d === 'addtab' ? busyLabel : null),
    onWriteGateChange: () => () => {}, reportPossibleActiveJob: () => {}, navigate: () => {},
    requestSettingsSection: () => {}, PUT_AWAY: 'curator:put-away', writingWords,
    openReader: (c) => { calls.reader.push(c); return 1; },
    requestProject: () => {},
    renderListboxHtml: () => '', mountListbox: () => {}, closeAllListboxes: () => {},
    document: doc, window: win, localStorage: null,
    fetch: (url, opts) => { calls.fetch.push({ url: String(url), method: (opts && opts.method) || 'GET' }); return fetchImpl ? fetchImpl(url, opts) : Promise.resolve({ ok: false, status: 500, headers: { get: () => 'application/json' }, json: () => Promise.resolve({ error: 'offline' }) }); },
    FormData: class { constructor() { this.sent = {}; } append(k, v) { this.sent[k] = v; } },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
  };
  const names = Object.keys(provided).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  const factory = new Function(...names, stripped + '\nreturn { stageFiles, stagedModel, renderAddTab, pressAdd, ' +
    'patchAddRowProgress, recentRows, recentReportDrawer, installAddTabListeners, render, startQueueSelection, ' +
    'getState: () => state, setState: (p) => { Object.assign(state, p); }, ' +
    'setHost: (h) => { hostCtx = h; }, getMountToken: () => myMountToken };');
  const api = factory(...names.map((n) => provided[n]));
  api.calls = calls;
  api.registry = registry;
  api.setFetch = (f) => { fetchImpl = f; };
  api.setBusyLabel = (l) => { busyLabel = l; };
  api.host = makeEl('dm-sources-host');
  api.setHost({ el: api.host, domain: 'addtab', token: 1, onBusyChange: null, lastBusy: false });
  api.setState({ loadingDomains: false, domains: [{ slug: 'addtab', displayName: 'Add Tab' }], domain: 'addtab', recent: [] });
  return api;
}

const settle = () => new Promise((r) => setTimeout(r, 0));
const file = (name, size) => ({ name, size });
const RUNS_ON = { job: 'ingest', model: 'gemini-flash-lite', modelLabel: 'Flash Lite 3.5', providerLabel: 'Google', costNote: 'priced', priceKnown: true };
const estimateFor = (list, prices) => ({
  ok: true, provider: 'gemini', model: 'gemini-flash-lite',
  perFile: list.map((f, i) => ({ name: f.name, bytes: f.size, noCall: false, usdLow: prices[i][0], usdHigh: prices[i][1], inputTokens: 12000, outputTokens: 3000, calls: 3 })),
  files: { count: list.length, totalBytes: list.reduce((n, f) => n + f.size, 0), accepted: list.map((f) => f.name), rejected: [], noCall: [], keyFactsReread: [] },
  estimate: { usdLow: prices.reduce((n, p) => n + p[0], 0), usdHigh: prices.reduce((n, p) => n + p[1], 0), inputTokensHigh: 24000, outputTokensHigh: 6000, basis: 'A long account of how the range was worked out.', basisLede: 'From each file’s size; real spend can be higher.' },
  warnings: [], runsOn: { ...RUNS_ON, usdLow: 0.03, usdHigh: 0.08 },
});
const jsonRes = (body) => Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: () => Promise.resolve(body) });
const tree = (html) => parseHtml(html);
function findAll(n, pred, out = []) {
  if (n.tag !== '#text' && pred(n)) out.push(n);
  for (const c of n.children || []) findAll(c, pred, out);
  return out;
}
const html = (v) => v.renderAddTab();
const primaries = (h) => findAll(tree(h), (n) => n.attrs && n.attrs['data-kit-btn'] === 'primary');

const T = file('turing-1936.pdf', 58 * 1024);
const B = file('babbage-letters.md', 22 * 1024);

section('§3 staging draws a price per row: a skeleton first, then each file\'s own figure');
{
  const v = loadView();
  let release;
  // The deferred answer: the estimate lands only when the suite says so.
  v.setFetch((url) => (String(url).endsWith('/estimate')
    ? new Promise((r) => { release = () => r({ ok: true, status: 200, json: () => Promise.resolve(estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]])) }); })
    : jsonRes({})));
  v.stageFiles(1, [T, B]);
  await settle(); await settle();
  const before = html(v);
  eq(findAll(tree(before), (n) => n.attrs && /\bkit-row\b/.test(n.attrs.class || '') && n.attrs['data-kit-row'] && n.attrs['data-kit-row'].startsWith('staged:')).length, 2,
    '§3 two staged rows are drawn at once');
  eq(findAll(tree(before), (n) => n.attrs && /\bkit-sk\b/.test(n.attrs.class || '')).length >= 2, true, '§3 …each with a price skeleton while the estimate is worked out');
  ok(!/\$0\.0/.test(textOf(tree(before))), '§3 …and no figure is printed before the answer');
  ok(v.calls.fetch.some((c) => c.url.endsWith('/estimate') && c.method === 'POST'), '§3 the estimate is asked WHEN the files are staged (not on the press)');
  release();
  await settle(); await settle(); await settle();
  const after = textOf(tree(html(v)));
  const pT = mods.button.costText({ low: 0.02, high: 0.05 });
  const pB = mods.button.costText({ low: 0.01, high: 0.03 });
  ok(after.indexOf('turing-1936.pdf') !== -1 && after.indexOf(pT, after.indexOf('turing-1936.pdf')) !== -1 && after.indexOf(pT) < after.indexOf('babbage-letters.md'),
    '§3 turing-1936.pdf shows its own price, ' + pT + ' (the kit\'s one formatter, the button\'s own)');
  ok(after.indexOf(pB, after.indexOf('babbage-letters.md')) !== -1, '§3 babbage-letters.md shows its own price, ' + pB);
  ok(/58 KB/.test(after) && /22 KB/.test(after), '§3 each row says its size with its unit');
}

// Audit survivor m19: a file that needs no AI call is NOT in `perFile`, so a
// price matched by position shifts every row after it by one. Each row's
// price is its OWN file's (matched by name and size).
section('§3b each staged file keeps its own price after a file that needs no call');
{
  const v = loadView();
  const N = file('already-read.md', 9 * 1024);
  const est = estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]]);
  est.files = { ...est.files, count: 3, accepted: [T.name, N.name, B.name], noCall: [{ name: N.name, reason: 'This exact file was already added' }] };
  v.setFetch(() => jsonRes(est));
  v.stageFiles(1, [T, N, B]);
  await settle(); await settle(); await settle();
  const rows = findAll(tree(html(v)), (n) => n.attrs && /\bkit-row\b/.test(n.attrs.class || '') && (n.attrs['data-kit-row'] || '').startsWith('staged:'));
  const txt = (name) => { const r = rows.find((x) => textOf(x).includes(name)); return r ? textOf(r) : ''; };
  const pT = mods.button.costText({ low: 0.02, high: 0.05 });
  const pB = mods.button.costText({ low: 0.01, high: 0.03 });
  ok(rows.length === 3, '§3b three staged rows', rows.length);
  ok(txt(T.name).includes(pT) && !txt(T.name).includes(pB), '§3b the first file shows its own price, ' + pT, txt(T.name));
  ok(!txt(N.name).includes(pT) && !txt(N.name).includes(pB), '§3b the file that needs no call shows neither of the others\' prices', txt(N.name));
  ok(txt(B.name).includes(pB) && !txt(B.name).includes(pT), '§3b the file AFTER it still shows its own price, ' + pB + ' (never shifted by one)', txt(B.name));
}

// v4.24.0, seen on the real data: the notice stood only in the old form, and the line's Change had fallen out of it.
section('§3c the model that builds: its notice stands on Add, and Change stays in its line');
{
  const v = loadView();
  const notice = { kind: 'untested', key: 'build|m|v|untested', title: 'Flash builds, and it is not tested', text: 'Nobody tested it.', use: { provider: 'gemini', id: 'tested', label: 'Tested', price: 'up to 4 ¢ an article' } };
  v.setState({ typicalRunsOn: { ...RUNS_ON, usdHigh: 0.04, notice } });
  const before = html(v);
  ok(/data-mdl-tested="gemini\|tested"/.test(before) && /data-mdl-keep=/.test(before), '★ §3c before a file is chosen: both answers', before.slice(-600));
  const est = estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]]);
  v.setFetch(() => jsonRes({ ...est, runsOn: { ...est.runsOn, notice } }));
  v.stageFiles(1, [T, B]);
  await settle(); await settle(); await settle();
  const h = html(v);
  ok(h.split('data-mdl-tested=').length === 2 && h.indexOf('data-mdl-tested=') < h.indexOf('id="ing-add-btn"'), '★ §3c with files: once, above the press that pays');
  ok(/<div class="ing-add-model" id="ing-add-runline">/.test(h), '★ §3c the line is no <p>: the ⓘ’s panel would end it, and Change would stand alone at the right edge');
  v.setFetch(() => jsonRes(est)); v.setState({ typicalRunsOn: RUNS_ON });
  ok(!/data-mdl-/.test(html(loadView())), '§3c nothing to say: nothing is drawn');
}

section('§4 ONE AI-paid button carries the total; nothing staged, no primary');
{
  const v = loadView();
  eq(primaries(html(v)).length, 0, '§4 with nothing staged there is NO primary on the tab');
  ok(/Drop sources here/.test(textOf(tree(html(v)))) && /Choose files…/.test(textOf(tree(html(v)))), '§4 …only the drop field and Choose files… (secondary)');
  v.setFetch(() => jsonRes(estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]])));
  v.stageFiles(1, [T, B]);
  await settle(); await settle(); await settle();
  const h = html(v);
  const p = primaries(h);
  eq(p.length, 1, '§4 with files staged there is exactly ONE primary');
  const btn = p[0];
  eq(btn.attrs.id, 'ing-add-btn', '§4 …the Add button');
  ok(/\bkit-btn-paid\b/.test(btn.attrs.class || ''), '§4 …and it is AI-paid (the price is ON the button)');
  eq(btn.attrs['data-kit-cost'], mods.button.costText({ low: 0.03, high: 0.08 }), '§4 its cost is the SUM of the rows (0.02+0.01 – 0.05+0.03)');
  ok(/Add 2 to the wiki/.test(textOf(btn)), '§4 its words name the count: Add 2 to the wiki');
  ok(!('disabled' in btn.attrs), '§4 it is pressable once every row is priced');
  ok(/AI model:\s*Flash Lite 3\.5/.test(textOf(tree(h))), '§4 the model is named beside it (' + (textOf(tree(h)).match(/AI model[^\n]{0,40}/) || ['none'])[0] + ')');
  ok(findAll(tree(h), (n) => n.attrs && n.attrs.id === 'ing-queue-clear-btn' && n.attrs['data-kit-btn'] === 'quiet').length === 1, '§4 Clear is a quiet button');
  // While a new price is worked out the button is disabled — never pressed unpriced.
  v.setState({ queueEstimateLoading: true, queueEstimate: null });
  const busy = primaries(html(v))[0];
  ok(busy && 'disabled' in busy.attrs, '§4 while the price is worked out the button is disabled');
  // While another write runs in this domain, the quiet busy line names what is written and where (no "in this domain" twice).
  v.setState({ queueEstimateLoading: false, queueEstimate: estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]]) });
  v.setBusyLabel('health-fix');
  const busyHealth = textOf(tree(html(v)));
  ok(busyHealth.includes('Wiki health is changing pages in addtab. Add works again after it.') && !busyHealth.includes('in this domain'), '§4 busy line names kind and domain for health-fix without repeating domain', busyHealth);
  v.setBusyLabel('ingest');
  const busyIngest = textOf(tree(html(v)));
  ok(busyIngest.includes('A source is being added to addtab. Add works again after it.') && !busyIngest.includes('in this domain'), '§4 busy line names kind and domain for ingest without repeating domain', busyIngest);
  v.setBusyLabel(null);
}

section('§5 Y-S6: the press does not wait on an estimate');
{
  // One file → the single-file path: the first request after the press is the upload.
  const v = loadView();
  v.setFetch(() => jsonRes(estimateFor([T], [[0.02, 0.05]])));
  v.stageFiles(1, [T]);
  await settle(); await settle(); await settle();
  const n0 = v.calls.fetch.length;
  v.setFetch(() => new Promise(() => {}));   // the upload never answers here
  v.pressAdd(1);
  await settle();
  const first = v.calls.fetch[n0];
  ok(first && first.url === '/api/ingest' && first.method === 'POST', '§5 one file: the FIRST request after the press is the upload, POST /api/ingest (got ' + JSON.stringify(first) + ')');
  ok(!v.calls.fetch.slice(n0).some((c) => c.url.endsWith('/estimate')), '§5 …and no estimate is asked at the press');
  eq(v.getState().submitting, true, '§5 …and the run is under way');

  // Two files → the batch: the first request is the batch create (the upload).
  const w = loadView();
  w.setFetch(() => jsonRes(estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]])));
  w.stageFiles(1, [T, B]);
  await settle(); await settle(); await settle();
  const m0 = w.calls.fetch.length;
  w.setFetch(() => new Promise(() => {}));
  w.pressAdd(1);
  await settle();
  const firstB = w.calls.fetch[m0];
  ok(firstB && firstB.url === '/api/ingest-queue' && firstB.method === 'POST', '§5 two files: the FIRST request after the press is the batch upload, POST /api/ingest-queue');

  // While the price is still being worked out, the press sends nothing.
  const x = loadView();
  x.setFetch(() => new Promise(() => {}));
  x.stageFiles(1, [T]);
  await settle();
  const k0 = x.calls.fetch.length;
  x.pressAdd(1);
  await settle();
  eq(x.calls.fetch.length, k0, '§5 while the price is worked out the press sends NOTHING (nothing is spent unpriced)');
}

section('§6 progress runs in the row');
{
  const v = loadView();
  v.setFetch(() => jsonRes(estimateFor([T], [[0.02, 0.05]])));
  v.stageFiles(1, [T]);
  await settle(); await settle(); await settle();
  v.setState({ file: v.getState().selectedFiles[0], submitting: true, progress: { pct: 40, label: 'Writing pages…', waiting: false, phaseStartedAt: Date.now() } });
  const h = html(v);
  ok(findAll(tree(h), (n) => n.attrs && n.attrs.id === 'ing-add-progress').length === 1, '§6 the running file\'s row carries its progress cell');
  ok(/Writing pages…/.test(textOf(tree(h))), '§6 …with the phase in words');
  const cell = makeEl('ing-add-progress');
  v.registry.set('ing-add-progress', cell);
  v.host.innerHTML = '<!-- the pane, untouched -->';
  v.setState({ progress: { pct: 60, label: 'Linking pages…', waiting: false, phaseStartedAt: Date.now() } });
  ok(v.patchAddRowProgress(1) === true, '§6 a progress event patches the row\'s own cell');
  ok(/Linking pages…/.test(cell.innerHTML), '§6 …with the new phase');
  eq(v.host.innerHTML, '<!-- the pane, untouched -->', '§6 …and the pane is NOT repainted');

  // The REAL run: a progress frame off the SSE stream reaches the row's cell and
  // leaves the pane alone (runIngest's setProgress → patchAddRowProgress).
  const w = loadView();
  w.setFetch(() => jsonRes(estimateFor([T], [[0.02, 0.05]])));
  w.stageFiles(1, [T]);
  await settle(); await settle(); await settle();
  let push;
  const enc = new TextEncoder();
  w.setFetch(() => Promise.resolve({
    ok: true, status: 200, headers: { get: () => 'text/event-stream' },
    body: { getReader: () => ({ read: () => new Promise((r) => { push = r; }), cancel: () => Promise.resolve() }) },
  }));
  w.pressAdd(1);
  await settle(); await settle();
  const cell2 = makeEl('ing-add-progress');
  w.registry.set('ing-add-progress', cell2);
  w.host.innerHTML = '<!-- pane after the press -->';
  push({ done: false, value: enc.encode('data: ' + JSON.stringify({ type: 'progress', pct: 45, message: 'Planning the pages…' }) + '\n\n') });
  await settle(); await settle();
  ok(/Planning the pages…/.test(cell2.innerHTML), '§6 a real progress frame from the stream lands in the row\'s cell');
  eq(w.host.innerHTML, '<!-- pane after the press -->', '§6 …and the run\'s progress does not repaint the pane');
}

section('§7 Added recently: newest first, the just-finished run on top, a row opens its report');
{
  const v = loadView();
  const rows = [
    { id: 'r0', title: 'Babbage notes', date: '2026-11-28', pagesWritten: 6, pages: ['summaries/babbage-notes.md'], created: 4, updated: 2, unchanged: 0, changes: null, notes: ['Dropping concepts/engine.md — redirected to canonical concepts/analytical-engine.md; content will merge.'], notesTotal: 1, spent: null, tokenUsage: null, ranIn: 'batch', batch: { files: 2, spentUsd: 0.05 }, fullReport: false },
    { id: 'r1', title: 'Colossus at Bletchley Park', date: '2026-11-20', pagesWritten: 2, pages: ['summaries/colossus.md', 'entities/tommy-flowers.md'], created: null, updated: null, unchanged: null, changes: null, notes: [], notesTotal: 0, spent: null, tokenUsage: null, ranIn: null, batch: null, fullReport: false },
  ];
  v.setState({ recent: rows });
  eq(v.recentRows().map((r) => r.title).join(' | '), 'Babbage notes | Colossus at Bletchley Park', '§7 the server\'s order (newest first) is kept');
  v.setState({ result: { title: 'On Computable Numbers', changes: [
    { canonPath: 'summaries/on-computable-numbers.md', status: 'created' }, { canonPath: 'entities/alan-turing.md', status: 'created' }, { canonPath: 'concepts/turing-machine.md', status: 'updated' }],
    pagesWritten: [], warnings: ['On 2 pages some new wording was not added because it looked mostly like what the page already says.'], spent: { usd: 0.03, estimated: false, modelLabel: 'Flash Lite 3.5' } } });
  const rr = v.recentRows();
  eq(rr[0].title, 'On Computable Numbers', '§7 the run just finished is FIRST');
  eq(rr.length, 3, '§7 …once');
  v.setState({ recent: [{ ...rows[0], title: 'On Computable Numbers', fullReport: true }, ...rows] });
  eq(v.recentRows().filter((r) => r.title === 'On Computable Numbers').length, 1, '§7 when the list itself carries it, it is not drawn twice');
  v.setState({ recent: rows });
  const h = html(v);
  const opens = findAll(tree(h), (n) => n.attrs && n.attrs['data-kit-row-open'] && /^recent:/.test(n.attrs['data-kit-row-open']));
  eq(opens.length, 3, '§7 every row opens (a kit row whose whole row is the target)');
  // Press a row through the tab's own delegated listener.
  v.installAddTabListeners(v.host);
  const target = { id: 'ing-recent-open-1', getAttribute: (a) => (a === 'data-kit-row-open' ? 'recent:1' : null) };
  const ev = { target: { closest: (sel) => (sel === '[data-kit-row-open]' ? target : null) } };
  for (const f of v.host.listeners.click || []) f(ev);
  eq(v.calls.reader.length, 1, '§7 pressing a row opens the reader (the drawer)');
  const d = v.calls.reader[0];
  ok(d && d.drawer && /Your brain · Add/.test(d.drawer.headHtml), '§7 …kicker "Your brain · Add"');
  eq(d && d.title, 'Babbage notes', '§7 …titled with the source');
  eq(d && d.returnFocusTo, 'ing-recent-open-1', '§7 …and focus returns to the row on close');
  const body = textOf(tree(d.bodyHtml));
  ok(/New pages/.test(body) && /Updated/.test(body), '§7 the report says what was new and what was updated');
  ok(/Notes · 1/.test(body) && /redirected to canonical/.test(body), '§7 …its notes, in full');
  ok(/What it cost/.test(body) && /batch of 2 files/.test(body), '§7 …and what it cost (here: part of a batch, said as such)');
  const full = v.recentReportDrawer(v.recentRows()[0], null);
  const fb = textOf(tree(full.bodyHtml));
  ok(/New pages · 2/.test(fb) && /Updated · 1/.test(fb) && /\$0\.03/.test(fb), '§7 the just-finished run\'s report: 2 new, 1 updated, $0.03 spent');
  // Fix round A (audit minor 1): the spend is ON the row and in the outcome
  // line, never only behind the press into the drawer.
  v.setState({ recent: rows, result: { title: 'On Computable Numbers', changes: [{ canonPath: 'summaries/on-computable-numbers.md', status: 'created' }],
    pagesWritten: [], warnings: [], spent: { usd: 0.03, estimated: false, modelLabel: 'Flash Lite 3.5' } } });
  const hs = html(v);
  const listEl = findAll(tree(hs), (x) => x.attrs && /ing-add-recent-list/.test(x.attrs.class || ''))[0];
  const rowEls = listEl ? (listEl.children || []).filter((c) => c && c.attrs) : [];
  const rowText = (title) => { const n = rowEls.find((x) => textOf(x).includes(title)); return n ? textOf(n) : ''; };
  ok(/spent \$0\.03/.test(rowText('On Computable Numbers')), '§7 the just-finished run\'s ROW says "spent $0.03"', rowText('On Computable Numbers'));
  ok(/a batch of 2 that spent \$0\.05/.test(rowText('Babbage notes')), '§7 a batch run\'s row says what its batch spent', rowText('Babbage notes'));
  const outcome = findAll(tree(hs), (x) => x.attrs && /ing-add-outcome-text/.test(x.attrs.class || ''))[0];
  ok(outcome && /spent \$0\.03/.test(textOf(outcome)), '§7 …and the outcome line says it too', outcome && textOf(outcome));
  ok(!/spent/.test(rowText('Colossus at Bletchley Park')), '§7 a run whose cost was not recorded claims no figure on its row');
  v.setState({ recent: rows, result: null });
  const logOnly = textOf(tree(v.recentReportDrawer(rows[1], null).bodyHtml));
  ok(/Pages written · 2/.test(logOnly) && /not recorded on this computer/.test(logOnly), '§7 a log-only run says pages written, and that its cost was not recorded here');
}

section('§8 never-hide: notes on the row, the outcome announced, the tokens behind the ⓘ');
{
  const build = async () => {
    const v = loadView();
    v.setFetch(() => jsonRes(estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]])));
    v.stageFiles(1, [T, B]);
    await settle(); await settle(); await settle();
    v.setState({ recent: [
      { id: 'r0', title: 'Babbage notes', date: '2026-11-28', pagesWritten: 6, pages: [], created: 4, updated: 2, unchanged: 0, changes: null, notes: ['Dropping concepts/engine.md — redirected; content will merge.'], notesTotal: 1, spent: null, tokenUsage: null, ranIn: 'batch', batch: null, fullReport: false },
    ] });
    return v;
  };
  const s = await build();
  const sh = html(s);
  const row = findAll(tree(sh), (n) => n.attrs && n.attrs['data-kit-row'] === 'recent:0')[0];
  ok(row && /1 note/.test(textOf(row)), '§8 the run\'s note is ON its row, without opening it');
  eq(proGuardFaults(sh).length, 0, '§8 nothing sits behind a mode');
  ok(textOf(tree(sh)).indexOf(mods.button.costText({ low: 0.03, high: 0.08 })) !== -1, '§8 the total price is on the screen');
  const face = sh.replace(/<div class="tx-vh-panel"[\s\S]*?<\/div>/g, '');
  ok(/AI calls?\./.test(sh) && /About [\d.,k]+ tokens in \d+ AI call/.test(textOf(tree(sh))) && !/tokens/.test(textOf(tree(face))), '§8 the tokens and AI calls stand behind the estimate\'s ⓘ, not on the screen');
  ok(/data-ai-run-door="model">Change</.test(sh), '§8 "Change" beside the AI model, for everyone');
  // The just-finished outcome: announced.
  s.setState({ result: { title: 'On Computable Numbers', changes: [{ canonPath: 'summaries/x.md', status: 'created' }], pagesWritten: [], warnings: ['a note'], spent: null } });
  const so = findAll(tree(html(s)), (n) => n.attrs && /\bing-add-outcome\b/.test(n.attrs.class || ''))[0];
  ok(so && so.attrs.role === 'status' && 'data-never-pro' in so.attrs, '§8 the outcome is announced (role=status)');
  ok(so && /Added “On Computable Numbers”: 1 new page · 1 note\./.test(textOf(so)), '§8 …in words: what was added, and its note');
}

section('§9 v4.11.1 (gate #13): Added recently names the source and what it wrote; the short cost note stays visible');
{
  {
    const mode = 'Add';
    const v = loadView();
    v.setState({ recent: [
      { id: 'r0', title: 'On Computable Numbers', source: 'turing-1936.pdf', date: '2026-11-28', pagesWritten: 3, pages: [], created: 2, updated: 1, unchanged: 0, changes: null, notes: [], notesTotal: 0, spent: null, tokenUsage: null, ranIn: 'batch', batch: null, fullReport: false },
      { id: 'r1', title: 'Babbage notes', source: null, date: '2026-11-20', pagesWritten: 0, pages: [], created: null, updated: null, unchanged: null, changes: null, notes: [], notesTotal: 0, spent: null, tokenUsage: null, ranIn: null, batch: null, fullReport: false },
      { id: 'r2', title: 'Colossus', source: 'colossus.md', date: '2026-11-19', pagesWritten: 4, pages: [], created: 0, updated: 0, unchanged: 4, changes: null, notes: [], notesTotal: 0, spent: null, tokenUsage: null, ranIn: 'batch', batch: null, fullReport: false },
    ] });
    const t = tree(html(v));
    const rowOf = (i) => textOf(findAll(t, (n) => n.attrs && n.attrs['data-kit-row'] === 'recent:' + i)[0] || { children: [] });
    ok(/turing-1936\.pdf/.test(rowOf(0)) && /2 new pages · 1 updated/.test(rowOf(0)), '§9 ' + mode + ': a row names the source file and the pages it wrote', rowOf(0));
    ok(/nothing new written/.test(rowOf(1)) && !/0 pages? written/.test(rowOf(1)), '§9 ' + mode + ': a run that wrote nothing says "nothing new written", never "0 pages written"', rowOf(1));
    ok(/nothing new written/.test(rowOf(2)) && !/no pages changed/.test(rowOf(2)), '§9 ' + mode + ': a batch run with nothing new or updated says "nothing new written"', rowOf(2));
  }
  // The cost note: staged files with an estimate → the short note under the price.
  const build = async () => {
    const v = loadView();
    v.setFetch(() => jsonRes(estimateFor([T, B], [[0.02, 0.05], [0.01, 0.03]])));
    v.stageFiles(1, [T, B]);
    await settle(); await settle(); await settle();
    return v;
  };
  {
    const h = html(await build());
    const t = tree(h);
    const lede = findAll(t, (n) => n.attrs && /\bing-add-lede\b/.test(n.attrs.class || ''))[0];
    ok(lede && textOf(lede).startsWith('An estimate; the actual spend can be a little higher.') && 'data-never-pro' in lede.attrs,
      '§9 ' + 'the short cost note is ON SCREEN, marked never-Pro', lede && textOf(lede));
    ok(lede && !/range/.test(textOf(lede).split('How this')[0]), '§9 …and never speaks of "the range" beside one figure');
    ok(!/<details[^>]*>(?:(?!<\/details>)[\s\S])*An estimate; the actual spend/.test(h) && !/cur-fold[^"]*"[^>]*>(?:(?!<\/section>)[\s\S])*An estimate; the actual/.test(h), '§9 …never behind a chevron (not inside a fold)');
    ok(/How this estimate was worked out/.test(h) && /A long account of how the range was worked out/.test(h), '§9 …the estimate\'s own account sits behind its ⓘ');
    eq(proGuardFaults(h).length, 0, '§9 ' + 'nothing protected in a Pro-only element');
  }
}

section('§10 v4.22.0: pages the AI did not write are said on the source\'s row, with one priced press');
{
  const LEFT = ['entities/a.md', 'entities/b.md', 'concepts/c.md'];
  const source = (over, u) => ({ id: 'r0', title: 'The harbour report', source: 'harbour.md', date: '2026-12-22', pagesWritten: 5, pages: ['summaries/harbour.md', 'entities/d.md', ...LEFT],
    created: null, updated: null, unchanged: null, changes: null, notes: ['a'], notesTotal: 1, spent: null, tokenUsage: null, ranIn: null, batch: null, fullReport: false, ...over,
    unwritten: { summaryPath: 'summaries/harbour.md', pages: LEFT, count: 3, source: 'harbour.md', filename: 'harbour.md', usdLow: 0.02, usdHigh: 0.05, runsOn: RUNS_ON, ...u } });
  const rowIn = (v) => findAll(tree(html(v)), (n) => n.attrs && n.attrs['data-kit-row'] === 'recent:0')[0];
  const pressIn = (n) => findAll(n, (x) => x.attrs && x.attrs['data-ing-write-left'] !== undefined)[0];
  const price = mods.button.costText({ low: 0.02, high: 0.05 });
  {
    const mode = 'Add';
    const v = loadView();
    v.setState({ recent: [source()] });
    const r = rowIn(v);
    ok(r && /3 pages not written/.test(textOf(r)) && /2 pages written/.test(textOf(r)), '§10 ' + mode + ': 3 pages not written, and only 2 counted as written: ' + (r && textOf(r)));
    const b = r && pressIn(r);
    ok(b && textOf(b).includes('Write them') && textOf(b).includes(price) && b.attrs['data-ing-write-left'] === 'summaries/harbour.md', '§10 ' + mode + ': one press with its price on it, ' + price);
    eq(proGuardFaults(html(v)).length, 0, '§10 ' + mode + ': nothing protected in a Pro-only element');
  }
  const say = (over, u) => { const v = loadView(); v.setState({ recent: [source(over, u)] }); const r = rowIn(v); return { text: textOf(r), press: pressIn(r) }; };
  const away = say({}, { filename: null, usdLow: null, usdHigh: null, runsOn: null });
  ok(!away.press && /not on this computer: add “harbour\.md” again/.test(away.text), '§10 the original is not here: no press, and what to do is said: ' + away.text);
  const other = say({}, { filename: null, otherVersion: true, usdLow: null, usdHigh: null, runsOn: null });
  ok(!other.press && /the original here is another version: add “harbour\.md” again/.test(other.text), '§10 another version is here: said as that');
  const stopped = say({}, { lastTry: { written: 4, stopped: true } });
  ok(stopped.press && /the last try stopped at its spending limit/.test(stopped.text), '§10 a try that stopped at its limit is said beside the press');
  ok(/the last try wrote none: another AI model may do better/.test(say({}, { lastTry: { written: 0, stopped: false } }).text), '§10 a try that wrote nothing is said too');
  const noKey = say({}, { usdLow: null, usdHigh: null, runsOn: { needsKey: true } });
  ok(!noKey.press && /needs an API key/.test(noKey.text), '§10 no key: no press, and it is said');
  const free = say({}, { usdLow: null, usdHigh: null, runsOn: { ...RUNS_ON, free: true } });
  ok(free.press && /the AI model is free/.test(free.text), '§10 a free model: the press, and that it is free');
  const unpriced = say({}, { usdLow: null, usdHigh: null });
  ok(unpriced.press && /price not published/.test(unpriced.text), '§10 a price nobody publishes is said beside the press');
  // The outcome of the run that left them, before the list is read again: the number, no press without a price.
  const o = loadView();
  o.setState({ recent: [], result: { title: 'The harbour report', changes: ['summaries/harbour.md', 'entities/d.md', ...LEFT].map((canonPath) => ({ canonPath, status: 'created' })), pagesWritten: [], warnings: [], spent: null, unwritten: LEFT } });
  const line = findAll(tree(html(o)), (n) => n.attrs && /\bing-add-outcome\b/.test(n.attrs.class || ''))[0];
  ok(line && /2 new pages · 3 pages not written/.test(textOf(line)) && !/Done/.test(textOf(line)), '§10 the outcome line says 2 new pages and 3 not written, never "Done": ' + (line && textOf(line)));
  ok(!pressIn(tree(html(o))), '§10 …and no press is drawn before its price is known');
  o.setState({ result: { title: 'The harbour report', changes: LEFT.map((canonPath, i) => ({ canonPath, status: i ? 'updated' : 'unchanged' })), pagesWritten: [], warnings: [], spent: null, unwritten: LEFT.slice(0, 1), onlyUnwritten: true } });
  const again = findAll(tree(html(o)), (n) => n.attrs && /\bing-add-outcome-text\b/.test(n.attrs.class || ''))[0];
  ok(again && /that were missing: 2 written · 1 page not written/.test(textOf(again)), '§10 the outcome of the press: 2 written, 1 page still not: ' + (again && textOf(again)));
  // An older source with pages missing stays listed; the report names them.
  const many = loadView();
  many.setState({ recent: [...Array.from({ length: 9 }, (_, i) => ({ ...source(), title: 'Later ' + i, unwritten: null })), source()] });
  ok(many.recentRows().length === 9 && many.recentRows()[8].title === 'The harbour report', '§10 it stays listed after nine later sources');
  const rep = textOf(tree(many.recentReportDrawer(many.recentRows()[8], null).bodyHtml));
  ok(/Not written · 3/.test(rep) && /Pages written · 2/.test(rep), '§10 the report lists the pages not written apart from the 2 written');
  // The press: one request, naming the summary and no file; progress in the row; a failure is shown.
  const v = loadView();
  v.setState({ recent: [source()] });
  v.installAddTabListeners(v.host);
  let answer; let sent = null;
  v.setFetch((url, opts) => { if (String(url) === '/api/ingest') { sent = opts.body.sent; return new Promise((res) => { answer = res; }); } return jsonRes({ ok: true, recent: [source()] }); });
  const target = { disabled: false, closest: (sel) => (sel === '[data-ing-write-left]' ? target : null), getAttribute: () => 'summaries/harbour.md' };
  v.host.listeners.click[0]({ target });
  v.host.listeners.click[0]({ target });
  await settle();
  eq(JSON.stringify(sent), JSON.stringify({ domain: 'addtab', unwritten: 'summaries/harbour.md', shownUsd: '0.05' }), '§10 the press names the source and the price shown, sends no file');
  eq(v.calls.fetch.filter((c) => c.url === '/api/ingest').length, 1, '§10 …once, however often it is pressed');
  const busy = rowIn(v);
  ok(findAll(busy, (n) => n.attrs && n.attrs.id === 'ing-add-progress').length === 1 && !pressIn(busy), '§10 …and the row shows the progress in place of the press');
  answer({ ok: false, status: 409, headers: { get: () => 'application/json' }, json: () => Promise.resolve({ error: 'The original "harbour.md" is not on this computer.' }) });
  await settle(); await settle(); await settle();
  ok(/is not on this computer/.test(textOf(tree(html(v)))) && pressIn(rowIn(v)), '§10 a refusal is shown with nothing staged, and the press is back');
}

await rm(tmpRoot, { recursive: true, force: true });
console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed) { console.log('❌ ' + failed + ' assertion(s) failed'); process.exit(1); }
console.log('✅ The Add tab holds (B-9, Y-S6)');
// §5 leaves a run waiting on an upload that never answers (by design), and its
// one-second phase clock would keep the process alive.
process.exit(0);

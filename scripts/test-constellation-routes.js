#!/usr/bin/env node
/**
 * test-constellation-routes.js — the map beside Ask (Constellation, 2026-12-05):
 * src/routes/constellation.js and the setting route in src/routes/config.js
 * (T13), over a REAL express app and REAL fetch.
 *
 *   §1 GET/POST /api/config/constellation: GET never fails (no file, a damaged
 *      file); POST takes a non-empty subset of mode/mapOpen/tier and refuses
 *      anything else with 400 invalid-constellation-setting, changing nothing;
 *      other settings survive; a damaged file refuses a write 409.
 *   §2 Off stops a running layout worker AT ONCE, the layout route answers 202
 *      off and Connect answers not-ready.
 *   §3 GET /:domain/layout: 404 unknown-domain; 202 queued; 200 with the
 *      contract's fields once arranged (ids, unit cube, hubs, edges, bridges);
 *      ETag + 304; a stale layout is still served (state 'stale') and re-asked.
 *   §4 GET /landmarks: every domain, mirrors included, on one ring.
 *   §5 GET /status and GET /path (400s, a cross-domain path through a bridge).
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override, fake HOME.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cst-routes-')));
const UD = path.join(TMP, 'ud');
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [UD, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS);
const CONFIG = path.join(UD, '.curator-config.json');

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const { writeSyntheticDomain } = await import('./fixtures/constellation/brain.mjs');
const jobs = await import('../src/brain/constellation-jobs.js');
const cache = await import('../src/brain/constellation-cache.js');
const cg = await import('../src/brain/constellation-graph.js');
const wr = await import('../src/brain/wiki-read.js');
const { computeLayout } = await import('../src/brain/constellation-layout.js');
const { default: cstRouter, __clearGraphMemoForTest, GRAPH_MEMO_MS } = await import('../src/routes/constellation.js');
const { default: configRouter } = await import('../src/routes/config.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const safeJson = (t) => { try { return JSON.parse(t); } catch { return null; } };

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use('/api/config', configRouter);
app.use('/api/constellation', cstRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const BASE = `http://127.0.0.1:${server.address().port}/api`;
// this suite rewrites the disk between requests: each request reads it afresh (the memo is pinned in §memo)
async function get(p, headers = {}) { if (!get.keepMemo) __clearGraphMemoForTest(); const r = await fetch(BASE + p, { headers }); const t = await r.text(); return { status: r.status, body: safeJson(t), headers: r.headers, text: t }; }
async function post(p, body) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, body: safeJson(await r.text()) };
}

writeSyntheticDomain(DOMAINS, 'ocean', 200, { seed: 4, shared: ['tidal-salt'] });
writeSyntheticDomain(DOMAINS, 'ferment', 120, { seed: 5, shared: ['tidal-salt'] });
writeSyntheticDomain(DOMAINS, 'shared-team', 80, { seed: 6 });
writeFileSync(path.join(DOMAINS, 'shared-team', 'CLAUDE.md'), '---\nreadonly: true\n---\n# Domain: Team brain\n');

// ── §1 ───────────────────────────────────────────────────────────────────
const AT = '2026-12-22T10:00:00.000Z';
section('§1 the setting route');
{
  let r = await get('/config/constellation');
  ok(r.status === 200 && JSON.stringify(r.body) === '{"mode":"auto","mapOpen":false,"tier":null,"layers":null}', 'no settings file: the defaults (CN-25: layers null)', r.text);
  writeFileSync(CONFIG, '{ this is not json');
  r = await get('/config/constellation');
  ok(r.status === 200 && r.body && r.body.mode === 'auto', 'a damaged settings file: GET still answers the defaults', r.text);
  const w = await post('/config/constellation', { mode: 'light' });
  ok(w.status === 409 && w.body && w.body.code === 'config_unreadable', 'a damaged settings file refuses a write 409', JSON.stringify(w));
  ok(readFileSync(CONFIG, 'utf8') === '{ this is not json', 'and the damaged file is untouched');
  writeFileSync(CONFIG, JSON.stringify({ uiDetail: 'pro', anthropicApiKey: 'zz-fake-key' }, null, 2) + '\n');
  for (const [label, body] of [
    ['an unknown mode', { mode: 'flat' }], ['a mode in another case', { mode: 'Auto' }], ['an unknown key', { mode: 'auto', colour: 'blue' }],
    ['an empty object', {}], ['mapOpen as a string', { mapOpen: 'true' }], ['an unknown tier', { tier: { level: 'flat', at: AT } }], ['the bare word of v4.21', { tier: 'still' }], ['a tier with no time', { tier: { level: 'still' } }], ['a tier with more in it', { tier: { level: 'still', at: AT, x: 1 } }],
    ['a tier of the wrong type', { tier: 3 }], ['an array', ['mode']], ['a prototype key', JSON.parse('{"__proto__": {"mode": "off"}}')],
  ]) {
    const before = readFileSync(CONFIG, 'utf8');
    const x = await post('/config/constellation', body);
    ok(x.status === 400 && x.body && x.body.code === 'invalid-constellation-setting', `refused 400: ${label}`, JSON.stringify(x));
    ok(readFileSync(CONFIG, 'utf8') === before, `${label}: the settings file is unchanged`);
  }
  let x = await post('/config/constellation', { mode: 'full', mapOpen: true });
  ok(x.status === 200 && JSON.stringify(x.body) === '{"mode":"full","mapOpen":true,"tier":null,"layers":null}', 'a valid subset is saved and answered (CN-25: layers null)', JSON.stringify(x));
  x = await post('/config/constellation', { tier: { level: 'still', at: AT } });
  ok(x.status === 200 && x.body.mode === 'full' && x.body.mapOpen === true && x.body.tier.level === 'still', 'a second subset keeps the first', JSON.stringify(x));
  r = await get('/config/constellation');
  ok(JSON.stringify(r.body) === '{"mode":"full","mapOpen":true,"tier":{"level":"still","at":"' + AT + '"},"layers":null}', 'GET reads it back (CN-25: layers null)');
  const file = JSON.parse(readFileSync(CONFIG, 'utf8'));
  ok(file.uiDetail === 'pro' && file.anthropicApiKey === 'zz-fake-key', 'other settings in the file survive');
  ok(JSON.stringify(file.constellation) === '{"mode":"full","mapOpen":true,"tier":{"level":"still","at":"' + AT + '"}}', 'stored as one object');
  x = await post('/config/constellation', { mode: 'auto' });
  ok(x.status === 200 && x.body.tier === null && x.body.mapOpen === true, '★ choosing a mode forgets what was measured');
  file.constellation = { mode: 'auto', mapOpen: true, tier: 'still' }; writeFileSync(CONFIG, JSON.stringify(file));
  r = await get('/config/constellation');
  ok(r.body.tier === null && r.body.mapOpen === true, '★ P16: a computer lowered by v4.21 (a bare word) reads as not measured');
  x = await post('/config/constellation', { tier: null, mode: 'auto', mapOpen: false });
  ok(x.status === 200 && x.body.tier === null, 'tier null is accepted (not probed)');
  file.constellation = { mode: 'warp', mapOpen: 'yes', tier: 'neon', extra: 1 };
  writeFileSync(CONFIG, JSON.stringify(file));
  r = await get('/config/constellation');
  ok(JSON.stringify(r.body) === '{"mode":"auto","mapOpen":false,"tier":null,"layers":null}', 'values a newer build wrote read as the defaults, field by field (CN-25: layers null)', r.text);
  await post('/config/constellation', { mode: 'auto' });
  // Amendment 7 (MAP-1): the four page-type keys are optional booleans — kept when present, refused mistyped; nine keys alone stay nine
  const L9 = { on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } };
  const L13 = { on: { ...L9.on, summaries: false, entities: false, concepts: true, others: false } };
  x = await post('/config/constellation', { layers: L13 });
  ok(x.status === 200 && JSON.stringify(x.body.layers) === JSON.stringify(L13), '★ layers with the page-type keys: saved and answered with them (Amendment 7)', JSON.stringify(x));
  x = await post('/config/constellation', { layers: L9 });
  ok(x.status === 200 && JSON.stringify(x.body.layers) === JSON.stringify(L9), '★ nine keys alone stay nine (no type key invented on disk)', JSON.stringify(x));
  const before7 = readFileSync(CONFIG, 'utf8');
  x = await post('/config/constellation', { layers: { on: { ...L9.on, entities: 'off' } } });
  ok(x.status === 400 && x.body.code === 'invalid-constellation-setting' && readFileSync(CONFIG, 'utf8') === before7, '★ a mistyped page-type key → 400, the file unchanged', JSON.stringify(x));
  await post('/config/constellation', { layers: null });
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 Off stops the worker at once');
{
  const log = [];
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({
    lull: () => ({ inFlight: 0, sinceMs: Infinity }), hasActiveWrites: () => false, isUpdateInProgress: () => false,
    syncRunning: () => false, ingestRunning: async () => false, aiJobRunning: async () => false, healthScanRunning: () => false,
    scanRouteInFlight: () => false, healthEnabled: () => false,
    timing: () => ({ grace: 0, quiet: 0, after: 0, tick: 60_000 }),
    spawn: () => { const w = new EventEmitter(); w.terminate = () => { log.push('terminate'); return Promise.resolve(0); }; log.push('spawn'); return w; },
  });
  jobs.__markJobsStartedForTest(0);
  const p = jobs.tick();
  for (let t = Date.now(); !jobs.jobsStatus().running && Date.now() - t < 10000;) await sleep(5);
  ok(log.join() === 'spawn' && jobs.jobsStatus().running, 'CONTROL: a worker is running (mode auto, read from the real settings)');
  const x = await post('/config/constellation', { mode: 'off' });
  ok(x.status === 200 && x.body.mode === 'off', 'Off is saved');
  ok(log.includes('terminate'), 'the worker was terminated by the POST itself (not at the next check)');
  const r = await p;
  ok(r.outcome === 'stopped' && jobs.jobsStatus().running === null, 'the job is stopped', JSON.stringify(r));
  const t = await jobs.tick();
  ok(t.why === 'off' && log.filter((l) => l === 'spawn').length === 1, 'and no new worker starts while Off');
  const l = await get('/constellation/ocean/layout');
  ok(l.status === 202 && l.body.state === 'off' && l.body.ready === false, 'the layout route answers 202 off', l.text);
  const pth = await get('/constellation/path?from=' + encodeURIComponent('ocean:concepts/tidal-salt.md') + '&to=' + encodeURIComponent('ferment:concepts/tidal-salt.md'));
  ok(pth.status === 200 && pth.body.found === false && pth.body.reason === 'not-ready', 'Connect answers not-ready', pth.text);
  const st = await get('/constellation/status');
  ok(st.body.domains.every((d) => d.state === 'off'), 'status says off for every domain');
  await post('/config/constellation', { mode: 'auto' });
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest(null);
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the layout route');
{
  let r = await get('/constellation/nope/layout');
  ok(r.status === 404 && r.body.code === 'unknown-domain', 'an unknown domain: 404 unknown-domain');
  r = await get('/constellation/..%2f..%2fetc/layout');
  ok(r.status === 404, 'a traversal-shaped name: 404', r.status);
  r = await get('/constellation/ocean/layout');
  ok(r.status === 202 && r.body.ready === false && r.body.state === 'queued' && typeof r.body.since === 'string', 'no layout yet: 202 queued, since', r.text);
  const r2 = await get('/constellation/ocean/layout');
  ok(r2.body.since === r.body.since, '`since` is when the map first asked');
  // Arrange it (as the job would) and read it.
  for (const d of ['ocean', 'ferment']) {
    const g = await cg.buildDomainGraph(d);
    await cache.writeLayoutCache(d, cache.layoutRecord(d, g, computeLayout(g, { ticks: 60 }), { kind: 'full' }));
  }
  r = await get('/constellation/ocean/layout');
  const b = r.body;
  const g = await cg.buildDomainGraph('ocean');
  ok(r.status === 200 && b.ready === true && b.domain === 'ocean' && b.key === g.key && b.version === 1 && b.state === 'ready', '200 ready with domain, key, version', r.text.slice(0, 200));
  ok(b.count === g.nodes.length && b.nodes.length === b.count, 'count = nodes');
  ok(b.nodes.every((n, i) => n.id === i && typeof n.path === 'string' && typeof n.title === 'string'
    && ['entity', 'concept', 'summary', 'other'].includes(n.kind) && Number.isInteger(n.degree) && typeof n.hub === 'boolean'
    && [n.x, n.y, n.z].every((v) => Math.abs(v) <= 1)), 'every node: id = index, path, title, kind, degree, hub, x/y/z in the unit cube');
  ok(JSON.stringify(Object.keys(b.nodes[0]).sort()) === JSON.stringify(['degree', 'hub', 'id', 'kind', 'linksIn', 'path', 'title', 'x', 'y', 'z']), 'a node carries exactly the contract\'s fields (+ linksIn, integration amendment)');
  ok(b.nodes.every((n) => Number.isInteger(n.linksIn) && n.linksIn >= 0 && n.linksIn <= n.degree), 'linksIn: the pages linking TO it, never more than its neighbours');
  ok(b.edges.length === g.edges.length && b.edges.every(([i, j]) => i < j && j < b.count), 'edges [[i, j]] index the nodes');
  ok(b.nodes.some((n) => n.hub), 'hubs are marked');
  ok(b.bridges.length === 1 && b.bridges[0].a === 'ferment:concepts/tidal-salt.md' && b.bridges[0].b === 'ocean:concepts/tidal-salt.md' && b.bridges[0].title === 'tidal-salt',
    'bridges: the same-name page in another domain', JSON.stringify(b.bridges));
  const etag = r.headers.get('etag');
  ok(typeof etag === 'string' && etag.startsWith('"' + b.key + '.'), 'the ETag is the key (plus a digest of the bridges)', etag);
  const nm = await get('/constellation/ocean/layout', { 'If-None-Match': etag });
  ok(nm.status === 304 && nm.text === '', 'If-None-Match: 304, no body');
  const other = await get('/constellation/ocean/layout', { 'If-None-Match': '"' + b.key + '"' });
  ok(other.status === 200, 'the bare key alone (bridges unknown) gets the full answer');
  // A new same-name page in ANOTHER domain: same layout key, new bridge → new ETag.
  writeFileSync(path.join(DOMAINS, 'shared-team', 'wiki', 'concepts', 'tidal-salt.md'), '# tidal-salt\n');
  wr.__clearWikiReadCache('shared-team');
  const nb = await get('/constellation/ocean/layout', { 'If-None-Match': etag });
  ok(nb.status === 200 && nb.body.key === b.key && nb.body.bridges.length === 2, 'a new bridge from another domain is not hidden by a 304', nb.status + ' ' + (nb.body && nb.body.bridges.length));
  // Stale: add a link; the old map is still served and a new one asked for.
  const W = path.join(DOMAINS, 'ocean', 'wiki');
  writeFileSync(path.join(W, 'concepts', 'late-page.md'), '# Late page\n\n- [[tidal-salt]]\n');
  wr.__clearWikiReadCache('ocean');
  r = await get('/constellation/ocean/layout');
  ok(r.status === 200 && r.body.state === 'stale' && r.body.key === b.key, 'stale: the last arranged map is served at once, marked stale', r.body && r.body.state);
  ok(jobs.jobsStatus().requested.includes('ocean'), 'and a new layout is asked for');
}

// ── §3b ──────────────────────────────────────────────────────────────────
section('§3b v4.19.0 (F23): a tiny domain never waits; a failure and a wait are said');
{
  const { mkdirSync: mk, rmSync: rm } = await import('node:fs');
  const empty = path.join(DOMAINS, 'tiny', 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mk(path.join(empty, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, 'tiny', 'CLAUDE.md'), '# Domain: tiny\n');
  let r = await get('/constellation/tiny/layout');
  ok(r.status === 200 && r.body.count === 0, 'a domain with no page: an empty map, ready', r.text.slice(0, 120));
  writeSyntheticDomain(DOMAINS, 'tiny', 16, { seed: 5 }); wr.__clearWikiReadCache('tiny'); __clearGraphMemoForTest();
  jobs.__setConstellationSignalsForTest({ hasActiveWrites: () => true });   // the app is busy: the job may not start
  const t0 = Date.now(); r = await get('/constellation/tiny/layout'); const ms = Date.now() - t0;
  ok(r.status === 200 && r.body.state === 'ready' && r.body.nodes.length === 16, '★ mapped while empty, then filled with 16 pages: the whole map in the first answer, however busy the app is (' + ms + ' ms; it was 180 s)', r.text.slice(0, 200));
  await cache.removeLayoutCache('tiny');
  const lm = await get('/constellation/landmarks');
  ok(lm.body.domains.find((d) => d.domain === 'tiny').ready === true && (await cache.readLayoutCache('tiny')).nodes.length === 16, '★ a new tiny domain is ready in the first landmarks answer, and kept');
  const full = computeLayout(await cg.buildDomainGraph('tiny'));
  ok(r.body.nodes.every((n, i) => n.x === full[3 * i] && n.y === full[3 * i + 1]), 'its picture is the job\'s own (same seed, same rule)');
  // a larger domain waits, and says for what
  r = await get('/constellation/shared-team/layout');
  ok(r.status === 202 && r.body.state === 'queued' && r.body.waitingFor === 'wiki-write', '★ a larger one waits for the write to end, and the answer says so', r.text);
  jobs.__setConstellationSignalsForTest({ hasActiveWrites: () => false, spawn: () => { throw new Error('no thread'); } });
  jobs.requestLayout('shared-team');
  for (let i = 0; i < 6; i++) { const t = await jobs.tick(); if (t.domain === 'shared-team') break; }
  r = await get('/constellation/shared-team/layout');
  ok(r.status === 202 && r.body.state === 'failed', '★ a layout that failed is said to have failed, not "queued" for an hour', r.text);
  r = await get('/constellation/shared-team/layout?again=1');
  ok(r.status === 202 && r.body.state === 'queued' && !jobs.layoutFailed('shared-team') && jobs.jobsStatus().requested.includes('shared-team'), '★ Try again ends the rest and asks for it', r.text);
  jobs.__setConstellationSignalsForTest(null); jobs.__resetConstellationJobsForTest();
  rm(path.join(DOMAINS, 'tiny'), { recursive: true }); await cache.removeLayoutCache('tiny'); __clearGraphMemoForTest();
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 landmarks');
{
  const r = await get('/constellation/landmarks');
  const ds = r.body && r.body.domains;
  ok(r.status === 200 && Array.isArray(ds) && ds.map((d) => d.domain).join(',') === 'ferment,ocean,shared-team', 'every domain, by name, mirrors included', r.text.slice(0, 200));
  const team = ds.find((d) => d.domain === 'shared-team');
  ok(team.mirror === true && ds.find((d) => d.domain === 'ocean').mirror === false, 'a shared-* mirror is marked mirror');
  ok(team.label === 'Team brain' && ds.find((d) => d.domain === 'ocean').label === 'ocean', 'labels from each domain\'s CLAUDE.md');
  ok(ds.every((d) => d.identitySlot === null || Number.isInteger(d.identitySlot)), 'identitySlot from the recorded identity');
  ok(ds.find((d) => d.domain === 'ocean').ready === true && team.ready === false, 'ready says whether a layout exists');
  ok(ds.find((d) => d.domain === 'ocean').count === (await cg.buildDomainGraph('ocean')).nodes.length, 'count = pages on the map');
  ok(ds.every((d) => [d.centre.x, d.centre.y, d.centre.z, d.radius].every(Number.isFinite) && d.radius > 0), 'a centre and a radius each');
  const R = ds.map((d) => Math.hypot(d.centre.x, d.centre.z));
  ok(R.every((x) => Math.abs(x - R[0]) < 0.01), 'on one ring');
  let overlap = false;
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const a = ds[i], c = ds[j];
    if (Math.hypot(a.centre.x - c.centre.x, a.centre.y - c.centre.y, a.centre.z - c.centre.z) < a.radius + c.radius) overlap = true;
  }
  ok(!overlap, 'no two clouds overlap');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 status and Connect');
{
  const st = await get('/constellation/status');
  const by = Object.fromEntries(st.body.domains.map((d) => [d.domain, d]));
  ok(by.ferment.state === 'ready' && by.ocean.state === 'stale' && by['shared-team'].state === 'queued', 'ready / stale / queued', JSON.stringify(st.body));
  ok(typeof by.ferment.key === 'string' && typeof by.ferment.updatedAt === 'string' && by['shared-team'].key === null, 'key and updatedAt when a layout exists');
  const q = (f, t) => get('/constellation/path?from=' + encodeURIComponent(f) + '&to=' + encodeURIComponent(t));
  let r = await q('nope', 'ocean:concepts/tidal-salt.md');
  ok(r.status === 400 && r.body.code === 'invalid-page-ref', 'a malformed ref: 400');
  r = await q('ocean:../x.md', 'ocean:concepts/tidal-salt.md');
  ok(r.status === 400, 'a traversal ref: 400');
  r = await q('mars:concepts/x.md', 'ocean:concepts/tidal-salt.md');
  ok(r.status === 400 && r.body.code === 'unknown-domain', 'an unknown domain: 400 unknown-domain');
  r = await q('ocean:concepts/not-a-page.md', 'ocean:concepts/tidal-salt.md');
  ok(r.status === 400 && r.body.code === 'unknown-page', 'a page not on the map: 400 unknown-page');
  r = await get('/constellation/path');
  ok(r.status === 400, 'no refs: 400');
  r = await q('ocean:concepts/late-page.md', 'ferment:concepts/tidal-salt.md');
  ok(r.status === 200 && r.body.found === true && r.body.hops === 2 && JSON.stringify(r.body.bridgeAt) === '[2]'
    && r.body.steps.map((s) => s.domain + ':' + s.path).join(' > ') === 'ocean:concepts/late-page.md > ocean:concepts/tidal-salt.md > ferment:concepts/tidal-salt.md',
    'a cross-domain path through the same-name page', r.text);
  ok(r.body.steps.every((s) => JSON.stringify(Object.keys(s).sort()) === '["domain","kind","path","title"]'), 'each step: domain, path, title, kind');
}

// ── the graph memo: a burst shares one read; a write is seen after it ──
{
  get.keepMemo = true;
  __clearGraphMemoForTest();
  const t0 = Date.now();
  await get('/constellation/landmarks');
  const first = Date.now() - t0;
  const t1 = Date.now();
  for (const d of ['ocean', 'ferment', 'shared-team']) await get('/constellation/' + d + '/layout');
  await get('/constellation/landmarks');
  const burst = Date.now() - t1;
  const lm0 = (await get('/constellation/landmarks')).body.domains.find((d) => d.domain === 'ferment').count;
  writeFileSync(path.join(DOMAINS, 'ferment', 'wiki', 'concepts', 'memo-probe.md'), '# Memo probe\n\n[[tidal-salt]]\n');
  const lm1 = (await get('/constellation/landmarks')).body.domains.find((d) => d.domain === 'ferment').count;
  ok(lm1 === lm0, 'within the memo window a burst re-reads nothing (the new page is not counted yet)', lm0 + ' / ' + lm1);
  await new Promise((r) => setTimeout(r, GRAPH_MEMO_MS + 100));
  const lm2 = (await get('/constellation/landmarks')).body.domains.find((d) => d.domain === 'ferment').count;
  ok(lm2 === lm0 + 1, '★ after the memo window the page written meanwhile is read (never kept longer)', lm0 + ' → ' + lm2);
  ok(GRAPH_MEMO_MS <= 5000, 'the memo is seconds, not minutes', GRAPH_MEMO_MS);
  console.log('    (first landmarks ' + first + ' ms; a burst of 3 layouts + landmarks after it ' + burst + ' ms)');
  get.keepMemo = false;
}

await new Promise((r) => server.close(r));
jobs.__resetConstellationJobsForTest();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

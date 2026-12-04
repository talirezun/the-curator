#!/usr/bin/env node
/**
 * v4.12.0 (C-7): the background Health scan — src/brain/health-background.js
 * and health-summary.js scanAndRecord.
 *
 *   §1 The idle gate: each busy signal ALONE blocks a scan (start-up grace, a
 *      mutating request in flight, one that ended < 60 s ago, a registered wiki
 *      write, an app update, a sync job, a running ingest, a compare-all run, the
 *      scan route reading that domain); with all quiet, a scan runs.
 *   §2 One domain per tick, oldest kept reading first; mirrors never scanned;
 *      a kept, fresh reading with choices is not re-scanned; ≥ 60 s after a scan.
 *   §3 Writes nothing but the kept summary: the domains folder is byte-identical
 *      before and after (every file, read back).
 *   §4 The log mark is taken BEFORE the scan: a mark that moves mid-scan is not
 *      recorded (and the route path refuses it the same way).
 *   §5 A scan that throws backs its domain off; the status reads as served.
 *   §6 Started only when wanted: CURATOR_NO_BG_HEALTH wins; tests stay quiet.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override; no network.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, appendFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'bg-health-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const bg = await import('../src/brain/health-background.js');
const hs = await import('../src/brain/health-summary.js');
const reg = await import('../src/brain/write-registry.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

function mkDomain(name, { readonly = false } = {}) {
  const w = path.join(DOMAINS, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(w, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), readonly ? '---\nreadonly: true\n---\n' : '# ' + name + '\n');
  writeFileSync(path.join(w, 'entities', 'a.md'), '---\ntype: entity\n---\n\n# A\n\n- [[b]]\n- [[nowhere]]\n');
  writeFileSync(path.join(w, 'concepts', 'b.md'), '---\ntype: concept\n---\n\n# B\n\n- [[a]]\n');
  writeFileSync(path.join(w, 'index.md'), '# Index\n\n- [[a]]\n- [[b]]\n');
  writeFileSync(path.join(w, 'log.md'), '# Log\n\n## [2026-11-01] ingest | seed\n');
}
function tree(dir) {
  const out = {};
  const walk = (d, pre) => { for (const n of readdirSync(d, { withFileTypes: true })) { const rel = pre ? pre + '/' + n.name : n.name; if (n.isDirectory()) walk(path.join(d, n.name), rel); else out[rel] = readFileSync(path.join(d, n.name), 'base64'); } };
  walk(dir, '');
  return out;
}

let clock = 1_000_000_000;
const quiet = {
  now: () => clock,
  hasActiveWrites: () => false, isUpdateInProgress: () => false, syncRunning: () => false,
  ingestRunning: async () => false, compareAllRunning: async () => false, aiJobRunning: async () => false, scanRouteInFlight: () => false,
  lull: () => ({ inFlight: 0, sinceMs: Infinity }),
};
function fresh(over = {}) {
  bg.__resetBackgroundForTest();
  bg.__setBackgroundSignalsForTest({ ...quiet, ...over });
  bg.__markStartedForTest(clock - bg.BG_STARTUP_GRACE_MS - 1);
}

mkDomain('alpha');
mkDomain('beta');
mkDomain('shared-team', { readonly: true });
mkDomain('mirror2', { readonly: true });

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the idle gate');
fresh();
ok(await bg.idleGate('alpha') === null, 'all quiet: the gate opens');
const blockers = {
  'a registered wiki write': { hasActiveWrites: () => true },
  'an app update': { isUpdateInProgress: () => true },
  'a sync job': { syncRunning: () => true },
  'a running ingest': { ingestRunning: async () => true },
  'a compare-all run': { compareAllRunning: async () => true },
  'an AI comparison anywhere (audit L10)': { aiJobRunning: async () => true },
  'the scan route on that domain': { scanRouteInFlight: (d) => d === 'alpha' },
  'a mutating request in flight': { lull: () => ({ inFlight: 1, sinceMs: 999999 }) },
  'a mutating request 59 s ago': { lull: () => ({ inFlight: 0, sinceMs: 59_000 }) },
};
for (const [label, over] of Object.entries(blockers)) {
  fresh(over);
  const g = await bg.idleGate('alpha');
  ok(g !== null, `blocked alone by ${label}`, g);
  const t = await bg.tick();
  ok(t.scanned === null, `… and the tick scans nothing (${label})`, JSON.stringify(t));
}
fresh({ lull: () => ({ inFlight: 0, sinceMs: 60_000 }) });
ok(await bg.idleGate('alpha') === null, 'a mutating request exactly 60 s ago: open');
bg.__resetBackgroundForTest(); bg.__setBackgroundSignalsForTest(quiet); bg.__markStartedForTest(clock - 119_000);
ok(await bg.idleGate('alpha') === 'starting', 'up < 120 s: starting');
// The real registry, not a stub: a registered write blocks.
bg.__resetBackgroundForTest(); bg.__setBackgroundSignalsForTest({ ...quiet, hasActiveWrites: () => reg.hasActiveWrites() }); bg.__markStartedForTest(clock - 200_000);
const release = reg.registerWrite('alpha', 'ingest');
ok(await bg.idleGate('alpha') === 'busy', 'the real write registry blocks');
release();
ok(await bg.idleGate('alpha') === null, '… and opens once released');
// The real AI-job registry (audit L10): a short semantic scan in ANOTHER domain blocks.
{
  const dj = await import('../src/brain/duplicate-job.js');
  bg.__resetBackgroundForTest(); bg.__markStartedForTest(clock - 200_000);
  bg.__setBackgroundSignalsForTest({ ...quiet, aiJobRunning: async () => dj.anyAiComparisonRunning() });
  const rel = dj.beginManualScan('beta');
  ok(await bg.idleGate('alpha') === 'busy', 'the real AI-job registry: a semantic scan in beta blocks alpha');
  rel();
  ok(await bg.idleGate('alpha') === null, '… and opens once it ends');
}
// The real lull counter.
bg.__resetBackgroundForTest(); bg.__setBackgroundSignalsForTest({ ...quiet, lull: (n) => bg.mutationLull(n) }); bg.__markStartedForTest(clock - 200_000);
bg.noteMutatingRequestStart(clock);
ok(await bg.idleGate('alpha') === 'recent-activity', 'the real counter: a request in flight blocks');
bg.noteMutatingRequestEnd(clock);
ok(await bg.idleGate('alpha') === 'recent-activity', '… just ended blocks');
clock += 60_000;
ok(await bg.idleGate('alpha') === null, '… 60 s later opens');

// ── §2 + §3 ──────────────────────────────────────────────────────────────
section('§2 one domain per tick; §3 nothing written but the kept summary');
fresh();
const before = tree(DOMAINS);
const cands = await bg.backgroundCandidates();
ok(JSON.stringify(cands) === '["alpha","beta"]', 'candidates: never-scanned, mirrors left out', JSON.stringify(cands));
const t1 = await bg.tick();
ok(t1.scanned === 'alpha' && t1.recorded === true, 'tick 1 scans ONE domain (alpha)', JSON.stringify(t1));
const kept1 = await hs.readHealthSummaries(['alpha', 'beta']);
ok(kept1.alpha && !kept1.beta, 'only alpha kept after tick 1');
const t1b = await bg.tick();
ok(t1b.scanned === null, 'a tick within 60 s of a scan scans nothing', JSON.stringify(t1b));
clock += bg.BG_AFTER_SCAN_MS;
const t2 = await bg.tick();
ok(t2.scanned === 'beta', 'tick 2 scans beta', JSON.stringify(t2));
clock += bg.BG_AFTER_SCAN_MS;
const t3 = await bg.tick();
ok(t3.scanned === null && t3.why === 'nothing', 'fresh readings with choices: nothing left', JSON.stringify(t3));
const kept = await hs.readHealthSummaries(['alpha', 'beta', 'shared-team', 'mirror2']);
ok(!kept['shared-team'] && !kept.mirror2, 'mirrors never scanned');
ok(JSON.stringify(tree(DOMAINS)) === JSON.stringify(before), 'the domains folder is byte-identical (every file read back)');
// Oldest first: alpha's log moves → stale → it comes back.
appendFileSync(path.join(DOMAINS, 'beta', 'wiki', 'log.md'), '\n## [2026-11-02] ingest | more\n');
clock += bg.BG_AFTER_SCAN_MS;
ok(JSON.stringify(await bg.backgroundCandidates()) === '["beta"]', 'a stale kept reading is a candidate again');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 the log mark is taken before the scan');
hs.__setScanForTest(async (domain, opts) => {
  appendFileSync(path.join(DOMAINS, domain, 'wiki', 'log.md'), '\n## [2026-11-03] ingest | during the scan\n');
  hs.__setScanForTest(null);
  const { scanWiki } = await import('../src/brain/health.js');
  return scanWiki(domain, { noCache: true });
});
const keptBefore = (await hs.readHealthSummaries(['beta'])).beta;
const r = await hs.scanAndRecord('beta', { source: 'background' });
ok(r.recorded === false && r.reason === 'mark-moved', 'a mark that moved mid-scan is not recorded', JSON.stringify({ recorded: r.recorded, reason: r.reason }));
const keptAfter = (await hs.readHealthSummaries(['beta'])).beta;
ok(keptAfter.scannedAt === keptBefore.scannedAt && keptAfter.stale === true, '… the older reading stays, still stale');
const r2 = await hs.scanAndRecord('beta', { source: 'route' });
ok(r2.recorded === true, 'the next quiet scan records', JSON.stringify(r2.reason));
ok((await hs.readHealthSummaries(['beta'])).beta.stale === false, '… and reads fresh');
ok(!hs.isScanInFlight('beta'), 'the route scan is no longer in flight after it returns');

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 a throwing scan backs off; status');
appendFileSync(path.join(DOMAINS, 'alpha', 'wiki', 'log.md'), '\n## [2026-11-04] x\n');
fresh();
hs.__setScanForTest(async () => { throw new Error('boom'); });
const tx = await bg.tick();
hs.__setScanForTest(null);
ok(tx.scanned === 'alpha' && tx.error === true, 'the failing scan is reported', JSON.stringify(tx));
clock += bg.BG_AFTER_SCAN_MS;
ok(!(await bg.backgroundCandidates()).includes('alpha'), 'alpha is backed off for an hour');
clock += bg.BG_BACKOFF_MS;
ok((await bg.backgroundCandidates()).includes('alpha'), '… and returns after it');
// Audit L10: a scan that is NOT recorded backs off too (never every tick).
appendFileSync(path.join(DOMAINS, 'beta', 'wiki', 'log.md'), '\n## [2026-11-05] y\n');
fresh();
hs.__setScanForTest(async (domain) => {
  appendFileSync(path.join(DOMAINS, domain, 'wiki', 'log.md'), '\n## [2026-11-06] during\n');
  hs.__setScanForTest(null);
  const { scanWiki } = await import('../src/brain/health.js');
  return scanWiki(domain, { noCache: true });
});
const tn = await bg.tick();
hs.__setScanForTest(null);
ok(tn.recorded === false, 'a not-recorded scan is reported', JSON.stringify(tn));
clock += bg.BG_AFTER_SCAN_MS;
ok(!(await bg.backgroundCandidates()).includes(tn.scanned), '… and its domain is backed off', JSON.stringify({ tn, c: await bg.backgroundCandidates() }));
const st = bg.backgroundStatus();
ok('running' in st && 'waiting' in st && 'lastAt' in st && 'paused' in st, 'status shape');

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 started only when wanted');
ok(bg.healthBackgroundWanted({ CURATOR_NO_BG_HEALTH: '1', CURATOR_BG_HEALTH: '1' }) === false, 'NO_BG wins');
ok(bg.healthBackgroundWanted({ CURATOR_TEST_USER_DATA_DIR: '/x' }) === false, 'an isolated test run stays quiet');
ok(bg.healthBackgroundWanted({ CURATOR_TEST_USER_DATA_DIR: '/x', CURATOR_BG_HEALTH: '1' }) === true, 'CURATOR_BG_HEALTH=1 asks for it');
ok(bg.healthBackgroundWanted({}) === true, 'production: on');
bg.__resetBackgroundForTest();

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-health-background: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

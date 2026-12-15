#!/usr/bin/env node
/**
 * v4.14.1 — Agents' brain backend finish list (audit AUDIT-AGENTS-BRAIN):
 *   M2  `seen` holds only documents DELIVERED whole, plus the caller's unchanged entries
 *   M5  needs-summary: background, kept, ≤ 1 run per 5 min, never blocks, a failed check keeps the last answer
 *   M6  "in use" per PROJECT (sessionTouchesProject, projectUseOf), not per computer
 *   m1  physical computers (one disk = one computer) for the Every-save totals
 *   m7  `project.md` / `project.json` are reserved scope names; a cut brief says so, with both sizes
 * Isolated: temp user-data + domains override.
 */
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'agents-back-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const IU = await import('../src/brain/in-use.js');
const NS = await import('../src/brain/needs-summary.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);
const mk = (d) => { mkdirSync(path.join(DOM, d, 'wiki'), { recursive: true }); writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`); };


// The store trusts a handoff's `Foundations read` only when it is stamped Curator 4.14.1 or later (audit R1).
// The working tree is still stamped 4.14.0, so a test that wants "a handoff saved by the fixed release" says so.
const walkFiles = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(path.join(d, e.name)) : [path.join(d, e.name)]));
function stampHandoffs(dom, ver) {
  for (const f of walkFiles(path.join(DOM, dom, 'state')).filter((x) => /current\.md$/.test(x))) {
    const t = readFileSync(f, 'utf8');
    const out = ver === null ? t.replace(/ · Curator: \d+\.\d+\.\d+/, '') : /Curator: \d/.test(t) ? t.replace(/Curator: \d+\.\d+\.\d+/, 'Curator: ' + ver) : t.replace(/(_Machine:[^\n]*?)_\n/, '$1 · Curator: ' + ver + '_\n');
    writeFileSync(f, out);
  }
}

// ── M2 ───────────────────────────────────────────────────────────────────
section('M2 seen = delivered documents only');
mk('work');
for (const n of ['a-arch', 'b-decisions', 'c-runbook']) {
  const r = await WS.saveFoundation('work', 'work', { slug: n + '.md', text: `# ${n}\n\n` + (n + ' lorem ipsum dolor\n').repeat(3200) });
  if (!r.ok) ok(false, 'fixture ' + n, JSON.stringify(r));
}
const s1 = await WS.getProjectContext('work', 'work', {});
const sent1 = s1.foundations.documents.map((d) => d.slug);
ok(sent1.length === 1 && s1.foundations.budget.omitted.length === 2, 'fixture: one document sent, two omitted for the budget', JSON.stringify({ sent1, om: s1.foundations.budget.omitted }));
ok(JSON.stringify(Object.keys(s1.seen)) === JSON.stringify(sent1), '★ `seen` holds ONLY the delivered document, never an omitted one', JSON.stringify(Object.keys(s1.seen)));
const sv = await WS.saveWorkingState('work', { headline: 's1', nowState: 'x'.repeat(200), harness: 'claude-code', foundationsRead: s1.seen });
ok(sv.ok, 'save with foundations_read');
stampHandoffs('work', '4.14.1');
const s2 = await WS.getProjectContext('work', 'work', {});
const sent2 = s2.foundations.documents.map((d) => d.slug);
ok(sent2.length >= 1 && !sent2.includes(sent1[0]), '★ the next session still receives an omitted document (and not the one it already read)', JSON.stringify(sent2));
ok(s2.seen[sent1[0]] === s1.seen[sent1[0]] && sent2.every((x) => s2.seen[x]), '…and `seen` carries the unchanged entry over plus what was newly delivered', JSON.stringify(Object.keys(s2.seen)));
const s3 = await WS.getProjectContext('work', 'work', { include: 'index' });
ok(Object.keys(s3.seen).length === Object.keys(s2.seen).length ? true : Object.keys(s3.seen).every((k) => s2.seen[k]), 'include=index delivers nothing new: seen is only carried entries');
const s4 = await WS.getProjectContext('work', 'work', { include: 'index', seenHashes: {} });
ok(Object.keys(s4.seen).length === 0, 'include=index with nothing seen: `seen` is empty (a listed document is not a read one)');

{
  const cutCtx = await WS.getProjectContext('work', 'work', { include: 'all', maxBytes: 2048, seenHashes: {} });
  const d0 = cutCtx.foundations.documents[0];
  ok(d0 && d0.truncated === true && !(d0.slug in cutCtx.seen), '★ a document CUT at the budget was not read whole, so it is not in `seen`', JSON.stringify({ t: d0 && d0.truncated, seen: Object.keys(cutCtx.seen) }));
}

// ── F1: a read-first project across three sessions ───────────────────────
section('F1 read-first + when-needed: nothing is "changed" when nothing changed');
mk('rf');
for (const n of ['a-arch', 'b-decisions', 'c-runbook']) {
  const r = await WS.saveFoundation('rf', 'rf', { slug: n + '.md', text: `# ${n}\n\nsmall body ${n}\n` });
  if (!r.ok) ok(false, 'fixture rf ' + n, JSON.stringify(r));
}
ok((await WS.setFoundationReadFirst('rf', 'rf', 'a-arch.md', true)).ok, 'fixture: one document is read first');
const RFT = await import('../mcp/tools/working-state.js');
const RFS = await import('../mcp/storage/local.js');
for (let i = 1; i <= 3; i++) {
  const c = await WS.getProjectContext('rf', 'rf', {});
  const f = c.foundations;
  if (i > 1) {
    ok(f.changedCount === 0 && f.index.every((r) => r.changedSinceSeen === false), `★ session ${i}: no document is reported changed (nothing changed)`, JSON.stringify({ n: f.changedCount, rows: f.index.filter((r) => r.changedSinceSeen).map((r) => r.slug) }));
    const out = await RFT.getProjectContextHandler({ project: 'rf', domain: 'rf' }, RFS.default || RFS);
    ok(/ 0 changed since/.test(out.report), `session ${i}: the report says 0 changed`, String(out.report).match(/\d+ changed since[^.]*/));
  }
  await WS.saveWorkingState('rf', { headline: 's' + i, nowState: 'x'.repeat(200), harness: 'claude-code', foundationsRead: c.seen });
  stampHandoffs('rf', '4.14.1');
}
{
  // CONTROL: a document the caller DID hold, now with another hash, is the one that is changed.
  const held = await WS.getProjectContext('rf', 'rf', { include: 'all', seenHashes: {} });
  await WS.saveFoundation('rf', 'rf', { slug: 'b-decisions.md', text: '# b-decisions\n\nNEW wording\n' });
  const after = await WS.getProjectContext('rf', 'rf', { seenHashes: held.seen });
  const changedRows = after.foundations.index.filter((r) => r.changedSinceSeen).map((r) => r.slug);
  ok(after.foundations.changedCount === 1 && changedRows.length === 1 && /b-decisions/.test(changedRows[0]), 'CONTROL: a held document whose text changed IS reported changed', JSON.stringify({ n: after.foundations.changedCount, changedRows }));
}

// ── F4: heal a handoff written before the fix ────────────────────────────
section('F4 a pre-upgrade handoff is trusted only for read-first documents');
mk('old');
for (const n of ['a-arch', 'b-decisions']) await WS.saveFoundation('old', 'old', { slug: n + '.md', text: `# ${n}\n\nbody ${n}\n` });
await WS.setFoundationReadFirst('old', 'old', 'a-arch.md', true);
{
  const cur = await WS.getProjectContext('old', 'old', { include: 'all', seenHashes: {} });
  const everyListed = Object.fromEntries(cur.foundations.index.map((r) => [r.slug, r.sha256]));
  await WS.saveWorkingState('old', { headline: 'new save', nowState: 'x'.repeat(200), harness: 'claude-code', foundationsRead: everyListed });
  const fresh = await WS.getProjectContext('old', 'old', { include: 'changed' });
  stampHandoffs('old', '4.14.1');
  const fresh2 = await WS.getProjectContext('old', 'old', { include: 'changed' });
  ok(fresh2.foundations.seenSource === 'handoff' && Object.keys(fresh2.seen).length === 2, 'a handoff stamped 4.14.1 is trusted as it is (both entries carried)', JSON.stringify(Object.keys(fresh2.seen)));
  // R1: the heal keys on the VERSION stamp, not the clock. A handoff stamped 4.14.0 heals even when saved today
  // (after the old date cutoff); 4.14.1 is trusted; no stamp heals; an unreadable stamp heals.
  stampHandoffs('old', '4.14.0');
  const o140 = await WS.getProjectContext('old', 'old', { include: 'changed' });
  ok(o140.foundations.seenSource === 'handoff' && JSON.stringify(Object.keys(o140.seen)) === JSON.stringify(['a-arch.md']), '★ a handoff stamped 4.14.0 (saved today) keeps only the read-first entry', JSON.stringify(Object.keys(o140.seen)));
  stampHandoffs('old', '4.14.1');
  const o141 = await WS.getProjectContext('old', 'old', { include: 'changed' });
  ok(Object.keys(o141.seen).length === 2, 'a handoff stamped 4.14.1 is trusted as it is', JSON.stringify(Object.keys(o141.seen)));
  stampHandoffs('old', '4.15.0');
  ok(Object.keys((await WS.getProjectContext('old', 'old', { include: 'changed' })).seen).length === 2, 'a later version is trusted (4.15.0)');
  stampHandoffs('old', null);
  const oNone = await WS.getProjectContext('old', 'old', { include: 'changed' });
  ok(JSON.stringify(Object.keys(oNone.seen)) === JSON.stringify(['a-arch.md']), '★ a handoff with no stamp heals', JSON.stringify(Object.keys(oNone.seen)));
  ok(WS.versionAtLeast('4.14.1', '4.14.1') && WS.versionAtLeast('4.100.0', '4.14.1') && !WS.versionAtLeast('4.9.9', '4.14.1') && !WS.versionAtLeast('garbage', '4.14.1') && !WS.versionAtLeast(null, '4.14.1'), 'versionAtLeast compares numerically and fails closed');
}

// ── m7 ───────────────────────────────────────────────────────────────────
section('m7 reserved scope names; a cut brief says so');
for (const sc of ['project.md', 'project.json', 'Project.MD']) {
  const r = await WS.saveWorkingState('work', { headline: 'x', nowState: 'y', harness: 'claude-code', scope: sc });
  ok(r.ok === false && r.reason === 'reserved-scope' && /reserved/.test(r.message) && !/EISDIR|ENOTDIR/.test(r.message), `scope "${sc}" is refused plainly`, JSON.stringify(r));
}
ok(!existsSync(path.join(DOM, 'work', 'state', 'project.md')), 'no directory named project.md is created');
{
  const big = '# brief\n\n' + 'word '.repeat(20000);
  const r = await WS.saveProjectBriefText('work', 'work', big, { replace: true });
  ok(r.ok && r.truncated === true && Math.abs(r.sentBytes - Buffer.byteLength(big, 'utf8')) <= 2 && r.bytes < r.sentBytes, 'store: a cut brief reports truncated + sentBytes', JSON.stringify({ ok: r.ok, t: r.truncated, sb: r.sentBytes, b: r.bytes, reason: r.reason }));
  const T = await import('../mcp/tools/working-state.js');
  const storage = await import('../mcp/storage/local.js');
  const out = await T.saveProjectBriefHandler({ project: 'work', domain: 'work', text: big, replace: true, harness: 'claude-code' }, storage.default || storage);
  ok(out.ok === true && /WARNING: the brief was CUT/.test(out.report) && /you sent 1000\d\d bytes and the store kept \d+/.test(out.report) && out.report.includes(String(out.bytes)),
    '★ the MCP report says the brief was cut, with both sizes', String(out.report || JSON.stringify(out)).slice(0, 300));
  const small = await T.saveProjectBriefHandler({ project: 'work', domain: 'work', text: '# short brief\n', replace: true, harness: 'claude-code' }, storage.default || storage);
  ok(small.ok === true && !/WARNING/.test(small.report), 'a brief that fits has no warning');
}

// ── M6 ───────────────────────────────────────────────────────────────────
section('M6 in use per project');
const NOW = Date.parse('2026-12-10T12:00:00Z');
const sA = { sid: 'a', client: 'codex', app: null, firstAt: NOW - 90e3, lastAt: NOW - 30e3, projects: ['proj-b'], lastProject: 'proj-b', saveAts: [] };
const sB = { sid: 'b', client: 'claude-code', app: null, firstAt: NOW - 3 * 3600e3, lastAt: NOW - 2 * 3600e3, projects: ['proj-a'], lastProject: 'proj-a', saveAts: [] };
const common = { now: NOW, sessions: [sA, sB], savesHere: [], savesHereAnyProject: [], addedTools: [], openBridges: [] };
const codexA = IU.inUseOf({ ...common, harnessId: 'codex', project: 'proj-a' });
const codexB = IU.inUseOf({ ...common, harnessId: 'codex', project: 'proj-b' });
ok(codexA.inUse === false && codexA.lastUsedAt === null, '★ a Codex call on project B does not make Codex used on project A', JSON.stringify(codexA));
ok(codexB.inUseNow === true && codexB.lastUsedAt === new Date(NOW - 30e3).toISOString(), '…and is in use now on B');
ok(IU.inUseOf({ ...common, harnessId: 'codex', project: null }).inUseNow === true, 'with no project asked for, the computer-wide reading is unchanged');
ok(IU.inUseOf({ ...common, harnessId: 'codex', project: { domain: 'd', project: 'PROJ-B' } }).inUseNow === true, 'an object project and a different case match');
const pu = IU.projectUseOf([sA, sB], { now: NOW, harnessOf: (s) => (s.client === 'codex' ? 'codex' : 'claude-code') });
ok(pu.get('proj-b').inUseNow === true && pu.get('proj-a').inUseNow === false && pu.get('proj-a').lastUsedAt === new Date(NOW - 2 * 3600e3).toISOString(), '★ projectUseOf: per project inUseNow and lastUsedAt', JSON.stringify([...pu]));
ok(pu.get('proj-b').harnesses[0].id === 'codex', 'projectUseOf names the harness');
const sess = IU.sessionsFromUsage([
  { ts: new Date(NOW - 3600e3).toISOString(), tool: 'get_project_context', sid: 'p', project: 'old-project' },
  { ts: new Date(NOW - 60e3).toISOString(), tool: 'get_project_context', sid: 'p', project: 'new-project' }]);
ok(sess[0].lastProject === 'new-project', 'a session remembers the project it named LAST (presence no longer reads the first)', JSON.stringify(sess[0]));

{
  // Audit F6: the project check counts a session only on the project it named.
  const SR = await import('../src/routes/setup.js');
  const sCodex = { sid: 'c', client: 'codex', app: null, firstAt: NOW - 90e3, lastAt: NOW - 30e3, projects: ['proj-b'], lastProject: 'proj-b', saveAts: [] };
  const facts = { sessions: [sCodex], open: [{ harnessId: 'cursor' }], connected: [] };
  const onA = SR.harnessesUsedHere(facts, 'proj-a', NOW);
  const onB = SR.harnessesUsedHere(facts, 'proj-b', NOW);
  ok(!onA.has('codex') && onB.has('codex'), '★ a harness used on project B does not join project A’s check (and does join B’s)', JSON.stringify([[...onA], [...onB]]));
  ok(onA.has('cursor') && onB.has('cursor'), 'an open connection still counts on every project');
}

// ── M5 ───────────────────────────────────────────────────────────────────
section('M5 needs-summary: background, kept, ≤ 1 run per 5 min');
{
  let t = 1_000_000;
  let calls = 0;
  let fail1 = false;
  let release;
  const gate = new Promise((r) => { release = r; });
  const ns = NS.createNeedsSummary({
    now: () => t,
    listProjects: async () => [{ domain: 'd', project: 'p1', lastWriteAt: '2026-12-02' }, { domain: 'd', project: 'p2', lastWriteAt: '2026-12-09' }],
    compute: async (d, p) => { calls++; await gate; if (fail1 && p === 'p1') return null; return p === 'p1' ? [{ key: 'k', title: 'Codex · Instructions old' }] : []; },
  });
  const first = ns.read();
  ok(first.ok && first.computing === true && first.projects.length === 0, '★ the first answer does not wait for the check (computing, nothing kept yet)');
  release();
  await ns.whenIdle();
  const second = ns.read();
  ok(second.projects.length === 2 && second.computing === false && second.projects.find((x) => x.slug === 'p1').needs.length === 1 && second.projects[0].checkedAt, 'then the kept needs are served', JSON.stringify(second));
  const before = calls;
  t += 60_000; ns.read(); await ns.whenIdle();
  ok(calls === before, '★ no second run inside 5 minutes');
  t += 5 * 60_000; fail1 = true; ns.read(); await ns.whenIdle();
  ok(calls === before + 2, 'after 5 minutes it runs again');
  ok(ns.read().projects.find((x) => x.slug === 'p1').needs.length === 1, 'a check that failed keeps the last answer (never an empty one)');
}

section('M5 the real compute + the route');
{
  const setup = await import('../src/routes/setup.js');
  setup.__setSetupHomeOverride(process.env.HOME);
  const needs = await setup.projectNeedsFor('work', 'work');
  ok(Array.isArray(needs) && needs.every((n) => typeof n.key === 'string' && typeof n.title === 'string' && n.key.startsWith('agents:work/work:')), '★ projectNeedsFor answers a list of needs with Home\'s keys, without a visit to the project page', JSON.stringify(needs));
  const express = (await import('express')).default;
  const mem = await import('../src/routes/memory.js');
  const app = express();
  app.use('/api/memory', mem.default);
  const server = await new Promise((r) => { const s2 = app.listen(0, '127.0.0.1', () => r(s2)); });
  const url = `http://127.0.0.1:${server.address().port}/api/memory/projects/needs-summary`;
  const r1 = await fetch(url).then((r) => r.json());
  ok(r1.ok === true && Array.isArray(r1.projects) && 'computing' in r1, 'GET /projects/needs-summary answers at once (not read as a project called "projects")', JSON.stringify(r1).slice(0, 200));
  for (let i = 0; i < 100; i++) { const r2 = await fetch(url).then((r) => r.json()); if (!r2.computing) { r1.projects = r2.projects; break; } await new Promise((r) => setTimeout(r, 100)); }
  ok(r1.projects.some((p) => p.domain === 'work' && p.slug === 'work' && Array.isArray(p.needs) && p.checkedAt), 'a later read carries the project with its needs and checkedAt', JSON.stringify(r1.projects).slice(0, 300));
  server.close();
}

// ── m1 ───────────────────────────────────────────────────────────────────
section('m1 physical computers');
{
  const { physicalComputerCount } = await import('../src/routes/computers.js');
  const dir = path.join(DOM, '.curator', 'computers');
  mkdirSync(dir, { recursive: true });
  const file = (id, siblings) => writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ v: 1, name: 'Mac mini', nameSource: 'default', platform: 'darwin', siblings, updatedAt: '2026-12-01T00:00:00.000Z' }));
  file('aaaa11', ['bbbb22']);
  file('bbbb22', ['aaaa11']);
  const n = await physicalComputerCount(['mac-mini-aaaa11', 'mac-mini-bbbb22']);
  ok(n === 1, '★ two install ids of one disk (both files declare it) are ONE computer', n);
  ok(await physicalComputerCount(['mac-mini-aaaa11', 'other-pc-cccc33']) === 2, 'a different computer is another', await physicalComputerCount(['mac-mini-aaaa11', 'other-pc-cccc33']));
  ok(await physicalComputerCount([]) === 0, 'no machines → 0');
}

console.log(`\ntest-agents-brain-backend: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

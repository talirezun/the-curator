#!/usr/bin/env node
/**
 * test-needs-summary-shared.js — OFFLINE. v4.17.0 package B, contract §3.3
 * "Needs summary": ONE instance (`sharedNeedsSummary()`) read by
 * /api/memory/projects/needs-summary AND Setup's overview; order = in use
 * here first, then newest save; cap = max(12, in use); `refresh(domain,
 * project)` re-checks one project now (the folder PUT calls it); the answer's
 * shape is unchanged plus `inUse`.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'needs-shared-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(path.join(DOM, 'work', 'wiki'), { recursive: true });
writeFileSync(path.join(DOM, 'work', 'CLAUDE.md'), '# work\n');
writeFileSync(path.join(DOM, 'work', 'wiki', 'index.md'), '# Index\n');

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const NS = await import('../src/brain/needs-summary.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const MEM = await import('../src/routes/memory.js');
const SETUP = await import('../src/routes/setup.js');
const WS = await import('../src/brain/working-state.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

section('§1 — the order and the cap (pure + one run)');
{
  const rows = Array.from({ length: 20 }, (_, i) => ({ domain: 'd', project: 'p' + String(i).padStart(2, '0'), lastWriteAt: new Date(Date.UTC(2026, 11, 1 + i)).toISOString() }));
  // the three OLDEST saves are the ones in use here
  const inUse = new Set(['d/p00', 'd/p01', 'd/p02']);
  const ord = NS.orderForRun(rows, inUse).map((r) => r.project);
  ok(ord.slice(0, 3).join() === 'p02,p01,p00' && ord[3] === 'p19', '★ in use here first (newest save among them first), then newest save', ord.slice(0, 5));
  // v4.22.0 (B2 F2): p-old arrived last (a Backup), p-new was SAVED last.
  const two = [{ domain: 'd', project: 'p-old', writtenAt: '2026-12-01T10:00:00.000Z', lastWriteAt: '2026-12-20T10:00:00.000Z' }, { domain: 'd', project: 'p-new', writtenAt: '2026-12-10T10:00:00.000Z', lastWriteAt: '2026-12-10T10:00:00.000Z' }];
  ok(NS.orderForRun(two, new Set()).map((r) => r.project).join() === 'p-new,p-old', '★ newest SAVE first, never the file that arrived last');
  { const n2 = NS.createNeedsSummary({ listProjects: async () => two, compute: async () => [] }); n2.read(); await n2.whenIdle();
    ok(n2.peek().projects.find((e) => e.slug === 'p-old').savedAt === two[0].writtenAt && !('savedAt' in n2.read().projects[0]), 'the widget’s reading carries the save’s own time; the route’s answer is unchanged', n2.peek().projects); }
  ok(NS.capFor(3) === 12 && NS.capFor(15) === 15 && NS.capFor(0) === 12, 'cap = max(12, in use)');
  const checked = [];
  const ns = NS.createNeedsSummary({
    listProjects: async () => rows,
    compute: async (d, p) => { checked.push(p); return []; },
    inUseOf: async (list) => new Map(list.map((r) => [`${r.domain}/${r.project}`, inUse.has(`${r.domain}/${r.project}`)])),
  });
  ns.read(); await ns.whenIdle();
  ok(checked.length === 12 && ['p00', 'p01', 'p02'].every((p) => checked.includes(p)), '★ a run of 20 with 3 in use (the oldest saves) checks 12 — every in-use one included', checked);
  const ans = ns.read();
  ok(ans.projects.every((e) => typeof e.inUse === 'boolean') && ans.projects.filter((e) => e.inUse).length === 3 && ans.projects.every((e) => !('refreshedAt' in e)), 'each entry says inUse (true for the 3), and nothing internal leaks', ans.projects.slice(0, 2));
  const many = new Set(rows.slice(0, 15).map((r) => `d/${r.project}`));
  const c2 = [];
  const ns2 = NS.createNeedsSummary({ listProjects: async () => rows, compute: async (d, p) => { c2.push(p); return []; }, inUseOf: async (list) => new Map(list.map((r) => [`d/${r.project}`, many.has(`d/${r.project}`)])) });
  ns2.read(); await ns2.whenIdle();
  ok(c2.length === 15, '★ 15 in use → 15 checked (the cap grows with what is in use)', c2.length);
}

section('§2 — refresh(domain, project)');
{
  let answer = [{ needId: 'folder', title: 'folder' }];
  const ns = NS.createNeedsSummary({ listProjects: async () => [{ domain: 'd', project: 'p' }], compute: async () => answer, inUseOf: async () => new Map([['d/p', true]]) });
  ns.read(); await ns.whenIdle();
  ok(ns.entryOf('d', 'p').needs.length === 1, 'the kept answer has the folder need');
  answer = [];
  const e = await ns.refresh('d', 'p');
  ok(e && e.needs.length === 0 && ns.read().projects[0].needs.length === 0 && ns.read().projects[0].inUse === true, '★ refresh re-checks the one project now; the next read shows it (no 5-minute wait)', ns.read());
  const nf = NS.createNeedsSummary({ listProjects: async () => [], compute: async () => null });
  ok((await nf.refresh('d', 'p')) === null, 'a check that cannot run → null, nothing kept');
}

section('§2b — v4.22.0: a press waits for its check: "Checking…", never the state from before');
{
  let free = null; let needs = [{ title: 'old' }];
  const ns = NS.createNeedsSummary({ listProjects: async () => [{ domain: "d", project: "p" }], compute: async () => { if (free) await free.p; return needs; }, minIntervalMs: 0 });
  await ns.refresh('d', 'p');
  free = {}; free.p = new Promise((r) => { free.go = r; }); needs = [];
  const other = ns.refresh('d', 'p');   // the app's own re-check, no press
  ok(ns.peek().projects[0].needs.length === 1 && ns.peek().projects[0].checking === undefined, 'the app’s own re-check keeps the answer on screen');
  const a = ns.refresh('d', 'p', { press: true });
  const e = ns.peek(); const one = ns.entryOf('d', 'p');
  ok(e.computing === true && e.projects[0].checking === true && e.projects[0].needs === null && one.checking === true && one.needs === null, 'while a press waits: checking, and no old need', e.projects[0]);
  const { agentsSection } = await import('../src/routes/setup-overview.js');
  const it = agentsSection([{ domain: 'd', project: 'p', inUse: true, savedAnywhere: true, folderSet: true, entry: e.projects[0] }], { computing: e.computing }).items[0];
  ok(it.state === 'checking' && it.checking === true && it.summary.simple === 'Checking…', 'Setup’s row says Checking…', it);
  const { leftModel } = await import('../src/public/next/views/setup/left.js');
  const line = leftModel({ ok: true, v: 2, sections: [{ id: 'agents-brain', title: 'x', items: [it] }] }, {}).projects[0];
  ok(line.word === 'Checking…' && line.counted !== true, 'and so does its line on screen, in no number', line);
  free.go(); await a; await other;
  ok(ns.peek().projects[0].needs.length === 0 && ns.peek().projects[0].checking === undefined && ns.peek().computing === false, 'then the new answer', ns.peek().projects[0]);
}

section('§3 — ONE instance for Home and Setup, over the real routes');
{
  must(await WS.createProject('work', 'site'), 'create site');
  must(await WS.saveWorkingState('work', { project: 'site', headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' }), 'save site');
  let computes = 0;
  let needs = [{ needId: 'folder', key: 'agents:work/site:0', title: 'This project’s folder is not set on Mac mini.', tool: null, reason: null }];
  NS.__setSharedNeedsSummaryDeps({ compute: async () => { computes++; return needs; }, inUseOf: async (list) => new Map(list.map((r) => [`${r.domain}/${r.project}`, r.project === 'site'])) });
  ok(NS.sharedNeedsSummary() === NS.sharedNeedsSummary(), 'sharedNeedsSummary() is ONE object');
  R.__setSetupDeps({ usage: { used: {}, started: {} }, sessions: [], machineRows: [], computer: { name: 'Mac mini', named: true }, backup: { configured: false }, snoozes: [], projectUse: { 'work/site': true, 'work/work': false } });
  const app = express();
  app.use(express.json());
  app.use('/api/memory', MEM.default);
  app.use('/api/setup', SETUP.default);
  app.use('/api/setup/connect', OV.default);
  app.use('/api/setup/connect', R.default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const first = await (await fetch(base + '/api/memory/projects/needs-summary')).json();
    ok(first.ok === true && 'computing' in first && Array.isArray(first.projects), 'Home\'s route answers at once (shape unchanged)');
    await NS.sharedNeedsSummary().whenIdle();
    const home = await (await fetch(base + '/api/memory/projects/needs-summary')).json();
    const he = home.projects.find((e) => e.slug === 'site');
    ok(he && he.domain === 'work' && he.needs.length === 1 && he.inUse === true && typeof he.checkedAt === 'string', '★ Home reads the kept entry (+ inUse)', home.projects);
    const n0 = computes;
    const ov = await (await fetch(base + '/api/setup/connect/overview')).json();
    const it = ov.sections.find((s) => s.id === 'agents-brain').items.find((i) => i.id === 'project:work/site');
    ok(it && it.mark.kind === 'needs' && it.mark.count === 1 && computes === n0, '★ Setup reads the SAME kept entry (no second check ran)', { it, computes, n0 });
    // the folder PUT refreshes the one instance at once
    needs = [];
    const repo = path.join(TMP, 'repo-site');
    mkdirSync(repo);
    const put = await fetch(base + '/api/setup/projects/work/site/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repo }) });
    ok(put.status === 200, 'PUT the folder', put.status);
    const after = await (await fetch(base + '/api/memory/projects/needs-summary')).json();
    ok(after.projects.find((e) => e.slug === 'site').needs.length === 0, '★ after the folder PUT, Home\'s next read already has the new answer (refresh)', after.projects);
    const ov2 = await (await fetch(base + '/api/setup/connect/overview')).json();
    const it2 = ov2.sections.find((s) => s.id === 'agents-brain').items.find((i) => i.id === 'project:work/site');
    ok(it2 && it2.mark.kind === 'ready', '…and so does Setup', it2 && it2.mark);
  } finally {
    server.close();
    R.__setSetupDeps(null);
    NS.__setSharedNeedsSummaryDeps(null);
  }
}

function must(r, what) { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; }

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${fail ? '✗' : '✓'} test-needs-summary-shared: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

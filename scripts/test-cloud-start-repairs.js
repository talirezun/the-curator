#!/usr/bin/env node
/**
 * test-cloud-start-repairs.js: two repairs for brains and projects started from Claude & ChatGPT.
 *
 *   §1  read plan with one saved agent: still shown once on the project page (Simple and Pro)
 *   §2  read plan with no save yet: joined with a full stop (never a double full stop), shown once
 *   §3  GET /api/domains/stats with 40 marked brains: reads cloud settings once per request (linear, never quadratic),
 *       nothing kept beyond one request, and zero settings reads when no brain is marked.
 *
 * Offline, invented data, isolated temp folders cleaned up on exit.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripComments, functionSource } from './test-helpers/source-scan.js';
import { openWorld } from './test-helpers/cloud-home-world.mjs';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });

const M = await import('../src/public/next/views/projects/model.js'), P = await import('../src/public/next/views/projects/page.js'), PRO = await import('../src/public/next/views/projects/pictures/project.js');
const fnSrc = functionSource(stripComments(readFileSync(path.join(ROOT, 'src/public/next/views/memory.js'), 'utf8')), 'prjNowModel');
if (!fnSrc) { ok(false, 'prjNowModel found in views/memory.js'); done(); }

let railNote = '';
const deps = {
  newestScope: (sc) => sc[0] || null, prjSeconds: () => 0,
  prjNewestDetail: (newest) => (newest ? { current: { present: true, text: 'Working on prices.' } } : null),
  state: { activeDomain: 'wedding-season', activeProject: 'wedding-season', detail: null, detailError: null, wsDelete: null, wsDeleteOutcome: null, nowFailed: null },
  setupFor: () => ({ data: null, error: null }), thisMachine: () => 'computer', prjNowSplit: () => ({ rest: [], needs: [] }),
  prjCantWork: () => [], wsDeleteCardHtml: () => '', escapeHtml: (x) => String(x), prjWaysHtml: () => '', prjKnowNotices: () => [], prjFoot: () => ({}),
  cloudPlanModel: M.cloudPlanModel, tasksStore: { get: () => ({ data: { on: false, eligible: false, agents: [{}] } }) },
  prjNeeds: () => [], prjSplitPut: (l) => ({ active: l, put: [] }), prjPutNow: [], classOfNeed: () => '', prjReasonWord: () => '',
  prjFirstRail: () => ({ steps: [{ label: 'Save a first handoff', state: 'now', sub: '' }], actions: [], note: railNote }),
  activeKey: () => 'wedding-season\nwedding-season',
  prjLast: () => ({ by: 'Claude Code · this computer · 1 min ago', text: 'Working on prices.', headline: 'First save' }),
};
const runNow = new Function(...Object.keys(deps), `${fnSrc}\nreturn prjNowModel;`)(...Object.values(deps));
const PLAN = { state: 'read', app: 'Claude', tasks: 3, apps: ['Claude', 'ChatGPT'] };
const SENTENCE = 'Its plan has 3 tasks. You can share them out once two agents have worked on this project, one of them on a computer.';
const countIn = (html, s) => String(html).split(s).length - 1;
const proX = () => ({ tab: 'now', now: Date.now(), mono: 'CC', lastAt: null, lastLive: false, picks: [], checking: false, agents: null, reading: {}, time: { model: null, days: 7, error: null, reading: false }, older: 0, travel: null, live: null });
const pagesOf = (m) => { const base = { title: 'wedding-season', domain: 'wedding-season', project: 'wedding-season', sentence: '', ...m }; return { simple: P.projectPage(base), pro: P.projectPage({ ...base, pro: (model) => PRO.body(model, proX()) }) }; };

log('\n§1 read plan with one saved agent');
{
  const m = runNow({ scopes: [{ scope: 'claude-code', machine: 'mac-1', headline: 'First save' }], cloudPlan: PLAN }), { simple, pro } = pagesOf(m);
  ok(countIn(simple, SENTENCE) === 1, 'Simple shows the plan sentence once after one agent saved', m.notices);
  ok(countIn(pro, SENTENCE) === 1, 'Pro shows the plan sentence once after one agent saved', m.notices);
}

log('\n§2 read plan with no save yet');
{
  railNote = 'for Codex, in ~/shop on this computer';
  const m = runNow({ scopes: [], cloudPlan: PLAN }), { simple, pro } = pagesOf(m);
  ok(m.rail && m.rail.note === `${railNote}. ${SENTENCE}`, 'two notes joined with ". "', m.rail?.note);
  ok(countIn(simple, SENTENCE) === 1 && countIn(pro, SENTENCE) === 1, 'plan sentence stands once in Simple and Pro with no save yet');
  railNote = 'for Codex, in ~/shop on this computer.';
  const mDot = runNow({ scopes: [], cloudPlan: PLAN });
  ok(mDot.rail && mDot.rail.note === `for Codex, in ~/shop on this computer. ${SENTENCE}` && !mDot.rail.note.includes('..'), 'never a double full stop', mDot.rail?.note);
}

log('\n§3 GET /api/domains/stats with 40 marked brains');
{
  const N = 40, dir = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-repairs-'))), w = await openWorld(dir);
  const F = await import('../src/brain/files.js'), slugs = [];
  for (let i = 0; i < N; i++) { const s = `flower-${String(i).padStart(2, '0')}`; slugs.push(s); await F.createDomain(s, `Flower ${i}`, '', 'generic', { cloudBrain: i.toString(16).padStart(8, '0') }); }
  w.settings({ domains: slugs });

  const probe = (env, clearAfter) => {
    const p = path.join(dir, '__stats-probe.mjs');
    writeFileSync(p, `
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const realSync = fs.readFileSync, realAsync = fs.promises.readFile, reads = [];
fs.readFileSync = function (f, ...r) { reads.push(String(f)); return realSync.call(this, f, ...r); };
fs.promises.readFile = async function (f, ...r) { reads.push(String(f)); return realAsync.call(this, f, ...r); };
syncBuiltinESMExports();
const { default: router } = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'src/routes/domains.js')).href)});
const { setCloudDomains } = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'src/brain/cloud-config.js')).href)});
const handle = router.stack.find((l) => l.route && l.route.path === '/stats' && l.route.methods.get).route.stack[0].handle;
const run = () => new Promise((resolve) => handle({ params: {}, query: {}, body: {} }, { status() { return this; }, json: resolve }));
await run();
reads.length = 0;
const body = await run();
const total = reads.length, settings = reads.filter((x) => /[\\\\/]\\.curator[\\\\/]cloud[\\\\/][0-9a-f]+\\.json$/.test(x)).length;
let afterClear = null;
if (${JSON.stringify(!!clearAfter)}) { setCloudDomains([]); afterClear = (await run()).domains.every((d) => d.fromCloud && d.fromCloud.reads === false); }
console.log(JSON.stringify({ count: body.domains.length, allRead: body.domains.every((d) => d.fromCloud && d.fromCloud.reads === true), total, settings, afterClear }));
`, 'utf8');
    const r = spawnSync(process.execPath, [p], { env: { ...process.env, ...env }, encoding: 'utf8' });
    try { return JSON.parse((r.stdout || '').trim().split('\n').pop() || 'null'); }
    catch { return { error: String(r.stderr || r.stdout).slice(0, 400) }; }
  };

  const c = probe(w.env, true);
  ok(c && c.count === N && c.allRead, `all ${N} marked brains report fromCloud.reads === true`, c);
  ok(c && c.total >= N * 2 && c.total <= N * 4 && c.total < (N * N) / 4, `total file reads stay linear (3 per brain, not N per brain): got ${c?.total}`, c);
  ok(c && c.settings >= 1 && c.settings <= 2, `cloud settings read once per request: got ${c?.settings} file reads`, c);
  ok(c && c.afterClear === true, 'nothing kept beyond one request: next call sees unticked brains', c);

  const plainDir = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-repairs-plain-'))), wp = await openWorld(plainDir);
  await wp.own('meadow', 'Meadow'); await wp.own('orchard', 'Orchard');
  const cp = probe(wp.env, false);
  ok(cp && cp.count === 2 && cp.settings === 0, 'no marked brain: zero cloud settings reads', cp);
}
done();

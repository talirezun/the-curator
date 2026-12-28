#!/usr/bin/env node
/**
 * test-light-start.js: what only saving from Claude & ChatGPT needs is loaded when it is first needed, never at the start.
 *
 * The app runs all day on slow computers, and a file once loaded stays in memory: its text, twice as large when it holds one
 * sign outside Latin-1, and its code. On 2026-12-27 the server at rest held 1.3 MB more than v4.24.1 (3.2 MB with Claude & ChatGPT on) because its start pulled in
 * 17 new files through three imports. This suite starts the REAL server and writes down every file it loads.
 *
 *   §1 not switched on: the start, Home and Setup load none of them; a file that is new here is forbidden until it is named in STAYS
 *   §2 the pages that need one still get it, at their first request
 *   §3 switched on: Home loads its rows' reader and the ledger's, not what makes, keeps or undoes a save
 *   §4 a file that cannot be loaded is said and logged, changes nothing, and takes nothing else away
 * Offline, invented data.
 */
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { S, SERVER, openWorld, serve } from './test-helpers/cloud-home-world.mjs';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const REPO = fileURLToPath(new URL('..', import.meta.url));
let passed = 0, failed = 0;
const ok = (cond, label, detail) => { if (cond) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${detail === undefined ? '' : `\n      ${JSON.stringify(detail).slice(0, 900)}`}`); } };
const section = (t) => console.log(`\n${t}`);

/** The files of Claude & ChatGPT the start may hold: is it on, its marks in a brain, and the checks every note of an agent goes through. */
const STAYS = new Set(['src/brain/cloud-config.js', 'src/brain/cloud-connector-state.js', 'src/brain/cloud-brain.js', 'src/brain/cloud-save-shape.js']);
const FAMILY = [
  ...readdirSync(path.join(REPO, 'src/brain')).filter((f) => /^cloud-.*\.js$/.test(f)).map((f) => `src/brain/${f}`),
  ...readdirSync(path.join(REPO, 'src/routes')).filter((f) => /^cloud.*\.js$/.test(f)).map((f) => `src/routes/${f}`),
  'mcp/tools/compile.js', 'mcp/storage/local.js', 'mcp/graph.js',   // the page writer of a save, and what it brings
];
const LATER = FAMILY.filter((f) => !STAYS.has(f));
const isIn = (list, names) => names.filter((n) => list.includes(n));

const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-light-start-')));
const w = await openWorld(T);
const listFile = path.join(T, 'loaded.txt'), breakFile = path.join(T, 'broken.txt'), hook = path.join(T, 'hook.mjs');
writeFileSync(hook, `import { registerHooks } from 'node:module'; import { appendFileSync, readFileSync } from 'node:fs';
const root = ${JSON.stringify(pathToFileURL(REPO).href)};
registerHooks({ load(url, context, next) {
  if (!url.startsWith(root) || url.includes('node_modules')) return next(url, context);
  const name = url.slice(root.length).split('?')[0];
  if (readFileSync(${JSON.stringify(breakFile)}, 'utf8').split(' ').includes(name)) throw new Error('broken for the test: ' + name);
  appendFileSync(${JSON.stringify(listFile)}, name + '\\n'); return next(url, context);
} });`);
w.env.NODE_OPTIONS = `--import ${pathToFileURL(hook).href}`;
const start = async (broken = '') => { writeFileSync(listFile, ''); writeFileSync(breakFile, broken); return serve(w); };
const loaded = () => [...new Set(readFileSync(listFile, 'utf8').split('\n').filter(Boolean))];
/** What Home and Setup ask as they open. */
const pages = async (s) => {
  const out = {};
  for (const u of ['/needs', '/setup/connect/overview', '/domains', '/domains/stats', '/computers', '/glance', '/memory/flower-shop/flower-shop']) out[u] = await s.call('GET', u);
  return out;
};

try {
  section('§1 not switched on: none of it, at the start and after Home, Setup and a project');
  await w.own('flower-shop', 'Flower shop', null);
  let s = await start();
  ok(loaded().includes('src/server.js') && loaded().includes('src/brain/working-state.js') && loaded().length > 200, 'the hook sees what the server loads', loaded().length);
  ok(LATER.length >= 15 && LATER.includes('src/brain/cloud-unsent.js') && LATER.includes('src/routes/cloud.js'), 'the files that wait are found by their names', LATER);
  ok(isIn(loaded(), LATER).length === 0, 'the start loads none of them', isIn(loaded(), LATER));
  ok(isIn(loaded(), ['src/routes/trash.js', 'src/routes/reading-plan.js']).length === 0, 'nor the pages Trash and the reading plan', loaded().length);
  const off = await pages(s);
  ok(Object.values(off).every((r) => r.status === 200), 'Home, Setup, the brains and a project answer', Object.entries(off).map(([k, r]) => [k, r.status]));
  ok(isIn(loaded(), LATER).length === 0, 'and they load none of them either', isIn(loaded(), LATER));

  section('§2 who opens such a page gets it, at the first request');
  const st = await s.call('GET', '/cloud/status'), look = await s.call('GET', '/cloud-saves');
  ok(st.status === 200 && st.setUp === false && loaded().includes('src/routes/cloud.js'), 'the state of the person’s own server', st);
  ok(look.status === 200 && look.ok === true && Array.isArray(look.saves) && loaded().includes('src/brain/cloud-look.js'), 'Look', look);
  ok((await s.call('GET', '/trash')).status === 200 && loaded().includes('src/routes/trash.js'), 'Trash');
  ok((await s.call('GET', '/cloud/no-such-page').catch((e) => ({ status: String(e) }))).status !== 500, 'an address that is not there is no failure of loading');
  s.stop();

  section('§3 switched on: Home reads the ledger, and makes nothing');
  w.settings(); await w.add(S.start()); await w.add(S.pages('Ideas from the train', [['peony', 'Peony']])); await w.press();
  s = await start();
  ok(isIn(loaded(), LATER).length === 0, 'the start is the same', isIn(loaded(), LATER));
  const on = await pages(s), rows = (on['/needs'].rows || []).map((r) => r.key);
  ok(rows.includes('cloud:came') && rows.includes('cloud:unread:wedding-season'), 'Home has the rows of Claude & ChatGPT', rows);
  const now = isIn(loaded(), LATER).sort();
  ok(JSON.stringify(now) === JSON.stringify(['src/brain/cloud-deploy.js', 'src/brain/cloud-home.js', 'src/brain/cloud-ledger.js']), 'and three files more are loaded: the rows, the ledger, the state of the server', now);
  const project = await s.call('GET', '/memory/wedding-season/wedding-season');
  ok(project.cloudPlan && project.cloudPlan.app === 'Claude' && project.cloudPlan.tasks === 3, 'the project’s page says whose plan it is', project.cloudPlan);
  ok(isIn(loaded(), ['src/brain/cloud-fold.js', 'src/brain/cloud-unsent.js']).length === 0, 'also that without what makes a save');
  s.stop();
  const H = await import('../src/brain/cloud-home.js'), F = await import('../src/brain/cloud-fold.js');
  ok(['claude', 'chatgpt', '__proto__', '', undefined].every((a) => H.appName(a) === F.appName(a)), 'an app has the same name in Home’s rows and in Look');

  section('§4 a file that cannot be loaded');
  s = await start('src/routes/cloud.js src/brain/cloud-look.js');
  const no = await s.call('GET', '/cloud/status');
  ok(no.status === 500 && no.ok === false && no.code === 'failed' && /could not be loaded/.test(no.words) && no.fix && !/broken|src\//.test(JSON.stringify(no)), 'the page is told in words, without a path', no);
  ok((await s.call('GET', '/needs')).status === 200 && (await s.call('GET', '/cloud/status')).status === 500, 'the rest of the app goes on');
  const { changes } = await s.call('GET', '/health/wedding-season/changes'), mine = (changes || []).find((c) => /^cloud /.test(c.kind) && c.status === 'ready');
  const at = 'wedding-season/wiki/concepts/peony.md', was = w.read(at);
  ok(!!mine && !!was, 'a save of Claude can be undone', changes);
  const undo = mine && await s.call('POST', `/health/wedding-season/changes/${mine.id}/undo`, {});
  ok(undo?.status === 500 && w.read(at) === was, 'Undo says that it failed, and has changed nothing', undo);
  s.stop(); s = await start();
  const again = mine && await s.call('POST', `/health/wedding-season/changes/${mine.id}/undo`, {});
  ok(again?.status === 200 && w.read(at) === null, 'with the file there the same press undoes it', again);
  const seen = (await s.call('GET', '/cloud-saves')).saves.find((x) => x.server === SERVER && x.n === 2);
  ok(seen?.undone === true, 'and Look knows that he took it back', seen);
  s.stop();
} catch (err) { failed++; console.log(`  ✗ the suite threw: ${err && err.stack}`); }

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

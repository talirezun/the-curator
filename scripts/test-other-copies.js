#!/usr/bin/env node
/**
 * v4.20.0 GUARD (F63, and F60 through the routes): "Another copy of ‹project› is on this
 * computer" asks ONE question, which folder is the project's, and ends when the person
 * has answered it: by choosing a folder, also the same one again. A copy that was not there at
 * the choice asks again. The project page, Home, the widget and Setup say one thing.
 * MUTATION: chooseProjectFolder recording nothing → "answered" red; every copy known → "a third copy" red.
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('other-copies');
const HOME = path.join(W.TMP, 'home'); mkdirSync(HOME, { recursive: true });
process.env.CURATOR_TEST_SETUP_HOME = HOME; process.env.CURATOR_TEST_INSTALL_HOME = HOME; process.env.HOME = HOME;
const R = await import(W.mod('src/routes/setup.js')); R.__setSetupHomeOverride(HOME);
const C = await import(W.mod('src/brain/config.js'));
const M = await import(W.mod('src/public/next/views/projects/model.js'));
const HM = await import(W.mod('src/public/next/views/home/model.js'));
const P = await import(W.mod('src/public/next/views/projects/page.js'));
const { buildOverview } = await import(W.mod('src/routes/setup-overview.js'));
const { leftModel } = await import(W.mod('src/public/next/views/setup/left.js'));
const { sharedNeedsSummary } = await import(W.mod('src/brain/needs-summary.js'));
const { needsOf } = await import(W.mod('src/brain/glance.js'));
const express = (await import('express')).default;
const app = express(); app.use(express.json()); app.use('/api/setup', R.default);
const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
const call = async (method, url, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/setup${url}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() }; };

const D = 'work'; const N = 'kiln';
W.makeDomain(D); await W.WS.createProject(D, N, {});
await W.WS.saveWorkingState(D, { project: N, scope: 'codex', headline: 'h', nowState: 'x', harness: 'codex' });
const opened = [];
const folder = (rel) => { const p = path.join(HOME, ...rel.split('/')); mkdirSync(p, { recursive: true }); writeFileSync(path.join(p, '.curator-project'), `${D}/${N}\n`); return p; };
/** Claude Code opened this folder, under this spelling (a file of the test's own home). */
const open = (p) => { opened.push(p); writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify({ projects: Object.fromEntries(opened.map((x) => [x, {}])) })); };
const choose = (p) => call('PUT', `/projects/${D}/${N}/repo`, { path: p });

/** Does each place ask about a copy? → "page home widget setup", the ones that do. */
async function asks() {
  const { body } = await call('GET', `/projects/${D}/${N}`);
  if (body.ok !== true) throw new Error(JSON.stringify(body).slice(0, 300));
  const page = M.needsItems(body, { pro: false }).some((x) => /^copy:/.test(x.id));
  await sharedNeedsSummary().refresh(D, N);
  const e = sharedNeedsSummary().entryOf(D, N);
  const is = (x) => /exists twice/.test(x.title + ' ' + (x.detail || ''));
  const home = HM.homeNeeds({ now: Date.now(), projects: [HM.mergeNeedsSummary({ domain: D, project: N, needs: null, needRows: null }, { ...e, inUse: true })], sync: null }).some(is);
  const f = { now: Date.now(), presence: null, rows: [], snoozes: [], overview: null, plan: null, team: { enabled: false, connections: [] }, sync: null, settled: new Set(), summary: { projects: [{ ...e, inUse: true }] } };
  const widget = needsOf(f).some(is);
  const ov = JSON.stringify(await buildOverview({}));
  // Setup counts it (v4.20.1): the overview lists the need and the left model counts the project, as for every need Setup can fix.
  const o = JSON.parse(ov); const listed = o.sections.find((x) => x.id === 'agents-brain').items.some((i) => (i.needs || []).some((n) => n.cls === 'copy'));
  const setup = listed && leftModel(o, {}).items.some((i) => i.key === `project:${D}/${N}`);
  return { said: [page && 'page', home && 'home', widget && 'widget', setup && 'setup'].filter(Boolean).join(' '), body, ov };
}

try {
  section('one folder under two spellings');
  const main = folder('Projects/kiln'); const twin = path.join(HOME, 'projects', 'KILN');
  open(main);
  if (existsSync(twin)) {
    open(twin);
    for (const p of [main, twin]) { await choose(p); const a = await asks(); ok(a.said === '' && a.body.otherCopies.length === 0 && a.body.knownCopies.length === 0, `${p === main ? 'one' : 'the other'} spelling is set: no copy anywhere`, [a.said, a.body.otherCopies]); }
  } else ok(true, 'this disk tells the two spellings apart (test-agents-setup covers it)');

  section('a folder set before this version, and a real second copy');
  const second = folder('Desktop/kiln-old');
  C.setProjectRepo(D, N, main); open(second);
  let a = await asks();
  const every = a.said;
  ok(every === 'page home widget setup' && a.body.otherCopies.length === 1, 'it asks, once: on the page, on Home, in the widget and in Setup', every);

  section('answered');
  ok((await choose(main)).status === 200, 'the same folder is chosen again');
  a = await asks();
  ok(a.said === '', '★ no place asks any more', a.said);
  ok(a.body.otherCopies.length === 0 && a.body.knownCopies.length === 1 && a.body.knownCopies[0].path === second, 'the other copy stays a fact', a.body.knownCopies);
  const html = P.instructionsDrawerBody({ pro: true, files: [], folder: a.body.repo, knownCopies: a.body.knownCopies });
  ok(/Another copy: [^<]*kiln-old/.test(html) && !/needs-you/.test(html), 'a quiet line under the project’s folder, no amber');
  const cfg = JSON.parse(readFileSync(path.join(W.USER_DATA, '.curator-config.json'), 'utf8'));
  ok(cfg.projectRepoCopies[`${D}/${N}`].length === 1 && cfg.projectRepos[`${D}/${N}`] === main, 'kept on this computer, beside the folder', cfg.projectRepoCopies);

  section('a copy that was not there');
  const third = folder('Downloads/kiln-copy'); open(third);
  a = await asks();
  ok(a.said === every && a.body.otherCopies.length === 1 && a.body.otherCopies[0].path === third && a.body.knownCopies.length === 1, '★ a third copy asks again, and only the third', [a.said, a.body.otherCopies]);
  await choose(third);
  a = await asks();
  ok(a.said === '' && a.body.knownCopies.length === 2, 'the third is chosen: the first two are facts', [a.said, a.body.knownCopies]);
  for (let i = 0; i < 7; i++) open(folder(`More/c${i}`));
  await choose(main); open(folder('More/new'));
  a = await asks();
  ok(a.body.otherCopies.length === 1 && /More\/new$/.test(a.body.otherCopies[0].path) && a.body.knownCopies.length === 5, 'many known copies never hide a new one', a.body.otherCopies);

  section('cleared');
  await call('PUT', `/projects/${D}/${N}/repo`, { path: null });
  ok(!('projectRepoCopies' in JSON.parse(readFileSync(path.join(W.USER_DATA, '.curator-config.json'), 'utf8'))), 'no folder: the answer goes with it');
  rmSync(third, { recursive: true, force: true });
} finally { await new Promise((r) => { srv.close(r); srv.closeAllConnections(); }); }
done('test-other-copies');
process.exit(0);

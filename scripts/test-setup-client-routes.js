#!/usr/bin/env node
/**
 * test-setup-client-routes.js — OFFLINE. v4.17.0 gate fix (bug 1): Setup's
 * project list is read from a route that EXISTS.
 *
 * The v4.17.0 press-everything gate found Setup's "New project" (and the
 * Connect flow's "build" role) asking GET /api/memory/projects — which the
 * memory router reads as a PROJECT named "projects" and answers 404, so the
 * New project drawer opened with no project list. Both callers now read the
 * list through ONE helper (flows/connect.js listProjects). This suite runs
 * that helper against the REAL memory router over a real store and asserts
 * the projects come back; and the Connect flow's "build" press fills its
 * project picker from the same real answer.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-client-routes-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
for (const d of ['exhibit', 'harbor']) {
  mkdirSync(path.join(DOM, d, 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
}

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const memoryRouter = (await import('../src/routes/memory.js')).default;
const { listProjects, PROJECT_LIST_URL, FLOWS_CONNECT } = await (async () => {
  const m = await import('../src/public/next/views/setup/flows/connect.js');
  const f = await import('../src/public/next/views/setup/flows/index.js');
  return { ...m, FLOWS_CONNECT: f.FLOWS.connect };
})();
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : ''}`);
}
const must = (r, what) => { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; };

must(await WS.createProject('exhibit', 'exhibit-site'), 'create exhibit-site');
must(await WS.saveWorkingState('exhibit', { project: 'exhibit-site', headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' }), 'save exhibit-site');
must(await WS.saveWorkingState('harbor', { headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' }), 'save harbor');

const app = express();
app.use(express.json());
app.use('/api/memory', memoryRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
const seen = [];
/** The browser's getJson: a GET that returns the JSON body whatever the status. */
const get = async (url) => { const res = await fetch(base + url); seen.push([url, res.status]); return res.json().catch(() => null); };

try {
  console.log('\n§1 the project list comes from a route that answers');
  const list = await listProjects(get);
  const last = seen[seen.length - 1];
  ok(last && last[0] === PROJECT_LIST_URL && last[1] === 200, `GET ${PROJECT_LIST_URL} answers 200`, seen);
  const names = list.map((p) => p.domain + '/' + p.project).sort();
  ok(names.includes('exhibit/exhibit-site') && names.includes('harbor/harbor'), 'both projects on this computer are listed', names);
  ok(list.every((p) => Object.keys(p).sort().join() === 'domain,project'), 'each entry is {domain, project}', list);

  console.log('\n§2 the Connect flow\'s "build" role fills its project picker from the same answer');
  const st = FLOWS_CONNECT.init({ flow: 'connect', args: { harness: 'claude-code' } }, {});
  const api = { get, render() {}, focus() { return false; } };
  await FLOWS_CONNECT.press('role', { getAttribute: (k) => (k === 'data-su-value' ? 'build' : null) }, st, api);
  // the role press may load in the background; wait for it
  for (let i = 0; i < 40 && !Array.isArray(st.projects); i++) await new Promise((r) => setTimeout(r, 25));
  ok(Array.isArray(st.projects) && st.projects.length === 2, 'the picker holds both projects', st.projects);
  ok(!seen.some(([, s]) => s === 404), 'no request answered 404', seen);

  console.log('\n§3 dumb cross-check: the old URL really is a 404 here (so §1 can fail)');
  const res = await fetch(base + '/api/memory/projects');
  ok(res.status === 404, 'GET /api/memory/projects → 404 (a project named "projects")', res.status);
} finally {
  server.close();
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

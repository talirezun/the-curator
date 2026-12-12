#!/usr/bin/env node
/**
 * test-setup-api-fixtures.js — OFFLINE. v4.17.0 package B, contract §5: the
 * contract's ENFORCEMENT. The LIVE server, over worlds built like the
 * fixture worlds, answers in the fixtures' shapes (scripts/fixtures/
 * setup-api/v2/): every key a fixture has is present, of the same type
 * (appended fields allowed, none removed); a key the contract marks nullable
 * may be null. F and P build against these fixtures; this suite is what
 * keeps them true.
 *
 *   overview-first-run · overview-macmini · overview-macbook · overview-pro ·
 *   overview-team · item-project-exhibit · item-harness-antigravity ·
 *   item-harness-claude-app-extension · item-domain · item-sharedbrain ·
 *   item-backup · travel-two-computers · travel-app-closed · marks-world.
 *   instructions-scan-*: package I's route — checked here as soon as the
 *   route answers (until then it must be absent, 404, never a wrong shape).
 *
 * Plus a dumb cross-check: the comparer itself finds a removed key and a
 * retyped one (so a green run is not a comparer that sees nothing).
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = path.join(ROOT, 'scripts/fixtures/setup-api/v2');
const fx = (n) => JSON.parse(readFileSync(path.join(FX, n), 'utf8'));

const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-api-fx-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
const EMPTY = path.join(TMP, 'domains-empty');
mkdirSync(EMPTY, { recursive: true });
const DOMAINS = { exhibit: 42, harbor: 17, atlas: 9, ledger: 31, notes: 5 };
for (const [d, n] of Object.entries(DOMAINS)) {
  mkdirSync(path.join(DOM, d, 'wiki', 'entities'), { recursive: true });
  mkdirSync(path.join(DOM, d, 'raw'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
  for (let i = 0; i < Math.min(n, 3); i++) writeFileSync(path.join(DOM, d, 'wiki', 'entities', `p${i}.md`), `# P${i}\n`);
}
// One conversation: Your brain is ready (pages AND asked), as in the fixtures.
mkdirSync(path.join(DOM, 'exhibit', 'conversations'), { recursive: true });
writeFileSync(path.join(DOM, 'exhibit', 'conversations', '0b9a3a52-6f43-4c8e-9a51-2a8b1c3d4e5f.json'), JSON.stringify({ id: '0b9a3a52-6f43-4c8e-9a51-2a8b1c3d4e5f', title: 'q', messages: [{ role: 'user', content: 'q' }], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const PM = await import('../src/public/next/shared/project-mark.js');
const { STATES } = await import('../src/brain/setup-check.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const must = (r, what) => { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; };

// ── The comparer ───────────────────────────────────────────────────────────
/** Keys the contract allows to be null (or absent where noted as optional). */
const NULLABLE = new Set(['mark', 'route', 'use', 'act', 'nowYouCan', 'next', 'first', 'at', 'from', 'moved', 'checkedAt', 'keptAt',
  'item', 'flow', 'lane', 'fix', 'href', 'target', 'extension', 'lastCommitAt', 'fetchedAt', 'lastBackupAt', 'via']);
/** Keys that are present only when they apply (contract §3.1/§3.4). */
const OPTIONAL = new Set(['sub', 'never_pro', 'facts', 'fold', 'group', 'copy', 'href', 'fix', 'words', 'mark',
  // RouteFact.detail: every key optional (shared/route.js typedef)
  'branch', 'commit', 'fetchedAt', 'file']);
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const keyOfEl = (e) => (e && typeof e === 'object' ? (e.id !== undefined ? 'id:' + e.id : e.kind !== undefined ? 'kind:' + e.kind : e.route !== undefined ? 'route:' + e.route : null) : null);

export function shapeFaults(want, got, at = '$', faults = [], { optionalRowIds = new Set() } = {}) {
  const key = at.split('.').pop().replace(/\[.*\]$/, '');
  if (want === null) return faults;
  if (got === null || got === undefined) {
    if (got === null && NULLABLE.has(key)) return faults;
    faults.push(`${at}: missing (want ${typeOf(want)})`);
    return faults;
  }
  if (typeOf(want) !== typeOf(got)) { faults.push(`${at}: ${typeOf(got)} where the fixture has ${typeOf(want)}`); return faults; }
  if (Array.isArray(want)) {
    if (!want.length || !got.length) return faults;
    if (want.every((x) => typeof x !== 'object' || x === null)) { if (got.some((x) => typeOf(x) !== typeOf(want[0]))) faults.push(`${at}: element type differs`); return faults; }
    // Every fixture element with an id must have a live counterpart (sections,
    // rows, actions); items are matched by kind.
    for (const w of want) {
      const k = keyOfEl(w);
      let g = k ? got.find((x) => keyOfEl(x) === k) : null;
      if (!g && w && w.kind !== undefined) g = got.find((x) => x && x.kind === w.kind);
      if (!g && w && w.route !== undefined && w.via !== undefined) g = got.find((x) => x && x.route === w.route);
      if (!g) {
        if (w && w.id !== undefined && w.kind === undefined && !optionalRowIds.has(w.id) && !/^(project|domain|sharedbrain|harness):/.test(String(w.id))) faults.push(`${at}: no element ${k}`);
        continue;
      }
      shapeFaults(w, g, `${at}[${k || 0}]`, faults, { optionalRowIds });
    }
    return faults;
  }
  if (typeof want === 'object') {
    for (const k of Object.keys(want)) {
      if (k.startsWith('_')) continue;
      if (!Object.hasOwn(got, k)) { if (!OPTIONAL.has(k)) faults.push(`${at}.${k}: missing`); continue; }
      shapeFaults(want[k], got[k], `${at}.${k}`, faults, { optionalRowIds });
    }
  }
  return faults;
}

// ── The world ──────────────────────────────────────────────────────────────
const PROJECTS = [['exhibit', 'exhibit-site'], ['harbor', 'harbor'], ['atlas', 'atlas'], ['ledger', 'ledger'], ['notes', 'notes-site'], ['harbor', 'harbor-docs'], ['exhibit', 'exhibit-guide'], ['atlas', 'atlas-maps'], ['ledger', 'ledger-reports'], ['notes', 'notes-wiki']];
for (const [d, p] of PROJECTS) {
  if (d !== p) must(await WS.createProject(d, p), 'create ' + p);
  must(await WS.saveWorkingState(d, d === p ? { headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' } : { project: p, headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' }), 'save ' + p);
}
const REPO = path.join(TMP, 'code', 'exhibit-site');
mkdirSync(REPO, { recursive: true });
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_CONFIG_NOSYSTEM: '1', HOME: TMP };
const git = (...a) => execFileSync('git', ['-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...a], { cwd: REPO, env: ENV, stdio: 'ignore' });
git('init');
writeFileSync(path.join(REPO, 'CLAUDE.md'), '# exhibit-site\n');
writeFileSync(path.join(REPO, 'AGENTS.md'), '# agents\n');
git('add', '.');
git('commit', '-m', 'one');

const NOW = Date.now();
const iso = (ms) => new Date(NOW - ms).toISOString();
const ENTRY = (d, p, needs) => ({ slug: p, domain: d, needs, checkedAt: iso(60e3), inUse: true });
const ROWS = [
  { id: 'claude-code', label: 'Claude Code', bridge: { state: STATES.OK }, skills: { installed: [{ name: 'my-curator' }] }, files: [] },
  { id: 'claude-desktop', label: 'Claude app', bridge: { state: STATES.OK }, skills: { installed: [] }, files: [] },
  { id: 'antigravity', label: 'Antigravity', bridge: { state: STATES.FIX }, skills: { installed: [] }, files: [] },
];
const TWO = [{ name: 'Mac mini', here: true, lastBackupAt: iso(180e3) }, { name: 'MacBook Pro', here: false, lastBackupAt: iso(20 * 60e3) }];
const BASE = {
  usage: { used: { 'claude-code': iso(7200e3), 'claude-desktop': iso(17 * 3600e3) }, started: {} }, sessions: [], now: NOW, machineRows: ROWS,
  computer: { name: 'Mac mini', named: true, platform: 'darwin' },
  backup: { configured: true, lastBackupAt: iso(180e3), autoBackup: true, repoUrl: 'github.com/example/knowledge-backup', computers: TWO },
  projectUse: Object.fromEntries(PROJECTS.map(([d, p]) => [`${d}/${p}`, ['exhibit/exhibit-site', 'harbor/harbor'].includes(`${d}/${p}`)])),
  needs: { ok: true, computing: false, projects: [ENTRY('exhibit', 'exhibit-site', [{ needId: 'folder' }, { needId: 'instructions' }, { needId: 'connect', tool: 'antigravity' }]), ...PROJECTS.slice(1).map(([d, p]) => ENTRY(d, p, []))] },
  snoozes: [],
  sharedBrains: [{ id: 'harbor-team', label: 'Harbor team', local_domains: ['harbor'], last_pull_at: iso(7200e3), token_refused: true }],
  syncJob: { state: 'done', kind: 'pull', finishedAt: iso(120e3), result: { pulled: true, filesChanged: 8 } },
};
const seam = (o = {}) => R.__setSetupDeps({ ...BASE, ...o });

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/api/setup/connect`;
const get = async (u) => { const r = await fetch(base + u); return { status: r.status, body: await r.json() }; };
const check = (name, want, got, o) => { const f = shapeFaults(want, got, '$', [], o); ok(f.length === 0, `${name}: the live answer has the fixture's shape`, f.slice(0, 8).join(' | ')); return f; };

try {
  section('§0 — the comparer sees a removed key and a retyped one (dumb cross-check)');
  {
    const w = { a: 1, b: { c: 'x' }, items: [{ id: 'i', kind: 'k', s: 'y' }] };
    ok(shapeFaults(w, { a: 2, b: { c: 'z' }, items: [{ id: 'j', kind: 'k', s: 'q', extra: 1 }], more: true }).length === 0, 'appended fields are allowed');
    ok(shapeFaults(w, { a: 2, b: {}, items: [] }).some((f) => /b\.c: missing/.test(f)), 'a removed key is a fault');
    ok(shapeFaults(w, { a: '2', b: { c: 'z' }, items: [] }).some((f) => /\$\.a: string/.test(f)), 'a retyped key is a fault');
    ok(shapeFaults(w, { a: 1, b: { c: 'z' }, items: [{ id: 'i', kind: 'k', s: 3 }] }).some((f) => /s: number/.test(f)), 'a retyped key inside an item is a fault');
  }

  section('§1 — the overview fixtures');
  {
    seam();
    const mini = (await get('/overview')).body;
    check('overview-macmini (Backup has seen 2 computers: "of 5")', fx('overview-macmini.json'), mini);
    ok(mini.counted === fx('overview-macmini.json').counted && mini.sections.map((s) => s.id + ':' + s.place).join() === fx('overview-macmini.json').sections.map((s) => s.id + ':' + s.place).join(), '…and the same sections, in the same places, with the same count', [mini.counted, mini.sections.map((s) => s.id + ':' + s.place)]);
    seam({ computer: { name: 'MacBook Pro', named: true, platform: 'darwin' } });
    check('overview-macbook', fx('overview-macbook.json'), (await get('/overview')).body);
    cfg.setSetupGoals(['your-brain', 'team', 'connect', 'agents-brain']);
    seam({ projectUse: Object.fromEntries(PROJECTS.map(([d, p]) => [`${d}/${p}`, true])) });
    const pro = (await get('/overview')).body;
    check('overview-pro (team chosen, 10 in use: 8 rows + "more in use")', fx('overview-pro.json'), pro);
    ok(pro.sections.find((s) => s.id === 'agents-brain').actions.some((a) => a.id === 'more-in-use'), '…with the "and N more in use" action');
    seam();
    const team = (await get('/overview?agentsOnly=1')).body;
    check('overview-team (a Shared Brain whose token was refused)', fx('overview-team.json'), team);
    ok(team.next && team.next.section === 'team' && team.next.item === 'sharedbrain:harbor-team', '…next is the Shared Brain (as the fixture)', team.next);
    cfg.setSetupGoals(null);
    cfg.__setDomainsDirOverride(EMPTY);
    seam({ machineRows: [], usage: { used: {}, started: {} }, backup: { configured: false }, computer: { name: 'This Mac', named: false, platform: 'darwin' }, needs: { ok: true, computing: false, projects: [] }, sharedBrains: [] });
    const first = (await get('/overview')).body;
    check('overview-first-run', fx('overview-first-run.json'), first);
    ok(first.counted === 4 && first.ready === 0, '…"0 of 4"', [first.counted, first.ready]);
    cfg.__setDomainsDirOverride(DOM);
  }

  section('§2 — the item fixtures');
  {
    seam();
    cfg.setProjectRepo('exhibit', 'exhibit-site', REPO);
    check('item-project-exhibit', fx('item-project-exhibit.json'), (await get('/item?id=' + encodeURIComponent('project:exhibit/exhibit-site'))).body, { optionalRowIds: new Set(['file:GEMINI.md']) });
    check('item-harness-antigravity', fx('item-harness-antigravity.json'), (await get('/item?id=harness:antigravity')).body);
    check('item-harness-claude-app-extension', fx('item-harness-claude-app-extension.json'), (await get('/item?id=harness:claude-desktop')).body);
    check('item-domain', fx('item-domain.json'), (await get('/item?id=domain:exhibit')).body);
    check('item-sharedbrain', fx('item-sharedbrain.json'), (await get('/item?id=sharedbrain:harbor-team')).body);
    check('item-backup', fx('item-backup.json'), (await get('/item?id=backup')).body);
  }

  section('§3 — travel and marks');
  {
    seam();
    check('travel-two-computers', fx('travel-two-computers.json'), (await get('/travel')).body);
    seam({ backup: { ...BASE.backup, computers: [TWO[0], { name: 'MacBook Pro', here: false, lastBackupAt: iso(3 * 86400e3) }] }, syncJob: null });
    const closed = (await get('/travel')).body;
    check('travel-app-closed', fx('travel-app-closed.json'), closed);
    ok(/MacBook Pro was last seen 3 days ago/.test(closed.appClosedNote.simple), '…says when the other computer was last seen', closed.appClosedNote);
    const W = fx('marks-world.json');
    const faults = W.projects.flatMap((p) => shapeFaults(p.expected, PM.projectMark(p.input, { snoozed: W.snoozed, now: Date.parse(W.now), hereName: W.computer })));
    ok(faults.length === 0, 'marks-world: projectMark answers in the fixture\'s shape (values: test-project-mark.js)', faults);
  }

  section('§4 — instructions-scan-* (package I\'s route)');
  {
    const files = readdirSync(FX).filter((f) => f.startsWith('instructions-scan-'));
    const r = await fetch(base + '/instructions/scan', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base.replace(/\/api.*$/, '') }, body: JSON.stringify({ domain: 'exhibit', project: 'exhibit-site' }) });
    if (r.status === 404) {
      ok(files.length === 12, 'the route is not built yet (package I): 12 scan fixtures wait for it, and no wrong shape is served', files.length);
    } else {
      const body = await r.json();
      // v4.17.0 (package I): `recommendation.warn` is an object OR null (contract §3.5.3: "warn": null) — one live
      // world cannot carry every fixture's warning, so a null warn is compared as null.
      const faults = files.flatMap((f) => shapeFaults({ ...fx(f), files: [], recommendation: { ...fx(f).recommendation, ...(body.recommendation && body.recommendation.warn === null ? { warn: null } : {}) } }, body).map((x) => f + ' ' + x));
      ok(faults.length === 0, 'the live scan answers in the fixtures\' shape', faults.slice(0, 5));
    }
  }
} finally {
  server.close();
  R.__setSetupDeps(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-api-fixtures: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

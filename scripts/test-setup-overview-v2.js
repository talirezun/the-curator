#!/usr/bin/env node
/**
 * test-setup-overview-v2.js — OFFLINE. v4.17.0 package B, contract §3.1:
 * GET /api/setup/connect/overview v2 is about THIS computer and what the
 * person came for.
 *
 *   §1 shape over the live route (v:2, computer, goals, sections in order,
 *      every section and item field); content-free.
 *   §2 refusals: `?project=` → 400 (Setup never reports on "the project on
 *      screen" again); an unknown key → 400; a declared cross-site read → 403.
 *   §3 counted / ready / next over goals × A3 (Backup counted once Backup has
 *      seen ≥ 2 computers, the same on every computer); an unchosen section is
 *      under More, never counted, never To do.
 *   §4 Agents' brain over the live route: in use first, checking state (never
 *      a guessed ready), the idle fold, the first-handoff exception, a
 *      knowledge-only project never needs a folder, a snoozed need is not
 *      counted, an idle project never needs a folder.
 *   §5 the pure rules: the 8-row cap and its "and N more" action, the idle
 *      cap of 20, the order.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-ov2-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_LOG_DIR = path.join(TMP, 'ud', 'logs');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const must = (r, what) => { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; };

// ── The world ──────────────────────────────────────────────────────────────
function mkDomain(d, pages = 1) {
  mkdirSync(path.join(DOM, d, 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
  for (let i = 0; i < pages; i++) writeFileSync(path.join(DOM, d, 'wiki', 'entities', `page-${i}.md`), `# Page ${i}\n`);
}
mkDomain('exhibit', 3);
mkDomain('harbor', 2);
mkDomain('atlas', 1);
for (const [d, p] of [['exhibit', 'exhibit-site'], ['harbor', 'harbor-app'], ['atlas', 'atlas-maps']]) {
  must(await WS.createProject(d, p), 'create ' + p);
  must(await WS.saveWorkingState(d, { project: p, headline: 'save ' + p, nowState: 'x'.repeat(120), harness: 'claude-code' }), 'save ' + p);
}
must(await WS.createProject('harbor', 'fresh'), 'create fresh (never saved)');

const NOW = Date.now();
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const CHECKED = iso(60_000);
const entry = (domain, project, needs, checkedAt = CHECKED) => ({ slug: project, domain, needs, checkedAt, inUse: true });
const FOLDER = { needId: 'folder', title: 'This project’s folder is not set on Mac mini.', tool: null, reason: null };
const INS_OLD = { needId: 'fix:0', title: 'Codex · Instructions old', tool: 'codex', reason: 'Instructions old', snoozeKey: 'agents:exhibit/exhibit-site:codex:instructions-old' };

let deps = {};
function seam(o = {}) {
  deps = {
    usage: { used: {}, started: {} }, sessions: [], now: NOW, machineRows: [], envKey: false,
    computer: { name: 'Mac mini', named: true, platform: 'darwin' },
    backup: { configured: true, lastBackupAt: iso(180_000), autoBackup: true, repoUrl: 'github.com/example/knowledge-backup', computers: [{ name: 'Mac mini', here: true, lastBackupAt: iso(180_000) }] },
    projectUse: { 'exhibit/exhibit-site': true, 'harbor/harbor-app': true, 'atlas/atlas-maps': false },
    needs: { ok: true, computing: false, projects: [entry('exhibit', 'exhibit-site', [FOLDER]), entry('harbor', 'harbor-app', []), entry('atlas', 'atlas-maps', [])] },
    snoozes: [],
    ...o,
  };
  R.__setSetupDeps(deps);
}
seam();

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
async function overview(q = '', headers = {}) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/overview${q}`, { headers });
  return { status: res.status, body: await res.json() };
}
const sec = (ov, id) => ov.sections.find((s) => s.id === id);
const item = (s, id) => [...(s.items || []), ...((s.fold && s.fold.items) || [])].find((i) => i.id === id) || null;
const isW = (w) => !!w && typeof w.simple === 'string' && typeof w.pro === 'string';

try {
  // ─────────────────────────────────────────────────────────────────────
  section('§1 — the v2 shape, over the live route');
  {
    const { status, body } = await overview();
    ok(status === 200 && body.ok === true && body.v === 2, 'v2 answers');
    ok(body.computer && body.computer.name === 'Mac mini' && body.computer.named === true && body.computer.platform === 'darwin', 'computer: the name this computer shows', body.computer);
    ok(body.goals === undefined, 'v4.22.0: no "What you came for"; the counted sections are the same for everybody');
    const bf = sec(body, 'backup').items[0].facts;
    ok(bf && bf.repo === 'example/knowledge-backup' && bf.auto === true && bf.computers.length === 1 && bf.computers[0].here === true && bf.lastBackupAt === iso(180_000), 'the computers\' drawing: the repository by its name, automatic, and each computer Backup knows', bf);
    ok(sec(body, 'team').teams.length === 0, 'Team\'s Team projects: none here', sec(body, 'team').teams);
    const ids = body.sections.map((s) => s.id);
    ok(ids.join() === 'get-started,your-brain,connect,agents-brain,team,backup,github,messaging,orchestrate', 'sections in rail order, then More (unchosen, backup, GitHub access, messaging, orchestrate): GitHub access is always a branch (v4.20.0)', ids);
    const keys = ['id', 'title', 'place', 'counted', 'state', 'summary', 'items', 'actions', 'nowYouCan'];
    ok(body.sections.every((s) => keys.every((k) => Object.hasOwn(s, k)) && isW(s.summary) && ['main', 'more'].includes(s.place)), 'every section has every field; summary is {simple, pro}');
    const itemKeys = ['id', 'kind', 'state', 'title', 'summary', 'mark', 'route', 'use', 'act'];
    const all = body.sections.flatMap((s) => [...s.items, ...((s.fold && s.fold.items) || [])]);
    ok(all.length > 5 && all.every((i) => itemKeys.every((k) => Object.hasOwn(i, k)) && isW(i.title) && isW(i.summary)), 'every item has the ONE item shape', all.find((i) => !itemKeys.every((k) => Object.hasOwn(i, k))));
    ok(all.filter((i) => i.kind === 'project').every((i) => i.mark && ['in-use', 'idle'].includes(i.group)), 'every project item carries a mark and a group');
    const GRAMMAR = /^(domain:[a-z0-9][a-z0-9._-]{0,99}|sharedbrain:[a-z0-9][a-z0-9._-]{0,99}|project:[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}|harness:(custom:)?[a-z0-9][a-z0-9._-]{0,99}|backup|api-key|knowledge-folder|first-source|ask|goals|messages|coming)$/i;
    ok(all.every((i) => GRAMMAR.test(i.id)), 'every item id is from the fixed grammar', all.map((i) => i.id).filter((x) => !GRAMMAR.test(x)));
    ok(all.filter((i) => i.act).every((i) => i.act.target && typeof i.act.target.section === 'string' && Object.hasOwn(i.act.target, 'flow') && i.act.target.step === 1), 'every act carries a SetupTarget (the frontend never builds one)');
    ok(!JSON.stringify(body).includes(TMP), 'content-free: no path of this computer in the answer');
    ok(sec(body, 'your-brain').items.filter((i) => i.kind === 'domain').map((i) => i.id).sort().join() === 'domain:atlas,domain:exhibit,domain:harbor', 'Your brain lists EVERY domain (A1)');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§2 — refusals');
  {
    const p = await overview('?project=' + encodeURIComponent('exhibit/exhibit-site'));
    ok(p.status === 400 && p.body.reason === 'bad_request' && isW(p.body.words), '★ ?project= is REFUSED (400 bad_request, with words)', p);
    ok((await overview('?path=/x')).status === 400, 'an unknown key → 400');
    ok((await overview('?agentsOnly=1')).status === 200, 'agentsOnly is kept');
    const x = await overview('', { 'Sec-Fetch-Site': 'cross-site' });
    ok(x.status === 403 && x.body.reason === 'origin_refused', 'a declared cross-site read → 403 (sameSiteOnly)', x);
    ok((await overview('', { 'Sec-Fetch-Site': 'same-origin' })).status === 200, '…a same-origin read is answered');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§3 — counted · ready · next over goals × Backup (A3)');
  {
    const one = (await overview()).body;
    ok(one.counted === 4 && sec(one, 'backup').place === 'more' && sec(one, 'backup').counted === false, '★ one computer has backed up: Backup under More, not counted ("of 4")', { counted: one.counted, backup: sec(one, 'backup').place });
    const head = one.sections.filter((s) => s.place === 'main' && s.counted);
    ok(one.counted === head.length && one.ready === head.filter((s) => s.state === 'ready').length, 'counted/ready count ONLY main ∧ counted sections');
    ok(one.next && one.next.section === 'get-started' && one.next.item === 'api-key', 'next names the first counted section that is not ready AND its item (no API key: Get started · api-key)', one.next);
    const ao = (await overview('?agentsOnly=1')).body;
    ok(ao.agentsOnly === true && ao.next && ao.next.section === 'connect', '…agents only: no key is asked for; connecting an agent is next', ao.next);
    seam({ backup: { ...deps.backup, computers: [{ name: 'Mac mini', here: true, lastBackupAt: iso(180_000) }, { name: 'MacBook Pro', here: false, lastBackupAt: iso(3600_000) }] } });
    const two = (await overview()).body;
    const b = sec(two, 'backup');
    ok(two.counted === 5 && b.place === 'main' && b.counted === true, '★ Backup has seen 2 computers: counted ("of 5"), in the main list', { counted: two.counted, b: [b.place, b.counted] });
    ok(two.sections.findIndex((s) => s.id === 'backup') === two.sections.findIndex((s) => s.id === 'agents-brain') + 1, '…right after Agents\' brain');
    ok(/2 computers/.test(b.summary.simple), '…and says so', b.summary);
    // The count itself (routes/computers.js): one physical computer per group, a record needed.
    const { backupComputersFrom } = await import('../src/routes/computers.js');
    const groups = [{ key: 'install:a', here: true, installIds: ['a', 'a2'] }, { key: 'install:b', here: false, installIds: ['b'] }, { key: 'install:c', here: false, installIds: ['c'] }];
    const names = new Map([['install:b', { name: 'MacBook Pro' }], ['install:c', { name: 'Old PC' }]]);
    const seen1 = backupComputersFrom({ groups, names, trailers: { a: iso(60e3), a2: iso(30e3) }, thisComputer: { name: 'Mac mini', lastBackupAt: iso(30e3) } });
    ok(seen1.count === 1 && seen1.computers[0].here && seen1.computers[0].lastBackupAt === iso(30e3), '★ two installs of ONE disk with records are ONE computer; others without a record are not counted', seen1);
    const seen2 = backupComputersFrom({ groups, names, trailers: { a: iso(60e3), b: iso(3600e3) }, thisComputer: { name: 'Mac mini' } });
    ok(seen2.count === 2 && seen2.computers.map((c) => c.name).join() === 'Mac mini,MacBook Pro', '★ a second computer\'s backup record → 2 (Backup counted on BOTH computers)', seen2);
    ok(backupComputersFrom({ groups, names, trailers: {}, thisComputer: { name: 'Mac mini', lastBackupAt: iso(1) } }).count === 1, 'this computer counts once it has backed up (no trailer yet)');
    seam();
    ok(OV.placeSections(two.sections.map((x) => ({ ...x })), { backupCount: 0 }).filter((x) => x.counted).map((x) => x.id).join() === OV.COUNTED.join(), 'counted for everybody: Get started, Your brain, Connect, Agents\' brain; a Shared Brain is a choice');
    ok(two.sections.filter((x) => !x.counted).every((x) => x.state !== 'needs-you' && x.state !== 'checking'), '★ a section that is not counted never needs the person');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4 — Agents\' brain: projects on this computer');
  {
    const ov = (await overview()).body;
    const a = sec(ov, 'agents-brain');
    const inUseIds = a.items.map((i) => i.id);
    ok(inUseIds[0] === 'project:exhibit/exhibit-site' && a.items[0].state === 'needs-you' && a.items[0].mark.kind === 'needs', '★ a project in use with a need is first, To do', inUseIds);
    ok(a.items[0].act && a.items[0].act.target.flow === 'folder' && a.items[0].act.target.args.project === 'exhibit-site' && a.items[0].act.words.simple === 'Set the folder…', 'its ONE action is the first need that has a Setup flow (the folder)', a.items[0].act);
    ok(/^Needs you · first: its folder on Mac mini$/.test(a.items[0].summary.simple), 'its summary: "Needs you · first: its folder on Mac mini" (one word per state, v4.17.1)', a.items[0].summary);
    const fresh = item(a, 'project:harbor/fresh');
    ok(fresh && fresh.group === 'in-use' && fresh.state === 'waiting' && fresh.mark.kind === 'waiting' && fresh.act && fresh.act.copy === 'start-prompt', '★ a project never saved anywhere: in use, "Waiting for its first handoff", Copy the start prompt', fresh);
    ok(a.fold && a.fold.count === 1 && a.fold.items[0].id === 'project:atlas/atlas-maps' && a.fold.items[0].state === 'off', 'an idle project is in the fold, "not in use here"', a.fold);
    ok(/1 more project, not in use here · nothing needed/.test(a.fold.words.simple), 'the fold says it in one line', a.fold.words);
    ok(a.state === 'needs-you' && /in use here · 1 project needs you · 1 project waits for its first handoff$/.test(a.summary.simple), 'the section is Needs you while an in-use project needs a step; a project waiting for its first handoff is NOT counted as needing you (v4.17.0 gate)', a.summary);
    // Waiting only: never Needs you, never ready (the one first-handoff exception).
    seam({ projectUse: { 'exhibit/exhibit-site': false, 'harbor/harbor-app': true, 'atlas/atlas-maps': false }, needs: { ok: true, computing: false, projects: [entry('exhibit', 'exhibit-site', [FOLDER]), entry('harbor', 'harbor-app', []), entry('atlas', 'atlas-maps', [])] } });
    const wo = sec((await overview()).body, 'agents-brain');
    ok(wo.state === 'waiting' && !/need/.test(wo.summary.simple) && /1 project waits for its first handoff/.test(wo.summary.simple), '★ only a project waiting for its first handoff: the section is Waiting — not Needs you, not ready', [wo.state, wo.summary]);
    seam();

    // checking: an in-use project with no kept answer yet
    seam({ needs: { ok: true, computing: true, projects: [entry('harbor', 'harbor-app', [])] }, projectUse: { 'exhibit/exhibit-site': true, 'harbor/harbor-app': true, 'atlas/atlas-maps': false }, });
    let c = sec((await overview()).body, 'agents-brain');
    const ex = item(c, 'project:exhibit/exhibit-site');
    ok(ex.state === 'checking' && ex.summary.simple === 'Checking…', '★ no kept answer yet: "Checking…", never a guessed ready', ex);
    ok(c.state !== 'ready', '…and the section is not ready', c.state);
    // knowledge-only: the domain's own project never needs a folder
    must(await WS.saveWorkingState('atlas', { headline: 'default save', nowState: 'y'.repeat(120), harness: 'claude-code' }), 'atlas default save');
    seam({ projectUse: { 'exhibit/exhibit-site': false, 'harbor/harbor-app': false, 'atlas/atlas-maps': false, 'atlas/atlas': true }, needs: { ok: true, computing: false, projects: [entry('atlas', 'atlas', [FOLDER])] } });
    c = sec((await overview()).body, 'agents-brain');
    const k = item(c, 'project:atlas/atlas');
    ok(k && k.group === 'in-use' && k.mark.kind === 'ready' && k.state === 'ready', '★ a knowledge-only project (the domain\'s own) never carries a folder need', k);
    // idle projects never need a folder, even with a kept folder row
    seam({ projectUse: { 'exhibit/exhibit-site': false, 'harbor/harbor-app': true, 'atlas/atlas-maps': false, 'atlas/atlas': false }, needs: { ok: true, computing: false, projects: [entry('exhibit', 'exhibit-site', [FOLDER]), entry('harbor', 'harbor-app', [])] } });
    c = sec((await overview()).body, 'agents-brain');
    const idle = item(c, 'project:exhibit/exhibit-site');
    ok(idle.group === 'idle' && idle.state === 'off' && idle.mark.count === 0, '★ a project NOT in use here never needs a folder (Set up later, never To do)', idle);
    // snoozed: a snoozed need is not counted (the rule's own fingerprint)
    const { fingerprintOf } = await import('../src/public/next/shared/needs-snooze-rule.js');
    seam({ needs: { ok: true, computing: false, projects: [entry('exhibit', 'exhibit-site', [INS_OLD]), entry('harbor', 'harbor-app', [])] },
      snoozes: [{ key: INS_OLD.snoozeKey, until: new Date(NOW + 86400e3).toISOString(), fingerprint: fingerprintOf({ key: INS_OLD.snoozeKey, word: 'Instructions old' }) }] });
    c = sec((await overview()).body, 'agents-brain');
    const sn = item(c, 'project:exhibit/exhibit-site');
    ok(sn.mark.kind === 'ready' && sn.mark.count === 0 && sn.mark.snoozed === 1 && sn.state === 'ready', '★ a snoozed need is not counted (Pro says "1 snoozed")', sn.mark);
    ok(/1 snoozed/.test(sn.mark.word.pro) && !/snoozed/.test(sn.mark.word.simple), '…Pro says it, Simple does not count it');
    seam();
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§5 — the pure rules: caps and order');
  {
    const P = (i, o = {}) => ({ domain: 'd', project: 'p' + String(i).padStart(2, '0'), inUse: true, savedAnywhere: true, knowledgeOnly: false, lastUsedAt: new Date(NOW - i * 3600e3).toISOString(), lastWriteAt: null, use: null, entry: entry('d', 'p' + String(i).padStart(2, '0'), []), ...o });
    const eleven = Array.from({ length: 11 }, (_, i) => P(i));
    const s = OV.agentsSection(eleven, { now: NOW });
    ok(s.items.length === 8, '★ at most 8 in-use rows', s.items.length);
    const more = s.actions.find((x) => x.id === 'more-in-use');
    ok(more && /and 3 more in use/.test(more.words.simple), '…the rest are ONE action "and 3 more in use · Open Agents\' brain"', more);
    const idle = Array.from({ length: 25 }, (_, i) => P(i, { inUse: false }));
    const si = OV.agentsSection(idle, { now: NOW });
    ok(si.fold.count === 25 && si.fold.items.length === 20 && si.items.length === 0, '★ the idle fold counts 25 and lists 20 (the Pro table cap)', [si.fold.count, si.fold.items.length]);
    const ids = (x) => x.items.concat(x.fold ? x.fold.items : [], x.rest || []).map((i) => i.id).sort().join();
    ok(s.rest.length === 3 && si.rest.length === 5 && ids(s) === eleven.map((p) => `project:d/${p.project}`).sort().join() && si.order.join() === idle.map((p) => `project:d/${p.project}`).join(), '★ v4.20.0: what the caps leave out travels in `rest`, so Setup lists every project; `order` is the projects list\'s own', [s.rest.length, si.rest.length]);
    const mixed = [P(1), P(2, { entry: entry('d', 'p02', [FOLDER]) }), P(3)];
    const so = OV.agentsSection(mixed, { now: NOW, hereName: 'Mac mini' });
    ok(so.items.map((i) => i.id).join() === 'project:d/p02,project:d/p01,project:d/p03', '★ in use with a need first, then ready by last use', so.items.map((i) => i.id));
    ok(OV.agentsSection([], {}).state === 'needs-you' && OV.agentsSection([], {}).summary.simple === 'No projects yet', 'no project: To do, "No projects yet" (ruling §11.2)');
    const placed = OV.placeSections([OV.mkSection('get-started', 'G', { state: 'ready' }), OV.mkSection('team', 'T', { state: 'needs-you' }), OV.mkSection('backup', 'B', { state: 'ready' })], { goals: [], backupCount: 1 });
    ok(OV.overviewCounts(placed).counted === 1, 'pure: Backup with one computer is not counted');
    ok(OV.overviewCounts(OV.placeSections([OV.mkSection('get-started', 'G', { state: 'ready' }), OV.mkSection('backup', 'B', { state: 'ready' })], { goals: [], backupCount: 2 })).counted === 2, 'pure: with two it is');
  }
  // ─────────────────────────────────────────────────────────────────────
  section('§6 — review M5: a harness is on this computer by ITSELF, never by a shared skills folder');
  {
    const skills = { installed: [{ name: 'my-curator' }, { name: 'curator-continuity' }] };
    seam({ machineRows: [
      { id: 'goose', label: 'goose', bridge: { state: 'none' }, skills, files: [] },
      { id: 'opencode', label: 'OpenCode', bridge: { state: 'none' }, skills, files: [] },
      { id: 'antigravity', label: 'Antigravity', bridge: { state: 'none' }, skills, files: [{ present: true, via: 'readAlso' }] },
      { id: 'cursor', label: 'Cursor', bridge: { state: 'none' }, skills, files: [{ present: true, via: 'readAlso' }] },
      { id: 'codex', label: 'Codex', bridge: { state: 'none' }, skills, files: [{ present: true, via: 'own' }] },
      { id: 'zed', label: 'Zed', bridge: { state: 'none' }, skills: { installed: [] }, files: [{ present: true, via: 'own' }] },
    ] });
    const c = sec((await overview()).body, 'connect');
    const ids = c.items.map((i) => i.id);
    ok(!ids.includes('harness:opencode') && !ids.includes('harness:antigravity') && !ids.includes('harness:goose') && !ids.includes('harness:cursor'), '★ skills alone, or a file it only reads also, is not presence (OpenCode, Antigravity, goose, Cursor not listed)', ids);
    ok(!ids.includes('harness:zed'), '★ a harness Setup cannot connect by itself (custom group) is listed only when connected or used here', ids);
    const cx = c.items.find((i) => i.id === 'harness:codex');
    ok(cx && cx.state === 'off' && c.items.every((i) => i.state !== 'needs-you'), '★ found by its own settings file, never connected or used: "Not yet" (off), never ◆ Needs you', c.items.map((i) => i.id + ':' + i.state));
    seam();
  }
  // ─────────────────────────────────────────────────────────────────────
  section('§6a — v4.26.0: what waits in a project’s folder keeps every fact on its way to Setup');
  {
    const it = (commit) => OV.withNeeds({ id: 'project:work/x' }, { needs: [], commit }, { inUse: true, folderSet: true }).commit;
    ok(JSON.stringify(it({ folder: 'x', files: ['CLAUDE.md'], local: true })) === '{"folder":"x","files":["CLAUDE.md"],"local":true}', '★ a project with no remote: Setup is told so, and never says “sends it to GitHub”', it({ folder: 'x', files: ['CLAUDE.md'], local: true }));
    ok(it({ folder: 'x', files: ['CLAUDE.md'], ask: true }).ask === true && !('local' in it({ folder: 'x', files: ['CLAUDE.md'], ask: true })), 'one with a remote: GitHub is asked first');
  }
  section('§6b — v4.19.0: a Team project from Backup without its GitHub token here');
  {
    seam({ teamSeats: new Map([['harbor/harbor-app', 'missing'], ['atlas/atlas-maps', 'apart']]) });
    const ov = (await overview()).body; const s = sec(ov, 'agents-brain'); const all = [...s.items, ...((s.fold && s.fold.items) || [])];
    const { leftModel } = await import('../src/public/next/views/setup/left.js');
    const of = (id) => all.find((i) => i.id === 'project:' + id) || {};
    const items = leftModel(ov, {}).items.filter((i) => i.group === 'team-token');
    ok(of('harbor/harbor-app').teamToken === 'missing' && of('atlas/atlas-maps').teamToken === 'apart' && !('teamToken' in of('exhibit/exhibit-site')), '★ the overview says which projects wait for a token, in use here or not', all.map((i) => [i.id, i.teamToken]));
    ok(items.length === 1 && items[0].key === 'project:harbor/harbor-app' && items[0].target.flow === 'team', '★ one thing left in Setup; “Not on this computer” is none', items);
    // The rail's Home figure and Home's band count the same rows: two projects waiting for a token are two on both.
    seam({ teamSeats: new Map([['harbor/harbor-app', 'missing'], ['exhibit/exhibit-site', 'missing']]) });
    const ov2 = (await overview()).body; const left2 = leftModel(ov2, {});
    const { homeLevels, needsCount } = await import('../src/public/next/views/home/model.js');
    const lv = homeLevels([], left2); const seats = lv.amber.filter((r) => /token/i.test(r.detail || r.title || ''));
    ok(left2.items.filter((i) => i.group === 'team-token').length === 2 && lv.badge === needsCount(lv.red) + needsCount(lv.amber) && lv.badge >= 2 && seats.length === 2 && lv.badge === lv.red.length + lv.amber.length, '★ two projects without the token: the rail\'s Home figure is the rows the band shows, never fewer', [lv.badge, lv.amber.length, seats.length]);
    seam();
  }
  // ─────────────────────────────────────────────────────────────────────
  section('§7 — owner decision M8: an upgrading user who already works gets no new ◆');
  {
    seam({ envKey: false });
    let ov = (await overview()).body;
    const key0 = sec(ov, 'get-started').items.find((i) => i.id === 'api-key');
    seam({ envKey: true });
    ov = (await overview()).body;
    const key1 = sec(ov, 'get-started').items.find((i) => i.id === 'api-key');
    ok(key0.state === 'needs-you' && key1.state === 'ready', '★ a key in .env counts as set (Get started: API key)', [key0.state, key1.state]);
    const yb = sec(ov, 'your-brain');
    ok(yb.state === 'ready' && (yb.items.find((i) => i.id === 'ask') || { state: 'off' }).state === 'off', '★ pages without an in-app conversation are a working brain; "Ask your brain" is offered, never a need', [yb.state, yb.items.map((i) => i.id + ':' + i.state)]);
    seam({ envKey: true, sessions: [{ sid: 's1', client: 'claude-code', app: null, pid: 1, firstAt: NOW - 3600e3, lastAt: NOW - 60e3, projects: new Set(['exhibit-site']), lastProject: 'exhibit-site', saveAts: [NOW - 60e3], calls: 3 }] });
    const c = sec((await overview()).body, 'connect');
    ok(c.state === 'ready' && /already use The Curator/.test(c.summary.simple), '★ "no agent connected" alone is not ◆ for someone whose agents already talk to The Curator here', [c.state, c.summary]);
    seam({ envKey: false });
    const c0 = sec((await overview()).body, 'connect');
    ok(c0.state === 'needs-you', 'CONTROL: no session and nothing connected → Connect still needs a step', c0.state);
    seam();
  }
  // ─────────────────────────────────────────────────────────────────────
  section('§8 — v4.26.1: an open Setup reads every project once a minute, not four times');
  {
    const w0 = WS.__projectWalks();
    const ov = (await overview()).body;
    const w1 = WS.__projectWalks();
    ok(w1.full - w0.full === 1, '★ one overview walks every project\'s folders ONCE; Agents\' brain, its Team seats, GitHub access and Orchestrate share the reading', [w0, w1]);
    const names = (o) => { const s = sec(o, 'agents-brain'); return [...s.items, ...((s.fold && s.fold.items) || [])].filter((i) => i.kind === 'project').map((i) => i.id).sort().join(); };
    must(await WS.createProject('atlas', 'atlas-later'), 'create atlas-later');
    const ov2 = (await overview()).body;
    ok(!names(ov).includes('atlas-later') && names(ov2).includes('project:atlas/atlas-later'), '★ nothing is kept from one overview to the next: a project made in between is in the next', names(ov2));
    const chats = path.join(DOM, 'harbor', 'conversations');
    const ask = (o) => sec(o, 'your-brain').items.some((i) => i.id === 'ask');
    mkdirSync(chats, { recursive: true });
    writeFileSync(path.join(chats, '11111111-1111-4111-8111-111111111111.json'), JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', title: 'A question', createdAt: iso(1000), messages: [] }));
    ok(ask(ov2) && !ask((await overview()).body), 'one conversation, in a domain that is not the first: "Ask your brain" is no longer offered');
  }
} finally {
  server.close();
  R.__setSetupDeps(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-overview-v2: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

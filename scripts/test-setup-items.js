#!/usr/bin/env node
/**
 * test-setup-items.js — OFFLINE. v4.17.0 package B, contract §3.4 and §3.6:
 *
 *   GET /api/setup/connect/item?id=<itemId>   one item's drill-in rows
 *   GET /api/setup/connect/travel?project=…   "How it travels"
 *
 *   §1 the id grammar: unknown → 400 bad_request; valid but gone → 200
 *      {ok:false, reason:"item_gone", words}; sameSiteOnly; one key only.
 *   §2 rows per kind, with the fixed ids (project, harness, domain,
 *      sharedbrain, backup) over a real world (a real git repo for the
 *      project's folder); content-free in Simple (a path only in Pro words).
 *   §3 travel: lane null, the project's git state, a bad project → 400.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-items-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
for (const d of ['exhibit', 'harbor']) {
  mkdirSync(path.join(DOM, d, 'wiki', 'entities'), { recursive: true });
  mkdirSync(path.join(DOM, d, 'raw'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
  writeFileSync(path.join(DOM, d, 'wiki', 'entities', 'a.md'), '# A\n');
}
writeFileSync(path.join(DOM, 'exhibit', 'raw', 'source.md'), 'x');

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const { STATES } = await import('../src/brain/setup-check.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const must = (r, what) => { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; };

must(await WS.createProject('exhibit', 'exhibit-site'), 'create');
must(await WS.saveWorkingState('exhibit', { project: 'exhibit-site', headline: 'h', nowState: 'n'.repeat(120), harness: 'claude-code' }), 'save');
must(await WS.createProject('harbor', 'fresh'), 'create fresh');
// The project's folder: a real git repository with CLAUDE.md committed and AGENTS.md not.
const REPO = path.join(TMP, 'code', 'exhibit-site');
mkdirSync(REPO, { recursive: true });
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_CONFIG_NOSYSTEM: '1', HOME: TMP };
const git = (...a) => execFileSync('git', ['-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...a], { cwd: REPO, env: ENV, stdio: 'ignore' });
git('init');
writeFileSync(path.join(REPO, 'CLAUDE.md'), '# exhibit-site\n');
git('add', 'CLAUDE.md');
git('commit', '-m', 'one');
writeFileSync(path.join(REPO, 'AGENTS.md'), '# agents\n');
cfg.setProjectRepo('exhibit', 'exhibit-site', REPO);

const NOW = Date.now();
const iso = (ms) => new Date(NOW - ms).toISOString();
const CONN = '5b1f8c1e-1111-4222-8333-944455556666';
R.__setSetupDeps({
  usage: { used: { 'claude-code': iso(7200e3) }, started: {} }, sessions: [], now: NOW,
  machineRows: [{ id: 'claude-code', label: 'Claude Code', bridge: { state: STATES.OK }, skills: { installed: [{ name: 'my-curator' }] }, files: [] },
    { id: 'antigravity', label: 'Antigravity', bridge: { state: 'fix' }, skills: { installed: [] }, files: [] }],
  computer: { name: 'Mac mini', named: true, platform: 'darwin' },
  backup: { configured: true, lastBackupAt: iso(180e3), autoBackup: true, repoUrl: 'github.com/example/knowledge-backup', computers: [{ name: 'Mac mini', here: true, lastBackupAt: iso(180e3) }, { name: 'MacBook Pro', here: false, lastBackupAt: iso(3 * 86400e3) }] },
  projectUse: { 'exhibit/exhibit-site': true },
  needs: { ok: true, computing: false, projects: [{ slug: 'exhibit-site', domain: 'exhibit', needs: [], checkedAt: iso(60e3), inUse: true }] },
  snoozes: [],
  sharedBrains: [{ id: CONN, label: 'Harbor team', local_domains: ['harbor'], last_pull_at: iso(7200e3), token_refused: true }],
  syncJob: null,
  // v4.18.0: the fast lane pinned OFF, so Backup's lane row is deterministic (never this computer's real lane).
  laneStatus: { on: false, state: 'off' },
});

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/api/setup/connect`;
const get = async (u, headers = {}) => { const r = await fetch(base + u, { headers }); return { status: r.status, body: await r.json() }; };
const item = (id) => get('/item?id=' + encodeURIComponent(id));
const isW = (w) => !!w && typeof w.simple === 'string' && typeof w.pro === 'string';
const rowShape = (r) => ['id', 'state', 'words', 'route', 'act'].every((k) => Object.hasOwn(r, k)) && isW(r.words);

try {
  section('§1 — the grammar, gone, the guard');
  {
    for (const bad of ['', 'project:a', 'project:a/b/c', 'domain:../x', 'harness:', 'whatever', 'project:-a/b', 'domain:a b']) {
      const r = await item(bad);
      ok(r.status === 400 && r.body.reason === 'bad_request', `"${bad}" → 400 bad_request`, r);
    }
    const gone = await item('project:exhibit/nope');
    ok(gone.status === 200 && gone.body.ok === false && gone.body.reason === 'item_gone' && gone.body.words.simple === 'That project is no longer listed.', '★ a valid id that is gone → 200 {ok:false, item_gone, words}', gone.body);
    ok((await item('domain:nope')).body.reason === 'item_gone' && (await item('sharedbrain:nope')).body.reason === 'item_gone' && (await item('harness:codex')).body.reason === 'item_gone', 'gone for every kind');
    ok((await get('/item?id=backup&x=1')).status === 400, 'one key only');
    const xs = await get('/item?id=backup', { 'Sec-Fetch-Site': 'cross-site' });
    ok(xs.status === 403, '★ a declared cross-site read → 403 (sameSiteOnly)', xs);
  }

  section('§2 — rows per kind');
  {
    const p = (await item('project:exhibit/exhibit-site')).body;
    const ids = p.rows.map((r) => r.id);
    ok(p.ok && p.kind === 'project' && p.rows.every(rowShape), 'project: every row has the DetailRow shape', p);
    ok(ids.join() === 'folder,file:CLAUDE.md,file:AGENTS.md,harness:claude-code,harness:antigravity,first-handoff,brief,read-token', '★ project rows in the fixed order: folder · files · harnesses here · first-handoff · brief · read-token', ids);
    const claude = p.rows.find((r) => r.id === 'file:CLAUDE.md');
    const agents = p.rows.find((r) => r.id === 'file:AGENTS.md');
    ok(claude.route.route === 'git' && claude.route.state === 'ok' && /Z$/.test(claude.route.at), '★ a committed file: route git, WHEN = its last commit', claude.route);
    ok(agents.route.route === 'git' && agents.route.state === 'untracked', '★ a file never committed: "not in the repository yet" (A13 c)', agents.route);
    ok(claude.state === 'needs-you' && claude.act && claude.act.target.flow === 'instructions', 'a file with no Curator section → To do, the instructions flow', claude);
    ok(p.rows.find((r) => r.id === 'folder').state === 'ready', 'the folder is set');
    ok(p.rows.find((r) => r.id === 'first-handoff').route.route === 'curator' && p.rows.find((r) => r.id === 'brief').state === 'info', 'the first handoff travels by The Curator; the brief is info only (never a need)');
    ok(p.actions[0].id === 'open-page' && p.actions[0].href === '#/agents/exhibit/exhibit-site', '"Open the page" is the secondary link');
    ok(!JSON.stringify(p.rows.map((r) => r.words.simple)).includes(TMP), 'content-free: no path in Simple words');
    const fresh = (await item('project:harbor/fresh')).body;
    ok(fresh.rows.find((r) => r.id === 'first-handoff').state === 'waiting' && fresh.rows.find((r) => r.id === 'first-handoff').act.copy === 'start-prompt', 'a project never saved: "Waiting for its first handoff", Copy the start prompt', fresh.rows.find((r) => r.id === 'first-handoff'));

    const h = (await item('harness:claude-code')).body;
    ok(h.ok && h.rows.map((r) => r.id).join() === 'mcp,skills,last-call,last-save,runs' && h.rows.every(rowShape), '★ harness rows: mcp · skills · last-call · last-save · runs', h.rows.map((r) => r.id));
    ok(h.rows[0].facts.where === 'settings' && h.rows[0].state === 'ready' && Array.isArray(h.rows[4].facts.runs), 'mcp says where (settings); runs are listed', h.rows[0].facts);
    const ag = (await item('harness:antigravity')).body;
    ok(ag.rows[0].state === 'needs-you' && ag.rows[0].act.target.flow === 'harness' && ag.rows[1].state === 'needs-you', 'a harness found but not connected: To do, Connect Antigravity', ag.rows.slice(0, 2));

    const d = (await item('domain:exhibit')).body;
    ok(d.ok && d.rows.map((r) => r.id).join() === 'pages,folder,backup,sources,projects' && d.rows.every(rowShape), '★ domain rows: pages · folder · backup · sources · projects', d.rows.map((r) => r.id));
    ok(d.rows.find((r) => r.id === 'backup').route.route === 'curator' && d.rows.find((r) => r.id === 'sources').words.simple === '1 source', 'backup travels by The Curator; 1 source', d.rows);

    const sb = (await item('sharedbrain:' + CONN)).body;
    ok(sb.ok && sb.rows.map((r) => r.id).join() === 'members,last-update,token,shares,send-get' && sb.rows.every(rowShape), '★ sharedbrain rows: members · last-update · token · shares · send-get', sb.rows.map((r) => r.id));
    const tok = sb.rows.find((r) => r.id === 'token');
    ok(tok.state === 'needs-you' && tok.act.target.flow === 'sb-token' && tok.never_pro === true, 'a refused token: To do, the token flow, never Pro-only', tok);

    const b = (await item('backup')).body;
    // v4.18.0: the fast lane's row ("Keep your computers in step") sits right after automatic backup —
    // both say how things move without a press — and before the computers it moves things between.
    ok(b.ok && b.rows.map((r) => r.id).join() === 'repository,last-backup,automatic,lane,computers,add-computer' && b.rows.every(rowShape), '★ backup rows: repository · last-backup · automatic · lane · computers · add-computer', b.rows.map((r) => r.id));
    const laneRow = b.rows.find((r) => r.id === 'lane');
    ok(laneRow && laneRow.state === 'off' && laneRow.act && laneRow.act.target && laneRow.act.target.flow === 'lane', 'the lane row is present while Backup is connected; off → Turn on… opens the lane flow', laneRow);
    const comps = b.rows.find((r) => r.id === 'computers');
    ok(comps.facts.computers.length === 2 && /as of its backup/.test(comps.words.pro), 'computers: each with "as of its backup …"', comps);
    ok(!/github\.com/.test(JSON.stringify(b.rows.map((r) => r.words.simple))) && /github\.com/.test(JSON.stringify(b.rows.map((r) => r.words.pro))), 'the repository URL only in Pro words');
    const key = (await item('api-key')).body;
    ok(key.ok && key.rows.length === 1 && key.rows[0].id === 'api-key', 'a fixed item (api-key) answers its own row');
  }

  section('§3 — travel');
  {
    const t = (await get('/travel')).body;
    ok(t.ok && t.lane && t.lane.on === false && t.lane.state === 'off' && t.here.name === 'Mac mini' && t.others.length === 1 && t.others[0].name === 'MacBook Pro' && t.others[0].via === 'backup' && t.others[0].laneAt === null, '★ travel: lane {on:false} until the fast lane is on (v4.18.0), here, the other computer as of its backup (via backup, no laneAt)', t);
    ok(/last seen 3 days ago/.test(t.appClosedNote.simple), 'it says when the other computer was last seen', t.appClosedNote);
    ok(t.lanes[0].state === 'ok' && t.lanes[0].moved === null, 'no event in this process → no motion');
    const tp = (await get('/travel?project=exhibit/exhibit-site')).body;
    ok(tp.lanes[1].route === 'git' && tp.lanes[1].state === 'untracked', '★ with a project: the git lane says its files\' state (AGENTS.md not in the repository yet)', tp.lanes[1]);
    ok((await get('/travel?project=../x')).status === 400 && (await get('/travel?project=a')).status === 400 && (await get('/travel?x=1')).status === 400, 'a bad project or key → 400');
    ok((await get('/travel', { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'sameSiteOnly');
  }
} finally {
  server.close();
  R.__setSetupDeps(null);
  rmSync(TMP, { recursive: true, force: true });
}

{
  // review m6: ONE word per state in Setup — a ready row and a ready item read "Done" (the section's word), never "Ready" beside it.
  const IT = await import('../src/public/next/views/setup/items.js');
  const PG = await import('../src/public/next/views/setup/page.js');
  ok(IT.detailRow({ id: 'mcp', state: 'ready', words: { simple: 'Connected · settings entry', pro: 'x' } }, { pro: false }).word === 'Done', 'review m6: a ready drill-in row says "Done"');
  const html = PG.panelHtml({ v: 2, ok: true, ready: 1, counted: 1, sections: [{ id: 'connect', title: 'Connect your AI agent', place: 'main', counted: true, state: 'ready', summary: { simple: '1 connected', pro: '1' },
    items: [{ id: 'harness:codex', kind: 'harness', state: 'ready', title: { simple: 'Codex', pro: 'codex' }, summary: { simple: 'Connected · settings entry', pro: 'x' }, mark: null, route: null, use: null, act: null }], actions: [] }] },
  { pro: false, open: 'connect', view: { section: 'connect', kind: 'list' } });
  ok(/Done/.test(html) && !/>Ready</.test(html), 'review m6: the Connect list says "Done" for a ready harness, as the project\'s item does', (html.match(/kit-mk-word[^>]*>[^<]*/g) || []).join(' | '));
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-items: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

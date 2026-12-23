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
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, cpSync } from 'node:fs';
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
const DEPS = {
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
};
R.__setSetupDeps(DEPS);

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
    ok(ids.join() === 'folder,file:CLAUDE.md,file:AGENTS.md,harness:claude-code,harness:antigravity,first-handoff,brief', '★ project rows in the fixed order: folder · files · harnesses here · first-handoff · brief', ids);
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
    ok(ag.rows[0].state === 'needs-you' && ag.rows[0].act.target.flow === 'harness' && ag.rows[1].state === 'update' && ag.rows[1].words.simple === 'No skills' && ag.rows[1].act.target.flow === 'skills', 'a harness found but not connected: To do, Connect Antigravity', ag.rows.slice(0, 2));

    // v4.21.0 (owner picture: "No entry for The Curator" beside a green "Last call 4 days ago"): the terminal
    // Claude Code named only in the Claude app's file. A call under the name claude-code is the Claude app's
    // Code tab as much as the terminal's: never a ✓ for the terminal; its own Connect stays.
    {
      const was = DEPS.machineRows[0].bridge;
      DEPS.machineRows[0].bridge = { state: 'none', word: 'not connected in the terminal', via: 'readAlso', appOnly: true };
      try {
        const t = (await item('harness:claude-code')).body;
        const lc = t.rows.find((r) => r.id === 'last-call');
        ok(lc.state === 'off' && /^A call named Claude Code, /.test(lc.words.simple) && /Code tab calls under the same name/.test(lc.words.pro), '★ app-only terminal: a call named Claude Code is never the terminal\'s ✓', lc);
        ok(t.rows[0].state === 'needs-you' && t.rows[0].act && t.rows[0].act.target.flow === 'harness' && t.rows[0].act.target.args.harness === 'claude-code' && t.actions.some((x) => x.id === 'connect'), '…and its own Connect Claude Code stays (never the Claude app\'s)', t.rows[0]);
      } finally { DEPS.machineRows[0].bridge = was; }
      const back = (await item('harness:claude-code')).body.rows.find((r) => r.id === 'last-call');
      ok(back.state === 'ready', 'control: with its own entry, the same call is its Last call ✓', back);
    }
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
    ok(b.ok && b.rows.map((r) => r.id).join() === 'repository,last-backup,automatic,lane,computers' && b.rows.every(rowShape), '★ backup rows: repository · last-backup · automatic · lane · computers (no “add a computer” once Backup knows two: v4.19.0 F6)', b.rows.map((r) => r.id));
    const laneRow = b.rows.find((r) => r.id === 'lane');
    ok(laneRow && laneRow.state === 'off' && laneRow.act && laneRow.act.target && laneRow.act.target.flow === 'lane', 'the lane row is present while Backup is connected; off → Turn on… opens the lane flow', laneRow);
    const comps = b.rows.find((r) => r.id === 'computers');
    ok(comps.facts.computers.length === 2 && /as of its backup/.test(comps.words.pro), 'computers: each with "as of its backup …"', comps);
    ok(!/github\.com/.test(JSON.stringify(b.rows.map((r) => r.words.simple))) && /github\.com/.test(JSON.stringify(b.rows.map((r) => r.words.pro))), 'the repository URL only in Pro words');
    const IT = await import('../src/public/next/views/setup/items.js');
    const last = IT.drillModel(b).rows.find((r) => r.id === 'last-backup');
    ok(last.sub === '3 min ago' && last.route.words.pro === 'via Backup', '★ F8: “Last backup” says its time once, as an age, in Pro too', [last.sub, last.route]);
    const RAW = /\d{4}-\d{2}-\d{2}T\d{2}:/;
    for (const id of ['project:exhibit/exhibit-site', 'harness:claude-code', 'harness:antigravity', 'domain:exhibit', 'sharedbrain:' + CONN, 'backup', 'api-key']) {
      const said = IT.drillModel((await item(id)).body).rows.map((r) => [r.title, r.sub, r.route ? r.route.words.pro : ''].join(' · '));
      ok(said.length > 0 && !said.some((t) => RAW.test(t)), '★ F8: no raw time in Pro · ' + id.split(':')[0], said.filter((t) => RAW.test(t)));
    }
    const ovSaid = JSON.stringify((await get('/overview')).body.sections.flatMap((s) => [s.summary].concat((s.items || []).flatMap((i) => [i.title, i.summary, i.use]))));
    ok(!RAW.test(ovSaid), '★ F8: nor in the overview’s own words', (RAW.exec(ovSaid) || [])[0]);
    const key = (await item('api-key')).body;
    ok(key.ok && key.rows.length === 1 && key.rows[0].id === 'api-key', 'a fixed item (api-key) answers its own row');
  }

  section('§2b — F17: a save from this computer is proof of a session (v4.19.0)');
  {
    const IT = await import('../src/public/next/views/setup/items.js');
    const setupJs = await import('../src/routes/setup.js');
    // Antigravity as it is in the field: connected, its skills here, and NO client label of
    // its own in the usage log (its connection says "other"), so no stamp ever names it.
    const row = { id: 'antigravity', label: 'Antigravity', bridge: { state: STATES.OK }, skills: { installed: [{ name: 'my-curator' }] }, files: [] };
    const base = { usage: { used: {}, started: {} }, sessions: [], now: Date.now(), machineRows: [row], projectUse: { 'exhibit/exhibit-site': true },
      computer: { name: 'Reading room', named: true, platform: 'darwin' }, backup: { configured: false }, needs: { ok: true, computing: false, projects: [] }, snoozes: [], sharedBrains: [], syncJob: null, laneStatus: { on: false, state: 'off' } };
    const agOf = async () => { const ov = (await get('/overview')).body; return ov.sections.find((s) => s.id === 'connect').items.find((i) => i.id === 'harness:antigravity'); };
    // v4.23.0: the precise words are the page's "Technical details" (`tech`); the row says the plain ones.
    const precise = (x) => x.tech || x.sub;
    const factOf = async () => IT.drillModel((await item('project:exhibit/exhibit-site')).body).rows.find((r) => r.id === 'harness:antigravity');
    R.__setSetupDeps(base);
    const before = await factOf();
    ok(before.kind === 'waiting' && precise(before) === 'Settings entry found · no session here yet', 'control: no save, no session → still waiting', before);
    // v4.22.0 (C1 F4, F1): connected and not heard from since: how to restart it and what to ask; its other file's old entry with what to do.
    const lastOf = async () => IT.drillModel((await item('harness:antigravity')).body).rows;
    const TRY = 'Restart Antigravity (in the CLI, /mcp reloads the config). Then ask it: “list my domains”.';
    ok((await agOf()).tryIt.text === TRY && (await lastOf()).find((r) => r.id === 'last-call').sub.includes(TRY), '★ connected, never heard from: “restart it, then ask it” in the list’s facts and on its own item', [(await agOf()).tryIt, (await lastOf())]);
    R.__setSetupDeps({ ...base, machineRows: [{ ...row, bridge: { state: STATES.OK, strays: [{ file: '/x', display: '~/x', text: 'STRAY SENTENCE' }] } }] });
    ok((await agOf()).strays.join() === 'STRAY SENTENCE' && (await lastOf()).some((r) => /STRAY SENTENCE/.test(r.sub)), '★ an old entry in another of its files is said in both', await lastOf());
    R.__setSetupDeps(base);
    must(await WS.saveWorkingState('exhibit', { project: 'exhibit-site', scope: 'antigravity', headline: 'h2', nowState: 'n'.repeat(120), harness: 'antigravity' }), 'antigravity save');
    R.__setSetupDeps({ ...base, now: Date.now() });
    const after = await factOf();
    ok(after.kind === 'ready' && precise(after) === 'Settings entry found · it saved here · 1 of 2 skills', '★ after its save from here: ready, on Setup’s project page', after);
    ok((await agOf()).state === 'ready' && /just now/.test((await agOf()).use.simple), '★ …and in Setup’s list (“last asked just now”)', await agOf());
    const tool = { id: 'antigravity' };
    const pairs = (await WS.listWorkingScopes('exhibit', { project: 'exhibit-site', withSaveTimes: true })).scopes;
    await setupJs.attachInUse({ project: 'exhibit-site', pairs, machineIds: [WS.machineId()], result: { tools: [tool], toFix: [] }, facts: { sessions: [], open: [], connected: [] }, now: Date.now() });
    ok(tool.use.inUse === true && tool.use.why === 'saved', 'the project page reads the SAME save (why: saved), so the two screens agree', tool.use);
    const h = IT.drillModel((await item('harness:antigravity')).body).rows.find((r) => r.id === 'last-call');
    ok(h.sub === 'Just now', 'its own item: last call just now, never “No call from it yet”', h);
    ok((await agOf()).tryIt === undefined, '★ …and “restart it and try” is gone by itself', await agOf());
    {
      // Connected AGAIN by Setup after that save: the running app still holds its old settings until it is restarted.
      const { appendRun, removeRun } = await import('../src/brain/setup-install/runs.js');
      const runId = '20261222T100000Z-abc123';
      appendRun({ runId, kind: 'apply', at: new Date(Date.now() + 60000).toISOString(), complete: true, items: [{ part: 'mcp', harness: 'antigravity', outcome: 'written' }] });
      ok(!!(await agOf()).tryIt, 'connected again: it is asked again, whatever it saved before', await agOf());
      removeRun(runId, 'apply');
      ok((await agOf()).tryIt === undefined, 'control: without that run it is not');
    }
    const cl = (await get('/checklist?harness=antigravity&role=build&domain=exhibit&project=exhibit-site')).body;
    ok(cl.rows[0].id === 'mcp' && cl.rows[0].state === 'ready', 'the Connect checklist takes the same proof', cl.rows[0]);
    const late = (await get('/checklist?harness=antigravity&role=build&domain=exhibit&project=exhibit-site&since=' + encodeURIComponent(new Date(Date.now() + 1000).toISOString()))).body;
    ok(late.rows[0].state === 'waiting', '…but after a new Connect it still waits for what comes after it', late.rows[0]);
    // A session seen by its parent app proves it too, with no save.
    R.__setSetupDeps({ ...base, now: Date.now(), machineRows: [{ ...row, id: 'opencode', label: 'OpenCode' }], sessions: [{ sid: 'x', client: 'other', app: 'opencode', projects: [], saveAts: [], firstAt: Date.now() - 5000, lastAt: Date.now() - 4000, calls: 1 }] });
    const oc = IT.drillModel((await item('project:exhibit/exhibit-site')).body).rows.find((r) => r.id === 'harness:opencode');
    ok(oc.kind === 'ready' && /a session was seen here/.test(precise(oc)), 'a session named by its parent app is seen', oc);
    // Nothing said twice, no id, no code.
    R.__setSetupDeps({ ...base, now: Date.now(), machineRows: [row, { id: 'claude-desktop', label: 'Claude app (chat)', bridge: { state: STATES.OK }, skills: {}, files: [] }, { id: 'codex', label: 'Codex', bridge: { state: 'none' }, skills: { installed: [] }, files: [{ present: true, via: 'own' }] }] });
    const rows = IT.drillModel((await item('project:exhibit/exhibit-site')).body).rows;
    const bad = rows.filter((r) => [r.sub, r.tech].some((t) => /claude-desktop|my-curator entry|\bblock\b/.test(t) || t.toLowerCase().includes(r.title.toLowerCase() + ' ·') || (/^(harness|file):/.test(r.id) && t.toLowerCase().includes(r.title.toLowerCase()))));
    ok(rows.length >= 7 && bad.length === 0, '★ the row and its technical line say each fact once: no id, no code, no name again', bad.map((r) => r.title + ' · ' + r.sub));
    ok(precise(rows.find((r) => r.id === 'harness:codex')) === 'Its settings file has no entry for The Curator', 'Codex, not connected: plain words');
    // "3 agents" beside "Agent harnesses 2": the agents of every computer against the harnesses here — said.
    const orch = async () => (await OV.orchestrateItems()).find((i) => i.id === 'orchestrate:exhibit/exhibit-site').summary.simple;
    ok(await orch() === '2 agents use this project', 'orchestrate: two agents, both here', await orch());
    const mine = path.join(DOM, 'exhibit', 'state');
    const dirs = readdirSync(mine, { recursive: true }).map(String).filter((p) => p.split(path.sep).pop() === WS.machineId());
    const codexAway = dirs.find((p) => /claude-code|main/.test(p)) || dirs[0];
    cpSync(path.join(mine, codexAway), path.join(mine, path.dirname(codexAway), 'other-mac-9f8e7d'), { recursive: true });
    ok(await orch() === '3 agents use this project, on 2 computers', '★ a third agent on another computer: the words say it', [await orch(), dirs]);
    R.__setSetupDeps(DEPS);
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
  ok(IT.detailRow({ id: 'mcp', state: 'ready', words: { simple: 'Connected · settings entry', pro: 'x' } }, { pro: false }).word === 'Done', 'review m6: a ready drill-in row says "Done"');
}

{
  // v4.19.1: a project's page in Setup lists every agent harness here (a cut after six rows hid two of five without a word).
  const IT = await import('../src/public/next/views/setup/items.js');
  const row = (id, state, words) => ({ id, state, words: { simple: words, pro: words } });
  const agents = ['Claude app', 'Claude Code (terminal)', 'Codex', 'Antigravity', 'OpenCode'];
  const ans = (extra = []) => ({ ok: true, id: 'project:exhibit/exhibit-site', kind: 'project', title: { simple: 'exhibit-site', pro: 'exhibit-site' }, actions: [], rows: [row('folder', 'ready', 'Project folder set'),
    row('file:CLAUDE.md', 'ready', 'Curator section up to date'), row('file:AGENTS.md', 'ready', 'Curator section up to date'), ...agents.map((a, i) => row('harness:h' + i, i === 4 ? 'off' : 'ready', a + ' · x')), ...extra] });
  const { projectParts } = await import('../src/public/next/views/setup/wide.js');
  // v4.24.0: "Prepare the folder" has its door on the project, in the folder's own row; a folder that is set keeps Change….
  {
    const tgt = { section: 'agents-brain', item: 'project:exhibit/exhibit-site', flow: 'folder', args: { domain: 'exhibit', project: 'exhibit-site' } };
    const a = ans(); a.rows[0] = { ...row('folder', 'needs-you', 'Choose the project’s folder'), act: { words: { simple: 'Set the folder…', pro: 'Set the folder…' }, target: tgt } };
    const presses = IT.drillModel(a).rows.filter((r) => r.act);
    ok(presses.length === 1 && presses[0].id === 'folder' && presses[0].act.words === 'Prepare the folder…' && presses[0].act.target.flow === 'prepare' && presses[0].act.target.args.project === 'exhibit-site', 'no folder: one row, one press, “Prepare the folder…”', presses.map((r) => r.act));
    ok(IT.drillModel(ans()).rows[0].act.target.flow === 'folder', 'a folder that is set: Change… opens the folder step only');
  }
  const line = { key: 'project:exhibit/exhibit-site', kind: 'project', word: 'Ready' };
  for (const pro of [false, true]) {
    const of = (extra) => projectParts(IT.drillModel(ans(extra), { pro }), line, null, pro).map((f) => f.title);
    const all = of([row('first-handoff', 'ready', 'First handoff saved'), row('brief', 'info', 'A brief is saved')]);
    ok(JSON.stringify(all) === JSON.stringify(['Project folder', 'Agent instructions', ...agents]), (pro ? 'Pro' : 'Simple') + ': ★ a project’s page names its folder, its instructions and all five agents, and nothing that belongs to the project’s own page', all);
    ok(of([row('first-handoff', 'waiting', 'Waiting for its first handoff')]).includes('First handoff'), (pro ? 'Pro' : 'Simple') + ': a first handoff still waited for stays');
  }
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-items: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

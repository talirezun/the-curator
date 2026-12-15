#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (CONTRACT-v4190 §10, owner's decision F14): reading a
 * project here is enough to continue it. The SERVER's half: which calls count,
 * who is credited, how long it is kept, and one answer on every surface.
 *
 *   §1 which calls count        §2 who is credited (every row of the table)
 *   §3 the log is trimmed, the read stays; Remove forgets; a bad file is left alone
 *   §4 one read, no save: the project page, the sidebar, Home's needs and Setup's overview say the same
 *   §5 one name in two domains: two projects, on all four
 *   §6 a read creates no need; a GET writes nothing
 *   §7 (F19) an old instruction section: amber on every surface only when it can stop an agent
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { fingerprint } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const TMP = mkdtempSync(path.join(os.tmpdir(), 'project-reads-'));
process.on('exit', () => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ } });
const UD = path.join(TMP, 'ud'); const HOME = path.join(TMP, 'home'); const DOM = path.join(TMP, 'domains');
for (const d of [UD, HOME, DOM]) mkdirSync(d, { recursive: true });
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_SETUP_HOME: HOME, CURATOR_TEST_INSTALL_HOME: HOME, CURATOR_NO_OPEN: '1' });
for (const d of ['work', 'home']) {
  mkdirSync(path.join(DOM, d, 'wiki'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`); writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
}
const IU = await import('../src/brain/in-use.js');
const PR = await import('../src/brain/project-reads.js');
const WS = await import('../src/brain/working-state.js');
const { getMcpUsageLogPath } = await import('../src/brain/paths.js');
const LOG = getMcpUsageLogPath();
const NOW = Date.now();
const ago = (min) => new Date(NOW - min * 60000).toISOString();
let n = 0;
const sid = () => (++n).toString(16).padStart(12, '0');
/** One session: its line, and calls [tool, domain, project, min ago, extra]. */
const sess = (who, calls) => { const s = sid(); return [...(who === null ? [] : [{ ts: ago(500), ev: 'session', sid: s, ...who }]), ...calls.map(([tool, domain, project, min, x = {}]) => ({ ts: ago(min), tool, domain, ok: true, refused: false, ms: 5, sid: s, project, ...x }))]; };
const write = (...lists) => writeFileSync(LOG, lists.flat().map((l) => JSON.stringify(l)).join('\n') + '\n');
const readsOf = async (connected) => PR.projectReadsHere({ connected });
const CODEX = { client: 'codex', app: 'other' };

section('§1 which calls count');
for (const [label, call, want] of [
  ['get_project_context', ['get_project_context', 'work', 'site', 5], true],
  ['get_working_state', ['get_working_state', 'work', 'site', 5], true],
  ['a refused read', ['get_project_context', 'work', 'site', 5, { ok: false, refused: true }], false],
  ['a read that failed', ['get_project_context', 'work', 'site', 5, { ok: false }], false],
  ['the app\'s own test run', ['get_project_context', 'work', 'site', 5, { via: 'self-test' }], false],
  ['list_projects', ['list_projects', 'work', 'site', 5], false],
  ['a wiki tool', ['search_wiki', 'work', 'site', 5], false],
  ['the same name in another domain', ['get_project_context', 'home', 'site', 5], false],
  ['a call whose domain is not known', ['get_project_context', null, 'site', 5], false],
]) {
  write(sess(CODEX, [call]));
  const at = (await readsOf([])).at('work', 'site', 'codex');
  ok(!!at === want, `${label}: ${want ? 'counts' : 'does not'}`, at);
}
{
  write(sess(CODEX, [['get_project_context', 'work', 'site', 90], ['get_project_context', 'work', 'site', 5], ['get_project_context', 'work', 'site', 2, { ok: false }]]));
  ok((await readsOf([])).at('work', 'site', 'codex') === ago(5), 'the newest good one is the time');
  // A save: the project's own journal proves it, with the time it was made.
  const s = IU.sessionsFromUsage(sess(CODEX, [['save_working_state', 'work', 'site', 5]]));
  ok(IU.inUseOf({ harnessId: 'codex', project: { domain: 'work', project: 'site' }, now: NOW, sessions: s, savesHere: [{ at: NOW - 300000, harnessId: 'codex' }] }).lastSavedAt === ago(5), 'a save counts, as a save (lastSavedAt)');
  const bad = IU.sessionsFromUsage(sess(CODEX, [['get_project_context', 'work', 'site', 5, { ok: false }]]));
  ok(bad.length === 0 && IU.inUseOf({ harnessId: 'codex', project: { domain: 'work', project: 'site' }, now: NOW, sessions: bad }).inUse === false, '★ a refused call is not “in use now” either', bad);
}

section('§2 who is credited');
for (const [label, who, connected, want] of [
  ['the chat', { client: 'claude-desktop', app: 'claude-desktop' }, ['claude-desktop'], null],
  ['the Code tab (it says “other”, its parent is the Claude app)', { client: 'other', app: 'claude-desktop' }, ['claude-desktop'], 'claude-desktop'],
  ['the Code tab, if it says “claude-code”', { client: 'claude-code', app: 'claude-desktop' }, ['claude-code', 'claude-desktop'], 'claude-desktop'],
  ['Claude Code in a terminal', { client: 'claude-code', app: 'other' }, [], 'claude-code'],
  ['Claude Code, parent not known, only the terminal one connected', { client: 'claude-code' }, ['claude-code'], 'claude-code'],
  ['Claude Code, parent not known, only the app connected', { client: 'claude-code' }, ['claude-desktop'], 'claude-desktop'],
  ['Claude Code, parent not known, both connected', { client: 'claude-code' }, ['claude-code', 'claude-desktop'], null],
  ['Claude Code, parent not known, neither connected', { client: 'claude-code' }, [], null],
  ['“other”, parent not known', { client: 'other' }, ['claude-desktop'], null],
  ['“other”, no known parent found', { client: 'other', app: 'other' }, ['claude-desktop'], null],
  ['Antigravity (it says “other”)', { client: 'other', app: 'antigravity' }, [], 'antigravity'],
  ['Codex', { client: 'codex', app: 'other' }, [], 'codex'],
  ['OpenCode started from the Claude app', { client: 'opencode', app: 'claude-desktop' }, [], 'opencode'],
  ['no client name yet, parent the Claude app', { app: 'claude-desktop' }, ['claude-desktop'], null],
  ['no session line (trimmed)', null, ['claude-desktop'], null],
]) {
  write(sess(who, [['get_project_context', 'work', 'site', 5]]));
  const m = (await readsOf(connected)).all.get('work/site') || new Map();
  ok([...m.keys()].join() === (want || ''), `${label} → ${want || 'nobody'}`, [...m.keys()]);
}
{
  const l = sess({ client: 'claude-desktop', app: 'claude-desktop' }, [['get_project_context', 'work', 'site', 5]]);
  write([...l, { ts: ago(4), ev: 'session', sid: l[0].sid, client: 'other', app: 'claude-desktop' }]);
  ok((await readsOf(['claude-desktop'])).all.size === 0, 'chat and Code tab in one process: nobody');
}

section('§3 how long it counts');
const KEPT = PR.projectReadsFile();
{
  write(sess(CODEX, [['get_project_context', 'work', 'site', 60]]));
  ok((await PR.keepProjectReads()).written === true, 'a first read is kept at once');
  ok(readFileSync(KEPT, 'utf8') === `${JSON.stringify({ v: 1, reads: { 'work/site': { codex: ago(60) } } })}\n`, 'names and times, nothing else', readFileSync(KEPT, 'utf8'));
  if (process.platform !== 'win32') ok((statSync(KEPT).mode & 0o777) === 0o600, 'for this person only (0600)');
  write(sess(CODEX, [['get_project_context', 'work', 'site', 60], ['get_project_context', 'work', 'site', 5]]));
  ok((await PR.keepProjectReads()).written === false && (await readsOf([])).at('work', 'site', 'codex') === ago(5), 'a newer one the same day: not written again, and answered exactly');
  writeFileSync(LOG, '');
  ok((await readsOf([])).at('work', 'site', 'codex') === ago(60), '★ the log is trimmed away: the read is still known');
  const { writeRun } = await import('../src/brain/setup-install/runs.js');
  const run = { v: 1, runId: '20261215T080000Z-aaaaaa', at: ago(30), kind: 'remove', items: [{ id: 'mcp:codex', part: 'mcp', harness: 'codex', outcome: 'removed' }] };
  writeRun(run);
  ok((await readsOf([])).at('work', 'site', 'codex') === null, 'removed from this computer since: forgotten');
  write(sess(CODEX, [['get_project_context', 'work', 'site', 10]]));
  ok((await readsOf([])).at('work', 'site', 'codex') === ago(10), 'connected again and read again: known again');
  writeFileSync(LOG, ''); await PR.keepProjectReads();
  ok(!readFileSync(KEPT, 'utf8').includes('codex'), 'and what was forgotten leaves the file');
  writeRun({ v: 1, runId: '20261215T090000Z-bbbbbb', at: ago(20), kind: 'undo', undoes: run.runId, complete: true, items: [] });
  ok(PR.removalsOf([run, { kind: 'undo', undoes: run.runId, complete: true }]).size === 0, 'a removal that was undone forgets nothing');
  for (const broken of ['{ not json', '{"v":2,"reads":{}}', '[]']) {
    writeFileSync(KEPT, broken); write(sess(CODEX, [['get_project_context', 'work', 'site', 5]]));
    const w = await PR.keepProjectReads();
    ok(w.written === false && readFileSync(KEPT, 'utf8') === broken && (await readsOf([])).at('work', 'site', 'codex') === ago(5), `a file that cannot be read (${broken.slice(0, 10)}) is left alone, the log still answers`, w);
  }
  writeFileSync(KEPT, JSON.stringify({ v: 1, reads: { '../x/y': { codex: ago(5) }, 'work/site': { '../../x': ago(5), codex: 'yesterday', opencode: new Date(NOW + 9e7).toISOString() } } }));
  writeFileSync(LOG, '');
  ok((await readsOf([])).all.size === 0, 'odd keys, odd names, no time, a time still to come: none counts');
  rmSync(KEPT);
}

// ── the four surfaces, over the real routes ──────────────────────────────
const SETUP = await import('../src/routes/setup.js');
const OV = await import('../src/routes/setup-overview.js');
const MEM = await import('../src/routes/memory.js');
const NS = await import('../src/brain/needs-summary.js');
const { projectMark } = await import('../src/public/next/shared/project-mark.js');
SETUP.__setSetupHomeOverride(HOME);
const express = (await import('express')).default;
const app = express(); app.use(express.json());
app.use('/api/setup/connect', OV.default); app.use('/api/setup', SETUP.default); app.use('/api/memory', MEM.default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const get = (u) => fetch(`http://127.0.0.1:${server.address().port}${u}`).then((r) => r.json());
process.env.CURATOR_NEEDS_FIRST_DELAY_MS = '0';
/** What each surface says of one project: { page, sidebar, home, setup } → the time, and the word projectMark gives for it. */
async function surfaces(d, p, harness = 'codex') {
  NS.__resetSharedNeedsSummary();
  await get('/api/memory/projects/needs-summary'); await NS.sharedNeedsSummary().whenIdle();
  const page = await get(`/api/setup/projects/${d}/${p}`);
  const row = (await get('/api/memory')).projects.find((x) => x.domain === d && x.project === p);
  const entry = (await get('/api/memory/projects/needs-summary')).projects.find((x) => x.domain === d && x.slug === p);
  const ov = await get('/api/setup/connect/overview');
  const sec = ov.sections.find((s) => s.id === 'agents-brain');
  const item = [...sec.items, ...((sec.fold && sec.fold.items) || [])].find((i) => i.id === `project:${d}/${p}`);
  const word = (readHereAt) => projectMark({ domain: d, project: p, needs: [], checkedAt: new Date().toISOString(), inUse: true, savedAnywhere: false, knowledgeOnly: false, readHereAt }, {}).word.simple;
  const tool = (page.tools || []).find((t) => t.id === harness);
  return { page: word(page.readHereAt), tool: tool ? tool.readHereAt : undefined, sidebar: word(row.readHereAt), home: word(entry.readHereAt), setup: item.mark.kind === 'waiting' ? item.mark.word.simple : 'Can continue' /* or a step of its own (no folder), never “waiting” */, item, entry, at: [page.readHereAt || null, row.readHereAt || null, entry.readHereAt || null] };
}
const four = (s) => [s.page, s.sidebar, s.home, s.setup];

section('§4 one read, no save');
await WS.createProject('work', 'site', {});
{
  write([]);
  const none = await surfaces('work', 'site');
  ok(four(none).every((w) => w === 'Waiting for its first handoff') && none.at.every((x) => x === null), 'nobody read it: waiting, on all four', four(none));
  write(sess(CODEX, [['get_project_context', 'work', 'site', 5]]));
  const s = await surfaces('work', 'site');
  ok(four(s).every((w) => w === 'Can continue') && s.at.every((x) => x === ago(5)) && s.tool === ago(5), '★ Codex read it here and saved nothing: can continue, on all four, with one time', [four(s), s.at, s.tool]);
  const it = await get('/api/setup/connect/item?id=project%3Awork%2Fsite');
  const row = it.rows.find((r) => r.id === 'first-handoff');
  ok(row.state === 'ready' && row.words.simple === 'Read the project 5 min ago' && row.act === null, 'Setup\'s item says it read the project, and asks for nothing', row);
  rmSync(KEPT);   // the background check kept Codex's read
  write(sess({ client: 'claude-desktop', app: 'claude-desktop' }, [['get_project_context', 'work', 'site', 5]]));
  const c = await surfaces('work', 'site', 'claude-desktop');
  ok(four(c).every((w) => w === 'Waiting for its first handoff'), '★ the chat read it: still waiting, on all four', four(c));
}

section('§5 one name in two domains');
await WS.createProject('home', 'site', {});
{
  write(sess(CODEX, [['get_project_context', 'work', 'site', 5]]));
  const a = await surfaces('work', 'site'); const b = await surfaces('home', 'site');
  ok(four(a).every((w) => w === 'Can continue') && four(b).every((w) => w === 'Waiting for its first handoff'), '★ work/site was read, home/site was not, on all four', [four(a), four(b)]);
  const pa = await get('/api/setup/projects/work/site'); const pb = await get('/api/setup/projects/home/site');
  ok(pa.projectUse.inUse === true && pb.projectUse.inUse === false, 'and only the one that was read is in use here', [pa.projectUse, pb.projectUse]);
}

section('§6 a read creates no need, a GET writes nothing');
{
  const facts = (reads) => ({ sessions: IU.sessionsFromUsage(sess(CODEX, [['get_project_context', 'work', 'site', 5]])), open: [], connected: [], reads });
  const mk = () => ({ tools: [{ id: 'codex' }], toFix: [{ kind: 'x', tool: 'codex' }] });
  const w1 = mk(); const w2 = mk();
  await SETUP.attachInUse({ domain: 'work', project: 'site', pairs: [], machineIds: [], result: w1, facts: facts(null), now: NOW });
  await SETUP.attachInUse({ domain: 'work', project: 'site', pairs: [], machineIds: [], result: w2, facts: facts(PR.makeReads(new Map([['work/site', new Map([['codex', NOW - 300000]])]]))), now: NOW });
  ok(w2.tools[0].readHereAt === ago(5) && !('readHereAt' in w1.tools[0]) && JSON.stringify(w1.toFix) === JSON.stringify(w2.toFix) && JSON.stringify(w1.tools[0].use) === JSON.stringify(w2.tools[0].use), 'the proof is one more fact: no need and no state of use changes with it');
  await NS.sharedNeedsSummary().whenIdle();
  await new Promise((r) => setTimeout(r, 300));
  const before = fingerprint(UD) + fingerprint(DOM);
  for (const u of ['/api/memory', '/api/memory/work/projects', '/api/setup/connect/overview', '/api/setup/connect/item?id=project%3Awork%2Fsite', '/api/memory/projects/needs-summary']) await get(u);
  ok(fingerprint(UD) + fingerprint(DOM) === before, '★ reading the lists writes nothing (the proof is kept by the background check and at the app\'s start)');
  ok(existsSync(KEPT), 'control: the background check did keep it');
}
section('§7 F19: an old section is the same level everywhere');
{
  const AI = await import('../src/public/next/shared/agent-instructions.js');
  const { setProjectRepo } = await import('../src/brain/config.js');
  const { needClass, raisesProject } = await import('../src/public/next/shared/project-mark.js');
  await WS.createProject('work', 'harbor', {});
  const REPO = path.join(TMP, 'harbor'); mkdirSync(REPO);
  const old = (stops) => AI.renderTemplate(AI.composeKnownBlock(AI.KNOWN_BLOCKS.find((e) => AI.stopsAntigravity(AI.composeKnownBlock(e)) === stops)), { domain: 'work', project: 'harbor' });
  setProjectRepo('work', 'harbor', REPO);
  writeFileSync(path.join(REPO, '.curator-project'), 'work/harbor\n');
  // An agent that only read once and lacks a part stays quiet (a read never creates a need): this one saves here.
  writeFileSync(path.join(REPO, 'AGENTS.md'), old(true));
  write(sess(CODEX, [['get_project_context', 'work', 'harbor', 5]]));
  ok((await surfaces('work', 'harbor')).entry.needs.length === 0, '★ Codex read it once and lacks a part: no need (a read never creates one)');
  await WS.saveWorkingState('work', { project: 'harbor', scope: 'codex', headline: 'h', nowState: 'n', harness: 'codex' });
  for (const [label, text, stops] of [['one that can stop Antigravity', old(true), true], ['one that still works', old(false), false]]) {
    writeFileSync(path.join(REPO, 'AGENTS.md'), text);
    const s = await surfaces('work', 'harbor');
    const side = s.entry.needs.some((x) => needClass(x) === 'instructions-old' && raisesProject('instructions-old'));
    const row = (await get('/api/setup/connect/item?id=project%3Awork%2Fharbor')).rows.find((r) => r.id === 'file:AGENTS.md');
    ok(side === stops && (s.item.stops === true) === stops && (row.state === 'needs-you') === stops, `★ ${label}: ${stops ? 'amber' : 'never amber'} in the sidebar, Setup's project and its file row`, { side, item: s.item.stops, row: [row.state, row.words.simple] });
    ok(stops ? /can stop Antigravity answering/.test(row.words.simple) && !!s.item.stopsWords.simple : row.state === 'update' && /still works/.test(row.words.simple), 'and the row says which it is', row.words);
  }
  // A section that names no domain is fine for one project of that name, and stops every call when there are two.
  const { oldSectionStops } = await import('../src/brain/setup-check.js');
  ok(oldSectionStops({ updateReady: true, domainMissing: true }, 'CLAUDE.md') === 'domain' && oldSectionStops({ updateReady: true, antigravity: true }, 'CLAUDE.md') === null && oldSectionStops({ updateReady: true, antigravity: true }, 'AGENTS.md') === 'antigravity' && oldSectionStops({ updateReady: true, current: true, domainMissing: true }, 'AGENTS.md') === null, 'the one rule');
}

server.close();
done('project reads');

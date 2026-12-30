#!/usr/bin/env node
/**
 * test-rename-delete-e2e.js — OFFLINE (v4.21.0, the owner's "00t has changes
 * to commit" after a delete, and the eight faults behind it).
 *
 * The whole life of a project with a code folder, on the app's own server
 * (src/server.js: a fake home, its own user data and domains, no network),
 * with a REAL git folder and a local bare remote. Invented names only.
 *
 *  §1  make `ott`, choose its folder, its Curator files committed and pushed
 *  §2  rename to `00t`: every screen says "old name · agents still find it",
 *      never "another project" (F4); the old name's kept needs go at once (F5)
 *  §3  the one press: sections AND project file in one run, one commit
 *      request naming all three (F6); the row comes from facts (F1)
 *  §4  delete: no row, no needs, nothing planned or written in its folder,
 *      Setup's routes refuse it (F1, F2, F5); the answer says what is left
 *      in the folder (F3); the folder record went to the Trash (F2)
 *  §5  Restore: the folder record comes back; "They're committed" asks git
 *      again; a real commit ends the row by itself (F1, F2)
 *  §6  delete for good, then a NEW `00t`: no folder, no row inherited (F1, F2)
 *  §7  two projects, one folder: said before it is recorded; the first
 *      deleted, the second is not stranded (F7)
 *  §8  a hand-off under the old name never wins over the rename (F8)
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, cpSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REAL = snapshotReal();
const Wd = makeWorld('rename-delete');
const { ok, eq, section, done } = counter();
const { TMP, HOME, UD } = Wd;
const DOM = path.join(TMP, 'domains');
const D = 'projects';
mkdirSync(path.join(DOM, D, 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# Projects\n');
writeFileSync(path.join(DOM, D, 'wiki', 'index.md'), '# Index\n');
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
// Claude Code in the terminal is connected here, so the project page reads its CLAUDE.md for it.
writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify({ mcpServers: { 'my-curator': { type: 'stdio', command: 'node', args: [path.join(ROOT, 'mcp', 'server.js')], env: {} } } }, null, 2));

const AI = await import('../src/public/next/shared/agent-instructions.js');
const L = await import('../src/public/next/views/setup/left.js');
const HM = await import('../src/public/next/views/home/model.js');

// ── A real git folder with a local bare remote ─────────────────────────────
const g = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe' }).toString();
function gitFolder(name) {
  const remote = path.join(TMP, name + '.git');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const dir = path.join(HOME, 'code', name);
  mkdirSync(dir, { recursive: true });
  g(dir, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.email', 'x@example.invalid'], ['user.name', 'x'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) g(dir, 'config', k, v);
  g(dir, 'remote', 'add', 'origin', remote);
  writeFileSync(path.join(dir, 'README.md'), '# ' + name + '\n');
  g(dir, 'add', '-A'); g(dir, 'commit', '-q', '-m', 'start'); g(dir, 'push', '-q', '-u', 'origin', 'main');
  return dir;
}
const status = (dir) => g(dir, 'status', '--porcelain').split('\n').filter(Boolean).map((l) => l.slice(3)).sort();
const commitAll = (dir, msg) => { g(dir, 'add', '-A'); g(dir, 'commit', '-q', '-m', msg); g(dir, 'push', '-q'); };
/** What Setup writes for a project, as the person had it committed (v4.20.0 shapes). */
function curatorFiles(dir, project) {
  writeFileSync(path.join(dir, '.curator-project'), `${D}/${project}\n`);
  const sec = AI.composeProjectSection({ domain: D, project });
  writeFileSync(path.join(dir, 'CLAUDE.md'), '# My notes\n\nKeep tests green.\n\n' + sec);
  writeFileSync(path.join(dir, 'AGENTS.md'), sec);
}

// ── The app's own server ───────────────────────────────────────────────────
const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const child = spawn(process.execPath, [path.join(ROOT, 'src/server.js')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM,
    CURATOR_TEST_INSTALL_HOME: HOME, CURATOR_TEST_SETUP_HOME: HOME, CURATOR_TEST_LOG_DIR: path.join(UD, 'logs'), CURATOR_NEEDS_FIRST_DELAY_MS: '0', HOME },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (c) => { out += c; });
child.stderr.on('data', (c) => { out += c; });
const ORIGIN = `http://127.0.0.1:${port}`;
async function call(method, url, body) {
  const headers = { Accept: 'application/json', Origin: ORIGIN };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(ORIGIN + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await res.json(); } catch { j = null; }
  return { status: res.status, body: j };
}
const get = (u) => call('GET', u);
const cfg = () => { try { return JSON.parse(readFileSync(path.join(UD, '.curator-config.json'), 'utf8')); } catch { return {}; } };
const repoOf = (p) => ((cfg().projectRepos || {})[`${D}/${p}`]) || null;
const recheck = (p) => call('POST', `/api/setup/projects/${D}/${p}/recheck`, {});
/** The ONE answer Home, Setup and the widget read: leftModel over the live overview. */
async function left() {
  const ov = (await get('/api/setup/connect/overview')).body;
  return { ov, m: L.leftModel(ov, { plan: null, settled: new Set() }) };
}
// v4.26.0: this project has a remote, so it stands among those to ask about first; its card is what Setup draws once the remote answered "only here".
const commitRow = (m) => m.items.find((i) => i.kind === 'commit') || L.sentEntries(m.toAsk, m.toAsk.map((p) => ({ ...p, verdict: 'only-here' })))[0] || null;
const kept = async () => ((await get('/api/memory/projects/needs-summary')).body.projects || []).map((e) => e.slug).sort();
async function onePress() {
  const plan = (await call('POST', '/api/setup/instructions-all/plan', {})).body;
  if (!plan || !plan.token) return { plan, apply: null };
  const apply = (await call('POST', '/api/setup/instructions-all/apply', { token: plan.token })).body;
  return { plan, apply };
}

try {
  let up = false;
  for (const t0 = Date.now(); Date.now() - t0 < 60000 && child.exitCode === null;) {
    try { const r = await get('/api/memory/projects/needs-summary'); if (r.status === 200) { up = true; break; } } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  ok('the app’s server started on its own data', up, out.slice(-800));
  if (!up) throw new Error('server did not start');

  section('§1 make ott, its folder, its Curator files committed and pushed');
  const OTT = gitFolder('ott');
  eq('created', (await call('POST', `/api/memory/${D}/projects`, { project: 'ott' })).status, 201);
  eq('folder chosen', (await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: OTT })).body.ok, true);
  curatorFiles(OTT, 'ott'); commitAll(OTT, 'Add The Curator');
  eq('the folder is clean', status(OTT), []);

  section('§2 rename to 00t');
  const ren = await call('PATCH', `/api/memory/${D}/projects/ott`, { rename: '00t' });
  eq('renamed, the folder record moved', [ren.status, ren.body.renamed && ren.body.renamed.folder], [200, 'moved']);
  eq('nothing in the code folder changed', status(OTT), []);
  const ks = await kept();
  ok('F5: the old name’s kept needs went at once; the new name is checked', !ks.includes('ott') && ks.includes('00t'), JSON.stringify(ks));
  const page = (await get(`/api/setup/projects/${D}/00t`)).body;
  const kinds = (page.toFix || []).map((f) => f.kind);
  ok('F4: the project page never says "another project" for its own old name', !kinds.includes('block-wrong') && !kinds.includes('marker-wrong'), JSON.stringify(kinds));
  const upd = (page.updates || []).map((f) => f.kind);
  ok('F4: … it says "still says its old name · agents still find it" (an optional update)', upd.includes('marker-old-name') && upd.includes('block-old-name'), JSON.stringify(upd));
  const all = JSON.stringify(page);
  ok('F4: no sentence of the page says "names another project" or "works on projects/ott"', !/names another project|marked as another project|works on projects\/ott/.test(all));
  const { ov: ov2 } = await left();
  const sec = ov2.sections.find((s) => s.id === 'agents-brain');
  const items = [].concat(sec.items || [], (sec.fold && sec.fold.items) || [], sec.rest || []);
  const it00 = items.find((i) => i.id === `project:${D}/00t`);
  ok('Setup’s list has 00t and no ott', !!it00 && !items.some((i) => i.id === `project:${D}/ott`));
  const item = (await get(`/api/setup/connect/item?id=${encodeURIComponent(`project:${D}/00t`)}`)).body;
  ok('F4: Setup’s item never says "names another project" for its own old name', !/names another project/.test(JSON.stringify(item)), JSON.stringify(item).slice(0, 300));

  section('§3 the one press after the rename');
  const { plan: p3, apply: a3 } = await onePress();
  const row3 = (p3.projects || []).find((p) => p.project === '00t');
  ok('F6: the preview names the project file with the sections', !!row3 && row3.files.some((f) => f.name === '.curator-project' && f.writes !== false), JSON.stringify(row3 && row3.files.map((f) => f.name)));
  ok('applied', a3 && a3.ok === true, JSON.stringify(a3));
  eq('F6: the project file now says the new name, with the sections', [readFileSync(path.join(OTT, '.curator-project'), 'utf8').trim(), /projects\/00t/.test(readFileSync(path.join(OTT, 'CLAUDE.md'), 'utf8'))], [`${D}/00t`, true]);
  eq('git: three files changed, nothing committed (The Curator never commits)', status(OTT), ['.curator-project', 'AGENTS.md', 'CLAUDE.md']);
  ok('F6: ONE commit request names all three', a3.commit && /\.curator-project/.test(a3.commit.prompt) && /CLAUDE\.md/.test(a3.commit.prompt) && a3.commit.count === 1, a3.commit && a3.commit.prompt);
  let { m } = await left();
  let cr = commitRow(m);
  ok('F1: the card for 00t comes from the server’s facts', cr && cr.title === 'New agent instructions, only here' && cr.names.join() === '00t', JSON.stringify(cr));
  ok('F1: … its request names the three files', cr && /CLAUDE\.md, AGENTS\.md and \.curator-project/.test(cr.prompt), cr && cr.prompt);
  const page3 = (await get(`/api/setup/projects/${D}/00t`)).body;
  ok('F4: after the press nothing old is left on the page', !(page3.updates || []).some((f) => /old-name/.test(f.kind)) && !(page3.toFix || []).some((f) => /wrong/.test(f.kind)));
  const need3 = ((await get('/api/memory/projects/needs-summary')).body.projects || []).find((e) => e.slug === '00t');
  ok('F6: one request, never a second "project mark isn’t saved" need beside it', need3 && !need3.needs.some((n) => n.kind === 'marker-uncommitted'), JSON.stringify(need3 && need3.needs));

  section('§4 delete 00t (the owner’s case)');
  const del = await call('DELETE', `/api/memory/${D}/projects/00t`, { confirm: '00t', basis: (await call('GET', `/api/memory/${D}/projects/00t`.replace(/$/, '/delete-preview'))).body.basis });
  eq('deleted', del.status, 200);
  ok('F3: the answer says what is left in its folder', del.body.folderLeft && del.body.folderLeft.marker === true && del.body.folderLeft.files.join() === 'CLAUDE.md,AGENTS.md' && /code\/ott$/.test(del.body.folderLeft.display), JSON.stringify(del.body.folderLeft));
  ({ m } = await left());
  ok('F1: Home, Setup and the widget: no "has a note to send" row', !commitRow(m) && !['amber', 'grey'].some((k) => HM.homeLevels([], m)[k].some((r) => /to send$/.test(r.title))), JSON.stringify(commitRow(m)));
  const gl = (await get('/api/glance')).body;
  ok('F1: the widget’s reading says nothing of 00t', !/00t/.test(JSON.stringify(gl && gl.needs)), JSON.stringify(gl && gl.needs).slice(0, 300));
  ok('F5: the deleted name’s kept needs went at once', !(await kept()).includes('00t'), JSON.stringify(await kept()));
  eq('F2: the folder record left the settings with it', repoOf('00t'), null);
  const trashDir = path.join(UD, '.curator-trash', 'projects');
  const rec = readdirSync(trashDir).filter((n) => n.endsWith('.origin.json')).map((n) => JSON.parse(readFileSync(path.join(trashDir, n), 'utf8')));
  ok('F2: … into the Trash beside it', rec.some((r) => r.project === '00t' && r.folder === OTT), JSON.stringify(rec));
  // The deleted project's folder, made to need an update again: the one press must not touch it.
  writeFileSync(path.join(OTT, 'AGENTS.md'), AI.composeProjectSection({ domain: D, project: '00t' }).replace('call it again', 'call it once more'));
  const before = readFileSync(path.join(OTT, 'AGENTS.md'), 'utf8');
  const p4 = (await call('POST', '/api/setup/instructions-all/plan', {})).body;
  ok('F2: the one press never plans a deleted project’s folder', !(p4.projects || []).some((p) => p.project === '00t') && !p4.token, JSON.stringify(p4.projects));
  eq('… and nothing in it changed', readFileSync(path.join(OTT, 'AGENTS.md'), 'utf8'), before);
  writeFileSync(path.join(OTT, 'AGENTS.md'), AI.composeProjectSection({ domain: D, project: '00t' }));
  eq('F2: Setup’s project page refuses it', [(await get(`/api/setup/projects/${D}/00t`)).status, (await get(`/api/setup/projects/${D}/00t`)).body.reason], [404, 'project_not_found']);
  eq('F2: … its folder step refuses it', (await call('PUT', `/api/setup/projects/${D}/00t/repo`, { path: OTT })).status, 404);
  eq('F2: … its instructions scan refuses it', (await call('POST', '/api/setup/connect/instructions/scan', { domain: D, project: '00t' })).status, 404);
  eq('F2: … a name that was never made is refused too', (await get(`/api/setup/projects/${D}/nosuch`)).status, 404);
  eq('… and nothing was recorded for it', repoOf('nosuch'), null);
  ok('… and no kept reading was written for it', !existsSync(path.join(UD, '.setup-readings')) || !readdirSync(path.join(UD, '.setup-readings')).some((n) => /nosuch/.test(n)));

  section('§5 Restore, then the person commits');
  const list = (await get('/api/trash')).body;
  const flat = JSON.stringify(list);
  const id = (flat.match(/"id":"(projects--00t--[^"]+|[^"]*00t[^"]*)"/) || [])[1];
  const rs = await call('POST', `/api/trash/projects/${encodeURIComponent(id)}/restore`, {});
  eq('restored', [rs.status, rs.body && rs.body.project], [200, '00t']);
  eq('F2: its folder record came back with it', repoOf('00t'), OTT);
  ({ m } = await left());
  cr = commitRow(m);
  ok('F1: the files are still not committed: the row is back, from facts', cr && cr.title === 'New agent instructions, only here' && cr.names.join() === '00t', JSON.stringify(cr));
  // "They're committed" before they are: git is asked, the row stays.
  await recheck('00t');
  ok('F1: "Check again" before a commit: the row stays (git says so)', !!commitRow((await left()).m));
  // v4.21.1 (P6): committed and not pushed is not done: the other computers cannot get it.
  g(OTT, 'add', '-A'); g(OTT, 'commit', '-q', '-m', 'Update The Curator section');
  await recheck('00t');
  {
    const now = (await left()).m; const row = commitRow(now); const line = now.projects.find((l) => l.project === '00t');
    ok('P6: committed, not pushed: the card stays, and nothing counts it', row && row.names.join() === '00t' && line.word === 'Ready' && now.count === HM.homeLevels([], now).setupRows, JSON.stringify([row && row.title, line]));
    const need = ((await get('/api/memory/projects/needs-summary')).body.projects || []).find((e) => e.slug === '00t');
    ok('P6: its project file is no second need beside it', need && !need.needs.some((n) => /^marker-un/.test(String(n.kind))), JSON.stringify(need && need.needs));
  }
  g(OTT, 'push', '-q');
  eq('the person committed and pushed', status(OTT), []);
  eq('"Check again" asks git again', (await recheck('00t')).body.ok, true);
  ok('F1: committed and pushed: the row is gone by itself', !commitRow((await left()).m));

  section('§6 delete for good, then a new 00t');
  await call('DELETE', `/api/memory/${D}/projects/00t`, { confirm: '00t', basis: (await call('GET', `/api/memory/${D}/projects/00t`.replace(/$/, '/delete-preview'))).body.basis });
  const l6 = (await get('/api/trash')).body;
  const id6 = (JSON.stringify(l6).match(/"id":"([^"]*00t[^"]*)"/) || [])[1];
  eq('deleted for good', (await call('DELETE', `/api/trash/projects/${encodeURIComponent(id6)}`, { confirm: '00t' })).status, 200);
  // A record left behind by an earlier version (or a delete on another computer) for this name:
  const c = cfg(); c.projectRepos = { ...(c.projectRepos || {}), [`${D}/00t`]: OTT }; writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify(c, null, 2));
  writeFileSync(path.join(OTT, 'AGENTS.md'), AI.composeProjectSection({ domain: D, project: '00t' }).replace('call it again', 'call it once more'));
  const before6 = readFileSync(path.join(OTT, 'AGENTS.md'), 'utf8');
  const p6 = (await call('POST', '/api/setup/instructions-all/plan', {})).body;
  ok('F2: a folder record left for a project that is gone is never planned by the one press', !(p6.projects || []).some((p) => p.project === '00t') && !p6.token, JSON.stringify(p6.projects));
  eq('… and nothing in that folder changed', readFileSync(path.join(OTT, 'AGENTS.md'), 'utf8'), before6);
  writeFileSync(path.join(OTT, 'AGENTS.md'), AI.composeProjectSection({ domain: D, project: '00t' }));
  eq('a new project 00t', (await call('POST', `/api/memory/${D}/projects`, { project: '00t' })).status, 201);
  eq('F2: it never inherits the old folder', repoOf('00t'), null);
  ({ m } = await left());
  ok('F1: no row is inherited by the new name', !commitRow(m) && (m.projects.find((l) => l.project === '00t') || {}).word !== 'Not sent yet', JSON.stringify(m.projects.find((l) => l.project === '00t')));
  await call('DELETE', `/api/memory/${D}/projects/00t`, { confirm: '00t', basis: (await call('GET', `/api/memory/${D}/projects/00t`.replace(/$/, '/delete-preview'))).body.basis });

  section('§7 two projects, one folder');
  const SH = gitFolder('shared');
  await call('POST', `/api/memory/${D}/projects`, { project: 'alpha' });
  await call('POST', `/api/memory/${D}/projects`, { project: 'beta' });
  eq('alpha takes the folder', (await call('PUT', `/api/setup/projects/${D}/alpha/repo`, { path: SH })).status, 200);
  curatorFiles(SH, 'alpha'); commitAll(SH, 'alpha');
  const b1 = await call('PUT', `/api/setup/projects/${D}/beta/repo`, { path: SH });
  ok('F7: "alpha already uses this folder" is said BEFORE it is recorded', b1.status === 409 && b1.body.reason === 'folder_in_use' && /alpha already uses this folder/.test(b1.body.words.simple) && repoOf('beta') === null, JSON.stringify(b1.body));
  eq('F7: chosen again, it is recorded', [(await call('PUT', `/api/setup/projects/${D}/beta/repo`, { path: SH, shared: true })).status, repoOf('beta')], [200, SH]);
  await call('DELETE', `/api/memory/${D}/projects/alpha`, { confirm: 'alpha', basis: (await call('GET', `/api/memory/${D}/projects/alpha`.replace(/$/, '/delete-preview'))).body.basis });
  const pb = (await get(`/api/setup/projects/${D}/beta`)).body;
  const mw = (pb.toFix || []).find((f) => f.kind === 'marker-wrong');
  ok('F7: the marker of a deleted project is said as gone, not "every agent works on alpha"', mw && mw.gone === true && /gone/.test(mw.simpleText) && !/works on projects\/alpha/.test(JSON.stringify(pb)), JSON.stringify(mw));
  const { planMarker, planSection } = await import('../src/brain/setup-install/section-write.js');
  const { defaultIO } = await import('../src/brain/setup-install/common.js');
  const io = defaultIO();
  eq('F7: Setup’s step may mark the folder as beta now (previewed)', planMarker({ file: path.join(SH, '.curator-project'), domain: D, project: 'beta', io, platform: process.platform }).action, 'update');
  eq('F7: … and update its section', planSection({ file: path.join(SH, 'AGENTS.md'), domain: D, project: 'beta', io, platform: process.platform }).action, 'update');
  await call('POST', `/api/memory/${D}/projects`, { project: 'gamma' });
  curatorFiles(SH, 'gamma');
  eq('a LIVE other project’s marker is still refused', planMarker({ file: path.join(SH, '.curator-project'), domain: D, project: 'beta', io, platform: process.platform }).reason, 'marker_wrong_project');
  writeFileSync(path.join(SH, '.curator-project'), `${D}/stranger\n`);
  eq('a project this computer never had (someone else’s, not backed up here) is still "another project", never replaced', planMarker({ file: path.join(SH, '.curator-project'), domain: D, project: 'beta', io, platform: process.platform }).reason, 'marker_wrong_project');

  section('§8 a hand-off under the old name never wins over the rename');
  await call('POST', `/api/memory/${D}/projects`, { project: 'kite', brief: '# kite\n\nA kite.\n' });
  eq('kite renamed to hawk', (await call('PATCH', `/api/memory/${D}/projects/kite`, { rename: 'hawk' })).status, 200);
  // Another computer's handoff under the old name, arrived before that computer heard of the rename:
  const pair = path.join(DOM, D, 'state', 'kite', 'main', 'zz9zz9zz9');
  mkdirSync(pair, { recursive: true });
  writeFileSync(path.join(pair, 'current.md'), '# Working state\n\nWritten under the old name.\n');
  const WS = await import('../src/brain/working-state.js');
  const r8 = await WS.resolveProject({ domain: D, project: 'kite' });
  eq('F8: the old name opens the renamed project, never the briefless folder', [r8.project, r8.resolvedBy], ['hawk', 'renamed']);
  const r8b = await WS.resolveProject({ project: 'kite' });
  eq('F8: … also without the domain', [r8b.project, r8b.resolvedBy], ['hawk', 'renamed']);

  section('The real home');
  eq('nothing outside the scratch folder was touched', realHomeProblems(REAL), []);
} catch (e) {
  ok('no exception', false, e && e.stack);
} finally {
  child.kill('SIGTERM');
  await new Promise((r) => { if (child.exitCode !== null) r(); else child.on('exit', r); setTimeout(r, 4000); });
}
done('test-rename-delete-e2e');

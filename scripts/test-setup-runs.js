#!/usr/bin/env node
/**
 * test-setup-runs.js — OFFLINE. Setup installer runs: the backups, the run
 * log, Undo all-or-nothing, and the CROSS-PROCESS lock
 * (src/brain/setup-install/{runs,lock,execute}.js).
 *
 * What it proves:
 *   §1 a mixed run (MCP entry + skills + a repository file) keeps every backup in user data's
 *      backups folder — none beside a repository file, none in home; the run log 0600
 *   §2 the run log is capped (RUNS_CAP), keeps a line it cannot parse, lists only 30 days
 *   §3 Undo is all-or-nothing: one changed file → nothing is put back, the other stays as written;
 *      expired after 30 days; a path-like or unknown run id is refused; already undone
 *   §3b F6: the run row exists (in progress) before the first change and is done at the end;
 *      a run that changed nothing leaves none; no run log → nothing written (record_failed);
 *      a SIGKILL mid-run leaves a row Undo reads honestly (an in-flight item that changed
 *      nothing is skipped; one that changed its file refuses run_interrupted)
 *   §3c F7: an undo that stops part way says what is back, what is not, why; is recorded;
 *      a second undo finishes the rest; a put-back file the person edited is left alone (N3)
 *   §4 pruneSetupBackups removes only run folders older than 31 days; every apply and undo
 *      prunes (F3; the server's start is pinned in test-setup-connect-routes §X)
 *   §5 M11: a lock held by ANOTHER PROCESS refuses an apply (`busy`), writes nothing; a dead
 *      holder's lock is taken over; a 60 s-old heartbeat is stale; release removes only its own
 *   and the real home is untouched.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('runs');
const { ok, eq, section, done } = counter();
const MI = await import('../src/brain/mcp-install.js');
MI.__setLaunchExists(() => true);
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, executeSetup, planUndo, executeUndo, listRuns, pruneSetupBackups } = await import('../src/brain/setup-install/execute.js');
const R = await import('../src/brain/setup-install/runs.js');
const L = await import('../src/brain/setup-install/lock.js');
const { getSetupBackupsDir, getSetupRunsPath, getSetupLockPath } = await import('../src/brain/paths.js');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'skills');
const LOC = makeLocations();
const HOME = W.HOME;
const REPO = path.join(W.TMP, 'repo');
mkdirSync(REPO);
const CUR = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
mkdirSync(path.dirname(CUR), { recursive: true });
const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
const input = (o = {}) => ({ harnesses: ['antigravity'], role: 'build', domain: 'd', project: 'p', repo: REPO, platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, skillsSource: SRC, detected: { antigravity: true }, ...o });
async function apply(inp) { const p = planSetup(inp); return applySetup(inp, {}, { expectBasis: p.basis }); }
const DAY = 86_400_000;

section('§1 backups in user data only');
{
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  writeFileSync(path.join(REPO, 'AGENTS.md'), '# Repo\n');
  mkdirSync(path.join(HOME, '.gemini', 'config', 'skills', 'my-curator'), { recursive: true });
  writeFileSync(path.join(HOME, '.gemini', 'config', 'skills', 'my-curator', 'SKILL.md'), readFileSync(path.join(SRC, 'my-curator', 'SKILL.md')));
  const res = await apply(input());
  const backups = res.results.map((r) => r.backup).filter(Boolean);
  eq('three backups (settings file, AGENTS.md, the old skill folder)', backups.length, 3);
  ok('every backup inside user data\'s backups/<runId>/', backups.every((b) => b.startsWith(path.join(getSetupBackupsDir(), res.runId) + path.sep)));
  eq('nothing new beside the repository file', readdirSync(REPO).sort(), ['.curator-project', 'AGENTS.md']);
  ok('no backup-shaped file anywhere in home', !JSON.stringify(walk(HOME)).match(/curator-backup|\.tmp-/));
  eq('the run log is 0600', statSync(getSetupRunsPath()).mode & 0o777, 0o600);
  eq('the backups folder is inside .setup-install/', path.basename(path.dirname(getSetupBackupsDir())), '.setup-install');
}
function walk(d) { const out = []; for (const n of readdirSync(d)) { const a = path.join(d, n); out.push(a); if (statSync(a).isDirectory()) out.push(...walk(a)); } return out; }

section('§2 the run log');
{
  const f = path.join(W.TMP, 'cap.jsonl');
  writeFileSync(f, 'not json at all\n');
  for (let i = 0; i < R.RUNS_CAP + 5; i++) R.appendRun({ runId: `20261201T000000Z-${i.toString(16).padStart(6, '0')}`, kind: 'apply', at: new Date().toISOString(), items: [] }, f);
  const lines = readFileSync(f, 'utf8').trim().split('\n');
  eq('capped at RUNS_CAP lines', lines.length, R.RUNS_CAP);
  eq('the newest kept', JSON.parse(lines[lines.length - 1]).runId.endsWith((R.RUNS_CAP + 4).toString(16).padStart(6, '0')), true);
  const g = path.join(W.TMP, 'raw.jsonl');
  writeFileSync(g, 'garbage line\n');
  R.appendRun({ runId: '20261201T000000Z-aaaaaa', kind: 'apply', at: new Date().toISOString(), items: [] }, g);
  ok('a line it cannot parse is kept, not lost', readFileSync(g, 'utf8').startsWith('garbage line\n'));
  const old = { runId: '20251101T000000Z-bbbbbb', kind: 'apply', at: new Date(Date.now() - 40 * DAY).toISOString(), items: [] };
  R.appendRun(old, g);
  ok('listRuns shows only the last 30 days', !listRuns({ file: g }).some((r) => r.runId === old.runId) && listRuns({ file: g }).length === 1);
}

section('§3 Undo all-or-nothing');
{
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  writeFileSync(path.join(REPO, 'AGENTS.md'), '# Repo\n');
  const inp = input({ parts: ['mcp', 'instructions'] });
  const res = await apply(inp);
  const after = readFileSync(CUR, 'utf8');
  writeFileSync(path.join(REPO, 'AGENTS.md'), `${readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8')}\nedited by the person\n`);
  const u = planUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('one file changed since → the whole undo refused', [u.ok, u.refusals.map((x) => x.reason)], [false, ['changed_since']]);
  ok('the refusal names the file', u.refusals[0].words.pro.includes('AGENTS.md'));
  const r = await executeUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('executeUndo refuses', [r.ok, r.reason], [false, 'changed_since']);
  eq('the other file is NOT put back (all-or-nothing)', readFileSync(CUR, 'utf8'), after);
  const later = () => new Date(Date.now() + 31 * DAY);
  eq('older than 30 days → undo_expired', planUndo(res.runId, { home: HOME, platform: 'darwin', now: later }).reason, 'undo_expired');
  eq('a path-like id → run_not_found', planUndo('../../etc', { home: HOME }).reason, 'run_not_found');
  eq('an unknown id → run_not_found', planUndo('20260101T000000Z-abcdef', { home: HOME }).reason, 'run_not_found');
  const res2 = await apply(input({ parts: ['mcp'] }));
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  const res3 = await apply(input({ parts: ['mcp'] }));
  const ok3 = await executeUndo(res3.runId, { home: HOME, platform: 'darwin' });
  eq('undo ok', ok3.ok, true);
  eq('then already_undone', planUndo(res3.runId, { home: HOME }).reason, 'already_undone');
  ok('listRuns marks it undone', listRuns().find((x) => x.runId === res3.runId).undone === true);
  ok('listRuns is content-free (no hashes, no backups)', !JSON.stringify(listRuns()).match(/shaBefore|backup/));
  void res2;
}

section('§3b F6: the run is on the list before its first change; a quit mid-run stays honest');
{
  const { defaultIO } = await import('../src/brain/setup-install/common.js');
  const runsNow = () => R.readRuns().rows;
  // (a) at the moment of the first file write the run row already exists, in progress.
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  rmSync(path.join(REPO, 'AGENTS.md'), { force: true });
  rmSync(path.join(REPO, '.curator-project'), { force: true });
  let seen = null;
  const io = { ...defaultIO(), writeAtomic: (p, b, m) => { if (!seen) seen = runsNow().at(-1); return defaultIO().writeAtomic(p, b, m); } };
  const inp = input({ parts: ['mcp', 'instructions'] });
  const pv = planSetup(inp);
  const res = await applySetup({ ...inp, io }, { io }, { expectBasis: pv.basis });
  ok('at the first write the row is there, in progress, that item started', seen && seen.runId === res.runId && seen.state === 'in-progress' && seen.items[0].outcome === 'started' && seen.items.slice(1).every((x) => x.outcome === 'pending'), JSON.stringify(seen && { state: seen.state, o: seen.items.map((x) => x.outcome) }));
  eq('at the end it is done', [runsNow().find((r) => r.runId === res.runId).state, listRuns().find((r) => r.runId === res.runId).state], ['done', 'done']);
  await executeUndo(res.runId, { home: HOME, platform: 'darwin' });
  // (b) a run that ends up changing nothing leaves no row.
  const n0 = runsNow().length;
  const pv2 = planSetup(input({ parts: ['mcp'] }));
  writeFileSync(CUR, '{"mcpServers":{"moved":{"command":"x"}}}\n');
  // A plan in hand whose file moved: the write is refused at its compare-and-swap (no copy taken).
  const r2 = await executeSetup(pv2);
  eq('nothing written (the file moved under a plan in hand) → no run id', [r2.runId, r2.results[0].reason], [null, 'config_changed']);
  ok('…and the in-progress row was removed', runsNow().length === n0 && !runsNow().some((r) => r.state === 'in-progress'));
  // (c) a run log that cannot be written → nothing is written at all.
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  const before = readFileSync(CUR);
  writeFileSync(path.join(W.TMP, 'blocker'), 'a file where a folder must be');
  const r4 = await applySetup(input({ parts: ['mcp'] }), { runsFile: path.join(W.TMP, 'blocker', 'runs.jsonl') }, { expectBasis: planSetup(input({ parts: ['mcp'] })).basis });
  eq('record_failed → refused, the file byte-identical, said', [r4.runId, r4.results[0].reason, readFileSync(CUR).equals(before), /could not keep a record/.test(r4.results[0].words.simple)], [null, 'record_failed', true, true]);

  // (d) a quit (SIGKILL) mid-run: a child process dies at the second file write.
  const child = (mode) => {
    const js = `
      const MI = await import(${JSON.stringify(new URL('../src/brain/mcp-install.js', import.meta.url).href)});
      MI.__setLaunchExists(() => true);
      const { planSetup } = await import(${JSON.stringify(new URL('../src/brain/setup-install/plan.js', import.meta.url).href)});
      const { applySetup } = await import(${JSON.stringify(new URL('../src/brain/setup-install/execute.js', import.meta.url).href)});
      const { defaultIO } = await import(${JSON.stringify(new URL('../src/brain/setup-install/common.js', import.meta.url).href)});
      const { makeLocations } = await import(${JSON.stringify(new URL('./test-helpers/setup-locations-stub.js', import.meta.url).href)});
      const base = defaultIO(); let n = 0;
      const io = { ...base, writeAtomic: (p, b, m) => { n++; if (n === 2) { if (${JSON.stringify(mode)} === 'after') base.writeAtomic(p, b, m); process.kill(process.pid, 'SIGKILL'); } return base.writeAtomic(p, b, m); } };
      const inp = { harnesses: ['antigravity'], role: 'build', domain: 'd', project: 'p', repo: ${JSON.stringify(REPO)}, platform: 'darwin', home: ${JSON.stringify(HOME)}, env: {}, launch: ${JSON.stringify(LAUNCH)}, locations: makeLocations(), skillsSource: ${JSON.stringify(SRC)}, detected: { antigravity: true }, parts: ['mcp', 'instructions'] };
      const pv = planSetup(inp);
      await applySetup({ ...inp, io }, { io }, { expectBasis: pv.basis });
    `;
    return spawnSync(process.execPath, ['--input-type=module', '-e', js], { env: process.env, encoding: 'utf8', timeout: 60000 });
  };
  for (const mode of ['before', 'after']) {
    writeFileSync(CUR, '{"mcpServers":{}}\n');
    rmSync(path.join(REPO, 'AGENTS.md'), { force: true });
    rmSync(path.join(REPO, '.curator-project'), { force: true });
    const cur0 = readFileSync(CUR, 'utf8');
    const k = child(mode);
    ok(`(${mode}) the child was killed mid-run`, k.signal === 'SIGKILL', `${k.status} ${k.signal} ${k.stderr}`);
    const row = runsNow().filter((r) => r.kind === 'apply').at(-1);
    eq(`(${mode}) a row was left, in progress: written · started · pending`, [row && row.state, row && row.items.map((x) => x.outcome)], ['in-progress', ['written', 'started', 'pending']]);
    ok(`(${mode}) listRuns shows it as in progress`, listRuns().find((r) => r.runId === row.runId).state === 'in-progress');
    const u = planUndo(row.runId, { home: HOME, platform: 'darwin' });
    if (mode === 'before') {
      eq('(before) the in-flight item never changed its file: Undo puts back the one that did', [u.ok, u.items.map((x) => [x.id, x.action])], [true, [['mcp:antigravity', 'restore']]]);
      const x = await executeUndo(row.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u.basis });
      eq('(before) undone: Cursor\'s file as it was', [x.ok, readFileSync(CUR, 'utf8')], [true, cur0]);
    } else {
      eq('(after) the in-flight item DID change its file: Undo refuses honestly, putting nothing back', [u.ok, u.reason], [false, 'run_interrupted']);
      ok('(after) …said in Simple, naming the file', /closed while it was changing/.test(u.refusals[0].words.simple) && /curator-project/.test(u.refusals[0].words.simple));
      const x = await executeUndo(row.runId, { home: HOME, platform: 'darwin' });
      eq('(after) executeUndo writes nothing', [x.ok, x.reason, readFileSync(CUR, 'utf8') !== cur0], [false, 'run_interrupted', true]);
    }
  }
}

section('§3c F7: an undo that stops part way says so, is recorded, and can finish later');
{
  const { defaultIO } = await import('../src/brain/setup-install/common.js');
  writeFileSync(CUR, '{"mcpServers":{"other":{"command":"o"}}}\n');
  rmSync(path.join(REPO, 'AGENTS.md'), { force: true });
  rmSync(path.join(REPO, '.curator-project'), { force: true });
  const cur0 = readFileSync(CUR, 'utf8');
  const res = await apply(input({ parts: ['mcp', 'instructions'] }));
  // Undo goes in reverse: AGENTS.md and the marker are REMOVED (unlink), then Cursor's file RESTORED (writeAtomic).
  const io = { ...defaultIO(), writeAtomic: () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); } };
  const x = await executeUndo(res.runId, { home: HOME, platform: 'darwin', io });
  eq('stopped part way: two put back, the third refused', [x.ok, x.complete, x.results.map((r) => r.outcome)], [false, false, ['removed', 'removed', 'refused']]);
  ok('the result says it in Simple: what is back, what is not, why, what to do', x.words && /Undo stopped part way/.test(x.words.simple) && /Put back: .*AGENTS\.md/.test(x.words.simple) && /Not put back: .*mcp_config\.json/.test(x.words.simple) && /again/.test(x.words.simple), x.words && x.words.simple);
  ok('…and in Pro', x.words && /write_failed/.test(x.words.pro));
  const undoRow = R.readRuns().rows.find((r) => r.runId === x.runId);
  eq('the undo is recorded: done running, not complete, its items', [undoRow.state, undoRow.complete, undoRow.items.length], ['done', false, 3]);
  ok('listRuns: the run reads partly undone, not undone', listRuns().find((r) => r.runId === res.runId).partlyUndone === true && listRuns().find((r) => r.runId === res.runId).undone === false);
  // A second undo is no longer refused forever: the two already back are skipped.
  const u2 = planUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('a second undo offers only what is left', [u2.ok, u2.items.map((i) => i.id)], [true, ['mcp:antigravity']]);
  const x2 = await executeUndo(res.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u2.basis });
  eq('…and finishes: Cursor\'s file as it was', [x2.ok, readFileSync(CUR, 'utf8'), existsSync(path.join(REPO, 'AGENTS.md'))], [true, cur0, false]);
  eq('then already_undone', planUndo(res.runId, { home: HOME, platform: 'darwin' }).reason, 'already_undone');
  // N3: an item put back and then edited by the person is no longer ours: skipped, and the rest finishes.
  const res2 = await apply(input({ parts: ['mcp', 'instructions'] }));
  const cur1 = readFileSync(CUR, 'utf8');
  const x3 = await executeUndo(res2.runId, { home: HOME, platform: 'darwin', io });
  eq('(2) stopped part way again', x3.complete, false);
  const mine = '# the person wrote this after\n';
  writeFileSync(path.join(REPO, 'AGENTS.md'), mine);
  const u4 = planUndo(res2.runId, { home: HOME, platform: 'darwin' });
  eq('(2) the edited put-back file is skipped, only the rest is offered', [u4.ok, u4.items.map((i) => i.id), u4.skipped.map((i) => i.id)], [true, ['mcp:antigravity'], u4.skipped.map((i) => i.id)]);
  ok('(2) …and at least AGENTS.md is among the skipped', u4.skipped.some((i) => /AGENTS/.test(i.display)));
  const x4 = await executeUndo(res2.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u4.basis });
  eq('(2) the rest is put back; the person\'s edit is untouched', [x4.ok, readFileSync(CUR, 'utf8'), readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8')], [true, cur0, mine]);
  ok('(2) the answer says what was left', x4.skippedWords && /Left as it is: .*AGENTS/.test(x4.skippedWords.simple), JSON.stringify(x4.skippedWords));
  rmSync(path.join(REPO, 'AGENTS.md'), { force: true });
}

section('§4 prune');
{
  const b = getSetupBackupsDir();
  const oldId = '20250101T000000Z-cccccc';
  mkdirSync(path.join(b, oldId), { recursive: true });
  writeFileSync(path.join(b, oldId, '01-x'), 'x');
  mkdirSync(path.join(b, 'not-a-run'), { recursive: true });
  const before = readdirSync(b).length;
  const n = pruneSetupBackups();
  eq('one old run folder removed', n, 1);
  ok('recent runs and unknown names kept', existsSync(path.join(b, 'not-a-run')) && readdirSync(b).length === before - 1);
  // Audit F3: every apply and every undo prunes too (not only a caller that remembers).
  const old2 = '20250102T000000Z-dddddd';
  mkdirSync(path.join(b, old2), { recursive: true });
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  const r = await apply(input({ parts: ['mcp'] }));
  ok('F3: an apply prunes an old run folder, keeps its own', r.runId && !existsSync(path.join(b, old2)) && existsSync(path.join(b, r.runId)));
  const old3 = '20250103T000000Z-eeeeee';
  mkdirSync(path.join(b, old3), { recursive: true });
  const u = await executeUndo(r.runId, { home: HOME, platform: 'darwin' });
  ok('F3: an undo prunes an old run folder too', u.ok && !existsSync(path.join(b, old3)));
}

section('§5 M11: the cross-process lock');
{
  const lockFile = getSetupLockPath();
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    const L = await import(${JSON.stringify(new URL('../src/brain/setup-install/lock.js', import.meta.url).href)});
    const l = L.acquireLock(${JSON.stringify(lockFile)});
    console.log(l.ok ? 'held' : 'not');
    setTimeout(() => {}, 30000);
  `], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res) => child.stdout.on('data', (d) => { if (String(d).includes('held') || String(d).includes('not')) res(); }));
  writeFileSync(CUR, '{"mcpServers":{}}\n');
  const before = readFileSync(CUR, 'utf8');
  const r = await apply(input({ parts: ['mcp'] }));
  eq('M11: another process holds the lock → busy', [r.ok, r.reason], [false, 'busy']);
  ok('M11: the holder is named', r.holder && r.holder.pid === child.pid);
  eq('M11: nothing written', readFileSync(CUR, 'utf8'), before);
  const u = await executeUndo('20260101T000000Z-abcdef', { home: HOME });
  eq('M11: undo also waits for the lock', u.reason, 'busy');
  child.kill('SIGKILL');
  await new Promise((res) => child.on('exit', res));
  const r2 = await apply(input({ parts: ['mcp'] }));
  eq('a dead holder\'s lock is taken over', [r2.ok, r2.results[0].outcome], [true, 'written']);
  ok('released after the run', !existsSync(lockFile));
  // Stale by heartbeat age, holder alive (this process's parent).
  writeFileSync(lockFile, JSON.stringify({ pid: process.ppid, host: (await import('node:os')).hostname(), startedAt: 'x', token: 't' }));
  const t = new Date(Date.now() - 61_000);
  utimesSync(lockFile, t, t);
  const l2 = L.acquireLock(lockFile);
  eq('a heartbeat older than 60 s is stale', l2.ok, true);
  l2.release();
  writeFileSync(lockFile, JSON.stringify({ pid: process.ppid, host: (await import('node:os')).hostname(), startedAt: 'x', token: 'theirs' }));
  const l3 = L.acquireLock(lockFile);
  eq('a fresh lock of a live process → busy', l3.ok, false);
  const l4 = { release: L.acquireLock(path.join(W.TMP, 'other.lock')).release };
  l4.release();
  ok('release never removes another holder\'s lock', existsSync(lockFile));
  // Heartbeat.
  const hb = path.join(W.TMP, 'hb.lock');
  const l5 = L.acquireLock(hb, { heartbeatMs: 30 });
  const t0 = statSync(hb).mtimeMs;
  utimesSync(hb, new Date(t0 - 10_000), new Date(t0 - 10_000));
  await new Promise((res) => setTimeout(res, 120));
  ok('the holder\'s heartbeat refreshes the lock', statSync(hb).mtimeMs > t0 - 5000);
  l5.release();
}

section('§6 every refusal code has words in both layouts');
{
  const { REASONS, reasonWords } = await import('../src/brain/setup-install/words.js');
  const { readdirSync: rd } = await import('node:fs');
  const dir = path.join(HERE, '..', 'src', 'brain', 'setup-install');
  const codes = new Set();
  for (const f of rd(dir).filter((x) => x.endsWith('.js'))) {
    const s = readFileSync(path.join(dir, f), 'utf8');
    for (const re of [/reason: '([a-z_]+)'/g, /return '([a-z_]+)'/g, /no\('([a-z_]+)'\)/g, /refuse\('([a-z_]+)'\)/g]) for (const m of s.matchAll(re)) codes.add(m[1]);
  }
  for (const c of ['config_not_found', 'config_ambiguous', 'config_unverified', 'config_unconfirmed', 'config_moving', 'appdata_unknown']) codes.add(c);
  ok(`anti-vacuity: at least 40 codes found (${codes.size})`, codes.size >= 40);
  const missing = [...codes].filter((c) => !REASONS[c]);
  eq('no code without words', missing, []);
  // The reverse: a word nothing can produce is dead weight (every verified vendor command takes its environment).
  const sources = [...rd(dir).filter((x) => x.endsWith('.js')).map((f) => readFileSync(path.join(dir, f), 'utf8')), readFileSync(path.join(HERE, '..', 'src', 'routes', 'setup-connect.js'), 'utf8')];
  ok('the retired cli_env_unsupported has no words and no code that names it', !REASONS.cli_env_unsupported && !sources.some((t) => t.includes('cli_env_unsupported')));
  const w = reasonWords('location_unverified', { harness: 'Codex', file: '%USERPROFILE%\\.codex\\config.toml', os: 'Windows' });
  ok('placeholders filled', !/[‹›]/.test(w.simple + w.pro) && w.simple.includes('Codex') && w.pro.includes('config.toml'));
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-runs');

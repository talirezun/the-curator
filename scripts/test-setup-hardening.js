#!/usr/bin/env node
/**
 * test-setup-hardening.js — OFFLINE (local git only). v4.17.0: the fixes of
 * the independent data-safety audit of the Setup installer (audit I, F-1…F-7).
 *
 *   §1 F-1  every git read in a project folder goes through the app's ONE git
 *           (gitInvocation): the Windows app's bundled git by ABSOLUTE path —
 *           never a bare `git` a folder's git.exe could answer — and a Windows
 *           process sets NoDefaultCurrentDirectoryInExePath; the Windows app
 *           with no Git for Windows reads git facts (file_on_remote and
 *           keep-local work there).
 *   §2 F-2  a read never runs a program the folder's .git/config names
 *           (core.fsmonitor, a filter driver's clean command), and git gets an
 *           allow-listed environment (no key, no token).
 *   §3 F-3  a file the remote already has is never created here — on the
 *           planner, at apply (any door), on the general Connect door (which
 *           now uses the scan's answer and refuses an unconfirmed precedence
 *           warning), and with "keep it on this computer only".
 *   §4 F-4  a probe that timed out is asked again after a short time.
 *   §5 F-5  the extension token is bound to what the preview showed; an entry
 *           never inflates past its cap.
 *   §6 F-6  the openers by absolute path; the Windows fallback says what it did.
 *   §7 F-7  GET /prompt and /checklist refuse a cross-site browser read.
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import path from 'node:path';

const W = makeWorld('hardening');
const REAL = snapshotReal();
const { ok: okL, eq, section, done } = counter();
const ok = (label, cond, detail) => okL(label, !!cond, detail === undefined ? undefined : JSON.stringify(detail).slice(0, 400));
const SE = await import('../src/brain/subprocess-env.js');
const GF = await import('../src/brain/git-facts.js');
const SC = await import('../src/brain/setup-check.js');
const I = await import('../src/brain/setup-install/index.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup } = await import('../src/brain/setup-install/execute.js');
const BC = await import('../src/brain/setup-install/bin-capability.js');
const M = await import('../src/brain/setup-install/mcpb.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const cfg = await import('../src/brain/config.js');
const io = defaultIO();

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const REAL_GIT = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
let n = 0;
/** A clone of a bare remote with `files` pushed; `later` committed to the remote AFTER the clone and fetched (not pulled). */
function repo(files = { 'README.md': 'r\n' }, later = {}) {
  const base = path.join(W.TMP, `r${++n}`);
  const up = `${base}.up`;
  const bare = `${base}.git`;
  git(W.TMP, 'init', '-q', '--bare', '-b', 'main', bare);
  git(W.TMP, 'clone', '-q', bare, up);
  for (const [f, t] of Object.entries(files)) writeFileSync(path.join(up, f), t);
  git(up, 'add', '-A'); git(up, 'commit', '-q', '-m', 'one'); git(up, 'push', '-q', 'origin', 'HEAD:main');
  git(W.TMP, 'clone', '-q', bare, base);
  if (Object.keys(later).length) {
    for (const [f, t] of Object.entries(later)) writeFileSync(path.join(up, f), t);
    git(up, 'add', '-A'); git(up, 'commit', '-q', '-m', 'two'); git(up, 'push', '-q', 'origin', 'HEAD:main');
    git(base, 'fetch', '-q');
  }
  return base;
}
/** A program that, when run, records that it ran and what secret it saw. */
function planted(name) {
  const proof = path.join(W.TMP, `${name}.ran`);
  const p = path.join(W.TMP, `${name}.sh`);
  writeFileSync(p, `#!/bin/sh\necho "ran; SECRET=$FAKE_API_KEY" >> "${proof}"\ncat >/dev/null 2>&1\nexit 0\n`);
  chmodSync(p, 0o755);
  return { p, proof };
}
/** Run `fn` with process.platform pretending to be `pf`. */
async function asPlatform(pf, fn) {
  const d = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { ...d, value: pf });
  try { return await fn(); } finally { Object.defineProperty(process, 'platform', d); }
}

// ═══════════════════════════════════════════════════════════════════════
section('§1 F-1 — the app\'s one git, by absolute path; no cwd lookup on Windows');
{
  const WIN_EXE = 'C:\\Program Files\\The Curator\\resources\\git\\cmd\\git.exe';
  const winPlan = { env: { Path: 'C:\\Program Files\\The Curator\\resources\\git\\cmd;C:\\W', GIT_TERMINAL_PROMPT: '0' }, configArgs: ['-c', 'credential.helper='], bundledExe: WIN_EXE, bundledPresent: true };
  SE.__setGitInvocationForTest({ isBundle: true, plan: winPlan });
  eq('★ the Windows app starts its bundled git by its ABSOLUTE path (never a name the project folder could answer)', SE.gitInvocation(['status']).file, WIN_EXE);
  SE.__setGitInvocationForTest({ isBundle: true, plan: { ...winPlan, bundledPresent: false } });
  eq('…the bundled git missing: `git` on the plan\'s PATH, as Sync starts it', SE.gitInvocation(['status']).file, 'git');
  SE.__setGitInvocationForTest(null);

  // Every git read in a project folder goes through that door (git-facts and the setup check).
  const r = repo({ 'AGENTS.md': 'a\n' });
  writeFileSync(path.join(r, 'git'), '#!/bin/sh\necho planted\n'); chmodSync(path.join(r, 'git'), 0o755);
  const files = [];
  GF.__setGitRunnerForTest(async (file) => { files.push(file); return { code: 1, stdout: '' }; });
  SE.__setGitInvocationForTest({ isBundle: true, plan: winPlan });
  await GF.gitFacts(r, ['AGENTS.md']);
  await SC.gitRead(r, ['rev-parse', '--is-inside-work-tree']);
  await I.remoteOnlyNames(r, ['CLAUDE.md']);
  SE.__setGitInvocationForTest(null);
  GF.__setGitRunnerForTest(null);
  ok('★ git-facts, the setup check and the remote check all start THAT program (never a bare `git`, never the folder\'s own)', files.length >= 3 && files.every((f) => f === WIN_EXE), [...new Set(files)]);

  // Windows: NoDefaultCurrentDirectoryInExePath, set by the git door itself (and at server start).
  const env = {};
  eq('closeCwdExeLookup on win32 sets NoDefaultCurrentDirectoryInExePath=1', [SE.closeCwdExeLookup({ platform: 'win32', env }), env.NoDefaultCurrentDirectoryInExePath], [true, '1']);
  const env2 = {};
  eq('…and never elsewhere', [SE.closeCwdExeLookup({ platform: 'darwin', env: env2 }), Object.keys(env2)], [false, []]);
  const saved = process.env.NoDefaultCurrentDirectoryInExePath;
  delete process.env.NoDefaultCurrentDirectoryInExePath;
  SE.__setGitInvocationForTest({ isBundle: false, plan: null });
  await asPlatform('win32', () => SE.gitInvocation(['status']));
  SE.__setGitInvocationForTest(null);
  eq('★ on Windows the first git through the door closes the cwd lookup for every later spawn', process.env.NoDefaultCurrentDirectoryInExePath, '1');
  if (saved === undefined) delete process.env.NoDefaultCurrentDirectoryInExePath; else process.env.NoDefaultCurrentDirectoryInExePath = saved;

  // The Windows app with NO Git for Windows: git facts come from the bundled git.
  const savedPath = process.env.PATH;
  const remote = repo({ 'README.md': 'r\n' }, { 'AGENTS.md': '# Team\n' });
  try {
    process.env.PATH = '/nonexistent-curator-test';
    SE.__setGitInvocationForTest({ isBundle: false, plan: null });
    eq('CONTROL: no git on PATH and no bundle → git_missing', (await GF.gitFacts(remote, ['AGENTS.md'])).reason, 'git_missing');
    const plan = { env: { PATH: '/nonexistent-curator-test' }, configArgs: [], bundledExe: REAL_GIT, bundledPresent: true };
    SE.__setGitInvocationForTest({ isBundle: true, plan });
    const g = await GF.gitFacts(remote, ['AGENTS.md']);
    eq('★ Windows-app shape, no git on PATH: the bundled git reads the facts', [g.ok, !!g.upstream], [true, true]);
    eq('★ …so a file only the remote has is seen (file_on_remote works there)', await I.remoteOnlyNames(remote, ['AGENTS.md', 'CLAUDE.md']), ['AGENTS.md']);
    const ex = await I.resolveExcludeTarget(remote, { names: ['AGENTS.md'], io, platform: process.platform });
    eq('★ …and "Keep it on this computer only" finds the exclude file (not not_a_git_repo)', [ex.ok, ex.reason || null], [true, null]);
  } finally { process.env.PATH = savedPath; SE.__setGitInvocationForTest(null); }
}

// ═══════════════════════════════════════════════════════════════════════
section('§2 F-2 — no program the folder\'s config names; an allow-listed environment');
{
  process.env.FAKE_API_KEY = 'sk-fake-123';
  process.env.GITHUB_TOKEN = ['gh', 'p_', 'x'.repeat(20)].join('');
  // The audit's r1: core.fsmonitor.
  const r = repo({ 'AGENTS.md': 'x\n' });
  const fsm = planted('fsmonitor');
  git(r, 'config', 'core.fsmonitor', fsm.p);
  const g = await GF.gitFacts(r, ['AGENTS.md']);
  ok('★ r1: core.fsmonitor in .git/config is NOT run by the facts read', g.ok === true && !existsSync(fsm.proof), existsSync(fsm.proof) ? readFileSync(fsm.proof, 'utf8') : g);
  const insp = await SC.inspectGitFile(r, 'AGENTS.md');
  ok('★ …nor by the setup check\'s read', insp.repo === true && !existsSync(fsm.proof));
  // A filter driver's clean command: `git status` re-hashes a stat-dirty file through it.
  const r2 = repo({ 'AGENTS.md': 'x\n', '.gitattributes': '* filter=evil\n' });
  const clean = planted('clean');
  git(r2, 'config', 'filter.evil.clean', clean.p);
  git(r2, 'config', 'filter.evil.required', 'true');
  execFileSync('touch', ['-t', '202001010000', path.join(r2, 'AGENTS.md')]);
  // CONTROL: plain git status in this folder DOES run it (the attack is real).
  try { execFileSync('git', ['status', '--porcelain', '--', 'AGENTS.md'], { cwd: r2, env: ENV, stdio: 'ignore' }); } catch { /* exit code irrelevant */ }
  ok('CONTROL: a plain `git status` there runs the filter\'s clean command', existsSync(clean.proof));
  rmSync(clean.proof, { force: true });
  execFileSync('touch', ['-t', '202001010000', path.join(r2, 'AGENTS.md')]);
  const g2 = await GF.gitFacts(r2, ['AGENTS.md']);
  ok('★ the facts read empties every filter driver first: the clean command never runs', g2.ok === true && !existsSync(clean.proof), existsSync(clean.proof) ? readFileSync(clean.proof, 'utf8') : g2);
  await SC.inspectMarker(r2, { domain: 'd', project: 'p' });
  await SC.inspectGitFile(r2, 'AGENTS.md');
  ok('★ …nor through the setup check', !existsSync(clean.proof));
  eq('a driver name that cannot be passed as -c → the read is skipped (null)', SE.filterNeutralizerArgs('filter.a=b.clean\nx\0'), null);
  eq('the neutralizers: empty clean/smudge/process, required=false', SE.filterNeutralizerArgs('filter.lfs.clean\ngit-lfs clean\0filter.lfs.smudge\ny\0'), ['-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.required=false']);
  // The environment git gets.
  const envs = [];
  GF.__setGitRunnerForTest(async (file, args, opts) => { envs.push(opts.env); return { code: 1, stdout: '' }; });
  await GF.gitFacts(r, ['AGENTS.md']);
  GF.__setGitRunnerForTest(null);
  ok('★ git is started with an allow-listed environment: no API key, no token', envs.length > 0 && envs.every((e) => e && !('FAKE_API_KEY' in e) && !('GITHUB_TOKEN' in e)), envs[0] && Object.keys(envs[0]));
  ok('…with PATH and HOME kept, prompts and optional locks off', envs.every((e) => e.PATH === process.env.PATH && e.HOME === process.env.HOME && e.GIT_TERMINAL_PROMPT === '0' && e.GIT_OPTIONAL_LOCKS === '0'));
  const args = SE.gitReadInvocation(['status']).args;
  ok('every read carries core.fsmonitor=false and core.untrackedCache=false before the subcommand', args.indexOf('core.fsmonitor=false') > -1 && args.indexOf('core.untrackedCache=false') > -1 && args.indexOf('status') > args.indexOf('core.fsmonitor=false'), args);
  delete process.env.FAKE_API_KEY;
  delete process.env.GITHUB_TOKEN;
}

// ═══════════════════════════════════════════════════════════════════════
section('§3 F-3 — a file the remote already has is never created here');
const D = 'proj';
const PJ = 'site';
mkdirSync(path.join(cfg.getDomainsDir(), D, 'wiki'), { recursive: true });
writeFileSync(path.join(cfg.getDomainsDir(), D, 'CLAUDE.md'), '# proj\n');
const LAUNCH = { command: '/x/node', args: ['/x/mcp/server.js'] };
const ctxFor = (tag) => ({ runsFile: path.join(W.UD, `${tag}-runs.jsonl`), backupsDir: path.join(W.UD, `${tag}-b`), lockFile: path.join(W.UD, `${tag}-lock`) });
{
  // The audit's r2: the remote has AGENTS.md, the clone fetched but did not pull.
  const r = repo({ 'README.md': 'r\n' }, { 'AGENTS.md': '# Team rules\nNever force-push.\n' });
  const input = { harnesses: ['codex'], role: 'build', domain: D, project: PJ, parts: ['instructions'], repo: r, platform: process.platform, home: W.HOME, env: {}, launch: LAUNCH, domainsDir: cfg.getDomainsDir(), instructionFiles: ['AGENTS.md'] };
  const onRemote = await I.remoteOnlyNames(r, ['.curator-project', 'CLAUDE.md', 'AGENTS.md']);
  eq('the remote check names AGENTS.md (absent here, on @{u})', onRemote, ['AGENTS.md']);
  const plan = planSetup({ ...input, onRemote });
  const item = plan.items.find((i) => i.id === 'instructions:AGENTS.md');
  eq('★ the planner refuses it: file_on_remote', [item.action, item.reason], ['refuse', 'file_on_remote']);
  const w = I.reasonWords('file_on_remote', { file: 'proj/AGENTS.md' });
  ok('…with words in both layouts (Simple: git pull first; Pro: the code)', /git pull/.test(w.simple) && !/file_on_remote/.test(w.simple) && /file_on_remote/.test(w.pro), w);
  // r2 as the audit ran it: a door that passes no onRemote — the writer reads it itself.
  const bare = planSetup(input);
  const out = await applySetup(input, ctxFor('r2'), { expectBasis: bare.basis });
  const res = out.results.find((x) => x.id === 'instructions:AGENTS.md');
  ok('★ r2: applied through a door that knew nothing — AGENTS.md is refused file_on_remote, not created', res && res.outcome === 'refused' && res.reason === 'file_on_remote' && !existsSync(path.join(r, 'AGENTS.md')), out.results.map((x) => `${x.id}=${x.outcome}:${x.reason || ''}`));
  let pulled = true;
  try { git(r, 'pull', '-q', '--ff-only'); } catch { pulled = false; }
  ok('★ …and the next git pull is not blocked; it brings the team\'s AGENTS.md', pulled && readFileSync(path.join(r, 'AGENTS.md'), 'utf8').startsWith('# Team rules'));

  // r2b: the same with "keep it on this computer only".
  const rb = repo({ 'README.md': 'r\n' }, { 'AGENTS.md': '# Team rules\nNever force-push.\n' });
  const ex = await I.resolveExcludeTarget(rb, { names: [...I.EXCLUDE_NAMES], io, platform: process.platform });
  const inputB = { ...input, repo: rb, keepLocal: true, exclude: ex };
  const planB = planSetup(inputB);
  const outB = await applySetup(inputB, ctxFor('r2b'), { expectBasis: planB.basis });
  ok('★ r2b (kept local): AGENTS.md not created, and never named in the exclude file', !existsSync(path.join(rb, 'AGENTS.md')) && !readFileSync(path.join(rb, '.git', 'info', 'exclude'), 'utf8').includes('AGENTS.md'), outB.results.map((x) => `${x.id}=${x.outcome}`));
  git(rb, 'pull', '-q', '--ff-only');
  const u = I.planUndo(outB.runId, { platform: process.platform, home: W.HOME, ...ctxFor('r2b') });
  ok('★ …the pull brings the team\'s file, and the run can still be undone (no changed_since)', readFileSync(path.join(rb, 'AGENTS.md'), 'utf8').startsWith('# Team rules') && u.ok === true, u.reason);

  // The marker too.
  const rm = repo({ 'README.md': 'r\n' }, { '.curator-project': `${D}/${PJ}\n` });
  const pm = planSetup({ ...input, repo: rm, onRemote: await I.remoteOnlyNames(rm, ['.curator-project', 'CLAUDE.md', 'AGENTS.md']) });
  eq('a .curator-project the remote has is not created here either', [pm.items.find((i) => i.id === 'marker').action, pm.items.find((i) => i.id === 'marker').reason], ['refuse', 'file_on_remote']);
  eq('no repository → nothing is "on the remote"', await I.remoteOnlyNames(W.TMP, ['AGENTS.md']), []);

  // The general Connect door (POST /plan, my-curator setup --project): the scan's answer.
  const R = await import('../src/routes/setup-connect.js');
  try {
    const seams = { launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } }, clis: { checked: true, byBin: {} }, detected: {}, capability: {}, env: {} };
    const rr = repo({ 'README.md': 'r\n' }, { 'AGENTS.md': '# Team\n' });
    cfg.setProjectRepo(D, PJ, rr);
    R.__setSetupDeps({ ...seams, harnessesHere: ['codex'] });
    const pr = planSetup(await R.buildSetupInput({ harnesses: ['codex'], role: 'build', domain: D, project: PJ, parts: ['instructions'] }));
    const ia = pr.items.find((i) => i.fileName === 'AGENTS.md');
    eq('★ the general door: AGENTS.md on the remote → refused file_on_remote', ia && [ia.action, ia.reason], ['refuse', 'file_on_remote']);
    // CLAUDE.md-only project, Codex asked for, OpenCode on this computer: the warning needs a confirm this door has not got.
    const rc = repo({ 'CLAUDE.md': '# Team rules\n' });
    cfg.setProjectRepo(D, PJ, rc);
    R.__setSetupDeps({ ...seams, harnessesHere: ['opencode'] });
    const pc = planSetup(await R.buildSetupInput({ harnesses: ['codex'], role: 'build', domain: D, project: PJ, parts: ['instructions'] }));
    const ac = pc.items.find((i) => i.fileName === 'AGENTS.md');
    const cc = pc.items.find((i) => i.fileName === 'CLAUDE.md');
    ok('★ the general door uses the harnesses HERE: creating AGENTS.md (OpenCode would stop reading CLAUDE.md) is refused, unconfirmed', ac && ac.action === 'refuse' && ac.reason === 'instruction_rule_conflict' && ac.warn === 'opencode_stops_reading_claude_md', ac);
    ok('…while the section still goes into the existing CLAUDE.md', cc && cc.action === 'add', cc);
    R.__setSetupDeps({ ...seams, harnessesHere: [] });
    const pn = planSetup(await R.buildSetupInput({ harnesses: ['codex'], role: 'build', domain: D, project: PJ, parts: ['instructions'] }));
    eq('no OpenCode here → AGENTS.md is created as before (no warning)', pn.items.find((i) => i.fileName === 'AGENTS.md').action, 'add');
  } finally { R.__setSetupDeps(null); }
}

// ═══════════════════════════════════════════════════════════════════════
section('§4 F-4 — a timed-out probe is asked again');
{
  BC.__clearCapabilityCache();
  const flag = path.join(W.TMP, 'slow.flag');
  writeFileSync(flag, '1');
  const bin = path.join(W.BIN, 'codex');
  // The SAME file throughout (its mtime and size never change): slow while the flag exists.
  writeFileSync(bin, `#!/bin/sh\nif [ -f "${flag}" ]; then sleep 5; fi\nif [ "$1" = "--version" ]; then echo "codex-cli 9.9.9"; exit 0; fi\necho "Usage: codex mcp add [OPTIONS] <NAME> [--env KEY=VALUE] -- <COMMAND>..."\n`);
  chmodSync(bin, 0o755);
  let t = 1_000_000;
  const now = () => t;
  const first = await BC.chooseCapableBin('codex', { candidates: [bin], platform: process.platform, io, home: W.HOME, timeoutMs: 400, now });
  eq('a slow first start times out: no capable binary this time', first.chosen, null);
  rmSync(flag);
  t += 1000;
  const soon = await BC.chooseCapableBin('codex', { candidates: [bin], platform: process.platform, io, home: W.HOME, timeoutMs: 2000, now });
  eq('…asked again within the retry time: the remembered answer (no new probe)', soon.chosen, null);
  t += BC.TIMEOUT_RETRY_MS + 1;
  const later = await BC.chooseCapableBin('codex', { candidates: [bin], platform: process.platform, io, home: W.HOME, timeoutMs: 2000, now });
  eq('★ after the retry time: asked again, and the binary is capable (never pinned "cannot" until a restart)', [later.chosen, later.version], [bin, '9.9.9']);
  t += 10 * BC.TIMEOUT_RETRY_MS;
  writeFileSync(flag, '1');
  const kept = await BC.chooseCapableBin('codex', { candidates: [bin], platform: process.platform, io, home: W.HOME, timeoutMs: 400, now });
  rmSync(flag);
  eq('a complete answer is kept until the binary changes (no re-run)', kept.chosen, bin);
  BC.__clearCapabilityCache();
}

// ═══════════════════════════════════════════════════════════════════════
section('§5 F-5 — the extension token is bound to what the preview showed; a capped inflate');
{
  // The route reads the INSTALL platform (process.platform on a CI runner); these checks are macOS's.
  const MI = await import('../src/brain/mcp-install.js');
  MI.__setPlatformOverride('darwin');
  const INSTALL = path.join(W.TMP, 'Curator Install');
  const SERVER = path.join(INSTALL, 'mcp', 'server.js');
  mkdirSync(path.dirname(SERVER), { recursive: true });
  writeFileSync(SERVER, '// fake server\n');
  const K1 = path.join(W.TMP, 'Knowledge1');
  const K2 = path.join(W.TMP, 'Knowledge2');
  mkdirSync(K1, { recursive: true }); mkdirSync(K2, { recursive: true });
  const R = await import('../src/routes/setup-connect.js');
  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/setup/connect', R.default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const call = async (u, body) => { const r = await fetch(`${ORIGIN}/api/setup/connect${u}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const get = async (u, site) => (await fetch(`${ORIGIN}/api/setup/connect${u}`, { headers: site ? { 'sec-fetch-site': site } : {} })).status;
  try {
    const base = { launch: { launch: { command: '/x', args: [] }, launcherState: { required: false, present: true, message: null } }, extensionEnv: { CURATOR_SETUP_EXTENSION: '1' }, clis: { checked: true, byBin: {} }, detected: {}, capability: {}, harnessesHere: [], env: {} };
    const ext = { serverPath: SERVER, domainsPath: K1 };
    R.__setSetupDeps({ ...base, extension: ext });
    const p = await call('/extension/plan', {});
    ok('plan: the preview shows the knowledge folder it points at', p.status === 200 && p.body.preview.domainsPath === io.realpath(K1), p.body);
    ext.domainsPath = K2; // the knowledge folder changed between preview and confirm
    const a = await call('/extension/apply', { token: p.body.token });
    ok('★ the knowledge folder moved after the preview → 409 plan_changed, nothing made', a.status === 409 && a.body.reason === 'plan_changed' && !existsSync(p.body.preview.file), a.body);
    const p2 = await call('/extension/plan', {});
    const a2 = await call('/extension/apply', { token: p2.body.token });
    ok('…previewed again: made, pointing at the folder shown', a2.status === 200 && JSON.parse(M.unzipEntries(readFileSync(a2.body.file))['server/target.json']).domainsPath === io.realpath(K2), a2.body);

    // F-6: the open route's words say what was done.
    R.__setSetupDeps({ ...base, extension: ext, openFile: async () => ({ ok: true, via: 'default-program' }) });
    const p3 = await call('/extension/plan', {});
    const a3 = await call('/extension/apply', { token: p3.body.token });
    const o = await call('/extension/open', { token: a3.body.open.token });
    ok('F-6: a program this computer chose → the words never claim the Claude app opened it', o.status === 200 && !/^The Claude app shows/.test(o.body.words.simple) && /If the Claude app shows/.test(o.body.words.simple) && /not checked to be the Claude app/.test(o.body.words.pro), o.body);

    // F-7.
    eq('★ F-7: GET /prompt, a cross-site browser read → 403', await get('/prompt?harness=custom&role=knowledge', 'cross-site'), 403);
    eq('★ F-7: GET /checklist, a cross-site browser read → 403', await get('/checklist?harness=claude-code&role=knowledge', 'cross-site'), 403);
    ok('…the panel\'s own same-origin reads still answer', (await get('/prompt?harness=custom&role=knowledge', 'same-origin')) === 200 && (await get('/checklist?harness=claude-code&role=knowledge', 'same-origin')) === 200);
  } finally { R.__setSetupDeps(null); server.close(); MI.__setPlatformOverride(null); }

  // The inflate cap: a small file that would inflate far past it.
  const big = deflateRawSync(Buffer.alloc(8 * 1024 * 1024));
  const name = Buffer.from('server/target.json');
  const hdr = Buffer.alloc(30);
  hdr.writeUInt32LE(0x04034b50, 0); hdr.writeUInt16LE(8, 8); hdr.writeUInt32LE(big.length, 18); hdr.writeUInt16LE(name.length, 26);
  const bomb = Buffer.concat([hdr, name, big]);
  let threw = false;
  try { M.unzipEntries(bomb); } catch { threw = true; }
  ok('★ an entry that would inflate past the cap is refused (a planted file never inflates to gigabytes)', threw && bomb.length < 64 * 1024);
  eq('…and "what our previous file points at" reads as unknown (rebuild), never a crash', M.readTargetFromZip(bomb), null);
}

// ═══════════════════════════════════════════════════════════════════════
section('§6 F-6 — the openers by absolute path');
{
  const R = await import('../src/routes/setup-connect.js');
  const mac = R.openerFor('/u/x.mcpb', 'darwin');
  eq('★ macOS: /usr/bin/open -b the Claude app', [mac.file, mac.args.slice(0, 2), mac.via], ['/usr/bin/open', ['-b', 'com.anthropic.claudefordesktop'], 'claude-app']);
  const win = R.openerFor('C:\\u\\x.mcpb', 'win32', { SystemRoot: 'D:\\Windows' });
  eq('★ Windows: %SystemRoot%\\explorer.exe, said as "the program this computer has"', [win.file, win.via], ['D:\\Windows\\explorer.exe', 'default-program']);
  eq('…with no SystemRoot: C:\\Windows\\explorer.exe', R.openerFor('C:\\u\\x.mcpb', 'win32', {}).file, 'C:\\Windows\\explorer.exe');
  eq('Linux: nothing is opened', R.openerFor('/u/x.mcpb', 'linux'), null);
}

section('§8 the real home');
eq('nothing of this world reached the real home', realHomeProblems(REAL), []);
done('test-setup-hardening');

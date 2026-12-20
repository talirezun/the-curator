#!/usr/bin/env node
/**
 * test-cli-setup.js — OFFLINE. `my-curator setup` (src/cli/setup.js), run by
 * SPAWNING bin/curator.js with an isolated user-data folder, domains folder
 * and a FAKE home (CURATOR_TEST_INSTALL_HOME), so nothing real is read or
 * written and no harness probe runs.
 *
 *   §1 usage errors exit 2 with nothing on stdout
 *   §2 PREVIEW BY DEFAULT: without --yes nothing is written (the fake home is
 *      byte-identical, no run is recorded); --dry-run beats --yes; a stray
 *      value after --yes is not a yes
 *   §3 --yes applies the preview, keeps the old bytes as an exact prefix,
 *      records a run; stdout is the product, stderr is empty on success
 *   §4 repeatable: a second run is all "nothing to change" and records no run
 *   §5 a refusal exits 1, the first reason code is on stderr, the preview is on
 *      stdout, nothing is written
 *   §6 --runs, --undo (preview, apply, again, bad id), --json
 *   §7 the cross-process lock: a held lock → exit 1 busy, nothing written
 *   §8 --repo: typed folder, the marker rule, recorded only on a clean apply
 *   §9 F1: --repo refuses the knowledge folder, a domain, home and a harness's settings folder
 *   §10 F8: "Recorded" is said only when the record reads back; else exit 1 record_failed
 *   and the real home is untouched.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, lstatSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'curator.js');
const REAL = snapshotReal();
const W = makeWorld('cli-setup');
const { ok, eq, section, done } = counter();
const { TMP, HOME, UD } = W;
const DOM = path.join(TMP, 'domains');
const REPO = path.join(TMP, 'exhibit-site');
const D = 'early-computing';
const PJ = 'exhibit-site';
mkdirSync(path.join(DOM, D, 'wiki'), { recursive: true });
mkdirSync(REPO, { recursive: true });
writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# Early computing\n');
// v4.21.0 (F2): Setup answers only for a project that is here, so the project exists (a brief), as on a real computer.
{
  const env0 = { d: process.env.CURATOR_TEST_DOMAINS_DIR, u: process.env.CURATOR_TEST_USER_DATA_DIR };
  process.env.CURATOR_TEST_DOMAINS_DIR = DOM; process.env.CURATOR_TEST_USER_DATA_DIR = UD;
  const WS = await import('../src/brain/working-state.js');
  // exhibit-site, and the projects §9 and §10 name (other-<length of the refusal code>, second-site).
  for (const name of [PJ, 'second-site', ...['repo_knowledge_folder', 'repo_is_home', 'repo_harness_folder'].map((c) => 'other-' + c.length)]) {
    const made = await WS.createProject(D, name, { brief: '# ' + name + '\n\nA project of this suite.\n' });
    if (!made || made.ok === false) throw new Error('could not make the project ' + name + ': ' + JSON.stringify(made));
  }
  if (env0.d === undefined) delete process.env.CURATOR_TEST_DOMAINS_DIR; else process.env.CURATOR_TEST_DOMAINS_DIR = env0.d;
  if (env0.u === undefined) delete process.env.CURATOR_TEST_USER_DATA_DIR; else process.env.CURATOR_TEST_USER_DATA_DIR = env0.u;
}

const CODEX_DIR = path.join(HOME, '.codex');
const CODEX = path.join(CODEX_DIR, 'config.toml');
const ORIGINAL = '# my own settings\nmodel = "gpt"\n\n[mcp_servers.other]\ncommand = "npx"\n';
mkdirSync(CODEX_DIR, { recursive: true });
writeFileSync(CODEX, ORIGINAL);

function run(args, { env = {} } = {}) {
  const r = spawnSync(process.execPath, [BIN, ...args], {
    cwd: ROOT, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, HOME, CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_INSTALL_HOME: HOME, CURATOR_TEST_INSTALL_PLATFORM: 'darwin',
      CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_MCP_LAUNCHER_DIR: W.BIN, ...env },
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}
function tree(dir) {
  const out = [];
  const walk = (d, rel) => {
    let names; try { names = readdirSync(d).sort(); } catch { return; }
    for (const n of names) {
      const a = path.join(d, n); const st = lstatSync(a);
      if (st.isDirectory()) walk(a, `${rel}/${n}`);
      else out.push(`${rel}/${n}:${createHash('sha256').update(readFileSync(a)).digest('hex').slice(0, 12)}`);
    }
  };
  walk(dir, '');
  return out.join('\n');
}
const runsFile = path.join(UD, '.setup-install', 'runs.jsonl');
const runIdOf = (text) => (/Run (\d{8}T\d{6}Z-[0-9a-f]{6})/.exec(text) || [])[1] || null;

section('§1 — usage errors exit 2, stdout empty');
{
  for (const [label, args] of [
    ['no --harness', ['setup']],
    ['an unknown option', ['setup', '--harness', 'codex', '--entry', 'x']],
    ['a bad role', ['setup', '--harness', 'codex', '--role', 'owner']],
    ['a malformed project', ['setup', '--harness', 'codex', '--project', 'nodomain']],
    ['an unknown domain', ['setup', '--harness', 'codex', '--project', 'nope/x']],
    ['an unknown harness', ['setup', '--harness', 'emacs']],
    ['a bad part', ['setup', '--harness', 'codex', '--only', 'hooks']],
    ['--repo without a project', ['setup', '--harness', 'codex', '--repo', REPO]],
    ['--repo relative', ['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--repo', 'rel/dir']],
    ['--repo not a folder', ['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--repo', path.join(TMP, 'nothing-here')]],
    ['--undo without an id', ['setup', '--undo']],
    ['--undo with a path-like id', ['setup', '--undo', '../../etc']],
  ]) {
    const r = run(args);
    ok(`${label} → exit 2, stdout empty, usage on stderr`, r.code === 2 && r.out === '' && /my-curator setup/.test(r.err), `${r.code} ${r.err.slice(0, 80)}`);
  }
}

section('§2 — preview by default: nothing is written');
{
  const before = tree(HOME);
  const udBefore = tree(UD);
  const r = run(['setup', '--harness', 'codex']);
  ok('exit 0, "preview (nothing was changed)" on stdout, stderr empty', r.code === 0 && /preview \(nothing was changed\)/.test(r.out) && r.err === '', `${r.code} ${r.err}`);
  ok('the preview lists Codex\'s settings and the skill in plain words, and the command to apply', /Codex/.test(r.out) && /Skills — add my-curator/.test(r.out) && /To apply: my-curator setup --harness codex --role knowledge --yes|To apply: my-curator setup --harness codex --yes/.test(r.out));
  ok('it says copies are kept and Undo works for 30 days, and when to restart', /30 days/.test(r.out) && /restart|reopen/i.test(r.out));
  eq('the fake home is byte-identical after a preview', tree(HOME), before);
  eq('...and user data too (no run, no lock left behind)', tree(UD), udBefore);
  ok('no run is recorded', !existsSync(runsFile));
  for (const [label, args] of [['--yes with --dry-run (dry-run wins)', ['--yes', '--dry-run']], ['--yes followed by a stray word (not a yes)', ['--yes', 'now']], ['--yes=false', ['--yes=false']]]) {
    const x = run(['setup', '--harness', 'codex', ...args]);
    ok(`${label}: writes nothing`, tree(HOME) === before && !existsSync(runsFile) && x.code === 0, `${x.code}`);
  }
  eq('Codex\'s own file is still exactly the original', readFileSync(CODEX, 'utf8'), ORIGINAL);
}

section('§3 — --yes applies');
let runId;
{
  const r = run(['setup', '--harness', 'codex', '--yes']);
  runId = runIdOf(r.out);
  ok('exit 0, "Done. Run <id>", stderr empty', r.code === 0 && !!runId && r.err === '', `${r.code} ${r.err}`);
  const now = readFileSync(CODEX, 'utf8');
  ok('Codex\'s file: the old bytes are an EXACT prefix, our table follows', now.startsWith(ORIGINAL) && /\[mcp_servers\.my-curator\]/.test(now) && now.length > ORIGINAL.length);
  ok('the skill folder was copied to the shared skills folder', existsSync(path.join(HOME, '.agents', 'skills', 'my-curator', 'SKILL.md')));
  ok('the run is recorded, and its backup is in user data (not beside the file)', existsSync(runsFile) && existsSync(path.join(UD, '.setup-install', 'backups', runId)) && !readdirSync(CODEX_DIR).some((n) => /backup|\.tmp-/.test(n)));
  ok('stdout says how to undo and what to restart', new RegExp(`my-curator setup --undo ${runId} --yes`).test(r.out) && /reopen|restart/i.test(r.out));
}

section('§4 — repeatable');
{
  const before = tree(HOME);
  const p = run(['setup', '--harness', 'codex']);
  ok('a second preview: nothing to change, exit 0', p.code === 0 && /Nothing to change|already set up/i.test(p.out) && !/To apply/.test(p.out));
  const rows = readFileSync(runsFile, 'utf8').trim().split('\n').length;
  const y = run(['setup', '--harness', 'codex', '--yes']);
  ok('a second --yes: "Nothing needed changing", exit 0', y.code === 0 && /Nothing needed changing/.test(y.out));
  eq('...no new run row, the home unchanged', `${readFileSync(runsFile, 'utf8').trim().split('\n').length}|${tree(HOME) === before}`, `${rows}|true`);
}

section('§5 — a refusal exits 1');
{
  const before = tree(HOME);
  // v4.17.0: Cursor is a custom harness now; Antigravity (not found here) is the refusal case.
  const r = run(['setup', '--harness', 'antigravity', '--only', 'mcp', '--yes']);
  ok('Antigravity is not found here: exit 1, the reason code on stderr', r.code === 1 && /not_detected/.test(r.err), `${r.code} ${r.err}`);
  ok('stdout still says what happened, in plain words', /Antigravity/.test(r.out) && /not found|was not found/i.test(r.out));
  ok('no Antigravity settings file was created', !existsSync(path.join(HOME, '.gemini', 'config', 'mcp_config.json')));
  eq('the fake home is byte-identical', tree(HOME), before);
}

section('§6 — --runs, --undo, --json');
{
  const runs = run(['setup', '--runs']);
  ok('--runs lists the run', runs.code === 0 && runs.out.includes(runId));
  const j = run(['setup', '--runs', '--json']);
  ok('--runs --json is JSON with the run', (() => { try { return JSON.parse(j.out).runs[0].runId === runId; } catch { return false; } })());
  const pj = run(['setup', '--harness', 'codex', '--json']);
  ok('a --json preview is JSON with items, words and writes', (() => { try { const o = JSON.parse(pj.out); return o.preview === true && Array.isArray(o.items) && 'writes' in o; } catch { return false; } })());

  const before = tree(HOME);
  const up = run(['setup', '--undo', runId]);
  ok('--undo previews by default (exit 0, nothing changed)', up.code === 0 && /preview/.test(up.out) && tree(HOME) === before);
  const un = run(['setup', '--undo', runId, '--yes']);
  ok('--undo --yes puts it back: Codex\'s file is the original, bytes exact', un.code === 0 && /Undone/.test(un.out) && readFileSync(CODEX, 'utf8') === ORIGINAL);
  ok('...and the skill folder we added is gone', !existsSync(path.join(HOME, '.agents', 'skills', 'my-curator')));
  const again = run(['setup', '--undo', runId, '--yes']);
  ok('undoing the same run again → exit 1 already_undone', again.code === 1 && /already_undone/.test(again.err));
  const gone = run(['setup', '--undo', '20200101T000000Z-aaaaaa']);
  ok('an unknown run → exit 1 run_not_found', gone.code === 1 && /run_not_found/.test(gone.err));
}

section('§7 — the cross-process lock');
{
  const { acquireLock } = await import('../src/brain/setup-install/index.js');
  const lock = acquireLock(path.join(UD, '.setup-install', 'setup-install.lock'));
  ok('this process holds the lock', lock.ok);
  const before = tree(HOME);
  const r = run(['setup', '--harness', 'codex', '--yes']);
  ok('--yes while the lock is held → exit 1 busy, nothing written', r.code === 1 && /busy/.test(r.err) && /Another Setup change/.test(r.out) && tree(HOME) === before, `${r.code} ${r.err}`);
  const u = run(['setup', '--undo', runId, '--yes']);
  ok('...and --undo --yes is refused the same way', u.code === 1);
  lock.release();
  const ok2 = run(['setup', '--harness', 'codex', '--yes']);
  ok('once the lock is released the same command works', ok2.code === 0 && /Done\. Run/.test(ok2.out));
  run(['setup', '--undo', runIdOf(ok2.out), '--yes']);
}

section('§8 — --repo');
{
  writeFileSync(path.join(REPO, 'README.md'), '# site\n');
  // a marker naming ANOTHER project refuses the instruction parts and the folder is not recorded
  writeFileSync(path.join(REPO, '.curator-project'), 'other-domain/other-project\n');
  const bad = run(['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--repo', REPO, '--only', 'instructions', '--yes']);
  ok('a marker naming another project → exit 1 marker_wrong_project, AGENTS.md not written', bad.code === 1 && /marker_wrong_project/.test(bad.err) && !existsSync(path.join(REPO, 'AGENTS.md')));
  ok('...the folder is NOT recorded', !/exhibit-site/.test(configText()));
  rmMarker();
  const pre = run(['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--repo', REPO, '--only', 'instructions']);
  ok('preview with --repo: says what it would record, writes nothing', pre.code === 0 && /would also record/i.test(pre.out) && !existsSync(path.join(REPO, 'AGENTS.md')) && !/exhibit-site/.test(configText()));
  const good = run(['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--repo', REPO, '--only', 'instructions', '--yes']);
  ok('--yes: AGENTS.md carries the section and the marker names the project', good.code === 0 && /Working state/.test(readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8')) && readFileSync(path.join(REPO, '.curator-project'), 'utf8').includes(`${D}/${PJ}`), `${good.code} ${good.err}`);
  ok('...and the typed folder is recorded as this project\'s folder on this computer', configText().includes(REPO));
  ok('...nothing was staged or committed (no .git created)', !existsSync(path.join(REPO, '.git')));
  ok('role defaults to build when a project is given', /AGENTS\.md/.test(good.out) && /curator-project/.test(good.out));
  // the recorded folder now serves with no --repo
  const next = run(['setup', '--harness', 'codex', '--project', `${D}/${PJ}`, '--only', 'instructions']);
  ok('with the folder recorded, no --repo is needed: nothing to change', next.code === 0 && /Nothing to change|already set up/i.test(next.out));
}

section('§9 — F1: --repo is never the knowledge folder, home or a harness\'s settings folder');
{
  mkdirSync(path.join(HOME, '.claude'), { recursive: true });
  const before = tree(DOM);
  for (const [name, dir, code] of [
    ['a domain folder', path.join(DOM, D), 'repo_knowledge_folder'],
    ['the knowledge folder', DOM, 'repo_knowledge_folder'],
    ['home', HOME, 'repo_is_home'],
    ['~/.claude', path.join(HOME, '.claude'), 'repo_harness_folder'],
  ]) {
    for (const extra of [['--only', 'instructions'], ['--only', 'mcp']]) {
      const r = run(['setup', '--harness', 'codex', '--project', `${D}/other-${code.length}`, '--repo', dir, ...extra, '--yes']);
      ok(`${name} ${extra.join(' ')} → exit 1 ${code}, said, nothing written or recorded`, r.code === 1 && new RegExp(code).test(r.err) && /Nothing was changed/.test(r.out) && !/Recorded/.test(r.out) && !configText().includes(dir + '"'), `${r.code} ${r.out} ${r.err}`);
    }
  }
  eq('the knowledge folder is byte-identical', tree(DOM), before);
  ok('no marker in the domain folder or home', !existsSync(path.join(DOM, D, '.curator-project')) && !existsSync(path.join(HOME, '.curator-project')) && !existsSync(path.join(HOME, 'CLAUDE.md')));
}

section('§10 — F8: "Recorded" only when the record reads back');
{
  const REPO2 = path.join(TMP, 'second-site');
  mkdirSync(REPO2, { recursive: true });
  const cfg = path.join(UD, '.curator-config.json');
  const { chmodSync } = await import('node:fs');
  chmodSync(cfg, 0o000);
  let r;
  try { r = run(['setup', '--harness', 'codex', '--project', `${D}/second-site`, '--repo', REPO2, '--only', 'instructions', '--yes']); } finally { chmodSync(cfg, 0o600); }
  ok('a record that cannot be written → exit 1 record_failed, never "Recorded", says so', r.code === 1 && /record_failed/.test(r.err) && !/^Recorded/m.test(r.out) && /could not be recorded/.test(r.out), `${r.code} ${r.out} ${r.err}`);
  ok('…and the folder is not in the record', !configText().includes(REPO2));
}

section('§11 — v4.17.0: --harness custom --name, --keep-local, --extension');
{
  eq('--name without --harness custom → usage, exit 2', run(['setup', '--harness', 'codex', '--name', 'Zed']).code, 2);
  eq('--name that is not a plain label → usage, exit 2', run(['setup', '--harness', 'custom', '--name', 'x`;rm']).code, 2);
  const before = tree(HOME);
  const c = run(['setup', '--harness', 'custom', '--name', 'Zed AI']);
  ok('custom preview: exit 0 (its connection is never ours to write), the steps for its own entry printed', c.code === 0 && /Its connection is yours to add/.test(c.out) && /--harness custom --name "Zed AI"/.test(c.out) && /add a server named `my-curator`/.test(c.out), `${c.code} ${c.err} ${c.out.slice(0, 300)}`);
  eq('…a preview writes nothing', tree(HOME), before);
  const cy = run(['setup', '--harness', 'custom', '--name', 'Zed AI', '--yes']);
  ok('custom --yes: the skills go into ~/.agents/skills, no harness settings file is touched, exit 0', cy.code === 0 && existsSync(path.join(HOME, '.agents', 'skills', 'my-curator', 'SKILL.md')) && !existsSync(path.join(HOME, '.cursor')), `${cy.code} ${cy.err}`);
  eq('--keep-local without --project → usage, exit 2', run(['setup', '--harness', 'codex', '--keep-local']).code, 2);
  const e = run(['setup', '--harness', 'claude-desktop', '--extension']);
  ok('--extension while the switch is off → exit 1 extension_unverified, nothing made', e.code === 1 && /extension_unverified/.test(e.err) && !existsSync(path.join(UD, '.setup-install', 'extension')), `${e.code} ${e.err}`);
  eq('--extension with another harness → usage, exit 2', run(['setup', '--harness', 'codex', '--extension']).code, 2);
  const ep = run(['setup', '--harness', 'claude-desktop', '--extension'], { env: { CURATOR_SETUP_EXTENSION: '1' } });
  ok('switch on (owner test): a preview, nothing made', ep.code === 0 && /preview/.test(ep.out) && !existsSync(path.join(UD, '.setup-install', 'extension')), `${ep.code} ${ep.err} ${ep.out}`);
  const ey = run(['setup', '--harness', 'claude-desktop', '--extension', '--yes'], { env: { CURATOR_SETUP_EXTENSION: '1' } });
  ok('--yes: the file made in user data, its path printed, never opened, and how to undo', ey.code === 0 && existsSync(path.join(UD, '.setup-install', 'extension', 'my-curator.mcpb')) && /Open it/.test(ey.out) && /--undo/.test(ey.out), `${ey.code} ${ey.err} ${ey.out}`);
}

section('the real home');
{
  const problems = realHomeProblems(REAL);
  ok('the real home\'s harness files, backups and skill folders are untouched', problems.length === 0, problems.join('; '));
}
done('test-cli-setup');

function configText() {
  const f = path.join(UD, '.curator-config.json');
  try { return readFileSync(f, 'utf8'); } catch { return ''; }
}
function rmMarker() { try { unlinkSync(path.join(REPO, '.curator-project')); } catch { /* none */ } }

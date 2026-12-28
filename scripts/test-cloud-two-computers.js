#!/usr/bin/env node
/**
 * test-cloud-two-computers.js — OFFLINE. v4.22.0, the owner's test T9: Claude &
 * ChatGPT was set up on one computer; the backup of a second one reached
 * GitHub, but the phone's copy stayed a day old, because the second computer
 * did not know the server until the first had backed up again.
 *
 * Two computers (each its own process, user data, knowledge folder and git
 * folder) and one GitHub (a local bare repository, real git). Nothing is run
 * on A between its press and B's backup.
 *
 *   A sets up → B backs up → the phone's copy holds B's page
 *   A changes the domains → B backs up → the copy holds the new ones
 *   A removes the server → B backs up → no copy is made again
 *   what the press sends: one file, no page, no change that waits, no "backup" time
 *   GitHub not reachable: said, with what to press
 *
 * CURATOR_OLD_APP=<folder of an older checkout>: computer B runs that version.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = removeOnExit(mkdtempSync(path.join(tmpdir(), 'curator-cloud-two-')));
let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : ''}`); } };
const section = (t) => console.log(`\n${t}\n`);

const remote = path.join(TMP, 'github.git');
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
const rgit = (...a) => { try { return execFileSync('git', [`--git-dir=${remote}`, ...a], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; } };

const STEP = path.join(TMP, 'step.mjs');
writeFileSync(STEP, `
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [root, home, vault, json] = process.argv.slice(2);
const load = (f) => import(pathToFileURL(path.join(root, f)).href);
const sync = await load('src/brain/sync.js');
const CC = await load('src/brain/cloud-config.js');
const CP = await load('src/brain/cloud-publish.js');
(await load('src/brain/config.js')).__setDomainsDirOverride(vault);
sync.__setSyncTestOverrides({ gitDir: path.join(home, '.knowledge-git'), configFile: path.join(home, '.sync-config.json') });
const o = JSON.parse(json);
CP.__setServerProbeForTest(async () => o.serverUp !== false);
const out = {};
try {
  if (o.disconnect) await sync.disconnect();
  if (o.connect) out.connect = await sync.setup(o.connect, 't', o.mode);
  if (o.setUp) CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: o.setUp });
  if (o.domains) CC.setCloudDomains(o.domains);
  if (o.remove) { CC.writeCloudRemoved(); CC.clearPublished(); }
  if (o.press) out.press = await CP.sendAfterPress();
  if (o.backup) { const J = await load('src/brain/sync-job.js'); const r = await sync.sync(); if (J.phoneJobSettled) await J.phoneJobSettled(); const ph = J.getSyncJob().phone; out.backup = { settled: r.pullResult.settled, pushed: r.pushResult.pushed, cloudIndex: r.pushResult.cloudIndex || (ph ? ph.result || { ok: false, line: ph.line, code: ph.code } : null) }; }
  if (o.waiting) { await sync.pull(); out.waiting = await sync.changesWaitingFor((await sync.readBackupTrailers()).lastBackupSha[o.waiting]); }
  if (o.status) out.status = await sync.getStatus();
  out.settings = CC.readCloudSettings();
} catch (err) { out.error = String(err && err.message || err); }
console.log('\\u0001' + JSON.stringify(out));
process.exit(0);
`);
function computer(name, app = APP) {
  const c = { name, app, home: path.join(TMP, name), vault: path.join(TMP, name, 'brain') };
  for (const d of ['ud', 'home', 'brain']) mkdirSync(path.join(c.home, d), { recursive: true });
  c.run = (o) => {
    const env = { ...process.env, CURATOR_TEST_USER_DATA_DIR: path.join(c.home, 'ud'), CURATOR_TEST_DOMAINS_DIR: c.vault, HOME: path.join(c.home, 'home'), USERPROFILE: path.join(c.home, 'home'), CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(c.home, 'none') };
    delete env.DOMAINS_PATH;
    const r = spawnSync(process.execPath, [STEP, app, c.home, c.vault, JSON.stringify(o)], { env, encoding: 'utf8', timeout: 110000 });
    const line = String(r.stdout).split('\n').find((l) => l.startsWith('\u0001'));
    return line ? JSON.parse(line.slice(1)) : { error: `no answer: ${r.stderr}` };
  };
  c.git = (...a) => execFileSync('git', [`--git-dir=${path.join(c.home, '.knowledge-git')}`, `--work-tree=${c.vault}`, ...a]).toString();
  c.page = (domain, slug, text) => { const f = path.join(c.vault, domain, 'wiki/entities', slug + '.md'); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, `---\ntype: entity\ntags: []\n---\n# ${slug}\n\n${text}\n`); };
  return c;
}
const copyOf = () => { const m = rgit('show', 'curator-cloud:manifest.json'); return m ? JSON.parse(m) : null; };
const inCopy = (slug) => (rgit('grep', '-l', '-F', `"${slug}"`, 'curator-cloud') || '') !== '';
const mainFiles = () => (rgit('ls-tree', '-r', '--name-only', 'main') || '').split('\n').filter(Boolean);

const OLD = process.env.CURATOR_OLD_APP || null;
const A = computer('A');
const B = computer('B', OLD || APP);
section(`two computers, one GitHub${OLD ? ' (B runs an older version)' : ''}`);
for (const d of ['alpha', 'beta']) { mkdirSync(path.join(A.vault, d, 'wiki'), { recursive: true }); writeFileSync(path.join(A.vault, d, 'CLAUDE.md'), `# ${d}\n`); }
A.page('alpha', 'first-page', 'About the lighthouse.');
A.page('beta', 'beta-page', 'About the harbour.');
const URL_ = pathToFileURL(remote).href;
let r = A.run({ connect: URL_, mode: 'push' });
ok(!r.error, 'A is connected to GitHub and has sent its brain', r.error);
A.run({ backup: true });
r = B.run({ connect: URL_, mode: 'pull' });
ok(!r.error && existsSync(path.join(B.vault, 'alpha/wiki/entities/first-page.md')), 'B has A’s brain from GitHub', r.error);
B.run({ backup: true });
A.run({ backup: true });
ok(B.run({}).settings === null, '(control) B knows no server');

section('A sets Claude & ChatGPT up; B backs up, nothing in between');
A.page('alpha', 'not-backed-up', 'Written on A, waiting for a backup.');
const before = { main: rgit('rev-parse', 'main').trim(), time: rgit('log', '-1', '--format=%ct', 'main').trim() };
const waitsForA = () => { const id = readFileSync(path.join(A.home, 'ud', '.curator-install-id'), 'utf8').trim(); return B.run({ waiting: id }).waiting; };
const waited = waitsForA();
r = A.run({ setUp: ['alpha'], press: true, status: true });
ok(!r.error && r.press && r.press.ok === true, 'the press sends the settings and the copy', r);
const sent = rgit('diff', '--name-status', before.main, 'main').trim().split('\n');
ok(sent.length === 1 && /^A\t\.curator\/cloud\/[0-9a-f]+\.json$/.test(sent[0]), '★ GitHub’s main gained that one file: no page, no change that waits for a backup', sent);
ok(!/token|secret/i.test(rgit('show', `main:${sent[0].slice(2)}`)), 'and the file holds no token and no key');
ok(rgit('log', '-1', '--format=%ct', 'main').trim() === before.time && copyOf().asOf === new Date(before.time * 1000).toISOString(), 'it is no backup: "as of backup" stays the time of the last one', copyOf().asOf);
ok(A.git('rev-parse', 'HEAD').trim() === rgit('rev-parse', 'main').trim(), 'A stands at GitHub’s main: it has nothing to fetch');
ok(/not-backed-up/.test(A.git('status', '--porcelain', '-uall')) && !/\.curator\/cloud/.test(A.git('status', '--porcelain', '-uall')), 'A’s own waiting page still waits; the settings do not', A.git('status', '--porcelain', '-uall'));
ok(A.git('for-each-ref', 'refs/curator-cloud').trim().split('\n').every((l) => !/\/(main|settings)$/.test(l)), 'no working reference is left behind');
ok(Number.isInteger(waited) && waitsForA() === waited, 'B counts what was sent since A’s last backup as before: the settings are no backup and nothing A waits for', { waited, now: waitsForA() });
B.page('alpha', 'from-b', 'The otter count on B was 1,287.');
r = B.run({ backup: true });
ok(!r.error && r.backup.cloudIndex && r.backup.cloudIndex.ok === true && inCopy('from-b'), '★ B backs up: the phone’s copy holds B’s page', r);

section('A changes the domains; B backs up');
r = A.run({ domains: ['alpha', 'beta'], press: true });
ok(!r.error && r.press && JSON.parse(rgit('show', `main:${sent[0].slice(2)}`)).domains.join() === 'alpha,beta', 'saved and sent from A', r);
ok(r.press.code === 'behind' && copyOf().list_domains.domains.join() === 'alpha', 'B’s copy is newer and has no beta yet: A says that it is not updated', r.press);
B.page('beta', 'beta-from-b', 'A second one.');
r = B.run({ backup: true });
ok(!r.error && inCopy('beta-from-b') && JSON.stringify(copyOf().list_domains.domains) === '["alpha","beta"]', '★ B’s backup sends the domains A ticked, with B’s new page', { r, d: copyOf() && copyOf().list_domains });

section('both change something at the same moment');
B.page('alpha', 'b-again', 'Again.');
B.run({ backup: true });   // main moved on; A has not looked since
const waits = waitsForA();
r = A.run({ domains: ['beta'], press: true });
ok(!r.error && JSON.parse(rgit('show', `main:${sent[0].slice(2)}`)).domains.join() === 'beta' && mainFiles().includes('alpha/wiki/entities/b-again.md'), 'A is behind: its settings still arrive, on top of B’s pages', r);
// The copy B made holds alpha still, and A cannot make it anew without B's pages: never "your phone now reads the domains ticked here".
ok(copyOf().list_domains.domains.join() === 'alpha,beta' && r.press.ok === false && r.press.code === 'behind' && r.press.line === 'Claude & ChatGPT index not updated. Press Back up now to send it.', '★ alpha is still open to the phone, and A says that the copy is not updated, and what to press', [r.press, copyOf().list_domains]);
const twice = A.run({ domains: ['beta'], press: true }).press; const reTicked = A.run({ domains: ['alpha', 'beta'], press: true }).press; A.run({ domains: ['beta'], press: true });
ok(twice.ok === false && reTicked.ok === true, 'pressed once more: said again; ticked as the copy is: nothing to say', [twice, reTicked]);
ok(waits > 0 && waitsForA() === waits, '★ and B still sees that A has not had its pages', { waits, now: waitsForA() });
r = A.run({ backup: true });
ok(!r.error && existsSync(path.join(A.vault, 'alpha/wiki/entities/b-again.md')) && mainFiles().includes('alpha/wiki/entities/not-backed-up.md'), 'A’s next backup takes B’s pages and sends its own', r);
ok(copyOf().list_domains.domains.join() === 'beta' && !inCopy('b-again'), '★ and with it alpha is closed: the copy holds beta only', copyOf().list_domains);

section('GitHub cannot be reached');
renameSync(remote, remote + '-away');
r = A.run({ domains: ['alpha'], press: true });
ok(r.press && r.press.ok === false && /Press Back up now to send it\.$/.test(r.press.line) && !r.press.line.includes(TMP), 'it is said, with what to press, and no path', r.press);
renameSync(remote + '-away', remote);
r = A.run({ backup: true });
ok(!r.error && JSON.parse(rgit('show', `main:${sent[0].slice(2)}`)).domains.join() === 'alpha', 'Back up now sends it', r);

// F2 finding 3: the settings went to GitHub alone, so they are not in A's own history; a later change that was not
// sent then met them as "added on both sides", and GitHub's older ones won without a word.
for (const [order, what] of [['A', 'domains'], ['B', 'domains'], ['A', 'removal'], ['B', 'removal']]) {
  section(`${what === 'domains' ? 'A unticks a domain' : 'A removes the server'}, the send does not happen, then ${order} backs up first`);
  const C = computer(`C-${order}-${what}`); const D2 = computer(`D-${order}-${what}`);   // a pair and a GitHub of their own
  const gh = path.join(TMP, `gh-${order}-${what}.git`); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', gh]);
  const url = pathToFileURL(gh).href; const onGh = (f) => JSON.parse(execFileSync('git', [`--git-dir=${gh}`, 'show', `main:${f}`]).toString());
  for (const d of ['open', 'private']) { mkdirSync(path.join(C.vault, d, 'wiki'), { recursive: true }); writeFileSync(path.join(C.vault, d, 'CLAUDE.md'), `# ${d}\n`); C.page(d, `${d}-page`, 'Words.'); }
  C.run({ connect: url, mode: 'push' }); C.run({ backup: true }); D2.run({ connect: url, mode: 'pull' });
  D2.page('open', 'moved-on', 'So C is behind GitHub.'); D2.run({ backup: true });
  let x = C.run({ setUp: ['open', 'private'], press: true });
  const f = execFileSync('git', [`--git-dir=${gh}`, 'ls-tree', '-r', '--name-only', 'main', '.curator/cloud/']).toString().trim();
  ok(x.press && x.press.ok && onGh(f).domains.join() === 'open,private' && !/\.curator\/cloud/.test(C.git('ls-tree', '-r', '--name-only', 'HEAD')), '(control) the settings are on GitHub and not in this computer’s history', x);
  C.run(what === 'domains' ? { domains: ['open'] } : { remove: true, serverUp: false });   // the press's own send does not happen
  const want = (s) => (what === 'domains' ? s.on === true && s.domains.join() === 'open' : s.on === false);
  D2.page('open', 'again', 'Another page.');
  const runs = {};
  for (const c of order === 'A' ? [C, D2, C] : [D2, C, D2]) { const z = c.run({ backup: true, serverUp: what === 'domains' }); runs[c.name[0]] ??= z; }
  ok(want(onGh(f)), '★ GitHub has the later choice', onGh(f));
  ok(want(C.run({}).settings) && want(D2.run({}).settings), '★ and so have both computers', { c: C.run({}).settings, d: D2.run({}).settings });
  ok(!/this computer’s name/.test(runs.C.backup.settled || ''), '★ nobody is told of a computer that was copied', runs.C.backup.settled);
}

section('A removes the server; B backs up');
rgit('update-ref', '-d', 'refs/heads/curator-cloud');
r = A.run({ remove: true, press: true, serverUp: false });
ok(!r.error && JSON.parse(rgit('show', `main:${sent[0].slice(2)}`)).on === false, 'the removal is on GitHub at once', r);
B.page('alpha', 'after-removal', 'Late.');
r = B.run({ backup: true, serverUp: false });
ok(!r.error && r.backup.pushed === true && r.backup.cloudIndex === null && rgit('rev-parse', '--verify', 'curator-cloud') === null && r.settings.on === false, '★ B’s backup makes no copy again, and B knows the server is gone', r);

section('A computer that is connected again: nobody copied it');
{
  const two = path.join(TMP, 'again.git'); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', two]);
  const X = computer('x'); const Y = computer('y'); const at = 'file://' + two;
  const note = (c, slug) => { const d = path.join(c.vault, 'dom/wiki/concepts'); mkdirSync(d, { recursive: true }); writeFileSync(path.join(c.vault, 'dom/CLAUDE.md'), '# dom\n'); writeFileSync(path.join(d, slug + '.md'), `# ${slug}\n\nx\n`); };
  note(X, 'one'); X.run({ connect: at, mode: 'push' }); note(X, 'two'); X.run({ backup: true });
  Y.run({ connect: at, mode: 'pull' }); note(Y, 'y1'); Y.run({ backup: true });
  note(X, 'three'); const again = X.run({ disconnect: true, connect: at, mode: 'merge' });
  ok(!again.error && again.connect.sent === true, 'connected again with Merge, keep both', again.error);
  const said = [];
  for (const k of [2, 3]) { note(Y, 'y' + k); Y.run({ backup: true }); note(X, 'x' + k); const r = X.run({ backup: true }); said.push(r.backup ? r.backup.settled : r.error); }
  ok(said.every((s) => s === null), '★ its next backups do not say that another computer uses its name', said);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

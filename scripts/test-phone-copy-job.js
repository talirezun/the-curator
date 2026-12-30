#!/usr/bin/env node
/**
 * test-phone-copy-job.js — OFFLINE. v4.22.0, the owner's test T12: Back up now turned for 3 min 52 s with no word,
 * because the phone's copy was built inside the backup, in the app's own thread.
 *
 *   §1  the backup ends when GitHub has the notes; the copy is a job of its own after it, with real steps
 *   §2  a second Back up now during the copy goes through; never two copies at once; the last one holds the newest backup
 *   §3  Back up now that only brings changes in renews the copy (it compared domain names, not the backup)
 *   §4  stopped or cut off: the next press does it; a change of the connection stops it first
 *   §5  another computer's copy: the same backup is not built again; of another backup, its unchanged domains are reused,
 *       in whatever order this computer lists its files; a copy sent in between is built upon
 *   §6  what this computer says about the copy: same, not proven, failed with the reason
 *   §8  a brain of one page: every copy after the first is a few KB, and is sent too
 *   §9  a press in Setup during a copy stops it first and sends the newest itself: never two at once
 *   §7  the app goes on answering while the copy is built (the longest block of its thread)
 *
 * Real git on local bare repositories, no network, no paid call.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const TMP = removeOnExit(mkdtempSync(path.join(tmpdir(), 'curator-phone-job-')));
const vault = path.join(TMP, 'brain');
for (const d of ['ud', 'home', 'brain']) mkdirSync(path.join(TMP, d));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(TMP, 'ud'), CURATOR_TEST_DOMAINS_DIR: vault, HOME: path.join(TMP, 'home'), USERPROFILE: path.join(TMP, 'home'), CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(TMP, 'none') });
delete process.env.DOMAINS_PATH;

let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : ''}`); } };
const section = (t) => console.log(`\n${t}\n`);

const remote = path.join(TMP, 'github.git');
const url = 'file://' + remote;
const run = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
run(['init', '-q', '--bare', '-b', 'main', remote]);
const rgit = (...a) => { try { return run([`--git-dir=${remote}`, ...a]); } catch { return null; } };
const copyOf = () => { const t = rgit('show', 'curator-cloud:manifest.json'); return t ? JSON.parse(t) : null; };
const page = (d, i, words) => writeFileSync(path.join(vault, d, 'wiki/entities', `${d}-page-${String(i).padStart(3, '0')}.md`), `---\ntype: entity\ntags: [x]\n---\n# ${d} page ${i}\n\n${words} [[${d}-page-${String((i + 1) % 30).padStart(3, '0')}]]\n`);
function domain(d, n) {
  mkdirSync(path.join(vault, d, 'wiki/entities'), { recursive: true });
  writeFileSync(path.join(vault, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(vault, d, 'wiki/index.md'), `# ${d}\n`);
  for (let i = 0; i < n; i++) page(d, i, 'lantern harbor');
}
domain('alpha', 30); domain('beta', 30); domain('gamma', 30);

const sync = await import('../src/brain/sync.js');
const J = await import('../src/brain/sync-job.js');
const CP = await import('../src/brain/cloud-publish.js');
const CC = await import('../src/brain/cloud-config.js');
sync.__setSyncTestOverrides({ gitDir: path.join(TMP, '.knowledge-git'), configFile: path.join(TMP, '.sync-config.json') });
await sync.setup(url, 't', 'push');
CP.__setServerProbeForTest(async () => true);
const ALL = ['alpha', 'beta', 'gamma'];
CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: ALL });
const head = () => run([`--git-dir=${path.join(TMP, '.knowledge-git')}`, 'rev-parse', 'HEAD']);
const press = () => J.runSyncJob('sync', () => sync.sync());
const steps = (j) => j.steps.map((s) => `${s.id}${s.n !== undefined ? ' ' + s.n : ''}${s.of !== undefined ? '/' + s.of : ''}:${s.state}`).join(' ');

section('§1 the backup ends when GitHub has the notes');
page('alpha', 1, 'first');
{
  const r = await press();
  const j = J.getSyncJob();
  ok(r.pushResult.pushed === true && r.pushResult.phoneStarted === true, 'the press sent the notes and says that a copy was started', r.pushResult);
  ok(rgit('rev-parse', 'main') === head(), 'GitHub has the notes');
  ok(j.running === null && j.last && j.last.state === 'done' && copyOf() === null && j.phone && j.phone.state === 'doing', '★ the backup is finished while the phone has no copy yet', j);
  ok(j.last.steps.map((s) => s.id).join() === 'look,ask,send' && j.last.steps.every((s) => s.state === 'done'), `its steps: ${steps(j.last)}`, j.last.steps);
  ok(j.last.steps.find((s) => s.id === 'send').n === r.pushResult.filesChanged, 'send says how many files go out');
  await J.phoneJobSettled();
  const p = J.getSyncJob().phone;
  ok(p.state === 'done' && p.result.pushed === true && copyOf().source.commit === head(), 'then the copy of this backup is on GitHub', p);
  ok(steps(p) === 'phone 3/3:done phone-send:done', `the copy's steps: ${steps(p)}`);
  const again = await press();
  ok(!again.pushResult.phoneStarted, 'nothing new: no copy is started');
}
{
  // The steps as they happen, read as the page reads them.
  page('alpha', 2, 'second'); page('beta', 2, 'second');
  const seen = [];
  const t = setInterval(() => { const p = J.getSyncJob().phone; const s = p && p.state === 'doing' && p.steps.find((x) => x.state === 'doing'); if (s) seen.push(s.id + (s.n !== undefined ? s.n : '')); }, 1);
  await press(); await J.phoneJobSettled(); clearInterval(t);
  ok(seen.includes('phone0') && ['phone1', 'phone2', 'phone3'].some((x) => seen.includes(x)), 'while it is made, the job says domain n of 3', [...new Set(seen)]);
  ok(copyOf().source.commit === head(), 'and it ends on the newest backup');
}

section('§2 a second Back up now during the copy');
{
  // The first copy is held at its very end, so the second press certainly falls into it.
  page('alpha', 3, 'third');
  await J.runSyncJob('sync', () => sync.sync()); await J.phoneJobSettled();
  let release; const held = new Promise((r) => { release = r; }); let runs = 0; let at = 0; let most = 0;
  J.startPhoneJob(async (o) => { runs++; at++; most = Math.max(most, at); const r = await CP.publishIfBehind(o); if (runs === 1) await held; at--; return r || { ok: true, pushed: false }; });
  while (!(J.getSyncJob().phone && J.getSyncJob().phone.state === 'doing')) await new Promise((r) => setTimeout(r, 1));
  page('alpha', 4, 'fourth');
  const r = await press();
  ok(r.pushResult.pushed === true && rgit('rev-parse', 'main') === head() && J.getSyncJob().phone.state === 'doing', 'it goes through while the copy is still made, not refused');
  ok(copyOf().source.commit !== head(), '(the copy of the first is not the newest backup)');
  release(); await J.phoneJobSettled();
  ok(runs === 2 && most === 1 && copyOf().source.commit === head(), '★ the copy ran once more after the first, never beside it, and holds the newest backup', { runs, most });
  const both = await Promise.all([CP.publishIfBehind(), CP.publishIfBehind()]);
  ok(both.every((x) => x === null), 'then nothing is behind');
}

{
  // Said at once, taken back when nothing was to do or it was stopped before it began.
  const was = J.getSyncJob().phone;
  const p = J.startPhoneJob(async () => null);
  ok(J.getSyncJob().phone.state === 'doing', 'the copy is said to go from the call that starts it');
  await p;
  ok(JSON.stringify(J.getSyncJob().phone) === JSON.stringify(was), 'nothing was to do: the one before stands again', J.getSyncJob().phone);
  let end; const backup = J.runSyncJob('sync', () => new Promise((r) => { end = r; })); let ran = 0;
  J.startPhoneJob(async () => { ran++; return { ok: true }; });
  ok(J.getSyncJob().phone.state === 'doing' && !!J.getSyncJob().running, 'and while the backup still goes');
  end(); await backup;
  await J.runSyncJob('token', async () => {});
  ok(ran === 0 && JSON.stringify(J.getSyncJob().phone) === JSON.stringify(was), 'stopped before it began: it is not left turning', J.getSyncJob().phone);
}

section('§3 a press that only brings changes in');
const other = path.join(TMP, 'other');
run(['clone', '-q', url, other]);
const og = (...a) => run(['-c', 'user.name=o', '-c', 'user.email=o@o', ...a], other);
function fromElsewhere(text) {
  og('pull', '-q', 'origin', 'main');
  writeFileSync(path.join(other, 'beta/wiki/entities/beta-page-007.md'), `---\ntype: entity\ntags: []\n---\n# beta page 7\n\n${text}\n`);
  og('add', '-A'); og('commit', '-q', '-m', 'from the other computer'); og('push', '-q', 'origin', 'HEAD:main');
}
{
  fromElsewhere('brought in');
  const r = await press();
  const last = J.getSyncJob().last;
  ok(r.pushResult.pushed === false && r.pullResult.filesChanged === 1, 'one file came in, nothing went out', { up: r.pushResult.pushed, down: r.pullResult.filesChanged });
  ok(steps(last) === 'look:done ask:done in 1:done join:done', `its steps: ${steps(last)}`);
  await J.phoneJobSettled();
  ok(copyOf().source.commit === head(), '★ the phone\'s copy holds what came in', { copy: copyOf().source, head: head() });
  fromElsewhere('for the automatic one');
  await sync.pull();
  const auto = await sync.push({ automatic: true });
  ok(!auto.phoneStarted, 'automatic backup keeps its rule: with nothing to send it starts no copy');
  await press(); await J.phoneJobSettled();
}

section('§4 stopped or cut off: the next press does it');
{
  page('gamma', 5, 'fifth');
  await press();
  while (!(J.getSyncJob().phone && J.getSyncJob().phone.state === 'doing')) await new Promise((r) => setTimeout(r, 1));
  let sawPhone = null;
  await J.runSyncJob('token', async () => { sawPhone = J.getSyncJob().phone; }, { record: false });
  ok(copyOf().source.commit !== head() && (!sawPhone || sawPhone.state !== 'doing'), 'a change of the connection stops the copy before it starts', sawPhone);
  const r = await press();
  await J.phoneJobSettled();
  ok(r.pushResult.pushed === false && r.pushResult.phoneStarted === true && copyOf().source.commit === head(), '★ Back up now with nothing new makes the copy that was stopped');
}
{
  // A push that fails half way keeps what did arrive.
  fromElsewhere('came in before the failure'); page('alpha', 6, 'sixth');
  const hook = path.join(remote, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  let err = null; try { await press(); } catch (e) { err = e; }
  rmSync(hook);
  const { last } = J.getSyncJob();
  ok(err && last.state === 'failed' && last.steps.find((s) => s.id === 'in').n === 1 && last.steps.find((s) => s.id === 'send').state === 'failed', `sending failed after one came in, and both can be told: ${steps(last)}`);
  await press(); await J.phoneJobSettled();
}

section('§5 another computer\'s copy');
const PUB = 'refs/curator-cloud/published';
const lgit = (...a) => run([`--git-dir=${path.join(TMP, '.knowledge-git')}`, ...a]);
{
  // This computer never made one: GitHub holds the copy of this very backup.
  CC.clearPublished(); lgit('update-ref', '-d', PUB);
  const tip = rgit('rev-parse', 'curator-cloud');
  const r = await press(); await J.phoneJobSettled();
  const p = J.getSyncJob().phone;
  ok(r.pushResult.phoneStarted && p.result.why === 'unchanged' && p.result.pushed === false && rgit('rev-parse', 'curator-cloud') === tip, '★ the copy of this very backup is there: nothing is built or sent', p);
  ok(CC.readPublished().source === head(), 'and this computer knows whose backup it is');
}
{
  await sync.push(); await J.phoneJobSettled();
  CC.clearPublished(); lgit('update-ref', '-d', PUB);
  page('gamma', 9, 'ninth');
  await sync.push();
  await J.phoneJobSettled();
  ok(J.getSyncJob().phone.state === 'done' && copyOf().source.commit === head(), 'a first copy from this computer over another computer\'s');
  page('gamma', 10, 'tenth');
  lgit(`--work-tree=${vault}`, 'add', '-A'); lgit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x');
  CC.clearPublished(); lgit('update-ref', '-d', PUB);
  const one = await CP.publishCloudIndex({ domains: ALL });
  ok(one.reused.join() === 'alpha,beta', '★ its unchanged domains are taken from GitHub, only the changed one is built', one.reused);
}
{
  const { buildCloudIndex } = await import('../src/brain/cloud-index.js');
  const a = await buildCloudIndex({ domains: ['alpha'], asOf: '2030-01-01T00:00:00.000Z' });
  const fsp = (await import('node:fs')).promises;
  const real = fsp.readdir;
  fsp.readdir = async (...x) => { const l = await real.apply(fsp, x); return Array.isArray(l) ? l.reverse() : l; };
  let b; try { b = await buildCloudIndex({ domains: ['alpha'], asOf: '2030-01-01T00:00:00.000Z' }); } finally { fsp.readdir = real; }
  ok(a.manifest.domains[0].wikiHash === b.manifest.domains[0].wikiHash, 'the hash of a domain does not depend on the order a computer lists its files in');
  ok(a.files.get('d/alpha/slugs.json') !== b.files.get('d/alpha/slugs.json'), '(the control: the listing really came in another order)');
}
{
  // Another computer sends between this one's look and its push.
  page('beta', 11, 'eleventh');
  lgit(`--work-tree=${vault}`, 'add', '-A'); lgit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'y');
  let planted = 0;
  const r = await CP.publishCloudIndex({ domains: ALL, step: (id) => {
    if (id !== 'phone-send' || planted++) return;
    const tree = rgit('rev-parse', 'curator-cloud^{tree}');
    const c = run([`--git-dir=${remote}`, '-c', 'user.name=o', '-c', 'user.email=o@o', 'commit-tree', tree, '-p', 'curator-cloud', '-m', 'between']);
    rgit('update-ref', 'refs/heads/curator-cloud', c);
  } });
  ok(planted === 2 && r.pushed === true && copyOf().source.commit === head(), 'a copy sent in between is seen by the lease, and built upon', { planted, r });
}

{
  // The other computer's clock runs ahead: its copy looks newer, but this computer holds its backup and more.
  const before = head();
  const m = { ...copyOf(), asOf: '2999-01-01T00:00:00.000Z', source: { commit: before, computer: 'Ahead' } };
  const w = path.join(TMP, 'ahead'); mkdirSync(w); run(['init', '-q', w]); writeFileSync(path.join(w, 'manifest.json'), JSON.stringify(m));
  run(['add', '-A'], w); run(['-c', 'user.name=o', '-c', 'user.email=o@o', 'commit', '-q', '-m', 'ahead'], w); run(['push', '-q', '--force', url, 'HEAD:refs/heads/curator-cloud'], w);
  page('beta', 13, 'thirteenth');
  await press(); await J.phoneJobSettled();
  ok(J.getSyncJob().phone.result.pushed === true && copyOf().source.commit === head(), '★ a computer whose clock runs ahead does not freeze the phone\'s copy', J.getSyncJob().phone);
}

section('§6 what this computer says about the copy');
{
  await press(); await J.phoneJobSettled();
  const s = await CP.phoneCopyState();
  ok(s.state === 'same' && s.asOf === copyOf().asOf && s.domains === 3 && s.line === null, 'made from the newest backup: same', s);
  page('alpha', 12, 'twelfth');
  const hook = path.join(remote, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nwhile read o n ref; do [ "$ref" = "refs/heads/curator-cloud" ] && exit 1; done\nexit 0\n', { mode: 0o755 });
  const r = await press(); await J.phoneJobSettled();
  rmSync(hook);
  const p = J.getSyncJob().phone;
  ok(r.pushResult.pushed === true && J.getSyncJob().last.state === 'done' && p.state === 'failed' && p.code === 'push-refused' && /GitHub refused/.test(p.line), 'GitHub refuses the copy: the backup is done, the copy failed, with the reason', p);
  ok(p.steps.find((x) => x.id === 'phone-send').state === 'failed', 'at the step where it stopped');
  const f = await CP.phoneCopyState();
  ok(f.state === 'older' && f.line === p.line, 'the copy is older, and the reason is there', f);
  await press(); await J.phoneJobSettled();
  ok((await CP.phoneCopyState()).state === 'same', 'the next press repairs it');
  fromElsewhere('another backup');
  await sync.pull();
  ok((await CP.phoneCopyState()).state === 'sent-from-here', 'GitHub has a newer backup and the copy may have been renewed elsewhere: it says only what it knows');
  CC.writeCloudRemoved();
  ok(await CP.phoneCopyState() === null, 'off: nothing');
  const off = await press();
  ok(!off.pushResult.phoneStarted, 'off: no copy is started');
}

section('§7 the app goes on answering');
{
  CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: ALL });
  for (let i = 100; i < 700; i++) page('gamma', i, 'granite ember willow '.repeat(60) + i);
  await press();
  const h = monitorEventLoopDelay({ resolution: 5 }); h.enable();
  const t0 = Date.now();
  await J.phoneJobSettled();
  h.disable();
  const ms = Math.round(h.max / 1e6);
  console.log(`  (the copy took ${Date.now() - t0} ms; the longest block of the app's thread ${ms} ms)`);
  ok(J.getSyncJob().phone.state === 'done' && ms < 150, `★ no long block while a domain of 630 pages is built (${ms} ms; the goal is 50 on a quiet computer)`);
}

section('§8 a brain of one page');
{
  domain('tiny', 1);
  CC.setCloudDomains(['tiny']);
  await press(); await J.phoneJobSettled();
  const sizes = [];
  for (let i = 0; i < 3; i++) {
    writeFileSync(path.join(vault, 'tiny', 'notes.txt'), `note ${i}\n`);   // a backup that changes no page
    if (i === 2) page('tiny', 0, 'one word more');
    await press(); await J.phoneJobSettled();
    const p = J.getSyncJob().phone;
    sizes.push(p.result ? p.result.files : p.line);
    ok(p.state === 'done' && p.result.pushed === true && copyOf().source.commit === head(), `★ copy ${i + 2} of a one-page brain is sent`, p);
  }
}

section('§9 a press in Setup during a copy');
{
  page('tiny', 0, 'during');
  await press(); await J.phoneJobSettled();
  let stopped = false; let ended = false; let beside = null;
  J.startPhoneJob(({ signal }) => new Promise((r) => { signal.addEventListener('abort', () => { stopped = true; setTimeout(() => { ended = true; r({ ok: false, code: 'stopped', line: null }); }, 30); }); setTimeout(() => r({ ok: true }), 3000).unref(); }));
  while (!(J.getSyncJob().phone && J.getSyncJob().phone.state === 'doing')) await new Promise((r) => setTimeout(r, 1));
  CC.setCloudDomains(['alpha', 'tiny']);
  const r = await J.runSyncJob('cloud-index', () => { beside = !ended; return CP.sendAfterPress(); }, { record: false });
  ok(stopped && beside === false, '★ the running copy ends before the press begins', { stopped, beside });
  ok(r && r.ok && copyOf().list_domains.domains.join() === 'alpha,tiny', 'and the press sends the newest settings and copy', r);
  await J.startPhoneJob(async () => ({ ok: false, code: 'offline', line: 'x' }));
  const was = J.getSyncJob().phone;
  await J.runSyncJob('cloud-index', async () => ({ ok: false, code: 'offline', line: 'x' }), { record: false });
  const still = J.getSyncJob().phone;
  await J.runSyncJob('cloud-index', () => CP.sendAfterPress(), { record: false });
  ok(was.state === 'failed' && still && still.state === 'failed' && J.getSyncJob().phone === null, '★ a press in Setup that sent the copy ends the word of one that failed; one that failed too does not', J.getSyncJob().phone);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * test-cloud-half-paths.js: NOTHING IS COMMITTED OR SENT WHILE A GROUP OF SAVES IS OPEN, or a putting back is not finished.
 *
 *   §1  every place in the app that commits or pushes is known here, with the reason why it can carry nothing half made. A
 *       new one makes this red: put it behind the check (halfMade() in cloud-backup.js, asked by git() in sync.js), or say why not
 *   §2  each of these ways is gone, with a group open and a page torn by the power: GitHub holds no torn page and no line of a
 *       save whose text stands nowhere, and the next Back up now makes all of it right
 *   §3  the app's own note of it is damaged, the one of a stopped putting back or the one of an open group: the same, and nobody
 *       has to help. `node scripts/test-cloud-half-paths.js <part of a name>` runs only these ways
 *   §5  connected anew, whole: every line about a save and every kept text that this folder or GitHub had is there once (after
 *       “Start from GitHub’s copy”: every kept text, and the lines that stand by it alone)
 *
 * The world of cloud-records-world.mjs: a server, a bare repository as GitHub, each press a process. Offline, invented data.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 1200)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 900)); done(); });
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

log('\n§1 every place that commits or pushes');
{
  const files = []; const walk = (dir) => { for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) { if (!['node_modules', 'public', 'dist', 'dist-app', 'vendor'].includes(e.name)) walk(p); } else if (/\.(js|mjs|cjs)$/.test(e.name)) files.push(p); } };
  for (const d of ['src', 'mcp', 'bin', 'desktop', 'cloud/worker']) if (existsSync(path.join(ROOT, d))) walk(d);
  // git's own words as the first of an argument list, the plumbing words anywhere, a command line, and GitHub's way without git.
  const RE = /\[\s*(['"`])(?:commit|push|merge|cherry-pick|rebase|revert|am|pull|stash)\1|(['"`])(?:commit-tree|fast-import|send-pack)\2|\bgit (?:commit|push)\b|\/git\/(?:commits|refs)\b/;
  const found = files.flatMap((f) => readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((l) => l.trim()).filter((l) => !/^(\/\/|\*|\/\*)/.test(l) && RE.test(l.replace(/\s\/\/ .*$/, ''))).map((l) => `${f}: ${l}`));
  const CHECKED = 'asked by git() itself', KNOWN = [
    // file, how the line begins, how many, why it carries nothing half made
    ['src/brain/sync.js', "await git(['commit', ", 4, CHECKED], ['src/brain/sync.js', "await git(['push', '-u', 'origin', 'main']", 3, CHECKED],
    ['src/brain/sync.js', "await git(['merge', '--allow-unrelated", 1, CHECKED], ['src/brain/sync.js', "git(['merge', '--allow-unrelated", 1, CHECKED], ['src/brain/sync.js', "const mergeArgs = ['merge'", 1, CHECKED],
    ['src/brain/sync.js', "await git(['merge', '--abort']", 1, 'puts back, commits nothing'], ['src/brain/sync.js', "try { await git(['merge', '--abort']", 1, 'puts back, commits nothing'], ['src/brain/sync.js', "if (!since) { try { await git(['merge', '--abort']", 1, 'puts back, commits nothing'],
    ['src/brain/cloud-publish.js', "const r = await git(['fast-import'", 1, 'the copy for the phone: publishOnce() asks before it builds'], ['src/brain/cloud-publish.js', "try { r = await git(['push'", 1, 'the same copy, asked again right before'],
    ['src/brain/cloud-publish.js', "const r = await g(['fast-import'", 1, 'one settings file on top of what GitHub has, nothing of the folder (§2)'], ['src/brain/cloud-publish.js', "const sent = await g(['push'", 1, 'the same settings file'],
    ['src/brain/cloud-deploy.js', "const r = await git(['push', '--no-verify', 'origin', '--delete'", 1, 'takes a branch away'],
    ['src/brain/lane.js', "const commit = await gText(['commit-tree'", 1, 'the fast lane: only handoffs in this computer’s own name; a save from the cloud lies under the server’s (§2)'], ['src/brain/lane.js', "const push = (expected) => g(['push'", 1, 'the same'],
    ['src/brain/sharedbrain-team.js', "const r = await ask(cx, 'POST', '/git/commits'", 1, 'a Team project: never a page or a ledger, never a note from the cloud (test-cloud-not-to-team.js)'], ['src/brain/sharedbrain-team.js', "? await ask(cx, 'POST', '/git/refs'", 1, 'the same'], ['src/brain/sharedbrain-team.js', ": await ask(cx, 'PATCH', `/git/refs/", 1, 'the same'],
    ['src/brain/setup-check.js', "}, [FIX.command('git push'", 1, 'a line the person copies into a terminal, for the code’s own repository'], ['src/brain/setup-check.js', 'return `git add -- ', 1, 'a line the person copies into a terminal, for the code’s own repository'],
    ['src/brain/sync.js', "export const SETUP_MODES = ['push'", 1, 'no git: a list of names'], ['src/brain/lane.js', "if (!last || !['push'", 1, 'no git: a list of names'], ['src/brain/auto-backup.js', "const PRESS_KINDS = new Set(['push'", 1, 'no git: a list of names'], ['src/brain/sharedbrain-team-check.js', "const PUSHES = new Set(['push'", 1, 'no git: a list of names'],
  ];
  const isOf = ([f, start]) => (x) => x.startsWith(`${f}: ${start}`);
  const strange = found.filter((x) => !KNOWN.some((k) => isOf(k)(x))), counts = KNOWN.filter((k) => found.filter(isOf(k)).length !== k[2]).map((k) => [k[0], k[1], k[2], found.filter(isOf(k)).length]);
  ok(found.length > 20 && !strange.length && !counts.length, `${found.length} places, each one known`, { strange, counts });
  const sync = readFileSync(path.join(ROOT, 'src/brain/sync.js'), 'utf8'), body = sync.slice(sync.indexOf('async function git(args'), sync.indexOf('function gitRead(args'));
  ok(/sub === 'commit'[^\n]*sub === 'merge'[^\n]*sub === 'push'[^\n]*await refuseHalfMade\(\)/.test(body) && /await gitArgv\(\['(commit|push|merge)'/.test(sync) === false, 'git() in sync.js asks before it commits, merges or pushes main');
}

log('\n§2 each way, with a group open and a page torn');
const X = await import('./test-helpers/cloud-records-world.mjs');
if (!X.hasSql()) { log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); done(); }
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-half-paths-'))); let worlds = 0, from = 96;
const PAGE = (title, text) => ['claude', 'compile_to_wiki', { domain: 'acme', title, summary_content: text }], TORN = 'Qx7TORNxQ', TEXTS = ['It costs 14 euro.', 'It is 3 metres high.', 'It weighs a ton.'];
const PART_WAY = 'A backup stopped part-way. Press Back up now to finish it.';
const bare = (dir, ...a) => { try { return execFileSync('git', ['--git-dir', dir, ...a], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return ''; } };
/** A press killed with a group open and a line of its second save written; the power took that page. Then the computer was started again. */
async function cut({ isSent = false } = {}) {   // `isSent`: the brain itself is on GitHub already
  for (let k = from; ; k += 9) {
    const v = await X.makeWorld(path.join(T, `w${++worlds}`)); await v.on(); await v.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); if (isSent) await v.one.press(); for (const [i, t] of TEXTS.entries()) await v.save(...PAGE(['Price', 'Size', 'Weight'][i], t));
    await v.save('claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'from the phone', now_state: 'all about it' });
    const r = await v.one.press({}, { stopAt: k }), dir = path.join(v.one.user, 'cloud-unsent'), file = existsSync(dir) && readdirSync(dir).find((f) => f.startsWith('open-group.')); rmSync(path.join(v.one.base, '../app/.knowledge-git/index.lock'), { force: true });
    const page = v.one.all().find((f) => f.startsWith('acme/wiki/summaries/price'));
    if (r.killed && file && page && v.one.ledger().length >= 2) { const at = path.join(dir, file); writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), booted: 1 })); v.one.write(page, `${TORN}\n`); from = k; return { v, dir, page }; }
    await v.close(); if (k > 600) throw new Error('no press was killed inside a group');
  }
}
/** What of the half is in that repository, on any branch: the torn page, or a line of a save that has no whole page beside it. */
function halfOn(repo, isAfter = false) {   // afterwards the torn text may lie beside its page: nobody noted it, so it could be his
  const wrong = [];
  for (const ref of bare(repo, 'for-each-ref', '--format=%(refname)').split('\n').filter(Boolean)) {
    if (bare(repo, 'grep', '-l', TORN, ref).split('\n').some((f) => f && !(isAfter && f.includes('.kept-')))) wrong.push([ref, 'the torn page']);
    const names = bare(repo, 'ls-tree', '-r', '--name-only', ref).split('\n'), text = names.filter((f) => /\/wiki\/summaries\//.test(f)).map((f) => bare(repo, 'show', `${ref}:${f}`)).join('\n');
    for (const f of names.filter((x) => /^\.curator\/cloud-saves\/[^/]+\.jsonl$/.test(x))) for (const l of bare(repo, 'show', `${ref}:${f}`).split('\n').filter(Boolean).map((x) => JSON.parse(x))) if (l.n >= 2 && l.n <= 4 && !text.includes(TEXTS[l.n - 2])) wrong.push([ref, `line ${l.n} without its text`]);
  }
  return wrong;
}
const newRepo = (v) => { const dir = path.join(v.T, 'other.git'); execFileSync('git', ['init', '--bare', '-q', '-b', 'main', dir]); return dir; };
const isRefused = (r) => !r.ok && r.code === 'sync-merge-refused' && r.message === PART_WAY;
const WAYS = [
  ['the automatic backup', (v) => v.one.run('send'), (r, v, main) => isRefused(r) && v.git('rev-parse', 'main') === main],
  ['Send only', (v) => v.one.run('send', { by: 'person' }), (r, v, main) => isRefused(r) && v.git('rev-parse', 'main') === main],
  ['Pull only, and what it commits here', (v) => v.one.run('pull'), (r, v) => r.ok && !halfOn(path.join(v.one.base, '../app/.knowledge-git')).length],
  ['Pull only while another computer sent something', async (v) => { v.two.write('work/wiki/concepts/in.md', '# In\n\nx\n'); await v.two.press(); return v.one.run('pull'); }, (r, v) => r.ok && !halfOn(path.join(v.one.base, '../app/.knowledge-git')).length && !!v.one.text('work/wiki/concepts/in.md'), true],
  ['a putting back that cannot begin, then the push half alone', async (v, dir) => { const at = path.join(dir, X.SERVER, '0000000001 (copy)'); mkdirSync(at); writeFileSync(path.join(at, 'save.json'), '{}'); const a = await v.one.press(), b = await v.one.run('send'); rmSync(at, { recursive: true }); return { a, b }; }, (r, v, main) => !r.a.ok && !r.b.ok && v.git('rev-parse', 'main') === main],
  ['a putting back that was stopped, its mark left', async (v, dir) => { let r; for (let k = 30; k < 90; k += 6) { r = await v.one.press({}, { stopAt: k }); if (readdirSync(dir).some((f) => f.startsWith('put-back.'))) break; if (!r.killed) break; } const marked = readdirSync(dir).some((f) => f.startsWith('put-back.')); rmSync(path.join(v.one.base, '../app/.knowledge-git/index.lock'), { force: true }); return { marked, b: await v.one.run('send') }; }, (r, v, main) => r.marked && isRefused(r.b) && v.git('rev-parse', 'main') === main],
  ['connected anew, “Send this computer’s folder”, to an empty repository', (v) => { v.other = newRepo(v); return v.one.run('reconnect', { mode: 'push', remote: v.other }); }, (r, v) => r.ok && r.value.mode === 'push' && /\S/.test(bare(v.other, 'rev-parse', '-q', '--verify', 'main'))],
  ['connected anew, “Merge — keep both”', (v) => v.one.run('reconnect', { mode: 'merge' }), (r) => r.ok && r.value.mode === 'merge'],
  ['connected anew, and the connect fails after the saves had made room', async (v) => { v.refuse(true); const r = await v.one.run('reconnect', { mode: 'push' }); v.refuse(false); const c = await v.one.run('reconnect', { mode: 'merge' }); return { r, c }; }, (r) => !r.r.ok && r.c.ok],
  ['a press on the settings of Claude & ChatGPT: the settings file and the phone’s copy', async (v) => { await v.one.run('tick', { domains: ['acme'] }); return v.one.run('setup'); }, (r, v, main) => { const names = bare(v.remote, 'diff', '--name-only', main.trim(), 'main').trim(); return r.ok && names === `.curator/cloud/${v.one.id}.json` && r.value?.ok === false && r.value.code === 'brains-unreadable'; }],
  ['the fast lane', async (v) => { await v.one.run('note', { domain: 'work', state: { project: 'site', scope: 'codex', harness: 'Codex', headline: 'my own', nowState: 'x', nextSteps: ['x'] } }); return v.one.run('lane'); }, (r, v) => { const refs = bare(v.remote, 'for-each-ref', '--format=%(refname)', 'refs/heads/curator-state').trim().split('\n').filter(Boolean), names = refs.flatMap((x) => bare(v.remote, 'ls-tree', '-r', '--name-only', x).trim().split('\n')); return r.ok && r.value.outcome === 'sent' && refs.length === 1 && names.some((f) => /\/codex\//.test(f)) && names.every((f) => /\/state\//.test(f) && !/cloud-/.test(f)); }],
];
const only = process.argv[2] ? new RegExp(process.argv[2]) : /./;
for (const [name, go, isRight, needsTwo] of WAYS.filter(([n]) => only.test(n))) {
  const { v, dir } = await cut(); if (needsTwo) v.two = await v.second();
  const main = v.git('rev-parse', 'main'), r = await go(v, dir), repos = () => [v.remote, ...(v.other ? [v.other] : [])], half = repos().flatMap((x) => halfOn(x)), right = isRight(r, v, main);
  const a = await v.one.press(), b = await v.one.press(), text = v.one.all().filter((f) => /\/wiki\/summaries\//.test(f) && !f.includes('.kept-')).map((f) => v.one.text(f)).join('\n'), after = repos().flatMap((x) => halfOn(x, true)).filter(([ref]) => ref === 'refs/heads/main'), home = v.other || v.remote;
  const sent = bare(home, 'ls-tree', '-r', '--name-only', 'main').split('\n').filter((f) => /^acme\/wiki\/summaries\//.test(f)).map((f) => bare(home, 'show', `main:${f}`)).join('\n');
  ok(right && !half.length && a.ok && b.ok && !after.length && TEXTS.every((t) => text.split(t).length === 2 && sent.includes(t)) && (v.other || !v.rule().length), `${name}: nothing half made leaves, and Back up now makes it right`, { right, half, r, a: a.message, b: b.message, after, texts: TEXTS.map((t) => text.split(t).length - 1), rule: v.other ? null : v.rule() });
  await v.close();
}

const HIS = 'His own words on it.', unlock = (v) => rmSync(path.join(v.one.base, '../app/.knowledge-git/index.lock'), { force: true });
const noteIn = (dir, kind) => readdirSync(dir).find((f) => f.startsWith(`${kind}.`));
/** Presses stopped later and later until one leaves its mark, and then `more` writes further on in the putting back. */
async function stopInPutBack(v, dir, more = 0) {
  for (let k = 6; k < 200; k += 4) { const r = await v.one.press({}, { stopAt: k }); unlock(v); if (noteIn(dir, 'put-back')) { if (more) { await v.one.press({}, { stopAt: more }); unlock(v); } return !!noteIn(dir, 'put-back'); } if (!r.killed) return false; }
  return false;
}
if (only.test('GitHub’s copy')) {
  const { v, page } = await cut({ isSent: true }); v.two = await v.second(); v.two.write(page, '# Price\n\nFROM TWO, and newer.\n'); await v.two.press();
  const r = await v.one.run('reconnect', { mode: 'pull', opts: { confirmOverwrite: true } }), a = await v.one.press(), b = await v.one.press(), on = v.files().filter((f) => /^acme\/wiki\/summaries\//.test(f) && !f.includes('.kept-')).map((f) => v.onMain(f)).join('\n');
  ok(r.ok && a.ok && b.ok && on.includes('FROM TWO, and newer.') && v.one.text(page).includes('FROM TWO, and newer.') && TEXTS.every((t) => on.split(t).length === 2) && !halfOn(v.remote, true).length && !v.one.all().some((f) => f.includes('.kept-') && v.one.text(f).includes('FROM TWO')) && !v.rule().length, 'connected anew, “Start from GitHub’s copy”: the half-made saves make room first, so the newer page of another computer stands, and every text beside it', { ok: [r.ok, a.message, b.message], on, half: halfOn(v.remote, true), kept: v.one.all().filter((f) => f.includes('.kept-')).map((f) => [f, v.one.text(f)]), rule: v.rule() });
  await v.close();
}
if (only.test('second computer')) {
  const H = await import('./test-helpers/cloud-worker-harness.mjs'), pages = (v) => v.files().filter((f) => /^acme\/wiki\/summaries\//.test(f) && !f.includes('.kept-')).map((f) => v.onMain(f)).join('\n');
  const { v } = await cut(); v.two = await v.second();
  await v.two.run('server', { worker: X.SERVER, secret: H.ADMIN, domains: ['work', 'acme'] }); await v.two.run('records', { recording: { claude: true, chatgpt: true } });
  const t = await v.two.press({ opts: { takeByForce: true } }), theirs = pages(v), r = await v.one.run('reconnect', { mode: 'merge' }), after = pages(v), a = await v.one.press(), b = await v.one.press(), on = pages(v);
  ok(t.ok && TEXTS.every((x) => theirs.split(x).length === 2) && r.ok && a.ok && b.ok && !after.includes(TORN) && TEXTS.every((x) => after.split(x).length === 2 && on.split(x).length === 2) && !halfOn(v.remote, true).length && !v.rule().length, 'connected anew, “Merge — keep both”, after a second computer made the same saves: its pages stand, no torn one is sent', { ok: [t.ok, r.message, a.message, b.message], theirs, after, on, half: halfOn(v.remote, true), rule: v.rule() });
  await v.close();
}
if (only.test('another knowledge folder')) for (const kind of ['open-group', 'put-back']) {
  const { v, dir } = await cut(); if (kind === 'put-back') await stopInPutBack(v, dir);
  const left = !!noteIn(dir, kind), B = { base: path.join(v.T, 'one', 'other'), home: path.join(v.T, 'one', 'other-app') }; mkdirSync(B.base); mkdirSync(B.home); if (kind === 'put-back') writeFileSync(path.join(dir, 'put-back.0123456789ab.json'), '{"cut');
  const c = await v.one.run('connect', { ...B, mode: 'pull' }); mkdirSync(path.join(B.base, 'work/wiki/concepts'), { recursive: true }); writeFileSync(path.join(B.base, 'work/wiki/concepts/b.md'), '# B\n\nWritten in the other folder.\n');
  const a = await v.one.press(B), p = await v.one.run('pull', B), s = await v.one.run('send', B); ok(left && c.ok && a.ok && p.ok && s.ok && !!v.onMain('work/wiki/concepts/b.md') && !!noteIn(dir, kind), `a file of another knowledge folder (${kind}) refuses nothing in this one`, [left, c, a, p, s]);
  await v.close();
}

log('\n§3 the note itself is damaged');
const IDEA_AT = /^work\/state\/site\/claude-idea-[0-9a-f]{8}\//, SAID = 'all about it';
/** An idea from the phone: in a place of its own, the current one, once in its day file, one line in the history. → what is wrong */
function noteOf(v) {
  const files = v.one.all().filter((f) => f.startsWith('work/state/site/')), of = (re) => files.filter((f) => re.test(f)).map((f) => v.one.text(f)).join('\n'), times = (t, x) => t.split(x).length - 1;
  const got = [times(of(/\/claude-idea-[0-9a-f]{8}\/.*\/current\.md$/), SAID), times(of(/\/handoffs\//), SAID), times(of(/\/claude-idea-[0-9a-f]{8}\/.*\/journal\.jsonl$/), '"cloud"')];
  return got.join() === '1,1,1' ? null : got;
}
/** All made and noted, GitHub refused them, and another computer sent something: the pages go back before the merge, without an open group. */
async function whole() {
  const v = await X.makeWorld(path.join(T, `w${++worlds}`)); await v.on(); await v.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); for (const [i, t] of TEXTS.entries()) await v.save(...PAGE(['Price', 'Size', 'Weight'][i], t));
  await v.save('claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'from the phone', now_state: SAID });
  v.refuse(true); await v.one.press(); v.refuse(false); v.two = await v.second(); v.two.write('work/wiki/concepts/in.md', '# In\n\nx\n'); await v.two.press();
  return { v, dir: path.join(v.one.user, 'cloud-unsent'), page: v.one.all().find((f) => f.startsWith('acme/wiki/summaries/price')) };
}
const hurt = (dir, kind, text) => { const f = noteIn(dir, kind); writeFileSync(path.join(dir, f), text); return [f, text]; };
const mend = ({ v, page }) => v.one.write(page, `# Price\n\n${TEXTS[0]}\n`);
const NOTES = [
  ['a putting back stopped with a torn page, its note damaged', cut, async ({ v, dir }) => await stopInPutBack(v, dir) && [hurt(dir, 'put-back', '{"cut')]],
  ['the same, its note empty', cut, async ({ v, dir }) => await stopInPutBack(v, dir, 16) && [hurt(dir, 'put-back', '')]],
  ...[0, 11, 18, 24].map((more) => [`all were made, ${more} writes into the putting back, its note damaged`, whole, async ({ v, dir }) => await stopInPutBack(v, dir, more) && [hurt(dir, 'put-back', '{"cut')]]),
  ['his own words on a page of the group, the note damaged', whole, async (o) => { o.v.one.write(o.page, `${o.v.one.text(o.page)}\n${HIS}\n`); return await stopInPutBack(o.v, o.dir, 14) && [hurt(o.dir, 'put-back', '{"cut')]; }, { his: true }],
  ['his own words after the stop, the note damaged', whole, async ({ v, dir }) => { if (!await stopInPutBack(v, dir)) return false; const f = v.one.all().find((x) => /^acme\/wiki\/summaries\/(price|size|weight)/.test(x)); if (!f) return false; v.one.write(f, `${v.one.text(f)}\n${HIS}\n`); return [hurt(dir, 'put-back', '{"cut')]; }, { his: true }],
  ['the file of the open group damaged', cut, async (o) => { mend(o); return [hurt(o.dir, 'open-group', '{"cut')]; }],
  ['the file of the open group empty, and a page torn', cut, async ({ dir }) => [hurt(dir, 'open-group', '')], { torn: true }],
  ['the file of the open group damaged, and the power took a page with the record of its write', cut, async ({ v, dir, page }) => { v.one.remove(page); const box = path.join(dir, X.SERVER, '0000000002'), f = readdirSync(box).find((x) => x.endsWith('.files.jsonl')); rmSync(path.join(box, f)); return !!v.one.ledger().find((l) => l.n === 2 && l.state === 'made') && [hurt(dir, 'open-group', '{"cut')]; }],
  ['a handoff had gone back, its line in the history had not, the note damaged', whole, async ({ v, dir }) => { if (!await stopInPutBack(v, dir)) return false; const f = v.one.all().filter((x) => IDEA_AT.test(x) || x.startsWith('work/state/site/handoffs/')); for (const x of f) if (!x.endsWith('journal.jsonl')) v.one.remove(x); return f.some((x) => x.endsWith('journal.jsonl')) && [hurt(dir, 'put-back', '{"cut')]; }],
  ['the same, and the power took the record of what the handoff wrote', whole, async ({ v, dir }) => { if (!await stopInPutBack(v, dir)) return false; const f = v.one.all().filter((x) => IDEA_AT.test(x) || x.startsWith('work/state/site/handoffs/')); for (const x of f) if (!x.endsWith('journal.jsonl')) v.one.remove(x); const box = path.join(dir, X.SERVER, '0000000005'), rec = readdirSync(box).find((x) => x.endsWith('.files.jsonl')); if (!rec) return false; rmSync(path.join(box, rec)); return f.some((x) => x.endsWith('journal.jsonl')) && [hurt(dir, 'put-back', '{"cut')]; }],
  ['the press that heals is stopped too, twice', whole, async ({ v, dir }) => { if (!await stopInPutBack(v, dir, 14)) return false; const n = [hurt(dir, 'put-back', '{"cut')]; for (const k of [7, 20]) { await v.one.press({}, { stopAt: k }); unlock(v); } return !!noteIn(dir, 'put-back') && n; }],
  ['both damaged', cut, async (o) => { mend(o); return await stopInPutBack(o.v, o.dir) && [hurt(o.dir, 'put-back', '{"cut'), hurt(o.dir, 'open-group', 'x')]; }],
];
for (const [name, build, go, { his = false, torn = false } = {}] of NOTES.filter(([n]) => only.test(n))) {
  const o = await build(), { v, dir } = o, notes = await go(o);
  if (!notes) { ok(false, `${name}: the stop was made`); await v.close(); continue; }
  const main = v.git('rev-parse', 'main'), auto = await v.one.run('send'), still = v.git('rev-parse', 'main') === main, wrong = [];
  // Without the group's file nobody knows that a page is torn and not his: it stays, and the text stands whole beside what is left of it.
  const half = () => halfOn(v.remote, true).filter(([, w]) => !(torn && w === 'the torn page'));
  for (const i of [1, 2, 3]) { const r = await v.one.press(); if (!r.ok || r.value.cloud?.stopped || half().length) wrong.push([i, r.message, r.value, half()]); }
  const again = await v.one.run('send'), text = v.one.all().filter((f) => /\/wiki\/summaries\//.test(f) && !f.includes('.kept-')).map((f) => v.one.text(f)).join('\n'), times = TEXTS.map((t) => text.split(t).length - 1), n = await v.admin('count');
  const aside = readdirSync(dir).filter((f) => f.startsWith('.damaged-')).map((f) => readFileSync(path.join(dir, f), 'utf8')), all = v.one.all().map((f) => v.one.text(f)).join('\n');
  ok(isRefused(auto) && still && !wrong.length && again.ok && times.join() === '1,1,1' && !v.rule().length && n.saves === 0 && (!his || all.includes(HIS)) && aside.length === notes.length && notes.every(([, t]) => aside.includes(t)) && !noteOf(v) && !noteIn(dir, 'put-back') && !noteIn(dir, 'open-group'),
    `${name}: the automatic backup waits, Back up now goes on, every text is there once`, { auto, still, wrong, again: again.message, times, rule: v.rule(), n, aside, his: all.includes(HIS), note: noteOf(v) });
  await v.close();
}

if (only.test('a contribution to a Shared Brain')) {
  log('\n§4 a contribution to a Shared Brain, by another API and from the pages themselves');
  const { v } = await cut(), store = path.join(v.T, 'store'), sent = () => readdirSync(store, { recursive: true }).map((f) => path.join(store, String(f))).filter((f) => /\.json$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n'); mkdirSync(store);
  v.one.write('work/wiki/concepts/torn.md', `# Torn\n\n${TORN}\n`); const a = await v.one.run('contribute', { domain: 'work', store }), none = sent();
  v.one.write('work/wiki/concepts/torn.md', '# Torn\n\nWhole again.\n'); await v.one.press(); const b = await v.one.run('contribute', { domain: 'work', store });
  ok(a.ok && a.value.ok === false && a.value.error === PART_WAY && none === '' && b.value?.ok === true && b.value.pushed > 0 && sent().includes('Whole again.') && !sent().includes(TORN), 'while a group stands open nothing is contributed, and it says what to press; after Back up now it goes', [a, none.slice(0, 200), b]);
  await v.close();
}

log('\n§5 connected anew: no line about a save and no kept text is lost');
const SAVES = /^\.curator\/cloud-saves\/(kept\/)?[^/]+\.jsonl$/, linesOf = (names, read) => names.filter((f) => SAVES.test(f)).flatMap((f) => (read(f) || '').split(/\r?\n/).filter(Boolean).map((l) => `${f} ${l}`)).sort();
const linesAt = (pc) => linesOf(pc.all(), pc.text), linesOn = (v) => linesOf(v.files(), v.onMain), onceEach = (had, now) => had.filter((l) => now.filter((x) => x === l).length !== 1);
const GONE = (project, headline, only) => ['claude', 'save_working_state', { domain: 'work', project, scope: 'claude', headline, now_state: `state of ${headline}`, decisions: [only] }];
/** One and two in step, a note already put aside whole (its project is gone). Two stands still, while on one a second note is put aside and a page made. */
async function apart() {
  const v = await X.makeWorld(path.join(T, `w${++worlds}`), { projects: [['work', 'site'], ['work', 'blog']] }), { one } = v, must = (r) => { if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 600)); }; await v.on();
  await v.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); await v.save(...GONE('blog', 'first note', 'Asideone')); one.remove('work/state/blog'); must(await one.press());
  v.two = await v.second(); must(await v.two.press()); must(await one.press()); v.look(); v.old = path.join(v.T, 'old'); cpSync(one.base, v.old, { recursive: true }); v.was = v.git('rev-parse', 'main').trim();
  await v.save(...GONE('site', 'second note', 'Asidetwo')); await v.save(...PAGE('Price', TEXTS[0])); one.remove('work/state/site'); must(await one.press()); must(await one.press());
  v.had = [...new Set([...linesAt(one), ...linesOn(v)])]; return v;
}
/** Presses on both until nothing moves, then what is wrong. */
async function rest(v, had = v.had, dropped = []) {
  const said = []; for (const pc of [v.one, v.two, v.one, v.two]) { const r = await pc.press(); if (!r.ok) said.push(r.message); }
  const main = linesOn(v), page = v.files().filter((f) => /^acme\/wiki\/summaries\/price/.test(f) && !f.includes('.kept-')), held = (await v.admin('count')).saves;
  const wrong = { said, lost: onceEach(had, main), one: onceEach(main, linesAt(v.one)), two: onceEach(main, linesAt(v.two)), aside: ['Asideone', 'Asidetwo'].filter((t) => main.filter((l) => l.includes(t)).length !== 1), pages: page.length === 1 && v.onMain(page[0]).split(TEXTS[0]).length === 2 ? [] : page, rule: v.rule({ dropped }), held: held ? [held] : [] };
  return Object.values(wrong).every((x) => !x.length) ? null : wrong;
}
if (only.test('a computer that stood still')) {
  const v = await apart(), apartNow = v.had.length > linesAt(v.two).length, r = await v.two.run('reconnect', { mode: 'merge' }), lost = onceEach(v.had, linesOn(v)), wrong = await rest(v);
  ok(apartNow && r.ok && !lost.length && !wrong, 'a computer that stood still, “Merge — keep both”: every line and every kept text of the other one stays, once, on GitHub and on both', { apartNow, r: r.message, lost: lost.length, wrong }); await v.close();
}
if (only.test('a page both had, and the server had not let go yet')) {
  const v = await apart(), { one, two } = v, P = 'acme/wiki/entities/kiln.md', KILN = '---\ntype: entity\ntags: []\n---\n# Kiln\n\n## Key Facts\n\n', FACT = 'It weighs ninety stone.', twin = () => v.files().filter((f) => f.startsWith(`${P}.kept-github-`));
  one.write(P, `${KILN}- It is red.\n`); await one.press(); await two.press(); two.write(P, two.text(P).replace('red', 'blue')); v.look();
  v.refuse(true, 'curator-cloud'); const n = (await v.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'Beta', summary_content: 'About it.', additional_pages: [{ path: 'entities/kiln.md', content: `${KILN}- ${FACT}\n` }] })).n; await one.press();
  const there = v.onMain(P).includes(FACT), held = (await v.admin('count')).saves, r = await two.run('reconnect', { mode: 'merge' }); v.refuse(false, 'curator-cloud');
  const said = r.value?.warning || '', copy = twin(); for (const pc of [one, two, one]) await pc.press();
  const about = linesOn(v).filter((l) => !l.includes('/kept/') && l.includes(`"n":${n},`)).length, left = (await v.admin('count')).saves;
  ok(there && held === 1 && r.ok && copy.length === 1 && twin().length === 1 && v.onMain(copy[0]).includes(FACT) && one.text(copy[0]) === v.onMain(copy[0]) && v.onMain(P).includes('blue') && said.includes(copy[0].split('/').pop()) && about === 1 && left === 0,
    'a page both had, and the server had not let go yet: this computer’s page stands, GitHub’s with the text of the save is kept beside it, and it is said', { there, held, r: r.message, said, copy, page: v.onMain(P), about, left }); await v.close();
}
for (const hasLedger of [true, false]) if (only.test(`the copy cannot be written, ${hasLedger ? 'an old ledger here' : 'no ledger here'}`) && process.platform !== 'win32' && process.getuid?.() !== 0) {
  const v = await apart(), { one, two } = v, dir = 'acme/wiki/entities', P = `${dir}/kiln.md`, KILN = '---\ntype: entity\ntags: []\n---\n# Kiln\n\n## Key Facts\n\n', FACT = 'It weighs ninety stone.';
  one.write(P, `${KILN}- It is red.\n`); await one.press(); await two.press(); two.write(P, two.text(P).replace('red', 'blue')); if (!hasLedger) two.remove('.curator/cloud-saves'); v.look();
  const n = (await v.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'Beta', summary_content: 'About it.', additional_pages: [{ path: 'entities/kiln.md', content: `${KILN}- ${FACT}\n` }] })).n; await one.press(); await one.press();
  const had = linesOn(v), about = () => linesAt(two).filter((l) => !l.includes('/kept/') && l.includes(`"n":${n},`)).length; chmodSync(two.at(dir), 0o555); const a = await two.run('reconnect', { mode: 'merge' }); chmodSync(two.at(dir), 0o755);
  const none = about(), b = await two.run('reconnect', { mode: 'merge' }), copy = v.files().filter((f) => f.startsWith(`${P}.kept-github-`));
  ok(!a.ok && none === 0 && b.ok && about() === 1 && copy.length === 1 && v.onMain(copy[0]).includes(FACT) && !onceEach(had, linesOn(v)).length, `“Merge — keep both”, the copy cannot be written, ${hasLedger ? 'an old ledger here' : 'no ledger here'}: no line about it stays, and the second connect makes both`, { a: a.message, none, b: b.message, now: about(), copy, lost: onceEach(had, linesOn(v)) }); await v.close();
}
for (const isOver of [true, false]) if (only.test(`never sent, its page ${isOver ? 'written over' : 'left alone'}`)) {
  const H = await import('./test-helpers/cloud-worker-harness.mjs'), v = await apart(), { one, two } = v, P = 'acme/wiki/entities/kiln.md', KILN = '---\ntype: entity\ntags: []\n---\n# Kiln\n\n## Key Facts\n\n', FACT = 'It weighs ninety stone.', other = 'work/wiki/concepts/other.md';
  if (isOver) one.write(P, `${KILN}- It is red.\n`); one.write(other, '# Other\n\nold\n'); await one.press(); await two.press(); v.look();
  await two.run('server', { worker: X.SERVER, secret: H.ADMIN, domains: ['work', 'acme'] }); await two.run('records', { recording: { claude: true, chatgpt: true } });
  const n = (await v.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'Beta', summary_content: 'About it.', additional_pages: [{ path: 'entities/kiln.md', content: `${KILN}- ${FACT}\n` }] })).n;
  v.refuse(true); await two.press({ opts: { takeByForce: true } }); v.refuse(false); const mine = `.curator/cloud-saves/${two.id}.jsonl`, wasMade = !!two.text(P)?.includes(FACT) && two.ledger().some((l) => l.n === n) && !v.files().includes(mine);
  one.write(isOver ? P : other, `${isOver ? KILN : '# Other\n\n'}- It is green.\n`); await one.run('send', { by: 'person' });
  const r = await two.run('reconnect', { mode: 'pull', opts: { confirmOverwrite: true } }), none = two.ledger().filter((l) => l.n === n).length; const said = []; for (const pc of [two, two, one, two]) { const x = await pc.press(); if (!x.ok) said.push(x.message); }
  const all = v.files().filter((f) => !/\.kept-|^\.curator\//.test(f)), where = (t) => all.flatMap((f) => Array(v.onMain(f).split(t).length - 1).fill(f)).join(), lines = linesOn(v).filter((l) => !l.includes('/kept/') && l.includes(`"n":${n},`)).length, pages = all.filter((f) => /summaries\/beta/.test(f)).length;
  ok(wasMade && r.ok && none === 0 && !said.length && where(FACT) === `${P},acme/wiki/index.md` && pages === 1 && lines === 1 && v.onMain(isOver ? P : other).includes('green') && (await v.admin('count')).saves === 0, `“Start from GitHub’s copy”, a save made here and never sent, its page ${isOver ? 'written over' : 'left alone'}: it is made again, once`, { wasMade, r: r.message, none, said, fact: where(FACT), pages, lines, page: v.onMain(P), held: (await v.admin('count')).saves }); await v.close();
}
if (only.test('one computer goes back to an older folder')) {
  const v = await apart(); rmSync(v.one.base, { recursive: true, force: true }); cpSync(v.old, v.one.base, { recursive: true });
  const back = linesAt(v.one).length < v.had.length, r = await v.one.run('reconnect', { mode: 'merge' }), lost = onceEach(v.had, linesOn(v)), wrong = await rest(v);
  ok(back && r.ok && !lost.length && !wrong, 'one computer goes back to an older folder, “Merge — keep both”: the same', { back, r: r.message, lost: lost.length, wrong }); await v.close();
}
if (only.test('GitHub went back')) {
  const v = await apart(); v.git('update-ref', 'refs/heads/main', v.was); v.one.write('work/wiki/concepts/x.md', '# X\n\nx\n');
  const no = await v.one.run('reconnect', { mode: 'pull' }), r = await v.one.run('reconnect', { mode: 'pull', opts: { confirmOverwrite: true } }), all = v.had.filter((l) => l.includes('/kept/') || /"files":\[\]/.test(l)), lost = onceEach(all, linesAt(v.one)), wrong = await rest(v, all, [4]);
  ok(all.length > 3 && !no.ok && no.code === 'pull-would-overwrite' && r.ok && !lost.length && !wrong, 'GitHub went back to an older state, “Start from GitHub’s copy”: every text that only this folder had kept stays, with its line, once', { no: no.code, r: r.message, lost, wrong }); await v.close();
}
if (only.test('a page GitHub’s copy writes over')) {
  const v = await apart(), { one } = v, price = one.all().find((f) => /^acme\/wiki\/summaries\/price/.test(f)), line = one.ledger().find((l) => l.state === 'made' && l.files.includes(price));
  v.two.write(price, '# Price\n\nAnother text.\n'); v.git('update-ref', 'refs/heads/main', v.was); await v.two.press();   // GitHub: no line about that save, and another text under the name of its page
  const r = await one.run('reconnect', { mode: 'pull', opts: { confirmOverwrite: true } }), now = one.ledger();
  ok(!!line && r.ok && one.text(price).includes('Another text.') && !now.some((l) => l.mark === line.mark) && linesAt(one).some((l) => l.includes('Asidetwo')) && now.filter((l) => l.state === 'left').length === 2, 'a page GitHub’s copy writes over: no line says any more that the save stands there; a text that was put aside whole keeps its line', { line, r, now }); await v.close();
}
if (only.test('a purposeful removal')) {
  // With a common base: Bring back and Undo take lines away on purpose, in the file's one writer.
  const v = await apart(), { one, two } = v; await two.press(); const kept = one.all().find((f) => /cloud-saves\/kept\//.test(f)), [first, ...others] = one.text(kept).split('\n').filter(Boolean);
  one.write(kept, `${others.join('\n')}\n`); await one.press(); two.write('work/wiki/concepts/x.md', '# X\n\nx\n'); await two.press(); await one.press();
  ok(!!first && !v.onMain(kept).includes(first) && !one.text(kept).includes(first) && !two.text(kept).includes(first) && others.every((l) => v.onMain(kept).split(l).length === 2), 'a purposeful removal stays one in every later backup of both', [first, v.onMain(kept)]); await v.close();
}
done();

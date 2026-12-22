#!/usr/bin/env node
/**
 * test-backup-left-out-files.js — OFFLINE (v4.22.0, audit B1 finding 1).
 *
 * A FILE BACKUP LEAVES OUT IS NEVER REPLACED WITHOUT A COPY. Originals in raw/,
 * `.env`, key-shaped files and the person's own ignore rules are ignored by
 * git, and git replaces an ignored file during a merge without a word. When
 * GitHub's copy holds the same name (a brain built elsewhere that tracks raw/,
 * a push by hand), v4.21.1's Get updates and "Merge, keep both" destroyed the
 * only copy and reported success.
 *
 * Real git, a bare local remote, the app's own setup(), pull() and sync(),
 * invented data. `someone()` is another git app pushing to the same repository.
 *
 *  §1 Get updates       §2 the other computer's press afterwards
 *  §3 Merge, keep both  §4 stops: a refused merge, a kill before and after it
 *  §5 no git process more on an ordinary backup (counted)
 *  §6 very many files   §7 Windows line endings
 *  §8 shapes: folder/file clashes, links, other spelling, a renamed domain
 *  §9 a copy that cannot be made stops the merge
 *  §10 kept copies and half-written files never leave this computer
 *  §11 a source's kept full text (`<domain>/sources/<slug>.<8 hex>.txt`) is backed up like a page
 */
import { execFileSync, spawn } from 'child_process';
import { readFileSync, readdirSync } from 'fs';
import { pathToFileURL, fileURLToPath } from 'url';
import { mkdir, writeFile, readFile, appendFile, readdir, rm, symlink, readlink, chmod, stat } from 'fs/promises';
import path from 'path';
import { openBackupWorld } from './test-helpers/backup-world.mjs';

const W = await openBackupWorld('backup-leftout-');
const { sync, ok, eq, section, git, at, press, P, world } = W;
const GL = await import('../src/brain/git-limit.js');
const F = await import('../src/brain/files.js');
const { syncRefusalOf } = sync;
const spawns = () => GL.spawnStats().total;
// CURATOR_TEST_SMALL=1: fewer files, for proving guards by mutation.
const SMALL = process.env.CURATOR_TEST_SMALL === '1';
const WIN = process.platform === 'win32';

const remoteOf = (m) => git(m, 'config', '--get', 'remote.origin.url').trim();
let n = 0;
/** Another git app: clone, change with `fn(folder)`, add everything (ignored files too), push. */
async function someone(remote, fn, { config = [] } = {}) {
  const dir = path.join(W.ROOT, 'someone' + (++n));
  const g = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' }).toString();
  execFileSync('git', ['clone', '-q', '-b', 'main', remote, dir], { stdio: 'pipe' });
  for (const [k, v] of [['user.email', 'y@example.invalid'], ['user.name', 'y'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false'], ...config]) g('config', k, v);
  await fn(dir, g);
  g('add', '-A', '-f'); g('commit', '-q', '-m', 'by hand'); g('push', '-q', 'origin', 'main');
}
const put = async (dir, rel, body) => { const f = path.join(dir, ...rel.split('/')); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, body); };
const read = (dir, rel) => readFile(path.join(dir, ...rel.split('/')), 'utf8').catch(() => null);
/** The kept copies beside `rel`: [name, text]. */
async function copies(dir, rel) {
  const d = path.join(dir, path.dirname(rel)); const pre = path.basename(rel) + '.kept-';
  const out = [];
  for (const name of (await readdir(d).catch(() => [])).filter((x) => x.startsWith(pre)).sort()) out.push([name, await readFile(path.join(d, name), 'utf8').catch(() => '(folder)')]);
  return out;
}
const keptTexts = async (dir, rel) => (await copies(dir, rel)).map((c) => c[1]);
const onGitHub = (m) => { git(m, 'fetch', '-q', 'origin'); return git(m, 'ls-tree', '-r', '--name-only', 'origin/main'); };
const refused = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
/** Every file under the folder with its bytes, to prove "nothing changed". */
async function snapshot(dir, rel = '') {
  const out = {};
  for (const e of (await readdir(path.join(dir, rel), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) Object.assign(out, await snapshot(dir, r));
    else out[r] = e.isSymbolicLink() ? '-> ' + await readlink(path.join(dir, r)) : (await readFile(path.join(dir, r))).toString('latin1');
  }
  return out;
}

try {
  let afterOne;
  section('§1 Get updates: GitHub gained the same names');
  try {
    const { A, B } = await world();
    afterOne = { A, B };
    const mine = { 'dom/raw/paper.txt': 'LOCAL ORIGINAL\n', '.env': 'LOCAL_SECRET=abc\n', 'dom/server.key': 'LOCAL KEY\n', 'dom/scan.pdf': 'LOCAL PDF\n', 'dom/Untitled.md': 'LOCAL thoughts\n', 'dom/raw/same.txt': 'the same\n' };
    at(B); await appendFile(path.join(B.domains, '.gitignore'), '*.pdf\n');
    for (const [rel, body] of Object.entries(mine)) await put(B.domains, rel, body);
    if (!WIN) await chmod(path.join(B.domains, '.env'), 0o600);
    await someone(remoteOf(A), async (d) => { for (const rel of Object.keys(mine)) await put(d, rel, rel.endsWith('same.txt') ? 'the same\n' : `REMOTE ${rel}\n`); });
    at(B); const r = await sync.pull();
    for (const rel of Object.keys(mine)) {
      if (rel.endsWith('same.txt')) continue;
      eq(`${rel}: this computer's text is kept beside it`, await keptTexts(B.domains, rel), [mine[rel]]);
      eq(`${rel}: GitHub's is in place`, await read(B.domains, rel), `REMOTE ${rel}\n`);
    }
    eq('a file with the same bytes gets no copy', await copies(B.domains, 'dom/raw/same.txt'), []);
    ok('the result says so, once, in one sentence', /^5 files that Backup leaves out are on GitHub too, with other content: .*stay on this computer only\.$/.test(r.settled || ''), r.settled);
    eq('… and lists the copies', r.keptCopies.length, 5);
    if (!WIN) eq('the copy of a private file is private', ((await stat(path.join(B.domains, (await copies(B.domains, '.env'))[0][0]))).mode & 0o777).toString(8), '600');
  } catch (e) { W.fail(e); }

  section('§2 the presses after it, on both computers');
  try {
    const { A, B } = afterOne;
    const before = await snapshot(B.domains);
    ok('B backs up', (await press(B)).ok);
    ok('no kept copy is sent', !/\.kept-/.test(onGitHub(B)));
    at(B); ok('… or waiting', !/\.kept-/.test(JSON.stringify(await sync.getPendingChanges())));
    eq('the copies are still there, untouched', Object.entries(await snapshot(B.domains)).filter(([k]) => k.includes('.kept-')), Object.entries(before).filter(([k]) => k.includes('.kept-')));
    const r2 = await press(B);
    eq('a second press says nothing again', r2.r.pullResult.settled, null);
    // The other direction: A holds its own original of the same name.
    await put(A.domains, 'dom/raw/paper.txt', 'ALPHA ORIGINAL\n');
    const ra = await press(A);
    ok('A backs up', ra.ok, ra.err && ra.err.message);
    eq('A keeps its own', await keptTexts(A.domains, 'dom/raw/paper.txt'), ['ALPHA ORIGINAL\n']);
    ok('one file: its path and its copy are named', /^“dom\/raw\/paper\.txt” is on GitHub too, .* beside it as “paper\.txt\.kept-here-/.test(ra.r.pullResult.settled || ''), ra.r.pullResult.settled);
    // Now GitHub's repository tracks it: both change it.
    await put(A.domains, 'dom/raw/paper.txt', 'ALPHA edits\n'); ok('A sends a change of the tracked original', (await press(A)).ok);
    await put(B.domains, 'dom/raw/paper.txt', 'BRAVO edits\n');
    const rb = await press(B);
    ok('both changed a tracked original: Backup finishes', rb.ok, rb.err && rb.err.message);
    ok('… and B’s is kept', (await keptTexts(B.domains, 'dom/raw/paper.txt')).includes('BRAVO edits\n'), JSON.stringify(await copies(B.domains, 'dom/raw/paper.txt')));
    ok('… and not sent', !/\.kept-/.test(onGitHub(B)));
  } catch (e) { W.fail(e); }

  section('§3 Connect: Merge, keep both');
  try {
    const { A, B } = await world();
    await someone(remoteOf(A), async (d) => { await put(d, '.env', 'REMOTE_ENV=1\n'); await put(d, 'work/raw/paper.txt', 'REMOTE ORIGINAL\n'); await put(d, 'work/CLAUDE.md', '# theirs\n'); });
    const base = path.join(W.ROOT, 'fresh');
    const C = { gitDir: path.join(base, 'git'), domains: path.join(base, 'domains'), ud: B.ud, cfg: path.join(base, 'sync.json') };
    await put(C.domains, 'work/CLAUDE.md', '# schema\n'); await put(C.domains, 'work/raw/paper.txt', 'LOCAL ORIGINAL\n'); await put(C.domains, '.env', 'LOCAL_SECRET=abc\n');
    at(C); const r = await sync.setup('file://' + remoteOf(A), '', 'merge');
    eq('the original is kept', await keptTexts(C.domains, 'work/raw/paper.txt'), ['LOCAL ORIGINAL\n']);
    eq('.env is kept', await keptTexts(C.domains, '.env'), ['LOCAL_SECRET=abc\n']);
    ok('the connect says so', /^2 files that Backup leaves out are on GitHub too/.test(r.warning || ''), r.warning);
    ok('it was sent, without the copies', r.sent === true && !/\.kept-/.test(onGitHub(C)));

    // A connect whose merge cannot be made leaves the folder as it found it.
    await someone(remoteOf(A), async (d) => { await put(d, 'work/notes', 'a file\n'); });
    const D = { gitDir: path.join(base, 'git2'), domains: path.join(base, 'domains2'), ud: B.ud, cfg: path.join(base, 'sync2.json') };
    await put(D.domains, 'work/notes/a.md', '# a\n'); await put(D.domains, 'work/raw/paper.txt', 'LOCAL ORIGINAL\n');
    const before = await snapshot(D.domains);
    at(D); const e = await refused(() => sync.setup('file://' + remoteOf(A), '', 'merge'));
    ok('a merge git cannot make is refused', !!e);
    eq('… and the folder is as it was', await snapshot(D.domains), before);
  } catch (e) { W.fail(e); }

  section('§4 stops');
  try {
    // (a) git stops on a clash the app does not settle: put back, the original too.
    const { A, B } = await world();
    await someone(remoteOf(A), async (d) => { await put(d, 'dom/raw/paper.txt', 'REMOTE\n'); await put(d, 'dom/wiki/notes', 'a file\n'); });
    await put(B.domains, 'dom/raw/paper.txt', 'LOCAL\n'); await put(B.domains, 'dom/wiki/notes/a.md', '# a\n');
    at(B); let e = await refused(() => sync.pull());
    eq('refused', syncRefusalOf(e) && syncRefusalOf(e).code, 'sync-merge-refused');
    eq('the original is back in its place', [await read(B.domains, 'dom/raw/paper.txt'), await copies(B.domains, 'dom/raw/paper.txt')], ['LOCAL\n', []]);
    ok('no merge is left stopped', !W.mergeHead(B));
    await rm(P(B, 'wiki/notes'), { recursive: true });
    const r = await press(B);
    ok('after the person moved the clash, Backup goes through', r.ok, r.err && r.err.message);
    eq('… and keeps the original', await keptTexts(B.domains, 'dom/raw/paper.txt'), ['LOCAL\n']);
  } catch (e) { W.fail(e); }
  try {
    // (b) killed after the copy, before the merge: the next press uses that copy and says it.
    const { A, B } = await world();
    await someone(remoteOf(A), async (d) => { await put(d, 'dom/raw/paper.txt', 'REMOTE\n'); });
    await put(B.domains, 'dom/raw/paper.txt', 'LOCAL\n');
    await put(B.domains, 'dom/raw/paper.txt.kept-here-mac-20260101T000000Z', 'LOCAL\n');
    await put(B.domains, 'dom/raw/.tmp-1-2-0a1b2c3d', 'LOC');
    const r = await press(B);
    eq('one copy, not two', await keptTexts(B.domains, 'dom/raw/paper.txt'), ['LOCAL\n']);
    ok('and it is said', /kept beside it as “paper\.txt\.kept-here-mac-20260101T000000Z”/.test(r.r.pullResult.settled || ''), r.r.pullResult.settled);
  } catch (e) { W.fail(e); }
  try {
    // (c) killed with the merge stopped: the press puts it back, merges again, the copy stands.
    const { A, B } = await world();
    await someone(remoteOf(A), async (d) => { await put(d, 'dom/raw/paper.txt', 'REMOTE\n'); await put(d, 'dom/wiki/notes', 'a file\n'); });
    await put(B.domains, 'dom/raw/paper.txt.kept-here-mac-20260101T000000Z', 'LOCAL\n');
    await put(B.domains, 'dom/wiki/notes/a.md', '# a\n');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { /* stops */ }
    ok('a stopped merge', W.mergeHead(B));
    await press(B);
    eq('the kept original is still there', await keptTexts(B.domains, 'dom/raw/paper.txt'), ['LOCAL\n']);
    eq('… and, the clash being refused again, back in its place', await read(B.domains, 'dom/raw/paper.txt'), 'LOCAL\n');
  } catch (e) { W.fail(e); }

  let kills = 0; const MANY = SMALL ? 60 : 400;
  // (d) a real kill of the app and its git, at three moments, then the next press.
  if (!WIN) for (const [label, when] of [
    ['while the copies are made', (names, inPlace) => names.length >= 1],
    ['when the last copy is made', (names) => names.length >= MANY],
    ['while git writes the folder', (names, inPlace) => inPlace().startsWith('REMOTE')],
  ]) try {
    const { A, B } = await world();
    const N = MANY; const pad = 'x'.repeat(20000);
    for (let i = 0; i < N; i++) await put(B.domains, `dom/raw/f${i}.txt`, `LOCAL ${i}\n${pad}`);
    await someone(remoteOf(A), async (d) => { for (let i = 0; i < N; i++) await put(d, `dom/raw/f${i}.txt`, `REMOTE ${i}\n${pad}`); });
    const app = spawn(process.execPath, ['--input-type=module', '-e', `
      const [paths, config, sync] = await Promise.all(['paths', 'config', 'sync'].map((n) => import(${JSON.stringify(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'brain')).href)} + '/' + n + '.js')));
      paths.__setUserDataDirOverride(${JSON.stringify(B.ud)}); config.__setDomainsDirOverride(${JSON.stringify(B.domains)});
      sync.__setSyncTestOverrides(${JSON.stringify({ gitDir: B.gitDir, configFile: B.cfg })});
      await sync.pull(); process.exit(0);`], { detached: true, stdio: 'ignore' });
    const ended = new Promise((r) => app.on('exit', (code, sig) => r(sig)));
    const raw = P(B, 'raw'); const deadline = Date.now() + 60000;
    // git writes in name order: f0 is the first in place.
    const inPlace = () => { try { return readFileSync(path.join(raw, 'f0.txt'), 'utf8'); } catch { return ''; } };
    let going = true; ended.then(() => { going = false; });
    while (going && Date.now() < deadline && !when(readdirSync(raw).filter((x) => x.includes('.kept-')), inPlace)) await new Promise((r) => setImmediate(r));
    try { process.kill(-app.pid, 'SIGKILL'); } catch { /* ended */ }
    const sig = await ended;
    // On a very busy computer the run can end first: then the rest still holds.
    if (sig === 'SIGKILL') kills++;
    console.log(`  · ${label}: ${sig === 'SIGKILL' ? 'killed' : 'the run ended first'}`);
    const lost = async () => {
      const texts = new Set(); for (const x of await readdir(raw)) texts.add((await readFile(path.join(raw, x), 'utf8')));
      let k = 0; for (let i = 0; i < N; i++) if (!texts.has(`LOCAL ${i}\n${pad}`)) k++; return k;
    };
    eq('… nothing lost', await lost(), 0);
    await rm(path.join(B.gitDir, 'index.lock'), { force: true });
    const r = await press(B);
    ok('… the next press goes through', r.ok, r.err && r.err.message);
    eq('… nothing lost, GitHub’s in place', [await lost(), inPlace().slice(0, 9)], [0, 'REMOTE 0\n']);
    if (sig === 'SIGKILL') ok('… and every kept original is said', new RegExp(`^${N} files `).test(r.r.pullResult.settled || ''), r.r.pullResult.settled);
    ok('… no kept copy sent', !/\.kept-/.test(onGitHub(B)));
  } catch (e) { W.fail(e); }
  if (!WIN) ok('at least one of the three was killed part-way', kills > 0 || SMALL);

  section('§5 an ordinary backup costs no git process more');
  try {
    const { A, B } = await world();
    // By call site, not in total: a whole press also asks things that follow the
    // clock and the load (measured: 73 to 82 for the same press).
    const asked = async () => {
      const sites = () => new Map(GL.spawnStats().bySite.map((x) => [x.site, x.n]));
      const before = sites(); at(B); await sync.pull(); const out = {};
      for (const [k, v] of sites()) if (/:(treeEntries|indexEntries|mergeKeepingUntracked|landingsAfterRename|holdsUntracked|fileIdentity|copyFileOrLink|freeKeptName) /.test(k) && v > (before.get(k) || 0)) out[k.replace('sync.js:', '')] = v - (before.get(k) || 0);
      return out;
    };
    // What the deletion guard read in v4.21.1: the base, the index and (when it moved) GitHub's.
    const quiet = { 'indexEntries ls-files': 1, 'treeEntries ls-tree': 1 };
    const moved = { 'indexEntries ls-files': 1, 'treeEntries ls-tree': 2 };
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort());
    eq('nothing coming in', sorted(await asked()), quiet);
    for (let i = 0; i < 300; i++) await put(B.domains, `dom/raw/own-${i}.txt`, 'mine ' + i);
    eq('… the same with 300 originals here', sorted(await asked()), quiet);
    const incoming = async (rel) => { await someone(remoteOf(A), (d) => put(d, rel, 'text of ' + rel)); return sorted(await asked()); };
    eq('a page coming in', await incoming('dom/wiki/entities/one.md'), moved);
    eq('an original with a name of its own', await incoming('dom/raw/theirs.txt'), moved);
    eq('one that is kept', await incoming('dom/raw/own-7.txt'), moved);
    eq('(it was kept)', await keptTexts(B.domains, 'dom/raw/own-7.txt'), ['mine 7']);
  } catch (e) { W.fail(e); }

  section('§6 very many files');
  try {
    const { A, B } = await world();
    const N = SMALL ? 60 : 3000;
    for (const m of [B]) for (let i = 0; i < N; i++) await put(m.domains, `dom/raw/f${i}.txt`, i % 2 ? `same ${i}\n` : `LOCAL ${i}\n`);
    await someone(remoteOf(A), async (d) => { for (let i = 0; i < N; i++) await put(d, `dom/raw/f${i}.txt`, i % 2 ? `same ${i}\n` : `REMOTE ${i}\n`); });
    const before = spawns(); const t = Date.now();
    const r = await press(B);
    const took = Date.now() - t;
    ok('Backup goes through', r.ok, r.err && r.err.message);
    const all = (await readdir(P(B, 'raw'))).filter((x) => x.includes('.kept-'));
    eq('every one that differed is kept', all.length, N / 2);
    let wrong = 0;
    for (const name of all) { const i = /^f(\d+)\.txt/.exec(name)[1]; if (await read(B.domains, 'dom/raw/' + name) !== `LOCAL ${i}\n`) wrong++; }
    eq('… each with its own text', wrong, 0);
    ok('no git process per file', spawns() - before < 150, String(spawns() - before));
    ok(`one sentence (${took} ms)`, new RegExp(`^${N / 2} files `).test(r.r.pullResult.settled || '') && r.r.pullResult.settled.length < 400, r.r.pullResult.settled);
  } catch (e) { W.fail(e); }

  section('§7 Windows line endings');
  try {
    const { A, B } = await world();
    git(B, 'config', 'core.autocrlf', 'true');   // a repository Git for Windows made before v4.1.2
    await put(B.domains, 'dom/raw/crlf.txt', 'one\r\ntwo\r\n');
    await put(B.domains, 'dom/raw/both.txt', 'one\r\nLOCAL\r\n');
    await someone(remoteOf(A), async (d) => { await put(d, 'dom/raw/crlf.txt', 'one\ntwo\n'); await put(d, 'dom/raw/both.txt', 'one\nREMOTE\n'); });
    ok('B backs up', (await press(B)).ok);
    eq('git writes the bytes that were here: no copy', [await read(B.domains, 'dom/raw/crlf.txt'), await copies(B.domains, 'dom/raw/crlf.txt')], ['one\r\ntwo\r\n', []]);
    eq('other text: kept, its line endings too', await keptTexts(B.domains, 'dom/raw/both.txt'), ['one\r\nLOCAL\r\n']);
    const w2 = await world();
    await put(w2.B.domains, 'dom/raw/crlf.txt', 'one\r\ntwo\r\n');
    await someone(remoteOf(w2.A), (d) => put(d, 'dom/raw/crlf.txt', 'one\ntwo\n'));
    await press(w2.B);
    eq('git would change the bytes (no conversion): kept', await keptTexts(w2.B.domains, 'dom/raw/crlf.txt'), ['one\r\ntwo\r\n']);
  } catch (e) { W.fail(e); }

  section('§8 shapes');
  try {
    // A folder of originals here, a file of that name there; and the other way round.
    for (const [label, here, there] of [['a folder here, a file there', 'dom/raw/set/a.txt', 'dom/raw/set'], ['a file here, a folder there', 'dom/raw/set', 'dom/raw/set/a.txt']]) {
      const { A, B } = await world();
      await put(B.domains, here, 'LOCAL\n');
      await someone(remoteOf(A), (d) => put(d, there, 'REMOTE\n'));
      const before = await snapshot(B.domains);
      at(B); const e = await refused(() => sync.pull());
      ok(`${label}: refused, naming it`, e && e.curatorSyncCode === 'sync-merge-refused' && e.message.includes('“dom/raw/set”'), e && e.message);
      eq('… nothing changed', await snapshot(B.domains), before);
    }
  } catch (e) { W.fail(e); }
  try {
    // A name nearly as long as a disk allows.
    const { A, B } = await world();
    const long = 'dom/raw/' + 'e'.repeat(240) + '.txt';
    await put(B.domains, long, 'LOCAL\n');
    await someone(remoteOf(A), (d) => put(d, long, 'REMOTE\n'));
    const r = await press(B);
    ok('a very long name: Backup goes through', r.ok, r.err && r.err.message);
    eq('… and it is kept', await Promise.all((r.ok ? r.r.pullResult.keptCopies : []).map((c) => read(B.domains, c))), ['LOCAL\n']);
  } catch (e) { W.fail(e); }
  if (!WIN) try {
    const { A, B } = await world();
    await symlink('/nowhere/secret', path.join(B.domains, '.env'));
    await someone(remoteOf(A), (d) => put(d, '.env', 'REMOTE\n'));
    ok('a link here: Backup goes through', (await press(B)).ok);
    const [c] = (await readdir(B.domains)).filter((x) => x.startsWith('.env.kept-here-'));
    eq('… kept as the link it was', c && await readlink(path.join(B.domains, c)), '/nowhere/secret');
  } catch (e) { W.fail(e); }
  try {
    // A page renamed only in its letters' case is the same file, not a left-out one.
    const { A, B } = await world();
    await someone(remoteOf(A), async (d, g) => { g('mv', 'dom/wiki/entities/acme.md', 'dom/wiki/entities/tmp'); g('mv', 'dom/wiki/entities/tmp', 'dom/wiki/entities/Acme.md'); await appendFile(path.join(d, 'dom/wiki/entities/Acme.md'), '- more\n'); });
    ok('case-only rename: Backup goes through', (await press(B)).ok);
    ok('… no copy of it', !(await readdir(P(B, 'wiki/entities'))).some((x) => x.includes('.kept-')));
  } catch (e) { W.fail(e); }
  try {
    // The domain was renamed here: git puts GitHub's new file in the renamed folder.
    const { A, B } = await world();
    await put(B.domains, 'dom/wiki/entities/plan.key', 'LOCAL\n');
    at(B); await F.renameDomain('dom', 'newdom', 'New dom');
    eq('the file moved with the domain', await read(B.domains, 'newdom/wiki/entities/plan.key'), 'LOCAL\n');
    await someone(remoteOf(A), (d) => put(d, 'dom/wiki/entities/plan.key', 'REMOTE\n'));
    const r = await press(B);
    ok('Backup goes through', r.ok, r.err && r.err.message);
    eq('GitHub’s landed in the renamed domain', await read(B.domains, 'newdom/wiki/entities/plan.key'), 'REMOTE\n');
    eq('… and this computer’s is kept there', await keptTexts(B.domains, 'newdom/wiki/entities/plan.key'), ['LOCAL\n']);
  } catch (e) { W.fail(e); }
  try {
    // GitHub tracked it before, this computer stopped tracking it, GitHub changed it.
    const { A, B } = await world();
    await someone(remoteOf(A), (d) => put(d, 'dom/raw/old.txt', 'v1\n'));
    await press(B); git(B, 'rm', '-q', '--cached', 'dom/raw/old.txt'); git(B, 'commit', '-q', '-m', 'stop tracking');
    const spare = await snapshot(B.domains);
    ok('unchanged on GitHub: nothing kept', (await press(B)).ok && JSON.stringify(Object.keys(spare)) === JSON.stringify(Object.keys(await snapshot(B.domains))));
  } catch (e) { W.fail(e); }

  section('§9 a copy that cannot be made stops the merge');
  if (!WIN && process.getuid && process.getuid() !== 0) try {
    const { A, B } = await world();
    await put(B.domains, 'dom/raw/a.txt', 'LOCAL A\n'); await put(B.domains, 'dom/raw/z/b.txt', 'LOCAL B\n');
    await someone(remoteOf(A), async (d) => { await put(d, 'dom/raw/a.txt', 'REMOTE\n'); await put(d, 'dom/raw/z/b.txt', 'REMOTE\n'); });
    await chmod(P(B, 'raw/z'), 0o555);
    at(B); const e = await refused(() => sync.pull());
    await chmod(P(B, 'raw/z'), 0o755);
    ok('refused, naming the file', e && e.curatorSyncCode === 'sync-merge-refused' && /“dom\/raw\/z\/b\.txt”/.test(e.message), e && e.message);
    eq('both originals in place, no copy left', [await read(B.domains, 'dom/raw/a.txt'), await read(B.domains, 'dom/raw/z/b.txt'), await copies(B.domains, 'dom/raw/a.txt')], ['LOCAL A\n', 'LOCAL B\n', []]);
    const r = await press(B);
    ok('the next press goes through', r.ok && r.r.pullResult.keptCopies.length === 2, r.err && r.err.message);
  } catch (e) { W.fail(e); }

  section('§10 what never leaves this computer');
  try {
    const { A, B } = await world();
    for (const rel of ['dom/server.key.kept-here-mac-1', 'dom/wiki/.tmp-123-4-0a1b2c3d', 'dom/scan.pdf.kept-here-mac-1']) await put(B.domains, rel, 'PRIVATE\n');
    await put(B.domains, 'dom/wiki/.tmp-notes.md', 'a page of the person\n');
    await put(B.domains, 'dom/wiki/.gitignore', '!*\n');   // a nested rule that lets everything in
    ok('B backs up', (await press(B)).ok);
    const gh = onGitHub(B);
    ok('no kept copy, no half-written file', !/kept-here|\.tmp-123/.test(gh), gh);
    ok('a file that only looks like one is backed up', gh.includes('dom/wiki/.tmp-notes.md'));
    ok('.gitignore, which travels, did not change', git(B, 'log', '--oneline', '--', '.gitignore').trim().split('\n').length === 1);
    // The domain is deleted on the other computer: a kept copy still stands.
    await put(B.domains, 'gone/CLAUDE.md', '# g\n'); await put(B.domains, 'gone/raw/x.txt.kept-here-mac-1', 'LOCAL X\n'); await press(B); await press(A);
    await rm(path.join(A.domains, 'gone'), { recursive: true }); await press(A); await press(B);
    eq('a domain deleted elsewhere keeps the folder that holds one', await read(B.domains, 'gone/raw/x.txt.kept-here-mac-1'), 'LOCAL X\n');
  } catch (e) { W.fail(e); }

  section('§11 source texts');
  try {
    const { A, B } = await world();
    const D = await import('../src/brain/sync-deletions.js');
    const same = 'dom/sources/report.0a1b2c3d.txt';
    await put(A.domains, same, 'the text\n'); await put(B.domains, same, 'the text\n');
    for (let i = 0; i < 300; i++) await put(A.domains, `dom/sources/a${i}.${String(10000000 + i)}.txt`, `alpha ${i}\n`);
    await put(B.domains, 'dom/sources/token.0a1b2c3e.txt', 'bravo\n');
    ok('both back up', (await press(A)).ok && (await press(B)).ok && (await press(A)).ok);
    const names = async (m) => (await readdir(P(m, 'sources'))).sort();
    eq('both computers hold all of them, no copy', [(await names(A)).length, await names(A)], [302, await names(B)]);
    ok('… and GitHub', onGitHub(A).split('\n').filter((x) => x.startsWith('dom/sources/')).length === 302);
    // One name, two texts: not a kept text (its name is made from its text), so a file of the person.
    await put(A.domains, same, 'the text, alpha\n'); await press(A);
    await put(B.domains, same, 'the text, bravo\n');
    const r = await press(B);
    ok('two texts under one name: this computer\'s is kept beside it', r.ok && r.r.pullResult.keptCopies.length === 1 && r.r.pullResult.keptCopies[0].startsWith(same + '.kept-'), r.ok && r.r.pullResult.keptCopies);
    // Seven deleted here: the question counts them and does not call them pages.
    for (let i = 0; i < 7; i++) await rm(P(B, `sources/a${i}.${10000000 + i}.txt`));
    at(B); const e = await refused(() => sync.sync());
    ok('the deletion question says source texts', e && /would delete 7 source texts from your GitHub backup/.test(e.message), e && e.message);
    ok('a file of the person in that folder is a file', !D.isSourceTextPath('dom/sources/notes.txt') && !D.isSourceTextPath('dom/raw/a.0a1b2c3d.txt'));
  } catch (e) { W.fail(e); }
} catch (e) { W.fail(e); } finally { await W.close(); }
const { passed, failed } = W.counts();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

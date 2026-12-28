#!/usr/bin/env node
/**
 * test-cloud-unsent.js: src/brain/cloud-unsent.js, the saves this computer took and GitHub does not hold yet, and what they changed.
 *
 *   §1  a save is kept whole
 *   §2  the app's REAL writers: every file they change is known, and all of it can be put back
 *   §3  what the person did himself stays, whenever he did it
 *   §4  the ledger, the kept lines, and what goes when GitHub has it
 *   §5  stopped at every single write
 *   §6  by chance against a simple model, and time
 *
 * A temporary folder. A stop is made by letting every file operation from the k-th on fail, as for a killed program: nothing
 * is cleaned up after it. Offline, invented data.
 */
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync, statSync, cpSync, chmodSync, appendFileSync, unlinkSync, renameSync, symlinkSync, lstatSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// ── stops: patched before the app is loaded ──
let stopAt = 0, ops = 0, dead = false;
const real = {};
for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir']) {
  real[k] = fsp[k];
  fsp[k] = async (...a) => {
    const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 0);
    if (!reads) { if (dead || (stopAt && ++ops === stopAt)) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); } }
    return real[k](...a);
  };
}
syncBuiltinESMExports();
/** Runs `fn` and stops it at the k-th change of a file. → was it stopped? */
async function stopped(k, fn) { stopAt = k; ops = 0; dead = false; try { await fn(); } catch { /* the program is gone */ } const was = dead; stopAt = 0; dead = false; return was; }

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-unsent-'))); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
let M = null;
try { M = await import('../src/brain/cloud-unsent.js'); } catch (err) { ok(false, 'src/brain/cloud-unsent.js can be loaded', err.message.split('\n')[0]); done(); }
const A = await import('../src/brain/atomic-write.js');
const C = await import('../src/brain/config.js');
const { createDomain } = await import('../src/brain/files.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const compile = async (w, args) => { const r = await compileToWikiHandler({ domain: 'acme', ...args }, createStorageAdapter({ domainsPath: w.base })); if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 300)); };
const W = await import('../src/brain/working-state.js');
const { withCloudMark } = await import('../src/brain/cloud-brain.js');
const L = await import('../src/brain/cloud-ledger.js');
const P = await import('../src/brain/paths.js');

const SERVER = 'curator-abc123', ME = '0a1b2c3d', OTHER = 'ffffffff', ID = 'deadbeef';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const row = (n, tool, args, brain = ID) => { const body = JSON.stringify(args); return { n, at: `2026-12-20T10:00:${String(n % 60).padStart(2, '0')}.000Z`, app: 'claude', tool, brain, project: 'acme', scope: null, sha: sha256(`${tool}\n${brain}\n${body}`), body }; };
let worlds = 0;
function world() {
  const dir = path.join(T, `w${++worlds}`); const base = path.join(dir, 'domains'); mkdirSync(base, { recursive: true }); C.__setDomainsDirOverride(base);
  const w = {
    dir, base, store: path.join(dir, 'unsent'), at(p) { return path.join(this.base, p); },
    open() { return M.openUnsent({ dir: this.store, base: this.base, installId: ME }); },
    read(p) { return existsSync(this.at(p)) ? readFileSync(this.at(p), 'utf8') : null; },
    write(p, t) { mkdirSync(path.dirname(this.at(p)), { recursive: true }); writeFileSync(this.at(p), t); },
    /** Everything in the knowledge folder but the ledgers, sign by sign. */
    all(skip = /^\.curator\/|\.mcp-write-log\.jsonl$/) { const o = {}; for (const f of readdirSync(this.base, { recursive: true }).map(String).sort()) { if (path.basename(f).startsWith('.tmp-')) continue; /* what a killed writer leaves; the app sweeps it */ const s = statSync(this.at(f)); const n = f.split(path.sep).join('/'); if (s.isFile() && !skip.test(n)) o[n] = readFileSync(this.at(f), 'utf8'); } return o; },
    dirs() { return readdirSync(this.base, { recursive: true }).map(String).filter((f) => statSync(this.at(f)).isDirectory() && !f.startsWith('.curator')).sort(); },
    line(n, o = {}) { const f = P.cloudLedgerPath(this.base, o.on || ME); mkdirSync(path.dirname(f), { recursive: true }); appendFileSync(f, L.ledgerLine({ server: SERVER, n, sha: 'a'.repeat(64), at: '2026-12-20T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', brain: ID, state: 'made', files: ['acme/wiki/a.md'], kept: 0, ...o })); },
    kept(n, k, on = ME) { const f = P.cloudKeptPath(this.base, ID, on); mkdirSync(path.dirname(f), { recursive: true }); appendFileSync(f, L.keptLines({ server: SERVER, n, made: 'm' }, Array.from({ length: k }, (_, i) => ({ field: 'x', line: i + 1, text: `left ${n}` })))); },
  };
  return w;
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code || e.name; } };
/** As the caller does it: first told what GitHub has (here: nothing), then put back. */
const back = async (w, o) => { const u = w.open(); if (!(await u.unfinished())) await u.sent(SERVER, new Set()); return u.putBack(o); };
/** A small maker: puts a text at the end of files, through the app's one way to write. */
const add = (w, texts) => async () => { for (const [p, t] of Object.entries(texts)) { mkdirSync(path.dirname(w.at(p)), { recursive: true }); await A.writeFileAtomic(w.at(p), (w.read(p) || '') + t); } };

section('§1 kept whole');
{
  const w = world(); const u = w.open(); const s = row(1, 'compile_to_wiki', { domain: 'acme', title: 'č €' });
  await u.keep(SERVER, [s, row(2, 'compile_to_wiki', { x: 1 })]); const l = await w.open().list();
  ok(eq(l.map((x) => [x.server, x.n, x.begun, x.undone]), [[SERVER, 1, false, false], [SERVER, 2, false, false]]) && (await u.read(SERVER, 1)).body === s.body, 'read back by another start of the app, in order, sign by sign', l);
  const files = readdirSync(w.store, { recursive: true }).map((f) => path.join(w.store, String(f))).filter((f) => statSync(f).isFile());
  ok(process.platform === 'win32' || files.every((f) => (statSync(f).mode & 0o77) === 0), 'only this user may read them');
  ok(!Object.keys(w.all()).length, 'nothing of it lies in the knowledge folder');
  ok(await code(u.keep(SERVER, [{ ...row(3, 'compile_to_wiki', { x: 1 }), body: '{"x":2}' }])) === 'text-damaged' && (await u.list()).length === 2, 'a text that does not fit its sha (cut on the way) is not taken');
  ok(await u.keep(SERVER, [s]) === 1 && await code(u.keep(SERVER, [row(1, 'compile_to_wiki', { other: 1 })])) === 'other-text' && (await u.read(SERVER, 1)).body === s.body, 'the same again changes nothing; another text under the same number is refused and the first one stays');
  ok(await code(u.keep(SERVER, [row(4, 'compile_to_wiki', { x: 1 }), { ...row(5, 'x', {}), n: 0 }])) === 'bad-saves' && await code(u.keep('../x', [s])) === 'bad-saves' && await code(u.read(SERVER, 99)) === 'no-such-save' && await code(u.make(SERVER, 99, async () => {})) === 'no-such-save', 'a number, a server or a save that is none');
  ok(await u.remember(SERVER, 1, 'day', '2026-12-20') === '2026-12-20' && await w.open().remember(SERVER, 1, 'day', '2026-12-21') === '2026-12-20' && await u.remember(SERVER, 1, '__proto__', 'x') === 'x' && await u.remember(SERVER, 2, 'day') === undefined, 'what was fixed at the first try (the day) is the same at every later one');
  const f = files.find((x) => /0+2\/save\.json$|0+2\\save\.json$/.test(x)); writeFileSync(f, '{"n":2,'); 
  ok(await code(w.open().list()) === 'unsent-damaged' && await code(back(w)) === 'unsent-damaged', 'a record that cannot be read is said, never passed over');
  let threw = 0; for (const o of [{ base: w.base, installId: ME }, { dir: w.store, installId: ME }, { dir: w.store, base: w.base }, { dir: 'x', base: w.base, installId: ME }]) { try { M.openUnsent(o); } catch { threw++; } }
  ok(threw === 4, 'opened without the folders or this computer’s id: it throws');
}

section('§2 the app’s real writers');
{
  const w = world(); const u = w.open(); await createDomain('home', 'Home', 'd', 'generic'); await W.saveProjectBriefText('home', 'home', '# his plan\n'); w.write('home/wiki/concepts/own.md', '# Own\n\nhis page\n');
  const clean = w.all(), cleanDirs = w.dirs(); const wrong = [];
  const jobs = [
    ['start_project', async () => { await createDomain('acme', 'Acme', 'd', 'generic'); await A.writeFileAtomic(w.at('acme/CLAUDE.md'), withCloudMark(w.read('acme/CLAUDE.md'), ID)); await A.writeFileAtomic(w.at('acme/project.md.from-cloud'), 'x'); }],
    ['compile_to_wiki', () => compile(w, { title: 'Login', summary_content: 'The login costs 14 euro. [[login]]', additional_pages: [{ path: 'concepts/login.md', content: 'First words. [[kranj]]' }, { path: 'entities/kranj.md', content: 'A town.' }], source_text: 'the whole source\nline two' })],
    ['compile_to_wiki', () => compile(w, { title: 'Login two', summary_content: 'Now 15 euro. [[login]]', additional_pages: [{ path: 'concepts/login.md', content: 'Second words, quite different ones. [[kranj]]' }] })],
    ...[4, 5].map((n) => ['save_working_state', async () => { const r = await W.saveWorkingState('acme', { project: 'acme', scope: 'claude', machine: 'cloud-abc123-web', harness: 'Claude', headline: `note ${n}`, nowState: 'x', replace: true }, { server: SERVER, n, savedAt: `2026-12-2${n}T10:00:00.000Z` }); if (!r.ok) throw new Error(r.reason); }]),
    ['save_working_state', async () => { const r = await W.saveWorkingState('home', { project: 'home', scope: 'claude', machine: 'cloud-abc123-web', harness: 'Claude', headline: 'a note at home', replace: true }, { server: SERVER, n: 6, savedAt: '2026-12-26T10:00:00.000Z' }); if (!r.ok) throw new Error(r.reason); }],
  ];
  await u.keep(SERVER, jobs.map(([tool], i) => row(i + 1, tool, { i })));
  for (const [i, [, job]] of jobs.entries()) { const before = w.all(); const r = await u.make(SERVER, i + 1, job); const changed = diff(before, w.all()); const unknown = changed.filter((f) => !r.files.includes(f)); if (unknown.length || !changed.length) wrong.push([i + 1, unknown, changed.length]); w.line(i + 1); }
  ok(wrong.length === 0, 'EVERY FILE each of the six saves changed is known, also those that are only added to (journal, day file, record of sources)', wrong);
  const last = new Map((await w.open().list()).flatMap((x) => x.files.map((f) => [f.path, f.sha]))); const off = [...last].filter(([p, sha]) => sha !== (w.read(p) === null ? null : sha256(w.read(p))));
  ok(last.size > 8 && off.length === 0, 'of each file the sha of what the save left in it: only so somebody can see later that the text is still there, not just a page of that name', off);
  const made = w.all(); const r = await back(w);
  ok(eq(diff(clean, w.all()), []) && eq(w.dirs(), cleanDirs) && r.stayed.length === 0 && r.saves.length === 6, 'put back: the folder is as it was, sign by sign, no empty folder left, the brain gone', [diff(clean, w.all()), w.dirs().filter((d) => !cleanDirs.includes(d)), r.stayed]);
  ok((await u.list()).every((x) => !x.begun) && (await u.read(SERVER, 2)).body === row(2, 'compile_to_wiki', { i: 1 }).body && w.read(`.curator/cloud-saves/${ME}.jsonl`) === null, 'their texts are still here, and no ledger says that they were made');
  for (const [i, [, job]] of jobs.entries()) await u.make(SERVER, i + 1, job);
  const same = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T')]));
  ok(eq(diff(same(made), same(w.all())), []), 'and they can be made again from here: the same pages', diff(same(made), same(w.all())));
}
{
  const w = world(); await createDomain('home', 'Home', 'd', 'generic'); const u = w.open(); await u.keep(SERVER, [row(1, 'x', {}), row(2, 'x', {})]);
  let inner = 0; const outer = { beforeWrite: async () => { inner++; }, covers: () => false };
  await A.writeRecorder.run(outer, () => u.make(SERVER, 1, add(w, { 'home/wiki/log.md': 'x' })));
  ok(inner === 1, 'somebody else who records at the same time (Undo of Wiki health) still hears of every write');
  let refused = false; await u.make(SERVER, 2, async () => { try { A.writeFileAtomicSync(w.at('home/wiki/b.md'), 'x'); } catch { refused = true; } A.writeFileAtomicSync(path.join(w.dir, 'settings.json'), 'x'); A.writeFileAtomicSync(path.join(w.base, '.settings'), 'x'); });
  ok(refused && existsSync(path.join(w.dir, 'settings.json')), 'a write that cannot wait for its copy is refused in the knowledge folder, and only there');
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    chmodSync(path.join(w.store, 'copies'), 0o500); const had = w.read('home/wiki/index.md'); const c = await code(u.make(SERVER, 2, async () => { try { await A.writeFileAtomic(w.at('home/wiki/index.md'), 'new'); } catch { /* a writer that swallows it */ } try { await A.writeFileAtomic(w.at('home/wiki/second.md'), 'new'); } catch { /* again */ } })); chmodSync(path.join(w.store, 'copies'), 0o700);
    ok(c !== 'ok' && w.read('home/wiki/index.md') === had && w.read('home/wiki/second.md') === null, 'NO COPY, NO WRITE, nor any after it; and the save counts as failed even when the writer said nothing', c);
  }
}

section('§3 what he did himself');
const story = async (steps, start = {}) => {
  const w = world(); for (const [p, t] of Object.entries({ 'acme/CLAUDE.md': '# schema\n', 'acme/wiki/index.md': '# Index\n', ...start })) w.write(p, t);
  const u = w.open(); let n = 0;
  for (const s of steps) { if (typeof s === 'function') s(w); else { n++; await u.keep(SERVER, [row(n, 'x', { n })]); await u.make(SERVER, n, add(w, s)); w.line(n); } }
  return { w, u, r: await back(w) };
};
{
  const his = (p, t) => (w) => w.write(p, (w.read(p) || '') + t); const F = 'acme/wiki/concepts/login.md';
  let s = await story([his(F, 'his\n'), { [F]: 'S1\n' }], { [F]: 'old\n' });
  ok(s.w.read(F) === 'old\nhis\n', 'edited BEFORE the save, not sent yet: his edit is there (the last common commit would have taken it away)', s.w.read(F));
  s = await story([{ [F]: 'S1\n' }, his(F, 'his\n'), { [F]: 'S2\n' }], { [F]: 'old\n' });
  ok(s.w.read(F) === 'old\nS1\nhis\n' && s.r.stayed.includes(F), 'edited BETWEEN two saves: back as far as his edit, not further', s.w.read(F));
  s = await story([{ [F]: 'S1\n' }, { [F]: 'S2\n' }, his(F, 'his\n')], { [F]: 'old\n' });
  ok(s.w.read(F) === 'old\nS1\nS2\nhis\n' && eq(s.r.back, []) && s.r.stayed.includes(F), 'edited AFTER them: the page stays as he left it', s.w.read(F));
  s = await story([{ [F]: 'S1\n', 'acme/wiki/b.md': 'S1\n' }, { [F]: 'S2\n' }, { 'acme/wiki/b.md': 'S3\n' }], { [F]: 'old\n' });
  ok(s.w.read(F) === 'old\n' && s.w.read('acme/wiki/b.md') === null && s.r.saves.length === 3, 'three saves in two files: all the way back; a page that was new is gone');
  const I = 'acme/wiki/index.md';
  s = await story([his(I, 'his words\n| [[own]] | his |\n'), { [I]: '| [[s1]] | one |\n| [[s1b]] | b |\n' }, his(I, 'more of his\n| [[own2]] | his |\n'), { [I]: '| [[s2]] | two |\n' }, (w) => w.write(I, w.read(I).replace('| [[s1b]] | b |', '| [[s1b]] | in his words |'))]);
  ok(s.w.read(I) === '# Index\nhis words\n| [[own]] | his |\n| [[s1b]] | in his words |\nmore of his\n| [[own2]] | his |\n', 'the index: the rows of the saves go, EVERY WORD OF HIS STAYS, before, between and after', s.w.read(I));
  s = await story([{ [I]: '| [[own]] | his |\n' }, his(I, 'x\n')], { [I]: '# Index\r\n| [[own]] | his |\r\n' });
  ok(s.w.read(I) === '# Index\r\n| [[own]] | his |\r\nx\n', 'a row he has too goes once, not twice; Windows line ends', s.w.read(I));
  s = await story([{ [F]: 'S1\n', 'acme/wiki/b.md': 'S1\n' }, { 'acme/wiki/c.md': 'S2\n' }, (w) => unlinkSync(w.at(F))]);
  ok(s.w.read(F) === null && s.w.read('acme/wiki/b.md') === 'S1\n' && eq(s.r.his, [{ server: SERVER, n: 1 }]) && s.w.read('acme/wiki/c.md') === null && L.readLedger(s.w.read(`.curator/cloud-saves/${ME}.jsonl`)).lines.map((l) => l.n).join() === '1', 'a page of a finished save that HE DELETED: that save keeps its line and is not made again, or the page would come back', [s.r, s.w.read('acme/wiki/b.md')]);
}
{
  const F = 'acme/wiki/concepts/login.md', gone = (w) => unlinkSync(w.at(F)); const lines = (w) => L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '').lines.map((l) => l.n).join();
  let s = await story([{ [F]: 'S1\n' }, { [F]: 'S2\n' }, { [F]: 'S3\n', 'acme/wiki/b.md': 'S3\n' }, { 'acme/wiki/c.md': 'S4\n' }, gone]);
  ok(eq(s.r.his.map((x) => x.n), [1, 2, 3]) && eq(s.r.saves.map((x) => x.n), [4]) && lines(s.w) === '1,2,3' && s.w.read(F) === null, 'the page that THREE finished saves wrote, and he deleted: none of them is made again, or the page would come back', s.r);
  s.w.write(F, 'his new page\n'); const again = await back(s.w);
  ok(eq(again.his.map((x) => x.n), [1, 2, 3]) && !again.saves.length && s.w.read(F) === 'his new page\n', 'and it stays so when he makes a page of that name later', again);
  s = await story([{ [F]: 'S1\n' }, { [F]: 'S2\n' }, gone, { [F]: 'S3\n' }]);
  ok(eq(s.r.his.map((x) => x.n), [1, 2]) && eq(s.r.saves.map((x) => x.n), [3]) && s.w.read(F) === null && eq((await back(s.w)).his.map((x) => x.n), [1, 2]), 'deleted between them: the two before it stay his, also when the save that showed it has gone', s.r);
  const w = world(); w.write('acme/CLAUDE.md', 'x'); w.write(F, 'his\n'); const u = w.open(); await u.keep(SERVER, [row(1, 'x', {}), row(2, 'x', {})]);
  await u.make(SERVER, 1, async () => { await A.writeRecorder.getStore().beforeWrite(w.at(F)); await fsp.unlink(w.at(F)); }); w.line(1); await u.make(SERVER, 2, add(w, { [F]: 'S2\n' })); w.line(2); gone(w); const r = await back(w);
  ok(eq(r.his.map((x) => x.n), [2]) && eq(r.saves.map((x) => x.n), [1]) && w.read(F) === null, 'a save removed his page, the next one wrote it anew, he deleted that: it does not come back from before the saves', r);
}
{
  const fresh = async (then) => { const w = world(); const u = w.open(); await u.keep(SERVER, [row(1, 'start_project', {}), row(2, 'x', {})]); await u.make(SERVER, 1, async () => { await createDomain('acme', 'Acme', 'd', 'generic'); }); w.line(1); await u.make(SERVER, 2, add(w, { 'acme/wiki/concepts/s.md': 'S\n', 'acme/wiki/index.md': '\n| [[s]] | concept | x |\n' })); w.line(2); then(w); return [w, await back(w)]; };
  const [w, r] = await fresh((x) => { x.write('acme/wiki/concepts/mine.md', 'his page\n'); x.write('acme/wiki/index.md', `${x.read('acme/wiki/index.md')}| [[mine]] | concept | his |\n`); });
  ok(w.read('acme/wiki/concepts/mine.md') === 'his page\n' && w.read('acme/CLAUDE.md') !== null && r.stayed.includes('acme/CLAUDE.md') && w.read('acme/wiki/concepts/s.md') === null && w.read('acme/wiki/log.md') !== null, 'a brain the save started, with ONE PAGE OF HIS OWN in it: the brain stays, or his page would lie in a folder nobody shows', [Object.keys(w.all()), r.stayed]);
  ok(/# Wiki Index/.test(w.read('acme/wiki/index.md')) && w.read('acme/wiki/index.md').includes('[[mine]]') && !w.read('acme/wiki/index.md').includes('[[s]]'), 'its index too, without the row of the save', w.read('acme/wiki/index.md'));
  const [e] = await fresh((x) => writeFileSync(x.at('acme/raw/.DS_Store'), 'x'));
  ok(e.read('acme/CLAUDE.md') === null, 'a file only the Finder wrote is no page of his');
  const [c] = await fresh((x) => x.write('acme/CLAUDE.md', `${x.read('acme/CLAUDE.md')}his rule\n`));
  ok(/his rule/.test(c.read('acme/CLAUDE.md')), 'he changed the brain’s own rules: they stay');
}
{
  const w = world(); w.write('acme/CLAUDE.md', 'x'); w.write('acme/wiki/a.md', 'old\n'); const u = w.open(); await u.keep(SERVER, [1, 2, 3].map((n) => row(n, 'x', { n })));
  for (const n of [1, 2, 3]) { await u.make(SERVER, n, add(w, { [n === 1 ? 'acme/wiki/a.md' : `acme/wiki/p${n}.md`]: `S${n}\n` })); w.line(n); }
  w.write('acme/wiki/a.md', 'old\n'); await u.undone(SERVER, 1); w.line(2, { state: 'deleted' });
  const r = await back(w);
  ok(eq(r.saves, [{ server: SERVER, n: 3 }]) && w.read('acme/wiki/p2.md') === 'S2\n' && L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`)).lines.map((l) => `${l.n}${l.state}`).join() === '1made,2made,2deleted' && await code(u.make(SERVER, 1, async () => {})) === 'undone', 'what he undid (Look) or deleted by a press keeps its lines and is not touched', r);
  const o = M.openUnsent({ dir: w.store, base: path.join(w.dir, 'elsewhere'), installId: ME }); mkdirSync(path.join(w.dir, 'elsewhere')); await u.make(SERVER, 3, add(w, { 'acme/wiki/a.md': 'S3\n' }));
  await o.sent(SERVER, new Set()); const q = await o.putBack(); ok(q.saves.length === 0 && (await o.list())[2].begun === false && w.read('acme/wiki/a.md') === 'old\nS3\n', 'another knowledge folder now: nothing of the old one is put back into it', q);
  const copy = readdirSync(path.join(w.store, 'copies'))[0]; writeFileSync(path.join(w.store, 'copies', copy), 'broken'); const z = await back(w);
  ok(w.read('acme/wiki/a.md') === 'old\nS3\n' && z.stayed.includes('acme/wiki/a.md'), 'a copy that is damaged is never put in the place of a page', z);
}

section('§4 ledger, kept lines, GitHub');
{
  const w = world(); w.write('acme/CLAUDE.md', 'x'); w.write('acme/wiki/a.md', 'old\n'); const u = w.open(); await u.keep(SERVER, [1, 2, 3].map((n) => row(n, 'x', { n })));
  for (const n of [1, 2, 3]) { await u.make(SERVER, n, add(w, { [`acme/wiki/p${n}.md`]: `S${n}\n`, 'acme/wiki/a.md': `S${n}\n` })); w.line(n, { kept: 2 }); w.kept(n, 2); }
  w.line(7); w.line(2, { on: OTHER }); w.kept(2, 1, OTHER); w.line(3, { server: 'curator-000000' }); appendFileSync(P.cloudLedgerPath(w.base, ME), '{"cut":\n<<<<<<< x\n');
  const k = await code(u.sent(SERVER, [1])); const c = await u.sent(SERVER, new Set([1, 99]));
  ok(k === 'TypeError' && c === 1 && (await u.list()).map((x) => x.n).join() === '2,3' && w.read('acme/wiki/p1.md') === 'S1\n' && /"n":1,/.test(w.read(`.curator/cloud-saves/${ME}.jsonl`)), 'on GitHub: the record goes, the page and the line stay', [k, c]);
  ok(readdirSync(w.store).filter((x) => x !== 'copies').join() === SERVER, 'nothing else lies about');
  const early = [await code(w.open().putBack()), w.read('acme/wiki/p2.md'), await u.unfinished()]; await u.sent(SERVER, new Set()); await u.make(SERVER, 3, async () => {}); early.push(await code(u.putBack())); await u.sent(SERVER, new Set());
  ok(eq(early, ['ask-github-first', 'S2\n', false, 'ask-github-first']), 'NOT ASKED WHAT GITHUB HAS since the last save was made: refused, or a save that is there already would be deleted there', early);
  let seen = null; const r = await u.putBack({ onLines: async (s) => { seen = [s, /"n":2,/.test(w.read(`.curator/cloud-saves/${ME}.jsonl`)), await u.unfinished()]; } });
  const mine = w.read(`.curator/cloud-saves/${ME}.jsonl`);
  ok(L.readLedger(mine).lines.map((l) => `${l.server.slice(-3)}${l.n}`).join() === '1231,1237,0003' && mine.includes('{"cut":\n<<<<<<< x\n') && L.readKept(w.read(`.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`)).lines.map((l) => l.n).join() === '1,1', 'only the lines of the saves that went back leave this computer’s own files; what cannot be read stays', mine);
  ok(L.readLedger(w.read(`.curator/cloud-saves/${OTHER}.jsonl`)).lines.length === 1 && L.readKept(w.read(`.curator/cloud-saves/kept/b-${ID}.${OTHER}.jsonl`)).lines.length === 1, 'the files of another computer are never touched');
  ok(eq(seen, [[{ server: SERVER, n: 2 }, { server: SERVER, n: 3 }], false, true]) && r.saves.length === 2 && await u.unfinished() === false, 'the caller is told while the records still stand, after the lines (for the list of what can be undone)', seen);
  ok(readdirSync(path.join(w.store, 'copies')).length === 0, 'copies nobody needs are gone');
}

section('§5 stopped at every write');
{
  const F = 'acme/wiki/a.md', J = 'acme/state/claude/x/journal.jsonl', I = 'acme/wiki/index.md';
  const build = async () => {
    const w = world(); w.write('acme/CLAUDE.md', 'x'); w.write(F, 'old\n'); w.write(I, '# I\nhis\n'); const u = w.open(); await u.keep(SERVER, [1, 2].map((n) => row(n, 'x', { n }))); return w;
  };
  const job = (w, n) => async () => {
    if (!(w.read(F) || '').includes(`S${n}`)) await A.writeFileAtomic(w.at(F), `${w.read(F)}S${n}\n`);
    await A.writeFileAtomic(w.at(`acme/wiki/n${n}.md`), `S${n}\n`); if (!w.read(I).includes(`[[n${n}]]`)) await A.writeFileAtomic(w.at(I), `${w.read(I)}| [[n${n}]] |\n`);
    await fsp.mkdir(path.dirname(w.at(J)), { recursive: true }); if (!(w.read(J) || '').includes(`{"n":${n}}`)) { await A.beforeAppend(w.at(J), `{"n":${n}}\n`); await fsp.appendFile(w.at(J), `{"n":${n}}\n`); }
  };
  const wrong = []; let stops = 0;
  for (const edit of [false, true]) for (let k = 1; k < 80; k++) {
    const w = await build(); const u = w.open(); await u.make(SERVER, 1, job(w, 1)); w.line(1);
    const was = await stopped(k, () => u.make(SERVER, 2, job(w, 2))); if (!was) break; stops++;
    if (edit) { w.write(F, `${w.read(F)}his\n`); w.write(I, `${w.read(I)}his too\n`); }
    const v = w.open(); const x = await code(v.make(SERVER, 2, job(w, 2))); w.line(2);
    const f = w.read(F); if (x !== 'ok' || f.split('S2').length !== 2 || w.read(`acme/wiki/n2.md`) !== 'S2\n' || w.read(J) !== '{"n":1}\n{"n":2}\n') wrong.push(['make', k, edit, x, f, w.read(J)]);
    await back(w); const g = w.read(F), i = w.read(I);
    const left = w.all(/^(\.curator\/|acme\/(CLAUDE\.md|wiki\/(a|index)\.md)$)/);
    if (edit ? (!g.includes('his\n') || !i.includes('his too\n') || i.includes('[[')) : (g !== 'old\n' || i !== '# I\nhis\n')) wrong.push(['back', k, edit, g, i]);
    if (Object.keys(left).length) wrong.push(['left', k, edit, left]);
  }
  ok(wrong.length === 0 && stops > 30, `${stops} stops while a save is made: made again once, and put back; AN EDIT OF HIS BETWEEN THE STOP AND THE SECOND TRY STAYS`, wrong.slice(0, 2));
}
{
  const build = async (own) => {
    const w = world(); await createDomain('home', 'Home', 'd', 'generic'); w.write('home/wiki/a.md', 'old\n'); const u = w.open(); await u.keep(SERVER, [1, 2, 3].map((n) => row(n, 'x', { n })));
    await u.make(SERVER, 1, async () => { await createDomain('acme', 'Acme', 'd', 'generic'); }); await u.make(SERVER, 2, add(w, { 'home/wiki/a.md': 'S2\n', 'home/wiki/index.md': '\n| [[a]] |\n', 'acme/wiki/concepts/s.md': 'S2\n' })); w.write('home/wiki/index.md', `${w.read('home/wiki/index.md')}his\n`); await u.make(SERVER, 3, add(w, { 'home/wiki/a.md': 'S3\n', 'home/wiki/new.md': 'S3\n', 'home/wiki/index.md': '| [[new]] |\n' }));
    for (const n of [1, 2, 3]) { w.line(n, { kept: 1 }); w.kept(n, 1); } if (own) w.write('acme/wiki/concepts/mine.md', 'his\n'); return w;
  };
  const wrong = []; let stops = 0;
  for (const own of [false, true]) {
    const p = await build(own); const pr = await back(p); const want = p.all(/^$/), wantDirs = p.dirs(); ok(pr.saves.length === 3 && p.read('home/wiki/a.md') === 'old\n' && (own ? p.read('acme/CLAUDE.md') !== null : p.read('acme/CLAUDE.md') === null), own ? 'the story with a page of his own' : 'the story, without a stop', pr);
    for (let k = 1; k < 120; k++) {
      const w = await build(own); C.__setDomainsDirOverride(w.base); let told = 0; const was = await stopped(k, () => back(w, { onLines: async () => { await fsp.writeFile(path.join(w.dir, 'told'), 'x'); told++; } })); if (!was) break; stops++;
      const v = w.open(); const half = await v.unfinished(); const m = half ? await code(v.make(SERVER, 3, async () => {})) : null; const s = half ? await code(v.sent(SERVER, new Set([1]))) : null;
      if (half && (m !== 'put-back-unfinished' || s !== 'put-back-unfinished')) wrong.push(['guard', k, m, s]);
      if (!half) await v.sent(SERVER, new Set());
      await v.putBack({ onLines: async () => { told++; } }); const d = diff(want, w.all(/^$/));
      if (d.length || !eq(w.dirs(), wantDirs) || (await v.list()).some((x) => x.begun) || await v.unfinished() || !told) wrong.push([own, k, d, w.dirs().filter((x) => !wantDirs.includes(x)), told]);
    }
  }
  ok(wrong.length === 0 && stops > 40, `${stops} stops while they are put back: until it is finished nothing is made and nothing is forgotten; the next try ends exactly as without a stop`, wrong.slice(0, 3));
}
{
  const F = ['acme/wiki/a.md', 'acme/wiki/b.md', 'acme/wiki/c.md']; const build = async () => { const w = world(); w.write('acme/CLAUDE.md', 'x'); const u = w.open(); await u.keep(SERVER, [row(1, 'x', {})]); await u.make(SERVER, 1, add(w, Object.fromEntries(F.map((f) => [f, 'S\n'])))); w.line(1); await u.sent(SERVER, new Set()); return w; };
  const wrong = []; let stops = 0, moved = 0, copied = 0;
  for (let k = 1; k < 40; k++) {
    const w = await build(); const u = w.open(); await u.sent(SERVER, new Set()); if (!(await stopped(k, () => u.putBack()))) break; stops++;
    const left = F.filter((f) => w.read(f) !== null); for (const f of left) w.write(f, `${w.read(f)}his\n`);
    const half = await w.open().unfinished(); if (half) await stopped(3, () => w.open().putBack()); await back(w);
    if (left.some((f) => w.read(f) !== 'S\nhis\n')) wrong.push([k, left, left.map((f) => w.read(f))]);
  }
  ok(!wrong.length && stops > 5, `${stops} stops while it is put back, and HE WRITES before the second start: his page stays (the plan is older than his words)`, wrong);
  wrong.length = 0;
  for (let k = 1; k < 40; k++) for (const how of ['renamed', 'on another disk', 'same place, new number']) {
    const w = await build(); const u = w.open(); await u.sent(SERVER, new Set()); if (!(await stopped(k, () => u.putBack()))) break;
    const half = await w.open().unfinished(), hadLine = /"n":1,/.test(w.read(`.curator/cloud-saves/${ME}.jsonl`) || ''); let to = path.join(w.dir, 'renamed');
    if (how === 'renamed') renameSync(w.base, to); else { cpSync(w.base, to, { recursive: true }); rmSync(w.base, { recursive: true }); if (how.startsWith('same')) { renameSync(to, w.base); to = w.base; } }
    w.base = to; const v = w.open(); const now = await v.unfinished(); if (!half) continue; if (how === 'renamed') moved++; else copied++;
    const r = await back(w); const clean = F.every((f) => w.read(f) === null) && !/"n":1,/.test(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '') && !(await v.unfinished()) && !readdirSync(w.store).some((x) => x.startsWith('put-back'));
    if (how === 'renamed' || hadLine ? !now || !clean : !r.elsewhere.length) wrong.push([how, k, now, clean, r]);
  }
  ok(!wrong.length && moved > 5 && copied > 5, `stopped, then the KNOWLEDGE FOLDER HAS ANOTHER PATH (renamed ${moved} times, ${copied} times on a disk that gives other numbers, half of them at the same path): found again and finished, or said`, wrong.slice(0, 2));
  {
    const w = await build(); const u = w.open(); await u.sent(SERVER, new Set()); await stopped(5, () => u.putBack()); const copy = path.join(w.dir, 'copy'); cpSync(w.base, copy, { recursive: true });
    const o = M.openUnsent({ dir: w.store, base: copy, installId: ME }); const beside = await o.unfinished(); rmSync(w.base, { recursive: true }); w.base = copy; let all = beside === false, n = 0;
    for (let k = 1; k < 40 && await w.open().unfinished(); k++) { await stopped(k, () => w.open().putBack()); n++; }
    all = all && F.every((f) => w.read(f) === null) && !readdirSync(w.store).some((x) => x.startsWith('put-back'));
    ok(all && n > 3, `a copy beside the old folder is another one; when the old one is gone it is this one, also when it is stopped ${n} times more, after the lines too`, [beside, n]);
  }
  const w = await build(); const u = w.open(); await u.sent(SERVER, new Set()); await stopped(5, () => u.putBack()); const other = path.join(w.dir, 'other'); mkdirSync(other); const o = M.openUnsent({ dir: w.store, base: other, installId: ME }); const r = await o.putBack();
  ok(await o.unfinished() === false && eq(r.elsewhere, [realpathSync(w.base)]) && !readdirSync(other).length && await w.open().unfinished(), 'another folder beside the old one: nothing is done to it, and the old one is named', r);
  for (const k of [0, 5]) {   // finished, or stopped while it is put back; then renamed, and a new folder at the old place
    const m = await build(); const u = m.open(); await u.sent(SERVER, new Set()); if (k) await stopped(k, () => u.putBack()); const place = m.base, old = path.join(m.dir, 'old'); renameSync(place, old);
    mkdirSync(place); for (const f of F) m.write(f, 'S\n'); const r1 = await back(m), kept = F.every((f) => m.read(f) === 'S\n'); m.base = old; const r2 = await back(m);
    ok(kept && !r1.saves.length && r1.elsewhere.length === (k ? 1 : 0) && r2.saves.length === 1 && F.every((f) => m.read(f) === null) && !(await m.open().unfinished()), `the folder was renamed${k ? ' after a stop' : ''} and A NEW ONE STANDS AT ITS OLD PLACE: the new one is not touched, the renamed one is put back`, [kept, r1, r2]);
  }
  {
    const m = await build(); const clock = Date.now; unlinkSync(m.at(F[0])); const lib = pathToFileURL(path.resolve('src/brain/cloud-unsent.js')).href; let r;
    try { Date.now = () => clock() - 9e6; const again = await import(`${lib}?another-start`); const v = again.openUnsent({ dir: m.store, base: m.base, installId: ME }); await v.keep(SERVER, [row(2, 'x', {})]); await v.make(SERVER, 2, add(m, { [F[0]]: 'S2\n' })); m.line(2); r = await back(m); } finally { Date.now = clock; }
    ok(eq(r.his.map((x) => x.n), [1]) && eq(r.saves.map((x) => x.n), [2]), 'the clock was put back between two starts of the app: still the save whose page he deleted is his, not the later one', r);
  }
  {
    const wrong = []; for (const [k, v] of [['items', [null]], ['items', [{ path: '../escaped.txt', from: sha256('x'), to: null, whole: true }]], ['brains', ['..']], ['saves', [{ server: '../x', n: 1 }]]]) {
      const m = await build(); writeFileSync(path.join(m.dir, 'escaped.txt'), 'x'); const u = m.open(); await u.sent(SERVER, new Set()); await stopped(5, () => u.putBack()); const mark = path.join(m.store, readdirSync(m.store).find((x) => x.startsWith('put-back'))); writeFileSync(mark, JSON.stringify({ ...JSON.parse(readFileSync(mark, 'utf8')), [k]: v }));
      const c = await code(back(m)); if (c !== 'unsent-damaged' || !existsSync(path.join(m.dir, 'escaped.txt'))) wrong.push([k, v, c]);
    }
    ok(!wrong.length, 'a damaged mark is said, and none leads out of the knowledge folder', wrong);
  }
  {
    // The mark lost, and the caller can say what GitHub has: one save is there, one he took back, two were being put back when it stopped.
    const w = world(), u = w.open(); await u.keep(SERVER, [1, 2, 3, 4].map((n) => row(n, 'x', { n }))); for (const n of [1, 2, 3, 4]) { await u.make(SERVER, n, add(w, { [`acme/wiki/p${n}.md`]: `S${n}\n` })); w.line(n, { files: [`acme/wiki/p${n}.md`] }); }
    await u.undone(SERVER, 2); unlinkSync(w.at('acme/wiki/p3.md')); const mark = path.join(w.store, `put-back.${readdirSync(path.join(w.store, SERVER, '0000000003')).find((x) => x.endsWith('.files.jsonl')).slice(0, 12)}.json`); writeFileSync(mark, '{"cut');
    const asked = [], r = await w.open().putBack({ isSent: async (e) => { asked.push(e.n); return e.n === 1; } }), lines = L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '').lines.map((l) => l.n), names = readdirSync(w.store);
    ok(eq(r.saves.map((x) => x.n), [3, 4]) && eq(lines, [1, 2]) && w.read('acme/wiki/p1.md') === 'S1\n' && w.read('acme/wiki/p2.md') === 'S2\n' && w.read('acme/wiki/p4.md') === null && !asked.includes(2) && names.some((x) => x.startsWith('.damaged-put-back.')) && !names.some((x) => /^(put-back|open-group)\./.test(x)), 'A LOST MARK: what GitHub has and what he took back stay with their lines; the rest counts as not made, also the one whose page was gone already', [r, lines, asked, names]);
  }
  writeFileSync(path.join(w.store, SERVER, 'desktop.ini'), 'x'); mkdirSync(path.join(w.store, 'System Volume')); await back(w); const list = await code(w.open().list()); cpSync(path.join(w.store, SERVER, '0000000001'), path.join(w.store, SERVER, '0000000001 (copy)'), { recursive: true });
  ok(list === 'ok' && F.every((f) => w.read(f) === null) && await code(w.open().list()) === 'unsent-damaged', 'a file of the system among the saves stops nothing; a save under another name is said');
  if (process.platform !== 'win32') {
    const l = await build(); unlinkSync(l.at(F[0])); symlinkSync(l.at(F[1]), l.at(F[0])); const q = await back(l);
    ok(q.stayed.includes(F[0]) && !q.back.includes(F[0]) && lstatSync(l.at(F[0])).isSymbolicLink(), 'a link where the page was: it stays, and the answer says only that', q);
  }
}
{
  const w = world(); w.write('acme/CLAUDE.md', 'x'); w.write('acme/wiki/a.md', 'old\n'); const u = w.open(); await u.keep(SERVER, [row(1, 'x', {})]); await u.make(SERVER, 1, add(w, { 'acme/wiki/a.md': 'S\n' }));
  const f = readdirSync(w.store, { recursive: true }).map(String).find((x) => x.endsWith('files.jsonl')); const text = readFileSync(path.join(w.store, f), 'utf8');
  writeFileSync(path.join(w.store, f), text.slice(0, -10)); await back(w);
  ok(w.read('acme/wiki/a.md') === 'old\nS\n', 'the last line of the record is cut (power went off): it is not known who wrote this page, so it stays');
  await u.make(SERVER, 1, add(w, { 'acme/wiki/b.md': 'S\n', 'acme/wiki/c.md': 'S\n' })); const h = path.join(w.store, readdirSync(w.store, { recursive: true }).map(String).find((x) => x.endsWith('files.jsonl'))); { const l = readFileSync(h, 'utf8').split('\n'); const i = l.findIndex((x) => /b\.md/.test(x) && /"will"/.test(x)); if (i < 0) l[1] = `x${l[1]}`; else l[i] = `x${l[i]}`; writeFileSync(h, l.join('\n')); }
  ok(await code(back(w)) === 'unsent-damaged' && w.read('acme/wiki/b.md') === 'S\n' && w.read('acme/wiki/c.md') === 'S\n', 'a damaged line in the middle: nothing at all is put back, no other page either');
}

section('§6 by chance, and time');
{
  let seed = 9; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  // The process's own CPU time, not the clock: other work on the computer, and a slow disk, say nothing about this file.
  const t = process.cpuUsage(); let wrong = null, went = 0, kept = 0;
  for (let round = 0; round < 7 && !wrong; round++) {
    const w = world(); w.write('acme/CLAUDE.md', 'x'); const files = ['acme/wiki/a.md', 'acme/wiki/b.md', 'acme/state/log.txt']; const model = new Map(files.map((f) => [f, [['he', null]]])); const u = w.open(); let n = 0; let gone = new Set();
    for (let i = 0; i < 12; i++) {
      const f = files[rnd(3)]; const h = model.get(f); const now = h.at(-1)[1];
      if (rnd(6) < 3) {
        n++; await u.keep(SERVER, [row(n, 'x', { n })]); const two = [...new Set([f, files[rnd(3)]])]; const texts = {};
        for (const g of two) { texts[g] = `S${n}\n`; const m = model.get(g); m.push(['save', (m.at(-1)[1] || '') + `S${n}\n`]); }
        await u.make(SERVER, n, add(w, texts)); if (rnd(3)) w.line(n); else gone.add(n);
      } else { const text = `${now || ''}H${i}\n`; w.write(f, text); h.push(['he', text]); }
    }
    await back(w);
    for (const f of files) { const want = model.get(f).findLast(([who]) => who === 'he')[1]; const last = model.get(f).at(-1)[0]; if (last === 'he') kept++; else went++; if (w.read(f) !== want) { wrong = { round, f, want, got: w.read(f), model: model.get(f) }; break; } }
  }
  ok(!wrong && went > 10 && kept > 5, `7 stories, ${went} files put back, ${kept} left as he had them: every file is exactly what HE left last`, wrong);
  const own = process.cpuUsage(t); const ms = Math.round((own.user + own.system) / 1000);
  ok(ms < 2500, 'the stories in less than two and a half seconds of its own CPU time', ms);
}
{
  const w = world(); w.write('acme/CLAUDE.md', 'x'); let idx = '# I\n'; for (let i = 0; i < 1500; i++) idx += `| [[page-${i}]] | concept | some words about page ${i} |\n`; w.write('acme/wiki/index.md', idx); const u = w.open(); const t = Date.now(); const N = 60;
  await u.keep(SERVER, Array.from({ length: N }, (_, i) => row(i + 1, 'x', { t: 'y'.repeat(4000), i })));
  for (let i = 1; i <= N; i++) { await u.make(SERVER, i, add(w, { [`acme/wiki/c${i}.md`]: 'S\n', 'acme/wiki/index.md': `| [[c${i}]] |\n` })); w.line(i); }
  const made = Date.now() - t; const b = Date.now(); const r = await back(w); const took = Date.now() - b;
  ok(r.saves.length === N && w.read('acme/wiki/index.md') === idx && made / N < 100 && took < 3000, `${N} saves beside an index of ${Math.round(idx.length / 1024)} KB: ${Math.round(made / N)} ms each, put back in ${took} ms`, [made / N, took]);
}
done();

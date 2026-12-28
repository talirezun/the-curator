#!/usr/bin/env node
/**
 * test-cloud-group.js: the saves of a press are forced to the disk once per group of 25, and nothing is lost by it.
 *
 *   §1  KILLED before any write of a press in three groups: every save made once, the folder as if it had never stopped
 *   §2  THE POWER GOES at any moment: any part of what was not forced is lost, or torn. Nothing stops the next press, no word
 *       of his is gone, every save is made, and the server never lets a text go that stands nowhere
 *   §3  he writes between two saves of a group; a text that is lost before anything was made of it; one that waited
 *   §4  the numbers that must not grow again, and the app answers meanwhile
 *
 * The real record, gate, writers and ledger, in a temporary folder. The disk of §2 is a model: below the app's own calls it is
 * noted what was forced (a file, and its name by its folder), and the cut takes from all the rest by chance. A number (SEED)
 * makes the same cut again. Offline, invented data. STOPS=all tries every write and hundreds of cuts (an hour; AFTER, FROM and CUTS choose a part).
 */
import fsp from 'node:fs/promises';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

/** `ops`: which write the program dies at (stopAt). `disk`: the model, see §2. `counts`: what a press asks of the disk. */
let stopAt = 0, ops = 0, dead = false, disk = null, counts = null;
const real = { ...fsp };
const isWithin = (p, dir) => p === dir || p.startsWith(dir + path.sep);
for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir', 'readFile', 'readdir', 'stat', 'lstat', 'realpath']) {
  fsp[k] = async (...a) => {
    if (counts) { const c = ['readFile', 'readdir'].includes(k) ? 'reads' : ['stat', 'lstat', 'realpath'].includes(k) ? 'stats' : null; if (c) counts[c]++; }
    if (['readFile', 'readdir', 'stat', 'lstat', 'realpath'].includes(k)) return real[k](...a);
    const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 'r+' || a[1] === 0);
    if (dead || (!reads && stopAt && ++ops === stopAt)) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); }
    disk?.before(k, a);
    const r = await real[k](...a);
    disk?.after(k, a);
    if (k !== 'open') return r;
    const file = String(a[0]), sync = r.sync.bind(r), write = r.writeFile.bind(r);
    r.writeFile = async (...x) => { if (dead || (stopAt && ++ops === stopAt)) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); } return write(...x); };
    r.sync = async () => { if (dead || (stopAt && ++ops === stopAt)) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); } if (counts) { counts.forced++; const p = file.replace(/\\/g, '/'); if (/health-undo/.test(p)) counts.health++; } await sync(); disk?.forced(file); };
    return r;
  };
}
syncBuiltinESMExports();

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 1500)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 900)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 900)); done(); });
console.error = console.warn = () => {};
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-group-'))); for (const d of ['user', 'logs']) mkdirSync(path.join(T, d));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'), CURATOR_NO_OPEN: '1' });
const C = await import('../src/brain/config.js'); const CC = await import('../src/brain/cloud-config.js'); const P = await import('../src/brain/paths.js');
const W = await import('../src/brain/working-state.js'); const L = await import('../src/brain/cloud-ledger.js');
const { openUnsent } = await import('../src/brain/cloud-unsent.js'); const { makeAll } = await import('../src/brain/cloud-fold.js'); const { makeSave } = await import('../src/brain/cloud-make.js'); const { folderNow } = await import('../src/brain/cloud-home-gate.js'); const { renameDomain } = await import('../src/brain/files.js'); const { writeFileAtomic } = await import('../src/brain/atomic-write.js');
const { listHealthChanges, undoHealthChange, domainUndoDir } = await import('../src/brain/health-undo.js');
const { compileForApp, summaryFileOf } = await import('../mcp/tools/compile.js'); const { createStorageAdapter } = await import('../mcp/storage/local.js');

const SERVER = 'curator-abc123', ME = W.installId(), ID = 'deadbeef', T0 = Date.parse('2026-12-20T10:00:00Z'), NOW = Date.parse('2026-12-24T10:00:00Z');
const ALL = process.env.STOPS === 'all'; const sha256 = (b) => createHash('sha256').update(b).digest('hex'); const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const START = ['start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }];
const PAGE = (word, page) => ['compile_to_wiki', { domain: 'acme', title: `Title ${word}`, summary_content: `Summary ${word}.`, additional_pages: [{ path: page, content: `# ${page}\n\n## Part ${word}\n\n- Words ${word} of the kiln.` }] }];
const NOTE = (word, scope = 'claude') => ['save_working_state', { domain: 'acme', project: 'acme', scope, headline: `head ${word}`, now_state: `State ${word} here.` }, { scope }];
const PLAN = (word) => ['save_project_brief', { domain: 'acme', text: `# Plan ${word}\n`, base_saved_at: 'x' }];
/** The word by which the text of save `n` is found again. */
const wordOf = (n) => `w${n}w`;
/** Pages of their own, one page many saves write in, and notes of two conversations. */
const some = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => { const n = from + i; return n % 5 === 0 ? PLAN(wordOf(n)) : n % 3 === 1 ? NOTE(wordOf(n), n % 2 ? 'claude' : 'chatgpt') : PAGE(wordOf(n), n % 3 ? 'concepts/shared.md' : `concepts/own-${n}.md`); });

let worlds = 0;
const listed = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))) : []);
async function world(...saves) {
  if (worlds) rmSync(path.join(T, `w${worlds}`), { recursive: true, force: true });
  const base = path.join(T, `w${++worlds}`); mkdirSync(base); C.__setDomainsDirOverride(base); process.env.CURATOR_TEST_DOMAINS_DIR = base; C.setKeepHandoffs(true);
  for (const d of [P.getCloudUnsentDir(), domainUndoDir('acme')]) rmSync(d, { recursive: true, force: true });
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: [] }, { domainsDir: base });
  const w = {
    base, n: 0, server: new Map(), at: (p) => path.join(base, ...p.split('/')), write(p, t) { mkdirSync(path.dirname(w.at(p)), { recursive: true }); writeFileSync(w.at(p), t); },
    read: (p) => (existsSync(w.at(p)) ? readFileSync(w.at(p), 'utf8') : null),
    booted: undefined, unsent: (o) => openUnsent({ dir: P.getCloudUnsentDir(), base, installId: ME, bootedAt: w.booted, whereIs: (id) => folderNow(id), ...o }),
    async add(...list) { for (const [tool, args, o = {}] of list) { const n = ++w.n, body = JSON.stringify(args); w.server.set(n, { n, at: new Date(T0 + n * 60000).toISOString(), app: 'claude', tool, brain: ID, project: 'acme', scope: null, body, sha: sha256(`${tool}\n${o.brain ?? ID}\n${body}`), ...o }); } await w.unsent().keep(SERVER, [...w.server.values()].filter((s) => !w.sent.has(s.n))); return w; },
    sent: new Set(), onMain: new Set(),   // `onMain`: its line is there, and it only waits
    /** GitHub has all that was made until now. */
    async send() { for (const l of w.lines()) w.sent.add(l.n); await w.unsent().sent(SERVER, w.sent); },
    press: (o = {}) => makeAll({ server: SERVER, by: ME, unsent: w.unsent(), writePages: (a, x) => compileForApp(a, createStorageAdapter({ domainsPath: base }), x), summaryFileOf, now: () => NOW, inGroup: 3, ...o }),
    /** The next press, as cloud-backup.js begins it; then the server is asked for what is not here. */
    async next(o = {}) {
      for (const f of listed(base)) if (f.endsWith('.write-lock')) rmSync(f, { force: true, recursive: true });
      const u = w.unsent(); if (await u.unfinished()) await u.putBack(); await u.tidy({ isProven: (s, n) => w.sent.has(n) || w.onMain.has(n), isAll: true }); await u.sent(SERVER, w.sent);
      const isHalf = (await u.list()).some((e) => e.begun && !w.lines().some((l) => l.n === e.n));
      if (await u.isOpen() || isHalf) await u.putBack();
      await u.keep(SERVER, [...w.server.values()].filter((s) => !w.sent.has(s.n)));
      const r = await w.press({ unsent: u, ...o }); if (!r.stopped && !r.more) r.beside = await u.settleBeside(); return r;
    },
    lines: () => L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '').lines, states: () => w.lines().map((l) => `${l.n}${l.state}`).join(),
    all: () => listed(base).map((f) => path.relative(base, f).split(path.sep).join('/')).filter((f) => !f.split('/').some((p) => p.startsWith('.')) && statSync(w.at(f)).isFile()).sort(),
    tree: () => Object.fromEntries(w.all().map((f) => [f, w.read(f)])),
    kept: () => { const dir = w.at('.curator/cloud-saves/kept'); return (existsSync(dir) ? readdirSync(dir) : []).map((f) => readFileSync(path.join(dir, f), 'utf8')).join(''); },
    through(settled = 0) { const on = listed(base).map((f) => path.relative(base, f).split(path.sep).join('/')); const texts = (re) => on.filter((f) => re.test(f)).map((f) => w.read(f)); return L.throughOf({ ledgers: texts(/^\.curator\/cloud-saves\/[^/]+\.jsonl$/), kept: texts(/^\.curator\/cloud-saves\/kept\/[^/]+\.jsonl$/), onGitHub: on, notSent: [], settled }, SERVER); },
  };
  return w.add(...saves);
}
const Real = Date;
/** `fn` on the day before. */
async function yesterday(fn) { globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() - 864e5); } static now() { return Real.now() - 864e5; } }; try { return await fn(); } finally { globalThis.Date = Real; } }
/** `run` with the program killed at write `k` → was it. */
async function killed(k, run) { stopAt = k; ops = 0; dead = false; try { await run(); } catch { /* the program is gone */ } const was = dead; stopAt = 0; dead = false; return was; }
/** A brain with a page of his own in it, GitHub has it; then ten saves in groups of three. */
const HIS = '# Shared\n\nHis own words stand here.\n';
async function build() { const w = await world(START, PAGE('w2w', 'concepts/before.md')); await w.press(); w.write('acme/wiki/concepts/shared.md', HIS); await w.send(); return w.add(...some(3, 12)); }
/** No text twice, and none missing: how often the word of each save stands in the pages and in the notes. */
const missing = (w) => { const text = JSON.stringify(w.tree()) + w.kept(); return [...w.server.keys()].filter((n) => n > 1 && !text.includes(wordOf(n))); };

section('§1 killed before any write');
if (!process.env.SEED) {
  const whole = await build(); const r = await whole.press(), want = whole.tree(), groupFile = () => readdirSync(P.getCloudUnsentDir()).some((f) => f.startsWith('open-group.'));
  ok(r.stopped === null && r.made.length === 10 && !missing(whole).length && whole.through() === 12 && !groupFile(), 'ten saves in groups of three: all made, no group left open', [r, missing(whole), whole.through()]);
  const wrong = [], open = new Set(); let stops = 0;
  for (let k = 1; ; k += ALL ? 1 : 17) {
    const w = await build(); if (!await killed(k, () => w.press())) break; stops++;
    if (groupFile()) open.add(w.lines().length);
    const x = await w.next().catch((err) => ({ stopped: { why: err.code, m: err.message } }));
    if (x.stopped || w.through() !== 12 || !eq(w.tree(), want) || !w.lines().every((l) => l.state === 'made') || groupFile() || await w.unsent().unfinished()) wrong.push([k, x.stopped, w.through(), w.states(), Object.keys({ ...w.tree(), ...want }).filter((f) => w.tree()[f] !== want[f])]);
  }
  ok(!wrong.length && stops > 25 && open.size > 5, `killed before ${stops} of its writes, in every group: made once, the folder file by file as if it had never stopped`, [stops, [...open], wrong.length, wrong.slice(0, 4)]);
}

/**
 * What the disk has, of the records and of this computer's ledger and kept files. For each path: `now` can be read by the app;
 * `forced`: the bytes of this very file that were forced, or null; `name`: null when its name was forced, else { old }: what
 * stands under that name when the power goes, null for nothing. A folder: only its name.
 */
function model(roots) {
  const files = new Map(), gone = new Map(), pages = new Map(); const mine = (p) => roots.some((r) => isWithin(p, r));
  const bytes = (p) => { try { return readFileSync(p); } catch { return null; } };
  for (const r of roots) for (const p of listed(r)) files.set(p, statSync(p).isDirectory() ? { dir: true, name: null } : { forced: bytes(p), name: null });
  const durable = (p) => { const f = files.get(p); return !f || f.dir ? null : f.name ? f.name.old : f.forced; };
  let old = null;
  /** A page (whatever lies outside the roots): are its bytes forced, and its name? `last`: { text } once both were, that stands there after a cut at the least. */
  const page = (p) => { if (!pages.has(p)) pages.set(p, { data: false, name: false, last: null }); return pages.get(p); };
  const onPage = (k, p, to, a) => {
    if (k === 'mkdir') { if (!pages.has(to)) Object.assign(page(to), { data: true }); }
    else if (k === 'open' && a[1] !== 'r' && a[1] !== undefined) page(p).data = false;
    else if (k === 'writeFile' || k === 'appendFile') page(p).data = false;
    else if (k === 'rename' || k === 'link') { Object.assign(page(to), { data: !!pages.get(p)?.data, name: false }); if (k === 'rename') pages.delete(p); }
    else if (['unlink', 'rm', 'rmdir'].includes(k)) Object.assign(page(to), { data: true, name: false });
  };
  return {
    files, gone, pages,
    before(k, a) {
      const to = path.resolve(String(k === 'rename' ? a[1] : a[0])); old = null;
      if (!mine(to)) return;
      if (['rename', 'unlink', 'rm'].includes(k)) old = durable(to) ?? gone.get(to) ?? null;
    },
    after(k, a) {
      const p = path.resolve(String(a[0])), to = path.resolve(String(k === 'rename' ? a[1] : a[0]));
      if (!mine(to)) { onPage(k, p, to, a); return; }
      if (k === 'mkdir') { for (let d = to; mine(d) && !files.has(d); d = path.dirname(d)) files.set(d, { dir: true, name: { old: null } }); }
      if (k === 'open' && a[1] !== 'r' && a[1] !== undefined && !files.has(p)) { files.set(p, { forced: null, name: { old: gone.get(p) ?? null } }); gone.delete(p); }
      if (k === 'rename') {
        for (const [q, f] of [...files]) if (isWithin(q, p)) { files.delete(q); files.set(to + q.slice(p.length), q === p ? { ...f, name: { old } } : f); }
        gone.delete(to);
      }
      if (k === 'unlink' || k === 'rm') for (const q of [...files.keys()]) if (isWithin(q, p) && !existsSync(q)) { if (q === p && old) gone.set(q, old); files.delete(q); }
    },
    forced(p) {
      p = path.resolve(p); const f = files.get(p); if (!mine(p)) {
        if (pages.has(p) && !(existsSync(p) && statSync(p).isDirectory())) pages.get(p).data = true;
        for (const [q, x] of pages) if (path.dirname(q) === p) { x.name = true; if (x.data) x.last = { text: existsSync(q) && statSync(q).isFile() ? bytes(q) : null }; }
      }
      if (f && !f.dir) { f.forced = bytes(p); return; }
      for (const [q, x] of files) if (path.dirname(q) === p) x.name = null;
      for (const q of [...gone.keys()]) if (path.dirname(q) === p) gone.delete(q);
    },
    /** The power is gone. `rnd()` from 0 to 1 says for each thing that was not forced what became of it. → what was lost */
    cut(rnd) {
      const lost = [];
      for (const [p, f] of [...files].sort()) {
        if (!existsSync(p)) continue;
        if (f.dir) { if (f.name && rnd() < 0.3) { rmSync(p, { recursive: true, force: true }); lost.push(`folder ${path.basename(p)}`); } continue; }
        if (f.name && rnd() < 0.4) { if (f.name.old) writeFileSync(p, f.name.old); else rmSync(p, { force: true }); lost.push(`name ${path.basename(p)}`); continue; }
        const now = bytes(p), has = f.forced; if (has && now.equals(has)) continue;
        const from = has && now.subarray(0, has.length).equals(has) ? has.length : 0, x = rnd();
        if (x < 0.25) continue;
        const at = from + Math.floor(rnd() * (now.length - from));   // cut off, or its end filled with nothing, as some disks leave it
        writeFileSync(p, x < 0.6 ? now.subarray(0, at) : Buffer.concat([now.subarray(0, at), Buffer.alloc(now.length - at)])); lost.push(`end ${path.basename(p)}`);
      }
      for (const [p, b] of gone) if (rnd() < 0.5 && existsSync(path.dirname(p))) { writeFileSync(p, b); lost.push(`again ${path.basename(p)}`); }
      return lost;
    },
  };
}
const chance = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

section('§2 the power goes');
/** Pages are never forced by the app: each is as written, as it was before, or, when it is new, not there. `his`: file → what he wrote. */
function cutPages(w, before, his, rnd, { pages }) {
  const lost = [];
  for (const f of w.all()) {
    if (w.read(f) === before[f] || rnd() < 0.6) continue;
    const at = path.resolve(w.at(f)), x = pages.get(at), isNamed = (p) => p === path.resolve(w.base) || (pages.get(p)?.name !== false && isNamed(path.dirname(p)));
    if (x?.data && isNamed(at)) continue;   // forced: the file, its name, and those of the folders above it
    lost.push(`page ${f}`); const was = his[f] ?? (x?.last && isNamed(path.dirname(at)) ? x.last.text?.toString('utf8') : before[f]); if (was === undefined) rmSync(w.at(f)); else w.write(f, was);
  }
  return lost;
}
const cloudUndo = async () => (await listHealthChanges('acme')).find((c) => c.kind?.startsWith('cloud ') && c.status !== 'undone' && !c.undone);
/** The first saves of a brain that is not there yet, among them. */
const buildNew = async () => (await world(START)).add(...some(2, 9));
const isPlain = (f) => !/\.kept-/.test(f), wordsIn = (t) => { const c = {}; for (const [x] of t.matchAll(/w\d+w/g)) c[x] = (c[x] || 0) + 1; return c; };
/** Only the day in it moves with the clock of the computer. */
const same = (t) => Object.fromEntries(Object.entries(t).filter(([f]) => isPlain(f) && !f.endsWith('.json')));
for (const [what, make_] of [['a brain that is there', build], ['a new brain', buildNew]].slice(Number(process.env.FROM || 0))) {
  const whole = await make_(), last = whole.n; let writes = 0; stopAt = 1e9; ops = 0; await whole.press(); writes = ops; stopAt = 0; const want = same(whole.tree());
  const u0 = await cloudUndo(), un = u0 && await undoHealthChange('acme', u0.id), undone = same(whole.tree());
  ok(un?.status === 'undone' && !eq(undone, want), `${what}: the undisturbed press, and its Undo`, [u0, un]);
  const only = Number(process.env.SEED || 0), HOW = Number(process.env.CUTS || (ALL ? 700 : 12));
  for (const after of (process.env.AFTER || 'nothing,edits,deletes,edits between,renames,cut again').split(',')) {
    const wrong = [], lostKinds = new Set(); let openCuts = 0, beside = 0, stayed = 0, again = 0;
    for (let seed = only || 1; seed <= (only || HOW); seed++) {
      const rnd = chance(seed * 31 + after.length), w = await make_(), before = w.tree(), edits = {}, editAt = 3 + Math.floor(rnd() * (last - 3)); let said = null;
      const make = after !== 'edits between' ? makeSave : async (s, ...a) => { const x = await makeSave(s, ...a), f = 'acme/wiki/concepts/shared.md'; if (s.n === editAt && !dead && w.read(f) !== null) { said = 'He added this between.'; edits[f] = `${w.read(f)}\n${said}\n`; w.write(f, edits[f]); } return x; };
      disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]);
      await killed(1 + Math.floor(rnd() * writes), () => w.press({ make, unsent: w.unsent({ bootedAt: Date.now() - 9e8 }) })); const m = disk; disk = null;
      const isOpen = readdirSync(P.getCloudUnsentDir()).some((f) => f.startsWith('open-group.')); if (isOpen) openCuts++;
      const lost = m.cut(rnd); if (isOpen) lost.push(...cutPages(w, before, edits, rnd, m)); for (const l of lost) lostKinds.add(l.split(' ')[0]);
      await new Promise((r) => setTimeout(r, 40)); w.booted = Date.now() - 20;   // the clock of the files goes in steps of some ms
      // What the server would let go of now: each of those texts stands somewhere.
      const all = JSON.stringify(w.tree()) + w.kept() + listed(P.getCloudUnsentDir()).filter((f) => f.endsWith('save.json')).map((f) => readFileSync(f, 'utf8')).join(''), t = w.through();
      const lostNow = [...w.server.keys()].filter((n) => n > 1 && n <= t && !all.includes(wordOf(n)));
      const touched = w.all().filter((f) => w.read(f) !== before[f] && !f.endsWith('.json') && !f.endsWith('CLAUDE.md')); let file = null, finished = null, gone = {};
      if (after === 'edits' && touched.length) { file = touched[Math.floor(rnd() * touched.length)]; said = file.endsWith('.jsonl') ? '{"he":"wrote this after the cut"}' : 'He wrote this after the cut.'; w.write(file, `${w.read(file)}${said}\n`); }
      if (after === 'deletes') { const pages = touched.filter((f) => /wiki\/(concepts|summaries)\//.test(f)); if (pages.length) { file = pages[Math.floor(rnd() * pages.length)]; const text = w.read(file); gone = wordsIn(text); finished = [...w.server.keys()].filter((n) => text.includes(wordOf(n))).every((n) => w.lines().some((l) => l.n === n && l.files.includes(file))); rmSync(w.at(file)); } }
      const isNew = after === 'renames' && w.read('acme/CLAUDE.md') !== null, old = (f) => (isNew ? f.replace(/^kilns\//, 'acme/') : f); if (isNew) await renameDomain('acme', 'kilns', 'Acme');
      if (after === 'cut again') {   // while it is put back, or while they are made again
        const stood = w.tree(); disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); const was = await killed(1 + Math.floor(rnd() * writes), () => w.next()), m2 = disk; disk = null; if (was) again++;
        const open2 = readdirSync(P.getCloudUnsentDir()).some((f) => /^(open-group|put-back)\./.test(f)); lost.push('| ', ...m2.cut(rnd)); if (open2) lost.push(...cutPages(w, stood, {}, rnd, m2)); await new Promise((r) => setTimeout(r, 40)); w.booted = Date.now() - 20;
        for (const f of readdirSync(P.getCloudUnsentDir()).filter((x) => x.startsWith('open-group.'))) { const at = path.join(P.getCloudUnsentDir(), f); writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), booted: 1 })); }   // the computer was started again
      }
      const bad = {}, x = await w.next().catch((err) => ({ stopped: { why: err.code, m: err.stack?.slice(0, 400) } })), tree = w.tree(), plain = Object.fromEntries(Object.entries(same(tree)).map(([f, t]) => [old(f), t])), flat = JSON.stringify(tree);
      if (x.stopped) bad.stopped = x.stopped; if (lostNow.length) bad.lostNow = lostNow;
      const upTo = w.through(isNew && what.includes('there') ? 2 : 0); if (upTo !== last) bad.through = [upTo, w.states()]; if (isNew && existsSync(w.at('acme'))) bad.oldName = listed(w.at('acme')); if (isNew || after === 'cut again') { const none = [...w.server.values()].filter((s) => s.tool === 'compile_to_wiki' && !JSON.stringify(plain).includes(wordOf(s.n))).map((s) => s.n); if (none.length || x.left?.length) bad.pageless = [none, x.left]; }
      if (missing(w).length) bad.missing = missing(w);
      if (what.includes('there') && !flat.includes('His own words') && file !== 'acme/wiki/concepts/shared.md') bad.his = true;
      if (said && !flat.includes(after === 'edits' && file.endsWith('.jsonl') ? 'wrote this after the cut' : said)) bad.said = said;
      // No text twice: each word as often as in the undisturbed folder. One a deletion took away can be there less often.
      const has = Object.entries(plain), twice = has.filter(([f, text]) => { if (f.endsWith('index.md')) { const rows = text.match(/^\| \[\[.*?\]\]/gm) || []; return new Set(rows).size !== rows.length; } const a = wordsIn(text), b = wordsIn(want[f] || ''); return Object.keys(a).some((k) => a[k] > (b[k] || 0)); }).map(([f]) => f); if (twice.length) bad.twice = twice;
      if (['nothing', 'cut again'].includes(after) && !eq(plain, want)) bad.tree = Object.keys({ ...plain, ...want }).filter((f) => plain[f] !== want[f]);
      const besides = Object.keys(tree).filter((f) => !isPlain(f)); if (besides.length) beside++; if (['nothing', 'renames', 'cut again'].includes(after) && besides.length) bad.besides = besides;
      if (file && after === 'deletes' && finished) { if (Object.keys(wordsIn(w.read(file) || '')).some((x) => gone[x])) bad.back = file; else { stayed++; if (!w.lines().some((l) => l.state === 'left' && l.why === 'page-gone')) bad.unsaid = file; } }
      if (after === 'nothing' && !Object.keys(bad).length) { const c = await cloudUndo(), y = c && await undoHealthChange('acme', c.id), z = same(w.tree()); if (y?.status !== 'undone' || !eq(z, undone)) bad.undo = [c?.kind, y, Object.keys({ ...z, ...undone }).filter((f) => z[f] !== undone[f])]; }
      else if (!x.stopped) { const y = await w.next().catch((err) => ({ stopped: err.code })); if (y.stopped || y.made.length || y.left.length) bad.second = [y.stopped, y.made, y.left]; }
      if (only && Object.keys(bad).length) for (const f of new Set([...(bad.tree || []), ...(bad.twice || [])])) log(`\n@@@ ${f}\n--- is\n${plain[f]}\n--- wanted\n${want[f]}`);
      if (Object.keys(bad).length) wrong.push({ seed, file, ...bad, lost: lost.slice(0, 14) });
    }
    ok(!wrong.length && (only || (openCuts > HOW / 2 && ['name', 'end', 'page'].every((k) => lostKinds.has(k)) && (after !== 'edits' || beside > 0) && (after !== 'cut again' || again > HOW / 3) && (after !== 'deletes' || what.includes('new') || stayed > 0))), `${what}, then he: ${after}. ${only ? 1 : HOW} cuts, ${openCuts} in an open group: ${{ nothing: 'the folder file by file as undisturbed, no text and no log line twice, Undo gives back what it does there', edits: `his words stand, no text twice (${beside} times his text lies beside the page)`, deletes: `a page of a finished save stays deleted and its save says so (${stayed})`, 'edits between': 'his words stand, no text twice', renames: 'he gives the brain another name before the next press: every save is in its page there', 'cut again': `the power goes a second time in the next press (${again}): as undisturbed` }[after]}`, [openCuts, beside, stayed, [...lostKinds], wrong.length, wrong.slice(0, 3)]);
  }
}

if (process.env.SEED) done();
section('§3 one by one');
const unsentFiles = (n, end) => listed(path.join(P.getCloudUnsentDir(), SERVER, String(n).padStart(10, '0'))).filter((f) => f.endsWith(end));
{
  // A record of a save that was forced long ago and is damaged is no matter of a power cut: it stops, as ever.
  const w = await build(); await w.press(); const [f] = unsentFiles(4, '.files.jsonl'); writeFileSync(f, `${readFileSync(f, 'utf8').split('\n')[0].slice(0, 40)}\n{"v":1}\n`);
  const err = await w.next().catch((e) => e); ok(err.code === 'unsent-damaged', 'a damaged note OUTSIDE an open group still stops the press', err.code ?? err);
}
{
  // Fetched, not forced, and the power goes: a text without a line and without a note is put aside by the app, and fetched again.
  const w = await build(); for (const [n, t] of [[5, ''], [6, '{"n":6,"at"'], [7, null]]) { const [f] = unsentFiles(n, 'save.json'); if (t === null) rmSync(f); else writeFileSync(f, t); }
  const x = await w.next().catch((e) => ({ stopped: e.code })); const aside = readdirSync(path.join(P.getCloudUnsentDir(), SERVER)).filter((f) => f.startsWith('.damaged-'));
  ok(x.stopped === null && x.made?.length === 10 && aside.length === 3 && w.through() === 12, 'a torn text nothing was made of: put aside, not deleted, asked for again', [x.stopped, aside, w.through()]);
  const v = await build(); await v.press({ now: () => T0 - 3600000 }); const lines = v.states(), [g] = unsentFiles(5, 'save.json'); writeFileSync(g, '');
  v.onMain.add(5); const e = await v.next().catch((q) => q); ok(/5waits/.test(lines) && e.code === 'unsent-damaged' && v.states() === lines, 'one that WAITS, and its line is on GitHub: the server may have let it go: that stops, and says so', [lines, e.code ?? e]);
  v.onMain.delete(5); await v.unsent().tidy({ isProven: () => false, isAll: true });
  ok(v.through() === 4 && !v.kept().includes(wordOf(5)) && !/5waits/.test(v.states()), 'the server does not answer in this press: the line of such a one is not sent alone, or the server would let its text go', [v.through(), v.states()]);
  const y = await v.next().catch((q) => ({ stopped: q.code })); ok(y.stopped === null && y.made.length === 10 && v.through() === 12 && !missing(v).length, 'ITS LINE IS NOT ON GITHUB: the server still has the text, and gives it again. Nobody has to put anything aside', [y.stopped, y.made?.length, v.through(), v.states()]);
}
{
  // The same for one that was made, and of which he deleted the page: what the record knows of it is not lost with the text.
  const w = await build(); await w.press(); const want = w.tree(), [f] = unsentFiles(4, 'save.json'); writeFileSync(f, '');
  const x = await w.next().catch((q) => ({ stopped: q.code })); const e4 = (await w.unsent().list()).find((e) => e.n === 4); ok(x.stopped === null && !x.made.length && eq(w.tree(), want) && w.through() === 12 && e4?.begun && e4.files.length > 0, 'a MADE one whose text is torn: the text comes again, the save is not made again, and what it changed is still known', [x.stopped, x.made, w.through(), e4]);
  writeFileSync(unsentFiles(6, 'save.json')[0], '{'); rmSync(w.at('acme/wiki/concepts/own-6.md')); const y = await w.next().catch((q) => ({ stopped: q.code })); await w.next();
  ok(y.stopped === null && w.read('acme/wiki/concepts/own-6.md') === null && !missing(w).length, 'and a page of such a one he deleted stays deleted, its text kept', [y.stopped, y.left, missing(w)]);
}
{
  // THE GROUP ITSELF writes that they wait (their clock is ahead), and the power goes.
  const wrong = []; let writes = 0;
  for (let seed = 1; seed <= (ALL ? 300 : 20); seed++) {
    const rnd = chance(seed * 6151), w = await build(), early = () => T0 - 3600000; ops = 0;
    if (seed === 1) { stopAt = 1e9; await w.press({ now: early }); writes = ops; stopAt = 0; continue; }
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(1 + Math.floor(rnd() * writes), () => w.press({ now: early })); const m = disk; disk = null; m.cut(rnd); w.booted = Date.now() + 9e8;
    const y = await w.next({ now: early }).catch((q) => ({ stopped: q.code })), t = w.through(), x = await w.next().catch((q) => ({ stopped: q.code }));
    if (y.stopped || t !== 12 || x.stopped || w.through() !== 12 || missing(w).length) wrong.push([seed, y.stopped, t, x.stopped, w.through(), missing(w)]);
  }
  ok(!wrong.length, 'the open group wrote itself that they WAIT, and the power goes: they wait again, whole, and then they are made', [wrong.length, wrong.slice(0, 4)]);
}
{
  // A page nobody expected. Save 4 writes in it and cannot be made, so it is put back; save 5 writes the same page. Then the power goes.
  const page = 'acme/wiki/entities/kiln.md', wrong = [];
  for (let seed = 1; seed <= (ALL ? 200 : 10); seed++) {
    const rnd = chance(seed * 3571), w = await build(); w.write(page, '# Kiln\n\nHis line about the kiln.\n'); let dies = false;
    const make = async (s, ...a) => {
      if (![4, 5].includes(s.n)) return makeSave(s, ...a);
      await writeFileAtomic(w.at(page), `${w.read(page)}\nof save ${s.n}\n`); if (s.n === 5) dies = true;
      if (s.n === 4) { writeFileSync(w.at('blocked'), ''); throw Object.assign(new Error('ENOTDIR'), { code: 'ENOTDIR', path: w.at('blocked/x') }); }
      dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' });
    };
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await w.press({ make }).catch(() => {}); dead = false; const m = disk; disk = null; m.cut(rnd); writeFileSync(w.at(page), ''); w.booted = Date.now() + 9e8;
    const x = await w.next().catch((q) => ({ stopped: q.code })); if (!dies || x.stopped || !JSON.stringify(w.tree()).includes('His line about the kiln')) wrong.push([seed, dies, x.stopped, w.read(page)]);
  }
  ok(!wrong.length, 'a save put back inside a group, and the next one writes the same page: HIS LINE IS THERE after the power went', [wrong.length, wrong.slice(0, 3)]);
}
{
  // He gives the brain another name between the cut and the next press.
  for (const [what, make_, last] of [['a brain that is there', build, 12], ['a new brain', buildNew, 9]]) {
    const wrong = [], whole = await make_(); await whole.press(); const want = whole.tree(), settled = what.includes('there') ? 2 : 0;
    for (let seed = 1; seed <= (ALL ? 200 : 8); seed++) {
      const rnd = chance(seed * 2741), w = await make_(), before = w.tree(); disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(60 + Math.floor(rnd() * 240), () => w.press()); const m = disk; disk = null;
      const isOpen = await w.unsent().isOpen(); m.cut(rnd); if (isOpen) cutPages(w, before, {}, rnd, m); if (!existsSync(w.at('acme/CLAUDE.md'))) continue;
      w.booted = Date.now() + 9e8; await renameDomain('acme', 'kilns', 'Kilns');
      const x = await w.next().catch((q) => ({ stopped: q.code, m: q.stack?.slice(0, 300) })), text = JSON.stringify(w.tree()), y = await w.next().catch((q) => ({ stopped: q.code }));
      const twice = w.all().filter((f) => /wiki\/(concepts|summaries)\//.test(f) && !eq(wordsIn(w.read(f)), wordsIn(want[f.replace('kilns/', 'acme/')] || ''))), log_ = (w.read('kilns/wiki/log.md') || '').match(/Title w\d+w/g) || [];
      const pageless = [...w.server.values()].filter((s) => s.tool === 'compile_to_wiki' && !text.includes(wordOf(s.n)));
      if (x.stopped || y.stopped || y.made?.length || existsSync(w.at('acme')) || w.through(settled) !== last || missing(w).length || pageless.length || (what.includes('there') && !text.includes('His own words')) || new Set(log_).size !== log_.length || twice.length) wrong.push({ seed, x: x.stopped, m: x.m, y: [y.stopped, y.made], acme: existsSync(w.at('acme')), t: w.through(settled), missing: missing(w), pageless: pageless.map((s) => s.n), twice, log_ });
    }
    ok(!wrong.length, `${what}, RENAMED between the cut and the press: every save in its pages, once, under the new name`, [wrong.length, wrong.slice(0, 3)]);
  }
}
{
  // Two notes of ONE conversation in one group, the cut after the first; and an index of another day. He did nothing: nothing lies beside anything.
  const wrong = [];
  for (let seed = 1; seed <= (ALL ? 300 : 40); seed++) {
    const rnd = chance(seed * 5003), w = await world(START, PAGE('w2w', 'concepts/before.md')); await w.press(); await w.send(); await w.add(NOTE('w3w'), PAGE('w4w', 'concepts/own.md'), NOTE('w5w'), NOTE('w6w'), PAGE('w7w', 'concepts/own.md')); const before = w.tree();
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(20 + Math.floor(rnd() * 160), () => yesterday(() => w.press({ inGroup: 25 }))); const m = disk; disk = null; const isOpen = await w.unsent().isOpen(); m.cut(rnd); if (isOpen) cutPages(w, before, {}, rnd, m); w.booted = Date.now() + 9e8;
    const x = await w.next({ inGroup: 25 }).catch((q) => ({ stopped: q.code })); const beside = w.all().filter((f) => /\.kept-/.test(f)); if (x.stopped || beside.length || missing(w).length || x.left.length) wrong.push([seed, x.stopped, beside, missing(w), x.left]);
  }
  ok(!wrong.length, 'two notes of one conversation in a group, and he did nothing: no text lies beside a file, and no save counts as deleted', [wrong.length, wrong.slice(0, 4)]);
}
{
  // No line without its text: the texts of a group are on the disk before the group's own file has its name.
  const w = await build(), late = []; let groups = 0; disk = model([P.getCloudUnsentDir()]); const o = fsp.rename;
  await w.add(...some(13, 15));   // fetched now: written, not forced
  fsp.rename = async (f, to) => { if (/open-group\./.test(String(to))) { groups++; for (const { n } of JSON.parse(readFileSync(f, 'utf8')).saves) { const [p] = unsentFiles(n, 'save.json'), at = disk.files.get(p); if (at?.name || !at?.forced?.equals(readFileSync(p))) late.push(n); } } return o(f, to); }; syncBuiltinESMExports();
  let r; try { r = await w.press(); } finally { fsp.rename = o; syncBuiltinESMExports(); disk = null; }
  ok(r.made.length === 13 && groups === 5 && !late.length, 'the text of every save is forced before the file of its group', [r.made.length, groups, late]);
}
{
  // Outside a group every line is forced at once; and nothing is made while a group stands open.
  const w = await build(); await w.press(); for (const n of [6, 9]) rmSync(w.at(`acme/wiki/concepts/own-${n}.md`)); disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await w.press(); const d = disk, own = listed(w.at('.curator/cloud-saves')).filter((f) => f.endsWith('.jsonl')); disk = null;
  ok(/6left.*9left/.test(w.states()) && own.length === 2 && own.every((f) => readFileSync(f).equals(d.files.get(path.resolve(f)).forced)), 'lines and kept texts written OUTSIDE a group are on the disk before the press goes on', w.states());
  const v = await build(); await killed(120, () => v.press()); const isOpen = await v.unsent().isOpen(), lines = v.states(), r = await v.press();
  ok(isOpen && r.stopped?.why === 'put-back-unfinished' && v.states() === lines && !r.made.length, 'A GROUP STANDS OPEN and nobody put it back: nothing is made on top of it', [isOpen, r.stopped, r.made]);
}
{
  // One that waited before the group keeps its line and its kept text, also when the group that makes it is lost with the power.
  const wrong = [];
  for (let seed = 1; seed <= (ALL ? 200 : 25); seed++) {
    const rnd = chance(seed * 7919), w = await build(); await w.press({ now: () => T0 - 3600000 }); if (w.through() !== 12) wrong.push('built');
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(1 + Math.floor(rnd() * 420), () => w.press()); const m = disk; disk = null; m.cut(rnd);
    const u = w.unsent(); try { if (await u.unfinished()) await u.putBack(); await u.tidy(); await u.sent(SERVER, w.sent); if (await u.isOpen()) await u.putBack(); } catch (err) { wrong.push([seed, err.code, err.message]); continue; }
    if (w.through() !== 12) wrong.push([seed, 'number', w.through(), w.states()]);
    const x = await w.next().catch((err) => ({ stopped: err.code })); if (x.stopped || w.through() !== 12 || missing(w).length) wrong.push([seed, x.stopped, w.through(), missing(w)]);
  }
  ok(!wrong.length, 'ONES THAT WAITED, and the power goes while they are made: their lines and kept texts stand, then they are made', wrong.slice(0, 4));
}
{
  // Refused at home: no page, only a line and its whole text beside it. The power takes a part of the text and leaves the line.
  const wrong = []; let torn = 0;
  for (let seed = 1; seed <= (ALL ? 200 : 30); seed++) {
    const rnd = chance(seed * 104729), w = await build(); const no = ['w20w', 'w21w'].map((x) => PAGE(x, 'concepts/no.md')); for (const s of no) s[2] = { ...s[2], brain: 'home:not-here' }; await w.add(...no);
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(500 + Math.floor(rnd() * 45), () => w.press()); const m = disk; disk = null; m.cut(rnd);
    if (w.lines().some((l) => l.state === 'left') && w.through() < 14) torn++;
    const x = await w.next().catch((err) => ({ stopped: err.code })); if (x.stopped || w.through() !== 14 || !w.kept().includes('w20w') || !w.kept().includes('w21w')) wrong.push([seed, x.stopped, w.through(), w.states()]);
  }
  ok(!wrong.length && torn > 0, `ones REFUSED at home, their line there and their kept text torn (${torn}): written down again, and the server may let them go`, [torn, wrong.length, wrong.slice(0, 4)]);
}
{
  // A plan is made and kept whole. The power takes a part of the kept text, and he deletes the plan: its save stays, so only its line can say that the text is missing.
  const wrong = []; let torn = 0;   // GitHub has an older plan, so that the missing file is his doing and not that of the power
  for (let seed = 1; seed <= (ALL ? 200 : 40); seed++) {
    const rnd = chance(seed * 7907), w = await world(START, PLAN('w90w')), plan = 'acme/state/project.md.from-cloud'; await w.press(); await w.send(); await w.add(...some(3, 12)); const had = w.read(plan);
    disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); await killed(93 + Math.floor(rnd() * 22), () => w.press()); const m = disk; disk = null; m.cut(rnd);
    if (w.read(plan) !== had) { rmSync(w.at(plan), { force: true }); if (w.lines().some((l) => l.n === 5) && !w.kept().includes(wordOf(5))) torn++; }
    const x = await w.next().catch((err) => ({ stopped: err.code })); if (x.stopped || w.through() !== 12 || !w.kept().includes(wordOf(5))) wrong.push([seed, x.stopped, w.through(), w.states()]);
  }
  ok(!wrong.length && torn > 0, `a PLAN he deleted after the cut, its line there and its kept text torn (${torn}): the text is kept again`, [torn, wrong.length, wrong.slice(0, 4)]);
}
{
  // The seal itself fails: the press says so, and the next one makes those saves again.
  const w = await build(), u = w.unsent(); let hits = 0; const o = fsp.open; fsp.open = async (f, ...a) => { if (a[0] === 'r+' && /files\.jsonl$/.test(String(f)) && ++hits > 4) throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' }); return o(f, ...a); }; syncBuiltinESMExports();
  let r; try { r = await w.press({ unsent: u }); } finally { fsp.open = o; syncBuiltinESMExports(); }
  const x = await w.next(); ok(r.stopped?.why === 'EIO' && r.made.length < 10 && x.stopped === null && w.through() === 12 && !missing(w).length, 'the disk refuses at the end of a group: it stops with that code, nothing more is made; later all are', [hits, r.stopped, r.made.length, x.stopped, w.through()]);
}
{
  // The file of the SECOND group cannot be written: the first one is whole, and nothing of it has to be done again.
  const w = await build(), u = w.unsent(); let hits = 0; const o = fsp.rename; fsp.rename = async (f, to) => { if (/open-group\./.test(String(to)) && ++hits > 1) throw Object.assign(new Error('ENOSPC: no space'), { code: 'ENOSPC' }); return o(f, to); }; syncBuiltinESMExports();
  let r; try { r = await w.press({ unsent: u }); } finally { fsp.rename = o; syncBuiltinESMExports(); }
  const open = await w.unsent().isOpen(), x = await w.next(); ok(r.stopped?.why === 'ENOSPC' && r.made.length === 3 && !open && x.stopped === null && x.made.length === 7 && w.through() === 12, 'the next group cannot be begun: the last one is closed all the same, and stays as it is', [hits, r.stopped, r.made.length, open, x.stopped, x.made?.length, w.through()]);
}
{
  // Between two groups the power can take pages of the first. So its file is never taken away, the next one takes its place.
  const w = await build(), taken = []; const o = fsp.rm; fsp.rm = async (f, ...a) => { if (/open-group\./.test(String(f))) taken.push(w.lines().filter((l) => l.state === 'made').length); return o(f, ...a); }; syncBuiltinESMExports();
  try { await w.press(); } finally { fsp.rm = o; syncBuiltinESMExports(); }
  ok(eq(taken, [w.lines().length]) && w.through() === 12, 'the file of a group goes only once, after the last save of the press', [taken, w.lines().length]);
}

{
  // The power goes AFTER the last group was closed and before a backup sent it: no record says any more that a page may be torn.
  const w = await build(), before = w.tree(); disk = model([P.getCloudUnsentDir(), w.at('.curator/cloud-saves')]); const r = await w.press(), m = disk; disk = null;
  const made = w.tree(), lost = [...m.cut(() => 0.7), ...cutPages(w, before, {}, () => 0.9, m)], x = await w.next();
  ok(r.made.length === 10 && !lost.length && eq(w.tree(), made) && !missing(w).length && x.stopped === null && !x.made.length && w.through() === 12, 'THE POWER GOES AFTER THE LAST GROUP WAS CLOSED: every page it wrote is on the disk, with its name', [r.made.length, lost, missing(w), x]);
}

if (process.platform !== 'win32') {
  // A page he made read-only: it is written all the same (a new file takes its name), and forcing it holds nothing up.
  const w = await build(); chmodSync(w.at('acme/wiki/concepts/shared.md'), 0o444); const r = await w.press(), t = w.read('acme/wiki/concepts/shared.md');
  chmodSync(w.at('acme/wiki/concepts/shared.md'), 0o000); const again = await w.add(PAGE('w13w', 'concepts/last.md')).then(() => w.press()); chmodSync(w.at('acme/wiki/concepts/shared.md'), 0o644);
  ok(r.stopped === null && r.made.length === 10 && t.includes('w3w') === (w.server.get(3).body.includes('shared.md')) && again.stopped === null && again.made.length === 1 && !await w.unsent().isOpen(), 'a page he made READ-ONLY holds nothing up', [r.stopped, r.made.length, again.stopped, again.made]);
}

section('§4 the numbers');
{
  rmSync(P.getHealthUndoDir(), { recursive: true, force: true });   // the copies of all the worlds above would be read with it
  const w = await world(START); await w.press(); await w.send(); await w.add(...some(2, 101));
  counts = { forced: 0, health: 0, reads: 0, stats: 0 }; const { inGroup: _, ...o } = {}; const r = await w.press({ ...o, inGroup: undefined }); const c = counts; counts = null;
  const own = (c.forced - c.health) / 100; log(`    per save: ${own.toFixed(2)} forced writes (and ${c.health} for the copies for Undo in all), ${(c.reads / 100).toFixed(1)} reads, ${(c.stats / 100).toFixed(1)} stats`);
  ok(r.made.length === 100 && own <= LIMIT_FORCED() && c.reads / 100 <= LIMIT_READS() && c.stats / 100 <= LIMIT_STATS(), 'A RATCHET: forced writes, reads and stats per save do not grow again', c);
}
/** 7 until the pages themselves were forced too, once per press: 7.6 now. */
function LIMIT_FORCED() { return 8; } function LIMIT_READS() { return 50; } function LIMIT_STATS() { return 29; }
{
  const w = await world(START); await w.press(); await w.send(); await w.add(...some(2, 201));
  const srv = http.createServer((q, s) => s.end('ok')); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  let last = performance.now(), pause = 0, slow = 0, on = true, asked = 0; const tick = () => { const t = performance.now(); pause = Math.max(pause, t - last); last = t; if (on) setImmediate(tick); }; setImmediate(tick);
  const ask = (async () => { while (on) { const t = performance.now(); await (await fetch(url)).text(); slow = Math.max(slow, performance.now() - t); asked++; await new Promise((r) => setTimeout(r, 20)); } })();
  const r = await w.press({ inGroup: undefined }); on = false; await ask; srv.close();
  log(`    200 saves: the longest pause ${pause.toFixed(0)} ms, the slowest of ${asked} answers ${slow.toFixed(0)} ms`);
  ok(r.made.length === 200 && pause < 100 && slow < 300, 'the app answers while 200 saves are made', [pause, slow]);
}
done();

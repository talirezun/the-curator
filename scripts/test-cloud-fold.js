#!/usr/bin/env node
/**
 * test-cloud-fold.js: src/brain/cloud-fold.js, all saves that wait made one after the other, and each written down.
 *
 *   §1  the whole way with the real gate, the real writers and the real ledger
 *   §2  which saves, in which order, and never twice
 *   §3  what cannot be made: left, waiting, later
 *   §4  written down: the kept lines first, whole files, read once more at the end
 *   §5  stopped anywhere; by chance; 400 saves
 *   §6  found in the audit: a note pushed out, a first save that waits, a renamed brain, and wrong versions that passed
 *   §7  found in the second audit: a yes from old settings, kept lines with a hole, clocks ahead, a note that came to nothing
 *
 * A temporary folder. In §2 to §5 the maker is a small stand-in. Offline, invented data.
 */
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports, createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, statSync, rmSync, appendFileSync, chmodSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

let stopAt = 0, ops = 0, dead = false, onRename = null, onAppend = null;
for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir']) {
  const real = fsp[k];
  fsp[k] = async (...a) => {
    const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 0);
    if (!reads && (dead || (stopAt && ++ops === stopAt))) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); }
    if (k === 'rename' && onRename) onRename(String(a[1]));
    if (k === 'open' && a[1] === 'a' && onAppend) return onAppend(String(a[0]), await real(...a));
    return real(...a);
  };
}
let brainsRead = 0; { const real = fsp.readFile; fsp.readFile = (...a) => { if (String(a[0]).endsWith('CLAUDE.md')) brainsRead++; return real(...a); }; }
syncBuiltinESMExports();
async function stopped(k, fn) { stopAt = k; ops = 0; dead = false; try { await fn(); } catch { /* the program is gone */ } const was = dead; stopAt = 0; dead = false; return was; }

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-fold-'))); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
let M = null;
try { M = await import('../src/brain/cloud-fold.js'); } catch (err) { ok(false, 'src/brain/cloud-fold.js can be loaded', err.message.split('\n')[0]); done(); }
const C = await import('../src/brain/config.js');
const CC = await import('../src/brain/cloud-config.js');
const L = await import('../src/brain/cloud-ledger.js');
const { deletedTexts } = await import('./test-helpers/gone-lines.mjs');
const P = await import('../src/brain/paths.js');
const W = await import('../src/brain/working-state.js');
const { createDomain } = await import('../src/brain/files.js');
const { acquireFileLock } = await import('../src/brain/write-registry.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');

const SERVER = 'curator-abc123', ME = '0a1b2c3d', OTHER = 'ffffffff', ID = 'deadbeef', T0 = Date.parse('2026-12-20T10:00:00Z'), NOW = Date.parse('2026-12-24T10:00:00Z');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const row = (n, tool, args, o = {}) => { const body = JSON.stringify(args); const brain = o.brain || ID; return { n, at: new Date(T0 + n * 60000).toISOString(), app: 'claude', tool, project: 'acme', scope: null, sha: sha256(`${tool}\n${brain}\n${body}`), body, ...o, brain }; };
const page = (n, o) => row(n, 'compile_to_wiki', { domain: 'acme', title: `t${n}`, summary_content: `text ${n}` }, o);
let worlds = 0;
function world(saves = [], { ticked = ['acme'] } = {}) {
  const base = path.join(T, `w${++worlds}`); mkdirSync(base); C.__setDomainsDirOverride(base); C.setKeepHandoffs(true);
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: ticked }, { domainsDir: base });
  const w = {
    base, saves: new Map(), log: [], groups: [], keys: new Map(), files: new Map(), undone: new Set(), clock: NOW,
    at: (p) => path.join(base, p), read(p) { return existsSync(this.at(p)) ? readFileSync(this.at(p), 'utf8') : null; },
    write(p, t) { mkdirSync(path.dirname(this.at(p)), { recursive: true }); writeFileSync(this.at(p), t); },
    all() { return readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => statSync(this.at(f)).isFile() && !/(^|\/)(\.write-lock|\.tmp-|\.mcp-)/.test(f)); },
    ledger(on = ME) { return L.readLedger(this.read(`.curator/cloud-saves/${on}.jsonl`) || ''); },
    kept(key = ID, on = ME) { return L.readKept(this.read(`.curator/cloud-saves/kept/b-${key}.${on}.jsonl`) || '').lines; },
    line(o, on = ME) { const f = `.curator/cloud-saves/${on}.jsonl`; this.write(f, (this.read(f) || '') + L.ledgerLine({ server: SERVER, at: '2026-12-20T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', brain: ID, state: 'made', files: ['acme/wiki/a.md'], kept: 0, ...o })); },
    /** What the server may let go when all of this folder stands on GitHub. */
    through() { const on = this.all(); const dir = '.curator/cloud-saves'; const texts = (re) => on.filter((f) => re.test(f)).map((f) => this.read(f)); return L.throughOf({ ledgers: texts(/^\.curator\/cloud-saves\/[^/]+\.jsonl$/), kept: texts(/^\.curator\/cloud-saves\/kept\/[^/]+\.jsonl$/), onGitHub: on, notSent: [], settled: 0, dir }, SERVER); },
    add(...list) { for (const s of list) this.saves.set(s.n, s); return this; },
    /** cloud-unsent.js, as far as this piece uses it. */
    unsent: {
      unfinished: async () => w.half === true, isOpen: async () => false, openGroup: async (server, saves) => { w.groups.push(['open', saves.map((s) => s.n), w.ledger().lines.length]); }, closeGroup: async () => { w.groups.push(['close', w.ledger().lines.length]); },
      list: async () => [{ server: 'curator-000000', n: 1, begun: false, undone: false, save: page(1), files: [] }, ...[...w.saves.values()].map((save) => ({ server: SERVER, n: save.n, begun: w.files.has(save.n), undone: w.undone.has(save.n), save, files: w.files.get(save.n) || [] })).reverse()],
      remember: async (server, n, key, value) => { const k = `${server} ${n} ${key}`; if (!w.keys.has(k)) w.keys.set(k, value); return w.keys.get(k); },
      make: async (server, n, fn) => { w.log.push(`make ${n}`); const before = new Map(w.all().map((f) => [f, w.read(f)])); try { return { result: await fn(w.saves.get(n)), files: [] }; } finally { w.files.set(n, [...(w.files.get(n) || []), ...w.all().filter((f) => !f.startsWith('.') && before.get(f) !== w.read(f)).map((f) => ({ path: f, sha: sha256(w.read(f)) }))]); } },
    },
    /** The app's page writer with the answer of its way in for the app (CONTRACT §5.6). */
    writePages: async (args) => { const r = await compileToWikiHandler(args, createStorageAdapter({ domainsPath: base })); return r.ok ? { ...r, written: r.pages_written.map((p, i) => ({ sent: i ? args.additional_pages[i - 1].path : null, written: `${args.domain}/wiki/${p}` })), source: null } : r; },
    go(o = {}) { return M.makeAll({ server: SERVER, by: ME, unsent: this.unsent, writePages: this.writePages, now: () => this.clock, ...o }); },
  };
  return w.add(...saves);
}
/** A maker that writes one file for each save, and a gate that says yes. */
const YES = async () => ({ ok: true, domain: 'acme', project: 'acme', notKept: [] });
const small = (w, bend = {}) => ({ gate: YES, make: async (s, where, o) => { w.log.push(`write ${s.n}`); w.last = { s, where, o }; if (bend[s.n]) { const r = await bend[s.n](s, where, o); if (r !== undefined) return r; } const f = `acme/wiki/p${s.n}.md`; mkdirSync(w.at('acme/wiki'), { recursive: true }); await fsp.writeFile(w.at(f), s.body); return { ok: true, domain: 'acme', project: 'acme', state: 'made', files: [f], whole: false, look: async () => (w.read(f) === s.body ? [] : [{ field: 'summary_content', line: 1, text: 'gone' }]) }; } });
const states = (w) => w.ledger().lines.map((l) => `${l.n}${l.state}${l.why && !/^plan/.test(l.why) ? `:${l.why}` : ''}`).join();

section('§1 the whole way');
{
  const w = world([row(1, 'start_project', { project: 'Acme', brief: '# plan\n' }), row(2, 'compile_to_wiki', { domain: 'acme', title: 'Login', summary_content: 'It costs 14 euro.', additional_pages: [{ path: 'concepts/price.md', content: 'Fourteen.' }] }),
    row(3, 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: 'a note', now_state: 'x' }, { scope: 'claude' }), row(4, 'save_project_brief', { domain: 'acme', text: '# plan two\n', base_saved_at: 'x' }),
    row(5, 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'at home', tasks: [{ id: 'T-001', state: 'blocked', note: 'which?' }] }, { scope: 'claude', brain: 'home:work', project: 'site' }), row(6, 'compile_to_wiki', { domain: 'work', title: 'No', summary_content: 'not here' }, { brain: 'home:work', project: 'work' })], { ticked: ['work'] });
  await createDomain('work', 'Work', 'd', 'generic'); await W.createProject('work', 'site'); const r = await w.go();
  ok(eq(r.made.map((m) => [m.n, m.tool, m.domain, m.project, m.leftOut]), [[1, 'start_project', 'acme', 'acme', 0], [2, 'compile_to_wiki', 'acme', 'acme', 0], [3, 'save_working_state', 'acme', 'acme', 0], [4, 'save_project_brief', 'acme', 'acme', 0], [5, 'save_working_state', 'work', 'site', 0]]) && eq(r.left, [{ n: 6, why: 'not-from-here' }]) && r.stopped === null && r.more === false, 'a new brain, a page, a note, a newer plan in it, a note into a project from home; a page into a brain from home is refused', r);
  ok(w.through() === 6 && states(w) === '1made,2made,3made,4made,5made,6left:not-from-here' && w.ledger().bad === 0, 'when this folder stands on GitHub the server may let all six go: the real ledger says so', [w.through(), states(w), w.all().filter((f) => f.startsWith('.curator'))]);
  ok(w.read('acme/state/project.md.from-cloud') === '# plan two\n' && w.kept().filter((k) => k.field === 'body').map((k) => JSON.parse(k.text).brief || JSON.parse(k.text).text).join() === '# plan\n,# plan two\n' && w.kept('work').map((k) => JSON.parse(k.text).title).join() === 'No', 'the plan that was replaced stands in the kept file, whole; what was refused too, in the file of its brain', [w.kept().map((k) => k.text), w.kept('work')]);
  const l = w.ledger().lines[0]; ok(eq(CC.readCloudSettings({ domainsDir: w.base }).domains, ['acme', 'work']) && l.sha === w.saves.get(1).sha && l.at === w.saves.get(1).at && l.app === 'claude' && l.brain === ID && l.why === `plan ${sha256('# plan\n')}`, 'the new brain is ticked; the line holds number, sha, time, app and brain as the server gave them', l);
  const was = w.all().map((f) => [f, w.read(f)]); const again = await w.go(); ok(eq(again.made, []) && eq(w.all().map((f) => [f, w.read(f)]), was), 'pressed again: nothing is made or written', again);
  rmSync(w.at('acme'), { recursive: true }); w.add(page(7)); const gone = await w.go(); ok(eq(gone.waits, [{ n: 7, why: 'brain-gone' }]) && !existsSync(w.at('acme')) && states(w).endsWith('7waits:brain-gone'), 'he deleted the brain: A LATER SAVE DOES NOT BRING IT BACK, it waits for him, whole', [gone, states(w)]);
}

{
  // Deleted with saves on their way, then there again: only a brain he ticked, only one folder, and never one he has answered.
  const settle = async (then) => { const w = world([row(1, 'start_project', { project: 'Acme', brief: '# p\n' })], { ticked: [] }); await w.go(); renameSync(w.at('acme'), w.at('.away')); const dom = (d) => CC.setCloudDomains(d, { domainsDir: w.base }); dom([]); w.add(page(2), page(3)); await w.go(); const had = states(w); const none = await w.go(); await then(w, dom); return { w, had, none, r: await w.go() }; };
  const home = (w) => renameSync(w.at('.away'), w.at('acme'));
  const a = await settle(async (w, dom) => { home(w); dom(['acme']); }); ok(eq(a.none.waits, []) && a.had.endsWith('2waits:brain-gone,3waits:brain-gone') && eq(a.r.made.map((m) => m.n), [2, 3]) && a.w.through() === 3, 'the brain is back and ticked: both saves that waited are made', [a.had, a.r, states(a.w)]);
  const b = await settle(async (w) => home(w)); ok(eq([b.r.made, b.r.left, b.r.waits], [[], [], []]) && states(b.w) === b.had, 'back, but not ticked: nothing is made and nothing written off', [b.r, states(b.w)]);
  const c = await settle(async (w, dom) => { home(w); dom(['acme']); w.write('two/CLAUDE.md', w.read('acme/CLAUDE.md')); }); ok(eq([c.r.made, c.r.left], [[], []]) && states(c.w) === c.had, 'two folders with its id: it goes on waiting', [c.r, states(c.w)]);
  const d = await settle(async (w, dom) => { home(w); dom(['acme']); w.line({ n: 2, sha: page(2).sha, state: 'left', why: 'closed', kept: 1, files: [], made: '2026-12-29T08:00:00.000Z' }, OTHER); w.undone.add(3); }); ok(eq(d.r.made, []) && !states(d.w).includes('2made') && !states(d.w).includes('3made'), 'NEVER one that has its answer: written off on another computer, or taken back by him', [d.r, states(d.w)]);
}

section('§2 which, in which order');
{
  const w = world([page(3), page(1), page(2, { at: new Date(T0 + 9e6).toISOString() })]); const r = await w.go(small(w));
  ok(w.log.filter((x) => /write/.test(x)).join() === 'write 1,write 2,write 3' && r.made.length === 3, 'by their numbers, also when the server’s clock was put back in between: a page never comes before its brain', w.log);
  ok(w.saves.size === 3 && !w.log.includes('make 0') && w.ledger().lines.every((l) => l.server === SERVER), 'the saves of another server are not touched');
  const v = world([1, 2, 3, 4].map((n) => page(n))); v.line({ n: 1, sha: page(1).sha }, OTHER); v.line({ n: 2, sha: page(2).sha, state: 'left', kept: 1, files: [] }); v.undone.add(3); v.line({ n: 4, server: 'curator-000000', sha: page(4).sha }); const q = await v.go(small(v));
  ok(eq(q.made.map((m) => m.n), [4]), 'made on ANOTHER computer, left before, taken back by him: not made (again). The same number of another server says nothing', q);
  const t = world([1, 2, 3].map((n) => page(n))); let c = 0; const z = await t.go({ ...small(t), now: () => t.clock, until: t.clock + 1, make: async (...a) => { if (++c === 2) t.clock += 10; return small(t).make(...a); } }); ok(z.made.length === 2 && z.more === true && z.stopped === null, 'the time is up: it stops between two saves and says that more wait', z);
  const asked = []; const u = world([page(1), page(2)]); await u.go({ ...small(u), gate: async (s, o) => { asked.push([s.n, u.log.length, o.server, eq(o.ticked, CC.readCloudSettings({ domainsDir: u.base }).domains)]); if (s.n === 1) CC.tickCloudDomain('more', { domainsDir: u.base }); return YES(); } });
  ok(asked.length === 2 && asked[1][1] > asked[0][1] && asked.every((a) => a[2] === SERVER && a[3] === true), 'the gate is asked for each save right before it, with the ticks as they are then', asked);
}
{
  const w = world([1, 2, 3].map((n) => row(n, 'save_working_state', { headline: `n${n}`, tasks: [{ id: 'T-001', state: 'ready' }] }, { scope: n === 2 ? 'other' : 'claude' }))); mkdirSync(w.at('acme')); const seen = []; let gates = 0; const s = small(w);
  await w.go({ gate: async (x) => { gates++; seen.push(['gate', existsSync(w.at('acme/.write-lock')), eq(x.tasks, [{ id: 'T-001', state: 'ready' }])]); return YES(); }, make: async (x, where, o) => { seen.push(['write', existsSync(w.at('acme/.write-lock')), o.later]); return s.make(x, where, o); } });
  ok(eq(seen.slice(0, 3).map((x) => x.slice(0, 2)), [['gate', false], ['gate', true], ['write', true]]) && gates === 6 && !existsSync(w.at('acme/.write-lock')) && seen[0][2] === true, 'a note: THE GATE IS ASKED AGAIN UNDER THE LOCK and the lock is held until it is written; its tasks are handed to the gate', seen);
  ok(eq(seen.filter((x) => x[0] === 'write').map((x) => x[2]), [[3], [], []]), 'the maker hears which newer notes of the same scope wait', seen);
  ok(w.last.o.server === SERVER && w.last.o.day === '2026-12-20' && typeof w.last.o.writePages === 'function' && typeof w.last.o.tick === 'function' && eq(w.last.o.plans, []), 'and the server, the day of the save, the page writer, the tick, the plans that were left here', Object.keys(w.last.o));
  const v = world([page(1)]); await v.unsent.remember(SERVER, 1, 'day', '2026-12-19'); await v.go(small(v)); ok(v.last.o.day === '2026-12-19', 'THE DAY OF THE FIRST TRY counts, also after midnight or in another time zone', v.last.o.day);
}

section('§3 what cannot be made');
{
  const w = world([1, 2, 3].map((n) => page(n))); const r = await w.go({ ...small(w), gate: async (s) => (s.n === 1 ? { ok: false, state: 'left', why: 'closed' } : s.n === 2 ? { ok: false, state: 'waits', why: 'brain-gone' } : YES()) });
  ok(eq([r.left, r.waits, r.made.length], [[{ n: 1, why: 'closed' }], [{ n: 2, why: 'brain-gone' }], 1]) && states(w) === '1left:closed,2waits:brain-gone,3made' && w.kept().map((k) => k.text).join() === [page(1).body, page(2).body].join() && w.through() === 3, 'left and waiting: the WHOLE text is kept, and the next save goes on', [r, states(w)]);
  const later = await w.go(small(w)); ok(later.made.length === 0 && w.ledger().lines.length === 3, 'also when the gate would say yes the next time: what was written down is not made behind his back', states(w));
  const s = world([1, 2, 3].map((n) => page(n))); const q = await s.go({ ...small(s), gate: async (x) => (x.n === 2 ? { ok: false, state: 'stop', why: 'brain-unreadable', where: 'work' } : YES()) });
  ok(eq(q.stopped, { n: 2, why: 'brain-unreadable', where: 'work' }) && q.made.length === 1 && states(s) === '1made', 'something cannot be read right now: IT STOPS THERE, in order, and nothing is written about that save', [q, states(s)]);
  const k = world([1, 2, 3].map((n) => page(n))); const e = await k.go(small(k, { 2: () => ({ ok: false, state: 'stop', why: 'locked' }) })); const f = await k.go(small(k, { 2: () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); } })); const g = await k.go(small(k, { 2: () => ({ ok: false, state: 'left', why: 'refused' }) }));
  ok(eq([e.stopped, f.stopped], [{ n: 2, why: 'locked' }, { n: 2, why: 'ENOSPC' }]) && eq(g.left, [{ n: 2, why: 'refused' }]) && eq(g.made.map((m) => m.n), [3]) && g.stopped === null, 'the same for the writer: locked, disk full, refused', [e, f, g]);
}
{
  // Twelve brains and thirty saves: read for every save they were hundreds of files, and with 40 brains and 500 saves the press took a minute.
  const many = async (saves, o = {}) => { const m = world(saves, { ticked: ['acme', 'work'] }); await createDomain('acme', 'Acme', 'd', 'generic', { cloudBrain: ID }); for (let i = 0; i < 11; i++) await createDomain(i ? `other-${i}` : 'work', 'o', 'd', 'generic'); await W.createProject('work', 'site'); CC.setCloudDomains(['acme', 'work']); brainsRead = 0; const q = await m.go(o); return { m, q, read: brainsRead }; };
  const at = (k) => Array.from({ length: k }, (_, i) => page(i + 1)); const few = await many(at(10)), lots = await many(at(30));
  ok(few.q.made.length === 10 && lots.q.made.length === 30 && lots.read - few.read <= 20 * 2, 'THE BRAINS ARE READ ONCE IN A PRESS, not for every save', [few.read, lots.read]);
  const HOME = { brain: 'home:work', project: 'site', scope: 'claude' }; const note = (n) => row(n, 'save_working_state', { headline: `h${n}`, now_state: 'x' }, HOME);
  let k = 0; const moved = await many([note(1), note(2)], { writePages: async () => ({ ok: false }), now: () => NOW, make: async (s, where, o) => { const { makeSave } = await import('../src/brain/cloud-make.js'); const x = await makeSave(s, where, o); if (!k++) await fsp.rename(path.join(C.getDomainsDir(), 'work'), path.join(C.getDomainsDir(), 'gone')); return x; } });
  ok(moved.q.made.length === 1 && eq(moved.q.left, [{ n: 2, why: 'brain-gone' }]) && !existsSync(moved.m.at('work')), 'he deletes a brain in the middle of a press: it does not come back by what was read before', moved.q);
  const come = await many([page(1), row(2, 'save_working_state', { headline: 'late', now_state: 'x' }, { ...HOME, brain: 'home:late' })], { make: async (s, where, o) => { const x = await (await import('../src/brain/cloud-make.js')).makeSave(s, where, o); if (s.n === 1) { await createDomain('late', 'Late', 'd', 'generic'); await W.createProject('late', 'site'); CC.setCloudDomains(['acme', 'work', 'late']); } return x; } });
  ok(come.q.made.length === 2 && eq(come.q.left, []), 'and one that comes in the middle of a press is seen: A NO IS NEVER GIVEN BY WHAT WAS READ BEFORE', come.q);
}
{
  const l = world([row(1, 'save_working_state', { headline: 'x' }, { scope: 'claude' }), page(2)]); await createDomain('acme', 'Acme', 'd', 'generic'); const release = await acquireFileLock(l.at('acme'), { op: 'ingest' }); const o = await l.go(small(l)); await release();
  ok(eq(o.stopped, { n: 1, why: 'locked' }) && l.log.length === 0 && existsSync(l.at('acme/CLAUDE.md')), 'an ingest runs in that brain: the note waits for the next backup, and so does everything after it', [o, l.log]);
}
{
  const at = (ms) => new Date(NOW + ms).toISOString(); const w = world([page(1), page(2, { at: at(10 * 60000 + 1) }), page(3, { at: at(10 * 60000) }), page(4, { at: 'not a time' })]); const r = await w.go(small(w));
  ok(eq(r.waits, [{ n: 2, why: 'clock-ahead' }, { n: 4, why: 'clock-ahead' }]) && eq(r.made.map((m) => m.n), [1, 3]) && w.kept().map((k) => k.n).join() === '2,4' && w.kept().every((k) => k.text === w.saves.get(k.n).body) && w.through() === 4, 'more than 10 minutes ahead of this computer’s clock, or no time: it waits, its whole text is kept', [r, states(w)]);
  const n = w.ledger().lines.length; const again = await w.go(small(w)); ok(again.waits.length === 2 && w.ledger().lines.length === n, 'still ahead: said again, not written down again', again);
  w.clock += 60000; const later = await w.go(small(w)); ok(eq(later.made.map((m) => m.n), [2]) && w.through() === 4, 'its time has come: made', [later, states(w)]);
}
{
  const w = world([page(1)]); w.write(`.curator/cloud-saves/${OTHER}.jsonl`, '{"cut":\n'); let said; const gate = async (s, o) => { said = await o.known(ID); return said ? { ok: false, state: 'waits', why: 'brain-gone' } : YES(); };
  const r = await w.go({ ...small(w), gate }); ok(eq(r.stopped, { n: 1, why: 'ledger-unreadable' }) && w.log.length === 0, 'A LINE THAT CANNOT BE READ may say that this brain was made once: no answer, so that a deleted brain is not made again', [said, r]);
  w.line({ n: 9, sha: 'a'.repeat(64) }, OTHER); const q = await w.go({ ...small(w), gate }); ok(said === true && eq(q.waits, [{ n: 1, why: 'brain-gone' }]), 'a good line about it is answer enough', q);
  const v = world([page(1)]); v.line({ n: 9, sha: 'a'.repeat(64), state: 'left', kept: 1, files: [] }); await v.go({ ...small(v), gate }); ok(said === false, 'a save that was `left` made no brain', said);
}

section('§4 written down');
{
  const w = world([page(1), page(2)]); const lost = [{ field: 'summary_content', line: 1, text: 'one' }, { field: 'title', line: 1, text: 'two' }]; const s = small(w); const seen = [];
  const made = async (x, where, o) => { const r = await s.make(x, where, o); if (x.n === 1) { r.look = async () => { seen.push(w.ledger().lines.length); return lost; }; } return r; };
  const order = []; onRename = (to) => { if (/cloud-saves/.test(to)) order.push(/kept/.test(to) ? 'kept' : 'ledger'); }; onAppend = (to, fh) => { const real = fh.writeFile.bind(fh); fh.writeFile = async (t) => { await real(t); order.push('ledger, behind it'); }; fh.sync = async () => { order.push('forced'); }; return fh; }; const r = await w.go({ ...s, make: made }); onRename = onAppend = null;
  const [a, b] = w.ledger().lines; ok(r.made[0].leftOut === 2 && a.kept === 2 && w.kept().length === 2 && w.kept().every((k) => k.made === a.made) && b.kept === 0 && a.made !== b.made && w.through() === 2, 'what the app left out is kept with the `made` of its line; each line has its own', [a, w.kept()]);
  ok(eq(order, ['kept', 'ledger', 'ledger, behind it']) && seen[0] === 0 && eq(w.groups.slice(0, 2).concat(w.groups.slice(-1)), [['close', 0], ['open', [1, 2], 0], ['close', 2]]), 'the kept lines BEFORE the line that speaks of them, a new file whole and renamed into place, then each line behind it; both saves in one group, open before the first and closed behind the last line', [order, seen, w.groups]);
  const k = `.curator/cloud-saves/${ME}.jsonl`; const text = w.read(k); w.add(page(3)); w.write(k, text.trimEnd()); await w.go(small(w)); w.add(page(4)); w.write(k, `${w.read(k)}{"v":1,"serv`); await w.go(small(w));
  ok(w.ledger().bad === 0 && w.ledger().lines.length === 4 && w.through() === 4, 'a last line without its end is mended before anything is added: a good one gets its end, a cut one goes', [w.ledger().bad, states(w)]);
}
{
  // The disk is full, or the power goes, in the middle of a line that is put behind the others.
  for (const how of ['an error', 'a power cut']) for (const part of [0, 0.5, 1]) {
    const w = world([page(1), page(2), page(3), page(4)]); let k = 0; onAppend = (to, fh) => { if (++k !== 2) return fh; const real = fh.writeFile.bind(fh); fh.writeFile = async (t) => { await real(t.slice(0, Math.floor((t.length - 1) * part))); if (how === 'a power cut') dead = true; throw Object.assign(new Error('full'), { code: 'ENOSPC' }); }; return fh; };
    const r = await w.go(small(w)).catch(() => null); onAppend = null; dead = false; const q = await w.go(small(w)); const { lines, bad } = w.ledger();
    ok(k === 2 && (how === 'a power cut' || r.stopped?.n === 3) && !q.stopped && bad === 0 && lines.map((l) => l.n).sort().join() === '1,2,3,4' && w.through() === 4, `${how} after ${part * 100}% of a line: IT STOPS THERE, the next press mends it; every save has one line, and no other is spoiled`, [r, q, lines.map((l) => l.n), bad]);
  }
}
{
  const w = world([page(1), page(2)]); const s = small(w); const r = await w.go({ ...s, make: async (x, wh, o) => { if (x.n === 2) w.write('acme/wiki/p1.md', 'another text'); return s.make(x, wh, o); } }); const one = w.ledger().lines.filter((l) => l.n === 1);
  ok(one.length === 2 && one[1].kept === 1 && one[1].made > one[0].made && w.kept().map((k) => k.text).join() === 'gone' && w.through() === 2 && r.stopped === null, 'READ ONCE MORE AT THE END: a later save took a line of the first one away, so it is kept, with a second line for it', [one, w.kept()]);
  const v = world([page(1)]); await v.go({ ...small(v), make: async (x, wh, o) => { const g = await small(v).make(x, wh, o); g.look = async () => [{ field: 'title', line: 1, text: 't' }]; return g; } }); ok(v.ledger().lines.length === 1, 'what was missing the first time already is not written twice', states(v));
  const h = world([page(1), page(2)]); let c = 0; const g = await h.go({ ...small(h), make: async (x, wh, o) => { const y = await small(h).make(x, wh, o); if (x.n === 1) y.look = async () => { if (c++) throw Object.assign(new Error('x'), { code: 'EACCES' }); return []; }; return y; } }); ok(g.stopped && g.stopped.n === 1 && g.stopped.why === 'EACCES' && g.made.length === 2, 'the last look cannot be taken: it is said, and never passed over', g);
  let threw = 0; for (const o of [{ server: '' }, { by: null }, { by: '../x' }, { unsent: null }, { writePages: undefined }]) { try { await v.go(o); } catch { threw++; } } ok(threw === 5, 'something not handed in: it throws', threw);
  const d = world([page(1), page(2)]); const dr = await d.go(small(d, { 1: () => ({ ok: true, domain: 'acme', project: 'acme', state: 'by-setting', why: 'latest-only', files: ['acme/state/journal.jsonl'], whole: false, look: async () => [] }) })); d.write('acme/state/journal.jsonl', '{}\n');
  ok(dr.dropped === 1 && eq(dr.made.map((m) => m.n), [2]) && states(d) === '1by-setting:latest-only,2made' && d.kept().length === 0 && d.through() === 2, 'an older note his setting drops: counted, nothing kept, and IT DOES NOT HOLD THE SERVER BACK when the history with its headline is on GitHub', [dr, d.through()]);
  rmSync(d.at('acme/state/journal.jsonl')); ok(d.through() === 0, 'without that history on GitHub it does');
}
{
  const w = world([page(1), page(2), page(3)]); await w.go(small(w)); rmSync(w.at('acme/wiki/p2.md')); ok(w.through() === 1, 'he deletes a page that was never sent: its line names a file that will never be on GitHub, and the number stops there'); const r = await w.go(small(w)); const two = w.ledger().lines.filter((l) => l.n === 2);
  ok(two.map((l) => l.state).join() === 'made,deleted,left' && two[1].made === two[0].made && eq(r.left, [{ n: 2, why: 'page-gone' }]) && w.kept().map((k) => k.text).join() === page(2).body && w.read('acme/wiki/p2.md') === null && w.through() === 3 && w.ledger().bad === 0, 'SO ITS WHOLE TEXT IS KEPT: the old line is answered, a new one says `left`; the page stays deleted, and the server may let all three go', [two, r.left, w.through()]);
  const was = w.read(`.curator/cloud-saves/${ME}.jsonl`); const again = await w.go(small(w)); ok(eq(again.left, []) && w.read(`.curator/cloud-saves/${ME}.jsonl`) === was, 'said and written once');
  const v = world([page(1), page(2)]); await v.go(small(v)); rmSync(v.at('acme/wiki/p1.md')); v.saves.delete(1); await v.go(small(v)); ok(v.ledger().lines.length === 2, 'without its text here nothing is written about it: it could not be kept', states(v));
  const o = world([page(1)]); o.line({ n: 1, sha: page(1).sha, made: '2026-12-21T08:00:00.000Z', files: ['acme/wiki/gone.md'] }, OTHER); await o.go(small(o)); const d = o.ledger().lines; ok(d.map((l) => l.state).join() === 'deleted,left' && d[0].made === '2026-12-21T08:00:00.000Z' && o.through() === 1, 'also when another computer had made it: the answer names the `made` of ITS line', [d, o.through()]);
  const p = world([row(1, 'start_project', { project: 'Acme', brief: '# plan\n' })], { ticked: [] }); await p.go(); rmSync(p.at('acme/state/project.md.from-cloud')); const q = await p.go(); const l = p.ledger().lines.at(-1); ok(eq(q.left, []) && l.state === 'left' && l.why === `plan ${sha256('# plan\n')}` && p.through() === 1, 'the plan he has READ is gone from its place too: that is no page he deleted, and the line still says which plan it was', [q.left, l]);
  const planLines = p.ledger().lines.length; await p.go(); ok(p.ledger().lines.length === planLines, 'a second look at the read plan writes no extra line', p.ledger().lines.length - planLines);
}

section('§5 stops, chance, time');
{
  const build = () => { const w = world([row(1, 'start_project', { project: 'Acme', brief: '# plan\n' }), row(2, 'compile_to_wiki', { domain: 'acme', title: 'Login', summary_content: 'It costs 14 euro.' }), row(3, 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: 'a note', now_state: 'x' }, { scope: 'claude' })]); CC.setCloudDomains([], { domainsDir: w.base }); return w; };
  const wrong = []; let stops = 0;
  for (let k = 1; k < 200; k += 1) {
    const w = build(); if (!await stopped(k, () => w.go())) break; stops++; const half = w.through(); for (const d of readdirSync(w.base)) rmSync(w.at(`${d}/.write-lock`), { force: true, recursive: true });
    const lines = w.ledger().lines; const r = await w.go(); const day = w.all().filter((f) => /handoffs\/2026/.test(f)); const journal = w.read('acme/state/claude/cloud-abc123-web/journal.jsonl') || '';
    if (lines.some((l) => !l.files.every((f) => w.read(f) !== null))) wrong.push([k, 'a line before its files', lines]);
    // The page writer’s way in for the app (C11) goes on after a stop; the one here refuses, so page 2 may be `left`, whole.
    if (r.stopped || w.through() !== 3 || half > 3 || new Set(w.all().filter((f) => !f.startsWith('.')).map((f) => f.split('/')[0])).size !== 1 || day.length !== 1 || journal.trim().split('\n').length !== 1) wrong.push([k, r, w.through(), day, states(w)]);
  }
  ok(wrong.length === 0 && stops > 40, `${stops} stops, one at every write: pressed again, all three are made and proven, one brain, one note`, wrong.slice(0, 2));
}
{
  let seed = 11; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }; const wrong = []; const t0 = Date.now();
  for (let i = 0; i < 120; i++) {
    const count = 1 + rnd(8); const w = world(Array.from({ length: count }, (_, j) => page(j + 1))); const fate = Array.from({ length: count + 1 }, () => rnd(6)); const wrote = new Map();
    for (let p = 0; p < 6; p++) {
      const s = small(w, Object.fromEntries(fate.map((f, n) => [n, () => (f === 1 ? { ok: false, state: 'left', why: 'refused' } : f === 2 && p < 3 ? { ok: false, state: 'stop', why: 'locked' } : void wrote.set(n, (wrote.get(n) || 0) + 1))])));
      await w.go({ ...s, gate: async (x) => (fate[x.n] === 3 ? { ok: false, state: 'left', why: 'closed' } : YES()) }); if (rnd(4) === 0) w.line({ n: count + 5 + p, sha: 'b'.repeat(64) }, OTHER);
    }
    const last = w.ledger().lines.filter((l) => l.n <= count); if (w.through() !== count || last.length !== count || [...wrote.values()].some((x) => x !== 1) || last.some((l) => (l.state === 'made') === (fate[l.n] === 1 || fate[l.n] === 3))) wrong.push([i, w.through(), count, states(w)]);
  }
  ok(wrong.length === 0, `120 histories of six presses: each save written once and one line for it (${Date.now() - t0} ms)`, wrong.slice(0, 2));
  const w = world(Array.from({ length: 400 }, (_, i) => page(i + 1))); for (let i = 0; i < 2000; i++) appendFileSync((mkdirSync(w.at('.curator/cloud-saves'), { recursive: true }), w.at(`.curator/cloud-saves/${OTHER}.jsonl`)), L.ledgerLine({ server: 'curator-000000', n: i + 1, sha: 'c'.repeat(64), at: 'x', made: 'x', brain: ID, state: 'made', files: ['a/b.md'], kept: 0 }));
  const t1 = Date.now(); const r = await w.go(small(w)); const ms = Date.now() - t1; ok(r.made.length === 400 && ms < 30000, `400 saves beside a ledger of 2,000 lines: ${ms} ms without the writers`);
}
section('§6 found in the audit');
{
  // "Only the latest": the real store. A note that two newer MADE ones push out.
  const START = row(1, 'start_project', { project: 'Acme', brief: '# plan\n' }); const D = 'acme/state/claude/cloud-abc123-web';
  const note = (n) => row(n, 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: `head ${n}`, now_state: `words of ${n}` }, { scope: 'claude' });
  const latest = (...ns) => { const w = world([START, ...ns.map(note)], { ticked: [] }); C.setKeepHandoffs(false); return w; };
  const last = (w, n) => w.ledger().lines.filter((l) => l.n === n).reduce((a, b) => (b.made >= a.made ? b : a)).state;
  const stands = (w, text) => w.all().some((f) => w.read(f).includes(text));
  const w = latest(2); await w.go(); w.add(note(3), note(4)); const r = await w.go();
  ok(last(w, 2) === 'by-setting' && r.dropped === 1 && eq(r.made.map((m) => m.n), [3, 4]) && [3, 4].every((n) => last(w, n) === 'made') && w.through() === 4 && !stands(w, 'words of 2') && w.read(`${D}/journal.jsonl`).includes('head 2'), 'A NOTE OF AN EARLIER PRESS THAT TWO NEWER ONES PUSH OUT IS SAID TO BE DROPPED (`by-setting`), its headline is in the history', [states(w), r]);
  const one = latest(2, 3, 4); const q = await one.go(); ok(last(one, 2) === 'by-setting' && q.dropped === 1 && eq(q.made.map((m) => m.n), [1, 3, 4]) && one.kept().every((k) => k.n === 1) && one.through() === 4, 'the same in one press', [states(one), q]);
  const sent = latest(2); await sent.go(); sent.saves.clear(); sent.add(note(3), note(4)); await sent.go(); ok(last(sent, 2) === 'by-setting' && sent.through() === 4, 'also when GitHub has it and its text is no longer here', states(sent));
  const cut = async (w2) => { const f = `${D}/journal.jsonl`; w2.write(f, w2.read(f).split('\n').filter((l) => !l.includes('head 2')).join('\n')); };
  const no = latest(2); await no.go(); await cut(no); no.add(note(3), note(4)); const nr = await no.go();
  ok(last(no, 2) === 'made' && nr.dropped === 0 && no.kept().filter((k) => k.n === 2).map((k) => k.text).join() === note(2).body && no.through() === 4, 'ITS HEADLINE STANDS NOWHERE: the text is kept whole, and it is not said to be dropped', [states(no), nr]);
  const gone = latest(2); await gone.go(); await cut(gone); gone.saves.clear(); gone.add(note(3), note(4)); await gone.go(); ok(last(gone, 2) === 'made' && gone.kept().some((k) => k.n === 2 && k.text.includes('words of 2')) && gone.through() === 4, 'the same without its text here: from the file it stands in', states(gone));
  const all = latest(2); await all.go(); C.setKeepHandoffs(true); all.add(note(3), note(4)); const ar = await all.go(); ok(stands(all, 'words of 2') && last(all, 2) === 'made' && ar.dropped === 0 && all.through() === 4, 'he keeps all of them again: then nothing goes', [states(all), ar]);
  const mute = latest(2); await mute.go(); mute.write(`${D}/journal.jsonl`, mute.read(`${D}/journal.jsonl`).replace('"headline":"head 2"', '"headline":""')); mute.add(note(3), note(4)); await mute.go(); ok(last(mute, 2) === 'made' && stands(mute, 'words of 2'), 'a line in the history without a headline is none', states(mute));
  const old = latest(3, 4); await old.go(); old.add({ ...note(5), at: note(2).at }); await old.go(); ok(last(old, 3) === 'made' && last(old, 4) === 'made' && stands(old, 'words of 3') && stands(old, 'words of 4'), 'a note older than both takes nobody’s place', states(old));
  const two = latest(2); await two.go(); two.line({ n: 2, sha: note(2).sha, brain: ID, made: '2027-01-01T00:00:00.000Z', files: [`${D}/current.md`] }, OTHER); two.add(note(3), note(4)); await two.go(); const all2 = [ME, OTHER].flatMap((c) => two.ledger(c).lines).filter((l) => l.n === 2); ok(all2.reduce((a, b) => (b.made >= a.made ? b : a)).state === 'by-setting', 'another computer wrote it down too, by a clock ahead: the word that it is dropped is still the last one', all2.map((l) => [l.state, l.made]));
  const wrong = []; let stops = 0;
  for (let k = 1; k < 200; k++) {
    const s = latest(2); await s.go(); s.add(note(3), note(4)); if (!await stopped(k, () => s.go())) break; stops++;
    for (const d of readdirSync(s.base)) rmSync(s.at(`${d}/.write-lock`), { force: true, recursive: true });
    const silent = () => [2, 3, 4].filter((n) => s.ledger().lines.some((l) => l.n === n) && last(s, n) === 'made' && !stands(s, `words of ${n}`)); const before = silent(); await s.go(); if (before.length || silent().length || last(s, 2) !== 'by-setting' || s.through() !== 4) wrong.push([k, before, states(s), s.through()]);
  }
  ok(wrong.length === 0 && stops > 20, `${stops} stops, one at every write: at none is a note \`made\` whose words stand nowhere`, wrong.slice(0, 2)); C.setKeepHandoffs(true);
  C.setKeepHandoffs(false); const away = []; for (let k = 1; k < 60; k++) { const s = latest(2, 3, 4); await s.go(); await fsp.rename(s.at('acme'), s.at('other')); const was = await stopped(k, () => s.go()); if (last(s, 2) !== 'by-setting') away.push([k, states(s)]); if (!was) break; } ok(away.length === 0, 'its brain renamed after that, with a stop at every write: `by-setting` stays the last word', away.slice(0, 2)); C.setKeepHandoffs(true);
}
{
  // The first save of a brain waits.
  const start = (o) => row(1, 'start_project', { project: 'Acme', brief: '# plan\n' }, o); const ahead = (ms) => ({ at: new Date(NOW + ms).toISOString() }); const f = { brain: 'fefefefe' };
  const w = world([start(ahead(11 * 60000)), page(2), row(3, 'start_project', { project: 'Other', brief: 'o\n' }, f), page(4, f)], { ticked: [] }); w.saves.get(4).body = JSON.stringify({ domain: 'other', title: 't4', summary_content: 'text 4' }); const r = await w.go();
  ok(eq(r.waits, [{ n: 1, why: 'clock-ahead' }, { n: 2, why: 'brain-waits' }]) && eq(r.made.map((m) => m.n), [3, 4]) && r.left.length === 0 && w.through() === 4, 'THE FIRST SAVE OF A BRAIN WAITS FOR THE CLOCK: the later ones of that brain wait behind it, another brain goes on', [r, states(w)]);
  const n = w.ledger().lines.length; await w.go(); const same = w.ledger().lines.length === n; w.clock += 6 * 60000; const q = await w.go(); ok(same && eq(q.made.map((m) => m.n), [1, 2]) && q.waits.length === 0 && w.through() === 4 && !states(w).includes('never'), 'once it is made, they are', [q, states(w)]);
  const v = world([page(2)], { ticked: [] }); v.line({ n: 1, sha: start().sha, state: 'waits', why: 'clock-ahead', kept: 1, files: [] }, OTHER); const z = await v.go(); ok(eq(z.waits, [{ n: 2, why: 'brain-waits' }]), 'also when the save that waits lies on another computer', [z, states(v)]);
  const u = world([page(1)], { ticked: [] }); const never = await u.go(); ok(eq(never.left, [{ n: 1, why: 'never-started' }]), 'no save of that brain waits: never started, as before', never);
  const m = world([page(3), page(4, f)], { ticked: [] }); m.line({ n: 1, sha: 'a'.repeat(64), state: 'waits', why: 'clock-ahead', kept: 1, files: [], brain: 'fefefefe' }, OTHER); const mr = await m.go(); ok(eq([mr.left, mr.waits], [[{ n: 3, why: 'never-started' }], [{ n: 4, why: 'brain-waits' }]]), 'a save of ANOTHER brain that waits is no reason', mr);
  const x = world([start(), row(2, 'start_project', { project: 'Acme', brief: '# next\n' }, ahead(11 * 60000)), page(3)], { ticked: [] }); const xr = await x.go(); ok(eq([xr.made.map((q2) => q2.n), xr.waits.map((q2) => q2.n)], [[1], [2, 3]]), 'also behind a second start in a brain that is there', xr);
  const y = world([start()], { ticked: [] }); await y.go(); y.add(row(2, 'start_project', { project: 'Acme', brief: '# next\n' }), page(3)); y.write(`.curator/cloud-saves/${OTHER}.jsonl`, `${JSON.stringify({ v: 9, server: SERVER, n: 2, state: 'new' })}\n`); const yr = await y.go(); ok(eq(yr.waits, [{ n: 2, why: 'line-not-understood' }, { n: 3, why: 'brain-waits' }]), 'and behind one of which a newer app wrote a line', yr);
}
{
  // Renamed, before the backup.
  const build = async () => { const w = world([row(1, 'start_project', { project: 'Acme', brief: '# plan\n' }), page(2), row(3, 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: 'h', now_state: 'x' }, { scope: 'claude' })], { ticked: [] }); await w.go(); return w; };
  const move = (w, a, b) => fsp.rename(w.at(a), w.at(b)); const w = await build(); await move(w, 'acme', 'acme-new'); const stuck = w.through(); const r = await w.go();
  ok(stuck === 0 && r.left.length === 0 && !states(w).includes('left') && w.through() === 3 && eq(w.ledger().lines.filter((l) => l.n === 1).at(-1).why, `plan ${sha256('# plan\n')}`), 'HE RENAMED THE BRAIN BEFORE THE BACKUP: found again by its id, its lines name the new paths, nothing is `left`', [r, states(w), w.through()]);
  await move(w, 'acme-new', 'third'); w.write('acme/wiki/log.md', 'another brain\n'); const again = await w.go(); ok(again.left.length === 0 && w.through() === 3, 'a second time, and something else has the old name', [again, w.through()]);
  const summary = w.all().find((f) => /third\/wiki\/summaries\/t2/.test(f)); rmSync(w.at(summary)); const del = await w.go(); ok(eq(del.left, [{ n: 2, why: 'page-gone' }]) && w.through() === 3, 'and a page he deletes after that is still one he deleted', [del, states(w)]);
  const v = world([page(1)]); v.write('acme/CLAUDE.md', `---\ncloud_brain: ${ID}\n---\n`); const s = small(v); await v.go({ ...s, make: async (...a) => ({ ...(await s.make(...a)), look: async () => [{ field: 'title', line: 1, text: 'kept words' }] }) }); await move(v, 'acme', 'n'); await v.go(small(v)); const l = v.ledger().lines.at(-1);
  ok(l.state === 'made' && l.kept === 1 && v.kept().at(-1).made === l.made && v.kept().at(-1).text === 'kept words' && v.through() === 1, 'its kept lines come with it', [states(v), v.kept()]);
  const kept = `.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`; const again2 = async (how) => { const t = world([page(1)]); t.write('acme/CLAUDE.md', `---\ncloud_brain: ${ID}\n---\n`); const u = small(t); await t.go({ ...u, make: async (...a) => ({ ...(await u.make(...a)), look: async () => [{ field: 'title', line: 1, text: 'one' }, { field: 'title', line: 2, text: 'two' }] }) }); t.write(kept, how(t.read(kept))); await move(t, 'acme', 'n'); const r2 = await t.go(small(t)); return { t, r2, l: t.ledger().lines.at(-1) }; };
  const hole = await again2((x) => `${x.split('\n')[0]}\n`); ok(hole.l.state === 'made' && hole.t.kept().at(-1).field === 'body' && hole.t.kept().at(-1).text === page(1).body, 'one of its kept lines is missing: the whole text takes their place, a hole is never written down as whole', hole.t.kept());
  const forgot = await again2((x) => deletedTexts(x, '2026-12-23T00:00:00.000Z')); ok(forgot.l.state === 'made' && forgot.l.kept === 0 && !forgot.t.read(kept).includes('"text"') && forgot.t.through() === 1, 'kept texts he deleted do not come back', [forgot.l, forgot.t.read(kept)]);
  const c = await build(); await move(c, 'acme', 'x'); c.write('y/CLAUDE.md', c.read('x/CLAUDE.md')); const cr = await c.go(); ok(cr.left.length === 2 && c.kept().some((k) => k.n === 2 && k.field === 'body'), 'two folders with its id: nobody can say which, so the texts are kept', [cr, states(c)]);
  if (process.getuid?.() !== 0 && process.platform !== 'win32') { const e = await build(); await move(e, 'acme', 'x'); e.write('shut/CLAUDE.md', 'x'); chmodSync(e.at('shut/CLAUDE.md'), 0); const er = await e.go(); chmodSync(e.at('shut/CLAUDE.md'), 0o600); ok(eq(er.stopped, { n: 1, why: 'brain-unreadable', where: 'shut' }) && !states(e).includes('left'), 'a brain that cannot be read may be the one: nothing is written off', er); }
}
{
  const w = world([page(1), page(2)]); await w.go(small(w)); rmSync(w.at('acme/wiki/p1.md')); w.half = true; const was = states(w); const r = await w.go(small(w)); ok(eq(r.stopped, { n: null, why: 'put-back-unfinished' }) && states(w) === was, 'a putting back that was stopped is finished first: its pages are away, and nobody deleted them', r);
  const o = world([page(1), page(2)]); o.line({ n: 1, sha: 'c'.repeat(64) }); const q = await o.go(small(o)); ok(eq(q.waits, [{ n: 1, why: 'two-texts' }]) && eq(q.made.map((m) => m.n), [2]), 'another text under its number: said, not passed over', q);
  rmSync(o.at('acme/wiki/p2.md')); const f = `.curator/cloud-saves/${ME}.jsonl`; const text = o.read(f); await o.go(small(o)); ok(!o.ledger().lines.some((l) => l.n === 1 && l.state !== 'made') && o.read(f) !== text, 'and its line is not answered when its page is gone', states(o));
  const p2 = world([page(1)]); p2.line({ n: 1, sha: 'c'.repeat(64), state: 'waits', why: 'clock-ahead', kept: 1, files: [] }); const pr = await p2.go(small(p2)); ok(pr.made.length === 0 && eq(pr.waits, [{ n: 1, why: 'two-texts' }]), 'not made either when that other one waits', pr);
  const k = world([page(1)]); const late = '2027-01-01T00:00:00.000Z'; k.write(`.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`, L.keptLines({ server: SERVER, n: 1, made: late }, [{ field: 'title', line: 1, text: 'old try' }])); await k.go(small(k)); ok(k.ledger().lines[0].made > late, 'a try that left only its kept lines behind: the next one is named later', k.ledger().lines[0]);
}
{
  // Wrong versions that passed before.
  const w = world([page(1), page(2)]); await w.go(small(w)); const real = fsp.lstat; const shut = async (code, only, fn) => { fsp.lstat = async (f, ...a) => { if (String(f).endsWith(only)) throw Object.assign(new Error(code), { code }); return real(f, ...a); }; syncBuiltinESMExports(); try { return await fn(); } finally { fsp.lstat = real; syncBuiltinESMExports(); } };
  const a = await shut('EACCES', 'p1.md', () => w.go(small(w))); ok(eq(a.stopped && [a.stopped.n, a.stopped.why], [1, 'EACCES']) && !states(w).includes('left'), 'a page that cannot be looked at is not "gone"', a);
  const s = world([page(1), page(2), page(3)]); const m = small(s); const r = await s.go({ ...m, make: async (x, wh, o) => { if (x.n === 2) s.write('acme/wiki/p1.md', 'another'); if (x.n === 3) return { ok: false, state: 'stop', why: 'locked' }; return m.make(x, wh, o); } }); ok(r.stopped.n === 3 && s.kept().map((k) => `${k.n}${k.text}`).join() === '1gone', 'the last look comes also after a stop', [r, s.kept()]);
  const n = world([page(1), page(2)]); n.write(`.curator/cloud-saves/${OTHER}.jsonl`, `${JSON.stringify({ v: 9, server: SERVER, n: 1, state: 'new' })}\n`); const t = await n.go(small(n)); ok(eq(t.waits, [{ n: 1, why: 'line-not-understood' }]) && eq(t.made.map((x) => x.n), [2]) && !states(n).startsWith('1'), 'a line of a newer app about a save: it is not made here', t);
  const b = world([page(1)]); await b.go(small(b)); rmSync(b.at('acme/wiki/p1.md')); let half = 0; onRename = (to) => { if (/cloud-saves\/[^/]+\.jsonl$/.test(to.split(path.sep).join('/'))) half++; }; await b.go(small(b)); onRename = null; ok(half === 1 && states(b) === '1made,1deleted,1left:page-gone', 'the answers and the new line in ONE writing', [half, states(b)]);
  const c = world([row(1, 'save_working_state', { headline: 'x', tasks: [{ id: 'T-001', state: 'done' }] }, { scope: 'claude' })]); mkdirSync(c.at('acme/state/claude/cloud-abc123-web/current.md'), { recursive: true }); C.setKeepHandoffs(false); const h = await c.go(small(c)); C.setKeepHandoffs(true); ok(eq([h.stopped?.why, c.log.length], ['handoff-unreadable', 0]), 'the note before this one cannot be opened: nothing is written over it', h);
  const d = world([page(1)]); d.write('.curator/cloud/abcdef01.json', '{"cut'); const g = await d.go({ ...small(d), gate: async () => ({ ok: false, state: 'left', why: 'not-ticked' }) }); ok(eq(g.stopped, { n: 1, why: 'settings-unreadable', where: '.curator/cloud/abcdef01.json' }) && states(d) === '', 'settings that cannot be read may hold the tick: no verdict', g);
  const e = world([row(1, 'save_working_state', { headline: 'x' }, { scope: 'claude' })]); const i = await e.go(small(e)); ok(i.stopped?.why === 'brain-gone' && !existsSync(e.at('acme')), 'the folder of a brain that went in this moment is not made by the lock', i);
  const j = world([page(1)]); rmSync(j.base, { recursive: true }); const x = await j.go(small(j)); ok(eq(x.stopped, { n: null, why: 'no-folder' }) && !existsSync(j.base), 'the drive is not connected: nothing is made', x);
  const y = world([row(1, 'save_working_state', { headline: 'x' }, { scope: 'claude' })]); mkdirSync(y.at('acme')); let z = 0; const mv = await y.go({ ...small(y), gate: async () => ({ ok: true, domain: z++ ? 'moved' : 'acme', project: 'p', notKept: [] }) }); ok(mv.stopped?.why === 'brain-moved' && y.log.length === 0, 'renamed between the gate and the lock: the lock is on the other one', mv);
  const u = world([page(1), page(2)]); const at = await u.go({ ...small(u), until: u.clock }); ok(at.more && at.made.length === 0 && at.rest === 2 && u.log.length === 0, 'the time is up: not one more', at);
}

section('§7 found in the second audit');
{
  // The file that was not read may be the one in which he took the tick away, or turned all of it off.
  const cut = '.curator/cloud/ffff01.json';
  const w = world([page(1)]); w.write('acme/CLAUDE.md', `---\ncloud_brain: ${ID}\n---\n`); w.write(cut, '{"v":1,"on":tr'); const r = await w.go();
  ok(eq(r.stopped, { n: 1, why: 'settings-unreadable', where: cut }) && states(w) === '' && !existsSync(w.at('acme/wiki')), 'THE SETTINGS OF ANOTHER COMPUTER CANNOT BE READ: no yes from the older ones, nothing is made', [r, states(w)]);
  const o = world([page(1)]); rmSync(o.at('.curator/cloud'), { recursive: true }); o.write(cut, '{"v":1,"on":tr'); const q = await o.go(small(o)); ok(eq(q.stopped, { n: 1, why: 'settings-unreadable', where: cut }), 'also when it is the only file: nobody knows, so not "not set up"', q);
  const d = world([page(1)]); mkdirSync(d.at(cut), { recursive: true }); ok((await d.go(small(d))).stopped?.why === 'settings-unreadable', 'also one that cannot be opened at all');
  // Unticked on another computer, before this one made the brain; its settings come with a later backup.
  const k = world([row(1, 'start_project', { project: 'Acme', brief: '# plan\n' })], { ticked: ['work'] }); const known = CC.readCloudSettings(); await new Promise((res) => { setTimeout(res, 40); }); await k.go(); const ticked = CC.readCloudSettings().domains;
  k.write(cut, JSON.stringify({ ...known, domains: [], by: 'ffff01', at: new Date(Date.parse(known.at) + 30).toISOString() })); ok(eq(ticked, ['acme', 'work']) && eq(CC.readCloudSettings().domains, ['acme']), 'THE TICK OF A BRAIN THE APP MAKES says nothing about another one: what he unticked before that on another computer stays unticked, and the new brain ticked', [ticked, CC.readCloudSettings().domains]);
  const b = world([page(1)]); const own = `.curator/cloud/${readdirSync(b.at('.curator/cloud'))[0]}`; b.write(own, `\ufeff${b.read(own)}`); const no = async () => ({ ok: false, state: 'left', why: 'not-ticked' }); const br = await b.go({ ...small(b), gate: no }); ok(br.stopped === null && eq(br.left, [{ n: 1, why: 'not-ticked' }]), 'a byte order mark is no damage', br);
}
{
  // Kept lines, one of them lost, then he deletes their texts, then he renames the brain.
  const kept = `.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`;
  const run = async (how) => { const t = world([page(1)]); t.write('acme/CLAUDE.md', `---\ncloud_brain: ${ID}\n---\n`); const u = small(t); await t.go({ ...u, make: async (...a) => ({ ...(await u.make(...a)), look: async () => [{ field: 'title', line: 1, text: 'one' }, { field: 'title', line: 2, text: 'two' }] }) }); t.write(kept, deletedTexts(how(t.read(kept)), '2026-12-23T00:00:00.000Z')); const before = t.through(); await fsp.rename(t.at('acme'), t.at('renamed')); await t.go(small(t)); return { t, before }; };
  const h = await run((x) => `${x.split('\n')[0]}\n`); ok(h.before === 0 && h.t.kept().some((k) => k.field === 'body' && k.text === page(1).body), 'A LINE WAS LOST BEFORE HE DELETED THE KEPT TEXTS: renaming the brain makes no proof of it, the whole text is kept', [h.before, h.t.through(), h.t.read(kept)]);
  const u = await run((x) => `${x}{"cut\n`); ok(u.before === 0 && u.t.through() === 0, 'and one that could not be read stays a doubt', [u.before, u.t.through()]);
}
{
  const START = row(1, 'start_project', { project: 'Acme', brief: '# plan\n' });
  const note = (n) => row(n, 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: `head ${n}`, now_state: `words of ${n}` }, { scope: 'claude' });
  const stands = (w, text) => w.all().some((f) => w.read(f).includes(text)); const LATE = '2027-01-01T00:00:00.000Z';
  const latest = async (...ns) => { const w = world([START, ...ns.map(note)], { ticked: [] }); C.setKeepHandoffs(false); await w.go(); return w; };
  // Its line was written by a computer whose clock ran ahead.
  const w = await latest(2); const f = `.curator/cloud-saves/${ME}.jsonl`; const mine = w.read(f).split('\n').filter(Boolean); w.write(f, `${mine.filter((l) => JSON.parse(l).n !== 2).join('\n')}\n`); w.line({ ...JSON.parse(mine.find((l) => JSON.parse(l).n === 2)), made: LATE }, OTHER);
  C.setKeepHandoffs(true); await fsp.rename(w.at('acme'), w.at('acme-new')); CC.setCloudDomains(['acme-new']); w.add(note(3), note(4)); const r = await w.go();
  ok(eq(r.made.map((m) => m.n), [3, 4]) && stands(w, 'words of 2') && w.through() === 4, 'ITS LINE IS FROM A CLOCK AHEAD, the brain is renamed, two newer notes push it out: its text is kept', [r, states(w), w.through()]);
  // A line of another computer that only waited, by the same clock.
  const v = world([START, note(2)], { ticked: [] }); C.setKeepHandoffs(false); v.line({ n: 2, sha: note(2).sha, state: 'waits', why: 'clock-ahead', kept: 1, files: [], made: LATE }, OTHER); await v.go(); C.setKeepHandoffs(true); v.add(note(3), note(4)); await v.go(); ok(stands(v, 'words of 2'), 'the same when it had only waited there', states(v));

  // A newer note that comes to nothing pushes nobody out.
  const bad = { ...note(4), body: '{not json' }; const e = await latest(2, 3); const last = (x, n) => x.ledger().lines.filter((l) => l.n === n).at(-1).state;
  e.add(bad); const er = await e.go(); ok(er.dropped === 0 && last(e, 2) === 'made' && last(e, 4) === 'left', 'A DAMAGED NOTE: nothing is said to be dropped for it', [er, states(e)]);
  C.setKeepHandoffs(true); e.add(note(5)); await e.go(); ok(stands(e, 'words of 2') && stands(e, 'words of 3'), 'and he keeps all of them again: the next one pushes none out unkept', states(e));
  // Said to be dropped, and then the newer one was not written: a stop there, or the store says no.
  const s = await latest(2, 3); s.add(note(4)); await s.go({ make: async () => ({ ok: false, state: 'stop', why: 'io' }) }); const said = last(s, 2); C.setKeepHandoffs(true); await s.go(); ok(said === 'by-setting' && stands(s, 'words of 2') && s.through() === 4, 'let go for a note that was then not written, and he keeps all again: its text is kept after all', [said, states(s), s.through()]);
  const g = await latest(2, 3, 4); C.setKeepHandoffs(true); g.saves.clear(); g.add(note(5)); await g.go(); ok(last(g, 2) === 'by-setting' && stands(g, 'words of 3') && g.through() === 5, 'one that two newer ones did push out stays dropped', states(g)); C.setKeepHandoffs(false);
  const t = await latest(2, 3); t.add(note(4)); await t.go({ make: async () => ({ ok: false, state: 'stop', why: 'io' }) }); const tr = await t.go(); ok(tr.dropped === 0 && states(t).split('by-setting').length === 2 && t.through() === 4, 'still "only the latest": it is said once', [tr, states(t)]);
  C.setKeepHandoffs(true);
}
{
  const w = world([page(1), page(2)]); w.write(`.curator/cloud-saves/${OTHER}.jsonl`, `\ufeff${JSON.stringify({ v: 9, server: SERVER, n: 1, state: 'new' })}\n`); const r = await w.go(small(w));
  ok(eq(r.waits, [{ n: 1, why: 'line-not-understood' }]) && eq(r.made.map((x) => x.n), [2]), 'the line of a newer app behind a byte order mark: not made a second time', r);
}
{
  const ahead = new Date(NOW + 11 * 60000).toISOString();
  const w = world([page(1, { at: ahead })]);
  const r1 = await w.go();
  CC.writeCloudRemoved({ domainsDir: w.base });
  const r2 = await w.go();
  w.clock += 6 * 60000;
  const r3 = await w.go();
  ok(eq(r1.waits, [{ n: 1, why: 'clock-ahead' }]) && eq(r2.waits, [{ n: 1, why: 'clock-ahead' }]) && r2.stopped === null
    && r3.stopped === null && eq(r3.left, [{ n: 1, why: 'not-set-up' }]) && w.kept().some((k) => k.n === 1 && k.text === page(1, { at: ahead }).body) && w.through() === 1,
    'a save that waited for its time, then the server is removed: keeps waiting until its time, then put aside with its whole text kept (no not-set-up stop)', [r1, r2, r3, states(w)]);
}
done();

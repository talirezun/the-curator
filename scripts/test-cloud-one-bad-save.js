#!/usr/bin/env node
/**
 * test-cloud-one-bad-save.js: ONE save that cannot be made is put aside, and never stops the ones after it.
 *
 *   §1  the server refuses a name no computer can hold, before it promises anything
 *   §2  at home: a name too long, a folder in the way, a text that throws. Put aside whole, nothing half made, once
 *   §3  what is the COMPUTER's reason stops as before, and nothing is put aside
 *   §4  stopped anywhere
 *   §5  the whole way: the built server, a bare repository, two computers
 *
 * The real record, gate, writers, copies for Undo and ledger, in a temporary folder. "Nothing half made" is asked in a dumb way:
 * the folder is compared, file by file, with one that never had the bad save. Offline, invented data.
 */
import fsp from 'node:fs/promises';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

/** `fault(name, path)` → an error to throw, or nothing. `ops`: which write the program dies at (stopAt). */
let fault = null, stopAt = 0, ops = 0, dead = false;
for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir']) {
  const real = fsp[k];
  fsp[k] = async (...a) => {
    const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 0);
    if (!reads && (dead || (stopAt && ++ops === stopAt))) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); }
    const err = !reads && fault ? fault(k, String(k === 'rename' ? a[1] : a[0])) : null; if (err) throw err;
    return real(...a);
  };
}
syncBuiltinESMExports();

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
console.error = console.warn = () => {};
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-one-bad-'))); for (const d of ['user', 'logs']) mkdirSync(path.join(T, d));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'), CURATOR_NO_OPEN: '1' });
const S = await import('../src/brain/cloud-save-shape.js'); const C = await import('../src/brain/config.js'); const CC = await import('../src/brain/cloud-config.js');
const P = await import('../src/brain/paths.js'); const W = await import('../src/brain/working-state.js'); const L = await import('../src/brain/cloud-ledger.js');
const { openUnsent } = await import('../src/brain/cloud-unsent.js'); const { makeAll } = await import('../src/brain/cloud-fold.js'); const { makeSave } = await import('../src/brain/cloud-make.js');
const { lookList, lookOne } = await import('../src/brain/cloud-look.js'); const { listHealthChanges, domainUndoDir } = await import('../src/brain/health-undo.js');
const { createDomain } = await import('../src/brain/files.js'); const { compileForApp } = await import('../mcp/tools/compile.js'); const { createStorageAdapter } = await import('../mcp/storage/local.js');

const SERVER = 'curator-abc123', ME = W.installId(), ID = 'deadbeef', T0 = Date.parse('2026-12-20T10:00:00Z'), NOW = Date.parse('2026-12-24T10:00:00Z');
const sha256 = (b) => createHash('sha256').update(b).digest('hex'); const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const failing = (code) => Object.assign(new Error(`${code}: it did not work, open 'x'`), { code });
const LONG = `concepts/${'a'.repeat(270)}.md`;
const START = ['start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }];
const PAGE = (title, pages = []) => ['compile_to_wiki', { domain: 'acme', title, summary_content: `The text of ${title}.`, additional_pages: pages.map((p) => ({ path: p, content: `# ${title}\n\nWords of ${title}.` })) }];
const NOTE = (headline) => ['save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline, now_state: `state of ${headline}` }, { scope: 'claude' }];
const PLAN = (text) => ['save_project_brief', { domain: 'acme', text, base_saved_at: 'x' }];
let worlds = 0;
async function world(...saves) {
  const base = path.join(T, `w${++worlds}`); mkdirSync(base); C.__setDomainsDirOverride(base); process.env.CURATOR_TEST_DOMAINS_DIR = base; C.setKeepHandoffs(true);
  rmSync(P.getCloudUnsentDir(), { recursive: true, force: true });
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: [] }, { domainsDir: base });
  const w = {
    base, n: 0, at: (p) => path.join(base, ...p.split('/')), write(p, t) { mkdirSync(path.dirname(w.at(p)), { recursive: true }); writeFileSync(w.at(p), t); },
    read: (p) => (existsSync(w.at(p)) ? readFileSync(w.at(p), 'utf8') : null),
    unsent: () => openUnsent({ dir: P.getCloudUnsentDir(), base, installId: ME }),
    async add(...list) { for (const [tool, args, o = {}] of list) { const n = ++w.n, body = JSON.stringify(args); await w.unsent().keep(SERVER, [{ n, at: new Date(T0 + n * 60000).toISOString(), app: 'claude', tool, brain: ID, project: 'acme', scope: null, body, sha: sha256(`${tool}\n${ID}\n${body}`), ...o }]); } return w; },
    press: (o = {}) => makeAll({ server: SERVER, by: ME, unsent: w.unsent(), writePages: (a, x) => compileForApp(a, createStorageAdapter({ domainsPath: base }), x), now: () => NOW, ...o }),
    lines: () => L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '').lines, states: () => w.lines().map((l) => `${l.n}${l.state}`).join(),
    all: () => readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => !f.split('/').some((p) => p.startsWith('.')) && statSync(w.at(f)).isFile()).sort(),
    /** His folder, file by file, without the app's own dot files. */
    tree: () => Object.fromEntries(w.all().map((f) => [f, w.read(f)])),
    kept: (n) => { const dir = w.at('.curator/cloud-saves/kept'); return (existsSync(dir) ? readdirSync(dir) : []).flatMap((f) => L.readKept(readFileSync(path.join(dir, f), 'utf8')).lines).filter((k) => k.n === n); },
    through() { const on = readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')); const texts = (re) => on.filter((f) => re.test(f)).map((f) => w.read(f)); return L.throughOf({ ledgers: texts(/^\.curator\/cloud-saves\/[^/]+\.jsonl$/), kept: texts(/^\.curator\/cloud-saves\/kept\/[^/]+\.jsonl$/), onGitHub: on, notSent: [], settled: 0 }, SERVER); },
  };
  return w.add(...saves);
}
/** As cloud-backup.js begins its press when GitHub has nothing of it: what is half is put back first, then a group that was left open, then the rest. */
async function begin(w) { const u = w.unsent(); if (await u.unfinished()) await u.putBack(); await u.sent(SERVER, new Set()); await u.putBack(); return u; }
/** Put aside as a left-out save is: one line `left`, the whole text kept, nothing of it in his folder; Look has it with its text. */
async function isAside(w, n) {
  const mine = w.lines().filter((l) => l.n === n), save = (await w.unsent().list()).find((e) => e.n === n)?.save; const one = await lookOne(SERVER, n), row = (await lookList()).saves.find((s) => s.n === n);
  return mine.length === 1 && mine[0].state === 'left' && mine[0].files.length === 0 && w.kept(n).some((k) => k.field === 'body' && k.text === save.body && k.made === mine[0].made) && eq(one.whole, JSON.parse(save.body)) && row.state === 'left' && row.back === false && row.undo === null;
}

section('§1 the server');
{
  const check = (p) => S.checkPages({ title: 't', summary_content: 'x', additional_pages: [{ path: p, content: 'y' }] });
  const no = check(LONG), max = S.LIMITS.nameBytes;
  ok(no?.reason === 'bad-page' && /shorter name/.test(no.words) && no.words.includes(String(max)) && no.words.length < 220, 'a page name of 270 signs is refused, in one sentence that says what to do', no);
  ok(max >= 60 && check(`concepts/${'a'.repeat(max)}.md`) === null && check(`entities/${'a'.repeat(max + 1)}.md`)?.reason === 'bad-page', 'the longest one goes, one sign more does not', max);
  // What worked before goes on working: Backup cuts the name of its own copy, and the copies for Undo have names of their own.
  { const p = `concepts/${'a'.repeat(max)}.md`, w = await world(START, PAGE('One', [p])); await w.press(); await w.add(['compile_to_wiki', { domain: 'acme', title: 'Two', summary_content: 'Kilns.', additional_pages: [{ path: p, content: '# Clay\n\n## Firing\n\n- Stoneware is fired at 1240 degrees.' }] }]); const r = await w.press(), text = w.read(`acme/wiki/${p}`) || '';
    ok(max + '.md'.length === 255 && r.made.length === 1 && /Words of One/.test(text) && /1240 degrees/.test(text) && (await listHealthChanges('acme')).some((c) => c.kind === `cloud ${SERVER} 3`), 'the longest a disk holds is the longest that goes: made at home, added to, with its copy for Undo', [max, r, text.length]); }
  ok(S.nameTooLong?.('č'.repeat(max / 2)) === false && S.nameTooLong?.('č'.repeat(max / 2 + 1)) === true && S.nameTooLong?.('🙂'.repeat(max / 4 + 1)) === true, 'counted in BYTES: č is two, an emoji four');
  // Every other name that becomes a file or a folder is cut by its own rule: with the worst that comes through, none is over the number.
  const worst = ['č'.repeat(60), '🙂a'.repeat(20), 'a'.repeat(60), `x${'-é'.repeat(29)}`, 'ﬃ'.repeat(60)];
  ok(worst.every((x) => [S.brainSlug(x), S.projectSlug(x), S.scopeSlug(x.repeat(5))].every((slug) => slug === null || Buffer.byteLength(slug) <= 64)), 'brain, project and scope', worst.map((x) => S.brainSlug(x)));
  const w = await world(START, ['compile_to_wiki', { domain: 'acme', title: 'č🙂x'.repeat(50), summary_content: 'x', source_text: 'The source.' }]); const r = await w.press();
  ok(r.made.length === 2 && w.all().every((f) => f.split('/').every((p) => Buffer.byteLength(p) <= 100)), 'the longest title: its summary and its source have short names', w.all().filter((f) => f.length > 60));
}

section('§2 at home');
{
  const good = [START, PAGE('One', ['concepts/one.md']), PAGE('Two', ['concepts/one.md', 'entities/two.md'])], behind = [PAGE('Five', ['concepts/one.md', 'concepts/five.md']), NOTE('a note behind it')];
  const clean = await world(...good, PAGE('Bad'), ...behind); await clean.unsent().undone(SERVER, 4); await clean.press(); const want = clean.tree();
  const w = await world(...good, PAGE('Bad', [LONG]), ...behind); const r = await w.press();
  ok(r.stopped === null && eq(r.made.map((m) => m.n), [1, 2, 3, 5, 6]) && eq(r.left.map((l) => l.n), [4]), 'A PAGE NAME OF 270 SIGNS: three before it and two behind it are made', [r.stopped, r.made.map((m) => m.n), r.left]);
  ok(await isAside(w, 4), 'it is put aside: its whole text is kept, and Look shows it with the text', w.states());
  ok(eq(Object.keys(w.tree()), Object.keys(want)) && eq(w.tree(), want), 'his folder is, file by file, one that never had it', Object.keys(w.tree()).filter((f) => w.tree()[f] !== want[f]));
  ok(w.through() === 6, 'the server may let all six go: nothing holds it back', w.through());
  const was = [w.tree(), w.states()]; const again = await w.press(); ok(again.stopped === null && !again.made.length && !again.left.length && eq([w.tree(), w.states()], was), 'the second press makes nothing and writes nothing', again);
}
/** How a save can be impossible: → what stands in the way (a function of the world), and the bad save. */
const WAYS = {
  'a folder stands where its page should be': [(w) => mkdirSync(w.at('acme/wiki/concepts/bad.md/inside'), { recursive: true }), PAGE('Bad', ['concepts/good.md', 'concepts/bad.md', 'concepts/last.md'])],
  'a folder stands where the plan should be': [(w) => { rmSync(w.at('acme/state/project.md.from-cloud'), { force: true }); mkdirSync(w.at('acme/state/project.md.from-cloud')); }, PLAN('# another plan\n')],
  'a file stands where the folder of its scope should be': [(w) => w.write('acme/state/claude', 'mine'), NOTE('nowhere')],
  'a folder stands where the history of its scope should be': [(w) => mkdirSync(w.at('acme/state/claude/cloud-abc123-web/journal.jsonl'), { recursive: true }), NOTE('nowhere')],
  'a folder stands where the note should be': [(w) => mkdirSync(w.at(`acme/state/claude/cloud-abc123-web/current.md`), { recursive: true }), NOTE('nowhere')],
  ...(process.platform === 'win32' ? {} : { 'his page is a link': [(w) => { w.write('acme/mine.md', 'mine'); symlinkSync(w.at('acme/mine.md'), w.at('acme/wiki/concepts/bad.md')); }, PAGE('Bad', ['concepts/good.md', 'concepts/bad.md'])] }),
};
for (const [name, [bar, bad]] of Object.entries(WAYS)) {
  const w = await world(START, PAGE('One', ['concepts/one.md'])); await w.press(); bar(w); const before = w.tree();
  await w.add(bad); const r = await w.press(); const after = w.tree(); await w.add(PAGE('Behind', ['concepts/behind.md'])); const q = await w.press();
  ok(r.stopped === null && eq(r.left.map((l) => l.n), [3]) && await isAside(w, 3) && eq(after, before) && q.stopped === null && eq(q.made.map((m) => m.n), [4]), `${name}: put aside, his folder as before, the next one is made`, [r.stopped, r.left, q.stopped, w.states(), Object.keys(after).filter((f) => after[f] !== before[f])]);
}
{
  const throwing = (saves, make) => async (s, ...a) => { if (saves(s)) { const r = await makeSave(s, ...a); if (r.ok) throw make(); } return makeSave(s, ...a); };
  for (const [name, err] of [['a TypeError', () => new TypeError('x is not iterable')], ['an error without a code', () => new Error('no such form')]]) for (const [what, save] of [['pages', PAGE('Bad', ['concepts/one.md', 'concepts/bad.md'])], ['a note', NOTE('bad')], ['a plan', PLAN('# bad')]]) {
    const w = await world(START, PAGE('One', ['concepts/one.md'])); await w.press(); const before = w.tree(); await w.add(save); const make = throwing((s) => s.body === JSON.stringify(save[1]), err);
    const r = await w.press({ make }); const after = w.tree(); await w.add(PAGE('Behind')); const q = await w.press({ make });
    ok(eq(r.left.map((l) => l.n), [3]) && await isAside(w, 3) && eq(after, before) && eq(q.made.map((m) => m.n), [4]), `its text makes the writer throw (${name}, ${what}), an ordinary one is made: put aside, nothing half made, nothing of the trial left`, [r.stopped, r.left, q.stopped, Object.keys(after).filter((f) => after[f] !== before[f])]);
  }
  const w = await world(START, PAGE('One')); await w.press(); const before = w.tree(); await w.add(PAGE('Two', ['concepts/two.md']), PAGE('Three'));
  const r = await w.press({ make: throwing(() => true, () => new TypeError('the program is broken')) });
  ok(r.stopped?.n === 3 && !r.left.length && w.states() === '1made,2made' && eq(w.tree(), before), 'EVERY save makes it throw: that is the program, not the save. It stops, nothing is put aside, nothing of the trial stays', [r.stopped, r.left, w.states()]);
  const q = await w.press(); ok(eq(q.made.map((m) => m.n), [3, 4]), 'and with a whole program both are made', q);
}
{
  const bar = (k, f) => (/project\.md\.from-cloud$/.test(f) && k === 'rename' ? failing('EISDIR') : null);
  const v = await world(START); fault = bar; const back = []; const r = await v.press({ onBack: async (saves) => { back.push(...saves.map((s) => s.n)); } }); fault = null;
  ok(eq(r.left.map((l) => l.n), [1]) && eq(v.all(), []) && !existsSync(v.at('acme')) && eq(back, [1]), 'the first save of a brain: the brain it began is gone again, and the caller hears it, for the tick', [r, v.all(), back]);
}
{
  // Another computer wrote that it waits; or this one did. Put aside, the last word is `left`, with the text.
  const w = await world(START); await w.press(); await w.add(PAGE('Bad', [LONG])); await w.press({ now: () => T0 - 3600000 }); const waited = w.states(); const r = await w.press();
  const last = w.lines().filter((l) => l.n === 2).at(-1); ok(waited === '1made,2waits' && r.stopped === null && last.state === 'left' && w.kept(2).some((k) => k.made === last.made) && w.through() === 2, 'one that waited first is put aside like any other', [waited, r, w.states()]);
  const h = await world(START); await h.press(); await h.add(PAGE('Bad', [LONG])); await h.press(); ok((await listHealthChanges('acme')).every((c) => c.kind !== `cloud ${SERVER} 2`), 'no copy for Undo of something that is not there');
}

{
  // One that waited has its line and its kept text, and the server may have let it go. A press that stops at it takes neither away, wherever it is killed.
  const broken = async (s, ...a) => { const r = await makeSave(s, ...a); if (s.n > 1 && r.ok) throw new TypeError('the program is broken'); return r; };
  const build = async () => { const w = await world(START); await w.press(); await w.unsent().sent(SERVER, new Set([1])); await w.add(PAGE('Two', ['concepts/two.md']), PAGE('Three')); await w.press({ now: () => T0 - 3600000 }); return w; };
  const w = await build(), was = [w.states(), w.kept(2), w.through()], before = w.tree(), r = await w.press({ make: broken });
  ok(was[0] === '1made,2waits,3waits' && was[2] === 3 && r.stopped?.n === 2 && eq([w.states(), w.kept(2), w.through()], was) && eq(w.tree(), before), 'ONE THAT WAITED, and then the press stops at it: its line and its kept text stay', [r.stopped, w.states(), w.kept(2).length, w.through()]);
  const q = await w.press(); ok(eq(q.made.map((m) => m.n), [2, 3]) && w.through() === 3, 'and with a whole program it is made', q);
  const wrong = []; let stops = 0;
  for (let k = 1; k < 600; k += process.env.STOPS === 'all' ? 1 : 9) {
    const v = await build(); stopAt = k; ops = 0; dead = false; try { await v.press({ make: broken }); } catch { /* the program is gone */ } const isDead = dead; stopAt = 0; dead = false; if (!isDead) break; stops++;
    for (const d of readdirSync(v.base)) rmSync(v.at(`${d}/.write-lock`), { force: true, recursive: true });
    const isMark = await v.unsent().unfinished(), u = await begin(v); if (!eq([v.states(), v.through()], [was[0], 3])) wrong.push([k, isMark ? 'mark' : 'no mark', v.states(), v.through()]);
    const x = await v.press({ unsent: u }); if (x.stopped || v.through() !== 3 || !eq(x.made.map((m) => m.n), [2, 3]) || !/Words of Two/.test(v.read('acme/wiki/concepts/two.md') || '')) wrong.push([k, x.stopped, x.made, x.left, v.states()]);
  }
  ok(stops > 5 && !wrong.length, `killed before ${stops} of the writes of that press: both are made later`, wrong.slice(0, 5));
  // The same by a fault that passes, and the general put-back stopped again at every file under the pages.
  const faulty = async (at, fn) => { let hits = 0; fault = (k, f) => (['rename', 'unlink'].includes(k) && at.test(f) && ++hits ? Object.assign(failing('EACCES'), { path: f }) : null); try { await fn(); } catch { /* said by what is looked at below */ } finally { fault = null; } return hits; };
  const his = () => readdirSync(P.getCloudUnsentDir(), { recursive: true }).map(String).filter((f) => f.endsWith('.his')), bad = []; let halts = 0;
  for (const at of ['none', 'index.md', 'log.md', 'two.md', 'summaries']) {
    const v = await build(); await faulty(/acme[/\\]wiki[/\\]index\.md$/, () => v.press()); const same = (step) => { if (!eq([v.states(), v.kept(2).length, v.through()], [was[0], was[1].length, 3])) bad.push([at, step, v.states(), v.kept(2).length, v.through()]); }; same('stopped');
    let u = v.unsent(); await u.sent(SERVER, new Set()); halts += Math.min(1, await faulty(new RegExp(`acme[/\\\\]wiki[/\\\\].*${at}`), () => u.putBack())); same('put back, stopped'); u = v.unsent(); if (!await u.unfinished()) await u.sent(SERVER, new Set()); await u.putBack(); same('put back');
    if (his().length || v.read('acme/wiki/concepts/two.md') !== null) bad.push([at, 'his', his()]); const x = await v.press({ unsent: u }); if (x.stopped || v.through() !== 3 || !eq(x.made.map((m) => m.n), [2, 3])) bad.push([at, 'later', x.stopped, x.made, v.states()]);
  }
  ok(halts >= 2 && !bad.length, 'ONE THAT WAITED, stopped by a fault, and put back with everything: its line, its kept text and the number stand at every step', [halts, bad.slice(0, 6)]);
  const v = await build(), hits = await faulty(/concepts[/\\]two\.md$/, () => v.press()); const u = v.unsent(); await u.sent(SERVER, new Set()); await u.putBack(); const x = await v.press({ unsent: u });
  ok(hits > 0 && !his().length && x.stopped === null && eq(x.made.map((m) => m.n), [2, 3]) && v.kept(2).length === was[1].length, 'one that waited, stopped before its new page is there: nobody takes that for a page he deleted', [hits, his(), x.stopped, x.made]);
  // The trial stands in his folder until the next press when the program is killed inside it: whoever reads it is told what it is.
  const texts = [], tell = (s) => { texts.push(s.body); throw new TypeError('x'); };
  for (const save of [PAGE('Bad'), NOTE('bad'), PLAN('# bad')]) { const v = await world(START); await v.press(); await v.add(save); await v.press({ make: tell }); }
  ok(texts.length === 6 && [1, 3, 5].every((i) => Object.entries(JSON.parse(texts[i])).every(([, t]) => /trial/i.test(t))), 'the ordinary save of the trial says that it is a trial', texts);
}

section('§3 the computer');
{
  // A page that is there and cannot be READ (a file iCloud keeps in the cloud, a fault of the disk). `once`: only the page writer's own read fails, so the
  // copy taken before each write does not stop it. His words stay, the save waits whole, and it comes home once when the page opens again.
  const wrong = [], real = fsp.readFile, his = '# Two\n\n## Definition\nHis own words.\n';
  const TWO = ['compile_to_wiki', { domain: 'acme', title: 'Two', summary_content: 'Kilns.', additional_pages: [{ path: 'concepts/two.md', content: '# Two\n\n## Firing\n\n- Stoneware is fired at 1240 degrees.' }] }];
  for (const code of ['EACCES', 'EIO', 'ETIMEDOUT']) for (const once of [true, false]) for (const page of ['concepts/two.md', 'index.md']) {
    const w = await world(START, PAGE('One')); await w.press(); w.write('acme/wiki/concepts/two.md', his); const before = w.read(`acme/wiki/${page}`), target = w.at(`acme/wiki/${page}`); await w.add(TWO, PAGE('Three')); let hits = 0;
    fsp.readFile = async (f, ...a) => { if (String(f) === target && (!once || (a[0] === 'utf8' && !hits))) { hits++; throw Object.assign(new Error(`${code}: simulated, read`), { code }); } return real(f, ...a); }; syncBuiltinESMExports();
    let r; try { r = await w.press(); } finally { fsp.readFile = real; syncBuiltinESMExports(); }
    const at = [code, once ? 'once' : 'every time', page];
    if (!hits || w.read(`acme/wiki/${page}`) !== before) wrong.push([...at, 'HIS WORDS', hits, w.read(`acme/wiki/${page}`)]);
    if (r.stopped?.n !== 3 || r.stopped.why !== code || (once && r.stopped.where !== `acme/wiki/${page}`) || r.left.length || w.states() !== '1made,2made' || w.through() !== 2) wrong.push([...at, 'stopped', r.stopped, r.left, w.states(), w.through()]);
    const q = await w.press({ unsent: await begin(w) }), text = w.read('acme/wiki/concepts/two.md') || '', count = (t, x) => t.split(x).length - 1;
    if (q.stopped || !eq(q.made.map((m) => m.n), [1, 2, 3, 4]) || count(text, 'His own words.') !== 1 || count(text, '1240 degrees') !== 1 || w.states() !== '1made,2made,3made,4made' || w.through() !== 4) wrong.push([...at, 'later', q.stopped, q.made, w.states(), text]);
    const z = await w.press(); if (z.made.length || z.stopped || w.read('acme/wiki/concepts/two.md') !== text) wrong.push([...at, 'a third press', z.made, z.stopped]);
  }
  ok(!wrong.length, 'A PAGE THAT CANNOT BE READ: not written over, the save waits, the page is named, and it comes home once when it opens again', wrong.slice(0, 4));
}
{
  // A code of "no place here", and nothing of the wrong kind stands there: something of the computer's, it passes.
  const wrong = [];
  for (const code of ['EEXIST', 'ENOTDIR']) for (const [at, save] of [[/concepts[/\\]two\.md$/, PAGE('Two', ['concepts/two.md'])], [/[/\\]acme[/\\]state[/\\]claude/, NOTE('two')]]) {
    const w = await world(START); await w.press(); await w.unsent().sent(SERVER, new Set([1])); await w.add(save, PAGE('Three')); let hits = 0;
    fault = (k, f) => (at.test(f) && k === (save[0] === 'compile_to_wiki' ? 'rename' : 'mkdir') && ++hits ? Object.assign(failing(code), { path: f }) : null); let r; try { r = await w.press(); } finally { fault = null; }
    if (!hits || r.stopped?.n !== 2 || r.left.length) wrong.push([code, String(at), hits, r.stopped, r.left]);
    const u = w.unsent(); if (!await u.unfinished()) await u.sent(SERVER, new Set()); await u.putBack(); const q = await w.press({ unsent: u }); if (q.stopped || !eq(q.made.map((m) => m.n), [2, 3])) wrong.push([code, 'later', q.stopped, q.made]);
  }
  ok(!wrong.length, 'EEXIST and ENOTDIR where nothing stands in the way: it stops, nothing is put aside, later all is made', wrong);
  // Windows, the knowledge folder on D: and the app's data on C: there path.relative() gives the whole path, not one that begins with `..`.
  const w = await world(START); await w.press(); await w.add(PAGE('Two')); const real = path.relative; let r;
  path.relative = (a, b) => (a === w.base && real(a, b).startsWith('..') ? b : real(a, b));
  try { fault = (k, f) => (/health-undo.*[/\\]f\d+/.test(f) && k !== 'mkdir' ? Object.assign(failing('EISDIR'), { path: f }) : null); r = await w.press(); } finally { fault = null; path.relative = real; }
  ok(r.stopped?.why === 'undo-copy-failed' && !r.left.length && r.stopped.where === undefined, 'TWO DRIVES: the folder of the copies for Undo on the other one is not the save, and its path is not told', [r.stopped, r.left]);
}
{
  const wrong = [];
  for (const code of ['ENOSPC', 'EDQUOT', 'EACCES', 'EPERM', 'EROFS', 'EMFILE', 'ENFILE', 'EBUSY', 'EIO', 'ENOENT', 'ETIMEDOUT', 'ENOMEM', 'EWHATEVER', 'config_unreadable']) for (const at of [/concepts[/\\]two\.md$/, /[/\\]index\.md$/, /cloud-unsent.*files\.jsonl$/, /health-undo.*record\.json$/]) {
    const w = await world(START, PAGE('One')); await w.press(); await w.add(PAGE('Two', ['concepts/two.md']), PAGE('Three'));
    fault = (k, f) => (['rename', 'open'].includes(k) && at.test(f) ? failing(code) : null); let r; try { r = await w.press(); } finally { fault = null; }
    const n = r.stopped?.n;   // the copies for Undo are taken at the last save alone
    if (n !== (/health/.test(at) ? 4 : 3) || r.left.length || w.states().includes('left')) wrong.push([code, String(at), r.stopped, r.left, w.states()]);
    if (await w.unsent().unfinished()) await w.unsent().putBack(); const q = await w.press(); if (q.stopped || w.states().replace(/1made,2made,/, '') !== '3made,4made') wrong.push([code, 'later', q.stopped, q.made]);
  }
  ok(wrong.length === 0, 'a full disk, a missing right, a file in use, an error nobody knows, wherever it comes: IT STOPS, nothing is put aside, and later all is made', wrong);
}
{
  const w = await world(START); await w.press(); await w.add(PAGE('Two')); rmSync(domainUndoDir('acme'), { recursive: true, force: true }); writeFileSync(domainUndoDir('acme'), 'in the way');
  const r = await w.press(); ok(r.stopped?.n === 2 && r.stopped.why === 'undo-copy-failed' && !r.left.length, 'the folder of the copies for Undo itself is broken: that is not the save', [r.stopped, r.left]); rmSync(domainUndoDir('acme'));
  const c = await world(START, PAGE('One', ['concepts/one.md'])); await c.press(); await c.unsent().sent(SERVER, new Set([1, 2])); await c.add(PAGE('Two', ['concepts/one.md'])); const copies = path.join(P.getCloudUnsentDir(), 'copies'); rmSync(copies, { recursive: true }); writeFileSync(copies, 'in the way');
  const y = await c.press(); ok(y.stopped?.n === 3 && !y.left.length && c.states() === '1made,2made', 'and so are the copies in the records of the saves', [y.stopped, y.left, c.states()]); rmSync(copies);
  const e = await world(START, PAGE('One'), PAGE('Two')); let once = true; const wrapped = async (s, ...a) => { if (s.n === 2 && once) { once = false; throw new Error('Could not write it: EBUSY: resource busy'); } return makeSave(s, ...a); };
  const z = await e.press({ make: wrapped }); ok(z.stopped?.n === 2 && !z.left.length && eq((await e.press({ make: wrapped })).made.map((m) => m.n), [2, 3]), 'an error of the disk that lost its code on the way, and passes: it stops, and then the save is made', [z.stopped, z.left]);
  const f = await world(START, PAGE('One')); await f.press(); const before = f.tree(); await f.add(PAGE('Bad', [LONG]), PAGE('Three'));
  fault = (k, p) => (['rename', 'open'].includes(k) && /cloud-saves/.test(p) ? failing('ENOSPC') : null); const s = await f.press(); fault = null;
  ok(s.stopped?.why === 'ENOSPC' && f.states() === '1made,2made' && eq(f.tree(), before), 'a bad save on a full disk: its text cannot be kept, so it is not put aside', [s.stopped, f.states()]);
  const q = await f.press(); ok(q.stopped === null && await isAside(f, 3) && eq(q.made.map((m) => m.n), [4]), 'later it is, and the next one is made', q);
  const l = await world(START); await l.press(); await l.add(PAGE('Two', ['concepts/x.md'])); const x = await l.press({ make: async () => ({ ok: false, state: 'stop', why: 'locked' }) }); ok(x.stopped?.why === 'locked' && !x.left.length, 'somebody has the lock: it stops', x);
}

section('§4 stopped anywhere');
// Every write is tried with STOPS=all (four minutes); every ninth one always.
const STEP = process.env.STOPS === 'all' ? 1 : 9;
for (const [name, bar, make] of [
  ['a folder in the way', (w) => w.write('acme/wiki/concepts/last.md/his.txt', 'mine'), makeSave],
  ['a text that throws, with the trial of an ordinary one', () => {}, async (s, ...a) => { const r = await makeSave(s, ...a); if (s.n === 3 && /"Bad"/.test(s.body)) throw new TypeError('x'); return r; }],
]) {
  const build = async () => { const w = await world(START, PAGE('One', ['concepts/one.md'])); await w.press(); await w.unsent().sent(SERVER, new Set([1, 2])); bar(w); return w.add(PAGE('Bad', ['concepts/one.md', 'concepts/new.md', 'concepts/last.md']), PAGE('Behind', ['concepts/one.md'])); };
  const whole = await build(); await whole.press({ make }); const want = whole.tree(), wrong = []; let stops = 0;
  for (let k = 1; k < 600; k += STEP) {
    const w = await build(); stopAt = k; ops = 0; dead = false; try { await w.press({ make }); } catch { /* the program is gone */ } const was = dead; stopAt = 0; dead = false; if (!was) break; stops++;
    const half = w.through(); for (const d of readdirSync(w.base)) rmSync(w.at(`${d}/.write-lock`), { force: true, recursive: true });
    const u = await begin(w); const r = await w.press({ unsent: u, make });
    if (r.stopped || w.through() !== 4 || half > 4 || !await isAside(w, 3) || !eq(w.tree(), want)) wrong.push([k, r.stopped, w.through(), w.states(), Object.keys({ ...w.tree(), ...want }).filter((f) => w.tree()[f] !== want[f])]);
  }
  ok(wrong.length === 0 && stops * STEP > 90 && !want['acme/wiki/concepts/new.md'], `${name}: stopped before ${stops} of its writes and pressed again: put aside once, whole, the folder as if it had never stopped`, [stops, wrong.slice(0, 4)]);
}

section('§5 the whole way');
C.__setDomainsDirOverride(null); delete process.env.CURATOR_TEST_DOMAINS_DIR;
{
  const X = await import('./test-helpers/cloud-records-world.mjs');
  if (!X.hasSql) log('  - skipped: this Node has no SQLite');
  else {
    const tell = (n, args) => ['claude', 'compile_to_wiki', { domain: 'acme', title: `T${n}`, summary_content: `The text ${n}.`, ...args }];
    const v = await X.makeWorld(path.join(T, 'x')); await v.on(); await v.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); await v.one.press();
    const no = await v.save(...tell(0, { additional_pages: [{ path: LONG, content: 'y' }] }));
    ok(no.ok === false && no.saved === false && /^Nothing was saved\./.test(no.words) && /shorter name/.test(no.words) && (await v.admin('count')).saves === 0, 'THE BUILT SERVER refuses it and keeps nothing', no);
    // One an older server took: its text is put into the store by hand.
    await v.save(...tell(2)); const bad = await v.save(...tell(3)); const args = { ...tell(3)[2], additional_pages: [{ path: 'concepts/good.md', content: 'Good words.' }, { path: LONG, content: 'Long words.' }, { path: 'concepts/last.md', content: 'Last words.' }] };
    const row = v.db().prepare('SELECT * FROM saves WHERE n = ?').get(bad.n), body = JSON.stringify(args); v.db().prepare('UPDATE saves SET body = ?, sha = ? WHERE n = ?').run(body, sha256(`${row.tool}\n${row.brain}\n${body}`), bad.n); v.bodies.set(bad.n, args);
    await v.save('claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'a note behind it' }); await v.save(...tell(5));
    const two = await v.second(), r = await v.one.press(); const c = r.value?.cloud;
    ok(r.ok && c.stopped === null && c.made.length === 3 && eq(c.left.map((l) => l.n), [bad.n]) && !v.one.all().some((f) => /concepts\/(good|last|a{9})/.test(f)), 'one press: three are made, the bad one is put aside with none of its pages', c ?? r);
    ok(eq(v.rule(), []) && (await v.admin('count')).saves === 0, 'THE RULE: every line of all of them stands on GitHub, and the server has let them go', [v.rule(), await v.admin('count')]);
    const pages = () => v.files().filter((f) => !f.startsWith('.curator/computers/')).length, files = pages(), b = await two.press(), a = await v.one.press();
    ok(b.ok && a.ok && !b.value.cloud && !a.value.cloud && pages() === files && two.ledger().length === 0 && two.all().some((f) => /handoffs/.test(f)), 'the second computer and a second press: nothing is made twice', [b.ok, a.ok, b.value?.cloud, a.value?.cloud, two.ledger(), files, v.files().filter((f) => f.startsWith('.')), two.all()]);
    await v.close();
  }
}
done();

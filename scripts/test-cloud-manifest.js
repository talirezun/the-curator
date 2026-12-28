#!/usr/bin/env node
/**
 * test-cloud-manifest.js: src/brain/cloud-manifest.js, what this computer tells the person's server with a backup: up to which
 * save everything stands on GitHub, which brains are open, which projects take notes.
 *
 *   §1  the proof is read from ONE commit of GitHub's main, never from this disk
 *   §2  the part itself, heard by the server's real gate and store
 *   §3  when a brain was opened or closed: the settings of all computers remember it
 *   §4  two lists in the wrong order
 *   §5  with a real backup and a real repository; and nothing at all while nothing is recorded
 *
 * Real git, a bare repository in a temporary folder. Offline, invented data.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, unlinkSync, renameSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-manifest-'))); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
Object.assign(process.env, { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_TERMINAL_PROMPT: '0' });
console.error = console.warn = () => {};
let M = null;
try { M = await import('../src/brain/cloud-manifest.js'); } catch (err) { ok(false, 'src/brain/cloud-manifest.js can be loaded', err.message.split('\n')[0]); done(); }
const C = await import('../src/brain/config.js');
const CC = await import('../src/brain/cloud-config.js');
const CP = await import('../src/brain/cloud-publish.js');
const L = await import('../src/brain/cloud-ledger.js');
const { installId } = await import('../src/brain/working-state.js');
const { withCloudMark } = await import('../src/brain/cloud-brain.js');
const sync = await import('../src/brain/sync.js'); const J = await import('../src/brain/sync-job.js');

const SERVER = 'curator-abc123', A = 'aaaaaaaa', B = 'bbbbbbbb', NOW = Date.parse('2026-12-24T10:00:00Z'), PLAN = 'state/project.md.from-cloud';
const sha = (n) => n.toString(16).padStart(64, '0'); const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const line = (n, o = {}) => L.ledgerLine({ server: SERVER, n, sha: sha(n), at: '2026-12-20T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', brain: A, state: 'made', files: [`acme/wiki/concepts/p${n}.md`], kept: 0, ...o });
const run = (dir, args, o = {}) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', '-c', 'core.quotepath=true', ...args], { ...o, maxBuffer: 1 << 28 });
let worlds = 0;
/** A repository whose `main` holds `files`; and `git` as Backup hands it out. */
function repo(files) {
  const dir = path.join(T, `r${++worlds}`); mkdirSync(dir); run(dir, ['init', '-q', '-b', 'main']); const r = { dir, calls: [],
    write(p, t) { mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); writeFileSync(path.join(dir, p), t); },
    commit() { run(dir, ['add', '-A']); run(dir, ['commit', '-q', '--allow-empty', '-m', 'x']); },
    git: async (args, o = {}) => { r.calls.push(args); try { const out = run(dir, args, { input: o.input, stdio: ['pipe', 'pipe', 'pipe'] }); return { code: 0, stdout: o.raw ? out : out.toString('utf8') }; } catch (e) { if ((o.okCodes || []).includes(e.status)) return { code: e.status, stdout: '' }; throw e; } } };
  for (const [p, t] of Object.entries(files)) r.write(p, t); r.commit(); return r;
}
const OWN = '.curator/cloud-saves/0a1b2c3d.jsonl', OTHER = '.curator/cloud-saves/ffffffff.jsonl';
const brain = (id, body = '# x\n') => (id ? withCloudMark(body, id) : body);

section('§1 one commit');
{
  const r = repo({ [OWN]: line(1) + line(3), [OTHER]: line(2, { files: ['acme/wiki/concepts/čaj.md'] }), 'acme/CLAUDE.md': brain(A), 'work/CLAUDE.md': brain(null), 'work/deep/CLAUDE.md': brain(B), 'acme/wiki/concepts/p1.md': 'x', 'acme/wiki/concepts/čaj.md': 'x', 'acme/wiki/concepts/p3.md': 'x', '.curator/cloud-saves/kept/b-aaaaaaaa.0a1b2c3d.jsonl': L.keptLines({ server: SERVER, n: 4, made: 'm' }, [{ field: 'body', line: 1, text: 'x' }]) });
  const x = await M.readRecords(r.git, 'main'); const p = M.provenIn(x, SERVER);
  ok(x.ledgers.length === 2 && x.kept.length === 1 && x.onGitHub.includes('acme/wiki/concepts/čaj.md') && eq(x.brains.map((b) => [b.name, b.id]), [['acme', A], ['work', null]]) && /^[0-9a-f]{40}$/.test(x.commit), 'all ledgers, kept files, paths (a name with a caron as it is, not in git’s quotes) and the brains with their marks', [x.brains, x.onGitHub]);
  ok(p.through === 3 && p.sha === sha(3) && p.done.size === 3, 'three saves of two computers: up to 3, with the sha of save 3', p.through);
  ok(r.calls.length <= 3, `${r.calls.length} git children, however many brains there are`, r.calls);
  r.write(OWN, line(1) + line(3) + line(4, { files: ['acme/wiki/concepts/p1.md'] })); const d = M.provenIn(await M.readRecords(r.git, 'main'), SERVER); ok(d.through === 3, 'WHAT ONLY LIES ON THIS DISK PROVES NOTHING', d.through);
  run(r.dir, ['branch', 'old']); r.commit(); ok(M.provenIn(await M.readRecords(r.git, 'main'), SERVER).through === 4 && M.provenIn(await M.readRecords(r.git, 'old'), SERVER).through === 3, 'the commit that is named, not the one checked out');
  ok(await M.readRecords(r.git, 'refs/remotes/origin/main') === null, 'there is no such commit: null');
  const bare = repo({ [OWN]: line(1) }); let threw = false; try { await M.readRecords(async (a, o) => { if (a[0] === 'cat-file') return { stdout: Buffer.from('0000000000000000000000000000000000000000 missing\n'.repeat(9)) }; return bare.git(a, o); }, 'main'); } catch { threw = true; } ok(threw, 'a ledger of the commit cannot be read: thrown, never “there is one less”');
}
{
  const records = (o = {}) => ({ commit: 'x', ledgers: [line(1) + line(2) + line(3)], kept: [], onGitHub: [OWN, 'acme/wiki/concepts/p1.md', 'acme/wiki/concepts/p2.md', 'acme/wiki/concepts/p3.md'], brains: [], ...o });
  const gone = records({ onGitHub: [OWN, 'acme/wiki/concepts/p1.md', 'acme/wiki/concepts/p3.md'] }); const last = { v: 1, server: SERVER, time: 1, through: 3, sha: sha(3), brains: {}, handoffs: [] };
  ok(M.provenIn(gone, SERVER).through === 1 && M.provenIn(gone, SERVER, last).through === 3, 'HE RENAMED A PAGE OF AN OLD SAVE: the last list on GitHub said 3, so it stays 3. Else the number falls, and the server hears no list any more');
  ok(M.provenIn(gone, SERVER, { ...last, sha: sha(9) }).through === 1 && M.provenIn(gone, SERVER, { ...last, server: 'curator-ffffff' }).through === 1 && M.provenIn(gone, SERVER, { ...last, through: '3' }).through === 1 && M.provenIn(records({ ledgers: [line(1)] }), SERVER, last).through === 1, 'a last list of another server, with another sha, damaged, or of ledgers that are not here, says nothing');
  const cut = [{ server: SERVER, through: 3, sha: sha(3) }, { ...last, v: 2 }, { ...last, v: undefined }, { ...last, brains: undefined }, { ...last, brains: [] }, { ...last, handoffs: undefined }, { ...last, sha: undefined }, { ...last, sha: sha(3).slice(1) }, { ...last, through: 2.5 }, { ...last, through: -1 }, [last], 'x', 3, null];
  ok(cut.every((l) => M.provenIn(gone, SERVER, l).through === 1), `A LIST THAT IS NOT WHOLE says nothing, whatever number stands in it (${cut.length} of them)`, cut.map((l) => M.provenIn(gone, SERVER, l).through));
  const older = { ...last, through: 1, sha: sha(1) }; ok(M.provenIn(gone, SERVER, older).through === 1 && M.provenIn(records(), SERVER, older).through === 3, 'A LIST OLDER THAN THE ONE BEFORE: its lower number takes nothing away, and nothing above it is believed');
  const four = records({ ledgers: [line(1) + line(2) + line(3) + line(4)] }); ok(M.provenIn(four, SERVER, last).through === 3 && M.provenIn(records({ ledgers: [line(1) + line(3)] }), SERVER, last).through === 1, 'NEVER RAISED BY IT: save 4, whose page is not on GitHub, stays unproven; a number whose line is missing stops the count below the last one');
  ok(M.provenIn(records({ ledgers: [line(1) + line(2, { files: ['acme/.env'] }) + line(3)], onGitHub: [...records().onGitHub, 'acme/.env'] }), SERVER).through === 1, 'a file Backup never sends, there from long ago, holds its save back');
  const both = records({ ledgers: [line(1) + line(3, { sha: sha(33) }) + line(2) + line(3)] }); ok(M.provenIn(both, SERVER, last).sha === sha(3), 'two texts under the number it was told: the sha is the one it was told, not that of the first line', M.provenIn(both, SERVER, last));
  const none = M.provenIn(records({ ledgers: [] }), SERVER); ok(none.through === 0 && none.sha === null, 'no save yet: 0, no sha', none);
}

{
  // `main` put back by hand: the line is there, its page is not, and the last list was proven on a commit that is gone.
  const r = repo({ [OWN]: line(1), 'acme/CLAUDE.md': brain(A) }); run(r.dir, ['branch', 'before']); r.write('acme/wiki/concepts/p1.md', 'x'); r.commit(); const set = { on: true, worker: SERVER, at: '2026-12-23T10:00:00.000Z', domains: ['acme'], brains: {} };
  const tell = async (ref, was) => { const x = await M.readRecords(r.git, ref); return M.cloudPart({ records: x, server: SERVER, settings: set, last: await M.stillStands(r.git, was, x.commit), handoffs: [], now: 5 }); };
  const one = await tell('main', null); r.write('later.md', 'x'); run(r.dir, ['rm', '-q', '--cached', 'acme/wiki/concepts/p1.md']); unlinkSync(path.join(r.dir, 'acme/wiki/concepts/p1.md')); r.commit(); const two = await tell('main', one);
  ok(one.through === 1 && one.commit === String(run(r.dir, ['rev-parse', 'main~1'])).trim() && two.through === 1 && two.commit !== one.commit, 'the list names the commit it was proven on; while `main` only grows, what was told stays told', [one, two]);
  const back = await tell('before', one); ok(back.through === 0 && !('sha' in back) && back.time > one.time, 'MAIN WAS PUT BACK: the line of that save is there, its page is nowhere, so nothing is proven by the last list', back);
  const odd = []; for (const commit of [undefined, null, 5, '', 'main', '--all', 'f'.repeat(40)]) odd.push((await tell('main', { ...one, commit })).through); ok(odd.every((n) => n === 0), 'a list that names no commit, or one that is not known here: nothing either', odd);
  const part = async (settled, ref = 'main') => { const x = await M.readRecords(r.git, ref); return M.cloudPart({ records: x, server: SERVER, settings: set, last: null, handoffs: [], now: 5, settled }).through; };
  ok(eq([await part(0), await part(1), await part(9)], [0, 1, 1]), 'the server says that it let go of number 1: it counts again without its page, and never past the last line there is', [await part(0), await part(1), await part(9)]);
  const cut = async (a, o) => { const out = await r.git(a, o); if (a[0] !== 'cat-file') return out; const b = Buffer.from(out.stdout); const at = b.indexOf('"n":1'); b[at + 4] = 50; return { ...out, stdout: b }; }; let threw = false; try { await M.readRecords(cut, 'main'); } catch { threw = true; } ok(threw, 'a text that is not the one its id says: nothing is read out of it');
}

section('§2 the part, and the server’s own gate');
const settings = (o = {}) => ({ on: true, worker: SERVER, at: '2026-12-23T10:00:00.000Z', domains: ['acme', 'work'], brains: { [A]: { open: true, at: '2026-12-21T10:00:00.000Z' } }, ...o });
const recs = (o = {}) => ({ commit: 'x', kept: [], ledgers: [line(1, { files: [`acme/${PLAN}`], why: `plan ${sha(77)}` }) + line(2)], onGitHub: [OWN, 'acme/CLAUDE.md', `acme/${PLAN}`, 'acme/wiki/concepts/p2.md'], brains: [{ name: 'acme', id: A }, { name: 'work', id: null }], ...o });
const part = (o = {}) => M.cloudPart({ records: recs(o.records), server: SERVER, settings: settings(o.settings), last: o.last || null, handoffs: o.handoffs || [], now: o.now || NOW });
{
  const p = part({ handoffs: [{ domain: 'work', project: 'site', tasks: { claude: ['T-001'] } }] });
  ok(eq(p, { v: 1, server: SERVER, time: NOW, commit: 'x', through: 2, sha: sha(2), brains: { [A]: { slug: 'acme', open: true, at: '2026-12-21T10:00:00.000Z', brief: { sha: sha(1), done: false, at: '2026-12-22T08:00:00.000Z' } } }, handoffs: [{ domain: 'work', project: 'site', tasks: { claude: ['T-001'] } }] }), 'as the contract has it; the brain is named by its id, the brief by the sha of its save', p);
  ok(part({ records: { brains: [{ name: 'acme-corp', id: A }], onGitHub: [OWN, `acme-corp/${PLAN}`] }, settings: { domains: ['acme-corp'] } }).brains[A].slug === 'acme-corp', 'renamed at home: the name it has now');
  ok(part({ records: { onGitHub: [OWN, 'acme/wiki/concepts/p2.md'] } }).brains[A].brief.done === true, 'the plan is gone from its place: read or replaced by the owner');
  const two = part({ records: { ledgers: [line(1, { why: `plan ${sha(1)}` }) + line(12, { why: `plan ${sha(2)}` }) + line(9, { why: `plan ${sha(3)}` }) + line(13, { why: 'refused', state: 'left', kept: 1, files: [] })] } }); ok(two.brains[A].brief.sha === sha(12), 'of several plans the one with the highest number, not the last line', two.brains[A].brief);
  const closed = part({ settings: { domains: ['work'], brains: { [A]: { open: false, at: '2026-12-22T10:00:00.000Z' } } } }).brains[A]; ok(closed.open === false && closed.at === '2026-12-22T10:00:00.000Z' && !('slug' in closed), 'unticked: closed, with the time of that press; no list before it, no name', closed);
  const old = part({ settings: { domains: ['work'] } }).brains[A]; ok(old.open === false && old.at === '2026-12-23T10:00:00.000Z', 'unticked by an older app, which notes no press: closed, by the time of the settings', old);
  const unknown = part({ settings: { brains: undefined } }).brains[A]; ok(unknown.open === true && !('at' in unknown), 'ticked, but nobody knows when: NO TIME IS INVENTED, so it opens nothing that was closed', unknown);
  const ahead = part({ settings: { brains: { [A]: { open: true, at: '2027-01-01T00:00:00.000Z' } } } }).brains[A]; ok(ahead.open === true && !('at' in ahead), 'an opening dated ahead of now is never written: every later closing would be stale', ahead);
  const gone = part({ records: { brains: [{ name: 'work', id: null }] } }).brains[A]; ok(eq(gone, { open: false }), 'its folder is gone: deleted, closed for good', gone);
  const shut = { open: false, at: '2026-12-22T10:00:00.000Z' }, dropped = part({ records: { brains: [{ name: 'work', id: null }] }, settings: { brains: { [A]: shut } } }).brains[A]; ok(eq(dropped, shut), 'deleted in the app: with the time of it, so a later opening can count as later', dropped);
  const newer = part({ last: { v: 1, server: SERVER, through: 0, time: 5, brains: { [A]: { slug: 'acme', open: true, at: '2026-12-23T10:00:00.000Z' } }, handoffs: [] }, records: { brains: [{ name: 'work', id: null }] }, settings: { brains: { [A]: shut } } }).brains[A]; ok(eq(newer, { open: false }), 'but the server was told of a LATER OPENING: without a time, for an older closing would close nothing', newer);
  const own = part({ settings: { brains: { [A]: shut } } }).brains[A]; ok(own.open === false && own.at === shut.at, 'A BRAIN OF HIS OWN HAS ITS NAME, and GitHub still holds the old one: closed, by the press that is noted', own);
  const FAR = '2027-12-24T10:00:00.000Z', FARTHER = '2027-12-24T10:00:00.001Z', after = (told, at = FARTHER) => part({ last: { v: 1, server: SERVER, through: 0, time: 5, brains: { [A]: told }, handoffs: [] }, settings: { brains: { [A]: { open: true, at } } } }).brains[A].at;
  ok(after({ open: false, at: FAR }) === FARTHER && after({ slug: 'acme', open: true, at: FARTHER }) === FARTHER, 'the server was told of a closing ahead of now: the opening after it goes with its time, also in the next list', [after({ open: false, at: FAR }), after({ open: true, at: FARTHER })]);
  ok([{ open: false, at: '2026-12-22T10:00:00.000Z' }, { open: false }, { open: false, at: 'x' }, null, 5].every((told) => after(told) === undefined), 'told of a closing from an ordinary clock, or of none: an opening ahead of now still gets no time');
  ok(!(A in part({ records: { brains: [{ name: 'acme', id: A }, { name: 'acme copy', id: A }] } }).brains), 'two folders with its mark: nothing is said about it');
  ok(!(A in part({ records: { ledgers: [line(1, { state: 'waits', why: 'clock-ahead', kept: 1, files: [] })], brains: [] } }).brains), 'a brain that is not made yet is not “deleted”');
  ok(!('home:work' in part({ records: { ledgers: [line(1, { brain: 'home:work' })] } }).brains) && eq(part({ records: { ledgers: [] } }).brains, {}), 'a brain from home is none of these; `brains` is there also when it is empty');
  ok(part({ last: { v: 1, server: SERVER, through: 0, time: NOW + 5000, brains: {}, handoffs: [] } }).time === NOW + 5001 && part({ last: { v: 1, server: SERVER, through: 0, time: 5, brains: {}, handoffs: [] } }).time === NOW, 'the time is always later than that of the list before it, also when a clock was put back');
}
let DatabaseSync = null; try { ({ DatabaseSync } = await import('node:sqlite')); } catch { log('  - without node:sqlite the gate is not asked (22.13 or newer)'); }
if (DatabaseSync) {
  const S = await import('../cloud/worker/saves.js'); const G = await import('../cloud/worker/gate.js'); const AD = await import('../cloud/worker/admin-saves.js');
  const server = () => { const db = new DatabaseSync(':memory:'); const sql = { exec(q, ...v) { const list = db.prepare(q).all(...v).map((r) => ({ ...r })); return { toArray: () => list, one: () => list[0] }; } }; const saves = S.openSaves(sql); const gate = G.openGate(sql, saves); gate.setRecording('claude', true); return { saves, gate, admin: AD.openAdminSaves({ saves, gate, server: SERVER }) }; };
  const T1 = Date.parse('2026-12-20T10:00:00Z'); const list = (cloud, domains = ['acme', 'work']) => JSON.parse(JSON.stringify({ list_domains: { domains }, cloud }));
  const set = () => { const w = server(); w.gate.start({ id: A, name: 'Acme', slug: 'acme', project: 'acme', brief: '# p', sha: sha(1), app: 'claude' }, T1); for (const n of [1, 2]) w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: A, project: 'acme', scope: null, sha: sha(n), body: '{}' }, T1); return w; };
  {
    const w = set(); const heard = w.admin.hear(list(part({ handoffs: [{ domain: 'work', project: 'site' }] }))); const b = w.gate.brains()[0];
    ok(heard === true && w.saves.count().saves === 0 && b.open && b.slug === 'acme' && w.gate.admit({ app: 'claude', tool: 'save_working_state', domain: 'work', project: 'site', scope: 'claude', tasks: [] }).ok, 'the server hears it: both saves leave, the brain is open under its name, the project takes notes', [heard, b]);
    w.admin.hear(list(part({ settings: { domains: ['work'], brains: { [A]: { open: false, at: '2026-12-23T10:00:00.000Z' } } }, now: NOW + 1 }))); ok(!w.gate.brains()[0].open, 'unticked at home: closed on the server');
    w.admin.hear(list(part({ now: NOW + 2 }))); ok(!w.gate.brains()[0].open, 'a computer that has not heard of it opens nothing');
    w.admin.hear(list(part({ settings: { brains: { [A]: { open: true, at: '2026-12-23T12:00:00.000Z' } } }, now: NOW + 3 }))); ok(w.gate.brains()[0].open, 'ticked again later: open');
  }
  section('§4 two lists in the wrong order');
  {
    const w = set(); const may = () => w.gate.admit({ app: 'claude', tool: 'save_working_state', domain: 'work', project: 'secret', scope: 'claude', tasks: [] }).ok; const withSecret = part({ handoffs: [{ domain: 'work', project: 'secret' }] }); const without = part({ now: NOW + 1000 });
    w.admin.hear(list(withSecret)); const first = may(); w.admin.hear(list(without)); const second = may(); w.admin.hear(list(withSecret));
    ok(first && !second && !may(), 'THE SAME NUMBER, an earlier time: the older list does not count, a project he took off stays off', [first, second, may()]);
    ok(w.admin.hear(list(without)) === true, 'the same list again counts');
    const noTime = { ...without }; delete noTime.time; w.admin.hear(list({ ...noTime, handoffs: [{ domain: 'work', project: 'secret' }] })); ok(!may(), 'a list without a time is older than one with a time');
    w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: A, project: 'acme', scope: null, sha: sha(3), body: '{}' }, T1); const three = { ...withSecret, through: 3, sha: sha(3) }; ok(w.admin.hear(list(three)) === true && may(), 'a higher number counts whatever its time says: a clock that ran ahead shuts nothing for good');
    const may4 = () => [may(), w.gate.brains()[0].open]; const lower = { ...without, through: 1, sha: sha(1), time: withSecret.time + 9000, brains: { [A]: { slug: 'acme', open: false, at: '2026-12-23T18:00:00.000Z' } } }; w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: A, project: 'acme', scope: null, sha: sha(4), body: '{}' }, T1);
    w.admin.hear(list(lower)); const low = [may4(), w.saves.count().settled, w.saves.count().saves]; ok(eq(low, [[false, false], 3, 1]), 'A LATER LIST WITH A LOWER NUMBER: the project he took off and the brain he closed count, the number stays, no save leaves', low);
    w.admin.hear(list({ ...withSecret, through: 3, sha: sha(3), time: withSecret.time + 8000 })); ok(!may(), 'and the list before it, heard late with its higher number, brings nothing back', may());
    w.admin.hear(list({ ...withSecret, through: 1, sha: sha(1), time: withSecret.time + 20000 })); w.admin.hear(list({ ...withSecret, v: 2, through: 1, time: NOW * 2, handoffs: [] })); ok(may() && w.saves.count().settled === 3, 'later again: they are open again; a list without a part that can be used changes nothing');
  }
  {
    // A clock far ahead made the first list. Then the times go back, because GitHub lost the list, and the first one comes once more.
    const w = set(); const note = (project, scope = 'claude') => w.gate.admit({ app: 'claude', tool: 'save_working_state', domain: 'work', project, scope, tasks: [] }).ok; const h = (...names) => names.map((project) => ({ domain: 'work', project }));
    const FAR = NOW + 9e9; const L1 = part({ handoffs: h('secret', 'site'), now: FAR }); const say = (o, domains) => w.admin.hear(list(part(o), domains)); w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: A, project: 'acme', scope: null, sha: sha(3), body: '{}' }, T1);
    const three = (o) => ({ ...part(o), through: 3, sha: sha(3) }); w.admin.hear(list(L1)); const first = [note('secret'), note('site')]; w.admin.hear(list(three({ handoffs: h('site', 'new') }), ['acme', 'work', 'later'])); const second = [note('secret'), note('site'), note('new')];
    w.admin.hear(list(L1)); const again = [note('secret'), note('site')]; ok(eq([first, second, again], [[true, true], [false, true, true], [false, true]]), 'A LIST THAT WAS PASSED COMES AGAIN, and its clock was far ahead: what he took off stays off', [first, second, again]);
    ok(!w.gate.start({ id: 'cccccccc', name: 'Later', slug: 'later', project: 'later', brief: '# p', sha: sha(9), app: 'claude' }, T1 + 1).slug?.match(/^later$/), 'and the brains from home it does not know are not forgotten');
    w.admin.hear(list(three({ handoffs: h('secret'), now: NOW + 1000 }))); ok(note('secret') && !note('site'), 'the lists after it count, long before that clock is reached', [note('secret'), note('site')]);
    w.admin.hear(list(L1)); ok(!note('site'), 'and the first one is still not heard'); w.admin.hear(list(three({ handoffs: h('secret'), now: NOW + 1000 })));
    say({ handoffs: [], now: NOW + 2000, settings: { domains: ['work'], brains: { [A]: { open: false, at: '2026-12-23T10:00:00.000Z' } } } }); ok(!note('secret') && !w.gate.brains()[0].open, 'one with a lower number too: it may be an old one, so it only closes', [note('secret'), w.gate.brains()[0].open]);
    say({ handoffs: h('secret'), now: FAR + 1 }); ok(note('secret'), 'and once that time is over, it counts whole again');
    w.admin.hear(list(L1)); ok(note('secret') && !note('site'), 'the first one is still not heard', [note('secret'), note('site')]);
    // Back twice: what both of them passed stays passed.
    const v = set(); const may = (project) => v.gate.admit({ app: 'claude', tool: 'save_working_state', domain: 'work', project, scope: 'claude', tasks: [] }).ok; for (const n of [3, 4]) v.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: A, project: 'acme', scope: null, sha: sha(n), body: '{}' }, T1); const second2 = three({ handoffs: h('site', 'old') });
    v.admin.hear(list(L1)); v.admin.hear(list(second2)); v.admin.hear(list({ ...part({ handoffs: h('new'), now: NOW - 5000 }), through: 4, sha: sha(4) })); const now = may('new'); v.admin.hear(list(L1)); const one = [may('secret'), may('site')]; v.admin.hear(list(second2)); ok(now && eq([one, may('old'), may('site')], [[false, false], false, false]), 'the times go back twice: neither of the two is heard again', [now, one, may('old')]);
  }
}

section('§3 the press is remembered');
{
  const base = path.join(T, 'settings'); mkdirSync(base); const o = (now) => ({ domainsDir: base, now }); const at = (m) => Date.parse('2026-12-20T10:00:00Z') + m * 60000; const iso = (m) => new Date(at(m)).toISOString();
  for (const [d, id] of [['acme', A], ['work', null], ['two', B]]) { mkdirSync(path.join(base, d)); writeFileSync(path.join(base, d, 'CLAUDE.md'), brain(id)); }
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: ['work'] }, o(at(0))); ok(!('brains' in CC.readCloudSettings(o())), 'without a cloud brain the settings are what they were');
  CC.setCloudDomains(['acme', 'work'], o(at(1))); const s1 = CC.readCloudSettings(o()); ok(eq(s1.brains, { [A]: { open: true, at: iso(1) } }), 'a tick is noted under the brain’s id, with its time', s1.brains);
  CC.setCloudDomains(['acme', 'work', 'two'], o(at(2))); CC.noteCloudRecording({ claude: true }, o(at(3))); const s2 = CC.readCloudSettings(o()); ok(eq(s2.brains[A], { open: true, at: iso(1) }) && eq(s2.brains[B], { open: true, at: iso(2) }), 'another change does not touch the time of a press', s2.brains);
  CC.setCloudDomains(['work', 'two'], o(at(4))); ok(eq(CC.readCloudSettings(o()).brains[A], { open: false, at: iso(4) }), 'unticked: closed, with the time of that press');
  const mine = path.join(base, '.curator/cloud', `${installId()}.json`); const other = path.join(base, '.curator/cloud', 'ffffffff.json'); const rec = JSON.parse(readFileSync(mine, 'utf8'));
  writeFileSync(other, JSON.stringify({ ...rec, by: 'ffffffff', at: iso(9), domains: ['work', 'two', 'acme'], brains: { [A]: { open: true, at: iso(3) } } }));
  ok(eq(CC.readCloudSettings(o()).brains[A], { open: false, at: iso(4) }), 'TWO COMPUTERS: of each brain the latest press counts, whichever computer has the newest file', CC.readCloudSettings(o()).brains);
  writeFileSync(other, JSON.stringify({ ...rec, by: 'ffffffff', at: iso(1), brains: { [A]: { open: true, at: iso(6) } } })); ok(CC.readCloudSettings(o()).brains[A].open === true, 'also when the latest press stands in the OLDER file', CC.readCloudSettings(o()).brains);
  writeFileSync(other, JSON.stringify({ ...rec, by: 'ffffffff', at: iso(9), brains: undefined })); ok(CC.readCloudSettings(o()).brains[A].open === false, 'an older app writes its file without them: the other files still know', CC.readCloudSettings(o()));
  writeFileSync(other, JSON.stringify({ ...rec, by: 'ffffffff', at: iso(9), brains: { [A]: { open: 'yes', at: iso(20) }, [B]: { open: false, at: 'x' }, cccccccc: { open: true, at: 'x' }, __proto__x: 1, zz: { open: true, at: iso(20) } } })); const s3 = CC.readCloudSettings(o()).brains; ok(eq(Object.keys(s3).sort(), [A, B]) && s3[A].open === false && s3[B].open === true, 'damaged notes count as none', s3);
}

{
  const base = path.join(T, 'by-itself'); mkdirSync(path.join(base, 'acme'), { recursive: true }); writeFileSync(path.join(base, 'acme/CLAUDE.md'), brain(A)); const o = { domainsDir: base };
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: [] }, o); CC.tickCloudDomain('acme', o); const s = CC.readCloudSettings(o); ok(eq(s.domains, ['acme']) && s.brains[A].open === true, 'the app ticks a brain it makes from a save', s.brains);
  CC.setCloudDomains([], o); const his = CC.readCloudSettings(o).brains[A]; const again = CC.tickCloudDomain('acme', { ...o, now: Date.now() + 9e6 }); ok(eq(again.domains, []) && eq(again.brains[A], his), 'he closed it: the app does not open it again, and the list says closed with the time of HIS press', [his, again.brains]);
}

section('§5 with a real backup');
{
  const remote = path.join(T, 'remote.git'); execFileSync('git', ['init', '--bare', '-q', '-b', 'main', remote]); const base = path.join(T, 'vault'); const home = path.join(T, 'computer'); mkdirSync(home);
  const w = (p, t) => { mkdirSync(path.dirname(path.join(base, p)), { recursive: true }); writeFileSync(path.join(base, p), t); };
  for (const [d, id] of [['acme', A], ['work', null]]) { w(`${d}/CLAUDE.md`, brain(id)); w(`${d}/wiki/index.md`, '# Index\n'); w(`${d}/wiki/log.md`, '# Log\n'); w(`${d}/wiki/concepts/p2.md`, '# P\n\nx\n'); }
  w('work/state/site/project.md', '# site\n');
  C.__setDomainsDirOverride(base); process.env.CURATOR_TEST_DOMAINS_DIR = base; sync.__setSyncTestOverrides({ gitDir: path.join(home, '.knowledge-git'), configFile: path.join(home, '.sync-config.json') }); CP.__setServerProbeForTest(async () => true);
  await sync.setup(`file://${remote}`, 't', 'push'); CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'demo', accountId: 'a'.repeat(32), domains: ['acme', 'work'] });
  const push = async () => { const r = await sync.push(); await J.phoneJobSettled(); return r.phoneStarted ? J.getSyncJob().phone : null; }; const manifest = () => { try { return JSON.parse(execFileSync('git', ['--git-dir', remote, 'show', 'curator-cloud:manifest.json'])); } catch { return null; } };
  await push(); w('work/wiki/concepts/p3.md', '# P3\n\nx\n'); let calls = 0; const direct = async () => { const r = await CP.publishCloudIndex({ domains: ['acme', 'work'] }); calls = r.gitCalls; return r; };
  await push(); ok(manifest() && !('cloud' in manifest()), 'nothing recorded and the switch off: the list is what it was', manifest() && Object.keys(manifest()));
  const git = (args) => execFileSync('git', [`--git-dir=${path.join(home, '.knowledge-git')}`, `--work-tree=${base}`, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args]);
  w('work/wiki/concepts/p4.md', '# P4\n\nx\n'); git(['add', '-A']); git(['commit', '-qm', 'x']); await direct(); ok(calls <= 6, `…and it costs no git child more: ${calls}`, calls);
  CC.noteCloudRecording({ claude: true }); await push(); const on = manifest().cloud; ok(on && on.through === 0 && !('sha' in on) && eq(on.brains, {}) && eq(on.handoffs, [{ domain: 'work', project: 'site' }]), 'the switch is on, no save yet: the projects that take notes are there', on);
  w(OWN, line(1, { files: ['acme/wiki/concepts/p2.md'] }) + line(2, { files: ['acme/wiki/concepts/p2.md'] }) + line(3)); await push(); const some = manifest().cloud; ok(some.through === 2 && some.sha === sha(2) && some.brains[A].slug === 'acme' && some.time > on.time, 'after a backup with a ledger: up to 2, because the page of save 3 is not on GitHub', some);
  w('acme/wiki/concepts/p3.md', '# P3\n\nx\n'); w('.curator/x.txt', 'x'); git(['add', '-A']); git(['commit', '-qm', 'y']); await direct(); ok(manifest().cloud.through === 2, 'COMMITTED HERE BUT NOT SENT (the push was refused): still 2', manifest().cloud);
  w('work/wiki/concepts/p5.md', '# P5\n\nx\n'); await push(); ok(manifest().cloud.through === 3, 'sent: 3', manifest().cloud);
  unlinkSync(path.join(base, 'acme/wiki/concepts/p2.md')); await push(); ok(manifest().cloud.through === 3, 'he deletes the page of saves 1 and 2: still 3, because the list on GitHub said so before', manifest().cloud);
  CC.noteCloudRecording({ claude: false }); w('work/wiki/concepts/p8.md', '# P8\n\nx\n'); await push(); ok(manifest().cloud && manifest().cloud.through === 3, 'recording switched off again: what waits must still be let go, so the part stays', manifest().cloud);
  {
    const tip = () => execFileSync('git', ['--git-dir', remote, 'rev-parse', 'curator-cloud']).toString(); const was = tip(); w('.curator/cloud/ffff01.json', '{"v":1,"on":tr'); w('work/wiki/concepts/p7.md', '# P7\n\nx\n'); git(['add', '-A']); git(['commit', '-qm', 'z']); let code = null; try { await direct(); } catch (e) { code = e.code; }
    ok(code === 'settings-unreadable' && tip() === was && typeof CP.REASONS['settings-unreadable'] === 'string', 'THE SETTINGS OF ANOTHER COMPUTER CANNOT BE READ: he may have unticked something there, so no list goes out, and it is said', code); unlinkSync(path.join(base, '.curator/cloud/ffff01.json')); await push();
  }
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    const tip = () => execFileSync('git', ['--git-dir', remote, 'rev-parse', 'curator-cloud']).toString(); const was = tip(); w('work/state/site/project.json', '{}'); await push(); const before = tip(); w('work/wiki/concepts/p6.md', '# P6\n\nx\n'); git(['add', '-A']); git(['commit', '-qm', 'z']); chmodSync(path.join(base, 'work/state/site/project.json'), 0);
    let code = null; try { await direct(); } catch (e) { code = e.code; } chmodSync(path.join(base, 'work/state/site/project.json'), 0o600);
    ok(code === 'brains-unreadable' && tip() === before && before !== was && typeof CP.REASONS['brains-unreadable'] === 'string', 'A PROJECT THAT CANNOT BE READ JUST NOW: nothing new is published, and it is said. A shorter list would tell the server that he took it off', code);
    await direct(); ok(tip() !== before && manifest().cloud.handoffs.length === 1, 'readable again: published');
  }
  execFileSync('git', ['--git-dir', remote, 'update-ref', '-d', 'refs/heads/curator-cloud']); w('work/wiki/concepts/p9.md', '# P9\n\nx\n'); await push(); ok(manifest().cloud.through === 0, 'the list is gone from GitHub: THE COPY THIS COMPUTER REMEMBERS IS NOT ASKED, only what is proven counts', manifest().cloud);
  const cloud = () => manifest().cloud; const page = (n) => w(`work/wiki/concepts/q${n}.md`, `# Q${n}\n\nx\n`); const ledger = (...more) => w(OWN, [1, 2, 3].map((n) => line(n, { files: ['acme/wiki/concepts/p3.md'] })).join('') + more.join(''));
  ledger(); page(1); await push(); const three = cloud(); ok(three.through === 3 && three.commit === String(git(['rev-parse', 'HEAD'])).trim(), 'the list names the commit of `main` it was proven on', three);
  git(['config', '--unset-all', 'remote.origin.fetch']); git(['update-ref', '-d', 'refs/remotes/origin/main']); ledger(line(4, { files: ['acme/wiki/concepts/p3.md'] })); page(2); const p2 = await push(); ok(p2.state !== 'failed' && cloud().through === 4, 'A FOLDER WHERE GIT KEEPS NO origin/main: published, and the number rises', [p2, cloud()]);
  w('linked/x.md', 'x'); renameSync(path.join(base, 'work/state'), path.join(base, 'linked/state')); symlinkSync(path.join(base, 'linked/state'), path.join(base, 'work/state'), 'junction'); page(3); git(['add', '-A']); git(['commit', '-qm', 'l']); let linked = null; try { await direct(); linked = cloud(); } catch (e) { linked = e.code; } unlinkSync(path.join(base, 'work/state')); renameSync(path.join(base, 'linked/state'), path.join(base, 'work/state'));
  ok(eq(linked && linked.handoffs, []), 'a project left out for good (its folder is a link) does not stop the publish', linked);
  const tipOf = () => String(execFileSync('git', ['--git-dir', remote, 'rev-parse', 'curator-cloud'])); const was = tipOf(); const url = String(git(['config', 'remote.origin.url'])).trim(); page(4); git(['add', '-A']); git(['commit', '-qm', 'o']); git(['config', 'remote.origin.url', `${url}-away`]); git(['config', 'remote.origin.pushurl', url]); let off = null; try { await direct(); } catch (e) { off = e.code; } git(['config', 'remote.origin.url', url]); git(['config', '--unset', 'remote.origin.pushurl']); ok(off && off !== 'push-refused' && tipOf() === was, 'the list could not be fetched: nothing is published, that is not “GitHub has none”', off);
  const id = String(git(['rev-parse', `HEAD:${OWN}`])).trim(); const loose = path.join(home, '.knowledge-git/objects', id.slice(0, 2), id.slice(2)); renameSync(loose, `${loose}.away`); let hurt = null; try { await direct(); } catch (e) { hurt = e.code; } renameSync(`${loose}.away`, loose); ok(hurt === 'git-failed' && tipOf() === was, 'a ledger of `main` that this folder cannot read: said, not published without a word', hurt);
  execFileSync('git', ['--git-dir', remote, 'branch', '-m', 'main', 'gone']); let none = null; try { await direct(); none = manifest(); } catch (e) { none = e.code; } execFileSync('git', ['--git-dir', remote, 'branch', '-m', 'gone', 'main']); ok(none && none.list_domains && !('cloud' in none), 'GitHub has no `main`: published as without this piece, without the part', typeof none === 'string' ? none : Object.keys(none));
  page(5); await push(); ok(cloud().through === 4, 'and the next one proves everything again', cloud());
  ledger(line(4, { files: ['acme/wiki/concepts/p3.md'] }), line(5, { files: ['acme/wiki/concepts/late.md'] })); await push(); const early = String(execFileSync('git', ['--git-dir', remote, 'rev-parse', 'main'])).trim(); w('acme/wiki/concepts/late.md', 'x'); await push(); const five = cloud().through; execFileSync('git', ['--git-dir', remote, 'update-ref', 'refs/heads/main', early]); page(6); git(['add', '-A']); git(['commit', '-qm', 'b']); await direct();
  ok(five === 5 && cloud().through === 4, 'main is put back on GitHub to before that page: its save is not proven any more', [five, cloud()]);
  CC.setCloudDomains(['work']); renameSync(path.join(base, 'acme'), path.join(base, 'secret-renamed-brain')); git(['add', '-A']); git(['commit', '-qm', 'r']); git(['push', '-qf', 'origin', 'HEAD:main']); await direct();
  const closedFiles = execFileSync('git', ['--git-dir', remote, 'ls-tree', '-r', '--name-only', 'curator-cloud']).toString().trim().split('\n').filter(Boolean);
  const closedAll = closedFiles.map((p) => `${p}\n${execFileSync('git', ['--git-dir', remote, 'show', `curator-cloud:${p}`]).toString()}`).join('\n');
  const closedBrain = cloud().brains[A];
  ok(!closedAll.includes('secret-renamed-brain') && closedBrain && closedBrain.open === false && closedBrain.slug === 'acme', 'a phone-made brain unticked and renamed at home: no file of the built copy and not the manifest holds the new name; the entry is closed under the name the server already had', closedBrain);
}
done();

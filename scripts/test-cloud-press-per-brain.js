#!/usr/bin/env node
/**
 * test-cloud-press-per-brain.js: the ticks for Claude & ChatGPT are kept and compared per brain (v4.25.0).
 *
 *   §1  unticked on a computer whose clock runs behind, and any write of the app on one that had not heard of it
 *   §2  a brain made from a save on one computer, another going back on the other
 *   §3  made from a save, gone back, made again; and what he says in between
 *   §4  the recording switch, the same way
 *   §5  files of an app of v4.24: the newest list wins, until somebody presses
 *   §6  a tick or an untick on one computer, a rename or a delete on the other
 *   §7  a brain of the server on the name of a brain from home
 *   §8  what the page could not show, and files somebody damaged
 *   §9  500 random stories with three computers and three clocks, against a dumb count, and with the real server
 *
 * Several computers in one process: each has its own user data and its own knowledge folder, and a backup() that brings the
 * settings files and the folders to all. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, renameSync, cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 900)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 700)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-press-per-brain-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1'; mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CC = await import('../src/brain/cloud-config.js'); const M = await import('../src/brain/cloud-manifest.js');
const { cloudSettingsDir } = await import('../src/brain/paths.js'); const { withCloudMark } = await import('../src/brain/cloud-brain.js'); const { installId } = await import('../src/brain/working-state.js');
const A = 'aaaaaaaa', B = 'bbbbbbbb', SERVER = 'curator-abc123', T0 = Date.parse('2026-12-20T10:00:00.000Z'); const iso = (t) => new Date(t).toISOString();

let n = 0;
/** One computer: its id, its folders (name → id of the server, or null for a brain from home) and its clock. */
function computer(id, brains, clock = T0 + 1000) {
  const user = path.join(T, `u${++n}`), base = path.join(T, `d${n}`); mkdirSync(user); mkdirSync(base); writeFileSync(path.join(user, '.curator-install-id'), `${id}\n`);
  const pc = {
    id, clock, at: (p) => path.join(base, p), dir: cloudSettingsDir(base),
    o: () => { process.env.CURATOR_TEST_USER_DATA_DIR = user; if (installId() !== id) throw new Error(`not computer ${id}: ${installId()}`); return { domainsDir: base, now: pc.clock }; },
    make: (name, brain) => { mkdirSync(pc.at(name), { recursive: true }); writeFileSync(pc.at(`${name}/CLAUDE.md`), brain ? withCloudMark(`# Domain: ${name}\n`, brain) : `# Domain: ${name}\n`); },
    read: () => CC.readCloudSettings(pc.o()), ticks: () => pc.read().domains,
    file: (who = id) => { try { return readFileSync(path.join(pc.dir, `${who}.json`), 'utf8'); } catch { return null; } },
    put: (who, text) => { mkdirSync(pc.dir, { recursive: true }); writeFileSync(path.join(pc.dir, `${who}.json`), typeof text === 'string' ? text : JSON.stringify(text)); },
    press: (list) => CC.setCloudDomains(list, pc.o()), made: (name) => CC.tickCloudDomain(name, pc.o()), wentBack: (name) => CC.setCloudDomains(pc.ticks().filter((d) => d !== name), { ...pc.o(), press: false }),
    rename: (from, to) => { const move = CC.tickOfRename(from, pc.o()); if (to) renameSync(pc.at(from), pc.at(to)); else rmSync(pc.at(from), { recursive: true }); return move(to); },
  };
  for (const [name, brain] of Object.entries(brains)) pc.make(name, brain);
  return pc;
}
/** Random numbers that are the same in every run and repeat only after 2^32 draws. */
const randomFrom = (seed) => (k) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 4294967296) * k); };
const SERVER_FACTS = { on: true, worker: SERVER, subdomain: 'ana', accountId: 'a'.repeat(32), kvId: 'b'.repeat(32), deployedVersion: '6' };
const setUp = (pc, ticked) => CC.writeCloudSettings({ ...SERVER_FACTS, domains: ticked }, { ...pc.o(), now: T0, press: true });
/** These computers back up until each has what one of them knows, also the file of one that is not here. The folders stay as each story puts them. */
const backup = (...pcs) => {
  const newest = {}; for (const pc of pcs) for (const f of existsSync(pc.dir) ? readdirSync(pc.dir) : []) { const who = f.slice(0, -5), text = pc.file(who); if (!newest[who] || JSON.parse(text).at > JSON.parse(newest[who]).at) newest[who] = text; }
  for (const pc of pcs) for (const [who, text] of Object.entries(newest)) pc.put(who, text);
};
/** Two computers that know the same, with the ids both ways round: at one time the larger id used to win. */
const pairs = (brains, ticked, f) => [['11111111', 'eeeeeeee'], ['eeeeeeee', '11111111']].map(([a, b]) => { const here = computer(a, brains), there = computer(b, brains); setUp(here, ticked); backup(here, there); return f(here, there); });
const { ledgerLine } = await import('../src/brain/cloud-ledger.js'); const { DatabaseSync } = await import('node:sqlite'); const [G, S] = await Promise.all(['gate', 'saves'].map((f) => import(`../cloud/worker/${f}.js`)));
/** The list for the server, as a backup of these settings makes it. `folders`: name → id, as GitHub has them; `ids`: the brains the server made. */
const listOf = (settings, folders, ids, last = null, now = T0 + 9e9) => M.cloudPart({ records: { commit: 'x', kept: [], onGitHub: Object.keys(folders).map((d) => `${d}/wiki/a.md`), brains: Object.entries(folders).map(([name, id]) => ({ name, id, marked: !!id })),
  ledgers: ids.map((id, i) => ledgerLine({ server: SERVER, n: i + 1, sha: '1'.repeat(64), at: iso(T0), made: iso(T0), brain: id, state: 'made', files: ['a/wiki/a.md'], kept: 0 })) }, server: SERVER, settings, last, handoffs: [], now });
/** What the list tells the server about brain `id`, when GitHub has it under `name`, and every other ticked brain. */
const told = (settings, id, name) => listOf(settings, { ...Object.fromEntries(settings.domains.map((d) => [d, null])), [name]: id }, [id]).brains[id];
/** The real server: its gate, with the brains it made itself. publish(): one backup of this computer reaches it. */
function server(...first) {
  const db = new DatabaseSync(':memory:'); const sql = { exec: (q, ...v) => { const l = db.prepare(q).all(...v).map((r) => ({ ...r })); return { toArray: () => l, one: () => l[0], [Symbol.iterator]: () => l[Symbol.iterator]() }; } };
  const gate = G.openGate(sql, S.openSaves(sql)); gate.setRecording('claude', true); const ids = [], onGitHub = new Set(); let last = null;
  const start = (id) => { ids.push(id); const r = gate.start({ id, name: `n${id}`, slug: `n${id}`, project: 'p', brief: 'x', sha: 'y', app: 'claude' }, T0 - 9e8 + ids.length * 864e5); if (!r.ok || r.already) throw new Error(`start: ${JSON.stringify(r)}`); };
  first.forEach(start);
  return { start, close: () => db.close(), heardOf: (id) => onGitHub.has(id), open: (id) => db.prepare('SELECT closed FROM brains WHERE id = ?').get(id).closed === null, closedAt: (id) => db.prepare('SELECT closed FROM brains WHERE id = ?').get(id).closed,
    publish: (pc, now = 0) => { const s = pc.read(), folders = Object.fromEntries(readdirSync(pc.at('.')).filter((d) => !d.startsWith('.')).map((d) => [d, (/cloud_brain: *"?([0-9a-f]{8})/.exec(readFileSync(pc.at(`${d}/CLAUDE.md`), 'utf8')) || [])[1] || null])); for (const id of Object.values(folders)) onGitHub.add(id); last = listOf(s, folders, ids.filter((id) => onGitHub.has(id)), last, now || (last?.time || T0 + 9e9) + 1); gate.learn({ list_domains: { domains: s.domains }, cloud: last }, SERVER); } };
}

section('§1 unticked there with a clock that runs behind; here the app writes something and had not heard of it');
{
  const writes = {
    'that brain renamed': [(pc) => pc.rename('work', 'job'), ['home']],
    'another one renamed': [(pc) => pc.rename('home', 'house'), ['house']],
    'a brain made from a save, then a rename': [(pc) => { pc.make('acme', A); pc.made('acme'); pc.clock += 1000; pc.rename('home', 'house'); }, ['acme', 'house']],
    'a new version of the server': [(pc) => CC.writeCloudSettings({ ...pc.read(), deployedVersion: '7' }, pc.o()), ['home']],
    'the recording switch': [(pc) => CC.noteCloudRecording({ claude: true }, pc.o()), ['home']],
  };
  for (const [name, [write, want]] of Object.entries(writes)) {
    const got = pairs({ work: null, home: null }, ['home', 'work'], (here, there) => { there.clock = T0 - 9e6; there.press(['home']); here.clock = T0 + 9e6; write(here); backup(here, there); return [here.ticks(), there.ticks().filter((d) => d !== 'work')]; });
    ok(got.every(([a, b]) => eq(a, want) && eq(b, want)), `${name}: UNTICKED ON BOTH, whichever computer has the larger id`, got);
  }
}

section('§2 a brain made here, another one going back there');
{
  const got = pairs({ work: null, old: B }, ['work'], (here, there) => {
    here.made('old'); backup(here, there); here.make('acme', A); there.make('acme', A);
    here.made('acme'); there.wentBack('old'); backup(here, there); return [here.ticks(), there.ticks()];
  });
  ok(got.flat().every((t) => eq(t, ['acme', 'work'])), 'THE NEW ONE IS TICKED ON BOTH, the other is not', got);
}

section('§3 made from a save, gone back, made again');
{
  const got = pairs({ work: null, acme: A }, ['work'], (here, there) => { here.made('acme'); here.clock++; here.wentBack('acme'); const gone = here.ticks(); here.clock++; here.made('acme'); backup(here, there); return [gone, here.ticks(), there.ticks()]; });
  ok(got.every((g) => eq(g, [['work'], ['acme', 'work'], ['acme', 'work']])), 'the app may close and open its own brain again', got);
  const his = pairs({ work: null, acme: A }, ['work'], (here, there) => {
    here.made('acme'); backup(here, there); there.clock = T0 + 5000; there.press(['work']); here.clock = T0 + 9000; here.wentBack('acme'); here.clock += 9000; here.made('acme'); backup(here, there);
    const closed = [here.ticks(), there.ticks(), told(here.read(), A, 'acme'), here.read().brains[A]]; here.clock += 9000; here.press(['acme', 'work']); backup(here, there); return [...closed, here.ticks(), there.ticks()];
  });
  ok(his.every(([a, b]) => eq(a, ['work']) && eq(b, ['work'])), 'HE UNTICKED IT ON THE OTHER COMPUTER in between, unheard: the app does not open it', his);
  ok(his.every(([, , list, press]) => list.open === false && list.at === iso(T0 + 19000) && eq(press, { open: false, at: iso(T0 + 19000) })), 'and the list says closed, later than the app’s opening is told, which the server may have heard', his.map((h) => h.slice(2, 4)));
  ok(his.every((h) => eq(h[4], ['acme', 'work']) && eq(h[5], ['acme', 'work'])), 'he ticks it again: ticked on both', his);
  const pc = computer('11111111', { work: null, acme: A }); setUp(pc, ['acme', 'work']); pc.wentBack('acme'); const gone = pc.ticks(); pc.clock++; pc.made('acme'); ok(eq(gone, ['work']) && eq(pc.ticks(), ['acme', 'work']) && pc.read().brains[A].at === iso(T0 + 2001), 'one that he ticked himself goes back and is made again: his yes still stands, told later than the closing in between', [gone, pc.read()]);
  const twice = JSON.stringify(his.map((h) => h[0])); pc.clock += 9000; pc.press(['work']); pc.clock += 9000; pc.made('acme'); const first = pc.file(); pc.clock += 9000; pc.made('acme'); pc.clock += 9000; pc.made('acme'); ok(twice && pc.file() === first && eq(pc.ticks(), ['work']), 'he closed it, and the app opens it again and again: nothing is written', pc.file());
  // The same two stories at the server.
  const shut = pairs({ work: null, acme: A }, ['work'], (here, there) => { const srv = server(A); here.made('acme'); backup(here, there); srv.publish(here); there.clock = T0 + 5000; there.press(['work']); here.clock = T0 + 9000; here.wentBack('acme'); here.clock += 9000; here.made('acme'); srv.publish(here); const before = srv.open(A); backup(here, there); srv.publish(here); srv.publish(there); return [before, srv.open(A), here.ticks(), there.ticks()]; });
  ok(shut.every((g) => eq(g, [true, false, ['work'], ['work']])), 'HE UNTICKED IT WHERE NOBODY HAD HEARD, and the app made it again: CLOSED ON THE SERVER TOO', shut);
  const same = pairs({ work: null, acme: A }, ['acme', 'work'], (here, there) => { const srv = server(A); srv.publish(here); here.clock = T0 + 9000; here.wentBack('acme'); srv.publish(here); const gone = srv.open(A); here.clock += 9000; here.made('acme'); srv.publish(here); const back = srv.open(A); here.clock += 9000; here.press(['work']); srv.publish(here); return [gone, back, srv.open(A)]; });
  ok(same.every((g) => eq(g, [false, true, false])), 'HIS YES, taken back and made again by the app: open on the server as at home; and he can close it', same);
}

section('§4 the recording switch');
{
  const off = pairs({ work: null, home: null }, ['home', 'work'], (here, there) => { CC.noteCloudRecording({ claude: true, chatgpt: true }, here.o()); backup(here, there); there.clock = T0 - 9e6; CC.noteCloudRecording({ claude: false, chatgpt: false }, there.o()); here.clock = T0 + 9e6; here.rename('home', 'house'); backup(here, there); return [here.read().recording, there.read().recording]; });
  ok(off.flat().every((r) => eq(r, { claude: false, chatgpt: false })), 'TURNED OFF THERE, the app writes something here, unheard: off on both', off);
  const both = pairs({ work: null }, ['work'], (here, there) => { CC.noteCloudRecording({ claude: true }, here.o()); CC.noteCloudRecording({ claude: true, chatgpt: true }, there.o()); const same = [here, there].map((pc) => JSON.parse(pc.file()).recordingAt); backup(here, there); return [here.read().recording, there.read().recording, same]; });
  ok(both.every(([a, b, [x, y]]) => x === y && eq(a, { claude: true, chatgpt: false }) && eq(b, a)), 'two switches at one time: on is what both allow', both);
  const pc = computer('11111111', { work: null }); setUp(pc, ['work']); CC.noteCloudRecording({ claude: true }, pc.o()); const at = JSON.parse(pc.file()).recordingAt; pc.clock += 9000; pc.press([]); ok(JSON.parse(pc.file()).recordingAt === at && !('recordingAt' in pc.read()) && !('taken' in pc.read()), 'another change carries it on with its time; what is only for the files is not handed out', pc.read());
}

section('§5 files of an app of v4.24');
{
  const old = (by, at, domains, more = {}) => ({ v: 1, at: iso(at), by, ...SERVER_FACTS, domains, deployedAt: iso(T0), migrationTag: 'v1', adminOn: '11111111', updatesOn: null, ...more });
  /** What such an app reads: the names in the newest file, and nothing else. */
  const v424 = (pc) => readdirSync(pc.dir).map((f) => JSON.parse(readFileSync(path.join(pc.dir, f), 'utf8'))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.by < b.by ? 1 : -1))[0];
  const world = () => { const pc = computer('11111111', { work: null, home: null, extra: null, acme: A }, T0 + 9000); pc.put('11111111', old('11111111', T0, ['acme', 'extra', 'home'])); pc.put('eeeeeeee', old('eeeeeeee', T0 + 1000, ['acme', 'home', 'work'])); return pc; };
  /** The older app presses on a computer that has this one's file; what it does not know it leaves out. */
  const older = (pc, at, change) => { const s = v424(pc); pc.put('eeeeeeee', old('eeeeeeee', Math.max(at, Date.parse(s.at) + 1), change(s.domains), { deployedVersion: s.deployedVersion })); };
  {
    const pc = world(); const was = [pc.file(), pc.file('eeeeeeee')]; const s = pc.read();
    ok(eq(s.domains, ['acme', 'home', 'work']) && eq(s.names, { [A]: 'acme' }) && s.brains[A].open === true, 'two such files: the ticks are those of the newer one', s);
    ok(eq([pc.file(), pc.file('eeeeeeee')], was) && readdirSync(pc.dir).length === 2, 'reading leaves every byte as it was');
    CC.writeCloudSettings({ ...pc.read(), deployedVersion: '7' }, pc.o()); ok(eq(pc.ticks(), s.domains) && eq(v424(pc).domains, s.domains), 'after the first write here the answer is the same, and an app of v4.24 sees the same names', [pc.read(), v424(pc).domains]);
    pc.clock += 1000; pc.rename('home', 'house'); pc.rename('acme', 'kilns'); ok(eq(pc.ticks(), ['house', 'kilns', 'work']) && eq(JSON.parse(pc.file('eeeeeeee')).domains, ['acme', 'home', 'work']) && eq(v424(pc).domains, pc.ticks()), 'renamed in the app: THE TICK FOLLOWS, although the other file still says the old names', pc.ticks());
    older(pc, T0 + 30000, (d) => d); ok(eq(pc.ticks(), ['house', 'kilns', 'work']), 'the older app saves anything else: nothing changes', pc.ticks());
    older(pc, T0 + 40000, (d) => d.filter((x) => x !== 'house')); ok(eq(pc.ticks(), ['kilns', 'work']), 'the older app unticks one: unticked', pc.ticks());
    pc.clock = T0 + 50000; pc.made('house'); ok(eq(pc.ticks(), ['kilns', 'work']), 'and the app here does not open it again', pc.ticks());
    pc.press(['house', 'work']); ok(eq(pc.ticks(), ['house', 'work']), 'he does', pc.ticks());
    older(pc, T0 + 60000, (d) => [...d, 'extra', 'kilns'].sort()); ok(eq(pc.ticks(), ['extra', 'house', 'kilns', 'work']), 'a later list of that computer is taken in again', pc.ticks());
  }
  {
    // The first thing that happens after the update is a rename: no file knows an id or a key yet.
    const pc = world(); pc.rename('acme', 'kilns'); pc.clock++; pc.rename('home', 'house'); ok(eq(pc.ticks(), ['house', 'kilns', 'work']), 'THE VERY FIRST WRITE IS A RENAME: the ticks follow', [pc.ticks(), pc.file()]);
    const d = world(); d.rename('acme', null); d.clock++; d.rename('home', null); d.make('home', null); ok(eq(d.ticks(), ['work']), 'or a delete: the ticks go, also for a new brain of that name', d.ticks());
  }
  {
    // A list written before he pressed here, that comes later: its computer did not know.
    const pc = world(); pc.press(['acme', 'work']); pc.make('new', B); pc.made('new'); pc.put('eeeeeeee', old('eeeeeeee', T0 + 5000, ['acme', 'extra', 'home', 'work']));
    ok(eq(pc.ticks(), ['acme', 'extra', 'new', 'work']), 'an older list that comes late: his later press stands, and A BRAIN IT COULD NOT KNOW IS NOT CLOSED BY IT', pc.ticks());
    pc.clock += 1000; pc.rename('work', 'job'); pc.put('eeeeeeee', old('eeeeeeee', T0 + 20000, ['new', 'work'])); ok(eq(pc.ticks(), ['job', 'new']), 'a list that knows only the old name of a renamed one means that one', pc.ticks());
  }
  {
    // DELETED HERE, then there again. The older app was away and still names it, for he ticked another brain there: that is no tick for this one.
    const story = (id, f) => { const pc = computer('11111111', { acme: id, work: null, extra: null }); setUp(pc, ['work']); pc.press(['acme', 'work']); const far = computer('88888888', { acme: id, work: null, extra: null }); backup(pc, far); pc.clock = T0 + 5000; pc.rename('acme', null); const list = (at, domains) => old('eeeeeeee', at, domains); return f(pc, far, list, id); };
    const both = (f) => [A, null].map((id) => story(id, f));
    const one = both((pc, far, list, id) => { pc.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); const gone = pc.ticks(); pc.make('acme', id); return [gone, pc.ticks()]; });
    ok(one.flat().every((t) => eq(t, ['extra', 'work'])), 'DELETED, AND A LATER LIST OF AN OLDER APP STILL NAMES IT: not ticked, also when it is there again', one);
    const seen = story(A, (pc, far, list) => { pc.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); pc.make('acme', A); return told(pc.read(), A, 'acme'); }); ok(seen.open === false && !!seen.at, 'and the server hears: closed', seen);
    const third = both((pc, far, list) => { far.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); far.clock = T0 + 12000; CC.noteCloudRecording({ claude: true }, far.o()); backup(pc, far); rmSync(path.join(pc.dir, 'eeeeeeee.json')); return [pc.ticks(), far.ticks()]; });
    ok(third.flat().every((t) => eq(t, ['extra', 'work'])), 'THE SAME WHEN A THIRD COMPUTER took that list in before it heard of the delete', third);
    const yes = both((pc, far, list, id) => { pc.make('acme', id); pc.clock = T0 + 7000; pc.press(['acme', 'work']); pc.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); const now = pc.ticks(); far.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); far.clock = T0 + 12000; CC.noteCloudRecording({ claude: true }, far.o()); backup(pc, far); return [now, pc.ticks(), far.ticks()]; });
    ok(yes.flat().every((t) => eq(t, ['acme', 'extra', 'work'])), 'he ticked it again: the later list takes nothing away from that, here and there', yes);
    const order = [false, true].map((gone) => [['88888888', 'eeeeeeee'], ['eeeeeeee', '88888888']].map(([x, y]) => { const pc = computer('11111111', { acme: A, work: null }); setUp(pc, ['work']); pc.clock = T0 + 6000; pc.press(['acme', 'work']); if (gone) { pc.rename('acme', null); pc.make('acme', A); pc.clock = T0 + 7000; pc.press(['acme', 'work']); } pc.put(x, { ...old(x, T0 + 9000, ['acme', 'work']) }); pc.put(y, { ...old(y, T0 + 8000, ['work']) }); return pc.ticks(); }));
    ok(order[0].every((t) => eq(t, ['acme', 'work'])), 'two older apps: the later of their lists counts, whatever their files are called', order[0]);
    ok(order[1].every((t) => eq(t, ['work'])), 'but of a brain that was deleted once, only the one that closes it counts, until he ticks it in this app', order[1]);
    const no = story(A, (pc, far, list) => { pc.make('acme', A); pc.clock = T0 + 7000; pc.press(['acme', 'work']); pc.put('eeeeeeee', list(T0 + 9000, ['extra', 'work'])); return pc.ticks(); }); ok(eq(no, ['extra', 'work']), 'and a later list without it closes it', no);
    // THE APP'S CLOSING IS AN ACT LIKE A PRESS: only a tick after it, in an updated app, opens the brain again. A list of an older app never does.
    const world = (id, ...who) => { const pcs = who.map((w) => computer(w, { acme: id, work: null, extra: null })); setUp(pcs[0], ['work']); pcs[0].press(['acme', 'work']); backup(...pcs); return pcs; };
    const kinds = (f) => [A, null].map((id) => f(id)); const list = (at, domains) => old('eeeeeeee', at, domains); const closed = (t) => eq(t, ['extra', 'work']);
    const twice = kinds((id) => { const [pc] = world(id, '11111111'); pc.clock = T0 + 3000; pc.press(['work']); pc.clock = T0 + 5000; pc.rename('acme', null); pc.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); pc.make('acme', id); const t = [pc.ticks()]; if (id) t.push(told(pc.read(), id, 'acme').open ? 'OPEN' : ['extra', 'work']); return t; });
    ok(twice.flat().every(closed), 'UNTICKED FIRST, THEN DELETED: a later list of an older app does not open it', twice);
    const unheard = kinds((id) => { const [pc, far] = world(id, '11111111', '88888888'); pc.press(['work']); backup(pc, far); far.clock = T0 + 3000; far.press(['acme', 'extra', 'work']); pc.clock = T0 + 5000; pc.rename('acme', null); backup(pc, far); pc.make('acme', id); return [pc.ticks(), far.ticks()]; });
    ok(unheard.flat().every(closed), 'TICKED ELSEWHERE, AND DELETED HERE where nobody had heard of that tick: the delete is the later act', unheard);
    const fresh = kinds((id) => { const [pc, far] = [computer('11111111', { acme: id, work: null, extra: null }), computer('88888888', { acme: id, work: null, extra: null })]; for (const c of [pc, far]) c.put('eeeeeeee', list(T0, ['acme', 'work'])); pc.clock = T0 + 5000; pc.rename('acme', null); far.put('eeeeeeee', list(T0 + 9000, ['acme', 'extra', 'work'])); far.clock = T0 + 12000; CC.noteCloudRecording({ claude: true }, far.o()); const alone = far.ticks(); backup(pc, far); pc.make('acme', id); const t = [pc.ticks(), far.ticks()]; if (id && pc.read().brains[id].at !== iso(T0 + 9000)) t.push(['the server was told the yes of that list: closed with an older time it would stay open', pc.read().brains]); pc.clock = T0 + 20000; pc.press(['acme', 'extra', 'work']); backup(pc, far); return [alone, t, [pc.ticks(), far.ticks()]]; });
    ok(fresh.every(([a, t]) => eq(a, ['acme', 'extra', 'work']) && t.every(closed)), 'A THIRD COMPUTER, set up by the older app, that had not heard of the delete and wrote its list down as its own: closed on both when they meet', fresh);
    ok(fresh.every(([, , t]) => t.every((x) => eq(x, ['acme', 'extra', 'work']))), 'then he ticks it in this app: open on both', fresh);
    const undo = [false, true].map((before) => { const pc = computer('11111111', { work: null, extra: null }); setUp(pc, ['work']); pc.make('acme', A); pc.made('acme'); const his = () => pc.put('eeeeeeee', list(T0 + 3000, ['work'])); pc.clock = T0 + 5000; if (before) his(); pc.wentBack('acme'); if (!before) his(); pc.clock = T0 + 8000; pc.made('acme'); return pc.ticks(); });
    ok(undo.every((t) => eq(t, ['work'])), 'he unticked it on the older one; the app here took it back and made it again: HIS CLOSING STANDS, whenever that list arrives', undo);
    const again = (() => { const [pc] = world(A, '11111111'); pc.clock = T0 + 3000; pc.press(['work']); pc.clock = T0 + 4000; pc.rename('acme', null); pc.make('acme', A); pc.put('eeeeeeee', list(T0 + 6000, ['acme', 'extra', 'work'])); pc.clock = T0 + 8000; pc.made('acme'); return pc.ticks(); })();
    ok(closed(again), 'and the app opening its own brain again gives an older list no weight', again);
    const lists = [true, false].map((first) => { const [pc, far] = world(A, '11111111', '88888888'); far.clock = T0 + 4000; far.press(['work']); const last = () => pc.put('eeeeeeee', list(T0 + 6000, ['acme', 'extra', 'work'])); last(); if (first) { pc.clock = T0 + 7000; CC.noteCloudRecording({ claude: true }, pc.o()); } backup(pc, far); return [pc.ticks(), far.ticks()]; });
    ok(lists[0].every(closed) && lists[1].every((t) => eq(t, ['acme', 'extra', 'work'])), 'DECIDED SO: unticked in this app, then ticked on the older one. When that list came here before the untick, it stays closed; when both come together, it opens', lists);
  }
  {
    // Deleted, restored, ticked on B; A (unheard) gets a LATER v4.24 list naming it and publishes "closed" with the list's time.
    const listAt = T0 + 9000;
    const reopen = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
      const srv = server(A); srv.publish(a);
      a.clock = T0 + 4000; a.rename('acme', null); backup(a, b);
      for (const pc of [a, b]) if (!existsSync(pc.at('acme'))) pc.make('acme', A);
      b.clock = T0 + 6000; b.press(['acme', 'work']);
      a.put('cccccccc', old('cccccccc', listAt, ['acme', 'work'])); srv.publish(a);
      const closedFirst = srv.open(A); backup(a, b); srv.publish(b);
      const out = [closedFirst, srv.open(A), b.read().brains[A], told(b.read(), A, 'acme')]; srv.close(); return out;
    });
    ok(reopen.every(([closedFirst, openAfter, brain, sent]) => closedFirst === false && openAfter === true && brain.open === true && brain.at > iso(listAt) && sent.open === true && sent.at > iso(listAt)),
      'deleted, restored, ticked on B; A published a later v4.24 list first: OPEN ON THE SERVER once B reaches it, with time after the list', reopen);
    const staysClosed = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
      const srv = server(A); srv.publish(a);
      a.clock = T0 + 4000; a.rename('acme', null); backup(a, b);
      for (const pc of [a, b]) if (!existsSync(pc.at('acme'))) pc.make('acme', A);
      a.put('cccccccc', old('cccccccc', listAt, ['acme', 'work'])); srv.publish(a);
      backup(a, b); srv.publish(b);
      const out = [srv.open(A), b.ticks(), told(b.read(), A, 'acme')]; srv.close(); return out;
    });
    ok(staysClosed.every(([openAfter, ticks, sent]) => openAfter === false && eq(ticks, ['work']) && sent.open === false),
      'without a new tick after the delete, the later v4.24 list still leaves it closed on the server and at home', staysClosed);
    // Restored, ticked on B, unticked on A; the list of v4.24 names it later than both, and B tells the server before it hears of the untick.
    const shutAgain = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
      const srv = server(A); srv.publish(a);
      a.clock = T0 + 4000; a.rename('acme', null); backup(a, b);
      for (const pc of [a, b]) if (!existsSync(pc.at('acme'))) pc.make('acme', A);
      b.clock = T0 + 6000; b.press(['acme', 'work']); backup(a, b); a.clock = T0 + 7000; a.press(['work']);
      b.put('cccccccc', old('cccccccc', listAt, ['acme', 'work'])); srv.publish(b); const between = srv.open(A);
      backup(a, b); srv.publish(a); srv.publish(b); const out = [between, srv.open(A), a.ticks(), b.ticks()]; srv.close(); return out;
    });
    ok(shutAgain.every((g) => eq(g, [true, false, ['work'], ['work']])), 'RESTORED, TICKED ON B, UNTICKED ON A, an older v4.24 list in between: CLOSED ON THE SERVER TOO', shutAgain);
    // The same, but the restored brain is deleted once more instead: the tick on B, told in between, does not outlive that.
    const goneAgain = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
      const srv = server(A); srv.publish(a);
      a.clock = T0 + 4000; a.rename('acme', null); backup(a, b);
      for (const pc of [a, b]) if (!existsSync(pc.at('acme'))) pc.make('acme', A);
      b.clock = T0 + 6000; b.press(['acme', 'work']); b.put('cccccccc', old('cccccccc', listAt, ['acme', 'work'])); srv.publish(b); const between = srv.open(A);
      a.clock = T0 + 7000; a.rename('acme', null); a.make('acme', A); backup(a, b); srv.publish(a); srv.publish(b); const out = [between, srv.open(A), a.ticks(), b.ticks()]; srv.close(); return out;
    });
    ok(goneAgain.every((g) => eq(g, [true, false, ['work'], ['work']])), 'and deleted a second time instead of unticked: closed on the server too', goneAgain);
  }
  {
    // The reading of pull request 213. B's clock (or the older app's) runs an hour ahead, or all are right and the older app writes twice within a second.
    const restored = (a, b, srv) => { srv.publish(a); a.clock = T0 + 4000; a.rename('acme', null); backup(a, b); for (const pc of [a, b]) if (!existsSync(pc.at('acme'))) pc.make('acme', A); };
    for (const [what, ahead, gap] of [['the clock of B an hour ahead', 36e5, 50000], ['every clock right, two lists within a second', 0, 400]]) {
      const got = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
        const srv = server(A); restored(a, b, srv); const c = (at, domains) => a.put('cccccccc', old('cccccccc', Math.max(at, Date.parse(v424(a).at) + 1), domains));
        if (ahead) { b.clock = T0 + ahead; CC.noteCloudRecording({ claude: true }, b.o()); backup(a, b); }
        a.clock = T0 + 9000; a.press(['acme', 'work']); backup(a, b); srv.publish(a);
        c(T0 + 10000, ['acme', 'work']); backup(a, b); srv.publish(a); const named = srv.open(A);
        c(T0 + 10000 + gap, ['work']); backup(a, b); srv.publish(a); srv.publish(b); const off = [srv.open(A), a.ticks(), b.ticks()];
        a.clock = T0 + 70000; a.press(['acme', 'work']); backup(a, b); srv.publish(a); const on = srv.open(A); a.clock = T0 + 80000; a.press(['work']); backup(a, b); srv.publish(a); srv.publish(b);
        const out = [named, ...off, on, srv.open(A)]; srv.close(); return out;
      });
      ok(got.every((g) => eq(g, [true, false, ['work'], ['work'], true, false])), `restored, ticked, named by the older app and unticked there, ${what}: CLOSED ON THE SERVER; ticked and unticked here once more: closed again`, got);
    }
    const back = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => {
      const srv = server(A); restored(a, b, srv); a.clock = T0 + 6000; a.press(['acme', 'work']); a.put('cccccccc', old('cccccccc', T0 + 36e5, ['acme', 'work'])); backup(a, b); srv.publish(a);
      const out = []; for (const [i, list] of [['work'], ['acme', 'work'], ['work'], ['acme', 'work']].entries()) { a.clock = T0 + 10000 * (i + 1); a.press(list); backup(a, b); srv.publish(a); srv.publish(b); out.push(srv.open(A)); }
      srv.close(); return [out, a.ticks(), b.ticks()];
    });
    ok(back.every((g) => eq(g, [[false, true, false, true], ['acme', 'work'], ['acme', 'work']])), 'a list of the older app from an hour ahead; he unticks and ticks here, twice: THE SERVER FOLLOWS EACH PRESS', back);
    // The backup that goes out in the same second as his tick: an opening is not left out for that second.
    const soon = pairs({ acme: A, work: null }, ['acme', 'work'], (a, b) => { const srv = server(A); restored(a, b, srv); srv.publish(a, T0 + 5000); const shut = srv.open(A); a.clock = T0 + 6000; a.press(['acme', 'work']); srv.publish(a, T0 + 6000); const out = [shut, srv.open(A)]; srv.close(); return out; });
    ok(soon.every((g) => eq(g, [false, true])), 'restored and ticked, and sent in that very moment: open on the server at once', soon);
  }
  {
    // 200 random stories: two computers with this app, one with the older one. The dumb count knows only: what was the last act in this app?
    const rnd = randomFrom(20261227); const wrong = []; const seen = { shut: 0, open: 0 };
    for (let n = 0; n < 200 && wrong.length < 3; n++) {
      const id = n % 2 ? A : null, pcs = ['11111111', '88888888'].map((w) => computer(w, { acme: id, work: null })), far = computer('eeeeeeee', { acme: id, work: null }); let time = T0 + 1000, last = null; const shown = [], all = [...pcs, far];
      setUp(pcs[0], ['acme', 'work']); backup(...all); const here = (pc) => existsSync(pc.at('acme'));
      const act = (pc, open) => { const at = JSON.parse(pc.file()).at; if (!last || at > last.at || (at === last.at && !open)) last = { open, at }; };
      const share = (l) => { backup(...l); const is = l.map(here); const to = n % 3 === 0 ? is.some(Boolean) : is.every(Boolean); for (const pc of l) if (here(pc) !== to) { if (to) pc.make('acme', id); else rmSync(pc.at('acme'), { recursive: true }); } };
      for (let step = 0; step < 12; step++) {
        time += 1 + rnd(5000); const pc = pcs[rnd(2)]; pc.clock = time; const kind = rnd(8), t = pc.ticks(); shown.push([kind, pc.id]);
        if (kind === 0 && here(pc)) { pc.rename('acme', null); act(pc, false); last.gone = true; }
        else if (kind === 1 && !here(pc)) pc.make('acme', id);
        else if (kind === 2 && here(pc)) { const open = !t.includes('acme'); pc.press(open ? [...t, 'acme'] : t.filter((d) => d !== 'acme')); act(pc, open); }
        else if (kind === 3) CC.noteCloudRecording({ claude: rnd(2) === 1 }, pc.o());
        else if (kind < 6) older(far, time, (d) => (rnd(3) ? d : d.includes('acme') ? d.filter((x) => x !== 'acme') : [...d, 'acme']));
        else share([[...pcs], [pc, far], all][rnd(3)]);
      }
      share(all); share(all); for (const pc of pcs) if (!here(pc)) pc.make('acme', id);
      const open = pcs.map((pc) => pc.ticks().includes('acme')); const list = id && told(pcs[0].read(), id, 'acme');
      if (open[0] !== open[1] || (last?.gone && !last.open && (open[0] || list?.open))) wrong.push({ n, last, open, list, shown }); seen[open[0] ? 'open' : 'shut']++;
      for (const pc of all) rmSync(pc.at('.'), { recursive: true });
    }
    ok(!wrong.length && seen.open > 30 && seen.shut > 30, `200 random stories with an older app: NO BRAIN THAT WAS DELETED LAST IS OPEN, and both agree (${seen.open} open, ${seen.shut} closed)`, wrong.length ? wrong[0] : seen);
  }
  {
    // 600 random stories of three computers, one with the older app, a GitHub between them, and the real server, which hears each
    // backup of the two others. In one third every clock is right, in one each is up to an hour wrong, in one up to a day; the server
    // hears each list with the clock of the computer that sends it. `word`: the last act on the brain anywhere, by time; `list`: the last list of the older app naming it.
    const rnd = randomFrom(20261228);
    const wrong = []; const seen = { story: 0, open: 0, shut: 0, byList: 0, unsaid: 0, tie: 0 };
    for (let n = 0; n < 600 && wrong.length < 3; n++) {
      const [one, two, far, github] = ['11111111', '88888888', 'eeeeeeee', '99999999'].map((w) => computer(w, { acme: A, work: null })), pcs = [one, two], srv = server(A); let time = T0 + 1000, word = { open: true, at: '' }, list = ''; const told = []; let unsaid = false;
      const wrongBy = [0, 36e5, 864e5][n % 3], skew = Object.fromEntries([one, two, far].map((pc) => [pc.id, wrongBy && rnd(2 * wrongBy) - wrongBy]));
      const here = (pc) => existsSync(pc.at('acme')), put = (pc, is) => { if (is && !here(pc)) pc.make('acme', A); else if (!is && here(pc)) rmSync(pc.at('acme'), { recursive: true }); };
      /** One backup: the files both ways, and the folder from whoever changed it since. */
      const sync = (pc) => { backup(pc, github); if (here(pc) !== pc.had) put(github, here(pc)); else put(pc, here(github)); pc.had = here(pc); if (pc !== far && !here(pc) && pc.read().brains?.[A]?.open) unsaid = true; if (pc !== far) srv.publish(pc, time + skew[pc.id]); };
      for (const pc of [...pcs, far]) pc.had = true; setUp(one, ['acme', 'work']); for (const pc of [one, two, far]) sync(pc);
      const act = (at, open) => { if (at > word.at || (at === word.at && !open)) word = { open, at }; }, wrote = (pc) => JSON.parse(pc.file()).at;
      for (let step = 0; step < 16; step++) {
        time += 1 + rnd(rnd(3) ? 5000 : 400); const pc = pcs[rnd(2)]; pc.clock = time + skew[pc.id]; const kind = rnd(10), t = pc.ticks(), was = pc.file(); told.push([kind, pc.id[0], time - T0]);
        if (kind === 0 && here(pc)) { pc.rename('acme', null); if (pc.file() !== was) act(wrote(pc), false); }
        else if (kind < 3 && !here(pc)) pc.make('acme', A);
        else if (kind < 5 && here(pc)) { const open = !t.includes('acme'); pc.press(open ? [...t, 'acme'] : t.filter((d) => d !== 'acme')); act(wrote(pc), open); }
        else if (kind === 5) { const had = v424(far).domains.includes('acme'); older(far, time + skew[far.id] + rnd(9000), (d) => (rnd(3) ? d : had ? d.filter((x) => x !== 'acme') : [...d, 'acme'])); const has = JSON.parse(far.file()).domains.includes('acme'); if (has) list = wrote(far); if (has !== had) act(wrote(far), has); }
        else sync(kind === 6 ? far : pc);
      }
      for (const pc of [far, ...pcs, ...pcs]) sync(pc); if (!here(github)) { one.make('acme', A); sync(one); sync(two); }
      // Known (`unsaid`): a list went out while its folder was gone and a tick counted, by a computer that had not heard of one of the two. Restored, it
      // stays closed on the server until he ticks it anew. And (`tie`): two acts of two computers, both before a list from hours ahead, can get one time
      // (pastList has a second for them all); then closed counts.
      // An opening from a clock that runs ahead is told when that time has come; a closing never waits.
      const home = pcs.map((pc) => pc.ticks().includes('acme')), atOnce = srv.open(A); time += 5 * 864e5; for (const pc of pcs) sync(pc); const open = srv.open(A), tie = !open && srv.closedAt(A) === one.read().brains[A].at, byList = list > word.at; srv.close();
      seen.story++; seen[home[0] ? 'open' : 'shut']++; if (home[0] && !word.open && byList) seen.byList++; if (home[0] && !open) seen[unsaid ? 'unsaid' : 'tie']++;
      if (home[0] !== home[1] || (home[0] !== open && !((unsaid || tie) && !open)) || (atOnce && !home[0]) || (open && !word.open && !byList)) wrong.push({ n, skew, home, atOnce, server: open, word, list, brain: JSON.parse(one.file()).brains[A], told });
      for (const pc of [one, two, far, github]) rmSync(pc.at('.'), { recursive: true });
    }
    ok(!wrong.length && seen.story === 600 && seen.unsaid < 30 && seen.tie < 4 && seen.open > 30 && seen.shut > 30, `600 random stories with an older app, clocks up to a day wrong, and the real server: HOME AND SERVER AGREE, and none is open whose last word was closed (${seen.open} open, ${seen.byList} of them by a later list of the older app; ${seen.shut} closed; known: ${seen.unsaid} and ${seen.tie} closed on the server only)`, wrong.length ? wrong[0] : seen);
  }
  {
    // The list is older than a rename here, and its computer had not heard. The old name has another brain now, or none.
    const story = (id, used, names = 1) => { const pc = computer('11111111', { acme: id, home: null }); setUp(pc, ['acme']); let name = 'acme'; for (let i = 1; i <= names; i++) { pc.clock = T0 + 2000 * i + 3000; pc.rename(name, `new${i}`); name = `new${i}`; } if (used) { pc.clock += 1000; pc.make('acme', null); } pc.put('eeeeeeee', old('eeeeeeee', T0 + 2000, ['acme', 'home'])); const read = pc.ticks(); if (!used) pc.make('acme', null); const later = pc.ticks(); pc.clock += 9000; CC.noteCloudRecording({ claude: true }, pc.o()); return [read, later, pc.ticks()]; };
    for (const [kind, id] of [['a brain from home', null], ['a brain of the server', A]]) {
      const got = [story(id, false), story(id, true), story(id, true, 3)]; ok(got.every((g, i) => g.every((t) => eq(t, ['home', i === 2 ? 'new3' : 'new1']))), `${kind} renamed AFTER such a list: the old name in it means that brain; A NEW BRAIN OF THE OLD NAME IS NOT TICKED`, got);
    }
    const many = story(A, false, 7)[0]; ok(eq(many, ['home', 'new7']), 'renamed so often that nobody knows the old name any more: it ticks nobody, and that list does not close the renamed one', many);
    // He had unticked it there before the rename: the list does not name it, and every name in it can be placed.
    const off = computer('11111111', { acme: A, home: null }); setUp(off, ['acme', 'home']); off.clock = T0 + 5000; off.rename('acme', 'new1'); off.put('eeeeeeee', old('eeeeeeee', T0 + 2000, ['home'])); ok(eq(off.ticks(), ['home']), 'a list without the name, from before the rename: he unticked it there, so it is closed', off.ticks());
    // The list is LATER than the rename, names the old name, and a new brain has it. Nobody can say whether it had heard.
    const late = (list) => { const pc = computer('11111111', { acme: A, home: null }); setUp(pc, ['acme', 'home']); pc.rename('acme', 'new1'); pc.make('acme', null); pc.put('eeeeeeee', old('eeeeeeee', T0 + 9000, list)); return pc.ticks(); };
    const [both, one] = [late(['acme', 'home', 'new1']), late(['acme', 'home'])]; ok(eq(both, ['home', 'new1']) && eq(one, ['home']), 'a list from after the rename, and a new brain has the old name: THE NEW ONE IS NOT TICKED BY IT; the renamed one stays only where the list says its new name', [both, one]);
    // Nothing is ticked but home; two had the name one after the other, or a third one has it and its folder is gone, or nobody had noted the first.
    const swap = (at, f) => { const pc = computer('11111111', { acme: A, two: B, h: null, home: null }); setUp(pc, ['acme', 'h', 'home', 'two']); pc.press(['h', 'home']); pc.clock = T0 + 2000; pc.rename('acme', 'x'); pc.clock++; f(pc); pc.put('eeeeeeee', old('eeeeeeee', at, ['acme', 'h', 'home'])); return pc.ticks(); };
    const both2 = (pc) => { pc.rename('two', 'acme'); pc.clock = T0 + 5000; pc.rename('acme', 'y'); }; const never = computer('11111111', { acme: A, home: null }); setUp(never, ['home']); never.rename('acme', 'x'); never.make('acme', null); never.put('eeeeeeee', old('eeeeeeee', T0 + 9000, ['acme', 'home']));
    const swaps = [swap(T0 + 9000, both2), swap(T0 + 3000, both2), swap(T0 + 9000, (pc) => { pc.rename('h', 'acme'); rmSync(pc.at('acme'), { recursive: true }); }), never.ticks()];
    ok(swaps.every((t) => !t.includes('x') && !t.includes('y')) && eq(swaps[3], ['home']), 'a name that several had: the list opens none of them; also when the first was never ticked and nobody had noted it', swaps);
    const own = computer('11111111', { acme: A, home: null }); setUp(own, ['acme', 'home']); own.rename('acme', 'new1'); own.make('acme', null); own.press(['acme', 'home', 'new1']); own.put('eeeeeeee', old('eeeeeeee', T0 + 9000, ['acme', 'home', 'new1'])); ok(eq(own.ticks(), ['acme', 'home', 'new1']), 'ticked here, it stays ticked', own.ticks());
    // One that got the name later is not meant either.
    const next = computer('11111111', { acme: null, two: B, home: null }); setUp(next, ['home', 'two']); next.clock = T0 + 5000; next.rename('acme', 'x'); next.clock++; next.rename('two', 'acme'); next.put('eeeeeeee', old('eeeeeeee', T0 + 2000, ['acme', 'home'])); const n1 = next.ticks(); const n2 = (next.put('eeeeeeee', old('eeeeeeee', T0 + 2000, ['home'])), next.ticks());
    ok(eq(n1, ['acme', 'home']) && eq(n2, ['home']), 'a brain that got the name after the list is not opened or closed by it', [n1, n2]);
  }
  {
    // Closed here, ticked in a list that has not heard of the renames; the settings files of two computers know them.
    const tick = (list, times, names) => pairs({ acme: A, home: null }, ['acme', 'home'], (here, there) => { here.press(['home']); backup(here, there); let name = 'acme'; for (let i = 1; i <= names; i++) { const pc = i % 2 ? here : there; pc.clock = T0 + 5000 * i; for (const c of [here, there]) if (c !== pc) renameSync(c.at(name), c.at(`new${i}`)); pc.rename(name, `new${i}`); name = `new${i}`; if (i < names) backup(here, there); } for (const pc of [here, there]) pc.put('cccccccc', old('cccccccc', times, list)); const one = [here.ticks(), there.ticks()]; backup(here, there); return [...one, here.ticks(), there.ticks()]; });
    const [a, b, c, d] = [tick(['acme', 'home'], T0 + 3000, 1), tick(['acme', 'home'], T0 + 3000, 2), tick(['acme', 'home'], T0 + 3000, 4), tick(['home', 'new5'], T0 + 27000, 6)];
    ok([[a, 1], [b, 2], [c, 4], [d, 6]].every(([g, i]) => g.every((p) => eq(p.slice(2), [['home', `new${i}`], ['home', `new${i}`]]))), 'a tick in such a list goes to the brain that was called so then, through every rename, on both computers', [a, b, c, d]);
    const lone = (list, at, f) => { const pc = computer('11111111', { acme: A, home: null }); setUp(pc, ['acme', 'home']); pc.press(['home']); f(pc); pc.put('eeeeeeee', old('eeeeeeee', at, list)); return pc.ticks(); };
    const fresh = lone(['acme', 'home'], T0 + 9000, (pc) => { pc.rename('acme', 'new1'); pc.make('acme', null); }); const known = lone(['acme', 'home'], T0 + 3000, (pc) => { pc.clock = T0 + 5000; pc.rename('home', 'house'); });
    const taken = lone(['acme', 'home'], T0 + 3000, (pc) => { pc.rename('acme', null); pc.make('x1', B); pc.press(['home', 'x1']); pc.clock++; pc.press(['home']); pc.clock = T0 + 5000; pc.rename('x1', 'acme'); });
    ok(eq(fresh, ['home']) && eq(known, ['acme', 'house']) && eq(taken, ['home']), 'the same when the renamed one was closed here; another rename does not matter; a brain that got the name since is not opened', [fresh, known, taken]);
    const away = lone(['away', 'home'], T0 + 3000, () => {}); ok(eq(away, ['away', 'home']), 'a folder that is only away, and nothing was renamed since: the tick waits for it', away);
    // A list is taken in once.
    const pc = computer('11111111', { work: null, home: null, acme: A }); setUp(pc, ['home']); pc.put('eeeeeeee', old('eeeeeeee', T0 + 900, ['home', 'work'])); const was = pc.ticks(); pc.press(['home']); pc.clock++; pc.rename('work', 'job'); pc.rename('acme', 'work'); ok(eq(was, ['home', 'work']) && eq(pc.ticks(), ['home']), 'a list that was taken in says nothing more about who gets one of its names', [was, pc.ticks()]);
    // A closed brain from home has moved away by hand; the list ticks the one of the server that he saw there.
    const seen = computer('11111111', { work: null, home: null, acme: A }); setUp(seen, ['home', 'work']); seen.press(['home']); renameSync(seen.at('work'), seen.at('else')); renameSync(seen.at('acme'), seen.at('work')); seen.put('eeeeeeee', old('eeeeeeee', T0 + 9000, ['home', 'work'])); renameSync(seen.at('work'), seen.at('kilns')); renameSync(seen.at('kilns'), seen.at('work')); ok(seen.read().brains?.[A]?.open === true, 'and a name whose brain from home is closed means the brain of the server that is there', seen.read());
  }
  {
    // First noted here at ten, noted elsewhere later: a list from between could know it.
    const pc = computer('11111111', { work: null, home: null }); setUp(pc, ['home', 'work']); const c = JSON.parse(pc.file()); for (const b of Object.values(c.brains)) b.since = iso(T0 + 9000); pc.put('88888888', { ...c, by: '88888888' }); pc.put('eeeeeeee', old('eeeeeeee', T0 + 5000, ['home'])); ok(eq(pc.ticks(), ['home']), 'when a brain was noted first: the first time of all files counts', pc.ticks());
  }
  {
    // A brain of the server is moved by hand, and nothing has noted it; the list of the other computer still says the old name.
    const pc = computer('11111111', { work: null, acme: A }); setUp(pc, ['acme', 'work']); renameSync(pc.at('acme'), pc.at('new')); pc.make('acme', null); pc.put('eeeeeeee', old('eeeeeeee', T0 + 500, ['acme', 'work'])); const one = pc.ticks();
    rmSync(path.join(pc.dir, 'eeeeeeee.json')); pc.press(['acme', 'new', 'work']); const c = JSON.parse(pc.file()); c.brains[A].name = 'acme'; c.brains[A].named = c.brains[A].since; pc.put(pc.id, c); pc.put('eeeeeeee', old('eeeeeeee', T0 + 9000, ['acme', 'work']));
    ok(eq(one, ['new', 'work']) && eq(pc.ticks(), ['acme', 'new', 'work']), 'the name in a list is the brain that is noted under it, not one from home that got the name since; and a list closes no brain it names', [one, pc.ticks()]);
  }
  {
    const pc = world(); pc.put('eeeeeeee', old('eeeeeeee', T0 + 1000, ['work'])); pc.rename('work', 'tmp'); pc.rename('acme', 'work'); ok(eq(pc.ticks(), ['tmp']), 'the name a list ticked has another brain now, one of the server: not ticked', pc.ticks());
    pc.put('eeeeeeee', { ...old('eeeeeeee', T0 + 20000, []), at: '2026-12-20T12:00:00+01:00' }); ok(pc.ticks().length === 0 && (pc.clock = T0 + 9e6, pc.press(['tmp']), eq(pc.ticks(), ['tmp'])), 'a time written another way is the same time', pc.read());
  }
}

section('§6 a press there, a rename or a delete here, unheard');
{
  for (const [kind, id] of [['a brain from home', null], ['a brain of the server', A]]) {
    const move = (pc) => { renameSync(pc.at('work'), pc.at('job')); };
    const off = pairs({ work: id, home: null }, ['home', 'work'], (here, there) => { there.clock = T0 + 2000; there.press(['home']); here.clock = T0 + 5000; here.rename('work', 'job'); move(there); backup(here, there); return [here.ticks(), there.ticks()]; });
    ok(off.flat().every((t) => eq(t, ['home'])), `${kind}, UNTICKED there and renamed here: not ticked under its new name`, off);
    // One from home has no id, so an unticked one is not followed: rather once more to tick than a yes for another brain.
    const want = id ? ['home', 'job'] : ['home', 'work'], says = id ? 'ticked under its new name' : 'THE TICK STAYS ON THE OLD NAME, and here nothing is written';
    const on = pairs({ work: id, home: null }, ['home'], (here, there) => { there.clock = T0 + 2000; there.press(['home', 'work']); here.clock = T0 + 5000; const was = here.file(); here.rename('work', 'job'); const same = here.file() === was; move(there); backup(here, there); return [here.ticks(), there.ticks(), same]; });
    ok(on.every(([a, b, same]) => eq(a, want) && eq(b, want) && (id || same)), `${kind}, TICKED there and renamed here: ${says}`, on);
    const late = pairs({ work: id, home: null }, ['home'], (here, there) => { here.rename('work', 'job'); there.clock = T0 + 9000; there.press(['home', 'work']); move(there); backup(here, there); return [here.ticks(), there.ticks()]; });
    ok(late.flat().every((t) => eq(t, want)), `${kind}, renamed here first, then ticked there under the old name: the same`, late);
    const gone = pairs({ work: id, home: null }, ['home'], (here, there) => { there.press(['home', 'work']); here.clock = T0 + 5000; here.rename('work', null); rmSync(there.at('work'), { recursive: true }); backup(here, there); for (const pc of [here, there]) pc.make('work', null); return [here.ticks(), there.ticks()]; });
    ok(gone.flat().every((t) => eq(t, ['home'])), `${kind}, ticked there and then deleted here: a new brain of that name is not ticked`, gone);
  }
  const pc = computer('11111111', { work: null, home: null }); setUp(pc, ['work']); pc.rename('work', 'job'); pc.make('work', null); const left = pc.ticks(); pc.clock++; pc.press(['job', 'work']); pc.clock++; pc.rename('job', 'task'); pc.clock++; pc.press(['task']); ok(eq(left, ['job']) && eq(pc.ticks(), ['task']) && eq(Object.keys(JSON.parse(pc.file()).brains), ['=work', '=work~2']), 'a new brain with an old name is another brain: its own ticks', [left, pc.ticks(), pc.file()]);
}

{
  const pc = computer('11111111', { old: null, secret: null, work: null, acme: A }); setUp(pc, ['old', 'work']); rmSync(pc.at('old'), { recursive: true }); pc.rename('acme', 'old'); pc.clock++; pc.rename('old', 'kilns'); pc.make('old', null); const one = pc.ticks();
  rmSync(pc.at('old'), { recursive: true }); pc.clock++; pc.press(['old', 'work']); pc.clock++; pc.rename('secret', 'old'); const two = pc.ticks(); pc.clock++; pc.rename('old', 'x'); pc.make('old', null); ok([one, two, pc.ticks()].every((t) => eq(t, ['work'])), 'A TICK LEFT BEHIND by a brain that is gone: nobody who is called so later has it, also after the next rename', [one, two, pc.ticks()]);
  const got = pairs({ old: null, secret: null, work: null }, ['work'], (here, there) => { there.press(['old', 'work']); for (const c of [here, there]) rmSync(c.at('old'), { recursive: true }); here.rename('secret', 'old'); renameSync(there.at('secret'), there.at('old')); backup(here, there); return [here.ticks(), there.ticks()]; });
  ok(got.flat().every((t) => eq(t, ['old', 'work'])), 'that tick set where this computer had not heard: it is for whoever is called so (a brain from home has only its name)', got);
  const older2 = pairs({ old: null, secret: null, work: null }, ['old', 'secret', 'work'], (here, there) => { for (const c of [here, there]) rmSync(c.at('old'), { recursive: true }); here.rename('secret', 'old'); here.press(['work']); there.clock = T0 + 9000; there.press(['secret', 'work']); there.clock++; there.press(['old', 'secret', 'work']); renameSync(there.at('secret'), there.at('old')); backup(here, there); return [here.ticks(), there.ticks()]; });
  ok(older2.flat().every((t) => eq(t, ['work'])), 'he unticked the brain that has the name now: an older tick under that name does not open it', older2);
  const back = pairs({ acme: A, work: null }, ['work'], (here, there) => { there.clock = here.clock = T0 + 5000; there.press(['acme', 'work']); here.made('acme'); here.clock -= 1; const c = JSON.parse(there.file()); c.brains[A].app = { open: false, at: c.brains[A].his.at }; there.put(there.id, c); backup(there); return [there.ticks()]; });
  ok(back.flat().every((t) => eq(t, ['work'])), 'his opening and the app’s closing at one time: closed', back);
  const tie = pairs({ old: null, work: null }, ['work'], (here, there) => { here.press(['old', 'work']); there.press(['old', 'work']); backup(here, there); const c = JSON.parse(there.file()); c.brains['=old'].his.open = false; there.put(there.id, c); backup(there, here); here.put(there.id, c); return [here.ticks(), there.ticks()]; });
  ok(tie.every(([a]) => eq(a, ['work'])), 'two presses on one brain at one time: the closing counts', tie);
}

{
  // Two brains with one name, on two computers that have not heard of each other.
  const got = pairs({ work: null }, ['work'], (here, there) => { here.make('notes', null); here.clock++; here.rename('notes', 'diary'); there.make('notes', null); there.clock = T0 + 9000; there.press(['notes', 'work']); backup(here, there); here.make('notes', null); there.make('diary', null); return [here.ticks(), there.ticks()]; });
  ok(got.flat().every((t) => eq(t, ['notes', 'work'])), 'A NEW BRAIN, never ticked and renamed here; another one of its first name ticked there: ONLY THE TICKED ONE IS', got);
}

section('§7 a brain of the server on the name of a brain from home');
{
  const pc = computer('11111111', { work: null, home: null, acme: A }); setUp(pc, ['home', 'work']); renameSync(pc.at('work'), pc.at('elsewhere')); renameSync(pc.at('acme'), pc.at('work'));
  ok(eq(pc.ticks(), ['home']) && told(pc.read(), A, 'work').open === false, 'NEVER TICKED, moved by hand onto a ticked name: not ticked, and the list says closed', [pc.read(), told(pc.read(), A, 'work')]);
  CC.noteCloudRecording({ claude: true }, pc.o()); pc.clock++; pc.rename('home', 'house'); const saved = pc.ticks(); renameSync(pc.at('work'), pc.at('kilns')); ok(eq(saved, ['house']) && !pc.ticks().includes('kilns') && !pc.read().names, 'also after another write, and after it moves away', [saved, pc.read()]);
  const w = computer('11111111', { work: null, home: null, acme: A }); setUp(w, ['home', 'work']); renameSync(w.at('work'), w.at('elsewhere')); renameSync(w.at('acme'), w.at('work')); w.put('eeeeeeee', { v: 1, ...SERVER_FACTS, by: 'eeeeeeee', at: iso(T0 + 500), domains: ['home', 'work'] });
  ok(eq(w.ticks(), ['home']), 'and a list of v4.24 that names it means the brain from home', w.read());
}

section('§8 what the page could not show');
{
  const pc = computer('11111111', { work: null, acme: A }); setUp(pc, ['acme', 'work']); cpSync(pc.at('acme'), pc.at('acme-2'), { recursive: true }); renameSync(pc.at('acme'), pc.at('acme-1')); pc.make('acme', null);
  const shown = pc.ticks(); CC.noteCloudRecording({ claude: true }, pc.o()); const second = readFileSync(pc.at('acme-2/CLAUDE.md'), 'utf8'); rmSync(pc.at('acme-2'), { recursive: true }); const back = pc.ticks(); mkdirSync(pc.at('acme-2')); writeFileSync(pc.at('acme-2/CLAUDE.md'), second); pc.clock++; pc.press(['work']); rmSync(pc.at('acme-2'), { recursive: true });
  ok(eq(shown, ['work']) && eq(back, ['acme-1', 'work']) && eq(pc.ticks(), ['work']), 'two folders with one id: not shown; the switch leaves its tick, HIS PRESS ON THE LIST AS IT WAS SHOWN closes it', [shown, back, pc.ticks()]);
  const t = computer('11111111', { work: null, acme: A }); setUp(t, ['acme', 'work']); cpSync(t.at('acme'), t.at('acme-2'), { recursive: true }); renameSync(t.at('acme'), t.at('acme-1')); t.make('acme', null); t.press(['acme-1', 'work']); ok(eq(t.ticks(), ['acme-1', 'work']), 'he ticks one of the two: that one is ticked', t.read());
  const m = computer('11111111', { work: null, acme: A }); setUp(m, ['acme', 'work']); renameSync(m.at('acme'), m.at('new')); CC.noteCloudRecording({ claude: true }, m.o()); renameSync(m.at('new'), m.at('.away')); ok(eq(m.ticks(), ['new', 'work']), 'moved by hand: the next write notes the name it was found under', m.file());
  const u = computer('11111111', { work: null, acme: A }); setUp(u, ['acme', 'work']); const text = readFileSync(u.at('acme/CLAUDE.md'), 'utf8'); rmSync(u.at('acme/CLAUDE.md')); mkdirSync(u.at('acme/CLAUDE.md')); const hid = u.ticks(); rmSync(u.at('acme/CLAUDE.md'), { recursive: true }); writeFileSync(u.at('acme/CLAUDE.md'), text);
  ok(eq(hid, ['work']) && eq(u.ticks(), ['acme', 'work']), 'a CLAUDE.md that cannot be read: not shown, and there again when it can be read', [hid, u.ticks()]);
  const x = computer('11111111', { work: null, home: null }); setUp(x, ['home', 'work']); const f = JSON.parse(x.file()); const hurt = { ...f, by: 'eeeeeeee', at: iso(T0 + 500), brains: { '=work': { name: 'work', his: { open: false, at: 'soon' } }, '../x': { name: 'x', his: { open: true, at: iso(T0) } }, '=shared-y': { name: 'shared-y', his: { open: true, at: iso(T0) } }, '=home': 7 } }; x.put('eeeeeeee', hurt);
  ok(eq(x.ticks(), ['home', 'work']), 'damaged words about a brain count as none, and `shared-…` is never ticked', x.ticks());
  x.put('eeeeeeee', { ...f, by: 'eeeeeeee', brains: undefined, taken: undefined, domains: [], at: '2026-12-20T14:00:00+05:00' }); ok(eq(x.ticks(), ['home', 'work']), 'a list from nine o’clock, written as fourteen of another place, is older than his press at ten', x.ticks());
  x.put('eeeeeeee', { ...f, by: 'eeeeeeee', at: iso(T0 + 500), domains: ['home'], brains: { [B]: { open: true, at: iso(T0) } }, taken: undefined }); x.make('two', B); ok(eq(x.ticks(), ['home', 'two']), 'a bare press on a brain of the server is his, and the list beside it speaks for the others', x.read());
  x.put('eeeeeeee', { ...f, by: 'eeeeeeee', at: iso(T0 + 500), domains: ['home', 'work'], brains: { [B]: { open: false, at: iso(T0 + 9e6) } }, taken: undefined }); x.press(['work']); rmSync(path.join(x.dir, 'eeeeeeee.json')); x.made('two'); ok(eq(x.ticks(), ['work']) && x.read().brains[B].open === false, 'his bare closing is carried on by the next write, although nobody knew that brain’s name', x.file());
  x.put('eeeeeeee', { ...f, by: 'eeeeeeee', at: iso(T0 + 9e6), worker: 'curator-ffffff', domains: ['home'], brains: { '=home': { name: 'home', his: { open: true, at: iso(T0 + 9e6) } } } }); ok(eq(x.ticks(), ['home']), 'a tick for one server is no yes for another', x.ticks());
}

section('§9 500 random stories');
{
  const rnd = randomFrom(20261226); const pick = (l) => l[rnd(l.length)];
  const wrong = []; const seen = { story: 0, open: 0, closed: 0, shut: 0, late: 0 };
  for (let story = 0; story < 500 && wrong.length < 3; story++) {
    const pcs = ['11111111', '88888888', 'eeeeeeee'].map((id) => computer(id, {})); const skew = pcs.map(() => rnd(40000) - 20000); let time = T0 + 1000; const srv = server(A);
    // Every name is given once, so a name says which brain is meant. `on`: its folder on each computer, and since when it is called so; null: not heard of it.
    const all = []; const owner = new Map(); const named = (b, name) => { owner.set(name, b); return name; }; let names = 0;
    const add = (pc, id) => { const b = { k: all.length, id, on: pcs.map(() => null), his: null, app: null }; all.push(b); const name = named(b, `b${++names}`); pc.make(name, id); b.on[pcs.indexOf(pc)] = { name, since: '' }; return b; };
    /** What was written has the time of the file; of two at one time the closing. */
    const note = (b, who, open, pc) => { const at = JSON.parse(pc.file()).at; if (!b[who] || at > b[who].at || (at === b[who].at && !open)) b[who] = { open, at }; };
    const first = [add(pcs[0], null), add(pcs[0], A)]; setUp(pcs[0], [first[0].on[0].name]); note(first[0], 'his', true, pcs[0]);
    // A backup brings the folders with the files: the name of the last rename that one of them knows; gone is gone.
    const share = (list) => {
      backup(...list); const at = list.map((pc) => pcs.indexOf(pc));
      for (const b of all) {
        const known = at.map((i) => b.on[i]).filter(Boolean); const best = known.find((x) => x.gone) || known.sort((x, y) => (x.since < y.since ? 1 : -1))[0]; if (!best) continue;
        for (const i of at) { const is = b.on[i]; if (is && !is.gone && (best.gone || is.name !== best.name)) rmSync(pcs[i].at(is.name), { recursive: true }); if (!best.gone && (!is || is.name !== best.name)) pcs[i].make(best.name, b.id); b.on[i] = { ...best }; }
      }
      srv.publish(list[0]);
    };
    share(pcs);
    for (let step = 0; step < 14; step++) {
      const i = rnd(3), pc = pcs[i]; time += 1 + rnd(9000); pc.clock = time + skew[i]; const here = all.filter((b) => b.on[i] && !b.on[i].gone); const b = pick(here), name = b && b.on[i].name; const ticks = pc.ticks(); const was = pc.file();
      const kind = pick(['press', 'press', 'make', 'back', 'again', 'rename', 'rename', 'delete', 'switch', 'share', 'share']);
      if (kind === 'share') share([pc, pick(pcs)].filter((x, j, l) => l.indexOf(x) === j));
      else if (kind === 'switch') CC.noteCloudRecording({ claude: rnd(2) === 1, chatgpt: rnd(2) === 1 }, pc.o());
      else if (kind === 'make') { const c = add(pc, String(10000000 + all.length)); srv.start(c.id); pc.made(c.on[i].name); note(c, 'app', true, pc); }
      else if (!b) continue;
      else if (kind === 'press') { const open = !ticks.includes(name); pc.press(open ? [...ticks, name] : ticks.filter((d) => d !== name)); note(b, 'his', open, pc); }
      else if (kind === 'back' && b.id && ticks.includes(name)) { pc.wentBack(name); note(b, 'app', false, pc); }
      else if (kind === 'again' && b.id && !ticks.includes(name)) { pc.made(name); note(b, 'app', true, pc); }
      else if (kind === 'rename' && !b.id && !ticks.includes(name)) {
        // Not ticked here, from home: from now on another brain to everybody. A tick set elsewhere stays with the old name.
        const c = { k: all.length, id: null, on: pcs.map(() => null), his: null, app: null }; all.push(c); const to = named(c, `b${++names}`); pc.rename(name, to); if (pc.file() !== was) wrong.push({ story, written: name }); c.on[i] = { name: to, since: '' }; b.on[i] = { gone: true };
      }
      else if (kind === 'rename') { const to = named(b, `b${++names}`); pc.rename(name, to); b.on[i] = { name: to, since: pc.file() === was ? iso(pc.clock) : JSON.parse(pc.file()).at }; }
      else if (kind === 'delete') { pc.rename(name, null); if (pc.file() !== was) note(b, 'app', false, pc); b.on[i] = { gone: true }; }
    }
    share(pcs); share(pcs); srv.publish(pcs[2]);
    // The dumb count: his last press; but the app may have closed after he opened. Never pressed by him: the last thing the app did.
    const open = (b) => (b.his ? b.his.open && !(b.app && !b.app.open && b.app.at >= b.his.at) : !!b.app && b.app.open);
    const want = all.filter(open).map((b) => b.k).sort((x, y) => x - y); const got = pcs.map((pc) => pc.ticks().map((d) => owner.get(d).k).sort((x, y) => x - y));
    const place = pcs.every((pc) => pc.ticks().every((d) => { const b = owner.get(d); return b.on[0].gone || b.on[0].name === d; }));
    // The server may lag behind his yes, never behind his no.
    for (const b of all.filter((x) => x.id && srv.heardOf(x.id))) { const at = srv.open(b.id); if (at && !want.includes(b.k)) wrong.push({ story, server: 'OPEN', b }); if (want.includes(b.k)) seen.late += at || b.on[0].gone ? 0 : 1; else seen.shut++; } srv.close();
    seen.story++; seen.open += want.length; seen.closed += all.length - want.length;
    if (!got.every((g) => eq(g, want)) || !place) wrong.push({ story, want, got, place, all, ticks: pcs.map((pc) => pc.ticks()) });
    for (const pc of pcs) rmSync(pc.at('.'), { recursive: true });
  }
  ok(wrong.length === 0 && seen.story === 500 && seen.open > 300 && seen.closed > 300, `three computers with their own clocks: NOBODY IS TICKED WHOSE LAST WORD WAS CLOSED, and all agree, the server too (${seen.open} open, ${seen.closed} closed; open at home and closed on the server: ${seen.late})`, wrong.length ? wrong[0] : seen);
}
done();

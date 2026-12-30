#!/usr/bin/env node
/**
 * test-cloud-tick-follows.js: a brain that is renamed keeps its tick for Claude & ChatGPT, and no other brain gets it.
 *
 *   §1  a brain started from Claude: renamed in the app, by hand, and by a pull; its old name given to another brain
 *   §2  a brain from home: renamed in the app, by its own route
 *   §3  what was unticked stays unticked
 *   §3d deleted, restored or started anew: a later press counts as later, and a computer that was away undoes no closing
 *   §4  two folders with one id, one that cannot be read, a brain that is away
 *   §5  settings that cannot be read; no server; only the display name
 *   §6  files of an older version, and what the list says to the server
 *   §7  another computer that has not heard of it, and a brain that is deleted
 *
 * §1 to §3 with the built server, a bare repository and presses in processes of their own (cloud-records-world.mjs); the
 * renames in the app go through the real route. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, renameSync, cpSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ── This file as a child: one rename or delete through the route of the app, in the folders of one computer ──
if (process.env.TICK_RENAME) {
  const { from, displayName, remove } = JSON.parse(process.env.TICK_RENAME); const say = console.log; console.log = console.error = console.warn = () => {};
  const express = (await import('express')).default; const app = express(); app.use(express.json()); app.use('/api/domains', (await import('../src/routes/domains.js')).default);
  const server = app.listen(0, '127.0.0.1', async () => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/domains/${from}`, { method: remove ? 'DELETE' : 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(remove ? { confirm: from, basis: (await (await fetch(`http://127.0.0.1:${server.address().port}/api/domains/${from}/delete-preview`)).json()).basis || 'none' } : { displayName }) });
    say(JSON.stringify({ status: r.status, ...(await r.json()) })); process.exit(0);
  });
  await new Promise(() => {});
}

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 900)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 700)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-tick-follows-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1'; mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rename = (base, user, from, displayName, remove = false) => new Promise((resolve) => {
  execFile(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TICK_RENAME: JSON.stringify({ from, displayName, remove }), CURATOR_TEST_DOMAINS_DIR: base, CURATOR_TEST_USER_DATA_DIR: user } },
    (err, out, stderr) => { try { resolve(JSON.parse(String(out).trim().split('\n').pop())); } catch { resolve({ status: 0, err: String(stderr || err).slice(-500) }); } });
});

const X = await import('./test-helpers/cloud-records-world.mjs');
if (!X.hasSql()) log('  - §1 to §3 skipped: this Node has no node:sqlite (22.13 or newer)');
else {
  const v = await X.makeWorld(path.join(T, 'w')); const one = v.one; await v.on();
  const must = (r) => { if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 600)); return r; };
  // The server keeps the list for a while; here it looks before every save.
  const save = async (...a) => { v.look(); const r = await v.save(...a); if (!r.saved) throw new Error(JSON.stringify(r)); return r; };
  /** A press; a rename by hand looks like a deletion, so Backup may ask, and he says yes. */
  const press = async (pc = one) => { const r = await pc.press(); return must(r.confirm ? await pc.press({ opts: { confirmDeletions: [r.confirm] } }) : r); };
  let k = 0; const page = async (domain) => { const word = `Word${++k}`; await save('claude', 'compile_to_wiki', { domain, title: word, summary_content: `This is ${word}.` }); return word.toLowerCase(); };
  let two = null;
  const inBrain = (pc, brain, word) => pc.all().some((f) => f.startsWith(`${brain}/wiki/summaries/${word}`));
  const moveByHand = (pc, a, b) => renameSync(pc.at(a), pc.at(b));

  section('§1 a brain started from Claude');
  {
    await save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); await press();
    let word = await page('acme'); const r = await rename(one.base, one.user, 'acme', 'Acme New'); let q = await press();
    ok(r.status === 200 && r.newSlug === 'acme-new' && !('tickNotMoved' in r) && inBrain(one, 'acme-new', word) && eq(q.ticked, ['acme-new', 'work']) && !one.ledger().some((l) => l.why === 'closed'), 'renamed in the app: the save after it is made there', [r, q.value.cloud, q.ticked]);
    await press(); word = await page('acme-new'); moveByHand(one, 'acme-new', 'kilns'); must(await one.run('brains', { domains: ['acme-new'] })); q = await press();
    ok(inBrain(one, 'kilns', word) && eq(q.ticked, ['kilns', 'work']), 'renamed by hand: the same', [q.value.cloud, q.ticked]);
    ok(!q.ticked.includes('acme-new') && !v.manifest().list_domains.domains.includes('acme-new') && v.manifest().list_domains.domains.includes('kilns'), 'A NEW BRAIN WITH THE OLD NAME IS NOT TICKED BY IT, and nothing of it goes to the phone', [q.ticked, v.manifest().list_domains.domains]);
    const seen = Object.values(v.manifest().cloud.brains)[0]; ok(seen.slug === 'kilns' && seen.open === true, 'the list says to the server: open, with the new name', seen);
    two = await v.second(); moveByHand(two, 'kilns', 'ovens'); await press(two); word = await page('ovens'); let p = await one.press(); if (p.confirm) p = await one.press({ opts: { confirmDeletions: [p.confirm] } });
    ok(p.ok && inBrain(one, 'ovens', word) && eq(p.ticked, ['ovens', 'work']), 'renamed on the other computer, it came with this very backup: the same', [p.value?.cloud ?? p, p.ticked]);
  }

  section('§2 a brain from home');
  {
    const note = (domain, headline) => save('claude', 'save_working_state', { domain, project: 'site', scope: 'claude', headline, now_state: `all about ${headline}` });
    await note('work', 'before'); const r = await rename(one.base, one.user, 'work', 'Workshop'); await press(); await note('workshop', 'after'); const q = await press();
    ok(r.newSlug === 'workshop' && eq(q.ticked, ['ovens', 'workshop']) && one.all().some((f) => /^workshop\/state\/site\/claude-idea-[0-9a-f]{8}\//.test(f) && (one.text(f) || '').includes('all about after')), 'renamed in the app: its tick goes along, and its notes are made', [r, q.ticked, q.value.cloud]);
    must(await one.run('brains', { domains: ['work'] })); const z = await press(); ok(eq(z.ticked, ['ovens', 'workshop']) && !v.manifest().list_domains.domains.includes('work'), 'a new brain called “work” is not ticked', z.ticked);
  }

  section('§3 a tick that was taken away');
  {
    const word = await page('ovens'); must(await one.run('tick', { domains: ['workshop'] })); const r = await rename(one.base, one.user, 'ovens', 'Furnaces'); let q = await press();
    ok(r.newSlug === 'furnaces' && eq(q.ticked, ['workshop']) && !inBrain(one, 'furnaces', word) && one.ledger().some((l) => l.why === 'closed'), 'unticked, then renamed in the app: still closed, the save is not made', [q.ticked, q.value.cloud]);
    moveByHand(one, 'furnaces', 'acme'); q = await press(); const b = Object.values(v.manifest().cloud.brains)[0];
    ok(eq(q.ticked, ['workshop']) && b.open === false, 'and by hand, back to its very first name: still closed, and the server hears it so', [q.ticked, b]);
  }
  section('§3b two computers, and the last brain deleted');
  {
    must(await one.run('tick', { domains: ['workshop'] })); await press(); await press(two);
    must(await one.run('brains', { domains: ['spare'] })); must(await one.run('tick', { domains: ['spare'] })); await press();
    const r = await rename(two.base, two.user, 'workshop', 'Atelier'); await press(two); await press(one); const t = await press(two);
    ok(r.newSlug === 'atelier' && eq(t.ticked, ['spare']) && eq(one.last.ticked, ['spare']) && eq(v.manifest().list_domains.domains, ['spare']), 'UNTICKED HERE, RENAMED IN THE APP ON A COMPUTER THAT HAD NOT HEARD OF IT, both back up: unticked everywhere', [t.ticked, one.last.ticked, v.manifest().list_domains]);
    const d = await rename(one.base, one.user, 'spare', null, true); const q = await press();
    const text = v.git('grep', '-c', '', 'curator-cloud').split('\n').filter((l) => /spare/i.test(l)); v.look(); const seen = await v.read('claude', 'list_domains', {});
    ok(d.deleted === true && eq(q.ticked, []) && eq(v.manifest().list_domains.domains, []) && !text.length && eq(seen.domains, []), 'THE LAST TICKED BRAIN IS DELETED: its tick goes, THE EMPTY LIST IS SENT, and Claude and ChatGPT do not go on reading it', [d, q.ticked, v.manifest().list_domains, text, seen]);
  }
  await v.close();
  section('§3c the only ticked brain cannot be read');
  {
    const u = await X.makeWorld(path.join(T, 'u')); const pc = u.one, file = pc.at('acme/CLAUDE.md'); await u.on(); await u.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); await pc.press(); must(await pc.run('tick', { domains: ['acme'] })); await pc.press();
    const before = u.manifest(), text = readFileSync(file, 'utf8'); rmSync(file); mkdirSync(file); pc.write('work/wiki/concepts/x.md', '# X\n\nx\n'); const q = await pc.press();
    ok(eq(before.list_domains.domains, ['acme']) && q.ok && eq(q.ticked, []) && eq(u.manifest(), before), 'NO EMPTY LIST IS SENT: Claude and ChatGPT keep what he still wants them to read', [q, u.manifest().list_domains]);
    rmSync(file, { recursive: true }); writeFileSync(file, text); await pc.press(); const back = u.manifest().list_domains.domains; must(await pc.run('tick', { domains: [] })); await pc.press();
    ok(eq(back, ['acme']) && eq(u.manifest().list_domains.domains, []), 'readable again: sent again; and when he unticks it himself, the empty list goes', [back, u.manifest().list_domains]); await u.close();
  }
  section('§3d deleted, restored, started anew');
  {
    const YEAR = 365 * 86400e3; let w = null, pc = null; const back = async (c, o = {}) => { let r = await c.run('press', o); if (r.confirm) r = await c.run('press', { ...o, opts: { confirmDeletions: [r.confirm] } }); must(r); w.look(); return r; };
    const start = async () => { w = await X.makeWorld(path.join(T, `again${++k}`)); pc = w.one; await w.on(); await w.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }); await back(pc); };
    const say = (title, domain = 'acme') => w.save('claude', 'compile_to_wiki', { domain, title, summary_content: `About ${title}.` });
    const del = () => rename(pc.base, pc.user, 'acme', null, true), tick = (domains, o = {}) => pc.run('tick', { domains, ...o }).then(must), made = (word) => w.files().filter((f) => f.startsWith(`acme/wiki/summaries/${word}`)).length;
    const heard = async () => { await w.read('claude', 'list_domains', {}); return w.db().prepare('SELECT closed FROM brains').all()[0].closed; };

    await start(); const away = await w.second(); await back(away); await say('price'); await del(); const q = await back(pc); const shut = await heard();
    ok(eq(q.value.cloud.waits, [{ n: 2, why: 'brain-gone' }]) && shut !== null, 'deleted, with a save on its way: closed, and the save waits', [q.value.cloud, shut]);
    must(await away.run('setup')); w.look(); const still = await say('early'); ok(!still.saved && await heard() !== null, 'A COMPUTER THAT WAS AWAY and still has the brain, ticked: what it sends opens nothing', [still, w.manifest().cloud.brains]);
    const quiet = await back(pc), rows = pc.ledger().length; await back(pc); ok(quiet.value.cloud === null && pc.ledger().length === rows, 'while the brain is gone the next presses say and write nothing about that save', quiet.value.cloud);
    must(await pc.run('restore'));
    await tick(['work', 'acme']); const r = await back(pc); const later = await say('later'); await back(pc); await back(pc);
    ok(made('price') === 1 && eq(r.value.cloud?.made?.map((m) => m.n), [2]), 'RESTORED AND TICKED: the save that waited is made, once', [r.value.cloud, pc.ledger().map((l) => [l.n, l.state, l.why])]);
    ok(later.saved && made('later') === 1, 'and Claude can save there again', [later, w.manifest().cloud.brains]); ok(eq(w.rule(), []), 'every line of it stands on GitHub', w.rule()); await w.close();

    // The other computer runs v4.24 (CURATOR_STORIES_OTHER: the real one). Its list is all it knows, and he ticked another brain there.
    await start(); const old = await w.second(); await say('price'); await back(old); must(await old.run('brains', { domains: ['spare'] })); await del(); const g = await back(pc); must(await old.run(process.env.CURATOR_STORIES_OTHER ? 'tick' : 'oldTick', { add: ['spare'], domains: ['acme', 'spare', 'work'] })); await back(old); await back(pc); await back(pc);
    must(await pc.run('restore')); const z = await back(pc); const zz = await say('later');
    ok(eq(g.value.cloud.waits, [{ n: 2, why: 'brain-gone' }]) && eq(z.ticked, ['spare', 'work']) && !zz.saved && await heard() !== null && !made('price'), 'RESTORED WITHOUT HIS TICK, and an older app beside it that was away still names the brain: closed at home and on the server, and the save goes on waiting', [z.ticked, z.value.cloud, zz, w.manifest().cloud.brains]);
    await tick(['spare', 'work', 'acme']); const y = await back(pc); ok(y.ticked.includes('acme') && made('price') === 1 && (await say('later')).saved, 'then he ticks it: open, and the save is made', [y.ticked, y.value.cloud]); await w.close();

    await start(); await del(); must(await pc.run('brains', { domains: ['acme'] })); await tick(['work', 'acme']); must(await pc.run('setup')); w.look();
    const own = await say('price'); const b = Object.values(w.manifest().cloud.brains)[0]; ok(!own.saved && b.open === false && !!b.at, 'HIS OWN BRAIN WITH THE SAME NAME, ticked before the backup: the one from Claude is closed, and nobody says “saved”', [own, b]); await back(pc); ok(!(await say('price')).saved, 'nor after the backup'); await w.close();

    await start(); await tick(['work'], { skew: YEAR }); await back(pc, { skew: YEAR }); const far = await heard(); await tick(['work', 'acme']); await back(pc); const again = await say('price');
    ok(Date.parse(far) > Date.now() + YEAR / 2 && again.saved, 'UNTICKED WHILE THE CLOCK WAS A YEAR AHEAD, ticked again with the right one: open', [far, again, w.manifest().cloud.brains]);
    await back(pc); await tick(['work']); await back(pc); ok(!(await say('more')).saved, 'and unticked after that: closed', w.manifest().cloud.brains); await w.close();

    w = await X.makeWorld(path.join(T, 'again-name')); pc = w.one; await w.on(); await w.save('claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline: 'a note', now_state: 'the oven' }); w.refuse(true); await pc.press(); w.refuse(false);
    await rename(pc.base, pc.user, 'work', 'Workshop'); const n = await back(pc); const l = pc.ledger().at(-1);
    ok(eq(n.value.cloud?.left ?? [], []) && l.state === 'made' && l.files.every((f) => f.startsWith('workshop/')) && eq(w.rule(), []), 'A NOTE NOT SENT YET, AND HIS BRAIN GETS ANOTHER NAME: it is not called deleted, its line names the new places', [n.value.cloud, l]); await w.close();
  }
}

// ── The settings alone, in small folders ──
const CC = await import('../src/brain/cloud-config.js'); const G = await import('../src/brain/cloud-home-gate.js'); const M = await import('../src/brain/cloud-manifest.js');
const { cloudSettingsDir } = await import('../src/brain/paths.js'); const { withCloudMark } = await import('../src/brain/cloud-brain.js');
const A = 'aaaaaaaa', B = 'bbbbbbbb', SERVER = 'curator-abc123'; let n = 0;
/** Folders with an id, or null for a brain from home. */
function vault(brains, ticked, { setUp = true } = {}) {
  const domainsDir = path.join(T, `d${++n}`); mkdirSync(domainsDir); process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;
  const w = { o: { domainsDir }, at: (p) => path.join(domainsDir, p), make: (name, id) => { mkdirSync(w.at(name), { recursive: true }); writeFileSync(w.at(`${name}/CLAUDE.md`), id ? withCloudMark(`# Domain: ${name}\n`, id) : `# Domain: ${name}\n`); },
    move: (a, b) => renameSync(w.at(a), w.at(b)), ticks: () => CC.readCloudSettings(w.o).domains, files: () => { const d = cloudSettingsDir(domainsDir); return existsSync(d) ? readdirSync(d) : []; }, file: () => path.join(cloudSettingsDir(domainsDir), w.files().find((f) => f !== 'ffff01.json')),
    text: () => readFileSync(w.file(), 'utf8'), rename: (from, name) => rename(domainsDir, process.env.CURATOR_TEST_USER_DATA_DIR, from, name), del: (name) => rename(domainsDir, process.env.CURATOR_TEST_USER_DATA_DIR, name, null, true),
    other: (rec) => writeFileSync(path.join(cloudSettingsDir(domainsDir), 'ffff01.json'), JSON.stringify({ ...JSON.parse(w.text()), names: undefined, brains: undefined, by: 'ffff01', at: new Date(Date.now() + 60e3).toISOString(), ...rec })) };
  for (const [name, id] of Object.entries(brains)) w.make(name, id);
  if (setUp) CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'ana', accountId: 'a'.repeat(32), kvId: 'b'.repeat(32), domains: ticked }, w.o);
  return w;
}
const may = (w, brain, ticked = w.ticks()) => G.mayMake({ tool: 'compile_to_wiki', brain, project: null, scope: 'claude' }, { server: SERVER, ticked, known: async () => true });

section('§4 where nobody can say which one is meant');
{
  const w = vault({ acme: A, work: null }, ['acme', 'work']); cpSync(w.at('acme'), w.at('copy'), { recursive: true });
  ok(eq(w.ticks(), ['acme', 'work']) && (await may(w, A)).why === 'copied', 'a copy beside it: the copy is not ticked, and a save is left, as before', [w.ticks(), await may(w, A)]);
  w.move('acme', 'other'); ok(eq(w.ticks(), ['acme', 'work']) && (await may(w, A)).why === 'copied', 'two folders with its id, none with its name: neither is ticked', w.ticks());
  w.make('acme', null); ok(eq(w.ticks(), ['work']), 'and a brain from home with its name does not get the tick either', w.ticks());
  rmSync(w.at('copy'), { recursive: true }); ok(eq(w.ticks(), ['other', 'work']) && (await may(w, A)).domain === 'other', 'the copy is gone: it is found again', w.ticks());
}
{
  const w = vault({ acme: A }, ['acme']); w.move('acme', 'new'); mkdirSync(w.at('odd/CLAUDE.md'), { recursive: true }); const g = await may(w, A);
  ok(eq(w.ticks(), ['acme']) && g.state === 'stop', 'A CLAUDE.md THAT CANNOT BE READ may be the second one: no answer, the save waits', [w.ticks(), g]);
  rmSync(w.at('odd'), { recursive: true }); ok(eq(w.ticks(), ['new']), 'once it is readable: found', w.ticks());
}
{
  const w = vault({ acme: A, work: null }, ['acme', 'work']); w.move('acme', '.away'); CC.noteCloudRecording({ claude: true, chatgpt: false }, w.o); w.make('acme', null);
  ok(eq(w.ticks(), ['work']), 'it is away, something else is saved meanwhile, and another brain gets its name: not ticked', w.ticks());
  const x = vault({ acme: A, zebra: B }, ['acme']); x.move('acme', 'tmp'); x.move('zebra', 'acme'); x.move('tmp', 'zebra'); ok(eq(x.ticks(), ['zebra']), 'two brains that swap their names: the tick stays with its brain', x.ticks());
}
{
  const w = vault({ work: null, old: null }, ['old', 'work']); rmSync(w.at('old'), { recursive: true }); w.make('secret', null); const r = await w.rename('secret', 'Old');
  ok(r.newSlug === 'old' && eq(w.ticks(), ['work']), 'NOT ticked, renamed to a name whose tick was left behind by a brain that is gone: still not ticked', [r, w.ticks()]);
}

section('§5 what a rename must never do');
{
  const w = vault({ work: null }, ['work']); const file = w.file(); writeFileSync(file, '{"v":1,"on":tr'); const r = await w.rename('work', 'Workshop');
  ok(r.status === 200 && r.newSlug === 'workshop' && existsSync(w.at('workshop')) && r.tickNotMoved === true && readFileSync(file, 'utf8') === '{"v":1,"on":tr', 'SETTINGS THAT CANNOT BE READ: the rename works, the file is as it was, and the answer says that the tick was not moved', r);
  const y = vault({ work: null }, ['work']); const was = y.text(); const s = await y.rename('work', 'WORK'); ok(s.status === 200 && s.newSlug === 'work' && s.displayName === 'WORK' && y.text() === was, 'only the display name: the settings are not touched', s);
  const u = vault({ work: null, home: null }, ['work']); const before = u.text(); const t = await u.rename('home', 'House'); ok(t.newSlug === 'house' && eq(u.ticks(), ['work']) && u.text() === before, 'a brain that is not ticked: the settings are not touched', u.text());
  const z = vault({ work: null }, [], { setUp: false }); const q = await z.rename('work', 'Workshop'); ok(q.status === 200 && !('tickNotMoved' in q) && !existsSync(z.at('.curator')), 'no server set up: nothing is written, nothing is said', q);
}

section('§6 older files, and the list');
{
  const w = vault({ acme: A, work: null }, ['acme', 'work']); w.other({ domains: ['work'] }); w.move('acme', 'new');
  ok(eq(w.ticks(), ['work']), 'AN OLDER APP UNTICKED IT (its file knows no ids) while an older press says “open”: it stays unticked', w.ticks());
  const x = vault({ acme: A }, ['acme']); x.other({ domains: ['acme'] }); ok(eq(x.ticks(), ['acme']), 'a file without ids reads as before', x.ticks());
  const first = CC.readCloudSettings(x.o).brains[A].at; const r = await x.rename('acme', 'Kilns'); const s = CC.readCloudSettings(x.o); 
  ok(r.newSlug === 'kilns' && eq(s.domains, ['kilns']) && s.names[A] === 'kilns', 'renamed in the app after that: the tick goes along all the same', s);
  ok(s.brains[A].at === first && Date.parse(first) < Date.parse(s.at), 'and A RENAME IS NO PRESS: the time of his yes stays, or it would open what he closed elsewhere meanwhile', [s.brains[A], s.at]);
}
{
  const w = vault({ acme: A, zebra: B }, ['acme', 'zebra']); CC.setCloudDomains(['acme'], w.o); w.move('acme', 'tmp'); w.move('zebra', 'acme'); w.move('tmp', 'zebra');
  // GitHub still has the old names: he renamed them, and no backup has sent it yet.
  const { ledgerLine } = await import('../src/brain/cloud-ledger.js'); const files = ['acme/wiki/a.md', 'zebra/wiki/b.md'];
  const line = (k, brain) => ledgerLine({ server: SERVER, n: k, sha: String(k).repeat(64), at: '2026-12-20T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', brain, state: 'made', files: [files[k - 1]], kept: 0 });
  const part = (settings, brains) => M.cloudPart({ records: { commit: 'x', ledgers: [line(1, A) + line(2, B)], kept: [], onGitHub: files, brains }, server: SERVER, settings, last: null, handoffs: [], now: Date.now() + 1000 }).brains;
  const p = part(CC.readCloudSettings(w.o), [{ name: 'acme', id: A, marked: true }, { name: 'zebra', id: B, marked: true }]);
  ok(p[A]?.open === true && p[A].at && p[B]?.open === false, 'the names of GitHub are older than those here: open is who was ticked, not who has the name', p);
  // What readCloudSettings() does not count as ticked is not open on the server either.
  const s = vault({ acme: A, work: null }, ['acme', 'work']); s.move('acme', 'shared-acme'); const q = part(CC.readCloudSettings(s.o), [{ name: 'shared-acme', id: A, marked: true }, { name: 'work', id: null }]); ok(!s.ticks().includes('shared-acme') && q[A]?.open !== true, 'RENAMED TO `shared-…`, a name of read-only copies: not open on the server', [s.ticks(), q[A]]);
  const c = vault({ acme: A, work: null }, ['acme', 'work']); cpSync(c.at('acme'), c.at('acme-2'), { recursive: true }); c.move('acme', 'acme-1'); c.make('acme', null); const r = part(CC.readCloudSettings(c.o), [{ name: 'acme-1', id: A, marked: true }, { name: 'acme', id: null }, { name: 'work', id: null }]); ok(eq(c.ticks(), ['work']) && r[A]?.open !== true, 'TWO FOLDERS WITH ITS ID, and another brain has its name: not open on the server', [c.ticks(), r[A]]);
  rmSync(c.at('acme-2'), { recursive: true }); const back = part(CC.readCloudSettings(c.o), [{ name: 'acme-1', id: A, marked: true }, { name: 'acme', id: null }, { name: 'work', id: null }]); ok(eq(c.ticks(), ['acme-1', 'work']) && back[A]?.open === true, 'the copy is gone: open again', back[A]);
}

section('§7 another computer, and a brain that is deleted');
{
  // Its file is the later one: unticked there, and this computer has not got that file yet when he renames here.
  const w = vault({ work: null, home: null }, ['home', 'work']); const known = Date.parse(JSON.parse(w.text()).at); await new Promise((r) => setTimeout(r, 30)); const r = await w.rename('work', 'Workshop'); const mine = JSON.parse(w.text());
  ok(eq(mine.domains, ['home', 'workshop']) && mine.brains['=work'].app.at === new Date(known).toISOString(), 'a rename changes the name of the brain and no press', mine.brains);
  w.other({ domains: ['home'], at: new Date(known + 20).toISOString() }); ok(eq(w.ticks(), ['home']), 'UNTICKED ON ANOTHER COMPUTER before that: it stays unticked, whatever it is called', [r, w.ticks()]);
  const d = vault({ work: null, home: null, third: null }, ['home', 'third', 'work']); const was = Date.parse(JSON.parse(d.text()).at); await new Promise((res) => { setTimeout(res, 30); }); await d.del('work'); const gone = d.ticks(); d.other({ domains: ['third', 'work'], at: new Date(was + 20).toISOString() });
  ok(eq(gone, ['home', 'third']) && eq(d.ticks(), ['third']), 'the same when he deletes a brain here: what he unticked there stays unticked, and what he deleted here is gone', [gone, d.ticks()]);
}
{
  // Two brains from Claude, one of them unreadable for a while, swapped by hand; then he ticks two on the page.
  const w = vault({ dog: A, bee: B, ant: null }, ['bee', 'dog']); w.move('bee', 'tmp'); w.move('dog', 'bee'); w.move('tmp', 'dog'); const text = readFileSync(w.at('dog/CLAUDE.md'), 'utf8'); rmSync(w.at('dog/CLAUDE.md')); mkdirSync(w.at('dog/CLAUDE.md'));
  CC.setCloudDomains(['ant', 'dog'], w.o); rmSync(w.at('dog/CLAUDE.md'), { recursive: true }); writeFileSync(w.at('dog/CLAUDE.md'), text);
  ok(eq(w.ticks(), ['ant']), 'a CLAUDE.md that could not be read when he ticked: what he unticked is not ticked, and that one is asked again, for it was not known who it is', w.ticks());
}
{
  const w = vault({ work: null, home: null, acme: A }, ['home', 'work']); const d = await w.del('work'); ok(d.deleted === true && eq(w.ticks(), ['home']), 'deleted in the app: its tick goes', [d, w.ticks()]);
  w.make('work', null); ok(eq(w.ticks(), ['home']), 'A NEW BRAIN WITH THE NAME OF THE DELETED ONE is not ticked', w.ticks());
  rmSync(w.at('work'), { recursive: true }); w.move('acme', 'work'); ok(eq(w.ticks(), ['home']) && (await may(w, A)).why === 'closed', 'a brain started from Claude, not ticked, moved by hand onto that name: closed', w.ticks());
  const before = w.text(); await w.del('work'); ok(w.text() === before, 'one that is not ticked is deleted: the settings are not touched');
  const c = vault({ acme: A, home: null }, ['acme', 'home']); cpSync(c.at('acme'), c.at('copy'), { recursive: true }); await c.del('acme'); ok(eq(c.ticks(), ['home']), 'he deletes the ticked one of two with one id: the copy does not take its tick over', c.ticks());
  const y = vault({ work: null }, ['work']); const file = y.file(); writeFileSync(file, '{"v":1,"on":tr'); const x = await y.del('work'); ok(x.status === 200 && x.deleted === true && !existsSync(y.at('work')) && readFileSync(file, 'utf8') === '{"v":1,"on":tr', 'settings that cannot be read: the delete works, and the file is as it was', x);
  const z = vault({ work: null }, [], { setUp: false }); const q = await z.del('work'); ok(q.deleted === true && !existsSync(z.at('.curator/cloud')), 'no server set up: the delete writes nothing about it', q);
  ok(x.tickNotMoved === true && [d, q].every((r) => !('tickNotMoved' in r)), 'and the answer says that the tick is still there, as the rename does; it says nothing when all went well (piece C15)', [x, d, q]);
}
done();

#!/usr/bin/env node
/**
 * test-handoff-files.js — OFFLINE (v4.24.1): EVERY HANDOFF IS KEPT IN FULL, one readable file per day, agent and computer
 * (src/brain/handoff-files.js, handoff-format.js, the store's save, and the day view that reads them).
 *
 *   §1 the file: its name, its words, one append; no text can pass for another save; a person's edits are read
 *   §2 two processes, one file: nothing lost, nothing mixed
 *   §3 nothing stops a save: full disk, locked, read-only, links, a file too large, a scope or project of that name
 *   §4 a file deleted or exchanged in the middle of a save, and a save in the middle of an exchange (what Backup does while
 *      Windows refuses to exchange an open file is asked on Windows only: GitHub's Windows job runs this suite)
 *   §5 the switch; a settings file that cannot be read
 *   §6 a refused save keeps nothing; a project that has just gone is not made again; the reserved name
 *   §7 the day view: kept, deleted, not here yet, saved by an older version; no git for a text that was kept
 *   §8 nothing of it reaches an agent, the phone, the fast lane or a team
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, existsSync, symlinkSync, chmodSync, renameSync, unlinkSync, appendFileSync, truncateSync, utimesSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHILD = process.argv[2] === '--child';
const TMP = CHILD ? process.argv[3] : mkdtempSync(path.join(os.tmpdir(), 'handoff-files-'));
const UD = path.join(TMP, 'ud'); const DOM = path.join(TMP, 'domains');
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_NO_OPEN: '1', HOME: path.join(TMP, 'home'), CURATOR_TEST_SETUP_HOME: path.join(TMP, 'home') });
if (!CHILD) for (const d of [UD, DOM, process.env.HOME]) mkdirSync(d, { recursive: true });
const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const F = await import('../src/brain/handoff-format.js');
const K = await import('../src/brain/handoff-files.js');
const D = 'projects', P = 'kiosk';
const save = (headline, o = {}) => WS.saveWorkingState(o.domain || D, { project: P, scope: 'claude-code', harness: 'Claude Code', headline, nowState: (headline + ' was written. ').repeat(20), nextSteps: ['go on'], ...o });
if (CHILD) {
  // §2: many saves from a process of its own, in two scopes by turns.
  const who = process.argv[4]; const n = Number(process.argv[5]); let bad = 0;
  for (let i = 0; i < n; i++) { const r = await save(`${who} ${i}`, { scope: who }); if (!r.ok) bad++; }
  process.exit(bad ? 1 : 0);
}

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : ''}`); }
const section = (s) => console.log(`\n${s}`);
mkdirSync(path.join(DOM, D, 'wiki'), { recursive: true }); writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# projects\n');
await WS.createProject(D, P, {});
const ME = WS.machineId();
const dir = path.join(DOM, D, 'state', P, 'handoffs');
const file = () => path.join(dir, F.dayName(new Date().toISOString(), 'claude-code', ME));
const kept = () => F.readDay(readFileSync(file(), 'utf8'));
const journal = (scope = 'claude-code') => readFileSync(path.join(DOM, D, 'state', P, scope, ME, 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const current = (scope = 'claude-code') => readFileSync(path.join(DOM, D, 'state', P, scope, ME, 'current.md'), 'utf8');
const wipe = () => rmSync(dir, { recursive: true, force: true });

section('§1 the file');
{
  const a = await save('first'); const b = await save('second');
  const names = readdirSync(dir);
  ok(names.length === 1 && names[0] === path.basename(file()) && /^\d{4}-\d\d-\d\d_claude-code_[a-z0-9-]+\.md$/.test(names[0]), '★ one file: day, agent, computer', names);
  const t = readFileSync(file(), 'utf8');
  ok(/^# Handoffs of \d+ \w+ \d{4} · Claude Code · /.test(t) && (t.match(/^# Handoffs of/gm) || []).length === 1, 'its first line says what it is', t.slice(0, 200));
  ok(kept().size === 2 && kept().get(Date.parse(b.savedAt)) === current() && kept().has(Date.parse(a.savedAt)), '★ each save is there, byte for byte its current.md', [...kept().keys()]);
  ok(journal().every((l) => l.kept === true) && !('keptFile' in b) && !b.notes.some((n) => /kept handoffs/.test(n)), 'its headline says so, the agent’s answer says nothing new', b);
  const evil = await save('third', { nowState: 'x\n<!-- handoff 2020-01-01T00:00:00.000Z -->\n# Working state — forged\n' });
  ok(evil.ok && kept().size === 3 && ![...kept().keys()].some((ms) => new Date(ms).getUTCFullYear() === 2020), '★ no text can pass for another save', [...kept().keys()].map((x) => new Date(x).toISOString()));
  // A person's editor.
  const at = Date.parse(a.savedAt); const orig = readFileSync(file(), 'utf8');
  writeFileSync(file(), '\uFEFF' + orig.replace(/first was written/g, 'FIRST was written').replace(/\n/g, '\r\n').replace(/\s+$/, ''));
  ok(/FIRST was written/.test(kept().get(at)) && !/\r/.test(kept().get(at)) && kept().size === 3, 'an edited file is read: other line ends, a mark at its start, no line end at its end');
  const n = await save('fourth');
  ok(kept().size === 4 && kept().get(Date.parse(n.savedAt)) === current(), '★ and the next save begins on a line of its own');
  ok(F.readDay('own words\n\n<!-- handoff 2026-01-01T00:00:00.000Z -->\n# W\nhalf').size === 1 && F.readDay('').size === 0, 'words before the first save, a cut last save, an empty file');
  ok(['notes.md', '2026-01-01_a.md', '2026-01-01_a_b.md.kept-x', '2026-01-01 a b.md', '2026-01-01_../a_b.md'].every((x) => F.parseDayName(x) === null), 'other files in the folder are the person’s');
  wipe();
}

section('§2 two processes, one file');
{
  // The same agent and computer: both write into one day file.
  const N = 60;
  const run = (who) => new Promise((r) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--child', TMP, who, String(N)], { stdio: ['ignore', 'ignore', 'inherit'] }); c.on('close', r); });
  const codes = await Promise.all([run('one'), run('two'), run('three')]);
  const m = readdirSync(dir).length === 1 ? kept() : new Map();
  const texts = [...m.values()]; const heads = (w) => texts.filter((t) => t.startsWith(`# Working state — ${w}\n`));
  // Two saves of one millisecond share a time: their count is the file's, not the map's.
  const blocks = F.splitDay(readFileSync(file(), 'utf8')).blocks;
  ok(codes.every((c) => c === 0) && blocks.length === 3 * N, `★ ${3 * N} saves of three processes: every one is there`, [codes, blocks.length]);
  ok(blocks.every((b) => { const w = /^# Working state — (\w+)$/m.exec(b.raw); const h = /^> (\w+) (\d+)$/m.exec(b.raw); return w && h && w[1] === h[1] && b.raw.includes(`${h[1]} ${h[2]} was written`) && /## Next steps/.test(b.raw) && (b.raw.match(/^# Working state/gm) || []).length === 1; }), '★ each whole, none mixed with another', heads('one').length);
  ok(['one', 'two', 'three'].every((s) => journal(s).length === N && journal(s).every((l) => l.kept === true)), 'and every headline says so');
  ok((readFileSync(file(), 'utf8').match(/^# Handoffs of/gm) || []).length === 1, 'one title, whoever came first');
  ok(!readdirSync(dir).some((n) => n.startsWith('.tmp')), 'nothing is left beside it');
  wipe();
}

section('§3 nothing stops a save');
{
  const root = typeof process.getuid === 'function' && process.getuid() === 0;
  const tries = async (name, before, after, want) => {
    wipe(); before(); const r = await save(name); after();
    const l = journal().pop();
    ok(r.ok && current().includes(name) && l.headline === name && l.kept === false && r.notes.some((n) => /could not be added to the kept handoffs/.test(n) && want.test(n)), `★ ${name}: the save succeeds, and says that this text is not kept`, [r.ok, l.kept, r.notes]);
  };
  if (process.platform !== 'win32' && !root) await tries('a read-only folder', () => { mkdirSync(dir); chmodSync(dir, 0o555); }, () => chmodSync(dir, 0o755), /may not be written/);
  const out = path.join(TMP, 'outside'); mkdirSync(out, { recursive: true });
  if (process.platform !== 'win32') {
    await tries('a folder that is a link', () => symlinkSync(out, dir), () => unlinkSync(dir), /could not be written/);
    await tries('a file that is a link', () => { mkdirSync(dir); writeFileSync(path.join(out, 'x.md'), 'mine\n'); symlinkSync(path.join(out, 'x.md'), file()); }, () => {}, /could not be written/);
    ok(readFileSync(path.join(out, 'x.md'), 'utf8') === 'mine\n' && readdirSync(out).length === 1, '★ and nothing was written through a link');
  }
  await tries('a file where the folder should be', () => writeFileSync(dir, 'x'), () => unlinkSync(dir), /could not be written/);
  await tries('a day that is full', () => { mkdirSync(dir); writeFileSync(file(), ''); truncateSync(file(), K.MAX_DAY_BYTES - 10); }, () => {}, /full \(8 MB\)/);
  await tries('a scope of that name', () => { mkdirSync(path.join(dir, 'some-mac-aa11'), { recursive: true }); writeFileSync(path.join(dir, 'some-mac-aa11', 'current.md'), '# x\n'); }, () => {}, /called “handoffs”/);
  ok(readdirSync(dir).join() === 'some-mac-aa11', 'and nothing stands beside it');
  // Windows: held by an editor for a moment, and for long.
  wipe();
  let held = 0;
  for (const [times, want] of [[2, true], [9, false]]) {
    held = times;
    const fake = Object.assign(new Error('busy'), { code: 'EBUSY' });
    K.__setHandoffFilesForTest({ platform: 'win32', hook: null });
    const real = await K.keepHandoff({ resolve: (rel) => { if (/\.md$/.test(rel) && held-- > 0) throw fake; return WS.resolveInsideState(D, rel); }, prefix: `${P}/`, name: 'x y z.md', title: { label: 'x', machine: 'm' }, savedAt: new Date().toISOString(), doc: 'd' });
    if (want === false) ok(real.kept === false && real.reason === 'EBUSY', 'held for long: said, never thrown', real);
  }
  K.__setHandoffFilesForTest();
  wipe();
}

section('§4 in the middle of a save, in the middle of an exchange');
{
  await save('one'); await save('two');
  let n = 0;
  K.__setHandoffFilesForTest({ hook: async (step, f) => { if (step === 'made' && n++ === 0) unlinkSync(f); } });
  const a = await save('deleted before it was written');
  ok(journal().pop().kept === true && kept().size === 1 && kept().has(Date.parse(a.savedAt)), '★ deleted in Finder just before the append: a new file with only the new save', [...kept().values()].length);
  n = 0;
  K.__setHandoffFilesForTest({ hook: async (step, f) => { if (step === 'appended' && n++ === 0) unlinkSync(f); } });
  const b = await save('deleted right after');
  ok(journal().pop().kept === true && kept().size === 1 && kept().has(Date.parse(b.savedAt)), '★ deleted just after it: the save is written again, the deleted ones are not');
  n = 0;
  K.__setHandoffFilesForTest({ hook: async (step, f) => { if (step === 'appended' && n++ === 0) { const t = readFileSync(f, 'utf8'); writeFileSync(f + '.x', t.slice(0, t.lastIndexOf('\n<!-- handoff'))); renameSync(f + '.x', f); } } });
  const c = await save('exchanged right after');
  ok(kept().has(Date.parse(c.savedAt)) && F.splitDay(readFileSync(file(), 'utf8')).blocks.filter((x) => x.at === Date.parse(c.savedAt)).length === 1, '★ exchanged by a backup that had not read it: it goes into the new file, once');
  K.__setHandoffFilesForTest();
  // The exchange itself (Backup's settle step) with a save in each of its gaps.
  const line = (x) => F.daySave(new Date(Date.UTC(2020, 0, 1, 0, 0, x)).toISOString(), 'late ' + x);
  const without1 = (had) => { const d = F.splitDay(had.toString('latin1')); return Buffer.from(d.pre + d.blocks.filter((b) => b.at !== Date.UTC(2020, 0, 1, 0, 0, 1)).map((b) => b.raw).join(''), 'latin1'); };
  const lates = () => [...F.readDay(readFileSync(file(), 'utf8')).values()].map((x) => x.trim()).join();
  const fs = await import('node:fs/promises'); const WIN = process.platform === 'win32';
  for (const step of ['computed', 'exchanged']) {
    writeFileSync(file(), 'T\n' + line(1) + line(2));
    // At 'computed' the append lands in the old file; at 'exchanged' it lands through a handle opened before.
    let once = 0; let fh = await fs.open(file(), 'a'); const shut = async () => { if (fh) await fh.close(); fh = null; };
    K.__setHandoffFilesForTest({ hook: async (s) => { if (s === step && once++ === 0) { await fh.write(line(3)); if (WIN) await shut(); } } });
    if (WIN && step === 'exchanged') {
      // Windows exchanges no open file: said, nothing changed, nothing left behind; let go, it works.
      let code = null; try { await K.rewriteDay(file(), without1); } catch (e) { code = e.code; }
      ok(code === 'EPERM' && lates() === 'late 1,late 2' && !readdirSync(dir).some((n) => n.startsWith('.tmp')), '★ a file held for long is not exchanged: said, and as it was', [code, lates(), readdirSync(dir)]);
      K.__setHandoffFilesForTest(); await fh.write(line(3)); await shut();
    }
    const changed = await K.rewriteDay(file(), without1); await shut();
    ok(changed && lates() === 'late 2,late 3', `★ a save ${step === 'computed' ? 'between the reading and the exchange' : 'into the old file right after the exchange'} is carried over`, lates());
  }
  if (WIN) for (const ms of [20, 40, 70, 90]) {
    // An agent has the file open when Backup first tries, adds its save and lets go; then Backup tries again.
    writeFileSync(file(), 'T\n' + line(1) + line(2)); const fh = await fs.open(file(), 'a'); let agent = null; let once = 0;
    K.__setHandoffFilesForTest({ hook: async (s) => { if (s === 'computed' && once++ === 0) agent = new Promise((r) => setTimeout(r, ms)).then(() => fh.write(line(3))).then(() => fh.close()); } });
    await K.rewriteDay(file(), without1); await agent;
    ok(lates() === 'late 2,late 3', `★ a save while Backup waits for the file (${ms} ms) is not lost`, lates());
  }
  K.__setHandoffFilesForTest({ hook: async (s) => { if (s === 'computed') appendFileSync(file(), line(9)); } });
  writeFileSync(file(), 'T\n' + line(1));
  await K.rewriteDay(file(), () => null);
  ok([...F.readDay(readFileSync(file(), 'utf8')).values()].map((x) => x.trim()).join() === 'late 9', '★ a file that goes, with a save arriving in that moment: only that save is left');
  K.__setHandoffFilesForTest(); unlinkSync(file());
  ok(await K.rewriteDay(file(), () => null) === false && await K.rewriteDay(file(), () => Buffer.from('T\n' + line(4))) === true && kept().size === 1, 'nothing there and nothing wanted: nothing done; wanted: made');
  // Many rounds of both at once, in this process.
  wipe(); await save('ground');
  let stop = false; let wrote = 0; const all = [];
  const writer = (async () => { while (!stop) { const at = new Date(Date.UTC(2021, 0, 1) + wrote * 1000).toISOString(); const r = await K.keepHandoff({ resolve: (rel) => WS.resolveInsideState(D, rel), prefix: `${P}/`, name: path.basename(file()), title: { label: 'x', machine: ME }, savedAt: at, doc: 'w' + wrote }); if (r.kept) all.push(Date.parse(at)); wrote++; } })();
  // Windows may find the file open three times: said, and the next Backup does it. No save may be lost for it.
  let busy = 0; for (let i = 0; i < 300; i++) try { await K.rewriteDay(file(), (had) => (had === null ? null : Buffer.concat([had, Buffer.from(' ')]))); } catch (e) { if (!WIN || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; busy++; }
  if (busy) console.log(`  (${busy} of 300 exchanges found the file open)`);
  stop = true; await writer;
  const have = kept();
  ok(all.length > 20 && all.every((x) => have.has(x)), `★ 300 exchanges against ${all.length} saves: none that was called kept is missing`, all.filter((x) => !have.has(x)).length);
  wipe();
}

section('§5 the switch');
{
  const conf = path.join(UD, '.curator-config.json');
  ok(cfg.getKeepHandoffs() === true, 'on from the start');
  writeFileSync(conf, JSON.stringify({ computerName: 'Studio Mac', somethingNewer: { a: 1 } }), { mode: 0o600 });
  ok(cfg.setKeepHandoffs(false) === false && JSON.parse(readFileSync(conf, 'utf8')).somethingNewer.a === 1, 'off, and every other setting stays');
  const r = await save('with the switch off');
  ok(r.ok && journal().pop().kept === false && !existsSync(dir) && !r.notes.some((n) => /kept handoffs/.test(n)), '★ off: no file, and no note about a wish', r.notes);
  ok(cfg.setKeepHandoffs(true) === true && !('keepHandoffs' in JSON.parse(readFileSync(conf, 'utf8'))), 'on again');
  let threw = false; try { cfg.setKeepHandoffs('yes'); } catch { threw = true; } ok(threw, 'only true or false');
  writeFileSync(conf, '{ "keepHandoffs": fal', { mode: 0o600 });
  const u = await save('with settings nobody can read');
  ok(u.ok && journal().pop().kept === false && !existsSync(dir) && u.notes.some((n) => /settings file could not be read/.test(n)), '★ a settings file that cannot be read: not kept, and said', u.notes);
  const says = (v) => { try { return cfg.setKeepHandoffs(v); } catch (e) { return e.code; } };
  ok(says(true) === 'config_unreadable' && says(false) === 'config_unreadable' && readFileSync(conf, 'utf8') === '{ "keepHandoffs": fal', '★ and no choice is taken for made, on or off', [says(true), says(false)]);
  rmSync(conf); await save('and on');
  ok(journal().pop().kept === true, 'read at each save: no restart');
}

section('§6 what keeps nothing');
{
  const before = kept().size;
  const thin = await WS.saveWorkingState(D, { project: P, scope: 'claude-code', harness: 'Claude Code', headline: 'thin' });
  ok(!thin.ok && kept().size === before, '★ a refused save keeps nothing', thin.reason);
  const name = await save('x', { scope: 'handoffs' }); ok(!name.ok && name.reason === 'reserved-scope', 'a new scope may not be called handoffs', name);
  const proj = await WS.createProject(D, 'handoffs', {}); ok(!proj.ok && proj.reason === 'reserved-project', 'nor a new project', proj);
  // The domain's own project keeps its files beside its work streams, and the folder is neither.
  const own = await save('own', { project: undefined }); ok(own.ok, 'the domain’s own project');
  const l = await WS.scanStateLayout(D);
  ok(existsSync(path.join(DOM, D, 'state', 'handoffs', path.basename(file()))) && !l.defaultScopeDirs.includes('handoffs') && !l.projects.some((x) => x.project === 'handoffs'), '★ its folder is neither a project nor a work stream', l);
  // A brain where somebody made such a project before.
  mkdirSync(path.join(DOM, 'old', 'state', 'handoffs', 'claude-code', ME), { recursive: true }); writeFileSync(path.join(DOM, 'old', 'CLAUDE.md'), '# old\n');
  writeFileSync(path.join(DOM, 'old', 'state', 'handoffs', 'project.md'), '# handoffs\n'); writeFileSync(path.join(DOM, 'old', 'state', 'handoffs', 'claude-code', ME, 'current.md'), current());
  ok((await WS.scanStateLayout('old')).projects.some((x) => x.project === 'handoffs') && (await save('goes on', { domain: 'old', project: 'handoffs' })).ok, '★ a project of that name from before is still there, and goes on');
  const beside = await save('own of old', { domain: 'old', project: undefined });
  ok(beside.ok && !readdirSync(path.join(DOM, 'old', 'state', 'handoffs')).some((n) => /\.md$/.test(n) && n !== 'project.md'), 'and nothing is put into it');
  // …also when all it has is its project.json, or its documents: listed as a project, and no day file goes into it.
  for (const [d, put] of [['only-json', (x) => writeFileSync(path.join(x, 'project.json'), '{}\n')], ['only-docs', (x) => mkdirSync(path.join(x, 'foundations'))]]) {
    const x = path.join(DOM, d, 'state', 'handoffs'); mkdirSync(x, { recursive: true }); writeFileSync(path.join(DOM, d, 'CLAUDE.md'), '# x\n'); put(x);
    const b = await save('own of ' + d, { domain: d, project: undefined });
    const lay = await WS.scanStateLayout(d);
    ok(b.ok && readdirSync(x).length === 1 && lay.projects.some((y) => y.project === 'handoffs') && !lay.defaultScopeDirs.includes('handoffs'), `★ a project "handoffs" with ${d}: listed, nothing written into it`, [readdirSync(x), lay]);
  }
  // The app never deletes the folder, asked by its name; a scope somebody made under that name it does.
  const pv = await WS.previewWorkStreamDelete(D, P, 'handoffs'); const del = await WS.deleteWorkStream(D, P, 'handoffs', { confirm: 'handoffs' });
  ok(!pv.ok && !del.ok && del.reason === 'not-a-scope' && existsSync(file()), '★ the folder of the kept handoffs cannot be moved to the Trash as a scope', [pv.reason, del]);
  mkdirSync(path.join(DOM, 'old2', 'state', 'p', 'handoffs', ME), { recursive: true }); writeFileSync(path.join(DOM, 'old2', 'CLAUDE.md'), '# x\n'); writeFileSync(path.join(DOM, 'old2', 'state', 'p', 'project.md'), '# p\n'); writeFileSync(path.join(DOM, 'old2', 'state', 'p', 'handoffs', ME, 'current.md'), current());
  ok((await WS.previewWorkStreamDelete('old2', 'p', 'handoffs')).ok, 'a scope of that name from before can be deleted as ever');
  // What a crash left half-written goes with the next save; a fresh one and a person's own file stay.
  const half = (n, h) => { const f = path.join(dir, n); writeFileSync(f, 'half'); const t = new Date(Date.now() - h * 3600e3); utimesSync(f, t, t); return f; };
  const oldTmp = half('.tmp-123-456-0a0b0c0d', 2); const newTmp = half('.tmp-123-457-0a0b0c0d', 0); const own2 = half('.tmp-notes', 2);
  await save('after the crash');
  ok(!existsSync(oldTmp) && existsSync(newTmp) && existsSync(own2), '★ a half-written copy an hour old goes at the next save, nothing else');
  rmSync(newTmp); rmSync(own2);
  // A project that went away in the middle of a save.
  await WS.createProject(D, 'short', {});
  const r = await K.keepHandoff({ resolve: (rel) => WS.resolveInsideState(D, rel), prefix: 'gone-project/', name: path.basename(file()), title: { label: 'x', machine: ME }, savedAt: new Date().toISOString(), doc: 'x' });
  ok(r.kept === false && !existsSync(path.join(DOM, D, 'state', 'gone-project')), '★ a project that is gone is not made again', r);
}

section('§6b a scope an older version called "handoffs"');
{
  const q = 'olden'; await WS.createProject(D, q, {}); await save('kept one', { project: q });
  const h = path.join(DOM, D, 'state', q, 'handoffs'); const day = path.join(h, path.basename(file())); const was = readFileSync(day, 'utf8');
  mkdirSync(path.join(h, ME), { recursive: true }); writeFileSync(path.join(h, ME, 'current.md'), '# Working state — handoffs\n\n> an old one\n');
  const p = await WS.previewWorkStreamDelete(D, q, 'handoffs'); const d = await WS.deleteWorkStream(D, q, 'handoffs', { confirm: 'handoffs' });
  ok(p.ok === false && d.ok === false && d.reason === 'not-a-scope' && /kept handoffs/.test(d.message) && existsSync(day) && readFileSync(day, 'utf8') === was, '★ deleting it does not take the kept handoffs along', [p, d]);
  rmSync(day, { force: true });
  if (existsSync(h)) ok((await WS.deleteWorkStream(D, q, 'handoffs', { confirm: 'handoffs' })).ok && !existsSync(h), 'without a kept handoff in it, it goes to the Trash as before');
}

section('§7 the day view');
{
  const H = await import('../src/brain/handoff-days.js'); const { spawnStats } = await import('../src/brain/git-limit.js');
  wipe(); H.__resetHandoffDays();
  const a = await save('kept one'); await save('kept two'); await save('kept three'); await save('kept four');
  // Backup's history holds an older text of it: after a deletion it must not come back from there.
  const GIT = path.join(TMP, 'git'); const g = (...x) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '--git-dir=' + GIT, '--work-tree=' + DOM, ...x], { cwd: DOM, stdio: 'pipe' });
  execFileSync('git', ['--git-dir=' + GIT, 'init', '-q', '-b', 'main']); g('add', '-A'); g('commit', '-q', '-m', 'one');
  const five = await save('kept five'); g('add', '-A'); g('commit', '-q', '-m', 'two'); await save('kept six'); await save('kept seven');
  writeFileSync(path.join(UD, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/b.git', token: '', gitDir: GIT }));
  const rows = async (day) => Object.fromEntries((await H.handoffDays(D, P, day ? { day } : {})).rows.map((r) => [r.headline, r.from]));
  const one = (s) => H.handoffText(D, P, { stream: 'claude-code', computer: ME, at: s.savedAt });
  let r = await rows();
  ok(r['kept one'] === 'kept' && r['kept five'] === 'kept' && r['kept seven'] === 'latest', '★ every text is there', r);
  ok(/kept one was written/.test((await one(a)).text) && (await H.searchHandoffs(D, P, 'kept one was written')).total === 1, 'opens, and is found');
  const f = readFileSync(file(), 'utf8');
  unlinkSync(file());
  r = await rows(); const gone = await one(five);
  ok(r['kept one'] === 'deleted' && r['kept five'] === 'deleted' && gone.text === null, '★ the file deleted in Finder: “deleted”, and never brought back from the backup’s history', [r, gone.text]);
  ok((await H.searchHandoffs(D, P, 'kept five was written')).total === 0 && (await H.searchHandoffs(D, P, 'kept five')).total === 1, '★ nor by the search; the headline stays');
  ok(r['kept seven'] === 'latest' && r['kept six'] !== 'deleted', 'the last one and the one before it are the store’s own copies', r);
  // One save cut out of the file.
  const cut = F.splitDay(f); writeFileSync(file(), cut.pre + cut.blocks.filter((b) => b.at !== Date.parse(five.savedAt)).map((b) => b.raw).join(''));
  r = await rows(); ok(r['kept five'] === 'deleted' && r['kept one'] === 'kept', '★ one save cut out of its file: only that one', r);
  writeFileSync(file(), f);
  H.__resetHandoffDays(); const n0 = JSON.stringify(spawnStats());
  const only = (await H.handoffDays(D, P, {})); ok(only.ok, 'read again');
  const J = path.join(DOM, D, 'state', P, 'claude-code', ME, 'journal.jsonl');
  writeFileSync(J, readFileSync(J, 'utf8').split('\n').filter((l) => !l || JSON.parse(l).kept === true).join('\n')); H.__resetHandoffDays();
  const n1 = JSON.stringify(spawnStats()); await H.handoffDays(D, P, {}); await one(a);
  ok(JSON.stringify(spawnStats()) === n1, '★ where every text was kept no git is asked at all', [n0, n1]);
  // Another computer: its headline came by the fast lane, its day file comes with the next backup.
  const other = 'travel-mac-cc22dd'; const od = path.join(DOM, D, 'state', P, 'claude-code', other); mkdirSync(od, { recursive: true });
  const now = new Date(); const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0).getTime();
  const midIso = new Date(mid).toISOString(); const midDay = F.dayName(midIso, 'claude-code', other).slice(0, 10);
  const line = (h, m, more) => JSON.stringify({ at: new Date(mid - m * 60000).toISOString(), scope: 'claude-code', machine: other, harness: 'claude-code', headline: h, bytes: 9, ...more }) + '\n';
  writeFileSync(path.join(od, 'current.md'), current().replace(ME, other)); writeFileSync(path.join(od, 'journal.jsonl'), line('there, deleted', 50, { kept: true }) + line('there, old version', 40, { curator: '4.24.0' }) + line('there, off', 30, { kept: false }));
  r = await rows(midDay);
  ok(r['there, deleted'] === 'deleted' && r['there, old version'] === 'headline' && r['there, off'] === 'headline', '★ of another computer: what Backup brought and is not there was deleted; what was never kept is a headline', r);
  {
    // The journal lost the line of the latest handoff: it is there once, from its own file, and nobody is called an old version for it.
    const was = readFileSync(J, 'utf8'); const day = async () => { H.__resetHandoffDays(); return H.handoffDays(D, P, {}); };
    const whole = await day(); writeFileSync(J, was.split('\n').filter((l) => !/kept seven/.test(l)).join('\n'));
    const lost = await day(); const names = (d) => d.rows.map((x) => x.headline + ':' + x.from).join();
    ok(names(lost) === names(whole) && lost.rows.filter((x) => x.headline === 'kept seven' && x.machine === ME).length === 1 && !lost.oldWay.length, '★ a lost journal line: no handoff twice, each with its own source', [names(whole), names(lost), lost.oldWay]);
    const seven = lost.rows.find((x) => x.headline === 'kept seven');
    ok(/kept seven was written/.test((await H.handoffText(D, P, { stream: seven.stream, computer: seven.machine, at: seven.at })).text), 'and its text opens');
    writeFileSync(J, was);
  }
  H.__setLocalJournalForTest(() => ''); H.__resetHandoffDays();
  r = await rows(midDay); H.__setLocalJournalForTest(null);
  ok(r['there, deleted'] === 'coming', '★ a headline only the fast lane has brought: its text comes with the next backup', r);
  {
    // The same with that computer's file of that day here from its backup this morning: newer headlines came by the lane alone.
    const dayFile = path.join(dir, F.dayName(midIso, 'claude-code', other));
    const e = (h, m) => JSON.parse(line(h, m, { kept: true })); const l = [e('early', 20), e('lane a', 4), e('lane b', 3), e('lane c', 2), e('lane d', 1)]; const J2 = path.join(od, 'journal.jsonl'); const was = readFileSync(J2, 'utf8');
    writeFileSync(dayFile, F.dayTitle(midIso, 'Claude Code', other) + F.daySave(l[0].at, '# W\n\n> early\n')); writeFileSync(J2, was + l.map((x) => JSON.stringify(x)).join('\n') + '\n');
    H.__setLocalJournalForTest((d, rel) => (rel.includes(other) ? was + JSON.stringify(l[0]) + '\n' : readFileSync(path.join(DOM, d, 'state', rel), 'utf8'))); H.__resetHandoffDays();
    r = await rows(midDay); ok(r.early === 'kept' && ['lane a', 'lane b', 'lane c'].every((h) => r[h] === 'coming'), '★ and with an earlier file of that day here: “coming”, not “deleted”', r);
    ok((await H.handoffText(D, P, { stream: 'claude-code', computer: other, at: l[1].at })).row.from === 'coming' && (await H.searchHandoffs(D, P, 'lane a')).rows[0].from === 'coming', '★ the same in its panel and in the search');
    H.__setLocalJournalForTest(null); H.__resetHandoffDays(); r = await rows(midDay); ok(r['lane a'] === 'deleted', 'once its headline came with a backup and the text did not: deleted', r);
    unlinkSync(dayFile); writeFileSync(J2, was); H.__resetHandoffDays();
  }
  const M = await import('../src/public/next/views/projects/day/model.js');
  ok(M.fromWords({ from: 'deleted' }) === 'deleted from the folder' && M.fromWords({ from: 'kept' }) === '' && /comes with the next backup of Travel MacBook/.test(M.fromWords({ from: 'coming', computer: 'Travel MacBook' })), 'in words');
}

section('§7b a year, tidied');
{
  const H = await import('../src/brain/handoff-days.js'); const q = 'tidy'; await WS.createProject(D, q, {});
  const jd = path.join(DOM, D, 'state', q, 'claude-code', ME); mkdirSync(jd, { recursive: true });
  const t0 = Date.now() - 366 * 86400e3; const N = 9125;
  writeFileSync(path.join(jd, 'journal.jsonl'), Array.from({ length: N }, (x, i) => JSON.stringify({ at: new Date(t0 + i * 3456e3).toISOString(), scope: 'claude-code', machine: ME, harness: 'claude-code', headline: 'save ' + i, bytes: 900, kept: true })).join('\n') + '\n');
  // A folder without a current.md is no work stream: the last save's stands there.
  const lastAt = new Date(t0 + (N - 1) * 3456e3).toISOString(); writeFileSync(path.join(jd, 'current.md'), `# Working state — claude-code\n\n> save ${N - 1}\n\n_Machine: ${ME} · Scope: claude-code · Saved: ${lastAt} · Harness: claude-code_\n`);
  H.__resetHandoffDays(); await H.handoffDays(D, q, {});
  H.__resetHandoffDays(); const t = process.hrtime.bigint(); const r = await H.handoffDays(D, q, {}); const ms = Number(process.hrtime.bigint() - t) / 1e6;
  console.log(`  ${N} saves, every file deleted: ${Math.round(ms)} ms`);
  let reads = 0; H.__setLocalJournalForTest(() => { reads++; return { matchAll: () => [], includes: () => { throw new Error('searched once for each save'); } }; }); H.__resetHandoffDays();
  const again = await H.handoffDays(D, q, {}).catch((e) => e); H.__setLocalJournalForTest(null); H.__resetHandoffDays();
  ok(r.ok && r.total === N && again.ok && reads === 1, '★ the journal is read once, never searched for each save', [r.total, reads, again.message]);
}

section('§8 who never sees it');
{
  const MARK = 'zebra-marker-7731';
  wipe(); await save('one ' + MARK, { nowState: 'text ' + MARK }); await save('two'); await save('three'); await save('four');
  ok(readFileSync(file(), 'utf8').includes(MARK), '(the marker is in the kept file)');
  const J = path.join(DOM, D, 'state', P, 'claude-code', ME, 'journal.jsonl');
  writeFileSync(J, readFileSync(J, 'utf8').split('\n').filter((l) => !l.includes(MARK)).join('\n'));
  const has = (x) => JSON.stringify(x === undefined ? null : x).includes(MARK);
  const { tools } = await import('../mcp/tools/index.js'); const { LocalFolderStorage } = await import('../mcp/storage/local.js').catch(() => ({}));
  const T = await import('../mcp/tools/working-state.js');
  const replies = [await T.getWorkingStateHandler({ domain: D, project: P }, null), await T.getWorkingStateHandler({ domain: D, project: P, scope: 'claude-code', previous: true, journal_limit: 50 }, null), await T.getProjectContextHandler({ domain: D, project: P, include: 'full' }, null), await T.listProjectsHandler({}, null), await WS.readWorkingState(D, { project: P, scope: 'claude-code' }), await WS.getProjectContext(D, P, {})];
  ok(tools.length > 10 && replies.every((x) => x && !has(x)), '★ no answer to an agent holds it', replies.map(has));
  ok(!JSON.stringify(replies).includes('"kept":true') && !JSON.stringify(replies[1]).includes('handoffs/2'), 'nor says that it is there');
  const C = await import('../src/brain/cloud-index.js');
  const idx = await C.buildCloudIndex({ domains: [D] }).catch((e) => ({ err: e.message }));
  ok(idx && idx.files && ![...idx.files.values()].some((v) => String(v).includes(MARK)), '★ nor the phone’s index', idx && idx.err);
  const L = await import('../src/brain/lane.js');
  const sent = await L.collectOwnState(DOM, ME);
  ok(sent.files.length > 0 && !sent.files.some((x) => /\/handoffs\/\d{4}-/.test(x.rel)) && L.parseLanePath(`${D}/state/${P}/handoffs/${path.basename(file())}`) === null, '★ nor the fast lane', sent.files.map((x) => x.rel));
  const S = await import('../src/brain/sync-safety.js'); ok(!S.isCredentialPath(`${D}/state/${P}/handoffs/${path.basename(file())}`), 'Backup carries it (no name of a secret)');
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${fail ? '✗' : '✓'} test-handoff-files: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

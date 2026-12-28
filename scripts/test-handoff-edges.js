#!/usr/bin/env node
/**
 * test-handoff-edges.js — OFFLINE (v4.24.1): the kept handoffs at their edges (handoff-files.js, sync-records.js, project-names.js).
 *
 *   §1 a merge changes no letter: a text that ends in à, Š or an emoji
 *   §2 a save and an exchange, or two, in one moment: the save is there once
 *   §3 a person deletes or edits the file while Backup is about to exchange it: what was taken out stays out
 *   §4 a join of a former project name that was cut off, and a save since: both texts arrive
 *   §5 Slovenian, Cyrillic, Japanese, emoji: the same letters after every path that reads, cuts or joins a day file
 */
import { mkdirSync, readdirSync, writeFileSync, readFileSync, rmSync, renameSync, existsSync, mkdtempSync, utimesSync, statSync, fstatSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { removeOnExit } from './test-helpers/own-temp.cjs';

const TMP = mkdtempSync(path.join(tmpdir(), 'handoff-edges-'));
removeOnExit(TMP);
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'data');
mkdirSync(path.join(TMP, 'data'), { recursive: true });
const F = await import('../src/brain/handoff-format.js');
const K = await import('../src/brain/handoff-files.js');
const R = await import('../src/brain/sync-records.js');
const { isMachineLocal } = await import('../src/brain/sync-safety.js');
const cfg = await import('../src/brain/config.js');
const WS = await import('../src/brain/working-state.js');
const N = await import('../src/brain/project-names.js');

let pass = 0; let fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name}${detail === undefined ? '' : '\n      ' + JSON.stringify(detail).slice(0, 400)}`); } };
const S = (h, x) => F.daySave(`2026-12-24T${String(h).padStart(2, '0')}:00:00.000Z`, x + '\n');
const TITLE = F.dayTitle('2026-12-24T12:00:00Z', 'Claude', 'm-1');
const NAME = '2026-12-24_claude_m-1.md';
const texts = (f) => (existsSync(f) ? F.savesOfDay(readFileSync(f, 'utf8')).map((x) => x.text.trim()) : null);
const hook = (step, fn) => { let done = false; K.__setHandoffFilesForTest({ hook: async (s, f) => { if (s === step && !done) { done = true; await fn(f); } } }); };

console.log('\n§1 no letter changes');
for (const end of ['voilà', 'KRIŠ', 'done 😠', 'a hard space\u00a0', 'plain']) {
  const merged = R.mergeHandoffFile(Buffer.from(TITLE + S(1, end)), Buffer.from(TITLE + S(1, end) + S(2, 'two ' + end)), Buffer.from(TITLE + S(1, end) + S(3, 'three'))).toString('utf8');
  const got = F.savesOfDay(merged).map((x) => x.text);
  ok(got.join('|') === [end, 'two ' + end, 'three'].map((x) => x + '\n').join('|'), `★ a save that ends in “${end}” is the same after a merge`, got);
}
{
  const own = Buffer.from('My notes, voilà\n' + S(1, 'one'));
  ok(R.mergeHandoffFile(own, own, Buffer.concat([own, Buffer.from(S(2, 'two'))])).toString('utf8').startsWith('My notes, voilà\n'), '★ nor in a person’s own words at the start');
}

console.log('\n§2 once');
{
  const dir = path.join(TMP, 'p', 'handoffs'); mkdirSync(dir, { recursive: true }); const file = path.join(dir, NAME);
  const save = (h, x) => K.keepHandoff({ resolve: (r) => path.join(TMP, r), prefix: 'p/', name: NAME, title: { label: 'Claude', machine: 'm-1' }, savedAt: `2026-12-24T0${h}:00:00.000Z`, doc: x + '\n' });
  for (const goes of [false, true]) {
    writeFileSync(file, TITLE + S(1, 'one'));
    // The save lands in the old file; Backup exchanges it; the writer looks, and writes again; then Backup carries the rest over.
    let writer = null; let go; const exchanged = new Promise((r) => { go = r; }); let appended = false;
    K.__setHandoffFilesForTest({ hook: async (s) => {
      if (s === 'computed' && !writer) { let there; const wrote = new Promise((r) => { there = r; }); writer = (appended = there, save(2, 'two')); await wrote; }
      else if (s === 'appended' && appended) { const t = appended; appended = false; t(); await exchanged; }
      else if (s === 'exchanged') { go(); await writer; }
    } });
    await K.rewriteDay(file, () => (goes ? null : Buffer.from(TITLE + S(1, 'one') + S(3, 'three'))));
    const kept = await writer; K.__setHandoffFilesForTest();
    ok(kept.kept && texts(file).filter((x) => x === 'two').length === 1, `★ a save during an exchange (${goes ? 'the file goes' : 'the file stays'}) is there once`, [kept, texts(file)]);
  }
}

{
  // Two exchanges inside one save, on a disk that gives the number of a file that is gone, and open nowhere, to the next new
  // one (ext4 does; a Mac's disk never, so here `stat` answers for it). The order is forced:
  //   the agent opens the file · exchange 1, which finds nothing to carry over · the agent writes, into the file that is gone ·
  //   exchange 2, whose new file gets that number · the agent looks whether its file is still there.
  // Not on Windows, where exchange 1 is refused while the agent has the file open.
  const { writeRecorder } = await import('../src/brain/atomic-write.js');
  const isOpen = (ino) => { for (let fd = 0; fd < 1024; fd++) try { if (fstatSync(fd, { bigint: true }).ino === ino) return true; } catch { /* no such one */ } return false; };
  const dir = path.join(TMP, 'q', 'handoffs'); mkdirSync(dir, { recursive: true }); const file = path.join(dir, NAME);
  const real = fsp.stat; const order = []; let gone = null; let second = null;
  const exchange = async (x) => { await K.rewriteDay(file, (had) => Buffer.concat([had, Buffer.from(S(x, 'from GitHub ' + x))])); order.push('exchange'); };
  if (process.platform !== 'win32') try {
    writeFileSync(file, TITLE + S(1, 'one'));
    fsp.stat = async (f, o) => { const st = await real(f, o); if (gone && st.ino === second && !isOpen(gone)) st.ino = gone; return st; };
    syncBuiltinESMExports();
    K.__setHandoffFilesForTest({ hook: async (s) => {
      if (s !== 'appended') return;
      order.push('written'); if (second) return;
      const was = statSync(file, { bigint: true }).ino; await exchange(5); second = statSync(file, { bigint: true }).ino; gone = first; if (was === first) throw new Error('exchange 1 did not happen');
    } });
    const first = statSync(file, { bigint: true }).ino; let once = false;
    const kept = await writeRecorder.run({ beforeWrite: async () => { if (!once) { once = true; order.push('opened'); await exchange(4); } } },
      () => K.keepHandoff({ resolve: (r) => path.join(TMP, r), prefix: 'q/', name: NAME, title: { label: 'Claude', machine: 'm-1' }, savedAt: '2026-12-24T02:00:00.000Z', doc: 'two\n' }));
    ok(order.slice(0, 4).join() === 'opened,exchange,written,exchange', '(the order was the one that loses it)', order);
    ok(kept.kept === true && texts(file).join() === 'one,from GitHub 4,from GitHub 5,two', '★ two exchanges inside one save, the second file with the number of the first: called kept, and there once', [kept, texts(file)]);
    ok(!isOpen(first), 'and nothing stays open after it');
  } finally { fsp.stat = real; syncBuiltinESMExports(); K.__setHandoffFilesForTest(); }
}

{
  const twice = Buffer.from(TITLE + S(1, 'one') + S(2, 'two') + S(2, 'two')); const more = Buffer.concat([twice, Buffer.from(S(3, 'three'))]); const base = Buffer.from(TITLE + S(1, 'one'));
  const got = [[base, twice, base], [twice, more, twice], [base, twice, more], [null, twice, twice]].map((x) => F.savesOfDay(R.mergeHandoffFile(...x).toString('utf8')).filter((s) => s.text === 'two\n').length);
  ok(got.join() === '1,1,1,1', '★ one that did get in twice is one again after the next merge', got);
}

{
  // A handoff may end in a line that reads like a day's title; the second title of two processes stands only in a file that has none at its start.
  const like = 'the last line\n# Handoffs of 3 May 2026 · Claude · m-1\n';
  ok(F.savesOfDay(TITLE + F.daySave('2026-12-24T01:00:00Z', like))[0].text === like, '★ a last line that reads like a title stays');
  ok(F.savesOfDay(S(1, 'one') + TITLE)[0].text === 'one\n', 'the title of a second process does not');
}

{
  // What Backup holds while git exchanges files: a file that moved meanwhile, a folder that cannot be written, a text changed since.
  const root = path.join(TMP, 'held'); const gd = path.join(TMP, 'held-git'); mkdirSync(gd, { recursive: true });
  const o = `d/state/old/handoffs/${NAME}`; const n = `d/state/new/handoffs/${NAME}`; const at = (r) => path.join(root, r);
  const start = () => { rmSync(root, { recursive: true, force: true }); for (const r of [o, n]) mkdirSync(path.dirname(at(r)), { recursive: true }); writeFileSync(at(o), TITLE + S(1, 'one')); };
  const late = () => writeFileSync(at(o), S(2, 'two'), { flag: 'a' });
  start(); let held = await K.holdDays(gd, root, [{ file: o, to: n }]); late(); renameSync(at(o), at(o) + '.x'); rmSync(at(o) + '.x'); writeFileSync(at(n), TITLE + S(1, 'one'));
  await K.releaseDays(gd, root, held); ok(texts(at(n)).join() === 'one,two' && !existsSync(at(o)), '★ a save during a merge that moves the file goes where the file went', [texts(at(n)), existsSync(at(o))]);
  start(); held = await K.holdDays(gd, root, [{ file: o, to: null }]); late(); rmSync(at(o)); writeFileSync(at(o), TITLE + S(1, 'one') + S(2, 'a word ****'));
  await K.releaseDays(gd, root, held); ok(texts(at(o)).join() === 'one,a word ****', '★ one that is there in other words is not added again', texts(at(o)));
  // Windows, the knowledge folder on another disk than the app's data: the second name stands beside the file. Also after a crash.
  for (const crash of [false, true]) for (const moved of [false, true]) {
    K.__setHandoffFilesForTest({ platform: 'win32', noLinks: 'far' }); start(); held = await K.holdDays(gd, root, [{ file: o, to: moved ? n : null }]); late();
    const beside = readdirSync(path.dirname(at(o))).filter((x) => x !== NAME); rmSync(at(o)); writeFileSync(at(moved ? n : o), TITLE + S(1, 'one'));
    await K.releaseDays(gd, root, crash ? null : held); K.__setHandoffFilesForTest();
    ok(beside.length === 1 && isMachineLocal(beside[0]) && texts(at(moved ? n : o)).join() === 'one,two' && readdirSync(path.dirname(at(moved ? n : o))).join() === NAME && existsSync(path.dirname(path.dirname(at(o)))) === !moved && !existsSync(path.join(gd, 'curator-held')), `★ two disks on Windows${moved ? ', the project renamed' : ''}${crash ? ', the app stopped in it' : ''}: the save is in the file, nothing is left beside it`, [beside, texts(at(moved ? n : o))]);
  }
  // The second name has the day file's own times. A save takes old half-written copies away first: never this one, also hours after a stop.
  for (const crash of [false, true]) {
    const old = () => { const t = new Date(Date.now() - 2 * 3600e3); for (const x of readdirSync(path.dirname(at(o)))) utimesSync(path.join(path.dirname(at(o)), x), t, t); };
    const save = (h) => K.keepHandoff({ resolve: (r) => path.join(root, 'd/state', r), prefix: 'old/', name: NAME, title: { label: 'Claude', machine: 'm-1' }, savedAt: `2026-12-24T0${h}:00:00.000Z`, doc: `save ${h}\n` });
    K.__setHandoffFilesForTest({ platform: 'win32', noLinks: 'far' }); start(); old(); held = await K.holdDays(gd, root, [{ file: o, to: null }]);
    const two = await save(2); rmSync(at(o)); writeFileSync(at(o), TITLE + S(1, 'one'));
    if (crash) { old(); await save(3); }
    await K.releaseDays(gd, root, crash ? null : held); K.__setHandoffFilesForTest();
    ok(two.kept && texts(at(o)).sort().join() === (crash ? 'one,save 2,save 3' : 'one,save 2') && readdirSync(path.dirname(at(o))).join() === NAME, `★ two disks on Windows, a day file two hours old${crash ? ', the app stopped, and a save two hours later' : ''}: no save is lost`, [two, texts(at(o)), readdirSync(path.dirname(at(o)))]);
  }
  start(); writeFileSync(path.join(TMP, 'no-folder'), ''); held = await K.holdDays(path.join(TMP, 'no-folder'), root, [{ file: o, to: null }, { file: 'd/state/x/handoffs/' + NAME, to: null }]).catch((e) => e); late();
  ok(Array.isArray(held) && await K.releaseDays(path.join(TMP, 'no-folder'), root, held).then(() => true, () => false) && texts(at(o)).join() === 'one,two' && !existsSync(path.join(gd, 'curator-held')), 'nothing of it can stop a Backup, and nothing is left behind');
}

console.log('\n§3 what a person takes out in that moment stays out');
{
  const file = path.join(TMP, 'x', NAME); mkdirSync(path.dirname(file), { recursive: true });
  const base = Buffer.from(TITLE + S(1, 'one') + S(2, 'two')); const theirs = Buffer.from(TITLE + S(1, 'one') + S(2, 'two') + S(3, 'three'));
  const merge = (now) => R.mergeHandoffFile(base, now, theirs);
  const edited = TITLE + S(1, 'one');
  for (const [how, act, want] of [
    ['deletes the file', () => rmSync(file), 'three'],
    ['cuts a save out (an editor that writes a new file)', () => {
      writeFileSync(file + '.new', edited);
      // Windows refuses to put a file in the place of an open one: such an editor takes the old one away first.
      try { renameSync(file + '.new', file); } catch (e) { if (process.platform !== 'win32' || e.code !== 'EPERM') throw e; rmSync(file); renameSync(file + '.new', file); }
    }, 'one,three'],
    ['cuts a save out (an editor that writes into it)', () => writeFileSync(file, edited), 'one,three'],
  ]) {
    writeFileSync(file, base); hook('computed', act);
    await K.rewriteDay(file, merge); K.__setHandoffFilesForTest();
    ok(texts(file).join() === want, `★ a person ${how}`, texts(file));
  }
}

console.log('\n§4 a join that was cut off');
{
  const dom = path.join(TMP, 'domains'); mkdirSync(path.join(dom, 'd', 'wiki'), { recursive: true }); writeFileSync(path.join(dom, 'd', 'CLAUDE.md'), '# d\n');
  cfg.__setDomainsDirOverride(dom);
  ok((await WS.createProject('d', 'old', {})).ok && (await WS.renameProject('d', 'old', 'new')).ok, '(a renamed project)');
  const o = path.join(dom, 'd/state/old/handoffs'); const n = path.join(dom, 'd/state/new/handoffs'); mkdirSync(o, { recursive: true }); mkdirSync(n, { recursive: true });
  writeFileSync(path.join(n, NAME), TITLE + S(1, 'one'));
  writeFileSync(path.join(o, NAME + '.joining'), TITLE + S(2, 'set aside, then the computer stopped'));
  writeFileSync(path.join(o, NAME), TITLE + S(3, 'saved since'));
  await N.settleFormerNames();
  ok(texts(path.join(n, NAME)).join() === 'one,set aside, then the computer stopped,saved since', '★ both texts are in the project', texts(path.join(n, NAME)));
  cfg.__setDomainsDirOverride(null);
}

console.log('\n§5 every path, every letter');
{
  const dom = path.join(TMP, 'letters'); mkdirSync(path.join(dom, 'd', 'wiki'), { recursive: true }); writeFileSync(path.join(dom, 'd', 'CLAUDE.md'), '# d\n');
  cfg.__setDomainsDirOverride(dom); await WS.createProject('d', 'šola'.normalize('NFD').replace(/[^a-z]/g, ''), {}); const P = 'sola'; const ME = WS.machineId();
  const WORDS = ['Čez cesto gre žaba, končala je s črko Š', 'voilà', 'Привет, мир: конец Р', '最後の文字は漢', 'družina 👩‍👩‍👧 in znak 😠', 'e\u0301 z ločenim naglasom', 'trdi presledek\u00a0'];
  const said = [];
  for (const [i, w] of WORDS.entries()) {
    const r = await WS.saveWorkingState('d', { project: P, scope: 'claude-code', harness: 'Claude Code', headline: 'Predaja ' + i + ': ' + w, nowState: ('Žito že zori. ' + w + '. ').repeat(8) + w, nextSteps: ['Naprej: ' + w] });
    const doc = readFileSync(path.join(dom, 'd/state', P, 'claude-code', ME, 'current.md'), 'utf8');
    said.push({ at: Date.parse(r.savedAt), doc, w });
    await new Promise((x) => setTimeout(x, 5));
  }
  const dir = path.join(dom, 'd/state', P, 'handoffs'); const file = path.join(dir, F.dayName(new Date(said[0].at).toISOString(), 'claude-code', ME));
  const same = (buf, list = said) => { const m = F.readDay(buf.toString('utf8')); return list.every((s) => m.get(s.at) === s.doc) && m.size === list.length && !buf.toString('utf8').includes('\ufffd'); };
  const all = readFileSync(file); ok(same(all), '★ saved: every text is its current.md, letter for letter');
  const d = F.splitDay(all.toString('latin1')); const cut = (from, to) => Buffer.from(d.pre + d.blocks.slice(from, to).map((b) => b.raw).join(''), 'latin1');
  let bad = [];
  for (let i = 0; i <= WORDS.length; i++) {
    for (const [b, o, t] of [[cut(0, i), cut(0, i), all], [cut(0, i), all, cut(0, i)], [null, cut(0, i), cut(i, WORDS.length)]]) if (!same(R.mergeHandoffFile(b, o, t))) bad.push(i);
  }
  ok(!bad.length, '★ merged three ways, cut after each save', bad);
  ok(same(R.mergeHandoffFile(all, null, Buffer.concat([all, Buffer.from(F.daySave('2026-12-24T01:00:00Z', 'zadnji Š\n'))])), []) === false && F.savesOfDay(R.mergeHandoffFile(all, null, Buffer.concat([all, Buffer.from(F.daySave('2026-12-24T01:00:00Z', 'zadnji Š\n'))])).toString('utf8')).map((x) => x.text).join() === 'zadnji Š\n', '★ deleted here, saved there: only the later one, whole');
  bad = [];
  for (let i = 1; i < WORDS.length; i++) {   // a save lands in the old file while Backup exchanges it: carried over by its place in bytes
    writeFileSync(file, cut(0, i)); hook('computed', (f) => writeFileSync(f, d.blocks.slice(i).map((b) => Buffer.from(b.raw, 'latin1')).reduce((a, b) => Buffer.concat([a, b])), { flag: 'a' }));
    await K.rewriteDay(file, (now) => R.mergeHandoffFile(cut(0, i), now, Buffer.concat([cut(0, i), Buffer.from(F.daySave('2026-12-24T02:00:00Z', 'od drugod: Š\n'))])));
    K.__setHandoffFilesForTest();
    const m = F.readDay(readFileSync(file, 'utf8')); if (!said.every((s) => m.get(s.at) === s.doc) || m.size !== WORDS.length + 1 || !m.get(Date.parse('2026-12-24T02:00:00Z')).endsWith('Š\n')) bad.push(i);
  }
  ok(!bad.length, '★ carried over in the moment of an exchange, cut after each save', bad);
  writeFileSync(file, '\ufeff' + all.toString('utf8').replace(/\n/g, '\r\n')); ok(said.every((s) => F.readDay(readFileSync(file, 'utf8')).get(s.at) === s.doc), '★ saved again by an editor with other line ends and a mark at its start');
  {
    // The title taken out as well: the mark stands right before the first save's line.
    const bare = Buffer.concat([Buffer.from('\ufeff'), Buffer.from(d.blocks.map((b) => b.raw).join(''), 'latin1')]);
    ok(same(bare), '★ the mark right before the first save, its title taken out: the first save is still one', F.readDay(bare.toString('utf8')).size);
    const m = R.mergeHandoffFile(all, bare, Buffer.concat([all, Buffer.from(F.daySave('2026-12-24T03:00:00Z', 'še ena: Š\n'))])); const r = F.readDay(m.toString('utf8'));
    ok(said.every((s) => r.get(s.at) === s.doc) && r.size === said.length + 1, '★ and after a merge', r.size);
  }
  writeFileSync(file, all);
  const H = await import('../src/brain/handoff-days.js'); H.__resetHandoffDays();
  const rows = (await H.handoffDays('d', P, {})).rows; bad = [];
  for (const s of said) { const r = rows.find((x) => Date.parse(x.at) === s.at); const t = r && await H.handoffText('d', P, { stream: r.stream, computer: r.machine, at: r.at }); if (!t || !t.text || !t.text.includes('Naprej: ' + s.w.trimEnd()) || !r.headline.includes(s.w.trim().slice(0, 12))) bad.push([s.w, r && r.from]); }
  ok(!bad.length && rows.some((r) => r.from === 'kept'), '★ read in the day view', bad);
  const f = await H.searchHandoffs('d', P, 'ŽITO ŽE ZORI'); ok(f.total === WORDS.length && f.rows.every((r) => r.snippet.hit === 'Žito že zori'), '★ found in capitals, and the found words are the text’s own', f.rows.map((r) => r.snippet));
  ok((await H.searchHandoffs('d', P, 'končala je s črko Š')).total === 1 && (await H.searchHandoffs('d', P, 'конец Р')).total === 1, 'and by its last letters');
  await WS.renameProject('d', P, 'nova'); const o = path.join(dom, 'd/state', P, 'handoffs'); const n = path.join(dom, 'd/state/nova/handoffs', path.basename(file)); mkdirSync(o, { recursive: true });
  writeFileSync(n, cut(0, 3)); writeFileSync(path.join(o, path.basename(file)), cut(3, WORDS.length)); await N.settleFormerNames();
  ok(same(readFileSync(n)), '★ joined after a rename');
  cfg.__setDomainsDirOverride(null);
}

console.log(`\ntest-handoff-edges: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

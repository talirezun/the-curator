#!/usr/bin/env node
/**
 * test-handoff-edges.js — OFFLINE (v4.24.1): the kept handoffs at their edges (handoff-files.js, sync-records.js, project-names.js).
 *
 *   §1 a merge changes no letter: a text that ends in à, Š or an emoji
 *   §2 a save and an exchange in one moment: the save is there once
 *   §3 a person deletes or edits the file while Backup is about to exchange it: what was taken out stays out
 *   §4 a join of a former project name that was cut off, and a save since: both texts arrive
 */
import { mkdirSync, writeFileSync, readFileSync, rmSync, renameSync, existsSync, mkdtempSync } from 'node:fs';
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

console.log('\n§3 what a person takes out in that moment stays out');
{
  const file = path.join(TMP, 'x', NAME); mkdirSync(path.dirname(file), { recursive: true });
  const base = Buffer.from(TITLE + S(1, 'one') + S(2, 'two')); const theirs = Buffer.from(TITLE + S(1, 'one') + S(2, 'two') + S(3, 'three'));
  const merge = (now) => R.mergeHandoffFile(base, now, theirs);
  const edited = TITLE + S(1, 'one');
  for (const [how, act, want] of [
    ['deletes the file', () => rmSync(file), 'three'],
    ['cuts a save out (an editor that writes a new file)', () => { writeFileSync(file + '.new', edited); renameSync(file + '.new', file); }, 'one,three'],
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

console.log(`\ntest-handoff-edges: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

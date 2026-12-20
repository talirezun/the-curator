#!/usr/bin/env node
/**
 * test-backup-both-changed-2.js — OFFLINE (v4.20.0 rounds two and three; split
 * out of test-backup-both-changed.js in v4.21.0, which holds round one).
 *
 * BACKUP NEVER LOSES A NEWER TEXT when both computers changed something. Two
 * computers, real git, a bare local remote, the app's own sync() (pull, then
 * push), the real store, invented data (scripts/test-helpers/backup-world.mjs:
 * the world is built once and each section gets a copy).
 *
 *  Round two (AUDIT420-2):
 *  §12 a DOMAIN renamed on one computer: the other computer's page change,
 *      new page, log entry, index line, source record and handoff land in the
 *      renamed domain, nothing in the old folder (B1)
 *  §13 a merge v4.19.0 left stopped, a save after the stop: the newest
 *      handoff, never committed, is kept (I1)
 *  §14 the same with a stop the recovery does not know and work after it:
 *      Backup finishes, never refused for ever (I2)
 *  §15 a repository that converts line endings: the settle step still works (I3)
 *  §16 300 files both computers hold the same: no git process per file (I4)
 *  §17 the saved time is read from the provenance line, not the headline (M1)
 */
import { mkdir, writeFile, readFile, appendFile } from 'fs/promises';
import path from 'path';
import { openBackupWorld } from './test-helpers/backup-world.mjs';

const W = await openBackupWorld('backup-both2-');
const { sync, WS, T, ok, eq, section, git, at, press, save, P, text, everywhere, pair, mergeHead, projects, logEntry, manifestLine, world } = W;

try {
  section('§12 a domain renamed on one computer (AUDIT420-2 B1)');
  {
    const { A, B } = await world();
    // A real log: many entries, as any domain that has been used has.
    at(A); for (let i = 0; i < 40; i++) await logEntry(A, 'old' + i);
    await press(A); await press(B);
    const F = await import('../src/brain/files.js');
    at(A); await F.renameDomain('dom', 'newdom', 'New dom');
    await appendFile(path.join(A.domains, 'newdom', 'wiki', 'entities', 'acme.md'), '- ALPHA: after the rename\n');
    await appendFile(path.join(A.domains, 'newdom', 'wiki', 'log.md'), '\n## [2026-02-03] ingest | source of alpha2\n- entities/acme.md\n');
    await press(A);
    at(B);
    await appendFile(P(B, 'wiki/entities/beta.md'), '- BRAVO fact in beta\n');
    await writeFile(P(B, 'wiki/entities/zulu.md'), '# Zulu\n\n- BRAVO new page\n');
    await appendFile(P(B, 'wiki/index.md'), '- [[zulu]] — BRAVO index line\n');
    await logEntry(B, 'bravo'); await manifestLine(B, 'bravo');
    await save('lumina', 'B later');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    const N = (rel) => path.join('..', 'newdom', rel);   // relative to dom/ in P()
    for (const [label, rel, mark] of [['page change', 'wiki/entities/beta.md', 'BRAVO fact'], ['new page', 'wiki/entities/zulu.md', 'BRAVO new page'],
      ['index line', 'wiki/index.md', 'BRAVO index line'], ['log entry', 'wiki/log.md', 'source of bravo'], ['source record', 'wiki/.raw-manifest.jsonl', 'bravo.pdf']]) {
      ok(`B’s ${label} is in the renamed domain`, ((await readFile(path.join(B.domains, 'newdom', rel), 'utf8').catch(() => '')) || '').includes(mark));
    }
    ok('A’s log entry after the rename is kept beside B’s', ((await readFile(path.join(B.domains, 'newdom', 'wiki/log.md'), 'utf8').catch(() => '')) || '').includes('source of alpha2'));
    ok('A’s change after the rename is kept', ((await readFile(path.join(B.domains, 'newdom', 'wiki/entities/acme.md'), 'utf8').catch(() => '')) || '').includes('ALPHA: after'));
    ok('B’s newest handoff is in the renamed domain', ((await readFile(path.join(B.domains, 'newdom', pair(B, 'lumina', 'one')), 'utf8').catch(() => '')) || '').includes('B later'));
    eq('nothing is left in the old folder (git)', git(B, 'ls-tree', '-r', '--name-only', 'HEAD', 'dom/').trim(), '');
    void N;
  }

  section('§13 a merge v4.19.0 left stopped, then a save, then the update (AUDIT420-2 I1)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await press(A);
    at(B); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'B before stop');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false;
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stopped = true; }
    ok('v4.19.0’s merge stopped', stopped && mergeHead(B));
    at(B); await save('aurora', 'B NEWEST');
    const r = await press(B);
    ok('the next press finishes it', r.ok && !mergeHead(B), r.err && r.err.message);
    eq('the newest handoff, saved after the stop, stands everywhere', await everywhere(B, pair(B, 'aurora', 'one'), 'B NEWEST'), [true, true, true]);
    ok('… and its journal line', (await everywhere(B, pair(B, 'aurora', 'one', 'journal.jsonl'), 'B NEWEST'))[2]);
  }

  section('§14 an unknown stop left by v4.19.0, with work after it (AUDIT420-2 I2)');
  {
    const { A, B } = await world();
    at(A); await writeFile(P(A, 'wiki/notes'), 'a file\n'); await appendFile(P(A, 'wiki/entities/acme.md'), '- ALPHA acme\n'); await logEntry(A, 'alpha'); await press(A);
    at(B); await mkdir(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes/a.md'), '# a\n'); await save('lumina', 'B before');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { /* stops */ }
    ok('v4.19.0’s merge stopped', mergeHead(B));
    at(B); await appendFile(P(B, 'wiki/entities/acme.md'), '- BRAVO acme after the stop\n'); await logEntry(B, 'bravo'); await save('lumina', 'B after');
    let r = null;
    for (let i = 0; i < 3; i++) { r = await press(B); if (r.ok) break; }
    ok('Backup goes through (never refused for ever)', r.ok && !mergeHead(B), r.err && r.err.message);
    ok('B’s work after the stop is sent', (await everywhere(B, 'wiki/log.md', 'source of bravo'))[2] && (await everywhere(B, 'wiki/entities/acme.md', 'BRAVO acme'))[2] && (await everywhere(B, pair(B, 'lumina', 'one'), 'B after'))[2]);
    ok('the backup says what it did', r.ok && /stopped part-way/.test(r.r.pullResult.settled || ''), r.ok && r.r.pullResult.settled);
  }

  section('§14b an inherited stop that CAN be put back, with a save after it (round three R2)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await writeFile(P(A, 'wiki/notes'), 'a file\n'); await press(A);
    at(B); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'B before stop');
    await mkdir(P(B, 'wiki/notes'), { recursive: true }); await writeFile(P(B, 'wiki/notes/a.md'), '# a\n');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { /* stops */ }
    ok('v4.19.0’s merge stopped', mergeHead(B));
    at(B); await save('aurora', 'B NEWEST');
    const r = await press(B);
    ok('the newest handoff, saved after the stop, is still on this computer', ((await text(B, pair(B, 'aurora', 'one'))) || '').includes('B NEWEST'));
    ok('… and its journal line', ((await text(B, pair(B, 'aurora', 'one', 'journal.jsonl'))) || '').includes('B NEWEST'));
    ok('the press ends usable (no merge left stopped)', !mergeHead(B), r.err && r.err.message);
  }

  section('§15 a repository that converts line endings (AUDIT420-2 I3)');
  {
    const { A, B } = await world();
    git(B, 'config', 'core.autocrlf', 'true'); git(B, 'rm', '-r', '-q', '--cached', '.'); git(B, 'reset', '-q', '--hard');
    at(A); await WS.deleteWorkStream('dom', 'lumina', 'one', { confirm: 'one' }); await press(A); await press(B);
    at(B); await save('lumina', 'B newest'); await logEntry(B, 'bravo');
    at(A);
    const e = (await T.listTrash()).entries.find((x) => x.kind === 'scopes');
    await T.restoreFromTrash(e.kind, e.id, {}); await logEntry(A, 'alpha'); await press(A);
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    ok('B’s newest handoff stands on GitHub', (await everywhere(B, pair(B, 'lumina', 'one'), 'B newest'))[2]);
    ok('B’s log entry and A’s are on GitHub', (await everywhere(B, 'wiki/log.md', 'source of bravo'))[2] && (await everywhere(B, 'wiki/log.md', 'source of alpha'))[2]);
  }

  section('§16 300 files both computers hold the same (AUDIT420-2 I4)');
  {
    const { A, B } = await world();
    const GL = await import('../src/brain/git-limit.js');
    for (const m of [A, B]) {
      await mkdir(path.join(m.domains, 'shared-team', 'wiki', 'entities'), { recursive: true });
      await writeFile(path.join(m.domains, 'shared-team', 'CLAUDE.md'), '# shared\n');
      for (let i = 0; i < 300; i++) await writeFile(path.join(m.domains, 'shared-team', 'wiki', 'entities', `p${i}.md`), `# P${i}\n\nthe same text ${i}\n`);
    }
    await appendFile(P(A, 'wiki/log.md'), '\n## [2026-03-03] ingest | a\n'); await press(A);
    at(B); await appendFile(P(B, 'wiki/log.md'), '\n## [2026-03-03] ingest | b\n');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'local');
    const before = GL.spawnStats().total;
    at(B); await sync.pull();
    const n = GL.spawnStats().total - before;
    ok(`one pull starts few git processes (${n}; v4.19.0 started 55)`, n <= 90, n);
    ok('… and still keeps both log entries', ((await text(B, 'wiki/log.md')) || '').includes('ingest | a') && ((await text(B, 'wiki/log.md')) || '').includes('ingest | b'));
  }

  section('§18 a project renamed by a computer still on v4.19.0 (no formerNames; round three R4)');
  {
    const { A, B } = await world();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora');
    const meta = JSON.parse((await text(A, 'state/aurora/project.json')) || '{}'); delete meta.formerNames;
    await writeFile(P(A, 'state/aurora/project.json'), JSON.stringify(meta, null, 2) + '\n');
    await press(A);
    at(B); await save('lumina', 'B later');
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('one project, not two', await projects(B), ['atlas', 'aurora']);
    ok('B’s newest handoff is in the renamed project', ((await text(B, pair(B, 'aurora', 'one'))) || '').includes('B later'));
  }

  section('§18b a project with no handoff deleted and a new one made: still not a rename (third audit T1)');
  {
    const { A, B } = await world();
    const doc = '# Decisions\n\n' + Array.from({ length: 30 }, (_, i) => `- skeleton prompt ${i}`).join('\n') + '\n';
    at(A); await WS.createProject('dom', 'first', {}); await WS.saveFoundation('dom', 'first', { slug: 'decisions.md', role: 'other', text: doc }); await press(A); await press(B);
    at(A); await WS.deleteProject('dom', 'first', { confirm: 'first' }); await WS.createProject('dom', 'second', {});
    await WS.saveFoundation('dom', 'second', { slug: 'decisions.md', role: 'other', text: doc }); await press(A);
    at(B); await WS.saveFoundation('dom', 'first', { slug: 'decisions.md', role: 'other', text: doc + '- BRAVO: a decision of first only\n' });
    const r = await press(B);
    ok('B backs up', r.ok, r.err && r.err.message);
    eq('B’s line did not land in the new project', (await everywhere(B, 'state/second/foundations/decisions.md', 'BRAVO')), [false, false, false]);
    ok('B’s line is kept in its own project’s document', (await everywhere(B, 'state/first/foundations/decisions.md', 'BRAVO'))[2]);
  }

  section('§17 the saved time comes from the provenance line (AUDIT420-2 M1)');
  {
    const doc = (head, at) => `# Working state — one\n\nState saved: 2026-12-01T09:00:00.000Z before the deploy ${head}\n\n_Machine: m · Scope: one · Saved: ${at}_\n\nbody\n`;
    const newer = Buffer.from(doc('new', '2026-12-10T00:00:00.000Z')); const older = Buffer.from(doc('old', '2026-12-05T00:00:00.000Z'));
    ok('a headline with a time in it does not decide', sync.laterSave(older, newer, true) === newer && sync.laterSave(newer, older, false) === newer);
  }
} catch (e) {
  W.fail(e);
} finally {
  await W.close();
}
const { passed, failed } = W.counts();
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);

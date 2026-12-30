#!/usr/bin/env node
/**
 * test-conversation-trash-two.js — OFFLINE (v4.26.0). A conversation deleted in Ask goes to the Trash, with a second computer.
 *
 * Two computers, real git, a bare local remote, the app's own sync(), the real Trash, invented data
 * (scripts/test-helpers/backup-world.mjs).
 *
 *   §1  deleted here, a new message there: the new message wins on both, the Trash keeps the old one, Undo writes over nothing
 *   §2  deleted here, backed up, Undo, backed up: byte-identical on both, and nothing left in the Trash
 *   §3  deleted here and backed up, a new message there backed up, THEN Undo here: the longer one is whole, nothing is lost
 *   §4  six deleted at once: the backup asks first, sends nothing, and after Undo of all it asks no more
 *   §5  the Trash never travels: no git tree holds it
 *
 * NOT ENFORCED: an app of v4.25.0 on the other side (tried by hand, its Backup code is the same).
 */
import { writeFile, mkdir, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { openBackupWorld } from './test-helpers/backup-world.mjs';

const W = await openBackupWorld('conv-trash-two-');
const { T, sync, ok, eq, section, git, at, press, P, text, world } = W;
const files = await import('../src/brain/files.js');

const idOf = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const rel = (id) => `conversations/${id}.json`;
const conv = (id, words) => ({ id, domain: 'dom', title: 'Balcony herbs ' + id[0], createdAt: '2026-01-02T10:00:00.000Z', updatedAt: '2026-01-02T10:00:00.000Z',
  messages: words.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })) });
async function put(m, id, words) { await mkdir(P(m, 'conversations'), { recursive: true }); await writeFile(P(m, rel(id)), JSON.stringify(conv(id, words), null, 2)); }
const words = async (m, id) => { const t = await text(m, rel(id)); return t === null ? null : JSON.parse(t).messages.map((x) => x.content); };
const inTrash = async (m) => { at(m); return (await T.listTrash()).entries.filter((e) => e.kind === 'conversations'); };
const del = async (m, id) => { at(m); return files.deleteConversation('dom', id); };
const undo = async (m, id) => { const e = (await inTrash(m)).find((x) => x.conversation === id); at(m); return T.restoreFromTrash('conversations', e.id); };
/** A world where both computers hold the conversations. */
async function both(ids) {
  const { A, B } = await world();
  for (const id of ids) await put(A, id, ['Will basil last?', 'Bring it indoors.']);
  await press(A); await press(B);
  return { A, B };
}

try {
  const c = idOf(1);
  section('§1 deleted here, a new message there');
  {
    const { A, B } = await both([c]);
    eq('both have it', [await words(A, c), await words(B, c)].map((x) => x && x.length), [2, 2]);
    await del(A, c);
    ok('gone here', !existsSync(P(A, rel(c)))); await press(A);
    await put(B, c, ['Will basil last?', 'Bring it indoors.', 'And thyme?', 'It stays out.']);
    const r = await press(B); ok('B backs up in one press', r.ok, r.err && r.err.message);
    await press(A);
    eq('the new message wins, on both', [(await words(A, c)).length, (await words(B, c)).length], [4, 4]);
    const before = await text(A, rel(c));
    const u = await undo(A, c);
    eq('Undo is refused and writes over nothing', [u.ok, u.reason, (await text(A, rel(c))) === before, (await inTrash(A)).length], [false, 'exists', true, 1]);
  }

  section('§2 deleted here, backed up, Undo');
  {
    const { A, B } = await both([c]);
    const was = await text(A, rel(c));
    await del(A, c); await press(A); await press(B);
    ok('the other computer followed', !existsSync(P(B, rel(c))));
    ok('Undo', (await undo(A, c)).ok); await press(A); await press(B);
    eq('byte-identical on both, nothing left in the Trash', [(await text(A, rel(c))) === was, (await text(B, rel(c))) === was, (await inTrash(A)).length], [true, true, 0]);
  }

  section('§3 both backed up, then Undo here');
  {
    const { A, B } = await both([c]);
    await del(A, c); await press(A);
    await put(B, c, ['Will basil last?', 'Bring it indoors.', 'And thyme?', 'It stays out.']); await press(B);
    ok('Undo', (await undo(A, c)).ok);
    const r = await press(A); ok('A backs up in one press', r.ok, r.err && r.err.message); await press(B);
    const kept = (await readdir(P(A, 'conversations'))).filter((n) => n.includes('.kept-'));
    console.log('    kept beside it:', kept.length);
    eq('the longer one stands whole, on both', [(await words(A, c)).length, (await words(B, c)).length], [4, 4]);
  }

  section('§4 six at once: the backup asks first');
  {
    const ids = [1, 2, 3, 4, 5, 6].map(idOf);
    const { A, B } = await both(ids);
    for (const id of ids) await del(A, id);
    at(A); let err = null; try { await sync.sync({}); } catch (e) { err = e; }
    ok('it asks', !!(err && err.curatorSyncDetails && err.curatorSyncDetails.confirmToken), err && err.message);
    git(A, 'fetch', '-q', 'origin');
    ok('nothing was sent', ids.every((id) => git(A, 'ls-tree', '-r', '--name-only', 'origin/main').includes(id)));
    ok('and nothing came back by itself', ids.every((id) => !existsSync(P(A, rel(id)))));
    for (const id of ids) ok('Undo ' + id[0], (await undo(A, id)).ok);
    at(A); err = null; try { await sync.sync({}); } catch (e) { err = e; }
    ok('after Undo it asks no more', !err, err && err.message);
    await press(B);
    eq('all six stand on both', [(await Promise.all(ids.map((id) => words(A, id)))).filter(Boolean).length, (await Promise.all(ids.map((id) => words(B, id)))).filter(Boolean).length], [6, 6]);

    for (const id of ids) await del(A, id);
    ok('confirmed: sent', (await press(A)).ok); const r = await press(B);
    ok('the other computer follows', r.ok && ids.every((id) => !existsSync(P(B, rel(id)))), r.err && r.err.message);
    eq('all six are in the Trash here, none there', [(await inTrash(A)).length, (await inTrash(B)).length], [6, 0]);
    section('§5 the Trash never travels');
    ok('no commit holds a Trash path', !/curator-trash|origin\.json/.test(git(A, 'log', '--all', '--name-only', '--format=')));
  }
} catch (e) { W.fail(e); } finally { await W.close(); }
const { passed, failed } = W.counts();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

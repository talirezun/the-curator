#!/usr/bin/env node
/**
 * test-setup-backup-connect.js — OFFLINE. v4.20.0 (F66): CONNECT BACKUP, whole,
 * in Setup (views/setup/flows/backup-connect.js, the real flow; the server is a
 * recorder). The server's own protections are src/brain/sync.js's and are proved
 * in test-sync-connect-safety.js and test-sync-foreign-folders.js; here: that
 * Setup asks every question the Backup page asked, before anything is sent, and
 * sends exactly what the person decided.
 *
 *   §1 the form: one repository, one token, checked before Connect can be pressed
 *   §2 nothing to decide: preflight, then connect; what is sent
 *   §3 files that GitHub's copy would overwrite: keep both, overwrite (one press, after the list), cancel
 *   §4 another copy of The Curator: use that repository, set it aside, cancel
 *   §5 what would go up that is no domain; leave folders out
 *   §6 setup() refuses by itself: the same questions; a failure changes nothing
 *   §7 the token: in its field only, kept through every question, gone once connected
 */
import { flow, decisionOf, REPO_ID, TOKEN_ID } from '../src/public/next/views/setup/flows/backup-connect.js';
import { flow as addComputer } from '../src/public/next/views/setup/flows/add-computer.js';
import { setupTarget } from '../src/public/next/views/setup/target.js';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n    └─ ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const words = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const TOK = 'github' + '_pat_' + 'A1b2C3d4E5f6G7h8I9j0K1' + '_' + 'z9Y8x7W6v5'.repeat(6).slice(0, 59);
const MINE = 'https://github.com/ana-demo/my-knowledge';
const el = (value) => ({ getAttribute: (k) => (k === 'data-su-value' ? value : null) });
const SEE = (o = {}) => ({ ok: true, kind: 'fine-grained', known: true, account: 'ana-demo', reached: true, limited: false, endsAt: new Date(Date.now() + 364 * 864e5).toISOString(), writes: true, enough: true, repos: [{ repo: 'ana-demo/my-knowledge', name: 'my-knowledge', opens: true, push: true }], ...o });
const CLEAN = { ok: true, remoteHasMain: false, overwriteCount: 0, overwriteSample: [], foreignSyncRepo: null, backup: { nestedRepos: [], credentialsLeftOut: { count: 0, files: [] }, nonDomain: [], backedUpFiles: 4 } };
const DONE = { success: true, configured: true };

/** One open step: the real flow over a page of two fields. */
async function open(routes = {}, { f = flow, mode = null, repo = MINE, token = TOK } = {}) {
  const x = { sent: [], fields: {}, changed: [], finished: [], focused: null, external: [] };
  const R = { '/api/github-access/look': SEE(), '/api/sync/preflight': CLEAN, '/api/sync/setup': DONE, ...routes };
  const api = {
    post: async (u, b) => { x.sent.push({ u, b: JSON.parse(JSON.stringify(b || {})) }); const r = typeof R[u] === 'function' ? R[u](b) : R[u]; if (r instanceof Error) throw r; return r === undefined ? null : JSON.parse(JSON.stringify(r)); },
    get: async () => null, refresh: async () => {}, render() { x.paints = (x.paints || 0) + 1; }, changed: (d) => x.changed.push(d), finish: (d) => x.finished.push(d), focus: (id) => { x.focused = id; return true; },
    value: (id) => x.fields[id] || '', clear: (id) => { x.fields[id] = ''; }, set: (id, v) => { x.fields[id] = v; }, external: (u) => x.external.push(u), overview: () => ({ sections: [] }), isCurrent: () => true, open() {}, page() {},
  };
  const st = f.init(setupTarget({ section: 'backup', item: 'backup', flow: f.id }));
  x.st = st; x.api = api; x.html = () => f.html(st, { pro: false, overview: { sections: [] } });
  x.press = (a, v) => f.press(a, el(v), st, api);
  x.type = async (id, v) => { x.fields[id] = v; f.input({ id, value: v }, st, api); await new Promise((r) => setTimeout(r, 0)); };
  if (mode) await x.press('bk-mode', mode);
  if (repo) await x.type(REPO_ID, repo);
  if (token) await x.type(TOKEN_ID, token);
  x.sent.length = 0;
  x.setups = () => x.sent.filter((s) => s.u === '/api/sync/setup').map((s) => s.b);
  return x;
}

section('§1 the form');
{
  const x = await open({}, { repo: null, token: null });
  ok((x.html().match(/type="password"/g) || []).length === 1 && (x.html().match(/id="su-bk-repo"/g) || []).length === 1 && /id="su-bk-go"[^>]*disabled/.test(x.html()), 'one repository, one token, and Connect waits');
  ok(!/Open the Backup page/.test(x.html()), 'no door to a second form');
  await x.type(REPO_ID, MINE);
  ok(/owner ana-demo/.test(words(x.html())) && /my-knowledge/.test(words(x.html())), 'the steps name the owner and the repository of the typed address', words(x.html()));
  await x.press('gh-create'); ok(/target_name=ana-demo/.test(x.external[0]) && /contents=write/.test(x.external[0]) && /expires_in=365/.test(x.external[0]) && !/my-knowledge/.test(x.external[0]), 'GitHub opens filled in, without the repository\'s name in the address', x.external);
  await x.type(TOKEN_ID, TOK);
  ok(x.sent.length === 1 && x.sent[0].u === '/api/github-access/look' && x.sent[0].b.repo === 'ana-demo/my-knowledge' && !/id="su-bk-go"[^>]*disabled/.test(x.html()), 'the paste is checked, and then Connect can be pressed', x.sent);
  const ro = await open({ '/api/github-access/look': SEE({ enough: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'my-knowledge', opens: true, push: false }] }) });
  ok(/It cannot write there/.test(words(ro.html())) && /id="su-bk-go"[^>]*disabled/.test(ro.html()), 'a token that can only read cannot connect');
  const off = await open({ '/api/github-access/look': new Error('x') });
  ok(/could not be reached.*Nothing was saved/.test(words(off.html())) && /id="su-bk-go"[^>]*disabled/.test(off.html()), 'not checked: not connected');
  const other = await open({}, { repo: 'https://git.example.test/ana/kb.git' });
  ok(!other.sent.length && /Checked when you save/.test(words(other.html())) && !/id="su-bk-go"[^>]*disabled/.test(other.html()), 'a repository that is not on GitHub: its token is sent to nobody before Connect');
  await x.type(REPO_ID, 'https://github.com/ana-demo/other'); ok(/id="su-bk-go"[^>]*disabled/.test(x.html()), 'another repository: what was checked no longer counts');
}

section('§2 nothing to decide');
{
  const x = await open();
  await x.press('bk-connect');
  ok(x.sent.map((s) => s.u).join() === '/api/sync/preflight,/api/sync/setup', 'the preflight first, then the connect', x.sent.map((s) => s.u));
  const b = x.setups()[0];
  ok(b.repoUrl === MINE && b.token === TOK && b.mode === 'push' && b.confirmOverwrite === false && !('leaveOut' in b), 'this computer\'s folder is sent; nothing is confirmed that was not asked', { ...b, token: '…' });
  ok(x.finished.length === 1 && /Connected/.test(x.finished[0].outcome.text) && x.changed.length === 1, 'said, and every page reads again');
  const p = await open({ '/api/sync/setup': { ...DONE, success: false, partial: true } }); await p.press('bk-connect');
  ok(/not everything could be backed up/.test(p.finished[0].outcome.text) && p.finished[0].outcome.kind === 'needs-you', 'connected but not all of it went up: never a plain success');
  const KEPT = '“a/raw/x.pdf” is on GitHub too, with other content: GitHub’s is in place, and this computer’s is kept beside it.';
  const kept = async (extra) => { const k = await open({ '/api/sync/setup': { ...DONE, settled: KEPT, ...extra } }); await k.press('bk-connect'); return k.finished[0].outcome.text; };
  ok(await kept({}) === 'Connected to your backup on GitHub. ' + KEPT && (await kept({ success: false, partial: true })).endsWith(KEPT) && (await kept({ sent: false })).endsWith(KEPT), '★ copies the connect kept are said, also when not everything went up');
}

section('§3 files that would be overwritten');
const OVER = { ...CLEAN, remoteHasMain: true, overwriteCount: 4, overwriteSample: ['a/wiki/x.md', 'a/wiki/<y>.md'] };
{
  const x = await open({ '/api/sync/preflight': OVER }, { mode: 'pull' });
  await x.press('bk-connect');
  const w = words(x.html());
  ok(!x.setups().length && /would overwrite 4 files/.test(w) && /a\/wiki\/x\.md/.test(w) && /…and 2 more/.test(w) && /can’t be brought back/.test(w) && /Merge keeps both, and sends this folder’s files to GitHub too\./.test(w), 'asked first: how many, which ones, that it cannot be undone, and that Merge sends', w);
  ok(/&lt;y&gt;/.test(x.html()) && !/<y>/.test(x.html()), 'a file name is escaped');
  ok((x.html().match(/btn-primary/g) || []).length === 1 && /btn-primary[^>]*id="su-bk-ok"[^>]*data-su-value="merge"|id="su-bk-ok"[^>]*data-su-value="merge"/.test(x.html()) && /btn-danger[^>]*id="su-bk-overwrite"/.test(x.html()), 'Keep both is the main button; overwriting is not');
  ok(x.focused === 'su-bk-decide-t' && x.fields[TOKEN_ID] === TOK && /id="su-bk-token"/.test(x.html()), 'the focus is on the question, and the token still in its field');
  await x.press('bk-cancel'); ok(!x.setups().length && !/would overwrite/.test(x.html()) && x.fields[TOKEN_ID] === TOK, 'Cancel: back to the form, nothing sent');
  await x.press('bk-overwrite'); ok(!x.setups().length, 'a press without its question confirms nothing');
  await x.press('bk-connect'); await x.press('bk-overwrite');
  ok(x.setups().length === 1 && x.setups()[0].mode === 'pull' && x.setups()[0].confirmOverwrite === true, 'Overwrite: the one press that confirms it');
  const m = await open({ '/api/sync/preflight': OVER }, { mode: 'pull' }); await m.press('bk-connect'); await m.press('bk-decided', 'merge');
  ok(m.setups()[0].mode === 'merge' && m.setups()[0].confirmOverwrite === false && m.finished.length === 1, 'Keep both: combined, nothing overwritten', m.setups().map((s) => s.mode));
}

section('§4 another copy of The Curator backs this folder up');
const FOREIGN = { ...CLEAN, foreignSyncRepo: { originUrl: 'https://***@github.com/ben-demo/x.git', repoUrl: 'https://github.com/ben-demo/x', folder: '~/Old/<b>/.knowledge-git', matchesRequestedRepo: false } };
{
  const x = await open({ '/api/sync/preflight': FOREIGN });
  await x.press('bk-connect');
  const w = words(x.html());
  ok(!x.setups().length && /Another copy of The Curator already backs up this folder/.test(w) && /https:\/\/github\.com\/ben-demo\/x/.test(w) && !/\*\*\*/.test(w) && !/<b>\//.test(x.html()), 'asked first: where it is and where it goes, by the clean address, escaped', w);
  ok(/Use that repository instead/.test(w) && /Set that connection aside…/.test(w) && /Cancel/.test(w), 'three ways on');
  await x.press('bk-aside'); ok(/Nothing is deleted/.test(words(x.html())) && /-set-aside-\d{4}-\d{2}-\d{2}/.test(x.html()) && !x.sent.some((s) => /aside/.test(s.u)), 'Set aside asks once more, with the new name');
  await x.press('bk-aside-keep'); ok(/Use that repository instead/.test(words(x.html())), 'Keep it: the question again');
  const busy = await open({ '/api/sync/preflight': FOREIGN, '/api/sync/set-aside-foreign': { error: 'The other connection is in use.', code: 'set-aside-busy' } });
  await busy.press('bk-connect'); await busy.press('bk-aside'); await busy.press('bk-aside-go');
  ok(/The other connection is in use\./.test(words(busy.html())) && /id="su-bk-aside-go"/.test(busy.html()), 'refused: said on the question');
  let n = 0;
  const g = await open({ '/api/sync/preflight': () => (n++ ? CLEAN : FOREIGN), '/api/sync/set-aside-foreign': { ok: true, from: '~/Old/.knowledge-git', to: '~/Old/.knowledge-git-set-aside-2026-12-16', undo: 'To undo, rename it back.' } });
  await g.press('bk-connect'); await g.press('bk-aside'); await g.press('bk-aside-go');
  ok(g.sent.find((s) => /aside/.test(s.u)).b.folder === '~/Old/<b>/.knowledge-git' && /is now ~\/Old\/\.knowledge-git-set-aside-2026-12-16\. Nothing was deleted\. To undo, rename it back\./.test(words(g.html())) && !g.setups().length, 'set aside: the folder that was named, where it is now and how to undo; nothing connected yet', words(g.html()).slice(-300));
  const again = await open({}, { token: null }); ok(/set-aside-2026-12-16/.test(again.html()), 'that line stays until this computer connects, also when Setup was closed meanwhile');
  await g.press('bk-connect'); ok(g.setups().length === 1 && !/set-aside-2026/.test((await open({}, { token: null })).html()), 'then Connect goes on, and the line has done its work');

  let k = 0;
  const u = await open({ '/api/sync/preflight': () => (k++ ? { ...FOREIGN, foreignSyncRepo: { ...FOREIGN.foreignSyncRepo, matchesRequestedRepo: true } } : FOREIGN) });
  await u.press('bk-connect'); await u.press('bk-use');
  ok(u.sent[1].b.repoUrl === 'https://github.com/ben-demo/x' && u.fields[REPO_ID] === 'https://github.com/ben-demo/x' && !u.setups().length && /You typed https:\/\/github\.com\/ana-demo\/my-knowledge/.test(words(u.html())), 'Use that repository: checked again, and what was typed is said', words(u.html()).slice(-400));
  await u.press('bk-cancel'); ok(u.st.repo === MINE && u.fields[REPO_ID] === MINE && u.st.decision === null, 'Cancel puts the typed address back');
  await new Promise((r) => setTimeout(r, 0));
  const back = u.sent.filter((s) => s.u === '/api/github-access/look').pop();
  ok(back && back.b.repo === 'ana-demo/my-knowledge' && back.b.token === TOK && !/id="su-bk-go"[^>]*disabled/.test(u.html()), 'and the token in its field is looked at again for it: Connect can be pressed, nothing retyped', u.sent.map((s) => s.u));
  ok(decisionOf({ ...FOREIGN, foreignSyncRepo: { ...FOREIGN.foreignSyncRepo, repoUrl: null, originUrl: null } }, 'push').repoUrl === null, 'an address that cannot be read is never offered');
}

section('§5 what would go up that is no domain');
{
  const REVIEW = { ...CLEAN, backup: { nestedRepos: [], credentialsLeftOut: { count: 1, files: ['a/.env'] }, nonDomain: [{ name: 'Inbox', isFolder: true, files: 3 }], backedUpFiles: 9 } };
  const x = await open({ '/api/sync/preflight': REVIEW });
  await x.press('bk-connect');
  ok(!x.setups().length && /Inbox \(3 files\)/.test(words(x.html())) && /look like secrets, so they stay/.test(words(x.html())), 'named before anything goes up');
  await x.press('bk-leave-out'); ok(x.setups()[0].leaveOut.join() === 'Inbox' && x.setups()[0].mode === 'push', 'left out by the press that says so', x.setups()[0].leaveOut);
  const y = await open({ '/api/sync/preflight': REVIEW }); await y.press('bk-connect'); await y.press('bk-decided', 'same'); ok(!('leaveOut' in y.setups()[0]), 'Connect takes it along');
  // Found in review (2026-12-16): the folder a person left out must not go up by the press that follows.
  let sent = 0;
  const both = await open({ '/api/sync/preflight': REVIEW, '/api/sync/setup': () => (sent++ ? DONE : { error: 'That repository has files already.', code: 'remote-not-empty', details: {} }) });
  await both.press('bk-connect'); await both.press('bk-leave-out'); await both.press('bk-decided', 'merge');
  ok(both.setups().length === 2 && both.setups()[1].mode === 'merge' && (both.setups()[1].leaveOut || []).join() === 'Inbox', 'GitHub has files already, then Keep both: what was left out stays left out', both.setups().map((x) => [x.mode, x.leaveOut]));
  const keep = await open({ '/api/sync/preflight': { ...REVIEW, remoteHasMain: true, overwriteCount: 2, overwriteSample: ['a.md'] } }, { mode: 'pull' });
  await keep.press('bk-connect'); await keep.press('bk-decided', 'merge');
  ok(!keep.setups().length && /Inbox \(3 files\)/.test(words(keep.html())), 'Keep both sends this folder too: the same question comes before it');
  await keep.press('bk-leave-out'); ok(keep.setups()[0].mode === 'merge' && keep.setups()[0].leaveOut.join() === 'Inbox' && keep.setups()[0].confirmOverwrite === false, 'and it goes on combining, without that folder', keep.setups().map((x) => x.mode));
  const pull = await open({ '/api/sync/preflight': REVIEW }, { mode: 'pull' }); await pull.press('bk-connect'); ok(pull.setups().length === 1, 'nothing goes up when the folder comes from GitHub: not asked');
}

section('§6 setup() refuses by itself');
{
  const x = await open({ '/api/sync/preflight': new Error('offline'), '/api/sync/setup': { error: 'It would overwrite.', code: 'pull-would-overwrite', details: { overwriteCount: 2, overwriteSample: ['a.md'] } } }, { mode: 'pull' });
  await x.press('bk-connect'); ok(/would overwrite 2 files/.test(words(x.html())) && !x.finished.length, 'a preflight that could not be made is no way around: the same question from the refusal');
  const f = await open({ '/api/sync/setup': { error: 'Another one.', code: 'foreign-sync-repo', details: { otherOriginUrl: 'o', otherRepoUrl: 'https://github.com/ben-demo/x', otherFolder: '~/x' } } });
  await f.press('bk-connect'); ok(/Use that repository instead/.test(words(f.html())), 'another copy, found only then: the same question');
  const m = await open({ '/api/sync/setup': { error: 'That repository has files already.', code: 'remote-not-empty', details: {} } });
  await m.press('bk-connect'); ok(/That repository has files already\./.test(words(m.html())) && /Merge — keep both/.test(words(m.html())) && /files you deleted here may come back/.test(words(m.html())), 'GitHub has files already: Keep both is offered here, with what it does');
  const e = await open({ '/api/sync/preflight': { ok: false, error: 'GitHub rejected this token.', code: 'sync-token-rejected', detail: 'remote: <b>Invalid</b> token' } });
  await e.press('bk-connect'); ok(!e.setups().length && /GitHub rejected this token\./.test(words(e.html())) && e.fields[TOKEN_ID] === TOK, 'a failed preflight: its sentence, nothing connected, the paste still there');
  let t = 0;
  const back = await open({ '/api/sync/setup': () => { if (t++) throw new Error('x'); return { error: 'That repository has files already.', code: 'remote-not-empty', details: {} }; } });
  await back.press('bk-connect'); await back.press('bk-decided', 'merge');
  ok(back.st.mode === 'push' && /could not be connected/.test(words(back.html())), 'a Keep both that fails leaves the direction the person chose', back.st.mode);
  ok(/Technical detail \(for support\): remote: &lt;b&gt;Invalid&lt;\/b&gt; token \(code: sync-token-rejected\)/.test(e.html()), 'with the support line under it, in Simple, as on the Backup page before', e.html().slice(-500));
  const none = await open({ '/api/sync/setup': new Error('x') }); await none.press('bk-connect'); ok(!none.finished.length && /could not be connected\. Nothing was changed\./.test(words(none.html())), 'no answer: not connected');
}

section('§7 the token');
{
  const x = await open({ '/api/sync/preflight': OVER }, { mode: 'pull' });
  await x.press('bk-connect');
  ok(!JSON.stringify(x.st, (k, v) => (k === 'timer' ? undefined : v)).includes(TOK.slice(0, 20)) && !x.html().includes(TOK.slice(0, 20)) && !/id="su-bk-token"[^>]*value=/.test(x.html()), 'not in the state, not in the page');
  await x.press('bk-decided', 'merge');
  ok(x.fields[TOKEN_ID] === '' && x.sent.every((s) => !s.u.includes(TOK.slice(0, 12))) && [...new Set(x.sent.map((s) => s.u))].every((u) => ['/api/github-access/look', '/api/sync/preflight', '/api/sync/setup'].includes(u)), 'gone once connected; sent in bodies to three routes of this app and nowhere else');
  const a = await open({ '/api/sync/preflight': OVER }, { f: addComputer });
  await a.press('bk-connect'); ok(/would overwrite 4 files/.test(words(a.html())) && a.sent[0].u === '/api/sync/preflight', 'Add this computer asks the same question in its own step');
  await a.press('bk-decided', 'merge'); ok(a.setups()[0].mode === 'merge', 'and sends what was decided');
}
console.log(`\n${failed ? '✗' : '✓'} test-setup-backup-connect: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

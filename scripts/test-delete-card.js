#!/usr/bin/env node
/**
 * test-delete-card.js — OFFLINE (v4.26.0). The one delete card: what it shows is what goes, nothing is lost, one press brings it back.
 *
 *   §P  the previews count what is on disk (handoffs, project, domain)
 *   §B  a press for something that changed since is refused, and nothing moved: before the press, and in the very moment of the move
 *   §X  the knowledge folder on another disk (EXDEV): a copy that broke off, and a save that lands while it is copied
 *   §R  Undo: byte-identical; a new one made meanwhile stays, and so does the old one in the Trash
 *   §H  the real routers over HTTP: no basis, an old basis, the right one, Undo
 *   §V  the card and the line, from the real builders
 *
 * Isolated: one temp folder for the knowledge folder and the app's data. NOT ENFORCED: a real second disk (the rename is made to fail).
 */
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync, readdirSync, readFileSync, existsSync, chmodSync, symlinkSync, readlinkSync, realpathSync, lstatSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

let passed = 0, failed = 0;
const ok = (label, cond, detail) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail) : '')); } };
const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), { got: a, expected: b });

const TMP = mkdtempSync(join(tmpdir(), 'curator-delcard-'));
const DOMAINS = join(TMP, 'domains'), USER = join(TMP, 'user');
mkdirSync(DOMAINS); mkdirSync(USER);
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: USER, CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_NO_OPEN: '1' });
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const files = await import('../src/brain/files.js');
const W = await import('../src/brain/working-state.js');
const T = await import('../src/brain/trash-items.js');
const tr = await import('../src/brain/trash.js');
const { getTrashDir } = await import('../src/brain/paths.js');
const C = await import('../src/public/next/shared/delete-card.js');
const { deleteAllPress } = await import('../src/public/next/views/ws-delete.js');

const at = (min) => new Date(Date.now() - min * 60000).toISOString();
/** A save as another computer left it: current.md and its history. */
function saves(domain, project, scope, machine, harness, headlines, age = 60) {
  const dir = join(DOMAINS, domain, 'state', project, scope, machine);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'current.md'), '# ' + headlines[headlines.length - 1] + '\n');
  writeFileSync(join(dir, 'journal.jsonl'), headlines.map((h, i) => JSON.stringify({ at: at(age + headlines.length - i), headline: h, harness, bytes: 10 })).join('\n') + '\n');
  return dir;
}
const tree = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => { const p = join(e.parentPath || e.path, e.name); return p.slice(dir.length) + '=' + readFileSync(p, 'utf8'); }).sort() : null);
const inTrash = (kind) => { try { return readdirSync(join(getTrashDir(), kind)); } catch { return []; } };
const emptyTrash = () => rmSync(getTrashDir(), { recursive: true, force: true });

try {
  await files.createDomain('garden', 'Balcony garden', '', 'generic');
  writeFileSync(join(DOMAINS, 'garden', 'wiki', 'concepts', 'basil.md'), '# Basil\n');
  writeFileSync(join(DOMAINS, 'garden', 'raw', 'seeds.pdf'), 'x');
  await W.saveProjectBrief('garden', { project: 'flat', brief: '# Flat\n\nFind a flat.', create: true }).catch(() => null);
  const flat = join(DOMAINS, 'garden', 'state', 'flat');
  mkdirSync(flat, { recursive: true });
  if (!existsSync(join(flat, 'project.md'))) writeFileSync(join(flat, 'project.md'), '# Flat\n\nFind a flat.\n');
  const A = 'claude-code', M1 = 'studio-mac-aa11bb', M2 = 'laptop-cc22dd';
  saves('garden', 'flat', A, M1, 'claude-code', ['One', 'Two', 'Flat by the lake']);
  saves('garden', 'flat', A, M2, 'claude-code', ['Old laptop note'], 600);
  saves('garden', 'flat', 'codex', M1, 'codex', ['Three flats compared'], 900);
  const scopeDir = join(flat, A);

  console.log('\n§P what the preview says');
  let p = await W.previewWorkStreamDelete('garden', 'flat', A);
  ok('it can be read', p.ok === true, p);
  eq('every save of the agent is counted, from both computers', p.machines.reduce((n, m) => n + m.saves, 0), 4);
  eq('the handoff that is last afterwards', [p.next && p.next.scope, p.next && p.next.again], ['codex', true]);
  const q = await W.previewWorkStreamDelete('garden', 'flat', 'codex');
  eq('deleting an older one: the last one stays the last', [q.next && q.next.scope, q.next && q.next.again], [A, false]);
  {
    // The rule of get_project_context: a save from the phone (here a report on a task) is never the last work.
    const PH = 'cloud-a1b2c3-web', ph = saves('garden', 'flat', 'claude', PH, 'claude', ['T-001 is done'], 5);
    writeFileSync(join(ph, 'journal.jsonl'), JSON.stringify({ at: at(5), headline: 'T-001 is done', harness: 'claude', bytes: 10, tasks: [{ id: 'T-001', state: 'done' }] }) + '\n');
    const said = async (s) => { const n = (await W.previewWorkStreamDelete('garden', 'flat', s)).next; return n && [n.scope, n.again]; };
    eq('newest of all a save from the phone: the older work is last again', await said(A), ['codex', true]);
    eq('the older work goes: the last work stays', await said('codex'), [A, false]);
    eq('the phone’s save goes: the last work was the last all along', await said('claude'), [A, false]);
    rmSync(join(flat, 'codex'), { recursive: true }); eq('only the phone’s save would be left: no row', await said(A), null);
    saves('garden', 'flat', 'codex', M1, 'codex', ['Three flats compared'], 900); rmSync(join(flat, 'claude'), { recursive: true });
  }
  const pp = await W.previewProjectDelete('garden', 'flat');
  eq('a project: brief, handoffs, open tasks', [pp.ok, pp.hasBrief, pp.handoffs, pp.openTasks], [true, true, 5, 0]);
  eq('the domain’s own project has no card', (await W.previewProjectDelete('garden', 'garden')).reason, 'default-project');

  console.log('\n§B what was not shown is not deleted');
  appendFileSync(join(scopeDir, M1, 'journal.jsonl'), JSON.stringify({ at: at(1), headline: 'Saved meanwhile', harness: 'claude-code' }) + '\n');
  let r = await W.deleteWorkStream('garden', 'flat', A, { confirm: A, basis: p.basis });
  eq('handoffs: a save meanwhile refuses', [r.ok, r.reason, existsSync(scopeDir), inTrash('scopes').length], [false, 'changed', true, 0]);
  r = await W.deleteProject('garden', 'flat', { confirm: 'flat', basis: pp.basis });
  eq('a project: the same', [r.ok, r.reason, existsSync(flat), inTrash('projects').length], [false, 'changed', true, 0]);
  const db = await tr.folderBasis(join(DOMAINS, 'garden'));
  writeFileSync(join(DOMAINS, 'garden', 'wiki', 'concepts', 'thyme.md'), '# Thyme\n');
  let err = null; try { await files.deleteDomain('garden', { confirm: 'garden', basis: db }); } catch (e) { err = e; }
  eq('a domain: the same', [err && err.code, existsSync(join(DOMAINS, 'garden')), inTrash('domains').length], ['CHANGED', true, 0]);
  writeFileSync(join(DOMAINS, 'garden', '.write-lock-old'), 'x');
  const basis = await tr.folderBasis(join(DOMAINS, 'garden'));
  writeFileSync(join(DOMAINS, 'garden', '.DS_Store'), 'y');
  eq('a hidden file is no change', await tr.folderBasis(join(DOMAINS, 'garden')), basis);

  // The save lands between the look and the move: the move is held back for it.
  const now = tree(scopeDir);
  const late = async (a, b) => { if (a === scopeDir) writeFileSync(join(scopeDir, M1, 'current.md'), '# In that very moment\n'); return rename(a, b); };
  err = null;
  try { await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { expect: await tr.folderBasis(scopeDir), rename: late }); } catch (e) { err = e; }
  eq('a save in the moment of the move: refused, everything back in its place', [err && err.code, existsSync(scopeDir), readFileSync(join(scopeDir, M1, 'current.md'), 'utf8'), inTrash('scopes').length], ['CHANGED', true, '# In that very moment\n', 0]);
  eq('nothing else changed', tree(scopeDir).length, now.length);
  // The same, and an agent saves again into the free place before it can go back: neither is lost.
  const twice = async (a, b) => { writeFileSync(join(scopeDir, M1, 'current.md'), '# Moved away\n'); await rename(a, b); mkdirSync(join(scopeDir, M1), { recursive: true }); writeFileSync(join(scopeDir, M1, 'current.md'), '# New after it\n'); };
  const kept = await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { expect: await tr.folderBasis(scopeDir), rename: twice });
  eq('two saves in that moment: one here, one in the Trash', [readFileSync(join(scopeDir, M1, 'current.md'), 'utf8'), readFileSync(join(kept, M1, 'current.md'), 'utf8')], ['# New after it\n', '# Moved away\n']);
  rmSync(scopeDir, { recursive: true }); await rename(kept, scopeDir); emptyTrash();

  console.log('\n§X another disk');
  const other = (fn) => async (a, b) => { if (a === scopeDir) { if (fn) fn(); throw Object.assign(new Error('x'), { code: 'EXDEV' }); } return rename(a, b); };
  let whole = tree(scopeDir);
  let to = await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { rename: other() });
  eq('copied whole, and only then taken away', [tree(to), existsSync(scopeDir)], [whole, false]);
  ok('it knows where it belongs', existsSync(tr.originRecordPath(to)));
  eq('and comes back', [(await T.restoreFromTrash('scopes', inTrash('scopes').find((x) => !x.endsWith('.json')))).ok, tree(scopeDir)], [true, whole]);
  let stale = null; try { await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { expect: 'f'.repeat(32), rename: other() }); } catch (e) { stale = e; }
  eq('there too: what was not shown stays, and nothing is copied', [stale && stale.code, tree(scopeDir), inTrash('scopes')], ['CHANGED', whole, []]);
  // A save between the look and the copy: nobody was shown it, so nothing goes (reading 232, finding 2).
  const shown = await tr.folderBasis(scopeDir);
  const unseen = other(() => writeFileSync(join(scopeDir, M1, 'current.md'), '# NEVER SHOWN\n'));
  stale = null; try { await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { expect: shown, rename: unseen }); } catch (e) { stale = e; }
  eq('a save nobody was shown stops the delete there too', [stale && stale.code, readFileSync(join(scopeDir, M1, 'current.md'), 'utf8'), inTrash('scopes')], ['CHANGED', '# NEVER SHOWN\n', []]);
  // A file that cannot be taken away: the copy is whole in the Trash and keeps its record (finding 3).
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    whole = tree(scopeDir);
    chmodSync(join(scopeDir, M2), 0o555);
    let half = null; try { await tr.moveToTrash(scopeDir, 'scopes', 'garden--flat--' + A, { domain: 'garden', project: 'flat', scope: A }, { rename: other() }); } catch (e) { half = e; }
    chmodSync(join(scopeDir, M2), 0o755);
    const id = inTrash('scopes').find((x) => !x.endsWith('.json'));
    eq('a removal that fails half way: said, whole in the Trash, with its record', [half && half.code, tree(join(getTrashDir(), 'scopes', id)), existsSync(tr.originRecordPath(join(getTrashDir(), 'scopes', id)))], ['LEFT_BEHIND', whole, true]);
    rmSync(scopeDir, { recursive: true }); await rename(join(getTrashDir(), 'scopes', id), scopeDir); chmodSync(join(scopeDir, M2), 0o755); emptyTrash();
  }
  // A folder that is a link: its real files are never taken away through it (finding 4).
  if (process.platform !== 'win32') {
    const real = join(TMP, 'real'); mkdirSync(real); writeFileSync(join(real, 'a.md'), 'A');
    const link = join(TMP, 'link'); symlinkSync(real, link);
    const exdev = async (a, b) => { if (a === link || a === real) throw Object.assign(new Error('x'), { code: 'EXDEV' }); return rename(a, b); };
    let no = null; try { await tr.moveToTrash(link, 'scopes', 'x--y--z', null, { rename: exdev }); } catch (e) { no = e; }
    eq('a linked folder is refused, its real files stay', [!!no, lstatSync(link).isSymbolicLink(), existsSync(join(real, 'a.md')), inTrash('scopes')], [true, true, true, []]);
    symlinkSync('a.md', join(real, 'b.md'));
    eq('a link inside a folder is copied as it is', readlinkSync(join(await tr.moveToTrash(real, 'scopes', 'x--y--z', null, { rename: exdev }), 'b.md')), 'a.md');
    emptyTrash();
  }
  const src = readFileSync(new URL('../src/brain/trash.js', import.meta.url), 'utf8');
  ok('a copy in the making has a dot name: never an entry in the Trash', /`\.\$\{path\.basename\(dest\)\}\.partial`/.test(src));
  mkdirSync(join(getTrashDir(), 'scopes', '.garden--flat--x--2026-12-28T10-00-00Z.partial'), { recursive: true });
  eq('one a crash left is not listed', (await T.listTrash()).entries.length, 0);
  // A save that lands while the rest is being taken away stays: only what was copied goes.
  const listed = await tr.listTree(scopeDir);
  ok('the list names every file', listed.filter((e) => e.kind === 'f').length === 4, listed);
  await tr.__removeListed(scopeDir, listed.map((e) => (e.rel === M2 + '/current.md' ? { ...e, size: e.size + 1 } : e)));
  eq('a file that is not the copied one is left where it is', tree(scopeDir).map((x) => x.split('=')[0]), ['/' + M2 + '/current.md']);
  rmSync(scopeDir, { recursive: true, force: true }); emptyTrash();
  saves('garden', 'flat', A, M1, 'claude-code', ['One', 'Two', 'Flat by the lake']); saves('garden', 'flat', A, M2, 'claude-code', ['Old laptop note'], 600);

  console.log('\n§L saves only the fast lane has');
  {
    const { getStateCacheDir } = await import('../src/brain/paths.js');
    const L = await import('../src/brain/lane-read.js');
    const M3 = 'attic-mac-ee33ff', pairs = {};
    const arrive = (scope, m, heads) => {   // another computer's save as the lane leaves it in its cache
      const rel = `garden/state/flat/${scope}/${m}`, dir = join(getStateCacheDir(), m, rel), last = at(1);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'current.md'), '# ' + heads[heads.length - 1] + '\n');
      const local = join(DOMAINS, rel, 'journal.jsonl');
      const text = (existsSync(local) ? readFileSync(local, 'utf8') : '') + heads.map((h) => JSON.stringify({ at: last, headline: h, harness: 'claude-code' }) + '\n').join('');
      writeFileSync(join(dir, 'journal.jsonl'), text);
      pairs[rel] = { machine: m, files: ['current.md', 'journal.jsonl'], journalSize: text.length, journalSha: String(text.length), lastAt: last };
      writeFileSync(join(getStateCacheDir(), '.index.json'), JSON.stringify({ v: L.LANE_INDEX_VERSION, domainsReal: realpathSync(DOMAINS), own: null, machines: Object.fromEntries(Object.values(pairs).map((x) => [x.machine, { sentAt: last }])), pairs, deletions: [] }));
      L.__resetLaneViewForTest();
    };
    const n = async () => { const x = await W.previewWorkStreamDelete('garden', 'flat', A); return [x.machines.reduce((t, m) => t + m.saves, 0), x.machines.reduce((t, m) => t + (m.ahead || 0), 0), x.total]; };
    eq('without the lane: as before', await n(), [4, 0, 2]);
    arrive(A, M2, ['Newer from the laptop']);
    eq('a newer save of a computer that is here is counted', await n(), [5, 1, 2]);
    arrive(A, M3, ['Only on the attic Mac', 'And again']);
    eq('and a computer only the lane knows', await n(), [7, 3, 3]);
    const w = await W.previewWorkStreamDelete('garden', 'flat', A), pj = await W.previewProjectDelete('garden', 'flat');
    eq('the project counts them too', [pj.handoffs, pj.ahead], [8, 3]);
    ok('the card names what does not go to the Trash', C.handoffsCard(w).title.includes('7 saves') && C.handoffsCard(w).notes[0].startsWith('3 of them came ahead of a backup') && C.projectCard(pj).notes[0].startsWith('3 handoffs came ahead'), [C.handoffsCard(w), C.projectCard(pj).notes]);
    arrive(A, M3, ['One', 'Two', 'Arrived while the card was open']);
    const no = await W.deleteWorkStream('garden', 'flat', A, { confirm: A, basis: w.basis }), no2 = await W.deleteProject('garden', 'flat', { confirm: 'flat', basis: pj.basis });
    eq('one that arrives while the card is open refuses both', [no.reason, no2.reason, existsSync(scopeDir)], ['changed', 'changed', true]);
    const yes = await W.deleteWorkStream('garden', 'flat', A, { confirm: A, basis: (await W.previewWorkStreamDelete('garden', 'flat', A)).basis });
    ok('what was shown is deleted', yes.ok === true && !existsSync(scopeDir), yes);
    eq('and the lane’s are hidden', (await W.listWorkingScopes('garden', { project: 'flat' })).scopes.map((x) => x.scope), ['codex']);
    await T.restoreFromTrash('scopes', inTrash('scopes').find((x) => !x.endsWith('.json')));
    L.__resetLaneViewForTest();
    eq('Undo shows all of them again', await n(), [8, 4, 3]);
    rmSync(getStateCacheDir(), { recursive: true, force: true }); L.__resetLaneViewForTest(); emptyTrash();
  }

  console.log('\n§H the routes, §R Undo');
  const express = (await import('express')).default;
  const app = express(); app.use(express.json());
  app.use('/api/memory', (await import('../src/routes/memory.js')).default);
  app.use('/api/domains', (await import('../src/routes/domains.js')).default);
  app.use('/api/chat', (await import('../src/routes/chat.js')).default);
  app.use('/api/trash', (await import('../src/routes/trash.js')).default);
  const server = app.listen(0, '127.0.0.1'); await new Promise((res) => server.once('listening', res));
  const call = async (method, url, body) => { const x = await fetch('http://127.0.0.1:' + server.address().port + url, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: x.status, body: await x.json() }; };
  try {
    const cases = [
      ['handoffs', '/api/memory/garden/flat/scopes/' + A, A, scopeDir],
      ['a project', '/api/memory/garden/projects/flat', 'flat', flat],
      ['a domain', '/api/domains/garden', 'garden', join(DOMAINS, 'garden')],
    ];
    for (const [what, url, name, dir] of cases) {
      let x = await call('DELETE', url, { confirm: name });
      eq(what + ': without having been shown → 400', [x.status, x.body.reason, existsSync(dir)], [400, 'preview_required', true]);
      const pv = (await call('GET', url + '/delete-preview')).body;
      ok(what + ': the preview has a basis and says whether other computers follow', typeof pv.basis === 'string' && pv.othersFollow === false, pv);
      if (what === 'a project') eq('a project: preview sends backupOn', pv.backupOn, false);
      x = await call('DELETE', url, { confirm: name, basis: 'f'.repeat(32) });
      eq(what + ': an old basis → 409, nothing moved', [x.status, x.body.reason, existsSync(dir)], [409, 'changed', true]);
      const had = tree(dir);
      x = await call('DELETE', url, { confirm: name, basis: pv.basis });
      ok(what + ': the right one → in the Trash', x.status === 200 && !existsSync(dir) && x.body.trash && x.body.trash.id, x);
      const undo = '/api/trash/' + x.body.trash.kind + '/' + encodeURIComponent(x.body.trash.id) + '/restore';
      if (what === 'handoffs') saves('garden', 'flat', A, M1, 'claude-code', ['Made anew']);
      else { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, what === 'a domain' ? 'CLAUDE.md' : 'project.md'), 'Made anew'); }
      const anew = tree(dir);
      const no = await call('POST', undo, {});
      eq(what + ': made anew meanwhile → Undo leaves both', [no.status, no.body.reason, tree(dir), inTrash(x.body.trash.kind).includes(x.body.trash.id)], [409, 'exists', anew, true]);
      rmSync(dir, { recursive: true });
      const yes = await call('POST', undo, {});
      eq(what + ': Undo brings back every byte', [yes.status, tree(dir)], [200, had]);
    }
    await W.previewWorkStreamDelete('garden', 'flat', '../flat').then((x) => eq('a path is no name', x.ok, false));
    const dp = (await call('GET', '/api/domains/garden/delete-preview')).body;
    eq('a domain: pages, originals, projects by name', [dp.pageCount, dp.rawSources, dp.projectNames.includes('flat')], [2, 1, true]);

    // Conversations: preview, missing basis 400, changed 409, busy 409, move + restore byte-identical, exists 409.
    const { holdConversation } = await import('../src/brain/chat.js');
    const cid = '11111111-1111-4111-8111-111111111111';
    const cfile = join(DOMAINS, 'garden', 'conversations', cid + '.json');
    mkdirSync(join(DOMAINS, 'garden', 'conversations'), { recursive: true });
    const cobj = { id: cid, domain: 'garden', title: 'Balcony herbs in winter', createdAt: at(120), updatedAt: at(10),
      messages: [{ role: 'user', content: 'Will basil survive?' }, { role: 'assistant', content: 'Bring it indoors.' }] };
    writeFileSync(cfile, JSON.stringify(cobj, null, 2));
    eq('conversation: non-UUID preview → 400', (await call('GET', '/api/chat/garden/not-a-uuid/delete-preview')).status, 400);
    eq('conversation: missing preview → 404', (await call('GET', '/api/chat/garden/22222222-2222-4222-8222-222222222222/delete-preview')).status, 404);
    let cpv = await call('GET', '/api/chat/garden/' + cid + '/delete-preview');
    eq('conversation: preview counts messages, title, basis, othersFollow',
      [cpv.status, cpv.body.title, cpv.body.messages, typeof cpv.body.basis, cpv.body.othersFollow],
      [200, 'Balcony herbs in winter', 2, 'string', false]);
    let cx = await call('DELETE', '/api/chat/garden/' + cid, {});
    eq('conversation: missing basis → 400 basis_required', [cx.status, cx.body.reason, existsSync(cfile)], [400, 'basis_required', true]);
    cobj.messages.push({ role: 'user', content: 'What about thyme?' });
    writeFileSync(cfile, JSON.stringify(cobj, null, 2));
    cx = await call('DELETE', '/api/chat/garden/' + cid, { basis: cpv.body.basis });
    eq('conversation: message added meanwhile → 409 changed, nothing moved', [cx.status, cx.body.reason, existsSync(cfile), inTrash('conversations').length], [409, 'changed', true, 0]);
    cpv = await call('GET', '/api/chat/garden/' + cid + '/delete-preview');
    const releaseHold = holdConversation('garden', cid);
    cx = await call('DELETE', '/api/chat/garden/' + cid, { basis: cpv.body.basis });
    releaseHold();
    eq('conversation: held (answering/compiling) → 409 busy', [cx.status, cx.body.reason, cx.body.conflict, existsSync(cfile)], [409, 'busy', 'write_in_progress', true]);
    const cBytes = readFileSync(cfile, 'utf8');
    cx = await call('DELETE', '/api/chat/garden/' + cid, { basis: cpv.body.basis });
    ok('conversation: right basis → 200 in the Trash', cx.status === 200 && cx.body.ok === true && cx.body.success === true && !existsSync(cfile) && cx.body.trash && cx.body.trash.kind === 'conversations', cx);
    const cUndo = '/api/trash/conversations/' + encodeURIComponent(cx.body.trash.id) + '/restore';
    writeFileSync(cfile, JSON.stringify({ id: cid, title: 'Newer copy', messages: [] }));
    const cAnew = readFileSync(cfile, 'utf8');
    const cClash = await call('POST', cUndo, {});
    eq('conversation: id exists again → 409 exists, no suggestedName, both untouched',
      [cClash.status, cClash.body.reason, cClash.body.suggestedName, readFileSync(cfile, 'utf8'), inTrash('conversations').includes(cx.body.trash.id)],
      [409, 'exists', null, cAnew, true]);
    rmSync(cfile);
    const cBack = await call('POST', cUndo, {});
    eq('conversation: Undo brings back every byte', [cBack.status, readFileSync(cfile, 'utf8')], [200, cBytes]);

    // A real send holds its conversation from before the file is read until it is done (an empty brain: no model is asked).
    const { sendMessage, isConversationHeld } = await import('../src/brain/chat.js');
    mkdirSync(join(DOMAINS, 'empty-brain', 'wiki'), { recursive: true });
    writeFileSync(join(DOMAINS, 'empty-brain', 'CLAUDE.md'), '# Domain: Empty\n');
    const turn = sendMessage('empty-brain', cid, 'Anything?');
    const whileRunning = isConversationHeld('empty-brain', cid);
    await turn;
    eq('a send holds its conversation while it runs, and lets go', [whileRunning, isConversationHeld('empty-brain', cid)], [true, false]);

    // An answer that starts while a delete is on its way waits for it: else it reads the conversation and writes it back.
    {
      const { withConversationLock } = await import('../src/brain/chat.js');
      let seen = null, letGo;
      const deleting = withConversationLock('empty-brain', cid, () => new Promise((r) => { letGo = r; }));
      const late = sendMessage('empty-brain', cid, 'Anything?').then(() => { seen = 'answered'; });
      await new Promise((r) => setTimeout(r, 150));
      eq('an answer waits for a delete that has begun', seen, null);
      letGo(); await deleting; await late;
      eq('... and then goes on', [seen, isConversationHeld('empty-brain', cid)], ['answered', false]);
    }

    console.log('\n§V the card');
    const card = C.handoffsCard((await call('GET', '/api/memory/garden/flat/scopes/' + A + '/delete-preview')).body);
    ok('the question has the agent and the number', /^Delete Claude.*’s 4 saves\?$/.test(card.title), card.title);
    ok('goes to the Trash, and the other is last again', card.rows.length === 2 && card.rows[0].goes && card.rows[1].label === 'Last again', card);
    const html = C.deleteCardHtml(card, {});
    ok('no field to type in, no path', !/type="text"|\/state\/|\.curator-trash|<code/.test(html));
    ok('one red Delete, and Keep it', (html.match(/btn-danger-solid/g) || []).length === 1 && html.includes('Keep it'));
    ok('no word about other computers while Backup is off', !html.includes(C.OTHERS_FOLLOW));
    ok('with Backup on it is said', C.deleteCardHtml({ ...card, others: true }).includes(C.OTHERS_FOLLOW));
    eq('one save is “this handoff”', C.handoffsCard({ scope: 's', machines: [{ saves: 1, harnessLabel: 'Codex', headline: 'H' }], total: 1 }).title, 'Delete this handoff?');
    const brain = C.brainCard(dp);
    ok('originals only here: said, with the number', brain.notes.some((n) => n.startsWith('Its original file is only on this computer')));
    eq('no originals: not said', C.brainCard({ ...dp, rawSources: 0 }).notes, []);
    ok('open tasks are said', C.projectCard({ project: 'x', openTasks: 2 }).notes[0].startsWith('2 tasks are still open'));
    {
      console.log('\n§W a plan, an idea and Finder’s own files (the walk of 28 December)');
      await W.createProject('garden', 'shed');
      await W.saveWorkingState('garden', { project: 'shed', scope: 'claude-code', harness: 'claude-code', headline: 'plans', nowState: 'x' });
      const on = await W.setOrchestration('garden', 'shed', { on: true, orchestrator: `claude-code/${W.machineId()}`, expect: 0 });
      const plan = await W.saveSpec('garden', 'shed', { scope: 'claude-code', harness: 'claude-code', baseVersion: 0, text: '# Spec: shed\n\n## Goal\n\ng\n\n## Tasks\n\n- [ ] T-001 Roof | status: todo\n- [ ] T-002 Door | status: blocked\n- [ ] T-003 Floor | status: merged\n' });
      ok('(a plan stands)', on.ok && plan.ok, { on, plan });
      const PHONE = 'cloud-a1b2c3-web', idea = join(DOMAINS, 'garden', 'state', 'shed', 'claude-idea-0a1b2c3d', PHONE);
      mkdirSync(idea, { recursive: true }); writeFileSync(join(idea, 'current.md'), '# x\n');
      writeFileSync(join(idea, 'journal.jsonl'), [1, 2, 3].map((i) => JSON.stringify({ at: at(9 - i), headline: 'A thought', harness: 'claude', bytes: 3 })).join('\n') + '\n');
      const pr = await W.previewProjectDelete('garden', 'shed');
      eq('the card counts the open tasks, and an idea as an idea', [pr.openTasks, pr.handoffs, pr.ideas], [2, 1, 1]);
      const said = C.projectCard(pr);
      eq('and says both', [said.notes[0], said.rows[0].line.includes('1 idea from your phone')], ['2 tasks are still open in it.', true]);

      const litter = (dir) => { mkdirSync(join(dir, 'sub'), { recursive: true }); for (const f of ['.DS_Store', 'Thumbs.db', join('sub', 'desktop.ini')]) writeFileSync(join(dir, f), 'x'); };
      const cases = [['handoffs', 'scopes', join(DOMAINS, 'garden', 'state', 'shed', 'claude-code'), () => W.deleteWorkStream('garden', 'shed', 'claude-code', { confirm: 'claude-code' })],
        ['a project', 'projects', join(DOMAINS, 'garden', 'state', 'shed'), () => W.deleteProject('garden', 'shed', { confirm: 'shed' })],
        ['a brain', 'domains', join(DOMAINS, 'garden'), () => files.deleteDomain('garden', { confirm: 'garden' })]];
      for (const [what, kind, dir, del] of cases) {
        emptyTrash(); const had = tree(dir); await del();
        const id = inTrash(kind).find((x) => !x.endsWith('.json'));
        litter(dir); writeFileSync(join(dir, 'sub', 'mine.txt'), 'x');
        eq(what + ': a file of somebody’s still stops Undo, and nothing is taken away', [(await T.restoreFromTrash(kind, id)).reason, existsSync(join(dir, '.DS_Store'))], ['exists', true]);
        rmSync(join(dir, 'sub', 'mine.txt'));
        eq(what + ': the list offers its own name again', (await T.listTrash()).entries.find((e) => e.id === id).status, 'ready');
        const back = await T.restoreFromTrash(kind, id);
        eq(what + ': only what Finder and Explorer leave: Undo works, every file back', [back.ok, tree(dir)], [true, had]);
      }
    }
    ok('names are text, never markup', !C.deleteCardHtml(C.projectCard({ project: '<img src=x>' })).includes('<img'));
    ok('a refusal has no Delete', !/dc-go/.test(C.deleteCardHtml(card, { refusalHtml: '<p>Leave it first</p>' })));
    ok('an unread preview has no Delete', !/dc-go/.test(C.deleteCardHtml(null, {})) && !/dc-go/.test(C.deleteCardHtml(null, { error: 'x' })));
    ok('something to agree to: Delete waits', /id="dc-go"[^>]*disabled|disabled[^>]*id="dc-go"/.test(C.deleteCardHtml(card, { ack: 'Delete it anyway' })));
    ok('Undo refused: both are named', /Nothing is overwritten/.test(C.undoRefusedWords('flat', false, 'exists').line));
    ok('the press under an older handoff still says all', deleteAllPress('codex').label.includes('Delete all handoffs'));
    const cc = C.conversationCard({ title: 'Balcony herbs', messages: 4, lastAt: at(10), domain: 'garden', othersFollow: true });
    eq('conversation card: title, going + staying rows, domain, others',
      [cc.title, cc.rows.length, cc.rows[0].goes, cc.rows[0].name, cc.rows[0].line.endsWith(' · in garden'), cc.rows[1].name, cc.rows[1].label, cc.others, cc.notes.length],
      ['Delete this conversation?', 2, true, 'Balcony herbs', true, 'Your pages', 'Stay', true, 0]);
    const ccs = C.conversationsCard([
      { title: 'One', domain: 'garden', othersFollow: false }, { title: 'Two', domain: 'garden', othersFollow: true },
      { title: 'Three', domain: 'garden', othersFollow: false }, { title: 'Four', domain: 'garden', othersFollow: false },
    ]);
    eq('conversations card: count, domain, first three + and N more, others',
      [ccs.title, ccs.rows[0].name, ccs.rows[0].line, ccs.rows[1].name, ccs.others],
      ['Delete 4 conversations?', '4 conversations in garden', 'One · Two · Three · and 1 more', 'Your pages', true]);
    eq('conversations card: two domains in first row name',
      C.conversationsCard([
        { title: 'One', domain: 'garden' }, { title: 'Two', domain: 'work' }, { title: 'Three', domain: 'garden' },
      ]).rows[0].name,
      '3 conversations in garden and work');

    // A: handoffsCard computers, cap of 4 + "and N more", shared install ids, unlisted folders, history + connected.
    ok('handoffs multi-computer: row omits from N computers and last age', !/from \d+ computers|last /.test(card.rows[0].line), card.rows[0].line);
    ok('handoffs multi-computer: computer lines and history+connected line',
      card.quiet.length === 3 && card.quiet[0].startsWith('studio-mac · ') && !card.quiet[0].includes('Flat by the lake')
        && card.quiet[1].startsWith('laptop · “Old laptop note” · ')
        && card.quiet[2] === 'The Save history goes too. The agent stays connected to The Curator.',
      card.quiet);
    {
      const nowMs = Date.now();
      const oneHere = C.handoffsCard({ scope: 's', total: 1, machines: [{ machine: 'studio-mac-aa11bb', isThisMachine: true, saves: 2, harnessLabel: 'Claude Code', headline: 'Here', writtenAt: at(5) }] }, nowMs);
      ok('handoffs single copy on this computer: no computer line, keeps age in row',
        oneHere.quiet.length === 1 && oneHere.quiet[0] === 'The Save history goes too. The agent stays connected to The Curator.' && oneHere.rows[0].line.includes('last '),
        oneHere);
      const oneOther = C.handoffsCard({ scope: 's', total: 1, machines: [{ machine: 'laptop-cc22dd', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: 'Away', writtenAt: at(5) }] }, nowMs);
      ok('handoffs single copy on another computer: shows computer line, no age in row',
        oneOther.quiet.length === 2 && oneOther.quiet[0].startsWith('laptop · ') && !oneOther.rows[0].line.includes('·'),
        oneOther);
      const longH = 'A'.repeat(80);
      const six = C.handoffsCard({
        scope: 's', total: 6, unlistedMachines: 2,
        machines: [
          { machine: 'studio-mac-aa11bb', isThisMachine: true, saves: 2, harnessLabel: 'Claude Code', headline: 'Newest', hasCurrent: true, writtenAt: at(5) },
          { machine: 'laptop-9a8b7c', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: longH, hasCurrent: true, writtenAt: at(20) },
          { machine: 'mac-9a8b7c', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: '', hasCurrent: false, lastWriteAt: at(40) },
          { machine: 'mini-445566', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: '', hasCurrent: true, writtenAt: at(60) },
          { machine: 'fifth-778899', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: 'Hidden', hasCurrent: true, writtenAt: at(80) },
          { machine: 'sixth-001122', isThisMachine: false, saves: 1, harnessLabel: 'Codex', headline: 'Hidden 2', hasCurrent: true, writtenAt: at(90) },
        ],
      }, nowMs);
      eq('sharedInstallIds finds the renamed computer', C.sharedInstallIds([
        { machine: 'studio-mac-aa11bb' }, { machine: 'laptop-9a8b7c' }, { machine: 'mac-9a8b7c' },
      ]), [{ id: '9a8b7c', machines: ['laptop-9a8b7c', 'mac-9a8b7c'] }]);
      ok('handoffs >4 computers: 4 lines, clipped headline, history-only, and 2 more, unlisted, plural agents',
        six.quiet[0].startsWith('this computer · ')
          && six.quiet[1].includes('“' + 'A'.repeat(59) + '…”')
          && six.quiet[2].includes('no handoff, history only')
          && /^mini · /.test(six.quiet[3]) && !six.quiet[3].includes('history only')
          && six.quiet[4] === 'and 2 more'
          && six.quiet[5] === '2 folders cannot be listed by name and go too.'
          && six.quiet[6] === 'The Save history goes too. The agents stay connected to The Curator.',
        six.quiet);
      eq('handoffs 1 unlisted folder is singular',
        C.handoffsCard({ scope: 's', total: 1, unlistedMachines: 1, machines: [{ machine: 'studio-mac-aa11bb', isThisMachine: true, saves: 1, harnessLabel: 'Codex', headline: 'H' }] }, nowMs).quiet[0],
        '1 folder cannot be listed by name and goes too.');
      ok('handoffs shared install id is an amber warning',
        six.notes.includes('laptop-9a8b7c and mac-9a8b7c share one install id: probably one computer under two names.')
          && C.deleteCardHtml(six).includes('class="dc-warn"'),
        six.notes);
    }

    // B & C: projectCard folder sentence, Backup cases (on+others, on+alone, off), Trash line, after-line order.
    {
      const pBoth = C.projectCard({ project: 'flat', hasFolder: true, backupOn: true, othersFollow: true });
      eq('projectCard with folder: names CLAUDE.md / AGENTS.md and .curator-project',
        pBoth.rows[1].line,
        'Nothing in them changes: the section in CLAUDE.md / AGENTS.md and .curator-project stay');
      eq('projectCard without folder: short line',
        C.projectCard({ project: 'flat', hasFolder: false }).rows[1].line,
        'Nothing in them changes');
      eq('projectCard backup on + othersFollow: GitHub + others, Trash line, after line',
        [pBoth.others, pBoth.quiet, pBoth.after],
        [
          'The next backup removes it from GitHub, and your other computers follow.',
          ['The copy in the Trash is only on this computer, and nothing empties the Trash by itself.'],
          ['If an agent on one of them saves here before that, that one handoff comes back as a project with this name.'],
        ]);
      const pBothHtml = C.deleteCardHtml(pBoth);
      ok('projectCard after line stands after the other-computers line',
        pBothHtml.indexOf('The next backup removes it from GitHub, and your other computers follow.') < pBothHtml.indexOf('that one handoff comes back as a project with this name.'),
        pBothHtml);
      const pAlone = C.projectCard({ project: 'flat', backupOn: true, othersFollow: false });
      eq('projectCard backup on + one computer: GitHub too, Trash line, no after line',
        [pAlone.others, pAlone.quiet, pAlone.after],
        [
          'The next backup removes it from GitHub too.',
          ['The copy in the Trash is only on this computer, and nothing empties the Trash by itself.'],
          [],
        ]);
      const pOff = C.projectCard({ project: 'flat', backupOn: false, othersFollow: true });
      eq('projectCard backup off: no GitHub/others line, short Trash line, no after line',
        [pOff.others, pOff.quiet, pOff.after, C.deleteCardHtml(pOff).includes('GitHub') || C.deleteCardHtml(pOff).includes('other computers')],
        [false, ['Nothing empties the Trash by itself.'], [], false]);
    }

    // C & D: brainCard Backup cases, Trash line, and projects row with briefs, handoffs and history.
    {
      const b1 = C.brainCard({ slug: 'garden', displayName: 'Balcony garden', pageCount: 2, projects: 1, projectNames: ['flat'], syncConfigured: true, othersFollow: true });
      eq('brainCard 1 project: singular with its brief, handoffs and history',
        b1.rows[1].line, 'flat · with its brief, handoffs and history');
      eq('brainCard sync on + othersFollow: GitHub + others and Trash line',
        [b1.others, b1.quiet],
        [
          'The next backup removes it from GitHub, and your other computers follow.',
          ['The copy in the Trash is only on this computer, and nothing empties the Trash by itself.'],
        ]);
      const b2 = C.brainCard({ slug: 'garden', displayName: 'Balcony garden', pageCount: 2, projects: 2, projectNames: ['flat', 'shed'], syncConfigured: true, othersFollow: false });
      eq('brainCard 2 projects: plural with their briefs, handoffs and history',
        b2.rows[1].line, 'flat · shed · with their briefs, handoffs and history');
      eq('brainCard sync on + one computer: GitHub too and Trash line',
        [b2.others, b2.quiet],
        [
          'The next backup removes it from GitHub too.',
          ['The copy in the Trash is only on this computer, and nothing empties the Trash by itself.'],
        ]);
      const bOff = C.brainCard({ slug: 'garden', displayName: 'Balcony garden', pageCount: 2, syncConfigured: false, othersFollow: true });
      eq('brainCard sync off: no GitHub/others line, short Trash line',
        [bOff.others, bOff.quiet, C.deleteCardHtml(bOff).includes('GitHub') || C.deleteCardHtml(bOff).includes('other computers')],
        [false, ['Nothing empties the Trash by itself.'], false]);
    }
  } finally { server.close(); }
} catch (e) { failed++; console.error(e); } finally { rmSync(TMP, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

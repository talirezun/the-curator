#!/usr/bin/env node
/**
 * test-cloud-home-gate.js: src/brain/cloud-home-gate.js, the gate asked again at home, and the list of projects the server gets.
 *
 *   §1  which folder is a brain that was started on the phone
 *   §2  pages, briefs and notes into such a brain
 *   §3  a new project
 *   §4  a handoff into a project the person already has
 *   §5  the list for the server
 *   §6  what cannot be read
 *   §7  many brains and projects: the list and the gate never disagree, and nothing is written
 *   §8  near misses: spellings, links, damaged marks and records, names the store cannot address
 *
 * The app's real folders, Specs and team records in a temporary place. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, symlinkSync, readFileSync, writeFileSync, readdirSync, renameSync, rmSync, chmodSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 400)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-home-gate-'))); const D = path.join(T, 'domains');
mkdirSync(D); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
let M = null;
try { M = await import('../src/brain/cloud-home-gate.js'); } catch (err) { ok(false, 'src/brain/cloud-home-gate.js can be loaded', err.message.split('\n')[0]); done(); }
const { createDomain } = await import('../src/brain/files.js');
const W = await import('../src/brain/working-state.js');
const { withCloudMark } = await import('../src/brain/cloud-brain.js');

const SERVER = 'curator-abc123', PLACE = 'cloud-abc123-web';
const schema = (d) => path.join(D, d, 'CLAUDE.md');
const read = (f) => readFileSync(f, 'utf8');
async function brain(d, id, { readonly = false } = {}) {
  await createDomain(d.replace(/^shared-/, 'x'), d, 'd', 'generic'); if (d.startsWith('shared-')) renameSync(path.join(D, d.replace(/^shared-/, 'x')), path.join(D, d));   // the app itself refuses to make one
  const text = read(schema(d));
  const at = readonly ? (text.startsWith('---\n') ? text.replace('---\n', '---\nreadonly: true\n') : `---\nreadonly: true\n---\n${text}`) : text;
  writeFileSync(schema(d), id ? withCloudMark(at, id) : at); return d;
}
async function project(d, p) { const r = p === d ? await W.saveProjectBriefText(d, d, '# plan\n') : await W.createProject(d, p, { brief: '# plan\n' }); if (!r.ok) throw new Error(JSON.stringify(r)); }
const ME = W.machineId();
const saved = (d, p, scope, machine) => W.saveWorkingState(d, { project: p, scope, machine, harness: scope, headline: 'here' });
/** A project under Orchestrate with these lines in its Spec; every agent has saved here once, as the Spec asks. */
async function plan(d, p, lines, excluded = []) {
  const by = `claude-code/${ME}`; const cur = await W.readOrchestration(d, p);
  await saved(d, p, 'claude-code', ME);
  for (const a of new Set((lines || []).join('\n').match(/[a-z]+\/[a-z]+-[0-9a-f]{6}(?:-web)?/g) || [])) await saved(d, p, ...a.split('/'));
  const o = await W.setOrchestration(d, p, { on: true, orchestrator: by, excluded, expect: cur.version || 0 });
  const s = lines ? await W.saveSpec(d, p, { scope: 'claude-code', harness: 'claude-code', baseVersion: cur.spec ? cur.spec.version : 0, text: `# Spec: ${p}\n\n## Goal\n\ng\n\n## Tasks\n\n${lines.join('\n')}\n` }) : { ok: true };
  if (!o.ok || !s.ok) throw new Error(JSON.stringify([o, s]).slice(0, 300));
}
const metaOf = (d, p) => path.join(D, d, 'state', ...(p === d ? [] : [p]), 'project.json');
const setMeta = (d, p, o) => writeFileSync(metaOf(d, p), typeof o === 'string' ? o : JSON.stringify(o));
const env = (ticked, known = []) => ({ server: SERVER, ticked, known: (id) => known.includes(id) });
const save = (tool, key, o = {}) => ({ tool, brain: key, project: 'p', scope: null, ...o });
const page = (b) => save('compile_to_wiki', b); const brief = (b) => save('save_project_brief', b);
const note = (b, p, o = {}) => save('save_working_state', b, { project: p, scope: 'claude', ...o });
const says = (r) => (r.ok ? `ok ${r.domain}/${r.project}` : `${r.state} ${r.why}`);
const ask = async (s, e) => says(await M.mayMake(s, e));

section('§1 which folder');
await brain('articles'); await brain('acme', 'aaaaaaaa'); await brain('beta', 'bbbbbbbb');
{
  ok(JSON.stringify(await M.brainFolders('bbbbbbbb')) === '["beta"]' && (await M.brainFolders('cccccccc')).length === 0, 'found by its id, the second one too; an id nobody has');
  ok((await Promise.all([null, undefined, '', 'acme', 'AAAAAAAA', 'aaaaaaa', '.*', 7].map((x) => M.brainFolders(x)))).every((l) => l.length === 0), 'what is no id finds nothing');
  renameSync(path.join(D, 'acme'), path.join(D, 'acme-corp')); await brain('acme');
  const r = await M.mayMake({ ...page('aaaaaaaa'), project: 'acme' }, env(['acme-corp', 'acme']));
  ok(says(r) === 'ok acme-corp/acme-corp' && Array.isArray(r.notKept) && r.notKept.length === 0, 'renamed at home, and a home brain has the old name now: THE ID LEADS, never the name; its one project is called like the folder', r);
  rmSync(path.join(D, 'acme'), { recursive: true }); renameSync(path.join(D, 'acme-corp'), path.join(D, 'acme'));
}

section('§2 into a brain started on the phone');
{
  const e = env(['acme', 'articles'], ['aaaaaaaa', 'bbbbbbbb', 'dddddddd']);
  ok(await ask(page('aaaaaaaa'), e) === 'ok acme/acme' && await ask(brief('aaaaaaaa'), e) === 'ok acme/acme' && await ask(note('aaaaaaaa', 'old-name'), e) === 'ok acme/acme', 'open: pages, brief, note; the names in the save count for nothing');
  ok(await ask(page('bbbbbbbb'), e) === 'left closed' && await ask(brief('bbbbbbbb'), e) === 'left closed' && await ask(note('bbbbbbbb', 'beta'), e) === 'left closed', 'unticked at home: closed');
  ok(await ask(page('home:articles'), e) === 'left not-from-here' && await ask(brief('home:articles'), e) === 'left not-from-here' && await ask(save('start_project', 'home:articles'), e) === 'left not-from-here', 'NO PAGE AND NO BRIEF INTO A BRAIN FROM HOME, whatever the server let through');
  ok(await ask(page('articles'), e) === 'left unknown' && await ask(page('acme'), e) === 'left unknown' && await ask(save('fix_wiki_issue', 'aaaaaaaa'), e) === 'left unknown' && await ask(null, e) === 'left unknown' && await ask({ tool: 'compile_to_wiki' }, e) === 'left unknown', 'a name in place of an id, a tool nobody knows, nothing at all');
  ok(await ask(page('dddddddd'), e) === 'waits brain-gone' && await ask(note('dddddddd', 'x'), e) === 'waits brain-gone' && await ask(page('eeeeeeee'), e) === 'left never-started', 'its brain was deleted: it waits for the owner; a brain that never was: not made up');
  await brain('acme-copy', 'aaaaaaaa');
  ok(await ask(page('aaaaaaaa'), e) === 'left copied' && await ask(note('aaaaaaaa', 'acme'), env(['acme', 'acme-copy'])) === 'left copied' && await ask(save('start_project', 'aaaaaaaa'), e) === 'left copied' && (await M.brainFolders('aaaaaaaa')).join() === 'acme,acme-copy', 'two folders with one id: nobody can say which is meant, also when only one is ticked');
  rmSync(path.join(D, 'acme-copy'), { recursive: true });
  const text = read(schema('beta')); writeFileSync(schema('beta'), text.replace('---\n', '---\ncloud_brain: aaaaaaaa\n'));
  ok(await ask(page('bbbbbbbb'), env(['beta'], ['bbbbbbbb'])) === 'waits brain-gone' && await ask(page('aaaaaaaa'), e) === 'ok acme/acme', 'a mark that stands twice is nobody’s: nothing is written there');
  writeFileSync(schema('beta'), text);
  await brain('ro', 'abababab', { readonly: true }); await brain('shared-team', 'acacacac');
  ok(await ask(page('abababab'), env(['ro'])) === 'left shared-copy' && await ask(page('acacacac'), env(['shared-team'])) === 'left shared-copy', 'a read-only copy of a Shared Brain, by its mark or by its name');
  await project('acme', 'acme'); setMeta('acme', 'acme', { team: { v: 1 } });
  ok(await ask(note('aaaaaaaa', 'acme'), e) === 'left team-project' && await ask(brief('aaaaaaaa'), e) === 'left team-project' && await ask(page('aaaaaaaa'), e) === 'ok acme/acme', 'its project became a Team project: no note and no brief; pages go on');
  rmSync(metaOf('acme', 'acme'));
}

section('§3 a new project');
{
  const s = { ...save('start_project', 'cccccccc'), project: 'gamma' };
  const r = await M.mayMake(s, env([]));
  ok(r.ok === true && r.fresh === true && !r.domain, 'nothing carries the id yet: to be made', r);
  await brain('gamma-2', 'cccccccc');
  const again = await M.mayMake(s, env([], ['cccccccc']));
  ok(says(again) === 'ok gamma-2/gamma-2' && !again.fresh, 'stopped after it was made and before it was ticked: go on THERE, never a second one', again);
  rmSync(path.join(D, 'gamma-2'), { recursive: true });
  ok(await ask(s, env([], ['cccccccc'])) === 'waits brain-gone', 'made once and deleted since: it does not come back by itself');
}

section('§4 a project he has');
await brain('work'); for (const p of ['work', 'site', 'orch', 'bare', 'team', 'left-team', 'odd', 'broken']) await project('work', p);
await project('articles', 'articles'); await project('articles', 'site');
await plan('work', 'orch', [`- [ ] T-001 a | status: todo | by: claude/${PLACE}`, `- [ ] T-002 b | status: todo | by: chatgpt/${PLACE}`, '- [ ] T-003 c | status: todo | by: claude/macbook-0a1b2c', `- [ ] T-004 d | status: todo | by: codex/macbook-0a1b2c | review: claude/${PLACE}`, '- [ ] T-005 e | status: todo | by: claude/cloud-ffffff-web', '- [ ] T-006 f | status: todo']);
await plan('work', 'bare', null);
setMeta('work', 'team', { team: { v: 1, key: 'u100-00000001' } }); setMeta('work', 'left-team', { team: { v: 99 } }); setMeta('work', 'odd', '{ not json'); setMeta('work', 'broken', { orchestration: { v: 1, on: true } });
{
  const e = env(['articles', 'work']); const t = (...ids) => ids.map((id) => ({ id, state: 'done' }));
  ok(await ask(note('home:work', 'site'), e) === 'ok work/site' && await ask(note('home:work', 'work'), e) === 'ok work/work' && await ask(note('home:articles', 'site'), e) === 'ok articles/site', 'a note into a project of a ticked brain');
  ok(await ask(note('home:work', 'site'), env(['articles'])) === 'left not-ticked' && await ask(note('home:aaaaaaaa', 'acme'), e) === 'left brain-gone' && await ask(note('home:acme', 'acme'), env(['acme'])) === 'left cloud-brain', 'not ticked; a name nobody has; a brain that was started on the phone is never "home"');
  ok(await ask(note('home:work', 'old-site'), e) === 'left project-gone' && await ask(note('home:gone', 'site'), e) === 'left brain-gone' && await ask(note('home:work', '../site'), e) === 'left project-gone' && await ask(note('home:work', undefined), e) === 'left project-gone' && await ask(note('home:', 'x'), e) === 'left brain-gone' && !readdirSync(path.join(D, 'work', 'state')).includes('old-site'), 'renamed or deleted since: it is not made again');
  const none = await Promise.all(['team', 'left-team', 'odd', 'broken'].map((p) => ask(note('home:work', p), e)));
  ok(none.join() === 'left team-project,left team-project,left team-project,left project-unreadable', 'a Team project, one of a newer app, and records nobody can read: none', none);
  await brain('readers', null, { readonly: true }); await project('readers', 'x').catch(() => {}); mkdirSync(path.join(D, 'readers', 'state', 'x'), { recursive: true }); writeFileSync(path.join(D, 'readers', 'state', 'x', 'project.md'), '# x\n');
  ok(await ask(note('home:readers', 'x'), env(['readers'])) === 'left shared-copy' && !(await M.handoffProjects({ server: SERVER, ticked: ['readers'] })).length, 'a read-only copy of a Shared Brain takes no note');
  const r = await M.mayMake(note('home:work', 'orch', { tasks: [...t('T-001', 'T-002', 'T-003'), { id: ' T-004 ', review: 'approved' }, ...t('T-005', 'T-006', 'T-099')] }), e);
  ok(says(r) === 'ok work/orch' && r.notKept.join() === 'T-002,T-003,T-005,T-006,T-099', 'under Orchestrate only the tasks the Spec gives to this scope IN THIS PLACE, to build or to review', r);
  const q = await M.mayMake(note('home:work', 'orch', { scope: '__proto__', tasks: t('T-001') }), e); const b = await M.mayMake(note('home:work', 'bare', { tasks: t('T-001') }), e); const f = await M.mayMake(note('home:work', 'site', { tasks: t('T-001') }), e);
  ok(q.ok && q.notKept.join() === 'T-001' && b.ok && b.notKept.join() === 'T-001' && f.ok && f.notKept.length === 0, 'a scope the Spec does not know; no Spec yet: none. Not under Orchestrate: all', [q, b, f]);
  ok((await M.mayMake(note('home:work', 'orch', { tasks: [null, 7, {}, { id: 5 }] }), e)).notKept.length === 0 && (await M.mayMake(note('home:work', 'orch', { tasks: 'T-002' }), e)).ok, 'damaged tasks throw nothing');
  await plan('work', 'orch', [`- [ ] T-001 a | status: todo | by: chatgpt/${PLACE}`, '- [ ] T-002 b | status: canceled', '- [ ] T-003 c | status: canceled', '- [ ] T-004 d | status: canceled', '- [ ] T-005 e | status: canceled', '- [ ] T-006 f | status: canceled']);
  ok((await M.mayMake(note('home:work', 'orch', { tasks: t('T-001') }), e)).notKept.join() === 'T-001', 'the Spec as it is NOW, not as it was when the server let the note in');
}

section('§5 the list');
{
  const l = await M.handoffProjects({ server: SERVER, ticked: ['work', 'articles', 'acme', 'shared-team', 'ro', 'gone'] });
  ok(l.map((x) => `${x.domain}/${x.project}`).join() === 'articles/articles,articles/site,work/bare,work/orch,work/site,work/work', 'ticked, no Team, no copy of a Shared Brain, no brain started there, nothing unreadable; always in the same order', l);
  const of = (p) => l.find((x) => x.project === p && x.domain === 'work') || {};
  ok(JSON.stringify(of('orch').tasks) === '{"chatgpt":["T-001"]}' && JSON.stringify(of('bare').tasks) === '{}' && !('tasks' in of('site')), 'under Orchestrate with the ids of each scope; without a Spec an EMPTY list (that gives nobody a task), not a missing one (that gives everybody all)', [of('orch'), of('bare'), of('site')]);
  await plan('work', 'orch', null, [`chatgpt/${PLACE}`]); const x = (await W.readOrchestration('work', 'orch')).excluded; const after = (await M.handoffProjects({ server: SERVER, ticked: ['work'] })).find((p) => p.project === 'orch');
  ok(x.length === 1 && JSON.stringify(after.tasks) === '{}', 'an agent he left out has none', [x, after]);
  ok((await M.handoffProjects({ server: SERVER, ticked: [] })).length === 0, 'nothing ticked, nothing listed');
  const quiet = []; for (const o of [{}, { server: 'acme', ticked: [], known: () => true }, { server: SERVER, known: () => true }, { server: SERVER, ticked: 'work', known: () => true }, null, undefined]) for (const f of [() => M.handoffProjects(o), () => M.mayMake(page('aaaaaaaa'), o)]) { try { await f(); quiet.push(o); } catch { /* right */ } }
  let noKnown = false; try { await M.mayMake(page('dddddddd'), { server: SERVER, ticked: [] }); } catch { noKnown = true; }
  ok(quiet.length === 0 && noKnown, 'asked without the server, the ticked brains or what the ledgers know: it throws, for silence is neither "yes" nor "no"', quiet);
}

section('§6 what cannot be read');
if (typeof process.getuid !== 'function' || process.getuid() === 0) log('  - skipped: this user may read everything');
else {
  chmodSync(schema('beta'), 0);
  const e = env(['acme', 'work'], ['aaaaaaaa', 'dddddddd']); const r = await M.mayMake(page('aaaaaaaa'), e);
  ok(r.ok === false && r.state === 'stop' && r.where === 'beta' && (await M.mayMake(page('dddddddd'), e)).state === 'stop', 'another brain that cannot be read right now may carry the same id: stop and try later, neither made nor given up', r);
  let threw = false; try { await M.brainFolders('aaaaaaaa'); } catch { threw = true; }
  ok(threw && await ask(note('home:work', 'site'), e) === 'ok work/site' && await ask(note('home:beta', 'x'), env(['beta'])) === 'stop brain-unreadable', 'brainFolders throws; a note into a brain that can be read goes on');
  const nb = await M.handoffProjects({ server: SERVER, ticked: ['beta', 'work'] }); ok(nb.every((x) => x.domain === 'work') && JSON.stringify(nb.unread) === '[{"where":"beta","why":"brain-unreadable"}]' && !(await M.handoffProjects({ server: SERVER, ticked: ['work'] })).unread.length, 'and it is not on the list, which says so; one he did not tick is not named');
  chmodSync(schema('beta'), 0o644);
  /** Closes one file or folder, asks, opens it again. */
  const closed = async (f, fn) => { const mode = statSync(f).mode & 0o777; chmodSync(f, 0); try { return await fn(); } finally { chmodSync(f, mode); } };
  const st = (...p) => path.join(D, 'work', 'state', ...p); const list = () => M.handoffProjects({ server: SERVER, ticked: ['work', 'articles'] });
  const has = (l, p) => l.some((x) => x.domain === 'work' && x.project === p);
  await brain('hid', 'aaaaaaaa');
  ok(await closed(path.join(D, 'hid'), () => ask(page('aaaaaaaa'), e)) === 'stop brain-unreadable', 'a whole folder that is closed may be the second one too');
  rmSync(path.join(D, 'hid'), { recursive: true });
  setMeta('work', 'site', '{}'); const bad = [];
  for (const [f, p, where] of [[metaOf('work', 'site'), 'site', 'work/site'], [st('site'), 'site', 'work/site'], [st('project.md'), 'work', 'work/work'], [st(), 'site', 'work']]) await closed(f, async () => {
    const r1 = await M.mayMake(note('home:work', p), e); const l = await list();
    if (r1.state !== 'stop' || r1.where !== where || has(l, p) || !l.unread.some((u) => u.where === where) || !l.some((x) => x.domain === 'articles')) bad.push([f, r1, l.unread]);
  });
  ok(bad.length === 0, 'the record, the folder or the brief of a project, or all of state/, closed right now: stop, never "gone" or "Team"; the list names it in `unread` and goes on with the others', bad);
  ok((await list()).unread.length === 0 && !JSON.stringify(await list()).includes('unread'), 'all open again: nothing unread, and the field is not sent');
  await saved('articles', 'site', 'claude', PLACE); rmSync(path.join(D, 'articles', 'state', 'project.md')); const inner = await closed(path.join(D, 'articles', 'state', 'site', 'claude'), list);
  ok(inner.unread.length === 0 && inner.some((x) => x.domain === 'articles' && x.project === 'site'), 'a closed folder inside a listed project is not put down to the brain’s own project', inner.unread);
  const bare = path.join(D, 'articles', 'state', 'bare2'); await project('articles', 'bare2'); await saved('articles', 'bare2', 'claude', PLACE); rmSync(path.join(bare, 'project.md'));
  const hid = await closed(path.join(bare, 'claude'), async () => [(await list()).unread.map((u) => u.where).join(), await ask(note('home:articles', 'bare2'), env(['articles']))]); rmSync(bare, { recursive: true });
  ok(hid.join() === 'articles/bare2,stop project-unreadable', 'a project without a brief, known only by its saves, with these closed: not "gone"', hid);
  await project('acme', 'acme'); setMeta('acme', 'acme', '{}');
  ok(await closed(metaOf('acme', 'acme'), async () => await ask(note('aaaaaaaa', 'acme'), e) === 'stop project-unreadable' && await ask(brief('aaaaaaaa'), e) === 'stop project-unreadable' && await ask(page('aaaaaaaa'), e) === 'ok acme/acme'), 'the same in a brain from the phone; pages go on');
  rmSync(metaOf('acme', 'acme'));
  // The planner changes: the first plan gives the task to claude, the one that counts now to chatgpt.
  await project('work', 'two'); await plan('work', 'two', [`- [ ] T-001 a | status: todo | by: claude/${PLACE}`]); await saved('work', 'two', 'codex', ME); await saved('work', 'two', 'chatgpt', PLACE);
  const cur = await W.readOrchestration('work', 'two'); await W.setOrchestration('work', 'two', { on: true, orchestrator: `codex/${ME}`, excluded: [], expect: cur.version });
  const sp = await W.saveSpec('work', 'two', { scope: 'codex', harness: 'codex', baseVersion: cur.spec.version, text: `# Spec: two\n\n## Goal\n\ng\n\n## Tasks\n\n- [ ] T-001 a | status: todo | by: chatgpt/${PLACE}\n` });
  const task = () => M.mayMake(note('home:work', 'two', { tasks: [{ id: 'T-001', state: 'done' }] }), e); const open = await task();
  const shut = await closed(st('two', 'codex', ME, 'SPEC.md'), async () => [await task(), has(await list(), 'two')]);
  ok(sp.ok && open.notKept.join() === 'T-001' && shut[0].state === 'stop' && shut[1] === false, 'the plan that counts cannot be opened: stop, never the tasks of the plan before it', [sp.ok, open, shut]);
}
{
  renameSync(D, `${D}-away`); const e = env(['work'], ['dddddddd']); let threw = false; try { await M.handoffProjects({ server: SERVER, ticked: ['work'] }); } catch { threw = true; }
  const all = [await ask(save('start_project', 'cccccccc'), e), await ask(page('dddddddd'), e), await ask(note('home:work', 'site'), e)]; renameSync(`${D}-away`, D);
  ok(threw && all.every((x) => x === 'stop folder-unreadable'), 'the knowledge folder is away: stop, nothing is new and nothing is gone; no empty list', all);
}

section('§7 many');
{
  const files = (dir) => readdirSync(dir, { recursive: true }).map(String).sort().map((f) => { const s = statSync(path.join(dir, f)); return s.isFile() ? `${f} ${s.size} ${s.mtimeMs}` : f; }).join('\n');
  let seed = 5; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  const want = new Set(); const ticked = []; const all = [];
  for (let i = 0; i < 12; i++) {
    const d = `m${i}`; const kind = rnd(5); await brain(d, kind === 1 ? `f00000${10 + i}` : null); const on = rnd(4) > 0; if (on) ticked.push(d);
    for (let q = 0; q < 3; q++) { const p = `q${q}`; await project(d, p); const team = rnd(3) === 0; if (team) setMeta(d, p, { team: {} }); all.push([d, p]); if (on && !team && kind > 2) want.add(`${d}/${p}`); else if (on && !team && kind === 0) want.add(`${d}/${p}`); }
    if (kind === 2) { const text = read(schema(d)); writeFileSync(schema(d), text.startsWith('---\n') ? text.replace('---\n', '---\nreadonly: true\n') : `---\nreadonly: true\n---\n${text}`); }
  }
  const before = files(D); const t = Date.now(); const list = new Set((await M.handoffProjects({ server: SERVER, ticked })).map((x) => `${x.domain}/${x.project}`)); const wrong = [];
  for (const [d, p] of all) { const yes = (await M.mayMake(note(`home:${d}`, p), env(ticked))).ok; if (yes !== want.has(`${d}/${p}`) || yes !== list.has(`${d}/${p}`)) wrong.push([d, p, yes]); }
  ok(wrong.length === 0 && list.size === want.size && want.size > 5 && want.size < 30, `${all.length} projects: the list and the gate say the same, ${want.size} times yes`, [wrong, list.size, want.size]);
  ok(files(D) === before, 'asking writes nothing');
  ok(Date.now() - t < 2000, 'in under two seconds', Date.now() - t);
}

section('§8 near misses');
{
  const e = env(['acme', 'work', 'Work', 'dbl', 'lnk', '.old'], ['aaaaaaaa']); const t = (...ids) => ids.map((id) => ({ id, state: 'done' }));
  ok(await ask(note('home:Work', 'site'), e) === 'left brain-gone' && await ask(note('home:work', 'Site'), e) === 'left project-gone' && await ask(note('home:work/../work', 'site'), e) === 'left brain-gone' && await ask(note('home:.', 'site'), e) === 'left brain-gone' && await ask(note('home:work', ['site']), e) === 'left project-gone', 'capitals are another name; a path and a list are none');
  ok(await ask(page('aaaaaaaa\n'), e) === 'left unknown' && await ask({ ...page('x'), brain: ['aaaaaaaa'] }, e) === 'left unknown' && await ask({ ...page('aaaaaaaa'), tool: 'constructor' }, e) === 'left unknown', 'ids and tools of a wrong shape');
  symlinkSync(path.join(D, 'acme'), path.join(D, 'lnk'), 'junction'); mkdirSync(path.join(D, '.old')); writeFileSync(path.join(D, '.old', 'CLAUDE.md'), read(schema('acme')));
  ok(await ask(page('aaaaaaaa'), e) === 'ok acme/acme', 'a link and a folder with a dot in front are no brains, so no second ones'); rmSync(path.join(D, 'lnk')); rmSync(path.join(D, '.old'), { recursive: true });
  const seen = []; for (const [n, text] of [['bom', '\ufeff---\nreadonly: true\n---\n# x\n'], ['blanks', '---  \nreadonly: true\n---\t\n# x\n'], ['crlf', '---\r\nreadonly: "true"\r\n--- \r\nx\r\n']]) { await brain(n); await project(n, 'p'); writeFileSync(schema(n), text); seen.push(await ask(note(`home:${n}`, 'p'), env([n]))); }
  ok(seen.every((x) => x === 'left shared-copy'), 'the read-only flag behind a byte order mark or a fence with blanks, which the app itself misses', seen);
  await brain('dbl', 'bcbcbcbc'); await project('dbl', 'p'); writeFileSync(schema('dbl'), read(schema('dbl')).replace('cloud_brain: bcbcbcbc', 'cloud_brain: bcbcbcbc\ncloud_brain: bcbcbcbc'));
  ok(await ask(note('home:dbl', 'p'), e) === 'left cloud-brain' && !(await M.handoffProjects({ server: SERVER, ticked: ['dbl'] })).length, 'a damaged mark is still a mark: no brain from home');
  ok(await ask(save('start_project', 'bcbcbcbc'), e) === 'stop mark-unreadable' && await ask(page('bcbcbcbc'), e) === 'stop mark-unreadable' && await ask(note('bcbcbcbc', 'x'), e) === 'stop mark-unreadable', 'and it may be the very brain that is asked for: no second one, and no "never started"');
  ok(await ask(page('aaaaaaaa'), e) === 'ok acme/acme', 'a damaged mark beside the ONE folder with the id: that folder is the brain'); rmSync(path.join(D, 'dbl'), { recursive: true });
  // Links: the text goes where they lead, whatever was asked of this brain.
  const at = (...p) => path.join(D, ...p); const link = (to, from) => { rmSync(from, { recursive: true, force: true }); symlinkSync(to, from, 'junction'); };
  await brain('open', 'cdcdcdcd'); await brain('shut'); await project('shut', 'site'); const o = env(['open', 'ways']); const pages = [];
  for (const dir of ['wiki', 'wiki/entities', 'wiki/concepts', 'wiki/summaries']) { mkdirSync(at('shut', dir), { recursive: true }); renameSync(at('open', dir), at('kept')); link(at('shut', dir), at('open', dir)); pages.push(await ask(page('cdcdcdcd'), o)); rmSync(at('open', dir)); renameSync(at('kept'), at('open', dir)); }
  ok(pages.every((x) => x === 'left linked-folder') && await ask(page('cdcdcdcd'), o) === 'ok open/open', 'a folder of the wiki that leads into a brain he did not tick: no page', pages);
  link(at('shut', 'state'), at('open', 'state')); await brain('ways'); link(at('shut', 'state'), at('ways', 'state')); const ways = await M.handoffProjects({ server: SERVER, ticked: ['ways'] });
  const notes = [await ask(note('home:ways', 'site'), o), await ask(note('cdcdcdcd', 'open'), o), await ask(brief('cdcdcdcd'), o), await ask(save('start_project', 'cdcdcdcd'), o), await ask(page('cdcdcdcd'), o)];
  ok(notes.join() === 'left linked-folder,left linked-folder,left linked-folder,left linked-folder,ok open/open' && ways.length === 0 && ways.unread.length === 0 && JSON.stringify(ways.leftOut) === '[{"where":"ways","why":"linked-folder"}]', 'the same with state/: no note and no brief; the list names it', [notes, ways, ways.leftOut]);
  rmSync(at('open', 'state')); rmSync(at('ways'), { recursive: true });
  if (process.platform !== 'win32') { await brain('twin'); rmSync(schema('twin')); symlinkSync(schema('open'), schema('twin')); ok(await ask(page('cdcdcdcd'), env(['open', 'twin'])) === 'left copied', 'a CLAUDE.md that is a link to the one of another brain: two folders with one id'); rmSync(at('twin'), { recursive: true }); }
  rmSync(at('open'), { recursive: true }); rmSync(at('shut'), { recursive: true });
  const w = await M.handoffProjects({ server: SERVER, ticked: ['work'] });
  ok(w.unread.length === 0 && w.leftOut.map((u) => `${u.where} ${u.why}`).join() === 'work/broken project-unreadable,work/odd project-unreadable,work/team project-unreadable' && !JSON.stringify(w).includes('leftOut'), 'a damaged record: left out for good and named, but not as "unread", which would hold the whole list back; a Team project of a newer app is no fault', w.leftOut);
  const teams = []; for (const team of [null, false, '', 0, []]) { setMeta('work', 'site', { team }); teams.push(await ask(note('home:work', 'site'), e)); } rmSync(metaOf('work', 'site'));
  ok(teams.every((x) => x === 'left team-project'), 'a team record of any shape', teams);
  await project('acme', 'acme'); setMeta('acme', 'acme', { team: {} }); ok(await ask(save('start_project', 'aaaaaaaa'), e) === 'left team-project', 'a new project that goes on where a Team project is now'); rmSync(metaOf('acme', 'acme'));
  await plan('acme', 'acme', [`- [ ] T-001 a | status: todo | by: claude/${PLACE}`, `- [ ] T-002 b | status: todo | by: constructor/${PLACE}`, `- [ ] T-002 twice | status: todo | by: claude/${PLACE}`]);
  const kept = async (scope) => (await M.mayMake(note('aaaaaaaa', 'acme', { scope, tasks: t('T-001', 'T-002') }), e)).notKept.join();
  ok(await kept('claude') === 'T-002' && await kept('constructor') === 'T-001' && await kept('toString') === 'T-001,T-002' && await kept(undefined) === 'T-001,T-002', 'a brain from the phone under Orchestrate: its plan counts; a task listed twice; odd scopes');
  const spec = path.join(D, 'acme', 'state', 'claude-code', ME, 'SPEC.md'); const text = read(spec); const odd = [];
  for (const x of [text.replace(/curator-spec: \d+/, 'curator-spec: 99'), text.replace(/^---[\s\S]*?\n---\n/, '')]) { writeFileSync(spec, x); odd.push(x !== text && await kept('claude')); } writeFileSync(spec, text);
  ok(odd.every((x) => x === 'T-001,T-002'), 'a Spec of a newer app, or without its head, gives nobody a task', odd);
  const names = []; for (const n of ['a'.repeat(70), 'Acme Corp', 'foundations']) { await brain('tmpb', 'abcdabcd'); renameSync(path.join(D, 'tmpb'), path.join(D, n)); names.push(await ask(note('abcdabcd', n), env([n])), (await ask(page('abcdabcd'), env([n]))).slice(0, 2)); rmSync(path.join(D, n), { recursive: true }); }
  ok(names.join() === 'left project-unreadable,ok,left project-unreadable,ok,left project-unreadable,ok', 'a brain whose name the store cannot address: no note and no brief; pages go on', names);
  const wrong = []; for (const known of [() => undefined, () => 1]) { try { await M.mayMake(page('dddddddd'), { ...e, known }); wrong.push(1); } catch { /* right */ } } for (const ticked of [new Set(['work']), ['work', null]]) { try { await M.handoffProjects({ server: SERVER, ticked }); wrong.push(2); } catch { /* right */ } }
  ok(wrong.length === 0 && await ask(page('dddddddd'), { ...e, known: async () => true }) === 'waits brain-gone', '`known` answers true or false, also later; `ticked` holds names only', wrong);
  await brain('big'); for (let i = 0; i < 205; i++) { const d = path.join(D, 'big', 'state', `p${1000 + i}`); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'project.md'), '# x\n'); }
  const l = await M.handoffProjects({ server: SERVER, ticked: ['big'] }); const over = [];
  for (const p of ['p1000', ...Array.from({ length: 205 }, (_, i) => `p${1000 + i}`).filter((q) => !l.some((x) => x.project === q))]) { const a = await ask(note('home:big', p), env(['big'])); if (a !== (l.some((x) => x.project === p) ? `ok big/${p}` : 'left more-than-200-projects')) over.push([p, a]); }
  ok(l.length === 200 && l.leftOut.some((u) => u.where === 'big' && u.why === 'more-than-200-projects') && l.unread.length === 0 && over.length === 0 && await ask(note('home:big', 'never'), env(['big'])) === 'left project-gone', 'more projects than the app lists: the reason names the limit, never "gone"; the list says so too', [l.length, l.leftOut, over.slice(0, 3)]);
}
done();

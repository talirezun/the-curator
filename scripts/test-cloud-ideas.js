#!/usr/bin/env node
/**
 * test-cloud-ideas.js: an idea from the phone (v4.26.0). What Claude or ChatGPT left in a project that was not started there.
 *   §1  what is one, and what is not          §2  no agent, no list and no count gets it
 *   §3  Delete takes the idea and nothing else; Restore brings it back
 *   §4  the card: order, "copied", how many   §5  Continue opens with its words
 * Offline, invented data, a folder of its own.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-ideas-')), DOMAINS = path.join(TMP, 'domains');
process.on('exit', () => rmSync(TMP, { recursive: true, force: true }));
mkdirSync(DOMAINS); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user');
const { __setUserDataDirOverride } = await import('../src/brain/paths.js'), { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setUserDataDirOverride(path.join(TMP, 'user')); __setDomainsDirOverride(DOMAINS); mkdirSync(path.join(TMP, 'user'), { recursive: true });
const ws = await import('../src/brain/working-state.js'), T = await import('../src/brain/trash-items.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js'), { getWorkingStateHandler, getProjectContextHandler } = await import('../mcp/tools/working-state.js');
const I = await import('../src/public/next/views/projects/ideas.js'), P = await import('../src/public/next/views/projects/continue/page.js'), CM = await import('../src/public/next/views/projects/continue/model.js');
let passed = 0, failed = 0;
const ok = (c, name, d) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d === undefined ? '' : `\n      ${String(JSON.stringify(d)).slice(0, 700)}`}`); } };
const storage = createStorageAdapter({ domainsPath: DOMAINS }), CLOUD = 'cloud-a1b2c3-web', MAC = 'studio-mac-112233';
const domain = (slug, phone) => { mkdirSync(path.join(DOMAINS, slug, 'wiki'), { recursive: true }); writeFileSync(path.join(DOMAINS, slug, 'CLAUDE.md'), phone ? `---\ncloud_brain: 1234abcd\n---\n\n# ${slug}\n` : `# ${slug}\n`); };
function save(slug, project, scope, machine, at, headline, body, more = {}) {
  const dir = path.join(DOMAINS, slug, 'state', ...(project ? [project] : []), scope, machine); mkdirSync(dir, { recursive: true });
  const text = `# Working state — ${scope}\n\n> ${headline}\n\n_Machine: ${machine} · Scope: ${scope} · Saved: ${at} · Harness: ${more.harness || 'claude'}_\n\n## Where things stand\n\n${body}\n${more.next ? `\n## Next steps\n\n- ${more.next}\n` : ''}`;
  writeFileSync(path.join(dir, 'current.md'), text);
  writeFileSync(path.join(dir, 'journal.jsonl'), JSON.stringify({ at, scope, machine, harness: more.harness || 'claude', headline, bytes: text.length, ...(more.tasks ? { tasks: more.tasks } : {}) }) + '\n', { flag: 'a' });
  for (const f of ['current.md', 'journal.jsonl']) utimesSync(path.join(dir, f), new Date(at), new Date(at));
  return dir;
}
const WORK = '2026-12-27T21:19:00.000Z', NOTE = '2026-12-28T17:39:00.000Z', SECRET = 'balcony with evening sun';
domain('holiday-flat'); domain('only-idea'); domain('from-phone', true); domain('with-task');
save('holiday-flat', '', 'claude-code', MAC, WORK, 'Flat by the lake is the best', 'Three flats are compared.', { harness: 'claude-code' });
save('holiday-flat', '', 'orchestrator', MAC, '2026-12-26T10:00:00.000Z', 'The plan stands', 'Work of a computer.', { harness: 'claude-code' });
save('holiday-flat', '', 'phone-note', CLOUD, NOTE, 'Ask for a ' + SECRET, 'It matters more than the distance.', { next: 'Write to the owner' });
const shared = save('holiday-flat', '', 'orchestrator', CLOUD, '2026-12-28T08:00:00.000Z', 'Second thought, the dog', 'Under a name that work uses too.');
save('only-idea', '', 'phone-note', CLOUD, NOTE, 'Only a thought', 'Nothing else is here.');
save('from-phone', '', 'claude', CLOUD, NOTE, 'Work done on the phone', 'This project was started there.');
save('with-task', '', 'claude', CLOUD, NOTE, 'T-001 is done', 'A report.', { tasks: [{ id: 'T-001', state: 'done' }] });

console.log('\n§1 what is an idea');
const ideas = await ws.listIdeas('holiday-flat', 'holiday-flat');
ok(ideas.length === 2 && ideas[0].headline.includes(SECRET) && ideas[0].at === NOTE && ideas[1].scope === 'orchestrator', 'both notes from the phone, newest first, also those that lay there before', ideas);
ok((await ws.listIdeas('from-phone', 'from-phone')).length === 0, 'a project started on the phone has none: its saves are its work');
ok((await ws.listIdeas('with-task', 'with-task')).length === 0, 'a note that reports on a task is no idea');

console.log('\n§2 nobody else gets it');
const replies = await Promise.all([getProjectContextHandler({ project: 'holiday-flat' }, storage), getWorkingStateHandler({ project: 'holiday-flat' }, storage), getWorkingStateHandler({ project: 'holiday-flat', scope: 'latest' }, storage), getWorkingStateHandler({ project: 'holiday-flat', scope: 'orchestrator' }, storage), getWorkingStateHandler({ project: 'holiday-flat', scope: 'phone-note' }, storage)]);
ok(replies.every((r) => !JSON.stringify(r).includes(SECRET) && !JSON.stringify(r).includes(CLOUD)), 'no reply to an agent names it, its text or its place', replies.map((r) => r.report));
ok(replies[0].scope === 'claude-code' && replies[3].machine === MAC, 'the last work stays the last, also under the shared name');
const alone = await getProjectContextHandler({ project: 'only-idea' }, storage);
ok(!alone.current?.present && !JSON.stringify(alone).includes('Only a thought'), 'a project with nothing but an idea has no handoff', alone.report);
const all = await ws.listAllProjects(), row = (all.projects || all).find((p) => p.project === 'holiday-flat');
ok(row.headline === 'Flat by the lake is the best' && row.savedCopies === 2, 'the list of projects: the last work, two saves', row);
const phone = await getProjectContextHandler({ project: 'from-phone' }, storage), task = await getProjectContextHandler({ project: 'with-task', scope: 'claude' }, storage);
ok(phone.machine === CLOUD && phone.current.present, 'a project started on the phone reads as before'); ok(task.current?.present, 'and the report on a task is still there for the planner');
const saves = await ws.listProjectSaves('holiday-flat', { project: 'holiday-flat' }), withIdeas = await ws.listProjectSaves('holiday-flat', { project: 'holiday-flat', ideas: true });
ok(saves.saves.length === 2 && withIdeas.saves.length === 4, 'the week counts work only; the person’s All handoffs has everything', [saves.saves.length, withIdeas.saves.length]);

const named = await Promise.all([['holiday-flat', 'phone-note'], ['holiday-flat', 'orchestrator'], ['only-idea', 'phone-note']].flatMap(([p, scope]) => [getWorkingStateHandler({ project: p, scope, machine: CLOUD, previous: true }, storage), getProjectContextHandler({ project: p, scope, machine: CLOUD }, storage)]));
ok(named.every((r) => !/balcony|Second thought|Only a thought/.test(JSON.stringify(r))), 'also not when the agent names the phone as the computer', named.map((r) => r.report));
domain('mixed'); const mixed = save('mixed', '', 'claude', CLOUD, WORK, 'Secret thought', 'A thought.'); writeFileSync(path.join(mixed, 'previous.md'), readFileSync(path.join(mixed, 'current.md')));
save('mixed', '', 'claude', CLOUD, NOTE, 'T-001 is done', 'A report.', { tasks: [{ id: 'T-001', state: 'done' }] });
const mx = await Promise.all([{}, { machine: CLOUD }].map((x) => getWorkingStateHandler({ project: 'mixed', scope: 'claude', previous: true, ...x }, storage)));
ok(mx.every((r) => r.current.present && !/thought/i.test(JSON.stringify(r)) && r.journal.entries.length === 1), 'an idea a report was laid over is not in the save history, nor in previous', mx);
ok((await ws.listProjects('only-idea')).projects.length === 1, 'a project with nothing but an idea keeps its row: that is the way to it');
domain('no-history'); const nh = save('no-history', '', 'claude', CLOUD, NOTE, 'T-002 is done', 'A report.\n\n## Tasks\n\n- T-002 · done'); rmSync(path.join(nh, 'journal.jsonl'));
const nh2 = save('no-history', '', 'other', CLOUD, NOTE, 'A thought without a history', 'Text.'); rmSync(path.join(nh2, 'journal.jsonl'));
const left = await ws.listIdeas('no-history', 'no-history'), told = await Promise.all([{}, { scope: 'claude' }, { scope: 'other', machine: CLOUD }].map((x) => getWorkingStateHandler({ project: 'no-history', ...x }, storage)));
ok(left.length === 1 && left[0].scope === 'other' && JSON.stringify(told).includes('T-002 is done') && !JSON.stringify(told).includes('A thought without'), 'history gone: the text says which one is a report', { left, told });
domain('task-beside'); save('task-beside', '', 'claude-code', MAC, WORK, 'The work', 'Work.', { harness: 'claude-code' }); save('task-beside', '', 'claude', CLOUD, NOTE, 'T-001 is done', 'A report.', { tasks: [{ id: 'T-001', state: 'done' }] });
const beside = (await ws.listAllProjects()).projects.find((p) => p.project === 'task-beside'), { continueFacts } = await import('../src/brain/continue-agent.js');
const cf = await continueFacts('task-beside', 'task-beside', { presence: { agents: [] }, computers: { thisComputer: {}, others: [] } }).catch((e) => ({ e: String(e) }));
ok(beside.newestMachine === MAC && beside.headline === 'The work' && beside.savedCopies === 2 && cf.last?.at === WORK, 'a report from the phone beside newer-looking work: list and Continue name the work that is opened', { beside, cf });
{
  const express = (await import('express')).default, app = express(); app.use('/api/memory', (await import('../src/routes/memory.js')).default);
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); }), get = (u) => fetch(`http://127.0.0.1:${srv.address().port}/api/memory${u}`).then((r) => r.json());
  const list = await get(''), detail = await get('/task-beside/task-beside?open=newest'), line = (list.projects || []).find((p) => p.project === 'task-beside'); srv.close(); srv.closeAllConnections();
  ok(line?.newestMachine === MAC && line.headline === 'The work' && detail.open?.machine === MAC, 'and so do the page of all projects and the handoff it opens first', { line, open: detail.open?.machine });
}

console.log('\n§3 Delete');
const [first, second] = ideas;
ok((await ws.deleteIdea('holiday-flat', 'holiday-flat', { ...second, at: WORK })).reason === 'idea-changed' && existsSync(shared), 'one that changed since he saw it stays');
ok((await ws.deleteIdea('holiday-flat', 'holiday-flat', { scope: 'orchestrator', machine: MAC, at: '2026-12-26T10:00:00.000Z' })).reason === 'unknown-idea', 'work is never deleted this way');
const gone = await ws.deleteIdea('holiday-flat', 'holiday-flat', second);
ok(gone.ok && !existsSync(shared) && existsSync(path.join(path.dirname(shared), MAC, 'current.md')), 'the idea goes, the work under the same name stays', gone);
const entry = (await T.listTrash()).items?.find?.((x) => x.id === gone.trashId) || gone.trashId;
const back = await T.restoreFromTrash('scopes', gone.trashId, { as: 'orchestrator-restored' });
ok(back.ok && (await ws.listIdeas('holiday-flat', 'holiday-flat')).some((x) => x.scope === 'orchestrator-restored' && x.headline === second.headline), 'the Trash has it, and Restore makes it an idea again', { entry, back });
const g2 = await ws.deleteIdea('holiday-flat', 'holiday-flat', first);
ok(g2.ok && !existsSync(path.join(DOMAINS, 'holiday-flat/state/phone-note')), 'alone under its name, the name goes too');
ok((await T.restoreFromTrash('scopes', g2.trashId)).ok && (await ws.listIdeas('holiday-flat', 'holiday-flat'))[0].headline === first.headline, 'and comes back under it');

{
  // v4.25.0 laid a thought over a report on a task: the plan reads the report from the history of that place.
  const both = save('with-task', '', 'both', CLOUD, WORK, 'T-003 is done', 'A report.', { tasks: [{ id: 'T-003', state: 'done' }] }); save('with-task', '', 'both', CLOUD, NOTE, 'A thought on top', 'Text.');
  const x = (await ws.listIdeas('with-task', 'with-task')).find((i) => i.scope === 'both'), r = await ws.deleteIdea('with-task', 'with-task', x);
  ok(r.reason === 'has-report' && existsSync(path.join(both, 'current.md')) && JSON.stringify(await ws.collectTaskReports('with-task', 'with-task')).includes('T-003'), 'a report beside an old idea: Delete stops, and the plan still has the report', r);
  // A CLAUDE.md that is there and cannot be read (here a folder) counts as a brain of the phone. An idea by its own name stays one.
  domain('unreadable'); save('unreadable', '', 'claude-idea-0a1b2c3d', CLOUD, NOTE, 'A thought behind a closed door', 'Text.'); save('unreadable', '', 'claude-code', MAC, WORK, 'The work', 'Work.', { harness: 'claude-code' });
  const md = path.join(DOMAINS, 'unreadable', 'CLAUDE.md'); rmSync(md); mkdirSync(md);
  const told = await Promise.all([{}, { scope: 'claude-idea-0a1b2c3d' }, { scope: 'claude-idea-0a1b2c3d', machine: CLOUD }].map((o) => getWorkingStateHandler({ project: 'unreadable', ...o }, storage)));
  ok(told.every((t) => !JSON.stringify(t).includes('closed door')) && (await ws.listIdeas('unreadable', 'unreadable')).length === 1, 'CLAUDE.md cannot be read: an idea is still in no reply to an agent', told);
}

console.log('\n§3a in the Trash and in trouble (the walk of 28 December)');
{
  const V = await import('../src/public/next/views/trash-list.js');
  domain('trash-flat');
  save('trash-flat', '', 'phone-note-idea-eb1aa444', CLOUD, NOTE, 'Ask for a balcony that gets the evening sun, not the morning one', 'Text.');
  save('trash-flat', '', 'phone-note', CLOUD, WORK, 'An older kind of idea', 'Saved by v4.25.0.');
  save('trash-flat', '', 'claude-code', MAC, WORK, 'The work', 'Work.', { harness: 'claude-code' });
  const list = await ws.listIdeas('trash-flat', 'trash-flat'), [named, plain] = list;
  const a = await ws.deleteIdea('trash-flat', 'trash-flat', named), b = await ws.deleteIdea('trash-flat', 'trash-flat', plain);
  const work = await ws.deleteWorkStream('trash-flat', 'trash-flat', 'claude-code', { confirm: 'claude-code' });
  const entries = (await T.listTrash()).entries, by = (id) => entries.find((e) => e.id === id);
  const ea = by(a.trashId), eb = by(b.trashId), ew = by(path.basename(work.trashPath));
  ok(ea.idea?.title === 'An idea from your phone · Ask for a balcony that gets the evening… · trash-flat' && eb.idea?.title === 'An idea from your phone · An older kind of idea · trash-flat' && !ew.idea, 'an idea is named by its own words and its project, one of v4.25.0 too; work is not', [ea.idea, eb.idea, ew.idea]);
  const html = V.trashRowHtml(ea, { nowMs: Date.now(), action: { kind: ea.kind, id: ea.id, mode: 'delete', confirmText: '' } });
  const seenText = html.replace(/<[^>]*>/g, ' ') + [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]).join(' ');
  ok(!/phone-note|eb1aa444/.test(seenText) && !/phone-note|eb1aa444/.test(V.trashPathsHtml({ entries: [ea], trashDir: '/t' })) && V.trashConfirmWord(ea) === 'idea', 'no code name on the screen, also not in the question of Delete forever', seenText);
  const dir = path.join(DOMAINS, 'trash-flat', 'state', 'phone-note-idea-eb1aa444'); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, '.DS_Store'), 'x');
  const undo = await T.restoreFromTrash('scopes', a.trashId);
  ok(undo.ok && undo.idea && (await ws.listIdeas('trash-flat', 'trash-flat')).length === 1 && !/phone-note/.test(V.trashRestoreOutcomeText(undo)), 'Undo is not stopped by what Finder left in the folder', undo);
  const gone = await ws.deleteIdea('trash-flat', 'trash-flat', plain);
  ok(gone.reason === 'unknown-idea' && gone.message === 'This idea is not here any more. Nothing was deleted.', 'an idea that is gone, its folder too: a plain sentence', gone);
  save('trash-flat', '', 'phone-note', CLOUD, WORK, 'Another idea in the same place', 'Text.');
  const taken = (await T.listTrash()).entries.find((e) => e.id === b.trashId), press = V.trashRestorePlan(taken);
  ok(taken.status === 'exists' && press.label === 'Restore' && !/phone-note/.test(taken.message + press.label), 'the place taken by another idea: Restore puts it beside, with no code name', [taken.message, press]);
  const no = await T.restoreFromTrash('scopes', b.trashId);
  ok(no.reason === 'exists' && !/phone-note/.test(no.message), 'and the refusal names none', no);
  const forever = await T.emptyTrashItem('scopes', b.trashId, { confirm: 'idea' });
  ok(forever.ok && V.trashDeleteOutcomeText(forever).startsWith('Deleted the idea forever'), 'Delete forever asks for the word idea', forever);
  const { ideaCard } = await import('../src/public/next/shared/delete-card.js');
  ok(ideaCard({ ...named, othersFollow: true }).others === true && ideaCard(named).others === false, 'the card says that other computers follow, when the server says so');
}

console.log('\n§3b two ideas under one name, by the real parts of Back up now');
{
  const { S, PLACE, openWorld } = await import('./test-helpers/cloud-home-world.mjs'), C = await import('../src/brain/config.js'), H = await import('../src/brain/cloud-home.js');
  __setUserDataDirOverride(null);
  for (const keepAll of [true, false]) {
    const w = await openWorld(path.join(TMP, 'world-' + keepAll)); __setUserDataDirOverride(w.env.CURATOR_TEST_USER_DATA_DIR);
    await w.own('shop', 'Shop', 'site'); await ws.createProject('shop', 'site'); w.settings({ domains: ['shop'] }); C.setKeepHandoffs(keepAll);
    const say = (text, ago, tasks) => w.add(S.note(text, { brain: 'home:shop', project: 'site', ago, args: { domain: 'shop', project: 'site', now_state: 'About ' + text, ...(tasks ? { tasks } : {}) } }));
    const list = async () => (await ws.listIdeas('shop', 'site')).map((x) => x.headline), all = () => ws.listIdeas('shop', 'site');
    await say('balcony', 9e6); await say('dog', 8e6); await w.press(); await say('garden', 7e6); await say('lake', 6e6); const r = await w.press();
    ok((await list()).join() === 'lake,garden,dog,balcony' && (await all()).every((x) => x.text.includes('About ' + x.headline) && x.earlier === 0) && r.dropped === 0, `keep all ${keepAll}: four ideas under one name are four, each with its text`, [await list(), r]);
    const [lake, , dog] = await all(), key = H.ideaKey('shop', 'site', lake); ok(await H.noteSeen({ copied: key }), 'one is copied');
    await say('lake', 5e6); await w.press();
    ok((await list()).join() === 'lake,garden,dog,balcony' && H.ideaKey('shop', 'site', (await all())[0]) === key && !!(await H.ideasSeen())[key]?.copied, 'the same words once more: no second idea, and copied stays copied', await list());
    ok((await ws.deleteIdea('shop', 'site', dog)).ok, 'one is deleted'); await say('sea', 4e6); await w.press(); await w.press();
    ok((await list()).join() === 'sea,lake,garden,balcony', 'the others stay, and it does not come back', await list());
    {
      const express = (await import('express')).default, app = express(); app.use(express.json()); app.use('/api/memory', (await import('../src/routes/memory.js')).default);
      const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); }), sea = (await all())[0], k = H.ideaKey('shop', 'site', sea); await H.noteSeen({ copied: k });
      const base = `http://127.0.0.1:${srv.address().port}`, press = (headers) => fetch(`${base}/api/memory/shop/site/ideas/${sea.scope}`, { method: 'DELETE', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ machine: sea.machine, at: sea.at }) });
      ok((await press({})).status === 403 && (await list())[0] === 'sea', 'Delete answers only the app’s own page'); const del = await press({ origin: base }); srv.close(); srv.closeAllConnections();
      await say('sea', 35e5); await w.press();
      ok(del.status === 200 && (await list())[0] === 'sea' && H.ideaKey('shop', 'site', (await all())[0]) === k && !(await H.ideasSeen())[k], 'deleted, then the same words again: a new idea, not one he has seen', [del.status, await list()]);
    }
    await say('T-001 is done', 3e6, [{ id: 'T-001', state: 'done' }]); await w.press();
    ok((await list()).length === 4 && existsSync(w.at(`shop/state/site/claude/${PLACE}/current.md`)), 'a report on a task takes no idea’s place, and keeps its scope', readdirSync(w.at('shop/state/site')));
  }
  {
    const w = await openWorld(path.join(TMP, 'world-plan')); __setUserDataDirOverride(w.env.CURATOR_TEST_USER_DATA_DIR);
    await w.own('shop', 'Shop', 'site'); await ws.createProject('shop', 'site'); w.settings({ domains: ['shop'] }); C.setKeepHandoffs(true);
    await w.add(S.note('sunflowers', { brain: 'home:shop', project: 'site', args: { domain: 'shop', project: 'site', now_state: 'x' } })); await w.press();
    await ws.saveWorkingState('shop', { project: 'site', scope: 'claude-code', harness: 'claude-code', headline: 'plans', nowState: 'x' });
    const o = await ws.setOrchestration('shop', 'site', { on: true, orchestrator: `claude-code/${ws.machineId()}`, expect: 0 });
    const plan = (by) => ws.saveSpec('shop', 'site', { scope: 'claude-code', harness: 'claude-code', baseVersion: 0, text: `# Spec: site\n\n## Goal\n\ng\n\n## Tasks\n\n- [ ] T-001 Prices | status: todo | by: ${by}\n` });
    const no = await plan('claude/cloud-ffffff-web'), yes = await plan(`claude/${PLACE}`);
    ok(o.ok && no.reason === 'invalid-assignee' && !no.message.includes(PLACE) && yes.ok, 'who only left ideas can still be given a task, and the refusal of another names nobody', { o, no, yes });
  }
  // What v4.25.0 left: two ideas laid over each other under the plain name, then reports push them out while he keeps only the latest.
  const w = await openWorld(path.join(TMP, 'world-old')); __setUserDataDirOverride(w.env.CURATOR_TEST_USER_DATA_DIR);
  await w.own('shop', 'Shop', 'site'); await ws.createProject('shop', 'site'); w.settings({ domains: ['shop'] }); C.setKeepHandoffs(false);
  const n = await w.add(S.note('old thought', { brain: 'home:shop', project: 'site', ago: 9e6, args: { domain: 'shop', project: 'site', now_state: 'Old words' } })); await w.press();
  const dir = w.at('shop/state/site'), own = readdirSync(dir).find((d) => ws.isIdeaScope(d)); renameSync(path.join(dir, own), path.join(dir, 'claude'));
  const led = w.at(`.curator/cloud-saves/${w.me}.jsonl`); const { ledgerLine } = await import('../src/brain/cloud-ledger.js'); writeFileSync(led, readFileSync(led, 'utf8').trim().split('\n').map((l) => { const { v, mark, ...o } = JSON.parse(l.replaceAll(own, 'claude')); return ledgerLine(o); }).join(''));
  for (const [i, ago] of [[1, 8e6], [2, 7e6]]) await w.add(S.note(`T-00${i} is done`, { brain: 'home:shop', project: 'site', ago, args: { domain: 'shop', project: 'site', tasks: [{ id: `T-00${i}`, state: 'done' }] } }));
  await w.press(); const kept = w.at('.curator/cloud-saves/kept'), texts = existsSync(kept) ? readdirSync(kept).map((f) => readFileSync(path.join(kept, f), 'utf8')).join('\n') : '';
  ok(texts.includes('Old words') && !readFileSync(led, 'utf8').includes('"by-setting"'), 'an idea of v4.25.0 that reports push out: its text is kept, also on “only the latest”', { n, texts, led: readFileSync(led, 'utf8') });
  C.setKeepHandoffs(true); __setUserDataDirOverride(path.join(TMP, 'user')); __setDomainsDirOverride(DOMAINS);
}

console.log('\n§4 the card');
const now = Date.parse('2026-12-28T18:00:00.000Z'), one = (k, at, o = {}) => ({ key: k, app: 'Claude', at, headline: 'Idea ' + k, text: 'Text ' + k + '.', copied: null, earlier: 0, unseen: true, ...o });
const m = (list, ui = {}) => ({ list, ui: { all: false, open: null, ...ui }, now });
const h1 = I.ideasHtml(m([one('a', NOTE)]), { primary: true });
ok(h1.includes('An idea from your phone') && h1.includes('no agent has seen it') && /data-kit-btn="primary"[^>]*>(?:<[^>]*>)*Give it to my agent/.test(h1), 'one idea: its heading, that nobody has seen it, the one filled press');
const four = [one('a', '2026-12-25T10:00:00.000Z'), one('b', '2026-12-28T10:00:00.000Z', { copied: '2026-12-28T17:00:00.000Z' }), one('c', '2026-12-27T10:00:00.000Z'), one('d', '2026-12-26T10:00:00.000Z')];
ok(I.inOrder(four).map((x) => x.key).join('') === 'cdab', 'newest first; what was copied stands below the rest');
const h4 = I.ideasHtml(m(four), { primary: true }), hAll = I.ideasHtml(m(four, { all: true }), { primary: true });
ok((h4.match(/data-idea-row/g) || []).length === I.IDEAS_SHOWN && h4.includes('Show 2 more ideas') && (hAll.match(/data-idea-row/g) || []).length === 4, 'few on the page, the rest one press away, with their number');
ok(/copied today/.test(hAll) && hAll.includes('Give it again') && (hAll.match(/data-kit-btn="primary"/g) || []).length === 1, 'a copied one is quiet: said, no filled press, still there to give or delete');
const { ideaCard, deleteCardHtml } = await import('../src/public/next/shared/delete-card.js'), dc = deleteCardHtml(ideaCard(one('a', NOTE, { earlier: 2, headline: '<b>x' }), now));
ok(dc.includes('Delete this idea?') && dc.includes('with 2 earlier under this name') && dc.includes('&lt;b&gt;x') && !/Stays/.test(dc) && /aria-haspopup="dialog"/.test(h1), 'Delete opens the one delete card, which says when earlier ones go along');
ok(I.ideasHtml(m([one('a', NOTE, { headline: '<img src=x>' })])).includes('&lt;img'), 'its words are text, never markup');
ok(I.ideasHtml(m([])) === '' && I.ideasHtml(null) === '', 'without one, nothing');

{
  const said = (x) => I.ideasHtml(m([x])).includes('no agent has seen it');
  ok(said(one('a', NOTE, { unseen: true })) && !said(one('a', NOTE, { unseen: false })) && !said(one('a', NOTE, { unseen: undefined })), '“no agent has seen it” only where that is certain');
  const express = (await import('express')).default, app = express(); app.use('/api/memory', (await import('../src/routes/memory.js')).default);
  domain('two-ages'); save('two-ages', '', 'phone-note', CLOUD, WORK, 'From v4.25.0', 'Old.'); save('two-ages', '', 'phone-note-idea-0a1b2c3d', CLOUD, NOTE, 'From this version', 'New.');
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); }), d = await fetch(`http://127.0.0.1:${srv.address().port}/api/memory/two-ages/two-ages`).then((r) => r.json()); srv.close(); srv.closeAllConnections();
  ok(JSON.stringify((d.ideas || []).map((x) => [x.headline, x.unseen])) === '[["From this version",true],["From v4.25.0",false]]', 'an idea that came home before this version: the page is not told that nobody saw it', d.ideas);
}

console.log('\n§5 Continue');
const long = one('a', NOTE, { text: 'x'.repeat(CM.OWN_MAX + 5) });
ok(I.ideaWords({ headline: 'Ask for a balcony', text: '## Where things stand\n\nIt matters.\n\n## Next steps\n\n- Write' }) === 'Ask for a balcony. It matters.\n- Write', 'the whole idea in one text, without its headings', I.ideaWords({ headline: 'Ask for a balcony', text: '## Where things stand\n\nIt matters.\n\n## Next steps\n\n- Write' }));
ok(I.tooLong(long) && I.ideasHtml(m([long])).includes('characters fit into the message'), 'what does not fit is said');
const f = { project: 'holiday-flat', domain: 'holiday-flat', agents: [{ id: 'claude-code', name: 'Claude' }], waiting: [], last: null };
ok(P.continueBody({ facts: f, what: 'own', own: 'Ask for a balcony.', project: 'holiday-flat' }).includes('>Ask for a balcony.</textarea>') && CM.continueWords(f, 'own', 'Ask for a balcony.').includes('What I want now: Ask for a balcony.'), 'the words stand under Something else… and in what is copied');
console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);

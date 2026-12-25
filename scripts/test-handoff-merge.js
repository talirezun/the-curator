#!/usr/bin/env node
/**
 * test-handoff-merge.js — OFFLINE (v4.24.1): THE KEPT HANDOFFS AND BACKUP, on two computers with real git (backup-world.mjs).
 *
 *   §1 a deletion on one computer, a save on the other: the deleted texts never come back, the new one stays, both orders
 *   §2 deleted on both; one save cut out; a word blacked out; the same file on both at the first connect
 *   §3 git takes one day for another that reads like it: no text in the wrong day, none back
 *   §4 a stopped merge, a save after the stop, the press that finishes it
 *   §5 a project renamed on one computer, saved into on the other under its old name; the Trash and back
 *   §6 six files ask first, in words; the rule itself: symmetric, nothing invented
 *   §7 a save while git writes the files of a merge, also when the app stopped in it: in the file, once
 *   §8 the domain's own days and a project's; a person's own notes named like a day; what was taken out after a stop
 */
import { rm, readFile, writeFile, appendFile, readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { openBackupWorld } from './test-helpers/backup-world.mjs';

const W = await openBackupWorld('handoff-merge-');
const { WS, T, sync, ok, eq, section, git, at, press, save, P, text, show, machineOf, mergeHead, world } = W;
const F = await import('../src/brain/handoff-format.js');
const R = await import('../src/brain/sync-records.js');

const dirOf = (project) => `state/${project}/handoffs`;
const files = async (m, project = 'lumina') => { try { return (await readdir(P(m, dirOf(project)))).sort(); } catch { return []; } };
/** The day file `who` writes into. */
const fileOf = (who, project = 'lumina') => `${dirOf(project)}/${F.dayName(new Date().toISOString(), 'agent', machineOf(who))}`;
const heads = async (m, rel) => { const t = await text(m, rel); return t === null ? null : [...F.readDay(t).values()].map((x) => (/^> (.+)$/m.exec(x) || [])[1]); };
const inGit = (m, rev, rel) => { const t = show(m, rev, rel); return t === null ? null : [...F.readDay(t).values()].map((x) => (/^> (.+)$/m.exec(x) || [])[1]); };
const settled = async (...ms) => { for (let i = 0; i < 2; i++) for (const m of ms) { const r = await press(m); if (!r.ok) return r; } return { ok: true }; };
/** A world where B has saved B1, B2 into its day file and both computers hold it. */
async function shared() {
  const { A, B } = await world();
  at(B); await save('lumina', 'B1'); await save('lumina', 'B2');
  const r = await settled(B, A);
  if (!r.ok) throw r.err;
  return { A, B, rel: fileOf(B) };
}

try {
  section('§0 what a save leaves');
  {
    const { A, B, rel } = await shared();
    eq('B’s day file is on both computers and on GitHub', [(await heads(B, rel)).slice(-2), (await heads(A, rel)).slice(-2), inGit(A, 'origin/main', rel).slice(-2)], [['B1', 'B2'], ['B1', 'B2'], ['B1', 'B2']]);
    at(B); const one = await readFile(P(B, `state/lumina/one/${machineOf(B)}/current.md`), 'utf8');
    ok('★ its last text is current.md, byte for byte', [...F.readDay(await text(B, rel)).values()].pop() === one);
    ok('the headline says that the text is there', /"kept":true/.test((await text(B, `state/lumina/one/${machineOf(B)}/journal.jsonl`)).trim().split('\n').pop()));
  }

  section('§1 deleted here, saved there');
  for (const first of ['A', 'B']) {
    const { A, B, rel } = await shared();
    await rm(P(A, rel));
    at(B); await save('lumina', 'B3 after');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    ok(`(${first} presses first) both back up`, r.ok, r.err && r.err.message);
    eq(`★ (${first} first) only the save made after stays, on both and on GitHub`, [await heads(A, rel), await heads(B, rel), inGit(A, 'origin/main', rel)], [['B3 after'], ['B3 after'], ['B3 after']]);
    ok(`(${first} first) both hold the same bytes`, (await text(A, rel)) === (await text(B, rel)));
    ok(`(${first} first) nothing beside it`, (await files(A)).every((n) => !/kept-/.test(n)), await files(A));
    ok(`(${first} first) the headlines all stay`, /B1/.test(await text(A, `state/lumina/one/${machineOf(B)}/journal.jsonl`)));
  }
  {
    // Deleted here, unchanged there: gone everywhere, and the next save begins a new file.
    const { A, B, rel } = await shared();
    await rm(P(A, rel)); await settled(A, B);
    eq('deleted here, untouched there: gone on both', [await heads(A, rel), await heads(B, rel)], [null, null]);
    at(B); await save('lumina', 'B9'); await settled(B, A);
    eq('and the next save makes a new file with itself alone', await heads(A, rel), ['B9']);
  }

  for (const first of ['A', 'B']) {
    // Texts whose last letters end in the byte A0 (à, Š), through a real merge.
    const { A, B, rel } = await shared();
    const say = async (m, w, scope) => { at(m); await new Promise((r) => setTimeout(r, 15)); await WS.saveWorkingState('dom', { project: 'lumina', scope, headline: w, nowState: 'Žaba čez cesto. '.repeat(40) + w, nextSteps: [w] }); return readFile(P(m, `state/lumina/${scope}/${machineOf(m)}/current.md`), 'utf8'); };
    const t = await text(A, rel); await writeFile(P(A, rel), t.replace(/B1 was here/g, 'Š was here'));
    const one = await say(B, 'konec s črko Š', 'one'); const two = await say(B, 'voilà', 'two');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    const got = [await text(A, rel), await text(B, rel)]; const all = [...F.readDay(got[0]).values()];
    ok(`★ (${first} first) à and Š at a text’s end survive a merge with an edit from the other computer`, r.ok && got[0] === got[1] && all.includes(one) && all.includes(two) && /Š was here/.test(got[0]) && !/\ufffd/.test(got[0]), [r.err && r.err.message, all.map((x) => x.slice(-30))]);
  }

  section('§2 the other shapes');
  for (const first of ['A', 'B']) {
    const { A, B, rel } = await shared();
    await rm(P(A, rel)); await rm(P(B, rel));
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    eq(`(${first} first) deleted on both: gone`, [r.ok, await heads(A, rel), await heads(B, rel)], [true, null, null]);
  }
  for (const first of ['A', 'B']) {
    const { A, B, rel } = await shared();
    // A blacks a word out of B1 and cuts B2; B saves on.
    const t = await text(A, rel); const cut = t.indexOf('\n<!-- handoff', t.indexOf('> B2') - 400);
    await writeFile(P(A, rel), t.slice(0, cut).replace(/B1 was here/g, 'XX was here'));
    at(B); await save('lumina', 'B3');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    const b = await text(B, rel);
    ok(`★ (${first} first) a word blacked out stays out, a save cut out stays out, the new one is there`, r.ok && !/B1 was here/.test(b) && /XX was here/.test(b) && !/> B2/.test(b) && /> B3/.test(b), await heads(B, rel));
    ok(`(${first} first) the same on the other computer`, b === await text(A, rel));
  }

  {
    // The first connect of a computer that already holds an own copy of the same day: both are joined, none lost.
    const { A, B, rel } = await shared();
    const remote = JSON.parse(await readFile(B.cfg, 'utf8')).repoUrl; const t = await text(B, rel); const d = F.splitDay(t);
    await rm(B.gitDir, { recursive: true }); await rm(B.cfg);
    await writeFile(P(B, rel), d.pre + d.blocks.slice(0, -1).map((b) => b.raw).join('') + F.daySave('2026-01-01T00:00:00Z', '> only on B\n'));
    at(B); let err = null; try { await sync.setup(pathToFileURL(remote).href, 't', 'merge'); } catch (e) { err = e; }
    const h = await heads(B, rel) || [];
    ok('★ the first connect joins two copies of a day: every save of both, once', !err && h.includes('only on B') && h.filter((x) => x === 'B2').length === 1 && h.length === d.blocks.length + 1, [err && err.message, h.join()].join(' | '));
    const r = await settled(B, A); ok('and the other computer gets it', r.ok && (await heads(A, rel)).includes('only on B'), r.err && r.err.message);
  }

  section('§3 a day that reads like another');
  for (const first of ['A', 'B']) {
    const { A, B, rel } = await shared();
    // A tidies the day away; a file of another day that is nearly the same is new there. git: "renamed".
    const other = rel.replace(/\d{4}-\d{2}-\d{2}/, '2026-01-02');
    await writeFile(P(A, other), (await text(A, rel)).replace('B2 was here. B2', 'B2 was here! B2')); await rm(P(A, rel));
    at(B); await save('lumina', 'B3 of today');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    ok(`(${first} first) both back up`, r.ok, r.err && r.err.message);
    ok(`★ (${first} first) today’s save is not in the other day`, !/B3 of today/.test((await text(A, other)) || 'B3 of today') && !/B3 of today/.test((await text(B, other)) || 'B3 of today'), await heads(A, other));
    eq(`★ (${first} first) it is in its own day, alone`, [await heads(A, rel), await heads(B, rel)], [['B3 of today'], ['B3 of today']]);
  }

  section('§4 a stopped merge');
  {
    const { A, B, rel } = await shared();
    await rm(P(A, rel)); await press(A);
    at(B); await save('lumina', 'B3');
    git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false;
    try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stopped = true; }
    ok('(git stops on it: deleted there, changed here)', stopped && mergeHead(B));
    at(B); await save('lumina', 'B4 after the stop');
    const r = await press(B);
    ok('★ the next press finishes it', r.ok && !mergeHead(B), r.err && r.err.message);
    await settled(A, B);
    eq('★ what was saved after the deletion and after the stop is there, the deleted is not', [await heads(A, rel), await heads(B, rel)], [['B3', 'B4 after the stop'], ['B3', 'B4 after the stop']]);
  }

  section('§5 rename and Trash');
  for (const first of ['A', 'B']) {
    const { A, B, rel } = await shared();
    at(A); ok('A renamed the project', (await WS.renameProject('dom', 'lumina', 'aurora')).ok);
    at(B); await save('lumina', 'B3 under the old name');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    ok(`(${first} first) both back up`, r.ok, r.err && r.err.message);
    const nw = rel.replace('/lumina/', '/aurora/');
    eq(`★ (${first} first) one project holds every text`, [await heads(A, nw), await heads(B, nw)].map((x) => (x || []).slice(-3)), [['B1', 'B2', 'B3 under the old name'], ['B1', 'B2', 'B3 under the old name']]);
    ok(`(${first} first) and nothing is left under the old name`, !existsSync(P(A, 'state/lumina')) && !existsSync(P(B, 'state/lumina')), [await files(A), await files(B)].join('|'));
  }
  {
    // Eight past days and today's: a rename moves them all, and the other computer, which saved meanwhile, is asked nothing.
    const { A, B, rel } = await shared();
    for (let d = 1; d <= 8; d++) await writeFile(P(B, `${dirOf('lumina')}/2026-01-0${d}_agent_${machineOf(B)}.md`), F.dayTitle(`2026-01-0${d}T10:00:00Z`, 'An agent', 'x') + F.daySave(`2026-01-0${d}T10:00:00Z`, 'text ' + d + '\n'));
    await settled(B, A);
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await press(A);
    at(B); for (let i = 0; i < 2; i++) await appendFile(P(B, `${dirOf('lumina')}/2026-01-0${i + 1}_agent_${machineOf(B)}.md`), F.daySave(`2026-01-0${i + 1}T11:00:00Z`, 'later ' + i + '\n'));
    await save('lumina', 'B3 while it was renamed');
    let asked = null; try { await sync.sync({}); } catch (e) { asked = e; }
    ok('★ a renamed project with many days asks nothing where one saved on', !asked, asked && asked.message);
    await settled(B, A);
    const nw = (r) => r.replace('/lumina/', '/aurora/');
    ok('…and every day and every later save is there', (await files(A, 'aurora')).length === (await files(B, 'aurora')).length && (await files(B, 'aurora')).length >= 9 && /later 1/.test(await text(A, `state/aurora/handoffs/2026-01-02_agent_${machineOf(B)}.md`)) && (await heads(A, nw(rel))).includes('B3 while it was renamed'), await files(B, 'aurora'));
  }
  for (const first of ['A', 'B']) {
    // The same new name on both computers, a save on each since.
    const { A, B, rel } = await shared();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'A after the rename', 'new-a');
    at(B); await WS.renameProject('dom', 'lumina', 'aurora'); await save('aurora', 'B3 after the rename', 'new-b');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    const nw = rel.replace('/lumina/', '/aurora/'); const na = fileOf(A, 'aurora');
    ok(`★ (${first} first) renamed alike on both: every text of both is there`, r.ok && [A, B].every((m) => existsSync(P(m, nw)) && existsSync(P(m, na))) && (await heads(A, nw)).slice(-3).join() === 'B1,B2,B3 after the rename' && (await heads(B, na)).slice(-1)[0] === 'A after the rename' && (await heads(B, na)).length > 1, [r.err && r.err.message, await heads(A, nw), await heads(B, na)].join(' | '));
  }
  {
    // A folder left under the old name (it came with an older version): its day files join the project, save by save.
    const { A, rel } = await shared();
    at(A); await WS.renameProject('dom', 'lumina', 'aurora');
    const nw = rel.replace('/lumina/', '/aurora/'); const all = await text(A, nw); const d = F.splitDay(all);
    await mkdir(P(A, dirOf('lumina')), { recursive: true });
    await writeFile(P(A, rel), d.pre + d.blocks.slice(-1).map((b) => b.raw).join('') + F.daySave('2026-01-01T00:00:00Z', '> only there\n'));
    await writeFile(P(A, `${dirOf('lumina')}/2026-03-03_agent_x.md`), 'T\n' + F.daySave('2026-03-03T10:00:00Z', '> another day\n'));
    const N = await import('../src/brain/project-names.js'); at(A); await N.settleFormerNames();
    const h = await heads(A, nw);
    ok('★ what was left under a former name joins, each save once', h.includes('only there') && h.filter((x) => x === 'B2').length === 1 && h.length === d.blocks.length + 1 && (await files(A, 'aurora')).includes('2026-03-03_agent_x.md') && !existsSync(P(A, 'state/lumina')), [h.join(), await files(A), await files(A, 'aurora')].join(' | '));
  }
  {
    // The same, and an agent adds a save under the old name while the two files become one.
    const { A, rel } = await shared(); const K = await import('../src/brain/handoff-files.js'); const N = await import('../src/brain/project-names.js');
    at(A); await WS.renameProject('dom', 'lumina', 'aurora'); const nw = rel.replace('/lumina/', '/aurora/');
    await mkdir(P(A, dirOf('lumina')), { recursive: true }); await writeFile(P(A, rel), await text(A, nw) + F.daySave('2026-01-04T00:00:00Z', '> one more\n'));
    let late = null;
    K.__setHandoffFilesForTest({ hook: async (step) => { if (step !== 'computed' || late) return; late = true; late = await K.keepHandoff({ resolve: (x) => WS.resolveInsideState('dom', x), prefix: 'lumina/', name: path.basename(rel), title: { label: 'An agent', machine: 'm' }, savedAt: '2026-01-05T00:00:00Z', doc: '> in between\n' }); } });
    await N.settleFormerNames(); K.__setHandoffFilesForTest(); await N.settleFormerNames();
    ok('★ a save that arrives while two files become one is not lost', late && late.kept === true && (await heads(A, nw)).filter((x) => x === 'in between').length === 1, [JSON.stringify(late), (await heads(A, nw)).join(), await files(A)].join(' | '));
  }
  {
    const { A, B, rel } = await shared();
    at(A); ok('to the Trash', (await WS.deleteProject('dom', 'lumina', { confirm: 'lumina' })).ok && !(await files(A)).length);
    const e = (await T.listTrash()).entries.find((x) => x.kind === 'projects');
    ok('and back, with its kept handoffs', (await T.restoreFromTrash(e.kind, e.id, {})).ok && (await heads(A, rel)).includes('B2'));
    ok('(B is as it was)', (await heads(B, rel)).includes('B2'));
  }

  section('§6 the question, and the rule itself');
  {
    const { A, B } = await shared();
    await mkdir(P(A, dirOf('lumina')), { recursive: true });
    for (let d = 1; d <= 7; d++) await writeFile(P(A, `${dirOf('lumina')}/2026-02-0${d}_agent_${machineOf(A)}.md`), F.dayTitle(`2026-02-0${d}T10:00:00Z`, 'An agent', 'x') + F.daySave(`2026-02-0${d}T10:00:00Z`, 'text ' + d));
    await settled(A, B);
    for (let d = 1; d <= 7; d++) await rm(P(A, `${dirOf('lumina')}/2026-02-0${d}_agent_${machineOf(A)}.md`));
    at(A); let asked = null;
    try { await sync.sync({}); } catch (e) { asked = e; }
    ok('★ seven files gone ask first, and say what they are', asked && asked.curatorSyncCode === 'sync-deletions-need-confirm' && /7 files with handoffs \(7 days\)/.test(asked.message), asked && asked.message);
    await press(A);
    at(B); let there = null;
    try { await sync.sync({}); } catch (e) { there = e; }
    ok('★ and the other computer asks too', there && there.curatorSyncCode === 'sync-pull-deletions-need-confirm' && /with handoffs/.test(there.message), there && there.message);
  }
  {
    const S = (h, x) => F.daySave(`2026-12-24T${String(h).padStart(2, '0')}:00:00.000Z`, '# W\n' + x);
    const title = F.dayTitle('2026-12-24T12:00:00Z', 'Claude', 'm-1'); const B = (x) => (x === null ? null : Buffer.from(x));
    const m = (b, o, t) => { const r = R.mergeHandoffFile(B(b), B(o), B(t)); return r && r.toString(); };
    // Every way three sides of up to three saves can differ: the same answer from both computers, and each save by the plain rule.
    const sets = []; for (let i = 0; i < 8; i++) sets.push([1, 2, 3].filter((x) => i & (1 << (x - 1))));
    const file = (s) => (s === null ? null : title + s.map((x) => S(x, 'save ' + x)).join(''));
    let bad = 0; let n = 0;
    for (const b of [null, ...sets]) for (const o of [null, ...sets]) for (const t of [null, ...sets]) {
      n++;
      const r = m(file(b), file(o), file(t)); const back = m(file(b), file(t), file(o));
      const has = (s, x) => !!s && s.includes(x);
      const want = [1, 2, 3].filter((x) => (has(b, x) ? has(o, x) && has(t, x) : has(o, x) || has(t, x)));
      const got = r === null ? [] : [...F.readDay(r).keys()].map((ms) => new Date(ms).getUTCHours());
      if (r !== back || JSON.stringify(got) !== JSON.stringify(want) || (r === null) !== (want.length === 0)) bad++;
    }
    ok(`★ ${n} combinations: the same bytes from both sides, a save stays exactly when nobody removed it`, bad === 0, bad);
    const crlf = m(file([1, 2]), file([1, 2]).replace(/\n/g, '\r\n'), file([1, 2, 3]));
    ok('an editor’s line endings are no change of a save', F.readDay(crlf).size === 3, crlf);
    ok('two different edits of one save: both stay', /edit A/.test(m(file([1]), title + S(1, 'edit A'), title + S(1, 'edit B'))) && /edit B/.test(m(file([1]), title + S(1, 'edit A'), title + S(1, 'edit B'))));
    eq('only a day file gets this rule', ['d/state/p/handoffs/2026-12-24_a_b.md', 'd/state/handoffs/2026-12-24_a_b.md', 'd/state/p/handoffs/notes.md', 'd/state/p/handoffs/2026-12-24_a_b.md.kept-x', 'd/wiki/handoffs/2026-12-24_a_b.md', 'd/state/p/q/handoffs/2026-12-24_a_b.md'].map(R.recordKind), ['handoffs', 'handoffs', null, null, null, null]);
  }
  section('§7 a save while git writes the files');
  /** Git writes `dom/aaa-slow.md` first and waits there: it has looked at every file and exchanged none of the later ones. */
  async function slowMerge(A, B, during) {
    const flag = path.join(W.ROOT, `flag-${Math.random().toString(16).slice(2)}`).replace(/\\/g, '/');
    await writeFile(P(A, 'aaa-slow.md'), 'slow ' + flag); const a = await press(A); if (!a.ok) throw a.err;
    await mkdir(path.join(B.gitDir, 'info'), { recursive: true }); await writeFile(path.join(B.gitDir, 'info/attributes'), 'dom/aaa-slow.md filter=slow\n');
    git(B, 'config', 'filter.slow.smudge', `touch '${flag}.here'; n=0; while [ ! -f '${flag}.go' ] && [ $n -lt 400 ]; do sleep 0.05; n=$((n+1)); done; cat`);
    const p = press(B); let there = false;
    for (let i = 0; i < 600 && !(there = existsSync(flag + '.here')); i++) await W.sleep(20);
    if (there) await during();
    await writeFile(flag + '.go', ''); const r = await p;
    return { there, r };
  }
  const isKept = async (m, who, project = 'lumina') => (await text(m, `state/${project}/one/${machineOf(m)}/journal.jsonl`)).split('\n').filter((l) => l.includes(`"${who}"`)).map((l) => JSON.parse(l).kept).join();
  const held = (m) => existsSync(path.join(m.gitDir, 'curator-held'));
  for (const noLinks of [false, true]) {
    const { A, B, rel } = await shared(); const K = await import('../src/brain/handoff-files.js'); K.__setHandoffFilesForTest({ noLinks });
    await writeFile(P(A, rel), (await text(A, rel)).replace(/B1 was here/g, 'XX was here'));
    const { there, r } = await slowMerge(A, B, () => save('lumina', 'B3 during the merge')); K.__setHandoffFilesForTest();
    const how = noLinks ? '(a disk without links) ' : '';
    ok(`${how}(the save fell into the merge and says that it is kept)`, there && r.ok && (await isKept(B, 'B3 during the merge')) === 'true', [there, r.err && r.err.message]);
    await settled(B, A);
    // Windows cannot hold a file there: the save made in that moment is only the latest handoff. Everything else is whole.
    const lost = noLinks && process.platform === 'win32';
    const all = lost ? ['B one', 'B1', 'B2'] : ['B1', 'B2', 'B3 during the merge'];
    eq(`★ ${how}${lost ? 'known on Windows: the text of that moment is not in the file, every other is' : 'its text is in the file, once'}, on both; the word blacked out stays out`, [(await heads(B, rel)).slice(-3), (await heads(A, rel)).slice(-3), /B1 was here/.test(await text(B, rel))], [all, all, false]);
    ok(`${how}nothing is left beside it`, !held(B) && (await files(B)).every((n) => F.parseDayName(n)), await files(B));
  }
  {
    // Both computers changed it: the settle step joins the file after git, the save in between stays.
    const { A, B, rel } = await shared();
    await writeFile(P(A, rel), (await text(A, rel)).replace(/B1 was here/g, 'XX was here')); at(B); await save('lumina', 'B3 before');
    const { there, r } = await slowMerge(A, B, () => save('lumina', 'B4 during')); await settled(B, A);
    eq('★ changed on both, and a save during it: all there once', [there && r.ok, (await heads(B, rel)).slice(-4), await text(A, rel) === await text(B, rel), held(B)], [true, ['B1', 'B2', 'B3 before', 'B4 during'], true, false]);
  }
  {
    // Nothing of the file is touched by the merge: no copy, no second look.
    const { A, B, rel } = await shared();
    const { r } = await slowMerge(A, B, () => save('lumina', 'B3 beside it')); await settled(B, A);
    eq('a merge that leaves the file alone: there once', [r.ok, (await heads(A, rel)).slice(-1), held(B)], [true, ['B3 beside it'], false]);
  }
  for (const gone of [false, true]) {
    // The app stopped after git had exchanged the file and before it looked again. (gone: git had only taken the old file away.)
    const { A, B, rel } = await shared(); const K = await import('../src/brain/handoff-files.js');
    at(B); const abs = P(B, rel); const before = await readFile(abs);
    if (K.holdDays) await K.holdDays(B.gitDir, B.domains, [{ file: `dom/${rel}`, to: null }]);
    await save('lumina', 'B3 and the app stopped');
    await rm(abs); if (!gone) await writeFile(abs, before);
    const r = await settled(B, A);
    ok(`★ the app stopped in the middle${gone ? ', the file gone' : ''}: the next backup puts the text back`, r.ok && (await heads(B, rel) || []).filter((x) => x === 'B3 and the app stopped').length === 1 && (await heads(A, rel) || []).includes('B3 and the app stopped') && !held(B), [r.err && r.err.message, await heads(B, rel)]);
    const once = await text(B, rel); await settled(B, A); ok('…once, also after the next ones', (await text(B, rel)) === once);
  }

  section('§8 the second audit');
  for (const first of ['A', 'B']) {
    // One agent, one day, in the domain's own project and then in atlas: two files of one name, that read alike.
    const { A, B } = await world(); at(B); const own = `state/handoffs/${F.dayName(new Date().toISOString(), 'agent', machineOf(B))}`; const atlas = fileOf(B, 'atlas');
    const body = 'The same long words of one day’s work. '.repeat(300);
    const add = (o, project, h) => WS.saveWorkingState('dom', { ...(project ? { project } : {}), scope: 'one', headline: h, nowState: body, nextSteps: [h] });
    await add({}, null, 'own 1'); let r = await settled(B, A); if (!r.ok) throw r.err;
    await writeFile(P(A, own), (await text(A, own)).replace('own 1', 'own X'));   // a word taken out on A
    at(B); await rm(P(B, own)); await W.sleep(15); await add({}, 'atlas', 'atlas 1');
    r = await settled(...(first === 'A' ? [A, B] : [B, A]));
    eq(`★ (${first} first) a text of the domain’s own project does not land in another project’s day`, [r.ok, await heads(A, atlas), await heads(B, atlas)], [true, ['atlas 1'], ['atlas 1']]);
  }
  for (const first of ['A', 'B']) {
    // A person's own notes, named like a day file.
    const { A, B } = await shared(); const n = `${dirOf('lumina')}/2026-01-05_meeting_notes.md`;
    await writeFile(P(A, n), 'Notes\n\nline\n'); await settled(A, B);
    await writeFile(P(A, n), 'Notes\n\nline of A\n'); await writeFile(P(B, n), 'Notes\n\nline of B, a longer one\n');
    const r = await settled(...(first === 'A' ? [A, B] : [B, A])); const all = async (m) => (await Promise.all((await files(m)).filter((x) => x.includes('meeting')).map((x) => text(m, `${dirOf('lumina')}/${x}`)))).join('');
    ok(`★ (${first} first) a person’s own notes changed on both: both texts are there, one beside the other`, r.ok && [await all(A), await all(B)].every((t) => /line of A/.test(t) && /line of B/.test(t)) && (await files(A)).filter((x) => /meeting.*kept-/.test(x)).length === 1, [r.err && r.err.message, await files(A), await all(A)]);
  }
  {
    // The same notes at a first connect: never away.
    const { B } = await shared(); const n = `${dirOf('lumina')}/2026-01-05_meeting_notes.md`; await writeFile(P(B, n), 'Notes there\n'); await press(B);
    const remote = JSON.parse(await readFile(B.cfg, 'utf8')).repoUrl; await rm(B.gitDir, { recursive: true }); await rm(B.cfg); await writeFile(P(B, n), 'Notes here, longer\n');
    at(B); let err = null; try { await sync.setup(pathToFileURL(remote).href, 't', 'merge'); } catch (e) { err = e; }
    ok('★ at the first connect a person’s notes stay', !err && /Notes here/.test(await text(B, n) || ''), [err && err.message, await text(B, n)]);
  }
  {
    // And where a former project name joins.
    const { A } = await shared(); const N = await import('../src/brain/project-names.js'); at(A); await WS.renameProject('dom', 'lumina', 'aurora');
    const n = '2026-01-05_meeting_notes.md'; await mkdir(P(A, dirOf('lumina')), { recursive: true }); await writeFile(P(A, `${dirOf('lumina')}/${n}`), 'Notes old\n'); await writeFile(P(A, `${dirOf('aurora')}/${n}`), 'Notes new, longer\n');
    await N.settleFormerNames(); const l = (await files(A, 'aurora')).filter((x) => x.includes('meeting')); const t = (await Promise.all(l.map((x) => text(A, `${dirOf('aurora')}/${x}`)))).join('');
    ok('★ notes of one name under a former project name: both stay', /Notes old/.test(t) && /Notes new/.test(t), [l, t]);
  }
  /** B's merge stops half-way: a file deleted on A and changed on B. */
  async function stoppedOn(aDoes, bDoes = async () => {}) {
    const { A, B, rel } = await shared(); await aDoes(A, rel); await press(A);
    at(B); await save('lumina', 'B3'); await bDoes(B); git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false; try { git(B, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stopped = true; }
    ok('(git stops)', stopped && mergeHead(B)); at(B);
    return { A, B, rel };
  }
  {
    const { A, B, rel } = await stoppedOn((a, r) => rm(P(a, r)));
    await rm(P(B, rel)); const r = await settled(B, A);
    eq('★ deleted while a merge stood stopped: stays deleted, on both and on GitHub', [r.ok, await heads(A, rel), await heads(B, rel), inGit(A, 'origin/main', rel)], [true, null, null, null]);
  }
  {
    const { A, B, rel } = await stoppedOn((a, r) => rm(P(a, r)));
    await writeFile(P(B, rel), (await text(B, rel)).replace(/B3 was here/g, 'YY was here')); await save('lumina', 'B4 after the stop');
    const r = await settled(B, A); const t = [await text(A, rel), await text(B, rel), show(A, 'origin/main', rel)];
    ok('★ a word blacked out while a merge stood stopped stays out, on both and in the backup’s file; the save after it is there', r.ok && t.every((x) => /YY was here/.test(x) && !/B3 was here/.test(x) && /B4 after the stop/.test(x) && !/B1 was here/.test(x)), [r.err && r.err.message, await heads(A, rel), await heads(B, rel)]);
  }
  for (const [name, record] of [['', true], [' (an older git that wrote no record of the stop)', false]]) {
    // The stop is on another file: git had joined the day file by itself. Where the two changes touch, git's join has dropped B3.
    for (const touch of [false, true]) {
      const { A, B, rel } = await stoppedOn(async (a, r) => {
        const t = await text(a, r); const at2 = t.lastIndexOf('B2 was here');
        await writeFile(P(a, r), touch ? t.slice(0, at2) + 'A2 was here' + t.slice(at2 + 11) : t.replace('B1 was here', 'A1 was here'));
        await rm(P(a, 'wiki/entities/beta.md'));
      }, (b) => writeFile(P(b, 'wiki/entities/beta.md'), 'changed here\n'));
      if (!record) await rm(path.join(B.gitDir, 'AUTO_MERGE'), { force: true });
      if (!touch && record) await writeFile(P(B, rel), (await text(B, rel)).replace(/B3 was here/g, 'YY was here'));
      await save('lumina', 'B4 after the stop'); const r = await settled(B, A); const t = [await text(A, rel), await text(B, rel)];
      const h = (await heads(A, rel) || []).slice(-4);
      ok(`★ stopped on another file, ${touch ? 'the two changes touch: no save is lost' : 'a word taken out since stays out'}, the other computer’s change stays${name}`, r.ok && t[0] === t[1] && h.join() === 'B1,B2,B3,B4 after the stop' && (touch ? /A2 was here/ : /A1 was here/).test(t[0]) && (touch || !record || !/B3 was here/.test(t[0])), [r.err && r.err.message, h]);
    }
  }
  {
    // Stopped on the day file itself, as a merge made by hand does: git leaves both texts between its marks, Backup asks for
    // the right one, and the person keeps this computer's. The file is then as this side had it, so Backup first puts the
    // other side's in its place: its own doing, no deletion by a person, and B3 and B4 stay.
    const { A, B, rel } = await shared();
    const t = await text(A, rel); const last = t.lastIndexOf('B2 was here'); await writeFile(P(A, rel), t.slice(0, last) + 'A2 was here' + t.slice(last + 11)); await press(A);
    at(B); await save('lumina', 'B3'); await save('lumina', 'B4'); git(B, 'add', '-A'); git(B, 'commit', '-q', '-m', 'Auto-save before sync'); git(B, 'fetch', '-q', 'origin');
    let stopped = false; try { git(B, 'merge', '--no-edit', 'origin/main'); } catch { stopped = true; }
    ok('(git stops on the day file, both texts in it between marks, and records what it left)', stopped && mergeHead(B) && /^<{7} /m.test(await text(B, rel)) && !!git(B, 'rev-parse', '--verify', '-q', 'AUTO_MERGE').trim());
    const no = await press(B); ok('(Backup asks for the right text)', !no.ok && /clash marks/.test(no.err.message), no.err && no.err.message);
    await writeFile(P(B, rel), show(B, 'HEAD', rel));
    const r = await settled(B, A); const both = [await text(A, rel), await text(B, rel)];
    ok('★ the next backup keeps the saves of this computer and the change of the other, on both, without git’s marks', r.ok && both[0] === both[1] && (await heads(A, rel) || []).slice(-4).join() === 'B1,B2,B3,B4' && /A2 was here/.test(both[0]) && !/^(<{7}|={7}|>{7})/m.test(both[0]), [r.err && r.err.message, await heads(A, rel), await heads(B, rel)]);
  }

} catch (e) { W.fail(e); } finally { await W.close(); }
const c = W.counts();
console.log(`\ntest-handoff-merge: ${c.passed} passed, ${c.failed} failed`);
process.exit(c.failed ? 1 : 0);

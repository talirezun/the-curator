#!/usr/bin/env node
/**
 * test-cloud-backup-saves.js: Back up now with the kept saves in it (src/brain/cloud-backup.js, called by sync.js).
 *
 *   §1  nothing recorded: the backup does nothing more than before
 *   §2  one press: taken, made, sent, told; the next one lets go here too
 *   §3  GitHub refuses the push, another computer sends something meanwhile
 *   §4  a press that was stopped
 *   §5  what must never stop a backup, and Pull only
 *   §6  two presses at once on one computer: one lock over all of it
 *   §7  the number, and a page that goes after its record
 *   §8  the question about deletions comes first, and a merge that fails
 *   §9  a tick taken away on the other computer, and a number that cannot be
 *   §10 a save he took back: before it was sent, and after the server let go of it
 *
 * The built server, a bare repository, computers of which every press is a process of its own (cloud-records-world.mjs).
 * Offline, invented data.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, renameSync, chmodSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 900)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 700)); done(); });
if (!existsSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/brain/cloud-backup.js'))) { ok(false, 'src/brain/cloud-backup.js is there'); done(); }
const X = await import('./test-helpers/cloud-records-world.mjs');
if (!X.hasSql()) { log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-backup-saves-'))); let worlds = 0; const world = (o) => X.makeWorld(path.join(T, `w${++worlds}`), o);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b); const times = (t, x) => String(t).split(x).length - 1;
const START = ['claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.\n\n## Plan\n- T-001 | build | claude | needs:' }];
const PAGE = (title, text, more = {}) => ['claude', 'compile_to_wiki', { domain: 'acme', title, summary_content: text, ...more }];
const NOTE = (headline, more = {}) => ['claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline, now_state: `all about ${headline}`, ...more }];

section('§1 nothing recorded');
const w = await world(); const one = w.one;
{
  one.write('work/wiki/concepts/a.md', '# A\n\nmine\n'); const r = await one.press(); ok(r.ok && r.value.cloud === null && !existsSync(path.join(one.user, 'cloud-unsent')) && eq(r.unsent, []), 'no word about it, no folder made', r);
  const before = r.git; one.write('work/wiki/concepts/b.md', '# B\n\nmine\n'); const q = await one.press(); ok(!w.env.PAIRING.instances.get('saves') && q.git <= before + 1 && q.sites['sync.js:laneGit ls-tree'] === 1 && q.sites['sync.js:laneGit cat-file'] === 1, `the server is not asked, and no git child is started for it: ${q.git} as ever, those of the phone’s copy once`, [before, q.git, q.sites]);
}

section('§2 one press');
{
  await w.on(); for (const s of [START, PAGE('Price', 'It costs 14 euro.', { additional_pages: [{ path: 'concepts/kiln.md', content: '# Kiln\n\nA kiln burns clay.' }], source_text: 'The offer of May.' }), NOTE('first note')]) { const a = await w.save(...s); if (!a.saved) throw new Error(JSON.stringify(a)); }
  const r = await one.press(); const c = r.value?.cloud;
  ok(r.ok && c && c.took === 3 && c.unmade === 0 && eq(c.made.map((m) => [m.n, m.tool, m.domain]), [[1, 'start_project', 'acme'], [2, 'compile_to_wiki', 'acme'], [3, 'save_working_state', 'work']]) && !c.stopped && !c.more && c.held === null, 'three saves taken and made, in order, and the press says which', r);
  ok(w.onMain('acme/wiki/concepts/kiln.md')?.includes('A kiln burns clay.') && w.onMain('acme/state/project.md.from-cloud')?.includes('We sell kilns.') && w.files().some((p) => /^work\/state\/site\/claude-idea-[0-9a-f]{8}\/cloud-abc123-web\//.test(p)) && w.onMain(`.curator/cloud-saves/${one.id}.jsonl`)?.split('\n').filter(Boolean).length === 3, 'IN THE SAME PRESS on GitHub: the pages, the plan, the note (an idea, in a place of its own) and the ledger', w.files().filter((p) => /acme|cloud/.test(p)));
  ok(w.manifest()?.cloud?.through === 3 && r.ticked.includes('acme') && w.manifest().cloud.brains && Object.values(w.manifest().cloud.brains)[0].slug === 'acme', 'the list told the server so, in the same press; the new brain is ticked', [w.manifest()?.cloud, r.ticked]);
  const COLOUR = '.curator-identity.json'; const colour = one.text(`acme/${COLOUR}`);
  ok(/^\{"slot":\d+\}\n$/.test(colour || '') && w.onMain(`acme/${COLOUR}`) === colour && !one.all().includes(`work/${COLOUR}`), 'its colour is on GitHub with it, or "1 change is not backed up" stands there right after; no other brain gets a file by this', [colour, one.all().filter((f) => f.endsWith(COLOUR))]);
  const n = await w.admin('count'); ok(n.saves === 0 && n.settled === 3 && eq(w.rule(), []), 'the server lets go, and THE RULE holds', [n, w.rule()]);
  ok(r.unsent.length === 3, 'the records stay here until a press has SEEN them on GitHub', r.unsent);
  const files = one.all().filter((f) => /^(acme|work)\//.test(f)).map((f) => [f, one.text(f)]); const q = await one.press(); ok(q.ok && eq(q.unsent, []) && eq(one.all().filter((f) => /^(acme|work)\//.test(f)).map((f) => [f, one.text(f)]), files) && one.ledger().length === 3, 'the next press: seen there, the records go. NOTHING IS PUT BACK THAT IS ON GITHUB, nothing is made twice', [q.value, q.unsent]);
}

section('§3 the push is refused, and another computer sends');
{
  const two = await w.second(); w.refuse(true);
  await w.save(...PAGE('Second', 'It costs 15 euro now.', { additional_pages: [{ path: 'concepts/kiln.md', content: '# Kiln\n\n## Care\n- Clean it in autumn.' }] })); await w.save(...NOTE('second note'));
  const r = await one.press(); w.refuse(false); ok(!r.ok && one.text('acme/wiki/concepts/kiln.md').includes('autumn') && w.admin && (await w.admin('count')).saves === 2, 'refused: the pages are here, the server still has the texts', r);
  one.write('acme/wiki/concepts/kiln.md', one.text('acme/wiki/concepts/kiln.md').replace('A kiln burns clay.', 'A kiln burns clay.\n\nMY OWN LINE.'));
  two.write('acme/wiki/concepts/kiln.md', two.text('acme/wiki/concepts/kiln.md').replace('A kiln burns clay.', 'A kiln burns clay, FROM TWO.')); two.write('work/wiki/concepts/two.md', '# Two\n\nfrom two\n'); const t = await two.run('press'); if (!t.ok) throw new Error(JSON.stringify(t));
  const q = await one.press(); const page = one.text('acme/wiki/concepts/kiln.md'); const all = one.all().filter((f) => f.startsWith('acme/')).map((f) => one.text(f)).join('\n');
  ok(q.ok && !q.value.cloud?.stopped && times(all, 'It costs 15 euro now.') >= 1 && all.includes('FROM TWO.') && all.includes('MY OWN LINE.') && times(page, 'Clean it in autumn.') === 1, 'his line, the other computer’s and the save’s: all are there, and nothing twice in the page', [q, page]);
  ok(one.ledger().filter((l) => l.n === 4).length === 1 && (await w.admin('count')).saves === 0 && eq(w.rule(), []), 'one line in the ledger for each save, all let go, THE RULE holds', [one.ledger().map((l) => l.n), w.rule()]);
}
{
  const v = await world(); await v.on(); await v.save(...START); v.refuse(true); const r = await v.one.press(); v.refuse(false); ok(!r.ok && r.ticked.includes('acme'), 'a new brain, its push refused', r.ticked);
  const two = await v.second(); const b = await two.run('brains', { domains: ['acme'] }); two.write('acme/wiki/concepts/mine.md', '# Mine\n\nprivate\n'); const t = await two.run('press'); const q = await v.one.press();
  ok(b.ok && t.ok && q.ok && v.one.text('acme/wiki/concepts/mine.md') && v.one.text('acme-2/state/project.md.from-cloud')?.includes('We sell kilns.') && !q.ticked.includes('acme') && q.ticked.includes('acme-2') && !v.one.all().includes('acme/.curator-identity.json') && v.onMain('acme-2/.curator-identity.json'), 'HE STARTED A BRAIN OF THAT NAME ON THE OTHER COMPUTER: the one from the phone becomes acme-2, and his own is not ticked for the phone', [q.ticked, v.one.all().filter((f) => /CLAUDE/.test(f)), q.value]);
  ok(eq(v.rule(), []) && !JSON.stringify(v.manifest()).includes('"acme"'), 'nothing of his private brain is in the list for the phone', v.manifest()?.list_domains); await v.close();
}

section('§4 stopped in the middle');
{
  const code = '# Setup\n\n## Key Facts\n- a port\n\n```\nnpm start\n\n- not a list\n```\n'; const wrong = []; let killed = 0;
  for (const k of [24, 45, 62, 90]) {
    const v = await world(); await v.on(); for (const s of [START, PAGE('Setup', 'How it starts.', { additional_pages: [{ path: 'concepts/setup.md', content: code }] }), NOTE('a note')]) await v.save(...s);
    const r = await v.one.press({}, { stopAt: k }); if (r.killed) killed++; rmSync(path.join(v.one.base, '../app/.knowledge-git/index.lock'), { force: true });
    const q = await v.one.press(); const brains = [...new Set(v.one.all().filter((f) => /^acme/.test(f)).map((f) => f.split('/')[0]))]; const [b] = brains; const page = v.one.text(`${b}/wiki/concepts/setup.md`) || '';
    if (!q.ok || brains.length !== 1 || times(page, 'npm start') !== 1 || times(v.one.text(`${b}/wiki/log.md`) || '', '| Setup') !== 1 || v.manifest()?.cloud?.through !== 3 || v.rule().length) wrong.push([k, q, brains, page, v.rule()]);
    await v.close();
  }
  ok(killed >= 3 && !wrong.length, `the program is killed at four places (${killed} hit): pressed again, all is there once. A HALF-MADE SAVE IS PUT BACK FIRST: written a second time, its code block would stand there twice`, wrong.slice(0, 2));
}

section('§5 what must never stop a backup');
{
  // Another computer has the codes now: Home says nothing of what waits there, and Back up now says nothing either.
  const v = await world(), said = async (r) => (await import('../src/public/next/views/sync/live.js')).doneLine({ kind: 'sync', ok: true, at: new Date().toISOString(), result: { pullResult: { cloud: r.value.cloud }, pushResult: {} } }).more; await v.on(); await v.save(...START); await v.one.press(); await v.save(...PAGE('Price', 'It costs 14 euro.'));
  await v.one.run('server', { worker: X.SERVER, secret: 'z'.repeat(43), domains: ['work', 'acme'] }); v.one.write('work/wiki/concepts/e.md', '# E\n\nmine\n'); const n = v.asked.length, r = await v.one.press();
  ok(r.ok && v.onMain('work/wiki/concepts/e.md') && r.value.cloud === null && !/Whether more wait/.test(await said(r)) && v.asked.length === n, 'THE CODES ARE ON ANOTHER COMPUTER NOW, the server refuses this key: his pages are backed up, and nothing is said of what waits there', r);
  ok((await v.admin('count')).saves === 1, 'the save waits there for the computer that has the codes'); v.offline = true; const o = await v.one.press(); v.offline = false; ok(o.ok && o.value.cloud?.stopped === 'no-answer', 'CONTROL: a server that does not answer is still said', o.value);
  v.offline = 'filter'; const f = await v.one.press(); v.offline = false; ok(f.ok && f.value.cloud?.stopped === 'no-answer', 'a web filter answers 403 with a page of its own: no other computer has the codes, so it is said that the server could not be asked', f.value);
  await v.close();
}
{
  await w.save(...PAGE('Third', 'A third page.')); w.offline = true; one.write('work/wiki/concepts/c.md', '# C\n\nmine\n'); const r = await one.press(); w.offline = false; ok(r.ok && w.onMain('work/wiki/concepts/c.md') && r.value.cloud?.stopped === 'no-answer' && r.value.cloud.took === 0, 'the server does not answer: his own pages are backed up, and it is said', r);
  const s = await w.admin('take', { by: 'ffffffff' }); const h = await one.press(); ok(s.saves.length === 1 && h.ok && h.value.cloud?.held?.by === 'ffffffff' && h.value.cloud.more === true && !one.text('acme/wiki/log.md').includes('| Third'), 'another computer has them: said, not made twice', h.value);
  const f = await one.press({ opts: { takeByForce: true } }); ok(f.ok && f.value.cloud?.made?.length === 1 && eq(w.rule(), []), '“Make them here”: his own press takes them over', f.value);
  await w.save(...PAGE('Fourth', 'A fourth page.')); w.refuse(true); await one.press(); w.refuse(false); const box = path.join(one.user, 'cloud-unsent', X.SERVER); const dir = existsSync(box) ? readdirSync(box).sort().pop() : null; if (!dir) ok(false, 'the records lie where paths.js says', readdirSync(one.user));
  else { const [notes] = readdirSync(path.join(box, dir)).filter((f) => f.endsWith('.files.jsonl')); writeFileSync(path.join(box, dir, notes), '{"cut\n'); one.write('work/wiki/concepts/d.md', '# D\n\nmine\n'); const b = await one.press(); ok(b.ok && w.onMain('work/wiki/concepts/d.md') && b.value.cloud?.stopped === 'unsent-damaged' && eq(w.rule(), []), 'A DAMAGED RECORD: his backup runs all the same, nothing is put back or made, and it is said', b); }
}
{
  const v = await world(); await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); v.refuse(true); await v.one.press(); v.refuse(false); const two = await v.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nx\n'); await two.run('press'); await v.save(...PAGE('Later', 'Saved later.'));
  const p = await v.one.run('pull'); const text = v.one.all().filter((f) => f.startsWith('acme/')).map((f) => v.one.text(f)).join('\n'); ok(p.ok && v.one.text('work/wiki/concepts/two.md') && text.includes('It costs 14 euro.') && !text.includes('Saved later.') && (await v.admin('count')).saves === 3, 'PULL ONLY: what had to give way is made again at once, not left out until the next backup; nothing new is taken', [p, v.one.all().filter((f) => /acme/.test(f))]);
  const auto = await v.one.run('send'); ok(auto.ok && (await v.admin('count')).saves === 1 && eq(v.rule(), []), 'the automatic backup sends what is made and asks the server nothing', [auto, await v.admin('count')]);
  await v.save(...PAGE('Ahead', 'Its clock ran ahead.')); v.db().prepare('UPDATE saves SET at = ? WHERE n = 4').run(new Date(Date.now() + 864e5).toISOString()); const h = await v.one.press(); const h2 = await v.one.press(); ok(eq(h.value?.cloud?.waits, [{ n: 4, why: 'clock-ahead' }]) && h.value.cloud.took === 2 && h.value.cloud.unmade === 1 && (await v.admin('count')).saves === 0 && eq(h2.unsent.map((x) => x.n), [4]), 'a save that waits for its time: the server lets go of it, ITS RECORD STAYS HERE, or it could never be made', [h.value, h2.unsent]); await v.save(...PAGE('Last', 'The last one.'));
  await v.one.run('records', { recording: { claude: false, chatgpt: false } }); await v.admin('recording', { recording: { claude: false, chatgpt: false } }); const q = await v.one.press(); ok(q.ok && q.value.cloud?.made?.length === 1 && (await v.admin('count')).saves === 0 && eq(v.rule(), []), 'recording switched off: what still waits comes home', q.value); await v.close();
}
{
  const v = await world(); await v.on(); await v.save(...START); const off = { recording: { claude: false, chatgpt: false } }; await v.one.run('records', off); await v.admin('recording', off); const q = await v.one.press(); ok(q.ok && q.value.cloud?.made?.length === 1 && eq(v.rule(), []), 'switched off before the FIRST save ever came home: it comes all the same', q.value); await v.close();
}
{
  const v = await world(); await v.on(); const { ADMIN } = await import('./test-helpers/cloud-worker-harness.mjs'); const two = await v.second(); await two.run('server', { worker: X.SERVER, secret: ADMIN, domains: ['work'] }); await two.run('records', { recording: { claude: true, chatgpt: true } }); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.'));
  v.refuse(true, 'curator-cloud'); const t = await two.run('press'); v.refuse(false); await v.save(...PAGE('Third', 'A third page.')); const m = await v.admin('count'); await v.admin('take', { by: two.id, after: 2 }); v.asked.length = 0; const q = await v.one.press();
  ok(t.ok && m.saves === 3 && q.ok && q.value.cloud?.held?.by === two.id && !v.one.ledger().length, 'GITHUB HAS TWO SAVES OF THE OTHER COMPUTER, but it took a third since: this one takes nothing of it. Its pages would be made twice', [q.value, v.asked]);
  const f = await v.one.press({ opts: { takeByForce: true } }); ok(f.ok && f.value.cloud?.made?.map((x) => x.n).join() === '3' && v.asked.some((a) => a.force === true && !('up_to' in a)) && eq(v.rule(), []), 'his own press “Make them here” takes over all', [f.value, v.asked]);
  await v.save(...PAGE('Fourth', 'A fourth page.')); const e = await v.one.run('after', { limitMs: 0 }); ok(e.ok && e.value?.more === true && e.value.took === 0 && e.value.unmade === 0 && !e.value.made.length, 'taking and making have an end: the time is up, and it says that more waits', e); await v.close();
}
{
  const v = await world(); await v.on(); const { ADMIN } = await import('./test-helpers/cloud-worker-harness.mjs'); const two = await v.second(); await two.run('server', { worker: X.SERVER, secret: ADMIN, domains: ['work'] }); await two.run('records', { recording: { claude: true, chatgpt: true } }); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.'));
  v.refuse(true, 'curator-cloud'); await two.run('press'); await v.save(...PAGE('Third', 'A third page.')); v.asked.length = 0; const q = await v.one.press(); v.refuse(false);
  ok(q.ok && q.value.cloud?.made?.map((x) => x.n).join() === '3' && v.asked.some((a) => a.force === true) && v.asked.every((a) => !a.force || a.up_to === 2), 'nothing of it is new there: this one goes on by itself, BY FORCE ONLY UP TO WHAT GITHUB PROVES', [q.value, v.asked]); await v.close();
}

section('§6 two presses at once on one computer');
{
  // Another window of the app, another start of it: a second process with the same records. Here this suite is the first one.
  const { acquireFileLock } = await import('../src/brain/write-registry.js'); const box = path.join(one.user, 'cloud-unsent');
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); const its = path.join(pc.user, 'cloud-unsent');
  const free = await acquireFileLock(its, { op: 'cloud-press' }); v.foreignLock = true; v.asked.length = 0; pc.write('work/wiki/concepts/own.md', '# Own\n\nmine\n'); const r = await pc.press();
  ok(!!free && r.ok && v.onMain('work/wiki/concepts/own.md') && r.value.cloud?.stopped === 'locked' && r.value.cloud.took === 0 && !v.asked.length && !pc.ledger().length && !pc.all().some((f) => f.startsWith('acme')), 'ANOTHER PRESS HOLDS THE RECORDS: his own backup runs, nothing is asked for, made or put back, and it is said', [r, v.asked]);
  // The first of two to end sees the lock of the other one, rightly: so it is looked for once both have ended.
  await free(); const [a, b] = await Promise.all([pc.press(), pc.press()]); v.foreignLock = false; if (existsSync(path.join(its, '.write-lock'))) v.locksLeft.push('two at once'); const c = await pc.press(); const n = pc.ledger().map((l) => l.n).sort().join();
  ok(c.ok && n === '1,2' && times(pc.text('acme/wiki/log.md'), '| Price') === 1 && !pc.all().some((f) => f.startsWith('acme-2')) && eq(v.rule(), []), 'two started at the same moment: every save is made once, by one of them', [a, b, c, n]);
  ok(!v.locksLeft.length && !w.locksLeft.length && existsSync(box), 'and no press, also none that failed, leaves its lock behind', [v.locksLeft, w.locksLeft]); await v.close();
}

section('§7 the number at home, and a page that goes after its record');
{
  const v = await world(); const pc = v.one; await v.on(); const gone = (c, word) => c.remove(c.all().find((f) => f.includes(`wiki/summaries/${word}`)));
  await v.save(...START); await v.save(...PAGE('Second', 'Words of the second.')); await v.save(...PAGE('Third', 'Words of the third.')); await pc.press(); const told = v.manifest().cloud.through; gone(pc, 'second'); await pc.press();
  // The list is lost on GitHub: the next one has nothing to go on from, and the second save has no page any more.
  const git = (...x) => v.git('-c', 'user.name=x', '-c', 'user.email=x@example.com', ...x);
  const { execFileSync } = await import('node:child_process'); const m = v.manifest(); delete m.cloud; const blob = execFileSync('git', ['--git-dir', v.remote, 'hash-object', '-w', '--stdin'], { input: JSON.stringify(m) }).toString().trim();
  const rows = v.git('ls-tree', 'curator-cloud').split('\n').filter(Boolean).map((l) => (l.endsWith('\tmanifest.json') ? `100644 blob ${blob}\tmanifest.json` : l)).join('\n'); const tree = execFileSync('git', ['--git-dir', v.remote, 'mktree'], { input: `${rows}\n` }).toString().trim(); v.git('update-ref', 'refs/heads/curator-cloud', git('commit-tree', tree, '-m', 'x').trim());
  pc.write('work/wiki/concepts/x.md', '# X\n\nx\n'); await pc.run('send'); const fell = v.manifest().cloud.through; await v.save(...PAGE('Fourth', 'Words of the fourth.')); await v.save(...PAGE('Fifth', 'Words of the fifth.')); await pc.press(); const n = await v.admin('count');
  ok(told === 3 && fell === 1 && v.manifest().cloud.through === 5 && n.settled === 5 && n.saves === 0, 'THE NUMBER FELL FROM 3 TO 1 (a list lost, an old page gone): the server says what it let go, two later saves arrive, and it rises to 5. Else nothing would ever leave the server again', [told, fell, v.manifest().cloud.through, n]);
  await v.close();
}
{
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); for (const t of ['Second', 'Third', 'Fourth']) await v.save(...PAGE(t, `Words of the ${t}.`)); v.refuse(true, 'curator-cloud'); await pc.press();
  const two = await v.second(); const gone = (c, word) => c.remove(c.all().find((f) => f.includes(`wiki/summaries/${word}`))); gone(two, 'second'); await two.run('press'); const a = await pc.press(); gone(pc, 'fourth'); await pc.press(); v.refuse(false); await pc.press(); await pc.press(); const n = await v.admin('count');
  ok(a.ok && n.settled === 4 && n.saves === 0 && !pc.all().some((f) => /summaries\/(second|fourth)/.test(f)) && eq(v.rule(), []), 'A PAGE DELETED AFTER ITS RECORD WENT, while an earlier one holds the number back: it stays deleted, its text is kept, and the number goes on', [a.value, n, pc.ledger().map((l) => [l.n, l.state])]);
  // Only the first half fails (a record under a name that is none, beside the damaged note of a putting back that was stopped). The second could go on by itself, and must not.
  await v.save(...PAGE('Fifth', 'Words of the fifth.')); v.refuse(true); await pc.press(); v.refuse(false); const box = path.join(pc.user, 'cloud-unsent', X.SERVER); const key = readdirSync(path.join(box, readdirSync(box).filter((f) => /^\d/.test(f)).pop())).find((f) => f.endsWith('.files.jsonl')).slice(0, 12);
  writeFileSync(path.join(pc.user, 'cloud-unsent', `put-back.${key}.json`), '{"cut'); const stray = path.join(box, '0000000005 (copy)'); mkdirSync(stray); writeFileSync(path.join(stray, 'save.json'), '{}'); await v.save(...PAGE('Sixth', 'Words of the sixth.')); v.asked.length = 0; const main = v.git('rev-parse', 'main'), f = await pc.press();
  // Until v4.25.0's last piece his own backup ran here. While a putting back is not finished nothing of the folder may leave (test-cloud-half-paths.js).
  ok(!f.ok && f.code === 'sync-merge-refused' && /Nothing was sent\. Ask for help/.test(f.message) && v.git('rev-parse', 'main') === main && !v.asked.length && !f.lockLeft, 'after a failure before the merge nothing is asked for in that press, and nothing is sent: it says so', [f, v.asked]);
  // Until 218 the damaged note itself refused every press for ever. Now the app lays a copy of it aside and goes on (test-cloud-half-paths.js §3).
  rmSync(stray, { recursive: true }); const g = await pc.press(); ok(g.ok && g.value.cloud?.stopped === null && eq(v.rule(), []) && !existsSync(path.join(pc.user, 'cloud-unsent', `put-back.${key}.json`)), 'that record taken away: his backup and the saves go on, over the damaged note', [g, v.rule()]); await v.close();
}

section('§8 the question about deletions, and a merge that fails');
const seven = Array.from({ length: 7 }, (_, i) => `work/wiki/concepts/own${i}.md`); const shot = (c) => c.all().sort().map((f) => [f, c.text(f)]); const words = (c, t) => times(c.all().filter((f) => /\/wiki\/summaries\//.test(f)).map((f) => c.text(f)).join('\n'), t);
{
  const v = await world(); const pc = v.one; await v.on(); for (const f of seven) pc.write(f, `# ${f}\n\nmine ${f}\n`); await v.save(...START); await pc.press(); const two = await v.second();
  await v.save(...PAGE('Price', 'It costs 14 euro.')); await v.save(...NOTE('from the phone')); v.refuse(true); await pc.press(); v.refuse(false); for (const f of seven) two.remove(f); const d = await two.run('press'); await two.run('press', { opts: { confirmDeletions: [d.confirm] } });
  const before = shot(pc); const r = await pc.press(); ok(!r.ok && !!r.confirm && /Nothing was changed/.test(r.message) && eq(shot(pc), before) && pc.ledger().length === 3 && !r.lockLeft, 'THE OTHER COMPUTER DELETED 7 OF HIS PAGES: the press stops to ask, and nothing was changed: the pages of the phone are here, the ledger is as it was', [r.message, pc.ledger().map((l) => l.n), pc.all().length, before.length]);
  await pc.press(); ok(eq(shot(pc), before), 'asked again: still nothing is missing'); const y = await pc.press({ opts: { confirmDeletions: [r.confirm] } });
  ok(y.ok && !seven.some((f) => pc.text(f)) && words(pc, 'It costs 14 euro.') === 1 && pc.ledger().map((l) => l.n).join() === '1,2,3' && (await v.admin('count')).saves === 0 && eq(v.rule(), []), 'his yes: his pages go, what the phone saved is there once, THE RULE holds', [y, v.rule()]);
  // Now HE deletes, and in the same press a save has to make room: he is asked, and about his own files only.
  const eight = seven.map((f) => f.replace('own', 'new')); for (const f of eight) pc.write(f, `# ${f}\n\nmine ${f}\n`); await pc.press(); await v.save(...PAGE('Later', 'It costs 15 euro.')); v.refuse(true); await pc.press(); v.refuse(false); await two.run('press'); two.write('work/wiki/concepts/in.md', '# In\n\nx\n'); await two.run('press'); for (const f of eight) pc.remove(f);
  const q = await pc.press(); ok(!q.ok && /delete 7 pages/.test(q.message) && /work 7\b/.test(q.message) && words(pc, 'It costs 15 euro.') === 1, 'HE DELETED 7 PAGES while a save waits to be sent: he is asked, about his 7 files and no other', q.message);
  const z = await pc.press({ opts: { confirmDeletions: [q.confirm] } }); ok(z.ok && !eight.some((f) => v.onMain(f)) && pc.text('work/wiki/concepts/in.md') && words(pc, 'It costs 15 euro.') === 1 && eq(v.rule(), []), 'and that very yes is enough, although the save made room in between', [z, v.rule()]); await v.close();
}
{
  const wrong = [], sentHalf = []; let half = 0;
  for (const k of [40, 51, 126]) {
    const v = await world(); await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.', { additional_pages: [{ path: 'concepts/kiln.md', content: '# Kiln\n\nA kiln burns clay.' }] })); await v.save(...NOTE('from the phone'));
    await v.one.press({}, { stopAt: k });
    const box = path.join(v.one.user, 'cloud-unsent'), open = readdirSync(box).filter((f) => f.startsWith('open-group.')), main = v.git('rev-parse', 'main'); const no = await v.one.run('send'); if (open.length && (no.ok || v.git('rev-parse', 'main') !== main)) sentHalf.push(k);
    for (const f of open) renameSync(path.join(box, f), path.join(v.T, f)); await v.one.run('send'); for (const f of open) renameSync(path.join(v.T, f), path.join(box, f));   // a version that did not look sent it
    const lines = v.one.ledger().length; if (lines < 3 && v.files().some((f) => /^acme\/|^work\/state\/site\/claude\//.test(f))) half++;
    v.one.write('work/wiki/concepts/mine.md', '# Mine\n\nx\n'); const r = await v.one.press(); if (r.ok) await v.one.press(); if (!r.ok || words(v.one, 'It costs 14 euro.') !== 1 || !v.onMain('work/wiki/concepts/mine.md') || v.rule().length || (await v.admin('count')).saves) wrong.push([k, r.message, v.rule()]); await v.close();
  }
  ok(!sentHalf.length, 'a backup that only sends does not send a half-made save', sentHalf);
  ok(half >= 2 && !wrong.length, `A HALF-MADE SAVE THAT AN AUTOMATIC BACKUP OF AN OLDER VERSION SENT (${half} of 3): the next press asks nothing about files he never deleted, and all is there once`, wrong);
}
{
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); v.refuse(true); await pc.press(); v.refuse(false); const two = await v.second();
  const claim = (c, name) => c.write(`work/state/${name}/project.json`, JSON.stringify({ formerNames: ['old'] })); claim(two, 'kiln'); await two.run('press'); claim(pc, 'oven');
  const r = await pc.press(); ok(!r.ok && r.code === 'sync-rename-clash' && words(pc, 'It costs 14 euro.') === 1 && pc.ledger().map((l) => l.n).join() === '1,2' && r.ticked.includes('acme') && !r.lockLeft, 'THE MERGE FAILS after the saves had made room (one project, two new names): their pages are here again', [r, pc.ledger().map((l) => l.n), pc.all().filter((f) => /^acme/.test(f))]);
  pc.remove('work/state/oven'); const q = await pc.press(); ok(q.ok && words(pc, 'It costs 14 euro.') === 1 && eq(v.rule(), []), 'and the next press sends them, once', [q, v.rule()]);
  // The question was asked with everything staged. What made room after it has to be staged again, or git finds a page changed here and refuses.
  const kiln = 'acme/wiki/concepts/kiln.md'; const more = (t, x) => PAGE(t, t, { additional_pages: [{ path: 'concepts/kiln.md', content: `# Kiln\n\n## Care\n- ${x}` }] });
  await v.save(...more('One', 'Clean it.')); await pc.press(); await two.run('press'); await v.save(...more('Two', 'Dry it in autumn.')); v.refuse(true); await pc.press(); v.refuse(false); two.write(kiln, two.text(kiln).replace('- Clean it.', '- Clean it.\n- FROM TWO.')); await two.run('press');
  const m = await pc.press(); ok(m.ok && ['- Clean it.', '- FROM TWO.', '- Dry it in autumn.'].every((l) => times(pc.text(kiln), l) === 1) && eq(v.rule(), []), 'ONE PAGE CHANGED BY BOTH, the save not sent yet: it makes room, the merge goes through, all three lines are there once', [m.message, pc.text(kiln)]);
  // One lock from before the merge to after it: git itself looks for it, at the app's own commit and at the merge.
  const hooks = path.join(pc.user, '../app/.knowledge-git/hooks'); const seen = path.join(pc.user, 'seen'); mkdirSync(hooks, { recursive: true }); const hook = (name) => writeFileSync(path.join(hooks, name), `#!/bin/sh\n[ -e '${pc.user}/cloud-unsent/.write-lock' ] && echo ${name} yes >> '${seen}' || echo ${name} no >> '${seen}'\n`, { mode: 0o755 });
  await v.save(...PAGE('Later', 'It costs 15 euro.')); two.write('work/wiki/concepts/in.md', '# In\n\nx\n'); await two.run('press'); pc.write('work/wiki/concepts/me.md', '# Me\n\nx\n'); hook('pre-merge-commit'); hook('post-merge'); const h = await pc.press(); const said = existsSync(seen) ? readFileSync(seen, 'utf8').trim().split('\n') : [];
  ok(h.ok && said.length === 2 && said.every((l) => l.endsWith(' yes')) && !h.lockLeft, 'the lock is held through the merge, not given back between the two halves', said); await v.close();
}
{
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Second', 'Words of the second.')); await v.save(...PAGE('Third', 'Words of the third.')); v.refuse(true, 'curator-cloud'); await pc.press();
  const two = await v.second(); two.remove(two.all().find((f) => f.includes('wiki/summaries/second'))); await two.run('press'); await v.admin('take', { by: 'ffffffff', after: 1, force: true }); v.refuse(false); const r = await pc.press(); const n = await v.admin('count');
  ok(r.ok && v.manifest().cloud.through === 1 && n.saves === 2 && eq(v.rule(), []), 'WHAT THE SERVER HAS LET GO, not the highest number it ever gave: a save whose page is gone stays there until its text is kept', [v.manifest().cloud.through, n, v.rule()]); await v.close();
}
await w.close();
section('§8a the power went in the middle of a group');
{
  /** A press killed with a group open, some of its saves made; then this computer was started again. */
  let from = 96; const cut = async () => {   // `from`: where the last one was found
    for (let k = from; ; k += 9) {
      const v = await world(); await v.on(); for (const s of [START, PAGE('Price', 'It costs 14 euro.'), PAGE('Size', 'It is 3 metres high.'), PAGE('Weight', 'It weighs a ton.')]) await v.save(...s);
      const r = await v.one.press({}, { stopAt: k }), dir = path.join(v.one.user, 'cloud-unsent'), file = existsSync(dir) && readdirSync(dir).find((f) => f.startsWith('open-group.')); rmSync(path.join(v.one.base, '../app/.knowledge-git/index.lock'), { force: true });
      const page = v.one.all().find((f) => f.startsWith('acme/wiki/summaries/price'));
      if (r.killed && file && page && v.one.ledger().length >= 2) { const at = path.join(dir, file); writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), booted: 1 })); from = k; return { ...v, v, dir, page }; }
      await v.close(); if (k > 600) throw new Error('no press was killed inside a group');
    }
  };
  const said = (v) => ['It costs 14', 'It is 3 metres', 'It weighs a ton'].map((t) => times(v.one.all().filter((f) => /\/wiki\/summaries\//.test(f) && !f.includes('.kept-')).map((f) => v.one.text(f)).join('\n'), t)).join();
  {
    const { v, page } = await cut(), plain = v.one.text(page); v.one.write(page, `${plain}\nHis own word on it.\n`); v.offline = true; const a = await v.one.press(), none = v.one.all().filter((f) => f.includes('.kept-')); v.offline = false; const b = await v.one.press(), kept = v.one.all().filter((f) => f.includes('.kept-'));
    ok(a.ok && a.value.cloud?.stopped === 'no-answer' && !none.length && eq(a.value.kept, []), 'a press that STOPPED lays no text beside a file yet', [a.value, none]);
    ok(b.ok && kept.length === 1 && eq(b.value.kept, kept) && v.one.text(kept[0]).includes('His own word') && b.value.settled?.includes(path.basename(kept[0])), 'HIS TEXT THAT GAVE WAY lies beside the page, and the result of the press says so', [b.value, kept]);
    const seen = (await v.one.run('look')).value.saves; ok(eq(seen.filter((s) => s.beside).map((s) => [s.n, s.beside]), [[2, [path.basename(kept[0])]]]), 'and Look has the name of that file, on that save and no other', seen.map((s) => [s.n, s.beside]));
    const c = await v.one.press(); ok(c.ok && eq(c.value.kept, []) && !c.value.settled && eq(v.rule(), []), 'said once', c.value);
    const besides = async () => (await v.one.run('look')).value.saves.flatMap((s) => s.beside || []).length, still = await besides(); v.one.remove(kept[0]); ok(still === 1 && await besides() === 0, 'Look goes on saying it after the next press, until he deletes that file', still); await v.close();
  }
  {
    const { v, dir } = await cut(), main = v.git('rev-parse', 'main').trim(), own = v.one.ledger().length; const stray = path.join(dir, X.SERVER, '0000000001 (copy)'); mkdirSync(stray); writeFileSync(path.join(stray, 'save.json'), '{}'); v.one.write('work/wiki/concepts/mine.md', '# Mine\n\nx\n');
    const a = await v.one.press(); ok(!a.ok && a.code === 'sync-merge-refused' && v.git('rev-parse', 'main').trim() === main && v.one.ledger().length === own && !a.lockLeft, 'THE PUT-BACK CANNOT BEGIN while a group is half made: nothing is sent, and it says so', [a, v.one.ledger().length, own]);
    rmSync(stray, { recursive: true }); const b = await v.one.press(); ok(b.ok && v.onMain('work/wiki/concepts/mine.md') && said(v) === '1,1,1' && eq(v.rule(), []), 'put right: the next press makes them once, and sends his page too', [b.value, said(v)]); await v.close();
  }
  // The automatic backup, and POST /push. The power took a page whose line says "made": sent, the server lets go of the only text.
  const PART_WAY = 'A backup stopped part-way. Press Back up now to finish it.', RUNS = 'Back up is running. Nothing was changed. Press again when it is done.', headOf = (v) => v.git('rev-parse', 'main').trim();
  {
    const { v, page } = await cut(), main = headOf(v), lines = v.one.ledger().length; v.one.write(page, ''); v.one.write('work/wiki/concepts/mine.md', '# Mine\n\nx\n'); const asked = v.asked.length;
    const a = await v.one.run('send'), b = await v.one.run('send'); ok([a, b].every((r) => !r.ok && r.code === 'sync-merge-refused' && r.message === PART_WAY && !r.lockLeft) && headOf(v) === main && v.one.ledger().length === lines && v.asked.length === asked, 'A BACKUP THAT ONLY SENDS, after the power went in a group: nothing is sent, no save is made, no server is asked, and it says what to press', [a, b]);
    const c = await v.one.press(), d = await v.one.press(), e = await v.one.run('send'); ok(c.ok && d.ok && e.ok && said(v) === '1,1,1' && v.onMain('work/wiki/concepts/mine.md') && eq(v.rule(), []), 'Back up now then has every text, once, and a backup that only sends goes again', [c.value, said(v), v.rule(), e]); await v.close();
  }
  {
    const { v, dir, page } = await cut(), main = headOf(v), lock = path.join(dir, '.write-lock');
    writeFileSync(lock, JSON.stringify({ pid: process.pid, op: 'cloud-press', startedAt: Date.now(), hostname: 'x', nonce: 'other' })); v.foreignLock = true;
    const a = await v.one.press(), b = await v.one.run('send'); ok([a, b].every((r) => !r.ok && r.message === RUNS) && headOf(v) === main, 'ANOTHER PROGRAM MAKES THAT GROUP right now: nobody is told to ask for help', [a, b]); rmSync(lock); v.foreignLock = false;
    if (process.platform !== 'win32' && process.getuid() !== 0) { const at = path.dirname(v.one.at(page)); chmodSync(at, 0o555); const c = await v.one.press(); chmodSync(at, 0o755); ok(!c.ok && c.message === PART_WAY && headOf(v) === main, 'a folder that cannot be written now: press again, no word of help', c); }
    const d = await v.one.press(); ok(d.ok && said(v) === '1,1,1' && eq(v.rule(), []), 'and the next press is fine', [d, said(v)]); await v.close();
  }
  {
    const { v } = await cut(); const n = await v.one.run('rename', { from: 'acme', to: 'kilns' }), a = await v.one.press(), b = await v.one.press();
    ok(n.ok && a.ok && a.value.cloud?.stopped === null && b.ok && !v.files().some((f) => f.startsWith('acme/')) && said(v) === '1,1,1' && eq(v.rule(), []) && v.manifest()?.cloud?.through === 4, 'THE BRAIN GOT ANOTHER NAME between the cut and the press: all is there once, under the new name', [a, said(v), v.rule(), v.manifest()?.cloud, v.one.all()]); await v.close();
  }
}

section('§9 found in the second audit');
{
  // A save made room while the other computer's settings were not here yet.
  const v = await world(); const pc = v.one; await v.on(); const two = await v.second(); await v.save(...START); v.refuse(true); await pc.press(); v.refuse(false);
  await two.run('tick', { domains: [] }); await two.run('press'); const r = await pc.press(); await two.run('press'); const t = await two.run('press');
  ok(r.ok && eq(r.ticked, ['acme']) && eq(t.ticked, ['acme']) && eq(v.manifest().list_domains.domains, ['acme']), 'HE UNTICKED A BRAIN ON THE OTHER COMPUTER: a save that makes room here does not bring that tick back', [r.ticked, t.ticked, v.manifest().list_domains.domains]); await v.close();
}
{
  // The server says that it let go more than it ever gave. takeSaves() refuses that answer, so it must not count for the list either.
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); await pc.press(); await pc.press(); const before = v.manifest().cloud.through; pc.remove(pc.all().find((f) => /^acme\/wiki\/summaries\//.test(f)));
  v.git('update-ref', '-d', 'refs/heads/curator-cloud'); v.db().prepare("UPDATE meta SET v = 99 WHERE k = 'own:settled'").run(); const r = await pc.press();
  ok(before === 2 && r.value?.cloud?.stopped === 'bad-answer' && v.manifest()?.cloud.through === 1, 'A NUMBER THE SERVER CANNOT MEAN is not told on: the list says what is proven', [before, r.value?.cloud, v.manifest()?.cloud?.through]);
  v.git('update-ref', '-d', 'refs/heads/curator-cloud'); v.db().prepare('UPDATE sqlite_sequence SET seq = 1e17').run(); pc.write('work/wiki/concepts/more.md', '# More\n\nmine\n'); const s = await pc.press();
  ok(s.value?.cloud?.stopped === 'bad-answer' && v.manifest()?.cloud.through === 1, 'the same when its highest number is one that nobody can count to', [s.value?.cloud, v.manifest()?.cloud?.through]); await v.close();
}
section('§10 Remove, while saves wait and the settings never held the switch');
{
  // An older app dropped the switch from the settings, and nothing ever came home: without a note Back up now would not ask.
  const v = await world(); const pc = v.one; await v.admin('recording', { recording: { claude: true } }); await v.save(...START);
  const a = await pc.run('remove'); const p = await pc.press(); v.look(); const b = await pc.run('remove');
  ok(a.value?.code === 'saves-wait' && a.value.waiting === 1 && a.value.deleted === 0 && p.value?.cloud?.took === 1 && pc.all().includes('acme/CLAUDE.md'), '“PRESS BACK UP NOW, THEN REMOVE AGAIN”: the next Back up now asks the server and brings the save home', [a, p]);
  ok(b.ok && b.value.deleted > 0 && b.value.code !== 'saves-wait', 'and the next Remove deletes the server', b); await v.close();
}

section('§11 taken back, over the whole way');
{
  // Three saves are made, the push fails, he takes the newest back, another computer sends something, he presses again.
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); await v.save(...PAGE('Kiln', 'A kiln burns clay.')); v.refuse(true); const a = await pc.press(); v.refuse(false);
  const u = await pc.run('undo', { n: 3 }); const two = await v.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nfrom two\n'); const t = await two.run('press'); const q = await pc.press(); const all = (c) => c.all().filter((f) => f.startsWith('acme/wiki/')).map((f) => c.text(f)).join('\n');
  ok(!a.ok && u.ok && t.ok && q.ok && !(q.value.cloud?.waits || []).length && all(pc).includes('It costs 14 euro.') && !all(pc).includes('A kiln burns clay.') && pc.text('acme/state/project.md.from-cloud')?.includes('We sell kilns.'), 'THE BRAIN STAYS when the newest save in it was taken back: the other page is there, the undone one is not', [a, u, t, q, pc.ledger().map((l) => [l.n, l.state, l.why])]);
  await two.run('pull'); const l = (await two.run('look')).value?.saves.find((s) => s.n === 3);
  ok(all(two).includes('It costs 14 euro.') && l?.undone && /can be copied/.test(l.backNo) && (await v.admin('count')).saves === 0 && eq(v.rule(), []), 'the other computer has the same, the server lets go of all three, and THE RULE holds', [l, await v.admin('count'), v.rule()]);
  await pc.press(); ok(eq((await pc.press()).unsent, []), 'and no record stays'); await v.close();
}
for (const unmarked of [false, true]) {
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); const a = await pc.press(); const gone = (await v.admin('count')).saves; const u = await pc.run('undo', { n: 2, unmarked });
  const q = await pc.press(); const line = pc.ledger().filter((l) => l.n === 2).at(-1); const two = await v.second(); await two.run('pull'); const l = (await two.run('look')).value?.saves.find((s) => s.n === 2);
  ok(a.ok && gone === 0 && u.ok && q.ok && line?.why === 'undone' && l?.undone && /can be copied/.test(l.backNo) && !two.all().some((f) => /summaries\/price/.test(f)) && eq(v.rule(), []), `SENT, LET GO BY THE SERVER, THEN TAKEN BACK${unmarked ? ', the Undo stopped before its mark' : ''}: the text is kept before its record goes, also for the other computer`, [gone, u, q, line, l, v.rule()]);
  const n = pc.ledger().length; const r = await pc.press(); ok(r.ok && eq(r.unsent, []) && pc.ledger().length === n, 'once GitHub has that line the record goes, and nothing is written again', [r.unsent, pc.ledger().length - n]); await v.close();
}
{
  // An Undo stopped before its mark, and another brain that cannot be read (a folder where its CLAUDE.md should be).
  const v = await world(); const pc = v.one; await v.on(); await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); await pc.press(); await pc.run('undo', { n: 2, unmarked: true }); mkdirSync(path.join(pc.base, 'other/CLAUDE.md'), { recursive: true });
  pc.write('work/wiki/concepts/own.md', '# Own\n\nmine\n'); const a = await pc.press(); rmSync(path.join(pc.base, 'other'), { recursive: true }); const b = await pc.press(); const line = pc.ledger().filter((l) => l.n === 2).at(-1);
  ok(a.ok && v.onMain('work/wiki/concepts/own.md') && a.value.cloud?.stopped === 'brain-unreadable' && a.unsent.some((x) => x.n === 2) && b.ok && line?.why === 'undone' && eq(v.rule(), []), 'NOBODY COULD LOOK WHETHER HE TOOK IT BACK: his backup runs, no record goes, and the next press keeps the text', [a, b.value, line, v.rule()]); await v.close();
}
{
  const v = await world(); const pc = v.one; await v.on();
  await v.save(...START); await pc.press();
  pc.write('.curator/cloud-saves/other001.jsonl', '{"cut\n'); await pc.press();
  await v.save(...PAGE('Price', 'It costs 14 euro.')); await v.save(...PAGE('Kiln', 'A kiln burns clay.'));
  const a = await pc.press(); const b = await pc.press();
  ok(a.ok && a.value.cloud?.took === 2 && b.ok && b.value.cloud === null, 'a damaged line in a ledger stops the number, so the second press with nothing new says nothing of saves', [a.value?.cloud, b.value?.cloud]);
  await v.close();
}
{
  const v = await world(); const pc = v.one; await v.on();
  await v.save(...NOTE('only a handoff'));
  const r = await pc.press();
  ok(r.ok && r.value.cloud?.took === 1 && eq(r.value.cloud.made.map((m) => m.tool), ['save_working_state']), 'a press that brings only a handoff still says one save came home', r.value?.cloud);
  await v.close();
}

section('§12 made on both computers, then changed on the one that could send');
for (const how of ['deletes a page', 'renames the brain']) {
  const v = await world(); const pc = v.one; await v.on(); const two = await v.second(); const { ADMIN } = await import('./test-helpers/cloud-worker-harness.mjs'); await two.run('server', { worker: X.SERVER, secret: ADMIN, domains: ['work'] });
  await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.', { additional_pages: [{ path: 'concepts/kiln.md', content: '# Kiln\n\nA kiln burns clay.' }] }));
  v.refuse(true); const a = await pc.press(); v.refuse(false); const t = await two.press({ opts: { takeByForce: true } }); const press = async (c) => { const r = await c.press(); return r.confirm ? c.press({ opts: { confirmDeletions: [r.confirm] } }) : r; };
  if (how === 'deletes a page') two.remove('acme/wiki/concepts/kiln.md'); else await two.run('rename', { from: 'acme', to: 'kilns' });
  const t2 = await press(two), q = await press(pc), q2 = await press(pc); const folders = [...new Set(v.files().filter((f) => /\/CLAUDE\.md$/.test(f)).map((f) => f.split('/')[0]))].sort(), dropped = how === 'deletes a page' ? [2] : [];
  ok(!a.ok && t.value?.cloud?.made?.length === 2 && t2.ok && q.ok && q2.ok && eq(q2.unsent, []) && eq(v.rule({ dropped }), []), `the laptop could not send, the other one made both and ${how}: every backup goes through, no record stays, THE RULE holds`, [t, t2, q, q2.unsent, v.rule({ dropped })]);
  if (how === 'deletes a page') ok(!v.onMain('acme/wiki/concepts/kiln.md') && !pc.text('acme/wiki/concepts/kiln.md') && v.onMain('acme/CLAUDE.md') && /14 euro/.test(v.files().filter((f) => /summaries\/price/.test(f)).map(v.onMain).join()), 'THE PAGE HE DELETED STAYS DELETED, and all the rest is there', v.files());
  else {
    ok(eq(folders, ['kilns', 'work']) && !existsSync(pc.at('acme')) && pc.text('kilns/wiki/concepts/kiln.md')?.includes('A kiln burns clay.'), 'THE BRAIN IS THERE ONCE, under its new name', [folders, pc.all()]);
    v.look(); const later = await v.save(...PAGE('Later', 'A later word.', { domain: 'kilns' })); const l = await pc.press(); ok(later.saved && l.ok && eq(l.value.cloud?.made?.map((m) => m.domain), ['kilns']) && l.ticked.includes('kilns'), 'a later save goes into it: the brain is still open for the phone', [later, l.value, l.ticked]);
  }
  await v.close();
}
{
  // Put back too late is worse than not at all: what is on GitHub would be deleted there.
  const v = await world(); const pc = v.one; await v.on(); const two = await v.second(); const { ADMIN } = await import('./test-helpers/cloud-worker-harness.mjs'); await two.run('server', { worker: X.SERVER, secret: ADMIN, domains: ['work'] });
  await v.save(...START); await v.save(...PAGE('Price', 'It costs 14 euro.')); v.refuse(true); await pc.press(); v.refuse(false); await two.press({ opts: { takeByForce: true } });
  // The records are locked: the merge brings the other one's pages and lines, nothing is put back, and the push fails again.
  const { acquireFileLock } = await import('../src/brain/write-registry.js'); const free = await acquireFileLock(path.join(pc.user, 'cloud-unsent'), { op: 'cloud-press' }); v.foreignLock = true; v.refuse(true); const a = await pc.press(); v.refuse(false); await free(); v.foreignLock = false;
  two.write('work/wiki/concepts/two.md', '# Two\n\nfrom two\n'); await two.press(); const q = await pc.press(); const q2 = await pc.press();
  ok(!a.ok && a.unsent.length === 2 && q.ok && q2.ok && v.files().some((f) => /acme\/wiki\/summaries\/price/.test(f)) && v.onMain('acme/CLAUDE.md') && eq(q2.unsent, []) && eq(v.rule(), []), 'WHAT CAME WITH AN EARLIER MERGE IS NOT PUT BACK ANY MORE: it would be deleted on GitHub', [a, q, v.files(), v.rule()]); await v.close();
}
{
  const v = await world(); const pc = v.one; await v.on();
  await v.save(...START);
  v.db().prepare('UPDATE saves SET at = ? WHERE n = 1').run(new Date(Date.now() + 11 * 60000).toISOString());
  const p1 = await pc.press();
  v.look();
  const rm = await pc.run('remove');
  const saveFile = path.join(pc.user, 'cloud-unsent', X.SERVER, '0000000001', 'save.json');
  const saved = JSON.parse(readFileSync(saveFile, 'utf8'));
  saved.at = new Date(Date.now() - 60000).toISOString();
  writeFileSync(saveFile, JSON.stringify(saved));
  const p2 = await pc.press();
  const p3 = await pc.press();
  const seen = (await pc.run('look')).value?.saves.find((s) => s.n === 1);
  ok(p1.ok && eq(p1.value.cloud?.waits, [{ n: 1, why: 'clock-ahead' }]) && rm.ok && rm.value.effects?.some((e) => e.id === 'local' && e.done)
    && p2.ok && !p2.value.cloud?.stopped && eq(p2.value.cloud?.left, [{ n: 1, why: 'not-set-up' }])
    && p3.ok && p3.value.cloud === null && eq(p3.unsent, []) && seen?.state === 'left' && seen?.leftOut === 1 && eq(v.rule(), []),
    'a save waits for its time, the server is removed, its time comes: put aside with whole text kept, shown in Look, record cleared on the next backup', [p1.value?.cloud, rm.value, p2.value?.cloud, p3.value?.cloud, p3.unsent, seen, v.rule()]);
  await v.close();
}
done();

#!/usr/bin/env node
/**
 * test-cloud-records-stories.js: the whole way of a save, from the phone to GitHub, with all real pieces.
 *
 * After every story THE RULE is asked of the bare repository (cloud-records-world.mjs `rule()`): whatever the server let go,
 * or may let go, stands on `main`, line by line. And HIS words are looked for: an edit of his is never gone.
 *
 *   §1  he writes in the pages before they are sent
 *   §2  the brain is deleted on the other computer
 *   §3  two computers make the same saves
 *   §4  his settings: only the latest handoff; a day with many notes; a wrong clock
 *   §5  something changed at home between save and backup
 *   §6  GitHub: refused, taken without an answer; the records of this computer lost
 *   §7  killed while pages are put back
 *   §8  many saves by chance: how many leave lines, how long, how large (CURATOR_STORIES=all: 400 of them;
 *       CURATOR_STORIES_TEXTS=<a COPY of a knowledge folder>: with the texts of its pages, which are only read)
 *
 * CURATOR_STORIES_OTHER=<folder of another version of the app>: the second computer runs that one.
 *
 * The built server, a bare repository, computers of which every press is a process of its own. Offline, invented data.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 1200)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 700)); done(); });
if (!existsSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/brain/cloud-backup.js'))) { ok(false, 'src/brain/cloud-backup.js is there'); done(); }
const X = await import('./test-helpers/cloud-records-world.mjs');
if (!X.hasSql()) { log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-stories-'))); let worlds = 0;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b); const times = (t, x) => String(t).split(x).length - 1;
const page = (title, text, pages = []) => ['claude', 'compile_to_wiki', { domain: 'acme', title, summary_content: text, additional_pages: pages }];
const LOGIN = (text) => ({ path: 'concepts/login.md', content: `# Login\n\n## Key Facts\n- ${text}` });
const note = (headline, more = {}) => ['claude', 'save_working_state', { domain: 'work', project: 'site', scope: 'claude', headline, now_state: `all about ${headline}`, ...more }];
const ACME = { domain: 'acme', project: 'acme' };
const FIVE = [['claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }], page('Login', 'People sign in with a link.', [LOGIN('It costs 14 euro.')]), note('a first note'), page('Prices', 'Prices of May.', [LOGIN('It costs 15 euro in June.'), { path: 'entities/kranj.md', content: '# Kranj\n\nThe shop is there.' }]), ['claude', 'save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: 'where Acme stands', next_steps: ['paint the shop'] }]];
/** A world in which recording is on; `made`: the five saves wait. */
async function world(saves = FIVE, o) { const w = await X.makeWorld(path.join(T, `w${++worlds}`), o); await w.on(); for (const s of saves) { const a = await w.save(...s); if (!a.saved) throw new Error(JSON.stringify(a)); } return w; }
const acme = (pc) => pc.all().filter((f) => f.startsWith('acme/') && f.endsWith('.md')).map((f) => pc.text(f)).join('\n');
/** All that the ledgers on `main` say, and how often the last look of a press found something new (a second line for a save). */
let secondLines = 0; const tally = (w) => { for (const pc of w.pcs) { const seen = new Map(); for (const l of pc.ledger()) seen.set(l.n, (seen.get(l.n) || 0) + 1); secondLines += [...seen.values()].filter((x) => x > 1).length; } };
const end = async (w) => { tally(w); await w.close(); rmSync(w.T, { recursive: true, force: true }); };
const clean = async (w, o) => { const c = await w.admin('count'); return c.saves === 0 && eq(w.rule(o), []) ? true : [c, w.rule(o)]; };
/** A press; asked about deletions, he says yes. */
const press = async (pc) => { const r = await pc.press(); return !r.ok && r.confirm ? pc.press({ opts: { confirmDeletions: [r.confirm] } }) : r; };

section('§1 his words in pages that were not sent');
{
  const w = await world(); const { one } = w; const two = await w.second(); w.refuse(true); const r = await one.press();
  one.write('acme/wiki/concepts/login.md', `${one.text('acme/wiki/concepts/login.md')}\nHIS WORDS IN THE PAGE\n`); one.write('acme/wiki/index.md', `${one.text('acme/wiki/index.md').trimEnd()}\n\nHIS WORDS IN THE INDEX\n`); one.write('acme/wiki/concepts/his.md', '# His\n\nHIS OWN PAGE\n');
  await w.save(...page('Later', 'A later word.', [LOGIN('It costs 16 euro in July.')])); await one.press(); one.write('acme/wiki/concepts/login.md', `${one.text('acme/wiki/concepts/login.md')}\nHIS SECOND WORDS\n`); w.refuse(false);
  two.write('work/wiki/concepts/two.md', '# Two\n\nfrom two\n'); const t = await two.run('press'); const q = await press(one); const login = one.text('acme/wiki/concepts/login.md');
  ok(!r.ok && t.ok && q.ok && ['HIS WORDS IN THE PAGE', 'HIS SECOND WORDS'].every((x) => login.includes(x)) && one.text('acme/wiki/index.md').includes('HIS WORDS IN THE INDEX') && one.text('acme/wiki/concepts/his.md') && ['14 euro', '15 euro in June', '16 euro in July'].every((x) => times(login, x) === 1), 'HIS EDITS before, between and after two presses that were not sent, in a page and in the index: all there, and each save once', [q, login]);
  ok(w.onMain('acme/wiki/concepts/login.md') === login && await clean(w) === true, 'the same on GitHub; THE RULE holds', await clean(w));
  const z = await two.run('press'); ok(z.ok && two.text('acme/wiki/concepts/login.md') === login, 'and on the other computer'); await end(w);
}

section('§2 deleted on the other computer');
{
  const w = await world(); const { one } = w; await one.press(); const two = await w.second(); await w.save(...page('Late', 'Said too late.')); two.remove('acme'); const t = await press(two); const q = await press(one);
  ok(t.ok && q.ok && !existsSync(one.at('acme/CLAUDE.md')) && eq(q.value.cloud?.waits, [{ n: 6, why: 'brain-gone' }]) && !w.files().some((f) => f.startsWith('acme/')), 'gone on both; what is saved for it later waits for him, whole, and does not bring it back', [t, q]);
  ok(await clean(w, { dropped: [1, 2, 3, 4, 5] }) === true && w.files().some((f) => /kept\/b-/.test(f)), 'the waiting text is on GitHub too (THE RULE; what he deleted himself is not asked for)', await clean(w, { dropped: [1, 2, 3, 4, 5] }));
  const a = await w.save(...page('More', 'x')); ok(a.reason === 'brain-gone', 'the phone hears that the brain is closed', a); await end(w);
}
{
  const w = await world(); const { one } = w; await one.press(); const two = await w.second(); await w.save(...page('Late', 'Said too late.')); two.remove('acme'); await press(two); one.write('acme/wiki/concepts/his.md', '# His\n\nHIS OWN PAGE\n'); const q = await press(one); const p = await press(one); await press(two);
  ok(q.ok && p.ok && one.text('acme/wiki/concepts/his.md')?.includes('HIS OWN PAGE') && w.onMain('acme/wiki/concepts/his.md')?.includes('HIS OWN PAGE') && eq(w.rule({ dropped: [1, 2, 3, 4, 5] }), []), 'but he wrote a page there meanwhile: his page is not gone, here and on GitHub', [q, w.files().filter((f) => /acme/.test(f)), w.rule({ dropped: [1, 2, 3, 4, 5] })]); await end(w);
}

section('§3 two computers make them');
for (const many of [1, 3, 5]) {
  const w = await world(); const { one } = w; const two = await w.second(); w.refuse(true); await one.press(); w.refuse(false);
  await two.run('server', { worker: X.SERVER, secret: null, domains: ['work'] }); const { ADMIN } = await import('./test-helpers/cloud-worker-harness.mjs'); await two.run('server', { worker: X.SERVER, secret: ADMIN, domains: ['work'] }); await two.run('records', { recording: { claude: true, chatgpt: true } });
  // The other computer takes them over by his press, and is stopped after some of them (its clock runs out).
  const t = await two.press({ opts: { takeByForce: true } }, many < 5 ? { stopAt: many === 1 ? 70 : 130 } : {}); rmSync(path.join(two.base, '../app/.knowledge-git/index.lock'), { force: true }); const t2 = await press(two); const q = await press(one); await press(two); const login = one.text('acme/wiki/concepts/login.md') || '';
  ok(t2.ok && q.ok && ['14 euro', '15 euro in June'].every((x) => times(login, x) === 1) && times(one.text('acme/wiki/log.md'), '| Login') === 1 && !existsSync(one.at('acme-2/CLAUDE.md')) && two.text('acme/wiki/concepts/login.md') === login && await clean(w) === true, `one made all five and could not send; the other ${many < 5 ? `is stopped on the way (${t.killed ? 'killed' : 'not hit'}), makes the rest` : 'makes all five'} and sends: everything once on both, THE RULE holds`, [t2, q, login, await clean(w)]); await end(w);
}

section('§4 his settings, his day, a wrong clock');
{
  // In a brain started on the phone the notes are handoffs: his setting is about them.
  const w = await world([FIVE[0]]); const { one } = w; await one.run('keepAll', { value: false }); const mine = []; for (let i = 1; i <= 4; i++) mine.push((await w.save(...note(`cloud note ${i}`, { ...ACME, decisions: [`the thing number ${i} is settled`] }))).n);
  const q = await press(one); const c = q.value?.cloud; ok(q.ok && c.dropped === 2 && one.ledger().filter((l) => l.state === 'by-setting').length === 2 && await clean(w, { dropped: mine.slice(0, 2) }) === true, '“Latest only”: the two older of four notes go, as he wished; THEY DO NOT HOLD THE SERVER BACK', [c, await clean(w, { dropped: mine.slice(0, 2) })]);
  const main = w.files().filter((f) => /cloud-abc123-web|kept\//.test(f)).map((f) => w.onMain(f)).join('\n'); ok(main.includes('cloud note 4') && main.includes('the thing number 3 is settled') && main.includes('the thing number 4 is settled') && main.includes('cloud note 1'), 'the newest and the one before it stand whole, two notes of one sitting too; of the others the headline', main.slice(0, 500)); await end(w);
}
{
  // Asked on 29 December, waits for the owner's answer: “Latest only” takes no idea away (until then the careful direction: nothing of his goes unseen).
  // Into a project of his own they are ideas: each has a place of its own, and he has neither given nor deleted them.
  const w = await world([]); const { one } = w; await one.run('keepAll', { value: false }); for (let i = 1; i <= 4; i++) await w.save(...note(`idea ${i}`, { decisions: [`the thing number ${i} is settled`] }));
  const q = await press(one), c = q.value?.cloud, at = () => w.files().filter((f) => /^work\/state\/site\/claude-idea-[0-9a-f]{8}\/cloud-abc123-web\/current\.md$/.test(f)), whole = () => [1, 2, 3, 4].every((i) => at().filter((f) => w.onMain(f).includes(`idea ${i}`) && w.onMain(f).includes(`the thing number ${i} is settled`)).length === 1);
  ok(q.ok && c.dropped === 0 && c.made.length === 4 && at().length === 4 && whole() && eq(one.ledger().map((l) => [l.n, l.state]), [1, 2, 3, 4].map((n) => [n, 'made'])) && await clean(w) === true, '“Latest only” and four IDEAS: every one stays whole, once, made once, and THE SERVER LETS ALL FOUR GO', [c, at(), one.ledger().map((l) => [l.n, l.state]), await clean(w)]);
  await w.save(...note('idea 1', { decisions: ['the thing number 1 is settled'] })); await w.save(...note('idea 5', { decisions: ['the thing number 5 is settled'] })); const z = await press(one); const z2 = await press(one);
  ok(z.ok && z2.ok && at().length === 5 && whole() && await clean(w) === true, 'the first one said again and a new one: the same words are the same idea, the new one stands beside, nothing waits on the server', [z.value?.cloud, at(), await clean(w)]); await end(w);
}
{
  const w = await world(Array.from({ length: 6 }, (_, i) => note(`note ${i + 1} of the day`, { decisions: Array.from({ length: 12 }, (_, k) => `decision ${i + 1}.${k + 1} about the ${'very '.repeat(20)}long matter`) }))); const q = await press(w.one); const days = w.files().filter((f) => /work\/state\/site\/handoffs\//.test(f));
  ok(q.ok && q.value.cloud.made.length === 6 && days.length === 1 && Array.from({ length: 6 }, (_, i) => times(w.onMain(days[0]), `note ${i + 1} of the day`) >= 1).every(Boolean) && await clean(w) === true, 'six long notes of one day: one file, all of them whole', [q.value?.cloud, days, await clean(w)]); await end(w);
}
{
  const w = await world(); w.db().prepare('UPDATE saves SET at = ? WHERE n = 3').run(new Date(Date.now() + 864e5).toISOString()); const q = await press(w.one); ok(q.ok && eq(q.value.cloud.waits, [{ n: 3, why: 'clock-ahead' }]) && q.value.cloud.made.length === 4 && await clean(w) === true, 'the server’s clock was a day ahead for one save: it waits, whole, and holds nobody up', [q.value?.cloud, await clean(w)]);
  const z = await press(w.one); ok(z.ok && z.unsent.some((s) => s.n === 3) && z.unsent.length === 1, 'ITS RECORD STAYS HERE although GitHub has its line: it can still be made', z.unsent); await end(w);
}
{
  // The START of a brain waits for its time: its later saves must not be written off as saves of a brain that never was.
  const w = await world([['claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nWe sell kilns.' }], page('Early', 'A page of the brain that waits.'), note('a note at home')]); w.db().prepare('UPDATE saves SET at = ? WHERE n = 1').run(new Date(Date.now() + 864e5).toISOString()); const q = await press(w.one); const c = q.value?.cloud;
  ok(q.ok && eq(c.made.map((m) => m.n), [3]) && !c.left.length && !w.one.ledger().some((l) => l.n === 2 && l.state === 'left') && eq(q.unsent.map((s) => s.n).filter((n) => n < 3), [1, 2]) && eq(w.rule(), []), 'the start of a brain waits: ITS LATER SAVES WAIT TOO, a save of another brain goes on', [c, q.unsent, w.rule()]); await end(w);
}
{
  const w = await world([FIVE[0]]); const { one } = w; await one.run('keepAll', { value: false }); const mine = []; const add = async (i) => mine.push((await w.save(...note(`cloud note ${i}`, { ...ACME, decisions: [`the thing number ${i} is settled`] }))).n);
  await add(1); await add(2); w.refuse(true); await one.press(); w.refuse(false); await add(3); await add(4); const q = await press(one); const last = (n) => one.ledger().filter((l) => l.n === n).reduce((a, b) => (b.made >= a.made ? b : a), { made: '', state: null }).state;
  ok(q.ok && [mine[0], mine[1]].every((n) => last(n) === 'by-setting') && last(mine[3]) === 'made' && await clean(w, { dropped: mine.slice(0, 2) }) === true, '“Latest only” over two presses: a note that was made and later gave way is written down as dropped by his setting. A line `made` never stands for a text that is gone', [one.ledger().map((l) => [l.n, l.state]), await clean(w, { dropped: mine.slice(0, 2) })]); await end(w);
}

section('§5 changed at home before the backup');
{
  const w = await world(); const { one } = w; one.write('work/state/site/project.json', JSON.stringify({ v: 1, team: { v: 1 } })); const q = await press(one); ok(q.ok && eq(q.value.cloud?.left, [{ n: 3, why: 'team-project' }]) && q.value.cloud.made.length === 4 && !w.files().some((f) => /^work\/state\/site\/claude/.test(f)) && eq(w.rule(), []), 'THE PROJECT BECAME A TEAM PROJECT: the note stays out of it, its text is kept beside', [q.value?.cloud, w.rule()]); await end(w);
}
{
  const w = await world(FIVE.slice(0, 2)); const { one } = w; await one.press(); await one.run('rename', { from: 'acme', to: 'ovens' }); for (const s of FIVE.slice(3)) await w.save(...s); const q = await press(one); ok(q.ok && q.value.cloud.made.every((m) => m.domain === 'ovens') && times(one.text('ovens/wiki/concepts/login.md'), '15 euro in June') === 1 && !existsSync(one.at('acme')) && eq(w.rule(), []), 'he gave the brain another name: later saves go there, by its id, not into a new “acme”', [q.value?.cloud, w.rule()]);
  await press(one); w.look(); const a = await w.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'x', summary_content: 'x' }); ok(!a.saved && a.now === 'ovens', 'and the phone hears the new name', a); await end(w);
}
{
  const w = await world(); const { one } = w; await one.press(); w.refuse(true); await w.save(...page('New', 'A new word.')); await one.press(); const was = w.manifest().cloud.through; const s = await one.run('setup'); ok(was === 5 && w.manifest().cloud.through === 5 && (await w.admin('count')).saves === 1, 'A PRESS IN SETUP while the pages are committed here but not on GitHub: the server lets nothing go for it', [s, w.manifest().cloud]); w.refuse(false); const q = await press(one); ok(q.ok && await clean(w) === true, 'the next backup does'); await end(w);
}

section('§6 GitHub and this disk');
{
  const w = await world(); const { one } = w; const hook = path.join(w.remote, 'hooks/post-receive'); mkdirSync(path.dirname(hook), { recursive: true }); writeFileSync(hook, '#!/bin/sh\nkill -9 $PPID\n', { mode: 0o755 }); const r = await one.press(); rmSync(hook); ok(w.onMain('acme/wiki/concepts/login.md') !== null, `GitHub took the push, but its answer was lost (the press ${r.ok ? 'did not notice' : 'failed'})`, r);
  const files = one.all().filter((f) => /^(acme|work)\//.test(f)).map((f) => [f, one.text(f)]); const q = await press(one); ok(q.ok && !q.value.cloud?.made?.length && eq(one.all().filter((f) => /^(acme|work)\//.test(f)).map((f) => [f, one.text(f)]), files) && one.ledger().length === 5 && await clean(w) === true, 'NOTHING IS MADE TWICE, nothing is put back, and the server lets go', [q, await clean(w)]); await end(w);
}
{
  const w = await world(); const { one } = w; w.refuse(true); await one.press(); w.refuse(false); rmSync(path.join(one.user, 'cloud-unsent'), { recursive: true, force: true }); const two = await w.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nx\n'); await two.run('press'); const q = await press(one); const login = one.text('acme/wiki/concepts/login.md');
  ok(q.ok && ['14 euro', '15 euro in June'].every((x) => times(login, x) === 1) && await clean(w) === true, 'the records of this computer are lost before the push: nothing goes back, nothing is made twice, all is sent', [q, login, await clean(w)]); await end(w);
}
{
  const w = await world(); const { one } = w; const hook = path.join(w.remote, 'hooks/post-receive'); mkdirSync(path.dirname(hook), { recursive: true }); writeFileSync(hook, '#!/bin/sh\nkill -9 $PPID\n', { mode: 0o755 }); await one.press(); rmSync(hook); const two = await w.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nx\n'); await two.run('press'); const q = await press(one); const login = one.text('acme/wiki/concepts/login.md') || '';
  ok(q.ok && !q.value.cloud?.made?.length && one.ledger().length === 5 && w.onMain('acme/wiki/concepts/login.md') === login && ['14 euro', '15 euro in June'].every((x) => times(login, x) === 1) && await clean(w) === true, 'the same, and the other computer sends something: PAGES THAT ARE ON GITHUB ALREADY ARE NOT PUT BACK, or this backup would delete them there', [q, login, await clean(w)]); await end(w);
}
{
  const w = await world(); const { one } = w; w.refuse(true); await one.press(); w.refuse(false); one.remove('acme/wiki/concepts/login.md'); const two = await w.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nx\n'); await two.run('press'); const q = await press(one); const z = await press(one); const c = await w.admin('count');
  ok(q.ok && z.ok && one.text('acme/wiki/concepts/login.md') === null && w.onMain('acme/wiki/concepts/login.md') === null && eq(w.rule(), []), 'HE DELETES A PAGE THAT TWO SAVES WROTE, before it was sent: it stays deleted, and no text goes from the server that stands nowhere', [q, z, c, w.rule()]);
  const kept = w.files().filter((f) => /cloud-saves\/kept\//.test(f)).map((f) => w.onMain(f)).join(''); ok(c.saves === 0 && eq(q.value.cloud?.left, [{ n: 2, why: 'page-gone' }, { n: 4, why: 'page-gone' }]) && kept.includes('It costs 14 euro.') && kept.includes('15 euro in June'), 'AND NOTHING WAITS FOR A PRESS: the whole texts of both saves stand in kept/, so the server lets go of them and of all that follow', [c, q.value.cloud]); await end(w);
}

section('§7 killed while it puts back');
{
  const wrong = []; let killed = 0;
  for (const k of [4, 9, 15, 24, 34]) {
    const w = await world(); const { one } = w; w.refuse(true); await one.press(); one.write('acme/wiki/concepts/login.md', `${one.text('acme/wiki/concepts/login.md')}\nHIS WORDS\n`); w.refuse(false); const two = await w.second(); two.write('work/wiki/concepts/two.md', '# Two\n\nx\n'); await two.run('press');
    const r = await one.press({}, { stopAt: k }); if (r.killed) killed++; rmSync(path.join(one.base, '../app/.knowledge-git/index.lock'), { force: true }); const q = await press(one); const login = one.text('acme/wiki/concepts/login.md') || '';
    if (!q.ok || !login.includes('HIS WORDS') || !['14 euro', '15 euro in June'].every((x) => times(login, x) === 1) || await clean(w) !== true) wrong.push([k, q, login, await clean(w)]); await end(w);
  }
  ok(killed >= 4 && !wrong.length, `at ${killed} of 5 places: the next press finishes it, his words are there, every save once`, wrong.slice(0, 1));
}

section('§8 many, by chance');
{
  let seed = 21; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }; const WORDS = 'kiln clay price shop invoice Kranj Ljubljana glaze oven customer June October delivery transport colour temperature order tile roof painter contract offer'.split(' '); const say = (n) => Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]).join(' ');
  const total = process.env.CURATOR_STORIES === 'all' ? 400 : 40; const w = await world([['claude', 'start_project', { project: 'Acme', brief: `# Acme\n\n${say(80)}.` }]]); const { one } = w; const names = Array.from({ length: 12 }, (_, i) => `concepts/${WORDS[i].toLowerCase()}-${i}.md`);
  const from = process.env.CURATOR_STORIES_TEXTS; const real = !from ? [] : readdirSync(from, { recursive: true }).map(String).filter((f) => /[\\/]wiki[\\/](concepts|entities)[\\/][^\\/]+\.md$/.test(f)).map((f) => ({ path: `${/entities/.test(f) ? 'entities' : 'concepts'}/${path.basename(f)}`, content: readFileSync(path.join(from, f), 'utf8').replace(/^---\r?\n[\s\S]*?\n---\r?\n/, '') })).filter((p) => /^[a-z0-9][a-z0-9-]*\.md$/i.test(path.basename(p.path)) && p.content.trim() && Buffer.byteLength(p.content) < 40000);
  for (let i = 2; i <= total; i++) {
    if (real.length) { const p = real[rnd(real.length)], q = real[rnd(real.length)]; const a = await w.save(...page(`${path.basename(p.path, '.md')} ${i}`, `## Key Takeaways\n- ${say(12)} ${i}`, p.path === q.path ? [p] : [p, q])); if (!a.saved) log(`    (refused: ${a.reason})`); continue; }
    if (i === 199 || i === 398) w.db().prepare("DELETE FROM meta WHERE k LIKE 'own:given:%'").run();   // the 200 of a day are not the matter here
    const a = rnd(4) === 0 ? await w.save(...note(`${say(5)} ${i}`, { next_steps: [say(9), say(7)], decisions: [`${say(12)}: ${rnd(900)} euro`] })) : await w.save(...page(`${say(3)} ${i}`, `## Key Takeaways\n- ${say(14)} ${i}\n- ${say(9)}, ${rnd(9000)} euro\n\n## Notes\n${say(40)}.`, Array.from({ length: rnd(4) }, () => ({ path: names[rnd(12)], content: `# ${say(2)}\n\n${say(20)} ${i}.\n\n## Key Facts\n- ${say(8)}: ${rnd(5000)} euro\n\n## Notes\n${say(30)}.` }))));
    if (!a.saved) throw new Error(JSON.stringify(a));
  }
  const t0 = Date.now(); let q = await press(one), presses = 1; const size = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map((f) => statSync(path.join(d, String(f)))).filter((s) => s.isFile()).reduce((a, s) => a + s.size, 0) : 0); const box = size(path.join(one.user, 'cloud-unsent')); while (q.ok && q.value.cloud?.more && presses < 9) { q = await press(one); presses++; } const ms = Date.now() - t0;
  const lines = one.ledger(); const parted = lines.filter((l) => l.kept > 0 && !/^plan/.test(l.why || '')).length; tally(w);
  ok(q.ok && lines.length >= (real.length ? 1 : total) && await clean(w) === true, `${total} saves in ${presses} press(es), ${ms} ms, ${Math.round(box / 1024)} KB of records: THE RULE holds for every line`, [q, await clean(w)]);
  log(`    PROOF 1: ${parted} of ${lines.length} saves left lines in kept/ (over one in ten with real texts: stop and ask). PROOF 4: ${Math.round(ms / total)} ms and ${Math.round(box / total)} bytes a save.`);
  log(`    The last look of a press found something new for ${secondLines} save(s) in all stories.`); await w.close();
}

section('§9 May save while another computer backed up last');
{
  const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const sendSwitch = (pc, opts) => {
    const code = `
      import path from 'node:path';
      import { pathToFileURL } from 'node:url';
      const app = (f) => import(pathToFileURL(path.join(process.env.REPO, f)).href);
      const C = await app('src/brain/config.js'); C.__setDomainsDirOverride(process.env.CURATOR_TEST_DOMAINS_DIR);
      const sync = await app('src/brain/sync.js');
      sync.__setSyncTestOverrides({ gitDir: path.join(process.env.HOME_APP, '.knowledge-git'), configFile: path.join(process.env.HOME_APP, '.sync-config.json') });
      const CP = await app('src/brain/cloud-publish.js');
      CP.__setServerProbeForTest(async () => true);
      const out = await CP.sendAfterPress(JSON.parse(process.env.OPTS));
      process.stdout.write('\\n' + JSON.stringify(out) + '\\n');
    `;
    const file = path.join(T, 'send-switch.mjs'); writeFileSync(file, code);   // a file, not -e: the index is built in a thread, which would inherit --input-type
    const out = execFileSync(process.execPath, [file], {
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_TERMINAL_PROMPT: '0', TZ: 'UTC',
        REPO, HOME_APP: path.join(path.dirname(pc.base), 'app'), OPTS: JSON.stringify(opts),
        CURATOR_TEST_USER_DATA_DIR: pc.user, CURATOR_TEST_DOMAINS_DIR: pc.base, CURATOR_TEST_LOG_FALLBACK_DIR: pc.user, CURATOR_NO_OPEN: '1',
      },
      encoding: 'utf8',
    });
    return JSON.parse(out.trim().split('\n').pop());
  };
  const w = await X.makeWorld(path.join(T, `w${++worlds}`)); const { one } = w; const two = await w.second();
  two.write('work/wiki/concepts/two.md', '# Two\n\nfrom two\n'); await two.press();
  await one.run('records', { recording: { claude: true, chatgpt: false } });
  const asked = sendSwitch(one, { opened: true });
  ok(asked && asked.ok === false && asked.line === 'Press Back up now to open it.', 'second computer backed up last: switching May save on asks for Back up now', asked);
  const again = sendSwitch(one, { opened: true });
  ok(again && again.ok === false && again.line === 'Press Back up now to open it.', 'settings file already on main while still behind: still asks for Back up now', again);
  const off = sendSwitch(one, { opened: false });
  ok(!off || off.ok !== false, 'other callers / switching off while behind: no Back up now line', off);
  await press(one); w.look();
  const rec = await w.admin('recording', { recording: { claude: true, chatgpt: false } });
  const saved = await w.save(...note('after backup'));
  ok(rec.ok && saved.saved === true, 'after Back up now, the phone’s save is taken', [rec, saved]);
  await end(w);
  const w2 = await X.makeWorld(path.join(T, `w${++worlds}`));
  await w2.one.run('records', { recording: { claude: true, chatgpt: false } });
  const quiet = sendSwitch(w2.one, { opened: true });
  ok(quiet && quiet.ok === true && quiet.pushed === true && !!w2.manifest()?.cloud, 'with no other computer: switching May save on publishes and says nothing', [quiet, !!w2.manifest()?.cloud]);
  await end(w2);
}
done();

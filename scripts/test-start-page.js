#!/usr/bin/env node
/**
 * test-start-page.js: the page of one start list, as markup (v4.26.0, stage 3; the browser half is e2e-start-list.mjs).
 *
 *   §1 every field at its cap stands in full, above the press, behind no chevron (must 1)
 *   §2 an agent's text is text, each piece in its own element with dir="auto"
 *   §3 which states have a press: ready without a problem, armed; nothing else (musts 5, 6)
 *   §4 a tick only for a finished step of the app itself (must 12); an unread, a partly, an undone thing has none
 *   §5 what changed is marked in its place, what is gone is named
 *   §6 Home's rows and the list of projects · §7 the parts: the project page's own picture, no word of an approval, Simple and Pro
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, SCENES, HARNESSES as H, STEPS, INSTRUCTIONS } from './test-helpers/start-stand-in.mjs';
import { instructionsDrawer, signInDrawer, startHtml } from '../src/public/next/views/start/page.js';
import { homeStartRows, namesOf, newWords, phaseOf, sideStarts, signIns, startedOf, undoneWords, undoWords } from '../src/public/next/views/start/model.js';
import { homeNeeds } from '../src/public/next/views/home/model.js';
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, label, got) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (got === undefined ? '' : ' — ' + String(JSON.stringify(got)).slice(0, 500))); } };
const section = (t) => console.log('\n' + t);
const words = (h) => h.replace(/<wbr>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const html = (scene, s = {}, over) => startHtml(page(scene, 'aaaaaaaaaaaa', over), { armed: true, ...s });
const yes = (h) => { const m = /<button[^>]*id="st-yes"[^>]*>/.exec(h); return !m ? null : / disabled/.test(m[0]) ? 'pale' : 'on'; };

section('§1 every field at its cap');
const long = (n, c) => (c + ' ').repeat(n).slice(0, n - 1) + 'z'; const name40 = 'a' + 'b'.repeat(39);
const many = Object.values(H).concat({ id: 'opencode', name: 'OpenCode' }, { id: 'claude-desktop', name: 'Claude Desktop' });
const tasks = Array.from({ length: 12 }, (_, i) => ({ title: 'T' + i + long(78, 'w'), by: many[1 + (i % 3)] }));
const cap = { goal: 'G' + long(199, 'x'), note: 'N' + long(79, 'y'), tasks, builds: many.slice(1, 4), checks: [many[4]], connect: many.slice(1), plannerMayStart: many.slice(1), atOnce: 4, leftForYou: many.slice(1).map((x) => ({ kind: 'sign-in', harness: x.id, name: x.name })).concat({ kind: 'sign-in-github' }),
  makes: { brain: { name: name40, isNew: true, onPhone: false }, project: 'c' + name40.slice(1), folder: { name: 'd' + name40.slice(1), in: '/Users/ana/A long folder/Projects' }, repository: true } };
const full = html('ready', {}, cap); const before = words(full.slice(0, full.indexOf('id="st-yes"')));
for (const [what, list] of Object.entries({ goal: [cap.goal], note: [cap.note], tasks: tasks.map((t) => t.title), names: [name40, cap.makes.project, cap.makes.folder.name, cap.makes.folder.in], agents: many.map((x) => x.name), limits: ['at most 4 at once', 'Claude Code may start Codex, Antigravity, OpenCode and Claude Desktop'], left: ['Sign in to Codex', 'Sign in to OpenCode', 'Sign in to GitHub'] })) ok(list.every((x) => before.includes(x)), what + ' in full above the press', list.filter((x) => !before.includes(x)));
ok(!/<details|aria-expanded="false"(?![^>]*)|kit-fold|data-kit-row-open/.test(full.replace(/<button[^>]*data-start-menu[^>]*>/, '')), 'nothing behind a chevron');
ok(words(instructionsDrawer(page('ready')).bodyHtml).includes(INSTRUCTIONS.replace(/\s+/g, ' ').trim()), 'Show has the whole fixed text');
ok(/No repository/.test(words(html('own-brain'))) && !/Private repository/.test(html('own-brain')), 'no repository is said, too');
ok(/in your brain balcony-garden/.test(html('own-brain')) && !/a new brain/.test(html('own-brain')) && /This brain is open to Claude & ChatGPT: the project goes there too\./.test(words(html('own-brain'))), 'into a brain he has: said, with who else reads it');
ok(!/open to Claude/.test(html('own-brain', {}, { makes: { ...page('own-brain').makes, brain: { name: 'balcony-garden', isNew: false, onPhone: false } } })), 'and nothing of it when it is closed');

section('§2 an agent’s text is text');
const bad = '<img src=x onerror=alert(1)>"\'&'; const rtl = 'שלום abc';
const h2 = html('changed', {}, { goal: bad, note: rtl, tasks: [{ title: bad, by: H.cx }, { title: rtl, by: H.cx }], changes: [{ where: 'tasks[0].title', what: 'changed', old: '<b>old</b>', now: bad }, { where: 'note', what: 'gone', old: '<i>gone</i>' }] });
ok(!/<img|<b>old|<i>gone/.test(h2), 'nothing of it becomes markup');
ok((h2.match(/<bdi dir="auto">/g) || []).length >= 6 && [bad, rtl].every((t) => h2.includes('<bdi dir="auto">' + t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) + '</bdi>')), 'each piece in an element of its own');
ok(!/<img/.test(startHtml({ ...page('unreadable'), error: bad, project: bad })), 'also what the reader says of a broken list');

section('§3 who has a press');
const want = { ready: 'on', 'own-brain': 'on', alone: 'on', changed: 'pale', many: 'pale', draft: 'pale', taken: 'pale', 'no-parent': 'pale' };
const got = {}; for (const s of Object.keys(SCENES)) { const p = page(s); const canPress = ['ready', 'own-brain', 'alone'].includes(s); got[s] = yes(startHtml(p, { armed: canPress })); }
ok(Object.keys(SCENES).every((s) => got[s] === (want[s] || null)), 'only a list that is ready', got);
ok(yes(html('ready', { armed: false })) === 'pale' && yes(html('ready', { busy: true })) === 'pale', 'pale until it was read, and while a press goes');
const two = html('two-lists', { others: [{ id: 'bbbbbbbbbbbb', name: 'Codex', savedAt: page('ready').savedAt }] });
ok(yes(two) === null && (two.match(/data-st-act="away"/g) || []).length === 2 && /Sent as Claude, 00:01/.test(two) && /Sent as Codex, 00:01/.test(two), 'two lists: none, and Put away at each');
ok(!/data-st-act="away"/.test(html('ready')) && /data-start-menu=/.test(html('ready')), 'else Put away is in the quiet menu only');
ok(/autofocus/i.test(Object.keys(SCENES).map((s) => html(s)).join('')) === false, 'nothing asks for the focus');

section('§4 ticks');
const ticks = (h) => (h.match(/class="kit-mk kit-mk-ready[ "]/g) || []).length;
ok(['ready', 'changed', 'draft', 'taken', 'undone'].every((s) => ticks(html(s)) === 0), 'none before the press and none after Undo');
ok(ticks(html('started')) === 5, 'started: brain, project, folder, connected, instructions', ticks(html('started')));
STEPS.forEach((s, i) => { const p = page('started'); p.run.steps = p.run.steps.filter((x) => x.name !== s); const n = ticks(startHtml(p)); const own = ['folder', 'brain', 'project', 'connect', 'instructions'].includes(s); ok(n === (own ? 4 : 5), 'without the step ' + s + (own ? ' its tick is missing' : ' no tick changes'), n); });
{ const p = page('started'); p.run.instructionsThere = false; ok(ticks(startHtml(p)) === 4, 'a file one of the agents needs is not in the folder: no tick at the instructions, though the step was done'); p.run.instructionsThere = true; ok(ticks(startHtml(p)) === 5, 'all there: the tick'); }
{ const p = page('planned'); p.work.word = 'done'; ok(/1 of 4 done/.test(words(startHtml(p))), 'the word is the project page’s: done where the plan says done'); }
{ const p = page('ready'); p.instructions.also = [{ file: 'CLAUDE.md', text: '@AGENTS.md\n' }]; ok(/AGENTS\.md .*CLAUDE\.md @AGENTS\.md/.test(words(instructionsDrawer(p).bodyHtml)), 'Show names every file, with what is in it'); }
ok(ticks(html('partly')) === 4 && /Connect Codex/.test(words(html('partly'))) && !/Codex is connected/.test(html('partly')), 'connected in part is not connected');
{ const p = page('partly'); p.connect = [H.cx, H.ag]; p.run.connect = [{ ...H.cx, seen: true }, { ...H.ag, seen: false }]; const t = words(startHtml(p)); ok(/Codex is connected/.test(t) && /Antigravity gets connected/.test(t) && /Connect Antigravity/.test(t) && !/Connect Codex/.test(t), 'one of two connected: each says its own', t.slice(0, 500)); }
const repo = /<div class="rd-tile[^"]*">(?:(?!<div class="rd-tile).)*Private repository.*?<\/div>/.exec(html('started'))[0]; ok(/is-add/.test(repo) && /kit-mk-off/.test(repo) && /Claude makes it next/.test(repo), 'the repository never has one');
const p4 = page('started'); ok(signIns(p4).length === 1 && signIns(p4, ['codex']).length === 0 && ticks(startHtml(p4, { done: ['codex'] })) === 5, '“Done” takes the row away and ticks nothing');
p4.run.connect[0].seen = true; ok(signIns(p4).length === 1, 'connected is not signed in: the row stays');
p4.work = { ...p4.work, agents: [{ id: 'codex', saved: page('ready').savedAt }] }; ok(signIns(p4).length === 0 && ticks(startHtml(p4)) === 5, 'an agent that saved in the project needs no sign-in row, and that ticks nothing');
ok(!/password/.test(words(signInDrawer(page('started'), signIns(page('started'))[0]).bodyHtml)) && /Your password stays between you and Codex/.test(signInDrawer(page('started'), signIns(page('started'))[0]).drawer.headHtml), 'Show me never asks for a password');

section('§4b what is said after the press was read');
{
  const w = words(html('started')); ok(/0 of 3 merged/.test(w) && /Ready to start/.test(w), 'no plan yet: the words of picture 7', w.slice(0, 900));
  const h = html('planned'); const p = words(h); ok(/1 of 4 merged/.test(p) && (h.match(/data-seg="done"/g) || []).length === 1 && (h.match(/class="lv-seg"/g) || []).length === 4, 'with a plan: its tasks and those done');
  ok(/In progress/.test(p) && /Book a place then Send an e-mail/.test(p) && !/next Show the classes/.test(p) && /No task/.test(p) && !/Ready to start|Sign in to Codex/.test(p), 'each agent as the plan has it', p);
  const n = page('started'); delete n.work; const q = words(startHtml(n)); ok(!/of 3 (done|merged)|Ready to start/.test(q) && /3 tasks/.test(q), 'nothing read: neither is said', q);
  const g = page('started'); g.run.place = null; const gone = startHtml(g); ok(!/st-continue|st-setup/.test(gone) && /st-undo/.test(gone), 'the project is not here any more: no door that leads nowhere');
  g.run.place = { brain: 'my-studio', project: 'yoga-place' }; ok(/yoga-place/.test(startHtml(g)), 'renamed: the doors lead to its name of today');
}
ok(/The brain yoga-studio stays; delete it with Delete/.test(words(html('undone'))) && !/Trash/.test(words(html('undone'))), 'after Undo: what the server says happened');
ok(undoneWords({ ...page('undone'), run: { ...page('undone').run, undone: undefined } }) === 'The folder and the repository stay.', 'and without its word only what always stays');
{
  const b = { ok: true, id: 'aaaaaaaaaaaa', state: 'started', project: 'yoga-booking', sentAs: null, problems: [], error: 'The note of this start cannot be read, so it cannot be finished.', run: { runId: 'r', state: 'halfway', steps: [], connect: [], canUndo: true, canFinish: false, damaged: true }, record: null };
  const t = startHtml(b); ok(/st-undo/.test(t) && !/st-finish|Tell/.test(t) && /cannot be finished/.test(t), 'a start whose note is damaged has Undo, no Finish');
  const s = page('halfway'); s.run.canFinish = false; const u = startHtml(s); ok(/st-undo/.test(u) && !/st-finish/.test(u) && /Undo stopped before it was through/.test(u), 'an Undo that stopped has Undo, no Finish');
}

{ const n = (folder) => { const x = page('undone'); x.run.undone = { what: 'brain', goes: 'stays', why: 'nothing-made', folder }; return undoneWords(x); }; ok(n(false) === 'Nothing had been made yet.' && n(true) === 'Only the folder had been made. It stays.', 'undone before anything was made: said so'); }

section('§5 what changed');
ok(newWords(page('changed')).title + newWords(page('changed')).quote === 'New: Cancel a booking' && newWords(page('many')).title === '3 things are different', 'one is named, several are counted');
const h5 = html('many'); ok((h5.match(/>New</g) || []).length === 2 && /was “<bdi dir="auto">A page where people book a yoga class\.<\/bdi>”/.test(h5) && /Gone: “<bdi dir="auto">Take the money/.test(h5), 'marked in place, old beside new, what is gone is named');
ok(/data-seg="need"/.test(html('changed')) && !/data-seg="need"/.test(html('ready')), 'its bar is amber');
for (const [where, re] of [['brain', /a new brain/], ['folder', /in \/Users/], ['repository', /on GitHub/], ['plans', /Claude plans/], ['builds', /builds · this/], ['checks', /checks · this/], ['limits', /at most 2/], ['note', /E-mail password/], ['leftForYou', /Sign in to Codex/]]) { const h = html('changed', {}, { changes: [{ where, what: 'changed', old: 'x', now: 'y' }] }); ok(re.test(words(h)) && (h.match(/>New</g) || []).length === 1, where + ' is marked once in its place', (h.match(/>New</g) || []).length); }

section('§6 Home and the list of projects');
const list = (state, o = {}) => ({ id: state, state, project: 'yoga-booking', sentAs: H.cl, savedAt: page('ready').savedAt, ...o });
const rows = homeStartRows({ lists: [list('ready'), list('changed', { project: 'b' }), list('draft', { project: 'c' }), list('ended', { project: 'd' }), list('started', { project: 'e' }), list('two-lists', { project: 'f' }), list('two-lists', { id: 'x', project: 'f' }), list('unreadable', { project: null, error: 'Broken.' })], halfway: [{ id: 'h', project: 'g' }], elsewhere: [{ brain: 'yoga-studio', project: 'k', version: 2, computer: 'Travel MacBook', at: page('ready').savedAt }] });
ok(rows.map((r) => r.title).join('|') === 'g stopped halfway|yoga-booking waits for your yes|b waits for your yes|Two lists for f|A list from Claude cannot be read|Started on Travel MacBook at 00:01', 'one row for each that needs him', rows.map((r) => r.title));
ok(rows[1].detail === 'Claude’s list is ready' && rows[1].fix.label === 'Look', 'the words of picture 5');
ok(homeStartRows(null).length === 0 && homeNeeds({ starts: { lists: [list('ready')] } }).some((r) => r.key === 'start:ready' && r.fix.kind === 'start'), 'Home has them among its needs');
ok(sideStarts({ lists: [list('ready'), list('draft', { id: 'q' }), list('ended', { id: 'w' })] }).map((x) => x.id + x.need).join() === 'readytrue,qfalse', 'among the projects: what still waits');
ok(startedOf({ lists: [list('started')] }, 'yoga-studio', 'yoga-booking') && !startedOf({ lists: [list('ready')] }, 'yoga-studio', 'yoga-booking'), 'a started project finds its page again');

section('§7 the parts and the words');
const both = namesOf(page('ready', 'a', { checks: [{ id: 'claude-desktop', name: 'Claude Desktop' }] })); ok(both(H.cl) === 'Claude Code' && namesOf(page('ready'))(H.cl) === 'Claude', 'two of one maker keep their whole names');
const files = readdirSync(path.join(REPO, 'src/public/next/views/start')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(REPO, 'src/public/next/views/start', f), 'utf8'));
ok(!/approved|authori[sz]ed|permitted/i.test(files.join('') + Object.keys(SCENES).map((s) => words(html(s))).join('')), 'no word of an approval');
ok(!/pro\.js|isPro|uiDetail/.test(files.join('')), 'Simple and Pro are the same page');
const panel = readFileSync(path.join(REPO, 'src/public/next/views/projects/panel.js'), 'utf8'); ok(/return flowHtml\(card, bs\.length/.test(panel) && /return boxHtml\(\{ k, open/.test(panel) && files.some((f) => /flowHtml\(card/.test(f)), 'the project page and this one draw Who builds what with the same functions');
ok(/goes to the Trash\.$/.test(undoWords(page('started'), { what: 'brain', goes: 'trash' })) && /because it was backed up already/.test(undoWords(page('started'), { what: 'project', goes: 'stays', why: 'sent' })), 'Undo says before what goes');
ok(/goes to the Trash\. Codex gets disconnected\.$/.test(undoWords(page('started'), { what: 'brain', goes: 'trash', apps: ['Codex gets disconnected.'] })), '…and which agent apps it disconnects, by name');
{ const x = page('undone'); x.run.undone.apps = ['Codex stays connected: another project uses it.']; ok(/if you want\. Codex stays connected: another project uses it\./.test(words(html('undone')) + words(startHtml(x))), 'after Undo: which stay connected'); }
ok(phaseOf({ ...page('started'), run: { state: 'undoing', steps: [] } }) === 'undoing' && !/Stopped halfway/.test(startHtml({ ...page('started'), run: { ...page('started').run, state: 'undoing' } })), 'an Undo that goes is not “stopped halfway”');
ok(Object.keys(SCENES).every((s) => (html(s).match(/data-kit-btn="primary"/g) || []).length <= 1), 'one filled press at most');
console.log(`\ntest-start-page: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

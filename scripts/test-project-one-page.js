/**
 * ONE PROJECT IS ONE PAGE (v4.23.0; owner decision 3 of 2026-12-22, picture 3). OFFLINE.
 *
 * The REAL markup (views/projects/{page,tasks,panel,read-page}.js) and the REAL gatherers lifted from
 * views/memory.js, driven in plain Node:
 *   §1 the order of the page: with a plan, without one, before the first save, several people, an earlier moment
 *   §2 what needs the person: red before amber, a question in its own words, the count is the rows, one primary
 *   §3 the last handoff: the agent's own words, never rewritten; what is not shown is said and one press away
 *   §4 who builds what: one press per task, its state in its place; a dozen agents; all done; no agent twice
 *   §5 what they know: the tiles, and the two lines at the foot
 *   §6 the panels: every save (range, earlier work, where the files are), which agent can continue, how much they read
 *   §7 the list on the left: those that need you first, search and counts from LONG_LIST on, the open one never hidden
 *   §8 a broken way is said on the page; an address of a tab that is gone lands on its content
 *   §9 gone: the tabs, the time line, "How it travels", every reading of the Pro switch
 *   §10 a ceiling on words and presses, on a calm and on a bad day (what needs the person does not count)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

// shared/{listbox,markdown}.js import app.js (a browser module): stubbed as test-what-they-read does.
const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function navigate(){}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript,' + encodeURIComponent(STUB) + '", shortCircuit: true }; return n(s,c); }'));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(ROOT, 'src/public/next');
const P = await import('../src/public/next/views/projects/page.js');
const T = await import('../src/public/next/views/projects/tasks.js');
const PN = await import('../src/public/next/views/projects/panel.js');
const RM = await import('../src/public/next/views/projects/read-model.js');
const RP = await import('../src/public/next/views/projects/read-page.js');
const MD = await import('../src/public/next/shared/markdown.js');
const SB = await import('../src/public/next/shared/sidebar.js');
const BTN = await import('../src/public/next/shared/button.js');
const NT = await import('../src/public/next/shared/notice.js');
const FM = await import('../src/public/next/shared/format.js');
const MV = readFileSync(join(NEXT, 'views/memory.js'), 'utf8');

let pass = 0; let fail = 0;
const ok = (cond, name, detail) => { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const count = (h, re) => (String(h).match(re) || []).length;
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
function lift(name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(MV);
  if (!m) throw new Error('lift: ' + name + ' not found');
  let p = MV.indexOf('(', m.index); let d = 0;
  for (; p < MV.length; p++) { if (MV[p] === '(') d++; else if (MV[p] === ')' && --d === 0) { p++; break; } }
  let i = MV.indexOf('{', p); d = 0;
  for (; i < MV.length; i++) { if (MV[i] === '{') d++; else if (MV[i] === '}' && --d === 0) { i++; break; } }
  return MV.slice(m.index, i).replace(/^\n/, '').replace(/^export /, '');
}
const SNOOZE_RULE = await import('../src/public/next/shared/needs-snooze-rule.js');
const run = (names, env) => new Function(...Object.keys(env), names.map(lift).join('\n') + '\nreturn { ' + names.join(', ') + ' };')(...Object.values(env));

// ── one invented project ───────────────────────────────────────────────────
const agent = (id, name, role, x = {}) => ({ agent: id + '/mac', name: name + ' · Studio Mac', harness: id, role, here: true, lastSaved: ago(5), ...x });
const AGENTS = [agent('claude-code', 'Claude Code', 'orchestrator'), agent('antigravity', 'Antigravity', 'worker', { lastSaved: ago(1) }), agent('codex', 'Codex', 'worker', { presence: 'in-use-now' })];
const task = (n, title, state, by, x = {}) => ({ id: 'T-00' + n, title, state, byAgent: by + '/mac', by: by + ' · Studio Mac', source: 'spec', ...x });
const TASKS = [
  task(1, 'Offline test on the kiosk', 'blocked', 'antigravity', { needsYou: 'answer', source: 'report', reportNote: 'May I test on the real kiosk on Thursday?' }),
  task(2, 'Captions for the eleven machines', 'in-progress', 'codex', { source: 'report', since: ago(20) }),
  task(3, 'Large type for the wall panel', 'todo', 'antigravity'), task(4, 'Opening hours page', 'todo', 'codex'), task(5, 'Site map', 'merged', 'codex')];
const respOf = (tasks, agents = AGENTS, x = {}) => ({ ok: true, on: true, orchestration: { orchestrator: { agent: 'claude-code/mac', name: 'Claude Code · Studio Mac', here: true }, agents },
  spec: { present: true, version: 1, goal: 'The exhibit site runs on the kiosk without the internet for the opening week.', saved: ago(9) }, tasks, needsYou: tasks.filter((t) => t.needsYou).map((t) => t.id), ...x });
const HANDOFF = '## Where things stand\n\nThe plan for the opening week is ready. The site loads from the kiosk’s own copy when the cable is out.\n\n## Next steps\n\n1. captions for the other seven, then the opening hours page\n2. ask about the printer\n\n## Traps\n\nThe old cable.\n';
const need = (id, reason, detail, label = 'Fix in Setup') => ({ id, reason, detail, icon: 'computer', fix: { label, attrs: { 'data-setup-act': 'sync' } } });
const NEWER = need('sync', 'Travel MacBook saved newer handoffs; they’re waiting in your backup on GitHub.', 'Back up now before you start the agent.', 'Back up now');
const RED = { id: 'red:harness:antigravity', tool: 'antigravity', icon: 'harness', reason: 'Antigravity', detail: 'It failed to connect on this computer', fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{}' } } };
const last = (x = {}) => ({ by: 'Claude Code · Studio Mac · 11:51', text: HANDOFF, headline: 'Plan ready', md: MD.renderMarkdown, ...x });
const FOOT = { canContinue: 'Which agent can continue here: 2 of 2', howMuch: 'How much they read: 2% of their memory' };
const page = (x = {}) => P.projectPage({ title: 'exhibit-site', domain: 'early-computing', project: 'exhibit-site', sentence: 'Orchestrated: one agent plans, 2 build.', menuHtml: '<button>···</button>',
  red: [], needs: [], last: last(), foot: FOOT, ...x });
const planned = (tasks, x = {}, agents) => { const resp = respOf(tasks, agents, x.resp); return { tasks: T.tasksModel(resp, { domain: 'd', project: 'p' }), panel: { resp, held: x.held || {}, past: null, band: null, since: null, keptFrom: null, cantWork: x.cantWork || new Set() } }; };
const heads = (h) => [...h.matchAll(/<h2 class="(?:prj-eyebrow|kit-home-needs-head)"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => words(m[1]).replace(/ \d+.*$/, ''));

section('§1 the order of the page');
const full = page({ ...planned(TASKS, { cantWork: new Set(['antigravity']) }), red: [RED], needs: [NEWER] });
ok(JSON.stringify(heads(full)) === JSON.stringify(['An agent can’t work', 'Needs you', 'Who builds what', 'The last handoff', 'What they know at the start']), 'with a plan: what needs me, who builds what, the last handoff, what they know', heads(full).join(' | '));
const noPlan = page();
ok(JSON.stringify(heads(noPlan)) === JSON.stringify(['The last handoff', 'What they know at the start']) && !/Goal|lv-goal|No agent plans/.test(noPlan), 'without a plan the goal block is left out, and nothing stands in its place', heads(noPlan).join(' | '));
const first = page({ rail: { steps: [{ label: 'Connect an agent harness', state: 'now' }, { label: 'Tell it', state: 'todo' }], actions: [{ label: 'Copy the first message', attrs: { 'data-setup-act': 'copy-first-task' }, id: 'x' }], note: '' }, last: null, needs: [NEWER] });
ok(JSON.stringify(heads(first)) === JSON.stringify(['Needs you', 'Three steps, then your agent harness remembers', 'What they know at the start']) && !/prj-copy-continue/.test(first), 'before the first save: the needs, the three steps, what they know; nothing to continue yet', heads(first).join(' | '));
ok(/btn-primary[^>]*id="x"/.test(first), 'the pending step’s press is the one primary');
{
  const m = planned(TASKS);
  m.panel.band = { at: ago(600), waiting: true };
  const past = page({ ...m, red: [RED], needs: [NEWER] });
  ok(JSON.stringify(heads(past)) === JSON.stringify(['Who builds what']) && /prj-band/.test(past) && !/Back up now/.test(past), 'an earlier moment is alone on the page', heads(past).join(' | '));
}
ok(/aria-busy|Reading this project/.test(page({ reading: true, last: null })) && !/prj-know/.test(page({ reading: true, last: null })), 'while the project is read: one skeleton, no half page');
ok(/Could not read this project’s handoffs/.test(page({ reading: true, error: 'The disk did not answer.', last: null })), 'a project that cannot be read says so');

section('§2 what needs the person');
ok(count(full, /btn-primary/g) === 1 && /btn-primary[^>]*data-setup-door="\{\}"/.test(full), 'one primary: the first fix of the red list');
const amber = page({ ...planned(TASKS), needs: [NEWER] });
ok(count(amber, /btn-primary/g) === 1 && /btn-primary[^>]*id="prj-task-fix-T-001"/.test(amber), '…and with nothing red, the first of Needs you');
ok(/kit-home-need-over">T-001 Offline test on the kiosk</.test(amber) && /reason">“May I test on the real kiosk on Thursday\?”</.test(amber) && /detail">[^<]*is blocked and waits for your answer\.</.test(amber), 'an agent’s question stands in its own words, its task over it');
ok(count(amber, /class="kit-home-need[ "]/g) === 2 && /kit-count-need[^>]*><span[^>]*><\/span>2</.test(amber), 'the count is the number of rows');
ok(/Back up now before you start the agent/.test(amber) && /Back up now before you start the agent/.test(page({ needs: [NEWER] })), '“… saved newer handoffs … Back up now before you start the agent” is a need, with a plan and without');
ok(!/kit-home-needs/.test(noPlan), 'nothing needs the person: no list, and no word that all is well', '');
{
  const quoted = { ...planned([task(1, 'x', 'blocked', 'codex', { needsYou: 'answer', source: 'report', reportNote: '<img src=x onerror=alert(1)> “Shall I?”' })]) };
  const h = page(quoted);
  ok(!/<img/.test(h) && /&lt;img/.test(h), 'a question is text, never markup');
  const spec = planned([task(1, 'x', 'blocked', 'codex', { needsYou: 'answer', source: 'spec', note: 'Which printer?' })]);
  ok(/“Which printer\?”/.test(page(spec)) && /Claude Code asks you\./.test(page(spec)), 'a task the planner blocked asks with the planner’s words, as the planner');
  const mute = planned([task(1, 'x', 'blocked', 'codex', { needsYou: 'answer', source: 'report' })]);
  ok(/T-001 x/.test(page(mute)) && /is blocked and waits for your answer/.test(page(mute)) && !/“”/.test(page(mute)), 'a blocked task without a question says that it waits, never an empty quotation');
}

section('§3 the last handoff');
{
  const w = P.lastWords(HANDOFF);
  ok(w.stands === 'The plan for the opening week is ready. The site loads from the kiosk’s own copy when the cable is out.' && w.next === 'captions for the other seven, then the opening hours page' && w.more === 1 && !w.cut, 'where it stands, and the first next step, word for word', JSON.stringify(w));
  const h = P.lastHandoffHtml(last());
  ok(/Next:/.test(h) && /and 1 more/.test(h) && /data-kit-row-open="note:latest"/.test(h) && /data-kit-row-open="history"/.test(h), 'more steps are counted; the whole handoff and every save are one press away');
  const long = 'A sentence that says one thing. '.repeat(80);
  const c = P.lastWords('## Where things stand\n\n' + long);
  ok(c.cut && c.stands.length <= P.LAST_MAX && c.stands.endsWith('.') && long.startsWith(c.stands), 'a long text is cut after a sentence, never inside one', c.stands.slice(-40));
  ok(/Only the beginning is shown/.test(P.lastHandoffHtml(last({ text: '## Where things stand\n\n' + long }))) && !/Only the beginning/.test(P.lastHandoffHtml(last())), '…and the page says so, only then');
  ok(P.lastWords('## Where things stand\n\nBODY The map is checked.').stands === 'The map is checked.' && P.lastWords('Body of work is done.').stands === 'Body of work is done.', 'a field’s name an agent wrote into its text ("BODY …") is not shown; ordinary words stay');
  ok(P.lastWords('Only a paragraph, no headings.').stands === 'Only a paragraph, no headings.', 'a handoff without headings is shown as it is');
  ok(P.lastWords('## Notes\n\nOwn heading.').stands === 'Own heading.', 'a handoff with headings of its own shows its first part');
  ok(!/Tasks|T-001 blocked/.test(P.lastWords('## Tasks\n\n- T-001 blocked\n').stands), 'what only an agent needs is not taken for the text');
  ok(/kit-sk-rows/.test(P.lastHandoffHtml(last({ text: null }))) && /Plan ready/.test(P.lastHandoffHtml(last({ text: null }))), 'while it is read: its headline, and its place is kept');
  ok(/Plan ready/.test(P.lastHandoffHtml(last({ text: '' }))) && /empty/.test(P.lastHandoffHtml(last({ text: '', headline: '' }))), 'an empty one shows its headline, or says that it is empty');
  ok(!/<script/.test(P.lastHandoffHtml(last({ text: '## Where things stand\n\n<script>x</script>', by: '<b>x</b>' }))) && !/<b>x/.test(P.lastHandoffHtml(last({ by: '<b>x</b>' }))), 'a handoff is escaped');
}

section('§4 who builds what');
{
  const h = page(planned(TASKS));
  ok(count(h, /class="lv-seg"/g) === 5 && [...h.matchAll(/data-seg="(\w+)"/g)].map((m) => m[1]).join() === 'done,need,on,todo,todo', 'one press per task, finished first, then what waits for the person', [...h.matchAll(/data-seg="(\w+)"/g)].map((m) => m[1]).join());
  ok(/aria-label="T-002 Captions for the eleven machines, in progress"/.test(h) && count(h, /class="lv-seg"(?![^>]*tabindex)/g) === 1, 'each press says its task and state; one tab stop, arrows inside');
  ok(/Claude Code plans · 1 of 5 done/.test(words(h)), 'who plans and how far, in one line');
  ok(/Asks you/.test(h) && /in use now/.test(h) && /then Large type for the wall panel/.test(h) && !/lv-t">T-00/.test(h), 'a box: who, where, since when, its state, its task and the next; no task numbers');
  ok(count(h, /<strong>Antigravity<\/strong>/g) === 1 && count(h, /<strong>Codex<\/strong>/g) === 1 && count(h, /<li class="lv-b"/g) === 2, 'no agent is drawn twice, and the one that plans without a task of its own has no box');
  ok(/Can’t work/.test(page({ ...planned(TASKS, { cantWork: new Set(['antigravity']) }), red: [RED] })), 'an agent that cannot connect says so on its box');
  const done = page(planned(TASKS.map((t) => ({ ...t, state: 'merged', needsYou: null }))));
  ok(/Who built what/.test(done) && /all 5 tasks done/.test(done) && /Copy the text for the next goal/.test(done), 'all done: said, and the text for the next goal');
  const start = page(planned([], { resp: { spec: { present: false } } }));
  ok(/Start here/.test(start) && /btn-primary[^>]*id="prj-panel-copy"/.test(start) && !/lv-seg/.test(start), 'an agent plans and has no plan yet: what to paste, as the one primary');
  const dozen = Array.from({ length: 12 }, (_, i) => agent('codex', 'Codex', 'worker', { agent: 'codex/m' + i, name: 'Codex · Computer ' + (i + 1), here: i === 0 }));
  const many = page(planned(dozen.map((a, i) => ({ ...task(1, 'Work ' + (i + 1), 'in-progress', 'codex'), id: 'T-0' + (10 + i), byAgent: a.agent, by: a.name })), {}, [AGENTS[0]].concat(dozen)));
  ok(count(many, /<li class="lv-b"/g) === 12 && count(many, /class="lv-seg"/g) === 12, 'a dozen agents: a dozen boxes, each task once');
  const crowd = page(planned(Array.from({ length: 14 }, (_, i) => ({ ...task(1, 'Work ' + (i + 1), i % 2 ? 'todo' : 'in-progress', 'codex'), id: 'T-1' + (10 + i) }))));
  ok(/data-pn="rows"/.test(crowd) && /prj-find/.test(crowd) && /prj-col-todo/.test(crowd), 'more than ' + PN.FIND_FROM + ' tasks: the board with its four numbers and Find');
}
{
  const people = [{ person: 1, name: 'Ana Kos', here: true, state: 'in', agents: [] }, { person: 2, name: 'Ben Ito', here: false, state: 'in', asOf: ago(30), agents: [{ id: 'codex', label: 'Codex', computer: 'Lab PC' }] }];
  const resp = respOf(TASKS.map((t, i) => ({ ...t, person: i % 2 ? people[1] : people[0] })), AGENTS, { team: { on: true, you: 'Ana Kos', people, planner: { person: 1, name: 'Ana Kos', here: true, agent: 'Claude Code' }, asked: [], held: [], notices: [] } });
  let h = ''; let err = '';
  try { h = page({ tasks: T.tasksModel(resp, { domain: 'd', project: 'p' }), panel: { resp, held: {}, cantWork: new Set() }, needs: [NEWER] }); } catch (e) { err = e.stack; }
  ok(/data-pn="rows"/.test(h) && /Ben Ito/.test(h) && /prj-person-p2/.test(h), 'several people keep their board: one row per person', err || h.slice(0, 300));
  ok(heads(h).slice(-3).join() === 'Who builds what,The last handoff,What they know at the start' && /Back up now/.test(h), '…in the same page, in the same order', heads(h).join(' | '));
}

section('§5 what they know, and the two lines at the foot');
{
  const doc = (slug, title, x = {}) => ({ slug, title, bytes: 4000, readFirst: false, ...x });
  const read = { domain: 'early-computing', brief: { present: true, text: 'x' }, foundations: { documents: [doc('a.md', 'Architecture', { readFirst: true }), doc('c.md', 'Captions')] }, knowledgeDomains: ['early-computing', 'night-sky'] };
  const t = RM.tilesModel({ read, plan: { version: 1, tasks: 5 }, stats: {} });
  ok(t.map((x) => x.title).join() === 'Brief,Plan,2 documents,2 domains,Add' && t[1].line === '5 tasks' && /^Architecture, Captions/.test(t[2].line) && t[3].line === 'Early computing, Night sky', 'the five tiles', JSON.stringify(t));
  ok(RM.tilesModel({ read }).every((x) => x.id !== 'plan') && RM.tilesModel({ read: { ...read, readonly: true } }).every((x) => x.id !== 'add'), 'no plan: no Plan tile; a read-only copy: no Add');
  ok(/not written yet/.test(RM.tilesModel({ read: {} })[0].line) && RM.tilesModel({ read: {} })[1].title === 'No documents', 'nothing written yet is said');
  const many = RM.tilesModel({ read: { ...read, foundations: { documents: Array.from({ length: 9 }, (_, i) => doc(i + '.md', 'Doc ' + i)) } } }).find((x) => x.id === 'documents');
  ok(many.line === 'Doc 0, Doc 1 and 7 more', 'nine documents: two names and how many more', many.line);
  ok(RM.tilesModel({ read: { ...read, foundations: { documents: [], manifestError: { message: 'bad' } } } }).some((x) => x.title === 'Document list' && x.line === 'it could not be read'), 'a list that cannot be read is said on the tile');
  const h = RP.tilesHtml(t);
  ok(count(h, /<button/g) === 5 && count(h, /aria-haspopup="dialog"/g) === 5 && /id="rd-row-brief"/.test(h), 'each tile is one press with a panel');
  ok(!/<b>x/.test(RP.tilesHtml([{ id: 'brief', icon: 'page', title: '<b>x</b>', line: '<b>x</b>' }])), 'a tile is escaped');
  ok(/id="rd-slot" data-morph-owned/.test(noPlan), 'the page keeps their place and never draws into it');
  ok(/data-kit-row-open="agents"/.test(noPlan) && /data-kit-row-open="reading"/.test(noPlan) && /2 of 2/.test(noPlan) && /2% of their memory/.test(noPlan), 'the two lines say their figure and open their panel');
}

section('§6 the panels');
{
  // v4.24.1: “Every save” is the day view now (views/projects/day): test-handoff-days.js §7.
  ok(/data-setup-act="check"/.test(P.agentsPanel({ state: 'ok', grid: { computers: [{ id: 'here', name: 'Studio Mac', here: true }], rows: [{ id: 'codex', name: 'Codex', mono: 'CX', cells: { here: { kind: 'ready', text: 'Can continue' } } }] }, files: [], skills: [] })), 'which agent can continue: the grid, with Check again');
  const ss = { meter: { layers: [{ key: 'brief', tokens: 1000 }, { key: 'handoff', tokens: 3000 }] }, window: { tokens: 200000 } };
  const f = RP.figuresBody(RM.pictureModel({ ss, receivedAt: Date.now(), now: Date.now() }), { quiet: 'An agent that builds also gets its own tasks.' });
  ok(/2\.0% of a 200k window/.test(words(f)) && /tokens/.test(words(f)) && /words/.test(words(f)) && /rdwin-1000000/.test(f) && /data-rd-dr="budget"/.test(f) && /also gets its own tasks/.test(f), 'how much they read: words and tokens, the window, what comes on top, and the way to change it', words(f));
  const over = RP.figuresBody(RM.pictureModel({ ss: { ...ss, window: { tokens: 3000 } } }));
  ok(/does not fit this window/.test(over), 'a start that does not fit says so');
}

section('§7 the list on the left');
{
  const G = run(['effectiveSave', 'isActiveAge', 'projectPlaces', 'renderProjectGroups'], { escapeHtml: (x) => String(x), ACTIVE_TIERS: ['live', 'recent', 'today'], freshnessTier: (s) => (Number.isFinite(s) && s < 86400 ? 'today' : 'old'), renderSidebarRow: SB.renderSidebarRow, renderSidebarGroup: SB.renderSidebarGroup, identitySlotClass: SB.identitySlotClass, linkButton: BTN.linkButton, fmtCount: FM.fmtCount, IDLE_SHOWN: 3 });
  const p = (project, x = {}) => ({ domain: 'd', project, scopeCount: 1, writtenAt: ago(x.old ? 9000 : 10), ...x });
  const order = (h) => [...h.matchAll(/data-mem-project="([^"]+)"/g)].map((m) => m[1]).join();
  const eyebrows = (h) => [...h.matchAll(/cur-eyebrow">([^<]*)</g)].map((m) => m[1]).join(' | ');
  const needs = (x) => x.need === true;
  const small = [p('a'), p('b', { need: true }), p('c', { old: true }), p('e', { old: true, need: true })];
  const s = G.renderProjectGroups(small, 'd', 'a', { d: 2 }, { needs });
  // v4.27.0: the order somebody is about to press stands; the marks are today's.
  const before = G.projectPlaces(small, () => false);
  const kept = G.renderProjectGroups(small, 'd', 'a', { d: 2 }, { needs, places: before, markOf: (x) => (x.need ? '<i class="mark"></i>' : '') });
  ok(order(kept) === 'a,b,c,e' && /data-mem-project="b"[\s\S]*?class="mark"/.test(kept), 'a held order: no row moves, and the sign stands on its row at once', order(kept));
  const more = small.concat(p('new'));
  ok(order(G.renderProjectGroups(more, 'd', 'a', {}, { needs, places: before })) === 'a,b,c,e' && order(G.renderProjectGroups(more, 'd', 'new', {}, { needs, places: before })) === 'a,b,new,c,e' && order(G.renderProjectGroups(small.slice(1), 'd', 'b', {}, { needs, places: before })) === 'b,c,e', 'while it is held: a new project comes with the next order, the open one is always there, a deleted one goes at once');
  ok(order(s) === 'b,a,e,c' && eyebrows(s) === 'Active | Idle', 'a short list: Active and Idle, those that need you first in each', order(s) + ' / ' + eyebrows(s));
  const big = small.concat(Array.from({ length: 10 }, (_, i) => p('i' + i, { old: true })));
  const l = G.renderProjectGroups(big, 'd', 'a', { d: 2 }, { needs, long: true });
  ok(order(l) === 'b,e,a,c,i0,i1' && eyebrows(l) === 'Need you · 2 | Active · 1 | Idle · 11' && /8 more/.test(l), 'a long list: those that need you first, each group with its count, three idle and how many more', order(l) + ' / ' + eyebrows(l));
  { const at = G.projectPlaces(big, () => false); const h = G.renderProjectGroups(big, 'd', 'a', {}, { needs: (x) => x.project === 'i8', long: true, places: at }); const n = Number((h.match(/(\d+) more/) || [])[1]); ok(order(h).includes('i8') && count(h, /data-mem-project=/g) + n === big.length, 'a held order: a project that needs you now is not behind “more”, and the number is right', order(h) + ' / ' + n); }
  ok(order(G.renderProjectGroups(big, 'd', 'i8', { d: 2 }, { needs, long: true })).includes('i8'), 'the open project is never behind “more”');
  ok(count(G.renderProjectGroups(big, 'd', 'a', {}, { needs, long: true, allIdle: true }), /data-mem-project=/g) === big.length, 'asked for, or searched: every project');
  ok(!/cur-sb-dot/.test(G.renderProjectGroups(small, 'd', 'a', null, {})) && /cur-sb-dot-/.test(s), 'the domain’s colour is its recorded one; before it is known there is none');
}

section('§8 what must not get lost');
{
  const W = (lanes) => run(['prjWaysHtml'], { prjTravel: () => (lanes ? { lanes } : null), notice: NT.notice, FIX_IN_SETUP: 'Fix in Setup', SNOOZE_RULE, state: { activeDomain: 'd', activeProject: 'p' } }).prjWaysHtml();
  const h = W([{ route: 'curator', state: 'broken', words: { simple: 'GitHub refused the token · Fix in Setup' }, fix: { section: 'github' } }, { route: 'here', state: 'ok' }]);
  ok(/GitHub refused the token/.test(h) && !/token · Fix/.test(h) && /data-setup-door/.test(h), 'a broken way between the computers is said on the page, with its one door', h);
  ok(W([{ route: 'curator', state: 'ok', words: 'fine' }]) === '' && W(null) === '', 'a way that works is quiet');
  ok(/GitHub refused/.test(page({ waysHtml: h })), '…and the page draws it');
  const src = lift('requestProject');
  const R = new Function('let pendingProject = null; let pendingNeedsFocus = null;\n' + src + '\nreturn (o) => { requestProject("d", "p", o); return pendingNeedsFocus; };')();
  ok(R({ needs: true, tab: 'agents' }).panel === 'agents' && R({ needs: true, tab: 'kit' }).panel === 'kit' && !R({ needs: true, tab: 'now' }).panel && R({ needs: true, tab: 'now', task: 'T-001' }).task === 'T-001', 'an address that names a tab lands on what the tab held; a task opens its panel');
}

section('§9 what is gone');
{
  const dir = join(NEXT, 'views/projects');
  const all = [['memory.js', MV]].concat(readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  // v4.24.0 (owner, 2026-12-23): in Pro v4.22.0's screens are the base. memory.js alone asks the switch and hands the answer on.
  const asks = all.filter(([f, s]) => f !== 'memory.js' && /\bisPro\b|\bonProChange\b|shared\/pro\.js/.test(code(s))).map(([f]) => f);
  ok(asks.length === 0, 'the Pro switch is asked in memory.js only: a part of the page is told', asks.join(', '));
  for (const [what, re] of [['“More in Pro”', /More in Pro|Turn on Pro/], ['the tabs', /wireTabs|kit-tab|curator-projects-tab/], ['“How it travels”', /How it travels/], ['the time line', /panelTimeline|handoffsTimeline|\brelay\(/], ['the page of all agent harnesses', /agentsHere/]]) {
    // Pro's page has tabs (owner): memory.js hands the page Pro's body; Default's page itself knows none (its markup below).
    const hit = all.filter(([f, s]) => re.test(code(s)) && !(what === 'the tabs' && f === 'memory.js')).map(([f]) => f);
    ok(hit.length === 0, what + ': nowhere in the project’s page', hit.join(', '));
  }
  ok(!/role="tab"|data-viz="relay"|Agents’ brain \/|Rename/.test(full + noPlan), 'no tab, no time line, no breadcrumb, no Rename in the markup');
}

section('§10 a ceiling on words and presses');
{
  const without = (h) => h.replace(/<section class="kit-home-needs"[\s\S]*?<\/section>/g, '');
  const know = RP.tilesHtml(RM.tilesModel({ read: { domain: 'd', brief: { present: true }, foundations: { documents: [{ slug: 'a', title: 'Architecture' }, { slug: 'c', title: 'Captions' }] }, knowledgeDomains: ['a', 'b'] }, plan: { version: 1, tasks: 5 } }));
  const put = (h) => h.replace('data-morph-owned="">', 'data-morph-owned="">' + know);
  const calm = put(page(planned(TASKS.map((t) => ({ ...t, state: t.state === 'blocked' ? 'in-progress' : t.state, needsYou: null })))));
  const bad = put(page({ ...planned(TASKS, { cantWork: new Set(['antigravity']) }), red: [RED], needs: [NEWER, need('x', 'Antigravity · Saves under another name', 'x', 'See it…')] }));
  for (const [name, h] of [['a calm day', calm], ['a bad day', without(bad)]]) {
    const w = words(h).split(' ').length; const c = count(h, /<button|<a |<input/g) - count(h, /class="lv-seg"/g);
    ok(w <= 190 && c <= 16, name + ': at most 190 words and 16 presses beside the tasks and the needs (' + w + ', ' + c + ')', words(h));
  }
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-project-one-page: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

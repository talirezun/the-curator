/**
 * views/start/page.js: THE ONE LIST (v4.26.0; the owner's pictures 6, 6b and 7, v3), as a string from the app's own parts:
 *   what gets made = `rd-tile` · connected, instructions = `su-list` · who builds what = panel.js boxHtml/flowHtml (the project page's own picture)
 *   what is new, signing in = needsHome() · left for you = `ap-card ap-life` · the press = button() with `su-card-aside` · steps = live-steps.js
 *
 * RULES
 *   - Every field of the list stands in full above the button, nothing behind a chevron and nothing cut (start.css lifts the cuts of the parts).
 *   - An agent's text is escaped and stands in an element of its own with dir="auto" (own()): it can turn or end nothing beside it.
 *   - Simple and Pro have the same page.
 */
import { button, iconButton } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { marker, markerShape } from '../../shared/status.js';
import { monoTile } from '../../shared/handoff.js';
import { needsHome } from '../../shared/bands.js';
import { objectPage } from '../../shared/object-page.js';
import { liveSteps, stack } from '../../shared/live-steps.js';
import { drawerContent } from '../../shared/drawer.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { projectMenu } from '../../shared/project-actions.js';
import { continueButton } from '../projects/continue/page.js';
import { clockWords } from '../projects/continue/model.js';
import { monogram } from '../projects/model.js';
import { projectSetupTarget, setupDoor, SETUP_FOR_PROJECT } from '../projects/doors.js';
import { boxHtml, flowHtml } from '../projects/panel.js';
import { isFinished, taskMark } from '../projects/tasks.js';
import { liveLine } from '../setup/page.js';
import { changesOf, connected, listed, LIVE, made, namesOf, newWords, phaseOf, placeOf, signIns, statusOf, stepsOf, undoneWords, workOf } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arr = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
/** An agent's words. */
const own = (t) => '<bdi dir="auto">' + esc(t) + '</bdi>';
const quoted = (t) => '“' + own(t) + '”';
const head = (t) => '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow">' + t + '</h2></div>';
const mark = (kind, size) => '<span class="kit-mk kit-mk-' + kind + ' st-mk st-mk-' + kind + '">' + markerShape(kind, size) + '</span>';
/** What changed since he looked. The wrapper is this page's own, so start.css places the kit's mark without naming it. */
const newMark = () => '<span class="st-new">' + marker('needs-you', { word: 'New' }) + '</span>';
const COIN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.8" y="6" width="18.4" height="12" rx="2.2"/><circle cx="12" cy="12" r="2.7"/><path d="M6 12h.01M18 12h.01"/></svg>';

/** The ··· of a list that waits: Put away. Its press is wire.js's. */
export const startMenu = (id, place, name) => '<span class="prj-more">' + iconButton({ icon: 'more', size: 'sm', label: 'More for the list ' + name, id: 'st-more-' + place + '-' + String(id).replace(/[^A-Za-z0-9_-]/g, ''),
  attrs: { 'data-start-menu': id, 'aria-haspopup': 'listbox', 'aria-expanded': 'false' } }) + '</span>';

function madeHtml(d, c, name) {
  const ran = !!d.run && phaseOf(d) !== 'undone';
  const fresh = (...keys) => (keys.some((k) => c.marks.has(k)) ? newMark() + keys.filter((k) => c.was.has(k)).map((k) => '<span>was ' + own(c.was.get(k)) + '</span>').join('') : '');
  const tile = (ic, title, sub, step, news = '') => { const there = step && made(d, step); return '<div class="rd-tile is-whole' + (there ? '' : ' is-add') + '">' + icon(ic, { size: 18 }) + '<strong>' + title + '</strong><span>' + sub + '</span>' + news + (there ? mark('ready', 16) : ran ? mark('off', 16) : '') + '</div>'; };
  const m = d.makes; const place = String(m.folder.in || '');
  const tiles = (m.brain.isNew ? tile('domain', esc(m.brain.name), 'a new brain', 'brain', fresh('brain', 'newBrain')) : '')
    + tile('project', esc(m.project), m.brain.isNew ? 'the project in it' : 'in your brain ' + esc(m.brain.name), 'project', fresh('project', ...(m.brain.isNew ? [] : ['brain', 'newBrain'])))
    + tile('folder', esc(m.folder.name), place ? 'in ' + esc(place).replace(/([/\\])(?=.)/g, '$1<wbr>') : 'a new folder', 'folder', fresh('folder'))
    + (m.repository ? tile('lock', 'Private repository', ran ? esc(name(d.plans)) + ' makes it next' : 'on GitHub, by ' + esc(name(d.plans)), '', fresh('repository')) : '');
  const fact = (sign, text, btn = '') => '<li class="su-fact">' + sign + '<span class="su-li-text">' + text + '</span>' + btn + '</li>';
  const state = (step) => mark(made(d, step) ? 'ready' : 'off', 16);
  const facts = arr(d.connect).map((x) => fact(mark(connected(d, x.id) ? 'ready' : 'off', 16), esc(name(x)) + (connected(d, x.id) ? ' is' : ' gets') + ' connected: it can read and write all your brains')).join('')
    + fact(state('instructions'), 'The usual instructions for agents, in the folder', button({ kind: 'secondary', size: 'sm', label: 'Show', id: 'st-show', attrs: { 'data-st-act': 'show', 'aria-label': 'Show the usual instructions for agents' } }))
    + (m.repository ? '' : fact(icon('lock', { size: 16 }), 'No repository' + fresh('repository')))
    + (!m.brain.isNew && m.brain.onPhone ? fact(icon('phone', { size: 16 }), 'This brain is open to Claude &amp; ChatGPT: the project goes there too.') : '');
  return '<section>' + head('What gets made') + '<div class="rd-tiles">' + tiles + '</div><ul class="su-list">' + facts + '</ul></section>';
}

function whoHtml(d, c, name, said, now) {
  // After the press the page says what the server READ in the project: the plan's tasks once there is a plan, until then the list's.
  const done = phaseOf(d) === 'done'; const w = workOf(d); const plan = !!w && w.plan; const n = w ? w.total : arr(d.tasks).length; const first = signIns(d, said);
  const New = (k) => (c.marks.has(k) ? newMark() : '');
  const was = (k) => (c.was.has(k) ? '<small>was ' + quoted(c.was.get(k)) + '</small>' : '');
  const card = '<div class="lv-goal"><small>' + esc(name(d.plans)) + ' plans · ' + (w ? w.done + ' of ' + n + ' ' + w.word : done ? n + (n === 1 ? ' task' : ' tasks') : 'this computer') + New('plans') + '</small><strong class="lv-goal-t">' + quoted(d.goal) + New('goal') + '</strong>' + was('goal')
    + '<span class="lv-prog" role="img" aria-label="' + n + (n === 1 ? ' task' : ' tasks') + '">' + (plan ? w.tasks.map((t) => '<span class="lv-seg" data-seg="' + (isFinished(t) ? 'done' : t.state === 'todo' ? 'todo' : 'on') + '"><i></i></span>') : arr(d.tasks).map((t, i) => '<span class="lv-seg" data-seg="' + (c.marks.has('task' + i) ? 'need' : 'todo') + '"><i></i></span>')).join('') + '</span>'
    + (done ? '' : '<small>Sent as ' + esc(name(d.sentAs)) + ', ' + esc(clockWords(d.savedAt, now)) + '</small>') + '</div>';
  const builds = arr(d.builds); const checks = arr(d.checks);
  const boxes = builds.map((b) => ({ x: b, role: 'builds' })).concat(checks.map((b) => ({ x: b, role: 'checks' }))).sort((a, b) => name(a.x).localeCompare(name(b.x))).map(({ x, role }) => {
    const need = done && first.some((s) => s.harness === x.id);
    const his = plan && role === 'builds' ? w.tasks.filter((t) => t.by === x.id && !isFinished(t)) : []; const at = his.find((t) => t.state !== 'todo') || his[0]; const now2 = at && taskMark(at);
    const mine = plan ? [] : arr(d.tasks).map((t, i) => ({ t, i })).filter(({ t }) => role === 'builds' && t.by && t.by.id === x.id);
    return boxHtml({ k: need ? 'need' : 'off', tile: monoTile(monogram(x.id, x.name)), name: name(x), sub: role + ' · this computer',
      mark: need ? marker('needs-you', { word: 'Sign in first' }) : now2 ? marker(now2.kind, { word: now2.word }) : w ? marker('off', { word: plan ? 'No task' : 'Ready to start' }) : New(role),
      inner: (at ? [at, ...his.filter((t) => t !== at)].map((t, k) => '<p class="lv-then">' + (k ? 'then ' : t.state === 'todo' ? 'next ' : '') + own(t.title) + '</p>').join('') : '') + mine.map(({ t, i }, k) => '<p class="lv-then">' + (k ? 'then ' : 'next ') + own(t.title) + New('task' + i) + (c.was.has('task' + i) ? ' was ' + quoted(c.was.get('task' + i)) : '') + '</p>').join('') });
  }).join('') + boxHtml({ k: 'off', tile: '<span class="pn-face" aria-hidden="true">' + icon('person', { size: 14 }) + '</span>', name: 'You', sub: 'merge' });
  const may = arr(d.plannerMayStart).map(name);
  return '<section class="lv-sec" aria-label="Who builds what">' + head('Who builds what') + '<div class="kit-ho is-plan lv" data-pn="one">' + flowHtml(card, '<ul class="lv-bs" aria-label="Who builds">' + boxes + '</ul>')
    + '<div class="kit-ho-foot st-foot"><span class="prj-sub">They are told: at most ' + Number(d.atOnce) + ' at once' + (may.length ? ' · ' + esc(name(d.plans)) + ' may start ' + esc(listed(may)) : '') + New('limits') + '</span><span class="prj-sub">The tasks are ' + esc(name(d.sentAs)) + '’s words. Later ones need no new yes</span></div></div></section>';
}

function leftHtml(d, c, name) {
  const New = (k) => (c.marks.has(k) ? newMark() : '');
  // After the press the sign-ins stand under Needs you, once.
  const signs = phaseOf(d) === 'done' ? [] : signIns(d);
  const once = signs.map((s) => '<li>' + icon('key', { size: 16 }) + '<span>' + esc(s.words) + New('leftForYou') + '</span></li>').join('')
    + (d.note ? '<li class="is-note">' + icon('chat', { size: 16 }) + '<span>' + esc(name(d.sentAs)) + '’s note: ' + quoted(d.note) + New('note') + '</span></li>' : '');
  const sign = (svg, t) => '<li><span class="st-sign">' + svg + '</span><span>' + t + '</span></li>';
  return '<section>' + head('Left for you') + '<div class="ap-card ap-life">' + (once ? '<div><h3>Once</h3><ul>' + once + '</ul></div>' : '')
    + '<div><h3>The agents are told to ask you first</h3><ul class="st-each">' + sign(COIN, 'Costs extra') + sign(icon('globe', { size: 16 }), 'Goes public') + sign(icon('merge', { size: 16 }), 'Merging') + sign(icon('invite', { size: 16 }), 'Someone new') + '</ul>'
    + '<p>An agreement, not a lock. Your plans’ credits are used without asking.</p></div></div></section>';
}

const small = (label, id, attrs, kind = 'secondary', disabled = false) => button({ kind, size: 'sm', label, id, attrs, disabled });

/**
 * The end of the page: the press, or why there is none.
 *   s = { armed: the ticket may be pressed now, busy, said: a refusal's sentence }
 */
function goHtml(d, c, s, name) {
  const phase = phaseOf(d); const who = esc(name(d.sentAs));
  if (!LIVE.includes(phase)) return '';
  const said = s.said ? liveLine('st-said', esc(s.said), 'status', ' data-never-pro') : '';
  const aside = '<div class="su-card-aside">' + said + '<span>No, or something else? Tell ' + who + '.</span><span>You can undo it later, but the folder, the repository and anything backed up stay.</span></div>';
  if (phase === 'two-lists') return '';   // its two presses stand on top (needsHtml)
  if (phase === 'draft') return '<div class="st-go">' + button({ kind: 'primary', label: 'Yes, start', id: 'st-yes', disabled: true }) + '<span class="su-card-aside"><span>The button comes when the list is complete.</span></span></div>';
  const yes = button({ kind: 'primary', label: 'Yes, start', id: 'st-yes', disabled: !s.armed || s.busy, attrs: { 'data-st-act': 'start' } });
  if (phase === 'changed') {
    const w = newWords(d);
    // needsHome's row without its heading: here it is a part of the press.
    const row = needsHome({ items: [{ key: 'new', icon: 'spark', reason: '\u0001', detail: c.gone.length && c.list.length > 1 ? '\u0002' : '', fix: small('I have seen it', 'st-seen', { 'data-st-act': 'seen' }, 'secondary', s.busy) }] })
      .replace('\u0001', () => esc(w.title) + (w.quote ? quoted(w.quote) : '')).replace('\u0002', () => 'Gone: ' + c.gone.map(quoted).join(', '));
    return '<div class="st-go">' + yes + row.slice(row.indexOf('<ul'), row.lastIndexOf('</ul>') + 5) + (said ? '<div class="su-card-aside">' + said + '</div>' : '') + '</div>';
  }
  return '<div class="st-go">' + yes + aside + '</div>';
}

/** The steps while the run goes, at the top: what it makes gets its tick right under them. */
function runHtml(d) {
  const steps = stepsOf(d); const now = steps.find((x) => x.state === 'doing');
  return '<div class="st-run">' + liveSteps({ id: 'st-steps', label: 'What The Curator makes now', stage: stack({ icon: 'computer', name: 'This computer', open: true, layers: steps.map((x) => ({ icon: x.icon, name: x.words, state: x.state })) }),
    line: { id: 'st-line', state: 'doing', words: now ? now.words + '…' : 'Starting…' }, steps: steps.map((x) => ({ words: x.words, state: x.state })) }) + '</div>';
}

const PARENT = ['no-parent', 'parent-gone', 'folder-refused'];
function needsHtml(d, s) {
  const phase = phaseOf(d);
  if (phase === 'running') return runHtml(d);
  if (phase === 'halfway') return needsHome({ items: [{ key: 'halfway', icon: 'repair', reason: 'The start stopped before it was finished', detail: 'Finish makes the rest. Undo takes away what was made.', fix: small('Finish', 'st-finish', { 'data-st-act': 'finish' }, 'primary', s.busy) }].filter(() => d.run.canFinish !== false) });
  if (phase === 'done') {
    const partly = arr(d.run.steps).some((x) => x.name === 'connect' && x.state === 'partly'); const name = namesOf(d);
    const items = signIns(d, s.done).map((x, i) => ({ key: 'sign-' + x.key, icon: 'key', reason: x.words, fix: small('Show me', 'st-sign-' + x.key, { 'data-st-act': 'sign', 'data-st-id': x.key }, i || partly ? 'secondary' : 'primary') }));
    if (partly) items.unshift({ key: 'connect', icon: 'harness', reason: 'Connect ' + listed((arr(d.connect).filter((x) => !connected(d, x.id)).length ? arr(d.connect).filter((x) => !connected(d, x.id)) : arr(d.connect)).map(name)), detail: 'The Curator could not do all of it.', fix: setupDoor({ section: 'connect' }, { id: 'st-connect' }) });
    return needsHome({ items });
  }
  // The one visible Put away: nothing goes on until one of the two is gone.
  if (phase === 'two-lists') return needsHome({ items: [{ id: d.id, savedAt: d.savedAt, name: namesOf(d)(d.sentAs), here: true }].concat(arr(s.others)).map((l) => ({ key: 'list-' + l.id, icon: 'project', reason: 'Sent as ' + l.name + ', ' + clockWords(l.savedAt, s.now), detail: l.here ? 'The list on this page' : 'The other list', fix: small('Put away', 'st-away-' + l.id, { 'data-st-act': 'away', 'data-st-id': l.id }, 'secondary', s.busy) })) });
  if (phase !== 'ready' && phase !== 'changed') return '';
  const items = arr(d.problems).map((p) => (PARENT.includes(p.reason)
    ? { key: p.reason, icon: 'folder', reason: p.error, detail: 'The Curator makes ' + d.makes.folder.name + ' in it, and remembers it for the next project.', fix: small('Choose folder…', 'st-parent', { 'data-st-act': 'parent' }, 'secondary', s.busy) }
    : { key: p.reason, icon: 'info', reason: p.error, detail: /^(busy|halfway|no-identity|list_changed)$/.test(p.reason) ? '' : 'Tell ' + namesOf(d)(d.sentAs) + ' to change the list.', fix: small(CHECK_AGAIN, 'st-again-' + String(p.reason).replace(/[^a-z-]/g, '-'), { 'data-st-act': 'again' }, 'secondary', s.busy) }));
  return needsHome({ items });
}

/** The whole page. d = GET /api/start/:id; s = { armed, busy, said, others, done, now }. */
export function startHtml(d, s = {}) {
  const now = s.now || Date.now(); const phase = phaseOf(d); const st = statusOf(d); const whole = !!d.makes && !!d.goal;
  const title = (d.makes && d.makes.project) || d.project || 'A list that cannot be read';
  const undo = () => button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo', id: 'st-undo', disabled: s.busy, attrs: { 'data-st-act': 'undo' } });
  const status = phase === 'done'
    ? liveLine('su-done-line st-status', markerShape('ready', 16) + '<span>Started at ' + esc(clockWords(d.run.at, now)) + ' on ' + esc(d.run.computer || d.computer || 'this computer') + '</span>' + (d.run.canUndo ? undo() : ''), 'status', ' id="st-status" tabindex="-1"')
    : '<p class="st-status" id="st-status" tabindex="-1">' + marker(st.kind, { word: st.word }) + '<span>' + esc(phase === 'undone' ? undoneWords(d) : st.more) + '</span>' + (phase === 'halfway' && d.run.canUndo ? undo() : '') + '</p>';
  const saidUp = s.said && (!LIVE.includes(phase) || phase === 'two-lists' || phase === 'draft' || phase === 'unreadable') ? liveLine('st-status', esc(s.said), 'status', ' data-never-pro') : '';
  const at = placeOf(d);
  const acts = at ? continueButton(at.domain, at.project, { id: 'st-continue' }) + setupDoor(projectSetupTarget(at.domain, at.project), { label: SETUP_FOR_PROJECT, size: 'md', id: 'st-setup' }) : '';
  const more = at ? projectMenu({ ...at, place: 'start' }) : LIVE.includes(phase) ? startMenu(d.id, 'page', title) : '';
  const conflict = d.record && d.record.state === 'conflict' ? '<p class="st-status" data-never-pro>' + marker('needs-you') + '<span>This project was started on two computers with two different lists, so neither is in force. Press Undo on one of them, then choose who plans in Setup.</span></p>' : '';
  let body = '';
  if (whole) {
    const c = changesOf(d); const name = namesOf(d);
    body = '<div class="prj-stack">' + madeHtml(d, c, name) + whoHtml(d, c, name, s.done || [], now) + leftHtml(d, c, name) + goHtml(d, c, { ...s, now }, name) + '</div>';
  } else if (d.error) body = '<div class="prj-stack"><p>' + esc(d.error) + '</p>' + (d.run ? '' : '<p class="su-card-aside">Tell ' + esc(namesOf(d)(d.sentAs || {})) + ' to send the list again.</p>') + '</div>';
  return '<div class="prj-page st-page" data-start="' + esc(d.id) + '" data-phase="' + esc(phase) + '">' + objectPage({ brain: 'agents', title, primaryAction: acts, moreMenu: more, subline: status + saidUp + conflict, needs: whole ? needsHtml(d, { ...s, now }) : '', body }) + '</div>';
}

/** The app's own fixed text, whole: what every agent in the folder is told. */
export function instructionsDrawer(d) {
  const i = d.instructions || {}; const pre = (t) => '<pre class="mem-setup-file-pre">' + esc(t) + '</pre>';
  return drawerContent({ brain: 'agents', kicker: 'Agents’ brain · ' + d.makes.project, title: 'The usual instructions for agents', line: 'The Curator writes them, not ' + namesOf(d)(d.sentAs) + '.', returnFocusTo: 'st-show',
    body: '<h3>' + esc(i.file || 'AGENTS.md') + '</h3>' + pre(i.text || '') + arr(i.also).map((x) => '<h3>' + esc(x.file) + '</h3>' + pre(x.text)).join('') + (i.marker ? '<h3>.curator-project</h3>' + pre(i.marker) : '') });
}
/** How to sign in: the person does it, The Curator never sees a password. `x` = one of signIns(). */
export function signInDrawer(d, x) {
  const steps = x.key === 'github'
    ? ['Open github.com in your browser and sign in with your account.', namesOf(d)(d.plans) + ' asks you for access when it makes the repository. Say yes there.']
    : ['Open ' + x.name + ' on this computer.', 'Sign in with your own account, as ' + x.name + ' asks you to.'];
  return drawerContent({ brain: 'agents', kicker: 'Agents’ brain · ' + d.makes.project, title: x.words, line: 'Your password stays between you and ' + x.name + '.', returnFocusTo: 'st-sign-' + x.key,
    body: '<ol class="st-steps">' + steps.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol><p>The Curator cannot see this, so tell it when you are done.</p>',
    footer: { end: [{ kind: 'primary', label: 'Done', id: 'st-sign-done', attrs: { 'data-st-act': 'signed', 'data-st-id': x.key } }] } });
}

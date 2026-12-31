// views/projects/all/page.js — ALL PROJECTS (v4.26.0), drawn. DOM-free: strings from model.js, built from the kit.
// A line's place is a class (is-at-0 … is-at-3), so a patch in place lets the sign glide (all.css) and nothing is redrawn.

import { objectPage } from '../../../shared/object-page.js';
import { button, linkButton } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { marker, markerShape, stateDoor } from '../../../shared/status.js';
import { share } from '../../../shared/live-steps.js';
import { notice } from '../../../shared/notice.js';
import { row as kitRow } from '../../../shared/row.js';
import { skeletonRows, skeletonBlock } from '../../../shared/skeleton.js';
import { STOPS, ROWS_SHOWN } from './model.js';
import { continueButton } from '../continue/page.js';
import { PHONE_AND_WEB, whereWords } from '../../../shared/words.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cls = (...c) => c.filter(Boolean).join(' ');
export const idOf = (key) => 'ap-' + String(key).replace(/[^A-Za-z0-9_-]+/g, '-');

/** One sign per agent; a person's is round. */
const sign = (w, more = '') => '<span class="' + cls('ap-sign', w.you && 'is-you', more) + '" aria-hidden="true">' + (w.you ? icon('person', { size: 15 }) : esc(w.mono)) + '</span>';

const shortName = (name) => String(name || '').replace(/ \(terminal\)$/, '');

function who(w, short) {
  if (!w) return '';
  const isCloud = w.cloud === true || w.place === PHONE_AND_WEB || w.place === 'in the cloud';
  const placeText = isCloud ? 'in the cloud' : whereWords(w.place, true);
  const placeHtml = placeText
    ? '<small class="ap-place">' + (isCloud ? icon('cloud', { size: 12 }) : '') + esc(placeText) + '</small>'
    : '';
  const sinceHtml = w.since
    ? '<small class="' + cls('ap-since', w.quiet && 'is-silent', String(w.since).length > 20 && 'is-long') + '"' + (w.sinceTitle ? ' title="' + esc(w.sinceTitle) + '"' : '') + '>' + esc(w.since) + '</small>'
    : '';
  const roomHtml = w.room && w.room.html
    ? '<small class="ap-room"' + (w.room.title ? ' title="' + esc(w.room.title) + '"' : '') + '>' + w.room.html + '<span>has room</span></small>'
    : '';
  const hasMeta = !!(sinceHtml || roomHtml);
  const agentHtml = short && short !== w.name && w.name.startsWith(short)
    ? esc(short) + '<span class="visually-hidden">' + esc(w.name.slice(short.length)) + '</span>'
    : esc(w.name);
  const title = [w.name, placeText, w.since || '', w.room ? 'has room' : ''].filter(Boolean).join(' · ');
  return '<span class="ap-who" title="' + esc(title) + '">' + sign(w)
    + '<span class="' + cls('ap-name', hasMeta && 'has-meta') + '"><span class="ap-agent">' + agentHtml + '</span>' + placeHtml + sinceHtml + roomHtml + '</span></span>';
}

const TOK = Object.freeze({ todo: markerShape('off', 14), need: markerShape('needs-you', 14), done: icon('tick', { size: 16 }), go: icon('chev', { size: 16 }), wait: icon('chev', { size: 16 }) });

function act(l, p) {
  const data = { 'data-ap-task': l.id, 'data-domain': p.domain, 'data-project': p.project };
  // What this person must do is the app's one amber action (status.js stateDoor).
  const calm = l.act && l.calm ? button({ kind: 'secondary', size: 'sm', icon: 'ext', label: l.act.label, id: idOf(l.key) + '-act', attrs: { ...data, 'data-ap-act': l.act.kind, 'data-href': l.act.url } }) : '';
  const need = l.act && !l.calm ? stateDoor('', null, { word: l.act.label, about: l.id, act: l.act.kind === 'pr' ? 'in the browser' : 'open', id: idOf(l.key) + '-act', attrs: { ...data, 'data-ap-act': l.act.kind, ...(l.act.url ? { 'data-href': l.act.url } : {}) } }) : '';
  const copy = l.copy ? continueButton(p.domain, p.project, { size: 'sm', id: idOf(l.key) + '-continue' }) : '';
  return need || calm || copy ? '<div class="ap-act' + (need ? ' is-need' : '') + '">' + need + calm + copy + '</div>' : '';
}

/** One task: what it is · the line · what happens now. */
export function lineHtml(l, p, moved) {
  const shortOf = (w) => {
    if (!w || w.you) return '';
    const s = shortName(w.name);
    if (s === w.name) return s;
    const clash = l.stops.some((o) => o && !o.you && o.name !== w.name && shortName(o.name) === s);
    return clash ? w.name : s;
  };
  const stops = l.stops.map((w, i) => '<div class="' + cls('ap-stop', !w && 'is-none', i <= l.pos && 'is-past', i === l.pos && i > 0 && 'is-here', w && w.room && 'is-has-room') + '">' + (w ? who(w, shortOf(w)) : '<span class="ap-no">' + (i === 2 ? 'no check asked' : 'nobody yet') + '</span>') + '</div>').join('');
  return '<li class="ap-task is-at-' + l.pos + '" id="' + idOf(l.key) + '" data-ap-key="' + esc(l.key) + '" data-ap-agents="' + esc(l.stops.slice(0, 3).filter((w) => w && !w.you).map((w) => w.mono + '@' + w.place).join('|')) + '">'
    + '<div class="ap-title"><p class="ap-id">' + esc(l.id) + (moved ? '<i class="ap-new" title="Changed since you last looked"></i><span class="visually-hidden">changed since you last looked</span>' : '') + '</p>'
    + linkButton({ label: l.title, id: idOf(l.key) + '-open', attrs: { 'data-ap-act': 'task', 'data-ap-task': l.id, 'data-domain': p.domain, 'data-project': p.project, 'aria-haspopup': 'dialog' } }) + '</div>'
    + '<div class="ap-line"><div class="ap-rail" aria-hidden="true"><i></i></div><div class="ap-stops">' + stops + '</div>'
    + '<div class="ap-car" aria-hidden="true"><span class="' + cls('ap-tok', 'is-' + l.tok, l.live && 'is-live', l.quiet && 'is-silent') + '">' + TOK[l.tok] + '</span></div></div>'
    + '<div class="ap-now">' + marker(l.mark.kind, { word: l.mark.word }) + (l.say ? '<p>' + esc(l.say) + '</p>' : '') + act(l, p) + '</div></li>';
}

function planHtml(p, moved, isOpen) {
  const open = { 'data-ap-act': 'project', 'data-domain': p.domain, 'data-project': p.project };
  if (p.over) {
    const foldId = idOf(p.key) + '-fold';
    return '<section class="ap-card ap-plan is-done" id="' + idOf(p.key) + '" aria-label="' + esc(p.project) + '">'
      + '<header class="ap-done-head">'
        + linkButton({ label: p.project, id: idOf(p.key) + '-open', attrs: open })
        + (p.lines.some((l) => moved.has(l.key)) ? '<i class="ap-new" title="Changed since you last looked"></i><span class="visually-hidden">changed since you last looked</span>' : '')
        + '<p class="ap-share">' + markerShape('ready', 14) + '<b>Plan finished</b></p>'
        + '<p class="ap-done-meta">' + esc(p.sub) + '</p>'
        + '<div class="ap-done-end">' + linkButton({ label: 'All ' + p.total, id: idOf(p.key) + '-toggle', attrs: { 'data-ap-act': 'fold', 'data-ap-plan': p.key, 'aria-expanded': isOpen ? 'true' : 'false', 'aria-controls': foldId, 'aria-label': 'All ' + p.total + ' tasks of ' + p.project } }) + '</div>'
      + '</header>'
      + '<div class="ap-fold' + (isOpen ? ' is-open' : '') + '" id="' + foldId + '"' + (isOpen ? '' : ' inert') + '>'
        + '<div class="ap-fold-in">'
          + '<div class="ap-fold-head" aria-hidden="true"><div class="ap-names">' + STOPS.map((s) => '<span>' + s + '</span>').join('') + '</div></div>'
          + '<ol class="ap-tasks">' + p.lines.map((l) => lineHtml(l, p, moved.has(l.key))).join('') + '</ol>'
          + '<p class="ap-more">' + linkButton({ label: p.left ? 'All ' + p.total + ' tasks' : 'Open the project', id: idOf(p.key) + '-all', attrs: open }) + '</p>'
        + '</div>'
      + '</div>'
    + '</section>';
  }
  const end = '<div class="ap-share"><b>' + p.done + ' of ' + p.total + ' merged</b>' + (p.total <= 24 ? share({ n: p.done, of: p.total }) : '') + '</div>';
  return '<section class="ap-card ap-plan" id="' + idOf(p.key) + '" aria-label="' + esc(p.project) + '"><header class="ap-head"><div class="ap-proj">' + linkButton({ label: p.project, id: idOf(p.key) + '-open', attrs: open }) + '<p>' + esc(p.sub) + '</p></div>'
    + '<div class="ap-names" aria-hidden="true">' + STOPS.map((s) => '<span>' + s + '</span>').join('') + '</div>' + end + '</header><ol class="ap-tasks">' + p.lines.map((l) => lineHtml(l, p, moved.has(l.key))).join('') + '</ol>'
    + (p.left ? '<p class="ap-more">' + linkButton({ label: 'All ' + p.total + ' tasks', id: idOf(p.key) + '-all', attrs: open }) + '</p>' : '') + '</section>';
}

function rowHtml(r) {
  const last = r.hands[r.hands.length - 1];
  return '<li class="ap-project" id="' + idOf(r.key) + '" data-ap-agents="' + esc(r.hands.map((h) => h.mono + '@' + h.place).join('|')) + '"><div class="ap-c1">' + linkButton({ label: r.project, id: idOf(r.key) + '-open', attrs: { 'data-ap-act': 'project', 'data-domain': r.domain, 'data-project': r.project } }) + '</div>'
    + '<div class="ap-hands">' + r.hands.map((h, i) => (i ? '<u></u>' : '') + '<span title="' + esc([h.name, whereWords(h.place, true)].filter(Boolean).join(' · ')) + '">' + sign(h, cls(h !== last && 'is-before', h === last && r.live && 'is-live')) + '</span>').join('')
    + (last ? '<span class="ap-name">' + esc(last.name) + (last.place ? '<small>' + esc(whereWords(last.place, true)) + '</small>' : '') + '</span>' : '<span class="ap-quiet">Not named in its save</span>') + '</div>'
    + '<p class="ap-next">' + (r.next ? esc(r.next) : '<span class="ap-quiet">No next step was written down.</span>') + '</p>'
    + '<p class="ap-age">' + esc(r.age || 'no save yet') + (r.saves ? '<small>' + r.saves + (r.saves === 1 ? ' new save' : ' new saves') + '</small>' : '') + '</p>' + '<span class="ap-chev" aria-hidden="true">' + icon('chev', { size: 14 }) + '</span></li>';
}

function lifeHtml(life) {
  const one = (a, now) => '<li data-ap-life="' + esc(a.mono + '@' + a.place) + '">' + sign(a, now ? 'is-live' : '') + '<div>' + linkButton({ label: a.name, id: idOf('life-' + a.id + '-' + a.place), attrs: a.person ? { 'data-ap-act': 'team' }
    : { 'data-setup-door': JSON.stringify(a.here ? { section: 'connect', item: 'harness:' + a.id } : { section: 'github' }) } }) + '<small>' + esc(whereWords(a.place, true) + ' · ' + a.say) + '</small></div></li>';
  return '<section class="ap-card ap-life" aria-labelledby="ap-life-h">' + life.cols.map((c) => '<div><h3>' + (c.id === 'now' ? markerShape('waiting', 11) : '') + esc(c.label) + '</h3>'
    + (c.agents.length ? '<ul>' + c.agents.map((a) => one(a, c.id === 'now')).join('') + '</ul>' : '<p class="ap-quiet">Nobody.</p>') + '</div>').join('') + '</section>'
    + life.silent.map((s) => '<p class="ap-foot">' + esc(s) + '</p>').join('');
}

const head = (id, title, note, end = '') => '<div class="ap-sec"><h2 id="' + id + '">' + title + '</h2><p>' + note + '</p>' + (end ? '<div class="ap-sec-end">' + end + '</div>' : '') + '</div>';

/** "Orchestrate a project…": which one? Every project without a plan, each with the door to its own Orchestrate in Setup. */
export function orchestrateBody(m) {
  const list = m.rows;
  if (!list.length) return '<p class="kit-drawer-lede">' + (m.plans.length ? 'Every project with a save has a plan already. Open one to change who plans and who builds.' : 'No project has a save yet. A project begins with the first save of an agent, or with New project.') + '</p>';
  return '<p class="kit-drawer-lede">One agent plans, the others build, each with its own task.</p>' + list.map((r) => kitRow({ title: r.project, meta: [r.domain, r.age ? 'last save ' + r.age : ''].filter(Boolean).join(' · '),
    action: { label: 'Orchestrate…', attrs: { 'aria-label': 'Orchestrate ' + r.project, 'data-setup-door': JSON.stringify({ section: 'orchestrate', item: 'orchestrate:' + r.domain + '/' + r.project, flow: 'orchestrate', args: { domain: r.domain, project: r.project } }) } } })).join('');
}

/** m = pageModel() or null while it is read. o = { all: every row open, open: Set of open finished plan keys, error } */
export function allProjectsHtml(m, o = {}) {
  const door = button({ kind: 'secondary', label: 'Orchestrate a project…', id: 'ap-orchestrate', attrs: { 'data-ap-act': 'orchestrate' } });
  const page = (status, body, more = '') => '<div class="ap-page">' + objectPage({ title: 'All projects', brain: 'agents', statusSentence: status, primaryAction: more + door, body }) + '</div>';
  const bad = o.error ? notice({ tone: 'error', title: 'Your projects could not be read just now.', line: m ? 'What you see is from the last reading.' : String(o.error), actions: [{ label: 'Try again', attrs: { 'data-ap-act': 'again' } }] }) : '';
  if (!m) return page('', bad || skeletonBlock(skeletonRows(4), 'Reading your projects…'));
  const moved = new Set(m.moved.map((x) => x.key));
  const openPlans = o.open instanceof Set ? o.open : new Set();
  const needs = m.needs.n ? stateDoor('', null, { word: m.needs.n + (m.needs.n === 1 ? ' waits for you' : ' wait for you'), id: 'ap-needs', act: 'go there', attrs: { 'data-ap-act': 'find', 'data-ap-find': m.needs.key } }) : '';
  const out = [bad];
  if (m.missing.length) out.push(notice({ tone: 'info', title: 'Not everything could be read.', line: 'Missing: ' + [...new Set(m.missing)].join(', ') + '.' }));
  if (!m.plans.length && !m.rows.length) out.push('<div class="ap-card ap-none"><p>No project has a save yet. A project begins with the first save of an agent, or with New project.</p></div>');
  if (m.plans.length) {
    out.push(head('ap-plans-h', 'Projects with a plan', 'Each task moves along its line.', m.since ? '<span>' + esc(m.since) + '</span>' + linkButton({ label: 'Show again', id: 'ap-replay', attrs: { 'data-ap-act': 'replay' } }) : ''));
    out.push('<div class="ap-plans">' + m.plans.map((p) => planHtml(p, moved, openPlans.has(p.key))).join('') + '</div>');
  }
  if (m.rows.length) {
    const shown = o.all || m.rows.length <= ROWS_SHOWN + 1 ? m.rows : m.rows.slice(0, ROWS_SHOWN);
    out.push(head('ap-rows-h', m.plans.length ? 'Projects without a plan' : 'Your projects', 'One agent at a time, from save to save.'));
    out.push('<section class="ap-card" aria-labelledby="ap-rows-h"><div class="ap-heads" aria-hidden="true"><span>Project</span><span>Who had it last</span><span>Next step, from the last handoff</span><span>Last save</span></div><ul class="ap-rows">' + shown.map(rowHtml).join('') + '</ul>'
      + (m.rows.length > ROWS_SHOWN + 1 ? '<p class="ap-more">' + linkButton({ label: o.all ? 'Only the newest ' + ROWS_SHOWN : 'All ' + m.rows.length, id: 'ap-all', attrs: { 'data-ap-act': 'all', 'aria-expanded': o.all ? 'true' : 'false' } }) + '</p>' : '') + '</section>');
  }
  if (m.life) out.push(head('ap-life-h', 'Last sign of life', 'When an agent last read or saved in The Curator. What it does in between, the app cannot see.') + lifeHtml(m.life));
  return page(m.sentence, out.join(''), needs);
}

// views/home/work/page.js — v4.23.0: PRO'S HOME, one page (owner's pictures 4 and 5): "what happened across all my
// projects, and where did another agent or computer step in?" v4.24.0 (owner, 2026-12-23): between the two pictures of
// v4.22.0, "Who is working where" above it and "How your knowledge moves" below (views/home/pictures/).
//
//   renderWork(host, { needsHtml, go, home, harnessItems })   draw, or bring the page up to date (Home calls it at each of its repaints)
//   disposeWork()                                             the page leaves
//
// Home owns the needs: `needsHtml` is its own drawing, set at the side as given; Home binds its presses, the pictures'
// too. `home` is Home's reading (null while it is made): the pictures are drawn from it and ask nothing. The rest is
// GET /api/work, read when the page opens, on a press here, and once when the person comes back or something changed.
// (or a new day began, seen at one of Home's repaints). No timer, no polling; nothing is read while the window is hidden.

import { button, infoTip, linkButton } from '../../../shared/button.js';
import { mapDoorHtml } from '../../../shared/map-door.js';
import { objectPage } from '../../../shared/object-page.js';
import { segmented, wireSegmented, tabs, tabPanelAttrs, wireTabs } from '../../../shared/tabs.js';
import { renderListboxHtml, mountListbox, closeAllListboxes } from '../../../shared/listbox.js';
import { row } from '../../../shared/row.js';
import { notice } from '../../../shared/notice.js';
import { monoTile } from '../../../shared/handoff.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { IN_USE_NOW, markerShape } from '../../../shared/status.js';
import { fmtCount } from '../../../shared/format.js';
import { CHECK_AGAIN } from '../../../shared/verbs.js';
import { patchInPlace } from '../../../shared/morph.js';
import { CHANGED } from '../../../shared/changed.js';
import { whereWords } from '../../../shared/words.js';
import { isHidden } from '../../../shared/while-visible.js';
import { picturesHtml, wirePictures, playPictures, motionBusy } from '../pictures/pictures.js';
import { watchLive, arrive } from '../pictures/live.js';
import { optionButton } from '../../setup/page.js';
import { openDayView } from '../../projects/day/door.js';
import { barAt, fitLetters, wireBars } from './bars.js';
import * as WM from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ── Markup ───────────────────────────────────────────────────────────────

/** A bar, or the empty place of one. Its id is its project's and stays its own when the lines change places: the day view gives the focus back to it. */
const barHtml = (b, key, first, of) => (!b ? '<i></i>' : optionButton({ cls: 'wk-b wk-v' + b.shade, id: 'wk-b-' + of + key.slice(key.indexOf('.')).replace(/\./g, '-'), extra: ' data-wk-bar="' + key + '" tabindex="' + (first ? 0 : -1) + '" aria-label="' + esc(b.spoken) + '. Read them"' }));
function boxHtml(b, i, k, last, of) {
  const part = (fn) => b.bars.map((x) => '<span>' + (x ? fn(x) : '') + '</span>').join('');
  return '<div class="wk-box' + (b.on ? ' is-on' : '') + '"' + (b.day ? ' data-wk-day="' + b.day + '"' : '') + '>'
    + (b.bars.some((x) => x && x.letters) ? '<span class="wk-lt" aria-hidden="true">' + WM.lettersOf(b.bars).map((x) => '<span>' + (x ? '<b>' + esc(x) + '</b>' : '') + '</span>').join('') + '</span>' : '')
    + '<span class="wk-bars">' + b.bars.map((x, n) => barHtml(x, i + '.' + k + '.' + n, last === k + '.' + n, of)).join('') + '</span>'
    + (b.bars.some((x) => x && x.mark) ? '<span class="wk-mk" aria-hidden="true">' + part((x) => (x.mark ? markerShape(x.mark, 11) : '')) + '</span>' : '') + '</div>';
}
/** The newest bar of a line: the one Tab comes to. */
const lastBar = (boxes) => { for (let k = boxes.length - 1; k >= 0; k--) for (let n = boxes[k].bars.length - 1; n >= 0; n--) if (boxes[k].bars[n]) return k + '.' + n; return ''; };
function projectHtml(r, i) {
  const who = r.using.map((u) => u.name).join(', ');
  const last = lastBar(r.boxes);
  return '<li class="wk-project" data-wk-project="' + esc(r.key) + '">'
    + '<div class="wk-name"><strong>' + esc(r.project) + '</strong>' + (r.two ? '<span>domain ' + esc(r.domain) + '</span>' : '') + '<span>' + esc(r.line) + '</span>'
      + (who ? '<span class="wk-using" title="' + esc(who) + '">' + r.using.slice(0, 2).map((u) => monoTile(u.mono)).join('') + (r.using.length > 2 ? '<span aria-hidden="true">+' + (r.using.length - 2) + '</span>' : '') + '<span class="visually-hidden">' + esc(who) + ' </span>' + IN_USE_NOW + '</span>' : '') + '</div>'
    + '<div class="wk-boxes" role="group" aria-label="' + esc('Handoffs of ' + r.project) + '">' + r.boxes.map((b, k) => boxHtml(b, i, k, last, encodeURIComponent(r.key).replace(/[^A-Za-z0-9_-]/g, '_'))).join('') + '</div>'
    + '<div class="wk-end"><p class="wk-next"' + (r.next ? ' title="' + esc(r.next) + '"' : '') + '><span>Next:</span> ' + esc(r.next || 'none named') + '</p><span class="wk-acts">'
      + button({ kind: 'secondary', size: 'sm', label: 'Continue…', id: 'wk-copy-' + i, attrs: { 'data-continue': r.domain + '/' + r.project, 'aria-label': 'Continue ' + r.project + '…' } })
      + linkButton({ label: 'Open', attrs: { 'data-wk-act': 'open', 'data-wk-i': i, id: 'wk-open-' + i, 'aria-label': 'Open project ' + r.project } }) + '</span></div></li>';
}

/** The boxes: one line per project, one box per day (an hour, in a day). */
export function gridHtml(d, { allRows = false, now = Date.now() } = {}) {
  const hs = WM.heads(d);
  const head = d.range === 'day'
    ? '<div class="wk-heads" aria-hidden="true">' + hs.map((h) => '<span>' + h.label + '</span>').join('') + '</div>'
    : '<div class="wk-heads">' + tabs({ id: 'wk-day', plain: true, label: 'Day listed below', active: d.day, items: hs.map((h) => ({ id: h.day, label: h.label, panelId: 'wk-day-panel', countHtml: '<span class="visually-hidden">' + esc(h.rest) + '</span>' })) }) + '</div>';
  const list = allRows ? d.rows : d.rows.slice(0, WM.ROWS_FIRST);
  const others = WM.othersLine(d);
  const shown = list.map((r) => WM.projectRow(r, d, now));
  const body = d.rows.length
    ? '<ul class="wk-projects">' + shown.map(projectHtml).join('') + '</ul>'
      + (list.length < d.rows.length ? '<p class="wk-more">' + button({ kind: 'quiet', size: 'sm', label: 'Show all ' + fmtCount(d.rows.length) + ' projects', id: 'wk-all-rows', attrs: { 'data-wk-act': 'all-rows' } }) + '</p>' : '')
      + keyHtml(shown, d)
    : '<p class="wk-empty">' + (d.projectsHere ? 'No agent saved a handoff here in this time.' : 'Each project gets a line here after an agent’s first save.') + '</p>';
  return '<section class="wk-card wk-grid" data-range="' + d.range + '"' + ' aria-label="Handoffs by project">' + (d.rows.length ? head : '') + body
    + (others ? '<p class="wk-others">' + esc(others) + '</p>' : '') + (d.rows.length ? dayHtml(d) : '') + '</section>';
}

/** What the shades, the letters and the marks mean, and the projects without a line. */
function keyHtml(rows, d) {
  const k = WM.keyOf(rows); const q = WM.quietLine(d);
  const mark = (kind, words) => '<span class="wk-key-item">' + markerShape(kind, 12) + words + '</span>';
  return '<div class="wk-key"><span class="wk-key-item"><span class="wk-swatch" aria-hidden="true">' + [1, 2, 3, 4].map((n) => '<i class="wk-v' + n + '"></i>').join('') + '</span>' + WM.SHADES[d.range].words + '</span>'
    + k.agents.map((a) => '<span class="wk-key-item"><b>' + esc(a.mono) + '</b>' + esc(a.name) + '</span>').join('')
    + (k.merged ? mark('ready', 'a task merged') : '') + (k.done ? mark('ready', 'a task done') : '') + (k.blocked ? mark('needs-you', 'an agent was blocked') : '')
    + (q ? '<span class="wk-quiet" title="' + esc(q.names) + '">' + linkButton({ label: q.label, attrs: { 'data-wk-act': 'quiet', id: 'wk-quiet' } }) + '</span>' : '') + '</div>';
}

/** How the letters and "changed hands" agree (the ⓘ of the page). */
const LETTERS = 'Letters over a bar: the agent that begins there. Several changes of hands in one bar, or in bars side by side, are drawn as one; point at the bar to see them.';
/** One project's part of the day: its telling headlines in full, and the way to all of them. */
function storyHtml(x, i) {
  const all = x.n + x.p;
  return '<li class="wk-story"><div class="wk-story-h"><h3>' + linkButton({ label: x.project, attrs: { 'data-wk-act': 'last', 'data-wk-i': i, id: 'wk-project-' + i, 'aria-label': 'Project ' + x.project + ', at its last handoff' } }) + (x.two ? ' <span>domain ' + esc(x.domain) + '</span>' : '') + '</h3>'
    + linkButton({ label: all === 1 ? 'Open the day' : 'All ' + fmtCount(all) + ' of the day', attrs: { 'data-wk-act': 'saves', 'data-wk-i': i, id: 'wk-saves-' + i, 'aria-label': WM.counted(x.n, x.p) + ' of project ' + x.project + ' on this day: read them' } }) + '</div>'
    + (x.rows.length ? '<ul class="wk-lines">' + x.rows.map((s, k) => '<li class="wk-line" title="' + esc(s.who + (s.computer ? ' ' + whereWords(s.computer) : '')) + '">' + monoTile(s.mono) + '<time>' + s.time + '</time>'
      + row({ title: s.title, meta: s.who + (s.computer ? ' · ' + whereWords(s.computer, true) : ''), wrapMeta: true, opens: true, wrap: true, targetId: k ? 'wk-tell-' + i + '-' + k : 'wk-last-' + i, openAttrs: { 'data-wk-act': 'read', 'data-wk-i': i, 'data-wk-k': k, 'aria-label': s.time + ', ' + s.who + (s.computer ? ' ' + whereWords(s.computer) : '') + ', project ' + x.project + ': ' + s.title } })
      + (s.marks.length ? '<span class="wk-line-mk">' + s.marks.map((m) => '<span>' + markerShape(m.kind, 13) + esc(m.words) + '</span>').join('') + '</span>' : '') + '</li>').join('') + '</ul>' : '') + '</li>';
}
/** The chosen day under the boxes, in their card: each project that saved, the newest first (v4.24.1: what tells the day). */
export function dayHtml(d) {
  const lines = WM.dayStory(d);
  const step = (by, face, name, off) => button({ kind: 'quiet', size: 'sm', label: face, id: 'wk-step' + (by < 0 ? '-back' : '-on'), disabled: off, attrs: { 'data-wk-act': 'step', 'data-wk-by': by, 'aria-label': name } });
  const first = d.range === 'day' ? d.firstDay : d.days[0];
  return '<div class="wk-day" id="wk-day-panel"' + (d.range === 'day' ? ' role="group" aria-labelledby="wk-day-h"' : tabPanelAttrs('wk-day', d.day).replace(/ id="[^"]*"/, '')) + '>'
    + '<header class="wk-list-head"><h2 id="wk-day-h" tabindex="-1">' + esc((d.day === d.today ? 'Today, ' : '') + WM.dayWords(d.day)) + '</h2>' + step(-1, '‹', 'The day before', d.day <= first) + step(1, '›', 'The day after', d.day >= d.today) + '</header>'
    + (lines.length ? '<ul class="wk-stories">' + lines.map(storyHtml).join('') + '</ul>' : '<p class="wk-empty">No handoff on this day.</p>') + '</div>';
}

/** SINCE YOU LAST LOOKED (owner, 2026-12-23): at most five lines, each opening its project; '' when nothing happened. */
export function sinceHtml(d, now) {
  const l = WM.sinceLines(d, now);
  if (!l.length) return '';
  return '<section class="wk-since" aria-label="Since you last looked"><h2 class="hm-sec-head">Since you last looked</h2><ul class="wk-card wk-since-list">' + l.map((x, i) => '<li>' + monoTile(x.mono)
    + row({ title: x.project, meta: x.words + ' · ' + x.time + (x.title ? ' · ' + x.title : ''), opens: true, targetId: 'wk-since-' + i, openAttrs: { 'data-wk-act': 'since', 'data-wk-i': i, title: x.title } }) + '</li>').join('')
    + '</ul>' + (d.since.more ? '<p class="wk-others">and ' + fmtCount(d.since.more) + ' more projects, on the left</p>' : '') + '</section>';
}

const pickCfg = (kind, d) => ({
  id: 'wk-' + kind, ariaLabel: kind === 'agent' ? 'Agent' : 'Computer', value: d[kind] || '',
  options: [{ value: '', label: kind === 'agent' ? 'All agents' : 'All computers' }].concat(d[kind + 's'].map((x) => ({ value: x.id, label: x.name, detail: fmtCount(x.n) }))),
});
/** A choice of one is no choice. */
const pickHtml = (kind, d) => (d && d[kind + 's'].length > 1 ? '<span class="wk-pick" data-morph-owned data-wk-pick="' + kind + '">' + renderListboxHtml(pickCfg(kind, d)) + '</span>' : '');

/** The page's first line: whose work this is (owner, 2026-12-23: "the home screen, which project does it show?"). */
export const ALL_PROJECTS = 'All your projects, on all your computers.';

/** The whole page. m = { data|null, error, range, allRows, needsHtml, home, harnessItems, now } */
export function workPageHtml(m) {
  const d = m.data;
  const bar = '<div class="wk-bar">' + segmented({ id: 'wk-range', label: 'Time shown', items: WM.RANGES, active: m.range }) + '<span class="wk-picks">' + pickHtml('agent', d) + pickHtml('computer', d) + '</span></div>';
  const failed = m.error ? notice({ tone: 'error', title: 'The handoffs could not be read', line: d ? 'What you see is from the last reading.' : m.error, actions: [{ label: CHECK_AGAIN, attrs: { 'data-wk-act': 'again' } }] }) : '';
  const pic = 'home' in m ? picturesHtml(m.home, { ...m, backUp: !/data-hm-act="back-up-now"/.test(m.needsHtml || '') }) : { who: '', map: '', said: '' };
  const said = '<div class="wk-saves-head"><h2 class="hm-sec-head">Handoffs</h2><p class="wk-said">' + esc(d ? WM.sentence(d) : 'What your agents saved') + '</p></div>';
  const main = failed + (d ? WM.limits(d).map(notice).join('') + gridHtml(d, m)
    : m.error ? '' : '<section class="wk-card" aria-busy="true">' + skeletonRows(4) + '<span class="visually-hidden">Reading the handoffs…</span></section>');
  return objectPage({
    title: 'Home', titleInfo: infoTip({ id: 'wk-info', key: 'home.work', detail: LETTERS }), statusSentence: ALL_PROJECTS + (pic.said ? ' ' + pic.said : ''),
    primaryAction: button({ kind: 'secondary', label: 'Ask', icon: 'chat', id: 'wk-ask', attrs: { 'data-wk-act': 'ask' } }) + (m.map ? mapDoorHtml({ domain: m.map.slug, view: 'home', id: 'wk-map', not: m.map.pages === 0 ? 'add a source first' : '' }) : '') + button({ kind: 'secondary', label: 'Add a source', icon: 'plus', id: 'wk-add', attrs: { 'data-wk-act': 'add' } }),
    body: '<div class="wk-cols' + ('home' in m && !m.home ? ' is-reading' : '') + '">' + (pic.who ? '<div class="wk-who-where">' + pic.who + '</div>' : '') + '<div class="wk-main">' + said + bar + main + '</div><aside class="wk-side" aria-label="What needs you">' + (m.needsHtml || '') + '</aside>' + sinceHtml(d, m.now) + (pic.map ? '<div class="wk-moves">' + pic.map + '</div>' : '') + '</div>',
  });
}

// ── The page on screen ───────────────────────────────────────────────────

/** When the person last looked at this page: kept in this browser only. A visit asks for what was saved after it. */
const LOOKED = 'curator-home-looked-v1';
/** Away for less than this is not away: what the list says stays. */
export const AWAY_MS = 60 * 1000;
let since = '';
const lookedAt = () => { try { const v = localStorage.getItem(LOOKED) || ''; return Number.isFinite(Date.parse(v)) ? v : ''; } catch { return ''; } };
const looked = () => { try { localStorage.setItem(LOOKED, new Date().toISOString()); } catch { /* asked again from the last time kept */ } };
/** The page is seen (again): what happened since the last time it was. */
function seenAgain() { const at = lookedAt(); if (at && Date.now() - Date.parse(at) >= AWAY_MS) since = at; else if (!since) since = at; }

/** Coming back and "something changed" arrive together: they are one reading. */
export const SETTLE_MS = 150;
const view = { range: 'week', agent: '', computer: '', day: '', allRows: false };   // this visit's choices
let data = null;
let error = '';
let ctx = null;
let host = null;
let off = [];
let seq = 0;
let due = false;
let settle = null;
let dayAsked = '';   // the new day already read for
let held = false;    // a repaint asked for while a task travels waits until it has landed
let live = null;     // ../pictures/live.js: a backup that goes, while the page is open
let savesSeen = '';  // the newest saves the last look at the agents knew
let bars = null;     // ./bars.js: what a bar says when one points at it
let played = null;   // the reading whose events were played

function paint() {
  if (!host) return;
  if (motionBusy()) { held = true; return; }
  const at = host.contains(document.activeElement) ? document.activeElement : null;
  const html = '<div class="wk-page">' + workPageHtml({ data, error, ...view, needsHtml: ctx && ctx.needsHtml, home: (ctx && ctx.home) || null, map: (ctx && ctx.map) || null, harnessItems: ctx && ctx.harnessItems, live: live && live.view() }) + '</div>';
  const next = document.createElement('div');
  next.innerHTML = html;
  const was = host.firstElementChild;
  if (!was || !was.classList.contains('wk-page')) host.replaceChildren(next.firstElementChild);
  else patchInPlace(was, next.firstElementChild);
  if (bars) bars.refresh();
  fitLetters(host);
  for (const kind of ['agent', 'computer']) mountPick(kind);
  wirePictures(host, live && live.view());
  if (ctx && ctx.home && ctx.home.presence !== played) { played = ctx.home.presence; playPictures(host, ctx.home, live, () => { if (held) { held = false; paint(); } }); }
  // The press that ended the list (the last day back, "Show all") took its own button away: focus goes to the day's name.
  if (at && (at.disabled || !at.isConnected) && [at, document.body, null].includes(document.activeElement)) focusOn(host.querySelector('#wk-day-h'));
}
function mountPick(kind) {
  const el = host.querySelector('[data-wk-pick="' + kind + '"]');
  if (!el || !data) return;
  const cfg = pickCfg(kind, data);
  const key = JSON.stringify([cfg.value, cfg.options]);
  if (el.__wkKey === key) return;
  if (el.__wkKey !== undefined) {
    const had = el.contains(document.activeElement);
    el.innerHTML = renderListboxHtml(cfg);
    if (had) el.querySelector('button').focus({ preventScroll: true });
  }
  el.__wkKey = key;
  mountListbox({ ...cfg, onChange: (v) => { view[kind] = v; load(); } });
}

/** One reading; the newest asked for wins. What is on screen stays until the answer is here. */
async function load() {
  due = false;
  const mine = ++seq;
  const q = new URLSearchParams({ range: view.range });
  for (const k of ['agent', 'computer', 'day']) if (view[k]) q.set(k, view[k]);
  if (since) q.set('since', since);
  let d = null;
  let said = 'The Curator could not read it just now.';
  try {
    const r = await fetch('/api/work?' + q, { headers: { Accept: 'application/json' } });
    const j = await r.json();
    if (r.ok && j && j.ok === true) d = j; else if (j && typeof j.error === 'string') said = j.error;
  } catch { /* said below */ }
  if (mine !== seq || !host) return;
  const before = d ? data : null;
  if (d) { data = d; error = ''; view.agent = d.agent || ''; view.computer = d.computer || ''; if (view.day && view.day !== d.day) view.day = ''; } else error = said;
  paint();
  if (before) showNew(before, data);
}
/** A save that came since the last reading comes in softly: its mark in the box, and the day's line. */
function showNew(was, now) {
  if (was.range !== now.range || was.day !== now.day || was.agent !== now.agent || was.computer !== now.computer) return;
  const old = new Map(was.rows.map((r) => [r.domain + '/' + r.project, r]));
  for (const r of now.rows) {
    const o = old.get(r.domain + '/' + r.project);
    const li = host.querySelector('[data-wk-project="' + CSS.escape(r.domain + '/' + r.project) + '"]');
    if (!li || (o && o.saves + o.plans >= r.saves + r.plans)) continue;
    if (!o) { arrive(li); continue; }
    li.querySelectorAll('.wk-box').forEach((box, i) => (r.boxes[i].parts || [r.boxes[i]]).forEach((p, k) => { const e = ((o.boxes[i] || {}).parts || [o.boxes[i] || {}])[k] || {}; if (p.n + p.p > (e.n || 0) + (e.p || 0)) arrive(box.querySelector('.wk-bars').children[k], { slide: false }); }));
    const n = WM.dayStory(now).findIndex((x) => x.domain === r.domain && x.project === r.project);
    const line = n >= 0 && host.querySelector('#wk-last-' + n); if (line) arrive(line);
  }
}
function lookAgain() {
  due = true;
  if (isHidden() || settle) return;
  settle = setTimeout(() => { settle = null; if (due && host && !isHidden()) load(); }, SETTLE_MS);
}

function press(e) {
  // The bar one means opens its handoffs; a key's press is on the bar itself.
  const bar = e.detail === 0 ? e.target.closest('[data-wk-bar]') : barAt(e);
  if (bar && host.contains(bar)) { const x = barOf(bar); if (x) { bars.hide(); read(x.r, x.b.day, x.b.last, bar.id); } return; }
  const box = e.target.closest('[data-wk-day]');
  // A press on a box is the pointer's short way to its day; the keyboard has the days above.
  if (box) { const t = host.querySelector('[data-kit-tab="' + box.getAttribute('data-wk-day') + '"]'); if (t) t.click(); return; }
  const btn = e.target.closest('[data-wk-act]');
  if (!btn || !host.contains(btn)) return;
  const i = Number(btn.getAttribute('data-wk-i'));
  switch (btn.getAttribute('data-wk-act')) {
    case 'ask': ctx.go('ask'); return;
    case 'add': ctx.go('add'); return;
    case 'open': { const r = data.rows[i]; if (r) ctx.go('open', { domain: r.domain, project: r.project }); return; }
    // v4.24.1: they open over this page, day by day; × comes back to the press.
    case 'last': { const x = WM.dayStory(data)[i]; if (x) ctx.go('last', { domain: x.domain, project: x.project, day: data.day }); return; }
    case 'saves': { const x = WM.dayStory(data)[i]; if (x) read(x, data.day, {}, btn.id); return; }
    case 'read': { const x = WM.dayStory(data)[i]; const s = x && x.rows[Number(btn.getAttribute('data-wk-k'))]; if (s) read(x, data.day, s, btn.id); return; }
    case 'quiet': ctx.go('all'); return;
    case 'since': { const x = WM.sinceLines(data)[i]; if (x) ctx.go('last', { domain: x.domain, project: x.project }); return; }
    case 'step': pickDay(WM.dayPlus(data.day, Number(btn.getAttribute('data-wk-by')))); return;
    case 'all-rows': { view.allRows = true; paint(); focusOn(host.querySelector('#wk-open-' + WM.ROWS_FIRST)); return; }
    case 'again': load(); return;
    default:
  }
}
/** The model of a bar on screen: its project and what it says. */
function barOf(el) {
  const [i, k, n] = String(el.getAttribute('data-wk-bar') || '').split('.').map(Number);
  const r = data && data.rows[i]; const row1 = r && WM.projectRow(r, data);
  const b = row1 && row1.boxes[k] && row1.boxes[k].bars[n];
  return b ? { r, b } : null;
}
const read = (p, day, s, back) => openDayView(p.domain, p.project, { day, at: s.at, stream: s.stream, machine: s.machine, back });
function focusOn(el) { if (!el) return; if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
function pickDay(day) { view.day = day; load(); }

/** The newest saves Home's reading of the agents holds, as one word to compare. */
function savesOf(home) {
  const p = home && home.presence;
  return p ? JSON.stringify([(p.here || []).map((h) => [h.id, h.lastSavedAt || '']), (p.others || []).map((c) => [c.key, (c.saves || []).map((s) => s.at)])]) : '';
}
export function renderWork(el, c) {
  ctx = c;
  // Home looks at the agents once a minute: when that look knows a save this page has not read, it is read once.
  const newest = savesOf(c.home);
  const newer = savesSeen !== '' && newest !== '' && newest !== savesSeen;
  if (newest) savesSeen = newest;
  if (host === el) {
    paint();
    if (newer) lookAgain();
    // Home repaints once a minute while it is on screen: a new day since the reading is read once.
    const today = WM.dayOf(Date.now());
    if (data && data.today !== today && dayAsked !== today) { dayAsked = today; lookAgain(); }
    return;
  }
  disposeWork();
  ctx = c;
  host = el;
  view.day = ''; view.allRows = false;   // every visit starts at the newest day
  const on = (t, name, fn) => { t.addEventListener(name, fn); off.push(() => t.removeEventListener(name, fn)); };
  on(host, 'click', press);
  bars = wireBars(host, (el) => (barOf(el) || {}).b);
  off.push(() => { bars.off(); bars = null; });
  if (typeof ResizeObserver === 'function') { const seen = new ResizeObserver(() => fitLetters(el)); seen.observe(el); off.push(() => seen.disconnect()); }
  off.push(wireSegmented(host, (id, b, group) => { if (group.getAttribute('data-kit-segmented') === 'wk-range') { view.range = id; load(); } }));
  off.push(wireTabs(host, (id, b, group) => { if (group.getAttribute('data-kit-tabs') === 'wk-day') pickDay(id); }));
  on(window, 'focus', lookAgain);
  on(document, CHANGED, lookAgain);
  on(document, 'visibilitychange', () => { if (isHidden()) looked(); else { seenAgain(); lookAgain(); } });
  on(window, 'pagehide', looked);
  since = ''; seenAgain();
  // An agent asked or something was written: the look at the agents, which knows a new save too (renderWork reads it).
  live = watchLive(paint, () => (ctx && ctx.look ? ctx.look() : null));
  paint();
  load();
}
export function disposeWork() {
  if (settle) { clearTimeout(settle); settle = null; }
  for (const f of off) f();
  off = [];
  if (host) { closeAllListboxes(); looked(); }
  held = false;
  if (live) { live.stop(); live = null; }
  host = null; ctx = null; due = false; seq++;
}

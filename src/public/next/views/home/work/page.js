// views/home/work/page.js — v4.26.0: PRO'S HOME, one page: Who is working where, Handoffs paired with Needs you,
// the day in one line, and How your knowledge moves.
//
//   renderWork(host, { needsHtml, go, home, harnessItems })   draw, or bring the page up to date (Home calls it at each of its repaints)
//   disposeWork()                                             the page leaves
//
// Home owns the needs: `needsHtml` is its own drawing, set at the side as given; Home binds its presses, the pictures'
// too. `home` is Home's reading (null while it is made): the pictures are drawn from it and ask nothing. The rest is
// GET /api/work, read when the page opens, on a press here, and once when the person comes back or something changed
// (or a new day began, seen at one of Home's repaints). No timer, no polling; nothing is read while the window is hidden.

import { button, infoTip, linkButton } from '../../../shared/button.js';
import { icon } from '../../../shared/icons.js';
import { mapDoorHtml } from '../../../shared/map-door.js';
import { objectPage } from '../../../shared/object-page.js';
import { segmented, wireSegmented, tabs, wireTabs } from '../../../shared/tabs.js';
import { renderListboxHtml, mountListbox, closeAllListboxes } from '../../../shared/listbox.js';
import { notice } from '../../../shared/notice.js';
import { monoTile } from '../../../shared/handoff.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { IN_USE_NOW, markerShape } from '../../../shared/status.js';
import { fmtCount } from '../../../shared/format.js';
import { CHECK_AGAIN } from '../../../shared/verbs.js';
import { patchInPlace } from '../../../shared/morph.js';
import { CHANGED } from '../../../shared/changed.js';
import { isHidden } from '../../../shared/while-visible.js';
import { glow, slideIn } from '../../../shared/live-flow.js';
import { flowLayer } from '../../../shared/live-steps.js';
import { reducedMotion, tokenEase } from '../../../shared/row-motion.js';
import { picturesHtml, wirePictures, playPictures, resetPictures } from '../pictures/pictures.js';
import { watchLive } from '../pictures/live.js';
import { optionButton } from '../../setup/page.js';
import { openDayView } from '../../projects/day/door.js';
import { barAt, fitLetters, wireBars } from './bars.js';
import { dayLineHtml, stopPop, snapDay, playDay } from './day-line.js';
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
function projectHtml(r, i, moved) {
  const who = r.using.map((u) => u.name).join(', ');
  const last = lastBar(r.boxes);
  const news = moved ? moved.get(r.key) : '';
  const nameTitle = news ? r.project + ' — ' + news : r.project;
  return '<li class="wk-project" data-wk-project="' + esc(r.key) + '">'
    + '<div class="wk-name"><strong title="' + esc(nameTitle) + '">'
      + (news ? '<i class="wk-new" aria-hidden="true"></i>' : '')
      + esc(r.project)
      + (news ? '<span class="visually-hidden"> (' + esc(news) + ')</span>' : '')
    + '</strong>' + (r.two ? '<span>domain ' + esc(r.domain) + '</span>' : '') + '<span>' + esc(r.line) + '</span>'
      + (who ? '<span class="wk-using" title="' + esc(who) + '">' + r.using.slice(0, 2).map((u) => monoTile(u.mono)).join('') + (r.using.length > 2 ? '<span aria-hidden="true">+' + (r.using.length - 2) + '</span>' : '') + '<span class="visually-hidden">' + esc(who) + ' </span>' + IN_USE_NOW + '</span>' : '') + '</div>'
    + '<div class="wk-boxes" role="group" aria-label="' + esc('Handoffs of ' + r.project) + '">' + r.boxes.map((b, k) => boxHtml(b, i, k, last, encodeURIComponent(r.key).replace(/[^A-Za-z0-9_-]/g, '_'))).join('') + '</div>'
    + '<div class="wk-end"><p class="wk-next"' + (r.next ? ' title="' + esc(r.next) + '"' : '') + '><span>Next:</span> ' + esc(r.next || 'none named') + '</p><span class="wk-acts">'
      + button({ kind: 'secondary', size: 'sm', label: 'Continue…', id: 'wk-copy-' + i, attrs: { 'data-continue': r.domain + '/' + r.project, 'aria-label': 'Continue ' + r.project + '…' } })
      + linkButton({ label: 'Open', attrs: { 'data-wk-act': 'open', 'data-wk-i': i, id: 'wk-open-' + i, 'aria-label': 'Open project ' + r.project } }) + '</span></div></li>';
}

function moreNamesHtml(ml, moved) {
  if (ml.alert || !Array.isArray(ml.items)) return esc(ml.names);
  const pieces = ml.items.map((x) => {
    const news = moved ? moved.get(x.key) : '';
    return news
      ? '<span class="wk-more-item"><i class="wk-new" aria-hidden="true"></i>' + esc(x.name) + '<span class="visually-hidden"> (' + esc(news) + ')</span></span>'
      : esc(x.name);
  });
  if (ml.tail) pieces.push(esc(ml.tail));
  return pieces.join(' · ');
}

/** The boxes: three projects at rest, the rest in a soft fold, one box per day (an hour, in a day). */
export function gridHtml(d, { allRows = false, more = false, fresh = '', now = Date.now() } = {}) {
  const hs = WM.heads(d);
  const head = d.range === 'day'
    ? '<div class="wk-heads" aria-hidden="true">' + hs.map((h) => '<span>' + h.label + '</span>').join('') + '</div>'
    : '<div class="wk-heads">' + tabs({ id: 'wk-day', plain: true, label: 'Day listed below', active: d.day, items: hs.map((h) => ({ id: h.day, label: h.label, panelId: 'wk-day-panel', countHtml: '<span class="visually-hidden">' + esc(h.rest) + '</span>' })) }) + '</div>';
  const q = WM.quietLine(d);
  const others = WM.othersLine(d);
  const metaHtml = (q || others)
    ? '<div class="wk-fold-meta">'
      + (q ? '<div class="wk-quiet">'
          + linkButton({ label: q.label, attrs: { 'data-wk-act': 'quiet', id: 'wk-quiet' } })
          + (q.names ? '<p class="wk-quiet-names">' + esc(q.names) + '</p>' : '')
        + '</div>' : '')
      + (others ? '<p class="wk-others">' + esc(others) + '</p>' : '')
      + '</div>'
    : '';
  let body = '';
  const moved = WM.movedSince(d, now);
  if (d.rows.length) {
    const near = d.rows.slice(0, WM.ROWS_NEAR);
    const restAll = d.rows.slice(WM.ROWS_NEAR);
    const restShown = allRows ? restAll : restAll.slice(0, Math.max(0, WM.ROWS_FIRST - WM.ROWS_NEAR));
    const nearRows = near.map((r) => WM.projectRow(r, d, now));
    const restRows = restShown.map((r) => WM.projectRow(r, d, now));
    const ml = WM.moreLine(restAll, d, fresh);
    const morePart = ml
      ? optionButton({
          cls: 'wk-more-line',
          id: 'wk-more-btn',
          extra: ' data-wk-act="more" aria-expanded="' + (more ? 'true' : 'false') + '" aria-controls="wk-rest"',
          inner: '<span class="wk-more-lbl">' + esc(more ? 'Show fewer' : ml.label) + '</span>'
            + '<span class="wk-chev" aria-hidden="true">' + icon('down', { size: 14 }) + '</span>'
            + (!more && ml.names ? '<span class="wk-more-names' + (ml.alert ? ' is-alert' : '') + '" title="' + esc(ml.names) + '">' + moreNamesHtml(ml, moved) + '</span>' : ''),
        })
        + '<div class="wk-fold" id="wk-rest" data-open="' + (more ? 'true' : 'false') + '"><div>'
        + (restRows.length ? '<ul class="wk-projects">' + restRows.map((r, i) => projectHtml(r, WM.ROWS_NEAR + i, moved)).join('') + '</ul>' : '')
        + (WM.ROWS_NEAR + restShown.length < d.rows.length
          ? '<p class="wk-more">' + button({ kind: 'quiet', size: 'sm', label: 'Show all ' + fmtCount(d.rows.length) + ' projects', id: 'wk-all-rows', attrs: { 'data-wk-act': 'all-rows' } }) + '</p>'
          : '')
        + metaHtml
        + '</div></div>'
      : '';
    body = '<ul class="wk-projects wk-projects-near">' + nearRows.map((r, i) => projectHtml(r, i, moved)).join('') + '</ul>'
      + morePart
      + keyHtml(more ? nearRows.concat(restRows) : nearRows, d);
  } else {
    body = '<p class="wk-empty">' + (d.projectsHere ? 'No agent saved a handoff here in this time.' : 'Each project gets a line here after an agent’s first save.') + '</p>' + metaHtml;
  }
  return '<section class="wk-card wk-grid" data-range="' + d.range + '" aria-label="Handoffs by project">'
    + (d.rows.length ? head : '') + body + flowLayer() + '</section>';
}

/** What the shades, the letters and the marks mean. */
function keyHtml(rows, d) {
  const k = WM.keyOf(rows);
  const mark = (kind, words) => '<span class="wk-key-item">' + markerShape(kind, 12) + words + '</span>';
  return '<div class="wk-key"><span class="wk-key-item"><span class="wk-swatch" aria-hidden="true">' + [1, 2, 3, 4].map((n) => '<i class="wk-v' + n + '"></i>').join('') + '</span>' + WM.SHADES[d.range].words + '</span>'
    + k.agents.map((a) => '<span class="wk-key-item"><b>' + esc(a.mono) + '</b>' + esc(a.name) + '</span>').join('')
    + (k.merged ? mark('ready', 'a task merged') : '') + (k.done ? mark('ready', 'a task done') : '') + (k.blocked ? mark('needs-you', 'an agent was blocked') : '') + '</div>';
}

/** How the letters and "changed hands" agree (the ⓘ of the page). */
const LETTERS = 'Letters over a bar: the agent that begins there. Several changes of hands in one bar, or in bars side by side, are drawn as one; point at the bar to see them.';

const pickCfg = (kind, d) => ({
  id: 'wk-' + kind, ariaLabel: kind === 'agent' ? 'Agent' : 'Computer', value: d[kind] || '',
  options: [{ value: '', label: kind === 'agent' ? 'All agents' : 'All computers' }].concat(d[kind + 's'].map((x) => ({ value: x.id, label: x.name, detail: fmtCount(x.n) }))),
});
/** A choice of one is no choice. */
const pickHtml = (kind, d) => (d && d[kind + 's'].length > 1 ? '<span class="wk-pick" data-morph-owned data-wk-pick="' + kind + '">' + renderListboxHtml(pickCfg(kind, d)) + '</span>' : '');

/** The page's first line: whose work this is (owner, 2026-12-23: "the home screen, which project does it show?"). */
export const ALL_PROJECTS = 'All your projects, on all your computers.';

/** Width ceiling for the stacked narrow layout (matches @container work max-width: 999px). */
export const NARROW_MAX = 999;
/** 0 means unmeasured (not narrow); narrow when 0 < width <= 999. PURE. */
export function isNarrowWidth(w) {
  return typeof w === 'number' && Number.isFinite(w) && w > 0 && w <= NARROW_MAX;
}

/** The whole page. m = { data|null, error, range, allRows, more, narrow, fresh, dayOpen, dayLast, needsHtml, home, harnessItems, now } */
export function workPageHtml(m) {
  const d = m.data;
  const bar = '<div class="wk-bar">' + segmented({ id: 'wk-range', label: 'Time shown', items: WM.RANGES, active: m.range }) + '<span class="wk-picks">' + pickHtml('agent', d) + pickHtml('computer', d) + '</span></div>';
  const failed = m.error ? notice({ tone: 'error', title: 'The handoffs could not be read', line: d ? 'What you see is from the last reading.' : m.error, actions: [{ label: CHECK_AGAIN, attrs: { 'data-wk-act': 'again' } }] }) : '';
  const notesHtml = failed + (d ? WM.limits(d).map(notice).join('') : '');
  const backUpInNeeds = m.backUpNear !== undefined ? !!m.backUpNear : /data-hm-act="back-up-now"/.test(m.needsHtml || '');
  const pic = 'home' in m ? picturesHtml(m.home, { ...m, backUp: !backUpInNeeds }) : { who: '', map: '', said: '' };
  const said = '<div class="wk-saves-head"><h2 class="hm-sec-head">Handoffs</h2><p class="wk-said">' + esc(d ? WM.sentence(d) : 'What your agents saved') + '</p></div>';
  const leftCards = d
    ? gridHtml(d, m) + (d.rows.length ? dayLineHtml(d, { open: m.dayOpen || '', last: m.dayLast || '' }) : '')
    : m.error ? '' : '<section class="wk-card wk-grid" aria-busy="true">' + skeletonRows(4) + '<span class="visually-hidden">Reading the handoffs…</span></section>';
  const side = '<aside class="wk-side" aria-label="What needs you">' + (m.needsHtml || '') + '</aside>';
  const narrow = !!m.narrow;
  const reading = ('home' in m && !m.home) || (typeof m.needsHtml === 'string' && m.needsHtml.includes('aria-busy="true"'));
  const pair = '<div class="wk-pair">'
    + '<div class="wk-head-l">' + said + bar + '</div>'
    + '<div class="wk-left">' + leftCards + '</div>'
    + (narrow ? '' : side)
    + '</div>';
  return objectPage({
    title: 'Home', titleInfo: infoTip({ id: 'wk-info', key: 'home.work', detail: LETTERS }), statusSentence: ALL_PROJECTS + (pic.said ? ' ' + pic.said : ''),
    primaryAction: button({ kind: 'secondary', label: 'Ask', icon: 'chat', id: 'wk-ask', attrs: { 'data-wk-act': 'ask' } }) + (m.map ? mapDoorHtml({ domain: m.map.slug, view: 'home', id: 'wk-map', not: m.map.pages === 0 ? 'add a source first' : '' }) : '') + button({ kind: 'secondary', label: 'Add a source', icon: 'plus', id: 'wk-add', attrs: { 'data-wk-act': 'add' } }),
    body: '<div class="wk-cols' + (reading ? ' is-reading' : '') + '">'
      + (narrow ? side : '')
      + (pic.who ? '<div class="wk-who-where">' + pic.who + '</div>' : '')
      + (notesHtml ? '<div class="wk-notes">' + notesHtml + '</div>' : '')
      + pair
      + (pic.map ? '<div class="wk-moves">' + pic.map + '</div>' : '')
      + '</div>',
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
function seenAgain() {
  const at = lookedAt();
  if (at && Date.now() - Date.parse(at) >= AWAY_MS) { since = at; rowOrder = null; freshKey = ''; }
  else if (!since) since = at;
}

/** Coming back and "something changed" arrive together: they are one reading. */
export const SETTLE_MS = 150;
const view = { range: 'week', agent: '', computer: '', day: '', allRows: false, more: false, dayOpen: '', dayLast: '' };   // this visit's choices
let data = null;
let error = '';
let ctx = null;
let host = null;
let off = [];
let seq = 0;
let due = false;
let settle = null;
let dayAsked = '';   // the new day already read for
let live = null;     // ../pictures/live.js: a backup that goes, while the page is open
let savesSeen = '';  // the newest saves the last look at the agents knew
let bars = null;     // ./bars.js: what a bar says when one points at it
let played = null;   // the reading whose events were played
let rowOrder = null; // kept project keys for this visit while range and filters stay the same
let orderScope = '';
let freshKey = '';   // folded project key that received a new handoff during this visit
let lastEven = '';   // last rest min-height shared by .wk-grid and .hn-card
let narrow = false;  // true when host width is 1..999px (Needs you moves first in DOM)
const movingFolds = new Set();

function hostWidth(el) {
  if (!el) return 0;
  if (el.clientWidth > 0) return el.clientWidth;
  return typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect().width : 0;
}

/** Folds that matter for even(): never one that lies inside a closed fold. */
export function visibleFolds(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return [...root.querySelectorAll('.wk-fold')]
    .filter((f) => !(f.parentElement && f.parentElement.closest('.wk-fold[data-open="false"]')));
}

/** So many pixels the projects may grow to end where Needs you ends. */
const EVEN_MOST = 24;
/** Keep .wk-grid and .hn-card equal in height while side by side and nothing is open or moving. */
function even() {
  if (!host) return;
  const pair = host.querySelector('.wk-pair');
  const grid = host.querySelector('.wk-grid');
  const card = host.querySelector('.hn-card');
  const cols = pair && typeof getComputedStyle === 'function' ? getComputedStyle(pair).gridTemplateColumns : '';
  const oneCol = narrow || !pair || !card || !pair.contains(card) || (cols && cols !== 'none' ? cols.trim().split(/\s+/).length < 2 : pair.clientWidth < 1000);
  if (oneCol) {
    lastEven = '';
    if (grid) Object.assign(grid.style, { minHeight: '' });
    if (card) Object.assign(card.style, { minHeight: '' });
    return;
  }
  if (!grid) return;
  const folds = [...visibleFolds(grid), ...visibleFolds(card)];
  const open = folds.some((f) => f.getAttribute('data-open') === 'true');
  const moving = folds.some((f) => movingFolds.has(f) || (f.getAttribute('data-open') !== 'true' && f.getBoundingClientRect().height > 0.5));
  if (open || moving) {
    if (lastEven) {
      Object.assign(grid.style, { minHeight: lastEven });
      Object.assign(card.style, { minHeight: lastEven });
    }
    return;
  }
  Object.assign(grid.style, { minHeight: '' });
  Object.assign(card.style, { minHeight: '' });
  // A much higher Needs you (a fourth row that never folds) stands beside the day card too; it never stretches the projects apart.
  const own = grid.getBoundingClientRect().height, beside = card.getBoundingClientRect().height;
  const h = Math.ceil(beside > own + EVEN_MOST ? own : Math.max(own, beside));
  lastEven = h > 0 ? h + 'px' : '';
  if (lastEven) {
    Object.assign(grid.style, { minHeight: lastEven });
    Object.assign(card.style, { minHeight: lastEven });
  }
}

function paint() {
  if (!host) return;
  const ae = document.activeElement;
  const at = host.contains(ae) && !(ae && ae.closest && ae.closest('.hn-card')) ? ae : null;
  const focusId = host.contains(ae) && ae && ae.id ? ae.id : '';
  const html = '<div class="wk-page">' + workPageHtml({ data, error, ...view, narrow, fresh: freshKey, looked: since, needsHtml: ctx && ctx.needsHtml, backUpNear: ctx ? ctx.backUpNear : undefined, home: (ctx && ctx.home) || null, map: (ctx && ctx.map) || null, harnessItems: ctx && ctx.harnessItems, putAway: ctx && ctx.putAway, live: live && live.view() }) + '</div>';
  const next = document.createElement('div');
  next.innerHTML = html;
  const was = host.firstElementChild;
  if (!was || !was.classList.contains('wk-page')) host.replaceChildren(next.firstElementChild);
  else patchInPlace(was, next.firstElementChild);
  for (const f of movingFolds) if (!f.isConnected) movingFolds.delete(f);
  even();
  if (bars) bars.refresh();
  fitLetters(host);
  for (const kind of ['agent', 'computer']) mountPick(kind);
  wirePictures(host, live && live.view(), ctx && ctx.home);
  if (ctx && ctx.home && ctx.home.presence !== played) { played = ctx.home.presence; playPictures(host, ctx.home, live); }
  // When narrow flips, <aside class="wk-side"> moves between .wk-cols and .wk-pair, so restore focus by id.
  if (focusId && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) {
    const same = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? host.querySelector('#' + CSS.escape(focusId))
      : (typeof document.getElementById === 'function' ? document.getElementById(focusId) : null);
    if (same && host.contains(same) && !same.disabled) focusOn(same);
  }
  // The press that ended the list (the last day back, "Show all") took its own button away: focus goes to the day's name, else the h1's ⓘ or the first tab.
  if (at && (at.disabled || !at.isConnected) && [at, document.body, null].includes(document.activeElement)) {
    focusOn(host.querySelector('#wk-day-h') || host.querySelector('#wk-info') || host.querySelector('[role="tab"], [role="radio"]'));
  }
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
  mountListbox({ ...cfg, onChange: (v) => { view[kind] = v; closeDayProject(); load(); } });
}

/** Whether two /api/work readings show the same slice (same range, day, agent and computer). PURE. */
export function sameView(was, now) {
  return !!(was && now && was.range === now.range && was.day === now.day && (was.agent || '') === (now.agent || '') && (was.computer || '') === (now.computer || ''));
}

/** Next `{ more, freshKey }` after toggling the projects fold; opening it forgets `freshKey`. PURE. */
export function toggleMoreState(more, fresh) {
  const nextMore = !more;
  return { more: nextMore, freshKey: nextMore ? '' : fresh };
}

/** Scope key for keeping row order across repaints: in Day range, the day itself belongs to the scope. PURE. */
export function orderScopeOf(d) {
  return JSON.stringify([d.range, d.range === 'day' ? d.day || '' : '', d.agent || '', d.computer || '']);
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
  const snap = before ? snapDay(host) : null;
  if (d) {
    const scope = orderScopeOf(d);
    const keep = rowOrder && scope === orderScope ? rowOrder : null;
    d.rows = WM.nearFirst(d, keep);
    rowOrder = d.rows.map((r) => r.domain + '/' + r.project);
    orderScope = scope;
    if (!keep) freshKey = '';
    if (sameView(before, d) && !view.more) {
      const old = new Map(before.rows.map((r) => [r.domain + '/' + r.project, r]));
      for (let i = WM.ROWS_NEAR; i < d.rows.length; i++) {
        const r = d.rows[i];
        const key = r.domain + '/' + r.project;
        const o = old.get(key);
        if (!o || r.saves + r.plans > o.saves + o.plans) { freshKey = key; break; }
      }
    }
    data = d; error = ''; view.agent = d.agent || ''; view.computer = d.computer || '';
    if (view.day && view.day !== d.day) view.day = '';
  } else {
    error = said;
  }
  paint();
  if (sameView(before, data)) {
    if (snap) playDay(host, snap);
    showNew(before, data);
  }
}

function riseBar(bar) {
  if (!bar || typeof bar.animate !== 'function' || isHidden() || reducedMotion()) return;
  bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 700, easing: tokenEase('--ease-out') });
}

/** A save that came since the last reading: on-screen bar rises and its box glows; folded project glows the more line. */
function showNew(was, now) {
  if (!sameView(was, now)) return;
  const layer = host.querySelector('.wk-grid > .kl-flow');
  const old = new Map(was.rows.map((r) => [r.domain + '/' + r.project, r]));
  let foldedHit = false;
  now.rows.forEach((r, idx) => {
    const key = r.domain + '/' + r.project;
    const o = old.get(key);
    if (o && o.saves + o.plans >= r.saves + r.plans) return;
    if (!view.more && idx >= WM.ROWS_NEAR) { foldedHit = true; return; }
    const li = host.querySelector('[data-wk-project="' + CSS.escape(key) + '"]');
    if (!li) return;
    if (!o) { slideIn(li); return; }
    li.querySelectorAll('.wk-box').forEach((box, i) => (r.boxes[i].parts || [r.boxes[i]]).forEach((p, k) => {
      const e = ((o.boxes[i] || {}).parts || [o.boxes[i] || {}])[k] || {};
      if (p.n + p.p > (e.n || 0) + (e.p || 0)) {
        const barsEl = box.querySelector('.wk-bars');
        riseBar(barsEl && barsEl.children[k]);
        if (layer) glow(layer, box);
      }
    }));
  });
  if (foldedHit && layer) {
    const moreBtn = host.querySelector('#wk-more-btn');
    if (moreBtn) glow(layer, moreBtn);
  }
}
function lookAgain() {
  due = true;
  if (isHidden() || settle) return;
  settle = setTimeout(() => { settle = null; if (due && host && !isHidden()) load(); }, SETTLE_MS);
}

function closeDayProject() {
  if (view.dayOpen && view.dayOpen !== 'all') view.dayOpen = '';
  view.dayLast = '';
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
    case 'step': pickDay(WM.dayPlus(data.day, Number(btn.getAttribute('data-wk-by')))); return;
    case 'all-rows': { view.allRows = true; paint(); focusOn(host.querySelector('#wk-open-' + WM.ROWS_FIRST)); return; }
    case 'more': {
      const next = toggleMoreState(view.more, freshKey);
      view.more = next.more;
      freshKey = next.freshKey;
      paint();
      if (!view.more) focusOn(host.querySelector('#wk-more-btn'));
      return;
    }
    case 'sign': {
      const key = btn.getAttribute('data-dl-stop') || '';
      if (!key) return;
      if (bars) bars.hide();
      if (view.dayOpen === key) { view.dayLast = key; view.dayOpen = ''; }
      else { view.dayOpen = key; view.dayLast = key; }
      paint();
      return;
    }
    case 'day-all': {
      if (view.dayOpen === 'all') { view.dayLast = 'all'; view.dayOpen = ''; }
      else { view.dayOpen = 'all'; view.dayLast = 'all'; }
      paint();
      return;
    }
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
function pickDay(day) { view.day = day; closeDayProject(); load(); }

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
    narrow = isNarrowWidth(hostWidth(el));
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
  narrow = isNarrowWidth(hostWidth(el));
  view.day = ''; view.allRows = false; view.more = false; view.dayOpen = ''; view.dayLast = '';   // every visit starts at rest on the newest day
  rowOrder = null; orderScope = ''; freshKey = '';
  const on = (t, name, fn) => { t.addEventListener(name, fn); off.push(() => t.removeEventListener(name, fn)); };
  on(host, 'click', press);
  on(host, 'transitionrun', (e) => {
    if (e.propertyName === 'grid-template-rows' && e.target && e.target.classList && e.target.classList.contains('wk-fold')) movingFolds.add(e.target);
  });
  on(host, 'transitionend', (e) => {
    if (e.propertyName === 'grid-template-rows' && e.target && e.target.classList && e.target.classList.contains('wk-fold')) { movingFolds.delete(e.target); even(); }
  });
  on(host, 'transitioncancel', (e) => {
    if (e.propertyName === 'grid-template-rows' && e.target && e.target.classList && e.target.classList.contains('wk-fold')) { movingFolds.delete(e.target); even(); }
  });
  bars = wireBars(host, (target) => (target && target.hasAttribute('data-dl-stop') ? stopPop(data, Number(target.getAttribute('data-wk-i'))) : (barOf(target) || {}).b));
  off.push(() => { bars.off(); bars = null; });
  if (typeof ResizeObserver === 'function') {
    // paint() and even() change el's height; inside the observer callback the browser reports a ResizeObserver loop.
    let wait = 0;
    const seen = new ResizeObserver(() => {
      if (wait) return;
      wait = setTimeout(() => {
        wait = 0;
        const nextNarrow = isNarrowWidth(hostWidth(el));
        if (nextNarrow !== narrow) {
          narrow = nextNarrow;
          paint();
          return;
        }
        fitLetters(el);
        even();
      }, 0);
    });
    seen.observe(el);
    off.push(() => { seen.disconnect(); if (wait) { clearTimeout(wait); wait = 0; } });
  }
  off.push(wireSegmented(host, (id, b, group) => { if (group.getAttribute('data-kit-segmented') === 'wk-range') { view.range = id; closeDayProject(); load(); } }));
  off.push(wireTabs(host, (id, b, group) => { if (group.getAttribute('data-kit-tabs') === 'wk-day') pickDay(id); }));
  on(window, 'focus', lookAgain);
  on(document, CHANGED, lookAgain);
  on(document, 'visibilitychange', () => { if (isHidden()) looked(); else { seenAgain(); lookAgain(); } });
  on(window, 'pagehide', looked);
  since = ''; seenAgain();
  // An agent asked or something was written: the look at the agents, which knows a new save too (renderWork reads it).
  live = watchLive(paint, () => (ctx && ctx.look ? ctx.look() : null), ctx && ctx.begun);
  paint();
  load();
}
export function disposeWork() {
  if (settle) { clearTimeout(settle); settle = null; }
  for (const f of off) f();
  off = [];
  if (host) { closeAllListboxes(); looked(); }
  if (live) { live.stop(); live = null; }
  resetPictures();
  played = null;
  lastEven = '';
  narrow = false;
  movingFolds.clear();
  host = null; ctx = null; due = false; seq++;
}

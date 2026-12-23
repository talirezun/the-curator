/**
 * shared/tabs.js — THE ONE TAB BAR (v4.24.0) and SEGMENTED, the two pickers
 * that are not a menu. The menu picker is shared/listbox.js.
 *
 * ── tabs({ id, label, items, active, brain?, plain? }) → HTML ───────────
 *   id      a stable prefix: the tab of item `x` is `<id>-tab-x`, its panel
 *           `<id>-panel-x` (tabPanelAttrs() writes the panel's attributes).
 *   label   the tablist's accessible name.
 *   active  the selected item's id. If it names no tab, the first is selected.
 *   brain   'you' | 'team' | 'agents': the plate wears that brain's colour.
 *           Left out: the colour of the page around it, else the app's violet.
 *   plain   true: names only, no bar and no plate (Pro's week of saves).
 *   items   [{ id, label, icon?, state?, stateHtml?, need?, needWord?, count?,
 *              countHtml?, panelId? }]
 *     icon       a name of shared/icons.js.
 *     state      one short line under the name, what is there NOW ("1,270
 *                pages"); `stateHtml` is the same as TRUSTED markup (a sign,
 *                a gauge). One item with a state makes the bar LIVE: equal
 *                widths over the page, every tab two lines high.
 *     need       a whole number > 0: ◆ N in amber, only for something the
 *                person must do. `needWord` is read aloud ("choices wait").
 *     count      a grey figure (fmtCount). `countHtml`: TRUSTED markup instead.
 *     panelId    a panel that already has a DOM id of its own; becomes the
 *                tab's aria-controls; default `<id>-panel-<item>`.
 *
 * ARIA: role="tablist" > role="tab" buttons, aria-selected, aria-controls,
 * ROVING tabindex. wireTabs() moves with ←/→ (wrapping), Home and End, and
 * ACTIVATES on move (the WAI-ARIA "automatic activation" model).
 *
 * ── THE PLATE ───────────────────────────────────────────────────────────
 * At rest the plate is the chosen tab's own ::before (tabs.css): nothing is
 * measured, a resize or a repaint cannot misplace it. On a press wireTabs()
 * lets it glide there from the tab it left, with the Web Animations API, so no
 * attribute changes (a page that compares its markup sees none) and a page
 * that repaints the strip while the plate is on its way sees it go on from
 * where it is. The part below comes in softly. Reduced motion: at once.
 *
 * ── patchTabs(root, opts) ───────────────────────────────────────────────
 * The same opts as tabs(): puts new states, needs and counts into the strip
 * that is on the screen, in place; the tabs keep their nodes and their focus.
 * → true when it could (the same tabs in the same order), else false.
 *
 * ── segmented({ id, label, items, active }) → HTML ──────────────────────────
 * 2–4 choices of ONE setting (fewer or more THROWS: one choice is a label,
 * five is a menu — use listbox.js). role="radiogroup" > role="radio" buttons,
 * aria-checked, roving tabindex; wireSegmented() moves and selects with the
 * arrow keys, Home and End.
 *
 * DOM-free at import; the wire functions touch only the root they are given.
 */

import { fmtCount } from './format.js';
import { icon } from './icons.js';
import { count as countMark } from './labels.js';
import { reducedMotion, tokenMs, tokenEase } from './row-motion.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
// A strip's own id starts with a letter (it prefixes DOM ids); an ITEM's id
// may start with a digit ("200k"), since it only ever follows that prefix.
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const ITEM_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
function checkId(what, v) {
  const re = / item$/.test(what) ? ITEM_RE : ID_RE;
  if (typeof v !== 'string' || !re.test(v)) throw new Error(what + ': "' + v + '" is not a valid id');
  return v;
}

const isLive = (t) => typeof t.state === 'string' || typeof t.stateHtml === 'string';

/** What stands inside one tab: sign, name, need or count, and its state. */
function tabInner(t, live) {
  const n = Number.isInteger(t.need) && t.need > 0
    ? countMark(t.need, { need: true, label: t.needWord })
    : typeof t.countHtml === 'string' && t.countHtml ? t.countHtml
      : t.count !== undefined && t.count !== null ? '<span class="kit-tab-count">' + fmtCount(t.count) + '</span>' : '';
  return (t.icon ? '<span class="kit-tab-ic">' + icon(t.icon, { size: 18 }) + '</span>' : '')
    + '<span class="kit-tab-label">' + escapeHtml(t.label) + '</span>' + n
    + (live ? '<span class="kit-tab-state">' + (typeof t.stateHtml === 'string' ? t.stateHtml : escapeHtml(t.state || '')) + '</span>' : '');
}

export function tabs(o) {
  const opts = o || {};
  const id = checkId('tabs', opts.id);
  const drawn = (Array.isArray(opts.items) ? opts.items : []).filter(Boolean);
  if (!drawn.length) return '';
  const sel = drawn.some((t) => t.id === opts.active) ? opts.active : drawn[0].id;
  const live = opts.plain !== true && drawn.some(isLive);
  const btns = drawn.map((t) => {
    const tid = checkId('tabs item', t.id);
    const on = tid === sel;
    const controls = typeof t.panelId === 'string' && ID_RE.test(t.panelId) ? t.panelId : id + '-panel-' + tid;
    return '<button type="button" role="tab" class="kit-tab' + (on ? ' is-active' : '') + '"' +
      ' id="' + id + '-tab-' + tid + '" aria-controls="' + controls + '"' +
      ' aria-selected="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '"' +
      ' data-kit-tab="' + tid + '">' + tabInner(t, live) + '</button>';
  }).join('');
  return '<div class="kit-tabs' + (opts.plain === true ? ' kit-tabs-plain' : ' kit-tabs-bar') + (live ? ' kit-tabs-live' : '') + '" role="tablist" data-kit-tabs="' + id + '"' +
    (['you', 'team', 'agents'].includes(opts.brain) ? ' data-brain="' + opts.brain + '"' : '') +
    (opts.label ? ' aria-label="' + escapeHtml(opts.label) + '"' : '') + '>' + btns + '</div>';
}

/** New states, needs and counts in the strip that is on the screen, in place. */
export function patchTabs(root, o) {
  const opts = o || {};
  const id = checkId('patchTabs', opts.id);
  const strip = root && root.querySelector ? root.querySelector('[data-kit-tabs="' + id + '"]') : null;
  const items = (Array.isArray(opts.items) ? opts.items : []).filter(Boolean);
  const btns = strip ? Array.prototype.slice.call(strip.querySelectorAll('[data-kit-tab]')) : [];
  const live = opts.plain !== true && items.some(isLive);
  if (!btns.length || btns.length !== items.length || live !== strip.classList.contains('kit-tabs-live')
    || btns.some((b, i) => b.getAttribute('data-kit-tab') !== items[i].id)) return false;
  btns.forEach((b, i) => {
    const html = tabInner(items[i], live);
    if (drawnInner.get(b) === html) return;
    drawnInner.set(b, html);
    b.innerHTML = html;
  });
  return true;
}
const drawnInner = new WeakMap();

/** The attributes of the panel a tab controls (leading space). */
export function tabPanelAttrs(id, tabId) {
  checkId('tabPanelAttrs', id); checkId('tabPanelAttrs item', tabId);
  return ' role="tabpanel" id="' + id + '-panel-' + tabId + '" aria-labelledby="' + id + '-tab-' + tabId + '" tabindex="0"';
}

/** Where a key moves in a strip of `count`, from `index`; null = not ours. */
export function nextIndex(count, index, key) {
  if (!(count > 0)) return null;
  switch (key) {
    case 'ArrowRight': case 'ArrowDown': return (index + 1) % count;
    case 'ArrowLeft': case 'ArrowUp': return (index - 1 + count) % count;
    case 'Home': return 0;
    case 'End': return count - 1;
    default: return null;
  }
}

/** Shared roving wiring for a tablist or a radiogroup. */
function wireRoving(root, groupSel, itemSel, idAttr, stateAttr, onChange, moved) {
  if (!root || typeof root.addEventListener !== 'function') return () => {};
  const select = (group, btn, focus) => {
    const all = Array.prototype.slice.call(group.querySelectorAll(itemSel));
    const from = all.find((b) => b.getAttribute(stateAttr) === 'true');
    for (const b of all) {
      const on = b === btn;
      b.setAttribute(stateAttr, on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
      if (b.classList) b.classList.toggle('is-active', on);
    }
    if (focus && typeof btn.focus === 'function') btn.focus();
    if (moved) moved.leave(group, from, btn);
    if (typeof onChange === 'function') onChange(btn.getAttribute(idAttr), btn, group);
    if (moved) moved.arrive(btn);
  };
  const click = (e) => {
    const btn = e && e.target && e.target.closest ? e.target.closest(itemSel) : null;
    const group = btn && btn.closest ? btn.closest(groupSel) : null;
    if (!btn || !group) return;
    if (btn.getAttribute(stateAttr) === 'true') return;
    select(group, btn, false);
  };
  const key = (e) => {
    const btn = e && e.target && e.target.closest ? e.target.closest(itemSel) : null;
    const group = btn && btn.closest ? btn.closest(groupSel) : null;
    if (!btn || !group) return;
    const all = Array.prototype.slice.call(group.querySelectorAll(itemSel));
    const to = nextIndex(all.length, all.indexOf(btn), e.key);
    if (to === null) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    select(group, all[to], true);
  };
  root.addEventListener('click', click);
  root.addEventListener('keydown', key);
  return () => { root.removeEventListener('click', click); root.removeEventListener('keydown', key); };
}

// ── the plate on its way ──────────────────────────────────────────────────
const PLATE_MS = '--dur-slower';
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
/** The glide that runs now: { strip id, tab id, from: { x, w }, at }. */
let glide = null;

const canMove = (el) => !!el && typeof el.animate === 'function' && !reducedMotion();
/** Let the plate of `tab` go on its way from where it was. */
function playPlate(tab) {
  const ms = tokenMs(PLATE_MS, 400);
  const gone = now() - glide.at;
  if (!canMove(tab) || !(ms > 0) || gone >= ms) return;
  try {
    const run = tab.animate([
      { transform: 'translateX(' + (glide.from.x - tab.offsetLeft) + 'px)', width: glide.from.w + 'px' },
      { transform: 'none', width: tab.offsetWidth + 'px' },
    ], { duration: ms, easing: tokenEase('--ease-in-out'), pseudoElement: '::before' });
    run.currentTime = gone;
  } catch { /* an engine without pseudo-element animations: the plate stands at once */ }
}
const plate = {
  leave(group, from, btn) {
    glide = null;
    if (!from || from === btn || !group.classList || !group.classList.contains('kit-tabs-bar') || !Number.isFinite(from.offsetLeft)) return;
    glide = { strip: group.getAttribute('data-kit-tabs'), tab: btn.getAttribute('data-kit-tab'), from: { x: from.offsetLeft, w: from.offsetWidth }, at: now() };
    playPlate(btn);
  },
  /** The part below comes in softly, once, after the page drew it. */
  arrive(btn) {
    const panel = glide && typeof document !== 'undefined' && document.getElementById ? document.getElementById(btn.getAttribute('aria-controls')) : null;
    if (!canMove(panel)) return;
    const ms = tokenMs('--dur-slow', 240);
    if (ms > 0) panel.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: ms, easing: tokenEase() });
  },
  /** A strip that was painted again while its plate was on the way. */
  resume(root) {
    if (!glide || !root.querySelector) return;
    const tab = root.querySelector('[data-kit-tabs="' + glide.strip + '"] [data-kit-tab="' + glide.tab + '"][aria-selected="true"]');
    if (tab && !(tab.getAnimations && tab.getAnimations({ subtree: true }).length)) playPlate(tab);
  },
};

/** onChange(tabId, tabEl, tablistEl). Returns an unwire function. */
export function wireTabs(root, onChange) {
  if (root) plate.resume(root);
  return wireRoving(root, '[role="tablist"]', '[role="tab"]', 'data-kit-tab', 'aria-selected', onChange, plate);
}

export function segmented(o) {
  const opts = o || {};
  const id = checkId('segmented', opts.id);
  const items = Array.isArray(opts.items) ? opts.items : [];
  if (items.length < 2 || items.length > 4) {
    throw new Error('segmented: 2–4 choices (got ' + items.length + '); use shared/listbox.js for more');
  }
  const sel = items.some((t) => t.id === opts.active) ? opts.active : items[0].id;
  const btns = items.map((t) => {
    const tid = checkId('segmented item', t.id);
    const on = tid === sel;
    return '<button type="button" role="radio" class="kit-seg-opt' + (on ? ' is-active' : '') + '"' +
      ' aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '"' +
      ' data-kit-seg="' + tid + '">' + escapeHtml(t.label) + '</button>';
  }).join('');
  return '<div class="kit-seg" role="radiogroup" data-kit-segmented="' + id + '"' +
    (opts.label ? ' aria-label="' + escapeHtml(opts.label) + '"' : '') + '>' + btns + '</div>';
}

/** onChange(choiceId, buttonEl, groupEl). Returns an unwire function. */
export function wireSegmented(root, onChange) {
  return wireRoving(root, '[role="radiogroup"]', '[role="radio"]', 'data-kit-seg', 'aria-checked', onChange);
}

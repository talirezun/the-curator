// views/projects/day/wire.js — THE DAY VIEW, opened and pressed (v4.24.1). Loaded at the first press (door.js).
//
// It is the app's one right-side reader, wider. It reads GET …/handoff-days once when it opens and for each other day,
// …/handoff-text for the handoff chosen, …/handoff-search 250 ms after the last key; it looks again when the person comes
// back to the window or something changed here. No timer of its own, nothing read before the press.
//
// KEYS: ↑ ↓ a handoff, ← → a day, / the search, Esc empties the search and then closes. A field keeps its own arrows.
import { currentMountToken, isCurrentReader, openReader, closeReader } from '../../../app.js';
import { patchInPlace } from '../../../shared/morph.js';
import { wireSegmented } from '../../../shared/tabs.js';
import { CHANGED } from '../../../shared/changed.js';
import { isHidden } from '../../../shared/while-visible.js';
import { keyOf, pickRow, dayBeside } from './model.js';
import { dayViewHtml } from './page.js';
import { pageOf, openProjectAt } from './door.js';

/** How long the search waits after the last key. */
export const FIND_MS = 250;
let S = null;
let bound = false;
const root = () => document.getElementById('reader-root');
const host = () => { const r = root(); return r ? r.querySelector('.reader-scrim:not(.reader-closing) .hd') : null; };
const live = (s) => S === s && isCurrentReader(s.epoch);
const url = (s, what, q) => '/api/memory/' + encodeURIComponent(s.domain) + '/' + encodeURIComponent(s.project) + '/' + what + '?' + new URLSearchParams(q);
async function ask(address, words) {
  try {
    const r = await fetch(address, { headers: { Accept: 'application/json' } });
    const j = await r.json();
    return r.ok && j && j.ok === true ? j : { error: (j && j.error) || words };
  } catch { return { error: words }; }
}

const view = (s) => dayViewHtml({ ...s, now: Date.now(), page: pageOf(s.domain, s.project), text: s.texts.get(s.sel) || null });

function paint(s) {
  if (!live(s)) return;
  const was = host(); if (!was) return;
  const box = document.createElement('div');
  box.innerHTML = view(s);
  const text = was.querySelector('#hd-text'); const shown = text && text.getAttribute('data-shown');
  patchInPlace(was, box.firstElementChild);
  keepDayInSight(s, was);
  // Another handoff starts at its first line; the same one, read again, stays where it is.
  if (text) { if (shown !== s.sel + s.whole) text.scrollTop = 0; text.setAttribute('data-shown', s.sel + s.whole); if (s.q) markText(text.querySelector('.hd-body'), s.q); }
}
/** Where the days are wider than their place, the chosen one is moved into sight when it, or the choice of days, changed. */
function keepDayInSight(s, h) {
  const box = h.querySelector('.hd-days'); const on = box && box.querySelector('.hd-day.is-current'); if (!on) return;
  const k = on.getAttribute('data-hd-day') + box.childElementCount; if (s.inSight === k) return;   // kept here: a patch takes an attribute of ours away
  s.inSight = k;
  const a = box.getBoundingClientRect(); const b = on.getBoundingClientRect();
  if (b.left < a.left + 20 || b.right > a.right - 20) box.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
}
/** The searched word inside the drawn text: over its text only, so no mark can cut a tag. */
function markText(el, q) {
  if (!el) return;
  for (const m of el.querySelectorAll('mark[data-hd]')) { const p = m.parentNode; m.replaceWith(document.createTextNode(m.textContent)); p.normalize(); }
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  const w = q.toLowerCase();
  for (const n of nodes) {
    let rest = n;
    for (let i = rest.data.toLowerCase().indexOf(w); i >= 0 && rest.data.toLowerCase().length === rest.data.length; i = rest.data.toLowerCase().indexOf(w)) {
      const hit = rest.splitText(i); rest = hit.splitText(w.length);
      const m = document.createElement('mark'); m.setAttribute('data-hd', ''); hit.replaceWith(m); m.append(hit);
    }
  }
}
const rowsOf = (s) => (s.q && s.found && s.found.rows ? s.found.rows : (s.data && s.data.rows) || []);
function focusRow(s) {
  const el = host() && [...host().querySelectorAll('[data-hd-item][role="option"]')].find((x) => x.getAttribute('data-hd-item') === s.sel);
  if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); }
}

async function readText(s, again) {
  const r = rowsOf(s).find((x) => keyOf(x) === s.sel) || s.row; const k = s.sel;
  if (!r || (s.texts.has(k) && !again)) return;
  if (r.plan !== null) { s.texts.set(k, { row: r, text: null, next: null }); paint(s); return; }
  const got = await ask(url(s, 'handoff-text', { stream: r.stream, computer: r.machine, at: r.at }), 'The Curator could not read this handoff just now.');
  if (!live(s)) return;
  s.texts.set(k, got);
  if (s.sel === k) paint(s);
}
function choose(s, r, { focus = true, open = false, keepWhole = false } = {}) {
  if (!r) return;
  s.sel = keyOf(r); s.row = r; if (!keepWhole) s.whole = false; if (open) s.read = true;
  paint(s);
  if (focus) focusRow(s);
  readText(s);
  if (s.q) dayOfFound(s);
}
/** A found handoff stands on its own day: the head and the days follow it, the list stays what was found. */
async function dayOfFound(s) {
  const day = localDay(s.row.at); const mine = ++s.seq;
  if (!s.data || s.data.day === day) return;
  const d = await ask(url(s, 'handoff-days', { day }), '');
  if (live(s) && mine === s.seq && s.q && !d.error) { s.data = d; paint(s); }
}
/** Read a day (none: the newest) and stand on a row of it. */
async function goDay(s, day, want, { focus = true, quiet = false } = {}) {
  const mine = ++s.seq; if (!quiet) s.going = mine;
  const d = await ask(url(s, 'handoff-days', day ? { day } : {}), 'The Curator could not read the handoffs just now.');
  if (!live(s) || mine !== s.seq) return;
  if (!quiet) s.going = 0;
  if (d.error) { if (!quiet || !s.data) s.error = d.error; paint(s); return; }
  s.error = null; s.data = d;
  if (quiet) {
    // Read again: what is chosen stays chosen while it is there; a text that went or came is asked for anew.
    const now = d.rows.find((r) => keyOf(r) === s.sel);
    for (const k of [...s.texts.keys()]) if (k !== s.sel) s.texts.delete(k);   // the others are asked for when one comes to them
    if (!s.q) {
      if (!now) { choose(s, pickRow(d.rows), { focus: false }); return; }
      const moved = s.row && (now.from !== s.row.from || now.latest !== s.row.latest || now.from === 'kept'); s.row = now;   // a kept text may have been edited in its file
      if (moved) { readText(s, true); return; }   // drawn when its text is here: until then what one reads stays
    }
    paint(s); readText(s); return;
  }
  choose(s, pickRow(d.rows, want), { focus, keepWhole: !!(want && want.whole) });
  if (!d.rows.length) paint(s);
  if (s.again) { s.again = false; look(); }
}
function clearSearch(s) { s.q = ''; s.typed = ''; s.found = null; const q = document.getElementById('hd-q'); if (q) q.value = ''; clearTimeout(s.wait); s.asked = ''; }
async function find(s) {
  const q = s.typed;
  const got = await ask(url(s, 'handoff-search', { q }), 'The Curator could not search just now.');
  if (!live(s) || s.typed !== q) return;
  s.q = q; s.found = got.error ? { error: got.error, rows: [] } : got;
  const r = s.found.rows.find((x) => keyOf(x) === s.sel) || s.found.rows[0];
  if (r) choose(s, r, { focus: false }); else paint(s);
}

/** Open it. `o`: { day, at, stream, machine } of the handoff to stand on, `back`: the press's id. */
export function openDays(domain, project, o = {}) {
  const s = { domain, project, back: o.back, token: currentMountToken(), data: null, error: null, sel: '', row: null, texts: new Map(), q: '', typed: '', found: null, whole: o.whole === true, range: '30', read: !!o.at, seq: 0, epoch: 0 };
  S = s;
  s.epoch = openReader({ slug: '', title: 'Handoffs of ' + project, bodyHtml: view(s), hideBacklinks: true, returnFocusTo: o.back, drawer: { headHtml: '', footHtml: '', brain: 'agents', view: 'day' } }, s.token);
  if (s.epoch === -1) { S = null; return Promise.resolve(); }
  bind();
  wireSegmented(host(), (id) => { if (!live(s)) return; s.range = id; paint(s); });
  return goDay(s, o.day || (o.at ? localDay(o.at) : undefined), o);
}

function press(e) {
  const s = S; const h = host(); if (!s || !live(s) || !h || !h.contains(e.target)) return;
  const at = (sel) => { const b = e.target.closest(sel); return b && h.contains(b) ? b : null; };
  const day = at('[data-hd-day]'); const row = at('[data-hd-item]'); const act = at('[data-hd-act]');
  if (day) { const to = day.getAttribute('data-hd-day'); const id = day.id; if (to) { clearSearch(s); s.read = false; goDay(s, to, null, { focus: false }).then(() => { if (live(s)) refocus(id); }); } return; }
  if (row) {
    const k = row.getAttribute('data-hd-item');
    const r = rowsOf(s).find((x) => keyOf(x) === k);
    if (r) { choose(s, r, { open: true }); return; }
    const t = s.texts.get(s.sel); const n = t && t.next;   // the one that replaced it may stand on another day
    if (n) { clearSearch(s); s.read = true; goDay(s, localDay(n.at), n); }
    return;
  }
  if (!act) return;
  const page = pageOf(s.domain, s.project); const r = s.row;
  switch (act.getAttribute('data-hd-act')) {
    case 'again': s.error = null; paint(s); goDay(s, s.data && s.data.day); return;
    case 'find-again': find(s); return;
    case 'text-again': s.texts.delete(s.sel); paint(s); readText(s); return;
    case 'whole': s.whole = !s.whole; paint(s); return;
    case 'list': s.read = false; paint(s); focusRow(s); return;
    case 'latest': clearSearch(s); s.read = true; goLatest(s); return;
    case 'tasks': closeReader(); page.tasksAt(r.at); return;
    case 'delete': closeReader(); page.remove(r.stream, !r.latest); return;
    case 'older': page.openOlder(s.back); return;
    case 'reveal': reveal(s); return;
    case 'project': closeReader(); openProjectAt(s.domain, s.project); return;
    default:
  }
}
/** Show in Finder: the server opens the folder of this project (this day's file marked); a refusal stands beside the button. */
async function reveal(s) {
  let j = null;
  try { const r = await fetch('/api/memory/' + encodeURIComponent(s.domain) + '/' + encodeURIComponent(s.project) + '/handoffs/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s.data && s.data.day ? { day: s.data.day } : {}) }); j = await r.json(); } catch { j = null; }
  if (!live(s)) return;
  s.revealError = j && j.ok ? '' : (j && j.error) || 'The folder could not be opened.';
  paint(s);
}
/** The newest day whose first handoff is the latest one: a newer day may hold plans only. */
async function goLatest(s) {
  await goDay(s, undefined, null);
  while (live(s) && s.data && !s.data.rows.some((r) => r.latest) && dayBeside(s.data, -1)) await goDay(s, dayBeside(s.data, -1), null);
}
const localDay = (at) => { const d = new Date(at); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/** The press at the end of the days switched itself off: focus goes to the day's name, never to the page behind. */
function refocus(id) {
  const b = id ? document.getElementById(id) : null;
  if (b && !b.disabled) { b.focus({ preventScroll: true }); return; }
  const a = document.activeElement; if (a && host() && host().contains(a) && !a.disabled) return;
  const t = document.getElementById('kit-drawer-title'); if (t) t.focus({ preventScroll: true });
}

function key(e) {
  const s = S; const h = host(); if (!s || !live(s) || !h || e.metaKey || e.ctrlKey || e.altKey) return;
  const el = document.activeElement; const field = el && el.id === 'hd-q';
  if (el && el !== document.body && !h.contains(el) && !(root() && root().contains(el))) return;
  if (el && !field && /^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.key === 'Escape' && (s.q || s.typed)) { stop(); clearSearch(s); goDay(s, s.row ? localDay(s.row.at) : undefined, s.row); return; }
  if (e.key === '/' && !field) { stop(); document.getElementById('hd-q').focus(); return; }
  // The text scrolls by its own keys once it has the focus; the choice of days has its own arrows.
  if (el && (el.id === 'hd-text' || (el.closest && el.closest('[role="radiogroup"]')))) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const list = rowsOf(s); const to = list[list.findIndex((r) => keyOf(r) === s.sel) + (e.key === 'ArrowDown' ? 1 : -1)];
    stop(); if (to) choose(s, to, { focus: !field }); if (field) { const on = h.querySelector('[data-hd-item][aria-selected="true"]'); if (on) on.scrollIntoView({ block: 'nearest' }); }
  } else if (!field && !s.q && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && s.data) {
    const to = dayBeside(s.data, e.key === 'ArrowLeft' ? -1 : 1);
    stop(); if (to) goDay(s, to, null);
  }
}
function typed(e) {
  const s = S; if (!s || !live(s) || !e.target || e.target.id !== 'hd-q') return;
  s.typed = e.target.value.trim(); clearTimeout(s.wait);
  if (s.typed.length < 2) { if (s.q) { s.q = ''; s.found = null; goDay(s, s.row ? localDay(s.row.at) : undefined, s.row, { focus: false }); } return; }
  s.wait = setTimeout(() => find(s), FIND_MS);
}
function look() { const s = S; if (s && live(s) && !isHidden() && s.data) { if (s.going === s.seq) s.again = true; else goDay(s, s.data.day, null, { focus: false, quiet: true }); } }
function bind() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', press);
  document.addEventListener('keydown', key, true);
  document.addEventListener('input', typed);
  window.addEventListener('focus', look);
  document.addEventListener(CHANGED, look);
  document.addEventListener('curator:day-page', () => { if (S && live(S)) paint(S); });
  window.addEventListener('resize', () => { if (S && live(S)) paint(S); });
}

// views/projects/tasks-wire.js — THE TASKS TAB's reads and motion (v4.18.0,
// contract §6/§7). views/memory.js owns the page; this module owns:
//
//   createTasksStore(o)   GET /api/memory/:domain/:project/tasks, cached per
//                         project; re-read on a Setup change (the Orchestrate
//                         flow just turned it on or off), when the window comes
//                         back, and every 30 s while the page is VISIBLE and
//                         the tab is on screen — never in the background.
//                         A project the route does not know (404) reads as
//                         "off": the tab stays Handoffs.
//                         v4.20.0 (F58): when a page opens (`visit`) and when
//                         the window comes back, and only while a task waits
//                         for a merge, it has the server ask GitHub once. The
//                         page is drawn first; the 30 s tick never asks.
//   createBoardFlip()     the Board's ONE authored motion (picture 04): a card
//                         whose column changed slides from where it was (FLIP,
//                         500 ms, compositor only). No motion under
//                         prefers-reduced-motion; no motion without a change.
//   openTaskPr(url)       a pull request opens in the person's own browser
//                         (desktop/main.js turns window.open into openExternal).
//
// Reads only. The app never writes SPEC.md or a task (contract §11).

import { safeHref } from '../../shared/button.js';
import { tellChanged } from '../../shared/changed.js';

export const TASKS_REFRESH_MS = 30000;
const SETUP_CHANGED = 'curator:setup-changed';

/** The route of one project's Tasks (contract §6). */
export function tasksPath(domain, project) {
  return '/api/memory/' + encodeURIComponent(String(domain || '')) + '/' + encodeURIComponent(String(project || '')) + '/tasks';
}
const keyOf = (d, p) => String(d || '') + '\n' + String(p || '');

/** The route that asks GitHub about this project's pull requests (v4.20.0, F58). */
export const pullCheckPath = (domain, project) => tasksPath(domain, project) + '/github';

/**
 * The route's answer → on / off / error. A project the route does not know
 * (404) is "off" (the tab stays Handoffs); an answer that is not the route's
 * JSON is an error, never a silent "off".
 */
export function readTasksAnswer(status, json) {
  if (!json || typeof json !== 'object') return { kind: 'error', error: 'This project’s Tasks could not be read.' };
  if (json.ok === false) return status === 404 ? { kind: 'off', data: { ok: true, on: false } } : { kind: 'error', error: String(json.error || json.message || 'This project’s Tasks could not be read.') };
  return { kind: json.on === true ? 'on' : 'off', data: json };
}

/**
 * o = { fetchImpl?, onChange(domain, project), wanted() → {domain, project}|null, now? }
 * → { get, ensure, forget, handoff, stop }
 */
export function createTasksStore(o = {}) {
  // Looked up at each call (never bound at import), so the page's fetch is the one used.
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? (...a) => globalThis.fetch(...a) : null);
  const cache = new Map();          // key → { status, data, error, at, inflight }
  const texts = new Map();          // key + agent + saved → { text, error, inflight }
  const changed = (d, p) => { try { if (typeof o.onChange === 'function') o.onChange(d, p); } catch { /* a paint failure is the page's */ } };
  const clock = () => (typeof o.now === 'function' ? o.now() : Date.now());

  async function read(d, p) {
    const k = keyOf(d, p);
    const e = cache.get(k) || { status: 'idle', data: null, error: null, at: 0 };
    if (e.inflight) return e.inflight;
    e.status = e.data ? e.status : 'loading';
    const run = (async () => {
      let status = 0; let json = null;
      try {
        const res = await fetchImpl(tasksPath(d, p), { headers: { Accept: 'application/json' } });
        status = res.status;
        json = await res.json().catch(() => null);
      } catch (err) {
        e.status = e.data ? e.status : 'error';
        e.error = 'This project’s Tasks could not be read just now.';
        e.at = clock();   // or the repaint below asks again at once, for ever, while no server answers
        return e;
      }
      const a = readTasksAnswer(status, json);
      if (a.kind === 'error') { e.error = a.error; if (!e.data) e.status = 'error'; }
      else { e.data = a.data; e.error = null; e.status = a.kind; if (newsOut(k, a.data)) look = k; }
      e.at = clock();
      return e;
    })();
    e.inflight = run;
    cache.set(k, e);
    try { await run; } finally { e.inflight = null; }
    changed(d, p);
    askPulls(d, p);
    return e;
  }

  // F58: ONE question per look. `look` = the project whose page was opened, or
  // whose window came back, and that was not asked about since. It is spent by
  // the first reading that can answer "does a task wait for a merge?".
  let look = null;
  let visited = null;
  let asking = false;
  // v4.27.0: what the agents last reported of work in the cloud. News of it is a reason to look once more, or a page
  // that stays open beside the agent would go on with the agents' word; the 30 s tick by itself still never asks.
  const saidOut = new Map();
  const newsOut = (k, data) => {
    const items = data && data.passReport && Array.isArray(data.passReport.items) ? data.passReport.items : [];
    const is = JSON.stringify(items.map((x) => [x.id, x.task, x.place, x.sentAt, x.takenAt, x.open]));
    const was = saidOut.get(k);
    saidOut.set(k, is);
    return was !== undefined && was !== is;
  };
  function askPulls(d, p) {
    const k = keyOf(d, p);
    const e = cache.get(k);
    if (look !== k || asking || !e || e.inflight || !e.data || !visible()) return;
    look = null;
    if (e.error || !e.data.github || e.data.github.ask !== true) return;
    asking = true;
    fetchImpl(pullCheckPath(d, p), { method: 'POST', headers: { Accept: 'application/json' } }).then((r) => r.json())
      .then((j) => {
        if (j && j.ok === true && j.changed === true) { tellChanged(); return api.refresh(d, p); }
        return null;
      }).catch(() => { /* the page stays as it is */ })
      .then(() => { asking = false; const w = wantedNow(); if (look && w && look === keyOf(w.domain, w.project)) askPulls(w.domain, w.project); });
  }

  const api = {
    /** The cached reading (never fetches). */
    get(d, p) { return cache.get(keyOf(d, p)) || null; },
    /** Fetch when never read, or older than `maxAge` (default: the refresh), or `force`. `visit`: the page's mount, so an opened page is told from a repaint. */
    ensure(d, p, opts = {}) {
      if (!d || !p || !fetchImpl) return;
      if (opts.visit !== undefined) { const v = opts.visit + '\n' + keyOf(d, p); if (v !== visited) { visited = v; look = keyOf(d, p); } }
      const e = cache.get(keyOf(d, p));
      const age = e ? clock() - e.at : Infinity;
      const max = Number.isFinite(opts.maxAge) ? opts.maxAge : TASKS_REFRESH_MS;
      if (!e || opts.force === true || (!e.inflight && age > max)) read(d, p).catch(() => {});
      else askPulls(d, p);
    },
    /** Read now, whatever is cached (a press changed it). → true when the route answered. */
    async refresh(d, p) {
      const was = cache.get(keyOf(d, p));
      if (was && was.inflight) await was.inflight;   // one that left before the press does not know of it
      const e = await read(d, p);
      return !e.error;
    },
    forget(d, p) { cache.delete(keyOf(d, p)); },
    /**
     * The full text of a task's latest handoff — THAT save (`<scope>/<machine>`
     * at `saved`), read through A1's route
     * GET …/handoff?stream=<scope>&computer=<machine>&at=<saved>; `saved` keys
     * the cache, so a newer save is read again. A save whose text is no longer
     * kept answers its headline only (no text). → { text?, error?, waiting? }
     */
    handoff(d, p, agent, saved) {
      const m = /^([^/\s]+)\/([^/\s]+)$/.exec(String(agent || ''));
      if (!m || !fetchImpl || !saved) return null;
      const k = keyOf(d, p) + '\n' + agent + '\n' + String(saved || '');
      const hit = texts.get(k);
      if (hit) return hit;
      const e = { waiting: true };
      texts.set(k, e);
      const url = '/api/memory/' + encodeURIComponent(d) + '/' + encodeURIComponent(p) + '/handoff?stream=' + encodeURIComponent(m[1])
        + '&computer=' + encodeURIComponent(m[2]) + '&at=' + encodeURIComponent(String(saved));
      fetchImpl(url, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((j) => {
        e.waiting = false;
        if (j && j.ok === true) { if (typeof j.text === 'string') e.text = j.text; }
        else e.error = 'This handoff could not be read.';
      }).catch(() => { e.waiting = false; e.error = 'This handoff could not be read.'; }).then(() => changed(d, p));
      return e;
    },
    stop() { if (timer) clearInterval(timer); timer = null; if (onSetup && typeof document !== 'undefined') { document.removeEventListener(SETUP_CHANGED, onSetup); document.removeEventListener('visibilitychange', onVisible); } if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('focus', onVisible); },
  };

  // Re-read: a Setup change, the window coming back, and a 30 s tick while visible.
  const wantedNow = () => { try { return typeof o.wanted === 'function' ? o.wanted() : null; } catch { return null; } };
  const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
  let timer = null;
  let onSetup = null;
  const onVisible = () => { const w = wantedNow(); if (w && visible()) { look = keyOf(w.domain, w.project); api.ensure(w.domain, w.project, { maxAge: 2000 }); } };
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    onSetup = () => { const w = wantedNow(); if (w) api.ensure(w.domain, w.project, { force: true }); };
    document.addEventListener(SETUP_CHANGED, onSetup);
    document.addEventListener('visibilitychange', onVisible);
    // Coming back from the browser beside the app fires no visibilitychange.
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('focus', onVisible);
  }
  // The 30 s tick starts with the first read (never at import: a module that
  // only imports the page must not keep a process alive), and never holds one.
  const startTick = () => {
    if (timer || o.poll === false || typeof setInterval !== 'function' || typeof document === 'undefined') return;
    timer = setInterval(() => { const w = wantedNow(); if (w && visible()) api.ensure(w.domain, w.project, { maxAge: TASKS_REFRESH_MS - 1000 }); }, TASKS_REFRESH_MS);
    if (timer && typeof timer.unref === 'function') timer.unref();
  };
  const ensure0 = api.ensure;
  api.ensure = (d, p, opts) => { startTick(); return ensure0(d, p, opts); };
  return api;
}

/** A pull request: only an http(s) address, in the person's own browser. */
export function openTaskPr(url, ref, onNoted) {
  const href = safeHref(url);
  if (!href || !/^https?:\/\//i.test(href) || typeof window === 'undefined' || typeof window.open !== 'function') return false;
  window.open(href, '_blank', 'noopener,noreferrer');
  if (ref && typeof ref === 'object' && ref.domain && ref.project && ref.task && typeof globalThis.fetch === 'function') {
    globalThis.fetch('/api/needs/opened', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ domain: ref.domain, project: ref.project, task: ref.task, ...(ref.asks === true ? { asks: true } : {}) }),
    }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j && j.ok === true && j.noted === true && typeof onNoted === 'function') onNoted();
    }).catch(() => {});
  }
  return true;
}

/** Does the person ask for less motion? */
export function reducedMotion() {
  try { return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/**
 * THE BOARD'S FLIP (picture 04, "T-006 slides from In progress to In
 * review"): after each paint, `after(root)` compares every card with where it
 * stood at the last paint; a card whose COLUMN changed plays one 500 ms slide
 * from its old place (Web Animations; transform only). Positions are relative
 * to the board, so a scroll is not a move.
 */
export const FLIP_MS = 500;
export function createBoardFlip() {
  let last = null;   // Map id → { col, x, y }
  const snap = (board) => {
    const out = new Map();
    const b = board.getBoundingClientRect();
    board.querySelectorAll('[data-task][data-col]').forEach((el) => {
      const r = el.getBoundingClientRect();
      out.set(el.getAttribute('data-task'), { col: el.getAttribute('data-col'), x: r.left - b.left, y: r.top - b.top, el });
    });
    return out;
  };
  return {
    after(root) {
      const board = root && typeof root.querySelector === 'function' ? root.querySelector('[data-prj-board]') : null;
      if (!board || typeof board.getBoundingClientRect !== 'function') { last = null; return 0; }
      const now = snap(board);
      let moved = 0;
      if (last && !reducedMotion()) {
        for (const [id, n] of now) {
          const p = last.get(id);
          if (!p || p.col === n.col || typeof n.el.animate !== 'function') continue;
          const dx = p.x - n.x; const dy = p.y - n.y;
          if (!dx && !dy) continue;
          n.el.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }],
            { duration: FLIP_MS, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
          moved++;
        }
      }
      for (const v of now.values()) delete v.el;
      last = now;
      return moved;
    },
    reset() { last = null; },
  };
}

// ═══ THE PANEL (v4.20.0, F55): the plan's history, and the page's own presses ═══

/** The board at a time (GET …/plan-at) and every save (the moments one can step to). */
export const planAtPath = (d, p, at) => '/api/memory/' + encodeURIComponent(String(d || '')) + '/' + encodeURIComponent(String(p || '')) + '/plan-at?at=' + encodeURIComponent(at);
/** The whole plan's text, to read (v4.21.1, P9). */
export const planPath = (d, p) => '/api/memory/' + encodeURIComponent(String(d || '')) + '/' + encodeURIComponent(String(p || '')) + '/plan';
const everySavePath = (d, p) => '/api/memory/' + encodeURIComponent(String(d || '')) + '/' + encodeURIComponent(String(p || '')) + '/saves?days=all&offset=0&limit=500';

/**
 * WHAT WAS: read only when a person asks (Earlier, the finished tasks, a finished task's pop-up), kept
 * per project and per version of the plan, never polled.
 *   o = { fetchImpl?, onChange(domain, project) }
 * → at(d, p, iso)        GET …/plan-at's answer, null while it is read, { ok: false } when it failed
 *   saves(d, p, stamp)   every save, or null while it is read (`stamp`: the newest save known, so a newer one is read)
 *   text(d, p, stamp)    GET …/plan's answer: the plan of now, whole (`stamp`: the plan's hash)
 *   since(d, p, stamp)   { map: id → when the plan first said its state, from } of the newest plan, or null
 */
export function createPlanHistory(o = {}) {
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? (...a) => globalThis.fetch(...a) : null);
  const kept = new Map();
  const last = new Map();                                // the last answer per question, while a newer one is read
  function ask(key, group, url, d, p) {
    let e = kept.get(key);
    if (e && e.failedAt && Date.now() - e.failedAt > TASKS_REFRESH_MS) { kept.delete(key); e = null; }   // asked again later, never in a loop: each answer paints the page
    if (e) return e.data || (e.done ? null : last.get(group) || null);
    if (!fetchImpl) return null;
    const x = { data: null, done: false };
    if (kept.size > 60) kept.clear();
    kept.set(key, x);
    fetchImpl(url, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((j) => { x.data = j && typeof j === 'object' ? j : { ok: false }; })
      .catch(() => { x.data = { ok: false }; }).then(() => { x.done = true; if (x.data.ok !== true) x.failedAt = Date.now(); if (x.data.ok) last.set(group, x.data); if (typeof o.onChange === 'function') o.onChange(d, p); });
    return last.get(group) || null;
  }
  return {
    at: (d, p, iso) => ask('at\n' + keyOf(d, p) + '\n' + iso, 'at\n' + keyOf(d, p) + '\n' + iso, planAtPath(d, p, iso), d, p),
    saves: (d, p, stamp) => ask('saves\n' + keyOf(d, p) + '\n' + stamp, 'saves\n' + keyOf(d, p), everySavePath(d, p), d, p),
    text: (d, p, stamp) => ask('text\n' + keyOf(d, p) + '\n' + stamp, 'text\n' + keyOf(d, p), planPath(d, p), d, p),
    since(d, p, version, now) {
      const g = 'since\n' + keyOf(d, p);
      const a = ask(g + '\n' + version, g, planAtPath(d, p, now || new Date().toISOString()), d, p);
      if (!a) return null;
      return { map: new Map((a.known === true && Array.isArray(a.tasks) ? a.tasks : []).filter((t) => t && t.state === 'merged' && t.since).map((t) => [t.id, t.since])), from: a.from || null, reason: a.reason || null };
    },
  };
}

/**
 * The moments one can step to: every plan whose board is kept (from `from` on), oldest first.
 *   saves = GET …/saves?days=all's answer → [{ version, at }]
 */
export function planStops(saves, from) {
  const t0 = Date.parse(from || '');
  const list = (saves && Array.isArray(saves.saves) ? saves.saves : []).filter((s) => s && s.kind === 'spec' && Number.isInteger(s.version) && Number.isFinite(Date.parse(s.at)) && Number.isFinite(t0) && Date.parse(s.at) >= t0);
  const by = new Map();
  for (const s of list) by.set(s.version, s.at);
  return [...by].map(([version, at]) => ({ version, at })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
/** The steps around `at`: the plan before the one that was in force, and the next one. */
export function stepsAround(stops, at) {
  const t = Date.parse(at);
  const i = stops.filter((s) => Date.parse(s.at) <= t).length - 1;
  return { prev: i > 0 ? stops[i - 1] : null, next: stops[i + 1] || null };
}

/** One tab stop per row of task presses; the arrows move inside it, Home and End go to its ends. → true when it moved. */
export function roveKey(e) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key];
  if (!step || e.altKey || e.ctrlKey || e.metaKey || !e.target || typeof e.target.closest !== 'function') return false;
  const box = e.target.closest('[data-pn-rove], .pn-r, .pn-day');
  if (!box || !e.target.matches('[data-task][data-kit-row-open]')) return false;
  const list = [...box.querySelectorAll('[data-task][data-kit-row-open]')].filter((b) => b.getClientRects().length);
  const i = list.indexOf(e.target);
  const to = list[Math.max(0, Math.min(list.length - 1, i + step))];
  if (!to || i === -1) return false;
  e.preventDefault();
  if (to !== e.target) to.focus();
  return true;
}

/** The lines from the plan to each builder's box, measured from the boxes. Drawn only when a shape changed. → true when drawn.
 *  The plan's box is the one the lines' column follows, whatever it is called: Pro draws a note card (pictures/builds.js),
 *  Simple its own (panel.js). Asking for one of the two by name left Pro without a line from v4.24.0 to v4.25.0. */
export function drawFlow(root) {
  const svg = root && typeof root.querySelector === 'function' ? root.querySelector('[data-pn-flow]') : null;
  const main = svg && svg.closest('.kit-ho-main');
  const card = main && svg.parentElement.previousElementSibling;
  if (!card) return false;
  const boxes = [...main.querySelectorAll('.lv-b')];
  // A box can change its height while the page keeps its size (the taller column is the other one): the boxes are watched.
  if (typeof ResizeObserver === 'function') {
    const ro = svg.__ro || (svg.__ro = new ResizeObserver(() => drawFlow(root)));
    // Each element once: observe() again from a callback may arm it anew, a redraw check in every frame.
    const seen = svg.__seen || (svg.__seen = new WeakSet());
    for (const el of [main, card, ...boxes]) if (!seen.has(el)) { seen.add(el); ro.observe(el, { box: 'border-box' }); }
  }
  const b = svg.getBoundingClientRect();
  if (!b.width) return false;
  const y0 = card.getBoundingClientRect(); const mid = Math.round(y0.top + y0.height / 2 - b.top);
  const w = Math.round(b.width);
  const html = '<circle cx="3" cy="' + mid + '" r="4"/>' + boxes.map((el) => {
    const r = el.getBoundingClientRect(); const y = Math.round(r.top + r.height / 2 - b.top);
    const k = /^[a-z]+$/.test(el.getAttribute('data-k') || '') ? el.getAttribute('data-k') : 'off';
    return '<path data-k="' + k + '" d="M4 ' + mid + 'C' + Math.round(w / 2) + ' ' + mid + ' ' + Math.round(w / 2) + ' ' + y + ' ' + w + ' ' + y + '"/>';
  }).join('');
  if (svg.__flow === html) return false;
  svg.__flow = html;
  svg.innerHTML = html;
  return true;
}

/**
 * THE PANEL'S PRESSES, one set of listeners per page element.
 *   o = { held() → {person, col, find}, hold(next), earlier(), at(iso), now(), resized() }
 */
export function wirePanel(page, o) {
  const near = (e, sel) => { const b = e.target && typeof e.target.closest === 'function' ? e.target.closest(sel) : null; return b && page.contains(b) ? b : null; };
  page.addEventListener('click', (e) => {
    let b;
    if ((b = near(e, '[data-pn-more]'))) { const id = b.getAttribute('data-pn-person'); o.hold({ person: id, col: b.getAttribute('data-pn-more') === 'merged' ? 'merged' : '', find: '' }, b.getAttribute('data-pn-more') === 'merged' ? 'prj-show-all' : 'prj-person-' + id); return; }
    if ((b = near(e, '[data-pn-person]'))) { const id = b.getAttribute('data-pn-person'); const h = o.held(); o.hold({ ...h, person: h.person === id ? '' : id, col: h.col }, 'prj-person-' + id); return; }
    if ((b = near(e, '[data-pn-open]'))) { const chip = [...page.querySelectorAll('[data-task][data-kit-row-open]')].find((x) => x.getAttribute('data-task') === b.getAttribute('data-pn-open')); if (chip) { chip.focus(); chip.click(); } return; }
    if ((b = near(e, '[data-pn-col]'))) { const id = b.getAttribute('data-pn-col'); const h = o.held(); o.hold({ ...h, col: h.col === id ? '' : id }, b.id); return; }
    if (near(e, '[data-pn-all]')) { const h = o.held(); o.hold({}, h.col ? 'prj-col-' + h.col : h.person ? 'prj-person-' + h.person : 'prj-find'); return; }
    if (near(e, '[data-pn-earlier]')) { o.earlier(); return; }
    if ((b = near(e, '[data-pn-at]'))) { o.at(b.getAttribute('data-pn-at')); return; }
    if (near(e, '[data-pn-now]')) o.now();
  });
  page.addEventListener('input', (e) => { if (near(e, '[data-pn-find]')) o.hold({ ...o.held(), find: e.target.value }, null); });
  page.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && near(e, '[data-pn-find]') && e.target.value) { e.preventDefault(); e.stopPropagation(); e.target.value = ''; o.hold({ ...o.held(), find: '' }, null); return; }
    roveKey(e);
  });
  // The place changed its width (Setup beside it, the window): the lines and the time line follow. No timer.
  if (typeof ResizeObserver === 'function') {
    let w = 0;
    const ro = new ResizeObserver(() => { if (!page.isConnected) { ro.disconnect(); return; } drawFlow(page); const n = Math.round(page.clientWidth / 16); if (n !== w) requestAnimationFrame(() => o.resized()); w = n; });
    ro.observe(page);
  }
}

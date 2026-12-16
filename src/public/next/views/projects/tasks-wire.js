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
        return e;
      }
      const a = readTasksAnswer(status, json);
      if (a.kind === 'error') { e.error = a.error; if (!e.data) e.status = 'error'; }
      else { e.data = a.data; e.error = null; e.status = a.kind; }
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
  function askPulls(d, p) {
    const k = keyOf(d, p);
    const e = cache.get(k);
    if (look !== k || asking || !e || e.inflight || !e.data || !visible()) return;
    look = null;
    if (e.error || !e.data.github || e.data.github.ask !== true) return;
    asking = true;
    fetchImpl(pullCheckPath(d, p), { method: 'POST', headers: { Accept: 'application/json' } }).then((r) => r.json())
      .then((j) => (j && j.ok === true && j.changed === true ? api.refresh(d, p) : null)).catch(() => { /* the page stays as it is */ })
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
export function openTaskPr(url) {
  const href = safeHref(url);
  if (!href || !/^https?:\/\//i.test(href) || typeof window === 'undefined' || typeof window.open !== 'function') return false;
  window.open(href, '_blank', 'noopener,noreferrer');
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

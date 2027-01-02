/**
 * src/brain/git-limit.js — v4.17.1 (package CPU, findings E6 · E10 · E1).
 *
 * THE ONE PLACE every git child of the app's two git chokepoints passes
 * through (sync.js git()/gitArgv() for the knowledge folder, git-facts.js for
 * a project's repository). It does three things and nothing else:
 *
 *   1. A CONCURRENCY LIMIT. At most GIT_CONCURRENCY git children run at once;
 *      the rest wait in a first-in, first-out queue. A slot is held only while
 *      the child runs (never across a caller's own awaits), so no caller can
 *      wait on a slot it holds: no deadlock. The child's own timeout starts
 *      when it starts, never while it waits.
 *
 *   2. A SLOW-MACHINE BRAKE. When a local read takes longer than SLOW_READ_MS
 *      (a git child that normally lives 6–20 ms; the owner's stalled Mac saw
 *      one live 40 s), the machine is "slow" for SLOW_HOLD_MS: every cache
 *      built on `memo()` below serves the answer it kept instead of asking git
 *      again (refreshing it once in the background) and stretches its lifetime
 *      by SLOW_TTL_FACTOR. The app stops adding load exactly when the computer
 *      is short of it (owner rule R2). Network commands (fetch, push, pull,
 *      clone, ls-remote) are slow by nature and never trip the brake.
 *
 *   3. A SPAWN COUNTER BY CALL SITE, content-free (a function and file name and
 *      a git subcommand; never a path, an argument or an output), read by
 *      GET /api/diagnostics/spawns so the next "the app is busy" report can be
 *      proven or disproven from the app itself.
 *
 * And one helper built on 1–2: `memo()` — a single-flight cache with a time to
 * live, an optional fingerprint (a cheap stat-only key: a change on disk is a
 * new key, so the cache is never stale for what the fingerprint covers) and a
 * process-wide WRITE EPOCH (`noteWrite()`: every mutating /api request, every
 * sync job start and end, every change the knowledge-folder watcher sees).
 *
 * Writes nothing; never writes to stdout (reachable from mcp/ through sync.js).
 */

import { logWarn } from './logger.js';

export const GIT_CONCURRENCY_DEFAULT = 3;
const SLOW_LOG_EVERY_MS = 10 * 60 * 1000;
let _lastSlowLogAt = -Infinity;
export const SLOW_READ_MS = 1000;
export const SLOW_HOLD_MS = 60 * 1000;
export const SLOW_TTL_FACTOR = 4;

const NETWORK_SUBCOMMANDS = new Set(['fetch', 'push', 'pull', 'clone', 'ls-remote', 'remote']);

function envConcurrency() {
  const n = Number(process.env.CURATOR_GIT_CONCURRENCY);
  return Number.isInteger(n) && n >= 1 && n <= 16 ? n : GIT_CONCURRENCY_DEFAULT;
}

let _limit = envConcurrency();
let _active = 0;
let _maxActive = 0;
const _queue = [];
let _slowUntil = 0;
let _lastSlowMs = 0;
let _total = 0;
const _bySite = new Map();
let _now = () => Date.now();

/** The git subcommand of an argv (the first word that is not an option or a `-c` value). Pure. */
export function subcommandOf(args) {
  const a = Array.isArray(args) ? args.map(String) : [];
  for (let i = 0; i < a.length; i++) {
    const s = a[i];
    if (s === '-c' || s === '-C') { i++; continue; }
    if (s.startsWith('-')) continue;
    return s;
  }
  return '';
}

// Frames that are plumbing, not a call site: the chokepoints themselves.
const PLUMBING = /(^|\.)(git|gitRead|gitArgv|gitReadWorktreeDiff|spawnRead|realRun|runLimited|callSite|gitFactsRead|run|runOne|new Promise|Promise|<anonymous>)$/;

/**
 * Where a git child was asked for: `file.js:function` of the first frame
 * outside this module and the chokepoints' own helpers. Content-free.
 */
export function callSite(stack = new Error().stack) {
  const lines = String(stack || '').split('\n').slice(1);
  for (const raw of lines) {
    const m = /at (?:async )?(?:([^\s(]+) )?\(?(?:file:\/\/)?(?:.*[\\/])?([^\\/:()]+\.m?[jt]s):\d+:\d+\)?\s*$/.exec(raw.trim());
    if (!m) continue;
    const fn = m[1] || '(top)';
    const file = m[2];
    if (file === 'git-limit.js') continue;
    if (PLUMBING.test(fn)) continue;
    return `${file}:${fn.replace(/^.*\./, '')}`;
  }
  return 'unknown';
}

function count(site, sub) {
  _total++;
  const k = `${site} ${sub || '?'}`;
  _bySite.set(k, (_bySite.get(k) || 0) + 1);
}

function pump() {
  while (_active < _limit && _queue.length) {
    const next = _queue.shift();
    _active++;
    if (_active > _maxActive) _maxActive = _active;
    next();
  }
}

/**
 * Run `start()` (which starts ONE git child and resolves/rejects with it)
 * under the limit. `opts.site` names the call site (derived from the stack
 * when absent), `opts.sub` the subcommand. Resolves/rejects exactly as
 * `start()` does.
 */
export function runLimited(start, { site = null, sub = '' } = {}) {
  const where = site || callSite();
  count(where, sub);
  const network = NETWORK_SUBCOMMANDS.has(sub);
  return new Promise((resolve, reject) => {
    _queue.push(() => {
      const t0 = _now();
      let p;
      try { p = Promise.resolve(start()); } catch (err) { p = Promise.reject(err); }
      p.then(
        (v) => { done(t0, network); resolve(v); },
        (e) => { done(t0, network); reject(e); },
      );
    });
    pump();
  });
}

function done(t0, network) {
  _active = Math.max(0, _active - 1);
  const ms = _now() - t0;
  if (!network && ms > SLOW_READ_MS) {
    _slowUntil = _now() + SLOW_HOLD_MS; _lastSlowMs = ms;
    // One content-free line per 10 minutes at most, for field diagnosis (F2).
    if (_now() - _lastSlowLogAt >= SLOW_LOG_EVERY_MS) {
      _lastSlowLogAt = _now();
      try { logWarn('git', `slow computer: a git read took ${ms} ms; kept answers are served for a minute (${_total} git children so far)`); } catch { /* never */ }
    }
  }
  pump();
}

/** Is the computer slow right now (a local git read took > 1 s within the last minute)? */
export function isSlow() { return _now() < _slowUntil; }
/** Every cache's lifetime multiplier: SLOW_TTL_FACTOR while slow, else 1. */
export function ttlFactor() { return isSlow() ? SLOW_TTL_FACTOR : 1; }

/** The diagnostics answer: content-free counts. */
export function spawnStats() {
  const bySite = [..._bySite.entries()].sort((a, b) => b[1] - a[1]).map(([site, n]) => ({ site, n }));
  return {
    total: _total, active: _active, queued: _queue.length, limit: _limit, maxActive: _maxActive,
    slow: isSlow(), lastSlowMs: _lastSlowMs || null, bySite,
  };
}

// ── The write epoch ─────────────────────────────────────────────────────────
let _epoch = 0;
// v4.27.0: the writes the app made ITSELF (a mutating request, a git write), apart from what the knowledge-folder watcher
// saw. A kept reading of a PROJECT's repository (git-facts.js) is keyed by that repository's own files; a page saved
// in the knowledge folder says nothing about it. Counted together, every handoff an agent saved, and on a first launch
// the app's own identity files, made the next reading ask every project folder again (2 processes each: 14 of a page
// load's 58, limit 46).
let _ownEpoch = 0;
/** Something may have changed on disk (a mutating request, a sync job, a watched change). */
export function noteWrite() { _epoch++; _ownEpoch++; }
export function writeEpoch() { return _epoch; }
/** v4.24.0: how often the watcher saw a change in a domain's `state/` (handoffs, tasks, briefs), apart from every other
 *  file: a page of an article being added is no news to a picture of who works on what. A watcher that names no file counts. */
let _stateEpoch = 0; let _stateAt = null;
export function noteFolderChange(file) { _epoch++; if (typeof file !== 'string' || /(^|[\\/])state([\\/]|$)/.test(file)) { _stateEpoch++; _stateAt = Date.now(); } }
export function stateEpoch() { return _stateEpoch; }
/** When something in a domain's `state/` last changed on this computer (ms), or null: nothing since the app started. */
export function stateChangedAt() { return _stateAt; }

/**
 * v4.22.0: ONE kept answer, and the one rule for it: it lives `ttlMs`, and never across a write (the epoch).
 * A press that changed something is therefore never answered from before it, and no route has to name the
 * answers its press touches; while nothing is written the answer is kept as before.
 */
export function keptAnswer(ttlMs) {
  let k = null;   // { at, epoch, value }
  let going = null;   // the reading that runs: { epoch, promise }
  const api = {
    peek: (now = Date.now()) => (k && k.epoch === _epoch && now - k.at < ttlMs ? k.value : null),
    put: (value, { now = Date.now(), epoch = _epoch } = {}) => { k = { at: now, epoch, value }; return value; },
    /** The kept answer, else a new one (kept as of BEFORE it was read: a write meanwhile makes it old). */
    async get(read, now) {
      const had = api.peek(now);
      if (had) return had;
      // Two windows that ask at once wait for one reading, never for one begun before a write or a forget().
      if (going && going.epoch === _epoch) return going.promise;
      const epoch = _epoch;
      const mine = going = { epoch, promise: (async () => { const value = await read(); return going === mine ? api.put(value, { now, epoch }) : value; })() };
      try { return await mine.promise; } finally { if (going === mine) going = null; }
    },
    /** How old the kept answer is in ms, or null when there is none that still counts. */
    age(now = Date.now()) { return api.peek(now) ? now - k.at : null; },
    forget() { k = null; going = null; },
  };
  return api;
}

// ── memo(): single flight, time to live, fingerprint, epoch, slow brake ────
const _memos = new Set();

/**
 * A cache of ONE async answer per key.
 *   compute(key)  → Promise<answer>   (asked at most once at a time per key)
 *   ttlMs         → how long a kept answer is served (× ttlFactor())
 *   fingerprint() → a cheap string (stat-only) or null; a different value is
 *                   a miss at once. null = not fingerprinted (ttl + epoch only).
 *   keep(answer)  → false to never keep this answer (e.g. a git timeout).
 * get(key, fp) → the answer. While the machine is slow a kept answer is served
 * when it is merely past its lifetime (and refreshed once in the background) —
 * NEVER across a write: a kept answer from an older write epoch or with
 * another fingerprint always waits for a new reading, slow or not, and a
 * reading already in flight that started before the current epoch (or with
 * another fingerprint) is never handed to a caller asking after the write
 * (v4.17.1, review M4 + m1).
 */
export function memo({ ttlMs, compute, keep = () => true, maxKeys = 64, growTo = 0, watched = true }) {
  // `watched: false`: the answer does not depend on the knowledge folder, so only the app's own writes make it old.
  const epochNow = () => (watched ? _epoch : _ownEpoch);
  const kept = new Map();      // key → { at, fp, epoch, value, ttl }
  const flying = new Map();    // key → { p, epoch, fp }
  // (R2, v4.17.1) `growTo`: a lifetime that DOUBLES (up to growTo ms) each time
  // a refresh finds the same answer, and returns to ttlMs on any different one.
  // Only the lifetime grows: a new fingerprint or write epoch is a miss at once.
  const same = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };
  function start(key, fp) {
    const f = flying.get(key);
    // m1: join a flight only when it began in THIS write epoch with this fingerprint.
    if (f && f.epoch === epochNow() && f.fp === fp) return f.p;
    const epoch = epochNow();
    const prev = kept.get(key);
    const entry = { epoch, fp, p: null };
    entry.p = Promise.resolve().then(() => compute(key)).then((value) => {
      // A reading never replaces one kept from a newer epoch.
      const cur = kept.get(key);
      if (keep(value) && !(cur && cur.epoch > epoch)) {
        const ttl = growTo > ttlMs && prev && same(prev.value, value) ? Math.min(growTo, (prev.ttl || ttlMs) * 2) : ttlMs;
        kept.set(key, { at: _now(), fp, epoch, value, ttl });
        if (kept.size > maxKeys) kept.delete(kept.keys().next().value);
      }
      return value;
    }).finally(() => { if (flying.get(key) === entry) flying.delete(key); });
    flying.set(key, entry);
    return entry.p;
  }
  const api = {
    get(key = '', fp = null) {
      const k = kept.get(key);
      if (k) {
        const current = k.fp === fp && k.epoch === epochNow();
        if (current && (_now() - k.at) < (k.ttl || ttlMs) * ttlFactor()) return Promise.resolve(k.value);
        // M4: the slow brake serves a reading only past its lifetime, never across a write.
        if (current && isSlow()) { start(key, fp).catch(() => {}); return Promise.resolve(k.value); }
      }
      return start(key, fp);
    },
    peek(key = '') { const k = kept.get(key); return k ? k.value : undefined; },
    /** The kept answer's current lifetime in ms (tests, diagnostics), or null. */
    lifetime(key = '') { const k = kept.get(key); return k ? (k.ttl || ttlMs) : null; },
    clear() { kept.clear(); },
    size() { return kept.size; },
  };
  _memos.add(api);
  return api;
}

/** TEST-ONLY: reset every counter, the queue state, the clock and every memo. */
export function __resetGitLimit({ limit = null, now = null } = {}) {
  _limit = Number.isInteger(limit) && limit >= 1 ? limit : envConcurrency();
  _active = 0; _maxActive = 0; _queue.length = 0; _slowUntil = 0; _lastSlowMs = 0; _total = 0; _bySite.clear();
  _now = typeof now === 'function' ? now : () => Date.now();
  _lastSlowLogAt = -Infinity;
  for (const m of _memos) m.clear();
}
/** TEST-ONLY: mark the machine slow (as if a read just took `ms`). */
export function __markSlowForTest(ms = SLOW_READ_MS + 1) { _slowUntil = _now() + SLOW_HOLD_MS; _lastSlowMs = ms; }

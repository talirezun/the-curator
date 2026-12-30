// shared/live-marks.js — v4.24.0: SOMETHING HAPPENED ON THIS COMPUTER, SEEN WITHIN SECONDS.
//
// One look at three words of the server (GET /api/presence/marks: file times and counters, no git, nothing opened)
// every LOOK_MS, and only while somebody follows AND the window is visible. Who follows: a live picture of Pro on
// screen (Home, a project). Simple never does. A word that changed is told to the followers, and they make the
// readings they have anyway; the same words tell nobody anything.
//
// NEWS AT ONCE, THE REST EVERY HALF MINUTE. News: another agent began or stopped (`who`), a handoff or a task changed
// (`state`), a backup (`job`). An agent that goes on asking, or pages that are being written, change a count or a time:
// those are told at most once in FULL_MS, or a page left open beside a working agent would read everything all day.
//
// NEVER A BUSY LOOP. The next look waits for the readings of this one, and longer when they took long (NEWS_DUTY for
// news, DUTY for the rest): a slow computer slows this down by itself.

import { CHANGED } from './changed.js';

export const LOOK_MS = 5000;
/** What is no news waits this long after the last telling, and 20 times as long as its readings took, up to two minutes. */
export const FULL_MS = 30000;
export const DUTY = 20;
const FULL_MAX_MS = 120000;
/** The next look, so the next news: after 5 s, or 5 times as long as the readings took, up to half a minute. */
export const NEWS_DUTY = 5;
const MAX_MS = 30000;

export function createLiveMarks(env) {
  const followers = new Set();
  let timer = null; let was = null; let looking = false; let again = false;
  const told = { asks: -Infinity, writes: -Infinity }; let cost = 0;   // when each was last told, and what the readings took
  const visible = () => !env.hidden();
  const arm = (ms) => { if (timer !== null) env.clearTimeout(timer); timer = followers.size && visible() ? env.setTimeout(look, ms) : null; };
  async function look() {
    timer = null;
    if (looking || !followers.size || !visible()) return;
    looking = true;
    let took = 0;
    try {
      const m = await env.read();
      if (m && m.ok === true) {
        const before = was;   // null: the first look only learns the words
        const t0 = env.now(); const due = (k) => t0 - told[k] >= Math.min(FULL_MAX_MS, Math.max(FULL_MS, cost * DUTY));
        const asks = !!before && m.asks !== before.asks && (m.who !== before.who || due('asks'));
        const writes = !!before && m.writes !== before.writes && (m.state !== before.state || due('writes'));
        const who = !!before && m.who !== before.who;   // an agent that went quiet: news without a call
        const changed = before ? { asks: asks || who, writes, job: m.job !== before.job, running: m.running || null, sentAt: m.sentAt || null } : null;
        if (changed && changed.asks) told.asks = t0;
        if (writes) told.writes = t0;
        // What was not told yet stays as it was, so a later look still sees it.
        was = before ? { ...m, asks: changed.asks ? m.asks : before.asks, writes: writes ? m.writes : before.writes } : m;
        if (changed && (changed.asks || changed.writes || changed.job)) {
          const t = env.now();
          await Promise.all([...followers].map(async (f) => { try { await f(changed); } catch (err) { env.error(err); } }));
          took = env.now() - t; cost = took;
        }
      }
    } catch { /* the server is away: the next look asks again */ } finally { looking = false; }
    // The pages read by themselves while this look was under way: learn at once, not at the next look.
    if (again) { again = false; arm(0); return; }
    arm(Math.min(MAX_MS, Math.max(LOOK_MS, took * NEWS_DUTY)));
  }
  return {
    /** Follow; → stop following. The first look only learns the words. */
    follow(fn) {
      followers.add(fn);
      if (followers.size === 1) { was = null; arm(0); }
      return () => { followers.delete(fn); if (!followers.size) arm(0); };
    },
    /** The window came or went: hidden, nothing is armed; back, it looks at once. */
    seen() { was = null; arm(0); },
    /** The pages read by themselves: look at once to learn what was there when they began, so a change right after is told. */
    known() { was = null; if (looking) again = true; else arm(0); },
  };
}

const marks = createLiveMarks({
  read: async () => { const r = await fetch('/api/presence/marks', { headers: { Accept: 'application/json' } }); return r.ok ? r.json() : null; },
  hidden: () => typeof document === 'undefined' || document.visibilityState === 'hidden',
  now: () => Date.now(), error: (err) => console.error('[live-marks]', err),
  setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (t) => clearTimeout(t),
});
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => marks.seen());
  document.addEventListener(CHANGED, () => marks.known());
}
export const followLive = marks.follow;

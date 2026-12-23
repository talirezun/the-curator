// shared/live-marks.js — v4.24.0: SOMETHING HAPPENED ON THIS COMPUTER, SEEN WITHIN SECONDS.
//
// One look at three words of the server (GET /api/presence/marks: file times and counters, no git, nothing opened)
// every LOOK_MS, and only while somebody follows AND the window is visible. Who follows: a live picture of Pro on
// screen (Home, a project). Simple never does. A word that changed is told to the followers, and they make the
// readings they have anyway; the same words tell nobody anything.
//
// NEVER A BUSY LOOP. The next look waits for the readings of this one, and longer when they took long (DUTY, SEEN_MS):
// a slow computer, or an agent that asks without a pause, slows the looking down by itself.

import { CHANGED } from './changed.js';

export const LOOK_MS = 5000;
export const DUTY = 20;
/** The longest wait after readings of an ordinary length, so an event is seen within about ten seconds; after readings
 *  longer than SLOW_MS the computer has other things to do, and the wait may grow to MAX_MS. */
export const SEEN_MS = 10000;
export const SLOW_MS = 2000;
const MAX_MS = 60000;

export function createLiveMarks(env) {
  const followers = new Set();
  let timer = null; let was = null; let looking = false;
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
        const before = was; was = m;   // null: the first look only learns the words
        const changed = before ? { asks: m.asks !== before.asks, writes: m.writes !== before.writes, job: m.job !== before.job, running: m.running || null, sentAt: m.sentAt || null } : null;
        if (changed && (changed.asks || changed.writes || changed.job)) {
          const t = env.now();
          await Promise.all([...followers].map(async (f) => { try { await f(changed); } catch (err) { env.error(err); } }));
          took = env.now() - t;
        }
      }
    } catch { /* the server is away: the next look asks again */ } finally { looking = false; }
    arm(Math.min(took > SLOW_MS ? MAX_MS : SEEN_MS, Math.max(LOOK_MS, took * DUTY)));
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
    /** The pages read by themselves (they came back, or a press here told them): what changed until now is known to them. */
    known() { was = null; },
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

/**
 * tray-reader.js — when the widget reads, what a press shows meanwhile, and when
 * the "at work" dot goes out (v4.19.0+).
 *
 * It reads when it is opened and when main.js says something happened (Home was
 * read, the app's own tick brought or sent something, or the MCP usage log in the
 * settings folder changed). No poll and no second file watch: news makes at most
 * one reading in NEWS_GAP_MS (a press of the person reads at once), and one one-shot unref'd timeout repaints the icon
 * when the newest "at work" entry gets older than 10 minutes (no reading, no request).
 *
 * A native menu cannot change its rows while it is open, so it is read BEFORE it
 * is shown: at most MENU_WAIT_MS, then the last reading appears with its time.
 * With no reading yet there is nothing to show instead, so the first press waits
 * up to FIRST_WAIT_MS (the first reading after a start was measured at 620 ms).
 * The Windows popover can change in place: it shows the last reading at once.
 */
export const MENU_WAIT_MS = 300;
export const FIRST_WAIT_MS = 2000;

/** News (a tick, Home) makes at most one reading in this time; the last one always happens. */
export const NEWS_GAP_MS = 30000;

/** Which part of the reading a need comes from (glance.js `missing`). */
function partsOf(key) {
  if (/^(tasks|offer|held-back|not-sent|team-stopped):/.test(key)) return ['tasks', 'part'];
  if (/^team:/.test(key)) return ['team', 'part'];
  if (/^backup:/.test(key)) return ['backup', 'working', 'part'];
  return ['setup', 'instructions', 'working', 'part'];
}

/**
 * A part that could not be read must not hide what an earlier reading knew: its rows
 * stay, and `keptFrom` says from when. A need whose own part WAS read and that is gone
 * is solved, and goes.
 */
export function keepKnown(next, last) {
  if (!last) return next;
  const missing = new Set(next.missing || []);
  if (last.setup && last.setup.known && !(next.setup && next.setup.known)) missing.add('setup');
  if (!missing.size) return next;
  const out = { ...next };
  const have = new Set((next.needs || []).map((x) => x.key));
  const needs = (last.needs || []).filter((x) => !have.has(x.key) && partsOf(String(x.key)).some((p) => missing.has(p)));
  if (needs.length) out.needs = [...(next.needs || []), ...needs];
  const who = missing.has('working') && !!((last.working || []).length || last.lastWorking || (last.heard || []).length);
  if (who) for (const k of ['working', 'lastWorking', 'heard', 'connection', 'inStep', 'alone']) out[k] = last[k];
  // Who is working is shown from then, so it is no longer "could not be read".
  if (who) out.missing = [...missing].map((m) => (m === 'working' ? 'working-earlier' : m));
  if (needs.length || who) out.keptFrom = last.keptFrom || last.readAt;
  return out;
}

/** One reading at a time; a failed one keeps the last. `onReading(reading)` after each that worked. */
export function createGlanceReader({ read, onReading = () => {}, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let last = null, running = null, stopped = false, startedAt = -Infinity, later = null;
  const dropLater = () => { if (later !== null) { clearTimer(later); later = null; } };
  function refresh() {
    if (stopped) return Promise.resolve(null);
    if (!running) {
      dropLater();                // a reading that starts now sees everything up to now
      startedAt = now();
      running = Promise.resolve().then(read).then((r) => {
        if (stopped || !r || r.ok !== true) return null;
        last = keepKnown(r, last);
        try { onReading(last); } catch { /* a painter's fault never loses the reading */ }
        return last;
      }, () => null).finally(() => { running = null; });
    }
    return running;
  }
  return {
    last: () => last,
    refresh,
    /** Something happened. Read now, or once when NEWS_GAP_MS since the last reading is over. */
    news() {
      if (stopped || later !== null) return;
      const wait = startedAt + NEWS_GAP_MS - now();
      if (wait <= 0 && !running) { refresh(); return; }
      later = setTimer(() => { later = null; refresh(); }, Math.max(wait, 1000));
      if (later && typeof later.unref === 'function') later.unref();
    },
    /** The person pressed (Open, Not now): read at once; a reading under way began before the press, so one more follows it. */
    press() {
      if (stopped) return;
      if (running) running.then(refresh); else refresh();
    },
    stop() { stopped = true; last = null; dropLater(); },
  };
}

/** Open the native menu: read, at most the wait, then `show(reading|null, fresh)`. A second press while waiting does nothing. */
export function createMenuOpener({ reader, show, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let waiting = false;
  return async function open() {
    if (waiting) return false;
    waiting = true;
    let timer = null;
    try {
      const late = new Promise((resolve) => { timer = setTimer(() => resolve(null), reader.last() ? MENU_WAIT_MS : FIRST_WAIT_MS); });
      const r = await Promise.race([reader.refresh(), late]);
      show(r || reader.last(), !!r);
    } finally { clearTimer(timer); waiting = false; }
    return true;
  };
}

/** Extra buffer past AT_WORK_MS so the repaint sees the entry as expired. */
export const WORK_EXPIRY_PAD_MS = 1000;

/**
 * One one-shot, unref'd timeout that repaints the tray icon once the newest
 * "at work" entry gets older than 10 minutes (plus WORK_EXPIRY_PAD_MS).
 * Never more than one armed; re-armed on each paint; cleared when not at work
 * and in stopTray. No setInterval, no reading, no request.
 */
export function createWorkExpiry({ onExpire, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null;
  let stopped = false;
  const clear = () => {
    if (timer !== null) { clearTimer(timer); timer = null; }
  };
  return {
    /** Arm for `expiresAt` (ms epoch), or clear when null / not finite / stopped. */
    arm(expiresAt) {
      clear();
      if (stopped || typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) return false;
      const wait = Math.max(1, expiresAt - now() + WORK_EXPIRY_PAD_MS);
      timer = setTimer(() => {
        timer = null;
        if (stopped) return;
        try { onExpire(); } catch { /* a painter's fault never escapes */ }
      }, wait);
      if (timer && typeof timer.unref === 'function') timer.unref();
      return true;
    },
    clear,
    stop() { stopped = true; clear(); },
    armed: () => timer !== null,
  };
}

/**
 * Is a finished tick (lane.js onTravel: { lane, team, own }) worth one reading for the
 * icon's dot? Only when something came or went. `seen` is this function's memory:
 * `own`, the mark of this computer's own saves, also moves when an agent's own
 * process already sent them. A quiet tick costs nothing.
 */
export function tickBroughtNews(out, seen) {
  const lane = (out && out.lane) || {}, team = (out && out.team) || {};
  const own = out && typeof out.own === 'string' ? out.own : null;
  const state = JSON.stringify([lane.outcome === 'failed' || lane.outcome === 'paused' ? lane.code || lane.outcome : null, (team.repos || []).map((r) => r.reason || null)]);
  const moved = (own !== null && seen.own !== undefined && seen.own !== own) || (seen.state !== undefined && seen.state !== state);
  const news = !!(moved || (lane.sent && lane.sent.outcome === 'sent')
    || (lane.received && ((lane.received.fetched || []).length || (lane.received.dropped || []).length))
    || (team.changed || []).length || (team.repos || []).some((r) => r.sent));
  if (own !== null) seen.own = own;
  seen.state = state;
  return news;
}

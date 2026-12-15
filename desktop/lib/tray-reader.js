/**
 * tray-reader.js — when the widget reads, and what a press shows meanwhile (v4.19.0).
 *
 * It reads when it is opened and when main.js says something happened (Home was
 * read, or the app's own tick brought or sent something). No timer, no file watch.
 *
 * A native menu cannot change its rows while it is open, so it is read BEFORE it
 * is shown: at most MENU_WAIT_MS, then the last reading appears with its time.
 * With no reading yet there is nothing to show instead, so the first press waits
 * up to FIRST_WAIT_MS (the first reading after a start was measured at 620 ms).
 * The Windows popover can change in place: it shows the last reading at once.
 */
export const MENU_WAIT_MS = 300;
export const FIRST_WAIT_MS = 2000;

/** One reading at a time; a failed one keeps the last. `onReading(reading)` after each that worked. */
export function createGlanceReader({ read, onReading = () => {} }) {
  let last = null, running = null, stopped = false;
  return {
    last: () => last,
    refresh() {
      if (stopped) return Promise.resolve(null);
      if (!running) {
        running = Promise.resolve().then(read).then((r) => {
          if (stopped || !r || r.ok !== true) return null;
          last = r;
          try { onReading(r); } catch { /* a painter's fault never loses the reading */ }
          return r;
        }, () => null).finally(() => { running = null; });
      }
      return running;
    },
    stop() { stopped = true; last = null; },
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

/**
 * Is a finished tick (lane.js onTravel: { lane, team }) worth one reading for the
 * icon's dot? Only when something came or went. `seen` is this function's memory:
 * `own`, the mark of this computer's own saves, also moves when an agent's own
 * process already sent them. A quiet tick costs nothing.
 */
export function tickBroughtNews(out, seen) {
  const lane = (out && out.lane) || {}, team = (out && out.team) || {};
  const own = typeof lane.own === 'string' ? lane.own : null;
  const state = JSON.stringify([lane.outcome === 'failed' || lane.outcome === 'paused' ? lane.code || lane.outcome : null, (team.repos || []).map((r) => r.reason || null)]);
  const moved = (own !== null && seen.own !== undefined && seen.own !== own) || (seen.state !== undefined && seen.state !== state);
  const news = !!(moved || (lane.sent && lane.sent.outcome === 'sent')
    || (lane.received && ((lane.received.fetched || []).length || (lane.received.dropped || []).length))
    || (team.changed || []).length || (team.repos || []).some((r) => r.sent));
  if (own !== null) seen.own = own;
  seen.state = state;
  return news;
}

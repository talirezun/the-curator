/**
 * src/brain/tray-summary.js — readings the app's pages share (the name is history).
 *
 * The menu-bar widget it was written for reads src/brain/glance.js since v4.19.0.
 * What is left is what something else still reads:
 *
 *   getStoreActivity, captureFor, the windows        routes/mcp.js (Across projects)
 *   captureWindowFacts                               routes/mcp.js, routes/memory.js
 *   computePulse                                     routes/memory.js
 *   noteRemoteStatus / readRemoteIncoming            sync.js, routes/sync.js, setup.js, computers.js
 *   installIdOf                                      lane.js, setup-check.js, routes/memory.js
 *
 * It makes no network call and does not import sync.js: the last answer of a
 * remote check is handed to `noteRemoteStatus()` by whoever ran it, because reading
 * sync.js's cache can start a `git fetch` (v3.9.1: that aborted the user's own pull).
 * A value that is not known is null, never 0; a cap that was hit is said.
 */

import { INSTALL_ID_RE } from './working-state.js';
/** The store as a namespace: a missing export is then a caught error, not a module that cannot load. */
import * as workingStore from './working-state.js';
// v3.74.0 (D1) — one tool, one name. Pure; see harness-names.js.
import { normaliseHarness } from './harness-names.js';

/** Projects scanned. The same number as `MAX_PROJECTS` in src/routes/memory.js (a brain module may not import a route): move both. */
export const TRAY_MAX_PROJECTS = 200;

/**
 * How long an observed remote answer stays worth showing.
 *
 * One poll: an open window asks GitHub every 10 minutes (app.js
 * SYNC_REMOTE_REFRESH_MS), so an answer stands until the next one replaces it,
 * plus two minutes for that one to arrive. It was 5 minutes until v4.19.0, half
 * a poll: for the other half the app had forgotten the answer, a handoff that
 * waits on GitHub left Home and came back, and every project's kept setup
 * result was written again at each turn (about 315 KB, twelve times an hour).
 * A failed check replaces it at once, and a pull forgets it (sync.js).
 */
export const REMOTE_OBSERVATION_MAX_AGE_MS = 12 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────
// v3.66.0 — the capture reading
// ─────────────────────────────────────────────────────────────────────────

/**
 * The capture window: THIRTY DAYS, the same default the Context view's capture
 * meter asks for (`GET /api/memory/:domain/:project/capture`, `since` default).
 * Settings and the project's own meter must be the same reading,
 * so the window is the same number; the suite pins the two against each other.
 */
export const TRAY_CAPTURE_WINDOW_DAYS = 30;
export const TRAY_CAPTURE_WINDOW_MS = TRAY_CAPTURE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/**
 * One project's capture reading, out of `summariseSessionsByProject`'s rows.
 *
 * ABSENT IS NOT ZERO. `logPresent: false` (no usage log on this machine, or it
 * could not be read) answers `null` — "not measured" — so the reader shows
 * no figure and says so. With a log, a project that has no row in the window is a
 * MEASURED zero: sessions 0, saved 0.
 *
 * Joined BY PROJECT NAME, exactly as the capture route filters. When the log
 * attributes that name to domains and none of them is this row's domain, the
 * reading is still the name's (it is what the app's meter shows for this
 * project) and `domainMismatch` says so rather than hiding it.
 */
export function captureFor(byName, logPresent, domain, project) {
  if (!logPresent) return null;
  const row = byName instanceof Map ? byName.get(project) : null;
  // v3.74.0 (D5) — `sessions*` COUNT MCP BRIDGE PROCESSES (the usage log's
  // `sid`), NOT agent sessions: one Claude desktop app runs one my-curator
  // process for many conversations, so a single process that touched four
  // projects reads "1 of 1 saved" on all four. The same numbers are emitted
  // under names that say what they count (`bridgeRuns*`); the old names stay
  // for a consumer that still reads them, and mean exactly what they did.
  if (!row) {
    return {
      sessions: 0, sessionsRead: 0, sessionsSaved: 0, lastSessionAt: null, domainMismatch: false,
      bridgeRuns: 0, bridgeRunsRead: 0, bridgeRunsSaved: 0, lastBridgeRunAt: null,
    };
  }
  const domains = Array.isArray(row.domains) ? row.domains : [];
  return {
    sessions: row.sessions,
    sessionsRead: row.sessionsRead,
    sessionsSaved: row.sessionsSaved,
    lastSessionAt: row.lastSessionAt,
    domainMismatch: domains.length > 0 && !domains.includes(domain),
    bridgeRuns: row.sessions,
    bridgeRunsRead: row.sessionsRead,
    bridgeRunsSaved: row.sessionsSaved,
    lastBridgeRunAt: row.lastSessionAt,
  };
}

/**
 * THE WINDOW A USAGE LOG REALLY COVERS (v3.74.0, D5) — one derivation, for
 * the project pages and for the app's Settings › Across projects (routes/mcp.js),
 * which asks for the same 30 days over the same log.
 *
 * `{logStartsAt, windowStartsAt, windowDaysCovered, windowCovered}`: the
 * oldest line in the log; the later of that and `since`; that span in days
 * (one decimal); and whether the log reaches back to `since` at all. All four
 * null when no line carries a usable time — not measured, never 0.
 */
export function captureWindowFacts(records, since, now) {
  let oldest = null;
  for (const r of (Array.isArray(records) ? records : [])) {
    if (!r || typeof r !== 'object') continue;
    const at = Number.isFinite(r.at) ? r.at : Date.parse(r.ts);
    if (Number.isFinite(at) && (oldest === null || at < oldest)) oldest = at;
  }
  if (oldest === null || !Number.isFinite(since) || !Number.isFinite(now)) {
    return { logStartsAt: null, windowStartsAt: null, windowDaysCovered: null, windowCovered: null };
  }
  const start = Math.max(oldest, since);
  return {
    logStartsAt: new Date(oldest).toISOString(),
    windowStartsAt: new Date(start).toISOString(),
    windowDaysCovered: Math.max(0, Math.round(((now - start) / 86400000) * 10) / 10),
    windowCovered: oldest <= since,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// The pulse — an aggregate heartbeat over the memory layer
// ─────────────────────────────────────────────────────────────────────────

/**
 * How far back the heartbeat looks: SEVEN DAYS, and the number is measured
 * rather than chosen for tidiness.
 *
 * On the maintainer's real store the median gap between saves is 28.8 minutes
 * and the last 24 hours hold FOUR saves. A 24-hour window would therefore draw
 * a strip that is empty most of the time and says nothing about whether the
 * habit is alive — the one question a heartbeat is for. Seven days covers the
 * 3.52-day span his store actually holds with room for it to grow, and it puts
 * a weekend inside the window, which is where an honest work rhythm shows.
 */
export const PULSE_WINDOW_SECONDS = 7 * 24 * 3600;      // 604800

/**
 * Six hours per cell. 28 cells across the window — enough resolution to see
 * morning-versus-evening within a day, few enough that one cell is a
 * meaningful number of saves rather than a coin flip at a 28.8-minute median.
 */
export const PULSE_BUCKET_SECONDS = 6 * 3600;           // 21600

/** 604800 / 21600 = 28. Derived, never typed twice. */
export const PULSE_BUCKET_COUNT = PULSE_WINDOW_SECONDS / PULSE_BUCKET_SECONDS;

/**
 * Reduce per-pair save timestamps to the heartbeat strip.
 *
 * PURE and exported, so bucket boundaries can be driven directly rather than
 * inferred from a tree on disk — the same reason `journalFacts` is exported.
 *
 * @param {Array<{saveTimes: number[]|null, journalTailTruncated?: boolean}>} pairs
 *   one entry per (scope, machine) pair READ, in any order. `saveTimes` is
 *   epoch ms; `null` means there was no journal to read, which is different
 *   from an empty array and is counted differently.
 * @param {number} now  the clock the buckets are anchored to.
 * @returns {object|null} the `pulse` payload, or null when NOTHING was read.
 *
 * ── WHERE THE BOUNDARIES ARE, STATED ONCE SO IT CANNOT DRIFT ─────────────
 *
 * Buckets are anchored on `now`, not on midnight, so the newest cell is
 * always the one containing this instant. Cell `i` (0 = oldest, 27 = newest)
 * covers
 *
 *     ( now - (COUNT - i) * bucket ,  now - (COUNT - 1 - i) * bucket ]
 *
 * — OPEN at the older edge, CLOSED at the newer edge. So the whole window is
 * `(now - window, now]`, an event landing EXACTLY on an internal boundary
 * belongs to the OLDER of the two cells it touches, and an event landing
 * exactly on `now - window` is outside the window rather than in cell 0.
 * Every event therefore lands in exactly one cell, and the suite asserts it
 * on a real boundary rather than trusting this paragraph.
 *
 * A save stamped in the FUTURE — a machine with a skewed clock, which sync
 * makes reachable — is clamped into the newest cell and counted. That is the
 * same direction `journalFacts` already clamps a negative age to 0: a real
 * save is not made unreal by a bad clock, and dropping it would silently
 * shrink the count a user is being shown.
 */
export function computePulse(pairs, now = Date.now()) {
  const bucketMs = PULSE_BUCKET_SECONDS * 1000;
  const windowMs = PULSE_WINDOW_SECONDS * 1000;
  const windowStart = now - windowMs;
  const buckets = new Array(PULSE_BUCKET_COUNT).fill(0);

  let events = 0;
  let eventsOutsideWindow = 0;
  let pairsCounted = 0;
  let pairsTruncated = 0;
  let oldestCounted = null;      // oldest event INSIDE the window
  let oldestSeen = null;         // oldest event at all, window or not

  // ── THE HANDOVER TRACK, WHICH IS THE ONE MARK THAT ANSWERS THE PURPOSE ──
  //
  // `harnessChanges[i]` is true when, inside cell `i`, a save came from a
  // DIFFERENT tool than the save immediately before it in the same work-stream.
  // That is the only thing here that speaks directly to "is
  // context being carried correctly from harness to harness".
  //
  // A boolean per cell, never a count: two handovers in twelve hours and one
  // handover in twelve hours prompt the same action, and a count would invite
  // an intensity ramp on a quantity nobody can act on.
  const harnessChanges = new Array(PULSE_BUCKET_COUNT).fill(false);
  // Distinct tools among the saves INSIDE the window. Not "in the store" — a
  // tool that last wrote a month ago is not one of the tools taking turns this
  // week, and saying "2 tools" about that would be a claim the window cannot
  // support.
  const harnessesInWindow = new Set();
  // ── v3.74.0 (D4): ONE STRIP PER TOOL ─────────────────────────────────────
  //
  // Keyed by the NORMALISED id (D1), so `Claude Code` and `claude-code` are
  // one lane and `claude-desktop` is another. A tool seen anywhere in the
  // tails READ gets an entry, even with no save inside the window — that is
  // the lane that says "Antigravity · none this week · last seen 1 Sep".
  // `lastSeenAt` is the newest save READ for that tool: exact for a tool that
  // was read, but a tool whose saves all sit past a journal's 16 KB tail is
  // not seen at all — so it is "last seen", never "last save", and
  // `byHarnessFloor` says when any tail was cut.
  const byHarness = new Map();   // id → {label, buckets, events, lastSeenMs}
  let eventsWithoutHarness = 0;

  for (const p of Array.isArray(pairs) ? pairs : []) {
    // A pair with no journal fed nothing. It is not counted as a pair that
    // reported zero saves, because it did not report anything.
    if (!p || !Array.isArray(p.saveTimes)) continue;
    pairsCounted++;
    if (p.journalTailTruncated === true) pairsTruncated++;
    // Index-aligned with `saveTimes` by construction in `journalFacts`. Read
    // defensively anyway: a producer that stops supplying it must cost the
    // handover marks and never the whole strip.
    const who = Array.isArray(p.saveHarnesses) ? p.saveHarnesses : null;
    // The tool that wrote the PREVIOUS save in THIS work-stream. Per pair,
    // never global: two scopes running side by side alternate in the merged
    // timeline without either one having changed hands, and a global cursor
    // would draw a handover mark on every other cell of a busy week.
    let prevWho = null;
    p.saveTimes.forEach((t, i) => {
      if (!Number.isFinite(t)) return;
      // COMPARED BY TOOL, not by spelling (v3.74.0, D1): the agent types this
      // label freely, and `Claude Code (desktop)` after `Claude Code` is not a
      // handover and not a second tool.
      const n = who && typeof who[i] === 'string' && who[i] ? normaliseHarness(who[i]) : null;
      const h = n ? n.id : null;
      // Taken BEFORE the window test, so a handover whose second half lands
      // inside the window is still recognised as a handover — the comparison
      // needs the save before it, and that one is often older than the window.
      const changed = h !== null && prevWho !== null && h !== prevWho;
      if (h !== null) prevWho = h;
      if (oldestSeen === null || t < oldestSeen) oldestSeen = t;
      let lane = null;
      if (h !== null) {
        lane = byHarness.get(h);
        if (!lane) {
          lane = { label: n.label, buckets: new Array(PULSE_BUCKET_COUNT).fill(0), events: 0, lastSeenMs: null };
          byHarness.set(h, lane);
        }
        if (lane.lastSeenMs === null || t > lane.lastSeenMs) lane.lastSeenMs = t;
      }
      if (t <= windowStart) { eventsOutsideWindow++; return; }
      const cell = bucketIndex(t, now, bucketMs);
      buckets[cell]++;
      if (changed) harnessChanges[cell] = true;
      if (h !== null) harnessesInWindow.add(h);
      if (lane) { lane.buckets[cell]++; lane.events++; } else eventsWithoutHarness++;
      events++;
      if (oldestCounted === null || t < oldestCounted) oldestCounted = t;
    });
  }

  // NULL ONLY WHEN THERE ARE NO JOURNALS AT ALL. A store that has journals but
  // no usable timestamps in them is a real, drawable state — an empty strip
  // with `clock: 'none'` — and must not be collapsed into "there is no store".
  if (pairsCounted === 0) return null;

  // COVERAGE IS THE FACT-VERSUS-ABSENCE RULE APPLIED TO A CHART.
  //
  // A brand-new store and a dormant one draw the same 28 empty cells, and they
  // mean opposite things. `coversWholeWindow` is true only when something was
  // saved at or before the window opened — i.e. the store demonstrably existed
  // for the whole span — so the renderer can grey the leading cells as "did
  // not exist yet" instead of drawing them as "nothing happened".
  const coversWholeWindow = oldestSeen !== null && oldestSeen <= windowStart;

  // Newest-seen first; the object is keyed by id, the array is the order.
  const laneIds = [...byHarness.keys()].sort((a, b) => (byHarness.get(b).lastSeenMs - byHarness.get(a).lastSeenMs)
    || (a < b ? -1 : a > b ? 1 : 0));
  const byHarnessOut = {};
  for (const id of laneIds) {
    const l = byHarness.get(id);
    byHarnessOut[id] = {
      label: l.label,
      buckets: l.buckets,
      events: l.events,
      lastSeenAt: l.lastSeenMs === null ? null : new Date(l.lastSeenMs).toISOString(),
    };
  }

  return {
    windowSeconds: PULSE_WINDOW_SECONDS,
    bucketSeconds: PULSE_BUCKET_SECONDS,
    buckets,
    // One boolean per bucket, same length and same anchoring as `buckets`.
    harnessChanges,
    // How many DISTINCT tools wrote inside the window. 0 when no save named
    // one — which is not "one tool", and the label must not say so. Counted
    // over NORMALISED ids since v3.74.0 (D1): one tool typed two ways is one.
    harnessCount: harnessesInWindow.size,
    // v3.74.0 (D4) — one lane per tool: {label, buckets[28], events,
    // lastSeenAt}. Every tool seen in the tails read, inside the window or
    // not. Buckets are aligned with `buckets` above.
    byHarness: byHarnessOut,
    // The ids of `byHarness`, newest-seen first.
    harnesses: laneIds,
    // Saves inside the window that named no tool: in `events`, in no lane.
    eventsWithoutHarness,
    // A LOWER BOUND, DISCLOSED, for the lanes: any journal read only from its
    // tail can hide older saves — and a tool whose every save is hidden has
    // no lane at all. `lastSeenAt` is "last seen", never "last save".
    byHarnessFloor: pairsTruncated > 0,
    byHarnessNote: pairsTruncated > 0
      ? `At least these counts: ${pairsTruncated} save history file${pairsTruncated === 1 ? ' was' : 's were'} read only from `
        + `the newest ${tailKb()} KB, so older saves — and a tool that only saved there — may be missing. `
        + 'Dates are when a tool was last seen in what was read.'
      : null,
    events,
    eventsOutsideWindow,
    pairsCounted,
    // A LOWER BOUND, DISCLOSED. Any pair here had more history than the 16 KB
    // journal tail could reach, so its older cells under-count. Derived from
    // readTail's own signal — see readPairJournalFacts.
    pairsTruncated,
    // 'agent' means every counted event came from a journal line's own `at`.
    // There is no other value it could take: this module never reads an mtime
    // into the pulse, so there is deliberately no 'file' and no 'mixed'.
    clock: (events + eventsOutsideWindow) > 0 ? 'agent' : 'none',
    oldestEventAt: oldestCounted === null ? null : new Date(oldestCounted).toISOString(),
    coversWholeWindow,
    // Cells BEFORE this index are unknown, not empty. When the store provably
    // predates the window there is nothing unknown, so it is 0. When nothing
    // at all was counted it is PULSE_BUCKET_COUNT — one past the last cell,
    // meaning "no cell is known", which is the honest answer and still an int.
    firstKnownBucket: coversWholeWindow ? 0
      : (oldestCounted === null ? PULSE_BUCKET_COUNT
        : bucketIndex(oldestCounted, now, bucketMs)),
  };
}

/** The journal tail the index reads, in KB — the store's own constant. */
function tailKb() {
  const b = workingStore.INDEX_JOURNAL_TAIL_BYTES;
  return Number.isInteger(b) && b > 0 ? Math.round(b / 1024) : 16;
}

/**
 * Which cell an in-window (or future) timestamp belongs to.
 *
 * Counting BACK from `now` rather than forward from the window start: the
 * newest cell is then 27 by construction for anything at or after `now -
 * bucket`, and the "is `now` itself in the last cell or one past the end?"
 * off-by-one simply cannot arise. The clamp catches future timestamps only.
 */
function bucketIndex(t, now, bucketMs) {
  const back = Math.floor((now - t) / bucketMs);
  const i = PULSE_BUCKET_COUNT - 1 - back;
  return i < 0 ? 0 : (i > PULSE_BUCKET_COUNT - 1 ? PULSE_BUCKET_COUNT - 1 : i);
}

// ─────────────────────────────────────────────────────────────────────────
// The remote observation
// ─────────────────────────────────────────────────────────────────────────

/**
 * Keep what a completed remote check said (sync.js's payload): the incoming file
 * paths, at most 20, and whether it could ask. The Setup check and the computers
 * list name the computer a waiting handoff came from with them. `null`, or an
 * install without a Backup repository, forgets it: that is never "0 waiting".
 * @returns {boolean} true when it was kept
 */
export function noteRemoteStatus(payload, now = Date.now()) {
  if (payload !== null && payload !== undefined && typeof payload !== 'object') return false;
  if (!payload || payload.configured !== true) { _remoteFiles = null; return false; }
  _remoteFiles = {
    at: Number.isFinite(now) ? now : Date.now(),
    checkedAt: typeof payload.checkedAt === 'string' ? payload.checkedAt : null,
    ok: payload.remoteChecked !== false,
    files: Array.isArray(payload.files) ? payload.files.filter((f) => typeof f === 'string').slice(0, 20) : [],
    behindFiles: Number.isInteger(payload.behindFiles) ? payload.behindFiles : null,   // null = could not ask
  };
  return true;
}

/** Test seam. Drops any recorded observation. */
export function __resetRemoteObservation() { _remoteFiles = null; }

let _remoteFiles = null;
/**
 * v3.77.0 — the last remote check's incoming file paths, or null when none was
 * made or it is older than REMOTE_OBSERVATION_MAX_AGE_MS. No fetch, ever.
 */
export function readRemoteIncoming(now = Date.now()) {
  if (!_remoteFiles) return null;
  if (now - _remoteFiles.at >= REMOTE_OBSERVATION_MAX_AGE_MS) return null;
  return { ..._remoteFiles, files: _remoteFiles.files.slice() };
}

// ─────────────────────────────────────────────────────────────────────────
// Row projection
// ─────────────────────────────────────────────────────────────────────────

/** `computePulse`, but a throw costs the picture and never the answer: null, and a warning that says why. */
export function safePulse(pairs, now, warnings) {
  try {
    return computePulse(pairs, now);
  } catch (err) {
    warnings.push({
      code: 'pulse-unavailable',
      message: 'The save pulse could not be computed, so no heartbeat is shown.',
      detail: err && err.message ? String(err.message).slice(0, 200) : null,
    });
    // NULL, never an empty strip. 28 zeroes would be a confident claim that
    // nothing was saved this week, made by a computation that failed.
    return null;
  }
}

/**
 * The trailing installation id of a `<hostname-slug>-<install-id>` segment, or
 * null when there is not one.
 *
 * The SHAPE COMES FROM working-state.js's own INSTALL_ID_RE rather than from a
 * second regex written beside it — a local `/-[0-9a-f]+$/` would be free to
 * drift from the id that module actually mints, and would already be wrong
 * about the length bounds.
 *
 * `lastIndexOf` and not a split: a hostname may contain hyphens
 * (`alices-macbook-pro`), and only the final segment is ever the id. `i <= 0`
 * rejects both "no hyphen at all" and a leading hyphen, so a bare hostname
 * yields null and can never match anything.
 *
 * EXPORTED (v3.78.0) for the Setup check's Computers fold, which groups a
 * project's machine folders by installation — the same rule, never a copy.
 */
export function installIdOf(machine) {
  if (typeof machine !== 'string') return null;
  const i = machine.lastIndexOf('-');
  if (i <= 0) return null;
  const tail = machine.slice(i + 1);
  return INSTALL_ID_RE.test(tail) ? tail : null;
}

// ─────────────────────────────────────────────────────────────────────────
// Projects inside a domain — and the domain's own project at the state root
// ─────────────────────────────────────────────────────────────────────────

/**
 * The two calls getStoreActivity makes, over the real store or a test's. The store
 * takes the domain first and the project in its options; only this place knows that.
 */
export function storeAdapter(store) {
  const s = store && typeof store === 'object' ? store : {};

  return {
    /**
     * Every (domain, project) that has state, newest first.
     *
     * `isDefaultProject` is NORMALISED here and nowhere else: the store sets
     * it on every row it returns, and the fallback below is for a fake that
     * supplies rows without it. Downstream reads the field and never re-derives
     * it, because re-deriving a filesystem fact from a name is how two readers
     * come to disagree about which path a handoff lives at.
     */
    async listProjects() {
      const res = await s.listAllProjects();
      const projects = (res && Array.isArray(res.projects) ? res.projects : [])
        .filter((p) => p && typeof p.domain === 'string' && typeof p.project === 'string')
        .map((p) => ({
          ...p,
          isDefaultProject: p.isDefaultProject === true || p.project === p.domain,
        }));
      return {
        projects,
        truncated: !!(res && res.truncated === true),
        // The TRUE total, when the store reports one. `null` is "the store
        // did not say", which is a different fact from a number and is
        // rendered as one — see the truncation warning below.
        total: res && Number.isInteger(res.total) ? res.total : null,
      };
    },

    /** The (scope, machine) index for one project. */
    async listScopes(domain, project, opts) {
      return s.listWorkingScopes(domain, { ...(opts || {}), project });
    },
  };
}

/** What a project is called where there is room for one line: its domain too only when the domain holds several, or differs. */
export function projectLabel(domain, project, projectsInDomain) {
  const p = typeof project === 'string' && project ? project : null;
  const d = typeof domain === 'string' && domain ? domain : null;
  if (!p) return d || '(unnamed)';
  if (!d) return p;
  return Number.isInteger(projectsInDomain) && projectsInDomain > 1 ? `${d} / ${p}` : p;
}

// ─────────────────────────────────────────────────────────────────────────
// The one call
// ─────────────────────────────────────────────────────────────────────────

/**
 * The store half of the MCP bridge page's "Across projects" reading
 * (v3.66.0): every project, and how many saves landed in the last seven days.
 *
 *   getStoreActivity({now, store}) → {ok, projects, total, truncated, pulse}
 *
 * `listAllProjects`, then `listWorkingScopes({withSaveTimes})` per project, and
 * `computePulse` over them; nothing else, because Settings reads it often.
 *
 * Never throws: an unreadable domains folder answers `ok: false` with
 * `pulse: null` and `projects: null` — not measured, not empty.
 */
export async function getStoreActivity(opts = {}) {
  const now = Number.isFinite(opts && opts.now) ? opts.now : Date.now();
  const store = storeAdapter(opts && opts.store ? opts.store : workingStore);
  let enumerated;
  try {
    enumerated = await store.listProjects();
  } catch {
    return { ok: false, projects: null, total: null, truncated: false, pulse: null };
  }
  const scanned = enumerated.projects.slice(0, TRAY_MAX_PROJECTS);
  const perDomain = new Map();
  for (const p of scanned) perDomain.set(p.domain, (perDomain.get(p.domain) || 0) + 1);
  const projects = [];
  const pulseInput = [];
  for (const entry of scanned) {
    projects.push({
      domain: entry.domain,
      project: entry.project,
      projectLabel: projectLabel(entry.domain, entry.project, perDomain.get(entry.domain) || 1),
      isDefaultProject: entry.isDefaultProject === true,
    });
    let idx;
    try { idx = await store.listScopes(entry.domain, entry.project, { withSaveTimes: true }); } catch { continue; }
    if (!idx || !idx.ok || !Array.isArray(idx.scopes)) continue;
    // v3.88.0 (Settings › Across projects): this project's own save times,
    // across every work-stream, for the route to count in ITS window. Read
    // from the same listing the pulse reads — no second pass over the store.
    // `saveTimesCapped`: a journal was read only from its newest 16 KB, so a
    // count over these times is a floor. `savedAtMax`: the newest handoff
    // write, which a truncated journal cannot hide.
    const own = projects[projects.length - 1];
    own.saveTimes = [];
    own.saveTimesCapped = false;
    own.savedAtMax = null;
    own.cappedFrom = null;
    for (const p of idx.scopes) {
      if (!p || typeof p.scope !== 'string' || typeof p.machine !== 'string') continue;
      if (Array.isArray(p.saveTimes)) for (const t of p.saveTimes) if (Number.isFinite(t)) own.saveTimes.push(t);
      // The oldest save a TRUNCATED journal still showed: anything older may
      // be missing, so a window that starts before it is a floor.
      if (p.journalTailTruncated === true) {
        own.saveTimesCapped = true;
        const first = Array.isArray(p.saveTimes) && p.saveTimes.length ? Math.min(...p.saveTimes.filter(Number.isFinite)) : Infinity;
        if (!Number.isFinite(own.cappedFrom) || first > own.cappedFrom) own.cappedFrom = first;
      }
      const w = typeof p.writtenAt === 'string' ? Date.parse(p.writtenAt) : NaN;
      if (Number.isFinite(w) && (own.savedAtMax === null || w > own.savedAtMax)) own.savedAtMax = w;
      pulseInput.push({
        saveTimes: Array.isArray(p.saveTimes) ? p.saveTimes : null,
        saveHarnesses: Array.isArray(p.saveHarnesses) ? p.saveHarnesses : null,
        journalTailTruncated: p.journalTailTruncated === true,
      });
    }
  }
  const trueTotal = Number.isInteger(enumerated.total)
    ? Math.max(enumerated.total, enumerated.projects.length) : null;
  return {
    ok: true,
    projects,
    total: trueTotal,
    truncated: enumerated.projects.length > scanned.length || enumerated.truncated === true,
    pulse: safePulse(pulseInput, now, []),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// The handoff, as one pasteable document
// ─────────────────────────────────────────────────────────────────────────

/**
 * src/brain/tray-summary.js — ONE cheap call for the menubar widget.
 *
 * `getTraySummary()` is the whole data surface of the tray: the shell calls
 * it, renders what comes back, and asks nothing else. It is a PROJECTION over
 * the working-state store, not a second inventory of it.
 *
 * ── WHY THIS IS ITS OWN MODULE AND NOT PART OF working-state.js ───────────
 *
 * Three reasons, in order of weight.
 *
 * 1. THE STORE HAS NO NOTION OF "HOW MANY PROJECTS", AND THAT IS DELIBERATE.
 *    Every function in working-state.js takes a `project` and answers about
 *    that project. `src/routes/memory.js` says so in its own docblock and
 *    owns `MAX_PROJECTS` for exactly that reason — the cross-project cap is
 *    the *consumer's* bound, not the store's. A function that enumerates
 *    domains would be the first thing in the store to know that domains come
 *    in a list, and every later reader would reasonably conclude the store
 *    owns that concept.
 *
 * 2. THIS ROW CARRIES FACTS THE STORE DOES NOT OWN. `remote` is a Personal
 *    Sync fact; `brief` is a stat the route layer already had to compute for
 *    itself. Putting either inside the store would drag `sync.js` into the
 *    import graph of a module the MCP server loads on every spawn — and the
 *    MCP's stdout-discipline rule is stated over exactly that reachable
 *    import graph.
 *
 * 3. working-state.js is already 2,600+ lines and is the file every audit of
 *    this feature has to read end to end. A projection for one surface does
 *    not belong in it.
 *
 * What this module deliberately does NOT do is re-walk the tree. It calls
 * `listWorkingScopes` — the same function the app view and the MCP call — so
 * the tray and the app can never come to disagree about what is on disk.
 * That is the rule `routes/memory.js` records when it refuses a "cheaper
 * hand-rolled walker".
 *
 * ── THIS MODULE MAKES NO NETWORK CALL, AND THAT IS STRUCTURAL ─────────────
 *
 * It does not import `src/brain/sync.js`. Not the constants, not the types,
 * nothing — so no edit to this file can reach `getRemoteStatus()`, which is a
 * real `git fetch` behind a TTL cache, without first adding an import that a
 * reviewer will see. That is a stronger guarantee than "we only call it when
 * the cache is warm", and it is the only one available, because sync.js
 * exposes no way to READ its cache without also being willing to fill it:
 *
 *     getRemoteStatus({maxAgeMs}) -> cache hit ? return : git fetch
 *
 * There is no peek. `maxAgeMs: 0` does not help — `remoteCacheTtl` returns 0
 * for a successful payload, so `(now - at) < 0` is false and the call fetches.
 * A second fetch site is not a theoretical cost here: v3.9.1 put one behind
 * the sync badge and it aborted the user's own pull 11 times out of 12 over a
 * ref lock. So the tray does not get one.
 *
 * Instead `remote` is an OBSERVATION: whatever the last completed remote
 * check said, handed to `noteRemoteStatus()` by whoever ran it. See that
 * function for who is expected to call it and why the field is null until
 * they do.
 *
 * ── COST ──────────────────────────────────────────────────────────────────
 *
 * Exactly what `GET /api/memory` costs, which the navbar badge already polls:
 * `listDomains()` (one readdir + one stat per candidate) plus, per project,
 * `listWorkingScopes()` — one stat per (scope, machine) pair and one 16 KB
 * journal tail read per pair it returns, bounded by MAX_INDEX_ENTRIES. No
 * LLM, no network, no subprocess, no write to the state store.
 *
 * The `pulse` strip adds NO file I/O to that. Every timestamp it buckets was
 * already read and already parsed to compute a row's age — `journalFacts` then
 * discarded all but the newest (54 of 65 lines on the maintainer's real
 * store). The heartbeat is those numbers kept rather than thrown away; see
 * `computePulse` and working-state.js's `withSaveTimes` opt-in.
 *
 * ── EVERY NUMBER IS A MEASUREMENT OR A NULL ───────────────────────────────
 *
 * An age that is not known arrives as `null`, never as 0 and never as a
 * string. A cap that was hit is reported in `warnings` with the TRUE total
 * beside it, so a cap can never be read as a measurement. Both rules are this
 * repo's, applied here rather than restated.
 */

import { stat } from 'fs/promises';
import { listDomains, getDomainStats } from './files.js';
import { readDomainIdentities } from './domain-identity.js';
// v3.66.0 — the usage log, for the per-project capture reading. Pure reads of
// content-free lines; this module reaches neither `sync.js` nor
// `child_process` (`paths.js`, `mcp-clients.js` and Node's `fs`/`crypto`
// only), and test-tray-summary.js §6 re-walks the graph with it included.
import { readUsageLinesUnion, summariseSessionsByProject } from './mcp-usage.js';
import {
  resolveInsideState,
  machineId,
  hostSlug,
  BRIEF_FILENAME,
  INSTALL_ID_RE,
} from './working-state.js';
/**
 * The store, as a NAMESPACE and not as named imports.
 *
 * ── WHY, AND IT IS NOT STYLE ──────────────────────────────────────────────
 *
 * v3.48.0 splits a domain into PROJECTS, and the store grew `listAllProjects`
 * / `listProjects` plus a `project` option on `listWorkingScopes` and
 * `readWorkingState`. A NAMED import of an export that is not there fails at
 * LINK time and takes the whole module with it — and this module is loaded by
 * the menubar shell, where a module that fails to import is a widget that is
 * simply absent, with no error anywhere a user will look. Read off a namespace,
 * the same mistake is a `TypeError` inside one try/catch, which the tray
 * already renders as a warning row.
 *
 * `readWorkingState` in particular is still the store's own READ path, imported
 * rather than reimplemented — see `getHandoffMarkdown` at the foot of this file
 * for why a second reader here would be a route to a clipboard that bypasses
 * the read-side sanitiser. It is reached through `storeAdapter`, never copied.
 */
import * as workingStore from './working-state.js';
// v3.74.0 (D1) — one tool, one name. Pure; see harness-names.js.
import { normaliseHarness } from './harness-names.js';
// v3.70.0 — the open project's SESSION START, measured by the one function
// the app's step ④ calls (src/brain/session-start.js), so the widget's line
// is the app's reading and never a figure of its own.
import { sessionStartReport, sessionStartBrief } from './session-start.js';

/** Rows the panel asks for when it does not say. §1.3's eight-row layout. */
export const TRAY_DEFAULT_LIMIT = 8;

/**
 * Hard ceiling on rows, whatever the caller asks for. Well above the panel's
 * eight so an "expanded" view is possible, well below MAX_INDEX_ENTRIES so a
 * caller cannot turn a menubar poll into a full index dump by passing a large
 * number.
 */
export const TRAY_MAX_LIMIT = 40;

/**
 * Projects scanned. DELIBERATELY THE SAME NUMBER as `MAX_PROJECTS` in
 * src/routes/memory.js, and not imported from it: `src/brain/` must not
 * import from `src/routes/`, and duplicating one integer is the lesser evil
 * against inverting the dependency.
 *
 * Matching matters more than the value does. A tighter cap here would make
 * the tray say "nothing saved" about a project the app's Agent memory view
 * lists happily — two surfaces over one store disagreeing about what exists,
 * which is the failure this whole module is arranged to avoid. If one of
 * these two ever moves, move both.
 */
export const TRAY_MAX_PROJECTS = 200;

/**
 * How long an observed remote answer stays worth showing.
 *
 * Numerically equal to sync.js's REMOTE_CHECK_TTL_MS, and NOT imported from
 * it — see the module docblock: this file must not import sync.js at all, and
 * a constant is not worth breaking that for. It is an upper bound on staleness
 * for a fact whose own producer already refuses to reuse an answer older than
 * this, so the two can only ever agree or this one can be stricter.
 */
export const REMOTE_OBSERVATION_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * How many harness collisions are named individually before the rest are
 * reported as a count. Each collision names a specific folder the user has to
 * decide about, so they are NOT aggregated the way a repeated pipeline warning
 * is; this cap exists only so a pathological store cannot flood the payload.
 */
const MAX_LISTED_COLLISIONS = 10;

// ─────────────────────────────────────────────────────────────────────────
// v3.66.0 — the three readings the widget draws as bars
// ─────────────────────────────────────────────────────────────────────────

/**
 * The capture window: THIRTY DAYS, the same default the Context view's capture
 * meter asks for (`GET /api/memory/:domain/:project/capture`, `since` default).
 * A widget bar and the app's meter for one project must be the same reading,
 * so the window is the same number; the suite pins the two against each other.
 */
export const TRAY_CAPTURE_WINDOW_DAYS = 30;
export const TRAY_CAPTURE_WINDOW_MS = TRAY_CAPTURE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/**
 * A project's documents, reduced to the ONE budget reading that applies.
 *
 * THE APP'S RULE, restated rather than invented (`foundationsBudgetWarning`
 * in the Context view): once ANY document is flagged read-first, the reading
 * that matters is the read-first set against the BOOTSTRAP's reading budget
 * (CONTEXT_MAX_BYTES_DEFAULT, 120 KB — what one session is handed); with
 * nothing flagged it is everything stored against the PROJECT budget
 * (FOUNDATIONS_BUDGET_BYTES, 200 KB). A bar against 200 KB while the app warns
 * about 120 KB would be the widget and the app disagreeing about which budget
 * is exceeded — so both numbers ride here NAMED APART and `basis` says which
 * one the bar is drawn against.
 *
 * `null` when the index could not be read honestly: the store refused
 * (`ok: false`), the manifest is unreadable (its zeros are defaults, not a
 * measurement), or the input is not an index at all. A project with no
 * documents is a measured zero, not null.
 */
export function documentsReading(f) {
  if (!f || typeof f !== 'object' || f.ok !== true || f.manifestError) return null;
  const int = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  const totalBytes = int(f.totalBytes);
  const budgetBytes = int(f.budgetBytes);
  const readFirstCount = int(f.readFirstCount);
  const readFirstBytes = int(f.readFirstBytes);
  const readFirstBudgetBytes = int(f.readFirstBudgetBytes);
  if (totalBytes === null || budgetBytes === null || readFirstCount === null
      || readFirstBytes === null || readFirstBudgetBytes === null) return null;
  const flagged = readFirstCount > 0;
  const amountBytes = flagged ? readFirstBytes : totalBytes;
  const applicableBudgetBytes = flagged ? readFirstBudgetBytes : budgetBytes;
  return {
    count: int(f.count) ?? (Array.isArray(f.documents) ? f.documents.length : null),
    totalBytes,
    budgetBytes,
    budgetExceeded: totalBytes > budgetBytes,
    readFirstCount,
    readFirstBytes,
    readFirstBudgetBytes,
    readFirstBudgetExceeded: readFirstBytes > readFirstBudgetBytes,
    // THE BAR: which reading, its amount, its denominator, and whether it is
    // over. `exceeded` is the only thing that may turn a bar danger-toned.
    basis: flagged ? 'read-first' : 'stored',
    amountBytes,
    applicableBudgetBytes,
    exceeded: amountBytes > applicableBudgetBytes,
  };
}

/**
 * One project's capture reading, out of `summariseSessionsByProject`'s rows.
 *
 * ABSENT IS NOT ZERO. `logPresent: false` (no usage log on this machine, or it
 * could not be read) answers `null` — "not measured" — so the widget draws no
 * bar and says so. With a log, a project that has no row in the window is a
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
 * THE CAPTURE BAR'S DENOMINATOR — ONE derivation for the menubar and the app
 * (v3.72.1, truth audit tray F1). The busiest project's sessions-that-saved
 * over EVERY project the usage log names in the window: store projects and
 * log-only ones (deleted, renamed, or held on another machine's store) alike.
 *
 * The tray used to take the max over the STORE's projects only, while the
 * app's "Across projects" block (routes/mcp.js) takes it over its rows, which
 * include the log-only ones — so when a log-only project was the busiest the
 * two bars for one project, both captioned "against the busiest project (N
 * saved)", named two different N. A store project's reading IS its log row
 * (`captureFor` joins by name), so the log-wide max is exactly the app's
 * figure. Null without a log: a denominator of an untaken reading is not 0.
 */
export function busiestSavedOf(logProjects, logPresent) {
  if (!logPresent) return null;
  let m = 0;
  for (const r of (Array.isArray(logProjects) ? logProjects : [])) {
    if (r && Number.isInteger(r.sessionsSaved) && r.sessionsSaved > m) m = r.sessionsSaved;
  }
  return m;
}

/**
 * THE WINDOW A USAGE LOG REALLY COVERS (v3.74.0, D5) — one derivation, for
 * the widget and for the app's Settings › Across projects (routes/mcp.js),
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

/**
 * Read the union of usage logs and reduce it per project, never throwing.
 * `usage` is a TEST-ONLY seam: `{present, files, records}` in place of a read.
 */
async function readCapture(now, usage) {
  const since = now - TRAY_CAPTURE_WINDOW_MS;
  const meta = {
    logPresent: false, logFiles: 0,
    since: new Date(since).toISOString(), windowDays: TRAY_CAPTURE_WINDOW_DAYS,
    busiestSaved: null, legacyLines: null, selfTestLines: null, error: null,
    // ── v3.74.0 (D5): THE WINDOW THE LOG ACTUALLY COVERS ─────────────────
    //
    // `windowDays` is the window ASKED for (30). A usage log that began five
    // days ago cannot support a 30-day claim, so the reading's true span is
    // reported beside it: `logStartsAt` (the oldest line in the log),
    // `windowStartsAt` = the later of that and `since`, and
    // `windowDaysCovered` = how many days that really is. `windowCovered` is
    // true only when the log reaches back to `since`. Null without a log.
    logStartsAt: null, windowStartsAt: null, windowDaysCovered: null, windowCovered: null,
    // WHAT A "SESSION" HERE IS: an MCP bridge process id, not a conversation.
    unit: 'mcp-bridge-process',
  };
  let byName = new Map();
  try {
    const u = usage && typeof usage === 'object' ? usage : await readUsageLinesUnion();
    meta.logPresent = u.present === true;
    meta.logFiles = Number.isInteger(u.files) ? u.files : (meta.logPresent ? 1 : 0);
    if (meta.logPresent) {
      Object.assign(meta, captureWindowFacts(u.records, since, now));
      const sum = summariseSessionsByProject(u.records || [], { since });
      byName = new Map(sum.projects.map((r) => [r.project, r]));
      meta.busiestSaved = busiestSavedOf(sum.projects, true);
      meta.legacyLines = sum.totals.legacyLines;
      meta.selfTestLines = sum.totals.selfTestLines;
    }
  } catch (err) {
    // A log that cannot be read is reported as NOT MEASURED, never as zero.
    meta.logPresent = false;
    meta.error = err && err.message ? String(err.message).slice(0, 200) : 'usage log unavailable';
    byName = new Map();
  }
  return { meta, byName };
}

/**
 * Every domain's page count, in `listDomains()` order. `slot` is the domain's
 * RECORDED identity slot (v3.76.0, src/brain/domain-identity.js) — the one the
 * app's `identitySlotClass(slot)` paints its dot with, so the widget's bar
 * wears the same colour. `index` stays as the list position (a tie-break
 * only); it is NOT the colour, because a position moves when a domain is
 * added or deleted. `slot` is null when the identity files could not be read
 * — the bar is then neutral, never a guessed colour.
 *
 * THE SAME FUNCTION THE APP READS. `getDomainStats` is what
 * `GET /api/domains/stats` answers with, so the widget's "687 pages" and the
 * app's are one count by construction (entities + concepts + summaries +
 * other, index.md/log.md excluded). It costs a small CLAUDE.md read and a
 * conversations readdir per domain beyond the page walk; a separate
 * dirent-only counter would be cheaper and would be a second definition of
 * "a page" — the parity rule forbids the widget a fact the app states
 * differently.
 *
 * `null` for the whole list when the domains folder cannot be listed; a
 * domain whose stats threw keeps its row with `pageCount: null`.
 */
async function readDomainPages(warnings, statsFn = getDomainStats) {
  let names;
  try { names = await listDomains(); } catch (err) {
    warnings.push({
      code: 'domains-pages-unreadable',
      message: 'Could not list the domains, so no page counts are shown.',
      detail: err && err.code ? String(err.code) : null,
    });
    return null;
  }
  let slots = null;
  try { slots = (await readDomainIdentities(names)).slots; } catch { slots = null; }
  const out = [];
  for (let i = 0; i < names.length; i++) {
    const domain = names[i];
    let st = null;
    try { st = await statsFn(domain); } catch { st = null; }
    const int = (v) => (st && Number.isInteger(v) && v >= 0 ? v : null);
    out.push({
      domain,
      index: i,
      slot: slots && Number.isInteger(slots.get(domain)) ? slots.get(domain) : null,
      displayName: st && typeof st.displayName === 'string' ? st.displayName : domain,
      pageCount: int(st && st.pageCount),
      entities: int(st && st.pageCounts && st.pageCounts.entities),
      concepts: int(st && st.pageCounts && st.pageCounts.concepts),
      summaries: int(st && st.pageCounts && st.pageCounts.summaries),
      readonly: st ? st.readonly === true : null,
    });
  }
  return out;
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
  // That is the only thing this widget draws that speaks directly to "is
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
        + `the newest ${tailKb()} KB, so older saves — and an agent harness that only saved there — may be missing. `
        + 'Dates are when an agent harness was last seen in what was read.'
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

let _remoteObservation = null;   // { at: epochMs, remote: {...} }

/**
 * Record the result of a remote check somebody ELSE performed.
 *
 * ── WHO CALLS THIS, AND WHY IT IS NOT AN UNWIRED FIELD ───────────────────
 *
 * The menubar panel fetches the unpulled-remote count ON OPEN and never on a
 * timer — that is a decision with a measured argument behind it
 * (docs/roadmap-menubar-widget.md §2.9(b)): the question is only actionable
 * at the moment the panel is open, and a background timer buys a slightly
 * fresher badge in exchange for The Curator phoning GitHub forever behind a
 * closed menu, on battery, possibly metered.
 *
 * So the *fetch* belongs to the panel, and this function is where the panel
 * hands the answer back so the next `getTraySummary()` — which may be driven
 * by a filesystem watch a second later, with the panel still open — can
 * render it without asking again.
 *
 * TWO FEEDERS, AND THE SECOND ONE IS WHY THE FIRST WAS NOT ENOUGH.
 *
 *  1. `src/routes/sync.js` calls this on every `GET /api/sync/remote-status`,
 *     which the shell's sync badge polls — keeping the observation warm for
 *     free, with no additional fetch anywhere.
 *  2. `desktop/main.js`'s `maybeCheckRemote()`, on a tray MENU OPEN.
 *
 * Feeder 1 alone left this field DEAD in the tray's normal state, and the
 * paragraph above used to describe a fetch-on-open that did not exist. The
 * frontend drives that endpoint from `refreshSyncRemoteBadgeIfVisible()`,
 * which declines to fetch while `document.hidden` — correct on its own terms,
 * and it means that with the window CLOSED, which is the only state the tray
 * exists for, no observation ever arrived and any existing one expired after
 * REMOTE_OBSERVATION_MAX_AGE_MS. The multi-machine signal was inert exactly
 * where it was needed. Nothing rendered wrongly; the line simply never
 * appeared.
 *
 * Feeder 2 closes that, and the argument for its shape — why a menu open and
 * never a timer, and what was and was not verified about racing the user's
 * own pull — is in `desktop/lib/tray-remote.js`. What matters HERE is only
 * that this module still makes no network call and still imports no sync.js:
 * the shell does the asking and hands the answer back through this function,
 * which is the same contract feeder 1 already used.
 *
 * Until something calls this, `remote` is `null` — which is the honest answer
 * ("nobody has checked") and is exactly what the contract asks for in place
 * of triggering a fetch.
 *
 * @param {object|null} payload  a `getRemoteStatus()` result, or null to clear.
 * @returns {boolean} whether anything was recorded.
 */
export function noteRemoteStatus(payload, now = Date.now()) {
  if (payload === null || payload === undefined) { _remoteObservation = null; _remoteFiles = null; return false; }
  if (typeof payload !== 'object') return false;
  // An unconfigured install has no remote at all. That is not an observation
  // of "0 waiting" and must not be stored as one.
  if (payload.configured !== true) { _remoteObservation = null; _remoteFiles = null; return false; }

  // `behindFiles` is null on a FAILED check by sync.js's own honesty rule, and
  // it is carried through as null. "We could not ask" and "there is nothing
  // waiting" are different facts; collapsing them here would undo the rule at
  // the one place it is consumed.
  // v3.77.0 — the incoming FILE PATHS (at most 20, sync.js's preview), kept
  // APART from the observation the tray renders so its shape is unchanged.
  // The Setup check names the machine a waiting handoff came from with them.
  _remoteFiles = {
    at: Number.isFinite(now) ? now : Date.now(),
    checkedAt: typeof payload.checkedAt === 'string' ? payload.checkedAt : null,
    ok: payload.remoteChecked !== false,
    files: Array.isArray(payload.files) ? payload.files.filter((f) => typeof f === 'string').slice(0, 20) : [],
    behindFiles: Number.isInteger(payload.behindFiles) ? payload.behindFiles : null,
  };
  _remoteObservation = {
    at: Number.isFinite(now) ? now : Date.now(),
    remote: {
      // `ok` IS THE THIRD STATE, AND WITHOUT IT THE FIRST TWO COLLAPSE.
      //
      // This module has always kept "we could not ask" apart from "there is
      // nothing waiting" — that is the honesty rule, and the failed-check
      // observation carries null counts and a real `checkedAt` to prove it.
      // But the ONLY consumer, tray-model.js's `remoteNotice()`, branches on
      // `remote.ok === false`, and nothing here ever emitted an `ok`. So a
      // failed check reached the menu as `{behindFiles: null, …}`, took the
      // "no number to show" exit, and rendered as NOTHING — byte-identical to
      // never having checked. The distinction survived the store and died at
      // the model.
      //
      // That was tolerable while nothing ever triggered a check: absence is
      // honest when the normal state is "nobody asked". It stops being
      // tolerable the moment the tray asks on its own (see the shell's
      // on-open check), because then silence is read as an answer.
      //
      // `remoteChecked` is what sync.js's own `runRemoteCheck` sets on both
      // arms, so it is the authoritative field. It is read STRICTLY for
      // failure and leniently otherwise: only an explicit `false` becomes a
      // reported failure, so a payload from some other shape that omits the
      // field is not accused of having failed.
      ok: payload.remoteChecked !== false,
      behindFiles: Number.isInteger(payload.behindFiles) ? payload.behindFiles : null,
      behindCommits: Number.isInteger(payload.behindCommits) ? payload.behindCommits : null,
      checkedAt: typeof payload.checkedAt === 'string' ? payload.checkedAt : null,
    },
  };
  return true;
}

/** Test seam. Drops any recorded observation. */
export function __resetRemoteObservation() { _remoteObservation = null; _remoteFiles = null; }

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

/**
 * The observation, or null once it is older than
 * REMOTE_OBSERVATION_MAX_AGE_MS. Stale is dropped rather than shown with an
 * age, because a menubar line saying "2 waiting" is read as current and there
 * is no room beside it to say it is not.
 */
function readRemoteObservation(now) {
  if (!_remoteObservation) return null;
  if (now - _remoteObservation.at >= REMOTE_OBSERVATION_MAX_AGE_MS) return null;
  return { ..._remoteObservation.remote };
}

// ─────────────────────────────────────────────────────────────────────────
// Row projection
// ─────────────────────────────────────────────────────────────────────────

/**
 * Which clock a row's age came from, and the age itself.
 *
 * `writtenAt` on a store row is the AGENT's clock, taken from the journal
 * line the agent wrote. `lastWriteAt` is `st.mtime` — when the file last
 * changed on THIS disk, which for state that arrived over Personal Sync is
 * the moment of the pull, not the moment of the save. git rewrites mtime on
 * checkout, so on a multi-machine setup the two differ by however long the
 * handoff sat on the other machine.
 *
 * The tray shows ONE age, so it has to choose — and having chosen, it must
 * say which one it chose. That is `ageSource`. Without it the panel would
 * render "just now" over a day-old handoff and be unable to tell the user it
 * was guessing.
 *
 * `writtenAt` is nullable in the store by design (the journal append is
 * best-effort, and a hand-edited line may carry no usable `at`), so the
 * fallback is a real path and not a defensive one.
 *
 * Both raw facts are ALSO emitted, under names that can only mean one thing,
 * so a consumer that wants §1.3's "written 3 hr ago · arrived just now" line
 * has them without re-deriving anything.
 */
function chooseClock(row) {
  const agentAt = typeof row.writtenAt === 'string' ? row.writtenAt : null;
  const agentAge = Number.isFinite(row.writtenAgeSeconds) ? row.writtenAgeSeconds : null;
  const fileAt = typeof row.lastWriteAt === 'string' ? row.lastWriteAt : null;
  const fileAge = Number.isFinite(row.ageSeconds) ? row.ageSeconds : null;

  // The agent clock wins only when BOTH halves of it are present. A timestamp
  // with no age (or the reverse) would make the panel render one fact from
  // one clock and one from the other.
  const useAgent = agentAt !== null && agentAge !== null;

  return {
    agentWrittenAt: agentAt,
    agentWrittenAgeSeconds: agentAge,
    fileChangedAt: fileAt,
    fileChangedAgeSeconds: fileAge,
    writtenAt: useAgent ? agentAt : fileAt,
    writtenAgeSeconds: useAgent ? agentAge : fileAge,
    // A row exists because `current.md` stat succeeded, so the file clock is
    // always available and `ageSource` is always one of the two literals. It
    // is still computed rather than asserted: a store that ever returns a row
    // without `lastWriteAt` should produce a null age here, not a confident
    // 'file' over a null number.
    ageSource: useAgent ? 'agent' : (fileAt !== null ? 'file' : null),
  };
}

/**
 * `computePulse`, but a throw costs the PICTURE and never the summary.
 *
 * ── FOUND BY A MUTATION, AND IT IS A REAL GAP RATHER THAN A HYPOTHETICAL ───
 *
 * `getTraySummary` documents itself as NEVER THROWING, because a menubar that
 * renders an exception is one the user reads as "the app is broken". Every
 * other risky step in it is inside a `try` — and `computePulse` was called bare
 * from the returned object literal, so an exception anywhere inside it took the
 * whole call with it.
 *
 * That was survivable while the pulse was arithmetic over an array of numbers.
 * It stopped being survivable when the pulse grew a SECOND untrusted array
 * (`saveHarnesses`) whose alignment with the first is a contract another module
 * keeps: the widget's own guarantee should not depend on that contract holding.
 *
 * A mutation deleting one declaration inside the loop reddened the suite by
 * CRASHING rather than by a named assertion — this project's recorded v3.24.1
 * shape — and the crash escaped `getTraySummary` exactly as the docblock says
 * it cannot. This is that hole, closed, with the failure DISCLOSED rather than
 * swallowed: a null pulse draws no strip, and a warning says why.
 *
 * EXPORTED PURELY AS A TEST SEAM, and a mutation forced it — the same reason
 * and the same wording as `machineIdentity` above. `getTraySummary` builds its
 * own `pulseInput` from real store rows, so there is no way to hand the guard a
 * pair that throws through the front door; driving this function directly is
 * the only honest way to prove the catch is reached rather than merely written.
 */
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

/** Absolute ms for ordering. Not an age — ages come from two different `now`s. */
function orderKey(clock) {
  const iso = clock.writtenAt;
  if (typeof iso !== 'string') return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

/**
 * Is this row's `<machine>` folder this installation's own?
 *
 * `machineId()` is the identity every save writes under, so an exact match is
 * identity. A HOSTNAME match is a weaker fact and is reported separately
 * under its own name — a folder can share this host's name and belong to a
 * different installation, which is the entire reason the installation id
 * exists. `readWorkingState` makes the same split for the same reason; this
 * is that rule, not a new one.
 *
 * EXPORTED PURELY AS A TEST SEAM, and it was a mutation that forced it. The
 * `selfInstallId !== null` guard below is only REACHABLE when this install has
 * no parseable installation id — the degraded case where the home directory
 * could not hold `.curator-install-id`. A tempdir install always mints one, so
 * deleting that guard ran GREEN through the whole end-to-end suite: it was
 * masked by the fixture, not redundant. The one honest way to drive it is to
 * hand this function `selfInstallId: null` directly. Same reason `journalFacts`
 * and `computePulse` are exported.
 */
export function machineIdentity(machine, self, host, hostRe, selfInstallId) {
  const exact = machine === self;
  // ── ONE LAPTOP, TWO FOLDER NAMES — and the user was being shown two
  //    computers. MEASURED on the maintainer's own store: `mac-9f3c1a` and
  //    `alices-macbook-pro-9f3c1a` are the same machine, because macOS
  //    re-derives the hostname from DHCP and the folder name followed it. That
  //    is working-state.js's own D10 finding; D10 fixed the GO-FORWARD case by
  //    remembering the folder name instead of recomputing it, but the split it
  //    describes is already on disk and no future save removes it.
  //
  //    An exact-string comparison therefore classified half of his own history
  //    as a remote machine, and the menu rendered a machine name in the slot
  //    that shows a harness for local rows.
  //
  //    THE MATCH IS ON THE INSTALLATION ID AND NOTHING ELSE, which is what
  //    makes it safe. That id is minted once per install and lives in
  //    `.curator-install-id`; two different computers do not share one. The
  //    hostname half — the part that flaps — is deliberately not compared at
  //    all, so `buildbox-a1b2c3` cannot become "this machine" unless it
  //    literally carries this installation's id.
  //
  //    BOTH SIDES MUST HAVE ONE. A degraded install with no id resolves to a
  //    bare hostname, and `installIdOf` returns null for it; two nulls must
  //    never compare equal, or every id-less machine in a synced store would
  //    claim to be this one. The `!== null` guards below are that rule, and the
  //    suite asserts it directly rather than trusting the shape.
  const sameInstall = !exact
    && selfInstallId !== null
    && installIdOf(machine) === selfInstallId;
  return {
    isThisMachine: exact || sameInstall,
    // HOW it matched, because a derived answer that cannot be questioned is
    // one nobody can debug. 'install-id' is the renamed-hostname case above.
    machineMatch: exact ? 'exact' : (sameInstall ? 'install-id' : 'none'),
    isThisHost: machine === host || hostRe.test(machine),
  };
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
 * One adapter over the working-state store, so this module speaks ONE shape
 * and speaks it in exactly one place.
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  A DOMAIN IS WHERE KNOWLEDGE LIVES. A PROJECT IS A THING YOU BUILD.       ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * Up to v3.47.0 the store had ONE state tree per domain, and every reader —
 * this file included — called that tree "the project", because there was
 * exactly one of them. `getTraySummary` walked `listDomains()` and named the
 * result `project`. That word was doing two jobs and the widget could not tell
 * them apart, which is precisely what v3.48.0 splits: `state/<project>/<scope>/
 * <machine>/current.md`, with the DOMAIN'S OWN project — the one whose slug is
 * the domain name — living at the state root, `state/<scope>/<machine>/`, with
 * no project segment at all.
 *
 * ── THE ROOT LAYOUT IS NOT "LEGACY", AND CALLING IT THAT MISLEADS ─────────
 *
 * A pre-v3.48.0 tree is read as the domain's own project, and so is a default
 * project created fresh today: `projectPrefix()` in the store is a pure string
 * comparison that returns `''` whenever the project slug equals the domain, so
 * the root layout is where that project lives FOREVER, not a state it is
 * waiting to be migrated out of. Nothing ever moves. The row therefore carries
 * `isDefaultProject`, the store's own word, and not a word that would tell a
 * later reader the file is old when it may have been written this morning.
 *
 * ── WHY AN ADAPTER AT ALL, NOW THAT THE STORE HAS LANDED ──────────────────
 *
 * Two jobs, both real, neither of them version-skew:
 *
 *  1. IT IS THE TEST SEAM. `getTraySummary({store})` and `getHandoffMarkdown`
 *     take an injected store — the same test-only pattern, and the same
 *     rationale, as `compile.js`'s `opts.generateText`, which is null in
 *     production. The adapter is what lets a fake be dumb: a fake supplies
 *     rows, not a second implementation of the store's ranking.
 *
 *  2. IT IS THE ONE PLACE THE TWO ARGUMENT SHAPES MEET. The store takes the
 *     DOMAIN positionally and the project on its options object
 *     (`listWorkingScopes(domain, {project, withSaveTimes})`), because every
 *     pre-v3.48.0 call site had to keep reading exactly the paths it always
 *     did. This module thinks in (domain, project) PAIRS. Translating in one
 *     function means no call site downstream can get the two the wrong way
 *     round — and getting them the wrong way round is silent: a project name
 *     passed where an options object is expected reads as `{}`, and the store
 *     answers happily about the DEFAULT project instead.
 *
 * There is deliberately NO second arm for a store that does not know about
 * projects. The store ships in this same checkout — the .app wraps it — so no
 * install can have one without the other, and an arm nothing can reach is an
 * arm only a fake ever exercises.
 *
 * @param {object} store  the working-state module, or a fake with the same
 *   shape.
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

    /** The store's own sanitised read. NEVER a second reader here — see
     *  `getHandoffMarkdown`. */
    async read(domain, project, opts) {
      return s.readWorkingState(domain, { ...(opts || {}), project });
    },

    /**
     * Tier 0's INDEX for one project — `listFoundations`, not
     * `readWorkingState`. The index never opens a document body; it only
     * stats/hashes what `computeFreshness` needs, which is the cheapest
     * honest source for "is anything stale" that this store exposes. Going
     * through `readWorkingState` instead would pull `current.md`, the brief
     * and a journal tail along for a fact that is two integers.
     */
    async foundations(domain, project) {
      return s.listFoundations(domain, project);
    },
  };
}

/**
 * What a project is CALLED on a widget that has room for one line.
 *
 * `domain / project` when the domain holds more than one project, and the bare
 * project name when it holds exactly one.
 *
 * ── WHY THE DOMAIN IS CONDITIONAL AND NOT ALWAYS PRESENT ──────────────────
 *
 * The same drop-constant rule the rows already live by: a token identical on
 * every row it could appear on distinguishes nothing, so it is pure width. A
 * user whose `articles` domain holds one project called `articles` (the
 * domain's own default project) would otherwise read `articles / articles` on every header of every
 * menu, forever.
 *
 * It comes straight back the moment the domain holds two, because at that point
 * the domain is the only thing that says WHICH `main` you are looking at.
 *
 * Computed HERE, in the producer, because the count it depends on is a fact
 * about the STORE (how many projects that domain holds) and not about the rows
 * that survived a cap. `desktop/lib/tray-model.js` carries the same expression
 * as a fallback for a summary that does not supply one, and the suite pins the
 * two against each other rather than trusting that sentence.
 */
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
 * Everything the menubar widget renders, in one local call.
 *
 * ```
 * {
 *   ok: true,
 *   lastSave: {project, scope, machine, harness, writtenAt, writtenAgeSeconds,
 *              ageSource, kind, isThisMachine, foundations, foundationsError} | null,
 *   scopes:   [{project, scope, machine, harness, writtenAt, writtenAgeSeconds,
 *               ageSource, headline, isThisMachine, harnessShared,
 *               foundations: {staleCount, unreachableCount}, foundationsError, ...}],
 *   total: <rows before the limit>, pairsOnDisk: <every pair seen>,
 *   truncated: <total > scopes.length>,
 *   pulse:    {windowSeconds, bucketSeconds, buckets[28], events,
 *              eventsOutsideWindow, pairsCounted, pairsTruncated, clock,
 *              oldestEventAt, coversWholeWindow, firstKnownBucket} | null,
 *   brief:    {domain, project, projectLabel, updatedAt, ageSource: 'recorded'|'file'|null,
 *              ageSeconds, authoredBy: 'agent'|'human'|null} | null,
 *   remote:   {ok, behindFiles, behindCommits, checkedAt} | null,
 *   warnings: [{code, message, ...}]
 * }
 * ```
 *
 * FLAT AND NEWEST-FIRST ACROSS PROJECTS, not grouped by project. The audience
 * is watching an agent, an agent works in one scope at a time, and "what has
 * just happened" is a recency question. The project name rides on each row.
 *
 * `lastSave` is `scopes[0]` re-projected, built from the SAME row object, so
 * the headline row and the glyph can never describe different saves.
 *
 * NEVER THROWS. A store that cannot be read yields empty arrays and a
 * warning, because a menubar panel that renders an exception is a panel the
 * user reads as "the app is broken".
 *
 * @param {{limit?: number, now?: number}} [opts]
 *   `now` is a test seam for the remote observation's staleness window; the
 *   store computes its own ages from its own clock.
 */
export async function getTraySummary(opts = {}) {
  const now = Number.isFinite(opts && opts.now) ? opts.now : Date.now();
  const limit = normaliseLimit(opts && opts.limit);
  const warnings = [];
  // The store, through the one adapter. `opts.store` is a TEST-ONLY seam and
  // defaults to the real module — same pattern and same rationale as
  // `compile.js`'s `opts.generateText`, which is null in production.
  const store = storeAdapter(opts && opts.store ? opts.store : workingStore);

  let enumerated = { projects: [], truncated: false, total: 0 };
  try {
    enumerated = await store.listProjects();
  } catch (err) {
    // The domains folder is missing or unreadable. That is a real state (a
    // user who moved it, a disconnected volume) and it is reported as one.
    return {
      ok: true, lastSave: null, scopes: [], brief: null,
      readAt: new Date(now).toISOString(),
      // Nothing was read, so there is no heartbeat — not an empty one. A strip
      // of 28 zeroes here would be a confident claim that nothing was saved
      // this week, made by a call that could not open the folder.
      pulse: null,
      remote: readRemoteObservation(now),
      // v3.66.0 — nothing was enumerated, so there is no per-project, capture
      // or per-domain reading either: absent, never an empty "measured" list.
      projects: null, capture: null, domains: null,
      // v3.70.0 — nothing was read, so nothing was measured.
      sessionStart: null,
      warnings: [{
        code: 'domains-unreadable',
        message: 'Could not read the knowledge folder, so no project context can be listed.',
        detail: err && err.code ? String(err.code) : null,
      }],
    };
  }

  const scanned = enumerated.projects.slice(0, TRAY_MAX_PROJECTS);
  // ── HOW MANY PROJECTS EACH DOMAIN HOLDS ────────────────────────────────
  //
  // Counted over the ENUMERATION, not over the rows that survive the row cap:
  // whether a header must say `articles / lumina` rather than `lumina` is a
  // question about the store, and answering it from a capped list would make
  // the label flicker as the cap moved. See `projectLabel`.
  const perDomain = new Map();
  // The enumeration row for one (domain, project), kept so the brief's own
  // facts — which the project-aware store already computed while walking the
  // tree — do not have to be re-derived by a second reader down here.
  const projectMeta = new Map();
  for (const p of scanned) {
    perDomain.set(p.domain, (perDomain.get(p.domain) || 0) + 1);
    projectMeta.set(groupKey(p), p);
  }

  // A cap is disclosed with the true total beside it. It is never allowed to
  // read as a measurement — and when the store did not report a total, the
  // message says the total is not known rather than quoting the cap as one.
  const trueProjectTotal = Number.isInteger(enumerated.total)
    ? Math.max(enumerated.total, enumerated.projects.length) : null;
  if (enumerated.projects.length > scanned.length || enumerated.truncated === true) {
    warnings.push({
      code: 'projects-truncated',
      message: trueProjectTotal !== null
        ? `Scanned the first ${scanned.length} of ${trueProjectTotal} projects.`
        : `Scanned the first ${scanned.length} projects; the store did not report how many there are.`,
      scanned: scanned.length,
      total: trueProjectTotal,
    });
  }

  // Resolved ONCE for the whole call, not per row: `machineId()` can mint the
  // identity files on its first ever call, and a per-row call would ask that
  // question dozens of times for one answer that cannot change mid-loop.
  //
  // Deferred until we know there is at least one row, so a fresh install
  // whose tray is polling an empty store does not mint identity files as a
  // side effect of a READ. It is idempotent and harmless when it happens —
  // any save would do the same — but a read causing a write is worth not
  // doing when one `if` avoids it.
  let identityResolved = false;
  let self = null, host = null, hostRe = null, selfInstallId = null;

  const rows = [];
  let pairTotal = 0;
  let unlisted = 0;
  const collisions = [];
  // ── THE PULSE'S INPUT, GATHERED FROM EVERY PAIR READ ────────────────────
  //
  // Filled inside the walk, BEFORE the sort and BEFORE `rows.slice(0, limit)`.
  // The tray shows 8 rows while reading 11 pairs on the maintainer's own
  // store; a heartbeat drawn from the 8 would be a picture of the display cap
  // rather than of his week. Reporting a CAP as a MEASUREMENT is this repo's
  // own twice-shipped defect, and the suite asserts that `limit: 1` does not
  // move `events`.
  const pulseInput = [];

  // ── v3.66.0: THE PER-PROJECT CAPTURE READING, READ ONCE FOR THE WHOLE CALL ─
  //
  // The union of every usage log this machine may be writing (the CLI and the
  // installed .app keep separate ones — v3.64.0), reduced per project by the
  // same function the MCP bridge page's "Across projects" reading calls.
  // `opts.usage` is a TEST-ONLY seam, null in production.
  const cap = await readCapture(now, opts && opts.usage ? opts.usage : null);
  // One entry per SCANNED project — every project, not only those with a row
  // that survived `limit`, so a bar's denominator (the busiest project) is a
  // fact about the store rather than about the display cap.
  const projectsOut = [];

  for (const entry of scanned) {
    const domain = entry.domain;
    const project = entry.project;
    // THE DEFAULT PROJECT IS NOT A DISPLAY DETAIL. It decides where its
    // `current.md` actually LIVES (`state/<scope>/…` rather than
    // `state/<project>/<scope>/…`), which is the path the resume prompt prints
    // and the path `Reveal in Finder` opens. Carried on the row rather than
    // re-derived downstream, because downstream has no way to ask — and
    // normalised once, in `storeAdapter`, so there is one answer per row.
    const isDefaultProject = entry.isDefaultProject === true;
    const projectsInDomain = perDomain.get(domain) || 1;
    const label = projectLabel(domain, project, projectsInDomain);
    const capture = captureFor(cap.byName, cap.meta.logPresent, domain, project);
    // v3.76.0 (truth audit F5): the project's TRUE totals, from the store's
    // own walk — `scopeCount` distinct work-streams and `savedCopies`
    // (scope, machine) pairs. The widget's "N more in Project Context…" line
    // is counted against these, never against the rows that survived `limit`
    // (which read "8 more" for a project with 16 more). `null` when the store
    // did not say — a different fact from a number.
    const scopeCount = Number.isInteger(entry.scopeCount) ? entry.scopeCount : null;
    const savedCopies = Number.isInteger(entry.savedCopies) ? entry.savedCopies : null;
    const projectBase = { domain, project, projectLabel: label, isDefaultProject, capture, scopeCount, savedCopies };
    let idx;
    try {
      // THE ONLY CALLER THAT ASKS FOR SAVE TIMES. `src/routes/memory.js` and
      // `mcp/tools/working-state.js` both call this without it, so the MCP
      // index — which is under a 400 KB response budget — is unchanged.
      idx = await store.listScopes(domain, project, { withSaveTimes: true });
    } catch {
      projectsOut.push({ ...projectBase, documents: null, latest: null, latestTruncated: false });
      continue;                       // listWorkingScopes does not throw; belt.
    }
    if (!idx || !idx.ok || !Array.isArray(idx.scopes)) {
      // NOT READ, so `latest` is null — never an empty "no saves" list.
      projectsOut.push({ ...projectBase, documents: null, latest: null, latestTruncated: false });
      continue;
    }

    pairTotal += Number.isInteger(idx.total) ? idx.total : idx.scopes.length;
    unlisted += Number.isInteger(idx.unlistedEntries) ? idx.unlistedEntries : 0;

    // ── TIER 0's COUNTS, ONE STAT/HASH PASS PER PROJECT ────────────────────
    //
    // `listFoundations` runs ONCE here, never inside the (scope, machine) loop
    // below — a project with N saved work-streams must cost one freshness
    // pass, not N. It is the INDEX call (`computeFreshness` stats/hashes the
    // repo source, never a document body), so it is the cheapest honest
    // source for "is anything stale" this store exposes — cheaper than
    // `readWorkingState`, which would pull `current.md`, the brief and a
    // journal tail along for two integers. The result is reduced to the pair
    // `desktop/lib/tray-model.js`'s `staleDocsOf` actually reads; the
    // manifest, the per-document table and the reading order are the index
    // tool's business, not the tray's.
    let foundations = { staleCount: 0, unreachableCount: 0 };
    let foundationsError = null;
    // v3.66.0 — the SAME `listFoundations` answer, reduced a second way: the
    // byte totals and the read-first readings it already carried and this
    // pass used to throw away. Zero new I/O. Null when not honestly known.
    let documents = null;
    try {
      const f = await store.foundations(domain, project);
      documents = documentsReading(f);
      // `f.ok === false` is an ORDINARY absence (no such project, or a
      // read the store itself declined) rather than a bug — the zeros above
      // already say "nothing known to be stale", and nothing is disclosed
      // for it. Only a THROW is a failure worth telling the widget about.
      if (f && f.ok === true) {
        foundations = {
          staleCount: Number.isInteger(f.staleCount) ? f.staleCount : 0,
          unreachableCount: Number.isInteger(f.unreachableCount) ? f.unreachableCount : 0,
        };
      }
    } catch (err) {
      // NEVER lets a foundations failure cost this project's rows — the same
      // never-throws contract `getTraySummary` keeps everywhere else in this
      // function. Disclosed on every row of this project rather than
      // swallowed, so a consumer can tell "nothing stale" from "could not
      // check" instead of the two being silently collapsed into one zero.
      foundationsError = err && err.message ? String(err.message).slice(0, 200) : 'foundations unavailable';
    }

    const latestByTool = new Map();
    for (const p of idx.scopes) {
      if (!p || typeof p.scope !== 'string' || typeof p.machine !== 'string') continue;
      // Same validated pairs the rows are built from, so the strip and the
      // list can never be describing different sets.
      pulseInput.push({
        saveTimes: Array.isArray(p.saveTimes) ? p.saveTimes : null,
        // Index-aligned with saveTimes; carried so the strip can mark the
        // cells in which the baton changed hands. Never re-derived here — the
        // alignment is the store's guarantee and a second derivation would be
        // a second opinion about it.
        saveHarnesses: Array.isArray(p.saveHarnesses) ? p.saveHarnesses : null,
        journalTailTruncated: p.journalTailTruncated === true,
      });
      if (!identityResolved) {
        // A boolean rather than `self === null`: machineId() cannot return
        // null today (it falls back to 'unknown-machine'), but keying the
        // memo on the VALUE would silently re-ask on every row if it ever
        // could — which is a per-row identity-file read on the polled path.
        identityResolved = true;
        self = machineId();
        host = hostSlug();
        // The suffix must LOOK like an installation id, not merely follow a
        // hyphen: a host named `mac` would otherwise claim `mac-pro-2`, which
        // is a different computer. Same expression readWorkingState uses.
        hostRe = new RegExp(`^${host}-[0-9a-f]{4,16}$`);
        // Derived from the resolved identity, once, for the same reason the
        // rest of it is: it cannot change mid-loop, and re-deriving per row
        // would ask one question dozens of times.
        selfInstallId = installIdOf(self);
      }
      const clock = chooseClock(p);
      const ident = machineIdentity(p.machine, self, host, hostRe, selfInstallId);
      const hn = normaliseHarness(typeof p.harness === 'string' ? p.harness : null);
      // ── v3.74.0 (D3): THE NEWEST SAVE PER TOOL, FOR THIS PROJECT ─────────
      //
      // Over EVERY pair this project's index returned, before the row cap —
      // so an idle project's newest save is known even when none of its pairs
      // survives `limit`. Keyed by the tool that wrote each pair's LAST save
      // (the handoff that is actually on disk); a save of no named tool is
      // its own entry (id null) rather than being dropped.
      {
        const key = hn ? hn.id : '\u0000none';
        const order = orderKey(clock);
        const prev = latestByTool.get(key);
        if (!prev || order > prev._order) {
          latestByTool.set(key, {
            harness: hn ? hn.label : null,
            harnessId: hn ? hn.id : null,
            harnessRaw: typeof p.harness === 'string' ? p.harness : null,
            harnessVariant: hn ? hn.variant : null,
            model: typeof p.model === 'string' ? p.model : null,
            scope: p.scope,
            machine: p.machine,
            isThisHost: ident.isThisHost,
            isThisMachine: ident.isThisMachine,
            machineMatch: ident.machineMatch,
            writtenAt: clock.writtenAt,
            writtenAgeSeconds: clock.writtenAgeSeconds,
            ageSource: clock.ageSource,
            headline: typeof p.headline === 'string' ? p.headline : null,
            kind: typeof p.lastSaveKind === 'string' ? p.lastSaveKind : null,
            _order: order,
          });
        }
      }
      rows.push({
        // ── THE TWO IDENTITIES, AND THEY ARE NOT ONE ────────────────────
        //
        // `domain` is where the knowledge lives; `project` is the thing being
        // built. Before v3.48.0 this row carried ONE field called `project`
        // that held the DOMAIN, because a domain had exactly one state tree.
        // Both are emitted now, and `project` keeps its name because it now
        // finally means what it says.
        domain,
        project,
        // How the widget names this project on one line. Computed here because
        // it depends on how many projects the DOMAIN holds, which is a fact
        // about the store rather than about the rows that survived a cap.
        projectLabel: label,
        projectsInDomain,
        isDefaultProject,
        scope: p.scope,
        machine: p.machine,
        harness: typeof p.harness === 'string' ? p.harness : null,
        // v3.74.0 (D1) — the same tool, NORMALISED: `harnessId` to compare,
        // `harnessLabel` to show. `harness` above stays the agent's own
        // spelling, for a tooltip. Null when the save named no tool.
        harnessId: hn ? hn.id : null,
        harnessLabel: hn ? hn.label : null,
        // WHICH MODEL wrote it. Already on the index row since v3.34.0 and
        // dropped here until now — the field-drop class this repo guards
        // behaviourally in test-working-state-disclosure.js, committed by the
        // consumer rather than the store, which is exactly where it always
        // happens. It rides on the SUBLABEL, never the row label: line one is
        // identity and time.
        model: typeof p.model === 'string' ? p.model : null,
        // The tool that wrote the save BEFORE the last one, and non-null only
        // when the two differ — see journalFacts. This is the handover fact.
        previousHarness: typeof p.previousHarness === 'string' ? p.previousHarness : null,
        headline: typeof p.headline === 'string' ? p.headline : null,
        // What the last save's own notes say about whether it was complete.
        // null means "there is no journal line, so we do not know" — NOT
        // "complete". See classifySaveNotes.
        kind: typeof p.lastSaveKind === 'string' ? p.lastSaveKind : null,
        bytes: Number.isInteger(p.bytes) ? p.bytes : null,
        harnessShared: p.harnessShared === true,
        harnesses: Array.isArray(p.harnesses) ? p.harnesses : [],
        // TIER 0's COUNTS, THE SAME OBJECT ON EVERY ROW OF THIS PROJECT — one
        // `listFoundations` call above serves every (scope, machine) pair.
        // `{staleCount: 0, unreachableCount: 0}` when the project has no
        // foundations tier at all, never a null the consumer has to guard.
        foundations,
        // Non-null only when the pass above THREW; a project with no
        // foundations tier is not an error and leaves this null.
        foundationsError,
        // v3.66.0 — the same two objects on every row of this project, like
        // `foundations`: the documents reading (one budget, named) and the
        // 30-day capture reading (null = no usage log, never a zero).
        documents,
        capture,
        ...clock,
        ...ident,
        _order: orderKey(clock),
      });
      if (p.harnessShared === true) {
        collisions.push({
          domain, project, projectLabel: label, scope: p.scope, machine: p.machine,
          harnesses: Array.isArray(p.harnesses) ? p.harnesses : [],
        });
      }
    }
    // Newest first on the chosen clock; an entry with no clock sorts last.
    const latest = [...latestByTool.values()]
      .sort((a, b) => b._order - a._order)
      .map((e) => { const { _order, ...rest } = e; return rest; });
    projectsOut.push({
      ...projectBase,
      documents,
      latest,
      // True when the store capped this project's index (MAX_INDEX_ENTRIES
      // pairs): `latest` is then over the newest pairs only, and a tool whose
      // every pair sits past the cap is absent. Said, never hidden.
      latestTruncated: idx.truncated === true,
    });
  }

  // THE CAPTURE BAR'S DENOMINATOR is set in readCapture() — busiestSavedOf()
  // over every project the LOG names (never the rows left after `limit`, and
  // never the store's projects alone: v3.72.1, see busiestSavedOf).
  if (!cap.meta.logPresent) cap.meta.busiestSaved = null;

  // Per-domain page counts, in the install's own domain order (§4.4 (2)).
  const domains = await readDomainPages(warnings);

  // ── `scopes` ARRIVES ORDERED. A consumer must not re-sort it. ────────────
  //
  // Newest first, on the CHOSEN clock — the agent's where the journal supplied
  // one, the filesystem's otherwise, exactly as `ageSource` reports. Sorting on
  // the filesystem clock alone inverts the whole premise the moment a `git
  // pull` rewrites mtime, which is the defect this module exists to close.
  //
  // Equivalent to sorting ascending on `writtenAgeSeconds`, and deliberately
  // NOT implemented that way: each project's ages are computed against that
  // project's own `Date.now()`, so ages drift by a few milliseconds across a
  // multi-project scan while absolute timestamps do not.
  //
  // A row with NO usable clock at all sorts LAST (`-Infinity`), never first:
  // putting an unknown at the top asserts it is the newest, which is the same
  // class of claim as rendering a null age as "just now".
  rows.sort((a, b) => b._order - a._order);
  // Counted BEFORE the slice. Deriving a total from the array you already cut
  // reports the cap as the measurement.
  const rowTotal = rows.length;
  const shown = rows.slice(0, limit).map((r) => { const { _order, ...rest } = r; return rest; });

  if (rowTotal > shown.length) {
    warnings.push({
      code: 'scopes-truncated',
      // v3.76.0 (F5): the unit is a saved COPY — a (work-stream, computer)
      // pair — which is what `rows` holds. "work-streams" over-counted: the
      // maintainer's 52 copies are 49 work-streams.
      message: `Showing the ${shown.length} most recent of ${rowTotal} saved copies (a scope saved on two computers is two).`,
      shown: shown.length,
      total: rowTotal,
      // `pairTotal` counts every (scope, machine) pair the store SAW, including
      // pairs past each project's own MAX_INDEX_ENTRIES cap. It is therefore
      // >= rowTotal, and the gap is real truncation inside the store rather
      // than here.
      pairsOnDisk: pairTotal,
    });
  }

  // Collisions are rare and each one names a decision the user has to make, so
  // they are listed individually rather than aggregated — the same rule the
  // ingest warning aggregator applies to semantic near-duplicates. The cap
  // exists only so a pathological store cannot flood the payload.
  for (const c of collisions.slice(0, MAX_LISTED_COLLISIONS)) {
    warnings.push({
      code: 'harness-collision',
      // Named, and nothing else. The remedy — give the two tools separate
      // scopes — is the user's to apply, and a menubar line has no business
      // proposing it in six words.
      // Named by the SAME label the group header uses, so a user reading the
      // notice and the header is reading one identity twice, not two.
      message: `Two agent harnesses are writing ${c.projectLabel} · ${c.scope}.`,
      domain: c.domain, project: c.project, projectLabel: c.projectLabel,
      scope: c.scope, machine: c.machine, harnesses: c.harnesses,
    });
  }
  if (collisions.length > MAX_LISTED_COLLISIONS) {
    warnings.push({
      code: 'harness-collisions-truncated',
      message: `${collisions.length} scopes have two agent harnesses writing them; ` +
               `${MAX_LISTED_COLLISIONS} are listed.`,
      listed: MAX_LISTED_COLLISIONS, total: collisions.length,
    });
  }

  if (unlisted > 0) {
    warnings.push({
      code: 'unlisted-entries',
      message: `${unlisted} folder${unlisted === 1 ? '' : 's'} on disk could not be listed. ` +
               'Open Project context for how to rename them.',
      total: unlisted,
    });
  }

  // ── `lastSave` IS `scopes[0]`, BY CONSTRUCTION — not by coincidence ──────
  //
  // It is a projection of the SAME OBJECT, taken after the sort and after the
  // slice, so the two can never name different saves. The headline row and the
  // first list row are the same record, and a consumer may treat either as
  // authoritative.
  //
  // The alternative — letting `lastSave` be the newest row across the WHOLE
  // set while `scopes` shows a limited window — was rejected: with a limit of
  // 1 those two can differ, and the panel would then show a headline naming
  // one save above a list whose first row names another. There is no reading
  // of that screen which is correct. The sort already guarantees the newest
  // row survives any limit >= 1, so nothing is lost by binding them together.
  const lastSave = shown.length ? {
    // Both identities, projected EXPLICITLY like every other field here —
    // which is what makes a drop visible to the disclosure guard rather than
    // silent, and is exactly the field-drop class this repo keeps recording.
    domain: shown[0].domain,
    project: shown[0].project,
    projectLabel: shown[0].projectLabel,
    isDefaultProject: shown[0].isDefaultProject,
    scope: shown[0].scope,
    machine: shown[0].machine,
    harness: shown[0].harness,
    harnessId: shown[0].harnessId,
    harnessLabel: shown[0].harnessLabel,
    // The headline's second line is `harness · model`, so the model has to
    // reach this projection too. Projected EXPLICITLY, like every other field
    // here — which is what makes a drop visible to the disclosure guard rather
    // than silent.
    model: shown[0].model,
    writtenAt: shown[0].writtenAt,
    writtenAgeSeconds: shown[0].writtenAgeSeconds,
    ageSource: shown[0].ageSource,
    kind: shown[0].kind,
    isThisMachine: shown[0].isThisMachine,
    // `desktop/lib/tray-model.js`'s headline reads `staleDocsOf(ls)` on
    // THIS object when `lastSave` is the branch it takes — carried through
    // explicitly for the same reason every field above is.
    foundations: shown[0].foundations,
    foundationsError: shown[0].foundationsError,
    // v3.66.0 — the open project's documents reading (the widget's third bar)
    // and its capture reading, projected explicitly like every field above.
    documents: shown[0].documents,
    capture: shown[0].capture,
  } : null;

  // ── v3.70.0: THE OPEN PROJECT'S SESSION START ─────────────────────────
  //
  // For `lastSave`'s project only — the one the widget's group is about —
  // measured by `sessionStartReport` with the per-preset table and the hook
  // door switched off (the widget draws neither), then projected by
  // `sessionStartBrief`: the same layers, tokens and replies the app's step ④
  // shows, and nothing the app does not. Null when there is no save to anchor
  // it, or when the measurement fails — never a zero standing in for "could
  // not measure"; the failure is a warning. `opts.sessionStart === false` skips
  // it: the menubar shell passes that since v3.74.0 (D7) — the widget no
  // longer draws the line, and it cost a whole `get_project_context` run on
  // every refresh — and suites that time or stub the walk pass it too.
  let sessionStart = null;
  if (lastSave && !(opts && opts.sessionStart === false)) {
    try {
      const rep = await sessionStartReport(lastSave.domain, lastSave.project, null, { presets: false, hook: false });
      sessionStart = sessionStartBrief(rep);
      if (!sessionStart) {
        warnings.push({
          code: 'session-start-unavailable',
          message: 'Could not measure what an agent receives at session start for this project.',
          detail: rep && typeof rep.reason === 'string' ? rep.reason.slice(0, 80) : null,
        });
      }
    } catch (err) {
      sessionStart = null;
      warnings.push({
        code: 'session-start-unavailable',
        message: 'Could not measure what an agent receives at session start for this project.',
        detail: err && err.message ? String(err.message).slice(0, 200) : null,
      });
    }
  }

  return {
    // v3.72.1 (tray F7): WHEN THIS WAS READ. The menu's "Updated HH:MM"
    // stamp is this time, not the render time: a hover re-renders ages from
    // memory, but page counts and capture figures are as of this read, and a
    // stamp that moved with every hover said "fresh" over them.
    readAt: new Date(now).toISOString(),
    ok: true,
    lastSave,
    scopes: shown,
    // v3.70.0 — {domain, project, planned, bytes, tokens, layers[{key,label,
    //   bytes,tokens}], budget{bytes,tokens,source,preset,custom,nearest},
    //   onDemand{documents,tokens}, delivery{replies,paged,pageTokens},
    //   window{tokens,set}, harness{tokens,set}, meter} | null.
    sessionStart,
    // ── THE DENOMINATOR, TAKEN BEFORE THE SLICE ─────────────────────────
    //
    // Without this a consumer cannot tell "capped at 8" from "there are
    // exactly 8", so the one case where a user most needs to be told there is
    // more — a busy store — is the case that renders as a complete list. That
    // is this project's own named defect (a cap read as a measurement), and
    // it is why the count is taken from `rows`, not from `shown`.
    //
    // `total` is the number `scopes` was sliced FROM. `pairsOnDisk` is every
    // (scope, machine) pair the store SAW, which is larger when any single
    // project holds more than MAX_INDEX_ENTRIES pairs — those are reachable
    // in the app's Agent memory view but never ranked here. Two different
    // facts, two names; neither is derived from the other.
    total: rowTotal,
    pairsOnDisk: pairTotal,
    truncated: rowTotal > shown.length,
    // ── THE HEARTBEAT ───────────────────────────────────────────────────
    //
    // Built from `pulseInput`, which was filled during the walk — so it draws
    // on every pair READ, not on the rows that survived `limit`. Costs no
    // file I/O of its own: the timestamps were already parsed to compute each
    // row's age and were previously discarded.
    pulse: safePulse(pulseInput, now, warnings),
    brief: lastSave ? await briefFor(lastSave, projectMeta.get(groupKey(lastSave)) || null, now) : null,
    remote: readRemoteObservation(now),
    // ── v3.66.0 ──────────────────────────────────────────────────────────
    // `projects`: one entry per scanned project — {domain, project,
    //   projectLabel, isDefaultProject, capture, documents, latest,
    //   latestTruncated}. v3.74.0 (D3): `latest` is the newest save per TOOL
    //   for this project, newest first — [{harness (label), harnessId,
    //   harnessRaw, harnessVariant, model, scope, machine, isThisHost,
    //   isThisMachine, machineMatch, writtenAt, writtenAgeSeconds, ageSource,
    //   headline, kind}] — or null when the project's index was not read.
    // `capture`: the reading's own facts — {logPresent, logFiles, since,
    //   windowDays, busiestSaved, legacyLines, selfTestLines, error}.
    // `domains`: per-domain page counts in listDomains() order, or null.
    projects: projectsOut,
    capture: cap.meta,
    domains,
    warnings,
  };
}

/**
 * The store half of the MCP bridge page's "Across projects" reading
 * (v3.66.0): every project, and the SAME save pulse the widget draws.
 *
 *   getStoreActivity({now, store}) → {ok, projects, total, truncated, pulse}
 *
 * The widget's pulse strip is a FORM; its FACT — how many saves landed in the
 * last seven days — must also be readable in the app (the parity rule: no
 * widget-only fact). This walks exactly what `getTraySummary` walks to build
 * `pulse` — `listAllProjects`, then `listWorkingScopes({withSaveTimes})` per
 * project, the same validated pairs, `computePulse` over them — and nothing
 * else: no `listFoundations` (it stats and may hash repo sources, which a
 * route the Settings view polls must not pay for), no identity resolution, no
 * rows. The suite pins `pulse` here equal to `getTraySummary().pulse` on the
 * same fixture, so the two readings cannot drift.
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

/** Clamp a caller's `limit` into [1, TRAY_MAX_LIMIT]; anything unusable defaults. */
function normaliseLimit(v) {
  if (!Number.isFinite(v)) return TRAY_DEFAULT_LIMIT;
  const n = Math.floor(v);
  if (n < 1) return 1;
  if (n > TRAY_MAX_LIMIT) return TRAY_MAX_LIMIT;
  return n;
}

/**
 * The standing brief's age for one project — one `stat`, never a read.
 *
 * The brief is TIER C in the widget's ranking: it changes on the order of
 * weeks, it is up to 32 KB of prose, and its whole value is being read IN
 * FULL at the start of a session. A menubar surface gets its age and nothing
 * else, so this deliberately does not open the file.
 *
 * It is stat'd for the project of the NEWEST save, because that is the
 * project the panel is already showing at the top and the only one where
 * "the brief is six weeks old" is about to matter. Stat'ing every project's
 * brief to show one line would be a cost with no consumer.
 *
 * ── WHICH CLOCK (v3.76.0, truth audit F2) ──────────────────────────────
 * A brief is written by the app's editor or by the MCP's `save_project_brief`
 * (on the owner's explicit instruction), and either writer stamps the moment
 * it wrote into the brief's own provenance comment (`on=…`). That RECORDED
 * time is the brief's age. The file's mtime is not: a restore, a clone or a
 * sync rewrites every file, and on the maintainer's own store every brief read
 * "updated 7 hr ago" after an 08:51 restore while their own headers said
 * 10, 16 and 23 September. The mtime is used only when no time is recorded (a
 * pre-v3.48.0 brief, or a stamp without `on=`), and `ageSource: 'file'` says
 * so, so the widget can word it as the FILE's age rather than the brief's.
 */
async function briefFor(row, meta, now) {
  const domain = row && typeof row.domain === 'string' ? row.domain : null;
  const project = row && typeof row.project === 'string' ? row.project : null;
  if (!domain || !project) return null;

  const base = {
    domain,
    project,
    projectLabel: row.projectLabel || projectLabel(domain, project, row.projectsInDomain),
  };

  // ── THE STORE'S ANSWER WINS, WHEN THERE IS ONE ──────────────────────────
  //
  // The project-aware store already walked this tree and already knows whether
  // there is a brief, when it changed, and — the new fact — WHO wrote it. Using
  // that is not merely cheaper than a second `stat`; it is the only way to get
  // `authoredBy` without OPENING the file, which this function is documented
  // never to do.
  if (meta && typeof meta === 'object' && (meta.hasBrief === true || typeof meta.briefUpdatedAt === 'string')) {
    if (meta.hasBrief === false) return null;
    // `briefAuthoredBy` is the store's `parseBriefProvenance` result — an
    // OBJECT `{kind, harness, model, at, commissionedBy}`, or null. Until
    // v3.76.0 this compared the object to the string 'agent', so the widget's
    // "by an agent" clause could never appear (truth audit F3). A bare string
    // is still accepted, for a store that reports the kind alone.
    const prov = meta.briefAuthoredBy;
    const kind = typeof prov === 'string' ? prov
      : (prov && typeof prov === 'object' && typeof prov.kind === 'string' ? prov.kind : null);
    const recordedAt = prov && typeof prov === 'object' && typeof prov.at === 'string'
      && Number.isFinite(Date.parse(prov.at)) ? prov.at : null;
    const fileAt = typeof meta.briefUpdatedAt === 'string' ? meta.briefUpdatedAt : null;
    const at = recordedAt || fileAt;
    const ms = at ? Date.parse(at) : NaN;
    return {
      ...base,
      updatedAt: at,
      // Which clock `updatedAt` is: the writer's own recorded time, or the
      // file's mtime when nothing was recorded. Never presented as the same.
      ageSource: recordedAt ? 'recorded' : (at ? 'file' : null),
      // A cap, a clamp and a null, in that order: an unparseable stamp is an
      // absent age, never a zero. Same rule as `chooseClock`.
      ageSeconds: Number.isFinite(ms) ? Math.max(0, Math.round((now - ms) / 1000)) : null,
      // ── WHO WROTE IT, AND WHY THE WIDGET CARES ────────────────────────
      //
      // The standing brief is the OWNER'S OWN INSTRUCTIONS — the one tier an
      // agent is told to follow rather than verify. From v3.48.0 an agent may
      // write it, but only on the owner's explicit instruction, and the store
      // records that provenance. A widget that said "brief updated 3 d ago"
      // over a brief the agent wrote itself would be hiding the one fact that
      // decides how much authority the document has.
      //
      // `'agent'` or `'human'` are carried through; anything else — including
      // absent, which is every pre-v3.48.0 brief — becomes null and is rendered
      // as no clause at all rather than as a guess about the author.
      authoredBy: kind === 'agent' ? 'agent' : (kind === 'human' ? 'human' : null),
    };
  }

  // ── ONE `stat`, NEVER A READ ────────────────────────────────────────────
  //
  // The brief is TIER C in the widget's ranking: it changes on the order of
  // weeks, it is up to 32 KB of prose, and its whole value is being read IN
  // FULL at the start of a session. A menubar surface gets its age and nothing
  // else, so this deliberately does not open the file — which is also why this
  // path can report no `authoredBy`: the provenance lives INSIDE the document,
  // and a brief written before v3.48.0 has none to find.
  //
  // The path is the state ROOT (`<domain>/state/project.md`) for the domain's
  // own project and the project's own directory otherwise, because a reader
  // that guessed here would report "no brief" for a brief sitting on disk.
  const rel = row.isDefaultProject === true ? BRIEF_FILENAME : `${project}/${BRIEF_FILENAME}`;
  const abs = resolveInsideState(domain, rel);
  if (!abs) return null;
  try {
    const st = await stat(abs);
    if (!st.isFile()) return null;
    return {
      ...base,
      updatedAt: st.mtime.toISOString(),
      // No provenance was read on this path, so the only clock is the file's.
      ageSource: 'file',
      ageSeconds: Math.max(0, Math.round((now - st.mtimeMs) / 1000)),
      authoredBy: null,
    };
  } catch {
    return null;                       // no brief — the normal case, not an error
  }
}

/** One (domain, project) as a comparable key. NUL-joined so a project named
 *  `a/b` — which `isSafeSegment` forbids, but a synced tree is not this
 *  install's to trust — cannot collide with a different pair. */
export function groupKey(row) {
  const d = row && typeof row.domain === 'string' ? row.domain : '';
  const p = row && typeof row.project === 'string' ? row.project : '';
  return d + '\u0000' + p;
}

// ─────────────────────────────────────────────────────────────────────────
// The handoff, as one pasteable document
// ─────────────────────────────────────────────────────────────────────────

/**
 * Fetch one (project, scope, machine)'s handoff for the widget's
 * `Copy handoff as Markdown` action.
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  THIS IS A DELEGATION, AND THE DELEGATION IS THE WHOLE POINT              ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * `readWorkingState` is the store's own read path, and it is where
 * `neutraliseProtocol` runs on the way OUT — the read-side sanitiser that
 * defangs protocol-shaped markup a saved handoff may be carrying, without
 * deleting anything (a real handoff routinely holds URLs and shell commands).
 *
 * A second reader here — `readFile` on `state/<scope>/<machine>/current.md`,
 * which is four lines and obviously correct — would be a path that reaches a
 * CLIPBOARD, and therefore a model's context, WITHOUT that sanitiser. It would
 * also duplicate `resolveInsideState`, the module's sole path chokepoint, and
 * the duplicate would be the one nobody audits. So this function opens no file
 * of its own and holds no path of its own; it names the record it wants and
 * lets the store read it.
 *
 * The bytes are NOT capped here either, and that is deliberate rather than an
 * omission: the store already bounds `current.md` at `MAX_STATE_BYTES` (48 KB)
 * and the brief at `MAX_BRIEF_BYTES` (32 KB), and a second, smaller cap applied
 * on the way to a clipboard would silently truncate a handoff a user asked for
 * IN FULL. The size is REPORTED instead, so the caller can disclose it.
 *
 * NEVER THROWS, for the same reason `getTraySummary` does not: this is called
 * from a menu handler, and an unhandled rejection there is a crash in a process
 * whose whole job is to be quietly present.
 *
 * ── THE SIGNATURE GAINED A `domain`, AND IT IS NOT COSMETIC ───────────────
 *
 * Before v3.48.0 the first argument was called `project` and held the DOMAIN,
 * because a domain had one state tree. It now takes both, in that order, and
 * routes through `storeAdapter`, which is the one place that knows the store
 * wants the domain positionally and the project on its options object. The
 * alternative, keeping one argument and guessing which of the two it meant, is
 * how the same word came to name two things in the first place.
 *
 * @param {string} domain
 * @param {string} project
 * @param {string} scope
 * @param {string} [machine]  omit for the most recently written machine
 * @param {object} [opts]     `opts.store` is the same TEST-ONLY seam
 *   `getTraySummary` takes, and defaults to the real store.
 * @returns {Promise<{ok: boolean, reason?: string, domain?: string,
 *   project?: string, scope?: string, machine?: string|null, brief?: string|null,
 *   current?: string|null, bytes?: number, writtenAt?: string|null,
 *   harness?: string|null, model?: string|null, sanitised?: boolean}>}
 */
export async function getHandoffMarkdown(domain, project, scope, machine, opts = {}) {
  const store = storeAdapter(opts && opts.store ? opts.store : workingStore);
  try {
    const state = await store.read(domain, project, {
      scope,
      ...(typeof machine === 'string' && machine ? { machine } : {}),
      // One line is all the provenance footer needs, and the journal is the
      // heaviest thing this read can pull. Asking for the whole default page
      // of entries to use one of them would be paying for 19 records to throw
      // them away.
      journalLimit: 1,
    });
    if (!state || state.ok !== true) {
      return { ok: false, reason: (state && state.reason) || 'unreadable' };
    }
    const cur = state.current && state.current.present === true ? state.current : null;
    const newest = state.journal && Array.isArray(state.journal.entries) && state.journal.entries.length
      ? state.journal.entries[0] : null;
    return {
      ok: true,
      domain,
      project,
      scope: state.scope || scope,
      machine: state.machine || null,
      // The owner's own instructions (tier 1) and the session handoff (tier 2)
      // are returned as SEPARATE fields, never pre-joined. They carry different
      // authority — the brief is followed, the handoff is verified — and the
      // composer downstream is what states that difference in words. Joining
      // them here would make the distinction unrecoverable.
      brief: state.brief && state.brief.present === true ? state.brief.text : null,
      current: cur ? cur.text : null,
      bytes: cur && Number.isInteger(cur.bytes) ? cur.bytes : 0,
      // The AGENT's clock where the journal had one, so a pasted handoff dates
      // itself by when it was written and not by when it was pulled.
      writtenAt: cur && typeof cur.writtenAt === 'string' ? cur.writtenAt : null,
      harness: newest && typeof newest.harness === 'string' ? newest.harness : null,
      model: newest && typeof newest.model === 'string' ? newest.model : null,
      // Disclosed rather than hidden: the store escaped something on the way
      // out, and a reader pasting this into a model should be told so.
      sanitised: !!(cur && cur.sanitisedOnRead === true),
    };
  } catch (err) {
    return { ok: false, reason: (err && err.code) ? String(err.code) : 'error' };
  }
}

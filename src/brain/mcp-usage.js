/**
 * MCP tool-usage log (v3.60.0) — what your agents used, and when.
 *
 * The MCP is The Curator's most powerful surface and its least visible: 24
 * tools, driven from another application's window, leaving no trace in the app
 * at all. The per-domain `.mcp-write-log.jsonl` records WRITES only, so a
 * session that read the whole wiki and saved nothing left no record of having
 * happened. This module is the other half: one line per CALL, read or write.
 *
 * ── WHAT IS IN A LINE, AND WHAT NEVER WILL BE ───────────────────────────────
 *
 *   {"ts":"…","tool":"get_node","domain":"articles","ok":true,"refused":false,"ms":12,"sid":"9f2c…"}
 *
 * Those SEVEN keys, in that order, plus TWO optional ones — `project`
 * (v3.63.0) and `via` (v3.61.0), whose only legal value is the literal
 * `"self-test"` — and nothing else, EVER. No arguments, no results, no file
 * paths, no error text, no user prose. Two reasons, and the second is the one
 * that binds:
 *
 *   1. A search query, a slug, a conversation title or a handoff body is the
 *      user's content. This file is not a place for content. `search_wiki`'s
 *      `query` alone would turn the log into a record of what the user was
 *      thinking about, on disk, forever.
 *   2. The map this feeds is shown in the app as "kept on this machine only,
 *      no arguments or content logged". A claim made to a user in the product
 *      is a contract; `scripts/test-mcp-usage.js` asserts the line's key SET
 *      and that a call carrying a 10 KB argument still leaves a line under
 *      MAX_LINE_BYTES, so the contract cannot rot by accident.
 *
 * The `tool` name is checked against a strict shape and replaced with
 * `"unknown"` otherwise — a caller can name any tool it likes over JSON-RPC,
 * and an unknown NAME is a user-supplied string. The domain is checked the
 * same way and dropped to `null` when it does not look like a slug.
 *
 * ── v3.63.0: `sid`, `project`, AND A SECOND KIND OF LINE ────────────────────
 *
 * The log could say WHAT was called and WHEN. It could not say which calls
 * belonged to ONE session, which PROJECT they were about, or which harness
 * made them — so it could not answer the one question the memory layer exists
 * for: did this session start with the bootstrap, and did it save before it
 * stopped. Three facts were missing; each is one bounded field.
 *
 *   `sid`     — a MINTED RANDOM id, 12 hex characters, once per BRIDGE
 *               PROCESS, on every tool line. A session IS one bridge process.
 *               Not a pid (the OS recycles them, and two processes sharing one
 *               inside a log generation would MERGE into a session that read
 *               and saved when in fact two sessions each did half — a wrong
 *               reading on the one strip this feeds, which is worse than no
 *               reading). Not a silence heuristic (a session that idles forty
 *               minutes and then saves would count as two, one of which "did
 *               not save": a guess presented as a measurement). Not the
 *               harness's own session id (only a hook can see it, and it is a
 *               value the harness chose).
 *
 *   `project` — the resolved project slug, when the call carries one; ABSENT
 *               otherwise. THIS IS A DELIBERATE WIDENING of a file the product
 *               calls content-free, from one user-chosen slug to two, and it
 *               was taken rather than assumed: the meter's page is PER
 *               PROJECT, and a per-project page showing a figure silently
 *               aggregated over every project in the domain would be a false
 *               reading on exactly the strip this exists to make honest. A
 *               folder name the owner chose is the same KIND of thing
 *               `domain` already is. It is still not content: no argument, no
 *               query, no title, no body.
 *
 *   `client`  — WHICH HARNESS. It does NOT ride the tool line. It rides ONE
 *               `{"ev":"session"}` line per process, written lazily in the
 *               same append as that process's FIRST tool line:
 *
 *                 {"ts":"…","ev":"session","sid":"9f2c…","client":"codex"}
 *
 *               Once per process rather than once per call because the value
 *               is constant for the process and ~8,000 copies of a 32-byte
 *               label per log generation buys nothing. Lazily, because a
 *               process that connects and calls nothing has no session worth
 *               recording — and because a client that never sends
 *               `notifications/initialized` still gets a session line this way.
 *
 *               The value is ALLOW-LISTED through `mcp-clients.js` and written
 *               as a canonical id or `other`, NEVER verbatim: it is a string
 *               the client chose, the observed values are unstable (Copilot
 *               CLI renamed itself inside six months; Cline reports two names
 *               at once), and MCP revision 2026-07-28 — which REMOVED the
 *               `initialize` handshake and made `clientInfo` an optional,
 *               per-request, self-reported `_meta` entry — says a server
 *               SHOULD NOT change behaviour or security decisions on it.
 *               NOTHING in this codebase branches on it. It is a label on a
 *               report, and a suite greps `mcp/**` to keep it that way.
 *
 * A LINE WRITTEN BEFORE v3.63.0 HAS NO `sid`. It is not malformed and is not
 * dropped: it is a LEGACY line, counted in `summariseSessions`'s `legacyLines`
 * and never as a session, because a session it cannot identify is a session it
 * must not invent. This is the one place the v3.61.0 byte-identity property
 * ends, and it ends knowingly.
 *
 * ── `via`, AND WHY IT IS A LITERAL RATHER THAN A STRING ──────────────────────
 *
 * `via: "self-test"` marks a line written by the app's own "Test all N tools"
 * run (`src/brain/mcp-exercise.js`), so a tile lit by that run is never read as
 * agent use. It arrives as the environment variable `CURATOR_MCP_VIA` on the
 * child, and an environment variable is a string somebody supplied — so the
 * ONLY value this module will ever write is the exact literal, matched with
 * `===`. Anything else, including a 10 KB value, leaves the field ABSENT.
 *
 * ABSENT means "an MCP client", never "an agent": nothing in this file can know
 * which client made a call, and a field that claimed to would be a fabrication.
 *
 * A self-test line is deliberately NOT counted toward
 * `sessions.lastBootstrapAt` / `lastSaveAt`. A self-test is not a session
 * start and did not save anyone's handoff, and those two readings are the one
 * strip the whole memory layer exists for — a false reading there is worse than
 * no reading.
 *
 * ── BEST-EFFORT, AND WHAT THAT COSTS ────────────────────────────────────────
 *
 * `appendUsage` never throws to its caller and is never awaited by the
 * dispatch handler: a tool call must not get slower, and must not fail,
 * because an observability file could not be written. The price, stated rather
 * than hidden: an append still in flight when the MCP child process exits is
 * LOST, and an unwritable log loses every line (with one stderr line per
 * process, never more — a message repeated per call would itself be the
 * defect, and stdout belongs to JSON-RPC framing; see the MCP stdout
 * discipline note in CLAUDE.md).
 *
 * ── SIZE ────────────────────────────────────────────────────────────────────
 *
 * At ~150 bytes a line, MAX_LOG_BYTES (1 MB) is ~7,000 calls. On overflow the
 * file is renamed to `<path>.1`, keeping exactly one previous generation, so
 * the feature is bounded at ~2 MB on disk and ~2 MB to parse. `logStartedAt`
 * is read from the OLDEST file present, which is what lets the map say "not
 * used since this log began" with a real age instead of the word "never".
 *
 * Appends are O_APPEND writes of ~150 bytes — or, on the first call of a
 * process, ONE write carrying the session line AND the first tool line, worst
 * case 182 + 291 = 473 bytes (v3.88.0; was 131 + 291) — still under PIPE_BUF, so two processes
 * appending concurrently interleave whole writes but never corrupt one. That
 * one-write shape is also what guarantees a process's session line lands
 * BEFORE its first tool line without any ordering machinery.
 *
 * ROTATION AND THE SESSION LINE, stated rather than discovered: a process
 * whose session line has been rotated out of both generations while its tool
 * lines survive loses its client label. The summariser reports `client: null`
 * for that sid — "no session line for this id", which is a different fact from
 * `other` ("a name we did not recognise") and is kept different.
 */

import { randomBytes } from 'crypto';
import { existsSync } from 'fs';
import { appendFile, rename, stat, readFile } from 'fs/promises';
import path from 'path';
import {
  APP_ROOT, getBundleUserDataDir, getMcpUsageLogPath, getUserDataDir, isBundleInstall,
} from './paths.js';
import { labelForClient, normaliseStoredClient } from './mcp-clients.js';
import { listHarnesses } from './harness-adapters.js';

/** Rotate at this size; one previous generation is kept as `<path>.1`. */
export const MAX_LOG_BYTES = 1024 * 1024;

/**
 * A TOOL line's keys, in emission order. The guard compares against this array.
 *
 * The first SEVEN are always present. `project` and `via` are the two optional
 * keys and are emitted last, in that order, so an ordinary line differs from a
 * v3.61.0 line by exactly one added key (`sid`) and a line that names no
 * project carries no `project` key at all — absent, never null, which is the
 * v3.61.0 rule for `via` applied to the new field for the same reason: a key
 * set is a contract and an always-present null is a second thing to explain.
 */
export const LINE_KEYS = ['ts', 'tool', 'domain', 'ok', 'refused', 'ms', 'sid', 'project', 'via', 'small'];

/** The seven keys every tool line carries. `LINE_KEYS` minus the optionals. */
export const LINE_KEYS_ALWAYS = LINE_KEYS.slice(0, 7);

/** The optional keys a tool line carries only when there is something to say. */
export const LINE_KEYS_OPTIONAL = LINE_KEYS.slice(7);

/** The SESSION line's keys, in emission order. `via` is optional here too. */
export const SESSION_LINE_KEYS = ['ts', 'ev', 'sid', 'client', 'via', 'pid', 'v', 'tsig', 'app'];

/**
 * v4.13.0 (N-4, CONTRACT §1.1) — A NAMED WIDENING of the session line: `app`,
 * the adapter id of the first app or vendor CLI found walking THIS bridge's
 * parent processes (`detectOwnApp` in mcp-bridge-status.js, one argv-only `ps`
 * read at bridge start). It is what lets a session that never saved still be
 * attributed (the Claude app's Code tab reports a client name nobody has
 * observed, so it is logged `other`).
 *
 * ALLOW-LISTED, like `client`: the value is an adapter id from
 * `listHarnesses()` or the literal `other`; anything else is DROPPED (never
 * written, never coerced). No process name, path or argv ever reaches the
 * line. ≤ BRIDGE_APP_MAX characters, so MAX_LINE_BYTES stays a proof:
 * 182 + `,"app":"…"` (9 + 24) = 215 bytes, and the coupled first write is
 * 215 + 291 + 2 = 508, still under the 512-byte PIPE_BUF floor.
 * Nothing in mcp/ branches on it. v4.20.0: a Claude save's line keeps it as a
 * label too (`place`, save-place.js); no reply and no refusal depends on it.
 */
export const BRIDGE_APP_MAX = 24;
export const BRIDGE_APP_OTHER = 'other';

/** The allow-list result for an app id, or null (drop the key). */
export function normaliseBridgeApp(v) {
  if (typeof v !== 'string' || !v || v.length > BRIDGE_APP_MAX) return null;
  if (v === BRIDGE_APP_OTHER) return BRIDGE_APP_OTHER;
  let ids = [];
  try { ids = listHarnesses(); } catch { ids = []; }
  return ids.includes(v) ? v : null;
}

/**
 * THE BRIDGE'S IDENTITY ON ITS SESSION LINE (v3.88.0): `pid`, `v` (the
 * package version) and `tsig` (the tool-list signature, `mcp/tool-signature.js`).
 * All three describe the PROCESS and the shipped code, never anything a user
 * wrote, so the line stays content-free. They are what lets the app say which
 * open bridge serves which tool list — compared by signature, never by file
 * mtimes (see `src/brain/mcp-bridge-status.js`). Each is bounded, so the byte
 * ceiling stays a proof (MAX_LINE_BYTES).
 */
export const BRIDGE_PID_MAX = 99_999_999;
export const BRIDGE_VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
export const BRIDGE_TSIG_RE = /^[0-9a-f]{8}$/;

/** The identity fields, normalised: an unusable value is DROPPED, never coerced. */
export function normaliseBridgeIdentity(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  if (Number.isInteger(o.pid) && o.pid > 0 && o.pid <= BRIDGE_PID_MAX) out.pid = o.pid;
  if (typeof o.v === 'string' && BRIDGE_VERSION_RE.test(o.v)) out.v = o.v;
  if (typeof o.tsig === 'string' && BRIDGE_TSIG_RE.test(o.tsig)) out.tsig = o.tsig;
  const app = normaliseBridgeApp(o.app);
  if (app) out.app = app;
  return out;
}

let _identity = {};

/**
 * Set by `mcp/server.js` at startup, before any session line can be written.
 * Never set in the web server, so the app's own lines carry none of it.
 */
export function setSessionIdentity(o) {
  _identity = normaliseBridgeIdentity(o);
}

/**
 * v4.13.0: the bridge's parent app, known a few milliseconds after start (a
 * `ps` read). Joins the identity; the session line written after it carries
 * it. A line written before it (a tool call faster than `ps`) goes without —
 * `app` is then ABSENT, which reads as "not determined", never as `other`.
 */
export function setSessionApp(app) {
  const a = normaliseBridgeApp(app);
  if (a) _identity = { ..._identity, app: a };
}

/** v4.20.0: the app that started this bridge, or null. Its one reader is the label on a save (save-place.js). */
export function sessionApp() { return _identity.app || null; }

/** TEST-ONLY: forget the identity, as a process that never set one. */
export function __resetSessionIdentity() { _identity = {}; }

/** The only value `ev` may hold, and the only line kind that is not a call. */
export const SESSION_EV = 'session';

/** The only value `via` may ever hold. Matched with `===`, never a pattern. */
export const VIA_SELF_TEST = 'self-test';

/** The environment variable the app's exercise run sets on the MCP child. */
export const VIA_ENV_VAR = 'CURATOR_MCP_VIA';

/** Default recency window for `count7d`. */
export const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * What a tool name may look like. Anything else is logged as `unknown`.
 *
 * 32 characters: the longest real name is `scan_semantic_duplicates` at 24, so
 * this leaves eight characters of headroom for a tool nobody has written yet.
 *
 * It was 40 until v3.61.0, and the eight characters were given up to keep the
 * byte ceiling a PROOF once `via` joined the line (see MAX_LINE_BYTES). The
 * ceiling has since moved to 300 for v3.63.0's `sid`/`project`, but the bound
 * stays: eight characters of headroom is plenty, and widening it again would
 * put the arithmetic back in play for nothing.
 * The trade is one-directional and cheap: a tool name over 32 characters is
 * logged as `unknown` — which is already what happens to a name over 40, and
 * to every name of any length that is not shaped like an identifier.
 */
const TOOL_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;

/**
 * What a domain slug may look like. Deliberately a LOCAL copy rather than an
 * import of `mcp/util.js`'s isValidDomain: `src/brain/` must not depend on
 * `mcp/` (the dependency runs the other way), and this check exists to keep a
 * user string out of a file, not to decide whether a domain is addressable.
 *
 * It is NARROWER than isValidDomain, which allows 200 characters. That is a
 * deliberate trade, and it is the only place this module loses information: a
 * domain whose slug is longer than 48 characters is recorded as `null` rather
 * than lengthening the line. Written out, the bound is what makes the size
 * ceiling a PROOF rather than a test result — see MAX_LINE_BYTES.
 */
const DOMAIN_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

/**
 * What a PROJECT slug may look like. A LOCAL copy of `working-state.js`'s
 * `SEGMENT_RE` + its 64-character `isSafeSegment` ceiling, for the same reason
 * DOMAIN_SLUG_RE is a local copy: this module sits on the MCP child's import
 * graph and must not drag the store in behind it, and the check exists to keep
 * a user string out of a file rather than to decide whether a project is
 * addressable.
 *
 * Unlike the domain bound, this one is NOT narrower than the store's. It is
 * exactly 64 because a project slug the meter cannot name is a meter that
 * cannot say which project it is about — the four-byte saving would buy a
 * reading nobody can act on. The ceiling below absorbs the cost instead.
 */
const PROJECT_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

/**
 * THE SESSION ID. Minted ONCE, at module load, for the life of this process.
 *
 * 12 hex characters = 48 bits. Birthday bound n²/2^49 over one log generation:
 * at 1,000 sessions ≈ 1.8 × 10⁻¹², at 5,000 ≈ 4.4 × 10⁻¹¹. The 8-hex
 * alternative costs four fewer bytes and gives ≈ 5.8 × 10⁻⁵ at 1,000 — small,
 * but a collision MERGES two sessions and is INVISIBLE, and this is the strip
 * whose entire purpose is to not report a false reading. Four bytes on a local
 * file that rotates at 1 MB is not a price worth the ambiguity.
 *
 * `crypto.randomBytes`, not `Math.random`: this is an identifier that must not
 * repeat, and the cost is one 6-byte draw per process.
 *
 * It is NOT re-readable from the environment and NOT resettable in production.
 * A test that needs two different ids spawns two processes — which is the
 * property being asserted anyway.
 */
let _sid = randomBytes(6).toString('hex');

/** The shape a `sid` must have to be read back off disk as a session. */
export const SID_RE = /^[0-9a-f]{12}$/;

/** This process's session id. One bridge process is one session. */
export function getSessionId() {
  return _sid;
}

/** TEST-ONLY: mint a fresh id, as a new process would. Never called in production. */
export function __newSessionIdForTest() {
  _sid = randomBytes(6).toString('hex');
  _sessionLinePending = true;
  return _sid;
}

/**
 * The proven ceiling on one line, before the newline. Pinned by the guard.
 *
 * Every variable part of a line is bounded, so this is arithmetic and not a
 * measurement that happened to come out low. The WORST TOOL LINE:
 *
 *   {              1
 *   "ts":"…"      31   (5 + a 26-byte quoted ISO stamp)
 *   ,"tool":"…"   42   (8 + 2 quotes + 32, the TOOL_NAME_RE bound)
 *   ,"domain":…   60   (10 + 2 quotes + 48, the DOMAIN_SLUG_RE bound)
 *   ,"ok":false   11
 *   ,"refused":…  15
 *   ,"ms":…       14   (6 + 8 digits, ms clamped at 86_400_000)
 *   ,"sid":"…"    21   (7 + 2 quotes + 12, SID_RE)
 *   ,"project":…  77   (11 + 2 quotes + 64, PROJECT_SLUG_RE)
 *   ,"via":"…"    18   (the literal, or the field is absent)
 *   }              1
 *                 ───
 *                 291
 *
 * …and the worst SESSION line, which the same ceiling covers:
 *
 *   { + "ts" + ,"ev":"session" + ,"sid" + ,"client":"…" + ,"via" + }
 *   1 +  31  +      15         +   21   + 44 (10+2+32)  +  18   + 1  = 131
 *
 * v3.88.0 adds the bridge's identity to it:
 *
 *   ,"pid":…      15   (7 + 8 digits, BRIDGE_PID_MAX)
 *   ,"v":"…"      18   (6 + 11, BRIDGE_VERSION_RE's 3+1+3+1+3, + 1 quote)
 *   ,"tsig":"…"   18   (9 + 8 hex, BRIDGE_TSIG_RE, + 1 quote)
 *                 ───
 *   131 + 51 = 182, still far under 300. The coupled first write (session line
 *   + tool line + 2 newlines) is 182 + 291 + 2 = 475 bytes, under the 512-byte
 *   PIPE_BUF floor, so the O_APPEND atomicity argument still holds.
 *
 * v4.13.0 adds `app` (BRIDGE_APP_MAX = 24, allow-listed):
 *
 *   ,"app":"…"    33   (8 + 24 + 1 quote)
 *   182 + 33 = 215; the coupled first write is 215 + 291 + 2 = 508 bytes,
 *   still under the 512-byte PIPE_BUF floor.
 *
 * **THIS NUMBER MOVED IN v3.63.0: 200 → 300**, and it had to. `sid` is 21
 * bytes and `project` is 77, so the v3.61.0 worst case of 193 becomes 291
 * whatever else is traded away — there is no arrangement of these fields that
 * fits 200. What was NOT done to save bytes, and must not be: narrowing
 * DOMAIN_SLUG_RE or bounding `project` below the store's own 64. Either drops
 * a REAL name to null, and a meter that cannot name the project it is about is
 * not a meter. The file is local and rotates at 1 MB; a hundred bytes on the
 * worst line costs nothing anybody can feel.
 *
 * ** A USER-VISIBLE SENTENCE DEPENDS ON THIS NUMBER. ** The MCP bridge page's
 * privacy ⓘ states the ceiling in as many words, and a figure the product
 * tells a user is a contract. When this constant moves, that sentence and the
 * docs that quote it move with it — MAX_LINE_BYTES_LABEL exists so a view can
 * derive the number instead of typing it a second time.
 */
export const MAX_LINE_BYTES = 300;

/** The ceiling in the words a user reads. Derived, never typed twice. */
export const MAX_LINE_BYTES_LABEL = `${MAX_LINE_BYTES} bytes`;

let _warnedThisProcess = false;

/** stderr, once per process. Never stdout — that is the JSON-RPC stream. */
function warnOnce(err) {
  if (_warnedThisProcess) return;
  _warnedThisProcess = true;
  const detail = (err && (err.code || err.message)) || 'unknown error';
  console.error(
    `[The Curator] MCP usage log could not be written (${detail}). ` +
    `Tool calls are unaffected; the Settings tool map will be incomplete.`,
  );
}

/** TEST-ONLY: re-arm the once-per-process stderr notice. */
export function __resetUsageWarning() {
  _warnedThisProcess = false;
}

/**
 * `via`, normalised to the one literal or to null.
 *
 * An `===` against the literal rather than a pattern: the value arrives from
 * an environment variable, and the set of legal values has exactly one member.
 * A pattern would be a place for a second member to be added without anyone
 * deciding that a second member is allowed in a content-free file.
 */
export function normaliseVia(v) {
  return v === VIA_SELF_TEST ? VIA_SELF_TEST : null;
}

/**
 * Read `via` off a process environment. Re-read per call, never snapshotted at
 * import: the same rule paths.js's getters follow, so a seam set after import
 * still wins and a test does not depend on module load order.
 */
export function viaFromEnv(env) {
  const e = env || (typeof process !== 'undefined' ? process.env : null);
  return normaliseVia(e ? e[VIA_ENV_VAR] : null);
}

/** Build the one tool line this module will ever write. Total function — no throw. */
export function buildUsageLine(entry, nowIso) {
  const e = entry || {};
  const tool = typeof e.tool === 'string' && TOOL_NAME_RE.test(e.tool) ? e.tool : 'unknown';
  const domain = typeof e.domain === 'string' && DOMAIN_SLUG_RE.test(e.domain) ? e.domain : null;
  let ms = Number(e.ms);
  if (!Number.isFinite(ms) || ms < 0) ms = 0;
  // Bounded so a broken clock cannot write an arbitrarily long number, which
  // is the only way a line could grow past the byte ceiling the guard pins.
  ms = Math.min(Math.round(ms), 86_400_000);
  const rec = {
    ts: nowIso || new Date().toISOString(),
    tool,
    domain,
    ok: e.ok === true,
    refused: e.refused === true,
    ms,
    // ALWAYS present from v3.63.0 on. An entry may name one (the in-process
    // seam the suites drive); otherwise it is this process's id. A supplied
    // value that is not 12 lowercase hex is not a sid — it falls back to this
    // process's own rather than being written, because a sid is the KEY the
    // meter groups on and a forged one merges two sessions.
    sid: typeof e.sid === 'string' && SID_RE.test(e.sid) ? e.sid : _sid,
  };
  // The two optional keys, in LINE_KEYS order. Absent, never null — same rule
  // and same reason as `via` in v3.61.0: the guard compares the key set
  // exactly, and a key that is always there carrying nothing is a key that has
  // to be explained to every reader of the file.
  const project = typeof e.project === 'string' && PROJECT_SLUG_RE.test(e.project) ? e.project : null;
  if (project) rec.project = project;
  const via = normaliseVia(e.via);
  if (via) rec.via = via;
  // v4.26.0 (W3): a successful small workers/plans report on save_working_state.
  // Absent on every other line; gated on tool + ok + !refused so the worst-case
  // line stays bounded at 291 bytes (< MAX_LINE_BYTES = 300).
  if (e.small === true && tool === 'save_working_state' && rec.ok === true && !rec.refused) {
    rec.small = true;
  }
  return JSON.stringify(rec);
}

/**
 * Build the ONE session line a process writes. Total function — no throw.
 *
 * `client` is ALWAYS present and is ALWAYS an allow-list result: a canonical
 * harness id, or the literal `other`. The caller's string never reaches disk.
 */
export function buildSessionLine(entry, nowIso) {
  const e = entry || {};
  const rec = {
    ts: nowIso || new Date().toISOString(),
    ev: SESSION_EV,
    sid: typeof e.sid === 'string' && SID_RE.test(e.sid) ? e.sid : _sid,
  };
  // `undefined` OMITS THE KEY; `null` writes `other`. The distinction is the
  // whole of v3.64.0's addition here and it is not a nicety (see below).
  //
  // The STARTUP line is written before any client has identified itself: in
  // the initialize era `getClientVersion()` is empty until the handshake, and
  // in the 2026-07-28 era there is no handshake at all and `_meta` arrives
  // with the first REQUEST. Nobody has been asked, so the key is ABSENT.
  // `other` would be a reading — "a name we did not recognise" — asserted
  // about a question not yet put.
  //
  // At a TOOL CALL both eras HAVE been consulted, so `null` there is an
  // answer ("the client did not say") and is written as `other`, exactly as
  // every version since v3.63.0 wrote it.
  if (e.client !== undefined) rec.client = labelForClient(e.client);
  const via = normaliseVia(e.via);
  if (via) rec.via = via;
  // The bridge identity (v3.88.0): the entry's own values win (the suites'
  // seam), else what `setSessionIdentity` recorded for this process. Every
  // value is re-normalised here, so nothing unbounded reaches the line.
  const id = normaliseBridgeIdentity({
    pid: e.pid !== undefined ? e.pid : _identity.pid,
    v: e.v !== undefined ? e.v : _identity.v,
    tsig: e.tsig !== undefined ? e.tsig : _identity.tsig,
    app: e.app !== undefined ? e.app : _identity.app,
  });
  if (id.pid !== undefined) rec.pid = id.pid;
  if (id.v !== undefined) rec.v = id.v;
  if (id.tsig !== undefined) rec.tsig = id.tsig;
  if (id.app !== undefined) rec.app = id.app;
  return JSON.stringify(rec);
}

/**
 * Has this process already written its session line?
 *
 * Set SYNCHRONOUSLY at the top of the first `appendUsage`, before any `await`
 * — the rule v3.3.0's ingest queue records in as many words ("do not fix a
 * concurrency report by adding another check after an await; that narrows the
 * window rather than closing it"). Two tool calls dispatched in the same tick
 * therefore produce exactly one session line.
 */
let _sessionLinePending = true;

/**
 * Has this process written a session line that NAMES its client?
 *
 * Separate from `_sessionLinePending` because the two facts arrive at
 * different moments: a bridge can write "a session began" before anything has
 * said who is on the other end of the pipe. At most one client-bearing line is
 * ever written, so a process contributes one or two session lines and never
 * more.
 */
let _sessionClientPending = true;

/** TEST-ONLY: re-arm the session line, as a fresh process would. */
export function __resetSessionLine() {
  _sessionLinePending = true;
  _sessionClientPending = true;
}

/**
 * Write this process's session line NOW, without waiting for a tool call.
 *
 * ── THE MEASUREMENT THAT MADE THIS NECESSARY (2026-09-20) ──────────────────
 *
 * v3.63.0 coupled the session line to the first tool line — one `appendFile`,
 * two lines, so their ORDER needed no machinery and the O_APPEND atomicity
 * argument covered both. The cost was invisible until the harness campaign ran
 * it: a bridge that is opened and never asked for a tool writes NOTHING. Four
 * real Claude Code sessions in arm B opened the bridge, did no read and no
 * save, and left no trace — so `scripts/measure-harness.js` printed
 * `not-measured`, which reads as "nobody ran it" when the truth was "four
 * sessions ran and none of them used the memory layer". That is the exact
 * confusion between an ABSENT measurement and a measured ZERO that the whole
 * honesty meter exists to prevent, reproduced inside the instrument.
 *
 * A single startup line needs none of the coupling: one line is atomic on its
 * own (182 bytes since v3.88.0, far under the 512-byte PIPE_BUF floor), and there is no
 * second line for it to be ordered against.
 *
 * Called TWICE at most per process, and the second time only to supply a
 * client the first could not know:
 *
 *   at startup            `appendSessionLine()`            — no client yet
 *   at `oninitialized`    `appendSessionLine({client})`    — the initialize era
 *   (new era) first call  folded into `appendUsage`'s write — see there
 *
 * Fire-and-forget and total, exactly like `appendUsage`: the returned promise
 * always resolves, and a log that cannot be written never reaches a caller.
 */
export async function appendSessionLine(entry = {}) {
  // SYNCHRONOUS claims, before any await — the v3.3.0 rule. Two callers in one
  // tick therefore produce one line each at most, never a duplicate.
  const hasClient = entry.client !== undefined && entry.client !== null;
  if (!_sessionLinePending && (!hasClient || !_sessionClientPending)) return;
  _sessionLinePending = false;
  if (hasClient) _sessionClientPending = false;
  try {
    const file = getMcpUsageLogPath();
    const via = entry.via !== undefined ? entry.via : viaFromEnv();
    // `undefined` when nothing was given, so the key is OMITTED rather than
    // written as `other` — the distinction buildSessionLine draws.
    const line = `${buildSessionLine({ sid: entry.sid || _sid, client: hasClient ? entry.client : undefined, via })}\n`;
    try {
      const st = await stat(file);
      if (st.size >= MAX_LOG_BYTES) await rename(file, `${file}.1`);
    } catch { /* absent or unstattable — appendFile decides */ }
    await appendFile(file, line, 'utf8');
  } catch (err) {
    warnOnce(err);
  }
}

/**
 * Append one usage record. Fire-and-forget: returns a promise that ALWAYS
 * resolves, so a caller may ignore it without risking an unhandled rejection.
 * Never throws, synchronously or otherwise.
 *
 * On a process's FIRST call this writes TWO lines in ONE `appendFile`: the
 * session line, then the tool line. One write, so the order is guaranteed
 * without any ordering machinery and the O_APPEND atomicity argument still
 * holds (worst case 182 + 291 + 2 newlines = 475 bytes since v3.88.0, under PIPE_BUF).
 */
export async function appendUsage(entry) {
  // SYNCHRONOUS claims — see _sessionLinePending. Nothing may await above this.
  //
  // THE FALLBACK ARM: no session line exists at all yet — the startup append
  // never ran or could not claim. v3.63.0's coupled two-lines-one-write path,
  // behaviour unchanged.
  const writeSession = _sessionLinePending;
  // THE SECOND ARM (v3.64.0): a session line exists but names no client,
  // because it was written at STARTUP before anyone had identified themselves.
  // This is the first moment the question is answerable — both protocol eras
  // have now been consulted by the dispatch — so the answer is written even
  // when it is `other`. At a tool call `other` means "the client did not say",
  // which is a reading; before one, absence means "nobody has been asked yet",
  // which is not. At most TWO session lines per process, ever.
  const writeClientLine = !writeSession && _sessionClientPending;
  if (writeSession) _sessionLinePending = false;
  if (writeSession || writeClientLine) _sessionClientPending = false;
  try {
    const file = getMcpUsageLogPath();
    // `via` comes from the CHILD'S ENVIRONMENT, not from the dispatch handler:
    // the handler knows which tool ran, and only the process that spawned this
    // one knows why. An entry may still carry it (that is the in-process seam
    // the suites drive) and an explicit value wins.
    const via = entry && entry.via !== undefined ? entry.via : viaFromEnv();
    const toolLine = `${buildUsageLine({ ...(entry || {}), via })}\n`;
    // `?? null`, NEVER `labelForClient()` here: this value is labelled ONCE,
    // inside `buildSessionLine`. Labelling it twice turns a correctly-read
    // harness into `other` for every client whose id differs from its raw name
    // — which is most of them — and `normaliseStoredClient`'s docblock records
    // that exact defect being caught on the read side. `null` (rather than
    // undefined) is what makes the key PRESENT on this path.
    const sessionLine = (writeSession || writeClientLine)
      ? `${buildSessionLine({ sid: (entry && entry.sid) || _sid, client: (entry && entry.client) ?? null, via })}\n`
      : '';
    // Rotate BEFORE appending, so the new line always lands in a file under
    // the cap. Statting per call rather than tracking the size in memory: the
    // app and the MCP child are separate processes over one file, and an
    // in-memory count in either of them is wrong the moment the other writes.
    // A stat is ~0.1 ms and this whole function is off the response path.
    try {
      const st = await stat(file);
      if (st.size >= MAX_LOG_BYTES) await rename(file, `${file}.1`);
    } catch { /* absent (first append) or unstattable — appendFile decides */ }
    await appendFile(file, sessionLine + toolLine, 'utf8');
  } catch (err) {
    warnOnce(err);
  }
}

// ── Reading ─────────────────────────────────────────────────────────────────

/**
 * EVERY usage log this machine may be writing — not just the one this process
 * would write to.
 *
 * ── THE MEASUREMENT (2026-09-20, the maintainer's Mac) ─────────────────────
 *
 * One machine, one user, two Curators: a git checkout the CLI and `npm start`
 * run from, and the installed `.app` Claude Desktop launches the bridge out
 * of. `getUserDataDir()` resolves differently in each by design — APP_ROOT in
 * repo mode, `~/Library/Application Support/The Curator` in bundle mode — so
 * `getMcpUsageLogPath()` answered two different files:
 *
 *     <checkout>/.mcp-usage.jsonl                                (the CLI's)
 *     ~/Library/Application Support/The Curator/.mcp-usage.jsonl (the .app's)
 *
 * Every bridge call the user actually made landed in the second. The stop
 * hook, running from the checkout, read the first — and found no save, ever.
 * `stopDecision`'s rung 3 ("a save landed in this session") could therefore
 * never fire, and the hook asked the model to save again at the end of every
 * single turn, including turns that had just saved. A nudge that fires when
 * the thing it asks for has already happened is a nudge an agent learns to
 * ignore, which costs the whole capture mechanism its credibility.
 *
 * ── WHY A UNION, AND WHY ONLY FOR READERS ──────────────────────────────────
 *
 * A READ of both is always safe: the lines are content-free, they are this
 * user's own, and the worst an extra file can do to the hook's tally is push
 * it towards asking LESS often — the fail-safe direction, the same one
 * `tallyUsageLines` already takes for a line with no `project`.
 *
 * A WRITE must never be split across them, and nothing here writes: the
 * appender keeps using `getMcpUsageLogPath()` alone, so a process appends to
 * its OWN log and the rotation arithmetic stays about one file. Two writers
 * on one file is what `O_APPEND` + `PIPE_BUF` makes safe; two files one
 * writer each is simply two files.
 *
 * ── THE BUNDLE PATH IS IMPORTED, NEVER RETYPED ─────────────────────────────
 *
 * `getBundleUserDataDir()` is the same function `paths.js`'s own bundle
 * branch calls (on macOS it is Application Support/The Curator; on Windows
 * %LOCALAPPDATA%\TheCurator\App, one level BELOW the shared root, which is
 * why it is not getAppSupportDir()), and the BASENAME is taken from `getMcpUsageLogPath()` rather than
 * written out a second time. A second spelling of either would be the exact
 * class of drift this module's own docblock warns about — and the failure
 * would be silent, because a path that names no file reads as an empty log.
 *
 * ── AND IT MUST NOT REACH OUT OF AN ISOLATED TEST ──────────────────────────
 *
 * A suite that redirects user data to a tempdir must not then be handed the
 * maintainer's real log: its expected counts would move with whatever he had
 * done that morning. So the second candidate is offered ONLY when this
 * process resolved its user-data dir the ordinary way. Both seams are
 * checked, because `__setUserDataDirOverride` leaves no env var behind.
 *
 * `deps` is the test seam for this function itself — the arms it has
 * (isolated / repo-with-a-bundle-log / repo-without / a bundle install) are
 * otherwise reachable only by being a different install.
 */
export function candidateUsageLogPaths(deps = {}) {
  const primary = deps.primary || getMcpUsageLogPath();
  const out = [primary];
  const exists = deps.exists || existsSync;
  try {
    // TEST-ONLY SEAM, in the CURATOR_TEST_* family and unset in production.
    // `deps.bundleDir` cannot cross a process boundary, and the union's whole
    // point is what a SPAWNED `my-curator hook` sees; the isolation rule below
    // would otherwise suppress the second candidate in every suite, leaving the
    // behaviour testable only by unit. When this is set, the suite has named
    // the directory itself — so it is a fixture, not the maintainer's home,
    // and the suppression does not apply.
    const seam = (deps.env || process.env).CURATOR_TEST_BUNDLE_LOG_DIR;
    if (seam) {
      const c = path.join(path.resolve(seam), path.basename(primary));
      if (c !== primary && exists(c)) out.push(c);
      return out;
    }
    const bundle = deps.bundleDir !== undefined ? deps.bundleDir : getBundleUserDataDir();
    const userData = deps.userDataDir !== undefined ? deps.userDataDir : getUserDataDir();
    const bundleInstall = deps.isBundle !== undefined ? deps.isBundle : isBundleInstall();
    const env = deps.env || process.env;
    const appRoot = deps.appRoot !== undefined ? deps.appRoot : APP_ROOT;
    const isolated = !!env.CURATOR_TEST_USER_DATA_DIR || (!bundleInstall && userData !== appRoot);
    if (isolated || !bundle) return out;
    const candidate = path.join(bundle, path.basename(primary));
    if (candidate !== primary && exists(candidate)) out.push(candidate);
  } catch { /* a candidate we cannot resolve is simply not offered */ }
  return out;
}

// Parsed lines, cached on the identity of the two files (mtime + size of each,
// and whether each exists). Nothing else invalidates it, because nothing else
// can change a file: this is the same "no invalidation logic to get wrong"
// shape as files.js's logDateCache and v3.57.0's health-scan signature.
let _cache = null;   // { key, lines }

function fileKeyPart(st) {
  return st ? `${st.mtimeMs}:${st.size}` : 'absent';
}

async function statOrNull(file) {
  try { return await stat(file); } catch { return null; }
}

function parseLines(text) {
  const out = [];
  let malformed = 0;
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    let rec;
    try { rec = JSON.parse(raw); } catch { malformed++; continue; }
    if (!rec || typeof rec !== 'object' || typeof rec.ts !== 'string') { malformed++; continue; }
    const t = Date.parse(rec.ts);
    if (!Number.isFinite(t)) { malformed++; continue; }
    // Normalised on READ as well as on write — for `via`, `sid` and `client`
    // alike. A line on disk can have been hand-edited or written by a future
    // version, and everything downstream treats these as settled facts.
    const via = normaliseVia(rec.via);
    const sid = typeof rec.sid === 'string' && SID_RE.test(rec.sid) ? rec.sid : null;
    if (rec.ev === SESSION_EV) {
      // A SESSION line. It is not a call: it has no tool, contributes to no
      // tile, and must never reach `byTool`. A session line with no usable
      // sid is useless (nothing can join to it) and is dropped as malformed.
      if (!sid) { malformed++; continue; }
      out.push({
        ts: rec.ts, at: t, ev: SESSION_EV, sid, via,
        // The allow-list runs on read too, so a hand-edited or future-written
        // client name cannot put an arbitrary string in front of a reader.
        // `normaliseStoredClient`, NOT `labelForClient`: what is on the line is
        // already a canonical id, and most ids are not also raw keys, so the
        // write-side function would quietly re-label `codex` as `other`.
        // ABSENT (v3.64.0's startup line) stays NULL rather than becoming
        // `other`: "nobody has said yet" is not "a name we did not know".
        client: rec.client === undefined || rec.client === null
          ? null
          : normaliseStoredClient(rec.client),
        // v3.88.0 — the bridge identity, re-checked on read like every field
        // here. ABSENT on any line written before v3.88.0, which is exactly
        // what makes a bridge's tool list "unknown" rather than "same".
        ...(() => {
          const id = normaliseBridgeIdentity(rec);
          // v4.13.0: `app` re-checked against the allow-list on read too.
          return { pid: id.pid ?? null, v: id.v ?? null, tsig: id.tsig ?? null, app: id.app ?? null };
        })(),
      });
      continue;
    }
    out.push({
      ts: rec.ts,
      at: t,
      tool: typeof rec.tool === 'string' ? rec.tool : 'unknown',
      domain: typeof rec.domain === 'string' ? rec.domain : null,
      ok: rec.ok === true,
      refused: rec.refused === true,
      ms: Number.isFinite(rec.ms) ? rec.ms : 0,
      via,
      // null on a line written before v3.63.0 — a LEGACY line, never a session.
      sid,
      project: typeof rec.project === 'string' && PROJECT_SLUG_RE.test(rec.project) ? rec.project : null,
      ...(rec.small === true ? { small: true } : {}),
    });
  }
  return { records: out, malformed };
}

/**
 * Read the log and aggregate it per tool.
 *
 *   {
 *     present, path, logBytes, logStartedAt, lineCount, malformedLines,
 *     byTool: { <name>: {lastUsedAt, lastOk, lastVia, count7d, countTotal,
 *                        refusedTotal, selfTestTotal, count7dAgent} },
 *     sessions: { lastBootstrapAt, lastSaveAt },   // self-test lines EXCLUDED
 *   }
 *
 * `logStartedAt` comes from the first parseable line of the OLDEST file
 * present (`.1` when it exists), which is the value the map needs to say "not
 * used since this log began" honestly — the app must never claim a tool has
 * NEVER been used when all it knows is that this file does not mention it.
 *
 * Options: `now` (clock seam, ms), `since` (ms/ISO/Date — the recency window
 * for `count7d`; defaults to now − 7 days), `noCache`.
 */
export async function readUsage(opts = {}) {
  const file = getMcpUsageLogPath();
  const prev = `${file}.1`;
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  let since = opts.since;
  if (since instanceof Date) since = since.getTime();
  else if (typeof since === 'string') since = Date.parse(since);
  if (!Number.isFinite(since)) since = now - RECENT_WINDOW_MS;

  const [stMain, stPrev] = await Promise.all([statOrNull(file), statOrNull(prev)]);
  const key = `${fileKeyPart(stPrev)}|${fileKeyPart(stMain)}`;

  let lines;
  let malformedLines;
  if (!opts.noCache && _cache && _cache.key === key) {
    lines = _cache.lines;
    malformedLines = _cache.malformed;
  } else {
    const records = [];
    let malformed = 0;
    // Oldest file first, so `logStartedAt` is the first record overall.
    for (const f of [stPrev ? prev : null, stMain ? file : null]) {
      if (!f) continue;
      let text;
      try { text = await readFile(f, 'utf8'); } catch { continue; }
      const parsed = parseLines(text);
      records.push(...parsed.records);
      malformed += parsed.malformed;
    }
    lines = records;
    malformedLines = malformed;
    _cache = { key, lines, malformed };
  }

  const present = !!(stMain || stPrev);
  const logBytes = (stMain ? stMain.size : 0) + (stPrev ? stPrev.size : 0);

  const byTool = Object.create(null);
  let lastBootstrapAt = null;
  let lastSaveAt = null;
  // SESSION LINES ARE NOT CALLS. They carry no tool, so counting them would
  // invent a tile named `unknown` and inflate `lineCount`, which the app
  // reports as "calls recorded". `logStartedAt` above deliberately still comes
  // from the first record of EITHER kind: it answers "when did this file
  // begin", and a session line is a line in the file.
  const toolLines = lines.filter((r) => r.ev !== SESSION_EV);
  const sessionLineCount = lines.length - toolLines.length;
  for (const r of toolLines) {
    let agg = byTool[r.tool];
    if (!agg) {
      agg = byTool[r.tool] = {
        lastUsedAt: null, lastOk: null, lastVia: null,
        count7d: 0, countTotal: 0, refusedTotal: 0, selfTestTotal: 0,
        count7dAgent: 0, lastAgentAt: null,
      };
    }
    agg.countTotal++;
    // v3.88.0 — the newest call that was NOT the app's own test run: "when
    // did an AGENT last use this tool", which `lastUsedAt` cannot answer once
    // a "Test all N tools" press has touched every tool.
    if (r.via !== VIA_SELF_TEST && (agg.lastAgentAt === null || r.at >= Date.parse(agg.lastAgentAt))) agg.lastAgentAt = r.ts;
    if (r.refused) agg.refusedTotal++;
    if (r.via === VIA_SELF_TEST) agg.selfTestTotal++;
    if (r.at >= since) agg.count7d++;
    // ── count7dAgent (v3.66.0): THE SAME WINDOW, SELF-TEST LINES EXCLUDED ──
    //
    // `count7d` counts EVERY line in the window, including the app's own
    // "Test all N tools" run — one press puts a call on every tool, and a
    // "busiest tools this week" bar drawn from it would say, for seven days,
    // that every tool was used by an agent. `count7d` keeps its shipped
    // meaning (the tile pins it); this is the number a PEER COMPARISON may be
    // drawn from. Refusals stay in: a refused call is still an agent's call.
    if (r.at >= since && r.via !== VIA_SELF_TEST) agg.count7dAgent++;
    if (agg.lastUsedAt === null || r.at >= Date.parse(agg.lastUsedAt)) {
      agg.lastUsedAt = r.ts;
      agg.lastOk = r.ok;
      // The NEWEST line's `via`, which is what the tile's marker reads: the
      // question a marker answers is "is the reading above it mine or my
      // agent's", and the reading above it is the newest call.
      agg.lastVia = r.via;
    }
    // ── THE TWO SESSION READINGS SKIP SELF-TEST LINES ──────────────────────
    // A self-test is not a session start and saved nobody's handoff. Counting
    // it here would make "Last session start · 2 min" true of a button the
    // user pressed on this screen, on the one strip the memory layer exists
    // for — a false reading is worse than no reading (v3.15.0's rule, and
    // v3.60.0 built this strip precisely to answer the question honestly).
    if (r.via === VIA_SELF_TEST) continue;
    // A session STARTED when an agent bootstrapped its context. Either tool
    // does it — get_project_context is v3.59.0's one-call bootstrap and
    // get_working_state was the way before it, and a user on an older skill
    // still starts sessions with the latter.
    if (r.tool === 'get_project_context' || r.tool === 'get_working_state') {
      if (!lastBootstrapAt || r.at >= Date.parse(lastBootstrapAt)) lastBootstrapAt = r.ts;
    }
    if (r.tool === 'save_working_state' && r.small !== true) {
      if (!lastSaveAt || r.at >= Date.parse(lastSaveAt)) lastSaveAt = r.ts;
    }
  }

  return {
    present,
    path: file,
    logBytes,
    lastExercise: lastExerciseOf(toolLines),
    logStartedAt: lines.length ? lines[0].ts : null,
    lineCount: toolLines.length,
    sessionLineCount,
    malformedLines,
    byTool,
    sessions: { lastBootstrapAt, lastSaveAt },
  };
}

/**
 * The last "Test all N tools" run, read back from the log (v3.88.0), so the
 * tool map's outcome line survives a reload. One run is one bridge child, so
 * it is the self-test tool lines sharing the sid of the NEWEST self-test line.
 *
 *   {at, total, answered, refused, durationMs, failed: [tool], refusals: [{tool, note: null}]}
 *   or null when the log holds no self-test line with a sid.
 *
 * `at` is the run's first call; `durationMs` spans its first call to the end
 * of its last one (the calls, not the child's start-up). The log is
 * content-free, so a refusal's reason is not in it: `note` is null. Pure.
 */
export function lastExerciseOf(toolLines) {
  let newest = null;
  for (const r of toolLines || []) {
    if (r && r.via === VIA_SELF_TEST && r.sid && (!newest || r.at >= newest.at)) newest = r;
  }
  if (!newest) return null;
  const run = toolLines.filter((r) => r.via === VIA_SELF_TEST && r.sid === newest.sid);
  // The last line per tool decides it (a tool called twice in one run).
  const byTool = new Map();
  for (const r of run) { const p = byTool.get(r.tool); if (!p || r.at >= p.at) byTool.set(r.tool, r); }
  const last = [...byTool.values()];
  const first = Math.min(...run.map((r) => r.at));
  const end = Math.max(...run.map((r) => r.at + (Number.isFinite(r.ms) ? r.ms : 0)));
  return {
    at: new Date(first).toISOString(),
    total: last.length,
    answered: last.filter((r) => r.ok || r.refused).length,
    refused: last.filter((r) => r.refused).length,
    durationMs: Math.max(0, end - first),
    failed: last.filter((r) => !r.ok && !r.refused).map((r) => r.tool),
    refusals: last.filter((r) => r.refused).map((r) => ({ tool: r.tool, note: null })),
  };
}

/**
 * The parsed log, for a caller that wants the SESSIONS rather than the tiles.
 *
 * `GET /api/memory/:domain/:project/capture` is that caller. It is given the
 * records and `summariseSessions` rather than a finished figure, so the
 * reading stays a pure function of the file and can be driven over a
 * hand-built log with no filesystem at all.
 *
 * Shares `readUsage`'s cache and its file identity key, so the capture route
 * and the tool map never re-read the same bytes.
 */
export async function readUsageLines(opts = {}) {
  const file = getMcpUsageLogPath();
  const prev = `${file}.1`;
  const [stMain, stPrev] = await Promise.all([statOrNull(file), statOrNull(prev)]);
  const key = `${fileKeyPart(stPrev)}|${fileKeyPart(stMain)}`;
  if (!opts.noCache && _cache && _cache.key === key) {
    return {
      present: !!(stMain || stPrev), path: file,
      records: _cache.lines, malformedLines: _cache.malformed,
    };
  }
  const records = [];
  let malformed = 0;
  for (const f of [stPrev ? prev : null, stMain ? file : null]) {
    if (!f) continue;
    let text;
    try { text = await readFile(f, 'utf8'); } catch { continue; }
    const parsed = parseLines(text);
    records.push(...parsed.records);
    malformed += parsed.malformed;
  }
  _cache = { key, lines: records, malformed };
  return { present: !!(stMain || stPrev), path: file, records, malformedLines: malformed };
}

/**
 * THE HONESTY METER, as a pure function.
 *
 *   summariseSessions(records, {project, since, now}) →
 *     {
 *       sessions: [{sid, client, startedAt, endedAt, calls, read, saved, project}],
 *       totals:   {sessions, sessionsRead, sessionsSaved, sessionsReadNotSaved,
 *                  legacyLines, selfTestLines},
 *     }
 *
 * `records` is what `readUsageLines` returns (tool lines and session lines
 * mixed); a raw array of JSON objects works too, since every field is
 * re-checked here. Nothing is read from disk and nothing is written.
 *
 * ── THE DEFINITIONS, AND WHY EACH IS THE ONE IT IS ──────────────────────────
 *
 *   sessions — DISTINCT `sid`. One bridge process is one session (Decision H).
 *   read     — `get_project_context` or `get_working_state` answered `ok: true`
 *              at ANY POINT BEFORE that session's FIRST `save_working_state`.
 *              Not "as the first call": an agent that calls `list_projects`
 *              first and bootstraps second HAS bootstrapped, and requiring the
 *              literal first call would report a false negative on the
 *              continuity skill's own three-step ritual.
 *   saved    — `save_working_state` answered `ok: true`. `ok: true` is required
 *              deliberately in both: a REFUSED save is not a save, and the log
 *              already tells a refusal from a throw.
 *
 * ── WHAT IS EXCLUDED, AND WHAT THAT PROTECTS ────────────────────────────────
 *
 *   `via: 'self-test'` — tool AND session lines. The app's own "Test all N
 *   tools" button calls `get_project_context` and `save_working_state`; if
 *   those counted, pressing a button on the Settings screen would report a
 *   session that read and saved. That is the defect `via` was invented to
 *   prevent and it is prevented here too.
 *
 *   LINES WITH NO `sid` — every line written before v3.63.0. They are counted
 *   in `legacyLines` and never as a session, because the alternative is
 *   inventing sessions out of lines that cannot be grouped. A reader can say
 *   "this log predates the meter" from that number; it must never say
 *   "0 sessions saved" about calls it simply cannot group.
 *
 * ── THE THREE STATES A CALLER MUST BE ABLE TO TELL APART ────────────────────
 *
 *   no session ran         → totals.sessions === 0. Not a failure.
 *   ran and did not save   → sessionsReadNotSaved / sessions − sessionsSaved.
 *   ran and saved          → sessionsSaved / sessions.
 *
 * ── WHAT IT CANNOT SEE, stated rather than discovered ───────────────────────
 *
 *   A session's END is inferred as its LAST line; nothing writes an end
 *   marker, because the bridge process is usually killed. `client` is `null`
 *   — not `other` — when no session line exists for that sid, which happens
 *   when the session line has been rotated away or its append was in flight
 *   when the child exited. And a `curator context` read from the CLI opens no
 *   bridge, so it appends nothing here and is correctly not a session: if it
 *   ever did append, every hook-wired harness would read as "read" and the
 *   denominator would grow by sessions that never opened a bridge — the meter
 *   would be measuring its own instrument.
 *
 * `since` (ms / ISO / Date) keeps a session whose lines include ANY line at or
 * after the boundary, and then reads that session WHOLE. Counting only the
 * lines inside the window would report a session that bootstrapped eight days
 * ago and saved today as "did not read", which is false about the session.
 */
export function summariseSessions(records, opts = {}) {
  const list = Array.isArray(records) ? records : (records && records.records) || [];
  const wantProject = typeof opts.project === 'string' && opts.project ? opts.project : null;
  let since = opts.since;
  if (since instanceof Date) since = since.getTime();
  else if (typeof since === 'string') since = Date.parse(since);
  if (!Number.isFinite(since)) since = null;

  const bySid = new Map();
  const clients = new Map();
  const unattributedSessions = new Set();
  let legacyLines = 0;
  let selfTestLines = 0;

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const at = Number.isFinite(raw.at) ? raw.at : Date.parse(raw.ts);
    if (!Number.isFinite(at)) continue;
    const via = normaliseVia(raw.via);
    if (via === VIA_SELF_TEST) { selfTestLines++; continue; }
    const sid = typeof raw.sid === 'string' && SID_RE.test(raw.sid) ? raw.sid : null;

    if (raw.ev === SESSION_EV) {
      if (!sid) continue;
      // THE CLIENT CARRIER. It names no project, so it is never filtered by
      // one — it is joined to whichever sessions survive the filter below.
      //
      // FROM ANY LINE OF THE SID, not just the first (v3.64.0): a process now
      // writes its session line at STARTUP, before any client has identified
      // itself, and supplies the client on a second line once one has. First
      // -one-wins would therefore pin every session to `null` and lose the
      // harness label the whole measurement is about.
      const c = raw.client === undefined || raw.client === null
        ? null
        : normaliseStoredClient(raw.client);
      if (c !== null || !clients.has(sid)) clients.set(sid, c);

      // AND THE SESSION ITSELF (v3.64.0). A bridge that was opened and never
      // asked for a tool is a session that READ NOTHING AND SAVED NOTHING —
      // which is a measurement, and a different one from "no session ran".
      // Before this, such a session left only lines `bySid` never looked at,
      // and every reader reported zero sessions: `measure-harness` printed
      // `not-measured` over four real Claude Code sessions in arm B, which
      // reads as "nobody ran it". An absent measurement and a measured zero
      // are the two things this file exists to keep apart.
      //
      // It is seeded ONLY when no project filter is in force. A zero-call
      // session names no project and cannot be attributed to one; counting it
      // under every project would inflate each project's denominator with the
      // same session. Those are disclosed separately as `unattributedSessions`
      // so a per-project reader can still tell that sessions happened.
      if (wantProject) { unattributedSessions.add(sid); continue; }
      let z = bySid.get(sid);
      if (!z) {
        z = {
          sid, startedAt: at, endedAt: at, calls: 0,
          firstSaveAt: null, firstReadAt: null, saved: false,
          project: null, inWindow: false,
        };
        bySid.set(sid, z);
      }
      if (at < z.startedAt) z.startedAt = at;
      if (at > z.endedAt) z.endedAt = at;
      if (since === null || at >= since) z.inWindow = true;
      continue;
    }

    // COUNTED BEFORE THE PROJECT FILTER, on purpose: a legacy line carries no
    // project and never could, so filtering it out first would report
    // `legacyLines: 0` on a log that is entirely pre-v3.63.0 and leave a
    // caller unable to tell "no sessions" from "this log predates the meter".
    // The number is therefore about the LOG, not about one project, and the
    // ⓘ says so.
    if (!sid) { legacyLines++; continue; }
    const project = typeof raw.project === 'string' && PROJECT_SLUG_RE.test(raw.project) ? raw.project : null;
    if (wantProject && project !== wantProject) continue;

    let s = bySid.get(sid);
    if (!s) {
      s = {
        sid, startedAt: at, endedAt: at, calls: 0,
        firstSaveAt: null, firstReadAt: null, saved: false,
        project, inWindow: false,
      };
      bySid.set(sid, s);
    }
    s.calls++;
    if (at < s.startedAt) s.startedAt = at;
    if (at > s.endedAt) s.endedAt = at;
    if (since === null || at >= since) s.inWindow = true;
    // The latest project seen wins when a session touched more than one and
    // no filter was given; with a filter every surviving line carries it.
    if (project) s.project = project;
    const okCall = raw.ok === true;
    if (okCall && (raw.tool === 'get_project_context' || raw.tool === 'get_working_state')) {
      if (s.firstReadAt === null || at < s.firstReadAt) s.firstReadAt = at;
    }
    if (okCall && raw.tool === 'save_working_state' && raw.small !== true) {
      s.saved = true;
      if (s.firstSaveAt === null || at < s.firstSaveAt) s.firstSaveAt = at;
    }
  }

  const sessions = [];
  for (const s of bySid.values()) {
    if (!s.inWindow) continue;
    sessions.push({
      sid: s.sid,
      // null, NOT 'other': "no session line for this id" is a different fact
      // from "a name we did not recognise", and the two must stay different.
      client: clients.has(s.sid) ? clients.get(s.sid) : null,
      startedAt: new Date(s.startedAt).toISOString(),
      endedAt: new Date(s.endedAt).toISOString(),
      calls: s.calls,
      read: s.firstReadAt !== null && (s.firstSaveAt === null || s.firstReadAt < s.firstSaveAt),
      saved: s.saved,
      project: s.project,
    });
  }
  // Newest first — the view lists "the last N sessions".
  sessions.sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));

  const sessionsRead = sessions.filter((s) => s.read).length;
  const sessionsSaved = sessions.filter((s) => s.saved).length;
  return {
    sessions,
    totals: {
      sessions: sessions.length,
      sessionsRead,
      sessionsSaved,
      sessionsReadNotSaved: sessions.filter((s) => s.read && !s.saved).length,
      legacyLines,
      selfTestLines,
    },
    // A SIBLING OF `totals`, DELIBERATELY, and the reason is a pinned key set
    // rather than taste: `GET /api/memory/:domain/:project/capture` forwards
    // `totals` WHOLESALE and `scripts/test-memory-capture-route.js` asserts
    // its key set EXACTLY. A new member there is a new field in a shipped
    // envelope nobody asked for, in another package's file, in the same
    // commit. Beside it, it is available to any caller that wants it and
    // invisible to one that does not.
    //
    // WHAT IT COUNTS: sessions that exist — a bridge opened — but name no
    // project, so a PROJECT-filtered reading cannot claim them. Counting them
    // under every project would inflate each project's denominator with the
    // same session; reporting nothing would tell a per-project reader that
    // nothing ran. Always 0 when no filter was given, because then they are
    // counted as sessions proper.
    unattributedSessions: unattributedSessions.size,
  };
}

/**
 * The parsed lines of EVERY usage log this machine may be writing
 * (v3.66.0) — `candidateUsageLogPaths()`'s list, each file's `.1` generation
 * first, parsed by the same `parseLines` every other reader here uses.
 *
 *   readUsageLinesUnion() → {present, files, records, malformedLines}
 *
 * `files` is how many of the candidate paths (a generation pair counts once)
 * actually had a file on disk — a COUNT, never a path: the capture route's
 * envelope deliberately carries no on-disk path (see its docblock), and the
 * menubar summary is the same kind of surface.
 *
 * WHY A READER OF ITS OWN rather than a flag on `readUsageLines`: that one's
 * cache is keyed on ONE file pair and shared with `readUsage` (the tool map),
 * whose `path` field names exactly one file. A union read through the same
 * cache would let a tool-map poll and a union read evict each other on every
 * call, and a union answer under a single-file key would be a stale answer
 * the moment the second file grew. Its own key, over every file it read.
 *
 * In a bundle install and in every isolated suite the list has ONE entry, so
 * this answers exactly what `readUsageLines` answers — the union only differs
 * on a machine that runs both a checkout and the installed `.app`, which is
 * where the single-file reading was measured to be wrong (v3.64.0).
 *
 * `deps.paths` is a TEST-ONLY seam naming the candidate list directly.
 */
let _unionCache = null;   // { key, records, malformed, files }
export async function readUsageLinesUnion(opts = {}, deps = {}) {
  let bases;
  try {
    bases = Array.isArray(deps.paths) && deps.paths.length ? deps.paths : candidateUsageLogPaths();
  } catch { bases = [getMcpUsageLogPath()]; }
  const pairs = [];
  for (const base of bases) {
    const [stPrev, stMain] = await Promise.all([statOrNull(`${base}.1`), statOrNull(base)]);
    pairs.push({ base, stPrev, stMain });
  }
  const key = pairs.map((p) => `${p.base}=${fileKeyPart(p.stPrev)}|${fileKeyPart(p.stMain)}`).join('\n');
  const files = pairs.filter((p) => p.stPrev || p.stMain).length;
  if (!opts.noCache && _unionCache && _unionCache.key === key) {
    return { present: files > 0, files, records: _unionCache.records, malformedLines: _unionCache.malformed };
  }
  const records = [];
  let malformed = 0;
  for (const p of pairs) {
    for (const f of [p.stPrev ? `${p.base}.1` : null, p.stMain ? p.base : null]) {
      if (!f) continue;
      let text;
      try { text = await readFile(f, 'utf8'); } catch { continue; }
      const parsed = parseLines(text);
      records.push(...parsed.records);
      malformed += parsed.malformed;
    }
  }
  _unionCache = { key, records, malformed };
  return { present: files > 0, files, records, malformedLines: malformed };
}

/**
 * The honesty meter, ONE ROW PER PROJECT (v3.66.0).
 *
 *   summariseSessionsByProject(records, {since}) →
 *     {
 *       projects: [{project, domains, sessions, sessionsRead, sessionsSaved,
 *                   lastSessionAt}],
 *       totals:   {sessions, sessionsSaved, projects, legacyLines,
 *                  selfTestLines},
 *     }
 *
 * ── ONE DEFINITION, NOT A SECOND ONE ────────────────────────────────────────
 *
 * Every row is `summariseSessions(records, {project, since})` — the SAME call
 * `GET /api/memory/:domain/:project/capture` makes for that project — run once
 * per distinct project name found on a tool line. So a row here and the
 * Context view's capture meter for the same project can never disagree about
 * what "read" or "saved" means, about self-test exclusion, about legacy lines,
 * or about a session that bootstrapped before the window and saved inside it.
 * The per-project work is bucketed first so the whole pass stays O(lines).
 *
 * ── KEYED BY PROJECT NAME, EXACTLY AS THE CAPTURE ROUTE FILTERS ─────────────
 *
 * The capture route filters on `project` alone, so this does too. `domains`
 * lists every non-null domain a line for that project named (sorted), so a
 * caller joining rows to the store can see when one name was used in two
 * domains and say so rather than attribute both to one — a limit of the
 * capture meter's own filter, inherited knowingly rather than split here into
 * a second reading that would disagree with it.
 *
 * ── ABSENT IS NOT ZERO ──────────────────────────────────────────────────────
 *
 * A project with no line in the window has NO ROW. A caller that knows the
 * log exists (`readUsageLinesUnion().present`) may read a missing row as a
 * measured 0; a caller with no log must read it as unknown. This function
 * cannot tell those apart from records alone, so it does not pretend to.
 *
 * `totals.sessions` / `totals.sessionsSaved` count DISTINCT sids across rows:
 * a session that touched two projects appears on both rows and once here.
 * Rows are ordered by sessionsSaved, then sessions, descending, then name.
 * `since` defaults to none (every line), exactly like `summariseSessions`.
 */
export function summariseSessionsByProject(records, opts = {}) {
  const list = Array.isArray(records) ? records : (records && records.records) || [];
  const byName = new Map();          // project → records for that project
  const domainsByName = new Map();   // project → Set(domain)
  let legacyLines = 0;
  let selfTestLines = 0;
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const at = Number.isFinite(raw.at) ? raw.at : Date.parse(raw.ts);
    if (!Number.isFinite(at)) continue;
    if (normaliseVia(raw.via) === VIA_SELF_TEST) { selfTestLines++; continue; }
    if (raw.ev === SESSION_EV) continue;           // carries no project
    const sid = typeof raw.sid === 'string' && SID_RE.test(raw.sid) ? raw.sid : null;
    if (!sid) { legacyLines++; continue; }
    const project = typeof raw.project === 'string' && PROJECT_SLUG_RE.test(raw.project) ? raw.project : null;
    if (!project) continue;
    let bucket = byName.get(project);
    if (!bucket) { bucket = []; byName.set(project, bucket); domainsByName.set(project, new Set()); }
    bucket.push(raw);
    const domain = typeof raw.domain === 'string' && DOMAIN_SLUG_RE.test(raw.domain) ? raw.domain : null;
    if (domain) domainsByName.get(project).add(domain);
  }

  const projects = [];
  const allSids = new Set();
  const savedSids = new Set();
  for (const [project, bucket] of byName) {
    const one = summariseSessions(bucket, { project, since: opts.since });
    if (one.totals.sessions === 0) continue;       // nothing in the window
    for (const s of one.sessions) {
      allSids.add(s.sid);
      if (s.saved) savedSids.add(s.sid);
    }
    projects.push({
      project,
      domains: [...domainsByName.get(project)].sort(),
      sessions: one.totals.sessions,
      sessionsRead: one.totals.sessionsRead,
      sessionsSaved: one.totals.sessionsSaved,
      // Sessions arrive newest first, so [0] is the newest.
      lastSessionAt: one.sessions.length ? one.sessions[0].endedAt : null,
    });
  }
  projects.sort((a, b) => (b.sessionsSaved - a.sessionsSaved)
    || (b.sessions - a.sessions)
    || (a.project < b.project ? -1 : a.project > b.project ? 1 : 0));
  return {
    projects,
    totals: {
      sessions: allSids.size,
      sessionsSaved: savedSids.size,
      projects: projects.length,
      legacyLines,
      selfTestLines,
    },
  };
}

/** TEST-ONLY: drop the parsed-line cache. */
export function __clearUsageCache() {
  _cache = null;
  _unionCache = null;
}

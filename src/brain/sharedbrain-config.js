// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Shared Brain — Connection Config
 *
 * Stores user-configured Shared Brain connections in
 * `.sharedbrain-config.json` in the user-data dir (see src/brain/paths.js;
 * the project root for a repo install). Gitignored — contains
 * tokens. Mirrors the storage pattern used by .sync-config.json.
 *
 * Schema (one file per install, contains an array of connections):
 *
 * {
 *   "connections": [
 *     {
 *       "id": "<uuid>",
 *       "label": "Cohort Brain",
 *       "storage_type": "local" | "github" | "cloudflare-r2",
 *
 *       // LocalFolder fields (storage_type === 'local')
 *       "local_storage_path": "/absolute/path/to/storage/folder",
 *
 *       // GitHub fields (storage_type === 'github') — Phase 3
 *       "github_repo_owner": "...",
 *       "github_repo_name":  "...",
 *       "github_pat":        "...",        // NEVER displayed past first 8 chars
 *       "github_branch":     "main",
 *
 *       // Cloudflare R2 fields (storage_type === 'cloudflare-r2') — Phase 3.1
 *       "endpoint":     "https://brain.example.com",
 *       "fellow_token": "...",             // NEVER displayed past first 8 chars
 *       "admin_token":  null,              // optional — for revoke / synthesis ops
 *
 *       // Common fields (every storage_type)
 *       "fellow_id":              "<uuid>",
 *       "fellow_display_name":    "Dr. Tali Režun",
 *       "shared_domain":          "work-ai",      // domain slug in REMOTE storage
 *       "shared_brain_slug":      "cohort",       // used for local: shared-cohort
 *       "local_domains":          ["work-ai"],     // local domain slugs that contribute
 *       "attribute_by_name":      false,           // GDPR — Decision 6a; default UUID
 *       "last_push_at":           null,
 *       "last_pull_at":           null,
 *       "pending_retry":          {},              // path → attempt count (Decision 3)
 *       "permanent_skip":         [],              // paths that failed 3+ times
 *       "enabled":                true
 *     }
 *   ]
 * }
 *
 * Token-masking discipline:
 *   - getSharedBrains()           — masks tokens for UI listings
 *   - getSharedBrainWithToken(id) — returns full tokens for internal push/pull
 *   - Never log tokens. Never include them in SSE event payloads or error
 *     messages. Spec Part 10 invariants 2 and 8.
 */

import { randomUUID } from 'crypto';
import path from 'path';
import { writeFileAtomicSync } from './atomic-write.js';
import { getSharedBrainConfigFile } from './paths.js';
import { inspectSettingsFile, assertSettingsFileWritable, setAsideSettingsFile } from './config.js';

// v3.1.0+: resolves through paths.js so this token-bearing file can live
// outside a read-only .app bundle. Byte-identical in a repo install.
//
// Resolved PER CALL, not snapshotted at module load — a snapshot would defeat
// paths.js's test seams for anything imported before they're set, and this file
// holds Shared Brain PATs plus admin/fellow tokens.
const configFile = () => getSharedBrainConfigFile();

// Fields that are credentials — masked in UI listings, never logged.
const TOKEN_FIELDS = ['github_pat', 'fellow_token', 'admin_token'];

// Visible prefix length when masking. Matches the spec's
// "first 8 chars + mask" rule (Part 9.1 token display rule).
const MASK_VISIBLE_PREFIX = 8;

// ── File I/O ────────────────────────────────────────────────────────────────

// v4.1.2 (audit B2): the damaged-file rule in config.js applies here too.
// Before, a file that did not parse — or parsed without a `connections` array —
// read as "no connections", and the next save, remove or patch wrote that
// over it: every OTHER connection's PAT and its shown-once admin token gone,
// no copy. Now reads still answer "no connections" (they must never throw),
// a copy of the damaged bytes is kept beside it, and every write is refused.
//
// The shape: a plain object whose `connections` is an array of plain objects.
// An empty object `{}` is the one exception — it holds nothing to lose and
// reads as no connections, as before. Anything else without that array (a
// future version's layout, a hand-edit that renamed the key) is DAMAGED,
// because writing `{connections:[…]}` over it would drop what it holds.
const SHARED_BRAIN_WHAT = 'Your Shared Brain connections file';

function validSharedBrainShape(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  if (!Object.prototype.hasOwnProperty.call(v, 'connections')) return Object.keys(v).length === 0;
  return Array.isArray(v.connections)
    && v.connections.every((c) => !!c && typeof c === 'object' && !Array.isArray(c));
}

function readRaw() {
  const r = inspectSettingsFile(configFile(), { validShape: validSharedBrainShape });
  if (r.state !== 'ok') return { connections: [] };
  return Array.isArray(r.value.connections) ? r.value : { ...r.value, connections: [] };
}

// v3.0.1-beta.20: atomic + 0600 — this file holds Shared Brain credentials
// (github_pat, fellow_token, admin_token), so it must not be world-readable,
// and a kill mid-write must not corrupt every connection's tokens.
// v4.1.2: refuses while the file on disk is damaged (config.js's rule).
function writeRaw(data) {
  assertSettingsFileWritable(configFile(), { validShape: validSharedBrainShape, what: SHARED_BRAIN_WHAT });
  writeFileAtomicSync(configFile(), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
}

/**
 * Whether .sharedbrain-config.json is usable. Never throws; basenames only.
 *   { file, state: 'missing'|'ok'|'damaged', reason?, backup? }
 */
export function getSharedBrainConfigFileStatus({ keepCopy = true } = {}) {
  const r = inspectSettingsFile(configFile(), { validShape: validSharedBrainShape, keepCopy });
  const out = { file: path.basename(configFile()), state: r.state };
  if (r.state === 'damaged') { out.reason = r.reason; out.backup = r.backup; }
  return out;
}

/** Set a damaged .sharedbrain-config.json aside (config.js setAsideSettingsFile). */
export function setAsideDamagedSharedBrainConfig() {
  return setAsideSettingsFile(configFile(), { validShape: validSharedBrainShape });
}

// ── Masking ─────────────────────────────────────────────────────────────────

/** Returns a copy of `conn` with token fields masked for UI display. */
function maskTokens(conn) {
  const out = { ...conn };
  for (const field of TOKEN_FIELDS) {
    if (typeof out[field] === 'string' && out[field].length > 0) {
      const visible = out[field].slice(0, MASK_VISIBLE_PREFIX);
      out[field] = `${visible}…`; // ellipsis instead of "..." so it's unambiguous
    }
  }
  return out;
}

// ── Validation ──────────────────────────────────────────────────────────────

function isUuid(s) {
  return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

function validateConnection(conn) {
  if (!conn || typeof conn !== 'object') {
    throw new Error('SharedBrain connection: must be an object');
  }
  if (!isUuid(conn.id)) {
    throw new Error('SharedBrain connection: id must be a UUID');
  }
  if (typeof conn.label !== 'string' || !conn.label.trim()) {
    throw new Error('SharedBrain connection: label is required');
  }
  // Single-line only — the label is interpolated into log.md lines and the
  // mirror CLAUDE.md heading; a newline would forge log entries (v3.0.2).
  if (/[\r\n]/.test(conn.label)) {
    throw new Error('SharedBrain connection: label must be a single line');
  }
  if (!['local', 'github', 'cloudflare-r2'].includes(conn.storage_type)) {
    throw new Error(`SharedBrain connection: storage_type must be one of local|github|cloudflare-r2 (got ${conn.storage_type})`);
  }
  if (conn.storage_type === 'local') {
    if (typeof conn.local_storage_path !== 'string' || !path.isAbsolute(conn.local_storage_path)) {
      throw new Error('SharedBrain connection: local_storage_path must be an absolute path');
    }
  }
  // Defense-in-depth XSS guard: when github storage, the owner/name fields
  // flow into rendered URLs in the connection card. Validate them with the
  // same regex GitHub uses for usernames + repo names.
  if (conn.storage_type === 'github') {
    if (typeof conn.github_repo_owner !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(conn.github_repo_owner)) {
      throw new Error('SharedBrain connection: github_repo_owner must be a valid GitHub login (alphanumeric + hyphen, ≤39 chars)');
    }
    if (typeof conn.github_repo_name !== 'string' ||
        !/^[A-Za-z0-9._-]{1,100}$/.test(conn.github_repo_name) ||
        conn.github_repo_name === '.' || conn.github_repo_name === '..') {
      throw new Error('SharedBrain connection: github_repo_name must be a valid GitHub repo name');
    }
    if (conn.github_branch !== undefined && conn.github_branch !== '' &&
        (typeof conn.github_branch !== 'string' ||
         !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(conn.github_branch) ||
         conn.github_branch.includes('..'))) {
      throw new Error('SharedBrain connection: github_branch must be a valid git ref name (no .. segments)');
    }
    if (typeof conn.github_pat !== 'string' || conn.github_pat.length < 20 || conn.github_pat.length > 400) {
      throw new Error('SharedBrain connection: github_pat is required (20-400 chars)');
    }
    // Defense against the round-trip-of-masked-token bug: if someone POSTs
    // a connection whose PAT looks like the masked-display form (ends in
    // the Unicode ellipsis we use for masking), refuse — the caller almost
    // certainly read it from a masked listing and would clobber the real PAT.
    if (/…$/.test(conn.github_pat)) {
      throw new Error('SharedBrain connection: github_pat appears to be a masked display value (ends in …). Pass the full PAT or omit the field to keep the existing one.');
    }
  }
  if (!isUuid(conn.fellow_id)) {
    throw new Error('SharedBrain connection: fellow_id must be a UUID');
  }
  if (typeof conn.fellow_display_name !== 'string') {
    throw new Error('SharedBrain connection: fellow_display_name must be a string');
  }
  if (typeof conn.shared_domain !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(conn.shared_domain)) {
    throw new Error('SharedBrain connection: shared_domain must be a slug-shaped string');
  }
  if (typeof conn.shared_brain_slug !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(conn.shared_brain_slug)) {
    throw new Error('SharedBrain connection: shared_brain_slug must be a slug-shaped string');
  }
  if (!Array.isArray(conn.local_domains) || !conn.local_domains.every(d => typeof d === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(d))) {
    throw new Error('SharedBrain connection: local_domains must be an array of slug-shaped strings');
  }
  // v3.0.4 (H10): read-only membership flag — set by the wizard when the
  // PAT verdict is valid-but-no-write-access. Boolean only; the push and
  // synthesize routes refuse read-only connections.
  if (conn.read_only !== undefined && typeof conn.read_only !== 'boolean') {
    throw new Error('SharedBrain connection: read_only must be a boolean');
  }
  // v3.6.2: attribute_by_name decides whether the contributor's real display
  // name is written to SHARED storage (contributorNameForStorage in
  // sharedbrain.js). It went unvalidated from v3.0.0 to v3.6.2 while having no
  // readers at all, so a hand-edited config can hold `null`, `0`, or the STRING
  // "false". This makes a malformed value loud at the save boundary. It is
  // defence in depth ONLY — the runtime gate is strict `=== true` and already
  // suppresses every one of those values; do not weaken the gate on the
  // strength of this check.
  if (conn.attribute_by_name !== undefined && typeof conn.attribute_by_name !== 'boolean') {
    throw new Error('SharedBrain connection: attribute_by_name must be a boolean');
  }
  // v3.0.5 (Phase 4.1): admin_token gates the revoke endpoint. Optional
  // (only the cohort admin's connection has one); null is the explicit
  // "no admin token" value from older schema examples.
  if (conn.admin_token !== undefined && conn.admin_token !== null) {
    if (typeof conn.admin_token !== 'string' ||
        conn.admin_token.length < 16 || conn.admin_token.length > 200 ||
        /[\r\n]/.test(conn.admin_token)) {
      throw new Error('SharedBrain connection: admin_token must be a single-line string (16-200 chars) or null');
    }
    // Same masked-round-trip defense as github_pat: a value ending in the
    // masking ellipsis almost certainly came from a masked listing and
    // would clobber the real token.
    if (/…$/.test(conn.admin_token)) {
      throw new Error('SharedBrain connection: admin_token appears to be a masked display value (ends in …). Pass the full token or omit the field.');
    }
  }
  // v3.0.5 (Phase 4.4): data_handling_terms persisted on the connection so
  // the invite token can be re-displayed from the card with the right
  // consent mode. Optional for back-compat (older connections default to
  // contributor_retains at re-display time, with a UI caution).
  if (conn.data_handling_terms !== undefined &&
      !['contributor_retains', 'organisational'].includes(conn.data_handling_terms)) {
    throw new Error('SharedBrain connection: data_handling_terms must be contributor_retains or organisational');
  }
  // The shared-* namespace is reserved for read-only mirror domains. A mirror
  // as a contributing domain creates a feedback loop (pulled content gets
  // re-contributed, conflict markers re-ingested as facts). The wizard UI
  // already filters mirrors; this closes the hand-edited/API path
  // (v3.0.2).
  const mirror = conn.local_domains.find(d => d.toLowerCase().startsWith('shared-'));
  if (mirror) {
    throw new Error(`SharedBrain connection: "${mirror}" is a read-only copy of a Shared Brain and cannot be a contributing domain`);
  }
}

/**
 * The identity of the BRAIN a connection points at — storage location plus the
 * remote domain inside it. NOT the connection's own id, and deliberately not
 * the fellow_id: two connections with different fellow_ids can name the same
 * brain, and that is precisely the state this identity exists to refuse.
 *
 * Returns null when the record does not carry enough to name a brain (an
 * unknown storage_type, a missing field) — the caller treats null as "cannot
 * compare", never as "matches everything".
 *
 * Case-folded because GitHub owners and repo names are case-insensitive:
 * `Owner/Repo` and `owner/repo` are one repository, and comparing them raw
 * would let the same brain be joined twice by changing one letter's case.
 * The BRANCH is deliberately excluded — two branches of one repo are still one
 * collective for every purpose the storage layer has (contributions land under
 * `contributions/<fellow_id>/` either way), and treating them as different
 * brains would reopen the split this guard closes.
 */
export function connectionIdentity(conn) {
  if (!conn || typeof conn !== 'object') return null;
  const domain = typeof conn.shared_domain === 'string' ? conn.shared_domain.toLowerCase() : '';
  if (!domain) return null;
  if (conn.storage_type === 'github') {
    const owner = typeof conn.github_repo_owner === 'string' ? conn.github_repo_owner.toLowerCase() : '';
    const name  = typeof conn.github_repo_name  === 'string' ? conn.github_repo_name.toLowerCase()  : '';
    if (!owner || !name) return null;
    return `github:${owner}/${name}:${domain}`;
  }
  if (conn.storage_type === 'local') {
    if (typeof conn.local_storage_path !== 'string' || !conn.local_storage_path) return null;
    // path.resolve, not toLowerCase: macOS is usually case-insensitive but a
    // case-SENSITIVE volume is a supported configuration, and folding here
    // would refuse two genuinely different folders.
    return `local:${path.resolve(conn.local_storage_path)}:${domain}`;
  }
  if (conn.storage_type === 'cloudflare-r2') {
    if (typeof conn.endpoint !== 'string' || !conn.endpoint) return null;
    return `cloudflare-r2:${conn.endpoint.toLowerCase().replace(/\/+$/, '')}:${domain}`;
  }
  return null;
}

/**
 * THE ONE ANSWER TO "MAY THIS CONNECTION JOIN THE ONES ALREADY HERE?" (v3.65.3)
 *
 * Two refusals, in this order, and nothing else:
 *
 *  · `identity` — the SAME brain again (connectionIdentity equal). The
 *    v3.43.0 refusal, unchanged in substance: a second membership mints a
 *    second fellow_id, and an erasure of one then removes half a person.
 *
 *  · `mirror` — a DIFFERENT brain whose local mirror would be the SAME domain
 *    (`shared-<shared_brain_slug>`, compared case-folded because the domains
 *    folder usually sits on a case-insensitive volume). The mirror name is
 *    derived from the brain's NAME, so two unrelated cohorts that both call
 *    themselves "Reading Group" would pull into one folder: each Pull prunes
 *    every page the other collective did not send, and the domain carries one
 *    cohort's pages under the other's label. Nothing personal is lost — a
 *    mirror is re-pullable — but the reading is false and the thrash is
 *    endless, so it is refused rather than reconciled.
 *
 * `existing` is the stored list; the candidate's own id (when it has one) is
 * skipped, so a RE-SAVE of a connection never clashes with itself.
 *
 * `opts.skipMirrorFor` — the stored record of the connection being re-saved,
 * or null. A mirror clash is refused only when the candidate is NEW or its
 * slug CHANGED: an install that already holds two connections sharing a slug
 * (written before this refusal existed) must still be able to rotate a token
 * or update a credential on either, and refusing that would strand them.
 *
 * Pure: reads no file, writes none. saveSharedBrain() and the wizard's early
 * check (POST /api/sharedbrain/check-clash) both call it, so the step that
 * refuses early and the write that refuses late cannot disagree.
 *
 * @returns {null | {kind: 'identity'|'mirror', clash: object, message: string}}
 */
export function connectionClash(candidate, existing, opts) {
  if (!candidate || typeof candidate !== 'object') return null;
  const list = Array.isArray(existing) ? existing : [];
  const others = list.filter((c) => c && typeof c === 'object' && (!candidate.id || c.id !== candidate.id));

  const identity = connectionIdentity(candidate);
  if (identity) {
    const clash = others.find((c) => connectionIdentity(c) === identity);
    if (clash) {
      return {
        kind: 'identity',
        clash,
        message:
          `SharedBrain connection: this computer is already connected to that shared brain ` +
          `(“${clash.label}”). Joining it twice would give you two member identities, ` +
          `so half your contributions would survive an erasure request. Use the existing ` +
          `connection, or remove it first if you need to re-join with new credentials.`,
      };
    }
  }

  const slug = typeof candidate.shared_brain_slug === 'string' ? candidate.shared_brain_slug.toLowerCase() : '';
  if (slug) {
    const prior = opts && opts.skipMirrorFor;
    const unchanged = !!(prior && typeof prior.shared_brain_slug === 'string'
      && prior.shared_brain_slug.toLowerCase() === slug);
    if (!unchanged) {
      const clash = others.find((c) => typeof c.shared_brain_slug === 'string'
        && c.shared_brain_slug.toLowerCase() === slug);
      if (clash) {
        return {
          kind: 'mirror',
          clash,
          message:
            `SharedBrain connection: another Shared Brain on this computer, “${clash.label}”, already ` +
            `uses the local domain shared-${clash.shared_brain_slug}. Two brains can't share one ` +
            `read-only copy — ask this brain's admin to rename it, or leave “${clash.label}” first.`,
        };
      }
    }
  }
  return null;
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * List all configured Shared Brain connections, with tokens masked.
 * Safe to return to the UI / log.
 */
export function getSharedBrains() {
  const raw = readRaw();
  return raw.connections.map(maskTokens);
}

/**
 * Get a single connection by id, with FULL tokens. Internal use only —
 * push/pull/synthesis operations call this. NEVER return the result to
 * the UI directly.
 */
export function getSharedBrainWithToken(id) {
  if (!isUuid(id)) return null;
  const raw = readRaw();
  return raw.connections.find(c => c.id === id) || null;
}

/**
 * Save a connection (insert or update by id). Returns the masked version.
 * Caller is responsible for ensuring tokens / fellow_id / id are set
 * BEFORE calling save — this is not a partial-update helper.
 */
export function saveSharedBrain(conn) {
  validateConnection(conn);
  const raw = readRaw();

  // ── One brain, one membership (v3.43.0) ────────────────────────────────
  //
  // Joining the same (repo, shared_domain) twice mints a SECOND fellow_id for
  // the same person. Everything downstream keys on fellow_id: contributions
  // land under `contributions/<fellow_id>/`, the member directory lists two
  // people where there is one, provenance attributes the same person under two
  // short ids — and, worst, a GDPR revoke of one fellow_id erases HALF of that
  // person's contributions while reporting a complete Article 17 erasure. That
  // is a compliance claim the app cannot honour, so the duplicate is refused at
  // the write boundary rather than reconciled afterwards.
  //
  // Scoped to a DIFFERENT connection id: re-saving the same connection (the
  // wizard's own last step, every credential update, every rotate) must keep
  // working, and that is asserted alongside the refusal.
  //
  // v3.65.3: the refusal moved into connectionClash() (same sentence, same
  // scope), which also refuses a DIFFERENT brain that would share this one's
  // local mirror domain — see its own comment. One function, so the wizard's
  // early check and this write cannot disagree.
  const idx = raw.connections.findIndex(c => c.id === conn.id);
  const refusal = connectionClash(conn, raw.connections, { skipMirrorFor: idx === -1 ? null : raw.connections[idx] });
  if (refusal) throw new Error(refusal.message);

  // v4.19.0: whose token it is holds for that token only.
  if (idx !== -1 && conn.github_user && conn.github_pat !== raw.connections[idx].github_pat) {
    conn = { ...conn };
    delete conn.github_user;
  }
  if (idx === -1) {
    raw.connections.push(conn);
  } else {
    raw.connections[idx] = conn;
  }
  writeRaw(raw);
  return maskTokens(conn);
}

/**
 * v4.19.0 (Team projects): the connection whose token opens `repo` ("owner/name",
 * case ignored), with its FULL token, or null. Internal use only, like
 * getSharedBrainWithToken. Two brains can live in one repository: the one that
 * can write is taken first, then the order of the file.
 */
export function getGithubConnectionForRepo(repo) {
  const want = typeof repo === 'string' ? repo.toLowerCase() : '';
  const all = readRaw().connections.filter((c) => c && c.storage_type === 'github' && c.enabled !== false
    && typeof c.github_pat === 'string' && `${c.github_repo_owner}/${c.github_repo_name}`.toLowerCase() === want);
  return all.find((c) => c.read_only !== true) || all[0] || null;
}

/**
 * v4.19.0: keep whose token a connection has ({ id, login }, GitHub's answer to
 * GET /user) beside it, so GitHub is asked once per token. Written only while the
 * connection still has the token that was asked about. Returns true when kept.
 */
export function keepGithubUser(id, pat, user) {
  if (!isUuid(id) || !user || !Number.isSafeInteger(user.id) || user.id < 1 || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(String(user.login))) return false;
  const raw = readRaw();
  const cur = raw.connections.find((c) => c && c.id === id);
  if (!cur || cur.github_pat !== pat) return false;
  if (cur.github_user && cur.github_user.id === user.id && cur.github_user.login === user.login) return true;
  cur.github_user = { id: user.id, login: user.login };
  writeRaw(raw);
  return true;
}

/**
 * Replace token (v3.99.2): put a new GitHub token on ONE existing GitHub
 * connection and change nothing else — not its id, fellow_id, admin token,
 * read_only flag, domains, queues, or any other connection in the file.
 *
 * The caller (sharedbrain-token.js) has already checked the token with GitHub.
 * This is the write alone, and it refuses rather than guesses:
 *   · the file is re-read now, so a push that patched its queues during the
 *     check is kept; a connection that is gone, is not GitHub-backed, or now
 *     names a different brain (`expectedIdentity`) is refused;
 *   · an unreadable file reads as no connections, so it is refused, never
 *     overwritten;
 *   · the token's own floor is validateConnection's (20-400 chars, not the
 *     masked display form).
 * The record is rebuilt with the same key order, so the file is byte-identical
 * apart from the token. Written atomically and 0600 by writeRaw. Throws a
 * plain Error that never contains the token. Returns nothing.
 */
export function replaceSharedBrainPat(id, pat, expectedIdentity) {
  if (!isUuid(id)) throw new Error('SharedBrain connection: id must be a UUID');
  if (typeof pat !== 'string' || pat.length < 20 || pat.length > 400 || /…$/.test(pat) || /\s/.test(pat)) {
    throw new Error('SharedBrain connection: the new github_pat is not a token (20-400 characters, no spaces)');
  }
  const raw = readRaw();
  const idx = raw.connections.findIndex(c => c && c.id === id);
  if (idx === -1) throw new Error('SharedBrain connection: not found (it may have been removed while the token was checked)');
  const cur = raw.connections[idx];
  if (cur.storage_type !== 'github') throw new Error('SharedBrain connection: not stored on GitHub, so it has no token to replace');
  if (expectedIdentity !== undefined && connectionIdentity(cur) !== expectedIdentity) {
    throw new Error('SharedBrain connection: it changed while the token was checked');
  }
  raw.connections[idx] = { ...cur, github_pat: pat };
  // v4.19.0: whose token it is was a fact about the OLD token.
  delete raw.connections[idx].github_user;
  writeRaw(raw);
}

/** Remove a connection by id. Returns true if removed, false if not found. */
export function removeSharedBrain(id) {
  if (!isUuid(id)) return false;
  const raw = readRaw();
  const before = raw.connections.length;
  raw.connections = raw.connections.filter(c => c.id !== id);
  if (raw.connections.length === before) return false;
  writeRaw(raw);
  return true;
}

/**
 * Patch a subset of a connection's fields. Helpful for state updates
 * (last_push_at, pending_retry, etc) where the caller doesn't want to
 * re-supply the whole record. Token fields cannot be patched via this
 * function — use saveSharedBrain() for credential changes.
 */
export function patchSharedBrain(id, patch) {
  if (!isUuid(id)) return null;
  if (!patch || typeof patch !== 'object') return null;
  const raw = readRaw();
  const idx = raw.connections.findIndex(c => c.id === id);
  if (idx === -1) return null;

  // Reject token-field updates here — those go through saveSharedBrain
  // with full validation. This keeps a single, audited write path for credentials.
  for (const field of TOKEN_FIELDS) {
    if (field in patch) {
      throw new Error(`patchSharedBrain: cannot update credential field "${field}" via patch — use saveSharedBrain`);
    }
  }

  raw.connections[idx] = { ...raw.connections[idx], ...patch };
  writeRaw(raw);
  return maskTokens(raw.connections[idx]);
}

/** Generate a UUID. Wraps Node.js built-in crypto.randomUUID for convenience. */
export function newUuid() {
  return randomUUID();
}

// Test surface — internal validation helpers exposed for the battle-test script.
export const __testing = { isUuid, maskTokens, validateConnection, TOKEN_FIELDS, connectionIdentity, connectionClash };

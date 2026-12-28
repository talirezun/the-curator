// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Shared Brain — HTTP routes (Phase 4A, v3.0.0-beta+)
 *
 * Mounted at /api/sharedbrain in src/server.js. All endpoints honour
 * the `sharedBrainEnabled` feature flag via the `gate()` middleware —
 * when the flag is false (the v2.8.0 default for existing users), every
 * route returns 404 with a clear message. UI hides the section in
 * parallel based on `GET /api/sharedbrain/feature-flag`.
 *
 * Endpoint inventory:
 *
 *   GET    /feature-flag           Is Shared Brain enabled on this install?
 *   POST   /enable-flag            Flip the flag to true (opt-in for beta)
 *
 *   GET    /list                   List all connections (tokens masked)
 *   POST   /save                   Insert / update a connection
 *   DELETE /:id                    Remove connection from this machine
 *
 *   POST   /:id/push               Push contributions (SSE stream)
 *   POST   /:id/pull               Pull collective updates (SSE stream)
 *   POST   /:id/synthesize         Run synthesis locally (SSE stream)
 *   POST   /:id/revoke             Admin-only revoke (Decision 6b)
 *
 *   POST   /parse-invite           Decode an invite token to its metadata
 *   POST   /generate-invite        Encode metadata into an invite token
 *   POST   /validate-pat           Live PAT validator against a real repo
 *
 * Security notes:
 *   - The full PAT is NEVER returned in any list/get response. We use
 *     getSharedBrains() (masked) for UI calls and getSharedBrainWithToken()
 *     only for internal push/pull/synthesize/revoke.
 *   - validate-pat takes the PAT in the request body, calls GitHub once,
 *     and never persists the PAT until /save fires with the full record.
 *   - parse-invite and generate-invite never read or write a stored
 *     credential; generate-invite also returns a fresh, unstored admin-token
 *     candidate for the Create wizard (B-22; the config file stays
 *     byte-identical over any number of calls, pinned by
 *     scripts/test-sharedbrain-safety-v412.js).
 *   - revoke requires the connection's admin_token AND a literal
 *     "REVOKE-<fellow_id>" confirmation string per Decision 6b.
 */

import { Router } from 'express';
import { randomUUID, createHash, timingSafeEqual, randomBytes } from 'crypto';

import {
  getSharedBrainEnabled,
  setSharedBrainEnabled,
} from '../brain/config.js';

import {
  getSharedBrains,
  getSharedBrainWithToken,
  saveSharedBrain,
  removeSharedBrain,
  patchSharedBrain,
  newUuid,
  connectionClash,
} from '../brain/sharedbrain-config.js';

import { pushDomain, whyBrainStays, pullCollective, computePendingBreakdown, listMembers } from '../brain/sharedbrain.js';
import { runLocalSynthesis }          from '../brain/sharedbrain-synthesis.js';
import { estimateSharedBrain, SB_ESTIMATE_MAX_PAGES } from '../brain/sharedbrain-estimate.js';
import { revokeContributor, hashAdminToken } from '../brain/sharedbrain-revoke.js';
import { domainPath } from '../brain/files.js';
import { toUserError } from '../brain/user-errors.js';
import { scrubPaths } from '../brain/scrub-paths.js';
import { recordDomainIdentities } from '../brain/domain-identity.js';
import { keepSeen } from '../brain/github-access-seen.js';
import { replaceSharedBrainToken, SHAREDBRAIN_TOKEN_MESSAGES } from '../brain/sharedbrain-token.js';
import { GITHUB_API, rateLimitReading, sanitizeDetail, githubReadHeaders } from '../brain/github-read-client.js';
import { sharedBrainGithubFetch } from '../brain/sharedbrain-storage-factory.js';
import { tokenWrites } from '../brain/github-write-check.js';
import {
  registerWrite,
  acquireFileLock,
  isUpdateInProgress,
  hasActiveWrites,
  conflictResponse,
  listActiveWrites,
} from '../brain/write-registry.js';

// v3.99.2 plain-language errors: an SSE `error` frame never passes through the
// res.json wrapper, so it is translated here, at the exit (area 'sharedbrain'
// names GitHub as the service). On a miss the frame is exactly today's text;
// `err.message` itself is never changed (isTransientLlmError reads it).
//
// Wave 3: `surface` picks per-screen wording (SURFACE_MESSAGES in
// shared/user-errors.js). An admin's revoke passes 'admin', so a dead GitHub
// token says how an ADMIN replaces it, not a member's "Leave and re-join with
// your invite". A miss is today's text with absolute paths scrubbed.
function errorFrame(err, surface) {
  const u = toUserError(err, { area: 'sharedbrain', ...(surface ? { surface } : {}) });
  if (!u) return { type: 'error', message: scrubPaths(String((err && err.message) ?? '')) };
  return { type: 'error', message: u.error, ...(u.detail ? { detail: u.detail } : {}), code: u.code };
}

// A JSON error body for `text`, in the wording of `surface` when the text is
// raw machine text the catalogue recognises; otherwise `{error: text}`
// exactly as before (the res.json wrapper then applies the default wording).
function surfaced(text, surface) {
  if (surface) {
    const u = toUserError(text, { area: 'sharedbrain', surface });
    if (u) return u;
  }
  return { error: text };
}

const router = Router();

// ── Feature-flag gate ────────────────────────────────────────────────────
//
// All routes except feature-flag-read and feature-flag-enable check this
// gate. When the flag is false, the entire surface is invisible to the
// browser — 404 prevents probing/feature detection by malicious local code.

function gate(req, res, next) {
  if (!getSharedBrainEnabled()) {
    return res.status(404).json({
      error: 'Shared Brain is not enabled on this install. ' +
        'POST /api/sharedbrain/enable-flag to opt in (beta).',
    });
  }
  next();
}

// ── Validators ───────────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,127}$/i;
const REPO_RE = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/;

function isUuid(s) { return typeof s === 'string' && UUID_RE.test(s); }
function isSlug(s) { return typeof s === 'string' && SLUG_RE.test(s); }

// What a read-only member does to contribute, said by the push AND the
// synthesis refusal (second audit: they disagreed, and the push one named
// "Leave this Shared Brain on this card", a control the domain page's mirror
// strip, the read-only member's only card there, does not have). Leave is
// on the connection's card in the Shared Brain view (Open Shared Brain), and
// on a contributing domain's Shared Brain section; Open Shared Brain is on
// every domain page's Shared Brain section, mirror included.
const READ_ONLY_WAY_TO_CONTRIBUTE =
  'Replace token can’t change that: read-only is fixed when you join. To send pages, create a GitHub token ' +
  'with Contents: Read and write (if GitHub won’t give it write access, ask the admin for write access to ' +
  'the repository). Then press Open Shared Brain (Domains › any domain › Shared Brain), use Leave this ' +
  'Shared Brain on this brain’s card, and join again with the same invite. You join as a new member; this ' +
  'read-only connection never sent anything, so nothing is left behind.';

// Connections whose GitHub token POST /:id/token is replacing right now
// (v3.99.2, second audit). The replace is ALSO registered as a write for its
// whole duration (the GitHub check can take up to 30 s), so update, restart,
// Sync and another token replace 409 as they do for any write; and the four
// routes that use this connection's token (push, pull, synthesize, revoke)
// check this set, because push and synthesize do not consult the global
// registry. Without it a Push started during the check ran on the old token
// and the new one was saved under it.
const tokenReplacing = new Set();

/** Is a Shared Brain operation of THIS connection running now? (v4.1.2, B8) */
function connectionBusy(conn) {
  if (tokenReplacing.has(conn.id)) return true;
  const mine = new Set([
    typeof conn.shared_brain_slug === 'string' ? `shared-${conn.shared_brain_slug}` : '',
    ...(Array.isArray(conn.local_domains) ? conn.local_domains : []),
  ].filter(Boolean));
  return listActiveWrites().some(w => mine.has(w.domain) && w.ops.some(op => /^sharedbrain-/.test(op)));
}

/** 409 and true when this connection's token is being replaced. */
function refuseWhileTokenReplacing(conn, res, attemptedOp) {
  if (!conn || !tokenReplacing.has(conn.id)) return false;
  const { status, body } = conflictResponse(attemptedOp);
  res.status(status).json(body);
  return true;
}
// REPO_RE's name part admits "." / ".." — no SSRF (the GitHub host is
// hardcoded and URL normalisation stays on api.github.com), but reject them
// explicitly for cleanliness (v3.0.2).
function isValidRepo(s) {
  if (typeof s !== 'string') return false;
  const m = s.match(REPO_RE);
  return !!m && m[2] !== '.' && m[2] !== '..';
}

// ── Invite token codec ───────────────────────────────────────────────────
//
// Format: sbi_<base64url(JSON)>. The JSON carries metadata only — repo,
// display name, branch, shared_domain. NO credentials.
//
// Versioned via `v` field so future tokens can add fields without breaking
// older Curator versions. v1 readers tolerate extra fields they don't know.

const INVITE_VERSION = 1;
const INVITE_PREFIX = 'sbi_';

function base64UrlEncode(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(
    str.replace(/-/g, '+').replace(/_/g, '/') + pad,
    'base64'
  ).toString('utf8');
}

// Decision 6c — admin picks which IP mode applies cohort-wide. Encoded in
// the invite token so every contributor's wizard sees the matching consent
// text on their own machine.
const VALID_DATA_HANDLING_TERMS = ['contributor_retains', 'organisational'];

// v3.6.1 — An invite token may ONLY describe a GitHub-backed brain.
//
// This is deliberately NARROWER than what the rest of the Shared Brain stack
// accepts, and the asymmetry is the point:
//
//   - `createStorageAdapter` (sharedbrain-storage-factory.js) and
//     `validateConnection` (sharedbrain-config.js) still accept "local" —
//     that backend genuinely works and exists for cohort simulation, which
//     is configured by writing the connection directly (tests, POST /save
//     with a local_storage_path). Nothing here narrows that.
//   - The INVITE flow is a different thing. It is GitHub-shaped end to end:
//     the contributor wizard collects a repo, a collaborator invitation and
//     a Personal Access Token, and has no field for `local_storage_path` at
//     all. So a "local" invite token could never produce a saveable
//     connection no matter what the contributor typed.
//   - "cloudflare-r2" is not implemented (Phase 3.1).
//
// Before this guard, both slipped through `decodeInviteToken` and the
// contributor was walked all the way to step 5 — creating a REAL PAT on
// github.com on the way — before /save refused with
// "local_storage_path must be an absolute path", which means nothing to a
// contributor and reads as the app being broken. "cloudflare-r2" was worse:
// it SAVED, and only failed later at the first Push/Pull.
//
// The guard is applied at BOTH ends of the codec on purpose. Refusing only
// at decode would fix the contributor's symptom while leaving the admin
// able to mint a token that every contributor will refuse — the same
// "fixed the call site, not the class" shape this repo has hit before.
const INVITE_STORAGE_TYPE = 'github';

// v4.1.2 (audit B4): the brain name becomes the connection's label, which must
// be one line (sharedbrain-config.js validateConnection), and it is shown at
// step 1. Same rule at both ends of the codec (encodeInviteToken writes it out;
// keep the two in step).
const INVITE_NAME_MAX_CHARS = 200;
function isInviteNameShaped(name) {
  return typeof name === 'string' && name.length <= INVITE_NAME_MAX_CHARS && !/[\r\n\u2028\u2029]/.test(name);
}

export function encodeInviteToken(metadata) {
  if (!metadata || typeof metadata !== 'object') {
    throw new Error('encodeInviteToken: metadata is required');
  }
  const payload = {
    v: INVITE_VERSION,
    storage_type: metadata.storage_type || 'github',
    repo:          metadata.repo,
    name:          metadata.name,
    shared_domain: metadata.shared_domain,
    branch:        metadata.branch || 'main',
    data_handling_terms: metadata.data_handling_terms || 'contributor_retains',
  };
  // Sanity-check required fields BEFORE encoding so a bad invite token
  // can't be generated in the first place.
  if (!isValidRepo(payload.repo || '')) throw new Error('encodeInviteToken: repo must be "owner/name"');
  if (typeof payload.name !== 'string' || !payload.name.trim()) throw new Error('encodeInviteToken: name is required');
  // isInviteNameShaped's rule, written out: scripts/test-next-invite-and-inert.js
  // lifts this function and runs it standalone, so it may name no new helper.
  if (payload.name.length > 200 || /[\r\n\u2028\u2029]/.test(payload.name)) {
    throw new Error('encodeInviteToken: name must be a single line of at most 200 characters');
  }
  if (!isSlug(payload.shared_domain)) throw new Error('encodeInviteToken: shared_domain must be slug-shaped');
  // See INVITE_STORAGE_TYPE above — refuse at MINT time too, so an admin can
  // never hand out a token that every contributor's wizard will reject.
  if (payload.storage_type !== INVITE_STORAGE_TYPE) {
    throw new Error(
      `encodeInviteToken: invite codes can only describe a GitHub-backed Shared Brain ` +
      `(got storage_type "${payload.storage_type}"). Members join by accepting a ` +
      `repo invitation and creating a Personal Access Token, so a "${payload.storage_type}" ` +
      `brain cannot be joined this way — omit storage_type, or use "github".`
    );
  }
  if (!VALID_DATA_HANDLING_TERMS.includes(payload.data_handling_terms)) {
    throw new Error(`encodeInviteToken: data_handling_terms must be one of ${VALID_DATA_HANDLING_TERMS.join(' | ')}`);
  }
  // v4.19.0: an invitation to a Team project also names it. Still version 1: an
  // older Curator ignores the two fields and joins the Shared Brain only. The
  // checks are written out here for the reason given at `name` above. The field is
  // not called `project`: Setup's Join a team (setup-connect.js parseSetupInvite,
  // also in 4.18) reads an OBJECT there and refuses anything else.
  if (metadata.team_project !== undefined || metadata.team_project_name !== undefined) {
    if (!/^u[1-9][0-9]{0,11}-[0-9a-f]{8}$/.test(String(metadata.team_project))) throw new Error('encodeInviteToken: team_project is not a Team project');
    if (typeof metadata.team_project_name !== 'string' || !metadata.team_project_name.trim() || [...metadata.team_project_name].length > 64
      || /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/.test(metadata.team_project_name)) {
      throw new Error('encodeInviteToken: team_project_name must be a single line of at most 64 characters');
    }
    payload.team_project = metadata.team_project;
    payload.team_project_name = metadata.team_project_name;
  }
  return INVITE_PREFIX + base64UrlEncode(JSON.stringify(payload));
}

// Real invite tokens are a few hundred bytes. Anything bigger is garbage —
// cap BEFORE the regex/base64/JSON work so a pasted megabyte can't spike
// memory (the JSON body limit is 50 MB for Health batch plans) (v3.0.2).
const INVITE_TOKEN_MAX_CHARS = 8192;

export function decodeInviteToken(token) {
  if (typeof token !== 'string' || !token.startsWith(INVITE_PREFIX)) {
    throw new Error('Invite code must start with "sbi_"');
  }
  if (token.length > INVITE_TOKEN_MAX_CHARS) {
    throw new Error('Invite code is too long to be valid');
  }
  const body = token.slice(INVITE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) {
    throw new Error('Invite code contains invalid characters');
  }
  let parsed;
  try {
    parsed = JSON.parse(base64UrlDecode(body));
  } catch {
    throw new Error('Invite code is malformed (could not decode payload)');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Invite code payload is not an object');
  if (typeof parsed.v !== 'number' || parsed.v < 1) throw new Error('Invite code version is missing or invalid');
  if (parsed.v > INVITE_VERSION) {
    throw new Error(`Invite code uses version ${parsed.v}; this Curator install supports up to v${INVITE_VERSION}. Update The Curator.`);
  }
  if (!isValidRepo(parsed.repo || '')) throw new Error('Invite code: repo must be "owner/name"');
  if (typeof parsed.name !== 'string' || !parsed.name.trim()) throw new Error('Invite code: name is required');
  // v4.1.2 (audit B4): refused HERE, at step 1, not at step 5 after the person
  // has made a GitHub token (/save refuses a multi-line label), and capped so a
  // crafted invite cannot fill step 1 with ~6,000 characters of chosen prose.
  if (!isInviteNameShaped(parsed.name)) {
    throw new Error(`Invite code: the brain name must be a single line of at most ${INVITE_NAME_MAX_CHARS} characters. Ask your admin for a new invite.`);
  }
  if (!isSlug(parsed.shared_domain)) throw new Error('Invite code: shared_domain must be slug-shaped');
  if (parsed.branch) {
    // Valid git ref name: alphanumeric start, no consecutive dots, no leading
    // dot per path component. Belt-and-braces — the GitHub adapter would also
    // reject malformed refs, but tighter validation upstream protects callers.
    // v4.11.2 (audit A10): a non-string branch is refused, never a TypeError.
    const okBranch = typeof parsed.branch === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(parsed.branch) && !parsed.branch.includes('..');
    if (!okBranch) throw new Error('Invite code: branch is invalid (must be a valid git ref, no .. segments)');
  }
  // See INVITE_STORAGE_TYPE above. An ABSENT storage_type is still tolerated
  // for backward compatibility with v2.8.0 tokens, which predate the field —
  // encodeInviteToken has always defaulted it to "github", so absent means
  // github. Anything explicitly present must be github, and is refused HERE,
  // at step 1 of the wizard, before the contributor creates a PAT.
  if (parsed.storage_type && parsed.storage_type !== INVITE_STORAGE_TYPE) {
    // The storage_type is ATTACKER-CONTROLLED: an invite token is designed to be
    // pasted around over Slack/email, so a hostile one is a realistic delivery
    // vector. Echoing it unbounded put up to ~6,000 characters of chosen prose
    // at the FRONT of a long, official-sounding paragraph, at the exact moment
    // the user is being asked about credentials — an injected "email your PAT
    // to ..." reads as our instruction, not the attacker's. (Not XSS: both
    // consumers use textContent. This is a social-engineering shape.) Echo it
    // back ONLY when it is short and boring; otherwise describe it generically.
    const safeToEcho = /^[A-Za-z0-9._-]{1,32}$/.test(parsed.storage_type);
    const described = safeToEcho ? `a "${parsed.storage_type}"` : 'an unsupported';
    throw new Error(
      `This invite is for ${described} Shared Brain, which cannot be joined ` +
      `with an invite code. Joining a Shared Brain works by accepting an invitation to a ` +
      `GitHub repository and creating a Personal Access Token, so only GitHub-backed brains ` +
      `can issue invites. Ask the Shared Brain’s admin for a GitHub-backed invite code. ` +
      `(Nothing is wrong with your Curator — do not create an access token for this invite.)`
    );
  }
  // Decision 6c — tolerate missing data_handling_terms for backward compat
  // with v2.8.0 tokens; default to contributor_retains (the safer default).
  if (parsed.data_handling_terms === undefined) {
    parsed.data_handling_terms = 'contributor_retains';
  }
  if (!VALID_DATA_HANDLING_TERMS.includes(parsed.data_handling_terms)) {
    throw new Error(`Invite code: unsupported data_handling_terms "${parsed.data_handling_terms}"`);
  }
  // v4.19.0: the Team project this invitation is for (see encodeInviteToken). The
  // values are pasted text from outside, so a bad one is refused, never echoed.
  if (parsed.team_project !== undefined || parsed.team_project_name !== undefined) {
    if (typeof parsed.team_project !== 'string' || !/^u[1-9][0-9]{0,11}-[0-9a-f]{8}$/.test(parsed.team_project)
      || typeof parsed.team_project_name !== 'string' || !parsed.team_project_name.trim() || [...parsed.team_project_name].length > 64
      || /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/.test(parsed.team_project_name)) {
      throw new Error('Invite code: the project in it is not valid. Ask for a new invite code.');
    }
  }
  return parsed;
}

// ── Feature flag ─────────────────────────────────────────────────────────

router.get('/feature-flag', (_req, res) => {
  res.json({ enabled: getSharedBrainEnabled() });
});

router.post('/enable-flag', (_req, res) => {
  try {
    const enabled = setSharedBrainEnabled(true);
    res.json({ enabled });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── List, save, remove ───────────────────────────────────────────────────

// Read by Home on every load, also before anybody uses a Shared Brain: off is an
// answer here (no connections), not a failed request. Every other route keeps the gate.
router.get('/list', async (_req, res) => {
  if (!getSharedBrainEnabled()) return res.json({ enabled: false, connections: [] });
  try {
    const connections = getSharedBrains();
    // v3.0.4 (M14): cheap local pending-push count per connection —
    // mtime scan only, no LLM/network. Powers the navbar badge and the
    // connection card. Additive field; a failure is null (unknown), not 0.
    //
    // Team's brain (B-21, T-S2): the connections are counted IN PARALLEL
    // (each count is an independent local mtime walk), so the list costs
    // the slowest connection, not the sum of them.
    await Promise.all(connections.map(async (c) => {
      // v3.72.1 (F10/F13): `null` when the count could not be taken — it
      // used to degrade to 0, which the UI rendered as "up to date". Plus
      // `pending_retry_pages`: how many OF those pages are automatic retries
      // (a subset, never an addition).
      try {
        const b = await computePendingBreakdown(c);
        c.pending_pages = b.pages;
        c.pending_retry_pages = b.retry;
      } catch { c.pending_pages = null; c.pending_retry_pages = null; }
      // v3.43.0: an explicit boolean so the UI can decide whether to render
      // the admin affordances (rotate / revoke) without inferring it from a
      // MASKED credential field. `admin_token` is masked to its first 8 chars
      // here, so `!!c.admin_token` happens to work today — but a card that
      // reasons about a credential's presence should not depend on how that
      // credential is redacted. POST /:id/admin-token/rotate now refuses
      // 403 `no_admin_token` for exactly the connections where this is false.
      c.has_admin_token = typeof c.admin_token === 'string' && c.admin_token.length > 0;
      // Team's brain (B-21, T-S4): the price of sending the pages waiting and
      // of one Combine difference, the SAME local figure GET /estimate gives
      // (no network, no LLM). null when it could not be made — the page then
      // says there is no estimate, never a guess.
      try {
        c.estimate = estimateSharedBrain({ pages: Number.isInteger(c.pending_pages) ? c.pending_pages : 0 });
      } catch { c.estimate = null; }
    }));
    res.json({ enabled: true, connections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── A typical price for Push and for one synthesis call (v4.7.0, P5-D9) ──
//
// READ-ONLY and LOCAL: no network, no LLM call, no file read beyond the app's
// own config. `pages` is the pending count the screen already shows (from
// GET /list); it is a number to multiply, never a path. Absent means 0; any
// other shape — a repeated `pages`, `pages[]`, a sign, a fraction, a count
// above SB_ESTIMATE_MAX_PAGES — is refused with 400, never priced as
// something else (fix round, minor 4). The figures and their stated
// assumption live in src/brain/sharedbrain-estimate.js.
router.get('/estimate', gate, (req, res) => {
  const q = req.query || {};
  const has = Object.prototype.hasOwnProperty.call(q, 'pages');
  if (has && typeof q.pages !== 'string') return res.status(400).json({ error: 'pages must be one whole number' });
  const raw = has ? q.pages : '0';
  if (!/^\d{1,9}$/.test(raw)) return res.status(400).json({ error: 'pages must be a whole number' });
  if (Number(raw) > SB_ESTIMATE_MAX_PAGES) return res.status(400).json({ error: 'pages must be at most ' + SB_ESTIMATE_MAX_PAGES });
  try {
    res.json(estimateSharedBrain({ pages: Number(raw) }));
  } catch (err) {
    console.error('[sharedbrain] estimate error:', err && err.message);
    res.status(500).json({ error: 'Could not price a send.' });
  }
});

router.post('/save', gate, async (req, res) => {
  try {
    const conn = req.body && req.body.connection;
    if (!conn || typeof conn !== 'object') {
      return res.status(400).json({ error: 'connection object is required in body' });
    }

    // The only wait stands BEFORE the stored connection is read: between that reading and the write below, another
    // save could slip in, and the admin-code rules would be judged on a record that is no longer the one there.
    for (const d of Array.isArray(conn.local_domains) ? conn.local_domains.filter(isSlug) : []) {
      const stays = await whyBrainStays(d);
      if (stays) return res.status(400).json({ error: stays, code: 'cloud-brain-stays' });
    }
    // ── An UPDATE keeps who this connection is (v4.1.2, audit B3) ─────────
    //
    // /save with an existing id used to replace the record unchecked, which
    // undid the v3.43.0 rotate gate from the side: a plain contributor posted
    // their own connection back with an `admin_token` they made up, got 200,
    // and revoke and rotate then accepted that token. The same call silently
    // ERASED a stored admin token (omit it) and could set `fellow_id` to
    // another member's id. The wizard never re-saves an existing id (join
    // and create both arrive without one), so these rules change nothing a
    // person does in the app:
    //   · fellow_id is fixed for the life of a connection;
    //   · an admin token is set when a connection is CREATED (the Create
    //     wizard) and changed only by POST /:id/admin-token/rotate, which
    //     proves the current one; an update that omits it keeps it;
    //   · an update may resend the stored token unchanged.
    // WHAT THIS CANNOT DO, said rather than implied: the admin token is a
    // check on THIS computer only. A person who edits their own
    // .sharedbrain-config.json, or Leaves and re-creates the brain, can still
    // hold a token they made up. What GitHub then lets them delete is decided
    // by their own GitHub token's write access, never by The Curator.
    const existing = typeof conn.id === 'string' && conn.id ? getSharedBrainWithToken(conn.id) : null;
    if (existing) {
      if (conn.fellow_id && conn.fellow_id !== existing.fellow_id) {
        return res.status(400).json({
          error: 'A connection keeps the member id it was created with; it cannot be changed. Nothing was saved.',
          code: 'sharedbrain-fellow-id-fixed',
        });
      }
      conn.fellow_id = existing.fellow_id;
      const sent = typeof conn.admin_token === 'string' && conn.admin_token ? conn.admin_token : '';
      const stored = typeof existing.admin_token === 'string' ? existing.admin_token : '';
      if (!sent) {
        if (stored) conn.admin_token = stored;
      } else if (!stored) {
        return res.status(403).json({
          error: 'An admin code can only be added when a Shared Brain is created. This connection has none, ' +
            'so it cannot be given one. Nothing was saved.',
          code: 'no_admin_token',
        });
      } else if (!adminTokenGate(existing, sent).ok) {
        return res.status(403).json({
          error: 'That is not this connection\'s admin code. To change it, use Rotate admin code, which ' +
            'needs the current one. Nothing was saved.',
          code: 'admin_token_mismatch',
        });
      }
    }

    // Caller may omit id / fellow_id for first save — assign UUIDs.
    if (!conn.id)        conn.id        = newUuid();
    if (!conn.fellow_id) conn.fellow_id = newUuid();
    // Defaults for fields the wizard doesn't surface
    if (!conn.pending_retry)  conn.pending_retry  = {};
    if (!conn.permanent_skip) conn.permanent_skip = [];
    if (conn.enabled === undefined) conn.enabled = true;
    if (conn.attribute_by_name === undefined) conn.attribute_by_name = false;
    if (conn.read_only === undefined) conn.read_only = false;

    const masked = saveSharedBrain(conn);
    res.json({ connection: masked });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', gate, (req, res) => {
  try {
    const id = req.params.id;
    if (!isUuid(id)) return res.status(400).json({ error: 'id must be a UUID' });
    forgetMembers(id);
    // v4.1.2 (audit B8): Leave answered 200 while this connection's own Pull
    // was still writing its mirror, so the Pull finished for a connection
    // that no longer existed. The card already blocks Leave mid-operation;
    // this is the server's half. Only THIS connection's Shared Brain work
    // (push, pull, synthesis, revoke, token replace) blocks it, never an
    // unrelated ingest.
    const conn = getSharedBrainWithToken(id);
    if (conn && connectionBusy(conn)) {
      const { status, body } = conflictResponse('leave this Shared Brain');
      return res.status(status).json(body);
    }
    const removed = removeSharedBrain(id);
    if (!removed) return res.status(404).json({ error: 'connection not found' });
    res.json({ removed: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── SSE helpers ──────────────────────────────────────────────────────────

function openSseStream(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  return (data) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
  };
}

// ── Admin-token proof of possession ──────────────────────────────────────
//
// ONE implementation, used by BOTH admin-only routes (revoke and
// admin-token/rotate). Before v3.43.0 only revoke had it: rotate minted a new
// admin token for ANY connection on this machine that asked, with no proof of
// possession at all — so a plain contributor could mint an admin token,
// discover the admin's fellow_id from GET /:id/members, and revoke the admin.
// That is not theoretical: it happened in the v3.42.0 live end-to-end run, on
// the member instance, against a real repo.
//
// v3.0.3's constant-time comparison is preserved: a plain `!==` leaks match
// length/position through timing. sha256 first so timingSafeEqual always gets
// two equal-length buffers (it THROWS on a length mismatch, which would itself
// be an oracle).
//
// Returns { ok: true } or { ok: false, code }, where `code` is one of:
//   'no_admin_token'      — this connection stores no admin token. It is a
//                           plain contributor connection: there is nothing to
//                           rotate and nothing to prove. NEVER mint one here.
//   'admin_token_required'— no usable token in the request body.
//   'admin_token_mismatch'— a token was supplied and it is the wrong one.
//
// The caller owns the message. `code` is what a UI should switch on.
export function adminTokenGate(conn, supplied) {
  const stored = conn && typeof conn.admin_token === 'string' ? conn.admin_token : '';
  if (!stored) return { ok: false, code: 'no_admin_token' };
  if (typeof supplied !== 'string' || !supplied) return { ok: false, code: 'admin_token_required' };
  const a = createHash('sha256').update(supplied).digest();
  const b = createHash('sha256').update(stored).digest();
  if (!timingSafeEqual(a, b)) return { ok: false, code: 'admin_token_mismatch' };
  return { ok: true };
}

function loadConnectionOr404(id, res) {
  if (!isUuid(id)) {
    res.status(400).json({ error: 'id must be a UUID' });
    return null;
  }
  const conn = getSharedBrainWithToken(id);
  if (!conn) {
    res.status(404).json({ error: 'connection not found' });
    return null;
  }
  return conn;
}

// ── Push / Pull / Synthesize (SSE) ───────────────────────────────────────

// v3.0.2: the push/pull/synthesize/revoke operations now participate
// in the write-registry (and, for pull, the per-domain file lock) exactly
// like ingest/compile do. Before this, an app update or restart could kill
// the process mid-pull or mid-revoke, and Personal Sync could snapshot a
// half-pulled mirror — the same bug class v3.0.1-beta.8 fixed for ingest.

router.post('/:id/push', gate, async (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  // v3.0.4 (H10): read-only members (PAT without write access) can Pull
  // but never Push — refuse before any work so the error is crisp instead
  // of a confusing GitHub 403 mid-stream.
  //
  // v3.99.2: the advice used to be "re-run the Join wizard", which the app
  // REFUSES while this computer is connected to the brain (connectionClash).
  // read_only is fixed at join: Replace token keeps it, and nothing else
  // changes it. So the only way today is Leave, then join again with a write
  // token — a NEW connection with a new fellow_id. Nothing is lost by that:
  // a read-only connection can neither push nor synthesise (both refused
  // here), so no contribution was ever stored under the old fellow_id.
  // Proved end to end in scripts/test-sharedbrain-replace-token.js §4b.
  if (conn.read_only === true) {
    return res.status(400).json({
      error: 'This Shared Brain connection is read-only: it can Get updates but not Send, ' +
             'so nothing was sent. ' + READ_ONLY_WAY_TO_CONTRIBUTE,
    });
  }

  // Explicit local_domain → push just that one. Otherwise push EVERY
  // opted-in domain (v3.0.2 — previously only local_domains[0]
  // was pushed and the other opted-in domains silently never contributed).
  const explicit = req.body && req.body.local_domain;
  let domainsToPush;
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    if (!isSlug(explicit)) {
      return res.status(400).json({ error: 'local_domain must be a slug-shaped domain name' });
    }
    domainsToPush = [explicit];
  } else {
    domainsToPush = Array.isArray(conn.local_domains) ? conn.local_domains.filter(isSlug) : [];
  }
  if (domainsToPush.length === 0) {
    return res.status(400).json({ error: 'No contributing domains configured on this connection. Add at least one in the connection settings.' });
  }

  if (isUpdateInProgress()) {
    const { status, body } = conflictResponse('send to a Shared Brain');
    return res.status(status).json(body);
  }
  if (refuseWhileTokenReplacing(conn, res, 'send to a Shared Brain')) return;

  const emit = openSseStream(res);
  const releases = domainsToPush.map(d => registerWrite(d, 'sharedbrain-push'));

  // ── ONE RUN, ONE CLOCK, AND A FRESH READ PER DOMAIN (v3.43.0) ───────────
  //
  // Before this, the connection was loaded ONCE and handed to every
  // pushDomain call. Each call ends by patching the connection's queues, so
  // domain B wrote a record computed from the PRE-domain-A snapshot and
  // erased everything A had just queued (see the queue-key comment in
  // sharedbrain.js for what that costs). Re-reading per domain is half the
  // fix; the merge in mergeQueues is the other half, and neither works alone.
  //
  // Two things are deliberately NOT re-read from disk:
  //
  //   `last_push_at`  — pinned to the value this run STARTED with. Domain A
  //     advances it before B is scanned, so a naive re-read would hand B a
  //     watermark newer than half of B's own edits and those pages would be
  //     silently judged unchanged. Every domain in one push must scan from
  //     the same baseline.
  //   `now`           — one Date for the whole run, so every domain writes
  //     the SAME new watermark. With per-domain clocks the stored value is
  //     the last domain's, and the window between the first domain's stamp
  //     and it is lost for that first domain — minutes, on a push whose
  //     per-page work is an LLM call.
  //
  // The tokens are re-read with everything else; a credential rotated between
  // two domains of one push is a case nobody has, and taking the fresh value
  // is the same rule the rest of this file follows.
  const baselinePushAt = conn.last_push_at;
  const runClock = new Date();
  try {
    const results = [];
    for (const d of domainsToPush) {
      if (domainsToPush.length > 1) emit({ type: 'info', message: `— Domain "${d}" —` });
      const fresh = getSharedBrainWithToken(conn.id) || conn;
      const result = await pushDomain({ ...fresh, last_push_at: baselinePushAt }, d, {
        onProgress: (stage, message, meta) => emit({ type: stage, message, ...meta }),
        now: () => runClock,
      });
      results.push(result);
      if (result && result.ok === false) {
        emit({ type: 'error', message: `${d}: ${result.error || 'send failed'}` });
      }
    }

    const okResults = results.filter(r => r && r.ok);
    const failedCount = results.length - okResults.length;
    if (okResults.length > 0) {
      const totPushed  = okResults.reduce((n, r) => n + (r.pushed  || 0), 0);
      const totSkipped = okResults.reduce((n, r) => n + (r.skipped || 0), 0);
      const message =
        `Push complete: ${totPushed} page${totPushed !== 1 ? 's' : ''} sent` +
        (domainsToPush.length > 1 ? ` across ${okResults.length} domain${okResults.length !== 1 ? 's' : ''}` : '') +
        (totSkipped > 0 ? `, ${totSkipped} will retry next time` : '') +
        (failedCount > 0 ? `, ${failedCount} domain${failedCount !== 1 ? 's' : ''} failed` : '') + '.';
      emit({ type: 'done', message, results });
    }
    // If every domain failed, the error events above are the outcome —
    // no 'done' is emitted, so the UI keeps the error styling.
  } catch (err) {
    console.error('[sharedbrain push]', err.message);
    emit(errorFrame(err));
  } finally {
    releases.forEach(r => r());
    res.end();
  }
});

router.post('/:id/pull', gate, async (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  if (isUpdateInProgress()) {
    const { status, body } = conflictResponse('get Shared Brain updates');
    return res.status(status).json(body);
  }
  if (refuseWhileTokenReplacing(conn, res, 'get Shared Brain updates')) return;

  // Guard before any mkdir/lock — a malformed connection must not create a
  // ghost "shared-undefined" domain directory.
  if (!isSlug(conn.shared_brain_slug)) {
    return res.status(400).json({ error: 'Connection has an invalid shared_brain_slug — re-save the connection.' });
  }
  const localDomain = `shared-${conn.shared_brain_slug}`;
  const emit = openSseStream(res);

  // Pull writes wiki pages into the local mirror domain via writePage —
  // register + file-lock it so update/restart/sync/ingest 409 instead of
  // racing the writes (and the MCP child process sees the in-flight state).
  const releaseRegistry = registerWrite(localDomain, 'sharedbrain-pull');
  const releaseFileLock = await acquireFileLock(domainPath(localDomain), { op: 'sharedbrain-pull' });
  if (!releaseFileLock) {
    releaseRegistry();
    emit({
      type: 'error',
      message: `Another process is already writing to "${localDomain}" (file lock held). ` +
               `If this seems stuck, manually delete <domains>/${localDomain}/.write-lock and retry.`,
    });
    return res.end();
  }

  try {
    const result = await pullCollective(conn, {
      onProgress: (stage, message, meta) => emit({ type: stage, message, ...meta }),
    });
    // v3.76.0: a first pull creates the `shared-*` mirror — give it its
    // identity colour now. Never throws.
    await recordDomainIdentities();
    if (result && result.ok === false) {
      emit({ type: 'error', message: result.error || 'Pull failed' });
    } else {
      emit({ type: 'done', result });
    }
  } catch (err) {
    console.error('[sharedbrain pull]', err.message);
    emit(errorFrame(err));
  } finally {
    try { await releaseFileLock(); } catch { /* best-effort */ }
    releaseRegistry();
    res.end();
  }
});

router.post('/:id/synthesize', gate, async (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  // v3.0.4 (H10): synthesis writes pages + state to the shared repo — a
  // read-only token cannot do that.
  if (conn.read_only === true) {
    return res.status(400).json({
      error: 'This Shared Brain connection is read-only: combining writes to the shared repository, so it ' +
             'can’t run here, and nothing was sent. ' + READ_ONLY_WAY_TO_CONTRIBUTE,
    });
  }

  if (isUpdateInProgress()) {
    const { status, body } = conflictResponse('combine a Shared Brain');
    return res.status(status).json(body);
  }
  if (refuseWhileTokenReplacing(conn, res, 'combine a Shared Brain')) return;

  const emit = openSseStream(res);
  // Synthesis writes only to REMOTE collective storage (+ a config patch),
  // but a restart/update mid-run would leave the collective half-written
  // with contributions consumed — register so those endpoints 409.
  const releaseRegistry = registerWrite(`shared-${conn.shared_brain_slug}`, 'sharedbrain-synthesize');
  try {
    const result = await runLocalSynthesis(conn, {
      onProgress: (stage, message, meta) => emit({ type: stage, message, ...meta }),
    });
    if (result && result.ok === false) {
      emit({ type: 'error', message: result.error || 'Combine failed' });
    } else {
      emit({ type: 'done', result });
    }
  } catch (err) {
    console.error('[sharedbrain synthesize]', err.message);
    emit(errorFrame(err));
  } finally {
    releaseRegistry();
    res.end();
  }
});

// ── Un-skip (v3.0.4, M15) ────────────────────────────────────────────────
//
// permanent_skip previously had NO user-facing recovery besides editing the
// page (the mtime-based un-skip from v3.0.2). This endpoint lets the UI's
// "Retry these pages" action clear skip entries directly: the pages get a
// fresh strike counter and are re-attempted on the next push. Local config
// change only — no network, no LLM.

/**
 * Pure core of the unskip operation (exported via __testing).
 * Returns null when `requested` is malformed; otherwise
 * { unskipped, patch: { permanent_skip, pending_retry } }.
 * Requested paths not actually in permanent_skip are ignored.
 */
export function computeUnskipPatch(conn, requested) {
  const currentSkip = Array.isArray(conn.permanent_skip) ? conn.permanent_skip : [];
  let toClear;
  if (requested === undefined || requested === null) {
    toClear = currentSkip; // no body → clear everything
  } else {
    if (!Array.isArray(requested) || !requested.every(p => typeof p === 'string')) {
      return null;
    }
    const skipSet = new Set(currentSkip);
    // v3.43.0: skip entries are DOMAIN-QUALIFIED ("<domain>/entities/foo.md").
    // An exact match still wins. A caller that names a bare page path — an
    // older client, or a hand-written curl — is expanded to the qualified
    // entries that end in it, so the request cannot silently clear nothing.
    // A bare path matching entries in two domains clears BOTH, which is the
    // right reading of "retry this page": un-skipping only re-queues a page
    // for one more attempt, and the alternative (clear neither, report 0)
    // is the silent no-op this expansion exists to remove.
    toClear = [];
    for (const p of requested) {
      if (skipSet.has(p)) { toClear.push(p); continue; }
      for (const k of currentSkip) {
        if (typeof k === 'string' && k.endsWith(`/${p}`)) toClear.push(k);
      }
    }
    toClear = [...new Set(toClear)];
  }
  const clearSet = new Set(toClear);
  const newRetry = { ...(conn.pending_retry || {}) };
  for (const p of toClear) delete newRetry[p]; // fresh strike counter
  return {
    unskipped: toClear.length,
    patch: {
      permanent_skip: currentSkip.filter(p => !clearSet.has(p)),
      pending_retry: newRetry,
    },
  };
}

router.post('/:id/unskip', gate, (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  const result = computeUnskipPatch(conn, req.body && req.body.pages);
  if (result === null) {
    return res.status(400).json({ error: 'pages must be an array of page-path strings (or omitted to retry all)' });
  }

  try {
    patchSharedBrain(conn.id, result.patch);
    res.json({ ok: true, unskipped: result.unskipped, permanent_skip: result.patch.permanent_skip });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Revoke (admin-only, Decision 6b) ─────────────────────────────────────

router.post('/:id/revoke', gate, async (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  const { admin_token, fellow_id, confirmation } = req.body || {};

  // The admin_token in the body must match the one stored in the connection.
  // (Connections used by non-admin contributors won't have an admin_token at
  // all — only the connection cohort admin has stored theirs.) The comparison
  // itself lives in adminTokenGate — ONE implementation, shared with the
  // rotate route, because two hand-maintained copies of a credential check is
  // the shape that produced the v3.2.0 CRITICAL.
  //
  // The MESSAGE stays byte-identical to the one this route has always sent
  // (and which test-next-sharedbrain-admin.js pins as the non-SSE path the
  // view handles); the machine-readable `code` rides alongside it.
  const gate = adminTokenGate(conn, admin_token);
  if (!gate.ok) {
    return res.status(403).json({ error: 'admin_token is required and must match the connection', code: gate.code });
  }
  if (!isUuid(fellow_id)) {
    return res.status(400).json({ error: 'fellow_id must be a UUID' });
  }
  if (confirmation !== `REVOKE-${fellow_id}`) {
    return res.status(400).json({
      error: `confirmation must be the literal string "REVOKE-${fellow_id}"`,
    });
  }

  // v3.0.2: a revoke interrupted by update/restart is the worst
  // possible state — remote contributions and pages already deleted but the
  // rebuild synthesis never ran. Refuse to start during an update, and
  // register so update/restart 409 for the duration.
  if (isUpdateInProgress()) {
    const { status, body } = conflictResponse('revoke a Shared Brain member');
    return res.status(status).json(body);
  }
  if (refuseWhileTokenReplacing(conn, res, 'revoke a Shared Brain member')) return;

  // Phase 4F (v3.0.0-beta+) — full Article 17 revocation orchestration.
  // SSE-streamed because pages-rebuild on a moderate brain can take 30s+.
  const emit = openSseStream(res);
  const releaseRegistry = registerWrite(`shared-${conn.shared_brain_slug}`, 'sharedbrain-revoke');
  try {
    const result = await revokeContributor(conn, {
      fellowId: fellow_id,
      adminTokenHash: hashAdminToken(admin_token),
      onProgress: (stage, message, meta) => emit({ type: stage, message, ...meta }),
    });
    if (!result.ok) {
      // v3.6.2: carry the STRUCTURED result on the failure path too — a
      // partial Article 17 erasure now returns ok:false, so this is the
      // ONLY frame that could ever carry the new per-category failure
      // fields (contributions_failed, pages_failed, digest_failed,
      // pages_rebuild_failed, state_reset_failed, marker_cleared).
      //
      // HONEST SCOPE, so this comment does not claim more than the code
      // does: putting the fields on the wire does NOT by itself make them
      // reachable. TODAY NO CLIENT READS THEM. The shipping revoke handler
      // in src/public/app.js renders only `payload.message` on an `error`
      // frame (it reads `payload.result` on `done` only), and /next has no
      // revoke UI at all. So the fields are wire-visible — to curl, to the
      // docs' API contract, and to any future client — while the app still
      // shows just the summary string. That string is itself built from
      // every failure (revokeContributor's `problems` accumulator), so an
      // admin is not left uninformed; they are left without the machine-
      // readable breakdown.
      //
      // Closing the gap needs a one-line change in app.js's revoke SSE
      // error branch (render `payload.result.contributions_failed` etc.
      // when present). That file is not owned by this change; the field
      // forwarding is kept because it is free, correct, and the necessary
      // half of the fix.
      emit({ type: 'error', message: result.error || 'Revoke failed', result });
    } else {
      emit({ type: 'done', result });
    }
  } catch (err) {
    console.error('[sharedbrain revoke]', err.message);
    emit(errorFrame(err, 'admin'));
  } finally {
    // The people who sent changed (or may have): the page's cached list goes.
    forgetMembers(conn.id);
    releaseRegistry();
    res.end();
  }
});

// ── Invite-token utilities (no stored credential read or written) ────────

router.post('/parse-invite', gate, (req, res) => {
  try {
    const { token } = req.body || {};
    if (typeof token !== 'string') {
      return res.status(400).json({ error: 'token (string) is required' });
    }
    const metadata = decodeInviteToken(token);
    res.json({ valid: true, metadata });
  } catch (err) {
    res.status(400).json({ valid: false, error: err.message });
  }
});

// ── The early clash check (v3.65.3) ──────────────────────────────────────
//
// The wizard asks this at the FIRST step where the answer is knowable — join
// step 1 once the invite is read, create step 1 on Continue — instead of
// letting the person paste a token, pick domains and consent before /save
// refuses. It runs the SAME connectionClash() saveSharedBrain() runs, so the
// early answer and the late one cannot disagree.
//
// Reads ONLY the five public fields a clash is decided on; the body carries no
// credential and none is read. Local, cheap, no network. Answers 200 either
// way — a clash is an answer, not a failure — and 400 only for a body that
// does not name a brain at all.
router.post('/check-clash', gate, (req, res) => {
  try {
    const b = req.body || {};
    const str = (v) => (typeof v === 'string' ? v : '');
    const candidate = {
      storage_type: str(b.storage_type) || 'github',
      github_repo_owner: str(b.github_repo_owner),
      github_repo_name: str(b.github_repo_name),
      shared_domain: str(b.shared_domain),
      shared_brain_slug: str(b.shared_brain_slug),
    };
    if (!candidate.shared_domain && !candidate.shared_brain_slug) {
      return res.status(400).json({ error: 'shared_domain or shared_brain_slug is required' });
    }
    const refusal = connectionClash(candidate, getSharedBrains(), null);
    if (!refusal) return res.json({ ok: true });
    res.json({
      ok: false,
      kind: refusal.kind,
      label: typeof refusal.clash.label === 'string' ? refusal.clash.label : '',
      mirror: typeof refusal.clash.shared_brain_slug === 'string' ? 'shared-' + refusal.clash.shared_brain_slug : '',
      error: refusal.message,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// v3.0.5 (Phase 4.1): the admin token that gates contributor revocation.
// Generated at brain setup, shown ONCE (like the invite token), stored on
// the admin's connection at save. Prefix makes it recognisable in a
// password manager; 20 random bytes ≈ 160 bits of entropy.
export function generateAdminToken() {
  return 'sbat_' + randomBytes(20).toString('hex');
}

router.post('/generate-invite', gate, (req, res) => {
  try {
    const { repo, name, shared_domain, branch, storage_type, data_handling_terms } = req.body || {};
    const token = encodeInviteToken({ repo, name, shared_domain, branch, storage_type, data_handling_terms });
    // v3.0.5: a fresh admin token rides along for the admin wizard. The
    // invite token is DETERMINISTIC (same metadata → same token, safe to
    // re-display later); the admin token is random and independent — it is
    // NOT embedded in the invite token and never reaches contributors.
    res.json({ token, admin_token: generateAdminToken() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ── Member directory (v3.0.5, Phase 4.3) ─────────────────────────────────
//
// Everyone who has ever contributed to this brain — the admin needs a
// fellow_id to revoke, and it was previously undiscoverable from the UI.
// Read-only. Identity is storage-path-derived (same trust rule as
// synthesis); display names are informational.

// ── The members, cached per Shared Brain (Team's brain, B-21 / T-S3) ──────
//
// listMembers reads EVERY contribution file from GitHub (one call per
// submission), so a page that re-read it on every visit and after every
// action cost O(submissions) calls each time. The page now asks with
// `?cached=1` and gets the last list THIS SERVER read for that connection,
// with `cached_at` (when it was read) so the screen says "as of ‹age›" —
// never a silent stale answer. The cache is memory only (nothing written),
// one entry per connection, and an entry is used only while the
// connection's own timestamps are the ones it was read under: a push, a
// pull or a Combine moves one of them, so the next cached read re-reads
// GitHub. A revoke forgets the entry outright. A request WITHOUT
// `?cached=1` (the token check, the admin's revoke picker) always reads
// GitHub, exactly as before, and refreshes the entry.
const membersCache = new Map();
// Fix round A (audit M1): an entry also EXPIRES. Another member's send moves
// none of this computer's timestamps, so without an age limit a cached list
// could say "nothing new to combine" for ever. Past this age a cached read
// re-reads GitHub; the page re-asks on every mount and dates what it draws.
// The view's PEOPLE_FRESH_MS (views/team/model.js) is the same figure.
export const MEMBERS_CACHE_TTL_MS = 10 * 60 * 1000;
function membersSignature(conn) {
  return [conn.last_push_at, conn.last_pull_at, conn.last_synthesis_at, conn.last_contribution_at]
    .map((v) => (typeof v === 'string' ? v : '')).join('|');
}
export function forgetMembers(id) { membersCache.delete(id); }
export function __membersCacheSize() { return membersCache.size; }
/** Test seam (fix round A): age an entry by `ms`, so a suite can prove the TTL. */
export function __ageMembers(id, ms) {
  const hit = membersCache.get(id);
  if (hit) hit.at = new Date(Date.parse(hit.at) - ms).toISOString();
}

// ── The GitHub token's verdict rides the SAME read (V-3 a, owner 2026-12-03)
//
// A Shared Brain's page reads this route when it opens (the people list).
// Reading the contribution records IS a use of the stored GitHub token, so
// the answer also says what that read proved about the token, under the same
// cache and the same 10-minute TTL — one GitHub read answers both, and nothing
// is written. `token` is present only for a GitHub-backed connection:
//   { verdict: 'works', checked_at }         the read succeeded and found at
//                                            least one record
//   { verdict: 'inconclusive', checked_at }  the read succeeded but found no
//                                            record, so it cannot tell a
//                                            working token from one that lost
//                                            access (never claimed as works)
//   { verdict: 'rejected', checked_at }      GitHub refused the token (401/403)
//   { verdict: 'unreachable', checked_at }   the check could not run (offline,
//                                            rate limit, server error)
// `checked_at` is when GitHub was asked (a cached answer keeps the time of
// the read it came from). Nothing about the token itself is ever in it.
const TOKEN_REJECTED_TEXT = /SHARED_BRAIN_AUTH|SHARED_BRAIN_FORBIDDEN|SHARED_BRAIN_NOT_FOUND|bad credentials|\b401\b|\b403\b|\b404\b/i;
// v4.11.2 (audit A6, owner 2026-12-03 option b): "Token works" means the
// token can READ and SEND. The members read proves reading only, so the same
// page open also asks GET /repos/:owner/:repo ONCE — in the same burst, kept
// with the members entry for the same 10 minutes, never asked on a cache hit
// — and reads `permissions.push`. Local folders: no request.
//   { push: true|false }                        GitHub answered
//   { status: 401|403|404, push: null }         refused / no access
//   { error: 'network', push: null }            the request could not run
export const PUSH_CHECK_TIMEOUT_MS = 8000;
export async function repoPushReading(conn) {
  if (!conn || conn.storage_type !== 'github' || !conn.github_repo_owner || !conn.github_repo_name || !conn.github_pat) return null;
  const url = `${GITHUB_API}/repos/${encodeURIComponent(conn.github_repo_owner)}/${encodeURIComponent(conn.github_repo_name)}`;
  let r;
  try {
    r = await sharedBrainGithubFetch()(url, { method: 'GET', headers: githubReadHeaders({ token: conn.github_pat }), signal: AbortSignal.timeout(PUSH_CHECK_TIMEOUT_MS) });
  } catch { return { error: 'network', push: null }; }
  if (!r.ok) {
    // v4.11.2 fix round (audit M1): a rate limit is GitHub declining to
    // answer NOW, not a verdict on the token — 429, an exhausted primary limit
    // (x-ratelimit-remaining: 0) and a 403 whose message names a rate limit
    // (incl. the secondary limit) read "Can't check now", exactly as the
    // token check (validate-pat) and sharedbrain-token.js already read them.
    let said = '';
    try { const t = await r.text(); try { const b = JSON.parse(t); said = b && typeof b.message === 'string' ? b.message : ''; } catch { said = t || ''; } } catch { /* drained */ }
    const limited = r.status === 429 || rateLimitReading(r).exhausted || (r.status === 403 && /rate limit/i.test(said));
    return limited ? { error: 'rate-limited', push: null } : { status: r.status, push: null };
  }
  let body = null;
  try { body = await r.json(); } catch { return { error: 'network', push: null }; }
  const push = body && body.permissions && typeof body.permissions.push === 'boolean' ? body.permissions.push : null;
  if (push === null) return { error: 'shape', push: null };
  // L2 (2026-12-18): `push: true` is the PERSON's role; a fine-grained token
  // with Contents: Read-only reads true there. A connection that sends asks
  // git's own push door for the token (github-write-check.js).
  if (push === true && conn.read_only !== true) {
    const w = await tokenWrites({ owner: conn.github_repo_owner, repo: conn.github_repo_name, token: conn.github_pat, fetchImpl: sharedBrainGithubFetch(), timeoutMs: PUSH_CHECK_TIMEOUT_MS });
    return w === 'yes' ? { push: true } : w === 'no' ? { push: false } : { error: 'network', push: null };
  }
  return { push };
}

/** v4.20.0 (F66): what this read learned about the token is kept for Setup › GitHub access, so both say one thing. Never fails the read. */
async function noteTokenSeen(conn, push) {
  const repo = `${conn.github_repo_owner}/${conn.github_repo_name}`.toLowerCase();
  // One 403/404 is not kept as "no access" (AUDIT420-2 part 3): GitHub can
  // answer a moment late; Setup's own check asks twice before it says so.
  const said = push.status === 401 ? { refused: true }
    : typeof push.push === 'boolean' ? { repos: { [repo]: { opens: true, push: push.push } } } : null;
  if (said) { try { await keepSeen(conn.github_pat, said); } catch { /* asked again when the page opens */ } }
}

/** The token verdict from the members read AND the push reading. Pure.
 *  `read-only`: GitHub let the token read but not send. */
export function tokenVerdictWithPush(conn, outcome, push, at) {
  const base = membersTokenVerdict(conn, outcome, at);
  if (!base || !push) return base;
  if (push.status === 401 || push.status === 403 || push.status === 404) return { verdict: 'rejected', checked_at: at };
  if (base.verdict === 'rejected' || base.verdict === 'unreachable') return base;
  if (push.push === true) return { verdict: 'works', checked_at: at };
  // v4.11.2 fix round (audit M2): a READ-ONLY member's connection never
  // sends, so a token that can read but not send does everything this
  // connection does — "works", no notice.
  if (push.push === false) return { verdict: conn.read_only === true ? 'works' : 'read-only', checked_at: at };
  return { verdict: 'unreachable', checked_at: at };
}

export function membersTokenVerdict(conn, outcome, at) {
  if (!conn || conn.storage_type !== 'github') return undefined;
  if (outcome && outcome.ok === true) {
    return { verdict: Array.isArray(outcome.members) && outcome.members.length ? 'works' : 'inconclusive', checked_at: at };
  }
  const text = outcome && typeof outcome.error === 'string' ? outcome.error : '';
  let code = '';
  try { const u = toUserError(text, { area: 'sharedbrain' }); code = u && typeof u.code === 'string' ? u.code : ''; } catch { code = ''; }
  // v4.11.2 (audit A7): GitHub answers 404 for a repository the token can no
  // longer see (it hides private repositories), so `github-not-found` is the
  // token's access gone — "Token rejected", never "Can't check now".
  const rejected = code ? (code === 'github-token-rejected' || code === 'github-not-found') : TOKEN_REJECTED_TEXT.test(text);
  return { verdict: rejected ? 'rejected' : 'unreachable', checked_at: at };
}

router.get('/:id/members', gate, async (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;
  const wantCached = req.query && req.query.cached === '1' && !(req.query.surface === 'admin');
  const sig = membersSignature(conn);
  if (wantCached) {
    const hit = membersCache.get(conn.id);
    const young = hit && Number.isFinite(Date.parse(hit.at)) && Date.now() - Date.parse(hit.at) < MEMBERS_CACHE_TTL_MS;
    if (hit && hit.sig === sig && young) {
      // v4.11.2 fix round (audit M1): an entry whose PUSH reading failed
      // (rate limit, offline) keeps its members; the push alone is asked
      // again on the next read and kept once GitHub answers.
      // v4.12.0 (re-audit A-4): a re-ask is a new check — its verdict says
      // "checked" at the time it was asked, never the older members read.
      let checkedAt = hit.pushAt || hit.at;
      if (conn.storage_type === 'github' && hit.push && hit.push.push === null) {
        const again = await repoPushReading(conn);
        if (again) hit.push = again;
        checkedAt = new Date().toISOString();
        hit.pushAt = checkedAt;
      }
      const token = conn.storage_type === 'github' && hit.push !== undefined
        ? tokenVerdictWithPush(conn, { ok: true, members: hit.members }, hit.push, checkedAt)
        : membersTokenVerdict(conn, { ok: true, members: hit.members }, hit.at);
      return res.json({ members: hit.members, self_fellow_id: conn.fellow_id, cached_at: hit.at, ...(token ? { token } : {}) });
    }
  }
  try {
    const [result, push] = await Promise.all([listMembers(conn), repoPushReading(conn)]);
    if (push) await noteTokenSeen(conn, push);
    // Wave 3: the revoke picker (an ADMIN's screen) reads this route too, and
    // a dead token there needs the admin's next step. `?surface=admin` picks
    // that wording; anything else is the default (the res.json wrapper's
    // member wording). Allow-listed, so a query value can only ever select a
    // sentence that exists.
    const surface = req.query && req.query.surface === 'admin' ? 'admin' : null;
    const at = new Date().toISOString();
    const token = push ? tokenVerdictWithPush(conn, result, push, at) : membersTokenVerdict(conn, result, at);
    // v4.11.2 (audit A3): a FAILED read forgets the kept reading, so a later
    // `?cached=1` can never answer "works" from a read older than this failure.
    if (!result.ok) {
      membersCache.delete(conn.id);
      return res.status(502).json({ ...surfaced(result.error, surface), ...(token ? { token } : {}) });
    }
    // A REFUSED push reading (401/403/404: no access) forgets the entry. One
    // that only could not be read (rate limit, offline, odd shape) keeps the
    // members (audit M1); a cached read asks the push again (above).
    // v4.12.0 (re-audit A-3): only a REFUSAL (401/403/404) forgets; a 5xx is
    // GitHub failing to answer, kept like a rate limit or an offline read.
    if (push && push.push === null && (push.status === 401 || push.status === 403 || push.status === 404)) membersCache.delete(conn.id);
    else membersCache.set(conn.id, { sig, at, members: result.members, ...(push ? { push } : {}) });
    res.json({ members: result.members, self_fellow_id: conn.fellow_id, ...(wantCached ? { cached_at: at } : {}), ...(token ? { token } : {}) });
  } catch (err) {
    membersCache.delete(conn.id);
    const token = membersTokenVerdict(conn, { ok: false, error: err && err.message }, new Date().toISOString());
    res.status(500).json({ ...surfaced(err.message, req.query && req.query.surface === 'admin' ? 'admin' : null), ...(token ? { token } : {}) });
  }
});

// ── Admin-token provision / rotation (v3.0.5, Phase 4.1) ─────────────────
//
// ROTATES an existing admin token. It does NOT provision one, and that is the
// v3.43.0 change: from v3.0.5 to v3.42.0 this route had NO proof of possession
// whatsoever, so it was a mint-an-admin-token button for anyone who could
// reach localhost — including every plain contributor, whose connection card
// showed the affordance. Combined with GET /:id/members (which hands out every
// fellow_id) and POST /:id/revoke (which accepts the freshly minted token),
// a member could erase the cohort admin. That path was walked end to end in
// the v3.42.0 live run.
//
// The rule now: the CURRENT admin token must be supplied, in the same shape
// the revoke gate takes it (the `sbat_…` literal in the JSON body), and it is
// compared through the same adminTokenGate. A connection that stores no admin
// token — i.e. a plain contributor — is refused 403 `no_admin_token` and never
// receives one.
//
// COST, STATED RATHER THAN HIDDEN: the "(a) pre-v3.0.5 admin connections that
// have no admin_token yet" provisioning case this route used to serve is gone.
// It cannot be kept: a route that mints a token for any connection lacking one
// is exactly the hole, and nothing on this machine can tell a legacy admin
// from a contributor. v4.1.2: such an admin can no longer get one at all —
// re-running the wizard for a brain this computer is connected to is refused
// by connectionClash, and POST /save never adds an admin token to an existing
// connection (audit B3). The error message says that, and points at GitHub's
// collaborator settings, which are the real gate.

router.post('/:id/admin-token/rotate', gate, (req, res) => {
  const conn = loadConnectionOr404(req.params.id, res);
  if (!conn) return;

  const proof = adminTokenGate(conn, req.body && req.body.admin_token);
  if (!proof.ok) {
    // v4.1.2 (integration): the old sentences sent a pre-v3.0.5 admin, and an
    // admin who lost the token, to "re-run the brain-setup wizard" — which
    // connectionClash refuses for a brain this computer is already connected
    // to. The true answer: an admin token is made only when a Shared Brain is
    // created, nothing can add one later, and GitHub's own permissions decide
    // who can change the repository either way (audit B3).
    const error = proof.code === 'no_admin_token'
      ? 'This connection has no admin code, so there is nothing to rotate. Only this Shared Brain’s admin\'s ' +
        'connection stores one, made when the Shared Brain was created; The Curator can\'t add one to an ' +
        'existing connection, including one made before v3.0.5. Who can change the repository is still ' +
        'decided on GitHub, in the repository\'s Settings › Collaborators.'
      : proof.code === 'admin_token_required'
        ? 'The current admin code is required to rotate it. Paste the sbat_… code you were shown when ' +
          'this brain was set up (or at the last rotation).'
        : 'That is not this connection\'s admin code. Rotation needs the CURRENT code, and a lost admin ' +
          'code can\'t be reissued for this connection. Who can change the repository is still decided on ' +
          'GitHub, in the repository\'s Settings › Collaborators.';
    return res.status(403).json({ error, code: proof.code });
  }

  try {
    const token = generateAdminToken();
    // saveSharedBrain (not patch) — credential fields have a single audited
    // write path with full validation. `conn` is the FULL record here.
    saveSharedBrain({ ...conn, admin_token: token });
    res.json({ ok: true, admin_token: token, rotated: !!conn.admin_token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Replace token (v3.99.2) ──────────────────────────────────────────────
//
// Give an EXISTING GitHub connection a new GitHub token (personal access
// token) without leaving the brain: before this there was no way to replace a
// token GitHub had rejected (re-running the wizard for the same brain is
// refused by connectionClash). replaceSharedBrainToken() checks the token
// against the connection's own repository first and writes nothing unless it
// can do what this connection does; see its header for the role rules.
//
// POST, so server.js's cross-origin guard applies, and the token travels in
// the body, never in a URL. Refused while any wiki write, Shared Brain push,
// pull, synthesis or revoke is running, or an update is in progress (a token
// swapped in the middle of a push would change the credential that push is
// using). From that check to the answer the replace is itself a registered
// write, and push, pull, synthesis and revoke on THIS connection answer 409
// until it ends (tokenReplacing above): the entry check alone left the up to
// 30 s GitHub check open to a Push started meanwhile. The admin token is a
// different credential and is not touched; the route needs no admin proof
// because it grants nothing GitHub has not already granted to the token being
// saved.
//
// The token is never echoed: not in a success, not in an error (every detail
// is scrubbed of it), and this handler logs nothing.
// v4.20.0: Setup › GitHub access calls this too (routes/github-access.js), with the same protections.
export async function replaceConnectionToken(id, token) {
  if (!isUuid(id)) return { status: 400, body: { error: 'id must be a UUID' } };
  if (isUpdateInProgress() || hasActiveWrites()) {
    return conflictResponse('replace a Shared Brain token');
  }
  if (!token.trim()) {
    if (!getSharedBrainWithToken(id)) return { status: 404, body: { error: 'connection not found' } };
    return { status: 400, body: {
      error: SHAREDBRAIN_TOKEN_MESSAGES['sharedbrain-token-missing'],
      code: 'sharedbrain-token-missing',
    } };
  }
  const conn = getSharedBrainWithToken(id);
  if (!conn) return { status: 404, body: { error: 'connection not found' } };
  // Registered in the SAME synchronous turn as the entry check above, so
  // nothing can start between the two.
  const releaseRegistry = registerWrite(
    isSlug(conn.shared_brain_slug) ? `shared-${conn.shared_brain_slug}` : 'shared-brain', 'sharedbrain-token-replace');
  tokenReplacing.add(id);
  try {
    const out = await replaceSharedBrainToken(id, token);
    if (out === null) return { status: 404, body: { error: 'connection not found' } };
    if (!out.ok) return { status: out.status, body: out.body };
    return { status: 200, body: { ok: true, replaced: true, repo: out.repo } };
  } catch {
    // replaceSharedBrainToken answers every expected outcome itself; this is
    // a bug. Its message is not sent: it could in principle carry the token.
    return { status: 500, body: {
      error: SHAREDBRAIN_TOKEN_MESSAGES['sharedbrain-token-check-failed'],
      code: 'sharedbrain-token-check-failed',
    } };
  } finally {
    tokenReplacing.delete(id);
    releaseRegistry();
  }
}
router.post('/:id/token', gate, async (req, res) => {
  const out = await replaceConnectionToken(req.params.id, req.body && typeof req.body.token === 'string' ? req.body.token : '');
  res.status(out.status).json(out.body);
});

// ── Live PAT validation (server-proxy, Decision Q2) ──────────────────────
//
// Called by the wizard the moment the user pastes their PAT. The PAT
// travels from the browser to localhost:3333 only — never out to the
// network from the browser. The Curator server makes the one GitHub
// call needed to verify the PAT works on the specified repo with write
// access, returns a clean verdict, and forgets the PAT (we never persist
// here — persistence happens on /save after the user finishes the wizard).

// v4.1.2 (audit B5, B7): the wizard's token check had no timeout (a hung
// GitHub left "Checking…" up forever), read a rate-limited 403 as a rejected
// token, took any 20-400 characters (a token holding a newline made fetch
// throw a message that carried the whole token, which was echoed in the
// answer and to stderr), and carried no code. It now uses Replace token's
// shape, timeout and rate-limit reading (sharedbrain-token.js) and the same
// fetch seam (CURATOR_TEST_GITHUB_API), answers with a `code` on every
// refusal, and never puts the token in an answer or a log. The verdicts the
// wizard reads (valid, hasWriteAccess, repoFullName, message) and the three
// sentences for 401/403, 404 and other statuses are unchanged. The codes are
// `sharedbrain-pat-*`, NOT the Replace-token catalogue codes: those name
// sentences ("Nothing was changed ... the new token") this check does not say.
const VALIDATE_PAT_SHAPE = /^[A-Za-z0-9_-]{20,400}$/;
let validatePatTimeoutMs = 30000;

function scrubToken(text, pat) {
  let out = sanitizeDetail(String(text ?? ''));
  if (pat) out = out.split(pat).join('***');
  return out.slice(0, 600);
}

router.post('/validate-pat', gate, async (req, res) => {
  const { repo, pat } = req.body || {};
  try {
    if (typeof repo !== 'string' || !isValidRepo(repo)) {
      return res.status(400).json({ error: 'repo must be "owner/name"', code: 'sharedbrain-pat-repo-invalid' });
    }
    if (typeof pat !== 'string' || pat.length < 20 || pat.length > 400) {
      return res.status(400).json({ error: 'pat is required (fine-grained PAT, 20-400 chars)', code: 'sharedbrain-pat-invalid' });
    }
    if (!VALIDATE_PAT_SHAPE.test(pat)) {
      return res.status(400).json({
        valid: false,
        hasWriteAccess: false,
        error: 'That doesn’t look like a GitHub token. Copy the whole token from GitHub (it starts with ' +
               'ghp_ or github_pat_) and paste it again.',
        code: 'sharedbrain-pat-invalid',
      });
    }

    // Step 1: Authenticate via GET /repos/:owner/:repo
    const [owner, name] = repo.split('/');
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${pat}`,
      'User-Agent': 'the-curator-sharedbrain-validator',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
    let r;
    try {
      r = await sharedBrainGithubFetch()(url, { method: 'GET', headers, signal: AbortSignal.timeout(validatePatTimeoutMs) });
    } catch (err) {
      const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
      console.error('[sharedbrain validate-pat]', scrubToken(err && err.message, pat));
      return res.status(502).json({
        valid: false,
        hasWriteAccess: false,
        error: timedOut
          ? 'GitHub did not answer in time, so the token could not be checked. Check your internet connection and press Check token again.'
          : 'The Curator couldn’t reach GitHub to check the token. Check your internet connection and press Check token again.',
        code: timedOut ? 'sharedbrain-pat-check-timeout' : 'sharedbrain-pat-check-offline',
      });
    }

    let body = null;
    try { body = await r.json(); } catch { body = null; }
    const ghSaid = body && typeof body.message === 'string' ? body.message : '';

    const limited = r.status === 429 || rateLimitReading(r).exhausted ||
      (r.status === 403 && /rate limit/i.test(ghSaid));
    if (limited) {
      return res.json({
        valid: false,
        hasWriteAccess: false,
        error: 'GitHub is limiting requests right now, so the token couldn’t be checked. Nothing is wrong with ' +
               'the token as far as this check knows. Wait a few minutes, then press Check token again.',
        code: 'sharedbrain-pat-rate-limited',
      });
    }
    if (r.status === 401 || r.status === 403) {
      return res.json({
        valid: false,
        hasWriteAccess: false,
        error: 'GitHub rejected the token (401/403). Check that the token is pasted correctly, and that you have ' +
               'ACCEPTED the collaborator invitation — GitHub emails it when the admin adds you, and the token is ' +
               'rejected until you click Accept. Then re-paste the token here.',
        code: 'sharedbrain-pat-rejected',
      });
    }
    if (r.status === 404) {
      return res.json({
        valid: false,
        hasWriteAccess: false,
        error: 'Repository not found, or your token does not have access. The most common cause: the collaborator ' +
               'invitation email was never accepted (check your inbox/spam for "[GitHub]"). Otherwise ask the admin ' +
               'to confirm the repo name and re-send the invitation.',
        code: 'sharedbrain-pat-no-access',
      });
    }
    if (!r.ok) {
      return res.json({
        valid: false,
        hasWriteAccess: false,
        error: `GitHub returned ${r.status} — try again in a moment.`,
        code: 'sharedbrain-pat-check-failed',
      });
    }

    // Step 2: Determine write access. GitHub returns `permissions.push` on
    // authenticated repo lookups; true means the token has write access.
    if (!body || typeof body !== 'object') body = {};
    let hasWriteAccess = !!(body && body.permissions && body.permissions.push);
    // L2 (2026-12-18): `permissions.push` is the PERSON's role; a fine-grained
    // token with Contents: Read-only reads true there. git's own push door
    // decides for the token (github-write-check.js); no clear answer is
    // "could not check, try again", never write access.
    if (hasWriteAccess) {
      const w = await tokenWrites({ owner, repo: name, token: pat, fetchImpl: sharedBrainGithubFetch(), timeoutMs: validatePatTimeoutMs });
      if (w === 'unknown') {
        return res.json({
          valid: false,
          hasWriteAccess: false,
          error: 'GitHub gave no clear answer about whether this token may write to the repository, so it could not be ' +
                 'checked. Check your internet connection and press Check token again.',
          code: 'sharedbrain-pat-check-failed',
        });
      }
      hasWriteAccess = w === 'yes';
    }

    res.json({
      valid: true,
      hasWriteAccess,
      repoFullName: body.full_name || repo,
      isPrivate: !!body.private,
      defaultBranch: body.default_branch || 'main',
      // Helpful diagnostic that does NOT leak the token: tells the user
      // what their token currently sees on the repo. A non-write token
      // returns valid:true + hasWriteAccess:false so the wizard can
      // show the "go fix your token scopes" hint.
      message: hasWriteAccess
        ? 'GitHub token is valid and has write access.'
        : 'GitHub token works but is read-only. You can connect as a read-only member (Get updates only) — ' +
          'to contribute, re-create the token with Contents: Read and write.',
    });
  } catch (err) {
    // Never include the PAT in the response or the log.
    const detail = scrubToken(err && err.message, typeof pat === 'string' ? pat : '');
    console.error('[sharedbrain validate-pat]', detail);
    res.status(500).json({
      valid: false,
      error: `Could not reach GitHub: ${detail}`,
      code: 'sharedbrain-pat-check-failed',
    });
  }
});

export default router;

// Exposed for the battle test only.
export const __testing = {
  encodeInviteToken,
  decodeInviteToken,
  INVITE_VERSION,
  INVITE_PREFIX,
  INVITE_STORAGE_TYPE,
  computeUnskipPatch,
  generateAdminToken,
  adminTokenGate,
  setValidatePatTimeoutMs: (ms) => { validatePatTimeoutMs = ms; },
  errorFrame, // wave 3: the revoke catch's surface (a throw there is rare; the suite drives it directly)
};

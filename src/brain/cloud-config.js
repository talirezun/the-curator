/**
 * src/brain/cloud-config.js — v4.21.0 (Phone & web): what this person's
 * Cloudflare server is, and the one secret the app keeps for it.
 *
 * FOUR RECORDS, four places, one writer each:
 *
 *   1. The SETTINGS (no secret): set up or not, the worker's name, its
 *      address, the Cloudflare account and storage ids, the ticked domains,
 *      the last deploy and the deployed version. SYNCED with Backup, as
 *      `<domains>/.curator/cloud/<install-id>.json`: one file per computer
 *      (one writer per FILE, like `.curator/computers`), and the NEWEST file
 *      (by `at`) is the answer. Why synced: the index is rebuilt after each
 *      Backup by ANY computer on v4.21 (cloud-publish.js), and every computer's
 *      Home shows the server, so each must know whether Phone & web is on and
 *      which domains it may publish. Why one file per computer: two computers
 *      never write the same file, so Backup's merge never meets a conflict in
 *      it, and a stale computer's older file simply loses to the newer one.
 *      A removal is a newer file that says `on: false`.
 *   2. The ADMIN SECRET: `getCloudAdminSecretPath()` (user data, 0600, atomic,
 *      in the startup sweep). THIS COMPUTER ONLY, never synced: the server
 *      trusts it for pairing codes, sign-out and a new GitHub token. The
 *      settings name the computer that holds it (`adminOn`).
 *   3. The CLOUDFLARE TOKEN (v4.24.0), only when the person lets this computer
 *      keep it: `getCloudTokenPath()` (user data, 0600, atomic, in the startup
 *      sweep), THIS COMPUTER ONLY. With it an update of the server is one
 *      press. It is in no settings file, answer, log or address; the settings
 *      name only the computer that keeps it (`updatesOn`), so another one can
 *      say where the one press is.
 *   4. What this computer last PUBLISHED (`getCloudPublishedPath()`, no
 *      secret, this computer only): written by cloud-publish.js through
 *      recordPublished(); Home's map reads it through cloudNodeState().
 *
 * The GitHub read token of Phone & web is NOT kept here. It is a row of
 * Setup › GitHub access, saved in `.curator-config.json` under
 * PHONE_TOKEN_FIELD (written by config.js through github-access.js, WP5);
 * this module only READS it, for the deploy, and never returns it to a route.
 *
 * A file of ours that exists but cannot be read is never overwritten: every
 * write refuses with code `config_unreadable` (the rule of config.js).
 * No stdout (the MCP imports brain modules).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { writeFileAtomicSync } from './atomic-write.js';
import { getDomainsDir } from './config.js';
import { getCloudAdminSecretPath, getCloudTokenPath, getCloudPublishedPath, getCloudRemoveLeftPath, getCuratorConfigFile, cloudSettingsDir } from './paths.js';
import { installId } from './working-state.js';

/** The key of `.curator-config.json` that holds the Phone & web GitHub read token (the GitHub access row "Phone & web"). */
export const PHONE_TOKEN_FIELD = 'cloudReadToken';

const FORMAT = 1;
const WORKER_RE = /^curator-[a-f0-9]{6}$/;
const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ID_RE = /^[a-f0-9]{32}$/;
const DOMAIN_RE = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
const INSTALL_RE = /^[0-9a-f]{4,16}$/;

/** A write refused because one of the files it would replace cannot be read. */
export class CloudConfigUnreadableError extends Error {
  constructor(what) {
    super(`${what} could not be read, so nothing was saved: saving now would have erased what is in it. Fix the file, or move it out of the way, and try again.`);
    this.name = 'CloudConfigUnreadableError';
    this.code = 'config_unreadable';
  }
}

// ── Reading ─────────────────────────────────────────────────────────────

/** { state: 'absent' | 'ok' | 'damaged', value } — never throws. */
function readJsonFile(file) {
  if (!file || !existsSync(file)) return { state: 'absent', value: null };
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return { state: 'damaged', value: null }; }
  if (!text.trim()) return { state: 'absent', value: null };
  try {
    const v = JSON.parse(text.replace(/^\uFEFF/, ''));
    return v && typeof v === 'object' && !Array.isArray(v) ? { state: 'ok', value: v } : { state: 'damaged', value: null };
  } catch { return { state: 'damaged', value: null }; }
}

/** The address of a worker on a workers.dev subdomain. Pure. */
export function addressOf(worker, subdomain) {
  return WORKER_RE.test(String(worker)) && SUBDOMAIN_RE.test(String(subdomain)) ? `https://${worker}.${subdomain}.workers.dev/mcp` : null;
}

/** One settings record as kept, field by field; anything else is dropped. Pure. → record | null */
export function cleanSettings(v) {
  if (!v || typeof v !== 'object' || v.v !== FORMAT || typeof v.at !== 'string' || !Number.isFinite(Date.parse(v.at))) return null;
  const by = INSTALL_RE.test(String(v.by)) ? v.by : null;
  // A removal names the server it removed (v4.21.0, AUDIT421 I3), so a change made on another
  // computer before the removal reached it (a later `at`) can never bring that server back.
  if (v.on !== true) return { v: FORMAT, at: v.at, by, on: false, ...(WORKER_RE.test(String(v.worker)) ? { worker: v.worker } : {}) };
  if (!WORKER_RE.test(String(v.worker)) || !SUBDOMAIN_RE.test(String(v.subdomain)) || !ID_RE.test(String(v.accountId))) return null;
  return {
    v: FORMAT, at: v.at, by, on: true,
    worker: v.worker, subdomain: v.subdomain, address: addressOf(v.worker, v.subdomain), accountId: v.accountId,
    kvId: ID_RE.test(String(v.kvId)) ? v.kvId : null,
    domains: Array.isArray(v.domains) ? [...new Set(v.domains.filter((d) => typeof d === 'string' && DOMAIN_RE.test(d) && !d.startsWith('shared-')))].sort() : [],
    deployedAt: typeof v.deployedAt === 'string' && Number.isFinite(Date.parse(v.deployedAt)) ? v.deployedAt : null,
    deployedVersion: typeof v.deployedVersion === 'string' && v.deployedVersion.length <= 40 ? v.deployedVersion : null,
    migrationTag: typeof v.migrationTag === 'string' && v.migrationTag.length <= 40 ? v.migrationTag : null,
    adminOn: INSTALL_RE.test(String(v.adminOn)) ? v.adminOn : null,
    updatesOn: INSTALL_RE.test(String(v.updatesOn)) ? v.updatesOn : null,   // which computer keeps the Cloudflare token, never the token
  };
}

/** Every computer's readable record. */
function allSettings(domainsDir) {
  const dir = cloudSettingsDir(domainsDir);
  let names = [];
  try { names = dir && existsSync(dir) ? readdirSync(dir).filter((n) => /^[0-9a-f]{4,16}\.json$/.test(n)) : []; } catch { names = []; }
  const read = names.sort().map((n) => { const r = readJsonFile(path.join(dir, n)); return r.state === 'ok' ? cleanSettings(r.value) : null; });
  return Object.assign(read.filter(Boolean), { damaged: read.includes(null) });
}
/** A server named by any removal is gone, whatever a record written later says of it. */
const removedServers = (all) => new Set(all.filter((c) => !c.on && c.worker).map((c) => c.worker));

function settingsFileOf(dir, id) { return dir && INSTALL_RE.test(String(id)) ? path.join(dir, `${id}.json`) : null; }

/**
 * The Phone & web settings: the newest record of every computer's file, or
 * null when none exists. A damaged file of another computer is skipped (read
 * only); `ownDamaged` says whether THIS computer's own file is damaged.
 */
export function readCloudSettings({ domainsDir = getDomainsDir() } = {}) {
  let best = null;
  const all = allSettings(domainsDir);
  const removed = removedServers(all);
  for (const c of all) {
    if (c.on && removed.has(c.worker)) continue;
    if (!best || Date.parse(c.at) > Date.parse(best.at) || (Date.parse(c.at) === Date.parse(best.at) && String(c.by) > String(best.by))) best = c;
  }
  return best;
}

/** True when a file this module would write cannot be read (so nothing may be saved). */
export function cloudConfigUnreadable({ domainsDir = getDomainsDir() } = {}) {
  if (readJsonFile(settingsFileOf(cloudSettingsDir(domainsDir), installId())).state === 'damaged') return true;
  if (readJsonFile(getCloudAdminSecretPath()).state === 'damaged') return true;
  return readJsonFile(getCuratorConfigFile()).state === 'damaged';
}

// ── Writing the settings ────────────────────────────────────────────────

/**
 * Write THIS computer's settings file. `fields` = the record without v/at/by.
 * Throws CloudConfigUnreadableError when this computer's file is damaged, and
 * an Error when there is no domains folder or no install id.
 */
export function writeCloudSettings(fields, { domainsDir = getDomainsDir(), now = Date.now() } = {}) {
  const id = installId();
  const file = settingsFileOf(cloudSettingsDir(domainsDir), id);
  if (!file) throw new Error('Claude & ChatGPT settings need a knowledge folder and this computer’s id.');
  if (readJsonFile(file).state === 'damaged') throw new CloudConfigUnreadableError('The Claude & ChatGPT settings');
  // Never older than the newest record: a computer whose clock runs behind must still win with its own change.
  const newest = readCloudSettings({ domainsDir });
  const at = new Date(Math.max(now, newest ? Date.parse(newest.at) + 1 : 0)).toISOString();
  const rec = cleanSettings({ ...fields, v: FORMAT, at, by: id });
  if (!rec) throw new Error('Claude & ChatGPT settings were not complete, so nothing was saved.');
  const { address, ...kept } = rec;   // the address is derived on read, never stored twice
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify(kept, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  return readCloudSettings({ domainsDir });
}

/** Change the ticked domains of a server that is set up. → the settings */
export function setCloudDomains(domains, o = {}) {
  const s = readCloudSettings(o);
  if (!s || !s.on) throw Object.assign(new Error('Claude & ChatGPT is not set up.'), { code: 'not-set-up' });
  return writeCloudSettings({ ...s, domains }, o);
}

/** Record that Phone & web is off (a newer file wins over every computer's older one). `worker`: the server removed. */
export function writeCloudRemoved(o = {}) {
  const s = readCloudSettings(o);
  return writeCloudSettings({ on: false, ...(s && s.on ? { worker: s.worker } : {}) }, o);
}

// ── A removal not finished (this computer only) ─────────────────────────
//
// v4.21.0 (AUDIT421 I2): when Remove deleted the server and its storage but
// not the hidden index branch (offline, a Backup running), Phone & web is off
// everywhere, and THIS computer keeps a note of what is left, so Remove can be
// pressed again and finish it (no Cloudflare token needed: the server is gone).

/** Note what Remove left: ['branch']. */
export function markRemoveLeft(parts) {
  const left = (Array.isArray(parts) ? parts : []).filter((p) => p === 'branch');
  if (!left.length) { clearRemoveLeft(); return; }
  mkdirSync(path.dirname(getCloudRemoveLeftPath()), { recursive: true });
  writeFileAtomicSync(getCloudRemoveLeftPath(), JSON.stringify({ v: FORMAT, left, at: new Date().toISOString() }) + '\n', { encoding: 'utf8', mode: 0o600 });
}
/** → ['branch'] | null */
export function readRemoveLeft() {
  const r = readJsonFile(getCloudRemoveLeftPath());
  if (r.state !== 'ok' || r.value.v !== FORMAT || !Array.isArray(r.value.left)) return null;
  const left = r.value.left.filter((p) => p === 'branch');
  return left.length ? left : null;
}
export function clearRemoveLeft() {
  try { rmSync(getCloudRemoveLeftPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── The admin secret (this computer only) ───────────────────────────────

/** → { worker, secret } | null. INTERNAL to the app's server side: never sent to a page. */
export function readAdminSecret(worker) {
  const r = readJsonFile(getCloudAdminSecretPath());
  const v = r.value;
  if (r.state !== 'ok' || v.v !== FORMAT || !WORKER_RE.test(String(v.worker)) || typeof v.secret !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(v.secret)) return null;
  if (worker && v.worker !== worker) return null;
  return { worker: v.worker, secret: v.secret, ...(v.fresh === true ? { fresh: true } : {}) };
}

/**
 * A new admin secret for `worker`, kept 0600 atomically. → the secret (for the deploy that sends it to Cloudflare).
 * `fresh`: the server has not accepted it yet (v4.23.0: Cloudflare may still be switching over), until settleAdminSecret().
 */
export function makeAdminSecret(worker, { fresh = false } = {}) {
  if (!WORKER_RE.test(String(worker))) throw new Error('Not a Claude & ChatGPT server name.');
  const file = getCloudAdminSecretPath();
  if (readJsonFile(file).state === 'damaged') throw new CloudConfigUnreadableError('The Claude & ChatGPT admin file');
  const secret = randomBytes(32).toString('base64url');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ v: FORMAT, worker, secret, ...(fresh ? { fresh: true } : {}) }) + '\n', { encoding: 'utf8', mode: 0o600 });
  return secret;
}

/** The server accepted this key. Only while the file still holds it: a Remove may have forgotten it meanwhile. */
export function settleAdminSecret({ worker, secret }) {
  const now = readAdminSecret(worker);
  if (!now || !now.fresh || now.secret !== secret) return;
  writeFileAtomicSync(getCloudAdminSecretPath(), JSON.stringify({ v: FORMAT, worker, secret }) + '\n', { encoding: 'utf8', mode: 0o600 });
}

/** Forget the admin secret (Remove). Never throws. */
export function clearAdminSecret() {
  try { rmSync(getCloudAdminSecretPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── The Cloudflare token (this computer only, only with the person's yes) ──

/** What one looks like: 40 characters, newer ones carry a prefix. The ONE rule of its shape on this side. Pure. */
export function cfTokenShape(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{30,200}$/.test(v.trim());
}

/** Keep it for the updates of `worker`. The one before it is replaced; a file nobody can read holds nothing worth keeping. */
export function keepCfToken({ worker, accountId, token, now = Date.now() }) {
  if (!WORKER_RE.test(String(worker)) || !ID_RE.test(String(accountId)) || !cfTokenShape(token)) throw new Error('Not a Cloudflare token for a Claude & ChatGPT server.');
  const file = getCloudTokenPath();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ v: FORMAT, worker, accountId, token: token.trim(), since: new Date(now).toISOString() }) + '\n', { encoding: 'utf8', mode: 0o600 });
}
function keptToken() {
  const r = readJsonFile(getCloudTokenPath());
  const v = r.value;
  return r.state === 'ok' && v.v === FORMAT && WORKER_RE.test(String(v.worker)) && ID_RE.test(String(v.accountId)) && cfTokenShape(v.token) ? v : null;
}
/** → { token, accountId } | null; `accountId`: the account it was kept for, never the synced record's word. INTERNAL to the deploy: never sent to a page. */
export function readCfToken(worker) { const v = keptToken(); return v && v.worker === worker ? { token: v.token, accountId: v.accountId } : null; }
/** What a page may know: { since } | null. */
export function cfTokenKept(worker) {
  const v = keptToken();
  return v && v.worker === worker ? { since: typeof v.since === 'string' && Number.isFinite(Date.parse(v.since)) ? v.since : null } : null;
}
/** Delete it here. → true when no such file is left (a caller never says "deleted" on a false). Never throws. */
export function clearCfToken() {
  try { rmSync(getCloudTokenPath(), { force: true }); } catch { /* said by the answer */ }
  return !existsSync(getCloudTokenPath());
}
/**
 * A token whose server is gone, or is not the one the settings name (removed, or set up again elsewhere), is shown on no
 * page and has no use left: it does not stay behind. Only when every settings record could be read: a damaged one may be the newest.
 */
export function dropStaleCfToken({ domainsDir = getDomainsDir() } = {}) {
  const v = keptToken();
  if (!v) return;
  const all = allSettings(domainsDir);
  const s = all.damaged ? null : readCloudSettings({ domainsDir });
  if (s && !(s.on && s.worker === v.worker)) clearCfToken();
}

// ── The GitHub read token (read only; the row lives in GitHub access) ──

/** → { ok: true, token } | { ok: false, reason: 'no-token' | 'unreadable' }. The token never leaves the server side. */
export function readPhoneToken() {
  const r = readJsonFile(getCuratorConfigFile());
  if (r.state === 'damaged') return { ok: false, reason: 'unreadable' };
  const v = r.value && typeof r.value[PHONE_TOKEN_FIELD] === 'string' ? r.value[PHONE_TOKEN_FIELD].trim() : '';
  return v.length >= 20 ? { ok: true, token: v } : { ok: false, reason: 'no-token' };
}

// ── What was published ──────────────────────────────────────────────────

/** cloud-publish.js, after it pushed `curator-cloud`: `asOf` = the backup's time, `commit` = the index commit. */
export function recordPublished({ asOf, commit = null, computer = null, domains = null, source = null } = {}) {
  if (typeof asOf !== 'string' || !Number.isFinite(Date.parse(asOf))) throw new Error('recordPublished needs the backup time.');
  const rec = { v: FORMAT, asOf: new Date(Date.parse(asOf)).toISOString(),
    commit: typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit) ? commit : null,
    computer: typeof computer === 'string' ? computer.slice(0, 80) : null,
    // v4.21.0: which domains the index holds, so a press can tell an index that is missing or holds
    // other domains than the ticked ones (cloud-publish.js publishIfBehind). null: not known.
    domains: Array.isArray(domains) ? domains.filter((d) => typeof d === 'string').slice(0, 500).sort() : null,
    // v4.22.0: the backup commit the index was built from: a press sends it again only when GitHub's notes are newer.
    source: typeof source === 'string' && /^[0-9a-f]{40,64}$/.test(source) ? source : null };
  mkdirSync(path.dirname(getCloudPublishedPath()), { recursive: true });
  writeFileAtomicSync(getCloudPublishedPath(), JSON.stringify(rec) + '\n', { encoding: 'utf8', mode: 0o600 });
  return rec;
}

/** → { asOf, commit, computer, domains, source } | null */
export function readPublished() {
  const r = readJsonFile(getCloudPublishedPath());
  if (r.state !== 'ok' || r.value.v !== FORMAT || !Number.isFinite(Date.parse(r.value.asOf))) return null;
  return { asOf: r.value.asOf, commit: r.value.commit || null, computer: r.value.computer || null,
    domains: Array.isArray(r.value.domains) ? r.value.domains.filter((d) => typeof d === 'string') : null,
    source: typeof r.value.source === 'string' ? r.value.source : null };
}

/** Forget what was published (Remove). Never throws. */
export function clearPublished() {
  try { rmSync(getCloudPublishedPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── The two answers the rest of the app reads ───────────────────────────

/** Should a Backup on this computer publish the index? Files only, never a request. */
export function cloudPublishEnabled(o = {}) {
  const s = readCloudSettings(o);
  return !!(s && s.on && s.domains.length);
}

/** Home's map: { setUp, address, asOfBackup }. Files only, never a request, never a secret. */
export function cloudNodeState(o = {}) {
  const s = readCloudSettings(o);
  if (!s || !s.on) return { setUp: false, address: null, asOfBackup: null };
  const p = readPublished();
  return { setUp: true, address: s.address, asOfBackup: p ? p.asOf : null };
}

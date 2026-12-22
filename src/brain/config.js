/**
 * Persistent app configuration — stored in .curator-config.json in the user-data
 * directory (see src/brain/paths.js; the project root for a repo install).
 * Priority order for domainsPath:
 *   1. --domains-path, when this process was launched with it (MCP only —
 *      installed by mcp/server.js via setCliDomainsDir; see that function)
 *   2. .curator-config.json  (set via UI)
 *   3. DOMAINS_PATH env var  (set in .env)
 *   4. <user-data dir>/domains (default — see src/brain/paths.js)
 *
 * (Two TEST-ONLY seams sit above all of these — see getDomainsDir.)
 */
import { cleanComputerName } from './computer-name-rule.js';  // a leaf: no imports
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { writeFileAtomicSync } from './atomic-write.js';
import { getCuratorConfigFile, getDefaultDomainsDir, getPlatform } from './paths.js';
import { assertWindowsAppKnowledgeFolder } from './knowledge-folder-path.js';

// v3.1.0+: these resolve through paths.js instead of this file's own location.
// In a repo install getUserDataDir() === APP_ROOT, so both are byte-identical
// to the previous `path.join(PROJECT_ROOT, …)`. In a (future) packaged .app
// they move to ~/Library/Application Support/The Curator, which is writable.
//
// Resolved PER CALL, not snapshotted into a const at module load. A snapshot
// would be taken at import time and would silently defeat paths.js's test seams
// (__setUserDataDirOverride / CURATOR_TEST_USER_DATA_DIR) for any test that
// imports this module before setting them — which would mean the test reading
// and WRITING the developer's real .curator-config.json.
const configFile = () => getCuratorConfigFile();

// ── Damaged settings files (v4.1.2) ─────────────────────────────────────────
//
// THE RULE, for .curator-config.json here and .sharedbrain-config.json in
// sharedbrain-config.js (which imports these helpers, so the two files cannot
// drift apart):
//
//   • MISSING (ENOENT), or present but EMPTY / whitespace-only: exactly as
//     before — reads answer "nothing configured" and the first write creates
//     the file. An empty file holds no bytes worth keeping, and refusing every
//     write over it would strand a user for nothing.
//   • DAMAGED — present, but not readable (EACCES, EISDIR, EBUSY …), not JSON,
//     or JSON of the wrong shape (`null`, an array, a number; for the Shared
//     Brain file, no `connections` array): reads still answer "nothing
//     configured" (they must never throw — this module is imported by the MCP
//     server and by the app's start), but
//       1. a byte-for-byte copy is kept beside it, ONCE per distinct content,
//          as `<file>.unreadable-<sha256:12>` (0600, atomic, in the user-data
//          dir — never under domains/, so Sync never sees it);
//       2. stderr gets ONE line per distinct content per process (never
//          stdout: the MCP's stdout is its protocol channel);
//       3. EVERY write is refused at the module's single writer (writeRaw)
//          with a ConfigFileUnreadableError, code `config_unreadable`, whose
//          message names the file and the copy by basename only;
//       4. the damaged file is never touched — a hand-edit typo stays a
//          one-comma fix. Setting it aside is a separate, explicit act
//          (setAsideDamagedConfig / setAsideDamagedSharedBrainConfig).
//
// Before v4.1.2 readRaw() answered `{}` for an unparseable file and the next
// ordinary write — dismissing the setup guide was enough — replaced it, taking
// every API key, the knowledge-folder pointer and the GitHub read token with
// it (audit O2; B2 is the same class for every Shared Brain token).
// The GitHub token's writer and setContextWindowSettings already refused; this makes
// the refusal the rule at the chokepoint rather than a property of two writers.

/** A write refused because the settings file on disk could not be read. */
export class ConfigFileUnreadableError extends Error {
  constructor(file, backup, what) {
    super(`${what} (${file}) could not be read, so nothing was saved: saving now would have erased `
      + `everything in it. ${backup ? `A copy of it is kept beside it as ${backup}. ` : ''}`
      + 'Fix the file, or move it out of the way, and try again.');
    this.name = 'ConfigFileUnreadableError';
    this.code = 'config_unreadable';
    this.file = file;
    this.backup = backup;
  }
}

const _reportedDamage = new Set();

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// The ONE physical writer in this module: 0600, atomic. writeRaw and the
// damaged-file copy both go through it (scripts/test-selected-model.js pins
// that this module has exactly one).
function writePrivateFileAtomic(file, content) {
  writeFileAtomicSync(file, content, { mode: 0o600 });
}

function backupNameFor(file, sha) {
  return `${path.basename(file)}.unreadable-${sha.slice(0, 12)}`;
}

/**
 * Keep the damaged bytes. Idempotent by content: the copy's name carries the
 * content hash, so every process (app, MCP servers, restarts) reuses one copy.
 * Best-effort — returns the basename, or null if it could not be written.
 */
function keepDamagedCopy(file, buf, sha) {
  const name = backupNameFor(file, sha);
  const abs = path.join(path.dirname(file), name);
  try {
    if (!existsSync(abs)) writePrivateFileAtomic(abs, buf);
    return name;
  } catch {
    return null;
  }
}

/** The kept copy's basename if it already exists, else null. Writes nothing. */
function existingCopyName(file, sha) {
  const name = backupNameFor(file, sha);
  try { return existsSync(path.join(path.dirname(file), name)) ? name : null; } catch { return null; }
}

/**
 * True when `text` carries ConfigFileUnreadableError's own sentence (see its
 * constructor), even inside a route's prefix. Routes that answer
 * `500 {error: err.message}` are turned into a 409 `config_unreadable` by
 * src/brain/user-errors.js's userErrorBodies on this test (v4.1.2).
 */
export function isConfigUnreadableText(text) {
  return typeof text === 'string'
    && text.includes(' could not be read, so nothing was saved: saving now would have erased everything in it.');
}

function reportDamage(file, key, detail, backup) {
  if (_reportedDamage.has(key)) return;
  _reportedDamage.add(key);
  // stderr ONLY — see the rule above.
  console.error(`[The Curator] ${path.basename(file)} could not be read (${detail}). It will not be `
    + 'overwritten: every change to it is refused until it is fixed or set aside.'
    + (backup ? ` A copy of it is kept at ${path.join(path.dirname(file), backup)}.` : ''));
}

/**
 * Inspect a JSON settings file. Never throws, never writes stdout.
 * Returns one of:
 *   { state: 'missing' }                        — absent, or empty/whitespace
 *   { state: 'ok', value }
 *   { state: 'damaged', reason: 'read'|'parse'|'shape', backup: <basename>|null }
 *
 * `validShape(parsed)` decides the shape; the default is a plain object.
 */
export function inspectSettingsFile(file, { validShape = isPlainObject, keepCopy = true } = {}) {
  let buf;
  try { buf = readFileSync(file); }
  catch (err) {
    if (err && err.code === 'ENOENT') return { state: 'missing' };
    const code = (err && err.code) || 'error';
    reportDamage(file, `${file}\0read:${code}`, `it could not be opened: ${code}`, null);
    return { state: 'damaged', reason: 'read', backup: null };
  }
  const text = stripBom(buf.toString('utf8'));
  if (text.trim() === '') return { state: 'missing' };
  let parsed, reason = null;
  try { parsed = JSON.parse(text); } catch { reason = 'parse'; }
  if (!reason && !validShape(parsed)) reason = 'shape';
  if (!reason) return { state: 'ok', value: parsed };
  const sha = createHash('sha256').update(buf).digest('hex');
  // keepCopy:false (System Check, which writes nothing): name the copy only if
  // it is already there — the app's own reads keep it on the first read.
  const backup = keepCopy ? keepDamagedCopy(file, buf, sha) : existingCopyName(file, sha);
  reportDamage(file, `${file}\0${sha}`,
    reason === 'parse' ? 'it is not valid JSON' : 'it does not hold the expected settings', backup);
  return { state: 'damaged', reason, backup };
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/**
 * The guard every writer of a settings file passes through. Re-inspects the
 * file NOW (not whatever a lenient read saw earlier), so a file that is
 * damaged at write time is refused even if it was fine when read.
 */
export function assertSettingsFileWritable(file, { validShape, what } = {}) {
  const r = inspectSettingsFile(file, { validShape });
  if (r.state === 'damaged') throw new ConfigFileUnreadableError(path.basename(file), r.backup, what);
}

/**
 * Explicitly set a damaged settings file aside, so the next write starts a
 * fresh one. The damaged bytes are copied first and the copy is verified
 * byte-for-byte before the live file is removed. Refuses (returns
 * `{setAside:false, reason}`) when the file is not damaged, or when its bytes
 * cannot be read (nothing could be kept, so nothing is removed).
 */
export function setAsideSettingsFile(file, { validShape } = {}) {
  const r = inspectSettingsFile(file, { validShape });
  if (r.state !== 'damaged') return { setAside: false, reason: r.state === 'ok' ? 'not_damaged' : 'missing' };
  if (r.reason === 'read') return { setAside: false, reason: 'unreadable_bytes' };
  let buf;
  try { buf = readFileSync(file); } catch { return { setAside: false, reason: 'unreadable_bytes' }; }
  const sha = createHash('sha256').update(buf).digest('hex');
  const name = keepDamagedCopy(file, buf, sha);
  const abs = name && path.join(path.dirname(file), name);
  let kept = null;
  try { kept = abs ? readFileSync(abs) : null; } catch { kept = null; }
  if (!kept || !kept.equals(buf)) return { setAside: false, reason: 'copy_failed' };
  unlinkSync(file);
  return { setAside: true, backup: name };
}

const CURATOR_CONFIG_WHAT = 'Your settings file';

function readRaw() {
  const r = inspectSettingsFile(configFile());
  return r.state === 'ok' ? r.value : {};
}

// v3.0.1-beta.8: atomic write so a kill-mid-write of .curator-config.json
// cannot wipe the user's API keys / domainsPath. Sync variant required —
// callers in this module don't await.
// v3.0.1-beta.20: 0600 — this file holds the Gemini/Anthropic API keys, so it
// must not be readable by other local users.
// v4.1.2: refuses while the file on disk is damaged (see the rule above).
function writeRaw(data) {
  assertSettingsFileWritable(configFile(), { what: CURATOR_CONFIG_WHAT });
  writePrivateFileAtomic(configFile(), JSON.stringify(data, null, 2) + '\n');
}

/**
 * Whether .curator-config.json is usable, for a status route, System Check or
 * a banner. Never throws; names files by basename only.
 *   { file, state: 'missing'|'ok'|'damaged', reason?, backup? }
 */
export function getConfigFileStatus({ keepCopy = true } = {}) {
  const r = inspectSettingsFile(configFile(), { keepCopy });
  const out = { file: path.basename(configFile()), state: r.state };
  if (r.state === 'damaged') { out.reason = r.reason; out.backup = r.backup; }
  return out;
}

/** Set a damaged .curator-config.json aside (see setAsideSettingsFile). */
export function setAsideDamagedConfig() {
  return setAsideSettingsFile(configFile());
}

// Test-only override. Production code NEVER sets this — it stays null, so
// getDomainsDir's real precedence (config → env → default) is unchanged.
// Battle tests use it to point the domains dir at a throwaway tempdir WITHOUT
// mutating the user's real .curator-config.json. The env-var path can't serve
// this role because a real install almost always has `domainsPath` in config,
// which (correctly) wins over the env var.
let _domainsDirOverride = null;

/** Test seam — see _domainsDirOverride. Pass null to clear. */
export function __setDomainsDirOverride(p) {
  _domainsDirOverride = p || null;
}

// ── PRODUCTION launch override — NOT the test seam above (v3.16.2) ───────────
//
// Deliberately a SEPARATE mechanism from `__setDomainsDirOverride`, and the two
// must never be merged. That one is documented and guarded (test-paths.js §4)
// as "production code NEVER sets this — it stays null"; reusing it here would
// make a test-only seam load-bearing in production and destroy the guarantee
// that assertion exists to make. Different name, no dunder prefix, own rung.
//
// ── THE BUG THIS CLOSES ─────────────────────────────────────────────────────
// The MCP server is launched as `node mcp/server.js --domains-path <X>` (the
// generated Claude Desktop config always passes it). MCP READS honoured that
// arg — mcp/storage/local.js ranks it at rung 2. MCP WRITES did not: they go
// through writePage/domainPath/wikiPath in files.js, which resolve HERE, and
// this function had no rung for the arg at all. So one process resolved two
// different trees. Measured before the fix: `compile_to_wiki` returned
// `ok: true` with a summary_path, wrote the page under whatever this function
// resolved on its own, wrote .mcp-write-log.jsonl under <X> (that goes through
// the read adapter), and a follow-up get_node on the returned path reported
// NOT FOUND. Three trees, one operation, and a success report over it.
//
// ── PRECEDENCE, AND WHY IT IS EXACTLY HERE ──────────────────────────────────
// This rung sits directly BELOW the two test seams and directly ABOVE the
// stored/env/default rungs, which is byte-for-byte the position the read
// adapter already gives the same arg (mcp/storage/local.js: test env var, then
// the arg, then the stored setting, then the env fallback, then the default).
// Reads and writes must agree, so the ONLY correct answer is to copy the
// resolver that already ships and is already exercised — not to invent a
// ranking. Putting it below the stored setting instead would leave the two
// disagreeing whenever a user has both, which is the exact live case that
// produced the bug report.
//
// ── WHY THE APP IS PROVABLY UNAFFECTED ──────────────────────────────────────
// This stays null unless somebody calls the setter, and the ONLY caller in the
// whole tree is mcp/server.js, which runs in its own child process. The web
// server never imports it, so for every existing app caller this function is
// short-circuited at a null check and resolves byte-identically to before.
let _cliDomainsDir = null;

/**
 * Install the `--domains-path` value this process was launched with.
 *
 * PRODUCTION mechanism, called exactly once, by mcp/server.js, before the
 * storage adapter is created and before any tool can run. Pass null/empty to
 * clear (tests do; production never does).
 *
 * Must be called BEFORE anything resolves a domains path. That ordering is not
 * fragile in practice — server.js calls it at module scope, on the line above
 * createStorageAdapter, and every tool handler runs later, on a request — but
 * it is a real constraint, so do not move the call below the adapter.
 */
export function setCliDomainsDir(p) {
  _cliDomainsDir = p || null;
}

/** Returns the resolved, absolute path to the domains folder. */
export function getDomainsDir() {
  // In-process test override (set by __setDomainsDirOverride).
  if (_domainsDirOverride) return path.resolve(_domainsDirOverride);
  // Cross-process test override (env). Unlike DOMAINS_PATH, this BEATS config —
  // it exists so battle tests (including ones that spawn a child server, e.g.
  // test-sharedbrain-routes) can point the domains dir at a throwaway tempdir
  // even on a machine whose .curator-config.json sets domainsPath. Test-only;
  // never set in production. The legacy DOMAINS_PATH (below, loses to config)
  // remains for the documented developer fallback.
  if (process.env.CURATOR_TEST_DOMAINS_DIR) return path.resolve(process.env.CURATOR_TEST_DOMAINS_DIR);
  // THE WINDOWS APP (audit M2, 2026-11-20): the same rungs, then held to the
  // knowledge-folder rules before anything uses the answer. Off Windows this
  // branch is never taken and the four lines below it are unchanged.
  if (getPlatform() === 'win32') return windowsDomainsDir();
  // PRODUCTION launch override — the `--domains-path` this process was started
  // with (MCP only). Ranked here, below both test seams and above the stored
  // setting, to mirror the read adapter exactly so MCP reads and writes cannot
  // resolve different trees. Null in the app. See setCliDomainsDir above.
  if (_cliDomainsDir) return path.resolve(_cliDomainsDir);
  const cfg = readRaw();
  if (cfg.domainsPath) return path.resolve(cfg.domainsPath);
  if (process.env.DOMAINS_PATH) return path.resolve(process.env.DOMAINS_PATH);
  return getDefaultDomainsDir();
}

/**
 * Windows: getDomainsDir's production rungs, unchanged in order and value, and
 * then — on the Windows APP only — assertWindowsAppKnowledgeFolder
 * (knowledge-folder-path.js): a folder inside the program folder or the app's
 * own working folders, under any spelling, or a relative setting (which would
 * resolve against the working folder, the program folder on a shortcut
 * launch) THROWS a plain sentence instead of being served. Nothing is
 * deleted or moved; the Domains page's folder picker and typed path do not
 * read this, so a person can still choose another folder. On the browser
 * install and a checkout the assertion is a no-op. A passing answer is
 * remembered for a few seconds: this runs on nearly every request and the
 * check asks the file system for real paths.
 */
let _winDomainsOk = { key: null, at: 0 };
const WIN_DOMAINS_OK_MS = 3000;
function windowsDomainsDir() {
  const P = path.win32;
  let raw = null;
  let resolved;
  if (_cliDomainsDir) { raw = _cliDomainsDir; resolved = P.resolve(_cliDomainsDir); }
  else {
    const cfg = readRaw();
    if (cfg.domainsPath) { raw = cfg.domainsPath; resolved = P.resolve(cfg.domainsPath); }
    else if (process.env.DOMAINS_PATH) { raw = process.env.DOMAINS_PATH; resolved = P.resolve(process.env.DOMAINS_PATH); }
    else resolved = getDefaultDomainsDir();
  }
  const key = `${raw}\0${resolved}`;
  const now = Date.now();
  if (_winDomainsOk.key === key && now - _winDomainsOk.at < WIN_DOMAINS_OK_MS) return resolved;
  assertWindowsAppKnowledgeFolder(typeof raw === 'string' ? raw : null, resolved);
  _winDomainsOk = { key, at: now };
  return resolved;
}

/** TEST-ONLY: forget the remembered Windows check (scripts/test-win-folder-access.js). */
export function __resetWindowsDomainsCheckForTest() { _winDomainsOk = { key: null, at: 0 }; }

/**
 * Provision the DEFAULT domains directory if it is not there yet.
 *
 * ── The bug this closes ─────────────────────────────────────────────────────
 *
 * In BUNDLE mode `getDefaultDomainsDir()` resolves under
 * ~/Library/Application Support/The Curator, and on a fresh install NOTHING had
 * ever created it. A repo checkout never showed this, because `domains/` ships
 * in the tree (a TRACKED `domains/.gitkeep` — see .gitignore), so the folder is
 * already there before the app first runs. The packaged app had no equivalent
 * step, and every consumer that assumes the directory exists failed at once:
 *
 *   - `listDomains()` threw ENOENT, which the UI rendered as "Could not load
 *     domains" on a brand-new install — beside a Getting Started panel telling
 *     the user to create their first domain. (Fixed INDEPENDENTLY at the read
 *     layer, in files.js: an absent collection is empty, not broken, and that
 *     has to hold for a user-configured path this function will not create.)
 *   - `sync.setup()` threw ENOENT on its FIRST statement, which writes
 *     `<domains>/.gitignore` (`writeFileAtomic` does not create parents), so
 *     Personal Sync — the way an existing user brings their real wiki onto a
 *     new machine — could not be configured at all. Verified, not theorised.
 *   - the same directory is Personal Sync's git WORK-TREE.
 *
 * Those writers each `mkdir -p` their own LEAF (a domain dir, a job dir, the
 * bare git dir) but never this shared ROOT, so provisioning it once is the
 * piece that was missing rather than a guard each of them should have carried.
 *
 * ── Why ONLY the default location ──────────────────────────────────────────
 *
 * A `domainsPath` in config (or DOMAINS_PATH, or the MCP's `--domains-path`) is
 * a folder the USER chose and pointed at — an external drive, a synced folder,
 * a second checkout. Its ABSENCE is information: the drive is not mounted, the
 * folder was moved or renamed. Fabricating an empty directory there would
 * shadow a real mount point on the boot disk and hand the user an empty wiki
 * where a full one is expected. The default location has no other possible
 * meaning and is ours to provision.
 *
 * Repo mode takes this path too, and is a NO-OP by construction: the default
 * there is `<checkout>/domains`, which already exists, so this returns
 * 'exists' having written nothing.
 *
 * ── Failure is reported, never cached ──────────────────────────────────────
 *
 * Deliberately unlike `paths.js`'s `getUserDataDir()`, which memoises after a
 * FAILED mkdir and then reports 'blocked' for the life of the process even
 * once the user has fixed the permission. This function keeps NO state: it
 * re-checks and re-mkdirs on every call, so a later call after a repair
 * reports the truth. Best-effort — it returns a status and never throws,
 * because a startup step that cannot create a folder must not stop the server
 * from starting and telling the user why.
 *
 * @returns {{status:'exists'|'created'|'not-default'|'failed', dir:string, error?:Error}}
 */
export function ensureDefaultDomainsDir() {
  // The Windows app refuses an unsafe knowledge folder by throwing (see
  // windowsDomainsDir); at boot that is reported, never fatal, and nothing is
  // created. Off Windows getDomainsDir() never throws this, so the line below
  // the catch runs exactly as before.
  let dir;
  try { dir = getDomainsDir(); } catch (err) {
    if (err && (err.code === 'folder-inside-app' || err.code === 'knowledge-folder-not-absolute')) {
      return { status: 'refused', dir: null, error: err };
    }
    throw err;
  }
  if (path.resolve(dir) !== path.resolve(getDefaultDomainsDir())) {
    return { status: 'not-default', dir };
  }
  if (existsSync(dir)) return { status: 'exists', dir };
  try {
    mkdirSync(dir, { recursive: true });
    return { status: 'created', dir };
  } catch (err) {
    return { status: 'failed', dir, error: err };
  }
}

/** Persists a new domains path to .curator-config.json. */
export function setDomainsDir(newPath) {
  const cfg = readRaw();
  cfg.domainsPath = path.resolve(newPath);
  writeRaw(cfg);
}

/** Returns config object for the UI. */
export function getConfig() {
  const cfg = readRaw();
  // Mirrors getDomainsDir's rungs, in the same order, so this can never report
  // a source that disagrees with the folder reported beside it. The 'cli' arm
  // is unreachable in the app (only the MCP child installs that override) and
  // exists so the two do not drift if a future caller ever changes that.
  const source = _cliDomainsDir ? 'cli'
               : cfg.domainsPath ? 'ui'
               : process.env.DOMAINS_PATH ? 'env'
               : 'default';
  // The Windows app's unsafe-folder refusal (windowsDomainsDir) must not take
  // Settings down with it: the folder AS SET is reported, with the plain
  // sentence beside it, so the screen can show both and offer another. Every
  // other error, and every other platform, is exactly as before.
  let domainsPath;
  try { domainsPath = getDomainsDir(); } catch (err) {
    if (err && (err.code === 'folder-inside-app' || err.code === 'knowledge-folder-not-absolute')) {
      const raw = _cliDomainsDir || cfg.domainsPath || process.env.DOMAINS_PATH || null;
      return {
        domainsPath: typeof raw === 'string' ? raw : null,
        domainsPathSource: source,
        domainsPathRefused: { code: err.code, message: err.message },
      };
    }
    throw err;
  }
  return {
    domainsPath,
    domainsPathSource: source,
  };
}

// ── API Keys ────────────────────────────────────────────────────────────────

/**
 * The providers this app can hold a credential for, in the ONE order that
 * governs every "which provider do we fall back to" question in this file:
 * `getActiveProvider`'s legacy ladder and `clearApiKey`'s reassignment.
 *
 * v3.15.0 (OpenRouter): `openrouter` is APPENDED, never inserted. Both readers
 * scan this list in order and stop at the first provider that holds a key, so
 * appending is provably behaviour-preserving for every config written before
 * this release: such a config has no `openrouterApiKey` field at all, so the
 * third rung is unreachable and resolution is byte-identical to v3.14.0. An
 * INSERT would have retroactively re-resolved existing users onto a provider
 * they never chose — which changes what every subsequent ingest costs, the
 * exact class v3.14.0 shipped a whole feature to make visible.
 *
 * Frozen, and every lookup keyed on it goes through `providerFields()` below,
 * which gates on `Array.prototype.includes` (a `===` scan) BEFORE the string
 * indexes anything — so `'__proto__'`, `'constructor'` and `'toString'` are
 * structurally unable to resolve to a field name (the v3.0.9 shape, closed by
 * construction rather than by remembering to call Object.hasOwn).
 */
const PROVIDER_ORDER = Object.freeze(['gemini', 'anthropic', 'openrouter']);

/**
 * Per-provider credential locations: the `.curator-config.json` field, and the
 * `.env` variable that acts as the documented DEVELOPER fallback.
 */
const PROVIDER_KEY_FIELDS = Object.freeze({
  gemini:     Object.freeze({ config: 'geminiApiKey',     env: 'GEMINI_API_KEY' }),
  anthropic:  Object.freeze({ config: 'anthropicApiKey',  env: 'ANTHROPIC_API_KEY' }),
  openrouter: Object.freeze({ config: 'openrouterApiKey', env: 'OPENROUTER_API_KEY' }),
});

/** Field names for a provider, or null if it is not a provider we know. */
function providerFields(provider) {
  if (!PROVIDER_ORDER.includes(provider)) return null;
  return PROVIDER_KEY_FIELDS[provider];
}

/**
 * ── WHO MAY MOVE THE BUILD LANE (the "active provider" question) ────────────
 *
 * `activeProvider` + `selectedModels[activeProvider]` IS, on disk, the storage
 * for "whose model builds the wiki" — `POST /api-keys/build-model`'s own
 * docblock records that a second `buildModel` field was rejected as a second
 * source of truth. So whoever writes this field is choosing what the user pays
 * for on their next ingest.
 *
 * TRUE (Option B, the shipped policy) — ACTIVE IS DERIVED, NOT SET:
 *   • Saving a key sets `activeProvider` ONLY when nothing is active yet. The
 *     first key you connect becomes the build lane, which is helpful and is the
 *     only moment there is no answer to overwrite.
 *   • After that, exactly ONE writer moves it: choosing a build model.
 *     Connecting a second key SAVES the key and leaves the bill where it is.
 *   • Disconnecting the active provider falls to the CHEAPEST MEASURED provider
 *     still connected, and the response says which and why.
 *
 * FALSE — v2.4.2 "last-saved-wins": every non-empty key save takes the lane.
 *
 * ── WHY IT IS A CONSTANT AND NOT A DELETION ─────────────────────────────────
 *
 * This is a PRODUCT decision about a money path, made from a design review, not
 * a defect fix — so it must be reversible by one edit rather than by an archived
 * diff. Flipping it to `false` restores v2.4.2 behaviour exactly: no field
 * changes shape, nothing migrates, `getProviderInfo` is untouched, and the
 * suite drives BOTH values. It is not a user setting and deliberately has no UI:
 * two behaviours a user can toggle would need two sets of documentation for one
 * question they should never have to think about.
 *
 * ── WHAT IS LOST, STATED PLAINLY ────────────────────────────────────────────
 *
 * A user who deliberately pasted a key to SWITCH providers now needs one more
 * click. That is a real cost, taken knowingly: the silent version of it moved
 * the build lane and the bill without anyone asking, which `docs/user-guide.md`
 * already called the likeliest surprise in the router.
 */
export const ACTIVE_PROVIDER_DERIVED = true;

/** Read API keys from .curator-config.json (not .env). */
export function getApiKeys() {
  const cfg = readRaw();
  return {
    geminiApiKey:     cfg.geminiApiKey     || '',
    anthropicApiKey:  cfg.anthropicApiKey  || '',
    openrouterApiKey: cfg.openrouterApiKey || '',
  };
}

/**
 * Save API keys to .curator-config.json. Partial update — only overwrites provided keys.
 *
 * Saving a non-empty key for a provider ALSO sets it as the active provider.
 * This implements "last-saved-wins": users don't juggle priorities, they just
 * paste the key they want to use. If both fields are submitted in one save,
 * whichever non-empty key is encountered last takes the active slot (the
 * current frontend sends {geminiApiKey, anthropicApiKey, openrouterApiKey} in
 * that order, so the last non-empty one in that order wins a multi-save —
 * deterministic, rare edge case).
 *
 * ── `opts.canActivate` IS REQUIRED FOR ACTIVATION, AND ITS ABSENCE MEANS NO ──
 * A provider may become active ONLY if `opts.canActivate(provider)` returns
 * true. It is INJECTED rather than computed here because the answer lives in
 * llm.js (which model resolves, and whether that model may serve the build
 * lane) and llm.js imports THIS file — so importing it back would form a cycle.
 * That is not a stylistic preference: the invariant is asserted offline
 * ("config.js does not import llm.js — no import cycle") and its comment states
 * the architecture directly, that validation belongs where the catalogue lives.
 * `src/routes/config.js` already namespace-imports llm.js and passes the real
 * predicate on every call.
 *
 * WITH NO PREDICATE, THIS FUNCTION ACTIVATES NOTHING — and note the exact
 * claim, because a looser one was written here and was FALSE. It used to read
 * "WITH NO PREDICATE, NOTHING IS ACTIVATED", which is a statement about
 * `getActiveProvider()`, and measured on an empty config `setApiKeys({geminiApiKey})`
 * with no opts at all returned `activeProvider: 'gemini'` while ALSO reporting
 * gemini in `skippedActivation` — because refusing meant leaving the field
 * absent, and an absent field is precisely what the legacy ladder infers from.
 * What this function guarantees is that it will not ASSIGN; the resolved answer
 * is now held still by the explicit pin at the end of the loop.
 *
 * That is fail-safe, and the two failure directions are wildly unequal:
 *   • Skipping an activation that should have happened -> the key saves but
 *     does not become active. Mildly annoying, VISIBLE, and undone by one click
 *     on the existing Set-active control.
 *   • Activating a provider that cannot build -> ingest, Health and Compile all
 *     throw on the next call with NOTHING on screen saying so, because the
 *     route swallows getProviderInfo()'s throw in a catch commented "no key
 *     configured yet" — while a key IS configured. That is the v3.15.0 P0 this
 *     contract exists to prevent, reproduced before it was fixed: a user with a
 *     WORKING Gemini install who merely SAVED an OpenRouter key lost the entire
 *     build lane.
 * Defaulting to "activate" would make that P0 the default behaviour, which is
 * exactly backwards. A caller that forgets the predicate gets the annoying
 * outcome, never the broken one.
 *
 * A predicate that THROWS is treated as a refusal, for the same reason.
 *
 * Returns { activeProvider, skippedActivation } where skippedActivation is a
 * (usually empty) array of { provider, reason } — keys that were SAVED but did
 * not become active. The save still succeeded; this is the signal the UI needs
 * to explain why the Active row did not move.
 */
export function setApiKeys({ geminiApiKey, anthropicApiKey, openrouterApiKey }, opts = {}) {
  const cfg = readRaw();
  const skippedActivation = [];
  // Keys that were saved, COULD have become active, and deliberately did not
  // because something already is (Option B). A successful policy, not a failure
  // — see the assignment below for why it is not folded into skippedActivation.
  const activationDeferred = [];
  // NO PREDICATE MEANS NO ACTIVATION — see the docblock above.
  const canActivate = typeof opts.canActivate === 'function' ? opts.canActivate : null;
  // Snapshotted BEFORE anything is written, because "the refusal must not move
  // the build lane" is a statement about the lane as it stood when the user
  // clicked Save. See the pin below.
  const activeBefore = getActiveProvider();

  // Ordered so "last non-empty key wins" is decided by this list, not by the
  // order the caller happened to put fields in the body.
  const saves = [
    ['gemini',     'geminiApiKey',     geminiApiKey],
    ['anthropic',  'anthropicApiKey',  anthropicApiKey],
    ['openrouter', 'openrouterApiKey', openrouterApiKey],
  ];

  for (const [provider, field, value] of saves) {
    if (value === undefined) continue;
    cfg[field] = value;                      // the key is ALWAYS saved
    if (!value) continue;                    // clearing never activates
    let allowed = false;
    try { allowed = !!(canActivate && canActivate(provider)); } catch { allowed = false; }
    if (!allowed) {
      skippedActivation.push({ provider, reason: 'no_build_model' });
      continue;
    }
    // ── OPTION B: A SAVE MAY ONLY FILL AN EMPTY SLOT ─────────────────────────
    // `activeBefore` is the RESOLVED answer as it stood before this call, so
    // `null` means genuinely nobody — either a fresh config, or the explicit
    // "we decided: nobody" sentinel. Either way there is no answer to overwrite,
    // and adopting the key just saved is the helpful thing. Anything else is a
    // deliberate choice the user has already made, and a key save is not the
    // gesture with which to change it.
    //
    // NOT REPORTED THROUGH `skippedActivation`. That array means "your key was
    // saved but could NOT be activated" and renders under an alert triangle;
    // this is a policy that worked exactly as intended, and dressing a working
    // policy as a warning on every second key save would train users to ignore
    // the array that carries the real failure. It is reported as its own field.
    if (!ACTIVE_PROVIDER_DERIVED || activeBefore === null) {
      cfg.activeProvider = provider;
    } else {
      activationDeferred.push({ provider, activeProvider: activeBefore });
    }
  }

  // ── A REFUSAL MUST BE OBSERVABLE, NOT MERELY UN-WRITTEN ───────────────────
  // Refusing used to mean "do not assign `cfg.activeProvider`" — and an ABSENT
  // field is exactly what `getActiveProvider`'s legacy ladder reads as "infer
  // from whichever key exists". So the key we had just saved supplied the very
  // inference the refusal was meant to prevent. MEASURED on an empty config:
  //
  //   setApiKeys({openrouterApiKey}, {canActivate: () => false})
  //     -> returned   { activeProvider: 'openrouter', skippedActivation: [...] }
  //     -> on disk    activeProvider: undefined
  //     -> resolved   getActiveProvider() === 'openrouter'
  //
  // i.e. a payload that contradicted itself, and a no-op guard, on every fresh
  // install (any config holding no earlier-ranked provider key). Unexercised
  // only because all three shipped providers currently pass `providerCanBuild`
  // — `local` is scaffolded to hit it for real, and the frontend already renders
  // copy asserting the refusal happened.
  //
  // Omission cannot carry two meanings, so the sentinel does: an activeProvider
  // field that is PRESENT AND `null` means "we decided, and the answer is
  // nobody". An ABSENT field still means "written before this field existed" and
  // still runs the ladder, so a pre-v3.15.0 config resolves byte-identically —
  // that back-compat is load-bearing and separately asserted. A field holding
  // GARBAGE (hand-edited) also still falls through to the ladder, unchanged:
  // degrading a corrupt config to inference is deliberate, and only the exact
  // `null` we write here is read as a decision.
  //
  // The pin is `activeBefore`, not a blanket null: the promise is "this save did
  // not MOVE the lane", so a user who already had a working provider keeps it.
  // Only when the pre-save answer was genuinely nobody do we record nobody. And
  // it is applied ONLY when nothing was activated in this call and no explicit
  // pin already exists — so a successful activation, and an existing pinned
  // choice, both win over it.
  if (skippedActivation.length > 0 && !PROVIDER_ORDER.includes(cfg.activeProvider)) {
    cfg.activeProvider = activeBefore;
  }

  writeRaw(cfg);
  return {
    activeProvider: getActiveProvider(),
    skippedActivation,
    // ADDITIVE, and both fields are reported ALWAYS rather than only when they
    // are interesting: a consumer that must distinguish "this build defers" from
    // "this build is older and always switched" cannot do it from an absent
    // field, and guessing from behaviour is how a client ends up asserting a
    // policy the server does not have.
    activationDeferred,
    activationPolicy: ACTIVE_PROVIDER_DERIVED ? 'derived' : 'last-saved-wins',
  };
}



/**
 * Clear a specific provider's stored key. Used by the Settings "Disconnect"
 * button so users can wipe a key without having to add a new one.
 *
 * If the cleared key was the ACTIVE provider, active moves to the first
 * remaining provider (in PROVIDER_ORDER) that still holds a SAVED key, or is
 * deleted entirely when none does.
 *
 * ── Why this is a scan and not a ternary (v3.15.0) ──────────────────────────
 * Until OpenRouter there were exactly two providers, so this encoded a PAIRWISE
 * fallback — "if the cleared one was active, activate the other one". With
 * three providers there is no "the other one", and a naive third arm would make
 * the destination depend on which branch happened to be written first. The
 * reassignment is a SPENDING decision (it decides which provider every
 * subsequent ingest, Health scan and Compile is billed to), so it must be
 * deterministic and stated, not emergent.
 *
 * The order is PROVIDER_ORDER — deliberately the SAME list `getActiveProvider`
 * walks, so "which provider do we fall back to" has ONE definition in this file
 * rather than two that can drift apart. Behaviour for a config holding only the
 * two legacy providers is byte-identical to v3.14.0: clearing gemini picks
 * anthropic iff it has a key; clearing anthropic picks gemini iff it has a key;
 * otherwise the field is deleted.
 *
 * CONFIG keys only — `.env` is deliberately NOT consulted here, exactly as
 * before. Disconnect is a Settings action about Settings state; letting a
 * lingering `.env` key silently hold a provider active after the user
 * disconnected it is the v3.0.13 bug.
 *
 * ── `opts.canActivate` HERE IS OPTIONAL, AND ABSENT MEANS ALLOW ─────────────
 * This is the THIRD of the three functions in this file that can move the build
 * lane, and it had no build-lane check at all: disconnecting the active provider
 * handed the lane to the next provider holding a key, whether or not that
 * provider has a model that can build a wiki. MEASURED — a config holding a
 * Gemini key and an OpenRouter key, active gemini, `clearApiKey('gemini')`
 * resolved to **openrouter**, and there was no parameter through which a caller
 * could have said no.
 *
 * The default is ALLOW, matching `setActiveProvider` and NOT `setApiKeys`,
 * because here the two failure directions are inverted. Refusing by default
 * would mean a bare `clearApiKey('gemini')` on a config holding a working
 * Anthropic key hands the lane to NOBODY — a user who disconnected one of two
 * good providers silently loses ingest, Health and Compile. That is the same P0
 * `setApiKeys`' refuse-by-default exists to prevent, arriving from the other
 * side. Preserving today's behaviour for a caller that passes nothing is
 * therefore the fail-safe choice, and the real guarantee is the caller supplying
 * the predicate.
 *
 * ⚠ NOT YET SUPPLIED BY THE ROUTE. `src/routes/config.js` (a different owner)
 * still calls this with one argument, so the check is inert on the shipping
 * path today. It is a one-argument change there — that file already namespace-
 * imports llm.js and already builds `providerCanBuild` for `setApiKeys`.
 *
 * ── `opts.rank` — WHICH SURVIVOR INHERITS THE BILL (Option B) ───────────────
 *
 * Disconnecting the active provider is the ONE moment the build lane must move
 * without the user choosing where to. PROVIDER_ORDER answers "which provider is
 * listed first", which is a fact about a hardcoded array and about nothing the
 * user cares about; the decision is a SPENDING one, so it should be answered by
 * price. `opts.rank(candidates) -> ordered candidates` lets the caller order
 * them cheapest-measured-first.
 *
 * INJECTED, not computed here, for the reason `opts.canActivate` is: prices and
 * measurements live in llm.js, and llm.js imports THIS file, so importing back
 * would be a cycle. `src/routes/config.js` already namespace-imports llm.js.
 *
 * ABSENT MEANS PROVIDER_ORDER — byte-identical to the pre-Option-B behaviour, so
 * a caller that passes nothing is unaffected. A `rank` that throws, returns a
 * non-array, or drops candidates is IGNORED in favour of PROVIDER_ORDER: a
 * reordering helper must never be able to REMOVE a survivor and hand the lane to
 * nobody, which is the loss-of-ingest P0 in a new costume.
 *
 * ── RETURNS A REPORT (additive; previously returned undefined) ──────────────
 * `{cleared, wasActive, activeProvider, previousActive, reason}` so the route
 * can tell the user which provider inherited the build lane and why. Silently
 * moving what a user is billed for, and then not saying so, is the surprise
 * Option B exists to remove — not one to relocate.
 */
export function clearApiKey(provider, opts = {}) {
  const fields = providerFields(provider);
  if (!fields) return { cleared: false, wasActive: false, activeProvider: getActiveProvider(), previousActive: null, reason: 'unknown_provider' };
  // ABSENT MEANS ALLOW — see this function's docblock for why it is NOT
  // setApiKeys' default.
  const canActivate = typeof opts.canActivate === 'function' ? opts.canActivate : null;
  const rank = typeof opts.rank === 'function' ? opts.rank : null;
  const cfg = readRaw();
  const previousActive = getActiveProvider();
  cfg[fields.config] = '';
  let reason = 'not_active';
  if (cfg.activeProvider === provider) {
    const candidates = PROVIDER_ORDER.filter(
      p => p !== provider && !!cfg[PROVIDER_KEY_FIELDS[p].config]
    );
    // Re-order by the caller's preference, then VERIFY the result is the same
    // SET. A rank that loses a candidate must not be able to lose the lane.
    let ordered = candidates;
    let ranked = false;
    if (rank && candidates.length > 1) {
      let proposal = null;
      try { proposal = rank([...candidates]); } catch { proposal = null; }
      if (Array.isArray(proposal)
          && proposal.length === candidates.length
          && candidates.every(p => proposal.includes(p))) {
        ordered = proposal;
        ranked = true;
      }
    }
    let next = ordered[0] ?? null;
    let refusedAll = false;
    if (canActivate && ordered.length > 0) {
      next = ordered.find(p => { try { return !!canActivate(p); } catch { return false; } }) ?? null;
      refusedAll = next === null;
    }
    if (next) cfg.activeProvider = next;
    // Candidates existed and every one of them was refused: record the DECISION
    // (`null`), not the absence. Deleting the field here would hand the question
    // straight back to the legacy ladder, which would re-pick the first keyed
    // provider — the same no-op-refusal shape `setApiKeys` had.
    else if (refusedAll) cfg.activeProvider = null;
    // No candidate at all — nothing was refused, there was simply nobody to
    // consider. The field is REMOVED, unchanged from before, so the documented
    // `.env` developer fallback in `getActiveProvider` still applies.
    else delete cfg.activeProvider;
    // Reported AFTER the branch above, so it can never claim an outcome the
    // branch did not take. `cheapest_measured` is claimed ONLY when a rank
    // actually ran AND survived the set check — never merely because one was
    // supplied.
    reason = next
      ? (ranked ? 'cheapest_measured' : 'first_connected')
      : (refusedAll ? 'all_refused' : 'none_left');
  }
  writeRaw(cfg);
  return {
    cleared: true,
    wasActive: previousActive === provider,
    // Re-read rather than echoed, so the report states what is ON DISK and not
    // what this function believes it wrote.
    activeProvider: getActiveProvider(),
    previousActive,
    reason,
  };
}

/**
 * Explicitly set the active provider WITHOUT re-saving its key. Powers the
 * Settings provider toggle: a user holding both a Gemini and an Anthropic key
 * can flip which one is live with one click, instead of re-pasting a key
 * (which the "last-saved-wins" path in setApiKeys requires) or disconnecting
 * the other (which deletes a key).
 *
 * Refuses to activate a provider that has no stored key — switching to a
 * provider with no key would break every subsequent LLM call. Returns the
 * resulting active provider (unchanged if the switch was refused).
 *
 * ── `opts.canActivate` here is OPTIONAL, and ABSENT MEANS ALLOW ─────────────
 * Deliberately the OPPOSITE default to setApiKeys, and the asymmetry is stated
 * rather than left to be discovered:
 *   • setApiKeys activation is IMPLICIT — a side effect of saving a key. A user
 *     who never asked for it cannot miss it not happening, so refusing by
 *     default costs nothing.
 *   • This function is EXPLICIT — the user clicked "use this provider". Making
 *     it a silent no-op because a caller forgot an argument is not fail-safe,
 *     it is fail-broken: the click appears to do nothing and the user cannot
 *     tell why. Three existing callers (the live chat suites, which force a
 *     provider they hold a real key for) are legitimate and would break.
 *
 * SAY IT PLAINLY: WITH NO PREDICATE THERE IS NO BUILD-LANE BACKSTOP HERE. The
 * key-existence check above is all this function enforces on its own. The real
 * guarantee for the user-facing path is POST /api/config/api-keys/active, which
 * evaluates providerCanBuild and returns an actionable 400 BEFORE calling this.
 * Do not read the presence of `opts` as protection that is always on.
 */
export function setActiveProvider(provider, opts = {}) {
  const fields = providerFields(provider);
  if (!fields) return getActiveProvider();
  const cfg = readRaw();
  const hasKey = !!(cfg[fields.config] || process.env[fields.env]);
  if (!hasKey) return getActiveProvider();
  // Build-lane check, when the caller supplies one. ABSENT MEANS ALLOW here,
  // the opposite of setApiKeys — see this function's docblock for why.
  if (typeof opts.canActivate === 'function') {
    let allowed = false;
    try { allowed = !!opts.canActivate(provider); } catch { allowed = false; }
    if (!allowed) return getActiveProvider();
  }
  cfg.activeProvider = provider;
  writeRaw(cfg);
  return provider;
}

/**
 * Returns the provider the user most recently activated via the Settings UI.
 * For legacy configs (pre-v2.4.2) that don't have an activeProvider field,
 * falls back to the previous "Gemini-first if both are set" behaviour so
 * existing installations keep working without any action.
 *
 * ── The legacy ladder is APPEND-ONLY (v3.15.0) ──────────────────────────────
 * This ladder RE-RESOLVES configs that were written before the field existed,
 * so its order is not a style choice — it decides, retroactively, which
 * provider an existing user is billed to. `openrouter` therefore sits LAST in
 * PROVIDER_ORDER and is reached only after both legacy providers have failed,
 * i.e. only in cases that returned `null` before. A pre-v3.15.0 config cannot
 * contain `openrouterApiKey` at all, so every such config resolves BYTE-
 * IDENTICALLY to v3.14.0. Inserting anywhere earlier would silently move real
 * users onto a different provider — and therefore a different bill — with no
 * on-screen signal, which is exactly what v3.14.0's build-lane labelling exists
 * to prevent.
 *
 * Config beats env for the whole ladder (config rung, then env rung), matching
 * the pre-v3.15.0 sequencing.
 */
export function getActiveProvider() {
  const cfg = readRaw();
  if (PROVIDER_ORDER.includes(cfg.activeProvider)) {
    return cfg.activeProvider;
  }
  // ── "NEVER SET" AND "DELIBERATELY NOT SET" ARE DIFFERENT FACTS ────────────
  // An ABSENT field means the config predates the field (or `clearApiKey`
  // removed it because there was no candidate at all) — infer, exactly as
  // before. An EXPLICIT `null` is a DECISION recorded by `setApiKeys` /
  // `clearApiKey`: candidates existed and were refused because none of them can
  // build the wiki. Inferring there would re-derive the very answer that was
  // just refused, which is what made the refusal a no-op.
  //
  // `=== null` and nothing looser. `undefined` (absent) does not match it, and
  // neither does a garbage string from a hand-edited file — that keeps falling
  // through to the ladder, so "a corrupt config degrades to the defaults" is
  // unchanged. JSON round-trips `null` faithfully and cannot store `undefined`,
  // so the two states stay distinguishable on disk.
  if (cfg.activeProvider === null) return null;
  // Legacy priority: whichever key exists, in PROVIDER_ORDER, config before env.
  for (const p of PROVIDER_ORDER) {
    if (cfg[PROVIDER_KEY_FIELDS[p].config]) return p;
  }
  for (const p of PROVIDER_ORDER) {
    if (process.env[PROVIDER_KEY_FIELDS[p].env]) return p;
  }
  return null;
}

// ── Selected model per provider ──────────────────────────────────────────────

/**
 * The providers a model may be stored for. Every read and write below is gated
 * on membership BEFORE the string is ever used to index anything, so
 * `'__proto__'`, `'constructor'` and `'toString'` cannot reach an object lookup
 * (the v3.0.9 shape, closed by construction rather than by remembering to call
 * Object.hasOwn).
 *
 * DELIBERATELY the same frozen list as the credential providers, not a second
 * copy of it: a provider you can hold a key for is exactly a provider you can
 * pin a model for, and two hand-maintained copies of that membership in one
 * file is this repo's v3.2.0 drift shape. Only membership is load-bearing here
 * — the ORDER matters to `getActiveProvider`/`clearApiKey`, while these three
 * consumers use it purely as a set (plus JSON key insertion order in the
 * stored `selectedModels` map, which is cosmetic).
 */
const MODEL_PROVIDERS = PROVIDER_ORDER;

/**
 * Sanitise whatever `.curator-config.json` holds under `selectedModels` into a
 * fresh NULL-PROTOTYPE map carrying only non-empty strings under the two known
 * provider keys.
 *
 * This file is user-editable and hand-editing it is a documented recovery path,
 * so every degenerate shape has to degrade to "nothing stored" rather than
 * throw: a string, `null`, an array, a nested object, a number, a boolean, or a
 * `__proto__` entry that JSON.parse materialises as an OWN data property. A
 * throw here would take the server down at the first LLM call — this value is
 * consulted by ingest, Health, compile and chat alike.
 *
 * The result is Object.create(null) so that even a caller who somehow reached
 * this with an unvalidated key cannot pull `toString`/`constructor` off
 * Object.prototype.
 *
 * ONE implementation, shared by the getter and the setter — a second
 * hand-maintained sanitiser is the v3.2.0 CRITICAL shape.
 */
function sanitizeSelectedModels(raw) {
  const out = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const p of MODEL_PROVIDERS) {
    if (!Object.prototype.hasOwnProperty.call(raw, p)) continue;
    const v = raw[p];
    if (typeof v === 'string' && v) out[p] = v;
  }
  return out;
}

/**
 * The model id this user picked for `provider` in Settings, or null.
 *
 * NOT validated against OFFERABLE_MODELS here, deliberately — config.js is the
 * storage layer and llm.js imports IT, so importing llm.js back would be a
 * cycle. The allow-list is applied on the READ side in llm.js, which is where
 * it has to be anyway: a stored id can stop being offerable AFTER it was
 * validly written (we pull a model after a bad live probe), so validating only
 * at write time would leave the stale value honoured forever.
 *
 * Read FRESH per call. A module-level snapshot would be taken at import time
 * and would mean a Settings change could not take effect until restart — and,
 * worse, would defeat the paths.js test seams for anything importing this
 * module early (see §7 of test-paths.js).
 */
export function getSelectedModel(provider) {
  if (!MODEL_PROVIDERS.includes(provider)) return null;
  return sanitizeSelectedModels(readRaw().selectedModels)[provider] || null;
}

/**
 * Persist the user's model choice for one provider. Pass an empty string or
 * null to CLEAR it (back to the provider default).
 *
 * Writes through writeRaw → writeFileAtomicSync with mode 0600, the same single
 * writer every other field in this file uses — this file holds the API keys, so
 * a second writer that forgot the mode would silently widen them.
 *
 * Rebuilds the stored map from the SANITISED view rather than mutating what was
 * on disk, so a hand-edited `__proto__` / array / junk entry is dropped on the
 * next write instead of being carried forward. Deletes the key entirely when
 * nothing is selected, so a user who never picks a model keeps a config file
 * byte-identical to today's.
 *
 * Returns the stored id (or null) so a caller can echo back what actually took.
 */
export function setSelectedModel(provider, modelId) {
  if (!MODEL_PROVIDERS.includes(provider)) return null;
  const cfg = readRaw();
  const clean = sanitizeSelectedModels(cfg.selectedModels);
  const next = {};
  for (const p of MODEL_PROVIDERS) if (clean[p]) next[p] = clean[p];
  if (typeof modelId === 'string' && modelId) next[provider] = modelId;
  else delete next[provider];
  if (Object.keys(next).length) cfg.selectedModels = next;
  else delete cfg.selectedModels;
  writeRaw(cfg);
  return next[provider] || null;
}

// ── The PLANNING model (fix round R3, 2026-12-08) ───────────────────────────
//
// Ask's step 1 ("plan, then read") chooses the pages an answer reads. It runs
// on a PLANNING model per provider — a stronger, limited-thinking model than a
// Lite answer model (llm.js PLANNING_DEFAULTS, planningModelFor) — while the
// answer stays on the person's chosen model. `planningModels` holds a Pro pick
// per provider; absent = the provider's planning default. Same storage rules
// as `selectedModels`: lenient read, sanitised write, the key deleted when
// nothing is picked (a user who never picks keeps a byte-identical file), and
// NOT validated against the catalogue here (llm.js applies the allow-list and
// the retired-model rule on read).
export function getPlanningModelPick(provider) {
  if (!MODEL_PROVIDERS.includes(provider)) return null;
  return sanitizeSelectedModels(readRaw().planningModels)[provider] || null;
}
export function setPlanningModelPick(provider, modelId) {
  if (!MODEL_PROVIDERS.includes(provider)) return null;
  const cfg = readRaw();
  const clean = sanitizeSelectedModels(cfg.planningModels);
  const next = {};
  for (const p of MODEL_PROVIDERS) if (clean[p]) next[p] = clean[p];
  if (typeof modelId === 'string' && modelId) next[provider] = modelId;
  else delete next[provider];
  if (Object.keys(next).length) cfg.planningModels = next;
  else delete cfg.planningModels;
  writeRaw(cfg);
  return next[provider] || null;
}

// ── Retired-model migration notes (2026-10-08) ──────────────────────────────
//
// When a stored build pick names a model the catalogue has retired, llm.js's
// migrateRetiredModelSelections moves it to the same family's newest model and
// records one note here, which the app shows ONCE (GET /api/config/
// model-retirement) until the user dismisses it (POST …/dismiss clears them).
// Persisted so the note survives a restart between the migration and the
// user's next look. Sanitised on read: only string fields, a bounded list.
const MAX_MIGRATION_NOTES = 20;
function sanitizeMigrationNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const n of raw) {
    if (!n || typeof n !== 'object') continue;
    const s = (v) => (typeof v === 'string' && v.length <= 500 ? v : null);
    const note = { lane: s(n.lane), provider: s(n.provider), from: s(n.from), to: s(n.to), at: s(n.at), text: s(n.text) };
    if (note.from && note.to && note.text) out.push(note);
    if (out.length >= MAX_MIGRATION_NOTES) break;
  }
  return out;
}

/** The undismissed retired-model migration notes, oldest first. */
export function getModelMigrationNotes() {
  return sanitizeMigrationNotes(readRaw().modelMigrationNotes);
}

/** Append notes (never throws on a bad shape; drops it). */
export function addModelMigrationNotes(notes) {
  const cfg = readRaw();
  const next = sanitizeMigrationNotes([...sanitizeMigrationNotes(cfg.modelMigrationNotes), ...(Array.isArray(notes) ? notes : [])]);
  if (!next.length) return [];
  cfg.modelMigrationNotes = next;
  writeRaw(cfg);
  return next;
}

/**
 * ── Default-change acknowledgements (2026-11-07) ─────────────────────────────
 * A user with NO stored pick runs the provider default, so moving a default
 * (gemini-2.5-flash-lite → gemini-3.5-flash-lite) changes their model AND their
 * price without any pick to migrate. llm.js records ONE note for such a user and
 * remembers here which default it announced, so the note is never repeated.
 * `{ [provider]: modelId }`, own string entries only.
 */
export function getDefaultChangeAcks() {
  const raw = readRaw().defaultChangeAcks;
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const p of MODEL_PROVIDERS) {
      if (Object.hasOwn(raw, p) && typeof raw[p] === 'string' && raw[p].length <= 200) out[p] = raw[p];
    }
  }
  return out;
}

export function setDefaultChangeAck(provider, modelId) {
  if (!MODEL_PROVIDERS.includes(provider) || typeof modelId !== 'string' || !modelId) return;
  const cfg = readRaw();
  cfg.defaultChangeAcks = { ...getDefaultChangeAcks(), [provider]: modelId };
  writeRaw(cfg);
}

/** Dismiss: the notes are removed, so they are never shown again. */
export function dismissModelMigrationNotes() {
  const cfg = readRaw();
  if (!Object.hasOwn(cfg, 'modelMigrationNotes')) return;
  delete cfg.modelMigrationNotes;
  writeRaw(cfg);
}

// ── AI Health settings (v2.4.5+) ─────────────────────────────────────────────

// THE TWO DEFAULTS MUST AGREE (v3.72.1). The ceiling hard-stops a semantic-
// duplicate scan before any LLM call when `pairs × 400` (health-ai.js
// EST_TOKENS_PER_PAIR) is over it. It was 50,000 beside a 500-pair cap —
// 500 × 400 = 200,000, four times the ceiling — so on a default install
// every domain with more than 125 candidate pairs was offered a scan the
// server then refused. The ceiling now admits a full default-cap scan
// (≈ $0.03 on Gemini Flash Lite, the figure the docs and the MCP tool
// description already quote for a 500-pair scan); the confirm still shows
// the price before anything is spent. scripts/test-domains-true-numbers.js
// pins costCeilingTokens >= semanticDupeMaxPairs × EST_TOKENS_PER_PAIR.
export const DEFAULT_AI_HEALTH = Object.freeze({
  costCeilingTokens:    200_000, // hard-stops semantic-dupe scan before LLM calls
  semanticDupeMaxPairs: 500,     // candidate-pair cap out of the pre-filter
});

/**
 * Returns the persisted AI Health settings, falling back to defaults for
 * missing fields so new installs pick up sensible values without needing
 * a config migration.
 */
export function getAiHealthSettings() {
  const cfg = readRaw();
  const stored = cfg.aiHealth || {};
  return {
    costCeilingTokens:    Number.isInteger(stored.costCeilingTokens) && stored.costCeilingTokens > 0
                          ? stored.costCeilingTokens : DEFAULT_AI_HEALTH.costCeilingTokens,
    semanticDupeMaxPairs: Number.isInteger(stored.semanticDupeMaxPairs) && stored.semanticDupeMaxPairs > 0
                          ? stored.semanticDupeMaxPairs : DEFAULT_AI_HEALTH.semanticDupeMaxPairs,
  };
}

/**
 * Partial update — pass only the fields you want to change. Non-numeric or
 * non-positive values are ignored (UI enforces sane ranges; this is the
 * last line of defence).
 */
export function setAiHealthSettings({ costCeilingTokens, semanticDupeMaxPairs } = {}) {
  const cfg = readRaw();
  const next = { ...(cfg.aiHealth || {}) };
  if (Number.isFinite(costCeilingTokens) && costCeilingTokens > 0) {
    next.costCeilingTokens = Math.round(costCeilingTokens);
  }
  if (Number.isFinite(semanticDupeMaxPairs) && semanticDupeMaxPairs > 0) {
    next.semanticDupeMaxPairs = Math.round(semanticDupeMaxPairs);
  }
  cfg.aiHealth = next;
  writeRaw(cfg);
  return getAiHealthSettings();
}

// ── Default domain (v2.5.2+) ─────────────────────────────────────────────────
// Used by the MCP write tools when the user says "my wiki" without naming a
// domain. If unset, MCP tools must require an explicit domain argument and
// can use list_domains to enumerate.

/** Returns the user's preferred default domain slug, or null if unset. */
export function getDefaultDomain() {
  const cfg = readRaw();
  const v = cfg.defaultDomain;
  return typeof v === 'string' && v ? v : null;
}

/** Sets or clears the default domain. Pass null/empty to unset. */
export function setDefaultDomain(slug) {
  const cfg = readRaw();
  if (slug && typeof slug === 'string') {
    cfg.defaultDomain = slug;
  } else {
    delete cfg.defaultDomain;
  }
  writeRaw(cfg);
  return getDefaultDomain();
}

// ── A project's repository on THIS machine (v3.77.0) ────────────────────────
// The Setup check needs to know where a project is checked out to read its
// `.curator-project`, CLAUDE.md and AGENTS.md. Nothing recorded it. It is kept
// HERE — `.curator-config.json`, in user data, never synced — because a path is
// a fact about one computer: the same project lives at different paths on two
// Macs, and a synced path would be wrong on every machine but one.
//
// Keyed `domain/project`. Only an ABSOLUTE path is stored; the route validates
// that it exists and is a directory before calling this.

const PROJECT_KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}$/i;

/**
 * An absolute folder path of either OS (audit F8, the Windows app): POSIX
 * `/…`, a Windows drive path `C:\…` / `C:/…`, or a UNC path `\\server\share…`.
 * A drive-relative `C:x` or a rooted-without-drive `\x` is NOT absolute. No NUL,
 * at most 1024 characters.
 */
export function isAbsoluteRepoPath(p) {
  if (typeof p !== 'string' || !p || p.length > 1024 || p.includes('\0')) return false;
  if (p.startsWith('/')) return true;
  if (/^[A-Za-z]:[\\/]/.test(p)) return true;
  return /^\\\\[^\\/]+[\\/][^\\/]+/.test(p);
}

/** Every stored repository path, `{ "domain/project": "/abs/path" }`. */
export function getProjectRepos() {
  const cfg = readRaw();
  const m = cfg.projectRepos && typeof cfg.projectRepos === 'object' && !Array.isArray(cfg.projectRepos)
    ? cfg.projectRepos : {};
  const out = {};
  for (const [k, v] of Object.entries(m)) {
    if (PROJECT_KEY_RE.test(k) && isAbsoluteRepoPath(v)) out[k] = v;
  }
  return out;
}

const KNOWN_COPIES_MAX = 20;
const copiesOf = (cfg) => (cfg.projectRepoCopies && typeof cfg.projectRepoCopies === 'object' && !Array.isArray(cfg.projectRepoCopies) ? { ...cfg.projectRepoCopies } : {});
/**
 * v4.20.0 (F63): the OTHER copies of a project that were on this computer when its folder was
 * chosen (real paths, at most 20; this computer only, beside the folder itself). They are no
 * question any more; a copy that is not in the list is. [] for a folder set before v4.20.0.
 */
export function getKnownProjectCopies(domain, project) {
  const v = copiesOf(readRaw())[`${domain}/${project}`];
  return Array.isArray(v) ? v.filter(isAbsoluteRepoPath).slice(0, KNOWN_COPIES_MAX) : [];
}

/** One project's repository path on this machine, or null. */
export function getProjectRepo(domain, project) {
  return getProjectRepos()[`${domain}/${project}`] || null;
}

/**
 * Set (absolute path) or clear (null/'') one project's repository path.
 * Anything else THROWS (audit F8: a value it could not store used to clear
 * the record silently, and a caller then said "Recorded").
 */
export function setProjectRepo(domain, project, absPath, { knownCopies = [] } = {}) {
  const key = `${domain}/${project}`;
  if (!PROJECT_KEY_RE.test(key)) throw new Error(`"${key}" is not a project key`);
  if (absPath !== null && absPath !== undefined && absPath !== '' && !isAbsoluteRepoPath(absPath)) {
    throw new Error('A project\'s folder must be an absolute path.');
  }
  const cfg = readRaw();
  const m = cfg.projectRepos && typeof cfg.projectRepos === 'object' && !Array.isArray(cfg.projectRepos)
    ? { ...cfg.projectRepos } : {};
  if (isAbsoluteRepoPath(absPath)) m[key] = absPath;
  else delete m[key];
  if (Object.keys(m).length) cfg.projectRepos = m; else delete cfg.projectRepos;
  // F63: the choice answers "which of these folders is the project's?" for the copies that were there.
  const c = copiesOf(cfg);
  const list = m[key] ? [...new Set(knownCopies.filter((p) => isAbsoluteRepoPath(p) && p !== absPath))].slice(0, KNOWN_COPIES_MAX) : [];
  if (list.length) c[key] = list; else delete c[key];
  if (Object.keys(c).length) cfg.projectRepoCopies = c; else delete cfg.projectRepoCopies;
  writeRaw(cfg);
  return getProjectRepo(domain, project);
}

/**
 * Tools the user ADDED to the Setup check on this machine (v3.77.0) — harness
 * ids from the adapter table. A tool also appears when it has saved to the
 * project or is configured here; this list is only the "+ Add a tool" choice.
 */
export function getSetupTools() {
  const cfg = readRaw();
  return Array.isArray(cfg.setupTools)
    ? cfg.setupTools.filter((x) => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x)) : [];
}

export function setSetupTools(ids) {
  const cfg = readRaw();
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x)))];
  if (list.length) cfg.setupTools = list; else delete cfg.setupTools;
  writeRaw(cfg);
  return getSetupTools();
}

/**
 * F35 (v4.20.0): the agent harnesses the person does not use on THIS computer.
 * Never synced. Whether one is hidden now is in-use.js `mayHide`: connected,
 * open, used or assigned again, it shows again.
 */
export function getHiddenHarnesses() {
  const l = readRaw().hiddenHarnesses;
  return Array.isArray(l) ? [...new Set(l.filter((x) => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x)))].slice(0, 40) : [];
}
export function setHarnessHidden(id, hidden) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id) || typeof hidden !== 'boolean') { const e = new Error('Name one agent harness, and true or false.'); e.status = 400; throw e; }
  const cfg = readRaw();
  const next = getHiddenHarnesses().filter((x) => x !== id).concat(hidden ? [id] : []);
  if (next.length) cfg.hiddenHarnesses = next; else delete cfg.hiddenHarnesses;
  writeRaw(cfg);
  return getHiddenHarnesses();
}

/**
 * This computer's friendly name (v4.12.0, C-1): a this-install setting, never
 * synced. Validated by computers.js cleanComputerName on read AND write; a
 * refused stored value reads as absent (the default name is then used).
 * `null`/'' clears it (back to the default). Throws a 400-shaped error on an
 * invalid name; the usual config_unreadable rule applies to the write.
 */
export function getComputerName() {
  const cfg = readRaw();
  return cleanComputerName(cfg.computerName);
}

export function setComputerName(name) {
  const cfg = readRaw();
  if (name === null || name === undefined || name === '') {
    delete cfg.computerName;
  } else {
    const clean = cleanComputerName(name);
    if (!clean) {
      const e = new Error('A computer\u2019s name is 1\u201340 characters, with no slashes or colons.');
      e.status = 400;
      e.code = 'invalid-name';
      throw e;
    }
    cfg.computerName = clean;
  }
  writeRaw(cfg);
  return getComputerName();
}

/**
 * v4.13.0 (N-5, CONTRACT §1.7): AUTOMATIC BACKUP — opt-in, this computer only,
 * OFF BY DEFAULT. Only the literal `true` turns it on; anything else (absent,
 * a hand-edited "yes", 1) reads as off. Never synced (it is a setting of this
 * install; other computers learn it only from this computer's file, published
 * at a backup). The write follows the usual config_unreadable rule.
 */
export function getAutoBackup() {
  try { return readRaw().autoBackup === true; } catch { return false; }
}

export function setAutoBackup(enabled) {
  if (typeof enabled !== 'boolean') {
    const e = new Error('enabled must be true or false.');
    e.status = 400;
    e.code = 'invalid-body';
    throw e;
  }
  const cfg = readRaw();
  if (enabled) cfg.autoBackup = true; else { delete cfg.autoBackup; delete cfg.autoBackupPause; }
  writeRaw(cfg);
  return getAutoBackup();
}

/**
 * v4.18.0: THE FAST LANE — opt-in, this computer only, OFF BY DEFAULT
 * (`laneOn` in .curator-config.json, CONTRACT-v4180 §6). Only the literal `true` is on. Never
 * synced. Turned on by one explicit choice per computer (POST /api/sync/lane),
 * turned off by Disconnect. The write follows the usual config_unreadable rule.
 */
export function getFastLane() {
  try { return readRaw().laneOn === true; } catch { return false; }
}

export function setFastLane(enabled) {
  if (typeof enabled !== 'boolean') {
    const e = new Error('enabled must be true or false.');
    e.status = 400;
    e.code = 'invalid-body';
    throw e;
  }
  const cfg = readRaw();
  if (enabled) cfg.laneOn = true;
  else if ('laneOn' in cfg) delete cfg.laneOn;
  else return false;
  writeRaw(cfg);
  return getFastLane();
}

/**
 * v4.13.0 (audit F7): the automatic backup's PAUSE survives a restart. A
 * separate key (`autoBackupPause` = { at: ms, reason }) so every reader of the
 * `autoBackup` boolean is unchanged. Read-validated: anything else is no pause.
 */
export function getAutoBackupPause() {
  try {
    const p = readRaw().autoBackupPause;
    if (!p || typeof p !== 'object' || !Number.isFinite(p.at) || typeof p.reason !== 'string' || !p.reason) return null;
    // A5: the pause's sentence (optional, plain text, ≤ 600 chars).
    return { at: p.at, reason: p.reason, ...(typeof p.why === 'string' && p.why && p.why.length <= 600 ? { why: p.why } : {}), ...(p.kind === 'person' ? { kind: 'person' } : {}) };
  } catch { return null; }
}

/** `null` clears it. Follows the usual config_unreadable rule (throws). */
export function setAutoBackupPause(pause) {
  const cfg = readRaw();
  if (pause && Number.isFinite(pause.at) && typeof pause.reason === 'string' && pause.reason) cfg.autoBackupPause = { at: pause.at, reason: pause.reason, ...(typeof pause.why === 'string' && pause.why && pause.why.length <= 600 ? { why: pause.why } : {}), ...(pause.kind === 'person' ? { kind: 'person' } : {}) };
  else if ('autoBackupPause' in cfg) delete cfg.autoBackupPause;
  else return;
  writeRaw(cfg);
}


/**
 * Tools the user NAMED in the Setup check that no adapter knows (v3.78.0) —
 * "Custom tool…". Stored as the display names the user typed (already
 * normalised by the route with `normaliseHarness`), per machine, never synced.
 * The shape is validated on READ as well as write: a hand-edited config file
 * can never put anything but a short plain name into a view.
 */
export const SETUP_CUSTOM_TOOL_RE = /^[A-Za-z0-9 ._-]{1,40}$/;
export const SETUP_CUSTOM_TOOLS_MAX = 12;

export function getSetupCustomTools() {
  const cfg = readRaw();
  const raw = Array.isArray(cfg.setupCustomTools) ? cfg.setupCustomTools : [];
  const seen = new Set();
  const out = [];
  for (const x of raw) {
    if (typeof x !== 'string') continue;
    const name = x.trim();
    if (!SETUP_CUSTOM_TOOL_RE.test(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
    if (out.length >= SETUP_CUSTOM_TOOLS_MAX) break;
  }
  return out;
}

export function setSetupCustomTools(names) {
  const cfg = readRaw();
  const seen = new Set();
  const list = [];
  for (const x of Array.isArray(names) ? names : []) {
    if (typeof x !== 'string') continue;
    const name = x.trim();
    if (!SETUP_CUSTOM_TOOL_RE.test(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    list.push(name);
  }
  const capped = list.slice(0, SETUP_CUSTOM_TOOLS_MAX);
  if (capped.length) cfg.setupCustomTools = capped; else delete cfg.setupCustomTools;
  writeRaw(cfg);
  return getSetupCustomTools();
}

// ── Shared Brain feature flag (v3.0.0+) ─────────────────────────────────────
// When false (default), Shared Brain routes return 404 and the UI hides the
// section. Circuit-breaker: if a Shared Brain bug ships, a hotfix can flip
// the flag globally without rolling back any code. See docs/shared-brain-design.md.

/** Returns true if the Shared Brain feature is enabled for this install. */
export function getSharedBrainEnabled() {
  const cfg = readRaw();
  return cfg.sharedBrainEnabled === true;
}

/** Enables or disables the Shared Brain feature. */
export function setSharedBrainEnabled(enabled) {
  const cfg = readRaw();
  cfg.sharedBrainEnabled = !!enabled;
  writeRaw(cfg);
  return getSharedBrainEnabled();
}

// ── The GitHub READ-ONLY token (v3.65.2) ────────────────────────────────────
//
// ── WHAT IS LEFT OF IT (v4.20.0, F66) ──────────────────────────────────────
// Until v4.19.0 ONE read-only token was kept under `githubReadToken`. Since
// v4.20.0 each GitHub owner has its own (`githubReadTokens`, below); nothing
// writes this key any more. An install that has one keeps reading with it.
//
// ── THE KEY NAME IS TYPED HERE, NOT IMPORTED, AND THAT IS DELIBERATE ────────
// github-read-client.js exports GITHUB_READ_TOKEN_KEY, but it also holds a
// fetch site, and this module sits on the static import graph that
// scripts/test-tray-summary.js walks to prove the menubar widget can reach no
// network. The store reaches the client by DYNAMIC import for the same reason.
// scripts/test-github-read-token.js pins the two strings equal, so they cannot
// drift apart silently.
//
// ── WHAT NEVER LEAVES THESE FUNCTIONS ───────────────────────────────────────
// The value, or any part of it. Not in a return, not in a thrown message, not
// in a log line. A refusal says what SHAPE was expected; the status says
// presence and the kind.
const GITHUB_READ_TOKEN_FIELD = 'githubReadToken';

/** Fine-grained (`github_pat_…`) and classic (`ghp_…`) PATs — the two shapes
 *  GitHub issues for a person. Bounded on both sides because the value goes
 *  into an HTTP header; a real fine-grained token is 93 characters and a
 *  classic one 40. Anything else — an OAuth `gho_`, a masked display value
 *  carrying `•` or `…`, a pasted line with a space in it — is refused. */
const GITHUB_TOKEN_SHAPES = Object.freeze([
  { kind: 'fine-grained', re: /^github_pat_[A-Za-z0-9_]{20,240}$/ },
  { kind: 'classic',      re: /^ghp_[A-Za-z0-9]{20,100}$/ },
]);

/** 'fine-grained' | 'classic' | null — from the PREFIX, which is not secret. */
export function githubTokenKind(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  for (const s of GITHUB_TOKEN_SHAPES) if (s.re.test(v)) return s.kind;
  return null;
}

/**
 * `{present, kind}` — NEVER the value or a part of it (v4.20.0: not its last four characters either).
 *
 * `present` uses the SAME test `readGitHubReadToken` applies before it will
 * read with a token (a trimmed string of at least 20 characters), so this
 * status can never say "saved" about a value the reader would then refuse,
 * or "none" about one it would use. A hand-edited value of an unrecognised
 * shape is `present` with `kind: null` — reported, not guessed.
 */
export function getGithubReadTokenStatus() {
  const raw = readRaw()[GITHUB_READ_TOKEN_FIELD];
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (v.length < 20) return { present: false, kind: null };
  return { present: true, kind: githubTokenKind(v) };
}

/** A typed refusal. `code` is what a route maps to a status; the message
 *  names the expected shape and never includes any part of the input. */
class GithubReadTokenError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GithubReadTokenError';
    this.code = code;
  }
}

/**
 * Read the config STRICTLY for a credential write. `readRaw()` answers `{}`
 * for an unparseable file, and every setter in this module then writes that
 * `{}` back — which, for a file holding the user's API keys, would erase them
 * as a side effect of saving an unrelated token. This writer refuses instead.
 * (The older setters keep their behaviour; changing it is not this release's.)
 */
function readRawForCredentialWrite() {
  const f = configFile();
  if (!existsSync(f)) return {};
  let parsed;
  try { parsed = JSON.parse(readFileSync(f, 'utf8')); }
  catch {
    throw new GithubReadTokenError('config_unreadable',
      '.curator-config.json could not be read as JSON, so nothing was written to it — '
      + 'saving now would have replaced every setting in it.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GithubReadTokenError('config_unreadable',
      '.curator-config.json does not hold a settings object, so nothing was written to it.');
  }
  return parsed;
}

/**
 * Remove the key entirely (not `''` — an absent key is what the reader has
 * always treated as "none saved", and the file then says nothing about a
 * token at all). Every other key is carried through untouched. A config with
 * no token is NOT rewritten, so a Disconnect on a clean install creates no
 * file and moves no mtime.
 */
export function clearGithubReadToken() {
  const cfg = readRawForCredentialWrite();
  if (Object.prototype.hasOwnProperty.call(cfg, GITHUB_READ_TOKEN_FIELD)) {
    delete cfg[GITHUB_READ_TOKEN_FIELD];
    writeRaw(cfg);
  }
  return getGithubReadTokenStatus();
}

/** The key name, for the suite that pins it against github-read-client.js. */
export const __GITHUB_READ_TOKEN_FIELD = GITHUB_READ_TOKEN_FIELD;

// ── One read-only token per GitHub owner (v4.20.0, F66) ──────────────────────
//
// A fine-grained token reaches ONE user or ONE organization, so a person whose
// code lies with three owners needs three tokens. `githubReadTokens` holds them:
// { "<owner, lower case>": "<token>" }. `githubReadToken` above is the one token
// of v4.19.0 and earlier. It is never moved or dropped by an update: it goes on
// reading for every owner without a token of its own, and goes only when a save
// leaves no owner in use that still needs it (or the person removes it).
// v4.19.0 carries `githubReadTokens` through its own writes untouched.
const GITHUB_READ_TOKENS_FIELD = 'githubReadTokens';
export const __GITHUB_READ_TOKENS_FIELD = GITHUB_READ_TOKENS_FIELD;
const GITHUB_OWNER_RE = /^[a-z0-9][a-z0-9-]{0,38}$/i;

/** A GitHub owner as the key its token is kept under, or null. */
export function codeOwnerKey(owner) {
  return typeof owner === 'string' && GITHUB_OWNER_RE.test(owner) ? owner.toLowerCase() : null;
}
/** The owners that have a usable token of their own: [{ owner, kind }]. NEVER a value. */
export function getCodeTokenOwners() {
  const map = readRaw()[GITHUB_READ_TOKENS_FIELD];
  if (!isPlainObject(map)) return [];
  return Object.keys(map).filter((o) => codeOwnerKey(o) === o && typeof map[o] === 'string' && map[o].trim().length >= 20)
    .sort().map((owner) => ({ owner, kind: githubTokenKind(map[owner]) }));
}

/**
 * Save the read-only token of one owner. The caller (github-access.js) has asked
 * GitHub first. `ownersInUse` = every owner this computer reads code from, or
 * null when that is not known for certain: the token of v4.19.0 is removed in the
 * same write only when each of them now has one of its own.
 * → { owners, legacy } (what is saved; never a value). Throws a GithubReadTokenError with a `code`.
 */
export function setCodeToken(owner, token, { ownersInUse = null } = {}) {
  const key = codeOwnerKey(owner);
  if (!key) throw new GithubReadTokenError('invalid_owner', 'That is not the name of a GitHub account or organization.');
  const v = typeof token === 'string' ? token.trim() : '';
  if (!githubTokenKind(v)) {
    throw new GithubReadTokenError('invalid_token',
      'That is not a GitHub personal access token. Paste the whole token: a fine-grained one starts '
      + 'with "github_pat_", a classic one with "ghp_", and neither contains spaces.');
  }
  const cfg = readRawForCredentialWrite();
  const map = isPlainObject(cfg[GITHUB_READ_TOKENS_FIELD]) ? { ...cfg[GITHUB_READ_TOKENS_FIELD] } : {};
  map[key] = v;
  cfg[GITHUB_READ_TOKENS_FIELD] = map;
  if (Array.isArray(ownersInUse) && ownersInUse.length
    && ownersInUse.every((o) => { const k = codeOwnerKey(o); return k !== null && Object.hasOwn(map, k) && githubTokenKind(map[k]) !== null; })) {
    delete cfg[GITHUB_READ_TOKEN_FIELD];
  }
  writeRaw(cfg);
  return { owners: getCodeTokenOwners(), legacy: getGithubReadTokenStatus().present };
}

/** Remove one owner's token; every other key stays. A file without it is not rewritten. → true when something was removed. */
export function clearCodeToken(owner) {
  const key = codeOwnerKey(owner);
  const cfg = readRawForCredentialWrite();
  const map = cfg[GITHUB_READ_TOKENS_FIELD];
  if (!key || !isPlainObject(map) || !Object.hasOwn(map, key)) return false;
  const rest = { ...map };
  delete rest[key];
  if (Object.keys(rest).length) cfg[GITHUB_READ_TOKENS_FIELD] = rest; else delete cfg[GITHUB_READ_TOKENS_FIELD];
  writeRaw(cfg);
  return true;
}

// ── v4.21.0 (WP5): the Phone & web read token ───────────────────────────────
// ONE read-only token for the Backup repository, the row "Phone & web" of
// Setup › GitHub access (github-access.js saves it, after its own check). It is
// read by cloud-config.js readPhoneToken() for the deploy and for the server's
// admin channel. The key is cloud-config.js PHONE_TOKEN_FIELD (pinned equal in
// scripts/test-phone-flow.js; not imported here: cloud-config imports this file).
const CLOUD_READ_TOKEN_FIELD = 'cloudReadToken';
export const __CLOUD_READ_TOKEN_FIELD = CLOUD_READ_TOKEN_FIELD;

/** Is a Phone & web token saved? Never its value. */
export function hasPhoneToken() {
  const v = readRaw()[CLOUD_READ_TOKEN_FIELD];
  return typeof v === 'string' && githubTokenKind(v.trim()) !== null;
}

/** Save the Phone & web token (the caller has checked it with GitHub). Throws a GithubReadTokenError with a `code`. */
export function setPhoneToken(token) {
  const v = typeof token === 'string' ? token.trim() : '';
  if (!githubTokenKind(v)) {
    throw new GithubReadTokenError('invalid_token',
      'That is not a GitHub personal access token. Paste the whole token: a fine-grained one starts '
      + 'with "github_pat_", a classic one with "ghp_", and neither contains spaces.');
  }
  const cfg = readRawForCredentialWrite();
  cfg[CLOUD_READ_TOKEN_FIELD] = v;
  writeRaw(cfg);
  return { saved: true };
}

/** Remove the Phone & web token. A file without it is not rewritten. → true when something was removed. */
export function clearPhoneToken() {
  const cfg = readRawForCredentialWrite();
  if (!Object.hasOwn(cfg, CLOUD_READ_TOKEN_FIELD)) return false;
  delete cfg[CLOUD_READ_TOKEN_FIELD];
  writeRaw(cfg);
  return true;
}

// ── Background mode (the menubar widget) ────────────────────────────────────
//
// ── WHY THIS IS A TOP-LEVEL FIELD AND NOT A `ui.*` ONE ─────────────────────
// The obvious home is v3.28.0's UI_STATE_SPEC allow-list, three hundred lines
// below. It does not fit, and the reason is structural rather than stylistic:
// EVERY field in that table is `monotonic`, `writeOnce`, or a single one-way
// `clearable` dismissal, because the whole point of that mechanism is that a
// CONSENT cannot be silently downgraded. `setUiState` enforces exactly that —
// `current !== null && (spec.monotonic || spec.writeOnce)` refuses the second
// write, and a `null` clear is refused unless the field is `clearable`.
//
// A background-mode preference is a two-way toggle a user may flip as often
// as they like. There is no shape in that spec that expresses it: made
// monotonic it could be turned on once and never off; made clearable it would
// have two values where it needs three. So it goes where the other freely
// re-writable preferences already live — beside `sharedBrainEnabled`,
// `defaultDomain` and `releaseChannel`, in the same file, written by the same
// single owner.
//
// The DISMISSAL of the in-app offer to turn this on IS a `ui.*` field, and
// that is not a contradiction: "I have been asked, do not ask again" is
// one-way, which is precisely the shape that table exists for. Two fields,
// two mechanisms.
//
// ── A NAMED STRING, NOT A BOOLEAN ──────────────────────────────────────────
// Following install-mode.js and releaseChannel: a fourth mode is a row in a
// table rather than a second field. It also makes the illegal combination
// unrepresentable — two booleans ("show a tray" / "hide the Dock") admit
// `no tray, no Dock`, which is an app with no way to reach it.
//
// ── DEFAULT IS `window`, AND THE REASON IS NOT CAUTION ─────────────────────
// A fresh install has no agent traffic, so an on-by-default menubar icon's
// only possible content is its empty state. That is the worst first
// impression the feature can make, and it teaches the user the icon is not
// worth clicking. Apple's HIG says the same from the other side: let people,
// not the app, decide what goes in the menu bar. It is also what makes this
// a no-op for every existing install — one code path, no `installOrigin`
// cleverness.
//
// ── LENIENT READ, STRICT WRITE, AND THE ASYMMETRY IS DELIBERATE ────────────
// `resolveBackgroundMode` is fail-safe: absent, unrecognised, or written by a
// NEWER build all resolve to `window`, the same direction paths.js takes for
// install-mode detection and releaseChannel takes for its channel. An install
// must keep launching whatever is in that file.
//
// `setBackgroundMode` REFUSES an unrecognised value instead of coercing it.
// Coercing would let the Settings UI report "tray-only saved" while the file
// holds `window` — a screen asserting something false about the user's own
// choice, which is the failure this repo names most often. A refusal the
// caller can see is the correct answer to a value we will not store.
//
// Null-prototype table + Object.hasOwn, exactly as RELEASE_CHANNELS does:
// an object literal inherits from Object.prototype, so a truthiness gate
// would resolve '__proto__' and 'constructor' to a mode.
//
// THE TWO GUARDS ARE REDUNDANT WITH EACH OTHER, AND THAT IS MEASURED RATHER
// THAN ASSUMED — do not delete one as dead weight. Mutating EITHER alone runs
// GREEN across the whole suite: `Object.create(null)` makes the prototype keys
// absent, so `hasOwn` has nothing left to reject; `hasOwn` rejects them anyway,
// so the null prototype has nothing left to prevent. Removing BOTH reds five
// assertions and makes 'constructor', 'toString', 'valueOf', 'hasOwnProperty'
// and '__proto__' resolve to a mode. So this is defence in depth with an
// observable failure only at the pair — the same shape journalFacts records for
// `harnessShared`, and the same shape RELEASE_CHANNELS already ships.
const BACKGROUND_MODES = Object.freeze(Object.assign(Object.create(null), {
  // No menubar presence at all. The Dock icon and the window behave exactly
  // as they did before this field existed.
  window: Object.freeze({ tray: false, dock: true }),
  // Menubar icon AND Dock icon.
  tray: Object.freeze({ tray: true, dock: true }),
  // Menubar icon only — the Dock icon is hidden.
  'tray-only': Object.freeze({ tray: true, dock: false }),
}));

const DEFAULT_BACKGROUND_MODE = 'window';

// Module-load invariant, the same DESIGNED LOUD FAILURE releaseChannel uses
// below and install-mode.js uses for its capability records. `backgroundModeCaps`
// indexes the table with the resolved name, so a DEFAULT the table does not
// define would throw at a call site — in the desktop shell's startup path,
// before a window exists to show the error in. This can only fire on a source
// edit, so failing at import reds `npm test` on the spot.
if (!Object.hasOwn(BACKGROUND_MODES, DEFAULT_BACKGROUND_MODE)) {
  throw new Error(
    `DEFAULT_BACKGROUND_MODE is "${DEFAULT_BACKGROUND_MODE}", which BACKGROUND_MODES does not define ` +
    `(defined: ${Object.keys(BACKGROUND_MODES).join(', ') || 'none'}).`
  );
}

/**
 * The mode names this build OFFERS on this platform. Sole source of truth for
 * callers. On Windows `tray-only` is left out (audit minor 7, 2026-11-20): the
 * desktop shell does not hide the taskbar button (desktop/lib/background-mode.js
 * explains why), so Settings must not offer a choice that does nothing. Every
 * other platform: the whole table, unchanged.
 */
export function backgroundModeNames({ platform = getPlatform() } = {}) {
  const names = Object.keys(BACKGROUND_MODES);
  return platform === 'win32' ? names.filter((m) => m !== 'tray-only') : names;
}

/**
 * Fail-safe resolver. Anything that is not a defined mode name — absent,
 * null, a number, an object, a prototype key, a mode a newer build wrote —
 * resolves to `window`. Exported separately from the getter so the asymmetry
 * can be tested without touching the filesystem.
 */
export function resolveBackgroundMode(raw) {
  return (typeof raw === 'string' && Object.hasOwn(BACKGROUND_MODES, raw))
    ? raw
    : DEFAULT_BACKGROUND_MODE;
}

/** The resolved mode for this install. Never throws, never returns null. */
export function getBackgroundMode() {
  const mode = resolveBackgroundMode(readRaw().backgroundMode);
  // Windows: a stored `tray-only` (written before it stopped being offered)
  // is what the shell does with it — the tray icon, taskbar button kept.
  if (mode === 'tray-only' && getPlatform() === 'win32') return 'tray';
  return mode;
}

/**
 * `{ mode, tray, dock }` — what the desktop shell has to decide before it
 * creates anything. Resolved AGAIN rather than trusting the getter's
 * contract, so the table lookup is TOTAL BY CONSTRUCTION; the same discipline
 * getReleaseRef() applies for the same reason.
 */
export function getBackgroundModeCaps() {
  const mode = resolveBackgroundMode(getBackgroundMode());
  const caps = BACKGROUND_MODES[mode];
  return { mode, tray: caps.tray, dock: caps.dock };
}

/**
 * Records the mode. Returns `{ ok, mode, reason }`.
 *
 * On refusal `mode` is the mode still in force, NOT the one that was asked
 * for — so a caller that renders the returned value shows the truth even if
 * it ignores `ok`. `reason` is `'invalid_value'` and nothing else today.
 */
export function setBackgroundMode(mode) {
  // The last test is Windows-only (backgroundModeNames leaves `tray-only` out
  // there); it is NOT a third guard against prototype keys.
  if (typeof mode !== 'string' || !Object.hasOwn(BACKGROUND_MODES, mode)
      || (mode === 'tray-only' && getPlatform() === 'win32')) {
    return { ok: false, mode: getBackgroundMode(), reason: 'invalid_value' };
  }
  const cfg = readRaw();
  cfg.backgroundMode = mode;
  writeRaw(cfg);
  return { ok: true, mode: getBackgroundMode(), reason: null };
}

// ── UI detail: the app-wide Pro switch (v4.2, contract 2026-11-26) ──────────
//
// `uiDetail` is how much each view SHOWS: 'simple' (the default) or 'pro'
// (every detail and control). It never changes what the app DOES — no write,
// fetch or check reads it; only src/public/next/shared/pro.js does.
//
// A TOP-LEVEL FIELD BESIDE `backgroundMode`, NOT A `ui.*` FIELD. The UI_STATE
// table below only expresses monotonic, write-once or clearable consents; a
// preference that goes both ways for ever is the shape backgroundMode already
// has, so it is stored the same way. This computer only: .curator-config.json
// is never synced, so two computers may differ, as the theme does.
//
// LENIENT READ, STRICT WRITE — the backgroundMode asymmetry, for its reason.
// Absent, unknown, a prototype key or a value a newer build wrote all read as
// 'simple' (the owner's decision: everyone starts in the simple view, existing
// installs too — no migration, no seeding). A damaged file reads as 'simple'
// too, because readRaw() answers {} for it. A write of anything else is
// REFUSED, never coerced, so the switch can never report a value the file
// does not hold. The write goes through writeRaw(), the module's single
// writer, so a damaged file refuses it with config_unreadable (F2's rule).
//
// Null-prototype table + Object.hasOwn, as BACKGROUND_MODES and
// RELEASE_CHANNELS do, for the same prototype-key reason.
const UI_DETAILS = Object.freeze(Object.assign(Object.create(null), {
  simple: true,
  pro: true,
}));
const DEFAULT_UI_DETAIL = 'simple';

/** The value names this build understands. */
export function uiDetailNames() {
  return Object.keys(UI_DETAILS);
}

/** Fail-safe resolver: anything that is not a defined name reads as 'simple'. */
export function resolveUiDetail(raw) {
  return (typeof raw === 'string' && Object.hasOwn(UI_DETAILS, raw)) ? raw : DEFAULT_UI_DETAIL;
}

/** The resolved value for this computer. Never throws, never returns null. */
export function getUiDetail() {
  try {
    return resolveUiDetail(readRaw().uiDetail);
  } catch {
    return DEFAULT_UI_DETAIL;
  }
}

/**
 * Records the value. Returns `{ ok, uiDetail, reason }`; on refusal `uiDetail`
 * is the value still in force and `reason` is 'invalid_value'. A damaged
 * settings file THROWS ConfigFileUnreadableError (code config_unreadable)
 * from writeRaw — the caller maps it to 409.
 */
export function setUiDetail(value) {
  if (typeof value !== 'string' || !Object.hasOwn(UI_DETAILS, value)) {
    return { ok: false, uiDetail: getUiDetail(), reason: 'invalid_value' };
  }
  const cfg = readRaw();
  // Already stored: nothing to write. Only a READABLE file can hold the
  // value (a damaged one reads as {}), so this never answers "saved" over a
  // damaged file — that case falls through to writeRaw, which refuses it.
  if (cfg.uiDetail === value) return { ok: true, uiDetail: value, reason: null };
  cfg.uiDetail = value;
  writeRaw(cfg);
  return { ok: true, uiDetail: getUiDetail(), reason: null };
}

// ── The Setup panel's width (A33, v4.17.1) ─────────────────────────────────
//
// `setupDock` is how wide the Setup panel docks on THIS computer: 'normal'
// (420 px, the default) or 'wide' (about half the window; shell.css draws it).
// It never changes what the app DOES — only views/setup/wire.js reads it, to
// paint body.setup-wide. Stored the way `uiDetail` is, for its reasons: a
// top-level field, this computer only (.curator-config.json is never synced),
// so the Electron window and a browser tab on one computer agree.
// LENIENT READ (absent, unknown, a prototype key, a damaged file → 'normal'),
// STRICT WRITE (anything else refused, never coerced; writeRaw refuses a
// damaged file with config_unreadable).
const SETUP_DOCKS = Object.freeze(Object.assign(Object.create(null), { normal: true, wide: true }));
const DEFAULT_SETUP_DOCK = 'normal';

/** The value names this build understands. */
export function setupDockNames() { return Object.keys(SETUP_DOCKS); }

/** Fail-safe resolver: anything that is not a defined name reads as 'normal'. */
export function resolveSetupDock(raw) {
  return (typeof raw === 'string' && Object.hasOwn(SETUP_DOCKS, raw)) ? raw : DEFAULT_SETUP_DOCK;
}

/** The resolved value for this computer. Never throws. */
export function getSetupDock() {
  try { return resolveSetupDock(readRaw().setupDock); } catch { return DEFAULT_SETUP_DOCK; }
}

/** Records the value → { ok, setupDock, reason }. A damaged settings file THROWS config_unreadable. */
export function setSetupDock(value) {
  if (typeof value !== 'string' || !Object.hasOwn(SETUP_DOCKS, value)) {
    return { ok: false, setupDock: getSetupDock(), reason: 'invalid_value' };
  }
  const cfg = readRaw();
  if (cfg.setupDock === value) return { ok: true, setupDock: value, reason: null };
  cfg.setupDock = value;
  writeRaw(cfg);
  return { ok: true, setupDock: getSetupDock(), reason: null };
}

// ── The map beside Ask (Constellation, 2026-12-05) ─────────────────────────
//
// `constellation` is ONE top-level object, this computer only (the file is
// never synced), stored the way `uiDetail` is: LENIENT READ, STRICT WRITE.
//   mode     'auto' | 'full' | 'light' | 'off'   (default 'auto'; CN-1)
//   mapOpen  boolean                              (default false; CN-3)
//   tier     { level: 'soft'|'light'|'still', at: ISO } | null   (default null; the level the
//            browser measured here and when, shared/constellation/tiers.js. v4.21 and
//            before kept a bare word, lowered by one slow moment: it reads as null, so
//            that computer is measured afresh. Choosing a mode forgets it.)
// Absent, damaged, a prototype key or a value a newer build wrote read as the
// default for THAT field only. A write of anything else is refused, never
// coerced; it goes through writeRaw(), so a damaged file refuses it with
// config_unreadable. Nothing on a write path of the wiki reads it; `mode: 'off'`
// is read by constellation-jobs.js (no worker, no cache write).
const CONSTELLATION_MODES = Object.freeze(Object.assign(Object.create(null), {
  auto: true, full: true, light: true, off: true,
}));
const CONSTELLATION_LEVELS = Object.freeze(['soft', 'light', 'still']);
/** { level, at } with nothing else, or null. */
function measuredLevel(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).sort().join() !== 'at,level') return null;
  if (!CONSTELLATION_LEVELS.includes(v.level) || typeof v.at !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]{8,12}Z$/.test(v.at) || !Number.isFinite(Date.parse(v.at))) return null;
  return { level: v.level, at: v.at };
}
export const CONSTELLATION_DEFAULTS = Object.freeze({ mode: 'auto', mapOpen: false, tier: null, layers: null });

// ── Layers (CN-25, 2026-12-06): which map layers are on, this computer only ──
// LayersState = { on: { titles, links: 'answer'|'all', read, earlier, domains,
// types, mostLinked, orphans, recent: 'off'|'week'|'month',
// [summaries], [entities], [concepts], [others] } }. The VIEW
// (Research / Everything / Custom) is derived in the browser, never stored.
// ONE validator: the setting below AND a saved view in a conversation
// (routes/chat.js PUT …/views) both go through it. Every one of the nine keys
// is required with its type; keys this build does not know are DROPPED (a newer
// build's layer never makes an older build refuse the whole state).
//
// Amendment 7 (MAP-1, 2026-12-06): the four PAGE-TYPE keys are OPTIONAL
// booleans — absent reads as on (the browser's normalizeLayers fills them in),
// present they must be booleans (a mistyped one is refused like the nine), and
// they are kept only when present, so an old-shape state (nine keys) comes back
// byte-identical. `types` keeps its on-disk name (it is the Shapes row): saved
// views sync with conversations, and a build before Amendment 7 REQUIRES the
// nine keys and DROPS these four — it accepts a new view, and re-saving it
// there loses only its type filter (no migration, by design).
const LAYER_BOOL_KEYS = Object.freeze(['titles', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans']);
const LAYER_TYPE_KEYS = Object.freeze(['summaries', 'entities', 'concepts', 'others']);
const LAYER_LINKS = Object.freeze(['answer', 'all']);
const LAYER_RECENT = Object.freeze(['off', 'week', 'month']);
export function validateLayersState(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const on = v.on;
  if (!on || typeof on !== 'object' || Array.isArray(on)) return null;
  const own = (k) => (Object.prototype.hasOwnProperty.call(on, k) ? on[k] : undefined);
  const out = {};
  for (const k of LAYER_BOOL_KEYS) {
    if (typeof own(k) !== 'boolean') return null;
  }
  const links = own('links');
  const recent = own('recent');
  if (typeof links !== 'string' || !LAYER_LINKS.includes(links)) return null;
  if (typeof recent !== 'string' || !LAYER_RECENT.includes(recent)) return null;
  for (const k of LAYER_TYPE_KEYS) {
    const t = own(k);
    if (t !== undefined && typeof t !== 'boolean') return null;
  }
  out.titles = own('titles'); out.links = links; out.read = own('read'); out.earlier = own('earlier');
  out.domains = own('domains'); out.types = own('types'); out.mostLinked = own('mostLinked');
  out.orphans = own('orphans'); out.recent = recent;
  for (const k of LAYER_TYPE_KEYS) if (typeof own(k) === 'boolean') out[k] = own(k);
  return { on: out };
}

/** Fail-safe resolver: each field falls back to its own default. */
export function resolveConstellationSettings(raw) {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const own = (k) => Object.prototype.hasOwnProperty.call(r, k) ? r[k] : undefined;
  const mode = own('mode');
  return {
    mode: (typeof mode === 'string' && Object.hasOwn(CONSTELLATION_MODES, mode)) ? mode : CONSTELLATION_DEFAULTS.mode,
    mapOpen: own('mapOpen') === true,
    tier: measuredLevel(own('tier')),
    layers: validateLayersState(own('layers')),
  };
}

/** The resolved settings for this computer. Never throws. */
export function getConstellationSettings() {
  try {
    return resolveConstellationSettings(readRaw().constellation);
  } catch {
    return { ...CONSTELLATION_DEFAULTS };
  }
}

/**
 * Is `body` a valid partial update? A plain object with at least one key, every
 * key one of mode / mapOpen / tier, every value one this build understands.
 * Returns the patch (own keys only) or null.
 */
export function validateConstellationPatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.getPrototypeOf(body) !== Object.prototype && Object.getPrototypeOf(body) !== null) return null;
  const keys = Object.keys(body);
  if (keys.length === 0 || keys.length > 4) return null;
  const patch = {};
  for (const k of keys) {
    let v = body[k];
    if (k === 'mode') {
      if (typeof v !== 'string' || !Object.hasOwn(CONSTELLATION_MODES, v)) return null;
    } else if (k === 'mapOpen') {
      if (typeof v !== 'boolean') return null;
    } else if (k === 'tier') {
      if (v !== null) { v = measuredLevel(v); if (!v) return null; }
    } else if (k === 'layers') {
      // null clears the remembered layers (the browser's defaults apply again).
      if (v !== null) { v = validateLayersState(v); if (!v) return null; }
    } else {
      return null;
    }
    patch[k] = v;
  }
  return patch;
}

/**
 * Records a partial update. Returns `{ ok, settings, reason }`; a refused body
 * changes nothing (reason 'invalid_value'). A damaged settings file THROWS
 * ConfigFileUnreadableError from writeRaw — the caller maps it to 409.
 */
export function setConstellationSettings(body) {
  const patch = validateConstellationPatch(body);
  if (!patch) return { ok: false, settings: getConstellationSettings(), reason: 'invalid_value' };
  const cfg = readRaw();
  const current = resolveConstellationSettings(cfg.constellation);
  const next = { ...current, ...(patch.mode !== undefined ? { tier: null } : {}), ...patch };
  const stored = cfg.constellation;
  const same = stored && typeof stored === 'object' && !Array.isArray(stored)
    && stored.mode === next.mode && stored.mapOpen === next.mapOpen && JSON.stringify(stored.tier) === JSON.stringify(next.tier)
    && JSON.stringify(validateLayersState(stored.layers)) === JSON.stringify(next.layers)
    && Object.keys(stored).length === (next.layers ? 4 : 3);
  if (same) return { ok: true, settings: next, reason: null };
  // `layers` is stored only when set, so a file written before Layers is unchanged
  // by a write of the other three keys.
  const { layers, ...rest } = next;
  cfg.constellation = layers ? { ...rest, layers } : rest;
  writeRaw(cfg);
  return { ok: true, settings: getConstellationSettings(), reason: null };
}

// ── Release channel ─────────────────────────────────────────────────────────
//
// ── WHAT THIS IS, AND WHAT IT DELIBERATELY IS NOT ──────────────────────────
// The recorded gap is "rollback is forward-only, a revert reaching users only
// as another update" (v3.18.0, v3.19.0, v3.20.0, all still open). A release
// CHANNEL does not fix that. It buys CONTAINMENT — a bad release is found by
// users on a pre-release ref and never reaches the ref everyone else tracks —
// and containment is worth nothing to a user who is ALREADY on the bad
// release. The recovery half of the problem is a manual tag checkout; it is
// documented behind the Software-update info mark in views/settings.js, and
// the exact commands there were verified end to end against a clone made the
// way install.sh makes one.
//
// ── ONE CHANNEL IS DEFINED, ON PURPOSE ─────────────────────────────────────
// `origin` has no pre-release branch (verified with `git ls-remote --heads`:
// main, four release/* snapshots and five dated topic branches, none of them a
// channel). Shipping `beta` as a selectable value before that branch exists
// gives the user a setting that breaks their updater, and creating the branch
// as an alias of main gives a channel whose two values point at the same
// commit — containment of nothing, wearing the label of containment. This
// project has been burned by exactly that shape twice (v3.9.1 found "anything
// can be reverted from the Sync tab" at eight sites for a feature that has
// never existed; v3.24.0 cut a "so nothing is lost" line that was false twice
// over). So the table below has ONE entry and there is deliberately no setter:
// what ships today is the RESOLVER and its fail-safe, not a feature.
//
// ── THE TRAP THE SECOND ENTRY WILL WALK INTO — READ BEFORE ADDING ONE ──────
// A second entry is NOT just a row in this table. install.sh clones with
// `git clone --depth 1`, and `--depth 1` implies `--single-branch`, so every
// standard install's refspec is exactly:
//     +refs/heads/main:refs/remotes/origin/main
// MEASURED on a clone made that way: 1 commit, 0 tags, and `refs/remotes`
// containing only origin/HEAD and origin/main. The consequence is that the
// obvious implementation — swapping the branch name into the two commands
// updateHandler already runs — is BROKEN ON EVERY STANDARD INSTALL even when
// the branch really does exist. Measured against a throwaway origin that HAD a
// `beta` branch:
//     git fetch origin beta          ->  " * branch  beta -> FETCH_HEAD"   (looks fine)
//     git reset --hard origin/beta   ->  fatal: ambiguous argument 'origin/beta'
// The fetch REPORTS SUCCESS and the reset then fails, which is the shape that
// convinces an implementer the fetch line proved it worked. A non-`main`
// channel must therefore fetch with an explicit refspec —
//     git fetch origin +refs/heads/<b>:refs/remotes/origin/<b>
// — which was measured creating the tracking ref and letting the reset
// resolve. That command shape is NOT written here, because nothing can reach
// it today and an unwired half is the thing this repo keeps having to delete.
//
// ── THE FAIL-SAFE ASYMMETRY ────────────────────────────────────────────────
// Absent or unrecognised resolves to `stable`, the same direction as
// paths.js's install-mode detection: the failure that is safe. A config
// written by a NEWER build (or by hand) that names a channel this build has
// never heard of must keep updating from the ref it has always used, never
// refuse and never guess. That property only has value if it ships BEFORE the
// second channel does, which is the whole argument for landing this now.
//
// Null-prototype AND Object.hasOwn: an object literal inherits from
// Object.prototype, so `CHANNELS['constructor']` is truthy and a truthiness
// gate would resolve '__proto__' and 'toString' to a channel. That is the
// v3.0.9 normalizeResponseStyle bug; it is closed here by construction as well
// as by the guard.
const RELEASE_CHANNELS = Object.freeze(Object.assign(Object.create(null), {
  stable: Object.freeze({ branch: 'main' }),
}));

const DEFAULT_RELEASE_CHANNEL = 'stable';

// Module-load invariant, the same DESIGNED LOUD FAILURE install-mode.js uses for
// its capability records. `getReleaseRef` indexes the table with the resolved
// name, so a DEFAULT naming a channel the table does not define would throw
// `Cannot read properties of undefined (reading 'branch')` — at a call site, at
// runtime, with a stack that names neither the constant nor the table. Found by
// mutating the default to 'beta': the guard suite reddened correctly and then
// CRASHED, which is the "crash instead of a named assertion" shape this repo has
// recorded twice. This can only fire on a source edit — the default is a
// build-time constant and never user input — so failing at import is right: it
// reds `npm test` on the spot instead of surfacing in an update path.
if (!Object.hasOwn(RELEASE_CHANNELS, DEFAULT_RELEASE_CHANNEL)) {
  throw new Error(
    `DEFAULT_RELEASE_CHANNEL is "${DEFAULT_RELEASE_CHANNEL}", which RELEASE_CHANNELS does not define ` +
    `(defined: ${Object.keys(RELEASE_CHANNELS).join(', ') || 'none'}). ` +
    'Every channel name must have a branch, or getReleaseRef() throws at its call site.'
  );
}

/** The channel names this build understands. Sole source of truth for callers. */
export function releaseChannelNames() {
  return Object.keys(RELEASE_CHANNELS);
}

/**
 * Fail-safe resolver. Anything that is not a defined channel name — absent,
 * null, a number, an object, a prototype key, a channel a newer build wrote —
 * resolves to `stable`. Exported separately from the getter so the asymmetry
 * can be tested without touching the filesystem.
 */
export function resolveReleaseChannel(raw) {
  return (typeof raw === 'string' && Object.hasOwn(RELEASE_CHANNELS, raw))
    ? raw
    : DEFAULT_RELEASE_CHANNEL;
}

/** The resolved channel name for this install. Never throws, never returns null. */
export function getReleaseChannel() {
  return resolveReleaseChannel(readRaw().releaseChannel);
}

/**
 * `{ channel, branch }` for the update paths in src/routes/config.js.
 *
 * On `stable` the branch is `main`, so every command string and every GitHub
 * URL built from this is byte-identical to the hardcoded ones it replaced —
 * which is the acceptance criterion for this change, pinned by
 * scripts/test-release-channel.js rather than argued for here.
 */
export function getReleaseRef() {
  // Resolved AGAIN rather than trusting getReleaseChannel's contract. Resolution
  // is idempotent, so this is a no-op on every input the shipped code produces —
  // but it makes the table lookup TOTAL BY CONSTRUCTION, and the lookup is what
  // builds a git command. The same discipline v3.23.1 applied to
  // `.curator-machine-id`: the value originates in a file, so it is re-validated
  // at the point of use, not merely where it was read.
  //
  // Found by mutation: breaking getReleaseChannel to return the raw file value
  // made this line throw `Cannot read properties of undefined (reading 'branch')`
  // at its call site — inside the update path, with a stack naming neither the
  // config key nor the table.
  const channel = resolveReleaseChannel(getReleaseChannel());
  return { channel, branch: RELEASE_CHANNELS[channel].branch };
}

// ── Durable UI state (v3.28.0) ───────────────────────────────────────────────
//
// ── WHY THIS EXISTS: THE PARTITION, NOT THE NAME ────────────────────────────
// Every /next preference lives in localStorage. A native shell (Electron
// BrowserWindow) has its OWN storage partition, so nothing in the user's
// browser carries across — and the trick that solved the /old -> /next cutover
// ("just read the same key names", NEXT-PHASE-PLAN R6) cannot help, because
// the problem is not what the key is CALLED, it is which partition it is IN.
//
// Only the state whose loss is a CORRECTNESS or TRUST failure moves here.
// The test applied, and the reason the list is four items and not fourteen:
//
//     Does losing it make the app state something FALSE about the user?
//
//   • aiHealthDisclosureSeen — a privacy CONSENT the user already gave. The
//     app re-asking is the single most visible "the update forgot me" symptom,
//     and it is the one where the thing forgotten is a consent.
//   • onboardingDismissed    — the app claims a fully set-up user has not set
//     up.
//   • installOrigin          — the app claims a native-app user came from the
//     pre-cutover browser interface and offers them /old. That offering
//     path (views/cutover-notice.js) was deleted in v3.41.0 along with the
//     rest of the pre-redesign shell — /old now just 302-redirects to /, so
//     this field's original consumer no longer exists. See below; this one
//     was not hypothetical when it was fixed, it was REPRODUCED. The field
//     is LEFT IN PLACE rather than removed, because dropping it would need
//     a persisted-config migration, which is not this change.
//   • cutoverNoticeDismissed — the app re-shows a one-time notice that was
//     dismissed. Same status as installOrigin above: the notice it gates
//     (views/cutover-notice.js) is gone since v3.41.0, so this field is now
//     dead weight kept only to avoid a config migration.
//
// Everything else in /next's localStorage is a per-device convenience whose
// loss is VISIBLE on the first frame and one click to restore (theme, font
// scale, last view, chat model/style/starred/recents), or — in the case of
// curator-ingest-activity-ack-v1 — is not lost in any observable sense at all,
// because src/brain/ingest-activity.js's records live in a module-level Map
// that dies with the process. A migration is by definition a new process, so
// there is nothing left for a carried-over ack list to acknowledge.
// scripts/test-ui-state.js enumerates the keys FROM DISK and fails on any new
// one that is in neither list, so this split cannot silently rot.
//
// ── WHY IT LIVES IN .curator-config.json AND NOT BESIDE IT ──────────────────
// That file is 0600 and holds API keys, so putting anything else in it is a
// real decision. Three reasons it is the right home:
//
//   1. The file is ALREADY a mixed config file, not a credential store:
//      sharedBrainEnabled, defaultDomain, aiHealth.costCeilingTokens and
//      selectedModels are all preferences with no secret in them. A `ui`
//      object is consistent with what is there, not a new category.
//   2. Every field here is WRITE-ONCE or MONOTONIC. The whole set is written
//      at most four times in an install's life, so the argument against
//      churning a credential file — more atomic-write windows, more chances
//      for a corrupt parse to take the API keys with it (readRaw() returns {}
//      on a bad parse) — barely applies. A high-frequency preference, e.g.
//      the theme, genuinely would not belong here, which is part of why it
//      stays local.
//   3. A second file means a SECOND writer of user config. config.js is the
//      sole owner of this path; two owners with two atomic writes is a class
//      of interleaving bug this repo has paid for elsewhere.
//
// It is NOT synced. getCuratorConfigFile() resolves under getUserDataDir();
// Personal Sync's git work-tree is getDomainsDir(). So "server-side" here
// means per-INSTALL, never cross-machine — which is why moving a preference
// here could not make two of the user's machines agree even if that were
// wanted.
//
// ── THE SHAPE IS AN ALLOW-LIST, AND THAT IS THE SECURITY PROPERTY ──────────
// These values arrive over an HTTP POST and land in the file that holds the
// user's API keys. setUiState() therefore accepts ONLY the literals named
// below — a value outside `values` is refused, not stored — so no attacker-
// chosen string ever reaches that file. On top of that:
//
//   • monotonic: true  — once recorded, it can never be cleared. A consent
//     cannot be silently downgraded to "not yet given" by a bug, a race, or a
//     hostile POST.
//   • clearable: true  — a null patch CLEARS it. Exactly one field has this,
//     and it is not a relaxation: views/onboarding.js's clearDismissed() is
//     reached from Settings' "Show setup guide", a deliberate UN-dismiss the
//     product offers on the principle that "a tour you can never get back is
//     worse than none". Making that field monotonic would have made a
//     shipping button silently stop persisting. The distinction is real and
//     narrow — an un-DISMISS is a thing the UI offers; an un-CONSENT is not,
//     and views/cutover-notice.js's own header said it had "no explicit
//     re-open path" (that view was deleted in v3.41.0 along with the rest
//     of the pre-redesign shell; /old now redirects to / instead of
//     serving anything, so there is nothing left to re-open).
//   • writeOnce: true  — recorded once and never re-decided, which is exactly
//     what views/cutover-notice.js's provenance record already promised in
//     its own header, before that file was deleted in v3.41.0. Enforcing it
//     here means the promise survives a client that forgets it.
//
// STATED RATHER THAN GLOSSED: for the fields whose `values` holds a SINGLE
// literal, the monotonic branch in setUiState is REDUNDANT with the
// allow-list for a value-shaped downgrade — a clear would have to be some
// other string, and no other string is accepted. What makes it load-bearing
// rather than decorative is the explicit null-clear path below, which
// `clearable` gates and which monotonic refuses; and the same branch is
// additionally exercised through installOrigin (two values, writeOnce).
//
// Values are stored as the SAME STRINGS the browser held ('yes', '1', 'pre'),
// not as booleans. That makes the client adapter an identity map — there is
// no encoding to get wrong — and makes "this is a no-op for existing users" a
// byte comparison rather than an argument.
const UI_STATE_SPEC = Object.freeze({
  aiHealthDisclosureSeen: Object.freeze({ values: Object.freeze(['yes']), monotonic: true }),
  onboardingDismissed:    Object.freeze({ values: Object.freeze(['1']),   clearable: true }),
  cutoverNoticeDismissed: Object.freeze({ values: Object.freeze(['1']),   monotonic: true }),
  installOrigin:          Object.freeze({ values: Object.freeze(['pre', 'post']), writeOnce: true }),
});

/** The field table, for the route and for scripts/test-ui-state.js. */
export function uiStateSpec() {
  return UI_STATE_SPEC;
}

/**
 * Reads durable UI state.
 *
 * Returns an object with EVERY field name present, valued either with the
 * stored string or with `null` for "not recorded". A field and its ABSENCE are
 * different facts and must not collapse into one value (v3.15.0's recorded
 * defect): `null` means "nobody has decided yet, decide now", which for
 * installOrigin is a completely different instruction from 'post'.
 *
 * Anything unrecognised on disk — a value from a future version, a half-written
 * string, a key some other tool squatted on — reads as null rather than being
 * trusted, matching readOrigin()'s rule in views/cutover-notice.js — that
 * view was deleted in v3.41.0 along with the rest of the pre-redesign
 * shell (/old now redirects to / instead of serving anything), but the
 * "unrecognised reads as null, never as trusted" rule it established is
 * preserved here.
 */
export function getUiState() {
  const cfg = readRaw();
  const stored = (cfg && typeof cfg.ui === 'object' && cfg.ui) ? cfg.ui : {};
  const out = {};
  for (const field of Object.keys(UI_STATE_SPEC)) {
    const v = Object.hasOwn(stored, field) ? stored[field] : null;
    out[field] = UI_STATE_SPEC[field].values.includes(v) ? v : null;
  }
  return out;
}

/**
 * Records durable UI state. `patch` is partial; unknown fields are ignored and
 * invalid values are refused.
 *
 * Returns `{ state, refused }` where `refused` names every field that was
 * asked for and NOT written, with the reason. A refusal that is merely
 * un-written is invisible to the caller, and this repo has a specific record
 * of that shape (setApiKeys' activation refusal, v3.16.x) — so it is reported.
 */
export function setUiState(patch) {
  const refused = [];
  const asked = (patch && typeof patch === 'object') ? patch : {};
  const cfg = readRaw();
  const before = getUiState();
  const next = (cfg && typeof cfg.ui === 'object' && cfg.ui) ? { ...cfg.ui } : {};
  let changed = false;

  for (const field of Object.keys(asked)) {
    if (!Object.hasOwn(UI_STATE_SPEC, field)) { refused.push({ field, reason: 'unknown_field' }); continue; }
    const spec = UI_STATE_SPEC[field];
    const value = asked[field];
    const current = before[field];

    // An explicit CLEAR. `null` is the only shape that expresses it, and only
    // a `clearable` field accepts it — everything else is refused by name, so
    // a clear aimed at the consent is an observable refusal rather than a
    // no-op somebody later reads as success.
    if (value === null) {
      if (!spec.clearable) { refused.push({ field, reason: 'not_clearable' }); continue; }
      if (current === null) continue;              // already clear — not a refusal
      delete next[field];
      changed = true;
      continue;
    }

    if (!spec.values.includes(value)) { refused.push({ field, reason: 'invalid_value' }); continue; }
    if (current === value) continue;               // already recorded — not a refusal
    // MONOTONIC / WRITE-ONCE. `current !== null` is the whole guard: a
    // recorded value is never replaced, so a consent cannot be downgraded and
    // a provenance verdict cannot be re-decided.
    if (current !== null && (spec.monotonic || spec.writeOnce)) {
      refused.push({ field, reason: spec.writeOnce ? 'already_recorded' : 'monotonic' });
      continue;
    }
    next[field] = value;
    changed = true;
  }

  if (changed) {
    cfg.ui = next;
    writeRaw(cfg);
  }
  return { state: getUiState(), refused };
}

// ── SETUP'S OWN STATE (the Setup release, S4; contract §6) ─────────────────
// `ui.setup` = { dismissed, agentsOnly, messaging } — per computer, never
// synced (this file lives under the user-data dir). A STRUCTURED field beside
// the literal table above, and just as closed: each key has its own allow-list
// (two booleans and one of 'agentlink' | 'copy' | null). An unknown key or a
// value outside its list is REFUSED and named, never stored; no free JSON ever
// reaches the file that holds the API keys. A stored value that is not on its
// list reads as the default.
const SETUP_STATE_SPEC = Object.freeze({
  dismissed: Object.freeze([true, false]),
  agentsOnly: Object.freeze([true, false]),
  messaging: Object.freeze(['agentlink', 'copy', null]),
});
const SETUP_STATE_DEFAULT = Object.freeze({ dismissed: false, agentsOnly: false, messaging: null });

/** The field table, for the route and the tests. */
export function setupStateSpec() { return SETUP_STATE_SPEC; }

/** Setup's stored choices, every key present (defaults where unrecorded). */
export function getSetupState() {
  const cfg = readRaw();
  const stored = cfg && cfg.ui && typeof cfg.ui === 'object' && cfg.ui.setup && typeof cfg.ui.setup === 'object' && !Array.isArray(cfg.ui.setup) ? cfg.ui.setup : {};
  const out = {};
  for (const k of Object.keys(SETUP_STATE_SPEC)) {
    const v = Object.hasOwn(stored, k) ? stored[k] : SETUP_STATE_DEFAULT[k];
    out[k] = SETUP_STATE_SPEC[k].includes(v) ? v : SETUP_STATE_DEFAULT[k];
  }
  return out;
}

/**
 * Records Setup's choices. `patch` must be a plain object; each key is checked
 * against its own allow-list. Returns `{ setup, refused }` (refused names
 * every key that was not written and why), like setUiState.
 */
export function setSetupState(patch) {
  const refused = [];
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { setup: getSetupState(), refused: [{ field: 'setup', reason: 'invalid_value' }] };
  }
  const before = getSetupState();
  const next = { ...before };
  let changed = false;
  for (const k of Object.keys(patch)) {
    if (!Object.hasOwn(SETUP_STATE_SPEC, k)) { refused.push({ field: 'setup.' + k, reason: 'unknown_field' }); continue; }
    const v = patch[k];
    if (!SETUP_STATE_SPEC[k].includes(v)) { refused.push({ field: 'setup.' + k, reason: 'invalid_value' }); continue; }
    if (next[k] !== v) { next[k] = v; changed = true; }
  }
  if (changed) {
    const cfg = readRaw();
    const ui = cfg && typeof cfg.ui === 'object' && cfg.ui ? { ...cfg.ui } : {};
    // v4.17.0: `goals` lives beside the three choices and is written only by
    // setSetupGoals — a write here keeps it as it is.
    const kept = ui.setup && typeof ui.setup === 'object' && !Array.isArray(ui.setup) && Object.hasOwn(ui.setup, 'goals') ? { goals: ui.setup.goals } : {};
    ui.setup = { ...next, ...kept };
    cfg.ui = ui;
    writeRaw(cfg);
  }
  return { setup: getSetupState(), refused };
}

// ── v4.17.0 — "What you came for" (Setup goals; contract §3.2) ─────────────
// Four ticks, the section ids. Get started always counts and is not a goal.
// Stored sorted, canonical, at `ui.setup.goals` of THIS computer's
// .curator-config.json (never synced). Absent = the default, which is derived
// from nothing that differs between computers (so both Macs read "of 4").
export const SETUP_GOAL_IDS = Object.freeze(['your-brain', 'team', 'connect', 'agents-brain']);
export const SETUP_GOALS_DEFAULT = Object.freeze(['your-brain', 'connect', 'agents-brain']);

/** A goals list in canonical order (SETUP_GOAL_IDS order), or null when it is not a valid subset. Pure. */
export function canonicalGoals(list) {
  if (!Array.isArray(list) || list.length > SETUP_GOAL_IDS.length) return null;
  if (!list.every((g) => typeof g === 'string' && SETUP_GOAL_IDS.includes(g))) return null;
  if (new Set(list).size !== list.length) return null;
  return SETUP_GOAL_IDS.filter((g) => list.includes(g));
}

/** `{chosen, source: 'chosen'|'default'}`. A stored value that is not a valid subset reads as the default. */
export function getSetupGoals() {
  let stored;
  try {
    const cfg = readRaw();
    stored = cfg && cfg.ui && typeof cfg.ui === 'object' && cfg.ui.setup && typeof cfg.ui.setup === 'object' ? cfg.ui.setup.goals : undefined;
  } catch { stored = undefined; }
  const c = stored === undefined ? null : canonicalGoals(stored);
  return c ? { chosen: c, source: 'chosen' } : { chosen: [...SETUP_GOALS_DEFAULT], source: 'default' };
}

/**
 * Store the person's choice (a valid subset, may be empty) or, with `null`,
 * forget it (back to the default). Throws `goals_invalid` for anything else;
 * a config that exists but cannot be read refuses by writeRaw's own rule.
 */
export function setSetupGoals(list) {
  const cfg = readRaw();
  const ui = cfg && typeof cfg.ui === 'object' && cfg.ui ? { ...cfg.ui } : {};
  const setup = ui.setup && typeof ui.setup === 'object' && !Array.isArray(ui.setup) ? { ...ui.setup } : {};
  if (list === null) {
    if (!Object.hasOwn(setup, 'goals')) return getSetupGoals();
    delete setup.goals;
  } else {
    const c = canonicalGoals(list);
    if (!c) { const e = new Error('goals must be a subset of ' + SETUP_GOAL_IDS.join(', ') + ', without repeats.'); e.code = 'goals_invalid'; throw e; }
    setup.goals = c;
  }
  ui.setup = setup;
  cfg.ui = ui;
  writeRaw(cfg);
  return getSetupGoals();
}

/**
 * Returns the effective API key for a provider.
 * Priority: .curator-config.json → process.env → null
 *
 * ── Why OpenRouter DOES get an `OPENROUTER_API_KEY` env fallback (v3.15.0) ───
 * The alternative considered was a config-only third branch, on the reasoning
 * that `.env` is what made a Disconnected provider still callable in v3.0.13.
 * It was rejected: that bug was in the SELECTORS, not here. The fix v3.0.13
 * shipped was to gate the chat provider picker, `hasXKey`, `selectedModels` and
 * `offerable` on `getApiKeys()` (config only) while leaving `getEffectiveKey`
 * as the uniform config→env→null resolver for the GLOBAL provider — which is
 * still exactly how it is used, and those selectors remain config-scoped for
 * OpenRouter too (see routes/config.js `GET /api-keys`).
 *
 * Given that, an asymmetric third branch would buy no safety and cost a trap:
 * the next reader would take the docblock above at face value for all three
 * providers and be wrong about one of them. A uniform resolver keeps the
 * documented developer fallback working for OpenRouter exactly as it does for
 * the other two, and `.env` still cannot make a Disconnected provider appear in
 * any picker, because no picker reads this function.
 *
 * Note the deliberate asymmetry that DOES exist and is documented at its own
 * site: `getActiveProvider`'s legacy env rung puts OpenRouter LAST, so an
 * `OPENROUTER_API_KEY` in a developer's `.env` can never out-rank an existing
 * user's stored Gemini/Anthropic credential.
 */
export function getEffectiveKey(provider) {
  const keys = getApiKeys();
  if (provider === 'gemini') {
    return keys.geminiApiKey || process.env.GEMINI_API_KEY || null;
  }
  if (provider === 'anthropic') {
    return keys.anthropicApiKey || process.env.ANTHROPIC_API_KEY || null;
  }
  if (provider === 'openrouter') {
    return keys.openrouterApiKey || process.env.OPENROUTER_API_KEY || null;
  }
  return null;
}

// ── THE CONTEXT WINDOW AND THE HARNESS ESTIMATE (v3.70.0) ───────────────────
//
// Two numbers the Context view's window meter (step ④) and the menubar widget
// are drawn against. PER COMPUTER, in this file, by the maintainer's decision
// (v3.70.0 D4): every browser and the widget read the one value, so the app
// and the widget can never disagree about "of 1M". Not synced — this file
// lives under getUserDataDir(), never under the domains folder.
//
//   contextWindowTokens    the agent's context window, in tokens. One of
//                          CONTEXT_WINDOW_CHOICES, or a custom whole number in
//                          [CONTEXT_WINDOW_MIN, CONTEXT_WINDOW_MAX]. Absent
//                          reads as CONTEXT_WINDOW_DEFAULT (the view's
//                          v3.67.0 default, 200K), with `contextWindowSet:
//                          false` so a reader can tell a choice from a default.
//   harnessEstimateTokens  the OWNER'S ESTIMATE of what the harness itself
//                          uses (system prompt, tools, CLAUDE.md, skills) — a
//                          number The Curator cannot measure. `null` is "Not
//                          set" (the default), never 0; 0 is a real answer.
//                          Bounded by the window. It is never added to any
//                          measured figure — that is the view's rule and the
//                          widget's, and this store keeps the two apart by
//                          returning it under its own name.
//
// NEITHER IS A SECRET, but this file holds API keys, so the write is guarded
// the way the GitHub token's is: a file that does not parse as a settings
// object is REFUSED, never replaced — readRaw() returns {} on a bad parse and
// writing that back would wipe every key in it. Values are allow-listed
// integers, so no request string ever reaches the file.
export const CONTEXT_WINDOW_CHOICES = Object.freeze([200000, 400000, 1000000]);
export const CONTEXT_WINDOW_DEFAULT = 200000;
export const CONTEXT_WINDOW_MIN = 8000;
export const CONTEXT_WINDOW_MAX = 10000000;

/** A usable window: an allowed choice, or a whole number within the bounds. */
export function isValidContextWindow(v) {
  return Number.isInteger(v) && v >= CONTEXT_WINDOW_MIN && v <= CONTEXT_WINDOW_MAX;
}

/** A usable harness estimate for a given window: null, or 0 … window. */
export function isValidHarnessEstimate(v, windowTokens) {
  if (v === null) return true;
  return Number.isInteger(v) && v >= 0 && v <= windowTokens;
}

/**
 * The two values as the app and the widget read them. Never throws; anything
 * unusable on disk reads as its default (window) or Not set (harness), and
 * `windowSet`/`harnessSet` say which.
 */
export function getContextWindowSettings() {
  let cfg = {};
  try { cfg = readRaw() || {}; } catch { cfg = {}; }
  const w = cfg.contextWindowTokens;
  const windowSet = isValidContextWindow(w);
  const contextWindowTokens = windowSet ? w : CONTEXT_WINDOW_DEFAULT;
  const h = cfg.harnessEstimateTokens;
  const harnessSet = Number.isInteger(h) && isValidHarnessEstimate(h, contextWindowTokens);
  return {
    contextWindowTokens,
    contextWindowSet: windowSet,
    contextWindowCustom: !CONTEXT_WINDOW_CHOICES.includes(contextWindowTokens),
    harnessEstimateTokens: harnessSet ? h : null,
    choices: [...CONTEXT_WINDOW_CHOICES],
    min: CONTEXT_WINDOW_MIN,
    max: CONTEXT_WINDOW_MAX,
  };
}

/**
 * Record either or both. `patch` is `{contextWindowTokens?, harnessEstimateTokens?}`
 * and nothing else. Returns `{ok: true, settings}` or `{ok: false, reason,
 * field?, settings}` — the settings still in force ride on a refusal too.
 *
 * Reasons: `unexpected_fields`, `nothing_to_change`, `invalid_context_window`,
 * `invalid_harness_estimate` (outside 0 … window, or not a whole number),
 * `harness_exceeds_window` (the window was lowered below a stored estimate
 * the same patch did not also change — refused rather than silently clearing
 * the owner's number), `config_unreadable`.
 *
 * `contextWindowTokens: null` goes back to the default; `harnessEstimateTokens:
 * null` is Not set.
 */
export function setContextWindowSettings(patch) {
  const p = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : null;
  const current = getContextWindowSettings();
  if (!p) return { ok: false, reason: 'nothing_to_change', settings: current };
  const extra = Object.keys(p).filter((k) => k !== 'contextWindowTokens' && k !== 'harnessEstimateTokens');
  if (extra.length) return { ok: false, reason: 'unexpected_fields', fields: extra.slice(0, 10), settings: current };
  const hasW = Object.hasOwn(p, 'contextWindowTokens');
  const hasH = Object.hasOwn(p, 'harnessEstimateTokens');
  if (!hasW && !hasH) return { ok: false, reason: 'nothing_to_change', settings: current };
  if (hasW && p.contextWindowTokens !== null && !isValidContextWindow(p.contextWindowTokens)) {
    return { ok: false, reason: 'invalid_context_window', field: 'contextWindowTokens', settings: current };
  }
  const nextW = hasW ? (p.contextWindowTokens === null ? CONTEXT_WINDOW_DEFAULT : p.contextWindowTokens) : current.contextWindowTokens;
  const nextH = hasH ? p.harnessEstimateTokens : current.harnessEstimateTokens;
  if (hasH && !isValidHarnessEstimate(nextH, nextW)) {
    return { ok: false, reason: 'invalid_harness_estimate', field: 'harnessEstimateTokens', settings: current };
  }
  if (!hasH && !isValidHarnessEstimate(nextH, nextW)) {
    return { ok: false, reason: 'harness_exceeds_window', field: 'contextWindowTokens', settings: current };
  }
  // THE GUARDED READ: never write back a file this process could not parse.
  const f = configFile();
  let cfg = {};
  if (existsSync(f)) {
    try { cfg = JSON.parse(readFileSync(f, 'utf8')); } catch { cfg = null; }
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
      return { ok: false, reason: 'config_unreadable', settings: current };
    }
  }
  if (hasW) {
    if (p.contextWindowTokens === null) delete cfg.contextWindowTokens;
    else cfg.contextWindowTokens = p.contextWindowTokens;
  }
  if (hasH) {
    if (p.harnessEstimateTokens === null) delete cfg.harnessEstimateTokens;
    else cfg.harnessEstimateTokens = p.harnessEstimateTokens;
  }
  writeRaw(cfg);
  return { ok: true, settings: getContextWindowSettings() };
}


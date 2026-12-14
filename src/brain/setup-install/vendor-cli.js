/**
 * Setup installer — the VENDOR COMMAND writer (`vendor-cli`): `claude mcp
 * add`, `codex mcp add`, `agy mcp add`, `opencode mcp add`.
 *
 * Owner decision O3: the vendor's own command first, where it is verified and
 * a REAL executable is on this computer. It is the only way Claude Code is
 * ever connected: `~/.claude.json` is Claude Code's live app state, rewritten
 * by the running app, and is never written by this app (contract F5).
 *
 * RULES
 *   - ARGV ONLY: `execFile(absBinary, argv)` with `shell: false` — never a
 *     shell, never a command string. The argv is built from the launch line
 *     (`buildCuratorEntry()`, passed in) by the per-harness builders below.
 *   - A REAL EXECUTABLE: the binary is the absolute path the caller found on
 *     PATH (harness-detect.js `detectClis`). Its realpath must be a regular
 *     file; on POSIX with an execute bit; on Windows an `.exe` — an npm
 *     `.cmd`/`.bat` shim needs a shell to run (Node refuses it with EINVAL
 *     since the 2024 batch-file fix), so it is refused `cli_script_shim` and
 *     the file writer or the prompt does that part (contract F4).
 *   - MINIMAL ENV: an allow-list (PATH, HOME, the OS folders, locale, temp),
 *     HOME/USERPROFILE set to the home the plan resolved against. No API key,
 *     no token reaches the vendor's process.
 *   - 20 s TIMEOUT per command; stdin closed (an interactive prompt ends).
 *   - BEFORE: the vendor's file is backed up into this run's folder (the
 *     location comes from the verified table, never from the vendor). AFTER:
 *     the file is re-read and our entry must equal the planned one
 *     (`entryMatches` / `tomlEntryMatches`), else `cli_unverified_result` — the
 *     copy is kept and nothing is auto-restored (the vendor's own tool wrote
 *     the file).
 *   - The compare-and-swap is on OUR ENTRY, not the whole file: the vendor
 *     merges the rest of its own file, and Claude Code rewrites `~/.claude.json`
 *     continuously, so a whole-file hash would refuse every time it ran.
 *
 * TEST SEAM: under a test process (`CURATOR_TEST_USER_DATA_DIR` or
 * `CURATOR_TEST_INSTALL_HOME`) a binary whose realpath is not inside the OS
 * temp folder is refused `cli_not_found` — a suite that forgets to point at a
 * fake binary can never start the maintainer's real `claude`.
 */
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import { MCP_SERVER_NAME, adapterFor, mcpEntryFor } from '../harness-adapters.js';
import { findBundledCli } from '../harness-bin-discovery.js';
import { entryMatches } from '../mcp-install.js';
import { ABSENT, readExact, sha256, backupBytes, decodeUtf8, hasBom } from './common.js';
import { readTomlServer, tomlEntryMatches } from './toml-append.js';

export const VENDOR_TIMEOUT_MS = 20_000;
/** Vendor files can be larger than an MCP file we would rewrite (Claude Code's state). Read-only use. */
export const VENDOR_READ_MAX = 64 * 1024 * 1024;

/**
 * How to READ each vendor's file after its command ran (the post-check).
 * The ARGV itself comes from the location table (`harness-locations.js`
 * `vendorAddArgv` / `vendorRemoveArgv`, contract §3.3) — one argv table, not
 * two. `bin` here is only a cross-check that the table names the same binary.
 */
export const VENDORS = Object.freeze({
  'claude-code': Object.freeze({ bin: 'claude', file: { format: 'json', key: 'mcpServers' } }),
  codex: Object.freeze({ bin: 'codex', file: { format: 'toml' } }),
  antigravity: Object.freeze({ bin: 'agy', file: { format: 'json', key: 'mcpServers' } }),
  opencode: Object.freeze({ bin: 'opencode', file: { format: 'opencode' } }),
});

export function vendorFor(harness) { return VENDORS[harness] || null; }

function testProcess() {
  return !!(process.env.CURATOR_TEST_USER_DATA_DIR || process.env.CURATOR_TEST_INSTALL_HOME);
}

/**
 * Is `bin` a binary this writer may run? `{ok: true, bin, real}` or
 * `{ok: false, reason}`. `io.realpath`/`io.lstat` are injectable.
 */
export function vetBinary(bin, { platform, io }) {
  const PP = platform === 'win32' ? path.win32 : path;
  if (typeof bin !== 'string' || !bin || !PP.isAbsolute(bin)) return { ok: false, reason: 'cli_not_found' };
  if (platform === 'win32' && !/\.exe$/i.test(bin)) return { ok: false, reason: 'cli_script_shim' };
  let real;
  try { real = io.realpath(bin); } catch { return { ok: false, reason: 'cli_not_found' }; }
  if (platform === 'win32' && !/\.exe$/i.test(real)) return { ok: false, reason: 'cli_script_shim' };
  let st;
  try { st = io.lstat(real); } catch { return { ok: false, reason: 'cli_not_found' }; }
  if (!st.isFile()) return { ok: false, reason: 'cli_not_found' };
  if (platform !== 'win32' && (st.mode & 0o111) === 0) return { ok: false, reason: 'cli_not_found' };
  if (testProcess()) {
    let tmp;
    try { tmp = realpathSync(os.tmpdir()); } catch { tmp = os.tmpdir(); }
    const r = path.resolve(real);
    if (!(r === tmp || r.startsWith(tmp + path.sep))) return { ok: false, reason: 'cli_not_found' };
  }
  return { ok: true, bin, real };
}

/** The env a vendor command runs with: an allow-list, HOME pinned to the plan's home. */
export const VENDOR_ENV_ALLOW = Object.freeze([
  'PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'windir', 'APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME',
  'XDG_DATA_HOME', 'CODEX_HOME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'TEMP', 'TMP', 'USER', 'LOGNAME', 'USERNAME',
]);
export function vendorEnv(home, platform, src = process.env) {
  const env = {};
  for (const k of VENDOR_ENV_ALLOW) if (typeof src[k] === 'string') env[k] = src[k];
  if (home) { env.HOME = home; if (platform === 'win32') env.USERPROFILE = home; }
  return env;
}

/**
 * A vendor command is started with a MINIMAL PATH (a Finder-launched app has
 * none worth the name), so an npm-installed `claude`/`codex` whose shebang is
 * `#!/usr/bin/env node` cannot find node and fails `cli_failed`. Append the
 * given directories (the directory of the node this app runs on, the vendor
 * binary's own directory) to PATH — appended, so the person's own order wins.
 * Returns a NEW env; only PATH changes. No shell is involved.
 */
export function withPathDirs(env, dirs, platform = process.platform) {
  const out = { ...(env || {}) };
  const key = platform === 'win32' ? (Object.keys(out).find((k) => k.toLowerCase() === 'path') || 'Path') : 'PATH';
  const sep = platform === 'win32' ? ';' : ':';
  const have = String(out[key] || '').split(sep).filter(Boolean);
  const add = [...new Set((dirs || []).filter((d) => typeof d === 'string' && d && (platform === 'win32' ? path.win32 : path.posix).isAbsolute(d) && !d.includes(sep)))].filter((d) => !have.includes(d));
  out[key] = [...have, ...add].join(sep);
  return out;
}

/** The directory of the node binary this app runs on (never a file merely named `node`). */
export function appNodeDir() { return path.dirname(process.execPath); }

/** Run one vendor command, argv only. Resolves `{code, timedOut, stderrFirst, error}`; never rejects. */
export function runVendor(bin, argv, { env, timeoutMs = VENDOR_TIMEOUT_MS, exec = execFile } = {}) {
  if (!Array.isArray(argv) || argv.some((a) => typeof a !== 'string')) return Promise.resolve({ code: null, error: 'bad_argv' });
  return new Promise((resolve) => {
    let child;
    try {
      child = exec(bin, argv, {
        shell: false, windowsHide: true, timeout: timeoutMs, env, maxBuffer: 1024 * 1024, killSignal: 'SIGKILL',
      }, (err, stdout, stderr) => {
        const first = String(stderr || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
        if (!err) { resolve({ code: 0, timedOut: false, stderrFirst: first }); return; }
        const timedOut = !!(err.killed && (err.signal === 'SIGKILL' || err.signal === 'SIGTERM')) || err.code === 'ETIMEDOUT';
        resolve({ code: typeof err.code === 'number' ? err.code : null, timedOut, stderrFirst: first.slice(0, 300), error: typeof err.code === 'string' ? err.code : null });
      });
      if (child && child.stdin) { try { child.stdin.end(); } catch { /* closed */ } }
    } catch (e) { resolve({ code: null, error: e && e.code ? e.code : 'spawn_failed' }); }
  });
}

/** The planned entry in the vendor file's own shape, for the post-check. */
function plannedFor(harness, launch) {
  return mcpEntryFor(harness === 'opencode' ? 'opencode' : harness, launch);
}

/**
 * Our entry in the vendor's file, read only. `{state: 'missing'|'ok'|'cant-read',
 * sha, entry (undefined = not there; null = there but not readable), reason?}`.
 */
export function readVendorEntry(harness, file, { io, platform }) {
  const v = vendorFor(harness);
  const cur = readExact(file, io, { platform, maxBytes: VENDOR_READ_MAX });
  if (cur.state === 'missing') return { state: 'missing', sha: ABSENT, entry: undefined };
  if (cur.state !== 'ok' && cur.reason !== 'read_only') return { state: 'cant-read', reason: cur.reason, sha: cur.sha };
  const text = decodeUtf8(hasBom(cur.bytes) ? cur.bytes.subarray(3) : cur.bytes);
  if (text === null) return { state: 'cant-read', reason: 'unreadable_text', sha: cur.sha };
  // v4.17.1 (A6): a 0-byte (or whitespace-only) file holds no entry — Antigravity on
  // Windows creates its mcp_config.json empty. Empty, never an error.
  if (!text.trim()) return { state: 'ok', sha: cur.sha, bytes: cur.bytes, mode: cur.mode, entry: undefined };
  if (v.file.format === 'toml') {
    const r = readTomlServer(text);
    return { state: 'ok', sha: cur.sha, bytes: cur.bytes, mode: cur.mode, entry: r.found ? r.entry : undefined };
  }
  let doc;
  try { doc = JSON.parse(v.file.format === 'opencode' ? stripJsonc(text) : text); } catch { return { state: 'cant-read', reason: 'invalid_json', sha: cur.sha }; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { state: 'cant-read', reason: 'not_object', sha: cur.sha };
  let entry;
  if (v.file.format === 'opencode') {
    const m = doc.mcp && typeof doc.mcp === 'object' ? doc.mcp : null;
    if (m && m.servers && typeof m.servers === 'object' && Object.hasOwn(m.servers, MCP_SERVER_NAME)) entry = m.servers[MCP_SERVER_NAME];
    else if (m && Object.hasOwn(m, MCP_SERVER_NAME)) entry = m[MCP_SERVER_NAME];
  } else {
    const s = doc[v.file.key];
    entry = s && typeof s === 'object' && !Array.isArray(s) && Object.hasOwn(s, MCP_SERVER_NAME) ? s[MCP_SERVER_NAME] : undefined;
  }
  return { state: 'ok', sha: cur.sha, bytes: cur.bytes, mode: cur.mode, entry };
}

/** Comments and trailing commas out of a JSONC text — for READING only. */
function stripJsonc(text) {
  let out = '';
  let i = 0;
  let inStr = false;
  while (i < text.length) {
    const c = text[i];
    if (inStr) { out += c; if (c === '\\') { out += text[i + 1] || ''; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && text[i + 1] === '/') { const e = text.indexOf('\n', i); i = e === -1 ? text.length : e; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e === -1 ? text.length : e + 2; continue; }
    out += c; i++;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

/** Does the vendor file's entry equal the planned one, in that harness's shape? */
export function vendorEntryMatches(harness, entry, launch) {
  if (entry === undefined || entry === null) return false;
  const v = vendorFor(harness);
  if (v.file.format === 'toml') return tomlEntryMatches(entry, launch);
  if (v.file.format === 'opencode') {
    const want = [launch.command, ...(Array.isArray(launch.args) ? launch.args.map(String) : [])];
    const got = Array.isArray(entry?.command) ? entry.command : null;
    return !!got && got.length === want.length && got.every((x, i) => x === want[i]) && (entry.type === undefined || entry.type === 'local');
  }
  const planned = plannedFor(harness, launch);
  if (!planned.ok) return false;
  const p = launch.env && Object.keys(launch.env).length ? { ...planned.entry, env: { ...launch.env } } : planned.entry;
  return entryMatches(entry, p, false);
}

/** A stable fingerprint of our entry (the vendor writer's compare-and-swap). */
export function entryFingerprint(entry) {
  if (entry === undefined) return ABSENT;
  return sha256(Buffer.from(JSON.stringify(canon(entry)), 'utf8'));
}
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
}

/**
 * The keys of an EXISTING entry that a vendor update (remove, then add) would
 * DROP (audit F2): every top-level key the vendor's add does not write, with
 * a value, and every env variable the planned launch line does not set.
 * Names only, never values. An entry that cannot be read as an object answers
 * `['*']` (its contents cannot be checked, so nothing may be dropped blind).
 */
const VENDOR_WRITES = Object.freeze({
  json: Object.freeze({ keys: ['type', 'command', 'args', 'env'], env: 'env' }),
  toml: Object.freeze({ keys: ['command', 'args', 'env'], env: 'env' }),
  opencode: Object.freeze({ keys: ['type', 'command', 'enabled', 'environment'], env: 'environment' }),
});
const isEmptyValue = (v) => v === undefined || v === null || v === ''
  || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);
export function vendorDroppedKeys(harness, entry, launch) {
  const v = vendorFor(harness);
  if (!v) return [];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return ['*'];
  const w = VENDOR_WRITES[v.file.format] || VENDOR_WRITES.json;
  const planEnv = launch && launch.env && typeof launch.env === 'object' ? launch.env : {};
  const out = [];
  for (const [k, val] of Object.entries(entry)) {
    if (k === w.env) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        for (const e of Object.keys(val)) if (!Object.hasOwn(planEnv, e)) out.push(`${w.env}.${e}`);
      } else if (!isEmptyValue(val)) out.push(k);
      continue;
    }
    if (w.keys.includes(k)) continue;
    if (!isEmptyValue(val)) out.push(k);
  }
  return out;
}

/**
 * The binary to run: the one found on PATH, else the CLI the harness's desktop
 * app bundles (`harness-bin-discovery.js`, needs `home`). Vetted afterwards by
 * `vetBinary` like any other.
 */
export function resolveVendorBin({ harness, bin, io, platform, home, env, noBundled = false }) {
  if (bin) return bin;
  // v4.17.0: a caller that chose by capability already tried the bundled CLI.
  if (!home || noBundled) return null;
  return findBundledCli(harness, { platform, home, env, fs: io });
}

/**
 * Plan one vendor command. `add` / `remove` are the location table's answers
 * (`{ok, bin, argv}` or `{ok: false, refusal}`); `bin` is the absolute path
 * found on PATH for `add.bin`. Returns `{applies: false, reason}` when this
 * method cannot be used here (the planner tries the next one), else a partial
 * item `{applies: true, action, reason?, basis, _bin, _argvs, diff}`.
 */
export function planVendor({ harness, file, launch, io, platform, bin: pathBin, add, remove, home, env, noBundled = false }) {
  const bin = resolveVendorBin({ harness, bin: pathBin, io, platform, home, env, noBundled });
  const v = vendorFor(harness);
  if (!v) return { applies: false, reason: 'no_writer' };
  if (!add || !add.ok) return { applies: false, reason: 'no_writer' };
  if (add.bin !== v.bin) return { applies: false, reason: 'no_writer' };
  const vet = vetBinary(bin, { platform, io });
  if (!vet.ok) return { applies: false, reason: vet.reason };
  const cur = readVendorEntry(harness, file, { io, platform });
  if (cur.state === 'cant-read') return { applies: true, action: 'refuse', reason: cur.reason || 'unopenable', basis: cur.sha };
  const basis = entryFingerprint(cur.entry);
  if (cur.entry !== undefined && vendorEntryMatches(harness, cur.entry, launch)) return { applies: true, action: 'none', basis };
  let argvs = [[...add.argv]];
  let action = 'add';
  if (cur.entry !== undefined) {
    // An entry that is not ours-as-planned: remove, then add. A vendor whose
    // remove is not verified cannot update — the prompt does it.
    if (!remove || !remove.ok) return { applies: true, action: 'refuse', reason: 'no_writer', basis };
    // Audit F2: the remove would take the person's own keys with it (an env
    // variable, a setting of theirs). Refused before the press, naming them;
    // the prompt does this part and keeps them.
    const dropped = vendorDroppedKeys(harness, cur.entry, launch);
    if (dropped.length) return { applies: true, action: 'refuse', reason: 'entry_has_own_keys', basis, dropped };
    argvs = [[...remove.argv], [...add.argv]];
    action = 'update';
  }
  return {
    applies: true,
    action,
    basis,
    diff: { before: null, after: argvs.map((a) => [v.bin, ...a].join(' ')).join('\n') },
    _bin: vet.bin,
    _argvs: argvs,
  };
}

/**
 * Execute one planned vendor command (the lock is held by the caller).
 * Order: re-read + entry CAS → backup of the vendor's file → run argv(s) →
 * re-read → our entry must equal the planned one.
 */
export async function execVendor(item, ctx) {
  const { io, platform, runDir, slot, launch } = ctx;
  const vet = vetBinary(item._bin, { platform, io });
  if (!vet.ok) return { outcome: 'refused', reason: vet.reason };
  const cur = readVendorEntry(item.harness, item.file, { io, platform });
  if (cur.state === 'cant-read') return { outcome: 'refused', reason: cur.reason || 'unopenable' };
  if (entryFingerprint(cur.entry) !== item.basis) return { outcome: 'refused', reason: 'config_changed' };
  let backup = null;
  if (cur.state === 'ok') {
    try { backup = backupBytes(runDir, slot, item.file, cur.bytes, io); } catch { return { outcome: 'refused', reason: 'backup_failed' }; }
  }
  const env = withPathDirs(ctx.vendorEnv || vendorEnv(ctx.home, platform), [appNodeDir(), path.dirname(vet.bin)], platform);
  const argvs = [];
  for (let k = 0; k < item._argvs.length; k++) {
    const argv = item._argvs[k];
    argvs.push(argv);
    const r = await runVendor(vet.bin, argv, { env, timeoutMs: ctx.vendorTimeoutMs || VENDOR_TIMEOUT_MS, exec: ctx.exec });
    if (!r.timedOut && r.code === 0) continue;
    // Audit F2: a failed command is said as what it LEFT, read from the file.
    const base = { outcome: 'refused', detail: r.timedOut ? null : (r.stderrFirst || r.error || ''), backup, argvs, shaBefore: cur.sha };
    const after = readVendorEntry(item.harness, item.file, { io, platform });
    if (after.state !== 'cant-read' && after.sha === cur.sha) {
      // Nothing changed: "its settings are as they were" is true.
      return { ...base, reason: r.timedOut ? 'cli_timeout' : 'cli_failed', shaAfter: after.sha };
    }
    // The file changed. An earlier step (the remove) took the old entry and a
    // later one (the add) failed: `cli_partial` — My Curator is NOT connected
    // now. Anything else: `cli_changed`. Both are recorded with what is on
    // disk now, so Undo can put the copy back (never Claude Code's ~/.claude.json).
    const removed = k > 0 && cur.entry !== undefined && after.state !== 'cant-read' && after.entry === undefined;
    return {
      ...base,
      reason: removed ? 'cli_partial' : 'cli_changed',
      shaAfter: after.state === 'cant-read' ? null : after.sha,
      entryAfter: after.state === 'cant-read' ? null : entryFingerprint(after.entry),
      changedOnDisk: true,
    };
  }
  const after = readVendorEntry(item.harness, item.file, { io, platform });
  if (after.state !== 'ok' || !vendorEntryMatches(item.harness, after.entry, launch)) {
    return { outcome: 'refused', reason: 'cli_unverified_result', backup, argvs, shaBefore: cur.sha, shaAfter: after.sha || null };
  }
  return {
    outcome: cur.state === 'ok' ? 'written' : 'created',
    backup, argvs, shaBefore: cur.sha, shaAfter: after.sha,
    entryAfter: entryFingerprint(after.entry),
  };
}

/** A vendor command as a person types it in a terminal (`claude mcp add …`), quoted for this OS. */
export function commandLine(bin, argv, platform = process.platform) {
  const q = platform === 'win32'
    ? (a) => (/^[A-Za-z0-9_@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"')}"`)
    : (a) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);
  return [bin, ...(argv || [])].map(String).map(q).join(' ');
}

/** The harness's adapter row says this vendor command exists (data agreement, for the tests). */
export function adapterAddLine(harness) {
  return adapterFor(harness)?.mcpConfig?.cli?.add || null;
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): Remove from this computer — the vendor's own remove
// ─────────────────────────────────────────────────────────────────────────

/**
 * The keys of an entry that Undo's re-add (`<bin> mcp add` with the removed
 * entry's command, args and env) could NOT put back exactly: any top-level key
 * but type/command/args/env, a type other than stdio, a non-string command, an
 * args or env that is not strings. Names only. `['*']` for an unreadable entry.
 */
export function removeUndoGaps(harness, entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return ['*'];
  const gaps = vendorDroppedKeys(harness, entry, { command: entry.command, args: entry.args, env: entry.env && typeof entry.env === 'object' ? entry.env : null });
  if (entry.type !== undefined && entry.type !== 'stdio') gaps.push('type');
  if (typeof entry.command !== 'string' || !entry.command) gaps.push('command');
  if (entry.args !== undefined && !(Array.isArray(entry.args) && entry.args.every((a) => typeof a === 'string'))) gaps.push('args');
  if (entry.env !== undefined && !(entry.env && typeof entry.env === 'object' && !Array.isArray(entry.env) && Object.values(entry.env).every((v) => typeof v === 'string'))) gaps.push('env');
  return [...new Set(gaps)];
}

/**
 * Plan the vendor's remove (`claude mcp remove --scope user my-curator`,
 * `agy mcp remove my-curator`). `remove` is the location table's
 * `vendorRemoveArgv` answer. `{applies: false, reason}` when this method
 * cannot be used here; else a partial item with `_entry` (kept for Undo, in
 * the run's backup folder — never in the run row).
 */
export function planVendorRemove({ harness, file, io, platform, bin: pathBin, remove, home, env, noBundled = false }) {
  const v = vendorFor(harness);
  if (!v) return { applies: false, reason: 'no_writer' };
  if (!remove || !remove.ok) return { applies: false, reason: (remove && remove.refusal) || 'no_writer' };
  if (remove.bin !== v.bin) return { applies: false, reason: 'no_writer' };
  const bin = resolveVendorBin({ harness, bin: pathBin, io, platform, home, env, noBundled });
  const vet = vetBinary(bin, { platform, io });
  if (!vet.ok) return { applies: false, reason: vet.reason };
  const cur = readVendorEntry(harness, file, { io, platform });
  if (cur.state === 'cant-read') return { applies: true, action: 'refuse', reason: cur.reason || 'unopenable', basis: cur.sha };
  if (cur.entry === undefined) return { applies: true, action: 'none', basis: ABSENT };
  const gaps = removeUndoGaps(harness, cur.entry);
  if (gaps.length) return { applies: true, action: 'refuse', reason: 'remove_own_keys', basis: entryFingerprint(cur.entry), dropped: gaps };
  return {
    applies: true,
    action: 'remove',
    basis: entryFingerprint(cur.entry),
    _bin: vet.bin,
    _argvs: [[...remove.argv]],
    _entry: cur.entry,
  };
}

/**
 * Execute the vendor's remove. Order: re-read + entry CAS → backup of the
 * vendor's file AND of the removed entry (0600, this run's folder: Undo's
 * re-add reads it) → run the argv → re-read: our entry must be gone.
 */
export async function execVendorRemove(item, ctx) {
  const { io, platform, runDir, slot } = ctx;
  const vet = vetBinary(item._bin, { platform, io });
  if (!vet.ok) return { outcome: 'refused', reason: vet.reason };
  const cur = readVendorEntry(item.harness, item.file, { io, platform });
  if (cur.state === 'cant-read') return { outcome: 'refused', reason: cur.reason || 'unopenable' };
  if (cur.entry === undefined || entryFingerprint(cur.entry) !== item.basis) return { outcome: 'refused', reason: 'config_changed' };
  let backup = null;
  let entryCopy = null;
  try {
    backup = backupBytes(runDir, slot, item.file, cur.bytes, io);
    entryCopy = backupBytes(runDir, slot, 'removed-entry.json', Buffer.from(JSON.stringify(cur.entry), 'utf8'), io);
  } catch { return { outcome: 'refused', reason: 'backup_failed', backup }; }
  const env = withPathDirs(ctx.vendorEnv || vendorEnv(ctx.home, platform), [appNodeDir(), path.dirname(vet.bin)], platform);
  const argvs = [];
  let r = { code: 0 };
  for (const argv of item._argvs) {
    argvs.push(argv);
    r = await runVendor(vet.bin, argv, { env, timeoutMs: ctx.vendorTimeoutMs || VENDOR_TIMEOUT_MS, exec: ctx.exec });
    if (r.timedOut || r.code !== 0) break;
  }
  const after = readVendorEntry(item.harness, item.file, { io, platform });
  // The read-back is the proof: our entry is gone.
  if (after.state !== 'cant-read' && after.entry === undefined) {
    return { outcome: 'removed', backup, entryCopy, argvs, shaBefore: cur.sha, shaAfter: after.sha, entryAfter: ABSENT };
  }
  const same = after.state !== 'cant-read' && entryFingerprint(after.entry) === item.basis;
  return {
    outcome: 'refused', backup, entryCopy, argvs, shaBefore: cur.sha,
    reason: same ? (r.timedOut ? 'cli_timeout' : r.code !== 0 ? 'cli_failed' : 'cli_unverified_result') : 'cli_unverified_result',
    detail: r.timedOut ? null : (r.stderrFirst || r.error || null),
  };
}

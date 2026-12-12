/**
 * Setup installer — the Claude app's per-computer DESKTOP EXTENSION
 * (`my-curator.mcpb`), v4.17.0 (owner decision after the 2026-12-12 proof;
 * A14; contract §3.5.5, §4.2, §4.4).
 *
 * WHY. The Claude app reads `claude_desktop_config.json` only at launch and
 * (by many user reports) can rewrite it on quit, so connecting its chat by
 * settings entry needs a full quit, which newcomers rarely do. An extension
 * installs from the Claude app's own Install dialog, with no quit.
 *
 * WHAT THIS MODULE MAKES (and nothing else):
 *   `<user-data>/.setup-install/extension/my-curator.mcpb` — the app's OWN
 *   data (paths.js `getSetupInstallDir`), 0600, atomic, overwriting only its
 *   own previous file. A zip (setup-skill-zip.js `zipEntries`, no new
 *   dependency) of exactly three files at its top:
 *     manifest.json       name "my-curator" (A14: the SAME key as the settings
 *                         entry, so where the entry exists it wins — the app
 *                         merges config over extensions — and no tool doubles),
 *                         display_name "My Curator", version = this app's,
 *                         platforms darwin + win32; server.type node; env {}.
 *     server/index.mjs    the PROVEN shim (mcpb-shim.template.mjs, byte for
 *                         byte): starts THIS install's mcp/server.js in its own
 *                         process with --domains-path; never writes stdout.
 *     server/target.json  EXACTLY {format: 1, serverPath, domainsPath, builtBy,
 *                         builtAt}; both paths absolute REAL paths. No key,
 *                         no token, no env value ever.
 *
 * WHAT IT NEVER DOES: write into the Claude app's own folders (installing is
 * the person's press in Claude's own dialog; Undo deletes only our file and
 * SAYS where to uninstall), remove the settings entry, or run anything.
 *
 * THE SWITCH: harness-locations.js `extensionSupported` — OFF on every OS
 * until the owner's Mac mini tests pass (contract §4.4).
 *
 * Nothing here prints to stdout.
 */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appPath, getSetupInstallDir } from '../paths.js';
import { claudeExtensionsDir } from '../harness-locations.js';
import { zipEntries } from '../setup-skill-zip.js';
import { ABSENT, readExact, replaceFile, sha256 } from './common.js';

export const EXTENSION_NAME = 'my-curator';
export const EXTENSION_DISPLAY = 'My Curator';
export const EXTENSION_FILE = 'my-curator.mcpb';
export const MANIFEST_KEYS = Object.freeze(['manifest_version', 'name', 'display_name', 'version', 'description', 'author', 'homepage', 'license', 'server', 'tools_generated', 'compatibility']);
export const TARGET_KEYS = Object.freeze(['format', 'serverPath', 'domainsPath', 'builtBy', 'builtAt']);
/** Shown in the Claude app's extension list; read by a person, maybe by a model: neutral words only. */
export const EXTENSION_DESCRIPTION = 'Your Curator knowledge folder, for the Claude app’s chat. Starts the My Curator MCP server of The Curator installed on this computer.';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let _shim = null;
/** The proven shim's bytes (the template file, unchanged). */
export function shimBytes() {
  if (!_shim) _shim = readFileSync(path.join(HERE, 'mcpb-shim.template.mjs'));
  return _shim;
}

/** Where the extension file is made (this app's own data). */
export function extensionFilePath(dir = getSetupInstallDir()) {
  return path.join(dir, 'extension', EXTENSION_FILE);
}

/** The manifest, exactly (contract §4.2). */
export function manifestFor(version) {
  return {
    manifest_version: '0.3',
    name: EXTENSION_NAME,
    display_name: EXTENSION_DISPLAY,
    version: typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version : '0.0.0',
    description: EXTENSION_DESCRIPTION,
    author: { name: 'The Curator', url: 'https://mycurator.xyz' },
    homepage: 'https://mycurator.xyz',
    license: 'MIT',
    server: {
      type: 'node',
      entry_point: 'server/index.mjs',
      mcp_config: { command: 'node', args: ['${__dirname}/server/index.mjs'], env: {} },
    },
    tools_generated: true,
    compatibility: { platforms: ['darwin', 'win32'], runtimes: { node: '>=20.0.0' } },
  };
}

/**
 * What the extension would point at, vetted: `{ok, serverPath, domainsPath}`
 * (both REAL absolute paths) or `{ok: false, reason}`. `serverPath` must be
 * THIS install's mcp/server.js; `domainsPath` the knowledge folder (a folder).
 */
export function extensionTarget({ serverPath = appPath('mcp', 'server.js'), domainsPath, io }) {
  if (typeof serverPath !== 'string' || !path.isAbsolute(serverPath)) return { ok: false, reason: 'extension_build_failed' };
  if (typeof domainsPath !== 'string' || !path.isAbsolute(domainsPath)) return { ok: false, reason: 'extension_build_failed' };
  let realServer;
  let realDomains;
  try { realServer = io.realpath(serverPath); } catch { return { ok: false, reason: 'extension_build_failed' }; }
  try { realDomains = io.realpath(domainsPath); } catch { return { ok: false, reason: 'extension_build_failed' }; }
  if (path.basename(realServer) !== 'server.js' || path.basename(path.dirname(realServer)) !== 'mcp') return { ok: false, reason: 'extension_build_failed' };
  try { if (!io.lstat(realServer).isFile()) return { ok: false, reason: 'extension_build_failed' }; } catch { return { ok: false, reason: 'extension_build_failed' }; }
  try { if (!io.lstat(realDomains).isDirectory()) return { ok: false, reason: 'extension_build_failed' }; } catch { return { ok: false, reason: 'extension_build_failed' }; }
  return { ok: true, serverPath: realServer, domainsPath: realDomains };
}

/** The bytes of the .mcpb for a vetted target. Deterministic for a given `builtAt`. */
export function buildMcpbBytes({ serverPath, domainsPath, version, builtAt }) {
  const target = { format: 1, serverPath, domainsPath, builtBy: `The Curator ${version || 'unknown'}`, builtAt };
  const at = new Date(Date.parse(builtAt) || 0);
  const entries = [
    { name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifestFor(version), null, 2)}\n`, 'utf8'), mtime: at },
    { name: 'server/index.mjs', data: shimBytes(), mtime: at },
    { name: 'server/target.json', data: Buffer.from(`${JSON.stringify(target, null, 2)}\n`, 'utf8'), mtime: at },
  ];
  return { bytes: zipEntries(entries), target };
}

/**
 * The preview (contract §3.5.5). Pure apart from `io` reads.
 * → {ok, file, manifestName, displayName, serverPath, domainsPath, version, basis, rebuild}
 *   `rebuild`: the file exists and points elsewhere (the install moved, or
 *   the knowledge folder changed).
 */
export function planExtension({ version, domainsPath, serverPath, io, dir }) {
  const t = extensionTarget({ serverPath, domainsPath, io });
  if (!t.ok) return { ok: false, reason: t.reason };
  const file = extensionFilePath(dir);
  const cur = readExact(file, io, { platform: process.platform, maxBytes: 4 * 1024 * 1024 });
  if (cur.state === 'cant-read') return { ok: false, reason: cur.reason || 'unopenable' };
  let rebuild = false;
  if (cur.state === 'ok') {
    const was = readTargetFromZip(cur.bytes);
    rebuild = !was || was.serverPath !== t.serverPath || was.domainsPath !== t.domainsPath;
  }
  return {
    ok: true, file, manifestName: EXTENSION_NAME, displayName: EXTENSION_DISPLAY,
    serverPath: t.serverPath, domainsPath: t.domainsPath, version: manifestFor(version).version,
    basis: cur.sha, rebuild, exists: cur.state === 'ok',
  };
}

/**
 * Make the file (the run's lock is held by the caller). Backup of our own
 * previous file first, compare-and-swap on it, atomic write, 0600, read back.
 * → replaceFile's result + {target}.
 */
export function execExtension(plan, { io, runDir, slot = 1, now = () => new Date(), version }) {
  const builtAt = now().toISOString();
  let built;
  try { built = buildMcpbBytes({ serverPath: plan.serverPath, domainsPath: plan.domainsPath, version, builtAt }); } catch { return { outcome: 'refused', reason: 'extension_build_failed' }; }
  try { io.mkdirp(path.dirname(plan.file), 0o700); } catch { return { outcome: 'refused', reason: 'extension_build_failed' }; }
  const r = replaceFile({ file: plan.file, basis: plan.basis }, built.bytes, null, { io, platform: process.platform, runDir, slot, newMode: 0o600 });
  if (r.outcome !== 'refused') { try { io.chmod(plan.file, 0o600); } catch { /* best effort */ } }
  return { ...r, target: built.target };
}

/** target.json out of a .mcpb we made (stored or deflated). null when unreadable. */
export function readTargetFromZip(buf) {
  try {
    const files = unzipEntries(buf);
    const t = files['server/target.json'];
    return t ? JSON.parse(t.toString('utf8')) : null;
  } catch { return null; }
}

/**
 * The most any one entry may inflate to (audit I F-5): our own entries are a
 * few KiB; a file planted in user data must never inflate to gigabytes.
 */
export const UNZIP_ENTRY_MAX = 64 * 1024;

/** A minimal reader for the zips `zipEntries` writes (local headers, stored or deflate). Throws past UNZIP_ENTRY_MAX. */
export function unzipEntries(buf, { maxEntryBytes = UNZIP_ENTRY_MAX } = {}) {
  const out = {};
  let p = 0;
  while (p + 30 <= buf.length && buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8);
    const csize = buf.readUInt32LE(p + 18);
    const nlen = buf.readUInt16LE(p + 26);
    const xlen = buf.readUInt16LE(p + 28);
    const name = buf.subarray(p + 30, p + 30 + nlen).toString('utf8');
    const body = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + csize);
    if (!name.endsWith('/')) {
      if (method !== 8 && body.length > maxEntryBytes) throw new RangeError('zip entry too large');
      out[name] = method === 8 ? inflateRawSync(body, { maxOutputLength: maxEntryBytes }) : Buffer.from(body);
    }
    p += 30 + nlen + xlen + csize;
  }
  return out;
}

/**
 * Is a "my-curator" extension installed in the Claude app on this computer?
 * READ-ONLY: a folder in the Claude app's extensions folder whose
 * manifest.json says `name: "my-curator"`. true / false; null where the
 * folder is not verified (Windows) or cannot be read.
 */
export function extensionInstalled({ platform, home, io }) {
  const dir = claudeExtensionsDir(platform, home);
  if (!dir) return null;
  let names;
  try { names = io.readdir(dir); } catch (e) { return e && e.code === 'ENOENT' ? false : null; }
  for (const n of names) {
    if (typeof n !== 'string' || n.startsWith('.')) continue;
    const m = readExact(path.join(dir, n, 'manifest.json'), io, { platform, maxBytes: 256 * 1024 });
    if (m.state !== 'ok') continue;
    try { if (JSON.parse(m.bytes.toString('utf8')).name === EXTENSION_NAME) return true; } catch { /* not ours */ }
  }
  return false;
}

/** The words a run row / an Undo says about the extension file (both layouts). */
export const EXTENSION_UNDO_WORDS = Object.freeze({
  simple: 'Undo deletes the extension file The Curator made. If you installed it in the Claude app, remove it there too: Settings › Extensions › My Curator › Uninstall.',
  pro: 'Removes <user-data>/.setup-install/extension/my-curator.mcpb (compare-and-swap). The Claude app’s own copy is never touched: uninstall it in Settings › Extensions.',
});

export { ABSENT, sha256 };

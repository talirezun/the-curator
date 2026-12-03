/**
 * src/brain/computers.js — v4.12.0 (C-1 · C-2): this computer's friendly name
 * and the ONE small synced file each install publishes about itself.
 *
 *   <domains>/.curator/computers/<install-id>.json
 *   { "v": 1, "name", "nameSource", "platform", "siblings", "updatedAt" }
 *
 * ONE WRITER PER FILE: only the install whose id is the filename writes it
 * (publishComputerFile), only while Sync is configured (OQ-1), and only when its
 * bytes would change. The object is built from four validated sources and has
 * no free-form field other than `name`, which passes cleanComputerName (no
 * separators, no `~`, no leading dot, no control or bidi character, no
 * credential shape) — so no secret and no absolute path can enter it.
 *
 * Every file read back is UNTRUSTED input from another computer: re-validated
 * field by field, and anything else is skipped, never thrown. Its `name` reaches
 * a page only through the views' escaping.
 *
 * The raw OS computer name is never published (OQ-2): the default name is the
 * part after a possessive ("Tali’s Mac mini" → "Mac mini"), else a platform
 * word. The OS name is served locally only, as the editor's hint.
 */
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { lstat, readdir, readFile, mkdir } from 'node:fs/promises';
import { computersDir, computerFilePath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { INSTALL_ID_RE } from './working-state.js';

export const COMPUTER_FILE_VERSION = 1;
export const COMPUTER_NAME_MAX = 40;
export const COMPUTER_FILE_MAX_BYTES = 4096;
export const SIBLINGS_MAX = 8;
export const PLATFORMS = Object.freeze(['darwin', 'win32', 'linux']);
const PLATFORM_WORD = Object.freeze({ darwin: 'Mac', win32: 'Windows PC', linux: 'Linux computer' });

// C0, DEL, C1, bidi embeddings/overrides/isolates, plus LRM/RLM/ALM.
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f‎‏؜‪-‮⁦-⁩]/u;
const FORBIDDEN_RE = /[/\\:~<>"`]/;
// Credential shapes: the token prefixes the app's scrubbers know, and a long
// unbroken token-like run (a real computer name has spaces or is short).
const CREDENTIAL_RE = /(?:^|[^A-Za-z0-9])(?:ghp_|github_pat_|gho_|ghu_|ghs_|ghr_|sk-|xox[abposr]?-?|AIza|AKIA)|^(?:ghp_|github_pat_|sk-|xox)/i;
const TOKEN_RUN_RE = /[A-Za-z0-9_+=-]{24,}/;

/**
 * The one validation, used on write AND on read. Returns the clean name or null.
 * NFC; trimmed; inner whitespace collapsed; 1–40 code points.
 */
export function cleanComputerName(s) {
  if (typeof s !== 'string') return null;
  let v = s.normalize('NFC');
  if (CONTROL_RE.test(v)) return null;
  v = v.trim().replace(/\s+/gu, ' ');
  if (!v) return null;
  if ([...v].length > COMPUTER_NAME_MAX) return null;
  if (v.startsWith('.')) return null;
  if (FORBIDDEN_RE.test(v)) return null;
  if (CREDENTIAL_RE.test(v) || TOKEN_RUN_RE.test(v)) return null;
  return v;
}

/** The default name (derived, never stored). Pure. */
export function defaultComputerName({ platform = process.platform, osName = '' } = {}) {
  const m = typeof osName === 'string' ? osName.match(/^(.+?)['’]s\s+(\S.*)$/u) : null;
  if (m) {
    const clean = cleanComputerName(m[2]);
    if (clean) return clean;
  }
  return PLATFORM_WORD[platform] || 'Computer';
}

let _osNameCache;
let _osNameFn = null;
/** TEST-ONLY: replace the OS name lookup (fn → string|null), or null to restore. */
export function __setOsNameForTest(fn) { _osNameFn = fn; _osNameCache = undefined; }

/** This computer's own OS name: macOS scutil (argv, 2 s), else os.hostname(). Cached. */
export async function osComputerName() {
  if (_osNameFn) return _osNameFn();
  if (_osNameCache !== undefined) return _osNameCache;
  let name = null;
  if (process.platform === 'darwin') {
    name = await new Promise((resolve) => {
      execFile('/usr/sbin/scutil', ['--get', 'ComputerName'], { timeout: 2000 }, (err, stdout) => {
        resolve(err ? null : String(stdout || '').trim() || null);
      });
    });
  }
  if (!name) { try { name = os.hostname() || null; } catch { name = null; } }
  _osNameCache = name;
  return name;
}

/**
 * The file's object, from the four validated sources. Key order fixed.
 * `updatedAt` is supplied by the caller (kept when nothing else changed).
 */
export function computerObject({ name, nameSource, platform, siblings, installId, updatedAt }) {
  const clean = cleanComputerName(name);
  if (!clean) return null;
  if (nameSource !== 'user' && nameSource !== 'default') return null;
  if (!PLATFORMS.includes(platform)) return null;
  const sib = [...new Set((Array.isArray(siblings) ? siblings : [])
    .filter((x) => typeof x === 'string' && INSTALL_ID_RE.test(x) && x !== installId))].sort().slice(0, SIBLINGS_MAX);
  return { v: COMPUTER_FILE_VERSION, name: clean, nameSource, platform, siblings: sib, updatedAt };
}

/** Exact bytes: 2-space JSON and a trailing newline. */
export function serializeComputer(obj) { return JSON.stringify(obj, null, 2) + '\n'; }

/** Re-validate one parsed file. Returns the clean object or null. */
export function validateComputerFile(data, id) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.v !== COMPUTER_FILE_VERSION) return null;
  if (typeof id !== 'string' || !INSTALL_ID_RE.test(id)) return null;
  if (typeof data.updatedAt !== 'string' || !Number.isFinite(Date.parse(data.updatedAt))) return null;
  if (!Array.isArray(data.siblings) || data.siblings.length > SIBLINGS_MAX) return null;
  if (!data.siblings.every((x) => typeof x === 'string' && INSTALL_ID_RE.test(x))) return null;
  const obj = computerObject({ ...data, installId: id });
  if (!obj || obj.name !== data.name) return null;
  return { id, ...obj };
}

/**
 * Every computer file in the folder, validated. Never throws.
 * @returns {Promise<Array<{id, v, name, nameSource, platform, siblings, updatedAt}>>}
 */
export async function readComputerFiles(domainsDir) {
  const dir = computersDir(domainsDir);
  if (!dir) return [];
  let names;
  try {
    const st = await lstat(dir);
    if (!st.isDirectory()) return [];
    names = await readdir(dir);
  } catch { return []; }
  const out = [];
  for (const n of names.sort()) {
    const m = n.match(/^([0-9a-f]{4,16})\.json$/);
    if (!m || !INSTALL_ID_RE.test(m[1])) continue;
    const abs = path.join(dir, n);
    try {
      const st = await lstat(abs);
      if (!st.isFile() || st.size > COMPUTER_FILE_MAX_BYTES) continue;
      const v = validateComputerFile(JSON.parse(await readFile(abs, 'utf8')), m[1]);
      if (v) out.push(v);
    } catch { /* skipped, never thrown */ }
  }
  return out;
}

/** This install's own file, validated, or null. */
export async function readOwnComputerFile(domainsDir, id) {
  const file = computerFilePath(domainsDir, id);
  if (!file) return null;
  try {
    const st = await lstat(file);
    if (!st.isFile() || st.size > COMPUTER_FILE_MAX_BYTES) return null;
    const text = await readFile(file, 'utf8');
    return { text, data: validateComputerFile(JSON.parse(text), id) };
  } catch { return null; }
}

/**
 * The name this install publishes: the setting (validated), else the default.
 * @param {{ setting: string|null, platform, osName }} p
 */
export function resolveOwnName({ setting, platform = process.platform, osName = '' }) {
  const user = cleanComputerName(setting);
  if (user) return { name: user, nameSource: 'user' };
  return { name: defaultComputerName({ platform, osName }), nameSource: 'default' };
}

/**
 * Publish this install's computer file — the ONE writer. Writes only when the
 * bytes would differ; `updatedAt` changes only when name, nameSource, platform
 * or siblings change. Never deletes, never writes another id's file, never
 * follows a symlink (writeFileAtomic refuses).
 *
 * @param {{ domainsDir, installId, syncConfigured, setting, siblings, platform?, osName?, now? }} p
 * @returns {Promise<{ written: boolean, reason: string|null, file?: object }>}
 */
export async function publishComputerFile({
  domainsDir, installId, syncConfigured, setting, siblings = [],
  platform = process.platform, osName = null, now = () => new Date(), reason = null,
} = {}) {
  if (!syncConfigured) return { written: false, reason: 'sync-off' };
  if (typeof installId !== 'string' || !INSTALL_ID_RE.test(installId)) return { written: false, reason: 'no-install-id' };
  const file = computerFilePath(domainsDir, installId);
  if (!file) return { written: false, reason: 'no-install-id' };
  const own = resolveOwnName({ setting, platform, osName: osName === null ? await osComputerName() : osName });
  const existing = await readOwnComputerFile(domainsDir, installId);
  const draft = computerObject({ ...own, platform, siblings, installId, updatedAt: 'x' });
  if (!draft) return { written: false, reason: 'invalid' };
  const prev = existing && existing.data;
  const sameFacts = prev && prev.name === draft.name && prev.nameSource === draft.nameSource
    && prev.platform === draft.platform && JSON.stringify(prev.siblings) === JSON.stringify(draft.siblings);
  draft.updatedAt = sameFacts ? prev.updatedAt : now().toISOString();
  const bytes = serializeComputer(draft);
  if (existing && existing.text === bytes) return { written: false, reason: 'current', file: draft };
  await mkdir(path.dirname(file), { recursive: true });
  // Never through a linked folder: `.curator` and `computers` must be real
  // folders inside the knowledge folder (writeFileAtomic refuses a linked leaf).
  for (const d of [path.dirname(path.dirname(file)), path.dirname(file)]) {
    const st = await lstat(d);
    if (st.isSymbolicLink() || !st.isDirectory()) return { written: false, reason: 'not-a-folder' };
  }
  await writeFileAtomic(file, bytes, 'utf8');
  return { written: true, reason, file: draft };
}

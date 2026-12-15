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
 * part after a possessive ("Sam’s Mac mini" → "Mac mini"), else a platform
 * word. The OS name is served locally only, as the editor's hint.
 */
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { lstat, readdir, readFile, mkdir } from 'node:fs/promises';
import { computersDir, computerFilePath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { INSTALL_ID_RE } from './working-state.js';
import { listHarnesses } from './harness-adapters.js';

export const COMPUTER_FILE_VERSION = 1;
export const COMPUTER_FILE_MAX_BYTES = 4096;
export const SIBLINGS_MAX = 8;
export const PLATFORMS = Object.freeze(['darwin', 'win32', 'linux']);
const PLATFORM_WORD = Object.freeze({ darwin: 'Mac', win32: 'Windows PC', linux: 'Linux computer' });

import { cleanComputerName, COMPUTER_NAME_MAX } from './computer-name-rule.js';
export { cleanComputerName, COMPUTER_NAME_MAX };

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
export function computerObject({ name, nameSource, platform, siblings, installId, updatedAt, seenAt, open, autoBackup }) {
  const clean = cleanComputerName(name);
  if (!clean) return null;
  if (nameSource !== 'user' && nameSource !== 'default') return null;
  if (!PLATFORMS.includes(platform)) return null;
  const sib = [...new Set((Array.isArray(siblings) ? siblings : [])
    .filter((x) => typeof x === 'string' && INSTALL_ID_RE.test(x) && x !== installId))].sort().slice(0, SIBLINGS_MAX);
  const obj = { v: COMPUTER_FILE_VERSION, name: clean, nameSource, platform, siblings: sib, updatedAt };
  // v4.13.0 (CONTRACT §1.6): three OPTIONAL keys, fixed order after
  // `updatedAt`. `v` stays 1 — v4.12.x readers refuse any other `v` but ignore
  // keys they do not know, so a bump would drop this computer from them. Each
  // key is validated on its own; a bad one is LEFT OUT (never the file).
  const s = cleanSeenAt(seenAt);
  if (s) obj.seenAt = s;
  const o = cleanOpenList(open);
  if (o) obj.open = o;
  if (typeof autoBackup === 'boolean') obj.autoBackup = autoBackup;
  return obj;
}

/** The longest `open` list a file may carry. */
export const OPEN_MAX = 16;
/** A `seenAt` more than this far ahead of the reader's clock is dropped. */
export const SEEN_AT_AHEAD_MS = 24 * 60 * 60 * 1000;

/** `seenAt`: an ISO time no more than a day ahead of now, else null. */
export function cleanSeenAt(v, now = Date.now()) {
  if (typeof v !== 'string' || v.length > 40) return null;
  const t = Date.parse(v);
  if (!Number.isFinite(t) || t > now + SEEN_AT_AHEAD_MS) return null;
  return new Date(t).toISOString();
}

/**
 * `open`: sorted, unique adapter ids from listHarnesses(), at most OPEN_MAX —
 * or null when the value is not such a list (one unknown id makes the WHOLE
 * key unusable: it is dropped, never trimmed into a different claim).
 */
export function cleanOpenList(v) {
  if (!Array.isArray(v) || v.length > OPEN_MAX) return null;
  let ids = [];
  try { ids = listHarnesses(); } catch { ids = []; }
  if (!v.every((x) => typeof x === 'string' && ids.includes(x))) return null;
  return [...new Set(v)].sort();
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
  // v4.13.0 (CONTRACT §1.6): `heartbeat` = { open } refreshes `seenAt` (now)
  // and `open`; null keeps the values already in the file (a push that sends
  // nothing else never rewrites them — see sync.js publishThisComputer).
  // `autoBackup` (boolean) is this install's setting; undefined keeps it.
  heartbeat = null, autoBackup = undefined,
} = {}) {
  if (!syncConfigured) return { written: false, reason: 'sync-off' };
  if (typeof installId !== 'string' || !INSTALL_ID_RE.test(installId)) return { written: false, reason: 'no-install-id' };
  const file = computerFilePath(domainsDir, installId);
  if (!file) return { written: false, reason: 'no-install-id' };
  const own = resolveOwnName({ setting, platform, osName: osName === null ? await osComputerName() : osName });
  const existing = await readOwnComputerFile(domainsDir, installId);
  const prev = existing && existing.data;
  const stamp = now();
  const optional = {
    seenAt: heartbeat ? stamp.toISOString() : (prev ? prev.seenAt : undefined),
    open: heartbeat ? (Array.isArray(heartbeat.open) ? heartbeat.open : []) : (prev ? prev.open : undefined),
    autoBackup: typeof autoBackup === 'boolean' ? autoBackup : (prev ? prev.autoBackup : undefined),
  };
  const draft = computerObject({ ...own, platform, siblings, installId, updatedAt: 'x', ...optional });
  if (!draft) return { written: false, reason: 'invalid' };
  const sameFacts = prev && prev.name === draft.name && prev.nameSource === draft.nameSource
    && prev.platform === draft.platform && JSON.stringify(prev.siblings) === JSON.stringify(draft.siblings);
  draft.updatedAt = sameFacts ? prev.updatedAt : stamp.toISOString();
  const bytes = serializeComputer(draft);
  if (existing && existing.text === bytes) return { written: false, reason: 'current', file: draft, factsChanged: false };
  // `factsChanged`: the name, platform, siblings or the automatic-backup
  // setting moved — anything a person would call a change. A rewrite of
  // `seenAt`/`open` alone is app bookkeeping (§6-7: left out of "sent N").
  const factsChanged = !sameFacts || !prev || prev.autoBackup !== draft.autoBackup;
  // Never through a linked folder: `.curator` and `computers` must be real
  // folders inside the knowledge folder (writeFileAtomic refuses a linked
  // leaf). Each level is lstat'ed BEFORE it is made, one level at a time, so
  // a linked `.curator` never gets a `computers` folder made inside its
  // target (audit L3).
  for (const d of [path.dirname(path.dirname(file)), path.dirname(file)]) {
    let st = null;
    try { st = await lstat(d); } catch (err) { if (err && err.code !== 'ENOENT') return { written: false, reason: 'not-a-folder' }; }
    if (st && (st.isSymbolicLink() || !st.isDirectory())) return { written: false, reason: 'not-a-folder' };
    if (!st) {
      try { await mkdir(d); } catch (err) { if (!err || err.code !== 'EEXIST') throw err; }
      const st2 = await lstat(d);
      if (st2.isSymbolicLink() || !st2.isDirectory()) return { written: false, reason: 'not-a-folder' };
    }
  }
  await writeFileAtomic(file, bytes, 'utf8');
  return { written: true, reason, file: draft, factsChanged };
}

/**
 * v4.13.0 (§6-7): do two computer files say the same FACTS? Every key but the
 * heartbeat (`seenAt`, `open`) compared — a rewrite that moved only those is
 * app bookkeeping. Pure; non-objects are never equal.
 */
export function computerFactsEqual(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  const strip = (o) => {
    const { seenAt, open, ...rest } = o;
    return JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
  };
  return strip(a) === strip(b);
}

// ── v4.18.0: AGENT NAMES (orchestration, CONTRACT-v4180 §2.1) ────────────
//
// An agent is `<scope>/<machine>`. Its name on screen is COMPUTED, never
// stored: the agent harness's label · the computer's name ("Codex · Mac
// mini"). No agent rename: rename the computer with the existing Rename.
// The computer is found by the app's own grouping (machine-name.js), so the
// name here is the one Home and Backup already show.
import { groupComputers2, computerNames, installIdOfMachine } from '../public/next/shared/machine-name.js';
import { normaliseHarness, harnessRowLabel } from './harness-names.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';

// ── v4.19.0 (F7): A NAME, OR NONE ────────────────────────────────────────
//
// "Another computer" was used as a NAME, and nobody could tell which one was
// meant. A computer's name file reaches this computer with Back up now, while
// "newer handoffs wait" is read from GitHub, so a computer could be known and
// not named. Now its file is read from the copy of GitHub this computer has
// already fetched; with no name anywhere the computer is "Unnamed computer",
// `named: false`, on every server answer.

/** computerNames (shared/machine-name.js), where a computer nobody named says so. Pure. */
export function namedComputers(groups, opts = {}) {
  let n = 0;
  return new Map([...computerNames(groups, opts)].map(([k, v]) => {
    if (v.named || !/^(Another|Unnamed) computer( · \d+)?$/.test(v.name)) return [k, v];
    n++;
    return [k, { name: n > 1 ? `${UNNAMED_COMPUTER} · ${n}` : UNNAMED_COMPUTER, named: false }];
  }));
}

/** `git grep -z -e ''` over the fetched files → the valid ones. Pure. */
export function parseFetchedComputers(stdout) {
  const texts = new Map();
  for (const line of String(stdout || '').split('\n')) {
    const m = /^[^\0]*:\.curator\/computers\/([0-9a-f]{4,16})\.json\0([\s\S]*)$/.exec(line);
    if (m) texts.set(m[1], `${texts.get(m[1]) || ''}${m[2]}\n`);
  }
  const out = [];
  for (const [id, text] of texts) {
    if (Buffer.byteLength(text) > COMPUTER_FILE_MAX_BYTES) continue;
    try { const v = validateComputerFile(JSON.parse(text), id); if (v) out.push(v); } catch { /* skipped */ }
  }
  return out;
}

let _fetched = { key: null, value: null };
/**
 * The computer files in the copy of the backup this computer last fetched. One
 * local `git grep`, no network, through git-limit.js, kept until a ref moves.
 * Never throws: [] when there is none.
 */
export async function readFetchedComputerFiles() {
  try {
    const sync = await import('./sync.js');
    if (!sync.isConfigured()) return [];
    const { gitDir } = await sync.laneContext();
    const key = sync.syncGitFingerprint(gitDir);
    if (_fetched.key === key) return await _fetched.value;
    const { runLimited } = await import('./git-limit.js');
    const value = runLimited(() => new Promise((resolve) => {
      execFile('git', [`--git-dir=${gitDir}`, 'grep', '-z', '-e', '', 'refs/remotes/origin/main', '--', '.curator/computers'],
        { timeout: 5000, maxBuffer: 1024 * 1024, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout)));
    }), { site: 'computers.js:readFetchedComputerFiles', sub: 'grep' }).then(parseFetchedComputers, () => []);
    _fetched = { key, value };
    return await value;
  } catch { return []; }
}

/**
 * The computer files known here: the local ones and, ONLY when one of the
 * install ids asked for has no local file, the fetched ones for what is
 * missing. With every computer named nothing more is read.
 */
export async function knownComputerFiles(domainsDir, installIds = []) {
  const files = await readComputerFiles(domainsDir);
  const have = new Set(files.map((f) => f.id));
  const missing = new Set((installIds || []).filter((id) => typeof id === 'string' && INSTALL_ID_RE.test(id) && !have.has(id)));
  if (!missing.size) return files;
  const more = (await readFetchedComputerFiles()).filter((f) => missing.has(f.id));
  return more.length ? [...files, ...more] : files;
}

/** The lab behind a harness, when the harness has one (its own models). */
export const HARNESS_LAB = Object.freeze({
  'claude-code': 'Anthropic', 'claude-desktop': 'Anthropic', codex: 'OpenAI', 'gemini-cli': 'Google',
  antigravity: 'Google', dsh: 'DeepSeek',
});
const MODEL_LABS = [
  [/^(claude|anthropic)/i, 'Anthropic'], [/^(gpt|o\d|codex|openai|chatgpt)/i, 'OpenAI'], [/^(gemini|gemma|google)/i, 'Google'],
  [/^deepseek/i, 'DeepSeek'], [/^(qwen|alibaba)/i, 'Alibaba'], [/^(grok|xai)/i, 'xAI'], [/^(glm|zhipu)/i, 'Zhipu'],
  [/^(kimi|moonshot)/i, 'Moonshot'], [/^(mistral|codestral|devstral)/i, 'Mistral'], [/^(llama|meta)/i, 'Meta'],
];

/** The lab whose model does the work: the model id first, else the harness's own. Pure. */
export function labOf({ harness = null, model = null } = {}) {
  if (typeof model === 'string' && model) {
    const m = model.replace(/^[a-z-]+\//i, '');
    for (const [re, lab] of MODEL_LABS) if (re.test(m)) return lab;
  }
  return (harness && HARNESS_LAB[harness]) || null;
}

/** The harness id and label of an agent: its saves' label, else its scope. Pure. */
export function harnessOfAgent(agent, rawLabel = null) {
  const scope = String(agent || '').split('/')[0] || '';
  const n = normaliseHarness(typeof rawLabel === 'string' && rawLabel ? rawLabel : scope) || normaliseHarness(scope);
  const id = n ? n.id : scope;
  let label = n ? n.label : scope;
  try { const row = harnessRowLabel(id); if (row && n && n.label === row) label = row; } catch { /* keep */ }
  return { id, label };
}

/**
 * PURE: name every agent from the grouping. `agents`: [{agent, harness?, model?}].
 * Returns Map agent → { agent, name, harness, harnessLabel, computer, here, lab }.
 */
export function agentNamesFrom({ agents = [], files = [], installIdsHere = [], machinesHere = [], hereName = null } = {}) {
  const machines = [...new Set(agents.map((a) => String(a.agent || '').split('/')[1]).filter(Boolean))];
  const groups = groupComputers2({ files, installIdsHere, machinesSeen: [...machinesHere, ...machines] });
  const names = namedComputers(groups, { hereName });
  const out = new Map();
  for (const a of agents) {
    const [, machine] = String(a.agent || '').split('/');
    const g = groups.find((x) => (x.machineIds || []).includes(machine) || (x.installIds || []).includes(installIdOfMachine(machine)));
    const here = machinesHere.includes(machine) || !!(g && g.here);
    const computer = here && hereName ? hereName : (g && names.get(g.key) ? names.get(g.key).name : UNNAMED_COMPUTER);
    const h = harnessOfAgent(a.agent, a.harness);
    out.set(a.agent, {
      agent: a.agent, name: `${h.label} · ${computer}`, harness: h.id, harnessLabel: h.label, computer, here,
      lab: labOf({ harness: h.id, model: a.model || null }),
    });
  }
  return out;
}

/**
 * The same, reading this computer's facts (the computer files, this install's
 * name). For the MCP and the routes. Never throws.
 * @param {{ domainsDir, agents, installIdsHere?, machinesHere?, setting? }} p
 */
export async function agentNames({ domainsDir, agents = [], installIdsHere = [], machinesHere = [], setting = null, files: given = null } = {}) {
  let files = Array.isArray(given) ? given : [];
  if (!Array.isArray(given)) { try { files = await readComputerFiles(domainsDir); } catch { files = []; } }
  let hereName = null;
  try { hereName = resolveOwnName({ setting, platform: process.platform, osName: (await osComputerName()) || '' }).name; } catch { hereName = null; }
  return agentNamesFrom({ agents, files, installIdsHere, machinesHere, hereName });
}

/**
 * The Setup check (v3.77.0) — what is wired for The Curator on THIS machine and
 * in ONE project's repository, and what the project's own saves prove.
 *
 * ONE DERIVATION, THREE SURFACES: Context › project › step 5 "Setup",
 * Settings › MCP bridge › "Tools on this Mac", and `my-curator doctor` (which
 * imports the file inspectors below instead of keeping its own copies).
 *
 * ── READ-ONLY, AND WHAT "READ" MAY RETURN ──────────────────────────────────
 * Nothing here writes a file, a config, a marker or a git ref. Harness config
 * files hold OTHER servers' entries, and their `env` blocks hold API keys, so
 * an inspector returns only: whether the file is present, whether it parsed,
 * whether it names `my-curator`, and OUR entry's command and `--domains-path`.
 * Never file text, never another server's name, never an `env` value.
 * `scripts/test-setup-check.js` plants a fake key in every fixture config and
 * asserts it never appears in any result.
 *
 * ── EVIDENCE BEFORE CONFIGURATION ──────────────────────────────────────────
 * A config file we read — or failed to find — only EXPLAINS. A save that a tool
 * made to this project, from a machine, under its own scope, PROVES the bridge,
 * the instructions and the scope all worked. When the two disagree the result
 * carries both: measured 2026-09-26 on the maintainer's Mac, ~/.claude.json
 * named no `my-curator` while Claude Code sessions had the tools (Claude
 * Desktop's config named it), and a reader that trusted the file said
 * "not configured" about a working setup.
 *
 * ── THE STATES ─────────────────────────────────────────────────────────────
 * Every cell is one of STATES. There is no score and no percentage: a count of
 * "to fix" rows is the only aggregate, because it counts real rows.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { folderKey, realFolder, sameFolder, storedSpelling } from './folder-identity.js';
import { classifySkillFiles, classifySkillMdText, knownSkillVersions, readSkillStamp, shippedSkillsVersion, versionWords } from './skill-versions.js';
import { resolveLocation, LOCATIONS as HARNESS_LOCATIONS } from './harness-locations.js';
import path from 'node:path';
import { CLAUDE_APP_NO_COPY_WORD, SKILLS_WORDS } from '../public/next/shared/words.js';
import { shortMachineNames, groupComputers2 } from '../public/next/shared/machine-name.js';
import { namedComputers } from './computers.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';
import { renderTemplate, KNOWN_BLOCKS, stopsAntigravity, SECTION_TEMPLATE } from '../public/next/shared/agent-instructions.js';
import {
  MCP_SERVER_NAME, adapterFor, displayTemplate, listHarnesses, resolveTemplates, skillRootsFor, harnessSurfaces, surfaceJson,
} from './harness-adapters.js';
import { normaliseHarness, harnessRowLabel } from './harness-names.js';
import { saveNamesFrom } from './save-names.js';
import { gitRead as gitFactsRead, repoFileFacts, upstreamIsOwn } from './git-facts.js';
import { installIdOf } from './tray-summary.js';
import { lastCallMsOf, stillCallsHere, namedCallsAreItsOwn } from './in-use.js';
import { WORKERS_FILENAME } from './workers.js';

// The machine word in user-visible text (v3.87.0; v4.17.0, owner A26: "this
// computer" on every OS). The same word as src/public/next/shared/platform.js.
let _platformOverride = null;
/** Test seam: pin the platform for the strings below; null clears. */
export function __setSetupPlatform(p) { _platformOverride = p || null; }
/**
 * The machine word: always 'computer' (v4.17.0, owner A26 — "this computer" on
 * every OS, never "this Mac" / "this PC"). Callers may still pass a platform.
 */
export function machineWord() {
  return 'computer';
}
const thisMachineText = () => `this ${machineWord()}`;

/** The platform the Setup check reads for (the same seams as machineWord). */
export function setupPlatform() {
  return _platformOverride || process.env.CURATOR_TEST_SETUP_PLATFORM || process.platform;
}

const WIN_PATH_LOOK_RE = /^(?:[A-Za-z]:[\\/]|\\\\)/;
/** path.win32 for a Windows-looking path, else the host's path (a simulated win32 over a POSIX scratch home). */
function pathForHome(home) {
  if (process.platform === 'win32') return path.win32;
  return typeof home === 'string' && WIN_PATH_LOOK_RE.test(home) ? path.win32 : path;
}

/**
 * `{localAppData, appData}` on Windows (v4.1.2, audit W1), or null. Production
 * reads %LOCALAPPDATA% and %APPDATA%. A test (CURATOR_TEST_SETUP_HOME or
 * CURATOR_TEST_USER_DATA_DIR set) NEVER reads the process's real ones — on a
 * Windows CI runner they are the runner's real folders — and derives
 * `<home>\AppData\Local` and `<home>\AppData\Roaming` instead. The same rule as
 * the installer's `winRoots` (src/brain/mcp-install.js).
 */
export function setupWinRoots(home, env = process.env) {
  if (!home) return null;
  const P = pathForHome(home);
  const test = !!(env.CURATOR_TEST_SETUP_HOME || env.CURATOR_TEST_USER_DATA_DIR);
  const la = test ? P.join(home, 'AppData', 'Local') : env.LOCALAPPDATA;
  const ad = test ? P.join(home, 'AppData', 'Roaming') : env.APPDATA;
  if (typeof la !== 'string' || typeof ad !== 'string' || !P.isAbsolute(la) || !P.isAbsolute(ad)) return null;
  return { localAppData: P.resolve(la), appData: P.resolve(ad) };
}

/**
 * Claude Desktop's Windows config files, every candidate the one-click
 * installer reads (`harness-adapters.js` → mcpConfig.platforms.win32; the
 * selection rules are `resolveWinClaude` in mcp-install.js). The Setup check
 * only READS, so it reads all of them: whichever one holds the entry is the
 * evidence. Returns absolute paths, or [] without roots.
 */
export function winClaudeDesktopFiles(home, roots) {
  const w = adapterFor('claude-desktop')?.mcpConfig?.platforms?.win32;
  if (!w || !roots) return [];
  const P = pathForHome(home);
  return w.candidates.map((c) => {
    const base = c.base === 'localappdata' ? roots.localAppData : c.base === 'appdata' ? roots.appData : null;
    return base ? P.join(base, ...c.segments) : null;
  }).filter(Boolean);
}

/**
 * Two paths name the same place? On Windows a path is case-insensitive and
 * either separator works (v4.1.2, audit W12); elsewhere a strict compare,
 * exactly as before.
 */
export function samePath(a, b, platform = setupPlatform()) {
  if (typeof a !== 'string' || typeof b !== 'string') return a === b;
  if (platform !== 'win32') return a === b;
  const norm = (p) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  return norm(a) === norm(b);
}

/** `p` is inside folder `dir` (not equal)? Case-insensitive on Windows (W12). */
export function isInsideDir(p, dir, platform = setupPlatform()) {
  if (typeof p !== 'string' || typeof dir !== 'string' || !dir) return false;
  if (platform !== 'win32') return p.startsWith(dir + path.sep);
  const norm = (x) => x.replace(/\//g, '\\').toLowerCase();
  return norm(p).startsWith(norm(dir).replace(/\\+$/, '') + '\\');
}

export const STATES = Object.freeze({
  OK: 'ok',
  FIX: 'fix',
  CANT: 'cant-check',
  NOT_CHECKED: 'not-checked',
  UNMEASURED: 'unmeasured',
  NONE: 'none',
  // v4.16.0: something the person MAY do and nothing is wrong without it — a
  // block that is an exact EARLIER shipped text ("Update available"). Never a
  // to-fix line, never counted as a need.
  OPTIONAL: 'optional',
});

export const SKILL_NAMES = Object.freeze(['my-curator', 'curator-continuity']);

/** File states that tell us nothing about the entry (see FILE_STATES). */
const BAD_FILE_STATES = new Set(['empty', 'invalid', 'unopenable']);
const BAD_FILE_WORDS = Object.freeze({
  empty: 'is empty',
  invalid: 'could not be read (not valid JSON)',
  unopenable: 'could not be opened (a macOS permission)',
});

/** `~/…` for a path under `home` — a DISPLAY string only; paths stay absolute. */
export function tildeUnder(home, p) {
  return typeof p === 'string' && home && (p === home || p.startsWith(`${home}/`)) ? `~${p.slice(home.length)}` : p;
}

/**
 * A path for a HUMAN on the Setup check's platform. Off Windows: tildeUnder,
 * unchanged. On Windows (v4.1.2, W1): `%LOCALAPPDATA%\…`, `%APPDATA%\…` or
 * `%USERPROFILE%\…`, the forms the installer's displayFor uses, else as is.
 */
export function setupDisplay(home, p, platform = setupPlatform(), roots = undefined) {
  if (platform !== 'win32') return tildeUnder(home, p);
  if (typeof p !== 'string') return p;
  const r = roots === undefined ? setupWinRoots(home) : roots;
  const bases = [];
  if (r) bases.push(['%LOCALAPPDATA%', r.localAppData], ['%APPDATA%', r.appData]);
  if (home) bases.push(['%USERPROFILE%', home]);
  bases.sort((x, y) => y[1].length - x[1].length);
  const norm = (x) => x.replace(/\//g, '\\').toLowerCase();
  const pl = norm(p);
  for (const [name, b] of bases) {
    const bl = norm(b).replace(/\\+$/, '');
    if (pl === bl) return name;
    if (pl.startsWith(`${bl}\\`)) return `${name}${p.slice(bl.length).replace(/\//g, '\\')}`;
  }
  return p;
}

// ─────────────────────────────────────────────────────────────────────────
// Reading JSON, including JSONC
// ─────────────────────────────────────────────────────────────────────────

/**
 * Strip `//` and `/* *\/` comments and trailing commas OUTSIDE strings.
 * Enough for opencode.jsonc; not a general JSON5 reader.
 */
export function stripJsonComments(text) {
  let out = '';
  let i = 0;
  let inStr = false;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (inStr) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  // Trailing commas before } or ] — outside strings, which the pass above
  // already made safe to scan because comments are gone; strings can still
  // hold ",}" so re-walk with a string guard.
  let res = '';
  inStr = false;
  for (let j = 0; j < out.length; j++) {
    const c = out[j];
    if (inStr) {
      res += c;
      if (c === '\\') { res += out[j + 1] ?? ''; j++; continue; }
      if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; res += c; continue; }
    if (c === ',') {
      let k = j + 1;
      while (k < out.length && /\s/.test(out[k])) k++;
      if (out[k] === '}' || out[k] === ']') continue;
    }
    res += c;
  }
  return res;
}

/**
 * The five states a config file can be in (v3.78.0). Before this, an empty
 * file and a file macOS would not let us open were indistinguishable from
 * "broken" and "absent" respectively — measured 2026-09-28: a 0-byte
 * `~/.gemini/antigravity/mcp_config.json` beside a WORKING
 * `~/.gemini/config/mcp_config.json` turned Antigravity red with "a config
 * file could not be read", and an EACCES file read as not there at all.
 *
 *   missing     no file at that path
 *   unopenable  the file exists and reading it failed (EACCES, a macOS
 *               privacy refusal, a folder where a file should be)
 *   empty       0 bytes, or whitespace only — a half-written or placeholder file
 *   invalid     text that does not parse (JSON, or JSONC after comments go)
 *   ok          parsed
 */
/**
 * v4.11.2 fix round (audit M5): the apps KNOWN to read their MCP file as
 * strict JSON — a comment or a trailing comma stops them loading it. The
 * Claude app (claude_desktop_config.json) and Claude Code (~/.claude.json)
 * both read theirs with JSON.parse. Every other adapter without `jsonc: true`
 * is unverified: a file that parses only leniently is a note, never ◆.
 */
export const STRICT_JSON_IDS = new Set(['claude-desktop', 'claude-code']);

/** v4.11.2 fix round (audit M4 c): Setup's word for an entry with no launch command. */
export const NO_COMMAND_WORD = 'entry has no launch command';

export const FILE_STATES = Object.freeze(['missing', 'unopenable', 'empty', 'invalid', 'ok']);

/** Read a file's text for a check: `{status, text?, bytes?, readError?}`. Never throws. */
function readForCheck(file) {
  let exists = false;
  try { exists = existsSync(file); } catch { exists = false; }
  if (!exists) return { status: 'missing' };
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (err) {
    return { status: 'unopenable', readError: String(err?.code || err?.message || 'unreadable').slice(0, 80) };
  }
  const bytes = Buffer.byteLength(text);
  // v4.11.2 fix round (audit M4 a): a UTF-8 byte-order mark is not part of
  // the JSON. The installer's reader already skips it, so without this the
  // Setup check called a file the installer reads "not valid JSON" and never
  // saw the entry in it (a missing launch file then read Ready on the doors).
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  if (!text.trim()) return { status: 'empty', bytes };
  // v4.12.0 (re-audit A-5): ONE byte-order mark is set aside; a second is not
  // something any harness parses — the file is invalid, never "off".
  if (text.charCodeAt(0) === 0xFEFF) return { status: 'ok', text, bytes, doubleBom: true };
  return { status: 'ok', text, bytes };
}

/**
 * `{present, status, json?, jsonc?, parseError?, bytes?, readError?}` — never the text.
 * `present` keeps its v3.77.0 meaning for `doctor`: the file is there (an
 * unopenable file IS there — it used to read as absent). `parseError` is set
 * for `empty` as well as `invalid`, so a reader that only knows `parseError`
 * still never treats an empty file as a working one.
 */
export function readJsonFile(file) {
  const r = readForCheck(file);
  if (r.status === 'missing') return { present: false, status: 'missing' };
  if (r.status === 'unopenable') return { present: true, status: 'unopenable', readError: r.readError };
  if (r.status === 'empty') return { present: true, status: 'empty', parseError: 'the file is empty', bytes: r.bytes };
  const { text, bytes } = r;
  if (r.doubleBom) return { present: true, status: 'invalid', parseError: 'the file starts with two byte-order marks', bytes };
  try { return { present: true, status: 'ok', json: JSON.parse(text), bytes }; } catch (err) {
    try { return { present: true, status: 'ok', json: JSON.parse(stripJsonComments(text)), bytes, jsonc: true }; }
    catch { return { present: true, status: 'invalid', parseError: err.message.slice(0, 160), bytes }; }
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Targets — where each harness keeps what, derived from the adapter table
// ─────────────────────────────────────────────────────────────────────────

/**
 * Every harness with somewhere to LOOK, resolved against `{home, project}`.
 * `project` may be '' — project-level files are then simply not listed.
 * (Moved from `src/cli/doctor.js`, whose docblock carries the full argument
 * for which harnesses get a row.)
 */
export function harnessTargets({ home = '', project = '', platform = setupPlatform(), roots = undefined } = {}) {
  const dirs = { home, project };
  // WINDOWS (v4.1.2, audit W1): Claude Desktop keeps its config under
  // %APPDATA% / %LOCALAPPDATA%, never ~/Library or ~/.config. Its row reads
  // the installer's Windows candidates instead, and the macOS-only readAlso
  // (Claude Desktop's ~/Library file, which cannot exist on Windows) is not
  // listed. Every other harness and every other platform is unchanged.
  const win = platform === 'win32';
  const winRoots = win ? (roots === undefined ? setupWinRoots(home) : roots) : null;
  const isMacOnly = (tpl) => tpl && tpl.base === 'home' && tpl.segments[0] === 'Library';
  // `cordis`: dsh's YAML patch layers, read by LINE-SCAN (no YAML parser in
  // this repository — the TOML precedent below). goose's `config.yaml` stays
  // opaque: its entry shape was never line-scanned and is not claimed here.
  const kindFor = (cfg) => (cfg.format === 'json' ? 'json' : cfg.format === 'toml' ? 'toml'
    : (cfg.format === 'yaml' && cfg.shape === 'cordis') ? 'cordis' : 'opaque');
  const rows = [];
  for (const id of listHarnesses()) {
    const a = adapterFor(id);
    if (!a) continue;
    const cfg = a.mcpConfig || null;
    const userFiles = cfg && win && cfg.platforms?.win32
      ? winClaudeDesktopFiles(home, winRoots)
      : resolveTemplates(cfg?.user || [], dirs);
    const mcpFiles = cfg
      ? [...userFiles, ...resolveTemplates(cfg.project || [], dirs)]
      : [];
    // One file per sub-folder (dsh's `~/.dsh/profiles/<name>/cordis.patch.yml`),
    // marked `expanded` because no template names it. Read-only: a listing.
    const expanded = [];
    if (cfg?.eachDir) {
      const base = resolveTemplates([cfg.eachDir.dir], dirs)[0];
      let names = [];
      try { names = base ? readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort().slice(0, 20) : []; }
      catch { names = []; }
      for (const n of names) expanded.push(path.join(base, n, cfg.eachDir.file));
    }
    if (cfg && mcpFiles.length === 0) continue;
    const kind = cfg ? kindFor(cfg) : 'json';
    const mk = (file, via, extra = {}) => ({
      file, kind, key: cfg?.key || null, via,
      tomlKey: kind === 'toml' ? `[${cfg.key}.${MCP_SERVER_NAME}]` : undefined,
      ...extra,
    });
    const row = {
      id: a.id,
      label: a.label,
      mcp: [...mcpFiles.map((f) => mk(f, 'own')), ...expanded.map((f) => mk(f, 'own', { expanded: true }))],
      // Read for this row, never written for it (see the adapter's note).
      mcpAlso: cfg ? resolveTemplates((cfg.readAlso || []).filter((tpl) => !(win && isMacOnly(tpl))), dirs).map((f) => mk(f, 'readAlso')) : [],
      projectsKey: cfg?.projectsKey || null,
      hooks: ['user', 'project', 'local']
        .flatMap((scope) => resolveTemplates(a.hooks?.configPath?.[scope] || [], dirs)
          .map((file) => ({ file, scope, kind: path.extname(file) ? 'json' : 'dir' }))),
      instructions: (a.instructionFile?.names || []).map((name) => {
        const rec = { file: project ? path.join(project, name) : null, name };
        if (a.instructionFile.cap) rec.maxBytes = a.instructionFile.cap;
        if (a.instructionFile.fromSetting) rec.fromSetting = a.instructionFile.fromSetting;
        return rec;
      }).filter((r) => r.file),
    };
    if (a.instructionFile?.firstMatch) row.firstMatch = true;
    if (!cfg) row.noMcpClient = true;
    rows.push(row);
  }
  return rows;
}

/** Our own entry in a parsed config object, or null. */
function ourEntry(json, key) {
  // v4.17.1 (A1): OpenCode's documented shape is `mcp.servers.<name>`, and
  // inside one file it wins over the older flat `mcp.<name>` (real CLIs 2.4.2
  // and 1.19.2, 2026-12-13) — the shape Setup now writes.
  if (key === 'mcp' && json && typeof json === 'object' && json.mcp && typeof json.mcp === 'object') {
    const s = json.mcp.servers;
    const n = s && typeof s === 'object' && !Array.isArray(s) ? s[MCP_SERVER_NAME] : undefined;
    if (n && typeof n === 'object') return n;
  }
  const servers = json && typeof json === 'object' ? json[key] : null;
  const e = servers && typeof servers === 'object' ? servers[MCP_SERVER_NAME] : undefined;
  return e && typeof e === 'object' ? e : null;
}

function entryFacts(entry) {
  // `command` is a string (command+args) or an ARRAY (opencode's single-array).
  let command = null;
  let args = [];
  if (Array.isArray(entry.command)) {
    command = typeof entry.command[0] === 'string' ? entry.command[0] : null;
    args = entry.command.slice(1).filter((x) => typeof x === 'string');
  } else {
    command = typeof entry.command === 'string' ? entry.command : null;
    args = Array.isArray(entry.args) ? entry.args.filter((x) => typeof x === 'string') : [];
  }
  const i = args.indexOf('--domains-path');
  // OUR entry's server script (`<install>/mcp/server.js`) — which Curator
  // install this tool launches, so the Setup check can find that install's
  // machine id on this Mac (v3.78.0). Our own entry's argument, never another's.
  // Either separator (v4.1.2, audit W10): a Windows entry names
  // `…\resources\app\mcp\server.js`.
  const serverScript = args.find((x) => /(^|[\\/])mcp[\\/]server\.js$/i.test(x)) || null;
  // v4.11.2 fix round (audit M4 c): NO launch command at all — `{}`, an empty
  // string or an empty array, and no `cmd` (goose) or `url` either. Any other
  // shape this reader does not know (an object `command`) is never called absent.
  const c0 = entry.command;
  // v4.12.0 (re-audit A-5): a number or a boolean is no launch command either
  // (it read Ready). An object stays "a shape this reader does not know" (M4 c).
  const commandAbsent = (c0 === undefined || c0 === null || typeof c0 === 'number' || typeof c0 === 'boolean'
    || (typeof c0 === 'string' && !c0.trim()) || (Array.isArray(c0) && !c0.length))
    && entry.cmd === undefined && entry.url === undefined && entry.serverUrl === undefined && entry.httpUrl === undefined;
  return { command, domainsPath: i !== -1 && typeof args[i + 1] === 'string' ? args[i + 1] : null, serverScript, launchArgs: args, ...(commandAbsent ? { commandAbsent: true } : {}) };
}

let _launchExists = null;
/**
 * TEST-ONLY: replace the launch-file probe (a function of an absolute path),
 * or null for the disk. Suites whose fixtures name made-up install paths set
 * it; the launch-file rule itself is proved with it set both ways.
 */
export function __setLaunchExists(fn) { _launchExists = typeof fn === 'function' ? fn : null; }

/** Our server script as an argument, in either separator (v3.88.1). */
const LAUNCH_SCRIPT_RE = /(^|[\\/])mcp[\\/]server\.js$/i;

function isAbsoluteAnywhere(p) {
  return typeof p === 'string' && p !== '' && (path.posix.isAbsolute(p) || path.win32.isAbsolute(p));
}

/**
 * THE LAUNCH FILES AN ENTRY NAMES THAT ARE NOT ON DISK (v3.88.1).
 *
 * MEASURED 2026-11-01 on the owner's Windows PC: Claude Desktop's my-curator
 * entry still named `C:\Program Files\nodejs\node.exe` and an old checkout's
 * `mcp\server.js` after both had been uninstalled, so Claude Desktop said "My
 * Curator could not start" — and the Setup check never said why, because it
 * only recognised a POSIX absolute path (`startsWith('/')`) and never looked
 * at the script argument at all.
 *
 * Returns the ABSOLUTE paths among the entry's `command` and its
 * `…/mcp/server.js` argument that do not exist, in either path syntax (a
 * Windows path on a Mac is missing, which is true). A bare command (`node`,
 * `npx`) is resolved by the client's PATH and is never judged here. `exists`
 * is the seam; a throwing probe counts as missing (it cannot be launched).
 */
export function missingLaunchFiles(command, args, exists = _launchExists || existsSync) {
  const out = [];
  const check = (p) => {
    if (!isAbsoluteAnywhere(p) || out.includes(p)) return;
    let ok = false;
    try { ok = !!exists(p); } catch { ok = false; }
    if (!ok) out.push(p);
  };
  if (typeof command === 'string') check(command);
  for (const a of Array.isArray(args) ? args : []) if (typeof a === 'string' && LAUNCH_SCRIPT_RE.test(a)) check(a);
  return out;
}

/** The line a Cordis patch carries for our server — `serverName: my-curator`, quoted or not, not commented. */
const CORDIS_SERVER_RE = new RegExp(`^\\s*serverName:\\s*(["']?)${MCP_SERVER_NAME}\\1\\s*(#.*)?$`);

/**
 * Does this config file name the my-curator server, and where does it point?
 * `opts.repo` (absolute) additionally reads `<projectsKey>[repo][key]` —
 * Claude Code's local-scope entries in ~/.claude.json.
 */
export function inspectMcpFile(target, opts = {}) {
  if (target.kind === 'toml' || target.kind === 'cordis') {
    // LINE-SCAN (no TOML or YAML parser in this repository): a malformed file
    // cannot be detected, so `invalid` is never reported here — only missing,
    // unopenable, empty, or read.
    const r = readForCheck(target.file);
    if (r.status === 'missing') return { present: false, status: 'missing' };
    if (r.status === 'unopenable') return { present: true, status: 'unopenable', readError: r.readError };
    if (r.status === 'empty') return { present: true, status: 'empty', parseError: 'the file is empty', bytes: r.bytes };
    const lines = r.text.split('\n');
    const named = target.kind === 'toml'
      ? lines.some((l) => l.trim().startsWith(target.tomlKey))
      : lines.some((l) => CORDIS_SERVER_RE.test(l));
    return {
      present: true, status: 'ok', named,
      scan: `line-scan (no ${target.kind === 'toml' ? 'TOML' : 'YAML'} parser — a malformed file cannot be detected)`,
    };
  }
  if (target.kind === 'dir') {
    try { return { present: existsSync(target.file) && statSync(target.file).isDirectory() }; }
    catch { return { present: false }; }
  }
  if (target.kind === 'opaque') {
    const present = existsSync(target.file);
    return { present, status: present ? 'ok' : 'missing', opaque: true };
  }
  const r = readJsonFile(target.file);
  if (!r.present || r.status !== 'ok') {
    const { json, ...rest } = r;
    return rest;
  }
  let entry = ourEntry(r.json, target.key);
  let at = entry ? 'top' : null;
  if (!entry && opts.projectsKey && opts.repo && r.json && typeof r.json[opts.projectsKey] === 'object') {
    const all = r.json[opts.projectsKey];
    // F60: the key is the spelling Claude Code was opened with; the same folder in another one counts.
    const flat = (x) => x.normalize('NFC').toLowerCase();
    const p = all[opts.repo] || all[Object.keys(all).find((k) => flat(k) === flat(opts.repo) && ourEntry(all[k] || {}, target.key) && sameFolder(k, opts.repo))];
    const e = p && typeof p === 'object' ? ourEntry(p, target.key) : null;
    if (e) { entry = e; at = 'project'; }
  }
  const base = { present: true, status: 'ok', ...(r.jsonc ? { jsonc: true } : {}) };
  if (!entry) return { ...base, named: false };
  return { ...base, named: true, at, ...entryFacts(entry) };
}

/** A Curator hook command, in any form install-hooks writes. */
export const OUR_HOOK_RE = /curator(?:\.js)?['"]?\s+hook\s/;

/** Curator hook entries in a harness hook file, plus the accepted-and-inert ones. */
export function inspectHookFile(harnessId, file) {
  const r = readJsonFile(file);
  if (!r.present || r.status !== 'ok') { const { json, ...rest } = r; return rest; }
  const text = JSON.stringify(r.json);
  const ours = OUR_HOOK_RE.test(text);
  const events = [];
  const inert = [];
  const spec = adapterFor(harnessId)?.hooks;
  if (spec?.fileShape === 'named-hooks') {
    const doc = r.json && typeof r.json === 'object' && !Array.isArray(r.json) ? r.json : {};
    for (const [name, hook] of Object.entries(doc)) {
      if (!hook || typeof hook !== 'object' || Array.isArray(hook)) continue;
      const mine = OUR_HOOK_RE.test(JSON.stringify(hook));
      for (const k of Object.keys(hook)) if (k !== 'enabled' && !events.includes(k) && mine) events.push(k);
      if (hook.enabled === false && mine) {
        inert.push(`"${name}" — this named hook is switched off (\`"enabled": false\`), so its Curator handlers never run`);
      }
    }
    return { present: true, ours, events, inert };
  }
  const hooks = r.json?.hooks && typeof r.json.hooks === 'object' ? r.json.hooks : r.json;
  if (hooks && typeof hooks === 'object') for (const k of Object.keys(hooks)) events.push(k);
  if (harnessId === 'cline' && events.some((e) => /precompact/i.test(e))) {
    inert.push('PreCompact — Cline accepts this hook and maps it to `undefined`, so it NEVER fires');
  }
  if (harnessId === 'codex' && events.some((e) => /sessionend/i.test(e))) {
    inert.push('SessionEnd — Codex allows 1 s by default and 3 s at most, which cannot complete an MCP round trip');
  }
  return { present: true, ours, events, inert };
}

// ─────────────────────────────────────────────────────────────────────────
// Skills
// ─────────────────────────────────────────────────────────────────────────

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * The shipped skills, file by file: `{skill: {file: sha256}}`, or null when
 * this install carries no `skills/` folder (a DMG before v3.77.0).
 */
export function repoSkillHashes(skillsDir) {
  if (!skillsDir) return null;
  const out = {};
  for (const name of SKILL_NAMES) {
    const dir = path.join(skillsDir, name);
    let files;
    try { files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort(); } catch { return null; }
    out[name] = Object.fromEntries(files.map((f) => [f, sha256(readFileSync(path.join(dir, f)))]));
  }
  return out;
}

/** Every file of an installed skill folder: `{rel: sha256}` (OS files skipped, links never followed, capped). */
function readSkillFolder(dir) {
  const out = {};
  let n = 0;
  const walk = (abs, rel, depth) => {
    let names;
    try { names = readdirSync(abs).sort(); } catch { return; }
    for (const name of names) {
      if (OS_SKILL_FILES.includes(name)) continue;
      if (++n > 500) return;
      const a = path.join(abs, name);
      let st;
      try { st = lstatSync(a); } catch { continue; }
      if (st.isSymbolicLink()) { out[rel + name] = 'link'; continue; }
      if (st.isDirectory()) { if (depth < 4) walk(a, `${rel}${name}/`, depth + 1); continue; }
      if (!st.isFile() || st.size > 4 * 1024 * 1024) { out[rel + name] = 'unread'; continue; }
      try { out[rel + name] = sha256(readFileSync(a)); } catch { out[rel + name] = 'unread'; }
    }
  };
  walk(dir, '', 0);
  return out;
}
const OS_SKILL_FILES = Object.freeze(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

/**
 * v4.18.0 (P15), corrected v4.19.0 — THE CLAUDE APP'S OWN SKILLS, from its
 * local copy. TWO places on macOS, judged by the NEWEST real copy per skill.
 *
 * MEASURED on the owner's MacBook (2026-12-15, SKILL.md hashes against every
 * release tag): the OLD place, ~/.claude/skills/synced/<account>/<skill>/SKILL.md,
 * STOPPED CHANGING in October 2026 (its my-curator is v3.82.1, its
 * curator-continuity v4.14.2). The account's uploaded skills are now delivered
 * as PLUGINS, and the live copy is
 *   ~/Library/Application Support/Claude/local-agent-mode-sessions/<id>/<id>/rpm/<plugin_id>/skills/<skill>/SKILL.md
 * beside rpm/manifest.json ({lastUpdated, plugins: [{id, name, updatedAt,
 * marketplaceKind: "account_uploads", ...}]}; one plugin per skill, its name
 * the skill's name). Both skills there matched v4.17.1, uploaded 14 December.
 * (Until 2026-12-15 this comment called the synced folder the live copy,
 * "measured on the owner's Macs" on 2026-12-14; that was true only of the
 * time before October, and is not true of the Claude app today.)
 *
 * THE RULE. Every real copy is a candidate with a TIME: a plugin copy's is the
 * manifest's `updatedAt` (its file's time when that is missing, unparsable or
 * more than a day in the future); a synced copy's is its file's time. Per
 * skill the candidate with the LATEST time wins, whatever it says — an old
 * leftover never outvotes a newer copy, and one that is older in time is never
 * reported as current for being "better looking". Equal times: the copy that
 * says the most is out of date wins (the cautious reading). Several accounts or
 * organisations are just more candidates. Only a plugin the manifest LISTS,
 * with marketplaceKind "account_uploads" and the skill's own name, counts; a
 * listed plugin whose folder or SKILL.md is missing is skipped (the manifest
 * alone proves nothing about its text). A manifest over 1 MB, not JSON or
 * with no `plugins` list yields no plugin candidates; links are never followed
 * at any step; every SKILL.md is capped at 4 MB.
 *
 * READ-ONLY and BOUNDED: it never writes, creates or deletes anything. The
 * sessions folder holds the person's private Claude work, so this reads ONLY
 * rpm/manifest.json and the SKILL.md of our two skills, and lists nothing but
 * the id folders (UUID-shaped names, at most 20 per level) to find rpm/. The
 * ids in those names (account, organisation) and the plugin ids never leave
 * this function: no path, no name in the result.
 *
 * WINDOWS, MEASURED 2026-12-15 on the owner's computer (Claude app 19.9903.1.0,
 * an MSIX package with a Developer signature; no classic installer):
 *   %APPDATA%\\Claude\\rpm\\<id>\\<id>\\manifest.json
 *   %APPDATA%\\Claude\\rpm\\<id>\\<id>\\<plugin_id>\\skills\\<skill>\\SKILL.md
 * The same files, one level less (no sessions folder, so nothing private lies
 * beside them), read under the same rules. There is no synced folder there. A
 * Windows computer without that rpm folder (the Store's or the classic
 * installer's app) and Linux are UNVERIFIED: `{unverified: true}`, and the row
 * says "Not checked here".
 *
 * → null (neither place holds a copy of a Curator skill: "Not checked here"),
 *   or `{skills: [{skill, status: 'current'|'older'|'changed', from?, to?}], missing: [names], here?: 'vX.Y.Z'}`
 *   (`here`: the version of the skills THIS app ships, when it is a release).
 */
const ACCOUNT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLUGIN_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const SKILL_MD_MAX = 4 * 1024 * 1024;
const MANIFEST_MAX = 1024 * 1024;
const MAX_ID_FOLDERS = 20;
const MAX_PLUGINS = 200;
const dirIsPlain = (p) => { try { const st = lstatSync(p); return st.isDirectory() && !st.isSymbolicLink(); } catch { return false; } };
/** A regular file (never a link) within `max` bytes → {buf, mtimeMs}, else null. */
function readPlainFile(p, max) {
  try {
    const st = lstatSync(p);
    if (!st.isFile() || st.size > max) return null;
    return { buf: readFileSync(p), mtimeMs: st.mtimeMs };
  } catch { return null; }
}
/** %APPDATA% of this home. One that is set and lies outside it is another person's or a runner's: never read. */
function roamingOf(home, env) {
  const own = path.join(home, 'AppData', 'Roaming');
  const v = env && typeof env.APPDATA === 'string' ? env.APPDATA : '';
  const low = (p) => path.resolve(p).toLowerCase() + path.sep;
  return v && path.isAbsolute(v) && low(v).startsWith(low(home)) ? path.resolve(v) : own;
}
export function claudeAccountSkillsCopy({ home, platform = setupPlatform(), repoSkills = null, known = knownSkillVersions(), now = Date.now(), env = process.env } = {}) {
  if (platform !== 'darwin' && platform !== 'win32') return { unverified: true };
  if (!home || !repoSkills) return null;
  const cands = new Map(SKILL_NAMES.map((n) => [n, []]));
  const judge = (name, buf) => {
    const c = classifySkillMdText(buf, repoSkills[name] || null, (known && known[name]) || []);
    return { status: c.status, ...(c.from ? { from: c.from, to: c.to } : {}) };
  };
  // 1 · THE PLUGINS (the live place): sessions/<id>/<id>/rpm/manifest.json; on Windows rpm/<id>/<id>/manifest.json
  const win = platform === 'win32';
  const sessions = win ? path.join(roamingOf(home, env), 'Claude', 'rpm') : path.join(home, 'Library', 'Application Support', 'Claude', 'local-agent-mode-sessions');
  if (win && (!dirIsPlain(path.dirname(sessions)) || !dirIsPlain(sessions))) return { unverified: true };
  const idFolders = (dir) => { try { return readdirSync(dir).filter((n) => ACCOUNT_ID_RE.test(n)).sort().slice(0, MAX_ID_FOLDERS); } catch { return []; } };
  if (dirIsPlain(sessions)) {
    for (const a of idFolders(sessions)) {
      if (!dirIsPlain(path.join(sessions, a))) continue;
      for (const b of idFolders(path.join(sessions, a))) {
        const rpm = win ? path.join(sessions, a, b) : path.join(sessions, a, b, 'rpm');
        if (!dirIsPlain(path.join(sessions, a, b)) || !dirIsPlain(rpm)) continue;
        const mf = readPlainFile(path.join(rpm, 'manifest.json'), MANIFEST_MAX);
        let plugins = null;
        try { plugins = JSON.parse(mf.buf.toString('utf8')).plugins; } catch { plugins = null; }
        if (!Array.isArray(plugins)) continue;
        for (const pl of plugins.slice(0, MAX_PLUGINS)) {
          if (!pl || typeof pl !== 'object' || pl.marketplaceKind !== 'account_uploads') continue;
          if (!SKILL_NAMES.includes(pl.name) || typeof pl.id !== 'string' || !PLUGIN_ID_RE.test(pl.id)) continue;
          const pdir = path.join(rpm, pl.id);
          if (!dirIsPlain(pdir) || !dirIsPlain(path.join(pdir, 'skills')) || !dirIsPlain(path.join(pdir, 'skills', pl.name))) continue;
          const f = readPlainFile(path.join(pdir, 'skills', pl.name, 'SKILL.md'), SKILL_MD_MAX);
          if (!f) continue;
          const up = typeof pl.updatedAt === 'string' ? Date.parse(pl.updatedAt) : NaN;
          const t = Number.isFinite(up) && up > 0 && up <= now + 86400000 ? up : f.mtimeMs;
          cands.get(pl.name).push({ ...judge(pl.name, f.buf), t });
        }
      }
    }
  }
  // 2 · THE OLD PLACE: ~/.claude/skills/synced/<account>/<skill>/SKILL.md
  const synced = path.join(home, '.claude', 'skills', 'synced');
  if (!win && dirIsPlain(synced)) {
    let accounts = [];
    try { accounts = readdirSync(synced).filter((n) => !n.startsWith('.')).sort().slice(0, MAX_ID_FOLDERS); } catch { accounts = []; }
    for (const acc of accounts) {
      if (!dirIsPlain(path.join(synced, acc))) continue;
      for (const name of SKILL_NAMES) {
        if (!dirIsPlain(path.join(synced, acc, name))) continue;
        const f = readPlainFile(path.join(synced, acc, name, 'SKILL.md'), SKILL_MD_MAX);
        if (f) cands.get(name).push({ ...judge(name, f.buf), t: f.mtimeMs });
      }
    }
  }
  const rank = { older: 1, changed: 2, current: 3 };
  const best = new Map();
  for (const [name, list] of cands) {
    for (const c of list) {
      const p = best.get(name);
      if (!p || c.t > p.t || (c.t === p.t && rank[c.status] < rank[p.status])) best.set(name, c);
    }
  }
  if (!best.size) return null;
  const here = shippedSkillsVersion(repoSkills, known);
  return {
    skills: SKILL_NAMES.filter((n) => best.has(n)).map((n) => { const { t, ...rec } = best.get(n); return { skill: n, ...rec }; }),
    missing: SKILL_NAMES.filter((n) => !best.has(n)),
    ...(here ? { here } : {}),
  };
}

/** v4.18.0 (P15): the Claude app's skills update — the one-line re-upload hint (the app reads the account, never a folder we write). */
export const CLAUDE_APP_REUPLOAD_HINT = 'To update, upload each skill folder’s zip in the Claude app: Customize › Skills (once per Claude account).';
/** v4.18.0 (P15): the words of the Claude app's own skills row. */
// `older` is SKILLS_UPDATE_WORD's text (declared below; a const is not readable here at load).
export const CLAUDE_APP_SKILLS_WORDS = Object.freeze({ current: 'Up to date', older: 'Update available · still works', changed: 'Changed' });

/**
 * v4.18.0 (P15): the Claude app's skills STATE from its account copy. One
 * older copy makes the update available; a changed copy is never downgraded
 * (counted as working, never replaced). `copy` from claudeAccountSkillsCopy.
 */
export function claudeAppSkillsState(copy) {
  if (!copy || copy.unverified || !Array.isArray(copy.skills) || !copy.skills.length) return null;
  const of = (st) => copy.skills.filter((x) => x.status === st).map((x) => x.skill);
  const older = of('older');
  const changed = of('changed');
  const have = versionWords(copy.skills.filter((x) => x.status === 'older'));
  const base = { source: 'claude-account', canUpdate: false, ...(copy.missing && copy.missing.length ? { missing: copy.missing.slice() } : {}), ...(have ? { have } : {}), ...(copy.here ? { here: copy.here } : {}) };
  if (older.length) return { state: STATES.OPTIONAL, word: CLAUDE_APP_SKILLS_WORDS.older, older, ...(changed.length ? { newer: changed } : {}), hint: CLAUDE_APP_REUPLOAD_HINT, ...base };
  if (changed.length) return { state: STATES.OK, word: CLAUDE_APP_SKILLS_WORDS.changed, newer: changed, ...base };
  return { state: STATES.OK, word: CLAUDE_APP_SKILLS_WORDS.current, ...base };
}

/**
 * Every installed copy under the roots. v4.17.0 (owner rule A9): each copy is
 * CLASSIFIED by the shipped versions (`classifySkillFiles`: current · older ·
 * partial · incomplete · unknown · empty), never by "equal or not" — an older
 * shipped copy still works, and a copy that matches nothing known may be
 * NEWER than this app. `match` stays `true` only for this app's own copy;
 * `differs` / `missing` still compare against it (the evidence lines).
 * `known` is known-skills.json's `{name: versions}` (a seam for tests).
 */
export function inspectSkills(roots, repo, known = knownSkillVersions()) {
  const found = [];
  const candidates = [];
  for (const root of roots) {
    candidates.push(path.join(root, 'skills'));
    let plugins = [];
    try { plugins = readdirSync(path.join(root, 'plugins')).sort(); } catch { plugins = []; }
    for (const p of plugins) candidates.push(path.join(root, 'plugins', p, 'skills'));
  }
  for (const dir of candidates) {
    for (const name of SKILL_NAMES) {
      const at = path.join(dir, name);
      try { if (!statSync(at).isDirectory()) continue; } catch { continue; }
      const rec = { skill: name, dir: at, match: null, status: 'not-compared', differs: [], missing: [] };
      const files = readSkillFolder(at);
      if (repo && repo[name]) {
        for (const [f, h] of Object.entries(repo[name])) {
          const got = files[f] === undefined || files[f] === 'unread' || files[f] === 'link' ? null : files[f];
          if (got === null) rec.missing.push(f);
          else if (got !== h) rec.differs.push(f);
        }
        const c = classifySkillFiles(files, repo[name], (known && known[name]) || []);
        rec.status = c.status;
        if (c.from) { rec.knownFrom = c.from; rec.knownTo = c.to; }
        if (c.status === 'unknown') {
          // v4.17.0: a stamped copy says its own version (newer vs changed).
          try { const st = readSkillStamp(readFileSync(path.join(at, 'SKILL.md'), 'utf8')); if (st) rec.stamp = st; } catch { /* unstamped */ }
        }
        rec.match = c.status === 'current';
      } else if (!files['SKILL.md']) rec.status = Object.keys(files).length ? 'incomplete' : 'empty';
      found.push(rec);
    }
  }
  return found;
}

/**
 * v4.17.0 (A9): ONE skills verdict for a harness from its installed copies.
 * Per skill name the best copy counts (current › unknown › older › partial);
 * a copy that cannot load (no SKILL.md, empty) counts as absent.
 *   → { missing: [names], older: [names], newer: [names], current: [names] }
 */
export function skillsVerdict(installed) {
  const rank = { current: 4, unknown: 3, older: 2, partial: 1, 'not-compared': 0 };
  const out = { missing: [], older: [], newer: [], current: [], notCompared: [] };
  for (const name of SKILL_NAMES) {
    const usable = (installed || []).filter((s) => s && s.skill === name && Object.prototype.hasOwnProperty.call(rank, skillStatusOf(s)));
    if (!usable.length) { out.missing.push(name); continue; }
    const best = usable.reduce((a, b) => (rank[skillStatusOf(b)] > rank[skillStatusOf(a)] ? b : a));
    const st = skillStatusOf(best);
    if (st === 'current') out.current.push(name);
    else if (st === 'unknown') out.newer.push(name);
    else if (st === 'older' || st === 'partial') out.older.push(name);
    else out.notCompared.push(name);
  }
  return out;
}

/**
 * An installed record's status. A record without one (an older caller's
 * shape: `match` only) reads `match: true` as current and `match: false` as
 * UNKNOWN — "differs" alone never proves a copy is older (A9). Pure.
 */
export function skillStatusOf(s) {
  if (s && typeof s.status === 'string') return s.status;
  return s && s.match === true ? 'current' : s && s.match === false ? 'unknown' : 'not-compared';
}

/** One installed copy in words (the Skills evidence line, Pro). v4.17.0 (A9). */
export function skillCopyWords(sk) {
  const diff = `${sk.differs && sk.differs.length ? ` (differs: ${sk.differs.join(', ')})` : ''}${sk.missing && sk.missing.length ? ` (missing: ${sk.missing.join(', ')})` : ''}`;
  switch (sk.status) {
    case 'current': return 'current';
    case 'older': return `an earlier version${sk.knownFrom ? ` (shipped ${sk.knownFrom === sk.knownTo || !sk.knownTo ? sk.knownFrom : `${sk.knownFrom}–${sk.knownTo}`})` : ''} · update available, still works${diff}`;
    case 'partial': return `an earlier or partial copy · update available, still works${diff}`;
    case 'unknown': return `${SKILLS_NEWER_WORD}${diff}`;
    case 'incomplete': return 'cannot be loaded (no SKILL.md)';
    case 'empty': return 'an empty folder';
    default: return 'not compared';
  }
}

/** Can the Setup installer write `harnessId`'s skills folder on this computer? Never throws. */
export function skillsWritable(harnessId, home, platform = setupPlatform(), env = process.env) {
  if (!home || harnessId === 'claude-desktop') return false;
  try { const r = resolveLocation(harnessId, 'skills', { platform, home, env, forWrite: true }); return !!(r && r.ok === true); } catch { return false; }
}

/**
 * v4.17.0 (contract §3.5.2): the skills STATUS one harness's copies add up to,
 * in the contract's shape — the one answer /checklist, /item and the Setup
 * readings give. `installed` = inspectSkills records; `need` = the skill
 * names asked about (default both, as every screen does); `appVersion` = this app's version.
 *   current           every needed skill equals this app's copy        → ready
 *   older             one is an earlier shipped copy (still works)     → ready + quiet "Update available"
 *   newer-or-changed  one matches nothing known (newer, or edited)     → ready, never replaced unasked
 *   missing           a needed skill is absent or cannot load          → needs you ("No skills", "1 of 2 skills")
 * `version`: this app's for current; the newest release that shipped the
 * older copy; a newer copy's stamp when it has one; else null. Pure.
 */
export function skillsStatus(installed, { need = SKILL_NAMES, appVersion = null } = {}) {
  const v = skillsVerdict(installed);
  const names = Array.isArray(need) && need.length ? need : SKILL_NAMES;
  const missing = v.missing.filter((n) => names.includes(n));
  const older = v.older.filter((n) => names.includes(n));
  const newer = v.newer.filter((n) => names.includes(n));
  const strip = (x) => (typeof x === 'string' ? x.replace(/^v/, '') : null);
  if (missing.length) {
    return { status: 'missing', version: null, appVersion, missing, state: 'needs-you',
      words: { simple: skillsAnswer({ installed }).word, pro: `Missing: ${missing.join(', ')}` } };
  }
  if (newer.length) {
    const stamp = (installed || []).map((s) => s && s.stamp).filter(Boolean).sort().pop() || null;
    return { status: 'newer-or-changed', version: stamp, appVersion, state: 'ready',
      words: { simple: `Ready · ${SKILLS_NEWER_WORD}`, pro: `${newer.join(', ')}: match no version this app shipped (${SKILLS_NEWER_WORD}); never replaced without a confirm` } };
  }
  if (older.length) {
    const rec = (installed || []).find((s) => s && older.includes(s.skill) && skillStatusOf(s) === 'older' && s.knownTo);
    const version = rec ? strip(rec.knownTo) : null;
    return { status: 'older', version, appVersion, state: 'ready', chip: 'update',
      words: { simple: SKILLS_UPDATE_WORD, pro: `${older.join(', ')}: an earlier shipped copy${version ? ` (${version}${appVersion ? ` → ${appVersion}` : ''})` : ''} · update available, still works` } };
  }
  return { status: 'current', version: appVersion, appVersion, state: 'ready', words: { simple: 'Ready', pro: `Current${appVersion ? ` (${appVersion})` : ''}` } };
}

/**
 * v4.19.0 (F24) — THE ONE ANSWER to "what Curator skills does this agent have
 * here", for the Agent harnesses page, the project page, Setup, Home and
 * doctor. Every one of them shows `word`; none works it out again. Both skills
 * are always meant: Setup installs both.
 *
 *   `sk`  a machine row's `skills` (collectMachineSetup): the copies found, and
 *         for the Claude app what its local copy of the account says.
 *   → { status, word, have: [names], missing: [names], older: [names] }
 *     current      both here, this app's own                  "Up to date"
 *     older        both here, one from an earlier release     "Update available"
 *     newer        both here, one newer or changed by you     "Works" (the Claude app's account: "Changed")
 *     part         one of the two                             "1 of 2 skills"
 *     missing      none                                       "No skills"
 *     not-checked  this computer cannot tell                  "Not checked here"
 * `part` and `missing` are a need only for an agent in use on a project
 * (`skillsNeedNow`); else they carry the quiet update mark. Pure.
 */
export function skillsAnswer(sk) {
  const s = sk && typeof sk === 'object' ? sk : {};
  const say = (status, x = {}) => ({ status, word: SKILLS_WORDS[status], have: [], missing: [], older: [], ...x });
  const rest = (missing) => SKILL_NAMES.filter((n) => !missing.includes(n));
  if (s.source === 'claude-account') {
    const missing = Array.isArray(s.missing) ? s.missing.filter((n) => SKILL_NAMES.includes(n)) : [];
    const older = Array.isArray(s.older) ? s.older.slice() : [];
    const x = { have: rest(missing), missing, older };
    if (missing.length) return say('part', x);
    if (older.length) return say('older', x);
    return Array.isArray(s.newer) && s.newer.length ? say('newer', { ...x, word: CLAUDE_APP_SKILLS_WORDS.changed }) : say('current', x);
  }
  const installed = (Array.isArray(s.installed) ? s.installed : []).map((x) => (typeof x === 'string' ? { skill: x, status: 'current' } : { ...x, skill: x.skill || x.name }));
  // Nothing found where nobody could look (no known folder), or where the account may hold them: not "none".
  if (!installed.length && s.state === STATES.CANT) return say('not-checked');
  const v = skillsVerdict(installed);
  const x = { have: rest(v.missing), missing: v.missing, older: v.older };
  if (v.missing.length === SKILL_NAMES.length) return say('missing', x);
  if (v.missing.length) return say('part', x);
  if (v.notCompared.length) return say('not-checked', x);
  return v.newer.length && !v.older.length ? say('newer', x) : v.older.length ? say('older', x) : say('current', x);
}
/** Is it amber? Only a skill that is not here, for an agent in use on a project. Pure. */
export const skillsNeedNow = (answer, inUseOnProject) => !!answer && (answer.status === 'part' || answer.status === 'missing') && inUseOnProject === true;

/** The quiet words of an older copy, and of a copy that matches nothing known (A9). */
export const SKILLS_UPDATE_WORD = 'Update available · still works';
export const SKILLS_NEWER_WORD = 'newer than this app, or changed by you';

// ─────────────────────────────────────────────────────────────────────────
// The instruction block, the marker, git
// ─────────────────────────────────────────────────────────────────────────

/** The block's first line, as composed — where a block STARTS in a file. */
const BLOCK_LEAD = "This repository's working state lives in The Curator";
/** "At the top" = the block starts within this many bytes of the file start. */
export const AT_TOP_BYTES = 2048;

const IMPORT_MAX_BYTES = 4 * 1024 * 1024; // same 4 MiB as setup-install/common.js MAX_FILE_BYTES
const IMPORT_MAX_COUNT = 8;

function stripIgnoredMarkdown(text) {
  const s = String(text ?? '').replace(/\r\n/g, '\n');
  const unclosed = new Set();   // run lengths with no closing run further on: looked for once, not once per backtick
  let out = '', i = 0, fence = null;
  while (i < s.length) {
    if (i === 0 || s[i - 1] === '\n') {
      const nl = s.indexOf('\n', i), end = nl === -1 ? s.length : nl + 1;
      const m = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(s.slice(i, nl === -1 ? s.length : nl));
      if (m && !fence && (m[1][0] === '~' || !m[2].includes('`'))) { fence = { ch: m[1][0], len: m[1].length }; out += '\n'; i = end; continue; }
      if (m && fence && m[1][0] === fence.ch && m[1].length >= fence.len && /^[ \t]*$/.test(m[2])) { fence = null; out += '\n'; i = end; continue; }
      if (fence) { out += '\n'; i = end; continue; }
    }
    if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i + 4); out += ' '; i = e === -1 ? s.length : e + 3; continue; }
    if (s[i] === '`') {
      let len = 1; while (s[i + len] === '`') len++;
      let j = i + len, found = -1;
      while (j < s.length && !unclosed.has(len)) {
        if (s[j] === '`') { let k = 1; while (s[j + k] === '`') k++; if (k === len) { found = j + k; break; } j += k; } else j++;
      }
      if (found !== -1) { out += ' '; i = found; continue; }
      unclosed.add(len); out += s.slice(i, i + len); i += len; continue;   // plain characters, the whole run
    }
    out += s[i++];
  }
  return out;
}

/** The files a CLAUDE.md text imports with `@…`, as Claude Code reads them (never inside code or a comment). Pure. */
function importNamesOf(text) {
  const out = [];
  for (const m of stripIgnoredMarkdown(text).matchAll(/(?:^|\s)@([^\s]+)/g)) {
    const raw = m[1].replace(/[.,;:!?)\]]+$/, '');
    if (!raw || raw.startsWith('/') || raw.startsWith('~') || /[\\:'"`\0]/.test(raw)) continue;
    const clean = raw.startsWith('./') ? raw.slice(2) : raw;
    if (clean && clean.endsWith('.md')) out.push(clean);
  }
  return out;
}
const isTopImport = (clean) => clean !== 'CLAUDE.md' && !clean.split('/').some((s) => !s || s === '.' || s === '..');

/** v4.26.1: does this CLAUDE.md text lead to `to` for the check too (the same reading and the same limit as claudeMdImports)? Pure. */
export function importsFile(text, to) {
  return importNamesOf(String(text ?? '')).filter(isTopImport).slice(0, IMPORT_MAX_COUNT).includes(to);
}

/** Files that also count as "a CLAUDE.md" for Claude Code (read, never written). */
export const CLAUDE_ALSO = Object.freeze(['.claude/CLAUDE.md', 'CLAUDE.local.md']);

/**
 * v4.26.1: the section Claude Code already gets from `.claude/CLAUDE.md` or `CLAUDE.local.md` (in it, or in an AGENTS.md
 * it leads to), or null. Such a project needs no CLAUDE.md of its own. Never throws.
 */
export function claudeSectionElsewhere(dir, opts = {}) {
  for (const name of CLAUDE_ALSO) {
    try {
      const file = path.join(dir, ...name.split('/'));
      const own = inspectInstructionFile(file, { ...opts, followImports: false });
      if (!own.present) continue;
      if (own.hasBlock && !own.wrongProject) return { ...own, importedName: name };
      const up = name.includes('/') ? '../AGENTS.md' : 'AGENTS.md';
      if (!importNamesOf(readFileSync(file, 'utf8')).slice(0, IMPORT_MAX_COUNT).includes(up)) continue;
      const led = inspectInstructionFile(path.join(dir, 'AGENTS.md'), { ...opts, followImports: false });
      if (led.hasBlock && !led.wrongProject) return { ...led, importedName: 'AGENTS.md' };
    } catch { /* not readable: it counts as no section */ }
  }
  return null;
}

export function claudeMdImports(dir, text) {
  try {
    if (typeof dir !== 'string' || !dir || typeof text !== 'string' || !text.includes('@')) return [];
    const realDir = realpathSync(dir);
    if (!statSync(realDir).isDirectory()) return [];
    const out = [], seen = new Set();
    for (const clean of importNamesOf(text).filter(isTopImport).slice(0, IMPORT_MAX_COUNT)) {
      const segs = clean.split('/');
      let realFile, st;
      try { realFile = realpathSync(path.join(realDir, ...segs)); st = statSync(realFile); } catch { continue; }
      if (!isInsideDir(realFile, realDir) || seen.has(realFile) || !st.isFile() || st.size > IMPORT_MAX_BYTES) continue;
      seen.add(realFile);
      out.push({ name: clean, file: path.join(dir, ...segs) });
    }
    return out;
  } catch { return []; }
}

export function findImportedInstructions(dir, text, opts = {}) {
  try {
    let pick = null;
    for (const imp of claudeMdImports(dir, text)) {
      const ins = inspectInstructionFile(imp.file, { ...opts, followImports: false });
      if (!ins.hasBlock) continue;
      const cand = { ...ins, file: imp.file, importedName: imp.name, importedBy: 'CLAUDE.md' };
      if (cand.current && !cand.wrongProject) return cand;
      if (!pick || (pick.wrongProject && !cand.wrongProject)) pick = cand;
    }
    return pick;
  } catch { return null; }
}

/**
 * One instruction file against the CURRENT block for this project.
 * `template` is paragraph 1 as shipped (`TEMPLATE` in
 * `src/public/next/shared/agent-instructions.js`), passed in so a suite can
 * drive it and so this module needs no second copy of model-read text.
 */
export function inspectInstructionFile(file, opts = {}) {
  const empty = {
    file, present: false, bytes: 0, mtimeMs: null, hasBlock: false, current: false, namesProject: null, wrongProject: false,
    atTop: false, overCap: false, blockPastCap: false, blockStartsPastCap: false,
    blockStart: null, blockEnd: null, blockStartBytes: null, blockEndBytes: null,
  };
  let text;
  let mtimeMs = null;
  try {
    if (!existsSync(file)) return empty;
    const st = statSync(file);
    if (!st.isFile()) return empty;
    mtimeMs = st.mtimeMs;
    text = readFileSync(file, 'utf8');
  } catch { return empty; }
  const { norm, ...a } = analyseInstructionText(text, opts);
  if (opts.followImports === true && path.basename(file) === 'CLAUDE.md' && !a.hasBlock) {
    const imp = findImportedInstructions(path.dirname(file), text, opts);
    if (imp) return imp;
  }
  const linkTo = instructionLinkTo(file);
  return { ...empty, ...a, file, present: true, mtimeMs, ...(linkTo ? { linkTo } : {}) };
}

/**
 * v4.18.0 (P9): an instruction file that is a LINK to another instruction
 * file in the same folder (lumina: AGENTS.md → CLAUDE.md) is ONE file: the
 * target's name, or null. Read-only (lstat + realpath).
 */
export function instructionLinkTo(file) {
  try {
    if (!lstatSync(file).isSymbolicLink()) return null;
    const real = realpathSync(file);
    const dir = realpathSync(path.dirname(file));
    const name = path.basename(real);
    if (path.dirname(real) !== dir || name === path.basename(file)) return null;
    return ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'].includes(name) ? name : null;
  } catch { return null; }
}

/**
 * Where a thing reaches another computer (v3.79.0). The owner has TWO sync
 * channels and a third kind of thing that syncs nowhere:
 *   personal-sync  handoffs, the brief, Documents — Back up now (the private
 *                  knowledge repository)
 *   project-git    CLAUDE.md, AGENTS.md, .curator-project — the project's own
 *                  git: commit and push here, pull there. Back up now never
 *                  carries them.
 *   this-computer  MCP settings, skills, hooks — set up on each computer.
 */
export const TRAVELS = Object.freeze({
  PERSONAL_SYNC: 'personal-sync',
  PROJECT_GIT: 'project-git',
  THIS_COMPUTER: 'this-computer',
});

/**
 * Whitespace-collapsed copy of `s` with a map back into `s`: `out[i]` came
 * from `s[map[i]]`. Leading and trailing whitespace go and every run becomes
 * one space — the same collapse as the `ws()` comparison below, so a match
 * found in `out` maps back to real offsets.
 */
function collapseWithMap(s) {
  let out = '';
  const map = [];
  let gap = -1;
  for (let i = 0; i < s.length; i++) {
    if (/\s/.test(s[i])) { if (out.length && gap === -1) gap = i; continue; }
    if (gap !== -1) { out += ' '; map.push(gap); gap = -1; }
    out += s[i];
    map.push(i);
  }
  return { out, map };
}

/**
 * v4.16.0 — is `regionText` (the file's block, from its lead sentence to the
 * next heading) EXACTLY an earlier shipped composition for this project?
 * Returns that composition's id, or null.
 *
 * "Exactly" is the same whitespace-insensitive, word-exact rule as the current
 * check, over the whole region: the first k paragraphs of one entry of
 * `KNOWN_BLOCKS` (k >= 1; Copy agent instructions has been a prefix of its own
 * list in every release), with the project's names filled in. One extra word,
 * one changed word, a sentence the owner added: null, and the block stays
 * "older" (a to-fix line) or "edited". A project whose name is in more than one
 * domain matches only the rendering that names the domain: an older block
 * without it is refused by the store, so it is broken, not merely older.
 */
export function matchKnownBlock(regionText, { domain, project, domainNeeded = false } = {}) {
  // v4.17.1: ONE classifier (classifySection below) — this asks it whether the
  // WHOLE region is exactly one earlier composition, nothing more.
  if (!domain || !project) return null;
  const ws = (t) => String(t).replace(/\s+/g, ' ').trim();
  const norm = String(regionText ?? '').replace(/\r\n/g, '\n');
  if (!ws(norm)) return null;
  const k = classifySection(norm, { domain, project, domainNeeded });
  if (k.state !== 'known' || k.domainMissing) return null;
  return ws(norm.slice(k.start, k.end)) === ws(norm) ? k.id : null;
}

// ─────────────────────────────────────────────────────────────────────────
// v4.17.1 (B1/B4) — THE ONE SECTION CLASSIFIER
// ─────────────────────────────────────────────────────────────────────────
//
// The overview, the instructions scan, the file reader and the installer
// (section-write.js planSection) all classify a file's Curator section HERE,
// so "Update available" on one screen can never be "changed by hand" on the
// next (the owner's B4). States:
//
//   none           no Curator section
//   current        the short section (SECTION_TEMPLATE) for this project
//   current-edited the short section with the person's own words added
//   known          an EARLIER composition this app wrote (KNOWN_BLOCKS, the
//                  v4.16.0 four paragraphs included), any whitespace and line
//                  breaks — the installer replaces it with one press
//   known-edited   an earlier composition with words added inside it (every
//                  word of it still there, in order); replaced the same way,
//                  the added words listed in the preview (never silently)
//   custom         working-state instructions the app never wrote (its words
//                  are the person's): never a need, never changed unless the
//                  person chooses to replace a section that has its own heading
//   wrong-project  a section naming another project
//   twice          two sections
//
// Offsets are into the LF-normalised text.

const SECTION_WORDS_RE = /get_project_context|save_working_state|get_working_state|save_foundation|foundations_read|curator-project/;
const LEAD_ANY_RE = /This\s+repository's\s+working\s+state\s+lives\s+in\s+The\s+Curator/g;
const wsCollapse = (t) => String(t).replace(/\s+/g, ' ').trim();

/**
 * v4.18.0 (P11) — the domain note the owner's earlier sections carried when a
 * project's name was in two domains (v4.10.1 era): the domain named at the
 * FIRST call only, with or without this note after it. These words were
 * written by Copy-and-edit across the owner's projects, never by the person
 * as their own instruction, so an older section carrying them is an EARLIER
 * composition (known), not "known with words added": the update replaces it
 * whole and never leaves the note dangling after the short section.
 */
export const DOMAIN_NOTE = ' (the name exists in two domains, so always pass `domain` on every call, saves included)';
const CALL = 'project "{{PROJECT}}"';
const NAMED = 'project "{{PROJECT}}" and domain "{{DOMAIN}}"';

/**
 * Every domain rendering of one earlier composition's raw text: both calls
 * named (renderTemplate's domainNeeded), neither, the first only, and the
 * first (or both) with DOMAIN_NOTE after the first. `missing` is true when a
 * call stays without the domain and nothing says to pass it.
 */
export function domainRenderings(raw, { domain, project }) {
  const fill = (t) => renderTemplate(t, { domain, project });
  const out = [
    { text: renderTemplate(raw, { domain, project, domainNeeded: true }), missing: false },
    { text: fill(raw), missing: true },
  ];
  const at = raw.indexOf(CALL);
  if (at !== -1) {
    const head = raw.slice(0, at);
    const tail = raw.slice(at + CALL.length);
    const tailBoth = tail.split(CALL).join(NAMED);
    if (tail.includes(CALL)) out.push({ text: fill(head + NAMED + tail), missing: false });   // named once is enough (v4.10.1 minor 4)
    out.push({ text: fill(head + NAMED + DOMAIN_NOTE + tail), missing: false });
    if (tail.includes(CALL)) out.push({ text: fill(head + NAMED + DOMAIN_NOTE + tailBoth), missing: false });
  }
  return out;
}

/**
 * Every text the app ever wrote for this project, rendered, newest first:
 * the short section (current), then each KNOWN_BLOCKS entry and each of its
 * first-k-paragraph prefixes, each in the one-domain and the named-domain
 * rendering. Body only (no heading).
 */
export function sectionCandidates({ domain, project, domainNeeded = false } = {}) {
  const out = [];
  const seen = new Set();
  const push = (c) => { const k = wsCollapse(c.text); if (!k || seen.has(k)) return; seen.add(k); out.push({ ...c, key: k }); };
  const dn = domainNeeded === true;
  // Current: the rendering that names the domain is always usable; the
  // one-domain rendering only while the name is in one domain.
  push({ id: 'current', current: true, text: renderTemplate(SECTION_TEMPLATE, { domain, project, domainNeeded: true }) });
  push({ id: dn ? 'current-no-domain' : 'current', current: !dn, domainMissing: dn, text: renderTemplate(SECTION_TEMPLATE, { domain, project }) });
  // Whole compositions first, newest first (so a one-paragraph v3.52.0 text is
  // named v3.52.0, not the later entry it is the first paragraph of); then each
  // entry's first-k-paragraph prefixes (an older Copy that pasted fewer).
  const add = (e, k) => {
    const raw = e.paragraphs.slice(0, k).join('\n');
    for (const r of domainRenderings(raw, { domain, project })) {
      push({ id: e.id, current: false, whole: k === e.paragraphs.length, domainMissing: dn && r.missing, antigravity: stopsAntigravity(r.text), text: r.text });
    }
  };
  for (let i = KNOWN_BLOCKS.length - 1; i >= 0; i--) add(KNOWN_BLOCKS[i], KNOWN_BLOCKS[i].paragraphs.length);
  for (let i = KNOWN_BLOCKS.length - 1; i >= 0; i--) for (let k = KNOWN_BLOCKS[i].paragraphs.length - 1; k >= 1; k--) add(KNOWN_BLOCKS[i], k);
  return out;
}

/** Lines of `norm` with their start offsets. */
function linesOf(norm) {
  const lines = [];
  let i = 0;
  for (const l of norm.split('\n')) { lines.push({ at: i, text: l }); i += l.length + 1; }
  return lines;
}

/**
 * The heading line above `at` (nearest non-blank line), when it is a Markdown
 * heading: {at, level, text} or null.
 */
function headingAbove(norm, at) {
  const lines = linesOf(norm);
  let k = lines.length - 1;
  while (k >= 0 && lines[k].at > at) k--;
  // The line holding `at` is the section's first line; look above it.
  for (let j = k - (lines[k] && lines[k].at === at ? 1 : 0); j >= 0; j--) {
    const t = lines[j].text;
    if (!t.trim()) continue;
    const m = /^(#{1,6})[ \t]+(.*)$/.exec(t);
    return m ? { at: lines[j].at, level: m[1].length, text: m[2].trim() } : null;
  }
  return null;
}

/** The nearest heading at or above `at` (any distance): {at, level, text} or null. */
function sectionHeadingOf(norm, at) {
  let best = null;
  let fence = false;
  for (const l of linesOf(norm)) {
    if (l.at > at) break;
    if (/^\s*(```|~~~)/.test(l.text)) { fence = !fence; continue; }
    if (fence) continue;
    const m = /^(#{1,6})[ \t]+(.*)$/.exec(l.text);
    if (m) best = { at: l.at, level: m[1].length, text: m[2].trim() };
  }
  return best;
}

/** Where the section that starts with a heading of `level` at `from` ends: the next heading of that level or higher, outside a fence. */
function sectionEnd(norm, from, level) {
  let fence = false;
  let first = true;
  for (const l of linesOf(norm)) {
    if (l.at < from) continue;
    if (first) { first = false; continue; }
    if (/^\s*(```|~~~)/.test(l.text)) { fence = !fence; continue; }
    if (fence) continue;
    const m = /^(#{1,6})[ \t]/.exec(l.text);
    if (m && m[1].length <= level) return l.at;
  }
  return norm.length;
}

const trimEnd = (norm, end, start) => { let e = end; while (e > start && /\s/.test(norm[e - 1])) e--; return e; };

/**
 * Classify the Curator section of an instruction file's text. Pure.
 * → {state, id, start, end, heading, additions, antigravity, domainMissing,
 *    namesProject, replaceable, diff}
 *   start/end   the section's range in the LF text (heading included when the
 *               `## Working state` heading sits right above it); null for none
 *   heading     true when the range starts with that heading
 *   replaceable (custom) the range of a section under its own heading that
 *               names working state or The Curator — the only custom text the
 *               person may choose to replace
 */
// R2 (never overload the computer): the same file is classified for every
// harness that reads it and on every overview poll, and a custom section costs
// ~30–80 ms of word alignment. Answers are kept by the text's hash and the
// project (a pure function: same input, same answer), at most CLASSIFY_KEEP.
const CLASSIFY_KEEP = 128;
const classified = new Map();
export function classifySection(text, opts = {}) {
  const norm0 = String(text ?? '').replace(/\r\n/g, '\n');
  const key = createHash('sha256').update(norm0).digest('hex') + '\u0000' + String(opts.domain || '') + '\u0000' + String(opts.project || '') + '\u0000' + (opts.domainNeeded === true ? 1 : 0);
  const hit = classified.get(key);
  if (hit) { classified.delete(key); classified.set(key, hit); return { ...hit, additions: hit.additions.slice() }; }
  const out = classifySectionUncached(norm0, opts);
  classified.set(key, out);
  while (classified.size > CLASSIFY_KEEP) classified.delete(classified.keys().next().value);
  return { ...out, additions: out.additions.slice() };
}

function classifySectionUncached(text, { domain, project, domainNeeded = false } = {}) {
  const norm = String(text ?? '').replace(/\r\n/g, '\n');
  const rec = { state: 'none', id: null, start: null, end: null, heading: false, additions: [], antigravity: false, domainMissing: false, namesProject: null, replaceable: false, diff: null };
  const leads = norm.match(LEAD_ANY_RE) || [];
  const anyWords = norm.includes('save_working_state') && (norm.includes('get_project_context') || norm.includes('get_working_state'));
  if (!leads.length && !anyWords) return rec;
  const m = /The Curator \(project `([^`]{1,200})`/.exec(norm);
  rec.namesProject = m ? m[1] : null;
  if (rec.namesProject && domain && project && rec.namesProject !== `${domain}/${project}`) return { ...rec, state: 'wrong-project' };
  if (leads.length > 1) return { ...rec, state: 'twice' };
  if (!domain || !project) return { ...rec, state: 'custom' };

  // The section's own extent: from its heading (or its first line) to the next
  // heading at that level or higher.
  const leadRe = new RegExp(LEAD_ANY_RE.source);
  const lm = leadRe.exec(norm);
  let lead = lm ? lm.index : -1;
  if (lead === -1) {
    const k = [norm.indexOf('The Curator (project `'), norm.indexOf('save_working_state')].filter((x) => x !== -1);
    const at = Math.min(...k);
    const para = norm.lastIndexOf('\n\n', at);
    lead = para === -1 ? 0 : para + 2;
  }
  const own = headingAbove(norm, lead);
  const secHead = sectionHeadingOf(norm, lead);
  const secStart = own ? own.at : lead;
  const secLevel = own ? own.level : (secHead ? secHead.level : 6);
  const secEnd = trimEnd(norm, sectionEnd(norm, own ? own.at : lead, own ? own.level : 6), lead);
  const withHeading = (start) => {
    const h = headingAbove(norm, start);
    return h && /^Working state$/.test(h.text) && h.level === 2 ? { start: h.at, heading: true } : { start, heading: false };
  };
  const wordsOutside = (start, end) => {
    const before = norm.slice(secStart, start).replace(/^#{1,6}[ \t].*$/m, '');
    return SECTION_WORDS_RE.test(before) || SECTION_WORDS_RE.test(norm.slice(end, secEnd));
  };

  // 1. A composition, word for word (any whitespace): the longest one found.
  const cands = sectionCandidates({ domain, project, domainNeeded });
  const c = collapseWithMap(norm);
  let best = null;
  for (const cand of cands) {
    const at = c.out.indexOf(cand.key);
    if (at === -1) continue;
    if (!best || cand.key.length > best.cand.key.length) best = { cand, at };
  }
  if (best) {
    const start0 = c.map[best.at];
    const end = c.map[best.at + best.cand.key.length - 1] + 1;
    if (!wordsOutside(start0, end)) {
      const h = withHeading(start0);
      const cur = best.cand.current === true;
      return {
        ...rec, state: cur ? 'current' : 'known', id: cur ? 'current' : best.cand.id, start: h.start, end, heading: h.heading,
        antigravity: best.cand.antigravity === true, domainMissing: best.cand.domainMissing === true,
      };
    }
  }

  // 2. A composition with words ADDED inside it: every word still there, in order.
  const region = norm.slice(lead, secEnd);
  let pick = null;
  let nearest = null;   // for the person's own text: what differs from the closest text the app wrote
  for (const cand of cands) {
    const cmp = compareBlock(cand.text, region, {});
    if (!cmp.complete) {
      if (!nearest || cmp.diff.missingWords < nearest.diff.missingWords) nearest = cmp;
      continue;
    }
    const end = lead + cmp.endOffset;
    if (wordsOutside(lead, end)) continue;
    const score = cmp.diff.addedWords;
    if (!pick || score < pick.score || (score === pick.score && cand.key.length > pick.cand.key.length)) pick = { cand, cmp, end, score };
  }
  if (pick) {
    const h = withHeading(lead);
    const cur = pick.cand.current === true;
    return {
      ...rec, state: cur ? 'current-edited' : 'known-edited', id: cur ? 'current' : pick.cand.id, start: h.start, end: pick.end, heading: h.heading,
      additions: pick.cmp.diff.added.slice(), diff: pick.cmp.diff, addedRaw: pick.cmp.addedRaw.slice(),
      antigravity: stopsAntigravity(norm.slice(lead, pick.end)),
      // The person may have named the domain in their own words (inside the span).
      domainMissing: pick.cand.domainMissing === true && compareBlock(pick.cand.text, region, { domain, domainNeeded: true }).diff.domainMissing === true,
    };
  }

  // 3. The person's own working-state instructions.
  const named = own && /working state|curator/i.test(own.text);
  return {
    ...rec, state: 'custom', start: named ? own.at : secStart, end: secEnd, heading: !!own,
    replaceable: !!named && secLevel >= 1,
    antigravity: stopsAntigravity(norm.slice(secStart, secEnd)),
    // Only when it is close (most of a text the app wrote): the reader shows what differs.
    ...(nearest && rec.namesProject && nearest.diff.missingWords <= 40 ? { diff: nearest.diff } : {}),
  };
}

/**
 * The block analysis of an instruction file's TEXT (v3.79.0) — shared by the
 * check and by the file reader route, so the two never disagree. Offsets are
 * into the LF-normalised text, returned as `norm`.
 */
export function analyseInstructionText(text, { domain, project, template, cap = null, domainNeeded = false } = {}) {
  // v4.17.1 (B4): ONE classifier (classifySection) decides every state here,
  // and the installer's planSection asks the same function — so the overview
  // and the flow can never disagree. `template` is accepted for the callers
  // that still pass it and is no longer read: the current text is the short
  // section (SECTION_TEMPLATE), whatever a caller hands in.
  void template;
  const raw = String(text ?? '');
  const norm = raw.replace(/\r\n/g, '\n');
  const rec = {
    bytes: Buffer.byteLength(raw), hasBlock: false, current: false, namesProject: null, wrongProject: false,
    edited: false, blockState: null, blockDiff: null, updateReady: false, knownBlock: null,
    section: 'none', additions: [], antigravity: false, domainMissing: false, replaceable: false,
    atTop: false, overCap: false, blockPastCap: false, blockStartsPastCap: false,
    blockStart: null, blockEnd: null, blockStartBytes: null, blockEndBytes: null, norm,
  };
  if (cap && rec.bytes > cap) rec.overCap = true;
  const k = classifySection(norm, { domain, project, domainNeeded: domainNeeded === true });
  rec.section = k.state;
  rec.namesProject = k.namesProject;
  if (k.state === 'none') return rec;
  rec.hasBlock = true;
  rec.wrongProject = k.state === 'wrong-project';
  rec.current = k.state === 'current' || k.state === 'current-edited';
  rec.edited = k.state === 'current-edited';
  rec.additions = k.additions || [];
  rec.antigravity = k.antigravity === true;
  rec.domainMissing = k.domainMissing === true;
  rec.replaceable = k.replaceable === true;
  if (k.diff) rec.blockDiff = k.diff;
  rec.blockState = {
    current: 'current', 'current-edited': 'edited', known: 'update-ready', 'known-edited': 'update-ready',
    custom: 'custom', 'wrong-project': 'wrong-project', twice: 'twice',
  }[k.state] || 'older';
  if (k.state === 'known' || k.state === 'known-edited') { rec.updateReady = true; rec.knownBlock = k.id; }
  if (Number.isInteger(k.start) && Number.isInteger(k.end)) {
    const start = k.start;
    const end = k.end;
    rec.blockStart = start;
    rec.blockEnd = end;
    // Byte offsets are ON DISK (a CRLF file's `\r`s counted), since a tool's
    // cap is bytes of the file it reads.
    const rawAt = (n) => {
      if (raw === norm) return n;
      let c = 0;
      let i = 0;
      for (; i < raw.length && c < n; i++) if (!(raw[i] === '\r' && raw[i + 1] === '\n')) c++;
      return i;
    };
    rec.blockStartBytes = Buffer.byteLength(raw.slice(0, rawAt(start)));
    rec.blockEndBytes = Buffer.byteLength(raw.slice(0, rawAt(end)));
    rec.atTop = rec.blockStartBytes <= AT_TOP_BYTES;
    if (cap) {
      // v3.79.0 — the block is past the cap when its END is.
      rec.blockPastCap = rec.blockEndBytes > cap;
      rec.blockStartsPastCap = rec.blockStartBytes >= cap;
    }
  }
  return rec;
}

/**
 * v4.19.0 (F19): can this EARLIER section really stop an agent? ONE answer for
 * the project page's need, the sidebar, Setup's file row and Home. Pure.
 *   'domain'       the name is in two domains and the section names none: every call is refused
 *   'antigravity'  a sentence Antigravity's service refuses, in a file it puts in its prompt
 *   null           it still works: an optional update, never amber
 * `a` = analyseInstructionText's answer (inspectInstructionFile).
 */
export function oldSectionStops(a, name) {
  if (!a || a.updateReady !== true || a.current === true) return null;
  if (a.domainMissing === true) return 'domain';
  return a.antigravity === true && name !== 'CLAUDE.md' ? 'antigravity' : null;
}

/** At most this many words of a block are compared (the region runs to the next heading). */
const COMPARE_MAX_WORDS = 3000;
/**
 * Fix round M2: every addition is listed, bounded only by ADDED_MAX_CHARS of
 * added text in all, and the diff says what that left out (`omittedRuns`,
 * `omittedWords`). A run that says "not", "never", "don't", "skip"… is
 * listed whatever the budget (`negation: true`). Missing and changed runs
 * are capped at OTHER_MAX_RUNS each, with their counts.
 */
const ADDED_MAX_CHARS = 8000;
const RUN_MAX_CHARS = 600;
const OTHER_MAX_RUNS = 12;
const CONTEXT_WORDS = 5;
/** Words that can turn an instruction around. */
const NEGATION_RE = /(?:^|[^A-Za-z])(?:not|never|no|none|nothing|nobody|cannot|can['’]t|don['’]t|doesn['’]t|didn['’]t|won['’]t|shouldn['’]t|mustn['’]t|isn['’]t|aren['’]t|avoid|skip|ignore|instead|without|stop|disable|forbid(?:den)?|refuse)(?![A-Za-z])/i;
/** Bidirectional controls that can make a listed addition read backwards (minor 9). */
const BIDI_RE = /[؜‎‏‪-‮⁦-⁩]/g;
const showBidi = (t) => t.replace(BIDI_RE, (c) => `⟨U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}⟩`);

/**
 * A word as compared (fix round minor 2): surrounding markdown emphasis
 * (`*`, `_`) and a trailing `,` `;` `:` are not part of it, so
 * `"harbor-light",` matches `"harbor-light"` and `**SAVE**` matches `SAVE` —
 * and the change is still listed (`changed`). Case, and every other
 * character, stay exact; a word that would normalise to nothing is kept as
 * written. A DELETED word cannot pass this way: it has no word left to match.
 */
function wordKey(w) {
  const k = w.replace(/^[*_]+/, '').replace(/[*_]+$/, '').replace(/[,;:]+$/, '').replace(/[*_]+$/, '');
  return k || w;
}

/** Words of `s` with their offsets: split on whitespace, the same collapse as the exact check. */
function wordsOf(s) {
  const out = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(s)) && out.length < COMPARE_MAX_WORDS) out.push({ w: m[0], k: wordKey(m[0]), at: m.index, end: m.index + m[0].length });
  return out;
}

const flat = (raw) => showBidi(String(raw).replace(/\s+/g, ' ').trim());
const cut = (raw, max = RUN_MAX_CHARS) => { const t = flat(raw); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
/** A negation run longer than the cap: the window around its first negation, so the word is shown. */
const cutAround = (raw) => {
  const t = flat(raw);
  if (t.length <= RUN_MAX_CHARS) return t;
  const m = NEGATION_RE.exec(t);
  const from = m ? Math.max(0, m.index - 120) : 0;
  return (from ? '…' : '') + t.slice(from, from + RUN_MAX_CHARS - 2) + '…';
};

/**
 * The file's block against the CURRENT paragraph 1, word by word (v4.10.1;
 * fix round M2). Paragraph 1 only: paragraphs 2–4 are not compared.
 *
 * `want` is the current paragraph 1 for this project; `region` is the file's
 * text from the block's lead sentence to the next heading. Words are
 * whitespace-separated, so a re-wrapped or re-indented block compares equal
 * (the exact check's own rule); words compare by `wordKey` (emphasis and a
 * trailing , ; : aside), every other character exact, case included.
 *
 * The alignment is a longest common subsequence, backtracked from the
 * EARLIEST end that reaches its full length (so prose after the paragraph —
 * the next three paragraphs, the owner's own text — is "after the block",
 * never mistaken for an addition) and preferring the LATEST match inside it
 * (so an insertion "and domain "x" (…) and read" is reported as the words the
 * owner typed, not shifted onto a repeated "and").
 *
 *   complete  every word of `want` is in the region, in order — and, when
 *             `domainNeeded`, the matched span names `domain` somewhere in
 *             it (once is enough) — so the block is current with additions;
 *   diff      { added: [{text, after, negation?}], missing: [{text, after}],
 *               changed: [{from, to}], addedRuns, addedWords, missingRuns,
 *               missingWords, changedWords, omittedRuns, omittedWords,
 *               truncated, domainMissing }.
 *
 * Pure.
 */
export function compareBlock(want, region, { domain = '', domainNeeded = false } = {}) {
  const a = wordsOf(String(want ?? ''));
  const b = wordsOf(String(region ?? ''));
  const n = a.length;
  const m = b.length;
  // P[i][j] = LCS of a[0..i) and b[0..j), rows of m+1.
  const W = m + 1;
  const P = new Uint16Array((n + 1) * W);
  for (let i = 1; i <= n; i++) {
    const ai = a[i - 1].k;
    for (let j = 1; j <= m; j++) {
      P[i * W + j] = ai === b[j - 1].k ? P[(i - 1) * W + j - 1] + 1
        : Math.max(P[(i - 1) * W + j], P[i * W + j - 1]);
    }
  }
  const best = P[n * W + m];
  let jEnd = m;
  while (jEnd > 0 && P[n * W + jEnd - 1] === best) jEnd--;
  // Backtrack from (n, jEnd), diagonal first.
  const matchedB = new Array(m).fill(false);
  const matchedA = new Array(n).fill(false);
  const pairB = new Array(m).fill(-1);
  let i = n;
  let j = jEnd;
  while (i > 0 && j > 0) {
    if (a[i - 1].k === b[j - 1].k && P[i * W + j] === P[(i - 1) * W + j - 1] + 1) {
      matchedA[i - 1] = true; matchedB[j - 1] = true; pairB[j - 1] = i - 1; i--; j--;
    } else if (P[i * W + j - 1] >= P[(i - 1) * W + j]) j--;
    else i--;
  }
  const firstB = matchedB.indexOf(true);
  const lastB = matchedB.lastIndexOf(true);
  const runs = (matched, from, to) => {
    const out = [];
    let k = from;
    while (k < to) {
      if (matched[k]) { k++; continue; }
      const s = k;
      while (k < to && !matched[k]) k++;
      out.push([s, k]);
    }
    return out;
  };
  // An addition is a word INSIDE the matched span; after the last is the
  // rest of the file.
  const addedRuns = firstB === -1 ? [] : runs(matchedB, firstB, lastB + 1);
  const missingRuns = runs(matchedA, 0, n);
  /** The few `want` words just before a position — where a run sits. */
  const afterA = (k) => a.slice(Math.max(0, k - CONTEXT_WORDS), k).map((x) => x.w).join(' ');
  /** For an added run at b[s]: the want words matched just before it. */
  const afterB = (s) => {
    let k = s - 1;
    while (k >= 0 && !matchedB[k]) k--;
    return k < 0 ? '' : afterA(pairB[k] + 1);
  };
  const regionText = String(region ?? '');
  const span = firstB === -1 ? '' : regionText.slice(b[firstB].at, b[lastB].end);
  let domainMissing = false;
  if (domainNeeded && domain) {
    const esc = String(domain).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    domainMissing = !new RegExp('\\bdomain\\b[`"\'*]*\\s*[:=]?\\s*[`"\'*]*' + esc + '(?![A-Za-z0-9_-])').test(span);
  }
  // Every added run, in document order; negations always, the rest within
  // the budget.
  const allAdded = addedRuns.map(([s, e]) => {
    const raw = regionText.slice(b[s].at, b[e - 1].end);
    return { raw, words: e - s, after: cut(afterB(s), 200), negation: NEGATION_RE.test(raw) };
  });
  let budget = ADDED_MAX_CHARS;
  const added = [];
  let omittedRuns = 0;
  let omittedWords = 0;
  for (const r of allAdded) {
    if (r.negation) {
      added.push({ text: cutAround(r.raw), after: r.after, negation: true });
      budget -= Math.min(r.raw.length, RUN_MAX_CHARS);
      continue;
    }
    if (budget <= 0) { omittedRuns++; omittedWords += r.words; continue; }
    const text = cut(r.raw, Math.min(RUN_MAX_CHARS, Math.max(budget, 40)));
    budget -= text.length;
    added.push({ text, after: r.after });
  }
  // Words that matched only once emphasis or a trailing , ; : was set aside.
  const changedAll = [];
  for (let k = 0; k < m; k++) if (matchedB[k] && b[k].w !== a[pairB[k]].w) changedAll.push({ from: cut(a[pairB[k]].w, 200), to: cut(b[k].w, 200) });
  const missingWords = missingRuns.reduce((t, [s, e]) => t + (e - s), 0);
  const addedWords = addedRuns.reduce((t, [s, e]) => t + (e - s), 0);
  const missingAll = [
    ...(domainMissing ? [{ text: `domain "${domain}"`, after: '', domain: true }] : []),
    ...missingRuns.map(([s, e]) => ({ text: cut(a.slice(s, e).map((x) => x.w).join(' ')), after: afterA(s) })),
  ];
  const diff = {
    added,
    missing: missingAll.slice(0, OTHER_MAX_RUNS),
    changed: changedAll.slice(0, OTHER_MAX_RUNS),
    addedRuns: addedRuns.length,
    addedWords,
    missingRuns: missingRuns.length,
    missingWords,
    changedWords: changedAll.length,
    omittedRuns,
    omittedWords,
    truncated: omittedRuns > 0 || missingAll.length > OTHER_MAX_RUNS || changedAll.length > OTHER_MAX_RUNS || b.length >= COMPARE_MAX_WORDS,
    domainMissing,
  };
  return {
    complete: n > 0 && missingWords === 0 && !domainMissing,
    endOffset: lastB === -1 ? 0 : b[lastB].end,
    diff,
    // v4.17.1 (review M1): every added run WHOLE, as written (never cut, never
    // budgeted) — what the installer keeps when it replaces an older section.
    addedRaw: allAdded.map((r) => r.raw),
  };
}

/** Run git read-only in `cwd`. Never throws; resolves `{ok, out}`. */
export async function gitRead(cwd, args, { timeoutMs = 3000 } = {}) {
  // The SAME hardened read git-facts.js runs (audit I F-1/F-2, v4.17.0): the
  // app's one git (gitInvocation, audit M4; the Windows app's bundled git by
  // absolute path), never index.lock, no program the folder's config names,
  // an allow-listed environment. A subcommand off its read-only list → not ok.
  try {
    const r = await gitFactsRead(cwd, args, { timeoutMs });
    return r.code === 0 ? { ok: true, out: String(r.stdout) } : { ok: false, out: '', code: r.code === -1 ? 'ENOENT' : r.code };
  } catch { return { ok: false, out: '' }; }
}

/**
 * The `.curator-project` marker at the repository root: present, what it names,
 * and — read-only git, NO fetch — tracked, uncommitted, unpushed.
 */
/**
 * The `.curator-project` marker in `dir`, read without git: `{present, line,
 * namesThis}`. Synchronous and cheap, so a candidate scan can ask it of many
 * folders. Unreadable reads as absent.
 */
export function readMarkerLine(dir, { domain, project } = {}) {
  const rec = { present: false, line: null, namesThis: false };
  try {
    const file = path.join(dir, '.curator-project');
    if (existsSync(file) && statSync(file).isFile()) {
      rec.present = true;
      const text = readFileSync(file, 'utf8').slice(0, 1024);
      rec.line = (text.split('\n').map((s) => s.trim()).find(Boolean) || '').slice(0, 200) || null;
      const names = new Set(domain === project ? [domain, `${domain}/${domain}`] : [project, `${domain}/${project}`]);
      rec.namesThis = !!(rec.line && names.has(rec.line));
    }
  } catch { return { present: false, line: null, namesThis: false }; }
  return rec;
}

/**
 * v4.17.1 (E3): one file's standing from the repository's ONE kept reading
 * (git-facts.js repoFileFacts) — the same record the per-file commands below
 * build. null when that reading could not be made (the commands then run).
 */
async function standingFromFacts(repo, name, present) {
  const f = await repoFileFacts(repo, [name]);
  if (!f || f.ok !== true) return null;
  if (!f.repo) return { repo: false };
  const rec = { repo: true, tracked: null, uncommitted: null, unpushed: null, upstream: null, ownRemote: null };
  if (!present) return rec;
  const x = f.files && f.files[name];
  if (!x) return null;
  rec.tracked = x.tracked === true;
  rec.uncommitted = x.status === null ? null : x.status.length > 0;
  if (f.upstream) { rec.upstream = f.upstream; rec.unpushed = x.unpushed === null ? null : x.unpushed === true; }
  if (rec.unpushed) rec.ownRemote = f.ownRemote === true;   // v4.21.1: setup-commit.js
  return rec;
}

export async function inspectMarker(repo, { domain, project, git = gitRead } = {}) {
  const file = path.join(repo, '.curator-project');
  const rec = { file, ...readMarkerLine(repo, { domain, project }), git: null };
  if (git === gitRead) {
    const g = await standingFromFacts(repo, '.curator-project', rec.present);
    if (g) {
      rec.git = g.repo ? { repo: true, tracked: null, uncommitted: null, unpushed: null, upstream: null, ownRemote: null, ...g } : { repo: false };
      if (g.repo && rec.present) {
        rec.git.committed = rec.git.tracked === true && rec.git.uncommitted === false;
        rec.git.pushed = rec.git.committed && rec.git.upstream ? rec.git.unpushed === false : null;
      }
      return rec;
    }
  }
  const inside = await git(repo, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.out.trim() !== 'true') { rec.git = { repo: false }; return rec; }
  rec.git = { repo: true, tracked: null, uncommitted: null, unpushed: null, upstream: null, ownRemote: null };
  if (!rec.present) return rec;
  const tracked = await git(repo, ['ls-files', '--error-unmatch', '--', '.curator-project']);
  rec.git.tracked = tracked.ok;
  const st = await git(repo, ['status', '--porcelain', '--', '.curator-project']);
  rec.git.uncommitted = st.ok ? st.out.trim().length > 0 : null;
  const up = await git(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (up.ok && up.out.trim()) {
    rec.git.upstream = up.out.trim().slice(0, 200);
    const ahead = await git(repo, ['rev-list', '@{u}..HEAD', '--', '.curator-project']);
    rec.git.unpushed = ahead.ok ? ahead.out.trim().length > 0 : null;
    if (rec.git.unpushed) rec.git.ownRemote = await upstreamIsOwn(repo);
  }
  // v3.79.0 — the same two words the file reader uses.
  rec.git.committed = rec.git.tracked === true && rec.git.uncommitted === false;
  rec.git.pushed = rec.git.committed && rec.git.upstream ? rec.git.unpushed === false : null;
  return rec;
}

/**
 * One repository file's git standing (v3.79.0), read-only, NO fetch:
 * `{repo, tracked, uncommitted, unpushed, upstream, committed, pushed}`.
 * `committed` = tracked and clean; `pushed` = committed and not ahead of the
 * upstream AS OF THIS MAC'S LAST FETCH — null when there is no upstream, so a
 * view never claims either way. `name` is a repository-relative file name the
 * caller already allow-listed; it is passed after `--`, never as an option.
 */
export async function inspectGitFile(repo, name, { git = gitRead, present = true } = {}) {
  if (git === gitRead) {
    const g = await standingFromFacts(repo, name, present);
    if (g && !g.repo) return { repo: false, committed: null, pushed: null };
    if (g) {
      const rec = { ...g, committed: null, pushed: null };
      if (!present) return rec;
      rec.committed = rec.tracked === true && rec.uncommitted === false;
      rec.pushed = rec.committed && rec.upstream ? rec.unpushed === false : null;
      return rec;
    }
  }
  const inside = await git(repo, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.out.trim() !== 'true') return { repo: false, committed: null, pushed: null };
  const rec = { repo: true, tracked: null, uncommitted: null, unpushed: null, upstream: null, ownRemote: null, committed: null, pushed: null };
  if (!present) return rec;
  rec.tracked = (await git(repo, ['ls-files', '--error-unmatch', '--', name])).ok;
  const st = await git(repo, ['status', '--porcelain', '--', name]);
  rec.uncommitted = st.ok ? st.out.trim().length > 0 : null;
  const up = await git(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (up.ok && up.out.trim()) {
    rec.upstream = up.out.trim().slice(0, 200);
    const ahead = await git(repo, ['rev-list', '@{u}..HEAD', '--', name]);
    rec.unpushed = ahead.ok ? ahead.out.trim().length > 0 : null;
    if (rec.unpushed) rec.ownRemote = await upstreamIsOwn(repo);
  }
  rec.committed = rec.tracked === true && rec.uncommitted === false;
  rec.pushed = rec.committed && rec.upstream ? rec.unpushed === false : null;
  return rec;
}

// ─────────────────────────────────────────────────────────────────────────
// Where is this project checked out here? (v3.78.0)
// ─────────────────────────────────────────────────────────────────────────

export const REPO_CANDIDATE_MAX = 5;
/** How many copies are looked at before the cap above is applied to what is shown. */
const COPIES_SEEN_MAX = 50;
const REPO_WHY_TEXT = Object.freeze({
  'claude-code': 'Claude Code has opened this folder, and its .curator-project names this project.',
  foundations: 'This project’s foundations were read from this folder, and its .curator-project names this project.',
  'hook-log': 'A Curator hook started a session for this project in this folder.',
  'git-remote': 'Its git remote is the GitHub repository this project’s foundations mirror (it has no .curator-project for this project yet).',
  'same-origin': 'Its git remote is the same as this project’s folder’s (it has no .curator-project for this project yet).',
});

/**
 * The real path of a folder's git COMMON directory — the same for a checkout
 * and every linked worktree of it (`.git` is then a file "gitdir: …/.git/
 * worktrees/<name>", whose `commondir` points back). Read from the files, no
 * subprocess. Null when the folder is not a git checkout.
 */
export function gitCommonDir(dir) {
  try {
    const g = path.join(dir, '.git');
    const st = statSync(g);
    let gitdir;
    if (st.isDirectory()) gitdir = g;
    else if (st.isFile()) {
      const m = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(g, 'utf8').slice(0, 4096));
      if (!m) return null;
      gitdir = path.resolve(dir, m[1]);
    } else return null;
    let common = gitdir;
    const cf = path.join(gitdir, 'commondir');
    if (existsSync(cf)) common = path.resolve(gitdir, readFileSync(cf, 'utf8').slice(0, 4096).trim());
    return realFolder(common);
  } catch { return null; }
}

/** `owner/repo` of a folder's `origin`, read from `.git/config` — no subprocess, no fetch. */
export function originRepoOf(dir) {
  try {
    const cfg = path.join(dir, '.git', 'config');
    if (!existsSync(cfg) || !statSync(cfg).isFile()) return null;
    const text = readFileSync(cfg, 'utf8').slice(0, 64 * 1024);
    const sec = /\[remote\s+"origin"\]([^[]*)/.exec(text);
    const url = sec ? /^\s*url\s*=\s*(\S+)\s*$/m.exec(sec[1]) : null;
    const m = url ? /(?:^|[@/])(?:www\.)?github\.com[:/]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/i.exec(url[1]) : null;
    return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
  } catch { return null; }
}

/**
 * Folders on THIS computer that are probably this project's checkout.
 *
 * PRIVACY — the inputs name OTHER folders (~/.claude.json's `projects` keys
 * are every folder Claude Code has opened). A path leaves this function only
 * when it exists here, sits under `home`, and either its `.curator-project`
 * names this project or (`git-remote`) its origin is a GitHub repository this
 * project's foundations mirror. Nothing else about any input is returned.
 *
 * @param {object} o
 *   home, domain, project
 *   sources   — `[{path, why}]` in detection order: claude-code, foundations, hook-log
 *   githubRepos — `owner/repo` strings from the project's foundation sources
 * @returns {Array<{path, display, why, whyText}>} at most REPO_CANDIDATE_MAX
 */
export function findRepoCandidates({ home, domain, project, sources = [], githubRepos = [], exclude = null, max = REPO_CANDIDATE_MAX }) {
  const out = [];
  const seen = new Set();
  const remotes = new Set((githubRepos || []).filter((x) => typeof x === 'string').map((x) => x.toLowerCase()));
  const later = [];
  if (!home) return out;
  const usable = (p) => {
    if (typeof p !== 'string' || !path.isAbsolute(p) || p.length > 1024 || p.includes('\0')) return null;
    const r = path.resolve(p);
    // Under home, on Windows too (a `/` was asked of every path: none was offered there).
    const rel = path.relative(home, r);
    if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
    try { if (!statSync(r).isDirectory()) return null; } catch { return null; }
    return r;
  };
  for (const s of sources) {
    if (out.length >= max) break;
    const given = usable(s && s.path);
    const key = given && folderKey(given);
    if (!given || seen.has(key)) continue;
    seen.add(key);
    const p = storedSpelling(given);   // F60: one folder opened under two spellings is one, offered as the disk names it
    if (typeof exclude === 'function' && exclude(p)) continue;
    const mk = readMarkerLine(p, { domain, project });
    if (mk.namesThis) out.push({ path: p, display: setupDisplay(home, p), why: s.why, whyText: REPO_WHY_TEXT[s.why] || '' });
    else if (!mk.present && remotes.size) later.push(p);
  }
  // A folder with NO marker whose origin is the mirrored repository. One with
  // a marker naming ANOTHER project is never offered: it is that project's.
  for (const p of later) {
    if (out.length >= max) break;
    const o = originRepoOf(p);
    if (o && remotes.has(o)) out.push({ path: p, display: setupDisplay(home, p), why: 'git-remote', whyText: REPO_WHY_TEXT['git-remote'] });
  }
  return out;
}

/**
 * ANOTHER COPY OF THIS PROJECT ON THIS COMPUTER (Agents setup, owner decision
 * 8 — "B3, local git refs only"). With a project folder set, the same search
 * `findRepoCandidates` runs (folders whose `.curator-project` names this
 * project, or whose GitHub origin is this project's), plus THE SET FOLDER'S
 * OWN ORIGIN, minus the set folder itself. For each: how far it is behind
 * its own upstream AS OF ITS LAST FETCH (`rev-list --count HEAD..@{u}`;
 * read-only, NO fetch; null when it has no upstream or git cannot say).
 * The same privacy rule as findRepoCandidates: only a folder that matched
 * leaves, under `home`. Returns `[{path, display, why, whyText, behind, known?}]`;
 * `all` gives every copy with no git and no cap: what a choice of the folder records.
 */
export async function findOtherCopies({ home, domain, project, repoPath, sources = [], githubRepos = [], git = gitRead, knownCopies = [], all = false }) {
  if (!home || typeof repoPath !== 'string' || !repoPath) return [];
  const own = folderKey(repoPath);
  const remotes = [...(githubRepos || [])];
  const origin = originRepoOf(repoPath);
  if (origin) remotes.push(origin);
  // NOT another copy (fix round): the set folder itself (by its real path,
  // so a symlink to it, or the same folder in another spelling, is it: F60), and a linked git worktree of the SAME
  // repository (orchestrator decision on audit minor 1: a worktree under
  // .claude/worktrees/ is the same repository, not a second checkout). The
  // exclusion happens BEFORE the cap of REPO_CANDIDATE_MAX (minor 3).
  const ownCommon = gitCommonDir(repoPath);
  const exclude = (p) => folderKey(p) === own || (ownCommon !== null && gitCommonDir(p) === ownCommon);
  const found = findRepoCandidates({ home, domain, project, sources, githubRepos: remotes, exclude, max: COPIES_SEEN_MAX })
    .map((c) => (c.why === 'git-remote' && origin && originRepoOf(c.path) === origin && !(githubRepos || []).map((x) => String(x).toLowerCase()).includes(origin)
      // Found by the SET FOLDER'S origin, not a foundations mirror (minor 2).
      ? { ...c, why: 'same-origin', whyText: REPO_WHY_TEXT['same-origin'] } : c));
  if (all) return found;
  // F63: a copy that was there when the person chose the folder is a fact (`known`), not a question.
  // The open ones come first and never lose their place to a known one; git is asked about those only.
  const was = new Set((knownCopies || []).map(folderKey));
  const known = found.filter((c) => was.has(folderKey(c.path))).slice(0, REPO_CANDIDATE_MAX).map((c) => ({ ...c, known: true, behind: null }));
  const out = [];
  for (const c of found.filter((x) => !was.has(folderKey(x.path))).slice(0, REPO_CANDIDATE_MAX)) {
    let behind = null;
    const up = await git(c.path, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
    if (up.ok && up.out.trim()) {
      const n = await git(c.path, ['rev-list', '--count', 'HEAD..@{u}']);
      const k = n.ok ? Number.parseInt(n.out.trim(), 10) : NaN;
      behind = Number.isInteger(k) && k >= 0 ? k : null;
    }
    out.push({ ...c, behind });
  }
  return [...out, ...known];
}

// ─────────────────────────────────────────────────────────────────────────
// This machine
// ─────────────────────────────────────────────────────────────────────────

/**
 * Per harness, what this machine's files say — bridge, skills, hooks.
 * `repo` (absolute or '') adds the project-level files. Pure over the
 * filesystem it is pointed at: `home` is a parameter, never `os.homedir()`.
 *
 * @param {{home: string, repo?: string, skillsDir?: string|null,
 *          domainsDir?: string|null, hookSummary?: object}} o
 */
export function collectMachineSetup(o = {}) {
  const home = o.home || '';
  const repo = o.repo || '';
  const repoSkills = o.repoSkills !== undefined ? o.repoSkills : (() => {
    try { return repoSkillHashes(o.skillsDir); } catch { return null; }
  })();
  const hookSummary = o.hookSummary || {};
  const out = [];
  const platform = setupPlatform();
  for (const t of harnessTargets({ home, project: repo, platform })) {
    const a = adapterFor(t.id);
    const files = [];
    for (const m of [...t.mcp, ...t.mcpAlso]) {
      const r0 = inspectMcpFile(m, { projectsKey: m.via === 'own' ? t.projectsKey : null, repo });
      // v4.11.2 (audit A1): a file that parsed ONLY after comments and
      // trailing commas were stripped is not valid JSON to a harness whose
      // adapter does not declare JSONC — the app itself cannot load it, so
      // the entry in it is not a connection. It reads `invalid` (a bad file,
      // said on the row), and `lenientNamed` keeps the fact that it named us.
      // v4.11.2 fix round (audit M5): ONLY for an app known to parse its file
      // as strict JSON (STRICT_JSON_IDS). Where that is unverified, the entry
      // reads its normal state with one neutral line on the row (`lenientNote`).
      const loose = r0.jsonc === true && !(a && a.mcpConfig && a.mcpConfig.jsonc === true);
      const lenient = loose && STRICT_JSON_IDS.has(t.id);
      const r = lenient ? { present: true, status: 'invalid', lenientNamed: r0.named === true } : r0;
      const status = r.status || (r.present ? 'ok' : 'missing');
      const rec = { file: m.file, display: setupDisplay(home, m.file, platform), via: m.via, present: !!r.present, named: r.named === true, status };
      if (m.expanded) rec.expanded = true;
      if (r.jsonc) rec.jsonc = true;
      if (status === 'invalid' || status === 'empty') rec.parseError = true;
      if (r.lenientNamed) rec.lenientNamed = true;
      if (loose && !lenient) rec.lenientUnverified = true;
      if (status === 'unopenable') rec.unopenable = true;
      if (r.opaque) rec.opaque = true;
      if (r.scan) rec.lineScan = true;
      if (r.at) rec.at = r.at;
      if (r.named) {
        if (r.domainsPath && o.domainsDir && !samePath(r.domainsPath, o.domainsDir, platform) && !sameFolder(r.domainsPath, o.domainsDir)) rec.otherFolder = true;
        const missing = missingLaunchFiles(r.command, r.launchArgs);
        if (missing.length) { rec.commandMissing = true; rec.missingFiles = missing; }
        // v4.11.2 fix round (audit M4 c): an entry with no launch command
        // (`{}`, `"command": ""`) cannot start anything — never Ready.
        else if (r.commandAbsent === true) rec.noCommand = true;
        rec.command = r.command || null;
        if (r.serverScript) rec.serverScript = r.serverScript;
      }
      files.push(rec);
    }
    const own = files.filter((f) => f.via === 'own');
    const namedOwn = own.filter((f) => f.named);
    const namedAlso = files.filter((f) => f.via === 'readAlso' && f.named);
    // A file that could not tell us anything (v3.78.0). It flags the tool ONLY
    // when no file of this tool names my-curator: beside a working file it is
    // a note, because the tool demonstrably has its entry. Measured
    // 2026-09-28 — a 0-byte ~/.gemini/antigravity/mcp_config.json beside a
    // working ~/.gemini/config/mcp_config.json turned Antigravity red.
    const bad = files.filter((f) => BAD_FILE_STATES.has(f.status));
    const anyNamed = files.some((f) => f.named);
    // v4.22.0 (C1 F1): ANTIGRAVITY HAS ONE DOCUMENTED FILE (the first) and two that were only observed. Setup writes the
    // documented one, so a working entry there is the connection: another file without our entry is no fault, and one whose
    // entry of ours is dead is a note that says what to do (`strays`), never "Failed" with a Connect that changes nothing.
    const isBroken = (f) => !!(f.otherFolder || f.commandMissing || f.noCommand);
    const inProject = (f) => !!repo && isInsideDir(f.file, repo, platform);
    const main = t.id === 'antigravity' && own[0] && !inProject(own[0]) ? own[0] : null;
    const mainOk = !!main && main.named && !isBroken(main);
    const strays = mainOk ? namedOwn.filter((f) => f !== main && !inProject(f) && isBroken(f)) : [];
    const faulty = namedOwn.filter((f) => isBroken(f) && !strays.includes(f));
    let bridge;
    if (t.noMcpClient) bridge = { state: STATES.NONE, word: 'no MCP client' };
    // v4.11.2 (audit A8): only THIS row's own bad file flags it; another
    // product's broken file (a readAlso) is a note, never this row's fix.
    else if (bad.some((f) => f.via !== 'readAlso') && !anyNamed) {
      const b = bad.find((f) => f.via !== 'readAlso');
      bridge = {
        state: STATES.FIX,
        word: `${b.display} ${BAD_FILE_WORDS[b.status]}`,
        badFile: { file: b.file, display: b.display, status: b.status },
      };
    } else if (faulty.length) {
      bridge = { state: STATES.FIX, word: faulty.some((f) => f.commandMissing) ? 'launch line points at a missing file'
        : faulty.some((f) => f.noCommand) ? NO_COMMAND_WORD : 'reads a different knowledge folder' };
    } else if (namedOwn.length) {
      // Only files that were READ count: an empty or unopenable file is a
      // note below, never "not in 1 of 2 files".
      const presentOwn = own.filter((f) => f.present && !f.opaque && f.status === 'ok' && !(mainOk && !f.named && !inProject(f)));
      const userOwn = own.filter((f) => f.present && f.status === 'ok');
      // A PROJECT-level file (Antigravity's <workspace>/.agents/mcp_config.json,
      // v3.84.1) is that workspace's own and legitimately names other servers:
      // only the USER files are held to "every file has the entry".
      const notIn = mainOk ? [] : userOwn.filter((f) => !f.named && t.id === 'antigravity' && !inProject(f));
      bridge = notIn.length
        ? { state: STATES.FIX, word: `not in ${notIn.length} of ${userOwn.length} files` }
        : { state: STATES.OK, word: 'configured', count: `${namedOwn.length} of ${presentOwn.length || namedOwn.length} file${(presentOwn.length || namedOwn.length) === 1 ? '' : 's'}` };
    } else if (namedAlso.some((f) => f.otherFolder || f.commandMissing)) {
      // v4.11.2 (audit A8): credited AND blamed only from its own file. A
      // broken entry in ANOTHER product's file (the Claude app's) is that
      // product's to fix; this row is simply not set up.
      bridge = { state: STATES.NONE, via: 'readAlso', alsoBroken: true, word: own.some((f) => f.present) ? 'no entry found' : 'no config file found' };
    } else if (namedAlso.length) {
      // The short form on the cell; the dated observation itself rides on
      // the file row (`readAlsoNote`), where Settings prints it in full.
      // v4.11: DOCUMENTED (code.claude.com/docs/en/desktop): the Claude app's
      // Code tab loads the chat's servers; the Terminal and VS Code do not.
      // v4.11.1 (owner, 2026-12-03): the Claude app and the Claude Code CLI
      // are TWO products. The Code tab is the Claude app's (its own entry),
      // so the Claude app's file never makes THIS row connected: it reads
      // "not connected in the terminal" (v4.21.0; was "connected in the Claude app only"), a state that is not set up.
      bridge = { state: STATES.NONE, word: 'not connected in the terminal', via: 'readAlso', appOnly: true, note: 'found only in the Claude app’s settings — the Claude app’s Chat and Code tab use them; the Terminal, VS Code and JetBrains do not', observation: a?.mcpConfig?.readAlsoNote || null };
    } else if (own.some((f) => f.opaque && f.present)) {
      bridge = { state: STATES.CANT, word: 'config present, format not read' };
    } else {
      bridge = { state: STATES.NONE, word: own.some((f) => f.present) ? 'no entry found' : 'no config file found' };
    }
    // The bad files that did NOT flag the tool, as notes for the reader.
    if (bad.length && bridge.state !== STATES.FIX && !t.noMcpClient) {
      bridge.fileNotes = bad.map((b) => ({
        file: b.file, display: b.display, status: b.status,
        text: `${b.display} ${BAD_FILE_WORDS[b.status]} — not used; ${anyNamed ? 'another file names my-curator' : 'nothing depends on it'}.`,
      }));
    }
    if (strays.length) {
      bridge.strays = strays.map((f) => ({ file: f.file, display: f.display,
        text: `${f.display} also has an entry for The Curator, and that one ${f.commandMissing ? 'starts a file that isn’t on this computer' : f.noCommand ? 'has no launch command' : 'reads a different knowledge folder'}. `
          + `Setup doesn’t write that file: replace its “${MCP_SERVER_NAME}” entry with the current one, then restart ${t.label}.` }));
      bridge.fileNotes = [...(bridge.fileNotes || []), ...bridge.strays];
    }

    // Skills
    const roots = skillRootsFor(t.id, { home, project: repo });
    const accountHeld = a?.skillsTree?.accountHeld === true;
    const installed = roots.length ? inspectSkills(roots, repoSkills, o.knownSkills || undefined) : [];
    // v4.18.0 (P15): the Claude app's own skills, from the local copy of your Claude account's (read-only).
    const accountCopy = t.id === 'claude-desktop' ? claudeAccountSkillsCopy({ home, platform, repoSkills, known: o.knownSkills || undefined }) : null;
    let skills;
    // v4.17.0 (owner rule A9): by KNOWN VERSIONS. An older shipped copy still
    // works — an optional update, never a need (STATES.OPTIONAL, no to-fix
    // line); a copy matching nothing known may be NEWER than this app, so it
    // counts as working and nothing offers to replace it; only an absent skill
    // (or one that cannot load) is a need.
    const verdict = skillsVerdict(installed);
    if (installed.length && repoSkills === null) skills = { state: STATES.CANT, word: 'installed · this app carries no copy to compare' };
    else if (installed.length && verdict.missing.length) skills = { state: STATES.FIX, word: `${verdict.missing.join(', ')} missing` };
    else if (installed.length && verdict.older.length) skills = { state: STATES.OPTIONAL, word: SKILLS_UPDATE_WORD, older: verdict.older.slice() };
    else if (installed.length) {
      skills = { state: STATES.OK, word: verdict.newer.length ? `${SKILL_NAMES.length} of ${SKILL_NAMES.length} working · ${SKILLS_NEWER_WORD}` : `${SKILL_NAMES.length} of ${SKILL_NAMES.length} current` };
      if (verdict.newer.length) skills.newer = verdict.newer.slice();
    }
    else if (accountHeld && t.id === 'claude-desktop' && claudeAppSkillsState(accountCopy)) skills = claudeAppSkillsState(accountCopy);
    else if (accountHeld) skills = { state: STATES.CANT, word: t.id === 'claude-desktop' ? CLAUDE_APP_NO_COPY_WORD : 'can’t check here', note: 'held by your Claude account', ...(accountCopy && accountCopy.unverified ? { unverified: true } : {}) };
    else if (!roots.length) skills = { state: STATES.CANT, word: 'can’t check here', note: 'no known skill folder for this agent harness' };
    else skills = { state: STATES.NONE, word: 'not installed' };
    skills.roots = roots;
    // v4.17.0 (A9, the door): the Setup installer can write this harness's
    // skills folder on this computer (a VERIFIED, writable location) — then an
    // update is "Update the skills" (one press: preview, backup, Undo), never a .zip.
    skills.canUpdate = skillsWritable(t.id, home, platform);
    // v4.2 (audit bug 11): a harness whose skills folder sits in the PROJECT
    // (OpenCode's `.agents/`) was reported as "Looked in: ~/.claude" while its
    // step said ".agents/skills/" — the project root is not looked in until the
    // project's folder is set, so the evidence says which folder it skipped.
    skills.notLookedIn = repo ? [] : (a?.skillsTree?.roots || []).filter((r) => r && r.base === 'project').map(displayTemplate);
    skills.installed = installed;
    // v4.19.0: which releases the older copies are and which this app ships, said the same on every surface ("v4.17.1 here · v4.18.0 available", v4.21.0).
    if (skills.state === STATES.OPTIONAL && skills.source !== 'claude-account' && Array.isArray(skills.older)) {
      const have = versionWords(installed.filter((i) => i.status === 'older' && skills.older.includes(i.skill)).map((i) => ({ from: i.knownFrom, to: i.knownTo })));
      const here = shippedSkillsVersion(repoSkills, o.knownSkills || knownSkillVersions());
      if (have) skills.have = have;
      if (have && here) skills.here = here;
    }
    if (accountCopy && !accountCopy.unverified) skills.accountCopy = accountCopy;
    skills.answer = skillsAnswer(skills);

    // Hooks
    const hookFiles = t.hooks.filter((h) => h.kind === 'json').map((h) => {
      const r = inspectHookFile(t.id, h.file);
      const rec = { file: h.file, scope: h.scope, present: !!r.present, ours: r.ours === true };
      if (r.parseError) rec.parseError = true;
      if (r.inert?.length) rec.inert = r.inert;
      const obs = a?.hooks?.scopeObservations?.[h.scope];
      if (obs) rec.observation = obs;
      return rec;
    });
    const wired = hookFiles.filter((h) => h.ours && !(h.inert && h.inert.length));
    // The scope whose injection was SEEN used (Antigravity's project file,
    // 2026-09-26). A tool with such a record and hooks wired only elsewhere is
    // "wired, not seen working" — never "to fix", because nothing proved the
    // other file is ignored.
    const provenScope = a?.hooks?.scopeObservations
      ? Object.keys(a.hooks.scopeObservations).find((s) => /was used/.test(a.hooks.scopeObservations[s])) : null;
    const format = a?.hooks?.state || 'none';
    let hooks;
    if (format === 'none' || format === 'present-useless') hooks = { state: STATES.NONE, word: format === 'none' ? 'no hook mechanism' : 'hooks cannot carry the ask' };
    else if (wired.length && provenScope && !wired.some((h) => h.scope === provenScope)) {
      hooks = { state: STATES.UNMEASURED, word: `wired in the ${wired.map((h) => h.scope).join(' + ')} file only · not seen working`, note: wired.map((h) => h.observation).filter(Boolean).join(' ') || null, suggestScope: provenScope };
    } else if (wired.length) hooks = { state: a?.measured ? STATES.OK : STATES.UNMEASURED, word: a?.measured ? 'wired' : 'wired · unmeasured' };
    else hooks = { state: STATES.NONE, word: 'not wired (optional)' };
    hooks.format = format;
    hooks.files = hookFiles;
    const ev = hookSummary[t.id] || null;
    hooks.evidence = ev ? { start: ev.start || null, stop: ev.stop || null } : null;

    out.push({
      id: t.id, label: t.label, bridge, skills, hooks, files,
      configured: bridge.state === STATES.OK,
      instructionNames: (a?.instructionFile?.names || []).slice(),
      instructionCap: a?.instructionFile?.cap || null,
    });
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────
// One project
// ─────────────────────────────────────────────────────────────────────────

/** The ids a scope NAMED for a tool would carry — the collision set. */
function toolScopeIds() {
  return new Set(['main', ...listHarnesses()]);
}

/** A pair's harness label → `{id, label}` or null. */
function toolOf(label) {
  const n = normaliseHarness(typeof label === 'string' ? label : '');
  return n ? { id: n.id, label: adapterFor(n.id)?.label || n.label } : null;
}

/**
 * v4.18.0 (P5): the harness ids the orchestrator assigned a task to (a task's
 * `by` is an agent, `scope/machine`), on any computer — such a harness is ON
 * the project before its first save. Pure.
 */
export function assignedToolIds(orch) {
  const tasks = (orch && orch.on && orch.spec && orch.spec.parsed && Array.isArray(orch.spec.parsed.tasks)) ? orch.spec.parsed.tasks : [];
  const ids = new Set();
  for (const t of tasks) {
    const by = t && typeof t.by === 'string' ? t.by : '';
    const scope = by.split('/')[0];
    const tool = scope ? toolOf(scope) : null;
    if (tool && adapterFor(tool.id)) ids.add(tool.id);
  }
  return [...ids];
}

/**
 * ONE SAVE'S VERDICT (release 6.1, the relay): which agent harness made it and
 * whether it went under ANOTHER name — the same rule the Saved check applies
 * to a harness's newest save (`scope !== id && toolScopeIds().has(scope)`),
 * here applied to EVERY save, so the Projects relay can draw each save that
 * went under another harness's name (or "main") off the line. Pure.
 *   → { tool: {id, label}|null, wrongScope: boolean }
 * A save with no recognisable harness is never "wrong": nothing names whose
 * own scope it should have used.
 */
export function saveScopeVerdict(harnessLabel, scope) {
  const tool = toolOf(harnessLabel);
  const sc = typeof scope === 'string' ? scope : '';
  return { tool, wrongScope: !!tool && !!sc && sc !== tool.id && toolScopeIds().has(sc) };
}

/**
 * The machine segment of an incoming state path for this project, or null.
 * `<domain>/state/<project>/<scope>/<machine>/…` for a named project;
 * `<domain>/state/<scope>/<machine>/…` for the domain's own.
 */
export function incomingMachine(relPath, domain, project) {
  const segs = String(relPath || '').split('/').filter(Boolean);
  if (segs[0] !== domain || segs[1] !== 'state') return null;
  // v4.26.0 (W4): workers.json* (including .unreadable, .kept-*) is not a handoff save and never creates a waiting-save need.
  const leaf = segs[segs.length - 1];
  if (typeof leaf === 'string' && leaf.startsWith(WORKERS_FILENAME)) return null;
  if (domain !== project) {
    if (segs[2] !== project || segs.length < 6) return null;
    return segs[3] === 'foundations' ? null : segs[4];
  }
  if (segs.length < 5 || segs[2] === 'foundations') return null;
  return segs[3];
}

/**
 * Everything the Context step shows for one project.
 *
 * @param {object} o
 *   domain, project
 *   pairs        — `listWorkingScopes(..., {withSaveTimes:true}).scopes`
 *   machine      — `{ids: string[], installIds?: string[], installs?: [{installId, kind}]}`
 *                  — every machine id and installation id found on THIS computer
 *   machineRows  — `collectMachineSetup({home, repo})` for this project's repo
 *   repo         — `{path, source}` or null
 *   marker       — `inspectMarker()` result or null
 *   template     — paragraph 1 of the agent-instructions block
 *   addedTools   — ids the user added here
 *   customTools  — `[{id, label}]` tools the user named that no adapter knows
 *   sync         — `{configured, lastSyncAt, pending, incoming: string[]|null, incomingHere?: string[], checkedAt}`
 *   thisVersion  — this app's version
 */
export function collectProjectSetup(o) {
  const { domain, project } = o;
  // v4.21.0 (F4, F7): how a name read from the folder stands ('former' | 'gone' | 'other'); the route asks
  // project-names.js nameStanding. Without it every other name is 'other' (as before).
  const standingOf = (said) => { try { return typeof o.nameStanding === 'function' ? o.nameStanding(said) || 'other' : 'other'; } catch { return 'other'; } };
  const pairs = Array.isArray(o.pairs) ? o.pairs : [];
  const hereIds = new Set(o.machine?.ids || []);
  const hereInstalls = new Set(o.machine?.installIds || []);
  for (const id of hereIds) { const i = installIdOf(id); if (i) hereInstalls.add(i); }
  // THIS COMPUTER, by installation id as well as by exact name (v3.78.0):
  // `mac-c04d6b` and `pat-macbook-pro-c04d6b` are one install (D10), and an
  // exact-name comparison called one of them another computer. The id-less
  // guard is tray-summary's: a bare hostname has no install id and matches
  // only exactly.
  const isHere = (name) => {
    if (typeof name !== 'string' || !name) return false;
    if (hereIds.has(name)) return true;
    const i = installIdOf(name);
    return i !== null && hereInstalls.has(i);
  };
  // v4.12.0 (C-1 · C-2): computers by NAME. The computer files
  // (`<domains>/.curator/computers/*.json`, read by the route) group sibling
  // installs into one computer and carry the names people gave them; this
  // computer's own name is its setting. Every sentence below that names
  // another computer uses this resolver (shared/machine-name.js — one rule
  // with /api/computers and the views); the raw machine id stays in `machine`.
  const computerFiles = Array.isArray(o.computerFiles) ? o.computerFiles : [];
  const hereName = typeof o.thisComputerName === 'string' && o.thisComputerName ? o.thisComputerName : null;
  // v4.17.0 (SIMPLIFY #13, one computer, one name): the machines whose saves
  // only WAIT in the backup are resolved too, so a computer known here only by
  // its incoming handoffs is named by the same rule (its recorded name, else
  // "Unnamed computer") — never its raw machine id.
  const incomingMachines = (Array.isArray(o.sync && o.sync.incoming) ? o.sync.incoming : []).map((f) => incomingMachine(f, o.domain, o.project)).filter(Boolean);
  const resolved = resolveComputers({ machines: [...pairs.map((p) => p && p.machine), ...incomingMachines], files: computerFiles, hereInstalls, isHere, hereName });
  const machineRows = Array.isArray(o.machineRows) ? o.machineRows : [];
  const byId = new Map(machineRows.map((r) => [r.id, r]));
  // A folder that is set but NOT on this computer is not read (v3.79.0): its
  // files were reported missing beside "the folder isn't on this Mac".
  const repoPath = o.repo && o.repo.exists !== false ? (o.repo.path || null) : null;
  const repoDisplay = o.repo?.path ? tildeUnder(o.home || '', o.repo.path) : null;
  // Is the folder a git repository? Unknown (no marker read) counts as yes:
  // the git command is then offered, and git itself says if it is not.
  const isGit = o.marker?.git?.repo !== false;
  /** `{committed, pushed}` of one instruction file, from the route's read-only git (or null). */
  const gitOf = (name) => {
    const g = o.instructionGit && typeof o.instructionGit === 'object' ? o.instructionGit[name] : null;
    return g && typeof g === 'object' ? { committed: g.committed ?? null, pushed: g.pushed ?? null } : null;
  };
  /** The one git command that commits and pushes one file, run in the set folder. */
  const commitFixes = (name, message) => (repoPath && isGit
    ? [FIX.command(commitPushCommand(name, message), 'Copy the git command that commits and pushes it', repoPath, o.home || '')]
    : []);
  const blockFixes = (name, message) => [
    // `reveal` on copy-block: the v3.78.0 view builds its Reveal button from it.
    { ...FIX.copyBlock(name), reveal: name },
    FIX.reveal(path.join(repoPath, name), `Reveal ${name}`),
    ...commitFixes(name, message),
  ];
  const toFix = [];
  // v4.16.0: optional updates ("Update available") — shown, never counted as a need.
  const updates = [];
  const custom = new Map((Array.isArray(o.customTools) ? o.customTools : [])
    .filter((c) => c && typeof c.id === 'string' && c.id && !adapterFor(c.id))
    .map((c) => [c.id, c.label || c.id]));

  // ── Evidence: saves by tool ────────────────────────────────────────────
  const saved = new Map();   // tool id → newest pair info
  for (const p of pairs) {
    // v4.13.0 (§6-2) / v4.18.0 (P14): ONE crediting rule (creditedRowOf) for the
    // row, the other-computer column and its header (groupComputers below).
    const t = creditedRowOf(p, o.rowOfPair);
    if (!t) continue;
    const at = p.writtenAt || p.lastWriteAt || null;
    const cur = saved.get(t.id);
    if (!cur || Date.parse(at) > Date.parse(cur.at)) {
      saved.set(t.id, { tool: t, at, scope: p.scope, machine: p.machine, thisMachine: isHere(p.machine), curator: p.curator || null });
    }
  }

  // ── Which tools get a row ──────────────────────────────────────────────
  const ids = new Set([...saved.keys()]);
  for (const id of o.addedTools || []) if (adapterFor(id)) ids.add(id);
  for (const id of custom.keys()) ids.add(id);
  for (const r of machineRows) {
    if (r.configured && r.instructionNames.length) ids.add(r.id);
  }
  // v4.13.0 (N-6, §1.5): the Claude app's agent row — its Code tab — when its
  // own settings file names my-curator or it was used / is open here. Claude
  // Code's row likewise when it was used here (its own setup found is above).
  const usedHere = new Set(Array.isArray(o.usedHere) ? o.usedHere : []);
  if (byId.get('claude-desktop')?.configured || usedHere.has('claude-desktop')) ids.add('claude-desktop');
  if (usedHere.has('claude-code')) ids.add('claude-code');
  // Fix round 1 (cold gate 2): EVERY known agent harness in use here (a call,
  // an open connection) gets its row — Home said Codex was in use on the
  // project while its grid did not list it. (The Claude app's chat is never a
  // harness: usedHere names the app only for its Code tab.)
  for (const id of usedHere) if (adapterFor(id)) ids.add(id);
  // v4.14.2: a harness used or open on THIS computer for ANOTHER project is
  // still found here — it keeps its row on this project, under "Set up later"
  // (the in-use rule decides that, per project), never vanishes (OpenCode
  // disappeared from a project it had not touched when use became per project).
  for (const id of Array.isArray(o.usedElsewhere) ? o.usedElsewhere : []) if (adapterFor(id)) ids.add(id);

  const collision = toolScopeIds();
  const tools = [];
  for (const id of ids) {
    const a = adapterFor(id);
    const m = byId.get(id) || null;
    const s = saved.get(id) || null;
    // v4.13.0: the Claude app's ROW is named by the app you open (its chat
    // keeps "Claude app (chat)" in Your brain).
    const isClaudeApp = id === 'claude-desktop';
    // v4.18.0 (P7): the terminal Claude Code row is named apart from the Claude app's Code tab.
    const label = isClaudeApp || id === 'claude-code' ? harnessRowLabel(id) : (a?.label || s?.tool.label || custom.get(id) || id);
    const row = { id, label, known: !!a };
    if (isClaudeApp) row.place = 'Code tab';
    if (id === 'claude-desktop' || id === 'claude-code') {
      // Why this row is listed (§1.5): its own setup FOUND here, USED here
      // (a call, an open connection or a save from this computer), or — for
      // Claude Code — only saves from another computer / an addition.
      row.shownBecause = m && m.configured ? 'found'
        : (usedHere.has(id) || (Array.isArray(o.usedElsewhere) && o.usedElsewhere.includes(id)) || (s && s.thisMachine)) ? 'used'
          : s ? 'saved' : 'added';
    }
    const evidence = [];
    if (!a) {
      // A tool no adapter knows — named by the user or seen only in a save.
      // Everything said about it is the generic convention, and says so.
      row.custom = true;
      row.userAdded = custom.has(id);
      row.instructionFile = 'AGENTS.md';
    }

    // Saved
    if (s) {
      // The Claude app's Code tab IS Claude Code inside the app: it saves
      // under `claude-code`, which is its own name, never "another name".
      const own = s.scope === id || (isClaudeApp && s.scope === 'claude-code');
      const wrong = !own && collision.has(s.scope);
      row.saved = { state: wrong ? STATES.FIX : STATES.OK, at: s.at, scope: s.scope, machine: s.machine, thisMachine: s.thisMachine, ownScope: own, wrongScope: wrong, curator: s.curator, travels: TRAVELS.PERSONAL_SYNC };
      // The wrong-name to-fix line is decided AFTER the block check below
      // (v3.79.0): what to do about it depends on whether the instructions
      // this tool reads are already current.
      evidence.push({ heading: 'Saved', lines: [
        `Newest save ${s.at || '(time not recorded)'} under “${s.scope}”${own ? ' — its own scope' : wrong ? ' — not its own scope' : ''}.`,
        s.thisMachine ? 'Made from this computer.' : `Made from ${s.machine || 'another computer'}.`,
        ...(s.curator ? [`Saved with The Curator ${s.curator}.`] : []),
      ] });
    } else {
      row.saved = { state: STATES.NONE, at: null };
      evidence.push({ heading: 'Saved', lines: [`${label} has not saved to this project yet. An agent harness is ready only once it has saved from this computer under its own name.`] });
    }

    // Bridge (this machine), with evidence overriding an absent entry
    if (!m) row.bridge = { state: STATES.CANT, word: a ? 'this agent harness has no config file The Curator knows' : 'config location not known — copy the entry by hand' };
    // v4.17.1 (owner A32): a save is itself a usage-log call, so it proves the
    // bridge only while the harness STILL calls here (in-use.js stillCallsHere,
    // 3 days, over `o.callStamps` — the stamps Setup's overview reads). An old
    // save with no recent call proves nothing: the harness lost its connection.
    // v4.21.0 (WP8 W4): never for the terminal Claude Code while only the Claude app has an entry: its save and calls are the Code tab's.
    else if (m.bridge.state === STATES.NONE && s && s.thisMachine && namedCallsAreItsOwn(id, { hasEntry: false, appHasEntry: m.bridge.appOnly === true || byId.get('claude-desktop')?.configured === true }) && stillCallsHere(lastCallMsOf(o.callStamps, id), Number.isFinite(o.now) ? o.now : Date.now())) {
      row.bridge = { state: STATES.OK, word: 'working', note: 'entry not found in the files read — a save from this computer proves it works' };
    } else row.bridge = { ...m.bridge };
    if (a && a.mcpConfig && a.mcpConfig.verified !== true && row.bridge.state !== STATES.OK) {
      row.bridge.note = row.bridge.note || 'config location not measured — copy the entry by hand';
    }
    if (m && m.bridge.state === STATES.FIX) {
      const b = m.bridge.badFile;
      if (b) {
        const base = path.basename(b.file);
        toFix.push(item({
          tool: id, kind: 'bridge-file', status: b.status, file: b.file, fileDisplay: b.display,
          text: `${label}’s MCP settings file (${b.display}) ${BAD_FILE_TEXT[b.status]}, so ${label} can’t reach The Curator on ${thisMachineText()}.`,
          detail: badFileDetail(id, label, b.status),
          simpleText: `${label}’s settings file (${b.display}) ${BAD_FILE_SIMPLE[b.status] || 'can’t be read'}, so ${label} can’t reach The Curator on ${thisMachineText()}.`,
          simpleDetail: badFileSimpleDetail(id, label, b.status),
        }, [FIX.reveal(b.file, `Reveal ${base}`), FIX.recheck(), FIX.settings()]));
      } else {
        toFix.push(bridgeItem(id, label, m));
      }
    }
    {
      const lines = [row.bridge.word + (row.bridge.note ? ` — ${row.bridge.note}` : '')];
      let reveal = null;
      for (const f of m?.files || []) {
        const where = f.via === 'readAlso' ? ' (read for this agent harness; another harness owns it)' : '';
        let what;
        if (f.status === 'missing') what = 'not found';
        else if (BAD_FILE_STATES.has(f.status)) what = BAD_FILE_WORDS[f.status];
        else if (f.opaque) what = 'present — format not read';
        else if (f.named) what = `names my-curator${f.at === 'project' ? ' (for this repository)' : ''}${f.otherFolder ? ' — but reads a different knowledge folder' : ''}${f.commandMissing ? ' — but its launch file is missing' : ''}`;
        else what = 'present, no my-curator entry';
        lines.push(`${f.display || f.file}: ${what}${where}.`);
        if (!reveal && (f.named || BAD_FILE_STATES.has(f.status))) reveal = f.file;
      }
      for (const n of m?.bridge?.fileNotes || []) lines.push(n.text);
      if (m?.bridge?.observation) lines.push(m.bridge.observation);
      if (m?.bridge?.badFile) reveal = m.bridge.badFile.file;
      if (a?.mcpConfig?.note) lines.push(a.mcpConfig.note);
      evidence.push({ heading: 'MCP bridge', lines, ...(reveal ? { reveal } : {}) });
    }

    // Skills
    row.skills = m ? { state: m.skills.state, word: m.skills.word, note: m.skills.note || null,
      // v4.17.0 (A9): which skills are older (an optional update) or newer than this
      // app, and whether the installer can write the folder (the door: Update the skills).
      ...(m.skills.older ? { older: m.skills.older.slice() } : {}), ...(m.skills.newer ? { newer: m.skills.newer.slice() } : {}),
      ...(m.skills.have ? { have: m.skills.have } : {}), ...(m.skills.here ? { here: m.skills.here } : {}),
      canUpdate: m.skills.canUpdate === true, answer: m.skills.answer } : { state: STATES.CANT, word: 'can’t check here' };
    // v4.13.0 (§1.5): the Claude app's skills live in your Claude account. A
    // marker and an ⓘ, never prose, never a fix — v4.18.0 (P15): unless its
    // local copy of the account's skills is here (macOS), judged by CONTENT
    // (claudeAccountSkillsCopy): "Up to date", "Update available · still
    // works" (+ the re-upload hint) or "Changed"; never a need.
    const appSkills = isClaudeApp ? claudeAppSkillsState(m && m.skills && m.skills.accountCopy) : null;
    if (isClaudeApp) row.skills = appSkills || { state: STATES.CANT, word: CLAUDE_APP_NO_COPY_WORD, info: 'claude-app-skills', ...(m && m.skills && m.skills.unverified ? { unverified: true } : {}) };
    // v4.19.0 (F24): the one answer, also for the Claude app and a row nobody could read.
    if (isClaudeApp || !row.skills.answer) row.skills.answer = skillsAnswer(row.skills);
    if (m && m.skills.state === STATES.FIX && !isClaudeApp) {
      const it = skillsItem(id, label, m.skills, o.home || '');
      if (it) toFix.push(it);
    }
    {
      const lines = [row.skills.word + (row.skills.note ? ` — ${row.skills.note}` : '')];
      let reveal = null;
      for (const sk of m?.skills?.installed || []) {
        lines.push(`${sk.skill} at ${tildeUnder(o.home || '', sk.dir)}: ${skillCopyWords(sk)}.`);
        if (!reveal) reveal = sk.dir;
      }
      // v4.18.0 (P15): the account copy, by skill — never its folder (the name holds account ids), never a reveal.
      if (appSkills) {
        const copy = m.skills.accountCopy;
        if (appSkills.have) lines.push(`${appSkills.have} in your account${appSkills.here ? ` · ${appSkills.here} available` : ''}.`);
        for (const sk of copy.skills) lines.push(`${sk.skill} in the Claude app’s local copy of your Claude account’s skills: ${sk.status === 'current' ? 'the same as this app’s' : sk.status === 'older' ? `an earlier release’s${sk.to ? ` (${sk.from === sk.to ? sk.to : `${sk.from}–${sk.to}`})` : ''}, still works` : 'changed, or newer than this app — left as it is'}.`);
        for (const n of copy.missing || []) lines.push(`${n} is not in the Claude app’s local copy of your Claude account’s skills.`);
        if (appSkills.hint) lines.push(appSkills.hint);
      }
      if (!m?.skills?.installed?.length && m?.skills?.roots?.length) lines.push(`Looked in: ${m.skills.roots.map((r) => tildeUnder(o.home || '', r)).join(', ')}.`);
      if (!m?.skills?.installed?.length && m?.skills?.notLookedIn?.length) lines.push(`Not looked in yet: ${m.skills.notLookedIn.join(', ')} in the project’s folder — set the folder so Setup can check it.`);
      if (!a) lines.push('Where this agent harness keeps skills is not known; download the skill .zip files and install them the way the harness documents.');
      evidence.push({ heading: 'Skills', lines, ...(reveal ? { reveal } : {}) });
    }

    // Block
    // v4.13.0: the Claude app's Code tab is Claude Code — it reads CLAUDE.md
    // exactly as Claude Code does ("Knows this project").
    const ia = isClaudeApp ? adapterFor('claude-code') : a;
    const names = ia ? (ia.instructionFile?.names || []) : ['AGENTS.md'];
    const cap = ia?.instructionFile?.cap || null;
    let best = null;       // the instruction file whose block this tool gets
    let blockItem = null;  // its to-fix line, which a wrong-name save joins
    if (!names.length) row.block = { state: STATES.NONE, word: 'reads no instruction file' };
    else if (!repoPath) row.block = { state: STATES.NOT_CHECKED, word: 'not checked', note: 'no repository set on this computer' };
    else {
      const followImports = ia?.id === 'claude-code';
      const files = names.map((n) => {
        const f = inspectInstructionFile(path.join(repoPath, n), {
          domain, project, template: o.template, cap, domainNeeded: o.domainNeeded === true, followImports,
        });
        return { ...f, name: f.importedName || n };
      });
      const withBlock = files.filter((f) => f.hasBlock);
      best = withBlock.find((f) => f.current && !f.wrongProject) || withBlock[0] || null;
      if (!best && followImports) {
        const also = claudeSectionElsewhere(repoPath, { domain, project, template: o.template, domainNeeded: o.domainNeeded === true });
        if (also) best = { ...also, name: also.importedName };
      }
      row.block = {
        travels: TRAVELS.PROJECT_GIT,
        files: files.map((f) => ({
          name: f.name, present: f.present, hasBlock: f.hasBlock, current: f.current, wrongProject: f.wrongProject,
          // v4.10.1: current · edited (current, with your edits) · older ·
          // wrong-project; `diff` the bounded word-level difference.
          ...(f.hasBlock ? { blockState: f.blockState, edited: f.edited === true, ...(f.updateReady ? { updateReady: true, knownBlock: f.knownBlock } : {}), ...(f.blockDiff ? { diff: f.blockDiff } : {}) } : {}),
          ...(f.linkTo ? { linkTo: f.linkTo } : {}),
          namesProject: f.namesProject, atTop: f.atTop, overCap: f.overCap, blockPastCap: f.blockPastCap, bytes: f.bytes,
          mtime: Number.isFinite(f.mtimeMs) ? new Date(f.mtimeMs).toISOString() : null,
          ...(cap ? { cap } : {}),
          git: gitOf(f.name),
          travels: TRAVELS.PROJECT_GIT,
        })),
      };
      const fileWord = names.join(' or ');
      const at = { repoDisplay, tool: id };
      if (!a) {
        // An ASSUMPTION (the common convention), so never a to-fix line.
        Object.assign(row.block, best && best.current && !best.wrongProject
          ? { state: STATES.OK, word: 'current in AGENTS.md', note: 'assumed: most agent harnesses read AGENTS.md' }
          : { state: STATES.UNMEASURED, word: best ? 'AGENTS.md has an older or other block' : 'AGENTS.md has no Curator block', note: 'which file this agent harness reads is not known' });
      } else if (!best) {
        const f = names[0];
        // The file may not be there at all (audit minor 6): say so, as the
        // instructions card does ("not in the folder yet").
        const absent = !(row.block.files || []).some((x) => x && x.name === f && x.present);
        Object.assign(row.block, { state: STATES.FIX, word: 'missing', note: `${fileWord} has no Curator block` });
        blockItem = item({ ...at, kind: 'block-missing', file: f, ...(absent ? { absent: true } : {}),
          text: absent
            ? `${f} is not in ${repoDisplay}, so ${label} doesn’t know this project and may overwrite another agent harness’s handoff.`
            : `${f} in ${repoDisplay} has no Curator instructions, so ${label} doesn’t know this project and may overwrite another agent harness’s handoff.`,
          detail: `${names.includes('CLAUDE.md') ? '' : `${label} reads ${names.join(' and ')}, not CLAUDE.md. `}Paste them at the very top (create the file if it isn’t there), then commit and push.`,
          simpleText: absent
            ? `There is no instruction file ${f} in ${repoDisplay} yet, so ${label} doesn’t know this project and may overwrite another agent’s handoffs.`
            : `The instruction file ${f} in ${repoDisplay} doesn’t mention this project, so ${label} doesn’t know it and may overwrite another agent’s handoffs.`,
          simpleDetail: `${names.includes('CLAUDE.md') ? '' : `${label} reads ${names.join(' and ')}, not CLAUDE.md. `}Paste the agent instructions at the very top (create the file if it isn’t there), then commit and push.`,
        }, blockFixes(f, 'Add The Curator instructions'));
      } else if (best.wrongProject && standingOf(best.namesProject) === 'former') {
        // v4.21.0 (F4): the section names this project's own earlier name: agents opened here still find
        // this project (the old name resolves to it), so it is the quiet update every screen says, never "another project".
        const old = String(best.namesProject).split('/').pop();
        Object.assign(row.block, { state: STATES.OPTIONAL, word: 'Update available', note: best.name, updateReady: true, oldName: old });
        updates.push(item({ ...at, kind: 'block-old-name', file: best.name, oldName: old,
          text: `${best.name} in ${repoDisplay} still names this project by its old name (${old}). Agents opened here still find ${domain}/${project}; an update writes the new name.`,
          simpleText: `The instruction file ${best.name} still says this project’s old name (${old}). Agents still find it. Update it with one press.`,
          detail: 'Update The Curator’s section to the new name (Setup does it with one press), then commit and push.',
        }, blockFixes(best.name, 'Use the project’s new name in The Curator section')));
      } else if (best.wrongProject) {
        // v4.21.0 (F7): a project that is gone from this computer is said as gone; Setup's step can replace it.
        const gone = standingOf(best.namesProject) === 'gone';
        Object.assign(row.block, { state: STATES.FIX, word: `names ${best.namesProject}`, note: best.name, ...(gone ? { gone: true } : {}) });
        if (gone) {
          blockItem = item({ ...at, kind: 'block-wrong', gone: true, file: best.name,
            text: `${best.name} in ${repoDisplay} has the Curator instructions for ${best.namesProject}, a project that is no longer on this computer, so ${label} looks for a project that is gone instead of ${domain}/${project}.`,
            detail: 'Replace them with this project’s instructions (Setup does it with one press), then commit and push.',
            simpleText: `The instruction file ${best.name} in ${repoDisplay} names a project that is gone (${best.namesProject}), so ${label} can’t open ${domain}/${project}. Update it with one press.`,
          }, blockFixes(best.name, 'Use this project’s Curator instructions'));
        } else {
          blockItem = item({ ...at, kind: 'block-wrong', file: best.name,
            text: `${best.name} in ${repoDisplay} has the Curator instructions for ${best.namesProject}, so ${label} opens that project instead of ${domain}/${project}.`,
            detail: 'Replace them with this project’s instructions at the very top, then commit and push.',
            simpleText: `The instruction file ${best.name} in ${repoDisplay} names another project (${best.namesProject}), so ${label} opens that one instead of ${domain}/${project}.`,
          }, blockFixes(best.name, 'Use this project’s Curator instructions'));
        }
      } else if (best.section === 'custom' || best.section === 'twice') {
        // v4.17.1 (B1/R1): working-state instructions the app never wrote are
        // the person's (lumina's own section, a team's AGENTS.md): the agent
        // still knows the project. Never a need — the app could not resolve it
        // without changing the person's words; Setup offers the replacement.
        // A section that still names this project in The Curator's lead sentence
        // is an earlier one the person changed: said as theirs, never as "old".
        Object.assign(row.block, { state: STATES.OK, word: best.section === 'twice' ? 'two working-state sections' : best.namesProject ? 'changed by you' : 'your own instructions', note: best.name, custom: true });
      } else if (oldSectionStops(best, best.name) === 'domain' && !(cap && best.blockPastCap)) {
        // An earlier text without the domain, for a name found in two domains: every call is refused.
        Object.assign(row.block, { state: STATES.FIX, word: 'doesn’t name the domain', note: best.name, updateReady: true, knownBlock: best.knownBlock });
        const domainsWord = Array.isArray(o.nameInDomains) && o.nameInDomains.length > 1 ? o.nameInDomains.join(' and ') : 'more than one domain';
        blockItem = item({ ...at, kind: 'block-outdated', reason: 'domain-missing', file: best.name, knownBlock: best.knownBlock,
          text: `${best.name} in ${repoDisplay} doesn’t name the domain ${domain}, and the project name ${project} is in ${domainsWord}, so ${label}’s Curator calls are refused as ambiguous.`,
          simpleText: `The instruction file ${best.name} in ${repoDisplay} doesn’t say which domain ${project} is in, and that name is in ${domainsWord}, so ${label} can’t open it. Update it with one press.`,
          detail: 'Replace The Curator’s section with the current text (it names the domain), then commit and push.',
        }, blockFixes(best.name, 'Update The Curator instructions'));
      } else if (oldSectionStops(best, best.name) === 'antigravity' && !(cap && best.blockPastCap)) {
        // v4.16.0 rev 2 — an earlier shipped text that holds the sentence Google
        // Antigravity's backend refuses ("if you are Claude Code"). In CLAUDE.md
        // that is only an update; in AGENTS.md / GEMINI.md Antigravity puts the
        // file in its system prompt and every request fails (HTTP 429), so it
        // is a NEED with the one-press update.
        Object.assign(row.block, { state: STATES.FIX, word: 'can stop Antigravity answering', note: best.name, updateReady: true, knownBlock: best.knownBlock });
        blockItem = item({ ...at, kind: 'block-outdated', reason: 'blocks-antigravity', file: best.name, knownBlock: best.knownBlock,
          text: `${best.name} in ${repoDisplay} has an earlier version of The Curator’s instructions, and one sentence in it can stop Google Antigravity from reaching its models (it answers “models unavailable”, HTTP 429).`,
          simpleText: `This older section in ${best.name} can stop Antigravity from reaching its models, so it may not answer at all. Update it with one press.`,
          detail: 'Replace The Curator’s section with the current text at the very top, keep your own lines, then commit and push. The current text says the same thing in words Antigravity accepts.',
        }, blockFixes(best.name, 'Update The Curator instructions'));
      } else if (best.updateReady && !best.current && !(cap && best.blockPastCap)) {
        // v4.16.0 — an exact EARLIER shipped text. Nothing is wrong: the
        // agent harness reads instructions that worked when they shipped.
        // An optional update, never a to-fix line and never a need
        // (`updates`, not `toFix`; `counts.updateReady`, not `counts.toFix`).
        Object.assign(row.block, { state: STATES.OPTIONAL, word: 'Update available', note: best.name, updateReady: true, knownBlock: best.knownBlock });
        updates.push(item({ ...at, kind: 'block-update-ready', file: best.name, knownBlock: best.knownBlock,
          text: `${best.name} in ${repoDisplay} has an earlier version of The Curator’s instructions. An update is ready.`,
          simpleText: `An update to the agent instructions in ${best.name} is ready. Nothing is wrong without it.`,
          detail: 'Replace The Curator’s section with the current text at the very top, keep your own lines, then commit and push.',
        }, blockFixes(best.name, 'Update The Curator instructions')));
      } else if (!best.current) {
        // v4.10.1 — say WHAT is missing. A block that has every word of the
        // current paragraph but not the domain (the project's name is in
        // more than one domain) is its own reason: the calls are refused.
        const dfx = best.blockDiff || null;
        const onlyDomain = !!(dfx && dfx.domainMissing && dfx.missingWords === 0);
        const missing = dfx ? dfx.missing.map((x) => x.text) : [];
        const missingLine = missing.length
          ? ` Missing from it: ${missing.slice(0, 3).map((x) => `“${x}”`).join(', ')}${missing.length > 3 || dfx.truncated ? ' and more' : ''}.`
          : '';
        Object.assign(row.block, { state: STATES.FIX, word: onlyDomain ? 'doesn’t name the domain' : 'outdated', note: best.name });
        const domainsWord = Array.isArray(o.nameInDomains) && o.nameInDomains.length > 1 ? o.nameInDomains.join(' and ') : 'more than one domain';
        blockItem = item({ ...at, kind: 'block-outdated', file: best.name, ...(onlyDomain ? { reason: 'domain-missing' } : {}),
          ...(missing.length ? { missing: missing.slice(0, 6) } : {}),
          text: onlyDomain
            ? `${best.name} in ${repoDisplay} doesn’t name the domain ${domain}, and the project name ${project} is in ${domainsWord}, so ${label}’s Curator calls are refused as ambiguous.`
            : `${best.name} in ${repoDisplay} has older Curator instructions, so ${label} may not re-read on “continue” or save under its own name.`,
          simpleText: onlyDomain
            ? `The instruction file ${best.name} in ${repoDisplay} doesn’t say which domain ${project} is in, and that name is in ${domainsWord}, so ${label} can’t open it.`
            : `The instruction file ${best.name} in ${repoDisplay} has older instructions, so ${label} may not re-read on “continue” or save under its own name.`,
          detail: (onlyDomain
            ? 'Replace them with the current instructions (they name the domain) at the very top, then commit and push.'
            : 'Replace them with the current instructions at the very top, then commit and push.') + (onlyDomain ? '' : missingLine),
        }, blockFixes(best.name, 'Update The Curator instructions'));
      } else if (cap && best.blockPastCap) {
        // v3.79.0 — ONLY when the block does not fit in what the tool reads.
        // v3.78.0 fired on `overCap` (any file longer than the cap, the block
        // at the top or not) and on "not in the first 2 KB".
        const n = cap.toLocaleString('en-US');
        Object.assign(row.block, { state: STATES.FIX, word: `past the ${n}-byte cap`, note: best.name });
        blockItem = item({ ...at, kind: 'block-cap', file: best.name, cap,
          text: `${label} reads only the first ${n} bytes of ${best.name}, and the Curator instructions ${best.blockStartsPastCap ? 'start after that' : 'run past that'}.`,
          simpleText: `${label} reads only the start of the instruction file ${best.name}, and the agent instructions ${best.blockStartsPastCap ? 'come after that' : 'run past that'}.`,
          detail: 'Move them to the top, then commit and push.',
        }, [FIX.reveal(path.join(repoPath, best.name), `Reveal ${best.name}`), ...commitFixes(best.name, 'Move The Curator instructions to the top')]);
      } else {
        const cw = best.edited ? 'current, with your edits' : 'current';
        Object.assign(row.block, { state: STATES.OK, word: best.atTop ? `${cw} · at the top` : cw, note: best.name, ...(best.edited ? { edited: true } : {}) });
      }
      if (blockItem) toFix.push(blockItem);
    }

    // The wrong-name save (v3.79.0), decided now that the block is known.
    if (s && row.saved.wrongScope) {
      const it = wrongSaveItem({ id, label, s, row, best, blockItem, names, repoPath, gitOf, commitFixes,
        machineShort: resolved.nameOf(s.machine) || shortMachineNames(pairs.map((p) => p.machine)).get(s.machine) || null });
      if (it) toFix.push(it);
    }
    {
      const lines = [row.block.word + (row.block.note ? ` — ${row.block.note}` : '')];
      if (names.length) lines.push(`${label} reads ${names.join(' and ')}${a?.instructionFile?.firstMatch ? ' (the first one found wins)' : ''}.`);
      for (const f of row.block.files || []) {
        lines.push(`${f.name}: ${!f.present ? 'not in the repository' : !f.hasBlock ? 'no Curator block' : f.wrongProject ? `block names ${f.namesProject}` : f.current ? `current${f.edited ? ', with your edits' : ''}${f.atTop ? ', at the top' : ''}` : f.blockState === 'custom' ? 'your own working-state instructions' : 'an earlier Curator section'}.`);
        if (f.hasBlock && f.diff) {
          // M2: never a silent cut — a negation is always listed, and what
          // is not listed here is counted ("…and N more"); the file reader
          // lists them all.
          const d = f.diff;
          const shown = [];
          let rest = 0;
          let plainShown = 0;
          for (const x of d.added) {
            if (x.negation) shown.push(x);
            else if (plainShown < 3) { shown.push(x); plainShown++; } else rest++;
          }
          for (const x of shown) lines.push(`${f.name}: added${x.negation ? ' (it says not / never — check it means what you want)' : ''} “${x.text}”${x.after ? ` after “…${x.after}”` : ''}.`);
          rest += d.omittedRuns || 0;
          if (rest) lines.push(`${f.name}: …and ${rest} more addition${rest === 1 ? '' : 's'} — open ${f.name} to see ${rest === 1 ? 'it' : 'them'}.`);
          for (const x of (d.changed || []).slice(0, 3)) lines.push(`${f.name}: changed “${x.from}” to “${x.to}”.`);
          if ((d.changedWords || 0) > 3) lines.push(`${f.name}: …and ${d.changedWords - 3} more changed word${d.changedWords - 3 === 1 ? '' : 's'}.`);
          for (const x of d.missing.slice(0, 3)) lines.push(`${f.name}: missing “${x.text}”${x.after ? ` after “…${x.after}”` : ''}.`);
          const moreMissing = Math.max(0, (d.missingRuns || 0) + (d.domainMissing ? 1 : 0) - 3);
          if (moreMissing) lines.push(`${f.name}: …and ${moreMissing} more missing part${moreMissing === 1 ? '' : 's'}.`);
        }
      }
      const first = (row.block.files || []).find((f) => f.present) || (row.block.files || [])[0];
      evidence.push({ heading: 'Instruction block', lines, ...(repoPath && first ? { reveal: path.join(repoPath, first.name) } : {}) });
    }

    // Hooks (optional — never "to fix" unless wired where it cannot load)
    if (m) {
      row.hooks = {
        state: m.hooks.state, word: m.hooks.word, note: m.hooks.note || null, evidence: m.hooks.evidence,
        suggest: m.hooks.suggestScope ? `my-curator install-hooks ${id} --scope ${m.hooks.suggestScope} --git-exclude` : null,
        files: m.hooks.files.map((f) => ({ file: f.file, scope: f.scope, ours: f.ours, observation: f.observation || null })),
      };
    } else row.hooks = { state: STATES.NONE, word: '—' };
    {
      const lines = [row.hooks.word + (row.hooks.note ? ` — ${row.hooks.note}` : '')];
      let reveal = null;
      for (const f of row.hooks.files || []) {
        lines.push(`${tildeUnder(o.home || '', f.file)} (${f.scope}): ${f.ours ? 'Curator hooks present' : 'no Curator hooks'}${f.observation ? ` — ${f.observation}` : ''}.`);
        if (!reveal && f.ours) reveal = f.file;
      }
      const ev = row.hooks.evidence;
      if (ev?.start) lines.push(`Start hook observed firing ${ev.start.at}.`);
      if (ev?.stop) lines.push(`Stop hook observed firing ${ev.stop.at}${ev.stop.decision === 'ask' ? ' — asked for a save' : ` — did not ask: ${ev.stop.why || 'no reason recorded'}`}.`);
      if (row.hooks.suggest) lines.push(`Suggested: ${row.hooks.suggest}`);
      evidence.push({ heading: 'Hooks', lines, ...(reveal ? { reveal } : {}) });
    }

    // ── What a setup guide and a Remove need (v3.80.0, additive) ─────────
    // The view builds a numbered guide in the tool's reader from these, and
    // offers Remove only where it would actually take the row away.
    row.reads = [...names];
    // v4.11 (D1, D10): where this harness runs — static facts from the adapter
    // table, never a check. Simple draws the verified ones only.
    {
      const sf = a ? harnessSurfaces(a.id) : null;
      row.surfaces = sf ? sf.surfaces.map(surfaceJson) : [];
      if (sf && sf.oneSetup) row.oneSetup = sf.oneSetup;
      if (sf && sf.outOfReach.length) row.outOfReach = sf.outOfReach.slice();
    }
    if (a) row.userAdded = (o.addedTools || []).includes(id);
    // WHY A ROW IS LISTED decides whether it can be removed: a tool that has
    // SAVED this project stays (its saves are this project's record), and a
    // tool whose MCP settings here name my-curator stays (the check found it,
    // nobody added it). Only the owner's own addition is taken back.
    const configured = !!(m && m.configured && m.instructionNames.length);
    row.removable = s ? { ok: false, why: 'saved' }
      : configured ? { ok: false, why: 'configured' }
        : row.userAdded ? { ok: true } : { ok: false, why: 'not-added' };
    {
      // Where the MCP entry goes: the file that already names us, else the
      // first of the tool's own files that exists, else its first own file.
      // `file` (absolute — the route reveals it) only when it exists here.
      const own = (m?.files || []).filter((f) => f.via === 'own');
      const pick = own.find((f) => f.named) || own.find((f) => f.present) || own[0] || null;
      const cfg = a?.mcpConfig || null;
      row.mcpTarget = pick
        ? { display: pick.display || tildeUnder(o.home || '', pick.file), ...(pick.present ? { file: pick.file } : {}),
          format: cfg?.format || null, verified: cfg?.verified === true, exists: !!pick.present }
        : null;
      const tree = a?.skillsTree || null;
      // v4.2.0 fix (e2e A, confusions 3 and 4): where else the harness
      // reads skills — each root's `skills/` folder, as a person types it —
      // so the guide names a full folder, never a bare relative path.
      const rootDirs = (Array.isArray(tree?.roots) ? tree.roots : []).filter((r) => r && (r.base === 'home' || r.base === 'project'))
        .map((r) => ({ base: r.base, display: displayTemplate(r) + '/skills' }));
      row.skillsTarget = tree
        // v4.17.1 (A5): ONE source of truth for "verified" — the location table
        // for THIS computer's OS (harness-locations.js), the same answer the
        // installer acts on; never the adapter's OS-blind flag alone.
        ? { path: typeof tree.path === 'string' && tree.path ? tree.path : null, verified: tree.verified === true && (tree.accountHeld === true || !a || !Object.hasOwn(HARNESS_LOCATIONS, a.id) || skillsWritable(a.id, o.home || '', setupPlatform())), accountHeld: tree.accountHeld === true,
          roots: rootDirs }
        : null;
    }
    // The instruction file's own doors, for a guide step that has no to-fix
    // line to borrow them from (a custom tool's ASSUMED AGENTS.md is never a
    // to-fix): copy, reveal, and the git command that commits and pushes it.
    row.instructionFixes = repoPath && names.length && row.block.state !== STATES.OK
      ? blockFixes(names[0], 'Add The Curator instructions')
      : [];

    // ── One word per tool, and the four parts (v3.78.0) ──────────────────
    row.parts = {
      mcp: { state: row.bridge.state, word: row.bridge.word, travels: TRAVELS.THIS_COMPUTER },
      skills: { state: row.skills.state, word: row.skills.word, travels: TRAVELS.THIS_COMPUTER },
      block: { state: row.block.state, word: row.block.word, travels: TRAVELS.PROJECT_GIT },
      hooks: { state: row.hooks.state, word: row.hooks.word, travels: TRAVELS.THIS_COMPUTER },
    };
    row.status = toolStatus(row);
    row.evidence = evidence;
    // v4.13.0 (N-7, §1.5): a cell carries a MARKER and an ⓘ key, never prose
    // (the sentences stay in `evidence`, the drawer's).
    for (const k of ['saved', 'bridge', 'skills', 'block', 'hooks']) cellMarker(row[k]);
    tools.push(row);
  }
  tools.sort((x, y) => (Date.parse(y.saved?.at) || 0) - (Date.parse(x.saved?.at) || 0) || x.label.localeCompare(y.label));

  // ── Computers, grouped by INSTALLATION (v3.78.0) ──────────────────────
  // Before the repository (v3.79.0): whether ANOTHER computer has saved this
  // project decides what the marker-missing line tells the owner to do.
  const computers = groupComputers(pairs, { domain, project, isHere, sync: o.sync, installs: o.machine?.installs || [], currentIds: hereIds, resolved, rowOfPair: o.rowOfPair, nameOf: o.nameOf });
  // A sibling install of THIS computer (a computer file says so) is not
  // "another computer", even when this check did not find it on disk.
  const otherComputerSaved = computers.physical.some((g) => !g.thisComputer && !g.cloud && g.installs.some((c) => c.newestSaveAt));

  // ── Repository ─────────────────────────────────────────────────────────
  let repo = null;
  if (o.repo) {
    const mk = o.marker ? { ...o.marker, travels: TRAVELS.PROJECT_GIT } : null;
    repo = {
      path: o.repo.path, source: o.repo.source, exists: o.repo.exists !== false, marker: mk,
      travels: TRAVELS.PROJECT_GIT, ...(repoDisplay ? { repoDisplay } : {}),
    };
    const at = { repoDisplay };
    const h = o.home || '';
    if (o.repo.exists === false) {
      toFix.push(item({ ...at, kind: 'repo-missing',
        text: `${repoDisplay} isn’t on ${thisMachineText()}.`,
        simpleText: `This project’s folder isn’t on ${thisMachineText()}. It was set to ${path.basename(String(o.repo.path || '').replace(/[\\/]+$/, '')) || 'a folder'}, which isn’t there.`,
        detail: 'Clone the project’s git repository here, then choose the folder.',
      }, [FIX.changeRepo('Choose the folder')]));
    }
    if (mk && repoPath) {
      const line = `${domain}/${project}`;
      const create = `printf '%s\\n' ${shq(line)} > .curator-project`;
      const createPush = `${create} && ${commitPushCommand('.curator-project', 'Add The Curator project marker')}`;
      const gitRepo = mk.git?.repo !== false;
      // Fix round B (gate #2): a needs-you row's title is never a file path —
      // the Simple twin names the folder by its last name only.
      const base = path.basename(String(repoPath).replace(/[\\/]+$/, '')) || 'this folder';
      const msg = (kind, extra = {}) => FIX.message(markerFixMessage(kind, { line, gitRepo, ...extra }));
      if (!mk.present) {
        let detail;
        let fixes;
        if (!gitRepo) {
          detail = `Create it with the one line ${line}.`;
          fixes = [FIX.command(create, 'Copy the command that creates it', repoPath, h), FIX.copyMarker()];
        } else if (otherComputerSaved) {
          // Another computer has saved this project, so its checkout may well
          // carry the marker. What this Mac cannot see is whether it was ever
          // committed and pushed there — the second button covers that case.
          detail = 'If it exists on another computer, run git pull here. If it isn’t there either, create it, then commit and push.';
          fixes = [
            FIX.command('git pull', 'Copy git pull', repoPath, h),
            FIX.command(createPush, 'Copy the command that creates, commits and pushes it', repoPath, h),
          ];
        } else {
          detail = 'Create it, then commit and push.';
          fixes = [FIX.command(createPush, 'Copy the command that creates, commits and pushes it', repoPath, h), FIX.copyMarker()];
        }
        toFix.push(item({ ...at, kind: 'marker-missing', otherComputerSaved,
          text: `${repoDisplay} has no .curator-project, so agents and hooks can’t tell which project this folder is.`,
          simpleText: `This folder isn’t marked as this project yet. Agents opened in ${base} can’t tell which project it is.`,
          simpleDetail: `Fix in Setup adds the one-line project file with one press, after a preview${gitRepo ? '; then commit and push it' : ''}.`,
          detail,
        }, [...fixes, msg('marker-missing', { pull: !!(gitRepo && otherComputerSaved) })]));
      } else if (!mk.namesThis && mk.line && standingOf(mk.line) === 'former') {
        // v4.21.0 (F4): this project's own earlier name. Agents opened here still find this project
        // (the CLI and the MCP resolve the old name), so it is an optional update, said the same on every screen.
        const old = String(mk.line).split('/').pop();
        updates.push(item({ ...at, kind: 'marker-old-name', oldName: old,
          text: `${repoDisplay}/.curator-project still says this project’s old name (${old}). Agents opened here still find ${domain}/${project}.`,
          simpleText: `This folder’s project file still says the old name (${old}). Agents still find this project. Update it with one press.`,
          detail: `Change it to ${line}${gitRepo ? ', then commit and push' : ''} (Setup does it with one press).`,
        }, [FIX.copyMarker()]));
      } else if (!mk.namesThis && mk.line && standingOf(mk.line) === 'gone') {
        // v4.21.0 (F7): a project that is no longer on this computer: nobody opens it; Setup's step marks the folder as this project.
        const said = mk.line;
        toFix.push(item({ ...at, kind: 'marker-wrong', gone: true,
          text: `${repoDisplay}/.curator-project says ${said}, a project that is no longer on this computer, so agents here find no project.`,
          simpleText: `This folder is marked as a project that is gone (${said}). Agents opened in ${base} find no project. Setup can mark it as this one.`,
          simpleDetail: `Setup changes the project file to ${line} with one press, after a preview${gitRepo ? '; then commit and push it' : ''}.`,
          detail: `Change it to ${line}${gitRepo ? ', then commit and push' : ''}.`,
        }, [FIX.copyMarker(), msg('marker-wrong', { said })]));
      } else if (!mk.namesThis) {
        const said = mk.line || '(nothing)';
        const rewrite = gitRepo ? `${create} && ${commitPushCommand('.curator-project', 'Point .curator-project at this project')}` : create;
        toFix.push(item({ ...at, kind: 'marker-wrong',
          text: `${repoDisplay}/.curator-project says ${said}, so every agent here opens ${said}.`,
          simpleText: `This folder is marked as another project (${said}). Every agent opened in ${base} works on ${said}.`,
          simpleDetail: `Fix in Setup changes the project file to ${line} with one press, after a preview${gitRepo ? '; then commit and push it' : ''}.`,
          detail: `Change it to ${line}${gitRepo ? ', then commit and push' : ''}.`,
        }, [FIX.command(rewrite, gitRepo ? 'Copy the command that rewrites, commits and pushes it' : 'Copy the command that rewrites it', repoPath, h), FIX.copyMarker(), msg('marker-wrong', { said })]));
      } else if (mk.git?.repo && (mk.git.tracked === false || mk.git.uncommitted === true)) {
        toFix.push(item({ ...at, kind: 'marker-uncommitted',
          text: `${repoDisplay}/.curator-project isn’t committed to the project’s git repository.`,
          simpleText: 'This folder’s project mark isn’t saved to the project yet.',
          simpleDetail: 'Your other computers get it only after it is committed and pushed here, then pulled there. Your agent harness can do it: copy the message and paste it there.',
          detail: 'Your other computers get it only after you commit and push it here, then pull there.',
        }, [FIX.command(commitPushCommand('.curator-project', 'Add The Curator project marker'), 'Copy the git command that commits and pushes it', repoPath, h), msg('marker-uncommitted')]));
      } else if (mk.git?.repo && mk.git.unpushed === true) {
        toFix.push(item({ ...at, kind: 'marker-unpushed',
          text: `${repoDisplay}/.curator-project is committed but not pushed.`,
          simpleText: 'This folder’s project mark is saved here but not sent to the project’s other copies yet.',
          simpleDetail: 'Your other computers get it only after it is pushed here, then pulled there. Your agent harness can push it: copy the message and paste it there.',
          detail: 'Your other computers get it only after you push it here, then pull there.',
        }, [FIX.command('git push', 'Copy git push', repoPath, h), msg('marker-unpushed')]));
      }
    }
  }

  // ── A newer handoff waiting in Personal Sync — one line per computer ──
  // v4.12.0 (C-2): per COMPUTER, not per install: two sibling installs of
  // one computer are one line (their waiting counts added). The computer's
  // NAME is the resolver's (C-1: the name people gave it, else the host part
  // tidied, " · 2" for a second computer of one name); `machine` keeps the
  // raw id of the install with the newest save.
  for (const g of computers.physical) {
    if (g.thisComputer) continue;
    const waiting = g.installs.reduce((n, c) => n + (c.waiting || 0), 0);
    if (!waiting) continue;
    const c = g.installs.find((x) => x.waiting) || g.installs[0];
    const newest = g.installs.map((x) => x.newestSaveAt).filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
    // SIMPLIFY #13: the computer's recorded name, else "Unnamed computer" (v4.19.0, F7) — never a raw machine id.
    const name = g.name || UNNAMED_COMPUTER;
    const says = g.named === false && name.startsWith(UNNAMED_COMPUTER) ? `An ${name.charAt(0).toLowerCase()}${name.slice(1)}` : name;
    toFix.push(item({
      kind: 'sync-incoming', machine: c.primary, thisMachine: false, waiting,
      ...(newest ? { at: newest } : {}),
      computer: g.key, computerName: name, ...(g.named === false && name.startsWith(UNNAMED_COMPUTER) ? { unnamed: true } : {}),
      text: `${says} saved a newer handoff; it’s waiting in your backup on GitHub.`,
      simpleText: `${says} saved newer handoffs; they’re waiting in your backup on GitHub.`,
      detail: 'Back up now before you start the agent.',
    }, [FIX.sync()]));
  }

  return {
    domain, project,
    repo,
    tools,
    computers: computers.rows,
    physical: computers.physical,
    sync: o.sync || null,
    toFix,
    updates,
    counts: {
      toFix: toFix.length,
      updateReady: updates.length,
      tools: tools.length,
      computers: computers.physical.filter((g) => !g.cloud).length,
      installs: computers.rows.length,
      machineNames: computers.rows.reduce((n, c) => n + c.names.length, 0),
    },
    thisVersion: o.thisVersion || null,
  };
}

/**
 * v4.13.0 (N-7): the ⓘ key for a cell's former prose note — a CLOSED set the
 * views word themselves (one sentence each, in the ⓘ). A note that names a
 * file (the instruction file a block was read from) moves to `file`.
 */
const NOTE_INFO = [
  [/a save from this computer proves it works/, 'bridge-proven-by-save'],
  [/config location not measured/, 'bridge-location-unmeasured'],
  [/Claude app’s Chat and Code tab use them/, 'bridge-app-only'],
  [/held by your Claude account/, 'skills-account-held'],
  [/no known skill folder/, 'skills-no-folder'],
  [/no repository set on this computer/, 'block-no-folder'],
  [/most agent harnesses read AGENTS\.md/, 'block-agents-md-assumed'],
  [/which file this agent harness reads is not known/, 'block-file-unknown'],
  [/has no Curator block/, 'block-missing'],
];
export const CELL_INFO_KEYS = Object.freeze(['claude-app-skills', ...NOTE_INFO.map(([, k]) => k), 'hooks-observation', 'cell-detail']);
const MARKER_OF_STATE = Object.freeze({ ok: 'ok', fix: 'needs-you', 'cant-check': 'cant-check', 'not-checked': 'not-checked', unmeasured: 'unmeasured', none: 'none', optional: 'optional' });

/** In place: `note` → `{ marker, info }` (+ `file`). Never throws. */
export function cellMarker(cell) {
  if (!cell || typeof cell !== 'object') return cell;
  cell.marker = MARKER_OF_STATE[cell.state] || 'none';
  const note = typeof cell.note === 'string' ? cell.note : null;
  if (note) {
    if (/^[\w.-]+\.(md|mdc|txt|json)$/i.test(note.trim())) cell.file = note.trim();
    else if (!cell.info) {
      const hit = NOTE_INFO.find(([re]) => re.test(note));
      cell.info = hit ? hit[1] : (/hook/i.test(cell.word || '') ? 'hooks-observation' : 'cell-detail');
    }
  }
  delete cell.note;
  if (!cell.info) cell.info = null;
  return cell;
}

/**
 * One word per tool. `ready` only when it has SAVED, from this computer,
 * under a scope that is not another tool's, and its block is current (or it
 * reads none) — the v3.77.0 rule that a tool turns ok only on evidence.
 */
function toolStatus(row) {
  const cells = [row.saved, row.bridge, row.skills, row.block, row.hooks];
  if (cells.some((c) => c && c.state === STATES.FIX)) return 'to-fix';
  if (!row.saved || row.saved.state !== STATES.OK) return 'no-save';
  const blockOk = row.block.state === STATES.OK || row.block.state === STATES.NONE || row.block.state === STATES.OPTIONAL;
  const bridgeOk = row.bridge.state === STATES.OK;
  return row.saved.thisMachine && blockOk && bridgeOk ? 'ready' : 'partly';
}

/** What to do about a config file that told us nothing — addressed to a person. */
function badFileDetail(id, label, status) {
  if (status === 'empty') {
    return id === 'antigravity'
      ? 'Open Antigravity once (it fills the file), then Check again. If it stays empty, reveal it and fix or delete it.'
      : `Open ${label} once (it may fill the file), then Check again. If it stays empty, reveal it and add the my-curator entry, or delete it.`;
  }
  if (status === 'invalid') {
    return `Nothing in it can be read, and ${label} may not read it either. Reveal it and fix the syntax (or delete it if it is a leftover), then Check again.`;
  }
  return 'Reveal it and check its permissions (or give The Curator access under System Settings › Privacy & Security), then Check again.';
}

// ─────────────────────────────────────────────────────────────────────────
// To-fix lines (v3.79.0): two lines each, and buttons that say what they do
// ─────────────────────────────────────────────────────────────────────────

/** A to-fix line's config-file words, for a sentence ("…file (~/x) is empty, so…"). */
const BAD_FILE_TEXT = Object.freeze({
  empty: 'is empty',
  invalid: 'isn’t valid JSON',
  unopenable: 'can’t be opened (a macOS permission)',
});

/**
 * The fix buttons, one constructor per kind. Every one carries a `label`
 * that says what pressing it does.
 */
export const FIX = Object.freeze({
  reveal: (p, label) => ({ kind: 'reveal', path: p, label: label || `Reveal ${path.basename(p)}` }),
  copyBlock: (file) => ({ kind: 'copy-block', label: 'Copy instructions', ...(file ? { file } : {}) }),
  command: (command, label, cwd, home) => ({
    kind: 'copy-command', command, label,
    ...(cwd ? { cwd, cwdDisplay: setupDisplay(home, cwd) } : {}),
  }),
  copyMarker: () => ({ kind: 'copy-marker', label: 'Copy marker line', simpleLabel: 'Copy the project line' }),
  copySnippet: (tool) => ({ kind: 'copy-snippet', tool, label: 'Copy MCP entry', simpleLabel: 'Copy the setup text' }),
  downloadSkill: (skill) => ({ kind: 'download-skill', skill, href: `/api/setup/skills/${skill}.zip`, label: `Download ${skill}.zip`, simpleLabel: `Get the new ${skill} skill` }),
  sync: () => ({ kind: 'sync', label: 'Back up now' }),
  changeRepo: (label = 'Choose the folder') => ({ kind: 'change-repo', label }),
  // v4.6.0 (P5-D3): Settings › MCP bridge is Settings › Agents.
  settings: () => ({ kind: 'settings', label: 'Open Setup › Agents' }),
  recheck: () => ({ kind: 'recheck', label: 'Check again' }),
  // Fix round B (gate #2): the fix for a project-file problem is a MESSAGE
  // the owner pastes into their agent harness, which makes the change and
  // saves it to the project — never a shell or git command for the user, and
  // never a write by the app (D6). Views prefer it over a command.
  message: (message) => ({ kind: 'copy-message', message, label: 'Copy a message for your agent harness' }),
});

/**
 * Reaudit minor 2: what the wrong marker says, as the fix MESSAGE may quote
 * it. The marker is file content (any text, up to 200 characters) pasted
 * into an agent with the owner's authority, so only a project name's shape
 * (`project` or `domain/project`, slug characters) is quoted; anything else
 * reads "names another project" and is never printed. Pure.
 */
export const MARKER_SAID_RE = /^[a-z0-9][a-z0-9._-]{0,79}(\/[a-z0-9][a-z0-9._-]{0,79})?$/i;
export function markerSaidWords(said) {
  const s = typeof said === 'string' ? said.trim() : '';
  return s && MARKER_SAID_RE.test(s) ? 'says “' + s + '”' : 'names another project';
}

/**
 * The message for a project-marker problem (fix round B, gate #2): plain
 * steps an agent harness can follow in the project's folder. `o` =
 * {line, said?, gitRepo, pull?}. Pure.
 */
export function markerFixMessage(kind, o = {}) {
  const line = String(o.line || '');
  const steps = [];
  const save = (msg) => o.gitRepo ? 'Save the change to the project: commit .curator-project with the message “' + msg + '” and push it.' : '';
  if (kind === 'marker-missing') {
    if (o.pull) steps.push('Pull the latest changes first. If .curator-project is then there and holds the one line ' + line + ', stop: nothing else is needed.');
    steps.push('At the root of this project’s folder, create a file named .curator-project that holds exactly one line: ' + line);
    steps.push(save('Add The Curator project marker'));
  } else if (kind === 'marker-wrong') {
    steps.push('At the root of this project’s folder, the file .curator-project ' + markerSaidWords(o.said) + '. Replace its one line with: ' + line);
    steps.push(save('Point .curator-project at this project'));
  } else if (kind === 'marker-uncommitted') {
    steps.push('Commit the file .curator-project at the root of this project’s folder, with the message “Add The Curator project marker”, and push it. Commit only that file.');
  } else if (kind === 'marker-unpushed') {
    steps.push('Push the commit that adds .curator-project, so the project’s other computers get it.');
  }
  steps.push('Change nothing else.');
  const intro = kind === 'marker-uncommitted' || kind === 'marker-unpushed'
    ? 'Please save The Curator’s project file to this project.'
    : 'Please mark this folder as The Curator project ' + line + '.';
  return intro + '\n\n' + steps.filter(Boolean).map((s, i) => (i + 1) + '. ' + s).join('\n') + '\n';
}

/**
 * A to-fix item: `fixes` in button order, and `fix` = the first (a v3.78.0 view reads that).
 *
 * v4.6.0 (P5-D12) — EVERY SENTENCE HAS A SIMPLE TWIN. `text`/`detail` stay the
 * technical words (Pro, the steps reader, `my-curator doctor` and their pinned
 * suites read them); `simpleText`/`simpleDetail` say the same thing in the
 * Simple words (D4: "agent", "the setup text", "the instruction file", "the
 * notes"), with no MCP / JSON / snippet / marker / `state/`. A call that gives
 * none (its sentence already has no technical word) gets its own words. Every
 * fix gets `simpleLabel` the same way. Views show the twin while Pro is off
 * (views/projects/model.js toFixNotices, Settings › Agents).
 */
function item(fields, fixes = []) {
  const list = fixes.filter(Boolean).map((f) => (typeof f.simpleLabel === 'string' ? f : { ...f, simpleLabel: f.label }));
  return {
    ...fields,
    simpleText: typeof fields.simpleText === 'string' ? fields.simpleText : fields.text,
    simpleDetail: typeof fields.simpleDetail === 'string' ? fields.simpleDetail : fields.detail,
    fixes: list, fix: list[0] || null,
  };
}

/** The Simple words for a config file that told us nothing (badFileDetail's twin). */
function badFileSimpleDetail(id, label, status) {
  if (status === 'empty') return `Open ${label} once (it may fill the file), then Check again. If it stays empty, connect ${label} again from Projects.`;
  if (status === 'invalid') return `${label} may not read it either. Show the file and repair it (or delete it if it is a leftover), then Check again.`;
  return 'Show the file and let The Curator open it (System Settings › Privacy & Security), then Check again.';
}
const BAD_FILE_SIMPLE = Object.freeze({
  empty: 'is empty',
  invalid: 'is damaged',
  unopenable: 'can’t be opened',
});

/** A single-quoted shell word, unless it is plainly safe as it is. */
export function shq(s) {
  const t = String(s);
  return /^[A-Za-z0-9._/@:+=-]+$/.test(t) ? t : `'${t.replace(/'/g, `'\\''`)}'`;
}

/**
 * The ONE command that commits and pushes one file, run in the set folder.
 * `git commit … -- <file>` commits that file only, never whatever else the
 * owner has staged.
 */
export function commitPushCommand(file, message) {
  return `git add -- ${shq(file)} && git commit -m ${JSON.stringify(message)} -- ${shq(file)} && git push`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "25 Sep" — this computer's local date, for a sentence. Null for no date. */
export function shortDate(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** The bridge to-fix that is not a bad file: name the file, offer the entry and a reveal. */
function bridgeItem(id, label, m) {
  const files = m.files || [];
  const flagged = files.find((f) => f.named && f.via === 'own' && (f.commandMissing || f.otherFolder))
    || files.find((f) => f.named && (f.commandMissing || f.otherFolder));
  const base = { tool: id, kind: 'bridge' };
  if (flagged) {
    const missing = !!flagged.commandMissing;
    return item({ ...base, file: flagged.file, fileDisplay: flagged.display,
      reason: missing ? 'launch-missing' : 'other-folder',
      text: missing
        ? `${label}’s MCP entry in ${flagged.display} launches a file that isn’t on ${thisMachineText()}, so ${label} can’t reach The Curator.`
        : `${label}’s MCP entry in ${flagged.display} reads a different knowledge folder, so ${label} doesn’t see this project’s handoffs.`,
      detail: `Replace the entry with the current one, then restart ${label}.`,
      simpleText: missing
        ? `${label}’s connection to The Curator starts a file that isn’t on ${thisMachineText()}, so ${label} can’t reach The Curator.`
        : `${label} is connected to a different knowledge folder, so it doesn’t see this project’s handoffs.`,
      simpleDetail: `Put the current setup text in ${flagged.display}, then restart ${label}.`,
    }, [FIX.copySnippet(id), FIX.reveal(flagged.file, `Reveal ${path.basename(flagged.file)}`)]);
  }
  const named = files.find((f) => f.named && f.via === 'own');
  const notIn = files.filter((f) => f.via === 'own' && f.present && f.status === 'ok' && !f.named);
  if (named && notIn.length) {
    return item({ ...base, file: notIn[0].file, fileDisplay: notIn[0].display, reason: 'not-in-every-file',
      text: `${label}’s MCP entry is in ${named.display} but not in ${notIn.map((f) => f.display).join(' or ')}, so ${label} may not reach The Curator from every window.`,
      detail: `Add the entry to ${notIn.length === 1 ? 'that file' : 'those files'}, then restart ${label}.`,
      simpleText: `${label} is connected in ${named.display} but not in ${notIn.map((f) => f.display).join(' or ')}, so ${label} may not reach The Curator from every window.`,
      simpleDetail: `Add the setup text to ${notIn.length === 1 ? 'that file' : 'those files'}, then restart ${label}.`,
    }, [FIX.copySnippet(id), FIX.reveal(notIn[0].file, `Reveal ${path.basename(notIn[0].file)}`)]);
  }
  return item({ ...base, reason: 'other',
    text: `${label}’s MCP entry: ${m.bridge.word}.`,
    detail: 'Open Setup › Agents to see each file it read.',
    simpleText: `${label}’s connection to The Curator needs a fix.`,
    simpleDetail: 'Open Setup › Agents to see what The Curator found.',
  }, [FIX.settings()]);
}

/**
 * v4.11.2 (O4): where the app offers new skills, WHICH changed and which is
 * current: "my-curator changed in this update · curator-continuity is
 * current". v4.17.0 (A9): "changed" is a copy of an OLDER shipped version
 * (`status` older / partial); a copy that matches nothing known is never
 * called changed-in-this-update (it may be newer). Records without `status`
 * (an older caller) read `match`. '' when nothing is older. Pure.
 */
export function skillsChangeLine(installed) {
  const list = Array.isArray(installed) ? installed.filter((s) => s && typeof s.skill === 'string') : [];
  const isOlder = (s) => (typeof s.status === 'string' ? s.status === 'older' || s.status === 'partial' : s.match === false);
  const changed = [...new Set(list.filter(isOlder).map((s) => s.skill))];
  if (!changed.length) return '';
  const current = [...new Set(list.filter((s) => s.match === true).map((s) => s.skill))].filter((n) => !changed.includes(n));
  const and = (xs) => xs.join(' and ');
  return `${and(changed)} changed in this update` + (current.length ? ` · ${and(current)} ${current.length === 1 ? 'is' : 'are'} current` : '');
}

/**
 * The skills to-fix — v4.17.0 (owner rule A9): ONLY a skill that is absent
 * (or cannot load) beside one that is there. An older shipped copy is never a
 * to-fix line (it still works: the skills cell is STATES.OPTIONAL, "Update
 * available · still works"), and a copy that matches nothing known is never
 * offered a replacement (it may be newer than this app).
 */
function skillsItem(id, label, skills, home) {
  const installed = skills.installed || [];
  const { missing } = skillsVerdict(installed);
  const have = SKILL_NAMES.filter((n) => !missing.includes(n));
  if (!missing.length || !installed.length) return null;
  const folder = path.dirname(installed[0].dir);
  const hasLine = have.length ? `${label} has the ${have.join(' and ')} skill but not ${missing.join(' or ')}` : `${label}’s ${missing.join(' and ')} skill folder${missing.length === 1 ? ' is' : 's are'} there but cannot be loaded (no SKILL.md)`;
  return item({ tool: id, kind: 'skills', reason: 'missing', word: skillsAnswer(skills).word, skills: missing, folder, folderDisplay: setupDisplay(home, folder),
    text: `${hasLine} (in ${setupDisplay(home, folder)}).`,
    detail: `Download it and unzip it beside the other one, then start a new ${label} session.`,
    simpleText: `${hasLine}.`,
    simpleDetail: `Get it and unzip it beside the other one, then start a new ${label} session.`,
  }, [...missing.map((n) => FIX.downloadSkill(n)), FIX.reveal(folder, 'Reveal the folder')]);
}

/**
 * Settings › MCP bridge › ② Skills (v3.90.0): each skill this app carries,
 * with ONE line per AI app on this computer that uses skills — read from the
 * same machine rows (`collectMachineSetup`'s `skills` cell, `inspectSkills`'
 * file-by-file comparison) that `skillsItem` reads, so the two never differ.
 *
 *   → [{ skill, apps: [{ id, label, kind: 'folder'|'account', state:
 *        'current'|'update-available'|'newer'|'not-installed'|'unknown', dir,
 *        canUpdate }],  (v4.17.0, A9: 'outdated' retired)
 *        checkable, upToDate }]
 *
 * `account`: Claude Desktop and Claude Code read skills uploaded to the
 * Claude account (adapter `skillsTree.accountHeld`) and leave no local copy
 * to compare, so they are ONE line, "Claude", whose state is unknown. A Claude
 * Code with a local copy of the skill is a folder line of its own. An app with
 * no known skill folder is left out. `checkable` counts the folder lines.
 */
export function skillsByName(rows) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && typeof r.id === 'string' && r.skills) : [];
  return SKILL_NAMES.map((skill) => {
    const apps = [];
    let account = false;
    for (const r of list) {
      const s = r.skills;
      const installed = (s.installed || []).filter((x) => x && x.skill === skill);
      const held = adapterFor(r.id)?.skillsTree?.accountHeld === true;
      const roots = Array.isArray(s.roots) ? s.roots : [];
      if (held && !installed.length) { account = true; continue; }
      if (!roots.length && !installed.length) continue;
      // v4.17.0 (A9): the BEST copy decides (skillsVerdict's order): an older
      // shipped copy is 'update-available' (still works), one that matches
      // nothing known is 'newer' (newer than this app, or changed by you).
      const rank = { current: 4, unknown: 3, older: 2, partial: 1 };
      const usable = installed.filter((x) => Object.prototype.hasOwnProperty.call(rank, skillStatusOf(x)));
      const pick = usable.reduce((a, b) => (!a || rank[skillStatusOf(b)] > rank[skillStatusOf(a)] ? b : a), null) || installed[0] || null;
      const st = pick ? skillStatusOf(pick) : null;
      const state = !pick || st === 'incomplete' || st === 'empty' ? 'not-installed'
        : st === 'current' ? 'current' : st === 'older' || st === 'partial' ? 'update-available' : st === 'unknown' ? 'newer' : 'unknown';
      apps.push({ id: r.id, label: r.label || r.id, kind: 'folder', state, dir: pick ? pick.dir : null, canUpdate: s.canUpdate === true });
    }
    // Claude Desktop and Claude Code read ONE copy, held by the Claude account.
    if (account) apps.unshift({ id: 'claude', label: 'Claude', kind: 'account', state: 'unknown', dir: null });
    const checkable = apps.filter((a) => a.kind === 'folder');
    // A copy newer than this app (or changed by you) counts as working, never as behind.
    return { skill, apps, checkable: checkable.length, upToDate: checkable.filter((a) => a.state === 'current' || a.state === 'newer').length };
  });
}

/**
 * The per-app verdicts Settings › MCP bridge prints on each app's row
 * (v3.88.0), from ONE machine row of `collectMachineSetup`. Reuses the
 * sentences Context › Setup already shows, so the two pages cannot disagree:
 *
 *   skill         — `skillsItem`'s item (text, detail, fixes: Download .zip,
 *                   Reveal the folder) plus the file names that differ, or null.
 *   connectedVia  — the app's bridge is configured only through ANOTHER app's
 *                   file (`readAlso`: Claude Code through Claude Desktop's), or
 *                   null. Its `text` is the row's quiet line.
 *   named         — some file this check reads names my-curator.
 */
export function machineRowVerdicts(m, home = '') {
  if (!m || typeof m !== 'object') return { skill: null, connectedVia: null, named: false };
  let skill = null;
  if (m.skills && m.skills.state === STATES.FIX) {
    const it = skillsItem(m.id, m.label, m.skills, home);
    if (it) {
      const differs = [...new Set((m.skills.installed || []).filter((x) => x.match === false)
        .flatMap((x) => [...(x.differs || []), ...(x.missing || [])]))];
      skill = { reason: it.reason, skills: it.skills, folder: it.folder, folderDisplay: it.folderDisplay,
        text: it.text, detail: it.detail, simpleText: it.simpleText, simpleDetail: it.simpleDetail, differs, fixes: it.fixes };
    }
  }
  let connectedVia = null;
  const b = m.bridge || {};
  // v4.11.1 (owner, 2026-12-03): a readAlso entry is ANOTHER product's
  // connection (the Claude app's), said as a fact and never counted as this
  // row's: `connectedVia.only` marks it "connected in ‹that app› only".
  if (b.via === 'readAlso' && (b.appOnly === true || b.state === STATES.OK)) {
    const f = (m.files || []).find((x) => x.via === 'readAlso' && x.named);
    // Today the only `readAlso` is Claude Desktop's file (harness-adapters.js).
    const owner = f && /[\\/]Claude[\\/]claude_desktop_config\.json$/.test(f.file) ? { id: 'claude-desktop', label: 'the Claude app' } : { id: null, label: 'another app' };
    connectedVia = { ...owner, display: f ? f.display : null, only: true,
      text: `Not connected here; ${owner.label} has its own connection.`, note: b.note || null, observation: b.observation || null };
  }
  // `namedOwn`: a file of THIS row's own names my-curator (never a readAlso).
  // v4.11.2 (audit A1, A2): `ownFix` — the row's OWN entry is there but does
  // not work: its launch line points at a missing file, it reads another
  // knowledge folder, or the file is not valid JSON (it named us only after
  // comments or trailing commas were stripped, and the app cannot load it).
  // The doors read it as "needs you", never Ready. Setup's own words.
  const ownFiles = (m.files || []).filter((f) => f.via !== 'readAlso');
  const strayFiles = new Set((b.strays || []).map((s) => s.file));   // Antigravity's second file: a note, never this row's fault (v4.22.0)
  const brokenEntry = ownFiles.find((f) => f.named && !strayFiles.has(f.file) && (f.commandMissing || f.otherFolder || f.noCommand));
  const lenientFile = ownFiles.find((f) => f.lenientNamed === true);
  const ownFix = brokenEntry
    ? { word: brokenEntry.commandMissing ? 'launch line points at a missing file' : brokenEntry.noCommand ? NO_COMMAND_WORD : 'reads a different knowledge folder' }
    : lenientFile ? { word: `${lenientFile.display || 'its settings file'} ${BAD_FILE_WORDS.invalid}` } : null;
  // v4.11.2 fix round (audit M5): a working entry in a file with comments or
  // trailing commas, for an app whose tolerance is unverified — one neutral line.
  const loose = ownFix ? null : ownFiles.find((f) => f.lenientUnverified === true && f.named && !f.commandMissing && !f.otherFolder && !f.noCommand);
  const lenientNote = loose
    ? { text: `${loose.display || 'Its settings file'} has comments or trailing commas — check ${m.label || 'the app'} loads it` } : null;
  return { skill, connectedVia, named: (m.files || []).some((f) => f.named),
    namedOwn: ownFiles.some((f) => f.named), ownFix, lenientNote };
}

/**
 * A tool's newest save went under a name that is not its own (v3.79.0).
 *
 * WHAT THIS CAN KNOW: the block check reads THIS Mac's checkout only. When
 * the save came from another computer, nothing here says what that
 * computer's checkout holds — only whether this Mac's copy is current and
 * whether it is committed and pushed (so that a `git pull` there could bring
 * it). And a file's mtime is when its CONTENT last changed on this Mac — an
 * edit anywhere in the file moves it — while an agent reads its instruction
 * file when its session STARTS. So "saved after the instructions changed"
 * does not prove the session saw the current text; the wording says so.
 */
function wrongSaveItem({ id, label, s, row, best, blockItem, names, repoPath, gitOf, commitFixes, machineShort = null }) {
  const when = shortDate(s.at);
  const where = s.thisMachine ? thisMachineText() : (s.machine || 'another computer');
  // Simple names the computer as the app does everywhere (travel-air, not
  // travel-air-9a8b7c) and never the agent's internal id (audit minor 4).
  const whereSimple = s.thisMachine ? thisMachineText() : machineShort && machineShort.startsWith(UNNAMED_COMPUTER) ? `an ${machineShort.charAt(0).toLowerCase()}${machineShort.slice(1)}` : (machineShort || 'another computer');
  const simpleText = `${label}’s last save (${when ? `${when}, ` : ''}on ${whereSimple}) went under “${s.scope}”, not under its own name.`;
  const fields = { tool: id, at: s.at, machine: s.machine || null, thisMachine: !!s.thisMachine, scope: s.scope };
  if (blockItem) {
    // The block line already carries the fix; it explains the save too.
    blockItem.detail += ` That is why its ${when ? `${when} ` : 'last '}save went under “${s.scope}”.`;
    blockItem.simpleDetail += ` That is why its ${when ? `${when} ` : 'last '}save went under “${s.scope}”.`;
    Object.assign(blockItem, { at: s.at, machine: s.machine || null, thisMachine: !!s.thisMachine, wrongSave: { scope: s.scope, at: s.at } });
    return null;
  }
  const text = `${label}’s last save (${when ? `${when}, ` : ''}on ${where}) went under “${s.scope}”, not its own name “${id}”.`;
  if (row.block.state === STATES.OK && best) {
    const file = best.name;
    const g = gitOf(file);
    if (!s.thisMachine) {
      if (g && (g.committed === false || g.pushed === false)) {
        return item({ ...fields, kind: 'wrong-scope', blockCurrent: true, file,
          text, simpleText,
          detail: `Your instructions here are current but not yet ${g.committed === false ? 'committed and pushed' : 'pushed'}, so ${where} can’t have them: commit and push ${file} here, then run git pull there.`,
          simpleDetail: `Your instructions here are current but not yet ${g.committed === false ? 'committed and pushed' : 'pushed'}, so ${whereSimple} can’t have them: commit and push ${file} here, then run git pull there.`,
        }, commitFixes(file, 'Update The Curator instructions'));
      }
      return item({ ...fields, kind: 'wrong-scope', blockCurrent: true, file,
        text, simpleText,
        detail: `Your instructions here are already current, so this clears the next time ${label} saves — after that computer runs git pull.`,
      }, []);
    }
    const changedAt = Number.isFinite(best.mtimeMs) ? best.mtimeMs : null;
    // Two seconds of slack: a save and an edit in the same moment are not "after".
    if (changedAt !== null && Date.parse(s.at) > changedAt + 2000) {
      return item({ ...fields, kind: 'wrong-scope', blockCurrent: true, file, savedAfterInstructions: true,
        instructionsChangedAt: new Date(changedAt).toISOString(),
        text, simpleText,
        detail: `Your instructions here are already current, but it saved after ${file} last changed (${shortDate(new Date(changedAt).toISOString())}). If that session started before the change, this clears next time; if not, ask it to save under “${id}”.`,
        simpleDetail: `Your instructions here are already current, but it saved after ${file} last changed (${shortDate(new Date(changedAt).toISOString())}). If that session started before the change, this clears next time; if not, ask it to save under its own name.`,
      }, []);
    }
    return item({ ...fields, kind: 'wrong-scope', blockCurrent: true, file,
      text, simpleText,
      detail: `Your instructions here are already current, so this clears the next time ${label} saves.`,
    }, []);
  }
  // No block line to carry it: no folder set, a tool that reads no
  // instruction file, or a custom tool whose file is assumed.
  if (!names.length) {
    return item({ ...fields, kind: 'wrong-scope', text, simpleText,
      detail: `${label} reads no instruction file, so tell it in the conversation to save under “${id}”.`,
      simpleDetail: `${label} reads no instruction file, so tell it in the conversation to save under its own name.`,
    }, []);
  }
  // S3 (audit 2026-12-01): with no folder set this line says ITS OWN problem
  // and carries its own fix alone. "The folder is not set" is one problem of
  // the project, said once by the page (never in every harness's line).
  return item({ ...fields, kind: 'wrong-scope', text, simpleText,
    detail: repoPath
      ? `Paste the current instructions at the very top of ${names[0]}; they tell it to save under its own name.`
      : `The current instructions tell it to save under its own name; paste them at the top of ${names[0]} if they are not there.`,
  }, [FIX.copyBlock(names[0])]);
}

/**
 * The Computers fold: one ROW per installation, and one PHYSICAL group for
 * everything found on this Mac. Pure over its inputs.
 *
 * A row is keyed by the installation id — the trailing id of
 * `<hostname-slug>-<install-id>` (`installIdOf`, tray-summary's rule, never a
 * copy). `mac-c04d6b` and `pat-macbook-pro-c04d6b` are the same install
 * under two hostname spellings (working-state.js D10), so they are one row
 * with two names. A name with no install id (a pre-D9 bare hostname) is its
 * own row.
 *
 * Every row that is this computer's joins ONE physical group: a Mac app and a
 * source checkout on one laptop are two installs and one computer. Rows of
 * other computers join one group when a COMPUTER FILE says they are siblings
 * (v4.12.0, C-2): each install publishes `.curator/computers/<id>.json` with
 * the other install ids it found on its own computer (`siblings`), so the
 * proof is self-declared by the install that sees both — an edge counts when
 * EITHER side declares it (the source checkout that never backs up must
 * still join). A hostname is still never that proof (it flaps). With no
 * computer file, every other install stays one group, as before.
 *
 * `resolved` (from `resolveComputers`) carries the sibling closure and the
 * NAMES; each physical group gains `key`, `name`, `named`, and each row its
 * group's name as `computerName`. Additive: every field above is unchanged.
 */
/**
 * v4.13.0 (§6-2) / v4.18.0 (P14) — THE ROW A SAVE IS CREDITED TO, the ONE
 * mapping (scope → harness row) used by the harness's row (`saved`), the
 * other-computer column and its header (`groupComputers` saves, `rowId`).
 * A Claude Code save goes to ONE of the two Claude rows — the Claude app (its
 * Code tab) or the Claude Code CLI — by the route's rule (in-use.js
 * rowOfSave, passed as `rowOfPair`); every other save keeps its harness.
 * Before P14 the column looked saves up by the journal's harness id, so on
 * the Mac mini the Claude app's row said "it last saved 2 min ago on MacBook
 * Pro" while its MacBook Pro column said "No save there". Display only; the
 * journal is unchanged. → `{id, label}` or null.
 */
export function creditedRowOf(p, rowOfPair) {
  const t = toolOf(p && p.harness);
  if (!t) return null;
  if (t.id === 'claude-code' && typeof rowOfPair === 'function' && rowOfPair(p) === 'claude-desktop') {
    return { id: 'claude-desktop', label: harnessRowLabel('claude-desktop') };
  }
  return t;
}

export function groupComputers(pairs, { domain, project, isHere, sync, installs = [], currentIds = [], resolved = null, rowOfPair = null, nameOf = saveNamesFrom().nameOf }) {
  currentIds = new Set(Array.isArray(currentIds) || currentIds instanceof Set ? currentIds : []);
  const rows = new Map();
  const collision = toolScopeIds();
  const keyOf = (name) => { const i = installIdOf(name); return i ? `install:${i}` : `name:${name}`; };
  const rowFor = (name) => {
    const key = keyOf(name);
    if (!rows.has(key)) {
      const i = installIdOf(name);
      const inst = i ? installs.find((x) => x.installId === i) : null;
      rows.set(key, { key, installId: i, names: new Map(), thisComputer: false, installKind: inst ? inst.kind || null : null, tools: new Set(), saves: new Map(), newestSaveAt: null, curatorVersion: null, waiting: 0, waitingScopes: new Set() });
    }
    const r = rows.get(key);
    if (!r.names.has(name)) r.names.set(name, null);
    if (isHere(name)) r.thisComputer = true;
    return r;
  };
  for (const p of Array.isArray(pairs) ? pairs : []) {
    if (!p || !p.machine) continue;
    const r = rowFor(p.machine);
    const t = toolOf(p.harness);
    const at = p.writtenAt || p.lastWriteAt || null;
    // v4.19.1 (F38): a save has ONE name on every screen (save-names.js).
    const label = t ? nameOf({ harness: p.harness, at, machine: p.machine }, t.label) : null;
    if (t) r.tools.add(label);
    const t0 = Date.parse(at);
    // v3.79.0 — each tool's NEWEST save from this install, and the name it
    // went under: the reader flags a save that is not under the tool's own.
    // v4.18.0 (P14): kept per CREDITED ROW (`rowId`, creditedRowOf — the row's
    // own rule); `tool` stays the journal's.
    if (t) {
      const rowId = creditedRowOf(p, rowOfPair).id;
      const prev = r.saves.get(rowId);
      if (!prev || (Number.isFinite(t0) && !(Date.parse(prev.at) >= t0))) {
        const own = p.scope === t.id;
        r.saves.set(rowId, {
          tool: t.id, label, rowId, scope: p.scope || null, at, curator: p.curator || null, machine: p.machine,
          ownScope: own, wrongScope: !own && collision.has(p.scope), travels: TRAVELS.PERSONAL_SYNC,
        });
      }
    }
    if (Number.isFinite(t0)) {
      const prevName = r.names.get(p.machine);
      if (!prevName || t0 > Date.parse(prevName)) r.names.set(p.machine, at);
      if (!r.newestSaveAt || t0 > Date.parse(r.newestSaveAt)) { r.newestSaveAt = at; r.curatorVersion = p.curator || null; }
    }
  }
  const incoming = Array.isArray(sync?.incoming) ? sync.incoming : null;
  if (incoming) {
    // F44: a handoff the fast lane already brought here (lane-arrived.js) waits for nobody.
    const here = new Set(Array.isArray(sync.incomingHere) ? sync.incomingHere : []);
    for (const f of incoming) {
      if (here.has(f)) continue;
      const m = incomingMachine(f, domain, project);
      if (m) {
        const r = rowFor(m);
        r.waiting++;
        // Fix round 2 (H1): the SAVES waiting (one per scope), not the files.
        const segs = String(f).split('/').filter(Boolean);
        const scope = domain !== project ? segs[3] : segs[2];
        if (scope) r.waitingScopes.add(scope);
      }
    }
  }
  const out = [...rows.values()].map((r) => {
    // Newest-saved name first; a name with no dated save sorts last. On an
    // EXACT tie (two saves stamped in the same millisecond — the agent clock
    // is ISO with ms resolution), the name that is an install's CURRENT
    // machine id on this Mac wins (it carries today's hostname slug; an
    // alias like `mac-c04d6b` is a pre-D10 spelling), then plain lexical
    // order. Before v3.79.0 a tie fell straight to lexical order, which puts
    // `mac-…` ahead of `pat-macbook-pro-…` — the one way `test-setup-routes`
    // §9 could read the alias as primary.
    const cur = (n) => (currentIds.has(n) ? 1 : 0);
    const names = [...r.names.entries()]
      .sort((x, y) => (Date.parse(y[1]) || 0) - (Date.parse(x[1]) || 0) || cur(y[0]) - cur(x[0]) || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
      .map(([n]) => n);
    const row = {
      key: r.key,
      names,
      primary: names[0],
      aliases: names.slice(1),
      thisComputer: r.thisComputer,
      installKind: r.installKind,
      tools: [...r.tools].sort(),
      newestSaveAt: r.newestSaveAt,
      curatorVersion: r.curatorVersion,
      waiting: r.waiting,
      waitingScopes: [...r.waitingScopes].sort(),
      saves: [...r.saves.values()].sort((x, y) => (Date.parse(y.at) || 0) - (Date.parse(x.at) || 0) || x.label.localeCompare(y.label)),
      travels: TRAVELS.PERSONAL_SYNC,
      // v3.77.0 names, kept for one release so an older view still renders.
      machine: names[0],
      thisMachine: r.thisComputer,
      newestAt: r.newestSaveAt,
      curator: r.curatorVersion,
    };
    if (r.thisComputer && sync) row.sync = sync;
    return row;
  }).sort((x, y) => (y.thisComputer - x.thisComputer) || ((Date.parse(y.newestSaveAt) || 0) - (Date.parse(x.newestSaveAt) || 0)));
  const res = resolved || resolveComputers({ machines: out.flatMap((r) => r.names), isHere: (n) => out.some((r) => r.thisComputer && r.names.includes(n)) });
  const groups = new Map();
  for (const r of out) {
    // A row of this computer always joins this computer's group (as before);
    // another row joins its computer's group by any of its names.
    const g = r.thisComputer ? res.hereGroup() : (r.names.map((n) => res.groupOf(n)).find(Boolean) || null);
    const key = g ? g.key : r.thisComputer ? 'this-computer' : r.key;
    if (!groups.has(key)) {
      const nm = g ? res.names.get(g.key) : null;
      groups.set(key, { thisComputer: r.thisComputer || !!(g && g.here), ...(g && g.cloud ? { cloud: true } : {}), key, name: nm ? nm.name : null, named: nm ? nm.named : false, installs: [] });
    }
    groups.get(key).installs.push(r);
  }
  for (const g of groups.values()) {
    for (const r of g.installs) r.computerName = g.name;
  }
  // This computer first; then each computer in the order of its newest row.
  const physical = [...groups.values()].sort((x, y) => (y.thisComputer - x.thisComputer));
  return { rows: out, physical };
}

/**
 * v4.12.0 (C-1 · C-2): the computers behind a list of machine folder names,
 * and their names — `groupComputers2` + `computerNames` from
 * shared/machine-name.js (one rule with GET /api/computers and the views).
 * Every install id found here (and every bare hostname `isHere` accepts) is
 * ONE group, "this computer", named by `hereName` when given. Pure.
 *
 * @returns {{ groups, names: Map<key,{name,named}>, groupOf(machine), nameOf(machine), hereGroup() }}
 */
export function resolveComputers({ machines = [], files = [], hereInstalls = [], isHere = () => false, hereName = null } = {}) {
  const seen = [...new Set((machines || []).filter((m) => typeof m === 'string' && m))];
  const hereIds = [...new Set([...(hereInstalls || [])].filter((x) => typeof x === 'string'))];
  for (const m of seen) { const i = installIdOf(m); if (i && isHere(m) && !hereIds.includes(i)) hereIds.push(i); }
  let groups = groupComputers2({ files, installIdsHere: hereIds, machinesSeen: seen });
  // A bare hostname of this computer (no install id) joins this computer.
  groups = groups.map((g) => ({ ...g, here: g.here || g.machineIds.some((m) => isHere(m)) }));
  const hereList = groups.filter((g) => g.here);
  if (hereList.length > 1) {
    const merged = {
      key: hereList[0].key, here: true,
      installIds: [...new Set(hereList.flatMap((g) => g.installIds))],
      machineIds: [...new Set(hereList.flatMap((g) => g.machineIds))],
      files: hereList.flatMap((g) => g.files),
    };
    groups = [merged, ...groups.filter((g) => !g.here)];
  }
  const names = namedComputers(groups, { hereName });
  const groupOf = (machine) => {
    if (typeof machine !== 'string' || !machine) return null;
    const i = installIdOf(machine);
    return groups.find((g) => (i ? g.installIds.includes(i) : false) || g.machineIds.includes(machine)) || null;
  };
  return {
    groups,
    names,
    groupOf,
    nameOf: (machine) => { const g = groupOf(machine); const n = g ? names.get(g.key) : null; return n ? n.name : null; },
    hereGroup: () => groups.find((g) => g.here) || null,
  };
}

/** TEST-ONLY (v4.6.0 fix round, audit M4): every branch of the bridge to-fix,
 *  so scripts/test-setup-check.js §D12 checks each one's Simple twin — the
 *  cases the suite builds on disk never reach the last branch. */
export function __bridgeItem(id, label, m) { return bridgeItem(id, label, m); }

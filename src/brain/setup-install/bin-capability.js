/**
 * Setup installer — WHICH vendor binary to run, chosen by CAPABILITY, never by
 * "first on PATH" (v4.17.0, contract §3.5 / §4.3 / §4.5, research A).
 *
 * The case that made this necessary (2026-12-12, this maintainer's Mac):
 * `~/.opencode/bin/opencode` 1.19.2 is first on PATH and its `mcp add` takes
 * only a name (interactive, no `--global`, no command), while the OpenCode
 * desktop app's bundled `opencode-cli` 2.4.2 has
 * `opencode mcp add [flags] <name> [<command...>]` with `--global` and
 * `--env`. Running the PATH one with our argv would fail (or worse, prompt).
 *
 * So every candidate (the one PATH found, then the one the harness's desktop
 * app bundles) is asked `<bin> mcp add --help`, and the first whose help
 * lists EVERY flag our argv uses (from the location table's `add` spec — one
 * argv table, never a second) AND a command positional is the one run. None
 * → `cli_capability_missing`: the planner uses the file writer where the
 * harness has one, otherwise the agent prompt ("Let my agent do it").
 *
 * RULES (contract §4.5)
 *   - `vetBinary` first (a real executable; an `.exe` on Windows; under a
 *     test process only inside the OS temp folder).
 *   - ARGV ONLY: execFile(bin, ['mcp','add','--help']) with shell:false, the
 *     vendor env allow-list (no key, no token), 5 s timeout, stdin closed.
 *   - Cached by realpath + mtime + size: a binary is asked once until it changes.
 *   - The help text is PARSED, never echoed: only `{capable, missing[], version}`
 *     leave this module (`missing` names our own flags, never vendor text).
 *
 * Nothing here writes a file or prints to stdout.
 */
import { execFile } from 'node:child_process';
import { LOCATIONS } from '../harness-locations.js';
import { vetBinary, vendorEnv, withPathDirs, appNodeDir } from './vendor-cli.js';
import path from 'node:path';

export const PROBE_TIMEOUT_MS = 5000;
const MAX_HELP = 64 * 1024;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What our argv needs a harness's `mcp add` to accept: every flag in the
 * table's `add.head`, the env flag when the launch line sets a variable, and a
 * command positional. `{flags: string[], command: true}` or null (no vendor CLI).
 */
export function requiredFor(harness, { withEnv = false } = {}) {
  const cli = LOCATIONS[harness] && LOCATIONS[harness].cli;
  if (!cli || !cli.add) return null;
  const flags = cli.add.head.filter((a) => typeof a === 'string' && a.startsWith('-'));
  if (withEnv && cli.add.env) flags.push(cli.add.env);
  return { flags: [...new Set(flags)], command: true };
}

/** Does `help` (the text `<bin> mcp add --help` printed) list the flag? Whole-token match. */
export function helpHasFlag(help, flag) {
  return new RegExp(`(^|[\\s,\\[(|])${esc(flag)}(?=[\\s,=\\]|)<]|$)`, 'm').test(String(help || ''));
}

/** Does the usage line take a command after the name (`<commandOrUrl>`, `[<command...>]`, `[-- <COMMAND>...]`)? */
export function helpTakesCommand(help) {
  return /mcp\s+add\b[^\n]*<\s*(?:command|cmd)/i.test(String(help || ''));
}

/** Pure: `{capable, missing}` for a harness's help text. `missing` lists OUR needs ('<command>' or a flag). */
export function helpSupports(harness, help, opts = {}) {
  const req = requiredFor(harness, opts);
  if (!req) return { capable: false, missing: ['no_vendor_cli'] };
  const missing = req.flags.filter((f) => !helpHasFlag(help, f));
  if (req.command && !helpTakesCommand(help)) missing.push('<command>');
  return { capable: missing.length === 0, missing };
}

/** The first x.y.z in a `--version` answer, or null. */
export function parseVersion(text) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(text || ''));
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null;
}

function run(exec, bin, argv, { env, timeoutMs }) {
  return new Promise((resolve) => {
    let child;
    try {
      child = exec(bin, argv, { shell: false, windowsHide: true, timeout: timeoutMs, env, maxBuffer: MAX_HELP * 4, killSignal: 'SIGKILL' }, (err, stdout, stderr) => {
        const text = `${String(stdout || '')}\n${String(stderr || '')}`.slice(0, MAX_HELP);
        resolve({ text, timedOut: !!(err && (err.killed || err.code === 'ETIMEDOUT')) });
      });
      if (child && child.stdin) { try { child.stdin.end(); } catch { /* closed */ } }
    } catch { resolve({ text: '', timedOut: false }); }
  });
}

const cache = new Map(); // key → {rec: {help, version}, until}
/**
 * Audit I F-4: an answer that TIMED OUT (a slow first start: a cold disk, a
 * Gatekeeper check) is kept only this long, then asked again — never pinned
 * as "cannot" until the app restarts. A complete answer is kept until the
 * binary changes (realpath + mtime + size).
 */
export const TIMEOUT_RETRY_MS = 60 * 1000;
/** TEST-ONLY. */
export function __clearCapabilityCache() { cache.clear(); }
export function __capabilityCacheSize() { return cache.size; }

function keyOf(real, io) {
  try { const st = io.lstat(real); return `${real}|${st.mtimeMs}|${st.size}`; } catch { return null; }
}

/**
 * Ask one binary. `{ok, bin, real, help, version}` or `{ok:false, reason}`.
 * `exec` is injectable (execFile's shape). Never throws.
 */
export async function probeBin(bin, { platform, io, exec = execFile, home = null, timeoutMs = PROBE_TIMEOUT_MS, now = Date.now } = {}) {
  const vet = vetBinary(bin, { platform, io });
  if (!vet.ok) return { ok: false, reason: vet.reason };
  const key = keyOf(vet.real, io);
  const hit = key ? cache.get(key) : null;
  if (hit && hit.until > now()) return { ok: true, bin: vet.bin, real: vet.real, ...hit.rec };
  const env = withPathDirs(vendorEnv(home, platform), [appNodeDir(), (platform === 'win32' ? path.win32 : path).dirname(vet.bin)], platform);
  const h = await run(exec, vet.bin, ['mcp', 'add', '--help'], { env, timeoutMs });
  const v = await run(exec, vet.bin, ['--version'], { env, timeoutMs });
  const rec = { help: h.timedOut ? '' : h.text, version: v.timedOut ? null : parseVersion(v.text) };
  if (key) cache.set(key, { rec, until: h.timedOut || v.timedOut ? now() + TIMEOUT_RETRY_MS : Infinity });
  return { ok: true, bin: vet.bin, real: vet.real, ...rec };
}

/**
 * Choose the binary for `harness` among `candidates` (absolute paths, in the
 * order PATH, then the bundled CLI; nulls ignored; the same realpath once).
 *   → { chosen: path|null, version, why: 'capability'|'only-one'|'none', tried: [{bin, version, capable, missing}] }
 * `why`: 'only-one' when exactly one runnable candidate existed and it is
 * capable; 'capability' when there was a choice (or the first runnable one
 * was passed over); 'none' when no candidate can run our argv.
 */
export async function chooseCapableBin(harness, { candidates = [], platform, io, exec, home = null, withEnv = false, timeoutMs, now } = {}) {
  const seen = new Set();
  const tried = [];
  for (const c of candidates) {
    if (typeof c !== 'string' || !c) continue;
    const p = await probeBin(c, { platform, io, exec, home, timeoutMs, ...(now ? { now } : {}) });
    if (!p.ok) continue;
    if (seen.has(p.real)) continue;
    seen.add(p.real);
    const s = helpSupports(harness, p.help, { withEnv });
    tried.push({ bin: p.bin, version: p.version, capable: s.capable, missing: s.missing });
  }
  const pick = tried.find((t) => t.capable) || null;
  if (!pick) return { chosen: null, version: null, why: 'none', tried };
  return { chosen: pick.bin, version: pick.version, why: tried.length === 1 ? 'only-one' : 'capability', tried };
}

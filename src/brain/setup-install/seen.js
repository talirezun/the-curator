/**
 * Setup installer — "does the agent harness itself see My Curator now?"
 * (v4.17.1, owner finding A2: never report a part as done unless the harness
 * sees it).
 *
 * ONE check for every MCP connection, whatever wrote it (a file merge, a TOML
 * append, the OpenCode writer, a vendor command), and whether the file was
 * CREATED, CHANGED or already right: the v4.17.0 Windows run said "changed 1
 * thing" for a file it had created because the created path skipped the
 * check. Here there is no such branch.
 *
 *   1. The harness's OWN reader, where one exists and a vetted binary is known
 *      (never a shell, argv only, the vendor env allow-list, 10 s):
 *        codex     `codex mcp get my-curator --json`  (transport.command/args)
 *        opencode  `opencode debug config [--standalone]`  — reads OpenCode's
 *                  config documents and starts no MCP server. (`mcp list`
 *                  starts every server and answers "No MCP servers
 *                  configured" to a fresh server's first question; it is
 *                  never used for this.)
 *   2. Otherwise a parse of the exact file(s) the harness loads, with the
 *      harness's own precedence (OpenCode: .jsonc over .json, servers over flat).
 *
 * `{seen: true|false, by: 'harness'|'file', reason?}`. `seen: null` only when
 * nothing could be read at all. A harness answer, when there is one, wins over
 * the file answer (it is the truth the person will meet).
 */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { P, readExact, decodeUtf8, hasBom } from './common.js';
import { readTomlServer, tomlEntryMatches } from './toml-append.js';
import { readVendorEntry, vendorEntryMatches, vetBinary, vendorEnv, withPathDirs, appNodeDir } from './vendor-cli.js';
import { readResolved, entryMatches as openCodeMatches, entriesIn, SERVER } from './opencode-write.js';
import { readJsonEntry } from './json-merge.js';
import { entryMatches as jsonEntryMatches } from '../mcp-install.js';
import { mcpEntryFor } from '../harness-adapters.js';

export const SEEN_TIMEOUT_MS = 10_000;

function run(exec, bin, argv, { env, timeoutMs, cwd }) {
  return new Promise((resolve) => {
    let child;
    try {
      child = exec(bin, argv, { shell: false, windowsHide: true, timeout: timeoutMs, env, cwd, maxBuffer: 8 * 1024 * 1024, killSignal: 'SIGKILL' }, (err, stdout) => {
        resolve({ ok: !err, code: err ? (typeof err.code === 'number' ? err.code : null) : 0, stdout: String(stdout || '') });
      });
      if (child && child.stdin) { try { child.stdin.end(); } catch { /* closed */ } }
    } catch { resolve({ ok: false, code: null, stdout: '' }); }
  });
}

/** The first JSON value in a command's output (logs before it are skipped). */
export function firstJson(text) {
  const s = String(text || '');
  for (let k = 0; k < s.length; k++) {
    if (s[k] !== '{' && s[k] !== '[') continue;
    // Only a value that starts a line counts (a log line may hold braces).
    if (k > 0 && s[k - 1] !== '\n') continue;
    try { return { ok: true, value: JSON.parse(s.slice(k)) }; } catch { /* try the next */ }
  }
  return { ok: false };
}

/**
 * OpenCode's `debug config` answer → the my-curator entry it resolves.
 *   2.x prints the config DOCUMENTS in load order: [{type:'document', path, info}, …]
 *   1.x prints the merged config: {mcp: {name: entry}}
 * `undefined` = not there; `null` = the answer could not be read.
 */
export function openCodeEntryFromDebug(value) {
  if (Array.isArray(value)) {
    let out;
    for (const d of value) {
      if (!d || d.type !== 'document' || !d.info || typeof d.info !== 'object') continue;
      const e = entriesIn(d.info);
      const here = e.servers !== undefined ? e.servers : e.flat;
      if (here !== undefined) out = here;
    }
    return out;
  }
  if (value && typeof value === 'object') {
    const e = entriesIn(value);
    return e.servers !== undefined ? e.servers : e.flat;
  }
  return null;
}

/** Ask a harness's own CLI. `{answered: true, entry}` or `{answered: false}`. */
async function askCli(harness, { bin, home, platform, io, exec = execFile, timeoutMs = SEEN_TIMEOUT_MS, version = null }) {
  if (!bin) return { answered: false };
  const vet = vetBinary(bin, { platform, io });
  if (!vet.ok) return { answered: false };
  const PP = platform === 'win32' ? path.win32 : path;
  const env = withPathDirs(vendorEnv(home, platform), [appNodeDir(), PP.dirname(vet.bin)], platform);
  if (harness === 'codex') {
    const r = await run(exec, vet.bin, ['mcp', 'get', SERVER, '--json'], { env, timeoutMs, cwd: home || undefined });
    if (!r.ok) {
      // "No MCP server named …" exits 1 with nothing on stdout: an answer (not there).
      return r.code === 1 && !r.stdout.trim() ? { answered: true, entry: undefined } : { answered: false };
    }
    const j = firstJson(r.stdout);
    if (!j.ok || !j.value || typeof j.value !== 'object') return { answered: false };
    const t = j.value.transport || {};
    if (j.value.enabled === false) return { answered: true, entry: null, disabled: true };
    return { answered: true, entry: { command: t.command, args: Array.isArray(t.args) ? t.args : [], env: t.env && typeof t.env === 'object' ? t.env : {} } };
  }
  if (harness === 'opencode') {
    const major = version ? Number(String(version).split('.')[0]) : null;
    const argv = ['debug', 'config', ...(major === null || major >= 2 ? ['--standalone'] : [])];
    let r = await run(exec, vet.bin, argv, { env, timeoutMs, cwd: home || undefined });
    // An older CLI without --standalone: once more without it.
    if (!r.ok && argv.includes('--standalone') && major === null) r = await run(exec, vet.bin, ['debug', 'config'], { env, timeoutMs, cwd: home || undefined });
    if (!r.ok) return { answered: false };
    const j = firstJson(r.stdout);
    if (!j.ok) return { answered: false };
    const entry = openCodeEntryFromDebug(j.value);
    return entry === null ? { answered: false } : { answered: true, entry };
  }
  return { answered: false };
}

/** The file answer for one harness. `{read: true, ok: bool}` or `{read: false}`. */
function byFile(harness, { file, launch, io, platform }) {
  if (harness === 'opencode') {
    const dir = P(platform, file).dirname(file);
    const r = readResolved(dir, { io, platform });
    if (r.state !== 'ok') return { read: false };
    return { read: true, ok: openCodeMatches(r.entry, launch) };
  }
  if (harness === 'codex') {
    const cur = readExact(file, io, { platform });
    if (cur.state === 'missing') return { read: true, ok: false };
    if (cur.state !== 'ok') return { read: false };
    const text = decodeUtf8(hasBom(cur.bytes) ? cur.bytes.subarray(3) : cur.bytes);
    if (text === null) return { read: false };
    const t = readTomlServer(text);
    return { read: true, ok: !!(t.found && t.entry && tomlEntryMatches(t.entry, launch)) };
  }
  if (harness === 'claude-code') {
    const r = readVendorEntry('claude-code', file, { io, platform });
    if (r.state === 'cant-read') return { read: false };
    return { read: true, ok: r.state === 'ok' && vendorEntryMatches('claude-code', r.entry, launch) };
  }
  // claude-desktop, antigravity (and any JSON mcpServers file)
  const r = readJsonEntry(file, 'mcpServers', io, platform);
  if (r.state === 'missing') return { read: true, ok: false };
  if (r.state !== 'ok') {
    // A 0-byte file (Antigravity on Windows) holds no entry: read, not there.
    const e = readExact(file, io, { platform });
    if (e.state === 'ok' && !decodeUtf8(e.bytes || Buffer.alloc(0))?.trim()) return { read: true, ok: false };
    return { read: false };
  }
  const planned = mcpEntryFor(harness, launch);
  if (!planned.ok || r.entry === undefined) return { read: true, ok: false };
  const want = launch.env && Object.keys(launch.env).length ? { ...planned.entry, env: { ...launch.env } } : planned.entry;
  return { read: true, ok: jsonEntryMatches(r.entry, want, false) };
}

function cliMatches(harness, entry, launch) {
  if (entry === undefined || entry === null) return false;
  if (harness === 'codex') return tomlEntryMatches(entry, launch);
  if (harness === 'opencode') return openCodeMatches(entry, launch);
  return false;
}

/**
 * Does `harness` see My Curator as planned? `file` is the file the plan wrote
 * (for OpenCode: either of its two files). `bins` = {codex, opencode} (absolute).
 */
export async function harnessSees(harness, { file, launch, io, platform, home, bins = {}, versions = {}, exec, timeoutMs } = {}) {
  if (!launch || typeof launch.command !== 'string' || typeof file !== 'string') return { seen: null, by: null };
  const f = byFile(harness, { file, launch, io, platform });
  const cli = await askCli(harness, { bin: bins[harness] || null, version: versions[harness] || null, home, platform, io, exec, timeoutMs });
  if (cli.answered) return { seen: cliMatches(harness, cli.entry, launch), by: 'harness', fileSeen: f.read ? f.ok : null };
  if (!f.read) return { seen: null, by: null };
  return { seen: f.ok, by: 'file' };
}

/**
 * v4.17.1 (A9): Claude Code's connection, for its two places, READ-ONLY.
 *   terminal  ~/.claude.json (the terminal and the IDE extensions): `'user'`
 *             when the top-level `mcpServers` names my-curator, `'project'`
 *             when only some project's `projects[<folder>].mcpServers` does
 *             (that connection works in that folder only), false when neither,
 *             null when the file cannot be read.
 *   codeTab   the Claude app's settings (`claude_desktop_config.json`): the
 *             Claude app's Code tab loads the chat's servers from there
 *             (code.claude.com/docs/en/desktop) — true / false / null.
 *   seen      true when either place has a working entry.
 * Never written: ~/.claude.json is Claude Code's own live state.
 */
export function claudeCodeTruth({ home, platform, io, launch, desktopFile = null }) {
  const PP = platform === 'win32' ? path.win32 : path;
  let terminal = null;
  if (home && launch) {
    const f = PP.join(home, '.claude.json');
    const r = readExact(f, io, { platform, maxBytes: 64 * 1024 * 1024 });
    if (r.state === 'missing') terminal = false;
    else if (r.state === 'ok') {
      let j = null;
      try { j = JSON.parse(decodeUtf8(hasBom(r.bytes) ? r.bytes.subarray(3) : r.bytes) || ''); } catch { j = null; }
      if (j && typeof j === 'object') {
        const named = (o) => !!(o && typeof o === 'object' && o.mcpServers && typeof o.mcpServers === 'object' && Object.hasOwn(o.mcpServers, SERVER));
        terminal = named(j) ? 'user'
          : (j.projects && typeof j.projects === 'object' && Object.values(j.projects).some(named)) ? 'project' : false;
      }
    }
  }
  let codeTab = null;
  if (desktopFile && launch) {
    const s = byFile('claude-desktop', { file: desktopFile, launch, io, platform });
    codeTab = s.read ? s.ok : null;
    // An entry that names us with another launch line still connects (it may be an older one).
    if (codeTab === false) {
      const r = readJsonEntry(desktopFile, 'mcpServers', io, platform);
      if (r.state === 'ok' && r.entry !== undefined) codeTab = true;
    }
  }
  const seen = terminal === 'user' || terminal === 'project' || codeTab === true ? true
    : terminal === null && codeTab === null ? null : false;
  return { seen, terminal, codeTab };
}

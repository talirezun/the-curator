/**
 * A STUB of S0's location module (src/brain/harness-locations.js, frozen
 * signature in S0-SIGNATURE.md) for the S1 installer suites — so they test the
 * installer's own logic against a table they control, on any branch.
 *
 * Same API: resolveLocation, resolveLocations, instructionNamesFor,
 * vendorAddArgv, vendorRemoveArgv, restartFor. Same refusal codes. Cells
 * mirror S0's table for the six harnesses (verified on macOS and Linux;
 * Windows verified only for Codex and the Claude app), and a suite may
 * override a cell with `makeLocations({overrides})`.
 */
import path from 'node:path';

const V = (base, segs, extra = {}) => ({ base, segs, verified: true, write: true, ...extra });
const U = (base, segs) => ({ base, segs, verified: false, write: false });
const all = (c) => ({ darwin: c, win32: c, linux: c });
const os3 = (d, w, l) => ({ darwin: d, win32: w, linux: l });

export const STUB_TABLE = {
  'claude-desktop': {
    mcp: os3([V('home', ['Library', 'Application Support', 'Claude', 'claude_desktop_config.json'])], [V('appdata', ['Claude', 'claude_desktop_config.json'])], [V('home', ['.config', 'Claude', 'claude_desktop_config.json'])]),
    skills: null,
    instructions: null,
    cli: null,
  },
  'claude-code': {
    mcp: os3([V('home', ['.claude.json'], { write: false })], [U('home', ['.claude.json'])], [V('home', ['.claude.json'], { write: false })]),
    skills: os3([V('home', ['.claude', 'skills'])], [U('home', ['.claude', 'skills'])], [V('home', ['.claude', 'skills'])]),
    instructions: { primary: 'CLAUDE.md', cap: null },
    cli: { bin: 'claude', add: { head: ['mcp', 'add', '--transport', 'stdio', '--scope', 'user'], env: '--env', envPlacement: 'after-name', dashdash: 'before-command' }, remove: { argv: ['mcp', 'remove', '--scope', 'user'], verified: true } },
  },
  codex: {
    mcp: all([V('codexHome', ['config.toml'])]),
    skills: os3([V('home', ['.agents', 'skills'])], [U('home', ['.agents', 'skills'])], [V('home', ['.agents', 'skills'])]),
    instructions: { primary: 'AGENTS.md', cap: 32 * 1024 },
    cli: { bin: 'codex', add: { head: ['mcp', 'add'], env: '--env', envPlacement: 'after-name', dashdash: 'before-command' }, remove: { argv: ['mcp', 'remove'], verified: false } },
  },
  antigravity: {
    mcp: os3([V('home', ['.gemini', 'config', 'mcp_config.json'])], [U('home', ['.gemini', 'config', 'mcp_config.json'])], [V('home', ['.gemini', 'config', 'mcp_config.json'])]),
    skills: os3([V('home', ['.gemini', 'config', 'skills'])], [U('home', ['.gemini', 'config', 'skills'])], [V('home', ['.gemini', 'config', 'skills'])]),
    instructions: { primary: 'AGENTS.md', cap: 24000 },
    cli: { bin: 'agy', add: { head: ['mcp', 'add'], env: '-e', envPlacement: 'before-name', dashdash: 'before-command' }, remove: { argv: ['mcp', 'remove'], verified: true } },
  },
  opencode: {
    mcp: os3([V('home', ['.config', 'opencode', 'opencode.json']), V('home', ['.config', 'opencode', 'opencode.jsonc'], { write: false, role: 'also-read' })], [U('home', ['.config', 'opencode', 'opencode.json'])], [V('home', ['.config', 'opencode', 'opencode.json'])]),
    skills: os3([V('home', ['.agents', 'skills'])], [U('home', ['.agents', 'skills'])], [V('home', ['.agents', 'skills'])]),
    instructions: { primary: 'AGENTS.md', cap: null },
    cli: { bin: 'opencode', add: { head: ['mcp', 'add', '--global'], env: '--env', envPlacement: 'before-name', dashdash: 'before-command' }, remove: null },
  },
  cursor: {
    mcp: os3([V('home', ['.cursor', 'mcp.json'])], [U('home', ['.cursor', 'mcp.json'])], [V('home', ['.cursor', 'mcp.json'])]),
    skills: os3([V('home', ['.agents', 'skills'])], [U('home', ['.agents', 'skills'])], [V('home', ['.agents', 'skills'])]),
    instructions: { primary: 'AGENTS.md', cap: null },
    cli: null,
  },
};

const refuse = (refusal) => Object.freeze({ ok: false, refusal, message: refusal });

function envGet(env, name, platform) {
  if (!env) return null;
  if (platform === 'win32') { const k = Object.keys(env).find((x) => x.toLowerCase() === name.toLowerCase()); return k ? env[k] : null; }
  return env[name] || null;
}

// Windows path rules for a Windows-looking home; a simulated win32 over a real
// POSIX scratch home keeps POSIX paths (as mcp-install.js pathFor does).
const WIN_RE = /^(?:[A-Za-z]:[\\/]|\\\\)/;
const pathOf = (platform, home) => (platform === 'win32' && WIN_RE.test(String(home || '')) ? path.win32 : path.posix);

function under(platform, home, p) {
  const P = pathOf(platform, home);
  const h = P.resolve(home); const r = P.resolve(p);
  const a = P === path.win32 ? h.toLowerCase() : h; const b = P === path.win32 ? r.toLowerCase() : r;
  return b !== a && b.startsWith(a + P.sep);
}

export function makeLocations({ table = STUB_TABLE, overrides = {} } = {}) {
  const t = { ...table, ...overrides };
  function resolveCell(c, { platform, home, env }) {
    const P = pathOf(platform, home);
    if (!home || !P.isAbsolute(home) || P.parse(P.resolve(home)).root === P.resolve(home)) return refuse('no_home');
    let base;
    if (c.base === 'home') base = home;
    else if (c.base === 'appdata' || c.base === 'localappdata') {
      if (platform !== 'win32') return refuse('no_location');
      const name = c.base === 'appdata' ? 'APPDATA' : 'LOCALAPPDATA';
      const v = envGet(env, name, platform);
      if (v && !under(platform, home, v)) return refuse('outside_home');
      base = v || P.join(home, 'AppData', c.base === 'appdata' ? 'Roaming' : 'Local');
    } else if (c.base === 'codexHome') {
      const v = envGet(env, 'CODEX_HOME', platform);
      if (v && !under(platform, home, v)) return refuse('outside_home');
      base = v || P.join(home, '.codex');
    } else return refuse('no_location');
    const abs = P.join(base, ...c.segs);
    const display = platform === 'win32' ? abs.replace(home, '%USERPROFILE%') : abs.replace(home, '~');
    return { ok: true, abs, display };
  }
  function resolveLocations(harness, part, opts = {}) {
    const row = t[harness];
    if (!row) return [refuse('unknown_harness')];
    const cells = row[part] && row[part][opts.platform];
    if (!cells || !cells.length) return [refuse('no_location')];
    return cells.map((c) => {
      const r = resolveCell(c, opts);
      if (!r.ok) return r;
      if (opts.forWrite && !c.verified) return { ...refuse('location_unverified'), display: r.display };
      if (opts.forWrite && !c.write) return { ...refuse('location_not_writable'), display: r.display };
      return Object.freeze({ ok: true, harness, part, os: opts.platform, abs: r.abs, display: r.display, verified: c.verified, write: c.write, role: c.role || 'primary', source: c.verified ? 'docs' : 'unverified' });
    });
  }
  return {
    resolveLocations,
    resolveLocation: (h, p, o) => resolveLocations(h, p, o)[0],
    instructionNamesFor: (h) => (t[h] && t[h].instructions) || null,
    vendorAddArgv(h, { name, command, args = [], env = null } = {}) {
      const cli = t[h] && t[h].cli;
      if (!cli) return refuse('no_vendor_cli');
      const pairs = env ? Object.entries(env).map(([k, v]) => `${k}=${v}`) : [];
      if (pairs.length && !cli.add.env) return refuse('cli_env_unverified');
      const envArgs = pairs.flatMap((p) => [cli.add.env, p]);
      const argv = [...cli.add.head];
      if (cli.add.envPlacement === 'before-name') argv.push(...envArgs);
      if (cli.add.dashdash === 'before-name') argv.push('--');
      argv.push(name);
      if (cli.add.envPlacement === 'after-name') argv.push(...envArgs);
      if (cli.add.dashdash === 'before-command') argv.push('--');
      argv.push(command, ...args.map(String));
      return { ok: true, bin: cli.bin, argv, verified: true };
    },
    vendorRemoveArgv(h, { name } = {}) {
      const cli = t[h] && t[h].cli;
      if (!cli || !cli.remove || !cli.remove.verified) return refuse('cli_remove_unverified');
      return { ok: true, bin: cli.bin, argv: [...cli.remove.argv, name], verified: true };
    },
    restartFor: (h) => ({ words: `Restart ${h}.`, documented: false }),
  };
}

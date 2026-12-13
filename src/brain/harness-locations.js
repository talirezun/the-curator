/**
 * Where each agent harness keeps its files, per operating system — and the ONE
 * resolver that turns a table cell into an absolute path.
 *
 * PURE. No Node builtin is imported and no process global is read: the target
 * platform, the home folder and the environment are all INJECTED, so a view may
 * import this file (the pages are served as raw ESM) and every OS's cells can
 * be tested on any CI host. Path rules for both families are implemented here
 * (`normalizeAbs`); `scripts/test-harness-locations.js` checks every result
 * against Node's own `path.win32` / `path.posix`.
 *
 * THE RULE THAT MATTERS: a cell carries a `source`. `verified` is true ONLY for
 * `docs | source | observed`. A cell whose location is not verified for that OS
 * is `source: 'unverified'`, `write: false`: it can be shown, never written
 * (`location_unverified`). The data is transcribed from the Setup design pass's
 * LOCATIONS.md (fetched 2026-12-10); `scripts/fixtures/harness-locations.json`
 * is a hand-kept mirror of which cells that research verified, and the suite
 * asserts the two agree. Never add a path the research does not verify — an
 * unverified Windows cell stays unverified until the owner's Windows check
 * records it.
 *
 * `harness-adapters.js` keeps its own `H()` templates (joined with `/`, never
 * exercised on Windows) for READING and detection. Every WRITE target comes
 * from here.
 */

export const PLATFORMS = Object.freeze(['darwin', 'win32', 'linux']);
export const PARTS = Object.freeze(['mcp', 'skills', 'instructions']);
export const VERIFIED_SOURCES = Object.freeze(['docs', 'source', 'observed']);

/** Source ids → the page the research read (LOCATIONS.md, fetched 2026-12-10). */
export const SOURCES = Object.freeze({
  S1: 'https://code.claude.com/docs/en/mcp',
  S2: 'https://code.claude.com/docs/en/skills',
  S3: 'https://code.claude.com/docs/en/memory',
  S4: 'https://modelcontextprotocol.io/docs/develop/connect-local-servers',
  S5: 'https://code.claude.com/docs/en/desktop',
  S6: 'https://support.claude.com/en/articles/12512180-use-skills-in-claude',
  S8: 'https://learn.chatgpt.com/docs/extend/mcp',
  S9: 'https://raw.githubusercontent.com/openai/codex/main/codex-rs/utils/home-dir/src/lib.rs',
  S10: 'https://learn.chatgpt.com/docs/build-skills',
  S11: 'https://learn.chatgpt.com/docs/agent-configuration/agents-md',
  S12: 'https://antigravity.google/docs/mcp',
  S14: 'https://antigravity.google/docs/skills',
  S15: 'https://antigravity.google/docs/rules',
  S16: 'https://opencode.ai/docs/mcp-servers/',
  S17: 'https://opencode.ai/docs/config/',
  S19: 'https://opencode.ai/docs/skills/',
  S20: 'https://opencode.ai/docs/rules/',
  S21: 'https://docs.grok.com/build/agents-window/mcp',
  S22: 'https://docs.grok.com/build/agents-window/skills',
  S23: 'https://docs.grok.com/build/agents-window/rules',
  // Real `--help` text, read on the owner's machines on 2026-12-11 (the URL is the vendor's
  // reference page; the cell's note and `helpText` name the exact version read).
  S24: 'https://code.claude.com/docs/en/cli-reference',
  S25: 'https://opencode.ai/docs/cli/',
});

const DATE = '2026-12-10';
/** Cells re-read on the owner's Windows PC (and the CLIs' real help text) on this date. */
const WIN_DATE = '2026-12-11';
const WIN_NOTE = 'Folder confirmed on a real Windows 11 PC (owner check, 2026-12-11); layout from the docs.';
/** v4.17.1: the owner's second Windows report (WINDOWS-REPORT-2026-12-13.md, read-only check of v4.17.0). */
const WIN2_DATE = '2026-12-13';
const WIN2_NOTE = 'Observed on a real Windows 11 PC (owner report, 2026-12-13);';

// ─────────────────────────────────────────────────────────────────────────
// Cells
// ─────────────────────────────────────────────────────────────────────────

const frozen = (o) => Object.freeze(o);
/**
 * One location. base: home | appdata | localappdata | xdgConfig | codexHome | project.
 * `write` defaults to "verified"; pass `write: false` for a verified cell the
 * installer must reach another way (a vendor command) or never touch.
 */
function cell(base, segments, source, sourceRef, extra = {}) {
  const verified = VERIFIED_SOURCES.includes(source);
  return frozen({
    base, segments: frozen(segments), source, sourceRef, verifiedOn: DATE,
    role: 'primary', ...extra,
    write: verified && extra.write !== false,
  });
}
const home = (segs, source, ref, extra) => cell('home', segs, source, ref, extra);
const proj = (segs, source, ref, extra) => cell('project', segs, source, ref, extra);
const un = (base, segs, ref, extra) => cell(base, segs, 'unverified', ref, { ...extra, write: false });
const also = (c, note) => frozen({ ...c, role: 'also-read', write: false, ...(note ? { note } : {}) });
/** The same cells on every OS (docs give one `~` form). */
const allOs = (cells) => frozen({ darwin: frozen(cells), win32: frozen(cells), linux: frozen(cells) });
const osMap = (darwin, win32, linux) => frozen({ darwin: frozen(darwin), win32: frozen(win32), linux: frozen(linux) });

const NONE = frozen([]);

// ─────────────────────────────────────────────────────────────────────────
// THE TABLE: LOCATIONS[harness] = { label, mcp, skills, instructions, cli, restart }
// ─────────────────────────────────────────────────────────────────────────

const CLAUDE_DESKTOP = frozen({
  label: 'Claude app (chat)',
  mcp: frozen({
    format: 'json', serversKey: 'mcpServers',
    user: osMap(
      [home(['Library', 'Application Support', 'Claude', 'claude_desktop_config.json'], 'docs', 'S4')],
      // The documented path. MSIX/packaged installs may use another folder that the
      // public docs do not name: mcp-install.js `resolveWinClaude` picks among them.
      [cell('appdata', ['Claude', 'claude_desktop_config.json'], 'docs', 'S4', { note: 'MSIX installs may differ; see resolveWinClaude in mcp-install.js.' })],
      [home(['.config', 'Claude', 'claude_desktop_config.json'], 'docs', 'S4')],
    ),
    project: NONE,
  }),
  // Not file-based for chat: a ZIP upload (S6). Local Code-tab sessions also read ~/.claude/skills (S5).
  skills: frozen({ upload: true, user: allOs([]), project: NONE }),
  instructions: frozen({ user: allOs([]), project: frozen({ names: frozen([]), primary: null, cap: null }) }),
  cli: null,
  restart: frozen({ words: 'Quit the Claude app fully, then open it.', documented: true, how: 'quit-and-reopen', sourceRef: 'S4' }),
});

const CLAUDE_CODE = frozen({
  label: 'Claude Code',
  mcp: frozen({
    format: 'json', serversKey: 'mcpServers',
    // ~/.claude.json is Claude Code's live app state, rewritten by the running app,
    // with local-scope entries nested under projects["<path>"]: it is READ, and
    // connected only through `claude mcp add` (write:false on every OS).
    user: osMap(
      [home(['.claude.json'], 'docs', 'S1', { write: false, note: 'App-managed state; connect with the vendor command, never a file write.' })],
      [home(['.claude.json'], 'observed', 'S1', { write: false, verifiedOn: WIN_DATE, note: 'The file exists at %USERPROFILE%\\.claude.json on a real Windows 11 PC (owner check, 2026-12-11). App-managed state; connect with the vendor command, never a file write.' })],
      [home(['.claude.json'], 'docs', 'S1', { write: false, note: 'App-managed state; connect with the vendor command, never a file write.' })],
    ),
    project: frozen([proj(['.mcp.json'], 'docs', 'S1')]),
  }),
  skills: frozen({
    user: osMap(
      [home(['.claude', 'skills'], 'docs', 'S2')],
      [home(['.claude', 'skills'], 'observed', 'S2', { verifiedOn: WIN_DATE, note: `${WIN_NOTE} The skills folder itself is created on write.` })],
      [home(['.claude', 'skills'], 'docs', 'S2')],
    ),
    project: frozen([proj(['.claude', 'skills'], 'docs', 'S2')]),
  }),
  instructions: frozen({
    user: osMap(
      [home(['.claude', 'CLAUDE.md'], 'docs', 'S3')],
      [un('home', ['.claude', 'CLAUDE.md'], 'S3', { note: 'The user file path form on Windows is not verified.' })],
      [home(['.claude', 'CLAUDE.md'], 'docs', 'S3')],
    ),
    // AGENTS.md is read only when there is NO CLAUDE.md in cwd or above (S3).
    project: frozen({ names: frozen(['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']), primary: 'CLAUDE.md', cap: null, fallback: 'AGENTS.md', sourceRef: 'S3' }),
  }),
  cli: frozen({
    bin: 'claude', sourceRef: 'S24', verified: true, helpText: 'claude 2.1.345, 2026-12-11',
    // Real help: `claude mcp add [options] <name> <commandOrUrl> [args...]`. -e/--env is VARIADIC
    // (<env...>): placed before the name it swallows the name, so it goes AFTER the name:
    //   claude mcp add --transport stdio --scope user <name> --env K=V -- <cmd> [args...]
    add: frozen({ head: ['mcp', 'add', '--transport', 'stdio', '--scope', 'user'], env: '--env', envPlacement: 'after-name', dashdash: 'before-command' }),
    remove: frozen({ argv: ['mcp', 'remove', '--scope', 'user'], verified: true }),
  }),
  restart: frozen({ words: 'Start a new Claude Code session.', documented: false, how: 'new-session', sourceRef: 'S1' }),
});

const CODEX = frozen({
  label: 'Codex',
  mcp: frozen({
    format: 'toml', serversKey: 'mcp_servers',
    // CODEX_HOME overrides; default = home + ".codex", no Windows-specific branch (S9).
    user: allOs([cell('codexHome', ['config.toml'], 'source', 'S9')]),
    project: frozen([proj(['.codex', 'config.toml'], 'docs', 'S8', { note: 'Trusted projects only.' })]),
  }),
  skills: frozen({
    user: osMap(
      [home(['.agents', 'skills'], 'docs', 'S10')],
      // v4.17.1 (A5): the doc's $HOME is the home folder Codex resolves (S9: no Windows branch,
      // %USERPROFILE%); the same folder Codex, OpenCode and Cursor share. Codex's own
      // %USERPROFILE%\.codex\skills holds its bundled .system skills only (owner report 2026-12-13).
      [home(['.agents', 'skills'], 'docs', 'S10', { verifiedOn: WIN2_DATE, note: `$HOME/.agents/skills (S10) with $HOME = %USERPROFILE% (S9). ${WIN2_NOTE} %USERPROFILE%\\.codex exists; the skills folder is created on write.` })],
      [home(['.agents', 'skills'], 'docs', 'S10')],
    ),
    project: frozen([proj(['.agents', 'skills'], 'docs', 'S10')]),
  }),
  instructions: frozen({
    user: allOs([cell('codexHome', ['AGENTS.md'], 'docs', 'S11', { note: 'AGENTS.override.md in the same folder wins when non-empty.' })]),
    project: frozen({ names: frozen(['AGENTS.md']), primary: 'AGENTS.md', cap: 32 * 1024, override: 'AGENTS.override.md', sourceRef: 'S11' }),
  }),
  cli: frozen({
    bin: 'codex', sourceRef: 'S8', verified: true,
    // codex mcp add <name> [--env K=V ...] -- <cmd> [args...]
    add: frozen({ head: ['mcp', 'add'], env: '--env', envPlacement: 'after-name', dashdash: 'before-command' }),
    // `remove` is not on the docs page; the code cites codex rust-v0.166.0 source.
    remove: frozen({ argv: ['mcp', 'remove'], verified: false }),
  }),
  restart: frozen({ words: 'Restart Codex (the app has a Restart button; the IDE extension, Restart extension).', documented: true, how: 'restart-app', sourceRef: 'S8' }),
});

const ANTIGRAVITY = frozen({
  label: 'Antigravity',
  mcp: frozen({
    format: 'json', serversKey: 'mcpServers',
    user: osMap(
      [
        home(['.gemini', 'config', 'mcp_config.json'], 'docs', 'S12'),
        // Observed on the maintainer's Mac, not in the docs: read-only.
        home(['.gemini', 'antigravity', 'mcp_config.json'], 'observed', 'S12', { role: 'also-read', write: false }),
        home(['.gemini', 'antigravity-ide', 'mcp_config.json'], 'observed', 'S12', { role: 'also-read', write: false }),
      ],
      // v4.17.1 (A6): Antigravity 2.40 creates this file on Windows — 0 bytes until a server is
      // added (read as empty, never an error). No `agy` command ships on Windows, so it is merged directly.
      [home(['.gemini', 'config', 'mcp_config.json'], 'observed', 'S12', { verifiedOn: WIN2_DATE, note: `${WIN2_NOTE} Antigravity 2.40 created %USERPROFILE%\\.gemini\\config\\mcp_config.json (0 bytes = empty).` })],
      [home(['.gemini', 'config', 'mcp_config.json'], 'docs', 'S12')],
    ),
    project: frozen([proj(['.agents', 'mcp_config.json'], 'docs', 'S12')]),
  }),
  skills: frozen({
    user: osMap(
      [
        home(['.gemini', 'config', 'skills'], 'docs', 'S14'),
        also(home(['.gemini', 'skills'], 'docs', 'S14'), 'CLI only.'),
        also(home(['.gemini', 'antigravity-cli', 'skills'], 'docs', 'S14'), 'CLI only.'),
      ],
      [home(['.gemini', 'config', 'skills'], 'observed', 'S14', { verifiedOn: WIN2_DATE, note: `${WIN2_NOTE} Antigravity's %USERPROFILE%\\.gemini\\config folder exists; layout from the docs (S14). The skills folder is created on write.` })],
      [
        home(['.gemini', 'config', 'skills'], 'docs', 'S14'),
        also(home(['.gemini', 'skills'], 'docs', 'S14'), 'CLI only.'),
        also(home(['.gemini', 'antigravity-cli', 'skills'], 'docs', 'S14'), 'CLI only.'),
      ],
    ),
    project: frozen([proj(['.agents', 'skills'], 'docs', 'S14')]),
  }),
  instructions: frozen({
    user: osMap(
      [home(['.gemini', 'AGENTS.md'], 'docs', 'S15')],
      [un('home', ['.gemini', 'AGENTS.md'], 'S15', { note: '~ forms only; the Windows form is not verified.' })],
      [home(['.gemini', 'AGENTS.md'], 'docs', 'S15')],
    ),
    project: frozen({ names: frozen(['AGENTS.md', 'GEMINI.md']), primary: 'AGENTS.md', cap: 24000, sourceRef: 'S15' }),
  }),
  cli: frozen({
    bin: 'agy', sourceRef: 'S12', verified: true,
    // Docs: agy mcp add [flags] <name> <commandOrUrl> [args...] — flags first, then the name, then
    // `--` before the command: agy mcp add -e K=V <name> -- <cmd> [args...]
    add: frozen({ head: ['mcp', 'add'], env: '-e', envPlacement: 'before-name', dashdash: 'before-command' }),
    remove: frozen({ argv: ['mcp', 'remove'], verified: true }),
  }),
  restart: frozen({ words: 'Restart Antigravity (in the CLI, /mcp reloads the config).', documented: false, how: 'restart-app', sourceRef: 'S12' }),
});

const OPENCODE = frozen({
  label: 'OpenCode',
  mcp: frozen({
    // v4.17.1 (A1–A3): written DIRECTLY (setup-install/opencode-write.js), never through
    // `opencode mcp add`. Docs (S16, read 2026-12-13): `mcp.servers.<name>`; OpenCode 2.4.2 and
    // 1.19.2 (real CLIs, sandbox HOME, 2026-12-13) load BOTH files below and merge them, .jsonc
    // last (it wins); inside a file `servers` wins over the deprecated flat `mcp.<name>`.
    // $XDG_CONFIG_HOME moves the folder (S17; observed with 2.4.2).
    format: 'jsonc', serversKey: 'mcp.servers', legacyServersKey: 'mcp',
    user: osMap(
      [cell('xdgConfig', ['opencode', 'opencode.json'], 'docs', 'S17'), also(cell('xdgConfig', ['opencode', 'opencode.jsonc'], 'docs', 'S17'), 'Comments allowed; merged after opencode.json (it wins).')],
      [cell('xdgConfig', ['opencode', 'opencode.json'], 'observed', 'S17', { verifiedOn: WIN2_DATE, note: `${WIN2_NOTE} OpenCode's %USERPROFILE%\\.config\\opencode folder exists (desktop app 2.2.5); no config file until one is written.` }), also(cell('xdgConfig', ['opencode', 'opencode.jsonc'], 'docs', 'S17'), 'Comments allowed; merged after opencode.json (it wins).')],
      [cell('xdgConfig', ['opencode', 'opencode.json'], 'docs', 'S17'), also(cell('xdgConfig', ['opencode', 'opencode.jsonc'], 'docs', 'S17'), 'Comments allowed; merged after opencode.json (it wins).')],
    ),
    project: frozen([proj(['opencode.json'], 'docs', 'S17'), also(proj(['opencode.jsonc'], 'docs', 'S17')), also(proj(['.opencode', 'opencode.json'], 'docs', 'S17'))]),
  }),
  skills: frozen({
    // ~/.agents/skills is read by OpenCode "for compatibility" (S19); its own folder is also verified.
    user: osMap(
      [home(['.agents', 'skills'], 'docs', 'S19'), also(home(['.config', 'opencode', 'skills'], 'docs', 'S19')), also(home(['.claude', 'skills'], 'docs', 'S19'))],
      // v4.17.1 (A5): S19's `~` is the home folder; OpenCode's own %USERPROFILE%\.config\opencode exists on Windows.
      [home(['.agents', 'skills'], 'docs', 'S19', { verifiedOn: WIN2_DATE, note: `~/.agents/skills (S19, "global compatibility"), ~ = %USERPROFILE%. ${WIN2_NOTE} %USERPROFILE%\\.config\\opencode exists.` }), also(home(['.config', 'opencode', 'skills'], 'docs', 'S19')), also(home(['.claude', 'skills'], 'docs', 'S19'))],
      [home(['.agents', 'skills'], 'docs', 'S19'), also(home(['.config', 'opencode', 'skills'], 'docs', 'S19')), also(home(['.claude', 'skills'], 'docs', 'S19'))],
    ),
    project: frozen([proj(['.agents', 'skills'], 'docs', 'S19'), also(proj(['.opencode', 'skills'], 'docs', 'S19')), also(proj(['.claude', 'skills'], 'docs', 'S19'))]),
  }),
  instructions: frozen({
    user: osMap(
      [home(['.config', 'opencode', 'AGENTS.md'], 'docs', 'S20')],
      [home(['.config', 'opencode', 'AGENTS.md'], 'observed', 'S20', { verifiedOn: WIN_DATE, note: `${WIN_NOTE} Global rules file.` })],
      [home(['.config', 'opencode', 'AGENTS.md'], 'docs', 'S20')],
    ),
    // A directory without AGENTS.md reads CLAUDE.md; AGENTS.md wins in the same directory.
    project: frozen({ names: frozen(['AGENTS.md', 'CLAUDE.md']), primary: 'AGENTS.md', cap: null, sourceRef: 'S20' }),
  }),
  cli: frozen({
    bin: 'opencode', sourceRef: 'S25', verified: true, helpText: 'opencode-cli 2.2.5, 2026-12-11',
    // Real help: `opencode mcp add [flags] <name> [<command...>]`, flags --env key=value and --global
    // (the global file; without it, the project file): opencode mcp add --global --env K=V <name> -- <cmd> [args]
    // The help lists list / add / auth / logout: there is no remove, so remove stays null.
    add: frozen({ head: ['mcp', 'add', '--global'], env: '--env', envPlacement: 'before-name', dashdash: 'before-command' }),
    remove: null,
  }),
  restart: frozen({ words: 'Restart OpenCode.', documented: false, how: 'unstated', sourceRef: 'S17' }),
});

const CURSOR = frozen({
  label: 'Cursor',
  mcp: frozen({
    format: 'json', serversKey: 'mcpServers',
    user: osMap(
      [home(['.cursor', 'mcp.json'], 'docs', 'S21')],
      [un('home', ['.cursor', 'mcp.json'], 'S21', { note: 'The Windows path is not covered by the docs (they use ${userHome}).' })],
      [home(['.cursor', 'mcp.json'], 'docs', 'S21')],
    ),
    project: frozen([proj(['.cursor', 'mcp.json'], 'docs', 'S21')]),
  }),
  skills: frozen({
    user: osMap(
      [home(['.agents', 'skills'], 'docs', 'S22'), also(home(['.cursor', 'skills'], 'docs', 'S22'), 'Read by one surface only.')],
      [un('home', ['.agents', 'skills'], 'S22', { note: 'Not covered for Windows.' })],
      [home(['.agents', 'skills'], 'docs', 'S22'), also(home(['.cursor', 'skills'], 'docs', 'S22'), 'Read by one surface only.')],
    ),
    project: frozen([proj(['.agents', 'skills'], 'docs', 'S22'), also(proj(['.cursor', 'skills'], 'docs', 'S22'))]),
  }),
  instructions: frozen({
    // User rules are set in the UI, not a file.
    user: allOs([]),
    project: frozen({ names: frozen(['AGENTS.md']), primary: 'AGENTS.md', cap: null, sourceRef: 'S23' }),
  }),
  cli: null,
  restart: frozen({ words: 'Restart Cursor.', documented: false, how: 'unstated', sourceRef: 'S21' }),
});

export const LOCATIONS = frozen({
  'claude-desktop': CLAUDE_DESKTOP,
  'claude-code': CLAUDE_CODE,
  codex: CODEX,
  antigravity: ANTIGRAVITY,
  opencode: OPENCODE,
  cursor: CURSOR,
});
export const HARNESS_IDS = Object.freeze(Object.keys(LOCATIONS));

// ─────────────────────────────────────────────────────────────────────────
// Path rules, per TARGET platform (no node:path)
// ─────────────────────────────────────────────────────────────────────────

const isWin = (platform) => platform === 'win32';
const sepOf = (platform) => (isWin(platform) ? '\\' : '/');

/**
 * Normalise an ABSOLUTE path of the target platform: collapse `.`, `..` and
 * repeated separators, drop a trailing separator, use that platform's own
 * separator. Returns `{abs, root, rest[]}` or null when not absolute.
 * Windows: `C:\x`, `C:/x` and UNC `\\server\share\x` (drive letters keep their case).
 */
export function normalizeAbs(platform, p) {
  if (typeof p !== 'string' || !p || p.includes('\0')) return null;
  if (isWin(platform)) {
    const s = p.replace(/\//g, '\\');
    let root; let tail;
    let m = /^([A-Za-z]:)\\(.*)$/.exec(s);
    if (m) { root = `${m[1]}\\`; tail = m[2]; } else {
      m = /^\\\\([^\\]+)\\([^\\]+)(?:\\(.*))?$/.exec(s);
      if (!m) return null;
      root = `\\\\${m[1]}\\${m[2]}\\`; tail = m[3] || '';
    }
    const rest = [];
    for (const part of tail.split('\\')) {
      if (!part || part === '.') continue;
      if (part === '..') { rest.pop(); continue; }
      rest.push(part);
    }
    return { root, rest, abs: root + rest.join('\\') };
  }
  if (!p.startsWith('/')) return null;
  const rest = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { rest.pop(); continue; }
    rest.push(part);
  }
  return { root: '/', rest, abs: `/${rest.join('/')}` };
}

/** Is `child` strictly inside `parent`? Case-insensitive on Windows. */
function strictlyUnder(platform, parent, child) {
  const fold = (x) => (isWin(platform) ? x.toLowerCase() : x);
  if (fold(parent.root) !== fold(child.root)) return false;
  if (child.rest.length <= parent.rest.length) return false;
  return parent.rest.every((seg, i) => fold(seg) === fold(child.rest[i]));
}

const SEGMENT_OK = (s) => typeof s === 'string' && s !== '' && s !== '.' && s !== '..' && !/[\\/\0]/.test(s);

/** Environment lookup: Windows variable names are case-insensitive. */
function envGet(env, name, platform) {
  if (!env || typeof env !== 'object') return '';
  if (typeof env[name] === 'string' && env[name]) return env[name];
  if (isWin(platform)) {
    const k = Object.keys(env).find((x) => x.toUpperCase() === name.toUpperCase());
    if (k && typeof env[k] === 'string') return env[k];
  }
  return '';
}

const refuse = (refusal, message, extra = {}) => frozen({ ok: false, refusal, message, ...extra });

const BASE_ENV = frozen({ appdata: 'APPDATA', localappdata: 'LOCALAPPDATA', xdgConfig: 'XDG_CONFIG_HOME', codexHome: 'CODEX_HOME' });
const WIN_DISPLAY = frozen({ home: '%USERPROFILE%', appdata: '%APPDATA%', localappdata: '%LOCALAPPDATA%' });

/**
 * Resolve ONE raw cell. `opts` = {platform, home, env, project}. Returns
 * `{ok:true, abs, display, derived?}` or a refusal. Used by `resolveLocation`;
 * exported so a test can drive a synthetic cell (an XDG or CODEX_HOME case).
 */
export function resolveCell(c, opts = {}) {
  const platform = opts.platform;
  if (!PLATFORMS.includes(platform)) return refuse('platform_unsupported', `Unknown platform "${platform}".`);
  const sep = sepOf(platform);
  if (!c.segments.every(SEGMENT_OK)) return refuse('outside_home', 'A location segment is not a plain folder or file name.');
  const tail = c.segments.join(sep);

  if (c.base === 'project') {
    const proj = normalizeAbs(platform, opts.project);
    if (!proj) return refuse('no_project', 'This location needs the project folder as an absolute path.');
    return frozen({ ok: true, abs: proj.abs + (proj.rest.length ? sep : '') + tail, display: c.segments.join('/') });
  }

  const h = normalizeAbs(platform, opts.home);
  if (!h || h.rest.length === 0) return refuse('no_home', 'The home folder is missing, relative, or a drive root.');
  const underHome = (n) => strictlyUnder(platform, h, n);
  const homeDisplay = isWin(platform) ? WIN_DISPLAY.home : '~';
  const join = (b) => b + sep + tail;
  const disp = (prefix, rest) => (rest ? `${prefix}${sep}${rest}` : prefix);
  const shown = (prefix) => disp(prefix, tail);

  if (c.base === 'home') {
    return frozen({ ok: true, abs: join(h.abs), display: isWin(platform) ? shown(homeDisplay) : `~/${tail}` });
  }

  // A redirecting variable that is SET must sit inside home: never silently ignored.
  const fromEnv = (name) => {
    const raw = envGet(opts.env, name, platform);
    if (!raw) return { set: false };
    const n = normalizeAbs(platform, raw);
    if (!n || !underHome(n)) return { set: true, bad: true };
    return { set: true, n };
  };
  const bad = (name) => refuse('outside_home', `${name} is not inside your home folder, so The Curator will not write there.`);

  if (c.base === 'appdata' || c.base === 'localappdata') {
    if (!isWin(platform)) return refuse('no_location', 'This location exists only on Windows.');
    const name = BASE_ENV[c.base];
    const e = fromEnv(name);
    if (e.bad) return bad(`%${name}%`);
    const derived = !e.set;
    const baseAbs = e.set ? e.n.abs : `${h.abs}\\AppData\\${c.base === 'appdata' ? 'Roaming' : 'Local'}`;
    return frozen({ ok: true, abs: join(baseAbs), display: shown(WIN_DISPLAY[c.base]), ...(derived ? { derived: true } : {}) });
  }
  if (c.base === 'xdgConfig') {
    const e = fromEnv('XDG_CONFIG_HOME');
    if (e.bad) return bad('XDG_CONFIG_HOME');
    const baseAbs = e.set ? e.n.abs : `${h.abs}${sep}.config`;
    return frozen({ ok: true, abs: join(baseAbs), display: e.set ? join(baseAbs) : (isWin(platform) ? shown(`${homeDisplay}${sep}.config`) : `~/.config/${tail}`) });
  }
  if (c.base === 'codexHome') {
    const e = fromEnv('CODEX_HOME');
    if (e.bad) return bad('CODEX_HOME');
    const baseAbs = e.set ? e.n.abs : `${h.abs}${sep}.codex`;
    return frozen({ ok: true, abs: join(baseAbs), display: e.set ? '$CODEX_HOME' + sep + tail : (isWin(platform) ? shown(`${homeDisplay}${sep}.codex`) : `~/.codex/${tail}`) });
  }
  return refuse('unknown_part', `Unknown base "${c.base}".`);
}

// ─────────────────────────────────────────────────────────────────────────
// The resolver
// ─────────────────────────────────────────────────────────────────────────

function cellsFor(h, part, scope, platform) {
  const sec = LOCATIONS[h][part];
  if (part === 'instructions' && scope === 'project') return null; // names, not cells
  const src = scope === 'project' ? sec.project : sec.user[platform];
  return src || NONE;
}

function toResolved(h, part, scope, platform, c, r, forWrite) {
  const verified = VERIFIED_SOURCES.includes(c.source);
  const meta = LOCATIONS[h][part];
  const base = {
    harness: h, part, scope, os: platform, verified, write: c.write, role: c.role,
    source: c.source, sourceRef: c.sourceRef, sourceUrl: SOURCES[c.sourceRef] || null, verifiedOn: c.verifiedOn,
  };
  if (!r.ok) return frozen({ ...r, cell: frozen({ source: c.source, sourceRef: c.sourceRef }) });
  if (forWrite && !verified) {
    return refuse('location_unverified', `Where ${LOCATIONS[h].label} keeps this on ${platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : 'Linux'} is not verified, so The Curator does not write it.`,
      { cell: frozen({ source: c.source, sourceRef: c.sourceRef }), display: r.display });
  }
  if (forWrite && !c.write) {
    return refuse('location_not_writable', `${LOCATIONS[h].label}'s file at ${r.display} is not written by The Curator directly; it is reached another way.`,
      { cell: frozen({ source: c.source, sourceRef: c.sourceRef }), display: r.display });
  }
  return frozen({
    ok: true, ...base, abs: r.abs, display: r.display, ...(r.derived ? { derived: true } : {}),
    ...(c.note ? { note: c.note } : {}),
    ...(part === 'mcp' ? { format: meta.format, serversKey: meta.serversKey } : {}),
    ...(part === 'skills' ? { format: 'dir' } : {}),
    ...(part === 'instructions' ? { format: 'markdown' } : {}),
  });
}

/** Every cell of (harness, part, scope) for the platform, primary first. */
export function resolveLocations(harness, part, opts = {}) {
  if (!LOCATIONS[harness]) return [refuse('unknown_harness', `No locations are recorded for "${harness}".`)];
  if (!PARTS.includes(part)) return [refuse('unknown_part', `Unknown part "${part}".`)];
  const platform = opts.platform;
  if (!PLATFORMS.includes(platform)) return [refuse('platform_unsupported', `Unknown platform "${platform}".`)];
  const scope = opts.scope === 'project' ? 'project' : 'user';
  if (part === 'instructions' && scope === 'project') {
    const sp = LOCATIONS[harness].instructions.project;
    if (!sp.names.length) return [refuse('no_location', `${LOCATIONS[harness].label} reads no instruction file from a project.`)];
    const proj = normalizeAbs(platform, opts.project);
    if (!proj) return [refuse('no_project', 'This location needs the project folder as an absolute path.')];
    const sep = sepOf(platform);
    const out = sp.names.map((n) => {
      const isPrimary = n === sp.primary;
      const c = cell('project', n.split('/'), 'docs', sp.sourceRef, { role: isPrimary ? 'primary' : 'also-read', write: isPrimary });
      const r = frozen({ ok: true, abs: proj.abs + (proj.rest.length ? sep : '') + n.split('/').join(sep), display: n });
      return toResolved(harness, part, scope, platform, c, r, !!opts.forWrite);
    });
    return out.sort((a, b) => (b.role === 'primary') - (a.role === 'primary'));
  }
  const cells = cellsFor(harness, part, scope, platform);
  if (!cells.length) {
    const why = part === 'skills' && LOCATIONS[harness].skills.upload ? 'The Claude app takes skills by upload, not from a folder.'
      : `${LOCATIONS[harness].label} has no file for this.`;
    return [refuse('no_location', why)];
  }
  return cells.map((c) => toResolved(harness, part, scope, platform, c, resolveCell(c, opts), !!opts.forWrite));
}

/**
 * The one location a caller wants: the primary cell, resolved. With
 * `forWrite: true` a cell that may not be written is a refusal
 * (`location_unverified` / `location_not_writable`).
 */
export function resolveLocation(harness, part, opts = {}) {
  return resolveLocations(harness, part, opts)[0];
}

/** Project instruction names for a harness: {names, primary, cap, override?, fallback?}. */
export function instructionNamesFor(harness) {
  return LOCATIONS[harness]?.instructions.project || null;
}

// ─────────────────────────────────────────────────────────────────────────
// Vendor commands (argv form for execFile; never a shell string)
// ─────────────────────────────────────────────────────────────────────────

const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function vendorAddArgv(harness, { name, command, args = [], env = null } = {}) {
  const cli = LOCATIONS[harness]?.cli;
  if (!cli || !cli.verified) return frozen({ ok: false, refusal: 'no_vendor_cli', message: `No verified command adds a server to ${LOCATIONS[harness]?.label || harness}.` });
  if (typeof name !== 'string' || !name || typeof command !== 'string' || !command) {
    return frozen({ ok: false, refusal: 'no_vendor_cli', message: 'A name and a command are needed.' });
  }
  const pairs = env && typeof env === 'object' ? Object.entries(env).filter(([k]) => ENV_NAME.test(k)).map(([k, v]) => `${k}=${String(v)}`) : [];
  if (pairs.length && !cli.add.env) {
    return frozen({ ok: false, refusal: 'cli_env_unverified', message: `${LOCATIONS[harness].label}'s command has no documented way to set environment variables.` });
  }
  const envArgs = pairs.flatMap((p) => [cli.add.env, p]);
  const cmd = [command, ...args.map(String)];
  const argv = [...cli.add.head];
  if (cli.add.envPlacement === 'before-name') argv.push(...envArgs);
  if (cli.add.dashdash === 'before-name') argv.push('--');
  argv.push(name);
  if (cli.add.envPlacement === 'after-name') argv.push(...envArgs);
  if (cli.add.dashdash === 'before-command') argv.push('--');
  argv.push(...cmd);
  return frozen({ ok: true, bin: cli.bin, argv: frozen(argv), verified: true, sourceRef: cli.sourceRef });
}

export function vendorRemoveArgv(harness, { name } = {}) {
  const cli = LOCATIONS[harness]?.cli;
  if (!cli || !cli.remove || !cli.remove.verified) {
    return frozen({ ok: false, refusal: 'cli_remove_unverified', message: `A remove command for ${LOCATIONS[harness]?.label || harness} is not verified.` });
  }
  if (typeof name !== 'string' || !name) return frozen({ ok: false, refusal: 'no_vendor_cli', message: 'A name is needed.' });
  return frozen({ ok: true, bin: cli.bin, argv: frozen([...cli.remove.argv, name]), verified: true, sourceRef: cli.sourceRef });
}

/** What the person must do after a write: words, whether the vendor documents it, and the kind. */
export function restartFor(harness) {
  return LOCATIONS[harness]?.restart || null;
}

// ─────────────────────────────────────────────────────────────────────────
// The Claude app's per-computer Desktop Extension (.mcpb) — v4.17.0, A14
// ─────────────────────────────────────────────────────────────────────────

/**
 * THE SWITCH (contract §4.4, §9.1): the extension path is built and tested,
 * but OFF on every OS until the owner's Mac mini tests 1 and 2 pass. Turning
 * it on for an OS is a DATA change here (one value), never a code change.
 * While off, the Claude app's chat is connected with its settings entry and
 * "Quit Claude and connect"; `/extension/*` answer `extension_unverified`.
 */
export const EXTENSION_SUPPORTED = Object.freeze({ darwin: false, win32: false, linux: false });

/**
 * The owner's own test switch: `CURATOR_SETUP_EXTENSION=1` in the app's
 * environment (the caller INJECTS env; this file reads no process global)
 * turns the path on for macOS / Windows on THIS computer only (never Linux:
 * there is no official Claude app).
 */
export function extensionSupported(platform, env = null) {
  if (platform !== 'darwin' && platform !== 'win32') return false;
  if (EXTENSION_SUPPORTED[platform] === true) return true;
  return !!(env && env.CURATOR_SETUP_EXTENSION === '1');
}

/**
 * Where the Claude app keeps installed extensions (read-only, for "installed").
 * macOS: observed (Claude.app 19.9903.1, the 2026-12-12 proof). Windows:
 * UNVERIFIED → null (installed then reads null, never a guess).
 */
export function claudeExtensionsDir(platform, home) {
  if (platform === 'darwin' && typeof home === 'string' && home.startsWith('/')) return `${home.replace(/\/+$/, '')}/Library/Application Support/Claude/Claude Extensions`;
  return null;
}

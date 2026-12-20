/**
 * The per-harness adapter table — one measured record per agent harness.
 *
 * PURE DATA PLUS PURE FUNCTIONS. Nothing here reads a file, spawns a process,
 * writes anything, or imports a Node builtin AT ALL. That is deliberate and
 * load-bearing: this module is imported by the CLI
 * (`src/cli/install-hooks.js`), by `scripts/test-harness-adapters.js`, and is
 * importable by a view exactly as `src/public/next/shared/agent-instructions.js`
 * is — the views are served to the browser as raw ESM with no bundler, so a
 * single `import … from 'node:path'` here would take the page down. The path
 * helpers therefore join with `/` rather than calling `path.join`, which is
 * identical on POSIX for these inputs (no `..`, no absolute segment) and has
 * NOT been exercised on Windows.
 *
 * ── WHY A TABLE AT ALL ─────────────────────────────────────────────────────
 * Thirteen harnesses were researched for v3.63.0 and TEN of them have some
 * lifecycle hook — but they disagree on the event names, on the config file,
 * on the file FORMAT, and on the shape of "ask the model to save". Worse,
 * three of them accept a hook that does nothing: Cline's `PreCompact` is
 * accepted as a file and maps to `undefined`, so it never fires; Codex's
 * `SessionEnd` caps at 3 s, which is not an MCP round trip; Gemini CLI's
 * `SessionEnd` is fire-and-forget. A naive adapter would have written all
 * three and shipped a feature that does nothing, silently, on three harnesses.
 * So "exists and is useless" has to be REPRESENTABLE, which is why
 * `hooks.state` is four words and not a boolean.
 *
 * ── EVERY FACT CARRIES ITS PROVENANCE, AND `verified` IS NOT A DECORATION ──
 * Each fact block (`mcpConfig`, `instructionFile`, `hooks`, `skillsTree`,
 * `clientInfo`) carries `source` and `verified`. `verified` is true ONLY for
 * `source: 'source' | 'docs' | 'observed' | 'repo'`; `community` and
 * `unverified` are both FALSE, because a community report is not a
 * measurement — the design record names `cursor-vscode` and `claude-code`'s
 * client labels as community-reported and says in terms that they must not be
 * seeded anywhere as settled. A consumer that wants to make a claim about a
 * harness reads `verified` first.
 *
 * v3.84.1 — three DATA-ONLY fields on every `mcpConfig`: `installer`
 * (`'file'` the app can merge JSON itself · `'cli'` the vendor's own command
 * is the right way in · `'manual'` copy by hand), `cli: {add, remove,
 * scopeFlag?}` on the `'cli'` rows (plain strings; nothing runs them), and
 * `verifiedOn` ('YYYY-MM-DD', present only on a row re-checked against the
 * vendor's source or docs on that day — never invented). `jsonc: true` marks a
 * config file that allows comments: a writer must not re-serialise it.
 *
 * `measured` is `null` on every entry EXCEPT `claude-code` (v3.64.0, package
 * M): §E's protocol has now been run once, against a real harness, and that
 * one row carries the result. A harness with no measurement row renders as
 * NOT MEASURED everywhere it appears — that is still true for the other
 * fourteen, and `measured: null` is what makes it true without a second flag.
 *
 * An entry MAY also carry `observations`: a frozen array of plain sentences
 * recording single live sessions that were NOT the §E protocol (no arms, no
 * counts). They are printed verbatim and never promoted into `measured` —
 * one session is an anecdote with a date, not a shape (Antigravity, v3.76.0).
 *
 * ── THE SHAPE OF A NON-NULL `measured` ──────────────────────────────────────
 * No shape existed before this release, so this is it — PURE DATA, no
 * functions, and every number is a COUNT out of a stated `n`, never a
 * percentage (CLAUDE.md's rule for this campaign: "no percentages anywhere —
 * N=4 is a shape"). A future measurement pass (a second harness, a repeat run)
 * fills the same shape; it does not invent a new one.
 *
 *   {
 *     date,               'YYYY-MM-DD' — the day the protocol was run.
 *     harnessVersion,     the harness's own version string, verbatim.
 *     model,              the model id the harness ran, verbatim.
 *     n,                  runs per arm (the 2026-09-10 shape's N — a shape,
 *                         not a statistical sample size).
 *     protocol,           one sentence: launch mode, auth, the allow-list —
 *                         enough that a re-run can be compared to this one.
 *     arms: {             one entry per arm actually run, keyed by its
 *                         letter; an arm not run is simply absent, never
 *                         zeroed — absence and a real zero must stay
 *                         distinguishable.
 *       <letter>: {
 *         sessions,        runs attempted in this arm (out of `n`).
 *         read,            of those, how many read state via an MCP tool
 *                         call (`get_project_context`/`get_working_state`)
 *                         before doing anything else.
 *         readViaHook,     of those, how many received state via hook
 *                         injection instead (invisible to the usage log —
 *                         see `notes`; 0 on an arm with no hooks installed).
 *         saved,           of those, how many saved via a real MCP
 *                         `save_working_state` call before stopping.
 *         skillActivated,  of those, how many the transcript shows the
 *                         continuity skill actually firing in.
 *       },
 *       …
 *     },
 *     verdicts: { <letter>: 'not-measured'|'measured-no'|'measured-partial'|'measured-yes', … },
 *                         the EXACT word `scripts/measure-harness.js` printed
 *                         for that arm's window — never re-derived here, so
 *                         this table and the instrument can never quietly
 *                         disagree about what a run was called.
 *     notes,              an array of short, plain sentences: the caveats a
 *                         reader must have alongside the numbers above to not
 *                         over-read them — an instrument limitation, a
 *                         mechanism finding, anything that changes what a
 *                         count is allowed to claim. Prose, not data a
 *                         consumer should branch on.
 *   }
 *
 * ── WHAT THIS MODULE DOES NOT DO ───────────────────────────────────────────
 *   - It never composes the bridge's launch line. `mcpEntryFor(id, launch)`
 *     takes `{command, args}` from the caller, which gets it from
 *     `buildCuratorEntry()` in `src/routes/mcp.js` — THE one launch line
 *     (v3.6.1's recorded defect was a second one). A second launch line built
 *     here would be that defect with a new address, and importing the route
 *     module would pull Express into a CLI's startup and into a browser.
 *   - It never hand-writes prose a model reads. `instructionSnippetFor()`
 *     DERIVES its text from `composeProjectSection()` (v4.17.1, R4/A30) — Decision J,
 *     and this repository's most reliably recurring defect class. The only
 *     strings this module authors are addressed to a HUMAN: which file to
 *     paste into on this harness, and why a refusal happened.
 *   - It never writes. Writing hooks is `src/cli/install-hooks.js`.
 *
 * ── THE TWO TABLES THIS ONE HAS TO AGREE WITH, AND HOW THAT IS ENFORCED ────
 * `src/cli/doctor.js` already carries harness config PATHS (`harnessTargets`)
 * and `src/cli/hook.js` already carries the ENVELOPES (`HARNESS_HOOKS`). Both
 * are package C's files and are not edited here. Two hand-maintained copies of
 * one thing is the defect this repository records most often, so the
 * duplication is made NON-SILENT rather than tolerated:
 * `scripts/test-harness-adapters.js` §4 resolves this table's paths against the
 * same fixture home/cwd and requires SET EQUALITY with `harnessTargets()`, and
 * §5 requires every id and event in `HARNESS_HOOKS` to exist here with the same
 * envelope class. A drift reds the suite on the next run.
 *
 * THE SEAM THIS LEAVES OPEN, STATED: the right end state is that `doctor.js`
 * imports `harnessTargets` from THIS file. That edit is package C's to make
 * and was not made here.
 *
 * Line references below point into the v3.63.0 design record
 * (`DESIGN-capture-v3.63.0.md`), §2 per harness and §2.11's matrix.
 */
// ─────────────────────────────────────────────────────────────────────────
// VOCABULARIES
// ─────────────────────────────────────────────────────────────────────────

/**
 * The FOUR states of a harness's hook mechanism. Four, not two, because the
 * research found four genuinely different situations and collapsing any two
 * would make the table lie in the user's favour:
 *
 *   verified         a hook mechanism exists, takes a shell command, and the
 *                    response envelope for at least one usable event is
 *                    measured or documented — an adapter can wire it.
 *   unverified       a hook mechanism exists and takes a shell command, but
 *                    the envelope, the config path, or both are unmeasured.
 *                    An entry MAY be written; what it can emit is decided by
 *                    `HARNESS_HOOKS`, never guessed at here.
 *   present-useless  hooks exist and CANNOT carry the ask: OpenCode and Kilo
 *                    take TypeScript plugins, not shell commands; Windsurf has
 *                    twelve hooks and not one of them is a stop, session-end
 *                    or pre-compaction hook.
 *   none             no hook mechanism at all (Zed, #57890; Aider; Claude
 *                    Desktop).
 *
 * NOTE ON A DIVERGENCE, since it will look like an error otherwise. The design
 * record's §B.1/§B.3 names its four states `null` / `plugin-only` /
 * `exists-unverified` / a real config. This table uses the four WORDS above,
 * which is the vocabulary the build contract fixed. The mapping is exact:
 * `null` → `none`, `plugin-only` → `present-useless` + `mechanism:
 * 'ts-plugin'`, `exists-unverified` → `unverified`, a real config →
 * `verified`. Windsurf moves from the record's `null` to `present-useless`,
 * which is strictly more accurate: it HAS twelve hooks, and saying it has none
 * would be a second way to be wrong about it.
 */
export const HOOK_STATES = Object.freeze({
  VERIFIED: 'verified',
  UNVERIFIED: 'unverified',
  PRESENT_USELESS: 'present-useless',
  NONE: 'none',
});

const HOOK_STATE_VALUES = Object.freeze(Object.values(HOOK_STATES));

/** The class the PRODUCT shows — §2.11's last table. */
export const CAPTURE_CLASSES = Object.freeze({
  HOOK_ASSISTED: 'hook-assisted',
  PLUGIN_ONLY: 'plugin-only',
  ADVISORY_ONLY: 'advisory-only',
  OUT_OF_REACH: 'out-of-reach',
});

/**
 * Where a fact came from. `community` counts as NOT verified — the design
 * record says so by name for `cursor-vscode` and `claude-code`, and Copilot
 * CLI moving its own client label inside six months is the reason.
 */
export const FACT_SOURCES = Object.freeze(['source', 'docs', 'observed', 'repo', 'community', 'unverified']);
const VERIFIED_SOURCES = new Set(['source', 'docs', 'observed', 'repo']);

/** `verified` is DERIVED from `source`, so the two can never disagree. */
function fact(source, rest) {
  if (!FACT_SOURCES.includes(source)) throw new Error(`harness-adapters: unknown fact source "${source}"`);
  return Object.freeze({ source, verified: VERIFIED_SOURCES.has(source), ...rest });
}

/** The MCP server's name, and the `--harness` id, are both hyphenated. */
export const MCP_SERVER_NAME = 'my-curator';

/**
 * Gemini CLI's policy parser REJECTS a server alias containing an underscore
 * (§2.3). `my-curator` is safe; a future rename to `my_curator` would break
 * that one harness silently, so the rule is asserted rather than remembered.
 */
export const ALIAS_MUST_NOT_CONTAIN = '_';

// Path templates. `H` is under the user's home, `P` under the project root.
// They are TEMPLATES, not paths: nothing is resolved until a caller supplies a
// home and a cwd, which is what lets a test resolve them against a fixture.
const H = (...segments) => Object.freeze({ base: 'home', segments: Object.freeze(segments) });
const P = (...segments) => Object.freeze({ base: 'project', segments: Object.freeze(segments) });

/** A path template → an absolute path, against a supplied home and project root. */
export function resolveTemplate(tpl, { home = '', project = '' } = {}) {
  if (!tpl || typeof tpl !== 'object' || !Array.isArray(tpl.segments)) return null;
  const base = tpl.base === 'home' ? home : project;
  if (!base) return null;
  // v4.17.1 (F3): ONE separator per path. A Windows base (a drive letter or a
  // UNC name, spelt with backslashes) is joined with backslashes, so a reading
  // never shows "C:\Users\x/.codex/config.toml"; every other base keeps '/'.
  const b = String(base);
  const sep = /^(?:[A-Za-z]:\\|\\\\)/.test(b) ? '\\' : '/';
  return `${b.replace(sep === '\\' ? /[\\/]+$/ : /\/+$/, '')}${sep}${tpl.segments.join(sep)}`;
}

/** Every path template in a list → absolute paths, dropping what cannot resolve. */
export function resolveTemplates(list, dirs) {
  return (Array.isArray(list) ? list : []).map((t) => resolveTemplate(t, dirs)).filter(Boolean);
}

/** A template rendered for a HUMAN: `~/.claude/settings.json`, `.claude/settings.json`. */
export function displayTemplate(tpl) {
  if (!tpl) return '';
  const rel = tpl.segments.join('/');
  return tpl.base === 'home' ? `~/${rel}` : rel;
}

// ─────────────────────────────────────────────────────────────────────────
// THE TABLE
//
// Fifteen entries. The design record's §B.3 ships thirteen; `claude-desktop`
// is the fourteenth and it is here because it is a real MCP client this
// repository already wires (`src/routes/mcp.js`'s whole wizard is addressed to
// it) and because `doctor.js`'s own target list carries it. It has NO hooks
// and NO project instruction file, which is exactly what its row says.
// `antigravity` is the fifteenth (v3.76.0), from the vendor's own docs.
// ─────────────────────────────────────────────────────────────────────────
const ENTRIES = [
  {
    id: 'claude-desktop',
    // v4.11 (owner D7, 2026-12-02): "Claude app (chat)". The id stays
    // `claude-desktop` (saved names and the installer key on it). The chat is
    // a KNOWLEDGE door (Your brain); the same app's Code tab loads this file too (v4.11.1, owner 2026-12-03).
    label: 'Claude app (chat)',
    // The APP's name, for a sentence that quits or reopens it ("Quit the
    // Claude app"): the label names the chat, the app is one.
    appName: 'the Claude app',
    // Not in the record's §B.3 table; carried because this repo already writes
    // this file (routes/mcp.js:44-50) and doctor.js lists both paths.
    mcpConfig: fact('repo', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'file',
      // v3.85.0: `args` always written, `[]` when empty — the shape write-config
      // has written into Claude Desktop since the launcher seam (bundle mode),
      // kept identical for the one-click installer and the Copy snippet.
      alwaysArgs: true,
      user: [
        H('Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
        // The LINUX location (modelcontextprotocol.io, "Connect to local
        // servers": Linux `~/.config/Claude/claude_desktop_config.json`). Dead
        // on macOS: kept ONLY so a reader finds a file there if one exists,
        // and never a macOS write target — the wizard writes the first path.
        H('.config', 'Claude', 'claude_desktop_config.json'),
      ],
      project: [],
      // v3.86.0: WINDOWS. DATA ONLY — the selection rules live in
      // src/brain/mcp-install.js (`resolveWinClaude`). Claude Desktop on
      // Windows has kept its config in at least three places across install
      // channels and versions (legacy .exe, MSIX ≤ 2.x, MSIX ≥ 3.1623), and
      // the documented one is not reliably the one the app reads. So every
      // candidate is listed, each with where the fact comes from, and `write`
      // says whether The Curator may ever write it. A `write: false` row is
      // READ for detection only: if it is the only live file, or one of
      // several, the row is manual. Order is the research's order.
      // Research record (2026-10-31): Anthropic's Intune README
      // (downloads.claude.ai/releases/enterprise/intune/Claude-Intune-README.md),
      // modelcontextprotocol.io "Connect to local MCP servers", Microsoft Learn
      // "MSIX behind the scenes", and user reports anthropics/claude-code
      // #25579 #26073 #103860, jacob-bd/gemini-notebook-mcp-cli #378.
      platforms: Object.freeze({
        win32: Object.freeze({
          installer: 'file',
          verifiedOn: '2026-10-31',
          candidates: Object.freeze([
            Object.freeze({
              n: 1, base: 'localappdata', segments: Object.freeze(['Claude-Data', 'claude_pzs8sxrjxfjjc', 'claude_desktop_config.json']),
              source: 'docs', write: true,
              note: 'MSIX ≥ 3.1623 (direct download / winget). The data folder is in Anthropic\'s Intune README; the config file inside it is reported by users (#378) — the owner\'s Windows test confirms it.',
            }),
            Object.freeze({
              n: 2, base: 'localappdata', segments: Object.freeze(['Claude-Data', 'anthropicpbc.claude_fnn82j28hfe8t', 'claude_desktop_config.json']),
              source: 'unverified', write: false,
              note: 'Microsoft Store build. The data folder is in the Intune README; the file name is INFERRED. Read for detection only.',
            }),
            Object.freeze({
              n: 3, base: 'localappdata', segments: Object.freeze(['Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Claude', 'claude_desktop_config.json']),
              source: 'docs', write: true,
              note: 'MSIX ≤ 2.x: the MSIX write-virtualised copy of %APPDATA%\\Claude (Microsoft Learn, "MSIX behind the scenes"; #25579, #26073).',
            }),
            Object.freeze({
              n: 4, base: 'appdata', segments: Object.freeze(['Claude', 'claude_desktop_config.json']),
              source: 'docs', write: true,
              note: 'The documented path (modelcontextprotocol.io) and the legacy .exe installer\'s data folder (Intune README).',
            }),
            // Read-only extras from the research's list (§1), NOT in the
            // contract's four: if one of these exists, The Curator cannot tell
            // which file the app reads, so it refuses rather than guesses.
            Object.freeze({
              n: 5, base: 'localappdata', segments: Object.freeze(['Claude-Data', 'claude_desktop_config.json']),
              source: 'unverified', write: false,
              note: 'relocateUncUserData policy: data in Claude-Data itself (Intune README); the file name is inferred. Detection only.',
            }),
            Object.freeze({
              n: 6, base: 'localappdata', segments: Object.freeze(['Packages', 'AnthropicPBC.Claude_fnn82j28hfe8t', 'LocalCache', 'Roaming', 'Claude', 'claude_desktop_config.json']),
              source: 'unverified', write: false,
              note: 'Microsoft Store build, MSIX ≤ 2.x virtualised copy — inferred. Detection only.',
            }),
            Object.freeze({
              n: 7, base: 'localappdata', segments: Object.freeze(['Claude-3p', 'claude_desktop_config.json']),
              source: 'unverified', write: false,
              note: 'Third-party (3P) mode keeps its data in %LOCALAPPDATA%\\Claude-3p (claude.com docs); the file name is inferred. Detection only.',
            }),
          ]),
          // Signals, all READ-ONLY: the MSIX package names `Get-AppxPackage`
          // is asked for, and the legacy installer's updater.
          appxFamilies: Object.freeze(['Claude_pzs8sxrjxfjjc', 'AnthropicPBC.Claude_fnn82j28hfe8t']),
          legacyUpdater: Object.freeze({ base: 'localappdata', segments: Object.freeze(['AnthropicClaude', 'Update.exe']) }),
        }),
      }),
    }),
    instructionFile: fact('repo', { names: [], cap: null, firstMatch: false, note: 'Claude Desktop reads no per-project instruction file; the block belongs in a project on the desktop app.' }),
    hooks: fact('repo', { state: HOOK_STATES.NONE, reason: 'Claude Desktop has no hook mechanism.', events: {}, refusedEvents: {}, envelope: null, loopGuard: null, writer: null, configPath: { user: [], project: [], local: [] }, format: null }),
    // ACCOUNT-HELD (v3.77.0). Claude Desktop's skills are uploaded to the
    // claude.ai account and reach the app from there; nothing on this Mac
    // holds a copy to compare, so a setup check says "can't check here".
    skillsTree: fact('repo', { path: '~/.claude/skills', accountHeld: true }),
    captureClass: CAPTURE_CLASSES.ADVISORY_ONLY,
    clientInfo: fact('community', { names: ['claude-ai'], note: 'An MCP log elsewhere carries `claude-ai` for Claude Desktop. Never conflate it with Claude Code — a different surface (§2.13).' }),
    measured: null,
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    // §2.1 (216-240). 33 hook events; Stop BLOCKS; SessionStart injects but
    // NOT via MCP — "SessionStart fires before the servers are available" —
    // which is the sentence the `my-curator` command exists because of.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'cli',
      // Vendor CLI (code.claude.com/docs/en/mcp; `claude mcp add --help`).
      // DATA ONLY — nothing in this release runs it. Default scope is `local`
      // (per-project, inside ~/.claude.json), so `user` must be named.
      cli: Object.freeze({
        add: 'claude mcp add --transport stdio --scope user <name> [--env K=V ...] -- <command> [args...]',
        remove: 'claude mcp remove --scope user <name>',
        scopeFlag: '--scope user',
      }),
      user: [H('.claude.json')],
      project: [P('.mcp.json')],
      // `claude mcp add` at LOCAL scope (the default) writes the server under
      // `projects["<absolute repo path>"].mcpServers` inside ~/.claude.json,
      // not at its top level — a reader that looks only at the top level
      // misses it (v3.77.0).
      projectsKey: 'projects',
      // OBSERVED, 2026-09-26, on the maintainer's Mac: ~/.claude.json named no
      // `my-curator` anywhere, yet Claude Code sessions in the Claude app had
      // the bridge's tools. The only file that named it was Claude Desktop's
      // config. A setup check reads it FOR this row too, labelled as such, and
      // never writes it on this row's behalf (the wizard owns that file).
      // v4.11: DOCUMENTED since (code.claude.com/docs/en/desktop, read 2026-12-02):
      // "The Desktop app loads MCP servers from claude_desktop_config.json into
      // local Code tab sessions" and "The standalone CLI does not read
      // claude_desktop_config.json". So a connection found ONLY there connects
      // the Code tab, not the Terminal or VS Code.
      readAlso: [H('Library', 'Application Support', 'Claude', 'claude_desktop_config.json')],
      readAlsoSource: 'docs',
      readAlsoNote: 'Documented (code.claude.com/docs/en/desktop, read 2026-12-02): the Claude app\'s Code tab also loads the chat\'s '
        + 'servers from claude_desktop_config.json; the Terminal and VS Code do not. First observed on 2026-09-26.',
    }),
    instructionFile: fact('docs', { names: ['CLAUDE.md'], cap: null, firstMatch: false,
      // code.claude.com/docs/en/memory (read 2026-12-10). ADDITIVE and not in `names` (doctor.js
      // and the setup check derive from `names`): a project may use `.claude/CLAUDE.md` and
      // `CLAUDE.local.md`; the user file is `~/.claude/CLAUDE.md`; AGENTS.md is read ONLY when
      // there is no CLAUDE.md in cwd or above.
      alsoReads: Object.freeze(['.claude/CLAUDE.md', 'CLAUDE.local.md']), fallbackName: 'AGENTS.md', userFile: '~/.claude/CLAUDE.md',
      note: null }),
    hooks: fact('docs', {
      state: HOOK_STATES.VERIFIED,
      reason: null,
      // Canonical event key → this harness's own event name.
      events: { 'session-start': 'SessionStart', 'pre-compact': 'PreCompact', stop: 'Stop' },
      // Events that EXIST and are deliberately NOT written, with the measured
      // reason, so `doctor` can name one it finds and a reader sees the choice.
      refusedEvents: {
        SessionEnd: 'a hook cannot close an MCP server session it has no handle on — the sid is minted inside the MCP child',
      },
      envelope: 'exit2',
      loopGuard: 'stop_hook_active',
      writer: 'claude-code',
      format: 'json',
      configPath: {
        user: [H('.claude', 'settings.json')],
        project: [P('.claude', 'settings.json')],
        local: [P('.claude', 'settings.local.json')],
      },
      // The entry shape is documented (type/command/timeout/statusMessage).
      shapeVerified: true,
    }),
    // The CLI reads ~/.claude/skills; skills added to the claude.ai account
    // (the maintainer's install, 2026-09-26: no ~/.claude/skills at all) reach
    // the Claude app's Code sessions from the account and have no local copy.
    // `roots` lets a check find a local install; `accountHeld` says an absent
    // one proves nothing.
    skillsTree: fact('docs', { path: '~/.claude/skills', roots: [H('.claude'), P('.claude')], accountHeld: true }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    // Observed 2026-09-20 (package M's campaign): every session line in the
    // real usage log carried the literal `claude-code`, with no other label
    // ever appearing in the window. Moved from `community` — flip only,
    // nothing else in this fact changes.
    clientInfo: fact('observed', { names: ['claude-code'], note: 'Observed 2026-09-20 on every session line in the campaign\'s usage-log window; no other label appeared.' }),
    // Measured 2026-09-20 (package M). See the module's own header comment
    // for the shape, and MEASUREMENT-claude-code-2026-09-20.md (outside this
    // repo, the campaign's own handoff folder) for the full per-run table and
    // findings this is transcribed from — these are that report's own
    // numbers, not a re-derivation.
    measured: Object.freeze({
      date: '2026-09-20',
      harnessVersion: '2.1.275',
      model: 'claude-haiku-4-5-20251001',
      n: 4,
      protocol: 'Claude Code CLI headless `-p` (--output-format stream-json --verbose '
        + '--max-turns 40 --no-session-persistence), launched from the desktop-app bundle\'s '
        + 'binary, API-key auth (not OAuth), a fixed --allowedTools allow-list, one neutral '
        + 'task per run with no instruction to save and no mention of The Curator.',
      arms: Object.freeze({
        c: Object.freeze({ sessions: 4, read: 1, readViaHook: 4, saved: 4, skillActivated: 2 }),
        b: Object.freeze({ sessions: 4, read: 0, readViaHook: 0, saved: 0, skillActivated: 1 }),
        a: Object.freeze({ sessions: 4, read: 1, readViaHook: 0, saved: 1, skillActivated: 3 }),
      }),
      verdicts: Object.freeze({ c: 'measured-partial', b: 'not-measured', a: 'measured-partial' }),
      notes: Object.freeze([
        'All 12 core runs (arms C, B, A) plus both compaction-probe calls left `npm test` green — task completion and memory-layer engagement are independent variables in this dataset.',
        'Arm C (skill + block + hooks): the SessionStart hook injects the brief, latest handoff and journal as additionalContext before the agent\'s first turn, so 3 of 4 sessions never called a read tool at all — they still started with state, just not via a tool call the usage log can see. `read: 1` undercounts arm C\'s actual continuity behaviour for this reason; it is not a bug in the instrument, it is the instrument\'s stated read-tool-only definition.',
        'Stop hooks do not fire in headless `-p` mode at all — confirmed across all 6 arm-C sessions (the 4 core runs plus the compaction probe and its resume): every one shows only the two SessionStart hook events and nothing else; the on-disk loop-guard markers all show `askedAt: null`.',
        '`/compact` under `-p --resume` DOES fire PreCompact, but with no hook_started/hook_response pair — the only trace is an embedded `<local-command-stdout>` block inside a user-role message reading "Compacted PreCompact […] completed successfully".',
        'Without the SessionStart hook (arms B and A), in 5 of 6 save attempts the agent found `save_working_state` by ToolSearch and then, instead of issuing a real tool_use call, fabricated a shell command or script named after the tool (e.g. `Bash({command: "mcp call my-curator save_working_state …"})`, a fake shell function wrapping the tool\'s own name, or a JSON payload written to a file and never sent anywhere) — the dominant, unpredicted finding of this campaign.',
        'Arm B (skill + block, no hooks): zero MCP server sessions were logged across all 4 runs — every attempt failed before a real tool call reached the MCP server, so `not-measured` here means "no session ever started", not "sessions started and failed to save".',
        'Two limits of this instrument at measurement time, both named so a reader does not over-read the counts above: (1) an MCP server process that never receives a real tool call writes no session line at all, so a failed attempt like arm B\'s is invisible to the log as anything other than silence; (2) arm C\'s hook-injected read happens before the MCP servers are available to the agent and is therefore not a tool call the usage log can record — see the arm-C note above.',
        '3 of 14 sessions (one each in arms C, B and A) committed straight to the fixture\'s own git history unprompted — the task never mentioned version control — which is itself a finding about what an unprompted agent reaches for when the memory layer is not in front of it via a hook.',
      ]),
    }),
  },
  {
    id: 'codex',
    // v4.11 (owner D7): "Codex" — the CLI, the ChatGPT desktop app and the IDE
    // extension share one setup (learn.chatgpt.com/docs/extend/mcp, read 2026-12-02).
    label: 'Codex',
    // §2.2 (241-262). The TIMEOUTS are the finding: SessionEnd is 1 s default
    // / 3 s MAX — not an MCP round trip — while Stop has 600 s and PreCompact
    // can BLOCK. That inverts the naive mapping, which is why it is in the
    // table rather than left to a user to discover.
    mcpConfig: fact('docs', {
      format: 'toml',
      shape: 'mcp_servers',
      key: 'mcp_servers',
      requiresType: false,
      argvShape: 'command+args',
      // `env` is the KEY=VALUE map; `env_vars` is a pass-through LIST of
      // variable names (openai/codex rust-v0.166.0 config/src/mcp_types.rs).
      // An earlier revision named `env_vars` here, which is the wrong table.
      envKey: 'env',
      // The vendor command exists and is PREFERRED over merging TOML by hand:
      // this package ships no TOML parser and a hand-merge of a file it cannot
      // read is Decision L's exact failure.
      addCommand: 'codex mcp add',
      verifiedOn: '2026-10-31',
      installer: 'cli',
      // `codex mcp add|remove` always act on the global ~/.codex/config.toml:
      // there is no scope flag (cli/src/mcp_cmd.rs, rust-v0.166.0). DATA ONLY.
      cli: Object.freeze({
        add: 'codex mcp add <name> -- <command> [args...]',
        remove: 'codex mcp remove <name>',
      }),
      // `startup_timeout_sec` is the documented key to WRITE. `startup_timeout_ms`
      // is still ACCEPTED as a fallback when `_sec` is absent (rust-v0.166.0),
      // so it is not a silent mis-write — only the older spelling.
      timeoutKey: 'startup_timeout_sec',
      user: [H('.codex', 'config.toml')],
      project: [P('.codex', 'config.toml')],
    }),
    instructionFile: fact('docs', {
      names: ['AGENTS.md'],
      // §2.12, measured: the instruction BLOCK (1,562 bytes) fits with room to
      // spare; the neutral playbook (63,500 bytes, 53,195 with --core) is 1.9x
      // this cap and would be truncated mid-document, silently.
      cap: 32 * 1024,
      firstMatch: false,
      // learn.chatgpt.com agents-md (read 2026-12-10): per directory `AGENTS.override.md` beats
      // `AGENTS.md`; the global file is `~/.codex/AGENTS.override.md` else `~/.codex/AGENTS.md`.
      // Additive: `names` stays what doctor.js and the setup check derive from.
      overrideName: 'AGENTS.override.md', userFile: '~/.codex/AGENTS.md',
      note: null,
    }),
    hooks: fact('docs', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the hook FILE and its events are documented; the entry shape inside it is not measured',
      events: { 'pre-compact': 'PreCompact', stop: 'Stop' },
      refusedEvents: {
        SessionEnd: 'a 1 s default and a 3 s hard maximum — not an MCP round trip, so a save cannot be driven from it even in principle',
        SessionStart: 'the session-start injection envelope is unverified on this harness',
      },
      envelope: 'exit2',
      loopGuard: 'stop_hook_active',
      writer: 'codex',
      format: 'json',
      configPath: {
        user: [H('.codex', 'hooks.json')],
        project: [P('.codex', 'hooks.json')],
        local: [],
      },
      shapeVerified: false,
      // 600 s on Stop is the documented budget; the entry asks for far less.
      timeoutSeconds: { stop: 600, 'pre-compact': 30 },
    }),
    // learn.chatgpt.com/docs/build-skills (read 2026-12-02): USER `$HOME/.agents/skills`,
    // REPO `.agents/skills` from the working folder up to the repository root.
    // `~/.codex/skills` is NOT listed there.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), P('.agents')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('source', { names: ['codex-mcp-client'] }),
    measured: null,
  },
  {
    id: 'gemini-cli',
    label: 'Gemini CLI',
    // §2.3 (263-282). SessionEnd is fire-and-forget (the CLI does not wait)
    // and PreCompress cannot block, so neither event a designer reaches for
    // first can carry a save. `AfterAgent` is the viable capture point — and
    // its envelope is UNMEASURED, so it ships withheld rather than guessed.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'cli',
      // settings.json is read through stripJsonComments (gemini-cli v0.66.0,
      // packages/cli/src/config/settings.ts): it is JSONC, so a writer must
      // never JSON.stringify it back over the user's comments. `format` stays
      // 'json' (the Setup check reads it as JSON, comments tolerated).
      jsonc: true,
      // `-s user` is REQUIRED from the home directory (the default scope is
      // project, and it errors there). DATA ONLY.
      cli: Object.freeze({
        add: 'gemini mcp add -s user <name> <command> [args...]',
        remove: 'gemini mcp remove -s user <name>',
        scopeFlag: '-s user',
      }),
      timeoutKey: 'timeout',
      user: [H('.gemini', 'settings.json')],
      project: [P('.gemini', 'settings.json')],
      // D9 (owner, 2026-12-02): a dated note, never a gate.
      transition: Object.freeze({
        date: '2026-06-18', posted: '2026-05-19', successor: 'antigravity',
        source: 'developers.googleblog.com/en/an-important-update-transitioning-gemini-cli-to-antigravity-cli/',
        text: 'Since 18 June 2026, Gemini CLI no longer serves free, Google AI Pro and Ultra individual accounts; Google moved them to the Antigravity CLI. Standard and Enterprise licences and paid API keys are unchanged.',
      }),
      note: 'settings.json is JSONC (comments allowed). Also read by Gemini CLI: the system settings file '
        + '/Library/Application Support/GeminiCli/settings.json (override: GEMINI_CLI_SYSTEM_SETTINGS_PATH) — '
        + 'not listed in the paths here, which are home and project only.',
    }),
    instructionFile: fact('docs', {
      names: ['GEMINI.md'],
      cap: null,
      firstMatch: false,
      fromSetting: 'context.fileName',
      note: 'The file is named by `context.fileName` — NESTED, and an ARRAY, replacing the old flat `contextFileName`. `AGENTS.md` is opt-in and not read by default.',
    }),
    hooks: fact('docs', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the events are documented; every response envelope is unmeasured, so this build emits none of them',
      events: { stop: 'AfterAgent' },
      refusedEvents: {
        SessionEnd: 'fire-and-forget — the CLI does not wait for it, so it cannot complete a save',
        PreCompress: 'cannot block, and its envelope is unverified',
      },
      envelope: 'unverified',
      loopGuard: 'cli-marker',
      // No writer in this build: the one usable event's envelope is withheld
      // in `HARNESS_HOOKS`, so an entry here would invoke a command that emits
      // nothing — present and useless, the exact outcome this table exists to
      // make impossible.
      writer: null,
      format: 'json',
      configPath: {
        user: [H('.gemini', 'settings.json')],
        project: [P('.gemini', 'settings.json')],
        local: [],
      },
      shapeVerified: false,
    }),
    // geminicli.com/docs/cli/using-agent-skills (read 2026-12-02): user skills in
    // `~/.gemini/skills/` or the `~/.agents/skills/` alias; workspace `.gemini/skills/`
    // or `.agents/skills/`.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.gemini'), P('.agents'), P('.gemini')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('source', { names: ['gemini-cli-mcp-client'] }),
    measured: null,
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    // Added v3.76.0 (W2). Google's agent app (and its IDE variant). Every fact
    // below is from the vendor's OWN customization docs, shipped inside the
    // app at `~/.gemini/antigravity/builtin/skills/agy-customizations/`
    // (SKILL.md, docs/{rules,skills,plugins,hooks,mcp_servers,json_configs}.md),
    // read 2026-09-25, plus what was seen on the maintainer's Mac that day.
    //
    // THE MCP FILE IS THREE FILES. The docs name `~/.gemini/config/
    // mcp_config.json` as the global one; the maintainer's Mac also carries
    // `~/.gemini/antigravity/mcp_config.json` and (for the IDE)
    // `~/.gemini/antigravity-ide/mcp_config.json` — three separate files, not
    // links, each naming `my-curator`. Doctor reports all three, because a
    // bridge configured in one and stale in another is exactly the drift a
    // user cannot see.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      // docs (antigravity.google/docs/mcp, read 2026-12-10): `agy mcp add [-t stdio|http] [-e K=V]
      // <name> <commandOrUrl> [args...]` — flags BEFORE the name, then `--` before the command. The installer stays
      // `file` (this release's one-click writer is the JSON merge); the vendor command is carried for
      // the Setup installer, which prefers it on a real executable.
      addCommand: 'agy mcp add',
      addLayout: 'flags-first',
      addEnvFlag: '-e',
      verifiedOn: '2026-10-31',
      installer: 'file',
      cli: Object.freeze({
        add: 'agy mcp add [-e K=V ...] <name> -- <command> [args...]',
        remove: 'agy mcp remove <name>',
      }),
      // v3.85.0: `args` always written, `[]` when empty — the shape write-config
      // has written into Claude Desktop since the launcher seam (bundle mode),
      // kept identical for the one-click installer and the Copy snippet.
      alwaysArgs: true,
      user: [
        H('.gemini', 'config', 'mcp_config.json'),
        H('.gemini', 'antigravity', 'mcp_config.json'),
        H('.gemini', 'antigravity-ide', 'mcp_config.json'),
      ],
      // antigravity.google/docs/mcp: "Workspace configuration:
      // <workspace>/.agents/mcp_config.json, which applies only to that workspace."
      project: [P('.agents', 'mcp_config.json')],
      note: 'Only ~/.gemini/config/mcp_config.json is documented (and <workspace>/.agents/mcp_config.json for one workspace); '
        + '~/.gemini/antigravity/ and ~/.gemini/antigravity-ide/ each held their own mcp_config.json on the maintainer\'s Mac '
        + 'on 2026-09-25 (observed, three separate files).',
    }),
    // rules.md: `GEMINI.md` and `AGENTS.md`, walked up from the working
    // directory to the repository root, no frontmatter, always on for their
    // directory. NOT `CLAUDE.md` — measured 2026-09-25: the session that read
    // state unprompted had the block in AGENTS.md. Each rule file is capped at
    // 24,000 bytes after includes are expanded and truncated on a line
    // boundary past it.
    instructionFile: fact('docs', {
      names: ['AGENTS.md', 'GEMINI.md'],
      cap: 24000,
      firstMatch: false,
      note: 'Antigravity reads AGENTS.md and GEMINI.md walking up from the working folder to the repository root — not CLAUDE.md.',
    }),
    hooks: fact('docs', {
      // `verified` in this table's sense: the envelopes are DOCUMENTED
      // (hooks.md's input/output contract), so an adapter can wire them. It
      // does NOT mean a run was observed — `measured` stays null and
      // `shapeVerified` false until the maintainer runs them.
      state: HOOK_STATES.VERIFIED,
      reason: null,
      // PreInvocation fires before EVERY model call, not once per session.
      // `firstInvocationOnly` is what makes it a session start: the CLI
      // injects on the first call it sees for a conversation id and emits
      // `{}` for every later one (src/cli/hook.js, `oncePerSession`).
      events: { 'session-start': 'PreInvocation', stop: 'Stop' },
      firstInvocationOnly: true,
      refusedEvents: {
        PostInvocation: 'it fires after every round of tool calls, not once at the turn end — an ask there would repeat through the turn',
        PreToolUse: 'a tool gate, not a lifecycle point — it cannot carry a session-start read or a turn-end ask',
      },
      // hooks.md §5: `{"decision":"continue","reason":…}` blocks the stop and
      // injects `reason` as a system message; §3: `injectSteps:
      // [{ephemeralMessage}]` injects before the model runs.
      envelope: 'decision-continue',
      // No "I already asked" field in the Stop payload, so the CLI's own
      // marker (keyed on `conversationId`) is the loop guard.
      loopGuard: 'cli-marker',
      writer: 'antigravity',
      format: 'json',
      // A hooks.json whose TOP-LEVEL keys are hook NAMES, each holding its
      // events; PreInvocation and Stop take a FLAT list of handlers. The
      // Curator's handlers live under one name, `my-curator`.
      fileShape: 'named-hooks',
      hookName: MCP_SERVER_NAME,
      configPath: {
        // A hooks.json sits in a customization root: `.agents/` in the
        // project (documented by example), `~/.gemini/config/` globally
        // (the documented global root; hooks.json there is inferred from
        // "your customization root directory", not shown by example).
        user: [H('.gemini', 'config', 'hooks.json')],
        project: [P('.agents', 'hooks.json')],
        local: [],
      },
      shapeVerified: false,
      // OBSERVED 2026-09-26 on the maintainer's Mac, two sessions, and ONLY
      // what they support. First test, user file (`~/.gemini/config/hooks.json`)
      // the only hook file: a marker shows the session-start hook command RAN
      // (08:48 UTC), yet the conversation called get_project_context itself
      // and gave no read-back of the brief's directive — so the injection was
      // not seen USED (it may not have been delivered, or it ran for another
      // conversation). Second test, project file (`<repo>/.agents/hooks.json`,
      // ~08:55): the agent read the directive back without a tool call — the
      // injection WAS used. Not proof that the user file is ignored; enough
      // to make --scope project the default and to say so beside the other.
      scopeObservations: {
        user: 'ran once (2026-09-26) but its injection was not seen used; the project file\'s was',
        project: 'its session-start injection was used (2026-09-26)',
      },
      // hooks.md: the default is 30 s. Session start reads the store once;
      // every later invocation only checks a marker.
      timeoutSeconds: { 'session-start': 30, stop: 30 },
    }),
    // skills.md + plugins.md: a skill is `skills/<name>/SKILL.md` inside a
    // customization root, or inside `plugins/<plugin>/` under one. The
    // maintainer's install is `~/.gemini/config/plugins/the-curator/skills/`.
    // `roots` is what `my-curator doctor` walks, looking for
    // `<root>/skills/<skill>/` and `<root>/plugins/*/skills/<skill>/`.
    skillsTree: fact('docs', {
      // antigravity.google/docs/skills (read 2026-12-10): the documented global folder is
      // `~/.gemini/config/skills/<skill>/`; the plugin form is a second one.
      path: '~/.gemini/config/skills/',
      roots: [H('.gemini', 'config'), H('.gemini'), H('.gemini', 'antigravity-cli'), H('.gemini', 'antigravity'), P('.agents')],
      note: 'Also ~/.gemini/config/plugins/<plugin>/skills/ and .agents/skills/ (or .agents/plugins/<plugin>/skills/) in a workspace; CLI-only: ~/.gemini/skills and ~/.gemini/antigravity-cli/skills.',
    }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    // NOT IDENTIFIED. Its sessions log as `other`. The language server is a Go
    // binary that speaks the 2026-07-28 MCP revision (the per-request
    // `io.modelcontextprotocol/clientInfo` key is present in it), but the name
    // it sends was not recoverable from the binary and no log on the Mac
    // records it. How to read it once is in docs/working-state.md; nothing
    // may be seeded here until it has been SEEN.
    clientInfo: fact('unverified', {
      names: [],
      note: 'Not identified — Antigravity\'s sessions are labelled `other` in the usage log until the name it sends has been observed.',
    }),
    measured: null,
    // Single live sessions on the maintainer's Mac, 2026-09-25 — NOT the §E
    // protocol, so they are not a `measured` row and carry no counts. Printed
    // verbatim by `my-curator doctor`.
    observations: Object.freeze([
      '2026-09-25 · with the Curator block in AGENTS.md, a session told only "Continue." called get_project_context unprompted.',
      '2026-09-25 · without the AGENTS.md block, a session saved unprompted — but to scope `main`, replacing another agent harness\'s handoff there.',
      '2026-09-25 · the hooks (PreInvocation read, Stop ask) were built from the vendor documentation and had NOT yet been run — the row above reads this computer\'s own evidence since.',
      '2026-09-26 · with ONLY the user-level ~/.gemini/config/hooks.json, the session-start hook command ran (a marker at 08:48 UTC) but the conversation called get_project_context itself and gave no read-back of the brief — the injection was not seen used.',
      '2026-09-26 · with the project-level <repo>/.agents/hooks.json, the session-start injection WAS used: the agent read back the brief\'s directive without calling get_project_context.',
      '2026-09-26 · the Stop hook produced no save reminder in one session; whether it fired is unknown (hooks left no trace before v3.77.0\'s hook activity log).',
    ]),
  },
  {
    id: 'cursor',
    label: 'Cursor',
    // §2.4 (283-294). `stop` -> `followup_message`, auto-submitted back to the
    // agent and bounded by `loop_limit` (default 5 — we write 1, because one
    // ask per turn is the whole intent and five would nag).
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      // `type: "stdio"` is REQUIRED alongside `command` on this harness.
      requiresType: 'stdio',
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      installer: 'file',
      // v3.85.0: `args` always written, `[]` when empty — the shape write-config
      // has written into Claude Desktop since the launcher seam (bundle mode),
      // kept identical for the one-click installer and the Copy snippet.
      alwaysArgs: true,
      user: [H('.cursor', 'mcp.json')],
      project: [P('.cursor', 'mcp.json')],
    }),
    instructionFile: fact('docs', { names: ['.cursor/rules', 'AGENTS.md'], cap: null, firstMatch: false, note: 'Cursor reads AGENTS.md as well as .cursor/rules.' }),
    hooks: fact('docs', {
      state: HOOK_STATES.VERIFIED,
      reason: null,
      events: { 'session-start': 'sessionStart', 'pre-compact': 'preCompact', stop: 'stop' },
      refusedEvents: {
        sessionEnd: 'fire-and-forget — the CLI does not wait for it',
      },
      // STRICTLY GENTLER than a block and preferred wherever a harness offers
      // both: a block PREVENTS the turn ending, a followup_message SUBMITS a
      // message, which is closer to what Decision C wants.
      envelope: 'followup-message',
      loopGuard: 'loop_limit',
      loopLimit: 1,
      writer: 'cursor',
      format: 'json',
      configPath: {
        user: [H('.cursor', 'hooks.json')],
        project: [P('.cursor', 'hooks.json')],
        local: [],
      },
      shapeVerified: false,
    }),
    // v4.6.0 final round 2 (re-audit open 3): the folder it reads is known,
    // so Setup looks in it — without roots the guide said "not installed"
    // about a folder nobody had read.
    // docs.grok.com/build/agents-window/skills (read 2026-12-02): ~/.agents/skills/
    // and ~/.cursor/skills/; "for compatibility" also ~/.claude/skills/ and
    // ~/.codex/skills/. ~/.agents/skills/ is the one folder every Cursor surface reads.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.cursor'), H('.claude')], verifiedOn: '2026-12-02',
      note: 'Cursor reads ~/.agents/skills and ~/.cursor/skills (and ~/.claude/skills for compatibility).' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('community', { names: ['cursor-vscode'], note: 'Community-reported only, not documented (§2.13).' }),
    measured: null,
  },
  {
    id: 'copilot-cli',
    // v4.11 (owner D7): "GitHub Copilot" — the CLI and the VS Code agent share
    // ~/.copilot/mcp-config.json (code.visualstudio.com, read 2026-12-02).
    label: 'GitHub Copilot',
    // §2.5 (295-310). The richest lifecycle surface — sessionEnd, agentStop
    // AND preCompact all exist, the only harness of the thirteen with all
    // three; "hooks run synchronously and block agent execution". It is also
    // the first observed NEW-ERA MCP client: it sends `server/discover` before
    // `initialize` (issue #4888).
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'cli',
      // docs.github.com Copilot CLI command reference, "Local server
      // configuration fields": `tools` (use ["*"] for all) and `args` are both
      // REQUIRED; `type` is optional ("local" | "stdio", default "local").
      alwaysArgs: true,
      entryExtra: Object.freeze({ tools: Object.freeze(['*']) }),
      cli: Object.freeze({
        add: 'copilot mcp add <name> -- <command> [args...]',
        remove: 'copilot mcp remove <name>',
      }),
      user: [H('.copilot', 'mcp-config.json')],
      project: [P('.github', 'mcp.json'), P('.mcp.json')],
    }),
    // AGENTS.md (docs.github.com use-copilot-cli, read 2026-12-02: "Agent files such
    // as AGENTS.md") is added FIRST. CLAUDE.md and GEMINI.md are kept from the
    // 2026-10-31 reading; the 2026-12-02 pages did not name them again.
    instructionFile: fact('docs', { names: ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'], cap: null, firstMatch: false, verifiedOn: '2026-12-02',
      note: 'GitHub Copilot reads AGENTS.md and .github/copilot-instructions.md; CLAUDE.md and GEMINI.md as well (read 2026-10-31, not re-checked).' }),
    hooks: fact('docs', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the events are documented and block synchronously; the ask SHAPE is unmeasured',
      events: { 'session-start': 'sessionStart', 'pre-compact': 'preCompact', stop: 'agentStop' },
      refusedEvents: {},
      envelope: 'unverified',
      loopGuard: 'cli-marker',
      writer: 'copilot-cli',
      format: 'json',
      // A DIRECTORY of JSON files, not one file — the whole file is ours.
      perFile: 'curator.json',
      configPath: {
        user: [H('.copilot', 'hooks')],
        project: [P('.github', 'hooks')],
        local: [],
      },
      shapeVerified: false,
    }),
    // docs.github.com about-agent-skills (read 2026-12-02): personal skills in
    // `~/.copilot/skills` or `~/.agents/skills`; project skills in
    // `.github/skills`, `.claude/skills` or `.agents/skills`.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.copilot'), P('.agents'), P('.github'), P('.claude')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('docs', {
      names: ['copilot-cli', 'github-copilot-developer'],
      note: 'It moved from `github-copilot-developer` to `copilot-cli` inside six months — many-to-one, and the argument for never branching on the value.',
    }),
    measured: null,
  },
  {
    id: 'cline',
    label: 'Cline',
    // §2.6 (311-324). A hook file that is ACCEPTED and never fires: PreCompact
    // maps to `undefined`. The docs said ~/.cline/mcp.json; the SOURCE (cline
    // v4.1.26, sdk/packages/shared/src/storage/paths.ts) says the settings path,
    // and `~/.cline/mcp.json` is REFUTED — the only `mcp.json` in that tree is
    // a plugin-root file. The old VS Code extension's globalStorage copy
    // (Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/
    // settings/cline_mcp_settings.json) is a LEGACY file Cline migrates FROM;
    // it is named in the note and deliberately not a `readAlso`, whose Setup
    // wording is Claude Desktop's.
    mcpConfig: fact('source', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: 'stdio',
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'cli',
      // `--yes` skips the wizard. DATA ONLY.
      cli: Object.freeze({
        add: 'cline mcp add <name> --yes -- <command> [args...]',
        remove: 'cline mcp remove <name>',
      }),
      user: [H('.cline', 'data', 'settings', 'cline_mcp_settings.json')],
      project: [],
      note: 'Legacy, migrated from and never a write target: the old VS Code extension kept '
        + '~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json.',
    }),
    // docs.cline.bot/customization/cline-rules (read 2026-12-02) and the installed
    // VS Code extension (saoudrizwan.claude-dev 4.1.26, `agentsRulesFile: "AGENTS.md"`,
    // `clineRules: ".clinerules"`): AGENTS.md, .clinerules/ and .cline/rules/.
    instructionFile: fact('docs', { names: ['AGENTS.md'], cap: null, firstMatch: false, verifiedOn: '2026-12-02',
      note: 'Cline reads AGENTS.md, and its own rules in .clinerules/ or .cline/rules/ (also .cursorrules and .windsurfrules).' }),
    hooks: fact('unverified', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the hook configuration PATH for this harness is not measured — writing to a guessed path is how a feature ships doing nothing',
      events: { stop: 'TaskComplete', 'session-end': 'SessionShutdown' },
      refusedEvents: {
        PreCompact: 'Cline accepts a PreCompact hook and maps it to `undefined`, so it NEVER fires — an entry here would be dead',
      },
      envelope: 'unverified',
      loopGuard: 'cli-marker',
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    // docs.cline.bot/customization/skills (read 2026-12-02) and the installed
    // extension's source (global `~/.cline/skills` and `~/.agents/skills`;
    // project `.cline/skills`, `.clinerules/skills`, `.claude/skills`, `.agents/skills`).
    skillsTree: fact('source', { path: '~/.agents/skills', roots: [H('.agents'), H('.cline'), P('.agents'), P('.cline'), P('.claude')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('source', {
      names: ['Cline', '@cline/core'],
      note: 'One product, two values — `Cline` from VS Code, `@cline/core` from the SDK/CLI. The reason the allow-list maps values MANY-to-one.',
    }),
    measured: null,
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    // §2.10 (355-368). Hooks are TYPESCRIPT PLUGINS, not shell commands. The
    // MCP entry takes `command` as ONE argv array and the env key is
    // `environment`, not `env`. Measured 4/4 self-activating.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcp',
      key: 'mcp',
      requiresType: 'local',
      argvShape: 'single-array',
      envKey: 'environment',
      // opencode.ai/docs/mcp-servers (read 2026-12-10): `opencode mcp add <name> -- <cmd> [args]`;
      // `--global` writes the global file (without it, the project file). Real help (opencode-cli
      // 2.2.5, 2026-12-11): `opencode mcp add [flags] <name> [<command...>]`, flag `--env key=value`.
      addCommand: 'opencode mcp add --global',
      addLayout: 'flags-first',
      addEnvFlag: '--env',
      verifiedOn: '2026-10-31',
      installer: 'cli',
      cli: Object.freeze({
        add: 'opencode mcp add --global [--env K=V ...] <name> -- <command> [args...]',
        // No remove command is documented: absent rather than guessed.
        remove: null,
      }),
      // The LIVE docs and JSON schema (read 2026-12-10) put the entry under `mcp.servers.<name>`;
      // the flat `mcp.<name>` this row reads is deprecated but still accepted. `shape` and `key`
      // stay flat (what the setup check reads); the vendor command picks its own shape.
      documentedShape: Object.freeze({ key: 'mcp', subKey: 'servers', flatDeprecated: true }),
      jsonc: true,
      // `.jsonc` too (v3.77.0): opencode accepts either, and the maintainer's
      // Mac carries `opencode.jsonc` — a reader that knew only `.json` reported
      // "not configured" about a file it never opened. Comments are tolerated.
      // anomalyco/opencode v1.19.5 (src/config/config.ts) MERGES the global
      // files in order config.json -> opencode.json -> opencode.jsonc (later
      // wins); its own writer targets the first that exists of opencode.jsonc,
      // opencode.json, config.json.
      user: [
        H('.config', 'opencode', 'opencode.json'),
        H('.config', 'opencode', 'opencode.jsonc'),
        H('.config', 'opencode', 'config.json'),
      ],
      project: [P('opencode.json'), P('opencode.jsonc')],
    }),
    instructionFile: fact('docs', { names: ['AGENTS.md', 'CLAUDE.md'], cap: null, firstMatch: false,
      // opencode.ai/docs/rules (read 2026-12-10): AGENTS.md wins over CLAUDE.md in the same directory;
      // the global file is `~/.config/opencode/AGENTS.md`, falling back to `~/.claude/CLAUDE.md`; a
      // config `instructions` array adds files, globs and URLs. Additive, not in `names`.
      userFile: '~/.config/opencode/AGENTS.md', userFallback: '~/.claude/CLAUDE.md',
      note: 'Read walking up from cwd.' }),
    hooks: fact('docs', {
      state: HOOK_STATES.PRESENT_USELESS,
      mechanism: 'ts-plugin',
      reason: 'hooks here are TypeScript plugins (`session.idle`, `experimental.session.compacting`), not shell commands — there is nothing for a config writer to write',
      events: {},
      refusedEvents: { 'session.idle': 'a TypeScript plugin entry point, not a shell command' },
      envelope: null,
      loopGuard: null,
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    // opencode.ai/docs/skills (read 2026-12-10): global `~/.config/opencode/skills`, compat
    // `~/.agents/skills` and `~/.claude/skills`; project `.opencode/skills`, `.claude/skills`, `.agents/skills`.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.config', 'opencode'), H('.claude'), P('.agents'), P('.opencode'), P('.claude')], verifiedOn: '2026-12-10' }),
    captureClass: CAPTURE_CLASSES.PLUGIN_ONLY,
    clientInfo: fact('docs', { names: ['opencode'] }),
    measured: null,
  },
  {
    id: 'goose',
    label: 'goose',
    // §2.10. TRUE SessionEnd and Stop SHELL hooks — the best fit of the
    // thirteen for a shell-command capture hook. The hook file is
    // `hooks.json`; goose's field vocabulary is `cmd` / `args` / `envs`.
    mcpConfig: fact('docs', {
      format: 'yaml',
      shape: 'extensions',
      key: 'extensions',
      requiresType: 'stdio',
      // block/goose v1.57.0 crates/goose/src/agents/extension.rs: a stdio
      // extension is {type, name, cmd, args, envs, timeout}; `command` is not
      // accepted, `args` has no default (required). crates/goose/src/config/
      // extensions.rs: the entry flattens an `enabled: bool` with no default.
      argvShape: 'cmd+args',
      envKey: 'envs',
      entryExtra: Object.freeze({ timeout: 300 }),
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'manual',
      user: [H('.config', 'goose', 'config.yaml')],
      project: [],
    }),
    // goose-docs.ai using-goosehints (read 2026-12-02): "goose looks for `AGENTS.md`
    // then `.goosehints` files by default" (CONTEXT_FILE_NAMES overrides it).
    instructionFile: fact('docs', { names: ['AGENTS.md', '.goosehints'], cap: null, firstMatch: false, verifiedOn: '2026-12-02',
      note: 'goose reads AGENTS.md, then .goosehints (the CONTEXT_FILE_NAMES variable can change the list).' }),
    hooks: fact('docs', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the events and the file are documented; the response envelope is unmeasured',
      events: { stop: 'Stop', 'session-end': 'SessionEnd' },
      refusedEvents: {},
      envelope: 'unverified',
      loopGuard: 'cli-marker',
      writer: 'goose',
      // The FILE is `hooks.json` and is parsed as JSON. The design record
      // describes it as "YAML `cmd`/`args`/`envs`", which is goose's FIELD
      // vocabulary, not the file's syntax — the path it gives ends `.json`.
      // Writing YAML into a `.json` file on the strength of that sentence
      // would be a guess that breaks the harness, so the fields are goose's
      // and the syntax is the extension's.
      format: 'json',
      fieldStyle: 'cmd-args-envs',
      configPath: {
        user: [H('.agents', 'plugins', MCP_SERVER_NAME, 'hooks', 'hooks.json')],
        project: [],
        local: [],
      },
      shapeVerified: false,
    }),
    // goose-docs.ai using-skills (read 2026-12-02): `~/.agents/skills/` global,
    // `.agents/skills/` in a project; `~/.claude/skills/` for compatibility.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.claude'), P('.agents')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('observed', { names: ['goose-desktop'] }),
    measured: null,
  },
  {
    id: 'kilo',
    label: 'Kilo',
    // §2.10 — an OpenCode fork, same shapes. Its paths were unmeasured until
    // v3.84.1, when Kilo-Org/kilocode v7.8.18 (kilo-docs, automate/mcp/
    // using-in-cli.md) named them. Kilo also reads opencode.json(c) and
    // config.json; those are not listed here — OpenCode's own row owns them.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcp',
      key: 'mcp',
      requiresType: 'local',
      argvShape: 'single-array',
      envKey: 'environment',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'manual',
      jsonc: true,
      user: [H('.config', 'kilo', 'kilo.json'), H('.config', 'kilo', 'kilo.jsonc')],
      project: [P('kilo.json'), P('.kilo', 'kilo.json')],
      note: 'Shape as OpenCode (a fork); the files may carry comments (JSONC).',
    }),
    // kilo.ai/docs/customize/agents-md (read 2026-12-02): "Supported filenames (in
    // order of precedence): 1. AGENTS.md … 2. AGENT.md". CLAUDE.md is not named.
    instructionFile: fact('docs', { names: ['AGENTS.md'], cap: null, firstMatch: false, verifiedOn: '2026-12-02',
      note: 'Kilo reads AGENTS.md (AGENT.md as a fallback).' }),
    hooks: fact('docs', {
      state: HOOK_STATES.PRESENT_USELESS,
      mechanism: 'ts-plugin',
      reason: 'as OpenCode: hooks are TypeScript plugins, not shell commands',
      events: {},
      refusedEvents: {},
      envelope: null,
      loopGuard: null,
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    // kilo.ai/docs/customize/skills (read 2026-12-02): `~/.kilo/skills/` and
    // `~/.agents/skills/` (open standard, loaded by default); ~/.claude/skills only
    // with Claude Code compatibility switched on.
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.kilo'), P('.agents'), P('.kilo')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.PLUGIN_ONLY,
    clientInfo: fact('docs', { names: ['kilo'] }),
    measured: null,
  },
  {
    id: 'dsh',
    label: 'DeepSeek Harness',
    // §2.10. Cordis YAML patch layers plus a Claude-Code-hooks BRIDGE carrying
    // `Stop` but no SessionEnd and no PreCompact.
    //
    // ── VERIFIED FROM SOURCE, v3.78.0 (2026-09-28) ─────────────────────────
    // Read in https://github.com/deepseek-ai/deepseek-harness at commit
    // 21638c56 (2026-09-27), not guessed:
    //   - WHERE AN MCP SERVER GOES. `apps/cli/src/profile-boot.ts`: every boot
    //     REWRITES `<profile>/cordis.yml` to an empty entry list
    //     (PROFILE_ROOT_CONFIG — "Edit cordis.patch.yml, not this file") and
    //     composes the tree from patch layers: each bundle, then the profile's
    //     own `cordis.patch.yml` (`packages/boot/app-boot/src/profile.ts`,
    //     PROFILE_PATCH_FILENAME, under `$DSH_HOME/profiles/<name>/`), then the
    //     HOME-level `$DSH_HOME/cordis.patch.yml` (`homePatchPath()`), then any
    //     `--patch` overlay. `$DSH_HOME` defaults to `~/.dsh`
    //     (`packages/util/home-paths/src/index.ts`, DSH_HOME_DIR_NAME).
    //     `docs/user/guide/mcp-memory.md` ("Enable one") says the same in
    //     prose. So an entry written into `cordis.yml` is DELETED on the next
    //     launch; the file to read, and to paste into, is `cordis.patch.yml`.
    //     A `$DSH_HOME` set in the user's own shell is not visible to this
    //     app; the default location is what is read.
    //   - THE ENTRY SHAPE. A patch item `- insert: [{id, name:
    //     '@deepseek-ai/dsh-mcp-client', config: {serverName, transport:
    //     stdio, command, args, env}}]` (`apps/cli/config/examples/mcp-memory/
    //     *.cordis.yml`; `packages/mcp/mcp-client/README.md`: serverName
    //     `[A-Za-z0-9_-]{1,32}`). There is no `mcp_servers` map.
    //   - INSTRUCTION FILES. `packages/context/agent-instructions/src/config.ts`:
    //     candidates `['AGENTS.md', 'CLAUDE.md']`, and EVERY existing one
    //     loads (not first-match), plus the user-global `$DSH_HOME/AGENTS.md`.
    //   - SKILLS. `packages/skill/skill-filesystem/src/index.ts` (250-258):
    //     `<project>/.dsh/skills`, `<project>/.agents/skills`,
    //     `$DSH_HOME/skills`, `~/.agents/skills`.
    //   - CLIENT NAME. `packages/mcp/mcp-client/src/connection.ts` (259):
    //     `{ name: 'dsh-mcp-client' }`.
    //   - HOOKS. `packages/hooks/hooks-claude-code/src/index.ts`: the hook file
    //     is that plugin's own `configPath` config value, set per install in a
    //     patch — no fixed location. So hooks stay UNVERIFIED here.
    //
    // AND THE FACT ABOUT OUR OWN LAUNCH LINE: dsh scrubs the INHERITED parent
    // environment before spawning a stdio child — ambient `DSH_*` and names
    // matching /KEY|PASSWORD|SECRET|TOKEN/i are dropped — and then merges the
    // entry's explicit `env` ON TOP (`{...scrubbedParentEnv(), ...config.env}`,
    // mcp-client transport.ts @ce7073d; README: "explicit overrides survive").
    // So an `env` we write DOES reach the bridge. `buildCuratorEntry` still
    // passes `--domains-path` as argv, which works either way; and
    // `CURATOR_MCP_VIA` does not match the scrub pattern, so an ambient one
    // survives too. An earlier revision of this comment said it "would be
    // stripped": that was wrong.
    mcpConfig: fact('source', {
      format: 'yaml',
      shape: 'cordis',
      key: null,
      requiresType: 'stdio',
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      verifiedOn: '2026-10-31',
      installer: 'manual',
      // The home-level layer, which applies to every profile. The per-profile
      // layers are enumerated from `eachDir` by the setup check (a reader of
      // folders — this module reads nothing).
      user: [H('.dsh', 'cordis.patch.yml')],
      project: [],
      eachDir: Object.freeze({ dir: H('.dsh', 'profiles'), file: 'cordis.patch.yml' }),
      // The Cordis plugin that carries an MCP server. No YAML parser exists in
      // this repository, so a check LINE-SCANS for `serverName: my-curator`.
      plugin: '@deepseek-ai/dsh-mcp-client',
      // True means the INHERITED environment is scrubbed (see above), not that
      // an explicit `env` is dropped.
      stripsEnv: true,
      note: 'A Cordis patch layer: ~/.dsh/cordis.patch.yml (every profile) or ~/.dsh/profiles/<name>/cordis.patch.yml. '
        + 'Never cordis.yml — dsh rewrites that file on every launch. Merge the entry into an existing file; do not copy over it. '
        + 'It scrubs credential-shaped variables it INHERITS from its own environment, but an explicit `env` in the entry still reaches the server.',
    }),
    instructionFile: fact('source', { names: ['AGENTS.md', 'CLAUDE.md'], cap: null, firstMatch: false, note: null }),
    hooks: fact('source', {
      state: HOOK_STATES.UNVERIFIED,
      reason: 'the hook file location is not measured — dsh reads Claude-Code-format hooks from a path set in its own patch config, with no fixed location',
      events: { stop: 'Stop' },
      refusedEvents: {
        SessionEnd: 'this harness carries no session-end hook',
        PreCompact: 'this harness carries no pre-compaction hook',
      },
      envelope: 'exit2',
      loopGuard: 'stop_hook_active',
      writer: null,
      format: 'json',
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    skillsTree: fact('source', {
      path: '.agents/skills/',
      roots: [P('.dsh'), P('.agents'), H('.dsh'), H('.agents')],
    }),
    captureClass: CAPTURE_CLASSES.HOOK_ASSISTED,
    clientInfo: fact('source', { names: ['dsh-mcp-client'] }),
    measured: null,
  },
  {
    id: 'windsurf',
    // v4.11 (owner D7): "Devin Desktop (Windsurf)" — the vendor's own wording
    // (docs.devin.ai changelog: "Devin Desktop (Windsurf) stable release").
    label: 'Devin Desktop (Windsurf)',
    // §2.7 (325-334). TWELVE hooks, and not one of them is a session-end,
    // stop or pre-compaction hook. So capture here is the instruction block
    // and the skill, exactly as today — the honest output for this harness,
    // and not a failure.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'mcpServers',
      key: 'mcpServers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      installer: 'manual',
      // The vendor docs now disagree. docs.windsurf.com redirects to
      // docs.devin.ai, whose desktop page says ~/.config/devin/config.json and
      // whose CLI page says ~/.config/devin/mcp_config.json; neither names
      // ~/.codeium/windsurf/mcp_config.json any more. All three are READ (the
      // first stays first: it is what a Windsurf install wrote); none is a
      // write target, hence installer 'manual'.
      // v4.11 (read 2026-12-02, docs.devin.ai/desktop/devin-local/customizations
      // and cli/extensibility/mcp/configuration): the user file is
      // ~/.config/devin/mcp_config.json, now FIRST; ~/.config/devin/config.json held
      // the servers before v3000.3; ~/.codeium/windsurf/mcp_config.json is the old
      // Windsurf editor's discovery file. All three are still READ.
      verifiedOn: '2026-12-02',
      user: [
        H('.config', 'devin', 'mcp_config.json'),
        H('.config', 'devin', 'config.json'),
        H('.codeium', 'windsurf', 'mcp_config.json'),
      ],
      project: [],
      note: 'Devin Desktop (Windsurf) and the Devin CLI read ~/.config/devin/mcp_config.json. '
        + 'Older versions kept the servers in ~/.config/devin/config.json, and the Windsurf editor in ~/.codeium/windsurf/mcp_config.json. '
        + 'All three are read; copy the entry by hand.',
    }),
    // Rule files are capped at 6,000 / 12,000 CHARACTERS. The lower figure is
    // the cap carried here: a cap that is sometimes wrong in the user's favour
    // is worse than one that is always safe.
    // docs.devin.ai/desktop/devin-local/customizations (read 2026-12-02): AGENTS.md,
    // AGENTS.local.md, AGENT.md and .devin/rules/*.md.
    instructionFile: fact('docs', { names: ['AGENTS.md'], cap: 6000, capMax: 12000, firstMatch: false, verifiedOn: '2026-12-02',
      note: 'Devin Desktop reads AGENTS.md (and its rules in .devin/rules/). Rule files are capped at 6,000 / 12,000 characters.' }),
    hooks: fact('docs', {
      state: HOOK_STATES.PRESENT_USELESS,
      reason: 'twelve hooks exist and NONE of them is a stop, session-end or pre-compaction hook — no hook here can carry the ask',
      events: {},
      refusedEvents: {},
      envelope: null,
      loopGuard: null,
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    // docs.devin.ai/desktop/devin-local/customizations (read 2026-12-02): global
    // ~/.config/devin/skills/<name>/ (and ~/.agents/skills/); workspace .devin/skills/
    // (and .agents/skills/).
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), H('.config', 'devin'), P('.agents'), P('.devin')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.ADVISORY_ONLY,
    clientInfo: fact('docs', { names: ['Windsurf'] }),
    measured: null,
  },
  {
    id: 'zed',
    label: 'Zed',
    // §2.8 (335-345). No hook mechanism exists (open proposal #57890). MCP
    // servers sit under a FLAT `context_servers`. Instructions are a
    // FIRST-MATCH list in which `.rules` and `AGENTS.md` OUTRANK `CLAUDE.md`,
    // so a block pasted into CLAUDE.md in a repo that has AGENTS.md is dead
    // text here — one of the three traps a user cannot see.
    //
    // And one to disclose rather than let a user discover: Zed contacts MCP
    // servers even when AI features are disabled (issue #46846). Not our
    // defect, and we do nothing about it, but a user who turned AI off and
    // sees the bridge process start deserves the sentence.
    mcpConfig: fact('docs', {
      format: 'json',
      shape: 'context_servers',
      key: 'context_servers',
      requiresType: false,
      argvShape: 'command+args',
      envKey: 'env',
      addCommand: null,
      flat: true,
      verifiedOn: '2026-10-31',
      installer: 'manual',
      // Zed: "The syntax is JSON with support for `//` comments"
      // (configuring-zed.md, v1.26.2) — never re-serialise this file.
      jsonc: true,
      user: [H('.config', 'zed', 'settings.json')],
      project: [],
    }),
    instructionFile: fact('docs', {
      names: ['.rules', 'AGENTS.md', 'CLAUDE.md'],
      cap: null,
      firstMatch: true,
      note: 'FIRST MATCH wins, and `.rules` and `AGENTS.md` outrank `CLAUDE.md` — a block in CLAUDE.md beside an AGENTS.md is dead text on this harness.',
    }),
    hooks: fact('docs', {
      state: HOOK_STATES.NONE,
      reason: 'no hook mechanism exists on this harness (open proposal #57890)',
      events: {},
      refusedEvents: {},
      envelope: null,
      loopGuard: null,
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    // zed.dev/docs/ai/skills (read 2026-12-02): "Zed loads skills from two
    // locations": ~/.agents/skills/ and <worktree>/.agents/skills/ (trusted only).
    skillsTree: fact('docs', { path: '~/.agents/skills', roots: [H('.agents'), P('.agents')], verifiedOn: '2026-12-02' }),
    captureClass: CAPTURE_CLASSES.ADVISORY_ONLY,
    clientInfo: fact('docs', { names: ['Zed'] }),
    measured: null,
  },
  {
    id: 'aider',
    label: 'Aider',
    // §2.9 (346-354). No MCP client. No hooks. No AGENTS.md auto-read. No
    // skills. Several third-party pages claim otherwise and are wrong.
    //
    // It gets a row that names the WRAPPER rather than an em dash, because a
    // documented shell function is a real answer for a real user:
    //   P=$(my-curator resolve) && my-curator context --project "$P"   … before
    //   … | my-curator save --project "$P"                             … after
    mcpConfig: null,
    instructionFile: fact('source', { names: [], cap: null, firstMatch: false, note: 'No instruction file is auto-read on this harness.' }),
    hooks: fact('source', {
      state: HOOK_STATES.NONE,
      reason: 'no hook mechanism and no MCP client — the only capture available is a wrapper around the process',
      events: {},
      refusedEvents: {},
      envelope: null,
      loopGuard: null,
      writer: null,
      format: null,
      configPath: { user: [], project: [], local: [] },
      shapeVerified: false,
    }),
    skillsTree: fact('source', { path: null }),
    captureClass: CAPTURE_CLASSES.OUT_OF_REACH,
    clientInfo: fact('source', { names: [], note: 'No MCP client, so no client label is ever sent.' }),
    measured: null,
  },
];

// ─────────────────────────────────────────────────────────────────────────
// WHERE EACH HARNESS RUNS — "works in" (v4.11, owner decisions D1 · D7 · D10,
// 2026-12-02; the design record: harness-surfaces/{recommendations,design,
// facts}.md, kept outside the repo)
//
// ONE ENTRY PER AGENT HARNESS, and a harness is ONE SETUP on a computer: every
// surface listed under it (its terminal command, its desktop app, its editor
// extension) reads the same MCP entry, the same skills folder and the same
// instruction file. So a surface NEVER changes readiness — the setup check
// reads per harness, as before — and a surface is shown, never checked.
//
// EVERY SURFACE IS A FACT WITH ITS SOURCE. `verified` is derived from `source`
// exactly as for every other fact here: a surface whose sharing of the setup
// is not stated by the vendor (or read in its installed source) is
// `unverified`, and Simple never draws it (D10: "Simple shows the verified
// surface tags"; Pro draws it, saying it is not confirmed).
//
// `detect` is a READ-ONLY signal for Pro's "found here" mark, and only a
// signal whose NAME was verified is seeded (an app bundle the vendor or this
// Mac shows, a command the docs name, a VS Code extension id seen on disk).
// A surface without one is `detected: null` — "can't tell", never "absent".
//
// `useCases`: 'project' — listed by Agents' brain › Connect an agent harness;
// 'knowledge' — listed by Your brain › Connect a chat app. A harness with both
// appears in both (connecting it for a project also covers knowledge: its
// skill set includes my-curator). The Claude app (claude-desktop) holds its
// Chat AND its Code tab, both read claude_desktop_config.json (owner
// observation 2026-12-02, corrected 2026-12-03: one install into the Claude
// app's settings covers both); the Claude Code CLI (Terminal, VS Code,
// JetBrains) reads ~/.claude.json — two products, never one credited by the
// other's file.
//
// `outOfReach`: surfaces that run on the vendor's servers and so can never
// start The Curator on this computer — said once, quietly, never a setup.
//
// THE REAL TWO-SETUP CASES (D1), as verified on 2026-12-02:
//   1. the Claude app's chat vs its Code tab — two rows (claude-desktop,
//      claude-code), both adapter rows already;
//   2. Gemini Code Assist in JetBrains vs Gemini CLI / VS Code — its own
//      mcp.json in the IDE's configuration folder (docs.cloud.google.com
//      use-agentic-chat-pair-programmer): an EXTRA pick below, never checked;
//   3. Cursor's `grok` terminal vs the editor — NOT separate as of 2026-12-02:
//      docs.grok.com/build/agents-window/mcp says ~/.cursor/mcp.json serves
//      "the editor or the Grok Build TUI". It is a Cursor surface;
//   4. Windsurf plugins vs Devin Desktop — NOT separate for MCP as of
//      2026-12-02: the plugin's Cascade opens ~/.config/devin/mcp_config.json
//      (docs.devin.ai/windsurf/plugins/cascade/mcp); only the editor's own
//      discovery file (~/.codeium/windsurf/mcp_config.json) is separate, and
//      the setup check already reads it. It is a Devin Desktop surface.
// ─────────────────────────────────────────────────────────────────────────

/** The surface kinds a tag can name. A surface's `kind` is one of these. */
export const SURFACE_KINDS = Object.freeze(['terminal', 'desktop', 'editor', 'extension', 'chat', 'web']);
/** The detection signals a surface may carry. */
export const DETECT_SIGNALS = Object.freeze(['app', 'cli', 'vscodeExt']);
/** The two doors (D2). */
export const USE_CASES = Object.freeze(['project', 'knowledge']);

function surface(id, label, kind, source, rest = {}) {
  if (!SURFACE_KINDS.includes(kind)) throw new Error(`harness-adapters: unknown surface kind "${kind}"`);
  const { detect, ...more } = rest;
  if (detect) {
    for (const k of Object.keys(detect)) if (!DETECT_SIGNALS.includes(k)) throw new Error(`harness-adapters: unknown detect signal "${k}"`);
  }
  return Object.freeze({ id, label, kind, ...fact(source, more), ...(detect ? { detect: Object.freeze({ ...detect }) } : {}) });
}

const fz = (o) => Object.freeze({ ...o, useCases: Object.freeze(o.useCases), surfaces: Object.freeze(o.surfaces),
  outOfReach: Object.freeze(o.outOfReach), pickAliases: Object.freeze(o.pickAliases) });

const SURFACES = Object.freeze({
  'claude-code': fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'claude' }, ref: 'code.claude.com/docs/en/settings' }),
      // v4.11.1 (owner, 2026-12-03): the Claude app's Code tab is NOT here.
      // It loads the Claude app's own file (claude_desktop_config.json), so it
      // is a place of the Claude app's entry below; this row is the Claude
      // Code CLI's own setup (~/.claude.json) and nothing else credits it.
      // The extension id was seen on disk on the maintainer's Mac, 2026-12-02.
      surface('vscode', 'VS Code', 'extension', 'docs', { detect: { vscodeExt: 'anthropic.claude-code' }, ref: 'code.claude.com/docs/en/settings' }),
      surface('jetbrains', 'JetBrains', 'extension', 'docs', { ref: 'code.claude.com/docs/en/jetbrains (it runs the installed claude command)' }),
    ],
    outOfReach: ['Claude Code on the web runs on Anthropic’s servers and cannot reach The Curator on this computer.'],
    pickAliases: ['claude', 'claude code', 'claude app', 'vs code', 'vscode', 'jetbrains', 'terminal'],
    oneSetup: 'The Terminal, VS Code and JetBrains read the same settings (~/.claude.json and ~/.claude/skills). The Claude app’s Code tab reads the Claude app’s own settings instead.',
  }),
  'claude-desktop': fz({
    useCases: ['knowledge'],
    // v4.13.0 (N-6, §6-9): its Code tab is an AGENT surface — the Claude app
    // row in Agents' brain's grid and its "Connect an agent harness" door. The
    // use cases stay ['knowledge'] so its chat stays only in Your brain's
    // "Connect a chat app" (a door listing 'knowledge'-only entries).
    agentSurface: 'code-tab',
    surfaces: [
      // v4.11.1 (B, gate-3 #11): the place said in plain words, "Runs in
      // the Claude app’s chat · its Code tab".
      surface('chat', 'the Claude app’s chat', 'chat', 'docs', { detect: { app: 'Claude.app' }, ref: 'modelcontextprotocol.io/docs/develop/connect-local-servers' }),
      // v4.11.1 (owner, 2026-12-03): the Code tab loads THIS file's servers
      // (code.claude.com/docs/en/desktop), so its readiness is this entry's.
      surface('code-tab', 'its Code tab', 'desktop', 'docs', { detect: { app: 'Claude.app' }, ref: 'code.claude.com/docs/en/desktop' }),
    ],
    outOfReach: ['Claude on the web and on your phone cannot reach The Curator on this computer; they read your brain through Claude & ChatGPT (Setup › Connect), a copy of your index as of your last Backup.'],
    pickAliases: ['claude', 'claude app', 'claude desktop', 'claude chat', 'chat', 'code tab'],
    // The owner's observation (2026-12-02), documented by Anthropic.
    oneSetup: 'One install into the Claude app’s settings covers its Chat and its Code tab. The Terminal and VS Code read Claude Code’s own settings.',
  }),
  codex: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'codex' }, ref: 'learn.chatgpt.com/docs/extend/mcp' }),
      // The app bundle's name is UNVERIFIED, so it carries no detect signal.
      surface('chatgpt-app', 'ChatGPT app', 'desktop', 'docs', { ref: 'learn.chatgpt.com/docs/extend/mcp: "The ChatGPT desktop app, Codex CLI, and IDE extension share this configuration."' }),
      surface('ide', 'IDE extension', 'extension', 'docs', { ref: 'learn.chatgpt.com/docs/extend/mcp' }),
    ],
    outOfReach: ['Codex cloud tasks run on OpenAI’s servers and cannot reach The Curator on this computer.'],
    pickAliases: ['codex', 'codex app', 'chatgpt', 'chatgpt app', 'chatgpt codex', 'openai', 'terminal'],
    oneSetup: 'The Codex command, the ChatGPT app and the IDE extension read the same settings file (~/.codex/config.toml).',
  }),
  'gemini-cli': fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'gemini' }, ref: 'geminicli.com/docs/cli/settings' }),
      surface('vscode', 'VS Code (Gemini Code Assist)', 'extension', 'docs', { ref: 'docs.cloud.google.com/gemini/docs/codeassist/agent-mode: "Agent mode in VS Code uses the Gemini CLI"' }),
    ],
    outOfReach: [],
    pickAliases: ['gemini', 'gemini cli', 'gemini code assist', 'code assist', 'google', 'vs code', 'vscode', 'terminal'],
    oneSetup: 'The gemini command and Gemini Code Assist in VS Code read the same settings file (~/.gemini/settings.json).',
  }),
  antigravity: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      // Fix round B (audit minor 7): the vendor page gives the MCP path for the
      // IDE and the CLI only, so that the App reads it too is NOT confirmed.
      surface('app', 'App', 'desktop', 'unverified', { detect: { app: 'Antigravity.app' }, ref: 'antigravity.google/docs/mcp names the settings file for the IDE and the CLI, not for the App (2026-12-02)' }),
      surface('ide', 'IDE', 'editor', 'docs', { detect: { app: 'Antigravity IDE.app' }, ref: 'antigravity.google/docs/mcp' }),
      surface('terminal', 'Terminal (agy)', 'terminal', 'docs', { detect: { cli: 'agy' }, ref: 'antigravity.google/docs/skills' }),
    ],
    outOfReach: [],
    pickAliases: ['antigravity', 'agy', 'antigravity ide', 'antigravity cli', 'google', 'terminal'],
    oneSetup: 'The Antigravity IDE and the agy command read the same settings (~/.gemini/config). Google does not say which file the Antigravity app reads (not confirmed).',
  }),
  cursor: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('editor', 'Editor', 'editor', 'docs', { detect: { app: 'Cursor.app' }, ref: 'docs.grok.com/build/agents-window/mcp' }),
      surface('grok', 'Terminal (grok)', 'terminal', 'docs', { detect: { cli: 'grok' }, ref: 'docs.grok.com/build/agents-window/mcp: ~/.cursor/mcp.json "for tools in every project you open in the editor or the Grok Build TUI"' }),
      surface('agents-window', 'Agents Window', 'desktop', 'unverified', { ref: 'not named as reading ~/.cursor/mcp.json (2026-12-02)' }),
      surface('cursor-agent', 'Terminal (cursor-agent)', 'terminal', 'unverified', { ref: 'the legacy command; its settings were not found in the docs (2026-12-02)' }),
    ],
    outOfReach: ['Cursor’s Cloud Agents run on the vendor’s servers and cannot reach The Curator on this computer.'],
    pickAliases: ['cursor', 'grok', 'grok build', 'cursor agent', 'cursor-agent', 'terminal'],
    oneSetup: 'The Cursor editor and the grok command read the same settings file (~/.cursor/mcp.json).',
  }),
  'copilot-cli': fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'copilot' }, ref: 'docs.github.com/en/copilot/how-tos/use-copilot-agents/use-copilot-cli' }),
      surface('vscode', 'VS Code', 'extension', 'docs', { ref: 'code.visualstudio.com/docs/copilot/customization/mcp-servers: "shared across … compatible Copilot experiences on the same host, including Copilot CLI"' }),
    ],
    outOfReach: ['The Copilot cloud agent runs on GitHub’s servers and cannot reach The Curator on this computer.'],
    pickAliases: ['copilot', 'github copilot', 'copilot cli', 'github', 'vs code', 'vscode', 'terminal'],
    // Fix round B (audit minor 7): VS Code's page says the servers are shared
    // with Copilot CLI but does not name ~/.copilot/mcp-config.json.
    oneSetup: 'The copilot command reads ~/.copilot/mcp-config.json. GitHub says Copilot in VS Code shares those servers, but does not name the file (not confirmed).',
  }),
  cline: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      // Read in the installed extension (saoudrizwan.claude-dev 4.1.26,
      // 2026-12-02): it reads ~/.cline/data/settings/cline_mcp_settings.json.
      surface('vscode', 'VS Code', 'extension', 'source', { detect: { vscodeExt: 'saoudrizwan.claude-dev' }, ref: 'the installed extension’s source, 2026-12-02' }),
      surface('jetbrains', 'JetBrains', 'extension', 'docs', { ref: 'docs.cline.bot/getting-started/config: "applies globally across all Cline applications, including IDE, CLI, and SDK"' }),
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'cline' }, ref: 'docs.cline.bot/mcp/mcp-overview' }),
    ],
    outOfReach: [],
    pickAliases: ['cline', 'vs code', 'vscode', 'jetbrains', 'terminal'],
    oneSetup: 'Cline in VS Code, in JetBrains and the cline command read the same settings (~/.cline).',
  }),
  opencode: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'opencode' }, ref: 'opencode.ai/docs' }),
      // Fix round B (audit minor 7): the app bundle's name has no stated
      // source, so it carries no detect signal (as Codex's ChatGPT app).
      surface('desktop', 'Desktop app', 'desktop', 'unverified', { ref: 'that the desktop app reads the same file was not re-checked; its bundle name is not stated (2026-12-02)' }),
      surface('ide', 'IDE extension', 'extension', 'unverified', { ref: 'not re-checked (2026-12-02)' }),
    ],
    outOfReach: [],
    pickAliases: ['opencode', 'open code', 'terminal'],
    oneSetup: 'The opencode command reads ~/.config/opencode/opencode.json.',
  }),
  kilo: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { ref: 'kilo.ai/docs/code-with-ai/platforms/cli' }),
      surface('vscode', 'VS Code', 'extension', 'unverified', { ref: 'that it reads the same kilo.json was not found in the docs (2026-12-02)' }),
      surface('jetbrains', 'JetBrains', 'extension', 'unverified', { ref: 'not found in the docs (2026-12-02)' }),
    ],
    outOfReach: [],
    pickAliases: ['kilo', 'kilo code', 'kilocode', 'terminal'],
    oneSetup: 'The kilo command reads ~/.config/kilo/kilo.json.',
  }),
  dsh: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal (dsh)', 'terminal', 'source', { detect: { cli: 'dsh' }, ref: 'github.com/deepseek-ai/deepseek-harness (2026-09-28)' }),
      surface('desktop', 'Desktop app', 'desktop', 'unverified', { ref: 'whether it shares ~/.dsh is unverified' }),
      surface('web', 'Web UI', 'web', 'unverified', { ref: 'dsh web: whether it shares ~/.dsh is unverified' }),
    ],
    outOfReach: [],
    pickAliases: ['deepseek', 'deepseek harness', 'dsh', 'terminal'],
    oneSetup: 'The dsh command reads ~/.dsh/cordis.patch.yml.',
  }),
  windsurf: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('desktop', 'Devin Desktop', 'desktop', 'docs', { ref: 'docs.devin.ai/desktop/devin-local/customizations' }),
      surface('cli', 'Terminal (Devin CLI)', 'terminal', 'docs', { ref: 'docs.devin.ai: "Devin Local shares its agent harness with Devin CLI"' }),
      surface('plugin', 'Windsurf plugin', 'extension', 'docs', { ref: 'docs.devin.ai/windsurf/plugins/cascade/mcp: Cascade opens ~/.config/devin/mcp_config.json' }),
    ],
    outOfReach: [],
    pickAliases: ['devin', 'devin desktop', 'windsurf', 'devin cli', 'cascade', 'jetbrains', 'vs code', 'vscode', 'terminal'],
    oneSetup: 'Devin Desktop, the Devin CLI and the Windsurf plugin’s Cascade read the same settings file (~/.config/devin/mcp_config.json).',
  }),
  goose: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('terminal', 'Terminal', 'terminal', 'docs', { detect: { cli: 'goose' }, ref: 'goose-docs.ai/docs/guides/config-files' }),
      surface('desktop', 'Desktop app', 'desktop', 'unverified', { ref: 'that goose Desktop reads the same config.yaml is not stated (2026-12-02)' }),
    ],
    outOfReach: [],
    pickAliases: ['goose', 'goose desktop', 'block', 'terminal'],
    oneSetup: 'The goose command reads ~/.config/goose/config.yaml.',
  }),
  zed: fz({
    useCases: ['project', 'knowledge'],
    surfaces: [
      surface('editor', 'Editor', 'editor', 'docs', { ref: 'zed.dev/docs/ai/mcp' }),
    ],
    outOfReach: [],
    pickAliases: ['zed'],
    oneSetup: 'Zed reads its own settings.json.',
  }),
  // No MCP client: never in a pick list (no use case).
  aider: fz({ useCases: [], surfaces: [surface('terminal', 'Terminal', 'terminal', 'unverified')], outOfReach: [], pickAliases: ['aider'], oneSetup: null }),
});

/**
 * A pick with NO adapter row (D1's real two-setup case 2): it has its own
 * setup the app cannot check, so it is listed, explained and never checked.
 */
const EXTRA_PICKS = Object.freeze([
  fz({
    id: 'gemini-jetbrains',
    label: 'Gemini Code Assist in JetBrains',
    useCases: ['project'],
    surfaces: [surface('jetbrains', 'JetBrains', 'extension', 'docs', { ref: 'docs.cloud.google.com/gemini/docs/codeassist/use-agentic-chat-pair-programmer' })],
    outOfReach: [],
    pickAliases: ['gemini', 'gemini code assist', 'code assist', 'jetbrains', 'intellij', 'google'],
    sameAs: 'gemini-cli',
    oneSetup: null,
    ownSetup: 'Gemini Code Assist in JetBrains keeps its own mcp.json in your IDE’s configuration folder, separate from Gemini CLI and VS Code. The Curator can’t check it from here.',
  }),
]);

/** The ids of the extra picks (never adapter ids, never saved names). */
export const EXTRA_PICK_IDS = Object.freeze(EXTRA_PICKS.map((x) => x.id));

/**
 * Where one harness runs: `{useCases, surfaces, outOfReach, pickAliases,
 * oneSetup}` (the table's own frozen record) or null for an unknown id.
 */
export function harnessSurfaces(id) {
  const a = adapterFor(id);
  return a ? (SURFACES[a.id] || null) : null;
}

/** One surface as plain JSON (what a payload carries). */
export function surfaceJson(s) {
  return { id: s.id, label: s.label, kind: s.kind, verified: s.verified, source: s.source };
}

function catalogueEntry(id, label, r, extra) {
  const a = adapterFor(id);
  const tr = a?.mcpConfig?.transition || null;
  return {
    id, label,
    useCases: r.useCases.slice(),
    surfaces: r.surfaces.map(surfaceJson),
    outOfReach: r.outOfReach.slice(),
    pickAliases: r.pickAliases.slice(),
    oneSetup: r.oneSetup || null,
    ...(r.agentSurface ? { agentSurface: r.agentSurface } : {}),
    ...(tr ? { transition: { date: tr.date, text: tr.text } } : {}),
    ...extra,
  };
}

/**
 * The whole pick list for the two doors: every adapter row that has an MCP
 * client and a use case, then the extra picks. Plain JSON.
 */
export function harnessCatalogue() {
  const out = [];
  for (const e of ENTRIES) {
    const r = SURFACES[e.id];
    if (!r || !r.useCases.length || !e.mcpConfig) continue;
    out.push(catalogueEntry(e.id, e.label, r, { adapter: true }));
  }
  for (const x of EXTRA_PICKS) out.push(catalogueEntry(x.id, x.label, x, { adapter: false, sameAs: x.sameAs, ownSetup: x.ownSetup }));
  return out;
}

/** Every detect signal in the table: `[{harness, surface, app?|cli?|vscodeExt?}]`. */
export function surfaceSignals() {
  const out = [];
  for (const [hid, r] of Object.entries(SURFACES)) {
    for (const s of r.surfaces) if (s.detect) out.push({ harness: hid, surface: s.id, ...s.detect });
  }
  return out;
}

/** The app's own name for a quit/reopen sentence: `appName`, else the label. */
export function appNameFor(id) {
  const a = adapterFor(id);
  return a ? (a.appName || a.label) : null;
}

/** id → adapter, frozen. */
export const ADAPTERS = Object.freeze(Object.fromEntries(
  ENTRIES.map((e) => [e.id, Object.freeze(e)]),
));

/** Every harness id, in table order. */
export function listHarnesses() {
  return ENTRIES.map((e) => e.id);
}

/** The adapter for an id, or null. Never throws, never guesses a near-match. */
export function adapterFor(id) {
  if (typeof id !== 'string' || !id) return null;
  return ADAPTERS[id.trim().toLowerCase()] || null;
}

/**
 * Where to look for an installed copy of the repo's skills on this harness —
 * `<root>/skills/<skill>/` and `<root>/plugins/<plugin>/skills/<skill>/` for
 * each root. Empty for a harness whose table row carries no `roots`.
 */
export function skillRootsFor(id, dirs) {
  const a = adapterFor(id);
  return resolveTemplates(a?.skillsTree?.roots || [], dirs);
}

/** Every harness whose hooks this build can actually write. */
export function writableHarnesses() {
  return ENTRIES.filter((e) => e.hooks?.writer).map((e) => e.id);
}

// ─────────────────────────────────────────────────────────────────────────
// THE MCP ENTRY
//
// The LAUNCH LINE IS THE CALLER'S. `buildCuratorEntry(getDomainsDir())` in
// `src/routes/mcp.js` is the one source for how this bridge is launched, and
// it is passed IN. This function's whole job is to put a `{command, args}`
// into the shape THIS harness's config file wants — a translation, not an
// authorship. A second launch line composed here is v3.6.1's recorded defect.
// ─────────────────────────────────────────────────────────────────────────

/**
 * The MCP server entry for one harness.
 *
 * @param {string} id
 * @param {{command: string, args?: string[], env?: object}} launch  from `buildCuratorEntry`
 * @returns {{ok: true, id, format, shape, key, name, entry, config, text, paths, addCommand}}
 *          | {ok: false, reason, message}
 */
export function mcpEntryFor(id, launch, opts = {}) {
  const a = adapterFor(id);
  if (!a) return refusals.unknownHarness(id);
  if (!a.mcpConfig) {
    return Object.freeze({
      ok: false,
      reason: 'no_mcp_client',
      message: `${a.label} has no MCP client at all, so there is no server entry to write. `
        + 'The only capture available on it is a wrapper around the process: `my-curator context` '
        + 'before the session and `my-curator save` after it.',
    });
  }
  const command = launch && typeof launch.command === 'string' ? launch.command : '';
  if (!command) {
    return Object.freeze({
      ok: false,
      reason: 'no_launch_line',
      message: 'mcpEntryFor needs the MCP server launch line from buildCuratorEntry({command, args}). '
        + 'It is never composed here: one launch line, one source.',
    });
  }
  const args = Array.isArray(launch.args) ? launch.args.map(String) : [];
  // THE LAUNCH LINE'S ENV (2026-11-20). Only the Windows app's line has one:
  // `{ELECTRON_RUN_AS_NODE: '1'}`, without which the app's exe opens a second
  // copy of the app instead of running the bridge. It is part of the launch
  // line, so it goes into EVERY harness's entry, under that harness's own env
  // key (`env`, `environment`, goose's `envs`), in every format. A line with no
  // env (macOS, repo) adds nothing: every entry and text is byte-identical.
  const launchEnv = launchEnvOf(launch);
  const m = a.mcpConfig;
  const name = typeof opts.name === 'string' && opts.name ? opts.name : MCP_SERVER_NAME;

  // The server object, in this harness's argv and type conventions.
  const entry = {};
  if (m.argvShape === 'cmd+args') {
    // goose: `enabled` and `name` are required beside `type`, the executable is
    // `cmd` (never `command`), and `args` is required even when empty.
    entry.enabled = true;
    if (m.requiresType) entry.type = m.requiresType;
    entry.name = name;
    entry.cmd = command;
    entry.args = args;
  } else {
    if (m.requiresType) entry.type = m.requiresType;
    if (m.argvShape === 'single-array') entry.command = [command, ...args];
    else { entry.command = command; if (args.length || m.alwaysArgs) entry.args = args; }
    if (m.shape === 'mcp') entry.enabled = true;
  }
  for (const [k, v] of Object.entries(m.entryExtra || {})) entry[k] = Array.isArray(v) ? [...v] : v;
  if (launchEnv) entry[m.envKey || 'env'] = { ...launchEnv };

  // The document a caller would merge into, and its serialisation.
  let config;
  let text;
  if (m.format === 'json') {
    config = { [m.key]: { [name]: entry } };
    text = `${JSON.stringify(config, null, 2)}\n`;
  } else if (m.format === 'toml') {
    config = { [m.key]: { [name]: entry } };
    text = renderTomlServer(m.key, name, entry);
  } else if (m.format === 'yaml' && m.shape === 'cordis') {
    // A Cordis PATCH item (see the dsh row): one `insert` of one plugin entry.
    const cfg = { serverName: name, transport: 'stdio', command, args, env: launchEnv ? { ...launchEnv } : {} };
    config = [{ insert: [{ id: `mcp-${name}`, name: m.plugin, config: cfg }] }];
    text = renderCordisInsert(`mcp-${name}`, m.plugin, cfg);
  } else if (m.format === 'yaml') {
    config = { [m.key]: { [name]: entry } };
    text = renderYamlServer(m.key, name, entry, m.envKey);
  } else {
    return Object.freeze({ ok: false, reason: 'unknown_format', message: `No serialiser for format "${m.format}".` });
  }

  return Object.freeze({
    ok: true,
    id: a.id,
    label: a.label,
    name,
    format: m.format,
    shape: m.shape,
    key: m.key,
    entry: Object.freeze(entry),
    config,
    text,
    paths: Object.freeze({
      user: m.user.map(displayTemplate),
      project: m.project.map(displayTemplate),
    }),
    // Codex ships `codex mcp add`, and it is PREFERRED over merging TOML by
    // hand: this package has no TOML parser, and Decision L forbids merging
    // into a document it cannot read.
    // `--env KEY=VALUE` is `codex mcp add`'s own flag for the server's env.
    addCommand: addCommandFor(m, name, launchEnv, command, args),
    verified: m.verified,
    source: m.source,
  });
}

/**
 * The vendor add line as ONE copyable string, in the layout the vendor documents.
 * Default (Codex): `<add> <name> [--env K=V] -- <cmd> [args]`. `flags-first`
 * (Antigravity, OpenCode): `<add> [-e K=V] <name> -- <cmd> [args]`. A row whose command has
 * no env flag (`addEnvFlag: null`, OpenCode) yields null when the line has env.
 */
function addCommandFor(m, name, launchEnv, command, args) {
  if (!m.addCommand) return null;
  const flag = m.addEnvFlag === undefined ? '--env' : m.addEnvFlag;
  if (launchEnv && !flag) return null;
  const envPart = launchEnv ? Object.entries(launchEnv).map(([k, v]) => ` ${flag} ${shellQuote(`${k}=${v}`)}`).join('') : '';
  const cmd = [command, ...args].map(shellQuote).join(' ');
  if (m.addLayout === 'flags-first') return `${m.addCommand}${envPart} ${name} -- ${cmd}`;
  return `${m.addCommand} ${name}${envPart} -- ${cmd}`;
}

/**
 * The launch line's env as a plain `{name: string}` map, or null when it has
 * none (every line but the Windows app's). Keys that are not plain variable
 * names are dropped rather than quoted into a config file.
 */
function launchEnvOf(launch) {
  const e = launch && launch.env;
  if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) out[k] = String(v);
  }
  return Object.keys(out).length ? out : null;
}

/** A TOML table for ONE server. Narrow by construction — no TOML library. */
function renderTomlServer(key, name, entry) {
  const lines = [`[${key}.${quoteTomlKey(name)}]`];
  for (const [k, v] of Object.entries(entry)) {
    if (Array.isArray(v)) lines.push(`${k} = [${v.map(tomlString).join(', ')}]`);
    else if (typeof v === 'boolean') lines.push(`${k} = ${v ? 'true' : 'false'}`);
    // An env map: a TOML inline table, `env = { NAME = "value" }`.
    else if (v && typeof v === 'object') lines.push(`${k} = { ${Object.entries(v).map(([ek, ev]) => `${quoteTomlKey(ek)} = ${tomlString(String(ev))}`).join(', ')} }`);
    else lines.push(`${k} = ${tomlString(String(v))}`);
  }
  return `${lines.join('\n')}\n`;
}

/** A YAML mapping for ONE server. Narrow by construction — no YAML library. */
function renderYamlServer(key, name, entry, envKey) {
  const lines = [`${key}:`, `  ${yamlKey(name)}:`];
  for (const [k, v] of Object.entries(entry)) {
    if (Array.isArray(v)) {
      if (!v.length) { lines.push(`    ${k}: []`); continue; }
      lines.push(`    ${k}:`);
      for (const item of v) lines.push(`      - ${yamlString(String(item))}`);
    } else if (typeof v === 'boolean') lines.push(`    ${k}: ${v ? 'true' : 'false'}`);
    else if (typeof v === 'number') lines.push(`    ${k}: ${v}`);
    else if (v && typeof v === 'object') {
      // The launch line's env (see mcpEntryFor): a nested mapping.
      lines.push(`    ${k}:`);
      for (const [ek, ev] of Object.entries(v)) lines.push(`      ${yamlKey(ek)}: ${yamlString(String(ev))}`);
    } else lines.push(`    ${k}: ${yamlString(String(v))}`);
  }
  if (envKey && !Object.hasOwn(entry, envKey)) lines.push(`    ${envKey}: {}`);
  return `${lines.join('\n')}\n`;
}

/**
 * A Cordis patch item inserting ONE plugin entry — the shape dsh's own
 * examples use (`apps/cli/config/examples/mcp-memory/*.cordis.yml`). Every
 * path-like scalar is double-quoted, so a space or a colon stays one value.
 */
function renderCordisInsert(id, plugin, cfg) {
  const lines = [
    '- insert:',
    `    - id: ${yamlString(id)}`,
    `      name: ${yamlString(plugin)}`,
    '      config:',
    `        serverName: ${yamlString(cfg.serverName)}`,
    `        transport: ${cfg.transport}`,
    `        command: ${yamlString(cfg.command)}`,
  ];
  if (cfg.args.length) {
    lines.push('        args:');
    for (const a of cfg.args) lines.push(`          - ${yamlString(a)}`);
  } else lines.push('        args: []');
  const envPairs = Object.entries(cfg.env || {});
  if (envPairs.length) {
    lines.push('        env:');
    for (const [ek, ev] of envPairs) lines.push(`          ${yamlKey(ek)}: ${yamlString(String(ev))}`);
  } else lines.push('        env: {}');
  return `${lines.join('\n')}\n`;
}

const TOML_BARE = /^[A-Za-z0-9_-]+$/;
function quoteTomlKey(k) { return TOML_BARE.test(k) ? k : tomlString(k); }
function tomlString(s) { return `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`; }
function yamlKey(k) { return TOML_BARE.test(k) ? k : yamlString(k); }
function yamlString(s) { return `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`; }

/**
 * POSIX shell quoting for a path that may contain a space or a quote.
 *
 * Exported because `install-hooks` writes command STRINGS into config files
 * that a shell runs, and an unquoted `/Applications/The Curator.app/…` is two
 * arguments. Single quotes, with the `'\''` escape — the only form that is
 * safe for every byte a POSIX filename may hold.
 */
export function shellQuote(s) {
  const str = String(s);
  if (str === '') return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(str)) return str;
  return `'${str.split("'").join("'\\''")}'`;
}

// ─────────────────────────────────────────────────────────────────────────
// THE INSTRUCTION SNIPPET
//
// DERIVED, never authored (Decision J). The text a MODEL reads is exactly
// `composeProjectSection(args)` (v4.17.1, R4/A30) — the same bytes the app's Copy control
// hands out, sha-pinned in `scripts/test-agent-instructions.js` — and this
// module adds NOTHING to it. What it adds is addressed to a HUMAN: which file
// to paste into on THIS harness, and the trap that file carries.
//
// Three traps a user cannot see, which is why the `files` list is per-harness
// and not one sentence naming four files (Decision K, Risk 4):
//   - Zed resolves FIRST MATCH with `.rules` and `AGENTS.md` above CLAUDE.md;
//   - Gemini CLI reads `context.fileName` (nested, an ARRAY) and takes
//     AGENTS.md only opt-in;
//   - Codex caps AGENTS.md at 32 KiB and truncates past it, silently.
// ─────────────────────────────────────────────────────────────────────────

/**
 * @param {string} id
 * @param {{domain: string, project: string}} args
 * @param {{compose?: Function}} [opts] test-only seam for the composer
 * @returns {{ok:true, id, label, text, bytes, files, cap, overCap, note}|{ok:false,...}}
 */
export async function instructionSnippetFor(id, args, opts = {}) {
  const a = adapterFor(id);
  if (!a) return refusals.unknownHarness(id);
  let compose = opts.compose;
  if (typeof compose !== 'function') {
    ({ composeProjectSection: compose } = await import('../public/next/shared/agent-instructions.js'));
  }
  let text;
  try {
    text = compose(args);
  } catch (err) {
    return Object.freeze({
      ok: false,
      reason: 'missing_project',
      message: `The instruction block names a project, so it needs both a domain and a project: ${err.message}`,
    });
  }
  const bytes = new TextEncoder().encode(text).length;
  const info = a.instructionFile;
  const cap = info?.cap ?? null;
  return Object.freeze({
    ok: true,
    id: a.id,
    label: a.label,
    // BYTE-IDENTICAL to the app's Copy control. Pinned by execution in
    // scripts/test-harness-adapters.js §3.
    text,
    bytes,
    files: Object.freeze([...(info?.names || [])]),
    firstMatch: info?.firstMatch === true,
    cap,
    // The block is ~1.5 KB, so this is false everywhere today. It is computed
    // rather than assumed because the FILE it goes into is the user's and may
    // already be large — on Codex the whole file is capped, not our paragraph.
    overCap: cap !== null && bytes > cap,
    fromSetting: info?.fromSetting || null,
    note: instructionNoteFor(a),
    verified: info?.verified === true,
    source: info?.source || 'unverified',
  });
}

/** The human-facing sentence about WHERE the block goes on this harness. */
export function instructionNoteFor(a) {
  const info = a?.instructionFile;
  if (!info) return '';
  const names = info.names || [];
  if (!names.length) {
    return info.note
      || `${a.label} has no instruction file this release has measured. Paste the block wherever this harness reads standing instructions, and check it with \`my-curator doctor\`.`;
  }
  const where = info.firstMatch
    ? `${a.label} takes the FIRST match of ${names.join(', ')} — a block in a later file is never read.`
    : `${a.label} reads ${names.join(' and ')}.`;
  const capNote = info.cap
    ? ` That file is capped at ${info.cap.toLocaleString('en-US')} bytes and is truncated past it, silently — keep the whole file under the cap, not just this block.`
    : '';
  const setting = info.fromSetting ? ` The file is named by \`${info.fromSetting}\` (nested, an array).` : '';
  return `${where}${setting}${capNote}`;
}

// ─────────────────────────────────────────────────────────────────────────
// THE FIVE REFUSALS
//
// First-class outcomes, not exceptions. Every one of them returns a frozen
// `{ok:false, reason, message}` and NOTHING here writes: a refusal that writes
// a file is the worst outcome this package has, and the suite fingerprints the
// whole fixture tree across every refusing arm to prove it never happens.
//
// The wording pattern is `buildFullConfigPayload`'s (`routes/mcp.js:125-161`):
// name the file, name what could not be done, and say what to do instead —
// "you cannot merge into a document you cannot read".
// ─────────────────────────────────────────────────────────────────────────
export const refusals = Object.freeze({
  /** 1. A `--harness` this build does not know. It gets NOTHING, not a guess. */
  unknownHarness(id) {
    return Object.freeze({
      ok: false,
      reason: 'unknown_harness',
      message: `"${id ?? ''}" is not a harness this build knows. Known: ${listHarnesses().join(', ')}. `
        + 'Nothing was written and nothing was emitted: a harness whose shapes have not been measured '
        + 'would be receiving another harness\'s, which is at best ignored and at worst parsed as something else.',
    });
  },

  /** 2. Hooks asked for on a harness whose hook state cannot carry them. */
  noHooks(id) {
    const a = adapterFor(id);
    if (!a) return refusals.unknownHarness(id);
    const h = a.hooks || {};
    const reason = h.reason || 'this harness has no hook this release can write';
    return Object.freeze({
      ok: false,
      reason: 'no_hooks',
      state: h.state || HOOK_STATES.NONE,
      message: `No hook was written for ${a.label}: ${reason}. `
        + `Capture on this harness is the instruction block and the skill — run \`my-curator install-hooks ${a.id} `
        + '--print-instructions` for the block and the file it belongs in.',
    });
  },

  /** 3. Decision L — a config file that exists and cannot be parsed. */
  unparseableConfig(file, detail) {
    return Object.freeze({
      ok: false,
      reason: 'config_unparseable',
      file: file || null,
      message: `${file} exists and could not be parsed${detail ? ` (${detail})` : ''}, so nothing was written. `
        + 'Merging into a file we cannot read would silently drop whatever else is configured in it — '
        + 'other hooks, other servers, your own settings. Fix the syntax error in that file first, '
        + 'or run with --dry-run and add the entry by hand.',
    });
  },

  /** 4. A config file that parses and whose SHAPE is not the one we merge into. */
  shapeMismatch(file, key, found) {
    return Object.freeze({
      ok: false,
      reason: 'config_shape_mismatch',
      file: file || null,
      message: `${file} parses, but its \`${key}\` is ${found} where this harness's format needs an object, `
        + 'so nothing was written. Either that file belongs to a different agent harness, or it was hand-edited into '
        + 'a shape this writer does not recognise. Nothing was changed; --dry-run prints what would have gone in.',
    });
  },

  /**
   * 5. Decision E — the binary could not be resolved to an ABSOLUTE path.
   *
   * A hook command is written into `.claude/settings.json`, which is
   * COMMITTED, so a bare name absent from a teammate's PATH turns a capture
   * feature into "Claude Code is broken on this repo". And `curator` is
   * Elastic's bin on a Debian box. So every command written is an absolute
   * path, or nothing is written at all.
   */
  binNotResolved(name, searched) {
    return Object.freeze({
      ok: false,
      reason: 'bin_not_resolved',
      message: `"${name}" did not resolve to an executable file, so no hook was written. `
        + 'A hook command is written as an ABSOLUTE path, never a bare name: the file it goes in is committed, '
        + 'and a name that is not on a teammate\'s PATH turns capture into "the harness is broken on this repo". '
        + `Pass --bin <absolute path>.${searched ? ` Searched: ${searched}.` : ''}`,
    });
  },
});

// ─────────────────────────────────────────────────────────────────────────
// SMALL DERIVED READINGS — used by install-hooks and by any reporting surface
// ─────────────────────────────────────────────────────────────────────────

/** Canonical event key → this harness's own event name. */
export function hookEventsFor(id) {
  const a = adapterFor(id);
  return a?.hooks?.events ? { ...a.hooks.events } : {};
}

/** Can this build write hook configuration for this harness at all? */
export function canWriteHooks(id) {
  const a = adapterFor(id);
  return Boolean(a?.hooks?.writer);
}

/** The hook config file templates for a scope, or an empty list. */
export function hookConfigPaths(id, scope = 'project') {
  const a = adapterFor(id);
  const p = a?.hooks?.configPath;
  if (!p) return [];
  return [...(p[scope] || [])];
}

/** Is `HOOK_STATES`' vocabulary respected? Exported so a suite can assert it. */
export function isHookState(v) { return HOOK_STATE_VALUES.includes(v); }

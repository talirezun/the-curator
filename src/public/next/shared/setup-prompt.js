// The setup prompt — the AGENT DOOR of Setup (the Setup release, package S2).
//
// Setup has three doors to one installer: the Connect button, the
// `my-curator setup` command, and this text, which a person pastes into their
// agent harness. The installer does the mechanical parts. This text carries
// only what an installer cannot do: JUDGMENT — drafting a project's brief from
// its repository, and choosing which of its documents are foundations — and,
// for a part the installer could not do on this computer (an unverified
// location, an upload), the plain setup text the agent adds to its own settings.
//
// MODEL-READ TEXT. It is composed from FIXED paragraphs (PARAGRAPHS below),
// pinned by sha256 in scripts/test-setup-prompt.js exactly as the instruction
// block is (agent-instructions.js): a changed word flips the pin, and the
// words are re-measured before release (contract O5). Nothing is spliced into a
// paragraph but names and one launch line.
//
// NO SECRETS. The only values that enter the text are a harness name, a role,
// a domain/project name, an operating system word, and the launch line: a
// command path and arguments. A launch line's environment is printed only for
// the one key the Windows app needs (ELECTRON_RUN_AS_NODE=1, not a secret);
// every other key is dropped, so an API key can never reach this text.
//
// Pure: no Node builtins, no process globals. Importable by a route, the CLI
// and a view. Shown IN FULL before Copy; Copy puts exactly this text on the
// clipboard.

/** Env keys that may be printed, and only these (never a value we did not choose). */
export const PRINTABLE_ENV = Object.freeze(['ELECTRON_RUN_AS_NODE']);

export const ROLES = Object.freeze(['knowledge', 'build', 'team']);

/** The fixed paragraphs. `‹…›` marks a slot that `composeSetupPrompt` fills. */
export const PARAGRAPHS = Object.freeze({
  intro:
    'You are connecting this agent harness to The Curator, the person\'s local knowledge app. '
    + 'Work through the steps below in order, tell the person in one line what you did after each step, '
    + 'and stop and ask whenever a step says to ask. Never invent a path, a setting or a command that is not written here.',
  connect:
    'Step 1 — Connect. Run `‹command›` in ‹shell›. It changes nothing: it prints a preview of what The Curator would change '
    + 'on this computer. Show the person that preview in plain words. Run the same command again with `--yes` added '
    + 'only after the person says yes. If it refuses a part, say which part and why; do not work around it.',
  // v4.17.1 (A8): the command is this install's own, by absolute path (nothing is on PATH on
  // Windows); never "open the app once".
  connectMissing:
    'If that command cannot be run because its file is not found, The Curator was moved or updated after this text was made: '
    + 'ask the person to copy a fresh setup prompt from The Curator\'s Setup, and stop there.',
  unverified:
    'Step 1b — The installer cannot do ‹parts› on this computer yet. Do ‹that› yourself, in your own settings, '
    + 'after the person agrees: add a server named `my-curator` that starts ‹launch›. Change nothing else in the file, '
    + 'keep a copy of the file first, and tell the person where you saved the copy.',
  brief:
    'Step 2 — Brief. Read the repository\'s README and its top-level files, and ask the person at most three short questions: '
    + 'what the project is for, who it is for, and what must never break. Draft the project\'s brief from the repository and the answers '
    + '(what it is, how to work on it, the decisions not to re-litigate), show the draft, and save it with `save_project_brief` '
    + '(domain `‹domain›`, project `‹project›`) only after the person agrees. Send the complete brief.',
  foundations:
    'Step 3 — Foundations. If the repository has a `docs/` folder, ask the person once whether to keep any of its documents as foundations '
    + '(the project\'s reference documents). For each one they choose, save it with `save_foundation` (`commissioned_by_owner: true`), '
    + 'one call per document, complete text. Or tell them they can add them later in the app: Agents\' brain › Foundations › Add.',
  finish:
    'Last step — Check. Call `get_project_context` with project `‹scope›` so Setup in the app can see the connection, '
    + 'then tell the person to quit and reopen this agent harness if the preview said so.',
  finishKnowledge:
    'Last step — Check. Call `list_domains` so Setup in the app can see the connection, '
    + 'then tell the person to quit and reopen this agent harness if the preview said so.',
  noSecrets:
    'This text holds no password or API key, and you must not ask for one.',
  // v4.17.0 (owner A6, A10, A13): "Let my agent do it" — the same installer, from the agent.
  repo:
    'If the preview says the project\'s folder is not set on this computer, run the same command again with `--repo` and the absolute path '
    + 'of this repository\'s folder (the folder you are working in) added, and show the person the new preview.',
  share:
    'If The Curator created or changed CLAUDE.md, AGENTS.md or .curator-project, ask the person whether to share them. If they agree, '
    + 'commit only those files, with a short message, and send that commit to the project\'s remote repository, so their other computers get them '
    + 'the next time they update it. '
    + 'Commit nothing else.',
  keepLocal:
    'The person chose to keep these files on this computer only: the command adds their names to the repository\'s own ignore file. '
    + 'Do not commit them, and do not change any other ignore file.',
  custom:
    'This agent harness is not one The Curator connects by itself, so you add its connection. After the person agrees, '
    + 'add a server named `my-curator` to your own MCP settings that starts ‹launch›. Change nothing else in the file, keep a copy of the file first, '
    + 'and tell the person where you saved the copy. The command above does the skills and the project\'s instruction file.',
  instructions:
    'This is about the project\'s instruction file only (CLAUDE.md or AGENTS.md). The command adds The Curator\'s section to the file '
    + 'your agent harness reads, preferring a file that already exists over creating a second one. Do not edit the section by hand.',
  addComputer:
    'This is another computer of the person\'s: the project\'s brief and its foundations already travel with The Curator, so skip drafting them. '
    + 'Only connect this agent harness here.',
});

const PARTS_WORDS = Object.freeze({ mcp: 'the MCP server entry', skills: 'the skills', instructions: 'the project\'s agent instructions' });

function clean(s, max = 200) {
  return String(s ?? '').replace(/[\r\n`]+/g, ' ').trim().slice(0, max);
}
const SAFE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

function quoteArg(a) {
  const s = String(a);
  return /^[A-Za-z0-9_@%+=:,./\\-]+$/.test(s) ? s : `"${s.replace(/(["\\])/g, '\\$1')}"`;
}

/**
 * v4.17.1 (A8): this install's own `my-curator` command, by ABSOLUTE path, as
 * the person's shell types it. `cli` = {command, args, env?} (the route's
 * `cliLaunch()`): the runtime that runs this install's `bin/curator.js`; the
 * one env key the packaged app needs (ELECTRON_RUN_AS_NODE=1) is printed the
 * way that shell sets it (PowerShell on Windows). No cli → the bare
 * `my-curator` (a repository install that linked it).
 */
export function cliWords(cli, os) {
  if (!cli || typeof cli.command !== 'string' || !cli.command) return null;
  const win = os === 'Windows';
  const parts = [cli.command, ...(Array.isArray(cli.args) ? cli.args.map(String) : [])].map((x) => clean(x, 400));
  if (parts.some((x) => !x)) return null;
  const q = win ? (a) => `'${a.replace(/'/g, "''")}'` : (a) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);
  const env = cli.env && typeof cli.env === 'object' ? PRINTABLE_ENV.filter((k) => Object.hasOwn(cli.env, k) && /^[A-Za-z0-9_-]{1,20}$/.test(String(cli.env[k]))) : [];
  if (win) return `${env.map((k) => `$env:${k}='${cli.env[k]}'; `).join('')}& ${parts.map(q).join(' ')}`;
  return `${env.map((k) => `${k}=${cli.env[k]} `).join('')}${parts.map(q).join(' ')}`;
}

/** The launch line as plain words: `command args…` (+ the one printable env key). */
export function launchWords(launch) {
  if (!launch) return null;
  if (typeof launch === 'string') return clean(launch, 400) || null;
  if (typeof launch.command !== 'string' || !launch.command) return null;
  const args = Array.isArray(launch.args) ? launch.args.map(String) : [];
  let out = [launch.command, ...args].map(quoteArg).join(' ');
  const env = launch.env && typeof launch.env === 'object' ? launch.env : null;
  const shown = env ? PRINTABLE_ENV.filter((k) => Object.hasOwn(env, k) && /^[A-Za-z0-9_-]{1,20}$/.test(String(env[k]))) : [];
  if (shown.length) out = `${out} (with ${shown.map((k) => `${k}=${env[k]}`).join(', ')} in its environment)`;
  return out;
}

/**
 * The prompt, as plain text.
 *   harness        adapter id ('codex', …) or 'custom'
 *   role           'knowledge' | 'build' | 'team'
 *   domain/project for build (and a team invite that names a project)
 *   launchCommand  string, or {command, args, env?} — a path and arguments
 *   unverifiedParts  subset of ['mcp','skills','instructions'] the installer cannot do here
 *   os             'macOS' | 'Windows' | 'Linux' (a word)
 *   variant        v4.17.0: 'connect' (default) | 'custom' (a harness Setup does not
 *                  connect by itself: the agent adds its own entry) | 'instructions'
 *                  (the project's instruction file only) | 'add-computer' (another
 *                  computer: no brief, no foundations — they travel)
 *   keepLocal      with a project: `--keep-local`, and never commit or push
 *   name           a custom harness's label (`--name`), a short plain word or none
 */
export const VARIANTS = Object.freeze(['connect', 'custom', 'instructions', 'add-computer']);
/** A custom harness's name as the person typed it: a short plain label, else none. */
const LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,39}$/;

export function composeSetupPrompt({ harness, role, domain, project, os, launchCommand, unverifiedParts, variant, keepLocal, name, cli } = {}) {
  const v = VARIANTS.includes(variant) ? variant : 'connect';
  const h = v === 'custom' ? 'custom' : (typeof harness === 'string' && SAFE.test(harness) ? harness : 'custom');
  const r = v === 'instructions' ? 'build' : (ROLES.includes(role) ? role : 'knowledge');
  const d = typeof domain === 'string' && SAFE.test(domain) ? domain : null;
  const p = typeof project === 'string' && SAFE.test(project) ? project : null;
  const withProject = (r === 'build' || r === 'team') && d && p;
  const label = typeof name === 'string' && LABEL.test(name.trim()) ? name.trim() : null;
  const osWord = typeof os === 'string' ? clean(os, 20) : null;
  const head = cliWords(cli, osWord);
  const cmd = [head || 'my-curator', 'setup', '--harness', h];
  if (h === 'custom' && label) cmd.push('--name', /\s/.test(label) ? `"${label}"` : label);
  cmd.push('--role', r);
  if (withProject) cmd.push('--project', `${d}/${p}`);
  if (v === 'instructions') cmd.push('--only', 'instructions');
  const local = keepLocal === true && withProject;
  if (local) cmd.push('--keep-local');
  const lines = [];
  lines.push(PARAGRAPHS.intro + (os ? ` This computer runs ${clean(os, 20)}.` : ''));
  if (v === 'add-computer') lines.push(PARAGRAPHS.addComputer);
  if (v === 'instructions') lines.push(PARAGRAPHS.instructions);
  lines.push(PARAGRAPHS.connect.replace('‹command›', cmd.join(' ')).replace('‹shell›', osWord === 'Windows' && head ? 'PowerShell' : 'a terminal'));
  lines.push(PARAGRAPHS.connectMissing);
  if (withProject) lines.push(PARAGRAPHS.repo);
  if (v === 'custom') {
    const launch = launchWords(launchCommand);
    lines.push(PARAGRAPHS.custom.replace('‹launch›', launch ? launch : 'The Curator (ask the person for its command; do not guess)'));
  }
  const parts = (Array.isArray(unverifiedParts) ? unverifiedParts : []).filter((x) => Object.hasOwn(PARTS_WORDS, x) && !(v === 'custom' && x === 'mcp'));
  if (parts.length) {
    const words = parts.map((x) => PARTS_WORDS[x]).join(' and ');
    const launch = launchWords(launchCommand);
    lines.push(PARAGRAPHS.unverified
      .replace('‹parts›', words)
      .replace('‹that›', parts.length > 1 ? 'those parts' : 'that part')
      .replace('‹launch›', launch ? launch : 'The Curator (ask the person for its command; do not guess)'));
  }
  if (withProject) {
    lines.push(local ? PARAGRAPHS.keepLocal : PARAGRAPHS.share);
    if (v === 'connect' || v === 'custom') {
      lines.push(PARAGRAPHS.brief.replace('‹domain›', d).replace('‹project›', p));
      lines.push(PARAGRAPHS.foundations);
    }
    lines.push(PARAGRAPHS.finish.replace('‹scope›', p));
  } else {
    lines.push(PARAGRAPHS.finishKnowledge);
  }
  lines.push(PARAGRAPHS.noSecrets);
  return lines.join('\n\n') + '\n';
}

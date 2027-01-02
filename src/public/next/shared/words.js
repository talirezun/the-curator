/**
 * shared/words.js — the app-wide source of SHOWN WORDS (v4.15.0 word pass).
 *
 * It began (v4.13.0 "Who is working, handoffs, and what they read") as the
 * words the Agents' brain screens share (CONTRACT §2). In v4.15.0 it became
 * the ONE place every screen reads a glossary term from: the glossary
 * (docs/glossary.md — "Use this term" wins) is mirrored here as constants,
 * grouped by area, and `RETIRED_WORDS` below is its "Never say" column.
 * `scripts/test-glossary-ui.js` scans every shown string in src/public/next
 * for the retired words, so a half-renamed screen fails the build.
 *
 * A word here changes only by a dated contract amendment (§A) AND a change to
 * docs/glossary.md in the same release.
 */

/** One saved working state, the thing the next agent picks up. */
/**
 * v4.18.0 (P7): Claude Code in the terminal (its CLI, ~/.claude.json) and the
 * Claude app's Code tab are two places with two connections: every row that
 * names the terminal one says so. The Code tab is the Claude app's row.
 */
/**
 * v4.19.0: the Claude app's skills with NO copy on this computer — said once,
 * the same on the Pro row, the drawer and Setup. Not a fault: the skills live
 * in the account, and an upload counts for every computer on it.
 */
export const CLAUDE_APP_NO_COPY_WORDS = 'This computer holds no copy of your Claude account’s skills, so they can’t be checked here. An upload counts for every computer on the same Claude account.';
// The one marker word (from status.js's closed 'unknown' list) and the one short line beside it; the full sentence is the drawer's.
export const CLAUDE_APP_NO_COPY_WORD = 'Not checked here';
export const CLAUDE_APP_NO_COPY_ROW = 'No copy here · an upload counts on every computer';
export const CLAUDE_APP_NO_COPY_SHORT = 'This computer holds no copy of your Claude account’s skills.';
/** v4.19.0: unfinished work holds the Setup panel (owner: a name never stands alone; it says whose setup it is). */
export const setupHeldWords = (name) => 'Setup' + (name ? ' for “' + name + '”' : '') + ' is still open with something you typed or chose. Finish it, or press Back.';
export { CLAUDE_TERMINAL as CLAUDE_CODE_TERMINAL } from './agent-name.js';
export const HANDOFF = 'handoff';
export const LATEST_HANDOFF = 'Latest handoff';
// §A (integrator, 2026-12-06, the cold gate on v4.13.0): "older" has ONE meaning —
// a save REPLACED by a later save of the same stream (its headline kept). The
// list of other streams' latest handoffs (each kept in full) is "Earlier work".
export const EARLIER_WORK = 'Earlier work';
export const ALL_HANDOFFS = 'All handoffs';
export const SAVE = 'save';

// Live words: ONE meaning each. "open now" = its connection to The Curator is
// running on this computer; "in use now" = it called in the last 10 minutes;
// "used ‹age›" = its last call.
export const OPEN_NOW = 'open now';
export const SET_UP_LATER = 'Set up later';
export const IN_USE_NOW = 'in use now';
/** Followed by an age ("used 3 days ago"). */
export const USED = 'used';

/** Putting a warning away (shared/put-away.js), this computer only. */
export const NOT_NOW = 'Not now · back in 3 days';
/** What may cost data, money or an agent's work: one day. */
export const NOT_NOW_SERIOUS = 'Not now · back tomorrow';
export const NOT_NOW_LABEL = 'Not now';
export const NOT_NOW_BACK = 'back in 3 days';
export const NOT_NOW_BACK_SERIOUS = 'back tomorrow';
export const OK_WORD = 'OK';
export const SNOOZED = (n, day) => n + ' snoozed on this computer only · back ' + day;

/** Another computer: never live, always as of its backup. */
export const BACKUP_TIME_NOT_KNOWN = 'backup time not known';
export const SAVE_TIME_NOT_KNOWN = 'save time not known';
export const AS_OF_BACKUP = (age) => (age ? 'as of its backup ' + age : BACKUP_TIME_NOT_KNOWN);
export const AUTO_BACKUP = 'Back up automatically while The Curator is open · every 15 min · sends only';

export const ASK_AGENT_DRAFT = 'Ask your agent to draft them';
export const FIT_TO_BUDGET = 'Fit them to the budget';
export const ADD_A_DOCUMENT = 'Add a document…';
export const ADD_A_BRAIN = 'Add a brain…';
export const BRAINS_ROW = 'Your brain and Team’s brain';
export const FOUNDATIONAL = 'Foundations';

/**
 * The glossary terms views draw (docs/glossary.md "Use this term"). Names only
 * the screens say; internal and on-disk names (`raw/`, `sync.js`, `ingest`,
 * `synthesis`, config keys, route paths, MCP tool names) never change.
 */
// The brains and knowledge
export const ADD_A_SOURCE = 'Add a source';
export const ASK = 'Ask';
export const NEW_CONVERSATION = 'New conversation';
export const SAVE_TO_WIKI = 'Save to wiki';
export const SAVED_TO_WIKI = 'Saved to wiki';
export const ORIGINAL_FILE = 'Original file';
export const CITED_PAGES = 'Cited pages';
export const KNOWLEDGE_FOLDER = 'Knowledge folder';
export const ENTITIES = 'Entities';
export const CONCEPTS = 'Concepts';
export const SUMMARIES = 'Summaries';
export const PAGES_NOTHING_LINKS_TO = 'Pages nothing links to';
export const LEFT_AS_IS = 'Left as is';
// Backup and Shared Brain
export const BACKUP = 'Backup';
export const BACK_UP_NOW = 'Back up now';
export const SEND_THIS_COMPUTERS_FOLDER = 'Send this computer’s folder';
export const START_FROM_GITHUBS_COPY = 'Start from GitHub’s copy';
export const SEND = 'Send';
export const GET_UPDATES = 'Get updates';
export const COMBINE = 'Combine';
export const SHARED_WIKI = 'shared wiki';
export const YOUR_READ_ONLY_COPY = 'your read-only copy';
export const MEMBER = 'member';
export const GROUP = 'group';
export const ADMIN_CODE = 'Admin code';
export const INVITE_CODE = 'Invite code';
export const GITHUB_TOKEN = 'GitHub token';
// Agents' brain
export const FOUNDATIONS = 'Foundations';
export const FOUNDATIONS_GLOSS = 'the project’s reference documents';
export const BRIEF = 'Brief';
export const PROJECT_CONTEXT = 'Project context';
export const SAVE_HISTORY = 'Save history';
export const CAN_CONTINUE = 'Can continue';
export const AGENT_HARNESS = 'Agent harness';
export const MCP_SERVER = 'MCP server';
export const SETUP = 'Setup';
export const COMPUTER = 'computer';
export const API_KEY = 'API key';
export const ALWAYS_READ = 'Always read';
export const WHEN_NEEDED = 'When needed';
export const HIDDEN = 'Hidden';
// v4.18.0 (contract §1): orchestration words. Spec and Worker are not on screen
// in Simple; "To do" has ONE meaning, a task state (retired for Setup's states).
export const SPEC = 'Spec';
/** v4.21.1 (P9, P10): the Spec's name on a screen, Simple and Pro; Pro adds the file (`SPEC.md · version N`). */
export const PLAN_ROW = 'Plan';
export const READ_WHOLE_PLAN = 'Read the whole plan';
export const ORCHESTRATOR = 'Orchestrator';
export const WORKER = 'Worker';
export const ORCHESTRATE_THIS_PROJECT = 'Orchestrate this project';
export const KEPT_IN_STEP = 'kept in step';
export const KEEP_COMPUTERS_IN_STEP = 'Keep your computers in step';

/**
 * v4.18.0 audit M4: a fast lane that is ON but stopped, by its contract state
 * (GET /api/sync/lane): the plain sentence and the press that resolves it.
 * One wording for Setup's Backup line (setup-overview.js laneSwitchRow) and
 * the lane flow's fix screen. No code is ever shown in Simple.
 */
export const LANE_TROUBLE = Object.freeze({
  'identity-conflict': { simple: 'Stopped: GitHub has a copy of this computer’s handoffs this computer did not send just now. A restore from an older copy does this; so does a copied disk.', act: 'Check and restart…' },
  'git-too-old': { simple: 'Stopped: the fast lane needs git 2.29 or later on this computer. Backup still works; handoffs travel with Back up now.', act: 'Try again…' },
  paused: { simple: 'Paused: handoffs are not reaching your other computers right now. Back up now still carries them.', act: 'Try again…' },
  refused: { simple: 'Waiting: handoffs are not reaching your other computers right now. Back up now still carries them.', act: 'Try again…' },
});

export const TASK_STATES = Object.freeze(['To do', 'In progress', 'In review', 'Merged', 'Blocked', 'Canceled', 'Done']);

// ── Pro is a free VIEW, never a plan (v4.15.1, the cold gate on Setup) ────
// A newcomer read the rail's PRO tile and Home's "More in Pro · Turn on Pro"
// as a paid upgrade. ONE source for the words that say what it is: the rail
// tile's tooltip AND accessible description (shared/pro.js PRO_TOOLTIP reads
// this).
export const PRO_VIEW_TIP = 'Pro: Home shows the work of all your agents over time. Free.';
/** Said when Pro is switched on while another page is open: only Home changes (v4.23.0). */
export const PRO_ON_ELSEWHERE = 'Home now shows the work of all your agents.';

// ── First-use glosses in Setup (v4.15.1, cold gate item 6) ────────────────
// One short line each, from docs/glossary.md's "What it means" column, shown
// where Setup first uses the word (Simple and Pro alike).
export const GLOSS_DOMAIN = 'A domain is one subject area with its own wiki, for example “Early computing”.';
/**
 * v4.21.1 (owner finding P11): on Your brain's side the thing you connect is an AI APP (the Claude app, ChatGPT,
 * Codex…): the foot of its sidebar and the connect flow opened from it. Agents' brain and Setup's Agents keep "agent harness".
 */
export const AI_APPS = Object.freeze({
  title: 'Use your brain in AI apps', here: 'On this computer', away: 'On your phone and the web', none: 'None yet',
  connect: 'Connect an AI app', another: 'Connect another app', which: 'Which app?', knowledge: 'Ask and build your brain from the app.',
});
export const GLOSS_AGENT_HARNESS = 'An agent harness is the app an AI agent runs in, such as Claude Code, Codex or Cursor.';
export const GLOSS_MCP_SERVER = 'The MCP server is the program the agent harness starts to reach The Curator. It runs on this computer and puts nothing online itself.';
export const GLOSS_SKILLS = 'Skills are instruction files that teach the agent to use The Curator.';
export const GLOSS_HANDOFF = 'A handoff is the saved state the next agent continues from.';

// ── API keys: whose, who bills, where to get one (cold gate item 1) ───────
export const API_KEY_WHOSE = 'It is your own key from an AI provider. The provider bills you for what you use; Google Gemini has a free tier.';
export const API_KEY_WHERE = 'Where to get one';
/** The three providers The Curator takes a key from, and each one's key page. */
export const API_KEY_PROVIDERS = Object.freeze([
  Object.freeze({ id: 'gemini', name: 'Google Gemini', note: 'has a free tier', href: 'https://aistudio.google.com/app/apikey' }),
  Object.freeze({ id: 'anthropic', name: 'Anthropic', note: 'paid per use', href: 'https://console.anthropic.com/settings/keys' }),
  Object.freeze({ id: 'openrouter', name: 'OpenRouter', note: 'many models, one key', href: 'https://openrouter.ai/settings/keys' }),
]);

/**
 * The glossary's "Never say" column, as whole words / phrases, matched
 * CASE-SENSITIVELY by scripts/test-glossary-ui.js over every shown string in
 * src/public/next. A word that is wrong in ONE sense only is listed as the
 * phrase of that sense. Allowed senses live in the test's allow-list, each with
 * its reason (e.g. "Sources" for files a user adds; "token" as the model's
 * unit; "Mirror" for a foundation mirrored from a folder; git's own "push").
 *
 * "session" is NOT here: it is allowed for an agent's run. The phrases that
 * used it as a name for a handoff or a list are.
 */
export const RETIRED_WORDS = Object.freeze([
  // The brains and knowledge
  'knowledge base', 'Knowledge base', 'domains folder', 'Domains folder', 'raw source files', 'raw source file',
  'Raw sources', 'raw sources', 'Raw source', 'raw source', 'People & things',
  // v4.21.0 (WP8 W21, owner): the row and flow are "Claude & ChatGPT", on your phone and the web.
  'Phone & web', 'Phone and web',
  'Foundational documents', 'foundational documents', 'canonical documents', 'canonical document', 'Project files',
  'Documents', 'Ingest', 'ingest', 'Ingested', 'ingested', 'Ingesting', 'ingesting', 'ingests', 'Ingests',
  'Compile to wiki', 'Compiled to wiki', 'Compiled', 'Keep your research', 'Show Research', 'Keep ▾', 'New question',
  'Wiki Health', 'orphans', 'Orphans', 'dismissed', 'Dismissed', 'Second brain', 'Build your brain',
  'Chat', 'chat', 'chats', 'Chats', 'thread', 'threads', 'Chat with your brain',
  // Backup and Shared Brain
  'Sync', 'sync', 'Synced', 'synced', 'syncs', 'syncing', 'Syncing', 'Personal Sync', 'GitHub Sync',
  'Push', 'Pull', 'Pushed', 'Pulled', 'Pushing', 'Pulling', 'Pushes', 'Pulls',
  'pulled', 'pushes', 'pulls', 'pushing', 'pulling', 'last push', 'next push', 'last pull', 'next pull',
  'Synthesis', 'synthesis', 'Synthesize', 'synthesize', 'synthesised', 'synthesized', 'collective', 'Collective',
  'cohort', 'cohorts', 'Cohort', 'Cohorts', 'contributor', 'contributors', 'Contributor', 'Contributors',
  'mirror', 'mirrors', 'Mirror', 'Mirrors', 'admin token', 'Admin token', 'invite token', 'Invite token',
  'access token', 'Access token', 'Personal access token', 'token', 'Token',
  // Agents' brain
  'Latest note', 'latest note', 'saved note', 'Pick a note', 'your notes', 'two notes', 'Notes, the brief and Documents',
  'journal', 'Journal', 'another tool', 'Another tool', 'your tool', 'Resumes', 'resumes', 'Ready to resume',
  'picks it up', 'Who picks it up', 'MCP bridge', 'the bridge', 'The bridge', 'a bridge',
  'machine', 'machines', 'Machine', 'AI key', 'AI keys', 'provider key', 'provider keys',
  'Getting started', 'Setup guide', 'setup guide', 'Setup check', 'Dismiss Setup', 'seat', 'seats', 'Seat',
  'work-stream', 'work-streams', 'workstream', 'Work-stream', 'standing brief', 'Standing brief', 'project brief',
  'Memory', 'agent memory', 'Starting kit', 'read first', 'on request', 'not at start', 'index only', 'Index only',
  'Session start', 'SESSION START', 'Next session', 'Recent sessions', 'Past sessions', 'add-ons',
  // v4.21.1 (P11): "AI app" took its place.
  'Chat app', 'Chat apps', 'chat app', 'chat apps',
  'Curator part',
  'Instruction block', 'Connect messaging', 'checkpoint',
  // phrases and single words added once the first scan was green
  'push', 'pull', 'memory', 'Window', 'Another Curator install', 'Two installs', 'two installs', 'agent tools', 'AI tools',
  'Fix… · free',
  // v4.15.0 audit 1: the lower-case / singular / compound forms and the phrases the exact list let through
  'chat-only', 'Deleted domains, projects, notes', 'projects and notes', 'set of notes', 'working notes', 'read-only domain', 'read-only domains', 'Set it up for me', 'saved as “', 'About ready to resume',
  'Resuming', 'Build your wiki', 'your wiki', 'Your wiki',
  // v4.17.0 (owner A26): one word for the machine — "this computer" on every OS
  'this Mac', 'this PC',
]);

/**
 * Words that left Agents' brain screens in v4.13.0 (the stale-word scan of
 * test-what-they-read.js, which matches them case-insensitively on its own
 * pages). Kept as an alias of that older, narrower list; v4.15.0 dropped bare
 * "session" from it ("session" is allowed for an agent's run, glossary D9).
 */
export const RETIRED_AGENTS_WORDS = Object.freeze([
  'note', 'Next session', 'Recent sessions', 'Past sessions',
  'stream', 'run', 'Knowledge', 'Copy the drafting request', 'Suggest a reading plan',
]);

// ═══════════════════════════════════════════════════════════════════════════
//  v4.19.0 · PACKAGE W · THE WORDS OF TEAM PROJECTS AND SHARED FACTS
// ═══════════════════════════════════════════════════════════════════════════
//
// Every sentence the owner approved on 2026-12-15 (CONTRACT-v4190 §1.3, §1.4,
// §6 refusals, §9.1, §10, §13, Amendment O1), by screen. NOT YET USED BY ANY
// VIEW: the view packages import from here. Where the contract differs inside
// itself, §1 wins (see docs/glossary.md and W-API.md).
//
// THE OWNER'S RULE FOR NAMES (§1.1): the name of a Shared Brain, project,
// repository, organization or domain is never alone. It is introduced by what
// it is — in a sentence, in typographic quotes (the Shared Brain “Platform
// team”); as a row's title, without quotes (Project ticket-search). A name
// never goes on a button. People and task numbers may ("Remove Cara", "Accept
// T-009"); two people with one first name show full names everywhere.
// scripts/test-names-introduced.js renders every sentence below that takes a
// name with a sentinel and fails when the sentinel stands alone.

/** A name as text: no control or direction characters, one line, no double quote of its own. */
export function cleanName(name) {
  return String(name == null ? '' : name)
    .replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, ' ')
    .replace(/["“”]/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The kinds of name that are always introduced. */
export const NAME_KINDS = Object.freeze({
  brain: 'Shared Brain', project: 'project', repository: 'repository', organization: 'organization', domain: 'domain',
});
const q = (name) => '“' + cleanName(name) + '”';
const intro = (kind, name) => { const n = cleanName(name); return n ? kind + ' ' + q(n) : kind; };

/** In a sentence, with quotes: Shared Brain “n” · project “n” · repository “n” · organization “n” · domain “n”. */
export const brainQ = (name) => intro(NAME_KINDS.brain, name);
export const projectQ = (name) => intro(NAME_KINDS.project, name);
export const repoQ = (name) => intro(NAME_KINDS.repository, name);
export const orgQ = (name) => intro(NAME_KINDS.organization, name);
export const domainQ = (name) => intro(NAME_KINDS.domain, name);
/** As a row's title, without quotes: Project ticket-search. */
export const projectRow = (name) => { const n = cleanName(name); return n ? 'Project ' + n : 'Project'; };
/** In a short line, without quotes: project docs-site · your project ticket-search. */
export const projectPlain = (name) => { const n = cleanName(name); return n ? 'project ' + n : 'project'; };
/** Several in one line: "Projects ticket-search and docs-site". */
export function projectsRow(names) {
  const list = (Array.isArray(names) ? names : []).map(cleanName).filter(Boolean);
  return (list.length === 1 ? 'Project ' : 'Projects ') + joinList(list);
}
/** A Shared Brain as a row's title: Shared Brain “Platform team” (the kind is the introduction, the quotes keep it one thing). */
export const brainRow = (name) => brainQ(name);

/** For lists and cards ONLY (never Setup, drawers, the needs list, the link node): shorten, keep the full name for hover. */
export function clipName(name, max = 28) {
  const full = cleanName(name);
  const n = Number.isFinite(max) && max > 3 ? Math.floor(max) : 28;
  const chars = Array.from(full);
  if (chars.length <= n) return { text: full, full, clipped: false };
  return { text: chars.slice(0, n - 1).join('').trimEnd() + '…', full, clipped: true };
}

/** "Ben" · "Ben and Cara" · "Ben, Cara and Dan". */
export function joinList(items) {
  const a = (Array.isArray(items) ? items : []).filter((x) => typeof x === 'string' && x);
  if (a.length <= 1) return a[0] || '';
  return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}

/**
 * A person as the screens call them: the first name, unless another person of
 * the same project has the same first name (then the full name, everywhere,
 * buttons too). `people` = every person's full name on that project.
 */
export function personLabel(fullName, people) {
  const full = cleanName(fullName);
  const first = full.split(' ')[0] || full;
  const same = (Array.isArray(people) ? people : []).map(cleanName).filter((p) => (p.split(' ')[0] || p).toLowerCase() === first.toLowerCase());
  // Two people with one first name (or the same full name, told apart by the login the caller passes as the name): the full name.
  return same.length > 1 ? full : first;
}
/** "Ana’s". */
export const possessive = (label) => cleanName(label) + '’s';

// ── 1.2 Terms ─────────────────────────────────────────────────────────────
export const TEAM_PROJECT = 'Team project';
export const AS_OF_THEIR_LAST_SYNC = 'as of their last update';
export const READY_TO_START = 'Ready to start';
export const UNNAMED_COMPUTER = 'Unnamed computer';
/** The one name of the phone and the web: their saves lie under a place of their own (machine-name.js isCloudMachine). */
export const PHONE_AND_WEB = 'Claude & ChatGPT';
/** Where an agent is, after its name: "on Laptop", "in the cloud". `bare`: "Laptop", after a " · ". */
export const whereWords = (computer, bare) => (computer === PHONE_AND_WEB ? 'in the cloud' : !computer ? '' : bare ? computer : 'on ' + computer);
export const OPEN_TO_NAME_IT = 'open The Curator there to name it';
export const LAST_CHANGE = (age) => 'last change ' + (age || 'not known');
export const KEPT_IN_STEP_CHECKED = (age) => KEPT_IN_STEP + ' · checked ' + (age || 'earlier');
export const KEPT_IN_STEP_LAST_CHECKED = (age) => KEPT_IN_STEP + ' · last checked ' + (age || 'earlier');
export const PERSON_AS_OF = (age) => AS_OF_THEIR_LAST_SYNC + ', ' + (age || 'a time not known');
/** A line on a task, never a state: the task is To do. */
export const WAITS_TO_ACCEPT = (person) => 'waits for ' + cleanName(person) + ' to accept';
export const WAITS_FOR = (person) => 'waits for ' + cleanName(person);
/** Amendment O1: what GitHub has not confirmed is not followed. Quiet, never a warning. */
export const WAITING_FOR_GITHUB = 'waiting for GitHub to confirm';
export const LAST_CHECK_HOW = 'If The Curator is closed there, its changes come when it opens.';
/** Words that never appear in Simple (§1.2 last line). */
export const NEVER_IN_SIMPLE = Object.freeze(['Held back', 'held back', 'orchestrator', 'Orchestrator', 'activity', 'scope', 'branch', 'pushed']);

// ── 1.3 Start (02, 02b, 02c, 02d) ─────────────────────────────────────────
export const TEAM_START = Object.freeze({
  title: 'Work with other people',
  intro: 'This becomes a Team project: one list of tasks, and everyone works with their own agents.',
  ask: 'Who do you want to work with?',
  existingTitle: 'People you already share with',
  existingDetail: (brain) => 'in your ' + brainQ(brain),
  newTitle: 'New people',
  newDetail: 'you send them an invitation.',
  seesHead: 'What the team sees',
  projectHead: (project) => 'Project ' + q(project),
  sees: Object.freeze([
    Object.freeze({ title: 'The tasks of this project', detail: 'Its goal and decisions. For each task: who does, reviews and merges it, what it waits for, its note, its pull request, and how far it is. If your agent reviews one, the team sees the result, the time and the commit.' }),
    Object.freeze({ title: 'A short handoff for each task', detail: 'What the next person needs to know. Your agents write it.' }),
  ]),
  seesAgents: 'Your agents and your computers',
  stays: 'Stays private: your brief, your full handoffs, your pages and your keys.',
  plannerTitle: (agent) => 'Your ' + cleanName(agent) + ' plans the tasks',
  plannerDetail: 'It writes them and gives them out. You can change this later.',
  /** `warns`: the last sentence only if the live test passes (§15). */
  trust: ({ newPeople = false, warns = true } = {}) => 'Only for people you trust: everyone ' + (newPeople ? 'you invite' : 'in this Shared Brain') +
    ' can read all of this, and could change it.' + (warns ? ' The Curator warns you if someone changes another person’s part.' : ''),
  button: 'Start the Team project',
  done: 'This is now a Team project.',
  undo: 'Undo',
  next: 'Next: invite people. They join in The Curator on their own computer.',
  copyInvitation: 'Copy the invitation',
  pasteIt: 'Paste it into an email or a message. It contains no password.',
  inviteMore: 'Invite more people',
  // New people only (02c, 02d): two numbered cards.
  step1Head: '1. Give each person access on GitHub',
  step1Body: 'The Curator cannot do this for you. Without it, they cannot open the team’s folder. Ask them for their GitHub username first.',
  // Whose repository it is comes from GitHub; until it answers, nothing is guessed.
  placeAsking: 'Asking GitHub whose repository this is…',
  placeFailedTitle: 'GitHub did not say whose repository this is.',
  placeFailedLine: 'So The Curator cannot tell you how to give people access: that depends on whether it belongs to an organization or to a person. Check again in a moment.',
  orgButton: 'Invite people on GitHub',
  orgNote: (org) => 'Invite them as members of the ' + orgQ(org) + '. When they have accepted, give them the role “Write” in the repository’s settings.',
  personalButton: 'Add people on GitHub',
  personalNote: (repo) => 'Add them as collaborators of the ' + repoQ(repo) + '.',
  step2Head: '2. Send them the invitation',
  step2Body: 'Paste it into an email or a message. It contains no password.',
});

/** The invitation itself (the copied text). `owner` is a person's full name. */
export function invitationText({ owner, project, download, code } = {}) {
  return [
    cleanName(owner) + ' invites you to work on the ' + projectQ(project) + ' with The Curator.',
    '1. You need The Curator 4.19 or later: ' + (download || ''),
    '2. Open Setup, choose Join a Team project, and paste this invite code: ' + (code || ''),
    'If you are new to the team, GitHub also sends you an email. Accept that invitation first.',
  ].join('\n');
}

// ── 03a to 03c · a new place on GitHub ────────────────────────────────────
export const TEAM_PLACE = Object.freeze({
  steps: Object.freeze(['Place on GitHub', 'GitHub token', 'What you share']),
  repoWhat: 'The team’s tasks are kept in a private repository: a folder on GitHub that only people you invite can open.',
  createRepo: 'Create a repository on GitHub',
  repoAddress: 'Address of the repository',
  bestOrg: 'Best: create it in a free GitHub organization, not in your personal account. Then nobody has to give The Curator access to anything else.',
  tokenWhat: 'A GitHub token is a password that GitHub makes for one app. With it, The Curator opens the team’s folder on GitHub in your name. It stays on this computer.',
  createToken: 'Create the GitHub token',
  pasteToken: 'Paste the GitHub token',
  checkContinue: 'Check and continue',
  mustApprove: (org) => 'The owner of the ' + orgQ(org) + ' must approve your GitHub token first. Ask them, then press Check and continue.',
});

// ── 04a, 04b · join ───────────────────────────────────────────────────────
export const TEAM_JOIN = Object.freeze({
  title: 'Join a Team project',
  steps: Object.freeze(['Invitation', 'GitHub token', 'What you share']),
  pasteCode: 'Paste the invite code from the invitation you got.',
  found: (project, brain) => '✓ Project ' + q(project) + ', in the ' + brainQ(brain),
  emailNote: 'GitHub also sent you an email. Accept that invitation first. No email? Ask the person who invited you.',
  nameLabel: 'Your name, as the team sees it',
  // 04b: two cards above the button. The first names EVERYTHING that leaves (composeMember, composeTeamProject); Start says it with the same words.
  goesHead: 'Goes to the team',
  agentTitle: (agent, computer) => cleanName(agent) + ' on ' + cleanName(computer),
  agentDetail: 'When each agent last saved, and when you joined',
  tasksTitle: 'Your answers to tasks, and how far each task is',
  tasksDetail: 'With its pull request and your agent’s note. If your agent reviews a task, the team sees the result, the time and the commit.',
  /** `accountShown`: the GitHub account has a line of its own above. */
  numbersTitle: (accountShown) => (accountShown ? 'The app’s version and a few numbers' : 'Your GitHub account, the app’s version and a few numbers'),
  numbersDetail: 'They tell accounts, computers and changes apart',
  privateHead: 'Stays private',
  privateRest: 'the team does not see it',
  privateTitle: 'Your brief, your full handoffs, your pages and your keys',
  handoffTitle: 'A short handoff for each task',
  handoffDetail: 'What the next person needs to know. Your agent writes it.',
  dontSend: 'Don’t send',
  copyTitle: 'Your copy of the project',
  copyDetail: (domain) => 'is kept in your ' + domainQ(domain),
  change: 'Change…',
  noWork: 'Joining starts no work. You accept each task yourself.',
  button: 'Join the project',
});

// ── 04c, 04d · no access yet ──────────────────────────────────────────────
export const TEAM_NO_ACCESS = Object.freeze({
  head: 'GitHub does not let you in yet.',
  calm: 'Nothing is wrong on your computer.',
  accept: Object.freeze({ title: 'Accept the invitation', detail: 'It is in an email from GitHub.' }),
  noEmail: Object.freeze({ title: 'No email, or has it expired?', detail: 'Ask the person who invited you to give you access on GitHub.' }),
  alreadyAccepted: (org) => Object.freeze({ title: 'Already accepted?', detail: 'Create the GitHub token again. The ' + orgQ(org) + ' may have to approve it.' }),
  tokenKept: 'Your GitHub token is kept. You do not need a new one.',
  tryAgain: 'Try again',
  copyMessage: 'Copy a message to ask for access',
  messageNote: (login) => 'The message contains your GitHub username, ' + cleanName(login) + '.',
  message: (project, login) => 'I cannot open the ' + projectQ(project) + ' yet. Please give me access on GitHub. My GitHub username is ' + cleanName(login) + '.',
  noWrite: 'You can read the team’s folder, but not write to it. Ask the person who invited you for the role “Write”.',
});

// ── 05, 06, 07a to 07c · Tasks ────────────────────────────────────────────
export const TEAM_TASKS = Object.freeze({
  /** "Orchestrated: your Claude Code plans, 5 people work with you." */
  plansMine: (agent, n) => 'Orchestrated: your ' + cleanName(agent) + ' plans, ' + (n === 1 ? 'one person works' : n + ' people work') + ' with you.',
  /** "Orchestrated: Ana’s Claude Code plans, 3 people work on it." (`ownerLabel` from personLabel; `n` counts everybody) */
  plansTheirs: (ownerLabel, agent, n) => 'Orchestrated: ' + possessive(ownerLabel) + ' ' + cleanName(agent) + ' plans, ' + n + ' people work on it.',
  line: (person, harness, computer) => [person, harness, computer].filter((x) => typeof x === 'string' && x).map(cleanName).join(' · '),
  reviewPerson: (name) => 'review: ' + cleanName(name),
  reviewYours: (agent) => 'review: your ' + cleanName(agent),
  waitsToAccept: WAITS_TO_ACCEPT,
  askedTitle: (owner, task, title) => cleanName(owner) + ' asks you to do ' + task + ' ' + cleanName(title),
  askedDetail: (age) => (age || 'a time not known') + '. Your agents do nothing until you accept.',
  readTask: 'Read the task…',
  readTasks: 'Read the tasks…',
  drawerHead: (owner) => cleanName(owner) + ' asks you to do this.',
  writtenBy: (ownerLabel, agent, age) => 'Written by ' + possessive(ownerLabel) + ' agent ' + cleanName(agent) + ', ' + (age || 'a time not known'),
  whichAgent: 'Which of your agents should do it?',
  acceptExplain: (ownerLabel) => 'Accept: this agent may work on the text above, and ' + cleanName(ownerLabel) + ' sees that you took the task. If the text changes, you are asked again. Decline: the task goes back to ' + cleanName(ownerLabel) + '.',
  reviewExplain: (ownerLabel) => 'Accept: this agent may review the pull request above, and ' + cleanName(ownerLabel) + ' sees that you took the review. If the text changes, you are asked again. Decline: ' + cleanName(ownerLabel) + ' asks someone else.',
  decline: 'Decline',
  accept: (task) => 'Accept ' + task,
  acceptAll: (n) => 'Accept all ' + n,
  reviewAsked: (owner, task, title) => cleanName(owner) + ' asks your agent to review ' + task + ' ' + cleanName(title),
});

// ── 08a · leave ───────────────────────────────────────────────────────────
export const TEAM_LEAVE = Object.freeze({
  title: 'Leave this Team project',
  givenTitle: (ownerLabel, n = 1) => (n === 1 ? 'Your open task goes back to ' : 'Your open tasks go back to ') + cleanName(ownerLabel),
  givenDetail: (tasks) => joinList(tasks) + ', with your last handoff, so someone can go on',
  copyStaysTitle: 'Your copy of the project stays',
  copyStaysDetail: 'On this computer, and only for you',
  staysInTitle: (brain) => 'You stay in the ' + brainQ(brain),
  staysInDetail: 'You can leave it on the page Team’s brain',
  sentLabel: 'What you sent to the team:',
  deleteSent: 'Delete it from GitHub · others may keep copies',
  button: 'Leave the project',
  lastStep: 'Last step: delete the GitHub token.',
});

// ── 08b · remove ──────────────────────────────────────────────────────────
export const TEAM_REMOVE = Object.freeze({
  title: (full) => 'Remove ' + cleanName(full) + ' from the project',
  comeBackTitle: (label, n) => possessive(label) + (n === 1 ? ' open task comes' : ' open tasks come') + ' back to you',
  comeBackDetail: (label, tasks) => joinList(tasks) + ', with ' + possessive(label) + (Array.isArray(tasks) && tasks.length === 1 ? ' last handoff' : ' last handoffs'),
  ignoredTitle: (label) => 'What ' + cleanName(label) + ' sends from now on is ignored',
  ignoredDetail: 'On everyone’s computers',
  stillRead: (label) => cleanName(label) + ' can still read the project on GitHub.',
  stillReadBody: (label, brain) => 'To stop that, remove ' + cleanName(label) + ' on GitHub too. ' + cleanName(label) + ' then also loses the ' + brainQ(brain) + '.',
  button: (person, people) => 'Remove ' + personLabel(person, people),
  openList: 'Open the list of people on GitHub',
});

// ── 08c · a wrong person ─────────────────────────────────────────────────
export const TEAM_WRONG_PERSON = Object.freeze({
  title: (changer, owner) => cleanName(changer) + ' changed something that belongs to ' + cleanName(owner),
  detail: (age, ownerLabel) => (age || 'a time not known') + ', GitHub reports. Your agents do not use this change; they keep ' + possessive(ownerLabel) + ' own version.',
  see: 'See what changed…',
  use: 'Use this change',
  keep: 'Keep ignoring it',
});

// ── Home (01, 09) ─────────────────────────────────────────────────────────
export const HOME_WORDS = Object.freeze({
  backupOff: 'handoffs travel only when you back up',
  door: 'Keep computers in step…',
  nodeWaiting: 'on · waiting for your other computers',
  nodeOk: KEPT_IN_STEP_CHECKED,
  needsProject: (project) => projectRow(project),
  waitsForMerge: (task) => task + ' waits for your merge',
  newerSavedTitle: (n) => n + (n === 1 ? ' computer' : ' computers') + ' saved newer handoffs',
  newerSavedDetail: (projects) => projectsRow(projects) + ' · Back up now brings them here',
  usedBy: (project) => 'used by your ' + projectPlain(project),
  // v4.24.0: Pro's "Who is working where" is back (v4.22.0's words).
  teamBoxDetail: 'your team’s tasks come and go here',
  teamBoxChecked: (age) => 'checked ' + (age || 'earlier'),
  unnamedHint: OPEN_TO_NAME_IT,
  foundJoin: (owner, project) => cleanName(owner) + ' works on the ' + projectQ(project) + ' with this team · Join…',
});

// ── What Claude and ChatGPT saved, in Home's "Needs you" ──────────────────
const savesWords = (n) => n + (n === 1 ? ' save' : ' saves');
/** v4.26.0: an idea from the phone, on the project's page (views/projects/ideas.js) and on Home. */
export const IDEA_WORDS = Object.freeze({
  title: (n) => (n === 1 ? 'An idea from your phone' : 'Ideas from your phone'), rowTitle: (n) => (n === 1 ? 'An idea from your phone' : n + ' ideas from your phone'),
  unseen: 'no agent has seen it', copied: (when) => 'copied ' + when, earlier: (n) => n + ' earlier under this name',
  give: 'Give it to my agent', giveAgain: 'Give it again', remove: 'Delete', all: 'Read it all', less: 'Show less',
  more: (n) => (n === 1 ? 'Show 1 more idea' : 'Show ' + n + ' more ideas'), fewer: 'Show fewer',
  long: (max) => 'Its first ' + max + ' characters fit into the message. Read it all here.',
});
/** v4.26.0: Home (Pro) merge rows — whether the work was checked, and whether GitHub says it clashes. */
export const MERGE_CHECK_WORDS = Object.freeze({
  clashTitle: (id, base) => (base ? id + ' clashes with ' + base : id + ' clashes on GitHub'),
  clashDetail: 'GitHub cannot merge it',
  closedDetail: 'closed on GitHub without a merge',
  passed: (by) => (by ? cleanName(by) + ' checked it: passed' : 'checked: passed'),
  asks: (by) => (by ? cleanName(by) + ' asks for changes' : 'asks for changes'),
  changed: 'changed since the check',
  none: 'not checked',
});

export const CLOUD_NEEDS = Object.freeze({
  unread: 'what waits at ' + PHONE_AND_WEB, look: 'Look', orchestrate: 'Orchestrate it', openProject: 'Open project',
  waits: (n) => savesWords(n) + ' from ' + PHONE_AND_WEB + (n === 1 ? ' waits' : ' wait'), waitsLine: 'The automatic backup does not fetch them.',
  alsoFetches: (n) => 'Back up now also fetches ' + savesWords(n) + ' from ' + PHONE_AND_WEB,
  held: (name) => name + ' fetched some', heldLine: 'They are not in your backup yet. Open it there and press Back up now.',
  came: (r) => (joinList([r.brains ? r.brains + ' new ' + (r.brains === 1 ? 'brain' : 'brains') : '', r.pages ? r.pages + (r.brains ? '' : ' new') + (r.pages === 1 ? ' page' : ' pages') : '']) || savesWords(r.saves)) + ' from your phone',
  planUnread: (name) => name + ' has a plan you have not read', planUnreadLine: 'Until then agents see it as unread.',
  plan: (project) => projectRow(project) + ' has a plan', planLine: (r) => r.tasks + (r.tasks === 1 ? ' task' : ' tasks') + (r.apps.length ? ', for ' + joinList(r.apps) : ''),
  planWaitLine: (r) => r.tasks + (r.tasks === 1 ? ' task. You can share it out' : ' tasks. You can share them out') + ' once two agents have worked here, one of them on a computer.',
});
/** Look: the page behind that row (views/home/look-page.js). Every sentence about Undo is one the server can answer for. */
export const LOOK_WORDS = Object.freeze({
  title: 'From ' + PHONE_AND_WEB, none: 'Nothing new from ' + PHONE_AND_WEB + '.', since: (n, at) => savesWords(n) + ', the newest ' + at,
  plan: (name) => 'The plan of ' + name, planUnread: 'not read by you yet', planBy: (app) => 'From ' + app, briefNow: 'Yours, as it is now', briefKept: 'Yours is not lost: a copy of it is kept beside the plan.',
  read: 'I have read it', isRead: 'You have read the plan.', isReadLine: 'It is the brief of the project now.', started: 'new brain', own: 'a project you have', gone: 'A brain that is not here', twice: 'A brain that is here twice', beside: (name) => 'You changed this page while a backup was cut off. Your text is kept beside it, as ' + name + '.', aPlan: 'A plan', note: (idea) => (idea ? 'An idea' : 'A handoff'), noteLow: (idea) => (idea ? 'idea' : 'handoff'), save: 'A save', undo: 'Undo', undoOff: 'Undo is off', pages: (n) => n + (n === 1 ? ' page: ' : ' pages: '), summaryOnly: 'Its summary', more: (n) => 'and ' + n + ' more', older: (n) => 'Show ' + n + ' more',
  latestOnly: 'not kept: you keep only the latest handoff', waits: 'waits: nothing was made of it yet', deleted: 'you deleted it', projectGone: 'its project is gone', left: 'Nothing could be made of this text', notMade: 'nothing was made of it',
  undone: 'Undone.', tookBack: 'You took it back.', undoneUnread: 'Whether you took it back cannot be read now.', undoneThen: 'After the next Back up now its text is only in GitHub’s history.', notUndone: 'Nothing was undone.',
  undoOffThen: (name) => 'These pages stay. The whole brain can still go to the Trash: Your brain, ' + name + ', ···.', back: 'Bring it back', isBack: 'It is back.', moved: 'The text changed since you opened this. Read it again, then press.', nothingChanged: 'Nothing was changed.',
  unsure: 'Nobody can say what became of this press.', unsureLine: 'The Curator gave no clear answer. What is written here is the list as it can be read now.', unread: 'This cannot be read now.', listOld: 'The list could not be read again.', listOldLine: 'It is the one from before your press.',
  text: 'Show its whole text', lines: (n) => (n === 1 ? 'Show 1 line that was left out' : 'Show ' + n + ' lines that were left out'), hide: 'Hide the text', copy: 'Copy',
  trouble: 'One save stops every Back up now', troubleLine: (what) => (what ? 'It cannot be read: ' + what + '. Put aside it is not deleted, and the next saves can come.' : 'Nobody can say which one it is.'), aside: 'Put it aside', isAside: 'It is put aside.', numbered: (n) => 'save ' + n,
  damaged: 'Some of this cannot be read now', hidden: (n) => n + (n === 1 ? ' older save is not shown.' : ' older saves are not shown.'),
  limit: 'Claude and ChatGPT add only to brains you start there. They can read the others, but not add to them: those were made on your computer.',
});

/** What Backup says about saves from Claude & ChatGPT, and its link into Look. */
export const CLOUD_BACKUP = Object.freeze({
  look: 'Look at what came in',
  waiting: 'Backed up, but more saves are waiting',
  came: (count) => count + ' from ' + PHONE_AND_WEB + ' came home.',
  more: 'More wait: press Back up now again.',
  held: 'Another computer fetched some. Open it there and press Back up now.',
  damaged: 'One save stops the others. Press Look at what came in to see which one.',
  damagedNoBox: 'One save from ' + PHONE_AND_WEB + ' on this computer cannot be read, and it stops the others.',
  unreadable: (where, removable) => where + ' cannot be read. ' + (removable ? 'Repair or remove it' : 'Repair it') + ', then press Back up now again.',
  unknown: 'Whether more wait there could not be read just now.',
});

// ── 12, 12b, 12c · Ready to start and Can continue ───────────────────────
export const READY_WORDS = Object.freeze({
  state: READY_TO_START,
  canContinue: CAN_CONTINUE,
  readAgo: (age) => 'read the project ' + (age || 'earlier'),
  /** The short form for a line with little room (v4.19.0, owner C5): never cut at 900 or 1440. */
  readShort: (age) => 'read ' + (age || 'earlier'),
  savedAgo: (age) => 'saved ' + (age || 'earlier'),
  sayContinue: 'say “continue” in it',
  nothingToFix: 'Nothing to fix. Start it once on this computer.',
  sayContinueLong: 'Say “continue” in it. Once it has read the project, it shows Can continue.',
  noSaveHere: 'No save from here yet. It saves when it has something to hand over.',
  noSaveThere: 'no save from there yet',
});

// ── 10, 11 · the widget ──────────────────────────────────────────────────
export const WIDGET_WORDS = Object.freeze({
  needsHead: 'Needs you',
  nothingNeeds: 'Nothing needs you',
  moreInHome: (n) => n + ' more in Home',
  workingHead: 'Who is working where',
  noAgent: 'No agent is working now',
  lastWorking: (agent, project, age) => 'last: ' + cleanName(agent) + ' on ' + projectPlain(project) + ', ' + (age || 'a time not known'),
  heardHead: 'Last heard from',
  connection: 'Your computers are kept in step',
  connectionDetail: (checkedAge, computer, changeAge) => 'checked ' + (checkedAge || 'earlier') + (computer ? ' · ' + cleanName(computer) + ' changed ' + (changeAge || 'a time not known') : ''),
  peopleLine: (list) => (Array.isArray(list) ? list.map((p) => cleanName(p.name) + ' ' + (p.age || 'a time not known')).join(' · ') : ''),
  peopleDetail: 'your team, as of their last update',
  laneOffTitle: (computer) => cleanName(computer),
  laneOffDetail: (age) => AS_OF_BACKUP(age || 'earlier') + ' · keep in step…',
  open: 'Open The Curator',
  quit: 'Quit The Curator',
});

// ── 1.4 Technical words, explained once (first use) ───────────────────────
export const TEAM_GLOSS = Object.freeze({
  repository: 'a folder on GitHub that only people you invite can open',
  githubToken: 'a password that GitHub makes for one app',
  pullRequest: 'A pull request is a finished change that waits on GitHub. Merging it puts it into the project.',
  handoff: 'what the next person needs to know',
});

// ── Refusals (§6, S-API.md): a plain sentence and a way forward; no code on screen in Simple ──
// Each: { simple, act } — `simple` says what happened, `act` is the way forward.
// A sentence may take the context { person, owner, other, harness } (people's names only).
const N = (v, d) => cleanName(v) || d;
export const REFUSAL_WORDS = Object.freeze({
  // the contract's own words (§6)
  'team-needs-write': () => ({ simple: 'This GitHub token can only read. Working in a team needs one that can also write.', act: 'Create a GitHub token that can also write.' }),
  'token-waiting': () => ({ simple: 'The organization’s owner must approve this GitHub token first.', act: 'Ask them, then try again.' }),
  'not-owner': (c) => ({ simple: 'Only ' + N(c.owner, 'the owner') + ' can change that.', act: 'Ask ' + N(c.owner, 'the owner') + ' to do it.' }),
  removed: (c) => ({ simple: N(c.owner, 'The owner') + ' removed you from this project. Your copy stays on this computer.', act: 'Ask ' + N(c.owner, 'the owner') + ' if you should be back in.' }),
  'team-newer': (c) => ({ simple: N(c.person, 'Someone') + ' uses a newer version. Update The Curator to see ' + (c.person ? 'their' : 'the') + ' work.', act: 'Update The Curator.' }),
  config_unreadable: () => ({ simple: 'The Curator cannot read its settings file, so it changed nothing.', act: 'Open Settings and choose Start fresh, or ask for help.' }),
  // starting, joining, leaving
  'team-exists': () => ({ simple: 'This project already works with other people.', act: 'Open the project’s Setup page to see who is in it.' }),
  'invalid-repo': () => ({ simple: 'That address is not a GitHub repository.', act: 'Paste the address as owner/name, for example acme/search.' }),
  'invalid-person': () => ({ simple: 'The Curator could not tell which GitHub account you are.', act: 'Check the GitHub token and try again.' }),
  'invalid-name': () => ({ simple: 'That name cannot be used.', act: 'Use a short name, without special characters.' }),
  'unknown-agent': () => ({ simple: 'That agent is not connected on this computer.', act: 'Pick one of your connected agents.' }),
  'other-account': (c) => ({ simple: 'This GitHub token belongs to the account ' + (c.used || 'of somebody else') + '. You take part in this project as ' + (c.login || 'another account') + '. Nothing was saved.', act: 'Create the GitHub token as ' + (c.login || 'that account') + ', then paste it here.' }),
  'own-project': () => ({ simple: 'This is your own project: you started it.', act: 'Open it from the project list.' }),
  'invalid-key': () => ({ simple: 'This invite code is not complete.', act: 'Copy the whole invitation again and paste the code.' }),
  'key-in-use': () => ({ simple: 'This computer already has a project with that name from another team.', act: 'Choose another domain for your copy.' }),
  'team-off': () => ({ simple: 'This project does not work with other people.', act: 'Start the Team project first.' }),
  'owner-cannot-leave': () => ({ simple: 'The person who started the Team project cannot leave it.', act: 'Stop the Team project instead. Everyone keeps their own copy.' }),
  'unknown-person': () => ({ simple: 'That person is not in this project.', act: 'Pick someone from the list.' }),
  'cannot-remove-yourself': () => ({ simple: 'You cannot remove yourself.', act: 'Leave the project instead.' }),
  'no-change': () => ({ simple: 'Nothing would change.', act: 'Pick something different.' }),
  stopped: () => ({ simple: 'This Team project has been stopped.', act: 'Your copy stays. Anyone can start a new Team project from it.' }),
  // tasks
  'not-offered': () => ({ simple: 'That task is no longer offered to you.', act: 'Open Tasks to see what is open now.' }),
  'already-answered': () => ({ simple: 'You already answered this request to plan the tasks.', act: 'If you changed your mind, the person who started the project can ask you again.' }),
  changed: () => ({ simple: 'The task changed while you were reading it.', act: 'Read it again, then accept.' }),
  'invalid-answer': () => ({ simple: 'That answer cannot be used.', act: 'Choose Accept or Decline.' }),
  'unknown-project': () => ({ simple: 'The Curator does not know that project.', act: 'Pick a project from the list.' }),
  'unknown-state-project': () => ({ simple: 'That project has nothing saved yet.', act: 'Start it once in your agent harness.' }),
  'invalid-project': () => ({ simple: 'That project name cannot be used.', act: 'Pick a project from the list.' }),
  // the store
  readonly: () => ({ simple: 'This is a read-only copy, so nothing was changed.', act: 'Make the change in your own domain.' }),
  'invalid-expect': () => ({ simple: 'The page you are on is out of date, so nothing was changed.', act: 'Reload the page and try again.' }),
  moved: () => ({ simple: 'Someone changed this just now, so nothing was changed.', act: 'Look at the new state, then try again.' }),
  locked: () => ({ simple: 'The Curator is busy with this project.', act: 'Try again in a moment.' }),
  backup_failed: () => ({ simple: 'The Curator could not keep a copy to undo with, so it changed nothing.', act: 'Check that there is free space on this computer, then try again.' }),
  io: () => ({ simple: 'The Curator could not write to its folder.', act: 'Check that the folder exists and has free space, then try again.' }),
  'unsafe-path': () => ({ simple: 'That file name cannot be used.', act: 'Pick another name.' }),
  'invalid-backup': () => ({ simple: 'The saved copy to undo with cannot be read.', act: 'Make the change by hand instead.' }),
  'team-project': () => ({ simple: 'This is a Team project, so this setting cannot change here.', act: 'Stop the Team project first, or change only what it allows.' }),
  'team-bad-path': () => ({ simple: 'The team’s folder holds a file The Curator does not recognize, so it did not read it.', act: 'Ask the person who sent it to update The Curator.' }),
  'team-over-cap': () => ({ simple: 'The team’s folder is bigger than The Curator allows.', act: 'Ask the person who sent it to share less.' }),
  'no-team-project': () => ({ simple: 'This computer has no Team project.', act: 'Start or join one in Setup.' }),
  'invalid-computer': () => ({ simple: 'This computer’s name for the team cannot be used.', act: 'Name this computer again in Setup.' }),
  'machine-unavailable': () => ({ simple: 'The Curator could not tell which computer this is.', act: 'Name this computer in Setup, then try again.' }),
  // Tasks written by an agent
  'wrong-harness': (c) => ({ simple: 'Only the agent that plans this project can write its Tasks' + (c.harness ? ', and that is ' + cleanName(c.harness) : '') + '.', act: 'Ask that agent, or change who plans in Setup.' }),
  'not-orchestrator': (c) => ({ simple: 'Another agent plans this project' + (c.other ? ': ' + cleanName(c.other) : '') + '.', act: 'Ask that agent, or change who plans in Setup.' }),
  'spec-newer': () => ({ simple: 'The Tasks were written by a newer version of The Curator, so this copy did not change them.', act: 'Update The Curator.' }),
  'spec-unreadable': () => ({ simple: 'The Tasks cannot be read.', act: 'No agent can write over it: put a good copy of it back from your backup, or move it out of its folder. Then the agent that plans can save it again.' }),
  // GitHub (04c and 04d)
  'no-access': () => ({ simple: TEAM_NO_ACCESS.head, act: 'Accept the invitation from GitHub, or ask the person who invited you for access.' }),
  'no-write': () => ({ simple: TEAM_NO_ACCESS.noWrite, act: 'Try again after you have the role.' }),
  unexpected_fields: () => ({ simple: 'That did not work, so nothing was changed.', act: 'Reload the page and try again.' }),
});
/** Every code the store, the routes and the contract name (S-API.md, CONTRACT §6). */
export const REFUSAL_CODES = Object.freeze(Object.keys(REFUSAL_WORDS));
/** The sentence for a refusal, as the screen shows it. Simple never carries the code; Pro adds it in brackets. Total: an unknown code gets the plain fallback. */
export function refusalWords(reason, ctx = {}) {
  const f = Object.prototype.hasOwnProperty.call(REFUSAL_WORDS, reason) ? REFUSAL_WORDS[reason] : null;
  const w = f ? f(ctx && typeof ctx === 'object' ? ctx : {}) : { simple: 'That did not work, so nothing was changed.', act: 'Try again.' };
  const code = typeof reason === 'string' && /^[a-z_-]{2,40}$/i.test(reason) ? reason : '';
  return { simple: w.simple, act: w.act, pro: code ? w.simple + ' (' + code + ')' : w.simple };
}

/**
 * Every sentence above that takes a NAME, rendered with the names it is given,
 * for scripts/test-names-introduced.js. A new named sentence is added here, or
 * the guard cannot see it.
 */
export function namedSentences(n = {}) {
  const b = n.brain, p = n.project, r = n.repo, o = n.org, d = n.domain;
  return [
    ['start.existingDetail', TEAM_START.existingDetail(b)],
    ['start.orgNote', TEAM_START.orgNote(o)],
    ['start.personalNote', TEAM_START.personalNote(r)],
    ['invitation', invitationText({ owner: 'Ana Kos', project: p, download: 'x', code: 'sbi_x' })],
    ['place.mustApprove', TEAM_PLACE.mustApprove(o)],
    ['join.found', TEAM_JOIN.found(p, b)],
    ['join.copyDetail', TEAM_JOIN.copyDetail(d)],
    ['start.projectHead', TEAM_START.projectHead(p)],
    ['seat.needs', TEAM_SEAT.needs(p)],
    ['seat.apartLine', TEAM_SEAT.apartLine(p)],
    ['noAccess.alreadyAccepted', TEAM_NO_ACCESS.alreadyAccepted(o).detail],
    ['noAccess.message', TEAM_NO_ACCESS.message(p, 'ben-demo')],
    ['leave.staysInTitle', TEAM_LEAVE.staysInTitle(b)],
    ['remove.stillReadBody', TEAM_REMOVE.stillReadBody('Cara', b)],
    ['home.needsProject', HOME_WORDS.needsProject(p)],
    ['home.newerSavedDetail', HOME_WORDS.newerSavedDetail([p])],
    ['home.usedBy', HOME_WORDS.usedBy(p)],
    ['home.foundJoin', HOME_WORDS.foundJoin('Ana Kos', p)],
    ['widget.lastWorking', WIDGET_WORDS.lastWorking('Codex', p, '3 hr ago')],
  ];
}

/** Words that left the screens in v4.19.0 (glossary "Never say"). Merge into RETIRED_WORDS when the views stop using them: see W-API.md. */
export const RETIRED_WORDS_V419 = Object.freeze(['Not here yet', 'Another computer', 'first-save', 'its first save', 'Shared project']);

// ── U1 · Setup › Work with other people (v4.19.0) ─────────────────────────
// What the approved pictures leave open: the screen of a Team project that is on
// (no picture), an invitation that does not fit, a press that waits for GitHub.
export const TEAM_SETUP = Object.freeze({
  // the project's line in Setup, and the first level's
  line: TEAM_START.title,
  off: 'Off',
  people: (n) => (n > 1 ? n + ' people' : 'Nobody has joined yet'),
  joinSub: 'With the invitation someone sent you',
  // the place on GitHub
  repoFiles: 'An empty repository is best. Files that are already in it stay as they are.',
  makePrivate: 'Open the repository’s settings on GitHub',
  notOpened: 'GitHub did not open this repository.',
  notOpenedOrg: (repo, org) => 'Check the address, and that your GitHub token is for the ' + repoQ(repo) + '. The owner of the ' + orgQ(org) + ' may have to approve the GitHub token first.',
  notOpenedPerson: (repo) => 'Check the address, and that your GitHub account may open the ' + repoQ(repo) + '.',
  readOnlyBrain: (brain) => 'Not in this list: the ' + brainQ(brain) + '. Your GitHub token there can only read.',
  replaceToken: 'Replace the GitHub token…',
  // who you are, who plans
  nameMissing: 'Write your name. The team sees it beside your tasks.',
  account: 'Your GitHub account',
  noAgentTitle: 'No agent has worked on this project on this computer yet.',
  noAgentLine: 'A Team project needs an agent that writes the tasks. Connect one, say “continue” in it, and come back when it has saved its first handoff.',
  connectAgent: 'Connect an agent harness',
  later: 'It is saved on this computer. The Curator sends it to the team as soon as GitHub allows it.',
  noInvitation: 'The invitation could not be made just now.',
  // an invitation that does not fit
  brainInvite: (brain) => 'This invite code is for the ' + brainQ(brain) + '.',
  brainInviteAct: 'It does not open a Team project. Use it on the page Team’s brain, or ask for an invitation to the project.',
  openTeamBrain: 'Join it on Team’s brain',
  notFound: (project) => 'The ' + projectQ(project) + ' was not found on GitHub.',
  notFoundLine: 'It may have been stopped, or it is so new that GitHub has not confirmed it yet. Try again in a minute, or ask for a new invitation.',
  alreadyIn: 'You already work in this Team project on this computer.',
  openProject: 'Open the project',
  // where the copy goes
  whichDomain: 'Which domain keeps your copy?',
  noDomain: 'Your copy of the project needs a domain, and this computer has none yet.',
  newDomain: 'New domain',
  sameName: 'You already have a project with this name there',
  useIt: 'Use it for the Team project',
  useItDetail: 'Its brief and its full handoffs stay private.',
  useItFirst: 'Tick the box to use your project, or choose another domain for your copy.',
  joined: 'You joined the Team project.',
  joinedNext: 'Next: open the project. Nothing starts until you accept a task there.',
  // the screen of a Team project that is on
  othersHead: 'Other people',
  you: (name) => cleanName(name) + ' (you)',
  started: 'started this project',
  plansHead: 'Who plans the tasks',
  plansNobody: 'Nobody plans the tasks now',
  asked: (name) => cleanName(name) + ' was asked to plan the tasks. Nothing changes until ' + cleanName(name) + ' accepts.',
  saidNo: (name) => cleanName(name) + ' declined to plan the tasks.',
  takeBack: 'Take it back',
  planChoice: 'Who plans the tasks?',
  planOther: 'another person, who has to accept first',
  planLet: 'Let this agent plan',
  planAsk: (person, people) => 'Ask ' + personLabel(person, people),
  planNow: (agent) => 'Your ' + cleanName(agent) + ' plans the tasks now.',
  planBack: 'You took it back. Who plans the tasks stays as it is.',
  planToYou: (owner) => cleanName(owner) + ' asks you to plan the tasks.',
  sendAgain: 'Send it',
  notSentNow: 'The team still sees how far your tasks are',
  shareOn: 'The short handoffs go to the team again.',
  shareOff: 'The short handoffs no longer go to the team.',
  exactTitle: 'Everything that was sent',
  read: 'Read it…',
  exactPreview: 'Nothing was sent yet. This is what the team will get.',
  exactSent: (age) => 'Sent ' + (age || 'earlier') + '. Nothing is left out.',
  files: Object.freeze({
    spec: 'The tasks', me: 'You in this project', member: 'Your name and this computer', team: 'The project and who plans it', answers: 'Your answers to tasks',
    reports: 'How far your tasks are', format: 'The version of this exchange',
  }),
  fileHandoff: (task) => 'The short handoff for ' + task,
  stopTitle: 'Stop this Team project',
  stopCopies: 'Everyone keeps their own copy',
  stopCopiesDetail: 'Anyone can start a new Team project from it',
  stopTasks: 'No more tasks or short handoffs are sent',
  stopTasksDetail: 'Your agents go on with the project on your computers',
  stopStays: 'What was sent stays on GitHub',
  stopStaysDetail: 'Until you delete it there',
  stopButton: 'Stop the Team project',
  stopped: 'This Team project is stopped.',
  left: 'You left the Team project.',
  leftToken: (brain) => TEAM_LEAVE.lastStep + ' Keep it if you still use the ' + brainQ(brain) + '.',
  leftTokenOpen: 'Open your GitHub tokens',
  noOpenTask: 'You have no open task',
  noOpenTaskDetail: 'Nothing goes back',
  noOpenTaskOf: (label) => cleanName(label) + ' has no open task',
  removed: (full) => cleanName(full) + ' is removed from the project.',
  putBack: 'Put back as it was.',
  // the exchange with the team does not work
  troubleTitle: 'The tasks are not exchanged with the team right now.',
  longWait: 'GitHub has not confirmed the newest changes for more than a day.',
  longWaitLine: 'The last confirmed tasks stay in use.',
  newNumber: 'Go on with this computer',
  checked: 'Checked just now.',
  recentWhere: (project) => projectRow(project),
  notListed: 'The project of this change is not on this computer any more.',
});
/** Why the exchange stopped, as a person reads it (T-API §1 reasons). Anything else: The Curator tries again by itself. */
const TEAM_TROUBLE = Object.freeze({
  'team-token-refused': 'GitHub did not accept your GitHub token for the team’s folder.',
  'team-no-access': 'GitHub does not let you into the team’s folder. Ask the person who invited you to give you access on GitHub.',
  'team-needs-write': TEAM_NO_ACCESS.noWrite,
  'team-not-private': 'Everyone on the internet could read the team’s folder, so nothing is sent. Make the repository private on GitHub.',
  'team-wrong-account': 'The GitHub token on this computer belongs to another person than the one who joined.',
  'team-second-writer': 'Another computer sends changes as this one. Nothing was overwritten.',
  'team-overwritten': 'Someone keeps changing your part of the team’s folder, so nothing more is sent today. Ask who it is.',
  'team-push-refused': 'GitHub did not take the change. A rule of the repository may not allow it.',
  'team-index-newer': 'A newer version of The Curator was used on this computer. Update The Curator.',
  'team-offline': 'GitHub could not be reached. The Curator tries again by itself.',
});
/**
 * A person's OTHER computer: Backup brought the Team project, and GitHub tokens
 * never travel. One sentence for Home, the project page, Setup and the widget.
 */
export const TEAM_SEAT = Object.freeze({
  needs: (project) => 'This computer needs your GitHub token to take part in the ' + projectQ(project) + '.',
  who: (login) => (login ? 'Use your GitHub account ' + login + ', the same as on your other computer.' : 'Use the same GitHub account as on your other computer.'),
  sub: 'Team project · GitHub token',
  add: 'Add the GitHub token',
  now: 'This computer takes part now.',
  apart: 'Not on this computer',
  apartLine: (project) => 'This computer does not take part in the ' + projectQ(project) + '. Your other computers go on as before.',
});
export const teamTrouble = (reason) => TEAM_TROUBLE[reason] || 'GitHub did not answer as expected. The Curator tries again by itself.';
/** The reasons a new GitHub token can solve. */
export const TEAM_TOKEN_REASONS = Object.freeze(['team-no-connection', 'team-token-refused', 'team-no-access', 'team-needs-write', 'team-wrong-account', 'no-write']);

/** "What the team sees", line by line (views/setup/flows/team-sent.js). */
export const TEAM_SENT = Object.freeze({
  you: 'You', project: 'The project', also: 'Also sent', body: 'Text',
  numbersWhy: 'Also the app’s version, and a few numbers that tell accounts, computers and changes apart.',
  numbersDoor: 'the numbers and the files as sent',
  unknownTime: 'a time not known', anAgent: 'an agent', otherComputer: 'your other computer', account: (id) => 'GitHub account ' + id,
  app: 'The Curator on this computer',
  joined: (age) => 'joined ' + age, left: (age) => 'left ' + age,
  lastSave: (age) => 'last save ' + (age === 'just now' ? '' : 'about ') + age, noSave: 'no save yet',
  handoffsOn: 'Your short handoffs are sent', handoffsOff: 'Your short handoffs are not sent',
  plansYes: 'You agreed to plan the tasks', plansNo: 'You declined to plan the tasks',
  plans: (name, agent) => cleanName(name) + ' plans the tasks' + (agent ? ', with ' + cleanName(agent) : ''),
  plansYours: (agent) => (agent ? 'Your ' + cleanName(agent) + ' plans' : 'You plan') + ' the tasks',
  plannedBefore: (name) => cleanName(name) + ' planned the tasks before', you2: 'you',
  askedToPlan: (name) => cleanName(name) + ' is asked to plan the tasks', removed: (name) => cleanName(name) + ' is removed', stopped: (age) => 'Stopped ' + age,
  tasks: 'The tasks', tasksBy: (who, age) => 'the list of tasks, written by ' + who + (age ? ', ' + age : ''), agents: 'Agents', goal: 'Goal', decisions: 'Decisions',
  taskNote: 'Note on the task', review: (who) => 'review: ' + who, needs: (ids) => 'after ' + ids, mergeYou: 'you merge it', pr: (pr) => 'pull request ' + pr,
  hadBefore: (who) => who + ' had this task before',
  report: (state) => 'Your agent says: ' + state, reportNote: 'Your agent’s note',
  reviewResult: (r) => 'Your agent’s review: ' + (r === 'approved' ? 'approved' : r === 'changes-requested' ? 'asked for changes' : r), commit: (c) => 'commit ' + c,
  reviewAbout: (task) => 'What was reviewed for ' + task,
  answer: (a, kind) => (a === 'accepted' ? 'You accepted' : a === 'declined' ? 'You declined' : a === 'given-back' ? 'You gave back' : 'You answered ' + a) + (kind === 'review' ? ' the review' : kind === 'build' ? ' the task' : ' (' + kind + ')'),
  handoffHead: (by) => 'Short handoff, written by ' + by,
  format: 'The format of these files', computerNumber: 'This computer', projectNumber: 'This project', projectVersion: 'Changes to this Team project', tasksVersion: 'Changes to the tasks',
  request: 'The request to plan the tasks', plansSince: 'Who plans, since change', plannedSince: (name) => 'Who planned before: ' + cleanName(name) + ', since change', lastOf: (name) => 'The last change used from ' + cleanName(name),
  answerText: (task) => 'The text you answered for ' + task, givenIn: (task) => task + ' was given out in change',
  raw: 'The files as they were sent',
  now: 'plans now',
});

// ── Package D (v4.19.0): the menu-bar and tray widget, beside WIDGET_WORDS ──
export const WIDGET_STATES = Object.freeze({
  openForNeeds: 'Open The Curator to see what needs you',
  openForAll: 'Open The Curator to see everything that needs you',
  notRead: 'This could not be read just now',
  reading: 'Reading…',
  yourComputers: 'Your computers',
  readAgo: (age) => 'Read ' + (age || 'earlier'),
  partReadAgo: (age) => 'Some of this was read ' + (age || 'earlier'),
  thisComputer: 'this computer',
  tipIdle: 'The Curator · quiet',
  tipWork: 'The Curator · an agent is at work',
  /** What lights the corner dot, and how many more. */
  tipWaits: (what, more) => 'The Curator · ' + what + (more > 0 ? ' · ' + more + ' more' : ''),
  tipBoth: (what, more) => 'The Curator · an agent is at work · ' + what + (more > 0 ? ' · ' + more + ' more' : ''),
});

// ── Package K (v4.19.0, F24): what Curator skills an agent has here — ONE set of words for every screen ──
export const SKILLS_WORDS = Object.freeze({ current: 'Up to date', newer: 'Works', older: 'Update available', part: '1 of 2 skills', missing: 'No skills', 'not-checked': CLAUDE_APP_NO_COPY_WORD });
/** What the one skill that is missing would teach; by its folder's name. */
export const SKILL_TEACHES = Object.freeze({ 'my-curator': 'how to use your brain', 'curator-continuity': 'how to continue from a handoff' });
export const SKILLS_PART = (agent, missing) => agent + ' has 1 of the 2 Curator skills. The other one teaches it ' + (SKILL_TEACHES[missing] || 'the rest') + '.';
/** One of the two skills is here: the same three phrasings on the project page (title, line, Pro row) as everywhere. */
export const SKILLS_PART_WORDS = Object.freeze({ title: (agent) => agent + ' has 1 of the 2 Curator skills', line: 'add the missing one', row: 'One of its two skills is missing' });
/** F34 (v4.20.0): an older skill by its name, and what the newest one adds. `version` is the stamp in both SKILL.md (test-skills-older.js): a new stamp needs a new sentence. */
export const SKILLS_NEW = Object.freeze({ version: '4.27.0', text: 'New in them: before you leave you can tell your agent to take the work to the cloud, and later to bring it back.' });
export const SKILLS_OLDER = (names) => {
  const l = (Array.isArray(names) ? names : []).filter((n) => typeof n === 'string' && n);
  const who = l.length > 1 ? 'Its skills ' + l.join(' and ') + ' are' : l.length ? 'Its skill ' + l[0] + ' is' : 'Its Curator skills are';
  return who + ' from an earlier version of The Curator. ' + (l.length === 1 ? 'It still works. ' : 'They still work. ') + SKILLS_NEW.text;
};
export const SKILLS_NONE = (agent) => agent + ' is connected, but it has no Curator skills here.';
export const SKILLS_BOTH_NOW = (agent) => agent + ' has both skills now';

// ═══════════════════════════════════════════════════════════════════════════
//  v4.19.0 · PACKAGE U2 · THE PROJECT PAGES
// ═══════════════════════════════════════════════════════════════════════════
//
// What the pictures 05 to 08c and 12 needed and package W had no sentence for.
// `label` is personLabel()'s answer (a first name, or the full name when two
// people share one). A person's own text is never an argument here.

/** The group head of a harness's drawer when nothing is missing (12b, 12c). */
export const ALREADY_DONE = 'Already done';

export const TEAM_PAGE = Object.freeze({
  nobodyYet: (agent) => 'Orchestrated: your ' + cleanName(agent) + ' plans, nobody has joined yet.',
  nobodyPlans: 'Nobody plans the tasks now.',
  // on a task's line
  declinedBy: (person) => cleanName(person) + ' declined it',
  gaveBack: (person) => cleanName(person) + ' gave it back',
  youDeclined: 'you declined it',
  youGaveBack: 'you gave it back',
  movedTo: (person, age) => (person ? 'moved to ' + cleanName(person) : 'taken back') + (age ? ' ' + age : ''),
  waitingLine: (names) => joinList((names || []).map(cleanName)) + ': ' + WAITING_FOR_GITHUB,
  longWaitTitle: 'GitHub has not confirmed some changes for more than a day.',
  longWaitLine: 'Your agents keep using the last confirmed version of each person’s part.',
  stopped: 'The team’s tasks are not exchanged right now.',
  notSent: (tasks) => (tasks && tasks.length ? 'The handoff for ' + joinList(tasks) : 'A change') + ' was not sent to the team: it seems to contain a password or key.',
  // the accept drawer (07b)
  askedAgain: 'The text changed since you accepted it, so you are asked again.',
  reviewHead: (person) => cleanName(person) + ' asks your agent to review this.',
  goalHead: 'Goal of the project',
  noNote: 'Nothing more was written than the title.',
  removedHidden: 'We removed hidden characters from this text. Your agent gets exactly what you see here.',
  removedGaps: 'We removed long empty gaps from this text. Your agent gets exactly what you see here.',
  removedBoth: 'We removed hidden characters and long empty gaps from this text. Your agent gets exactly what you see here.',
  readToEnd: 'Read the text to its end first.',
  noAgent: 'None of your agents has saved this project yet. Say “continue” in one, ask it to save, then accept.',
  backWith: (label) => 'The task is back with ' + cleanName(label) + '. You can still accept it.',
  accepted: (task) => 'You took ' + task,
  acceptedLine: (agent) => 'Say “continue” in ' + cleanName(agent) + ' to start it.',
  wentBack: (task, label) => task + ' goes back to ' + cleanName(label),
  withHandoff: 'Your last handoff goes with it.',
  giveBack: (task) => 'Give ' + task + ' back',
  seenLater: (label) => cleanName(label) + ' sees it as soon as GitHub can be reached.',
  // who plans
  planAsked: (person) => cleanName(person) + ' asks you to plan the tasks',
  planLine: (label) => 'Until you accept, ' + cleanName(label) + ' plans them.',
  planWhich: 'Which of your agents should plan?',
  planExplain: 'Accept: this agent writes the tasks, gives them out and may merge finished changes. That work runs on your AI plan. Decline: nothing changes.',
  planAccept: 'Accept the planning',
  planTaken: 'Your agent plans the tasks now',
  planKept: (label) => cleanName(label) + ' keeps planning the tasks',
  // somebody came from Home for something that was settled meanwhile
  arrivalGone: 'That is settled by now. These are the tasks as they are.',
  // a change by the wrong person (08c)
  fileOf: Object.freeze({ team: 'Who is in the project', spec: 'The tasks', me: 'Their part in the project', member: 'Their name and computer', answers: 'Their answers to tasks', reports: 'How far their tasks are', format: 'Version' }),
  handoffOf: (task) => 'Short handoff for ' + task,
  theirOwn: (label) => possessive(label) + ' own',
  theChange: (label) => possessive(label) + ' change',
  sameWords: 'The words are the same. Only their order or the spacing changed.',
  moreProjects: 'The same change also touches another project of this team.',
  heldUsed: (label) => 'Your agents use ' + possessive(label) + ' change now',
  heldKept: (label) => 'Your agents keep ' + possessive(label) + ' own version',
  // deleting a project that is a live Team project
  leaveFirst: 'This is a Team project. Leave it first. Your open tasks go back, and then you can delete your copy.',
  stopFirst: 'Other people work on this Team project with you. Stop it first. Everyone keeps their own copy, and then you can delete yours.',
  leaveButton: 'Leave the Team project…',
  stopButton: 'Stop the Team project…',
});

// ═══ U3 (Home and Team's brain, v4.19.0): the sentences §1.3 leaves open ═══
const lowerProjects = (names) => { const t = projectsRow(names); return t.charAt(0).toLowerCase() + t.slice(1); };
export const HOME_U3 = Object.freeze({
  /** "project ticket-search" · "projects a and b" · "3 projects" */
  onProjects: (names) => (names.length > 2 ? names.length + ' projects' : lowerProjects(names)),
  /** "Three people work on project ticket-search" (`n` as a word) */
  peopleWork: (n, names) => n + ' people work on ' + HOME_U3.onProjects(names),
  /** The one-project sentence is HOME_WORDS.usedBy; this one takes several. */
  usedBy: (names) => (names.length === 1 ? HOME_WORDS.usedBy(names[0]) : 'used by your ' + lowerProjects(names)),
  nodeStopped: 'not kept in step right now',
  /** Home's first sentence (v4.19.0, picture 01): where the agents are. Counts only; never "working". */
  where: Object.freeze({
    unknown: 'Where your agents are is not known yet',
    none: 'No agent here yet',
    notThere: (c) => 'none seen on your other ' + (c === 1 ? 'computer' : 'computers'),
    there: (n, c) => n + ' on your other ' + (c === 1 ? 'computer' : 'computers'),
    here: (n, k) => (k === 1 ? 'One agent' : n + ' agents') + ' here',
    noHere: 'No agent here',
    people: (n) => 'and ' + n + ' other ' + (n === 1 || n === 'one' ? 'person' : 'people') + ' on your Team projects',
  }),
  newerFrom: (n) => 'newer handoffs from ' + n + (n === 1 ? ' computer' : ' computers'),
});
/** Team's brain › one Shared Brain › Projects: who reads it, and the Team projects to join. */
export const TEAM_PROJECTS = Object.freeze({
  head: 'Projects',
  /** The search for Team projects failed: never drawn as "none" (second review 11). */
  searchFailed: 'The Curator could not look for Team projects just now.',
  usedBy: (names) => { const t = HOME_U3.usedBy(names); return t.charAt(0).toUpperCase() + t.slice(1); },
  /** HOME_WORDS.foundJoin as a row and its button: [sentence, "Join…"]. */
  found: (owner, project) => { const t = HOME_WORDS.foundJoin(owner || 'Someone', project); const i = t.lastIndexOf(' · '); return [t.slice(0, i), t.slice(i + 3)]; },
});
/** Deleting a domain that holds a live Team project: leave or stop it first (one line per project). */
export const DELETE_TEAM = Object.freeze({
  leave: 'This is a Team project. Leave it first, then delete the domain.',
  stop: 'This is a Team project. Stop it first, then delete the domain.',
  leaveDoor: 'Leave it in Setup',
  stopDoor: 'Stop it in Setup',
  unread: 'The Curator could not check whether other people work in this domain. If they do, they will not be told, and your open tasks stay with you.',
  unreadOk: 'Delete it anyway',
});

const HEALTH_WRITE_LABELS = new Set([
  'health-fix', 'index-rebuild-apply', 'broken-links-apply',
  'orphan-rescue-apply', 'semantic-dupe-merge', 'semantic-dupes-merge-batch',
]);

/** What another write is, and where, as a person says it (its label is a program's word: "ingest"). */
export function writingWords(label, domain) {
  const l = String(label || '').trim();
  const d = typeof domain === 'string' ? domain.trim() : '';
  if (l === 'ingest' || l === 'batch add') return d ? 'A source is being added to ' + d : 'A source is being added';
  if (HEALTH_WRITE_LABELS.has(l)) return d ? 'Wiki health is changing pages in ' + d : 'Wiki health is changing pages';
  if (l === 'delete-domain') return d ? d + ' is being deleted' : 'A domain is being deleted';
  if (l === 'rename-domain') return d ? d + ' is being renamed' : 'A domain is being renamed';
  if (l === 'project-delete') return d ? 'A project in ' + d + ' is being deleted' : 'A project is being deleted';
  if (l === 'project-rename') return d ? 'A project in ' + d + ' is being renamed' : 'A project is being renamed';
  if (l.startsWith('sharedbrain-')) return d ? 'A Shared Brain action is writing to ' + d : 'A Shared Brain action is writing';
  return d ? 'Something else is being saved in ' + d : 'Something else is being saved';
}

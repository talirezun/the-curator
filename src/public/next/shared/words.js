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
export const CLAUDE_CODE_TERMINAL = 'Claude Code (terminal)';
export const HANDOFF = 'handoff';
export const LATEST_HANDOFF = 'Latest handoff';
/** Agents' brain tab (was "Next session"). */
export const HANDOFFS_TAB = 'Handoffs';
export const HANDOFFS_WEEK = 'Handoffs · last 7 days';
export const OLDER_HANDOFFS = 'Older handoffs';
// §A (integrator, 2026-12-06, the cold gate on v4.13.0): "older" has ONE meaning —
// a save REPLACED by a later save of the same stream (its headline kept). The
// list of other streams' latest handoffs (each kept in full) is "Earlier work".
export const EARLIER_WORK = 'Earlier work';
export const EVERY_SAVE = 'Every save';
export const SAVE = 'save';

// Live words: ONE meaning each. "open now" = its connection to The Curator is
// running on this computer; "in use now" = it called in the last 10 minutes;
// "used ‹age›" = its last call.
export const OPEN_NOW = 'open now';
export const IN_USE_NOW = 'in use now';
/** Followed by an age ("used 3 days ago"). */
export const USED = 'used';
export const SET_UP_LATER = 'Set up later';

/** Snooze — optional needs only, this computer only. */
export const NOT_NOW = 'Not now · back in 3 days';
/** `day` is already formatted by the caller ("Tue 8 Dec"). */
export const SNOOZED = (n, day) => n + ' snoozed · back ' + day;

/** Another computer: never live, always as of its backup. */
export const AS_OF_BACKUP = (age) => 'as of its backup ' + age;
export const AUTO_BACKUP = 'Back up automatically while The Curator is open · every 15 min · sends only';

export const WHO_CAN_CONTINUE = 'Who can continue on this computer';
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
export const TASKS = 'Tasks';
export const BOARD = 'Board';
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

export const TASK_STATES = Object.freeze(['To do', 'In progress', 'In review', 'Merged', 'Blocked', 'Canceled']);

// ── Pro is a free VIEW, never a plan (v4.15.1, the cold gate on Setup) ────
// A newcomer read the rail's PRO tile and Home's "More in Pro · Turn on Pro"
// as a paid upgrade. ONE source for the words that say what it is: the rail
// tile's tooltip AND accessible description (shared/pro.js PRO_TOOLTIP reads
// this), and Home's quiet line.
export const PRO_VIEW_TIP = 'Pro view: more detail and controls. Free.';
export const PRO_VIEW_HINT = 'More detail in Pro view (free)';
export const PRO_VIEW_TURN_ON = 'Turn on';

// ── First-use glosses in Setup (v4.15.1, cold gate item 6) ────────────────
// One short line each, from docs/glossary.md's "What it means" column, shown
// where Setup first uses the word (Simple and Pro alike).
export const GLOSS_DOMAIN = 'A domain is one subject area with its own wiki, for example “Early computing”.';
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
  'Session start', 'SESSION START', 'Next session', 'Recent sessions', 'Past sessions', 'add-ons', 'Curator part',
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

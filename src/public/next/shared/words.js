/**
 * shared/words.js — v4.13.0 "Who is working, handoffs, and what they read".
 *
 * ONE place for the words the four v4.13.0 packages share (CONTRACT §2,
 * written verbatim by P1 as its first commit; P2–P4 branch after it). A word
 * here changes only by a dated contract amendment (§A).
 *
 * Retired on Agents' brain screens (a stale-word scan pins them, like V-4's):
 * "note", "session", "Next session", "Recent sessions", "Past sessions",
 * "stream", "run", "Knowledge", "Copy the drafting request",
 * "Suggest a reading plan".
 */

/** One saved working state, the thing the next agent picks up. */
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
export const FOUNDATIONAL = 'Foundational documents';

/** Words that leave Agents' brain screens in v4.13.0 (the stale-word scan). */
export const RETIRED_AGENTS_WORDS = Object.freeze([
  'note', 'session', 'Next session', 'Recent sessions', 'Past sessions',
  'stream', 'run', 'Knowledge', 'Copy the drafting request', 'Suggest a reading plan',
]);

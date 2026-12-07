/**
 * shared/verbs.js — THE VERB LIST (kit v1).
 *
 * One name per action, app-wide. The 2026-11-27 inventory found one verb
 * under four names (Refresh · Re-check · Check again · Back up now) and a fifth
 * on the domain page. New views name these buttons from here.
 *
 * NOT MIGRATED IN KIT v1: the existing buttons keep their words until their
 * view is rebuilt on the kit (phases 2–5), because many shipped suites pin
 * those words and a rename belongs with the rebuild that owns the screen.
 */

/** Re-read a state that may have changed (was Refresh / Re-check). */
export const CHECK_AGAIN = 'Check again';
/** Send and receive with the GitHub backup. */
export const BACK_UP_NOW = 'Back up now';
/** Join this app to something outside it (an agent, a provider, a repo). */
export const CONNECT = 'Connect';
/** Put a new thing into a list (a source, a document, a domain). */
export const ADD = 'Add';
/** Show a thing in the reader or its own page. */
export const OPEN = 'Open';

// ── v4.12.0 "computers" (CONTRACT §9; package A owns the words, B and C use them) ──
/** Give this computer a name others see. */
export const RENAME = 'Rename';
/** The name drawer's one action. */
export const SAVE_THE_NAME = 'Save the name';
/** Agent harnesses → the Handoffs tab's needs home (v4.13.0, N-9 / §6-6:
 *  the tab is renamed, the needs home moves with it; the export keeps its
 *  name so every importer reads the new word). */
export const FIX_IT_IN_HANDOFFS = 'Fix it in Handoffs ›';
export const FIX_IT_IN_NEXT_SESSION = FIX_IT_IN_HANDOFFS;
/** A Set up later row: this harness is used here after all. */
export const I_USE_IT = 'I use it';
/** The originals row → its drawer. */
export const SEE_WHICH_FILES = 'See which files ›';
/** Reveal a domain's original files (macOS / Windows). */
export const SHOW_IN_FINDER = 'Show in Finder';
export const SHOW_IN_EXPLORER = 'Show in Explorer';
/** Copy the originals list. */
export const COPY_THE_LIST = 'Copy the list';
/** The previewed garbled-names fix. */
export const FIX_GARBLED_NAMES = (n) => 'Fix ' + n + ' garbled file name' + (n === 1 ? '' : 's');

// Live words: ONE meaning each (design-principles §6). "used" is a call to The
// Curator; "saved" is a save of working state; never swapped.
export const IN_USE_NOW = 'in use now';
export const USED = 'used';
export const SAVED = 'saved';
export const SETUP_NOT_KNOWN = 'setup not known here';
export const OTHERS_HONESTY = 'For other computers we only know what they saved — not their setup.';
export const AS_OF_BACKUP = (age) => 'as of its last backup, ' + age;
/** v4.12.0 fix round 2 (H1): another computer's newer saves that are on
 *  GitHub but not here yet — ONE wording on Home, Agents' brain and Backup. */
// Fix round 1 (cold gate 6): ONE unit for what waits from another computer — handoffs
// (Home's Back up now row, Agents' brain's lanes and Backup's node all say it).
export const SAVES_WAITING = (n) => (n === 1 ? '1 newer handoff waiting on GitHub · Back up now brings it in'
  : n + ' newer handoffs waiting on GitHub · Back up now brings them in');
/** H2 (fix round 3): changes sent to GitHub since another computer's last
 *  backup. Said as what is KNOWN: a backup that only brings changes in makes
 *  no commit, so that computer may already have them. */
export const SENT_SINCE_LAST_BACKUP = (n, name) => n + ' sent since ' + (name || 'its') + (name ? '’s' : '') + ' last backup';

export const VERBS = Object.freeze({
  CHECK_AGAIN, BACK_UP_NOW, CONNECT, ADD, OPEN,
  RENAME, SAVE_THE_NAME, FIX_IT_IN_NEXT_SESSION, FIX_IT_IN_HANDOFFS, I_USE_IT, SEE_WHICH_FILES, SHOW_IN_FINDER, SHOW_IN_EXPLORER, COPY_THE_LIST,
});

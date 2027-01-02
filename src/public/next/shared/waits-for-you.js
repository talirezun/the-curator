/**
 * shared/waits-for-you.js — v4.24.1 (owner, 2026-12-24): WHICH NEEDS LIGHT THE DOT on the menu bar icon (Mac) and the
 * tray icon (Windows). PURE.
 *
 * "Needs you" lists everything a person could do; most of it can wait for days (notes to send, an update, a choice in
 * Health), so a dot for all of it was on all the time and said nothing. The dot is for what stands still until this
 * person answers. ONE list, by kind; every kind has to choose, and scripts/test-waits-for-you.js refuses a kind that
 * Home can show and that is not named here. A quiet kind stays in the menu under "Needs you", unchanged.
 */
import { NEED_CLASSES } from './project-mark.js';

export const LIGHTS_THE_DOT = Object.freeze({
  // an agent stands still
  question: true,                      // an agent asks, or its task is blocked
  merge: true,                         // a task waits for this person's merge
  // a person in a team waits
  offer: true,                         // a task or a review to accept, a request to plan
  // backup does not run
  'backup:last-run-failed': true,
  'backup:token-refused': true,
  'backup:merge-stopped': true,
  // the owner's own two (2026-12-24)
  'backup:secret-in-repo': true,       // a password or key is in the backup
  'backup:stale-changes': true,        // changes not backed up for 3 days (Backup never set up: no such need)

  // ── quiet: in the menu, never the dot ──
  'held-back': false,                  // somebody's part was changed by another account
  'not-sent': false,                   // a handoff with a password in it stayed here
  'team-stopped': false,
  'backup:never-backed-up': false,
  'backup:nested-repo': false,
  'backup:lane': false,                // the fast connection between computers; Backup itself goes on
  incoming: false,                     // another computer's newer handoffs wait in the backup
  folders: false,
  ...Object.fromEntries(NEED_CLASSES.map((c) => ['project:' + c, false])),
  'team-pages': false,                 // pages ready to send to a Shared Brain
  health: false,
  model: false,
  cloud: false,                        // saves of Claude & ChatGPT; a question of theirs is `question`
  pass: false,                         // work in the cloud that he may bring back
  // Setup's own list
  setup: false,
  'setup:project': false,
  'setup:harness': false,
  'setup:commit': false,               // notes to send
  'setup:sent': false,                 // the grey cards about agent instructions (v4.26.0): counted nowhere
  'setup:github': false,               // a token that a Shared Brain or a private document needs, or Backup's that still works and ends soon
  'setup:section': false,
  'setup:start': false,
});

const has = (k) => Object.hasOwn(LIGHTS_THE_DOT, k);

/** A row of Home (home/model.js homeNeeds, homeLevels) → its kind in the list above; null for one the list does not know. */
export function needKind(it) {
  if (!it || typeof it !== 'object') return null;
  const key = typeof it.key === 'string' ? it.key : '';
  const known = (k) => (has(k) ? k : null);
  if (it.cls === 'tasks') return it.question ? 'question' : 'merge';
  if (it.cls === 'asks') return 'question';
  // An order that no longer matches waits for the person for certain; a check that did not come is taken over by the next round.
  if (it.cls === 'pass' || it.cls === 'stuck') return it.order === true ? 'question' : 'pass';
  if (/^left:/.test(key)) return key === 'left:github:backup' && it.stopped === true ? 'backup:token-refused' : known('setup:' + key.split(':')[1]);
  if (/^backup:/.test(key)) return known(key);
  if (it.brain === 'agents') {
    if (key === 'agents:folders') return 'folders';
    if (it.fix && it.fix.kind === 'back-up-now') return 'incoming';
    return known(/^agents:/.test(key) ? 'project:' + it.cls : String(it.cls || ''));
  }
  return { team: 'team-pages', you: 'health', models: 'model', setup: 'setup', cloud: 'cloud' }[it.brain] || null;
}

/** Does this need light the dot? Only what is certain to wait for the person; a grey row ("When you have time") never. */
export function waitsForYou(it) {
  const kind = needKind(it);
  return it != null && it.calm !== true && it.level !== 'grey' && kind !== null && LIGHTS_THE_DOT[kind] === true;
}

/**
 * shared/route.js — v4.17.0 (package B). Contract §3.6. PURE.
 *
 * v4.19.0 (F8): ONE time per mark, in Pro too, and always an age from
 * shared/format.js, never a raw timestamp. A row whose own words already say
 * the age passes `{aged: true}` and the mark leaves its age out.
 *
 * `routeOf(thing, facts)` turns a RouteFact (how a thing reaches another
 * computer: through The Curator, through git, or not at all) into the words
 * and icon a row shows. B serves the facts inside `Item.route` /
 * `DetailRow.route`; the words come from here, never from a server string.
 *
 * @typedef {{simple: string, pro: string}} Words
 * @typedef {Object} RouteFact
 * @property {'curator'|'git'|'here'} route
 * @property {('backup'|'lane'|'local'|'team'|null)} via   curator only; git and here: null
 * @property {(string|null)} at                     WHEN, ISO UTC, or null
 * @property {(string|{name: string}|null)} from    another computer's name, or null; via 'team': the person
 * @property {('ok'|'uncommitted'|'unpushed'|'behind'|'untracked'|'unknown')} state  git only
 * @property {{branch?: string, commit?: string, fetchedAt?: string, file?: string}} detail
 *
 * Words (never "pulled … ago": git keeps no pull time; another computer's facts always "as of …"):
 *   curator/backup "via Backup · 4 days ago" · curator/local "saved on this computer · 2 hr ago" ·
 *   curator/lane "kept in step · 1 min ago" (Pro "fast lane: sent 1 min ago") ·
 *   curator/team "from Ana Kos, as of their last update, 14 min ago" (v4.19.0: another PERSON's part) ·
 *   git ok "from the project's repository · changed today" · uncommitted "not committed yet · your other
 *   computers won't get it" · behind "older here · update it with git pull" (B amendment: the contract's
 *   "pull the project's repository" trips the glossary's retired bare "pull") · here "this computer only".
 *
 * B amendment (§3.6): a third, optional argument `{now}` (ms) for the ages;
 * `facts === null` (or an unknown route) → null (the row draws no mark).
 * Ages come from the kit's ONE formatter (shared/format.js fmtAge).
 */
import { fmtAge, withAge } from './format.js';
import { PERSON_AS_OF, cleanName } from './words.js';

export const ROUTES = Object.freeze(['curator', 'git', 'here']);
export const ICON_OF_ROUTE = Object.freeze({ curator: 'curator', git: 'git', here: 'computer' });
export const GIT_STATES = Object.freeze(['ok', 'uncommitted', 'unpushed', 'behind', 'untracked', 'ignored', 'unknown']);
const NOT_THERE = 'your other computers won’t get it';

const str = (v) => (typeof v === 'string' && v ? v : '');

/**
 * @param {*} thing  the item or row the fact belongs to (kept for the caller's context)
 * @param {RouteFact|null} facts
 * @param {{now?: number, aged?: boolean}} [o]  aged: the row already says the time
 * @returns {{route: ('curator'|'git'|'here'), icon: ('curator'|'git'|'computer'), words: Words, at: (string|null)}|null}
 */
export function routeOf(thing, facts, { now = Date.now(), aged = false } = {}) { // eslint-disable-line no-unused-vars
  if (!facts || typeof facts !== 'object' || !ROUTES.includes(facts.route)) return null;
  const at = str(facts.at) && Number.isFinite(Date.parse(facts.at)) ? facts.at : null;
  // v4.19.0: a person's part names the person (a name, or the server's FROM), cleaned like every name.
  const from = facts.via === 'team' ? cleanName(str(facts.from) || str(facts.from && facts.from.name)) || 'someone in the team' : str(facts.from);
  // Another computer's fact keeps its "as of": without it the mark would read as now.
  const age = at && !(aged && !from) ? fmtAge(at, now) : null;
  const d = facts.detail && typeof facts.detail === 'object' ? facts.detail : {};
  // Another computer's fact is always "as of" its time (its clock, its backup).
  const when = (lead) => (from ? lead + ' · as of ' + (age || 'a time not known') : withAge(lead + ' ·', age).replace(/ ·$/, ''));
  let simple;
  let pro;
  if (facts.route === 'curator') {
    const via = facts.via === 'lane' || facts.via === 'local' || facts.via === 'team' ? facts.via : 'backup';
    if (via === 'team') {
      simple = 'from ' + from + ', ' + PERSON_AS_OF(age);
      pro = simple;
    } else if (via === 'lane') {
      simple = when(from ? 'kept in step from ' + from : 'kept in step');
      pro = from ? 'fast lane: sent by ' + from + ' · as of ' + (age || 'a time not known') : withAge('fast lane: sent', age);
    } else if (via === 'local') {
      simple = when('saved on this computer');
      pro = simple;
    } else {
      simple = when(from ? 'from ' + from + ' via Backup' : 'via Backup');
      pro = simple;
    }
  } else if (facts.route === 'git') {
    const state = GIT_STATES.includes(facts.state) ? facts.state : 'unknown';
    if (state === 'uncommitted') simple = 'not committed yet · ' + NOT_THERE;
    else if (state === 'untracked') simple = 'not in the project’s repository yet · ' + NOT_THERE;
    // v4.17.1 (B3): the repository's own rules keep it off git — the person's choice.
    else if (state === 'ignored') simple = 'kept on this computer (git-ignored)';
    else if (state === 'unpushed') simple = 'not pushed yet · ' + NOT_THERE;
    else if (state === 'behind') simple = 'older here · update it with git pull';   // B: the glossary retires a bare "pull" (Backup); "git pull" is allowed
    else simple = age ? 'from the project’s repository · ' + withAge('changed', age) : 'from the project’s repository';
    if (from) simple += ' · as of ' + (age || 'a time not known');
    const bits = [];
    if (str(d.branch)) bits.push(d.branch + (str(d.commit) ? ' @ ' + d.commit : ''));
    else if (str(d.commit)) bits.push(d.commit);
    // The one time: the words' own ("changed 2 hr ago", "as of …"), else the fetch a
    // "behind"/"not pushed" is judged by, else the last commit.
    const fetched = str(d.fetchedAt) ? fmtAge(d.fetchedAt, now) : null;
    if (!from && !(state === 'ok' && age) && !aged) {
      if (fetched && (state === 'behind' || state === 'unpushed' || !age)) bits.push('as of the last fetch, ' + fetched);
      else if (age) bits.push('last commit ' + age);
    }
    pro = simple + (bits.length ? ' · git ' + bits.join(' · ') : '');
  } else {
    simple = age ? 'this computer only · ' + withAge('set', age) : 'this computer only';
    pro = simple + (str(d.file) ? ' · ' + d.file : '');
  }
  return { route: facts.route, icon: ICON_OF_ROUTE[facts.route], words: { simple, pro }, at };
}

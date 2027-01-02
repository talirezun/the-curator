/**
 * shared/needs-snooze-rule.js — WHAT A PERSON MAY PUT AWAY, AND FOR HOW LONG (v4.13.0 N-8; v4.26.0, the owner's
 * rule of 2026-12-28: "users need to have an option to dismiss it", picture 9). PURE — no DOM, no fetch, no I/O —
 * imported by the server (src/routes/needs.js, which refuses what this module refuses), by the views and by the
 * widget's reading (brain/glance.js). ONE rule for all.
 *
 * TWO WAYS, never mixed:
 *   Not now  a thing that still IS so. It comes back: a SERIOUS one after one day, any other after three; at once
 *            when it CHANGES (its fingerprint differs) or gets worse (`n` grew, gotWorse()). A small line with ◆ says
 *            it meanwhile. A serious one stays in every ◆ count while it lasts (countsWhilePutAway); another leaves it.
 *            Not now is never a yes: nothing starts by it and nothing is spent.
 *   OK       a thing that HAPPENED. That very happening (key + fingerprint) is gone for good; the next one is a new card.
 *            Only for the matters of OK_MATTERS, a closed list. What may lose data, a secret in the backup, a refused
 *            key, money, an agent that can't work and an unfinished erasure (NEVER_FOR_GOOD) can never be on it.
 * This computer only.
 *
 * KEY GRAMMAR (closed):
 *   you:<domain>:health-choices
 *   agents:<domain>/<project>:<harnessId>:<reasonId>
 *   <one of NEED_SPACES>[:<id>]                       Home's, a project's and Backup's other rows
 *   ok:<one of OK_MATTERS>:<id>                       OK only
 */

const DAY_MS = 24 * 60 * 60 * 1000;
export const SNOOZE_MS = 3 * DAY_MS;
export const SERIOUS_MS = DAY_MS;
export const SNOOZE_MAX_ITEMS = 200;
/** OKs kept (the newest): each place holds one, so this many places at once are never reached in daily use. */
export const OK_MAX_ITEMS = 400;

/** The harness-level reasons. v4.17.0 (A9): 'skills-old' is no longer produced; a snooze stored before still reads. */
export const SNOOZABLE_REASONS = Object.freeze(['skills-old', 'instructions-old', 'set-up-later', 'no-save-yet', 'folder-not-set', 'no-skills', 'no-instructions']);
/** An agent can't work, or writes to the wrong place: one day, and counted meanwhile. */
export const SERIOUS_REASONS = Object.freeze([
  'saves-under-another-name', 'not-connected', 'not-connected-here', 'wrong-project', 'instructions-cut-off', 'failed', 'refused', 'cost',
]);
/** The one `you:` reason. */
export const HEALTH_CHOICES = 'health-choices';

/** The other rows' first word. `true` = serious. */
export const NEED_SPACES = Object.freeze({
  backup: true,        // Backup's needs: data may be lost, a secret is in the backup, a refused token (the lane: below)
  cant: true,          // an agent can't work (the red rows), by its harness
  refused: true,       // a token GitHub refused
  models: true,        // a model that is gone, or costs more: money
  asks: true,          // an agent's question: it stands still until the answer
  way: true,           // a project's words do not reach the other computers
  clash: true,         // two agents write over the same handoff
  pass: true,          // a task that was to go to the cloud stands still, or main was changed: one day
  left: false,         // Setup's items on Home (its GitHub ones: below)
  cloud: false, tasks: false, team: false, setup: false, need: false, prj: false,
  offer: false, 'held-back': false, 'not-sent': false, 'team-stopped': false,
});
/** The two whose space alone does not say it. */
const EXCEPT = Object.freeze([[/^backup:lane$/, false], [/^left:github:/, true]]);

/** What may be put away with OK: things that happened once, and nothing is lost by not seeing them again. */
export const OK_MATTERS = Object.freeze([
  'handoff-cut',       // part of a handoff was cut when it was saved
  'not-done',          // a press of this person did not work; nothing was changed
  'done-partly',       // a press did part of it, and the card said which
]);
/** …and what never may, by name. A test holds the two lists apart, here and at the server. */
export const NEVER_FOR_GOOD = Object.freeze([
  'backup', 'folder-not-in-backup', 'two-histories', 'two-writers', 'save-stops-backups', 'settings-file',
  'secret-in-backup', 'key-refused', 'money', 'agent-cant-work', 'erase-member',
]);

/**
 * The P7-4 reason WORD (shared/status.js NEEDS_REASONS) → its id here, so the
 * views key a need the same way everywhere. A word with no id is not snoozable.
 */
export const REASON_ID_OF_WORD = Object.freeze({
  'Instructions old': 'instructions-old',
  'No save yet': 'no-save-yet',
  'Set up later': 'set-up-later',
  // Serious: one day.
  'Saves under another name': 'saves-under-another-name',
  'Not connected': 'not-connected',
  'Not connected here': 'not-connected-here',
  'Wrong project': 'wrong-project',
  'Instructions cut off': 'instructions-cut-off',
  'Folder not set': 'folder-not-set',
  'No skills': 'no-skills', '1 of 2 skills': 'no-skills',
  'No instructions': 'no-instructions',
});

const SLUG = '[a-z0-9][a-z0-9._-]{0,63}';
const HARNESS = '[a-z0-9][a-z0-9-]{0,39}';
const YOU_RE = new RegExp(`^you:(${SLUG}):(${HEALTH_CHOICES})$`, 'i');
const AGENTS_RE = new RegExp(`^agents:(${SLUG})/(${SLUG}):(${HARNESS}):([a-z0-9-]{1,40})$`, 'i');
const SPACE_RE = /^([a-z-]{2,20})(?::[A-Za-z0-9._\/@#+:-]{1,170})?$/;
const OK_RE = /^ok:([a-z-]{2,30}):[A-Za-z0-9._\/@#+:-]{1,160}$/;
const FINGERPRINT_RE = /^[A-Za-z0-9._:-]{1,128}$/;

/** The key for a domain's Health choices. */
export function healthChoicesKey(domain) { return `you:${domain}:${HEALTH_CHOICES}`; }
/** The key for one harness's reason on one project. */
export function harnessNeedKey(domain, project, harnessId, reasonId) { return `agents:${domain}/${project}:${harnessId}:${reasonId}`; }

/** An id as a key holds it: what the grammar cannot write (a name in another alphabet) becomes a digest. */
export function keyId(v) {
  const s = String(v == null ? '' : v);
  return /^[A-Za-z0-9._\/@#+:-]{1,100}$/.test(s) ? s : 'h-' + fnv1a(s);
}

/** May this key be put off with Not now? Total: false for anything else (an OK's key too). */
export function isSnoozable(key) {
  if (typeof key !== 'string' || key.length > 200 || /[\r\n]/.test(key)) return false;
  if (YOU_RE.test(key) || key === 'agents:folders' || key === 'agents:incoming') return true;
  const m = AGENTS_RE.exec(key);
  if (m) return SNOOZABLE_REASONS.includes(m[4]) || SERIOUS_REASONS.includes(m[4]);
  const s = SPACE_RE.exec(key);
  return !!s && Object.hasOwn(NEED_SPACES, s[1]);
}
/** One day, and still counted while it is put off. */
export function isSerious(key) {
  if (!isSnoozable(key)) return false;
  const m = AGENTS_RE.exec(key);
  if (m) return SERIOUS_REASONS.includes(m[4]);
  const x = EXCEPT.find(([re]) => re.test(key));
  return x ? x[1] : NEED_SPACES[SPACE_RE.exec(key)?.[1]] === true;
}
/** The number on Home, the rail, the widget and the menu bar keeps counting it. */
export const countsWhilePutAway = isSerious;
export function snoozeMs(key) { return isSerious(key) ? SERIOUS_MS : SNOOZE_MS; }

export function okKey(matter, id) { return `ok:${matter}:${keyId(id)}`; }
/** May this key be put away for good? Only a matter of the closed list, and never one of NEVER_FOR_GOOD. */
export function isOkKey(key) {
  const m = typeof key === 'string' && key.length <= 200 && !/[\r\n]/.test(key) ? OK_RE.exec(key) : null;
  return !!m && OK_MATTERS.includes(m[1]) && !NEVER_FOR_GOOD.includes(m[1]);
}

/** How many there are has really grown (1 change more is the same matter; twice as many, and ten more, is not). */
export function gotWorse(was, is) { return Number.isFinite(was) && Number.isFinite(is) && is > Math.max(was * 2, was + 10); }

export function isFingerprint(v) { return typeof v === 'string' && FINGERPRINT_RE.test(v); }

/** FNV-1a 32-bit, hex — a short stable digest, no crypto needed (not a secret). */
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * What the need SAYS, as a short digest: its key, its count and its words.
 * When any of them changes (3 Health choices become 4, the skills go from one
 * old to two), the fingerprint differs and the need comes back at once.
 * `item`: { key, count?, word?, detail?, n? }; `n` is no part of it: it may grow a little (gotWorse).
 */
export function fingerprintOf(item) {
  const o = item && typeof item === 'object' ? item : {};
  const parts = [
    String(o.key || ''),
    Number.isFinite(o.count) ? String(o.count) : '',
    typeof o.word === 'string' ? o.word : '',
    typeof o.detail === 'string' ? o.detail : '',
  ];
  return 'f1-' + fnv1a(parts.join('\u0000'));
}

/**
 * Is this need snoozed NOW? False once `now ≥ until`, when the fingerprint
 * differs (it changed), when the key is not snoozable, or with no entry.
 * `entry`: { key, until, fingerprint } (GET /api/needs/snooze's item).
 */
export function isSnoozed(item, entry, now = Date.now()) {
  if (!item || !entry || typeof entry !== 'object') return false;
  if (!isSnoozable(item.key) || entry.key !== item.key) return false;
  const until = Date.parse(entry.until);
  if (!Number.isFinite(until) || now >= until || tooFar(entry.key, until, now) || gotWorse(entry.n, item.n)) return false;
  return entry.fingerprint === fingerprintOf(item);
}

/** An "until" further away than the rule ever gives: the clock was wrong when it was pressed, so it does not count. */
export function tooFar(key, until, now) { return until - now > snoozeMs(key) + 5 * 60 * 1000; }

/** Is this very happening put away for good? */
export function isOkd(item, entry) {
  return !!item && !!entry && entry.ok === true && isOkKey(item.key) && entry.key === item.key && entry.fingerprint === fingerprintOf(item);
}

// ── matters that stand on more than one page: one key and one wording for all of them ──
/** An agent's question about one task, here or in the cloud (Home, its project). The words are the question, without the marks around it. */
export const askItem = (domain, project, task, question) => ({ key: 'asks:' + keyId(domain + '/' + project + ':' + task),
  word: String(question || '').replace(/\s+/g, ' ').trim().replace(/^[“"]|[”"]$/g, '') });
/** Whether a merge task was checked by a named reviewer other than its builder: 'none'|'passed'|'asks'|'changed'. Pure. */
export function checkStateOf(t) {
  if (!t || typeof t !== 'object') return 'none';
  const by = typeof t.byAgent === 'string' ? t.byAgent : t.by;
  const revBy = typeof t.reviewAgent === 'string' ? t.reviewAgent : t.review;
  const hasReviewer = typeof revBy === 'string' && revBy.trim() !== '' && revBy !== by;
  const rev = hasReviewer && t.reviewed && typeof t.reviewed === 'object' ? t.reviewed : null;
  if (rev && rev.result === 'approved') return rev.outdated ? 'changed' : 'passed';
  if (rev && rev.result === 'changes-requested') return rev.outdated ? 'changed' : 'asks';
  return 'none';
}
/** One merge task's snooze item (Home, its project): same key and fingerprint on every page. Pure. */
export function mergeItem(domain, project, t) {
  const x = t && typeof t === 'object' ? t : {};
  const title = String(x.title == null ? '' : x.title).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const head = [String(x.id || '').trim(), title].filter(Boolean).join(' ');
  const check = typeof x.check === 'string' ? x.check : '';
  return {
    key: 'tasks:' + keyId(domain + '/' + project + ':' + String(x.id || '')),
    word: [head, x.clash === true ? 'clash' : '', x.closed === true ? 'closed' : '', check].filter(Boolean).join(' · '),
  };
}
/** "The code folder exists twice" (Home, its project): one key for the matter, however many copies. Pure. */
export const copyItem = (domain, project) => ({ key: 'need:' + keyId(domain + '/' + project + ':copy'), word: 'exists twice' });
/** Work in the cloud (Home): three days, comes back when the number of tasks changes. */
export const passItem = (domain, project, words) => ({ key: 'tasks:' + keyId(domain + '/' + project + ':in-cloud'), word: String(words || '') });
/** A task that was to go to the cloud stands still, or main was changed: one day. */
export const notSentItem = (domain, project, task, kind) => ({ key: 'pass:' + keyId(domain + '/' + project + ':' + task + ':' + kind), word: kind });
/** The exchange with a team stopped (Home, its project). A token GitHub refused is serious; each reason is its own matter. */
export const teamStoppedItem = (domain, project, reason, words) => ({ key: (/token-refused$/.test(reason || '') ? 'refused:' : 'team-stopped:') + keyId(domain + '/' + project), word: String(reason || words || '') });
/** An agent that can't work (Home, its project). `detail`: the row's own words. */
export const cantItem = (harness, detail) => ({ key: 'cant:' + keyId(harness), word: typeof detail === 'string' ? detail : '' });
/**
 * One of Backup's needs (GET /api/sync/status `needs`), on Home and on Backup. Its Not now ends when a backup worked (the
 * server drops it then, routes/needs.js), when far more changes wait (`n`), and with each further secret or folder (`count`).
 */
export function backupItem(need) {
  const count = Number.isInteger(need.count) ? need.count : null;
  return { key: 'backup:' + keyId(need.id), ...(typeof need.code === 'string' && need.id !== 'token-refused' ? { word: need.code } : {}),
    ...(count === null ? {} : need.id === 'stale-changes' ? { n: count } : { count }) };
}

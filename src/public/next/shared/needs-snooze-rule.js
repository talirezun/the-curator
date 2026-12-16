/**
 * shared/needs-snooze-rule.js — v4.13.0 (N-8, CONTRACT §1.8, §6-3): "Not now ·
 * back in 3 days". PURE — no DOM, no fetch, no I/O — imported by the server
 * (src/routes/needs.js, which refuses what this module refuses) and by the views
 * (which decide what is snoozed now). ONE rule, two callers.
 *
 * WHAT MAY BE SNOOZED (§6-3, N-8 "optional needs only"): Health choices,
 * Instructions old (v4.17.0: Skills old is no longer a need at all), and the set-up prompts (Set up later, No save yet).
 * NEVER: every Backup need (`backup:*`), a Team's brain send (`team:*`), a
 * failure, a refusal, a cost, "Saves under another name" (writes go to the
 * wrong place) and "Not connected" for a harness in use — and any key this
 * grammar does not know. A snoozed need leaves the ◆ counts but stays visible
 * ("N snoozed · back Tue 8 Dec"); it returns early when it CHANGES (its
 * fingerprint differs) and when the 3 days are over. This computer only.
 *
 * KEY GRAMMAR (closed):
 *   you:<domain>:health-choices
 *   agents:<domain>/<project>:<harnessId>:<reasonId>
 */

export const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
export const SNOOZE_MAX_ITEMS = 200;

/** The harness-level reason ids that may be snoozed (never health-choices: that is `you:`).
 *  v4.17.0 (A9): 'skills-old' is no longer produced (an older skill is never a
 *  need); it stays here so a snooze stored before still reads. */
export const SNOOZABLE_REASONS = Object.freeze(['skills-old', 'instructions-old', 'set-up-later', 'no-save-yet']);
/** The one `you:` reason. */
export const HEALTH_CHOICES = 'health-choices';
/** Named so a test can prove each is refused (the list is the §6-3 exclusions). */
export const NEVER_SNOOZABLE_REASONS = Object.freeze([
  'saves-under-another-name', 'not-connected', 'not-connected-here', 'wrong-project', 'instructions-cut-off',
  'folder-not-set', 'no-skills', 'no-instructions', 'failed', 'refused', 'cost',
]);

/**
 * The P7-4 reason WORD (shared/status.js NEEDS_REASONS) → its id here, so the
 * views key a need the same way everywhere. A word with no id is not snoozable.
 */
export const REASON_ID_OF_WORD = Object.freeze({
  'Instructions old': 'instructions-old',
  'No save yet': 'no-save-yet',
  'Set up later': 'set-up-later',
  // Named, and NOT snoozable:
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
const FINGERPRINT_RE = /^[A-Za-z0-9._:-]{1,128}$/;

/** The key for a domain's Health choices. */
export function healthChoicesKey(domain) { return `you:${domain}:${HEALTH_CHOICES}`; }
/** The key for one harness's reason on one project. */
export function harnessNeedKey(domain, project, harnessId, reasonId) { return `agents:${domain}/${project}:${harnessId}:${reasonId}`; }

/** Is this key one the rule allows to be snoozed? Total: false for anything else. */
export function isSnoozable(key) {
  if (typeof key !== 'string' || key.length > 200) return false;
  if (YOU_RE.test(key)) return true;
  const m = AGENTS_RE.exec(key);
  if (!m) return false;
  return SNOOZABLE_REASONS.includes(m[4]);
}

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
 * `item`: { key, count?, word?, detail? }.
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
  if (!Number.isFinite(until) || now >= until) return false;
  return entry.fingerprint === fingerprintOf(item);
}

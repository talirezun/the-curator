/**
 * shared/status.js — THE STATUS CHIP (kit v1, owner decision D9, 2026-11-27).
 *
 * ONE closed vocabulary for "what state is this in", app-wide. The 2026-11-27
 * inventory counted ~30 pill/badge families, 16 dot families and 15+ status
 * words with no shared list; every new status from here on is one of these
 * six kinds, and scripts/test-kit-parts.js fails a kind or a word outside it.
 *
 *   kind        word(s) it may say      tone             shape (never colour alone)
 *   ready       Ready · Nothing new     --status-ok      filled dot
 *               ("Nothing new": an incoming count that was checked and is
 *               zero — the Sync page's Down row, sync fix round)
 *   needs-you   Needs you               --status-attn    diamond
 *   working     Working                 --status-work    turning ring (still under
 *                                                        prefers-reduced-motion)
 *   off         Not connected · Off     --status-off     hollow ring
 *   unknown     Unknown                 --status-off     dashed ring
 *   error       Failed                  --status-err     square
 *
 * Every chip is SHAPE + WORD + TONE: the word is always rendered (there is no
 * dot-only form), the shape differs per kind, and the tone is the third,
 * redundant carrier. The tone tokens are tokens/color.css's `--status-*`,
 * defined for both themes at ≥ 4.5:1 against `--surface` and against the
 * chip's own tint (measured there and re-computed by the suite).
 *
 * THE COUNT FORM: `statusChip('needs-you', {count: 21, label: 'to review'})`
 * → "21 to review", in the kind's tone and shape. The label there is a noun
 * phrase about what is counted, so it is free text; the bare form's word is
 * NOT free — it must be one of the kind's words above.
 *
 * IDENTITY IS NOT STATUS (D9): a domain's identity colour stays on its
 * identity dot (shared/sidebar.js identitySlotClass) and never on a chip.
 *
 * An unknown kind or an off-list word THROWS, like docsUrl(): a typo is a
 * blank screen in development, never a seventh status word in production.
 *
 * DOM-free: returns a string.
 */

import { fmtCount } from './format.js';

/** kind → the words the bare chip may say (the first is the default). */
export const STATUS_WORDS = Object.freeze({
  'ready': Object.freeze(['Ready', 'Nothing new']),
  'needs-you': Object.freeze(['Needs you']),
  'working': Object.freeze(['Working']),
  'off': Object.freeze(['Not connected', 'Off']),
  'unknown': Object.freeze(['Unknown']),
  'error': Object.freeze(['Failed']),
});

/** The closed list of kinds, in the order the kit page shows them. */
export const STATUS_KINDS = Object.freeze(Object.keys(STATUS_WORDS));

// ═══════════════════════════════════════════════════════════════════════════
//  THE VOCABULARY FAULT (v4.16.2) — ONE place that decides throw vs degrade.
// ═══════════════════════════════════════════════════════════════════════════
//
// The vocabulary stays CLOSED, but a word outside it must never kill a whole
// tab for a person (v4.16.1: "Folder not set" and a "waiting" file chip each
// blanked a tab on a second computer). Every kit part that checks a kind or a
// word reports through vocabFault():
//   STRICT  (node: every test; a browser with window.CURATOR_STRICT_VOCAB = true
//            or localStorage "curator.strictVocab" = "1")  → THROWS, as before.
//   LENIENT (the running app)  → console.error, then the part draws the
//            neutral 'unknown' kind, carrying the word it was given.
// Tests flip it with setStrictVocab(); the default follows the environment.

let strictOverride = null;
function envStrict() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true; // node: tests
  try {
    if (window.CURATOR_STRICT_VOCAB === true) return true;
    if (window.localStorage && window.localStorage.getItem('curator.strictVocab') === '1') return true;
  } catch (_) { /* storage blocked: lenient */ }
  return false;
}
export function setStrictVocab(v) { strictOverride = v === null || v === undefined ? null : !!v; }
export function isStrictVocab() { return strictOverride === null ? envStrict() : strictOverride; }
/** Report a word or kind outside the vocabulary: throw (strict) or log (lenient). */
export function vocabFault(message) {
  if (isStrictVocab()) throw new Error(message);
  if (typeof console !== 'undefined' && console.error) console.error('[vocabulary] ' + message);
}
/** A kind that is one of `allowed` (default: the six), else the fault and 'unknown'. */
export function safeKind(where, kind, allowed) {
  const list = allowed || STATUS_KINDS;
  if (list.indexOf(kind) !== -1) return kind;
  vocabFault(where + ': unknown state "' + kind + '" (' + list.join(', ') + ')');
  return 'unknown';
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/**
 * @param {string} kind  one of STATUS_KINDS
 * @param {{label?: string, count?: number}} [o]
 * @returns {string} HTML
 */
export function statusChip(kind, o) {
  const opts = o || {};
  if (!Object.prototype.hasOwnProperty.call(STATUS_WORDS, kind)) {
    vocabFault('statusChip: unknown status kind "' + kind + '" (the vocabulary is closed: ' + STATUS_KINDS.join(', ') + ')');
    kind = 'unknown';
    if (typeof opts.label !== 'string') opts.label = undefined;
  }
  let text;
  if (opts.count !== undefined && opts.count !== null) {
    const n = fmtCount(opts.count);
    const what = typeof opts.label === 'string' ? opts.label.trim() : '';
    if (n === null || !what) throw new Error('statusChip: the count form needs a number and a label');
    text = n + ' ' + what;
  } else if (opts.label !== undefined) {
    if (STATUS_WORDS[kind].indexOf(opts.label) === -1) {
      vocabFault('statusChip: "' + opts.label + '" is not a word of "' + kind + '" (' + STATUS_WORDS[kind].join(' · ') + ')');
      kind = 'unknown';
    }
    text = opts.label;
  } else {
    text = STATUS_WORDS[kind][0];
  }
  return '<span class="kit-chip kit-chip-' + kind + '" data-status="' + kind + '">' +
    '<span class="kit-chip-mark" aria-hidden="true"></span>' +
    '<span class="kit-chip-label">' + escapeHtml(text) + '</span>' +
  '</span>';
}

// ═══════════════════════════════════════════════════════════════════════════
//  THE STATE MARKER (kit v2, phase 6 release 6.0; owner-approved 2026-12-01)
// ═══════════════════════════════════════════════════════════════════════════
//
// The v2 form of the same closed vocabulary: SHAPE + COLOUR + WORD, with no
// box — a state at the right end of a row, one per row. The KINDS are the
// chip's six (one list of kinds app-wide); the WORDS are the v2 list below,
// and anything else THROWS, exactly like statusChip(). The chip keeps working
// until its pages migrate (6.1–6.4).
//
//   kind        shape (an inline SVG)        colour token   words
//   ready       ✓ filled circle               --st-done      Ready · Done · Saved · Up to date · Resumes · Works · Nothing new
//   needs-you   ◆ diamond                     --st-need      Needs you          (THE ONLY AMBER)
//   working     spinning arc (still under     --st-work      Working… · Writing… · Saving… · Checking…
//               prefers-reduced-motion)       (neutral)
//   off         ring                          --st-off       Off · Not set up · Not yet · Not connected
//   unknown     dashed ring                   --st-off       Unknown
//   error       ✕ rounded square              --st-fail      Failed · Refused
//   update      ring + up arrow               --st-update    Update available   (v4.17.0; quiet, never ◆)
//   info        ring + i                      --st-off       Older here   (v4.17.0)
//   waiting     ● filled dot (no tick)        --st-wait      Waiting · ‹n› person / people sent since
//               (MARKER ONLY, v4.11.1 V-1: work is there and nothing is wrong;
//               neutral grey, never amber; not a v1 chip kind)
//
// "Working" is NEUTRAL here (the v1 chip's violet stays on the chip until its
// pages migrate): violet keeps two jobs only — the primary action and Your
// brain's chrome.
//
//   marker(kind, { word?, count?, countFirst?, solo? }) → HTML
//
//   word   one of the kind's words (default: the first).
//   count  a whole number ≥ 0 said after the word ("Needs you 3").
//   countFirst  the count is said BEFORE the word ("2 people sent since").
//   solo   the SHAPE-ONLY form — ONLY inside a grid that draws a legend
//          (shared/viz.js readinessGrid). The word is still in the markup,
//          visually hidden, so a screen reader always hears the state.

/**
 * THE NEEDS-YOU REASON WORDS (P7-4, owner 2026-12-02): a needs marker says
 * WHY in a word or two — the EFFECT, never the cause ("Saves under another
 * name", never "under main" — V-7, 2026-12-03, was "Saves to the wrong
 * place", which read as data going astray; the cause is the row's detail line). The shape
 * and the amber still mean "needs you"; the word is from this closed list.
 * The full sentence is on the row or in the drawer.
 */
// v4.17.0 (owner rule A9): 'Skills old' RETIRED — an older shipped skill still
// works, so it is never a need (Setup says "Update available · still works").
export const NEEDS_REASONS = Object.freeze(['Not connected', 'No skills', '1 of 2 skills', 'No instructions',
  'Instructions old', 'Saves under another name', 'No save yet', 'Folder not set', 'Not connected here',
  // Audit m5: two kinds whose truth no word above said.
  'Wrong project', 'Instructions cut off',
  // v4.19.1: no entry found and no call for 3 days (owner A32) — the word the table's last column and the drawer draw.
  'Lost its connection',
  // v4.18.0 (contract §1.1): a task that waits on you.
  'Blocked',
  // v4.21.1 (P3, P6): what an agent does in the project's git, after a Setup press changed its instruction files.
  'Not sent yet', 'Not saved in git yet',
  // v4.23.0: an agent's question waits for this person's answer.
  'Asks you']);

/** "Can't be seen from here" (P7-15, gate #8): another computer's set-up,
 *  which this computer cannot read. NOT unknown-as-loading: it has its own
 *  STATIC glyph (a ring with a question mark), never the dashed ring a
 *  reader mistook for the "checking" arc. */
export const UNSEEN_WORD = 'Can’t be seen from here';

/** v4.13.0 (owner T1): proven connected here, no settings entry found. */
export const ENTRY_NOT_FOUND_WORD = 'Connected · entry not found';
/** v4.11.1: named only in the Claude app's own settings file. v4.21.0 (owner): said plainly — the terminal is its
 *  own agent harness and is not connected; the Claude app's own row says that the Claude app is. */
export const APP_ONLY_WORD = 'Not connected in the terminal';
/** F35: the person does not use this agent harness on this computer; another computer saved the project with it. */
export const HIDDEN_HERE_WORD = 'Hidden on this computer';

/**
 * v4.19.1 (F36) — ONE STATE, ONE WORD for an agent harness WITHOUT a settings
 * entry of its own on this computer: Setup's line and the project page both
 * ask this, in this order. null: neither holds (it is not connected, or it
 * lost its connection: each has its own need). Pure.
 *   appOnly  its name stands only in the Claude app's file: that is the Claude
 *            app's connection, whoever calls from there
 *   calls    it still calls The Curator from here
 */
export function noEntryState({ appOnly = false, calls = false } = {}) {
  if (appOnly === true) return { kind: 'off', word: APP_ONLY_WORD };
  if (calls === true) return { kind: 'unknown', word: ENTRY_NOT_FOUND_WORD, tip: 'projects.entry-not-found' };
  return null;
}

/** kind → the words a marker may say (the first is the default). */
export const MARKER_WORDS = Object.freeze({
  // v4.11: 'On this project' / 'Not on this project' — a harness's place in
  // the Connect drawer's pick list (harness-surfaces D2, mockup m1).
  // v4.12.0 (n1): 'Latest handoff' — the session whose handoff "continue" resumes.
  // v4.12.0 (Backup, b1-b5): 'Token works' / 'Token refused' / 'Token not
  // checked yet', 'Not in the backup' (an original file), 'Not backed up yet',
  // 'Last backup not known here', 'Changes not counted'. The age and count
  // forms ("Backed up 2 h ago", "14 changes waiting") are composed by
  // views/sync/page.js stateMark in the same markup.
  // The Setup release (S4, contract §1.2): 'Connected' (Setup's Connect
  // section), 'Update available' (an earlier known block: optional, never ◆),
  // 'Coming next' (a section that is not built yet: Orchestrate).
  // v4.18.0 (P15): 'Changed' — the Claude app's account skills match no shipped
  // version: changed by the person (or newer). They work; never downgraded, never ◆.
  'ready': Object.freeze(['Ready', 'Done', 'done', 'merged', 'Saved', 'Up to date', 'Changed', 'Can continue', 'Works', 'Nothing new', 'On this project', 'Checked', 'Latest handoff', 'GitHub token works', 'Connected',
    // v4.17.0 (§3.7): HOW a harness is connected — through its settings entry or
    // through the Claude app's extension (the .mcpb). One word each, never ◆.
    'Connected · settings entry', 'Connected · extension',
    // v4.18.0 (contract §1.1): a task that is done.
    'Merged',
    // v4.18.0: the fast lane's one switch in Setup's Backup item ("Keep your computers in step · On").
    'On']),
  // v4.17.0 (storyboard, one word per state): 'To do' (v4.15.1's Setup-only
  // word) is retired — Setup says 'Needs you', as Home and every page do.
  // v4.26.0: a start list (views/start/). 'New' marks what an agent changed after the person looked.
  'needs-you': Object.freeze(['Needs you'].concat(NEEDS_REASONS, ['Waits for your yes', 'Changed after you looked', 'New', 'Sign in first', 'Two lists for one project', 'Stopped halfway', 'Cannot be read'])),
  'working': Object.freeze(['Working…', 'Writing…', 'Saving…', 'Checking…', 'In progress',
    // v4.24.0: Pro's map while a backup, or the phone's copy after it, goes.
    'Backing up…', 'Being refreshed…']),
  // v4.11.1 (owner bug, 2026-12-03): 'Connected in the Claude app only' —
  // Claude Code named only in the Claude app's file: not set up (off).
  'off': Object.freeze(['Off', 'Not set up', 'Set up later', 'No task', 'Not yet', 'Not connected', 'Not connected here', 'Never saved there', 'Not on this project', 'Not here yet', 'Not checked', 'Not connected in the terminal', 'Hidden on this computer', 'Not in the backup', 'Not backed up yet', 'Coming next',
    // v4.18.0 (contract §1.1): task states — nothing started / stopped on purpose.
    // 'To do' has ONE meaning (a task state); Setup still says 'Needs you'.
    'To do', 'Canceled',
    // v4.19.0 (contract §1.2, §10): connected here, nothing to fix, has not read or saved
    // this project here yet. The ring, never amber: it is not a need. Retires 'Not here yet'.
    'Ready to start',
    // v4.16.2: a harness connected here whose project is idle on this computer and
    // has no folder set (v4.15.0 idleFolder): quiet, not ◆ — nothing to fix now.
    'Folder not set',
    // v4.26.0: a start list that is not complete, or is over.
    'Not ready yet', 'Put away', 'Ended', 'Undone']),
  // v4.13.0 (owner T1): 'Connected · entry not found' — a harness PROVEN
  // connected on this computer (v4.17.1, owner A32: it called within 3 days)
  // whose settings entry The Curator did not find.
  // Neutral grey, never ◆, never the ✓: the other steps can't be checked here.
  'unknown': Object.freeze(['Unknown', UNSEEN_WORD, 'GitHub token not checked yet', 'Last backup not known here', 'Changes not counted', 'Connected · entry not found',
    // v4.17.0 (§3.7): another computer's thing this one has not looked at, and
    // the one-word 'Checking…' for a read in flight (the neutral dashed ring).
    'Not checked here', 'Checking…']),
  // v4.23.0: 'Can’t work' — this agent cannot connect on this computer (Home's red level, on its box in a project).
  'error': Object.freeze(['Failed', 'Refused', 'GitHub token refused', 'Can’t work']),
  // v4.11.1 (V-1 a): the neutral WAITING mark — work is there, nothing is
  // wrong. The caller's count form says it with countFirst: "1 person sent since".
  // v4.12.0 (one meaning per word): 'in use now' — the ONLY live-use
  // phrase, a tool call from this computer within 10 minutes. Drawn by
  // inUseNowMark() below: the neutral ●, never a brain accent, never amber.
  // v4.15.1 (UX1): 'step left' / 'steps left' — Setup's Connect head in the
  // count form ("1 step left"), so it follows its checklist rows.
  'waiting': Object.freeze(['Waiting', 'person sent since', 'people sent since', 'in use now', 'step left', 'steps left',
    // v4.17.0 (§3.7): a harness connected here that has not saved yet.
    'Waiting for its first handoff',
    // v4.18.0 (contract §1.1): a task whose work is there, nothing wrong.
    'In review',
    // v4.19.0 (Amendment O1): another person's change that GitHub has not confirmed
    // yet is not followed. Quiet grey, never a warning.
    'Waiting for GitHub to confirm']),
  // v4.17.0 (§3.7, owner A9): an OPTIONAL update — quiet, never ◆, never red:
  // the older version still works.
  // v4.19.0 (F24): skills that are not all here, for an agent that is on no project yet.
  'update': Object.freeze(['Update available', '1 of 2 skills', 'No skills', 'When you have time']),
  // v4.17.0 (§3.7): a fact about where a thing is, not a need — the project's
  // repository has it and this computer is behind.
  'info': Object.freeze(['Older here']),
});

/** The marker's kinds: the chip's six (STATUS_KINDS) plus the marker-only
 *  `waiting` (v4.11.1, V-1 a). The v1 chip's STATUS_WORDS is NOT widened. */
export const MARKER_KINDS = Object.freeze(Object.keys(MARKER_WORDS));

/** The shapes, on a 16-unit box. The tick and cross are cut out in the
 *  canvas colour (a class, so each theme gets its own). */
export const MARKER_SHAPES = Object.freeze({
  'ready': '<circle cx="8" cy="8" r="7" fill="currentColor"/><path class="kit-mk-cut" d="M4.8 8.3l2.1 2.1 4.3-4.5" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  'needs-you': '<rect x="3.3" y="3.3" width="9.4" height="9.4" rx="1.7" transform="rotate(45 8 8)" fill="currentColor"/>',
  'working': '<g class="kit-mk-spin"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-opacity=".28" stroke-width="2"/><path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></g>',
  'off': '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  'unknown': '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="2.7 2.3"/>',
  'error': '<rect x="1.5" y="1.5" width="13" height="13" rx="3.6" fill="currentColor"/><path class="kit-mk-cut" d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke-width="1.9" stroke-linecap="round"/>',
  // A filled dot, smaller than the ✓ disc and with no cut: "there, nothing wrong".
  'waiting': '<circle cx="8" cy="8" r="4.5" fill="currentColor"/>',
  // v4.17.0: an UPDATE — a ring with an up arrow (quiet; nothing is wrong).
  'update': '<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 11V5.4M5.7 7.6L8 5.3l2.3 2.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  // v4.17.0: INFO — a ring with an "i" (a fact, not a need).
  'info': '<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7.4v3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="5.2" r=".95" fill="currentColor"/>',
});

/** The "can't be seen from here" glyph: a STATIC ring with a question mark
 *  (P7-15) — never the dashed ring, never the turning arc. */
export const UNSEEN_SHAPE = '<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.3 6.4a1.8 1.8 0 1 1 2.5 1.6c-.5.2-.8.6-.8 1.1v.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="11.4" r=".9" fill="currentColor"/>';

/** The shape alone, as an <svg>, in its state colour (for parts that draw a
 *  state inside their own figure). Decorative: the caller says the word.
 *  `variant: 'unseen'` draws the static can't-be-seen glyph (kind unknown). */
/** v4.20.0: a STATE that something is in progress (a word without "…"): a half-filled disc that stands still. The arc is work in flight. */
const STATE_SHAPE = '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 4.4a3.6 3.6 0 0 1 0 7.2z" fill="currentColor"/>';

export function markerShape(kind, size, variant) {
  if (!Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind)) {
    vocabFault('marker: unknown state "' + kind + '" (the vocabulary is closed: ' + MARKER_KINDS.join(', ') + ')');
    kind = 'unknown';
  }
  const s = Number.isFinite(size) && size > 0 ? Math.round(size) : 14;
  const unseen = variant === 'unseen' && kind === 'unknown';
  return '<svg class="kit-mk-shape kit-mk-' + kind + (unseen ? ' kit-mk-unseen' : '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
    (unseen ? UNSEEN_SHAPE : variant === 'state' && kind === 'working' ? STATE_SHAPE : MARKER_SHAPES[kind]) + '</svg>';
}

/**
 * @param {string} kind  one of MARKER_KINDS
 * @param {{word?: string, count?: number, countFirst?: boolean, solo?: boolean}} [o]
 * @returns {string} HTML
 */
export function marker(kind, o) {
  const opts = o || {};
  let unknownWord = false;
  if (!Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind)) {
    vocabFault('marker: unknown state "' + kind + '" (the vocabulary is closed: ' + MARKER_KINDS.join(', ') + ')');
    kind = 'unknown'; unknownWord = true;
  }
  let word = MARKER_WORDS[kind][0];
  if (opts.word !== undefined) {
    if (MARKER_WORDS[kind].indexOf(opts.word) === -1) {
      vocabFault('marker: "' + opts.word + '" is not a word of "' + kind + '" (' + MARKER_WORDS[kind].join(' · ') + ')');
      kind = 'unknown'; unknownWord = true;
    }
    word = typeof opts.word === 'string' && opts.word ? opts.word : word;
  }
  const shape = markerShape(kind, undefined, kind === 'unknown' && opts.word === UNSEEN_WORD ? 'unseen' : kind === 'working' && !word.endsWith('…') ? 'state' : undefined);
  let count = '';
  if (opts.count !== undefined && opts.count !== null) {
    if (!Number.isInteger(opts.count) || opts.count < 0) throw new Error('marker: a count must be a whole number ≥ 0');
    count = '<span class="kit-mk-count">' + fmtCount(opts.count) + '</span>';
  }
  const said = !count ? escapeHtml(word) : opts.countFirst === true ? count + ' ' + escapeHtml(word) : escapeHtml(word) + ' ' + count;
  const solo = opts.solo === true;
  const running = kind === 'working' && word.endsWith('…');   // work in flight turns; a state stands still (marker.css)
  return '<span class="kit-mk kit-mk-' + kind + (solo ? ' kit-mk-solo' : '') + (running ? ' is-running' : '') + '" data-state="' + kind + '"' + (unknownWord ? ' data-vocab-fault="1"' : '') + '>' + shape +
    '<span class="' + (solo ? 'visually-hidden' : 'kit-mk-word') + '">' + said + '</span></span>';
}

/** THE LIVE WORD (v4.12.0, design-principles §6 "one meaning per word"):
 *  "in use now" — the kit's NEUTRAL ● (the waiting dot's grey, still:
 *  v4.19.1, a state never moves). Never a brain colour, never
 *  amber: it is a state of activity, not a need. A caller draws it ONLY from
 *  the server's `inUseNow` (a tool call from this computer within 10 min). */
export const IN_USE_NOW = 'in use now';
export function inUseNowMark() {
  return '<span class="kit-mk kit-mk-waiting kit-mk-live" data-state="waiting" data-live="1">' + markerShape('waiting', 12)
    + '<span class="kit-mk-word">' + IN_USE_NOW + '</span></span>';
}

/**
 * v4.20.0 (F63): the words of the need a door stands beside, carried with the press, so Setup shows the person
 * the need they came for in the same words (door-wire.js reads them; Setup cleans and escapes them). Never part of WHERE the door leads.
 */
export const needSaid = (title, line) => (typeof title === 'string' && title ? { 'data-setup-need': JSON.stringify({ title, line: typeof line === 'string' ? line : '' }) } : {});

/**
 * v4.19.1 (owner rule F47) — THE STATE THAT IS ITS OWN DOOR: a state word
 * whose fix Setup has IS the press that opens Setup at that fix, drawn as one
 * control (the mark, the word, a ›), never a dead word with a button beside it.
 * Every screen draws it here; WHICH words have a fix is the closed list in
 * views/projects/doors.js (`stateFix`). No target → the plain mark, unchanged.
 *
 *   html   TRUSTED: the marker (or a mark and its word) the caller drew
 *   door   the Setup target (views/projects/door-wire.js opens it), or null
 *   o      { word, about?, id?, cls?, attrs?, act? }
 *          word   what the state says; about  what it is about ("Codex"): both are the button's name
 *          id     a STABLE id, so focus comes back to it when Setup closes
 *          attrs  with no Setup target, the page's OWN press that fixes it ({'data-…': …}); `act` names it
 *          cls    a place that owns its own face (the sidebar)
 *          said   the sentence this word stands beside: Setup shows the need in it (needSaid, F63)
 * `keepWork`: a word pressed in passing never throws away an unfinished step in an open Setup.
 */
export function stateDoor(html, door, o) {
  const x = o || {};
  const own = x.attrs && typeof x.attrs === 'object' ? x.attrs : null;
  const at = door && typeof door === 'object' ? { 'data-setup-door': JSON.stringify({ ...door, keepWork: true }), ...needSaid(x.said), ...(own || {}) } : own;
  if (!at) return html;
  const word = String(x.word || '');
  if (!word) throw new Error('stateDoor: the state needs its word (the button is named by it)');
  // v4.21.0 (owner rule, the ACTION CHIP): something the person can do is ONE shape everywhere — the
  // needs-you ◆, the ACTION in a word ("Set folder", "Update", "Connect") and ›, in the needs-you amber.
  // The state's own mark is not drawn inside it: an empty ring means only "not yet", never "do this".
  const label = actionLabel(word);
  const name = label + (x.about ? ' for ' + x.about : '') + (label !== word ? ' (' + word + ')' : '') + ', ' + (door ? 'open Setup' : x.act || 'open');
  const id = typeof x.id === 'string' && x.id ? x.id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) : '';
  return '<button type="button" class="' + escapeHtml(x.cls ? x.cls + ' kit-mk-need-act' : 'kit-mk-door kit-mk-need-act') + '" data-state="needs-you" data-said="' + escapeHtml(word) + '"' + (id ? ' id="' + id + '"' : '') +
    Object.keys(at).filter((k) => /^data-[a-z0-9-]+$/.test(k)).map((k) => ' ' + k + '="' + escapeHtml(at[k]) + '"').join('') +
    ' aria-label="' + escapeHtml(name) + '">' + markerShape('needs-you', 14) + '<span class="kit-mk-need-act-word">' + escapeHtml(label) + '</span>' + DOOR_CHEV + '</button>';
}

/**
 * v4.21.0 (owner rule) — THE ACTION A STATE ASKS FOR, in a word. Closed list: a
 * state word with a door says what pressing does; a word not listed says itself.
 */
export const ACTION_LABELS = Object.freeze({
  'Folder not set': 'Set folder',
  'Update available': 'Update', 'Instructions old': 'Update', 'Instructions cut off': 'Update',
  'No skills': 'Add skills', '1 of 2 skills': 'Add skills',
  'No instructions': 'Add instructions',
  'Not connected': 'Connect', 'Not connected here': 'Connect', 'Not connected in the terminal': 'Connect', 'Lost its connection': 'Connect',
  'Not set up': 'Set up',
  'Not sent yet': 'Send', 'Not saved in git yet': 'Save',
});
const ACTION_BY_LOWER = new Map(Object.entries(ACTION_LABELS).map(([k, v]) => [k.toLowerCase(), v])
  .concat([['old', 'Update'], ['missing', 'Add instructions'], ['update ready', 'Update']]));
/** v4.21.0 (owner rule): the mark a state is DRAWN with where it is a press (Setup's tree, a list row that
 *  opens its fix): anything the person can act on — a word with an action, or an update — is the ◆; the
 *  data's kind (and every count) is unchanged. */
export function actionMarkKind(kind, word) {
  const w = String(word || '').trim().toLowerCase();
  // "Not set up" is a harness you may simply not use here: a quiet ring, never a nag.
  if (kind === 'update' || (w !== 'not set up' && ACTION_BY_LOWER.has(w))) return 'needs-you';
  return kind;
}
export function actionLabel(word) {
  const w = String(word || '');
  return ACTION_BY_LOWER.get(w.trim().toLowerCase()) || w;
}
const DOOR_CHEV = '<svg class="kit-mk-door-go" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6"/></svg>';

/**
 * v4.21.0 (owner rule) — THE STATE COLOUR TABLE: how every state and every call
 * to action is drawn, app-wide. Colour is reserved for brain/domain identity
 * otherwise; a state's colour comes ONLY from these tokens (marker.css draws
 * them; scripts/test-state-colours.js reads the CSS against this table).
 *   kind → { mark, token, means }
 */
export const STATE_COLOURS = Object.freeze({
  'ready': Object.freeze({ mark: '✓ filled disc', token: '--st-done', means: 'fine' }),
  'needs-you': Object.freeze({ mark: '◆ diamond', token: '--st-need', means: 'needs you — and EVERY action chip (◆ · action · ›)' }),
  'off': Object.freeze({ mark: '○ ring', token: '--st-off', means: 'not yet / nothing happened — never "do this"' }),
  'unknown': Object.freeze({ mark: '◌ dashed ring, or ? ring for can’t be seen', token: '--st-off', means: 'can’t tell from here' }),
  'error': Object.freeze({ mark: '✕ square', token: '--st-fail', means: 'failed / refused' }),
  'working': Object.freeze({ mark: 'arc (turns only while working…)', token: '--st-work', means: 'working' }),
  'waiting': Object.freeze({ mark: '● small dot', token: '--st-wait', means: 'waiting, nothing wrong' }),
  'update': Object.freeze({ mark: '↑ ring', token: '--text-2', means: 'an optional update, shown as a fact; with a door it is the action chip' }),
  'info': Object.freeze({ mark: 'i ring', token: '--st-off', means: 'a fact, not a need' }),
});

// views/home/backup-state.js — v4.26.0: ONE PURE MODULE for Backup's state on Home (both the "Your backup" card in
// Pro's "Who is working where" and the Backup rows of "Needs you" in views/home/model.js, so they never disagree).
// DOM-free, no network, no timer.
//
// Tone keys come ONLY from STATE_COLOURS in shared/status.js.

import { fmtCount, fmtAgeSkew as fmtAge } from '../../shared/format.js';
import { isSyncDeletionCode } from '../../shared/sync-run.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The Backup needs Back up now itself answers (C-10; views/sync/model.js needItems). */
export const BACKS_UP = new Set(['stale-changes', 'never-backed-up', 'merge-stopped', 'last-run-failed']);

/** Whether a server error code names a GitHub token failure (Back up now cannot answer it). */
export const isTokenFailCode = (code) => /token/.test(str(code));

/** Whether Back up now itself answers this Backup need (including the token exception). */
export function needBacksUp(n) {
  return !!(n && BACKS_UP.has(n.id) && !(n.id === 'last-run-failed' && isTokenFailCode(n.code)));
}

/** C-10's needs, in a person's words (Needs you row title). */
export const BACKUP_NEED_TITLES = Object.freeze({
  'never-backed-up': 'This computer has never backed up',
  'last-run-failed': 'The last backup failed',
  'token-refused': 'GitHub refused the saved GitHub token for Backup',
  'merge-stopped': 'A backup stopped part-way',
  'secret-in-repo': 'A secret is in your backup',
  'nested-repo': 'A folder with its own git history isn’t backed up',
});

export const BACKUP_NEED_DETAIL = Object.freeze({
  'never-backed-up': 'connected, nothing sent yet',
  'last-run-failed': 'nothing is moving until it is fixed',
  'token-refused': 'nothing is moving until it is replaced',
  'merge-stopped': 'nothing is moving until it finishes',
  'stale-changes': 'a lost disk would lose them',
  'secret-in-repo': 'see what was held back',
  'nested-repo': 'see which folder',
});

export function backupNeedTitle(n) {
  const id = n && n.id;
  if (id === 'stale-changes') {
    const c = num(n.count);
    const d = num(n.days);
    // D5: the same words as Backup's need — it counts the OLDEST change.
    return (c === null ? 'Changes' : fmtCount(c) + (c === 1 ? ' change' : ' changes')) + ' not backed up' + (d === null ? '' : ' · the oldest is ' + fmtCount(d) + (d === 1 ? ' day' : ' days') + ' old');
  }
  return BACKUP_NEED_TITLES[id] || 'Your backup needs you';
}

/** Automatic backup paused outcomes (fallback for older servers that omit `auto.paused`). */
export const AUTO_PAUSED = new Set(['needs-you-deletions', 'waiting-for-back-up-now']);

/** Whether automatic backup is enabled AND paused on this computer. PURE. */
export function isAutoPaused(s) {
  if (!s || s.configured !== true) return false;
  const a = s.auto && typeof s.auto === 'object' && s.auto.enabled === true ? s.auto : null;
  return !!(a && ((typeof a.paused === 'string' && !!a.paused) || AUTO_PAUSED.has(a.lastOutcome)));
}

function lastAge(s, now) {
  const raw = s && typeof s.lastSync === 'string' && s.lastSync ? fmtAge(s.lastSync, now) : null;
  return raw && raw !== 'time not known' && raw !== 'dated ahead' ? (raw === 'just now' ? 'last backup ' : 'last ') + raw : null;
}

const lastOrEarlier = (s, now) => lastAge(s, now) || 'earlier';

function isPutAway(putAway, key) {
  if (!putAway || !key) return false;
  if (putAway instanceof Set) return putAway.has(key);
  if (Array.isArray(putAway)) return putAway.some((x) => (typeof x === 'string' ? x === key : x && x.key === key));
  return false;
}

function isManualFailure(outcome, sync) {
  if (!outcome || typeof outcome !== 'object') return false;
  if (outcome.ok !== false) return false;
  if (outcome.kind !== 'sync' && outcome.kind !== 'push') return false;
  if (isSyncDeletionCode(outcome.code)) return false;
  if (outcome.dismissed === true) return false;
  const at = Date.parse(outcome.at || '');
  if (!Number.isFinite(at)) return false;
  const last = Date.parse((sync && sync.lastSync) || '');
  return !Number.isFinite(last) || at > last;
}

function isDeletionAsk(outcome, sync) {
  if (!outcome || typeof outcome !== 'object') return false;
  if (outcome.ok !== false) return false;
  if (outcome.kind !== 'sync' && outcome.kind !== 'push') return false;
  if (!isSyncDeletionCode(outcome.code)) return false;
  if (outcome.dismissed === true) return false;
  const at = Date.parse(outcome.at || '');
  if (!Number.isFinite(at)) return false;
  const last = Date.parse((sync && sync.lastSync) || '');
  return !Number.isFinite(last) || at > last;
}

/** A complete first line when a second line is replaced by an overlay (never half a sentence). */
function oneLineOf(st) {
  if (st.id === 'never-backed-up') return { text: 'nothing sent yet' };
  if (st.id === 'merge-stopped') return { text: 'nothing moves' };
  return st.lines[0] || null;
}

function sentence(text) {
  const t = str(text);
  if (!t) return '';
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(cap) ? cap : cap + '.';
}

function buildTip(sync, connection, autoOff) {
  const tip = [];
  const m = /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i.exec(str(sync && sync.repoUrl));
  const where = m ? 'GitHub · ' + m[1] : (sync && sync.configured === true ? 'GitHub' : '');
  if (where) tip.push(where);
  if (!connection || connection.state === 'off') {
    tip.push('Handoffs travel only when you back up.');
  } else if (str(connection.words)) {
    tip.push(sentence(connection.words));
  }
  if (autoOff) tip.push('Automatic backup is off on this computer.');
  return tip;
}

function busyStepText(live, title) {
  const explicit = str(live && live.step);
  if (explicit && explicit !== title && explicit !== 'Backing up…' && explicit !== 'Automatic backup…') return explicit;
  let w = str(live && live.words);
  if (!w) return '';
  if (/^Automatic backup:\s*/i.test(w)) {
    w = w.replace(/^Automatic backup:\s*/i, '');
    if (w) w = w.charAt(0).toUpperCase() + w.slice(1);
  }
  if (!w || w === title || w === 'Backing up…' || w === 'Automatic backup…') return '';
  return w;
}

function plural(n, one, many) {
  return fmtCount(n) + ' ' + (n === 1 ? one : many);
}

/** States whose two lines already say something worse than a failed phone copy. */
const NO_PHONE_OVERLAY = new Set(['token-refused', 'last-run-failed', 'merge-stopped', 'secret-in-repo', 'nested-repo', 'cannot-check']);

/** The page's own last run, or the server's word on a failed one when the page has none or an older one (it was loaded again). */
function outcomeOf(outcome, sync) {
  const lastTry = sync && sync.lastTry && typeof sync.lastTry === 'object' ? sync.lastTry : null;
  if (!lastTry) return outcome;
  if (!outcome || typeof outcome !== 'object') return lastTry;
  const lt = Date.parse(lastTry.at || '');
  const ot = Date.parse(outcome.at || '');
  if (Number.isFinite(lt) && (!Number.isFinite(ot) || lt > ot)) return lastTry;
  return outcome;
}

/**
 * The "Your backup" card's state, from Home's existing readings (no new request, no new timer).
 *
 * Input: { sync, missing, connection, live, outcome, putAway, phoneFailed, now }
 * Output: { id, tone, words, lines (at most 2, each { text, tone?, icon?, wrap? }), num, busy, backUp, tip[] }
 */
export function backupState({ sync = null, missing = false, connection = null, live = null, outcome = null, putAway = null, phoneFailed = false, now = Date.now() } = {}) {
  const tNow = num(now) !== null ? now : Date.now();
  const s = sync && typeof sync === 'object' ? sync : null;
  if (s && s.configured === false) return null;
  const autoObj = s && s.auto && typeof s.auto.enabled === 'boolean' ? s.auto : null;
  const autoOff = !!(autoObj && !autoObj.enabled);
  const tip = buildTip(s, connection, autoOff);

  // a. busy (live.going)
  if (live && live.going) {
    const isAuto = !!(live.auto || /^Automatic backup\b/i.test(str(live.words)));
    const words = isAuto ? 'Automatic backup…' : 'Backing up…';
    const step = busyStepText(live, words);
    return {
      id: 'busy',
      tone: 'working',
      words,
      lines: step ? [{ text: step, wrap: true }] : [],
      num: null,
      busy: true,
      backUp: false,
      tip,
    };
  }

  let st = null;
  const needs = s && Array.isArray(s.needs) ? s.needs.filter((x) => x && typeof x.id === 'string') : [];
  const findNeed = (id) => needs.find((n) => n.id === id) || null;
  const changes = num(s && s.changesCount);
  const hasChanges = changes !== null && changes > 0;
  const held = num(s && s.heldBack) || 0;
  const starts = s && Array.isArray(s.startsWaiting) ? s.startsWaiting.filter(Boolean).length : 0;

  // b. cannot be read: 'backup' is missing (and not solely needsUnknown), absent, or carries error
  if (!s || !!s.error || (missing === true && s.needsUnknown !== true)) {
    const age = lastAge(s, tNow);
    st = {
      id: 'cannot-check',
      tone: 'unknown',
      words: "Can't check now",
      lines: age ? [{ text: age }] : [],
      num: null,
      busy: false,
      backUp: false,
    };
  }

  // c. need token-refused (or last-run-failed with a token code)
  if (!st) {
    const tokNeed = findNeed('token-refused');
    const failedNeed = findNeed('last-run-failed');
    const isTokFail = !!(failedNeed && isTokenFailCode(failedNeed.code));
    if (tokNeed || isTokFail) {
      const putKey = tokNeed ? 'backup:token-refused' : 'backup:last-run-failed';
      const see = isPutAway(putAway, putKey) || isPutAway(putAway, 'backup:token-refused') ? 'see Backup' : 'see Needs you';
      st = {
        id: 'token-refused',
        tone: 'error',
        words: 'GitHub refused token',
        lines: [{ text: 'nothing can be sent' }, { text: see }],
        num: null,
        busy: false,
        backUp: false,
      };
    }
  }

  // d. need merge-stopped
  if (!st && findNeed('merge-stopped')) {
    st = {
      id: 'merge-stopped',
      tone: 'needs-you',
      words: 'Stopped half-way',
      lines: [{ text: 'nothing moves until' }, { text: 'it is finished' }],
      num: null,
      busy: false,
      backUp: true,
    };
  }

  // e. need last-run-failed (non-token)
  if (!st && findNeed('last-run-failed')) {
    st = {
      id: 'last-run-failed',
      tone: 'error',
      words: 'Backup failed',
      lines: [{ text: 'nothing reached GitHub' }, { text: lastOrEarlier(s, tNow) }],
      num: null,
      busy: false,
      backUp: true,
    };
  }

  // f. need secret-in-repo / nested-repo
  if (!st && findNeed('secret-in-repo')) {
    const see = isPutAway(putAway, 'backup:secret-in-repo') ? 'see Backup' : 'see Needs you';
    st = {
      id: 'secret-in-repo',
      tone: 'needs-you',
      words: 'Key in backup',
      lines: [{ text: 'it is on GitHub' }, { text: see }],
      num: null,
      busy: false,
      backUp: hasChanges,
    };
  }
  if (!st && findNeed('nested-repo')) {
    const see = isPutAway(putAway, 'backup:nested-repo') ? 'see Backup' : 'see Needs you';
    st = {
      id: 'nested-repo',
      tone: 'needs-you',
      words: 'Folder left out',
      lines: [{ text: 'it has its own git' }, { text: see }],
      num: null,
      busy: false,
      backUp: hasChanges,
    };
  }

  // g. never backed up (need or no lastSync)
  if (!st && (findNeed('never-backed-up') || !str(s.lastSync))) {
    st = {
      id: 'never-backed-up',
      tone: 'off',
      words: 'Not backed up yet',
      lines: [{ text: 'connected,' }, { text: 'nothing sent yet' }],
      num: null,
      busy: false,
      backUp: true,
    };
  }

  // h. needsUnknown, or changesCount not a number
  if (!st && (s.needsUnknown === true || changes === null)) {
    const lines = [];
    const age = lastAge(s, tNow);
    if (age) lines.push({ text: age });
    if (hasChanges) lines.push({ text: plural(changes, 'change', 'changes') + ' waiting' });
    st = {
      id: 'cannot-check',
      tone: 'unknown',
      words: "Can't check now",
      lines,
      num: null,
      busy: false,
      backUp: hasChanges,
    };
  }

  // i. need stale-changes
  if (!st && findNeed('stale-changes')) {
    const stale = findNeed('stale-changes');
    const count = num(stale.count) !== null ? stale.count : (changes !== null ? changes : 0);
    const days = num(stale.days);
    const line1 = days !== null ? 'oldest ' + plural(days, 'day', 'days') + ' old' : lastOrEarlier(s, tNow);
    const line2 = isAutoPaused(s) ? 'automatic paused' : (autoOff ? 'automatic off' : '');
    st = {
      id: 'stale-changes',
      tone: 'needs-you',
      words: plural(count, 'change', 'changes') + ' waiting',
      lines: line2 ? [{ text: line1 }, { text: line2 }] : [{ text: line1 }],
      num: count,
      busy: false,
      backUp: true,
    };
  }

  // j. automatic paused (auto.enabled and paused)
  if (!st && isAutoPaused(s)) {
    st = {
      id: 'auto-paused',
      tone: 'off',
      words: 'Automatic paused',
      lines: [{ text: lastOrEarlier(s, tNow) }, { text: 'Back up now resumes' }],
      num: null,
      busy: false,
      backUp: true,
    };
  }

  // k. changesCount > 0
  if (!st && hasChanges) {
    const line2 = held > 0 ? plural(held, 'file', 'files') + ' held back' : (autoOff ? 'automatic off' : '');
    st = {
      id: 'waiting',
      tone: 'waiting',
      words: plural(changes, 'change', 'changes') + ' waiting',
      lines: line2 ? [{ text: lastOrEarlier(s, tNow) }, { text: line2 }] : [{ text: lastOrEarlier(s, tNow) }],
      num: changes,
      busy: false,
      backUp: true,
    };
  }

  // l. heldBack > 0, or startsWaiting not empty
  if (!st && (held > 0 || starts > 0)) {
    const n = held > 0 ? held : starts;
    const words = held > 0 ? plural(held, 'file', 'files') + ' held back' : plural(starts, 'start', 'starts') + ' held back';
    st = {
      id: 'held-back',
      tone: 'unknown',
      words,
      lines: autoOff ? [{ text: lastOrEarlier(s, tNow) }, { text: 'automatic off' }] : [{ text: lastOrEarlier(s, tNow) }],
      num: n,
      busy: false,
      backUp: false,
    };
  }

  // A need this card has no words for stands in Needs you: never "All backed up" beside it.
  if (!st && needs.length) {
    const see = needs.every((n) => isPutAway(putAway, 'backup:' + n.id)) ? 'see Backup' : 'see Needs you';
    st = { id: 'needs-you', tone: 'needs-you', words: 'Backup needs you', lines: [{ text: lastOrEarlier(s, tNow) }, { text: see }], num: null, busy: false, backUp: false };
  }

  // m. all well
  if (!st) {
    const line1 = lastOrEarlier(s, tNow);
    let line2 = null;
    if (autoOff) {
      line2 = { text: 'automatic off' };
    } else if (connection && connection.state === 'ok') {
      line2 = { text: 'in step', icon: 'curator' };
    } else if (connection && (connection.state === 'starting' || connection.state === 'waiting' || connection.state === 'quiet')) {
      line2 = { text: 'in step: waiting' };
    }
    st = {
      id: 'ok',
      tone: 'ready',
      words: 'All backed up',
      lines: line2 ? [{ text: line1 }, line2] : [{ text: line1 }],
      num: null,
      busy: false,
      backUp: false,
    };
  }

  const handoffsStopped = !!(connection && connection.state === 'stopped');
  const allowOutcomeOverlay = st.id !== 'token-refused' && st.id !== 'last-run-failed';
  const manualFail = allowOutcomeOverlay && isManualFailure(outcome, s);
  const deletionAsk = allowOutcomeOverlay && isDeletionAsk(outcome, s);
  const outcomeLine = manualFail
    ? { text: 'last try failed', tone: 'error' }
    : deletionAsk
      ? { text: 'asks before deleting', tone: 'needs-you' }
      : null;
  const stopLine = { text: 'handoffs stopped', tone: 'error', icon: 'error' };
  const phoneLine = { text: 'phone copy failed', tone: 'error', icon: 'error' };

  // Handoffs stopped on state m: NEVER "All backed up".
  if (st.id === 'ok' && handoffsStopped && !outcomeLine) {
    st = {
      id: 'handoffs-stopped',
      tone: 'error',
      words: 'Handoffs stopped',
      lines: [{ text: lastOrEarlier(s, tNow) }, { text: isPutAway(putAway, 'backup:lane') ? 'see Backup' : 'see Needs you' }],
      num: null,
      busy: false,
      backUp: false,
    };
  } else if (outcomeLine && handoffsStopped) {
    // Both a manual run outcome (failed try or deletion question) AND handoffs stopped: show both.
    if (st.id === 'held-back' || st.id === 'ok') {
      st = {
        id: 'cannot-check',
        tone: 'unknown',
        words: "Can't check now",
        lines: [outcomeLine, stopLine],
        num: null,
        busy: false,
        backUp: false,
      };
    } else {
      st = { ...st, lines: [outcomeLine, stopLine] };
    }
  } else if (deletionAsk) {
    // The question is answered on Backup, so the card leads there; what waits keeps its words and number.
    const lines = [outcomeLine, { text: 'see Backup' }];
    st = st.id === 'ok' || st.id === 'held-back'
      ? { id: 'cannot-check', tone: 'unknown', words: "Can't check now", lines, num: null, busy: false, backUp: false }
      : { ...st, lines };
  } else if (outcomeLine) {
    // A failed manual run that the server reports no need for: m or l becomes "Can't check now".
    if (st.id === 'ok' || st.id === 'held-back') {
      const age = lastAge(s, tNow);
      st = {
        id: 'cannot-check',
        tone: 'unknown',
        words: "Can't check now",
        lines: age ? [{ text: age }, outcomeLine] : [outcomeLine],
        num: null,
        busy: false,
        backUp: true,
      };
    } else {
      const first = oneLineOf(st);
      st = { ...st, lines: first ? [first, outcomeLine] : [outcomeLine] };
    }
  } else if (handoffsStopped) {
    // Handoffs stopped in every other non-busy state: second line is red ✕ + "handoffs stopped", never half a sentence.
    const first = oneLineOf(st);
    st = { ...st, lines: first ? [first, stopLine] : [stopLine] };
  } else if (phoneFailed && !NO_PHONE_OVERLAY.has(st.id)) {
    const first = oneLineOf(st);
    st = { ...st, lines: first ? [first, phoneLine] : [phoneLine] };
  }

  return { ...st, tip };
}

/**
 * Backup's state for Home (both Pro's "Your backup" card and Simple's foot line),
 * from Home's existing readings. Returns null when no backup is connected. PURE.
 */
export function homeBackupState({ sync = null, missing = false, who = null, cloud = null, live = null, outcome = null, putAway = null, now = Date.now() } = {}) {
  const connected = !!(sync && sync.configured === true) || !!(who && who.backupConnected);
  if (!connected) return null;
  if (sync && sync.configured === false) return null;
  const phoneFailed = !!(sync && sync.phone && sync.phone.state === 'failed') && !(cloud && cloud.setUp === false);
  return backupState({ sync, missing, connection: who ? who.connection : null, live, outcome: outcomeOf(outcome, sync), putAway, phoneFailed, now });
}

const FOOT_FAIL_IDS = new Set([
  'token-refused', 'last-run-failed', 'merge-stopped',
  'secret-in-repo', 'nested-repo', 'handoffs-stopped', 'needs-you',
]);

function lowerFirst(s) {
  const t = str(s);
  if (!t || t.startsWith('GitHub')) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/**
 * Simple Home's foot line from the SAME backupState() as Pro's card.
 * Returns { id, tone, words, press? } | null. PURE.
 */
export function backupFoot(state, note = null) {
  if (!state) {
    if (note && str(note.words)) {
      return { id: str(note.kind) || 'only-here', tone: 'off', words: note.words, ...(str(note.press) ? { press: note.press } : {}) };
    }
    return null;
  }
  if (state.id === 'busy') {
    return { id: 'busy', tone: 'working', words: 'backing up…' };
  }
  const alertLines = (Array.isArray(state.lines) ? state.lines : [])
    .filter((l) => l && (l.tone === 'error' || l.tone === 'needs-you') && str(l.text));
  if (FOOT_FAIL_IDS.has(state.id) || alertLines.length > 0) {
    const tone = state.tone === 'error' || alertLines.some((l) => l.tone === 'error') ? 'error' : 'needs-you';
    const base = lowerFirst(state.words);
    const words = alertLines.length ? [base, ...alertLines.map((l) => str(l.text))].filter(Boolean).join(' · ') : base;
    return { id: state.id, tone, words, press: 'Open Backup' };
  }
  if ((note && note.kind === 'auto-paused') || state.id === 'auto-paused') {
    return { id: 'auto-paused', tone: 'off', words: (note && str(note.words)) || 'automatic backup paused', press: (note && str(note.press)) || 'Open Backup' };
  }
  if (state.id === 'ok') {
    const raw = str(state.lines && state.lines[0] && state.lines[0].text);
    const age = raw ? raw.replace(/^last (?:backup )?/, '') : 'earlier';
    return { id: 'ok', tone: 'ready', words: 'backed up ' + (age || 'earlier') };
  }
  if (state.id === 'waiting' || state.id === 'stale-changes') {
    const n = num(state.num);
    const words = n !== null ? plural(n, 'change', 'changes') + ' not backed up' : lowerFirst(state.words);
    return { id: state.id, tone: state.tone, words };
  }
  return { id: state.id, tone: state.tone || 'unknown', words: lowerFirst(state.words) };
}

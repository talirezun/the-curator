/**
 * v4.18.0 (P14) — WHEN ANOTHER COMPUTER'S FACTS CAME IN: ONE rule and ONE
 * set of words for every screen that says it (the project page's column
 * header, Home's computer node, GET /api/presence). The NEWEST thing that
 * arrived from that computer wins — the fast lane's arrival (when the lane is
 * on here), its newest save here (it arrived with a backup), its backup time
 * — never an older backup time while a newer save is here (the Mac mini said
 * "as of its backup 23 hr ago" over a save from 2 min ago). Pure; no DOM, so
 * the server reads it too.
 */
import { AS_OF_BACKUP, KEPT_IN_STEP, LAST_CHANGE } from './words.js';

const ms = (x) => (typeof x === 'string' && x ? Date.parse(x) : NaN);

/** → `{at, kind: 'lane'|'save'|'backup'}` or null. A tie is named lane › backup › save. */
export function newestArrival({ laneAt = null, saveAt = null, backupAt = null } = {}) {
  const cands = [];
  if (Number.isFinite(ms(laneAt))) cands.push({ at: laneAt, kind: 'lane' });
  if (Number.isFinite(ms(saveAt))) cands.push({ at: saveAt, kind: 'save' });
  if (Number.isFinite(ms(backupAt))) cands.push({ at: backupAt, kind: 'backup' });
  if (!cands.length) return null;
  const rank = { lane: 2, backup: 1, save: 0 };
  return cands.reduce((a, b) => (ms(b.at) > ms(a.at) || (ms(b.at) === ms(a.at) && rank[b.kind] > rank[a.kind]) ? b : a));
}

/** The words: "kept in step · ‹age›" · "as of its newest save, ‹age›" · "as of its backup ‹age›". */
export function asOfWords(kind, age) {
  const a = age || 'earlier';
  if (kind === 'lane') return KEPT_IN_STEP + ' · ' + a;
  if (kind === 'save' || kind === 'saves') return 'as of its newest save, ' + a;
  return AS_OF_BACKUP(a);
}

/**
 * v4.19.0 (contract §9.1): TWO times, never mixed. A COMPUTER (and a person) says
 * when its newest change was SENT: "last change 9 min ago". The CONNECTION says
 * its own last check that worked: "kept in step · checked 1 min ago" (arrivals.js).
 * `asOfWords('lane', …)` above is the old one-time form; views move to
 * arrivals() and this when the view packages land.
 */
export function lastChangeWords(age) { return LAST_CHANGE(age); }

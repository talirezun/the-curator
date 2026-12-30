/**
 * shared/arrivals.js — v4.19.0 (package W, contract §9.1 and Amendment O1).
 *
 * ONE pure answer to "is everything in step?" for Home, Setup, Teams and the
 * widget. The server, the views and the widget import this; nothing else says
 * "kept in step". No DOM, no clock of its own (`now` is passed), no I/O.
 *
 * TWO FACTS, NEVER MIXED
 *   the CONNECTION  our own last check that worked (`lane.checkedAt`)      "kept in step · checked 1 min ago"
 *   a COMPUTER      when its newest change was SENT (`sentAt`)               "last change 9 min ago"
 *   a PERSON        the same, in the owner's words                           "as of their last update, 14 min ago"
 * The connection may carry a mark (✓ only when the check is at most 5 minutes old
 * AND something has arrived at least once; otherwise a grey dot). A computer or
 * a person NEVER carries a mark.
 *
 * "IN STEP" NEEDS AN ARRIVAL. Nothing arrived yet → never "kept in step".
 * The lane cannot tell "off" from "nothing to send": a computer that is off
 * does not look fine (no mark, its last change grows old).
 *
 * Input
 *   lane:      { on, backupConnected?, trouble?, sentAt?, checkedAt?, arrivedAt?|arrived?, openSince? }
 *              on          the fast lane is switched on
 *              trouble     a key of LANE_TROUBLE when the lane is on but stopped, else null
 *              sentAt      when this computer last sent; null = nothing sent yet
 *              checkedAt   the last check WITHOUT an error (never a failed one)
 *              arrivedAt   when something last arrived from another computer; `arrived: true` when only the fact is known
 *              openSince   when The Curator last started or woke: "no good check for 1 hour while open"
 *   computers: [{ name?, sentAt?, backupAt?, backupKind? ('save' says "as of its newest save") }]   other computers; no name → "Unnamed computer"
 *   people:    [{ name, asOf?, confirmation?: 'confirmed'|'waiting'|'never' }]   (Amendment O1)
 *   now:       ms
 *
 * Output
 *   { arrived, inStep,
 *     connection: { state, checkedAt, words, node, mark, door?, trouble? },
 *     others: [{ kind: 'computer'|'person', name, changeAt, age, words, waiting? }] }
 */
import { fmtAge } from './format.js';
import { asOfWords } from './as-of.js';
import {
  LANE_TROUBLE, HOME_WORDS, KEPT_IN_STEP_CHECKED, KEPT_IN_STEP_LAST_CHECKED, LAST_CHANGE, PERSON_AS_OF,
  AS_OF_BACKUP, BACKUP_TIME_NOT_KNOWN, SAVE_TIME_NOT_KNOWN, UNNAMED_COMPUTER, WAITING_FOR_GITHUB, cleanName,
} from './words.js';

/** A check at most this old, with an arrival, is "kept in step" with a ✓. */
export const IN_STEP_MS = 5 * 60 * 1000;
/** No good check for this long while The Curator is open: the lane is stopped. */
export const STOPPED_MS = 60 * 60 * 1000;
export const CONNECTION_STATES = Object.freeze(['off', 'starting', 'waiting', 'ok', 'quiet', 'stopped']);
/** The door of the one need (contract §9.2): Setup › Backup › the lane's card. */
export const LANE_DOOR = Object.freeze({ section: 'backup', item: 'backup', flow: 'lane', label: HOME_WORDS.door });

const ms = (x) => {
  if (typeof x === 'number') return Number.isFinite(x) ? x : NaN;
  return typeof x === 'string' && x ? Date.parse(x) : NaN;
};
const has = (x) => Number.isFinite(ms(x));

function computerOf(c, now, laneOn) {
  const o = c && typeof c === 'object' ? c : {};
  const name = cleanName(o.name) || UNNAMED_COMPUTER;
  // Lane off: a computer's facts arrive only with a backup — "as of its backup 20 hr ago". Lane on: its last change,
  // and while that is not known yet the time it IS known by (second review 6: turning the lane on made a known time disappear).
  const useLane = laneOn && !o.cloud && has(o.sentAt);
  const at = useLane ? o.sentAt : has(o.backupAt) ? o.backupAt : laneOn && !o.cloud ? o.sentAt : o.backupAt;
  const age = has(at) ? fmtAge(at, now) : null;
  const words = useLane || (laneOn && !o.cloud && !has(at))
    ? LAST_CHANGE(age || 'not known')
    : (o.cloud || o.backupKind === 'save'
      ? (age ? asOfWords('save', age) : SAVE_TIME_NOT_KNOWN)
      : (age ? AS_OF_BACKUP(age) : BACKUP_TIME_NOT_KNOWN));
  return { kind: 'computer', name, changeAt: has(at) ? at : null, age, words, ...(o.cloud ? { cloud: true } : {}) };
}

function personOf(p, now) {
  const o = p && typeof p === 'object' ? p : {};
  const name = cleanName(o.name) || 'Someone';
  const age = has(o.asOf) ? fmtAge(o.asOf, now) : null;
  const conf = o.confirmation === 'never' || o.confirmation === 'waiting' ? o.confirmation : 'confirmed';
  // Amendment O1: a copy GitHub has not confirmed is not followed. The last confirmed one stays in use
  // (its time is shown, with the quiet sentence); a first copy never confirmed shows the name and nothing else.
  if (conf === 'never') return { kind: 'person', name, changeAt: null, age: null, words: '', waiting: true };
  const base = PERSON_AS_OF(age);
  return {
    kind: 'person', name, changeAt: has(o.asOf) ? o.asOf : null, age,
    words: conf === 'waiting' ? base + ' · ' + WAITING_FOR_GITHUB : base,
    ...(conf === 'waiting' ? { waiting: true } : {}),
  };
}

/** @returns {{arrived: boolean, inStep: boolean, connection: Object, others: Object[]}} */
export function arrivals({ lane, computers, people, now } = {}) {
  const t = Number.isFinite(now) ? now : Date.now();
  const l = lane && typeof lane === 'object' ? lane : {};
  const on = l.on === true;
  const arrived = has(l.arrivedAt) || l.arrived === true;
  const checked = has(l.checkedAt) ? ms(l.checkedAt) : NaN;
  const checkedAge = Number.isFinite(checked) ? fmtAge(checked, t) : null;
  const sent = has(l.sentAt);
  const trouble = typeof l.trouble === 'string' && LANE_TROUBLE[l.trouble] ? l.trouble : null;
  const openFor = has(l.openSince) ? t - ms(l.openSince) : 0;
  const noGoodCheck = !Number.isFinite(checked) || t - checked > STOPPED_MS;

  const conn = { state: 'off', checkedAt: null, words: HOME_WORDS.backupOff, node: HOME_WORDS.backupOff, mark: null };
  if (!on) {
    if (l.backupConnected === true && Array.isArray(computers) && computers.some((c) => c && !c.cloud)) conn.door = LANE_DOOR;
  } else if (trouble || (noGoodCheck && openFor > STOPPED_MS && (sent || arrived))) {
    const k = trouble || 'refused';
    // ◆ lives in Needs you only: the connection itself carries no mark.
    Object.assign(conn, { state: 'stopped', words: LANE_TROUBLE[k].simple, node: LANE_TROUBLE[k].simple, trouble: k, checkedAt: Number.isFinite(checked) ? l.checkedAt : null });
  } else if (!sent && !arrived) {
    Object.assign(conn, { state: 'starting', words: 'on · first send in about a minute', node: HOME_WORDS.nodeWaiting, mark: 'waiting' });
  } else if (!arrived) {
    Object.assign(conn, { state: 'waiting', words: 'on · sent ' + (fmtAge(l.sentAt, t) || 'earlier') + ' · nothing has arrived yet', node: HOME_WORDS.nodeWaiting, mark: 'waiting' });
  } else if (Number.isFinite(checked) && t - checked <= IN_STEP_MS) {
    const w = KEPT_IN_STEP_CHECKED(checkedAge);
    Object.assign(conn, { state: 'ok', checkedAt: l.checkedAt, words: w, node: w, mark: 'ready' });
  } else {
    // Something has arrived, but our last good check is old (the computer slept, or GitHub is slow): grey dot, never ✓.
    const w = KEPT_IN_STEP_LAST_CHECKED(checkedAge);
    Object.assign(conn, { state: 'quiet', checkedAt: Number.isFinite(checked) ? l.checkedAt : null, words: w, node: w, mark: 'waiting' });
  }

  const others = [];
  for (const c of Array.isArray(computers) ? computers : []) others.push(computerOf(c, t, on));
  for (const p of Array.isArray(people) ? people : []) others.push(personOf(p, t));
  // "in step" is ONE boolean: a check that worked, recently, and an arrival to show for it.
  return { arrived, inStep: conn.state === 'ok' && arrived, connection: conn, others };
}

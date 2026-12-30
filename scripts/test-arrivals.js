#!/usr/bin/env node
/**
 * test-arrivals.js — OFFLINE. v4.19.0 (CONTRACT-v4190 §9.1, Amendment O1).
 *
 * shared/arrivals.js answers "is everything in step?" for Home, Setup, Teams and
 * the widget. Held here:
 *   §1 every row of the §9.1 state table, with its words and its mark
 *   §2 never "in step" without an arrival (the invariant, swept over many inputs)
 *   §3 a computer and a person NEVER carry a mark; check and change are never swapped
 *   §4 Amendment O1: a copy GitHub has not confirmed shows its quiet sentence, never a warning
 *   §5 the one door, off and on
 *
 * Mutations (restore by file copy, check by shasum): (a) answer "ok" without an
 * arrival; (b) put a `mark` on a computer; (c) read sentAt where the connection
 * wants checkedAt; each turns this suite red.
 */
import { arrivals, IN_STEP_MS, STOPPED_MS, CONNECTION_STATES, LANE_DOOR } from '../src/public/next/shared/arrivals.js';
import { LANE_TROUBLE } from '../src/public/next/shared/words.js';

let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + d); } }
const section = (t) => console.log('\n' + t);

const NOW = Date.parse('2026-12-15T12:00:00Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();
const A = (lane, extra = {}) => arrivals({ now: NOW, lane, ...extra });
const base = { on: true, openSince: ago(600) };

section('§1 the state table');
{
  const off = A({ on: false });
  ok(off.connection.state === 'off' && off.connection.words === 'handoffs travel only when you back up' && off.connection.mark === null, 'off: "handoffs travel only when you back up", no mark');
  const starting = A({ ...base });
  ok(starting.connection.state === 'starting' && starting.connection.words === 'on · first send in about a minute' && starting.connection.mark === 'waiting', 'starting: on, nothing sent yet — "on · first send in about a minute", grey dot');
  const waiting = A({ ...base, sentAt: ago(0), checkedAt: ago(0) });
  ok(waiting.connection.state === 'waiting' && waiting.connection.words === 'on · sent just now · nothing has arrived yet' && waiting.connection.mark === 'waiting', 'waiting: sent, nothing arrived — "on · sent just now · nothing has arrived yet"');
  ok(starting.connection.node === 'on · waiting for your other computers' && waiting.connection.node === 'on · waiting for your other computers', 'Home’s node says "on · waiting for your other computers" (contract §1.3) in both');
  const good = A({ ...base, sentAt: ago(20), checkedAt: ago(1), arrivedAt: ago(9) });
  ok(good.connection.state === 'ok' && good.connection.words === 'kept in step · checked 1 min ago' && good.connection.mark === 'ready' && good.inStep === true, 'ok: checked 1 min ago and something arrived — "kept in step · checked 1 min ago", ✓');
  const edge = A({ ...base, sentAt: ago(20), checkedAt: new Date(NOW - IN_STEP_MS).toISOString(), arrivedAt: ago(30) });
  ok(edge.connection.state === 'ok', 'a check exactly 5 minutes old is still ✓');
  const quiet = A({ on: true, openSince: ago(20), sentAt: ago(300), checkedAt: ago(180), arrivedAt: ago(200) });
  ok(quiet.connection.state === 'quiet' && quiet.connection.words === 'kept in step · last checked 3 hr ago' && quiet.connection.mark === 'waiting' && quiet.inStep === false, 'quiet: last good check 3 hr old — "kept in step · last checked 3 hr ago", grey dot, not ✓');
  const justOver = A({ ...base, sentAt: ago(20), checkedAt: new Date(NOW - IN_STEP_MS - 1000).toISOString(), arrivedAt: ago(30) });
  ok(justOver.connection.state === 'quiet', 'a check one second over 5 minutes is quiet');
  for (const k of Object.keys(LANE_TROUBLE)) {
    const s = A({ ...base, trouble: k, sentAt: ago(5), checkedAt: ago(1), arrivedAt: ago(5) });
    ok(s.connection.state === 'stopped' && s.connection.words === LANE_TROUBLE[k].simple && s.connection.mark === null && s.inStep === false, 'stopped (' + k + '): the one plain sentence of LANE_TROUBLE, no mark (◆ is in Needs you only)');
  }
  const longSilence = A({ ...base, sentAt: ago(200), checkedAt: new Date(NOW - STOPPED_MS - 60000).toISOString(), arrivedAt: ago(200) });
  ok(longSilence.connection.state === 'stopped', 'no good check for 1 hour while open: stopped');
  const justWoke = A({ on: true, openSince: ago(2), sentAt: ago(200), checkedAt: ago(180), arrivedAt: ago(200) });
  ok(justWoke.connection.state === 'quiet', 'the same silence after the computer only just woke is quiet, not stopped');
  ok(CONNECTION_STATES.join() === 'off,starting,waiting,ok,quiet,stopped', 'six states, in the contract’s order');
  ok(A(undefined).connection.state === 'off' && arrivals().connection.state === 'off' && A(null).others.length === 0, 'total: no input is the off state, never a throw');
}

section('§2 never "in step" without an arrival');
{
  const bad = [];
  let n = 0;
  for (const on of [true, false]) for (const sent of [null, ago(3)]) for (const checked of [null, ago(0), ago(4), ago(40), ago(500)])
    for (const arr of [null, ago(1), ago(900)]) for (const arrBool of [undefined, true]) for (const trouble of [null, 'paused']) for (const open of [undefined, ago(10), ago(900)]) {
      n++;
      const lane = { on, sentAt: sent, checkedAt: checked, arrivedAt: arr, ...(arrBool ? { arrived: true } : {}), trouble, openSince: open };
      const r = A(lane);
      const hasArrival = !!(arr || arrBool);
      const says = /kept in step/.test(r.connection.words) || r.connection.mark === 'ready' || r.inStep;
      if (says && !hasArrival) bad.push(JSON.stringify(lane));
      if (r.connection.mark === 'ready' && !(r.connection.state === 'ok' && hasArrival && checked)) bad.push('✓ without check+arrival ' + JSON.stringify(lane));
      if (r.inStep && r.connection.state !== 'ok') bad.push('inStep outside ok ' + JSON.stringify(lane));
    }
  ok(n > 500 && bad.length === 0, 'no "kept in step", no ✓, no inStep without an arrival, over ' + n + ' inputs', bad.slice(0, 3));
  ok(A({ ...base, sentAt: ago(1), checkedAt: ago(0) }).inStep === false, 'a healthy check with nothing arrived is not in step');
  ok(A({ ...base, arrived: true, checkedAt: ago(0) }).connection.state === 'ok', 'an arrival known only as a fact (arrived: true) counts');
  // a FAILED check is not a check: the caller passes only the last check that worked
  ok(A({ ...base, sentAt: ago(1), arrivedAt: ago(1) }).connection.state !== 'ok', 'an arrival with no good check at all is never ✓');
}

section('§3 no mark on a computer or a person; check and change never swapped');
{
  const lane = { ...base, sentAt: ago(20), checkedAt: ago(1), arrivedAt: ago(9) };
  const r = A(lane, { computers: [{ name: 'Mac mini', sentAt: ago(9) }, { sentAt: ago(400) }], people: [{ name: 'Ben Ito', asOf: ago(14) }, { name: 'Cara Lund', asOf: ago(4320) }] });
  const keys = new Set(r.others.flatMap((o) => Object.keys(o)));
  ok(r.others.length === 4 && ![...keys].some((k) => /mark|icon|tick|dot|state|ok|kind-of-status|status/i.test(k) && k !== 'kind'), 'others carry no mark of any kind', [...keys].join());
  ok(r.others[0].words === 'last change 9 min ago' && r.others[0].name === 'Mac mini', 'a computer says its last change ("last change 9 min ago")');
  ok(r.others[1].name === 'Unnamed computer' && r.others[1].words === 'last change 6 hr ago', 'a computer without a name is "Unnamed computer"');
  ok(r.others[2].words === 'as of their last update, 14 min ago' && r.others[3].words === 'as of their last update, 3 days ago', 'a person says "as of their last update, 14 min ago"');
  ok(!r.others.some((o) => /kept in step|in step|checked|live/.test(o.words)), 'a computer or person is never "in step", never "checked", never "live"');
  ok(/checked 1 min ago/.test(r.connection.words) && !/last change/.test(r.connection.words), 'the connection says checked, never last change');
  // swap test: moving the check must move only the connection; moving the change must move only the computer
  const moved = A({ ...lane, checkedAt: ago(3) }, { computers: [{ name: 'Mac mini', sentAt: ago(9) }] });
  ok(/checked 3 min ago/.test(moved.connection.words) && moved.others[0].words === 'last change 9 min ago', 'moving the check leaves the computer’s time alone');
  const moved2 = A(lane, { computers: [{ name: 'Mac mini', sentAt: ago(50) }] });
  ok(/checked 1 min ago/.test(moved2.connection.words) && moved2.others[0].words === 'last change 50 min ago', 'moving a computer’s change leaves the connection’s time alone');
  // a quiet healthy computer is not late: the connection says ✓, the computer only its last change
  const qh = A(lane, { computers: [{ name: 'Mac mini', sentAt: ago(60 * 30) }] });
  ok(qh.connection.mark === 'ready' && qh.others[0].words === 'last change 1 day ago' && qh.others[0].changeAt, 'a computer that sent long ago is not "late" and not flagged: the connection says ✓, the computer its last change');
  // lane off: each computer "as of its backup"
  const off = A({ on: false, backupConnected: true }, { computers: [{ name: 'Mac mini', sentAt: ago(5), backupAt: ago(1200) }] });
  ok(off.others[0].words === 'as of its backup 20 hr ago', 'lane off: "as of its backup 20 hr ago" (the backup time, never the lane’s)');
  // U3: when that time is its newest SAVE (a save arrived with a backup), the words say save, as the project page does: one time, one wording
  const offSave = A({ on: false, backupConnected: true }, { computers: [{ name: 'Mac mini', backupAt: ago(2), backupKind: 'save' }] });
  ok(offSave.others[0].words === 'as of its newest save, 2 min ago', '★ lane off, the time is a save: "as of its newest save, 2 min ago", never "backup" over a save\'s time', offSave.others[0].words);
  // unknown backup/save times: short and true, never "as of its backup a time not known"
  const unkBackup = A({ on: false, backupConnected: true }, { computers: [{ name: 'Mac mini' }] });
  ok(unkBackup.others[0].words === 'backup time not known' && unkBackup.others[0].age === null, '★ lane off, unknown backup time: "backup time not known"', unkBackup.others[0].words);
  const unkSave = A({ on: false, backupConnected: true }, { computers: [{ name: 'Mac mini', backupKind: 'save' }] });
  ok(unkSave.others[0].words === 'save time not known' && unkSave.others[0].age === null, '★ lane off, unknown save time: "save time not known"', unkSave.others[0].words);
  const unkCloud = A({ on: false, backupConnected: true }, { computers: [{ name: 'Claude & ChatGPT', cloud: true }] });
  ok(unkCloud.others[0].words === 'save time not known' && unkCloud.others[0].age === null, '★ cloud with unknown save time: "save time not known"', unkCloud.others[0].words);
  // second review 6: the lane is on but this computer has not sent yet: the known backup time stays, in the lane-off words
  const noSent = A({ ...lane }, { computers: [{ name: 'Mac mini', backupAt: ago(31) }] });
  ok(noSent.others[0].words === 'as of its backup 31 min ago' && noSent.others[0].changeAt, '★ lane on, no change time yet: "as of its backup 31 min ago", not "last change not known"', noSent.others[0].words);
  ok(A({ ...lane }, { computers: [{ name: 'Mac mini', sentAt: ago(9), backupAt: ago(31) }] }).others[0].words === 'last change 9 min ago', '…and once it has sent, its last change wins');
  ok(A({ ...lane }, { computers: [{ name: 'Mac mini' }] }).others[0].words === 'last change not known', '…"not known" only when both are missing');
  ok(A({ ...lane }, { computers: [{ name: 'X', sentAt: 'not a time' }] }).others[0].words === 'last change not known', 'an unreadable time is "not known", never invented');
}

section('§4 Amendment O1: what GitHub has not confirmed is not followed');
{
  const lane = { ...base, sentAt: ago(20), checkedAt: ago(1), arrivedAt: ago(9) };
  const r = A(lane, { people: [{ name: 'Ben Ito', asOf: ago(14), confirmation: 'waiting' }, { name: 'Cara Lund', confirmation: 'never' }, { name: 'Dan', asOf: ago(5), confirmation: 'confirmed' }] });
  ok(r.others[0].words === 'as of their last update, 14 min ago · waiting for GitHub to confirm' && r.others[0].waiting === true, 'a changed copy not yet confirmed: the last confirmed time and the quiet sentence');
  ok(r.others[1].words === '' && r.others[1].changeAt === null && r.others[1].name === 'Cara Lund', 'a first copy never confirmed shows the name and nothing else');
  ok(r.others[2].waiting === undefined && r.others[2].words === 'as of their last update, 5 min ago', 'a confirmed person is plain');
  ok(!r.others.some((o) => /warn|held|wrong|refus|fail|not checked/i.test(o.words)), 'never a warning word');
}

section('§5 the one door');
{
  const withDoor = A({ on: false, backupConnected: true }, { computers: [{ name: 'Mac mini' }] });
  ok(withDoor.connection.door && withDoor.connection.door.flow === 'lane' && withDoor.connection.door.section === 'backup' && withDoor.connection.door.item === 'backup' && withDoor.connection.door.label === 'Keep computers in step…', 'lane off, Backup connected, another computer: the door is {backup, backup, lane}');
  ok(LANE_DOOR.flow === 'lane', 'LANE_DOOR is exported');
  ok(!A({ on: false, backupConnected: false }, { computers: [{ name: 'M' }] }).connection.door, 'no door without Backup');
  ok(!A({ on: false, backupConnected: true }, { computers: [] }).connection.door, 'no door without another computer');
  ok(!A({ ...base, sentAt: ago(1) }, { computers: [{ name: 'M' }] }).connection.door, 'no door once the lane is on');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

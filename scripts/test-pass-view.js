#!/usr/bin/env node
/**
 * test-pass-view.js — OFFLINE. v4.27.0: pure view model for where a project's
 * tasks are (on this computer vs in the cloud), button state, Needs you rows,
 * place words, and the closing-computer promise
 * (`src/public/next/shared/pass-view.js`).
 */

import { TAKE_IT, BRING_IT, passView, placeWordsOf, NO_RIGHT } from '../src/public/next/shared/pass-view.js';

let passed = 0;
let failed = 0;

function ok(cond, msg, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + msg);
  } else {
    failed++;
    console.log('  ✗ ' + msg);
    if (detail !== undefined) {
      console.log('      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600));
    }
  }
}

function section(title) {
  console.log('\n' + title);
}

const CLOSE_SENTENCE = 'You can close this computer.';

const mockClock = (iso) => {
  if (typeof iso !== 'string') return '';
  const m = /T(\d{2}:\d{2})/.exec(iso);
  return m ? m[1] : '';
};

section('§1 constants & empty/default state');
{
  ok(TAKE_IT === 'Take it to the cloud', 'TAKE_IT exact text', TAKE_IT);
  ok(BRING_IT === 'Bring it back', 'BRING_IT exact text', BRING_IT);

  const v = passView();
  ok(v.source === 'none', 'empty: source is none', v.source);
  ok(v.button === 'leave', 'empty: button is leave', v.button);
  ok(v.line === '', 'empty: line is empty', v.line);
  ok(Array.isArray(v.rows) && v.rows.length === 0, 'empty: rows is empty', v.rows);
  ok(v.places instanceof Map && v.places.size === 0, 'empty: places is empty Map');
  ok(
    v.counts.cloud === 0 && v.counts.here === 0 && v.counts.notTaken === 0 && v.counts.back === 0 && v.counts.notSent === 0,
    'empty: all counts are 0',
    v.counts,
  );
  ok(v.repository === null, 'empty: repository is null', v.repository);
  ok(typeof v.mark === 'string' && v.mark.length > 0, 'empty: mark is a non-empty string', v.mark);
  ok(placeWordsOf(v, 'T-001') === '', 'placeWordsOf returns "" for unknown task');
}

section('§2 checked state: places, counts, line, button, closing sentence');
{
  const oneCloud = passView({
    check: {
      state: 'checked',
      checkedAt: '2026-12-30T14:00:00Z',
      tasks: [{ id: 'T-001', place: 'cloud', taken: true, since: '2026-12-30T13:55:00Z' }],
    },
    clock: mockClock,
  });
  ok(oneCloud.source === 'checked', 'one cloud: source is checked');
  ok(oneCloud.button === 'back', 'one cloud: button is back');
  ok(
    oneCloud.line === '1 task in the cloud. You can close this computer.',
    'one cloud: exact line with closing sentence',
    oneCloud.line,
  );
  ok(placeWordsOf(oneCloud, 'T-001') === 'in the cloud · taken 13:55', 'one cloud: the time of the claim', placeWordsOf(oneCloud, 'T-001'));

  const twoCloud = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'cloud', taken: true },
      ],
    },
  });
  ok(
    twoCloud.line === '2 tasks in the cloud. You can close this computer.',
    'two cloud: plural with closing sentence',
    twoCloud.line,
  );

  const mixed = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'here' },
        { id: 'T-003', place: 'not-taken' },
        { id: 'T-004', place: 'back' },
      ],
    },
  });
  ok(
    mixed.line === '1 task in the cloud, 1 still here, 1 not taken yet, 1 finished.',
    'mixed checked: exact line without closing sentence',
    mixed.line,
  );
  ok(!mixed.line.includes(CLOSE_SENTENCE), 'mixed checked: never shows closing sentence');
  ok(mixed.button === 'back', 'mixed checked without not-sent: button is back');

  const cloudAndNotSent = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'not-sent' },
      ],
    },
  });
  ok(cloudAndNotSent.button === 'leave', 'cloud + not-sent: button stays leave', cloudAndNotSent.button);
  ok(
    cloudAndNotSent.line === '1 task in the cloud, 1 still here.',
    'cloud + not-sent: not-sent counted in still here, no closing sentence',
    cloudAndNotSent.line,
  );
  ok(cloudAndNotSent.counts.here === 1 && cloudAndNotSent.counts.notSent === 1, 'cloud + not-sent: counts.here includes notSent', cloudAndNotSent.counts);

  const onlyNotTaken = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'not-taken' }],
    },
  });
  ok(onlyNotTaken.line === 'No task in the cloud, 1 not taken yet.', 'only not-taken: exact line', onlyNotTaken.line);
  ok(onlyNotTaken.button === 'back', 'only not-taken: button is back');

  const onlyHere = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'here' }, { id: 'T-002', place: 'back' }],
    },
  });
  ok(onlyHere.line === '', 'only here and back: line is empty', onlyHere.line);
  ok(onlyHere.button === 'leave', 'only here and back: button is leave');

  // Unknown place or missing id in check.tasks is ignored
  const badCheckEntries = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: '', place: 'here' },
        { place: 'here' },
        { id: 'T-002', place: 'somewhere-else' },
      ],
    },
  });
  ok(badCheckEntries.places.size === 1 && badCheckEntries.counts.here === 0, 'invalid check entries ignored');
  ok(badCheckEntries.line === '1 task in the cloud. You can close this computer.', 'invalid check entries do not block closing sentence');
}

section('§3 checked + report interaction');
{
  // Report item for a task check does not know:
  // open cloud -> becomes 'here' (agent said so, GitHub does not show it)
  // open: false -> left out
  const ghostCloud = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'cloud', taken: true, since: '2026-12-30T14:00:00Z' }],
    },
    report: {
      repository: 'acme/curator',
      by: 'Claude',
      items: [
        { id: 'r1', task: 'T-001', place: 'cloud', sentAt: '2026-12-30T13:50:00Z', takenAt: '2026-12-30T13:52:00Z', open: true },
        { id: 'r2', task: 'T-002', place: 'cloud', open: true },
        { id: 'r3', task: 'T-003', place: 'cloud', open: false },
        { id: 'r4', task: 'T-004', place: 'not-sent', open: false },
      ],
    },
    clock: mockClock,
  });
  ok(ghostCloud.places.get('T-001').place === 'cloud', 'check wins for T-001');
  ok(
    placeWordsOf(ghostCloud, 'T-001') === 'in the cloud · taken 14:00',
    'GitHub’s time of the claim wins over the agents’ word',
    placeWordsOf(ghostCloud, 'T-001'),
  );
  ok(ghostCloud.places.get('T-002').place === 'here', 'unknown-to-check open report cloud becomes here', ghostCloud.places.get('T-002'));
  ok(!ghostCloud.places.has('T-003') && !ghostCloud.places.has('T-004'), 'unknown-to-check open:false report items are left out');
  ok(!ghostCloud.line.includes(CLOSE_SENTENCE), 'ghost open cloud report item blocks closing sentence', ghostCloud.line);
  ok(ghostCloud.line === '1 task in the cloud, 1 still here.', 'ghost cloud counted as still here', ghostCloud.line);
  ok(ghostCloud.repository === 'acme/curator', 'repository taken from report');

  // Check wins over report even when report says 'not-sent' and check says 'cloud'
  const checkWinsOverNotSent = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'cloud', taken: true }],
    },
    report: {
      items: [{ id: 'r1', task: 'T-001', place: 'not-sent', open: true }],
    },
  });
  ok(checkWinsOverNotSent.places.get('T-001').place === 'cloud', 'check cloud wins over report not-sent');
  ok(checkWinsOverNotSent.rows.length === 0, 'no not-sent row when check says cloud');
  ok(checkWinsOverNotSent.line === '1 task in the cloud. You can close this computer.', 'closing sentence allowed when check confirms cloud');

  // Unknown-to-check open report 'not-sent' stays 'not-sent' and forces button 'leave'
  const unknownNotSent = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'cloud', taken: true }],
    },
    report: {
      items: [{ id: 'r1', place: 'not-sent', open: true }],
    },
  });
  ok(unknownNotSent.places.get('w:r1').place === 'not-sent', 'report item without task uses w:<id> key');
  ok(unknownNotSent.button === 'leave', 'unknown-to-check open not-sent keeps button leave');
  ok(unknownNotSent.rows.length === 1 && unknownNotSent.rows[0].reason === 'One piece of work was not sent', 'key without task gets generic reason', unknownNotSent.rows);
}

section('§4 unchecked states (none, unknown, absent) & report open flag');
{
  const repOne = passView({
    check: { state: 'unknown', tasks: [{ id: 'T-001', place: 'back' }] },
    report: {
      repository: 'acme/app',
      items: [{ id: 'r1', task: 'T-001', place: 'cloud', takenAt: '2026-12-30T12:00:00Z', open: true }],
    },
    by: 'Claude',
  });
  ok(repOne.source === 'reported', 'unknown check with report: source is reported');
  ok(repOne.line === 'Claude says 1 task is in the cloud.', 'unchecked 1 cloud: exact line', repOne.line);
  ok(!repOne.line.includes(CLOSE_SENTENCE), 'unchecked never has closing sentence');
  ok(repOne.button === 'back', 'unchecked open cloud: button is back');

  const repTwo = passView({
    report: {
      by: 'Codex',
      items: [
        { id: 'r1', task: 'T-001', place: 'cloud', takenAt: '2026-12-30T12:00:00Z', open: true },
        { id: 'r2', task: 'T-002', place: 'cloud', open: true },
      ],
    },
  });
  ok(repTwo.line === 'Codex says 2 tasks are in the cloud.', 'unchecked 2 cloud uses report.by', repTwo.line);

  const repDefaultBy = passView({
    report: {
      items: [{ id: 'r1', task: 'T-001', place: 'not-sent', open: true }],
    },
  });
  ok(
    repDefaultBy.line === 'Your agent says no task is in the cloud, 1 still here.',
    'unchecked default by + 0 cloud + 1 not-sent',
    repDefaultBy.line,
  );
  ok(repDefaultBy.button === 'leave', 'unchecked not-sent: button is leave');

  // open: false cloud item counts in cloud (and line) but NOT in out (so button is 'leave')
  const closedCloud = passView({
    report: {
      items: [{ id: 'r1', task: 'T-001', place: 'cloud', takenAt: '2026-12-30T12:00:00Z', open: false }],
    },
    by: 'Claude',
  });
  ok(closedCloud.counts.cloud === 1, 'closed report cloud still counts in counts.cloud');
  ok(closedCloud.line === 'Claude says 1 task is in the cloud.', 'closed report cloud still produces line', closedCloud.line);
  ok(closedCloud.button === 'leave', 'closed report cloud does not count toward out -> button is leave', closedCloud.button);
}

section('§5 finished plan tasks & silent local tasks');
{
  // Merged, done, canceled tasks are never counted and have no place (even check's not-sent/not-taken)
  const finished = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-001', place: 'cloud', taken: true },
        { id: 'T-002', place: 'not-sent' },
        { id: 'T-003', place: 'not-taken' },
        { id: 'T-004', place: 'here' },
      ],
    },
    report: {
      items: [{ id: 'r1', task: 'T-002', place: 'not-sent', open: true }],
    },
    tasks: [
      { id: 'T-001', title: 'Active', state: 'in-progress', here: false },
      { id: 'T-002', title: 'Shipped', state: 'merged', here: true },
      { id: 'T-003', title: 'Finished', state: 'done', here: true },
      { id: 'T-004', title: 'Dropped', state: 'canceled', here: true },
    ],
  });
  ok(finished.places.size === 1 && finished.places.has('T-001'), 'finished tasks excluded from places');
  ok(finished.rows.length === 0, 'finished tasks produce no Needs you rows', finished.rows);
  ok(finished.counts.cloud === 1 && finished.counts.here === 0 && finished.counts.notTaken === 0 && finished.counts.notSent === 0, 'finished tasks excluded from counts', finished.counts);
  ok(finished.line === '1 task in the cloud. You can close this computer.', 'finished tasks do not block closing sentence', finished.line);

  // Silent agent task: state 'in-progress' and here === true with no place
  const withSilent = passView({
    check: {
      state: 'checked',
      tasks: [{ id: 'T-001', place: 'cloud', taken: true }],
    },
    tasks: [
      { id: 'T-001', title: 'Cloud work', state: 'in-progress', here: false },
      { id: 'T-002', title: 'Local silent', state: 'in-progress', here: true },
      { id: 'T-003', title: 'Not started', state: 'to-do', here: true },
      { id: 'T-004', title: 'Elsewhere', state: 'in-progress', here: false },
    ],
  });
  ok(withSilent.counts.here === 1, 'silent in-progress+here task counted in counts.here', withSilent.counts);
  ok(!withSilent.places.has('T-002'), 'silent task gets no entry in places');
  ok(placeWordsOf(withSilent, 'T-002') === '', 'placeWordsOf silent task is ""');
  ok(withSilent.line === '1 task in the cloud, 1 still here.', 'silent task blocks closing sentence', withSilent.line);

  // Silent task is NOT counted when out === 0 and notSent === 0
  const silentAlone = passView({
    check: { state: 'checked', tasks: [] },
    tasks: [{ id: 'T-002', title: 'Local silent', state: 'in-progress', here: true }],
  });
  ok(silentAlone.counts.here === 0, 'silent task not counted when out===0 and notSent===0', silentAlone.counts);
  ok(silentAlone.line === '', 'silent task alone gives empty line');
}

section('§6 Needs you rows, ordering & mainChanged');
{
  const view = passView({
    check: {
      state: 'checked',
      mainChanged: true,
      tasks: [
        { id: 'T-006', place: 'not-taken' },
        { id: 'T-005', place: 'not-sent' },
        { id: 'T-004', place: 'not-sent' },
        { id: 'T-003', place: 'not-taken' },
      ],
    },
    report: {
      items: [{ id: 'orphan-1', place: 'not-sent', open: true }],
    },
    tasks: [
      { id: 'T-003', title: 'Third task', state: 'to-do' },
      { id: 'T-004', title: 'Fourth task', state: 'in-progress' },
      { id: 'T-006', title: '', state: 'to-do' },
    ],
  });

  ok(view.rows.length === 6, 'all 6 rows present (3 not-sent, 2 not-taken, 1 main)', view.rows);
  const kindsAndIds = view.rows.map((r) => r.kind + ':' + r.id);
  ok(
    JSON.stringify(kindsAndIds) === JSON.stringify([
      'not-sent:T-004',
      'not-sent:T-005',
      'not-sent:w:orphan-1',
      'not-taken:T-003',
      'not-taken:T-006',
      'main:main',
    ]),
    'rows ordered: not-sent (in task order, then extra), not-taken (in task order), main',
    kindsAndIds,
  );

  ok(view.rows[0].reason === 'T-004 Fourth task was not sent', 'not-sent with title', view.rows[0].reason);
  ok(view.rows[0].detail === 'No agent in the cloud can take it. It stays on this computer and stops when you close it.', 'not-sent detail');
  ok(view.rows[0].icon === 'cloud', 'not-sent icon is cloud');

  ok(view.rows[1].reason === 'T-005 was not sent', 'not-sent without title uses id', view.rows[1].reason);
  ok(view.rows[2].reason === 'One piece of work was not sent', 'not-sent without task uses generic reason', view.rows[2].reason);

  ok(view.rows[3].reason === 'T-003 Third task was not taken', 'not-taken with title', view.rows[3].reason);
  ok(view.rows[3].detail === 'It is on GitHub, but no agent in the cloud has begun it.', 'not-taken detail');
  ok(view.rows[4].reason === 'T-006 was not taken', 'not-taken with empty title uses id', view.rows[4].reason);

  ok(view.rows[5].reason === 'main was changed without a pull request', 'mainChanged reason');
  ok(view.rows[5].detail === 'Look at the change on GitHub before you go on.', 'mainChanged detail');
  ok(view.rows[5].icon === 'cloud', 'mainChanged icon is cloud');

  // mainChanged is ignored when check is not 'checked'
  const uncheckedMain = passView({
    check: { state: 'unknown', mainChanged: true },
  });
  ok(uncheckedMain.rows.length === 0, 'mainChanged ignored when check.state !== checked');
}

section('§7 placeWords precedence & clock edge cases');
{
  const v = passView({
    check: {
      state: 'checked',
      tasks: [
        { id: 'T-1', place: 'cloud', taken: true, since: '2026-12-30T10:00:00Z' },
        { id: 'T-2', place: 'cloud', taken: false, since: '2026-12-30T10:00:00Z' },
        { id: 'T-3', place: 'cloud', taken: false, since: '2026-12-30T10:00:00Z' },
        { id: 'T-4', place: 'cloud', taken: true, since: 'not-a-date' },
        { id: 'T-5', place: 'not-taken' },
        { id: 'T-6', place: 'here' },
        { id: 'T-7', place: 'not-sent' },
        { id: 'T-8', place: 'back' },
      ],
    },
    report: {
      items: [
        { id: 'r1', task: 'T-1', place: 'cloud', sentAt: '2026-12-30T11:00:00Z', takenAt: '2026-12-30T12:00:00Z', open: true },
        { id: 'r2', task: 'T-2', place: 'cloud', sentAt: '2026-12-30T11:00:00Z', open: true },
        { id: 'r3', task: 'T-3', place: 'cloud', sentAt: 'bad', takenAt: 'bad', open: true },
      ],
    },
    clock: mockClock,
  });

  ok(placeWordsOf(v, 'T-1') === 'in the cloud · taken 10:00', 'taken: the time GitHub gives', placeWordsOf(v, 'T-1'));
  ok(placeWordsOf(v, 'T-2') === 'in the cloud · sent 11:00', 'not taken: when it was sent', placeWordsOf(v, 'T-2'));
  ok(placeWordsOf(v, 'T-3') === 'in the cloud', 'an unreadable time is left out', placeWordsOf(v, 'T-3'));
  ok(placeWordsOf(v, 'T-4') === 'in the cloud · taken', 'taken at a time nobody can read', placeWordsOf(v, 'T-4'));
  ok(placeWordsOf(v, 'T-5') === 'in the cloud · not taken yet', 'not-taken words', placeWordsOf(v, 'T-5'));
  ok(placeWordsOf(v, 'T-6') === '' && placeWordsOf(v, 'T-7') === '' && placeWordsOf(v, 'T-8') === '', 'here/not-sent/back give ""');

  const noClock = passView({
    check: { state: 'checked', tasks: [{ id: 'T-1', place: 'cloud', taken: true, since: '2026-12-30T10:00:00Z' }] },
  });
  ok(placeWordsOf(noClock, 'T-1') === 'in the cloud · taken', 'without a clock no time is said');
}

section('§8 mark changes iff button, line or rows change');
{
  const base = passView({
    check: { state: 'checked', tasks: [{ id: 'T-1', place: 'cloud', taken: true, since: '2026-12-30T10:00:00Z' }] },
    clock: mockClock,
  });
  const differentTime = passView({
    check: { state: 'checked', tasks: [{ id: 'T-1', place: 'cloud', taken: true, since: '2026-12-30T15:30:00Z' }] },
    report: { repository: 'acme/other', items: [] },
    clock: mockClock,
  });
  const withMain = passView({
    check: { state: 'checked', mainChanged: true, tasks: [{ id: 'T-1', place: 'cloud', taken: true, since: '2026-12-30T10:00:00Z' }] },
    clock: mockClock,
  });
  const withHere = passView({
    check: { state: 'checked', tasks: [{ id: 'T-1', place: 'cloud', taken: true }, { id: 'T-2', place: 'here' }] },
  });

  ok(base.mark === differentTime.mark, 'mark unchanged when only timestamps/repository change');
  ok(base.mark !== withMain.mark, 'mark changes when a row is added');
  ok(base.mark !== withHere.mark, 'mark changes when line changes');
}

section('§9 exhaustive sweep: closing sentence promise');
{
  const checkStates = ['none', 'unknown', 'checked', undefined];
  const allPlaces = ['cloud', 'here', 'not-sent', 'not-taken', 'back'];

  // Generate all 1-, 2-, and 3-task place tuples (5 + 25 + 125 = 155)
  const tuples = [];
  for (const p1 of allPlaces) {
    tuples.push([p1]);
    for (const p2 of allPlaces) {
      tuples.push([p1, p2]);
      for (const p3 of allPlaces) {
        tuples.push([p1, p2, p3]);
      }
    }
  }

  // Report & silent-task scenarios combined with every tuple and state
  const extras = [
    { name: 'no-report', report: undefined, tasks: undefined },
    { name: 'rep-same-open-cloud', report: { items: [{ id: 'r1', task: 'T-001', place: 'cloud', open: true }] }, tasks: undefined },
    { name: 'rep-other-open-cloud', report: { items: [{ id: 'r2', task: 'T-099', place: 'cloud', open: true }] }, tasks: undefined },
    { name: 'rep-other-closed-cloud', report: { items: [{ id: 'r3', task: 'T-099', place: 'cloud', open: false }] }, tasks: undefined },
    { name: 'rep-other-open-here', report: { items: [{ id: 'r4', task: 'T-099', place: 'here', open: true }] }, tasks: undefined },
    { name: 'rep-other-open-not-sent', report: { items: [{ id: 'r5', task: 'T-099', place: 'not-sent', open: true }] }, tasks: undefined },
    { name: 'silent-local', report: undefined, tasks: [{ id: 'T-098', title: 'Silent', state: 'in-progress', here: true }] },
  ];

  let sweepTotal = 0;
  let sweepFailures = 0;
  let firstFailure = null;
  let closingShownCount = 0;

  for (const state of checkStates) {
    for (const tuple of tuples) {
      const checkTasks = tuple.map((place, i) => ({ id: 'T-00' + (i + 1), place }));
      const check = state === undefined ? undefined : { state, tasks: checkTasks };

      for (const extra of extras) {
        sweepTotal++;
        const view = passView({ check, report: extra.report, tasks: extra.tasks, by: 'Claude' });
        const hasClosing = view.line.includes(CLOSE_SENTENCE);
        if (hasClosing) closingShownCount++;

        const anyOutsideCloud =
          view.counts.here > 0 ||
          view.counts.notTaken > 0 ||
          view.counts.back > 0 ||
          view.counts.notSent > 0;
        const shouldClose = state === 'checked' && view.counts.cloud > 0 && !anyOutsideCloud;

        if (hasClosing !== shouldClose) {
          sweepFailures++;
          if (!firstFailure) {
            firstFailure = { state, tuple, extra: extra.name, line: view.line, counts: view.counts, hasClosing, shouldClose };
          }
        }
      }
    }
  }

  ok(sweepFailures === 0, `sweep (${sweepTotal} cases): closing sentence iff checked + cloud>0 + none outside cloud`, firstFailure || undefined);
  ok(closingShownCount > 0, `sweep positive control: closing sentence appeared in ${closingShownCount} valid cases`);
}

section('§10 bad inputs never throw & HTML stays plain text');
{
  const badInputs = [
    undefined,
    null,
    'not-an-object',
    42,
    true,
    [],
    { check: null, report: null, tasks: null, by: null, clock: null },
    { check: 'checked', report: 'bad', tasks: 'bad', by: 123, clock: 'bad' },
    { check: [], report: [], tasks: [null, undefined, 42, 'x', {}], by: {} },
    {
      check: {
        state: 'checked',
        tasks: [null, undefined, 7, 'T-1', {}, { id: 123, place: 'cloud', taken: true }, { id: 'T-1', place: 'invalid' }],
      },
      report: {
        repository: 123,
        by: ['bad'],
        items: [null, undefined, 7, {}, { id: 9, place: 'cloud', taken: true }, { task: 'T-1', place: 'bad' }],
      },
      clock: () => { throw new Error('clock boom'); },
    },
  ];

  let threw = null;
  for (const inp of badInputs) {
    try {
      const v = passView(inp);
      if (!v || !(v.places instanceof Map) || !Array.isArray(v.rows)) {
        threw = { inp, msg: 'unexpected shape' };
        break;
      }
    } catch (err) {
      threw = { inp, err: String(err) };
      break;
    }
  }
  ok(threw === null, `all ${badInputs.length} bad inputs to passView never throw`, threw || undefined);

  let pwThrew = null;
  for (const badView of [undefined, null, 'x', 42, {}, { places: null }, { places: {} }]) {
    try {
      if (placeWordsOf(badView, 'T-1') !== '') pwThrew = badView;
      if (placeWordsOf(badView, null) !== '') pwThrew = badView;
    } catch (err) {
      pwThrew = String(err);
    }
  }
  ok(pwThrew === null, 'placeWordsOf never throws on bad inputs', pwThrew || undefined);

  // HTML in report/task fields stays literal plain text (no escaping, no added markup)
  const htmlId = '<img src=x onerror=alert(1)>';
  const htmlTitle = '<b>Fix & check</b>';
  const htmlBy = '<script>x</script>';
  const htmlView = passView({
    report: {
      by: htmlBy,
      items: [
        { id: htmlId, task: htmlId, label: '<i>label</i>', place: 'not-sent', open: true },
      ],
    },
    tasks: [{ id: htmlId, title: htmlTitle, state: 'in-progress' }],
  });
  ok(
    htmlView.line === `${htmlBy} says no task is in the cloud, 1 still here.`,
    'HTML in by stays plain text in line',
    htmlView.line,
  );
  ok(
    htmlView.rows.length === 1 && htmlView.rows[0].reason === `${htmlId} ${htmlTitle} was not sent`,
    'HTML in id and title stays plain text in row reason',
    htmlView.rows[0] && htmlView.rows[0].reason,
  );
  ok(!htmlView.line.includes('&lt;') && !htmlView.rows[0].reason.includes('&lt;'), 'no HTML entities invented');
}

section('§ finished there, and on another computer');
{
  const done = { state: 'checked', tasks: [{ id: 'T-001', place: 'back', merged: true }, { id: 'T-002', place: 'back' }] };
  const rep = (open) => ({ items: [{ id: 'w1', task: 'T-001', place: 'cloud', open }, { id: 'w2', task: 'T-002', place: 'cloud', open }] });
  const morning = passView({ check: done, report: rep(true) });
  ok(morning.button === 'back' && morning.line === '2 tasks finished in the cloud.', 'all finished overnight, not asked for yet: Bring it back stays', morning);
  const after = passView({ check: done, report: rep(false) });
  ok(after.button === 'leave' && after.line === '', 'asked for: nothing more to say, ready for the next time', after);
  const other = passView({ check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true }, { id: 'T-002', place: 'here', onThis: false }] } });
  ok(other.line === '1 task in the cloud, 1 on another computer.', 'a task on another computer is not “still here”, and there is no promise', other.line);
}

section('§ a label is no agent: sent is not taken');
{
  const put = (a, b) => ({ state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', since: '2026-12-30T19:44:00Z', ...a }, { id: 'T-002', place: 'cloud', since: '2026-12-30T19:44:00Z', ...b }] });
  const rep = { items: [{ id: 'w1', task: 'T-001', place: 'cloud', takenAt: '2026-12-30T19:50:00Z', open: true }] };
  for (const no of [{ taken: false }, {}]) {
    const v = passView({ check: put(no, no), report: rep, clock: mockClock });
    ok(v.line === '2 tasks sent to the cloud. You can close this computer.', 'nobody took any: sent, and the work lies there', v.line);
    ok(placeWordsOf(v, 'T-001') === 'in the cloud · sent 19:44', 'the agents’ word does not make it taken', placeWordsOf(v, 'T-001'));
  }
  const one = passView({ check: put({ taken: true }, { taken: false }), clock: mockClock });
  ok(one.line === '2 tasks in the cloud. You can close this computer.' && placeWordsOf(one, 'T-001') === 'in the cloud · taken 19:44' && placeWordsOf(one, 'T-002') === 'in the cloud · sent 19:44', 'one taken: each says its own', one.line);
  const said = passView({ report: { items: [{ id: 'w1', task: 'T-001', place: 'cloud', sentAt: '2026-12-30T19:44:00Z', open: true }] }, by: 'Claude' });
  ok(said.line === 'Claude says 1 task was sent to the cloud.', 'reported as sent only', said.line);
  const late = passView({ check: { state: 'checked', tasks: [{ id: 'T-001', place: 'not-taken' }] } });
  ok(late.rows.length === 1 && late.rows[0].kind === 'not-taken' && !late.line.includes(CLOSE_SENTENCE), 'nobody came in time: the failed row, and no promise', late);
}

section('§ what the look at GitHub adds: closed, and a token that may not look');
{
  const c = passView({ check: { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true }, { id: 'T-002', place: 'back', closed: true }] } });
  ok(c.line === '1 task in the cloud, 1 closed without a merge.', 'closed without a merge is not finished', c.line);
  const report = { items: [{ id: 'w1', task: 'T-001', place: 'cloud', takenAt: '2026-12-30T19:50:00Z', open: true }] };
  const n = passView({ check: { state: 'unknown', why: 'no-right', tasks: [] }, report, by: 'Claude' });
  ok(n.line === 'Claude says 1 task is in the cloud. ' + NO_RIGHT, 'no right: said, with the place where a token is changed', n.line);
  for (const why of ['no-token', 'refused', 'unreachable', 'late', 'old', 'limited']) {
    const u = passView({ check: { state: 'unknown', why, tasks: [] }, report, by: 'Claude' });
    ok(u.line === 'Claude says 1 task is in the cloud.', why + ': the agents’ word, no promise', u.line);
  }
  ok(passView({ check: { state: 'unknown', why: 'no-right' } }).line === '', 'nothing sent: nothing said of a token');
}

section('§ second reading: reported back on this computer while GitHub still shows it hung');
{
  // "Take it now" was said and the agent reports T-001 at work here again; the lab's label is still on the pull request.
  const check = { state: 'checked', tasks: [{ id: 'T-001', place: 'cloud', taken: true, since: '2026-12-30T19:44:00Z' }, { id: 'T-002', place: 'cloud', taken: true, since: '2026-12-30T19:45:00Z' }] };
  const tasks = [{ id: 'T-001', title: 'Basket', state: 'in-progress', here: true }, { id: 'T-002', title: 'Prices', state: 'todo' }];
  const back = passView({ check, tasks, report: { items: [{ id: 'w1', task: 'T-001', place: 'here', open: false }, { id: 'w2', task: 'T-002', place: 'cloud', sentAt: '2026-12-30T19:40:00Z', open: true }] } });
  ok(!/You can close this computer/.test(back.line), 'no promise while a task is reported at work here', back.line);
  ok(back.line === '1 task in the cloud, 1 still here.', 'it is counted here', back.line);
  ok(placeWordsOf(back, 'T-001') === '' && /^in the cloud/.test(placeWordsOf(back, 'T-002')), 'and its grey words are this computer’s again');
  // Marked to go and still running here (the sender has not finished): the same.
  const going = passView({ check, tasks, report: { items: [{ id: 'w1', task: 'T-001', place: 'here', open: true }, { id: 'w2', task: 'T-002', place: 'cloud', open: true }] } });
  ok(going.line === '1 task in the cloud, 1 still here.', 'marked to go, still here: no promise', going.line);
  // Dumb cross-check: without that report the promise stands.
  const plain = passView({ check, tasks, report: { items: [{ id: 'w1', task: 'T-001', place: 'cloud', open: true }, { id: 'w2', task: 'T-002', place: 'cloud', open: true }] } });
  ok(plain.line === '2 tasks in the cloud. You can close this computer.', 'both reported in the cloud: the promise', plain.line);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

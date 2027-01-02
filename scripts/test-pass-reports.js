/**
 * test-pass-reports.js — OFFLINE suite guarding `sent`, `taken`, `pass`,
 * `passPlaceOf`, `passItemsOf` in src/brain/workers.js and
 * `passReport`, `passRows` in src/brain/pass-reports.js.
 *
 *   §1  WORKER_STATES, `pass` / `sent` / `taken` cleaning, key order, legacy byte-identity
 *   §2  applyWorkersUpdate rules for `sent`, `taken`, `pass`, little-writing, ended records
 *   §3  workerState & countWorkers rules for `sent` vs `started` / `no-news` / `taken` / ended / task-merged
 *   §4  passPlaceOf rules (open, ended failed/stopped/finished, missing/non-boolean pass)
 *   §5  passItemsOf rules (pruning, taskState, dedup, ended-in-cloud suppression, takenAt, sorting)
 *   §6  passRows rules (filtering, singular/plural, ids, count, since, repository, hasPlan, fix)
 *   §7  passReport over a real temporary knowledge folder + module hygiene
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-pass-reports-')));
const userDataDir = path.join(tmpBase, 'user-data');
const domainsDir = path.join(tmpBase, 'domains');
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(domainsDir, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = userDataDir;
process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;

const { __setDomainsDirOverride } = await import(pathToFileURL(path.join(ROOT, 'src/brain/config.js')).href);
__setDomainsDirOverride(domainsDir);

const {
  WORKER_STATES,
  WORKER_END_STATES,
  cleanWorkerEntry,
  validateWorkersFile,
  applyWorkersUpdate,
  workerState,
  countWorkers,
  passPlaceOf,
  passItemsOf,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers.js')).href);

const {
  passReport,
  passRows,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/pass-reports.js')).href);

const { writeWorkersFile } = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers-file.js')).href);
const {
  saveWorkingState,
  createProject,
  machineId,
} = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(actual, expected, label) {
  ok(actual === expected, `${label}${actual === expected ? '' : `\n        expected: ${JSON.stringify(expected)}\n        actual:   ${JSON.stringify(actual)}`}`);
}
function deepEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  ok(a === b, `${label}${a === b ? '' : `\n        expected: ${b}\n        actual:   ${a}`}`);
}
function section(title) { console.log(`\n${title}`); }

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-29T10:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

function makeDomain(name) {
  const dir = path.join(domainsDir, name);
  fs.mkdirSync(path.join(dir, 'wiki'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), `# ${name}\n`, 'utf8');
  return dir;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1  WORKER_STATES, pass/sent/taken cleaning, key order, legacy byte-identity');
// ═══════════════════════════════════════════════════════════════════════════

deepEq([...WORKER_STATES], ['sent', 'started', 'working', 'finished', 'failed', 'stopped'], 'WORKER_STATES starts with sent');
ok(!WORKER_END_STATES.includes('sent'), 'sent is not an end state');

// cleanWorkerEntry: pass boolean, omitted/null, and invalid values
{
  const rTrue = cleanWorkerEntry({ id: 'w1', state: 'sent', pass: true }, NOW);
  ok(rTrue.entry !== null && rTrue.entry.state === 'sent' && rTrue.entry.pass === true, 'state sent and pass: true accepted');
  eq(rTrue.notes.length, 0, 'clean sent + pass: true produces no notes');

  const rFalse = cleanWorkerEntry({ id: 'w1', state: 'working', pass: false }, NOW);
  ok(rFalse.entry !== null && rFalse.entry.pass === false, 'pass: false accepted');
  eq(rFalse.notes.length, 0, 'pass: false produces no notes');

  const rNull = cleanWorkerEntry({ id: 'w1', state: 'started', pass: null }, NOW);
  ok(rNull.entry !== null && !('pass' in rNull.entry), 'pass: null omitted without note');
  eq(rNull.notes.length, 0, 'pass: null produces no notes');

  for (const bad of ['true', 'false', 1, 0, '', {}, []]) {
    const rBad = cleanWorkerEntry({ id: 'w1', state: 'started', pass: bad }, NOW);
    ok(rBad.entry !== null && !('pass' in rBad.entry), `invalid pass ${JSON.stringify(bad)} dropped`);
    ok(rBad.notes.includes('workers[w1]: dropped pass (must be true or false)'), `invalid pass ${JSON.stringify(bad)} emits exact note`);
  }
}

// validateWorkersFile: sent, taken, taken without sent, key order
{
  const raw = JSON.stringify({
    v: 1,
    saved: iso(NOW),
    workers: [
      {
        id: 'w-good',
        heard: iso(NOW - 5 * MIN),
        started: iso(NOW - 20 * MIN),
        taken: iso(NOW - 15 * MIN),
        sent: iso(NOW - 20 * MIN),
        pass: true,
        where: 'cloud',
        task: 'T-004',
        harness: 'claude-code',
      },
      {
        id: 'w-taken-only',
        where: 'cloud',
        taken: iso(NOW - 10 * MIN),
        started: iso(NOW - 15 * MIN),
        heard: iso(NOW - 10 * MIN),
      },
      {
        id: 'w-bad-times',
        where: 'cloud',
        pass: 'yes',
        sent: 'not-a-date',
        taken: iso(NOW - 5 * MIN),
        started: iso(NOW - 15 * MIN),
        heard: iso(NOW - 10 * MIN),
      },
    ],
    plans: [],
  });
  const res = validateWorkersFile(raw);
  ok(res.ok === true, 'validateWorkersFile accepts valid file');
  const wGood = res.file.workers.find((w) => w.id === 'w-good');
  deepEq(
    Object.keys(wGood),
    ['id', 'harness', 'where', 'task', 'pass', 'sent', 'taken', 'started', 'heard'],
    'record key order is id, ...optional, sent, taken, started, heard',
  );
  eq(wGood.sent, iso(NOW - 20 * MIN), 'valid sent kept');
  eq(wGood.taken, iso(NOW - 15 * MIN), 'valid taken kept');
  eq(wGood.pass, true, 'valid pass kept');

  const wTakenOnly = res.file.workers.find((w) => w.id === 'w-taken-only');
  ok(!('taken' in wTakenOnly), 'taken without sent is dropped');
  ok(res.notes.some((n) => n.includes('read workers[w-taken-only]') && n.includes('taken')), 'taken without sent noted');

  const wBad = res.file.workers.find((w) => w.id === 'w-bad-times');
  ok(!('sent' in wBad) && !('taken' in wBad) && !('pass' in wBad), 'bad sent, dependent taken, and bad pass all dropped');
  ok(res.notes.includes('read workers[w-bad-times]: dropped pass (must be true or false)'), 'read validation notes bad pass');
}

// Byte-identical results for files written before (no sent/pass)
{
  const legacyFile = {
    v: 1,
    saved: iso(NOW - 10 * MIN),
    workers: [
      {
        id: 'w-legacy',
        harness: 'antigravity',
        model: 'gemini-4-neon-medium',
        where: 'here',
        task: 'T-001',
        started: iso(NOW - 30 * MIN),
        heard: iso(NOW - 10 * MIN),
      },
    ],
    plans: [
      { harness: 'claude-code', plan: 'Max', week_left: 55, read_at: iso(NOW - 10 * MIN) },
    ],
  };
  const legacyJson = JSON.stringify(legacyFile);
  const vRes = validateWorkersFile(legacyJson);
  ok(vRes.ok === true && vRes.notes.length === 0, 'legacy file validates cleanly');
  eq(JSON.stringify(vRes.file), legacyJson, 'validateWorkersFile is byte-identical on legacy file');

  const uRes = applyWorkersUpdate(vRes.file, {
    workers: [{ id: 'w-legacy', state: 'working', at: iso(NOW) }],
  }, NOW);
  const expectedAfter = JSON.stringify({
    v: 1,
    saved: iso(NOW),
    workers: [
      {
        id: 'w-legacy',
        harness: 'antigravity',
        model: 'gemini-4-neon-medium',
        where: 'here',
        task: 'T-001',
        started: iso(NOW - 30 * MIN),
        heard: iso(NOW),
      },
    ],
    plans: [
      { harness: 'claude-code', plan: 'Max', week_left: 55, read_at: iso(NOW - 10 * MIN) },
    ],
  });
  ok(uRes.write === true, 'legacy update writes');
  eq(JSON.stringify(uRes.file), expectedAfter, 'applyWorkersUpdate is byte-identical on legacy file');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  applyWorkersUpdate rules for sent, taken, pass');
// ═══════════════════════════════════════════════════════════════════════════

// No record yet + state 'sent'
{
  const r = applyWorkersUpdate(null, {
    workers: [{ id: 'w1', state: 'sent', harness: 'claude-code', task: 'T-010', pass: true, at: iso(NOW - 5 * MIN) }],
  }, NOW);
  ok(r.write === true, 'new sent record writes');
  eq(r.workers_written.started, 1, 'new sent counts as started');
  const w = r.file.workers[0];
  eq(w.where, 'cloud', 'sent without where defaults where to cloud');
  eq(w.sent, iso(NOW - 5 * MIN), 'sent = entry.at');
  eq(w.started, iso(NOW - 5 * MIN), 'started = entry.at');
  eq(w.heard, iso(NOW - 5 * MIN), 'heard = entry.at');
  eq(w.pass, true, 'pass kept');
  ok(!('taken' in w), 'no taken on new sent');
  deepEq(Object.keys(w), ['id', 'harness', 'where', 'task', 'pass', 'sent', 'started', 'heard'], 'new sent key order');
}

// Ended record + state 'sent' begins a new line
{
  const prev = {
    v: 1,
    saved: iso(NOW - 20 * MIN),
    workers: [{
      id: 'w1',
      where: 'here',
      started: iso(NOW - 40 * MIN),
      heard: iso(NOW - 20 * MIN),
      ended: { at: iso(NOW - 20 * MIN), how: 'finished' },
    }],
    plans: [],
  };
  const r = applyWorkersUpdate(prev, {
    workers: [{ id: 'w1', state: 'sent', pass: true, at: iso(NOW - 2 * MIN) }],
  }, NOW);
  ok(r.write === true, 'sent on ended record writes');
  eq(r.workers_written.started, 1, 'sent on ended record counts as started');
  const w = r.file.workers[0];
  ok(!w.ended, 'ended cleared on new sent line');
  eq(w.where, 'cloud', 'where defaults to cloud on new sent line');
  eq(w.sent, iso(NOW - 2 * MIN), 'sent set to entry.at');
  eq(w.started, iso(NOW - 2 * MIN), 'started set to entry.at');
  eq(w.heard, iso(NOW - 2 * MIN), 'heard set to entry.at');
}

// Open record already in cloud + state 'sent': merges fields & heard, does NOT reset sent/started/taken
{
  const prev = {
    v: 1,
    saved: iso(NOW - 10 * MIN),
    workers: [{
      id: 'w1',
      where: 'cloud',
      started: iso(NOW - 30 * MIN),
      heard: iso(NOW - 10 * MIN),
    }],
    plans: [],
  };
  const r = applyWorkersUpdate(prev, {
    workers: [{ id: 'w1', state: 'sent', pass: true, task: 'T-011', at: iso(NOW) }],
  }, NOW);
  ok(r.write === true, 'sent on open cloud record writes');
  eq(r.workers_written.updated, 1, 'counts as updated');
  const w = r.file.workers[0];
  eq(w.where, 'cloud', 'where stays cloud');
  eq(w.pass, true, 'optional pass merged');
  eq(w.task, 'T-011', 'optional task merged');
  eq(w.started, iso(NOW - 30 * MIN), 'started not reset when already in cloud');
  eq(w.heard, iso(NOW), 'heard advanced');
  ok(!('sent' in w), 'sent not set when already in cloud');
}

// Open record working here + state 'sent': moves out to cloud, resets sent/started, deletes taken
{
  const prev = {
    v: 1,
    saved: iso(NOW - 10 * MIN),
    workers: [{
      id: 'w1',
      where: 'here',
      sent: iso(NOW - 50 * MIN),
      taken: iso(NOW - 45 * MIN),
      started: iso(NOW - 50 * MIN),
      heard: iso(NOW - 10 * MIN),
    }],
    plans: [],
  };
  const r = applyWorkersUpdate(prev, {
    workers: [{ id: 'w1', state: 'sent', pass: true, at: iso(NOW - 2 * MIN) }],
  }, NOW);
  ok(r.write === true, 'sent on open local record writes');
  eq(r.workers_written.updated, 1, 'counts as updated');
  const w = r.file.workers[0];
  eq(w.where, 'cloud', 'where becomes cloud');
  eq(w.sent, iso(NOW - 2 * MIN), 'sent = entry.at');
  eq(w.started, iso(NOW - 2 * MIN), 'started = entry.at');
  eq(w.heard, iso(NOW - 2 * MIN), 'heard takes the later time');
  ok(!('taken' in w), 'taken deleted when sent out again');

  // If entry.at is slightly earlier than existing heard, heard keeps the later one
  const rEarlier = applyWorkersUpdate(prev, {
    workers: [{ id: 'w1', state: 'sent', pass: true, at: iso(NOW - 12 * MIN) }],
  }, NOW);
  eq(rEarlier.file.workers[0].heard, iso(NOW - 10 * MIN), 'heard keeps the later timestamp when entry.at is earlier');
}

// Open record with sent and no taken: working within 5 min is NOT swallowed by little-writing
{
  const r1 = applyWorkersUpdate(null, {
    workers: [{ id: 'w1', state: 'sent', pass: true, at: iso(NOW - 2 * MIN) }],
  }, NOW - 2 * MIN);
  const r2 = applyWorkersUpdate(r1.file, {
    workers: [{ id: 'w1', state: 'working', at: iso(NOW) }],
  }, NOW);
  ok(r2.write === true, 'working within 5 min sets taken (not swallowed by little-writing)');
  eq(r2.workers_written.updated, 1, 'counts as updated');
  eq(r2.file.workers[0].taken, iso(NOW), 'taken recorded on first working');
  deepEq(Object.keys(r2.file.workers[0]), ['id', 'where', 'pass', 'sent', 'taken', 'started', 'heard'], 'key order preserved after setting taken');

  // Second working within 5 min (now that taken is set) IS swallowed by little-writing
  const r3 = applyWorkersUpdate(r2.file, {
    workers: [{ id: 'w1', state: 'working', at: iso(NOW + 2 * MIN) }],
  }, NOW + 2 * MIN);
  ok(r3.write === false, 'subsequent working within 5 min after taken is swallowed by little-writing');

  // Same for state 'started' on open sent record without taken
  const r4 = applyWorkersUpdate(r1.file, {
    workers: [{ id: 'w1', state: 'started', at: iso(NOW - MIN) }],
  }, NOW - MIN);
  ok(r4.write === true && r4.file.workers[0].taken === iso(NOW - MIN), 'started sets taken on sent record');

  // Ending keeps sent and taken
  const rEnd = applyWorkersUpdate(r2.file, {
    workers: [{ id: 'w1', state: 'finished', at: iso(NOW + 10 * MIN) }],
  }, NOW + 10 * MIN);
  eq(rEnd.file.workers[0].sent, iso(NOW - 2 * MIN), 'ending keeps sent');
  eq(rEnd.file.workers[0].taken, iso(NOW), 'ending keeps taken');

  // Beginning anew with 'started' clears sent and taken
  const rNew = applyWorkersUpdate(rEnd.file, {
    workers: [{ id: 'w1', state: 'started', where: 'here', at: iso(NOW + 15 * MIN) }],
  }, NOW + 15 * MIN);
  ok(!('sent' in rNew.file.workers[0]) && !('taken' in rNew.file.workers[0]), 'new line with started has no sent or taken');

  // pass: false on ended record with non-end state leaves present note behaviour
  const rEndedNote = applyWorkersUpdate(rEnd.file, {
    workers: [{ id: 'w1', state: 'working', pass: false, at: iso(NOW + 12 * MIN) }],
  }, NOW + 12 * MIN);
  ok(rEndedNote.write === false, 'non-end state on ended record does not write');
  ok(rEndedNote.notes.some((n) => n.includes('already ended')), 'non-end state with pass: false on ended record keeps note');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  workerState & countWorkers rules for sent');
// ═══════════════════════════════════════════════════════════════════════════

{
  const wSent = {
    id: 'w1',
    where: 'cloud',
    pass: true,
    sent: iso(NOW - 15 * MIN),
    started: iso(NOW - 15 * MIN),
    heard: iso(NOW - 15 * MIN),
  };
  const stSent = workerState(wSent, NOW);
  eq(stSent.state, 'sent', 'record with sent and no taken returns state sent');
  eq(stSent.at, wSent.sent, 'state sent has at = sent');
  eq(stSent.out, true, 'state sent has out: true');
  eq(stSent.movement, 'once', 'state sent has movement: once');
  eq(stSent.grey, false, 'state sent has grey: false');
  eq(stSent.working, false, 'state sent has working: false');

  const counts = countWorkers([{ status: stSent, where: 'cloud' }]);
  eq(counts.active, 1, 'countWorkers counts sent as active');
  eq(counts.byWhere.cloud, 1, 'countWorkers counts sent in byWhere.cloud');

  // > 2h without news stays 'no-news'
  const stNoNews = workerState(wSent, NOW + 3 * HOUR);
  eq(stNoNews.state, 'no-news', 'sent without news past 2h stays no-news');

  // With taken (same timestamp as started/heard): returns 'started', not 'sent'
  const wTaken = { ...wSent, taken: iso(NOW - 15 * MIN) };
  eq(workerState(wTaken, NOW).state, 'started', 'record with sent and taken returns started when heard === started');

  // Ended stays ended
  const wEnded = { ...wSent, ended: { at: iso(NOW - 10 * MIN), how: 'failed' } };
  eq(workerState(wEnded, NOW).state, 'failed', 'ended sent record returns failed');

  // Task merged stays task-merged
  const stMerged = workerState(wSent, NOW, { taskState: 'merged', taskStateAt: iso(NOW - 5 * MIN) });
  eq(stMerged.state, 'task-merged', 'sent record with merged task returns task-merged');

  // Second reading: nobody reported that an agent took it. Another agent's save that names the task (the builder that
  // paused it here), or `sent` said once more, is no start: Home said "started 3 min ago" for a task nobody had taken.
  const stOther = workerState(wSent, NOW, { otherReportAt: iso(NOW - 2 * MIN) });
  eq(stOther.state, 'sent', 'sent, not taken, another agent saved about the task since: still sent');
  eq(stOther.at, wSent.sent, 'and since when it was sent');
  eq(stOther.working, false, 'and nobody is said to work on it');
  const stAgain = workerState({ ...wSent, heard: iso(NOW - 13 * MIN) }, NOW);
  eq(stAgain.state, 'sent', 'sent, not taken, said once more by its sender: still sent');
  eq(workerState({ ...wSent, heard: iso(NOW - 13 * MIN) }, NOW + 3 * HOUR).state, 'no-news', 'and past two hours without a word it is no-news, as before');
  eq(workerState({ ...wSent, taken: iso(NOW - 10 * MIN), heard: iso(NOW - 2 * MIN) }, NOW).state, 'works', 'once taken, a later word is work again');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  passPlaceOf rules');
// ═══════════════════════════════════════════════════════════════════════════

eq(passPlaceOf(null), null, 'non-record -> null');
eq(passPlaceOf({ id: 'w1', where: 'cloud', started: iso(NOW), heard: iso(NOW) }), null, 'missing pass -> null');
eq(passPlaceOf({ id: 'w1', where: 'cloud', pass: 'true', started: iso(NOW), heard: iso(NOW) }), null, 'non-boolean pass -> null');
eq(passPlaceOf({ id: 'w1', where: 'cloud', pass: true }), 'cloud', 'open in cloud -> cloud');
eq(passPlaceOf({ id: 'w1', where: 'here', pass: true }), 'here', 'open here -> here');
eq(passPlaceOf({ id: 'w1', where: 'Mac mini', pass: false }), 'here', 'open on named computer -> here');
// The everyday case: the task ran HERE as a helper, and could not be sent (no connection).
const ranHere = { id: 'w1', where: 'here', pass: true, started: iso(NOW - 40 * MIN), heard: iso(NOW - 5 * MIN), ended: { at: iso(NOW - 5 * MIN), how: 'failed' } };
eq(passPlaceOf(ranHere), 'not-sent', 'worked here, then could not be sent -> not-sent');
eq(passPlaceOf({ ...ranHere, pass: false }), null, 'the same after it was brought back -> null');
{
  // Told only once an agent in the cloud had it: the time it was taken is that moment, never the start of its work here.
  const f0 = applyWorkersUpdate(null, { workers: [{ id: 'w1', state: 'started', where: 'here', task: 'T-003' }] }, NOW - 60 * MIN).file;
  const f1 = applyWorkersUpdate(f0, { workers: [{ id: 'w1', state: 'started', where: 'cloud', pass: true }] }, NOW).file;
  eq(f1.workers[0].taken, iso(NOW), 'moved from here to the cloud without "sent": taken is now');
  const f2 = applyWorkersUpdate(f0, { workers: [{ id: 'w1', state: 'started', where: 'cloud' }] }, NOW).file;
  eq(f2.workers[0].taken, undefined, 'without pass nothing of this is written');
}
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true, sent: iso(NOW - 10 * MIN),
  started: iso(NOW - 10 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'failed' },
}), 'not-sent', 'ended failed without taken and with sent -> not-sent');
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true,
  started: iso(NOW - 10 * MIN), heard: iso(NOW - 10 * MIN),
  ended: { at: iso(NOW - 10 * MIN), how: 'failed' },
}), 'not-sent', 'ended failed without taken and started === ended.at -> not-sent');
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true, sent: iso(NOW - 10 * MIN), taken: iso(NOW - 8 * MIN),
  started: iso(NOW - 10 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'failed' },
}), null, 'ended failed after taken -> null');
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true,
  started: iso(NOW - 20 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'failed' },
}), null, 'ended failed without sent and started !== ended.at -> null');
eq(passPlaceOf({
  id: 'w1', where: 'here', pass: false,
  started: iso(NOW - 20 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'stopped' },
}), 'here', 'ended stopped outside cloud -> here');
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true,
  started: iso(NOW - 20 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'stopped' },
}), null, 'ended stopped in cloud -> null');
eq(passPlaceOf({
  id: 'w1', where: 'cloud', pass: true,
  started: iso(NOW - 20 * MIN), heard: iso(NOW - 5 * MIN),
  ended: { at: iso(NOW - 5 * MIN), how: 'finished' },
}), null, 'ended finished -> null');

// ═══════════════════════════════════════════════════════════════════════════
section('§5  passItemsOf rules');
// ═══════════════════════════════════════════════════════════════════════════

{
  // Worker without pass never gives an item
  const noPass = passItemsOf([
    { worker: { id: 'w0', where: 'cloud', task: 'T-001', started: iso(NOW - 5 * MIN), heard: iso(NOW - 5 * MIN) }, harnessLabel: 'Claude Code' },
  ], NOW);
  eq(noPass.length, 0, 'worker without pass never gives an item');

  const items = passItemsOf([
    // T-002: older open cloud record vs newer finished-in-cloud record -> NO item!
    {
      worker: { id: 'w-t2-old', task: 'T-002', where: 'cloud', pass: true, sent: iso(NOW - 30 * MIN), started: iso(NOW - 30 * MIN), heard: iso(NOW - 30 * MIN) },
      harnessLabel: 'Claude Code',
      taskState: 'in-progress',
    },
    {
      worker: { id: 'w-t2-end', task: 'T-002', where: 'cloud', pass: true, sent: iso(NOW - 25 * MIN), started: iso(NOW - 25 * MIN), heard: iso(NOW - 10 * MIN), ended: { at: iso(NOW - 10 * MIN), how: 'finished' } },
      harnessLabel: 'Claude Code',
      taskState: 'in-progress',
    },
    // T-003: older open cloud record vs newer stopped-in-cloud record -> NO item!
    {
      worker: { id: 'w-t3-old', task: 'T-003', where: 'cloud', pass: true, started: iso(NOW - 30 * MIN), heard: iso(NOW - 30 * MIN) },
      harnessLabel: 'Codex',
      taskState: 'in-progress',
    },
    {
      worker: { id: 'w-t3-stop', task: 'T-003', where: 'cloud', pass: true, started: iso(NOW - 25 * MIN), heard: iso(NOW - 5 * MIN), ended: { at: iso(NOW - 5 * MIN), how: 'stopped' } },
      harnessLabel: 'Codex',
      taskState: 'in-progress',
    },
    // T-004: merged taskState -> excluded
    {
      worker: { id: 'w-t4', task: 'T-004', where: 'cloud', pass: true, sent: iso(NOW - 10 * MIN), started: iso(NOW - 10 * MIN), heard: iso(NOW - 10 * MIN) },
      harnessLabel: 'Claude Code',
      taskState: 'merged',
    },
    // T-005: done taskState -> excluded
    {
      worker: { id: 'w-t5', task: 'T-005', where: 'cloud', pass: true, started: iso(NOW - 10 * MIN), heard: iso(NOW - 10 * MIN) },
      harnessLabel: 'Claude Code',
      taskState: 'done',
    },
    // T-006: canceled taskState -> excluded
    {
      worker: { id: 'w-t6', task: 'T-006', where: 'cloud', pass: true, started: iso(NOW - 10 * MIN), heard: iso(NOW - 10 * MIN) },
      harnessLabel: 'Claude Code',
      taskState: 'canceled',
    },
    // T-007: expired open (> 7d) -> pruned
    {
      worker: { id: 'w-t7', task: 'T-007', where: 'cloud', pass: true, started: iso(NOW - 8 * DAY), heard: iso(NOW - 8 * DAY) },
      harnessLabel: 'Claude Code',
      taskState: 'in-progress',
    },
    // T-008: sent, not taken yet -> takenAt is null
    {
      worker: { id: 'w-t8', task: 'T-008', harness: 'claude-code', where: 'cloud', pass: true, sent: iso(NOW - 20 * MIN), started: iso(NOW - 20 * MIN), heard: iso(NOW - 20 * MIN) },
      harnessLabel: 'Claude Code',
      taskState: 'in-progress',
    },
    // T-001: direct cloud start (no sent) -> takenAt falls back to started; sorts before T-008
    {
      worker: { id: 'w-t1', task: 'T-001', harness: 'codex', where: 'cloud', pass: true, started: iso(NOW - 3 * DAY), heard: iso(NOW - 3 * DAY) },
      harnessLabel: 'Codex',
      taskState: 'in-progress',
    },
    // No task id: keyed by worker id, brought back (pass: false, place: 'here')
    {
      worker: { id: 'w-free-b', harness: 'antigravity', where: 'here', pass: false, started: iso(NOW - 15 * MIN), heard: iso(NOW - 5 * MIN) },
      harnessLabel: 'Antigravity',
    },
    {
      worker: { id: 'w-free-a', harness: 'claude-code', where: 'cloud', pass: true, sent: iso(NOW - 25 * MIN), taken: iso(NOW - 20 * MIN), started: iso(NOW - 25 * MIN), heard: iso(NOW - 10 * MIN) },
      harnessLabel: 'Claude Code',
    },
  ], NOW);

  deepEq(items.map((x) => `${x.task || ''}:${x.id}`), ['T-001:w-t1', 'T-008:w-t8', ':w-free-a', ':w-free-b'], 'passItemsOf filters, suppresses finished/stopped-in-cloud, and sorts by task then id');
  eq(items[0].takenAt, iso(NOW - 3 * DAY), 'cloud open without sent uses started as takenAt (and 3d open survives file pruning)');
  eq(items[0].sentAt, null, 'sentAt is null when not sent');
  eq(items[1].sentAt, iso(NOW - 20 * MIN), 'sentAt set when sent');
  eq(items[1].takenAt, null, 'takenAt is null when sent and not yet taken');
  eq(items[2].takenAt, iso(NOW - 20 * MIN), 'takenAt uses w.taken when present');
  eq(items[2].open, true, 'open is true when pass === true');
  eq(items[3].open, false, 'open is false when pass === false');
  eq(items[3].place, 'here', 'local pass worker has place here');
  eq(items[3].takenAt, null, 'local pass worker without sent/taken has takenAt null');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  passRows rules');
// ═══════════════════════════════════════════════════════════════════════════

{
  const rows = passRows([
    {
      domain: 'projects',
      project: 'one-task',
      repository: 'acme/one-task',
      hasPlan: true,
      items: [
        { id: 'w1', task: 'T-004', harness: 'claude-code', label: 'Claude Code', place: 'cloud', sentAt: iso(NOW - 30 * MIN), takenAt: iso(NOW - 25 * MIN), open: true },
        { id: 'w2', task: 'T-005', harness: 'claude-code', label: 'Claude Code', place: 'here', sentAt: null, takenAt: null, open: false },
      ],
    },
    {
      domain: 'projects',
      project: 'two-tasks',
      repository: null,
      hasPlan: false,
      items: [
        { id: 'w3', task: 'T-009', harness: 'codex', label: 'Codex', place: 'cloud', sentAt: iso(NOW - 10 * MIN), takenAt: null, open: true },
        { id: 'w4', task: null, harness: 'codex', label: 'Codex', place: 'cloud', sentAt: null, takenAt: iso(NOW - 45 * MIN), open: true },
      ],
    },
    {
      domain: 'projects',
      project: 'none-open-cloud',
      repository: 'acme/none',
      hasPlan: true,
      items: [
        { id: 'w5', task: 'T-001', harness: 'claude-code', label: 'Claude Code', place: 'not-sent', sentAt: iso(NOW - 10 * MIN), takenAt: null, open: true },
        { id: 'w6', task: 'T-002', harness: 'claude-code', label: 'Claude Code', place: 'cloud', sentAt: iso(NOW - 10 * MIN), takenAt: null, open: false },
      ],
    },
  ]);

  eq(rows.length, 2, 'passRows emits one row per project with open cloud items');
  deepEq(rows[0], {
    kind: 'pass',
    key: 'pass:projects/one-task',
    level: 'amber',
    title: 'one-task',
    detail: '1 task is in the cloud',
    domain: 'projects',
    project: 'one-task',
    ids: ['T-004'],
    count: 1,
    since: iso(NOW - 30 * MIN),
    repository: 'acme/one-task',
    hasPlan: true,
    fix: { kind: 'pass-back', label: 'Bring it back', target: { domain: 'projects', project: 'one-task' } },
  }, 'single-task passRow matches exact shape');

  eq(rows[1].detail, '2 tasks are in the cloud', 'plural detail for 2 tasks');
  deepEq(rows[1].ids, ['T-009'], 'ids omits null task ids');
  eq(rows[1].count, 2, 'count includes task-less open cloud item');
  eq(rows[1].since, iso(NOW - 45 * MIN), 'since picks earliest of sentAt/takenAt across open cloud items');
  eq(rows[1].repository, null, 'missing repository becomes null');
  eq(rows[1].hasPlan, false, 'hasPlan false preserved');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  passReport over a real temporary knowledge folder + hygiene');
// ═══════════════════════════════════════════════════════════════════════════

{
  const src = fs.readFileSync(path.join(ROOT, 'src/brain/pass-reports.js'), 'utf8');
  ok(!/\bconsole\.(?:log|warn|error|info|debug)\b/.test(src), 'pass-reports.js has no console output');
}

{
  makeDomain('projects');
  const cp = await createProject('projects', 'alpha');
  ok(cp.ok === true, 'created project alpha');

  const ownMachine = machineId();
  const s1 = await saveWorkingState('projects', {
    project: 'alpha',
    scope: 'claude-code',
    harness: 'claude-code',
    headline: 'Claude handoff',
  });
  const s2 = await saveWorkingState('projects', {
    project: 'alpha',
    scope: 'codex',
    harness: 'codex',
    headline: 'Codex handoff',
  });
  ok(s1.ok && s2.ok, 'saved two scope handoffs in alpha');

  const w1 = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    workers: [
      { id: 'w-a', state: 'sent', harness: 'claude-code', task: 'T-001', pass: true, at: iso(NOW - 20 * MIN) },
      { id: 'w-plain', state: 'started', harness: 'claude-code', where: 'cloud', task: 'T-099', at: iso(NOW - 5 * MIN) },
    ],
  }, { nowMs: NOW - 20 * MIN });
  const w2 = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'codex',
    workers: [
      { id: 'w-b', state: 'sent', harness: 'antigravity', task: 'T-002', pass: true, at: iso(NOW - 5 * MIN) },
      { id: 'w-done', state: 'sent', harness: 'codex', task: 'T-003', pass: true, at: iso(NOW - 2 * MIN) },
    ],
  }, { nowMs: NOW - 2 * MIN });
  ok(w1.ok && w2.ok, 'wrote workers.json for both scopes');

  const rep = await passReport('projects', 'alpha', {
    agents: [
      { agent: `claude-code/${ownMachine}`, harness: 'claude-code' },
      { agent: `codex/${ownMachine}`, harness: 'codex' },
      { agent: 'bad-no-slash', harness: 'cursor' },
      { agent: 'too/many/slashes', harness: 'cursor' },
      { agent: '/leading', harness: 'cursor' },
      { agent: 'trailing/', harness: 'cursor' },
    ],
    tasks: [
      { id: 'T-001', state: 'in-progress' },
      { id: 'T-002', state: 'in-progress' },
      { id: 'T-003', state: 'merged' },
    ],
    repository: 'acme/alpha',
    now: NOW,
  });

  eq(rep.repository, 'acme/alpha', 'passReport returns repository');
  eq(rep.by, 'Codex', 'by is the harness label of the agent whose file holds the newest kept item');
  eq(rep.items.length, 2, 'passReport keeps T-001 and T-002, drops non-pass T-099 and merged T-003');
  eq(rep.items[0].task, 'T-001', 'first item is T-001');
  eq(rep.items[0].label, 'Claude Code (terminal)', 'T-001 harnessLabel resolved via harnessRowLabel');
  eq(rep.items[1].task, 'T-002', 'second item is T-002');
  eq(rep.items[1].label, 'Antigravity', 'T-002 harnessLabel resolved via harnessRowLabel');

  // Empty/non-existent domain never throws
  const emptyRep = await passReport('no-such-domain', 'no-such-project', {
    agents: [{ agent: `claude-code/${ownMachine}`, harness: 'claude-code' }],
    tasks: [],
    now: NOW,
  });
  deepEq(emptyRep, { repository: null, by: null, items: [] }, 'passReport never throws and returns empty shape');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  GET …/tasks opens each save\'s workers.json once per request');
// ═══════════════════════════════════════════════════════════════════════════
{
  // The route reads with the real clock (no `now` seam), and an open pass item is kept 7 days
  // (OPEN_LEAD_TTL_MS): §7's items are dated from the fixed NOW, so they are written again here,
  // counted from today, else this section went red by itself 7 days after NOW (clock sweep +30).
  const REAL = Date.now();
  const r1 = await writeWorkersFile('projects', {
    project: 'alpha', scope: 'claude-code',
    workers: [{ id: 'w-a', state: 'sent', harness: 'claude-code', task: 'T-001', pass: true, at: iso(REAL - 20 * MIN) }],
  }, { nowMs: REAL - 20 * MIN });
  const r2 = await writeWorkersFile('projects', {
    project: 'alpha', scope: 'codex',
    workers: [{ id: 'w-b', state: 'sent', harness: 'antigravity', task: 'T-002', pass: true, at: iso(REAL - 5 * MIN) }],
  }, { nowMs: REAL - 5 * MIN });
  ok(r1.ok && r2.ok, 'the two workers.json written again, dated from the real clock the route reads with');
  // The pass report and the check's signal both want the same files: counted at the file system.
  const fsp = createRequire(import.meta.url)('node:fs/promises');
  const { syncBuiltinESMExports } = await import('node:module');
  const realOpen = fsp.open;
  const opened = [];
  fsp.open = (file, ...rest) => { if (path.basename(String(file)) === 'workers.json') opened.push(String(file)); return realOpen(file, ...rest); };
  syncBuiltinESMExports();
  const express = (await import('express')).default;
  const router = (await import(pathToFileURL(path.join(ROOT, 'src/routes/memory.js')).href)).default;
  const app = express();
  app.use('/api/memory', router);
  const server = await new Promise((r) => { const l = app.listen(0, '127.0.0.1', () => r(l)); });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/memory/projects/alpha/tasks`;
    const first = await (await fetch(url)).json();
    ok(first.ok === true && first.passReport.items.length > 0, 'the answer carries the pass report read from those files');
    eq(opened.length, 2, 'two saves hold a workers.json: two openings for one request');
    eq(new Set(opened).size, 2, 'and they are the two files');
    opened.length = 0;
    await (await fetch(url)).json();
    eq(opened.length, 2, 'the next request reads again: nothing is kept between requests');
  } finally {
    server.closeAllConnections();
    server.close();
    fsp.open = realOpen;
    syncBuiltinESMExports();
  }
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ FAILURES');
  process.exit(1);
}
console.log('✅ test-pass-reports.js passed');

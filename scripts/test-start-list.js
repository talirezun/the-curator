/**
 * test-start-list.js — OFFLINE suite guarding src/brain/start-list.js (v4.26.0, P2).
 *
 *   §1  good list, new object returned, canonical JSON and literal hash
 *   §2  every reader refusal code (reason, line, exact sentence), existing-brain
 *       rules and isSafeSegment parity, newer-format on disk, and store refusals
 *   §3  every state of stateOf / loadList / loadLists, clock handed in, writeApp
 *   §4  file names, symlinks, 40-file cap, and two real child processes racing
 *   §5  24-hour expiry and 30-day prune bounds (runs/ and seen.json untouched)
 *   §5b written straight into .start/ past the tool: unseen characters, look-alike keys, clocks,
 *       bytes that are no UTF-8, deep nesting, an end taken back, links, a second list behind the cap
 *   §6  no stdout, 0600/0700 modes, nothing under domains/, START_HARNESSES
 *       matches AUTOMATIC_HARNESSES, and no file under mcp/ or src/cli/ names writeApp
 */

import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-start-list-')));
const userDataDir = path.join(tmpBase, 'user-data');
const domainsDir = path.join(tmpBase, 'domains');
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(domainsDir, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = userDataDir;
process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;
process.env.CURATOR_NO_OPEN = '1';

const mod = await import(pathToFileURL(path.join(ROOT, 'src/brain/start-list.js')).href);
const paths = await import(pathToFileURL(path.join(ROOT, 'src/brain/paths.js')).href);
const { AUTOMATIC_HARNESSES } = await import(pathToFileURL(path.join(ROOT, 'src/brain/setup-install/plan.js')).href);
const { acquireLock } = await import(pathToFileURL(path.join(ROOT, 'src/brain/setup-install/lock.js')).href);
const { isSafeSegment } = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);

const {
  START_FORMAT, START_HARNESSES, START_LIMITS,
  canonical, listHash, readList,
  saveList, withdrawList, loadLists, loadList, stateOf, writeApp, pruneLists,
} = mod;

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(actual, expected, label) {
  ok(actual === expected, `${label}${actual === expected ? '' : `\n        expected: ${JSON.stringify(expected)}\n        actual:   ${JSON.stringify(actual)}`}`);
}
function section(title) { console.log(`\n${title}`); }

function resetStore() {
  fs.rmSync(paths.getStartDir(), { recursive: true, force: true });
}

function makeList(overrides = {}) {
  return {
    brain: 'yoga-studio',
    newBrain: true,
    project: 'yoga-booking',
    folder: 'yoga-booking',
    repository: true,
    goal: 'A page where people book a yoga class.',
    plans: 'claude-code',
    builds: ['codex'],
    checks: ['antigravity'],
    limits: { atOnce: 2, plannerMayStart: ['antigravity'] },
    tasks: [{ title: 'Show the classes', by: 'codex' }],
    leftForYou: [{ kind: 'sign-in', harness: 'codex' }],
    note: 'E-mail password',
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1  Good list, canonical form, and hash literal');
// ═══════════════════════════════════════════════════════════════════════════

eq(START_FORMAT, 1, 'START_FORMAT is 1');
ok(START_LIMITS && START_LIMITS.maxBytes === 16384 && START_LIMITS.maxLiveLists === 5, 'START_LIMITS exposes core limits');

const scrambled = {
  note: 'E-mail password',
  tasks: [{ by: 'codex', title: 'Show the classes' }],
  leftForYou: [{ harness: 'codex', kind: 'sign-in' }],
  limits: { plannerMayStart: ['antigravity'], atOnce: 2 },
  checks: ['antigravity'],
  builds: ['codex'],
  plans: 'claude-code',
  goal: 'A page where people book a yoga class.',
  repository: true,
  folder: 'yoga-booking',
  project: 'yoga-booking',
  newBrain: true,
  brain: 'yoga-studio',
};

const rGood = readList(scrambled);
ok(rGood.ok === true, 'readList accepts the contract example');
ok(rGood.list !== scrambled && rGood.list.builds !== scrambled.builds, 'readList returns a new object and new arrays');
scrambled.builds.push('opencode');
eq(rGood.list.builds.length, 1, 'mutating input does not mutate returned list');

const EXPECTED_CANONICAL =
  '{"brain":"yoga-studio","builds":["codex"],"checks":["antigravity"],"folder":"yoga-booking",' +
  '"goal":"A page where people book a yoga class.","leftForYou":[{"harness":"codex","kind":"sign-in"}],' +
  '"limits":{"atOnce":2,"plannerMayStart":["antigravity"]},"newBrain":true,"note":"E-mail password",' +
  '"plans":"claude-code","project":"yoga-booking","repository":true,' +
  '"tasks":[{"by":"codex","title":"Show the classes"}]}';

eq(canonical(rGood.list), EXPECTED_CANONICAL, 'canonical(list) matches hand-written sorted JSON');
eq(listHash(rGood.list), 'c7096417bad6706cad12ee7c87e7fcc19ae21a08f1290f547ae3ab41fce07339', 'listHash(list) matches expected sha256 literal');

const minimal = makeList({
  builds: ['claude-code'],
  checks: [],
  limits: { atOnce: 1, plannerMayStart: [] },
  tasks: [{ title: 'Set up the timetable', by: 'claude-code' }],
  leftForYou: [{ kind: 'sign-in-github' }],
});
delete minimal.note;
const rMin = readList(minimal);
ok(rMin.ok === true && !Object.hasOwn(rMin.list, 'note'), 'planner may build, note is optional, sign-in-github allowed with repository:true');

// ═══════════════════════════════════════════════════════════════════════════
section('§2  Every reader refusal code, newer-format on disk, and store refusals');
// ═══════════════════════════════════════════════════════════════════════════

function checkBad(value, reason, line, error, label) {
  const r = readList(value);
  ok(r.ok === false, `${label}: refused`);
  eq(r.reason, reason, `${label}: reason`);
  eq(r.line, line, `${label}: line`);
  eq(r.error, error, `${label}: sentence`);
}

checkBad(makeList({ goal: 'a'.repeat(17000) }), 'too-large', '', 'This list is larger than 16 KB.', 'too-large');
checkBad(null, 'unreadable', '', 'This list cannot be read.', 'unreadable (null)');
checkBad([1, 2], 'unreadable', '', 'This list cannot be read.', 'unreadable (array)');

const noGoal = makeList();
delete noGoal.goal;
checkBad(noGoal, 'missing', 'goal', 'goal is missing.', 'missing (omitted field)');
checkBad(makeList({ builds: [] }), 'missing', 'builds', 'builds is missing.', 'missing (empty builds)');

checkBad(makeList({ extraField: 1 }), 'unknown-field', 'extraField', 'extraField is not a field of a list.', 'unknown-field');
const withProto = JSON.parse(`{"__proto__":1,${JSON.stringify(makeList()).slice(1)}`);
checkBad(withProto, 'unknown-field', '__proto__', '__proto__ is not a field of a list.', 'unknown-field (__proto__)');
checkBad(makeList({ 'bad key!': 1 }), 'unknown-field', '?', '? is not a field of a list.', 'unknown-field (hostile key sanitised to ?)');
checkBad(makeList({ leftForYou: [{ kind: 'sign-in-github', harness: 'codex' }] }), 'unknown-field', 'leftForYou[0].harness', 'leftForYou[0].harness is not a field of a list.', 'unknown-field (harness on sign-in-github)');

checkBad(makeList({ repository: 'yes' }), 'wrong-type', 'repository', 'repository has the wrong form.', 'wrong-type (repository)');
checkBad(makeList({ limits: { atOnce: 5, plannerMayStart: [] } }), 'wrong-type', 'limits.atOnce', 'limits.atOnce has the wrong form.', 'wrong-type (atOnce > 4)');
checkBad(makeList({ limits: { atOnce: 1, plannerMayStart: ['claude-code'] } }), 'wrong-type', 'limits.plannerMayStart[0]', 'limits.plannerMayStart[0] has the wrong form.', 'wrong-type (planner in plannerMayStart)');
checkBad(makeList({ leftForYou: [{ kind: 'sign-in', harness: 'opencode' }] }), 'wrong-type', 'leftForYou[0].harness', 'leftForYou[0].harness has the wrong form.', 'wrong-type (harness without role)');

checkBad(makeList({ brain: 'Yoga_Studio' }), 'bad-name', 'brain', 'brain may only have small letters a to z, digits and single hyphens, at most 40.', 'bad-name');
checkBad(makeList({ project: 'con' }), 'reserved-name', 'project', 'project is a name The Curator keeps for itself.', 'reserved-name (Windows device)');
checkBad(makeList({ folder: 'shared-yoga' }), 'reserved-name', 'folder', 'folder is a name The Curator keeps for itself.', 'reserved-name (shared- prefix)');
checkBad(makeList({ brain: 'wiki' }), 'reserved-name', 'brain', 'brain is a name The Curator keeps for itself.', 'reserved-name (wiki)');
checkBad(makeList({ brain: 'yoga-studio', project: 'yoga-studio' }), 'same-name', 'project', 'The brain and the project need two different names.', 'same-name');

const rExistingBrain = readList(makeList({ newBrain: false, brain: 'My_Brain.2' }));
ok(rExistingBrain.ok === true && rExistingBrain.list.newBrain === false && rExistingBrain.list.brain === 'My_Brain.2', 'newBrain:false accepts existing brain My_Brain.2');
checkBad(makeList({ newBrain: true, brain: 'My_Brain.2' }), 'bad-name', 'brain', 'brain may only have small letters a to z, digits and single hyphens, at most 40.', 'newBrain:true refuses My_Brain.2');

const noNewBrain = makeList();
delete noNewBrain.newBrain;
checkBad(noNewBrain, 'missing', 'newBrain', 'newBrain is missing.', 'missing (newBrain)');
checkBad(makeList({ newBrain: 'false' }), 'wrong-type', 'newBrain', 'newBrain has the wrong form.', 'wrong-type (newBrain string)');
checkBad(makeList({ newBrain: 1 }), 'wrong-type', 'newBrain', 'newBrain has the wrong form.', 'wrong-type (newBrain number)');
checkBad(makeList({ newBrain: null }), 'wrong-type', 'newBrain', 'newBrain has the wrong form.', 'wrong-type (newBrain null)');
checkBad(makeList({ newBrain: 'false', brain: 123 }), 'wrong-type', 'newBrain', 'newBrain has the wrong form.', 'newBrain is checked before brain');
checkBad(makeList({ newBrain: false, brain: 123 }), 'wrong-type', 'brain', 'brain has the wrong form.', 'wrong-type (brain non-string with newBrain:false)');

checkBad(makeList({ newBrain: false, brain: 'Shared-x' }), 'brain-shared', 'brain', 'Shared-x is a copy of a brain shared with you. Your own project cannot go in there.', 'brain-shared (Shared-x)');
checkBad(makeList({ newBrain: false, brain: 'shared-x' }), 'brain-shared', 'brain', 'shared-x is a copy of a brain shared with you. Your own project cannot go in there.', 'brain-shared (shared-x)');
checkBad(makeList({ newBrain: false, brain: 'shared-a/b' }), 'brain-shared', 'brain', '? is a copy of a brain shared with you. Your own project cannot go in there.', 'brain-shared (unsafe name sanitised to ?)');

for (const [label, badBrain] of [
  ['empty', ''],
  ['leading dot', '.x'],
  ['slash', 'a/b'],
  ['dot-dot', 'a..b'],
  ['accented letter', 'café'],
  ['65 characters', 'a'.repeat(65)],
]) {
  checkBad(makeList({ newBrain: false, brain: badBrain }), 'bad-brain', 'brain', 'brain is not the name of a brain as list_domains gives it.', `bad-brain (${label})`);
}

for (const cand of [
  'My_Brain.2', 'a', '0', 'a'.repeat(64), 'con', 'wiki', 'A.b_c-1',
  '', '.', '..', '.x', '-x', '_x', 'a..b', 'a/b', 'a\\b', 'a b', 'café', 'a'.repeat(65),
]) {
  const expectedOk = isSafeSegment(cand);
  const res = readList(makeList({ newBrain: false, brain: cand, project: 'other-proj' }));
  eq(res.ok, expectedOk, `isSafeSegment parity for ${JSON.stringify(cand)}`);
  if (!expectedOk) eq(res.reason, 'bad-brain', `isSafeSegment parity reason for ${JSON.stringify(cand)}`);
}

checkBad(makeList({ newBrain: false, brain: 'Yoga', project: 'yoga' }), 'same-name', 'project', 'The brain and the project need two different names.', 'same-name (case-insensitive with newBrain:false)');

const hNewTrue = listHash(readList(makeList({ newBrain: true })).list);
const hNewFalse = listHash(readList(makeList({ newBrain: false })).list);
ok(hNewTrue !== hNewFalse, 'same list with newBrain:true and newBrain:false has two different hashes');

checkBad(makeList({ goal: 'Line one\nLine two' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (newline)');
checkBad(makeList({ goal: ' Leading space' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (leading space)');
checkBad(makeList({ goal: 'Two  spaces' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (double space)');
checkBad(makeList({ goal: 'Non-breaking\u00a0space' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (NBSP)');
checkBad(makeList({ goal: 'Cafe\u0301 booking' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (NFD)');
checkBad(makeList({ goal: 'Hidden\u200bmark' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (ZWSP)');
checkBad(makeList({ goal: 'Too many a\u0301\u0301\u0301\u0301\u0301 marks' }), 'bad-character', 'goal', 'goal has a character that cannot be seen or is not plain text on one line.', 'bad-character (>4 combining marks)');

checkBad(makeList({ tasks: [{ title: '🧘'.repeat(81), by: 'codex' }] }), 'too-long', 'tasks[0].title', 'tasks[0].title is longer than 80 characters.', 'too-long (81 code points)');
ok(readList(makeList({ tasks: [{ title: '🧘'.repeat(80), by: 'codex' }] })).ok === true, '80 emoji code points is allowed');

const thirteenTasks = Array.from({ length: 13 }, (_, i) => ({ title: `Task ${i}`, by: 'codex' }));
checkBad(makeList({ tasks: thirteenTasks }), 'too-many', 'tasks', 'tasks has more than 12 entries.', 'too-many (tasks)');
checkBad(makeList({ builds: ['codex', 'codex'] }), 'twice', 'builds[1]', 'builds[1] stands there twice.', 'twice (builds)');
checkBad(makeList({ plans: 'cursor' }), 'unknown-agent', 'plans', 'plans is not an agent harness The Curator can connect.', 'unknown-agent');
checkBad(makeList({ checks: ['codex'] }), 'role-clash', 'checks[0]', 'checks[0] cannot build and check in one project.', 'role-clash (builder)');
checkBad(makeList({ checks: ['claude-code'] }), 'role-clash', 'checks[0]', 'checks[0] cannot build and check in one project.', 'role-clash (planner)');
checkBad(makeList({ tasks: [{ title: 'Review', by: 'antigravity' }] }), 'task-agent', 'tasks[0].by', 'tasks[0].by names an agent that does not build here.', 'task-agent');
checkBad(makeList({ leftForYou: [{ kind: 'pay-bill' }] }), 'unknown-kind', 'leftForYou[0].kind', 'leftForYou[0].kind is not one of the things that can be left for you.', 'unknown-kind');
checkBad(makeList({ repository: false, leftForYou: [{ kind: 'sign-in-github' }] }), 'unknown-kind', 'leftForYou[0].kind', 'leftForYou[0].kind is not one of the things that can be left for you.', 'unknown-kind (sign-in-github without repo)');

// newer-format through a stored file
resetStore();
const T0 = Date.parse('2026-12-28T12:00:00.000Z');
const listsDirPath = path.join(paths.getStartDir(), 'lists');
fs.mkdirSync(listsDirPath, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(listsDirPath, 'aaaa1111bbbb.json'), JSON.stringify({
  format: 2, id: 'aaaa1111bbbb', revision: 1, savedAt: new Date(T0).toISOString(), sentAs: 'claude-code', ready: true, list: makeList(),
}));
const newerEntry = await loadList('aaaa1111bbbb', { now: T0 });
ok(newerEntry !== null, 'newer-format file loads as an entry');
eq(newerEntry.state, 'ended', 'newer-format state is ended');
eq(newerEntry.reason, 'newer-format', 'newer-format reason');
eq(newerEntry.error, 'This list was sent by a newer version of The Curator.', 'newer-format exact sentence');

// Store refusals
resetStore();
const badReady = await saveList({ sentAs: 'claude-code', ready: 'yes', list: makeList() }, { now: T0 });
eq(badReady.reason, 'wrong-type', 'saveList rejects non-boolean ready');
eq(badReady.line, 'ready', 'saveList ready line');
eq(badReady.error, 'ready has the wrong form.', 'saveList ready exact sentence');

const badSentAs = await saveList({ sentAs: '', ready: true, list: makeList() }, { now: T0 });
eq(badSentAs.reason, 'wrong-type', 'saveList rejects empty sentAs');
eq(badSentAs.line, 'sentAs', 'saveList sentAs line');

const s1 = await saveList({ sentAs: 'claude-code', ready: false, list: makeList() }, { now: T0 });
ok(s1.ok === true && s1.revision === 1 && s1.state === 'draft', 'first saveList creates rev 1 draft');

const sSame = await saveList({ listId: s1.listId, sentAs: 'claude-code', ready: false, list: makeList() }, { now: T0 + 1000 });
ok(sSame.ok === true && sSame.revision === 1, 'saving unchanged list+ready keeps revision 1');
const loadedSame = await loadList(s1.listId, { now: T0 + 1000 });
eq(loadedSame.savedAt, new Date(T0 + 1000).toISOString(), 'unchanged save still updates savedAt');

const sReady = await saveList({ listId: s1.listId, sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 + 2000 });
ok(sReady.ok === true && sReady.revision === 2 && sReady.state === 'ready', 'changing ready bumps revision to 2');

const sNewBrain = await saveList({ listId: s1.listId, sentAs: 'claude-code', ready: true, list: makeList({ newBrain: false }) }, { now: T0 + 2500 });
ok(sNewBrain.ok === true && sNewBrain.revision === 3 && sNewBrain.hash !== sReady.hash, 'changing only newBrain raises revision and changes hash');

const sDup = await saveList({ sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 + 3000 });
eq(sDup.ok, false, 'duplicate project without listId refused');
eq(sDup.reason, 'list-exists', 'list-exists reason');
eq(sDup.list_id, s1.listId, 'list-exists carries existing list_id');
eq(sDup.error, 'You already have a list for this project. Send its list_id.', 'list-exists exact sentence');

const sUnk = await saveList({ listId: 'deadbeef1234', sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 + 3000 });
eq(sUnk.reason, 'list-unknown', 'list-unknown reason');
eq(sUnk.error, 'There is no list with this list_id.', 'list-unknown exact sentence');

const sOther = await saveList({ listId: s1.listId, sentAs: 'codex', ready: true, list: makeList() }, { now: T0 + 3000 });
eq(sOther.reason, 'not-your-list', 'not-your-list reason');
eq(sOther.error, 'Another agent sent this list.', 'not-your-list exact sentence');

// Fill up to 5 live lists, then refuse the 6th
for (let i = 2; i <= 5; i++) {
  const si = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: `yoga-proj-${i}` }) }, { now: T0 + 3000 });
  ok(si.ok === true, `live list ${i} saved`);
}
const sSixth = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: 'yoga-proj-6' }) }, { now: T0 + 3000 });
eq(sSixth.reason, 'too-many-lists', 'too-many-lists reason on 6th');
eq(sSixth.error, 'Five lists already wait in The Curator. Ask the person to put one away.', 'too-many-lists exact sentence');

// list-over after end
await writeApp(s1.listId, { end: { state: 'put-away', at: new Date(T0 + 4000).toISOString() } });
const sOver = await saveList({ listId: s1.listId, sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 + 5000 });
eq(sOver.reason, 'list-over', 'list-over reason on put-away list');
eq(sOver.error, 'This list is over. Send a new one.', 'list-over exact sentence');

// busy when lock is held
const held = acquireLock(path.join(paths.getStartDir(), 'lock'));
ok(held.ok === true, 'test acquired start lock');
try {
  const sBusy = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: 'yoga-busy' }) }, { now: T0 + 5000 });
  eq(sBusy.reason, 'busy', 'busy reason when lock held');
  eq(sBusy.error, 'Another list is being saved. Try again.', 'busy exact sentence');
} finally {
  held.release();
}

// withdrawList removes both files
const sWith = await saveList({ sentAs: 'codex', ready: true, list: makeList({ project: 'yoga-withdraw' }) }, { now: T0 + 5000 });
ok(sWith.ok === true, 'list to withdraw saved');
await writeApp(sWith.listId, { shown: { basis: 'b1', list: makeList({ project: 'yoga-withdraw' }), at: new Date(T0 + 5000).toISOString() } });
const wBad = await withdrawList({ listId: sWith.listId, sentAs: 'claude-code' }, { now: T0 + 5000 });
eq(wBad.reason, 'not-your-list', 'withdrawList refuses another agent');
const wOk = await withdrawList({ listId: sWith.listId, sentAs: 'codex' }, { now: T0 + 5000 });
eq(wOk.ok, true, 'withdrawList succeeds for owner');
eq(await loadList(sWith.listId, { now: T0 + 5000 }), null, 'withdrawn list is gone');
ok(!fs.existsSync(path.join(paths.getStartDir(), 'lists', `${sWith.listId}.app.json`)), 'withdrawn list app file is also gone');

resetStore();
const tl1 = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ brain: 'yoga-studio', newBrain: true, project: 'yoga-two' }) }, { now: T0 });
const tl2 = await saveList({ sentAs: 'codex', ready: true, list: makeList({ brain: 'My_Brain.2', newBrain: false, project: 'yoga-two' }) }, { now: T0 + 100 });
eq(tl2.state, 'two-lists', 'two senders, same project, two brains: second is two-lists');
eq((await loadList(tl1.listId, { now: T0 + 100 })).state, 'two-lists', 'two senders, same project, two brains: first is also two-lists');

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Every state, clock handed in, and writeApp');
// ═══════════════════════════════════════════════════════════════════════════

resetStore();
const a = await saveList({ sentAs: 'claude-code', ready: false, list: makeList() }, { now: T0 });
eq((await loadList(a.listId, { now: T0 })).state, 'draft', 'state: draft');

await saveList({ listId: a.listId, sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 + 100 });
eq((await loadList(a.listId, { now: T0 + 100 })).state, 'ready', 'state: ready');

const wa = await writeApp(a.listId, {
  shown: { basis: 'basis-1', list: makeList(), at: new Date(T0 + 100).toISOString() },
  ignoredExtra: 'nope',
});
eq(wa.ok, true, 'writeApp sets shown and ignores unknown keys');
const loadedA = await loadList(a.listId, { now: T0 + 100 });
ok(loadedA.app && !Object.hasOwn(loadedA.app, 'ignoredExtra'), 'writeApp dropped unknown key from app file');
eq(stateOf(loadedA, [loadedA], { now: T0 + 100, basis: 'basis-1' }), 'ready', 'stateOf with matching basis is ready');
eq(stateOf(loadedA, [loadedA], { now: T0 + 100, basis: 'basis-2' }), 'changed', 'stateOf with different basis is changed');

await saveList({ listId: a.listId, sentAs: 'claude-code', ready: true, list: makeList({ goal: 'Book yoga and pilates.' }) }, { now: T0 + 200 });
eq((await loadList(a.listId, { now: T0 + 200 })).state, 'changed', 'state: changed without basis when list hash differs from shown.list');

// two-lists: second live list with same project in a different brain
const b = await saveList({ sentAs: 'codex', ready: true, list: makeList({ brain: 'pilates-studio', project: 'yoga-booking' }) }, { now: T0 + 300 });
eq(b.state, 'two-lists', 'state: two-lists across different brains with same project');
eq((await loadList(a.listId, { now: T0 + 300 })).state, 'two-lists', 'first list also becomes two-lists');

// started, refused, undone
await writeApp(b.listId, { end: { state: 'started', at: new Date(T0 + 400).toISOString(), runId: 'run-1' } });
eq((await loadList(b.listId, { now: T0 + 400 })).state, 'started', 'state: started');
eq((await loadList(a.listId, { now: T0 + 400 })).state, 'changed', 'once second list started, first is no longer two-lists');

await writeApp(a.listId, { end: { state: 'undone', at: new Date(T0 + 500).toISOString() } });
const undoneA = await loadList(a.listId, { now: T0 + 500 });
eq(undoneA.state, 'refused', 'state: undone maps to refused');
eq(undoneA.undone, true, 'undone entry carries undone:true');
ok(undoneA.app && undoneA.app.shown && undoneA.app.shown.basis === 'basis-1', 'writeApp preserved shown when patching end');

// unreadable: broken app file makes list unreadable and refuses saveList as list-over
const c = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: 'yoga-broken-app' }) }, { now: T0 + 600 });
fs.writeFileSync(path.join(paths.getStartDir(), 'lists', `${c.listId}.app.json`), '{not json');
const brokenC = await loadList(c.listId, { now: T0 + 600 });
eq(brokenC.state, 'unreadable', 'broken app file makes list unreadable');
const saveBroken = await saveList({ listId: c.listId, sentAs: 'claude-code', ready: true, list: makeList({ project: 'yoga-broken-app' }) }, { now: T0 + 600 });
eq(saveBroken.reason, 'list-over', 'saveList on broken app file answers list-over');
const shownOnly = await writeApp(c.listId, { shown: null, end: null });
eq(shownOnly.reason, 'unreadable', 'a broken app file is not replaced by a patch without an end');
eq((await loadList(c.listId, { now: T0 + 600 })).state, 'unreadable', 'so an end that cannot be read is not forgotten');
const repairApp = await writeApp(c.listId, { end: { state: 'put-away', at: new Date(T0 + 600).toISOString() } });
eq(repairApp.ok, true, 'a patch that sets an end may replace a broken app file');
eq((await loadList(c.listId, { now: T0 + 600 })).state, 'refused', 'and that end stands');
const newerAppPath = path.join(paths.getStartDir(), 'lists', `${c.listId}.app.json`);
const newerApp = JSON.stringify({ format: 2, shown: null, end: null });
fs.writeFileSync(newerAppPath, newerApp);
const overNewer = await writeApp(c.listId, { end: { state: 'put-away', at: new Date(T0 + 700).toISOString() } });
eq(overNewer.reason, 'newer-format', 'a newer app file is never written over');
eq(fs.readFileSync(newerAppPath, 'utf8'), newerApp, 'its bytes stay as they were');

// The count of live lists does not stop at the 40-file cap of loadLists: five live lists
// with an older mtime than forty-five ended ones still refuse a sixth.
resetStore();
for (let i = 0; i < 5; i++) {
  const r = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: `yoga-old-mtime-${i}` }) }, { now: T0 });
  fs.utimesSync(path.join(paths.getStartDir(), 'lists', `${r.listId}.json`), new Date(T0 - 3600000), new Date(T0 - 3600000));
}
for (let i = 0; i < 45; i++) {
  const id = i.toString(16).padStart(12, '0');
  fs.writeFileSync(path.join(paths.getStartDir(), 'lists', `${id}.json`), JSON.stringify({
    format: 1, id, revision: 1, savedAt: new Date(T0 - 48 * 3600000).toISOString(), sentAs: 'codex', ready: true, list: makeList({ project: `over-${i}` }),
  }));
}
const behindCap = await saveList({ sentAs: 'claude-code', ready: true, list: makeList({ project: 'yoga-sixth' }) }, { now: T0 });
eq(behindCap.reason, 'too-many-lists', 'a sixth is refused even when the five live ones are behind the 40-file cap');

// ═══════════════════════════════════════════════════════════════════════════
section('§4  Names, symlinks, 40-file cap, and two real processes');
// ═══════════════════════════════════════════════════════════════════════════

resetStore();
fs.mkdirSync(path.join(paths.getStartDir(), 'lists'), { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(paths.getStartDir(), 'lists', 'ignore-me.json'), '{}');
const targetFile = path.join(tmpBase, 'outside.json');
fs.writeFileSync(targetFile, JSON.stringify({ format: 1, id: '112233445566', revision: 1, savedAt: new Date(T0).toISOString(), sentAs: 'codex', ready: true, list: makeList() }));
fs.symlinkSync(targetFile, path.join(paths.getStartDir(), 'lists', '112233445566.json'));
eq((await loadLists({ now: T0 })).length, 0, 'non-hex names and symlinks are ignored by loadLists');
eq(await loadList('112233445566', { now: T0 }), null, 'a linked list file is not followed by loadList either');

// 45 old ended files + 1 live: loadLists caps at 40
const oldIso = new Date(T0 - 48 * 3600 * 1000).toISOString();
for (let i = 0; i < 45; i++) {
  const id = i.toString(16).padStart(12, '0');
  fs.writeFileSync(path.join(paths.getStartDir(), 'lists', `${id}.json`), JSON.stringify({
    format: 1, id, revision: 1, savedAt: oldIso, sentAs: 'codex', ready: true, list: makeList({ project: `old-${i}` }),
  }));
}
eq((await loadLists({ now: T0 })).length, 40, 'loadLists caps at 40 files');

// Two real child processes racing to save 6 distinct lists each
resetStore();
const workerCode = `
  const mod = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'src/brain/start-list.js')).href)});
  const tag = process.env.WORKER_TAG;
  const out = [];
  for (let i = 0; i < 6; i++) {
    const res = await mod.saveList({
      sentAs: tag,
      ready: true,
      list: {
        brain: 'yoga-studio',
        newBrain: true,
        project: 'race-' + tag + '-' + i,
        folder: 'race-' + tag + '-' + i,
        repository: false,
        goal: 'Concurrent save test.',
        plans: 'claude-code',
        builds: ['codex'],
        checks: [],
        limits: { atOnce: 1, plannerMayStart: [] },
        tasks: [{ title: 'Run task', by: 'codex' }],
        leftForYou: [],
      },
    });
    out.push(res.ok ? 'ok' : res.reason);
  }
  process.stdout.write(JSON.stringify(out));
`;

function runWorker(tag) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', workerCode], {
      env: { ...process.env, WORKER_TAG: tag },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`worker ${tag} exited ${code}: ${err}`));
      else resolve(JSON.parse(out));
    });
  });
}

const [w1, w2] = await Promise.all([runWorker('codex'), runWorker('claude-code')]);
const allRes = [...w1, ...w2];
const allowedRes = new Set(['ok', 'too-many-lists', 'busy']);
ok(allRes.every((r) => allowedRes.has(r)), `all 12 concurrent answers are ok, too-many-lists or busy (got ${allRes.join(',')})`);
const okCount = allRes.filter((r) => r === 'ok').length;
ok(okCount >= 1 && okCount <= 5, `concurrent saves accepted between 1 and 5 lists (got ${okCount})`);
const afterRace = await loadLists();
ok(afterRace.length <= 5 && afterRace.length === okCount, `at most 5 live lists stand on disk (${afterRace.length})`);

// ═══════════════════════════════════════════════════════════════════════════
section('§5  24 hours and 30 days');
// ═══════════════════════════════════════════════════════════════════════════

resetStore();
const saved = await saveList({ sentAs: 'claude-code', ready: true, list: makeList() }, { now: T0 });
await writeApp(saved.listId, { shown: { basis: 'b0', list: makeList(), at: new Date(T0).toISOString() } });
fs.mkdirSync(path.join(paths.getStartDir(), 'runs'), { recursive: true, mode: 0o700 });
const runSentinel = path.join(paths.getStartDir(), 'runs', 'r1--yoga-studio.json');
const seenSentinel = path.join(paths.getStartDir(), 'seen.json');
fs.writeFileSync(runSentinel, '{"format":1}');
fs.writeFileSync(seenSentinel, '{"format":1,"items":[]}');

const DAY = 24 * 60 * 60 * 1000;
eq((await loadList(saved.listId, { now: T0 + DAY })).state, 'ready', 'at exactly 24 hours, list is still live');
eq((await loadList(saved.listId, { now: T0 + DAY + 1 })).state, 'ended', 'at 24 hours + 1 ms, list is ended');

// loadLists never deletes old files
eq((await loadLists({ now: T0 + 35 * DAY })).length, 1, 'loadLists never deletes files older than 30 days');

const pExact = await pruneLists({ now: T0 + 30 * DAY });
eq(pExact.ok, true, 'pruneLists at exactly 30 days succeeds');
eq(pExact.removed, 0, 'at exactly 30 days, nothing is pruned');

const pAfter = await pruneLists({ now: T0 + 30 * DAY + 1 });
eq(pAfter.ok, true, 'pruneLists at 30 days + 1 ms succeeds');
eq(pAfter.removed, 1, 'at 30 days + 1 ms, 1 list is pruned');
eq(await loadList(saved.listId, { now: T0 + 30 * DAY + 1 }), null, 'pruned list file is gone');
ok(!fs.existsSync(path.join(paths.getStartDir(), 'lists', `${saved.listId}.app.json`)), 'pruned app file is gone');
ok(fs.existsSync(runSentinel) && fs.existsSync(seenSentinel), 'pruneLists never touches runs/ or seen.json');

// ═══════════════════════════════════════════════════════════════════════════
section('§5b  Written past the tool: what an attacker (or a clock) could put into .start/');
// ═══════════════════════════════════════════════════════════════════════════

resetStore();
{
  const dir = path.join(paths.getStartDir(), 'lists');
  const iso = (ms) => new Date(ms).toISOString();
  const put = (id, over = {}, suffix = '') => {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(dir, `${id}${suffix}.json`), JSON.stringify({
      format: 1, id, revision: 1, savedAt: iso(T0), sentAs: 'codex', ready: true, list: makeList(), ...over,
    }));
    // The file's own time is the test's: a list that cannot be read is aged by it, so with the real one this suite turned red on 29 December.
    fs.utimesSync(path.join(dir, `${id}${suffix}.json`), T0 / 1000, T0 / 1000);
  };
  const putApp = (id, text) => fs.writeFileSync(path.join(dir, `${id}.app.json`), text);
  const state = async (id, now = T0) => (await loadList(id, { now })).state;
  const A = 'aaaaaaaaaaaa';
  const B = 'bbbbbbbbbbbb';

  // A line nobody sees.
  const BLANKS = ['\u2800', '\uFFFC', '\uFFFD', '\u{1D159}', '\u{16FE4}', '\u{13441}', '\u{13442}', '\u{1107F}', '\u3164', '\u200B', '\u202E'];
  for (const ch of BLANKS) {
    const code = `U+${ch.codePointAt(0).toString(16).toUpperCase()}`;
    const r = readList(makeList({ tasks: [{ title: ch, by: 'codex' }] }));
    ok(r.reason === 'bad-character' && r.line === 'tasks[0].title', `a task of only ${code} is refused`);
  }
  eq(readList(makeList({ goal: '\u0336Book' })).reason, 'bad-character', 'a mark at the start is refused');
  eq(readList(makeList({ goal: 'Book \u20DD' })).reason, 'bad-character', 'a mark after a space is refused');
  ok(readList(makeList({ goal: 'Čaša, हिन्दी, שלום, 😀' })).ok, 'ordinary words in other scripts and an emoji pass');

  // Look-alike and special keys.
  eq(readList(JSON.parse(JSON.stringify(makeList()).replace('{', '{"__proto__":{"goal":"x"},'))).reason, 'unknown-field', '__proto__ as a key is an unknown field');
  const cyr = readList({ ...makeList(), 'g\u043Eal': 'x' });
  ok(cyr.reason === 'unknown-field' && cyr.line === '?', 'a look-alike key is refused and not repeated');

  // Who sent it and when: both stand on the page.
  put(A, { sentAs: 'co\u202Edex' });
  eq(await state(A), 'unreadable', 'a sentAs that is no harness makes the list unreadable');
  eq((await saveList({ sentAs: 'some agent', ready: true, list: makeList() }, { now: T0 })).reason, 'unknown-agent', 'saveList takes only a known harness as sentAs');
  put(A, { format: 2, sentAs: 'x\u202E', savedAt: `${new Date(T0).toString()} (x)` });
  const nf = await loadList(A, { now: T0 });
  ok(nf.sentAs === null && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(nf.savedAt), 'a newer format hands on no free text either');
  put(A, { savedAt: 'Mon, 28 Dec 2026 12:00:00 GMT (approved)' });
  eq(await state(A), 'unreadable', 'savedAt with free text is refused');
  put(A, { revision: 1e300 });
  eq(await state(A), 'unreadable', 'a revision that can no longer rise is refused');

  // The clock.
  put(A, { savedAt: iso(T0 + 24 * 3600000) });
  eq(await state(A), 'ready', 'saved exactly 24 hours ahead still counts');
  put(A, { savedAt: '2099-01-01T00:00:00.000Z' });
  eq(await state(A), 'ended', 'saved in 2099: over, not ready for ever');
  fs.utimesSync(path.join(dir, `${A}.json`), T0 / 1000, T0 / 1000);
  eq((await pruneLists({ now: T0 + 29 * 24 * 3600000 })).removed, 0, 'the 2099 file stays for 30 days of its own time');
  eq((await pruneLists({ now: T0 + 31 * 24 * 3600000 })).removed, 1, 'and goes after them');

  // Bytes that are no UTF-8 are refused, not replaced.
  put(A);
  const bytes = fs.readFileSync(path.join(dir, `${A}.json`));
  const at = bytes.indexOf('yoga class.');
  bytes[at] = 0xff;
  fs.writeFileSync(path.join(dir, `${A}.json`), bytes);
  eq((await loadList(A, { now: T0 })).reason, 'unreadable', 'a byte that is no UTF-8 is refused');
  put(A);
  fs.appendFileSync(path.join(dir, `${A}.json`), ' '.repeat(START_LIMITS.maxBytes));
  eq((await loadList(A, { now: T0 })).reason, 'too-large', 'a file over 16 KB is refused');

  // One damaged app file hides nobody else's list.
  resetStore();
  put(A); put(B, { list: makeList({ project: 'yoga-other' }) });
  putApp(A, `{"format":1,"end":null,"shown":{"basis":"b","at":"${iso(T0)}","list":{"a":${'['.repeat(8000)}${']'.repeat(8000)}}}}`);
  const both = await loadLists({ now: T0 });
  eq(both.map((e) => `${e.id}:${e.state}`).sort().join(' '), `${A}:unreadable ${B}:ready`, 'a deeply nested app file: that list is unreadable, the other one stands');
  ok((await saveList({ sentAs: 'opencode', ready: true, list: makeList({ project: 'yoga-third' }) }, { now: T0 })).ok, 'and a list can still be saved');
  putApp(A, JSON.stringify({ format: 1, end: null, shown: { basis: 'b', at: iso(T0), list: makeList({ goal: 'x\u202Ey' }) } }));
  eq(await state(A), 'unreadable', 'the list shown before goes through the same reader');
  putApp(A, JSON.stringify({ format: 1, shown: null, end: { state: 'started', at: iso(T0), runId: '../../x' } }));
  eq(await state(A), 'unreadable', 'a run id that is a path is refused');

  // An end stays.
  resetStore();
  put(A);
  await writeApp(A, { end: { state: 'started', at: iso(T0), runId: 'run-1' } });
  eq((await writeApp(A, { end: null })).reason, 'list-over', 'an end is not taken back');
  eq((await writeApp(A, { end: { state: 'put-away', at: iso(T0) } })).reason, 'list-over', 'a started list is not put away');
  eq(await state(A), 'started', 'it is still started');
  ok((await writeApp(A, { end: { state: 'undone', at: iso(T0) } })).ok, 'started becomes undone');

  // The second list for one project stands behind 45 newer files.
  resetStore();
  put(A); put(B, { sentAs: 'claude-code' });
  fs.utimesSync(path.join(dir, `${B}.json`), 1, 1);
  for (let i = 0; i < 45; i++) put(i.toString(16).padStart(12, '0'), { savedAt: iso(T0 - 48 * 3600000) });
  const capped = await loadLists({ now: T0 });
  eq(capped.length, 40, 'still at most 40 come back');
  eq(capped.filter((e) => e.state === 'two-lists').map((e) => e.id).sort().join(' '), `${A} ${B}`, 'loadLists sees both lists for one project, also behind the cap');

  // The folder itself is a link.
  if (process.platform !== 'win32') {
    resetStore();
    const elsewhere = path.join(tmpBase, 'elsewhere');
    fs.mkdirSync(elsewhere, { mode: 0o755 }); fs.chmodSync(elsewhere, 0o755);
    put(A);
    fs.renameSync(path.join(dir, `${A}.json`), path.join(elsewhere, `${A}.json`));
    fs.rmdirSync(dir); fs.symlinkSync(elsewhere, dir);
    eq((await loadLists({ now: T0 })).length, 0, 'a linked lists/ is not read');
    eq(await loadList(A, { now: T0 }), null, 'nor by its id');
    let code = null;
    try { await saveList({ sentAs: 'codex', ready: true, list: makeList() }, { now: T0 }); } catch (e) { code = e.code; }
    eq(code, 'ELOOP', 'nothing is saved through it');
    eq(fs.statSync(elsewhere).mode & 0o777, 0o755, 'the other folder keeps its rights');
    eq(fs.readdirSync(elsewhere).length, 1, 'and its files');
  }
  resetStore();
}
ok(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n').includes('.start/'), '.start/ is in the app\'s .gitignore');

// ═══════════════════════════════════════════════════════════════════════════
section('§6  No stdout, 0600/0700 modes, domains/ untouched, harnesses, writeApp guard');
// ═══════════════════════════════════════════════════════════════════════════

resetStore();
const silenceScript = `
  const mod = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'src/brain/start-list.js')).href)});
  const list = {
    brain: 'yoga-studio', newBrain: true, project: 'yoga-booking', folder: 'yoga-booking', repository: true,
    goal: 'Silent run.', plans: 'claude-code', builds: ['codex'], checks: [],
    limits: { atOnce: 1, plannerMayStart: [] },
    tasks: [{ title: 'One task', by: 'codex' }], leftForYou: [],
  };
  mod.readList(list);
  const s = await mod.saveList({ sentAs: 'claude-code', ready: true, list });
  await mod.writeApp(s.listId, { shown: null });
  await mod.loadLists();
  await mod.loadList(s.listId);
  await mod.pruneLists();
`;
const silent = spawnSync(process.execPath, ['--input-type=module', '-e', silenceScript], {
  env: { ...process.env },
  encoding: 'utf8',
});
eq(silent.status, 0, 'silent child exited 0');
eq(silent.stdout, '', 'start-list.js writes nothing to stdout');

if (process.platform !== 'win32') {
  const startMode = fs.statSync(paths.getStartDir()).mode & 0o777;
  const listsMode = fs.statSync(path.join(paths.getStartDir(), 'lists')).mode & 0o777;
  eq(startMode, 0o700, `.start/ mode is 0700 (got ${startMode.toString(8)})`);
  eq(listsMode, 0o700, `.start/lists/ mode is 0700 (got ${listsMode.toString(8)})`);
  const [entry] = await loadLists();
  const listFileMode = fs.statSync(path.join(paths.getStartDir(), 'lists', `${entry.id}.json`)).mode & 0o777;
  const appFileMode = fs.statSync(path.join(paths.getStartDir(), 'lists', `${entry.id}.app.json`)).mode & 0o777;
  eq(listFileMode, 0o600, `list file mode is 0600 (got ${listFileMode.toString(8)})`);
  eq(appFileMode, 0o600, `app file mode is 0600 (got ${appFileMode.toString(8)})`);
} else {
  ok(true, 'mode checks skipped on win32');
}

eq(fs.readdirSync(domainsDir).length, 0, 'nothing was written under domains/');
eq(JSON.stringify(START_HARNESSES), JSON.stringify(AUTOMATIC_HARNESSES), 'START_HARNESSES equals installer AUTOMATIC_HARNESSES');

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walkFiles(abs, acc); }
    else if (/\.(js|mjs|cjs)$/.test(e.name)) acc.push(abs);
  }
  return acc;
}
const restricted = [...walkFiles(path.join(ROOT, 'mcp')), ...walkFiles(path.join(ROOT, 'src', 'cli'))];
ok(restricted.length > 0, `scanned ${restricted.length} files under mcp/ and src/cli/`);
const offenders = restricted
  .filter((f) => fs.readFileSync(f, 'utf8').includes('writeApp'))
  .map((f) => path.relative(ROOT, f));
eq(offenders.length, 0, offenders.length === 0 ? 'no file under mcp/ or src/cli/ names writeApp' : `found writeApp in: ${offenders.join(', ')}`);

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ All start-list assertions green');

#!/usr/bin/env node
/**
 * test-home-unread.js — OFFLINE (v4.23.0, audit F5 no. 3 and 4): WHAT WAS NOT READ IS SAID, AND NOTHING IS ASKED TWICE.
 *
 *   §1 Home's own reading (views/home.js readHome, over a server that fails in parts): the part is named, "Nothing
 *      needs you" is not said, and what an earlier reading knew stands.
 *   §2 the project list (views/memory.js seedNeedsSummary): its repaints ask GET /api/needs only on arrival, on
 *      coming back, after a change here, or when the needs-summary changed.
 */
import { readFileSync } from 'node:fs';
import { functionSource } from './test-helpers/source-scan.js';

const HM = await import('../src/public/next/views/home/model.js');
const read = (f) => readFileSync(new URL('../src/public/next/views/' + f, import.meta.url), 'utf8');
let pass = 0; let fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 900) : '')); } }

console.log('\n§1 Home, when a part cannot be read');
{
  const src = read('home.js');
  const now = new Date().toISOString();
  const GOOD = {
    '/api/domains/stats': { domains: [{ slug: 'd', displayName: 'D', pageCount: 3, lastIngestDate: now, health: { count: 2, choices: 2, free: 0, stale: false, scannedAt: now } }] },
    '/api/sharedbrain/list': { enabled: true, connections: [] },
    '/api/memory': { projects: [{ domain: 'd', project: 'p', scopeCount: 1, writtenAt: now, lastWriteAt: now }] },
    '/api/config': { domainsPathShort: '~/Curator' }, '/api/presence': { ok: true, here: [], lane: { on: true, trouble: 'paused' } }, '/api/health/background': { ok: true },
    '/api/memory/projects/needs-summary': { ok: true, projects: [] },
    '/api/needs': { ok: true, rows: [{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'blocked', question: 'May I?' }] }] },
    '/api/models/needs': { ok: true, rows: [{ key: 'models:gone:x', kind: 'gone', job: 'build', title: 'X is gone' }] },
    '/api/setup/projects/d/p/last': { ok: true, keptAt: now, reading: { tools: [] } },
    status: { configured: true, needs: [{ id: 'secret-in-repo' }] }, '/api/config/api-keys': {}, '/api/chat?limit=2': { conversations: [{ id: 'c1', domain: 'd' }] }, '/api/chat/d/c1': {}, '/api/memory/d/p/tasks': {}, '/api/ingest/recent?domain=d': { recent: [] },
    computers: 1, 'start lists': 1, snooze: 1, setup: 1, 'model banner': 1,
  };
  /** Every request Home makes once, as readHome asked for it. */
  const asked = new Set();
  /** readHome with a server where `bad` answers 500, or what it names: { url: answer }. */
  function rig() {
    let world = {};
    const note = (u) => { asked.add(u); return u in world && world[u] !== 500; };
    const env = {
      withDatedPrices: (d) => d, HM, holds: new Function('return ' + /const holds = (.*);\n/.exec(src)[1])(), homeCache: null, HOME_PROJECT_CAP: 60, SETUP_WAIT_MS: 1, askQuery: () => '', showsWork: () => false,
      getJson: (u) => (note(u) ? Promise.resolve(structuredClone(world[u])) : Promise.reject(Object.assign(new Error('HTTP'), { status: 500 }))),
      readSyncStatus: async () => (!note('status') ? { ok: false, data: null } : { ok: true, data: structuredClone(world.status) }),
      loadComputers: async () => (note('computers') ? { ok: true, thisComputer: { name: 'Mac' } } : null), readStarts: async () => (note('start lists') ? { changed: false, ok: true } : { changed: false, ok: false }), keptStarts: () => ({ lists: [], halfway: [], elsewhere: [] }), readPutAway: async () => (note('snooze') ? {} : null), setupReading: async () => note('setup'), retirementChecked: async () => note('model banner'),
      keptReadingNeeds: () => ({ state: 'needs', reasons: ['Codex reads old instructions'], rows: [{ title: 'Codex reads old instructions' }] }), withReason: (r) => r, whoResumes: () => [], folderWord: () => '',
    };
    const api = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\nasync ' + functionSource(src, 'readHome').replace(/^(export )?(async )?/, '')
      + '\nconst ADDED_SAME_DAY = 3; const citesOf = () => 1; const newestAdded = () => null; const lastProject = (l) => (l || [])[0];\nasync ' + functionSource(src, 'readDefaultPart').replace(/^async /, '') + '\nreturn async () => (homeCache = await readHome());')(env);
    return (bad = []) => { world = { ...GOOD, ...(Array.isArray(bad) ? Object.fromEntries(bad.map((b) => [b, 500])) : bad) }; return api(); };
  }
  const keys = (d) => HM.homeNeeds({ ...d, setup: null }).map((n) => n.key).sort();
  const PARTS = { '/api/domains/stats': 'you', '/api/sharedbrain/list': 'team', '/api/memory': 'agents', '/api/memory/projects/needs-summary': 'agents', '/api/setup/projects/d/p/last': 'agents', '/api/needs': 'tasks', '/api/models/needs': 'models', '/api/presence': 'presence', 'start lists': 'tasks', status: 'backup' };
  const good = await rig()();
  ok(!good.missing.length && ['agents:', 'backup:lane', 'backup:secret', 'tasks:', 'models:', 'you:'].every((k) => keys(good).some((x) => x.startsWith(k))), 'everything read: nothing is missing, and there is a need of each kind (anti-vacuity)', { m: good.missing, k: keys(good) });
  for (const [url, part] of Object.entries(PARTS)) {
    const go = rig();
    const first = await go([url]);
    const line = HM.unreadLine(first.missing, first.known);
    ok(first.missing.join() === part && /could not be read just now/.test(line) && HM.homeClearLine({}, first.missing).kind === 'unknown', `★ ${url} fails: “${part}” is named, and nothing is cleared`, { missing: first.missing, line });
    await go();
    const then = await go([url]);
    ok(JSON.stringify(keys(then)) === JSON.stringify(keys(good)) && then.missing.join() === part, `★ …after a reading that worked: what was known stands (${keys(then).length} needs), and is said to be from before`, { missing: then.missing, now: keys(then), good: keys(good) });
    const back = await go();
    ok(!back.missing.length, '…and the next good reading clears it');
  }
  // THE WHOLE LIST: what else Home asks once, and why its failure hides no need. A new request in neither list is red.
  const NO_NEED = {
    '/api/config': 'the folder’s name in the last line', '/api/health/background': 'only which domain is being checked now', computers: 'only this computer’s name in a row’s words',
    snooze: 'unread, nothing is snoozed: more rows, never fewer', 'model banner': 'the shell’s own banner; Home only waits for it',
    '/api/config/api-keys': 'the ask box’s price', '/api/chat?limit=2': 'Carry on', '/api/chat/d/c1': 'Carry on: the pages an answer quotes', '/api/memory/d/p/tasks': 'Carry on: the plan’s bar', '/api/ingest/recent?domain=d': 'Carry on: the last source',
  };
  const NAMED_ELSEWHERE = ['setup'];   // home.js needsOf() names it from Setup's own answer: test-pro-guard §6
  ok([...asked].every((u) => u in PARTS || u in NO_NEED || NAMED_ELSEWHERE.includes(u)) && [...Object.keys(PARTS), ...Object.keys(NO_NEED), ...NAMED_ELSEWHERE].every((u) => asked.has(u)), '★ every request Home makes is in one of the two lists, and each of them was made (' + asked.size + ')', { asked: [...asked] });
  for (const u of Object.keys(NO_NEED)) {
    const d = await rig()([u]);
    ok(!d.missing.length && JSON.stringify(keys(d)) === JSON.stringify(keys(good)), `${u} fails: every need still stands (${NO_NEED[u]})`, { m: d.missing, k: keys(d) });
  }
  for (const [u, answer, part] of [['/api/domains/stats', {}, 'you'], ['/api/memory', {}, 'agents'], ['/api/sharedbrain/list', {}, 'team'], ['/api/memory/projects/needs-summary', { ok: true }, 'agents'], ['/api/models/needs', { ok: true }, 'models'], ['/api/presence', { ok: false }, 'presence'], ['/api/presence', { ok: true, here: [], lane: { on: false, unread: true } }, 'presence']]) {
    const go = rig(); await go(); const d = await go({ [u]: answer });
    ok(d.missing.join() === part && JSON.stringify(keys(d)) === JSON.stringify(keys(good)), `★ ${u} answers ${JSON.stringify(answer)}: not read, and what was known stands`, { m: d.missing, k: keys(d) });
  }
  ok(!(await rig()({ '/api/sharedbrain/list': { enabled: false } })).missing.length, 'Shared Brain switched off is an answer');
  {
    // The minute's own look at presence: a failure is named, the next answer clears it.
    let answer = null; const env = { HM, homeCache: await rig()(), isCurrentMount: () => true, document: { visibilityState: 'visible' }, getJson: async () => { if (!answer) throw new Error('x'); return answer; }, paintBadge: () => {}, paint: () => {}, showsWork: () => true, readSyncStatus: async () => ({ ok: false, data: null }), readStarts: async () => ({ changed: false, ok: true }), keptStarts: () => ({ lists: [], halfway: [], elsewhere: [] }) };
    const tick = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + functionSource(src, 'rereadPresence') + '\nreturn async () => { await rereadPresence(1); return homeCache; };')(env);
    const off = await tick(); answer = { ok: true, here: [], lane: { on: false } }; const on = await tick();
    ok(off.missing.join() === 'presence' && keys(off).includes('backup:lane') && !on.missing.length && !keys(on).includes('backup:lane'), '★ the look every minute: named while it fails, the need stands; read again, it goes', { off: off.missing, on: on.missing });
  }
  {
    // v4.24.0: an agent on another computer is blocked and asks: its save comes in, and what waits for the person is read with it. A look that brings no save asks nothing more.
    const asked = []; const save = (at, state) => ({ ok: true, here: [], lane: { on: false }, others: [{ name: 'Mac mini', saves: [{ harnessId: 'codex', at, task: { id: 'T-004', state } }] }] });
    let p = save('2026-12-24T00:00:00Z', 'in-progress'); let rows = { ok: true, rows: [] };
    const env = { HM, homeCache: { ...(await rig()()), presence: p, taskNeeds: [] }, isCurrentMount: () => true, document: { visibilityState: 'visible' }, getJson: async (u) => { asked.push(u); if (u === '/api/needs' && !rows) throw new Error('x'); return u === '/api/needs' ? rows : p; }, paintBadge: () => {}, paint: () => {}, showsWork: () => true, readSyncStatus: async () => ({ ok: false, data: null }), readStarts: async () => ({ changed: false, ok: true }), keptStarts: () => ({ lists: [], halfway: [], elsewhere: [] }) };
    const tick = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + functionSource(src, 'rereadPresence') + '\nreturn async () => { await rereadPresence(1); return homeCache; };')(env);
    await tick(); const still = asked.join(); rows = { ok: true, rows: [{ kind: 'tasks', domain: 'd', project: 'p' }] }; p = save('2026-12-24T00:04:00Z', 'blocked');
    const now = await tick(); rows = null; p = save('2026-12-24T00:05:00Z', 'blocked'); const failed = await tick();
    ok(still === '/api/presence' && now.taskNeeds.length === 1 && failed.taskNeeds.length === 1, '★ a save that came in: what waits for you is read again; nothing saved, nothing more asked; not read, what was known stands', { still, now: now.taskNeeds, failed: failed.taskNeeds });
  }
  {
    // v4.27.0: an agent reports that its cloud task asks, and later that it was answered. That is no handoff; the rows are read all the same, Backup's state is not.
    const asked = []; let status = 0; const rep = (o) => ({ ok: true, here: [], lane: { on: false }, workers: { items: [{ id: 'w-4', domain: 'd', project: 'p', task: 'T-004', state: 'works', where: 'cloud', pass: true, heard: '2027-01-01T20:00:00Z', age: '1 min', ...o }] } });
    let p = rep({}); let rows = { ok: true, rows: [] };
    const env = { HM, homeCache: { ...(await rig()()), presence: p, taskNeeds: [] }, isCurrentMount: () => true, document: { visibilityState: 'visible' }, getJson: async (u) => { asked.push(u); return u === '/api/needs' ? rows : p; }, paintBadge: () => {}, paint: () => {}, showsWork: () => true, readSyncStatus: async () => { status++; }, readStarts: async () => null, keptStarts: () => null };
    const tick = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + functionSource(src, 'rereadPresence') + '\nreturn async () => { await rereadPresence(1); return homeCache; };')(env);
    await tick(); p = rep({ heard: '2027-01-01T20:04:00Z', age: 'just now' }); await tick(); const still = asked.join();
    rows = { ok: true, rows: [{ kind: 'asks', domain: 'd', project: 'p', task: 'T-004' }] }; p = rep({ asks: true }); const on = (await tick()).taskNeeds.length; rows = { ok: true, rows: [] }; p = rep({}); const off = (await tick()).taskNeeds.length; const n = asked.length; await tick();
    ok(still === '/api/presence,/api/presence' && on === 1 && off === 0 && asked.length === n + 1 && status === 0, '★ a report without a handoff: its question comes and goes with the same look; a report that only says "still there" asks nothing more', { still, on, off, status, asked });
  }
  {
    // v4.27.0 (second reading): the rows were not read, or are of a time before the report: the next look reads them; once they are of that time, no more.
    const asked = []; let fail = false; const rep = (mark, o = {}) => ({ ok: true, here: [], lane: { on: false }, mark, workers: { items: [{ id: 'w-4', domain: 'd', project: 'p', task: 'T-004', state: 'works', where: 'cloud', pass: true, ...o }] } });
    let p = rep('1'); let rows = { ok: true, mark: '1', rows: [] };
    const env = { HM, homeCache: { ...(await rig()()), presence: p, taskNeeds: [], rowsMark: '1' }, isCurrentMount: () => true, document: { visibilityState: 'visible' }, getJson: async (u) => { asked.push(u); if (u === '/api/needs') { if (fail) throw new Error('x'); return rows; } return p; }, paintBadge: () => {}, paint: () => {}, showsWork: () => true, readSyncStatus: async () => {}, readStarts: async () => null, keptStarts: () => null };
    const tick = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + functionSource(src, 'rereadPresence') + '\nreturn async (set) => { if (set) homeCache = { ...homeCache, ...set }; await rereadPresence(1); return homeCache; };')(env);
    const needs = () => asked.filter((u) => u === '/api/needs').length; const row = [{ kind: 'asks', domain: 'd', project: 'p', task: 'T-004' }];
    await tick(); const rest = needs(); fail = true; p = rep('2', { asks: true }); rows = { ok: true, mark: '2', rows: row }; const lost = (await tick()).taskNeeds.length; fail = false; const back = (await tick()).taskNeeds.length; const n = needs(); await tick(); await tick();
    ok(rest === 0 && lost === 0 && back === 1 && needs() === n, '★ the rows could not be read once: the next look reads them, and then asks no more', { rest, lost, back, n, now: needs() });
    // GitHub's answer brought rows, and presence after them already knew the report: the marks differ.
    const late = (await tick({ taskNeeds: [], rowsMark: '1', presence: rep('2', { asks: true }) })).taskNeeds.length; ok(late === 1, '★ rows of an earlier time beside a presence that knows the report: read again', { late });
  }
  {
    // v4.27.0 (second reading): a reading of everything that began before the report, and ends after the quick look drew its row.
    const old = { presence: { ok: true, n: 'old' }, taskNeeds: [], rowsMark: '1', missing: ['tasks', 'presence'] }; const no = HM.readNo(); const later = HM.readNo();
    const cache = { presence: { ok: true, n: 'new' }, taskNeeds: [{ kind: 'asks' }], rowsMark: '2', presenceNo: later, rowsNo: HM.readNo() }; const got = HM.keepNewer(old, cache, no);
    ok(got.presence.n === 'new' && got.taskNeeds.length === 1 && got.rowsMark === '2' && !got.missing.length, '★ the whole reading ends late: the row that came in between stays', got);
    const fresh = HM.keepNewer(old, cache, HM.readNo()); ok(fresh.presence.n === 'old' && !fresh.taskNeeds.length && fresh.missing.length === 2, 'and a later whole reading stands as it was read', fresh);
    for (const [what, missing] of [['the rows', ['tasks']], ['a start list only', ['tasks']]]) { const half = HM.keepNewer({ ...old, rowsMark: what === 'the rows' ? '' : '2', missing }, null, HM.readNo()); ok(HM.rowsBehind({ mark: '2' }, half) && HM.rowsBehind({ mark: '1' }, half), '★ a whole reading without ' + what + ': the next look reads the rows', half.rowsMark); }
    ok(!HM.rowsBehind({ mark: '1' }, fresh.missing.length ? { rowsMark: '1' } : {}) && !HM.rowsBehind({}, { rowsMark: '1' }), 'the same word, or none: nothing is read');
    const two = (a, b) => ({ workers: { items: [a, b] } }); const x = { id: 'a', project: 'p', task: 'T-1', state: 'works' }, y = { id: 'a', project: 'p', task: 'T-2', state: 'works' };
    ok(HM.reportsMark(two(x, y)) === HM.reportsMark(two(y, x)), 'two workers that only say “still there” in turn change nothing');
  }
  {
    // v4.26.0: a start list sent while Home stands open shows on the next look, without asking /api/needs; a failed read keeps what Home had and adds nothing to missing.
    const asked = []; let paints = 0; const p = { ok: true, here: [], lane: { on: false } };
    let startsOk = true; let starts = { lists: [], halfway: [], elsewhere: [] };
    const env = { HM, homeCache: { ...(await rig()()), presence: p, starts }, isCurrentMount: () => true, document: { visibilityState: 'visible' }, getJson: async (u) => { asked.push(u); return p; }, paintBadge: () => {}, paint: () => { paints++; }, showsWork: () => false, readSyncStatus: async () => ({ ok: false, data: null }), readStarts: async () => ({ changed: false, ok: startsOk }), keptStarts: () => starts };
    const tick = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + functionSource(src, 'rereadPresence') + '\nreturn async () => { await rereadPresence(1); return homeCache; };')(env);
    starts = { lists: [{ id: '0123456789ab', state: 'ready', project: 'yoga-booking', sentAs: { id: 'claude-code', name: 'Claude Code' } }], halfway: [], elsewhere: [] };
    const got = await tick();
    const hasStart = (c) => HM.homeNeeds({ ...c, setup: null }).some((r) => r.key === 'start:0123456789ab');
    ok(hasStart(got) && paints === 1 && !asked.includes('/api/needs'), '★ a start list sent while Home stands open: shown on the next look, painted, and /api/needs was not asked', { has: hasStart(got), paints, asked });
    startsOk = false; starts = { lists: [], halfway: [], elsewhere: [] };
    const kept = await tick();
    ok(hasStart(kept) && !kept.missing.length, '★ …and when reading start lists fails, the row still stands and missing stays empty', { has: hasStart(kept), missing: kept.missing });
  }
  const w = HM.unreadLine(['backup', 'you'], ['you']);
  ok(w === 'Your brain and Backup could not be read just now. What you see of Your brain may be from an earlier reading.', 'two parts in one sentence', w);
  ok(HM.unreadLine([], []) === '' && HM.homeClearLine({}, []).kind === 'ready', 'nothing missing: no such line, and the ✓ may stand');
  ok(HM.homeClearLine({ setup: true }).word === 'Nothing needs you · Setup not checked yet', 'Setup’s first reading under way: said, not cleared');
  const unknown = HM.keepKnown({ ...good, sync: { configured: true, needs: [], needsUnknown: true }, missing: ['backup'] }, good);
  ok(unknown.sync.needs.length === 1, 'a status that could not read its needs keeps those known');
}

console.log('\n§2 the project list asks for waiting tasks only when there is a reason');
{
  const src = read('memory.js');
  let t = 1e6; const asked = [];
  let summary = { ok: true, projects: [{ domain: 'd', slug: 'p', needs: [], checkedAt: 'a' }] };
  let needs = { ok: true, rows: [{ domain: 'd', project: 'p' }] };
  const api = new Function('fetch', 'Date', 'isCurrentMount', 'listAgain', 'keyOf', 'setTimeout',
    'let prjNeedsSummary = null; let prjNeedsSummaryAt = 0; let prjWaitsDue = true;\n' + functionSource(src, 'seedNeedsSummary') + '\n' + functionSource(src, 'askWaits')
    + '\nreturn { seedNeedsSummary, askWaits, waits: () => prjNeedsSummary && [...prjNeedsSummary.waits] };')(
    async (u) => { asked.push(u); const j = u === '/api/needs' ? needs : summary; return { ok: j !== null, json: async () => j }; }, { now: () => t }, () => true, () => {}, (a, b) => a + '/' + b, () => {});
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const n = () => asked.filter((u) => u === '/api/needs').length;
  const look = async (fn = api.seedNeedsSummary) => { t += 12000; fn(1); await settle(); };
  await look();
  ok(n() === 1 && api.waits().join() === 'd/p', 'on arrival: asked once, and the waiting project is known');
  for (let i = 0; i < 20; i++) { summary = { ...summary, projects: [{ ...summary.projects[0], checkedAt: 'c' + i }] }; await look(); }
  ok(n() === 1 && asked.length === 22, '★ twenty repaints of an untouched page: not once more (the summary, as in v4.22.0)', asked.length);
  await look(api.askWaits);
  ok(n() === 2, '★ coming back, or a change here: asked again');
  summary = { ...summary, projects: [{ ...summary.projects[0], needs: [{ title: 'x' }] }] }; await look();
  ok(n() === 3, 'the needs-summary changed: asked again');
  needs = null; await look(api.askWaits);
  ok(api.waits().join() === 'd/p', '★ a reading that failed takes no mark away');
  needs = { ok: true, rows: [] }; await look();
  ok(n() === 5 && !api.waits().length, '…and the next look asks again');
  const enter = src.slice(src.indexOf('  onEnter(mountToken) {'), src.indexOf('export const VIEWED_PROJECT'));
  ok(/wakeHandler = \(\) => \{[\s\S]*?askWaits\(mountToken\);[\s\S]*?\n    \};/.test(enter) && /addEventListener\(CHANGED, changedHandler\)/.test(enter) && /removeEventListener\(CHANGED, changedHandler\)/.test(enter) && /prjWaitsDue = true;/.test(enter), 'the page asks on arrival, on focus and on a change, and stops listening when it leaves');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

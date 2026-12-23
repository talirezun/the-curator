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
    '/api/domains/stats': { domains: [{ slug: 'd', displayName: 'D', pageCount: 3, health: { count: 2, choices: 2, free: 0, stale: false, scannedAt: now } }] },
    '/api/sharedbrain/list': { enabled: true, connections: [] },
    '/api/memory': { projects: [{ domain: 'd', project: 'p', scopeCount: 1, writtenAt: now, lastWriteAt: now }] },
    '/api/config': { domainsPathShort: '~/Curator' }, '/api/presence': { ok: true, here: [] }, '/api/health/background': { ok: true },
    '/api/memory/projects/needs-summary': { ok: true, projects: [] },
    '/api/needs': { ok: true, rows: [{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'blocked', question: 'May I?' }] }] },
    '/api/setup/projects/d/p/last': { ok: true, keptAt: now, reading: { tools: [] } },
    status: { configured: true, needs: [{ id: 'secret-in-repo' }] },
  };
  /** readHome with a server where `bad` answers 500. */
  function rig() {
    let world = {};
    const env = {
      HM, homeCache: null, HOME_PROJECT_CAP: 60, SETUP_WAIT_MS: 1, showsWork: () => true,
      getJson: (u) => (u in world && world[u] !== 500 ? Promise.resolve(structuredClone(world[u])) : Promise.reject(Object.assign(new Error('HTTP'), { status: 500 }))),
      readSyncStatus: async () => (world.status === 500 ? { ok: false, data: null } : { ok: true, data: structuredClone(world.status) }),
      loadComputers: async () => null, readNeedsSnooze: async () => null, loadSnoozeRule: async () => null, setupReading: async () => true, retirementChecked: async () => true,
      keptReadingNeeds: () => ({ state: 'needs', reasons: ['Codex reads old instructions'], rows: [{ title: 'Codex reads old instructions' }] }), withReason: (r) => r, whoResumes: () => [], folderWord: () => '',
    };
    const api = new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\nasync ' + functionSource(src, 'readHome').replace(/^(export )?(async )?/, '')
      + '\nreturn async () => (homeCache = await readHome());')(env);
    return (bad = []) => { world = { ...GOOD, ...Object.fromEntries(bad.map((b) => [b, 500])) }; return api(); };
  }
  const keys = (d) => HM.homeNeeds({ ...d, setup: null }).map((n) => n.key).sort();
  const PARTS = { '/api/domains/stats': 'you', '/api/sharedbrain/list': 'team', '/api/memory': 'agents', '/api/memory/projects/needs-summary': 'agents', '/api/setup/projects/d/p/last': 'agents', '/api/needs': 'tasks', status: 'backup' };
  const good = await rig()();
  ok(!good.missing.length && ['agents:', 'backup:', 'tasks:', 'you:'].every((k) => keys(good).some((x) => x.startsWith(k))), 'everything read: nothing is missing, and there is a need of each kind (anti-vacuity)', { m: good.missing, k: keys(good) });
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
  const api = new Function('fetch', 'Date', 'isCurrentMount', 'renderSidebar', 'keyOf', 'setTimeout',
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

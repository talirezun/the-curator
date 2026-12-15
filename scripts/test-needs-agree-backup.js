#!/usr/bin/env node
/**
 * test-needs-agree-backup.js — OFFLINE. v4.17.0 gate fix (bug 5): the
 * per-project "needs you" number is ONE number on every surface, also right
 * after a Back up now brought another computer's handoffs in.
 *
 * The press-everything / computers-agree gates found, after Back up now:
 * Home and the project page had dropped the "Another computer saved newer
 * handoffs" need (that backup brought them in), while the sidebar's ◆ and
 * Setup's item still counted it; and the page's Handoffs ◆ counted a need of
 * a project waiting for its first handoff that no other surface counts.
 *
 *   §1 ONE stale rule (shared/project-mark.js isStaleIncoming): projectMark
 *      with `lastSyncAt` drops the row, as Home's projectNeedRows does.
 *   §2 the ONE needs-summary: after a backup succeeds (noteBackupSucceeded,
 *      called by brain/sync.js recordSyncSuccess) its answer no longer serves
 *      the row (read and entryOf), says `lastSyncAt`, and the next read
 *      re-checks every project.
 *   §3 the four surfaces over the same needs-summary entry: Setup's
 *      projectMark (server), Home's countedNeedRows, the sidebar's
 *      prjSidebarMark (memory.js, lifted) — one number, before and after.
 *   §4 the page's Handoffs ◆ is the open project's mark: a project waiting
 *      for its first handoff shows none, whatever its list holds.
 */
import { readFileSync } from 'node:fs';

const PM = await import('../src/public/next/shared/project-mark.js');
const NS = await import('../src/brain/needs-summary.js');
const HM = await import('../src/public/next/views/home/model.js');
const DRS = await import('../src/public/next/views/projects/doors.js');
const { functionSource } = await import('./test-helpers/source-scan.js');
const MEM_SRC = readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
const iso = (ago) => new Date(NOW - ago).toISOString();
const CHECKED = iso(10 * 60e3);   // the reading: 10 min ago
const BACKUP = iso(2 * 60e3);     // the backup: 2 min ago (after the reading)
const INCOMING = { needId: 'fix:1', kind: 'sync-incoming', title: 'Another computer saved newer handoffs; they’re waiting in your backup on GitHub.' };
const WRONG = { needId: 'fix:0', kind: 'wrong-scope', tool: 'antigravity', reason: 'Saves under another name', title: 'Antigravity · Saves under another name' };
const P = { domain: 'early-computing', project: 'exhibit-site' };

section('§1 ONE stale rule');
{
  ok(PM.isStaleIncoming(INCOMING, CHECKED, BACKUP) === true, 'a newer-handoffs row read before the last backup is stale');
  ok(PM.isStaleIncoming(INCOMING, BACKUP, CHECKED) === false, '…read after it, it is not');
  ok(PM.isStaleIncoming(WRONG, CHECKED, BACKUP) === false && PM.isStaleIncoming(INCOMING, CHECKED, null) === false && PM.isStaleIncoming(INCOMING, null, BACKUP) === false,
    'another kind, or an unknown time → never hidden on a guess');
  const base = { ...P, needs: [WRONG, INCOMING], checkedAt: CHECKED, inUse: true, savedAnywhere: true };
  const before = PM.projectMark(base, { now: NOW });
  const after = PM.projectMark(base, { now: NOW, lastSyncAt: BACKUP });
  ok(before.count === 2 && after.count === 1 && after.kind === 'needs', '★ projectMark: 2 before the backup, 1 after it (lastSyncAt)', [before.count, after.count]);
  const rows = HM.projectNeedRows({ ...P, needRows: [WRONG, INCOMING], keptAt: CHECKED }, { configured: true, lastSync: BACKUP });
  ok(rows.length === 1 && rows[0].kind === 'wrong-scope', 'Home\'s projectNeedRows applies the same rule', rows);
}

section('§2 the ONE needs-summary after a backup');
{
  let t = NOW - 10 * 60e3;
  let runs = 0;
  const ns = NS.createNeedsSummary({
    listProjects: async () => [{ ...P, lastWriteAt: iso(3600e3) }],
    compute: async () => { runs++; return [WRONG, INCOMING]; },
    inUseOf: async (list) => new Map(list.map((r) => [`${r.domain}/${r.project}`, true])),
    knowledgeOnlyOf: async () => false,
    now: () => t,
  });
  ns.read(); await ns.whenIdle();
  const r0 = ns.read();
  ok(runs === 1 && r0.projects[0].needs.length === 2 && r0.lastSyncAt === null, 'before any backup: both rows served, no lastSyncAt', r0);
  ok(r0.projects[0].knowledgeOnly === false, 'each entry carries knowledgeOnly (one set of facts for every reader)', r0.projects[0]);
  t = NOW;
  ns.noteSynced(BACKUP);
  const e = ns.entryOf(P.domain, P.project);
  ok(e && e.needs.length === 1 && e.needs[0].kind === 'wrong-scope', '★ entryOf (Setup\'s read) no longer serves the stale row', e);
  const r1 = ns.read();
  ok(r1.projects[0].needs.length === 1 && r1.lastSyncAt === BACKUP, '★ read (Home\'s and the sidebar\'s) neither, and says lastSyncAt', r1);
  ok(r1.computing === true, '…and that read started a re-check at once (the backup made the run due)', r1.computing);
  await ns.whenIdle();
  ok(runs === 2, 'the re-check ran', runs);
  // The module-level hook brain/sync.js calls reaches the ONE instance.
  NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [{ ...P }], compute: async () => [WRONG, INCOMING], inUseOf: null, knowledgeOnlyOf: null, now: () => NOW - 60 * 60e3 });
  const sh = NS.sharedNeedsSummary();
  sh.read(); await sh.whenIdle();
  ok(sh.read().projects[0].needs.length === 2, 'the shared instance: both rows before the backup');
  NS.noteBackupSucceeded(BACKUP);
  ok(sh.read().projects[0].needs.length === 1, '★ noteBackupSucceeded (recordSyncSuccess\'s hook) → the shared instance drops the stale row');
  NS.__setSharedNeedsSummaryDeps(null);
  const SYNC_SRC = readFileSync(new URL('../src/brain/sync.js', import.meta.url), 'utf8');
  ok(/noteBackupSucceeded\(at\)/.test(functionSource(SYNC_SRC, 'recordSyncSuccess')), 'recordSyncSuccess (every successful push, pull and sync) calls the hook');
}

section('§3 four surfaces, one number (same needs-summary entry)');
{
  // The sidebar's own functions, lifted from memory.js with their helpers.
  const src = ['prjSidebarMark', 'prjMarkOf', 'prjNeedRow', 'prjReasonWord'].map((n) => functionSource(MEM_SRC, n)).join('\n');
  const sidebarCount = (summary) => {
    const html = new Function('keyOf', 'state', 'setupKept', 'setupKeptAt', 'needsItems', 'thisMachine', 'prjSnoozedUntil', 'prjNeeds', 'kitCount', 'kitMarker',
      'projectMark', 'classOfNeed', 'prjHereName', 'reasonWordOfItem', 'harnessState', 'prjNeedsSummary', 'prjSnoozes',
      src + '\nreturn prjSidebarMark;')(
      (d, p) => d + '\n' + p, { setup: null, activeDomain: 'x', activeProject: 'y', projectRead: null },
      // the page's own kept reading (older than the summary) still holds the stale row
      new Map([[P.domain + '\n' + P.project, { tools: [] }]]), new Map([[P.domain + '\n' + P.project, iso(30 * 60e3)]]),
      () => [{ id: 'fix:0', tool: 'antigravity' }, { id: 'fix:1' }], () => 'Mac', () => null, () => [],
      (n) => '<count ' + n + '>', () => '', (pr, o) => PM.projectMark(pr, { ...o, now: NOW }), DRS.classOfNeed, () => null, () => null, () => ({ word: 'Saves under another name' }), summary, [])({ ...P, scopeCount: 2 });
    const m = /<count (\d+)>/.exec(html);
    return m ? Number(m[1]) : 0;
  };
  for (const [when, lastSync] of [['before the backup', null], ['after it', BACKUP]]) {
    const entry = { domain: P.domain, slug: P.project, needs: [WRONG, INCOMING], checkedAt: CHECKED, inUse: true, knowledgeOnly: false };
    const setupN = (() => { const mk = PM.projectMark({ ...P, needs: entry.needs, checkedAt: entry.checkedAt, inUse: true, savedAnywhere: true, knowledgeOnly: false }, { now: NOW, lastSyncAt: lastSync }); return mk.kind === 'needs' ? mk.count : 0; })();
    const homeP = HM.mergeNeedsSummary({ ...P, lastWriteAt: iso(3600e3), needs: null, needRows: null, keptAt: null, savedAnywhere: true }, entry);
    const homeRows = HM.countedNeedRows(homeP, lastSync ? { configured: true, lastSync } : { configured: true, lastSync: iso(3600e3) }, NOW);
    const homeN = homeRows ? homeRows.filter((x) => !x.stale).length : 0;
    const sbN = sidebarCount({ byKey: new Map([[P.domain + '\n' + P.project, entry]]), lastSyncAt: lastSync });
    const want = lastSync ? 1 : 2;
    ok(setupN === want && homeN === want && sbN === want, `★ ${when}: Setup ${setupN}, Home ${homeN}, sidebar ${sbN} — all ${want}`);
  }
}

section('§4 the page\'s Handoffs ◆ is the open project\'s mark');
{
  const fn = new Function('state', 'prjMarkOf', functionSource(MEM_SRC, 'prjOpenNeedCount') + '\nreturn prjOpenNeedCount;');
  const st = { projects: [{ ...P, scopeCount: 0 }], activeDomain: P.domain, activeProject: P.project };
  const waiting = fn(st, () => PM.projectMark({ ...P, savedAnywhere: false, needs: [{ needId: 'folder', title: 'This project’s folder is not set.' }], checkedAt: iso(1), inUse: true }, { now: NOW }))([{}]);
  ok(waiting === 0, '★ a project waiting for its first handoff: no ◆ on Handoffs, though its list holds a need', waiting);
  const needs = fn(st, () => PM.projectMark({ ...P, savedAnywhere: true, needs: [WRONG], checkedAt: iso(1), inUse: true }, { now: NOW }))([{}]);
  ok(needs === 1, 'a project that needs a step: its count', needs);
  // second review 2: the tab says what the page DRAWS under "Needs you", whatever Setup counts (tab 6 over a list of 5)
  const drawn = fn(st, () => PM.projectMark({ ...P, savedAnywhere: true, needs: [WRONG], checkedAt: iso(1), inUse: true }, { now: NOW }))([{}, {}, {}, {}, {}]);
  ok(drawn === 5, '★ second review 2: the Handoffs tab counts the rows drawn (5), not Setup\'s one plus the rest', drawn);
  const folder = fn(st, () => PM.projectMark({ ...P, savedAnywhere: true, needs: [{ needId: 'folder', title: 'This project’s folder is not set.' }], checkedAt: iso(1), inUse: true }, { now: NOW }))([{}, {}]);
  ok(folder === 2, '…and a "Folder not set" row that is drawn is counted whatever the answer to its colour', folder);
  ok(fn({ ...st, projects: [] }, () => null)([1, 2]) === 2, 'no listed project (no mark): the list\'s length, as before');
}

console.log(`\n${fail ? '✗' : '✓'} test-needs-agree-backup: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

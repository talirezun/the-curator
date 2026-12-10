#!/usr/bin/env node
// scripts/test-needs-one-count.js — v4.14.2: the folder need follows the
// project's use; several folder needs are ONE Home row; ONE count on every
// surface; a harness used on another project keeps its row; one name per save.
// Offline, synthetic names only.

import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, mkdirSync } from 'node:fs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'cur-onecount-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const M = await import('../src/public/next/views/projects/model.js');
const HM = await import('../src/public/next/views/home/model.js');
const PG = await import('../src/public/next/views/home/page.js');
const SR = await import('../src/routes/setup.js');

let pass = 0; let fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };
const NOW = Date.parse('2026-12-10T10:00:00.000Z');
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const USED = { inUse: true, why: 'used', inUseNow: false, lastUsedAt: iso(3600e3), lastSavedAt: null };
const IDLE = { inUse: false, why: null, inUseNow: false, lastUsedAt: null, lastSavedAt: null };
const HERE = 'Test Mac';

/** A reading of a project with NO folder and one harness (the folder is the project's only need). */
function noFolder(projectInUse, toolUse = projectInUse ? USED : IDLE) {
  const tools = [{ id: 'codex', label: 'Codex', use: toolUse, saved: { state: 'none' }, bridge: { state: 'ok' }, block: { state: 'wait' }, skills: { state: 'ok' }, reads: ['AGENTS.md'] }];
  const d = { ok: true, repo: null, tools, toFix: [], counts: {}, repoCandidates: [], otherCopies: [] };
  if (projectInUse !== undefined) d.projectUse = { inUse: projectInUse, why: projectInUse ? 'used' : null };
  return d;
}
const O = { pro: false, machineWord: 'computer', hereName: HERE };
const folderItems = (d) => M.needsItems(d, O).filter((it) => it.id === 'folder');

console.log('\n§1 the folder is a need only for a project in use here');
ok(folderItems(noFolder(true)).length === 1, 'in use → one folder need');
ok(folderItems(noFolder(false)).length === 0, '★ not in use → no folder need (no ◆)', M.needsItems(noFolder(false), O).map((i) => i.id));
ok(folderItems(noFolder(false, { ...USED, why: 'open', openNow: true })).length === 0, '★ a harness OPEN here (in use) on a project that has no use of its own does not make its folder a need', M.needsItems(noFolder(false, { ...USED, why: 'open' }), O).map((i) => i.id));
ok(M.setUpLaterItems(noFolder(false), O).some((it) => it.id === 'folder'), '…and the fact is still said, quietly, in Set up later (never hidden)');
ok(M.keptReadingNeeds(noFolder(false), iso(1000), NOW, { hereName: HERE }).count === 0, 'the kept reading (sidebar ◆, Home) counts none for it');
const d0 = noFolder(true); delete d0.projectUse;
ok(folderItems(d0).length === 1, 'a reading with no `projectUse` (an older server) counts as before');
{
  // The server's own verdict: an open connection is on every project and proves nothing about this one.
  const result = { tools: [{ id: 'codex' }], toFix: [] };
  await SR.attachInUse({ project: 'idle-proj', pairs: [], machineIds: [], result, facts: { sessions: [], open: [{ harnessId: 'codex', startedAt: iso(60e3) }], connected: [] } });
  ok(result.tools[0].use.inUse === true && result.tools[0].use.why === 'open' && result.projectUse.inUse === false, '★ attachInUse: an open connection makes the harness in use but NOT the project', JSON.stringify(result.projectUse));
  const r2 = { tools: [{ id: 'codex' }], toFix: [] };
  const sess = [{ sid: 's', client: 'codex', app: null, firstAt: NOW - 90e3, lastAt: Date.now() - 30e3, projects: ['busy-proj'], lastProject: 'busy-proj', saveAts: [] }];
  await SR.attachInUse({ project: 'busy-proj', pairs: [], machineIds: [], result: r2, facts: { sessions: sess, open: [], connected: [] } });
  ok(r2.projectUse.inUse === true && r2.projectUse.why === 'used', 'a call that named the project makes it in use', JSON.stringify(r2.projectUse));
}

console.log('\n§2 several folder needs are ONE Home row; a single one keeps its row');
const proj = (name, inUse, ageMs = 3600e3) => {
  const k = M.keptReadingNeeds(noFolder(inUse), iso(60e3), NOW, { hereName: HERE });
  return { domain: 'projects', project: name, needs: k.reasons, needRows: k.rows, keptAt: iso(60e3), lastWriteAt: iso(ageMs), resumes: false };
};
const five = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'].map((n) => proj(n, true));
const needs5 = HM.homeNeeds({ now: NOW, projects: five });
ok(needs5.length === 1 && needs5[0].needId === 'folders' && needs5[0].count === 5, '★ five projects with no folder → ONE row counting 5', needs5.map((n) => n.title));
ok(needs5[0].title === '5 projects have no folder on ' + HERE, 'it says what and where: "5 projects have no folder on ‹computer›"', needs5[0].title);
ok(needs5[0].fix.kind === 'folders' && needs5[0].fix.target.length === 5 && /Set the folders/.test(needs5[0].fix.label), 'one action: Set the folders… (opens the list)');
const needs1 = HM.homeNeeds({ now: NOW, projects: [five[0]] });
ok(needs1.length === 1 && needs1[0].needId === 'folder' && needs1[0].fix.kind === 'fix-next' && !needs1[0].count, 'one project keeps today’s row');
const html = PG.homePageHtml({ pro: false, needs: needs5, cards: HM.homeCards({ now: NOW, projects: five }), sentence: HM.homeSentence({ needsCount: HM.needsCount(needs5) }), snoozed: null, loading: false });
ok(/data-hm-act="folders"/.test(html) && /Needs you[\s\S]{0,200}5/.test(html), 'the page draws the one row with the badge 5');
ok(/Set the folder…/.test(PG.foldersDrawerBody(needs5[0].fix.target)) && (PG.foldersDrawerBody(needs5[0].fix.target).match(/data-hm-fold-project/g) || []).length === 5, 'the drawer lists each project with its own press');

console.log('\n§3 ONE count: header, badge, rail, Agents’ brain card and sidebar ◆ marks from one world');
{
  // 3 idle (no ◆), 4 in use with a folder need, and one Your-brain Health row beside them.
  const world = [
    ...['a1', 'a2', 'a3', 'a4'].map((n) => proj(n, true)),
    ...['i1', 'i2', 'i3'].map((n) => proj(n, false, 90 * 86400e3)),
  ];
  const domains = [{ slug: 'notes', displayName: 'Notes', pageCount: 10, health: { scannedAt: iso(3600e3), choices: 1, free: 0, stale: false } }];
  const all = { now: NOW, projects: world, domains };
  const needs = HM.homeNeeds(all);
  const header = HM.homeSentence({ needsCount: HM.needsCount(needs) });
  const page = PG.homePageHtml({ pro: false, needs, cards: HM.homeCards(all), sentence: header, snoozed: null, loading: false });
  const badge = (page.match(/Needs you <span class="kit-count[^>]*>(?:<span[^>]*><\/span>)?(\d+)/) || [])[1];
  // The sidebar's mark is needsItems over each project's own reading (memory.js prjSidebarMark).
  const readings = { a1: noFolder(true), a2: noFolder(true), a3: noFolder(true), a4: noFolder(true), i1: noFolder(false), i2: noFolder(false), i3: noFolder(false) };
  const sidebar = Object.values(readings).reduce((n, d) => n + M.needsItems(d, { pro: false, machineWord: 'computer' }).length, 0);
  const cardSum = world.reduce((n, p) => n + HM.projectNeedRows(p, null).length, 0);
  const rail = HM.needsCount(HM.applySnooze(needs, { now: NOW }).active);
  ok(needs.length === 2 && needs.filter((n) => n.needId === 'folders').length === 1, 'the world: ONE grouped folder row + the Health row', needs.map((n) => n.title));
  ok(HM.needsCount(needs) === 5 && /5 things need you/.test(header), 'header: 5 things need you', header);
  ok(badge === '5', 'the Needs-you badge says 5', badge);
  ok(rail === 5, 'the rail’s Home mark says 5', rail);
  ok(sidebar === 4 && cardSum === 4 && sidebar + needs.filter((n) => n.brain === 'you').length === 5, 'the sidebar’s ◆ marks and the Agents’ brain card both say 4 (+ 1 Health = 5)', [sidebar, cardSum]);
  ok(['i1', 'i2', 'i3'].every((n) => M.needsItems(readings[n], { pro: false, machineWord: 'computer' }).length === 0), 'idle projects: no ◆ on the sidebar');
}

console.log('\n§4 one name per save');
{
  const s = { label: 'Claude Code', harnessId: 'claude-code', rowId: 'claude-desktop' };
  ok(M.saveWho(s) === 'Claude Code' && M.saveWho({ ...s, rowId: 'claude-code' }) === 'Claude Code', '★ a save is named by the harness that wrote it, whichever row it is credited to');
  ok(M.savePlace(s) === 'Claude app · Code tab' && M.savePlace({ ...s, rowId: 'claude-code' }) === '', 'the Claude app’s Code tab is a PLACE said after the name, only for a save credited to it');
}

console.log(`\n${fail ? '✗' : '✓'} test-needs-one-count: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
// scripts/test-needs-one-count.js — v4.14.2: the folder need follows the
// project's use; several folder needs are ONE Home row; ONE count on every
// surface; a harness used on another project keeps its row; one name per save.
// Offline, synthetic names only.

import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cur-onecount-')));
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
// v4.17.0 (package P1, A8): RETIRED BY NAME 'one action: Set the folders… (opens the list)' — the one action is a door into Setup › Agents' brain.
ok(needs5[0].fix.kind === 'door' && needs5[0].fix.target.length === 5 && needs5[0].fix.label === 'Fix in Setup' && needs5[0].fix.door.section === 'agents-brain', 'one action: Fix in Setup (Setup › Agents’ brain lists each project)');
const needs1 = HM.homeNeeds({ now: NOW, projects: [five[0]] });
ok(needs1.length === 1 && needs1[0].needId === 'folder' && needs1[0].fix.kind === 'door' && needs1[0].fix.door.flow === 'folder' && !needs1[0].count, 'one project keeps its own row, its door at that project’s folder');
const html = PG.homePageHtml({ pro: false, needs: needs5, cards: HM.homeCards({ now: NOW, projects: five }), sentence: HM.homeSentence({ needsCount: HM.needsCount(needs5) }), snoozed: null, loading: false });
ok((html.match(/<button(?![^>]*class="kit-mk-door")[^>]*data-setup-door=/g) || []).length === 1 && /Needs you[\s\S]{0,200}5/.test(html), 'the page draws the one row with the badge 5 and ONE door');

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

console.log('\n§5 through the real route: added-here proves nothing about a project; a harness used elsewhere keeps its row; the summary path carries needId');
{
  const { writeFileSync, appendFileSync } = await import('node:fs');
  const DOM = path.join(TMP, 'domains');
  mkdirSync(path.join(DOM, 'projects', 'state'), { recursive: true });
  writeFileSync(path.join(DOM, 'projects', 'CLAUDE.md'), '# projects\n');
  const { __setDomainsDirOverride, setSetupTools } = await import('../src/brain/config.js');
  __setDomainsDirOverride(DOM);
  setSetupTools(['opencode']);
  SR.__setSetupHomeOverride(process.env.HOME);
  const { getMcpUsageLogPath } = await import('../src/brain/paths.js');
  const at = (ms) => new Date(Date.now() - ms).toISOString();
  const lines = [
    { ts: at(5000), ev: 'session', sid: 'cccccccccccc', client: 'codex' },
    { ts: at(4000), tool: 'get_project_context', ok: true, sid: 'cccccccccccc', project: 'busy-proj' },
    { ts: at(3000), ev: 'session', sid: 'dddddddddddd', client: 'cursor' },
    { ts: at(2000), tool: 'get_project_context', ok: true, sid: 'dddddddddddd', project: 'elsewhere-proj' },
  ];
  mkdirSync(path.dirname(getMcpUsageLogPath()), { recursive: true });
  appendFileSync(getMcpUsageLogPath(), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const express = (await import('express')).default;
  const app = express(); app.use(express.json()); app.use('/api/setup', SR.default);
  const server = await new Promise((res) => { const sv = app.listen(0, '127.0.0.1', () => res(sv)); });
  const get = (pr) => fetch('http://127.0.0.1:' + server.address().port + '/api/setup/projects/projects/' + pr).then((r) => r.json());
  const idle = await get('idle-proj');
  server.close();
  ok(idle.projectUse && idle.projectUse.inUse === false, '★ a harness ADDED on this computer (opencode) does not make an idle project in use', JSON.stringify(idle.projectUse));
  ok((idle.tools || []).find((t) => t.id === 'opencode') && idle.tools.find((t) => t.id === 'opencode').use.inUse === true, '…while the harness itself still reads in use (added)');
  const cursor = (idle.tools || []).find((t) => t.id === 'cursor');
  ok(cursor && cursor.use.inUse === false, '★ Cursor, used on ANOTHER project, keeps its row on this one, under Set up later (route wiring of usedElsewhere)', (idle.tools || []).map((t) => t.id));
  const rows = await SR.projectNeedsFor('projects', 'busy-proj');
  ok(Array.isArray(rows) && rows.some((r) => r.needId === 'folder'), '★ the needs-summary path carries needId, so grouping fires without a visit', JSON.stringify(rows));
  const none = await SR.projectNeedsFor('projects', 'idle-proj');
  ok(Array.isArray(none) && !none.some((r) => r.needId === 'folder'), 'an idle project has no folder row on the summary path', JSON.stringify(none));
  const merged = HM.mergeNeedsSummary({ domain: 'projects', project: 'x', needs: null, needRows: null }, { domain: 'projects', slug: 'x', checkedAt: iso(0), needs: [{ title: 'This project’s folder is not set on Test Mac.', needId: 'folder' }] });
  ok(merged.needRows[0].needId === 'folder', 'mergeNeedsSummary keeps needId');
}

console.log('\n§6 inside the project page: ONE rule for every surface');
{
  // A harness open now (in use) on an idle, folderless project: nothing needs you anywhere.
  const d = noFolder(false, { ...USED, why: 'open', openNow: true });
  const t = d.tools[0];
  ok(M.needsItems(d, O).length === 0, 'needsItems: 0');
  ok(M.harnessState(t, d, O).kind !== 'needs-you', '★ harnessState is not needs-you', M.harnessState(t, d, O));
  ok(M.harnessPicks(d, O).every((p) => (p.state ? p.state.kind : p.kind) !== 'needs-you'), 'harnessPicks: none needs you');
  ok(!/need a step|needs a step/.test(M.connectStateLine(d, O).line), 'connectStateLine does not say "needs a step"', M.connectStateLine(d, O));
  ok(!Object.values(M.hereCell(t, d)).includes('needs-you'), 'hereCell has no needs-you pip', M.hereCell(t, d));
  // The same project in use: all of them say it.
  const u = { ...noFolder(true), assignedTools: ['codex'] };   // v4.18.0 (P5): on this project (assigned), never saved yet
  ok(M.harnessState(u.tools[0], u, O).kind === 'needs-you' && M.needsItems(u, O).length === 1, 'in use: harnessState and needsItems both need you');
  // No projectUse (a reading kept by v4.14.1): the per-harness rule, as before.
  const old = noFolder(true, IDLE); delete old.projectUse;
  ok(folderItems(old).length === 0, '★ no projectUse: the folder follows its harnesses (all idle → Set up later)');
  const old2 = noFolder(true, USED); delete old2.projectUse;
  ok(folderItems(old2).length === 1, 'no projectUse, a harness in use → a need');
}

console.log('\n§7 v4.15.0: the lane says the harness (CC, not CA); the Connect line is true; rows and drawer follow the folder rule');
{
  // A Claude Code save credited to the Claude app's Code tab: the lane, dot and card are ONE identity.
  const R = { ok: true, now: iso(0), window: { days: 7, from: iso(7 * 86400e3) }, totals: { windowSaves: 2 }, saves: [
    { at: iso(3600e3), machine: 'mac-a', harnessId: 'claude-code', rowId: 'claude-desktop', label: 'Claude Code', headline: 'Map filters done' },
    { at: iso(7200e3), machine: 'mac-a', harnessId: 'claude-code', rowId: null, label: 'Claude Code', headline: 'Lint rules' },
  ] };
  for (const pro of [false, true]) {
    const tl = M.handoffsTimeline(R, { pro, now: NOW, machineName: (x) => x, isHere: () => false });
    ok(tl.saves.length >= 1 && tl.saves.every((x) => x.harness === 'CC' && x.harnessName === 'Claude Code'), '★ ' + (pro ? 'Pro' : 'Simple') + ': every dot is "CC" · Claude Code, never "CA" (one harness identity, as on the card)', tl.saves.map((x) => [x.harness, x.harnessName]));
    ok(tl.lanes.every((l) => !/Claude ap/.test(l.sub || '') && !/Claude ap/.test(l.name || '')), '…and no lane is named or sub-lined "Claude ap…"', tl.lanes);
  }
  const pro = M.handoffsTimeline(R, { pro: true, now: NOW, machineName: (x) => x, isHere: () => false });
  ok(pro.lanes.some((l) => l.sub === 'Claude Code · Code tab'), 'Pro: the place is said short after the name ("Claude Code · Code tab"), where the lane has room', pro.lanes);
  ok(M.CLAUDE_APP_PLACE === 'Claude app · Code tab' && M.savePlace({ rowId: 'claude-desktop' }) === M.CLAUDE_APP_PLACE, 'the drawer still says the full place');
}
{
  // A connected harness whose only step left is the folder, on a project not in use here.
  const idle = noFolder(false, IDLE); const t = idle.tools[0];
  const line = M.connectStateLine(idle, O).line;
  ok(!/None set up/.test(line) && /connected/.test(line) && /folder/.test(line), '★ LOW 1: the Connect line does not say "None set up" for a harness that is connected and waits only for the folder', line);
  const none = { ok: true, repo: null, tools: [{ id: 'codex', label: 'Codex', use: IDLE, saved: { state: 'none' }, bridge: { state: 'none' }, block: { state: 'wait' }, skills: { state: 'none' }, reads: ['AGENTS.md'] }], toFix: [], counts: {}, repoCandidates: [], otherCopies: [], projectUse: { inUse: false, why: null } };
  ok(/None set up|not set up/.test(M.connectStateLine(none, O).line), 'a harness that is NOT connected still reads "None set up" (the line is true both ways)', M.connectStateLine(none, O).line);
  // LOW 2: the row and the drawer ask the same function the pick and the grid ask.
  const row = M.harnessRow(t, idle, O);
  ok(row.kind === 'off' && row.idleFolder === true, '★ LOW 2: the harness row is off (not needs-you) when its only step is an idle project’s folder', { kind: row.kind, idleFolder: row.idleFolder });
  ok(M.harnessState(t, idle, O).kind === 'off' && M.harnessState(t, idle, O).word === 'Folder not set', '…and the pick says the same');
  const dr = M.harnessDrawerModel(t, idle, O);
  const kinds = dr.groups.flatMap((g) => g.rows.map((r) => r.kind));
  ok(dr.kind === 'off' && !kinds.includes('needs-you') && dr.rail.every((x) => x.state !== 'now'), '★ LOW 2: the drawer says no "Needs you" where the pick says off (marker, lines and rail agree)', { kind: dr.kind, kinds, rail: dr.rail.map((x) => x.state) });
  const used = { ...noFolder(true), assignedTools: ['codex'] }; const ut = used.tools[0];
  const urow = M.harnessRow(ut, used, O);
  const udr = M.harnessDrawerModel(ut, used, O);
  ok(urow.kind === 'needs-you' && udr.kind === 'needs-you' && udr.groups.flatMap((g) => g.rows.map((r) => r.kind)).includes('needs-you') && udr.rail.some((x) => x.state === 'now'), 'control: in use, the same harness is Needs you in the row AND the drawer (the rule only silences an idle project)');
}

// Wiring with no seam (home.js needs the DOM): every rail-count call uses needsCount.
{
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  const calls = src.match(/setHomeNeedsCount\(.*\)/g) || [];
  // v4.17.1 (package UI, A31): the rail's Home count is homeLevels' `badge` (red + amber), which
  // is needsCount over those rows (a grouped row counts its N) — pinned by behaviour below.
  ok(calls.length >= 2 && calls.every((c) => /\.badge\b/.test(c)), 'the rail’s Home count is always homeLevels(…).badge', calls);
  const lv = HM.homeLevels([{ key: 'g', brain: 'backup', count: 3, title: 'grouped', fix: { kind: 'backup' } }, { key: 'b', brain: 'backup', title: 'one', fix: { kind: 'backup' } }], { known: true, items: [], count: 0 });
  ok(lv.badge === 4 && lv.badge === HM.needsCount(lv.red) + HM.needsCount(lv.amber), '…and that badge is needsCount over red + amber: a grouped row counts its N', lv.badge);
}

console.log(`\n${fail ? '✗' : '✓'} test-needs-one-count: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

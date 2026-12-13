#!/usr/bin/env node
/**
 * test-doors-agents.js — v4.17.0 (package P1, owner A8 "pages show, Setup
 * does"; storyboard s01–s08; contract §5 P1/P2). Agents' brain, Home and the
 * menu bar keep every NEED visible and hand the DOING to Setup through ONE
 * door per need, "Fix in Setup", plus "Setup for this project" in the project
 * header. Renders the REAL page modules (views/projects/page.js, views/home/
 * page.js, desktop/lib/tray-menu.js) over the 17 recorded setup payloads and
 * the v2 Setup overview fixtures, and asserts:
 *
 *   §1 the project header: ONE action, the door "Setup for this project", its
 *      target valid; no "Connect an agent harness", no ··· menu, in both layouts;
 *   §2 every needs-you fix is either a door with a VALID target at the flow
 *      that fixes its class, or a run that stays (Back up now, Check again,
 *      What they read's own choices) — never a setup press on the page;
 *   §3 never two doors to one target on one screen (Handoffs, Agent harnesses,
 *      Home), over every payload;
 *   §4 Agent harnesses: Simple = the grid, Pro = the table INSTEAD; ONE Check
 *      again; no add menu, no Copy the instructions; the drawers read-only;
 *   §5 Home: no Setup chip; a not-ready required Setup section is a Needs-you
 *      row with ONE door (and counts in the rail's Home number); Agents'
 *      brain and Backup sections are not repeated; ONE Back up now;
 *   §6 the menu bar: a collision notice gets ONE "Fix in Setup" when the shell
 *      hands `onOpenSetup`, none otherwise; the tray's target is valid.
 *
 * Mutation-proven (see the release report): the old Connect button left in
 * the header, every door aimed at one target (two doors for one need), a door
 * with an invalid section — each turns this suite red.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const DR = await import('../src/public/next/views/projects/doors.js');
const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const TM = await import('../desktop/lib/tray-menu.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n' + t);
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Every door on a screen: its target (parsed) and its words. */
const doorsOf = (html) => [...String(html).matchAll(/<button[^>]*data-setup-door="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)]
  .map((x) => ({ target: JSON.parse(unesc(x[1])), raw: unesc(x[1]), words: x[2].replace(/<[^>]+>/g, '').trim() }));
const FX = join(ROOT, 'scripts', 'fixtures', 'agents-setup');
const PAYLOADS = readdirSync(FX).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f.replace(/\.json$/, ''), data: JSON.parse(readFileSync(join(FX, f), 'utf8')) }));
const V2 = (n) => JSON.parse(readFileSync(join(ROOT, 'scripts', 'fixtures', 'setup-api', 'v2', n + '.json'), 'utf8'));
const MW = { machineWord: 'computer' };
const D0 = 'early-computing';
const P0 = 'exhibit-site';

/** The page's needs-you items, as memory.js prjNeeds hands them: each fix through needFix. */
function pageNeeds(data) {
  return M.needsItems(data, { ...MW, pro: false }).map((it) => {
    const m = /^fix:(\d+)$/.exec(String(it.id || ''));
    const f = m ? (data.toFix || []).filter(Boolean)[Number(m[1])] : null;
    const t = it.tool ? (data.tools || []).find((x) => x && x.id === it.tool) : null;
    const word = f ? M.reasonWordOfItem(f) : t ? M.harnessState(t, data).word : null;
    const cls = DR.classOfNeed(it, word);
    return { ...it, cls, fix: DR.needFix(it, D0, P0, cls) };
  });
}
const page = (pro, tab, panelHtml, needs) => P.renderProjectsPage({ pro, tab, title: P0, domain: D0, project: P0, sentence: 'Claude Code can continue.', needs: needs || 0, counts: { harnesses: 2 }, panelHtml, quietPath: 'x' });

section('§1 the project header — ONE door, "Setup for this project", always');
for (const pro of [false, true]) {
  for (const tab of ['now', 'agents', 'kit']) {
    const h = page(pro, tab, '<p>x</p>', 2);
    const head = h.slice(0, h.indexOf('data-kit-tabs="prj"'));
    const doors = doorsOf(head);
    ok(doors.length === 1 && doors[0].words === DR.SETUP_FOR_PROJECT && DR.validTarget(doors[0].target) && doors[0].target.item === 'project:' + D0 + '/' + P0,
      (pro ? 'Pro' : 'Simple') + ' ' + tab + ': the header holds ONE door, "Setup for this project", at this project', JSON.stringify(doors));
    ok(!/Connect an agent harness|id="prj-connect"|id="prj-more"|data-prj-act="connect"/.test(h), (pro ? 'Pro' : 'Simple') + ' ' + tab + ': no "Connect an agent harness", no ··· menu');
    ok(!/prj-needs-line/.test(head), (pro ? 'Pro' : 'Simple') + ' ' + tab + ': the header says no second ◆ count (the tab says it)');
  }
}

section('§2 every needs-you fix is a door at its flow, or a run that stays');
{
  const SETUP_PRESS = /data-setup-act="(copy-block|copy-snippet|choose-repo|change-repo|use-repo|settings|download|reveal|remove-tool)"|data-prj-act="(connect|connect-tool|i-use-it|harness-open)"/;
  const KEPT = /data-setup-act="(sync|check)"|data-prj-act="(documents-open|budget-open|tab-kit|reload)"/;
  // v4.17.0 review M1: a need Setup has NO step for keeps its own message to copy.
  const COPY = /data-setup-act="(copy-fix-message|copy-message|copy-marker|copy-command)"/;
  let copies = 0;
  const bad = [];
  let doors = 0;
  const classes = new Set();
  for (const { name, data } of PAYLOADS) {
    const items = pageNeeds(data);
    for (const it of items) {
      const a = it.fix.attrs || {};
      if (a['data-setup-door']) {
        doors++;
        const t = JSON.parse(a['data-setup-door']);
        classes.add(it.cls + '→' + (t.flow || 'item'));
        if (!DR.validTarget(t)) bad.push(name + ': invalid target ' + a['data-setup-door']);
        if (it.fix.label !== DR.FIX_IN_SETUP) bad.push(name + ': a door says "' + it.fix.label + '"');
        const want = ({ folder: 'folder', instructions: 'instructions', 'instructions-old': 'instructions', skills: 'skills', connect: 'connect' })[it.cls];
        if (want && t.flow !== want && !(want === 'skills' && !it.tool)) bad.push(name + ': a ' + it.cls + ' need opens "' + t.flow + '", not "' + want + '"');
      } else if (COPY.test(JSON.stringify(a).replace(/"([^"]+)":"([^"]+)"/g, '$1="$2"'))) {
        copies++;
        if (DR.hasSetupFlow(it.cls)) bad.push(name + ': a ' + it.cls + ' need (Setup has a flow) keeps a copy press instead of its door');
      } else if (!KEPT.test(JSON.stringify(a).replace(/"([^"]+)":"([^"]+)"/g, '$1="$2"'))) bad.push(name + ': a fix that is neither a door nor a run that stays: ' + JSON.stringify(a));
    }
    const html = P.nowPanel({ hasSave: true, needs: items, primary: 'fix', note: null, picks: [], others: [], notices: [], timeline: { words: 'x' } });
    if (SETUP_PRESS.test(html)) bad.push(name + ': Handoffs draws a setup press: ' + (SETUP_PRESS.exec(html) || [''])[0]);
  }
  ok(doors >= 10, 'CONTROL: the 17 payloads carry real setup needs (' + doors + ' doors; classes ' + [...classes].sort().join(', ') + ')');
  ok(copies >= 1, '★ M1: a need Setup has no step for (a save under another name, the project mark) keeps its message to copy — never a dead-end door (' + copies + ')');
  ok(DR.needFix({ fix: { label: 'Copy the fix message', attrs: { 'data-setup-act': 'copy-fix-message' } } }, D0, P0, 'wrong-scope').label === 'Copy the fix message'
    && DR.needFix({ fix: { label: 'Copy', attrs: { 'data-setup-act': 'copy-message' } } }, D0, P0, 'instructions').label === DR.FIX_IN_SETUP,
  '★ M1: wrong-scope keeps "Copy the fix message"; a class Setup has a flow for becomes the door');
  ok(bad.length === 0, 'every fix is a valid "Fix in Setup" at the flow that fixes it, or a run that stays — never a setup press on the page', bad.slice(0, 8).join('\n'));
  ok(DR.needFix({ fix: { label: 'Back up now', attrs: { 'data-setup-act': 'sync' } } }, D0, P0, 'sync-incoming').label === 'Back up now'
    && DR.needFix({ fix: { label: 'Choose documents', attrs: { 'data-prj-act': 'documents-open' } } }, D0, P0, 'other').label === 'Choose documents',
  'Back up now and What they read’s own choices STAY on the page (A8: they are not setup)');
  {
    const sk = DR.projectTarget(D0, P0, 'skills', { harness: 'codex' });
    ok(sk.flow === 'skills' && sk.args.domain === D0 && sk.args.project === P0 && sk.args.harness === 'codex', '★ review m4: a skills door carries its project, so the flow comes back to it (s04 → s04b)', sk);
  }
  ok(!DR.validTarget({ section: 'agent-brain' }) && !DR.validTarget({ section: 'agents-brain', flow: 'install' }) && DR.validTarget(DR.projectTarget(D0, P0, 'skills', { harness: 'codex' })),
    'CONTROL: validTarget refuses an unknown section or flow (contract §3.8 allow-lists)');
}

section('§3 never two doors to one target on one screen');
{
  const dup = [];
  for (const { name, data } of PAYLOADS) {
    const items = pageNeeds(data);
    const now = page(false, 'now', P.nowPanel({ hasSave: true, needs: items, primary: 'fix', note: null, picks: [], others: [], notices: [], timeline: { words: 'x' } }), items.length);
    const seen = new Map();
    for (const d of doorsOf(now)) { if (seen.has(d.raw)) dup.push(name + ' (Handoffs): ' + d.raw); seen.set(d.raw, 1); }
  }
  ok(dup.length === 0, 'Handoffs: one door per need — no two doors aim at the same place, over every payload', dup.slice(0, 6).join('\n'));
}

section('§4 Agent harnesses — Simple the grid, Pro the table instead, read-only drawers');
{
  const faults = [];
  for (const { name, data } of PAYLOADS) {
    for (const pro of [false, true]) {
      const grid = M.harnessGrid(data, { ...MW, pro });
      if (grid) grid.rows = grid.rows.map((r) => ({ ...r, door: DR.projectTarget(D0, P0, 'skills', { harness: r.id }) }));
      const table = M.stepsTableModel(data, { ...MW, pro });
      const files = M.instructionFiles(data).map((f) => ({ name: f.name, kind: f.kind, word: f.word }));
      const h = P.agentsPanel({ pro, state: 'ok', machineWord: 'computer', grid, table, files, filesDoor: DR.projectTarget(D0, P0, 'instructions'),
        pickerHtml: '<button id="mem-setup-add">+ Add an agent harness</button>', customHtml: '<input id="x-custom">', repoHtml: '<button data-setup-act="choose-repo">Set</button>', notices: [] });
      const tag = name + ' ' + (pro ? 'Pro' : 'Simple');
      if (!grid && !table.rows.length) continue;
      if ((h.match(/data-setup-act="check"/g) || []).length !== 1) faults.push(tag + ': Check again ×' + (h.match(/data-setup-act="check"/g) || []).length);
      if (pro && /data-harness="/.test(h)) faults.push(tag + ': Pro draws the grid beside the table');
      if (pro && !/data-part="steps-table"/.test(h)) faults.push(tag + ': Pro has no table');
      if (!pro && grid && /data-part="steps-table"/.test(h)) faults.push(tag + ': Simple draws the table beside the grid');
      if (/mem-setup-add|x-custom|data-setup-act="(copy-block|choose-repo|change-repo)"/.test(h)) faults.push(tag + ': a setup control on the tab');
      const seen = new Map();
      for (const d of doorsOf(h)) { if (seen.has(d.raw)) faults.push(tag + ': two doors to ' + d.raw); seen.set(d.raw, 1); }
    }
  }
  ok(faults.length === 0, 'over every payload: ONE Check again; Simple the grid, Pro the table instead; no add menu, no folder or copy press; no two doors to one place', faults.slice(0, 8).join('\n'));
  const rows = [{ kind: 'needs-you', title: 'Its skills folder', action: { label: 'Get the skills', attrs: { 'data-setup-act': 'download' } } },
    { kind: 'ready', title: 'x', action: { label: 'Show the file', attrs: { 'data-setup-act': 'file-open' } } }];
  const kept = rows.map(P.readOnlyLine);
  ok(!kept[0].action && kept[1].action && kept[1].action.label === 'Show the file', 'a drawer line keeps only a press that reads (Show the file); a setup press leaves');
  const ins = P.instructionsDrawerBody({ pro: false, files: [{ name: 'AGENTS.md', kind: 'needs-you', word: 'old', readers: ['Codex'] }], folder: null, hereName: 'Studio Mac' });
  ok(!/<button/.test(ins) && /Not set on Studio Mac/.test(ins), 'the instructions drawer is read-only and names the computer, never "this Mac"', ins.slice(0, 300));
}

section('§5 Home — no Setup chip; a Setup section that needs you is a Needs-you row with ONE door');
{
  // v4.17.0 owner decision M8 (2026-12-13, s05b): ONE quiet row, never one per section.
  const first = HM.setupNeedRows(V2('overview-first-run'));
  ok(first.length === 1 && first[0].key === 'setup' && /^Setup: 3 steps left$/.test(first[0].title),
    '★ M8 first run: ONE row "Setup: 3 steps left" (Get started, Your brain, Connect), never a row per section', first.map((r) => r.title));
  ok(first[0].fix.kind === 'door' && first[0].fix.label === DR.FIX_IN_SETUP && DR.validTarget(first[0].fix.door) && first[0].fix.door.section === 'get-started' && first[0].fix.door.item === 'api-key',
    'its ONE door opens Setup at the next section (Get started › the API key)', JSON.stringify(first[0].fix.door));
  ok(first[0].quiet === true && /^Not yet · Next: Get started$/.test(first[0].detail), '★ M8: a fresh install (nothing started) reads "Not yet" — never ◆', first[0]);
  ok(HM.setupNeedRows(V2('overview-macmini')).length === 0, 'a computer where only Agents’ brain needs you adds no Setup row (no second door to the project needs)');
  ok(HM.setupNeedRows({ v: 1, sections: [{ id: 'get-started', place: 'main', counted: true, state: 'needs-you' }] }).length === 0, 'a v1 overview adds nothing (never a guess)');
  const needs = HM.homeNeeds({ setup: V2('overview-first-run'), now: Date.now() });
  ok(HM.needsCount(needs) === 0, '★ M8: the quiet row is not counted — the rail’s Home count stays 0 on a fresh install', HM.needsCount(needs));
  // A STARTED section that is not ready: the ONE row is a ◆, counted once.
  const started = JSON.parse(JSON.stringify(V2('overview-first-run')));
  for (const sec of started.sections) if (sec.id === 'connect') sec.items = [{ id: 'harness:codex', kind: 'harness', state: 'needs-you' }];
  const sr = HM.setupNeedRows(started);
  ok(sr.length === 1 && sr[0].quiet === false && HM.needsCount(HM.homeNeeds({ setup: started, now: Date.now() })) === 1, '★ M8: a started section that is not ready makes the ONE row a ◆, counted ONCE', sr);
  const html = HP.homePageHtml({ pro: false, needs: HM.applySnooze(needs, {}).active, cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok(!/hm-setup-chip|data-hm-act="setup"|su-home-chip|Setup · \d+ of \d+/.test(html), 'Home draws no Setup chip (the rail is the one door)');
  ok(doorsOf(html).length === 1 && doorsOf(html).every((d) => d.words === DR.FIX_IN_SETUP) && /data-need="setup"[^>]*>|data-state="off"/.test(html), 'Home draws exactly ONE door, "Fix in Setup", on a quiet (off) row');
  // ONE Back up now: a Backup need row holds it; the status chip then says the fact only.
  const sync = { configured: true, lastSync: new Date(Date.now() - 96 * 3600e3).toISOString(), changesCount: 15, needs: [{ id: 'stale-changes', count: 15, days: 4 }], needsCount: 1 };
  const bn = HM.applySnooze(HM.homeNeeds({ sync, now: Date.now() }), {}).active;
  const hb = HP.homePageHtml({ pro: false, needs: bn, chip: HM.backupChip(sync), cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok((hb.match(/>Back up now</g) || []).length === 1, 'ONE "Back up now" on Home when a Backup need is listed (SIMPLIFY #5)', (hb.match(/>Back up now</g) || []).length);
  const calm = HP.homePageHtml({ pro: false, needs: [], chip: HM.backupChip({ ...sync, needs: [], needsCount: 0 }), cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok((calm.match(/>Back up now</g) || []).length === 1, '…and with no need row, the status line keeps its ONE "Back up now"');
  // A project need: the door is at that project, at its flow.
  const proj = { domain: D0, project: P0, keptAt: new Date().toISOString(), lastWriteAt: new Date().toISOString(), needs: ['Codex · No skills'],
    needRows: [{ title: 'Codex · No skills', tool: 'codex', use: '' }] };
  const pn = HM.homeNeeds({ projects: [proj], now: Date.now() });
  ok(pn.length === 1 && pn[0].fix.kind === 'door' && pn[0].fix.door.flow === 'skills' && pn[0].fix.door.args.harness === 'codex' && pn[0].fix.door.item === 'project:' + D0 + '/' + P0,
    'a project’s need on Home: ONE door at that project’s Skills flow for that harness', JSON.stringify(pn[0] && pn[0].fix));
  const old = HM.homeNeeds({ projects: [{ ...proj, needs: ['Codex · Skills old'], needRows: [{ title: 'Codex · Skills old', tool: 'codex', use: '' }] }], now: Date.now() });
  ok(old.length === 0, 'A9: an older skill is never a need on Home (projectMark’s rule)');
  const idle = HM.homeNeeds({ projects: [{ ...proj, inUse: false, needs: ['This project’s folder is not set on Studio Mac.'], needRows: [{ title: 'This project’s folder is not set on Studio Mac.', needId: 'folder', use: '' }] }], now: Date.now() });
  ok(idle.length === 0, 'a project not in use here: its folder is not a need (projectMark’s v4.14.2 rule)');
  const fresh = HM.homeNeeds({ projects: [{ ...proj, savedAnywhere: false }], now: Date.now() });
  ok(fresh.length === 0, 'a project never saved anywhere is "waiting for its first handoff" — no ◆ row on Home, as the sidebar shows ○ (projectMark)');
}

section('§6 the menu bar — a notice whose cure is a setup gets ONE "Fix in Setup"');
{
  // v4.17.0 review M1: the collision notice's cure is a message (save under
  // your own name), which Setup has no step for — the REAL model gives it no door.
  const TMOD = await import('../desktop/lib/tray-model.js');
  const real = TMOD.buildTrayModel({ ok: true, projects: [], streams: [] });
  ok(Array.isArray(real.notices) ? real.notices.every((n) => !n.setupTarget) : true, 'the real tray model names no Setup target for any notice');
  const TSRC = readFileSync(join(ROOT, 'desktop', 'lib', 'tray-model.js'), 'utf8');
  ok(/setupTarget: null,/.test(TSRC.slice(TSRC.indexOf('function collisionNotice'), TSRC.indexOf('function collisionNotices'))), '★ M1: the collision notice carries no "Fix in Setup" (no dead end)');
  const model = { rows: [], notices: [{ kind: 'collision', domain: D0, project: P0, scope: 'main', route: D0 + '/' + P0, text: 'Two harnesses save as main', setupTarget: { section: 'agents-brain', item: 'project:' + D0 + '/' + P0 } }] };
  const calls = [];
  const tpl = TM.buildTrayMenuTemplate(model, { onOpenScope: () => {}, onOpenMemory: () => {}, onOpenApp: () => {}, onOpenSettings: () => {}, onRowAction: () => {}, onOpenSetup: (t) => calls.push(t) });
  const doors = tpl.filter((x) => x && typeof x.label === 'string' && x.label.trim() === TM.FIX_IN_SETUP);
  ok(doors.length === 1 && doors[0].enabled === true, 'ONE "Fix in Setup" under the collision notice');
  doors[0].click();
  ok(calls.length === 1 && DR.validTarget(calls[0]) && calls[0].item === 'project:' + D0 + '/' + P0, 'its press hands the shell a valid Setup target', JSON.stringify(calls));
  const noShell = TM.buildTrayMenuTemplate(model, { onOpenScope: () => {}, onOpenMemory: () => {}, onOpenApp: () => {}, onOpenSettings: () => {}, onRowAction: () => {} });
  ok(!noShell.some((x) => x && typeof x.label === 'string' && x.label.trim() === TM.FIX_IN_SETUP), 'a shell that cannot open Setup draws no door (never a dead item)');
  const main = readFileSync(join(ROOT, 'desktop', 'main.js'), 'utf8');
  ok(/onOpenSetup: openSetupInApp/.test(main) && /openPath: async \(absPath\)/.test(main), 'desktop/main.js hands the tray its Setup door and registers the openPath hook (desktop-host.js)');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

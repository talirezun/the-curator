#!/usr/bin/env node
/**
 * test-state-doors.js — OFFLINE. v4.19.1 (owner rule F47): every notice that
 * something must be set, updated or fixed is pressable and opens Setup exactly
 * at that fix. Renders the REAL views, Simple and Pro, over the recorded setup
 * payloads, and reads every state a person sees:
 *   §1 the closed list (views/projects/doors.js FIX_WORDS): each word leads to a
 *      valid Setup target at the right step and the right agent; plain facts to none;
 *   §2 on Agents' brain, Home, Agent harnesses, the drawers and Backup no state
 *      word of the list stands without its press, and no row holds a button for
 *      the press its state already is;
 *   §3 the control itself: a real <button>, named by state, subject and
 *      destination, a stable id, never inside another control;
 *   §4 F36: one word for an agent without its own settings entry, everywhere.
 * The word of a Home needs row, a files row or a pick counts as pressable only
 * through its own control or its row's one button.
 * Proven by mutation (NAV.md): the door taken out of gridCell, stepsCell,
 * readsSectionHtml (files and skills rows), the Home card; the action chip drawn as the bare state; a word taken out of the list.
 */
import './test-helpers/format-globals.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';
import { isControl } from './test-helpers/screen-controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = '../src/public/next/';
const M = await import(N + 'views/projects/model.js');
const P = await import(N + 'views/projects/page.js');
const D = await import(N + 'views/projects/doors.js');
const AH = await import(N + 'views/projects/agents-here.js');
const L = await import(N + 'views/setup/left.js');
const ST = await import(N + 'shared/status.js');
const HM = await import(N + 'views/home/model.js');
const HP = await import(N + 'views/home/page.js');
const BP = await import(N + 'views/sync/page.js');
const CP = await import(N + 'views/chat/page.js');
const CM = await import(N + 'views/chat/model.js');
const { drawerContent } = await import(N + 'shared/drawer.js');
const { setupTarget } = await import(N + 'views/setup/target.js');

let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200))); } };
const section = (t) => console.log('\n' + t);
const clone = (x) => JSON.parse(JSON.stringify(x));

section('§1 the closed list: a word with a fix leads to it, a plain fact nowhere');
const SUB = { domain: 'work', project: 'p', harness: 'codex' };
const want = [['Folder not set', {}, 'folder', 'project:work/p'], ['No instructions', {}, 'instructions', 'project:work/p'], ['old', {}, 'instructions', 'project:work/p'],
  ['No skills', {}, 'skills', 'harness:codex'], ['1 of 2 skills', {}, 'skills', 'harness:codex'], ['Update available', { part: 'skills' }, 'skills', 'harness:codex'],
  ['Update available · still works', { part: 'instructions' }, 'instructions', 'project:work/p'], ['Not connected', {}, 'harness', 'harness:codex'], ['Lost its connection', {}, 'harness', 'harness:codex'],
  ['Set up later · No skills', {}, 'skills', 'harness:codex'], ['Not set up', { part: 'connect' }, 'harness', 'harness:codex'], ['Not connected in the terminal', {}, null, 'harness:codex']];
for (const [w, x, flow, item] of want) {
  const t = D.stateFix(w, { ...SUB, ...x });
  const s = setupTarget(t);
  ok(t && D.validTarget(t) && s.valid && s.flow === flow && s.item === item, '"' + w + '" → ' + item + (flow ? ' › ' + flow : ''), t);
}
for (const w of ['Can continue', 'Ready', 'Ready to start', 'Not checked here', 'Connected · entry not found', 'Not backed up yet', 'Saves under another name', 'Wrong project', 'Can’t be seen from here', 'Not on this project', 'in use now', 'Up to date', 'Changed', 'Unknown']) ok(D.stateFix(w, { ...SUB, part: 'skills' }) === null, 'plain fact: "' + w + '"');
ok(D.stateFix('Update available', SUB) === null && D.stateFix('Not connected', { domain: 'work', project: 'p' }) === null, 'a word whose place does not say what it is about has no door (never a guess)');
ok(['Not committed yet', 'Not pushed yet'].every((w) => { const t = D.stateFix(w, SUB); return t && t.item === D.projectItemId(SUB.domain, SUB.project) && !t.left && setupTarget(t).valid && D.stateFix(w, {}) === null; }), '★ “Not committed yet” and “Not pushed yet” lead to the project they stand on, never to a card about others (v4.21.1)');
ok(D.statusTarget('work', 'p', { word: 'Needs you', counted: true, flow: 'team' }).flow === 'team', 'a Team project without its GitHub token leads to that step, not to the instructions');

/** Every state on a screen: an element with a marker shape or a state word, its word, its press, its row. */
const ROW = /^(kit-st-cell|kit-st-end|prj-grid-slot|kit-file|kit-row|hm-row|kit-ho-pick|kit-home-need|hm-need|prj-folder-quiet|kit-drawer-state)$/;
const WORD = /\b(kit-mk-word|kit-st-word|prj-grid-word|kit-file-word)\b/;
function statesOf(html, pro) {
  const out = [];
  const walk = (n, control, row) => {
    if (!n || n.tag === '#text') return;
    const a = n.attrs || {};
    if ('hidden' in a || (!pro && a['data-detail'] === 'pro')) return;
    const cls = String(a.class || '');
    if (cls.split(' ').some((c) => ROW.test(c))) row = n;
    const c = isControl(n) ? n : control;
    if (c === n && control) out.push({ word: 'a control inside a control', nested: true });
    // v4.21.0 (the action chip): a door draws the ACTION ("Set folder", "Update"), never the state's mark or
    // word; the state it stands for is its data-said. It must show actionLabel(word) and name the word aloud.
    if (c === n && 'data-said' in a) {
      const said = String(a['data-said']).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      const shown = textOf(n, { skipPro: !pro }).replace(/\s+/g, ' ').trim();
      const label = ST.actionLabel(said);
      const chip = /\bkit-mk-need-act\b/.test(cls) && a['data-state'] === 'needs-you' && shown === label
        && (label === said || (a['aria-label'] || '').includes('(' + said + ')'));
      out.push({ word: said, control: n, row, chip, shown });
      for (const k of n.children || []) walk(k, c, row);
      return;
    }
    if (WORD.test(cls)) out.push({ word: textOf(n, { skipPro: !pro }).replace(/\s+/g, ' ').trim(), control: c || (n.children || []).find(isControl) || null, row });
    for (const k of n.children || []) walk(k, c, row);
  };
  walk(parseHtml(String(html || '')), null, null);
  return out;
}
const controlsIn = (n, out = []) => { if (n && n.tag !== '#text') { if (isControl(n)) out.push(n); for (const c of n.children || []) controlsIn(c, out); } return out; };
const doorOf = (c) => (c && c.attrs && c.attrs['data-setup-door'] ? c.attrs['data-setup-door'].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '');
let seen = 0; let doors = 0; const words = new Set();
function screen(name, html, pro, x = {}) {
  const dead = []; const twice = []; const bad = [];
  for (const s of statesOf(html, pro)) {
    if (s.nested) { bad.push(s.word); continue; }
    if (s.chip === false) bad.push(s.word + ': a door that is not the action chip (shows "' + s.shown + '")');
    // The part the place names is not known here: a 'part' word counts as having a fix wherever the list says it may.
    const step = D.fixStepOf(s.word, 'x');
    if (!step) continue;
    seen++;
    const door = doorOf(s.control);
    const own = s.control && Object.keys(s.control.attrs).some((k) => /^data-(hm-act|syn-act)$/.test(k));
    if (door) {
      doors++; words.add(s.word.toLowerCase());
      const t = JSON.parse(door);
      if (!D.validTarget(t) || !(t.left === 'commit' || setupTarget(t).valid)) bad.push(s.word + ': ' + door);
      if (!/, open Setup$/.test(s.control.attrs['aria-label'] || '') || !s.control.attrs.id) bad.push(s.word + ': no name or no id');
      const same = controlsIn(s.row).filter((c) => c !== s.control && doorOf(c) && JSON.stringify({ ...JSON.parse(doorOf(c)), keepWork: 0 }) === JSON.stringify({ ...t, keepWork: 0 }) && !/kit-mk-door/.test(c.attrs.class || ''));
      if (same.length) twice.push(s.word);
    } else if (!own && !(x.plain && x.plain(s))) dead.push(s.word);
  }
  ok(!dead.length, name + ': no state with a fix stands without its press', [...new Set(dead)].join(' | '));
  ok(!twice.length && !bad.length, name + ': one press per state, valid, named, with an id, never nested', [...new Set(twice.concat(bad))].join(' | '));
}

section('§2 the real views, Simple and Pro');
const FX = path.join(ROOT, 'scripts/fixtures/agents-setup');
const PAYLOADS = readdirSync(FX).filter((f) => f.endsWith('.json')).sort().map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(path.join(FX, f), 'utf8'))]);
{
  // Older skills (F31's own case) and an agent named only in the Claude app's file, which no payload carries.
  const old = clone(PAYLOADS.find(([n]) => n === 'ready')[1]);
  const t = old.tools.find((x) => x.id !== 'claude-desktop');
  t.skills = { ...(t.skills || {}), state: 'optional', word: 'Update available · still works', older: ['my-curator'], canUpdate: true, have: 'v4.18.0', here: 'v4.19.0' };
  if (t.parts && t.parts.skills) t.parts.skills = { ...t.parts.skills, state: 'optional' };
  if (!t.skillsTarget || !t.skillsTarget.path) t.skillsTarget = { path: '~/.codex/skills' };
  PAYLOADS.push(['older skills', old]);
  const ao = clone(PAYLOADS.find(([n]) => n === 'connection-missing-never-saved')[1]);
  for (const x of ao.tools) if (x.id === 'claude-code') { x.bridge = { state: 'none', word: 'connected in the Claude app only', appOnly: true }; if (x.parts) x.parts.mcp = { ...x.bridge }; }
  PAYLOADS.push(['in the Claude app only', ao]);
}
const { notOnProject } = await import(N + 'views/setup-step.js');
for (const [name, d] of PAYLOADS) {
  const off = (d.tools || []).filter((t) => notOnProject(t, d));
  // A harness that is not on this project: what it lacks is a plain fact here (P5). Its row is found by its id.
  const rowOff = (s) => { const ids = controlsIn(s.row).map((c) => c.attrs['data-kit-row-open'] || ''); return off.some((t) => ids.includes('harness:' + t.id)); };
  for (const pro of [false, true]) {
    const o = { machineWord: 'Mac', pro };
    const mode = pro ? 'Pro' : 'Simple';
    const files = M.instructionFiles(d).map((f) => ({ name: f.name, kind: f.kind, word: f.word, door: D.stateFix(f.word, { domain: d.domain, project: d.project, part: 'instructions' }) }));
    const table = M.stepsTableModel(d, o); const grid = M.harnessGrid(d, o);
    const offNames = new Set(off.map((t) => t.id));
    const onTable = { ...table, rows: table.rows.filter((r) => !offNames.has(r.tool)) };
    const onGrid = grid ? { ...grid, rows: grid.rows.filter((r) => !offNames.has(r.id)) } : grid;
    const agentsHtml = P.agentsPanel({ pro, machineWord: 'Mac', state: 'ok', table: onTable, grid: onGrid, files, skills: M.skillsFolders(d), notices: [] });
    // v4.21.0 (orchestrator decision 1): a harness's skills, instructions or folder fix lives ONLY on the file or
    // folder row of "Instructions and skills" — so a harness state naming that step is plain IF, and only if, that
    // row on the same screen carries the press for the same step.
    const reads = agentsHtml.slice(Math.max(0, agentsHtml.indexOf('id="prj-agents-reads"')));
    const readsSteps = new Set((reads.match(/data-setup-door="[^"]*"/g) || []).map((x) => JSON.parse(x.slice(17, -1).replace(/&quot;/g, '"')).flow));
    if (onTable.rows.length) screen('Agent harnesses · ' + name + ' · ' + mode, agentsHtml, pro,
      // "Last read or save · not yet": nothing to set up, the agent has not read the project yet.
      { plain: (s) => (!!s.row && s.row.attrs['data-label'] === 'Last read or save') || readsSteps.has(D.fixStepOf(s.word, 'x')) });
    screen('Who can continue · ' + name + ' · ' + mode, P.nowPanel({ pro, hasSave: true, notices: [], needs: [], note: { by: 'x', title: 'y', line: '' }, picks: M.harnessPicks(d, o), picksLabel: 'w' }), pro, { plain: rowOff });
    for (const t of (d.tools || []).filter((x) => !offNames.has(x.id))) {
      const st = M.harnessState(t, d, o); const dm = M.harnessDrawerModel(t, d, o);
      screen('Drawer · ' + t.id + ' · ' + name + ' · ' + mode, drawerContent({ title: dm.label, marker: { kind: dm.kind, word: dm.word, door: M.harnessDoor(t, d, st) }, body: '<p>x</p>' }).drawer.headHtml, pro);
    }
  }
}
for (const pro of [false, true]) {
  const mode = pro ? 'Pro' : 'Simple';
  const h = (id, x) => ({ id: 'harness:' + id, kind: 'harness', state: 'ready', title: { simple: id, pro: id }, summary: 's', settingsFile: 'f', skills: 'current', ...x });
  const pj = (id, x) => ({ id: 'project:work/' + id, kind: 'project', state: 'ready', title: { simple: id, pro: id }, folderSet: true, needs: [], ...x });
  const ov = { ok: true, v: 2, sections: [{ id: 'connect', items: [h('codex', { skills: 'older', skillsWord: 'Update available' }), h('antigravity', { skills: 'part', skillsWord: '1 of 2 skills', skillsNeeded: true }), h('opencode', { state: 'off', skills: 'missing' }), h('cursor', { state: 'needs-you', lost: true }),
    h('claude-code', { state: 'off', entry: 'app-only' }), h('claude-desktop', { state: 'needs-you', failed: true })] },
  { id: 'agents-brain', items: [pj('a', { folderSet: false }), pj('b', { needs: [{ cls: 'instructions', tool: 'codex' }] }), pj('c', { needs: [{ cls: 'instructions-old' }] }), pj('d', { teamToken: 'missing' })] }] };
  const left = L.leftModel(ov, {});
  const am = AH.agentsHereModel(left);
  screen('Agents on this computer · ' + mode, AH.agentsHerePage(am, { pro }), pro, { plain: (s) => !pro && controlsIn(s.row).some((c) => /^here:/.test(c.attrs['data-kit-row-open'] || '')) });
  for (const from of [0, 3]) {
    const projects = ['a', 'b', 'c', 'd'].slice(from).map((p) => ({ domain: 'work', project: p, savedAnywhere: true, keptAt: new Date().toISOString(), lastWriteAt: new Date().toISOString(), needs: [], needRows: [] }));
    const cards = HM.homeCards({ projects, left, domains: [] });
    screen('Home cards · ' + mode + (from ? ' · the rest' : ''), HP.homePageHtml({ pro, needs: [], cards, sentence: 'x', flow: null, folder: '' }), pro);
  }
  const tn = HM.homeCards({ projects: [{ domain: 'work', project: 'b', savedAnywhere: true, keptAt: new Date().toISOString(), needs: [], needRows: [] }], taskNeeds: [{ kind: 'tasks', domain: 'work', project: 'b', title: 'b', tasks: [{ id: 'T-007', why: 'merge' }], fix: { target: { domain: 'work', project: 'b', task: 'T-007' } } }] });
  const th = HP.homePageHtml({ pro, needs: [], cards: tn, sentence: 'x', flow: null, folder: '' });
  ok(/class="kit-mk-door kit-mk-need-act" data-state="needs-you"[^>]*data-hm-act="tasks"[^>]*data-hm-task="T-007"/.test(th), 'Home · ' + mode + ': a project whose task waits leads to that task (its fix is not in Setup)');
  const br = BP.backupRowsHtml([{ id: 'connection', icon: 'git', title: 'Connection', opens: true, mark: { kind: 'error', word: 'GitHub token refused' } }, { id: 'x', icon: 'git', title: 'x', mark: { kind: 'off', word: 'Not backed up yet' } }]);
  ok((br.match(/class="kit-mk-door kit-mk-need-act"/g) || []).length === 1 && /data-syn-act="token-open"[^>]*aria-label="GitHub token refused, replace the GitHub token"/.test(br), 'Backup · ' + mode + ': a refused token is the press that replaces it; "Not backed up yet" stays plain');
}
{
  const t = CM.quietLineText({ domainName: 'A', noModel: true });
  const h = CP.quietLineHtml(t);
  ok(/data-setup-door="[^"]*api-key/.test(h) && parseHtml(h) && textOf(parseHtml(h)).replace(/\s+/g, ' ').trim() === t, 'Ask: "add an API key to ask" opens Setup at the API key', h);
  ok(!/<button/.test(CP.quietLineHtml(CM.quietLineText({ domainName: 'A', modelLabel: 'M' }))), '…and with a key the line is plain');
  const q = P.folderQuietHtml({ reason: 'not set on X', detail: '', fix: D.doorFix(D.projectTarget('work', 'p', 'folder')) });
  screen('The folder line', q, false);
}
ok(seen > 100 && doors > 100, 'CONTROL: the screens carry real states (' + seen + ' with a fix, ' + doors + ' doors)');
for (const w of ['folder not set', 'no instructions', 'no skills', 'not connected', 'update available', '1 of 2 skills', 'failed', 'lost its connection', 'not connected in the terminal', 'needs you']) ok([...words].some((x) => x.includes(w)), 'CONTROL: "' + w + '" was met on a real screen');

section('§3 the control');
ok(ST.stateDoor('<i>x</i>', null, { word: 'x' }) === '<i>x</i>', 'no fix → the mark, unchanged');
ok((() => { try { ST.stateDoor('x', { section: 'connect' }, {}); return false; } catch { return true; } })(), 'a door without its word throws (a button nobody can hear)');
ok(/keepWork&quot;:true/.test(ST.stateDoor('x', { section: 'connect' }, { word: 'w' })), 'an unfinished step in an open Setup is kept');
ok(/\.kit-mk-door \{[^}]*border: 1px solid[^}]*cursor: pointer/.test(readFileSync(path.join(ROOT, 'src/public/next/shared/marker.css'), 'utf8')), 'it looks like a control: an edge and a pointer');

{
  const said = (h) => { const m = /data-setup-need="([^"]*)"/.exec(h); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : null; };
  const t = D.projectTarget('work', 'p', 'folder');
  const line = 'The project’s folder is not set on this MacBook';
  const h = drawerContent({ title: 'x', marker: { kind: 'needs-you', word: 'Folder not set', door: t, said: line }, line, body: '<p>x</p>' }).drawer.headHtml;
  ok(said(h) && said(h).title === line && !JSON.parse(/data-setup-door="([^"]*)"/.exec(h)[1].replace(/&quot;/g, '"')).need, '★ a word beside a sentence carries it into Setup (F63), apart from where it leads', h);
  ok(said(ST.stateDoor('x', t, { word: 'w' })) === null && said(ST.stateDoor('x', null, { word: 'w', said: line, attrs: { 'data-x': '1' } })) === null && D.needSaid === ST.needSaid, 'no sentence, or no door into Setup: nothing is carried; one rule for both kinds of door');
  ok(/door: projectTarget\(state\.activeDomain, state\.activeProject, 'folder'\), said: noFolder/.test(readFileSync(path.join(ROOT, 'src/public/next/views/memory.js'), 'utf8')), 'the instructions drawer says it');
}

section('§4 F36: one word for an agent without its own settings entry');
{
  const tool = { id: 'claude-code', label: 'Claude Code', bridge: { state: 'none', word: 'connected in the Claude app only', appOnly: true }, use: { inUse: true, callsHere: true }, saved: { at: new Date().toISOString(), thisMachine: true, scope: 'claude-code' } };
  const d = { domain: 'work', project: 'p', tools: [tool], toFix: [], assignedTools: ['claude-code'] };
  const line = (entry) => L.leftModel({ ok: true, v: 2, sections: [{ id: 'connect', items: [{ id: 'harness:claude-code', title: 'Claude Code', state: 'off', entry }] }] }, {}).agents[0];
  const st = M.harnessState(tool, d);
  ok(line('app-only').word === ST.APP_ONLY_WORD && (st.kind === 'ready' || st.word === ST.APP_ONLY_WORD), 'named only in the Claude app’s file, whoever calls: the same word in Setup and on the project page', { line: line('app-only'), st });
  ok(line('not-found').word === ST.ENTRY_NOT_FOUND_WORD && line('not-found').markKind === 'unknown' && !line('not-found').counted, '…and "Connected · entry not found" whole, with the page’s mark');
  ok(ST.noEntryState({ appOnly: true, calls: true }).word === ST.APP_ONLY_WORD && ST.noEntryState({ calls: true }).word === ST.ENTRY_NOT_FOUND_WORD && ST.noEntryState({}) === null, 'the order is decided once (shared/status.js noEntryState)');
}
console.log('\n' + (fail ? '✗' : '✓') + ' test-state-doors: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

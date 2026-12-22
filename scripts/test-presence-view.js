#!/usr/bin/env node
// scripts/test-presence-view.js — C-4 · C-13 and the one-meaning-per-word
// rule (owner, 2026-12-03; pictures h1, h2, a1), over the CONTRACT's own
// response shapes (scripts/fixtures/presence-v412/).
//
//   §1 "in use now" only from `inUseNow` — never from `inUse`.
//   §2 another computer never shows a setup fact: only what its saves prove.
//   §3 a chat app (C-13) is on Home with its own word, never in the grid.
//   §4 "used" and "saved" are never swapped: every "used" maps to a call
//      here, every "saved" to a save (a dumb cross-check over the text).
//   §5 another computer's NAME is untrusted: escaped everywhere it is drawn.
//
// Offline, DOM-free.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const FX = join(ROOT, 'scripts/fixtures/presence-v412');
const load = (f) => JSON.parse(readFileSync(join(FX, f), 'utf8'));
const PRES = load('presence.json');
const COMPUTERS = load('computers.json');
const NOW = Date.parse(PRES.now);
const text = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ');
const clone = (x) => JSON.parse(JSON.stringify(x));
// ── §1 "in use now" only from inUseNow ─────────────────────────────────────
console.log('\n§1 "in use now" — only from inUseNow');
{
  const m = HM.presenceModel(PRES, { now: NOW });
  ok(m.chips.filter((c) => c.live).map((c) => c.id).join() === 'codex', 'Codex (inUseNow) is the one live chip, and it is first', m.chips.map((c) => c.id + ':' + c.live));
  const p2 = clone(PRES);
  p2.here.forEach((x) => { x.inUseNow = false; x.inUse = true; });
  ok(!HM.presenceModel(p2, { now: NOW }).chips.some((c) => c.live), 'in use (14 days) but no call within 10 min → never "in use now"');
  const p3 = clone(PRES);
  p3.here.find((x) => x.id === 'claude-desktop').inUseNow = true;
  ok(!HM.presenceModel(p3, { now: NOW }).chips.find((c) => c.id === 'claude-desktop').live, 'a chat app is never drawn "in use now" (C-13: its own word)');
  // the grid: live from use.inUseNow only
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  for (const t of data.tools) t.use = { inUse: true, why: 'used', inUseNow: false, lastUsedAt: '2026-12-04T08:00:00.000Z', lastSavedAt: null };
  const g0 = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(g0.rows.every((r) => !r.cells.here.live) && !/in use now/.test(text(P.harnessGridHtml(g0))), 'grid: in use but not now → "used …", never "in use now"');
  data.tools[0].use.inUseNow = true;
  const g1 = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(g1.rows.filter((r) => r.cells.here.live).length === 1 && (text(P.harnessGridHtml(g1)).match(/in use now/g) || []).length === 1, 'grid: inUseNow → exactly one "in use now"');
  ok(/data-state="waiting"[^>]*data-live="1"/.test(P.harnessGridHtml(g1)), 'it is the kit\'s NEUTRAL mark (waiting kind), never a brain accent or amber');
}

// ── §2 another computer: saves only ────────────────────────────────────────
console.log('\n§2 another computer says only what its saves prove');
{
  const o = HM.presenceModel(PRES, { now: NOW }).others.find((x) => x.name === 'MacBook Pro');
  ok(o && o.saves.length === 1 && o.saves[0].label === 'Claude Code' && !('live' in o.saves[0]) && !('state' in o.saves[0]), 'the MacBook Pro: its one save, and no state "now"', o);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  const otherCells = g.rows.map((r) => r.cells.c0).filter(Boolean);
  ok(otherCells.length && otherCells.every((c) => (c.text === 'Can continue' && /^saved /.test(c.quiet)) || (c.text === 'no save from there yet' && c.quiet === '')),
    'grid: another computer\'s cell is "Can continue" and when it saved, or "no save from there yet" (v4.19.0 §10)', otherCells);
  ok(/For other computers we only know what they saved — not their setup\./.test(text(P.harnessGridHtml(g))), 'grid: the honesty line under it');
}

// ── §3 the chat app ───────────────────────────────────────────────────────
console.log('\n§3 a chat app: on Home with its own word, never in the grid');
{
  const ca = HM.presenceModel(PRES, { now: NOW }).chips.filter((c) => c.id === 'claude-desktop');
  ok(ca.length === 1 && ca[0].state === 'chat' && !ca[0].task, 'the Claude app’s chat is one row of its own kind, never an agent on a task', ca);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  data.tools.push({ id: 'claude-desktop', label: 'Claude app', kind: 'chat-app', use: { inUse: true, why: 'used', inUseNow: true } });
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(!g.rows.some((r) => r.id === 'claude-desktop') && !/Claude app/.test(text(P.harnessGridHtml(g))), 'the grid never lists the Claude app (C-13)');
}

// ── §4 used / saved never swapped ─────────────────────────────────────────
console.log('\n§4 "used" means a call, "saved" a save — never swapped');
{
  ok(M.useWords({ lastUsedAt: null, lastSavedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('saved') && M.useWords({ lastUsedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('used'),
    'the grid\'s quiet word: a call says "used", only a save says "saved"');
}

// ── §5 untrusted names ────────────────────────────────────────────────────
console.log('\n§5 another computer\'s name is escaped everywhere');
{
  const evil = '<img src=x onerror=alert(1)>';
  const c = clone(COMPUTERS);
  c.others[0].name = evil;
  const names = M.computerNameMap(c);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW, names });
  const gh = P.harnessGridHtml(g);
  ok(!/<img/.test(gh), 'the grid escapes a computer name');
  // v4.13.0 (P3): the sessions rows are retired (N-10); the timeline and its drawers draw the same untrusted text.
  const resp = { ok: true, now: PRES.now, window: { days: 7, from: new Date(NOW - 7 * 86400e3).toISOString() }, totals: { saves: 1 }, partial: false,
    saves: [{ at: new Date(NOW - 3600e3).toISOString(), stream: evil, machine: 'sams-macbook-pro-a1b2c3', harnessId: 'x', label: evil, headline: evil, bytes: 1, kept: 'headline' }],
    streams: [{ stream: evil, machine: 'sams-macbook-pro-a1b2c3', harnessId: 'x', label: evil, latestAt: new Date(NOW - 40 * 86400e3).toISOString(), headline: evil, saves: 1, role: 'older' }] };
  const mn = (x) => (M.computerOfMachine(x, names) || { name: x }).name;
  let sh = '';
  for (const pro of [false, true]) {
    const t = M.handoffsTimeline(resp, { pro, now: NOW, machineName: mn, isHere: () => false });
    sh += P.relayFigure(t, 820) + P.olderDrawerBody(M.olderHandoffsModel(resp, { pro, machineName: mn }))
      + P.saveDrawerBody(M.saveDrawerModel(resp.saves[0], resp.saves, null, { machineName: mn }));
  }
  ok(!/<img/.test(sh) && sh.includes('&lt;img src=x onerror=alert(1)&gt;'), 'the timeline, Older handoffs and a save\'s drawer escape a headline, a harness and a computer name (Simple and Pro)');
}

// ── §5b G13: Pro never shows a harness id under a session's title ──────────
console.log('\n§5b G13 — no harness id under a title');
{
  const rows = [{ id: 'a', title: 'Gallery map', scope: 'claude-code', harnessId: 'claude-code', harness: 'Claude Code', computer: 'Mac mini', savedAt: new Date().toISOString(), saves: 3 },
    { id: 'b', title: 'Labels', scope: 'main', harnessId: 'antigravity', harness: 'Antigravity', computer: 'Mac mini', savedAt: new Date().toISOString(), saves: 1 }];
  // RETIRED BY NAME (v4.13.0, N-9/N-10): 'a session named for its harness
  // shows no id; another name is glossed' (sessionsHtml) and 'the definition
  // line is visible under Recent sessions' — the sessions table and its
  // definition are gone; the timeline's legend defines a save and a handoff.
  // Re-pinned on Older handoffs (Pro), the one list that names streams:
  void rows;
  const resp = { ok: true, now: new Date().toISOString(), window: { days: 7, from: new Date(Date.now() - 7 * 86400e3).toISOString() }, saves: [], partial: false,
    streams: [{ stream: 'claude-code', machine: 'm', harnessId: 'claude-code', label: 'Claude Code', latestAt: new Date(Date.now() - 9 * 86400e3).toISOString(), headline: 'Gallery map', saves: 3, role: 'older' },
      { stream: 'main', machine: 'm', harnessId: 'antigravity', label: 'Antigravity', latestAt: new Date(Date.now() - 9 * 86400e3).toISOString(), headline: 'Labels', saves: 1, role: 'older' }] };
  const pro = textOf(parseHtml(P.olderDrawerBody(M.olderHandoffsModel(resp, { pro: true }))));
  ok(!/claude-code|antigravity/.test(pro) && /saved under the name “main”/.test(pro) && (pro.match(/saved under the name/g) || []).length === 1,
    'a handoff saved under its harness\'s own name shows no id; another name is glossed (Pro, Older handoffs)', pro);
  // RETIRED BY NAME (pa-front polish 10, pa-int): 'the timeline\'s legend defines a save and a handoff (both modes draw it)' read the legend
  // under the figure; the legend now lives in the timeline's ⓘ (explainer context.overview). Re-pointed: both modes draw that ⓘ and it defines both.
  const { EXPLAINERS } = await import('../src/public/next/shared/explainers.js');
  const xp = EXPLAINERS['context.overview'];
  const xpText = xp.lead + ' ' + xp.points.map((q) => q.text).join(' ');
  ok(/A save writes a computer.s latest handoff/.test(xpText) && /handoff/.test(xpText), 'the timeline\'s ⓘ defines a save and a handoff', xpText);
  const mdl = M.handoffsTimeline(resp, {});
  for (const pro of [false, true]) {
    const h = textOf(parseHtml(P.timelineHtml({ model: mdl, days: 7 }, pro)));
    ok(/About the saves timeline/.test(h) || /prj-relay-info/.test(P.timelineHtml({ model: mdl, days: 7 }, pro)), 'the ⓘ that carries the definition is drawn in ' + (pro ? 'Pro' : 'Simple'));
  }
}

// ── §6 names (C-1): the contract's /api/computers ─────────────────────────
console.log('\n§6 friendly names from GET /api/computers');
{
  const names = M.computerNameMap(COMPUTERS);
  ok(names.here.name === 'Mac mini' && M.computerOfMachine('sams-macbook-pro-d4e5f6', names).name === 'MacBook Pro'
    && M.computerOfMachine('mac-d4e5f6', names).name === 'MacBook Pro', 'every computer id of a computer (both installs, the flapped host) → one name');
  ok(M.computerOfMachine('somehost-ffff00', names) === null && M.computerNameMap({ ok: false }) === null, 'unknown → null (the page keeps the host part)');
  ok(M.computerLabel('sams-mac-mini-7b2c90', names, 'x', { hereSuffix: true }) === 'Mac mini · this computer', 'the relay lane: "Mac mini · this computer"');
}

// ── §7 fix round 2 (H1, H5): a newer handoff waiting on GitHub; no raw host name ──
console.log('\n§7 H1 a newer handoff waiting on GitHub · H5 friendly names only');
{
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const names = M.computerNameMap(COMPUTERS);
  const other = (data.physical || []).find((g) => g && !g.thisComputer);
  const tool = (data.tools || []).find((t) => t && t.kind !== 'chat-app' && t.id !== 'claude-desktop');
  if (other && tool) {
    const d2 = clone(data);
    const o2 = d2.physical.find((g) => g && !g.thisComputer);
    o2.installs[0].waitingScopes = [tool.id];
    const g = M.harnessGrid(d2, { machineWord: 'computer', now: NOW, names });
    const cell = g.rows.find((r) => r.id === tool.id).cells.c0;
    ok(cell && cell.waiting === true && cell.quiet === '1 newer handoff waiting on GitHub · Back up now brings it in' && cell.kind === 'waiting', 'H1: the grid’s other-computer cell for that harness says the save waits on GitHub', cell);
    const gh = P.harnessGridHtml(g);
    ok(/data-waiting="1"/.test(gh) && /a newer handoff waits on GitHub/.test(gh) && !/newer save/.test(gh), 'H1: the cell is drawn waiting, and the legend says what ● means');
    // v4.12.1 (N-7): RETIRED BY NAME 'H5: Pro’s column for another computer is
    // its friendly name' and 'H5: with no name known, "Another computer" —
    // never the raw host name' — Pro's steps table has no per-computer column
    // now; the grid's column heads keep H5 (friendlyGroupName, pinned above).
    const tbl = M.stepsTableModel(d2, { machineWord: 'computer', pro: true, now: NOW, names });
    ok(!tbl.columns.some((c) => /^c\d/.test(c.id)), 'N-7: Pro’s steps table holds no column per other computer', tbl.columns.map((c) => c.label));
  } else ok(false, 'fixture saved-both.json has another computer and a harness');
  const relay = { saves: [{ machine: 'sams-mac-mini-7b2c90', at: PRES.now, tool: 'codex', label: 'Codex' }], since: new Date(NOW - 7 * 864e5).toISOString(), windowDays: 7 };
  const r = M.relayModel(relay, { machineName: (x) => x, isHere: () => true, hereName: 'Mac mini', now: NOW, waiting: [{ name: 'MacBook Pro', count: 1 }] });
  const lane = r.lanes.find((l) => l.name === 'MacBook Pro');
  ok(lane && lane.sub === '1 newer handoff waiting' && lane.waiting === 1, 'H1: n2 — MacBook Pro’s lane says "1 newer handoff waiting" (its lane added when it has no save in the window)', r.lanes);
}

// ── §8 fix round 2 (H7): "How notes work" is two short sentences ─────────
console.log('\n§8 H7 How notes work');
{
  // RETIRED BY NAME (v4.13.0, N-9 reverses H7/E4's "note"): 'H7: "How notes
  // work" says it in two short sentences, the word "note", never "handoff"'
  // — the Past sessions drawer is gone; its words now live in the save
  // drawer's "what is kept" line. Re-pinned: short, and the word "handoff".
  const M2 = M.saveDrawerModel({ at: new Date(NOW - 3600e3).toISOString(), stream: 's', machine: 'm', kept: 'headline' }, null, null, {});
  const line = M2.keptNote;
  ok(/handoff/.test(line) && !/\bnotes?\b/i.test(line) && line.length <= 200, 'v4.13.0: what is kept is said with "handoff", never "note" (≤ 200 characters)', line);
}

// ── §9 fix round 2 (H10): "can't check here" says why, and why it still resumes ──
console.log('\n§9 H10 Pro explains a check it cannot make');
{
  const { readdirSync } = await import('node:fs');
  const dir = join(ROOT, 'scripts/fixtures/agents-setup');
  let cant = 0; let why = 0; let resumes = 0; let said = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    let data; try { data = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    if (!data || !Array.isArray(data.tools)) continue;
    for (const t of data.tools) {
      if (!t || typeof t.id !== 'string') continue;
      let r; try { r = M.stepsRow(t, data, { machineWord: 'computer', pro: true }); } catch { continue; }
      const c = r && r.cells && r.cells.curator;
      if (!c || c.text !== 'can’t check here') continue;
      cant++;
      // v4.12.1 (N-7): the why is the cell's ⓘ (`tip`), never a prose line.
      if (c.tip && typeof c.tip.text === 'string' && c.tip.text.length > 10 && !c.line) why++;
      if (M.harnessState(t, data, { machineWord: 'computer' }).kind === 'ready') { resumes++; if (/It can still continue: it saved from here\./.test((c.tip && c.tip.text) || '')) said++; }
    }
  }
  ok(cant > 0 && why === cant, 'H10 → N-7: every "can’t check here" skills cell in Pro says why, in its ⓘ (' + why + '/' + cant + ')');
  ok(resumes > 0 && said === resumes, 'H10 → N-7: where the harness Can continue anyway, the ⓘ says "It can still continue: it saved from here." (' + said + '/' + resumes + ')');
}

// ── §11 fix round 2 (E4): a need names this computer by its friendly name ──
console.log('\n§11 E4 "on Mac mini", not "on this Mac"');
{
  const { readdirSync } = await import('node:fs');
  const dir = join(ROOT, 'scripts/fixtures/agents-setup');
  let hit = null;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    let data; try { data = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    let items; try { items = M.needsItems(data, { machineWord: 'Mac', hereName: 'Mac mini' }); } catch { continue; }
    const it = items.find((x) => x.id === 'folder');
    if (it) { hit = { f, it, data }; break; }
  }
  ok(hit && hit.it.reason === 'This project’s folder is not set on Mac mini.', 'E4: the folder need says "on Mac mini" when the name is known', hit && [hit.f, hit.it.reason]);
  if (hit) {
    const k = M.keptReadingNeeds(hit.data, new Date().toISOString(), Date.now(), { hereName: 'Mac mini' });
    ok(k.reasons.includes('This project’s folder is not set on Mac mini.'), 'E4: Home’s kept reading says it the same way');
    ok(M.needsItems(hit.data, { machineWord: 'Mac' }).find((x) => x.id === 'folder').reason === 'This project’s folder is not set on this Mac.', 'E4: before the name is known, "on this Mac"');
  }
}

// ── §12 fix round 2 (R1): a drawer says why a time reads "just now" ──────
console.log('\n§12 R1 the clock-ahead note in the Projects drawer');
{
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const ahead = new Date(Date.now() + 2 * 3600e3).toISOString();
  for (const g of data.physical || []) if (!g.thisComputer) for (const i of g.installs || []) for (const sv of i.saves || []) sv.at = ahead;
  const t = data.tools.find((x) => (data.physical || []).some((g) => !g.thisComputer && (g.installs || []).some((i) => (i.saves || []).some((sv) => sv.tool === x.id))));
  const dm = t ? M.harnessDrawerModel(t, data, { machineWord: 'computer' }) : null;
  const lines = dm && Array.isArray(dm.others) ? dm.others.map((o) => o.line).join(' | ') : JSON.stringify(dm && Object.keys(dm));
  ok(/just now/.test(lines) && /its clock is ahead by 2 hr/.test(lines), 'R1: a save dated 2 hr ahead reads "just now" with "(its clock is ahead by 2 hr)" in the harness drawer', lines);
}

// ── §13 v4.18.0: the task an agent is on, and the Needs-you row per orchestrated project ──
console.log('\n§13 v4.18.0 — the task an agent is on, one row per orchestrated project');
{
  const FX8 = join(ROOT, 'scripts/fixtures/presence-v418');
  const P8 = JSON.parse(readFileSync(join(FX8, 'presence.json'), 'utf8'));
  const N8 = JSON.parse(readFileSync(join(FX8, 'needs-tasks.json'), 'utf8'));
  const NOW8 = Date.parse(P8.now);
  const S = await import('../src/public/next/shared/status.js');
  const W = await import('../src/public/next/shared/words.js');
  const m = HM.presenceModel(P8, { now: NOW8 });
  const row = (list, id) => list.find((c) => c.id === id) || {};
  ok(row(m.chips, 'codex').task.id === 'T-004' && row(m.chips, 'claude-code').task.verb === 'reviewing' && row(m.others[0].saves, 'antigravity').task.word === 'Blocked · asks you', 'an agent here, a reviewer (only because the server says so) and another computer’s save carry their task', m);
  ok(!JSON.stringify(m).includes('T-001'), 'a chat app is never an agent on a task');
  // Each of the seven states: its word is the glossary's, its kind is the one the closed vocabulary files it under.
  const states = Object.keys(HM.TASK_MARK);
  ok(states.join() === 'todo,in-progress,in-review,merged,blocked,canceled,done', 'seven task states, the wire values of §1.1 (done: v4.22.0)', states);
  for (const st of states) {
    const t = HM.taskLineOf({ id: 'T-010', title: 'X', state: st });
    const word = st === 'blocked' ? 'Blocked' : t.word;
    const filed = st === 'blocked' ? S.NEEDS_REASONS.includes('Blocked') : (S.MARKER_WORDS[t.kind] || []).includes(word);
    ok(W.TASK_STATES.includes(word) && filed, st + ' → ' + t.kind + ' "' + word + '" (glossary word, filed under its marker kind)');
  }
  ok(HM.taskLineOf({ id: 'T-1', title: 'x', state: 'in-progress' }) === null && HM.taskLineOf({ id: 'T-010', title: 'x', state: 'building' }) === null && HM.taskLineOf(null) === null,
    'a task the Spec could not hold (bad id, unknown state) draws no line — never a guess');
  ok(m.chips.filter((c) => c.live).length === 2, 'in use now: the two agents the reading says');
  ok(HM.aliveSentence(m) === 'Four agents are working on project ticket-search', 'Home’s sentence: "Four agents are working on project ticket-search"', HM.aliveSentence(m));
  ok(HM.aliveSentence(HM.presenceModel(PRES, { now: NOW })) === null, 'no orchestration → no such sentence (Home says nothing)');
  // Needs you: ONE row per orchestrated project, its door into the Tasks tab.
  const rows = HM.taskNeedRows(N8.rows);
  ok(rows.length === 2 && rows[0].title === 'Project ticket-search' && rows[0].detail === 'T-005 asks you a question · T-007 waits for your merge', 'one row per project ("T-005 asks you a question · T-007 waits for your merge", the question first); a second row for it is dropped', rows.map((r) => r.title + ': ' + r.detail));
  ok(rows[1].detail === '1 blocked' && rows[1].fix.target.task === 'T-002', 'a row without task ids keeps the server\'s detail', rows[1]);
  const lv = HM.homeLevels(HM.homeNeeds({ taskNeeds: N8.rows }), { known: true, items: [], count: 0, projects: [] });
  ok(lv.amber.length === 2 && lv.amber.every((x) => x.cls === 'tasks') && lv.badge === 2, 'they sit in the amber level (Needs you) and count once each on the rail', lv);
  const lh = HP.levelsHtml(lv);
  ok(/Review…/.test(text(lh)) && /data-hm-act="tasks"/.test(lh) && /data-hm-task="T-007"/.test(lh) && /data-hm-project="ticket-search"/.test(lh), 'its ONE button is Review…, a door into the project\'s Tasks tab at T-007', lh.slice(0, 300));
}

// ── §14 v4.19.0 (contract §9): the connection's one need, and other people ──
console.log('\n§14 v4.19.0 — a connection that stopped, and other people');
{
  const W = await import('../src/public/next/shared/words.js');
  const N = Date.parse('2026-12-15T10:00:00.000Z');
  const ago = (min) => new Date(N - min * 60000).toISOString();
  const task = (id, title, state, from = null) => ({ project: 'ticket-search', id, title, state, as: 'build', from });
  const sv = (id, label, min, o = {}) => ({ harnessId: id, label, at: ago(min), domain: 'work', project: 'ticket-search', ...o });
  const base = { ok: true, now: ago(0), thisComputer: { name: 'MacBook Pro' }, hereIdle: [],
    here: [{ id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(1), agent: 'claude-code/mbp', task: null }],
    others: [{ key: 'm', name: 'Mac mini', sentAt: ago(9), backupAt: ago(1200), saves: [sv('opencode', 'OpenCode', 9)] }] };
  const ON = { on: true, trouble: null, sentAt: ago(3), checkedAt: ago(1), arrivedAt: ago(9), backupConnected: true };
  const need = HM.homeNeeds({ presence: { ...base, lane: { ...ON, trouble: 'paused' } }, now: N });
  ok(need.length === 1 && need[0].detail === W.LANE_TROUBLE.paused.simple && need[0].fix.door.flow === 'lane', '★ stopped: one Needs-you row says why and opens the lane’s card', need);
  ok(HM.homeNeeds({ presence: { ...base, lane: ON }, now: N }).length === 0 && HM.homeNeeds({ presence: { ...base, lane: { ...ON, checkedAt: ago(50) } }, now: N }).length === 0, 'in step or merely quiet: no need');
  // An answer is kept (a minute by the server, longer by Home): who is at work is judged by the person's clock.
  const old = { ...base, here: [{ ...base.here[0], state: 'used', inUseNow: false, lastUsedAt: ago(0) }] };
  ok(HM.presenceModel(old, { now: N }).chips.length === 1 && HM.presenceModel(old, { now: N + 25 * 36e5 }).chips.length === 0, '★ a day later the same answer lists nobody');
  const people = [{ person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [sv('codex', 'Codex', 20, { task: task('T-009', 'Highlight matches', 'blocked') })] },
    { person: 300, name: 'Cara Lund', asOf: ago(4320), confirmation: 'waiting', saves: [sv('antigravity', 'Antigravity', 4320)] },
    { person: 400, name: 'dan-demo', asOf: null, confirmation: 'never', saves: [sv('codex', 'Codex', 5)] }];
  const m = HM.presenceModel({ ...base, lane: ON, people }, { now: N });
  ok(HM.aliveSentence(m) === 'Three people work on project ticket-search', 'the sentence counts you and the people who saved there', HM.aliveSentence(m));
  ok(m.people[2].name === 'dan-demo' && m.people[2].saves.length === 0, '★ O1: a person GitHub never confirmed is a name; nothing they saved is used', m.people[2]);
  ok(HM.homeNeeds({ presence: { ...base, lane: ON, people }, now: N }).length === 0, 'people waiting for GitHub are never a need');
  const asker = HM.askerOf({ ask: { id: 'T-009' }, fix: { target: { project: 'ticket-search' } } }, m);
  ok(asker && asker.label === 'Codex' && asker.where === 'Ben Ito' && asker.title === 'Highlight matches', 'a question from somebody else’s agent says whose', asker);
  ok(HM.taskLineOf(task('T-1', 'x', 'blocked')) === null && /asks you/.test(HM.taskLineOf(task('T-010', 'x', 'blocked')).word) && HM.taskLineOf(task('T-010', 'x', 'blocked', { person: 100, name: 'Ana Kos' })).word === 'Blocked', '"asks you" only when you plan');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);

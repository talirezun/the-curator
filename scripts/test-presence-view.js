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
const homeHtml = (p, pro) => HP.presenceHtml(HM.presenceModel(p, { now: NOW }), { pro, backup: 'this computer backed up 12 min ago' });
const nodes = (h) => h.split('<article').slice(1).map((x) => '<article' + x.split('</article>')[0] + '</article>');

// ── §1 "in use now" only from inUseNow ─────────────────────────────────────
console.log('\n§1 "in use now" — only from inUseNow');
{
  const m = HM.presenceModel(PRES, { now: NOW });
  ok(m.chips.filter((c) => c.live).map((c) => c.id).join() === 'codex', 'Codex (inUseNow) is the one live chip, and it is first', m.chips.map((c) => c.id + ':' + c.live));
  const h = homeHtml(PRES, false);
  // v4.13.0 (m1): the legend says each live word once, so the count is over
  // the ROWS (the legend's "in use now" is its meaning, not a state).
  const rowsText = (x) => text(x.replace(/<p class="hm-pc-legend"[^]*?<\/p>/, ''));
  ok((rowsText(h).match(/in use now/g) || []).length === 1, 'the rows say "in use now" once', rowsText(h));
  ok(/in use now asked The Curator in the last 10 min/.test(text(h)) && /open now connected, not asking yet/.test(text(h)) && /used 3 days ago when it last asked \(an example\)/.test(text(h)),
    'the legend says what each live word means (m1)', text(h));
  const p2 = clone(PRES);
  p2.here.forEach((x) => { x.inUseNow = false; x.inUse = true; });
  ok(!/in use now/.test(rowsText(homeHtml(p2, false))), 'in use (14 days) but no call within 10 min → never "in use now"');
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
  const h = homeHtml(PRES, false);
  const other = nodes(h).find((n) => /MacBook Pro/.test(n));
  ok(!!other, 'the MacBook Pro has its node');
  const t = text(other);
  // RETIRED BY NAME (v4.13.0, N-5 / words.js AS_OF_BACKUP): "as of its last backup, ‹age›" and "saved ‹project› ‹age›".
  ok(/as of its backup 20 min ago/.test(t), '"as of its backup 20 min ago"', t);
  ok(/Claude Code last save exhibit-site 25 min ago/.test(t), 'its one save: "Claude Code · last save exhibit-site 25 min ago"', t);
  // RETIRED BY NAME (v4.12.0 integration, screen note C6): 'the honesty line is on the node' (prose).
  ok(/data-explainer="home\.other-computer"/.test(other) && /we only know what they saved — not their setup/.test(t) && !/hm-pc-honest/.test(other),
    'the honesty is the node\u2019s ⓘ (home.other-computer), not a prose line');
  ok(!/\b(used|in use|Resumes|connected|Connected|skills|Skills|Instructions|instructions|Ready|Set up later)\b/.test(t), 'no setup or use fact about another computer', t);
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
  const t = text(homeHtml(PRES, false));
  // RETIRED BY NAME (v4.13.0, m1 / N-6): "asked your notes ‹age› · a chat app".
  ok(/Claude app its chat: last searched your brain 40 min ago/.test(t), 'Home: "Claude app · its chat: last searched your brain 40 min ago"', t);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  data.tools.push({ id: 'claude-desktop', label: 'Claude app', kind: 'chat-app', use: { inUse: true, why: 'used', inUseNow: true } });
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(!g.rows.some((r) => r.id === 'claude-desktop') && !/Claude app/.test(text(P.harnessGridHtml(g))), 'the grid never lists the Claude app (C-13)');
}

// ── §4 used / saved never swapped ─────────────────────────────────────────
console.log('\n§4 "used" means a call, "saved" a save — never swapped');
{
  const m = HM.presenceModel(PRES, { now: NOW });
  for (const c of m.chips) {
    const src = PRES.here.find((x) => x.id === c.id);
    for (const w of [c.line, c.used]) if (/\bused\b/.test(w)) ok(src && src.kind === 'harness' && !!src.lastUsedAt, c.label + ': "used" stands on a call here (' + w + ')');
    ok(!/\bsaved\b/.test(c.line + ' ' + c.used), c.label + ': a chip on this computer never says "saved" for a call');
  }
  for (const o of m.others) for (const s of o.saves) {
    const src = PRES.others.find((x) => x.name === o.name).saves.find((x) => x.label === s.label);
    ok(!!src && /(^| · )last save /.test(s.line) && !/\bused\b/.test(s.line), o.name + ' · ' + s.label + ': "last save" stands on a save');
  }
  ok(M.useWords({ lastUsedAt: null, lastSavedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('saved') && M.useWords({ lastUsedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('used'),
    'the grid\'s quiet word: a call says "used", only a save says "saved"');
}

// ── §5 untrusted names ────────────────────────────────────────────────────
console.log('\n§5 another computer\'s name is escaped everywhere');
{
  const evil = '<img src=x onerror=alert(1)>';
  const p = clone(PRES);
  p.others[0].name = evil;
  const h = homeHtml(p, true);
  ok(!/<img/.test(h) && h.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Home presence escapes it');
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
  ok(M.computerLabel('sams-mac-mini-f8d40a', names, 'x', { hereSuffix: true }) === 'Mac mini · this computer', 'the relay lane: "Mac mini · this computer"');
}

// ── §7 fix round 2 (H1, H5): a newer handoff waiting on GitHub; no raw host name ──
console.log('\n§7 H1 a newer handoff waiting on GitHub · H5 friendly names only');
{
  const p = clone(PRES);
  p.others[0].savesWaiting = 1;
  const m = HM.presenceModel(p, { now: NOW });
  ok(m.others[0].waiting === '1 newer handoff waiting on GitHub · Back up now brings it in', 'H1: Home’s other-computer node carries "1 newer handoff waiting on GitHub · Back up now brings it in"', m.others[0].waiting);
  ok(/data-hm-waiting[^>]*>[^]*1 newer handoff waiting on GitHub/.test(homeHtml(p, false)), 'H1: and draws it on that node (Simple)');
  ok(HM.presenceModel(PRES, { now: NOW }).others[0].waiting === '', 'H1: nothing waiting → no line');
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
  const relay = { saves: [{ machine: 'sams-mac-mini-f8d40a', at: PRES.now, tool: 'codex', label: 'Codex' }], since: new Date(NOW - 7 * 864e5).toISOString(), windowDays: 7 };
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

// ── §10 fix round 2 (H11): h2's bars say their unit; one window per card ──
console.log('\n§10 H11 units and windows');
{
  const a = HM.activityModel(PRES, { now: NOW });
  const ah = HP.activityHtml(a);
  ok(a && a.here.length > 0 && /class="hm-act-saves hm-act-unit">\d+ calls?</.test(ah) && /title="[^"]*calls to The Curator per hour"/.test(ah), 'H11: each activity row says "N calls" and its tooltip says what a bar is', ah.slice(0, 300));
  const pro = homeHtml(PRES, true);
  ok(!/hm-sec-aside">last 24 hours/.test(pro), 'H11: the presence card keeps its own window in Pro ("last 24 hours" is the Activity card’s alone)');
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

// ── §13 v4.18.0 ALIVE (contract §6, §7, §8; pictures 01, 01b, 01c) ─────────
// Over the §6 presence shape (scripts/fixtures/presence-v418): each agent's
// task line, the ONE Orchestrator tag, "kept in step", the Needs-you row per
// orchestrated project, and the ONE motion — only from a real event, once,
// and under reduced motion no token and no offset-path at all.
console.log('\n§13 v4.18.0 — task lines, the Orchestrator tag, kept in step, the one motion');
{
  const FX8 = join(ROOT, 'scripts/fixtures/presence-v418');
  const P8 = JSON.parse(readFileSync(join(FX8, 'presence.json'), 'utf8'));
  const N8 = JSON.parse(readFileSync(join(FX8, 'needs-tasks.json'), 'utf8'));
  const NOW8 = Date.parse(P8.now);
  const S = await import('../src/public/next/shared/status.js');
  const W = await import('../src/public/next/shared/words.js');
  const m = HM.presenceModel(P8, { now: NOW8 });
  const h = HP.presenceHtml(m, { backup: 'x', link: { where: 'GitHub · demo/knowledge-folder', words: 'this computer: backed up 3 min ago' } });
  const chipText = (agent) => { const i = h.indexOf('data-pc-agent="' + agent + '"'); const li = h.slice(h.lastIndexOf('<li', i), h.indexOf('</li>', i)); return text(li); };

  // Task lines.
  ok(/T-004 Results page In progress/.test(chipText('codex/macbook-pro-862f5b')), 'a chip here draws its task: shape + id + title + state word', chipText('codex/macbook-pro-862f5b'));
  ok(/T-006 reviewing Filter chips In review/.test(chipText('claude-code/macbook-pro-862f5b')), 'a reviewer\'s line reads "reviewing ‹title›" only because the server says `as: review`', chipText('claude-code/macbook-pro-862f5b'));
  ok(/T-005 Rate limit for search Blocked · asks you/.test(chipText('antigravity/mac-mini-4b1e')), 'another computer\'s save carries its task too; Blocked says it asks you', chipText('antigravity/mac-mini-4b1e'));
  ok(!/T-001/.test(h), 'a chat app never draws a task line (it is not an agent on a task)');
  // Each of the six states: its word is the glossary's, its kind is the one the closed vocabulary files it under.
  const states = Object.keys(HM.TASK_MARK);
  ok(states.join() === 'todo,in-progress,in-review,merged,blocked,canceled', 'six task states, the wire values of §1.1', states);
  for (const st of states) {
    const t = HM.taskLineOf({ id: 'T-010', title: 'X', state: st });
    const word = st === 'blocked' ? 'Blocked' : t.word;
    const filed = st === 'blocked' ? S.NEEDS_REASONS.includes('Blocked') : (S.MARKER_WORDS[t.kind] || []).includes(word);
    ok(W.TASK_STATES.includes(word) && filed && HP.taskHtml(t).includes('data-k="' + t.kind + '"'), st + ' → ' + t.kind + ' "' + word + '" (glossary word, filed under its marker kind)');
  }
  ok(HM.taskLineOf({ id: 'T-1', title: 'x', state: 'in-progress' }) === null && HM.taskLineOf({ id: 'T-010', title: 'x', state: 'building' }) === null && HM.taskLineOf(null) === null,
    'a task the Spec could not hold (bad id, unknown state) draws no line — never a guess');
  ok(!/<script/i.test(HP.taskHtml(HM.taskLineOf({ id: 'T-011', title: '<script>alert(1)</script>', state: 'todo' }))), 'a task title is another agent\'s words: escaped');

  // The ONE Orchestrator tag.
  const tags = (h.match(/data-pc-orch="1"/g) || []).length;
  ok(tags === 1 && /Claude Code Orchestrator/.test(chipText('claude-code/macbook-pro-862f5b')), 'ONE Orchestrator tag, on the orchestrator\'s row (never on the chat app that claims it)', tags);
  ok(/class="hm-pc-tag hm-pc-orch"/.test(h) && !/kit-mk[^"]*"[^>]*data-pc-orch/.test(h), 'the tag is the neutral "this computer" tag part — never a marker, never a colour');
  const p0 = clone(P8); p0.here.forEach((x) => { x.role = null; });
  ok(!/data-pc-orch/.test(HP.presenceHtml(HM.presenceModel(p0, { now: NOW8 }), {})), 'no orchestrator → no tag (workers wear none)');
  const p1 = clone(PRES);
  ok(!/hm-pc-task|data-pc-orch|has-tasks/.test(HP.presenceHtml(HM.presenceModel(p1, { now: NOW }), {})), 'a v4.17 presence reading (no role, no task) draws exactly as before: no line, no tag');

  // In use now + kept in step.
  ok(m.chips.filter((c) => c.live).length === 2 && (h.match(/hm-pc-chip is-live/g) || []).length === 2, 'in use now: the two chips the reading says (the breathing ring rides .is-live only)');
  const mini = nodes(h).find((x) => /Mac mini/.test(x));
  ok(/kept in step · 1 min ago/.test(text(mini)) && /hm-pc-instep/.test(mini), 'the other computer reads "kept in step · 1 min ago" (route lane, laneAt)', text(mini));
  ok(/this computer: live · Mac mini: kept in step/.test(text(h)) && /kept in step · every 2 min/.test(text(h)), 'the aside and your backup\'s node say kept in step', text(h).slice(0, 200));
  const pb = clone(P8); pb.others[0].route = 'backup';
  // v4.18.0 (P14): without the lane, "as of" is the newest arrival — here a save 1 min ago over a 3 hr old backup.
  { const tb = text(HP.presenceHtml(HM.presenceModel(pb, { now: NOW8 }), {}));
    ok(/as of its newest save, 1 min ago/.test(tb) && !/as of its backup 3 hr ago/.test(tb) && !/Mac mini kept in step ·/.test(tb), 'route backup → the newest arrival, "as of its newest save, 1 min ago" (never "kept in step" without the lane, never the older backup)', tb.slice(0, 300)); }
  { const ps = clone(pb); for (const sv of ps.others[0].saves) sv.at = '2026-12-14T05:00:00.000Z';
    ok(/as of its backup 3 hr ago/.test(text(HP.presenceHtml(HM.presenceModel(ps, { now: NOW8 }), {}))), 'route backup, saves older than the backup → "as of its backup 3 hr ago"'); }
  ok(/T-006 the task an agent is on/.test(text(h)), 'the legend explains a task line with a REAL one on screen');
  const leg = text(h.slice(h.indexOf('<p class="hm-pc-legend"')));
  ok(/in use now/.test(leg) && /kept in step arrives/.test(leg) && !/open now|used 3 days ago/.test(leg), 'orchestration on: the legend is the picture\'s (in use now · the task · kept in step)', leg);
  ok(/open now connected/.test(text(HP.presenceHtml(HM.presenceModel(PRES, { now: NOW }), {}))), 'orchestration off: the legend is today\'s');
  ok(!/backed up 3 min ago/.test(text(h)) && /kept in step · every 2 min/.test(text(h)), 'lane on: your backup\'s node reads where + "kept in step · every 2 min" (picture 01)');
  ok(/backed up 3 min ago/.test(text(HP.presenceHtml(HM.presenceModel(pb, { now: NOW8 }), { link: { where: 'GitHub', words: 'this computer: backed up 3 min ago' } }))), 'lane off: the node reads as today');
  ok(HM.aliveSentence(m) === 'Four agents are working on ticket-search', 'the sentence above the map: "Four agents are working on ticket-search"', HM.aliveSentence(m));
  ok(HM.aliveSentence(HM.presenceModel(PRES, { now: NOW })) === null, 'no orchestration → no such sentence (Home keeps today\'s)');

  // Needs you: ONE row per orchestrated project, its door into the Tasks tab.
  const rows = HM.taskNeedRows(N8.rows);
  ok(rows.length === 2 && rows[0].title === 'ticket-search' && rows[0].detail === 'T-007 waits for your merge · T-005 asks you a question', 'one row per project ("T-007 waits for your merge · T-005 asks you a question"); a second row for it is dropped', rows.map((r) => r.title + ': ' + r.detail));
  ok(rows[1].detail === '1 blocked' && rows[1].fix.target.task === 'T-002', 'a row without task ids keeps the server\'s detail', rows[1]);
  const lv = HM.homeLevels(HM.homeNeeds({ taskNeeds: N8.rows }), { known: true, items: [], count: 0, projects: [] });
  ok(lv.amber.length === 2 && lv.amber.every((x) => x.cls === 'tasks') && lv.badge === 2, 'they sit in the amber level (Needs you) and count once each on the rail', lv);
  const lh = HP.levelsHtml(lv, null);
  ok(/Review…/.test(text(lh)) && /data-hm-act="tasks"/.test(lh) && /data-hm-task="T-007"/.test(lh) && /data-hm-project="ticket-search"/.test(lh), 'its ONE button is Review…, a door into the project\'s Tasks tab at T-007', lh.slice(0, 300));
  const cards = HM.homeCards({ projects: [{ domain: 'work', project: 'ticket-search', needs: [], needRows: [], keptAt: new Date(NOW8).toISOString(), resumes: true }], taskNeeds: N8.rows, now: NOW8 });
  ok(cards.agents.rows[0].kind === 'needs-you', 'the Agents\' brain card says Needs you for that project too (one answer)', cards.agents.rows[0]);

  // The ONE motion: only from a real event, once.
  const plan = HM.motionPlan(m, {});
  ok(plan.length === 1 && plan[0].kind === 'travel' && plan[0].id === 'T-006' && plan[0].lane === true && plan[0].from.where === 'install:4b1e00' && plan[0].to.where === 'here',
    'a task-moved event 30 s old → ONE travel, OpenCode (Mac mini) → Claude Code here, through your backup; the 11-min-old one is past the window', plan);
  const seen = new Set(plan.map((s) => s.key));
  ok(HM.motionPlan(m, { seen }).length === 0, 'played once: the same event never travels again (no timer re-plays it)');
  const pn = clone(P8); delete pn.events;
  ok(HM.motionPlan(HM.presenceModel(pn, { now: NOW8 }), {}).length === 0 && HM.motionPlan(HM.presenceModel(pn, { now: NOW8 + 30000 }), {}).length === 0, 'no event → no motion, at any time (never invented)');
  const pf = clone(P8); pf.events.push({ kind: 'task-moved', at: P8.now, from: 'someone/else', to: 'nobody/here', id: 'T-099' }, { kind: 'idle', at: P8.now });
  ok(HM.motionPlan(HM.presenceModel(pf, { now: NOW8 }), {}).filter((s) => s.kind === 'travel').length === 1, 'an event naming agents not drawn, or of an unknown kind, never travels');
  const pr = HM.motionPlan(m, { reduced: true });
  ok(pr.length === 1 && pr.every((s) => s.kind === 'update'), 'reduced motion: the plan has NO travel step, only the end state', pr);

  // Reduced motion in the CSS: no token, no offset-path animation, a still ring.
  const css = readFileSync(join(ROOT, 'src/public/next/views/home/home.css'), 'utf8');
  const red = (css.match(/@media \(prefers-reduced-motion: reduce\) \{[^]*?\n\}/g) || []).join('\n');
  ok(/\.hm-pc-token \{ display: none; animation: none; \}/.test(red) && /\.hm-pc-chip\.is-live \.hm-pc-mono::after \{ animation: none;/.test(red), 'home.css under reduced motion: the token is not drawn and the ring is still', red.slice(0, 300));
  // (outline-offset is the live ring's breath, not a motion path — v4.18.0 gate.)
  ok(!/offset-path|offset-distance|hm-pc-travel/.test(red) && !/@keyframes[^{]*\{[^}]*(?<!outline-)offset/.test(css), 'home.css under reduced motion animates no offset-path');
  ok(/@keyframes x \{ to \{ offset-distance: 100%; \} \}/.test('@keyframes x { to { offset-distance: 100%; } }') && /@keyframes[^{]*\{[^}]*(?<!outline-)offset/.test('@keyframes x { to { offset-distance: 100%; } }'), '…the cross-check: that regex still catches an offset-distance keyframe');
  // v4.18.0 gate (e2e-setup-wide "Home beside wide Setup: .hm-pc-mono scrollWidth 31>26"): the live
  // ring never overflows the 26 px tile's box — no negative inset, no transform; it is an outline.
  const ring = (css.match(/\.hm-pc-chip\.is-live \.hm-pc-mono::after \{[^}]*\}/) || [''])[0];
  const breathe = (css.match(/@keyframes hm-pc-breathe \{[^\n]*\}/) || [''])[0];
  ok(/outline:/.test(ring) && /inset: 0;/.test(ring) && !/inset: -/.test(ring) && breathe && !/transform|scale/.test(breathe), 'the live ring is an outline on the tile (no negative inset, no transform): it never counts as the mono tile\'s overflow', [ring, breathe]);

  // Reduced motion in the DOM: views/home/motion.js makes NO token, sets NO offset-path — even handed a travel step.
  const made = [];
  const fakeEl = (cls, attrs = {}, kids = [], rect = { l: 0, t: 0, w: 100, h: 20 }) => {
    const el = {
      cls: new Set(cls.split(' ')), attrs, kids, parent: null, style: {}, isConnected: true, offsetParent: {}, clientLeft: 0, clientTop: 0,
      classList: { add: (c) => el.cls.add(c), remove: (c) => el.cls.delete(c), contains: (c) => el.cls.has(c) },
      getAttribute: (k) => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v; },
      getBoundingClientRect: () => ({ left: rect.l, top: rect.t, right: rect.l + rect.w, bottom: rect.t + rect.h, width: rect.w, height: rect.h }),
      getClientRects: () => [1],
      addEventListener: (ev, fn) => { if (ev === 'animationend') setTimeout(fn, 1); },
      appendChild: (c) => { kids.push(c); made.push(c); return c; },
      remove: () => {},
      animate: (kf, opts) => { el.kf = kf; el.opts = opts; return { finished: Promise.resolve(), cancel() {} }; },
      closest: () => null,
      querySelector: (q) => el.querySelectorAll(q)[0] || null,
      querySelectorAll: (q) => {
        const all = []; const walk = (n) => { for (const k of n.kids || []) { all.push(k); walk(k); } }; walk(el);
        const want = q.replace(':scope > ', '').trim().split(' ').pop();
        const a1 = /^\[([\w-]+)\]$/.exec(want);
        if (a1) return all.filter((n) => n.attrs && a1[1] in n.attrs);
        const m1 = /^\.([\w-]+)(?:\[([\w-]+)="([^"]*)"\])?$/.exec(want);
        if (!m1) return [];
        return all.filter((n) => n.cls && n.cls.has(m1[1]) && (!m1[2] || n.attrs[m1[2]] === m1[3]));
      },
    };
    return el;
  };
  const line = (id) => fakeEl('hm-pc-task', { 'data-task': id, 'data-k': 'waiting' });
  const ccRow = fakeEl('hm-pc-chip', { 'data-pc-agent': 'claude-code/macbook-pro-862f5b' }, [line('T-006')]);
  const ocRow = fakeEl('hm-pc-chip', { 'data-pc-agent': 'opencode/mac-mini-4b1e' }, [line('T-009')], { l: 600, t: 0, w: 200, h: 20 });
  const fakeMap = () => fakeEl('hm-pc-map', {}, [fakeEl('hm-pc-node is-here', {}, [ccRow]), fakeEl('hm-pc-node', { 'data-computer': 'install:4b1e00' }, [ocRow])]);
  const step = { ...plan[0], kind: 'travel' };
  globalThis.document = { visibilityState: 'visible', createElement: (t) => fakeEl('', { tag: t }) };
  globalThis.window = globalThis;
  const MO = await import('../src/public/next/views/home/motion.js');
  globalThis.matchMedia = () => ({ matches: false });
  made.length = 0;
  await MO.playMotion(fakeMap(), [step]);
  const tokNormal = made.filter((x) => x.className === 'hm-pc-token');
  ok(tokNormal.length === 1 && Array.isArray(tokNormal[0].kf) && /^path\('M/.test(tokNormal[0].kf[0].offsetPath || '') && tokNormal[0].opts.duration === 1100, 'normal motion: one token, travelling an offset-path built from the real boxes for 1.1 s (the approved strip) (the cross-check that the fake can make one)', tokNormal.map((x) => x.kf));
  globalThis.matchMedia = (q) => ({ matches: /prefers-reduced-motion: reduce/.test(q) });
  made.length = 0;
  const landedMap = fakeMap();
  await MO.playMotion(landedMap, [step]);
  ok(made.length === 0 && !made.some((x) => x.kf), 'reduced motion: playMotion makes NO token and sets NO offset-path, even handed a travel step', made.map((x) => x.className));
  ok(ccRow.cls.has('is-landed') || landedMap.querySelectorAll('.hm-pc-task').some((x) => x.cls.has('is-landed')), 'reduced motion: the receiver\'s line still updates (the 200 ms fade class)');
  globalThis.document = { visibilityState: 'hidden', createElement: (t) => fakeEl('', { tag: t }) };
  globalThis.matchMedia = () => ({ matches: false });
  made.length = 0;
  ok(await MO.playMotion(fakeMap(), [step]) === false && made.length === 0, 'a hidden page plays nothing (loops and travel stop when Home is not visible)');
  delete globalThis.document; delete globalThis.matchMedia;
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);

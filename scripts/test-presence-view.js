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
const { WAITING_FOR_GITHUB } = await import('../src/public/next/shared/words.js');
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
const homeHtml = (p, pro) => HP.presenceHtml(HM.presenceModel(p, { now: NOW }), { pro });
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
  ok(/Claude Code exhibit-site · last save 25 min ago/.test(t), 'its one save: "exhibit-site · last save 25 min ago" (its own age, because the head says another)', t);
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
  ok(M.computerLabel('sams-mac-mini-7b2c90', names, 'x', { hereSuffix: true }) === 'Mac mini · this computer', 'the relay lane: "Mac mini · this computer"');
}

// ── §7 fix round 2 (H1, H5): a newer handoff waiting on GitHub; no raw host name ──
console.log('\n§7 H1 a newer handoff waiting on GitHub · H5 friendly names only');
{
  // v4.19.0 (F3, picture 01): RETIRED BY NAME 'H1: Home’s other-computer node carries "1 newer handoff waiting on GitHub"':
  // the Needs-you row says it, with its one press.
  const p = clone(PRES);
  p.others[0].savesWaiting = 1;
  ok(!/newer handoff/.test(text(homeHtml(p, false))) && homeHtml(p, false) === homeHtml(PRES, false), 'H1 → F3: Home’s other-computer node never repeats what waits on GitHub');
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
  const h = HP.presenceHtml(m, { link: { where: 'GitHub · demo/knowledge-folder' } });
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
  // v4.19.0 (contract §9.1): RETIRED BY NAME '"kept in step · 1 min ago" on the computer', 'the aside … say kept in step' and
  // '"kept in step · every 2 min"': a computer says its last change, the connection its last check, and the line at the right is gone.
  ok(/last change 1 min ago/.test(text(mini)) && !/kept in step/.test(text(mini)) && /hm-pc-instep/.test(mini), 'the other computer reads "last change 1 min ago", never "kept in step"', text(mini));
  ok(/Your backup GitHub · demo\/knowledge-folder kept in step · checked 1 min ago/.test(text(h)) && !/every 2 min|this computer: live/.test(text(h)), 'your backup\'s node says the connection: "kept in step · checked 1 min ago"', text(h).slice(0, 200));
  const pb = clone(P8); pb.others[0].route = 'backup'; pb.lane = { on: false, backupConnected: true };
  { const tb = text(HP.presenceHtml(HM.presenceModel(pb, { now: NOW8 }), {}));
    ok(/Mac mini as of its backup 3 hr ago/.test(tb) && !/kept in step|last change/.test(tb), 'the lane off → "as of its backup 3 hr ago" (retired: "as of its newest save")', tb.slice(0, 300)); }
  ok(/T-006 the task an agent is on/.test(text(h)), 'the legend explains a task line with a REAL one on screen');
  const leg = text(h.slice(h.indexOf('<p class="hm-pc-legend"')));
  ok(/in use now/.test(leg) && /kept in step arrives/.test(leg) && !/open now|used 3 days ago/.test(leg), 'orchestration on: the legend is the picture\'s (in use now · the task · kept in step)', leg);
  ok(/open now connected/.test(text(HP.presenceHtml(HM.presenceModel(PRES, { now: NOW }), {}))), 'orchestration off: the legend is today\'s');
  ok(HM.aliveSentence(m) === 'Four agents are working on project ticket-search', 'the sentence above the map: "Four agents are working on project ticket-search"', HM.aliveSentence(m));
  ok(HM.aliveSentence(HM.presenceModel(PRES, { now: NOW })) === null, 'no orchestration → no such sentence (Home keeps today\'s)');
  // v4.19.0 (C2): the first sentence says where the agents are, from the map's own rows; never "working".
  { const ch = (n) => Array.from({ length: n }, (_, i) => ({ chat: false, label: 'a' + i }));
    const oc = (...ns) => ns.map((n) => ({ saves: Array.from({ length: n }, () => ({})) }));
    const W = (chips, others, people = []) => HM.whereSentence({ chips, others, people });
    ok(W(ch(2), oc(1, 1)) === 'Two agents here, two on your other computers', 'two here, two on two other computers', W(ch(2), oc(1, 1)));
    ok(W(ch(1), oc(1)) === 'One agent here, one on your other computer', 'one and one, one other computer', W(ch(1), oc(1)));
    ok(W(ch(2), []) === 'Two agents here', 'no other computer: only here');
    ok(W(ch(1), oc(0)) === 'One agent here, none seen on your other computer', 'another computer, nothing seen there');
    ok(W([], oc(1, 1)) === 'No agent here, two on your other computers', 'none here, two there');
    ok(W([], []) === 'No agent here yet', 'none anywhere');
    ok(W([{ chat: true }], []) === 'No agent here yet', 'the chat app alone is not an agent row');
    ok(W(ch(1), oc(1), [{}, {}]) === 'One agent here, one on your other computer, and two other people on your Team projects', 'people on Team projects', W(ch(1), oc(1), [{}, {}]));
    ok(HM.whereSentence(null) === 'Where your agents are is not known yet', 'not read yet');
    ok(!/work|needs? you|backed up/.test(W(ch(2), oc(1, 1), [{}])), 'never says working, a count of needs or the backup'); }
  { const sy = { configured: true, lastSync: new Date(NOW - 12 * 6e4).toISOString(), changesCount: 0, needsCount: 0 };
    ok(/^backed up /.test(HM.backupSentence(sy, NOW)) && HM.backupSentence({ ...sy, changesCount: 2 }, NOW) === null && HM.backupSentence({ configured: false }, NOW) === null,
      'presence unreadable: the sentence falls back to the backup time; never when the chip says it, never when there is no backup'); }
  { const bl = HM.backupLinkModel({ configured: true, repoUrl: 'https://github.com/you/my-brain.git', changesCount: 0, needsCount: 0, lastSync: new Date(NOW - 12 * 6e4).toISOString() }, NOW);
    ok(/^backed up /.test(bl.when), 'the Your backup box says the backup time once (the sentence no longer does)', bl.when);
    ok(HM.backupLinkModel({ configured: true, repoUrl: 'https://github.com/you/my-brain.git', changesCount: 3, lastSync: new Date(NOW - 6e4).toISOString() }).when === '', 'changes waiting: the header chip says it, the box is silent');
    ok(!/backed up|last backup/.test(HM.homeSentence({ red: [{ title: 'X' }], sync: { configured: true, lastSync: new Date(NOW).toISOString(), changesCount: 0, needsCount: 0 }, quiet: true })), 'quiet sentence omits the backup time'); }

  // Needs you: ONE row per orchestrated project, its door into the Tasks tab.
  const rows = HM.taskNeedRows(N8.rows);
  ok(rows.length === 2 && rows[0].title === 'Project ticket-search' && rows[0].detail === 'T-007 waits for your merge · T-005 asks you a question', 'one row per project ("T-007 waits for your merge · T-005 asks you a question"); a second row for it is dropped', rows.map((r) => r.title + ': ' + r.detail));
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
  // B5: a wire starts on the box's own edge; a card lower than the box is reached through the gap, never from the air
  const bx = (l, t, w, h) => ({ l, t, r: l + w, b: t + h, cx: l + w / 2, cy: t + h / 2, w, h });
  const box0 = bx(0, 0, 100, 60);
  const level = MO.edge(box0, bx(200, 10, 100, 60)); const low = MO.edge(box0, bx(200, 200, 100, 60));
  const startY = Number(/^M\S+ (\S+)/.exec(low)[1]);
  ok(/^M100 30 H200$/.test(level) && startY >= 8 && startY <= 52 && / V212 H200$/.test(low) && /H150 V/.test(low), '★ B5: level boxes: one straight wire; a card below the box: starts inside the box edge, bends in the gap', { level, low });
}

// ── §14 v4.19.0 (contract §9; pictures 01, 09): the one door, other people, the ways to travel ──
console.log('\n§14 v4.19.0 — the one door, other people, one node per way to travel');
{
  const { arrivals } = await import('../src/public/next/shared/arrivals.js');
  const W = await import('../src/public/next/shared/words.js');
  const N = Date.parse('2026-12-15T10:00:00.000Z');
  const ago = (min) => new Date(N - min * 60000).toISOString();
  const task = (id, title, state, from = null) => ({ project: 'ticket-search', id, title, state, as: 'build', from });
  const sv = (id, label, min, o = {}) => ({ harnessId: id, label, at: ago(min), domain: 'work', project: 'ticket-search', ...o });
  const base = { ok: true, now: ago(0), thisComputer: { name: 'MacBook Pro' }, hereIdle: [], events: [],
    here: [{ id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(1), lastReadAt: ago(2), project: { project: 'ticket-search' }, agent: 'claude-code/mbp', role: null, task: null }],
    others: [{ key: 'm', name: 'Mac mini', named: true, sentAt: ago(9), backupAt: ago(1200), saves: [sv('opencode', 'OpenCode', 9, { agent: 'opencode/mini' })] }] };
  const OFF = { on: false, trouble: null, backupConnected: true };
  const ON = { on: true, trouble: null, sentAt: ago(3), checkedAt: ago(1), arrivedAt: ago(9), backupConnected: true };
  const link = { where: 'GitHub · demo/knowledge-folder' };
  const draw = (p, o = {}) => HP.presenceHtml(HM.presenceModel(o.teams ? { ...p, teams: o.teams } : p, { now: N }), { link, pro: o.pro });
  const doors = (h) => [...h.matchAll(/data-setup-door="([^"]*)"/g)].map((x) => JSON.parse(x[1].replace(/&quot;/g, '"')));
  const nodeOf = (h, name) => nodes(h).find((n) => n.includes('>' + name + '</strong>')) || '';

  // The one door: Backup connected, another computer known, the lane off.
  const h0 = draw({ ...base, lane: OFF });
  ok(doors(h0).length === 1 && JSON.stringify(doors(h0)[0]) === JSON.stringify({ section: 'backup', item: 'backup', flow: 'lane' }) && text(h0).includes('handoffs travel only when you back up ' + W.HOME_WORDS.door), '★ off: the node says why, and holds the one door to the lane’s card in Setup', text(h0));
  ok(doors(draw({ ...base, lane: { ...OFF, backupConnected: false } })).length === 0, 'Backup not connected: no door');
  ok(doors(draw({ ...base, others: [], lane: OFF })).length === 0 && !/Your backup/.test(text(draw({ ...base, others: [], lane: OFF }))), 'one computer: no door, no node, nothing new');
  ok(doors(draw({ ...base, lane: ON })).length === 0, 'the lane on: no door');
  // Three lines that are gone, in every state of the connection.
  for (const [k, lane] of Object.entries({ off: OFF, on: ON, waiting: { ...ON, arrivedAt: null }, quiet: { ...ON, checkedAt: ago(50) }, stopped: { ...ON, trouble: 'paused' } })) for (const pro of [false, true]) {
    const p = clone({ ...base, lane }); p.others[0].savesWaiting = 2;
    const t = text(draw(p, { pro }));
    ok(!/backed up|this computer: live|newer handoff|every 2 min/.test(t) && !/hm-sec-aside/.test(draw(p, { pro })), k + (pro ? ' (Pro)' : '') + ': none of the three removed lines');
  }
  ok(text(nodeOf(draw({ ...base, lane: ON }), 'Mac mini')).includes(W.LAST_CHECK_HOW) && !text(nodeOf(h0, 'Mac mini')).includes(W.LAST_CHECK_HOW), 'the lane on: another computer’s ⓘ says when its changes come; off, they come with its backup');
  // Every state: the node’s words are arrivals()’ own.
  const say = (lane) => text(draw({ ...base, lane }));
  ok(say(ON).includes('kept in step · checked 1 min ago') && say(ON).includes('Mac mini last change 9 min ago'), 'in step: the connection says its check, the computer its last change');
  const w = say({ ...ON, arrivedAt: null });
  ok(w.includes('on · waiting for your other computers') && !/kept in step/.test(w), '★ nothing has arrived yet: never "kept in step", not in the legend either', w);
  ok(say({ ...ON, checkedAt: ago(50) }).includes('kept in step · last checked 50 min ago'), 'an old check says its age');
  // Stopped: ONE need, with the one press; the node does not repeat the sentence.
  const stop = { ...base, lane: { ...ON, trouble: 'paused' } };
  const need = HM.homeNeeds({ presence: stop, now: N });
  ok(need.length === 1 && need[0].detail === W.LANE_TROUBLE.paused.simple && need[0].fix.door.flow === 'lane' && !text(draw(stop)).includes(W.LANE_TROUBLE.paused.simple) && text(draw(stop)).includes(W.HOME_U3.nodeStopped), 'stopped: one Needs-you row says why and opens the lane’s card; the node only says that it is', need);
  ok(HM.homeNeeds({ presence: { ...base, lane: ON }, now: N }).length === 0 && HM.homeNeeds({ presence: { ...base, lane: { ...ON, checkedAt: ago(50) } }, now: N }).length === 0, 'in step or merely quiet: no need');
  // A computer nobody named.
  const un = clone({ ...base, lane: OFF }); un.others.push({ key: 'u', name: 'Unnamed computer', named: false, backupAt: ago(4320), saves: [sv('codex', 'Codex', 4320)] });
  ok(/Unnamed computer as of its backup 3 days ago/.test(text(draw(un))) && text(nodeOf(draw(un), 'Unnamed computer')).includes('Open The Curator there to name it.') && !/to name it/.test(text(nodeOf(draw(un), 'Mac mini'))), 'an unnamed computer says what to do about it; a named one does not');
  // This computer: the newer of its last save and its last read; never a missing save.
  const line = (o) => HM.presenceModel({ ...base, here: [{ ...base.here[0], ...o }] }, { now: N }).chips[0].line;
  ok(line({}) === 'ticket-search · last read 2 min ago' && line({ lastSavedAt: ago(1) }) === 'ticket-search · last save 1 min ago' && line({ lastSavedAt: null, lastReadAt: undefined }) === 'ticket-search', 'last read or last save, the newer; nothing about a save that is missing');
  ok(line({ state: 'used', inUseNow: false, lastUsedAt: ago(60), lastReadAt: ago(60) }) === 'ticket-search', 'a read as old as "used 1 hr ago" is not said twice');
  // The answer is kept (a minute by the server, longer by Home, which paints its last one first): its own `now` stands still, the person's clock does not.
  const back = (m) => new Date(Date.now() - m * 60000 - 1000).toISOString();
  const kept = { ...base, now: back(30), here: [{ ...base.here[0], state: 'used', inUseNow: false, lastUsedAt: back(90), lastSavedAt: back(40), lastReadAt: undefined }] };
  ok(/last save 40 min ago/.test(HM.presenceModel(kept).chips[0].line), '★ an answer kept for 30 minutes: ages are counted from now, not from when it was made', HM.presenceModel(kept).chips[0].line);

  // Other people.
  const people = [{ person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [sv('codex', 'Codex', 20, { computer: 'ThinkPad', task: task('T-009', 'Highlight matches', 'in-progress') })] },
    { person: 300, name: 'Cara Lund', asOf: ago(4320), confirmation: 'waiting', saves: [sv('antigravity', 'Antigravity', 4320, { computer: 'Studio PC' })] },
    { person: 400, name: 'dan-demo', asOf: null, confirmation: 'never', saves: [] }];
  const teams = [{ domain: 'work', project: 'ticket-search', brain: { id: 'c1', label: 'Platform team' }, repo: 'acme-demo/platform-brain', checkedAt: ago(1) }];
  const P9 = { ...base, lane: ON, people };
  const h9 = draw(P9, { teams }); const t9 = text(h9);
  const routes = h9.split('<div class="hm-pc-route">').slice(1);
  ok(routes.length === 2 && /Your backup/.test(text(routes[0])) && /Mac mini/.test(text(routes[0])) && !/Ben Ito/.test(text(routes[0])) && text(routes[1]).includes('Shared Brain “Platform team” your team’s tasks come and go here checked 1 min ago') && /Ben Ito[^]*Cara Lund/.test(text(routes[1])) && !/Mac mini/.test(text(routes[1])), '★ one node per way to travel, each beside what travels on it', routes.map(text));
  ok(t9.includes('Ben Ito as of their last update, 14 min ago') && /Codex ThinkPad · ticket-search T-009 Highlight matches In progress/.test(t9) && !/(Ben|Cara)[^.]{0,60}(live|in use now|kept in step)/.test(t9), '★ a person is as of their last update, never live, never in step', t9);
  ok(t9.includes('as of their last update, 3 days ago · waiting for GitHub to confirm'), 'a copy GitHub has not confirmed yet: the last confirmed one, said quietly');
  const dan = nodeOf(h9, 'dan-demo');
  ok(text(dan).trim() === 'dan-demo ' + WAITING_FOR_GITHUB && !/data-tx-info|hm-pc-empty|hm-pc-chips/.test(dan), 'never confirmed (owner C3): the name and Setup\'s own words under it, nothing else', text(dan));
  ok(text(nodeOf(draw(P9, { teams, pro: true }), 'dan-demo')).includes(WAITING_FOR_GITHUB), 'the same in Pro');
  ok((t9.match(/waiting for GitHub to confirm/g) || []).length === 2, 'said once for each person it is true of (Cara in her head, Dan under his name)');
  ok(!/acme-demo/.test(t9) && /GitHub · acme-demo\/platform-brain/.test(text(draw(P9, { teams, pro: true }))), 'the repository is Pro’s');
  ok(HM.aliveSentence(HM.presenceModel({ ...P9, teams }, { now: N })) === 'Three people work on project ticket-search', 'the sentence counts you and the people who saved there', HM.aliveSentence(HM.presenceModel({ ...P9, teams }, { now: N })));
  ok(HM.homeNeeds({ presence: P9, now: N }).length === 0, 'people waiting for GitHub are never a need');
  // The same words as the widget’s list.
  const heard = arrivals({ lane: ON, computers: base.others, people, now: N }).others;
  ok(heard.every((x) => text(nodeOf(h9, x.name)).includes((x.name + ' ' + x.words).trim())), 'every head is arrivals()’ own words', heard);
  // Two Shared Brains, and a project whose Shared Brain is not known.
  const two = { ...P9, people: [people[0], { ...people[1], saves: [{ ...people[1].saves[0], project: 'docs-site' }] }] };
  const m2 = HM.presenceModel({ ...two, teams: [...teams, { domain: 'work', project: 'docs-site', brain: { id: 'c2', label: 'Docs' }, repo: 'a/b', checkedAt: null }] }, { now: N });
  ok(m2.teamRoutes.length === 2 && m2.teamRoutes[1].title === 'Shared Brain “Docs”' && m2.teamRoutes[1].checked === '' && m2.teamRoutes[1].people[0].name === 'Cara Lund', 'two Shared Brains: two nodes; a check that never was is not invented', m2.teamRoutes);
  ok(HM.presenceModel(P9, { now: N }).teamRoutes[0].known === false && !/hm-pc-link[^>]*data-pc-team/.test(draw(P9)) && /Ben Ito/.test(text(draw(P9))), 'the Shared Brain could not be read: the people stay, no node is guessed');
  ok(draw({ ...base, lane: OFF, people: [] }) === draw({ ...base, lane: OFF }) && !/hm-pc-team|data-person/.test(h0), '★ no Team project: byte for byte the same map');
  // Another person’s text is text.
  const evil = '<img src=x onerror=alert(1)>';
  const hx = draw({ ...P9, people: [{ ...people[0], name: evil, saves: [{ ...people[0].saves[0], label: evil, computer: evil, project: evil, task: { ...task('T-009', evil, 'in-progress') } }] }] }, { teams: [{ ...teams[0], brain: { id: 'c1', label: evil } }], pro: true });
  ok(!/<img/.test(hx) && (hx.match(/&lt;img/g) || []).length >= 5, 'a name, agent, computer, project, task title and Shared Brain are escaped');
  // A question on a task somebody else plans is theirs to answer.
  ok(HM.taskLineOf(task('T-1', 'x', 'blocked')) === null && /asks you/.test(HM.taskLineOf(task('T-010', 'x', 'blocked')).word) && HM.taskLineOf(task('T-010', 'x', 'blocked', { person: 100, name: 'Ana Kos' })).word === 'Blocked', '"asks you" only when you plan');
  // Motion: a real event of a person travels by the team’s node; nothing is invented for one who is not drawn.
  const ev = (from, to, kind = 'task-moved') => ({ kind, at: ago(0.5), from, to, id: 'T-009' });
  const plan = (e, o) => HM.motionPlan(HM.presenceModel({ ...P9, teams, events: [e] }, { now: N }), o);
  ok(plan(ev('u200:codex@1a2b3c4d', 'claude-code/mbp'))[0].from.where === 'person:200' && plan(ev('u200:codex@1a2b3c4d', 'claude-code/mbp'))[0].kind === 'travel', 'Ben’s report: from his node to the agent here');
  ok(plan(ev('u999:codex@1a2b3c4d', 'claude-code/mbp', 'arrived'))[0].kind === 'update' && plan(ev('u400', 'claude-code/mbp'))[0].kind === 'update', '★ a person who is not drawn, or not confirmed, sends nothing across the map (never the first computer instead)');
  ok(plan(ev('u200', 'claude-code/mbp'), { reduced: true })[0].kind === 'update' && plan(ev('u200', 'claude-code/mbp'), { seen: new Set(plan(ev('u200', 'claude-code/mbp')).map((x) => x.key)) }).length === 0, 'reduced motion: no travel; played once');
}

// ── §15 v4.19.0: the wires and the token over the real markup ──
console.log('\n§15 v4.19.0 — the wires follow the routes');
{
  const css = readFileSync(join(ROOT, 'src/public/next/views/home/home.css'), 'utf8');
  ok(!/\.hm-pc-link \{ display: none/.test(css), 'the door’s node is never hidden on a narrow screen');
  ok(!/hm-sec-aside|hm-pc-waiting/.test(css + readFileSync(join(ROOT, 'src/public/next/views/home/page.js'), 'utf8')), 'what left the page left the code');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
// scripts/test-in-use-count.js — C-3 (owner, 2026-12-03): ONE count.
//
// A harness's problem is a NEED (◆) only while the harness is IN USE on this
// computer (the server's `tools[i].use.inUse`: used within 14 days, saved
// this project here within 30, or added here through the app). Everything
// else goes to "Set up later" — shown, never hidden, never a ◆.
//
// Pinned here, over the 17 real setup payloads in scripts/fixtures/agents-setup:
//   §1  needsItems and setUpLaterItems are EXACT complements (no item in
//       both, none in neither), for every in-use assignment.
//   §2  the four sources of "in use" (used · saved · added · an `other`
//       session named by its save) all count; not in use does not.
//   §3  ONE count: the Projects header/needs home (needsItems), the sidebar
//       and Home (keptReadingNeeds over the same reading), Home's list and
//       the rail's Home ◆ (homeNeeds) agree.
//   §4  never-hide: a not-in-use problem is still SAID — in the grid's cell
//       and in Set up later — in Simple and in Pro.
//   §5  a payload with no verdict (an older server, a kept reading from
//       before v4.12.0) counts as before: nothing silently demoted.
//
// Offline, DOM-free.

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const HM = await import('../src/public/next/views/home/model.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}

const FIX_DIR = join(ROOT, 'scripts/fixtures/agents-setup');
const FIXTURES = readdirSync(FIX_DIR).filter((f) => f.endsWith('.json')).sort()
  .map((f) => ({ name: f, data: JSON.parse(readFileSync(join(FIX_DIR, f), 'utf8')) }));
const MW = { machineWord: 'computer' };
const NOW = Date.parse('2026-12-04T09:12:00.000Z');
const clone = (x) => JSON.parse(JSON.stringify(x));
const withUse = (data, useOf) => {
  const d = clone(data);
  for (const t of d.tools || []) {
    const u = useOf(t.id);
    if (u !== undefined) t.use = u;
  }
  return d;
};
const USE = {
  used: { inUse: true, why: 'used', inUseNow: false, lastUsedAt: '2026-12-01T09:00:00.000Z', lastSavedAt: null },
  saved: { inUse: true, why: 'saved', inUseNow: false, lastUsedAt: null, lastSavedAt: '2026-11-20T09:00:00.000Z' },
  added: { inUse: true, why: 'added', inUseNow: false, lastUsedAt: null, lastSavedAt: null },
  // (d) an `other`-labelled session named by its save: the server says "saved"
  // with the save's own time — the page reads only the verdict.
  otherSaved: { inUse: true, why: 'saved', inUseNow: false, lastUsedAt: null, lastSavedAt: '2026-12-04T08:00:00.000Z' },
  idle: { inUse: false, why: null, inUseNow: false, lastUsedAt: '2026-09-29T10:00:00.000Z', lastSavedAt: null },
};
const ids = (list) => list.map((it) => it.reason + '|' + (it.tools || []).join(','));

// ── §1 complements ─────────────────────────────────────────────────────────
console.log('\n§1 needsItems and setUpLaterItems are exact complements');
let withHarnessNeeds = 0;
for (const f of FIXTURES) {
  const tools = (f.data.tools || []).map((t) => t.id);
  // every assignment of in use / not in use over the fixture's harnesses
  const n = tools.length;
  let allGood = true;
  let fullCount = null;
  for (let mask = 0; mask < (1 << n); mask++) {
    const d = withUse(f.data, (id) => (mask & (1 << tools.indexOf(id)) ? USE.used : USE.idle));
    const need = M.needsItems(d, MW);
    const later = M.setUpLaterItems(d, MW);
    const a = new Set(ids(need));
    const both = ids(later).filter((x) => a.has(x));
    const allIn = M.needsItems(withUse(f.data, () => USE.used), MW).length;
    if (fullCount === null) fullCount = allIn;
    if (both.length || need.length + later.length !== allIn) allGood = false;
    // a not-in-use harness is never named by a need
    for (const it of need) for (const id of it.tools || []) {
      const t = d.tools.find((x) => x.id === id);
      if ((it.tools || []).every((x) => d.tools.find((y) => y.id === x).use.inUse === false)) allGood = false;
      void t;
    }
  }
  if (fullCount > 0 && M.needsItems(withUse(f.data, () => USE.idle), MW).length < fullCount) withHarnessNeeds++;
  ok(allGood, f.name + ': for all ' + (1 << n) + ' assignments, needs ∩ later = ∅ and needs + later = every item');
}
ok(withHarnessNeeds >= 8, 'the corpus exercises it: ' + withHarnessNeeds + ' fixtures have a harness need that turns into Set up later', withHarnessNeeds);

// ── §2 the four sources of in use ─────────────────────────────────────────
console.log('\n§2 used · saved · added · an `other` session named by its save — all count; not in use does not');
const needy = FIXTURES.find((f) => f.name === 'skills-stale.json') || FIXTURES[0];
const full = M.needsItems(withUse(needy.data, () => USE.used), MW).length;
ok(full > 0, 'skills-stale has needs when every harness is in use', full);
for (const k of ['used', 'saved', 'added', 'otherSaved']) {
  ok(M.needsItems(withUse(needy.data, () => USE[k]), MW).length === full, '(' + k + ') counts as in use: ' + full + ' need(s)');
}
const idleN = M.needsItems(withUse(needy.data, () => USE.idle), MW);
ok(idleN.every((it) => !(it.tools || []).length), '(not in use) no harness need is left — only project-level ones', ids(idleN));
ok(M.setUpLaterItems(withUse(needy.data, () => USE.idle), MW).length === full - idleN.length, '…and every one of them is in Set up later');

// ── §3 ONE count ──────────────────────────────────────────────────────────
console.log('\n§3 ONE count: needs home, sidebar/Home (kept reading), Home list and the rail agree');
for (const f of FIXTURES) {
  const tools = (f.data.tools || []).map((t) => t.id);
  for (const [label, useOf] of [['all in use', () => USE.used], ['none in use', () => USE.idle], ['first only', (id) => (id === tools[0] ? USE.used : USE.idle)]]) {
    const reading = withUse(f.data, useOf);
    const needsHome = M.needsItems(reading, { pro: false, machineWord: 'computer' }).length;
    const kept = M.keptReadingNeeds(reading, new Date(NOW - 60000).toISOString(), NOW);
    const homeRows = HM.homeNeeds({ now: NOW, projects: [{ domain: 'projects', project: 'p', needs: kept.reasons, needRows: kept.rows, keptAt: new Date(NOW - 60000).toISOString(), lastWriteAt: null }] });
    const homeCount = HM.needsCount ? HM.needsCount(homeRows) : homeRows.length;
    const sidebar = kept.count;
    const same = needsHome === kept.count && sidebar === needsHome && homeCount === needsHome;
    if (!same || label === 'all in use') ok(same, f.name + ' (' + label + '): needs home ' + needsHome + ' = kept ' + kept.count + ' = Home ' + homeCount);
  }
}
// Dumb cross-check: count ◆ problems by hand on one fixture — every to-fix
// line that names a harness in use, plus project-level lines.
{
  const reading = withUse(needy.data, (id) => (id === 'claude-code' ? USE.used : USE.idle));
  const items = M.needsItems(reading, MW);
  const named = new Set(items.flatMap((it) => it.tools || []));
  ok(!named.has('antigravity'), 'cross-check: the idle harness (antigravity) is named by no need', [...named]);
  const later = M.setUpLaterItems(reading, MW);
  ok(later.every((it) => (it.tools || []).includes('antigravity')), 'cross-check: every Set up later item names the idle harness', ids(later));
}

// ── §4 never-hide ─────────────────────────────────────────────────────────
console.log('\n§4 never-hide: a not-in-use problem is still said, in both modes');
for (const pro of [false, true]) {
  const reading = withUse(needy.data, () => USE.idle);
  const g = M.harnessGrid(reading, { ...MW, pro, now: NOW });
  const later = g.rows.filter((r) => r.later);
  ok(later.length === reading.tools.length && later.every((r) => /^Set up later/.test(r.cells.here.text) && r.cells.here.kind !== 'needs-you'),
    (pro ? 'Pro' : 'Simple') + ': every idle harness reads "Set up later…" in its cell, never ◆', later.map((r) => r.cells.here));
  const sk = later.find((r) => r.id === 'antigravity') || later[0];
  ok(/· (Skills old|No skills|Instructions old|No instructions|Not connected)/.test(sk.cells.here.text), (pro ? 'Pro' : 'Simple') + ': the reason word is kept in the cell (' + sk.cells.here.text + ')');
  ok(M.setUpLaterItems(reading, { ...MW, pro }).length > 0, (pro ? 'Pro' : 'Simple') + ': Set up later carries the problems');
}

// ── §5 no verdict ⇒ as before ─────────────────────────────────────────────
console.log('\n§5 a payload with no in-use verdict counts as before');
for (const f of FIXTURES) {
  const before = M.needsItems(f.data, MW).length;
  ok(before === M.needsItems(withUse(f.data, () => USE.used), MW).length && M.setUpLaterItems(f.data, MW).length === 0,
    f.name + ': no `use` → ' + before + ' need(s), nothing in Set up later');
}
ok(M.toolInUse({ id: 'x' }) === null && M.toolInUse({ id: 'x', use: { inUse: 'yes' } }) === null && M.toolInUse({ id: 'x', use: { inUse: false } }) === false,
  'toolInUse reads only a boolean verdict');

// ── §6 the header's resumes sentence reads the same in-use rule ──────────
// (integration screen note C1, 2026-12-04: the a1 header said "Antigravity
// and Claude Code resume from Antigravity's note" while the grid set
// Antigravity aside as "Set up later".)
console.log('\n§6 the header sentence never names a set-aside harness as resuming');
{
  const read = { scopes: [{ scope: 'main', machine: 'm', writtenAgeSeconds: 60, agent: 'someone' }] };
  let tried = 0;
  for (const f of FIXTURES) {
    const rows = M.harnessRows(f.data, MW).filter((r) => r.kind === 'ready');
    if (!rows.length) continue;
    const target = rows[0];
    const inUse = withUse(f.data, () => USE.used);
    const idle = withUse(f.data, (id) => (id === target.id ? USE.idle : USE.used));
    const sIn = M.statusSentence({ read, harnessRows: M.harnessRows(inUse, MW), machineWord: 'computer' });
    const sIdle = M.statusSentence({ read, harnessRows: M.harnessRows(idle, MW), machineWord: 'computer' });
    const said = (s) => new RegExp('(^|, | and )' + target.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( resume| can continue|,| and )').test(s); // v4.13.0 (P3): "… can continue from …’s handoff"
    ok(said(sIn), f.name + ': control — in use, ' + target.label + ' is named as resuming', sIn);
    ok(!said(sIdle), f.name + ': set up later, ' + target.label + ' is NOT named as resuming', sIdle);
    tried++;
  }
  ok(tried > 0, 'at least one real payload has a ready harness to test (' + tried + ')');
}

// ── §7 no scope name in Simple's grid (screen note C2) ───────────────────
console.log('\n§7 the grid names no scope in Simple; Pro does');
{
  const cellTexts = (g) => (g ? g.rows.flatMap((r) => Object.values(r.cells).map((c) => (c && c.text) || '')) : []);
  let simpleQuoted = []; let proQuoted = 0; let anotherName = 0;
  for (const f of FIXTURES) {
    const s = cellTexts(M.harnessGrid(f.data, { ...MW, pro: false, now: NOW }));
    simpleQuoted = simpleQuoted.concat(s.filter((t) => /[“”]/.test(t)).map((t) => f.name + ': ' + t));
    anotherName += s.filter((t) => / under another name$/.test(t)).length;
    proQuoted += cellTexts(M.harnessGrid(f.data, { ...MW, pro: true, now: NOW })).filter((t) => / under the name “[^”]+”$/.test(t)).length;
  }
  ok(simpleQuoted.length === 0, 'Simple: no grid cell quotes a scope name', simpleQuoted);
  ok(anotherName > 0, 'Simple: a save under another scope reads "under another name" (' + anotherName + ' cells)');
  ok(proQuoted > 0 && proQuoted <= anotherName, 'Pro: those cells name the scope when the save has one (' + proQuoted + ' of ' + anotherName + ')');
}

// Fix round 1 (cold gate 9): after "‹Harness›: " the reason goes on in lower case ("Antigravity: its skills…").
{
  const caps = [];
  for (const f of FIXTURES) for (const it of M.needsItems(f.data, { pro: false, machineWord: 'computer' })) {
    if (/^[^:]+: [A-Z][a-z]/.test(String(it.reason || '')) && !/: (The Curator|GitHub|Claude|AGENTS|CLAUDE)/.test(it.reason)) caps.push(f.name + ': ' + it.reason);
  }
  ok(caps.length === 0, 'gate 9: no need reads "‹Harness›: Its …" — lower case after the colon (' + FIXTURES.length + ' real payloads)', caps.join(' | '));
}

// ── v4.17.0 (package B, contract §3.3) — ONE WORLD, FOUR SURFACES ──────────
// scripts/fixtures/setup-api/v2/marks-world.json is fed to every surface that
// answers "where does this project stand here": projectMark itself, Setup's
// Agents' brain rows (routes/setup-overview.js agentsSection — the server's
// real builder), and Home's card (home/model.js homeCards). They must say the
// same kind, count and word. The sidebar ◆ and the project header call
// projectMark once P1 rewires them (package P1 owns those files); until then
// Home's card is checked on every project whose needs it already reads the
// ONE way — the two it does not yet (A9 "Skills old" never a need; "Waiting
// for its first handoff") are P1's rewire, named here so they cannot hide.
{
  const PM = await import('../src/public/next/shared/project-mark.js');
  const OV = await import('../src/routes/setup-overview.js');
  const MW4 = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/setup-api/v2/marks-world.json'), 'utf8'));
  const now = Date.parse(MW4.now);
  // v4.17.0 (package P1): Home's card now asks projectMark (home/model.js countedNeedRows) — nothing waits for P1's rewire.
  const P1_REWIRES = new Set([]);
  let setupSame = 0;
  let homeSame = 0;
  const diffs = [];
  for (const { input, expected } of MW4.projects) {
    const key = input.domain + '/' + input.project;
    const mark = PM.projectMark(input, { snoozed: MW4.snoozed, now, hereName: MW4.computer });
    const sec = OV.agentsSection([{ ...input, lastUsedAt: null, lastWriteAt: null, use: null, entry: input.checkedAt ? { needs: input.needRows, checkedAt: input.checkedAt } : null }], { now, hereName: MW4.computer, snoozed: MW4.snoozed });
    const row = [...sec.items, ...((sec.fold && sec.fold.items) || [])][0];
    if (JSON.stringify(row.mark) === JSON.stringify(mark) && JSON.stringify(mark) === JSON.stringify(expected)) setupSame++;
    else diffs.push('setup ' + key + ': ' + JSON.stringify(row.mark.word));
    if (P1_REWIRES.has(key)) continue;
    const homeP = { domain: input.domain, project: input.project, lastWriteAt: '2026-12-11T09:00:00.000Z', resumes: true, keptAt: input.checkedAt,
      savedAnywhere: input.savedAnywhere, inUse: input.inUse, knowledgeOnly: input.knowledgeOnly,
      needs: input.checkedAt ? input.needRows.map((r) => r.reason) : null,
      needRows: input.checkedAt ? input.needRows.map((r) => ({ title: r.reason, reason: r.reason, tool: r.tool || null, needId: r.needId, kind: r.needId === 'sync-incoming' ? 'sync-incoming' : null })) : undefined };
    const snz = MW4.snoozed.map((k) => ({ key: k }));
    const card = HM.homeCards({ projects: [homeP], snoozed: snz, now }).agents.rows[0];
    if (card && card.word === expected.word.simple) homeSame++;
    else diffs.push('home ' + key + ': "' + (card && card.word) + '" vs "' + expected.word.simple + '"');
  }
  ok(setupSame === MW4.projects.length, '★ v4.17.0 one world: Setup\'s rows carry projectMark\'s answer, exactly, for all ' + MW4.projects.length + ' projects', diffs);
  ok(homeSame === MW4.projects.length - P1_REWIRES.size, '★ v4.17.0 one world: Home\'s card says the same word as projectMark (' + homeSame + ' projects; ' + [...P1_REWIRES].join(', ') + ' wait for P1\'s rewire)', diffs);
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);

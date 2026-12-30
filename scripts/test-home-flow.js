#!/usr/bin/env node
/**
 * test-home-flow.js — OFFLINE, no browser (v4.26.0): Pro's Home "Who is working where" flow
 * (views/home/pictures/who-flow.js whoFacts + planWho, who-model.js whoLines + ideas,
 * brain/cloud-connector-state.js). Every clever check stands beside a dumb cross-check.
 */
import { register } from 'node:module';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

globalThis.__ccFake = { node: { setUp: false }, ideas: [] };
const CC_STUB_CFG = 'export async function cloudNodeState(){ return globalThis.__ccFake.node; }';
const CC_STUB_HOME = 'export async function phoneIdeas(){ return globalThis.__ccFake.ideas; }';
register('data:text/javascript,' + encodeURIComponent(
  'export async function resolve(s,c,n){'
  + 'if (c.parentURL && c.parentURL.endsWith("/brain/cloud-connector-state.js")) {'
  + '  if (s === "./cloud-config.js") return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(CC_STUB_CFG) + '), shortCircuit: true };'
  + '  if (s === "./cloud-home.js") return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(CC_STUB_HOME) + '), shortCircuit: true };'
  + '}'
  + 'return n(s,c); }'
));

const { createNews, MOST } = await import('../src/public/next/shared/live-flow.js');
const WM = await import('../src/public/next/views/home/pictures/who-model.js');
const { whoHtml } = await import('../src/public/next/views/home/pictures/who.js');
const WF = await import('../src/public/next/views/home/pictures/who-flow.js');
const { PHONE_AND_WEB } = await import('../src/public/next/shared/words.js');
const { cloudConnectorState } = await import('../src/brain/cloud-connector-state.js');

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const clone = (x) => JSON.parse(JSON.stringify(x));
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = Date.parse('2026-12-29T10:00:00.000Z');
const ago = (sec) => new Date(NOW - sec * 1000).toISOString();

function basePresence() {
  return {
    ok: true,
    now: ago(0),
    thisComputer: { name: 'MacBook Pro' },
    here: [
      { id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(90), lastSavedAt: ago(300), agent: 'claude-code/mbp', project: { domain: 'projects', project: 'curator' }, task: { id: 'T-001', title: 'Header', state: 'in-progress', project: 'curator' } },
      { id: 'codex', label: 'Codex', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(120), lastSavedAt: ago(400), agent: 'codex/mbp', project: { domain: 'projects', project: 'curator' }, task: null },
    ],
    hereIdle: [],
    others: [
      { key: 'm1', name: 'Mac mini', named: true, backupAt: ago(600), sentAt: ago(600), saves: [{ harnessId: 'opencode', label: 'OpenCode', at: ago(600), domain: 'projects', project: 'curator', agent: 'opencode/m1' }] },
      { key: 'm2', name: 'Studio PC', named: true, backupAt: ago(900), sentAt: ago(900), saves: [{ harnessId: 'cursor', label: 'Cursor', at: ago(900), domain: 'projects', project: 'curator', agent: 'cursor/m2' }] },
    ],
    lane: { on: true, backupConnected: true, checkedAt: ago(30), arrivedAt: ago(600) },
    events: [],
  };
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 first reading and identical reading say nothing');
{
  const news = createNews();
  const p = basePresence();
  const first = news.see('home', WF.whoFacts({ presence: p }, NOW));
  const same = news.see('home', WF.whoFacts({ presence: clone(p) }, NOW));
  ok(first.length === 0 && same.length === 0, '★ first reading learns silently; identical second reading says nothing', [first, same]);
  // Dumb cross-check: a real change on the third reading IS reported.
  const p3 = clone(p);
  p3.here[1].lastUsedAt = ago(5);
  const changed = news.see('home', WF.whoFacts({ presence: p3 }, NOW));
  ok(changed.length === 1 && changed[0].id === 'ask:codex', 'cross-check: a changed timestamp on the next reading is caught', changed);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 an ask: out and back on that row’s line');
{
  const news = createNews();
  const p0 = basePresence();
  news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  const p1 = clone(p0);
  p1.here[1].lastUsedAt = ago(4);
  const fresh = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const m = WM.whoModel(p1, { now: NOW });
  const stories = WF.planWho(fresh, [], m);
  ok(stories.length === 1 && stories[0].breathe === 'a:codex'
    && JSON.stringify(stories[0].steps) === JSON.stringify([{ line: 'a:codex', label: '?' }, { line: 'a:codex', back: true, icon: 'page' }]),
    '★ ask: breathe + out with ? + back with page on a:codex', stories);
  // Dumb cross-check: an ask for an agent not drawn on screen plans nothing.
  ok(WF.planWho([{ id: 'ask:ghost', is: ago(1), kind: 'ask', at: 'ghost', time: ago(1) }], [], m).length === 0,
    'cross-check: an unknown agent id plans no story');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 a save: one journey, and no ask beside it');
{
  const news = createNews();
  const p0 = basePresence();
  news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  const p1 = clone(p0);
  p1.here[1].lastUsedAt = ago(3);
  p1.here[1].lastSavedAt = ago(3);
  const fresh = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const m = WM.whoModel(p1, { now: NOW });
  const stories = WF.planWho(fresh, [], m);
  ok(fresh.length === 2 && stories.length === 1 && !stories[0].breathe
    && JSON.stringify(stories[0].steps) === JSON.stringify([{ line: 'a:codex', icon: 'handoff' }]),
    '★ save + ask on same row: ONE handoff journey, and no ask beside it', stories);
  // Dumb cross-check: codex saves while claude-code asks → both plan (one save, one ask).
  const p2 = clone(p1);
  p2.here[1].lastSavedAt = ago(1);
  p2.here[0].lastUsedAt = ago(1);
  const fresh2 = news.see('home', WF.whoFacts({ presence: p2 }, NOW));
  const both = WF.planWho(fresh2, [], WM.whoModel(p2, { now: NOW }));
  ok(both.length === 2 && both.some((s) => s.steps.length === 1 && s.steps[0].line === 'a:codex') && both.some((s) => s.steps.length === 2 && s.steps[0].line === 'a:claude-code'),
    'cross-check: a save on one agent never suppresses an ask on another', both);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 a task handed over');
{
  const news = createNews();
  const p0 = basePresence();
  news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  const p1 = clone(p0);
  p1.here[0].task = { id: 'T-006', title: 'Filter', state: 'in-review', project: 'curator' };
  p1.events = [{ kind: 'task-moved', at: ago(10), id: 'T-006', from: 'opencode/m1', to: 'claude-code/mbp' }];
  const fresh = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const m = WM.whoModel(p1, { now: NOW });
  const stories = WF.planWho(fresh, WM.motionPlan(m), m);
  ok(stories.length === 1 && stories[0].slide === 'a:claude-code'
    && JSON.stringify(stories[0].steps) === JSON.stringify([
      { line: 'pc:m1', back: true, label: 'T-006' },
      { line: 'out', back: true, label: 'T-006' },
      { line: 'a:claude-code', back: true, label: 'T-006' },
    ]),
    '★ task handed over from Mac mini: pc:m1 back → out back → a:claude-code back + slide', stories);

  // Handed over from another agent on THIS computer.
  const p2 = clone(p1);
  p2.here[0].task = { id: 'T-007', title: 'Polish', state: 'in-review', project: 'curator' };
  p2.events = [{ kind: 'task-moved', at: ago(5), id: 'T-007', from: 'codex/mbp', to: 'claude-code/mbp' }];
  const fresh2 = news.see('home', WF.whoFacts({ presence: p2 }, NOW));
  const m2 = WM.whoModel(p2, { now: NOW });
  const sLocal = WF.planWho(fresh2, WM.motionPlan(m2), m2);
  ok(sLocal.length === 1 && JSON.stringify(sLocal[0].steps) === JSON.stringify([
    { line: 'a:codex', label: 'T-007' },
    { line: 'a:claude-code', back: true, label: 'T-007' },
  ]), 'task handed over locally: a:codex → a:claude-code back', sLocal);

  // Dumb cross-check: a new task with no task-moved event still lands on the receiver row.
  const p3 = clone(p2);
  p3.here[0].task = { id: 'T-008', title: 'Solo', state: 'in-progress', project: 'curator' };
  p3.events = [];
  const fresh3 = news.see('home', WF.whoFacts({ presence: p3 }, NOW));
  const sSolo = WF.planWho(fresh3, [], WM.whoModel(p3, { now: NOW }));
  ok(sSolo.length === 1 && JSON.stringify(sSolo[0].steps) === JSON.stringify([{ line: 'a:claude-code', back: true, label: 'T-008' }]),
    'cross-check: a task without a sender event arrives on the receiver line alone', sSolo);

  // Same task id, new state: no travelling sign, only slide on that agent's row.
  const p4 = clone(p3);
  p4.here[0].task = { id: 'T-008', title: 'Solo', state: 'in-review', project: 'curator' };
  const fresh4 = news.see('home', WF.whoFacts({ presence: p4 }, NOW));
  const sState = WF.planWho(fresh4, [], WM.whoModel(p4, { now: NOW }));
  ok(fresh4.length === 1 && fresh4[0].id === 'state:claude-code'
    && sState.length === 1 && sState[0].steps.length === 0 && sState[0].slide === 'a:claude-code',
    '★ same task, new state: no travelling sign, only slide on a:claude-code', { fresh4, sState });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 arrival: that computer’s line then out, both back; unchanged computer never moves');
{
  const news = createNews();
  const p0 = basePresence();
  news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  const p1 = clone(p0);
  p1.others[0].saves[0].at = ago(8); // Mac mini changed; Studio PC (m2) did not
  const fresh = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const m = WM.whoModel(p1, { now: NOW });
  const stories = WF.planWho(fresh, [], m);
  ok(stories.length === 1 && stories[0].glow === 'here'
    && JSON.stringify(stories[0].steps) === JSON.stringify([
      { line: 'pc:m1', back: true, icon: 'handoff' },
      { line: 'out', back: true, icon: 'handoff' },
    ]),
    '★ arrival from Mac mini: pc:m1 back, then out back, glow here; Studio PC never moves', stories);
  ok(!stories.some((s) => s.steps.some((st) => st.line === 'pc:m2')), 'unchanged computer (pc:m2) has no step');

  // Dumb cross-check: when Studio PC changes next, pc:m2 moves and pc:m1 does not.
  const p2 = clone(p1);
  p2.others[1].saves[0].at = ago(2);
  const fresh2 = news.see('home', WF.whoFacts({ presence: p2 }, NOW));
  const s2 = WF.planWho(fresh2, [], WM.whoModel(p2, { now: NOW }));
  ok(s2.length === 1 && s2[0].steps[0].line === 'pc:m2' && s2[0].steps[0].back === true && s2[0].steps[1].line === 'out' && s2[0].steps[1].back === true,
    'cross-check: Studio PC moves when its save changes, Mac mini stays still', s2);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 more than three at once: the newest three');
{
  const m = WM.whoModel({
    ...basePresence(),
    here: ['a1', 'a2', 'a3', 'a4'].map((id) => ({ id, label: id.toUpperCase(), kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(10) })),
  }, { now: NOW });
  const five = [
    { id: 'save:a1', is: ago(50), kind: 'save', at: 'a1', time: ago(50) },
    { id: 'save:a2', is: ago(40), kind: 'save', at: 'a2', time: ago(40) },
    { id: 'save:a3', is: ago(30), kind: 'save', at: 'a3', time: ago(30) },
    { id: 'save:a4', is: ago(20), kind: 'save', at: 'a4', time: ago(20) },
    { id: 'pc:m1', is: ago(10), kind: 'arrive', at: 'm1', time: ago(10) },
  ];
  // Dumb cross-check: every one of the 5 would plan alone.
  ok(five.every((f) => WF.planWho([f], [], m).length === 1), 'cross-check: each of the 5 facts is valid on its own');
  const capped = WF.planWho(five, [], m);
  ok(capped.length === MOST && MOST === 3 && capped.map((s) => s.key.split('|')[0]).join() === 'save:a3,save:a4,pc:m1',
    '★ 5 at once: capped to newest 3 (a3, a4, pc:m1)', capped.map((s) => s.key));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 an idea from the phone: Claude & ChatGPT box, "left an idea", not in whereSentence or counts');
{
  const pBase = basePresence();
  const mBase = WM.whoModel(pBase, { now: NOW });
  const pIdea = {
    ...clone(pBase),
    cloud: { setUp: true, ideas: [{ domain: 'projects', project: 'exhibit-site', at: ago(120), harness: 'claude', label: 'Claude' }] },
  };
  const mIdea = WM.whoModel(pIdea, { now: NOW });
  const cloudBox = mIdea.others.find((c) => c.cloud);
  ok(!!cloudBox && cloudBox.name === PHONE_AND_WEB && cloudBox.saves.length === 1 && /left an idea/.test(cloudBox.saves[0].rest),
    '★ idea makes the Claude & ChatGPT box with "left an idea"', cloudBox);
  const h = whoHtml(mIdea, {});
  ok(h.includes('hw-cloud') && words(h).includes(PHONE_AND_WEB) && /left an idea/.test(words(h)), 'rendered with hw-cloud and "left an idea"');
  ok(WM.whereSentence(mIdea) === WM.whereSentence(mBase), '★ whereSentence is unchanged (not counted)', [WM.whereSentence(mIdea), WM.whereSentence(mBase)]);
  ok(mIdea.chips.length === mBase.chips.length && mIdea.others.filter((c) => !c.cloud).length === mBase.others.filter((c) => !c.cloud).length,
    'no agent or computer count changes');
  // Cloud line runs backup → box like any computer's, so an arrival goes back along it with icon 'phone'.
  const cloudLine = WM.whoLines(mIdea).find((l) => l.id === 'pc:cloud');
  ok(cloudLine && cloudLine.from === 'backup' && cloudLine.to === 'pc:cloud' && cloudLine.tone === 'on', 'the line of Claude & ChatGPT goes backup → its box', cloudLine);
  const offLine = WM.whoLines({ ...mIdea, cloudSetUp: false }).find((l) => l.id === 'pc:cloud');
  ok(offLine && offLine.tone === 'idle', 'and it is dashed while Claude & ChatGPT is not set up here', offLine);
  const newsCloud = createNews();
  newsCloud.see('home', WF.whoFacts({ presence: pBase }, NOW));
  const freshCloud = newsCloud.see('home', WF.whoFacts({ presence: pIdea }, NOW));
  const sCloud = WF.planWho(freshCloud, [], mIdea);
  ok(sCloud.length === 1 && JSON.stringify(sCloud[0].steps) === JSON.stringify([
    { line: 'pc:cloud', back: true, icon: 'phone' },
    { line: 'out', back: true, icon: 'phone' },
  ]), '★ arrival from Claude & ChatGPT travels with icon phone, never handoff', sCloud);
  // Dumb cross-check: adding a real computer with a save DOES change whereSentence.
  const pReal = clone(pBase);
  pReal.others.push({ key: 'm3', name: 'Linux Box', backupAt: ago(60), saves: [{ harnessId: 'codex', label: 'Codex', at: ago(60), domain: 'projects', project: 'curator' }] });
  ok(WM.whereSentence(WM.whoModel(pReal, { now: NOW })) !== WM.whereSentence(mBase), 'cross-check: a real computer’s save changes whereSentence');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 no backup: no line to it');
{
  const pNo = clone(basePresence());
  pNo.lane = { on: false, backupConnected: false };
  const mNo = WM.whoModel(pNo, { now: NOW });
  const linesNo = WM.whoLines(mNo);
  ok(!linesNo.some((l) => l.id === 'out' || l.id.startsWith('pc:')) && linesNo.every((l) => l.id.startsWith('a:')),
    '★ no backup: no out line and no pc:* lines (only local agent lines)', linesNo);
  ok(WF.planWho([{ id: 'pc:m1', is: ago(5), kind: 'arrive', at: 'm1', time: ago(5) }], [], mNo).length === 0,
    'no backup: an arrival plans no journey');
  // Dumb cross-check: with backup connected, out and pc:* lines ARE drawn and arrival plans.
  const linesYes = WM.whoLines(WM.whoModel(basePresence(), { now: NOW }));
  ok(linesYes.some((l) => l.id === 'out') && linesYes.some((l) => l.id === 'pc:m1'),
    'cross-check: with backup connected, out and pc:m1 exist', linesYes.map((l) => l.id));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 brain/cloud-connector-state.js — passes ideas, set up or not');
{
  const sample = [{ domain: 'projects', project: 'curator', at: ago(60), harness: 'claude', label: 'Claude' }];
  globalThis.__ccFake = { node: { setUp: false }, ideas: sample };
  // Ideas are read only where a save once came home: a knowledge folder without that record, then with it.
  const { mkdtempSync, mkdirSync, rmSync } = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { __setDomainsDirOverride, getDomainsDir } = await import('../src/brain/config.js');
  const { cloudSavesDir } = await import('../src/brain/paths.js');
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'home-flow-'));
  __setDomainsDirOverride(tmp);
  ok(JSON.stringify(await cloudConnectorState()) === '{"setUp":false}', '★ no save ever came home: the ideas are not looked for');
  mkdirSync(cloudSavesDir(getDomainsDir()), { recursive: true });
  const off = await cloudConnectorState();
  ok(off.setUp === false && !('asOfBackup' in off) && off.ideas && off.ideas.length === 1, '★ not set up (removed): an idea that is here is still passed', off);
  const gone = WM.whoModel({ ...basePresence(), others: [], cloud: off }, { now: NOW });
  ok(gone.others.some((c) => c.cloud && c.saves.some((s) => s.idea && s.proj === 'curator')) && gone.cloudSetUp === false,
    '★ and Home draws the Claude & ChatGPT box for it, as not set up', gone.others);
  globalThis.__ccFake = { node: { setUp: false }, ideas: [] };
  ok(JSON.stringify(await cloudConnectorState()) === '{"setUp":false}', 'not set up and no idea: { setUp: false }, no box');

  globalThis.__ccFake = { node: { setUp: true, asOfBackup: ago(300) }, ideas: sample };
  const on = await cloudConnectorState();
  ok(on.setUp === true && on.asOfBackup === ago(300) && Array.isArray(on.ideas) && on.ideas.length === 1 && on.ideas[0].project === 'curator',
    '★ set up with ideas: passes ideas and asOfBackup through', on);

  // Dumb cross-check: set up with no ideas omits the ideas field.
  globalThis.__ccFake = { node: { setUp: true }, ideas: [] };
  const empty = await cloudConnectorState();
  ok(empty.setUp === true && !('ideas' in empty), 'cross-check: set up with no ideas omits ideas', empty);
  __setDomainsDirOverride(null);
  rmSync(tmp, { recursive: true, force: true });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 one save, one story: task from another computer or person leaves out its arrival');
{
  const news = createNews();
  const p0 = basePresence();
  news.see('home', WF.whoFacts({ presence: p0 }, NOW));
  const p1 = clone(p0);
  p1.others[0].saves[0].at = ago(5);
  p1.here[0].task = { id: 'T-009', title: 'Sync', state: 'in-review', project: 'curator' };
  p1.events = [{ kind: 'task-moved', at: ago(5), id: 'T-009', from: 'opencode/m1', to: 'claude-code/mbp' }];
  const fresh = news.see('home', WF.whoFacts({ presence: p1 }, NOW));
  const m = WM.whoModel(p1, { now: NOW });
  const stories = WF.planWho(fresh, WM.motionPlan(m), m);
  ok(fresh.some((f) => f.id === 'pc:m1') && fresh.some((f) => f.id === 'task:claude-code')
    && stories.length === 1 && stories[0].slide === 'a:claude-code' && stories[0].steps[0].line === 'pc:m1'
    && !stories.some((s) => s.glow === 'here'),
    '★ task from Mac mini + Mac mini save in same reading: ONE task story, no arrival beside it', stories);

  // Dumb cross-check: a save from a DIFFERENT computer (Studio PC) in the same reading still arrives.
  const p2 = clone(p1);
  p2.others[0].saves[0].at = ago(2);
  p2.others[1].saves[0].at = ago(2);
  p2.here[0].task = { id: 'T-010', title: 'Next', state: 'in-review', project: 'curator' };
  p2.events = [{ kind: 'task-moved', at: ago(2), id: 'T-010', from: 'opencode/m1', to: 'claude-code/mbp' }];
  const fresh2 = news.see('home', WF.whoFacts({ presence: p2 }, NOW));
  const m2 = WM.whoModel(p2, { now: NOW });
  const stories2 = WF.planWho(fresh2, WM.motionPlan(m2), m2);
  ok(stories2.length === 2
    && stories2.some((s) => s.slide === 'a:claude-code' && s.steps[0].line === 'pc:m1')
    && stories2.some((s) => s.glow === 'here' && s.steps[0].line === 'pc:m2')
    && !stories2.some((s) => s.glow === 'here' && s.steps[0].line === 'pc:m1'),
    'cross-check: another computer (pc:m2) still gets its arrival while pc:m1 is dropped', stories2);

  // Same rule for a person on a team route.
  const newsP = createNews();
  const p3 = clone(basePresence());
  p3.teams = [{ domain: 'projects', project: 'curator', brain: { id: 'design', label: 'Design' } }];
  p3.people = [{ person: 200, name: 'Ana', confirmation: 'confirmed', asOf: ago(600), saves: [{ harnessId: 'codex', label: 'Codex', at: ago(600), domain: 'projects', project: 'curator' }] }];
  newsP.see('home', WF.whoFacts({ presence: p3 }, NOW));
  const p4 = clone(p3);
  p4.people[0].saves[0].at = ago(4);
  p4.here[0].task = { id: 'T-011', title: 'Review', state: 'in-review', project: 'curator' };
  p4.events = [{ kind: 'task-moved', at: ago(4), id: 'T-011', from: 'u200:codex@1a2b3c4d', to: 'claude-code/mbp' }];
  const freshP = newsP.see('home', WF.whoFacts({ presence: p4 }, NOW));
  const mP = WM.whoModel(p4, { now: NOW });
  const storiesP = WF.planWho(freshP, WM.motionPlan(mP), mP);
  ok(freshP.some((f) => f.id === 'person:200') && freshP.some((f) => f.id === 'task:claude-code')
    && storiesP.length === 1 && storiesP[0].steps[0].line === 'person:200' && !storiesP.some((s) => s.glow === 'here'),
    'task from person:200 + save from person:200: ONE task story, no arrival beside it', storiesP);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§11 fake layer: stories wait for a backup run; newest run wins; disconnected map drops waiting');
{
  const flights = [];
  const started = [];
  const makeNode = (tag) => {
    const attrs = {};
    const children = [];
    let anim = null;
    const node = {
      tagName: tag,
      className: '',
      innerHTML: '',
      textContent: '',
      isConnected: true,
      style: {},
      classList: { add() {}, remove() {} },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return k in attrs ? attrs[k] : null; },
      appendChild(c) { children.push(c); return c; },
      remove() { node.isConnected = false; },
      animate() {
        if (!anim) {
          let finish;
          const finished = new Promise((res) => { finish = res; });
          const b = children.find((c) => c.tagName === 'b');
          const rec = { line: attrs['data-sign'] || '', label: b ? b.textContent : '', finish };
          started.push(rec);
          flights.push(rec);
          anim = { finished };
        }
        return anim;
      },
    };
    return node;
  };
  const makeMap = (lineIds = ['out', 'a:codex', 'a:claude-code']) => {
    const paths = lineIds.map((id) => ({
      getAttribute(k) { return k === 'data-line' ? id : k === 'd' ? 'M0 10 H100' : null; },
      classList: { add() {}, remove() {} },
    }));
    const signs = { appendChild() {} };
    const layer = {
      isConnected: true,
      getBoundingClientRect: () => ({ width: 600, height: 200, left: 0, top: 0, right: 600, bottom: 200 }),
      animate() { return { finished: Promise.resolve() }; },
      querySelector(sel) { return sel === '.kl-signs' ? signs : null; },
      querySelectorAll(sel) { return sel === '.kl-lines path.kl-line' ? paths : []; },
      appendChild() {},
    };
    return {
      isConnected: true,
      querySelector(sel) { return sel.includes('.kl-flow') ? layer : null; },
      querySelectorAll() { return []; },
    };
  };
  const flush = async (n = 20) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
  const finishNext = async () => { const f = flights.shift(); if (f) f.finish(); await flush(); return f; };

  const prevDoc = globalThis.document;
  globalThis.document = { hidden: false, createElement: makeNode };
  try {
    // Stories asked for during a run wait until its last journey ends; at most the newest 3 wait.
    const map1 = makeMap();
    WF.followRun(map1, { icon: 'ask', label: '?', how: 'going' });
    await flush();
    WF.playWho(map1, [
      { key: 'k1', steps: [{ line: 'a:codex', label: '1' }] },
      { key: 'k2', steps: [{ line: 'a:codex', label: '2' }] },
    ]);
    WF.playWho(map1, [
      { key: 'k3', steps: [{ line: 'a:codex', label: '3' }] },
      { key: 'k4', steps: [{ line: 'a:codex', label: '4' }] },
    ]);
    await flush();
    const duringRun = started.map((x) => x.label).join(',');
    WF.followRun(map1, null);
    await flush();
    const beforeLastEnds = started.map((x) => x.label).join(',');
    await finishNext();
    await finishNext();
    await finishNext();
    await finishNext();
    ok(duringRun === '?' && beforeLastEnds === '?'
      && started.map((x) => x.label).join(',') === '?,2,3,4' && flights.length === 0,
      '★ stories during a run wait until its last journey ends, and at most the newest 3 play',
      { duringRun, beforeLastEnds, played: started.map((x) => x.label) });

    // Run changes while travelling: intermediate run skipped, ended run never starts another sign.
    started.length = 0;
    const map2 = makeMap();
    WF.followRun(map2, { icon: 'ask', label: 'R1', how: 'going' });
    await flush();
    WF.followRun(map2, { icon: 'page', label: 'R2', how: 'coming' });
    WF.followRun(map2, { icon: 'page', label: 'R3', how: 'coming' });
    await finishNext();
    WF.followRun(map2, { icon: 'page', label: 'R4', how: 'there' });
    WF.followRun(map2, null);
    await finishNext();
    ok(started.map((x) => x.label).join(',') === 'R1,R3' && flights.length === 0,
      'newest run plays next; fast-changing and ended runs never queue stale signs',
      started.map((x) => x.label));

    // Dumb cross-check: without a run, playWho starts right away.
    started.length = 0;
    const map3 = makeMap();
    const p = WF.playWho(map3, [{ key: 'solo', steps: [{ line: 'a:claude-code', label: 'now' }] }]);
    await flush();
    const immediate = started.map((x) => x.label).join(',');
    await finishNext();
    await p;
    ok(immediate === 'now' && flights.length === 0, 'cross-check: without a run, a story starts immediately', immediate);

    // A story whose map left the page is dropped.
    started.length = 0;
    const map4 = makeMap();
    WF.followRun(map4, { icon: 'ask', label: 'go', how: 'going' });
    await flush();
    WF.playWho(map4, [{ key: 'gone', steps: [{ line: 'a:codex', label: 'drop' }] }]);
    map4.isConnected = false;
    WF.followRun(map4, null);
    await finishNext();
    ok(started.map((x) => x.label).join(',') === 'go' && flights.length === 0,
      'waiting stories are dropped when their map leaves the page', started.map((x) => x.label));

    // followRun ignores handoff+back (the arrival story tells it the whole way); handoff+there still runs.
    started.length = 0;
    const map5 = makeMap();
    WF.followRun(map5, { icon: 'handoff', label: 'in', how: 'back', n: 1 });
    await flush();
    ok(started.length === 0 && flights.length === 0, '★ followRun: icon handoff + how back starts nothing', started);
    WF.followRun(map5, { icon: 'handoff', label: 'out', how: 'there', n: 2 });
    await flush();
    const outStarted = started.map((x) => x.label).join(',');
    await finishNext();
    ok(outStarted === 'out' && flights.length === 0, 'cross-check: icon handoff + how there still plays on out', outStarted);

    // One-shot run ('there' / 'back') counts as over once its journey ends: waiting stories start without followRun(null).
    started.length = 0;
    const map6 = makeMap();
    WF.followRun(map6, { icon: 'page', label: 'once', how: 'there', n: 1 });
    await flush();
    WF.playWho(map6, [{ key: 'after-once', steps: [{ line: 'a:codex', label: 'queued' }] }]);
    await flush();
    const beforeOnceEnds = started.map((x) => x.label).join(',');
    await finishNext();
    await finishNext();
    ok(beforeOnceEnds === 'once' && started.map((x) => x.label).join(',') === 'once,queued' && flights.length === 0,
      '★ one-shot run (there) ends as over so waiting stories start', { beforeOnceEnds, started: started.map((x) => x.label) });

    // A journey that could not be drawn (missing 'out' line → false) counts as over: waiting stories start.
    started.length = 0;
    const map7 = makeMap(['a:codex']);
    WF.followRun(map7, { icon: 'ask', label: 'no-out', how: 'going' });
    WF.playWho(map7, [{ key: 'after-false', steps: [{ line: 'a:codex', label: 'runs' }] }]);
    await flush();
    const afterFalse = started.map((x) => x.label).join(',');
    await finishNext();
    ok(afterFalse === 'runs' && flights.length === 0,
      '★ undrawn run journey (false) counts as over so waiting stories start', afterFalse);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

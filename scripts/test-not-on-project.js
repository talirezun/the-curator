#!/usr/bin/env node
/**
 * test-not-on-project.js — v4.18.0, the owner's finding P5 (decision P8a).
 * OFFLINE, pure model code over a real-payload fixture.
 *
 * ONE RULE (views/setup-step.js notOnProject): an agent harness that has
 * never saved this project — no save of it on any computer, lane copies
 * included (the server's `t.saved`) — is "Not on this project": off, not
 * counted, no ◆, no notices, whatever steps it has left. With orchestration
 * on, a harness the orchestrator assigned a task to is on the project
 * (`assignedTools`, the server's setup-check.js assignedToolIds).
 *
 * The emerald-shield shape (the owner uses only one harness there): the
 * harness that saved is ready; Codex and Antigravity never saved, Codex has
 * "AGENTS.md is missing" and its skills missing, Antigravity's instructions
 * don't mention the project. Before the fix they counted in Needs you
 * (Handoffs ◆, the sidebar, Home).
 *
 *   §1 every surface agrees: Home (countedNeedRows over the needs-summary
 *      entry), Setup's count and the sidebar (projectMark), the project page
 *      (needsItems, harnessRow, harnessState, hereCell, the grid,
 *      toFixNotices) — 0, and each never-saved row is "Not on this project".
 *   §2 the row keeps a quiet way in: its name opens its reader (no ◆ door).
 *   §3 the orchestrator's assignment puts it on the project: the same need
 *      on every surface.
 *   §4 assignedToolIds (server): a task's `by` (scope/machine) → harness ids.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0;
let fail = 0;
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
};
const section = (t) => console.log('\n' + t);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const M = await import('../src/public/next/views/projects/model.js');
const SS = await import('../src/public/next/views/setup-step.js');
const PM = await import('../src/public/next/shared/project-mark.js');
const HM = await import('../src/public/next/views/home/model.js');
const SC = await import('../src/brain/setup-check.js');

const load = (n) => JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'agents-setup', n + '.json'), 'utf8'));

/** The emerald-shield shape, from the real ready payload. */
function emerald() {
  const d = load('ready');
  const ag0 = d.tools.find((t) => t.id === 'antigravity');
  const now = Date.parse(d.checkedAt);
  const never = (id, label, reads) => ({
    ...JSON.parse(JSON.stringify(ag0)), id, label, reads, userAdded: false,
    saved: { state: 'none', at: null },
    skills: { state: 'fix', word: 'missing' },
    block: { files: reads.map((n) => ({ name: n, present: false, hasBlock: false, current: false })), state: 'fix', word: 'missing' },
    use: { inUse: true, why: 'open', inUseNow: false, lastUsedAt: new Date(now - 3600e3).toISOString() },
  });
  d.tools = [
    { ...ag0, use: { inUse: true, why: 'saved', inUseNow: false, lastUsedAt: new Date(now - 600e3).toISOString() } },
    never('codex', 'Codex', ['AGENTS.md']),
    { ...never('opencode', 'OpenCode', ['AGENTS.md', 'CLAUDE.md']) },
  ];
  // Antigravity's place is taken by the saved harness; the never-saved Antigravity is Codex's twin for the instruction line.
  d.toFix = [
    { tool: 'codex', kind: 'block-missing', text: 'AGENTS.md is missing: Codex reads only AGENTS.md.', fixes: [{ kind: 'copy-block' }] },
    { tool: 'codex', kind: 'skills', reason: 'missing', skills: ['my-curator'], text: 'The skills are not in Codex’s skills folder.', fixes: [{ kind: 'download-skill', skill: 'my-curator', href: '/api/setup/skills/my-curator.zip', label: 'Download my-curator.zip' }] },
    { tool: 'opencode', kind: 'bridge', text: 'OpenCode’s MCP entry is missing.', simpleText: 'OpenCode can’t reach The Curator.', fixes: [] },
  ];
  d.projectUse = { inUse: true, why: 'saved' };
  return d;
}

/** Every surface's number for one reading. */
function surfaces(d) {
  const now = Date.parse(d.checkedAt) + 1000;
  const k = M.keptReadingNeeds(d, d.checkedAt, now, { hereName: 'This Mac' });
  const P = { domain: d.domain, project: d.project, slug: d.project };
  const entry = { domain: d.domain, slug: d.project, needs: k.rows, checkedAt: d.checkedAt, inUse: true, knowledgeOnly: false };
  const mk = PM.projectMark({ ...P, needs: entry.needs, checkedAt: entry.checkedAt, inUse: true, savedAnywhere: true, knowledgeOnly: false }, { now });
  const homeP = HM.mergeNeedsSummary({ ...P, lastWriteAt: d.checkedAt, needs: null, needRows: null, keptAt: null, savedAnywhere: true }, entry);
  const homeRows = HM.countedNeedRows(homeP, { configured: true, lastSync: d.checkedAt }, now) || [];
  return {
    home: homeRows.filter((x) => !x.stale).length,
    setupAndSidebar: mk.kind === 'needs' ? mk.count : 0,
    page: M.needsItems(d, { machineWord: 'Mac' }).length,
    rows: k.rows,
  };
}

section('§1 never saved here or anywhere → Not on this project, on every surface');
{
  const d = emerald();
  const s = surfaces(d);
  ok(s.home === 0 && s.setupAndSidebar === 0 && s.page === 0, `Home ${s.home}, Setup/sidebar ${s.setupAndSidebar}, project page ${s.page}: all 0`, s.rows);
  for (const id of ['codex', 'opencode']) {
    const t = d.tools.find((x) => x.id === id);
    const row = M.harnessRow(t, d, {});
    const st = M.harnessState(t, d, {});
    ok(SS.notOnProject(t, d) === true, `${id}: notOnProject`);
    ok(row.kind === 'off' && row.notUsedHere === true, `${id}: its row is off ("not used here")`, row);
    ok(st.kind === 'off' && st.word === 'Not on this project', `${id}: "Not on this project"`, st);
    ok(SS.agentKind(t, d) === 'off', `${id}: agentKind off (the reader agrees)`);
    ok(!Object.values(M.hereCell(t, d)).includes('needs-you'), `${id}: no ◆ pip in its cells`, M.hereCell(t, d));
    const g = M.harnessGrid(d, { machineWord: 'Mac' });
    const gr = g && g.rows.find((r) => r.id === id);
    ok(gr && gr.cells.here.kind === 'off' && !gr.cells.here.fix && gr.cells.here.text === 'Not on this project', `${id}: the grid says it, no ◆, no door`, gr && gr.cells.here);
  }
  const ns = M.toFixNotices(d, false);
  ok(ns.length === 0, 'no to-fix notice for a harness not on this project', ns.map((n) => n && n.title));
  const saved = d.tools[0];
  ok(SS.notOnProject(saved, d) === false && M.harnessState(saved, d, {}).kind === 'ready', 'the harness that saved: on the project, ready (control)');
}

section('§2 the row keeps a quiet way to set it up (its reader)');
{
  const d = emerald();
  const g = M.harnessGrid(d, { machineWord: 'Mac' });
  const P = await import('../src/public/next/views/projects/page.js');
  const html = P.harnessGridHtml(g);
  ok(/data-kit-row-open="harness:codex"/.test(html), 'Codex\'s name opens its reader (the harness drawer, where Setup\'s door is)');
  ok(!/prj-grid-door-codex/.test(html), '…and its row carries no ◆ door');
}

section('§3 the orchestrator assigned it a task → on the project, the same on every surface');
{
  const d = { ...emerald(), assignedTools: ['codex'] };
  const s = surfaces(d);
  const t = d.tools.find((x) => x.id === 'codex');
  ok(SS.notOnProject(t, d) === false, 'codex: on the project (assigned)');
  ok(s.page >= 1 && s.home === s.page && s.setupAndSidebar === s.page, `Home ${s.home}, Setup/sidebar ${s.setupAndSidebar}, project page ${s.page}: one number, ≥ 1`, s.rows);
  ok(M.harnessRow(t, d, {}).kind === 'needs-you', 'codex: its row needs you');
  ok(SS.notOnProject(d.tools.find((x) => x.id === 'opencode'), d) === true, 'opencode (not assigned): still not on it');
  // And a save anywhere does the same (another computer's, lane copy included: the server folds it into `saved`).
  const e = emerald();
  e.tools[1].saved = { state: 'ok', at: e.checkedAt, scope: 'codex', machine: 'other-mac', thisMachine: false };
  ok(SS.notOnProject(e.tools[1], e) === false, 'a save on another computer puts it on the project');
  // …but not on THIS computer's list of needs (P12): quiet; a part is missing here, so its word (v4.19.0: "Not here yet" is retired).
  const se = surfaces(e);
  ok(SS.notHereYet(e.tools[1], e) === true && se.page === 0 && se.home === 0 && se.setupAndSidebar === 0 && M.harnessState(e.tools[1], e, {}).word === 'Not set up' && M.harnessState(e.tools[1], e, {}).kind === 'off',
    'P12: saved only on another computer, a part missing here → that part\'s quiet word: no ◆, no count, on every surface', se.rows);
  e.physical = [{ thisComputer: true, installs: [{ primary: 'here', thisComputer: true, saves: [{ at: e.checkedAt, tool: 'codex', scope: 'main' }] }] }];
  ok(SS.notHereYet(e.tools[1], e) === false, 'P12 control: a save here (even under another name) makes it this computer\'s again');
}

section('§3b P12: a fact this computer cannot check is neutral on the drawer\'s step bar');
{
  const V = await import('../src/public/next/shared/viz.js');
  const html = V.stepsRail({ steps: [{ label: 'Connected', state: 'done' }, { label: 'Skills', state: 'unseen' }, { label: 'Saved', state: 'now' }] });
  ok(/data-step-state="unseen"/.test(html) && !/kit-steps-num[^<]*>2</.test(html) && /can’t be checked here/.test(html), 'the rail draws an unseen step with the neutral mark, no number, said as "can’t be checked here"');
  const d = emerald();
  const t = { ...d.tools[0], id: 'claude-desktop', label: 'Claude app', place: 'Code tab', reads: ['CLAUDE.md'], saved: { ...d.tools[0].saved, at: d.checkedAt, thisMachine: false, machine: 'other-mac' }, skills: { state: 'cant-check', word: 'can’t check here', info: 'claude-app-skills' }, skillsTarget: { accountHeld: true }, parts: undefined };
  d.tools[0] = t;
  const dm = M.harnessDrawerModel(t, d, { machineWord: 'Mac' });
  const card = M.agentChecklist(t, d, { machineWord: 'Mac', simple: true });
  const ix = card.items.findIndex((it) => it.state === 'cant' || it.state === 'skip' || it.state === 'optional');
  ok(ix !== -1 && (dm.rail[ix] && dm.rail[ix].state !== 'todo' && dm.rail[ix].state !== 'now'), 'a can\'t-check line is never an undone (numbered) or current step on the drawer\'s rail', { items: card.items.map((i) => [i.key, i.state]), rail: dm.rail });
}

section('§4 assignedToolIds: a task\'s `by` → harness ids (server)');
{
  const orch = { on: true, spec: { parsed: { tasks: [{ by: 'codex/mac-a' }, { by: 'claude-code/mac-b' }, { by: null }, { by: 'nonsense-harness-xyz/m' }] } } };
  const ids = SC.assignedToolIds(orch).sort();
  ok(JSON.stringify(ids) === JSON.stringify(['claude-code', 'codex']), 'codex and claude-code; nothing for an unassigned task', ids);
  ok(SC.assignedToolIds({ ...orch, on: false }).length === 0, 'orchestration off → none');
  ok(SC.assignedToolIds(null).length === 0, 'no record → none');
}

console.log(`\n${fail ? '✗' : '✓'} test-not-on-project: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

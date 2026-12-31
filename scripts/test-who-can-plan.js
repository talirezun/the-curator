#!/usr/bin/env node
/**
 * test-who-can-plan.js — OFFLINE. An agent whose place is in the cloud cannot
 * save a plan: canOrchestrate / onComputer (shared/agent-rows.js),
 * defaultPlanner and Setup's Who plans (views/setup/flows/orchestrate.js),
 * keeping an already-orchestrated cloud planner, and the project page note
 * (views/projects/model.js cloudPlanModel). Pure modules only, invented data.
 */
import './test-helpers/format-globals.js';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}

const { canOrchestrate, onComputer } = await import('../src/public/next/shared/agent-rows.js');
const O = await import('../src/public/next/views/setup/flows/orchestrate.js');
const { cloudPlanModel } = await import('../src/public/next/views/projects/model.js');

let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = Date.now(); const before = (minutes) => new Date(NOW - minutes * 60000).toISOString();
const CLAUDE_CLOUD = { agent: 'claude/cloud-abc123-web', name: 'Claude · Claude & ChatGPT', harness: 'claude', harnessLabel: 'Claude', computer: 'Claude & ChatGPT', here: false, lab: 'Anthropic', presence: 'used', lastSaved: before(10) };
const CHATGPT_CLOUD = { agent: 'chatgpt/cloud-abc123-web', name: 'ChatGPT · Claude & ChatGPT', harness: 'chatgpt', harnessLabel: 'ChatGPT', computer: 'Claude & ChatGPT', here: false, lab: 'OpenAI', presence: 'used', lastSaved: before(15) };
const CLAUDE_MAC = { agent: 'claude/macbook-pro-862f5b', name: 'Claude · MacBook Pro', harness: 'claude', harnessLabel: 'Claude', computer: 'MacBook Pro', here: true, lab: 'Anthropic', presence: 'in-use-now', lastSaved: before(5) };
const CODEX_MINI = { agent: 'codex/mac-mini-4b1e', name: 'Codex · Mac mini', harness: 'codex', harnessLabel: 'Codex', computer: 'Mac mini', here: false, lab: 'OpenAI', presence: 'used', lastSaved: before(20) };
const MIXED_ROW = { agent: 'claude/cloud-abc123-web', names: ['claude/cloud-abc123-web', 'claude/macbook-pro-862f5b'] };

function fakeApi(tasks) {
  return {
    get: async (u) => (/\/tasks$/.test(u) ? JSON.parse(JSON.stringify(tasks)) : { ok: true, on: false }),
    post: async () => ({ ok: true, version: 1 }),
    render: () => {}, focus: () => true, changed: () => {}, copy: async () => true,
    overview: () => null, finish: () => {}, open: () => {}, page: () => {},
  };
}
async function loadFlow(tasks) {
  const st = O.flow.init({ args: { domain: 'flower-shop', project: 'wedding-season' } });
  await O.flow.load(st, fakeApi(tasks));
  st.now = NOW;
  return st;
}

section('§1 canOrchestrate & onComputer');
{
  ok(!onComputer(CLAUDE_CLOUD) && !onComputer(CHATGPT_CLOUD), 'cloud-only rows are not on a computer');
  ok(onComputer(CLAUDE_MAC) && onComputer(CODEX_MINI), 'computer rows are on a computer');
  ok(onComputer(MIXED_ROW), 'a row with both a cloud name and a computer name counts as on a computer');
  ok(!canOrchestrate([CLAUDE_CLOUD, CHATGPT_CLOUD]), '2 cloud agents → no');
  ok(canOrchestrate([CLAUDE_CLOUD, CLAUDE_MAC]), '1 cloud + 1 computer → yes');
  ok(canOrchestrate([CLAUDE_CLOUD, CODEX_MINI]), '1 cloud + 1 remote computer → yes');
  ok(!canOrchestrate([CLAUDE_MAC]), '1 computer alone → no');
  ok(!canOrchestrate([]), '0 agents → no');
  ok(canOrchestrate([MIXED_ROW, CHATGPT_CLOUD]), 'a mixed row + 1 cloud agent → yes');
}

section('§2 defaultPlanner');
{
  ok(O.defaultPlanner({ ok: true, on: false, agents: [CLAUDE_CLOUD, CHATGPT_CLOUD] }) === null, '2 cloud agents only → null');
  ok(O.defaultPlanner({ ok: true, on: false, agents: [CLAUDE_CLOUD, CODEX_MINI] }) === CODEX_MINI.agent, 'skips cloud agent and picks the computer agent');
  ok(O.defaultPlanner({ ok: true, on: false, agents: [CLAUDE_CLOUD, CLAUDE_MAC, CHATGPT_CLOUD] }) === CLAUDE_MAC.agent, 'agent on both computer and cloud picks the computer row');
  ok(O.defaultPlanner({ ok: true, on: true, orchestration: { orchestrator: { agent: CLAUDE_CLOUD.agent }, agents: [CLAUDE_CLOUD, CLAUDE_MAC] } }) === CLAUDE_CLOUD.agent, 'already orchestrated with a cloud planner keeps it as default');
}

section('§3 Setup Who plans and Who builds');
{
  // Two cloud agents only: ineligible sentence, no radios.
  const stCloud = await loadFlow({ ok: true, on: false, eligible: false, agents: [CLAUDE_CLOUD, CHATGPT_CLOUD], version: 0 });
  const hCloud = O.flow.html(stCloud, { pro: false });
  ok((hCloud.match(/role="radio"/g) || []).length === 0, '2 cloud agents: no Who plans radios', hCloud);
  ok(/Orchestration needs 2 or more agents on the project, one of them on a computer: connect another, then come back\./.test(words(hCloud)), '2 cloud agents: shows the computer requirement sentence', words(hCloud));

  // Claude on MacBook Pro + Claude in the cloud + ChatGPT in the cloud: only the computer row plans, both cloud rows build.
  const stMix = await loadFlow({ ok: true, on: false, eligible: true, agents: [CLAUDE_CLOUD, CLAUDE_MAC, CHATGPT_CLOUD], version: 0 });
  const h1 = O.flow.html(stMix, { pro: false });
  ok((h1.match(/role="radio"/g) || []).length === 1 && /su-orch-p-claude-macbook-pro-862f5b/.test(h1), 'Who plans offers only the computer row', h1);
  ok(!/su-orch-p-claude-cloud-abc123-web/.test(h1) && !/su-orch-p-chatgpt-cloud-abc123-web/.test(h1), 'Who plans omits both cloud rows (including the cloud row of an agent also on a computer)');
  const hWide = O.flow.html(stMix, { wide: true });
  ok((hWide.match(/role="radio"/g) || []).length === 1 && (hWide.match(/type="checkbox"/g) || []).length === 2, 'wide layout: 1 planner radio, 2 builder checkboxes (both cloud rows stay as builders)');
  ok(/su-orch-b-claude-cloud-abc123-web/.test(hWide) && /su-orch-b-chatgpt-cloud-abc123-web/.test(hWide), 'cloud rows stay in Who builds');

  // Already orchestrated with a cloud planner: keeps working and keeps today's planner when changing.
  const stOn = await loadFlow({
    ok: true, on: true,
    orchestration: { orchestrator: { agent: CLAUDE_CLOUD.agent, name: CLAUDE_CLOUD.name }, agents: [CLAUDE_CLOUD, CLAUDE_MAC, CHATGPT_CLOUD], excluded: [], version: 2 },
  });
  ok(stOn.planner === CLAUDE_CLOUD.agent, 'already orchestrated: today’s cloud planner stays selected');
  ok(/wedding-season is orchestrated\. Claude plans;/.test(words(O.flow.html(stOn, { pro: false }))), 'already orchestrated: shows orchestrated summary');
  stOn.changing = true;
  const hChange = O.flow.html(stOn, { pro: false });
  ok((hChange.match(/role="radio"/g) || []).length === 2, 'changing who plans: shows today’s cloud planner plus the computer agent (not the other cloud agent)', hChange);
  ok(/su-orch-p-claude-cloud-abc123-web/.test(hChange) && /su-orch-p-claude-macbook-pro-862f5b/.test(hChange) && !/su-orch-p-chatgpt-cloud-abc123-web/.test(hChange), 'exact planner radios when changing on an already-orchestrated project');
}

section('§4 Project page cloudPlanModel note');
{
  const plan = { state: 'read', tasks: 3, apps: ['Claude', 'ChatGPT'] };
  const wait = cloudPlanModel(plan, { ok: true, on: false, eligible: false }, { flow: 'orchestrate' });
  ok(wait.need === null && wait.note === 'Its plan has 3 tasks. You can share them out once two agents have worked on this project, one of them on a computer.', 'ineligible note says one of them on a computer', wait);
  ok(cloudPlanModel({ ...plan, tasks: 1 }, { ok: true, on: false, eligible: false }, {}).note === 'Its plan has 1 task. You can share it out once two agents have worked on this project, one of them on a computer.', 'one task: it, not them');
  const ready = cloudPlanModel(plan, { ok: true, on: false, eligible: true }, { flow: 'orchestrate' });
  ok(ready.need && ready.need.reason === 'Its plan can start' && ready.note === '', 'eligible: shows Its plan can start', ready);
}

section('§5 Orchestrate leaves the cloud out of computers and says "in the cloud"');
{
  const noteCloudOnly = O.computersNote([CLAUDE_CLOUD, CHATGPT_CLOUD], false);
  ok(noteCloudOnly === 'Claude and ChatGPT work in the cloud. Tasks reach them at the next Back up now.', 'computersNote for cloud builders only', noteCloudOnly);
  ok(!noteCloudOnly.includes('Claude & ChatGPT') && !noteCloudOnly.includes('both computers'), 'computersNote never treats cloud as a computer');
  const noteMixed = O.computersNote([CLAUDE_CLOUD, CODEX_MINI], false);
  ok(noteMixed.includes('Codex works on the Mac mini.') && noteMixed.includes('Claude works in the cloud. Tasks reach it at the next Back up now.') && !noteMixed.includes('on the Claude & ChatGPT'), 'computersNote separates computer and cloud builders', noteMixed);
  const stMix = await loadFlow({ ok: true, on: false, eligible: true, agents: [CLAUDE_CLOUD, CLAUDE_MAC, CHATGPT_CLOUD], version: 0 });
  const hWide = words(O.flow.html(stMix, { wide: true }));
  ok(hWide.includes('Claude · in the cloud') && hWide.includes('ChatGPT · in the cloud') && !hWide.includes('Claude & ChatGPT'), 'Who builds shows cloud agents as "in the cloud"', hWide);
  stMix.done = 'on';
  const hDone = words(O.flow.html(stMix, { pro: false }));
  ok(hDone.includes('Claude and ChatGPT in the cloud learn this at the next Back up now.') && !hDone.includes('Your Claude & ChatGPT') && !hDone.includes('both computers'), 'Done screen says cloud agents learn at the next Back up now', hDone);
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-who-can-plan: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

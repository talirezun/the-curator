#!/usr/bin/env node
/**
 * test-cloud-agent-places.js: an agent in the cloud says "in the cloud", never "on Claude & ChatGPT" or
 * "· Claude & ChatGPT". Draws the project's page (Simple, Pro, orchestrated) and the day view with invented data.
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments, functionSource } from './test-helpers/source-scan.js';

// views/projects/day/page.js imports shared/markdown.js which imports app.js (a browser module): stubbed as test-project-one-page.js does.
const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function navigate(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript,' + encodeURIComponent(STUB) + '", shortCircuit: true }; return n(s,c); }'));

const [{ PHONE_AND_WEB, whereWords }, M, P, PRO, AT, SC, T, PN, DM, DP, CM, AM, AP, RM, RP, SS] = await Promise.all([
  import('../src/public/next/shared/words.js'),
  import('../src/public/next/views/projects/model.js'),
  import('../src/public/next/views/projects/page.js'),
  import('../src/public/next/views/projects/pictures/project.js'),
  import('../src/public/next/views/projects/pictures/agents-tab.js'),
  import('../src/brain/setup-check.js'),
  import('../src/public/next/views/projects/tasks.js'),
  import('../src/public/next/views/projects/panel.js'),
  import('../src/public/next/views/projects/day/model.js'),
  import('../src/public/next/views/projects/day/page.js'),
  import('../src/public/next/views/projects/continue/model.js'),
  import('../src/public/next/views/projects/all/model.js'),
  import('../src/public/next/views/projects/all/page.js'),
  import('../src/public/next/views/projects/read-model.js'),
  import('../src/public/next/views/projects/read-page.js'),
  import('../src/public/next/views/setup-step.js'),
]);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });

const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const noBad = (text, label) => { const s = plain(text); ok(!s.includes('on ' + PHONE_AND_WEB) && !s.includes('· ' + PHONE_AND_WEB) && !s.includes(', ' + PHONE_AND_WEB), label + ': no "on/·/, Claude & ChatGPT"', s.slice(0, 300)); };
const NOW = Date.parse('2026-12-26T15:52:00.000Z'), AGO1 = '2026-12-26T15:51:00.000Z', CLOUD_M = 'cloud-a1b2c3-web', PC_M = 'mac-mini-aa11bb';

const memSrc = stripComments(readFileSync(path.join(ROOT, 'src/public/next/views/memory.js'), 'utf8'));
const sentSrc = functionSource(memSrc, 'prjSentence'), lastSrc = functionSource(memSrc, 'prjLast');
if (!sentSrc || !lastSrc) { ok(false, 'prjSentence and prjLast found in views/memory.js'); done(); }
let idleFlag = true;
const deps = {
  setupFor: () => ({ data: { projectUse: { inUse: !idleFlag } } }), newestScope: (sc) => sc[0] || null, prjSeconds: () => 60,
  thisComputerNames: () => new Set(), prjHereName: () => 'MacBook Pro', prjMachineName: (m) => (m === CLOUD_M ? PHONE_AND_WEB : 'Mac mini'),
  PHONE_AND_WEB, whereWords, formatAge: () => '1 min ago', effectiveSave: (r) => ({ seconds: 60, at: (r && r.writtenAt) || AGO1 }),
  statusSentence: M.statusSentence, prjHarnessRows: () => [], thisMachine: () => 'computer', state: { detail: null },
  harnessOf: () => '', shortAt: () => '16:51', splitHandoffPreamble: (t) => ({ body: t }), renderMarkdown: (t) => '<p>' + t + '</p>',
};
const { prjSentence, prjLast } = new Function(...Object.keys(deps), `${sentSrc}\n${lastSrc}\nreturn { prjSentence, prjLast };`)(...Object.values(deps));
const proX = () => ({ tab: 'now', now: NOW, mono: 'CL', lastAt: AGO1, lastLive: false, picks: [], checking: false, agents: null, reading: {}, time: { model: null, days: 7, error: null, reading: false }, older: 0, travel: null, live: null });

log('\n§1 monograms, prjSentence and prjLast (Simple & Pro project page)');
{
  ok(M.HARNESS_MONOGRAMS.chatgpt === 'CH' && M.HARNESS_MONOGRAMS.claude === 'CL', 'HARNESS_MONOGRAMS has chatgpt: CH and claude: CL');
  ok(M.monogram('chatgpt', 'ChatGPT · ' + PHONE_AND_WEB) === 'CH' && M.monogram('claude', 'Claude · ' + PHONE_AND_WEB) === 'CL' && M.monogram('claude-code', 'Claude Code') === 'CC', 'monogram returns CH, CL, CC');
  const cloudScope = { scope: 'claude', machine: CLOUD_M, harness: 'claude', harnessLabel: 'Claude', writtenAt: AGO1, headline: 'Cloud note' };
  const pcScope = { scope: 'codex', machine: PC_M, harness: 'codex', harnessLabel: 'Codex', writtenAt: AGO1, headline: 'PC note' };
  idleFlag = true;
  const sCloudIdle = prjSentence({ scopes: [cloudScope] }), sPcIdle = prjSentence({ scopes: [pcScope] });
  ok(sCloudIdle === 'Last handoff: Claude, in the cloud, 1 min ago.' && sPcIdle === 'Last handoff: Mac mini, 1 min ago.', 'prjSentence idle cloud vs computer', [sCloudIdle, sPcIdle]);
  idleFlag = false;
  const sCloud = prjSentence({ scopes: [cloudScope] }), sPc = prjSentence({ scopes: [pcScope] });
  ok(sCloud.includes('in the cloud') && !sCloud.includes(PHONE_AND_WEB) && sPc.includes('on Mac mini'), 'prjSentence active cloud vs computer', [sCloud, sPc]);
  const lCloud = prjLast(cloudScope, { machineIsThisMachine: false }, { writtenAt: AGO1, text: 'Where things stand.' });
  const lPc = prjLast(pcScope, { machineIsThisMachine: false }, { writtenAt: AGO1, text: 'Where things stand.' });
  ok(lCloud.by === 'Claude · in the cloud · 16:51' && lPc.by === 'Codex · Mac mini · 16:51', 'prjLast cloud vs computer', [lCloud.by, lPc.by]);
  const base = { title: 'shop', domain: 'shop', project: 'shop', sentence: sCloudIdle, needs: [], red: [], notices: [], foot: {}, last: lCloud };
  const simpleHtml = P.projectPage(base), proHtml = P.projectPage({ ...base, pro: (model) => PRO.body(model, proX()) });
  noBad(simpleHtml, 'Simple project page'); noBad(proHtml, 'Pro project page');
  ok(plain(simpleHtml).includes('Claude · in the cloud · 16:51') && plain(proHtml).includes('Claude · in the cloud · 16:51'), 'Simple and Pro show cloud last handoff');
}

log('\n§2 orchestrated project page (Simple & Pro, panel.js, builds.js, tasks.js)');
{
  const agents = [
    { agent: 'claude/' + CLOUD_M, harness: 'claude', name: 'Claude · ' + PHONE_AND_WEB, computer: PHONE_AND_WEB, here: false, role: 'orchestrator', lastSaved: AGO1, presence: 'in-use-now' },
    { agent: 'chatgpt/' + CLOUD_M, harness: 'chatgpt', name: 'ChatGPT · ' + PHONE_AND_WEB, computer: PHONE_AND_WEB, here: false, role: 'worker', lastSaved: AGO1, presence: 'in-use-now' },
    { agent: 'codex/' + PC_M, harness: 'codex', name: 'Codex · Mac mini', computer: 'Mac mini', here: false, role: 'worker', lastSaved: AGO1, presence: '' },
  ];
  const makeResp = (tasks, orch = agents[0]) => ({ ok: true, on: true, spec: { present: true, version: 2, goal: 'Ship shop', saved: AGO1 }, orchestration: { orchestrator: orch, agents }, tasks, needsYou: [] });
  const tasks2 = [
    { id: 'T-001', title: 'Write copy', state: 'in-progress', byAgent: 'chatgpt/' + CLOUD_M, by: 'ChatGPT · ' + PHONE_AND_WEB, since: AGO1 },
    { id: 'T-002', title: 'Build cart', state: 'in-progress', byAgent: 'codex/' + PC_M, by: 'Codex · Mac mini', since: AGO1 },
  ];
  const resp2 = makeResp(tasks2), tm2 = T.tasksModel(resp2, { now: NOW, domain: 'shop', project: 'shop' });
  const baseOrch = { title: 'shop', domain: 'shop', project: 'shop', sentence: tm2.sentence, needs: [], red: [], notices: [], foot: {}, tasks: tm2, panel: { resp: resp2, now: NOW } };
  const sOrch = P.projectPage(baseOrch), pOrch = P.projectPage({ ...baseOrch, pro: (model) => PRO.body(model, proX()) });
  noBad(sOrch, 'Orchestrated Simple page'); noBad(pOrch, 'Orchestrated Pro page');
  ok(plain(pOrch).includes('ChatGPT in the cloud · in use now') && plain(pOrch).includes('Claude plans · in the cloud') && plain(pOrch).includes('Codex Mac mini · saved 1 min ago'), 'Pro builds.js cloud vs computer');
  ok(plain(sOrch).includes('CH') && plain(pOrch).includes('CH'), 'ChatGPT tile uses CH');
  const resp0 = makeResp([]), respPc0 = makeResp([], { ...agents[2], role: 'orchestrator' });
  const fCloud = PN.footFacts(PN.panelModel(resp0, T.tasksModel(resp0, { now: NOW }), { now: NOW }));
  const fPc = PN.footFacts(PN.panelModel(respPc0, T.tasksModel(respPc0, { now: NOW }), { now: NOW }));
  ok(fCloud.sub === 'for Claude in the cloud' && fPc.sub === 'for Codex on Mac mini', 'footFacts cloud vs computer', [fCloud.sub, fPc.sub]);
  const tasks13 = Array.from({ length: 13 }, (_, i) => ({ id: 'T-' + String(i + 1).padStart(3, '0'), title: 'Task ' + i, state: 'todo', byAgent: i % 2 ? 'codex/' + PC_M : 'chatgpt/' + CLOUD_M, by: i % 2 ? 'Codex · Mac mini' : 'ChatGPT · ' + PHONE_AND_WEB }));
  const resp13 = makeResp(tasks13), rowsHtml = PN.panelHtml(PN.panelModel(resp13, T.tasksModel(resp13, { now: NOW }), { now: NOW }));
  noBad(rowsHtml, 'Rows layout (goalBar + peopleOf)');
  ok(plain(rowsHtml).includes('Claude plans in the cloud') && plain(rowsHtml).includes('in the cloud · saved 1 min ago') && plain(rowsHtml).includes('Mac mini · saved 1 min ago'), 'goalBar and rows layout cloud vs computer');
  ok(PN.roleWords(resp2, 'claude') === 'Plans in the cloud' && PN.roleWords(resp2, 'chatgpt') === 'Builds in the cloud' && PN.roleWords(resp2, 'codex') === 'Builds on Mac mini', 'roleWords cloud vs computer');
  const twinResp = makeResp(tasks2);
  twinResp.orchestration = { orchestrator: agents[0], agents: [agents[0], { agent: 'claude/' + PC_M, harness: 'claude', name: 'Claude · Mac mini', computer: 'Mac mini', here: false, role: 'worker' }] };
  const twinTm = T.tasksModel(twinResp, { now: NOW });
  ok(PN.refName('claude/' + CLOUD_M, twinResp, twinTm) === 'Claude in the cloud' && PN.refName('claude/' + PC_M, twinResp, twinTm) === 'Claude on Mac mini', 'refName cloud vs computer');
  const tdCloud = T.taskDrawerParts(tm2, 'T-001', { resp: resp2, now: NOW }), tdPc = T.taskDrawerParts(tm2, 'T-002', { resp: resp2, now: NOW });
  noBad(tdCloud.body, 'taskDrawerParts (cloud)');
  ok(plain(tdCloud.body).includes('in the cloud') && plain(tdPc.body).includes('Mac mini'), 'taskDrawerParts cloud vs computer');
}

log('\n§3 day view (day/model.js and day/page.js)');
{
  const rCloud = { at: AGO1, stream: 'claude', machine: CLOUD_M, agent: 'Claude', agentId: 'claude', computer: PHONE_AND_WEB, here: false, plan: null, from: 'latest', latest: true, headline: 'Drafted', model: 'claude', bytes: 512, tasks: [] };
  const rPc = { at: '2026-12-26T15:40:00.000Z', stream: 'codex', machine: PC_M, agent: 'Codex', agentId: 'codex', computer: 'Mac mini', here: false, plan: null, from: 'kept', latest: false, headline: 'Built', model: 'codex', bytes: 420, tasks: [] };
  const makeDay = (rows, sel) => DP.dayViewHtml({
    domain: 'shop', project: 'shop', data: { project: 'shop', day: '2026-12-26', today: '2026-12-26', days: [{ date: '2026-12-26', n: rows.length, text: rows.length, plans: 0 }], rows, total: rows.length, backup: 'ok', folder: false },
    error: null, sel: DM.keyOf(sel), text: { ok: true, row: sel, text: '## Where things stand\nGood.', next: null }, q: '', found: null, whole: false, read: false, range: '30', page: { pro: true }, now: NOW,
  });
  const htmlOne = makeDay([rCloud], rCloud), htmlBoth = makeDay([rCloud, rPc], rCloud), htmlPc = makeDay([rPc], rPc);
  noBad(htmlOne, 'day view (cloud only)'); noBad(htmlBoth, 'day view (cloud + computer)');
  ok(plain(htmlOne).includes('Claude · in the cloud') && plain(htmlBoth).includes('Claude · in the cloud'), 'day view prints Claude · in the cloud');
  ok(plain(htmlBoth).includes('Codex · Mac mini') && plain(htmlPc).includes('Codex · Mac mini'), 'day view keeps Codex · Mac mini unchanged');
}

log('\n§4 Continue… and All projects (continue/wire.js, continue/model.js, all/model.js, all/page.js)');
{
  // 1. continue/wire.js lineOf
  const wireSrc = stripComments(readFileSync(path.join(ROOT, 'src/public/next/views/projects/continue/wire.js'), 'utf8'));
  const wireLineSrc = functionSource(wireSrc, 'lineOf');
  if (!wireLineSrc) { ok(false, 'lineOf found in continue/wire.js'); done(); }
  const wireLineOf = new Function('fmtAge', 'whereWords', `${wireLineSrc}\nreturn lineOf;`)(() => '1 min ago', whereWords);
  const wlCloud = wireLineOf({ last: { name: 'Claude', at: AGO1, here: false, computer: PHONE_AND_WEB } });
  const wlPc = wireLineOf({ last: { name: 'Codex', at: AGO1, here: false, computer: 'Mac mini' } });
  const wlAnon = wireLineOf({ last: { name: 'Codex', at: AGO1, here: false, computer: '' } });
  noBad(wlCloud, 'continue/wire.js lineOf (cloud)');
  ok(wlCloud === 'The last handoff is Claude’s, 1 min ago, in the cloud' && wlPc === 'The last handoff is Codex’s, 1 min ago, Mac mini' && wlAnon === 'The last handoff is Codex’s, 1 min ago, another computer', 'continue/wire.js lineOf cloud vs computer', [wlCloud, wlPc, wlAnon]);

  // 2. continue/model.js continueWords
  const cwCloud = CM.continueWords({ domain: 'shop', project: 'shop', last: { name: 'Claude', at: AGO1, here: false, computer: PHONE_AND_WEB } }, 'go', '', NOW);
  const cwPc = CM.continueWords({ domain: 'shop', project: 'shop', last: { name: 'Codex', at: AGO1, here: false, computer: 'Mac mini' } }, 'go', '', NOW);
  noBad(cwCloud, 'continue/model.js continueWords (cloud)');
  ok(cwCloud.includes('The last work was done in the cloud. First make sure this folder has its newest files (git pull, if it uses git). If it has not, stop and tell me.'), 'continueWords says "in the cloud" for PHONE_AND_WEB', cwCloud);
  ok(cwPc.includes('The last work was done on another computer, Mac mini. First make sure this folder has its newest files (git pull, if it uses git). If it has not, stop and tell me.'), 'continueWords keeps computer wording unchanged', cwPc);

  // 3. all/model.js toContinue & 4. all/page.js who / rowHtml / lifeHtml
  const cloudA = { agent: 'claude/' + CLOUD_M, harness: 'claude', name: 'Claude · ' + PHONE_AND_WEB, computer: PHONE_AND_WEB, here: false, lastSaved: AGO1 };
  const chatA = { agent: 'chatgpt/' + CLOUD_M, harness: 'chatgpt', name: 'ChatGPT · ' + PHONE_AND_WEB, computer: PHONE_AND_WEB, here: false, lastSaved: AGO1 };
  const pcA = { agent: 'codex/' + PC_M, harness: 'codex', name: 'Codex · Mac mini', computer: 'Mac mini', here: false, lastSaved: AGO1 };
  const pcB = { agent: 'antigravity/macbook-pro-bb22cc', harness: 'antigravity', name: 'Antigravity · MacBook Pro', computer: 'MacBook Pro', here: true, lastSaved: AGO1 };
  const bareA = { agent: 'antigravity/none', harness: 'antigravity', name: 'Antigravity', computer: '', here: false, lastSaved: AGO1 };
  const openPlan = {
    domain: 'shop', project: 'shop', saved: AGO1, planner: { name: 'Claude · ' + PHONE_AND_WEB, harness: 'claude' },
    agents: [cloudA, chatA, pcA, bareA],
    tasks: [
      { id: 'T-001', title: 'Write copy', state: 'todo', byAgent: chatA.agent, by: chatA.name, reviewAgent: pcA.agent, review: pcA.name },
      { id: 'T-002', title: 'Build cart', state: 'todo', byAgent: pcA.agent, by: pcA.name },
      { id: 'T-003', title: 'Check layout', state: 'todo', byAgent: bareA.agent, by: bareA.name },
    ],
  };
  const apModel = AM.pageModel({
    now: NOW, working: [], missing: [], plans: [openPlan],
    rows: [
      { domain: 'shop', project: 'notes-cloud', next: 'Polish', at: AGO1, saves: 1, hands: [{ id: 'claude', name: 'Claude', computer: PHONE_AND_WEB, here: false }] },
      { domain: 'shop', project: 'notes-pc', next: 'Ship', at: AGO1, saves: 1, hands: [{ id: 'codex', name: 'Codex', computer: 'Mac mini', here: false }] },
    ],
    presence: {
      name: 'MacBook Pro', here: [], people: [],
      others: [
        { name: PHONE_AND_WEB, backupAt: AGO1, open: [], saves: [{ id: 'claude', label: 'Claude', at: AGO1 }] },
        { name: 'Mac mini', backupAt: AGO1, open: [], saves: [{ id: 'codex', label: 'Codex', at: AGO1 }] },
      ],
    },
  });
  const byId = Object.fromEntries(apModel.plans[0].all.map((l) => [l.id, l]));
  noBad(byId['T-001'].say, 'all/model.js toContinue (cloud)');
  // v4.26.0: the place stands at the step and the instruction behind Continue…; the sentence names the agent only.
  ok(byId['T-001'].say === 'ChatGPT can take it now.' && byId['T-002'].say === 'Codex can take it now.' && byId['T-003'].say === 'Antigravity can take it now.' && byId['T-001'].copy && byId['T-002'].copy, 'all/model.js: who can take it, no typed instruction beside Continue…', [byId['T-001'].say, byId['T-002'].say, byId['T-003'].say]);

  const apHtml = AP.allProjectsHtml(apModel, {});
  const apRaw = apHtml.replace(/&amp;/g, '&');
  noBad(apHtml, 'all/page.js allProjectsHtml');
  ok(!apRaw.includes('on ' + PHONE_AND_WEB) && !apRaw.includes(', ' + PHONE_AND_WEB) && !apRaw.includes('· ' + PHONE_AND_WEB) && !apRaw.includes('<small>' + PHONE_AND_WEB), 'all/page.js raw HTML has no shown Claude & ChatGPT');
  const t1Html = AP.lineHtml(byId['T-001'], apModel.plans[0], false);
  ok(t1Html.includes('title="Claude · in the cloud"') && /<small class="ap-place"><svg[^]*?in the cloud<\/small>/.test(t1Html) && t1Html.includes('title="Codex · Mac mini"') && t1Html.includes('<small class="ap-place">Mac mini</small>'), 'all/page.js who() title and small cloud vs computer', t1Html.slice(0, 400));
  const rowCloudIdx = apHtml.indexOf('id="ap-shop-notes-cloud"'), rowPcIdx = apHtml.indexOf('id="ap-shop-notes-pc"');
  const rowCloudHtml = apHtml.slice(rowCloudIdx, rowPcIdx), rowPcHtml = apHtml.slice(rowPcIdx, apHtml.indexOf('</section>', rowPcIdx));
  ok(rowCloudHtml.includes('title="Claude · in the cloud"') && rowCloudHtml.includes('<small>in the cloud</small>') && rowPcHtml.includes('title="Codex · Mac mini"') && rowPcHtml.includes('<small>Mac mini</small>'), 'all/page.js rowHtml() title and small cloud vs computer');
  const lifeHtmlOut = apHtml.slice(apHtml.indexOf('class="ap-card ap-life"'));
  ok(lifeHtmlOut.includes('<small>in the cloud · saved 1 min ago</small>') && lifeHtmlOut.includes('<small>Mac mini · saved 1 min ago</small>'), 'all/page.js lifeHtml() small cloud vs computer', lifeHtmlOut.slice(0, 400));
  ok(apRaw.includes('data-ap-agents="CL@' + PHONE_AND_WEB) && apRaw.includes('data-ap-life="CL@' + PHONE_AND_WEB + '"'), 'all/page.js keeps data-ap-agents and data-ap-life keys');

  // 5. all/model.js planModel computer count
  const finOnePc = AM.planModel({ domain: 'shop', project: 'done-one', saved: AGO1, planner: { name: cloudA.name, harness: 'claude' }, agents: [cloudA, pcA], tasks: [{ id: 'T-001', title: 'Done', state: 'merged', byAgent: pcA.agent, by: pcA.name, since: AGO1 }] }, { now: NOW, busy: new Set() });
  const finTwoPc = AM.planModel({ domain: 'shop', project: 'done-two', saved: AGO1, planner: { name: cloudA.name, harness: 'claude' }, agents: [cloudA, pcA, pcB], tasks: [{ id: 'T-001', title: 'Done', state: 'merged', byAgent: pcA.agent, by: pcA.name, since: AGO1 }] }, { now: NOW, busy: new Set() });
  ok(finOnePc.sub === '1 task · last merge 1 min ago' && finTwoPc.sub === '1 task · 2 computers · last merge 1 min ago', 'all/model.js planModel leaves PHONE_AND_WEB out of computer count', [finOnePc.sub, finTwoPc.sub]);
}

log('\n§5 Which agent can continue (Simple & Pro): cloud is Claude & ChatGPT with phone sign, never Unnamed computer or waiting');
{
  const res = SC.resolveComputers({ machines: ['macbook-pro-bb22cc', CLOUD_M], isHere: (m) => m === 'macbook-pro-bb22cc', hereName: 'MacBook Pro' });
  const gc = SC.groupComputers(
    [{ scope: 'claude', machine: CLOUD_M, harness: 'Claude', writtenAt: AGO1 }, { scope: 'codex', machine: 'macbook-pro-bb22cc', harness: 'Codex', writtenAt: AGO1 }],
    { domain: 'shop', project: 'shop', isHere: (m) => m === 'macbook-pro-bb22cc', sync: { incoming: ['shop/state/codex/' + CLOUD_M + '/handoff.md'] }, resolved: res }
  );
  const cloudGroup = gc.physical.find((g) => g.cloud);
  ok(cloudGroup && cloudGroup.name === PHONE_AND_WEB && cloudGroup.cloud === true, 'setup-check groupComputers marks cloud group and names it Claude & ChatGPT', gc.physical);
  const names = M.computerNameMap({ ok: true, thisComputer: { key: 'install:bb22cc', name: 'MacBook Pro', machineIds: ['macbook-pro-bb22cc'], installIds: ['bb22cc'] }, others: [] });
  const codexTool = { id: 'codex', label: 'Codex', status: 'ready', parts: { mcp: { state: 'ok', word: 'ok' }, skills: { state: 'ok', word: 'ok' }, block: { state: 'ok', word: 'ok' }, hooks: { state: 'none', word: 'none' } }, saved: { at: AGO1, thisMachine: true, machine: 'macbook-pro-bb22cc' }, use: { inUse: true, lastUsedAt: AGO1 } };
  const grid = M.harnessGrid({ tools: [codexTool], physical: gc.physical, toFix: [] }, { names, now: NOW });
  ok(grid && grid.computers.length === 2 && grid.computers[1].name === PHONE_AND_WEB && grid.computers[1].cloud === true, 'harnessGrid names cloud Claude & ChatGPT (not Unnamed computer) even when /api/computers omits cloud', grid && grid.computers);
  ok(grid && grid.rows[0].cells.c0.kind !== 'waiting', 'cloud column never shows waiting/needs-you from sync-incoming', grid && grid.rows[0].cells.c0);
  const simpleGrid = P.harnessGridHtml(grid);
  const c0Head = simpleGrid.slice(simpleGrid.indexOf('data-col="c0"'), simpleGrid.indexOf('</div>', simpleGrid.indexOf('data-col="c0"')));
  ok(c0Head.includes('data-icon="phone"') && !c0Head.includes('data-icon="computer"') && c0Head.includes('Claude &amp; ChatGPT') && !simpleGrid.includes('Unnamed computer'), 'Simple Which agent can continue uses phone icon and Claude & ChatGPT', c0Head);
  const proAgents = AT.agentsTabHtml({ grid, files: [], skills: [], notices: [] });
  ok(proAgents.includes('data-icon="phone"') && proAgents.includes('Claude &amp; ChatGPT') && !proAgents.includes('Unnamed computer'), 'Pro Agents tab uses phone icon and Claude & ChatGPT', proAgents.slice(0, 600));
  ok(!plain(simpleGrid).includes('For other computers we only know what they saved'), 'Simple grid omits "For other computers…" when only the cloud column is present', plain(simpleGrid));
  ok(!plain(proAgents).includes('For other computers we only know what they saved'), 'Pro Agents tab omits "For other computers…" when only the cloud column is present', plain(proAgents));
  const resPc = SC.resolveComputers({ machines: ['macbook-pro-bb22cc', PC_M, CLOUD_M], isHere: (m) => m === 'macbook-pro-bb22cc', hereName: 'MacBook Pro' });
  const gcPc = SC.groupComputers(
    [{ scope: 'claude', machine: CLOUD_M, harness: 'Claude', writtenAt: AGO1 }, { scope: 'codex', machine: 'macbook-pro-bb22cc', harness: 'Codex', writtenAt: AGO1 }, { scope: 'codex', machine: PC_M, harness: 'Codex', writtenAt: AGO1 }],
    { domain: 'shop', project: 'shop', isHere: (m) => m === 'macbook-pro-bb22cc', resolved: resPc }
  );
  const gridPc = M.harnessGrid({ tools: [codexTool], physical: gcPc.physical, toFix: [] }, { names, now: NOW });
  ok(plain(P.harnessGridHtml(gridPc)).includes('For other computers we only know what they saved') && plain(AT.agentsTabHtml({ grid: gridPc, files: [], skills: [], notices: [] })).includes('For other computers we only know what they saved'), 'Simple and Pro still show "For other computers…" when another real computer column is present');
}

log('\n§6 Plan tile sentence, setup-step cloud words and nowNotices');
{
  const planOf = (read, plan) => RM.tilesModel({ read, plan }).find((t) => t.id === 'plan');
  const t3 = RM.tilesModel({ read: { cloudPlan: { state: 'read', app: 'Claude', tasks: 3 } }, plan: { version: null, tasks: null, by: 'Codex' } });
  const p3 = t3.find((t) => t.id === 'plan');
  ok(p3 && p3.line === 'Its plan from Claude has 3 tasks. Codex reads it and makes the tasks.' && p3.whole === true, 'Plan tile shows cloud plan sentence with app, tasks and orchestrator', p3);
  ok(RP.tilesHtml(t3).includes('rd-tile is-whole') && /\.rd-tile\.is-whole\s+span\s*\{[^}]*-webkit-line-clamp:\s*unset/.test(readFileSync(path.join(ROOT, 'src/public/next/views/projects/read.css'), 'utf8')), 'Plan tile with cloud plan sentence is unclamped (is-whole)');
  ok(planOf({ cloudPlan: { state: 'read', app: null, tasks: 1 } }, { version: null, tasks: null, by: 'Codex' }).line === 'Its plan from Claude & ChatGPT has 1 task. Codex reads it and makes the tasks.', 'Plan tile: no app known uses Claude & ChatGPT and singular 1 task');
  ok(planOf({ cloudPlan: { state: 'read', app: 'ChatGPT', tasks: 2 } }, { version: null, tasks: null, by: 'Claude Code' }).line === 'Its plan from ChatGPT has 2 tasks. Claude Code reads it and makes the tasks.', 'Plan tile: 2 tasks with ChatGPT and Claude Code');
  ok(planOf({ cloudPlan: { state: 'read', app: 'Claude', tasks: 0 } }, { version: null, tasks: null, by: 'Codex' }).line === 'not written yet'
    && planOf({ cloudPlan: { state: 'unread', app: 'Claude', tasks: 3 } }, { version: null, tasks: null, by: 'Codex' }).line === 'not written yet'
    && planOf({ cloudPlan: { state: 'read', app: 'Claude', tasks: 3 } }, { version: null, tasks: null, by: '' }).line === 'not written yet', 'Plan tile keeps "not written yet" for 0 tasks, unread plan, or unknown orchestrator');
  const tMade = RM.tilesModel({ read: { cloudPlan: { state: 'read', app: 'Claude', tasks: 3 } }, plan: { version: 1, tasks: 3, by: 'Codex' } });
  const tPlain = RM.tilesModel({ read: {}, plan: { version: null, tasks: null, by: 'Codex' } });
  ok(tMade.find((t) => t.id === 'plan').line === '3 tasks' && !RP.tilesHtml(tMade).includes('is-whole') && tPlain.find((t) => t.id === 'plan').line === 'not written yet' && !RP.tilesHtml(tPlain).includes('is-whole'), 'Plan tile is unchanged once spec has a version or without a cloud plan');
  const seedSrc = functionSource(memSrc, 'prjSeedKnow');
  let seeded = null;
  new Function('rdMount', 'sessionStartFor', 'prjTasksResp', 'state', 'routeNoteNotices', 'harnessHalf', `${seedSrc}\nprjSeedKnow();`)(
    { api: { seed: (x) => { seeded = x; } } }, () => null, () => ({ spec: { present: false }, orchestration: { orchestrator: { name: 'Codex · MacBook Pro' } } }), { projectRead: {} }, () => [], T.harnessHalf
  );
  ok(seeded && seeded.plan && seeded.plan.by === 'Codex', 'prjSeedKnow passes orchestrator harness name from tasks reading', seeded);

  const baseTool = { id: 'codex', label: 'Codex', parts: { mcp: { state: 'none', word: 'not connected' }, skills: { state: 'ok', word: 'ok' }, block: { state: 'ok', word: 'ok' }, hooks: { state: 'none', word: 'none' } } };
  const tCloudStep = { ...baseTool, saved: { at: AGO1, thisMachine: false, machine: CLOUD_M } };
  const tPcStep = { ...baseTool, saved: { at: AGO1, thisMachine: false, machine: PC_M } };
  const dCloud = { tools: [tCloudStep], physical: [{ name: PHONE_AND_WEB, cloud: true, thisComputer: false, installs: [{ primary: CLOUD_M, names: [CLOUD_M] }] }], toFix: [] };
  const dPc = { tools: [tPcStep], physical: [{ name: 'Mac mini', thisComputer: false, installs: [{ primary: PC_M, names: [PC_M] }] }], toFix: [] };
  const rCloud = SS.guideStepReason({ key: 'mcp', state: 'todo' }, tCloudStep, { data: dCloud });
  const rPc = SS.guideStepReason({ key: 'mcp', state: 'todo' }, tPcStep, { data: dPc });
  ok(rCloud.includes('in the cloud') && !rCloud.includes('on ' + PHONE_AND_WEB) && rPc.includes('on Mac mini'), 'setup-step guideStepReason: cloud vs computer', [rCloud, rPc]);
  const sCloud = plain(SS.toolGuideSteps(tCloudStep, dCloud).steps.find((x) => x.key === 'save').html);
  const sPc = plain(SS.toolGuideSteps(tPcStep, dPc).steps.find((x) => x.key === 'save').html);
  ok(sCloud.includes('It has saved this project in the cloud.') && !sCloud.includes('from ' + PHONE_AND_WEB) && sPc.includes('It has saved this project from Mac mini.'), 'setup-step save step: cloud vs computer', [sCloud, sPc]);

  const nCloud = M.nowNotices({ elsewhere: { machine: PHONE_AND_WEB, scope: 'claude', age: '5 min ago' } })[0];
  const nPc = M.nowNotices({ elsewhere: { machine: 'Mac mini', scope: 'codex', age: '5 min ago' } })[0];
  ok(nCloud && nCloud.title === 'Something was saved in the cloud after this computer’s last save.' && !/computer/i.test(nCloud.line) && nCloud.actions && nCloud.actions[0].label === 'Back up now', 'nowNotices: cloud elsewhere notice', nCloud);
  ok(nPc && nPc.title === 'Mac mini saved after this computer.' && nPc.actions && nPc.actions[0].label === 'Back up now', 'nowNotices: computer elsewhere notice unchanged', nPc);
}

done();

#!/usr/bin/env node
/**
 * test-agents-setup.js — the Agents setup redesign (owner-approved
 * PROPOSAL-agents-setup, decisions 1–10 as recommended).
 *
 * Every agent needs three things on a computer — CONNECTED (this computer
 * only), KNOWS HOW TO USE THE CURATOR (its skills, this computer only), KNOWS
 * THIS PROJECT (the instruction file, carried by the project's git) — and its
 * first save from this computer is the PROOF. This suite drives the pure
 * models and the DOM-free page over one fixture per cause and checks:
 *
 *   §1  the TRUE reason for every needs-you cause, one function for the
 *       card, the row and Pro's Reason column; the one tinted to-do line
 *   §2  never-hide: pageParityFaults over the REAL agentsPanel in both modes,
 *       per cause, plus a planted fault that must be caught
 *   §3  the instructions item always offers Copy + Show the file (decision 1);
 *       the project's instructions card (decision 5)
 *   §4  a Ready agent folds to one line of ticks + Copy (decision 10)
 *   §5  the reader: the one step left first, then Then, then Done with each
 *       route, then the other computer, then the evidence folded
 *   §6  "Open this project in ‹agent›": folder, steps, check prompt and its
 *       answer, the second-copy and folder-not-set notices, B1 "unknown"
 *   §7  Pro: "Per harness" RETIRED; All computers / This Mac; a computer on
 *       every row; another computer is what a save proves, else "unknown"
 *   §8  the hooks words (decision 9)
 *   §9  findOtherCopies (B3): local refs only, never a fetch, never the set
 *       folder itself
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const S = await import('../src/public/next/views/setup-step.js');
const C = await import('../src/brain/setup-check.js');

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const iso = (ms) => new Date(Date.now() - ms).toISOString();
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const ok4 = (word) => ({ state: 'ok', word });

const base = () => ({ ok: true, domain: 'software', project: 'harbor-api', checkedAt: iso(3e4),
  repo: { path: '/u/code/harbor-api', display: '~/code/harbor-api', exists: true },
  tools: [{ id: 'antigravity', label: 'Antigravity', status: 'ready',
    saved: { state: 'ok', at: iso(8 * 60e3), scope: 'antigravity', machine: 'studio-mac', thisMachine: true },
    parts: { mcp: ok4('configured'), skills: ok4('2 of 2 current'), block: ok4('current · at the top'), hooks: { state: 'none', word: 'not wired, optional' } },
    reads: ['AGENTS.md'],
    block: { files: [{ name: 'AGENTS.md', present: true, hasBlock: true, current: true, atTop: true, git: { committed: true, pushed: true } }] },
    mcpTarget: { display: '~/.gemini/config/mcp_config.json', file: '/u/.gemini/config/mcp_config.json' } }],
  physical: [], computers: [], toFix: [], addable: [] });

// One fixture per needs-you cause the contract names, and the TRUE reason.
const CAUSES = {
  'first save missing (saved on another computer)': {
    f: (d) => { d.tools[0].saved = { state: 'ok', at: iso(60 * 86400e3), scope: 'antigravity', machine: 'travel-air', thisMachine: false }; },
    reason: /^Has not saved from this Mac yet — it last saved .+ on travel-air\.$/, next: 'save', kind: 'needs-you' },
  'first save missing (never saved)': {
    f: (d) => { d.tools[0].saved = { state: 'none', at: null }; },
    reason: /^Has not saved this project yet\.$/, next: 'save', kind: 'needs-you' },
  'saved under another name': {
    f: (d) => { d.tools[0].saved.wrongScope = true; d.toFix = [{ tool: 'antigravity', kind: 'wrong-scope', text: 'Antigravity saved under “main”, not under its own name.', fixes: [{ kind: 'copy-block' }] }]; },
    reason: /^It saved under another name\.$/, next: 'save', kind: 'needs-you' },
  'folder not set': {
    f: (d) => { d.repo = null; d.tools[0].parts.block = { state: 'not-checked', word: 'not checked' }; d.tools[0].block = { files: [] }; d.tools[0].saved = { state: 'none', at: null }; },
    reason: /^Set this project’s folder so its instructions can be checked\.$/, next: 'instructions', kind: 'needs-you' },
  'instructions block missing': {
    f: (d) => { d.tools[0].parts.block = { state: 'fix', word: 'no block' }; d.tools[0].block.files[0] = { name: 'AGENTS.md', present: true, hasBlock: false };
      d.toFix = [{ tool: 'antigravity', kind: 'block-missing', text: 'AGENTS.md does not mention this project.', fixes: [{ kind: 'copy-block' }] }]; },
    reason: /^Its instructions don’t mention this project yet\.$/, next: 'instructions', kind: 'needs-you' },
  'instructions block stale': {
    f: (d) => { d.tools[0].parts.block = { state: 'fix', word: 'older' }; d.tools[0].block.files[0].current = false;
      d.toFix = [{ tool: 'antigravity', kind: 'block-outdated', text: 'AGENTS.md has older instructions.', fixes: [{ kind: 'copy-block' }] }]; },
    reason: /^Its instructions are out of date, so it may skip saving\.$/, next: 'instructions', kind: 'needs-you' },
  'connection missing': {
    f: (d) => { d.tools[0].parts.mcp = { state: 'none', word: 'not found' }; d.tools[0].saved = { state: 'none', at: null }; },
    reason: /^Not connected to The Curator on this Mac yet\.$/, next: 'connect', kind: 'off' },
  'skills missing': {
    f: (d) => { d.tools[0].parts.skills = { state: 'fix', word: 'missing' };
      d.toFix = [{ tool: 'antigravity', kind: 'skills', reason: 'missing', skills: ['my-curator'], text: 'The skills are not in Antigravity’s skills folder.', fixes: [{ kind: 'download-skill', skill: 'my-curator', href: '/api/setup/skills/my-curator.zip', label: 'Download my-curator.zip' }] }]; },
    reason: /^Its skills are not installed\.$/, next: 'skills', kind: 'needs-you' },
  'skills stale': {
    f: (d) => { d.tools[0].parts.skills = { state: 'fix', word: 'outdated' };
      d.toFix = [{ tool: 'antigravity', kind: 'skills', reason: 'outdated', skills: ['my-curator'], text: 'Antigravity’s my-curator skill is older than this app’s.', fixes: [{ kind: 'download-skill', skill: 'my-curator', href: '/api/setup/skills/my-curator.zip', label: 'Download my-curator.zip' }] }]; },
    reason: /^Its skills are out of date\.$/, next: 'skills', kind: 'needs-you' },
  'another copy of the repo on this Mac': {
    f: (d) => { d.otherCopies = [{ path: '/u/Desktop/harbor-api-old', display: '~/Desktop/harbor-api-old', why: 'git-remote', whyText: 'Its origin is this project’s repository.', behind: 3 }]; },
    reason: /^Saved .+ from this Mac\.$/, next: null, kind: 'ready', copy: true },
};
const build = (name) => { const d = base(); CAUSES[name].f(d); return d; };

/** The Agents tab's model, as prjAgentsModel gathers it (memory.js). */
function agentsModel(d, pro) {
  const o = { machineWord: 'Mac' };
  const m = { pro, machineWord: 'Mac', state: 'ok', rows: M.harnessRows(d, o),
    instructions: M.instructionsCard(d, o),
    cards: pro ? [] : d.tools.map((t) => M.agentChecklist(t, d, { ...o, simple: true })),
    travel: M.NOT_TRAVEL_NOTICE,
    notices: M.toFixNotices(d, pro, o).concat(M.copyNotices(d, o)), checkedWords: 'checked just now' };
  if (pro) m.matrix = { rows: M.agentMatrix(d, o), view: 'all' };
  return m;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the TRUE reason for each cause — one function for the card, the row and Pro');
for (const [name, c] of Object.entries(CAUSES)) {
  const d = build(name);
  const t = d.tools[0];
  const card = M.agentChecklist(t, d, { machineWord: 'Mac' });
  const proRow = M.agentMatrix(d, { machineWord: 'Mac' }).find((r) => r.here);
  ok(card.kind === c.kind && c.reason.test(card.reason), name + ': ' + c.kind + ', "' + card.reason + '"', JSON.stringify([card.kind, card.reason]));
  if (c.kind !== 'ready') ok(proRow.reason === card.reason, '…Pro\'s Reason column says the same sentence', JSON.stringify([proRow.reason, card.reason]));
  const next = card.items.filter((i) => i.next).map((i) => i.key);
  ok(JSON.stringify(next) === JSON.stringify(c.next ? [c.next] : []), '…the ONE tinted line is ' + (c.next || 'none'), JSON.stringify(next));
  if (!card.ready) {
    const html = P.agentCardHtml(card);
    ok(words(html).includes(card.reason), '…the card prints the reason beside its status (never "Needs you" alone)');
    const nx = card.items.find((i) => i.next);
    if (nx && nx.key !== 'instructions') ok(!!nx.action, '…the to-do line carries its ONE action', JSON.stringify(nx));
  }
}
{
  // A to-fix reason never quotes the server's technical words in Simple.
  const d = build('skills missing');
  const card = M.agentChecklist(d.tools[0], d, { machineWord: 'Mac' });
  ok(!/\bMCP\b|harness|snippet/.test(card.reason), 'Simple reasons do not quote "MCP", "harness", "snippet"', card.reason);
  const sv = card.items.find((i) => i.key === 'save');
  ok(sv.proof === true && sv.route.key === 'personal-sync', 'the save line is the proof, carried by Sync (decision 3)');
  ok(card.items.map((i) => i.route.key).join() === 'this-computer,this-computer,project-git,personal-sync', 'each line names its route');
}

// ═══════════════════════════════════════════════════════════════════════════
{
  // Two things left: the reason is the TINTED line's, never another line's.
  // Rebased on v4.6.0 (final round 2: a step TO FIX leads — nextGuideStep —
  // so the row, the card and the reader all lead with the same fix).
  const d = build('skills missing'); d.tools[0].saved.wrongScope = true; d.tools[0].parts.skills = { state: 'none', word: 'not installed' }; d.tools[0].skillsTarget = { path: '~/.gemini/config/plugins/the-curator/skills', verified: true }; d.toFix = [{ tool: 'antigravity', kind: 'wrong-scope', text: 'Antigravity saved under “main”.', fixes: [] }];
  const c = M.agentChecklist(d.tools[0], d, { machineWord: 'Mac' });
  const nx = c.items.find((i) => i.next);
  ok(nx && nx.key === 'save' && /another name/.test(c.reason) && !/skills/i.test(c.reason), 'skills to do + a save under another name: the fix leads (v4.6.0) and the reason is the tinted line\'s (the save), not the skills\'', JSON.stringify([c.reason, nx && nx.key]));
  const rb = S.toolReaderContent(d, 'antigravity', { pro: false, word: 'Mac' }).bodyHtml;
  ok(/class="mem-setup-todo[^"]*"[^>]*data-guide-step="save"[\s\S]*?data-setup-act="open-in-agent"[\s\S]*aria-label="Then"[\s\S]*data-guide-step="skills"/.test(rb), '…the reader opens on that save (with "Which folder, and how to check?") and the skills follow under Then');
}

section('§2 never-hide — the REAL agentsPanel, both modes, per cause');
for (const name of Object.keys(CAUSES)) {
  const d = build(name);
  const simple = P.agentsPanel(agentsModel(d, false));
  const pro = P.agentsPanel(agentsModel(d, true));
  const faults = pageParityFaults({ simpleTabs: { agents: simple }, proTabs: { agents: pro }, proOnly: [] });
  ok(faults.length === 0, name + ': every never-hide item Pro shows is in Simple', faults);
  ok(words(simple).includes('What does not travel') && words(pro).includes('What does not travel'), '…"What does not travel" in both modes');
  ok(words(simple).includes('This project’s agent instructions') && words(pro).includes('This project’s agent instructions'), '…the instructions card in both modes');
  if (CAUSES[name].copy) {
    ok(/Another copy of harbor-api is on this Mac\./.test(words(simple)) && /Another copy of harbor-api is on this Mac\./.test(words(pro))
      && /3 commits behind its remote, as of its last fetch/.test(words(simple)), '…the second-copy notice in both modes, "behind" as of its last fetch');
  }
}
{
  // The guard can fail: a Simple layout that drops the reason is caught.
  const d = build('first save missing (saved on another computer)');
  const m = agentsModel(d, false);
  m.cards = m.cards.map((c) => ({ ...c, reason: 'Needs you.' }));
  const faults = pageParityFaults({ simpleTabs: { agents: P.agentsPanel(m) }, proTabs: { agents: P.agentsPanel(agentsModel(d, true)) }, proOnly: [] });
  ok(faults.some((f) => /Has not saved from this Mac yet/.test(f)), 'CONTROL: a Simple card without the reason is caught', faults);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 the instructions: always Copy + Show the file; the project card');
for (const name of Object.keys(CAUSES)) {
  const d = build(name);
  const card = M.agentChecklist(d.tools[0], d, { machineWord: 'Mac' });
  const it = card.items.find((i) => i.key === 'instructions');
  ok(it.pair === 'instructions' && it.actions.map((a) => a.attrs['data-setup-act']).join() === 'copy-block,file-open', name + ': the instructions line offers Copy the instructions + Show the file');
}
{
  const d = build('first save missing (saved on another computer)');
  const it = M.agentChecklist(d.tools[0], d, { machineWord: 'Mac' }).items.find((i) => i.key === 'instructions');
  ok(/Nothing to paste into Antigravity itself — it reads AGENTS\.md from the folder you open\./.test(it.reason) && /committed and pushed/.test(it.reason),
    'a current file says there is nothing to paste into the agent, and that it is committed and pushed', it.reason);
  const g = S.toolGuideSteps(d.tools[0], d).steps[2];
  ok(g.state === 'done' && /data-setup-act="copy-block"/.test(g.doors) && /data-setup-act="file-open"/.test(g.doors), 'the guide\'s done step 3 offers the same pair (the reader agrees)');
  const ic = M.instructionsCard(d, { machineWord: 'Mac' });
  ok(ic.rows.length === 1 && ic.rows[0].name === 'AGENTS.md' && /current · at the top · read by Antigravity · committed and pushed/.test(ic.rows[0].meta), 'the card: each file, its state, who reads it, committed and pushed', ic.rows);
  ok(ic.actions.map((a) => a.attrs['data-setup-act']).join() === 'copy-block,file-open' && /~\/code\/harbor-api/.test(ic.line) && /not from the agent app’s own settings/.test(ic.line), '…Copy the instructions + Show the file; the folder named; not the agent app\'s settings');
  const nf = M.instructionsCard(build('folder not set'), { machineWord: 'Mac' });
  ok(nf.rows.length === 0 && nf.actions[1].attrs['data-setup-act'] === 'choose-repo', 'no folder set: Copy the instructions + Set the folder');
  ok(M.gitPhrase({ committed: true, pushed: false }) === 'committed, not pushed yet' && M.gitPhrase({ committed: false }) === 'not committed yet' && M.gitPhrase(null) === '', 'git words');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 a Ready agent folds (decision 10)');
{
  const d = base();
  const card = M.agentChecklist(d.tools[0], d, { machineWord: 'Mac' });
  const html = P.agentCardHtml(card);
  const doc = parseHtml(html);
  ok(card.ready && card.ticks.length === 4 && !/kit-cl-item"/.test(html) && /kit-cl-tick/.test(html), 'one line of four ticks, no items');
  ok((html.match(/<button/g) || []).length === 2 && /data-setup-act="copy-block"/.test(html) && /Open its checklist/.test(html), '…Copy the instructions and the door to its checklist, nothing else');
  ok(/Knows this project · AGENTS\.md/.test(words(html)) && /Saved from this Mac/.test(words(html)) && doc, '…the ticks say what is done, in words');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the reader — the one step left first');
{
  const d = build('first save missing (saved on another computer)');
  d.physical = [
    { thisComputer: true, installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: true, saves: [] }] },
    { thisComputer: false, installs: [{ primary: 'travel-air', names: ['travel-air'], thisComputer: false, saves: [{ at: iso(60 * 86400e3), tool: 'antigravity', scope: 'antigravity' }] }] },
  ];
  const r = S.toolReaderContent(d, 'antigravity', { pro: false, word: 'Mac' });
  const b = r.bodyHtml;
  const at = (s) => b.indexOf(s);
  ok(at('mem-setup-todo') > 0 && at('mem-setup-todo') < at('mem-setup-done"') && at('mem-setup-done"') < at('mem-setup-other') && at('mem-setup-other') < at('mem-setup-evfold'),
    'to-do box → Done on this Mac → On your other computer → the evidence (folded)');
  ok(/^1 step left on this Mac\. Last saved .+ on travel-air\./.test(words(b)), 'the head: one step left on this Mac, last saved on travel-air', words(b).slice(0, 120));
  const todo = (/<section class="mem-setup-todo[\s\S]*?<\/section>/.exec(b) || [''])[0];
  ok(/Let it save once, from this Mac/.test(words(todo)) && /data-setup-act="copy-path" data-path="\/u\/code\/harbor-api"/.test(todo) && /Show in Finder/.test(todo)
    && /Copy the first message/.test(todo) && /data-setup-act="open-in-agent"/.test(todo), '…the to-do box: the exact folder, Copy, Show in Finder, Copy the first message, Which folder');
  ok(/Done on this Mac · 3 of 3/.test(words(b)) && (b.match(/data-travels="this-computer"/g) || []).length >= 2 && /data-travels="project-git"/.test(b), '…three done items, each with its route');
  ok(/travel-air/.test(words((/mem-setup-other[\s\S]*?<\/section>/.exec(b) || [''])[0])) && /can’t read that computer’s settings/.test(words(b)), '…the other computer: what a save proves, the rest it can\'t read');
  ok(r.typeLabel === 'Agent' && !/agent harness|partly checked|Connection \(MCP\)|not measured/.test(words(b)), 'Simple words: "Agent", no "agent harness", "MCP", "not measured"');
  const pr = S.toolReaderContent(d, 'antigravity', { pro: true, word: 'Mac' });
  ok(pr.typeLabel === 'Agent harness' && /data-guide-step="hooks"/.test(pr.bodyHtml) && /mem-setup-evfold" open/.test(pr.bodyHtml), 'Pro: "Agent harness", the optional hooks line, the evidence open');
  const ready = S.toolReaderContent(base(), 'antigravity', { pro: false, word: 'Mac' }).bodyHtml;
  ok(!/mem-setup-todo/.test(ready) && /^Nothing left to do on this Mac\./.test(words(ready)), 'Ready: the same layout, no to-do box');
  const two = build('skills missing'); two.tools[0].saved = { state: 'none', at: null };
  const tb = S.toolReaderContent(two, 'antigravity', { pro: false, word: 'Mac' }).bodyHtml;
  ok(/mem-setup-todo[^>]*id="mem-setup-gstep-skills"/.test(tb) && /aria-label="Then"[\s\S]*data-setup-act="open-in-agent"/.test(tb),
    'two steps left: the skills lead, and the save under Then still offers "Which folder, and how to check?"');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 "Open this project in ‹agent›"');
{
  const d = build('another copy of the repo on this Mac');
  d.markerLine = 'software/harbor-api';
  const s = S.openInAgentContent(d, 'antigravity', { pro: false, word: 'Mac' });
  const w = words(s.bodyHtml);
  ok(s.title === 'Open this project in Antigravity' && /data-setup-act="copy-path" data-path="\/u\/code\/harbor-api"/.test(s.bodyHtml) && /Show in Finder/.test(w), 'the exact folder, Copy, Show in Finder');
  ok((s.bodyHtml.match(/settings-block-num/g) || []).length === 3, 'three steps');
  ok(w.includes(S.CHECK_PROMPT) && /data-setup-act="copy-check-prompt"/.test(s.bodyHtml) && /It should answer: folder \/u\/code\/harbor-api \.curator-project software\/harbor-api/.test(w), 'the check prompt, copyable, and what it should answer', w);
  ok(/Another copy of harbor-api is on this Mac\./.test(w) && /3 commits behind its remote, as of its last fetch/.test(w) && /data-setup-act="use-repo" data-path="\/u\/Desktop\/harbor-api-old"/.test(s.bodyHtml), 'the second-copy notice, with Use the other one');
  ok(/last opened in: unknown/.test(w), 'B1 not built: the folder a save came from is said as unknown (decision 6)');
  ok(/has not checked Antigravity’s menu words/.test(w) && /menu wording is not measured/.test(words(S.openInAgentContent(d, 'antigravity', { pro: true, word: 'Mac' }).bodyHtml)), 'the agent\'s menu words are labelled unmeasured');
  ok(!/data-setup-act="(?:apply|install|write)/.test(s.bodyHtml), 'nothing in the sheet writes another tool\'s config');
  const nf = words(S.openInAgentContent(build('folder not set'), 'antigravity', { pro: false, word: 'Mac' }).bodyHtml);
  ok(/Where is harbor-api’s code on this Mac\? Not set yet\./.test(nf), 'folder not set: the notice, with Set the folder', nf.slice(0, 300));
  ok(S.openInAgentContent(d, 'nope') === null, 'an unknown agent: null');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 Pro — "Per harness" retired; All computers / This Mac; a computer on every row');
{
  const d = build('first save missing (saved on another computer)');
  d.physical = [
    { thisComputer: true, installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: true, saves: [] }] },
    { thisComputer: false, installs: [{ primary: 'travel-air', names: ['travel-air'], thisComputer: false, saves: [{ at: iso(60 * 86400e3), tool: 'antigravity', scope: 'antigravity', ownScope: true }] }] },
  ];
  const rows = M.agentMatrix(d, { machineWord: 'Mac' });
  ok(M.agentMatrixPerHarness === undefined, 'RETIRED BY NAME: agentMatrixPerHarness ("Per harness") is gone');
  ok(rows.length === 2 && rows.every((r) => r.computer) && rows[0].computer === 'this Mac' && rows[1].computer === 'travel-air', 'one row per computer, each naming it', rows.map((r) => r.computer));
  ok(rows[0].lastSave === null, 'this Mac\'s row never borrows another computer\'s save (the owner\'s misreading)');
  ok(/^worked .+ \(its last save\)$/.test(rows[1].connected) && /^worked/.test(rows[1].instructions) && rows[1].skills === 'unknown' && rows[1].hooks === 'unknown', 'another computer: what a save under its own name proves, else unknown — never "done"', rows[1]);
  ok(M.agentMatrixView(rows, 'here').length === 1 && M.agentMatrixView(rows, 'all').length === 2, 'This Mac / All computers');
  const html = P.agentsPanel(agentsModel(d, true));
  ok(/data-kit-seg="all"/.test(html) && /data-kit-seg="here"/.test(html) && /All computers/.test(words(html)) && /This Mac/.test(words(html)) && !/Per harness/.test(words(html)), 'the toggle reads All computers / This Mac; no "Per harness"');
  ok(/Reason/.test(words(html)) && /Connection · this computer only/.test(words(html)) && /Instructions · project’s git/.test(words(html)), 'a Reason column; the route under each check\'s name');
  const g = M.agentByComputer(d.tools[0], d, { machineWord: 'Mac' });
  ok(g.computers.join() === 'travel-air' && g.rows.find((r) => r.key === 'skills').others[0] === 'unknown' && g.rows.find((r) => r.key === 'instructions').travels === 'yes — git pull', 'Computers grid: per agent, this Mac beside travel-air, what travels');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 hooks (decision 9)');
{
  const t = (hooks, evidence) => ({ id: 'x', parts: { hooks }, hooks: { evidence } });
  ok(S.hooksWord(t({ state: 'none', word: 'not wired, optional' })) === 'not wired', '"not wired"');
  ok(S.hooksWord(t({ state: 'unmeasured', word: 'wired · unmeasured' })) === 'not seen running', '"not seen running" — never "not measured"');
  ok(/^wired · seen /.test(S.hooksWord(t({ state: 'unmeasured', word: 'wired' }, { stop: { at: iso(3600e3) } }))), '"wired · seen ‹age›"');
  ok(/optional/.test(S.HOOKS_INFO) && /never decide whether an agent is Ready/.test(S.HOOKS_INFO), 'the ⓘ words: optional, never decides Ready');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 findOtherCopies (B3) — local refs only, never a fetch');
{
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'agents-copies-')));
  try {
    const mk = (rel, marker) => { const p = join(home, rel); mkdirSync(p, { recursive: true }); if (marker) writeFileSync(join(p, '.curator-project'), marker + '\n'); return p; };
    const own = mk('code/harbor-api', 'software/harbor-api');
    const other = mk('Desktop/harbor-api-old', 'software/harbor-api');
    const foreign = mk('code/else', 'software/other-project');
    const calls = [];
    const git = async (cwd, args) => { calls.push(args.join(' ')); if (args[0] === 'rev-parse') return { ok: true, out: 'origin/main\n' }; return { ok: true, out: '3\n' }; };
    const out = await C.findOtherCopies({ home, domain: 'software', project: 'harbor-api', repoPath: own, git,
      sources: [{ path: own, why: 'claude-code' }, { path: other, why: 'claude-code' }, { path: foreign, why: 'claude-code' }] });
    ok(out.length === 1 && out[0].path === other && out[0].behind === 3, 'the other copy, not the set folder, not another project\'s; behind 3', out);
    ok(calls.length && calls.every((c) => !/fetch|pull|remote update/.test(c)), 'git is read-only over local refs: no fetch', calls);
    const none = await C.findOtherCopies({ home, domain: 'software', project: 'harbor-api', repoPath: own, git: async () => ({ ok: false, out: '' }), sources: [{ path: other, why: 'claude-code' }] });
    ok(none[0].behind === null, 'no upstream: "behind" is unknown (null), not 0');
    ok((await C.findOtherCopies({ home, domain: 'software', project: 'harbor-api', repoPath: '' })).length === 0, 'no folder set: nothing');
  } finally { rmSync(home, { recursive: true, force: true }); }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§F a fix appears ONCE (owner decision, 2026-11-30): on its checklist line; the notice points there');
{
  // Every press in the panel, by its identity (its data attributes and href).
  const presses = (html) => [...String(html).matchAll(/<(button|a)\b([^>]*)>/g)]
    .map((m) => m[2]).filter((a) => /data-(setup|prj)-act=|href="\/api\/setup\//.test(a))
    .map((a) => [...a.matchAll(/\s((?:data-[a-z-]+|href))="([^"]*)"/g)].filter((x) => x[1] !== 'data-prompt').map((x) => x[1] + '=' + x[2]).sort().join(' '));
  const sigOf = (spec) => Object.entries((spec && spec.attrs) || {}).filter(([k]) => k !== 'data-prompt' && (k.startsWith('data-') || k === 'href'))
    .map(([k, v]) => k + '=' + String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')).sort().join(' ');
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const noticeBlocks = (html) => String(html).split('<div class="kit-notice ').slice(1).map((x) => '<div class="kit-notice ' + x);
  const noticeBlock = (html, title) => noticeBlocks(html).find((b) => b.includes('<p class="kit-notice-title">' + esc(title) + '</p>')) || null;
  let checked = 0;
  for (const [name] of Object.entries(CAUSES)) {
    const d = build(name);
    if (!(d.toFix || []).length) continue;
    const t = d.tools[0];
    // Simple: the cards are drawn — the fix lives on the line, ONCE.
    const sm = agentsModel(d, false);
    const sHtml = P.agentsPanel(sm);
    const card = sm.cards[0];
    for (const n of M.toFixNotices(d, false, { machineWord: 'Mac' })) {
      if (!n.pointsTo) continue;
      checked++;
      const line = card.items.find((i) => i.key === n.pointsTo.line);
      const block = noticeBlock(sHtml, n.title);
      ok(block && !/<button|<a\b/.test(block) && /checklist, on the “[^”]+” line\./.test(words(block)), name + ' (Simple): the notice says what is wrong and points to “' + line.title + '” — no button', block && block.slice(0, 300));
      if (line.key === 'instructions') {
        ok(line.actions.length === 2 && line.actions[0].attrs['data-setup-act'] === 'copy-block', '…its line carries the instructions pair (the one named exception)');
      } else {
        const sig = sigOf(line.action);
        const onNotices = presses(noticeBlocks(sHtml).join('')).filter((p) => p === sig).length;
        const onCard = presses(P.agentCardHtml(card)).filter((p) => p === sig).length;
        ok(sig && onNotices === 0 && onCard >= 1 && sHtml.includes(P.agentCardHtml(card)), '…the line\'s fix (' + line.action.label + ') is on its card and on NO notice', JSON.stringify([sig, onNotices, onCard]));
      }
    }
    // Pro: no cards — the notice carries the fix, once.
    const pHtml = P.agentsPanel(agentsModel(d, true));
    for (const n of M.toFixNotices(d, true, { machineWord: 'Mac' })) {
      const fix = n.actions.find((a) => a.attrs['data-setup-act'] !== 'tool-open');
      if (!fix) continue;
      const count = presses(noticeBlocks(pHtml).join('')).filter((p) => p === sigOf(fix)).length;
      ok(!n.pointsTo && count === 1 && !/prj-cards"><div/.test(pHtml), name + ' (Pro): no checklist cards — the notice carries its fix, once', JSON.stringify([sigOf(fix), count]));
    }
  }
  ok(checked >= 4, 'CONTROL: the rule was exercised on the to-fix causes (' + checked + ')');
  // CONTROL: a to-fix item that belongs to no checklist line keeps its fix on the notice in Simple.
  const d = build('skills missing'); d.toFix.push({ kind: 'sync-newer', text: 'A newer note is waiting on GitHub.', fixes: [{ kind: 'sync' }] });
  const n = M.toFixNotices(d, false, { machineWord: 'Mac' }).find((x) => /newer note/.test(x.title));
  ok(n && !n.pointsTo && n.actions.some((a) => a.attrs['data-setup-act'] === 'sync'), 'CONTROL: a fix with no checklist line stays on its notice (it still appears once)', JSON.stringify(n));
  // A to-fix item whose line can carry no press (a connection fix with nothing
  // to act on): the notice is not emptied — it keeps the way to its steps.
  const d2 = build('skills missing'); d2.tools[0].parts.mcp = { state: 'fix', word: 'broken' }; d2.toFix = [{ tool: 'antigravity', kind: 'bridge', text: 'Antigravity’s connection needs a fix.', fixes: [{ kind: 'reveal' }] }];
  const c2 = M.agentChecklist(d2.tools[0], d2, { machineWord: 'Mac' }).items.find((i) => i.key === 'connect');
  const n2 = M.toFixNotices(d2, false, { machineWord: 'Mac' })[0];
  ok(c2.action === null && !n2.pointsTo && n2.actions.some((a) => a.attrs['data-setup-act'] === 'tool-open'), 'CONTROL: a line with no press does not take the fix — its notice keeps the way to its steps', JSON.stringify([c2.action, n2]));
}

console.log('\n' + '─'.repeat(60));
console.log(`${failed ? '✗' : '✓'} test-agents-setup: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

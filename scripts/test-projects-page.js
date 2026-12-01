/**
 * The Projects page (phase 2 of the Simple/Pro redesign, 2026-11-27;
 * CONTRACT-projects-v2). OFFLINE: the REAL model (views/projects/model.js)
 * and the REAL markup (views/projects/page.js) — both DOM-free — driven in
 * plain Node with the v4.2 setup-check fixture.
 *
 *   §1 the harness rows: the closed status vocabulary from harnessRowModel
 *   §2 the header's one status sentence, from real state only
 *   §3 the Now tab's warnings, every one a kit notice
 *   §4 the layouts: Simple draws three tabs and the one quiet line; Pro six
 *      tabs, tables, the tile strip; NO per-block "PRO" marking anywhere (D5)
 *   §5 NEVER-HIDE over the whole page, tab by tab (test-helpers/pro-guard.js
 *      pageParityFaults): every warning Pro shows is on a Simple tab, and a
 *      Pro-only tab holds none that Simple does not
 *   §6 THE KIT GUARD: the page's own classes are layout only — a `prj-` class
 *      naming a row, chip, notice, table or fold is refused, and page.js uses
 *      no class outside the kit, the buttons and its own layout set
 *   §7 the connect checklist (the only numbers on the page)
 *   §8 the Starting kit's words, History, the Agents matrix, Computers
 *   §9 every to-fix line is a notice in BOTH modes, with its own fix
 *
 * Every guard here is proven by mutation (see the contract report).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const S = await import('../src/public/next/views/setup-step.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

// ── the fixture: the v4.2 setup payload (scripts/test-context-setup-modes.js) ──
const ok4 = (word) => ({ state: 'ok', word });
const demo = () => ({
  ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3),
  repo: null,
  tools: [
    { id: 'claude-code', label: 'Claude Code', status: 'ready',
      saved: { state: 'ok', at: iso(4 * 60e3), scope: 'claude-code', machine: 'mac-a', thisMachine: true, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: ok4('current'), block: ok4('current · at the top'), hooks: { state: 'none', word: 'not wired, optional' } },
      reads: ['CLAUDE.md'] },
    { id: 'antigravity', label: 'Antigravity', status: 'to-fix',
      saved: { state: 'ok', at: iso(2 * 3600e3), scope: 'antigravity', machine: 'mac-a', thisMachine: true, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: { state: 'fix', word: 'my-curator outdated' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'unmeasured', word: 'wired · unmeasured' } },
      reads: ['AGENTS.md', 'GEMINI.md'],
      skillsTarget: { path: '~/.gemini/config/plugins/the-curator/skills', verified: true } },
    { id: 'codex', label: 'Codex', status: 'no-save', saved: { state: 'none', at: null },
      parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'none', word: 'not installed' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'none', word: '—' } },
      reads: ['AGENTS.md'], userAdded: true, removable: { ok: true },
      mcpSnippet: { format: 'toml', text: '[mcp_servers.my-curator]\ncommand = "node"' },
      mcpTarget: { display: '~/.codex/config.toml', file: '/x/.codex/config.toml', format: 'toml', exists: false },
      skillsTarget: { path: '~/.codex/skills', verified: true } },
    { id: 'opencode', label: 'OpenCode', status: 'no-save',
      saved: { state: 'ok', at: iso(26 * 3600e3), scope: 'opencode', machine: 'studio-mac', thisMachine: false, wrongScope: false },
      parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'none', word: 'not installed' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'none', word: '—' } },
      reads: ['AGENTS.md', 'CLAUDE.md'] },
  ],
  physical: [
    { thisComputer: true, installs: [{ primary: 'mac-a', names: ['mac-a'], thisComputer: true, installKind: 'app', tools: ['Antigravity', 'Claude Code'], newestSaveAt: iso(4 * 60e3), curatorVersion: '4.2.2', waiting: 0,
      saves: [{ at: iso(4 * 60e3), tool: 'claude-code' }, { at: iso(2 * 3600e3), tool: 'antigravity' }] }] },
    { thisComputer: false, installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: false, installKind: 'app', tools: ['OpenCode'], newestSaveAt: iso(26 * 3600e3), curatorVersion: '4.2.1', waiting: 1,
      saves: [{ at: iso(26 * 3600e3), tool: 'opencode' }, { at: iso(30 * 3600e3), tool: 'claude-code' }] }] },
  ],
  computers: [],
  sync: { configured: true, lastSync: iso(3600e3), pending: 2, incoming: ['x'], incomingCheckedAt: iso(60e3) },
  toFix: [
    { tool: 'antigravity', kind: 'skills', reason: 'outdated', skills: ['my-curator'],
      text: 'Antigravity’s my-curator skill is older than the copy this app carries (in ~/.gemini/config/plugins/the-curator/skills).',
      detail: 'Download the current .zip, replace the folder with it, then start a new Antigravity session.',
      fixes: [{ kind: 'download-skill', skill: 'my-curator', href: '/api/setup/skills/my-curator.zip', label: 'Download my-curator.zip' }] },
    { kind: 'sync-incoming', machine: 'studio-mac', waiting: 1,
      text: 'studio-mac saved a newer handoff; it’s waiting in your Personal Sync on GitHub.', detail: 'Sync now before you start the agent.',
      fixes: [{ kind: 'sync', label: 'Sync now' }] },
  ],
  addable: [{ id: 'cursor', label: 'Cursor', group: 'known', reads: ['AGENTS.md'], configPaths: ['~/.cursor/mcp.json'] }],
});

const read = () => ({
  scopes: [
    { scope: 'checkout', machine: 'mac-a', headline: 'Checkout flow: tests green, payment retry still open', harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus-5-5', bytes: 1843, writtenAt: iso(27 * 60e3) },
    { scope: 'setup', machine: 'studio-mac', headline: 'Project set up; test runner chosen', harness: 'cursor', harnessLabel: 'Cursor', model: 'gpt-5.1', bytes: 912, writtenAt: iso(3 * 86400e3) },
    { scope: 'address', machine: 'mac-a', headline: 'Address step done; cart totals fixed', harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus-5-5', bytes: 2100, writtenAt: iso(86400e3) },
  ],
  brief: { present: true, text: '# Brief\n\nKeep it small.' },
});

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the harness rows — the closed status vocabulary');
{
  const rows = M.harnessRows(demo());
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  ok(rows.length === 4, 'one row per harness on the list', rows.length);
  ok(by['claude-code'].kind === 'ready', 'Claude Code (nothing left) → Ready', by['claude-code'].kind);
  ok(by.antigravity.kind === 'needs-you', 'Antigravity (a to-fix line names it) → Needs you', by.antigravity.kind);
  ok(by.codex.kind === 'off', 'Codex (not connected here, steps left) → Not connected', by.codex.kind);
  ok(by.opencode.kind === 'off', 'OpenCode (saved from another computer only) → Not connected', by.opencode.kind);
  ok(rows.every((r) => ['ready', 'needs-you', 'working', 'off', 'unknown', 'error'].includes(r.kind)), 'every kind is one of shared/status.js\'s');
  ok(rows.every((r) => !/<|&[a-z]+;/.test(r.meta)), 'every meta line is plain text (no markup, no entities)', rows.map((r) => r.meta).join(' | '));
  ok(by['claude-code'].action === null, 'a Ready row carries no action', JSON.stringify(by['claude-code'].action));
  ok(['codex', 'opencode'].every((id) => by[id].action && by[id].action.attrs['data-setup-act']),
    'every row with steps left carries ONE action the view\'s setup listener knows (data-setup-act)', JSON.stringify(rows.map((r) => r.action)));
  // Review item 1 (v4.3.0 fix round): a row whose fix is in a notice carries
  // a SHORT reason and no button — the fix appears once, in the notice.
  ok(by.antigravity.action === null, 'a row whose fix is said in a notice carries no fix button of its own (the fix appears once)', JSON.stringify(by.antigravity.action));
  ok(by.antigravity.meta.startsWith('Its skills are out of date') && !by.antigravity.meta.includes('older than the copy this app carries'),
    '...and its meta is a SHORT reason, not the notice\'s sentence', by.antigravity.meta);
  {
    // A fix whose first action is a BUTTON (copy the instructions): the notice
    // has it, the row does not (the fixture's skills fix is a download link,
    // which a row never carried).
    const d2 = demo();
    d2.toFix = [{ tool: 'claude-code', kind: 'block-outdated', text: 'Claude Code’s instructions are older than this app’s.', fixes: [{ kind: 'copy-block', label: 'Copy instructions' }] }];
    const r2 = M.harnessRows(d2).find((r) => r.id === 'claude-code');
    // Owner decision (2026-11-30, Agents setup): A FIX APPEARS ONCE. Where the
    // agent's checklist card is drawn (Simple), the fix is on its line and the
    // notice points there with no button; in Pro (no cards) the notice has it.
    const n2 = M.toFixNotices(d2, false)[0];
    const p2 = M.toFixNotices(d2, true)[0];
    const line2 = M.agentChecklist(d2.tools.find((t) => t.id === 'claude-code'), d2, { simple: true }).items.find((i) => i.key === 'instructions');
    ok(r2.action === null && n2.actions.length === 0 && line2.actions.some((a) => a.attrs['data-setup-act'] === 'copy-block')
      && /Its fix is on Claude Code’s checklist, on the “Knows this project” line\./.test(n2.line),
      'Simple: a button fix is on the checklist LINE only — the notice points to the line and the row carries none (it appears once)', JSON.stringify([r2.action, n2.actions, n2.line]));
    ok(p2.actions[0] && p2.actions[0].attrs['data-setup-act'] === 'copy-block' && !p2.pointsTo, 'Pro (no checklist cards): the notice carries the fix, once', JSON.stringify(p2.actions));
    ok(r2.meta.startsWith('Its instructions are out of date, so it may skip saving'), '...and the row says the short reason', r2.meta);
  }
  const nAg = M.toFixNotices(demo(), false).find((n) => n.tool === 'antigravity');
  ok(nAg && nAg.actions.length === 0 && nAg.pointsTo && nAg.pointsTo.line === 'skills', 'Simple: the skills notice points to the skills line, with no button of its own', JSON.stringify(nAg));
  const pAg = M.toFixNotices(demo(), true).find((n) => n.tool === 'antigravity');
  ok(pAg && pAg.actions.length >= 1, '...while in Pro the notice still carries the fix', JSON.stringify(pAg && pAg.actions));
  ok(M.shortReason({ kind: 'block-outdated' }) === 'Its instructions are out of date, so it may skip saving' && M.shortReason({ kind: 'nope' }) === '',
    'the short reasons are by kind; an unknown kind falls back to the notice\'s first sentence');
  // Review item 2: the repository prompt is a kit notice, worded as optional.
  const rn = M.repoNotice({ project: 'p', repo: null }, [], 'AGENTS.md and CLAUDE.md', 'Mac');
  ok(rn && rn.tone === 'info' && rn.title === 'If this project has a folder on this Mac, set it.' && rn.title.split(/\s+/).length <= 12
    && /A project without code can skip this\./.test(rn.line) && rn.actions[0].label === 'Set the folder' && rn.actions[0].attrs['data-setup-act'] === 'choose-repo',
    'the repository prompt is an info notice, optional for a project without code, with Set the folder', JSON.stringify(rn));
  const rn1 = M.repoNotice({ project: 'p', repo: null }, [{ display: '~/code/p', path: '/u/code/p' }], 'AGENTS.md', 'Mac');
  ok(rn1.actions[0].attrs['data-setup-act'] === 'use-repo' && rn1.actions[0].attrs['data-path'] === '/u/code/p' && rn1.line.includes('~/code/p'), 'one folder found: Use this folder, by its path');
  ok(M.repoNotice({ repo: { path: '/x' } }, [], '', 'Mac') === null, 'a folder already set: no prompt');
  ok(rows.every((r) => r.targetId === 'mem-setup-tool-' + r.id), 'each row\'s open target carries the id its reader returns focus to');
  // The count a row says is the guide's (guideTally), never a second count.
  const codexModel = S.harnessRowModel(demo().tools[2], demo());
  // RETIRED BY NAME (v4.6.0, owner P-2): "a row with steps left leads with
  // harnessRowModel's own count". A count ("4 steps left") is not a reason:
  // the owner saw Antigravity marked Needs you and could not tell why. A row
  // with steps left now leads with WHY, from the step that is next (the
  // count stays the reader's, which opens on it).
  void codexModel;
  ok(by.codex.meta.startsWith('Not connected to The Curator on this computer yet'), 'a row with steps left leads with WHY, from its next step (Codex: not connected here yet)', by.codex.meta);
}

section('§2 the header\'s one status sentence');
{
  const data = demo();
  const rows = M.harnessRows(data);
  const s = M.statusSentence({ read: read(), harnessRows: rows, thisNames: M.thisComputerNames(data), machineWord: 'Mac', machineName: (x) => x });
  ok(/^Claude Code saved a note 27 min ago on this Mac\./.test(s), 'names the newest save: harness, age, "this Mac"', s);
  ok(/Antigravity needs one step from you\./.test(s), 'names the ONE harness that needs the owner', s);
  const two = rows.map((r) => (r.id === 'claude-code' ? { ...r, kind: 'needs-you' } : r));
  ok(/2 agents need a step from you\./.test(M.statusSentence({ read: read(), harnessRows: two, thisNames: new Set(['mac-a']), machineWord: 'Mac' })), 'two that need the owner are counted');
  const none = M.statusSentence({ read: { scopes: [] }, harnessRows: [] });
  ok(none === 'No agent has saved here yet. Connect one to start.', 'no save, nothing connected → the blank-slate sentence', none);
  const conn = M.statusSentence({ read: { scopes: [] }, harnessRows: rows });
  ok(conn === 'No agent has saved here yet. Ask one to save where you are.', 'no save but an agent connected → ask it to save', conn);
  const else_ = M.statusSentence({ read: { scopes: [read().scopes[1]] }, harnessRows: rows, thisNames: new Set(['mac-a']), machineWord: 'Mac', machineName: () => 'Studio' });
  ok(/saved a note 3 days ago on Studio\./.test(else_), 'a save from another computer names that computer', else_);
  ok(M.statusSentence({ read: null }) === '', 'no read, no sentence (nothing is invented)');
  ok(s.split(/(?<=\.)\s/).length <= 3, 'one short status, never a paragraph', s);
}

section('§3 the Now tab\'s warnings — every one a kit notice');
{
  const all = M.nowNotices({
    readonly: true, staleWrite: true, lastSaveKind: 'trimmed', lastSaveNote: 'body: 52,000 bytes over',
    sharedHandoffs: [{ scope: 'main', who: 'Cursor and Claude Code' }],
    elsewhere: { machine: 'studio-mac', scope: 'setup', age: '2 hr ago' },
    unlisted: { reason: '2 directory entries are not addressable by name.' }, truncated: true, sanitised: true,
  });
  const titles = all.map((n) => n.title);
  for (const [want, tone] of [
    ['This is a read-only Shared Brain mirror.', 'info'],
    ['An agent saved here since you opened this page.', 'attention'],
    ['Part of the last handoff did not survive the save.', 'error'],
    ['Two agents are writing the same handoff.', 'error'],
    ['studio-mac saved after this computer.', 'attention'],
    ['Some state here is on disk but is not being read.', 'attention'],
    ['This handoff is longer than the state budget.', 'attention'],
    ['Protocol-shaped text in this handoff was neutralised on read.', 'info'],
  ]) {
    const n = all.find((x) => x.title === want);
    ok(n && n.tone === tone, '"' + want + '" is a ' + tone + ' notice', JSON.stringify(n));
  }
  ok(all.find((x) => x.title.startsWith('Part of')).line.includes('body: 52,000 bytes over'), 'the store\'s own note is kept in the line');
  ok(all.every((n) => n.title.split(/\s+/).length <= 12), 'every title is at most 12 words', titles.join(' | '));
  ok(all.find((x) => x.title === 'An agent saved here since you opened this page.').actions[0].attrs['data-prj-act'] === 'reload', 'the stale notice offers Reload');
  ok(all.find((x) => x.title.endsWith('saved after this computer.')).actions[0].attrs['data-setup-act'] === 'sync', 'the newer-elsewhere notice offers Sync now');
  ok(M.nowNotices({}).length === 0, 'nothing to say → no notice');
  // Rendered, every one is a kit notice (role status/alert).
  const html = P.nowPanel({ notices: all, hasSave: true, handoff: { title: 'T', bodyHtml: '<p>b</p>', footer: 'Claude Code · this Mac · 27 min ago' }, earlier: [] });
  ok((html.match(/class="kit-notice /g) || []).length === all.length, 'each warning renders as ONE kit notice', (html.match(/class="kit-notice /g) || []).length);
  ok(/role="alert"/.test(html) && /role="status"/.test(html), 'errors are role=alert, the rest role=status');
}

// ── the page in both modes, from ONE set of models ────────────────────────
const nowModel = (pro) => ({
  pro, notices: M.nowNotices({ staleWrite: true, lastSaveKind: 'replaced' }), hasSave: true,
  handoff: { title: 'Checkout flow: tests green', bodyHtml: '<p>Cart and address steps are done.</p>', footer: 'Claude Code · this Mac · 27 min ago', deleteScope: 'checkout' },
  earlier: M.earlierNotes(read().scopes, read().scopes[0], {}),
  proFacts: [{ label: 'Work-stream', value: 'checkout' }],
  journal: { rows: [{ id: 'j0', cells: { when: '27 min ago', harness: 'Claude Code', model: 'opus', headline: 'x' } }] },
});
const agentsModel = (pro) => {
  const data = demo();
  return {
    pro, state: 'ok', rows: M.harnessRows(data), notices: M.toFixNotices(data), unsynced: 2,
    checkedWords: 'checked just now',
    matrix: pro ? { rows: M.agentMatrix(data, { machineWord: 'Mac' }), view: 'all' } : null,
    // Agents setup: the same data as cards (Simple) and the instructions card (both).
    cards: pro ? [] : data.tools.map((t) => M.agentChecklist(t, data, { machineWord: 'Mac' })),
    instructions: M.instructionsCard(data, { machineWord: 'Mac' }),
    travel: M.NOT_TRAVEL_NOTICE,
  };
};
// The outcome of a failed reading-budget save: the view (memory.js
// prjBudgetNotices) puts the SAME notice on Starting kit (both modes) and on
// Pro's Budget tab — the fixture does the same, so §5 sees a real pair.
const BUDGET_FAIL = { tone: 'error', title: 'The reading budget was not changed.', line: 'The store refused the write.' };
const kitModel = (pro) => ({
  pro, notices: [{ tone: 'attention', title: 'The always-read documents are over their budget.', line: 'They are 70 KB of a 64 KB budget.' }, BUDGET_FAIL],
  brief: { meta: M.briefMeta({ present: true, words: 3038 }) },
  documents: { meta: M.documentsMeta({ count: 9, readFirstCount: 2, hiddenCount: 0 }) },
  knowledge: { meta: 'Work · 1,070 pages an agent can search' },
  figure: M.kitBudgetFigure(25900, 1000000), settingsWords: 'Reading budget: Standard ≈16.4k',
  docTable: pro ? P.documentsTable([{ slug: 'arch', title: 'Architecture', source: 'this computer', startWord: 'Always read', tokens: '≈8.4k', tokenCount: 8400, updated: '2 days ago' }]) : '',
});
const pages = (pro) => {
  const tabs = {
    now: P.nowPanel(nowModel(pro)),
    agents: P.agentsPanel(agentsModel(pro)),
    kit: P.kitPanel(kitModel(pro)),
  };
  if (pro) {
    tabs.history = P.historyPanel({ rows: M.historyRows(read().scopes), harnesses: ['Claude Code', 'Cursor'], canDelete: true,
      summary: M.connectionsSummary({ totals: { sessions: 11, read: 7, saved: 11, readNoSave: 0 } }) });
    tabs.budget = P.budgetPanel({ notices: [BUDGET_FAIL], layers: [{ layer: 'Brief', tokens: '≈4.9k', tokenCount: 4900, size: '19 KB', bytes: 19500, share: '0.5%' }] });
    tabs.computers = P.computersPanel({ rows: M.computerRows(demo()), routes: M.TRAVEL_ROUTES, repo: null, pending: 2, syncConfigured: true });
  }
  return tabs;
};
const whole = (pro, tab) => P.renderProjectsPage({ pro, tab, kicker: 'Work / my-app', title: 'my-app', sentence: 'Claude Code saved a note 27 min ago on this Mac.',
  counts: { agents: 4, history: 3, computers: 2 }, panelHtml: pages(pro)[tab] || '', tilesHtml: pro ? '<div data-tiles></div>' : '' });

section('§4 the layouts — Simple and Pro from one model');
{
  const simple = whole(false, 'now');
  const pro = whole(true, 'now');
  const tabIds = (h) => [...h.matchAll(/data-kit-tab="([a-z]+)"/g)].map((x) => x[1]);
  ok(JSON.stringify(tabIds(simple)) === JSON.stringify(['now', 'agents', 'kit']), 'Simple draws Now · Agents · Starting kit', tabIds(simple));
  ok(JSON.stringify(tabIds(pro)) === JSON.stringify(['now', 'agents', 'kit', 'history', 'budget', 'computers']), 'Pro adds History · Budget · Computers', tabIds(pro));
  // Re-audit 2 item 4: a LITERAL, not the constant — a test that compares the page
  // with the constant it was drawn from cannot fail on the words.
  ok(words(simple).includes('More in Pro: the latest note of each work-stream, the token budget, your computers.') && !words(pro).includes('More in Pro'), 'the ONE quiet "More in Pro" line, in Simple only, in the words the guide quotes');
  ok((simple.match(/More in Pro/g) || []).length === 1, 'exactly one "More in Pro" line on the Simple page');
  ok(/data-tiles/.test(pro) && !/data-tiles/.test(simple), 'the tile strip is Pro\'s; Simple has the one status sentence');
  ok(/<h1 class="kit-op-title">my-app<\/h1>/.test(simple), 'the title is the project\'s own name (no "Project context")');
  ok(/id="prj-connect"[^>]*>\+ Connect an agent</.test(simple) && /id="prj-connect"/.test(pro), 'the primary action is Connect an agent, in both modes');
  for (const [mode, tabs] of [['Simple', pages(false)], ['Pro', pages(true)]]) {
    const all = Object.values(tabs).join('');
    ok(!/data-detail="pro"|data-pro-mark|data-pro-drawn|>PRO</.test(all), mode + ': no per-block PRO marking anywhere (D5)');
    ok(!/<details/.test(all), mode + ': no fold on the page\'s own tabs (data is open; explanation is the ⓘ)');
    ok(!/\b(?:step|Step) [1-5]\b|settings-block-num/.test(all.replace(/class="prj-step[^"]*"/g, '')), mode + ': no numbered steps 1–5');
    ok(!/\bscopes?\b/i.test(words(all)), mode + ': the word "scope" is gone', (words(all).match(/.{30}\bscopes?\b.{30}/i) || [''])[0]);
  }
  ok(/kit-table/.test(pages(true).agents) && !/kit-table/.test(pages(false).agents), 'Agents: rows in Simple, the check table in Pro');
  ok(words(pages(true).budget).includes('The reading budget was not changed.') && words(pages(false).kit).includes('The reading budget was not changed.'),
    'CONTROL: the fixture really carries a never-hide outcome on Pro\'s Budget tab AND on Simple\'s Starting kit');
  ok(!/self-test/i.test(Object.values(pages(false)).join('')), 'Simple says nothing of "self-test calls excluded"');
  ok(!/class="[^"]*\bmono\b/.test(Object.values(pages(false)).join('')), 'Simple draws no monospace meter table');
}

section('§5 NEVER-HIDE over the whole page, tab by tab (D1)');
{
  const faults = pageParityFaults({ simpleTabs: pages(false), proTabs: pages(true), proOnly: [...P.PRO_ONLY_TABS] });
  ok(faults.length === 0, 'every warning, refusal and outcome Pro shows is on a Simple tab; no Pro-only tab holds one', faults.join('\n'));
  // The guard sees a Pro-only warning (dumb cross-check of the helper itself).
  const planted = { ...pages(true), history: pages(true).history + '<div class="kit-notice kit-notice-error" role="alert"><p class="kit-notice-title">Only in History</p></div>' };
  const caught = pageParityFaults({ simpleTabs: pages(false), proTabs: planted, proOnly: [...P.PRO_ONLY_TABS] });
  ok(caught.some((f) => /Pro-only tab "history" holds a never-hide item/.test(f)), 'a notice planted in a Pro-only tab is caught', caught.join('\n'));
  const drawn = pageParityFaults({ simpleTabs: { ...pages(false), budget: '' }, proTabs: {}, proOnly: ['budget'] });
  ok(drawn.length === 1, 'a Pro-only tab drawn in Simple is caught', drawn);
  ok(JSON.stringify(P.PRO_ONLY_TABS) === JSON.stringify(['history', 'budget', 'computers']), 'the Pro-only tabs are History, Budget, Computers');
}

section('§5b audit M1 — over the window and the route\'s notes, in Simple too');
{
  const B = await import('../src/public/next/shared/bucket.js');
  // The audit's repro: window 32k, the agent app's share 20k, the kit ≈19.4k.
  const meter = { windowTokens: 32000, harnessTokens: 20000, budgetTokens: 16000,
    layers: [{ key: 'brief', label: 'Brief', tokens: 9400 }, { key: 'read', label: 'Read first', tokens: 10000 }] };
  const g = B.bucketModel(meter);
  ok(g.over === 7400, 'CONTROL: the meter says the start is over the window by 7.4k', g.over);
  const proBudget = P.budgetPanel({ notices: [], meterHtml: B.renderWindowBar(meter, { unsetHint: '' }), layers: [] });
  ok(/Over the window by ≈7\.4k tokens/.test(words(proBudget)), 'CONTROL: Pro\'s Budget tab draws the meter\'s over-the-window note');
  const NOTES = ['1 later page could not be read for the split; the total is still the measured one.',
    'the foundations manifest could not be read: Unexpected token'];
  // The Pro reader ("What an agent receives, in full") carries the notes as the monitor's note.
  const proReader = '<p class="cur-mon-note">' + NOTES.join(' ') + '</p>';
  const simpleKit = (figure, notes) => P.kitPanel({ ...kitModel(false), notices: kitModel(false).notices.concat(M.routeNoteNotices(notes)), figure });
  const good = M.kitBudgetFigure(g.curator, g.windowTokens, { harness: g.harness });
  const faultsOf = (kit, extraPro) => pageParityFaults({
    simpleTabs: { ...pages(false), kit },
    proTabs: { ...pages(true), budget: proBudget, ...(extraPro || {}) },
    proOnly: [...P.PRO_ONLY_TABS] });
  ok(faultsOf(simpleKit(good, NOTES)).length === 0, 'Simple\'s Starting kit says "Over the window by ≈7.4k tokens…" from the same arithmetic', faultsOf(simpleKit(good, NOTES)).join('\n'));
  ok(!/most of the room/.test(words(simpleKit(good, NOTES))), '...and never "most of the room" over a start that does not fit');
  // A figure that ignores the agent app's share (the candidate's bug) is CAUGHT.
  const bad = M.kitBudgetFigure(g.curator, g.windowTokens);
  ok(faultsOf(simpleKit(bad, NOTES)).some((f) => /Over the window/.test(f)), 'a Simple figure without the harness share is caught by the parity guard', faultsOf(simpleKit(bad, NOTES)).join('\n'));
  // The route's notes: on Starting kit in both modes; dropping them is caught.
  const withNotes = { ...pages(true), budget: proBudget };
  const fN = pageParityFaults({ simpleTabs: { ...pages(false), kit: simpleKit(good, NOTES) }, proTabs: { ...withNotes, receives: proReader }, proOnly: [...P.PRO_ONLY_TABS, 'receives'] });
  ok(fN.length === 0, 'the session-start route\'s notes are said on Simple\'s Starting kit (the Pro reader\'s monitor note)', fN.join('\n'));
  const fD = pageParityFaults({ simpleTabs: { ...pages(false), kit: simpleKit(good, []) }, proTabs: { ...withNotes, receives: proReader }, proOnly: [...P.PRO_ONLY_TABS, 'receives'] });
  ok(fD.length > 0, 'a Starting kit that drops the route\'s notes is caught', fD.length);
  const k = simpleKit(good, NOTES);
  ok(words(k).includes(NOTES.join(' ')), 'the notes are said verbatim, in order, in one attention notice');
  ok(M.kitBudgetFigure(19400, 200000, { harness: 20000 }).qualifier.includes('your estimate'), 'with the share set and room left, the qualifier says what is in use and that the share is an estimate');
}

section('§6 THE KIT GUARD — the page\'s own classes are layout only');
{
  const dir = join(ROOT, 'src/public/next/views/projects');
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  ok(files.includes('page.js') && files.includes('model.js') && files.includes('projects.css'), 'the three modules exist', files);
  const FORBIDDEN = /^prj-[a-z0-9-]*(row|chip|pill|badge|tag|note|notice|warn|alert|table|cell|th|td|fold|summary|details|status|dot)(-|$)/;
  const own = new Set();
  for (const f of files) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/\bprj-[a-z0-9-]+/g)) own.add(m[0]);
  }
  const bad = [...own].filter((c) => FORBIDDEN.test(c));
  ok(bad.length === 0, 'no prj- class names a row, chip, notice, table, fold or status (' + own.size + ' classes checked)', bad.join(', '));
  // page.js may draw only: the kit's classes (from the kit's own calls), the
  // buttons, its own prj- layout set, visually-hidden.
  const page = readFileSync(join(dir, 'page.js'), 'utf8');
  const literalClasses = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split("'")[0].split(/\s+/))
    .filter((c) => /^[a-z][a-z0-9-]*$/.test(c));
  const allowed = (c) => /^prj-/.test(c) || /^btn(-|$)/.test(c) || c === 'visually-hidden' || c === 'is-done' || c === 'is-current';
  const stray = [...new Set(literalClasses.filter((c) => !allowed(c)))];
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts come from the kit\'s calls)', stray.join(', '));
  ok(!/\bmem-[a-z]/.test(page.replace(/'mem-ws-active'|mem-setup-tool-/g, '')), 'page.js draws no mem-* class (the old page\'s)');
  const css = readFileSync(join(dir, 'projects.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|mem)-/m.test(css), 'projects.css restyles no kit- or mem- class');
  // The rendered page, both modes: every class is kit / prj / button / listbox / known shared.
  const rendered = Object.values(pages(true)).join('') + Object.values(pages(false)).join('') + whole(true, 'now') + whole(false, 'now');
  // xp-: the explainer's own panel (shared/explainer.js), opened by "How this works".
  const KNOWN = /^(kit-|prj-|btn|visually-hidden$|is-|tx-|xp$|xp-|cur-sb-dot$|cur-ov|lb|kit$)/;
  const classes = [...new Set([...rendered.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = classes.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page uses only kit, prj- layout, button and listbox classes (' + classes.length + ' checked)', odd.join(', '));
  ok(P.EMBEDDED_FLOWS.length > 0 && P.EMBEDDED_FLOWS.every((k) => /Html$/.test(k)), 'the embedded flows (today\'s editors, reused) are a named, closed list');
}

section('§7 the connect checklist — the only numbers on the page');
{
  const none = M.connectChecklist({ harnessRows: [], setup: { tools: [] } });
  ok(none.length === 4 && none[0].done && !none[1].done && !none[2].done && !none[3].done, 'a new project: created ✓, the other three to do');
  ok(none[1].action && none[1].action.attrs['data-prj-act'] === 'connect', 'step 2 offers Connect (the one flow)');
  ok(none[2].action && none[2].action.attrs['data-setup-act'] === 'copy-block', 'step 3 offers the one paste (Copy agent instructions)');
  ok(/save where we are/.test(none[3].title), 'step 4 says what to say to the agent', none[3].title);
  const data = demo();
  const after = M.connectChecklist({ harnessRows: M.harnessRows(data), setup: data });
  ok(after[1].done && after[2].done && !after[1].action, 'with an agent connected and told, steps 2 and 3 are done');
  const html = P.nowPanel({ hasSave: false, notices: [], checklist: none });
  ok((html.match(/class="prj-step-num"/g) || []).length === 4 && /<ol class="prj-steps"/.test(html), 'rendered as one numbered list');
  ok(!/Where the work stands/.test(html), 'until the first save, the checklist stands where the note will be');
}

section('§8 the Starting kit\'s words, History, the Agents matrix, Computers');
{
  ok(M.documentsMeta({ count: 9, readFirstCount: 2, hiddenCount: 0 }) === '9 documents · 2 always read, 7 when needed', 'Documents: "9 documents · 2 always read, 7 when needed"');
  ok(M.documentsMeta({ count: 3, readFirstCount: 1, hiddenCount: 1 }) === '3 documents · 1 always read, 1 when needed, 1 hidden', 'the read-first vocabulary on screen: Always read / When needed / Hidden');
  ok(JSON.stringify(M.START_WORDS) === JSON.stringify({ 'read-first': 'Always read', 'on-request': 'When needed', 'not-at-start': 'Hidden' }), 'the on-disk values map to the three words');
  ok(M.briefMeta({ present: true, words: 3038 }) === 'Your standing instructions for every agent · 3,038 words', 'Brief: its words, counted with the figure formatter');
  const f = M.kitBudgetFigure(25900, 1000000);
  ok(f.words === 'The starting kit uses 3% of your agent’s memory' && f.qualifier === 'plenty of room left', 'the one bar: "uses 3%… plenty of room left"', JSON.stringify(f));
  ok(M.kitBudgetFigure(500, 1000000).words.includes('less than 1%'), 'a sliver is "less than 1%", never "0%"');
  ok(M.kitBudgetFigure(null, 1000) === null, 'no measurement, no bar (nothing invented)');
  const h = M.historyRows(read().scopes);
  ok(h.length === 3 && h.every((r) => /^note:/.test(r.id)), 'History: one row per saved note, each opening its handoff');
  ok(M.filterHistory(h, 'payment', '').length === 1 && M.filterHistory(h, '', 'Cursor').length === 1, 'search and the harness filter narrow it');
  const mx = M.agentMatrix(demo(), { machineWord: 'Mac', savesByTool: { tools: [{ id: 'claude-code', events: 78 }] } });
  const cc = mx.filter((r) => r.tool === 'claude-code');
  ok(cc.length === 2 && cc[0].computer === 'this Mac' && cc[1].computer === 'studio-mac', 'the matrix: Claude Code on this Mac AND on studio-mac (it saved there)', cc.map((r) => r.computer));
  // Agents setup (decision 7): another computer's files cannot be read — a
  // cell there says what a SAVE proves ("worked … (its last save)") and
  // "unknown" for the rest, never "done". studio-mac's claude-code save was
  // not under its own name, so its instructions stay unknown.
  ok(/^worked .+ \(its last save\)$/.test(cc[1].connected) && cc[1].skills === 'unknown' && cc[1].instructions === 'unknown' && cc[1].hooks === 'unknown' && cc[1].kind === 'unknown'
    && cc[1].reason === 'Can’t read another computer’s files', 'another computer\'s checks: what a save proves, else "unknown" — never guessed', JSON.stringify(cc[1]));
  ok(cc[0].saves7 === 78 && cc[0].connected === 'configured', 'this computer\'s row carries the checks and the 7-day saves');
  // RETIRED BY NAME (Agents setup, owner decision 4): "Per harness: one row
  // per harness" (agentMatrixPerHarness is gone). It put another computer's
  // newest save beside this computer's checks with no computer column — the
  // owner read Antigravity's travel-air save as this Mac's. Its replacement:
  // All computers / This Mac, a computer on every row.
  ok(M.agentMatrixPerHarness === undefined && JSON.stringify(M.AGENT_VIEWS) === '["all","here"]'
    && M.agentMatrixView(mx, 'here').every((r) => r.here) && M.agentMatrixView(mx, 'all').length === mx.length && mx.every((r) => r.computer),
    'All computers / This Mac replace "Per harness"; every row names its computer');
  ok(M.computerRows(demo()).length === 2 && /this computer/.test(M.computerRows(demo())[0].name), 'Computers: one row per physical computer, this one marked');
  ok(/get_project_context/.test(M.continuePrompt('work', 'my-app')) && /"my-app"/.test(M.continuePrompt('work', 'my-app')), 'the "continue" prompt names the project and the tool to load it');
  ok(M.buttonSpecs('<button type="button" class="btn" data-setup-act="sync" data-x="a&amp;b">Sync now</button><a href="/z">no</a>')[0].attrs['data-x'] === 'a&b', 'button specs keep a fix\'s own data attributes, decoded once');
}

section('§9 every to-fix line is a notice in BOTH modes, with its own fix');
{
  const data = demo();
  const n = M.toFixNotices(data);
  ok(n.length === data.toFix.length, 'one notice per to-fix line', n.length);
  ok(n[0].title.startsWith('Antigravity’s my-curator skill is older') && n[0].tool === 'antigravity', 'a harness\'s line is titled in its own words');
  ok(M.toFixNotices(data, true)[0].actions.some((a) => a.attrs['data-setup-act'] === 'tool-open' && a.attrs['data-tool'] === 'antigravity'), 'Pro: a harness\'s line opens that harness\'s steps');
  ok(n[0].actions.length === 0 && /checklist, on the “[^”]+” line\.$/.test(n[0].line), 'Simple: it points to the agent\'s checklist line instead (its card has Details ›) — no second press', JSON.stringify(n[0]));
  ok(n[1].actions[0].label === 'Sync now' && n[1].actions[0].attrs['data-setup-act'] === 'sync', 'the newer-on-GitHub line offers Sync now');
  ok(n.every((x) => x.actions.length <= 2), 'at most two actions each (the notice cap)');
  for (const pro of [false, true]) {
    const html = P.agentsPanel(agentsModel(pro));
    ok(data.toFix.every((f) => M.noticeTitle(M.plainText(f.text)).every((part) => !part || words(html).includes(part))), (pro ? 'Pro' : 'Simple') + ': every to-fix line is on the Agents tab, in full (title and line)');
    ok(/2 files are only on this computer\./.test(words(html)), (pro ? 'Pro' : 'Simple') + ': "2 files are only on this computer" with Sync now');
  }
}

section('§10 behaviours carried over from the retired five-step pins');
{
  // The note is ON THE PAGE now (ANALYSIS §A1 #5 reverses v3.56.0's "off the page").
  const html = P.nowPanel({ hasSave: true, notices: [], earlier: [],
    handoff: { title: 'Checkout flow', bodyHtml: '<p>UNIQUE-BODY-MARKER</p>', footer: 'Claude Code · this Mac · 27 min ago' } });
  ok(html.includes('UNIQUE-BODY-MARKER') && /class="prj-handoff-title">Checkout flow</.test(html), 'the latest handoff\'s body and title are printed on the Now tab');
  ok(/Saved · Claude Code · this Mac · 27 min ago/.test(words(html)), 'its footer says who, where and when, "Saved" as words');
  ok(/data-prj-act="copy-continue"/.test(html) && /data-prj-act="open-note"/.test(html), 'Copy "continue" prompt and Open the full note are on the card');
  // A trimmed save is LOSS; a replacement is not — the label discriminates (old §7b).
  const tr = M.nowNotices({ lastSaveKind: 'trimmed' })[0];
  const rp = M.nowNotices({ lastSaveKind: 'replaced' })[0];
  const cl = M.nowNotices({ lastSaveKind: 'clipped' })[0];
  ok(tr.tone === 'error' && /did not survive/.test(tr.title), 'a trimmed save is said as loss, in the error tone');
  ok(rp.tone === 'info' && /Nothing the agent sent was lost/.test(rp.line) && !/did not survive/.test(rp.title), 'a replacement is said as a replacement, not as loss');
  ok(cl.tone === 'info' && /Nothing in the handoff was lost/.test(cl.line), 'a clipped label is said as clipped, nothing lost');
  // The stale-write offer (old §14): an agent SAVED; what is shown MAY not be latest; Reload offers.
  const st = M.nowNotices({ staleWrite: true })[0];
  ok(/saved/.test(st.title) && /may not be the latest/.test(st.line) && !/is stale/.test(st.line) && st.actions[0].label === 'Reload', 'the stale offer: an agent saved, "may not be the latest", Reload');
  // An unaddressable entry echoes the STORE's reason verbatim (old §14).
  ok(M.nowNotices({ unlisted: { reason: 'STORE-REASON-VERBATIM' } })[0].line === 'STORE-REASON-VERBATIM', 'the unlisted notice echoes the store\'s own reason');
  // History: absent is not zero; the harness by its label (old §17 P2, §31 F10).
  const h = M.historyRows([{ scope: 'x', machine: 'm', harness: 'claude-code', harnessLabel: 'Claude Code', writtenAt: iso(60e3) },
    { scope: 'y', machine: 'm', harness: 'claude-code', writtenAt: iso(120e3) }]);
  ok(h[0].bytes === null && /<td[^>]*>—<\/td>|>—</.test(P.historyPanel({ rows: h, harnesses: [] })), 'a note with no size says "—", never 0');
  ok(h[0].harness === 'Claude Code' && h[1].harness === 'claude-code', 'History names the harness by its label; an older server\'s raw name is kept, not guessed');
  // Agent connections: no usage log → "not logged", never "0".
  ok(/^not logged/.test(M.connectionsSummary({ logPresent: false, totals: { sessions: 0 } })), 'no usage log on this computer → "not logged", not "0 agent connections"');
  ok(/^11 agent connections/.test(M.connectionsSummary({ logPresent: true, totals: { sessions: 11, read: 7, saved: 11, readNoSave: 0 } })), 'CONTROL: a log → the counts');
  const cn = M.connectionNotice({ data: { logPresent: true, noSessionsButSaves: true } });
  ok(cn && cn.tone === 'attention' && cn.title.split(/\s+/).length <= 12 && /Restart the app/.test(cn.line), 'saves arrived but no connection was logged → a notice that names the fix');
  ok(M.connectionNotice({ logPresent: true, noSessionsButSaves: false }) === null && M.connectionNotice(null) === null, 'nothing to explain → no notice');
  for (const pro of [false, true]) {
    const html2 = P.agentsPanel({ ...agentsModel(pro), notices: [...M.toFixNotices(demo()), cn] });
    ok(words(html2).includes(cn.title), (pro ? 'Pro' : 'Simple') + ': the no-connection notice is on the Agents tab');
  }
  // Pro tiles: a figure not read yet is "…", one with no log "not logged" — never 0.
  const t0 = M.projectTiles({});
  ok(t0.find((c) => c.label === 'Agents').value === '…' && t0.find((c) => c.label === 'Saves').value === '…' && t0.find((c) => c.label === 'Last save').value === 'none yet',
    'Pro tiles before their reads: "…", never 0');
  // The loading panel invents no reading (old skeleton rule).
  ok(/aria-busy="true"/.test(P.loadingPanel()) && !/\d/.test(words(P.loadingPanel())), 'until the read lands the tab says it is reading, with no figure');
  // Edit on the Brief row opens TODAY's editor in the tab, in Simple (every task finishes in Simple).
  const k = P.kitPanel({ ...kitModel(false), open: 'brief', briefEditorHtml: '<textarea id="mem-brief-text"></textarea>' });
  ok(/data-prj-flow="briefEditorHtml"[^>]*><textarea id="mem-brief-text"/.test(k), 'Simple: Edit on Brief opens the brief editor on the Starting kit tab');
  ok(!/mem-brief-text/.test(P.kitPanel({ ...kitModel(false), briefEditorHtml: '<textarea id="mem-brief-text"></textarea>' })), '...and only when asked');
  ok(!/data-prj-act="brief-edit"/.test(P.kitPanel({ ...kitModel(false), readonly: true })), 'a read-only mirror is offered no Edit/Add actions');
}

section('§11 ESCAPING — hostile project, harness, headline and document names');
{
  const HOSTILES = ['<script>alert(1)</script>', 'x" onmouseover="alert(1)', "y' onfocus='alert(1)", '[[Wiki Link]] & <b>bold</b>'];
  for (const H of HOSTILES) {
    const data = demo();
    data.tools[0].label = H;           // a harness name
    const rd = read();
    rd.scopes[0].headline = H;         // a handoff headline
    rd.scopes[0].harnessLabel = H;
    rd.scopes[1].headline = H;
    const rows = M.harnessRows(data);
    const sentence = M.statusSentence({ read: rd, harnessRows: rows, thisNames: M.thisComputerNames(data), machineWord: 'Mac' });
    const html = [
      P.renderProjectsPage({ pro: true, tab: 'now', kicker: H + ' / ' + H, title: H, sentence, counts: {}, panelHtml: '' }),
      P.nowPanel({ hasSave: true, notices: [], handoff: { title: H, bodyHtml: '', footer: H, deleteScope: H },
        earlier: M.earlierNotes(rd.scopes, rd.scopes[0], {}) }),
      P.agentsPanel({ pro: false, state: 'ok', rows, notices: [] }),
      P.agentsPanel({ pro: true, state: 'ok', rows, notices: [], matrix: { rows: M.agentMatrix(data, { machineWord: 'Mac' }), view: 'all' } }),
      // Agents setup: the checklist cards and the instructions card carry the names too.
      P.agentsPanel({ pro: false, state: 'ok', rows, notices: [], instructions: M.instructionsCard(data, { machineWord: 'Mac' }),
        cards: data.tools.map((t) => M.agentChecklist(t, data, { machineWord: 'Mac' })) }),
      P.historyPanel({ rows: M.historyRows(rd.scopes), harnesses: [H], canDelete: true }),
      P.documentsTable([{ slug: H, title: H, source: 'this computer', startWord: 'Always read', tokens: '1', tokenCount: 1, updated: 'now' }]),
      P.connectFlowHtml({ step: 'pick', harnesses: [{ id: H, label: H, meta: H, kind: 'off' }] }),
      P.connectFlowHtml({ step: 'computer', chosen: { id: H, label: H } }),
    ].join('\n');
    const label = JSON.stringify(H).slice(0, 40);
    ok(!/<script/i.test(html), label + ': no <script> element reaches the page');
    const attrNames = [];
    (function walk(n) { if (n.attrs) attrNames.push(...Object.keys(n.attrs)); (n.children || []).forEach(walk); })(parseHtml(html));
    ok(!attrNames.some((a) => /^on/.test(a)) && !attrNames.some((a) => /alert|^\(1\)/.test(a)),
      label + ': a quote cannot break out of an attribute (no element gains an on* attribute)', attrNames.filter((a) => /^on|alert/.test(a)).join(','));
    ok(!/<b>bold<\/b>/.test(html), label + ': markup in a name is text, not markup');
    ok(!/<a\b[^>]*>[^<]*Wiki Link/.test(html), label + ': "[[…]]" in a name stays literal (no link is made)');
    const text = textOf(parseHtml(html));
    ok(text.includes(H), label + ': ...and the name reads back exactly as typed (escaped once, not mangled)');
  }
  ok(M.continuePrompt('d', 'a"b').includes('"a"b"'), 'the copied "continue" prompt is plain text (it goes to the clipboard, not the page)');
}

section('§12 audit B1 — the Now card reads the NEWEST pair, whatever is open');
{
  const K = 'd\nexhibit-site';
  const older = { scope: 'claude-code', machine: 'mac-a', writtenAt: iso(3600e3) };
  const openOlder = { scope: 'claude-code', machine: 'mac-a', current: { present: true, text: 'old' } };
  // At mount the open pair IS the newest: drawn, and kept apart from the open one.
  const r0 = M.nowCardRead({ newest: older, open: openOlder, kept: null, key: K });
  ok(r0.detail === openOlder && r0.fetch === null && r0.keep && r0.keep.d === openOlder, 'at mount: the open pair is the newest — drawn, kept, nothing fetched');
  // A NEW work-stream saves after mount: it becomes newest, nothing has read it.
  const fresh = { scope: 'session-new', machine: 'mac-a', writtenAt: iso(1e3), headline: 'NEW SAVE ONE' };
  const r1 = M.nowCardRead({ newest: fresh, open: openOlder, kept: r0.keep, key: K });
  ok(r1.detail === null && r1.fetch && r1.fetch.scope === 'session-new' && r1.fetch.machine === 'mac-a',
    'a scope added after mount: the card FETCHES the newest pair (never waits on "Reading the note…")', JSON.stringify(r1));
  // Another computer's pair becomes newest (after a sync) — same path.
  const other = { scope: 'claude-code', machine: 'studio-mac', writtenAt: iso(500) };
  const r2 = M.nowCardRead({ newest: other, open: openOlder, kept: r0.keep, key: K });
  ok(r2.fetch && r2.fetch.machine === 'studio-mac', "another computer's pair becoming newest is fetched by its own machine");
  // The fetched read is kept and drawn; a later save to that pair refreshes it while the old stays on screen.
  const got = { scope: 'session-new', machine: 'mac-a', current: { present: true, text: 'NEW' } };
  const kept = { key: K, d: got, sig: r1.fetch.sig };
  const r3 = M.nowCardRead({ newest: fresh, open: openOlder, kept, key: K });
  ok(r3.detail === got && r3.fetch === null, 'once fetched it is drawn and not fetched again');
  const fresh2 = { ...fresh, writtenAt: iso(10), headline: 'NEW SAVE TWO' };
  const r4 = M.nowCardRead({ newest: fresh2, open: openOlder, kept, key: K });
  ok(r4.detail === got && r4.fetch && r4.fetch.sig !== kept.sig, 'a later save to the newest pair: the old read stays drawn while the newer one is fetched');
  // A kept read of ANOTHER project is never drawn.
  const r5 = M.nowCardRead({ newest: fresh, open: null, kept: { ...kept, key: 'other\nproj' }, key: K });
  ok(r5.detail === null && r5.fetch, "another project's kept read is never drawn here");
  ok(M.nowCardRead({ newest: null, open: openOlder }).detail === null, 'no save at all: nothing drawn, nothing fetched');
  // The view wires it: the decision is the model's, the fetch runs after every paint, Reload drops the kept read.
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const fnBody = (name) => { const i = mv.indexOf('function ' + name + '('); return i < 0 ? '' : mv.slice(i, mv.indexOf('\n}\n', i)); };
  ok(/nowCardRead\(/.test(fnBody('prjNewestDetail')) && /state\.nowWant\s*=/.test(fnBody('prjNewestDetail')), 'memory.js: prjNewestDetail asks nowCardRead and records the wanted fetch');
  ok(/maybeLoadNewest\(token\)/.test(fnBody('wireProjects')), 'memory.js: every paint runs the wanted fetch (wireProjects → maybeLoadNewest)');
  ok(/state\.nowDetail\s*=\s*null/.test(fnBody('reloadActive')), 'memory.js: Reload refreshes the newest pair (drops the kept read)');
}

section('§13 audit M3 — every fix kind the server sends gives an action');
{
  const SC = await import('../src/brain/setup-check.js');
  const made = {
    reveal: SC.FIX.reveal('/Users/x/proj/AGENTS.md'),
    copyBlock: SC.FIX.copyBlock('AGENTS.md'),
    command: SC.FIX.command('git add .curator-project', 'Copy the git command', '/Users/x/proj', '/Users/x'),
    copyMarker: SC.FIX.copyMarker(),
    copySnippet: SC.FIX.copySnippet('codex'),
    downloadSkill: SC.FIX.downloadSkill('my-curator'),
    sync: SC.FIX.sync(),
    changeRepo: SC.FIX.changeRepo(),
    settings: SC.FIX.settings(),
    recheck: SC.FIX.recheck(),
  };
  ok(Object.keys(SC.FIX).every((k) => k in made), 'CONTROL: this list covers every FIX.* constructor the server has', Object.keys(SC.FIX).filter((k) => !(k in made)));
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const handled = (act) => new RegExp("act === '" + act + "'").test(mv);
  for (const [k, fx] of Object.entries(made)) {
    const spec = M.fixSpec(fx, { id: 'codex' }, { path: '/Users/x/proj' });
    ok(spec && spec.label && spec.attrs && spec.attrs['data-setup-act'], 'FIX.' + k + ' (' + fx.kind + ') → an action: ' + (spec && spec.label), JSON.stringify(spec));
    ok(spec && handled(spec.attrs['data-setup-act']), '...whose press the view handles (data-setup-act="' + (spec && spec.attrs['data-setup-act']) + '")');
    ok(M.FIX_KINDS.includes(fx.kind), '...and its kind is in FIX_KINDS');
  }
  ok(M.fixSpec({ kind: 'skills' }, { id: 'antigravity' }) && M.fixSpec({ kind: 'choose-folder' }), "v3.78.0's kinds (skills, choose-folder) still give an action");
  ok(M.fixSpec({ kind: 'reveal', reveal: 'AGENTS.md' }, null, { path: '/p' }).attrs['data-path'] === '/p/AGENTS.md', 'a reveal by file name resolves against the project folder');
  ok(M.fixSpec({ kind: 'reveal', reveal: 'AGENTS.md' }, null, null) === null && M.fixSpec({ kind: 'copy-command' }) === null && M.fixSpec({ kind: 'nope' }) === null,
    'an entry that cannot be acted on (no folder, no command, an unknown kind) gives none — never a dead button');
  // The missing project folder (the audit's case): its notice carries Change folder.
  const data = demo();
  data.toFix = [{ kind: 'repo', text: 'The project folder recorded for exhibit-site is not on this Mac.', fixes: [SC.FIX.changeRepo()] }];
  const n = M.toFixNotices(data)[0];
  ok(n.actions.some((a) => a.attrs['data-setup-act'] === 'change-repo'), 'a missing project folder\'s notice offers Change folder in Simple', JSON.stringify(n.actions));
  // The legacy singular `fix` (no fixes[]).
  const legacy = demo();
  legacy.toFix = [{ tool: 'claude-code', text: 'Claude Code saves under the wrong name.', fix: { kind: 'copy-block', label: 'Copy instructions' } }];
  const ln = M.toFixNotices(legacy)[0];
  ok(ln.actions[0] && ln.actions[0].attrs['data-setup-act'] === 'copy-block', "a v3.78.0 item's singular `fix` is offered", JSON.stringify(ln.actions));
  // plainText is never run on the server's plain text.
  const odd = demo();
  odd.toFix = [{ text: 'The harness <my agent> is not connected.' }];
  ok(M.toFixNotices(odd)[0].title.includes('<my agent>'), 'a harness label written with <…> survives in the notice (plain text is not stripped as markup)');
}

section('§14 audit M5 — every press on the connect flow\'s plan and result cards is handled');
{
  const MI = await import('../src/public/next/views/mcp-install.js');
  const plan = MI.renderPlanCard({ action: 'install', items: [
    { id: 'cursor', label: 'Cursor', refused: { message: 'The file is not valid JSON' } },
    { id: 'claude-desktop', label: 'Claude Desktop', file: '~/x.json', entryText: '{}', basis: 'present', backupWillBe: 'x.bak' }] }, [], null);
  const res = MI.renderResults({ action: 'install', items: [{ id: 'cursor', label: 'Cursor', outcome: 'refused', message: 'no' },
    { id: 'claude-desktop', label: 'Claude Desktop', outcome: 'written' }] }, [], 'darwin');
  const acts = [...new Set([...(plan + res).matchAll(/data-mcpi-act="([a-z-]+)"/g)].map((x) => x[1]))];
  ok(acts.includes('copy'), 'CONTROL: a refused plan item and a refused result each offer "Copy the setup text"', acts);
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const i = mv.indexOf('function paintConnect(');
  const body = mv.slice(i, mv.indexOf('\n}\n', i));
  for (const a of acts) ok(new RegExp("a === '" + a + "'").test(body), 'the connect flow handles data-mcpi-act="' + a + '"');
  ok(/function connectCopy\(/.test(mv) && /copyPlanFor\(id, c\.status/.test(mv), 'its copy is the same setup text Settings › MCP bridge copies (copyPlanFor)');
}

section('§15 owner decision 2026-11-27 — Starting kit\'s controls in Simple');
{
  const table = P.documentsTable([{ slug: 'arch', title: 'Architecture', source: 'this computer', startWord: 'Always read',
    startHtml: '<span data-fnd-first="arch"><button data-lb-trigger>Always read</button></span>', tokens: '≈8.4k', tokenCount: 8400, updated: '2 days ago',
    actionsHtml: '<button type="button" data-fnd-edit="arch">Edit</button><button type="button" data-fnd-delete="arch">Delete</button>' }]);
  const base = { ...kitModel(false), docTable: table, kitBudgetPickerHtml: '<button id="mem-budget-lb" data-lb-trigger>Default</button>' };
  const closed = P.kitPanel(base);
  const open = P.kitPanel({ ...base, open: 'documents' });
  ok(!/data-kit-table="prj-docs"/.test(closed), 'Simple: the document list stays shut until the Documents row is pressed');
  ok(/data-kit-table="prj-docs"/.test(open), 'Simple: the Documents row opens the list');
  ok(/data-fnd-first="arch"/.test(open) && /data-fnd-edit="arch"/.test(open) && /data-fnd-delete="arch"/.test(open),
    '...each document with its Always read / When needed / Hidden picker, Edit and Delete (today\'s binders and confirms)');
  ok(/data-kit-row-open="doc:arch"/.test(open), '...and the row opens the document in the reader');
  ok(/id="mem-budget-lb"/.test(closed), 'Simple: the reading-budget picker sits beside the bar, so "Set a reading budget" has a picker to open');
  ok(/data-prj-flow="kitBudgetPickerHtml"/.test(P.kitPanel({ ...base, pro: true })), 'Pro: the same picker on Starting kit');
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const i = mv.indexOf("const choose = one('#mem-ss-choose');");
  const chooseBody = mv.slice(i, mv.indexOf('\n  }\n', i));
  ok(/state\.kitOpen = 'documents'/.test(chooseBody) && !/data-ov-jump/.test(chooseBody) && !/mem-fold-planner/.test(chooseBody),
    '"Choose read-first documents" opens the Documents list in both modes (no Pro-only fold, no retired door)');
}

section('§16 audit M4 — the retired five-step pins whose behaviour still exists, re-pinned here');
{
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  // Brace-matched lift of a REAL function; a missing one THROWS (never a '' stand-in).
  const lift = (name) => {
    const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(mv);
    if (!m) throw new Error('lift: "' + name + '" not found in memory.js');
    const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
    let p = mv.indexOf('(', start), d = 0;
    for (; p < mv.length; p++) { if (mv[p] === '(') d++; else if (mv[p] === ')') { d--; if (!d) { p++; break; } } }
    let i = mv.indexOf('{', p); d = 0;
    for (; i < mv.length; i++) { if (mv[i] === '{') d++; else if (mv[i] === '}') { d--; if (!d) { i++; break; } } }
    return mv.slice(start, i);
  };
  // 1. The stale-write notice offers Reload, and the page handles that press.
  const st = M.nowNotices({ staleWrite: true });
  ok(st.length === 1 && st[0].tone === 'attention' && st[0].actions[0].attrs['data-prj-act'] === 'reload', 'an agent saved since the page was read: an attention notice with Reload');
  ok(M.nowNotices({}).length === 0, '...and no write since arrival paints no notice at all');
  ok(/act === 'reload'\) \{ reloadActive\(token\)/.test(lift('wireProjects')), '...whose press re-reads the project (reloadActive)');
  // 2. Reload: keeps the user's pair when it still exists, else falls back to the freshest; drops the Now card's kept read.
  const runReload = async (scopes, keep) => {
    const calls = [];
    const state = { activeDomain: 'd', activeProject: 'p', scope: keep, machine: null, nowDetail: { key: 'x' }, nowFailed: { id: 1 } };
    const fn = new Function('state', 'keyOf', 'activeKey', 'forgetProject', 'render', 'fetchState', 'isCurrentMount', 'loadScope', 'workStreamOrder',
      lift('reloadActive') + '\nreturn reloadActive;')(state, (a, b) => a + '/' + b, () => 'd/p', () => calls.push('forget'), () => {},
      async () => ({ data: { scopes }, error: null }), () => true, async (sc, m, t, o) => { calls.push('load:' + sc + (o && o.deliberate === false ? ':auto' : '')); },
      (list) => list.slice());
    await fn(1);
    return { calls, state };
  };
  const r1 = await runReload([{ scope: 'a' }, { scope: 'b' }], 'b');
  ok(r1.calls.includes('load:b') && r1.state.nowDetail === null && r1.state.nowFailed === null, 'Reload re-reads the pair the user was on, and the newest pair\'s kept read goes too', r1.calls);
  const r2 = await runReload([{ scope: 'a' }], 'gone');
  ok(r2.calls.includes('load:a:auto'), 'a pair that is gone falls back to the freshest, not deliberately pinned', r2.calls);
  // 3–4. The cost line's action, over the reading budget, Index only: today's sentences, lifted and run.
  const sn = new Function('escapeHtml', 'icon', 'plannerBody', 'ssSize', 'tok', lift('sessionNoticesHtml') + '\nreturn sessionNoticesHtml;')(
    (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), () => '', () => null,
    (b) => Math.round(b / 1024) + ' KB', (t) => '≈' + (Math.round(t / 100) / 10) + 'k');
  const cost = sn({ costLine: { applies: true, documentTextBytes: 64000 }, planned: false, tiers: { readFirst: { count: 0 }, omitted: { count: 0 } }, budget: { bytes: 122880 } }, { count: 3, readFirstCount: 0 }, false);
  ok(/id="mem-ss-cost"/.test(cost) && /id="mem-ss-set-budget"/.test(cost), 'the cost line says what every session is handed and offers Set a reading budget (whose picker is on Starting kit, §15)');
  ok(!/mem-ss-set-budget/.test(sn({ costLine: { applies: true, documentTextBytes: 64000 }, planned: false, tiers: {}, budget: {} }, { count: 3 }, true)), '...and a read-only mirror is offered no action');
  const idx = sn({ planned: true, budget: { bytes: 0 }, tiers: {} }, { count: 2, readFirstCount: 2 }, false);
  ok(/id="mem-ss-index-only"/.test(idx) && /handed none of/.test(idx), 'Index only with documents marked Always read says agents are handed none of their text');
  const over = sn({ planned: true, budget: { bytes: 16384 }, tiers: { readFirst: { exceeded: true, bytes: 16000 } } }, { count: 2, readFirstCount: 2, readFirstBytes: 40000 }, false);
  ok(/id="mem-ss-over"/.test(over) && /over the/.test(over), 'a read-first set over the reading budget says so, and what agents are handed');
  ok(/flow\(m\.sessionNoticesHtml, 'sessionNoticesHtml'\)/.test(readFileSync(join(ROOT, 'src/public/next/views/projects/page.js'), 'utf8')), '...on the Starting kit tab, which both modes draw');
  // 5. The journal's notes never claim a loss that did not happen.
  const norm = M.journalNotes(['observations[0].at: filled with the save time']);
  ok(/stored in full/.test(norm) && !/dropped|omitted|truncated|rejected|discarded|lost/i.test(norm.replace(/observations\[0\]\.at: filled with the save time/, '')), 'a normalisation is labelled as one — no loss word in the label');
  ok(/^Some content was dropped or truncated: /.test(M.journalNotes(['nextSteps: 3 item(s) omitted over the state size budget'])), 'a real loss says so');
  ok(/^This save replaced a larger handoff: /.test(M.journalNotes(['replace: deliberately overwrote a larger handoff'])), 'a deliberate replace says so, and is not called a loss');
  ok(M.journalNotes([]) === '' && M.journalNotes(undefined) === '', 'a save with no notes says nothing');
  ok(/notes: journalNotes\(e\.rejections\)/.test(lift('prjNowModel')), 'the Pro journal table shows each save\'s notes (they were dropped in the candidate)');
}

section('§17 v4.3.0 fix round — must-fix 6–9 and review item 3/4/5/7/9/11, offline');
{
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const lift = (src, name) => {
    const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
    if (!m) throw new Error('lift: "' + name + '" not found');
    const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
    let p = src.indexOf('(', start), d = 0;
    for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (!d) { p++; break; } } }
    let i = src.indexOf('{', p); d = 0;
    for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (!d) { i++; break; } } }
    return src.slice(start, i);
  };
  // ── e2e M3: a background paint waits for an open menu / a field in use ──
  const mkDoc = (active, openMenu) => {
    const view = { id: 'view-root' };
    return {
      body: { tagName: 'BODY' },
      activeElement: active ? { tagName: active.tag, type: active.type || 'text', closest: (sel) => (active.inView && /#view-root/.test(sel) ? view : null) } : null,
      querySelector: (sel) => (openMenu && /aria-expanded="true"/.test(sel) ? {} : null),
      querySelectorAll: () => [],
      getElementById: () => null,
    };
  };
  const runRender = (doc, why) => {
    const calls = [];
    const timers = [];
    const state = {};
    const render = new Function('isCurrentMount', 'screenSignature', 'captureFocus', 'renderSidebar', 'renderMain', 'wire', 'wireProjects', 'restoreFocus',
      'maybeLoadSessionStart', 'maybeLoadSetup', 'document', 'state', 'setTimeout',
      'let renderedSignature = null;\n' + lift(mv, 'render') + '\nreturn render;')(
      () => true, () => 's', () => {}, () => calls.push('sidebar'), () => calls.push('main'), () => {}, () => {}, () => {}, () => {}, () => {},
      doc, state, (fn, ms) => { timers.push(ms); });
    render(1, why);
    return { calls, timers, state };
  };
  const typing = runRender(mkDoc({ tag: 'INPUT', inView: true }), 'idle');
  ok(typing.calls.length === 0 && typing.timers.length === 1, 'a background paint while a field on the page has focus is DEFERRED (never takes the field)', JSON.stringify(typing));
  const menu = runRender(mkDoc(null, true), 'idle');
  ok(menu.calls.length === 0 && menu.timers.length === 1, 'a background paint while a menu/listbox is open is DEFERRED (never shuts it)');
  ok(runRender(mkDoc({ tag: 'INPUT', inView: true }), undefined).calls.includes('main'), 'a paint a PRESS asked for is never delayed');
  ok(runRender(mkDoc({ tag: 'INPUT', type: 'checkbox', inView: true }), 'idle').calls.includes('main'), 'a focused checkbox is not "typing"');
  ok(runRender(mkDoc({ tag: 'INPUT', inView: false }), 'idle').calls.includes('main'), 'a field in another part of the app (not this view) does not hold the paint');
  for (const fn of ['loadCapture', 'loadKnowledge', 'patchSessionStart', 'loadDomainList', 'refreshIndex', 'maybeLoadNewest']) {
    ok(/render\(token, 'idle'\)/.test(lift(mv, fn)) && !/render\(token\);/.test(lift(mv, fn)), fn + ' paints as a BACKGROUND paint (render(token, \'idle\'))');
  }
  // ── re-audit 2 item 1: a paint a PRESS asked for is NEVER deferred ──
  // patchSetup is reached from presses (Use, a refusal under the field, Add,
  // Check again, Sync now) AND from the background check. Driven for real:
  // patchSetup → render with the caret in a field on the page.
  {
    const drive = (pressed) => {
      const calls = [];
      const timers = [];
      const st = {};
      const doc = mkDoc({ tag: 'INPUT', inView: true });
      doc.getElementById = () => null;
      const render = new Function('isCurrentMount', 'screenSignature', 'captureFocus', 'renderSidebar', 'renderMain', 'wire', 'wireProjects', 'restoreFocus',
        'maybeLoadSessionStart', 'maybeLoadSetup', 'document', 'state', 'setTimeout',
        'let renderedSignature = null;\n' + lift(mv, 'render') + '\nreturn render;')(
        () => true, () => 's', () => {}, () => calls.push('sidebar'), () => calls.push('main'), () => {}, () => {}, () => {}, () => {}, () => {},
        doc, st, (fn, ms) => { timers.push(ms); });
      const patch = new Function('document', 'state', 'render', 'setupFor', 'setupReader', 'isCurrentReader', 'paintConnect',
        lift(mv, 'patchSetup') + '\nreturn patchSetup;')(doc, { connect: null }, render, () => null, null, () => false, () => {});
      patch(1, pressed);
      return { calls, timers };
    };
    const bg = drive(false);
    ok(bg.calls.length === 0 && bg.timers.length === 1, 'patchSetup from the background check, caret in a field: DEFERRED (it waits for the field)', JSON.stringify(bg));
    const pr = drive(true);
    ok(pr.calls.includes('main') && pr.timers.length === 0, 'patchSetup from a PRESS, caret in the same field: painted AT ONCE (the outcome or refusal shows without a blur)', JSON.stringify(pr));
    // Every press path passes `pressed`; the two background starts do not.
    for (const [fn, re] of [
      ['saveSetupRepo', /patchSetup\(token, true\)[\s\S]*maybeLoadSetup\(token, true, true\)/],
      ['saveCustomTool', /patchSetup\(token, true\)/],
      ['addSetupTool', /patchSetup\(token, true\)/],
      ['reloadSetupThenOpen', /loadSetup\(domain, project, token, true\)/],
      ['loadSetup', /patchSetup\(token, pressed\);[\s\S]*patchSetup\(token, pressed\);/],
      ['maybeLoadSetup', /loadSetup\(domain, project, token, pressed\)/],
    ]) ok(re.test(lift(mv, fn)), fn + ': a press\'s paint is marked pressed', lift(mv, fn).slice(0, 200));
    const bs = lift(mv, 'bindSetup');
    // Fix round: "Set the folder" and "Show the file" with no folder both open
    // the prompt through openRepoPrompt — a press, so its paint is pressed.
    ok(!/patchSetup\(token\)/.test(bs) && (bs.match(/patchSetup\(token, true\)/g) || []).length >= 6
      && /openRepoPrompt\(token\)/.test(bs) && /patchSetup\(token, true\)/.test(lift(mv, 'openRepoPrompt')) && !/patchSetup\(token\)/.test(lift(mv, 'openRepoPrompt')),
      'bindSetup: every patchSetup in the press handlers is pressed (none is a background paint)');
    ok(!/maybeLoadSetup\(token, true\)/.test(bs) && /act === 'check'\) \{ maybeLoadSetup\(token, true, true\)/.test(bs), '...and every re-check a press asks for is pressed');
    ok(/maybeLoadSetup\(token, true\);/.test(lift(mv, 'refreshSetupOnWake')), 'the wake re-check stays a background paint');
  }
  // ── e2e M4: focus returns to the pressed control, never body ──
  const focusRig = (pressed) => {
    const focused = [];
    const el = { getAttribute: (k) => pressed[k] === undefined ? null : pressed[k], focus: () => focused.push('pressed') };
    const view = {};
    const doc = { body: { tagName: 'BODY' }, activeElement: null, querySelector: (sel) => (sel.includes(pressed.__sel) ? el : null), getElementById: () => null };
    const state = { detailLoading: false, focusSel: null };
    const api = new Function('document', 'state', 'FOCUSABLE_IDS', 'FOCUS_FALLBACK',
      'let pendingFocusId = null;\n' + lift(mv, 'captureFocus') + '\n' + lift(mv, 'restoreFocus') + '\nreturn { captureFocus, restoreFocus };')(doc, state, [], {});
    doc.activeElement = { id: pressed.id || '', getAttribute: el.getAttribute, closest: () => view };
    api.captureFocus();
    doc.activeElement = doc.body;       // the paint replaced the pane: focus fell to <body>
    api.restoreFocus();
    return { focused, state };
  };
  const ca = focusRig({ 'data-setup-act': 'check', __sel: '[data-setup-act="check"]' });
  ok(ca.focused.length === 1, 'Check again (data-setup-act, no listed id): focus goes back to it after the repaint', JSON.stringify(ca.state));
  const ss = focusRig({ 'data-setup-act': 'sync', __sel: '[data-setup-act="sync"]' });
  ok(ss.focused.length === 1, 'Sync now: the same');
  const lb = focusRig({ id: 'mem-budget-lb', __sel: '#mem-budget-lb' });
  ok(lb.focused.length === 1, 'a picker (by its id): the same');
  const ad = focusRig({ 'data-prj-act': 'knowledge-add', __sel: '[data-prj-act="knowledge-add"]' });
  ok(ad.focused.length === 1, 'Add a domain (data-prj-act): the same');
  ok(/'mem-brief-text': '\[data-prj-act="brief-edit"\]'/.test(mv) && /pendingFocusId = 'mem-brief-save';/.test(lift(mv, 'saveBrief')), 'Save brief lands on the Brief row\'s Edit (the editor is gone)');
  ok(!/#mem-fold-(streams|journal|foundations)'/.test(mv.slice(mv.indexOf('const FOCUS_FALLBACK'), mv.indexOf('};', mv.indexOf('const FOCUS_FALLBACK')))),
    'no focus fallback names a fold the five-step page took with it');
  // ── e2e M5/M6, m9, m14: one honest connect flow ──
  const pick = P.connectFlowHtml({ step: 'pick', harnesses: [{ id: 'cursor', label: 'Cursor', meta: 'x', kind: 'off' }] });
  ok(words(pick).includes(P.CONNECT_PROMISE), 'the flow says what is true: it sets the agent up where it can, otherwise shows exactly what to paste');
  ok(M.connectChecklist({ harnessRows: [], setup: { tools: [] } })[1].line.includes('sets it up for you where it can; otherwise it shows exactly what to paste'), '...and so does the checklist');
  const atComputer = P.connectFlowHtml({ step: 'computer', chosen: { id: 'c', label: 'Cursor' }, computerHtml: '<p>c</p>', projectHtml: '<p>p</p>' });
  const atProject = P.connectFlowHtml({ step: 'computer', chosen: { id: 'c', label: 'Cursor' }, computerHtml: '<p>c</p>', projectHtml: '<p>p</p>', computerDone: true });
  const done = P.connectFlowHtml({ step: 'computer', chosen: { id: 'c', label: 'Cursor' }, computerHtml: '<p>c</p>', projectHtml: '<p>p</p>', computerDone: true, complete: true });
  const current = (h) => ((/<li class="prj-step[^"]*is-current[^"]*"[^>]*>[\s\S]*?prj-step-title">([^<]+)/.exec(h)) || [])[1];
  ok(current(atComputer) === 'Connect it on this computer' && current(atProject) === 'Point it at this project' && !/is-current/.test(done) && (done.match(/✓/g) || []).length === 3,
    'the step header ADVANCES with the readings (computer → project → all done)', [current(atComputer), current(atProject)]);
  ok(/data-prj-connect="done"/.test(atComputer) && /set up for this project/.test(words(done)), 'there is a Done, and a finished flow says so');
  ok(/On this computer[\s\S]*For this project/.test(words(atComputer)), 'the computer part comes first, then the project part');
  const cm = lift(mv, 'connectModel');
  ok(/PER_COMPUTER = \['mcp', 'skills'\]/.test(cm), 'the skills step is under "On this computer" (it is set up once per computer), not under "For this project"');
  const simpleAgents = P.agentsPanel({ pro: false, state: 'ok', rows: M.harnessRows(demo()), notices: [], pickerHtml: '<button id="mem-setup-add">+ Add an agent harness</button>' });
  ok(/id="prj-agents-connect"[^>]*>\+ Connect an agent</.test(simpleAgents) && !/Add an agent harness/.test(simpleAgents), 'Simple\'s Agents toolbar says "+ Connect an agent" (the ONE flow), not "+ Add an agent harness"');
  ok(/mem-setup-add/.test(P.agentsPanel({ pro: true, state: 'ok', rows: M.harnessRows(demo()), notices: [], pickerHtml: '<button id="mem-setup-add">x</button>', matrix: { rows: [] } })), 'Pro keeps the add menu');
  ok(/openConnectFlow\(token\);\s*connectChoose\(value, token\)/.test(lift(mv, 'bindSetup')), '...whose every pick opens the ONE flow at that agent');
  // connectChoose adds nothing; going ahead does.
  {
    const puts = [];
    const c = { step: 'pick' };
    const state = { connect: c, activeDomain: 'd', activeProject: 'p' };
    const fn = new Function('state', 'setupFor', 'CUSTOM_TOOL_VALUE', 'paintConnect', 'putSetupToolIds', 'loadSetup', 'connectStatus', 'closeReader', 'render', 'prjFocus',
      lift(mv, 'connectChoose') + '\n' + lift(mv, 'connectAdd') + '\nreturn { connectChoose, connectAdd };')(
      state, () => ({ data: { tools: [{ id: 'claude-code' }], addedTools: [] } }), '__custom__', () => {}, async (ids) => { puts.push(ids); return true; },
      async () => {}, async () => {}, () => {}, () => {}, () => {});
    await fn.connectChoose('cursor', 1);
    ok(puts.length === 0 && c.tool === 'cursor', 'picking an agent adds NOTHING to the project (Back leaves the list unchanged)', JSON.stringify(puts));
    await fn.connectAdd(1);
    ok(puts.length === 1 && puts[0].includes('cursor'), '...it is added when the user goes ahead', JSON.stringify(puts));
  }
  const dm = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  ok(/id="dm-proj-connect">Connect an agent<\/button>/.test(dm) && /requestProject\(f\.slug, f\.project, \{ connect: true \}\)/.test(dm) && !/Copy marker line|Copy agent instructions/.test(lift(dm, 'renderProjectCreated')),
    'Domains\' post-create card opens the ONE flow (no pastes of its own)');
  const st = readFileSync(join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
  ok(/requestProject\(null, null, \{ connect: true \}\); navigate\('memory'\)/.test(st), 'Settings › MCP bridge\'s notice opens the ONE flow');
  ok(/want && want\.connect === true && pick && isCurrentMount\(token\)\) openConnectFlow\(token\)/.test(lift(mv, 'loadIndex')), 'Projects opens the flow on an arrival that asked for it');
  // ── e2e M2: + New project always has a domain to open the form on ──
  ok(/requestDomain\(domain, \{ openCreate: true \}\)/.test(mv) && /writable\[0\]/.test(mv) && /reason: 'new-domain'/.test(mv), '+ New project opens the form on the open project\'s domain, else the first writable one; with none, the New domain form');
  ok(/pendingCreateFocus/.test(dm) && /dm-proj-name/.test(dm.slice(dm.indexOf('if (state.pendingCreateFocus) {'))), 'Domains puts focus in the form\'s name field and keeps it in view while the page settles');
  // ── review items 3, 4, 5, 7, 9, 11 (the CSS) ──
  const tabsCss = readFileSync(join(ROOT, 'src/public/next/shared/tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\.kit-tab-pro\s*\{[^}]*color/.test(tabsCss), 'item 3: a Pro tab has no colour of its own (one tab style)');
  ok(/@media \(max-width: 640px\)[\s\S]*\.kit-tabs\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow-x:\s*auto/.test(tabsCss), 'item 7: at phone width the tab strip scrolls on one line');
  const pc = readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8');
  ok(/\.prj-tiles \.cur-ov-value \{ white-space: nowrap; \}/.test(pc), 'item 4: a tile figure never wraps');
  ok(/@media \(max-width: 640px\)[\s\S]*\.prj-tiles \.cur-ov-grid \{ grid-template-columns: repeat\(3/.test(pc), 'item 9: a compact tile strip at phone width');
  ok(/\.cur-sb-figure \{ flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis/.test(pc), 'item 5: the sidebar meta gives way before the dot');
  ok(/@media \(max-width: 900px\) \{[\s\S]*?\.kit-table-caption \{ display: block; width: 100%/.test(readFileSync(join(ROOT, 'src/public/next/shared/table.css'), 'utf8')), 'item 11: a caption is its own line where tables stack');
  ok(/'No projects yet'/.test(mv) && !/No project context yet/.test(mv), 'item 10: "No projects yet"');
}

section('§18 should-fix — one source per figure; the Simple note reader');
{
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const i = mv.indexOf('function prjBudgetModel(');
  const body = mv.slice(i, mv.indexOf('\n}\n', i));
  ok(/meterTokens\.has\(l\.key\) \? meterTokens\.get\(l\.key\)/.test(body), 'Budget\'s layer table takes each layer\'s tokens from the meter (one source: the bar and the table agree)');
  const j = mv.indexOf('function handoffReaderContent(');
  const rd = mv.slice(j, mv.indexOf('\n}\n', j));
  ok(/'saved on this computer'/.test(rd) && /hideBacklinks: true/.test(rd), 'Simple\'s note reader: plain words for the computer, no backlinks block');
  ok(M.historyRows([{ scope: 'a', writtenAt: new Date(Date.now() - 60e3).toISOString() }])[0].seconds >= 59, 'CONTROL: history rows carry their age');
  const h = P.historyPanel({ rows: M.historyRows([{ scope: 'a', writtenAt: new Date(Date.now() - 60e3).toISOString() }, { scope: 'b', writtenAt: new Date(Date.now() - 3600e3).toISOString() }]), harnesses: ['Claude Code'] });
  ok(/aria-sort="descending"/.test(h) && h.indexOf('data-kit-row="note:a') < h.indexOf('data-kit-row="note:b'), 'History: newest first, and announced "descending" (it said ascending)');
  ok(/The latest note of each work-stream, per computer/.test(h) && /1 harness</.test(h), 'History says what it lists, and "1 harness" (not "1 harnesses")');
  const cl = P.checklistHtml(M.connectChecklist({ harnessRows: [], setup: { tools: [] } }));
  ok(/Three steps/.test(cl) && JSON.stringify([...cl.matchAll(/prj-step-num" aria-hidden="true">([^<]+)</g)].map((x) => x[1])) === '["✓","1","2","3"]', '"Three steps" and three numbers (the project already exists: ✓)');
}

section('§19 re-audit 2 (v4.3.0 final fix round) — items 1, 2, 6 and 7, driven');
{
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const lift = (src, name) => {
    const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
    if (!m) throw new Error('lift: "' + name + '" not found');
    const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
    let p = src.indexOf('(', start), d = 0;
    for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (!d) { p++; break; } } }
    let i = src.indexOf('{', p); d = 0;
    for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (!d) { i++; break; } } }
    return src.slice(start, i);
  };
  // LIFT AND RUN, with every free name answered by `env` (else the real
  // global, else a stub returning ''). The lifted functions are the shipped
  // ones; only their surroundings are stand-ins. Sloppy-mode `with` is what
  // lets a 13,000-line module's function run without naming its every import.
  const liftRun = (names, env) => {
    const stub = () => '';
    const scope = new Proxy({}, {
      has: (t, k) => typeof k === 'string' && !names.includes(k),
      get: (t, k) => {
        if (k === Symbol.unscopables) return undefined;
        if (Object.prototype.hasOwnProperty.call(env, k)) return env[k];
        if (k in globalThis) return globalThis[k];
        return stub;
      },
      set: (t, k, v) => { env[k] = v; return true; },
    });
    // eslint-disable-next-line no-new-func
    return new Function('__scope', 'with (__scope) {\n' + names.map((n) => lift(mv, n)).join('\n')
      + '\nreturn { ' + names.join(', ') + ' };\n}')(scope);
  };
  // A small DOM: a view root, a body, focusable buttons and inputs.
  const mkEl = (o = {}) => {
    const el = { tagName: o.tag || 'BUTTON', type: o.type || '', id: o.id || '', value: o.value || '', disabled: !!o.disabled,
      attrs: { ...(o.attrs || {}) }, isConnected: true, listeners: {}, scrolled: [],
      getAttribute: (k) => (k in el.attrs ? el.attrs[k] : (k === 'id' && el.id ? el.id : null)),
      setAttribute: (k, v) => { el.attrs[k] = String(v); }, removeAttribute: (k) => { delete el.attrs[k]; },
      addEventListener: (ev, fn) => { (el.listeners[ev] = el.listeners[ev] || []).push(fn); },
      closest: (sel) => (o.inView === false ? null : (/\.mem-fnd-editor|\.mem-fnd-delete-bar/.test(sel) ? (o.box || null) : (/#view-root/.test(sel) ? {} : null))),
      scrollIntoView: (opts) => { el.scrolled.push(opts); },
      setSelectionRange: () => {},
      dataset: o.dataset || {},
    };
    el.focus = () => { if (el.disabled) return; doc.activeElement = el; };
    return el;
  };
  let doc;
  const mkDocument = (els) => {
    doc = { body: { tagName: 'BODY' }, activeElement: null, els,
      getElementById: (id) => els.find((e) => e.id === id && e.isConnected) || null,
      querySelector: (sel) => {
        const m = /\[([\w-]+)="([^"]*)"\]/.exec(sel);
        if (/\[role="tab"\]\[aria-selected="true"\]/.test(sel)) return els.find((e) => e.isConnected && e.attrs.role === 'tab' && e.attrs['aria-selected'] === 'true') || null;
        if (/aria-expanded="true"/.test(sel)) return null;
        if (m) return els.find((e) => e.isConnected && e.attrs[m[1]] === m[2]) || null;
        const h = /#([\w-]+)/.exec(sel.replace(/^#view-root |^#sidebar /, ''));
        return h ? (els.find((e) => e.isConnected && e.id === h[1]) || null) : null;
      },
      querySelectorAll: () => [],
      createElement: () => mkEl(),
    };
    doc.activeElement = doc.body;
    return doc;
  };

  // ── item 1, driven end to end: a refused folder, the caret in the field ──
  {
    const input = mkEl({ tag: 'INPUT', type: 'text', id: 'mem-setup-repo-input', value: '/no/such' });
    const d = mkDocument([input]);
    d.activeElement = input;
    const painted = [];
    const timers = [];
    const env = { document: d, state: { activeDomain: 'a', activeProject: 'p', connect: null }, isCurrentMount: () => true,
      screenSignature: () => 's', renderedSignature: null, captureFocus: () => {}, restoreFocus: () => {}, wire: () => {}, wireProjects: () => {},
      renderSidebar: () => painted.push('sidebar'), renderMain: () => painted.push('main'), maybeLoadSessionStart: () => {},
      setupFor: () => null, setupReader: null, isCurrentReader: () => false, paintConnect: () => {},
      setTimeout: (fn, ms) => { timers.push(ms); }, reportAsyncActionFailure: () => {},
      failText: (j) => j.error, fetch: async () => ({ ok: false, status: 400, json: async () => ({ error: 'There is no folder at /no/such on this computer.' }) }) };
    env.maybeLoadSetup = () => painted.push('reload');
    const api = liftRun(['saveSetupRepo', 'patchSetup', 'render'], env);
    await api.saveSetupRepo('/no/such', 1);
    ok(painted.includes('main') && timers.length === 0 && /no folder/.test(env.state.setupRepoError || ''),
      'item 1: Use/Enter on a folder that does not exist, caret STILL in the field → the refusal paints AT ONCE (never deferred to the blur)', JSON.stringify({ painted, timers, err: env.state.setupRepoError }));
    // …and a background check in the same situation still waits.
    painted.length = 0;
    api.patchSetup(1, false);
    ok(painted.length === 0 && timers.length === 1, 'item 1 CONTROL: a background reading with the caret in the field still waits (e2e M3 holds)', JSON.stringify({ painted, timers }));
    // The GOOD path: the folder is saved, and the re-check it asks for — which
    // takes the field and the old error away — is a PRESSED paint too.
    const reloads = [];
    env.maybeLoadSetup = (...a) => reloads.push(a.slice(1));
    env.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) });
    await api.saveSetupRepo('/a/real/folder', 1);
    ok(reloads.length === 1 && reloads[0][0] === true && reloads[0][1] === true,
      'item 1: a SAVED folder\'s re-check is pressed (the field and the old error went only on blur)', JSON.stringify(reloads));
    // …and loadSetup carries `pressed` to its two paints.
    const paints = [];
    const l = liftRun(['loadSetup'], { state: { activeDomain: 'a', activeProject: 'p' }, setupFor: () => ({ data: {} }), keyOf: (a, b) => a + '/' + b,
      setupSeq: 0, setupInFlight: null, isCurrentMount: () => true, patchSetup: (t, pressed) => paints.push(pressed),
      fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }), failText: () => '', plainError: () => '' });
    await l.loadSetup('a', 'p', 1, true);
    ok(paints.length === 2 && paints.every((x) => x === true), '...loadSetup paints both its states as pressed when a press asked', JSON.stringify(paints));
  }

  // ── item 6: a deferred paint is not LOST — the retry paints once free ──
  {
    const input = mkEl({ tag: 'INPUT', type: 'text', id: 'f' });
    const d = mkDocument([input]);
    d.activeElement = input;
    const painted = [];
    const timers = [];
    const env = { document: d, state: {}, isCurrentMount: () => true, screenSignature: () => 's', renderedSignature: null,
      captureFocus: () => {}, restoreFocus: () => {}, wire: () => {}, wireProjects: () => {}, renderSidebar: () => {},
      renderMain: () => painted.push('main'), maybeLoadSessionStart: () => {}, maybeLoadSetup: () => {},
      setTimeout: (fn, ms) => { timers.push(fn); } };
    const api = liftRun(['render'], env);
    api.render(1, 'idle');
    ok(painted.length === 0 && timers.length === 1, 'item 6: a background paint while typing waits (one retry armed)');
    api.render(1, 'idle');
    ok(timers.length === 1, '...a second background paint meanwhile arms no second retry');
    d.activeElement = d.body;           // the user left the field
    timers[0]();
    ok(painted.includes('main'), 'item 6: when the field is left, the RETRY paints — the deferred paint is never lost', JSON.stringify(painted));
  }

  // ── item 2 and item 6: focus returns to the press, never steals ──
  const focusApi = (env) => liftRun(['captureFocus', 'restoreFocus'], { FOCUSABLE_IDS: [], FOCUS_FALLBACK: {}, pendingFocusId: null, ...env });
  {
    const tabBtn = mkEl({ id: 'prj-tab-agents', attrs: { role: 'tab', 'aria-selected': 'true' } });
    const copy = mkEl({ attrs: { 'data-setup-act': 'copy-block' } });
    const d = mkDocument([tabBtn, copy]);
    const st = { detailLoading: false, focusSel: null };
    let now = 1_000_000;
    const api = focusApi({ document: d, state: st, Date: { now: () => now, parse: Date.parse } });
    d.activeElement = copy;
    api.captureFocus();                 // a paint while the press is focused
    ok(st.focusSel && st.focusSel.sel === '[data-setup-act="copy-block"]', 'SETUP: the press is remembered by its action');
    // The user clicks away: focus falls to <body>, the button is still there.
    d.activeElement = d.body;
    api.captureFocus();                 // the next (background) paint
    api.restoreFocus();
    ok(d.activeElement === d.body && st.focusSel === null,
      'item 2: a press the user LEFT is forgotten — a background paint within 10 s never pulls focus back to it', JSON.stringify({ active: d.activeElement.id || d.activeElement.tagName }));
    // Another control has focus: restore never takes it.
    d.activeElement = copy; api.captureFocus();
    const other = mkEl({ id: 'other' }); d.els.push(other); d.activeElement = other;
    copy.isConnected = false;           // the paint replaced the pane…
    const copy2 = mkEl({ attrs: { 'data-setup-act': 'copy-block' } }); d.els.push(copy2);
    api.restoreFocus();
    ok(d.activeElement === other, 'item 6: focus the user moved to another control is never taken back (only <body> is restored)');
    // The 10 s expiry: an old press is never re-applied to a later paint.
    d.activeElement = copy2; api.captureFocus();
    copy2.isConnected = false; const copy3 = mkEl({ attrs: { 'data-setup-act': 'copy-block' } }); d.els.push(copy3);
    d.activeElement = d.body;
    now += 11_000;
    api.restoreFocus();
    ok(d.activeElement === d.body, 'item 6: a press older than 10 s is never re-applied to a later, unrelated repaint');
    now -= 11_000 - 500;
    api.restoreFocus();
    ok(d.activeElement === copy3, '...CONTROL: the same press within 10 s IS restored (to the control the paint drew)');
    // The pressed control went with its outcome (Sync now's notice, Use's field).
    d.activeElement = copy3; api.captureFocus();
    copy3.isConnected = false; d.activeElement = d.body;
    api.restoreFocus();
    ok(d.activeElement === tabBtn, 'item 2: when the pressed control is gone with its outcome, focus goes to the open tab\'s button, never <body>');
  }
  {
    // A press that DISABLES its button while it works (Save changes,
    // "Deleting…"): the target is kept for the paint after it, which lands on
    // the fallback once the editor has gone.
    const save = mkEl({ id: 'mem-fnd-save', disabled: true });
    const docsRow = mkEl({ id: 'prj-kit-documents' });
    const d = mkDocument([save]);
    let pending = 'mem-fnd-save';
    const st = { detailLoading: false, focusSel: null };
    const api = liftRun(['restoreFocus'], { document: d, state: st, FOCUS_FALLBACK: { 'mem-fnd-save': '#prj-kit-documents' },
      get pendingFocusId() { return pending; }, set pendingFocusId(v) { pending = v; } });
    api.restoreFocus();                 // the "Saving…" paint
    ok(pending === 'mem-fnd-save', 'item 2: a paint where the pressed button is DISABLED keeps the focus target (it was consumed, and focus fell to <body>)', String(pending));
    save.isConnected = false; d.els.push(docsRow);
    api.restoreFocus();                 // the editor is gone
    ok(d.activeElement === docsRow && pending === null, '...and the paint after it lands on the fallback, the Documents row', d.activeElement.id);
  }
  {
    // Sync now keeps focus on itself while it runs (aria-disabled, not disabled).
    const btn = mkEl({ attrs: { 'data-setup-act': 'sync' }, dataset: { setupAct: 'sync' } });
    const d = mkDocument([btn]);
    d.activeElement = btn;
    let release;
    const env = { document: d, state: { activeDomain: 'a', activeProject: 'p' }, setupFor: () => null, isCurrentMount: () => true,
      fetch: () => new Promise((res) => { release = () => res({ ok: true, status: 200, json: async () => ({ ok: true }) }); }),
      showToast: () => {}, refreshSyncBadge: () => {}, maybeLoadSetup: () => {}, closeReader: () => {}, errorLines: (x) => [x], failText: (j) => '' };
    const root = { querySelectorAll: (sel) => (sel === '[data-setup-act]' ? [btn] : []), querySelector: () => null };
    const api = liftRun(['bindSetup'], env);
    api.bindSetup(root, 1);
    const p = btn.listeners.click[0]();
    ok(btn.disabled === false && btn.attrs['aria-disabled'] === 'true' && d.activeElement === btn,
      'item 2: while Sync now runs it is aria-disabled, NOT disabled — focus stays on it (it fell to <body> for the whole sync)', JSON.stringify(btn.attrs));
    release(); await p;
    ok(!('aria-disabled' in btn.attrs) && d.activeElement === btn, '...and afterwards it is pressable again, focus still on it');
  }

  // ── item 6: the route's notes reach Starting kit (the real prjKitModel) ──
  {
    const env = {
      state: { detail: null, activeDomain: 'a', knowledge: new Map() },
      isPro: () => false,
      sessionStartFor: () => ({ data: { notes: ['the foundations manifest could not be read: manifest.json is not valid JSON'] } }),
      foundationsFacts: () => ({ docs: [], sources: [] }), foundationsBudgetWarning: () => '', prjBudgetNotices: () => [],
      routeNoteNotices: M.routeNoteNotices, contextWindowIsDefault: () => true, harnessNow: () => null, activeKey: () => 'a/p',
      planFor: () => null,
    };
    const api = liftRun(['prjKitModel'], env);
    const m = api.prjKitModel({ readonly: false, knowledgeDomains: ['a'] });
    const said = JSON.stringify(m.notices);
    ok(/manifest\.json is not valid JSON/.test(said), 'item 6 / audit M1: the session-start route\'s notes are notices on Starting kit, from the REAL prjKitModel', said.slice(0, 300));
  }

  // ── item 7: Edit lands in the editor; a delete press lands on its confirm ──
  {
    const box = { scrollIntoView: (o) => { box.scrolled = o; } };
    const ta = mkEl({ tag: 'TEXTAREA', id: 'mem-fnd-text', box });
    const d = mkDocument([ta]);
    const env = { document: d, state: { activeDomain: 'a', activeProject: 'p' }, isCurrentMount: () => true, render: () => {},
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, text: '# T\n', title: 'T', role: 'other' }) }),
      FOUNDATION_ROLES: ['other'], failText: () => 'x', plainError: () => 'x' };
    const api = liftRun(['loadFoundationDraft'], env);
    await api.loadFoundationDraft('style-guide.md', 1);
    ok(d.activeElement === ta && box.scrolled && box.scrolled.block === 'start',
      'item 7: Edit brings the editor into view and puts the caret in its text (it opened at y=999, focus left on Edit)', JSON.stringify({ active: d.activeElement.id, scrolled: box.scrolled }));
  }
  {
    const bar = { scrollIntoView: (o) => { bar.scrolled = o; } };
    const no = mkEl({ id: 'mem-fnd-stop-no', box: bar });
    const del = mkEl({ attrs: { 'data-fnd-delete': 'style-guide.md' } });
    const d = mkDocument([no, del]);
    d.activeElement = del;
    const env = { document: d, state: { activeDomain: 'a', activeProject: 'p' }, render: () => {}, isCurrentMount: () => true };
    const root = { querySelectorAll: (sel) => (sel === '[data-fnd-delete]' ? [del] : []), getElementById: () => null, querySelector: () => null };
    const api = liftRun(['bindFoundationRows'], env);
    api.bindFoundationRows(root, 1);
    (del.listeners.click || [])[0]();
    ok(d.activeElement === no && bar.scrolled, 'item 7: a document\'s delete press scrolls its confirm into view and puts focus on Keep it', JSON.stringify({ active: d.activeElement.id || d.activeElement.attrs }));
  }
}

section('§19b re-audit 2 item 2 — "+ New project" with no domain lands IN the New domain form; item 8 words');
{
  // The arrival block of views/domains.js, lifted by brace-matching and run
  // against a small DOM: "+ New project" with no domain at all asked for the
  // New domain form (reason 'new-domain'); the form opened, focus stayed on
  // <body> (re-audit 2 item 2).
  const dm = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  const at = dm.indexOf('if (state.pendingCreateFocus) {');
  let i = dm.indexOf('{', at), d = 0;
  for (; i < dm.length; i++) { if (dm[i] === '{') d++; else if (dm[i] === '}') { d--; if (!d) { i++; break; } } }
  const block = dm.slice(at, i);
  const run = (which) => {
    const els = {};
    const doc = { body: { tagName: 'BODY' }, activeElement: null,
      getElementById: (id) => els[id] || null };
    doc.activeElement = doc.body;
    const mk = (id) => ({ id, focus() { doc.activeElement = this; }, getBoundingClientRect: () => ({ top: 10, bottom: 40 }), scrollIntoView() {} });
    let clicks = 0;
    els['dm-new-domain-btn'] = { click: () => { clicks++; els['dm-lc-name'] = mk('dm-lc-name'); } };
    els['dm-proj-name'] = mk('dm-proj-name');
    const timers = [];
    const state = { pendingCreateFocus: which };
    // eslint-disable-next-line no-new-func
    new Function('state', 'document', 'window', 'isCurrentMount', 'token', 'setTimeout', block)(
      state, doc, { innerHeight: 800 }, () => true, 1, (fn) => timers.push(fn));
    for (let k = 0; k < 5 && timers.length; k++) timers.shift()();
    return { focus: doc.activeElement && doc.activeElement.id, clicks };
  };
  const dom = run('domain');
  ok(dom.focus === 'dm-lc-name' && dom.clicks === 1, 'item 2: with no domain, "+ New project" opens the New domain form ONCE and puts focus in its Name field (it was <body>)', JSON.stringify(dom));
  ok(run('project').focus === 'dm-proj-name', '...CONTROL: with a domain, focus goes into the project form\'s name field, as before');

  // Item 8: the leftover words.
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  ok(!/marked read first|plan them under Documents at start/.test(mv.replace(/^\s*(\/\/|\*).*$/gm, '')), 'item 8: no on-screen "marked read first" / "plan them under Documents at start" (Always read / When needed / Hidden)');
  ok(!/“\+ Add an agent harness” brings it back/.test(mv) && /“\+ Connect an agent” brings it back/.test(mv), 'item 8: the Remove toast names the control both modes draw, "+ Connect an agent"');
  ok(!/said\.push\(HARNESS_LABEL/.test(mv), 'item 8: Simple\'s Starting kit says no "harness" in its settings line');
  ok(!/Project context and the bridge/.test(readFileSync(join(ROOT, 'src/public/next/views/onboarding.js'), 'utf8')), 'item 8: first-run says "Projects", not "Project context"');
  const mx = P.matrixTable({ rows: [{ id: 'r', tool: 'x', harness: 'Antigravity', computer: 'this Mac', kind: 'needs-you', connected: 'yes', skills: 'no', instructions: 'no', hooks: 'no', lastSave: null, saves7: 1, here: true }] });
  ok(/no note kept/.test(words(mx)) && !/\bnever\b/.test(words(mx)), 'item 8: Pro Agents never says "Last save never" beside a 7-day save count (the note was deleted, the save happened)', words(mx).slice(0, 300));
  // Agents setup (mockup (a) Pro): the column is "Saved from it", and with no
  // save at all it says "not yet" (the proof has not happened here yet).
  ok(/\bnot yet\b/.test(words(P.matrixTable({ rows: [{ id: 'r', tool: 'x', harness: 'A', computer: 'this Mac', kind: 'off', lastSave: null, saves7: 0, here: true }] }))), '...CONTROL: with no save at all it says "not yet"');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§P1 Now (Pro): "About this note" is its own card; the footer\'s actions on their own line (owner, v4.6.0)');
{
  const html = P.nowPanel({ hasSave: true, notices: [], earlier: [], pro: true,
    handoff: { title: 'T', bodyHtml: '<p>b</p>', footer: 'Claude Code · this Mac · 17 min ago', deleteScope: 'a-long-work-stream-name-that-wraps', targetId: 'prj-open-note' },
    proFacts: [{ label: 'Work-stream', value: 'main' }, { label: 'Harness', value: 'Claude Code' }],
    journal: { rows: [{ id: 'j1', cells: { when: 'now', harness: 'x', model: 'm', headline: 'h', notes: '' } }] } });
  const cards = html.split('<section class="prj-card"').slice(1);
  const about = cards.find((c) => /aria-label="About this note"/.test(c)) || '';
  const latest = cards.find((c) => /aria-label="The latest note"/.test(c)) || '';
  const journalAt = html.indexOf('aria-label="Journal"');
  ok(!!about && /<header class="prj-card-head"><h2[^>]*>About this note<\/h2><\/header>/.test(about) && /data-kit-table="prj-now-facts"/.test(about),
    'ONE kit card: its heading INSIDE the card, then the facts table (like the journal card)', about.slice(0, 300));
  ok(!/<caption/.test(about) && !/prj-now-facts/.test(latest), 'no floating table caption, and the facts are not inside the note card');
  ok(html.indexOf('aria-label="About this note"') > html.indexOf('aria-label="The latest note"') && html.indexOf('aria-label="About this note"') < journalAt,
    'it sits between the note and the journal');
  const foot = (/<footer class="prj-card-foot">([\s\S]*?)<\/footer>/.exec(latest) || [])[1] || '';
  ok(/^<p class="prj-foot-facts">[\s\S]*?Saved · Claude Code · this Mac · 17 min ago[\s\S]*?<\/p><div class="prj-foot-acts">/.test(foot),
    'the footer: the facts on their own line, then the actions on theirs', foot.slice(0, 300));
  const acts = (/<div class="prj-foot-acts">([\s\S]*)<\/div>$/.exec(foot) || [])[1] || '';
  ok(/data-prj-act="open-note"/.test(acts) && /data-ws-delete=/.test(acts), 'both actions (Open the full note, Delete the notes…) are in the actions line');
  const css = readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8');
  const rule = (sel) => { const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css); return m ? m[1] : ''; };
  ok(/flex-basis:\s*100%|flex:\s*1 1 100%/.test(rule('.prj-foot-facts')) && /flex:\s*1 1 100%/.test(rule('.prj-foot-acts')) && /flex-wrap:\s*wrap/.test(rule('.prj-card-foot')),
    'the footer stacks: the facts and the actions each take a whole line (facts above actions)');
  ok(/flex-wrap:\s*wrap/.test(rule('.prj-foot-acts')) && /white-space:\s*normal/.test(rule('.prj-foot-acts > button')),
    'the actions wrap, and a long action label wraps rather than being cut by the card (e2e-projects measures it)');
  // Final round 2: the one-line rule (white-space: nowrap + ellipsis) is
  // retired by name — it cut "Claude Code · this M…" at 1360 px. The sub-line
  // now takes a FIXED two lines' height, so it wraps and the strip still
  // cannot change height between frames.
  { const r = rule('.prj-tiles .cur-ov-sub');
    ok(/min-height:\s*2\.7em/.test(r) && /line-height:\s*1\.35/.test(r) && /-webkit-line-clamp:\s*2/.test(r) && !/white-space:\s*nowrap/.test(r),
      'a Pro tile\'s sub-line has a fixed two-line height: it wraps instead of being cut, and a first paint\'s longer sub-line cannot make the strip taller (e2e-navigation G4)', r); }
  const simpleHtml = P.nowPanel({ hasSave: true, notices: [], earlier: [], pro: false, handoff: { title: 'T', bodyHtml: '', footer: 'x' }, proFacts: [{ label: 'a', value: 'b' }] });
  ok(!/About this note/.test(simpleHtml), 'CONTROL: Simple draws no facts card (Pro\'s)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§P2 Agents: every row that needs you says WHY; the reader opens on the step to do (owner, v4.6.0)');
{
  const ok4 = (word) => ({ state: 'ok', word });
  const owner = () => ({ ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3),
    repo: { path: '/u/code/exhibit-site', display: '~/code/exhibit-site' },
    tools: [{ id: 'antigravity', label: 'Antigravity', status: 'no-save',
      saved: { state: 'ok', at: iso(2 * 3600e3), scope: 'antigravity', machine: 'studio-mac', thisMachine: false, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: ok4('current'), block: ok4('current · at the top'), hooks: { state: 'unmeasured', word: 'wired · unmeasured' } },
      hooks: { state: 'unmeasured', word: 'wired · unmeasured' },
      reads: ['AGENTS.md'] }],
    toFix: [], physical: [], computers: [], addable: [] });
  const d = owner();
  const r = M.harnessRows(d)[0];
  ok(r.kind === 'needs-you', 'CONTROL: the owner\'s Antigravity (connected here, saved only on another computer) is Needs you', r.kind);
  ok(r.meta.startsWith('Has not saved from this computer yet'), '(a) its row says why, first: "Has not saved from this computer yet"', r.meta);
  ok(!/\d+ steps? left/.test(r.meta), '…not a count the reader has to be opened to explain', r.meta);
  ok(r.action && r.action.attrs['data-setup-act'] === 'tool-open' && r.action.attrs['data-step'] === 'save', '…and its action opens THAT step', JSON.stringify(r.action));
  const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
  const sr = S.toolReaderContent(d, 'antigravity', { pro: false });
  const body = sr.bodyHtml;
  // Agents setup (2026-11-30) REBUILT the reader P-2 (b)–(d) asked for: the
  // "What to do next" lead (mem-setup-next) and "Copy a first task" are
  // RETIRED BY NAME — the one step left is now the TO-DO BOX at the top
  // (mockup (b)): the exact folder, Copy, Show in Finder, "Copy the first
  // message" and "Which folder, and how to check?". The same four pins,
  // re-pointed at it.
  const lead = (/<section class="mem-setup-todo mem-setup-gstep" id="mem-setup-gstep-save"[\s\S]*?<\/section>/.exec(body) || [''])[0];
  ok(!!lead && body.indexOf(lead) < body.indexOf('mem-setup-done"') && body.indexOf(lead) < body.indexOf('mem-setup-evfold'),
    '(b) the reader opens with the step to do FIRST, above what is done and the evidence');
  ok(/Open this folder in Antigravity on this (Mac|computer|PC), start a new conversation and give it a task\. When it saves, it turns Ready\./.test(words(lead))
    && /<code class="mem-setup-inline-path">~\/code\/exhibit-site<\/code>/.test(lead) && /data-setup-act="copy-path" data-path="\/u\/code\/exhibit-site"/.test(lead),
    '…in one plain sentence, with the project folder to copy', words(lead));
  const prompt = (/data-setup-act="copy-first-task"[^>]*data-prompt="([^"]*)"/.exec(lead) || [])[1] || '';
  ok(/get_project_context/.test(prompt) && /save_working_state/.test(prompt) && /exhibit-site/.test(prompt) && /Copy the first message/.test(lead),
    '…with "Copy the first message": a prompt that loads the project and ends in a save', prompt);
  ok(/data-setup-act="open-in-agent" data-tool="antigravity"/.test(lead), '…and the door to "Which folder, and how to check?"');
  const fold = body.indexOf('What The Curator read on this');
  ok(fold > body.indexOf('mem-setup-done"') && /<details class="mem-fold mem-setup-evfold">/.test(body), '(c) the evidence stays folded, below what is done (Simple)');
  const simpleWords = words(body);
  ok(!/agent harness|partly checked|Connection \(MCP\)|not measured|unmeasured/.test(simpleWords) && sr.typeLabel === 'Agent',
    '(d) Simple: no "agent harness", "partly checked", "Connection (MCP)", "not measured"', (simpleWords.match(/agent harness|partly checked|Connection \(MCP\)|not measured|unmeasured/g) || []).join(','));
  // Decision 9 supersedes P-2's "set up, not tested" for hooks: the evidence says "wired, not seen running".
  ok(/wired, not seen running/.test(simpleWords), '…the hooks say "wired, not seen running" (decision 9)');
  const pr = S.toolReaderContent(d, 'antigravity', { pro: true });
  ok(pr.typeLabel === 'Agent harness' && /wired · unmeasured/.test(words(pr.bodyHtml)), 'CONTROL: Pro keeps the precise words', words(pr.bodyHtml).slice(0, 200));
  const mx = M.agentMatrix(d, {}).find((x) => x.here);
  ok(mx.hooks === 'not seen running', '(d) Pro\'s table: hooks wired but never seen firing say "not seen running" (decision 9), never "not measured"', mx.hooks);
  // THE GENERAL CASE: every row that is not ready, on every fixture, says why first.
  const cases = [demo(), owner()];
  const notSaved = owner(); notSaved.tools[0].saved = { state: 'none', at: null }; cases.push(notSaved);
  const noMcp = owner(); noMcp.tools[0].parts.mcp = { state: 'none', word: 'not found' }; noMcp.tools[0].saved.thisMachine = true; cases.push(noMcp);
  const noBlock = owner(); noBlock.tools[0].parts.block = { state: 'none', word: 'not found' }; noBlock.tools[0].saved.thisMachine = true; cases.push(noBlock);
  // e2e-projects found this one: the instructions WAIT for the project folder.
  const noRepo = owner(); noRepo.repo = null; noRepo.tools[0].parts.block = { state: 'not-checked', word: 'not checked' }; noRepo.tools[0].saved.thisMachine = true; cases.push(noRepo);
  const bad = [];
  for (const c of cases) for (const row of M.harnessRows(c)) {
    if (row.kind === 'ready') continue;
    const first = row.meta.split(' · ')[0];
    if (!first || /^\d+ steps? left$/.test(first) || /^\d+ to fix$/.test(first)) bad.push(row.id + ': ' + row.meta);
  }
  ok(bad.length === 0, 'every row that is not ready, on every fixture, leads with a reason (never a bare count)', bad.join(' | '));
  ok(M.harnessRows(notSaved)[0].meta.startsWith('Has not saved this project yet'), '…a harness that never saved: "Has not saved this project yet"', M.harnessRows(notSaved)[0].meta);
  ok(M.harnessRows(noMcp)[0].meta.startsWith('Not connected to The Curator on this computer yet'), '…not connected here: "Not connected to The Curator on this computer yet"', M.harnessRows(noMcp)[0].meta);
  ok(M.harnessRows(noRepo)[0].kind !== 'ready' && M.harnessRows(noRepo)[0].meta.startsWith('Set this project’s folder so its instructions can be checked'),
    '…instructions not checked yet (no folder): "Set this project’s folder so its instructions can be checked"', M.harnessRows(noRepo)[0].meta);
  ok(M.harnessRows(noBlock)[0].meta.startsWith('Its instructions don’t mention this project yet'), '…instructions missing: "Its instructions don’t mention this project yet"', M.harnessRows(noBlock)[0].meta);
}

section('§P2b final round 2 — the reasons are TRUE (re-audit open 2, 3, minors; O6, O7, O9)');
{
  // agents-v9 (Agents setup): P-2's "What to do next" lead is the reader's
  // TO-DO BOX now — the step nextGuideStep names, first. `todoOf` is that
  // box as the reader draws it; `todoKey` the step it opens on.
  const todoOf = (d, id) => { const b = S.toolReaderContent(d, id, { pro: false }).bodyHtml; const m = /<section class="mem-setup-todo[\s\S]*?<\/section>/.exec(b); return m ? m[0] : ''; };
  const todoKey = (d, id) => ((/data-guide-step="([a-z]+)"/.exec(todoOf(d, id)) || [])[1] || null);
  const ok4 = (word) => ({ state: 'ok', word });
  const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
  const install = (name, here, saves) => ({ names: [name], primary: name, thisComputer: here, newestSaveAt: saves[0] ? saves[0].at : null, tools: saves.map((x) => x.label), saves });
  const sv = (tool, label, at, scope) => ({ tool, label, scope: scope || tool, at, ownScope: (scope || tool) === tool });
  // ── open 2: an agent used on TWO computers ─────────────────────────────
  const codex = (hereSave) => ({ ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3),
    repo: { path: '/u/code/exhibit-site', display: '~/code/exhibit-site' },
    tools: [{ id: 'codex', label: 'OpenAI Codex CLI', status: 'partly',
      // the server's `saved` is the newest save ANYWHERE: studio-mac, 2 h ago
      saved: { state: 'ok', at: iso(2 * 3600e3), scope: 'codex', machine: 'studio-mac', thisMachine: false, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: ok4('2 of 2 current'), block: ok4('current · at the top'), hooks: { state: 'none', word: 'not wired (optional)' } },
      reads: ['AGENTS.md'] }],
    physical: [
      { thisComputer: true, installs: [install('demo-mac', true, hereSave ? [sv('codex', 'OpenAI Codex CLI', iso(5 * 86400e3))] : [])] },
      { thisComputer: false, installs: [install('studio-mac', false, [sv('codex', 'OpenAI Codex CLI', iso(2 * 3600e3))])] },
    ],
    toFix: [], computers: [], addable: [] });
  {
    const d = codex(true);
    ok(S.ownSaveHereAt(d.tools[0], d) === d.physical[0].installs[0].saves[0].at, 'ownSaveHereAt reads THIS computer\'s own newest save (5 days ago), not the newest anywhere', S.ownSaveHereAt(d.tools[0], d));
    const step = S.toolGuideSteps(d.tools[0], d).steps.find((x) => x.key === 'save');
    ok(step.state === 'done' && /Saved from this computer/.test(words(step.html)), 'used here 5 days ago and on studio-mac 2 h ago: the save step is DONE', step.state + ' ' + words(step.html));
    const r = M.harnessRows(d)[0];
    ok(!/Has not saved from this computer yet|not saved this project/.test(r.meta), '…and its row never says "Has not saved from this computer yet"', r.meta);
    const body = words(S.toolReaderContent(d, 'codex', { pro: false }).bodyHtml);
    ok(!/It turns ready after its first save/.test(body), '…nor its reader "It turns ready after its first save"', body.slice(0, 300));
    const mx = M.agentMatrix(d, {}).find((x) => x.here);
    ok(mx.lastSave === d.physical[0].installs[0].saves[0].at, 'CROSS-CHECK: Pro\'s table reads the same save for this computer', mx.lastSave);
    const d0 = codex(false);
    ok(S.ownSaveHereAt(d0.tools[0], d0) === null && M.harnessRows(d0)[0].meta.startsWith('Has not saved from this computer yet'),
      'CONTROL: with no save from this computer, it still says "Has not saved from this computer yet"', M.harnessRows(d0)[0].meta);
    const wrong = codex(true); wrong.physical[0].installs[0].saves[0] = sv('codex', 'OpenAI Codex CLI', iso(5 * 86400e3), 'main');
    ok(S.ownSaveHereAt(wrong.tools[0], wrong) === null, 'CONTROL: a save here under ANOTHER name is not its own save');
  }
  // ── open 3: skills that were never looked at ───────────────────────────
  const skillCase = (id, label, path, inProject, repo) => ({ ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3),
    repo: repo ? { path: '/u/code/exhibit-site', display: '~/code/exhibit-site' } : null,
    tools: [{ id, label, status: 'partly',
      saved: { state: 'ok', at: iso(3600e3), scope: id, machine: 'demo-mac', thisMachine: true, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: { state: 'cant-check', word: 'can’t check here' }, block: ok4('current · at the top'), hooks: { state: 'none', word: 'not wired (optional)' } },
      skillsTarget: { path, verified: true, accountHeld: false, roots: inProject ? [] : [] },
      reads: ['AGENTS.md'] }],
    toFix: [], physical: [], computers: [], addable: [] });
  for (const [id, label, path, inProject] of [['cursor', 'Cursor', '~/.claude/skills', false], ['copilot-cli', 'GitHub Copilot CLI', '.agents/skills/', true],
    ['goose', 'goose', '.agents/skills/', true], ['kilo', 'Kilo Code', '.agents/skills/', true]]) {
    for (const repo of inProject ? [false, true] : [true]) {
      const d = skillCase(id, label, path, inProject, repo);
      const step = S.toolGuideSteps(d.tools[0], d).steps.find((x) => x.key === 'skills');
      const r = M.harnessRows(d)[0];
      const lead = words(todoOf(d, id));
      ok(step.state === 'cant' && /Its skills can’t be checked here/.test(words(step.html)) && !/not installed yet/.test(r.meta + ' ' + lead),
        label + (inProject ? (repo ? ' (folder set)' : ' (no folder)') : '') + ': skills not read → the step is can’t-check, never "not installed yet"', step.state + ' | ' + r.meta + ' | ' + lead);
      if (inProject && !repo) ok(/Set this project’s folder so it can\./.test(words(step.html)), '…and with no project folder it says how to make it checkable');
    }
  }
  {
    const d = skillCase('cursor', 'Cursor', '~/.claude/skills', false, true);
    d.tools[0].parts.skills = { state: 'none', word: 'not installed' };
    const step = S.toolGuideSteps(d.tools[0], d).steps.find((x) => x.key === 'skills');
    ok(step.state === 'todo' && S.guideStepReason(step, d.tools[0]) === 'Its skills are not installed yet', 'CONTROL: a folder that WAS read and holds none: "Its skills are not installed yet"', step.state);
  }
  {
    const A = await import('../src/brain/harness-adapters.js');
    for (const id of ['cursor', 'copilot-cli', 'goose', 'kilo']) {
      const roots = A.skillRootsFor(id, { home: '/h', project: '/p' });
      ok(roots.length > 0, id + ': the adapter names the folder its skills live in, so Setup reads it', JSON.stringify(roots));
    }
    ok(A.skillRootsFor('cursor', { home: '/h', project: null }).some((r) => /\/h\/\.claude$/.test(String(r.dir || r.path || r))), 'Cursor\'s root is ~/.claude (it reads ~/.claude/skills)', JSON.stringify(A.skillRootsFor('cursor', { home: '/h' })));
  }
  // ── minors: the not-here row says why; the row and the reader agree ────
  {
    const d = codex(false); d.tools[0].parts.mcp = { state: 'none', word: 'no config file found' };
    const r = M.harnessRows(d)[0];
    ok(r.status === 'not-here' && r.meta.startsWith('Not connected to The Curator on this computer yet'), 'saved elsewhere, not connected here: the row says why first', r.status + ' | ' + r.meta);
    const bad = [];
    for (const c of [d, codex(false), codex(true), skillCase('goose', 'goose', '.agents/skills/', true, false)]) for (const row of M.harnessRows(c)) {
      if (row.kind === 'ready') continue;
      const first = row.meta.split(' · ')[0];
      if (!first || /^(saved |not saved yet|\d+ steps? left$|\d+ to fix$)/.test(first)) bad.push(row.id + ': ' + row.meta);
    }
    ok(bad.length === 0, 'no row that is not ready leads with a save line or a count', bad.join(' | '));
  }
  {
    // OpenCode (the audit): saved under another name AND skills not installed.
    const d = { ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3), repo: { path: '/u/code/exhibit-site', display: '~/code/exhibit-site' },
      tools: [{ id: 'opencode', label: 'OpenCode', status: 'to-fix',
        saved: { state: 'fix', at: iso(3 * 3600e3), scope: 'gemini-cli', machine: 'demo-mac', thisMachine: true, wrongScope: true },
        parts: { mcp: ok4('working'), skills: { state: 'none', word: 'not installed' }, block: ok4('current · at the top'), hooks: { state: 'none', word: 'hooks cannot carry the ask' } },
        skillsTarget: { path: '.agents/skills/', verified: true, accountHeld: false, roots: [{ base: 'project', display: '.agents/skills' }] },
        reads: ['AGENTS.md'] }],
      toFix: [{ kind: 'wrong-scope', tool: 'opencode', text: 'OpenCode’s last save went under “gemini-cli”. Not its own name “opencode”.' }],
      physical: [], computers: [], addable: [] };
    const r = M.harnessRows(d)[0];
    const steps = S.toolGuideSteps(d.tools[0], d).steps;
    const lead = todoKey(d, 'opencode');
    ok(S.nextGuideStep(steps).key === 'save', 'a step TO FIX leads, before an earlier step to do', S.nextGuideStep(steps).key);
    ok(r.meta.startsWith('It saved under another name') && lead === 'save', 'the row and its reader lead with the SAME step (the reader\'s to-do box is the save)', r.meta + ' || ' + lead);
    // Two to-fix lines, listed in the OTHER order: the reader opens on the
    // earlier step's fix (skills), so the row leads with that one too.
    const d2 = JSON.parse(JSON.stringify(d));
    d2.toFix = [d.toFix[0], { kind: 'skills', tool: 'opencode', reason: 'outdated', text: 'OpenCode’s skills are out of date.' }];
    d2.tools[0].parts.skills = { state: 'fix', word: 'my-curator outdated' };
    const r2 = M.harnessRows(d2)[0];
    const lead2 = todoKey(d2, 'opencode');
    ok(r2.meta.startsWith('Its skills are out of date') && lead2 === 'skills',
      '…with two fixes listed in the other order, the row leads with the fix its reader opens on', r2.meta + ' || ' + lead2);
    // O6: the wrong-name reason
    ok(S.guideStepReason({ key: 'save', state: 'fix' }, d.tools[0]) === 'It saved under another name', 'a save under another name says so (O6)');
  }
  // ── O7: every press "What to do next" draws is handled by the view ─────
  {
    const d = codex(false);
    const lead = todoOf(d, 'codex');
    const acts = [...lead.matchAll(/data-setup-act="([^"]+)"/g)].map((m) => m[1]);
    const MEM = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
    const handled = new Set([...MEM.matchAll(/act === '([a-z-]+)'/g)].map((m) => m[1]));
    ok(acts.includes('copy-first-task'), 'CONTROL: the to-do box draws "Copy the first message"', acts.join());
    ok(acts.every((a) => handled.has(a)), 'every press the lead draws is one the Projects view handles (O7: Copy a first task wired)', acts.filter((a) => !handled.has(a)).join());
    const body = (/if \(act === 'copy-first-task'\) \{([\s\S]*?)\n      \}/.exec(MEM) || [])[1] || '';
    ok(/setupCopy\(el\.dataset\.prompt/.test(body), '…and that handler copies the button\'s own prompt', body.trim().slice(0, 200));
  }
  // ── O9: Simple's to-fix notices say the plain twin, Pro the precise words
  {
    const d = { tools: [{ id: 'codex', label: 'OpenAI Codex CLI' }],
      toFix: [{ kind: 'bridge', tool: 'codex', text: 'Codex’s MCP entry is missing. Add the MCP entry.', simpleText: 'Codex can’t reach The Curator. Add the setup text.', detail: 'JSON detail', simpleDetail: 'plain detail' }] };
    const sN = M.toFixNotices(d, false)[0];
    const pN = M.toFixNotices(d, true)[0];
    const sW = JSON.stringify(sN); const pW = JSON.stringify(pN);
    ok(/can’t reach The Curator/.test(sW) && /plain detail/.test(sW) && !/MCP entry|JSON detail/.test(sW), 'Simple: the server\'s plain twin, never the Pro words (O9)', sW.slice(0, 300));
    ok(/MCP entry/.test(pW) && /JSON detail/.test(pW), 'CONTROL: Pro keeps the precise words', pW.slice(0, 300));
  }
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-projects-page: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

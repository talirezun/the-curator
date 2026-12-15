/**
 * Context › step 5 "Setup" in BOTH modes of the app-wide Pro switch (v4.2,
 * CONTRACT-pro-context-v1 package K). OFFLINE: the REAL builders of
 * src/public/next/views/setup-step.js (DOM-free) rendered in plain Node.
 *
 *   §1 Pro off — one row per harness: one status, at most one action, the
 *      whole row one control, the quiet "More in Pro" door last.
 *   §2 the status of each harness (Ready · N steps left · Needs a fix · Not on
 *      this computer) and its one action, over the demo payload.
 *   §3 Pro on — today's step with the audit's fixes: "Harness", whole-row
 *      targets, "Open setup steps" on a row that needs it, a harness's note
 *      leads to its steps, no door.
 *   §4 WARNING PARITY — every to-fix line Pro shows is on screen with Pro
 *      off, and every fix button Pro shows is on the simple page or one press
 *      away in that harness's reader (the same reader in both modes).
 *   §5 the page contract on both renders (kit classes, real buttons, folds,
 *      no inline style, no primary), and the vocabulary ("agent harness",
 *      never "agent app" or "tool" for a harness).
 *   §6 the harness reader: what a skill is, no maintainer notes, no raw ISO
 *      dates, "What The Curator read" open only with Pro.
 *   §7 the hand cursor on the rows that open something.
 *
 * Step 4's two modes are asserted where its renderer can be executed:
 * scripts/test-next-memory-view.js, "v4.2 ④".
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPageContract, KIT_CLASSES } from './test-helpers/page-contract.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = await import('../src/public/next/views/setup-step.js');
const PRO = await import('../src/public/next/shared/pro.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const textOf = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');

// ── THE DEMO PAYLOAD — two harnesses on this computer (one ready, one with
// a stale skill), one with steps left, one that saved from the other
// computer; the repository folder not set; two computers, a newer handoff
// waiting, two files not on GitHub. The v4.1 shape (`fixes[]`, `parts`). ──
const ok4 = (word) => ({ state: 'ok', word });
const demo = () => ({
  ok: true, domain: 'projects', project: 'exhibit-site', checkedAt: iso(30e3),
  repo: null,
  repoCandidates: [{ path: '/Users/t/Projects/exhibit-site', display: '~/Projects/exhibit-site', why: 'claude-code', whyText: 'Claude Code has opened it' }],
  tools: [
    { id: 'claude-code', label: 'Claude Code', status: 'ready',
      saved: { state: 'ok', at: iso(4 * 60e3), scope: 'claude-code', machine: 'mac-a', thisMachine: true, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: ok4('current'), block: ok4('current · at the top'), hooks: { state: 'none', word: 'not wired, optional' } },
      reads: ['CLAUDE.md'],
      evidence: [{ heading: 'Saved', lines: ['Newest save ' + iso(4 * 60e3) + ' under “claude-code” — its own scope.'] },
        { heading: 'MCP bridge', lines: ['configured — observed working that way (2026-09-26)'], reveal: '/Users/t/.claude.json' }] },
    { id: 'antigravity', label: 'Antigravity', status: 'to-fix',
      saved: { state: 'ok', at: iso(2 * 3600e3), scope: 'antigravity', machine: 'mac-a', thisMachine: true, wrongScope: false },
      parts: { mcp: ok4('configured'), skills: { state: 'fix', word: 'my-curator outdated' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'unmeasured', word: 'wired · unmeasured' } },
      reads: ['AGENTS.md', 'GEMINI.md'],
      skillsTarget: { path: '~/.gemini/config/plugins/the-curator/skills', verified: true },
      evidence: [{ heading: 'MCP bridge', lines: ['~/.gemini/antigravity/ and ~/.gemini/antigravity-ide/ each held their own mcp_config.json on the maintainer\'s Mac on 2026-09-25 (observed, three separate files).'] },
        { heading: 'Hooks', lines: ['wired — ran once (2026-09-26) but its injection was not seen used'] }] },
    { id: 'codex', label: 'Codex', status: 'no-save', saved: { state: 'none', at: null },
      parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'none', word: 'not installed' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'none', word: '—' } },
      reads: ['AGENTS.md'], userAdded: true, removable: { ok: true },
      mcpSnippet: { format: 'toml', text: '[mcp_servers.my-curator]\ncommand = "node"' },
      mcpTarget: { display: '~/.codex/config.toml', file: '/Users/t/.codex/config.toml', format: 'toml', exists: false },
      skillsTarget: { path: '~/.codex/skills', verified: true } },
    { id: 'opencode', label: 'OpenCode', status: 'no-save',
      saved: { state: 'ok', at: iso(26 * 3600e3), scope: 'opencode', machine: 'studio-mac', thisMachine: false, wrongScope: false },
      parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'none', word: 'not installed' }, block: { state: 'not-checked', word: 'not checked' }, hooks: { state: 'none', word: '—' } },
      reads: ['AGENTS.md', 'CLAUDE.md'] },
  ],
  physical: [
    { thisComputer: true, installs: [{ primary: 'mac-a', names: ['mac-a'], thisComputer: true, installKind: 'app', tools: ['Antigravity', 'Claude Code'], newestSaveAt: iso(4 * 60e3), curatorVersion: '4.1.2', waiting: 0 }] },
    { thisComputer: false, installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: false, installKind: 'app', tools: ['OpenCode'], newestSaveAt: iso(26 * 3600e3), curatorVersion: '4.1.2', waiting: 1 }] },
  ],
  computers: [],
  sync: { configured: true, lastSync: iso(3600e3), pending: 2, incoming: ['x'], incomingCheckedAt: iso(60e3) },
  toFix: [
    { tool: 'antigravity', kind: 'skills', reason: 'outdated', skills: ['my-curator'],
      text: 'Antigravity’s my-curator skill is older than the copy this app carries (in ~/.gemini/config/plugins/the-curator/skills).',
      detail: 'Download the current .zip, replace the folder with it, then start a new Antigravity session.',
      fixes: [{ kind: 'download-skill', skill: 'my-curator', href: '/api/setup/skills/my-curator.zip', label: 'Download my-curator.zip' },
        { kind: 'reveal', path: '/Users/t/.gemini/config/plugins/the-curator/skills/my-curator', label: 'Reveal the folder' }] },
    { kind: 'sync-incoming', machine: 'studio-mac', waiting: 1,
      text: 'studio-mac saved a newer note; it’s waiting in your backup on GitHub.', detail: 'Back up now before you start the agent.',
      fixes: [{ kind: 'sync', label: 'Back up now' }] },
  ],
  addable: [{ id: 'cursor', label: 'Cursor', group: 'known', reads: ['AGENTS.md'], configPaths: ['~/.cursor/mcp.json'] },
    { id: '__custom', label: 'Custom agent app…', group: 'other' }],
});

/** The repository set, with a project item and TWO items on one harness. */
const repoSet = () => {
  const d = demo();
  d.repo = { path: '/Users/t/Projects/exhibit-site', display: '~/Projects/exhibit-site', exists: true,
    marker: { present: true, namesThis: true, line: 'projects/exhibit-site', git: { repo: true, tracked: true, unpushed: true } } };
  d.tools[1].parts.block = { state: 'fix', word: 'missing' };
  d.tools[1].block = { files: [{ name: 'AGENTS.md', present: false, hasBlock: false }] };
  d.toFix.push(
    { tool: 'antigravity', kind: 'block-missing', file: 'AGENTS.md',
      text: 'AGENTS.md in ~/Projects/exhibit-site has no Curator instructions, so Antigravity doesn’t know this project.',
      detail: 'Paste them at the very top (create the file if it isn’t there), then commit and push.',
      fixes: [{ kind: 'copy-block', label: 'Copy instructions' }, { kind: 'reveal', path: '/Users/t/Projects/exhibit-site/AGENTS.md', label: 'Reveal AGENTS.md' },
        { kind: 'copy-command', command: 'git add -- AGENTS.md && git commit -m "Add" -- AGENTS.md && git push', label: 'Copy the git command that commits and pushes it' }] },
    { kind: 'marker-unpushed', text: '.curator-project is committed but not pushed.', detail: 'Your other computers get it only after you push it here, then pull there.',
      fixes: [{ kind: 'copy-command', command: 'git push', label: 'Copy git push', cwdDisplay: '~/Projects/exhibit-site' }] });
  return d;
};
const oneReady = () => { const d = demo(); d.tools = [d.tools[0]]; d.toFix = []; d.physical = [d.physical[0]]; d.sync.pending = 0; return d; };
const empty = () => { const d = demo(); d.tools = []; d.toFix = []; d.physical = []; return d; };

const ARMS = [['the demo (two computers, repo unset)', demo], ['repo set, two fixes on one harness', repoSet],
  ['one harness, ready', oneReady], ['an empty project', empty]];

const door = (what) => PRO.moreInProLine(what);
const simple = (d, ui = {}) => S.renderSetupBody({ data: d }, { pro: false, moreInPro: door, pickerHtml: '<button type="button" class="lb-btn btn btn-secondary btn-xs" id="mem-setup-add">+ Add an agent harness</button>', ...ui });
const pro = (d, ui = {}) => S.renderSetupBody({ data: d }, { pro: true, moreInPro: door, openFolds: { 'setup-tools': true, 'setup-repo': true, 'setup-computers': true }, pickerHtml: '<button type="button" class="lb-btn btn btn-secondary btn-xs" id="mem-setup-add">+ Add an agent harness</button>', ...ui });
const rows = (h) => [...h.matchAll(/<li class="mem-hr mem-setup-row"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => ({ all: m[0], inner: m[1] }));
const rowOf = (h, id) => rows(h).find((r) => r.all.includes('data-tool="' + id + '"')) || { all: '', inner: '' };

// ═══════════════════════════════════════════════════════════════════════════
section('§1 Pro off — one row per harness, one status, at most one action, one control');
for (const [name, mk] of ARMS) {
  const d = mk();
  const h = simple(d);
  const rs = rows(h);
  ok(rs.length === d.tools.length, name + ': one row per harness', rs.length + ' of ' + d.tools.length);
  ok(rs.every((r) => (r.all.match(/class="cur-setup-st /g) || []).length === 1), name + ': ...each with exactly ONE status word');
  ok(rs.every((r) => {
    const act = (/<span class="mem-hr-act">([\s\S]*?)<\/span><span class="mem-hr-chev"/.exec(r.all) || ['', ''])[1];
    return (act.match(/<(button|a)\b/g) || []).length <= 1;
  }), name + ': ...and at most ONE action');
  ok(rs.every((r) => {
    const id = (/data-setup-row="([^"]+)"/.exec(r.all) || [])[1];
    return id && new RegExp('<button type="button" class="mem-hr-open" id="' + id + '" data-setup-act="tool-open"').test(r.all);
  }), name + ': ...the whole row presses its ONE open button (data-setup-row names it)');
  ok(!/<details|<table/.test(h), name + ': no fold and no table with Pro off');
  ok((h.match(/data-pro-more/g) || []).length === 1 && /data-pro-more>More in Pro: [^<]+ <span aria-hidden=\"true\">›<\/span><\/button><\/p><\/div>$/.test(h), name + ': ONE "More in Pro" door, the last line of the step', h.slice(-240));
  ok(/class="mem-setup-route"/.test(h), name + ': the three travel routes, said once');
}
{
  const h = simple(empty());
  ok(/No agent harness on this project yet\. A harness is the app your agent runs in — Claude Code, Codex, Cursor, Antigravity… Add the one you use; The Curator walks you through the four steps\./.test(textOf(h)),
    'empty: says what a harness is, glossed with names, and what to do');
  ok(/More in Pro: the repository files, your computers <span aria-hidden="true">›/.test(h), 'empty: the door names only what is behind it (no "every check per harness")');
  ok(/More in Pro: every check per harness, the repository files, your computers <span aria-hidden="true">›/.test(simple(demo())), 'with harnesses: the door names every check per harness too');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 each harness\'s status and its one action (the demo payload)');
{
  const d = demo();
  const h = simple(d);
  const status = (id) => ((/<span class="mem-hr-status"><span class="cur-setup-st [^"]*">([^<]*)</.exec(rowOf(h, id).all)) || [])[1];
  const act = (id) => (/<span class="mem-hr-act">([\s\S]*?)<\/span><span class="mem-hr-chev"/.exec(rowOf(h, id).all) || ['', ''])[1];
  ok(status('claude-code') === 'Ready' && act('claude-code') === '', 'Claude Code: Ready, no action (the row opens its steps)');
  ok(/saved <span[^>]*data-age-at=[^>]*>[^<]*<\/span> on this computer/.test(rowOf(h, 'claude-code').all), '...its second line: saved <age> on this computer');
  ok(status('antigravity') === 'Needs a fix', 'Antigravity (stale skill): Needs a fix');
  ok(/^<a class="btn btn-secondary btn-xs" href="\/api\/setup\/skills\/my-curator\.zip" download>Get the new my-curator skill \(\.zip\)<\/a>$/.test(act('antigravity')),
    '...its ONE action is the fix\'s first button, named by its outcome', act('antigravity'));
  ok(rowOf(h, 'antigravity').all.includes('Antigravity’s my-curator skill is older than the copy this app carries'), '...and the fix\'s sentence, IN FULL, on the row');
  ok(/^3 steps left$/.test(status('codex')) && /data-setup-act="tool-open" data-tool="codex" data-step="mcp">Continue setup</.test(act('codex')),
    'Codex (nothing done): "3 steps left" (v4.19.0: a first save is never one) · Continue setup, at its first open step', status('codex') + ' | ' + act('codex'));
  ok(/Next: connect it to The Curator/.test(rowOf(h, 'codex').all), '...its second line names the next step');
  ok(status('opencode') === 'Not on this computer' && /data-step="mcp">Set up here</.test(act('opencode')) && /on studio-mac/.test(rowOf(h, 'opencode').all),
    'OpenCode (saved on the other computer only): Not on this computer · Set up here · saved … on studio-mac');
  ok(/studio-mac saved a newer note/.test(h) && /data-setup-act="sync"[^>]*>Back up now</.test(h), 'the project-wide line (a newer note waiting) stays a loud note, with Back up now');
  ok(!/data-setup-fix="0"/.test(h), '...and a harness\'s own fix is NOT said again as a loud line (it is its row)');
  ok(/2 files here are not on GitHub yet, across all domains\./.test(h), 'files not on GitHub: on screen with Pro off (an outcome), with Back up now');
  ok(/Where is exhibit-site’s code on this computer\?/.test(h) && /data-setup-act="use-repo" data-path="\/Users\/t\/Projects\/exhibit-site">Use ~\/Projects\/exhibit-site</.test(h),
    'the repository folder not set: one quiet line, with Use and Choose');
  ok(/id="mem-setup-repo-input"/.test(simple(d, { forceRepoOpen: true })) && /id="mem-setup-repo-input"[^>]*value="\/Users\/t\/Projects\/exhibit-site"/.test(simple(repoSet(), { editRepo: true })),
    '"Choose another folder" / "Change folder" open the folder field on the simple page (no fold to open)');
  // Re-pointed 2026-12-02 (owner: "Resumes, proven by its save"): with the
  // folder not set, step 3 can't be checked; a save from this computer under
  // its own name within 7 days (2 hr here) proves it — Ready, the step said
  // as "can't be checked here", never done. An older save does not prove it.
  const fixedSkill = { ...d.tools[1], parts: { ...d.tools[1].parts, skills: ok4('current') } };
  const m = S.harnessRowModel(fixedSkill, { ...d, toFix: [] });
  ok(m.status === 'ready' && m.word === 'Ready' && /the agent instructions can’t be checked here/.test(m.lines.join(' ')),
    'the same harness with its skill fixed, saved here under its own name 2 hr ago: Ready, "the agent instructions can’t be checked here" (the folder is not set)', JSON.stringify([m.word, m.lines]));
  const old = S.harnessRowModel({ ...fixedSkill, saved: { ...fixedSkill.saved, at: iso(8 * 86400e3) } }, { ...d, toFix: [] });
  ok(old.status === 'steps' && old.word === '1 step left', 'CONTROL: the same with its own save 8 days old (outside the 7-day window): 1 step left (the folder is not set, so step 3 waits)', JSON.stringify(old.word));
  const two = simple(repoSet());
  ok(textOf(rowOf(two, 'antigravity').all).includes('AGENTS.md in ~/Projects/exhibit-site has no Curator instructions') && /the other fixes are in its steps/.test(rowOf(two, 'antigravity').all),
    'two fixes on one harness: BOTH sentences on its row, the first one\'s fix as its action, the rest in its steps');
  const unm = { ...d, tools: [{ ...d.tools[2], measured: false }] };
  ok(/The Curator hasn’t tested this harness/.test(simple(unm)), 'an unmeasured harness says so, plainly, on its row');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Pro on — today\'s step, with the audit\'s fixes');
{
  const h = pro(repoSet());
  ok(/<th scope="col">Harness<\/th>/.test(h) && !/<th scope="col">Tool<\/th>/.test(h), 'the column is "Harness", never "Tool"');
  ok(/<th scope="col">Harnesses that saved<\/th>/.test(h), 'the Computers table: "Harnesses that saved"');
  ok(/<tr class="mem-ws-row mem-setup-row" data-setup-row="mem-setup-tool-antigravity">/.test(h)
    && /<tr class="mem-ws-row mem-setup-row" data-setup-row="mem-setup-file-AGENTS_md">/.test(h)
    && /<tr class="mem-ws-row mem-setup-row" data-setup-row="mem-setup-comp-0">/.test(h), 'every row that opens something is a whole-row target (harness, file, computer)');
  ok(/data-setup-act="tool-open" data-tool="codex">Open setup steps</.test(h) && !/data-tool="claude-code">Open setup steps</.test(h),
    'a harness that is not ready carries "Open setup steps" on its row; a ready one does not');
  ok(/data-setup-act="tool-open" data-tool="antigravity" data-step="skills">Show its setup steps</.test(h), 'a harness\'s loud line leads to its steps, at the right step');
  ok(!/data-pro-more/.test(h) && /data-mem-fold="setup-tools"/.test(h) && /data-mem-fold="setup-repo"/.test(h) && /data-mem-fold="setup-computers"/.test(h),
    'no door; the three folds, as today');
  ok(/MCP<span class="visually-hidden">/.test(h) && /data-setup-act="remove-tool" data-tool="codex"/.test(h), 'the part marks and the row trash, as today');
  ok(/Agent harnesses<\/span><span class="mem-fold-meta">4 agent harnesses · 1 to fix/.test(h), 'the fold: "Agent harnesses", "4 agent harnesses · 1 to fix"');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 WARNING PARITY — Pro only reveals; it never holds a warning or a fix');
/** Every fix control's signature in a markup: act + its data, or a download href. */
function fixSigs(h) {
  const out = new Set();
  for (const m of h.matchAll(/<button type="button" class="btn[^"]*" data-setup-act="([a-z-]+)"([^>]*)>/g)) {
    if (m[1] === 'tool-open' || m[1] === 'check' || m[1] === 'open-sync' || m[1] === 'check-github' || m[1] === 'change-repo' || m[1] === 'remove-tool') continue;
    const attrs = [...m[2].matchAll(/data-(path|tool|cmd)="([^"]*)"/g)].map((x) => x[1] + '=' + x[2]).join('&');
    out.add(m[1] + '?' + attrs);
  }
  for (const m of h.matchAll(/<a class="btn[^"]*" href="([^"]+)" download>/g)) out.add('download?' + m[1]);
  return out;
}
/** The loud notes' markup only (the to-fix lines Pro draws above its folds). */
const fixNotes = (h) => [...h.matchAll(/<div class="tx-note mem-ss-note mem-setup-note mem-setup-fix-note"[^>]*data-setup-fix="\d+">[\s\S]*?<\/div>/g)].map((m) => m[0]);
export function parityProblems(d) {
  const problems = [];
  const P = pro(d, { openFolds: {} });
  const L = simple(d);
  const visibleSimple = textOf(L.replace(/<details(?![^>]*\bopen\b)[\s\S]*?<\/details>/g, ''));
  for (const f of d.toFix || []) {
    if (!P.includes(String(f.text).replace(/&/g, '&amp;').replace(/</g, '&lt;')) && !textOf(P).includes(f.text)) continue;
    if (!visibleSimple.includes(textOf(f.text).trim())) problems.push('to-fix line missing with Pro off: ' + f.text);
  }
  const readers = (d.tools || []).map((t) => S.toolReaderContent(d, t.id, { pro: false }).bodyHtml).join('');
  const simpleSigs = fixSigs(L);
  const readerSigs = fixSigs(readers);
  for (const n of fixNotes(P)) {
    for (const sig of fixSigs(n)) {
      if (!simpleSigs.has(sig) && !readerSigs.has(sig)) problems.push('fix missing with Pro off: ' + sig);
    }
  }
  return problems;
}
for (const [name, mk] of ARMS) {
  const probs = parityProblems(mk());
  ok(probs.length === 0, name + ': every to-fix line and fix Pro shows is there with Pro off', probs.join(' | '));
}
{
  // The guard can fail: a payload whose harness is NOT on the list (so its
  // to-fix line is project-wide) proves the check reads the right markup…
  const d = demo();
  const bad = { ...d, toFix: [...d.toFix, { tool: 'ghost', kind: 'bridge', text: 'Ghost’s MCP entry is broken.', fixes: [{ kind: 'settings' }] }] };
  ok(parityProblems(bad).length === 0, 'control: a to-fix line for a harness not on the list stays a loud line with Pro off');
  // …and a simple render that drops a line is caught (the builder, mutated in place).
  const L = simple(d).replace('Antigravity’s my-curator skill is older than the copy this app carries', 'X');
  const visible = textOf(L);
  ok(!visible.includes(textOf(d.toFix[0].text).trim()), 'control: the parity reader really fails when the sentence is gone');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the page contract and the vocabulary, both modes');
const CONTEXT_SETUP_CONTRACT = {
  name: 'Context › step 5',
  allow: [...KIT_CLASSES, 'mem-*', 'cur-setup-*', 'row-act', 'settings-block-num', 'pro-more', 'pro-more-btn', 'icon'],
  forbid: ['mcpi-*', 'cur-card'],
  foldClass: 'mem-fold',
  styleAllow: [],
  maxPrimary: 0,
  realButtons: { tiers: ['btn-secondary', 'btn-primary', 'btn-ghost'], exemptIn: [],
    exemptClasses: ['mem-hr-open', 'mem-ws-open', 'row-act', 'lb-btn'] },
};
for (const [name, mk] of ARMS) {
  for (const [mode, render] of [['Pro off', simple], ['Pro on', pro]]) {
    const v = checkPageContract(render(mk()), CONTEXT_SETUP_CONTRACT);
    ok(v.length === 0, name + ' · ' + mode + ': the page contract holds', v.join(' | '));
  }
}
ok(checkPageContract(simple(demo()).replace('class="mem-hr-act"', 'class="mem-hr-act" style="color:red"'), CONTEXT_SETUP_CONTRACT).length > 0,
  'control: an inline style is caught');
ok(checkPageContract(simple(demo()) + '<details class="other"></details>', CONTEXT_SETUP_CONTRACT).length > 0, 'control: a fold that is not the page\'s is caught');
for (const [name, mk] of ARMS) {
  for (const [mode, render] of [['Pro off', simple], ['Pro on', pro]]) {
    const d = mk();
    // The server's own sentences (setup-check.js, package D's) are taken out:
    // this is about the words THIS view writes.
    let t = textOf(render(d));
    for (const f of d.toFix || []) { t = t.split(textOf(f.text).trim()).join(''); if (f.detail) t = t.split(textOf(f.detail).trim()).join(''); }
    const bad = [];
    if (/agent apps?\b/i.test(t)) bad.push('"agent app"');
    if (/\b(?:Custom tool|Tools? that saved|Your tool|tool’s share|the tool’s)\b/i.test(t)) bad.push('"tool" for a harness');
    ok(bad.length === 0, name + ' · ' + mode + ': the vocabulary — agent harness, never agent app or tool', bad.join(', ') + ' in ' + t.slice(0, 300));
  }
}
{
  const cfg = S.setupToolPickerCfg(demo());
  ok(cfg.triggerText === 'Connect an agent harness' && cfg.options.some((o) => o.group === 'Known harnesses')
    && cfg.options[cfg.options.length - 1].label === 'Another harness…', 'the picker: "Connect an agent harness", Known harnesses, Another harness…');
  ok(/Adds it to this list so The Curator can guide you through it on this computer\. Claude Code, Antigravity, Codex and OpenCode are already on the list\./.test(cfg.footHtml),
    '...its foot says what adding does, and who is already listed (not "you connect it yourself")');
  ok(/An agent harness is the app your agent runs in — Claude Code, Codex, Cursor, Antigravity…/.test(simple(demo())) && /An agent harness is the app your agent runs in/.test(pro(demo())),
    '"agent harness" is glossed with names where the step first says it, in both modes');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the harness reader');
{
  const d = demo();
  const r = S.toolReaderContent(d, 'antigravity', { pro: false });
  // v4.6.0 (owner P-2 (d)): with Pro off the reader is typed "agent" (D4:
  // "agent" in Simple, "harness" in Pro); Pro keeps "agent harness".
  // Agents setup (2026-11-30, PROPOSAL §2): the reader's type is "Agent" /
  // "Agent harness", capitalised as the mockup's reader head prints it.
  ok(r.typeLabel === 'Agent' && r.returnFocusTo === 'mem-setup-tool-antigravity', 'Simple: typed "Agent"; focus returns to its row');
  ok(S.toolReaderContent(d, 'antigravity', { pro: true }).typeLabel === 'Agent harness', 'Pro: typed "Agent harness"');
  ok(/id="mem-setup-tool-antigravity"/.test(simple(d)) && /id="mem-setup-tool-antigravity"/.test(pro(d)), '...a row that exists in BOTH modes (focus never falls to <body>)');
  ok(/Skills are short instruction packs a harness loads when a task calls for them/.test(r.bodyHtml)
    && /A skill never updates itself, so an old copy can miss a rule added since\./.test(r.bodyHtml), 'step 2 says what a skill is, and why an old copy matters');
  ok(/Skills are short instruction packs/.test(pro(d)), '...and so does the Pro loud line about the stale skill');
  ok(!/maintainer/i.test(r.bodyHtml) && !/\d{4}-\d{2}-\d{2}/.test(textOf(r.bodyHtml)), 'no maintainer notes and no raw dates in the reader', textOf(r.bodyHtml).match(/.{40}(maintainer|\d{4}-\d{2}-\d{2}).{40}/));
  const cc = S.toolReaderContent(d, 'claude-code', { pro: false }).bodyHtml;
  ok(!/\d{4}-\d{2}-\d{2}T/.test(textOf(cc)) && /Newest save \d+ (?:min|minutes?|s|sec) ago/.test(textOf(cc)), 'a save\'s ISO time reads as its age', textOf(cc).match(/Newest save.{30}/));
  ok(/<details class="mem-fold mem-setup-evfold">/.test(cc) && /<details class="mem-fold mem-setup-evfold" open>/.test(S.toolReaderContent(d, 'claude-code', { pro: true }).bodyHtml),
    '"What The Curator read" is closed with Pro off and open with Pro on — the readers\' one difference');
  // RETIRED BY NAME (Agents setup, decision 3): "a ready harness opens on the
  // same four steps, each with how often it is done". One layout is kept —
  // every reader is the to-do box (none when Ready), "Done on this ‹Mac›" and
  // the evidence — and each settled item now says the ROUTE that carries it
  // (this computer only / project's git), not "once per computer".
  ok(/mem-setup-done"/.test(cc) && /Connected to The Curator/.test(cc) && /data-travels="this-computer"/.test(cc) && /data-travels="project-git"/.test(cc)
    && !/mem-setup-todo/.test(cc), 'a ready harness opens on the same layout: no to-do box, its done items each with their route');
  ok(S.plainEvidenceLine('configured — observed working that way (2026-09-26)') === 'configured — observed working that way', 'plainEvidenceLine: a bare measurement date goes');
  // v4.2.0 fix (e2e DEF-7): no test history at all — what it means here.
  ok(S.plainEvidenceLine('each held their own file on the maintainer\'s Mac on 2026-09-25 (observed, three separate files).')
    === 'can each hold their own file.', 'plainEvidenceLine: "each held their own file on the maintainer\'s Mac (observed…)" becomes what it means: "can each hold their own file"',
  S.plainEvidenceLine('each held their own file on the maintainer\'s Mac on 2026-09-25 (observed, three separate files).'));
  ok(S.plainEvidenceLine('a config on the maintainer\'s Mac on 2026-09-25') === 'a config when The Curator was tested', '…another maintainer line still becomes "when The Curator was tested"');
  ok(S.plainEvidenceLine('user file: ran once (2026-09-26) but its injection was not seen used; the project file\'s was')
    === 'user file: runs, but it is not confirmed that the agent uses what it adds; the project file’s hook is confirmed', 'plainEvidenceLine: the hook test note is said as what it means',
  S.plainEvidenceLine('user file: ran once (2026-09-26) but its injection was not seen used; the project file\'s was'));
  {
    const ag = textOf(S.toolReaderContent(d, 'antigravity', { pro: true }).bodyHtml);
    ok(!/observed|three separate files|not seen used|maintainer|\d{4}-\d{2}-\d{2}/.test(ag), 'Antigravity\'s reader: no maintainer notes, no test dates (DEF-7)', ag.slice(0, 600));
  }
  ok(/^Newest save 2 (?:hr|hours?) ago under/.test(S.plainEvidenceLine('Newest save ' + new Date(Date.now() - 2 * 3600e3).toISOString() + ' under “x”.')), 'plainEvidenceLine: an ISO time becomes its age',
    S.plainEvidenceLine('Newest save ' + new Date(Date.now() - 2 * 3600e3).toISOString() + ' under “x”.'));
  const ro = S.toolReaderContent(d, 'codex', { pro: false }).bodyHtml;
  ok(/data-setup-act="remove-tool" data-tool="codex">Remove from this list</.test(ro), 'Remove is in the reader with Pro off (never Pro-only)');
  ok(/id="mem-setup-gstep-mcp"/.test(ro), 'each step carries the id "Continue setup" scrolls to');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 the hand cursor on what opens something');
{
  const css = readFileSync(join(ROOT, 'src/public/next/views/memory.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel) => (new RegExp('(?:^|})\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'm').exec(css) || [])[1] || '';
  ok(/cursor:\s*pointer/.test(rule('.mem-hr')) && /cursor:\s*pointer/.test(rule('.mem-hr-open')), 'a harness row and its button show the hand');
  ok(/cursor:\s*pointer/.test(rule('.mem-setup-row')), 'a Pro row that opens something shows the hand');
  ok(/background:\s*var\(--mat-row-hover\)/.test(rule('.mem-hr:hover')), '...and lights with the rail\'s overlay (visible in both themes, not --surface-hover)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 Pro on — the Pro-only folds are MARKED, and no outcome is behind one (v4.2.0 fix, e2e DEF-3 / DEF-4)');
{
  const d = demo();
  const h = pro(d, { proDrawnAttr: PRO.proDrawnAttr, openFolds: {} });
  const folds = [...h.matchAll(/<details class="mem-fold" data-mem-fold="([^"]+)"([^>]*)>/g)];
  ok(folds.length === 3 && folds.every((m) => /data-pro-drawn/.test(m[2])), 'all three Setup folds carry the Pro marking (data-pro-drawn)', folds.map((m) => m[0]).join(' | '));
  const at = h.indexOf('2 files here are not on GitHub yet');
  ok(at > 0 && at < h.indexOf('<details'), '"2 files here are not on GitHub yet · Back up now" is ABOVE the first fold with Pro on (never inside the closed Computers fold)', at);
  ok(/data-setup-act="sync"[^>]*>Back up now</.test(h.slice(at, h.indexOf('<details'))), '...with its Back up now');
  const err = pro(repoSet(), { proDrawnAttr: PRO.proDrawnAttr, editRepo: true, repoError: 'That folder is not a git repository.' });
  ok(err.indexOf('That folder is not a git repository.') < err.indexOf('<details'), 'a refusal of the folder field is said above the folds with Pro on');
  ok(!/data-pro-drawn/.test(simple(d, { proDrawnAttr: PRO.proDrawnAttr })), 'Pro off: nothing drawn carries the Pro marking (nothing Pro-drawn is on the simple page)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 the skills step names a FULL folder and where to add them (v4.2.0 fix, e2e A confusions 3 and 4)');
{
  const d = repoSet();
  const oc = { id: 'opencode', label: 'OpenCode', status: 'no-save', saved: { state: 'none', at: null },
    parts: { mcp: { state: 'none', word: 'not found' }, skills: { state: 'none', word: 'not installed' }, block: { state: 'not-checked', word: 'x' }, hooks: { state: 'none', word: '—' } },
    reads: ['AGENTS.md'], skillsTarget: { path: '.agents/skills/', verified: true, roots: [{ base: 'project', display: '.agents/skills' }, { base: 'home', display: '~/.claude/skills' }] } };
  const sk = S.toolGuideSteps(oc, d).steps.find((x) => x.key === 'skills');
  ok(/Unzip both into \.agents\/skills\/ in your project’s top folder \(\s*~\/Projects\/exhibit-site\s*\)/.test(textOf(sk.html)),
    'OpenCode: ".agents/skills/ in your project’s top folder (~/Projects/exhibit-site)" — never a bare relative path', textOf(sk.html));
  ok(/or into ~\/\.claude\/skills for every project/.test(textOf(sk.html)), '...and the home folder it also reads, for every project');
  ok(/^once per project/.test(sk.when) && !/for every project$/.test(sk.when), '...tagged "once per project", not "once per computer, for every project"', sk.when);
  const noRepo = S.toolGuideSteps(oc, demo()).steps.find((x) => x.key === 'skills');
  ok(/in your project’s top folder — one folder/.test(textOf(noRepo.html)), '...with no folder set yet it still says "your project’s top folder"', textOf(noRepo.html));
  const cc = { ...d.tools[0], parts: { ...d.tools[0].parts, skills: { state: 'cant-check', word: 'can’t check here' } },
    skillsTarget: { path: '~/.claude/skills', accountHeld: true, roots: [{ base: 'home', display: '~/.claude/skills' }, { base: 'project', display: '.claude/skills' }] } };
  const cs = S.toolGuideSteps(cc, d).steps.find((x) => x.key === 'skills');
  ok(cs.state === 'cant' && /unzip both into ~\/\.claude\/skills/.test(textOf(cs.html)) && /Claude: Customize → Skills/.test(textOf(cs.html)),
    'Claude Code: WHERE to add them — ~/.claude/skills on this computer, or Claude: Customize → Skills', textOf(cs.html));
  const desk = { ...cc, id: 'claude-desktop', label: 'Claude Desktop', skillsTarget: { path: '~/.claude/skills', accountHeld: true, roots: [] } };
  ok(/upload both in Claude: Customize → Skills/.test(textOf(S.toolGuideSteps(desk, d).steps.find((x) => x.key === 'skills').html)),
    'a harness whose skills live only in the Claude account: upload them in Claude: Customize → Skills');
}
{
  const h = simple(empty());
  const gloss = (h.match(/the app your agent runs in/g) || []).length;
  ok(gloss === 1, 'an empty project says what a harness is ONCE, not twice one line apart (DEF-5)', gloss);
  ok(/class="mem-setup-gloss"/.test(simple(demo())), '...a project with harnesses keeps the gloss beside the picker');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 ONE COUNT — the row, the Pro reader and the guide agree (v4.2.0 fix, audit M2 / DEF-2)');
{
  // Claude Code as the audit measured it: skills held by the Claude account
  // (never checkable), instructions current, nothing to fix.
  const cc = () => {
    const d = repoSet();
    d.toFix = d.toFix.filter((f) => f.tool !== 'claude-code');
    d.tools[0] = { ...d.tools[0], status: 'partly', skillsTarget: { accountHeld: true },
      parts: { ...d.tools[0].parts, skills: { state: 'cant-check', word: 'can’t check here' } } };
    return d;
  };
  const d = cc();
  const m = S.harnessRowModel(d.tools[0], d);
  const reader = S.toolReaderContent(d, 'claude-code', { pro: true }).bodyHtml;
  const guideLeft = (h) => Number((/data-guide-left="(\d+)"/.exec(h) || [])[1]);
  ok(m.status === 'ready' && /skills can’t be checked here/.test(m.lines[0]),
    'Claude Code, skills unchecked: "Ready" only WITH the sub-line "skills can’t be checked here"', JSON.stringify(m));
  ok(/skills can’t be checked here/.test(textOf(rowOf(simple(d), 'claude-code').all)), '...and the sub-line is on the rendered row');
  ok(guideLeft(reader) === 0 && /Nothing left to do on this \w+\./.test(textOf(reader)) && /skills can’t be checked here/.test(textOf(reader)),
    '...and its reader says the same: nothing left to do, skills can’t be checked (never "1 step to do")', textOf(reader).slice(0, 400));
  // Fix round (Agents setup audit M1): the reader's status is the CARD's kind
  // ("Ready"), beside "skills can't be checked here" — the server's own
  // "partly checked" no longer reaches it, so the row, Pro's table and the
  // reader say the same word.
  ok(/data-agent-kind="ready"/.test(reader) && /cur-setup-st-ok">Ready</.test(reader) && !/partly checked/.test(textOf(reader)),
    '...the reader says the row\'s status (Ready) with the sub-line, never the server\'s "partly checked"');
  // Every harness of every arm: the row's number IS the guide's number.
  let checked = 0;
  for (const [name, mk] of [...ARMS, ['Claude Code, skills unchecked', cc]]) {
    const dd = mk();
    for (const t of dd.tools) {
      const rm = S.harnessRowModel(t, dd);
      const g = guideLeft(S.toolGuide(t, dd).html);
      const rowN = rm.status === 'steps' ? Number(rm.word.split(' ')[0])
        : rm.status === 'fix' ? Number(((/(\d+) steps? left in all/.exec(rm.lines.join(' '))) || [0, 0])[1])
          : rm.status === 'ready' ? 0 : null;
      if (rowN === null) continue;
      checked++;
      ok(rowN === g, `${name} — ${t.label}: the row's count (${rowN}) is the guide's count (${g})`, rm.word + ' | ' + rm.lines.join(' / '));
    }
  }
  ok(checked >= 6, `anti-vacuity: ${checked} harness rows compared`);
  // A "can't check" step is never counted as done.
  const t2 = S.guideTally([{ key: 'mcp', state: 'done' }, { key: 'skills', state: 'cant' }, { key: 'block', state: 'todo' }]);
  ok(t2.left.length === 1 && t2.cant.length === 1 && t2.cantWords === 'skills can’t be checked here', 'guideTally: a can’t-check step is neither left nor done, and is named');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-context-setup-modes: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

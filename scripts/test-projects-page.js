/**
 * The Projects page — "Your agents' brain" (phase 2 of the Simple/Pro
 * redesign, 2026-11-27; rebuilt on kit v2 in release 6.1, P6-D0 "agent
 * harness" everywhere). OFFLINE: the REAL model (views/projects/model.js),
 * the REAL markup (views/projects/page.js) — both DOM-free — and the view's
 * own gatherers lifted from views/memory.js, driven in plain Node with the
 * v4.2 setup-check fixture.
 *
 *   §1 the harness rows: the closed status vocabulary from harnessRowModel
 *   §2 the header's one status sentence, from real state only
 *   §3 Now's warnings, every one a kit notice (one with a press is a needs-you item)
 *   §4 the layouts: both modes draw the SAME three tabs (Now · Agent harnesses ·
 *      Starting kit) and the five bands; Pro adds glance figures and the
 *      Rows/Table switch; NO per-block "PRO" marking anywhere (D5)
 *   §5 NEVER-HIDE over the whole page AND its drawers (test-helpers/pro-guard.js
 *      pageParityFaults): every warning Pro shows is said in Simple
 *   §6 THE KIT GUARD: the page's own classes are layout only
 *   §7 the connect checklist (until the first save)
 *   §8 the Starting kit's words, every note, the Agents matrix, Computers
 *   §9 every to-fix line is a needs-you item in BOTH modes, with ONE fix
 *   §R6.1 release 6.1: relayModel, projectRelaySaves, saveScopeVerdict,
 *      gridModel's truth rule, needsItems, harnessListRows, whoResumes, over
 *      the 17 real setup payloads (scripts/fixtures/agents-setup/)
 *
 * Every guard here is proven by mutation (see the contract report).
 */
import * as SNOOZE_RULE from '../src/public/next/shared/needs-snooze-rule.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const S = await import('../src/public/next/views/setup-step.js');
const D = await import('../src/public/next/shared/drawer.js');
const BTN = await import('../src/public/next/shared/button.js');
const F = await import('../src/public/next/shared/format.js');
const V = await import('../src/public/next/shared/verbs.js');
const N = await import('../src/public/next/shared/notice.js');
const DR = await import('../src/public/next/views/projects/doors.js');
/** v4.17.0 (A8): the names the lifted drawers use for their ONE door into Setup. */
const DOOR_ENV = { FIX_IN_SETUP: DR.FIX_IN_SETUP, projectTarget: DR.projectTarget, classOfNeed: DR.classOfNeed, harnessState: M.harnessState, prjHereName: () => null };
// v4.13.0: What they read is P4's mounted tab (views/projects/read-model.js + read-page.js). read-page.js
// imports listbox/markdown, which import app.js: stubbed as test-what-they-read does.
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const RDM = await import('../src/public/next/views/projects/read-model.js');
const RDP = await import('../src/public/next/views/projects/read-page.js');
const MV = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
/** Brace-matched lift of a REAL function from a source; a missing one THROWS. */
function liftSrc(src, name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error('lift: "' + name + '" not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), d = 0;
  for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (!d) { p++; break; } } }
  let i = src.indexOf('{', p); d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (!d) { i++; break; } } }
  return src.slice(start, i);
}
/** LIFT AND RUN memory.js functions; every free name is answered by `env`,
 *  else the real global, else a stub returning ''. */
function liftMem(names, env) {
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
  return new Function('__scope', 'with (__scope) {\n' + names.map((n) => liftSrc(MV, n)).join('\n')
    + '\nreturn { ' + names.join(', ') + ' };\n}')(scope);
}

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
      text: 'studio-mac saved a newer note; it’s waiting in your backup on GitHub.', detail: 'Back up now before you start the agent.',
      fixes: [{ kind: 'sync', label: 'Back up now' }] },
  ],
  addable: [{ id: 'cursor', label: 'Cursor', group: 'known', reads: ['AGENTS.md'], configPaths: ['~/.cursor/mcp.json'] }],
});

const PAYLOADS0 = readdirSync(join(ROOT, 'scripts/fixtures/agents-setup')).filter((f) => f.endsWith('.json')).sort()
  .map((f) => ({ name: f.replace(/\.json$/, ''), data: JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup', f), 'utf8')) }));
const MW0 = { machineWord: 'Mac' };
const read = () => ({
  scopes: [
    { scope: 'checkout', machine: 'mac-a', headline: 'Checkout flow: tests green, payment retry still open', harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus-5-5', bytes: 1843, writtenAt: iso(27 * 60e3) },
    { scope: 'setup', machine: 'studio-mac', headline: 'Project set up; test runner chosen', harness: 'cursor', harnessLabel: 'Cursor', model: 'gpt-5.1', bytes: 912, writtenAt: iso(3 * 86400e3) },
    { scope: 'address', machine: 'mac-a', headline: 'Address step done; cart totals fixed', harness: 'claude-code', harnessLabel: 'Claude Code', model: 'opus-5-5', bytes: 2100, writtenAt: iso(86400e3) },
  ],
  brief: { present: true, text: '# Brief\n\nKeep it small.' },
});
/** The view's own split (memory.js prjSplitNotices, REAL): a warning that asks for a press is a needs-you item. */
const SPLIT = liftMem(['prjSplitNotices'], {}).prjSplitNotices;

// ═══════════════════════════════════════════════════════════════════════════
/** The project's page (v4.23.0: one page, one version) from a real reading, and the panel of agent harnesses. */
const nowOf = (m) => P.projectPage({ title: 'my-app', domain: 'work', project: 'my-app', sentence: 'One sentence.', menuHtml: '', red: [], needs: [], last: { by: 'Claude Code · this Mac · 11:51', text: '## Where things stand\n\nCart and address steps are done.', headline: 'Checkout flow: tests green' }, foot: {}, ...m });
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
  // RETIRED BY NAME (6.1 fix round, S2 — audit 2026-12-01): 'names whom the
  // next agent harness resumes from: harness, age, "this Mac"'
  // (/^The next agent harness resumes from Claude Code’s note, …/) and 'names
  // the ONE harness that needs the owner' (/Antigravity needs one step from
  // you\./). "Resumes" has ONE meaning: an agent harness on a computer where
  // all four checks hold (agentKind's ready) — the same rows as "Who resumes
  // from it" and the grid. A note never resumes; it is the newest note.
  // RETIRED BY NAME (fix round, orchestrator addendum 1 — mockups a, b): 'some
  // ready here: … harness, age, "this Mac"', '…and the ONE that needs the
  // owner won't until one step from you' and 'two that need the owner are
  // named' — the header is ONE line: "‹Harness› resumes from ‹harness›'s
  // note, ‹age›." (its own computer unsaid), then the ◆ count; who needs a
  // step is said by the count, the picks and the rows.
  // Gate final #20: a harness resuming from its OWN note says "its own", never its name twice.
  ok(s === 'Claude Code can continue from its handoff of 27 min ago.', 'some ready here: ONE line — the ready harness can continue from its own newest handoff, its age (this computer unsaid; v4.13.0 m3 words)', s);
  ok(!/won’t until/.test(s), '…and no second sentence about who needs a step', s);
  const none = rows.map((r) => (r.kind === 'ready' ? { ...r, kind: 'needs-you' } : r));
  const sn = M.statusSentence({ read: read(), harnessRows: none, thisNames: new Set(['mac-a']), machineWord: 'Mac' });
  ok(sn === 'The newest handoff is Claude Code’s, 27 min ago. No agent harness on this Mac can continue from it yet.',
    'none ready here: "The newest handoff is …’s" and NO harness is said to continue', sn);
  const nc = M.statusSentence({ read: read(), harnessRows: null, thisNames: new Set(['mac-a']), machineWord: 'Mac' });
  ok(nc === 'The newest handoff is Claude Code’s, 27 min ago.', 'the setup check has not answered: the newest handoff, and no claim about who continues', nc);
  const blank = M.statusSentence({ read: { scopes: [] }, harnessRows: [] });
  // RETIRED BY NAME (fix round, mockup j): 'no save, nothing connected → the
  // blank-slate sentence' and 'no save but an agent harness connected → ask it
  // to save' — before a first save the header says the state ("No save yet.")
  // and the view adds the rail's "N of 3 steps done".
  ok(blank === 'No save yet.', 'no save: "No save yet." (the rail says the steps)', blank);
  const else_ = M.statusSentence({ read: { scopes: [read().scopes[1]] }, harnessRows: rows, thisNames: new Set(['mac-a']), machineWord: 'Mac', machineName: () => 'Studio' });
  ok(/can continue from Cursor’s handoff of 3 days ago, on Studio\./.test(else_), 'a save from another computer names that computer', else_);
  ok(!/\bagents?\b(?! harness)/.test(s.replace(/agent harness(es)?/g, '')), 'the sentence says "agent harness", never a bare "agent" (P6-D0)', s);
  ok(M.statusSentence({ read: null }) === '', 'no read, no sentence (nothing is invented)');
  ok(s.split(/(?<=\.)\s/).length <= 3, 'one short status, never a paragraph', s);
  // ONE MEANING over the 17 real payloads: the sentence says "resume(s)" of
  // EXACTLY the harnesses "Who resumes from it" marks Resumes, and of no other.
  const bad = [];
  for (const { name, data: d } of PAYLOADS0) {
    const rs = M.harnessRows(d, MW0);
    const who = M.whoResumes(d, MW0);
    const sent = M.statusSentence({ read: read(), harnessRows: rs, thisNames: new Set(['mac-a']), machineWord: 'Mac' });
    const said = /^([^.]+?) can continue from /.exec(sent);
    const sayers = said ? said[1].split(/, | and /) : [];
    const ready = who.filter((w) => w.word === 'Can continue').map((w) => w.name);
    if (JSON.stringify(sayers.slice().sort()) !== JSON.stringify(ready.slice().sort())) bad.push(name + ': the sentence says ' + JSON.stringify(sayers) + ' resume, Who resumes says ' + JSON.stringify(ready));
    if (!ready.length && !/can continue from it yet/.test(sent)) bad.push(name + ': none ready, and the sentence does not say so: ' + sent);
  }
  ok(bad.length === 0, 'over every real payload, the sentence says "resume" of exactly the harnesses marked Can continue (one meaning)', bad.join('\n'));
}

section('§3 the Now tab\'s warnings — every one a kit notice');
{
  const all = M.nowNotices({
    readonly: true, staleWrite: true, lastSaveKind: 'trimmed', lastSaveNote: 'nextSteps: truncated to 600 chars (was 812)', saveBy: 'Cursor', project: 'my-app', projectKey: 'work/my-app', saveId: 'work/my-app/main/m1', saveAt: '2026-12-28T20:00:00Z',
    sharedHandoffs: [{ scope: 'main', who: 'Cursor and Claude Code' }],
    elsewhere: { machine: 'studio-mac', scope: 'setup', age: '2 hr ago' },
    unlisted: { reason: '2 directory entries are not addressable by name.' }, truncated: true, sanitised: true,
  });
  const titles = all.map((n) => n.title);
  for (const [want, tone] of [
    ['This is a read-only copy of a Shared Brain.', 'info'],
    ['An agent saved here since you opened this page.', 'attention'],
    ['Cursor’s last handoff lost some words.', 'error'],
    ['Two agents are writing the same handoff.', 'error'],
    ['studio-mac saved after this computer.', 'attention'],
    ['Some state here is on disk but is not being read.', 'attention'],
    ['This handoff is longer than the state budget.', 'attention'],
    ['Protocol-shaped text in this handoff was neutralised on read.', 'info'],
  ]) {
    const n = all.find((x) => x.title === want);
    ok(n && n.tone === tone, '"' + want + '" is a ' + tone + ' notice', JSON.stringify(n));
  }
  // v4.26.0 (picture 9): plain words on the card; the store's own note goes whole to the agent, in the words the press copies.
  const cut = all.find((x) => /lost some words/.test(x.title));
  ok(/^The end of a next step was cut\./.test(cut.line) && /copies/.test(cut.line) && !/truncated|chars/.test(cut.line), '★ the cut handoff: what was cut in plain words, and that the button only copies', cut.line);
  ok(cut.actions.length === 1 && cut.actions[0].label === 'Ask Cursor to save it again' && cut.actions[0].primary === true && cut.actions[0].attrs['data-words'].includes('nextSteps: truncated to 600 chars (was 812)') && /save_working_state/.test(cut.actions[0].attrs['data-words']), '★ one press that gets the words for that agent, the store’s note whole in them', cut.actions[0]);
  ok(cut.ok.matter === 'handoff-cut' && cut.ok.says === '2026-12-28T20:00:00Z', 'its OK is for this very save');
  ok(M.lostWords(['decisions: 2 item(s) omitted over the state size budget', 'nextSteps: truncated to 600 chars (was 812)', 'x']) === 'Some decisions were left out. The end of a next step was cut.' && M.lostWords([]) === 'Part of it was cut or left out.', 'several, and none that names a part');
  ok(all.find((x) => /Two agents/.test(x.title)).later.key.startsWith('clash:'), 'two agents over one handoff: only Not now, never OK');
  ok(all.every((n) => n.title.split(/\s+/).length <= 12), 'every title is at most 12 words', titles.join(' | '));
  ok(all.find((x) => x.title === 'An agent saved here since you opened this page.').actions[0].attrs['data-prj-act'] === 'reload', 'the stale notice offers Reload');
  ok(all.find((x) => x.title.endsWith('saved after this computer.')).actions[0].attrs['data-setup-act'] === 'sync', 'the newer-elsewhere notice offers Back up now');
  ok(M.nowNotices({}).length === 0, 'nothing to say → no notice');
  // Quiet cut notice: clipped saves (recheck-only or headline-only) show NO card at all.
  const recheckNew = 'recheck: omitted the command of 1 observation(s), longer than 600 characters: “84 suites green” (712 characters). A cut command cannot be run, so it was left out whole — send a shorter command on your next save';
  const recheckOld = 'observations: truncated the recheck of 2 observation(s) to 200 chars';
  const hlClip = 'headline: truncated to 200 chars (was 244)';
  ok(M.nowNotices({ lastSaveKind: 'clipped', lastSaveNotes: [recheckNew] }).length === 0, 'no card for a recheck-only clipped save');
  ok(M.nowNotices({ lastSaveKind: 'clipped', lastSaveNotes: [hlClip] }).length === 0, 'no card for a headline-only clipped save');
  ok(M.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: [recheckOld] }).length === 0, 'no red card for a legacy old-shape recheck-only save');
  // Red card stays for a nextSteps loss and never quotes the recheck note.
  const redMixed = M.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: [recheckNew, 'nextSteps: 1 item(s) omitted over the state size budget'] });
  ok(redMixed.length === 1 && redMixed[0].tone === 'error'
    && /next steps/.test(redMixed[0].line) && !/check command|recheck/.test(redMixed[0].line),
    'red card stays for nextSteps loss and does not quote the recheck note', JSON.stringify(redMixed));
  // Receipt card with a recheck note must not say "The summary or a label was also shortened".
  const recCard = M.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: ['foundationsRead: dropped 1 entry', recheckNew] });
  ok(recCard.length === 1 && !/summary or a label was also shortened/.test(recCard[0].line),
    'receipt card with a recheck note does not say a summary or label was shortened', JSON.stringify(recCard));
  // savedNotedLine: plain sentences (no raw note text) for clipped in Simple AND Pro; '' for trimmed.
  ok(M.savedNotedLine('clipped', [recheckNew], false) === 'One check command was too long and was left out. The handoff itself is whole.',
    'savedNotedLine (Simple): new-shape recheck (1)', M.savedNotedLine('clipped', [recheckNew], false));
  ok(M.savedNotedLine('clipped', [recheckNew.replace('1 observation(s)', '3 observation(s)')], true) === '3 check commands were too long and were left out. The handoff itself is whole.',
    'savedNotedLine (Pro): new-shape recheck (3)');
  ok(M.savedNotedLine('clipped', [recheckOld], false) === '2 check commands were cut short in this save. The handoff itself is whole.',
    'savedNotedLine (Simple): old-shape recheck (2)', M.savedNotedLine('clipped', [recheckOld], false));
  ok(M.savedNotedLine('clipped', [hlClip], false) === 'The summary or a label was shortened. Nothing in the handoff was lost.',
    'savedNotedLine (Simple): label-only');
  const bothLine = M.savedNotedLine('clipped', [recheckNew, hlClip], true);
  ok(/One check command was too long and was left out\./.test(bothLine)
    && /The summary or a label was shortened\./.test(bothLine)
    && (bothLine.match(/whole|Nothing in the handoff was lost/g) || []).length === 1
    && !bothLine.includes('recheck:') && !bothLine.includes('headline:'),
    'savedNotedLine: both recheck and label, without saying nothing lost twice and no raw note', bothLine);
  ok(M.savedNotedLine('trimmed', ['nextSteps: 1 item(s) omitted over the state size budget'], true) === '',
    'savedNotedLine stays empty under trimmed');
  // journalNotes: true label for recheck notes with or without kind.
  ok(M.journalNotes([recheckNew], 'clipped').startsWith('A check command or a label did not fit (the handoff itself is whole): '),
    'journalNotes with kind clipped names check command when recheck note is present', M.journalNotes([recheckNew], 'clipped'));
  ok(!/Some content was dropped or truncated/.test(M.journalNotes([recheckNew]))
    && !/Some content was dropped or truncated/.test(M.journalNotes([recheckOld]))
    && !/Some content was dropped or truncated/.test(M.journalNotes([hlClip])),
    'journalNotes without kind does not claim content was dropped for recheck/label-only notes');
  // A larger handoff replaced in a save that also cut a label or command still shows its card.
  const overNote = 'handoff: this save overwrote a larger saved handoff (replace: true)';
  for (const [cut, what] of [[hlClip, 'label'], [recheckNew, 'command']]) {
    const c = M.nowNotices({ lastSaveKind: 'clipped', lastSaveNote: cut, lastSaveNotes: [cut, overNote] });
    ok(c.length === 1 && c[0].title === 'The last save replaced a larger handoff.' && c[0].tone === 'info' && c[0].line.includes(overNote),
      'replaced card shows when a ' + what + ' was cut too', JSON.stringify(c));
  }
  ok(M.savedNotedLine('clipped', ['recheck: omitted the command of 2 observation(s), the handoff being over its size budget: “a”, “b”'], false)
    === '2 check commands were left out because the handoff was full. The handoff itself is whole.', 'savedNotedLine: commands left out for room');
  ok(M.savedNotedLine('clipped', ['recheck: omitted the command of 1 observation(s), it was not text: “a”. Send the command as one text on your next save'], false)
    === 'One check command was left out because the agent did not send it as text. The handoff itself is whole.', 'savedNotedLine: a command that was no text');
  // The user guide's notice table: its last row still belongs to it (after a paragraph it would print as raw text).
  const guide = readFileSync(join(ROOT, 'docs/user-guide.md'), 'utf8').split('\n');
  const last = guide.findIndex((l) => l.startsWith('| **This is a read-only copy of a Shared Brain.**'));
  ok(last > 0 && guide[last - 1].startsWith('| **'), 'user guide: the last row of the notice table is not cut off from it', guide[last - 1]);
  // Rendered, every one is a kit notice (role status/alert)…
  const html = nowOf({ notices: all });
  ok((html.match(/class="kit-notice /g) || []).length === all.length - 1 && (html.match(/class="kit-said"/g) || []).length === 1, 'each warning renders as ONE kit notice; a handoff cut only on screen is one quiet line', (html.match(/class="kit-notice /g) || []).length);
  ok(/role="alert"/.test(html) && /role="status"/.test(html), 'errors are role=alert, the rest role=status');
  // …and release 6.1 (P6-V6): the view (memory.js prjSplitNotices, REAL)
  // turns a warning that asks for a PRESS into a needs-you item with that ONE
  // fix; one that asks for nothing stays a notice, never amber.
  const split = SPLIT(all, 'now:');
  ok(split.needs.length + split.rest.length === all.length, 'every warning is kept: a needs-you item or a notice, never dropped', split.needs.length + '+' + split.rest.length);
  ok(split.needs.every((n) => n.fix && n.fix.label && n.fix.attrs) && split.needs.some((n) => n.fix.attrs['data-prj-act'] === 'reload'),
    'the stale-write warning (it asks for Reload) is a needs-you item whose ONE fix is Reload', JSON.stringify(split.needs.map((n) => n.fix)));
  ok(split.rest.every((n) => n.tone !== 'attention'), 'a warning with no press is a notice in a neutral tone (amber is needs-you only)', split.rest.map((n) => n.tone).join());
  ok(split.rest.some((n) => n.tone === 'error'), 'CONTROL: an error stays an error (red), it is not softened');
}

// ── the page in both modes, from ONE set of models ────────────────────────
// Release 6.1: every model is gathered the way views/memory.js gathers it
// (prjNowModel / prjAgentsModel / prjKitModel / prjNeeds / prjGlance), from
// the REAL model functions; the view's own gatherers that hold a decision
// (prjSplitNotices, prjKitNeeds, harnessDrawer, instructionsDrawer) are
// LIFTED from memory.js and run.
const MW = { machineWord: 'Mac' };
const NOW_WARNINGS = () => M.nowNotices({ staleWrite: true, lastSaveKind: 'replaced', truncated: true });
const agentsModel = (pro, view, data0) => {
  const data = data0 || demo();
  const rest = [];
  M.needsItems(data, { pro, machineWord: 'Mac', rest });
  const files = M.instructionFiles(data);
  return {
    pro, machineWord: 'Mac', state: 'ok', grid: M.harnessGrid(data, { ...MW, pro }),
    files: files.map((f) => ({ name: f.name, kind: f.kind, word: f.word })), filesNeed: files.some((f) => f.kind === 'needs-you'),
    // v4.21.0 (owner H4): the skills folders are on the tab in BOTH layouts, as memory.js builds them.
    skills: M.skillsFolders(data),
    notices: rest.map((n) => ({ ...n, tone: 'info' })), unsynced: 2,
    checkedWords: 'checked just now',
  };
};
/** What they read's needs-you items, from the REAL prjKitNeeds (memory.js). */
const KIT_NEEDS = (ss, budgetSentence, settings) => liftMem(['prjKitNeeds'], {
  state: { detail: null, ctxSettings: settings || null }, foundationsFacts: () => ({ docs: [], sources: [] }), isPro: () => false,
  foundationsBudgetWarning: () => budgetSentence || '', sessionStartFor: () => (ss ? { data: ss } : null), rdPictureModel: RDM.pictureModel,
}).prjKitNeeds({ readonly: false });
const kitNeedsFixture = () => KIT_NEEDS(null, 'The always-read documents are 70 KB of a 64 KB budget.');
/** The page's needs-you items, as prjNeeds gathers them. */
function needsOf(pro, data0) {
  return M.needsItems(data0 || demo(), { pro, machineWord: 'Mac',
    extra: SPLIT(NOW_WARNINGS(), 'now:').needs.concat(kitNeedsFixture()) });
}
const whole = (pro, tab, o = {}) => {
  const data = o.data || demo();
  if (tab === 'agents') return o.panelHtml !== undefined ? o.panelHtml : P.agentsPanel(agentsModel(pro, null, data));
  return nowOf({ notices: SPLIT(NOW_WARNINGS(), 'now:').rest, needs: o.needs !== undefined ? o.needs : needsOf(false, data),
    sentence: M.statusSentence({ read: read(), harnessRows: M.harnessRows(data, MW), thisNames: M.thisComputerNames(data), machineWord: 'Mac' }) });
};
/** One agent harness's drawer, from the REAL harnessDrawer (memory.js). */
const harnessDrawerOf = (pro, toolId, data0) => {
  const data = data0 || demo();
  const api = liftMem(['harnessDrawer'], { backBtn: () => [], cachedCatalogue: () => null, loadCatalogue: () => Promise.resolve(null),
    setupFor: () => ({ data }), thisMachine: () => 'Mac', isPro: () => pro, state: {},
    harnessDrawerModel: M.harnessDrawerModel, harnessListRows: M.harnessListRows,
    toolReaderContent: S.toolReaderContent, prjCapture: () => null, fmtAge: F.fmtAge, fmtCount: F.fmtCount,
    hooksWordOf: S.hooksWord, effectiveFileOf: S.effectiveFile, harnessDrawerBody: P.harnessDrawerBody,
    drawerContent: D.drawerContent, kitInfoTip: BTN.infoTip, escapeHtml: (x) => String(x), ...DOOR_ENV,
  });
  return api.harnessDrawer(toolId);
};
const instructionsDrawerOf = (data0, pro = false) => {
  const data = data0 || demo();
  return liftMem(['instructionsDrawer'], { setupFor: () => ({ data }), thisMachine: () => 'Mac', isPro: () => pro, instructionFiles: M.instructionFiles,
    fmtCount: F.fmtCount, instructionsDrawerBody: P.instructionsDrawerBody, drawerContent: D.drawerContent, kitInfoTip: BTN.infoTip, ...DOOR_ENV }).instructionsDrawer();
};


section('§6 THE KIT GUARD — the page\'s own classes are layout only');
{
  const dir = join(ROOT, 'src/public/next/views/projects');
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  ok(files.includes('page.js') && files.includes('model.js') && files.includes('projects.css'), 'the three modules exist', files);
  // A segment of the class names a kit part (…-row, …-note, …-table…). A
  // segment, not a substring: "prj-eyebrow" is not a row.
  const FORBIDDEN = /^prj-(?:[a-z0-9]+-)*(row|chip|pill|badge|tag|note|notice|warn|alert|table|cell|th|td|fold|summary|details|status|dot)(-|$)/;
  const own = new Set();
  for (const f of files) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/\bprj-[a-z0-9-]+/g)) own.add(m[0]);
  }
  const bad = [...own].filter((c) => FORBIDDEN.test(c));
  ok(bad.length === 0, 'no prj- class names a row, chip, notice, table, fold or status (' + own.size + ' classes checked)', bad.join(', '));
  ok(FORBIDDEN.test('prj-handoff-note') && FORBIDDEN.test('prj-agent-row') && !FORBIDDEN.test('prj-eyebrow'), 'CONTROL: the rule reads whole segments');
  // page.js may draw only: the kit's classes (from the kit's own calls), the
  // buttons, its own prj- layout set, visually-hidden.
  const page = readFileSync(join(dir, 'page.js'), 'utf8');
  const literalClasses = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split("'")[0].split(/\s+/))
    .filter((c) => /^[a-z][a-z0-9-]*$/.test(c));
  // `kit-mk-word` once: the reserved Checking… place re-dresses the kit
  // marker's own word span as a CSS-drawn placeholder (G4, fix round p7).
  const allowed = (c) => /^prj-/.test(c) || /^btn(-|$)/.test(c) || c === 'visually-hidden' || c === 'is-done' || c === 'is-current' || c === 'is-one' || c === 'kit-mk-word'
    // `kit-mk-spin` is the class the hidden place REMOVES (audit M3, fix round B), never one it draws.
    || c === 'kit-mk-spin'
    || c === 'rd-slot' // the one slot read-wire.js fills
    || /^lv-/.test(c);   // the control panel's layout (panel.css, v4.20.0)
  const stray = [...new Set(literalClasses.filter((c) => !allowed(c)))];
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts — the drawer\'s sections and facts included — come from the kit\'s calls)', stray.join(', '));
  ok(!/\bmem-[a-z]/.test(page.replace(/'mem-ws-active'|mem-setup-tool-/g, '')), 'page.js draws no mem-* class (the old page\'s)');
  const css = readFileSync(join(dir, 'projects.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|mem)-/m.test(css), 'projects.css restyles no kit- or mem- class');
  // v4.25.0: the page stopped at 900 px of its own (v4.23.0 to v4.24.1). The shell's column is the one rule; e2e-all-projects.mjs measures it.
  const pageWidths = files.filter((f) => f.endsWith('.css')).flatMap((f) => [...readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]).filter((m) => /\.prj-(page|stack)\s*(,|$)/.test(m[1].trim()) && /(^|[;\s])(max-)?(width|inline-size)\s*:/.test(m[2]));
  ok(!pageWidths.length, "a project's page has no width of its own: the shell's column is the one rule", pageWidths.map((m) => m[0].trim()));
  // The rendered page, both modes: every class is kit / prj / button / listbox / known shared.
  // The harness drawer's "Every step, in full" fold is today's setup reader,
  // reused as an EMBEDDED FLOW (its own suite: test-next-setup-step); it is
  // left out of the census, and only it.
  const stripSteps = (h) => h.replace(/<details class="cur-fold prj-drawer-steps"[\s\S]*$/m, '');
  const rendered = stripSteps([whole(false, 'now'), whole(false, 'agents'), D.drawerMarkup(instructionsDrawerOf()), ...demo().tools.map((t) => D.drawerMarkup(harnessDrawerOf(true, t.id)))].join('\n'));
  // xp-: the explainer's own panel (shared/explainer.js); cur-fold: the kit's one fold (shared/section.js).
  // rd-: v4.13.0, What they read's own layout set (views/projects/read.css, P4), held to the same rule as prj- below.
  const KNOWN = /^(kit-|prj-|rd-|rd$|btn|visually-hidden$|is-|tx-|xp$|xp-|cur-sb-dot$|cur-ov|cur-fold|lb|kit$)/;
  ok(!/(^|[\s,}])\.(?:kit|mem)-/m.test(readFileSync(join(dir, 'read.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'read.css restyles no kit- or mem- class');
  const classes = [...new Set([...rendered.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = classes.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page and its drawers use only kit, prj- layout, button and listbox classes (' + classes.length + ' checked)', odd.join(', '));
}

section('§7 the connect checklist — until the first save');
{
  const none = M.connectChecklist({ harnessRows: [], setup: { tools: [] } });
  ok(none.length === 4 && none[0].done && !none[1].done && !none[2].done && !none[3].done, 'a new project: created ✓, the other three to do');
  ok(none[1].action && none[1].action.attrs['data-prj-act'] === 'connect', 'step 2 offers Connect (the one flow)');
  ok(none[2].action && none[2].action.attrs['data-setup-act'] === 'copy-block', 'step 3 offers the one paste (Copy agent instructions)');
  ok(/save where we are/.test(none[3].title), 'step 4 says what to say to the agent harness', none[3].title);
  const data = demo();
  const after = M.connectChecklist({ harnessRows: M.harnessRows(data), setup: data });
  ok(after[1].done && after[2].done && !after[1].action, 'with an agent harness connected and told, steps 2 and 3 are done');
  // RETIRED BY NAME (round 3, mockups j / j2): 'rendered as one card of
  // rows, one per step, each with its marker', 'each step says Done or Not
  // yet in words', 'until the first save, the checklist stands where the note
  // will be' and 'the glance draws the same steps as the steps rail' — the
  // first visit is ONE connected steps rail (a to-do, P7-15) with the pending
  // step's ONE button, and the note's slot says "No note yet".
  const rail = { steps: none.filter((x) => !x.pre).map((x, i) => ({ label: x.title, state: x.done ? 'done' : i === 0 ? 'now' : 'todo' })),
    actions: [{ label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } }] };
  const html = nowOf({ rail, last: null });
  ok(/data-viz="steps"/.test(html) && (html.match(/kit-steps-item/g) || []).length === 3, 'the first visit: one steps rail, three steps', (html.match(/kit-steps-item/g) || []).length);
  ok(/: you are here/.test(words(html)) && /: to do/.test(words(html)), 'each step says its state in words (never colour alone)');
  ok(!/The last handoff/.test(words(html)), 'no handoff is shown, and none is promised: the steps say what comes');
  ok((html.match(/class="btn btn-primary/g) || []).length === 1 && /Copy the instructions/.test(words(html)), 'ONE primary: the pending step’s own button (P7-10)');
}

section('§8 the Starting kit\'s words, History, the Agents matrix, Computers');
{
  // Retired v4.13.0 (What they read → read-wire.js): M.documentsMeta, deleted; the Documents row's words are read-model.js rowsModel's (test-what-they-read §2).
  ok(JSON.stringify(M.START_WORDS) === JSON.stringify({ 'read-first': 'Always read', 'on-request': 'When needed', 'not-at-start': 'Hidden' }), 'the on-disk values map to the three words');
  ok(JSON.stringify(RDM.START_WORDS) === JSON.stringify(M.START_WORDS), 'What they read draws the same three words (read-model.js START_WORDS)');
  // Retired v4.13.0 (What they read → read-wire.js): M.briefMeta and M.kitBudgetFigure, deleted; the Brief row and the picture are read-model.js's (test-what-they-read §1, §2).
  ok(RDM.pictureModel({ ss: { meter: { layers: [] } } }) === null, 'no measurement, no picture (nothing invented)');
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
  // RETIRED BY NAME (release 6.1): 'All computers / This Mac replace "Per
  // harness"; every row names its computer'. "All computers / This Mac" is
  // retired in turn: Pro's Table view is ONE table over ALL computers. The
  // guarantee — a computer on every row, never this Mac's checks beside
  // another computer's save — re-pointed at that table:
  ok(M.agentMatrixPerHarness === undefined && mx.every((r) => r.computer), '"Per harness" stays gone; every matrix row names its computer');
  // RETIRED BY NAME (round 3, P7-7): 'Pro\'s Table view: one row per agent
  // harness per computer, ALL computers in one table' — Pro\'s table is the
  // steps table, where another computer is a COLUMN (its last save there).
  // v4.23.0: ONE drawing, the grid. This computer's checks and what a save on another computer proves stand in their own columns.
  const st = P.agentsPanel(agentsModel(true));
  const g1 = M.harnessGrid(demo(), { ...MW, pro: true });
  const slots = [...st.matchAll(/<div class="prj-grid-slot"[^>]*data-col="([^"]+)"[^>]*>(<span class="prj-grid-cn">)?/g)];
  ok(g1.computers.length === 2 && (st.match(/<div class="prj-grid-tr[^"]*" role="row" data-harness=/g) || []).length === g1.rows.length && slots.length === 2 * g1.rows.length && !/>studio-mac</.test(st),
    'the panel: one row per agent harness, one column per computer, never a raw host part', slots.length);
  // Below 640 px the column heads go, so every cell names its computer.
  ok(slots.every((x) => x[2]) && /@container \(max-width: 640px\) \{[^@]*\.prj-grid-head \{ display: none; \}/.test(readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8')), '★ in a narrow panel every cell names its computer (the heads are gone)');
  ok(/get_project_context/.test(M.continuePrompt('work', 'my-app')) && /"my-app"/.test(M.continuePrompt('work', 'my-app')), 'the "continue" prompt names the project and the tool to load it');
  ok(M.buttonSpecs('<button type="button" class="btn" data-setup-act="sync" data-x="a&amp;b">Back up now</button><a href="/z">no</a>')[0].attrs['data-x'] === 'a&b', 'button specs keep a fix\'s own data attributes, decoded once');
}

section('§9 every to-fix line is a needs-you item in BOTH modes, with ONE fix');
{
  const data = demo();
  const n = M.toFixNotices(data);
  ok(n.length === data.toFix.length, 'one notice per to-fix line', n.length);
  ok(n[0].title.startsWith('Antigravity’s my-curator skill is older') && n[0].tool === 'antigravity', 'a harness\'s line is titled in its own words');
  ok(M.toFixNotices(data, true)[0].actions.some((a) => a.attrs['data-setup-act'] === 'tool-open' && a.attrs['data-tool'] === 'antigravity'), 'Pro: a harness\'s line opens that harness\'s steps');
  ok(n[0].actions.length === 0 && /checklist, on the “[^”]+” line\.$/.test(n[0].line), 'Simple: it points to the agent\'s checklist line instead (its card has Details ›) — no second press', JSON.stringify(n[0]));
  ok(n[1].actions[0].label === 'Back up now' && n[1].actions[0].attrs['data-setup-act'] === 'sync', 'the newer-on-GitHub line offers Back up now');
  ok(n.every((x) => x.actions.length <= 2), 'at most two actions each (the notice cap)');
  // RETIRED BY NAME (round 3, P7-3): '<mode> <tab>: every to-fix line is in
  // the needs-you band, in full', '…each needs-you item carries exactly ONE
  // fix' and '…every needs-you fix appears exactly once for its problem (in
  // the band, never again on the tab)' for EVERY tab — the needs-you items
  // have ONE home, the top of Next session; the other tabs show them only as
  // state. Re-pinned per view: Next session holds each item in full with ONE
  // fix, once; the other tabs never repeat a fix (the instructions line's
  // Copy the instructions is the named exception).
  for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    const now = whole(pro, 'now');
    const home = (/<section class="kit-home-needs"[\s\S]*?<\/section>/.exec(now) || [''])[0];
    ok(data.toFix.every((f) => M.noticeTitle(M.plainText(f.text)).every((part) => !part || words(home).includes(part))), mode + ' Next session: every to-fix line is in "Before your next session", in full (title and line)', words(home).slice(0, 300));
    const items = home.split('<li class="kit-home-need"').slice(1);
    ok(items.length > 0 && items.every((it) => (it.replace(/<button type="button" class="kit-home-need-open"[^>]*>/g, '').match(/<(button|a)\b/g) || []).length === 1), mode + ' Next session: each needs-you item carries exactly ONE fix (and its ›)', items.map((it) => (it.match(/<(button|a)\b/g) || []).length).join());
    const sig = (attrs) => Object.entries(attrs).map(([k, v]) => k + '="' + String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"');
    const countIn = (html, n) => (html.match(/<button\b[^>]*>/g) || []).filter((b) => sig(n.fix.attrs).every((x) => b.includes(x))).length;
    const twice = needsOf(pro).filter((n) => countIn(now, n) !== 1);
    ok(twice.length === 0, mode + ' Next session: every needs-you fix appears exactly ONCE in this view', twice.map((n) => n.fix.label).join(' | '));
    for (const tab of ['agents']) {
      const h = whole(pro, tab);
      // Back up now is shared by two DIFFERENT problems (newer saves on GitHub; files only here): not a repeat.
      const again = needsOf(pro).filter((n) => n.fix.attrs['data-setup-act'] !== 'copy-block' && n.fix.attrs['data-setup-act'] !== 'sync' && countIn(h, n) > 0);
      ok(!/kit-home-needs/.test(h) && again.length === 0, mode + ' ' + tab + ': no needs-you row and no needs-you fix repeated (state only)', again.map((n) => n.fix.label).join(' | '));
    }
    const html = P.agentsPanel(agentsModel(pro));
    // RETIRED BY NAME (v4.12.0 integration, screen note C3): 'Orchestrator
    // addendum 2: "2 files are only on this computer" is one quiet line with
    // Back up now' — Backup says it once; Projects says no Backup fact.
    ok(!/only on this computer/.test(words(html)) && !/data-setup-act="sync"/.test(html) && !/What does not travel/.test(words(html)), mode + ': no Backup fact on the page (files only here are said on Backup); no travel paragraph');
  }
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
  ok(r2.fetch && r2.fetch.machine === 'studio-mac', "another computer's pair becoming newest is fetched by its own computer");
  // The fetched read is kept and drawn; a later save to that pair refreshes it while the old stays on screen.
  const got = { scope: 'session-new', machine: 'mac-a', current: { present: true, text: 'NEW' } };
  const kept = { key: K, d: got, sig: r1.fetch.sig };
  const r3 = M.nowCardRead({ newest: fresh, open: openOlder, kept, key: K });
  ok(r3.detail === got && r3.fetch === null, 'once fetched it is drawn and not fetched again');
  const fresh2 = { ...fresh, writtenAt: iso(10), headline: 'NEW SAVE TWO' };
  const r4 = M.nowCardRead({ newest: fresh2, open: openOlder, kept, key: K });
  ok(r4.detail === got && r4.fetch && r4.fetch.sig !== kept.sig, 'a later save to the newest pair: the old read stays drawn while the newer one is fetched');
  // Fix round p7 (e2e R4): the OPEN pair saves again. The open read is never
  // refreshed by a revalidation, so the card must fetch the newer save.
  const again = { ...older, writtenAt: iso(5), headline: 'SAME PAIR, SAVED AGAIN' };
  const r6 = M.nowCardRead({ newest: again, open: openOlder, kept: r0.keep, key: K });
  ok(r6.detail === openOlder && r6.fetch && r6.fetch.scope === 'claude-code' && r6.fetch.sig !== r0.keep.sig,
    'the open pair saves again: its old read stays drawn while the newer save is FETCHED (never stuck on the old note)', JSON.stringify(r6.fetch));
  const gotAgain = { scope: 'claude-code', machine: 'mac-a', current: { present: true, text: 'NEWER' } };
  const r7 = M.nowCardRead({ newest: again, open: openOlder, kept: { key: K, d: gotAgain, sig: r6.fetch.sig }, key: K });
  ok(r7.detail === gotAgain && r7.fetch === null, '…and once fetched, the newer read is drawn over the open one');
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
    message: SC.FIX.message('Please mark this folder as The Curator project d/p.'),
  };
  ok(Object.keys(SC.FIX).every((k) => k in made), 'CONTROL: this list covers every FIX.* constructor the server has', Object.keys(SC.FIX).filter((k) => !(k in made)));
  const mv = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const handled = (act) => new RegExp("act === '" + act + "'").test(mv);
  const DRS13 = await import('../src/public/next/views/projects/doors.js');
  for (const [k, fx] of Object.entries(made)) {
    const spec = M.fixSpec(fx, { id: 'codex' }, { path: '/Users/x/proj' });
    ok(spec && spec.label && spec.attrs && spec.attrs['data-setup-act'], 'FIX.' + k + ' (' + fx.kind + ') → an action: ' + (spec && spec.label), JSON.stringify(spec));
    // The page offers a fix through needFix (doors.js): a door into Setup, or a press this view answers. Never a press nobody hears.
    for (const cls of [null, 'connect', 'folder']) {
      const at = DRS13.needFix({ id: 'x', reason: 'r', detail: 'd', fix: spec }, 'd', 'p', cls).attrs;
      ok(!!at['data-setup-door'] || handled(at['data-setup-act']), '...as a need (' + cls + ') it opens Setup or is a press the view answers', JSON.stringify(at));
    }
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

// §14 audit M5 ('every press on the connect flow's plan and result cards is handled'):
// RETIRED BY NAME (v4.17.0, A8) with the page's own connect drawer — Setup's connect
// flow owns the plan and its results (views/setup/flows/connect.js, test-setup-flows.js).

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
  // 3–4. Retired v4.13.0 (What they read → read-wire.js): sessionNoticesHtml (the cost line + Set a reading budget, Index only's "handed none",
  // the read-first set over the budget) and page.js's sessionNoticesHtml flow, deleted. P4 says the over-budget case as the tab's notice
  // (test-what-they-read §6); the Index-only-with-Always-read sentence has no P4 equivalent (reported to the integrator).
  // 5. The journal's notes never claim a loss that did not happen.
  const norm = M.journalNotes(['observations[0].at: filled with the save time']);
  ok(/stored in full/.test(norm) && !/dropped|omitted|truncated|rejected|discarded|lost/i.test(norm.replace(/observations\[0\]\.at: filled with the save time/, '')), 'a normalisation is labelled as one — no loss word in the label');
  ok(/^Some content was dropped or truncated: /.test(M.journalNotes(['nextSteps: 3 item(s) omitted over the state size budget'])), 'a real loss says so');
  ok(/^This save replaced a larger handoff: /.test(M.journalNotes(['replace: deliberately overwrote a larger handoff'])), 'a deliberate replace says so, and is not called a loss');
  ok(M.journalNotes([]) === '' && M.journalNotes(undefined) === '', 'a save with no notes says nothing');
  // RETIRED v4.13.0 (P3): "the journal table (the History drawer) shows each
  // save's notes" — the History drawer (prjHistoryDrawerModel) is replaced by
  // Every save over CONTRACT §1.9's saves, whose shape carries no per-save
  // notes; the LATEST save's loss is still said on the Handoffs tab
  // (nowNotices lastSaveKind, §3). Reported to the integrator as a gap.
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
      'let renderedSignature = null;\nlet prjDrawerOpen = null;\n' + lift(mv, 'render') + '\nreturn render;')(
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
  for (const fn of ['loadCapture', 'patchSessionStart', 'loadDomainList', 'refreshIndex', 'maybeLoadNewest']) {
    ok(/render\(token, 'idle'\)/.test(lift(mv, fn)) && !/render\(token\);/.test(lift(mv, fn)), fn + ' paints as a BACKGROUND paint (render(token, \'idle\'))');
  }
  // ── re-audit 2 item 1: a paint a PRESS asked for is NEVER deferred ──
  // patchSetup is reached from presses (Use, a refusal under the field, Add,
  // Check again, Back up now) AND from the background check. Driven for real:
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
        'let renderedSignature = null;\nlet prjDrawerOpen = null;\n' + lift(mv, 'render') + '\nreturn render;')(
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
      ['loadSetup', /patchSetup\(token, pressed\);[\s\S]*patchSetup\(token, pressed\);/],
      ['maybeLoadSetup', /loadSetup\(domain, project, token, pressed\)/],
    ]) ok(re.test(lift(mv, fn)), fn + ': a press\'s paint is marked pressed', lift(mv, fn).slice(0, 200));
    const bs = lift(mv, 'bindSetup');
    ok(!/patchSetup\(token\)/.test(bs) && /openRepoPrompt\(\)/.test(bs), 'bindSetup: no press is painted as a background reading');
    // RETIRED BY NAME (audit m5): openRepoPrompt painted the field on the Agent harnesses tab with patchSetup(token, true).
    // RETIRED BY NAME (v4.17.0, A8): the page's own folder drawer (shared/folder-drawer.js). "Set the folder…"
    // opens Setup's folder flow for this project through the ONE door — EXECUTED here.
    {
      const doors = [];
      const orp = new Function('state', 'openSetupAt', 'document', lift(mv, 'openRepoPrompt') + '\nreturn openRepoPrompt;')(
        { activeDomain: 'projects', activeProject: 'ott', tab: 'kit' }, (t) => doors.push(t), { activeElement: { id: 'prj-fix-folder' } });
      orp();
      ok(doors.length === 1 && doors[0].flow === 'folder' && doors[0].section === 'agents-brain' && doors[0].item === 'project:projects/ott'
        && doors[0].args.domain === 'projects' && doors[0].args.project === 'ott' && doors[0].from === 'prj-fix-folder',
        'v4.17.0: Set the folder… opens Setup\'s folder flow for THIS project (focus returns to the press); no page drawer, no tab jump', doors);
      ok(!/folder-drawer\.js|folderDrawerContent|openReader\(/.test(lift(mv, 'openRepoPrompt')) && !/folder-drawer\.js/.test(mv), '…and Agents\' brain no longer imports the retired folder drawer');
    }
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
  ok(ss.focused.length === 1, 'Back up now: the same');
  const lb = focusRig({ id: 'mem-budget-lb', __sel: '#mem-budget-lb' });
  ok(lb.focused.length === 1, 'a picker (by its id): the same');
  const ad = focusRig({ 'data-prj-act': 'knowledge-add', __sel: '[data-prj-act="knowledge-add"]' });
  ok(ad.focused.length === 1, 'Add a domain (data-prj-act): the same');
  // Retired v4.13.0 (What they read → read-wire.js): saveBrief's focus landing (memory.js), deleted; the brief is saved in read-wire's editor drawer.
  ok(!/#mem-fold-(streams|journal|foundations)'/.test(mv.slice(mv.indexOf('const FOCUS_FALLBACK'), mv.indexOf('};', mv.indexOf('const FOCUS_FALLBACK')))),
    'no focus fallback names a fold the five-step page took with it');
  // ── e2e M5/M6, m9, m14: one honest connect flow ──
  // v4.17.0 (A8): RETIRED BY NAME the page's own connect drawer (connectFlowHtml,
  // connectModel, connectChoose, connectAdd, connectPlan, connectApply, openConnectFlow):
  // connecting an agent harness is Setup's connect flow. Every press on this page that
  // connects one opens it through the ONE door — EXECUTED here.
  ok(M.connectChecklist({ harnessRows: [], setup: { tools: [] } })[1].line.includes('sets it up for you where it can; otherwise it shows exactly what to paste'), 'the checklist says what is true about connecting');
  {
    const doors = [];
    const mk = (st) => new Function('state', 'openSetupAt', 'CUSTOM_TOOL_VALUE', lift(mv, 'connectInSetup') + '\nreturn connectInSetup;')(st, (t) => doors.push(t), '__custom__');
    const onProject = mk({ activeDomain: 'projects', activeProject: 'ott' });
    onProject('cursor', 'prj-connect-cursor');
    onProject('');
    onProject('__custom__');
    mk({ activeDomain: null, activeProject: null })('codex');
    ok(doors[0].section === 'connect' && doors[0].flow === 'connect' && doors[0].args.harness === 'cursor' && doors[0].args.domain === 'projects' && doors[0].args.project === 'ott' && doors[0].from === 'prj-connect-cursor',
      'a pick (or a harness drawer\'s Connect) opens Setup\'s connect flow at that harness, for this project', doors[0]);
    ok(doors[1].flow === 'connect' && !('harness' in doors[1].args), 'no harness named: the connect flow\'s first step (which harness?)', doors[1]);
    ok(doors[2].flow === 'custom' && !('harness' in doors[2].args), 'the custom pick opens Setup\'s custom flow', doors[2]);
    ok(doors[3].flow === 'connect' && doors[3].args.harness === 'codex' && !('domain' in doors[3].args), 'with no project open, no project args', doors[3]);
    ok(!/function (openConnectFlow|connectModel|connectChoose|paintConnect|connectApply)\b/.test(mv) && !/connectFlowHtml/.test(readFileSync(join(ROOT, 'src/public/next/views/projects/page.js'), 'utf8')),
      'the page\'s own connect drawer is gone (one flow, in Setup)');
  }
  const dm = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  ok(!/dm-proj-connect|renderProjectCreated/.test(dm), 'the domain\'s page has no project form and no post-create card any more (v4.20.0)');
  const st = readFileSync(join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
  // v4.17.0 (owner A8): Settings has no Agents tab and no connect notice — connecting is Setup › Connect.
  ok(!/connect: true/.test(st) && !/data-mcpi-act/.test(st), 'Settings carries no connect flow of its own (v4.17.0: Setup › Connect)');
  ok(/want && want\.connect === true && isCurrentMount\(token\)\) connectInSetup\(\)/.test(lift(mv, 'loadIndex')), 'Projects opens Setup\'s connect flow on an arrival that asked for it');
  // ── e2e M2: + New project always has a domain to open the form on ──
  // RETIRED BY NAME (audit M7): "+ New project" no longer jumps to Your brain's create form (requestDomain … openCreate).
  // RETIRED BY NAME (v4.17.0, A8): '+ New project opens a drawer inside Agents' brain' — it opens Setup's New project flow.
  ok(/for \(const id of \['mem-new-project', 'mem-fnd-to-domains'\]\) \{\s*document\.getElementById\(id\)\?\.addEventListener\('click', \(\) => \{[\s\S]{0,320}openSetupAt\(\{ section: 'agents-brain', flow: 'new-project', from: id \}\);/.test(mv)
    && !/openNewProjectDrawer|new-project\.js/.test(mv) && !/requestDomain\(domain, \{ openCreate: true \}\)/.test(mv), '+ New project opens Setup\'s New project flow (never the old drawer from Agents\' brain)');
  ok(/pendingCreateFocus/.test(dm) && /dm-proj-name/.test(dm.slice(dm.indexOf('if (state.pendingCreateFocus) {'))), 'Domains puts focus in the form\'s name field and keeps it in view while the page settles');
  // ── review items 3, 4, 5, 7, 9, 11 (the CSS) ──
  const tabsCss = readFileSync(join(ROOT, 'src/public/next/shared/tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\.kit-tab-pro\s*\{[^}]*color/.test(tabsCss), 'item 3: a Pro tab has no colour of its own (one tab style)');
  const pc = readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8');
  ok(/@media \(max-width: 900px\) \{[\s\S]*?\.kit-table-caption \{ display: block; width: 100%/.test(readFileSync(join(ROOT, 'src/public/next/shared/table.css'), 'utf8')), 'item 11: a caption is its own line where tables stack');
  ok(/'No projects yet'/.test(mv) && !/No project context yet/.test(mv), 'item 10: "No projects yet"');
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
    const api = liftRun(['patchSetup', 'render'], env);
    api.patchSetup(1, true);
    ok(painted.includes('main') && timers.length === 0, 'item 1: a pressed paint is drawn AT ONCE, with the caret in a field', JSON.stringify({ painted, timers }));
    // …and a background check in the same situation still waits.
    painted.length = 0;
    api.patchSetup(1, false);
    ok(painted.length === 0 && timers.length === 1, 'item 1 CONTROL: a background reading with the caret in the field still waits (e2e M3 holds)', JSON.stringify({ painted, timers }));
    // …and loadSetup carries `pressed` to its two paints.
    const paints = [];
    const l = liftRun(['loadSetup'], { state: { activeDomain: 'a', activeProject: 'p' }, setupFor: () => ({ data: {} }), setupKept: new Map(), setupKeptAt: new Map(), keyOf: (a, b) => a + '/' + b,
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
    const tabBtn = mkEl({ id: 'prj-setup' });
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
    // The pressed control went with its outcome (Back up now's notice, Use's field).
    d.activeElement = copy3; api.captureFocus();
    copy3.isConnected = false; d.activeElement = d.body;
    api.restoreFocus();
    ok(d.activeElement === tabBtn, 'item 2: when the pressed control is gone with its outcome, focus goes to the header\'s Setup button, never <body>');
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
    ok(d.activeElement === docsRow && pending === null, '...and the paint after it lands on the fallback, the Foundations row', d.activeElement.id);
  }
  {
    // Back up now keeps focus on itself while it runs (aria-disabled, not disabled).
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
      'item 2: while Back up now runs it is aria-disabled, NOT disabled — focus stays on it (it fell to <body> for the whole sync)', JSON.stringify(btn.attrs));
    release(); await p;
    ok(!('aria-disabled' in btn.attrs) && d.activeElement === btn, '...and afterwards it is pressable again, focus still on it');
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
  ok(!/marked read first|plan them under Documents at start/.test(mv.replace(/^\s*(\/\/|\*).*$/gm, '')), 'item 8: no on-screen "marked read first" / "plan them under Foundations at start" (Always read / When needed / Hidden)');
  ok(!/said\.push\(HARNESS_LABEL/.test(mv), 'item 8: Simple\'s Starting kit says no "harness" in its settings line');
  // The Setup release: the first-run panel is views/setup/ (onboarding.js was deleted).
  ok(!/Project context and the bridge/.test(['model.js', 'page.js', 'wire.js'].map((f) => readFileSync(join(ROOT, 'src/public/next/views/setup', f), 'utf8')).join('')), 'item 8: first-run says "Projects", not "Project context"');
  // RETIRED BY NAME (round 3, P7-7): 'item 8: Pro Agents never says "Last
  // save never"…' and '...CONTROL: with no save at all it says "not yet"' —
  // Pro's Agents table is the steps table; its "Saved from here" cell says
  // "not yet" when there is no save from this computer, never "never".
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
  // v4.19.0 (contract §10, F11): nothing is missing here, so it is READY TO START — no ◆, no count, no fix, no step.
  // RETIRED BY NAME: "Has not saved from this computer yet", the step it opened, and the reader's to-do box for a first save.
  ok(r.kind === 'off' && r.status === 'start' && M.harnessState(d.tools[0], d).word === 'Ready to start', 'F11: the owner\'s Antigravity (connected here, saved only on another computer) is "Ready to start"', r);
  ok(r.meta.startsWith('Nothing to fix. Start it once on this computer.'), '(a) its row says so, first', r.meta);
  ok(!/\d+ steps? left/.test(r.meta), '…not a count the reader has to be opened to explain', r.meta);
  ok(r.action === null, '…and it offers no step to open: there is none', JSON.stringify(r.action));
  const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
  const sr = S.toolReaderContent(d, 'antigravity', { pro: false });
  const body = sr.bodyHtml;
  ok(!/mem-setup-todo/.test(body) && /Nothing left to do on this/.test(words(body)), '(b) the reader has no to-do box for it (v4.19.0 §10)');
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
  // Re-pointed 2026-12-02 (owner: "Resumes, proven by its save"): a RECENT
  // own-name save here proves the instructions it can't check; this case
  // keeps the old world — its save 9 days old, outside the 7-day window.
  const noRepo = owner(); noRepo.repo = null; noRepo.tools[0].parts.block = { state: 'not-checked', word: 'not checked' }; noRepo.tools[0].saved.thisMachine = true; noRepo.tools[0].saved.at = iso(9 * 86400e3); cases.push(noRepo);
  const bad = [];
  for (const c of cases) for (const row of M.harnessRows(c)) {
    if (row.kind === 'ready') continue;
    const first = row.meta.split(' · ')[0];
    if (!first || /^\d+ steps? left$/.test(first) || /^\d+ to fix$/.test(first)) bad.push(row.id + ': ' + row.meta);
  }
  ok(bad.length === 0, 'every row that is not ready, on every fixture, leads with a reason (never a bare count)', bad.join(' | '));
  ok(M.harnessRows(notSaved)[0].meta.startsWith('Nothing to fix'), '…a harness that never saved and lacks nothing: "Nothing to fix. Start it once on this computer."', M.harnessRows(notSaved)[0].meta);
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
    ok(S.ownSaveHereAt(d0.tools[0], d0) === null && M.harnessRows(d0)[0].meta.startsWith('Nothing to fix'),
      'CONTROL: with no save from this computer it is ready to start, never "can continue"', M.harnessRows(d0)[0].meta);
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
    const d = codex(true);
    d.tools[0].saved.wrongScope = true; d.toFix = [{ tool: 'codex', kind: 'wrong-scope', text: 'Codex saved under “main”.', fixes: [{ kind: 'copy-block' }] }];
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
    const d = { tools: [{ id: 'codex', label: 'OpenAI Codex CLI', saved: { state: 'ok', at: iso(3600e3), thisMachine: true } }],
      toFix: [{ kind: 'bridge', tool: 'codex', text: 'Codex’s MCP entry is missing. Add the MCP entry.', simpleText: 'Codex can’t reach The Curator. Add the setup text.', detail: 'JSON detail', simpleDetail: 'plain detail' }] };
    const sN = M.toFixNotices(d, false)[0];
    const pN = M.toFixNotices(d, true)[0];
    const sW = JSON.stringify(sN); const pW = JSON.stringify(pN);
    ok(/can’t reach The Curator/.test(sW) && /plain detail/.test(sW) && !/MCP entry|JSON detail/.test(sW), 'Simple: the server\'s plain twin, never the Pro words (O9)', sW.slice(0, 300));
    ok(/MCP entry/.test(pW) && /JSON detail/.test(pW), 'CONTROL: Pro keeps the precise words', pW.slice(0, 300));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// RELEASE 6.1 — the new model, over the REAL setup payloads
// ═══════════════════════════════════════════════════════════════════════════
const SC = await import('../src/brain/setup-check.js');
const RM = await import('../src/routes/memory.js');
const { primaryCount } = await import('../src/public/next/shared/bands.js');
const VZ = await import('../src/public/next/shared/viz.js');
const FIXDIR = join(ROOT, 'scripts/fixtures/agents-setup');
const PAYLOADS = readdirSync(FIXDIR).filter((f) => f.endsWith('.json')).sort()
  .map((f) => ({ name: f.replace(/\.json$/, ''), data: JSON.parse(readFileSync(join(FIXDIR, f), 'utf8')) }));

section('§R1 saveScopeVerdict — one save\'s name, by the Saved check\'s own rule');
{
  const v = (l, s) => SC.saveScopeVerdict(l, s);
  ok(v('Claude Code', 'claude-code').tool.id === 'claude-code' && v('Claude Code', 'claude-code').wrongScope === false, 'a harness under its own name: not wrong');
  ok(v('Claude Code', 'main').wrongScope === true && v('Claude Code', 'antigravity').wrongScope === true, 'under "main" or another harness\'s name: wrong');
  ok(v('Claude Code', 'checkout').wrongScope === false, 'a work-stream name that is no harness\'s: not wrong (a work-stream may have any name)');
  ok(v(null, 'main').tool === null && v(null, 'main').wrongScope === false && v('', 'main').wrongScope === false, 'a save with no harness name is never "wrong" (nothing names its own scope)');
  // A harness the app has no adapter for is still named (a custom id), and
  // under "main" it is wrong — exactly as the Saved check judges it.
  ok(v('Some Unknown Tool', 'main').wrongScope === true && v('Some Unknown Tool', v('Some Unknown Tool', 'x').tool.id).wrongScope === false, 'a custom harness: wrong under "main", right under its own id (the Saved check\'s rule)');
  ok(v('Claude Code', '').wrongScope === false && v('Claude Code', undefined).wrongScope === false, 'no scope: not wrong');
  // Dumb cross-check: every save the REAL setup check recorded (physical
  // installs' saves) carries the server's own wrongScope; the verdict agrees.
  const pairs = [];
  for (const p of PAYLOADS) for (const g of p.data.physical || []) for (const i of g.installs || []) for (const s of i.saves || []) pairs.push({ p: p.name, s });
  const off = pairs.filter(({ s }) => typeof s.wrongScope === 'boolean' && SC.saveScopeVerdict(s.label, s.scope).wrongScope !== s.wrongScope);
  ok(pairs.length >= 10 && off.length === 0, 'over every save in the ' + PAYLOADS.length + ' real payloads (' + pairs.length + '), the verdict equals the setup check\'s own', off.map((x) => x.p + ':' + x.s.label + '/' + x.s.scope).join(' | '));
  ok(pairs.some(({ s }) => s.wrongScope === true), 'CONTROL: the payloads hold a save under another name');
}

section('§R2 projectRelaySaves — the capture route\'s relay (window, newest kept, cap, partial)');
{
  const NOW = Date.parse('2026-12-01T12:00:00Z');
  const D = 86400000;
  const idx = (scopes, extra = {}) => ({ ok: true, scopes, ...extra });
  const r = RM.projectRelaySaves(idx([
    { scope: 'claude-code', machine: 'mac-a', saveTimes: [NOW - 3600e3, NOW - 8 * D], saveHarnesses: ['Claude Code', 'Claude Code'] },
    { scope: 'main', machine: 'studio', saveTimes: [NOW - 2 * D], saveHarnesses: ['Antigravity'] },
    { scope: 'checkout', machine: 'mac-a', saveTimes: [NaN, NOW - D], saveHarnesses: ['Cursor', 'Cursor'] },
  ]), NOW);
  ok(r.windowDays === 7 && r.since === new Date(NOW - 7 * D).toISOString(), 'the window: the last 7 days, said by its start', r.since);
  ok(r.saves.length === 3 && r.saves.every((s) => Date.parse(s.at) >= NOW - 7 * D), 'only the saves inside the window (the 8-day-old one and a NaN time left out)', r.saves.map((s) => s.at).join());
  ok(r.saves.map((s) => Date.parse(s.at)).every((t, i, a) => i === 0 || a[i - 1] >= t), 'newest first');
  const ag = r.saves.find((s) => s.machine === 'studio');
  ok(ag.tool === 'antigravity' && ag.wrongScope === true && ag.label === 'Antigravity', 'each save carries its harness and its OWN verdict (Antigravity under "main": wrong)', JSON.stringify(ag));
  ok(r.saves.find((s) => s.scope === 'checkout').wrongScope === false && r.saves.find((s) => s.scope === 'claude-code').wrongScope === false, '…a work-stream save and an own-name save: not wrong');
  ok(r.partial === false, 'all journals read in full, under the cap: not partial');
  const empty = RM.projectRelaySaves(idx([{ scope: 'claude-code', machine: 'mac-a', saveTimes: [NOW - 30 * D, NOW - 20 * D], saveHarnesses: ['Claude Code', 'Claude Code'] }]), NOW);
  ok(empty.saves.length === 1 && empty.saves[0].at === new Date(NOW - 20 * D).toISOString(), 'no save in the window: the NEWEST save is kept (whom the next harness resumes from)', JSON.stringify(empty.saves));
  ok(RM.projectRelaySaves(idx([{ scope: 'a', machine: 'm', saveTimes: [NOW], saveHarnesses: [], journalTailTruncated: true }]), NOW).partial === true, 'a journal read only from its tail: partial (a floor)');
  ok(RM.projectRelaySaves(idx([{ scope: 'a', machine: 'm', saveTimes: [NOW], saveHarnesses: [] }], { truncated: true }), NOW).partial === true, 'a truncated index: partial');
  const many = RM.projectRelaySaves(idx([{ scope: 'claude-code', machine: 'm', saveTimes: Array.from({ length: 250 }, (_, i) => NOW - i * 60e3), saveHarnesses: [] }]), NOW);
  ok(many.saves.length === 200 && many.partial === true && many.saves[0].at === new Date(NOW).toISOString(), 'over the cap: the 200 newest are kept and the list is partial', many.saves.length);
  ok(RM.projectRelaySaves({ ok: false }, NOW) === null && RM.projectRelaySaves(null, NOW) === null && RM.projectRelaySaves({ ok: true }, NOW) === null, 'nothing read: null (not measured, never an empty relay)');
  ok(RM.projectRelaySaves(idx([{ scope: 'claude-code', machine: 'm', saveTimes: [NOW], saveHarnesses: [42] }]), NOW).saves[0].label === null, 'a harness label that is not a string is not invented');
}

section('§R4 gridModel — this computer agrees with agentKind; another computer only what a save proves (17 real payloads)');
{
  const bad = []; const badOther = []; let cells = 0; let others = 0;
  // + the synthetic demo(): the only payload with harnesses NOT CONNECTED here (off).
  for (const { name, data } of PAYLOADS.concat([{ name: 'demo (synthetic: off harnesses)', data: demo() }])) {
    const g = M.gridModel(data, MW);
    if (!g) { bad.push(name + ': no grid'); continue; }
    try { VZ.readinessGrid({ label: g.label, computers: g.computers, harnesses: g.harnesses, cells: g.cells }); } catch (e) { bad.push(name + ': readinessGrid threw ' + e.message); }
    for (const t of data.tools) {
      const k = S.agentKind(t, data);
      const c = VZ.cellState(g.cells[t.id].here).kind;
      cells++;
      // ready ↔ ready, needs-you ↔ needs-you, off ↔ off (Not yet / Not set up)
      if (c !== k) bad.push(name + '/' + t.id + ': agentKind ' + k + ' but the grid cell says ' + c + ' ' + JSON.stringify(g.cells[t.id].here));
      for (const comp of g.computers.filter((x) => !x.here)) {
        const cell = g.cells[t.id][comp.id];
        if (!cell) continue;
        others++;
        if (cell.skills !== 'unknown') badOther.push(name + '/' + t.id + '@' + comp.name + ': skills ' + cell.skills);
        const underName = cell.saved === 'off' && typeof cell.under === 'string'; // R5: a save there under another name
        if (cell.connected === 'done' && !['done', 'needs-you'].includes(cell.saved) && !underName) badOther.push(name + '/' + t.id + ': connected without a save');
        if (cell.project === 'done' && cell.saved !== 'done') badOther.push(name + '/' + t.id + ': project without an own-name save');
        if (cell.saved === 'off' && !underName) badOther.push(name + '/' + t.id + ': a cell drawn with no save there');
      }
    }
  }
  ok(bad.length === 0, 'for every payload × harness, this computer\'s cell (viz cellState) is agentKind\'s kind — ready, needs-you, off (' + cells + ' cells)', bad.join('\n'));
  { const kinds = new Set(PAYLOADS.concat([{ data: demo() }]).flatMap(({ data }) => data.tools.map((t) => S.agentKind(t, data))));
    ok(['ready', 'needs-you', 'off'].every((k) => kinds.has(k)), 'CONTROL: the payloads cover all three kinds (ready, needs-you, off)', [...kinds].join()); }
  ok(others > 0 && badOther.length === 0, 'another computer\'s cell says only what a save proves: skills unknown, connected only with a save, the project only under its own name (' + others + ' cells)', badOther.join('\n'));
  // The two save kinds another computer can show.
  const d = JSON.parse(JSON.stringify(PAYLOADS.find((p) => p.name === 'saved-elsewhere-other-name').data));
  const g = M.gridModel(d, MW);
  const oc = Object.values(g.cells).flatMap((c) => Object.entries(c).filter(([k, v]) => k !== 'here' && v).map(([, v]) => v));
  // R5 (re-audit) re-pointed: "that save needs you" retired — the band names
  // no item for another computer (F6), so its cell is neutral, with the name.
  ok(oc.some((c) => c.saved === 'off' && c.under === 'main' && c.project === 'unknown'), 'a save there under another name: said with the name it went under, neutral (never needs you), the project unknown', JSON.stringify(oc));
  ok(g.computers[0].here === true && g.computers[0].name === 'This Mac' && g.computers.filter((x) => x.here).length === 1, 'one computer is this one, first');
  ok(M.gridModel({ tools: [] }, MW) === null && M.gridModel(null, MW) === null, 'no harness: no grid (nothing invented)');
}

section('§R5 harness rows, who resumes, and the needs-you items — one model (17 real payloads × both modes)');
{
  const faults = [];
  for (const { name, data } of PAYLOADS) {
    const rows = M.harnessListRows(data, MW);
    const who = M.whoResumes(data, MW);
    for (const t of data.tools) {
      const r = rows.find((x) => x.tool === t.id);
      const k = S.agentKind(t, data);
      if (r.kind !== k) faults.push(name + '/' + t.id + ': row kind ' + r.kind + ' ≠ agentKind ' + k);
      if (who.find((x) => x.id === t.id).kind !== k) faults.push(name + '/' + t.id + ': who-resumes kind ≠ agentKind');
      if (k !== 'ready' && r.reason !== M.agentReason(t, data, MW)) faults.push(name + '/' + t.id + ': row reason ≠ agentReason');
      if (k !== 'ready' && !r.meta.startsWith(r.reason)) faults.push(name + '/' + t.id + ': the row does not lead with its reason: ' + r.meta);
      if (r.action && !(k === 'off' && r.action.attrs['data-prj-act'] === 'connect-tool')) faults.push(name + '/' + t.id + ': a button on a row that is not a not-connected harness');
      if (r.targetId !== 'mem-setup-tool-' + t.id) faults.push(name + '/' + t.id + ': targetId');
      if (r.word !== M.kindWord(k, r.kind === 'off' && /Not set up/.test(r.word))) { /* kindWord with connected — checked below */ }
    }
    for (const pro of [false, true]) {
      const rest = [];
      const items = M.needsItems(data, { pro, machineWord: 'Mac', rest });
      for (const it of items) {
        if (!it.fix || typeof it.fix.label !== 'string' || !it.fix.label || !it.fix.attrs || Array.isArray(it.fix)) faults.push(name + ': an item without exactly one fix: ' + it.reason);
        // A fix that opens the drawer opens it AT the step to do (data-step), never on nothing.
        if (it.fix && it.fix.attrs && it.fix.attrs['data-setup-act'] === 'tool-open' && !it.fix.attrs['data-step']) faults.push(name + ': a fix that opens the steps at no step');
        if (!it.reason) faults.push(name + ': an item without a reason');
      }
      // Every to-fix line is SAID: a needs-you item, or a notice (o.rest).
      for (const n of M.toFixNotices(data, pro, { lines: false, machineWord: 'Mac' })) {
        if (!items.some((it) => it.reason === n.title) && !rest.some((r) => r.title === n.title && r.line === n.line)) faults.push(name + ': to-fix line lost: ' + n.title);
      }
      // A harness that needs you: its row carries no button (the band has the fix).
      for (const it of items.filter((x) => x.tool)) {
        const r = rows.find((x) => x.tool === it.tool);
        if (r && r.kind === 'needs-you' && r.action) faults.push(name + '/' + it.tool + ': needs-you row also carries a button');
      }
      // RE-POINTED (6.1 fix round, S3): 'every Needs-you harness has an item'
      // → '…has an item that NAMES it' (`tools`): the folder not set is ONE
      // item naming every harness it holds back, never one copy per harness.
      // And the converse (F6): no item names a harness that does not need you
      // here, so the band, the tab's count and the sentence agree.
      for (const r of rows.filter((x) => x.kind === 'needs-you')) {
        if (!items.some((it) => (it.tools || []).includes(r.tool))) faults.push(name + '/' + r.tool + ': Needs you, with no needs-you item that names it');
      }
      for (const it of items) for (const id of it.tools || []) {
        const r = rows.find((x) => x.tool === id);
        if (!r || r.kind !== 'needs-you') faults.push(name + ': the item "' + it.reason.slice(0, 50) + '" names ' + id + ', which does not need you here (' + (r && r.kind) + ')');
      }
      // A detail never repeats its reason (S3).
      for (const it of items) {
        const f = M.firstSentence(it.detail || '')[0].toLowerCase().replace(/[.\s]+$/, '');
        if (f && it.reason.toLowerCase().includes(f)) faults.push(name + ': the detail repeats its reason: ' + it.reason);
      }
      // Another computer's line is never a needs-you item of this computer (F6).
      for (const it of items) {
        const n = M.toFixNotices(data, pro, { lines: false, machineWord: 'Mac' }).find((x) => x.title === it.reason);
        if (n && n.elsewhere) faults.push(name + ': another computer\'s line is a needs-you item here: ' + it.reason);
      }
      // The page in Simple says every item's words; the header steps down.
      // Round 3 (P7-3): the needs-you items are said in Next session.
      const page = whole(false, 'now', { data, needs: M.needsItems(data, { pro: false, machineWord: 'Mac' }) });
      const said = words(page);
      if (!pro) for (const it of items) if (!said.includes(words(it.reason)) || (it.detail && !said.includes(words(it.detail)))) faults.push(name + ': Simple does not say "' + it.reason.slice(0, 60) + '"');
      if (items.length && !/<button[^>]*class="btn btn-secondary[^"]*"[^>]*id="prj-setup"/.test(page)) faults.push(name + ': the header door is not secondary while needs exist');
    }
  }
  ok(faults.length === 0, 'rows, who-resumes and needs-you items agree with agentKind/agentReason; one fix each; every to-fix line said; Simple says every item; the header steps down', faults.join('\n'));
  // kindWord: the marker's word on this page.
  ok(M.kindWord('ready') === 'Can continue' && M.kindWord('needs-you') === 'Needs you' && M.kindWord('off', false) === 'Not connected' && M.kindWord('off', true) === 'Not set up', 'the marker words: Can continue · Needs you · Not connected / Not set up');
  // RETIRED (v4.19.0 §10): "a harness whose ONLY step left is its first save is a needs-you item" (v4.9.0 decision 2).
  const only = PAYLOADS.find((p) => p.name === 'saved-only-elsewhere').data;
  const its = M.needsItems(only, { machineWord: 'Mac' });
  // v4.18.0 (P12): saved only on another computer — not a need on this one (no item); its row still says why.
  ok(!its.some((it) => /^save:/.test(it.id)) && M.harnessRows(only).some((r) => r.status === 'start'), 'P12 / v4.19.0 §10: a harness that lacks nothing but has not started here is a quiet row, never a needs-you item', JSON.stringify(its.map((x) => x.reason)));
  // o.extra is appended (the page's own), and an extra without a fix is refused.
  const ex = M.needsItems(null, { extra: [{ id: 'k', reason: 'R', fix: { label: 'F', attrs: { 'data-prj-act': 'x' } } }, { id: 'bad', reason: 'no fix' }] });
  ok(ex.length === 1 && ex[0].id === 'k', 'the page\'s own items are added; one without a fix is not (never a dead row)');
  // Pro and Simple: the SAME items (one model).
  const same = PAYLOADS.every(({ data }) => M.needsItems(data, { pro: false, machineWord: 'Mac' }).length === M.needsItems(data, { pro: true, machineWord: 'Mac' }).length);
  ok(same, 'Simple and Pro have the same number of needs-you items on every payload');
}

section('§R8 the drawers — one per harness, the instructions, the reading budget (REAL harnessDrawer / instructionsDrawer)');
{
  const data = demo();
  for (const pro of [false, true]) {
    for (const t of data.tools) {
      const c = harnessDrawerOf(pro, t.id);
      const m = (pro ? 'Pro ' : 'Simple ') + t.id;
      ok(c.title === t.label && c.returnFocusTo === 'mem-setup-tool-' + t.id && c.drawer && /id="kit-drawer-title"/.test(c.drawer.headHtml), m + ': titled by the harness, focus returns to its row (#mem-setup-tool-…)', JSON.stringify([c.title, c.returnFocusTo]));
      const html = D.drawerMarkup(c);
      ok(/data-drawer-close/.test(html) && (html.match(/class="btn btn-primary/g) || []).length <= 1, m + ': a Close, and at most one primary');
      const row = M.harnessListRows(data, MW).find((r) => r.tool === t.id);
      if (row.kind !== 'ready') ok(words(c.drawer.headHtml).includes(row.reason), m + ': the drawer\'s line says the row\'s reason (one function)', words(c.drawer.headHtml));
      ok(/Open this project in /.test(words(html)) && /On your other computers/.test(words(html)), m + ': "Open this project in ‹harness›" and what other computers\' saves prove');
      if (pro) ok(/Facts/.test(words(html)), m + ': the facts section, for everyone (the page always asks for it)');
    }
  }
  // Never-hide inside every drawer: what Pro says, Simple says.
  const pd = {}; const sd = {};
  for (const t of data.tools) { pd[t.id] = D.drawerMarkup(harnessDrawerOf(true, t.id)); sd[t.id] = D.drawerMarkup(harnessDrawerOf(false, t.id)); }
  const f = pageParityFaults({ simpleTabs: { ...sd, page: whole(false, 'agents') }, proTabs: pd, proOnly: [] });
  ok(f.length === 0, 'every warning in a Pro drawer is said in Simple (drawer or page)', f.join('\n'));
  // Over the 17 real payloads: each harness drawer, both modes.
  const fx = [];
  for (const { name, data: d } of PAYLOADS) for (const t of d.tools) {
    const s = D.drawerMarkup(harnessDrawerOf(false, t.id, d));
    const p = D.drawerMarkup(harnessDrawerOf(true, t.id, d));
    const page = whole(false, 'agents', { data: d, needs: M.needsItems(d, { pro: false, machineWord: 'Mac' }), panelHtml: P.agentsPanel(agentsModel(false, 'rows', d)) });
    for (const x of pageParityFaults({ simpleTabs: { s, page }, proTabs: { p }, proOnly: [] })) fx.push(name + '/' + t.id + ': ' + x);
  }
  ok(fx.length === 0, 'never-hide over every harness drawer of the 17 real payloads', fx.slice(0, 8).join('\n'));
  const ins = instructionsDrawerOf();
  // v4.17.0 (A8): RETIRED BY NAME 'the instructions drawer: Copy the instructions' — the drawer is read-only; its ONE door is Setup's.
  const insM = D.drawerMarkup(ins);
  ok(ins.title === 'This project’s instructions' && ins.returnFocusTo === 'prj-agents-instructions' && !/data-setup-act="(copy-block|choose-repo|change-repo)"|data-prj-act="copy-update-message"/.test(insM)
    && (insM.match(/data-setup-door=/g) || []).length === 1, 'the instructions drawer: read-only, ONE door into Setup, focus back to its row');
}

section('§R9 a return to Projects paints the kept setup reading, and checks again at once (e2e-navigation G3/G4)');
{
  const kept = new Map([['d/p', { tools: [{ id: 'claude-code' }] }]]);
  const env = { state: { activeDomain: 'd', activeProject: 'p', setup: null }, setupKept: kept, keyOf: (a, b) => a + '/' + b };
  const f = liftMem(['setupFor'], env);
  const s1 = f.setupFor();
  ok(!!s1 && s1.kept === true && s1.loading === false && s1.data === kept.get('d/p'), 'a fresh visit with no reading yet paints the KEPT reading (marked kept)', JSON.stringify(s1));
  env.state = { activeDomain: 'd', activeProject: 'other', setup: null };
  ok(f.setupFor() === null, 'CONTROL: another project has no kept reading — nothing is borrowed');
  // maybeLoadSetup: a kept reading is checked again at once; a live one is not.
  const calls = [];
  const e2 = { state: { activeDomain: 'd', activeProject: 'p', projectRead: {} }, keyOf: (a, b) => a + '/' + b, setupInFlight: null,
    loadSetup: () => { calls.push(1); return Promise.resolve(); }, reportAsyncMountFailure: () => {} };
  e2.setupFor = () => ({ data: {}, kept: true });
  liftMem(['maybeLoadSetup'], e2).maybeLoadSetup(1);
  e2.setupFor = () => ({ data: {} });
  liftMem(['maybeLoadSetup'], e2).maybeLoadSetup(1);
  ok(calls.length === 1, 'a KEPT reading is checked again at once; a live one is not re-asked', calls.length);
}

section('§R10 the 6.1 fix round — S1–S3, F1–F7, m1–m14 and the four survivors (audit 2026-12-01)');
{
  const P0 = (n) => JSON.parse(JSON.stringify(PAYLOADS.find((p) => p.name === n).data));
  // S3 — the folder not set is ONE project-level item, never one per harness.
  {
    const d = P0('folder-not-set');
    const items = M.needsItems(d, { machineWord: 'Mac' });
    const folder = items.filter((x) => x.id === 'folder');
    ok(folder.length === 1 && folder[0].reason === 'This project’s folder is not set on this Mac.'
      && /^So The Curator can’t check .*CLAUDE\.md.* there\./.test(folder[0].detail)
      && folder[0].fix.label === 'Set the folder…' && folder[0].fix.attrs['data-setup-act'] === 'choose-repo',
      'S3: ONE item "This project’s folder is not set on this Mac." with "Set the folder…"', JSON.stringify(folder));
    ok(['claude-code', 'antigravity'].filter((id) => S.agentKind(d.tools.find((t) => t.id === id), d) === 'needs-you').every((id) => folder[0].tools.includes(id)),
      '…it names every harness the folder holds back', JSON.stringify(folder[0] && folder[0].tools));
    ok(!items.some((x) => x.id !== 'folder' && /folder/i.test(x.reason)), '…and no harness says the folder again in its own item', JSON.stringify(items.map((x) => x.reason)));
    const one = P0('folder-not-set');
    one.repoCandidates = [{ path: '/home/ana/code/exhibit-site', display: '~/code/exhibit-site', why: 'marker' }];
    const f1 = M.needsItems(one, { machineWord: 'Mac' }).find((x) => x.id === 'folder');
    ok(f1 && f1.fix.label === 'Use ~/code/exhibit-site' && f1.fix.attrs['data-setup-act'] === 'use-repo' && f1.fix.attrs['data-path'] === '/home/ana/code/exhibit-site',
      '…one folder found: its fix is "Use ‹folder›"', JSON.stringify(f1 && f1.fix));
    // owner Q2: "Folder not set" on the page is a quiet line with its door, never a row under Needs you and never counted
    {
      const fi = M.needsItems(P0('folder-not-set'), { machineWord: 'Mac' }).find((x) => x.id === 'folder');
      const q = P.folderQuietHtml({ ...fi, fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{}' } } });
      // v4.21.0 (owner, the action chip): the line stays quiet and grey (data-state="off", never a Needs-you row);
      // its ONE door is the action chip "◆ Set folder ›", which names the state aloud. Only the chip wears the needs-you colour.
      const qOuter = q.replace(/<button[\s\S]*?<\/button>/g, '');
      ok(/<p class="prj-sub prj-folder-quiet" data-state="off"/.test(q) && (q.match(/<button/g) || []).length === 1
        && /<button type="button" class="kit-mk-door kit-mk-need-act" data-state="needs-you" data-said="Folder not set"[^>]*aria-label="Set folder \(Folder not set\), open Setup">[\s\S]*>Set folder<\/span>/.test(q)
        && !/needs-you|kit-home-needs/.test(qOuter),
        '★ owner Q2: "Folder not set" is a quiet grey line with its ONE door (the action chip "Set folder"), never a Needs-you row');
      const txt = P.folderQuietText(fi);
      ok(/^The Curator can’t check .+ on .+\.$/.test(txt) && !/Folder not set|folder is not set|^So /.test(txt), '★ third review 3: the text after the mark does not say "folder not set" again: "The Curator can’t check AGENTS.md on ThinkPad."', txt);
      // third review 3, 5, 6: the CSS the pictures showed missing
    {
      const pcss = readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8');
      const dcss = readFileSync(join(ROOT, 'src/public/next/views/domains.css'), 'utf8');
      ok(/\.prj-folder-quiet\s*\{(?=[^}]*flex-wrap: wrap)(?=[^}]*margin: var\(--space-6\))/.test(pcss), '★ third review 3: the quiet folder line has its own space above and wraps');
      ok(/\.dm-lc-card\[data-dm-team\] \.prj-acts\s*\{\s*margin-top: var\(--space-5\)/.test(dcss), '★ third review 5: the Team project\'s door in the delete card has room above it');
      ok(!/\[data-mem-project\][^{]*\.cur-sb-name[^{]*\{[^}]*(display: none|clip)/.test(pcss) && /\.cur-sb-pair > \.cur-sb-fix \{ grid-column: 2; grid-row: 1; align-self: end/.test(pcss), '★ at 1000 px or less a project row is its name, then its press on a second line; the name is never hidden');
    }
    ok(P.folderQuietHtml(null) === '', '…and nothing without it');
    }
    ok(M.detailBeyond('Claude Code: Set this project’s folder so its instructions can be checked', 'Set this project’s folder so its instructions can be checked. Claude Code reads CLAUDE.md from the folder you open.')
      === 'Claude Code reads CLAUDE.md from the folder you open.', 'a detail never repeats its reason (the repeated sentence goes, the rest stays)');
  }
  // F6 — another computer's wrong-name save is a neutral notice, never this computer's needs-you item.
  {
    const d = P0('saved-elsewhere-other-name');
    const rest = [];
    const items = M.needsItems(d, { machineWord: 'Mac', rest });
    const ag = items.find((x) => (x.tools || []).includes('antigravity'));
    // v4.18.0 (P12): saved only on another computer — no needs-you item here at all.
    ok(!ag, 'F6 (a) / P12: Antigravity has not saved here — saved only on travel-air, so it is no item in this computer\'s band', JSON.stringify(items.map((x) => [x.reason, x.fix.label])));
    ok(!items.some((x) => /went under/.test(x.reason)) && rest.some((n) => n.elsewhere && /travel-air/.test(n.title) && /went under/.test(n.title)),
      '…the other computer\'s line is a notice on the tab (o.rest), not a needs-you item', JSON.stringify(rest.map((n) => n.title)));
    const d2 = P0('saved-here-own-then-there-other-name');
    const rows2 = M.harnessListRows(d2, MW);
    const items2 = M.needsItems(d2, { machineWord: 'Mac' });
    const agRow = rows2.find((r) => r.tool === 'antigravity');
    const named = new Set(items2.flatMap((x) => x.tools || []));
    const sentence = M.statusSentence({ read: read(), harnessRows: M.harnessRows(d2, MW), thisNames: new Set(['mac-a']), machineWord: 'Mac' });
    ok(agRow.kind === 'ready' && !named.has('antigravity') && named.size === rows2.filter((r) => r.kind === 'needs-you').length,
      'F6 (b): a harness that Can continue here is named by no needs-you item; the band names exactly the harnesses the tab counts', JSON.stringify({ kind: agRow.kind, named: [...named] }));
    ok(!/Antigravity won’t/.test(sentence), '…and the sentence does not say it needs a step', sentence);
    // R5 (re-audit): the grid's cell for that other computer is never amber
    // — the band holds no item for it — and says "Saved ‹age› under “main”".
    const g2 = M.gridModel(d2, MW);
    const html2 = VZ.readinessGrid({ label: g2.label, computers: g2.computers, harnesses: g2.harnesses, cells: g2.cells });
    const agTr = (/<tr><th scope="row"[^>]*>[\s\S]*?Antigravity<\/th>([\s\S]*?)<\/tr>/.exec(html2) || [])[1] || '';
    const agTds = [...agTr.matchAll(/<td class="kit-grid-cell[^"]*"[^>]*>[\s\S]*?<\/td>/g)].map((m) => m[0]);
    const there = agTds.slice(1);
    ok(there.length >= 1 && there.every((td) => !/needs-you|kit-viz-need/.test(td)) && there.some((td) => /saved .* under “main”/.test(words(td)) && /ago|now/.test(words(td))),
      'R5: another computer\'s save under another name — its grid cell is neutral, "Unknown · saved ‹age› under “main”", never amber (the band names no item for it)', there.map((td) => td.slice(0, 60) + ' | ' + words(td)).join(' || '));
  }
  // M9 (survivor) — a to-fix line with no press and no harness becomes a notice, never dropped.
  {
    const d = demo();
    d.toFix.push({ kind: 'something-new', text: 'A line this app has no fix for yet.', detail: 'Its detail.', fixes: [] });
    const rest = [];
    const items = M.needsItems(d, { machineWord: 'Mac', rest });
    ok(!items.some((x) => /no fix for yet/.test(x.reason)) && rest.some((n) => /no fix for yet/.test(n.title)), 'M9: a line with no press and no harness is a notice (o.rest), never dropped');
    const page = whole(false, 'agents', { data: d, needs: items, panelHtml: P.agentsPanel(agentsModel(false, 'rows', d)) });
    ok(words(page).includes('A line this app has no fix for yet.'), '…and Simple\'s Agent harnesses tab says it');
  }
  // P3, P4 (survivors) — two outcomes are said in Simple too.
  {
    // Re-pointed v4.13.0 (What they read → read-wire.js): P.kitPanel's figureError → read-page.js pictureHtml's error.
    const agS = P.agentsPanel({ ...agentsModel(false), recheckError: 'The check timed out.' });
    const agP = P.agentsPanel({ ...agentsModel(true), recheckError: 'The check timed out.' });
    ok(words(agS).includes('The last check did not finish.') && words(agS).includes('The check timed out.'), 'P4: "The last check did not finish." is said in Simple');
    ok(pageParityFaults({ simpleTabs: { a: agS }, proTabs: { a: agP }, proOnly: [] }).length === 0, '…the same in both modes (never-hide)');
  }
  // V4 (survivor) — Now's warnings that ask for a press reach the band (the REAL prjNeeds).
  {
    const nowNeeds = SPLIT(M.nowNotices({ staleWrite: true, newer: null, elsewhere: { machine: 'studio-mac', scope: 'setup', age: '2 hr ago' } }), 'now:').needs;
    ok(nowNeeds.length >= 2, 'CONTROL: the stale-write and newer-elsewhere warnings ask for a press', nowNeeds.length);
    const env = { setupFor: () => ({ data: demo() }), prjKitNeeds: () => [], prjNowSplit: () => ({ needs: nowNeeds }), needsItems: M.needsItems, needTitle: M.needTitle, COPY_INSTRUCTIONS: P.COPY_INSTRUCTIONS, isPro: () => false, thisMachine: () => 'Mac',
      needFix: DR.needFix, classOfNeed: DR.classOfNeed, reasonWordOfItem: M.reasonWordOfItem, prjReasonWord: () => null, prjHarnessItem: () => null, SNOOZE_RULE, putOffUntil: () => null, state: { activeDomain: 'work', activeProject: 'my-app' } };
    const got = liftMem(['prjNeeds', 'prjPutItem', 'prjSplitPut'], env).prjNeeds({ scopes: read().scopes });
    ok(nowNeeds.every((n) => got.some((g) => g.reason === n.reason && g.fix.label === n.fix.label)),
      'V4: Now\'s warnings that ask for a press (Back up now, Reload) are needs-you items in the band (the REAL prjNeeds)', JSON.stringify(got.map((g) => g.reason)));
  }
  // m3 — a row never says the same save twice.
  {
    const bad = [];
    for (const { name, data } of PAYLOADS) for (const r of M.harnessListRows(data, MW)) {
      for (const c of S.otherComputersOf(data.tools.find((t) => t.id === r.tool), data)) {
        const n = r.meta.split(c.name).length - 1;
        if (n > 1) bad.push(name + '/' + r.tool + ': ' + r.meta);
      }
    }
    ok(bad.length === 0, 'm3: a row says another computer\'s save once (never "— it last saved … on X. — X · saved …")', bad.join('\n'));
  }
  // m4 — Pro's Table view keeps the instructions row; m5 — one word for one state.
  {
    // Round 3: Pro's Table view is the steps table (P7-7).
    // v4.21.0 (owner H4): the instructions line became "Instructions and skills"; a file row with no fix opens the instructions drawer
    // (the demo has no folder, whose one row is its door into Setup, so the files here are read in a folder).
    const t = P.agentsPanel({ ...agentsModel(true), files: [{ name: 'AGENTS.md', kind: 'ready', word: 'current' }, { name: 'CLAUDE.md', kind: 'ready', word: 'current + your edits' }] });
    ok(/class="prj-card prj-grid"/.test(t) && t.indexOf('id="prj-agents-reads"') > t.indexOf('class="prj-card prj-grid"') && /data-kit-row-open="instructions:[^"]+"[^>]*id="prj-agents-instructions"|id="prj-agents-instructions"[^>]*data-kit-row-open="instructions:/.test(t) && !/data-setup-act="copy-block"/.test(t), 'm4: Instructions and skills stand under the grid, a file row opens the instructions — its doing is Setup\'s (no Copy the instructions)');
    // v4.21.0 (owner H4): a file's state is a MARKER in the skills folders' words — "Up to date", never "current" — in BOTH layouts.
    for (const pro of [false, true]) {
      const r = P.readsSectionHtml({ pro, machineWord: 'Mac', skills: [], files: [{ name: 'AGENTS.md', kind: 'ready', word: 'current', readers: ['Codex'] }, { name: 'CLAUDE.md', kind: 'ready', word: 'current + your edits', readers: ['Claude Code'] }] });
      const states = [...r.matchAll(/<span class="kit-row-status">[\s\S]*?<span class="kit-mk-word">([^<]*)<\/span>/g)].map((x) => x[1]);
      ok(states.length === 2 && states.every((w) => w === 'Up to date') && !/\bcurrent\b/.test(words(r)) && /read by Claude Code · with your edits/.test(r) && /data-state="ready"/.test(r),
        (pro ? 'Pro' : 'Simple') + ': Instructions and skills — a current file reads "Up to date" (never "current"), its edits said in its meta', states);
    }
    const rdy = PAYLOADS.find((x) => x.name === 'ready').data;
    const st2 = P.agentsPanel(agentsModel(true, null, rdy));
    ok(/Can continue/.test(words(st2)) && !/\bReady\b/.test(words(st2)), 'm5: the steps table says "Can continue" for a harness ready here — never "Ready"', words(st2).slice(0, 300));
  }
  // F4 — another computer's grid cell carries its save's time; the grid says "Saved ‹age›".
  {
    const d = P0('saved-only-elsewhere');
    const g = M.gridModel(d, MW);
    const cells = Object.values(g.cells).flatMap((c) => Object.entries(c).filter(([k, v]) => k !== 'here' && v).map(([, v]) => v));
    ok(cells.length > 0 && cells.every((c) => Number.isFinite(Date.parse(c.at))), 'F4: another computer\'s cell carries the time of the save it shows', JSON.stringify(cells));
    const html = VZ.readinessGrid({ label: g.label, computers: g.computers, harnesses: g.harnesses, cells: g.cells });
    const other = [...html.matchAll(/<td class="kit-grid-cell[^"]*"[^>]*>[\s\S]*?<\/td>/g)].map((m) => m[0]).slice(1);
    ok(other.some((td) => /Saved/.test(words(td)) && /ago/.test(words(td))) && !other.some((td) => /Can continue/.test(words(td))),
      '…and the grid says "Saved ‹age›" there, never "Can continue" (saved-only-elsewhere)', other.map(words).join(' | '));
  }
  // m2 — one band that cannot be drawn never takes the page.
  {
    let h = ''; let threw = '';
    // RETIRED BY NAME (round 3, P7-5): 'm2: a needs list or a glance that
    // breaks its part's contract…' — there is no glance; the needs list is
    // Next session's, and the same guarantee is re-pinned there.
    try { h = nowOf({ needs: [{ id: 'x', reason: 'A broken item', detail: 'Its words.', fix: { label: '', attrs: {} } }] }); } catch (e) { threw = e.message; }
    ok(!threw && /Cart and address steps/.test(words(h)) && /Could not draw the Needs you list\./.test(words(h)) && /A broken item/.test(words(h)) && /Its words\./.test(words(h)),
      'm2: a needs list that breaks its part\'s contract is a neutral line in its place (its words kept); the tab stands', threw || words(h).slice(0, 300));
  }
  // m10 — a journal tail that reaches back past the window is complete.
  {
    const NOWr = Date.parse('2026-12-01T12:00:00Z');
    const r = RM.projectRelaySaves({ ok: true, scopes: [{ scope: 'a', machine: 'm', saveTimes: [NOWr - 3600e3, NOWr - 9 * 86400e3], saveHarnesses: [], journalTailTruncated: true }] }, NOWr);
    ok(r.partial === false, 'm10: a tail read that already reaches past the window\'s start is NOT partial (it holds every save in the window)');
  }
  // m9 — RETIRED BY NAME (round 3): 'm9: a failed check says so beside the
  // relay (never "Checking…")' — there is no aside; Next session says it as
  // a notice (prjNowModel: "Could not check this ‹Mac›."), re-pinned in source.
  ok(/m\.notices\.push\(\{ tone: 'info', title: 'Could not check this ' \+ word \+ '\.'/.test(readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8')), 'm9: a failed check says so on Next session (never "Checking…")');
  // m7 — the picture paints no part in a page-type ink (v4.13.0: re-pointed from model.js readBarModel, deleted, to read-model.js pictureModel).
  {
    const layers = ['framing', 'brief', 'handoff', 'journal', 'index', 'read', 'other'].map((key, i) => ({ key, label: key, tokens: 1000 * (i + 1) }));
    const st = RDM.pictureModel({ ss: { meter: { layers } }, pro: true });
    ok(st && st.parts.length === 7 && st.parts.every((x) => !['concept', 'entity', 'summary', 'need', 'done'].includes(x.tone)), 'm7: no part of what they read wears a page-type ink or a state colour', JSON.stringify(st && st.parts.map((x) => x.tone)));
  }
  // S3 — the detail rule holds for every item that reaches the band (the page's own too).
  {
    const it = M.needsItems(null, { extra: [{ id: 'k', reason: 'Over the window by ≈7.4k tokens.', detail: 'Over the window by ≈7.4k tokens. Choose a smaller reading budget.', fix: { label: 'Open the reading budget', attrs: { 'data-prj-act': 'budget-open' } } }] });
    ok(it.length === 1 && it[0].detail === 'Choose a smaller reading budget.', 'S3: an item\'s detail that repeats its reason drops the repeat (needsItems, every item)', JSON.stringify(it));
  }
  // m8 — a to-fix line with no press of its own opens its drawer: "Open its steps", no "…".
  {
    const d = demo();
    d.toFix.push({ tool: 'claude-code', kind: 'something-new', text: 'Claude Code needs something this app has no button for.', fixes: [] });
    const it = M.needsItems(d, { machineWord: 'Mac' }).find((x) => /no button for/.test(x.reason));
    ok(it && it.fix.label === 'Open its steps' && it.fix.attrs['data-prj-act'] === 'harness-open', 'm8: a line with no press opens its drawer — "Open its steps", never "Open its steps…" (no question is asked)', JSON.stringify(it && it.fix));
  }
  // The instructions line's own press (its pair's first, Copy the
  // instructions) is the item's fix — never "Open its steps" when the line
  // has a press (a line with no to-fix item of its own: an older server).
  {
    const d = P0('ready'); d.toFix = [];
    const it = M.needsItems(d, { machineWord: 'Mac' }).find((x) => x.id === 'save:claude-code');
    ok(it && /instructions don’t mention this project/.test(it.reason) && it.fix.attrs['data-setup-act'] === 'copy-block', 'a harness whose next line is its instructions: the item\'s ONE fix is that line\'s Copy the instructions', JSON.stringify(it && it.fix));
  }
  // m8 — a fix that opens a drawer does not end in "…" (that promises a question).
  {
    const bad = [];
    for (const { name, data } of PAYLOADS) for (const it of M.needsItems(data, { machineWord: 'Mac' })) {
      if (/…$/.test(it.fix.label) && !/choose-repo|use-repo/.test(JSON.stringify(it.fix.attrs))) bad.push(name + ': ' + it.fix.label);
    }
    ok(bad.length === 0, 'm8: no needs-you fix that only opens something ends in "…" ("Open its steps", not "Open its steps…")', bad.join(' | '));
  }
  // F5 — every needs-you fix carries a stable id (the drawer it opens hands focus back to it).
  {
    const items = needsOf(false);
    const band = whole(false, 'now', { needs: items });
    const ids = [...band.matchAll(/<button[^>]*\sid="(prj-need-[^"]+)"/g)].map((m) => m[1]);
    ok(ids.length === items.length && new Set(ids).size === ids.length && ids.every((id, i) => id === P.needsFixId(items[i], i)), 'F5: every fix in the band has its own stable id', ids.join());
    ok(whole(false, 'now', { needs: items }) === band, '…the same items draw the same ids (a repaint keeps the way back)');
  }
  // m6 — inside the harness drawer, amber is needs-you only: a line to FIX (or
  // the one tinted needs-you line), never a step merely to do or waiting.
  {
    const css = readFileSync(join(ROOT, 'src/public/next/shared/checklist.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const amber = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => /--status-attn|--st-need/.test(m[2])).map((m) => m[1].trim());
    ok(amber.length > 0 && amber.every((sel) => sel.split(',').every((x) => /fix|need|next/.test(x))), 'm6: the checklist\'s amber rules name only a line to fix / needs you (never a to-do or waiting mark)', amber.join(' | '));
  }
  // F5 / m11 — the shell's dismissReader (the REAL one, app.js): a way back to
  // a control that is gone lands on #main, never body; a reader opened from a
  // drawer brings the drawer back (afterDismiss) and places focus itself.
  {
    const APP = readFileSync(join(ROOT, 'src/public/next/app.js'), 'utf8');
    const run = (reader, ids) => {
      const focused = [];
      const el = (id) => ({ id, focus: () => focused.push(id) });
      const env = { state: { reader }, liveReaderScrim: () => null, resolvedMotionMs: () => 0, closeReader: () => { env.state.reader = null; },
        readerEpoch: 0, document: { getElementById: (id) => (ids.includes(id) ? el(id) : null) } };
      const scope = new Proxy({}, { has: (t, k) => typeof k === 'string' && k !== 'dismissReader',
        get: (t, k) => (k === Symbol.unscopables ? undefined : Object.prototype.hasOwnProperty.call(env, k) ? env[k] : globalThis[k]),
        set: (t, k, v) => { env[k] = v; return true; } });
      // eslint-disable-next-line no-new-func
      new Function('__scope', 'with (__scope) {\n' + liftSrc(APP, 'dismissReader') + '\nreturn dismissReader;\n}')(scope)();
      return focused;
    };
    ok(JSON.stringify(run({ returnFocusTo: 'prj-need-x' }, ['prj-need-x', 'main'])) === '["prj-need-x"]', 'CONTROL: the control that opened the drawer takes focus back');
    ok(JSON.stringify(run({ returnFocusTo: 'mem-setup-tool-codex' }, ['main'])) === '["main"]', 'F5: a way back to a control that is gone (a row on another tab) lands on #main, never body');
    let called = 0;
    ok(JSON.stringify(run({ returnFocusTo: 'row', afterDismiss: () => { called++; return true; } }, ['row', 'main'])) === '[]' && called === 1, 'm11: afterDismiss (the drawer comes back) places focus itself — no second focus');
    ok(JSON.stringify(run({ returnFocusTo: 'row', afterDismiss: () => false }, ['row', 'main'])) === '["row"]', '…and when it cannot, focus falls back to the way back');
  }
  // F7 — the sidebar's create door can step down (Projects: the band's fix owns the primary).
  {
    const SB = await import('../src/public/next/shared/sidebar.js');
    const h = SB.renderSidebarHead({ title: 'Projects', primary: { label: '+ New project', id: 'mem-new-project', kind: 'secondary' }, secondary: { label: 'Check again', id: 'mem-refresh' } });
    ok(/class="btn btn-secondary cur-sb-primary[^"]*" id="mem-new-project"/.test(h) && !/btn-primary/.test(h), 'F7: "+ New project" draws as a secondary on Projects (one primary per view)', h);
    ok(/btn-primary/.test(SB.renderSidebarHead({ title: 'Domains', primary: { label: 'New domain' } })), 'CONTROL: a place not yet migrated keeps its primary');
    // R8 / F7 (re-audit): the REAL renderSidebar (memory.js, lifted) — the
    // pin above built its own arguments, so the call site was unpinned.
    let drawn = '';
    const real = liftMem(['renderSidebar'], { renderSidebarHead: SB.renderSidebarHead, state: { loading: true },
      setSidebar: (html) => { drawn = html; }, gatedLoader: () => '', loadGate: null });
    real.renderSidebar(1);
    ok(/id="mem-new-project"/.test(drawn) && /class="btn btn-secondary[^"]*" id="mem-new-project"/.test(drawn) && !/btn-primary/.test(drawn),
      'F7 (R8): memory.js\'s own sidebar draws "+ New project" as a secondary — no primary in the Projects sidebar', drawn.slice(0, 400));
  }
}

// Retired v4.13.0 (What they read → read-wire.js): §G v4.11.1 (gate #11) — M.readBarModel / P.readBar / M.briefMeta and memory.js's
// briefMeta call site, deleted. One figure per thing is P4's: the Brief row says the picture's figure (test-what-they-read §2,
// "Brief meta: … its size in the picture's figure").

section('§20 v4.23.0 — promises of the three tabs, held on the one page and its panels');
{
  const S20 = (o = {}) => ({ ok: true, now: iso(0), window: { days: 7, from: iso(7 * 86400e3) }, totals: { saves: 2 }, partial: false,
    saves: [['full', 60e3], ['headline', 3600e3]].map(([kept, ago]) => ({ at: iso(ago), stream: 'claude-code', machine: 'studio-mac', computerKey: 'studio-mac', harnessId: 'claude-code', rowId: null, label: 'Claude Code', headline: 'Gallery map', bytes: 2048, kept, ...o })),
    streams: [{ stream: 'maps', machine: 'studio-mac', harnessId: 'antigravity', label: 'Antigravity', latestAt: iso(60 * 86400e3), headline: 'Maps research', saves: 2, role: 'older', ...o }] });
  // Escaping: a hostile name in every slot of the page and its panels.
  for (const H of ['<script>alert(1)</script>', 'x" onmouseover="alert(1)', "y' onfocus='alert(1)", '[[Wiki Link]] & <b>bold</b>']) {
    const data = demo();
    data.tools[0].label = H; data.physical[1].installs[0].names = [H]; data.physical[1].installs[0].primary = H; data.tools[3].saved.machine = H;
    const sv = S20({ stream: H, machine: H, computerKey: H, harnessId: H, label: H, headline: H });
    const need = { id: 'x', reason: H, detail: H, fix: { label: H, attrs: { 'data-prj-act': 'reload' } } };
    const html = [nowOf({ title: H, sentence: H, needs: [need], notices: [{ tone: 'info', title: H, line: H }], last: { by: H, text: '## Where things stand\n\n' + H, headline: H }, foot: { canContinue: H, howMuch: H } }),
      nowOf({ last: { by: H, text: null, headline: H } }),
      P.agentsPanel(agentsModel(true, null, data)), D.drawerMarkup(harnessDrawerOf(true, data.tools[0].id, data)),
      P.instructionsDrawerBody({ files: [{ name: H, kind: 'needs-you', word: 'old', readers: [H], diff: { added: [{ text: H, after: H }], missing: [{ text: H, after: H }] } }], folder: { display: H } }),
      P.saveDrawerBody(M.saveDrawerModel(sv.saves[1], sv.saves, { ok: true, kept: 'headline', replacedBy: { at: iso(1), headline: H } }, { machineName: (x) => x })),
      P.olderDrawerBody(M.olderHandoffsModel(sv, { pro: true, machineName: (x) => x })),
    ].join('\n');
    // A quote inside a text cannot end anything; inside an attribute it is &quot;.
    const attrs = [...html.matchAll(/<[a-z][^<>]*>/gi)].map((m) => m[0]);
    ok(html.includes(H.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')) && !/<script|<b>bold/i.test(html) && !attrs.some((a) => /\son(mouseover|focus)=/.test(a.replace(/"[^"]*"/g, '""'))), 'escaped everywhere: ' + H, attrs.filter((a) => /\son(mouseover|focus)=/.test(a.replace(/"[^"]*"/g, '""'))).slice(0, 2));
  }
  // Before the first save a press of the three steps is not offered a second time as a need.
  { const at = { 'data-setup-act': 'copy-block' }; const rail = { steps: [{ label: 'Give it the instructions', state: 'now' }], actions: [{ label: 'Copy the instructions', attrs: at }] };
    const h = nowOf({ rail, last: null, needs: [{ id: 'x', reason: 'No instructions', fix: { label: 'Copy the instructions', attrs: at } }, { id: 'y', tool: 'codex', reason: 'Codex has none', fix: { label: 'Copy the instructions', attrs: at } }] });
    ok((h.match(/data-setup-act="copy-block"/g) || []).length === 1 && !/No instructions/.test(words(h)) && /Codex has none/.test(words(h)) && /data-prj-act="harness-open"/.test(h), 'one press for one thing: the steps have it, a need of one agent leads to that agent', words(h).slice(0, 300)); }
  // Amber is needs-you only.
  const calm = nowOf({});
  ok(!/data-state="needs-you"|kit-count-need|kit-viz-need/.test(calm), 'nothing needs you: nothing amber on the page');
  ok(/data-state="needs-you"|kit-count-need/.test(nowOf({ needs: needsOf(false) })), 'CONTROL: with needs, amber is drawn');
  // Every picture has its words.
  for (const [k, h] of [['page', whole(false, 'now')], ['agents', whole(false, 'agents')]]) {
    const bare = [...h.matchAll(/<svg[^>]*>/g)].map((m) => m[0]).filter((x) => !/aria-hidden="true"/.test(x) && !(/role="img"/.test(x) && /aria-label/.test(x)));
    ok(bare.length === 0, k + ': a picture is decoration, or it has its label', bare.slice(0, 2));
  }
  // A save's drawer: an older one never claims, or shows, its text.
  const sv = S20(); const opt = { pro: true, machineName: (x) => (x === 'studio-mac' ? 'Studio' : x), isHere: () => false };
  const old = P.saveDrawerBody(M.saveDrawerModel(sv.saves[1], sv.saves, { ok: true, kept: 'headline', text: 'LEAKED TEXT' }, opt));
  ok(/only its headline is kept/.test(words(old)) && !/LEAKED TEXT/.test(old), 'an older save: "only its headline is kept", and no text even if a reply carried some', words(old));
  const now = M.saveDrawerModel(sv.saves[0], [sv.saves[0]], { ok: true, kept: 'full', text: '# Gallery map\n\nFilters ship behind a flag.' }, opt); now.md = (t) => '<p>' + t + '</p>';
  ok(/kept in full/.test(words(P.saveDrawerBody(now))) && /Filters ship behind a flag/.test(P.saveDrawerBody(now)) && /Studio/.test(words(P.saveDrawerBody(now))), 'the latest save: its full text, and where it was saved', words(P.saveDrawerBody(now)));
  // A skills folder is a fact, not a press that does nothing.
  const d = demo(); const skills = M.skillsFolders(d);
  const ag = P.agentsPanel(agentsModel(true, null, d));
  ok(skills.length > 0 && skills.every((x) => words(ag).includes(x.folder)) && !/data-kit-row-open="skills:/.test(ag), 'each skills folder is shown, and its row opens nothing');
  ok(!/\b(Next session|Recent sessions|Past sessions|work-stream)\b/.test(words([calm, ag, old].join(' '))), 'no retired word on the page or its panels');
}

section('§Q3 (v4.12.1) — never a raw host part where a computer is named');
{
  // A v4.12 server names each computer group (setup-check groupComputers →
  // machine-name.js computerNames). The rows' words, the reader's sentences
  // and the grid all take THAT name — never the machine folder's host part
  // (the owner's Pro row printed a raw host name before the save's age).
  const FXD = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'agents-setup');
  const d = JSON.parse(readFileSync(join(FXD, 'saved-both.json'), 'utf8'));
  const other = d.physical.find((g) => !g.thisComputer);
  other.name = 'Studio upstairs';
  d.physical.find((g) => g.thisComputer).name = 'Mac mini';
  const groups = S.physicalOf(d);
  ok(groups.find((g) => !g.thisComputer).name === 'Studio upstairs', 'Q3: physicalOf takes the server’s friendly name', JSON.stringify(groups.map((g) => g.name)));
  const rows = M.harnessListRows(d, { machineWord: 'computer' });
  const meta = rows.map((r) => r.meta).join(' | ');
  ok(/Studio upstairs · saved/.test(meta) && !/travel-air/.test(meta), 'Q3: the harness row’s meta names "Studio upstairs", never "travel-air"', meta);
  const html = P.agentsPanel(agentsModel(true, undefined, d));
  ok(!/travel-air/.test(html), 'Q3: the Agent harnesses panel (Pro) never prints the host part');
  // Control: a pre-v4.12 payload (no server name) keeps its short machine name.
  const old = JSON.parse(readFileSync(join(FXD, 'saved-both.json'), 'utf8'));
  ok(S.physicalOf(old).find((g) => !g.thisComputer).name === 'travel-air', 'Q3 control: with no server name (an older server), the short computer name as before');
}

// v4.18.0 (owner: never show the same information twice): an older Curator section is said ONCE.
section('v4.18.0 the instruction update is said once (Agent harnesses tab)');
{
  const { stateFix } = await import('../src/public/next/views/projects/doors.js');
  const files = ['AGENTS.md', 'CLAUDE.md'].map((name) => ({ name, kind: 'update', word: 'Update available · still works', door: stateFix('Update available · still works', { domain: 'd', project: 'p', part: 'instructions' }) }));
  for (const pro of [false, true]) {
    const html = P.agentsPanel({ ...agentsModel(pro), files });
    // v4.21.0 (the action chip): each file's state is ONE chip "◆ Update ›" that names "Update available" aloud.
    const chips = ['AGENTS.md', 'CLAUDE.md'].map((n) => (html.match(new RegExp('<button type="button" class="kit-mk-door kit-mk-need-act" data-state="needs-you" data-said="Update available"[^>]*aria-label="Update for ' + n.replace('.', '\\.') + ' \\(Update available\\), open Setup">', 'g')) || []).length);
    ok(chips.every((n) => n === 1) && !/>Update available</.test(html), (pro ? 'Pro' : 'Simple') + ': one "Update available" per file, said once (its action chip)', chips);
    ok(!/Update ready|Agent instructions/.test(html) && !/prj-update-ready/.test(html), '… and no second card');
    const fileRows = [...html.matchAll(/<div class="kit-row[^"]*"[^>]*>[\s\S]*?(?=<div class="kit-row|<p class="prj-reads-group|<\/div><\/section>|$)/g)].map((x) => x[0]).filter((r) => /(AGENTS|CLAUDE)\.md/.test(r) && /data-said="Update available"/.test(r));
    ok(!/data-su-open="update"/.test(html) && fileRows.length === 2 && fileRows.every((r) => (r.match(/<button/g) || []).length === 1 && /data-setup-door=/.test(r)), '… and each file\'s state is the press into Setup (v4.19.1, F47): no Update… button beside it', fileRows.map((r) => r.slice(0, 200)));
  }
}

// v4.24.0: where the files come from is said once over them; a file with something to know keeps its whole route.
{
  const R = await import('../src/public/next/shared/route.js');
  const now = Date.now();
  const git = (state, days) => R.routeOf(null, { route: 'git', via: null, at: new Date(now - days * 86400e3).toISOString(), from: null, state, detail: { branch: 'main', commit: 'a1b2c3d' } }, { now });
  const file = (name, route, readers) => ({ name, kind: 'ready', word: 'Up to date', readers, door: null, route });
  const read = (files) => P.readsSectionHtml({ files, skills: [], machineWord: 'computer' });
  const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const same = read([file('AGENTS.md', git('ok', 7), ['Antigravity', 'Codex', 'OpenCode']), file('CLAUDE.md', git('ok', 1), ['Claude app'])]);
  ok((text(same).match(/from the project’s repository/g) || []).length === 1 && !/kit-row-meta-tags/.test(same) && !/a1b2c3d/.test(same), 'two files from the repository: said once, no route beside the readers', text(same));
  ok(/read by Antigravity, Codex, OpenCode · changed 1 week ago/.test(text(same)) && /read by Claude app · changed/.test(text(same)), '… each row: who reads it, when it changed', text(same));
  const pro = P.readsSectionHtml({ files: [file('AGENTS.md', git('ok', 7), ['Codex']), file('CLAUDE.md', git('ok', 1), ['Claude app'])], skills: [], machineWord: 'computer', pro: true });
  ok((pro.match(/class="prj-reads-git" title="git main @ a1b2c3d"><span>git main @ a1b2c3d</g) || []).length === 2 && (text(pro).match(/from the project’s repository/g) || []).length === 1 && !/prj-reads-git/.test(same), 'Pro: branch and commit under each file, whole on hover; Default has neither', text(pro));
  const mixed = read([file('AGENTS.md', git('uncommitted', 0), ['Codex']), file('CLAUDE.md', git('ok', 1), ['Claude app'])]);
  ok(/read by Codex<\/span><span class="kit-route"/.test(mixed) && /not committed yet · your other computers won’t get it/.test(text(mixed).split('CLAUDE.md')[0].split('AGENTS.md')[1]), '… a file that is not committed says so on its own row, in full', text(mixed));
}

// v4.18.0: a file line says its state ONCE (never "AGENTS.md · Update available · still works: Update available").
{
  const html = P.instructionsDrawerBody({ pro: false, files: [{ name: 'AGENTS.md', kind: 'update', word: 'Update available · still works', readers: ['Codex'] }, { name: 'CLAUDE.md', kind: 'needs-you', word: 'old', readers: ['Claude'] }], folder: { display: 'f' } });
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ok((text.match(/Update available/g) || []).length === 1 && (text.match(/still works/g) || []).length === 1, 'the instructions drawer says "Update available · still works" once: ' + text.slice(0, 200));
  ok(!/\bold instructions\b[^.]*\bold instructions\b/.test(text) && !/: (Update available|Needs you)/.test(text), 'no file line repeats its state word');
}
// v4.26.0 (walk of 28 December): a task report in a wrong form is said in a person's words, never in the form an agent sends.
{
  const { sanitiseTaskReports } = await import('../src/brain/spec.js');
  const real = sanitiseTaskReports([{ id: 'T-001', state: 'needs-review' }]).notes;
  const card = M.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: real })[0];
  ok(card.tone === 'error' && card.line.startsWith('A task report was in a wrong form and was not kept. ') && !/\{|id:|"|tasks:/.test(card.line) && card.actions[0].attrs['data-words'].includes(real[0]), 'the red card says it in plain words, and the words for the agent keep the exact note: ' + card.line);
  ok(!/\{|tasks:/.test(M.journalNotes(real, 'trimmed')) && M.noteWords('tasks: T-004 commit dropped, it is not 7 to 40 hex characters') === 'One detail of the report on T-004 was in a wrong form and was not kept.', 'and so does the History line: ' + M.journalNotes(real, 'trimmed'));
}
console.log('\n' + (fail ? '✗' : '✓') + ' test-projects-page: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

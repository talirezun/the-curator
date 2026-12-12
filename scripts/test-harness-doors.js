#!/usr/bin/env node
/**
 * test-harness-doors.js — the agent harness setup, first release (v4.11;
 * owner decisions D1 · D2 · D7 · D10 and the D9 note, approved 2026-12-02;
 * acceptance pictures harness-surfaces/m1–m5). OFFLINE. Drives the REAL
 * adapter table, the install status's catalogue builder, the per-surface
 * detection (with injected probes), the pick step, both doors' markup and
 * the Agent harnesses tab's steps table over the 17 real setup payloads.
 *
 *   §1  D1   one entry per harness; EVERY surface carries a source, `verified`
 *            is derived from it, and a verified one names where that came
 *            from; every MCP harness has a "works in" record;
 *   §2  D1   the real two-setup cases: Claude app chat vs the Code tab,
 *            Gemini Code Assist in JetBrains vs Gemini CLI; the cases that
 *            turned out NOT separate (Cursor's grok, Windsurf plugins) are
 *            surfaces, not rows;
 *   §3  D7   the renames, with every old name still resolving to the same id;
 *   §4       the stale rows corrected (skills folders, instruction files,
 *            the Code tab's documented read of the chat's file, D9's dated
 *            note), each against what the setup check now READS;
 *   §5  D10  "Runs in …": Simple says only confirmed places; Pro also says
 *            the unconfirmed ones (marked) and marks what was found here;
 *   §6       the search: names, apps, editors and commands; never a place
 *            Simple would not name; well under 100 ms a keystroke;
 *   §7  D2   the two doors: who is listed where, the cross-door rows, the
 *            fold after three, escaping, one primary, no project words in
 *            the chat door, Try it never a state;
 *   §8  D10  the per-surface detection is read-only and names-only, and
 *            "can't tell" is null, never false;
 *   §9       the Agent harnesses tab over the real payloads: the line in
 *            both modes, and Simple/Pro parity (pageParityFaults);
 *   §10      the door on the Domain page's "···" menu.
 *   §11  B    ONE connect drawer (v4.11.1, pictures c1, c2): both doors in
 *            the same order of parts; a preview rail before a pick and the
 *            ring after; the rows that need you first, in Next session's
 *            order, ONE "Start here"; no "Two things", no negation line, no
 *            Claude-app paragraph in the body; no count chip of 1;
 *   §12  P    the owner's bug (2026-12-03): the Claude app and the Claude
 *            Code CLI are TWO products — the REAL install status over four
 *            fake homes (desktop only, CLI only, both, neither).
 */

import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './test-helpers/kit-dom.js';
import { pageParityFaults } from './test-helpers/pro-guard.js';
import * as A from '../src/brain/harness-adapters.js';
import * as HN from '../src/brain/harness-names.js';
import * as D from '../src/brain/harness-detect.js';
import * as HP from '../src/public/next/shared/harness-pick.js';
import * as M from '../src/public/next/views/projects/model.js';
import * as P from '../src/public/next/views/projects/page.js';
import * as CC from '../src/public/next/views/connect-chat-model.js';
import * as DP from '../src/public/next/views/domain/page.js';
import * as MI from '../src/public/next/views/mcp-install.js';
import { primaryCount } from '../src/public/next/shared/bands.js';
import { drawerContent } from '../src/public/next/shared/drawer.js';

process.env.CURATOR_TEST_INSTALL_HOME = process.env.CURATOR_TEST_INSTALL_HOME || mkdtempSync(path.join(os.tmpdir(), 'hd-home-'));
// §12 reads the REAL install status over fake homes: never the real user data.
process.env.CURATOR_TEST_USER_DATA_DIR = process.env.CURATOR_TEST_USER_DATA_DIR || mkdtempSync(path.join(os.tmpdir(), 'hd-ud-'));
const R = await import('../src/routes/mcp-install.js');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function ok(c, m, detail) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); }
}
function section(t) { console.log('\n' + t); }
const text = (html) => parse(html).textContent.replace(/\s+/g, ' ').trim();
const FX = path.join(ROOT, 'scripts/fixtures/agents-setup');
const payloads = readdirSync(FX).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(path.join(FX, f), 'utf8'))]);

const CAT = A.harnessCatalogue();
const byId = (id) => CAT.find((e) => e.id === id);
/** The catalogue as the status sends it, with a world of found/connected. */
const world = (found = [], connected = [], det = null) => R.statusCatalogue(
  CAT.filter((e) => e.adapter).map((e) => ({ id: e.id, status: connected.includes(e.id) ? 'connected' : 'manual', detected: found.includes(e.id) ? { by: 'app' } : { by: null } })),
  det);

// ═══════════════════════════════════════════════════════════════════════════
section('§1 D1 — one entry per harness; every surface is a fact with its source');
{
  const mcpIds = A.listHarnesses().filter((id) => A.adapterFor(id).mcpConfig);
  for (const id of mcpIds) {
    const r = A.harnessSurfaces(id);
    ok(!!r && Array.isArray(r.surfaces) && r.surfaces.length > 0, id + ': a "works in" record with at least one surface');
    if (!r) continue;
    for (const s of r.surfaces) {
      ok(A.FACT_SOURCES.includes(s.source) && s.verified === ['source', 'docs', 'observed', 'repo'].includes(s.source),
        id + ' › ' + s.label + ': source "' + s.source + '", verified ' + s.verified + ' (derived, never set by hand)');
      if (s.verified) ok(typeof s.ref === 'string' && s.ref.length > 8, id + ' › ' + s.label + ': a verified surface names where it was verified', s.ref);
      ok(A.SURFACE_KINDS.includes(s.kind), id + ' › ' + s.label + ': kind "' + s.kind + '" is a known kind');
      ok(!/ · /.test(s.label), id + ' › ' + s.label + ': the label carries no " · " (the line\'s own separator)');
    }
  }
  const listed = CAT.filter((e) => e.adapter);
  ok(new Set(CAT.map((e) => e.id)).size === CAT.length, 'no harness is listed twice');
  ok(listed.every((e) => e.surfaces.some((s) => s.verified)), 'every listed harness has at least one CONFIRMED place (else Simple would say nothing)',
    listed.filter((e) => !e.surfaces.some((s) => s.verified)).map((e) => e.id));
  ok(!byId('aider'), 'Aider (no MCP client) is in no door');
  ok(CAT.every((e) => e.useCases.length && e.useCases.every((u) => A.USE_CASES.includes(u))), 'every entry says which door lists it');
  // A product is never a surface's name: "VS Code" is a surface on many rows and a row nowhere.
  ok(!CAT.some((e) => /^(VS Code|JetBrains|Terminal)$/i.test(e.label)), 'no editor or terminal is a row of its own');
  // Throws: the surface vocabulary is closed.
  let threw = false;
  try { A.harnessSurfaces('codex').surfaces.push({}); } catch { threw = true; }
  ok(threw, 'the surfaces are frozen (a caller cannot add one)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 D1 — the real two-setup cases, and the two that are not');
{
  const cc = byId('claude-code'); const cd = byId('claude-desktop');
  // v4.11.1 (owner, 2026-12-03): TWO products. The Code tab is the Claude
  // app's (it loads claude_desktop_config.json); Claude Code is the CLI.
  // Retired pins: "Claude Code runs in the Claude app's Code tab (documented),
  // and works on projects"; "the Claude app's chat is a chat app: Your brain
  // only, one surface".
  ok(cc.surfaces.map((s) => s.id).join() === 'terminal,vscode,jetbrains' && cc.useCases.includes('project'), 'Claude Code (the CLI) runs in the Terminal, VS Code and JetBrains — never the Code tab — and works on projects', cc.surfaces.map((s) => s.id));
  ok(JSON.stringify(cd.useCases) === '["knowledge"]' && cd.surfaces.map((s) => s.id).join() === 'chat,code-tab', 'the Claude app holds its chat AND its Code tab (one file); its door is Your brain', cd.surfaces.map((s) => s.id));
  ok(HP.runsInWords(cd.surfaces) === 'Runs in the Claude app’s chat · its Code tab', 'B: "Runs in the Claude app’s chat · its Code tab" (was "Runs in Ask")', HP.runsInWords(cd.surfaces));
  ok(/covers its Chat and its Code tab/.test(cd.oneSetup) && /Terminal and VS Code read Claude Code/.test(cd.oneSetup),
    'the Claude app row says one install covers Chat and the Code tab, and that the Terminal and VS Code are Claude Code\'s own line (owner, 2026-12-02)');
  const gj = byId('gemini-jetbrains');
  ok(gj && gj.adapter === false && gj.sameAs === 'gemini-cli' && /own mcp\.json/.test(gj.ownSetup) && /can’t check it/.test(gj.ownSetup),
    'Gemini Code Assist in JetBrains: an extra pick with its own setup, said and never checked');
  ok(!A.adapterFor('gemini-jetbrains') && !HN.KNOWN_HARNESS_IDS.includes('gemini-jetbrains'), '…no adapter row and no saved-name product (nothing to check, nothing to save under)');
  ok(byId('cursor').surfaces.some((s) => s.id === 'grok' && s.verified) && !byId('grok'), 'Cursor\'s grok terminal shares ~/.cursor/mcp.json (docs.grok.com, 2026-12-02): a surface, not a row');
  ok(byId('windsurf').surfaces.some((s) => s.id === 'plugin' && s.verified) && !CAT.some((e) => /plugin/i.test(e.label)), 'the Windsurf plugin\'s Cascade reads the Devin file: a surface, not a row');
  // The search brings a pair up side by side, with one sentence.
  const two = HP.pickModel(world(), { door: 'project', query: 'Claude app' });
  // v4.11.1 (B): the why is each row's ⓘ, never a paragraph in the body.
  // Retired pin: '"Claude app" finds Claude Code AND the chat (as a Your-brain row), and says why there are two'.
  const twoHtml = HP.pickListHtml(two, {});
  ok(two.found.concat(two.others).some((e) => e.id === 'claude-code') && two.cross.some((e) => e.id === 'claude-desktop') && two.twoSetups === null
    && /data-explainer="connect\.claude-app"/.test(twoHtml) && !/data-part="two-setups"/.test(twoHtml),
    '"Claude app" finds Claude Code AND the Claude app; the difference is the rows\' ⓘ, no paragraph in the body', two.twoSetups);
  const g = HP.pickModel(world(), { door: 'project', query: 'gemini' });
  ok(g.others.some((e) => e.id === 'gemini-cli') && g.others.some((e) => e.id === 'gemini-jetbrains') && /own mcp\.json/.test(g.twoSetups || ''), '"gemini" finds both Gemini setups, and says why');
  ok(HP.pickModel(world(), { door: 'project', query: 'codex' }).twoSetups === null, 'control: one harness found, no two-setups sentence');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 D7 — the renames; every old name still resolves to the same harness');
{
  const want = { codex: 'Codex', 'claude-desktop': 'Claude app (chat)', windsurf: 'Devin Desktop (Windsurf)', 'copilot-cli': 'GitHub Copilot', cursor: 'Cursor' };
  for (const [id, label] of Object.entries(want)) {
    ok(A.adapterFor(id).label === label, id + ' is "' + label + '"', A.adapterFor(id).label);
    ok(HN.harnessId(label) === id && HN.normaliseHarness(id).label === label, '…and the saved-name table agrees both ways');
  }
  for (const [old, id] of [['OpenAI Codex CLI', 'codex'], ['Claude Desktop', 'claude-desktop'], ['Windsurf / Devin Desktop', 'windsurf'], ['GitHub Copilot CLI', 'copilot-cli'],
    ['Codex app', 'codex'], ['ChatGPT Codex', 'codex'], ['Devin Desktop', 'windsurf'], ['github copilot', 'copilot-cli'], ['Claude app (chat)', 'claude-desktop'], ['Claude app (Code tab)', 'claude-code']]) {
    ok(HN.harnessId(old) === id, '"' + old + '" → ' + id + ' (a save under it is the same work-stream)');
  }
  // Audit M4 (2026-12-02, orchestrator ruling): bare "Claude app" hosts two products, so it names neither.
  ok(!['claude-code', 'claude-desktop'].includes(HN.harnessId('Claude app')), 'bare "Claude app" is ambiguous (chat or Code tab) and merges with neither product', HN.harnessId('Claude app'));
  ok(HN.harnessId('Claude Code (Claude app)') === 'claude-code', 'control: "Claude Code (Claude app)" stays Claude Code (a trailing variant, never a merge)');
  ok(HN.HARNESS_ALIAS_COLLISIONS.length === 0, 'no alias names two products');
  ok(A.appNameFor('claude-desktop') === 'the Claude app' && A.appNameFor('cursor') === 'Cursor', 'a quit sentence quits the APP ("the Claude app"), whatever the row is called');
  // The words a person reads never say the retired names (comments aside).
  const views = ['src/public/next/views/mcp-install.js', 'src/public/next/views/projects/model.js', 'src/brain/mcp-install.js', 'src/routes/mcp-install.js', 'src/brain/mcp-bridge-status.js'];
  const said = views.flatMap((f) => readFileSync(path.join(ROOT, f), 'utf8').split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && /['"`][^'"`]*(Claude Desktop|OpenAI Codex CLI|Windsurf \/ Devin Desktop|GitHub Copilot CLI)/.test(l)).map((l) => f + ': ' + l.trim().slice(0, 90)));
  ok(said.length === 0, 'no string a person reads in the setup views says a retired name', said);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 the stale rows corrected — against what the setup check reads');
{
  const roots = (id) => A.skillRootsFor(id, { home: '/h', project: '/p' });
  const has = (id, dirs) => dirs.every((d) => roots(id).includes(d));
  ok(has('codex', ['/h/.agents']) && !roots('codex').includes('/h/.codex'), 'Codex reads ~/.agents/skills (learn.chatgpt.com) — not ~/.codex/skills', roots('codex'));
  ok(has('copilot-cli', ['/h/.copilot', '/h/.agents', '/p/.github']), 'GitHub Copilot: ~/.copilot/skills and ~/.agents/skills (docs.github.com)', roots('copilot-cli'));
  ok(has('cursor', ['/h/.agents', '/h/.cursor', '/h/.claude']), 'Cursor: ~/.agents/skills, ~/.cursor/skills, and ~/.claude/skills for compatibility', roots('cursor'));
  ok(has('cline', ['/h/.cline', '/h/.agents']), 'Cline: ~/.cline/skills and ~/.agents/skills (docs and the installed extension)', roots('cline'));
  ok(has('gemini-cli', ['/h/.gemini', '/h/.agents']) && has('kilo', ['/h/.kilo', '/h/.agents']) && has('goose', ['/h/.agents']) && has('windsurf', ['/h/.config/devin', '/h/.agents']) && has('zed', ['/h/.agents']),
    'Gemini CLI, Kilo, goose, Devin Desktop and Zed: their documented folders');
  const names = (id) => A.adapterFor(id).instructionFile.names.join();
  ok(names('cline') === 'AGENTS.md' && A.adapterFor('cline').instructionFile.verified, 'Cline reads AGENTS.md (verified; .clinerules in its note)');
  ok(names('goose') === 'AGENTS.md,.goosehints' && A.adapterFor('goose').instructionFile.verified, 'goose reads AGENTS.md then .goosehints (verified)');
  ok(names('kilo') === 'AGENTS.md' && A.adapterFor('kilo').instructionFile.verified, 'Kilo reads AGENTS.md (verified; CLAUDE.md is not named by its docs)');
  ok(names('windsurf') === 'AGENTS.md' && names('copilot-cli').startsWith('AGENTS.md'), 'Devin Desktop reads AGENTS.md; GitHub Copilot leads with AGENTS.md');
  const cc = A.adapterFor('claude-code').mcpConfig;
  ok(cc.readAlsoSource === 'docs' && /Documented/.test(cc.readAlsoNote) && /Terminal and VS Code do not/.test(cc.readAlsoNote), 'the Code tab\'s read of the chat\'s file is documented now, and says the Terminal and VS Code do not');
  const tr = A.adapterFor('gemini-cli').mcpConfig.transition;
  ok(tr && tr.date === '2026-06-18' && tr.posted === '2026-05-19' && /Antigravity CLI/.test(tr.text) && /Enterprise/.test(tr.text), 'D9: Gemini CLI carries a DATED note on the move to the Antigravity CLI');
  ok(byId('gemini-cli').transition && /Note \(2026-06-18\)/.test(text(HP.chosenHeadHtml(byId('gemini-cli')))), '…which the picked harness\'s head says, quietly, with its date');
  ok(A.adapterFor('windsurf').mcpConfig.user.map(A.displayTemplate)[0] === '~/.config/devin/mcp_config.json', 'Devin Desktop: its documented settings file is read first');
  // Every verifiedOn stamp is a real date.
  const stamps = A.listHarnesses().flatMap((id) => ['skillsTree', 'instructionFile'].map((k) => A.adapterFor(id)[k] && A.adapterFor(id)[k].verifiedOn).filter(Boolean));
  ok(stamps.length >= 10 && stamps.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)), 'the corrected facts carry their re-verification date', stamps);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 D10 — "Runs in …": Simple confirmed places only; Pro marks the rest and what was found');
{
  const k = byId('kilo').surfaces;
  ok(HP.runsInWords(k) === 'Runs in Terminal', 'Simple: Kilo runs in the Terminal (its VS Code and JetBrains sharing is not confirmed)');
  ok(HP.runsInWords(k, { pro: true }) === 'Runs in Terminal · VS Code (not confirmed) · JetBrains (not confirmed)', 'Pro: the unconfirmed places, marked');
  const det = byId('claude-code').surfaces.map((s) => ({ ...s, detected: s.id === 'terminal' ? true : s.id === 'vscode' ? false : null }));
  ok(HP.runsInWords(det) === 'Runs in Terminal · VS Code · JetBrains', 'Simple never says what was found (D10)', HP.runsInWords(det));
  ok(HP.runsInWords(det, { pro: true }) === 'Runs in Terminal (found here) · VS Code · JetBrains', 'Pro: "found here" only for true — false and can\'t-tell say nothing');
  ok(HP.runsInWords([]) === '' && HP.runsInWords([{ label: 'X', verified: false }]) === '', 'nothing confirmed: no line at all (never "Runs in" alone)');
  // Fix round B (audit minor 7): `observed` is verified for the table, but Simple names only documented places.
  ok(HP.runsInWords([{ label: 'Doc', verified: true, source: 'docs' }, { label: 'Seen', verified: true, source: 'observed' }]) === 'Runs in Doc', 'Simple: an `observed` place is never named, only a documented one');
  ok(/Seen \(found here\)|Seen/.test(HP.runsInWords([{ label: 'Seen', verified: true, source: 'observed', detected: true }], { pro: true })), 'Pro still lists the observed place');
  const ag = byId('antigravity').surfaces.find((s) => s.id === 'app');
  ok(ag && ag.verified === false && /not confirmed/.test(byId('antigravity').oneSetup), 'Antigravity: the App\'s settings file is unverified, and the one-setup line says so', byId('antigravity').oneSetup);
  ok(!/\bApp\b/.test(HP.runsInWords(byId('antigravity').surfaces)), '…so Simple does not say it runs in the App');
  ok(/not confirmed/.test(byId('copilot-cli').oneSetup) && /does not name the file/.test(byId('copilot-cli').oneSetup), 'GitHub Copilot: the shared file is marked not confirmed', byId('copilot-cli').oneSetup);
  ok(!A.surfaceSignals().some((s) => s.app === 'OpenCode.app'), 'OpenCode.app (no stated source) is never probed, so never "found here"');
  ok(A.surfaceSignals().every((sig) => { const s = A.harnessSurfaces(sig.harness).surfaces.find((x) => x.id === sig.surface); return s.verified === true || sig.app === 'Antigravity.app'; }) , 'every detect signal sits on a confirmed place, except the Antigravity App bundle (its name is known from APP_BUNDLES; its settings file is not)');
  ok(HP.oneSetupLead(byId('codex').surfaces) === 'One setup covers all three.' && HP.oneSetupLead(byId('zed').surfaces) === '', '"One setup covers all three." only where the vendor confirms several places');
  const head = text(HP.chosenHeadHtml(byId('codex')));
  ok(/Runs in Terminal · ChatGPT app · IDE extension/.test(head) && /One setup covers all three\./.test(head) && /~\/\.codex\/config\.toml/.test(head), 'the picked Codex (m2): where it runs, one setup, and the file', head);
  ok(/Codex cloud/.test(text(HP.chosenNoteHtml(byId('codex')))), '…and, quietly, what this setup does not cover');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the search — apps, editors and commands; under 100 ms');
{
  const hits = (q, door = 'project') => { const m = HP.pickModel(world(), { door, query: q }); return m.found.concat(m.others, m.cross).map((e) => e.id); };
  ok(hits('ChatGPT app').join() === 'codex' && hits('codex app').join() === 'codex', '"ChatGPT app" and "codex app" find Codex');
  ok(hits('agy').join() === 'antigravity', '"agy" finds Antigravity (its command)');
  const vs = hits('VS Code');
  ok(['claude-code', 'copilot-cli', 'cline', 'gemini-cli', 'windsurf'].every((id) => vs.includes(id)), '"VS Code" finds every harness with a confirmed VS Code place', vs);
  ok(!vs.includes('kilo') && !vs.includes('opencode'), '…and never one whose VS Code place is unconfirmed (Simple would not name it)', vs);
  ok(hits('grok').join() === 'cursor' && hits('Devin').join() === 'windsurf' && hits('Windsurf').join() === 'windsurf', 'grok → Cursor; Devin / Windsurf → Devin Desktop');
  ok(hits('  CLAUDE   code ').includes('claude-code') && hits('cla').includes('claude-code'), 'case, spaces and a word\'s start are folded');
  ok(hits('zzzz').length === 0 && HP.pickModel(world(), { door: 'project', query: 'zzzz' }).empty, 'no match is said, never an empty box');
  ok(hits('').length === CAT.filter((e) => e.useCases.includes('project')).length, 'no query: every harness that works on projects');
  const t0 = process.hrtime.bigint();
  const qs = 'An app, an editor or a command — VS Code ChatGPT claude agy'.split('');
  let q = '';
  for (let i = 0; i < 300; i++) { q = (q + qs[i % qs.length]).slice(-12); HP.pickListHtml(HP.pickModel(world(), { door: 'project', query: q }), {}); }
  const per = Number(process.hrtime.bigint() - t0) / 1e6 / 300;
  ok(per < 100, 'a keystroke (model + list markup) answers in ' + per.toFixed(2) + ' ms — under 100 ms (P7-12)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 D2 — the two doors');
{
  const w = world(['claude-code', 'antigravity', 'opencode', 'claude-desktop'], ['claude-code', 'claude-desktop']);
  const on = new Set(['claude-code']);
  const m = HP.pickModel(w, { door: 'project', onProject: on });
  ok(m.found.map((e) => e.id).join() === 'claude-code,antigravity,opencode', 'agent door: found on this computer first, this project\'s own first of all (m1)', m.found.map((e) => e.id));
  ok(!m.found.concat(m.others).some((e) => e.id === 'claude-desktop'), '…the Claude app\'s chat is not an agent harness here (no query, no row)');
  const html = HP.pickListHtml(m, { onProject: on, machineWord: 'Mac' });
  const t = text(html);
  ok(/Found on this Mac/.test(t) && /Others The Curator knows/.test(t), 'the two groups (m1)');
  ok(/On this project/.test(t) && /Not set up/.test(t), 'markers: On this project · Not set up');
  ok((html.match(/data-kit-row-open="pick:/g) || []).length === m.found.length + m.others.length && /<details/.test(html), 'every harness is a row that opens; the rest fold after three', (html.match(/data-kit-row-open="pick:/g) || []).length);
  const folded = parse(html).querySelectorAll('details');
  ok(folded.length === 1 && !folded[0].hasAttribute('open'), '…the fold is shut until opened');
  // v4.11.2 (E3): the fold is ONE labelled row — "N more · first names…" — never a run-on of every name.
  {
    const mm = HP.pickModel(world(['claude-code']), { door: 'project' });
    const sm = /<details class="[^"]*kit-pick-more[^"]*"[^>]*><summary[^>]*>([\s\S]*?)<\/summary>/.exec(HP.pickListHtml(mm, {}));
    const sum = sm ? { innerHTML: sm[1] } : null;
    const rest = mm.others.slice(HP.PICK_FOLD_AFTER);
    ok(rest.length > 5, 'E3: the catalogue folds more than five harnesses (the cut is exercised)', rest.length);
    const st = sum ? text(sum.innerHTML) : '';
    ok(!!sum && st.startsWith(rest.length + ' more') && st.includes(rest.slice(0, 5).map((e) => e.label).join(', ') + '…')
      && !st.includes(rest[rest.length - 1].label) && !st.includes(' · ' + rest[1].label),
      'E3: the fold\'s summary is one row "' + rest.length + ' more · first five names…", never every name', st);
  }
  const searched = HP.pickListHtml(HP.pickModel(w, { door: 'project', query: 'terminal' }), {});
  ok(!/<details/.test(searched), 'a search shows every match, unfolded');
  ok(primaryCount(html) === 0 && primaryCount(P.connectFlowHtml({ step: 'pick', pickHtml: HP.pickStepHtml({ listHtml: html }) })) === 0, 'the pick step has no primary (nothing is done yet)');
  const pickStep = P.connectFlowHtml({ step: 'pick', pickHtml: HP.pickStepHtml({ inputId: 'prj-pick-q', listHtml: html }), otherHtml: '<p>x</p>' });
  const doc = parse(pickStep);
  const input = doc.querySelector('input[type="search"]');
  ok(input && input.getAttribute('aria-labelledby') === 'prj-pick-q-label' && /Which do you use\?/.test(text(pickStep)), 'the agent door asks "Which do you use?" with one labelled search field (m1)');
  ok(doc.querySelector('[role="status"][aria-live="polite"]'), '…and a live region says how many match');
  // Escaping: a hostile catalogue entry.
  const evil = [{ id: 'x"><img src=x onerror=alert(1)>', label: '<script>alert(1)</script>', useCases: ['project'], surfaces: [{ id: 's', label: '<b>VS</b>', verified: true }], pickAliases: [], adapter: true }];
  const eh = HP.pickListHtml(HP.pickModel(evil, { door: 'project' }), {}) + HP.pickStepHtml({ query: '"><svg onload=1>' }) + HP.chosenHeadHtml({ surfaces: evil[0].surfaces, oneSetup: '<i>x</i>', outOfReach: [] }) + HP.chosenNoteHtml({ ownSetup: '<u>o</u>', outOfReach: ['<s>c</s>'] });
  const ed = parse('<div>' + eh + '</div>');
  ok(!/<script|<img|<svg onload|<b>|<i>x|<u>|<s>/.test(eh) && /&lt;script&gt;/.test(eh)
    && ed.querySelectorAll('script').length === 0 && ed.querySelectorAll('img').length === 0 && ed.querySelectorAll('b').length === 0,
  'every catalogue word and the query are escaped (no element is made from data)');

  // The chat door (Your brain, m5).
  const kd = HP.pickModel(w, { door: 'knowledge' });
  // Retired pin (v4.11.2, E4, picture c1): "chat door: chat apps first, then agent harnesses already connected here".
  ok(kd.found.map((e) => e.id).join() === 'claude-desktop' && kd.others.length === 0 && kd.cross.length === 0,
    'E4: the chat door lists chat apps only — no agent-harness group, even for one connected here', [kd.found.map((e) => e.id), kd.others.map((e) => e.id)]);
  {
    const kh = HP.pickListHtml(kd, { machineWord: 'Mac' });
    ok(!/Agent harness/.test(text(kh)) && /Others/.test(text(kh)) && kh.includes('data-kit-row-open="pick:' + HP.CHAT_OTHER_ID + '"')
      && /Another chat app \(MCP\)/.test(text(kh)) && /You paste the setup text into it/.test(text(kh)),
      'E4: …and an "Others" row: "Another chat app (MCP) · You paste the setup text into it", which opens', text(kh));
    const om = CC.chatDoorModel({ step: 'app', id: HP.CHAT_OTHER_ID }, w, { platform: 'darwin', tools: [], manualSnippets: { 'claude-desktop': '{"mcpServers":{"my-curator":{"command":"x"}}}' } }, { domainCount: 2, machineWord: 'Mac' });
    const oh = CC.chatDoorHtml(om);
    ok(/Copy the setup text/.test(text(oh)) && oh.includes('data-part="other-setup"') && /mcpServers/.test(text(oh)) && /Another app/.test(text(oh))
      && (oh.match(/data-part="cross-door"/g) || []).length === 1,
      'E4: opened, it shows the setup text to paste with Copy, the skill and the question, and ONE line to the other door', text(oh));
    const pk = CC.chatDoorHtml(CC.chatDoorModel({ step: 'pick', query: '' }, w, { platform: 'darwin', tools: [], manualSnippets: {} }, { machineWord: 'Mac' }));
    ok((pk.match(/data-part="cross-door"/g) || []).length === 1, 'E4: the pick step has ONE quiet line to the other door');
  }
  ok(HP.pickModel(w, { door: 'knowledge', query: 'codex' }).cross.map((e) => e.id).join() === 'codex', '…a harness not connected here appears only when searched, as an Agents\'-brain row');
  const status = { platform: 'darwin', tools: [{ id: 'claude-desktop', status: 'not-installed', installer: 'file', detected: { by: 'app' } }], manualSnippets: { 'claude-desktop': '{}' } };
  const pick = CC.chatDoorHtml(CC.chatDoorModel({ step: 'pick', query: '' }, w, status, { domainCount: 3, machineWord: 'Mac' }));
  // v4.11.1 (B, picture c1). Retired pin: "the chat door says it plainly: no project, no instruction file, no first save (m5)".
  ok(/Which app\?/.test(text(pick)) && /Add the skill/.test(text(pick)) && !/Teach it|Two things|No project, no instruction file/.test(text(pick)),
    'the chat door: Which app? · Connect · Add the skill · Try it — no "Two things" sentence, no negation line (B)', text(pick));
  ok(CC.chatDoorHtml(CC.chatDoorModel({ step: 'pick' }, null, null, {})).includes('aria-busy="true"'), 'before the catalogue lands: a skeleton, never a blank wait');
  const appW = world(['claude-desktop'], []);
  const am = CC.chatDoorModel({ step: 'app', id: 'claude-desktop' }, appW, status, { domainCount: 3, machineWord: 'Mac' });
  const ah = CC.chatDoorHtml(am);
  const at = text(ah);
  ok(/Connected to The Curator/.test(at) && /Knows how to use The Curator/.test(at) && /Try it/.test(at), 'two things and a question (m5)');
  ok(!/instruction file|AGENTS\.md|CLAUDE\.md|first save|this project/i.test(at), 'the chat app\'s steps never ask about a project, a file or a save', at);
  ok(am.skill.kind === 'unknown' && am.skill.unseen === true && /can’t be checked here/.test(at), 'the skill on the Claude account: can\'t be checked here, never green');
  ok(am.connect.action && am.connect.action.label === 'Connect' && am.connect.action.kind === 'primary' && primaryCount(ah) === 1, 'Connect is the ONE primary — the existing installer (preview, backup), no new write path');
  ok(/name your 3 domains/.test(at) && /What domains are in my Curator\?/.test(at), 'Try it: the question, and what the answer should name');
  const connected = CC.chatDoorModel({ step: 'app', id: 'claude-desktop' }, world(['claude-desktop'], ['claude-desktop']), { ...status, tools: [{ ...status.tools[0], status: 'connected' }] }, { domainCount: 3 });
  ok(connected.connect.kind === 'ready' && connected.connect.action === null && primaryCount(CC.chatDoorHtml(connected)) === 0, 'connected: ✓, no button — and no invented primary');
  ok(connected.rail[1].state === 'done' && connected.rail[2].state === 'now' && connected.rail[3].state === 'todo', '…the rail: Connect done; the step now (a ring, V-1) is the next; Add the skill and Try it never marked done (nothing here can prove them)');
  const copyOnly = CC.chatDoorModel({ step: 'app', id: 'claude-desktop' }, appW, { platform: 'linux', tools: [{ ...status.tools[0], status: 'manual' }], manualSnippets: status.manualSnippets }, {});
  ok(copyOnly.connect.action && copyOnly.connect.action.label === 'Copy the entry' && copyOnly.connect.action.kind === 'primary', 'where The Curator cannot write (a copy-only row): Copy the entry, the one thing to do');
  // Retired pin (B): "Agents’ brain › Connect an agent harness" as the link's words.
  ok(at.includes(HP.CROSS_TO_AGENT + ' Connect an agent harness') && /Connect a chat app/.test(P.CONNECT_LABEL === 'Connect an agent harness' ? HP.CHAT_DOOR : ''), 'each door links to the other in one quiet line', at);
  ok(CC.tryAnswerWords(0) === 'the answer should say there are no domains yet' && CC.tryAnswerWords(1) === 'the answer should name your one domain', 'the expected answer counts honestly');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 D10 — per-surface detection: read-only, names only, null is "can\'t tell"');
{
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'hd-apps-'));
  mkdirSync(path.join(tmp, 'Claude.app'));
  const reads = [];
  const deps = {
    appsDirs: [tmp],
    readdir: (d) => { reads.push(d); return ['anthropic.claude-code-2.1.322-darwin-arm64', 'saoudrizwan.claude-dev-4.1.26', 'extensions.json']; },
  };
  const r = D.detectSurfaces({ home: '/home/x', clis: { checked: true, byBin: { claude: '/usr/local/bin/claude' } }, deps });
  ok(r.byHarness['claude-code'].terminal === true && !('code-tab' in r.byHarness['claude-code']) && r.byHarness['claude-code'].vscode === true, 'Claude Code: the command and the extension folder are each found (the app bundle is the Claude app\'s)');
  ok(r.byHarness['claude-desktop'].chat === true && r.byHarness['claude-desktop']['code-tab'] === true && r.byHarness.cline.vscode === true, 'the Claude app (Claude.app: its chat and its Code tab) and Cline\'s extension');
  ok(r.byHarness.codex.terminal === false && r.byHarness.cursor.editor === false, 'absent here: false');
  ok(!('chatgpt-app' in r.byHarness.codex) && !('jetbrains' in (r.byHarness['claude-code'])), 'a surface with no verified signal is not probed at all (it stays null downstream)');
  ok(reads.length === 1 && reads[0] === path.join('/home/x', '.vscode', 'extensions'), 'one directory listing, ~/.vscode/extensions — names only, no file is opened', reads);
  const blind = D.detectSurfaces({ home: '/home/x', clis: { checked: false, byBin: {} }, deps: { appsDirs: [], readdir: () => { const e = new Error('no'); e.code = 'EACCES'; throw e; } } });
  ok(blind.byHarness['claude-code'].terminal === null && blind.byHarness['claude-code'].vscode === null, 'a shell or folder that could not be read: null, never "not here"');
  const none = D.detectSurfaces({ home: '/home/x', clis: { checked: true, byBin: {} }, deps: { appsDirs: [], readdir: () => { const e = new Error('no'); e.code = 'ENOENT'; throw e; } } });
  ok(none.byHarness['claude-code'].vscode === false, 'no ~/.vscode/extensions at all: the extension is not here (false)');
  ok(D.surfaceBins().every((b) => /^[a-z0-9][a-z0-9._-]*$/.test(b)) && D.surfaceBins().includes('agy'), 'the commands asked of the login shell are plain names (never interpolated)');
  const cat = R.statusCatalogue([{ id: 'claude-code', status: 'connected', detected: { by: 'cli' } }], r);
  const ccE = cat.find((e) => e.id === 'claude-code');
  ok(ccE.found === true && ccE.connected === true && ccE.surfaces.find((s) => s.id === 'jetbrains').detected === null && ccE.surfaces.find((s) => s.id === 'terminal').detected === true, 'the status catalogue carries found, connected and each surface\'s reading (null where it cannot tell)');
  ok(R.statusCatalogue([], null).every((e) => e.surfaces.every((s) => s.detected === null)), 'off a Mac (no detection): every surface is null');
  const src = readFileSync(path.join(ROOT, 'src/brain/harness-detect.js'), 'utf8');
  const fnBody = src.slice(src.indexOf('export function detectSurfaces'), src.indexOf('// WINDOWS (v3.86.0)'));
  ok(!/readFileSync|writeFile|spawn|execFile/.test(fnBody), 'detectSurfaces reads no file content, writes nothing and spawns nothing');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 the Agent harnesses tab — "Runs in …" over the real payloads, Simple/Pro parity');
{
  const withSurfaces = (d) => ({ ...d, tools: (d.tools || []).map((t) => {
    const sf = A.harnessSurfaces(t.id);
    return sf ? { ...t, surfaces: sf.surfaces.map(A.surfaceJson) } : t;
  }) });
  let rows = 0;
  for (const [name, d0] of payloads) {
    const d = withSurfaces(d0);
    const found = { 'claude-code': { terminal: true, vscode: false } };
    const simple = M.stepsTableModel(d, { machineWord: 'Mac', pro: false, found });
    const pro = M.stepsTableModel(d, { machineWord: 'Mac', pro: true, found });
    for (const r of simple.rows) {
      const t = d.tools.find((x) => x.id === r.tool);
      const sf = t && t.surfaces ? t.surfaces : [];
      if (!sf.length) continue;
      rows++;
      ok(r.sub.includes(HP.runsInWords(sf)), name + ' › ' + r.name + ': Simple says where it runs');
      ok(!/not confirmed|found here/.test(r.sub), name + ' › ' + r.name + ': …and nothing about what was found (Simple)');
      const pr = pro.rows.find((x) => x.tool === r.tool);
      if (r.tool === 'claude-code') ok(/Terminal \(found here\)/.test(pr.sub) && !/VS Code \(found here\)/.test(pr.sub), name + ' › Claude Code: Pro marks the Terminal found here, never VS Code (false)');
    }
    const sHtml = P.agentsPanel({ pro: false, state: 'ok', machineWord: 'Mac', table: simple, files: [], notices: [] });
    const pHtml = P.agentsPanel({ pro: true, state: 'ok', machineWord: 'Mac', table: pro, files: [], notices: [] });
    const faults = pageParityFaults({ simpleTabs: { agents: sHtml }, proTabs: { agents: pHtml } });
    ok(faults.length === 0, name + ': Simple and Pro, two layouts of one model (pageParityFaults over the real agentsPanel)', faults.join(' | '));
  }
  ok(rows >= 17, 'control: rows with surfaces were drawn (' + rows + ')');
  const legacy = M.stepsTableModel(payloads[0][1], { machineWord: 'Mac' });
  ok(legacy.rows.every((r) => !/Runs in/.test(r.sub)), 'an older server (no surfaces): no line, never an invented place');
  // The table's sub stays plain text (gate #9: never pills).
  const anyD = withSurfaces(payloads[0][1]);
  const tableHtml = P.agentsPanel({ pro: false, state: 'ok', machineWord: 'Mac', table: M.stepsTableModel(anyD, { machineWord: 'Mac' }), files: [], notices: [] });
  ok(/Runs in /.test(text(tableHtml)) && !/kit-tag[^-]/.test(tableHtml.slice(tableHtml.indexOf('Runs in') - 200, tableHtml.indexOf('Runs in') + 200)), '"Runs in …" is a plain line, not tags');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 the chat door: the foot of Your brain\'s sidebar (B-10, integration 2026-12-02)');
{
  // ONE entry point on the page: the "···" menu no longer carries it.
  ok(!DP.domainMenuOptions({}).some((o) => o.value === 'connect-chat') && !DP.domainMenuOptions({ offerChat: true }).some((o) => o.value === 'connect-chat'),
    'the domain page\'s "···" menu never offers Connect a chat app (retired by name: "…sits before Delete")');
  // The foot the Domains view installs, run for real: its row, and its press opens the drawer.
  const dm = readFileSync(path.join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  const at = dm.indexOf('setYourBrainSidebarFoot({');
  let i = dm.indexOf('{', at), d = 0;
  for (; i < dm.length; i++) { if (dm[i] === '{') d++; else if (dm[i] === '}') { d--; if (d === 0) { i++; break; } } }
  const SF = await import('../src/public/next/views/domain/sidebar-foot.js');
  // v4.11.2 (E11): the foot reads the cached catalogue and, when there is none, loads it ONCE.
  let cat = null; let loads = 0; let landed = null;
  const env = { cat: () => cat, load: () => { loads++; return { then: (f) => { landed = f; return { catch() {} }; } }; } };
  let heard = null;
  const make = () => new Function('sidebarFootRowHtml', 'chatFootLine', 'cachedCatalogue', 'loadCatalogue', 'thisMachine', 'footState', 'onCatalogue',
    'return (' + dm.slice(dm.indexOf('{', at), i) + ');')(SF.sidebarFootRowHtml, CC.chatFootLine, env.cat, env.load, () => 'Mac',
    { el: null, reads: 0, pending: false, failed: false, subscribed: false }, (f) => { heard = f; });
  const foot = make();
  const before = SF.setYourBrainSidebarFoot(foot);
  const html = SF.yourBrainSidebarFootHtml({});
  ok(/id="dm-chat-app-door"/.test(html) && /Connect a chat app/.test(html), 'the foot draws the Connect a chat app row (focus returns to dm-chat-app-door)');
  let handler = null;
  const btn = { addEventListener: (t, f) => { if (t === 'click') handler = f; } };
  const el = { querySelector: (q) => (q === '[data-yb-foot-open]' ? btn : null) };
  foot.bind(el, {});
  // v4.17.0 (owner A8): the press is a DOOR into Setup › Connect your AI agent
  // (the chat-app flow) — the one document listener's, so the foot binds no click.
  const door = /data-setup-door="([^"]*)"/.exec(html);
  ok(!handler && door && JSON.parse(door[1].replace(/&quot;/g, '"')).flow === 'chat-app' && JSON.parse(door[1].replace(/&quot;/g, '"')).section === 'connect',
    'pressing it opens Setup › Connect your AI agent at the chat-app flow (a door; no drawer, no Settings)', door && door[1]);
  {
    ok(/Use this brain from the Claude app/.test(foot.render()), 'E11: before any reading the foot says what it is for, no state (P11)');
    ok(loads === 1, 'E11: …and its bind starts ONE read of the install status', loads);
    let line = null;
    const el2 = { isConnected: true, querySelector: (q) => (q === '[data-yb-foot-open]' ? btn : q === '[data-yb-foot-line]' ? { set textContent(v) { line = v; } } : null) };
    foot.bind(el2, {});
    ok(loads === 1, 'E11: a second paint does not read again', loads);
    landed && landed({ ok: true, catalogue: world(['claude-desktop'], ['claude-desktop']) });
    ok(line === 'Claude app connected', 'E11 / L7: the reading patches the foot painted LAST (the second bind\'s, connected)', line);
    const f2 = make(); let line2 = null;
    f2.bind({ isConnected: true, querySelector: (q) => (q === '[data-yb-foot-open]' ? btn : q === '[data-yb-foot-line]' ? { set textContent(v) { line2 = v; } } : null) }, {});
    landed({ ok: true, catalogue: world([], []) });
    ok(line2 === 'None yet on this computer', 'E11: when the reading lands the line is patched in place to the state (A26: "this computer")', line2);
    cat = world(['claude-desktop'], ['claude-desktop']);
    ok(/Claude app connected/.test(f2.render()) && /data-yb-foot-line/.test(f2.render()), 'E11: with the reading cached, the row draws "Claude app connected"');
    // L7 (v4.11.2 fix round): a connect or a disconnect in the chat drawer re-reads; the foot hears it.
    ok(typeof heard === 'function', 'L7: the foot listens for every new reading (onCatalogue)');
    heard && heard(world([], []));
    ok(line2 === 'None yet on this computer', 'L7: a disconnect (a new reading) repaints the line without a navigation', line2);
    heard && heard(world(['claude-desktop'], ['claude-desktop']));
    ok(line2 === 'Claude app connected', 'L7: …and a connect repaints it back', line2);
    // L7: a FAILED first read is tried once more on the next paint, and only once.
    cat = null;
    const f3 = make(); const n0 = loads;
    const el3 = { isConnected: true, querySelector: (q) => (q === '[data-yb-foot-open]' ? btn : null) };
    f3.bind(el3, {}); landed({ ok: false, message: 'offline' });
    f3.bind(el3, {});
    ok(loads === n0 + 2, 'L7: a failed first read is tried again on the next paint', loads - n0);
    landed({ ok: false, message: 'offline' });
    f3.bind(el3, {}); f3.bind(el3, {});
    ok(loads === n0 + 2, 'L7: …once — a second failure does not read on every paint', loads - n0);
    // L7: the real catalogue module tells its listeners on every fresh answer (the drawer's apply re-reads fresh).
    const HC = await import('../src/public/next/views/harness-catalogue.js');
    HC.__resetCatalogue();
    const fetchBefore = globalThis.fetch; let gen = 0; const got = [];
    globalThis.fetch = async () => { gen++; const body = JSON.stringify({ tools: [], catalogue: [{ id: 'g' + gen }] });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(body), text: async () => body }; };
    try {
      HC.onCatalogue((c) => got.push(c && c[0] && c[0].id));
      await HC.loadCatalogue(); await HC.loadCatalogue(); await HC.loadCatalogue({ fresh: true });
      ok(got.join() === 'g1,g2', 'L7: harness-catalogue tells its listeners each NEW answer (a cached answer is not news)', got.join());
    } finally { globalThis.fetch = fetchBefore; HC.__resetCatalogue(); }
  }
  SF.setYourBrainSidebarFoot(before === undefined ? null : before);
  // v4.17.0 (owner A8): Settings has no Agents tab; it links to no connect flow.
  const st = readFileSync(path.join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
  ok(!/'data-mcpi-act': 'to-chat-app'/.test(st) && !/requestConnectChat/.test(st), 'Settings no longer carries a Connect a chat app link (the Agents tab is Setup\'s)');
}


// ═══════════════════════════════════════════════════════════════════════════
section('§11 B — one connect drawer: the order of parts, the rail, Next session\'s order, one "Start here"');
{
  const whole = (p) => p.drawer.headHtml + p.bodyHtml + p.drawer.footHtml;
  const PARTS = [['kicker', 'kit-drawer-kicker'], ['title', 'kit-drawer-title'], ['state line', 'kit-drawer-state'], ['preview rail', 'data-rail-kind="preview"'],
    ['question', 'kit-pick-q'], ['search', 'type="search"'], ['list', 'kit-pick-results'], ['one line to the other door', 'data-part="cross-door"'], ['Close', 'data-drawer-close']];
  const order = (html) => PARTS.map(([n, k]) => [n, html.indexOf(k)]);
  const inOrder = (html) => { const o = order(html); return o.every(([, i], j) => i !== -1 && (j === 0 || i > o[j - 1][1])); };
  const d0 = payloads.find(([n]) => n === 'block-in-gemini-md-only')[1];
  const ids = (d0.tools || []).map((t) => t.id);
  const w = world(ids, ids);
  const o = { pro: false, machineWord: 'Mac' };
  const sl = M.connectStateLine(d0, o);
  const am = HP.pickModel(w, { door: 'project', onProject: new Set(ids), states: M.harnessStates(d0, o), needOrder: M.needOrderIds(d0, o) });
  const agent = whole(drawerContent({ kicker: 'agent harness', brain: 'agents', title: P.CONNECT_LABEL, marker: sl.marker, line: sl.line,
    body: P.connectFlowHtml({ step: 'pick', pickHtml: HP.pickStepHtml({ inputId: 'prj-pick-q', listHtml: HP.pickListHtml(am, { onProject: new Set(ids), machineWord: 'Mac' }) }), otherHtml: HP.crossLineHtml('project') }) }));
  const cw = world(['claude-desktop'], []);
  const csl = CC.chatStateLine(cw, { machineWord: 'Mac' });
  const chat = whole(drawerContent({ kicker: 'chat app', brain: 'you', title: HP.CHAT_DOOR, marker: csl.marker, line: csl.line,
    body: CC.chatDoorHtml(CC.chatDoorModel({ step: 'pick' }, cw, null, { machineWord: 'Mac' })) }));
  ok(inOrder(agent), 'Connect an agent harness: kicker → title → state line → preview rail → question → search → list → one line to the other door → Close', order(agent));
  ok(inOrder(chat), 'Connect a chat app: the SAME order of parts', order(chat));
  for (const [name, h] of [['agent', agent], ['chat', chat]]) {
    ok((h.match(/data-part="cross-door"/g) || []).length === 1, name + ' door: exactly ONE quiet line to the other door');
    ok(!/kit-steps-item is-now|aria-current="step"/.test(h), name + ' door: before a pick the rail is a preview — nothing marked, no ring');
    ok(!/Two things|No project, no instruction file|holds two different things|data-part="two-setups"/.test(h) && !h.includes(P.CONNECT_PROMISE),
      name + ' door: no "Two things", no negation line, no Claude-app paragraph, no promise paragraph in the body');
  }
  ok(/Needs you/.test(text(agent)) && /2 need a step/.test(text(agent)), 'the agent door\'s state line counts what needs you', text(agent).slice(0, 200));
  // v4.11.2 (gate F5): ONE empty-state word in the header and the rows — "Not set up" (was "Not yet" in the header).
  ok(!/Not yet/.test(text(chat)) && /Not set up/.test(text(chat).split('No chat app connected')[0]) && /No chat app connected on this Mac/.test(text(chat)), 'F5: the chat door\'s state line says "Not set up" (the rows\' word), never "Not yet"', text(chat).slice(0, 160));
  // v4.11.2 (E11): the sidebar foot's line is the same reading, said shortly — and nothing before the reading.
  ok(CC.chatFootLine(null, { machineWord: 'Mac' }) === null, 'E11: before the reading the foot draws no state (P11)');
  ok(CC.chatFootLine(world([], []), { machineWord: 'Mac' }) === 'None yet on this Mac', 'E11: no chat app connected → "None yet on this Mac"');
  ok(CC.chatFootLine(world(['claude-desktop'], ['claude-desktop']), { machineWord: 'Mac' }) === 'Claude app connected', 'E11: the Claude app connected → "Claude app connected"', CC.chatFootLine(world(['claude-desktop'], ['claude-desktop']), { machineWord: 'Mac' }));
  ok(CC.chatFootLine(world(['claude-code'], ['claude-code']), { machineWord: 'Mac' }) === 'None yet on this Mac', 'E11: an agent harness connected is not a chat app');
  // After a pick: step 1 ✓ with the name and Change; the ring on step 2.
  const ap = P.connectFlowHtml({ step: 'computer', chosen: { id: 'codex', label: 'Codex' } });
  const items = parse(ap).querySelectorAll('.kit-steps-item');
  ok(items[0].getAttribute('data-step-state') === 'done' && /Codex/.test(items[0].textContent) && items[1].getAttribute('data-step-state') === 'now'
    && /data-prj-connect="back"/.test(ap) && /Change/.test(text(ap)) && !/Pick another agent harness/.test(ap),
  'agent door after a pick: step 1 ✓ "Codex", Change, and the ring moves to step 2 (retired: "Pick another agent harness")');
  const cp = CC.chatDoorHtml(CC.chatDoorModel({ step: 'app', id: 'claude-desktop' }, cw, null, { machineWord: 'Mac' }));
  const ci = parse(cp).querySelectorAll('.kit-steps-item');
  ok(ci[0].getAttribute('data-step-state') === 'done' && /Claude app/.test(ci[0].textContent) && ci[1].getAttribute('data-step-state') === 'now' && /data-cc-act="change"/.test(cp),
    'chat door after a pick: step 1 ✓ with its name, Change, the ring on Connect');
  // Next session's order and ONE "Start here", over the real payloads.
  let lists = 0;
  for (const [name, d] of payloads) {
    const tids = (d.tools || []).map((t) => t.id);
    const need = M.needOrderIds(d, o);
    const states = M.harnessStates(d, o);
    const m = HP.pickModel(world(tids, tids), { door: 'project', onProject: new Set(tids), states, needOrder: need });
    const html = HP.pickListHtml(m, { onProject: new Set(tids), machineWord: 'Mac' });
    const doc = parse(html);
    const needRows = m.found.filter((e) => states.get(e.id) && states.get(e.id).kind === 'needs-you').map((e) => e.id);
    const firstNeedItem = M.needsItems(d, o).find((it) => (it.tools || []).length);
    ok(JSON.stringify(m.found.slice(0, needRows.length).map((e) => e.id)) === JSON.stringify(needRows) && JSON.stringify(needRows) === JSON.stringify(need.filter((id) => needRows.includes(id))),
      name + ': the rows that need you come first, in Next session\'s order', [m.found.map((e) => e.id), need]);
    const starts = (html.match(/>Start here</g) || []).length;
    ok(need.length ? starts === 1 && m.startHere === need[0] && (!firstNeedItem || firstNeedItem.tools[0] === need[0]) : starts === 0,
      name + ': exactly ONE "Start here", on Next session\'s first harness that needs you', [starts, m.startHere, need]);
    ok(need.length === 0 || doc.querySelector('[data-kit-row="pick:' + need[0] + '"]').textContent.includes('Start here'), name + ': …on that row');
    for (const e of m.found) {
      const st = states.get(e.id);
      const cell = doc.querySelector('[data-kit-row="pick:' + e.id + '"] .kit-row-status');
      ok(st && cell && cell.textContent.includes(st.word || ''), name + ' › ' + e.id + ': the row says its Projects state ("' + (st && st.word) + '")');
    }
    lists++;
  }
  ok(lists === payloads.length && lists >= 17, 'control: every real payload drawn (' + lists + ')');
  // A group's count only when it is more than 1.
  const grp = parse(HP.pickListHtml(HP.pickModel(world(['codex'], []), { door: 'project' }), {})).querySelector('[id="kit-pick-found"] h3');
  ok(grp && !grp.querySelector('.kit-count') && /Found on this computer/.test(grp.textContent), 'a group of ONE shows no count chip', grp && grp.outerHTML);
  const many = parse(HP.pickListHtml(HP.pickModel(world(['codex', 'cursor'], []), { door: 'project' }), {})).querySelector('[id="kit-pick-found"] h3 .kit-count');
  ok(many && /2/.test(many.textContent), 'control: a group of two shows its count');
  // The Claude-app paragraph is the rows' ⓘ.
  const cl = HP.pickListHtml(HP.pickModel(world(['claude-code', 'claude-desktop'], ['claude-code']), { door: 'knowledge', query: 'claude' }), {});
  ok((cl.match(/data-explainer="connect\.claude-app"/g) || []).length >= 1 && !/data-part="two-setups"/.test(cl), 'the Claude app / Claude Code difference is an ⓘ on their rows, never a body paragraph');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§12 P — the Claude app and the Claude Code CLI are TWO products (real install status, four fake homes)');
{
  // The owner's shape (2026-12-03): the Claude app's file holds my-curator as
  // the app's own launcher, NO args — and, as such a file can, a value the
  // installer will not rewrite (a 17-digit number), so the installer reads it
  // as cant-read. ~/.claude.json has no my-curator in the "desktop only" world.
  const worlds = { 'desktop only': { desktop: true }, 'CLI only': { cli: true }, both: { desktop: true, cli: true }, neither: {} };
  const want = {
    'desktop only': { cd: ['ready', 'Ready'], cc: ['off', 'Connected in the Claude app only'], ccProject: 'Connected in the Claude app only' },
    'CLI only': { cd: ['off', 'Not set up'], cc: ['ready', 'Ready'], ccProject: 'Not on this project' },
    both: { cd: ['ready', 'Ready'], cc: ['ready', 'Ready'], ccProject: 'Not on this project' },
    neither: { cd: ['off', 'Not set up'], cc: ['off', 'Not set up'], ccProject: 'Not set up' },
  };
  const before = process.env.CURATOR_TEST_INSTALL_HOME;
  // These are macOS homes (~/Library/Application Support/Claude): pin the
  // installer's platform to darwin, or a Linux CI host reads the Claude app's
  // row as copy-only ('manual', the installer never writes on Linux) and the
  // cant-read control below is not asked the question it exists to ask.
  const platformBefore = process.env.CURATOR_TEST_INSTALL_PLATFORM;
  process.env.CURATOR_TEST_INSTALL_PLATFORM = 'darwin';
  for (const [name, wv] of Object.entries(worlds)) {
    const home = mkdtempSync(path.join(os.tmpdir(), 'hd-p-'));
    const launcher = path.join(home, 'Library/Application Support/The Curator/bin/my-curator-mcp');
    mkdirSync(path.dirname(launcher), { recursive: true });
    writeFileSync(launcher, '#!/bin/sh\n', { mode: 0o755 });
    mkdirSync(path.join(home, 'Library/Application Support/Claude'), { recursive: true });
    if (wv.desktop) {
      writeFileSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json'),
        '{"mcpServers":{"my-curator":{"command":' + JSON.stringify(launcher) + '}},"preferences":{"zoom":0.30000000000000001}}');
    }
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify(wv.cli ? { mcpServers: { 'my-curator': { command: launcher } }, projects: {} } : { projects: {} }));
    process.env.CURATOR_TEST_INSTALL_HOME = home;
    const st = await R.buildStatus();
    const cd = st.catalogue.find((e) => e.id === 'claude-desktop');
    const cc = st.catalogue.find((e) => e.id === 'claude-code');
    const sCd = HP.pickState(cd, 'knowledge');
    const sCc = HP.pickState(cc, 'knowledge');
    ok(sCd.kind === want[name].cd[0] && sCd.word === want[name].cd[1], name + ': Claude app (chat) reads ' + want[name].cd[1] + ' — from its own file only', [cd.connected, cd.appOnly, sCd]);
    ok(sCc.kind === want[name].cc[0] && sCc.word === want[name].cc[1], name + ': Claude Code reads ' + want[name].cc[1] + ' — from ~/.claude.json only', [cc.connected, cc.appOnly, sCc]);
    ok(HP.pickState(cc, 'project', new Set()).word === want[name].ccProject, name + ': the agent door says the same of Claude Code (' + want[name].ccProject + ')', HP.pickState(cc, 'project', new Set()));
    const row = st.tools.find((t) => t.id === 'claude-code');
    ok(!row || (row.verdict === 'connected') === !!wv.cli, name + ': Settings › Agents counts Claude Code connected only from its own file', row && [row.status, row.verdict]);
    if (name === 'desktop only') {
      ok(cd.surfaces.some((x) => x.id === 'code-tab') && !cc.surfaces.some((x) => x.id === 'code-tab'), '…the Code tab is the Claude app\'s place, never Claude Code\'s');
      ok(st.tools.find((t) => t.id === 'claude-desktop').status === 'cant-read', '…control: the installer still will not REWRITE that file (cant-read) — reading it as connected is a read, not a write', st.tools.find((t) => t.id === 'claude-desktop'));
      // The same home on Linux: the installer writes nothing there at all
      // (copy-only), so the row is 'manual' — still never a rewrite.
      const cfg = path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json');
      const bytes = readFileSync(cfg, 'utf8');
      process.env.CURATOR_TEST_INSTALL_PLATFORM = 'linux';
      try {
        const lst = await R.buildStatus();
        const lrow = lst.tools.find((t) => t.id === 'claude-desktop');
        ok(lrow && lrow.status === 'manual' && readFileSync(cfg, 'utf8') === bytes, '…control on Linux: the same file is copy-only (manual), never rewritten', lrow && lrow.status);
      } finally { process.env.CURATOR_TEST_INSTALL_PLATFORM = 'darwin'; }
    }
  }
  process.env.CURATOR_TEST_INSTALL_HOME = before;
  if (platformBefore === undefined) delete process.env.CURATOR_TEST_INSTALL_PLATFORM;
  else process.env.CURATOR_TEST_INSTALL_PLATFORM = platformBefore;
  // The Agent harnesses table: a Claude Code on a project, named only in the
  // Claude app's file, says so (setup-check `appOnly`), never Resumes.
  const d = JSON.parse(JSON.stringify(payloads.find(([n]) => n === 'folder-not-set')[1]));
  const t = d.tools.find((x) => x.id === 'claude-code');
  t.parts = { ...(t.parts || {}), mcp: { state: 'none', word: 'connected in the Claude app only', travels: 'this-computer' } };
  t.bridge = { ...(t.bridge || {}), state: 'none', word: 'connected in the Claude app only', appOnly: true };
  const hs = M.harnessState(t, d, { machineWord: 'Mac' });
  ok(M.isAppOnly(t) && hs.kind === 'off' && hs.word === 'Connected in the Claude app only', 'the Agent harnesses table: Claude Code named only in the Claude app\'s file is never Can continue — it says "Connected in the Claude app only"', hs);
  const row = M.stepsRow(t, d, { machineWord: 'Mac' });
  ok(row.end.word === 'Connected in the Claude app only' && row.cells.connected.kind !== 'ready', '…and its row\'s Connected cell is not ✓', row.cells.connected);
}

section('§13 A1 · A2 · A8 (v4.11.2 audit) — an own entry that does not work is never Ready; another product\'s file never blames this one');
{
  const before = process.env.CURATOR_TEST_INSTALL_HOME;
  const platformBefore = process.env.CURATOR_TEST_INSTALL_PLATFORM;
  process.env.CURATOR_TEST_INSTALL_PLATFORM = 'darwin';
  const entry = (cmd) => '{"mcpServers":{"my-curator":{"command":' + JSON.stringify(cmd) + '}}';
  // [world, desktop file text (L = a real launcher), ~/.claude.json, want]
  const worlds = [
    ['desktop trailing comma', (L) => '{"mcpServers":{"my-curator":{"command":' + JSON.stringify(L) + '},},}', null,
      { cd: 'needs-you', cdWhy: /not valid JSON/, cc: 'off', ccWord: 'Not set up', cdConnected: false }],
    ['desktop // comment', (L) => '// mine\n' + entry(L) + '}', null,
      { cd: 'needs-you', cdWhy: /not valid JSON/, cc: 'off', ccWord: 'Not set up', cdConnected: false }],
    ['desktop launcher missing (clean file)', () => entry('/nope/gone/my-curator-mcp') + '}', null,
      { cd: 'needs-you', cdWhy: /missing file/, cc: 'off', ccWord: 'Not set up', cdConnected: false }],
    ['desktop launcher missing + a 17-digit number', () => entry('/nope/gone/my-curator-mcp') + ',"z":0.30000000000000004}', null,
      { cd: 'needs-you', cdWhy: /missing file/, cc: 'off', ccWord: 'Not set up', cdConnected: false }],
    ['CLI launcher missing', null, { mcpServers: { 'my-curator': { command: '/nope/gone/my-curator-mcp' } } },
      { cd: 'off', cc: 'needs-you', ccWhy: /missing file/ }],
    ['CLI reads another folder', null, (W) => ({ mcpServers: { 'my-curator': { command: 'node', args: [W, '--domains-path', '/some/other/folder'] } } }),
      { cd: 'off', cc: 'needs-you', ccWhy: /different knowledge folder/ }],
    ['control: desktop clean and working', (L) => entry(L) + '}', null,
      { cd: 'ready', cc: 'off', ccWord: 'Connected in the Claude app only', cdConnected: true, n: 1 }],
    // v4.11.2 fix round (audit M4): three more broken own entries.
    ['desktop BOM + launcher missing', () => '\uFEFF' + entry('/nope/gone/my-curator-mcp') + '}', null,
      { cd: 'needs-you', cdWhy: /missing file/, cc: 'off', ccWord: 'Not set up', cdConnected: false, n: 0 }],
    ['CLI {} entry', null, { mcpServers: { 'my-curator': {} } },
      { cd: 'off', cc: 'needs-you', ccWhy: /no launch command/, n: 0 }],
    ['CLI empty command', null, { mcpServers: { 'my-curator': { command: '' } } },
      { cd: 'off', cc: 'needs-you', ccWhy: /no launch command/, n: 0 }],
    ['control: desktop BOM + working entry', (L) => '\uFEFF' + entry(L) + '}', null,
      { cd: 'ready', cc: 'off', ccWord: 'Connected in the Claude app only', cdConnected: true, n: 1 }],
  ];
  const serverJs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'mcp', 'server.js');
  for (const [name, d, c, want] of worlds) {
    const home = mkdtempSync(path.join(os.tmpdir(), 'hd-a1-'));
    const L = path.join(home, 'Library/Application Support/The Curator/bin/my-curator-mcp');
    mkdirSync(path.dirname(L), { recursive: true });
    writeFileSync(L, '#!/bin/sh\n', { mode: 0o755 });
    mkdirSync(path.join(home, 'Library/Application Support/Claude'), { recursive: true });
    if (d) writeFileSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json'), d(L));
    const cj = typeof c === 'function' ? c(serverJs) : c;
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify(cj ? { ...cj, projects: {} } : { projects: {} }));
    process.env.CURATOR_TEST_INSTALL_HOME = home;
    const st = await R.buildStatus();
    const cd = st.catalogue.find((e) => e.id === 'claude-desktop');
    const cc = st.catalogue.find((e) => e.id === 'claude-code');
    const sCd = HP.pickState(cd, 'knowledge');
    const sCc = HP.pickState(cc, 'knowledge');
    ok(sCd.kind === want.cd, name + ': the chat door reads the Claude app ' + want.cd, [cd.connected, cd.needsFix, sCd]);
    ok(sCc.kind === want.cc && (!want.ccWord || sCc.word === want.ccWord), name + ': Claude Code reads ' + want.cc + (want.ccWord ? ' (' + want.ccWord + ')' : ''), [cc.connected, cc.needsFix, cc.appOnly, sCc]);
    // L2 (v4.11.2 fix round): against the world's OWN expectation, never the function's answer.
    ok((HP.pickState(cd, 'project', new Set()).kind === 'needs-you') === (want.cd === 'needs-you')
      && (HP.pickState(cc, 'project', new Set()).kind === 'needs-you') === (want.cc === 'needs-you'),
    name + ': the agent door says needs-you exactly where the chat door does', [HP.pickState(cd, 'project', new Set()), HP.pickState(cc, 'project', new Set())]);
    for (const [e, why] of [[cd, want.cdWhy], [cc, want.ccWhy]]) {
      if (!why) continue;
      const m = HP.pickModel(st.catalogue, { door: e.id === 'claude-desktop' ? 'knowledge' : 'project', query: e.id === 'claude-desktop' ? 'claude' : 'claude code' });
      const html = HP.pickListHtml(m, { machineWord: 'Mac' });
      const doc = parse(html);
      const rowEl = doc.querySelector('[data-row-id="pick:' + e.id + '"]') || doc.querySelector('[id="pick:' + e.id + '"]');
      const text = rowEl ? rowEl.textContent : html;
      ok(why.test(text) && /Needs you/.test(text), name + ': ' + e.id + '\'s row says WHY it needs you (' + why + ')', text.slice(0, 300));
    }
    const rCd = st.tools.find((t) => t.id === 'claude-desktop');
    const rCc = st.tools.find((t) => t.id === 'claude-code');
    if (want.cdConnected !== undefined) {
      // (The control's entry has no args, so the installer reads it as an
      // older version — needs-update, to fix — while it still WORKS.)
      ok(!!rCd && (want.cdConnected ? !rCd.ownFix && cd.connected === true : !!rCd.ownFix && rCd.verdict === 'to-fix' && cd.connected === false),
        name + ': Settings › Agents ' + (want.cdConnected ? 'has no broken own entry' : 'reads the Claude app to fix, not connected') + ' (one rule with the doors)', rCd && [rCd.status, rCd.verdict, rCd.ownFix]);
    }
    if (want.cc === 'off') {
      ok(!rCc || rCc.verdict !== 'to-fix', name + ': Claude Code is never "to fix" because of the Claude app\'s file (A8)', rCc && [rCc.verdict, rCc.setupFix]);
    }
    // L2: the expected count is the world's, written down (a working Claude app entry is 1).
    const wantN = want.n !== undefined ? want.n : (want.cdConnected === true ? 1 : 0);
    ok(st.counts.connected === wantN, name + ': the overview\'s connected count is ' + wantN + ' — never a broken own entry', st.counts);
  }
  // M5 (v4.11.2 fix round): the strict rule only where the app is KNOWN to
  // parse strict JSON. Cursor's tolerance is unverified: a working entry in a
  // file with a comment or a trailing comma reads its normal state plus one
  // neutral line — no ◆, and never a bare Ready-with-no-note.
  for (const [name, text] of [
    ['cursor // comment + working entry', (L) => '// mine\n' + entry(L) + '}'],
    ['cursor trailing comma + working entry', (L) => '{"mcpServers":{"my-curator":{"command":' + JSON.stringify(L) + '},},}'],
  ]) {
    const home = mkdtempSync(path.join(os.tmpdir(), 'hd-m5-'));
    const L = path.join(home, 'Library/Application Support/The Curator/bin/my-curator-mcp');
    mkdirSync(path.dirname(L), { recursive: true });
    writeFileSync(L, '#!/bin/sh\n', { mode: 0o755 });
    mkdirSync(path.join(home, '.cursor'), { recursive: true });
    writeFileSync(path.join(home, '.cursor/mcp.json'), text(L));
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ projects: {} }));
    process.env.CURATOR_TEST_INSTALL_HOME = home;
    const st = await R.buildStatus();
    const cu = st.catalogue.find((e) => e.id === 'cursor');
    const s0 = HP.pickState(cu, 'project', new Set());
    ok(cu.connected === true && !cu.needsFix && s0.kind === 'off' && s0.word === 'Not on this project',
      name + ': Cursor reads its normal state (set up here, not on this project) — never ◆ Needs you', [cu.connected, cu.needsFix, s0]);
    ok(cu.note && /^~\/\.cursor\/mcp\.json has comments or trailing commas — check Cursor loads it$/.test(cu.note.text), name + ': …with ONE neutral line naming the file and the app', cu.note);
    const html = HP.pickListHtml(HP.pickModel(st.catalogue, { door: 'project', query: 'cursor' }), { machineWord: 'Mac' });
    const rowEl = parse(html).querySelector('[data-row-id="pick:cursor"]') || parse(html).querySelector('[id="pick:cursor"]');
    const t = rowEl ? rowEl.textContent : html;
    ok(/has comments or trailing commas — check Cursor loads it/.test(t) && !/Needs you/.test(t), name + ': the door\'s row draws the line, no Needs you', t.slice(0, 240));
    ok(st.counts.connected === 1, name + ': it counts as connected (1)', st.counts);
    // v4.12.0 re-audit A-6: Settings › Agents reads the SAME verdict as the
    // doors — connected, not to fix, the same neutral line as the row's
    // reason — while the installer's own file reading is unchanged (the file
    // stays cant-read/jsonc with no action, so nothing can rewrite it).
    const row = st.tools.find((t) => t.id === 'cursor');
    ok(!!row && row.status === 'connected' && row.verdict === 'to-fix' === false && row.verdict === 'connected' && st.counts.toFix === 0,
      name + ': A-6 Settings › Agents reads Cursor connected, not to fix (one verdict with the doors)', row && [row.status, row.verdict, st.counts]);
    ok(!!row && row.reason && row.reason.message === cu.note.text + '.',
      name + ': A-6 …with the doors\' neutral line as the row\'s reason', row && row.reason);
    const cf = row && (row.files || []).find((f) => /\.cursor\/mcp\.json$/.test(f.file));
    ok(!!cf && cf.state === 'cant-read' && cf.reason === 'jsonc' && cf.action === 'none',
      name + ': A-6 the installer still reads the file cant-read/jsonc, action none (never rewritten)', cf);
    const am = MI.appRowModel(row, { platform: 'darwin', writable: true });
    ok(am.connected === true && am.fix === false && am.warnings.length === 0
      && am.quiet.some((q) => q.text === cu.note.text + '.') && MI.appStateKey(am) === 'connected',
      name + ': A-6 the Settings row model: connected, no fix, the note as a quiet line', [am.connected, am.fix, am.warnings, am.quiet]);
  }
  {
    // A-6 control: Cursor's commented file whose entry launches a MISSING
    // file is a broken own entry — to fix on both, never the neutral line.
    const home = mkdtempSync(path.join(os.tmpdir(), 'hd-a6-'));
    const L = path.join(home, 'Library/Application Support/The Curator/bin/gone-mcp');
    mkdirSync(path.join(home, '.cursor'), { recursive: true });
    writeFileSync(path.join(home, '.cursor/mcp.json'), '// mine\n' + entry(L) + '}');
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ projects: {} }));
    process.env.CURATOR_TEST_INSTALL_HOME = home;
    let st = null; let err = null;
    try { st = await R.buildStatus(); } catch (e) { err = e; }
    const row = st && st.tools.find((t) => t.id === 'cursor');
    const cu = st && st.catalogue.find((e) => e.id === 'cursor');
    ok(!err && !!row && row.status === 'cant-read' && row.verdict === 'to-fix' && !!row.ownFix && cu && cu.needsFix && !cu.note,
      'A-6 control: Cursor\'s commented file with a missing launch file stays to fix on both (no neutral line)', err ? String(err) : row && [row.status, row.verdict, row.ownFix, cu && cu.note]);
  }
  {
    // The strict branch, same file text in the Claude app's file: ◆ "not valid JSON", no note.
    const home = mkdtempSync(path.join(os.tmpdir(), 'hd-m5s-'));
    const L = path.join(home, 'Library/Application Support/The Curator/bin/my-curator-mcp');
    mkdirSync(path.dirname(L), { recursive: true });
    writeFileSync(L, '#!/bin/sh\n', { mode: 0o755 });
    mkdirSync(path.join(home, 'Library/Application Support/Claude'), { recursive: true });
    writeFileSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json'), '// mine\n' + entry(L) + '}');
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ projects: {} }));
    process.env.CURATOR_TEST_INSTALL_HOME = home;
    const st = await R.buildStatus();
    const cd = st.catalogue.find((e) => e.id === 'claude-desktop');
    ok(cd.needsFix && /not valid JSON/.test(cd.needsFix.word) && !cd.note && HP.pickState(cd, 'knowledge').kind === 'needs-you',
      'M5 strict branch: the Claude app (known strict) with the same comment reads ◆ "not valid JSON", no neutral note', [cd.needsFix, cd.note]);
    const rd = st.tools.find((t) => t.id === 'claude-desktop');
    ok(!!rd && rd.status === 'cant-read' && rd.verdict === 'to-fix' && !(rd.reason && rd.reason.code === 'jsonc_unverified'),
      'A-6 control: the strict Claude app\'s commented file stays cant-read and to fix in Settings › Agents', rd && [rd.status, rd.verdict, rd.reason]);
  }
  process.env.CURATOR_TEST_INSTALL_HOME = before;
  if (platformBefore === undefined) delete process.env.CURATOR_TEST_INSTALL_PLATFORM;
  else process.env.CURATOR_TEST_INSTALL_PLATFORM = platformBefore;
}

section('§14b R1 (v4.11.2 fix round) — c1: one section gap above the question and above the line to the other door');
{
  const css = readFileSync(path.join(ROOT, 'src/public/next/shared/harness-pick.css'), 'utf8');
  const pcss = readFileSync(path.join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8');
  const gapOf = (text, sel) => { const m = new RegExp(sel.replace(/[.]/g, '\\.') + '\\s*\\{[^}]*\\bgap:\\s*([^;]+);').exec(text); return m ? m[1].trim() : null; };
  const html = CC.chatDoorHtml(CC.chatDoorModel({ step: 'pick', query: '' }, [], { platform: 'darwin', tools: [], manualSnippets: {} }, { machineWord: 'Mac' }));
  const door = parse(html).querySelector('[data-door="knowledge"]');
  const kids = door ? [...door.children].map((n) => n.getAttribute('class') || n.tagName) : [];
  ok(door && door.classList.contains('kit-pick-door') && kids.length === 3, 'R1: the chat door\'s pick step is ONE column of three parts (rail, question, line) in kit-pick-door', kids);
  ok(gapOf(css, '.kit-pick-door') && gapOf(css, '.kit-pick-door') === gapOf(pcss, '.prj-connect'), 'R1: its gap is the agent door\'s section gap (' + gapOf(pcss, '.prj-connect') + ')', [gapOf(css, '.kit-pick-door'), gapOf(pcss, '.prj-connect')]);
}

section('§14 v4.11.2 screen c1 — the chat door\'s search hint names apps, not editors or commands');
{
  const chat = HP.pickStepHtml({ door: 'knowledge', inputId: 'q1' });
  const agent = HP.pickStepHtml({ door: 'project', inputId: 'q2' });
  ok(/placeholder="An app or a name: “Claude”, “ChatGPT”…"/.test(chat) && !/VS Code|command/.test(chat.split('placeholder=')[1].split('"')[1]),
    'c1: the chat door says "An app or a name: “Claude”, “ChatGPT”…"', chat.slice(0, 300));
  ok(agent.includes('placeholder="' + HP.PICK_HINT + '"'), '…the agent door keeps its own hint (editors and commands)');
  const cc = CC.connectChatHtml ? CC.connectChatHtml({}) : '';
  ok(!cc || /An app or a name/.test(cc), '…and the real chat door markup uses it', cc.slice(0, 200));
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-harness-doors: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

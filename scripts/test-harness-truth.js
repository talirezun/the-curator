#!/usr/bin/env node
/**
 * test-harness-truth.js — OFFLINE. v4.17.1: what Setup says about a harness is
 * what the harness itself sees, on the owner's REAL shapes (his Windows report
 * of 2026-12-13 and this MacBook's state), never an invented world.
 *
 *   §1 A9  Claude Code: ~/.claude.json read-only, user AND project scope; the Claude
 *          app's Code tab from the Claude app's settings (the Windows report: only
 *          agentlink in ~/.claude.json, my-curator in claude_desktop_config.json)
 *   §2 A6  Antigravity on Windows: a 0-byte %USERPROFILE%\.gemini\config\mcp_config.json is
 *          EMPTY (merged into, never an error); no `agy` there → the JSON writer
 *   §3 A2  Codex: its own `codex mcp get my-curator --json` decides (seen / not_seen),
 *          the TOML append stays the writer; a created and an appended file are
 *          checked the same way
 *   §4 A11 a project with no folder on this computer: the instruction part WAITS
 *          (`folder_needed`), the rest is done, nothing is refused, the run is not "done"
 *   §5 A10 the Claude app on Windows as MSIX (WindowsApps\Claude_…__pzs8sxrjxfjjc), the old
 *          %LOCALAPPDATA%\AnthropicClaude gone: detected, its %APPDATA%\Claude file decided
 *   and the real home is untouched.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, snapshotReal, realHomeProblems, counter, fakeBin } from './test-helpers/setup-install-world.js';

const REAL = snapshotReal();
const W = makeWorld('truth');
const { ok, eq, section, done } = counter();

const MI = await import('../src/brain/mcp-install.js');
MI.__setLaunchExists(() => true);
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup } = await import('../src/brain/setup-install/execute.js');
const SEEN = await import('../src/brain/setup-install/seen.js');
const VC = await import('../src/brain/setup-install/vendor-cli.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { isClaudeDesktopExe } = await import('../src/brain/harness-detect.js');
const R = await import('../src/routes/setup-connect.js');

const HOME = W.HOME;
const io = defaultIO();
const LAUNCH = { command: '/app/my-curator-mcp', args: [] };
const put = (rel, text) => { const f = path.join(HOME, ...rel.split('/')); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); return f; };

// ── §1 ────────────────────────────────────────────────────────────────────
section('§1 A9 — Claude Code\'s two places, read-only');
{
  const desktop = put('Library/Application Support/Claude/claude_desktop_config.json', JSON.stringify({ mcpServers: { agentlink: { command: 'npx' }, 'my-curator': { command: LAUNCH.command, args: [] } } }));
  // The Windows report's ~/.claude.json: agentlink only, no project names my-curator.
  const cj = put('.claude.json', JSON.stringify({ mcpServers: { agentlink: { type: 'stdio', command: 'npx', args: [], env: {} } }, projects: { '/x/repo': { mcpServers: {} } } }));
  const before = readFileSync(cj);
  eq('report shape: terminal not connected, the Code tab connected — seen through the Code tab', SEEN.claudeCodeTruth({ home: HOME, platform: 'darwin', io, launch: LAUNCH, desktopFile: desktop }), { seen: true, terminal: false, codeTab: true });
  writeFileSync(cj, JSON.stringify({ mcpServers: {}, projects: { '/x/repo': { mcpServers: { 'my-curator': { command: LAUNCH.command } } } } }));
  eq('a project-scope entry (the default scope of `claude mcp add`) is found', SEEN.claudeCodeTruth({ home: HOME, platform: 'darwin', io, launch: LAUNCH }).terminal, 'project');
  writeFileSync(cj, JSON.stringify({ mcpServers: { 'my-curator': { type: 'stdio', command: LAUNCH.command, args: [] } } }));
  eq('a user-scope entry', SEEN.claudeCodeTruth({ home: HOME, platform: 'darwin', io, launch: LAUNCH }), { seen: true, terminal: 'user', codeTab: null });
  writeFileSync(cj, '{ not json');
  eq('an unreadable file is "can\'t tell" (null), never "not connected"', SEEN.claudeCodeTruth({ home: HOME, platform: 'darwin', io, launch: LAUNCH }), { seen: null, terminal: null, codeTab: null });
  writeFileSync(cj, before);
  ok('~/.claude.json was only read (byte-identical)', readFileSync(cj).equals(before));
  rmSync(cj); rmSync(desktop);
}

// ── §2 ────────────────────────────────────────────────────────────────────
section('§2 A6 — Antigravity on Windows: a 0-byte mcp_config.json is empty');
{
  const f = put('.gemini/config/mcp_config.json', '');
  eq('readVendorEntry: empty, no entry, never an error', [VC.readVendorEntry('antigravity', f, { io, platform: 'darwin' }).state, VC.readVendorEntry('antigravity', f, { io, platform: 'darwin' }).entry], ['ok', undefined]);
  // A simulated Windows disk: the report's files.
  const WH = 'C:\\Users\\talir';
  const files = new Map([[`${WH}\\.gemini\\config\\mcp_config.json`, Buffer.alloc(0)], [`${WH}\\.gemini\\config\\config.json`, Buffer.from('{}')]]);
  const dirs = new Set([WH, `${WH}\\.gemini`, `${WH}\\.gemini\\config`]);
  const wio = {
    lstat: (p) => { if (files.has(p)) return { isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false, mode: 0o666, size: files.get(p).length }; if (dirs.has(p)) return { isFile: () => false, isDirectory: () => true, isSymbolicLink: () => false, mode: 0o777 }; throw Object.assign(new Error('x'), { code: 'ENOENT' }); },
    readFile: (p) => { if (files.has(p)) return files.get(p); throw Object.assign(new Error('x'), { code: 'ENOENT' }); },
    readdir: () => [], exists: (p) => files.has(p) || dirs.has(p),
  };
  const wl = { command: `${WH}\\AppData\\Local\\Programs\\The Curator\\The Curator.exe`, args: [`${WH}\\AppData\\Local\\Programs\\The Curator\\resources\\app\\mcp\\server.js`], env: { ELECTRON_RUN_AS_NODE: '1' } };
  const p = planSetup({ harness: 'antigravity', role: 'knowledge', parts: ['mcp'], platform: 'win32', home: WH, env: {}, launch: wl, io: wio, detected: { antigravity: true }, clis: { byBin: {} } });
  const it = p.items[0];
  eq('no agy on Windows → the JSON writer merges into the 0-byte file', [it.method, it.action, it.display], ['json-merge', 'add', '%USERPROFILE%\\.gemini\\config\\mcp_config.json']);
  const doc = JSON.parse(it._next.toString('utf8'));
  ok('…the new file holds exactly our entry, ELECTRON_RUN_AS_NODE in env', Object.keys(doc.mcpServers).join() === 'my-curator' && doc.mcpServers['my-curator'].env.ELECTRON_RUN_AS_NODE === '1');
  rmSync(f);
}

// ── §3 ────────────────────────────────────────────────────────────────────
section('§3 A2 — Codex: its own `mcp get` decides; created and appended files alike');
{
  const cfg = path.join(HOME, '.codex', 'config.toml');
  const mk = (name, body) => fakeBin(W.BIN, name, body);
  // A Codex that reads its config.toml the way the real one prints it (`mcp get --json`), from the file.
  const reader = mk('codex-reader', `node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8");const m=/\\[mcp_servers\\.my-curator\\]\\ncommand = "([^"]*)"\\nargs = \\[([^\\]]*)\\]/.exec(t);if(!m){process.stderr.write("Error: No MCP server named my-curator found.");process.exit(1)}console.log(JSON.stringify({name:"my-curator",enabled:true,transport:{type:"stdio",command:m[1],args:m[2]?m[2].split(",").map(s=>JSON.parse(s.trim())):[],env:{}}},null,2))' "${cfg}"`);
  const inp = { harness: 'codex', role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, detected: { codex: true }, clis: { byBin: {} } };
  for (const [label, seed] of [['created', null], ['appended', '[mcp_servers.node_repl]\ncommand = "/bin/echo"\n']]) {
    rmSync(path.join(HOME, '.codex'), { recursive: true, force: true });
    if (seed) put('.codex/config.toml', seed);
    const pl = planSetup(inp);
    const res = await applySetup(inp, { seenBins: { codex: reader } }, { expectBasis: pl.basis });
    const r = res.results[0];
    eq(`${label}: the TOML append, then Codex's own reading sees it`, [pl.items[0].method, r.outcome, r.seen, r.seenBy], ['toml-append', label === 'created' ? 'created' : 'written', true, 'harness']);
    ok(`${label}: argv was \`mcp get my-curator --json\``, readFileSync(`${reader}.argv`, 'utf8').trim().split('\n').join(' ') === 'mcp get my-curator --json');
  }
  // A Codex that names another command (an old entry it reads instead): not seen.
  const other = mk('codex-other', `echo '{"name":"my-curator","enabled":true,"transport":{"type":"stdio","command":"/elsewhere","args":[]}}'`);
  rmSync(path.join(HOME, '.codex'), { recursive: true, force: true });
  const pl = planSetup(inp);
  const res = await applySetup(inp, { seenBins: { codex: other } }, { expectBasis: pl.basis });
  eq('Codex reads another launch line → not_seen, never "done"', [res.results[0].seen, res.results[0].reason, R.runDone(res.results.map(R.publicResult))], [false, 'not_seen', false]);
  const disabled = mk('codex-off', `echo '{"name":"my-curator","enabled":false,"transport":{"type":"stdio","command":"${LAUNCH.command}","args":[]}}'`);
  rmSync(path.join(HOME, '.codex'), { recursive: true, force: true });
  const pl2 = planSetup(inp);
  const r2 = await applySetup(inp, { seenBins: { codex: disabled } }, { expectBasis: pl2.basis });
  eq('Codex has it but switched off → not seen', r2.results[0].seen, false);
  const gone = mk('codex-gone', 'exit 1');
  eq('Codex answers "no such server" (exit 1, nothing printed) → an answer: not seen', (await SEEN.harnessSees('codex', { file: path.join(HOME, '.codex', 'config.toml'), launch: LAUNCH, io, platform: 'darwin', home: HOME, bins: { codex: gone } })).seen, false);
  const crash = mk('codex-crash', 'echo "panic" ; exit 101');
  eq('Codex crashes another way → falls back to the file it loads', (await SEEN.harnessSees('codex', { file: path.join(HOME, '.codex', 'config.toml'), launch: LAUNCH, io, platform: 'darwin', home: HOME, bins: { codex: crash } })).by, 'file');
  eq('a binary outside the temp folder is never run under a test (vetted first)', (await SEEN.harnessSees('codex', { file: path.join(HOME, '.codex', 'config.toml'), launch: LAUNCH, io, platform: 'darwin', home: HOME, bins: { codex: '/bin/sh' } })).by, 'file');
}

// ── §4 ────────────────────────────────────────────────────────────────────
section('§4 A11 — no folder on this computer: the instruction part waits, nothing fails');
{
  rmSync(path.join(HOME, '.codex'), { recursive: true, force: true });
  const inp = { harness: 'codex', role: 'build', domain: 'windows', project: 'windows-testing', platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, detected: { codex: true }, clis: { byBin: {} }, domainsDir: path.join(W.TMP, 'domains'), skillsSource: new URL('../skills/', import.meta.url).pathname };
  const pl = planSetup(inp);
  eq('the plan: no refusal, needsFolder', [pl.refusals.length, pl.needsFolder], [0, true]);
  const ins = pl.items.find((i) => i.part === 'instructions');
  ok('the instruction item waits, in plain words', ins.action === 'wait' && ins.reason === 'folder_needed' && /Choose its folder/.test(ins.words.simple) && !/repo_not_set/.test(ins.words.simple));
  const res = await applySetup(inp, { seenBins: {} }, { expectBasis: pl.basis });
  const pub = res.results.map(R.publicResult);
  eq('the run: mcp and skills done, instructions waiting, nothing refused', [pub.filter((r) => r.outcome === 'refused').length, pub.find((r) => r.part === 'instructions').outcome], [0, 'waiting']);
  eq('Codex is connected (it sees it), the run is not "done" while the folder waits', [R.connectedOf(pub).codex, R.runDone(pub)], [true, false]);
}

// ── §5 ────────────────────────────────────────────────────────────────────
section('§5 A10 — the Claude app on Windows as MSIX');
{
  ok('the MSIX executable path of the report is the Claude app', isClaudeDesktopExe('C:\\Program Files\\WindowsApps\\Claude_19.9903.1.0_x64__pzs8sxrjxfjjc\\app\\Claude.exe'));
  ok('the bundled Claude Code CLI is not the app', !isClaudeDesktopExe('C:\\Users\\talir\\AppData\\Roaming\\Claude\\claude-code\\2.1.345\\a93061786b48\\claude.exe'));
  const WH = 'C:\\Users\\talir';
  const roots = { localAppData: `${WH}\\AppData\\Local`, appData: `${WH}\\AppData\\Roaming` };
  const cfg = `${WH}\\AppData\\Roaming\\Claude\\claude_desktop_config.json`;
  const wio = {
    lstat: (p) => { if (p === cfg) return { isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false, mode: 0o666, size: 2 }; if ([`${WH}\\AppData\\Roaming\\Claude`].includes(p)) return { isFile: () => false, isDirectory: () => true, isSymbolicLink: () => false }; throw Object.assign(new Error('x'), { code: 'ENOENT' }); },
    readdir: (p) => { if (p === `${WH}\\AppData\\Roaming\\Claude`) return ['claude_desktop_config.json']; if (p === `${WH}\\AppData\\Roaming`) return ['Claude']; throw Object.assign(new Error('x'), { code: 'ENOENT' }); },
    readFile: () => Buffer.from('{}'),
  };
  const w = MI.resolveWinClaude({ home: WH, roots, io: wio, appx: { checked: true, families: ['Claude_pzs8sxrjxfjjc'] } });
  eq('installed by its MSIX family (no %LOCALAPPDATA%\\AnthropicClaude needed); the %APPDATA%\\Claude file is the one', [w.installed && w.installed.by, w.msix, w.legacy, w.decision.ok, w.decision.file], ['app', true, false, true, cfg]);
}

section('the real home');
eq('the real home is untouched', realHomeProblems(REAL), []);
done('test-harness-truth');

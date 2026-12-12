#!/usr/bin/env node
/**
 * test-setup-install-json.js — OFFLINE. Setup's installer (src/brain/setup-install/),
 * the JSON writer and the plan → apply path around it, on a REAL disk inside a
 * scratch fake home, for macOS, Linux and (simulated) Windows; plus the pure
 * planner on an in-memory Windows filesystem (C:\Users\dana).
 *
 * What it proves:
 *   §1 create (harness found) / refuse `not_detected` (not found); new file 0600; idempotent second run
 *   §2 update keeps every other server and the person's own keys; backup = the ORIGINAL bytes,
 *      0600, in the run's folder in user data, never beside the file; mode kept
 *   §3 every exact-read refusal leaves the file byte-identical (jsonc, invalid_json,
 *      duplicate_key, number_precision, symlink)
 *   §4 compare-and-swap: an edit after the preview is refused `config_changed`, the edit survives;
 *      a change the preview never showed is never made
 *   §5 Linux: the Claude app's ~/.config/Claude file is written; Windows (simulated): the Claude
 *      app through resolveWinClaude, read-only refused, app_running refused, Cursor/Antigravity
 *      `location_unverified`
 *   §6 per-OS path cases on an in-memory Windows filesystem: %USERPROFILE% display,
 *      CODEX_HOME / APPDATA outside home refused, case-insensitive under-home
 *   §7 guards: M1 under-home (a table answer outside home is refused in plan AND execute),
 *      M2 an unverified cell is never written, M10 backup before write (a throwing backup
 *      replaces nothing)
 *   §8 F4: a linked (or junction) folder between home and the file is refused, in the plan
 *      (Cursor's JSON, Codex's TOML) and again in the executor (a folder swapped for a link)
 *   and the real home is untouched.
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync, rmSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('json');
const { ok, eq, section, done } = counter();

const MI = await import('../src/brain/mcp-install.js');
MI.__setLaunchExists(() => true);
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, executeSetup } = await import('../src/brain/setup-install/execute.js');
const { readRuns } = await import('../src/brain/setup-install/runs.js');
const { getSetupBackupsDir } = await import('../src/brain/paths.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');

const LOC = makeLocations();
const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
const HOME = W.HOME;
const base = (o = {}) => ({ role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, detected: {}, ...o });
const sha = (p) => (existsSync(p) ? (await_sha(readFileSync(p))) : 'absent');
import { createHash } from 'node:crypto';
function await_sha(b) { return createHash('sha256').update(b).digest('hex'); }
const mode = (p) => statSync(p).mode & 0o777;
const cursorFile = path.join(HOME, '.gemini', 'config', 'mcp_config.json');

async function apply(input) {
  const preview = planSetup(input);
  return { preview, res: await applySetup(input, {}, { expectBasis: preview.basis }) };
}

// ── §1 ────────────────────────────────────────────────────────────────────
section('§1 create, not_detected, idempotent');
{
  const p0 = planSetup(base({ harness: 'antigravity' }));
  const it = p0.items[0];
  eq('missing file, harness not found → refuse not_detected', [it.action, it.reason], ['refuse', 'not_detected']);
  ok('a refusal carries words in both layouts', !!(it.words && it.words.simple && it.words.pro));
  const { preview, res } = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('found → add, method json-merge', [preview.items[0].action, preview.items[0].method], ['add', 'json-merge']);
  eq('created', res.results[0].outcome, 'created');
  const doc = JSON.parse(readFileSync(cursorFile, 'utf8'));
  eq('the entry, in Antigravity\'s shape', doc.mcpServers['my-curator'], { command: '/app/node', args: ['/app/mcp/server.js'] });
  eq('a new file is 0600', mode(cursorFile), 0o600);
  ok('restart said', Array.isArray(preview.restart) && preview.restart[0].harness === 'antigravity');
  ok('backup words said', /Undo puts them back, for 30 days/.test(preview.backupWords));
  const again = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('second run: none, unchanged', [again.preview.items[0].action, again.res.results[0].outcome], ['none', 'unchanged']);
  eq('second run records no run', again.res.runId, null);
}

// ── §2 ────────────────────────────────────────────────────────────────────
section('§2 update keeps the rest; backup in user data, never beside the file');
{
  const orig = `{\n    "mcpServers": {\n        "other": { "command": "x", "env": { "KEY": "sk-PLANTED-0000" } },\n        "my-curator": { "command": "/old/node", "args": [], "env": { "MINE": "1" } }\n    },\n    "theme": "dark"\n}\n`;
  writeFileSync(cursorFile, orig);
  chmodSync(cursorFile, 0o644);
  const { preview, res } = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('update', preview.items[0].action, 'update');
  ok('the preview never echoes another server\'s env value', !JSON.stringify(preview).includes('sk-PLANTED'));
  eq('kept key named', preview.items[0].kept, ['env']);
  eq('written', res.results[0].outcome, 'written');
  const doc = JSON.parse(readFileSync(cursorFile, 'utf8'));
  eq('other server untouched', doc.mcpServers.other, { command: 'x', env: { KEY: 'sk-PLANTED-0000' } });
  eq('the person\'s key in our entry kept', doc.mcpServers['my-curator'].env, { MINE: '1' });
  eq('top-level key untouched', doc.theme, 'dark');
  ok('indent (4) kept', readFileSync(cursorFile, 'utf8').includes('\n    "mcpServers"'));
  eq('mode kept (0644)', mode(cursorFile), 0o644);
  ok('no backup beside the file', !readdirSync(path.dirname(cursorFile)).some((n) => n !== 'mcp_config.json'));
  const b = res.results[0].backup;
  ok('backup inside user data\'s backups folder', typeof b === 'string' && b.startsWith(getSetupBackupsDir() + path.sep), b);
  eq('backup = the original bytes', readFileSync(b, 'utf8'), orig);
  eq('backup 0600', mode(b), 0o600);
  eq('run folder 0700', mode(path.dirname(b)), 0o700);
  const rows = readRuns().rows;
  const row = rows[rows.length - 1];
  eq('run row names the file, the method and both hashes', [row.items[0].method, row.items[0].file, !!row.items[0].shaBefore, !!row.items[0].shaAfter], ['json-merge', cursorFile, true, true]);
  ok('the run row holds no env value', !JSON.stringify(row).includes('sk-PLANTED'));
}

// ── §3 ────────────────────────────────────────────────────────────────────
section('§3 refusals leave the file byte-identical');
{
  const cases = [
    ['jsonc', '{\n  // a comment\n  "mcpServers": {}\n}\n'],
    ['invalid_json', '{ "mcpServers": { '],
    ['duplicate_key', '{ "mcpServers": {}, "mcpServers": { "a": {"command":"b"} } }\n'],
    ['number_precision', '{ "mcpServers": {}, "n": 9007199254740993 }\n'],
  ];
  for (const [code, text] of cases) {
    writeFileSync(cursorFile, text);
    const before = sha(cursorFile);
    const { preview, res } = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
    eq(`${code}: refused with its code`, [preview.items[0].action, preview.items[0].reason, res.results[0].outcome], ['refuse', code, 'refused']);
    eq(`${code}: byte-identical`, sha(cursorFile), before);
  }
  const real = path.join(W.TMP, 'elsewhere.json');
  writeFileSync(real, '{"mcpServers":{}}\n');
  const linkHome = path.join(HOME, '.gemini', 'config');
  mkdirSync(linkHome, { recursive: true });
  rmSync(path.join(linkHome, 'mcp_config.json'), { force: true });
  symlinkSync(real, path.join(linkHome, 'mcp_config.json'));
  const { preview } = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('symlink refused', [preview.items[0].action, preview.items[0].reason], ['refuse', 'symlink']);
  eq('link target untouched', readFileSync(real, 'utf8'), '{"mcpServers":{}}\n');
  ok('the link is still a link', lstatSync(path.join(linkHome, 'mcp_config.json')).isSymbolicLink());
  unlinkSync(path.join(linkHome, 'mcp_config.json'));
}

// ── §4 ────────────────────────────────────────────────────────────────────
section('§4 compare-and-swap');
{
  writeFileSync(cursorFile, '{"mcpServers":{}}\n');
  const input = base({ harness: 'antigravity', detected: { antigravity: true } });
  const preview = planSetup(input);
  writeFileSync(cursorFile, '{"mcpServers":{"theirs":{"command":"y"}}}\n');
  const res = await applySetup(input, {}, { expectBasis: preview.basis });
  eq('edited after the preview → config_changed', [res.results[0].outcome, res.results[0].reason], ['refused', 'config_changed']);
  eq('their edit survives', readFileSync(cursorFile, 'utf8'), '{"mcpServers":{"theirs":{"command":"y"}}}\n');
  const res2 = await applySetup(input, {}, { expectBasis: {} });
  eq('a change the preview never showed is never made', res2.results[0].reason, 'config_changed');
  // The executor's own CAS, on a plan in hand.
  const p = planSetup(input);
  writeFileSync(cursorFile, '{"mcpServers":{"later":{"command":"z"}}}\n');
  const r3 = await executeSetup(p);
  eq('executeSetup re-checks: config_changed', r3.results[0].reason, 'config_changed');
}

// ── §5 ────────────────────────────────────────────────────────────────────
section('§5 Linux and (simulated) Windows');
{
  const linuxFile = path.join(HOME, '.config', 'Claude', 'claude_desktop_config.json');
  const macFile = path.join(HOME, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  const { res } = await apply(base({ harness: 'claude-desktop', platform: 'linux', detected: { 'claude-desktop': true } }));
  eq('Linux: the Claude app\'s ~/.config/Claude file created', [res.results[0].outcome, existsSync(linuxFile)], ['created', true]);
  ok('Linux: the macOS path untouched', !existsSync(macFile));
  eq('Linux: args always written for the Claude app', JSON.parse(readFileSync(linuxFile, 'utf8')).mcpServers['my-curator'].args, ['/app/mcp/server.js']);

  const winEnv = { APPDATA: path.join(HOME, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(HOME, 'AppData', 'Local') };
  const winFile = path.join(winEnv.APPDATA, 'Claude', 'claude_desktop_config.json');
  mkdirSync(path.dirname(winFile), { recursive: true });
  writeFileSync(winFile, '\uFEFF{\r\n  "mcpServers": {}\r\n}\r\n');
  const winIn = base({ harness: 'claude-desktop', platform: 'win32', env: winEnv, appx: { checked: true, families: [] }, roots: { appData: winEnv.APPDATA, localAppData: winEnv.LOCALAPPDATA } });
  const w = await apply(winIn);
  eq('Windows: the one live file written', [w.preview.items[0].method, w.res.results[0].outcome], ['json-merge', 'written']);
  const text = readFileSync(winFile, 'utf8');
  ok('Windows: BOM kept', text.startsWith('\uFEFF'));
  ok('Windows: CRLF kept', text.includes('\r\n') && !/[^\r]\n/.test(text));
  const run = planSetup({ ...winIn, running: { 'claude-desktop': { checked: true, running: true } } });
  eq('Windows: the Claude app running → app_running', [run.items[0].action, run.items[0].reason], ['refuse', 'app_running']);
  writeFileSync(winFile, '{"mcpServers":{}}\n');
  chmodSync(winFile, 0o444);
  const ro = planSetup(winIn);
  eq('Windows: a read-only file is refused', [ro.items[0].action, ro.items[0].reason], ['refuse', 'read_only']);
  chmodSync(winFile, 0o644);
  for (const h of ['antigravity']) {
    const p = planSetup(base({ harness: h, platform: 'win32', env: winEnv, detected: { [h]: true } }));
    eq(`Windows: ${h} → location_unverified (never written)`, [p.items[0].method, p.items[0].reason], ['manual', 'location_unverified']);
  }
  // v4.17.0 (owner A11): Cursor is a custom agent harness — its entry is the prompt's part, on every OS.
  for (const plat of ['darwin', 'win32']) {
    const p = planSetup(base({ harness: 'cursor', platform: plat, env: plat === 'win32' ? winEnv : {}, detected: { cursor: true } }));
    eq(`${plat}: Cursor → custom (no_writer, never written)`, [p.items[0].method, p.items[0].reason, p.items[0].custom], ['manual', 'no_writer', true]);
  }
}

// ── §6 ────────────────────────────────────────────────────────────────────
section('§6 per-OS path cases (in-memory Windows filesystem)');
{
  const files = new Map();
  const key = (p) => path.win32.resolve(p).toLowerCase();
  const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  const memIO = {
    lstat: (p) => { const f = files.get(key(p)); if (!f) throw enoent(); return { isSymbolicLink: () => false, isFile: () => f !== 'dir', isDirectory: () => f === 'dir', size: f === 'dir' ? 0 : f.length, mode: 0o644 }; },
    readFile: (p) => { const f = files.get(key(p)); if (!f || f === 'dir') throw enoent(); return f; },
    readdir: () => [], realpath: (p) => p, exists: (p) => files.has(key(p)),
  };
  const H = 'C:\\Users\\dana';
  files.set(key(`${H}\\.codex\\config.toml`), Buffer.from('model = "o3"\r\n'));
  const p = planSetup({ ...base({ harness: 'codex', platform: 'win32', home: H, env: {} }), io: memIO, detected: { codex: true } });
  eq('Windows: Codex → toml-append at %USERPROFILE%\\.codex\\config.toml', [p.items[0].method, p.items[0].display, p.items[0].target.abs], ['toml-append', '%USERPROFILE%\\.codex\\config.toml', 'C:\\Users\\dana\\.codex\\config.toml']);
  ok('Windows: CRLF file appends CRLF', p.items[0]._append.toString('utf8').includes('\r\n[mcp_servers.my-curator]\r\n'));
  const out = planSetup({ ...base({ harness: 'codex', platform: 'win32', home: H, env: { CODEX_HOME: 'D:\\codex' } }), io: memIO });
  eq('CODEX_HOME outside home → outside_home', [out.items[0].action, out.items[0].reason], ['refuse', 'outside_home']);
  const inside = planSetup({ ...base({ harness: 'codex', platform: 'win32', home: H, env: { codex_home: 'c:\\USERS\\dana\\cx' } }), io: memIO, detected: { codex: true } });
  eq('CODEX_HOME inside home, other case → accepted', [inside.items[0].action, inside.items[0].target.abs], ['add', 'c:\\USERS\\dana\\cx\\config.toml']);
  const ad = planSetup({ ...base({ harness: 'claude-desktop', platform: 'win32', home: H, env: { APPDATA: 'E:\\Roaming' } }), io: memIO });
  eq('APPDATA outside home → outside_home', [ad.items[0].action, ad.items[0].reason], ['refuse', 'outside_home']);
  const lin = planSetup({ ...base({ harness: 'codex', platform: 'linux', home: '/home/dana', env: { CODEX_HOME: '/opt/codex' } }), io: memIO });
  eq('Linux: CODEX_HOME outside home → outside_home', lin.items[0].reason, 'outside_home');
}

// ── §7 ────────────────────────────────────────────────────────────────────
section('§7 guards (M1 under-home, M2 unverified cell, M10 backup before write)');
{
  // M1: a location answer outside home (a broken table) is refused, in plan and in execute.
  const outside = path.join(W.TMP, 'outside', 'mcp.json');
  mkdirSync(path.dirname(outside), { recursive: true });
  writeFileSync(outside, '{"mcpServers":{}}\n');
  const badLoc = { ...LOC, resolveLocation: (h, part, o) => (part === 'mcp' ? { ok: true, abs: outside, display: outside, verified: true, write: true } : LOC.resolveLocation(h, part, o)) };
  const p = planSetup(base({ harness: 'antigravity', locations: badLoc, detected: { antigravity: true } }));
  eq('M1 plan: outside_home', [p.items[0].action, p.items[0].reason], ['refuse', 'outside_home']);
  const forged = { ...planSetup(base({ harness: 'antigravity', detected: { antigravity: true } })) };
  forged.items = forged.items.map((it) => ({ ...it, file: outside, basis: sha(outside) }));
  const r = await executeSetup(forged);
  eq('M1 execute: a forged target outside home is refused', [r.results[0].outcome, r.results[0].reason], ['refused', 'outside_home']);
  eq('M1: the outside file is byte-identical', readFileSync(outside, 'utf8'), '{"mcpServers":{}}\n');

  // M2: an unverified cell is never written, even with the harness found.
  const unver = makeLocations({ overrides: { antigravity: { mcp: { darwin: [{ base: 'home', segs: ['.gemini', 'config', 'mcp_config.json'], verified: false, write: false }] } } } });
  writeFileSync(cursorFile, '{"mcpServers":{}}\n');
  const before = sha(cursorFile);
  const u = await apply(base({ harness: 'antigravity', locations: unver, detected: { antigravity: true } }));
  eq('M2: location_unverified, manual', [u.preview.items[0].method, u.preview.items[0].reason], ['manual', 'location_unverified']);
  eq('M2: file byte-identical', sha(cursorFile), before);
  const noTable = planSetup(base({ harness: 'antigravity', locations: null, detected: { antigravity: true } }));
  eq('no location table at all → location_unverified (fail closed)', noTable.items[0].reason, 'location_unverified');

  // M10: backup first — a backup that throws replaces nothing.
  writeFileSync(cursorFile, '{"mcpServers":{"a":{"command":"b"}}}\n');
  const before2 = sha(cursorFile);
  const io = { ...defaultIO(), writeExclusive: () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); } };
  const input = base({ harness: 'antigravity', detected: { antigravity: true } });
  const preview = planSetup(input);
  const res = await applySetup({ ...input, io }, { io }, { expectBasis: preview.basis });
  eq('M10: backup_failed', [res.results[0].outcome, res.results[0].reason], ['refused', 'backup_failed']);
  eq('M10: file byte-identical', sha(cursorFile), before2);
}

section('§8 F4: never written through a linked folder on the way from home');
{
  const { renameSync, rmSync } = await import('node:fs');
  const out = path.join(W.TMP, 'outside-f4');
  // (a) ~/.cursor is a link to a folder outside home: planned refusal, the outside file untouched.
  mkdirSync(path.join(out, 'cursorcfg'), { recursive: true });
  const outCursor = path.join(out, 'cursorcfg', 'mcp.json');
  writeFileSync(outCursor, '{"mcpServers":{"other":{"command":"x","env":{"KEY":"sk-PLANTED-f4"}}}}\n');
  const realCursorDir = path.join(HOME, '.gemini', 'config');
  renameSync(realCursorDir, path.join(W.TMP, 'cursor-aside'));
  symlinkSync(path.join(out, 'cursorcfg'), realCursorDir);
  const a = await apply(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('a linked ~/.cursor → refused symlink in the plan', [a.preview.items[0].action, a.preview.items[0].reason], ['refuse', 'symlink']);
  eq('…the outside file is byte-identical', readFileSync(outCursor, 'utf8'), '{"mcpServers":{"other":{"command":"x","env":{"KEY":"sk-PLANTED-f4"}}}}\n');
  ok('…said in Simple', /link/.test(a.preview.items[0].words.simple));
  // (b) Codex's TOML through a linked ~/.codex: refused.
  mkdirSync(path.join(out, 'codexcfg'), { recursive: true });
  writeFileSync(path.join(out, 'codexcfg', 'config.toml'), 'model = "x"\n');
  rmSync(path.join(HOME, '.codex'), { recursive: true, force: true });
  symlinkSync(path.join(out, 'codexcfg'), path.join(HOME, '.codex'));
  const b = await apply(base({ harness: 'codex', detected: { codex: true } }));
  eq('a linked ~/.codex → refused symlink', [b.preview.items[0].action, b.preview.items[0].reason], ['refuse', 'symlink']);
  eq('…the outside TOML is byte-identical', readFileSync(path.join(out, 'codexcfg', 'config.toml'), 'utf8'), 'model = "x"\n');
  rmSync(path.join(HOME, '.codex'));
  // (c) planned through a real folder, the folder swapped for a link before the write: the executor refuses.
  rmSync(realCursorDir);
  renameSync(path.join(W.TMP, 'cursor-aside'), realCursorDir);
  writeFileSync(cursorFile, '{"mcpServers":{}}\n');
  const plan = planSetup(base({ harness: 'antigravity', detected: { antigravity: true } }));
  eq('(c) planned add through the real folder', plan.items[0].action, 'add');
  renameSync(realCursorDir, path.join(W.TMP, 'cursor-aside2'));
  mkdirSync(path.join(out, 'swap'), { recursive: true });
  writeFileSync(path.join(out, 'swap', 'mcp.json'), '{"mcpServers":{}}\n');
  symlinkSync(path.join(out, 'swap'), realCursorDir);
  const r = await executeSetup(plan);
  eq('(c) executor: refused symlink', [r.results[0].outcome, r.results[0].reason], ['refused', 'symlink']);
  eq('(c) the file behind the link is byte-identical', readFileSync(path.join(out, 'swap', 'mcp.json'), 'utf8'), '{"mcpServers":{}}\n');
  rmSync(realCursorDir);
  renameSync(path.join(W.TMP, 'cursor-aside2'), realCursorDir);
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-install-json');

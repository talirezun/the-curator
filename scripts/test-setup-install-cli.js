#!/usr/bin/env node
/**
 * test-setup-install-cli.js — OFFLINE. The VENDOR COMMAND writer
 * (src/brain/setup-install/vendor-cli.js) with FAKE vendor binaries in a
 * temp folder — never a real `claude`, `codex`, `agy` or `opencode`.
 *
 * What it proves:
 *   §1 Claude Code is connected ONLY by `claude mcp add --scope user` (argv from the
 *      location table, one argument per element, a path with spaces intact), the vendor's
 *      file backed up into the run folder first, the result verified; none when already there;
 *      remove + add for a different entry
 *   §2 refusals: cli_failed (stderr's first line kept), cli_timeout, cli_unverified_result
 *      (the vendor wrote another entry: backup kept, nothing auto-restored), cli_not_found
 *      (no binary, a non-executable file, a binary outside the temp dir under test)
 *   §3 Windows: a `.cmd` / `.bat` shim is refused `cli_script_shim` (M5); Codex then falls back
 *      to the TOML writer; Claude Code to the prompt
 *   §4 Codex and Antigravity vendor argv shapes; OpenCode with a launch env → not used
 *   §5 execFile with shell:false and an argv ARRAY, never a string; a minimal env (no API key)
 *   §6 Undo of a vendor add runs the vendor's remove; refused after the entry changed
 *   §6c F2: an update that would drop the person's keys is refused before the press (names,
 *      never values); remove-then-failed-add says cli_partial, Undo restores the copy (never
 *      ~/.claude.json: the words give the exact re-add command); a failure that changed
 *      nothing says so; one that changed the file is cli_changed and undoable
 *   §7 M6: the post-check (a vendor that writes a different entry is never "connected")
 *   and the real home is untouched.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('cli');
process.env.ANTHROPIC_API_KEY = 'sk-PLANTED-cli-0000';
const { ok, eq, section, done } = counter();
const MI = await import('../src/brain/mcp-install.js');
MI.__setLaunchExists(() => true);
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const VC = await import('../src/brain/setup-install/vendor-cli.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');

const LOC = makeLocations();
const HOME = W.HOME;
const LAUNCH = { command: '/Applications/The Curator.app/Contents/Resources/mcp launcher', args: ['--domains-path', '/Users/dana/My Brain'] };
const CLAUDE_JSON = path.join(HOME, '.claude.json');

// ── fake vendor binaries (node scripts with an absolute shebang) ────────
const FAKE = `#!${process.execPath}
const fs = require('fs'); const path = require('path');
const self = __filename; const argv = process.argv.slice(2);
fs.writeFileSync(self + '.argv', JSON.stringify(argv));
fs.writeFileSync(self + '.env', JSON.stringify(Object.keys(process.env).sort()));
const mode = fs.existsSync(self + '.mode') ? fs.readFileSync(self + '.mode', 'utf8').trim() : 'ok';
if (mode === 'fail') { process.stderr.write('boom: the vendor failed\\nsecond line\\n'); process.exit(3); }
if (mode === 'failadd' && argv[1] === 'add') { process.stderr.write('add failed\\n'); process.exit(2); }
if (mode === 'hang') { setTimeout(() => {}, 60000); return; }
const kind = path.basename(self);
const home = process.env.HOME;
const dd = argv.indexOf('--');
if (kind === 'claude' || kind === 'agy') {
  const file = kind === 'claude' ? path.join(home, '.claude.json') : path.join(home, '.gemini', 'config', 'mcp_config.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const doc = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  doc.mcpServers = doc.mcpServers || {};
  if (argv[1] === 'remove') { delete doc.mcpServers[argv[argv.length - 1]]; }
  else {
    let name, cmd, args;
    if (kind === 'claude') { name = argv[6]; cmd = argv[dd + 1]; args = argv.slice(dd + 2); }
    else { name = argv[dd - 1]; cmd = argv[dd + 1]; args = argv.slice(dd + 2); }
    const env = {}; for (let k = 0; k < dd; k++) if (argv[k] === '--env' || argv[k] === '-e') { const [a, ...b] = argv[k + 1].split('='); env[a] = b.join('='); }
    if (doc.mcpServers[name] && kind === 'claude') { process.stderr.write('MCP server ' + name + ' already exists\\n'); process.exit(1); }
    doc.mcpServers[name] = { type: 'stdio', command: mode === 'wrong' ? '/somewhere/else' : cmd, args, env };
  }
  fs.writeFileSync(file, JSON.stringify(doc, null, 2));
  if (mode === 'scribble') { process.stderr.write('wrote, then failed\\n'); process.exit(4); }
} else if (kind === 'codex') {
  const file = path.join(home, '.codex', 'config.toml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const name = argv[2]; const cmd = argv[dd + 1]; const args = argv.slice(dd + 2);
  const q = (s) => JSON.stringify(s);
  text += '\\n[mcp_servers.' + name + ']\\ncommand = ' + q(cmd) + '\\nargs = [' + args.map(q).join(', ') + ']\\n';
  fs.writeFileSync(file, text);
}
`;
function fake(name, mode = 'ok') {
  const p = path.join(W.BIN, name);
  writeFileSync(p, FAKE);
  chmodSync(p, 0o755);
  if (mode === 'ok') rmSync(`${p}.mode`, { force: true }); else writeFileSync(`${p}.mode`, mode);
  return p;
}
const argvOf = (p) => JSON.parse(readFileSync(`${p}.argv`, 'utf8'));
const CLAUDE = fake('claude');
const CODEX = fake('codex');
const AGY = fake('agy');
const OPENCODE = fake('opencode');
const clis = { byBin: { claude: CLAUDE, codex: CODEX, agy: AGY, opencode: OPENCODE } };
const input = (h, o = {}) => ({ harness: h, role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, clis, detected: { [h]: true }, ...o });
async function apply(inp, ctx = {}) {
  const preview = planSetup(inp);
  return { preview, res: await applySetup(inp, ctx, { expectBasis: preview.basis }) };
}

section('§1 Claude Code: only through `claude mcp add --scope user`');
{
  const { preview, res } = await apply(input('claude-code'));
  const it = preview.items[0];
  eq('method vendor-cli, add', [it.method, it.action], ['vendor-cli', 'add']);
  eq('created (no ~/.claude.json before)', res.results[0].outcome, 'created');
  eq('argv exactly the table\'s, one element per argument', argvOf(CLAUDE), ['mcp', 'add', '--transport', 'stdio', '--scope', 'user', 'my-curator', '--', LAUNCH.command, ...LAUNCH.args]);
  const doc = JSON.parse(readFileSync(CLAUDE_JSON, 'utf8'));
  eq('the entry the vendor wrote is the planned one', [doc.mcpServers['my-curator'].command, doc.mcpServers['my-curator'].args], [LAUNCH.command, LAUNCH.args]);
  const again = await apply(input('claude-code'));
  eq('second run: none', [again.preview.items[0].action, again.res.results[0].outcome], ['none', 'unchanged']);
  // Existing state: backed up first, then remove + add.
  const state = { numStartups: 7, projects: { '/x': { mcpServers: {} } }, mcpServers: { 'my-curator': { type: 'stdio', command: '/old', args: [] }, other: { command: 'o' } } };
  writeFileSync(CLAUDE_JSON, JSON.stringify(state, null, 2));
  const before = readFileSync(CLAUDE_JSON);
  const u = await apply(input('claude-code'));
  eq('a different entry → update (remove, then add)', [u.preview.items[0].action, u.res.results[0].outcome], ['update', 'written']);
  eq('two vendor commands, remove first', u.res.results[0].argvs.map((a) => a[1]), ['remove', 'add']);
  ok('the vendor\'s file backed up first, original bytes', readFileSync(u.res.results[0].backup).equals(before));
  ok('the backup is in the run folder, not beside the file', !u.res.results[0].backup.startsWith(HOME));
  const doc2 = JSON.parse(readFileSync(CLAUDE_JSON, 'utf8'));
  eq('the rest of Claude Code\'s state is the vendor\'s, untouched by us', [doc2.numStartups, doc2.mcpServers.other], [7, { command: 'o' }]);
}

section('§1b a vendor script with `#!/usr/bin/env node` finds node (PATH)');
{
  rmSync(CLAUDE_JSON, { force: true });
  const p = path.join(W.BIN, 'claude');
  writeFileSync(p, FAKE.replace(`#!${process.execPath}`, '#!/usr/bin/env node'));
  chmodSync(p, 0o755);
  rmSync(`${p}.mode`, { force: true });
  const nodeDir = path.dirname(process.execPath);
  const MIN = '/usr/bin:/bin';
  ok('(precondition) node is not on the minimal PATH', !MIN.split(':').includes(nodeDir));
  const minimal = { PATH: MIN, HOME };
  const { res } = await apply(input('claude-code'), { vendorEnv: minimal });
  eq('a minimal PATH still runs the env-node script', [res.results[0].outcome, res.results[0].reason], ['created', undefined]);
  ok('the entry was written by the vendor', JSON.parse(readFileSync(CLAUDE_JSON, 'utf8')).mcpServers['my-curator'].command === LAUNCH.command);
  eq('the caller\'s env object is not changed', minimal, { PATH: MIN, HOME });
  const e = VC.withPathDirs({ PATH: MIN, HOME: '/h', SECRET: 's' }, [nodeDir, '/opt/x', 'relative', nodeDir], 'darwin');
  eq('withPathDirs: appended, deduplicated, absolute only, nothing else touched', e, { PATH: `${MIN}:${nodeDir}:/opt/x`, HOME: '/h', SECRET: 's' });
  eq('withPathDirs: Windows uses Path and ;', VC.withPathDirs({ Path: 'C:\\a' }, ['C:\\node'], 'win32'), { Path: 'C:\\a;C:\\node' });
  rmSync(CLAUDE_JSON, { force: true });
  fake('claude');
}

section('§1c CLAUDE_CONFIG_DIR relocates Claude Code\'s state: refuse, never write the wrong file');
{
  rmSync(CLAUDE_JSON, { force: true });
  const env = { CLAUDE_CONFIG_DIR: path.join(HOME, 'cc-config') };
  const p = planSetup(input('claude-code', { env }));
  eq('set → manual refusal config_relocated, no basis', [p.items[0].method, p.items[0].action, p.items[0].reason, p.items[0].basis], ['manual', 'refuse', 'config_relocated', null]);
  const before = existsSync(path.join(W.BIN, 'claude.argv')) ? readFileSync(path.join(W.BIN, 'claude.argv'), 'utf8') : null;
  const r = await applySetup(input('claude-code', { env }), {}, { expectBasis: p.basis });
  eq('apply writes nothing', [r.results.every((x) => x.outcome === 'refused'), existsSync(CLAUDE_JSON), r.runId], [true, false, null]);
  eq('...and the vendor was never run', existsSync(path.join(W.BIN, 'claude.argv')) ? readFileSync(path.join(W.BIN, 'claude.argv'), 'utf8') : null, before);
  eq('an empty value is "not set"', planSetup(input('claude-code', { env: { CLAUDE_CONFIG_DIR: ' ' } })).items[0].action, 'add');
  eq('other harnesses are not affected', planSetup(input('codex', { env })).items[0].reason === 'config_relocated', false);
}

section('§2 refusals');
{
  rmSync(CLAUDE_JSON, { force: true });
  fake('claude', 'fail');
  const f = await apply(input('claude-code'));
  eq('exit ≠ 0 → cli_failed', [f.res.results[0].outcome, f.res.results[0].reason], ['refused', 'cli_failed']);
  eq('stderr\'s first line kept for Pro', f.res.results[0].detail, 'boom: the vendor failed');
  fake('claude', 'hang');
  const t0 = Date.now();
  const h = await apply(input('claude-code'), { vendorTimeoutMs: 800 });
  eq('a hung command → cli_timeout', h.res.results[0].reason, 'cli_timeout');
  ok('stopped near the timeout', Date.now() - t0 < 10_000);
  writeFileSync(CLAUDE_JSON, '{"mcpServers":{}}');
  const keep = readFileSync(CLAUDE_JSON);
  fake('claude', 'wrong');
  const w = await apply(input('claude-code'));
  eq('the vendor wrote another entry → cli_unverified_result', w.res.results[0].reason, 'cli_unverified_result');
  ok('backup kept (the bytes from before)', w.res.results[0].backup && readFileSync(w.res.results[0].backup).equals(keep));
  ok('nothing auto-restored (the vendor\'s write stands)', readFileSync(CLAUDE_JSON, 'utf8').includes('/somewhere/else'));
  fake('claude');
  const none = planSetup(input('claude-code', { clis: { byBin: {} } }));
  eq('no claude on PATH → the prompt does it (cli_not_found)', [none.items[0].method, none.items[0].reason], ['manual', 'cli_not_found']);
  const plain = path.join(W.BIN, 'claude-noexec');
  writeFileSync(plain, 'x');
  chmodSync(plain, 0o644);
  eq('a non-executable file → cli_not_found', VC.vetBinary(plain, { platform: 'darwin', io: defaultIO() }).reason, 'cli_not_found');
  eq('under test, a binary outside the temp dir is never run', VC.vetBinary('/bin/sh', { platform: 'darwin', io: defaultIO() }).reason, 'cli_not_found');
}

section('§3 Windows: script shims refused (M5)');
{
  const io = { ...defaultIO(), realpath: (p) => p, lstat: () => ({ isFile: () => true, isSymbolicLink: () => false, mode: 0o755 }) };
  eq('M5: npm .cmd shim → cli_script_shim', VC.vetBinary('C:\\Users\\dana\\AppData\\Roaming\\npm\\codex.cmd', { platform: 'win32', io }).reason, 'cli_script_shim');
  eq('M5: .bat → cli_script_shim', VC.vetBinary('C:\\tools\\claude.bat', { platform: 'win32', io }).reason, 'cli_script_shim');
  eq('M5: no extension → cli_script_shim', VC.vetBinary('C:\\tools\\claude', { platform: 'win32', io }).reason, 'cli_script_shim');
  const shimToExe = { ...io, realpath: () => 'C:\\tools\\claude.ps1' };
  eq('M5: an .exe that resolves to a script → cli_script_shim', VC.vetBinary('C:\\tools\\claude.exe', { platform: 'win32', io: shimToExe }).reason, 'cli_script_shim');
  const shim = path.join(W.BIN, 'codex.cmd');
  writeFileSync(shim, '@echo off\r\n');
  const p = planSetup(input('codex', { platform: 'win32', clis: { byBin: { codex: shim } } }));
  eq('Windows Codex with a .cmd shim → the TOML writer', [p.items[0].method, p.items[0].action], ['toml-append', 'add']);
}

section('§4 Codex, Antigravity, OpenCode');
{
  const c = await apply(input('codex'));
  // v4.17.1 (A4): Codex is written by the TOML append; its CLI only CHECKS the result.
  eq('Codex: the TOML append even when a real executable exists', [c.preview.items[0].method, c.res.results[0].outcome], ['toml-append', 'created']);
  eq('Codex\'s own command is asked only to read it back (`mcp get … --json`), never to add', argvOf(CODEX), ['mcp', 'get', 'my-curator', '--json']);
  const a = await apply(input('antigravity'));
  eq('Antigravity: vendor, verified', [a.preview.items[0].method, a.res.results[0].outcome], ['vendor-cli', 'created']);
  eq('agy argv: flags, then the name, then `--`', argvOf(AGY), ['mcp', 'add', 'my-curator', '--', LAUNCH.command, ...LAUNCH.args]);
  const winLaunch = { ...LAUNCH, env: { ELECTRON_RUN_AS_NODE: '1' } };
  const o = planSetup(input('opencode', { launch: winLaunch }));
  // v4.17.1 (A1): OpenCode is never connected through its own command; the env goes under `environment`.
  eq('OpenCode with a launch env → written directly, env under `environment`', [o.items[0].method, JSON.parse(o.items[0]._next.toString('utf8')).mcp.servers['my-curator'].environment], ['opencode-merge', { ELECTRON_RUN_AS_NODE: '1' }]);
  const a2 = planSetup(input('antigravity', { launch: winLaunch }));
  eq('agy with env: -e K=V, the name, then `--`', a2.items[0]._argvs.at(-1).slice(0, 6), ['mcp', 'add', '-e', 'ELECTRON_RUN_AS_NODE=1', 'my-curator', '--']);
  const c2 = planSetup(input('claude-code', { launch: winLaunch }));
  eq('claude with env: the name, then --env K=V, then `--`', c2.items[0]._argvs.at(-1).slice(6, 10), ['my-curator', '--env', 'ELECTRON_RUN_AS_NODE=1', '--']);
  const nob = planSetup(input('antigravity', { clis: { byBin: {} } }));
  eq('Antigravity without agy → the JSON writer', nob.items[0].method, 'json-merge');
}

section('§5 argv only, never a shell; a minimal env');
{
  let seen = null;
  const spy = (bin, argv, opts, cb) => { seen = { bin, argv, opts }; cb(null, '', ''); return { stdin: { end() {} } }; };
  await VC.runVendor('/x/claude', ['mcp', 'add', 'a b', '$(rm -rf ~)'], { env: { PATH: '/bin' }, exec: spy });
  ok('execFile with an argv ARRAY', Array.isArray(seen.argv) && seen.argv[3] === '$(rm -rf ~)');
  eq('shell: false', seen.opts.shell, false);
  const bad = await VC.runVendor('/x/claude', 'mcp add my-curator', { exec: spy });
  eq('a string argv is refused', bad.error, 'bad_argv');
  const keys = JSON.parse(readFileSync(`${AGY}.env`, 'utf8'));
  ok('no API key reaches the vendor', !keys.includes('ANTHROPIC_API_KEY'), keys.join(','));
  ok('HOME is the plan\'s home', keys.includes('HOME'));
  const env = VC.vendorEnv('/h', 'darwin', { PATH: '/bin', ANTHROPIC_API_KEY: 'x', GITHUB_TOKEN: 'y', HOME: '/real' });
  eq('vendorEnv: allow-list, HOME pinned', env, { PATH: '/bin', HOME: '/h' });
}

section('§6 Undo of a vendor add');
{
  rmSync(CLAUDE_JSON, { force: true });
  const { res } = await apply(input('claude-code'));
  const u = planUndo(res.runId, { home: HOME, platform: 'darwin', clis, locations: LOC });
  eq('undo preview: the vendor\'s remove', [u.ok, u.items[0].action], [true, 'vendor-remove']);
  const r = await executeUndo(res.runId, { home: HOME, platform: 'darwin', clis, locations: LOC }, { expectBasis: u.basis });
  eq('undone', [r.ok, r.results[0].outcome], [true, 'removed']);
  eq('remove argv', argvOf(CLAUDE), ['mcp', 'remove', '--scope', 'user', 'my-curator']);
  ok('our entry is gone', !JSON.parse(readFileSync(CLAUDE_JSON, 'utf8')).mcpServers['my-curator']);
  const { res: res2 } = await apply(input('claude-code'));
  const doc = JSON.parse(readFileSync(CLAUDE_JSON, 'utf8'));
  doc.mcpServers['my-curator'].args = ['--changed'];
  writeFileSync(CLAUDE_JSON, JSON.stringify(doc));
  const u2 = planUndo(res2.runId, { home: HOME, platform: 'darwin', clis, locations: LOC });
  eq('the entry changed since → changed_since, nothing offered', [u2.ok, u2.refusals[0].reason], [false, 'changed_since']);
  writeFileSync(CLAUDE_JSON, '{"mcpServers":{"my-curator":{"type":"stdio","command":"/old","args":[]}}}');
  const { res: res3 } = await apply(input('claude-code'));
  const u3 = planUndo(res3.runId, { home: HOME, platform: 'darwin', clis, locations: LOC });
  eq('Claude Code update → undo_manual (never a file write of ~/.claude.json)', u3.refusals[0] && u3.refusals[0].reason, 'undo_manual');
}

section('§6b Undo of Codex\'s TOML append (v4.17.1: Codex is never written by its command): the verified file goes back, compare-and-swap');
{
  const CFG = path.join(HOME, '.codex', 'config.toml');
  const uctx = { home: HOME, platform: 'darwin', clis, locations: LOC };
  // (a) the vendor created the file → undo removes exactly that file
  rmSync(CFG, { force: true });
  rmSync(`${CODEX}.argv`, { force: true });
  const a = await apply(input('codex'), { seenBins: {} });
  eq('Codex created the file', [a.res.results[0].outcome, existsSync(CFG)], ['created', true]);
  const ua = planUndo(a.res.runId, uctx);
  eq('preview: a file removal, not the vendor\'s remove', [ua.ok, ua.items[0] && ua.items[0].action], [true, 'remove']);
  const ra = await executeUndo(a.res.runId, uctx, { expectBasis: ua.basis });
  eq('undone: the file the append made is gone, no vendor command run', [ra.ok, existsSync(CFG), existsSync(`${CODEX}.argv`)], [true, false, false]);
  // (b) the file existed → the copy taken before goes back, byte for byte
  const before = '[other]\nkeep = "me"\n';
  writeFileSync(CFG, before);
  const b = await apply(input('codex'), { seenBins: {} });
  eq('Codex wrote into an existing file', b.res.results[0].outcome, 'written');
  ok('the file now holds our entry', readFileSync(CFG, 'utf8').includes('my-curator'));
  const ub = planUndo(b.res.runId, uctx);
  eq('preview: restore the copy', [ub.ok, ub.items[0] && ub.items[0].action], [true, 'restore']);
  const rb = await executeUndo(b.res.runId, uctx, { expectBasis: ub.basis });
  eq('undone: the earlier bytes are back', [rb.ok, readFileSync(CFG, 'utf8')], [true, before]);
  // (c) the file moved since our write → refused, nothing written
  writeFileSync(CFG, before);
  const c = await apply(input('codex'), { seenBins: {} });
  const moved = readFileSync(CFG, 'utf8') + '# the person added this\n';
  writeFileSync(CFG, moved);
  const uc = planUndo(c.res.runId, uctx);
  eq('the file changed since → refused honestly', [uc.ok, uc.refusals[0] && uc.refusals[0].reason], [false, 'changed_since']);
  const rc = await executeUndo(c.res.runId, uctx);
  eq('and nothing was written', [rc.ok, readFileSync(CFG, 'utf8')], [false, moved]);
  // (d) never ~/.claude.json by file, even when the remove is unverified
  const unverified = { ...LOC, vendorRemoveArgv: (h) => (h === 'claude-code' ? { ok: false, refusal: 'cli_remove_unverified' } : LOC.vendorRemoveArgv(h, { name: 'my-curator' })) };
  rmSync(CLAUDE_JSON, { force: true });
  writeFileSync(CLAUDE_JSON, '{"mcpServers":{}}');
  fake('claude');
  const d = await apply(input('claude-code'));
  const ud = planUndo(d.res.runId, { ...uctx, locations: unverified });
  eq('Claude Code: never restored by file', [ud.ok, ud.refusals[0] && ud.refusals[0].reason], [false, 'undo_manual']);
  ok('~/.claude.json untouched by the plan', JSON.parse(readFileSync(CLAUDE_JSON, 'utf8')).mcpServers['my-curator'] !== undefined);
}

section('§6c F2: a vendor UPDATE never drops the person\'s keys, and a failure says what it left');
{
  const uctx = { home: HOME, platform: 'darwin', clis, locations: LOC };
  // (a) the existing entry holds keys the update would drop → refused BEFORE the press, named.
  fake('claude');
  const own = { mcpServers: { 'my-curator': { type: 'stdio', command: '/old/launcher', args: [], env: { DOMAINS_PATH: '/my/custom', MY_KEY: 'keep-me-secret' }, timeout: 30 }, other: { command: 'x' } } };
  writeFileSync(CLAUDE_JSON, JSON.stringify(own));
  const before = readFileSync(CLAUDE_JSON);
  rmSync(`${CLAUDE}.argv`, { force: true });
  const a = await apply(input('claude-code'));
  const it = a.preview.items[0];
  eq('own keys → refused entry_has_own_keys', [it.action, it.reason], ['refuse', 'entry_has_own_keys']);
  eq('…the dropped key NAMES', it.dropped, ['env.DOMAINS_PATH', 'env.MY_KEY', 'timeout']);
  ok('…named in Simple, never a value', /env\.DOMAINS_PATH, env\.MY_KEY, timeout/.test(it.words.simple) && !/keep-me-secret/.test(JSON.stringify(it.words)) && /setup prompt/.test(it.words.simple));
  ok('…named in Pro', /entry_has_own_keys/.test(it.words.pro) && /MY_KEY/.test(it.words.pro));
  ok('…the vendor never ran, the file is byte-identical', !existsSync(`${CLAUDE}.argv`) && readFileSync(CLAUDE_JSON).equals(before) && a.res.runId === null);
  eq('vendorDroppedKeys: an empty env, type, command, args → nothing dropped', VC.vendorDroppedKeys('claude-code', { type: 'stdio', command: '/o', args: [], env: {} }, LAUNCH), []);
  eq('vendorDroppedKeys: a planned env variable is not dropped', VC.vendorDroppedKeys('claude-code', { command: '/o', env: { ELECTRON_RUN_AS_NODE: '1' } }, { ...LAUNCH, env: { ELECTRON_RUN_AS_NODE: '1' } }), []);
  eq('vendorDroppedKeys: OpenCode environment + another key', VC.vendorDroppedKeys('opencode', { type: 'local', command: ['/o'], enabled: true, environment: { K: 'v' }, timeout: 5 }, LAUNCH), ['environment.K', 'timeout']);
  eq('vendorDroppedKeys: an unreadable entry → refused blind', VC.vendorDroppedKeys('codex', null, LAUNCH), ['*']);

  // (b) remove ran, add failed — Antigravity: cli_partial, true words, undone by the verified copy.
  const AG_JSON = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
  mkdirSync(path.dirname(AG_JSON), { recursive: true });
  const agOld = JSON.stringify({ mcpServers: { 'my-curator': { command: '/old/launcher', args: [] }, other: { command: 'o' } } }, null, 2);
  writeFileSync(AG_JSON, agOld);
  fake('agy', 'failadd');
  const b = await apply(input('antigravity'));
  const rb = b.res.results[0];
  eq('remove then a failed add → cli_partial', [b.preview.items[0].action, rb.outcome, rb.reason], ['update', 'refused', 'cli_partial']);
  ok('…the entry is really gone', JSON.parse(readFileSync(AG_JSON, 'utf8')).mcpServers['my-curator'] === undefined);
  ok('…the words say so (not "nothing else was changed")', /removed the old My Curator entry/.test(rb.words.simple) && /not connected/.test(rb.words.simple) && !/Nothing else/.test(rb.words.simple));
  ok('…a run row exists', !!b.res.runId);
  const ub = planUndo(b.res.runId, uctx);
  eq('…Undo offers to put the copy back', [ub.ok, ub.items[0] && ub.items[0].action], [true, 'restore']);
  const xb = await executeUndo(b.res.runId, uctx, { expectBasis: ub.basis });
  eq('…undone: the earlier bytes are back', [xb.ok, readFileSync(AG_JSON, 'utf8')], [true, agOld]);

  // (c) the same for Claude Code: never by file; the words give the one command to re-add.
  writeFileSync(CLAUDE_JSON, JSON.stringify({ mcpServers: { 'my-curator': { type: 'stdio', command: '/old/launcher', args: [], env: {} } } }));
  fake('claude', 'failadd');
  const c = await apply(input('claude-code'));
  const rc = c.res.results[0];
  eq('Claude Code: cli_partial', [rc.outcome, rc.reason], ['refused', 'cli_partial']);
  const want = VC.commandLine('claude', ['mcp', 'add', '--transport', 'stdio', '--scope', 'user', 'my-curator', '--', LAUNCH.command, ...LAUNCH.args], 'darwin');
  ok('…Simple gives the exact re-add command, quoted', rc.words.simple.endsWith(want) && /'\/Applications\/The Curator\.app/.test(want), rc.words.simple);
  const uc = planUndo(c.res.runId, uctx);
  eq('…Undo: undo_manual (never ~/.claude.json by file)', [uc.ok, uc.refusals[0] && uc.refusals[0].reason], [false, 'undo_manual']);

  // (d) a single add that failed and changed nothing: the words are true.
  rmSync(CLAUDE_JSON, { force: true });
  writeFileSync(CLAUDE_JSON, '{"mcpServers":{}}');
  fake('claude', 'fail');
  const d = await apply(input('claude-code'));
  eq('nothing changed → cli_failed, "as they were", the file byte-identical', [d.res.results[0].reason, /as they were/.test(d.res.results[0].words.simple), readFileSync(CLAUDE_JSON, 'utf8')], ['cli_failed', true, '{"mcpServers":{}}']);

  // (e) the command failed AFTER writing → cli_changed, the copy goes back (Antigravity).
  const agBefore = JSON.stringify({ mcpServers: { other: { command: 'o' } } });
  writeFileSync(AG_JSON, agBefore);
  fake('agy', 'scribble');
  const e = await apply(input('antigravity'));
  eq('wrote, then failed → cli_changed', [e.res.results[0].reason, !!e.res.runId], ['cli_changed', true]);
  const ue = planUndo(e.res.runId, uctx);
  const xe = await executeUndo(e.res.runId, uctx, { expectBasis: ue.basis });
  eq('…undone byte for byte', [ue.ok, xe.ok, readFileSync(AG_JSON, 'utf8')], [true, true, agBefore]);
  fake('agy');
  fake('claude');
}

section('§6d F4: a vendor command whose file sits behind a linked folder is not used');
{
  const { renameSync, symlinkSync } = await import('node:fs');
  const gem = path.join(HOME, '.gemini');
  const outside = path.join(W.TMP, 'outside-gemini');
  renameSync(gem, outside);
  symlinkSync(outside, gem);
  rmSync(`${AGY}.argv`, { force: true });
  const p = planSetup(input('antigravity'));
  eq('agy behind a linked ~/.gemini → refused symlink (no file writer either)', [p.items[0].action, p.items[0].reason], ['refuse', 'symlink']);
  const before = readFileSync(path.join(outside, 'config', 'mcp_config.json'));
  const r = await applySetup(input('antigravity'), {}, { expectBasis: p.basis });
  ok('…the vendor never ran and the file behind the link is byte-identical', !existsSync(`${AGY}.argv`) && readFileSync(path.join(outside, 'config', 'mcp_config.json')).equals(before) && r.results[0].outcome === 'refused');
  rmSync(gem);
  renameSync(outside, gem);
  // OpenCode has no file writer behind its command: the vendor branch's own check answers.
  const cfgOut = path.join(W.TMP, 'outside-config');
  mkdirSync(path.join(cfgOut, 'opencode'), { recursive: true });
  const hadConfig = existsSync(path.join(HOME, '.config'));
  if (hadConfig) renameSync(path.join(HOME, '.config'), path.join(W.TMP, 'config-aside'));
  symlinkSync(cfgOut, path.join(HOME, '.config'));
  const o = planSetup(input('opencode'));
  eq('opencode behind a linked ~/.config → refused symlink (the vendor branch)', [o.items[0].action, o.items[0].reason], ['refuse', 'symlink']);
  rmSync(path.join(HOME, '.config'));
  if (hadConfig) renameSync(path.join(W.TMP, 'config-aside'), path.join(HOME, '.config'));
}

section('§7 M6: the vendor post-check');
{
  writeFileSync(CLAUDE_JSON, '{"mcpServers":{}}');
  fake('claude', 'wrong');
  const w = await apply(input('claude-code'));
  eq('M6: a vendor that writes another entry is never "connected"', [w.res.results[0].outcome, w.res.results[0].reason], ['refused', 'cli_unverified_result']);
  eq('M6: vendorEntryMatches rejects another command', VC.vendorEntryMatches('claude-code', { command: '/x', args: LAUNCH.args }, LAUNCH), false);
  eq('M6: and another args', VC.vendorEntryMatches('claude-code', { command: LAUNCH.command, args: [] }, LAUNCH), false);
  eq('M6: the Windows env must be exact', VC.vendorEntryMatches('claude-code', { command: LAUNCH.command, args: LAUNCH.args }, { ...LAUNCH, env: { ELECTRON_RUN_AS_NODE: '1' } }), false);
  fake('claude');
}

section('§8 the REAL location table (S0), when this tree has it');
{
  let S0 = null;
  try { S0 = await import('../src/brain/harness-locations.js'); } catch { S0 = null; }
  if (!S0) console.log('  (skipped: src/brain/harness-locations.js is not in this tree yet)');
  else {
    for (const h of ['claude-code', 'codex', 'antigravity', 'opencode']) {
      const args = { name: 'my-curator', command: LAUNCH.command, args: LAUNCH.args, env: null, platform: 'darwin' };
      eq(`${h}: the stub's argv = S0's argv`, LOC.vendorAddArgv(h, args).argv, [...S0.vendorAddArgv(h, args).argv]);
    }
    const realIn = (h, o = {}) => input(h, { locations: S0, clis: { byBin: {} }, ...o });
    eq('S0: Claude Code without its command → the prompt', planSetup(realIn('claude-code')).items[0].method, 'manual');
    eq('S0: Codex without its command → TOML at ~/.codex/config.toml', [planSetup(realIn('codex')).items[0].method, planSetup(realIn('codex')).items[0].display], ['toml-append', '~/.codex/config.toml']);
    // v4.17.0 (owner A11): Cursor is a custom agent harness — its entry is the prompt's part.
    eq('S0: Cursor → custom (the prompt)', [planSetup(realIn('cursor')).items[0].method, planSetup(realIn('cursor')).items[0].reason], ['manual', 'no_writer']);
    // v4.17.1 (A6): verified from the owner's 2026-12-13 Windows report — merged directly (no `agy` there).
    eq('S0: Antigravity on Windows → the JSON writer at %USERPROFILE%\\.gemini\\config\\mcp_config.json', [planSetup(realIn('antigravity', { platform: 'win32', home: 'C:\\Users\\dana' })).items[0].method, planSetup(realIn('antigravity', { platform: 'win32', home: 'C:\\Users\\dana' })).items[0].display], ['json-merge', '%USERPROFILE%\\.gemini\\config\\mcp_config.json']);
    eq('S0: Claude Code ~/.claude.json is never a file target', S0.resolveLocation('claude-code', 'mcp', { platform: 'darwin', home: '/Users/dana', forWrite: true }).refusal, 'location_not_writable');
  }
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-install-cli');

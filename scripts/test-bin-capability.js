#!/usr/bin/env node
/**
 * test-bin-capability.js — OFFLINE. v4.17.0 package I (contract §3.5, §4.3,
 * §4.5; research A): the vendor binary is chosen by CAPABILITY, never by
 * "first on PATH".
 *
 *   §1 the help parser over the vendors' real usage lines: Claude Code,
 *      Codex, Antigravity, OpenCode 2.4.2 capable; OpenCode 1.19.2 (no
 *      --global, no command) NOT
 *   §2 the choice over fake binaries: PATH 1.19.2 + bundled 2.4.2 → the
 *      bundled one (why "capability"); only the old one → none; only a good
 *      one → "only-one"; the same file twice counts once
 *   §3 the probe's rules: vetBinary first (a non-executable / outside-temp
 *      binary is never run), argv only (no shell), 5 s, the env allow-list
 *      (no key reaches it), cached by realpath + mtime
 *   §4 the planner: none → OpenCode refused `cli_capability_missing` (the
 *      prompt), Codex falls back to its TOML writer; chosen → the vendor
 *      command runs THAT binary
 *   §5 the route (buildSetupInput): the PATH binary 1.19.2 and the desktop
 *      app's bundled 2.4.2 → the plan runs the bundled one
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { shFake } from './test-helpers/fake-vendor-help.js';
import { mkdirSync, writeFileSync, chmodSync, symlinkSync, utimesSync } from 'node:fs';
import path from 'node:path';

const W = makeWorld('bincap');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const BC = await import('../src/brain/setup-install/bin-capability.js');
const { HELP } = await import('./test-helpers/fake-vendor-help.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { makeLocations } = await import('./test-helpers/setup-locations-stub.js');
const io = defaultIO();

section('§1 the help parser (the vendors\' own usage lines)');
{
  eq('Claude Code: capable (--transport, --scope, a command)', BC.helpSupports('claude-code', HELP.claude).capable, true);
  eq('Codex: capable ([-- <COMMAND>...])', BC.helpSupports('codex', HELP.codex).capable, true);
  eq('Antigravity: capable', BC.helpSupports('antigravity', HELP.agy).capable, true);
  eq('OpenCode 2.4.2 (bundled): capable (--global, [<command...>])', BC.helpSupports('opencode', HELP.opencode).capable, true);
  eq('OpenCode 1.19.2 (PATH): NOT capable — names what is missing', BC.helpSupports('opencode', HELP['opencode-old']).missing, ['--global', '<command>']);
  eq('with an env to pass, the env flag is required too', BC.requiredFor('codex', { withEnv: true }).flags, ['--env']);
  ok('a flag named only inside another word does not count', !BC.helpHasFlag('--globals and --global-config', '--global'));
  ok('a harness with no vendor command is never "capable"', BC.helpSupports('cursor', HELP.opencode).capable === false);
}

const mk = (rel, kind, version, mode = 0o755) => {
  const p = path.join(W.TMP, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, shFake(kind, version));
  chmodSync(p, mode);
  return p;
};
const OLD = mk('path-bin/opencode', 'opencode-old', '1.19.2');
const NEW = mk('bundle/opencode-cli', 'opencode', '2.4.2');

section('§2 the choice');
{
  BC.__clearCapabilityCache();
  const a = await BC.chooseCapableBin('opencode', { candidates: [OLD, NEW], platform: 'darwin', io, home: W.HOME });
  eq('PATH 1.19.2 + bundled 2.4.2 → the bundled one, by capability', [a.chosen, a.version, a.why], [NEW, '2.4.2', 'capability']);
  eq('both were asked; the PATH one says why it lost (no secret, our own words)', a.tried.map((t) => [t.version, t.capable, t.missing]), [['1.19.2', false, ['--global', '<command>']], ['2.4.2', true, []]]);
  const b = await BC.chooseCapableBin('opencode', { candidates: [OLD, null], platform: 'darwin', io, home: W.HOME });
  eq('only the old one → none (cli_capability_missing follows)', [b.chosen, b.why], [null, 'none']);
  const c = await BC.chooseCapableBin('opencode', { candidates: [null, NEW], platform: 'darwin', io, home: W.HOME });
  eq('only a capable one → only-one', [c.chosen, c.why], [NEW, 'only-one']);
  const link = path.join(W.TMP, 'path-bin', 'opencode-link');
  symlinkSync(NEW, link);
  const d = await BC.chooseCapableBin('opencode', { candidates: [link, NEW], platform: 'darwin', io, home: W.HOME });
  eq('the same file reached twice counts once (→ only-one)', [d.why, d.tried.length], ['only-one', 1]);
}

section('§3 the probe: vetted, argv only, no key, 5 s, cached');
{
  BC.__clearCapabilityCache();
  const calls = [];
  const exec = (bin, argv, opts, cb) => { calls.push({ bin, argv: [...argv], opts }); setImmediate(() => cb(null, argv.includes('--help') ? HELP.opencode : '2.4.2\n', '')); return { stdin: { end() {} } }; };
  const noexec = mk('noexec/opencode', 'opencode', '2.4.2', 0o644);
  const r0 = await BC.probeBin(noexec, { platform: 'darwin', io, exec, home: W.HOME });
  eq('a file without an execute bit is never run', [r0.ok, calls.length], [false, 0]);
  const r1 = await BC.probeBin('/usr/bin/true', { platform: 'darwin', io, exec, home: W.HOME });
  eq('a binary outside the OS temp folder is never run under a test process', [r1.ok, calls.length], [false, 0]);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-PLANTED-BINCAP';
  const r2 = await BC.probeBin(NEW, { platform: 'darwin', io, exec, home: W.HOME });
  delete process.env.ANTHROPIC_API_KEY;
  ok('probed', r2.ok && r2.version === '2.4.2');
  eq('argv arrays only: `mcp add --help`, then `--version`', calls.map((c) => c.argv), [['mcp', 'add', '--help'], ['--version']]);
  ok('never a shell; a 5 s timeout; the vendor env allow-list (no key reaches it)', calls.every((c) => c.opts.shell === false && c.opts.timeout === 5000 && !Object.values(c.opts.env).some((v) => /PLANTED/.test(String(v))) && c.opts.env.HOME === W.HOME));
  await BC.probeBin(NEW, { platform: 'darwin', io, exec, home: W.HOME });
  eq('asked once: a second probe of the same file is the cache', calls.length, 2);
  utimesSync(NEW, new Date(), new Date(Date.now() + 5000));
  await BC.probeBin(NEW, { platform: 'darwin', io, exec, home: W.HOME });
  eq('a changed binary (mtime) is asked again', calls.length, 4);
  const slow = (bin, argv, opts, cb) => { const e = Object.assign(new Error('t'), { killed: true, signal: 'SIGKILL' }); setImmediate(() => cb(e, '', '')); return { stdin: { end() {} } }; };
  BC.__clearCapabilityCache();
  const s = await BC.chooseCapableBin('opencode', { candidates: [NEW], platform: 'darwin', io, exec: slow, home: W.HOME });
  eq('a probe that times out is not capable (none)', s.why, 'none');
}

section('§4 the planner follows the choice');
{
  const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
  const base = { role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: W.HOME, env: {}, launch: LAUNCH, locations: makeLocations(), detected: { opencode: true, codex: true } };
  const oc = planSetup({ ...base, harness: 'opencode', clis: { byBin: { opencode: OLD } }, capability: { opencode: { chosen: null, version: null, why: 'none' } } });
  // v4.17.1 (A1): OpenCode is written directly — the command is never run to connect it.
  eq('none → OpenCode is still connected by the app (opencode-merge), never by the PATH binary', [oc.items[0].method, oc.items[0].action, oc.items[0]._bin], ['opencode-merge', 'add', undefined]);
  const { seenFrom } = await import('../src/brain/setup-install/execute.js');
  eq('…and the check after the write asks no binary that cannot be trusted to read it (the PATH one, version unknown)', seenFrom({ clis: { byBin: { opencode: OLD } }, capability: { opencode: { chosen: null, why: 'none', tried: [{ bin: OLD, version: '1.19.2' }] } } }).seenVersions.opencode, '1.19.2');
  const cx = planSetup({ ...base, harness: 'codex', capability: { codex: { chosen: null, version: null, why: 'none' } } });
  eq('none → Codex falls back to its own TOML writer', cx.items[0].method, 'toml-append');
  const ok2 = planSetup({ ...base, harness: 'opencode', clis: { byBin: { opencode: OLD } }, capability: { opencode: { chosen: NEW, version: '2.4.2', why: 'capability' } } });
  eq('chosen → the plan is the same direct write (no binary runs to connect it)', [ok2.items[0].method, ok2.items[0]._bin], ['opencode-merge', undefined]);
  eq('chosen → that binary (not the PATH one) is the one that CHECKS the result', seenFrom({ clis: { byBin: { opencode: OLD } }, capability: { opencode: { chosen: NEW, version: '2.4.2', why: 'capability' } } }).seenBins.opencode, NEW);
}

section('§5 the route chooses the bundled OpenCode over the PATH one');
{
  // The route reads the INSTALL platform (process.platform on a CI runner); these checks are macOS's.
  const MI = await import('../src/brain/mcp-install.js');
  MI.__setPlatformOverride('darwin');
  const R = await import('../src/routes/setup-connect.js');
  const bundled = path.join(W.HOME, 'Library', 'Application Support', 'ai.opencode.desktop', 'cli', '2.4.2-arm64', 'opencode-cli');
  mkdirSync(path.dirname(bundled), { recursive: true });
  writeFileSync(bundled, shFake('opencode', '2.4.2'));
  chmodSync(bundled, 0o755);
  BC.__clearCapabilityCache();
  R.__setSetupDeps({
    launch: { launch: { command: '/app/node', args: ['/app/mcp/server.js'] }, launcherState: { required: false, present: true, message: null } },
    clis: { checked: true, byBin: { opencode: OLD } }, detected: { opencode: true }, running: {}, env: {}, locations: makeLocations(),
  });
  const input = await R.buildSetupInput({ harnesses: ['opencode'], role: 'knowledge', parts: ['mcp'] });
  eq('capability: the bundled CLI, by capability', [input.capability.opencode.chosen, input.capability.opencode.why], [bundled, 'capability']);
  const plan = planSetup(input);
  eq('the plan writes directly; the bundled binary is the one that checks', [plan.items[0].method, (await import('../src/brain/setup-install/execute.js')).seenFrom(input).seenBins.opencode], ['opencode-merge', bundled]);
  R.__setSetupDeps(null);
  MI.__setPlatformOverride(null);
}

section('§6 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-bin-capability');

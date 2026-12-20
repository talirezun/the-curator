#!/usr/bin/env node
/**
 * test-real-states-vendor-cli.js — LIVE_LOCAL. v4.17.1 GATE (G2): after The
 * Curator connects an agent harness, THE HARNESS ITSELF must see my-curator —
 * asked with the vendor's OWN command-line program, not with the app's reader.
 *
 * A sandbox computer is built from the owner's real states
 * (test-helpers/real-world.mjs: OpenCode's opencode.json + .jsonc pair as
 * found, Codex's config.toml cut before my-curator), an isolated server is
 * started on it, and Connect is pressed through the app's own HTTP routes
 * (plan → apply). Then, with HOME = the sandbox:
 *
 *   OpenCode  the real desktop app's bundled CLI (copied into the OS temp
 *             folder, where the app's test seam lets it run it as `opencode`):
 *             `opencode debug config --standalone` — the configuration
 *             OpenCode RESOLVED from every file it reads — must hold
 *             my-curator; `mcp list --standalone` is run and its answer
 *             printed (MEASURED 2026-12-13: OpenCode 2.4.2's `mcp list`
 *             prints "No MCP servers configured" even for an entry its own
 *             `mcp add` just wrote, so it cannot be the oracle);
 *   Codex     the ChatGPT app's bundled CLI: `codex mcp list --json` must list
 *             my-curator, enabled;
 *   both      the launch line the harness resolved is started and spoken to
 *             (MCP initialize + tools/list must offer get_project_context),
 *             and the app's own checklist must AGREE with the harness
 *             (Connected exactly when the harness sees it).
 *
 * Other servers in the owner's files are pointed at a command that cannot
 * reach a network (`otherServers: 'inert'`), so no vendor program contacts
 * anything. A CLI that is not on this computer is skipped with a ⊘ line
 * saying which. CURATOR_REAL_OPENCODE / CURATOR_REAL_CODEX name another copy.
 *
 * Acceptance ratchet (test-helpers/pending-ratchet.mjs): on v4.17.0 OpenCode
 * FAILS (the app refuses its own vendor's correct result `cli_unverified_result`
 * and its checklist says "not connected" while OpenCode reads the entry) and
 * Codex PASSES. REAL_STATES_STRICT=1 makes pending failures red.
 */
import { execFile, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, constants as fsc } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import * as RW from './test-helpers/real-world.mjs';
import { ratchet } from './test-helpers/pending-ratchet.mjs';

// Closed by package HAR (v4171): A2, A13 — the app writes the OpenCode entry itself and verifies it with OpenCode's own `debug config`.
const PENDING = {};
const R = ratchet(PENDING);
const { check, section } = R;

function findOpenCode() {
  if (process.env.CURATOR_REAL_OPENCODE) return existsSync(process.env.CURATOR_REAL_OPENCODE) ? process.env.CURATOR_REAL_OPENCODE : null;
  const dir = path.join(os.homedir(), 'Library', 'Application Support', 'ai.opencode.desktop', 'cli');
  let vs = [];
  try { vs = readdirSync(dir).filter((n) => /^\d+\.\d+\.\d+-/.test(n)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })); } catch { return null; }
  for (const v of vs) { const f = path.join(dir, v, 'opencode-cli'); if (existsSync(f)) return f; }
  return null;
}
function findCodex() {
  if (process.env.CURATOR_REAL_CODEX) return existsSync(process.env.CURATOR_REAL_CODEX) ? process.env.CURATOR_REAL_CODEX : null;
  const f = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex';
  return existsSync(f) ? f : null;
}

/** Run a vendor CLI with HOME = the sandbox and nothing else of the person's environment. */
function run(bin, args, { home, cwd, timeoutMs = 60_000 }) {
  return new Promise((resolve) => {
    execFile(bin, args, { cwd, timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024,
      env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: path.join(home, '..', 'tmp'), LANG: 'en_US.UTF-8' } },
    (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr), timedOut: !!(err && err.killed) }));
  });
}

/** Start an MCP server the way a harness would and ask for its tools. */
function mcpTools(command, args = [], env = {}, home, timeoutMs = 25_000) {
  return new Promise((resolve) => {
    let child;
    try { child = spawn(command, args, { env: { PATH: '/usr/bin:/bin', HOME: home, ...env }, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { resolve({ error: e.message }); return; }
    let buf = '';
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } resolve({ error: 'timed out' }); }, timeoutMs);
    child.on('error', (e) => { clearTimeout(timer); resolve({ error: e.message }); });
    child.stdout.on('data', (d) => {
      buf += d;
      for (const line of buf.split('\n')) {
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.id === 2) { clearTimeout(timer); try { child.kill('SIGTERM'); } catch { /* gone */ } resolve({ tools: ((m.result && m.result.tools) || []).map((t) => t.name) }); return; }
      }
    });
    const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'curator-gate', version: '1' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  });
}

/** v4.21.0: the real Claude Code CLI (`claude` on PATH, or CURATOR_REAL_CLAUDE). */
function findClaude() {
  if (process.env.CURATOR_REAL_CLAUDE) return existsSync(process.env.CURATOR_REAL_CLAUDE) ? process.env.CURATOR_REAL_CLAUDE : null;
  for (const d of [path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin']) { const f = path.join(d, 'claude'); if (existsSync(f)) return realpathSync(f); }
  return null;
}

const OC = findOpenCode();
const CX = findCodex();
const CC = findClaude();
if (!OC && !CX && !CC) {
  console.log('⊘ Neither OpenCode\'s CLI (the desktop app\'s ~/Library/Application Support/ai.opencode.desktop/cli/<ver>/opencode-cli) nor Codex\'s (/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex) is on this computer — skipping.');
  process.exit(0);
}

const base = RW.tempBase('vendor');
let server = null;
let code = 1;
try {
  const world = await RW.buildRealWorld(base, { codex: 'before-connect', opencode: 'before-connect', otherServers: 'inert' });
  const work = path.join(base, 'work');
  mkdirSync(work, { recursive: true });
  mkdirSync(path.join(base, 'tmp'), { recursive: true });
  const bin = path.join(base, 'bin');
  mkdirSync(bin, { recursive: true });
  // The app's test seam runs a vendor program only from inside the OS temp folder: a COPY.
  if (OC) copyFileSync(OC, path.join(bin, 'opencode'), fsc.COPYFILE_FICLONE);
  if (CC) copyFileSync(CC, path.join(bin, 'claude'), fsc.COPYFILE_FICLONE);
  server = await RW.startRealServer(world, { extraEnv: { CURATOR_TEST_SETUP_BIN_DIR: bin } });
  const A = RW.api(server.origin);
  const launcher = path.join(world.home, 'Library', 'Application Support', 'The Curator', 'bin', 'my-curator-mcp');

  // ── OpenCode ─────────────────────────────────────────────────────────
  if (!OC) console.log('\n⊘ OpenCode\'s CLI is not on this computer — its half is skipped.');
  else {
    section('OpenCode (' + path.basename(path.dirname(OC)) + ', the real CLI) — after The Curator\'s Connect');
    const v = await run(OC, ['--version'], { home: world.home, cwd: work });
    console.log('  opencode --version: ' + (v.stdout.trim() || v.stderr.trim()).split('\n')[0]);
    const resolved = async () => {
      const cfg = await run(OC, ['debug', 'config', '--standalone'], { home: world.home, cwd: work });
      let docs = [];
      try { docs = JSON.parse(cfg.stdout); } catch { docs = []; }
      return { cfg, entries: docs.filter((d) => d.type === 'document').map((d) => ({ file: path.basename(d.path), servers: (d.info && d.info.mcp && (d.info.mcp.servers || d.info.mcp)) || {} })) };
    };
    const pre = await resolved();
    check(null, pre.entries.length >= 1 && !pre.entries.some((e) => e.servers['my-curator']), 'before Connect, OpenCode resolves no my-curator (the state before v4.17.0\'s run)', JSON.stringify(pre.entries.map((e) => Object.keys(e.servers))));
    const plan = await A('POST', '/api/setup/connect/plan', { harness: 'opencode', role: 'knowledge', parts: ['mcp'] });
    let apply = { body: null };
    if (plan.body && plan.body.token) apply = await A('POST', '/api/setup/connect/apply', { token: plan.body.token });
    const res = ((apply.body && apply.body.results) || []).find((x) => x.part === 'mcp') || {};
    console.log('  the app\'s result: ' + JSON.stringify({ outcome: res.outcome, reason: res.reason, method: res.method }));
    const { cfg, entries } = await resolved();
    const found = entries.map((e) => e.servers['my-curator'] ? { file: e.file, entry: e.servers['my-curator'] } : null).filter(Boolean);
    console.log('  OpenCode resolved: ' + entries.map((e) => e.file + ' → ' + Object.keys(e.servers).join(', ')).join(' · '));
    check(null, cfg.code === 0 && entries.length >= 1, 'OpenCode reads its configuration (debug config)', cfg.stderr.slice(0, 300));
    check(null, found.length === 1, 'OpenCode itself resolves exactly one my-curator entry', JSON.stringify(found).slice(0, 300));
    check(null, entries.some((e) => e.servers.openrouter || e.servers.travel), 'the owner\'s other servers (the .jsonc) are still read');
    const list = await run(OC, ['mcp', 'list', '--standalone'], { home: world.home, cwd: work });
    console.log('  opencode mcp list --standalone: ' + JSON.stringify((list.stdout || list.stderr).trim().slice(0, 200)));
    if (found.length) {
      const e = found[0].entry;
      const cmd = Array.isArray(e.command) ? e.command : [e.command, ...(e.args || [])];
      check(null, cmd[0] === launcher || existsSync(cmd[0]), 'the entry names a program that exists', cmd[0]);
      const t = await mcpTools(cmd[0], cmd.slice(1), e.environment || {}, world.home);
      check(null, (t.tools || []).includes('get_project_context'), 'started as OpenCode would, it answers with The Curator\'s tools', JSON.stringify(t).slice(0, 200));
    }
    check('A2', res.outcome === 'written' || res.outcome === 'created' || res.outcome === 'verified', 'the app reports the MCP part done, because OpenCode reads it', JSON.stringify(res).slice(0, 200));
    const cl = (await A('GET', '/api/setup/connect/checklist?harness=opencode&role=knowledge')).body || {};
    const row = (cl.rows || []).find((r) => r.id === 'mcp') || {};
    check('A13', found.length > 0 && !/^(off|fix|broken)$/i.test(String(row.state || '')), 'the app\'s checklist agrees with OpenCode (Connected)', JSON.stringify(row).slice(0, 300));
  }

  // ── Codex ────────────────────────────────────────────────────────────
  if (!CX) console.log('\n⊘ Codex\'s CLI is not on this computer — its half is skipped.');
  else {
    section('Codex (the ChatGPT app\'s CLI) — after The Curator\'s Connect');
    const v = await run(CX, ['--version'], { home: world.home, cwd: work });
    console.log('  codex --version: ' + (v.stdout.trim() || v.stderr.trim()).split('\n').pop());
    const before = await run(CX, ['mcp', 'list', '--json'], { home: world.home, cwd: work });
    let pre = [];
    try { pre = JSON.parse(before.stdout); } catch { pre = []; }
    check(null, !pre.some((s) => s.name === 'my-curator'), 'before Connect, Codex does not list my-curator (the before-connect state)');
    const plan = await A('POST', '/api/setup/connect/plan', { harness: 'codex', role: 'knowledge', parts: ['mcp'] });
    let apply = { body: null };
    if (plan.body && plan.body.token) apply = await A('POST', '/api/setup/connect/apply', { token: plan.body.token });
    const res = ((apply.body && apply.body.results) || []).find((x) => x.part === 'mcp') || {};
    console.log('  the app\'s result: ' + JSON.stringify({ outcome: res.outcome, reason: res.reason, method: res.method }));
    const after = await run(CX, ['mcp', 'list', '--json'], { home: world.home, cwd: work });
    let post = [];
    try { post = JSON.parse(after.stdout); } catch { post = []; }
    const mine = post.find((s) => s.name === 'my-curator');
    check(null, after.code === 0, 'codex mcp list runs on the connected file', after.stderr.slice(-300));
    check(null, !!mine && mine.enabled === true, 'Codex itself lists my-curator, enabled', JSON.stringify(mine || post.map((s) => s.name)).slice(0, 300));
    check(null, post.some((s) => s.name === 'node_repl'), 'the owner\'s own server is still listed');
    if (mine && mine.transport) {
      const t = await mcpTools(mine.transport.command, mine.transport.args || [], mine.transport.env || {}, world.home);
      check(null, (t.tools || []).includes('get_project_context'), 'started as Codex would, it answers with The Curator\'s tools', JSON.stringify(t).slice(0, 200));
    }
    check(null, res.outcome === 'written', 'the app reports the MCP part written', JSON.stringify(res).slice(0, 200));
    const cl = (await A('GET', '/api/setup/connect/checklist?harness=codex&role=knowledge')).body || {};
    const row = (cl.rows || []).find((r) => r.id === 'mcp') || {};
    check(null, !!mine && row.state !== 'off', 'the app\'s checklist agrees with Codex', JSON.stringify(row).slice(0, 300));
  }
  // ── Claude Code in the terminal (v4.21.0, owner) ─────────────────────
  // The owner's state: my-curator is named in the Claude app's file only. Claude Code in the
  // terminal is its OWN agent harness: its Connect runs the vendor's `claude mcp add --scope user`,
  // the terminal then lists my-curator, and the Claude app's file is not touched. No `claude -p`:
  // in a sandbox home there is no sign-in, and a prompt would be a paid call.
  if (!CC) console.log('\n⊘ The Claude Code CLI (`claude`) is not on this computer — its half is skipped.');
  else {
    section('Claude Code in the terminal (the real `claude`) — after The Curator\'s Connect');
    const cenv = { DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1' };
    const crun = (args) => new Promise((resolve) => {
      execFile(CC, args, { cwd: work, timeout: 90_000, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024,
        env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: world.home, TMPDIR: path.join(base, 'tmp'), LANG: 'en_US.UTF-8', ...cenv } },
      (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr) }));
    });
    const v = await crun(['--version']);
    console.log('  claude --version: ' + (v.stdout.trim() || v.stderr.trim()).split('\n')[0]);
    const appFile = path.join(world.home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
    const sha = (f) => (existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : null);
    const appBefore = sha(appFile);
    check(null, /"my-curator"/.test(readFileSync(appFile, 'utf8')), 'the owner\'s state: my-curator is named in the Claude app\'s file');
    const pre = await crun(['mcp', 'get', 'my-curator']);
    check(null, pre.code !== 0 && /No MCP server named "my-curator"/.test(pre.stdout + pre.stderr), 'before Connect, the terminal has no my-curator (the Claude app\'s entry is not the terminal\'s)', (pre.stdout + pre.stderr).slice(0, 200));
    const ov0 = (await A('GET', '/api/setup/connect/overview')).body || {};
    const conn0 = (ov0.sections || []).find((x) => x && x.id === 'connect') || {};
    const cc0 = (conn0.items || []).find((i) => i && i.id === 'harness:claude-code');
    check(null, !cc0 || cc0.state !== 'ready', 'before Connect, Setup never says the terminal is connected', cc0 && { state: cc0.state, summary: cc0.summary });
    const plan = await A('POST', '/api/setup/connect/plan', { harness: 'claude-code', role: 'knowledge', parts: ['mcp'] });
    const pitem = ((plan.body && plan.body.items) || []).find((x) => x && x.part === 'mcp') || {};
    console.log('  the plan: ' + JSON.stringify({ ok: plan.body && plan.body.ok, method: pitem.method, action: pitem.action, reason: plan.body && plan.body.reason }).slice(0, 300));
    let apply = { body: null };
    if (plan.body && plan.body.token) apply = await A('POST', '/api/setup/connect/apply', { token: plan.body.token });
    const res = ((apply.body && apply.body.results) || []).find((x) => x.part === 'mcp') || {};
    console.log('  the app\'s result: ' + JSON.stringify({ outcome: res.outcome, reason: res.reason, method: res.method }));
    check(null, res.method === 'vendor-cli' || pitem.method === 'vendor-cli', 'Connect runs the vendor\'s own command (`claude mcp add --scope user`), never a write into ~/.claude.json', { plan: pitem.method, result: res.method });
    check(null, ['written', 'created', 'verified'].includes(res.outcome), 'the app reports the MCP part done', JSON.stringify(res).slice(0, 300));
    const got = await crun(['mcp', 'get', 'my-curator']);
    const out = got.stdout + got.stderr;
    console.log('  claude mcp get my-curator: ' + JSON.stringify(out.replace(/\s+/g, ' ').trim().slice(0, 260)));
    check(null, got.code === 0 && /my-curator/.test(out) && /User config/i.test(out), 'the terminal itself lists my-curator, at user scope', out.slice(0, 300));
    check(null, out.includes('my-curator-mcp') || out.includes('mcp/server.js'), 'its command is The Curator\'s launcher', out.slice(0, 300));
    const list = await crun(['mcp', 'list']);
    console.log('  claude mcp list: ' + JSON.stringify(list.stdout.split('\n').filter((l) => /my-curator/.test(l)).join(' ').slice(0, 200)));
    check(null, /my-curator:.*Connected/.test(list.stdout), '`claude mcp list` starts it and reports it Connected', list.stdout.slice(0, 400));
    let entry = null;
    try { entry = (JSON.parse(readFileSync(path.join(world.home, '.claude.json'), 'utf8')).mcpServers || {})['my-curator'] || null; } catch { entry = null; }
    if (entry && entry.command) {
      const t = await mcpTools(entry.command, entry.args || [], entry.env || {}, world.home);
      check(null, (t.tools || []).includes('get_project_context'), 'started as the terminal would, it answers with The Curator\'s tools', JSON.stringify(t).slice(0, 200));
    } else check(null, false, 'the entry the terminal wrote is readable in ~/.claude.json', entry);
    check(null, sha(appFile) === appBefore, 'connecting the terminal never touches the Claude app\'s file');
    const cl = (await A('GET', '/api/setup/connect/checklist?harness=claude-code&role=knowledge')).body || {};
    const row = (cl.rows || []).find((r) => r.id === 'mcp') || {};
    check(null, got.code === 0 && !/^(off|fix|broken)$/i.test(String(row.state || '')), 'the app\'s checklist agrees with the terminal (Connected)', JSON.stringify(row).slice(0, 300));
  }

  code = R.done('test-real-states-vendor-cli');
} catch (e) {
  console.log('  ✗ the suite crashed: ' + (e && e.stack || e));
  code = 1;
} finally {
  if (server) await server.stop();
  RW.removeBase(base);
}
process.exit(code);

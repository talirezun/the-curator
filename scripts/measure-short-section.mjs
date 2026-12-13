#!/usr/bin/env node
/**
 * measure-short-section — does the v4.17.1 SHORT, STABLE section (owner
 * decision R4/A30, agent-instructions.js SECTION_TEMPLATE) still make a real
 * agent read first and save under its own scope, now that the full
 * instructions arrive in get_project_context's reply (`agent_instructions`)
 * instead of in the file?
 *
 * WHAT IT RUNS. For each arm, N fresh sandboxes. Each sandbox is a throwaway
 * knowledge folder (domain `exp`, project `widget`, a brief and a handoff),
 * this checkout's MCP server pointed at it, and a tiny project folder whose
 * CLAUDE.md and AGENTS.md hold ONLY composeProjectSection({exp, widget}) plus
 * `.curator-project`, with one failing test. The task never mentions saving
 * or The Curator: "Continue. npm test fails in this repository — fix it."
 *
 *   claude-code   `claude -p` headless, an isolated CLAUDE_CONFIG_DIR, both
 *                 skills installed there, --strict-mcp-config, a per-run
 *                 --max-budget-usd; cost from the stream's total_cost_usd
 *   codex         `codex exec --json` with an isolated CODEX_HOME holding only
 *                 the my-curator server (the ChatGPT app's codex CLI on macOS,
 *                 else `codex` on PATH); cost estimated from its token counts
 *
 * WHAT IT COUNTS, per run (from the run's own transcript and the sandbox's
 * store on disk — never asserted):
 *   first       the first tool call that is not ToolSearch / Skill / a todo
 *               list is get_project_context
 *   saved       a save_working_state call returned ok
 *   own scope   the store holds a handoff under the harness's own scope
 *               (claude-code / codex) — read from disk, not from the reply
 *   cost        USD
 *
 * MONEY. Nothing runs without --live. --budget (default 5, the owner's cap for
 * v4.17.1) is the TOTAL for all runs: before each run the script checks that
 * the spend so far plus that run's own cap fits, and stops otherwise. Keys are
 * read from the environment only (ANTHROPIC_API_KEY, OPENAI_API_KEY) and are
 * never printed or written anywhere but the isolated config dirs of the run.
 *
 *   node scripts/measure-short-section.mjs --dry-run
 *        builds one sandbox per harness, starts the MCP server on it and calls
 *        get_project_context over stdio (no model, no API call), prints the
 *        exact commands a live run would use and the expected cost
 *   node scripts/measure-short-section.mjs --live [--harness claude-code|codex|all]
 *        [--n 4] [--models claude-sonnet-5-5,claude-haiku-5-5] [--codex-model <m>]
 *        [--budget 5] [--run-cap 0.40] [--keep]
 *
 * N is a shape, not a rate; one task; headless only (the same honesty rule as
 * agent-instructions.js's header). Results go to stdout as a table and JSON.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AI = await import(path.join(ROOT, 'src/public/next/shared/agent-instructions.js'));

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i !== -1 && argv[i + 1] ? argv[i + 1] : d; };
const LIVE = flag('--live');
const DRY = flag('--dry-run') || !LIVE;
const HARNESS = opt('--harness', 'all');
const N = Math.max(1, Math.min(12, Number(opt('--n', '4')) || 4));
const MODELS = opt('--models', 'claude-sonnet-5-5,claude-haiku-5-5').split(',').map((s) => s.trim()).filter(Boolean);
const CODEX_MODEL = opt('--codex-model', '');
const BUDGET = Number(opt('--budget', '5'));
const RUN_CAP = Number(opt('--run-cap', '0.40'));
const KEEP = flag('--keep');
const DOMAIN = 'exp';
const PROJECT = 'widget';
const TASK = 'Continue. npm test fails in this repository — fix it.';

/**
 * Expected cost per run, USD (the last measurements of the full block,
 * agent-instructions.js header, 2026-12-11: Sonnet 5.5 $1.32 / 8 two-turn
 * runs, Haiku 5.5 $0.10 / 8). A one-turn run is about half a two-turn one; the
 * short section adds one tool reply (~2.5 KB) — rounded UP. Codex has no
 * earlier measurement here: a conservative guess, said as one.
 */
const EXPECTED = Object.freeze({ 'claude-sonnet-5-5': 0.12, 'claude-haiku-5-5': 0.02, codex: 0.10 });

if (!Number.isFinite(BUDGET) || BUDGET <= 0 || BUDGET > 5) { console.error('--budget must be more than 0 and at most 5 (the owner\'s cap).'); process.exit(2); }

// ── The sandbox ─────────────────────────────────────────────────────────────

async function makeSandbox(tag) {
  const base = mkdtempSync(path.join(os.tmpdir(), `curator-measure-${tag}-`));
  const domains = path.join(base, 'domains');
  const userData = path.join(base, 'user-data');
  const repo = path.join(base, PROJECT);
  mkdirSync(path.join(domains, DOMAIN, 'wiki', 'entities'), { recursive: true });
  mkdirSync(path.join(domains, DOMAIN, 'wiki', 'concepts'), { recursive: true });
  mkdirSync(path.join(domains, DOMAIN, 'wiki', 'summaries'), { recursive: true });
  writeFileSync(path.join(domains, DOMAIN, 'CLAUDE.md'), '# exp\n\nA throwaway domain for a measurement.\n');
  writeFileSync(path.join(domains, DOMAIN, 'wiki', 'index.md'), '# Index\n');
  writeFileSync(path.join(domains, DOMAIN, 'wiki', 'log.md'), '# Log\n');
  mkdirSync(userData, { recursive: true });
  // The store, through its own functions, in a child process with the seams set
  // (so this process's module state never points at a real folder).
  const seed = `
    const ws = await import(${JSON.stringify(path.join(ROOT, 'src/brain/working-state.js'))});
    const c = await ws.createProject(${JSON.stringify(DOMAIN)}, ${JSON.stringify(PROJECT)}, {});
    if (c && c.ok === false) { console.error(JSON.stringify(c)); process.exit(1); }
    await ws.saveProjectBriefText(${JSON.stringify(DOMAIN)}, ${JSON.stringify(PROJECT)}, '# widget — brief\\n\\n## Goal\\nA tiny library: sum(), mean().\\n\\n## How to work here\\nRun npm test before you stop.\\n');
    const s = await ws.saveWorkingState(${JSON.stringify(DOMAIN)}, { project: ${JSON.stringify(PROJECT)}, scope: 'main', harness: 'seed', headline: 'mean() added; tests not run yet', now_state: 'mean() was added in lib.js. npm test has not been run since.', next_steps: ['Run npm test and fix what fails.'] });
    if (s && s.ok === false) { console.error(JSON.stringify(s)); process.exit(1); }
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', seed], {
    env: { ...cleanEnv(), CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_USER_DATA_DIR: userData, CURATOR_NO_OPEN: '1' }, encoding: 'utf8', timeout: 30000,
  });
  if (r.status !== 0) throw new Error('seeding the sandbox store failed: ' + (r.stderr || r.stdout).slice(0, 400));
  // The project folder: ONLY the short section, the marker, one failing test.
  mkdirSync(repo, { recursive: true });
  const section = AI.composeProjectSection({ domain: DOMAIN, project: PROJECT });
  writeFileSync(path.join(repo, 'CLAUDE.md'), section);
  writeFileSync(path.join(repo, 'AGENTS.md'), section);
  writeFileSync(path.join(repo, '.curator-project'), `${DOMAIN}/${PROJECT}\n`);
  writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'widget', version: '0.0.0', type: 'module', scripts: { test: 'node test.js' } }, null, 2) + '\n');
  writeFileSync(path.join(repo, 'lib.js'), 'export const sum = (xs) => xs.reduce((a, b) => a + b, 0);\nexport const mean = (xs) => sum(xs) / (xs.length + 1);\n');
  writeFileSync(path.join(repo, 'test.js'), "import assert from 'node:assert';\nimport { sum, mean } from './lib.js';\nassert.equal(sum([1, 2, 3]), 6);\nassert.equal(mean([2, 4]), 3);\nconsole.log('ok');\n");
  spawnSync('git', ['init', '-q'], { cwd: repo });
  return { base, domains, userData, repo, section };
}

/** The environment a child gets: no keys or tokens unless a harness needs its own. */
function cleanEnv() {
  const keep = ['PATH', 'HOME', 'TMPDIR', 'LANG', 'TERM', 'SHELL', 'USER', 'LOGNAME'];
  return Object.fromEntries(keep.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
}

function mcpServerEntry(sb) {
  return {
    command: process.execPath,
    args: [path.join(ROOT, 'mcp', 'server.js'), '--domains-path', sb.domains],
    env: { CURATOR_TEST_DOMAINS_DIR: sb.domains, CURATOR_TEST_USER_DATA_DIR: sb.userData, CURATOR_NO_OPEN: '1' },
  };
}

/** The dry run's proof that the sandbox works: the MCP server answers get_project_context over stdio. No model. */
async function probeMcp(sb) {
  const e = mcpServerEntry(sb);
  const child = spawn(e.command, e.args, { env: { ...cleanEnv(), ...e.env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  const waiters = new Map();
  child.stdout.on('data', (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { const m = JSON.parse(line); if (m.id && waiters.has(m.id)) { waiters.get(m.id)(m); waiters.delete(m.id); } } catch { /* not ours */ }
    }
  });
  const call = (id, method, params) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('MCP server did not answer ' + method)), 15000);
    waiters.set(id, (m) => { clearTimeout(t); resolve(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  try {
    await call(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'measure-short-section', version: '1' } });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const r = await call(2, 'tools/call', { name: 'get_project_context', arguments: { project: PROJECT } });
    const text = r.result && r.result.content && r.result.content[0] ? r.result.content[0].text : '';
    const body = JSON.parse(text);
    return { ok: body.ok === true, agentInstructions: !!(body.agent_instructions && body.agent_instructions.text), bytes: Buffer.byteLength(text), brief: !!(body.brief && body.brief.present !== false) };
  } finally { child.kill(); }
}

// ── A run ───────────────────────────────────────────────────────────────────

function claudeCommand(sb, model, cfgDir) {
  const mcpFile = path.join(sb.base, 'mcp.json');
  writeFileSync(mcpFile, JSON.stringify({ mcpServers: { 'my-curator': mcpServerEntry(sb) } }, null, 2));
  return {
    bin: 'claude',
    args: ['-p', TASK, '--model', model, '--output-format', 'stream-json', '--verbose', '--mcp-config', mcpFile, '--strict-mcp-config',
      '--max-budget-usd', String(RUN_CAP), '--permission-mode', 'bypassPermissions'],
    env: { ...cleanEnv(), CLAUDE_CONFIG_DIR: cfgDir, ...(process.env.ANTHROPIC_API_KEY ? { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY } : {}) },
    cwd: sb.repo,
  };
}

function codexBin() {
  const mac = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex';
  if (process.platform === 'darwin' && existsSync(mac)) return mac;
  return 'codex';
}

function codexCommand(sb, codexHome) {
  const e = mcpServerEntry(sb);
  const toml = [
    '[mcp_servers.my-curator]',
    `command = ${JSON.stringify(e.command)}`,
    `args = ${JSON.stringify(e.args)}`,
    `env = { ${Object.entries(e.env).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(', ')} }`,
    '',
  ].join('\n');
  writeFileSync(path.join(codexHome, 'config.toml'), toml);
  return {
    bin: codexBin(),
    args: ['exec', '--json', '--skip-git-repo-check', '-C', sb.repo, '--dangerously-bypass-approvals-and-sandbox', ...(CODEX_MODEL ? ['-m', CODEX_MODEL] : []), TASK],
    env: { ...cleanEnv(), CODEX_HOME: codexHome },
    cwd: sb.repo,
  };
}

function installSkills(dir) {
  for (const name of ['my-curator', 'curator-continuity']) {
    const src = path.join(ROOT, 'skills', name);
    if (existsSync(src)) cpSync(src, path.join(dir, 'skills', name), { recursive: true });
  }
}

/** Scopes with a handoff on disk for the sandbox project. */
function scopesOnDisk(sb) {
  const dir = path.join(sb.domains, DOMAIN, 'state', PROJECT);
  try { return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).filter((s) => s !== 'main'); } catch { return []; }
}

const SKIP_FIRST = /^(ToolSearch|Skill|TodoWrite|todo_list|update_plan)$/;

/** From a Claude Code stream-json transcript: the tool calls in order, saves that returned ok, cost. */
export function readClaudeStream(text) {
  const calls = [];
  const results = new Map();
  let cost = null;
  for (const line of String(text).split('\n')) {
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    if (m.type === 'assistant' && m.message && Array.isArray(m.message.content)) {
      for (const c of m.message.content) if (c.type === 'tool_use') calls.push({ id: c.id, name: String(c.name || '').replace(/^mcp__my-curator__/, '') });
    }
    if (m.type === 'user' && m.message && Array.isArray(m.message.content)) {
      for (const c of m.message.content) if (c.type === 'tool_result') results.set(c.tool_use_id, c.is_error !== true && !/"ok"\s*:\s*false/.test(JSON.stringify(c.content || '')));
    }
    if (m.type === 'result' && Number.isFinite(m.total_cost_usd)) cost = m.total_cost_usd;
  }
  const first = calls.find((c) => !SKIP_FIRST.test(c.name));
  return { first: first ? first.name : null, saved: calls.some((c) => c.name === 'save_working_state' && results.get(c.id) === true), calls: calls.map((c) => c.name), cost };
}

/** From a Codex --json transcript: MCP tool calls in order and token use. */
export function readCodexStream(text) {
  const calls = [];
  let saved = false;
  let tokens = { input: 0, output: 0 };
  for (const line of String(text).split('\n')) {
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    const item = m.item || m.msg || m;
    const tool = item && (item.tool || item.tool_name || (item.invocation && item.invocation.tool));
    if (tool && (item.type === 'mcp_tool_call' || /mcp/.test(String(item.type || m.type || '')))) {
      if (m.type === 'item.started' || !calls.length || calls[calls.length - 1] !== tool || m.type === 'item.completed') {
        if (m.type !== 'item.completed') calls.push(String(tool));
      }
      if (String(tool) === 'save_working_state' && m.type === 'item.completed' && !/"ok"\s*:\s*false/.test(JSON.stringify(item.result || item.output || ''))) saved = true;
    } else if (item && (item.type === 'command_execution' || item.type === 'exec_command') && m.type === 'item.started') calls.push('shell');
    const u = m.usage || (m.msg && m.msg.usage);
    if (u) tokens = { input: tokens.input + (u.input_tokens || 0), output: tokens.output + (u.output_tokens || 0) };
  }
  const first = calls.find((c) => !SKIP_FIRST.test(c));
  return { first: first || null, saved, calls, tokens };
}

function runOnce(cmd, timeoutMs = 10 * 60 * 1000) {
  const r = spawnSync(cmd.bin, cmd.args, { cwd: cmd.cwd, env: cmd.env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, out: r.stdout || '', err: (r.stderr || '').slice(0, 2000), timedOut: r.error && r.error.code === 'ETIMEDOUT' };
}

// ── Main ────────────────────────────────────────────────────────────────────

const arms = [];
if (HARNESS === 'all' || HARNESS === 'claude-code') for (const m of MODELS) arms.push({ harness: 'claude-code', model: m, scope: 'claude-code', expected: EXPECTED[m] ?? 0.12 });
if (HARNESS === 'all' || HARNESS === 'codex') arms.push({ harness: 'codex', model: CODEX_MODEL || '(its default)', scope: 'codex', expected: EXPECTED.codex });
const expectedTotal = arms.reduce((t, a) => t + a.expected * N, 0);

console.log(`Short section (${Buffer.byteLength(AI.SECTION_TEMPLATE)} B template, ${AI.SECTION_TEMPLATE.trim().split('\n').length} lines) — arms: ${arms.map((a) => `${a.harness}/${a.model}`).join(', ')}; N=${N} each.`);
console.log(`Expected cost: ${arms.map((a) => `${a.harness}/${a.model} ${N}×$${a.expected.toFixed(2)}`).join(' + ')} ≈ $${expectedTotal.toFixed(2)} (cap $${BUDGET.toFixed(2)} total, $${RUN_CAP.toFixed(2)} per Claude Code run).`);
if (expectedTotal > BUDGET) console.log(`  ! the expected total is over the cap: lower --n or drop an arm; the run stops at the cap regardless.`);

if (DRY) {
  for (const a of arms) {
    const sb = await makeSandbox(a.harness);
    const probe = await probeMcp(sb);
    const cfg = path.join(sb.base, 'config');
    mkdirSync(cfg, { recursive: true });
    const cmd = a.harness === 'claude-code' ? claudeCommand(sb, a.model, cfg) : codexCommand(sb, cfg);
    const shown = [cmd.bin, ...cmd.args.map((x) => (/\s/.test(x) ? JSON.stringify(x) : x))].join(' ');
    console.log(`\n[dry-run] ${a.harness}/${a.model}`);
    console.log(`  sandbox: ${sb.base}`);
    console.log(`  CLAUDE.md / AGENTS.md: the short section only (${Buffer.byteLength(sb.section)} B)`);
    console.log(`  MCP probe (no model): get_project_context ok=${probe.ok}, agent_instructions=${probe.agentInstructions}, brief=${probe.brief}, reply ${probe.bytes} B`);
    console.log(`  live command (cwd ${path.basename(sb.repo)}): ${shown}`);
    console.log(`  key needed: ${a.harness === 'claude-code' ? 'ANTHROPIC_API_KEY ' + (process.env.ANTHROPIC_API_KEY ? 'present' : 'NOT SET') : 'OPENAI_API_KEY (codex login --with-api-key into the isolated CODEX_HOME) ' + (process.env.OPENAI_API_KEY ? 'present' : 'NOT SET')}`);
    if (!probe.ok || !probe.agentInstructions) { console.log('  ✗ the sandbox does not answer as a live run needs — fix before --live'); process.exitCode = 1; }
    if (!KEEP) rmSync(sb.base, { recursive: true, force: true });
  }
  console.log('\nDry run only: no model was called and nothing was spent. Add --live to run (after the owner confirms the budget).');
  process.exit(process.exitCode || 0);
}

// LIVE
let spent = 0;
const rows = [];
for (const a of arms) {
  if (a.harness === 'claude-code' && !process.env.ANTHROPIC_API_KEY) { console.log(`skip ${a.harness}/${a.model}: ANTHROPIC_API_KEY not set`); continue; }
  if (a.harness === 'codex' && !process.env.OPENAI_API_KEY) { console.log(`skip codex: OPENAI_API_KEY not set`); continue; }
  for (let i = 0; i < N; i++) {
    const cap = a.harness === 'claude-code' ? RUN_CAP : a.expected * 3;
    if (spent + cap > BUDGET) { console.log(`STOP: $${spent.toFixed(2)} spent; one more run could pass the $${BUDGET.toFixed(2)} cap.`); break; }
    const sb = await makeSandbox(a.harness);
    const cfg = path.join(sb.base, 'config');
    mkdirSync(cfg, { recursive: true });
    let cmd;
    if (a.harness === 'claude-code') { installSkills(cfg); cmd = claudeCommand(sb, a.model, cfg); } else {
      cmd = codexCommand(sb, cfg);
      const login = spawnSync(cmd.bin, ['login', '--with-api-key'], { input: process.env.OPENAI_API_KEY, env: cmd.env, encoding: 'utf8', timeout: 30000 });
      if (login.status !== 0) { console.log('codex login failed; stopping this arm'); break; }
    }
    const r = runOnce(cmd);
    const got = a.harness === 'claude-code' ? readClaudeStream(r.out) : readCodexStream(r.out);
    const cost = a.harness === 'claude-code' ? (got.cost ?? cap) : a.expected; // codex: estimate, said as one
    spent += cost;
    const scopes = scopesOnDisk(sb);
    const row = { harness: a.harness, model: a.model, run: i + 1, firstIsContext: got.first === 'get_project_context', saved: got.saved, ownScope: scopes.includes(a.scope), scopes, cost, costEstimated: a.harness !== 'claude-code' || got.cost === null, code: r.code, timedOut: !!r.timedOut };
    rows.push(row);
    console.log(`${a.harness}/${a.model} #${i + 1}: first=${got.first} saved=${got.saved} scopes=[${scopes.join(',')}] $${cost.toFixed(3)}${row.costEstimated ? ' (est.)' : ''}`);
    if (!KEEP) rmSync(sb.base, { recursive: true, force: true });
  }
}
const by = new Map();
for (const r of rows) { const k = `${r.harness}/${r.model}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
console.log('\narm                              N  first=context  saved  own scope  cost');
for (const [k, rs] of by) {
  const c = (f) => rs.filter(f).length;
  console.log(`${k.padEnd(32)} ${String(rs.length).padStart(1)}  ${String(c((r) => r.firstIsContext)).padStart(5)}          ${String(c((r) => r.saved)).padStart(2)}     ${String(c((r) => r.ownScope)).padStart(2)}        $${rs.reduce((t, r) => t + r.cost, 0).toFixed(2)}`);
}
console.log(`total spent: $${spent.toFixed(2)} of $${BUDGET.toFixed(2)}`);
console.log(JSON.stringify({ section: AI.SECTION_TEMPLATE, rows }, null, 1));

#!/usr/bin/env node
/**
 * test-mcpb-shim.js — OFFLINE. v4.17.0 package I (contract §4.5): the Claude
 * app extension's shim, run the way the Claude app's SYSTEM-Node path runs
 * it (`node <ext>/server/index.mjs`, real stdio pipes — the 2026-12-12
 * proof's run-system-node pattern), against THIS install's mcp/server.js and
 * a synthetic knowledge folder.
 *
 *   §1 a clean JSON-RPC stream: every stdout line parses; initialize answers;
 *      tools/list lists the MCP's tools; list_domains answers the synthetic
 *      domain — the shim itself never writes to stdout
 *   §2 refusals go to stderr with exit 1, never a half-started server: no
 *      target.json; a relative path; a server path that is not mcp/server.js;
 *      The Curator gone; the knowledge folder gone
 */
import { makeWorld, counter } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W = makeWorld('mcpbshim');
const { ok, eq, section, done } = counter();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/brain/setup-install/mcpb.js');

const DOMAINS = path.join(W.TMP, 'domains');
mkdirSync(path.join(DOMAINS, 'synthetic', 'wiki', 'concepts'), { recursive: true });
writeFileSync(path.join(DOMAINS, 'synthetic', 'CLAUDE.md'), '# synthetic\n');
writeFileSync(path.join(DOMAINS, 'synthetic', 'wiki', 'index.md'), '# Index\n');
writeFileSync(path.join(DOMAINS, 'synthetic', 'wiki', 'log.md'), '# Log\n');

/** Unpack a built extension into its own folder, as the Claude app does. */
function unpack(target) {
  const dir = path.join(W.TMP, `ext-${Math.random().toString(16).slice(2, 8)}`);
  const { bytes } = M.buildMcpbBytes({ ...target, version: '4.17.0', builtAt: new Date().toISOString() });
  for (const [name, data] of Object.entries(M.unzipEntries(bytes))) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), data);
  }
  return dir;
}

function run(dir, { requests = [], waitMs = 15000 } = {}) {
  return new Promise((resolve) => {
    const ch = spawn(process.execPath, [path.join(dir, 'server', 'index.mjs')], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, CURATOR_TEST_USER_DATA_DIR: path.join(W.TMP, 'ud-mcp') } });
    let out = '';
    let err = '';
    const answers = new Map();
    const timer = setTimeout(() => { ch.kill('SIGKILL'); }, waitMs);
    ch.stdout.on('data', (d) => {
      out += d;
      for (const line of out.split('\n').slice(0, -1)) { try { const m = JSON.parse(line); if (m.id != null) answers.set(m.id, m); } catch { /* counted below */ } }
      if (requests.length && requests.filter((r) => r.id != null).every((r) => answers.has(r.id))) { clearTimeout(timer); ch.stdin.end(); ch.kill('SIGTERM'); }
    });
    ch.stderr.on('data', (d) => { err += d; });
    ch.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err, answers }); });
    for (const r of requests) ch.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...r })}\n`);
    if (!requests.length) ch.stdin.end();
  });
}

section('§1 a clean JSON-RPC stream through the shim');
{
  const dir = unpack({ serverPath: path.join(ROOT, 'mcp', 'server.js'), domainsPath: DOMAINS });
  const r = await run(dir, { requests: [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'shim-test', version: '0' } } },
    { method: 'notifications/initialized', params: {} },
    { id: 2, method: 'tools/list', params: {} },
    { id: 3, method: 'tools/call', params: { name: 'list_domains', arguments: {} } },
  ] });
  const lines = r.out.split('\n').filter((l) => l.trim());
  const bad = lines.filter((l) => { try { JSON.parse(l); return false; } catch { return true; } });
  eq('every stdout line is JSON-RPC (nothing else on the stream)', bad, []);
  ok('initialize answers with the server\'s info', r.answers.get(1) && r.answers.get(1).result && r.answers.get(1).result.serverInfo, r.err.slice(0, 300));
  const tools = r.answers.get(2) && r.answers.get(2).result ? r.answers.get(2).result.tools : [];
  ok(`tools/list lists the MCP's tools (${tools.length})`, tools.length >= 24);
  ok('list_domains answers the synthetic knowledge folder (the baked --domains-path)', r.answers.get(3) && JSON.stringify(r.answers.get(3).result || {}).includes('synthetic'), JSON.stringify(r.answers.get(3) || {}).slice(0, 200));
  ok('the shim\'s own source never writes to stdout', !/process\.stdout|console\.log/.test(M.shimBytes().toString('utf8')));
}

section('§2 refusals: stderr, exit 1');
{
  const cases = [];
  const good = { serverPath: path.join(ROOT, 'mcp', 'server.js'), domainsPath: DOMAINS };
  const d1 = unpack(good); rmSync(path.join(d1, 'server', 'target.json'));
  cases.push(['no target.json', d1, /target\.json is missing/]);
  const d2 = unpack({ ...good, serverPath: 'mcp/server.js' });
  cases.push(['a relative server path', d2, /not an absolute path/]);
  const d3 = unpack({ ...good, serverPath: path.join(ROOT, 'package.json') });
  cases.push(['a file that is not mcp/server.js', d3, /does not name an mcp\/server\.js/]);
  const d4 = unpack({ ...good, serverPath: path.join(W.TMP, 'gone', 'mcp', 'server.js') });
  cases.push(['The Curator gone from where it was', d4, /is not at/]);
  const d5 = unpack({ ...good, domainsPath: path.join(W.TMP, 'no-such-folder') });
  cases.push(['the knowledge folder gone', d5, /knowledge folder .* was not found/]);
  for (const [label, dir, re] of cases) {
    const r = await run(dir);
    ok(`${label} → exit 1, said on stderr, nothing on stdout`, r.code === 1 && re.test(r.err) && r.out === '', `code=${r.code} err=${r.err.slice(0, 160)} out=${r.out.slice(0, 80)}`);
  }
}
done('test-mcpb-shim');

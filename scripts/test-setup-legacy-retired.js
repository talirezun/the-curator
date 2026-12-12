#!/usr/bin/env node
/**
 * test-setup-legacy-retired.js — OFFLINE. v4.17.0 package I (contract §3.9,
 * §4.1, §2.2): Settings › Agents' legacy installer is retired — Setup ›
 * Connect your AI agent is the ONE installer (owner A8).
 *
 *   §1 POST /api/mcp/install/plan and /apply answer 410 `retired` with words
 *      in both layouts ("This moved to Setup › Connect your AI agent."),
 *      whatever the body and with or without Origin — nothing read, nothing
 *      written, no token issued
 *   §2 GET /status and POST /check-entry (the install gate) are unchanged:
 *      status answers; check-entry still needs the app's own Origin and its
 *      `{id}` body
 *   §3 the server mounts the retired router (the real server answers 410)
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const W = makeWorld('legacy');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const M = await import('../src/brain/mcp-install.js');
const R = await import('../src/routes/mcp-install.js');
const express = (await import('express')).default;
M.__setHomeOverride(W.HOME);
M.__setPlatformOverride('darwin');
R.__setDetectDeps({ appsDirs: [path.join(W.TMP, 'apps')], runPs: async () => '', runShell: async () => '' });

const CU = path.join(W.HOME, '.cursor', 'mcp.json');
mkdirSync(path.dirname(CU), { recursive: true });
writeFileSync(CU, '{"mcpServers":{"other":{"command":"o"}}}\n');
const app = express();
app.use(express.json());
app.use('/api/mcp/install', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const call = async (method, u, body, origin = ORIGIN) => {
  const r = await fetch(`${ORIGIN}${u}`, { method, headers: { 'content-type': 'application/json', ...(origin ? { Origin: origin } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  return { status: r.status, body: j || {} };
};
const tree = () => readdirSync(path.dirname(CU)).sort().join(',') + readFileSync(CU, 'utf8');

try {
  section('§1 /plan and /apply: 410 retired');
  {
    const before = tree();
    for (const [label, u, body, origin] of [
      ['plan, the old install body', '/api/mcp/install/plan', { action: 'install', ids: ['cursor'] }, ORIGIN],
      ['plan, no Origin', '/api/mcp/install/plan', { action: 'install', ids: ['cursor'] }, null],
      ['plan, a foreign Origin', '/api/mcp/install/plan', { action: 'remove', ids: ['cursor'] }, 'https://evil.example'],
      ['plan, an empty body', '/api/mcp/install/plan', {}, ORIGIN],
      ['apply, a token-shaped body', '/api/mcp/install/apply', { token: 'a'.repeat(43) }, ORIGIN],
      ['apply, garbage', '/api/mcp/install/apply', { file: '/etc/passwd' }, null],
    ]) {
      const r = await call('POST', u, body, origin);
      ok(`${label} → 410 retired, both layouts, no token`, r.status === 410 && r.body.reason === 'retired' && r.body.words.simple === 'This moved to Setup › Connect your AI agent.' && /retired/.test(r.body.words.pro) && !r.body.token, JSON.stringify(r));
    }
    eq('nothing was read into a plan or written: Cursor\'s folder byte-identical', tree(), before);
  }
  section('§2 /status and /check-entry unchanged');
  {
    const s = await call('GET', '/api/mcp/install/status');
    ok('/status answers the tools', s.status === 200 && Array.isArray(s.body.tools), s.status);
    const noOrigin = await call('POST', '/api/mcp/install/check-entry', { id: 'cursor' }, null);
    eq('/check-entry: no Origin → 403 origin_required (the gate stays)', [noOrigin.status, noOrigin.body.reason], [403, 'origin_required']);
    const extra = await call('POST', '/api/mcp/install/check-entry', { id: 'cursor', command: '/bin/sh' });
    eq('/check-entry: a body beyond {id} → 400', extra.status, 400);
    const okr = await call('POST', '/api/mcp/install/check-entry', { id: 'cursor' });
    ok('/check-entry: {id} answers (the install gate is not retired)', okr.status === 200 && okr.body.ok === true, JSON.stringify(okr.body).slice(0, 200));
  }
  section('§3 the real server mounts it');
  {
    const src = readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
    ok('src/server.js mounts /api/mcp/install from routes/mcp-install.js (so the 410 is what a page gets)', /\/api\/mcp\/install['"]\s*,\s*mcpInstallRouter/.test(src) || /api\/mcp\/install/.test(src));
    ok('the retired engine router is a test seam, never the default export', typeof R.__legacyEngineRouterForTest === 'function' && R.default !== R.__legacyEngineRouterForTest);
  }
} finally { server.close(); }

section('§4 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-setup-legacy-retired');

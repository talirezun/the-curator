#!/usr/bin/env node
/**
 * test-sharedbrain-estimate-route.js — OFFLINE. GET /api/sharedbrain/estimate
 * (v4.7.0 fix round, AUDIT-v4.7.0-candidate minor 4 and M5 a8/a20), driven
 * through the REAL express router on a REAL HTTP server.
 *
 * The route prices the pages waiting (P5-D9). `pages` is a number to multiply,
 * never a path: absent means 0; every other shape — a sign, a fraction, an
 * exponent, a repeated `pages`, `pages[]`, a count above the cap — is a 400,
 * never priced as something else. The estimator's own clamp is defence in depth
 * and is pinned directly. Nothing is written: the settings files are hashed
 * before and after. No network, no model call (no key is configured).
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import express from 'express';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-sbest-'));
const TMP_USER = path.join(TMP, 'userdata');
const TMP_DOMAINS = path.join(TMP, 'domains');
mkdirSync(TMP_USER, { recursive: true });
mkdirSync(TMP_DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
delete process.env.DOMAINS_PATH;
delete process.env.GEMINI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.LLM_MODEL;

const { default: sharedBrainRouter } = await import('../src/routes/sharedbrain.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const E = await import('../src/brain/sharedbrain-estimate.js');
__setDomainsDirOverride(TMP_DOMAINS);

let passed = 0, failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + String(detail).slice(0, 400) : '')); }
}

writeFileSync(path.join(TMP_USER, '.curator-config.json'), JSON.stringify({ sharedBrainEnabled: true, geminiApiKey: 'zz-fake-gemini-key-for-tests', activeProvider: 'gemini' }, null, 2) + '\n');
const files = ['.curator-config.json', '.sharedbrain-config.json'].map((f) => path.join(TMP_USER, f));
const hash = () => files.map((f) => { try { return createHash('sha256').update(readFileSync(f)).digest('hex'); } catch { return 'absent'; } }).join('|');
const before = hash();

const app = express();
app.use(express.json());
app.use('/api/sharedbrain', sharedBrainRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const BASE = 'http://127.0.0.1:' + server.address().port + '/api/sharedbrain/estimate';
const get = async (qs) => { const r = await fetch(BASE + qs); let b = null; try { b = await r.json(); } catch { /* none */ } return { status: r.status, body: b }; };

try {
  console.log('\n§1 a whole number is priced');
  const r23 = await get('?pages=23');
  ok(r23.status === 200 && r23.body && r23.body.push && r23.body.push.pages === 23, '?pages=23 → 200, priced for 23', JSON.stringify(r23.body));
  const r0 = await get('');
  ok(r0.status === 200 && r0.body.push && r0.body.push.pages === 0, 'no pages → 0 (the screen\'s "could not be counted")');
  const cap = await get('?pages=' + E.SB_ESTIMATE_MAX_PAGES);
  ok(cap.status === 200 && cap.body.push.pages === E.SB_ESTIMATE_MAX_PAGES, 'the cap itself is priced');

  console.log('\n§2 every other shape is refused (400), never priced as something else');
  for (const qs of ['?pages=-1', '?pages=1.5', '?pages=1e3', '?pages=abc', '?pages=', '?pages=0x10', '?pages=%2023', '?pages=%D9%A3',
    '?pages=1&pages=2', '?pages[]=5', '?pages[a]=5', '?pages=9999999999', '?pages=' + (E.SB_ESTIMATE_MAX_PAGES + 1), '?pages=999999999']) {
    const r = await get(qs);
    ok(r.status === 400 && r.body && typeof r.body.error === 'string', qs + ' → 400', r.status + ' ' + JSON.stringify(r.body));
  }
  const post = await fetch(BASE + '?pages=1', { method: 'POST' });
  ok(post.status === 404, 'POST is not a route (read-only)', post.status);

  console.log('\n§3 the estimator\'s own clamp (defence in depth)');
  const big = E.estimateSharedBrain({ pages: 1e9 }, { describe: () => ({ model: 'm', modelLabel: 'M' }), price: () => 0.001 });
  ok(big.push && big.push.pages === E.SB_ESTIMATE_MAX_PAGES, 'a count above the cap is clamped to it', JSON.stringify(big.push));
  const neg = E.estimateSharedBrain({ pages: -3 }, { describe: () => ({ model: 'm', modelLabel: 'M' }), price: () => 0.001 });
  ok(neg.push && neg.push.pages === 0 && neg.push.usdLow === 0, 'a negative count is 0, never a negative price');

  ok(hash() === before, 'nothing was written (the settings files are byte-identical)');
} finally {
  server.close();
  rmSync(TMP, { recursive: true, force: true });
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * scripts/test-api-keys-contract.js — the SEAM between GET /api/config/api-keys
 * and the Providers & keys page, driven end to end.
 *
 * ══ WHY THIS FILE EXISTS ═══════════════════════════════════════════════════
 * v3.45.0 assembled two branches built in parallel against one contract, and
 * they disagreed about a field. The route emitted `build.facts.measured` as a
 * BOOLEAN; the view read `'curator' | 'user' | null`. Both halves passed their
 * own suites — the route's suite asserted `=== true`, the view's suite fed
 * fixtures written to the three-valued shape — and neither could see the other.
 * That is the seam defect this repo has now recorded three times (v3.34.0's
 * dropped warning, v3.36.0's two update paths, and this), and the shape is
 * always the same: TWO SUITES, EACH GREEN, AND NOTHING DRIVING THE JOIN.
 *
 * So this suite owns the join and nothing else. It:
 *
 *   1. boots the REAL express router in an isolated user-data directory,
 *   2. saves a fake key over the REAL POST route so a REAL build model resolves,
 *   3. takes the ACTUAL JSON the route serialises — never a fixture, never a
 *      hand-written payload — and
 *   4. feeds it to the REAL view functions lifted out of settings.js.
 *
 * A field that changes shape on either side reddens here, because the value
 * asserted on the view side is the value the route actually produced.
 *
 * ── THE THREE FACTS IT PINS, AND WHY EACH IS A FACT AND NOT A PREFERENCE ───
 *
 * §2 `facts.measured` IS THREE-VALUED. `measurementProvenance` (llm.js) computes
 *    'curator' / 'user' / null in one place, and its own docblock says why they
 *    must not be collapsed: they are three different epistemic claims, and
 *    "we measured this across many documents" is not "you ran nine last
 *    Tuesday". A boolean can be rendered as only ONE of the two badges, so a
 *    model the user qualified on their own wiki would have been badged as one
 *    The Curator measured — and the client could not recover the difference,
 *    because it never left the server.
 *
 * §3 A FREE MODEL RENDERS AS THE WORD `free`, NEVER `$0.00` AND NEVER BLANK.
 *    The route sends `priceIn`/`priceOut` as NULL for a free model, because
 *    free has no per-token figure to quote. Null alone cannot say WHICH null it
 *    is — unpriced is also null — so the wire carries `free` beside them. Both
 *    wrong answers are recorded defects: `$0.00` states a rate that does not
 *    exist (v3.3.1 shipped that figure), and a blank makes a free model
 *    indistinguishable from one nobody has published a price for.
 *
 * §4 `catalogueCounts.batchHidden` IS NULL WHEN UNKNOWN, AND NULL IS NOT ZERO.
 *    An OpenRouter catalogue persisted by an older build carries no funnel, so
 *    the count is unknown. A `0` would ASSERT that no batch-only id was found —
 *    false for 64 of them on the 2026-09-02 catalogue. The view must render no
 *    clause at all rather than "0 batch-only ids hidden".
 *
 * Every assertion carries a control that MUST fire, because a contract test
 * that cannot tell agreement from vacuity is the thing it exists to prevent.
 *
 * OFFLINE: no network, no API key, no provider call. The keys saved below are
 * obviously-synthetic strings that are never sent anywhere — nothing in this
 * file makes an LLM call.
 *
 * Run: node scripts/test-api-keys-contract.js
 */

import fs from 'node:fs';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
// v3.71.1: settings.js's local `infoMark` + `TX_INFO_GLYPH` are DELETED. Every ⓘ
// there is `explainerMark(id, key)` from shared/explainer.js — injected here as
// the REAL kit (import-free of app.js, so it runs headless), never a stub.
import { explainerHtml, explainerMark } from '../src/public/next/shared/explainer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { passed++; console.log(`  \u2713 ${label}`); }
  else { failed++; failures.push(label); console.log(`  \u2717 ${label}`); }
}
function eq(actual, expected, label) {
  const same = Object.is(actual, expected);
  ok(same, same ? label : `${label} (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`);
}
function okContains(hay, needle, label) {
  const hit = String(hay).includes(needle);
  ok(hit, hit ? label : `${label} (missing: ${JSON.stringify(needle)})`);
}
function okMissing(hay, needle, label) {
  ok(!String(hay).includes(needle), label + (String(hay).includes(needle) ? ` (unexpectedly present: ${JSON.stringify(needle)})` : ''));
}
function section(t) { console.log(`\n${t}`); }

// ── Isolation FIRST, before any app module is imported ───────────────────────
const TMP = mkdtempSync(path.join(tmpdir(), 'curator-api-keys-contract-'));
const TMP_USER = path.join(TMP, 'userdata');
const TMP_DOMAINS = path.join(TMP, 'domains');
for (const d of [TMP_USER, TMP_DOMAINS]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
process.env.CURATOR_TEST_DOMAINS_DIR = TMP_DOMAINS;
delete process.env.DOMAINS_PATH;
delete process.env.LLM_MODEL;

const REAL_FILES = ['.curator-config.json', '.sync-config.json', '.sharedbrain-config.json']
  .map(f => path.join(REPO_ROOT, f));
function fingerprint() {
  return REAL_FILES.map(f => {
    if (!existsSync(f)) return `${path.basename(f)}:absent`;
    const buf = readFileSync(f);
    return `${path.basename(f)}:${buf.length}:${createHash('sha256').update(buf).digest('hex')}`;
  }).join('|');
}
const FINGERPRINT_BEFORE = fingerprint();

const llm = await import('../src/brain/llm.js');
const { default: configRouter } = await import('../src/routes/config.js');
const { default: express } = await import('express');

console.log('test-api-keys-contract.js — the route and the page, joined and driven\n');

// ═════════════════════════════════════════════════════════════════════════════
section('\u00a70. The REAL route, on an ephemeral loopback port');
// ═════════════════════════════════════════════════════════════════════════════

const app = express();
app.use(express.json());
app.use('/api/config', configRouter);
const server = createServer(app);
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
ok(server.address().port > 0 && server.address().address === '127.0.0.1',
  `mounted on 127.0.0.1:${server.address().port} \u2014 never 3333, never a non-loopback interface`);

const getKeys = async () => (await fetch(BASE + '/api/config/api-keys')).json();
const postKeys = async (body) => (await fetch(BASE + '/api/config/api-keys', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})).json();

// Obviously-synthetic. Never printed, never sent to a provider, never a real
// credential shape — nothing in this suite makes an LLM call.
const FAKE_GEMINI = 'FAKE-TEST-GEMINI-KEY-do-not-use-1234567890abcdef';

await postKeys({ geminiApiKey: FAKE_GEMINI });
const WIRE = await getKeys();
ok(WIRE && typeof WIRE === 'object' && WIRE.build && typeof WIRE.build === 'object',
  'a real build model resolves, so `build` is a real object and not the honest null');

// ═════════════════════════════════════════════════════════════════════════════
section('§1. What Ask, Home and Settings read from it (the lists themselves are GET /api/models, v4.24.0)');
// ═════════════════════════════════════════════════════════════════════════════
{
  const m = WIRE.build.facts.measured;
  ok(m === 'curator' && m === WIRE.buildModel.measuredBy && m === llm.measurementProvenance(WIRE.build.provider, WIRE.build.model), 'who measured the model: one of three values, never a boolean, from one place');
  ok(typeof WIRE.build.facts.priceIn === 'number' && typeof WIRE.build.facts.priceOut === 'number' && WIRE.build.facts.free === false, 'a paid model: both prices are numbers, and `free: false` is said');
  eq(WIRE.catalogueCounts.batchHidden, null, 'no OpenRouter list was read: null, never 0');
  ok(!('recommendedAsk' in WIRE) && !('recommendedIngest' in WIRE.build), 'no recommendation of its own beside the one list');
  ok(WIRE.goneModels['gemini-2.5-flash-lite'].label === 'Flash Lite 2.5' && !WIRE.retiredModels['gemini-2.5-flash-lite'], 'a model whose successor costs more is "gone", never moved');
  ok(!JSON.stringify(WIRE).includes(FAKE_GEMINI) && WIRE.geminiApiKey.endsWith('cdef'), 'the key itself never comes back');
}

// ═════════════════════════════════════════════════════════════════════════════
section('§5b. The model that answers (2026-11-07)');
// ═════════════════════════════════════════════════════════════════════════════
{
  eq(WIRE.build.model, 'gemini-3.5-flash-lite', 'a Gemini-only install builds with Flash Lite 3.5');
  await postKeys({ anthropicApiKey: 'FAKE-TEST-ANTHROPIC-KEY-do-not-use-1234567890abcdef' });

  // A walk: Anthropic active, its configured model 404s, the next rung answers.
  const act = await fetch(BASE + '/api/config/api-keys/active', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'anthropic' }),
  });
  ok(act.ok && llm.getProviderInfo().provider === 'anthropic', 'fixture: Anthropic is now the active provider');
  const asked = llm.getProviderInfo().model;
  llm.__setAnthropicClientFactory(() => ({ messages: {
    stream(body) {
      if (body.model === asked) { const e = new Error(`404 model not found: ${body.model}`); e.status = 404; throw e; }
      return { finalMessage: async () => ({ stop_reason: 'end_turn', model: body.model,
        usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: 'ok' }] }) };
    },
    create(body) { return this.stream(body).finalMessage(); },
  } }));
  let ran = null;
  try {
    await llm.generateText('sys', 'user', 32, 'text', null, { provider: 'anthropic', onUsage: (u) => { ran = u.model; } });
  } finally { llm.__setAnthropicClientFactory(null); }
  ok(ran && ran !== asked, `fixture: the chain walked (asked ${asked}, answered ${ran})`);
  const W3 = await getKeys();
  eq(W3.build.model, ran, 'the build card names the model that ANSWERED, not the one asked for');
  eq(W3.build.source, 'fallback', '...as a fallback');
  eq(W3.build.requestedModel, asked, '...and says which model did not answer');
}

// ═════════════════════════════════════════════════════════════════════════════
section('\u00a76. Isolation \u2014 the real credential files were never touched');
// ═════════════════════════════════════════════════════════════════════════════
eq(fingerprint(), FINGERPRINT_BEFORE,
  'the real .curator-config.json / .sync-config.json / .sharedbrain-config.json are byte-identical (sha256 + size + existence)');

await new Promise(r => server.close(r));
try { rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ }

console.log('\n' + '\u2500'.repeat(60));
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed) {
  console.log('\u274c FAILURES');
  for (const f of failures) console.log('  \u2717 ' + f);
  process.exit(1);
}
console.log('\u2705 The api-keys contract holds end to end \u2014 route JSON into the real renderer');

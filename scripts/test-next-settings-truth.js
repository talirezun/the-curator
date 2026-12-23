#!/usr/bin/env node
/**
 * test-next-settings-truth.js — OFFLINE suite for v3.72.1's Settings "true
 * numbers" fixes (truth audit part-settings F3, F4, F6–F14 and part-tray-copy
 * F3, F4, F6), driven through the REAL functions lifted out of
 * src/public/next/views/settings.js and views/mcp-wizard.js.
 *
 *   §1  F6 / tray F3 — the input-price bands are CONTIGUOUS: a grid of prices
 *       across every edge lands in exactly one priced band, $1–$3 included,
 *       and the group says what it measures.
 *   §2  F3 / F4 — a hand-priced row says when its price was checked and when it
 *       was measured, and says so on the row when OpenRouter's live list
 *       disagrees (worded by direction; silent when not compared).
 *   §3  F7 / tray F4 — the scan-limits block carries no second copy of the
 *       default and no one-model dollar figure, and its lede names the one scan
 *       the ceiling governs.
 *   §4  F8 — the Verify confirm re-reads which model it runs on every time, and
 *       System check results say when they were taken and that a provider /
 *       key / model change has made them stale.
 *   §5  v3.90.0 — the per-project handoff reading (v3.66.0–v3.89.0's
 *       Across projects) left the MCP page: no tick or load fetches it.
 *   §6  F11 — a refused default-domain save keeps the old value and says why.
 *   §7  F12 / F13 / F14 — the wizard counts working-state writers as writers,
 *       the MCP pill says "Configured", and no "local" provider is advertised.
 */
import { readFileSync } from 'node:fs';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const settings = readFileSync(path.join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
const { formatPricePerM } = await import('../src/public/next/shared/model-row.js');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(a, b, label) {
  const same = Object.is(a, b);
  ok(same, same ? label : `${label} (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`);
}
function section(t) { console.log(`\n${t}`); }

// ── Brace-matched extraction (the house extractor, copied: no cross-imports
// between test scripts in this project). ──────────────────────────────────
function extractFunction(src, name) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start);
  let parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const out = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(out)) throw new Error(`extractFunction: "${name}" did not end at a top-level brace`);
  return out;
}
function extractConst(src, name) {
  const re = new RegExp(`(?:^|\\n)(?:export\\s+)?const ${name} =[\\s\\S]*?;[ \\t]*(?://[^\\n]*)?\\n`, 'm');
  const m = re.exec(src);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  const out = m[0].trim().replace(/^export\s+/, '');
  if (/\bfunction\s/.test(out)) throw new Error(`extractConst: "${name}" swallowed a function`);
  return out;
}
const escapeHtml = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// One sandbox over the real settings.js functions this suite drives.
const FNS = ['renderQuickSummary', 'markSystemCheckStale', 'setLiveRunsOn',
  'openLiveConfirm',
  'onSaveDefaultDomain'];
const CONSTS = ['SETTINGS_SECTIONS'];
const state = {};
const H = { fetches: [], renders: 0, acrossLoads: [], fetchImpl: null };
const INJECT = {
  escapeHtml, state,
  formatAge: (await import('../src/public/next/shared/age.js')).formatAge,
  formatUsdHonest: (await import('../src/public/next/shared/format-usd.js')).formatUsdHonest,
  icon: (n) => `<i data-icon="${n}"></i>`,
  render: () => { H.renders++; },
  isCurrentMount: () => true,
  fetch: (url, init) => { H.fetches.push(url); return H.fetchImpl(url, init); },
  renderRunsOn: (ro) => `<runs model="${ro.model}"></runs>`,
  aiActionDisabledAttrs: () => '',
  identitySlotClass: (i) => 'id-' + i,
  domainIdentityClass: (m, slug) => (m && m[slug] ? 'id-' + m[slug] : ''),
  renderMonitor: (o) => `<monitor label="${escapeHtml(o.label)}">` +
    o.lines.map((l) => `<line key="${escapeHtml(l.key)}" value="${escapeHtml(String(l.value))}" sub="${escapeHtml(l.sub || '')}"></line>`).join('') +
    `<note>${escapeHtml(o.note || '')}</note></monitor>`,
  gatedLoader: () => '<LOADER/>', loadGate: null,
  settingsBlock: (num, id, title, lede, body) => `<block id="${id}"><lede>${lede}</lede>${body}</block>`,
  fetchMcpUsage: async () => H.usageVerdict,
  usageSignature: (d) => JSON.stringify(d),
  applyUsageVerdict: (v) => { state.mcpUsage = v.data; state.mcpUsageSig = JSON.stringify(v.data); },
  loadAcrossProjects: async (token, opts) => { H.acrossLoads.push(opts || null); },
  renderToolMapBody: () => '', wireExerciseControl: () => {}, agentUseMetaWords: () => '', mcpOverviewHtml: () => '', wireMcpFolds: () => {}, wireMcpJumps: () => {},
  // v3.89.0: the section kit and text.js, real (DOM-free).
  ...(await import('../src/public/next/shared/section.js')),
  // v4.23.0: the System check's failed rows and its "Every check" fold.
  ...(await import('../src/public/next/views/settings/model.js')),
  ...(await import('../src/public/next/views/settings/page.js')),
  statusChip: (await import('../src/public/next/shared/status.js')).statusChip,
  renderStatus: (await import('../src/public/next/shared/text.js')).renderStatus,
  TOOL_MAP_BODY_SEL: '#none',
  document: undefined,
};
const names = Object.keys(INJECT);
const body = CONSTS.map((c) => extractConst(settings, c)).join('\n') + '\n' +
  FNS.map((f) => extractFunction(settings, f)).join('\n') + '\n' +
  'return {' + FNS.concat(CONSTS).join(', ') + '};';
const S = new Function(...names, body)(...names.map((n) => INJECT[n]));

// ─────────────────────────────────────────────────────────────────────────
section('§4. The Verify confirm re-reads its model; old check results say they are stale [F8]');
{
  H.fetches.length = 0;
  let model = 'gemini-2.5-flash-lite';
  H.fetchImpl = async () => ({ ok: true, json: async () => ({ liveCheck: { runsOn: { model } } }) });
  Object.assign(state, { liveRunsOn: undefined });
  await S.openLiveConfirm(1);
  eq(state.liveRunsOn && state.liveRunsOn.model, 'gemini-2.5-flash-lite', 'fixture: the first open reads the run line');
  model = 'claude-haiku-4-5'; // the user switched build model in Providers
  await S.openLiveConfirm(1);
  eq(H.fetches.filter((u) => u === '/api/diagnostics/quick').length, 2,
    '★ a SECOND open reads again — the line is not cached for the life of the mount [F8: the old early-return reds here]');
  eq(state.liveRunsOn && state.liveRunsOn.model, 'claude-haiku-4-5', '★ …so the confirm names the model in force now');

  state.quick = { checks: [{ status: 'ok', label: 'AI provider key', detail: 'Configured: gemini' }],
    summary: { ok: 1 }, checkedAtMs: new Date(2026, 8, 25, 14, 5).getTime(), stale: false };
  const fresh = S.renderQuickSummary(state.quick);
  ok(/checked 14:05/.test(fresh), 'check results say when they were taken');
  ok(!/Checked before your last/.test(fresh), 'CONTROL: fresh results carry no stale note');
  S.markSystemCheckStale();
  eq(state.liveRunsOn, undefined, 'a provider mutation forgets the run line');
  const stale = S.renderQuickSummary(state.quick);
  ok(/Checked before your last provider, key or model change/.test(stale),
    '★ after a key / provider / model change the old rows SAY they predate it');
  const tab = readFileSync(new URL('../src/public/next/views/settings/ai-tab.js', import.meta.url), 'utf8');
  ok(/keysChanged: markSystemCheckStale/.test(settings) && (tab.match(/h\.keysChanged\(\)/g) || []).length === 4, 'a key action, a picked model, a taken suggestion and a press in a model’s notice each mark the check stale (views/settings/ai-tab.js)');
}

// ─────────────────────────────────────────────────────────────────────────
section('§5. The MCP page and its 30 s tick are gone (v4.17.0, owner A8)');
{
  ok(!/include=projects|loadAcrossProjects|renderAcrossProjectsBody|refreshMcpUsage|scheduleUsagePoll/.test(settings.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')),
    '★ settings.js holds no per-project handoff reading and no usage tick at all (comments aside)');
}

// ─────────────────────────────────────────────────────────────────────────
section('§6. A refused default-domain save keeps the old value and says why [F11]');
{
  H.fetches.length = 0;
  state.defaultDomainInfo = { defaultDomain: 'articles', domains: ['articles', 'gone'] };
  state.defaultDomainError = null;
  H.fetchImpl = async (url, init) => (init && init.method === 'POST')
    ? { ok: false, status: 400, json: async () => ({ error: 'Unknown domain: gone' }) }
    : { ok: true, json: async () => ({ defaultDomain: 'articles', domains: ['articles'] }) };
  await S.onSaveDefaultDomain('gone', 1);
  eq(state.defaultDomainInfo.defaultDomain, 'articles',
    '★ the selector keeps the value the SERVER kept — not undefined, which read as "unset" [F11]');
  eq(state.defaultDomainError, 'Unknown domain: gone', '★ …and the refusal is shown');
  eq(state.defaultDomainInfo.domains.join(','), 'articles', '…and the domain list is re-read (the likely cause is a rename or delete)');
  ok(state.mcpError === undefined, 'the section-wide error is untouched — one refused save does not blank the MCP page');
  H.fetchImpl = async () => ({ ok: true, json: async () => ({ defaultDomain: 'projects', domains: ['projects'] }) });
  await S.onSaveDefaultDomain('projects', 1);
  eq(state.defaultDomainInfo.defaultDomain, 'projects', 'CONTROL: a successful save lands');
  eq(state.defaultDomainError, null, '…and clears the refusal');
}

// ─────────────────────────────────────────────────────────────────────────
section('§7. The MCP pill and the providers subtitle say what is true [F12, F13, F14]');
{
  // F12 (the wizard's "7 writers" sentence) went with the MCP wizard in v3.85.0; nothing in /next states the
  // writer count now, so the thing to guard is that nothing reintroduces a stale one.
  ok(!/\b(22|24) tools\b|\b17 that read\b/.test(settings.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'no stale tool-count sentence in settings.js [F12]');

  // F13's pill ("Configured", never "Connected") is retired with block 1's hard-coded Claude Desktop monitor (v3.88.0):
  // each agent app's row now says its own status, and "Bridge answers" says only what the self-test observed.
  ok(!/function deriveMcpStatus\s*\(/.test(settings) && !/function renderBridgeCard\s*\(/.test(settings),
    '★ no pill claims a client "Connected" (v4.17.0: the bridge card left with the Agents tab) [F13]');

  const prov = S.SETTINGS_SECTIONS.find(([id]) => id === 'providers');
  ok(prov && !/local/i.test(prov[2]), '★ the Providers subtitle advertises no "local" provider — none exists [F14]');
}

console.log('\n' + '─'.repeat(60));
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ settings truth assertions FAILED'); process.exit(1); }
console.log('✅ All settings truth assertions green');

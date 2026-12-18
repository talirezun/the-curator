/**
 * test-github-read-token.js — OFFLINE suite for the GitHub READ-ONLY tokens as
 * src/brain/config.js writes them and github-read-client.js reads them: one per
 * GitHub owner since v4.20.0, and the one token of v4.19.0 and earlier. Also the
 * self-clearing requestSettingsSection/consumeSettingsSection pair in app.js.
 * What GitHub is asked, the rows and the route: scripts/test-github-access.js.
 *
 * ── WHY THIS EXISTS ──────────────────────────────────────────────────────
 * It pins the writer to the reader, byte for byte, and the one property a
 * credential must have above all others: the VALUE never leaves the server.
 *
 * ── ISOLATION ────────────────────────────────────────────────────────────
 * CURATOR_TEST_USER_DATA_DIR is set BEFORE any app module is imported, so
 * every config read and write lands in a tempdir; §1 asserts the resolved
 * path really is inside it. The real .curator-config.json of this checkout
 * (and the packaged app's, if one exists) is fingerprinted by sha256 + size
 * — never mtime — before and after the run.
 *
 * NO NETWORK: nothing here asks GitHub.
 *
 * The synthetic tokens are assembled at runtime from fragments so no literal
 * credential shape sits in this file (the pre-commit secret scan).
 */

import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ── Fingerprint the real credential files BEFORE anything is imported ─────
const REAL_CONFIGS = [
  path.join(ROOT, '.curator-config.json'),
  path.join(homedir(), 'Library', 'Application Support', 'The Curator', '.curator-config.json'),
];
function fingerprint(f) {
  if (!existsSync(f)) return 'absent';
  const b = readFileSync(f);
  return createHash('sha256').update(b).digest('hex') + ':' + b.length;
}
const realBefore = REAL_CONFIGS.map(fingerprint);

const TMP = mkdtempSync(path.join(tmpdir(), 'curator-ghtoken-'));
process.env.CURATOR_TEST_USER_DATA_DIR = TMP;
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label); }
}
function eq(a, b, label) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  ok(same, label + (same ? '' : ` (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`));
}
function section(t) { console.log('\n' + t); }

// Synthetic values, built from fragments (see the header).
const PAT = 'github_' + 'pat_';
const CLASSIC = 'gh' + 'p_';
const FINE = PAT + '11FAKE0000' + 'SYNTHETIC_' + 'x'.repeat(40) + 'ab12';
const FINE2 = PAT + '22FAKE0000' + 'OTHERONE__' + 'y'.repeat(40) + 'cd34';
const CLASSICTOK = CLASSIC + 'FAKE' + 'Z'.repeat(28) + 'ef56';

const { getCuratorConfigFile } = await import('../src/brain/paths.js');
const config = await import('../src/brain/config.js');
const ghc = await import('../src/brain/github-read-client.js');
const CONFIG_FILE = getCuratorConfigFile();

// ═══════════════════════════════════════════════════════════════════════════
section('§1  Isolation — every config read and write lands in the tempdir');
ok(CONFIG_FILE.startsWith(TMP + path.sep), 'the resolved .curator-config.json is inside the tempdir');
ok(!REAL_CONFIGS.includes(CONFIG_FILE), 'and it is not the real one');

// ═══════════════════════════════════════════════════════════════════════════
section('§2  One key name, typed twice, pinned equal');
eq(config.__GITHUB_READ_TOKEN_FIELD, ghc.GITHUB_READ_TOKEN_KEY,
  'config.js writes the key github-read-client.js reads — a drift here would save a GitHub token nothing uses');
eq(config.__GITHUB_READ_TOKENS_FIELD, ghc.GITHUB_READ_TOKENS_KEY, '…and so for the key that holds one token per owner');

// ═══════════════════════════════════════════════════════════════════════════
section('§3  The writers — shape, 0600, a status that carries no part of the value');
{
  rmSync(CONFIG_FILE, { force: true });
  eq(config.getGithubReadTokenStatus(), { present: false, kind: null }, 'no file → not present');
  const st = config.setCodeToken('Acme-Demo', '  ' + FINE + '\n');
  eq(st, { owners: [{ owner: 'acme-demo', kind: 'fine-grained' }], legacy: false }, 'a fine-grained token saves under its owner; the answer is names and kinds');
  ok(!JSON.stringify(st).includes(FINE.slice(0, 20)) && !JSON.stringify(st).includes(FINE.slice(-4)), 'no part of the value is in it, not its last four characters either');
  eq((statSync(CONFIG_FILE).mode & 0o777).toString(8), '600', 'the config file is written 0600');
  eq(JSON.parse(readFileSync(CONFIG_FILE, 'utf8')).githubReadTokens, { 'acme-demo': FINE }, 'stored TRIMMED under githubReadTokens');
  const read = ghc.readGitHubReadToken('config', 'ACME-demo');
  ok(read.ok === true && read.token === FINE && read.source === 'config', 'EXECUTED: the real reader finds exactly the saved GitHub token');
  config.setCodeToken('ana-demo', CLASSICTOK);
  eq(config.getCodeTokenOwners().map((o) => o.kind), ['fine-grained', 'classic'], 'a classic token saves too, as kind "classic"');
  eq(config.githubTokenKind(FINE), 'fine-grained', 'githubTokenKind: fine-grained by prefix');

  const BAD = [
    ['', 'empty'],
    [PAT + 'short', 'too short'],
    ['gh' + 'o_' + 'A'.repeat(36), 'an OAuth GitHub token (gho_)'],
    [PAT + 'abc def' + 'x'.repeat(30), 'a space inside'],
    ['••••••••ab12', 'the masked display value'],
    [PAT + 'x'.repeat(30) + '…', 'an ellipsis'],
    [PAT + 'x'.repeat(260), 'absurdly long'],
    [123, 'a number'],
    [null, 'null'],
  ];
  const before = readFileSync(CONFIG_FILE);
  for (const [v, label] of BAD) {
    let err = null;
    try { config.setCodeToken('acme-demo', v); } catch (e) { err = e; }
    ok(err && err.code === 'invalid_token', `refused: ${label} → code invalid_token`);
    if (err && typeof v === 'string' && v.length >= 6) {
      ok(!err.message.includes(v.trim().slice(0, 12)), `…and the thrown message carries no part of it (${label})`);
    }
  }
  for (const o of ['', null, '../x', 'a b', '-x', 'x'.repeat(40)]) { let err = null; try { config.setCodeToken(o, FINE2); } catch (e) { err = e; } ok(err && err.code === 'invalid_owner', `refused owner: ${JSON.stringify(o)}`); }
  ok(Buffer.compare(before, readFileSync(CONFIG_FILE)) === 0, 'no refused save touched the file');

  // An unparseable config must not be REPLACED by a token write — it holds
  // the API keys.
  writeFileSync(CONFIG_FILE, '{ "geminiApiKey": "k", BROKEN');
  const broken = readFileSync(CONFIG_FILE);
  for (const [what, f] of [['a save', () => config.setCodeToken('acme-demo', FINE)], ['a removal', () => config.clearCodeToken('acme-demo')], ['removing the old token', () => config.clearGithubReadToken()]]) {
    let e2 = null;
    try { f(); } catch (e) { e2 = e; }
    ok(e2 && e2.code === 'config_unreadable' && Buffer.compare(broken, readFileSync(CONFIG_FILE)) === 0, `${what}: an unparseable config is refused, and its bytes are exactly as they were`);
  }

  // clear: removes ONE key, every other value identical.
  const others = { geminiApiKey: 'AI-not-real', anthropicApiKey: '', activeProvider: 'gemini', domainsPath: '/x/y', ui: { a: 1 } };
  writeFileSync(CONFIG_FILE, JSON.stringify({ ...others, githubReadToken: FINE }, null, 2) + '\n');
  eq(config.clearGithubReadToken(), { present: false, kind: null }, 'clear → not present');
  const after = readFileSync(CONFIG_FILE, 'utf8');
  eq(JSON.parse(after), others, 'every other key survives with the same value');
  eq(after, JSON.stringify(others, null, 2) + '\n', '…byte-identical to the file with that one key removed');
  ok(!('githubReadToken' in JSON.parse(after)), 'the key is REMOVED, not blanked');

  const settled = readFileSync(CONFIG_FILE);
  const m0 = statSync(CONFIG_FILE).mtimeMs;
  config.clearGithubReadToken();
  ok(Buffer.compare(settled, readFileSync(CONFIG_FILE)) === 0 && statSync(CONFIG_FILE).mtimeMs === m0,
    'clearing when no GitHub token is saved does not rewrite the file');
  rmSync(CONFIG_FILE, { force: true });
  config.clearGithubReadToken();
  ok(!existsSync(CONFIG_FILE), 'clearing on a fresh install creates no config file');
}

// ═══════════════════════════════════════════════════════════════════════════
// Frontend — lifted and EXECUTED, never grepped for presence.
function extractFrom(source, re, name) {
  const m = re.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let i = source.indexOf('{', source.indexOf(')', start));
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return source.slice(start, i).replace(/^export\s+/, '');
}
const fnRe = (n) => new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${n}\\s*\\(`);

section('§6  app.js — requestSettingsSection / consumeSettingsSection self-clear');
{
  const appSrc = readFileSync(path.join(ROOT, 'src/public/next/app.js'), 'utf8');
  const decl = /let _pendingSettingsSectionRequest = null;/.exec(appSrc);
  ok(!!decl, 'the pending slot is declared once, null');
  const body = [
    'let _pendingSettingsSectionRequest = null;',
    extractFrom(appSrc, fnRe('requestSettingsSection'), 'requestSettingsSection'),
    extractFrom(appSrc, fnRe('consumeSettingsSection'), 'consumeSettingsSection'),
    'return { requestSettingsSection, consumeSettingsSection };',
  ].join('\n');
  const P = new Function(body)();
  eq(P.consumeSettingsSection(), null, 'nothing requested → null');
  P.requestSettingsSection('  storage ');
  eq(P.consumeSettingsSection(), 'storage', 'a request is consumed, trimmed');
  eq(P.consumeSettingsSection(), null, '…ONCE — the second consume is null (self-clearing)');
  P.requestSettingsSection('storage');
  P.requestSettingsSection('');
  eq(P.consumeSettingsSection(), null, 'a falsy request clears a pending one');
  P.requestSettingsSection(42);
  eq(P.consumeSettingsSection(), null, 'a non-string is not a request');
}

const setSrc = readFileSync(path.join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
const SETTINGS_MODEL = await import('../src/public/next/views/settings/model.js');

section('§7  settings.js onEnter — lands on the requested section, once');
{
  const m = /\n {2}onEnter\(mountToken\) \{/.exec(setSrc);
  ok(!!m, 'onEnter is found');
  let i = setSrc.indexOf('{', m.index), depth = 0;
  const from = i;
  for (; i < setSrc.length; i++) {
    if (setSrc[i] === '{') depth++;
    else if (setSrc[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const onEnterBody = setSrc.slice(from, i);
  const SECTIONS = [['general', 'General'], ['providers', 'Providers'], ['storage', 'Knowledge folder'], ['mcp', 'MCP'], ['health', 'Health']];
  function drive(pending) {
    const rec = { renders: [], loads: [] };
    let slot = pending;
    const deps = {
      freshState: () => ({ section: SECTIONS[0][0] }),
      consumeSettingsSection: () => { const v = slot; slot = null; return v; },
      SECTION_TITLES: Object.fromEntries(SECTIONS),
      SETTINGS_SECTIONS: SECTIONS,
      createLoadingGate: () => ({ cancel() {} }),
      setInterval: undefined, clearInterval: undefined,
      tickMcpAges: () => {}, MCP_AGE_TICK_MS: 1000,
      scheduleUsagePoll: () => {}, stopUsagePoll: () => {},
      loadVersion: () => Promise.resolve(),
      renderIdle: () => {},
      prefetchOtherSections: () => {},
      reportAsyncMountFailure: () => {},
      isCurrentMount: () => true,
      onWriteGateChange: () => () => {},
      closeAllListboxes: () => {}, closeConfirmIfOpen: () => {}, closeMcpWizardIfOpen: () => {},
      // v4.6.0: the door resolves through views/settings/model.js (the REAL
      // landingTab), no tab is remembered here, and the Pro switch is stood in for.
      landingTab: SETTINGS_MODEL.landingTab,
      rememberedSettingsTab: () => null,
      onProChange: () => () => {}, onSettingsProChange: () => {},
    };
    const names = Object.keys(deps);
    const f = new Function(...names, 'rec', `
      let state, myMountToken, sectionLoads, lastSidebarHtml, lastMainHtml, loadGate, ageTimer = null, unsubscribeWriteGate = null, unsubscribePro = null;
      function render() { rec.renders.push(state.section); }
      function ensureSectionData(s) { rec.loads.push(s); return Promise.resolve(); }
      const o = { onEnter(mountToken) ${onEnterBody} };
      return { onEnter: o.onEnter, get state() { return state; } };`);
    const v = f(...names.map((n) => deps[n]), rec);
    v.onEnter(7);
    return { rec, state: v.state, left: slot };
  }
  let d = drive('storage');
  eq(d.rec.renders[0], 'storage', 'EXECUTED: a pending "storage" request → the FIRST paint is Knowledge folder');
  ok(d.rec.loads.includes('storage'), '…and its data is loaded directly, not left to the idle prefetch');
  eq(d.left, null, '…and the request was consumed');
  d = drive(null);
  eq(d.rec.renders[0], 'general', 'no request → the default section, as always');
  d = drive('__proto__');
  eq(d.rec.renders[0], 'general', 'an id Settings does not know → the default section (fails safe)');
}

section('§8  Settings holds no GitHub token any more (v4.20.0, F66)');
{
  const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
  const left = ['src/public/next/views/settings.js', 'src/public/next/views/settings/page.js', 'src/public/next/views/settings/model.js', 'src/public/next/views/settings.css', 'src/routes/config.js']
    .filter((f) => /gh-token|ghToken|(?<!test-)github-read-token|stg-gh/i.test(read(f)));
  eq(left, [], 'no block, no field, no route: the token is entered in Setup › GitHub access');
  const l = SETTINGS_MODEL.landingTab('github-token', null);
  eq([l.tab, l.setup], ['storage', 'github'], 'the old door opens Setup › GitHub access');
  const express = (await import('express')).default;
  const app = express(); app.use('/api/config', (await import('../src/routes/config.js')).default);
  const server = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
  for (const m of ['GET', 'PUT', 'DELETE']) eq((await fetch(`http://127.0.0.1:${server.address().port}/api/config/github-read-token`, { method: m })).status, 404, `${m} /api/config/github-read-token is gone`);
  await new Promise((res) => server.close(res));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  The real credential files were not touched');
eq(REAL_CONFIGS.map(fingerprint), realBefore, 'sha256 + size of every real .curator-config.json unchanged');
rmSync(TMP, { recursive: true, force: true });

console.log(`\n${'='.repeat(60)}\nPassed: ${passed}   Failed: ${failed}\n${'='.repeat(60)}`);
process.exit(failed ? 1 : 0);

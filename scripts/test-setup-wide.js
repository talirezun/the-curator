#!/usr/bin/env node
/**
 * test-setup-wide.js — OFFLINE. A33 (v4.17.1, owner decision 2026-12-14, the
 * PUSH-ASIDE rule): ONE "Wide panel" toggle in the Setup head.
 *
 *   §1 the width arithmetic — the shipped `--setup-dock-w-wide` value is
 *      EVALUATED (not pattern-matched) against the shipped tokens at real window
 *      widths: about half the window, the page keeps >= 640, never under 420
 *      while docked; a dumb cross-check by hand for 1440 and 1920.
 *   §2 the 1132 gate — every rule that makes the panel wide lives inside
 *      `@media (min-width: 1132px)`, the toggle is not drawn under it, and
 *      1132 = rail + dock + page minimum from the same tokens; the move is ONE
 *      timing (200 ms) zeroed under reduced motion.
 *   §3 the head — the kit iconButton beside the ×, a fixed name with
 *      aria-pressed, the same element in Simple and Pro, at both levels.
 *   §4 the persistence route on the REAL server (isolated, CURATOR_NO_OPEN):
 *      GET never fails, POST takes exactly one body shape, the value lands in
 *      THIS server's .curator-config.json, a damaged file is 409 and
 *      byte-identical, a foreign Origin / Host is 403.
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REAL_FILES = [
  path.join(ROOT, '.curator-config.json'),
  path.join(homedir(), 'Library', 'Application Support', 'The Curator', '.curator-config.json'),
];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = (f) => (existsSync(f) ? sha(readFileSync(f)) + ':' + statSync(f).size : 'absent');
const realBefore = REAL_FILES.map(fingerprint);

const TMP = mkdtempSync(path.join(tmpdir(), 'curator-setup-wide-'));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
for (const d of [USER_DATA, DOMAINS, HOME]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.HOME = HOME;
process.env.CURATOR_NO_OPEN = '1';
delete process.env.DOMAINS_PATH;

let passed = 0, failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? `\n      ${String(detail).slice(0, 600)}` : '')); }
}
const section = (t) => console.log('\n' + t);

const NEXT = path.join(ROOT, 'src/public/next');
const shell = readFileSync(path.join(NEXT, 'shell.css'), 'utf8');
const motion = readFileSync(path.join(NEXT, 'tokens/motion.css'), 'utf8');
const space = readFileSync(path.join(NEXT, 'tokens/space.css'), 'utf8');
const setupCss = readFileSync(path.join(NEXT, 'views/setup/setup.css'), 'utf8');

/** A token's px value from the first `--name: Npx;` declaration in a sheet. */
function tokenPx(css, name) {
  const m = new RegExp('--' + name + ':\\s*([0-9.]+)px\\s*;').exec(css);
  return m ? Number(m[1]) : NaN;
}
/** The body of the FIRST @media block whose prelude is exactly `q` (brace-matched). */
function mediaBlocks(css, q) {
  const out = [];
  let i = 0;
  for (;;) {
    const at = css.indexOf('@media ' + q, i);
    if (at < 0) return out;
    const open = css.indexOf('{', at);
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    out.push(css.slice(open + 1, j - 1));
    i = j;
  }
}
/** Strip comments, so a commented example never counts as a rule. */
const noComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const RAIL = tokenPx(shell, 'app-rail-w');
const DOCK = tokenPx(shell, 'setup-dock-w');
const MIN = tokenPx(shell, 'setup-main-min');

// ════════════════════════════════════════════════════════════════════════
section('§1 the width arithmetic (the shipped value, evaluated)');
const wideDecl = /--setup-dock-w-wide:\s*([^;]+);/.exec(noComments(shell));
ok(!!wideDecl, 'shell.css declares --setup-dock-w-wide once', wideDecl && wideDecl[1]);
/** Evaluate a CSS length expression (min/calc/vw/px/var) at window width `vw` — a tiny, closed evaluator. */
function evalCss(expr, vw) {
  let e = expr.replace(/var\(--([a-z0-9-]+)\)/g, (_, n) => {
    const v = tokenPx(shell, n);
    if (!Number.isFinite(v)) throw new Error('unknown token ' + n);
    return String(v);
  });
  e = e.replace(/([0-9.]+)vw/g, (_, n) => String(Number(n) * vw / 100)).replace(/([0-9.]+)px/g, '$1')
    .replace(/calc\(/g, '(').replace(/min\(/g, 'Math.min(').replace(/max\(/g, 'Math.max(');
  if (!/^[0-9.+\-*/(), ]*$/.test(e.replace(/Math\.(min|max)/g, ''))) throw new Error('not a closed length: ' + e);
  return Function('"use strict"; return (' + e + ');')();
}
ok(RAIL === 72 && DOCK === 420 && MIN === 640, 'the tokens it reads: rail 72, dock 420, page minimum 640', JSON.stringify([RAIL, DOCK, MIN]));
const expectWide = { 1132: 420, 1280: 568, 1440: 720, 1680: 840, 1920: 960, 2560: 1280 };
for (const [w, want] of Object.entries(expectWide)) {
  const got = wideDecl ? evalCss(wideDecl[1], Number(w)) : NaN;
  const page = Number(w) - RAIL - got;
  ok(Math.abs(got - want) < 0.01, `${w} px window → wide dock ${want} (evaluated ${got})`);
  ok(page >= MIN - 0.01, `${w}: the page keeps ${page} ≥ ${MIN} beside it (the sidebar stepped aside)`);
  ok(got >= DOCK - 0.01, `${w}: wide is never narrower than the normal ${DOCK}`);
}
// The dumb cross-check, by hand: half of 1440 is 720 and 1440 − 72 − 720 = 648; half of 1920 is 960, page 888.
ok(1440 / 2 === 720 && 1440 - 72 - 720 === 648 && 1920 / 2 === 960 && 1920 - 72 - 960 === 888, 'cross-check by hand: 1440 → 720 / 648, 1920 → 960 / 888');
ok(wideDecl && evalCss(wideDecl[1], 1440) !== evalCss(wideDecl[1], 1920), 'CONTROL: the value depends on the window (not a constant)');

// ════════════════════════════════════════════════════════════════════════
section('§2 the 1132 gate and the one timing');
const css = noComments(shell);
const gateBlocks = mediaBlocks(css, '(min-width: 1132px) {');
const gate = gateBlocks.join('\n');
ok(1132 === RAIL + DOCK + MIN, '1132 = rail 72 + dock 420 + page 640 (the tokens, not a literal)');
ok(gateBlocks.length >= 1 && /body\.setup-docked\.setup-wide\s*\{\s*--setup-dock-w:\s*var\(--setup-dock-w-wide\)/.test(gate),
  'the wide width is applied only inside @media (min-width: 1132px)');
// Every rule that mentions setup-wide must be inside that block (outside it: none).
const outside = css.split('@media (min-width: 1132px) {').map((chunk, i) => (i === 0 ? chunk : chunk.slice(chunk.indexOf('}\n}') + 3))).join('');
ok(!/\.setup-wide/.test(outside), 'no .setup-wide rule outside the ≥ 1132 block', (outside.match(/[^\n]*\.setup-wide[^\n]*/g) || []).join(' | '));
ok(/:root:not\(\[data-no-sidebar\]\)\s*body\.setup-docked\.setup-wide\s*#app-shell\s*\{\s*grid-template-columns:\s*var\(--app-rail-w\)\s+0px\s+minmax\(0,\s*1fr\)/.test(gate),
  'the sidebar track goes to 0 (THREE tracks kept, so the grid interpolates); a no-sidebar view keeps its own two');
ok(/body\.setup-docked\.setup-wide \.sidebar \{[^}]*opacity:\s*0;[^}]*visibility:\s*hidden;/.test(gate) && /body\.setup-moving\.setup-docked\.setup-wide \.sidebar \{ transition: opacity var\(--t-dock\), visibility 0s linear var\(--dur-dock\); \}/.test(gate),
  'the sidebar fades, and leaves the focus order only AFTER the fade');
ok(/body\.setup-docked\.setup-wide \.main \{ padding-right: var\(--setup-dock-w\); \}/.test(gate), 'the page edge follows the wide width (docked, never covered)');
const under = mediaBlocks(css, '(max-width: 1131px) {').join('\n');
ok(/#setup-dock \[data-su-wide-toggle\]\s*\{\s*display:\s*none;\s*\}/.test(under), 'under 1132 px the toggle is not drawn');
ok(/--dur-dock:\s*200ms;/.test(motion) && /--t-dock:\s*var\(--dur-dock\) var\(--ease-out\)/.test(motion), 'ONE timing: --t-dock = 200 ms ease-out');
const reduce = mediaBlocks(noComments(motion), '(prefers-reduced-motion: reduce) {').join('\n');
ok(/--dur-dock:\s*0ms/.test(reduce), 'and reduced motion zeroes it (instant)');
ok(/body\.setup-moving \.su-dock \{ transition: width var\(--t-dock\); \}/.test(noComments(setupCss)) && /body\.setup-moving\.setup-docked \.main \{ transition: padding-right var\(--t-dock\); \}/.test(css) &&
  /body\.setup-moving #app-shell \{ transition: grid-template-columns var\(--t-dock\); \}/.test(gate),
  'panel width, page edge and sidebar track move on that one timing — only while the press moves them (body.setup-moving)');
ok(!/(^|\n)\s*(#app-shell|\.sidebar|body\.setup-docked \.main|\.su-dock)\s*\{[^}]*transition:[^}]*--t-dock/.test(css + noComments(setupCss)), 'CONTROL: no dock transition outside the move (opening Setup or resizing stays instant)');
ok(/--control-md:\s*32px/.test(space), 'the head\'s room is measured in the kit control size (32 px)');

// ════════════════════════════════════════════════════════════════════════
section('§3 the head: one kit toggle beside the ×');
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const P = await import('../src/public/next/views/setup/page.js');
const V = await import('../src/public/next/views/setup/level.js');
const L = await import('../src/public/next/views/setup/left.js');
const { macOverview, macPlan } = await import('./fixtures/setup-left/macbook.mjs');
const m = L.leftModel(macOverview(), { plan: macPlan(), settled: new Set(), commit: null });
const toggles = (h) => h.match(/<button[^>]*data-su-wide-toggle[^>]*>[\s\S]*?<\/button>/g) || [];
const closes = (h) => h.match(/<button[^>]*data-su-close[^>]*>[\s\S]*?<\/button>/g) || [];
for (const wide of [false, true]) {
  const h = V.levelHead(m, { wide });
  const t = toggles(h), x = closes(h);
  ok(t.length === 1 && x.length === 1, `level head (${wide ? 'wide' : 'normal'}): exactly ONE toggle and ONE ×`);
  ok(/<div class="su-head-tools">\s*<button[^>]*data-su-wide-toggle[\s\S]*?<\/button><button[^>]*data-su-close/.test(h), 'the toggle sits immediately LEFT of the ×, in one group');
  ok(t[0] && /aria-label="Wide panel"/.test(t[0]) && /title="Wide panel"/.test(t[0]), 'its name and tooltip are the fixed "Wide panel"');
  ok(t[0] && t[0].includes('aria-pressed="' + wide + '"'), `aria-pressed="${wide}"`);
  ok(t[0] && t[0].includes('data-icon="' + (wide ? 'narrow' : 'widen') + '"'), 'the icon shows the state: ' + (wide ? 'narrow' : 'widen'));
  const cls = (b) => (/class="([^"]+)"/.exec(b) || [])[1];
  ok(t[0] && x[0] && cls(t[0]) === cls(x[0]) && /data-kit-btn="icon"/.test(t[0]) && /data-kit-size="md"/.test(t[0]), 'the SAME kit element as the × (iconButton, ghost, md): not a new shape', cls(t[0]) + ' vs ' + cls(x[0]));
}
ok(V.levelHead(m, {}).includes('aria-pressed="false"'), 'no state given → normal (the fail-safe)');
// Simple and Pro: the unread-overview head (page.js) draws the same group in both layouts.
const simple = P.panelHtml(null, { pro: false, wide: true });
const pro = P.panelHtml(null, { pro: true, wide: true });
ok(toggles(simple).length === 1 && JSON.stringify(toggles(simple)) === JSON.stringify(toggles(pro)), 'the first-read head: the same ONE toggle in Simple and Pro');
ok(toggles(simple)[0] && toggles(simple)[0].includes('aria-pressed="true"'), 'and it carries the wide state there too');

// ════════════════════════════════════════════════════════════════════════
section('§4 the persistence route on the real server');
{
  const config = await import('../src/brain/config.js');
  ok(config.getSetupDock() === 'normal', 'a fresh install reads normal');
  ok(config.resolveSetupDock('wide') === 'wide' && config.resolveSetupDock('Wide') === 'normal' && config.resolveSetupDock('__proto__') === 'normal' && config.resolveSetupDock(undefined) === 'normal',
    'lenient read: only the two literal names; anything else is normal');
  const r = config.setSetupDock('huge');
  ok(r.ok === false && r.reason === 'invalid_value' && r.setupDock === 'normal', 'strict write: an unknown value is refused, never coerced');
}
const xud = path.join(TMP, 'xud');
mkdirSync(xud, { recursive: true });
const XCFG = path.join(xud, '.curator-config.json');
const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const child = spawn(process.execPath, [path.join(ROOT, 'src/server.js')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: xud,
    CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_TEST_LOG_DIR: path.join(xud, 'logs'), HOME },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (c) => { out += c; });
child.stderr.on('data', (c) => { out += c; });
const ORIGIN = `http://127.0.0.1:${port}`;
async function call(method, body, { origin = ORIGIN, raw } = {}) {
  const headers = { Accept: 'application/json' };
  if (origin) headers.Origin = origin;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${ORIGIN}/api/config/setup-dock`, { method, headers, body: raw !== undefined ? raw : (body === undefined ? undefined : JSON.stringify(body)) });
  let j = null; try { j = await res.json(); } catch { j = null; }
  return { status: res.status, body: j };
}
try {
  let up = null;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline && child.exitCode === null) {
    try { up = await call('GET'); if (up.status) break; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  ok(up && up.status === 200 && JSON.stringify(up.body) === '{"setupDock":"normal"}', 'GET on a fresh install → 200 exactly {"setupDock":"normal"}', JSON.stringify(up) + ' | ' + out.split('\n').slice(0, 3).join(' | '));
  const on = await call('POST', { setupDock: 'wide' });
  ok(on.status === 200 && JSON.stringify(on.body) === '{"setupDock":"wide"}', 'POST {"setupDock":"wide"} → 200', JSON.stringify(on));
  ok((await call('GET')).body.setupDock === 'wide', 'GET then reads wide');
  ok(existsSync(XCFG) && JSON.parse(readFileSync(XCFG, 'utf8')).setupDock === 'wide', "and it is in THIS server's .curator-config.json (this computer)");
  const stored = sha(readFileSync(XCFG));
  for (const [b, what] of [[{ setupDock: 'Wide' }, 'a wrong-case value'], [{ setupDock: 'half' }, 'another word'], [{ setupDock: true }, 'a boolean'],
    [{}, 'an empty object'], [{ setupDock: 'wide', extra: 1 }, 'an extra key'], [{ uiDetail: 'pro' }, 'another setting\'s body'], [['wide'], 'an array']]) {
    const r = await call('POST', b);
    ok(r.status === 400 && r.body && r.body.code === 'invalid-setup-dock', `400 invalid-setup-dock for ${what}`, JSON.stringify(r));
  }
  ok(sha(readFileSync(XCFG)) === stored, 'no refused body changed the file');
  const evil = await call('POST', { setupDock: 'normal' }, { origin: 'http://evil.example' });
  ok(evil.status === 403, 'a foreign Origin is refused 403 (the cross-origin guard applies)', JSON.stringify(evil));
  const badHost = await new Promise((resolve) => {
    const rq = http.request({ host: '127.0.0.1', port, path: '/api/config/setup-dock', method: 'GET', headers: { Host: 'attacker.example' } },
      (rs) => { rs.resume(); resolve({ status: rs.statusCode }); });
    rq.on('error', (e) => resolve({ status: 0, error: e.message }));
    rq.end();
  });
  ok(badHost.status === 403, 'a foreign Host header is refused 403 on the GET', JSON.stringify(badHost));
  ok(sha(readFileSync(XCFG)) === stored, 'still wide on disk after the refused writes');
  const off = await call('POST', { setupDock: 'normal' });
  ok(off.status === 200 && (await call('GET')).body.setupDock === 'normal', 'POST normal → back to normal, read back');
  writeFileSync(XCFG, '{ "anthropicApiKey": "zz-fake-key", ');
  const dmg = sha(readFileSync(XCFG));
  const gd = await call('GET');
  ok(gd.status === 200 && gd.body && gd.body.setupDock === 'normal', 'GET over a damaged file → 200 normal (it never fails)', JSON.stringify(gd));
  const pd = await call('POST', { setupDock: 'wide' });
  ok(pd.status === 409 && pd.body && pd.body.code === 'config_unreadable', 'POST over a damaged file → 409 config_unreadable', JSON.stringify(pd));
  ok(pd.body && typeof pd.body.error === 'string' && !pd.body.error.includes(xud), 'its sentence names no absolute path');
  ok(sha(readFileSync(XCFG)) === dmg, 'and the damaged file is byte-identical');
} finally {
  child.kill('SIGTERM');
}

ok(JSON.stringify(REAL_FILES.map(fingerprint)) === JSON.stringify(realBefore), 'the real settings files are untouched');
try { rmSync(TMP, { recursive: true, force: true }); } catch { /* */ }
console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * test-setup-blocked.js — OFFLINE. v4.21.1 (P14): NO REASON THAT WITHHOLDS CONNECT IS SILENT.
 *
 * On a new Windows PC the Claude app was installed but never opened: Setup drew no Connect, a grey row and
 * two skill downloads, and offered a prompt a chat app cannot run.
 *
 *   §1 THE STATE, planned for real (planSetup over in-memory Windows and macOS worlds): installed and never
 *      opened → Windows refuses `config_not_found` (nothing may be created), the older installer's Claude and
 *      macOS may create the file and connect; opened and running → `app_running`; quit → Connect.
 *   §2 THE CLOSED LIST: every code that can refuse the Claude app's entry, READ OUT of the planner's own
 *      source, has an entry in views/setup/flows/blocked.js. A new code without one turns this red.
 *   §3 ON SCREEN, every code, in the steps and inside the agent's card, Simple and Pro: the reason, numbered
 *      steps, one primary that goes on, above the skill downloads; never "Let my agent do it".
 *   §4 Check again: it plans again, says so when nothing changed, and draws Connect once it can.
 *   §5 Every other agent harness: each code the planner can give shows its sentence and a control.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planSetup } from '../src/brain/setup-install/plan.js';
import { REASONS, reasonWords } from '../src/brain/setup-install/words.js';
import { jsonReason } from '../src/brain/setup-install/json-merge.js';
import { WIN_MANUAL_REASONS, reasonText } from '../src/brain/mcp-install.js';
import { BLOCKED, blockedOf, QUIT } from '../src/public/next/views/setup/flows/blocked.js';
import { flow as CONNECT, cardBody } from '../src/public/next/views/setup/flows/connect.js';
import { setStrictVocab } from '../src/public/next/shared/status.js';

setStrictVocab(true);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(path.join(ROOT, 'src/brain', p), 'utf8');
let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + JSON.stringify(d).slice(0, 600) : '')); } }
const section = (t) => console.log('\n' + t);
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

// ── An in-memory computer ─────────────────────────────────────────────────
function world(platform, dirs, files) {
  const P = platform === 'win32' ? path.win32 : path.posix;
  const home = platform === 'win32' ? 'C:\\Users\\dana' : '/Users/dana';
  const key = (p) => (platform === 'win32' ? P.resolve(p).toLowerCase() : P.resolve(p));
  const f = new Map(Object.entries(files || {}).map(([p, v]) => [key(P.join(home, p)), Buffer.from(v)]));
  const d = new Set();
  const addDir = (p) => { for (let x = p; ; x = P.dirname(x)) { d.add(key(x)); if (P.dirname(x) === x) break; } };
  addDir(home); for (const x of dirs || []) addDir(P.join(home, x)); for (const x of Object.keys(files || {})) addDir(P.dirname(P.join(home, x)));
  const no = () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); };
  const stat = (dir) => ({ isFile: () => !dir, isDirectory: () => dir, isSymbolicLink: () => false, size: 10, mode: 0o644 });
  const io = {
    lstat: (p) => (f.has(key(p)) ? stat(false) : d.has(key(p)) ? stat(true) : no()),
    readFile: (p) => f.get(key(p)) || no(), exists: (p) => f.has(key(p)) || d.has(key(p)),
    readdir: (p) => (d.has(key(p)) ? [...f.keys(), ...d].filter((x) => x !== key(p) && P.dirname(x) === key(p)).map((x) => P.basename(x)) : no()),
    realpath: (p) => p, realpathNative: (p) => p, now: () => new Date(0),
  };
  const env = platform === 'win32' ? { APPDATA: home + '\\AppData\\Roaming', LOCALAPPDATA: home + '\\AppData\\Local' } : {};
  return { io, home, env, platform };
}
const LAUNCH = { command: '/opt/curator/node', args: ['/opt/curator/mcp/server.js'] };
const planFor = (w, over) => planSetup({ harness: 'claude-desktop', role: 'knowledge', launch: LAUNCH, launcherState: { required: false, present: true }, detected: { 'claude-desktop': true },
  running: { 'claude-desktop': { checked: true, running: false } }, clis: { byBin: {} }, ...w, ...over });
const mcp = (p) => p.items.find((i) => i.part === 'mcp');
const said = (p) => { const i = mcp(p); return i.action + (i.reason ? ':' + i.reason : ''); };
const MSIX = { appx: { checked: true, families: ['Claude_pzs8sxrjxfjjc'] } };
const CONFIG = 'AppData\\Roaming\\Claude\\claude_desktop_config.json';

section('§1 installed and never opened');
const NEVER = world('win32', ['AppData\\Local\\Packages\\Claude_pzs8sxrjxfjjc', 'AppData\\Roaming']);
{
  const p = planFor(NEVER, MSIX);
  ok(said(p) === 'refuse:config_not_found' && p.writes === false, 'Windows: refused config_not_found, and nothing would be written', said(p));
  ok(said(planFor(NEVER, { appx: undefined })) === 'refuse:config_not_found', 'the same when the package check could not run');
  ok(said(planFor(NEVER, { ...MSIX, running: { 'claude-desktop': { checked: true, running: true } } })) === 'refuse:config_not_found', 'the same while the app is open for the first time and has made no file yet');
  const exe = world('win32', ['AppData\\Roaming'], { 'AppData\\Local\\AnthropicClaude\\Update.exe': 'x' });
  ok(said(planFor(exe, { appx: { checked: true, families: [] } })) === 'add', 'the older installer’s Claude, never opened: its one documented file may be created, so Connect is there');
  const opened = world('win32', ['AppData\\Local\\Packages\\Claude_pzs8sxrjxfjjc'], { [CONFIG]: '{}' });
  ok(said(planFor(opened, { ...MSIX, running: { 'claude-desktop': { checked: true, running: true } } })) === 'refuse:app_running', 'opened, not quit: app_running');
  ok(said(planFor(opened, MSIX)) === 'add', 'opened once and quit: Connect');
  ok(said(planFor(world('darwin', ['Library/Application Support']))) === 'add', 'macOS, never opened: the file may be created, so Connect is there (no reason to show)');
}

section('§2 the closed list, read out of the planner');
const body = (s, from, to) => { const a = s.indexOf(from); const b = s.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not found: ' + from); return s.slice(a, b); };
const literals = (s) => [...s.matchAll(/reason:\s*(?:[\w.()|\s?]*?)'([a-z_]+)'/g)].map((m) => m[1]);
const PLAN = src('setup-install/plan.js');
const MCP_PART = body(PLAN, "if (parts.includes('mcp')) {", '// ── Skills ──');
const PLAN_MCP = body(PLAN, 'function planMcp(h, id) {', 'function lexists(p)');
const MERGE = body(src('setup-install/json-merge.js'), 'export function planJsonMerge(', '\n}');
const TARGET = body(src('mcp-install.js'), 'export function readTarget(', 'function readTargetOn(');
const HAZARD = body(src('mcp-install.js'), 'const REASON_TEXT = ', '});');
const WIN = body(src('mcp-install.js'), 'export function resolveWinClaude(', '// IO');
const LOC = [...body(PLAN, 'const locReason = ', ';').matchAll(/'([a-z_]+)'(?=\s*(?:[:;]|$|\n))/g)].map((m) => m[1]).filter((c) => REASONS[c]);
const fileCodes = [...literals(TARGET), ...[...HAZARD.matchAll(/^\s+([a-z_]+): '/gm)].map((m) => m[1]), 'read_only'].map(jsonReason);
const claudeCodes = new Set([...literals(MCP_PART), ...literals(PLAN_MCP), ...literals(MERGE), ...literals(WIN), ...WIN_MANUAL_REASONS, ...fileCodes, ...LOC, 'location_unverified', 'no_home']);
// Only the terminal's Claude Code and the vendor commands give these.
for (const c of ['config_relocated']) claudeCodes.delete(c);
{
  ok(claudeCodes.size >= 24 && ['config_not_found', 'app_running', 'claude_app_running', 'config_moving', 'invalid_json', 'number_precision', 'symlink', 'not_detected', 'launcher_missing'].every((c) => claudeCodes.has(c)),
    'control: the scan reads the codes (' + claudeCodes.size + ')', [...claudeCodes].sort());
  ok(literals("x = { reason: 'brand_new_code' }").join() === 'brand_new_code', 'control: a new literal is seen');
  const missing = [...claudeCodes].filter((c) => !BLOCKED[c]);
  ok(missing.length === 0, 'every one has its next step in blocked.js', missing);
  const wordless = [...claudeCodes].filter((c) => !REASONS[c]);
  ok(wordless.length === 0, '…and its own sentence in words.js', wordless);
  const stale = Object.keys(BLOCKED).filter((c) => !claudeCodes.has(c));
  ok(stale.length === 0, 'no entry for a code the planner no longer gives', stale);
  ok(Object.keys({ corrupt: 1, lossy_number: 1 }).every((c) => reasonText(c) && BLOCKED[jsonReason(c)]), 'the file reader’s own names arrive as the installer’s codes');
}

section('§3 on screen, every code');
const UPLOAD = { id: 'skills:upload:claude-desktop', harness: 'claude-desktop', part: 'skills', action: 'refuse', reason: 'upload_only', words: reasonWords('upload_only') };
const planOf = (code, platform = 'win32', harness = 'claude-desktop') => ({ ok: true, token: null, platform, words: { simple: 'x', pro: 'x' }, otherWays: { prompt: 'PROMPT', command: 'c' },
  items: [{ id: 'mcp:' + harness, harness, part: 'mcp', action: 'refuse', reason: code, words: reasonWords(code, { harness: harness === 'claude-desktop' ? 'the Claude app' : 'Codex' }) }, ...(harness === 'claude-desktop' ? [UPLOAD] : [])] });
const state = (plan, over) => Object.assign(CONNECT.init({ section: 'connect', flow: 'harness', args: { harness: 'claude-desktop', role: 'knowledge' } }, {}), { step: 2, plan, label: 'Claude app', harnesses: [], copyTexts: { prompt: 'PROMPT' } }, over);
const primaries = (h) => [...h.matchAll(/<button[^>]*class="[^"]*btn-primary[^"]*"[^>]*>/g)].map((m) => m[0]);
for (const where of ['steps', 'card']) {
  const bad = [];
  for (const code of [...claudeCodes, 'a_code_from_the_future']) for (const platform of ['win32', 'darwin']) for (const pro of [false, true]) {
    const st = state(planOf(code, platform));
    const h = where === 'card' ? cardBody(st, { pro }) : CONNECT.html(st, { pro });
    const b = blockedOf(st.plan);
    const p = primaries(h);
    const t = text(h);
    const first = h.indexOf('data-su-blocked="' + code + '"');
    const want = [first !== -1, t.includes(b.title), t.includes(b.why.replace(/\s+/g, ' ')), (h.match(/<li>/g) || []).length >= 2, p.length === 1 && /data-su-act="(continue|copy)"/.test(p[0]),
      /data-su-act="(continue|check)"/.test(h), h.indexOf('download-skills') > h.indexOf(p[0]), !/Let my agent do it|Copy the prompt|Copy the setup prompt/.test(t), !pro || code === 'a_code_from_the_future' || t.includes(text(REASONS[code][1].split('‹')[0]).trim())];
    if (want.includes(false)) bad.push([code, platform, pro, want.map((x) => (x ? 1 : 0)).join('')]);
  }
  ok(bad.length === 0, where + ': the reason, the steps, one primary above the downloads, no prompt for a chat app', bad.slice(0, 5));
}
{
  const h = text(CONNECT.html(state(planOf('config_not_found')), { pro: false }));
  ok(/Open the Claude app once first/.test(h) && /Open the Claude app and sign in\./.test(h) && /right-click its icon in the tray, beside the clock, and press Quit/.test(h) && /press Check again/.test(h), 'never opened, Windows: open it, sign in, quit it from the tray, Check again', h.slice(0, 500));
  ok(/⌘Q/.test(QUIT.darwin) && /⌘Q/.test(text(CONNECT.html(state(planOf('claude_app_running', 'darwin')), { pro: false }))) && !/⌘Q/.test(text(CONNECT.html(state(planOf('app_running')), { pro: false }))), 'how to quit it is this system’s own way');
  ok(/id="su-connect-quit"[^>]*data-su-act="continue"/.test(CONNECT.html(state(planOf('app_running')), { pro: false })), 'Windows while it runs: Connect after quitting Claude, as on a Mac');
}

section('§4 Check again');
{
  const answers = [planOf('config_not_found'), planOf('app_running'), { ok: true, token: 'T', platform: 'win32', words: { simple: 'x', pro: 'x' }, otherWays: { prompt: 'P' }, items: [{ id: 'mcp:claude-desktop', harness: 'claude-desktop', part: 'mcp', action: 'add', words: { simple: 'the Claude app’s settings — add My Curator', pro: 'p' } }, UPLOAD] }, planOf('config_ambiguous')];
  const log = [];
  const api = { post: async (u) => { log.push(u); return answers.shift(); }, get: async (u) => { log.push(u); return { mcpServers: { 'my-curator': { command: 'node' } } }; }, render() {}, focus: () => false, copy: async (t) => { log.push('copied:' + t); return true; } };
  const st = state(planOf('config_not_found'));
  await CONNECT.press('continue', null, st, api);
  ok(log[0] === '/api/setup/connect/plan' && /Checked just now: it is still the same\./.test(text(CONNECT.html(st, { pro: false }))), 'it asks again, and says so when nothing changed');
  await CONNECT.press('continue', null, st, api);
  ok(!/still the same/.test(text(CONNECT.html(st, { pro: false }))) && /Quit the Claude app first/.test(text(CONNECT.html(st, { pro: false }))), 'opened but not quit: the next step is said');
  await CONNECT.press('continue', null, st, api);
  ok(/id="su-connect"[^>]*data-su-act="apply"/.test(CONNECT.html(st, { pro: false })) && !/data-su-blocked/.test(CONNECT.html(st, { pro: false })), 'opened and quit: Connect');
  await CONNECT.press('continue', null, st, api);
  await CONNECT.press('copy', { getAttribute: () => 'entry' }, st, api);
  ok(log.includes('/api/mcp/claude-config') && log.some((x) => /^copied:.*my-curator/s.test(x)), 'by hand: Copy the entry copies this computer’s own entry');
}

section('§4b refused at the last moment: the Claude app was opened between the preview and Connect');
{
  const outcome = { ok: true, runId: 'r', connected: { 'claude-desktop': false }, results: [{ id: 'mcp:claude-desktop', harness: 'claude-desktop', part: 'mcp', outcome: 'refused', reason: 'app_running', words: reasonWords('app_running') }] };
  const h = CONNECT.html(state(planOf('app_running'), { step: 3, outcome, checklist: null }), { pro: false });
  ok(/Quit the Claude app fully/.test(text(h)) && /id="su-check-again"[^>]*data-su-act="continue"/.test(h) && !/Copy the setup prompt/.test(text(h)), 'the steps: the reason and Check again');
  const W = readFileSync(path.join(ROOT, 'src/public/next/views/setup/wire.js'), 'utf8');
  const cardOutcome = new Function('f', body(W, 'function cardOutcome(f) {', '\n}\n').replace('function cardOutcome(f) {', ''));
  const said2 = cardOutcome({ id: 'harness', st: { label: 'Claude app', harness: 'claude-desktop', outcome }, target: {} });
  ok(said2.kind === 'error' && /^Claude app is not connected\. Quit the Claude app fully/.test(said2.text), 'the card’s outcome line: not connected, and why (never “didn’t confirm the connection”)', said2);
}

section('§5 every other agent harness');
{
  const TOML = src('setup-install/toml-append.js'); const VENDOR = src('setup-install/vendor-cli.js'); const OPEN = src('setup-install/opencode-write.js');
  const codes = [...new Set([...literals(MCP_PART), ...literals(PLAN_MCP), ...literals(TOML), ...literals(VENDOR), ...literals(OPEN), ...fileCodes, ...LOC])].filter((c) => REASONS[c] || !/^[a-z]+$/.test(c));
  const wordless = codes.filter((c) => !REASONS[c]);
  ok(codes.length > 25 && wordless.length === 0, 'each has a sentence (' + codes.length + ' codes)', wordless);
  const bad = codes.filter((c) => {
    const st = state(planOf(c, 'win32', 'codex'), { harness: 'codex', label: 'Codex' });
    return [CONNECT.html(st, { pro: false }), cardBody(st, { pro: false })].some((h) => !text(h).includes(text(reasonWords(c, { harness: 'Codex' }).simple.split(' — ')[0]).trim()) || !/data-su-act="(continue|agent-go|copy)"/.test(h));
  });
  ok(bad.length === 0, 'each is on the screen with a control', bad);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * test-state-colours.js — OFFLINE. v4.21.0 (owner rule, H4 follow-up): ONE
 * table for how a state and a call to action are drawn, app-wide.
 *
 *   §1 marker.css draws each marker kind in exactly the token of
 *      status.js STATE_COLOURS (the table the docs show).
 *   §2 THE ACTION CHIP: every door (stateDoor) is ONE shape — the needs-you ◆,
 *      the action in a word (ACTION_LABELS) and › — whatever state it came
 *      from; an empty ring, an update arrow or a dashed ring is never inside
 *      a door (an empty ring means only "not yet").
 *   §3 the chip's colour is the needs-you amber.
 *   §4 the real Agent harnesses tab (table + Instructions and skills) with a
 *      Folder not set, an update on a skills folder, a Connect and an old
 *      file: every press that fixes something is the chip.
 *   §5 one glyph per thing: the project's Setup door wears the rail's Setup glyph.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 400) : '')); } };
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s);}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const S = await import('../src/public/next/shared/status.js');
const P = await import('../src/public/next/views/projects/page.js');
const B = await import('../src/public/next/shared/brains.js');
const { stepsTable } = await import('../src/public/next/shared/steps-table.js');
const css = readFileSync(path.join(ROOT, 'src/public/next/shared/marker.css'), 'utf8');

console.log('§1 marker.css follows the table');
for (const [kind, row] of Object.entries(S.STATE_COLOURS)) {
  const m = css.match(new RegExp('\\.kit-mk-' + kind.replace('-', '\\-') + '\\b[^{]*\\{\\s*color:\\s*var\\((--[a-z0-9-]+)\\)'));
  ok(m && m[1] === row.token, kind + ' is drawn in ' + row.token, m && m[1]);
}
ok(Object.keys(S.STATE_COLOURS).sort().join() === S.MARKER_KINDS.slice().sort().join(), 'the table names every marker kind, and only those');

console.log('§2 every door is the action chip');
const DOOR = { flow: 'folder', args: { domain: 'd', project: 'p' } };
const words = Object.keys(S.ACTION_LABELS).concat(['Needs you', 'Not committed yet']);
for (const w of words) {
  for (const k of ['ready', 'off', 'unknown', 'update', 'info', 'needs-you']) {
    const html = S.stateDoor(S.markerShape(k, 14) + '<span>' + w + '</span>', DOOR, { word: w, about: 'x' });
    const shapes = html.match(/kit-mk-shape kit-mk-[a-z-]+/g) || [];
    ok(shapes.length === 1 && shapes[0] === 'kit-mk-shape kit-mk-needs-you' && /kit-mk-door-go/.test(html) && html.includes('>' + S.actionLabel(w) + '<'),
      '"' + w + '" from a ' + k + ' mark → ◆ ' + S.actionLabel(w) + ' ›', html);
  }
}
ok(S.stateDoor('<b>plain</b>', null, { word: 'Up to date' }) === '<b>plain</b>', 'no door: the state mark is drawn unchanged');
ok(S.actionLabel('Folder not set') === 'Set folder' && S.actionLabel('Update available') === 'Update' && S.actionLabel('Not connected in the terminal') === 'Connect', 'the action says what pressing does');

console.log('§3 one colour for the chip');
ok(/\.kit-mk-need-act\s*\{[^}]*color:\s*var\(--st-need\)/.test(css), 'the chip is the needs-you amber');

console.log('§4 the Agent harnesses tab');
const table = stepsTable({ id: 't', columns: [{ id: 'connected', label: 'Connected' }], rows: [
  { name: 'Claude Code', cells: { connected: { kind: 'off', text: 'not connected', door: DOOR } }, end: { kind: 'off', word: 'Not connected in the terminal', door: DOOR } },
  { name: 'Claude app', cells: { connected: { kind: 'ready' } }, end: { kind: 'needs-you', word: 'Folder not set', door: DOOR } }] });
const reads = P.readsSectionHtml({ machineWord: 'computer', files: [{ name: 'AGENTS.md', kind: 'needs-you', word: 'old', door: DOOR, readers: ['Codex'] }, { name: 'CLAUDE.md', kind: 'ready', word: 'current', readers: ['Claude app'] }],
  skills: [{ id: 'g', folder: '~/.gemini/config/skills', meta: 'read by Antigravity · v4.19.0 here · v4.20.0 available', kind: 'update', word: 'Update available', door: DOOR }] });
for (const [name, html] of [['table', table], ['Instructions and skills', reads]]) {
  const doors = html.match(/<button[^>]*data-setup-door[\s\S]*?<\/button>/g) || [];
  ok(doors.length >= 2, name + ': its presses are drawn (' + doors.length + ')');
  ok(doors.every((d) => /kit-mk-need-act/.test(d) && !/kit-mk-(off|update|unknown|ready)\b/.test(d)), name + ': every press is the ◆ action chip, never a ring or an arrow', doors);
}
ok(/>Connect</.test(table) && />Set folder</.test(table) && />Update</.test(reads), 'each chip says its action (Connect, Set folder, Update)');
ok(/>Up to date</.test(reads) && !/>current</.test(reads), 'a file that holds says "Up to date", never "current"');

console.log('§5 one glyph per thing');
const railSetup = B.RAIL_FOOTER.find((r) => r.id === 'setup');
ok(railSetup && P.SETUP_GLYPH === railSetup.glyph && P.SETUP_GLYPH !== 'gear', 'the project’s Setup door wears the rail’s Setup glyph (' + P.SETUP_GLYPH + '), never Settings’ gear');

console.log('§6 the same fix never twice on the tab (orchestrator decision 1), over the 17 real setup payloads');
{
  const M = await import('../src/public/next/views/projects/model.js');
  const D = await import('../src/public/next/views/projects/doors.js');
  const { readdirSync } = await import('node:fs');
  const FX = path.join(ROOT, 'scripts/fixtures/agents-setup');
  let screens = 0; let doorsSeen = 0;
  for (const f of readdirSync(FX).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(path.join(FX, f), 'utf8'));
    for (const pro of [false, true]) {
      const o = { machineWord: 'computer', pro };
      const files = M.instructionFiles(d);
      const html = P.agentsPanel({ pro, machineWord: 'computer', state: 'ok', table: M.stepsTableModel(d, o), grid: M.harnessGrid(d, o),
        files: files.map((x) => ({ name: x.name, kind: x.kind, word: x.word, readers: x.readers, door: D.stateFix(x.word, { domain: 'work', project: 'p', part: 'instructions' }) })),
        skills: M.skillsFolders(d), notices: [], folderNeed: true, hereName: 'this computer' });
      const targets = (html.match(/data-setup-door="[^"]*"/g) || []).map((x) => { const t = JSON.parse(x.slice(17, -1).replace(/&quot;/g, '"')); return [t.flow, (t.args || {}).harness || '', t.part || ''].join('|'); });
      // A file or folder row and a harness row lead to the same step when flow and harness match, or the flow is the project's own (instructions, folder).
      // The project's own steps (instructions, folder) belong to the file rows: a harness row never carries one too.
      // (Two FILES may each carry their own chip: two things, one step in Setup that fixes both.)
      const twice = ['instructions', 'folder'].filter((fl) => targets.some((t) => t.startsWith(fl + '|') && t.split('|')[1]) && targets.some((t) => t.startsWith(fl + '||')));
      const dupHarness = targets.filter((t, i) => targets.indexOf(t) !== i && t.split('|')[1]);
      screens++; doorsSeen += targets.length;
      ok(!twice.length && !dupHarness.length, f + ' · ' + (pro ? 'Pro' : 'Simple') + ': no fix drawn twice', { twice, dupHarness, targets });
    }
  }
  ok(screens === 34 && doorsSeen > 0, 'control: ' + screens + ' screens read, ' + doorsSeen + ' presses into Setup');
  ok(S.actionMarkKind('update', 'Update available') === 'needs-you' && S.actionMarkKind('off', 'Folder not set') === 'needs-you'
    && S.actionMarkKind('off', 'Not set up') === 'off' && S.actionMarkKind('off', 'Not yet') === 'off', 'Setup’s tree draws an action as ◆, a quiet "Not set up" or "Not yet" as the ring');
  const tree = readFileSync(path.join(ROOT, 'src/public/next/views/setup/tree.js'), 'utf8');
  ok(/markerShape\(actionMarkKind\(/.test(tree), 'Setup’s tree draws its marks through actionMarkKind');
}

// v4.21.0: the widget (desktop tray, a native menu: PNG marks, not CSS) wears the SAME colours as the table:
// need = --status-attn, done = --status-ok, off/wait = --text-3, in each theme, read from tokens/color.css.
console.log('\n§8 the widget’s marks are the colour table’s colours');
{
  const { MARK_INK } = await import('../desktop/lib/menu-marks.js');
  const tok = readFileSync(path.join(ROOT, 'src/public/next/tokens/color.css'), 'utf8');
  const block = (sel) => { const i = tok.indexOf(sel + ' {'); return i < 0 ? '' : tok.slice(i, tok.indexOf('\n}', i)); };
  const decls = (b) => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const root = decls(block(':root')); const light = { ...root, ...decls(block('[data-theme="light"]')) };
  const resolve = (vars, name) => { let v = vars[name]; for (let i = 0; i < 6 && v && /^var\(/.test(v); i++) v = vars[/^var\((--[a-z0-9-]+)\)/.exec(v)[1]]; return String(v || '').toUpperCase(); };
  for (const [theme, vars] of [['dark', root], ['light', light]]) {
    const want = { need: resolve(vars, '--status-attn'), done: resolve(vars, '--status-ok'), off: resolve(vars, '--text-3'), wait: resolve(vars, '--text-3') };
    const got = Object.fromEntries(Object.keys(want).map((k) => [k, String(MARK_INK[theme][k]).toUpperCase()]));
    ok(Object.keys(want).every((k) => /^#[0-9A-F]{6}$/.test(want[k]) && want[k] === got[k]), `★ ${theme}: the widget’s need, done, wait and off marks are --status-attn, --status-ok and --text-3`, { want, got });
  }
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-state-colours: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

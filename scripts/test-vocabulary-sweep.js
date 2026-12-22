#!/usr/bin/env node
/**
 * test-vocabulary-sweep.js — OFFLINE. v4.16.2. THE CLASS OF BUG, CAUGHT.
 *
 * v4.16.1's live check on a second computer found two tabs that DIED:
 * Handoffs ("marker: "Folder not set" is not a word of "off"") and Agent
 * harnesses ("fileChips: unknown state "waiting""). The model tests passed
 * because they asserted the model's words; the closed vocabulary (shared/
 * status.js) is enforced only when a part RENDERS, and a throw kills the tab.
 *
 * This suite RENDERS the real parts over a matrix of states, in Simple and in
 * Pro, with the vocabulary in STRICT mode, so ANY word or kind outside the
 * closed lists throws and fails here:
 *
 *   §1 the Agents' brain project tabs: Handoffs (nowPanel + harness picks +
 *      the needs home), Agent harnesses (steps table, grid, instruction file
 *      chips (v4.21.0: Instructions and skills rows), update notice, both drawers) and What they read — over: a
 *      project idle on this computer with no folder and a harness connected;
 *      an instruction file with an older shipped block (updateReady); saves
 *      only from another computer; no folder at all; a knowledge-only project;
 *      v4.17.0 (A9): skills from an earlier release (with and without the
 *      installer's door) and skills newer than this app — never ◆;
 *      and every one of the 17 real setup payloads;
 *   §2 the Setup panel, over the Agents' brain section in every item state
 *      the server can send, in Simple and in Pro; and (A9) the "Update the
 *      skills" preview with a kept newer copy;
 *   §3 STRICT is the test default and still throws; LENIENT (the running app)
 *      never throws, logs console.error and draws the neutral 'unknown' marker
 *      carrying the word — ONE place (status.js vocabFault) decides.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const RM = await import('../src/public/next/views/projects/read-model.js');
const RP = await import('../src/public/next/views/projects/read-page.js');
const SM = await import('../src/public/next/views/setup/model.js');
const SP = await import('../src/public/next/views/setup/page.js');
const WID = await import('../src/public/next/views/setup/wide.js');
const SCR = await import('./test-helpers/setup-screen.mjs');
const ITEMS = await import('../src/public/next/views/setup/items.js');
const TGT = await import('../src/public/next/views/setup/target.js');
const SKILLS = await import('../src/public/next/views/setup/flows/skills.js');
const ST = await import('../src/public/next/shared/status.js');
const { stepsTable } = await import('../src/public/next/shared/steps-table.js');
// v4.21.0 (owner H4): the file chips are retired; the files and skills folders are rows of readsSectionHtml.
const reads = (o) => P.readsSectionHtml({ machineWord: 'Mac', files: [], skills: [], ...o });

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const tryHtml = (fn) => { try { return fn(); } catch (e) { return 'THROW ' + e.message; } };
const section = (t) => console.log('\n' + t);
/** Run fn; a throw is a failed check that names the vocabulary fault. */
function renders(label, fn) {
  try { const out = fn(); ok(typeof out === 'string' && out.length > 0, label); return out; }
  catch (e) { ok(false, label + ' — DID NOT RENDER', e && e.message); return ''; }
}

ok(ST.isStrictVocab() === true, 'control: the vocabulary is STRICT under test (a word outside it throws)');

const DRS = await import('../src/public/next/views/projects/doors.js');
const RO = await import('../src/public/next/shared/route.js');
const FX = path.join(ROOT, 'scripts/fixtures/agents-setup');
const load = (n) => JSON.parse(readFileSync(path.join(FX, n + '.json'), 'utf8'));
const real = readdirSync(FX).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), load(f.replace(/\.json$/, ''))]);
const clone = (x) => JSON.parse(JSON.stringify(x));

// ── the fixture states ────────────────────────────────────────────────────
const connectedHarnesses = (d) => {
  for (const t of d.tools || []) {
    t.bridge = { ...(t.bridge || {}), state: 'ok' };
    t.status = t.status || {};
  }
  return d;
};
/** A project idle on this computer, its folder not set, a harness connected here. */
function idleNoFolder() {
  const d = connectedHarnesses(clone(load('folder-not-set')));
  d.repo = null;
  d.projectUse = { inUse: false };
  return d;
}
/** Every harness's instruction file holds an OLDER SHIPPED block (O6: an optional update, never ◆). */
function olderBlock() {
  const d = clone(load('ready'));
  for (const t of d.tools || []) {
    const files = (t.block && t.block.files) || [];
    for (const f of files) Object.assign(f, { present: true, hasBlock: true, current: false, updateReady: true, knownBlock: f.knownBlock || 'v4.15.0', wrongProject: false });
  }
  return d;
}
/**
 * v4.17.0 (owner rule A9): every harness's skills in one of the new states —
 * an EARLIER shipped copy (optional "Update available · still works", with or
 * without the installer's door) or a copy NEWER than this app (ok).
 */
function skillsState(kind, canUpdate) {
  const d = clone(load('ready'));
  for (const t of d.tools || []) {
    if (t.id === 'claude-desktop') continue;
    const cell = kind === 'older'
      ? { state: 'optional', word: 'Update available · still works', older: ['my-curator'], canUpdate }
      : { state: 'ok', word: '2 of 2 working · newer than this app, or changed by you', newer: ['my-curator'], canUpdate };
    t.skills = { ...(t.skills || {}), ...cell };
    t.parts = { ...(t.parts || {}), skills: { ...((t.parts && t.parts.skills) || {}), state: cell.state, word: cell.word } };
  }
  d.toFix = (d.toFix || []).filter((f) => f.kind !== 'skills');
  return d;
}
const MATRIX = [
  ['idle on this computer · folder not set · harness connected', idleNoFolder()],
  ['skills from an earlier release, the installer can write (A9)', skillsState('older', true)],
  ['skills from an earlier release, no writable folder (A9)', skillsState('older', false)],
  ['skills newer than this app, or changed by you (A9)', skillsState('newer', true)],
  ['instruction file with an older block (updateReady)', olderBlock()],
  ['saves only from another computer', load('saved-only-elsewhere')],
  ['no folder at all', load('folder-not-set')],
  ['knowledge-only project (no harness)', { ...clone(load('ready')), tools: [], toFix: [], counts: { toFix: 0 } }],
].concat(real.map(([n, d]) => ['payload ' + n, d]));

const MW = { machineWord: 'Mac' };
const NOTE = { by: 'Codex · this Mac · 12 min ago', mono: 'CX', title: 'Offline queue merged', line: 'The field app…', counts: ['3 next steps'], size: '2.1 KB' };
const SS = { ok: true, window: { tokens: 200000, set: false, choices: [200000, 400000, 1000000] }, harness: { tokens: null, set: false },
  meter: { layers: [{ key: 'framing', label: 'framing', tokens: 2000 }, { key: 'brief', label: 'brief', tokens: 1800 }] } };

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the project tabs, rendered over the matrix (Simple and Pro)');
for (const [name, d] of MATRIX) {
  for (const pro of [false, true]) {
    const tag = name + ' · ' + (pro ? 'Pro' : 'Simple');
    const o = { ...MW, pro };
    // Handoffs
    renders(tag + ' · Handoffs', () => {
      // v4.17.0 (P1, s01/q2): every fix as the page draws it — a door into Setup, or a run that stays.
      const needs = M.needsItems(d, o).map((it) => ({ ...it, fix: DRS.needFix(it, 'work', 'p', DRS.classOfNeed(it, null)) }));
      const panel = P.nowPanel({ pro, hasSave: true, notices: [], needs, primary: M.primaryByState({ hasSave: true, needs: needs.length }),
        note: NOTE, picks: M.harnessPicks(d, o), picksLabel: 'Picks it up on this Mac' });
      return P.renderProjectsPage({ pro, tab: 'now', title: 'p', domain: 'work', project: 'p', sentence: 's', needs: needs.length, counts: { harnesses: (d.tools || []).length }, panelHtml: panel });
    });
    // Agent harnesses: the table, the grid, the files, the update notice, the drawers
    renders(tag + ' · Agent harnesses', () => {
      const rest = [];
      M.needsItems(d, { ...o, rest });
      const files = M.instructionFiles(d);
      return P.renderProjectsPage({ pro, tab: 'agents', title: 'p', sentence: 's', needs: 0, panelHtml: P.agentsPanel({
        // v4.19.1 (F47): a state word with a fix carries its door; the files their route mark (Pro).
        pro, machineWord: 'Mac', state: 'ok', table: M.stepsTableModel(d, o), routes: true,
        grid: M.harnessGrid(d, o),
        files: files.map((f) => ({ name: f.name, kind: f.kind, word: f.word, route: RO.routeOf(f, { route: 'git', state: 'uncommitted', at: new Date().toISOString() }) })), filesNeed: files.some((f) => f.kind === 'needs-you'),
        skills: pro ? M.skillsFolders(d) : [], travel: M.NOT_TRAVEL_NOTICE,
        notices: rest.map((n) => ({ ...n, tone: 'info' })), checkedWords: 'checked just now' }) });
    });
    renders(tag + ' · the instructions drawer', () => {
      const files = M.instructionFiles(d);
      return P.instructionsDrawerBody({ pro, files, old: null, folder: d.repo ? { display: String(d.repo.path || '/x') } : null, domain: 'work' }) || '<i></i>';
    });
    for (const t of d.tools || []) {
      renders(tag + ' · the ' + t.id + ' drawer', () => P.harnessDrawerBody(M.harnessDrawerModel(t, d, o)) || '<i></i>');
    }
    // What they read
    renders(tag + ' · What they read', () => RP.whatTheyReadHtml({ picture: RM.pictureModel({ ss: SS, pro }),
      rows: RM.rowsModel({ read: { ok: true, project: 'p', domain: 'work', readonly: false, brief: { present: true, text: '# p\n', bytes: 12 },
        foundations: { budgetBytes: 204800, totalBytes: 0, documents: [] }, knowledgeDomains: name.startsWith('knowledge') ? [] : ['work'] }, ss: SS, pro }) }));
  }
}

// The words the model can SAY must each be drawable: every file word and harness state it produced above.
{
  const seen = new Set();
  for (const [, d] of MATRIX) {
    for (const f of M.instructionFiles(d)) seen.add(f.kind);
    for (const t of d.tools || []) seen.add(M.harnessState(t, d, MW).kind);
  }
  for (const k of [...seen]) ok(ST.MARKER_KINDS.includes(k), 'the model says kind "' + k + '", which is in the marker vocabulary');
  ok(seen.has('update'), 'control: the matrix reaches the file chip kind "update" (an older block, P9)');
  // A9: an older or newer skill never draws ◆ — and the Pro folder rows draw only closed words.
  for (const [name, d] of MATRIX.filter(([n]) => /\(A9\)$/.test(n))) {
    const cells = (d.tools || []).map((t) => M.stepsRow(t, d, MW).cells.curator.kind);
    ok(cells.every((k) => k !== 'needs-you'), 'A9: ' + name + ' — no skills cell is ◆', cells);
    const rows = M.skillsFolders(d);
    ok(rows.every((r) => (ST.MARKER_WORDS[r.kind] || []).includes(r.word) && r.kind !== 'needs-you'), 'A9: ' + name + ' — every skills folder row is a closed, non-◆ word', rows.map((r) => r.kind + ':' + r.word));
  }
  const idle = (() => { const d = MATRIX[0][1]; return d.tools.map((t) => M.harnessState(t, d, MW)).filter((s) => s.word === 'Folder not set'); })();
  ok(idle.length > 0 && idle.every((s) => s.kind === 'off'), 'control: the matrix reaches the idle "Folder not set" off marker', idle);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 the Setup panel, over the Agents\' brain section in every item state');
{
  // v4.17.0 (package F): the v2 overview (per computer). Every item state of
  // every list, every section open in turn, the project drill-in and each
  // flow on screen — in both layouts, strict vocabulary.
  const FX2 = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2/' + n + '.json'), 'utf8'));
  const OV = FX2('overview-macmini');
  const ITEM_STATES = ['ready', 'needs-you', 'waiting', 'checking', 'off', 'coming', 'later'];
  for (const st of ITEM_STATES) {
    for (const pro of [false, true]) {
      const ov = clone(OV);
      for (const s of ov.sections) for (const i of (s.items || [])) i.state = st;
      for (const at of SCR.PLACES) renders('Setup v2 · every item ' + st + ' · ' + at + ' · ' + (pro ? 'Pro' : 'Simple'), () => SCR.setupScreen(ov, { at, pro }));
    }
  }
  for (const f of ['overview-first-run', 'overview-macbook', 'overview-pro', 'overview-team']) {
    const ov = FX2(f);
    for (const pro of [false, true]) renders('Setup v2 · ' + f + ' · ' + (pro ? 'Pro' : 'Simple'), () => SCR.PLACES.map((at) => SCR.setupScreen(ov, { at, pro, wide: pro })).join(''));
  }
  for (const f of ['item-project-exhibit', 'item-harness-antigravity', 'item-harness-claude-app-extension', 'item-backup']) {
    const ans = FX2(f);
    for (const pro of [false, true]) {
      const line = { key: ans.id, kind: ans.kind === 'project' ? 'project' : 'agent', harness: ans.id.slice(8), title: 'x', word: 'Ready', markKind: 'ready' };
      renders('Setup v2 · page ' + f + ' · ' + (pro ? 'Pro' : 'Simple'), () => (ans.kind === 'backup' ? SCR.setupScreen(OV, { at: 'backup', pro, lane: ans }) : (ans.kind === 'project' ? WID.projectHtml : WID.agentHtml)(line, null, { pro, dm: ITEMS.drillModel(ans, { pro }), optional: [] })));
    }
  }
  renders('Setup · the whole overview, every section open in turn', () => SCR.PLACES.map((at) => SCR.setupScreen(OV, { at, pro: true })).join(''));
  renders('Setup · unread (null overview)', () => SCR.setupScreen(null, { pro: false }));
  // v4.17.0 (A9): the skills update's preview — one folder replaced, one newer copy kept (✓, never ◆).
  const plan = { ok: true, platform: 'darwin', token: 't', words: { simple: 'Antigravity’s skills', pro: 'p' },
    items: [
      { id: 'skills:my-curator:x', part: 'skills', action: 'update', words: { simple: 'my-curator skill — replace the older copy', pro: 'p' }, display: '~/.gemini/config/skills/my-curator' },
      { id: 'skills:curator-continuity:x', part: 'skills', action: 'refuse', reason: 'skills_changed', words: { simple: 'Your copy of this skill is newer than this app, or has your own changes, so The Curator leaves it as it is.', pro: '~/x matches no version this app shipped: newer than this app, or edited (skills_changed).' } },
    ] };
  for (const pro of [false, true]) {
    const st = SKILLS.flow.init({ args: { harness: 'antigravity' } });
    Object.assign(st, { loading: false, label: 'Antigravity', plan });
    const html = renders('Setup · Update the skills preview · ' + (pro ? 'Pro' : 'Simple'), () => SP.sectionPageHtml('connect', 'flow', SP.stepFrame('skills', SKILLS.flow.html(st, { pro }))));
    const at = html.indexOf('data-su-sec="connect"');
    const end = html.indexOf('<section class="su-sec', at + 1);
    const sec = at === -1 ? '' : html.slice(at, end === -1 ? undefined : end);
    ok(/Antigravity’s skills/.test(sec) && /Get the skills</.test(sec) && !/To do/.test(textOf(parseHtml(sec))) && /newer than this app/.test(sec),
      'A9: the skills preview says Get the skills, and a kept newer copy is said, never "To do" (' + (pro ? 'Pro' : 'Simple') + ')', sec.slice(0, 600));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 strict throws; the running app degrades to the neutral marker and says so');
{
  // STRICT: the closed vocabulary stays closed.
  const bad = [
    ['marker, a word of another kind', () => ST.marker('off', { word: 'Can continue' })],
    ['marker, an unknown kind', () => ST.marker('fine')],
    ['markerShape, an unknown kind', () => ST.markerShape('fine')],
    ['statusChip, an unknown kind', () => ST.statusChip('fine')],
    ['statusChip, a word of another kind', () => ST.statusChip('off', { label: 'Ready' })],
    ['readsSectionHtml, a skills folder of an unknown kind', () => reads({ skills: [{ id: 'a', folder: '~/a', kind: 'fine', word: 'x' }] })],
    ['stepsTable, an unknown end kind', () => stepsTable({ id: 't', columns: M.STEP_COLUMNS, rows: [{ name: 'x', cells: {}, end: { kind: 'fine' } }] })],
  ];
  for (const [n, fn] of bad) { let t = false; try { fn(); } catch { t = true; } ok(t, 'STRICT: ' + n + ' THROWS'); }
  { const h = tryHtml(() => reads({ files: [{ name: 'A.md', kind: 'update', word: 'Update available · still works' }] })); ok(/data-state="update"/.test(h) && /Update available/.test(h) && !/THROW/.test(h), 'an optional file update is drawn (the optional-update mark, "Update available")', h.slice(0, 300)); }
  ok(/data-state="waiting"/.test(tryHtml(() => stepsTable({ id: 't', columns: M.STEP_COLUMNS, rows: [{ name: 'x', cells: { saved: { kind: 'waiting', text: 'older' } }, end: { kind: 'waiting', word: 'Waiting' } }] }))), 'a "waiting" table cell and outcome are drawn');
  { let h = ''; try { h = ST.marker('off', { word: 'Folder not set' }); } catch (e) { h = String(e.message); } ok(/Folder not set/.test(h) && /data-state="off"/.test(h), '"Folder not set" is a word of off', h); }

  // LENIENT: never throws, logs, draws unknown with the word.
  const logged = [];
  const realError = console.error;
  ST.setStrictVocab(false);
  console.error = (...a) => logged.push(a.join(' '));
  try {
    const m1 = ST.marker('off', { word: 'Brand new word' });
    ok(/data-state="unknown"/.test(m1) && /Brand new word/.test(m1) && /data-vocab-fault="1"/.test(m1), 'LENIENT: an off-list word draws the neutral unknown marker carrying the word', m1);
    const m2 = ST.marker('fine', { word: 'Mystery' });
    ok(/data-state="unknown"/.test(m2) && /Mystery/.test(m2), 'LENIENT: an unknown kind draws unknown, carrying its word', m2);
    ok(/data-status="unknown"/.test(ST.statusChip('fine')) && /kit-mk-unknown/.test(ST.markerShape('fine')), 'LENIENT: the chip and the shape degrade to unknown');
    const chips = reads({ skills: [{ id: 'a', folder: '~/a', kind: 'fine', word: 'odd' }] });
    ok(/data-state="unknown"/.test(chips) && /odd/.test(chips), 'LENIENT: a skills row of an unknown kind draws unknown');
    const tbl = stepsTable({ id: 't', columns: M.STEP_COLUMNS, rows: [{ name: 'x', cells: { saved: { kind: 'fine', text: 'odd' } }, end: { kind: 'fine', word: 'Odd end' } }] });
    ok(/data-state="unknown"/.test(tbl) && /Odd end/.test(tbl), 'LENIENT: a table cell and outcome of an unknown kind draw unknown');
    ok(logged.length >= 6 && logged.every((l) => /\[vocabulary\]/.test(l)), 'LENIENT: every fault went to console.error, tagged', logged.length);
  } finally { console.error = realError; ST.setStrictVocab(null); }
  ok(ST.isStrictVocab() === true, 'the default (node, tests) is strict again after a lenient block');
  // The in-app default: a browser is lenient unless the flag is set.
  const g = globalThis;
  const hadW = 'window' in g; const hadD = 'document' in g;
  const w0 = g.window; const d0 = g.document;
  g.window = { localStorage: { getItem: () => null } }; g.document = {};
  ok(ST.isStrictVocab() === false, 'in a browser the default is LENIENT');
  g.window = { CURATOR_STRICT_VOCAB: true, localStorage: { getItem: () => null } };
  ok(ST.isStrictVocab() === true, 'a browser with window.CURATOR_STRICT_VOCAB = true is strict (dev / e2e)');
  g.window = { localStorage: { getItem: (k) => (k === 'curator.strictVocab' ? '1' : null) } };
  ok(ST.isStrictVocab() === true, 'a browser with localStorage curator.strictVocab = 1 is strict');
  if (hadW) g.window = w0; else delete g.window;
  if (hadD) g.document = d0; else delete g.document;
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

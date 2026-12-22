#!/usr/bin/env node
/**
 * test-one-control-per-action.js — OFFLINE. v4.17.0, package C (owner A25),
 * guard G1 of CONSISTENCY-AUDIT-FABLE.md §7: NO SCREEN HAS TWO CONTROLS FOR
 * ONE ACTION, AND NO DRAWER HAS TWO DOORS ON ONE SCREEN. G7's "one md
 * primary per screen" (§4) and G2's "one type of control per label, Simple
 * and Pro alike" (§4b) ride on the same renders.
 *
 * The audit found, on live v4.16.2: Agent harnesses (Pro) draws "Connect an
 * agent harness" twice — the header button AND the legacy Pro listbox
 * #mem-setup-add — and "Check again" twice, and each harness name twice (the
 * grid and the table), both opening the same drawer. Every one of those was
 * green in every suite, because no suite asked the question.
 *
 * This suite RENDERS the real view functions with fixture data, in Simple and
 * in Pro, composed the way the mounted view composes them, and reads the
 * controls a person would see (scripts/test-helpers/screen-controls.js):
 *
 *   §1 Agents' brain: Handoffs, Agent harnesses (with memory.js's own picker
 *      and custom field), What they read — over the 17 real setup payloads;
 *   §2 the Setup panel: every section open in turn, the v1 overview and the
 *      v2 overviews (first run, MacBook, Mac mini, Pro, team);
 *   §3 Home and Backup (Simple and Pro);
 *   §3b (v4.17.0, package P2) Settings — the REAL views/settings.js mounted
 *      tab by tab (scripts/test-helpers/settings-screens.mjs, in a child
 *      process: its module hooks are its own); the Domain page — the REAL
 *      renderMain, tab by tab and the Projects detail, plus the sidebar's
 *      foot (scripts/test-helpers/domain-sandbox.js); Team's brain — the
 *      REAL teamMainHtml, the list, a Shared Brain open, the empty page
 *      (scripts/test-helpers/team-sandbox.js);
 *   §4 G7: at most ONE md primary (btn-primary without btn-xs) per screen;
 *      §4b G2: one label is ONE type of control app-wide (a listbox, a link,
 *      an icon button, a button — emphasis and size follow state and place,
 *      P7-10, and are not a type), Simple and Pro alike; a row's open door
 *      is labelled by its item and is G1's business, not G2's;
 *   §5 the allow-list can only shrink: every entry still fires, or the suite
 *      says "remove it";
 *   §6 the checker itself, proven on hand-made screens (a duplicate it must
 *      catch, a list it must not).
 *
 * NOT RENDERED HERE (stated, not hidden): Ask, Map, and the rail (drawn by
 * app.js against a DOM — the rail-vs-page duplicates of audit §2, Settings'
 * Pro ×3 and Theme ×2 among them, are held by test-settings-behaviour.js §A
 * (no Pro switch, no theme control, no Show Setup on any Settings tab) and by
 * the e2e press world, package T1).
 *
 * v4.19.0 (F8): EVERY screen rendered here is also read for a RAW TIME (an ISO
 * timestamp a person would see, in text, a label or a tooltip), Simple and Pro:
 * a time on screen is an age or a date from shared/format.js. §2c renders the
 * places that showed one: Setup's item pages, the instruction files' route
 * marks and the Agent harnesses page.
 *
 * v4.19.0 (F18): §2d renders the Projects SIDEBAR with its status presses. The
 * sidebar is its own place: one line per project, each with the one press for
 * that project's own state, while the page beside it shows ONE project. It is
 * checked as a screen of its own, and nothing was added to the allow-list.
 *
 * THE ALLOW-LIST. A violation the audit already knows is listed in ALLOW with
 * its finding and the package that removes it; the suite is green today and
 * the list can only shrink. A NEW duplicate anywhere fails.
 */
import './test-helpers/format-globals.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { screenFaults, controlsOf } from './test-helpers/screen-controls.js';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
{
  // shared/listbox.js and a few parts import app.js (the shell, which needs a browser).
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const RM = await import('../src/public/next/views/projects/read-model.js');
const RP = await import('../src/public/next/views/projects/read-page.js');
const SP = await import('../src/public/next/views/setup/page.js');
const LVL = await import('../src/public/next/views/setup/level.js');
const SS = await import('../src/public/next/views/setup-step.js');
const { renderListboxHtml } = await import('../src/public/next/shared/listbox.js');
const HM = await import('../src/public/next/views/home/model.js');
const MAPM = await import('../src/public/next/views/home/map-model.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const BM = await import('../src/public/next/views/sync/model.js');
const BP = await import('../src/public/next/views/sync/page.js');
const { tabs } = await import('../src/public/next/shared/tabs.js');

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1400)); }
}
const section = (t) => console.log('\n' + t);
const clone = (x) => JSON.parse(JSON.stringify(x));

/**
 * The violations the audit already knows (CONSISTENCY-AUDIT-FABLE.md). Each:
 * `screen` (a RegExp over the screen name), `key` (the fault key), the audit
 * `finding`, and the package that removes it (`owner`: F, P1, P2 or C2 =
 * package C round 2). When the owning package lands its fix, the entry fires
 * nowhere and §5 fails until it is deleted here: the list only shrinks.
 */
export const ALLOW = [
  // Found by P2 extending G1 to Settings (v4.17.0): AI model & keys in Pro
  // offers one model's build pick twice — the picker's "Use this" and the All
  // models table's "Use for building" (the v3.53.1 known-and-unfixed "a
  // freshly passed row offers the build control twice", one level up).
  { screen: /^Settings · providers · Pro$/, key: /^same-action:data-build-model=.* data-build-provider=/,
    finding: 'audit §2 (same action twice on one screen) — Settings › AI model & keys, Pro: picker "Use this" and the All models table "Use for building" for one model', owner: 'C2' },
  { screen: /^Settings · providers · Pro$/, key: /^same-label:free \d+$/,
    finding: 'audit §3 (choice ×7, theme-seg) — the All models browser draws "Free N" in its lane filter AND its price-band filter, two private segmented groups', owner: 'C2' },
];

/** G2's known violations: one label drawn as two TYPES of control across the app. Same rule: only shrinks. */
export const ALLOW_TYPES = [
  // The Domain page's Pro lens (Wiki · Foundations · All, a segmented) and
  // the kind filter chips are two pickers over one list (SIMPLIFY #35, P2-later).
  { label: 'all', finding: 'audit §3 (choice ×7) and SIMPLIFY #35 — "All" is a kit-filter chip on Agents’ brain and a segmented option on the Domain page’s Pro lens', owner: 'P2' },
];
const RAW_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** The raw times a person would meet on a screen: its visible text, and every label, tooltip and placeholder. */
function rawTimes(html, pro) {
  const tree = parseHtml(String(html || ''));
  const out = textOf(tree, { skipPro: !pro }).split(/\s{2,}/).filter((t) => RAW_TIME.test(t));
  const walk = (n) => {
    if (!n || n.tag === '#text' || (!pro && n.attrs && n.attrs['data-detail'] === 'pro')) return;
    for (const k of ['title', 'aria-label', 'aria-description', 'placeholder']) if (n.attrs && RAW_TIME.test(String(n.attrs[k] || ''))) out.push(k + '=' + n.attrs[k]);
    for (const c of n.children || []) walk(c);
  };
  walk(tree);
  return out;
}
const withRawTime = [];
const faultsSeen = new Map();   // key → [screen]
const allowHits = new Map(ALLOW.map((a, i) => [i, 0]));
const keyMatch = (k, key) => (k instanceof RegExp ? k.test(key) : k === key);
const kindsByLabel = new Map();   // label → Map(face → first screen)
/** A control's FACE: tag, role and its kit kind and size (button.js classes); ids and private classes aside. */
/**
 * G2: a control's TYPE — what kind of control a person meets: a listbox, an
 * icon button, a link, a button, a segmented option, or a private face (its
 * first class). Emphasis (primary/secondary) and size follow the screen's
 * state and place (one primary by state, P7-10) and are not a type.
 */
export const typeOf = (kind) => {
  const tag = kind.split(/[.[]/)[0];
  const cls = kind.split('.').slice(1);
  if (cls.includes('lb-btn') || /\[combobox\]/.test(kind)) return 'listbox';
  if (cls.includes('kit-btn-icon')) return 'icon button';
  if (cls.includes('kit-seg-opt')) return 'segmented option';
  if (cls.includes('kit-link')) return 'link';
  // v4.19.1 (F47): a state that is its own door; the sidebar draws the same part with its own face.
  if (cls.includes('kit-mk-door') || cls.includes('cur-sb-fix')) return 'state door';
  if (cls.includes('btn')) return 'button';
  return 'private ' + tag + (cls.length ? '.' + cls[0] : '');
};
const faceOf = typeOf;
const DUMP = process.env.G1_DUMP ? new RegExp(process.env.G1_DUMP) : null;   // G1_DUMP='^Home' lists a screen's controls
function screen(name, htmlOrFn, pro) {
  // A view that throws (its own "one primary per view" guard, a vocabulary
  // fault) is a failed screen, never a crash of the suite.
  let html = htmlOrFn;
  if (typeof htmlOrFn === 'function') {
    try { html = htmlOrFn(); } catch (e) { ok(false, name + ' — DID NOT RENDER', e && e.message); return ''; }
  }
  for (const c of controlsOf(html, { pro })) {
    // A row's open door is labelled by its ITEM (a harness's name), not by a verb —
    // a list row of the kit, a project's row in the sidebar, a row of Setup's blocks, and a line that opens a page there.
    if (!c.label || /(^| )data-(kit-row-open|mem-project)=|(^| )data-su-act=(branch|open-line)( |$)/.test(c.action)) continue;
    // v4.21.0 (owner rule, the action chip): a state door now SHOWS the action its state asks for ("◆ Update ›"),
    // the same verb as the Setup button it leads to, so for G2 it is named by the STATE it stands for (data-said),
    // exactly the word it showed before v4.21.0: one state word stays ONE type of control app-wide.
    const g2 = c.said || c.label;
    if (!kindsByLabel.has(g2)) kindsByLabel.set(g2, new Map());
    const k = faceOf(c.kind);
    if (!kindsByLabel.get(g2).has(k)) kindsByLabel.get(g2).set(k, name);
  }
  if (DUMP && DUMP.test(name)) console.log('    ' + name + '\n' + controlsOf(html, { pro }).map((c) => '      "' + c.label + '" ' + c.kind + ' {' + c.action + '}').join('\n'));
  const faults = screenFaults(html, { pro });
  const fresh = [];
  for (const f of faults) {
    const i = ALLOW.findIndex((a) => a.screen.test(name) && keyMatch(a.key, f.key));
    if (i !== -1) { allowHits.set(i, allowHits.get(i) + 1); continue; }
    fresh.push(f);
    if (!faultsSeen.has(f.key)) faultsSeen.set(f.key, []);
    faultsSeen.get(f.key).push(name);
  }
  ok(fresh.length === 0, name + ' — one control per action (' + controlsOf(html, { pro }).length + ' controls)', fresh.map((f) => f.key + '  ::  ' + f.detail).join('\n      '));
  const raw = rawTimes(html, pro);
  if (raw.length) withRawTime.push(name + ' — ' + raw[0].trim().slice(0, 160));
  // G7: one md primary per screen (an xs primary inside a row is a row's step, not the screen's).
  const prim = (String(html).match(/\bclass\s*=\s*"[^"]*\bbtn-primary\b[^"]*"/g) || []).filter((c) => !/\bbtn-xs\b/.test(c));
  primaries.push([name, prim.length]);
  return html;
}
const primaries = [];

// ═══════════════════════════════════════════════════════════════════════════
section('§1 Agents’ brain — the project tabs over the 17 real setup payloads (Simple and Pro)');
const FX = path.join(ROOT, 'scripts/fixtures/agents-setup');
const PAYLOADS = readdirSync(FX).filter((f) => f.endsWith('.json')).sort().map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(path.join(FX, f), 'utf8'))]);
// …and a project with no agent harness connected yet (the first visit's "Connect" step).
{ const r = clone(PAYLOADS.find(([n]) => n === 'ready')[1]); PAYLOADS.push(['no agent harness yet', { ...r, tools: [], toFix: [], counts: { toFix: 0 } }]); }
const NOTE = { by: 'Codex · this Mac · 12 min ago', mono: 'CX', title: 'Offline queue merged', line: 'The field app…', counts: ['3 next steps'], size: '2.1 KB' };
const SS_READ = { ok: true, window: { tokens: 200000, set: false, choices: [200000, 400000, 1000000] }, harness: { tokens: null, set: false },
  meter: { layers: [{ key: 'framing', label: 'framing', tokens: 2000 }, { key: 'brief', label: 'brief', tokens: 1800 }] } };
for (const [name, d] of PAYLOADS) {
  for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    const o = { machineWord: 'Mac', pro };
    const needs = M.needsItems(d, o);
    screen('Agents’ brain · Handoffs · ' + mode + ' · ' + name, () => P.renderProjectsPage({ pro, tab: 'now', title: 'p', sentence: 's', needs: needs.length,
      counts: { harnesses: (d.tools || []).length },
      panelHtml: P.nowPanel({ pro, hasSave: true, notices: [], needs, primary: M.primaryByState({ hasSave: true, needs: needs.length }),
        note: NOTE, picks: M.harnessPicks(d, o), picksLabel: 'Picks it up on this Mac' }) }), pro);
    // Handoffs before the first save: the three steps and the pending step's
    // ONE press, as memory.js prjFirstRail composes them.
    {
      const steps = M.connectChecklist({ harnessRows: M.harnessRows(d, { machineWord: 'Mac' }), setup: d }).filter((x) => !x.pre);
      const pending = steps.find((x) => !x.done) || null;
      let actions = pending && pending.action ? [{ label: pending.action.label, attrs: pending.action.attrs }] : [];
      if (pending && pending.key === 'tell') actions = [{ label: P.COPY_INSTRUCTIONS || 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' }, id: 'prj-first-copy' }];
      if (pending && pending.key === 'connect' && !actions.length) actions = [{ label: P.CONNECT_LABEL, attrs: { 'data-prj-act': 'connect' }, id: 'prj-first-connect' }];
      const rail = { steps: steps.map((x) => ({ label: x.title, state: x.done ? 'done' : x === pending ? 'now' : 'todo', sub: x.line || '' })), actions, note: '' };
      screen('Agents’ brain · Handoffs before the first save · ' + mode + ' · ' + name, () => P.renderProjectsPage({ pro, tab: 'now', title: 'p', sentence: 's', needs: needs.length,
        counts: { harnesses: (d.tools || []).length },
        panelHtml: P.nowPanel({ pro, hasSave: false, notices: [], needs, rail, primary: M.primaryByState({ hasSave: false, needs: needs.length }) }) }), pro);
    }
    // Agent harnesses, composed as memory.js prjAgentsModel composes it — the
    // legacy picker and the custom field included (agentsPanel draws the
    // picker in Pro only).
    const rest = [];
    M.needsItems(d, { ...o, rest });
    const files = M.instructionFiles(d);
    screen('Agents’ brain · Agent harnesses · ' + mode + ' · ' + name, () => P.renderProjectsPage({ pro, tab: 'agents', title: 'p', sentence: 's', needs: 0,
      panelHtml: P.agentsPanel({ pro, machineWord: 'Mac', state: 'ok', table: M.stepsTableModel(d, o), grid: M.harnessGrid(d, o),
        files: files.map((f) => ({ name: f.name, kind: f.kind, word: f.word })), filesNeed: files.some((f) => f.kind === 'needs-you'),
        skills: pro ? M.skillsFolders(d) : [], travel: (d.tools || []).length ? M.NOT_TRAVEL_NOTICE : null,
        notices: rest.map((n) => ({ ...n, tone: 'info' })), checkedWords: 'checked just now',
        pickerHtml: renderListboxHtml(SS.setupToolPickerCfg(d, false)),
        customHtml: SS.customField({ customOpen: false, customDraft: '', customError: null }) }) }), pro);
    screen('Agents’ brain · What they read · ' + mode + ' · ' + name, () => P.renderProjectsPage({ pro, tab: 'kit', title: 'p', sentence: 's', needs: 0,
      panelHtml: RP.whatTheyReadHtml({ picture: RM.pictureModel({ ss: SS_READ, pro }),
        rows: RM.rowsModel({ read: { ok: true, project: 'p', domain: 'work', readonly: false, brief: { present: true, text: '# p\n', bytes: 12 },
          foundations: { budgetBytes: 204800, totalBytes: 0, documents: [] }, knowledgeDomains: ['work'] }, ss: SS_READ, pro }) }) }), pro);
  }
}

// v4.19.0 (package U2): the Tasks tab with several people, and the drawers a press in it opens (pictures 05 to 08c, 12b, 12c).
{
  const TT = await import('../src/public/next/views/projects/tasks.js');
  const TM = await import('../src/public/next/views/projects/team.js');
  const { drawerContent, drawerMarkup } = await import('../src/public/next/shared/drawer.js');
  const { teamTasks, heldAnswer } = await import('./fixtures/team-v419/tasks.mjs');
  for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    for (const [name, o] of [['Ana', { viewer: 'ana', t9: 'accepted' }], ['Ana, a held change', { viewer: 'ana', t9: 'accepted', held: true, waiting: true }], ['Ben, asked', { viewer: 'ben', plan: true }], ['Ben, accepted', { viewer: 'ben', t9: 'accepted' }]]) {
      const m = TT.tasksModel(teamTasks(o), { domain: 'code', project: 'ticket-search', pro });
      screen('Agents’ brain · Tasks with people · ' + name + ' · ' + mode, () => P.renderProjectsPage({ pro, tab: 'now', tasksOn: true, title: 'ticket-search', sentence: m.sentence, needs: m.needs.length, panelHtml: P.nowPanel({ pro, hasSave: true, notices: [], needs: [], every: { line: 'x' }, tasks: m }) }), pro);
      const dr = (n, parts) => parts && screen('Drawer · ' + n + ' · ' + name + ' · ' + mode, () => drawerMarkup(drawerContent({ ...parts, brain: 'agents' })), pro);
      dr('asked', TM.offerDrawerParts(m.team, 'build:T-009', { seenAll: true }, { pro }));
      dr('who plans', TM.planDrawerParts(m.team, {}, { pro }));
      dr('a change', o.held ? TM.heldDrawerParts(m.team, '200-1a2b3c4d', { held: heldAnswer() }, { pro }) : null);
      dr('task', TT.taskDrawerParts(m, 'T-009', { pro, resp: teamTasks(o) }));
    }
  }
}

// v4.21.1 (P9): ONE way to the whole plan per layout: Pro's "SPEC.md · version N" on the page, Simple's button in the goal's drawer.
{
  const TT = await import('../src/public/next/views/projects/tasks.js');
  const PV = await import('../src/public/next/views/projects/plan-view.js');
  const { drawerContent, drawerMarkup } = await import('../src/public/next/shared/drawer.js');
  const { soloAnswer, teamAnswer, NOW } = await import('./fixtures/panel-v420/world.mjs');
  for (const [name, r] of [['one person', soloAnswer('day')], ['many tasks', soloAnswer('many')], ['six people', teamAnswer()]]) for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    const m = TT.tasksModel(r, { now: NOW, domain: 'work', project: 'ticket-search' });
    const pageHtml = screen('Agents’ brain · Tasks · ' + name + ' · ' + mode, () => P.renderProjectsPage({ pro, tab: 'now', tasksOn: true, title: 'ticket-search', sentence: m.sentence, needs: m.needs.length, panelHtml: P.nowPanel({ pro, hasSave: true, notices: [], needs: [], every: { line: 'x' }, tasks: m, panel: { resp: r, now: NOW, held: {} } }) }), pro);
    const b = TT.planDrawerBody(m, { now: NOW });
    const drawer = screen('Drawer · the goal · ' + name + ' · ' + mode, () => drawerMarkup(drawerContent({ ...b, kicker: 'plan', brain: 'agents', footer: { end: PV.wholePlanBtn(m.spec, pro) } })), pro);
    const onPage = (pageHtml.match(/data-kit-row-open="spec"/g) || []).length; const inDrawer = (drawer.match(/data-prj-act="plan-read"/g) || []).length;
    ok(onPage === (pro ? 1 : 0) && inDrawer === (pro ? 0 : 1), 'one way to the whole plan: ' + name + ' · ' + mode, { onPage, inDrawer });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 the Setup panel — every section open in turn (Simple and Pro)');
{
  const SS = await import('./test-helpers/setup-screen.mjs');
  const dir = path.join(ROOT, 'scripts/fixtures/setup-api');
  const files = [...readdirSync(path.join(dir, 'v2')).filter((f) => /^overview-.*\.json$/.test(f)).sort().map((f) => 'v2/' + f)];
  for (const f of files) {
    const OV = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    for (const pro of [false, true]) {
      // v4.22.0: every layer's page, narrow (Back + its body) and wide (beside the blocks).
      for (const at of SS.PLACES) for (const wide of [false, true]) screen('Setup · ' + f + ' · ' + at + ' · ' + (wide ? 'wide' : 'narrow') + ' · ' + (pro ? 'Pro' : 'Simple'), () => SS.setupScreen(clone(OV), { at, pro, wide, rest: true }), pro);
    }
  }
  // v4.17.0 (F): a flow on screen — Connect's step 1 (its ONE md primary, Continue).
  const CF = await import('../src/public/next/views/setup/flows/connect.js');
  const OV2 = JSON.parse(readFileSync(path.join(dir, 'v2/overview-macmini.json'), 'utf8'));
  for (const pro of [false, true]) {
    const st = Object.assign(CF.flow.init({ args: {}, flow: 'connect' }), { harnesses: JSON.parse(readFileSync(path.join(dir, 'harnesses.json'), 'utf8')).harnesses });
    screen('Setup · Connect step 1 · ' + (pro ? 'Pro' : 'Simple'), '<div class="su-panel">' + LVL.crumbHtml('Connect your AI agent') + SP.sectionPageHtml('connect', 'flow', SP.stepFrame('connect', CF.flow.html(st, { pro }))) + '</div>', pro);
  }
}

// v4.19.0 (package U1): Work with other people and Join a Team project. Every step of both is pressed in test-setup-team.js (with
// the same check on each screen); here their controls take part in the app-wide one-label-one-type rule (G2) and the one primary (G7).
{
  const { flow: team } = await import('../src/public/next/views/setup/flows/team.js');
  const { flow: join } = await import('../src/public/next/views/setup/flows/team-join.js');
  const base = { ...team.init({ args: { domain: 'code', project: 'ticket-search' } }), planner: { agent: 'codex/mac-1', name: 'Codex · Mac mini' }, agents: [{ agent: 'codex/mac-1', name: 'Codex · Mac mini' }] };
  const opts = { ok: true, brains: [{ id: 'b1', label: 'Platform team', repo: 'acme-demo/search-team', canWrite: true }], sees: { name: 'Ana Kos', computer: 'MacBook Pro' }, version: 0 };
  const off = { data: { ok: true, on: false, state: 'none' }, opts, name: 'Ana Kos', known: true };
  const person = (id, name, x) => ({ person: id, name, asOf: new Date(Date.now() - 840000).toISOString(), confirmation: 'confirmed', state: 'joined', here: false, owner: false, agents: [], ...x });
  const teamOn = { owner: 'Ana Kos', you: 'Ana Kos', youAreOwner: true, brain: { id: 'b1', label: 'Platform team' }, people: [person(100, 'Ana Kos', { here: true, owner: true }), person(200, 'Ben Ito'), person(300, 'Cara Lund')], unconfirmed: [], planner: { name: 'Ana Kos', here: true }, plannerOffer: null, noticeItems: [], connection: { state: 'stopped', reason: 'team-token-refused' } };
  const on = { data: { ok: true, on: true, state: 'active', version: 3, shareHandoffs: true, repo: 'acme-demo/search-team', team: teamOn }, connection: 'b1' };
  const place = { repo: 'acme-demo/search-team', owner: 'acme-demo', name: 'search-team', ownerKind: 'organization' };
  const inv = { invitation: { message: 'm', repo: place.repo }, place };
  const J = { ...join.init({}), place };
  const found = { ok: true, connected: 'b1', project: { name: 'ticket-search' }, brain: { label: 'Platform team', repo: place.repo }, domains: ['work'], domain: 'work' };
  const asked = { ...on, data: { ...on.data, team: { ...teamOn, youAreOwner: false, connection: null, plannerOffer: { person: 100, name: 'Ana Kos', number: 3, toYou: true, declined: false } } } };
  const sent = { sentAt: new Date().toISOString(), files: [{ kind: 'member', path: 'member.json', text: JSON.stringify({ name: 'Ana Kos', computer: { id: '9256112a', name: 'MacBook Pro' } }) }] };
  for (const [name, flow, st] of [['join, what you share', join, { ...J, code: 'x', step: 3, found, domain: 'work', login: 'ben-demo' }], ['asked to plan', team, { ...base, ...asked }], ['what the team sees', team, { ...base, ...on, page: 'sent', sent }], ['start, one step', team, { ...base, ...off, who: 'b1' }], ['start, new people', team, { ...base, ...off, who: 'new' }], ['GitHub token', team, { ...base, ...off, who: 'new', step: 2, place }],
    ['started', team, { ...base, ...off, started: true, runId: 'r', ...inv }], ['started, new people', team, { ...base, ...off, started: true, newPeople: true, runId: 'r', ...inv }], ['how it stands, stopped', team, { ...base, ...on }],
    ['who plans', team, { ...base, ...on, page: 'planner', agent: 'person:200' }], ['remove', team, { ...base, ...on, page: 'remove', person: { id: 300, name: 'Cara Lund', label: 'Cara' }, open: ['T-007', 'T-008'] }], ['leave', team, { ...base, ...on, page: 'leave', open: ['T-009'] }], ['stop', team, { ...base, ...on, page: 'stop' }],
    ['join, invitation', join, J], ['join, no access', join, { ...J, step: 2, blocked: { reason: 'no-access', login: 'ben-demo' } }]]) {
    for (const pro of [false, true]) screen('Setup · Team project · ' + name + ' · ' + (pro ? 'Pro' : 'Simple'), () => '<div class="su-panel">' + LVL.crumbHtml(flow.titleOf ? flow.titleOf(st) : flow.title) + '<div class="su-flow">' + flow.html(st, { pro, overview: null }) + '</div></div>', pro);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2b v4.17.1 the Setup panel\'s two levels (A31) — level 1 and every line\'s card — and the wide form (v4.20.0), Simple and Pro');
{
  const LF = await import('../src/public/next/views/setup/left.js');
  const LV = await import('../src/public/next/views/setup/level.js');
  const TR = await import('../src/public/next/views/setup/tree.js');
  const WD = await import('../src/public/next/views/setup/wide.js');
  const IT0 = await import('../src/public/next/views/setup/items.js');
  const MB = await import('./fixtures/setup-left/macbook.mjs');
  const dir = path.join(ROOT, 'scripts/fixtures/setup-api');
  const states = readdirSync(path.join(dir, 'v2')).filter((f) => /^overview-.*\.json$/.test(f)).sort()
    .map((f) => [f, JSON.parse(readFileSync(path.join(dir, 'v2', f), 'utf8')), null]);
  states.push(['MacBook (pictures 01b–07a)', MB.macOverview(), MB.macPlan()]);
  for (const [name, OV, plan] of states) {
    const m = LF.leftModel(clone(OV), { plan, settled: new Set(), commit: null });
    if (!m.known) continue;
    for (const pro of [false, true]) {
      const next = LF.nextCard(m, { seen: [] });
      screen('Setup L1 · ' + name + ' · ' + (pro ? 'Pro' : 'Simple'), '<div class="su-panel">' + LV.levelHead(m, {}) + LV.levelOneHtml({ done: [{ id: 'd1', text: 'OpenCode connected', kind: 'ready', runIds: ['20261213T101010Z-abcdef'] }], recent: true,
        card: next ? LV.cardHtml(next, { id: 'su-card' }) : WD.nothingHtml(), rest: LF.restWords(m, next), tree: TR.treeHtml(m, { row: 'left', kid: null }, { left: false }) }) + '</div>', pro);
      screen('Setup wide · ' + name + ' · What is left · ' + (pro ? 'Pro' : 'Simple'), WD.widePanelHtml(m, { pro, tree: TR.treeHtml(m, { row: 'left', kid: null }, {}), title: 'What is left', hideTitle: true, row: 'left', door: '', done: [], bodyHtml: WD.leftHtml(m, { pro, done: [], runs: [{ runId: '20261213T101010Z-abcdef', kind: 'apply', items: [{ outcome: 'written', words: { simple: 'CLAUDE.md written' } }] }] }) }), pro);
      for (const line of m.projects.concat(m.agents)) {
        const item = m.items.find((i) => i.key === line.key) || null;
        // v4.20.0: the same branch in the wide form, beside the tree.
        const rows = [['folder', 'Project folder set'], ['file:CLAUDE.md', 'Curator section up to date'], ['harness:codex', 'Codex · Can continue'], ['mcp', 'Connected · settings entry'], ['skills', 'Up to date']].map(([id, w]) => ({ id, state: 'ready', words: { simple: w, pro: w }, route: null, act: null }));
        const dm = IT0.drillModel({ ok: true, id: line.key, kind: line.kind, title: line.title, rows: rows.filter((r) => (line.kind === 'project') === /^(folder|file|harness)/.test(r.id)), actions: [] }, { pro });
        const at = { row: line.key, kid: null };
        screen('Setup wide · ' + name + ' · ' + line.key + ' · ' + (pro ? 'Pro' : 'Simple'), WD.widePanelHtml(m, { pro, tree: TR.treeHtml(m, at, {}), title: line.title, row: line.key, door: WD.doorWords(line.key), done: [], bodyHtml: (line.kind === 'project' ? WD.projectHtml : WD.agentHtml)(line, item, { pro, dm, optional: [], settling: false }) }), pro);
        screen('Setup L2 · ' + name + ' · ' + line.key + ' · ' + (pro ? 'Pro' : 'Simple'), '<div class="su-panel">' + LV.levelHead(m, {}) + LV.crumbHtml(line.title) + (line.kind === 'project' ? WD.projectHtml : WD.agentHtml)(line, item, { pro, dm, optional: [], settling: false }) + '</div>', pro);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2c Setup’s item pages, the instruction files’ routes, the Agent harnesses page (v4.19.0)');
{
  const IT = await import('../src/public/next/views/setup/items.js');
  const LAY = await import('../src/public/next/views/setup/layers.js');
  const WD2 = await import('../src/public/next/views/setup/wide.js');
  const RT = await import('../src/public/next/shared/route.js');
  const RTM = await import('../src/public/next/shared/route-mark.js');
  const AH = await import('../src/public/next/views/projects/agents-here.js');
  const LF = await import('../src/public/next/views/setup/left.js');
  const dir = path.join(ROOT, 'scripts/fixtures/setup-api/v2');
  const OV = JSON.parse(readFileSync(path.join(dir, 'overview-pro.json'), 'utf8'));
  const AGE = /\b(?:just now|\d+ [a-z]+ ago)\b/g;
  for (const f of readdirSync(dir).filter((x) => /^item-(project|harness|backup).*\.json$/.test(x)).sort()) {
    const ans = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    for (const pro of [false, true]) {
      const drill = IT.drillModel(clone(ans), { pro });
      const name = 'Setup · ' + f + ' · ' + (pro ? 'Pro' : 'Simple');
      const line = { key: ans.id, kind: ans.kind === 'project' ? 'project' : 'agent', harness: ans.id.slice(8), title: drill.title, word: 'Ready', markKind: 'ready' };
      const github = OV.sections.find((x) => x.id === 'github') || {};
      screen(name, () => '<div class="su-panel">' + (ans.kind === 'backup' ? LAY.githubHtml(clone(OV), { ans, rows: github.rows || [], pro }) : (ans.kind === 'project' ? WD2.projectHtml : WD2.agentHtml)(line, null, { pro, dm: drill, optional: [] })) + '</div>', pro);
      // One time per row (a row about OTHER computers says each one's own "as of").
      const from = new Set(ans.rows.filter((r) => r.route && r.route.from).map((r) => r.id));
      const twice = drill.rows.filter((r) => r.id !== 'computers' && !from.has(r.id)).map((r) => [r.title, r.sub, r.route ? (pro ? r.route.words.pro : r.route.words.simple) : ''].join(' · ')).filter((t) => (t.match(AGE) || []).length > 1);
      ok(twice.length === 0, name + ' — one time per row', twice);
    }
  }
  const at = new Date(Date.now() - 7200e3).toISOString();
  for (const pro of [false, true]) {
    const marks = RT.GIT_STATES.map((state) => RTM.routeMarkHtml(RT.routeOf({}, { route: 'git', state, at, detail: { branch: 'main', commit: 'a1b2c3d', fetchedAt: at } }), { pro }))
      .concat(['backup', 'local', 'lane'].map((via) => RTM.routeMarkHtml(RT.routeOf({}, { route: 'curator', via, at }), { pro, compact: true })));
    ok(marks.every((m) => (m.match(AGE) || []).length <= 2 && m.length > 40), 'control: every route mark drew (' + marks.length + ')');
    screen('Route marks, every state · ' + (pro ? 'Pro' : 'Simple'), marks.join(''), pro);
    screen('Agent harnesses on this computer · ' + (pro ? 'Pro' : 'Simple'), () => AH.agentsHerePage(AH.agentsHereModel(LF.leftModel(clone(OV), {})), { pro }), pro);
  }
  // F15: the Claude app with no copy of its skills here reads "Not checked here", as on every other screen.
  const ov = clone(OV);
  ov.sections.find((s) => s.id === 'connect').items.find((i) => i.id === 'harness:claude-desktop').skills = 'not-checked';
  const tbl = AH.agentsHerePage(AH.agentsHereModel(LF.leftModel(ov, {})), { pro: true });
  ok(/Not checked here/.test(tbl) && !/can’t check here/i.test(tbl), 'F15: the Claude app’s skills, no copy here: “Not checked here”');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2d the Projects sidebar: each status that asks for something is one press (v4.19.0, F18)');
{
  const SB = await import('../src/public/next/shared/sidebar.js');
  const DR = await import('../src/public/next/views/projects/doors.js');
  const LF = await import('../src/public/next/views/setup/left.js');
  const { marker } = await import('../src/public/next/shared/status.js');
  const MB = await import('./fixtures/setup-left/macbook.mjs');
  const m = LF.leftModel(MB.macOverview(), { plan: MB.macPlan() });
  const rowsHtml = m.projects.map((l) => {
    const mark = marker(l.markKind, { word: l.word });
    const door = DR.statusDoor(l.domain, l.project, DR.projectRowState(l, null), mark);
    return SB.renderSidebarRow({ alias: 'mem', name: l.project, asideHtml: door, badgesHtml: door ? '' : mark, data: { 'mem-domain': l.domain, 'mem-project': l.project } });
  }).join('');
  for (const pro of [false, true]) screen('Agents’ brain · sidebar · ' + (pro ? 'Pro' : 'Simple'), SB.renderSidebarGroup({ eyebrow: 'Idle', alias: 'mem', rowsHtml }), pro);
  const asks = m.projects.filter((l) => l.counted || l.word === 'Folder not set').length;
  ok(asks > 4 && (rowsHtml.match(/cur-sb-fix/g) || []).length === asks && !/<button[^>]*>(?:(?!<\/button>).)*<button/s.test(rowsHtml), 'one press per project that asks for something (' + asks + '), none inside another');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Home and Backup (Simple and Pro)');
{
  const NOW = Date.now();
  const ago = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
  const DOMAINS = [
    { slug: 'early-computing', displayName: 'Early Computing', pageCount: 312, lastIngestDate: ago(48), health: { count: 9, choices: 3, free: 2, stale: false, scannedAt: ago(0.05) } },
    { slug: 'reading', displayName: 'Reading', pageCount: 141, lastIngestDate: ago(20), health: { count: 4, choices: 1, free: 1, stale: true, scannedAt: ago(30) } },
  ];
  const EST = { modelLabel: 'Flash Lite 3.5', costNote: 'priced', push: { pages: 23, usdLow: 0.02, usdHigh: 0.11 }, resolve: { usd: 0.0005 } };
  const TEAM = { enabled: true, connections: [{ id: 'c1', label: 'Lab Notes', local_domains: ['early-computing'], pending_pages: 23, has_admin_token: true, last_pull_at: ago(24), estimate: EST }] };
  const PROJECTS = [{ domain: 'projects', project: 'tidepool', lastWriteAt: ago(0.2), keptAt: ago(0.1), needs: ['Codex reads old instructions'], resumes: false }];
  const PRES = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/presence-v412/presence.json'), 'utf8'));
  const worlds = {
    'needs': { domains: DOMAINS, team: TEAM, projects: PROJECTS, now: NOW, sync: { configured: true, lastSync: ago(2), changesCount: 0, needsCount: 0 }, folder: '~/Curator' },
    'nothing needs you': { domains: [], now: NOW, sync: { configured: true, lastSync: ago(2), changesCount: 0, needsCount: 0 }, folder: '~/Curator' },
    // Backup has changes waiting AND a need Back up now answers (audit §2: Back up now ×3 on Home).
    'backup waiting': { domains: DOMAINS, projects: PROJECTS, now: NOW, presence: PRES, folder: '~/Curator',
      sync: { configured: true, lastSync: ago(100), changesCount: 14, needsCount: 1, needs: [{ id: 'stale-changes' }] } },
  };
  // v4.19.0: every need a Team project adds, at once, over a map with people and the one door (lane off).
  {
    const pg = (key, kind, title, label, target) => ({ key, kind, level: 'amber', title, detail: 'd ' + key, domain: 'projects', project: 'tidepool', fix: { kind: 'page', label, target: { view: 'projects', tab: 'now', domain: 'projects', project: 'tidepool', ...target } } });
    const presence = { ...clone(PRES), teams: [{ domain: 'projects', project: 'tidepool', brain: { id: 'c1', label: 'Lab Notes' }, repo: 'a/team', checkedAt: PRES.now }], people: [{ person: 200, name: 'Ben Ito', asOf: PRES.now, confirmation: 'confirmed', saves: [{ harnessId: 'codex', label: 'Codex', computer: 'ThinkPad', at: PRES.now, domain: 'projects', project: 'tidepool', role: null, task: null }] }] };
    worlds['a Team project'] = { domains: DOMAINS, team: TEAM, projects: PROJECTS, now: NOW, presence, folder: '~/Curator', sync: { configured: true, repoUrl: 'https://github.com/a/b', lastSync: ago(2), changesCount: 0, needsCount: 0 },
      taskNeeds: [pg('offer:build:x', 'offer', 'Ana Kos asks you to do T-009 Highlight', 'Read the task…', { task: 'T-009' }), pg('offer:plan:x', 'offer', 'Ana Kos asks you to plan the tasks', 'Answer…', { plan: true }),
        pg('held-back:x:1', 'held-back', 'Cara Lund changed something that belongs to Ben Ito', 'See what changed…', { held: '200-1a2b3c4d' }), pg('not-sent:x', 'not-sent', 'Project tidepool', 'Open Tasks…', { task: 'T-007' }),
        { key: 'team-stopped:x', kind: 'team-stopped', level: 'amber', title: 'Project tidepool', detail: 'stopped', domain: 'projects', project: 'tidepool', fix: { kind: 'door', label: 'Fix in Setup', target: { section: 'agents-brain', item: 'project:projects/tidepool', flow: 'team' } } }] };
  }
  for (const [w, DATA] of Object.entries(worlds)) {
    for (const pro of [false, true]) {
      // Composed as views/home.js modelOf composes it.
      const s = DATA.sync;
      screen('Home · ' + w + ' · ' + (pro ? 'Pro' : 'Simple'), () => homePageHtml({ pro, loading: false, needs: HM.homeNeeds(DATA),
        presence: DATA.presence ? HM.presenceModel(DATA.presence, { now: Date.parse(PRES.now) }) : HM.presenceModel(null),
        activity: DATA.presence ? HM.activityModel(DATA.presence, { now: Date.parse(PRES.now) }) : HM.activityModel(null),
        backupLink: HM.backupLinkModel(s),
        chip: HM.backupChip(s), setupChip: HM.setupChip ? HM.setupChip({ sections: [] }) : null,
        cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), map: MAPM.homeMap(DATA), folder: '~/Curator' }), pro);
    }
  }
  // v4.17.1 (A31): Home in three levels, from Setup's answer (the MacBook of the pictures).
  {
    const LF = await import('../src/public/next/views/setup/left.js');
    const MB = await import('./fixtures/setup-left/macbook.mjs');
    const left = LF.leftModel(MB.macOverview(), { plan: MB.macPlan() });
    const DATA = worlds.needs;
    for (const pro of [false, true]) {
      const levels = HM.homeLevels(HM.homeNeeds(DATA), left);
      screen('Home · three levels · ' + (pro ? 'Pro' : 'Simple'), () => homePageHtml({ pro, loading: false, needs: HM.homeNeeds(DATA), levels,
        presence: HM.presenceModel(null), activity: HM.activityModel(null), backupLink: HM.backupLinkModel(DATA.sync), chip: HM.backupChip(DATA.sync),
        cards: HM.homeCards(DATA), sentence: HM.homeSentence({ ...DATA, needsCount: levels.badge, red: levels.red }), map: MAPM.homeMap(DATA), folder: '~/Curator' }), pro);
    }
  }
  // Backup, composed as views/sync.js renderConfigured composes it (test-backup-page.js render()).
  const FXB = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/backup-v412/readings.json'), 'utf8'));
  const NOWB = Date.parse(FXB.now);
  const reads = {
    'backed up': { status: clone(FXB.statusSafe), overview: clone(FXB.overviewSafe), originals: clone(FXB.originals), computers: clone(FXB.computers) },
    'needs you': { status: clone(FXB.statusNeeds), overview: clone(FXB.overviewNeeds), originals: clone(FXB.originals), computers: clone(FXB.computers) },
  };
  for (const [w, r] of Object.entries(reads)) {
    for (const pro of [false, true]) {
      for (const tab of pro ? ['now', 'connection'] : ['now']) {
        const f = BM.backupFacts({ ...r, remote: null });
        const needs = BM.needItems(f);
        const place = BM.backUpNowPlace(f, needs);
        const glance = BP.glanceHtml(BM.glanceModel(f, NOWB));
        const needsHtml = BP.backupNeedsHtml(needs, false);
        const rowsHtml = BP.backupRowsHtml(BM.backupRows(f, NOWB));
        const panels = pro ? BP.backupNowPanel({ active: tab === 'now', glanceHtml: glance, needsHtml, rowsHtml })
          + BP.connectionPanel({ active: tab === 'connection', repo: f.repo, folder: f.folder, busy: false }) : '';
        // Only the active Pro panel is on screen (the others carry `hidden`).
        screen('Backup · ' + w + ' · ' + (pro ? 'Pro · ' + tab : 'Simple'), () => BP.backupPage({ pro, headline: BM.backupHeadline(f), statusMark: '', thisLineHtml: '',
          backUpHtml: BP.backUpNowButton(place, null, false), alertsHtml: '', glanceHtml: glance, needsHtml, rowsHtml,
          tabsHtml: pro ? tabs({ id: BM.SYNC_TABS_ID, label: 'Backup', items: BM.backupTabItems(f), active: tab, pro: true }) : '', panelsHtml: panels }), pro);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3b Settings, the Domain page and Team\'s brain (v4.17.0, package P2; Simple and Pro)');
{
  // Settings: the REAL module, mounted tab by tab, in a child process.
  const { execFileSync } = await import('node:child_process');
  let shots = [];
  try {
    shots = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'scripts/test-helpers/settings-screens.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  } catch (e) { ok(false, 'Settings — the screens rendered', e && e.message); }
  ok(shots.length >= 9, 'control: Settings rendered every tab in both modes (' + shots.length + ' screens)');
  for (const sh of shots) screen(sh.name, sh.html, sh.pro);

  // The Domain page: the REAL renderMain over the sandbox's world, every tab this mode draws and the Projects detail.
  const DS = await import('./test-helpers/domain-sandbox.js');
  const FOOT = await import('../src/public/next/views/domain/sidebar-foot.js');
  const worlds = { 'a domain': {}, 'a domain with a project': { projects: [{ project: 'exhibit-site', hasBrief: true, writtenAt: null }] },
    'a read-only copy': { readonly: true, slug: 'shared-cohort' } };
  let domainScreens = 0;
  for (const [w, over] of Object.entries(worlds)) {
    for (const pro of [false, true]) {
      const tabsOut = DS.renderTabs(over, pro);
      for (const [tab, html] of Object.entries(tabsOut)) {
        // The page on screen: its column, and the sidebar's foot (the one sidebar part with a control of its own).
        screen('Domain page · ' + w + ' · ' + tab + ' · ' + (pro ? 'Pro' : 'Simple'), html + FOOT.yourBrainSidebarFootHtml({}), pro);
        domainScreens++;
      }
    }
  }
  // v4.21.1 (P13): a computer with no domain: three equal ways to begin.
  for (const pro of [false, true]) screen('Domain page · no domain yet · ' + (pro ? 'Pro' : 'Simple'), DS.firstScreenHtml().html, pro);
  ok(domainScreens >= 12, 'control: the Domain page rendered its tabs and the Projects detail in both modes (' + domainScreens + ' screens)');

  // Team's brain: the REAL composition.
  const TS = await import('./test-helpers/team-sandbox.js');
  const teamWorlds = {
    'the list': { connections: [TS.LAB, TS.STAR, TS.BOOK], people: TS.PEOPLE_LAB },
    'Lab Notes open': { connections: [TS.LAB, TS.STAR, TS.BOOK], people: TS.PEOPLE_LAB, open: 'c-lab' },
    'a read-only copy open': { connections: [TS.LAB, TS.STAR, TS.BOOK], people: TS.PEOPLE_LAB, open: 'c-book' },
    'no Shared Brain yet': { connections: [] },
    // v4.19.0: two Team projects to join, one joined, and a project that reads it.
    'Team projects to join': { connections: [TS.LAB], people: TS.PEOPLE_LAB, open: 'c-lab', projects: { 'c-lab': { readers: ['notes'], found: [{ key: 'u100-7f3c9a21', name: 'ticket-search', owner: 'Ana Kos', joined: false }, { key: 'u100-00000002', name: 'docs-site', owner: 'Ana Kos', joined: false }, { key: 'u100-00000001', name: 'atlas', owner: 'Ana Kos', joined: true }] } } },
  };
  for (const [w, o] of Object.entries(teamWorlds)) {
    for (const pro of [false, true]) screen('Team\'s brain · ' + w + ' · ' + (pro ? 'Pro' : 'Simple'), () => TS.view({ ...o, pro }).html, pro);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 G7 — at most one md primary per screen');
{
  const over = primaries.filter(([, n]) => n > 1);
  ok(primaries.some(([, n]) => n === 1), 'control: G7 reads primaries (' + primaries.filter(([, n]) => n === 1).length + ' screens draw exactly one md primary)');
  ok(over.length === 0, 'every screen draws at most ONE md primary (' + primaries.length + ' screens)', over.map(([n, k]) => n + ' — ' + k).join('\n      '));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4b G2 — one TYPE of control per label, app-wide (Simple and Pro alike)');
{
  const typeHits = new Set();
  for (const [label, m] of [...kindsByLabel].sort()) {
    if (m.size <= 1) continue;
    const a = ALLOW_TYPES.find((x) => x.label === label);
    if (a) { typeHits.add(label); continue; }
    ok(false, '"' + label + '" is ONE type of control everywhere', [...m].map(([k, n]) => k + ' @ ' + n).join('\n      '));
  }
  ok(kindsByLabel.size > 30, 'control: G2 saw the labels of every rendered screen (' + kindsByLabel.size + ' labels)');
  for (const a of ALLOW_TYPES) {
    ok(typeHits.has(a.label), '[' + a.owner + '] still two types: "' + a.label + '"', 'Fixed: DELETE this entry from ALLOW_TYPES in scripts/test-one-control-per-action.js.');
  }
}

section('§4c no raw time on any screen (v4.19.0, F8)');
ok(rawTimes('<p>Last backup 2026-12-14T12:43:34.608Z</p>', true).length === 1 && rawTimes('<i title="x (2026-12-14T11:56Z)"></i>', false).length === 1 && rawTimes('<p data-detail="pro">2026-12-14T11:56Z</p>', false).length === 0, 'control: the reader finds one in text and in a tooltip');
ok(withRawTime.length === 0, 'no screen shows a raw timestamp (' + primaries.length + ' screens)', withRawTime.join('\n      '));

section('§5 the allow-list only shrinks');
for (const [i, a] of ALLOW.entries()) {
  ok(allowHits.get(i) > 0, '[' + a.owner + '] still fires: ' + String(a.key) + ' (' + a.finding.slice(0, 80) + '…)',
    'This known violation no longer appears on any screen. Its fix has landed: DELETE this entry from ALLOW in scripts/test-one-control-per-action.js.');
}
ok(ALLOW.concat(ALLOW_TYPES).every((a) => ['F', 'P1', 'P2', 'C2'].includes(a.owner) && /audit §/.test(a.finding)), 'every entry (G1 and G2) names its audit finding and the package that removes it');

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the checker, on hand-made screens (it must catch, and must not over-catch)');
{
  const B = (label, attrs = '', cls = 'btn btn-secondary kit-btn') => '<button type="button" class="' + cls + '" ' + attrs + '>' + label + '</button>';
  const keys = (h, pro = true) => screenFaults(h, { pro }).map((f) => f.key);
  ok(keys(B('Check again', 'data-setup-act="check"') + B('Check again', 'data-setup-act="check"')).includes('same-action:data-setup-act=check'), 'catches one action twice');
  ok(keys(B('Open', 'data-kit-row-open="harness:x"', 'a') + B('Codex', 'data-kit-row-open="harness:x"', 'b')).includes('same-action:data-kit-row-open=harness:x'), 'catches two doors to one drawer, whatever their labels');
  ok(keys(B('Connect an agent harness', 'data-prj-act="connect"') + '<button class="lb-btn btn btn-xs" role="combobox" data-lb-trigger="x">Connect an agent harness</button>').includes('same-label:connect an agent harness'), 'catches one label as two kinds of control');
  ok(keys(B('Back up now', 'data-hm-act="back-up-now"') + B('Back up now', 'data-hm-act="back-up-now" data-hm-key="backup:x"')).includes('same-label:back up now'), 'catches one action twice under two shapes of attributes (same label, not a list)');
  ok(keys(B('Connect…', 'data-tool="a"') + B('Connect…', 'data-tool="b"')).length === 0, 'a list (one label, one kind, different targets) is not a fault');
  ok(keys(B('Check again', 'data-setup-act="check"') + '<div data-detail="pro">' + B('Check again', 'data-setup-act="check"') + '</div>', false).length === 0, 'a Pro-only copy is not on a Simple screen');
  ok(keys(B('Check again', 'data-setup-act="check"') + '<div hidden>' + B('Check again', 'data-setup-act="check"') + '</div>').length === 0, 'a hidden panel is not on screen');
  ok(keys('<button role="tab" data-kit-tab="a">A</button><button class="tx-vh-info" data-tx-info="i">i</button><button class="tx-vh-info" data-tx-info="i">i</button>').length === 0, 'tabs and the ⓘ are not actions');
}

if (process.env.G2_DUMP) for (const [l, m] of kindsByLabel) if (m.size > 1) console.log('  G2 ' + l + ' :: ' + [...m].map(([k, n]) => k + ' @ ' + n).join('  |  '));
if (faultsSeen.size) {
  console.log('\nNEW duplicate controls (not in the allow-list):');
  for (const [k, s] of faultsSeen) console.log('  ' + k + '  — on ' + s.length + ' screen(s), e.g. ' + s[0]);
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

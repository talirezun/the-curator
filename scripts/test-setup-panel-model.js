#!/usr/bin/env node
/**
 * test-setup-panel-model.js — OFFLINE. The Setup panel (the Setup release,
 * package S4; contract §1–§2, pictures s1–s6), v4.17.0 (package F): re-pointed to the v2 fixtures (scripts/fixtures/setup-api/v2/); built against S2's FROZEN
 * answers (scripts/fixtures/setup-api/*.json).
 *
 *   §1 ONE COUNT: the panel head, the rail's ring and caption and Home's chip
 *      read the SAME two server fields (setupFigure); the view never counts.
 *   §2 sections by need: shown first, ready ones folded into one line, the
 *      rest under "More, when you need it"; one section open (the server's next).
 *   §3 statuses map to the server's checks: every section/item state becomes a
 *      closed marker word; `waiting` is drawn `off` with its words; Orchestrate
 *      says "Coming next"; Connect says "Connected".
 *   §4 first run (O8): Setup opens by itself only for a NEW person.
 *   §5 Connect: the picker, the preview's facts (writes, refusals, backup,
 *      restart, repository lines), the checklist (proven = rows 1–2), the poll.
 *   §6 NEVER PRO-ONLY: the panel rendered in Simple and in Pro for every step,
 *      through the project's own guard (proGuardFaults, parityFaults,
 *      pageParityFaults); each protected line is in the Simple render.
 *   §7 the rail's figures: "99+" above 99; the rail name says the exact figure.
 *   §8 the three new marker words are on the closed lists (status.js).
 *   §9 the words are the glossary's (no retired word on any render).
 *   §14–§21 v4.15.1, the cold-gate usability round (UX1): the API key's
 *      owner, bill and source; the Connect head follows its rows and the
 *      changed / put-back counts agree or say why; Pro is a free view; the
 *      Claude app's skills download and destination; every harness found
 *      here; first-use glosses; "To do" in Setup and the count's why; radios,
 *      no numbers, one Close.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/public/next/views/setup/model.js';
import { panelHtml as rawPanelHtml, homeChipHtml } from '../src/public/next/views/setup/page.js';
import * as CF from '../src/public/next/views/setup/flows/connect.js';

// v4.17.0 (package F): the Connect steps are a FLOW (views/setup/flows/connect.js)
// drawn inside the Connect section; `connect: {...}` below is that flow's state.
function panelHtml(ov, ui) {
  const u = Object.assign({}, ui || {});
  if (u.connect) {
    const c = Object.assign(CF.flow.init({ args: {} }), u.connect);
    if (c.harnesses === null || c.harnesses === undefined) c.harnesses = [];
    u.view = { section: 'connect', kind: 'flow', flow: 'connect', flowHtml: CF.flow.html(c, { pro: !!u.pro }) };
    u.connectHead = CF.connectHead(c, !!u.pro);
    delete u.connect;
  }
  return rawPanelHtml(ov, u);
}
import { marker, MARKER_WORDS } from '../src/public/next/shared/status.js';
import { RETIRED_WORDS } from '../src/public/next/shared/words.js';
import { proGuardFaults, parityFaults, pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = path.join(ROOT, 'scripts', 'fixtures', 'setup-api');
const fx = (n) => JSON.parse(readFileSync(path.join(FX, n + '.json'), 'utf8'));

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); }
}
const section = (t) => console.log('\n' + t);
const visible = (html) => textOf(parseHtml(html), { skipPro: true }).replace(/\s+/g, ' ');

const OV = JSON.parse(readFileSync(path.join(FX, 'v2', 'overview-macmini.json'), 'utf8')); // v4.17.0: the v2 overview (per computer)
const HARN = fx('harnesses').harnesses;
const PLAN_BUILD = fx('plan-codex-build');
const PLAN_UNVER = fx('plan-unverified-location');
const PLAN_NONE = fx('plan-nothing-to-do');
const APPLY = fx('apply-codex-build');
const CL_BUILD = fx('checklist-build');
const CL_WAIT = fx('checklist-waiting');
const UNDO_PLAN = fx('undo-plan');
const UNDO_RES = fx('undo-result');

// v4.17.0 (package F): the v2 overview, per computer (scripts/fixtures/setup-api/v2/).
const FIRST = JSON.parse(readFileSync(path.join(FX, 'v2', 'overview-first-run.json'), 'utf8'));

// ═════════════════════════════════════════════════════════════════════════
section('§1 ONE COUNT — the head and the rail read the same two server fields');
{
  const f = M.setupFigure(OV);
  ok(f.known && f.ready === OV.ready && f.counted === OV.counted, 'the figure IS the server\'s {ready, counted} (' + f.ready + '/' + f.counted + ')');
  ok(f.need === true, 'a counted main section needs the person → the rail\'s ◆');
  const head = M.headTitle(f);
  ok(head === 'Setup · 4 of 5 ready', 'the head says "Setup · 4 of 5 ready"', head);
  ok(M.railCaption(f) === '4/5', 'the rail caption says "4/5"');
  ok(M.railName(f) === 'Setup on Mac mini — 4 of 5 ready, something needs you', 'S1: the rail\'s name says the computer and the figure', M.railName(f));
  const html = panelHtml(OV, {});
  ok(html.includes('>' + head + '<'), 'the rendered panel head says it');
  ok(M.homeChip(OV) === null && homeChipHtml(M.homeChip(OV)) === '', 'storyboard: NO Home Setup chip (a not-ready section is a Home Needs-you row, setupNeed)');
  const ov2 = { ...OV, ready: 3, counted: 5 };
  ok(M.headTitle(M.setupFigure(ov2)) === 'Setup · 3 of 5 ready' && M.railCaption(M.setupFigure(ov2)) === '3/5', 'changing only the server\'s fields changes head and rail alike');
  ok(!M.setupFigure(null).known && M.railCaption(M.setupFigure(null)) === '', 'no reading → no figure (never a guessed 0)');
  ok(M.setupFigure({ ok: false }).known === false, 'a failed reading is not a figure');
  const need = M.setupNeed(OV);
  ok(need && need.section === OV.next.section && /needs you on Mac mini/.test(need.title), 'setupNeed: the Home row names the server\'s next section and this computer', JSON.stringify(need));
  const n0 = M.setupNeed(FIRST);
  ok(n0 && n0.title === 'The Curator is not set up yet on this computer' && n0.sub === 'Start with an API key.', 's05b: a fresh install\'s Home row (an unnamed computer is "this computer", A26)', JSON.stringify(n0));
  ok(M.setupNeed({ ...OV, ready: 5, counted: 5 }) === null, 'every counted section ready → no Home row');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 every section a full row, by place; one open');
{
  const m = M.panelModel(OV, {});
  ok(m.main.map((s) => s.id).join() === 'get-started,your-brain,connect,agents-brain,backup', 'S3: every main section, ready or not, in the server\'s order', m.main.map((s) => s.id).join());
  ok(m.more.map((s) => s.id).join() === 'team,messaging,orchestrate,github', 'place "more" → "More, when you need it" (GitHub access is always a branch, v4.20.0)');
  ok(m.open === 'agents-brain', 'the server\'s next section opens by itself');
  ok(m.dots.length === OV.counted && m.dots.join() === 'ready,ready,ready,needs-you,ready', 'one dot per counted section, in order', m.dots.join());
  ok(m.next === 'Next: exhibit-site needs you', 's02: the head names the next item', m.next);
  ok(m.here.on === 'On Mac mini', 'S1: "On Mac mini"');
  ok(M.panelModel(OV, { open: 'team' }).open === 'team', 'the person\'s choice wins');
  ok(M.panelModel(OV, { open: false }).open === null, 'a closed choice leaves every section closed');
  ok(M.panelModel({ ...OV, ready: 5, counted: 5, sections: OV.sections.map((s) => ({ ...s, state: s.counted ? 'ready' : s.state })) }, {}).next === 'Everything is set up on this computer.', 's04b/s05: every counted section ready');
  const html = panelHtml(OV, {});
  ok((html.match(/aria-expanded="true"/g) || []).length === 1, 'exactly one section head says aria-expanded="true"');
  ok((html.match(/btn-primary/g) || []).length <= 1, 'at most one primary in the panel');
  ok(/More, when you need it/.test(html) && /Close Setup/.test(html), 'the "More" group and Close Setup are drawn');
  ok(!/role="dialog"|aria-modal/.test(html), 'non-modal: no dialog role, no aria-modal');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 one word per state (owner, storyboard): "Needs you"; "Not yet" before anything started');
{
  const words = (s) => M.sectionMarker(s);
  ok(words({ id: 'connect', state: 'ready' }).word === 'Done', 'a ready section → "Done" (Connect too, s02)');
  ok(words({ id: 'orchestrate', state: 'coming' }).word === 'Coming next', 'Orchestrate → "Coming next"');
  ok(words({ id: 'team', state: 'off' }).word === 'Not yet', 'not started → "Not yet"');
  ok(words({ id: 'x', state: 'needs-you', items: [{ id: 'project:a/b', state: 'needs-you' }] }).word === 'Needs you', 'needs-you with something started → ◆ "Needs you"');
  ok(words({ id: 'x', state: 'needs-you', items: [] }).word === 'Not yet', 'needs-you with nothing started (a fresh install) → "Not yet"; the head says "Next: …"');
  ok(words({ id: 'x', state: 'checking' }).kind === 'working', 'checking → the working mark, never a guessed ready');
  for (const s of OV.sections.concat(FIRST.sections)) {
    const mk = M.sectionMarker(s);
    let threw = null;
    try { marker(mk.kind, { word: mk.word }); } catch (e) { threw = e.message; }
    ok(!threw, s.id + ': "' + mk.word + '" is a word of the closed list', threw);
  }
  ok(!/To do/.test(panelHtml(OV, {})) && !/To do/.test(panelHtml(FIRST, {})), '"To do" is dropped from Setup');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 first run (O8): opens by itself only for a new person');
{
  ok(M.shouldAutoOpen({ overview: FIRST }) === true, 'no domain, nothing connected, never dismissed → opens');
  ok(M.shouldAutoOpen({ overview: FIRST, dismissed: true }) === false, 'Setup dismissed → never by itself');
  ok(M.shouldAutoOpen({ overview: FIRST, legacyDismissed: true }) === false, 'the old first-run panel dismissed → never by itself');
  ok(M.shouldAutoOpen({ overview: OV }) === false, 'an existing person (a domain, a harness connected) → never an open');
  const conn = JSON.parse(JSON.stringify(FIRST)); conn.sections.find((s) => s.id === 'connect').state = 'ready';
  ok(M.shouldAutoOpen({ overview: conn }) === false, 'any harness connected → never by itself');
  ok(M.shouldAutoOpen({ overview: null }) === false && M.shouldAutoOpen({ overview: { ok: false } }) === false, 'no reading → no automatic open');
  const m = M.panelModel(FIRST, {});
  ok(m.title === 'Setup · 0 of 4 ready' && m.open === 'get-started', 'S2: a first run reads 0 of 4 and opens Get started', m.title);
  const html = panelHtml(FIRST, {});
  ok(/Add an API key/.test(html) && /Only using agents\? You don’t need an API key\./.test(html), 'Get started offers the key and the agents-only door (O15)');
  const ag = panelHtml({ ...FIRST, agentsOnly: true }, {});
  ok(/Agents only: no API key needed\./.test(ag), 'agents only: the choice is said');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 Connect: picker, preview, checklist, poll');
{
  const p = M.harnessPick(HARN, null);
  ok(p.found.map((h) => h.id).join() === 'codex,claude-desktop,cursor', 'found on this computer, running first', p.found.map((h) => h.id).join());
  ok(p.found.map((h) => h.word).join() === 'running now,installed,installed', 'found says running / installed (and "connected" only for a live connection, below)', p.found.map((h) => h.word).join());
  ok(p.chosen === 'codex' && p.found[0].word === 'running now', 'the running one is picked by default');
  ok(p.others.some((h) => h.id === 'custom') && p.others.some((h) => h.id === 'gemini-cli'), 'Others… holds the rest, "More" and your own');
  ok(M.connectFault({}) && M.connectFault({ harness: 'codex' }) && M.connectFault({ harness: 'codex', role: 'build' }) && !M.connectFault({ harness: 'codex', role: 'knowledge' }),
    'Continue says what is missing (harness, role, project)');
  ok(JSON.stringify(M.planBody({ harness: 'codex', role: 'build', domain: 'd', project: 'p' })) === JSON.stringify({ harness: 'codex', role: 'build', domain: 'd', project: 'p' }), 'the plan body is the route\'s allow-list');
  ok(!('domain' in M.planBody({ harness: 'codex', role: 'knowledge', domain: 'd', project: 'p' })), 'Knowledge sends no project');
  ok(Object.keys(M.planBody({ harness: 'codex', role: 'build', domain: 'd', project: 'p' })).every((k) => ['harness', 'role', 'domain', 'project'].includes(k)), 'never a path in the body');

  const pm = M.planModel(PLAN_BUILD, 'Codex', false);
  ok(pm.writes === 2 && pm.refused === 0 && pm.canConnect, 'build plan: 2 writes (both skills came with the first connect, v4.19.0 F24), connectable', pm);
  ok(/A copy of each file is kept first/.test(pm.backup) && /does not commit/.test(pm.repo), 'the backup and repository lines are there');
  ok(pm.rows.filter((r) => r.already).length === 3 && pm.rows.filter((r) => r.icon).length === 2, '"already there" is ✓, a change is a thing');
  const pu = M.planModel(PLAN_UNVER, 'Cursor', false);
  ok(pu.refused === 1 && !pu.canConnect && pu.rows[0].unseen === true && /setup prompt/.test(pu.rows[0].sub), 'an unverified location is refused, said, and handed to the setup prompt');
  const pn = M.planModel(PLAN_NONE, 'Codex', false);
  ok(!pn.canConnect && pn.writes === 0, 'nothing to do → no Connect press');
  ok(M.restartLine([{ harness: 'codex', words: 'Restart Codex' }], 'Codex', true) === 'Then restart Codex.', 'the restart line is the harness\'s own words');
  ok(M.restartLine(null, 'Codex', true) === 'Then quit and reopen Codex.' && M.restartLine(null, 'Codex', false) === '', 'the safe default only when its settings change');

  const cm = M.checklistModel(CL_BUILD, 'Codex', false);
  ok(cm.proven && cm.tryIt && /Ask Codex/.test(cm.tryIt.line), 'rows 1–2 ready → proven, Try it');
  ok(cm.rows.map((r) => r.title).join() === 'MCP server connection,Skills,Agent instructions,Brief,First handoff', 'the five rows, by their glossary names');
  ok(cm.rows[4].kind === 'off' && /first save/.test(cm.rows[4].sub), 'a waiting row is off with its words');
  const cw = M.checklistModel(CL_WAIT, 'Codex', false);
  ok(!cw.proven && !cw.tryIt && /Waiting for Codex/.test(cw.rows[0].sub), 'waiting for the restart: not proven, no Try it');
  ok(M.pollDelay(0, 1000) === 3000 && M.pollDelay(0, 121000) === 15000, 'poll every 3 s, 15 s after two minutes');
  const om = M.outcomeModel(APPLY, false);
  ok(om.kind === 'ready' && /Changed 2 things/.test(om.line) && om.changed === 2, 'the outcome says what changed', om.line);
  ok(M.outcomeModel(fx('error-busy'), false).kind === 'error', 'a refusal is an outcome');
  const um = M.undoModel(UNDO_PLAN, false);
  ok(um.canUndo && /Undo puts back 1 thing/.test(um.line), 'the undo preview');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 NEVER PRO-ONLY — every step in Simple and in Pro');
{
  const C = (o) => Object.assign({ step: 1, harnesses: HARN, harness: 'codex', role: 'build', domain: 'early-computing', project: 'exhibit-site',
    projects: [{ domain: 'early-computing', project: 'exhibit-site' }], folder: { name: 'exhibit-site', set: true }, label: 'Codex' }, o);
  const states = {
    first: [FIRST, {}],
    overview: [OV, {}],
    agents: [OV, { open: 'agents-brain' }],
    step1: [OV, { open: 'connect', connect: C({}) }],
    step1fault: [OV, { open: 'connect', connect: C({ fault: 'Choose the project first.' }) }],
    step2: [OV, { open: 'connect', connect: C({ step: 2, plan: PLAN_BUILD }) }],
    step2refused: [OV, { open: 'connect', connect: C({ step: 2, plan: PLAN_UNVER, label: 'Cursor' }) }],
    step2busy: [OV, { open: 'connect', connect: C({ step: 2, plan: PLAN_BUILD, applyError: fx('error-busy').words.simple }) }],
    step3: [OV, { open: 'connect', connect: C({ step: 3, outcome: APPLY, runId: 'r', checklist: CL_BUILD }) }],
    step3wait: [OV, { open: 'connect', connect: C({ step: 3, outcome: APPLY, runId: 'r', checklist: CL_WAIT }) }],
    undo: [OV, { open: 'connect', connect: C({ step: 3, runId: 'r', checklist: CL_BUILD, undo: { preview: UNDO_PLAN } }) }],
    undone: [OV, { open: 'connect', connect: C({ step: 3, checklist: CL_BUILD, undo: { result: UNDO_RES } }) }],
    unread: [null, {}],
  };
  const simpleTabs = {}, proTabs = {};
  for (const [k, [ov, ui]] of Object.entries(states)) {
    let s, p;
    try { s = panelHtml(ov, { ...ui, pro: false }); p = panelHtml(ov, { ...ui, pro: true }); } catch (e) { ok(false, k + ': renders in both layouts', e.message); continue; }
    simpleTabs[k] = s; proTabs[k] = p;
    const g = proGuardFaults(p);
    ok(g.length === 0, k + ': no Pro-only element hides a protected line', g);
    const par = parityFaults(p, s);
    ok(par.length === 0, k + ': every protected line of Pro is in Simple', par);
  }
  const page = pageParityFaults({ simpleTabs, proTabs, proOnly: [] });
  ok(page.length === 0, 'pageParityFaults over the whole panel: 0', page);
  // The lines that must never hide, by name, in SIMPLE.
  const s2 = visible(simpleTabs.step2);
  ok(/A copy of each file is kept first\. Undo puts them back, for 30 days\./.test(s2), 'Simple step 2: the backup/undo line');
  ok(/does not commit it/.test(s2), 'Simple step 2: the repository line');
  ok(/Connect Codex/.test(s2) && /Back/.test(s2) && /Connect it for me/.test(s2) && /Let my agent do it/.test(s2), 'Simple step 2: "Connect Codex", Back, and the two directions (A6)');
  ok(/has not checked where Cursor keeps this|setup prompt does/.test(visible(simpleTabs.step2refused)), 'Simple: the refusal is said, with its fallback');
  ok(/Another Setup change is running/.test(visible(simpleTabs.step2busy)), 'Simple: a busy refusal is said');
  ok(/Codex: changed 2 things/.test(visible(simpleTabs.step3)) && /Now you can ask Codex/.test(visible(simpleTabs.step3)), 'Simple step 3: the outcome (naming the harness) and "Now you can…"');
  ok(/Undo puts back 1 thing/.test(visible(simpleTabs.undo)), 'Simple: the undo preview');
  // Pro shows the paths, the added text and the command — and says nothing Simple hides.
  ok(/~\/\.codex\/config\.toml|my-curator entry/.test(proTabs.step2) && /my-curator setup --harness codex/.test(proTabs.step2), 'Pro step 2: paths and the command');
  ok(/id="su-dir-me"/.test(simpleTabs.step2) && /id="su-dir-agent"/.test(simpleTabs.step2) && /id="su-dir-agent"/.test(proTabs.step2), 'A6: the two directions side by side in Simple AND Pro (never a Pro-only fold)');
  // MUTATION SELF-CHECK: the guard can fail — a backup line hidden behind Pro is caught.
  const hidden = proTabs.step2.replace(/<p class="su-line su-backup-note" data-never-pro>/, '<p class="su-line su-backup-note" data-never-pro data-detail="pro">');
  ok(proGuardFaults(hidden).length > 0, 'control: a backup line made Pro-only is caught by the guard');
  const dropped = simpleTabs.step2.replace(/<p class="su-line su-restart-note[^]*?<\/p>|<p class="su-line su-backup-note[^]*?<\/p>/, '');
  ok(parityFaults(proTabs.step2, dropped).length > 0, 'control: a protected line missing from Simple is caught');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 the rail\'s figures');
{
  ok(M.puckFigure(39) === '39' && M.puckFigure(99) === '99' && M.puckFigure(100) === '99+' && M.puckFigure(1204) === '99+', 'the puck caps at "99+"');
  ok(M.puckFigure(0) === '' && M.puckFigure(null) === '', 'nothing at 0');
  const f = M.setupFigure(OV);
  ok(M.railName(f) === 'Setup on Mac mini — 4 of 5 ready, something needs you', 'the rail name says the computer, the exact figure and the need', M.railName(f));
  ok(M.railName(M.setupFigure({ ...OV, ready: 5, counted: 5, sections: [] })) === 'Setup on Mac mini — all 5 ready', 'all ready');
  ok(M.railName(M.setupFigure({ ...OV, computer: { name: 'This Mac', named: false } })).startsWith('Setup — '), 'A26: an unnamed computer is never called "This Mac"');
  ok(M.railName(M.setupFigure(null)) === 'Setup', 'unknown → "Setup"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 the three new marker words are on the closed lists');
{
  ok(MARKER_WORDS.ready.includes('Connected'), 'ready: "Connected"');
  ok(MARKER_WORDS.update.includes('Update available'), 'update: "Update available"');
  ok(MARKER_WORDS.off.includes('Coming next'), 'off: "Coming next"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 the glossary\'s words on every render');
{
  const renders = [panelHtml(FIRST, {}), panelHtml(OV, {}), panelHtml(OV, { open: 'connect', pro: true, connect: { step: 2, plan: PLAN_BUILD, harnesses: HARN, harness: 'codex', role: 'build', label: 'Codex' } })];
  const bad = [];
  for (const h of renders) {
    // "GitHub token" is the glossary's word (GitHub's own); a bare "token" stays retired.
    const t = visible(h).replace(/GitHub tokens?/g, '');
    for (const w of RETIRED_WORDS) {
      const re = new RegExp('(^|[^A-Za-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Za-z])');
      if (re.test(t)) bad.push(w);
    }
  }
  ok(bad.length === 0, 'no retired word on screen', [...new Set(bad)].join(', '));
  ok(!/Set it up for me/.test(renders.join('')), 'never "Set it up for me" (O1)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10 the first-launch decision reads config keys and ui-state only — never .env');
{
  // (a) The decision does not read the key at all: a key (wherever it came
  //     from) never makes a new person "existing".
  const keyed = JSON.parse(JSON.stringify(FIRST));
  keyed.sections[0].items[0].state = 'ready';
  ok(M.shouldAutoOpen({ overview: keyed }) === true, 'a key present does not suppress first run (new = no domain, nothing connected)');
  // (b) Nothing on the panel's side can reach .env.
  const files = ['model.js', 'page.js', 'wire.js'].map((f) => [f, readFileSync(path.join(ROOT, 'src/public/next/views/setup', f), 'utf8')]);
  for (const [f, src] of files) {
    const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    ok(!/process\.env|\.env\b|getEffectiveKey|geminiUsable|anthropicUsable|dotenv/.test(code), 'views/setup/' + f + ' reads no .env and no effective-key helper');
  }
  // (c) Behaviour, through the REAL overview route: a key in the ENVIRONMENT
  //     (what .env sets) and none in the config → the API key is still "needs
  //     you", and a person with no domain still gets Setup by itself.
  const { mkdtempSync, mkdirSync, rmSync } = await import('node:fs');
  const os = await import('node:os');
  const base = mkdtempSync(path.join(os.tmpdir(), 'curator-setup-env-'));
  const saved = {};
  const set = (k, v) => { saved[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  try {
    mkdirSync(path.join(base, 'domains'), { recursive: true }); mkdirSync(path.join(base, 'home'), { recursive: true }); mkdirSync(path.join(base, 'userdata'), { recursive: true });
    set('CURATOR_TEST_USER_DATA_DIR', path.join(base, 'userdata')); set('CURATOR_TEST_DOMAINS_DIR', path.join(base, 'domains'));
    set('CURATOR_TEST_INSTALL_HOME', path.join(base, 'home')); set('HOME', path.join(base, 'home'));
    set('GEMINI_API_KEY', 'AIza-test-only-env-key'); set('ANTHROPIC_API_KEY', 'sk-ant-test-only-env-key');
    const express = (await import('express')).default;
    const router = (await import('../src/routes/setup-connect.js')).default;
    const ovRouter = (await import('../src/routes/setup-overview.js')).default;
    const app = express(); app.use(express.json()); app.use('/api/setup/connect', ovRouter); app.use('/api/setup/connect', router);
    const srv = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
    try {
      const r = await fetch('http://127.0.0.1:' + srv.address().port + '/api/setup/connect/overview');
      const ov = await r.json();
      const key = ov.sections && ov.sections[0].items.find((i) => i.id === 'api-key');
      // v4.17.0 owner decision M8 (2026-12-13): a key in .env counts as SET for Get started (the app
      // uses it); the first-run trigger still never reads .env (shouldAutoOpen reads no key at all).
      ok(key && key.state === 'ready', '★ M8: a key only in the environment (.env) counts as set — an upgrading user gets no new ◆', key);
      ok(M.shouldAutoOpen({ overview: ov }) === true, 'and that person still gets Setup on first launch');
    } finally { srv.close(); }
    // §11 (in the same isolated world): POST /api/config/ui-state stores
    // `setup` through its own allow-list — never free JSON.
    const C = await import('../src/brain/config.js');
    ok(JSON.stringify(C.getSetupState()) === JSON.stringify({ dismissed: false, agentsOnly: false, messaging: null }), 'setup state: every key present, defaults first');
    let r = C.setSetupState({ dismissed: true, agentsOnly: true, messaging: 'copy' });
    ok(r.refused.length === 0 && r.setup.dismissed === true && r.setup.agentsOnly === true && r.setup.messaging === 'copy', 'the three choices are stored');
    r = C.setSetupState({ dismissed: 'yes', messaging: 'email', path: '/etc/passwd', nested: { a: 1 } });
    ok(r.refused.map((x) => x.field + ':' + x.reason).sort().join() === 'setup.dismissed:invalid_value,setup.messaging:invalid_value,setup.nested:unknown_field,setup.path:unknown_field',
      'a value off its list and an unknown key are refused by name', r.refused);
    ok(r.setup.dismissed === true && r.setup.messaging === 'copy', '…and nothing they named was written');
    ok(C.setSetupState(['x']).refused.length === 1 && C.setSetupState('x').refused.length === 1, 'an array or a string is not a patch');
    const raw = JSON.parse(readFileSync(path.join(base, 'userdata', '.curator-config.json'), 'utf8'));
    ok(JSON.stringify(Object.keys(raw.ui.setup).sort()) === JSON.stringify(['agentsOnly', 'dismissed', 'messaging']), 'on disk: exactly the three keys', raw.ui.setup);
    C.setUiState({ onboardingDismissed: '1' });
    ok(C.getSetupState().agentsOnly === true, 'a ui.* write keeps setup');
  } catch (e) { ok(false, 'the overview route answered', e && e.stack); }
  finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } rmSync(base, { recursive: true, force: true }); }
}

// ═════════════════════════════════════════════════════════════════════════
section('§12 carried over from the retired test-next-onboarding.js (re-pointed at Setup)');
// Its §1–§4 and §14 (the old step sets, doors and readDismissed) retired with
// views/onboarding.js; §4 and §10 above replace them. These are its pins that
// still mean something, now on the Setup panel.
{
  const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
  const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const app = strip(read('src/public/next/app.js'));
  const wire = strip(read('src/public/next/views/setup/wire.js'));
  const page = strip(read('src/public/next/views/setup/page.js'));
  const boot = (/\nfunction boot\(\) \{[\s\S]*?\n\}\n/.exec(app) || [''])[0];
  // its §6 — the boot hook cannot stop markBooted()
  ok(/try \{ initSetup\(\); \} catch/.test(boot) && !/await\s+initSetup/.test(boot) && !/async function boot/.test(app),
    '§6: boot() calls initSetup() un-awaited inside a one-line try/catch (markBooted() always runs)');
  ok(/export async function initSetup\(\)[\s\S]{0,120}try \{/.test(wire), '§6: initSetup() is async and its whole body is inside try/catch');
  ok(!/views\/onboarding\.js/.test(app) && !/maybeShowOnboarding/.test(app), 'the old panel is not imported or called anywhere in app.js');
  // its §5 — the panel never creates a domain
  ok(!/\/api\/domains'[^)]*method|method:\s*'POST'[^\n]*\/api\/domains/.test(wire) && !/\/api\/domains\b[^']*'\s*,\s*\{\s*method/.test(wire),
    '§5: no POST /api/domains (views/domains.js stays the one create path)');
  ok(/sendJson\('POST'/.test(wire) && /sendJson\('PUT'/.test(wire) && /sendJson\('DELETE'/.test(wire) && (read('src/public/next/views/setup/wire.js').match(/method: 'POST'/g) || []).length === 1,
    '§5: its writes go through ONE sender the flows use (api.post/put/del) and the ui-state choice — one more POST site, named');
  // its §7 — a REGION, not a dialog
  const html = read('src/public/next/index.html');
  ok(/<aside class="su-dock" id="setup-dock" role="region" aria-label="Setup" hidden><\/aside>/.test(html), '§7: index.html holds a labelled region, hidden until opened');
  ok(!/aria-modal|role="dialog"|trapTab|focus trap/.test(wire + page), '§7: no aria-modal, no dialog role, no focus trap in the panel');
  ok(/openSetup\(\{ focus: false \}\)/.test(wire), '§7: the automatic open never moves focus');
  // its §8 — the Settings re-open seam
  const settings = strip(read('src/public/next/views/settings.js'));
  // v4.17.0 (owner A8): Show Setup left Settings (the rail's Setup entry is one press away); Settings
  // opens Setup only for a door to the retired Agents tab, at Connect, and never closes it.
  ok(!/guideBtn|Show Setup/.test(settings) && /openSetupAt\(\{ section: landing\.setup \}\)/.test(settings) && !/closeSetup/.test(settings), '§8: Settings draws no Show Setup; it opens Setup only for a retired Agents door; it never closes it');
  // its §11 — the dock reserves the strip
  const shell = read('src/public/next/shell.css');
  ok(/body\.setup-docked \.main \{ padding-right: var\(--setup-dock-w\); \}/.test(shell) && /classList\.add\(DOCK_CLASS\)/.test(wire) && /classList\.remove\(DOCK_CLASS\)/.test(wire),
    '§11: open adds body.setup-docked, the shell reserves the strip, close removes it');
  // its §12 — a re-render never strands focus
  ok(/const hadFocus = [^\n]*d\.contains\(active\)/.test(wire) && /const keep = pending \|\| \(hadFocus && active\.id/.test(wire) && /focusFirstField\(true\)/.test(wire) && /getElementById\('su-title'\)/.test(wire), '§12: render() keeps focus on the same control, else the flow\'s first control (a control with no id, v4.17.0 gate), or the title — never <body> (behaviour: e2e-setup)');
  // its §13 — the re-check stops
  ok(/function closeSetup[\s\S]{0,600}stopFlow\(\);[\s\S]{0,600}stopOverviewPoll\(\);/.test(wire), '§13: closing stops the flow (its checklist poll) and the overview poll');
  ok(/if \(api\.hidden\(\)\) return;/.test(read('src/public/next/views/setup/flows/connect.js')), '§13: the checklist poll stops while the page is hidden');
}

// ═════════════════════════════════════════════════════════════════════════
section('§13 Agents\' brain: "Update available" is an optional update, never ◆ (O6, §5.3–5.4)');
{
  const PM = await import('../src/public/next/views/projects/model.js');
  const PP = await import('../src/public/next/views/projects/page.js');
  ok(Object.prototype.hasOwnProperty.call(PM.REASON_OF_KIND, 'block-update-ready') && PM.REASON_OF_KIND['block-update-ready'] === null, 'block-update-ready is mapped to NO reason word (it is not a need)');
  ok(PM.reasonWordOfItem({ kind: 'block-update-ready' }) === null, '…so no pick or cell draws ◆ for it');
  const fw = PM.fileWord({ present: true, hasBlock: true, current: false, updateReady: true });
  ok(fw.kind === 'update' && fw.word === 'Update available · still works', 'a known earlier block reads "Update available · still works" (update, P9), never "old" ◆', fw);
  ok(PM.fileWord({ present: true, hasBlock: true, current: false }).kind === 'needs-you', 'control: an unknown older block is still ◆ old');
  const body = M.planBody({ mode: 'update', domain: 'early-computing', project: 'exhibit-site', updateHarnesses: ['codex', 'claude-code'] });
  ok(JSON.stringify(body) === JSON.stringify({ harnesses: ['codex', 'claude-code'], role: 'build', domain: 'early-computing', project: 'exhibit-site', parts: ['instructions'] }), 'the update plans the instructions part only, for the project\'s harnesses');
  // v4.17.0: the update is the instructions flow (views/setup/flows/instructions.js), step 2.
  const IF = await import('../src/public/next/views/setup/flows/instructions.js');
  const ist = Object.assign(IF.flow.init({ args: { domain: 'early-computing', project: 'exhibit-site' } }), { loading: false, legacy: true, step: 2, plan: PLAN_BUILD });
  const up = IF.flow.html(ist, { pro: false });
  ok(/Add the section/.test(up) && /does not commit it/.test(up) && /A copy of each file is kept first/.test(up), 'its preview: one press, a copy kept first, and nothing is committed');
}

// ═════════════════════════════════════════════════════════════════════════
// v4.15.1 — the cold-gate usability round (UX1). One section per item.
// ═════════════════════════════════════════════════════════════════════════
const W = await import('../src/public/next/shared/words.js');
const PRO = await import('../src/public/next/shared/pro.js');
const BR = await import('../src/public/next/shared/brains.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const HMM = await import('../src/public/next/views/home/model.js');
const headOf = (html) => (/<h3 class="su-sec-hh"><button[^>]*data-su-id="connect"[^]*?<\/h3>/.exec(html) || [''])[0];
const noSvg = (h) => h.replace(/<svg[^]*?<\/svg>/g, '');

section('§14 UX1-1 the API key: whose, who bills, where to get one (Simple and Pro)');
{
  for (const pro of [false, true]) {
    const tag = pro ? 'Pro: ' : 'Simple: ';
    const shut = panelHtml(FIRST, { pro });
    const t = visible(shut);
    ok(t.includes(W.API_KEY_WHOSE) && /your own key from an AI provider/.test(t) && /bills you for what you use/.test(t), tag + 'Get started says whose key it is and that the provider bills per use', t.slice(0, 400));
    ok(/<button[^>]*id="su-key-where"[^>]*aria-expanded="false"[^>]*aria-controls="su-key-list"/.test(shut) && />Where to get one /.test(shut), tag + '"Where to get one ›" is a press (aria-expanded="false")');
    ok(/<ul class="su-key-list" id="su-key-list" hidden>/.test(shut), tag + '…its list is hidden until pressed');
    const open = panelHtml(FIRST, { pro, keyWhere: true });
    const hrefs = [...open.matchAll(/<a class="kit-link" href="([^"]+)" target="_blank" rel="noopener noreferrer"/g)].map((x) => x[1]);
    ok(hrefs.join() === W.API_KEY_PROVIDERS.map((x) => x.href).join() && hrefs.length === 3, tag + 'open: the three providers\' key pages, each an external link', hrefs);
    ok(/Google Gemini/.test(open) && /Anthropic/.test(open) && /OpenRouter/.test(open) && /id="su-key-where"[^>]*aria-expanded="true"/.test(open) && !/su-key-list" id="su-key-list" hidden/.test(open), tag + 'open: Gemini, Anthropic, OpenRouter shown');
    ok(/Only using agents\? You don’t need an API key\./.test(t), tag + 'the agents-only line stays');
  }
  ok(W.API_KEY_PROVIDERS.every((x) => /^https:\/\/[a-z.]+\//.test(x.href)), 'every key page is https');
  const ag = panelHtml({ ...FIRST, agentsOnly: true }, {});
  ok(!/su-key-where/.test(ag), 'agents only: no key, so no "Where to get one"');
  const keyed = JSON.parse(JSON.stringify(FIRST)); keyed.sections[0].items[0].state = 'ready';
  ok(!/su-key-where/.test(panelHtml(keyed, {})), 'a key already set: no "Where to get one"');
}

section('§15 UX1-2 the Connect head follows its rows; "changed" and "put back" agree or say why');
{
  const CL_APP = { ok: true, harness: 'claude-desktop', rows: [
    { id: 'mcp', state: 'off', words: { simple: 'Not connected to Claude app yet', pro: 'No my-curator entry found for claude-desktop' } },
    { id: 'skills', state: 'unknown', words: { simple: 'Can’t be seen from here · download the skill, then upload it in the Claude app: Customize › Skills › Upload a skill', pro: 'x' }, download: ['my-curator'] }], tryIt: null };
  const C3 = (o) => Object.assign({ step: 3, harnesses: HARN, harness: 'claude-desktop', role: 'knowledge', label: 'Claude app', runId: 'r', outcome: null }, o);
  const h1 = M.connectHead(C3({ checklist: CL_APP }), false);
  ok(h1 && h1.kind === 'waiting' && h1.count === 1 && h1.word === 'step left' && h1.who === 'Claude app', 'a row "Not connected" → "Claude app · 1 step left", never "Connected"', h1);
  const h2 = M.connectHead(C3({ checklist: CL_WAIT, label: 'Codex', harness: 'codex' }), false);
  ok(h2 && h2.kind === 'waiting' && h2.count === 1, 'waiting for the restart → "Codex · 1 step left"', h2);
  const h3 = M.connectHead(C3({ checklist: { ok: true, rows: CL_BUILD.rows.slice(0, 2) }, label: 'Codex' }), false);
  ok(h3 && h3.kind === 'ready' && h3.word === 'Connected', 'every row it can see is done → "Connected"', h3);
  const h4 = M.connectHead(C3({ checklist: CL_APP, undo: { result: UNDO_RES } }), false);
  ok(h4 && h4.kind === 'off' && h4.word === 'Not connected', 'after Undo → "Not connected", never a green "Connected"', h4);
  ok(M.connectHead(C3({ checklist: null }), false).kind === 'working', 'no checklist yet → "Checking…"');
  ok(M.connectHead({ step: 1 }, false) === null && M.connectHead({ step: 2 }, false) === null && M.connectHead(null, false) === null, 'steps 1–2 (nothing connected by the flow yet): the server\'s marker stands');
  for (const h of [h1, h2, h3, h4]) {
    let threw = null; try { marker(h.kind, h.count !== undefined ? { word: h.word, count: h.count, countFirst: true } : { word: h.word }); } catch (e) { threw = e.message; }
    ok(!threw, '"' + h.word + '" is a word of the closed list', threw);
  }
  // The rendered head, over an overview whose Connect section IS ready (Codex proven).
  ok(OV.sections.find((x) => x.id === 'connect').state === 'ready', '(the fixture: Connect is ready on the server)');
  for (const pro of [false, true]) {
    const head = headOf(panelHtml(OV, { pro, open: 'connect', connect: C3({ checklist: CL_APP }) }));
    ok(!/>Connected</.test(head) && /Claude app ·/.test(head) && /1<\/span> step left/.test(head) && /kit-mk-waiting/.test(head), (pro ? 'Pro' : 'Simple') + ': the rendered head says "Claude app · 1 step left", no green "Connected"', noSvg(head));
    const uh = headOf(panelHtml(OV, { pro, open: 'connect', connect: C3({ checklist: CL_APP, undo: { result: UNDO_RES } }) }));
    ok(/Not connected/.test(uh) && !/kit-mk-ready/.test(uh), (pro ? 'Pro' : 'Simple') + ': after Undo the head says "Not connected"', noSvg(uh));
  }
  // Control: the section's own marker (no flow open) is still the server's.
  ok(/>Done</.test(headOf(panelHtml(OV, { open: 'connect' }))), 'control: with no flow open the head is the server\'s "Done"');
  // The counts name the harness and agree, or say why.
  ok(M.outcomeModel(APPLY, false, 'Codex').line === 'Codex: changed 2 things on this computer.', 'the outcome names the harness', M.outcomeModel(APPLY, false, 'Codex').line);
  ok(M.undoOutcomeLine(UNDO_RES, 'Claude app', 1).line === 'Claude app: undone. Put back 1 thing on this computer.', 'equal counts: the undo line names the harness and says no more', M.undoOutcomeLine(UNDO_RES, 'Claude app', 1).line);
  const diff = M.undoOutcomeLine(UNDO_RES, 'Codex', 3).line;
  ok(/Put back 1 thing/.test(diff) && /Connect changed 3; the other 2 were already as before\./.test(diff), 'different counts for one run: the line says why', diff);
  ok(M.undoOutcomeLine(UNDO_RES).line === 'Undone. Put back 1 thing on this computer.', 'no label, no count: the plain sentence');
  // Step 3 turns done (green) when its checklist is.
  ok(M.connectRail(3, true).map((x) => x.state).join() === 'done,done,done' && M.connectRail(3, false)[2].state === 'now' && M.connectRail(2, true)[1].state === 'now', 'step 3 is done when every row is (UX1 item 8); never another step');
}

section('§16 UX1-3 "Pro" is a free view, from one wording source');
{
  ok(W.PRO_VIEW_TIP === 'Pro view: more detail and controls. Free.' && PRO.PRO_TOOLTIP === W.PRO_VIEW_TIP && BR.RAIL_CONTROLS.pro.tip === W.PRO_VIEW_TIP, 'the tile\'s tooltip, pro.js and the rail words are ONE sentence');
  const sw = PRO.proSwitchHtml({ id: 'x' });
  ok(sw.includes('aria-description="' + W.PRO_VIEW_TIP + '"') && sw.includes('title="' + W.PRO_VIEW_TIP + '"'), 'the switch carries it as its accessible description AND its tooltip', sw);
  const simple = homePageHtml({ pro: false, needs: [], cards: HMM.homeCards({}), sentence: 'Plain markdown, yours', flow: null });
  const pro = homePageHtml({ pro: true, needs: [], cards: HMM.homeCards({}), sentence: 'Plain markdown, yours', flow: null });
  const st = visible(simple);
  ok(st.includes('More detail in Pro view (free) Turn on') && !/More in Pro/.test(st) && !/Turn on Pro\b/.test(st), 'Home (Simple): "More detail in Pro view (free) · Turn on", never "More in Pro · Turn on Pro"', (st.match(/.{0,60}Pro view.{0,40}/) || [''])[0]);
  ok(/data-hm-act="pro-on"[^>]*aria-label="Turn on Pro view"/.test(simple), '…its press names what it turns on for a screen reader');
  ok(!/Pro view \(free\)/.test(visible(pro)), 'Home (Pro): the line is gone (Pro is on)');
  ok(!/upgrade|unlock|Pro feature|paid/i.test(st + W.PRO_VIEW_TIP), 'never "upgrade", "unlock", "Pro feature" or "paid"');
}

section('§17 UX1-4 the Claude app\'s skills: where they come from and where they go, in Simple');
{
  const CL = { ok: true, harness: 'claude-desktop', rows: [
    { id: 'mcp', state: 'ready', words: { simple: 'Connected · used just now', pro: 'x' } },
    { id: 'skills', state: 'unknown', words: { simple: 'Can’t be seen from here · download the two skills, then upload each one in the Claude app: Customize › Skills › Upload a skill', pro: 'The Claude app’s chat keeps skills in your Claude account. Upload my-curator.zip and curator-continuity.zip under Customize › Skills › Upload a skill.' }, download: ['my-curator', 'curator-continuity'] }], tryIt: { ask: 'what does my brain know about Ada Lovelace?' } };
  const cm = M.checklistModel(CL, 'Claude app', false);
  ok(cm.proven && cm.left === 0 && cm.allReady, 'an account-held skills row never blocks the proof and is not "a step left"', cm);
  ok((cm.rows[1].download || []).join() === 'my-curator,curator-continuity', 'the row names the zips to download');
  for (const pro of [false, true]) {
    const html = panelHtml(OV, { pro, open: 'connect', connect: { step: 3, harnesses: HARN, harness: 'claude-desktop', role: 'build', label: 'Claude app', checklist: CL, runId: 'r' } });
    ok(['my-curator', 'curator-continuity'].every((n) => new RegExp('<button[^>]*data-su-act="download-skills"[^>]*data-su-skills="' + n + '"').test(html) && html.includes('>Download ' + n + '.zip<')), (pro ? 'Pro' : 'Simple') + ': F33, one press per file, both under the row');
    ok(/Customize › Skills › Upload a skill/.test(visible(html)), (pro ? 'Pro' : 'Simple') + ': where they go is said');
    ok(!/upload_only/.test(html), (pro ? 'Pro' : 'Simple') + ': no leaked code word "(upload_only)"');
    ok(proGuardFaults(html).length === 0, (pro ? 'Pro' : 'Simple') + ': the guard passes');
  }
  // Step 2: the refused upload row's press is the download, not "Copy the setup prompt".
  const PLAN_APP = { ok: true, token: 't', platform: 'darwin', words: { simple: 'The Curator changes 1 thing on this computer.', pro: 'x' }, items: [
    { id: 'm', part: 'mcp', action: 'add', words: { simple: 'The Claude app’s settings — add My Curator, The Curator’s MCP server', pro: 'x' } },
    { id: 's', part: 'skills', action: 'refuse', reason: 'upload_only', words: { simple: 'The Claude app takes skills only as an upload: download the skills, then upload each one in the Claude app under Customize › Skills › Upload a skill.', pro: 'x' } }] };
  const s2 = panelHtml(OV, { open: 'connect', connect: { step: 2, harnesses: HARN, harness: 'claude-desktop', role: 'knowledge', label: 'Claude app', plan: PLAN_APP } });
  ok(['my-curator', 'curator-continuity'].every((n) => new RegExp('<button[^>]*data-su-act="download-skills"[^>]*data-su-skills="' + n + '"').test(s2) && s2.includes('>Download ' + n + '.zip<')), 'step 2 (Knowledge): the upload row offers both skills (v4.19.0, F24)');
  ok(!/the setup prompt does it/.test(visible(s2)), 'step 2: no false "the setup prompt does it" for an upload');
  // Step 3's outcome: the refused upload is one line titled by its part, said once, with no second Download.
  const APPLY_APP = { ok: true, runId: 'r', results: [{ id: 'm', part: 'mcp', outcome: 'written', words: { simple: 'x' } },
    { id: 's', part: 'skills', outcome: 'refused', reason: 'upload_only', words: { simple: PLAN_APP.items[1].words.simple, pro: 'y' } }] };
  const om2 = M.outcomeModel(APPLY_APP, false, 'Claude app');
  ok(om2.line === 'Claude app: changed 1 thing on this computer. 1 part was not done; see below.' && om2.rows[0].title === 'Skills' && om2.rows[0].sub === PLAN_APP.items[1].words.simple, 'the outcome: "Claude app: changed 1 thing…", the upload row titled "Skills", its sentence once', om2);
  const s3 = panelHtml(OV, { open: 'connect', connect: { step: 3, harnesses: HARN, harness: 'claude-desktop', role: 'knowledge', label: 'Claude app', outcome: APPLY_APP, runId: 'r',
    checklist: { ok: true, rows: [{ id: 'mcp', state: 'waiting', words: { simple: 'Waiting', pro: 'w' } }, { id: 'skills', state: 'unknown', words: { simple: 'Can’t be seen from here', pro: 'p' }, download: ['my-curator'] }] } } });
  ok((s3.match(/data-su-act="download-skills"/g) || []).length === 1, 'one Download press on the screen (the checklist row), not one per mention');
  // F33: a press starts ONE download, says which, and leaves both buttons where they were.
  {
    const { flow } = await import('../src/public/next/views/setup/flows/connect.js').then((m) => ({ flow: m.flow || m.default }));
    const { downloadSkill, skillButtonsHtml } = await import('../src/public/next/views/setup/flows/common.js');
    const got = []; const st = {}; let drawn = 0;
    const el = (n) => ({ getAttribute: (k) => (k === 'data-su-skills' ? n : null) });
    const api = { download: (f) => got.push(...f.map((x) => x.href)), render: () => { drawn++; }, focus: () => true };
    downloadSkill(el('my-curator'), st, api);
    ok(got.join() === '/api/setup/skills/my-curator.zip' && /^Downloading my-curator\.zip\./.test(st.copied) && drawn === 1, 'one press, one file', [got, st.copied]);
    downloadSkill(el('curator-continuity'), st, api); downloadSkill(el('../x'), st, api); downloadSkill(el('my-curator,curator-continuity'), st, api);
    ok(got.length === 2 && got[1] === '/api/setup/skills/curator-continuity.zip', 'the other press, the other file; nothing else is ever fetched', got);
    ok((skillButtonsHtml().match(/<button /g) || []).length === 2 && !!flow, 'both buttons are there before and after');
  }
  const RW = await import('../src/brain/setup-install/words.js');
  const uo = RW.REASONS.upload_only;
  ok(!/upload_only/.test(uo[0] + uo[1]) && /Customize › Skills › Upload a skill/.test(uo[0]) && /download/.test(uo[0]), 'the installer\'s own words say where, with no code word', uo);
}

section('§18 A11: four harnesses connect by themselves; every other one is ONE Custom agent harness');
{
  const list = HARN.map((h) => (h.id === 'claude-code' ? { ...h, detected: 'used' } : h));
  const p = CF.pickList(list, null);
  ok(p.auto.map((h) => h.id).sort().join() === 'antigravity,claude-code,claude-desktop,codex,opencode', 'the automatic four (the Claude app and Claude Code, Antigravity, Codex, OpenCode)', p.auto.map((h) => h.id).join());
  ok(p.auto[0].id === 'codex' && p.auto[0].word === 'running now', 'found ones first: running, then installed, then used', p.auto.map((h) => h.word).join());
  ok(p.auto.find((h) => h.id === 'claude-code').word === 'used here lately', 'a harness that used The Curator here says so');
  ok(p.custom.map((h) => h.label).join() === 'Cursor (custom)', 'an existing Cursor is listed as "Cursor (custom)" (§4.1), nothing else from the long list', p.custom.map((h) => h.label).join());
  const html = panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: list, harness: 'codex' } });
  ok(/<b>Custom agent harness<\/b>/.test(html) && !/Gemini CLI|goose|Aider/.test(html), 'ONE "Custom agent harness" row; no growing named list');
  const live = HARN.map((h) => (h.id === 'codex' ? { ...h, live: 'inUseNow' } : h));
  ok(CF.pickList(live, null).auto[0].word === 'connected · in use now', 'an in-use harness reads "connected · in use now"');
  ok(CF.pickList([{ id: 'codex', label: 'Codex', automatic: false, detected: 'installed' }], null).custom.length === 1, 'the server\'s `automatic` wins once /harnesses carries it (I)');
  ok(CF.pickList(list, 'cursor').isCustom === true && CF.pickList(list, 'custom').isCustom === true, 'choosing a custom one leads to the custom path');
}

section('§18b v4.21.1 (P11, P12): the list says what Setup\'s tree says; "app" from Your brain, "agent harness" elsewhere');
{
  const { leftModel } = await import('../src/public/next/views/setup/left.js');
  const X = (x) => ({ simple: x, pro: x });
  const H = (id, title, x) => ({ id: 'harness:' + id, kind: 'harness', title: X(title), state: 'ready', skills: 'current', summary: X(''), ...x });
  const ov = (phone) => ({ ok: true, v: 2, sections: [{ id: 'connect', title: 'Connect your AI agent', phone: phone || { setUp: false }, items: [
    H('claude-desktop', 'Claude app'), H('codex', 'Codex', { state: 'waiting' }), H('antigravity', 'Antigravity', { skills: 'older' }),
    H('claude-code', 'Claude Code (terminal)', { entry: 'app-only', state: 'off' }), H('cursor', 'Cursor', {})] }] });
  // P12, as the owner saw it: every one is found as installed; Claude Code even calls from inside the Claude app.
  const found = HARN.map((h) => ({ ...h, live: h.id === 'claude-code' ? 'openNow' : h.id === 'claude-desktop' ? 'inUseNow' : undefined, detected: h.id === 'custom' ? null : 'installed' }));
  const rows = (html) => Object.fromEntries([...html.matchAll(/data-su-act="harness"[^>]*data-su-value="([^"]+)"[\s\S]*?<b>([^<]*)<\/b>(?:<span>([^<]*)<\/span>)?/g)].map((x) => [x[1], [x[2], x[3]]]));
  const draw = (flow, o, pro) => { const st = Object.assign(CF.flow.init({ flow, args: {} }), { harnesses: found }); return { st, html: CF.flow.html(st, { pro, overview: o }) }; };
  for (const flow of ['connect', 'chat-app']) for (const pro of [false, true]) {
    const r = rows(draw(flow, ov(), pro).html);
    const tag = (flow === 'chat-app' ? 'from Your brain' : 'from Agents\' brain') + (pro ? ', Pro: ' : ', Simple: ');
    ok(r['claude-desktop'][1] === 'connected · in use now' && r.codex[1] === 'connected' && r.antigravity[1] === 'connected' && r.cursor[1] === 'connected', tag + 'connected in the tree is "connected" in the list, never "installed"', r);
    ok(r['claude-code'][1] === 'not connected in the terminal', tag + '…and one the tree says is not connected is not, whoever calls from there', r['claude-code']);
    ok(r.opencode[1] === 'installed', tag + 'an app the tree does not list keeps what was found', r.opencode);
    const m = leftModel(ov());
    ok(m.agents.filter((l) => l.kind === 'agent').every((l) => /^connected/.test(r[l.harness][1]) === l.connected), tag + 'every line of the tree and its row agree');
  }
  const app = draw('chat-app', ov(), false);
  const text = visible(app.html);
  ok(!/agent harness|MCP/i.test(app.html) && /Which app\?/.test(text) && /What for\?/.test(text) && /Join a team/.test(text), 'from Your brain: "Which app?", no "agent harness" and no "MCP" anywhere on the page', text);
  ok(rows(app.html).phone.join('|') === 'Claude &amp; ChatGPT|on your phone and the web' && !/su-phone-door/.test(app.html), 'Claude & ChatGPT is a choice in the list, and the line under it is gone', rows(app.html).phone);
  ok(rows(draw('chat-app', ov({ setUp: true }), false).html).phone[1] === 'connected · on your phone and the web', '…connected when the tree says so');
  const agent = draw('connect', ov(), false);
  ok(/Which agent harness\?/.test(visible(agent.html)) && visible(agent.html).includes(W.GLOSS_AGENT_HARNESS) && /su-phone-door/.test(agent.html) && !rows(agent.html).phone && !/Which app\?|AI app/.test(agent.html), 'from Agents\' brain and Setup: "agent harness" as before (P6-D0), the phone line under the list');
  const { flowTitle } = await import('../src/public/next/views/setup/tree.js');
  const { setupTarget } = await import('../src/public/next/views/setup/target.js');
  const { FLOWS } = await import('../src/public/next/views/setup/flows/index.js');
  const title = (raw) => { const t = setupTarget(raw); const mod = FLOWS[t.flow]; const st = mod.init(t, {}); return flowTitle({ id: t.flow, mod, st }) + '|' + mod.titleOf(st); };
  ok(title({ flow: 'chat-app' }) === 'Connect an AI app|Connect an AI app' && title({ flow: 'connect' }) === 'Connect an agent harness|', 'the title, wide and narrow, is the door\'s');
  const opened = []; const api = { open: (t) => opened.push(t), render() {} };
  const press = (st, v) => CF.flow.press('harness', { getAttribute: () => v }, st, api);
  await press(app.st, 'phone'); await press(app.st, 'custom'); await press(agent.st, 'custom');
  ok(opened[0].flow === 'phone' && opened[0].item === 'phone' && setupTarget(opened[0]).valid && app.st.harness === 'custom', 'Claude & ChatGPT opens its own flow and is never the chosen agent', opened[0]);
  ok(title(opened[1]) === 'Connect an AI app|Connect an AI app' && !/agent harness/.test(FLOWS.custom.html(FLOWS.custom.init(setupTarget(opened[1])), {})), '"Another app" keeps the door\'s words');
  ok(title(opened[2]) === 'Connect an agent harness|' && /agent harness/.test(FLOWS.custom.html(FLOWS.custom.init(setupTarget(opened[2])), {})), '…and the other door keeps its own');
  for (const [door, want] of [['app', 'chat-app'], [undefined, 'harness']]) {
    const st = Object.assign(FLOWS.extension.init(setupTarget({ flow: 'extension', args: door ? { door } : {} })));
    opened.length = 0; await FLOWS.extension.press('installed', null, st, api);
    const t = setupTarget(opened[0]); const c = CF.flow.init(t);
    ok(t.valid && t.flow === want && t.step === 3 && c.step === 3 && c.harness === 'claude-desktop' && c.role === 'knowledge', 'the desktop extension leads back to the Claude app\'s checklist, in the words of its door (' + want + ')', t);
  }
  ok(!('door' in setupTarget({ flow: 'custom', args: { door: '<x>' } }).args), 'a door that is not on the list is dropped');
}

section('§19 UX1-6 first-use glosses (Simple and Pro)');
{
  for (const pro of [false, true]) {
    const tag = pro ? 'Pro: ' : 'Simple: ';
    ok(visible(panelHtml(FIRST, { pro })).includes(W.GLOSS_DOMAIN), tag + 'Get started glosses "domain"');
    ok(visible(panelHtml(OV, { pro, open: 'connect', connect: { step: 1, harnesses: HARN, harness: 'codex' } })).includes(W.GLOSS_AGENT_HARNESS), tag + 'Connect step 1 glosses "agent harness"');
    const s2 = visible(panelHtml(OV, { pro, open: 'connect', connect: { step: 2, harnesses: HARN, harness: 'codex', role: 'build', label: 'Codex', plan: PLAN_BUILD } }));
    ok(s2.includes(W.GLOSS_MCP_SERVER) && /runs on this computer and puts nothing online itself/.test(s2), tag + 'step 2 glosses "MCP server" (it runs here; nothing goes online)');
    ok(s2.includes(W.GLOSS_SKILLS), tag + 'step 2 glosses "skills"');
    ok(visible(panelHtml(OV, { pro, open: 'agents-brain' })).includes(W.GLOSS_HANDOFF), tag + 'Agents\' brain glosses "handoff"');
  }
}

section('§20 one word per state (storyboard): "Needs you" in Setup as everywhere; "To do" is gone');
{
  for (const pro of [false, true]) {
    const t = visible(panelHtml(OV, { pro }));
    ok(!/To do/.test(t), (pro ? 'Pro' : 'Simple') + ': the Setup panel never says "To do"', (t.match(/.{0,40}To do.{0,40}/) || [''])[0]);
    ok(/Needs you/.test(t), (pro ? 'Pro' : 'Simple') + ': a section that needs the person says "Needs you"');
  }
  const done = { ...OV, ready: 5, counted: 5, next: null, sections: OV.sections.map((x) => (x.counted ? { ...x, state: 'ready' } : x)) };
  ok(M.panelModel(done, {}).next === 'Everything is set up on this computer.', 'all done: "Everything is set up on this computer." (s04b)');
  ok(visible(panelHtml(OV, {})).includes('On Mac mini · counting what you came for'), 'S1: the head says which computer, and what it counts');
  ok(/id="su-goals-change"/.test(panelHtml(OV, {})), 'S2: "Change" opens What you came for (one press)');
  ok(/<span class="visually-hidden">: Needs you<\/span>/.test(panelHtml(OV, { open: 'agents-brain', view: { section: 'agents-brain', kind: 'item', item: 'project:x/y', drill: { rows: [{ kind: 'needs-you', title: 'Project folder', sub: '', word: 'Needs you' }], actions: [], title: 'y' } } })), 'a needs-you line says "Needs you" to a screen reader');
}

section('§21 UX1-8 step state: harness radios, no numbered sections, one meaning for close');
{
  const html = panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: HARN, harness: 'codex' } });
  const rows = [...html.matchAll(/<button type="button" class="su-opt[^"]*" role="radio"[^>]*data-su-act="harness"[^>]*>([^]*?)<\/button>/g)];
  ok(rows.length >= 3 && rows.every((r) => /^<span class="su-radio" aria-hidden="true"><\/span>/.test(r[1])), 'every harness row wears the purposes\' radio', rows.length);
  const all = panelHtml(OV, {});
  const heads = [...all.matchAll(/<button type="button" class="su-sec-h"[^>]*>([^]*?)<\/button>/g)];
  ok(heads.length >= 5 && heads.every((x) => /^<span class="(kit-brain-tile|su-n)/.test(x[1])), 'every section head starts with a tile', heads.length);
  ok(!/<span class="su-n"[^>]*>\s*\d+\s*<\/span>/.test(all) && (all.match(/<span class="su-n"/g) || []).length >= 1, 'no section is numbered (a glyph tile, or a brain tile)');
  ok(M.SETUP_WORDS.dismiss === 'Close Setup' && /aria-label="Close Setup"/.test(all) && !/id="su-dismiss"/.test(all), 'ONE Close control: the × says "Close Setup"; no second Close in the footer (SIMPLIFY #7)');
  ok(all.includes(M.SETUP_WORDS.reopen) && !/Dismiss/.test(all), 'the footer says where it comes back from; "Dismiss" is gone');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

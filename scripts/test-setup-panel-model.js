#!/usr/bin/env node
/**
 * test-setup-panel-model.js — OFFLINE. The Setup panel (the Setup release,
 * package S4; contract §1–§2, pictures s1–s6), built against S2's FROZEN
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
import { panelHtml, homeChipHtml } from '../src/public/next/views/setup/page.js';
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

const OV = JSON.parse(readFileSync(path.join(FX, 'v1', 'overview.json'), 'utf8')); // frozen v1 shape the v4.16 panel draws; package F re-points the panel to v2
const HARN = fx('harnesses').harnesses;
const PLAN_BUILD = fx('plan-codex-build');
const PLAN_UNVER = fx('plan-unverified-location');
const PLAN_NONE = fx('plan-nothing-to-do');
const APPLY = fx('apply-codex-build');
const CL_BUILD = fx('checklist-build');
const CL_WAIT = fx('checklist-waiting');
const UNDO_PLAN = fx('undo-plan');
const UNDO_RES = fx('undo-result');

// A first-run overview: no key, no domain, nothing connected (what a new person sees).
const FIRST = {
  ok: true, counted: 2, ready: 0, next: 'get-started', agentsOnly: false, keptAt: null, stale: false,
  sections: [
    { id: 'get-started', title: 'Get started', shown: true, counted: true, state: 'needs-you', items: [
      { id: 'api-key', state: 'needs-you', words: { simple: 'Add an API key', pro: 'No key stored' }, act: { kind: 'settings', to: 'models' } },
      { id: 'first-domain', state: 'needs-you', words: { simple: 'Create your first domain', pro: 'No domain yet' }, act: { kind: 'domains' } }], nowYouCan: null },
    { id: 'your-brain', title: 'Your brain', shown: false, counted: false, state: 'needs-you', items: [], nowYouCan: null },
    { id: 'connect', title: 'Connect your AI agent', shown: true, counted: true, state: 'needs-you', items: [
      { id: 'harness', state: 'needs-you', words: { simple: 'Connect your AI agent', pro: 'No agent harness has a my-curator entry on this computer' }, act: { kind: 'connect' } }], nowYouCan: null },
    { id: 'team', title: 'Team\'s brain', shown: false, counted: false, state: 'off', items: [], nowYouCan: null },
    { id: 'agents-brain', title: 'Agents\' brain', shown: false, counted: false, state: 'off', items: [], nowYouCan: null },
    { id: 'messaging', title: 'Messaging', shown: false, counted: false, state: 'off', items: [], nowYouCan: null },
    { id: 'orchestrate', title: 'Orchestrate', shown: false, counted: false, state: 'off', items: [{ id: 'coming', state: 'off', words: { simple: 'Coming next', pro: 'Orchestration is not built yet.' } }], nowYouCan: null },
  ],
};

// ═════════════════════════════════════════════════════════════════════════
section('§1 ONE COUNT — head, rail and Home chip read the same two server fields');
{
  const f = M.setupFigure(OV);
  ok(f.known && f.ready === OV.ready && f.counted === OV.counted, 'the figure IS the server\'s {ready, counted} (' + f.ready + '/' + f.counted + ')');
  ok(f.need === true, 'a counted, shown section needs the person → the rail\'s ◆');
  const head = M.headTitle(f);
  ok(head === 'Setup · 1 of 4 ready', 'the head says "Setup · 1 of 4 ready"', head);
  ok(M.railCaption(f) === '1/4', 'the rail caption says "1/4"');
  ok(M.homeChip(OV).title === head, 'Home\'s chip says the head\'s exact words');
  const html = panelHtml(OV, {});
  ok(html.includes('>' + head + '<'), 'the rendered panel head says it');
  ok(homeChipHtml(M.homeChip(OV)).includes(head), 'the rendered Home chip says it');
  // A different server answer moves all three together (no surface counts on its own).
  const ov2 = { ...OV, ready: 3, counted: 5 };
  ok(M.headTitle(M.setupFigure(ov2)) === 'Setup · 3 of 5 ready' && M.railCaption(M.setupFigure(ov2)) === '3/5' && M.homeChip(ov2).title === 'Setup · 3 of 5 ready',
    'changing only the server\'s fields changes head, rail and chip alike (sections untouched)');
  ok(M.homeChip({ ...OV, ready: 4, counted: 4 }) === null, 'Home\'s chip is gone once every counted section is ready');
  ok(!M.setupFigure(null).known && M.railCaption(M.setupFigure(null)) === '' && M.homeChip(null) === null, 'no reading → no figure, no chip (never a guessed 0)');
  ok(M.setupFigure({ ok: false }).known === false, 'a failed reading is not a figure');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 sections by need, one open');
{
  const m = M.panelModel(OV, {});
  ok(m.main.map((s) => s.id).join() === 'get-started,your-brain,agents-brain', 'shown and not ready, in contract order', m.main.map((s) => s.id).join());
  ok(m.readyLine && m.readyLine.count === 1 && m.readyLine.names[0] === 'Connect your AI agent', 'the ready section folds into one line');
  ok(m.more.map((s) => s.id).join() === 'team,messaging,orchestrate', 'not shown → "More, when you need it"');
  ok(m.open === 'get-started', 'the server\'s next section opens by default');
  ok(m.dots.length === OV.counted && m.dots.join() === 'needs-you,needs-you,ready,needs-you', 'one dot per counted section, in order', m.dots.join());
  ok(m.next === 'Next: Get started', 'the head names the next step');
  ok(M.panelModel(OV, { open: 'team' }).open === 'team', 'the person\'s choice wins');
  ok(M.panelModel(OV, { open: false }).open === null, 'a closed choice leaves every section closed');
  const html = panelHtml(OV, {});
  ok((html.match(/aria-expanded="true"/g) || []).length === 1, 'exactly one section head says aria-expanded="true"');
  ok((html.match(/btn-primary/g) || []).length <= 1, 'at most one primary in the panel');
  ok(/More, when you need it/.test(html) && /Close Setup/.test(html), 'the "More" group and Close Setup are drawn');
  ok(!/role="dialog"|aria-modal/.test(html), 'non-modal: no dialog role, no aria-modal (R7 kept)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 statuses map to the server\'s checks (closed marker words)');
{
  const words = (s) => M.sectionMarker(s);
  ok(words({ id: 'connect', state: 'ready' }).word === 'Connected', 'Connect ready → "Connected"');
  ok(words({ id: 'get-started', state: 'ready' }).word === 'Done', 'another ready section → "Done"');
  ok(words({ id: 'orchestrate', state: 'off' }).word === 'Coming next', 'Orchestrate → "Coming next"');
  ok(words({ id: 'team', state: 'off' }).word === 'Not yet', 'not started → "Not yet"');
  ok(words({ id: 'x', state: 'needs-you' }).kind === 'needs-you' && words({ id: 'x', state: 'needs-you' }).word === 'To do', 'needs-you → ◆ "To do" (Setup\'s own word; Home keeps "Needs you")');
  ok(words({ id: 'x', state: 'banana' }).kind === 'unknown', 'an unknown server state is drawn unknown, never ready');
  for (const s of OV.sections) {
    const mk = M.sectionMarker(s);
    let threw = null;
    try { marker(mk.kind, { word: mk.word }); } catch (e) { threw = e.message; }
    ok(!threw, s.id + ': "' + mk.word + '" is a word of the closed list', threw);
  }
  ok(M.rowKind('waiting') === 'off' && M.rowKind('ready') === 'ready', 'a waiting row is drawn off (its words say it), contract §1.2');
  // Every item of the server's overview is drawn with its own words.
  const html = panelHtml(OV, { open: 'agents-brain' });
  const ab = OV.sections.find((s) => s.id === 'agents-brain');
  ok(ab.items.every((i) => html.includes(i.words.simple.replace(/'/g, '&#39;'))), 'every Agents\' brain item is drawn with the server\'s words');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 first run (O8): opens by itself only for a new person');
{
  ok(M.shouldAutoOpen({ overview: FIRST }) === true, 'no domain, nothing connected, never dismissed → opens');
  ok(M.shouldAutoOpen({ overview: FIRST, dismissed: true }) === false, 'Setup dismissed → never by itself');
  ok(M.shouldAutoOpen({ overview: FIRST, legacyDismissed: true }) === false, 'the old first-run panel dismissed → never by itself');
  ok(M.shouldAutoOpen({ overview: OV }) === false, 'an existing person (a domain, a harness connected) → the chip, never an open');
  const conn = JSON.parse(JSON.stringify(FIRST)); conn.sections[2].state = 'ready';
  ok(M.shouldAutoOpen({ overview: conn }) === false, 'any harness connected → never by itself');
  ok(M.shouldAutoOpen({ overview: null }) === false && M.shouldAutoOpen({ overview: { ok: false } }) === false, 'no reading → no automatic open (the rail entry is always there)');
  const m = M.panelModel(FIRST, {});
  ok(m.title === 'Setup · 0 of 2 ready' && m.open === 'get-started', 'a first run opens Get started', m.title);
  const html = panelHtml(FIRST, {});
  ok(/Add an API key/.test(html) && /Only using agents\? You don’t need an API key\./.test(html), 'Get started offers the key and the agents-only door (O15)');
  ok(/btn-primary[^>]*>[^<]*<?[^>]*>?Add an API key|Add an API key/.test(html), 'the key is the open section\'s press');
  const ag = panelHtml({ ...FIRST, agentsOnly: true }, {});
  ok(!/id="su-act-get-started-settings"/.test(ag) && /id="su-act-get-started-settings"/.test(html) && /Agents only: no API key needed\./.test(ag), 'agents only: the key press goes, the choice is said');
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
  ok(pm.writes === 3 && pm.refused === 0 && pm.canConnect, 'build plan: 3 writes, connectable', pm);
  ok(/A copy of each file is kept first/.test(pm.backup) && /does not commit/.test(pm.repo), 'the backup and repository lines are there');
  ok(pm.rows.filter((r) => r.already).length === 2 && pm.rows.filter((r) => r.icon).length === 3, '"already there" is ✓, a change is a thing');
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
  ok(om.kind === 'ready' && /Changed 3 things/.test(om.line) && om.changed === 3, 'the outcome says what changed', om.line);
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
  ok(/Connect Codex/.test(s2) && /Back/.test(s2) && /Other ways/.test(s2), 'Simple step 2: "Connect Codex", Back, Other ways');
  ok(/has not checked where Cursor keeps this|setup prompt does/.test(visible(simpleTabs.step2refused)), 'Simple: the refusal is said, with its fallback');
  ok(/Another Setup change is running/.test(visible(simpleTabs.step2busy)), 'Simple: a busy refusal is said');
  ok(/Codex: changed 3 things/.test(visible(simpleTabs.step3)) && /Now you can ask Codex/.test(visible(simpleTabs.step3)), 'Simple step 3: the outcome (naming the harness) and "Now you can…"');
  ok(/Undo puts back 1 thing/.test(visible(simpleTabs.undo)), 'Simple: the undo preview');
  // Pro shows the paths, the added text and the command — and says nothing Simple hides.
  ok(/~\/\.codex\/config\.toml|my-curator entry/.test(proTabs.step2) && /my-curator setup --harness codex/.test(proTabs.step2), 'Pro step 2: paths and the command');
  ok(/<details[^>]*data-fold-key="su-other"[^>]* open/.test(proTabs.step2) && !/<details[^>]*data-fold-key="su-other"[^>]* open/.test(simpleTabs.step2), '"Other ways" is open in Pro, closed in Simple (s3/s6)');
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
  ok(M.railName(f) === 'Setup — 1 of 4 ready, something needs you', 'the rail name says the exact figure and the need', M.railName(f));
  ok(M.railName(M.setupFigure({ ...OV, ready: 4, counted: 4, sections: [] })) === 'Setup — all 4 ready', 'all ready');
  ok(M.railName(M.setupFigure(null)) === 'Setup', 'unknown → "Setup"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 the three new marker words are on the closed lists');
{
  ok(MARKER_WORDS.ready.includes('Connected'), 'ready: "Connected"');
  ok(MARKER_WORDS.waiting.includes('Update ready'), 'waiting: "Update ready"');
  ok(MARKER_WORDS.off.includes('Coming next'), 'off: "Coming next"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 the glossary\'s words on every render');
{
  const renders = [panelHtml(FIRST, {}), panelHtml(OV, {}), panelHtml(OV, { open: 'connect', pro: true, connect: { step: 2, plan: PLAN_BUILD, harnesses: HARN, harness: 'codex', role: 'build', label: 'Codex' } })];
  const bad = [];
  for (const h of renders) {
    const t = visible(h);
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
      ok(key && key.state === 'needs-you', 'a key only in the environment (.env) is NOT a configured key', key);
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
  ok((read('src/public/next/views/setup/wire.js').match(/method: 'POST'/g) || []).length === 2 && /postJson\(BASE/.test(wire),
    '§5: its only writes are /api/setup/connect/* (postJson) and the ui-state choice — two POST sites, named');
  // its §7 — a REGION, not a dialog
  const html = read('src/public/next/index.html');
  ok(/<aside class="su-dock" id="setup-dock" role="region" aria-label="Setup" hidden><\/aside>/.test(html), '§7: index.html holds a labelled region, hidden until opened');
  ok(!/aria-modal|role="dialog"|trapTab|focus trap/.test(wire + page), '§7: no aria-modal, no dialog role, no focus trap in the panel');
  ok(/openSetup\(\{ focus: false \}\)/.test(wire), '§7: the automatic open never moves focus');
  // its §8 — the Settings re-open seam
  const settings = strip(read('src/public/next/views/settings.js'));
  ok(/openSetup\(\{ focus: true, from: guideBtn\.id \}\)/.test(settings) && !/closeSetup/.test(settings), '§8: Settings › Show Setup opens it (focus back to the button); Settings never closes it');
  // its §11 — the dock reserves the strip
  const shell = read('src/public/next/shell.css');
  ok(/body\.setup-docked \.main \{ padding-right: var\(--setup-dock-w\); \}/.test(shell) && /classList\.add\(DOCK_CLASS\)/.test(wire) && /classList\.remove\(DOCK_CLASS\)/.test(wire),
    '§11: open adds body.setup-docked, the shell reserves the strip, close removes it');
  // its §12 — a re-render never strands focus
  ok(/const keep = active && d\.contains\(active\) && active\.id/.test(wire) && /getElementById\('su-title'\)/.test(wire), '§12: render() keeps focus on the same control, or the title — never <body>');
  // its §13 — the re-check stops
  ok(/function closeSetup[\s\S]{0,600}stopPoll\(\);[\s\S]{0,40}stopOverviewPoll\(\);/.test(wire), '§13: closing stops both polls');
  ok(/document\.hidden\) return;/.test(wire), '§13: the checklist poll stops while the page is hidden');
}

// ═════════════════════════════════════════════════════════════════════════
section('§13 Agents\' brain: "Update ready" is an optional update, never ◆ (O6, §5.3–5.4)');
{
  const PM = await import('../src/public/next/views/projects/model.js');
  const PP = await import('../src/public/next/views/projects/page.js');
  ok(Object.prototype.hasOwnProperty.call(PM.REASON_OF_KIND, 'block-update-ready') && PM.REASON_OF_KIND['block-update-ready'] === null, 'block-update-ready is mapped to NO reason word (it is not a need)');
  ok(PM.reasonWordOfItem({ kind: 'block-update-ready' }) === null, '…so no pick or cell draws ◆ for it');
  const fw = PM.fileWord({ present: true, hasBlock: true, current: false, updateReady: true });
  ok(fw.kind === 'waiting' && fw.word === 'update ready', 'a known earlier block reads "update ready" (waiting), never "old" ◆', fw);
  ok(PM.fileWord({ present: true, hasBlock: true, current: false }).kind === 'needs-you', 'control: an unknown older block is still ◆ old');
  const data = { domain: 'early-computing', project: 'exhibit-site', counts: { toFix: 0, updateReady: 2 },
    updates: [{ kind: 'block-update-ready', file: 'AGENTS.md', tool: 'codex' }, { kind: 'block-update-ready', file: 'CLAUDE.md', tool: 'claude-code' }], toFix: [] };
  const u = PM.updateReadyOf(data);
  ok(u && u.files.join() === 'AGENTS.md,CLAUDE.md' && u.harnesses.join() === 'codex,claude-code' && u.count === 2, 'the row is read from collectProjectSetup().updates / counts.updateReady', u);
  ok(PM.updateReadyOf({ ...data, updates: [], counts: { updateReady: 0 } }) === null, 'no update → no row');
  const h = PP.updateReadyHtml(u);
  ok(/Agent instructions · Update ready/.test(h) && /data-su-open="update"/.test(h) && /data-su-harnesses="codex,claude-code"/.test(h) && /Update…/.test(h), 'the row: its words and ONE press that opens the update in Setup');
  ok(!/kit-mk-needs-you|data-state="needs-you"/.test(h), '…and no ◆ on it');
  const body = M.planBody({ mode: 'update', domain: 'early-computing', project: 'exhibit-site', updateHarnesses: ['codex', 'claude-code'] });
  ok(JSON.stringify(body) === JSON.stringify({ harnesses: ['codex', 'claude-code'], role: 'build', domain: 'early-computing', project: 'exhibit-site', parts: ['instructions'] }), 'the update plans the instructions part only, for the project\'s harnesses');
  const up = panelHtml(OV, { open: 'connect', connect: { mode: 'update', step: 2, plan: PLAN_BUILD, domain: 'early-computing', project: 'exhibit-site', label: 'Codex' } });
  ok(/Update 3 files/.test(up) && /Your own text is not touched\./.test(up) && /does not commit it/.test(up), 'its preview says "Update N files", that your own text is not touched, and that nothing is committed');
}

// ═════════════════════════════════════════════════════════════════════════
// v4.15.1 — the cold-gate usability round (UX1). One section per item.
// ═════════════════════════════════════════════════════════════════════════
const W = await import('../src/public/next/shared/words.js');
const PRO = await import('../src/public/next/shared/pro.js');
const BR = await import('../src/public/next/shared/brains.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const HMM = await import('../src/public/next/views/home/model.js');
const { DOWNLOAD_SKILLS, DOWNLOAD_SKILL } = await import('../src/public/next/views/setup/page.js');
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
  ok(/>Connected</.test(headOf(panelHtml(OV, { open: 'connect' }))), 'control: with no flow open the head is the server\'s "Connected"');
  // The counts name the harness and agree, or say why.
  ok(M.outcomeModel(APPLY, false, 'Codex').line === 'Codex: changed 3 things on this computer.', 'the outcome names the harness', M.outcomeModel(APPLY, false, 'Codex').line);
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
    ok(/<button[^>]*data-su-act="download-skills"[^>]*data-su-skills="my-curator,curator-continuity"/.test(html) && html.includes('>' + DOWNLOAD_SKILLS + '<'), (pro ? 'Pro' : 'Simple') + ': a "Download the skills" press beside the row');
    ok(/Customize › Skills › Upload a skill/.test(visible(html)), (pro ? 'Pro' : 'Simple') + ': where they go is said');
    ok(!/upload_only/.test(html), (pro ? 'Pro' : 'Simple') + ': no leaked code word "(upload_only)"');
    ok(proGuardFaults(html).length === 0, (pro ? 'Pro' : 'Simple') + ': the guard passes');
  }
  // Step 2: the refused upload row's press is the download, not "Copy the setup prompt".
  const PLAN_APP = { ok: true, token: 't', platform: 'darwin', words: { simple: 'The Curator changes 1 thing on this computer.', pro: 'x' }, items: [
    { id: 'm', part: 'mcp', action: 'add', words: { simple: 'The Claude app’s settings — add My Curator, The Curator’s MCP server', pro: 'x' } },
    { id: 's', part: 'skills', action: 'refuse', reason: 'upload_only', words: { simple: 'The Claude app takes skills only as an upload: download the skills, then upload each one in the Claude app under Customize › Skills › Upload a skill.', pro: 'x' } }] };
  const s2 = panelHtml(OV, { open: 'connect', connect: { step: 2, harnesses: HARN, harness: 'claude-desktop', role: 'knowledge', label: 'Claude app', plan: PLAN_APP } });
  ok(/data-su-act="download-skills"[^>]*data-su-skills="my-curator"/.test(s2) && s2.includes('>' + DOWNLOAD_SKILL + '<'), 'step 2 (Knowledge): the upload row offers "Download the skill" (my-curator)');
  ok(!/the setup prompt does it/.test(visible(s2)), 'step 2: no false "the setup prompt does it" for an upload');
  // Step 3's outcome: the refused upload is one line titled by its part, said once, with no second Download.
  const APPLY_APP = { ok: true, runId: 'r', results: [{ id: 'm', part: 'mcp', outcome: 'written', words: { simple: 'x' } },
    { id: 's', part: 'skills', outcome: 'refused', reason: 'upload_only', words: { simple: PLAN_APP.items[1].words.simple, pro: 'y' } }] };
  const om2 = M.outcomeModel(APPLY_APP, false, 'Claude app');
  ok(om2.line === 'Claude app: changed 1 thing on this computer. 1 part was not done; see below.' && om2.rows[0].title === 'Skills' && om2.rows[0].sub === PLAN_APP.items[1].words.simple, 'the outcome: "Claude app: changed 1 thing…", the upload row titled "Skills", its sentence once', om2);
  const s3 = panelHtml(OV, { open: 'connect', connect: { step: 3, harnesses: HARN, harness: 'claude-desktop', role: 'knowledge', label: 'Claude app', outcome: APPLY_APP, runId: 'r',
    checklist: { ok: true, rows: [{ id: 'mcp', state: 'waiting', words: { simple: 'Waiting', pro: 'w' } }, { id: 'skills', state: 'unknown', words: { simple: 'Can’t be seen from here', pro: 'p' }, download: ['my-curator'] }] } } });
  ok((s3.match(/data-su-act="download-skills"/g) || []).length === 1, 'one Download press on the screen (the checklist row), not one per mention');
  const RW = await import('../src/brain/setup-install/words.js');
  const uo = RW.REASONS.upload_only;
  ok(!/upload_only/.test(uo[0] + uo[1]) && /Customize › Skills › Upload a skill/.test(uo[0]) && /download/.test(uo[0]), 'the installer\'s own words say where, with no code word', uo);
}

section('§18 UX1-5 the harness list covers every harness found here, and "Other agent harnesses ›" is a press');
{
  const list = HARN.map((h) => (h.id === 'claude-code' ? { ...h, detected: 'used' } : h));
  const p = M.harnessPick(list, null);
  ok(p.found.map((h) => h.id).join() === 'codex,claude-desktop,cursor,claude-code', 'a harness that used The Curator here is listed with the found ones (after running, installed)', p.found.map((h) => h.id).join());
  ok(p.found.find((h) => h.id === 'claude-code').word === 'used here lately', '…said as "used here lately"');
  ok(Object.values(M.FOUND_WORDS).every((w) => !/connect/i.test(w)), 'no found word says "connected"');
  const html = panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: list, harness: 'codex' } });
  ok(/>On this computer</.test(html) && html.includes(M.FOUND_NOTE), 'the head says "On this computer" and that a found-only harness is not connected');
  // A harness Home lists as in use now / open now IS connected: it is said so, and the note
  // never describes it (it is shown only while a not-connected row is in the list).
  const live = HARN.map((h) => (h.id === 'codex' ? { ...h, live: 'inUseNow' } : h.id === 'cursor' ? { ...h, live: 'openNow' } : h));
  const pl = M.harnessPick(live, null);
  ok(pl.found.find((h) => h.id === 'codex').word === 'connected · in use now', '§18 an in-use harness reads "connected · in use now"');
  ok(pl.found.find((h) => h.id === 'cursor').word === 'connected · open now', '§18 an open harness reads "connected · open now"');
  ok(pl.found.every((h) => !/running now/.test(h.word) || !h.connected), '§18 a connected row never says "running now"');
  ok(pl.found.find((h) => h.id === 'claude-desktop').word === 'installed', '§18 the rest keep "installed"');
  ok(pl.found.slice(0, 2).every((h) => h.connected) && pl.found[0].id === 'codex', '§18 connected rows come first, in use before open');
  ok(pl.note === true && panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: live, harness: 'codex' } }).includes(M.FOUND_NOTE), '§18 the note shows while a not-connected row is listed');
  const allLive = HARN.map((h) => ({ ...h, detected: 'running', live: 'inUseNow' }));
  const pa = M.harnessPick(allLive, null);
  ok(pa.note === false && !panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: allLive, harness: 'codex' } }).includes(M.FOUND_NOTE), '§18 when every found row is connected there is no "not connected" note');
  ok(!/not connected/i.test(Object.values(M.LIVE_WORDS).join(' ')) && /not connected/.test(M.FOUND_NOTE) && /Setup connects it next/.test(M.FOUND_NOTE), '§18 the note speaks of the not-connected rows only');
  const more = (/<button[^>]*id="su-h-others"[^]*?<\/button>/.exec(html) || [''])[0];
  ok(/<b>Other agent harnesses<\/b>/.test(more) && /<svg[^]*<svg/.test(more), '"Other agent harnesses" with a chevron, as a press', noSvg(more));
  ok(!/Others…/.test(html), 'never the bare "Others…"');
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

section('§20 UX1-7 one vocabulary: "To do / Done" in Setup, "Needs you" on Home; the count says why it grew');
{
  for (const pro of [false, true]) {
    const t = visible(panelHtml(OV, { pro }));
    ok(!/Needs you/.test(t), (pro ? 'Pro' : 'Simple') + ': the Setup panel never says "Needs you"', (t.match(/.{0,40}Needs you.{0,40}/) || [''])[0]);
    ok(/To do/.test(t), (pro ? 'Pro' : 'Simple') + ': a section that needs the person says "To do"');
  }
  const done = { ...OV, ready: 4, counted: 4, next: null, sections: OV.sections.map((x) => (x.counted ? { ...x, state: 'ready' } : x)) };
  const dm = M.panelModel(done, {});
  ok(dm.next === 'Every Setup section is done. Home lists anything else that needs you.' && !/Everything here is ready/.test(panelHtml(done, {})), 'all done: "Every Setup section is done…", never "Everything here is ready"', dm.next);
  const note = M.countNote(OV);
  const abTitle = OV.sections.find((x) => x.id === 'agents-brain').title;
  ok(OV.counted === 4 && note === abTitle + ' counts since you made a project.', 'of 4: the head says why ("Agents’ brain counts since you made a project.")', note);
  ok(visible(panelHtml(OV, {})).includes(note), '…and the panel shows it');
  ok(M.countNote(FIRST) === '', 'a first run (the base sections only) says nothing extra');
  const team = JSON.parse(JSON.stringify(OV)); Object.assign(team.sections.find((x) => x.id === 'team'), { shown: true, counted: true });
  ok(/brain counts since you joined a Shared Brain/.test(M.countNote(team)), 'Team\'s brain joining is said too', M.countNote(team));
  ok(/<span class="visually-hidden">: To do<\/span>/.test(panelHtml(FIRST, {})), 'a needs-you row says "To do" to a screen reader');
}

section('§21 UX1-8 step state: harness radios, no numbered sections, one meaning for close');
{
  const html = panelHtml(OV, { open: 'connect', connect: { step: 1, harnesses: HARN, harness: 'codex' } });
  const rows = [...html.matchAll(/<button type="button" class="su-opt[^"]*" role="radio"[^>]*data-su-act="harness"[^>]*>([^]*?)<\/button>/g)];
  ok(rows.length >= 3 && rows.every((r) => /^<span class="su-radio" aria-hidden="true"><\/span>/.test(r[1])), 'every harness row wears the purposes\' radio', rows.length);
  const all = panelHtml(OV, { showReady: true });
  const heads = [...all.matchAll(/<button type="button" class="su-sec-h"[^>]*>([^]*?)<\/button>/g)];
  ok(heads.length >= 5 && heads.every((x) => /^<span class="(kit-brain-tile|su-n)/.test(x[1])), 'every section head starts with a tile', heads.length);
  ok(!/<span class="su-n"[^>]*>\s*\d+\s*<\/span>/.test(all) && (all.match(/<span class="su-n"/g) || []).length >= 1, 'no section is numbered (a glyph tile, or a brain tile)');
  ok(M.SETUP_WORDS.dismiss === 'Close Setup' && /aria-label="Close Setup"/.test(all) && /id="su-dismiss"/.test(all) && />Close Setup</.test(all), 'the × and the footer are both "Close Setup"');
  ok(all.includes(M.SETUP_WORDS.reopen) && !/Dismiss/.test(all), 'the footer says where it comes back from; "Dismiss" is gone');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

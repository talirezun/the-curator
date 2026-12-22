// views/setup/wire.js — THE SETUP PANEL, live (v4.17.0, package F; contract
// §3, §3.8; pictures s01–s08).
//
// SHELL-LEVEL, NOT VIEW-LEVEL: the panel survives navigate() — its job is to
// point at other places — so it is mounted once from app.js's boot() into the
// docked region `#setup-dock` (index.html) and is never closed by a view's
// teardown.
//
// NON-MODAL: a labelled region, no scrim, no role="dialog", no aria-modal, no
// focus trap. The page beside it stays live (`body.setup-docked` reserves its
// width, shell.css; under 640 px of page it overlays). It never steals focus
// on the automatic path; a press that opens it moves focus to its title, and
// closing it hands focus back to the control that opened it — never to <body>
// — and keeps the page's scroll.
//
// ONE SOURCE: `GET /api/setup/connect/overview` (v2, per computer) is read
// here and only here; the rail's Setup ring and the panel head are painted
// from that one reading through `onSetupOverview`. An item's drill-in reads
// `GET /api/setup/connect/item?id=…` (A1: every item reachable inside Setup).
//
// THE DOOR (contract §3.8): every page opens Setup through `openSetupAt({
// section, item?, flow?, step?, args?, from? })` (re-exported by app.js; the
// `curator:open-setup` event carries the same target). A door opens the
// panel at 420 px in both layouts with ONE sticky head line. After every
// completed step the panel fires `curator:setup-changed` ({section, item,
// flow}); every page re-reads on it.
//
// WRITES: only through the flows (views/setup/flows/*), each through its
// existing route's gate; and the person's own choices through
// `POST /api/config/ui-state {setup}` and `PUT /api/setup/connect/goals`.

import { navigate, afterViewMount, requestDomain, requestDomainFold, ADD_SOURCES_FOLD, requestSettingsSection, currentMountToken } from '../../app.js';
import { requestProject, viewedProject, VIEWED_PROJECT } from '../memory.js';
import { loadUiState, durableStorage } from '../../shared/ui-state.js';
import { isPro, onProChange } from '../../shared/pro.js';
import { panelHtml, liveLine, sectionBodyHtml, unreadHtml } from './page.js';
import { placeOf, treeRows, treeHtml, treeKey, projectRows, placeAfter, groupOfRow, rowId, TREE_WORDS } from './tree.js';
import { widePanelHtml, leftHtml, projectHtml, agentHtml, flowHtml as wideFlowHtml, doorWords, joinHtml } from './wide.js';
import { confirmThen } from '../../shared/confirm.js';
import { patchInPlace } from '../../shared/morph.js';
import { projectMenu } from '../../shared/project-actions.js';
import { writeClipboard, copyPress, markCopied, repaintCopied } from '../../shared/copy.js';
import { leftModel, nextCard, railLeft, commitOf, commitWaits } from './left.js';
import { levelHead, levelOneHtml, itemPageHtml, recentPageHtml, teamProjectOf, crumbHtml, heldHtml, doneLinesHtml, cardHtml, cardText, needCardHtml, hiddenHtml, HIDE_TEXT, LEVEL_TEXT, REMOVE_TEXT, esc as escL } from './level.js';
import { setupFigure, shouldAutoOpen, setupNeed, planModel, allItems, OVERVIEW_POLL_MS, overviewPollDelay, overviewAskAgain, overviewTickAllowed, orchestrateLine, teamLine } from './model.js';
import { setupTarget, itemGone, FALLBACK_WORDS } from './target.js';
import { drillModel, factsOf, findItem } from './items.js';
import { TEAM_SETUP, SKILLS_BOTH_NOW, refusalWords as plainRefusal } from '../../shared/words.js';
import { FLOWS, pageDoorOf, PAGE_DOOR_FLOWS, LANE_CARD } from './flows/index.js';
import { connectHead, listProjects } from './flows/connect.js';
import { continuePrompt } from '../projects/model.js';

const BASE = '/api/setup/connect';
const LEGACY_DISMISS_KEY = 'curator-next-onboarding-dismissed-v1';
const DOCK_ID = 'setup-dock';
const DOCK_CLASS = 'setup-docked';
// A33 (v4.17.1; the wide form is v4.20.0's, F47–F50): the panel's ONE width
// toggle. The choice lives on the server, this computer only (GET/POST
// /api/config/setup-dock → .curator-config.json `setupDock`, the ui-detail
// pattern), so the Electron window and a browser tab agree. A localStorage
// MIRROR paints the first frame (pro.js's pattern); its fail-safe is NORMAL.
//
// NARROW AND WIDE ARE TWO FORMS OF ONE STATE (S.page, S.view, S.flow): wide is
// the whole work area beside the rail, the tree on the left and the branch on
// the right (tree.js, wide.js). `paintForm` is the one place that changes the form.
const WIDE_CLASS = 'setup-wide';
/** Below this the form is narrow in the markup too, and shell.css draws no toggle. */
const WIDE_MEDIA = '(min-width: 800px)';
const DOCK_PREF_ROUTE = '/api/config/setup-dock';
export const DOCK_PREF_MIRROR_KEY = 'curator-next-setup-dock';
export const SETUP_CHANGED = 'curator:setup-changed';
export const OPEN_SETUP = 'curator:open-setup';

const S = {
  open: false, overview: null, loading: false, failed: false,
  ui: { dismissed: false, agentsOnly: false, messaging: null },
  sectionOpen: null, door: false,
  view: null,                 // { section, kind: 'list'|'item'|'flow', item?, ans?, outcome?, notice?, idle? }
  flow: null,                 // { id, mod, st, target, parent }
  filter: {}, foldOpen: {}, keyWhere: false,
  returnFocusTo: null, scrollY: null,
  // v4.17.1 (package UI, A31): the two levels.
  page: null,                 // null = level 1 · {kind:'item', key} · {kind:'fixall'} · {kind:'recent'} · {kind:'section', section}
  card: null,                 // the key of the card whose flow is open on the page
  done: [],                   // this visit's outcome lines, newest first: {id, text, kind, runIds}
  plan: null, planAt: 0,      // POST /api/setup/instructions-all/plan (what is older, what is a team's)
  settled: new Set(),
  checking: false, runs: null, facts: null, backTo: null, lastPressed: null,
  orch: null,                 // v4.18.0: {key, data} — a project page's Tasks answer (its Orchestrate line)
  team: null,                 // v4.19.0: {key, data} — how a project's page stands with other people (GET /api/team/…; local only)
  seen: '', entry: null,
  held: null,                 // v4.19.0 (F16/F18): the project whose unfinished work kept the panel where it is when a sidebar press asked for another
  wide: false, wideSeq: 0,    // A33: the panel is wide on this computer (server value, mirrored)
  // v4.20.0 — the wide form.
  form: false,                // the form on screen now: true = wide
  aside: false,               // this visit only: a page was opened, so Setup stands narrow beside it (the choice `wide` stays)
  chosen: null,               // the project chosen in the tree ('project:…'): × and Escape land on its page
  need: null,                 // F63: the need a door was pressed for: {key, flow, cls, title, line, doneId}; first on its branch until the person goes elsewhere
  arrival: null,              // {known, first} — a page is being opened: what Agents' brain says of its project meanwhile is not a choice
  dm: null, dmAsking: null,   // {key, ans} — the chosen project's or agent's GET /item answer
  shut: {}, treeFocus: null, row: null, moved: false,
  settling: false,            // a step was just finished and the overview is being read again: no next step is offered yet
  eager: false,               // a door opened this branch: its main button gets the focus once its change is read
  still: false,               // a press in the tree: the focus stays there
  ghAsked: false,             // GitHub access is on screen and GitHub was asked for this visit
  mainTop: null, grab: false, backing: false, runsAsking: false,
};
const SETTLED_KEY = 'curator-setup-team-settled-v1';
// v4.21.0 (F1): the browser's old note of what waits to be committed, removed once here; the row is read from facts now.
const OLD_COMMIT_KEY = 'curator-setup-commit-v1';
/** v4.17.1 (UI2, 03a → 03b): the project whose agent instructions were updated first here — after it, ONE card covers the rest. */
const SEEN_KEY = 'curator-setup-instructions-seen-v1';
function readWideMirror() { try { const ls = store(); return !!ls && ls.getItem(DOCK_PREF_MIRROR_KEY) === 'wide'; } catch { return false; } }
function writeWideMirror(on) { try { const ls = store(); if (ls) ls.setItem(DOCK_PREF_MIRROR_KEY, on ? 'wide' : 'normal'); } catch { /* cosmetic only */ } }

// ── The form (v4.20.0) ──────────────────────────────────────────────────
const el0 = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
function roomForWide() { try { return typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia(WIDE_MEDIA).matches; } catch { return true; } }
/**
 * Make the form what the state asks for. Wide covers the page, so the page
 * behind it takes no focus and no press (`inert`) and stays as it is, its
 * scroll place included. The reader's own place (#reader-root) stays live: a
 * drawer opens above Setup. Called before anything gives focus back to the page.
 */
function paintForm() {
  const on = S.open && S.wide && !S.aside && roomForWide();
  if (on === S.form || typeof document === 'undefined' || !document.body) return;
  S.form = on;
  document.body.classList.toggle(WIDE_CLASS, on);
  const main = el0('main');
  if (on && main) S.mainTop = main.scrollTop;
  for (const id of ['sidebar', 'view-root']) {
    const el = el0(id);
    if (!el) continue;
    if (on) { if (el.contains(document.activeElement)) S.grab = true; el.setAttribute('inert', ''); } else el.removeAttribute('inert');
  }
  if (on) {
    S.row = null;
    // The same project or agent reached through its section is its own branch here.
    if (!S.flow && S.view && S.view.kind === 'item' && isOne(S.view.item)) { S.page = { kind: 'item', key: S.view.item }; S.view = null; }
    enterHistory();
  } else {
    if (main && S.mainTop !== null) main.scrollTop = S.mainTop;
    S.mainTop = null; S.eager = false;
    leaveHistory();
  }
}
const isOne = (id) => /^(project|harness):/.test(String(id || ''));

// BACK. The app has no history of its own, so Back would leave it (a browser tab). While Setup is wide it holds
// ONE entry, and Back makes it narrow. Any other way out of the wide form takes the entry away again.
const WIDE_ENTRY = 'curatorSetupWide';
const hist = () => (typeof window !== 'undefined' && window.history && typeof window.history.pushState === 'function' ? window.history : null);
const ourEntry = (h) => !!(h.state && typeof h.state === 'object' && h.state[WIDE_ENTRY]);
function enterHistory() {
  const h = hist();
  // `backing`: the last entry is still on its way out; onBack puts this one in when it has gone.
  if (!h || S.backing || ourEntry(h)) return;
  try { h.pushState(Object.assign({}, h.state, { [WIDE_ENTRY]: true }), ''); } catch { /* Back then leaves as it always did */ }
}
function leaveHistory() {
  const h = hist();
  if (!h || S.backing || !ourEntry(h)) return;
  S.backing = true;
  try { h.back(); } catch { S.backing = false; }
}
function onBack() {
  if (S.backing) { S.backing = false; if (S.form) enterHistory(); return; }
  if (!S.form) return;
  S.aside = true; paintForm(); render();
}

/**
 * A page is being opened (app.js navigate(): the rail, "Open the project", any door): Setup makes room. It
 * stands narrow beside the page with its place kept; the stored choice stays, and the toggle brings the wide form back.
 */
export function setupStepAside(view) {
  if (!S.open) return;
  // Agents' brain says its project once more while it is torn down, and again when it opens: neither is a choice (followProject).
  const v = viewedProject();
  S.arrival = { known: v ? 'project:' + v.domain + '/' + v.project : '', first: S.form && view === 'memory' && !v };
  if (!S.form) return;
  S.aside = true; S.chosen = null;
  S.mainTop = null;   // another page: there is no scroll place to give back
  paintForm(); render();
}
/** The server's answer wins over the mirror, unless a press came after this read began. */
async function readWide() {
  const my = ++S.wideSeq;
  try {
    const j = await getJson(DOCK_PREF_ROUTE);
    if (my !== S.wideSeq || !j || (j.setupDock !== 'wide' && j.setupDock !== 'normal')) return;
    const on = j.setupDock === 'wide';
    writeWideMirror(on);
    if (on !== S.wide) { S.wide = on; paintForm(); render(); }
  } catch { /* the mirror stands */ }
}
/** The toggle's press: the screen answers at once; the server records it. A refusal keeps
 *  this visit's width (nothing but the screen is at stake) and the next open re-reads it. */
function setWide(on) {
  const was = S.wide;
  S.wideSeq++;
  S.wide = on === true;
  S.aside = false;
  paintForm();
  render();
  if (S.wide === was) return;   // the choice stands; only this visit had stepped aside
  writeWideMirror(S.wide);
  sendJson('POST', DOCK_PREF_ROUTE, { setupDock: S.wide ? 'wide' : 'normal' }).catch(() => null);
}
function store() { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch { return null; } }
function loadLocal() {
  const ls = store();
  if (!ls) return;
  // The team choices live on the SERVER now (readTeamLeft below); an older
  // browser list is only read here to be sent there once (the migration).
  try { const a = JSON.parse(ls.getItem(SETTLED_KEY) || '[]'); if (Array.isArray(a)) for (const k of a) if (typeof k === 'string' && TEAM_KEY_RE.test(k)) S.settled.add(k); } catch { /* none */ }
  try { ls.removeItem(OLD_COMMIT_KEY); } catch { /* */ }
  try { const v = ls.getItem(SEEN_KEY); S.seen = typeof v === 'string' ? v.slice(0, 120) : ''; } catch { S.seen = ''; }
}
function saveLocal() {
  const ls = store();
  if (!ls) return;
  try { if (S.seen) ls.setItem(SEEN_KEY, S.seen); } catch { /* */ }
}
// v4.17.1: "Leave it as it is" settles a team project for good ON THIS COMPUTER —
// kept by the server (POST /api/setup/instructions-all/team-left, user data,
// never synced), so a fresh browser profile never asks again.
const TEAM_LEFT = '/api/setup/instructions-all/team-left';
const TEAM_KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}$/i;
async function readTeamLeft() {
  let local = [];
  try { const ls = store(); const a = ls ? JSON.parse(ls.getItem(SETTLED_KEY) || '[]') : []; local = Array.isArray(a) ? a.filter((k) => typeof k === 'string' && TEAM_KEY_RE.test(k)) : []; } catch { local = []; }
  try {
    const j = await getJson(TEAM_LEFT);
    const server = j && j.ok !== false && Array.isArray(j.left) ? j.left : null;
    if (!server) return;
    for (const k of server) if (typeof k === 'string') S.settled.add(k);
    // The migration: what only this browser knew goes to the server once, then leaves the browser.
    const missing = local.filter((k) => !server.includes(k));
    const r = missing.length ? await sendJson('POST', TEAM_LEFT, { keys: missing }) : { ok: true };
    if (r && r.ok !== false) { try { const ls = store(); if (ls) ls.removeItem(SETTLED_KEY); } catch { /* */ } }
  } catch { /* the browser's own list stands until the server answers */ }
}
function saveTeamLeft(keys) {
  if (!keys.length) return Promise.resolve(null);
  return sendJson('POST', TEAM_LEFT, { keys }).catch(() => null);
}

/** The request a commit card's press is about: one project's ('project:<domain>/<project>'), or all of them. */
const commitAsked = (key) => { const m = setupLeftNow(); return key ? commitOf(m, key) : m.items.find((i) => i.key === 'commit') || null; };
/** WHAT IS LEFT on this computer (views/setup/left.js) — the one answer the head, the rail and Home read. */
export function setupLeftNow() { return leftModel(S.overview, { plan: S.plan, settled: S.settled }); }
/** The rail's figure: {known, left, red}. */
export function setupLeftFigure() { return railLeft(setupLeftNow()); }
const subs = new Set();
let ovTimer = null;
let bound = false;
let docBound = false;

function dock() { return typeof document !== 'undefined' ? document.getElementById(DOCK_ID) : null; }

async function readJson(res) {
  const ct = String((res.headers && res.headers.get && res.headers.get('content-type')) || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  try { return await res.json(); } catch { return null; }
}
async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  return readJson(res);
}
async function sendJson(method, url, body) {
  // The gate requires the page's own Origin; a same-origin fetch sends it.
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body || {}) });
  const j = await readJson(res);
  if (j && typeof j === 'object') return j;
  // A route that is not on this build (404 HTML) → null: the flow says so.
  if (res.status === 404) return null;
  return { ok: false, words: { simple: 'The Curator did not answer. Nothing was changed.', pro: 'HTTP ' + res.status + ' with no JSON body.' } };
}

// ── The one reading ─────────────────────────────────────────────────────

/** The last overview (null until read). */
export function setupOverview() { return S.overview; }
/** The figure every surface paints (one source). */
export function setupFigureNow() { return setupFigure(S.overview); }
/** What Home's Needs-you row needs (s05b; P1 draws it): {title, sub, section, target} | null. */
export function setupNeedNow() { return setupNeed(S.overview); }
/** Subscribe to every new reading: cb(overview, figure). Returns an unsubscribe. */
export function onSetupOverview(cb) {
  if (typeof cb !== 'function') return () => {};
  subs.add(cb);
  return () => subs.delete(cb);
}
/** v4.21.0: Setup's first WHOLE reading (the overview and, when a folder is set, the instructions plan)
 *  has been told to every surface. Home waits for this, not for the overview alone: the plan landing a
 *  moment later added rows above Who is working where and moved it (e2e-home's layout shift, 0.233). */
let told = false;
export function setupTold() { return told; }
function notify() {
  told = true;
  const f = setupFigure(S.overview);
  const left = setupLeftNow();
  for (const cb of Array.from(subs)) { try { cb(S.overview, f, left); } catch (e) { try { console.error('[setup] listener failed', e); } catch { /* */ } } }
}

let readSeq = 0;
// v4.17.1 (E5): SINGLE FLIGHT. A read asked while one is in flight is not a
// second request: it is ONE more read after the current one lands (so a
// caller that asks after a write still gets a reading made after it), and
// every caller in between shares that one.
let inFlight = null;
let again = null;
/** Read the overview again and repaint every surface that shows it. */
export function refreshSetup(o) {
  if (inFlight) {
    if (!again) again = inFlight.then(() => { again = null; return refreshSetup(o); }, () => { again = null; return refreshSetup(o); });
    return again;
  }
  inFlight = readOverviewOnce(o).finally(() => { inFlight = null; });
  return inFlight;
}
async function readOverviewOnce(o) {
  const my = ++readSeq;
  S.loading = !S.overview;
  // The poll's own reading (o.quiet) is the person's no more than a clock's: it shows no "Checking…",
  // and one that brings nothing new paints nothing (v4.20.0: two paints of the panel and of Home
  // behind it every 20 s were most of what an untouched Setup cost to draw).
  const quiet = !!(o && o.quiet);
  // D3: the kept state stays on screen; only "Checking…" appears at the end of the head's sentence.
  if (!quiet && S.overview && S.open && !S.checking) { S.checking = true; render(); }
  const before = S.form || quiet ? overviewSig(S.overview) : null;
  const planBefore = quiet ? JSON.stringify(S.plan) : null;
  const projectsBefore = S.open && S.overview ? projectKeys() : [];
  try {
    const j = await getJson(BASE + '/overview' + (S.ui.agentsOnly ? '?agentsOnly=1' : ''));
    if (my !== readSeq) return S.overview;
    if (j && j.ok !== false && Array.isArray(j.sections)) { S.overview = j; S.failed = false; } else if (!S.overview) S.failed = true;
  } catch { if (my === readSeq && !S.overview) S.failed = true; }
  S.loading = false;
  await refreshPlan(!!(o && o.plan)).catch(() => {});
  if (my === readSeq) S.checking = false;
  if (o && o.settled === true) S.settling = false;
  if (quiet && before !== null && overviewSig(S.overview) === before && JSON.stringify(S.plan) === planBefore) { askAgainWhileChecking(); return S.overview; }
  notify();
  if (S.open) keepPlace(projectsBefore);
  if (S.open) render();
  // Wide: the branch's parts come from its own reading, so they are read again when this one brought something new.
  if (S.form && S.page && S.page.kind === 'item' && before !== null && overviewSig(S.overview) !== before) loadLine(S.page.key).catch(() => {});
  askAgainWhileChecking();
  return S.overview;
}
/** Some project is still being checked: read once more soon (model.js overviewAskAgain), panel open or closed. */
let askTimer = null;
let asked = 0;
function askAgainWhileChecking() {
  if (askTimer) { clearTimeout(askTimer); askTimer = null; }
  const ms = overviewAskAgain(S.overview, asked);
  if (ms === null) { if (overviewAskAgain(S.overview, 0) === null) asked = 0; return; }
  askTimer = setTimeout(() => { askTimer = null; asked++; refreshSetup().catch(() => {}); }, ms);
}

let planFlight = null;
/** The all-projects instructions plan (which files are older, which are a team's). Kept 60 s; single flight. */
async function refreshPlan(force) {
  if (!force && S.plan && Date.now() - S.planAt < 60000) return S.plan;
  if (planFlight) return planFlight;
  const hasFolder = (S.overview && Array.isArray(S.overview.sections) ? S.overview.sections : []).some((sec) => sec && sec.id === 'agents-brain' && allItems(sec).some((i) => i && i.folderSet === true));
  if (!hasFolder) { S.plan = null; S.planAt = Date.now(); return null; }
  planFlight = (async () => {
    try {
      const j = await sendJson('POST', '/api/setup/instructions-all/plan', {});
      if (j && j.ok !== false && Array.isArray(j.projects)) { S.plan = j; S.planAt = Date.now(); }
    } catch { /* the overview's own needs stand */ }
    finally { planFlight = null; }
    return S.plan;
  })();
  return planFlight;
}

// ── The person's choices (ui-state, validated by the server's allow-list) ──

async function readSetupState() {
  try {
    const j = await getJson('/api/config/ui-state');
    const s = j && j.setup && typeof j.setup === 'object' ? j.setup : null;
    if (s) S.ui = { dismissed: s.dismissed === true, agentsOnly: s.agentsOnly === true, messaging: s.messaging === 'agentlink' || s.messaging === 'copy' ? s.messaging : null };
  } catch { /* the defaults stand: not dismissed, not agents-only */ }
}
function saveSetupState(patch) {
  Object.assign(S.ui, patch);
  return fetch('/api/config/ui-state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setup: patch }) }).catch(() => null);
}
async function legacyDismissed() {
  try { await loadUiState(); return durableStorage().getItem(LEGACY_DISMISS_KEY) === '1'; } catch { return false; }
}

// ── Open / close / toggle ───────────────────────────────────────────────

export function isSetupOpen() { return S.open; }

/**
 * Open the panel. `focus: true` (a press) moves focus to its title; the
 * automatic first-run open never does. `from` is the id of the control to
 * hand focus back to on close; `door: true` = a page's door opened it (one
 * sticky head line).
 */
export function openSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d) return;
  bindOnce();
  if (typeof opts.from === 'string' && opts.from) S.returnFocusTo = opts.from;
  else if (!S.open) S.returnFocusTo = 'rail-setup';
  if (typeof opts.section === 'string') S.sectionOpen = opts.section;
  if (!S.open) {
    S.door = opts.door === true;
    S.scrollY = typeof window !== 'undefined' ? window.scrollY : null;
    S.open = true;
    d.hidden = false;
    S.wide = readWideMirror(); S.aside = false; S.chosen = null;
    document.body.classList.add(DOCK_CLASS);
    paintForm();
    readWide().catch(() => {});
    paintToggles();
    refreshSetup().catch(() => {});
    startOverviewPoll();
  } else if (opts.door === false) S.door = false;
  render();
  if (opts.focus === true) {
    const t = document.getElementById('su-title');
    if (t) t.focus({ preventScroll: true });
  }
}

/**
 * Close the panel; focus goes back to the control that opened it; the page keeps its scroll.
 * `land` (× and Escape, v4.20.0): a project chosen in the wide form's tree is where the person is now, so its
 * page opens; with none chosen, or that page open already, the page is there as it was.
 */
export function closeSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d || !S.open) return;
  const hadFocus = d.contains(document.activeElement);
  const at = S.form && opts.land === true && S.chosen === placeNow().row ? S.chosen : null;
  const v = at ? viewedProject() : null;
  const land = at && !(v && at === 'project:' + v.domain + '/' + v.project) ? at.slice(8).split('/') : null;
  stopFlow();
  S.open = false; S.door = false; S.view = null;
  // The outcome lines live while Setup is open; after that, Undo is in Recent changes.
  S.page = null; S.card = null; S.done = []; S.facts = null; S.need = null;
  S.dm = null; S.dmAsking = null; S.runs = null; S.chosen = null; S.aside = false; S.settling = false; S.treeFocus = null; S.shut = {}; delete S.filter.tree; S.grab = false; S.arrival = null;
  paintForm();   // before the focus goes back: nothing in an inert page can take it
  d.hidden = true;
  d.innerHTML = '';
  document.body.classList.remove(DOCK_CLASS);
  stopOverviewPoll();
  paintToggles();
  if (!S.ui.dismissed) saveSetupState({ dismissed: true });
  if (hadFocus || opts.focus === true) {
    // The page that opens takes the focus when it is there; until then the rail's Setup holds it.
    const back = (!land && S.returnFocusTo && document.getElementById(S.returnFocusTo)) || document.getElementById('rail-setup');
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
  if (S.scrollY !== null && typeof window !== 'undefined' && typeof window.scrollTo === 'function') { try { window.scrollTo(window.scrollX, S.scrollY); } catch { /* */ } }
  if (land) { requestProject(land[0], land[1]); openPageNow('memory'); }
}
/** Open a page and put the focus in it: the control that was pressed is gone with the wide form. */
function openPageNow(view) { navigate(view); afterViewMount(() => { const m = el0('main'); if (m) m.focus({ preventScroll: true }); }); }

/** The first text field in the open step that holds something the person typed and nothing has saved, or null. */
function typedField() {
  const f = S.flow;
  const d = dock();
  if (!f || !d || (typeof f.mod.idle === 'function' && f.mod.idle(f.st) === true)) return null;
  return Array.from(d.querySelectorAll('.su-flow input[id], .su-flow textarea[id]')).find((el) => {
    const type = String(el.type || el.getAttribute('type') || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio' || type === 'hidden') return false;
    // `first`: what it held before the person wrote in it (a step may draw their words back after a refusal).
    const first = f.first && Object.prototype.hasOwnProperty.call(f.first, el.id) ? f.first[el.id] : String(el.getAttribute('value') || '');
    return String(el.value || '') !== first;
  }) || null;
}
/** Typed text is never lost without a word (v4.20.0, both forms): ask first, as the reader does. Keep editing puts the focus back in the field. */
function askThen(go, message) {
  const el = typedField();
  if (!el) { go(); return; }
  const id = el.id;
  confirmThen({ title: 'Discard what you typed?', message, confirmLabel: 'Discard', cancelLabel: 'Keep editing', tone: 'danger',
    onCancel: () => { focusId(id); }, onConfirm: go }).catch((err) => { try { console.error('[setup] the question failed', err); } catch { /* */ } });
}
/** ×, Escape and the rail's second press: one way out. */
function leaveSetup() { askThen(() => closeSetup({ focus: true, land: true }), 'Setup holds text you typed that is not saved. Closing Setup loses it.'); }

/** The rail's press: one press opens, a second closes. */
export function toggleSetup(fromId) {
  if (S.open) leaveSetup();
  else openSetup({ focus: true, from: fromId || 'rail-setup' });
}

function paintToggles() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-setup-toggle]').forEach((b) => {
    b.setAttribute('aria-expanded', S.open ? 'true' : 'false');
    b.classList.toggle('is-open', S.open);
  });
}
/** The rail calls this after a rebuild, so aria-expanded is right at once. */
export function paintSetupToggles() { paintToggles(); }

/**
 * Boot (app.js): read the person's choices and the overview, paint the rail,
 * and open BY ITSELF only for a new person (model.shouldAutoOpen). Never throws.
 */
export async function initSetup() {
  try {
    bindDoc();
    bindOnce();
    loadLocal();
    await Promise.all([readSetupState(), readTeamLeft()]);
    const [ov, legacy] = await Promise.all([refreshSetup(), legacyDismissed()]);
    if (!S.open && shouldAutoOpen({ dismissed: S.ui.dismissed, legacyDismissed: legacy, overview: ov })) openSetup({ focus: false });
  } catch (err) {
    try { console.error('[setup] first-run check failed', err); } catch { /* */ }
  }
}

// v4.17.1 (E5): the poll YIELDS. Every 20 s while the panel is open with no
// flow on screen; a tick is skipped while the page is hidden or the window is
// not focused, and never starts while a read is in flight; after two readings
// in a row that changed nothing it backs off to 60 s (a change brings it back
// to 20 s). Pure timing in model.js overviewPollDelay / overviewTickAllowed (tested).
let ovUnchanged = 0;
let ovLastSig = null;
let ovGen = 0;
function overviewSig(ov) {
  try { return JSON.stringify(ov, (k, v) => (k === 'keptAt' || k === 'checkedAt' || k === 'now' ? undefined : v)); } catch { return null; }
}
function startOverviewPoll() {
  stopOverviewPoll();
  ovUnchanged = 0; ovLastSig = overviewSig(S.overview);
  const gen = ++ovGen;
  const tick = async () => {
    if (gen !== ovGen) return;
    ovTimer = null;
    const doc = typeof document !== 'undefined' ? document : null;
    const allowed = overviewTickAllowed({
      // A preview Setup opened by itself is no work of the person's: the reading goes on.
      open: S.open, flow: untouched(S.flow) ? null : S.flow, hidden: !!(doc && doc.hidden),
      focused: doc && typeof doc.hasFocus === 'function' ? doc.hasFocus() : true, busy: !!inFlight,
    });
    if (allowed) {
      await refreshSetup({ quiet: true }).catch(() => {});
      const sig = overviewSig(S.overview);
      ovUnchanged = sig !== null && sig === ovLastSig ? ovUnchanged + 1 : 0;
      ovLastSig = sig;
      if (oldPreview(S.flow)) readPreviewAgain(S.flow).catch(() => {});
    }
    if (S.open && gen === ovGen) ovTimer = setTimeout(tick, overviewPollDelay(ovUnchanged));
  };
  ovTimer = setTimeout(tick, OVERVIEW_POLL_MS);
}
function stopOverviewPoll() { ovGen++; if (ovTimer) { clearTimeout(ovTimer); ovTimer = null; } }

// ── THE DOOR (contract §3.8) ────────────────────────────────────────────

/**
 * Open Setup at a section, an item, a flow and its step. Every page calls
 * only this (or fires `curator:open-setup` with the same target). Unknown flow
 * → the section; an item that is gone → the section and "That project is no
 * longer listed"; already done → the item with "Already done on this computer".
 */
let openSeq = 0;
export async function openSetupAt(raw) {
  // v4.19.0 (F18): a sidebar row's status word never throws unfinished work away: the
  // panel stays, and says whose work it is (a press on that same project's own word only goes back to it).
  if (raw && typeof raw === 'object' && raw.keepWork === true && S.open && workInProgress()) {
    S.held = shownProject() === raw.item ? null : shownTitle();
    render();
    focusId('su-held') || focusFirstField() || focusId('su-title');
    return;
  }
  const mine = ++openSeq;
  S.chosen = null; S.arrival = null;
  // v4.17.1: Home's "changes to commit" row opens its own card (level 2).
  if (raw && typeof raw === 'object' && raw.left === 'commit') {
    openSetup({ focus: true, from: typeof raw.from === 'string' ? raw.from : undefined });
    stopFlow(); S.page = { kind: 'item', key: 'commit' }; S.card = null; render(); focusId('su-commit-copy') || focusId('su-level-back');
    return;
  }
  const t = setupTarget(raw);
  const fromPage = !!(raw && typeof raw === 'object' && typeof raw.from === 'string');
  openSetup({ focus: true, from: t.from || undefined, door: fromPage ? true : undefined, section: t.section || undefined });
  if (!S.overview) await refreshSetup().catch(() => null);
  if (mine !== openSeq) return;   // a later door, or a project chosen meanwhile, has the panel
  S.eager = S.form;
  S.need = needOfTarget(t);
  await go(t);
}

// ── SETUP FOLLOWS THE PROJECT (v4.19.0, F16; the owner's design) ────────

/** The pages of one project's Team project. */
const isTeamFlow = (id) => id === 'team' || id === 'team-leave';
/** The project whose OWN page the panel shows ('project:<domain>/<project>'), or null (the first level, an agent, Backup, any other page). */
function shownProject() {
  const pg = S.page;
  if (!S.open || !pg) return null;
  if (pg.kind === 'item' && /^project:/.test(pg.key)) return pg.key;
  // A project's drill-in inside its section (the same page, reached by another door).
  if (pg.kind === 'section' && pg.section === 'agents-brain' && S.view && S.view.kind === 'item' && /^project:/.test(String(S.view.item || ''))) return S.view.item;
  // v4.19.0: "Work with other people" is about one project and its title does not name it, so it never stays beside another one unsaid.
  const a = S.flow && isTeamFlow(S.flow.id) && S.flow.target.args;
  if (a && a.domain && a.project) return 'project:' + a.domain + '/' + a.project;
  return null;
}
/** What the panel names now: the project or agent on its page. */
function shownTitle() {
  const key = S.page && S.page.kind === 'item' ? S.page.key : '';
  const m = setupLeftNow();
  const line = m.projects.concat(m.agents).find((l) => l.key === key);
  const f = S.flow;
  return line ? line.title : f && f.target && f.target.args && (f.target.args.project || f.target.args.harness) ? String(f.target.args.project || f.target.args.harness) : 'Setup';
}

/**
 * Is there work in the panel a change of page would throw away?
 *   · an Undo is running (its answer still has to be said here);
 *   · a flow is writing (`st.busy`), or the person pressed something inside
 *     it (a choice, "Continue", a refused apply): `flow.touched`;
 *   · a text field in it differs from what the flow drew (typed, not applied).
 * A flow that only OPENED (its preview read, nothing pressed or typed) holds nothing.
 */
function workInProgress() {
  if (S.done.some((d) => d && d.busy)) return true;
  const f = S.flow;
  if (!f) return false;
  // A flow that has said its outcome holds nothing (`idle`): what was pressed there is done.
  if (typeof f.mod.idle === 'function' && f.mod.idle(f.st) === true) return false;
  if (untouched(f)) return false;
  for (let x = f; x; x = x.parent) if (x.touched === true || (x.st && x.st.busy === true)) return true;
  return !!typedField();
}

/**
 * The project on the main page changed (memory.js fires VIEWED_PROJECT after
 * every way of choosing one: a sidebar press, the keyboard, a link, a new
 * project). The panel follows only from a project's own page, never over work
 * in progress, and never takes focus.
 */
function followProject() {
  const from = shownProject();
  const v = viewedProject();
  if (v && S.arrival) {
    const a = S.arrival;
    if ('project:' + v.domain + '/' + v.project === a.known) return;
    S.arrival = null;
    if (a.first) return;   // a page opened beside Setup: the project it opens on is its own, so Setup keeps its place
  }
  if (!from) return;
  if (!v) return;                                  // Agents' brain was left: the panel stays as it is
  const to = 'project:' + v.domain + '/' + v.project;
  if (to === from) { if (S.held) { S.held = null; render(); } return; }
  // v4.19.0 (F21): held, and said, also when the project was chosen by its row. The focus stays on that row; the line is announced.
  if (workInProgress()) { S.held = shownTitle(); render(); return; }
  openSeq++;
  S.backTo = 'su-li-' + to.replace(/[^A-Za-z0-9_-]/g, '-');   // Back lands on this project's line
  openLine(to, { focus: false, top: true });
  // A project this reading does not list yet (just created): read again, then say what is true.
  if (!setupLeftNow().projects.some((l) => l.key === to)) refreshSetup().catch(() => {});
}

/** The flows a branch's own next step already is, by its group (left.js). */
/** The need a target was pressed for (F63), or null. */
const needOfTarget = (t) => (t.valid && isOne(t.item) && NEED_FLOWS.indexOf(t.flow) !== -1 ? Object.assign({ key: t.item, flow: t.flow, target: t, doneId: null, cls: '', title: '', line: '' }, t.need) : null);
/** The steps that fix a need of a project or an agent: a door that names one was pressed for that need. */
const NEED_FLOWS = Object.freeze(['folder', 'instructions', 'skills', 'connect', 'harness']);
const STEP_OF = Object.freeze({ instructions: ['instructions', 'instructions-all'], connect: ['harness', 'connect'], skills: ['skills'], copy: ['folder'], 'team-token': ['team'], report: ['harness', 'connect'] });
/** Inside the panel: a control's own target (the panel stays as it was opened). */
async function go(t) {
  if (!t || !t.section) { render(); return; }
  // v4.19.0: Work with other people is a page of its own (Back leads to its project).
  if (t.valid && isTeamFlow(t.flow)) { startFlow(t); return; }
  // v4.17.1 (A31 "one landing"): an agent or a project → ITS card at level 2.
  if (t.valid && t.item && /^(project|harness):/.test(t.item) && !(t.flow && PAGE_DOOR_FLOWS.indexOf(t.flow) !== -1)) {
    await openLine(t.item);
    const m = setupLeftNow();
    const left = m.items.find((i) => i.key === t.item);
    const isLeft = !!left;
    // A door that names a step the card does not offer by itself (a folder, another agent harness's skills) opens it at once
    // (D5; v4.20.0: a notice lands on ITS fix, also when the branch needs something else too).
    if (t.flow && FLOWS[t.flow] && (!isLeft || (STEP_OF[left.group] || []).indexOf(t.flow) === -1 || (t.need && t.need.cls === 'copy'))) startCardFlow(Object.assign({}, t, { args: Object.assign({}, t.args || {}) }), t.item, { own: true });
    return;
  }
  if (t.valid && t.section === 'agents-brain' && !t.item && !t.flow) { toLevelOne(); return; }
  if (t.valid && t.section === 'connect' && !t.item && !t.flow) { toLevelOne(); return; }
  S.page = { kind: 'section', section: t.section }; S.card = null;
  S.sectionOpen = t.section;
  if (!t.valid) {
    stopFlow();
    S.view = { section: t.section, kind: 'list', notice: t.fallback === 'section' ? FALLBACK_WORDS.section : null };
    render(); focusId('su-sec-' + t.section + '-h');
    return;
  }
  // An item the door named that this computer no longer lists.
  const gone = itemGone(t, S.overview);
  if (gone === true) { stopFlow(); S.view = { section: t.section, kind: 'list', notice: /^project:/.test(t.item) ? FALLBACK_WORDS.gone : FALLBACK_WORDS.goneItem }; render(); return; }
  if (t.flow && PAGE_DOOR_FLOWS.indexOf(t.flow) !== -1) {
    S.view = { section: t.section, kind: 'list' };
    render();
    pageDoor(pageDoorOf(t.flow, t.args), t);
    return;
  }
  if (t.flow && FLOWS[t.flow]) {
    // Already done: the item is ready and the flow fixes it → the item, said.
    const hit = t.item ? findItem(S.overview, t.item) : null;
    if (hit && hit.item.state === 'ready' && ['skills', 'instructions'].indexOf(t.flow) !== -1 && !(t.flow === 'skills' && ['part', 'missing', 'older'].indexOf(hit.item.skills) !== -1)) {
      await openItem(t.item, { notice: FALLBACK_WORDS.done });
      return;
    }
    startFlow(t);
    return;
  }
  if (t.item) { await openItem(t.item); return; }
  // v4.19.0 (F5): Backup is one thing, so its page is the thing, never a list of one.
  if (t.section === 'backup' && findItem(S.overview, 'backup')) { await openItem('backup'); return; }
  stopFlow();
  S.view = { section: t.section, kind: 'list' };
  render();
  focusId('su-sec-' + t.section + '-h') || focusId('su-level-back');
}

// ── Flows ──────────────────────────────────────────────────────────────

function ctxNow() { return { pro: isPro(), overview: S.overview, wide: S.form, githubRows: githubRows() }; }

function startFlow(t, opts) {
  const mod = FLOWS[t.flow];
  if (!mod) return;
  const parent = opts && opts.returnTo && S.flow ? S.flow : null;
  if (!parent) stopFlow(); else if (parent.mod.stop) parent.mod.stop(parent.st);
  const st = mod.init(t, ctxNow());
  // `page`: where the flow it came from stood, so the way back is the same page (v4.20.0: a team's page → its GitHub token → back).
  S.flow = { id: t.flow, mod, st, target: t, parent, page: parent ? S.page : null };
  if (!S.page || S.page.kind !== 'section' || S.page.section !== t.section) { S.page = { kind: 'section', section: t.section }; S.card = null; }
  S.sectionOpen = t.section;
  S.view = { section: t.section, kind: 'flow' };
  render();
  focusFirstField() || focusId('su-title');
  if (typeof mod.load === 'function') Promise.resolve(mod.load(st, api)).then(() => { if (S.flow && S.flow.st === st) focusFirstField() || focusInDock() || focusId('su-title'); }).catch((e) => { try { console.error('[setup] flow load failed', e); } catch { /* */ } });
}

function stopFlow() {
  S.held = null;
  let f = S.flow;
  while (f) { if (f.mod && typeof f.mod.stop === 'function') f.mod.stop(f.st); f = f.parent; }
  S.flow = null;
}

/** A flow finished: back to its parent flow (Add this computer), else the item with the outcome said in place. */
function finish(o) {
  const x = o || {};
  const f = S.flow;
  if (!f && S.justClosed) return;
  if (f && f.card) { finishCard({ text: x.outcome && x.outcome.text ? x.outcome.text : 'Done', runIds: f.st && f.st.runId ? [f.st.runId] : [], kind: x.outcome && x.outcome.kind === 'error' ? 'error' : 'ready' }); return; }
  if (f && f.parent) {
    if (f.mod.stop) f.mod.stop(f.st);
    S.flow = f.parent;
    if (f.page) S.page = f.page;
    S.sectionOpen = S.flow.target.section;
    S.view = { section: S.flow.target.section, kind: 'flow' };
    refreshSetup().then(() => { if (S.flow && typeof S.flow.mod.load === 'function') S.flow.mod.load(S.flow.st, api); if (S.flow && S.flow.mod.resume) S.flow.mod.resume(S.flow.st, api); }).catch(() => {});
    render(); focusId('su-title');
    return;
  }
  stopFlow();
  if (x.item) { openItem(x.item, { outcome: x.outcome || null }); return; }
  const sec = x.section || (f && f.target.section) || S.sectionOpen;
  S.view = { section: sec, kind: 'list', outcome: x.outcome || null };
  render(); focusId('su-title');
}

function changed(detail) {
  const d = Object.assign({ section: null, item: null, flow: null }, detail || {});
  // v4.17.1: a card's flow that just wrote (a run id) becomes ONE outcome line with its Undo, and the card closes.
  const f = S.flow;
  if (f && f.card && f.st && f.st.runId && !f.st._recorded) {
    f.st._recorded = true;
    const o = cardOutcome(f);
    try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: d })); } catch { /* */ }
    // Picture 08: the agent did not confirm the connection — the card takes its change back out at
    // once (the same undo routes as every Undo), so nothing is left behind; then says so, truly.
    if (o.unconfirmed && o.runIds.length) {
      const label = o.label;
      undoRuns(o.runIds).then((r) => finishCard(r.ok
        ? { text: label + ' didn’t confirm the connection · nothing was left behind', kind: 'error', runIds: [] }
        : { text: label + ' didn’t confirm the connection · Undo puts its settings back', kind: 'error', runIds: o.runIds }));
      return;
    }
    finishCard(o);
    return;
  }
  try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: d })); } catch { /* not in a browser */ }
  refreshSetup({ plan: true }).catch(() => {});
}

/** Is focus already on a control inside the panel (a flow put it there)? */
function focusInDock() {
  const d = dock();
  const a = typeof document !== 'undefined' ? document.activeElement : null;
  return !!(d && a && a !== document.body && d.contains(a) && a.id !== 'su-title' && a.id !== 'su-dh');
}

function focusFirstField(keepScroll) {
  const d = dock();
  // Wide, a choice that stands beside another one (who plans, who builds) starts at the first: the chosen option.
  const el = d ? (S.form && d.querySelector('.su-flow .su-two [aria-checked="true"]')) || d.querySelector('.su-flow input:not([type="hidden"]):not([disabled]), .su-flow .btn-primary:not([disabled])') : null;
  if (el && typeof el.focus === 'function') { el.focus({ preventScroll: !!keepScroll }); return true; }
  return false;
}

const copyText = (text) => writeClipboard(text);

function download(files) {
  for (const f of Array.isArray(files) ? files : []) {
    const a = document.createElement('a');
    a.href = f.href; a.setAttribute('download', f.name); a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
  }
}

/** What a flow may use (flows/common.js THE FLOW INTERFACE). */
const api = {
  get: (url) => getJson(url),
  post: (url, body) => sendJson('POST', url, body),
  put: (url, body) => sendJson('PUT', url, body),
  del: (url) => sendJson('DELETE', url),
  render: () => render(),
  refresh: () => refreshSetup(),
  changed,
  finish,
  // v4.18.0 (P8b): "Keep it" — the card's flow closes, nothing written, focus back on the control that opened it.
  close: () => { stopFlow(); S.card = null; S.justClosed = false; render(); focusId('su-card-2-remove') || focusId('su-level-back'); },
  focus: (id) => focusId(id),
  open: (raw, opts) => { const t = setupTarget(raw); if (t.valid && t.flow && FLOWS[t.flow]) startFlow(t, opts); else go(t); },
  // v4.21.0 (WP5): Phone & web also opens Cloudflare's token page, claude.ai and chatgpt.com (fixed addresses of flows/phone.js).
  external: (url) => { if (/^https:\/\/(?:github\.com|dash\.cloudflare\.com|claude\.ai|chatgpt\.com)\//.test(String(url || '')) && typeof window !== 'undefined') window.open(String(url), '_blank', 'noopener,noreferrer'); },
  page: (kind, args) => pageDoor(kind === 'backup' ? { page: 'backup' } : pageDoorOf(kind, args), null),
  // D10: the copy answers ON the pressed control (shared/copy.js).
  copy: async (text) => { const el = S.lastPressed; const ok = await writeClipboard(text); if (el) markCopied(el, ok); return ok; },
  done: (o) => { if (o && typeof o.seen === 'string' && o.seen) { S.seen = o.seen.slice(0, 120); saveLocal(); } finishCard(o || {}); },
  settle: (keys) => { const add = (Array.isArray(keys) ? keys : []).filter((k) => typeof k === 'string' && TEAM_KEY_RE.test(k)); for (const k of add) S.settled.add(k); saveTeamLeft(add); },
  download,
  /** Empty a field (a token after its use): what stands in it lives there only. */
  clear: (id) => { const el = el0(id); if (el) el.value = ''; },
  set: (id, v) => { const el = el0(id); if (el) el.value = String(v); },
  github: (rows) => takeGithub(rows),
  value: (id) => { const el = typeof document !== 'undefined' ? document.getElementById(id) : null; return el ? el.value : ''; },
  overview: () => S.overview,
  pro: () => isPro(),
  isCurrent: (st) => !!(S.open && S.flow && S.flow.st === st),
  hidden: () => typeof document !== 'undefined' && document.hidden,
};

/**
 * The api one flow is given: after the person left it, its late answer is ONE
 * outcome line (with its Undo) and never moves the page or the focus (F16:
 * a late answer for A never paints over B).
 */
function apiFor(f) {
  const here = () => { for (let x = S.flow; x; x = x.parent) if (x === f) return true; return false; };
  const late = (o) => {
    const x = o || {};
    if (f.st && f.st._recorded) return;
    if (S.open && x.text) {
      S.done.unshift({ id: 'd' + (++doneSeq), text: String(x.text), kind: x.kind === 'error' || x.kind === 'needs-you' ? 'error' : 'ready', runIds: Array.isArray(x.runIds) ? x.runIds.filter(Boolean) : [] });
      render();
    }
    changed({});
  };
  return Object.assign({}, api, {
    done: (o) => (here() ? api.done(o) : late(o)),
    finish: (o) => (here() ? api.finish(o) : late(o && o.outcome)),
    focus: (id) => (here() ? api.focus(id) : false),
  });
}

// ── Items (A1) ─────────────────────────────────────────────────────────

async function openItem(id, o) {
  const opts = o || {};
  // v4.22.0 (B2 F1): Claude & ChatGPT is a row of the first level whose page IS its flow; the server has no item of that
  // name, so asking for one answered "That request was not understood". Back out of it is the first level.
  if (id === 'phone') { toLevelOne(); return; }
  // Wide: a project or an agent has one place, its branch; what was said of it stands there as an outcome line.
  if (S.form && isOne(id)) {
    const said = opts.outcome && opts.outcome.text ? opts.outcome : opts.notice ? { text: opts.notice } : null;
    if (said) S.done.unshift({ id: 'd' + (++doneSeq), text: String(said.text), kind: said.kind === 'needs-you' || said.kind === 'error' ? 'error' : 'ready', runIds: [], at: id });
    await openLine(id);
    return;
  }
  const hit = findItem(S.overview, id);
  const section = hit ? hit.section.id : (setupTarget({ item: id }).section || S.sectionOpen);
  stopFlow();
  S.sectionOpen = section;
  S.view = { section, kind: 'item', item: id, ans: null, outcome: opts.outcome || null, notice: opts.notice || null, idle: !!(hit && hit.item.group === 'idle') };
  render();
  focusId('su-level-back');
  const j = await getJson(BASE + '/item?id=' + encodeURIComponent(id)).catch(() => null);
  if (!S.view || S.view.item !== id) return;
  S.view.ans = j || { ok: false, reason: 'unread', words: { simple: 'This could not be read just now.' } };
  if (j && j.ok === false && j.reason === 'item_gone') { S.view = { section, kind: 'list', notice: /^project:/.test(id) ? FALLBACK_WORDS.gone : FALLBACK_WORDS.goneItem }; }
  render();
}

// ── Page doors (Tier 2 and A24: Setup guides, the page does) ───────────

function pageDoor(door) {
  if (!door) return;
  switch (door.page) {
    case 'settings':
      requestSettingsSection(door.section || 'providers');
      navigate('settings');
      if (door.section === 'providers') afterViewMount(() => { const t = document.getElementById('stt-tab-providers'); if (t) t.click(); });
      return;
    case 'domains':
      if (door.domain) requestDomain(door.domain);
      if (door.add) requestDomainFold(ADD_SOURCES_FOLD);
      navigate('domains');
      if (door.create) afterViewMount(() => { const b = document.getElementById('dm-new-domain-btn'); if (b) b.click(); });
      return;
    case 'new-project': newProject(door.domain); return;
    // review M9: "Join a team" / "Start a Shared Brain" open Team's brain WITH
    // its Start or join wizard on that door (one press, never a second hunt);
    // an invite / token / leave door opens that Shared Brain's page.
    case 'team': import('../shared.js').then((m) => {
      if (door.door === 'join' || door.door === 'start') m.goToTeamBrain(null, { drawer: 'start-join', chosen: door.door });
      else m.goToTeamBrain(door.id || null);
    }).catch(() => navigate('shared')); return;
    case 'backup': navigate('sync'); return;
    case 'project': requestProject(door.domain, door.project, door.plan === true ? { needs: true, plan: true } : undefined); navigate('memory'); return;
    default: return;
  }
}

async function newProject(domain) {
  try {
    const { openNewProjectDrawer } = await import('../../shared/new-project.js');
    const doms = await getJson('/api/domains').catch(() => null);
    const list = Array.isArray(doms) ? doms : doms && Array.isArray(doms.domains) ? doms.domains : [];
    const domains = list.map((x) => (typeof x === 'string' ? x : x && (x.slug || x.name))).filter(Boolean);
    const projects = await listProjects(getJson);
    openNewProjectDrawer({ token: currentMountToken(), domains, domain: domain || domains[0], projects, returnFocusTo: 'su-act-agents-brain-new-project',
      // The new project's page is where you go next (the press lands on it, F2/F3),
      // with its own item open in Setup beside it.
      onCreated: (d, p) => { requestProject(d, p); navigate('memory'); changed({ section: 'agents-brain', item: 'project:' + d + '/' + p, flow: 'new-project' }); openLine('project:' + d + '/' + p); } });
  } catch (err) { try { console.error('[setup] new project failed', err); } catch { /* */ } }
}

/** A symbolic page target (B amendment 2: the app has no hash router). */
function goHref(href) {
  const h = String(href || '');
  let m;
  if ((m = /^#\/agents\/([^/]+)\/([^/]+)$/.exec(h))) { requestProject(decodeURIComponent(m[1]), decodeURIComponent(m[2])); navigate('memory'); return; }
  if (/^#\/agents\/?$/.test(h)) { navigate('memory'); return; }
  if ((m = /^#\/domains?\/([^/]+)$/.exec(h))) { requestDomain(decodeURIComponent(m[1])); navigate('domains'); return; }
  if (/^#\/(team|shared)/.test(h)) { navigate('shared'); return; }
  if (/^#\/(sync|backup)/.test(h)) { navigate('sync'); return; }
  if (/^#\/settings/.test(h)) { navigate('settings'); return; }
  if (/^#\/home/.test(h)) navigate('home');
}

// ── Render ─────────────────────────────────────────────────────────────

/** Backup already connected here (then the A2 question is answered). */
function backupOn() {
  const s = S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((x) => x.id === 'backup') : null;
  const it = s && Array.isArray(s.items) ? s.items.find((i) => i && i.id === 'backup') : null;
  return !!(it && it.state !== 'off');
}

function viewForRender() {
  const v = S.view;
  if (!v) return null;
  const pro = isPro();
  if (v.kind === 'flow' && S.flow) {
    let html = '';
    try { html = S.flow.mod.html(S.flow.st, ctxNow()); } catch (e) { try { console.error('[setup] flow render failed', e); } catch { /* */ } html = liveLine('su-refusal', 'This step could not be drawn.', 'alert', ' data-never-pro'); }
    return { section: v.section, kind: 'flow', flow: S.flow.id, flowHtml: html };
  }
  if (v.kind === 'item') return Object.assign({}, v, { drill: v.ans ? drillModel(v.ans, { pro }) : { loading: true, rows: [], actions: [] }, outcome: v.outcome || (v.notice ? { kind: 'ready', text: v.notice } : null) });
  return v;
}

/**
 * v4.17.0 review M6: what the person TYPED survives a paint — every text
 * field's value (by id; a token included: it stays in the DOM only, never in
 * a flow's state) and every fold's open state (by id, else by its summary's
 * words). A field the new paint fills itself keeps the paint's value.
 */
function keepTyped(d) {
  const out = { fields: new Map(), folds: new Map() };
  d.querySelectorAll('input[id], textarea[id]').forEach((el) => {
    const t = String(el.type || '').toLowerCase();
    if (t === 'checkbox' || t === 'radio' || t === 'hidden' || t === 'file') return;
    if (el.value) out.fields.set(el.id, { value: el.value, drawn: String(el.getAttribute('value') || '') });
  });
  d.querySelectorAll('details').forEach((el) => {
    const s = el.querySelector('summary');
    const k = el.id ? '#' + el.id : s ? 'summary:' + s.textContent.replace(/\s+/g, ' ').trim() : null;
    if (k) out.folds.set(k, el.open);
  });
  return out;
}
function restoreTyped(d, typed) {
  if (!typed) return;
  for (const [id, v] of typed.fields) {
    const el = document.getElementById(id);
    // Filled by the paint itself: the paint's value wins only when it is a new one; the same one again never takes back what was typed.
    if (el && d.contains(el) && el.value !== v.value && (!el.value || String(el.getAttribute('value') || '') === v.drawn)) el.value = v.value;
  }
  d.querySelectorAll('details').forEach((el) => {
    const s = el.querySelector('summary');
    const k = el.id ? '#' + el.id : s ? 'summary:' + s.textContent.replace(/\s+/g, ' ').trim() : null;
    if (k && typed.folds.has(k) && typed.folds.get(k) === true && !el.open) el.open = true;
  });
}


// ── v4.17.1 (package UI, A31): the two levels ───────────────────────────

/** "Windows" / "macOS" / "Linux" from the overview's computer facts (picture 09's why). */
function osWordOf(ov) {
  const p = ov && ov.computer ? String(ov.computer.platform || '') : '';
  return p === 'win32' ? 'Windows' : p === 'darwin' ? 'macOS' : p === 'linux' ? 'Linux' : 'this computer';
}

/** Back to level 1 (the next card and the lines). */
function toLevelOne(o) {
  stopFlow();
  S.page = null; S.card = null; S.view = null; S.facts = null; S.need = null;
  render();
  const back = o && o.focus === false ? null : (S.backTo && document.getElementById(S.backTo)) || null;
  if (back) back.focus({ preventScroll: false }); else if (!(o && o.focus === false)) focusId('su-title');
}

/** Level 2 for one line (a project, an agent), a section, or Recent changes. */
async function openLine(key, o) {
  const k = String(key || '');
  if (/^section:/.test(k)) { await go(setupTarget({ section: k.slice(8) })); return; }
  // v4.18.0 (picture 02a→02b): a project's "Orchestrate this project" line opens its flow.
  // v4.19.0: Work with other people (a project's line), and Join a Team project (the first level's).
  if (/^team:/.test(k)) {
    const [d, p] = k.slice(5).split('/');
    await go(setupTarget({ section: 'agents-brain', item: 'project:' + d + '/' + p, flow: 'team', args: { domain: d, project: p } }));
    return;
  }
  if (k === 'team-join') { await go(setupTarget({ section: 'team', flow: 'team-join' })); return; }
  // v4.21.0 (WP5): Phone & web's row opens its own flow (set up, or what it is now).
  if (k === 'phone') { await go(setupTarget({ section: 'connect', item: 'phone', flow: 'phone' })); return; }
  if (/^orchestrate:/.test(k)) {
    const [d, p] = k.slice(12).split('/');
    await go(setupTarget({ section: 'orchestrate', item: k, flow: 'orchestrate', args: { domain: d, project: p } }));
    return;
  }
  stopFlow();
  S.card = null; S.view = null; S.facts = null; S.dm = null; S.settling = false;
  if (S.need && S.need.key !== k) S.need = null;
  if (k === 'recent') {
    S.page = { kind: 'recent' }; render(); focusId('su-level-back');
    const j = await getJson(BASE + '/runs').catch(() => null);
    S.runs = j && Array.isArray(j.runs) ? j.runs : [];
    render();
    return;
  }
  S.page = { kind: 'item', key: k };
  if (k === 'hidden') { render(); if (!(o && o.focus === false)) focusId('su-level-back') || focusId('su-dh'); return; }
  S.dmAsking = k;
  // Picture 09: an agent Setup cannot connect by itself — its entry is read now, so the copy press writes at once.
  if (/^harness:/.test(k) && !S.entry) {
    getJson('/api/mcp/claude-config').then((j) => { if (j && j.mcpServers && typeof j.mcpServers === 'object') S.entry = JSON.stringify({ mcpServers: j.mcpServers }, null, 2); }).catch(() => {});
  }
  render();
  // Another project's page starts at its top, so the panel names it at once.
  if (o && o.top === true) { const sc = dock() && dock().querySelector('.su-scroll'); if (sc) sc.scrollTop = 0; }
  // v4.21.1 (P1): a project with nothing left but its changes to commit or push: the request's own button.
  if (!(o && o.focus === false)) focusId('su-card-2-go') || (el0('su-card-2') && el0('su-card-2').contains(el0('su-commit-copy')) && focusId('su-commit-copy')) || focusId('su-level-back');
  await loadLine(k);
}

/** What the page of one project or agent needs beyond the overview. Read only. */
async function loadLine(k) {
  const here = () => S.page && S.page.key === k;
  S.dmAsking = k;
  // v4.18.0: is this project eligible for orchestration (2 or more agents), and is it on? (its Optional line)
  if (/^project:/.test(k)) {
    const [d0, p0] = k.slice(8).split('/');
    getJson('/api/memory/' + encodeURIComponent(d0) + '/' + encodeURIComponent(p0) + '/tasks').then((j) => {
      if (!here()) return;
      S.orch = { key: k, data: j && typeof j === 'object' && j.ok !== false ? j : null };
      render();
    }).catch(() => {});
    getJson('/api/team/' + encodeURIComponent(d0) + '/' + encodeURIComponent(p0)).then((j) => {
      if (!here()) return;
      S.team = { key: k, data: j && j.ok === true ? j : null };
      render();
    }).catch(() => {});
  }
  // A project's own facts on this computer (folder, agents, latest handoff), from the drill-in; an agent's only in the wide form, which shows them.
  if (!/^project:/.test(k) && !S.form) { S.dmAsking = null; return; }   // not asked: made wide on this page, ensureBranch asks (it stood on "Reading…" for ever)
  const j = await getJson(BASE + '/item?id=' + encodeURIComponent(k)).catch(() => null);
  if (!here()) return;
  if (!j || j.ok === false) { if (S.form && !(S.dm && S.dm.key === k)) { S.dm = { key: k, ans: j || { ok: false, words: { simple: 'This could not be read just now.' } } }; render(); } return; }
  S.dm = { key: k, ans: j };
  if (/^project:/.test(k)) S.facts = factsOf(drillModel(j, { pro: isPro() }));
  render();
}

// ── v4.20.0: the wide form's branch ─────────────────────────────────────

/** The panel's place as a row of the tree. */
function placeNow() {
  return placeOf({ page: S.page, view: S.view, flow: S.flow, itemTitle: (id) => { const h = findItem(S.overview, id); return h && h.item.title ? String(h.item.title.simple || h.item.title) : ''; } });
}
/** A project's ··· menu (shared/project-actions.js: Rename…, the two copies, Delete…), at the end of its row in the tree and beside its name. After a change Setup reads itself again (keepPlace). */
const menuFor = (place) => (key, tab) => { const [domain, project] = key.slice(8).split('/'); return projectMenu({ domain, project, place, tab }); };
const orderNow = () => { const sec = S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((x) => x && x.id === 'agents-brain') : null; return sec && Array.isArray(sec.order) ? sec.order : []; };
const projectKeys = () => projectRows(setupLeftNow(), orderNow()).map((l) => l.key);
/** The project on screen was renamed or deleted: go to its new name, or (wide) to the nearest one, the focus with it. */
function keepPlace(before) {
  const k = S.page && S.page.kind === 'item' && /^project:/.test(S.page.key) ? S.page.key : '';
  if (!setupLeftNow().known) return;
  const after = projectKeys();
  if (!k || before.indexOf(k) === -1 || after.indexOf(k) !== -1) { keepRow(before, after); return; }
  const to = placeAfter(k, before, after);
  if (!to.renamed && !S.form) return;   // narrow: the panel's own words say that it is no longer listed
  const a = document.activeElement;
  const row = el0(rowId(k));
  const had = !a || a === document.body || !!(row && row.closest('li') && row.closest('li').contains(a)) || !!(a.closest && a.closest('.su-dh-menu'));
  const inDock = !!(dock() && dock().contains(a));
  S.chosen = to.renamed && S.chosen === k ? to.key : null;
  if (to.key) openLine(to.key, { focus: false }).catch(() => {}); else toLevelOne({ focus: false });
  if (S.form && had) focusId(rowId(to.key || 'left')); else if (inDock && document.activeElement === document.body) focusId('su-title');
}
/** Another row of the tree was renamed or deleted through its ···: the focus goes to its new name, or to the nearest row. */
function keepRow(before, after) {
  const a = document.activeElement;
  const li = S.form && a && a.closest ? a.closest('.su-tree li') : null;
  const gone = li ? before.find((x) => after.indexOf(x) === -1 && el0(rowId(x)) && el0(rowId(x)).closest('li') === li) : '';
  if (!gone) return;
  S.treeFocus = placeAfter(gone, before, after).key || 'left';
  render();
  focusId(rowId(S.treeFocus));
}
const treeOpts = () => {
  return { menuOf: menuFor('setup'), order: orderNow(), find: S.filter.tree || '', shut: S.shut, focus: S.treeFocus };
};

/**
 * F35: "I don't use this one", and Show again. The server decides whether it may be hidden (POST /hide) and keeps it for this
 * computer only. Hidden, the page of the hidden ones opens with the way back in the focus; shown again, its own page.
 */
async function setHidden(harness, hidden, btn) {
  if (S.hiding) return;
  S.hiding = true;
  const id = btn && btn.id;
  const at = S.page && S.page.kind === 'item' ? S.page.key : null;
  const j = await sendJson('POST', BASE + '/hide', { harness, hidden }).catch(() => null);
  S.hiding = false;
  if (!j || j.ok !== true) {
    S.done.unshift({ id: 'd' + (++doneSeq), text: (j && j.words && j.words.simple) || 'The Curator did not answer. Nothing was changed.', kind: 'error', runIds: [], at });
    render(); focusId(id);
    return;
  }
  stopFlow(); S.need = null;
  try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: { section: 'connect', item: null, flow: null } })); } catch { /* not in a browser */ }
  await refreshSetup({ plan: true }).catch(() => {});
  if (!S.open || (S.page && S.page.key) !== at) return;   // the person is somewhere else by now
  await openLine(hidden ? 'hidden' : 'harness:' + harness);
  if (hidden) focusId('su-show-' + harness);
}

/** A press on a row of the tree: the branch shows on the right at once, the focus stays in the tree. */
function chooseBranch(key) {
  const p = placeNow();
  S.treeFocus = key; S.eager = false;
  if (p.row === key && !p.kid) return;
  askThen(() => {
    S.chosen = /^project:/.test(key) ? key : null;
    S.held = null;
    // Everything up to the first answer of the server runs in this call, so the focus stays put for all of it.
    S.still = true;
    try {
      if (key === 'left') toLevelOne({ focus: false });
      else Promise.resolve(openLine(key, { focus: false })).catch((err) => { try { console.error('[setup] branch failed', err); } catch { /* */ } });
    } finally { S.still = false; }
  }, 'This step holds text you typed that is not saved. Going to another place in Setup loses it.');
}

/** The one door beside a branch's name: its page opens, and Setup stands narrow beside it (app.js navigate → setupStepAside). */
function openBranchPage(row) {
  const href = itemHref();
  if (href) { goHref(href); afterViewMount(() => { const x = el0('main'); if (x) x.focus({ preventScroll: true }); }); return; }
  if (/^project:/.test(row)) { const [d, p] = row.slice(8).split('/'); requestProject(d, p); openPageNow('memory'); return; }
  openPageNow(/^section:/.test(row) ? { backup: 'sync', team: 'shared', 'your-brain': 'domains', 'get-started': 'settings' }[row.slice(8)] || 'home' : 'memory');
}
/** The page of the thing open inside a section (a domain, a Shared Brain), or ''. */
function itemHref() {
  if (S.flow || !S.view || S.view.kind !== 'item' || !S.view.ans || S.view.item === 'backup') return '';
  const a = drillModel(S.view.ans, { pro: isPro() }).actions.find((x) => x.href);
  return a ? a.href : '';
}

// THE CHANGE IS ALREADY READ (wide only): the branch on screen that needs something has its card's flow started by
// Setup itself (`auto`), so the press on the card is the one that writes. It reads, never writes; it is read once
// for the branch on screen, not while the keyboard moves; it takes no focus; and until the person presses something
// in it, it is nobody's unfinished work.
const PREVIEW_OLD_MS = 8 * 60 * 1000;   // the server keeps a preview's token for 10 minutes
const untouched = (f) => !!(f && f.auto && !f.touched);
const oldPreview = (f) => untouched(f) && Date.now() - f.at > PREVIEW_OLD_MS;
const NO_PREVIEW = Object.freeze(['team-token', 'report', 'commit', 'section', 'copy']);

/** The card whose change belongs on screen now, or null. */
function previewKey() {
  if (S.settling || S.view) return null;
  const m = setupLeftNow();
  if (!m.known) return null;
  const pg = S.page;
  const card = !pg || pg.kind === 'recent' ? nextCard(m, { seen: S.seen ? [S.seen] : [] }) : null;
  const it = card ? card.first : pg && pg.kind === 'item' ? m.items.find((i) => i.key === pg.key) : null;
  return it && NO_PREVIEW.indexOf(it.group) === -1 ? (card ? card.key : it.key) : null;
}
function syncPreview() {
  if (!S.form) return;
  const f = S.flow;
  if (f && (!untouched(f) || (f.st && f.st.busy))) return;
  const key = previewKey();
  if (f && f.card === key) return;
  if (f) { stopFlow(); S.card = null; }
  const t = key ? cardTarget(key) : null;
  if (t) startCardFlow(t, key, { auto: true });
}
/** Read an open preview again in place. → true when it says the same as before. */
async function readPreviewAgain(f) {
  const before = f.mod.html(f.st, ctxNow());
  const st = f.mod.init(f.target, ctxNow());
  await f.mod.load(st, Object.assign({}, api, { render: () => {}, focus: () => true, isCurrent: () => S.flow === f }));
  if (S.flow !== f) return false;
  f.st = st; f.at = Date.now();
  render();
  return f.mod.html(st, ctxNow()) === before;
}
/** What the branch on screen still lacks is asked for once (after the panel stands, so a door's own branch is not read twice). */
function ensureBranch() {
  askGithub();
  if (!S.form || !S.overview) return;
  const pg = S.page;
  if (!pg || pg.kind === 'recent') {
    if (S.runs !== null || S.runsAsking) return;
    S.runsAsking = true;
    Promise.resolve().then(() => (S.form && !S.page ? loadRuns() : null)).finally(() => { S.runsAsking = false; });
  } else if (pg.kind === 'item' && isOne(pg.key) && S.dmAsking !== pg.key) loadLine(pg.key).catch(() => {});
}
/** v4.20.0 (F66): the rows of GitHub access, as the overview holds them. */
const githubSection = () => (S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((x) => x && x.id === 'github') : null);
const githubRows = () => { const s = githubSection(); return s && Array.isArray(s.rows) ? s.rows : []; };
function takeGithub(rows) {
  const s = githubSection();
  if (!Array.isArray(rows) || !s) return;
  s.rows = rows;
  notify();
}
/** GitHub is asked once each time a person opens this page, and only while somebody looks. No timer. */
function askGithub() {
  const on = !!(S.page && S.page.kind === 'section' && S.page.section === 'github');
  if (!on) { S.ghAsked = false; return; }
  if (S.ghAsked || S.flow || (typeof document !== 'undefined' && document.hidden)) return;
  S.ghAsked = true;
  sendJson('POST', '/api/github-access/refresh', {}).then((j) => { if (j && j.ok === true) { takeGithub(j.rows); if (S.page && S.page.section === 'github') render(); } }).catch(() => {});
}
async function loadRuns() {
  const j = await getJson(BASE + '/runs').catch(() => null);
  S.runs = j && Array.isArray(j.runs) ? j.runs : [];
  render();
}

/**
 * v4.19.0 (F5): BACK IS ONE BUTTON, the crumb's. Inside a flow it goes one step
 * back (`mod.back(st)` names the flow's own press for that, or null on its first
 * step); then out of the flow to where it was opened; then to the section's
 * list (Connect's is the first level itself); then to the first level.
 */
function goBack() {
  S.held = null;
  const f = S.flow;
  const step = f && typeof f.mod.back === 'function' ? f.mod.back(f.st, ctxNow()) : null;
  if (step) { Promise.resolve(f.mod.press(step, null, f.st, apiFor(f))).then(() => focusInDock() || focusId('su-level-back')).catch((err) => { try { console.error('[setup] back failed', err); } catch { /* */ } }); return; }
  if (f && !f.card) {
    if (f.parent) { finish({}); return; }
    const a = f.target.args || {};
    // Orchestrate and Work with other people: their project's page (where their line is).
    if ((f.id === 'orchestrate' || isTeamFlow(f.id)) && a.domain && a.project) { openLine('project:' + a.domain + '/' + a.project); return; }
    // Connect's own list IS the first level (its agents): from its flow, Back goes there, never to the same list on a page between.
    if (f.id !== 'team-join' && !(f.target.section === 'connect' && !f.target.item)) {
      stopFlow();
      if (f.target.item) { openItem(f.target.item); return; }
      S.view = { section: f.target.section, kind: 'list' }; render(); focusId('su-level-back');
      return;
    }
  } else if (!f && S.page && S.page.kind === 'section' && S.view && S.view.kind === 'item' && S.view.section !== 'backup') {
    S.view = { section: S.view.section, kind: 'list' }; render(); focusId('su-level-back');
    return;
  }
  toLevelOne();
}

/** The flow a card runs, from its item (or a calm line's own step). */
function cardTarget(key) {
  const m = setupLeftNow();
  if (key === 'instructions:all') return { section: 'agents-brain', item: null, flow: 'instructions-all', step: 1, args: {} };
  // v4.18.0 (P8b): "Remove from this computer…" on an agent's item opens its preview in the same card.
  if (/^remove:/.test(key)) {
    const line = m.agents.find((l) => l.key === 'harness:' + key.slice(7));
    return line && line.removable ? { section: 'connect', item: line.key, flow: 'remove', step: 1, args: { harness: line.harness, label: line.title } } : null;
  }
  const it = m.items.find((i) => i.key === key);
  if (it) {
    // v4.17.1 (UI2): `card: true` — the flow draws the simple card (what changes, one verb), never its steps.
    if (it.kind === 'agent' && it.group === 'connect') return { section: 'connect', item: it.key, flow: 'harness', step: 1, args: { harness: it.harness, role: 'knowledge', auto: true, card: true } };
    if (it.kind === 'agent' && it.group === 'skills') return { section: 'connect', item: it.key, flow: 'skills', step: 1, args: { harness: it.harness, card: true } };
    if (it.kind === 'agent' && it.group === 'report') return null;
    if (it.kind === 'project' && it.group === 'copy') return { section: 'agents-brain', item: it.key, flow: 'folder', step: 1, args: { domain: it.domain, project: it.project }, need: { cls: 'copy' } };
    if (it.kind === 'project' && it.adds) return { section: 'agents-brain', item: it.key, flow: 'instructions', step: 1, args: { domain: it.domain, project: it.project, card: true } };
    if (it.kind === 'project') return { section: 'agents-brain', item: it.key, flow: 'instructions-all', step: 1, args: { domain: it.domain, project: it.project } };
    if (it.kind === 'section') return null;
  }
  const line = m.projects.concat(m.agents).find((l) => l.key === key);
  if (line && line.kind === 'agent') return { section: 'connect', item: line.key, flow: 'harness', step: 1, args: { harness: line.harness, role: 'knowledge', auto: !line.manual, card: !line.manual } };
  if (line && line.kind === 'project') return { section: 'agents-brain', item: line.key, flow: 'folder', step: 1, args: { domain: line.domain, project: line.project } };
  return null;
}

/**
 * Open a card's flow INSIDE the card (level 1's next card, or level 2's own card).
 * `auto`: the wide form reads the change by itself (syncPreview). `own`: the step is another thing than the
 * branch's one need (its folder, Remove, Fix everything), so the wide form gives it a row and the whole right side.
 */
function startCardFlow(t, key, o) {
  const mod = FLOWS[t.flow];
  if (!mod) return;
  stopFlow();
  const st = mod.init(t, ctxNow());
  const auto = !!(o && o.auto === true);
  const f = { id: t.flow, mod, st, target: t, parent: null, card: key, auto, own: !!(o && o.own === true), at: Date.now() };
  S.flow = f;
  S.card = key;
  S.justClosed = false;
  if (auto) {
    if (typeof mod.load !== 'function') return;
    const still = Object.assign({}, api, { focus: (id) => (untouched(f) ? false : focusId(id)) });
    Promise.resolve().then(() => (S.flow === f ? mod.load(st, still) : null)).then(() => {
      // A door opened this branch to fix it: the keyboard goes to its main button, unless the person moved on meanwhile.
      const a = document.activeElement;
      if (S.flow !== f) return;
      if (S.eager && a && (a.id === 'su-dh' || a.id === 'su-title')) focusFirstField(true);
      S.eager = false;
    }).catch((e) => { try { console.error('[setup] preview failed', e); } catch { /* */ } });
    return;
  }
  render();
  focusFirstField() || focusId('su-title');
  if (typeof mod.load === 'function') Promise.resolve(mod.load(st, api)).then(() => { if (S.flow && S.flow.st === st) focusFirstField(true) || focusInDock() || focusId('su-title'); }).catch((e) => { try { console.error('[setup] card flow failed', e); } catch { /* */ } });
}

function openCard(key) {
  const m = setupLeftNow();
  const it = m.items.find((i) => i.key === key);
  if (it && it.kind === 'section') { openLine(key); return; }
  if (it && it.kind === 'github') { go(setupTarget(it.target)); return; }
  // A Team project without its GitHub token here: the step is on that project's own team page.
  if (it && it.group === 'team-token') { openLine('team:' + it.domain + '/' + it.project); return; }
  // Wide: another thing that is left is its own branch, where its change opens by itself.
  if (S.form && it && it.kind !== 'commit' && !(S.page && S.page.key === key)) { openLine(key); return; }
  const t = cardTarget(key);
  if (t) startCardFlow(t, key, { own: !it });
}

/** The outcome line a card's own flow earned (the older flows say it through their state). */
function cardOutcome(f) {
  const st = f.st || {};
  const label = st.label || (f.target && f.target.args && (f.target.args.harness || f.target.args.project)) || 'Setup';
  const runIds = st.runId ? [st.runId] : [];
  if (f.id === 'harness' || f.id === 'connect') {
    const c = st.outcome && st.outcome.connected ? st.outcome.connected[st.harness] : undefined;
    const results = st.outcome && Array.isArray(st.outcome.results) ? st.outcome.results : [];
    const unseen = results.some((x) => x && x.part === 'mcp' && x.harness === st.harness && (x.reason === 'not_seen' || x.seen === false));
    // v4.21.1 (P14): refused at the last moment (the Claude app was opened after the preview): its reason, never "didn’t confirm".
    const no = results.find((x) => x && x.part === 'mcp' && x.harness === st.harness && x.outcome === 'refused');
    if (no && no.words && no.words.simple) return { text: label + ' is not connected. ' + no.words.simple, runIds, kind: 'error', label };
    if (c === false) return { text: label + ' didn’t confirm the connection', runIds, kind: 'error', unconfirmed: unseen && results.every((x) => !x || x.outcome !== 'refused'), label };
    return { text: label + ' connected', runIds, agent: 'harness:' + st.harness };
  }
  // v4.18.0 (P8b, picture 03): the outcome line stays on the agent's own page, with its Undo.
  if (f.id === 'remove') return st.result && st.result.removed === false ? { text: label + ': nothing was removed', runIds, kind: 'error', stay: true } : { text: label + ' removed from this computer', runIds, stay: true };
  if (f.id === 'skills') return st.outcome && st.outcome.kind === 'needs-you' ? { text: st.outcome.text, runIds, kind: 'error' } : { text: st.added ? SKILLS_BOTH_NOW(label) : label + '’s skills updated', runIds };
  if (f.id === 'instructions') {
    if (st.project) { S.seen = st.project; saveLocal(); }
    return st.outcome && st.outcome.kind === 'needs-you' ? { text: st.outcome.text, runIds, kind: 'error' } : { text: (st.project || label) + ' updated', runIds };
  }
  return { text: 'Done', runIds };
}

let doneSeq = 0;
/** A card's flow is done: ONE outcome line (with Undo), the card closes, back to level 1 and its next card. */
function finishCard(o) {
  const x = o || {};
  // The step that just ended was the fix of the need the person came for (F63): one stays there, and the need's own card says it is done.
  const fixed = needFlowOpen() && x.kind !== 'error' && x.kind !== 'needs-you';
  stopFlow();
  S.justClosed = true;
  S.done.unshift({ id: 'd' + (++doneSeq), text: String(x.text || 'Done'), kind: x.kind === 'error' ? 'error' : 'ready', runIds: Array.isArray(x.runIds) ? x.runIds.filter(Boolean) : [], at: S.page && S.page.kind === 'item' ? S.page.key : null, ...(x.agent ? { agent: x.agent } : {}) });
  // v4.20.0: in the wide form every outcome stays where it happened; the branch is read again before a next step is offered.
  const stay = x.stay || S.form || fixed;
  S.settling = S.form || fixed;
  if (fixed) S.need.doneId = S.done[0].id;
  // v4.18.0 (P8b): a Remove's outcome stays on the agent's page (picture 03); every other card goes back to level 1.
  if (stay && S.page && S.page.kind === 'item') { S.card = null; S.view = null; }
  else { S.page = null; S.card = null; S.view = null; S.facts = null; }
  render();
  if (stay) focusId('su-undo-d' + doneSeq) || (fixed && focusId('su-need')) || focusId('su-level-back'); else focusId('su-card-go') || focusId('su-title');
  try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: { section: null, item: null, flow: null } })); } catch { /* */ }
  refreshSetup({ plan: true, settled: true }).catch(() => {});
  if (S.form || fixed) { if (S.page && isOne(S.page.key)) loadLine(S.page.key).catch(() => {}); else loadRuns().catch(() => {}); }
}

// ── v4.20.0 (F63): the need a door was pressed for ──────────────────────

/** Is the open step that need's fix? */
function needFlowOpen() {
  const n = S.need; const f = S.flow;
  return !!(n && f && S.page && S.page.key === n.key && S.card === n.key && (f.id === n.flow || needItem(n)));
}
/** What is left at that branch, when it IS this need (then the card Setup already has for it fixes it), or null. */
function needItem(n) {
  const it = setupLeftNow().items.find((i) => i.key === n.key);
  return it && (STEP_OF[it.group] || []).indexOf(n.flow) !== -1 ? it : null;
}
/** The need as its card draws it (level.js needCardHtml): the words it had where it was pressed, else the same need in Setup's own. */
function needView(line) {
  const n = S.need;
  if (!n || !S.page || S.page.key !== n.key) return null;
  const it = needItem(n);
  const name = line ? line.title : n.key.split(/[:/]/).pop();
  const own = { folder: n.cls === 'copy' ? 'Another copy of ' + name + ' is on this computer.' : name + ' has no folder on this computer yet.', instructions: name + ': its agent instructions', skills: name + ': its Curator skills' };
  const d = n.doneId ? S.done.find((x) => x.id === n.doneId) : null;
  const done = d && d.kind === 'ready' ? { id: d.id, text: d.text, undo: d.runIds.length > 0 } : null;
  const settled = !done && needFlowOpen() && typeof S.flow.mod.settled === 'function' && S.flow.mod.settled(S.flow.st) === true;
  const unset = n.flow === 'folder' && n.cls !== 'copy' && !n.title;
  const ended = { folder: n.cls === 'copy' ? name + '’s folder is chosen. The other copy is not asked about again.' : name + '’s folder is set.', instructions: name + ': its agent instructions are up to date.', skills: name + ': its Curator skills are up to date.' };
  return { key: n.key, title: n.title || (it ? it.detail : '') || own[n.flow] || name + ': its connection', ended: done || n.flow !== 'folder' || n.cls !== 'copy' ? ended[n.flow] || name + ': this is settled.' : 'The question about the other copy of ' + name + ' is answered.', line: n.line, text: it && !n.title ? '' : it ? cardText(it) : '',
    word: it ? it.word : unset ? 'Folder not set' : 'Needs you', markKind: it ? it.markKind : unset ? 'off' : 'needs-you', done, settled,
    act: { verb: it ? it.verb : n.flow === 'folder' ? 'Choose the folder' : n.flow === 'instructions' ? 'Update' : n.flow === 'skills' ? 'Add' : 'Connect' } };
}
/** The need's one fix, opened again after the person closed it. */
function openNeed() {
  const n = S.need;
  if (!n) return;
  const it = needItem(n);
  const t = it ? cardTarget(n.key) : null;
  startCardFlow(t || n.target, n.key, { own: !t });
}

/**
 * v4.19.0: one press in a Team project, put back by its own route (a NEW version: the others may already follow the old one).
 * The run names its project; until it names its domain too, each domain with such a project is asked (a wrong one answers "not on the list" and changes nothing).
 */
async function undoTeamRun(run) {
  const name = teamProjectOf(run);
  const at = typeof run.domain === 'string' && run.domain ? [run.domain] : setupLeftNow().projects.filter((l) => l.project === name).map((l) => l.domain);
  let last = null;
  for (const d of at) {
    const j = await sendJson('POST', '/api/team/' + encodeURIComponent(d) + '/' + encodeURIComponent(name) + '/undo', { runId: run.runId }).catch(() => null);
    if (j && j.ok === true) return { ok: true };
    last = j;
    if (!j || j.reason !== 'run-not-found') break;
  }
  const w = last && last.words && last.words.simple ? last.words : at.length ? plainRefusal('') : { simple: TEAM_SETUP.notListed, act: '' };
  return { ok: false, words: { simple: [w.simple, w.act].filter(Boolean).join(' ') } };
}

/** Undo runs, newest first (one line's Undo puts every run of that line back). → {ok, words} */
async function undoRuns(runIds) {
  const ids = (Array.isArray(runIds) ? runIds : []).slice().reverse();
  for (const id of ids) {
    const run = (S.runs || []).find((r) => r && r.runId === id && r.kind === 'team');
    if (run) { const t = await undoTeamRun(run); if (!t.ok) return t; continue; }
    const prev = await sendJson('POST', BASE + '/undo-plan', { runId: id }).catch(() => null);
    if (!prev || prev.ok === false || !prev.token) return { ok: false, words: (prev && prev.words) || { simple: 'Undo cannot put this back here.' } };
    const j = await sendJson('POST', BASE + '/undo', { token: prev.token }).catch(() => null);
    if (!j || j.ok === false) return { ok: false, words: (j && j.words) || { simple: 'Undo did not finish.' } };
  }
  return { ok: true };
}

/** The whole panel's markup for this moment (one composition; render patches it in). */
function composePanel() {
  const pro = isPro();
  const m = setupLeftNow();
  const flowHtml = () => {
    if (!S.flow) return undefined;
    try { return S.flow.mod.html(S.flow.st, ctxNow()); } catch (e) { try { console.error('[setup] flow render failed', e); } catch { /* */ } return liveLine('su-refusal', 'This step could not be drawn.', 'alert', ' data-never-pro'); }
  };
  let body;
  const pg = S.page;
  if (S.form) return composeWide(m, pro, flowHtml);
  if (!m.known) {
    return panelHtml(S.overview, { pro, loading: S.loading && !S.failed, open: S.sectionOpen, door: false, view: null, wide: S.form });
  }
  if (!pg) {
    body = levelOneHtml(m, { seen: S.seen ? [S.seen] : [], done: withTry(S.done), open: S.card, flowHtml: S.card ? flowHtml() : undefined, flow: S.flow ? S.flow.id : '',
      sections: m.sections.concat([{ key: 'team-join', title: FLOWS['team-join'].title, sub: TEAM_SETUP.joinSub, word: '', markKind: 'off', dim: true }]), recent: true });
  } else if (pg.kind === 'item' && pg.key === 'commit') {
    const it = m.items.find((i) => i.key === 'commit');
    body = crumbHtml('Changes to commit') + doneLinesHtml(S.done) + (it ? cardHtml({ key: 'commit', items: [it], first: it, title: it.title, level: it.level, word: it.word, markKind: it.markKind, verb: 'Copy' }, { id: 'su-card-2' })
      : liveLine('su-card-s', 'Nothing is waiting to be committed or pushed.', 'status', ' data-never-pro'));
  } else if (pg.kind === 'item' && pg.key === 'hidden') {
    body = crumbHtml(HIDE_TEXT.title) + doneLinesHtml(S.done) + hiddenHtml(m);
  } else if (pg.kind === 'item') {
    const line = m.projects.concat(m.agents).find((l) => l.key === pg.key);
    const item = m.items.find((i) => i.key === pg.key) || null;
    // v4.18.0 (picture 02a): a project's page carries its Optional line, "Orchestrate this project".
    const orch = line && line.kind === 'project' ? orchestrateLine(line.domain, line.project, { overview: S.overview, tasks: S.orch && S.orch.key === line.key ? S.orch.data : null }) : null;
    const people = line && line.kind === 'project' && !(item && item.group === 'team-token') && S.team && S.team.key === line.key ? teamLine(line.domain, line.project, S.team.data) : null;
    const needHere = line ? null : needView(null);
    body = line ? itemPageHtml(line, item, { os: osWordOf(S.overview), done: doneLines(), open: S.card, flowHtml: S.card ? flowHtml() : undefined, flow: S.flow ? S.flow.id : '', facts: S.facts, agent: line.kind === 'agent' ? (findItem(S.overview, line.key) || {}).item : null, commit: commitOf(m, line.key), optional: [orch, people].filter(Boolean), need: needView(line), settling: S.settling })
      // An agent the overview does not list (never used here) is exactly what its "Connect" door is for.
      : needHere && isOne(pg.key) && !/^project:/.test(pg.key) ? crumbHtml(needHere.title) + needCardHtml(needHere, { flowHtml: S.card ? flowHtml() : undefined, flow: S.flow ? S.flow.id : '' })
      // Not in this reading: while a newer one is on its way it may only be new; after it, it is gone.
      : S.checking || again ? crumbHtml('Setup') + '<p class="su-card-s" aria-busy="true">Reading…</p>'
        : crumbHtml('Setup') + liveLine('su-card-s', 'That is no longer listed on this computer.', 'status', ' data-never-pro');
  } else if (pg.kind === 'fixall') {
    body = crumbHtml(LEVEL_TEXT.fixAll) + doneLinesHtml(S.done) + (S.flow && S.card === 'fixall' ? '<div class="su-flow" data-su-flow="fix-all">' + flowHtml() + '</div>' : '');
  } else if (pg.kind === 'recent') {
    body = S.runs === null ? crumbHtml(LEVEL_TEXT.recent) + '<p class="su-card-s" aria-busy="true">Reading…</p>' : recentPageHtml(S.runs, S.done);
  } else {
    const line = m.sections.find((l) => l.section === pg.section);
    // Connect and Agents' brain are not "More" lines: their title comes from the overview, never the raw id (e2e-setup).
    const sec = !line && S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((x) => x && x.id === pg.section) : null;
    // v4.18.0: a flow that names itself (Orchestrate this project) titles the page.
    const fl = S.flow && S.view && S.view.kind === 'flow' && S.flow.mod ? S.flow : null;
    const own = fl && typeof fl.mod.headOf === 'function' ? fl.mod.headOf(fl.st) : fl && typeof fl.mod.titleOf === 'function' ? fl.mod.titleOf(fl.st) : fl && typeof fl.mod.title === 'string' ? fl.mod.title : '';
    body = crumbHtml(own || (line ? line.title : sec && typeof sec.title === 'string' && sec.title ? sec.title : 'Setup')) + sectionBodyHtml(S.overview, {
      pro, view: viewForRender(), filter: S.filter, foldOpen: S.foldOpen, keyWhere: S.keyWhere, agentsOnly: S.ui.agentsOnly, messaging: S.ui.messaging,
      githubRows: githubRows(), connectHead: S.flow && S.flow.mod === FLOWS.connect ? connectHead(S.flow.st, pro) : null, firstQuestion: !S.firstNo && !backupOn(),
    }, pg.section);
  }
  return '<div class="su-panel" data-su-mode="' + (pro ? 'pro' : 'simple') + '" data-su-level="' + (pg ? 2 : 1) + '">' +
    '<div class="su-scroll">' + levelHead(m, { checking: S.checking, wide: S.form }) + '<div class="su-body">' + heldHtml(S.held) + body + '</div></div>' +
    '<footer class="su-foot"><span class="su-foot-note">' + escL('Reopen it any time from Setup on the left.') + '</span></footer></div>';
}

/** This visit's outcome lines, less the one the need's own card says. */
const doneLines = () => (S.need && S.need.doneId && S.page && S.page.key === S.need.key ? S.done.filter((d) => d.id !== S.need.doneId || d.kind !== 'ready') : S.done);
/** v4.22.0 (C1 F4): "Codex connected" says what comes next until it has asked The Curator something (the overview's `tryIt`); then it is only connected. */
const withTry = (list) => list.map((d) => { const it = d.agent && d.kind === 'ready' ? (findItem(S.overview, d.agent) || {}).item : null; return it && it.tryIt ? Object.assign({}, d, { text: d.text + '. ' + it.tryIt.text }) : d; });
/** The same moment in the wide form: the tree, and the branch whole. */
function composeWide(m, pro, flowHtml) {
  const checking = S.checking;
  if (!m.known) return widePanelHtml(m, { pro, checking, title: 'Setup', hideTitle: true, bodyHtml: unreadHtml(S.loading && !S.failed) });
  const place = placeNow();
  if (place.row !== S.row) { const g = groupOfRow(place.row); if (g) S.shut[g] = false; S.row = place.row; S.treeFocus = null; S.moved = true; }
  const pg = S.page;
  const f = S.flow;
  const step = f && !f.auto && (!f.card || f.own) ? f : null;
  const line = m.projects.concat(m.agents).find((l) => l.key === place.row) || null;
  const item = line ? m.items.find((i) => i.key === line.key) || null : null;
  const sec = /^section:/.test(place.row) ? place.row.slice(8) : pg && pg.kind === 'section' ? pg.section : '';
  const flow = { open: S.card, flowHtml: S.card && f && !step ? flowHtml() : undefined, flow: f ? f.id : '' };
  const ans = line && S.dm && S.dm.key === line.key ? S.dm.ans : null;
  const x = Object.assign(flow, { pro, os: osWordOf(S.overview), settling: S.settling, done: S.done, seen: S.seen ? [S.seen] : [], runs: S.runs, need: needView(line), dm: ans ? drillModel(ans, { pro }) : null });
  // A step under a project or an agent says whose it is beside the door that opens the page: "billing-export · Project folder".
  let title = place.kid ? (line ? line.title + ' · ' + place.kid : place.kid) : (line ? line.title : '');
  let body;
  let sub = '';
  if (step) {
    if (step.id === 'remove' && line) title = REMOVE_TEXT.title(line.title);
    if (typeof step.mod.headOf === 'function') title = step.mod.headOf(step.st);
    if (typeof step.mod.subOf === 'function') sub = step.mod.subOf(step.st);
    const back = typeof step.mod.back === 'function' ? step.mod.back(step.st, ctxNow()) : null;
    const nv = needFlowOpen() ? needView(line) : null;
    body = nv ? needCardHtml(nv, { flowHtml: flowHtml(), flow: step.id }) : wideFlowHtml(step.id, flowHtml(), !!(back || step.parent));
  } else if (place.row === 'left' && !place.kid) {
    title = TREE_WORDS.left;
    body = leftHtml(m, x);
  } else if (pg && pg.kind === 'item' && pg.key === 'commit') {
    const it = m.items.find((i) => i.key === 'commit');
    body = it ? cardHtml({ key: 'commit', items: [it], first: it, title: it.title, level: it.level, word: it.word, markKind: it.markKind, verb: 'Copy' }, { id: 'su-card-2' })
      : liveLine('su-card-s', 'Nothing is waiting to be committed or pushed.', 'status', ' data-never-pro');
  } else if (pg && pg.kind === 'item' && pg.key === 'hidden') {
    title = HIDE_TEXT.title;
    body = hiddenHtml(m);
  } else if (pg && pg.kind === 'item') {
    if (line && line.kind === 'project') {
      const orch = orchestrateLine(line.domain, line.project, { overview: S.overview, tasks: S.orch && S.orch.key === line.key ? S.orch.data : null });
      const people = !(item && item.group === 'team-token') && S.team && S.team.key === line.key ? teamLine(line.domain, line.project, S.team.data) : null;
      body = projectHtml(line, item, Object.assign(x, { commit: commitOf(m, line.key), optional: [orch, people].filter(Boolean) }));
    } else if (line) body = agentHtml(line, item, x);
    else {
      title = 'Setup';
      body = S.checking || again ? '<p class="su-card-s" aria-busy="true">Reading…</p>' : liveLine('su-card-s', 'That is no longer listed on this computer.', 'status', ' data-never-pro');
    }
  } else {
    const s = S.overview.sections.find((q) => q && q.id === sec);
    title = title || (s && s.title) || 'Setup';
    body = sectionBodyHtml(S.overview, { pro, view: viewForRender(), filter: S.filter, foldOpen: S.foldOpen, keyWhere: S.keyWhere, agentsOnly: S.ui.agentsOnly, messaging: S.ui.messaging,
      githubRows: githubRows(), firstQuestion: !S.firstNo && !backupOn(), wide: true }, sec) + (sec === 'team' && !place.kid ? joinHtml(FLOWS['team-join'].title, TEAM_SETUP.joinSub) : '');
  }
  // An outcome stands at its own branch, and all of this visit's under What is left.
  const done = place.row === 'left' ? withTry(S.done) : doneLines().filter((d) => !d.at || d.at === place.row);
  const href = itemHref();
  return widePanelHtml(m, { pro, checking, tree: treeHtml(m, place, treeOpts()), title, sub, hideTitle: place.row === 'left' && !place.kid, row: place.row, menu: line && line.kind === 'project' && !place.kid ? menuFor('setup-name')(line.key, true) : '',
    door: href ? 'Open the page' : line || !isOne(place.row) ? doorWords(place.row) : '', held: S.held, done, bodyHtml: body });
}

/**
 * Narrow becomes wide, or wide narrow: the open step is the SAME piece of the
 * page in both, so it is moved, not drawn again. What was typed in it (a token
 * too: only ever in its field), an edited field and a tick stay as they are
 * (the fields through render's keepTyped / restoreTyped, the ticks here).
 */
function turnForm(d, live, next) {
  const from = S.flow ? live.querySelector('.su-flow') : null;
  const to = next.querySelector('.su-flow');
  const kept = from ? Array.from(from.querySelectorAll('input')).map((el) => ({ el, id: el.id, checked: el.checked })) : [];
  d.replaceChildren(next);
  if (!from || !to) return;
  to.parentNode.insertBefore(from, to);
  to.parentNode.removeChild(to);
  patchInPlace(from, to);
  for (const k of kept) {
    const el = from.contains(k.el) ? k.el : k.id ? Array.from(from.querySelectorAll('[id]')).find((x) => x.id === k.id) : null;
    if (el && el.checked !== k.checked) el.checked = k.checked;
  }
}

/** A control that had focus but was disabled at the last paint (review m1). */
let pendingFocus = null;

function render() {
  const d = dock();
  if (!d || !S.open) return;
  syncPreview();
  ensureBranch();
  const active = document.activeElement;
  // Focus inside the panel survives a paint (the press rule: focus never
  // lands on <body>). An element with an id is found again; one without
  // (a flow's checkbox, an unnamed primary) falls to the flow's first
  // control, else the panel's title.
  const hadFocus = !!(active && active !== document.body && d.contains(active));
  // review m1: a control disabled while busy cannot hold focus; the title
  // holds it meanwhile and the control gets it back once it is enabled again.
  const pending = (active && active.id === 'su-title') || !active || active === document.body ? pendingFocus : null;
  const keep = pending || (hadFocus && active.id ? active.id : null);
  const caret = keep && active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
  const scroller = d.querySelector('.su-scroll');
  const top = scroller ? scroller.scrollTop : 0;
  const cflow = S.flow && FLOWS[S.flow.id] && S.flow.mod === FLOWS.connect ? S.flow.st : null;
  const typed = keepTyped(d);
  d.classList.toggle('is-pro', isPro());
  d.classList.toggle('is-door', S.door);
  void cflow;
  // D3 (no flicker): the panel is PATCHED in place (shared/morph.js) — every
  // node that can be kept is kept, so nothing on screen is removed and drawn again.
  const html = composePanel();
  const live = d.firstElementChild;
  let patched = false;
  let turned = false;
  if (live && live.classList && live.classList.contains('su-panel') && typeof document.createElement === 'function') {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const next = tpl.content.firstElementChild;
    turned = !!next && live.classList.contains('su-w') !== next.classList.contains('su-w');
    if (turned) turnForm(d, live, next);
    else {
      try { patched = !!next && patchInPlace(live, next); } catch { patched = false; }
      if (!patched && next) d.replaceChildren(next);
    }
  } else d.innerHTML = html;
  restoreTyped(d, typed);
  repaintCopied(d);
  const sc = d.querySelector('.su-scroll');
  if (sc) sc.scrollTop = turned || S.moved ? 0 : top;
  pendingFocus = null;
  if (hadFocus || pending) {
    const el = keep ? document.getElementById(keep) : null;
    if (el && el.disabled) { pendingFocus = keep; const t = document.getElementById('su-title'); if (t) t.focus({ preventScroll: true }); }
    else if (el) { el.focus({ preventScroll: true }); if (caret && typeof el.setSelectionRange === 'function') { try { el.setSelectionRange(caret[0], caret[1]); } catch { /* */ } } }
    // A control with no id that the patch kept keeps its focus (the press rule).
    else if (!keep && active && active.isConnected && d.contains(active)) { if (document.activeElement !== active) active.focus({ preventScroll: true }); }
    else if (!(S.flow && !untouched(S.flow) && focusFirstField(true))) { const t = (S.form && el0('su-dh')) || el0('su-title'); if (t) t.focus({ preventScroll: true }); }
  } else if (S.grab && S.form) focusId('su-title');   // the page that held the focus went behind
  S.grab = false;
  // The row of the place, and after a turn the open step, are in sight.
  const show = S.moved ? el0(rowId(S.row)) : turned && S.flow && !S.form ? d.querySelector('.su-flow') : null;
  if (show && typeof show.scrollIntoView === 'function') show.scrollIntoView({ block: 'nearest' });
  S.moved = false;
  // v4.21.1: what the press answered (common.js TELL) is in sight, once, when it is new.
  const told = [...d.querySelectorAll('.su-flow [data-su-tell]')].map((t) => t.getAttribute('data-su-tell') || t.textContent).join('\n');
  S.tell = !!told && told !== S.told;
  S.told = told;
  showTold();
}

/** The new answer and the press under it, in sight; the answer wins where both do not fit. */
function showTold() {
  if (!S.tell) return;
  const all = dock() ? dock().querySelectorAll('.su-flow [data-su-tell]') : [];
  const el = all[all.length - 1];
  if (!el || typeof el.scrollIntoView !== 'function') return;
  let row = (el.closest('.su-gs-err, .su-gs') || el).nextElementSibling;
  while (row && !row.classList.contains('su-acts-main')) row = row.nextElementSibling;
  if (row) row.scrollIntoView({ block: 'nearest' });
  el.scrollIntoView({ block: 'nearest' });
}

function focusId(id) {
  if (S.still) return true;
  // Wide: the branch's name stands for the narrow form's title and its Back.
  const el = (S.form && id === 'su-title' && el0('su-dh')) || el0(id) || (S.form && id === 'su-level-back' ? el0('su-dh') : null);
  if (el && typeof el.focus === 'function') { el.focus({ preventScroll: false }); showTold(); S.tell = false; return true; }
  return false;
}

// ── Presses ────────────────────────────────────────────────────────────

function parseTarget(el) {
  try { return JSON.parse(el.getAttribute('data-su-target') || 'null'); } catch { return null; }
}

function onPress(e) {
  const d = dock();
  if (!d) return;
  // A pressable row (A1): open the item inside the panel.
  const rowOpen = e.target && e.target.closest ? e.target.closest('[data-kit-row-open]') : null;
  if (rowOpen && d.contains(rowOpen)) {
    const id = String(rowOpen.getAttribute('data-kit-row-open') || '');
    if (id.indexOf('su-it:') === 0) { e.preventDefault(); openItem(id.slice(6)); }
    return;
  }
  const el = e.target && e.target.closest ? e.target.closest('[data-su-act]') : null;
  if (!el || !d.contains(el)) return;
  if (el.hasAttribute('disabled')) return;
  const act = el.getAttribute('data-su-act');
  S.lastPressed = el;
  const val = String(el.getAttribute('data-su-value') || '');
  switch (act) {
    case 'dismiss': leaveSetup(); return;
    case 'wide': setWide(!S.form); return;
    case 'branch': chooseBranch(val); return;
    case 'tree-fold': S.shut[val] = S.shut[val] !== true; S.treeFocus = 'group:' + val; render(); return;
    case 'tree-kid': focusFirstField() || focusId('su-dh'); return;
    case 'open-page': openBranchPage(val); return;
    case 'open-line': S.backTo = el.id || null; openLine(val); return;
    case 'card-open': openCard(val); return;
    case 'need-open': openNeed(); return;
    case 'agent-hide': askThen(() => setHidden(val, true, el), 'This step holds text you typed that is not saved. Hiding this agent loses it.'); return;
    case 'agent-show': setHidden(val, false, el); return;
    case 'level-back': goBack(); return;
    case 'fixall': {
      S.backTo = 'su-fixall';
      const m = setupLeftNow();
      stopFlow(); S.page = { kind: 'fixall' };
      startCardFlow({ section: 'agents-brain', item: null, flow: 'fix-all', step: 1, args: { items: m.fixAll, team: m.items.filter((i) => i.team).map((i) => i.title) } }, 'fixall', { own: true });
      focusId('su-level-back');
      return;
    }
    case 'undo-done': {
      const line = S.done.find((x) => x.id === val);
      if (!line || line.busy) return;
      line.busy = true;
      undoRuns(line.runIds).then((r) => {
        line.busy = false;
        if (r.ok) { line.kind = 'undone'; line.text += ' · put back'; } else { line.kind = 'error'; line.text += ' · ' + ((r.words && r.words.simple) || 'Undo did not finish.'); }
        render(); focusId('su-title');
        changed({});
        if (S.form) { if (S.page && isOne(S.page.key)) loadLine(S.page.key).catch(() => {}); else loadRuns().catch(() => {}); }
      });
      return;
    }
    case 'undo-run': {
      el.setAttribute('disabled', '');
      undoRuns([val]).then(async (r) => {
        S.done.unshift({ id: 'd' + (++doneSeq), text: r.ok ? 'Put back as it was' : ((r.words && r.words.simple) || 'Undo did not finish.'), kind: r.ok ? 'undone' : 'error', runIds: [] });
        const j = await getJson(BASE + '/runs').catch(() => null);
        S.runs = j && Array.isArray(j.runs) ? j.runs : S.runs;
        render(); focusId('su-level-back');
        changed({});
      });
      return;
    }
    case 'copy-commit': { const it = commitAsked(val); copyPress(el, it && it.prompt ? it.prompt : ''); return; }
    // Picture 08: what happened, for us (content-free; composed by the server's overview).
    case 'copy-report': { const it = setupLeftNow().items.find((i) => i.key === val); copyPress(el, it && it.report ? it.report : ''); return; }
    // Picture 09: the entry to paste into the agent's own MCP settings (read when its card opened).
    case 'copy-entry': copyPress(el, S.entry || ''); return;
    case 'commit-done': {
      // v4.21.0 (F1): git is asked again for these projects; the row goes only when git says the files are committed (v4.21.1: and pushed).
      const it = commitAsked(val);
      const list = it && Array.isArray(it.projects) ? it.projects : [];
      el.setAttribute('disabled', '');
      Promise.all(list.map((p) => sendJson('POST', '/api/setup/projects/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project) + '/recheck', {}).catch(() => null)))
        .then(() => refreshSetup()).catch(() => {}).then(() => {
          const still = commitAsked(val);
          S.done = S.done.filter((d) => d.waits !== true);   // one answer, the newest
          if (still) S.done.unshift({ id: 'd' + (++doneSeq), text: 'Still waiting · ' + commitWaits(still.list), kind: 'undone', runIds: [], waits: true, ...(val ? { at: val } : {}) });
          notify(); render(); focusId('su-commit-copy') || focusId('su-card-go') || focusId('su-dh') || focusId('su-title');
        });
      return;
    }
    case 'retry': refreshSetup().catch(() => {}); return;
    case 'key-where': S.keyWhere = !S.keyWhere; render(); focusId('su-key-where'); return;
    case 'toggle': {
      const id = el.getAttribute('data-su-id');
      const openNow = S.sectionOpen === id || (S.sectionOpen === null && currentOpen() === id);
      S.sectionOpen = openNow ? false : id;
      if (S.view && S.view.section !== id) { stopFlow(); S.view = null; }
      render();
      return;
    }
    case 'target': { const t = parseTarget(el); if (t) { if (!el.id) el.id = 'su-from-' + Math.random().toString(36).slice(2, 8); const to = setupTarget(t); if (to.need) S.need = needOfTarget(to); go(to); } return; }
    case 'href': goHref(el.getAttribute('data-su-href')); return;
    case 'agents-only':
      saveSetupState({ agentsOnly: !S.ui.agentsOnly }).then(() => refreshSetup());
      render();
      return;
    case 'copy-start': {
      const [dm, pj] = String(el.getAttribute('data-su-value') || '').split('/');
      copyPress(el, continuePrompt(dm, pj)).then((ok) => {
        if (S.view) S.view.notice = ok ? 'Copied. Paste it into your agent harness: it reads the project and saves its first handoff.' : 'Could not copy here.';
        if (S.view && S.view.kind === 'item') S.view.outcome = { kind: ok ? 'ready' : 'waiting', text: S.view.notice };
        render();
      });
      return;
    }
    // v4.18.0: the fast lane's off switch (Backup item, "Keep your computers in step · On").
    case 'lane-off': {
      if (el.disabled) return;
      el.disabled = true;
      sendJson('POST', '/api/sync/lane', { on: false }).catch(() => null).then((j) => {
        const ok = !!(j && j.ok === true && j.on === false);
        const text = ok ? LANE_CARD.off : (j && j.error ? String(j.error) : 'It could not be turned off just now.');
        if (ok) changed({ section: 'backup', item: 'backup', flow: null });
        openItem('backup', { outcome: { kind: ok ? 'ready' : 'needs-you', text } });
      });
      return;
    }
    case 'first-no': S.firstNo = true; render(); focusId('su-sec-get-started-h'); return;
    case 'messaging': saveSetupState({ messaging: el.getAttribute('data-su-value') }); render(); return;
    default: break;
  }
  // Everything else belongs to the flow on screen.
  if (S.flow && el.closest('.su-flow')) {
    const f = S.flow;
    if (oldPreview(f)) {
      // The change was read a while ago and its permission to write has run out: read it again. The same → this press counts; not the same → the person sees it first.
      readPreviewAgain(f).then((same) => { if (S.flow !== f) return; const b = el0(el.id) || el; if (same) pressFlow(f, act, b); else focusFirstField(true) || focusId('su-dh'); }).catch((err) => { try { console.error('[setup] preview failed', err); } catch { /* */ } });
      return;
    }
    pressFlow(f, act, el);
  }
}
/** One press in the open step. F16: from here it holds the person's work (copying a card's prompt changes nothing). */
function pressFlow(f, act, el) {
  if (!(act === 'agent-go' && f.card)) f.touched = true;
  Promise.resolve(f.mod.press(act, el, f.st, apiFor(f))).catch((err) => { try { console.error('[setup] press failed', err); } catch { /* */ } });
}

function currentOpen() {
  const nx = S.overview && S.overview.next && typeof S.overview.next === 'object' ? S.overview.next.section : null;
  return nx;
}

function onInput(e) {
  const el = e.target;
  if (!el || !el.getAttribute) return;
  // What a field held before the person wrote in it (typedField); never what they wrote.
  if (S.flow && el.id && el.closest && el.closest('.su-flow')) { S.flow.first = S.flow.first || {}; if (!Object.prototype.hasOwnProperty.call(S.flow.first, el.id)) S.flow.first[el.id] = String(el.getAttribute('value') || ''); }
  const sec = el.getAttribute('data-su-filter');
  if (sec) { S.filter[sec] = el.value; render(); return; }
  // v4.19.0: a flow may follow what is typed (an invite code is read as it is pasted); the fields stay the person's.
  if (S.flow && typeof S.flow.mod.input === 'function' && el.closest && el.closest('.su-flow')) S.flow.mod.input(el, S.flow.st, apiFor(S.flow));
}
function onToggle(e) {
  const det = e.target;
  if (!det || !det.getAttribute) return;
  const key = det.getAttribute('data-fold-key') || '';
  if (key.indexOf('su-fold-') === 0) S.foldOpen[key.slice(8)] = det.open;
}

function onKey(e) {
  if (!S.open) return;
  const d = dock();
  if (!d || !d.contains(document.activeElement)) return;
  if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'search') {
    // Enter in a flow's field presses that flow's primary.
    const p = d.querySelector('.su-flow .su-acts-main .btn-primary:not([disabled]), .su-flow .cn-field ~ .su-acts [data-kit-btn]:not([disabled])');
    if (p) { e.preventDefault(); p.click(); }
    return;
  }
  if (S.form && e.key !== 'Escape' && treePress(e)) return;
  if (e.key !== 'Escape') return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.lb-menu')) return;
  e.preventDefault();
  if (document.activeElement.id === 'su-tree-find' && document.activeElement.value) { S.filter.tree = ''; document.activeElement.value = ''; render(); return; }
  leaveSetup();
}

/** A key in the tree (tree.js treeKey). Moving only moves; Enter is the row's own press. */
function treePress(e) {
  const a = document.activeElement;
  if (e.metaKey || e.ctrlKey || e.altKey || !a || !a.closest) return false;
  const rows = treeRows(setupLeftNow(), placeNow(), treeOpts());
  const to = (key) => {
    const next = el0(rowId(key));
    if (!next) return;
    S.treeFocus = key;
    // The row's own ··· menu goes into the Tab order with it.
    dock().querySelectorAll('.su-tn').forEach((b) => { const t = b === next ? '0' : '-1'; b.setAttribute('tabindex', t); const more = b.parentNode.querySelector('.su-tn-menu button'); if (more && more.closest('li') === b.parentNode) more.setAttribute('tabindex', t); });
    next.focus({ preventScroll: false });
  };
  if (a.id === 'su-tree-find') { const r = rows.find((x) => x.level === 2); if (e.key !== 'ArrowDown' || !r) return false; e.preventDefault(); to(r.key); return true; }
  if (!a.closest('.su-tree')) return false;
  const at = rows.find((r) => rowId(r.key) === a.id);
  const act = at ? treeKey(rows, at.key, e.key) : null;
  if (!act) return false;
  e.preventDefault();
  if (act.focus) to(act.focus);
  else { S.shut[act.fold] = S.shut[act.fold] !== true; S.treeFocus = 'group:' + act.fold; render(); }
  return true;
}

/**
 * v4.16 doors kept for one release (pages that carry `data-su-open`): they
 * now open the v4.17 flows through the one door.
 */
export function openInstructionsUpdate(o) {
  const x = o || {};
  if (!x.domain || !x.project) return;
  openSetupAt({ section: 'agents-brain', item: 'project:' + x.domain + '/' + x.project, flow: 'instructions', args: { domain: x.domain, project: x.project }, from: x.from || undefined });
}
export function openSkillsUpdate(o) {
  const x = o || {};
  if (!x.harness) return;
  openSetupAt({ section: 'connect', item: 'harness:' + x.harness, flow: 'skills', args: { harness: x.harness }, from: x.from || undefined });
}

function onDocPress(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-su-open]') : null;
  if (!el) return;
  const kind = el.getAttribute('data-su-open');
  if (!el.id) el.id = 'su-open-from-' + Math.random().toString(36).slice(2, 8);
  if (kind === 'skills-update') { e.preventDefault(); openSkillsUpdate({ harness: el.getAttribute('data-su-harness') || '', from: el.id }); return; }
  if (kind === 'update') { e.preventDefault(); openInstructionsUpdate({ domain: el.getAttribute('data-su-domain') || '', project: el.getAttribute('data-su-project') || '', from: el.id }); return; }
  if (kind === 'target') { e.preventDefault(); let t = null; try { t = JSON.parse(el.getAttribute('data-su-target') || 'null'); } catch { t = null; } if (t) openSetupAt(Object.assign({}, t, { from: el.id })); }
}

function bindDoc() {
  if (docBound || typeof document === 'undefined') return;
  docBound = true;
  document.addEventListener('click', onDocPress);
  // The tray's deep link and any page: `curator:open-setup` (detail = a SetupTarget).
  document.addEventListener(VIEWED_PROJECT, followProject);
  // Wide, with the focus on nothing (a press on an empty place): Escape still closes Setup.
  document.addEventListener('keydown', (e) => { const a = document.activeElement; if (e.key === 'Escape' && !e.defaultPrevented && S.form && (!a || a === document.body)) { e.preventDefault(); leaveSetup(); } });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('popstate', onBack);
    try { const q = window.matchMedia(WIDE_MEDIA); q.addEventListener('change', () => { if (S.open) { paintForm(); render(); } }); } catch { /* no matchMedia: the form stays as chosen */ }
  }
  document.addEventListener(OPEN_SETUP, (e) => { openSetupAt(e && e.detail ? e.detail : {}); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.open && S.flow && S.flow.mod.resume) S.flow.mod.resume(S.flow.st, api);
    if (!document.hidden && S.open && oldPreview(S.flow)) readPreviewAgain(S.flow).catch(() => {});
  });
}

function bindOnce() {
  if (bound || typeof document === 'undefined') return;
  const d = dock();
  if (!d) return;
  bound = true;
  bindDoc();
  d.addEventListener('click', onPress);
  d.addEventListener('keydown', onKey);
  d.addEventListener('input', onInput);
  d.addEventListener('toggle', onToggle, true);
  onProChange(() => { if (S.open) render(); });
}

/** Tests: forget every state, as a fresh page would. */
export function __resetSetup() {
  stopFlow(); stopOverviewPoll();
  S.wide = false; S.aside = false; S.open = false; paintForm(); S.seen = ''; S.dm = null; S.dmAsking = null; S.shut = {}; S.treeFocus = null; S.row = null; S.chosen = null; S.arrival = null; S.settling = false; S.backing = false; S.need = null;
  S.open = false; S.overview = null; S.loading = false; S.failed = false; S.ui = { dismissed: false, agentsOnly: false, messaging: null };
  S.page = null; S.card = null; S.done = []; S.facts = null; S.orch = null; S.team = null; S.runs = null; S.backTo = null; S.held = null; S.plan = null; S.planAt = 0; S.checking = false;
  S.sectionOpen = null; S.door = false; S.view = null; S.filter = {}; S.foldOpen = {}; S.keyWhere = false; S.returnFocusTo = null; S.scrollY = null;
  subs.clear(); bound = false;
  if (askTimer) clearTimeout(askTimer); askTimer = null; asked = 0;
}
// planModel is re-exported for the e2e's own read of what the panel said; allItems for P1.
export { planModel, allItems };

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
// from that one reading through `onSetupOverview`. A project's or an agent's
// page, and Backup's fast lane, read `GET /api/setup/connect/item?id=…`.
//
// SIX LAYERS IN ONE FIXED ORDER (v4.22.0, tree.js), the same blocks narrow and
// wide; `pageNow` draws the page of the row the panel is on, for both forms.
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
// `POST /api/config/ui-state {setup}`.

import { navigate, afterViewMount, requestDomain, requestDomainFold, ADD_SOURCES_FOLD, requestSettingsSection, currentMountToken } from '../../app.js';
import { requestProject, viewedProject, VIEWED_PROJECT } from '../memory.js';
import { loadUiState, durableStorage } from '../../shared/ui-state.js';
import { liveLine, saidHtml, sectionPageHtml, stepFrame, unreadHtml } from './page.js';
import { placeOf, treeRows, treeHtml, treeKey, placeAfter, flowTitle, groupOfRow, rowId, LAYER_OF, SECTION_OF, TREE_WORDS } from './tree.js';
import { tokenDetailsHtml } from './github.js';
import { widePanelHtml, leftHtml, projectHtml, agentHtml, flowHtml as wideFlowHtml, endHtml, techLines, doorWords } from './wide.js';
import { startHtml, githubHtml, teamHtml, connectHtml, noProjectsHtml } from './layers.js';
import { confirmThen } from '../../shared/confirm.js';
import { patchInPlace } from '../../shared/morph.js';
import { projectMenu } from '../../shared/project-actions.js';
import { openComputerNameDrawer } from '../../shared/computer-name.js';
import { writeClipboard, copyPress, markCopied, repaintCopied } from '../../shared/copy.js';
import { labelOfHarness, leftModel, nextCard, railLeft, restWords, commitOf, sentOf, sentUnknownOf, commitWaits, LAYER_TITLES } from './left.js';
import { levelHead, levelOneHtml, recentRowsHtml, teamProjectOf, crumbHtml, heldHtml, doneLinesHtml, cardHtml, sentCardHtml, sentUnknownHtml, cardText, needCardHtml, LEVEL_TEXT, REMOVE_TEXT, esc as escL } from './level.js';
import { setupFigure, shouldAutoOpen, planModel, allItems, OVERVIEW_POLL_MS, overviewPollDelay, overviewAskAgain, overviewTickAllowed, orchestrateLine, teamLine } from './model.js';
import { setupTarget, itemGone, FALLBACK_WORDS } from './target.js';
import { drillModel, findItem } from './items.js';
import { TEAM_SETUP, SKILLS_BOTH_NOW, refusalWords as plainRefusal } from '../../shared/words.js';
import { softIn } from '../../shared/row-motion.js';
import { askForFolder, folderSaid } from './flows/knowledge-folder.js';
import { nameBeside, placeSign, setPlaces } from '../../shared/agent-place.js';
import { mountProofs } from './proof/wire.js';
import { FLOWS, pageDoorOf, PAGE_DOOR_FLOWS, LANE_CARD } from './flows/index.js';
import { listProjects } from './flows/connect.js';
import { continuePrompt } from '../projects/model.js';
import { CHANGED } from '../../shared/changed.js';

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
  ui: { dismissed: false, agentsOnly: false },
  view: null,                 // { notice?, outcome? }: what was said about the layer's page on screen
  flow: null,                 // { id, mod, st, target, parent, was }
  filter: {}, keyWhere: false,
  folder: null,               // v4.24.0: what "Change…" of the knowledge folder answered: { busy } | { error, backup }
  returnFocusTo: null, scrollY: null,
  // v4.17.1 (package UI, A31): the two levels.
  page: null,                 // null = level 1 (wide: What is left) · {kind:'left'} · {kind:'item', key} · {kind:'fixall'} · {kind:'recent'} · {kind:'section', section}
  card: null,                 // the key of the card whose flow is open on the page
  done: [],                   // this visit's outcome lines, newest first: {id, text, kind, runIds}
  plan: null, planAt: 0,      // POST /api/setup/instructions-all/plan (what is older, what is a team's)
  settled: new Set(),
  checking: false, runs: null, backTo: null, lastPressed: null,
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
  shut: {}, away: false, treeFocus: null, row: null, moved: false,
  lane: null, laneAsking: false,   // GET /item?id=backup's answer, for the fast lane's line on GitHub and your computers
  land: null,                 // the heading a link asked for ('su-part-github'): in sight once its page stands
  settling: false,            // a step was just finished and the overview is being read again: no next step is offered yet
  eager: false,               // a door opened this branch: its main button gets the focus once its change is read
  still: false,               // a press in the tree: the focus stays there
  ghAsked: false,             // GitHub access is on screen and GitHub was asked for this visit
  sent: null, sentKey: '', sentFor: '', sentSeq: 0, sentStop: null,   // GET /api/setup/connect/sent while open, once per ask-set per opening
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
    enterHistory();
  } else {
    if (main && S.mainTop !== null) main.scrollTop = S.mainTop;
    S.mainTop = null; S.eager = false;
    leaveHistory();
  }
}
/** Does the narrow panel stand beside a page without a list, or over it, on its buttons? shell.css's own number. */
const BESIDE_MEDIA = '(min-width: 1132px)';
function roomBeside() { try { return typeof window.matchMedia !== 'function' || window.matchMedia(BESIDE_MEDIA).matches; } catch { return true; } }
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
export function setupLeftNow() { return leftModel(S.overview, { plan: S.plan, settled: S.settled, sent: S.open ? S.sent : null }); }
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
async function getJson(url, signal) {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, ...(signal ? { signal } : {}) });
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
/** Subscribe to every new reading: cb(overview, figure, left, pressed). `pressed`: the person caused it, so what it
 *  brings is drawn at once; a reading of the clock's or of an opening waits where a list stands still (Home). */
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
function notify(pressed = false) {
  told = true;
  const f = setupFigure(S.overview);
  const left = setupLeftNow();
  for (const cb of Array.from(subs)) { try { cb(S.overview, f, left, pressed); } catch (e) { try { console.error('[setup] listener failed', e); } catch { /* */ } } }
}

let readSeq = 0;
// v4.17.1 (E5): SINGLE FLIGHT. A read asked while one is in flight is not a
// second request: it is ONE more read after the current one lands (so a
// caller that asks after a write still gets a reading made after it), and
// every caller in between shares that one.
let inFlight = null;
let again = null;
let againFor = null;   // what the waiting read was asked for, by all who share it: a press is never lost behind the clock's own
/** Asked because something changed here (`plan`) or because the person pressed for it. */
const pressedFor = (o) => !!(o && (o.plan === true || o.pressed === true));
const bothAsked = (a, b) => ({ plan: !!(a.plan || b.plan), pressed: !!(a.pressed || b.pressed), settled: !!(a.settled || b.settled), quiet: !!(a.quiet && b.quiet) });
/** Read the overview again and repaint every surface that shows it. */
export function refreshSetup(o) {
  if (inFlight) {
    againFor = bothAsked(o || {}, againFor || o || {});
    if (!again) { const next = () => { const a = againFor; again = null; againFor = null; return refreshSetup(a); }; again = inFlight.then(next, next); }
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
  const before = S.open || quiet ? overviewSig(S.overview) : null;
  const planBefore = quiet ? JSON.stringify(S.plan) : null;
  const projectsBefore = S.open && S.overview ? projectKeys() : [];
  try {
    const j = await getJson(BASE + '/overview' + (S.ui.agentsOnly ? '?agentsOnly=1' : ''));
    if (my !== readSeq) return S.overview;
    if (j && j.ok !== false && Array.isArray(j.sections)) { S.overview = j; setPlaces(j.places); S.failed = false; } else if (!S.overview) S.failed = true;
  } catch { if (my === readSeq && !S.overview) S.failed = true; }
  // A press may have changed a file: what GitHub was asked about the text from before is asked again (the server keeps
  // the answer for a text that is the same). The card stands until the new answer is there.
  if (o && o.plan === true) S.sentKey = '';
  S.loading = false;
  await refreshPlan(!!(o && o.plan)).catch(() => {});
  if (my === readSeq) S.checking = false;
  if (o && o.settled === true) S.settling = false;
  if (quiet && before !== null && overviewSig(S.overview) === before && JSON.stringify(S.plan) === planBefore) { askAgainWhileChecking(); return S.overview; }
  notify(pressedFor(o));
  if (S.open) keepPlace(projectsBefore);
  if (S.open) render();
  // The page's parts come from its own reading, so they are read again when this one brought something new.
  if (S.open && S.page && S.page.kind === 'item' && isOne(S.page.key) && before !== null && overviewSig(S.overview) !== before) loadLine(S.page.key).catch(() => {});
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
    if (s) S.ui = { dismissed: s.dismissed === true, agentsOnly: s.agentsOnly === true };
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
 * hand focus back to on close.
 */
export function openSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d) return;
  bindOnce();
  if (typeof opts.from === 'string' && opts.from) S.returnFocusTo = opts.from;
  else if (!S.open) S.returnFocusTo = 'rail-setup';
  if (!S.open) {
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
  }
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
 * `keep`: Setup made room by itself, so a new person's first Setup is not "dismissed".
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
  S.open = false; S.view = null;
  // The outcome lines live while Setup is open; after that, Undo is in Recent changes.
  S.page = null; S.card = null; S.done = []; S.need = null; S.lane = null; S.land = null; S.away = false;
  S.dm = null; S.dmAsking = null; S.runs = null; S.chosen = null; S.aside = false; S.settling = false; S.treeFocus = null; S.shut = {}; delete S.filter.tree; delete S.filter.recent; S.grab = false; S.arrival = null;
  dropSent();
  paintForm();   // before the focus goes back: nothing in an inert page can take it
  d.hidden = true;
  d.innerHTML = '';
  document.body.classList.remove(DOCK_CLASS);
  stopOverviewPoll();
  paintToggles();
  if (!S.ui.dismissed && opts.keep !== true) saveSetupState({ dismissed: true });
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
    if (el.closest('[hidden]')) return false;   // v4.22.0: folded away while its press runs (flows/phone.js step 3)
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
    stopFlow(); S.page = { kind: 'item', key: 'commit' }; S.view = null; S.card = null; render(); focusId('su-commit-copy') || focusId('su-level-back');
    return;
  }
  const t = setupTarget(raw);
  // "‹ Back to Setup" (Settings): it stepped aside for that page, so it stands again as it stood.
  if (raw && raw.back === true && S.open && S.aside) { S.aside = false; paintForm(); }
  openSetup({ focus: true, from: t.from || undefined });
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
  S.backTo = rowId(to);   // Back lands on this project's row
  openLine(to, { focus: false, top: true });
  // A project this reading does not list yet (just created): read again, then say what is true.
  if (!setupLeftNow().projects.some((l) => l.key === to)) refreshSetup().catch(() => {});
}

/** The flows a branch's own next step already is, by its group (left.js). */
/** The need a target was pressed for (F63), or null. Agent instructions are always the card with its one press (v4.22.0, B2 F13). */
const needOfTarget = (t) => (t.valid && isOne(t.item) && NEED_FLOWS.indexOf(t.flow) !== -1 ? Object.assign({ key: t.item, flow: t.flow, target: t.flow === 'instructions' ? Object.assign({}, t, { args: Object.assign({}, t.args, { card: true }) }) : t, doneId: null, cls: '', title: '', line: '' }, t.need) : null);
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
    const left = itemOf(m, t.item);
    const isLeft = !!left;
    // A door that names a step the card does not offer by itself (a folder, another agent harness's skills) opens it at once
    // (D5; v4.20.0: a notice lands on ITS fix, also when the branch needs something else too).
    if (t.flow && FLOWS[t.flow] && (!isLeft || (STEP_OF[left.group] || []).indexOf(t.flow) === -1 || (t.need && t.need.cls === 'copy'))) startCardFlow(Object.assign({}, S.need && S.need.key === t.item && S.need.flow === t.flow ? S.need.target : t), t.item, { own: true });
    return;
  }
  // A list is on the first level itself: its block there. Orchestrate is a part of each project.
  if (t.valid && !t.item && !t.flow && !LAYER_OF[t.section]) {
    toLevelOne({ focus: false });
    const key = t.section === 'connect' ? 'group:agents' : t.section === 'agents-brain' ? (setupLeftNow().projects.length ? 'group:projects' : 'projects') : '';
    if (key) { S.treeFocus = key; render(); }
    (key && focusId(rowId(key))) || focusId('su-title');
    return;
  }
  if (!t.valid) { showSection(t.section, { notice: t.fallback === 'section' ? FALLBACK_WORDS.section : null }); return; }
  // An item the door named that this computer no longer lists.
  if (itemGone(t, S.overview) === true) { showSection(t.section, { notice: /^project:/.test(t.item) ? FALLBACK_WORDS.gone : FALLBACK_WORDS.goneItem }); return; }
  if (t.flow && PAGE_DOOR_FLOWS.indexOf(t.flow) !== -1) {
    showSection(t.section);
    pageDoor(pageDoorOf(t.flow, t.args), t);
    return;
  }
  // This computer has its backup already, so the computer to add is another one.
  if (t.flow === 'add-computer' && backupOn()) { startFlow(Object.assign({}, t, { flow: 'another-computer' })); return; }
  if (t.flow && FLOWS[t.flow]) { startFlow(t); return; }
  showSection(t.section);
}

/**
 * The page of a section: its layer's (Start, GitHub and your computers, Team), or the way to connect one more agent.
 * A link keeps the section's name, so one to GitHub access lands on that part of the page.
 */
function showSection(section, said) {
  if (!LAYER_OF[section] && section !== 'connect' && section !== 'agents-brain') { toLevelOne(); return; }
  stopFlow();
  S.page = { kind: 'section', section }; S.card = null; S.need = null;
  S.view = said || null;
  S.lane = null;
  S.land = section === 'github' ? 'su-part-github' : null;
  render();
  if (S.land && focusId(S.land)) landNow(); else focusId('su-level-back');
}
/** The heading a link asked for, at the top of the page (again when a late reading grew what stands above it). */
function landNow() {
  const el = S.land && el0(S.land);
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
}

// ── Flows ──────────────────────────────────────────────────────────────

function ctxNow() { return { overview: S.overview, wide: S.form, githubRows: githubRows() }; }

function startFlow(t, opts) {
  const mod = FLOWS[t.flow];
  if (!mod) return;
  const parent = opts && opts.returnTo && S.flow ? S.flow : null;
  if (!parent) stopFlow(); else if (parent.mod.stop) parent.mod.stop(parent.st);
  const st = mod.init(t, ctxNow());
  // `page`: where the flow it came from stood, so the way back is the same page (v4.20.0: a team's page → its GitHub token → back).
  // `connect`: opened from the page Connect another agent harness, so Back is that page again.
  S.flow = { id: t.flow, mod, st, target: t, parent, page: parent ? S.page : null, connect: !!(S.page && S.page.kind === 'section' && S.page.section === 'connect') };
  if (!S.page || S.page.kind !== 'section' || S.page.section !== t.section) S.page = { kind: 'section', section: t.section };
  S.card = null; S.view = null; S.lane = null;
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
    refreshSetup().then(() => { if (S.flow && typeof S.flow.mod.load === 'function') S.flow.mod.load(S.flow.st, api); if (S.flow && S.flow.mod.resume) S.flow.mod.resume(S.flow.st, api); }).catch(() => {});
    render(); focusId('su-title');
    return;
  }
  stopFlow();
  if (x.item) { openItem(x.item, { outcome: x.outcome || null }); return; }
  showSection(x.section || (f && f.target.section) || '', x.outcome ? { outcome: x.outcome } : null);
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

/** The page of an item: a project's or an agent's own, with what was said of it as an outcome line; any other's is its layer's. */
async function openItem(id, o) {
  const opts = o || {};
  // v4.22.0 (B2 F1): Claude & ChatGPT is a row of the first level whose page IS its flow; the server has no item of that
  // name, so asking for one answered "That request was not understood". Back out of it is the first level.
  if (id === 'phone') { toLevelOne(); return; }
  if (!isOne(id)) { showSection(setupTarget({ item: id }).section, opts.outcome ? { outcome: opts.outcome } : null); return; }
  const said = opts.outcome && opts.outcome.text ? opts.outcome : null;
  if (said) S.done.unshift({ id: 'd' + (++doneSeq), text: String(said.text), kind: said.kind === 'needs-you' || said.kind === 'error' ? 'error' : 'ready', runIds: [], at: id });
  await openLine(id);
}

// ── Page doors (Tier 2 and A24: Setup guides, the page does) ───────────

function pageDoor(door, t) {
  if (!door) return;
  switch (door.page) {
    case 'settings':
      // v4.24.1: from Start itself (`t`; a step of a flow stays open and needs no way back) the keys carry "‹ Back to Setup".
      requestSettingsSection(t && door.section === 'keys' ? 'keys-from-setup' : door.section || 'providers');
      navigate('settings');
      if (t && !roomBeside()) closeSetup({ keep: true });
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

// ── Render ─────────────────────────────────────────────────────────────

/** Backup already connected here (then the A2 question is answered). */
function backupOn() {
  const s = S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((x) => x.id === 'backup') : null;
  const it = s && Array.isArray(s.items) ? s.items.find((i) => i && i.id === 'backup') : null;
  return !!(it && it.state !== 'off');
}

/** A fold's name across two paints: its id, else its label and which one of that label it is. */
function foldKey(el, summary, seen) {
  if (el.id) return '#' + el.id;
  if (!summary) return null;
  const label = summary.textContent.replace(/\s+/g, ' ').trim();
  const n = seen.get(label) || 0;
  seen.set(label, n + 1);
  return 'summary:' + label + ':' + n;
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
  const seen = new Map();
  d.querySelectorAll('details').forEach((el) => {
    const s = el.querySelector('summary');
    const k = foldKey(el, s, seen);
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
  const seen = new Map();
  d.querySelectorAll('details').forEach((el) => {
    const s = el.querySelector('summary');
    const k = foldKey(el, s, seen);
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
  S.page = null; S.card = null; S.view = null; S.need = null; S.land = null;
  render();
  const from = o && o.focus === false ? null : treeRows(setupLeftNow(), placeNow(), treeOpts()).find((r) => rowId(r.key) === S.backTo);
  if (from) { S.treeFocus = from.key; render(); }   // the row it came from is the one in the Tab order again
  const back = o && o.focus === false ? null : (S.backTo && document.getElementById(S.backTo)) || null;
  if (back) back.focus({ preventScroll: false }); else if (!(o && o.focus === false)) focusId('su-title');
}

/** Level 2 for one line (a project, an agent), a section, or Recent changes. */
async function openLine(key, o) {
  const k = String(key || '');
  if (/^section:/.test(k)) { await go(setupTarget({ section: k.slice(8) })); return; }
  // A row of the first level that is a page: a layer, one more agent harness, the first project.
  const page = /^layer:/.test(k) ? SECTION_OF[k.slice(6)] : k === 'connect' ? 'connect' : k === 'projects' ? 'agents-brain' : '';
  if (page) { showSection(page); return; }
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
  S.card = null; S.view = null; S.dm = null; S.settling = false; S.land = null;
  if (S.need && S.need.key !== k) S.need = null;
  // What else is left (the narrow form's line under its card), and Recent changes.
  if (k === 'left' || k === 'recent') { delete S.filter.recent; S.page = { kind: k }; S.runs = null; render(); focusId('su-level-back'); return; }
  S.page = { kind: 'item', key: k };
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
  // Its own facts on this computer (a project's folder and agents, an agent's connection and skills).
  const j = await getJson(BASE + '/item?id=' + encodeURIComponent(k)).catch(() => null);
  if (!here()) return;
  if (!j || j.ok === false) { if (!(S.dm && S.dm.key === k)) { S.dm = { key: k, ans: j || { ok: false, words: { simple: 'This could not be read just now.' } } }; render(); } return; }
  S.dm = { key: k, ans: j };
  render();
}

// ── The place, and its page ─────────────────────────────────────

/** The panel's place as a row of the tree. */
function placeNow() {
  return placeOf({ page: S.page, flow: S.flow });
}
/** A project's ··· menu (shared/project-actions.js: Rename…, the two copies, Delete…), at the end of its row in the tree and beside its name. After a change Setup reads itself again (keepPlace). */
const menuFor = (place) => (key, tab) => { const [domain, project] = key.slice(8).split('/'); return projectMenu({ domain, project, place, tab }); };
const projectKeys = () => setupLeftNow().projects.map((l) => l.key);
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
  return { menuOf: menuFor('setup'), find: S.filter.tree || '', shut: S.shut, away: S.away, focus: S.treeFocus, left: S.form };
};

/**
 * F35: "I don't use this one", and Show again. The server decides whether it may be hidden (POST /hide) and keeps it for this
 * computer only. Hidden, the page to connect one more opens with the way back in the focus; shown again, its own page.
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
  if (!S.open || (S.page && S.page.kind === 'item' ? S.page.key : null) !== at) return;   // the person is somewhere else by now
  await openLine(hidden ? 'connect' : 'harness:' + harness);
  if (hidden) focusId('su-show-' + harness);
}

/** An agent harness the person once named here themself: off this computer's list (PUT /api/setup/tools). It stops a check and deletes nothing. */
async function removeOwn(name, btn) {
  if (S.hiding) return;
  S.hiding = true;
  const id = btn && btn.id;
  const at = S.page && S.page.kind === 'item' ? S.page.key : null;
  const j = await sendJson('PUT', '/api/setup/tools', { removeCustom: name }).catch(() => null);
  S.hiding = false;
  const ok = !!j && j.ok === true;
  S.done.unshift({ id: 'd' + (++doneSeq), text: ok ? name + ' is off this computer’s list. Nothing was uninstalled.' : (j && j.error) || 'The Curator did not answer. Nothing was changed.', kind: ok ? 'ready' : 'error', runIds: [], at });
  if (ok) await refreshSetup({ plan: true }).catch(() => {});
  render();
  focusId(ok ? 'su-new-custom' : id);
}

/** A press on a row: wide, its page shows on the right at once and the focus stays in the tree; narrow, its page opens (Back returns to the row). */
function chooseBranch(key) {
  const p = placeNow();
  S.treeFocus = key; S.eager = false;
  if (!S.form) { S.backTo = rowId(key); S.held = null; openLine(key).catch((err) => { try { console.error('[setup] page failed', err); } catch { /* */ } }); return; }
  if (p.row === key && !p.kid) { render(); return; }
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
  if (/^project:/.test(row)) { const [d, p] = row.slice(8).split('/'); requestProject(d, p); openPageNow('memory'); return; }
  openPageNow(/^layer:/.test(row) ? { github: 'sync', team: 'shared', start: 'domains' }[row.slice(6)] || 'home' : 'memory');
}

// THE CHANGE IS ALREADY READ (wide only): the project or agent on screen that needs something has its card's flow started by
// Setup itself (`auto`), so the press on the card is the one that writes. It reads, never writes; it is read once
// for the branch on screen, not while the keyboard moves; it takes no focus; and until the person presses something
// in it, it is nobody's unfinished work.
const PREVIEW_OLD_MS = 8 * 60 * 1000;   // the server keeps a preview's token for 10 minutes
const untouched = (f) => !!(f && f.auto && !f.touched);
const oldPreview = (f) => untouched(f) && Date.now() - f.at > PREVIEW_OLD_MS;
const NO_PREVIEW = Object.freeze(['team-token', 'report', 'commit', 'copy']);

/** One branch's actionable item (from What is left, or an idle project's own instructions step). */
const itemOf = (m, key) => m.items.find((i) => i.key === key) || (m.projects.find((l) => l.key === key) || {}).step || null;

/** The card whose change belongs on screen now, or null. */
function previewKey() {
  if (S.settling || S.view) return null;
  const m = setupLeftNow();
  if (!m.known) return null;
  const pg = S.page;
  // What is left shows what there is to do; its change is read at the press (owner's picture 01).
  const it = pg && pg.kind === 'item' ? itemOf(m, pg.key) : null;
  return it && NO_PREVIEW.indexOf(it.group) === -1 ? it.key : null;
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
function askSetKey(m) {
  const list = m && Array.isArray(m.toAsk) ? m.toAsk : [];
  if (!list.length) return '';
  return list.map((p) => p.domain + '/' + p.project + ':' + p.files.slice().sort().join(',')).sort().join('|');
}
/** Nobody waits for that answer any more: the request is given up, and the server stops asking GitHub with it. */
function dropSent() {
  S.sent = null; S.sentKey = ''; S.sentFor = ''; S.sentSeq++;
  if (S.sentStop) { S.sentStop.abort(); S.sentStop = null; }
}
/** Ask /sent only while Setup is open, once per set of ask projects+files per opening, again if the set changes or a press wrote. */
function askSent() {
  if (!S.open) return;
  const key = askSetKey(setupLeftNow());
  if (!key) { if (S.sentKey || S.sent || S.sentStop) dropSent(); return; }
  if (key === S.sentKey) return;
  const before = S.sentFor === key ? S.sent : null;   // the same files, asked again
  dropSent();
  S.sent = before; S.sentKey = key; S.sentFor = key;
  const stop = S.sentStop = new AbortController();
  const seq = S.sentSeq;
  getJson(BASE + '/sent', stop.signal).then((j) => {
    if (!S.open || seq !== S.sentSeq || askSetKey(setupLeftNow()) !== key) return;
    S.sentStop = null;
    S.sent = j && j.ok === true && Array.isArray(j.projects) ? j.projects : null;
    render();
  }).catch(() => {
    if (!S.open || seq !== S.sentSeq) return;
    S.sentStop = null;
    if (S.sent) { S.sent = null; render(); }   // no answer, no card
  });
}
/** What the branch on screen still lacks is asked for once (after the panel stands, so a door's own branch is not read twice). */
function ensureBranch() {
  askGithub();
  askSent();
  if (!S.overview) return;
  const pg = S.page;
  const lists = () => (S.page ? S.page.kind === 'recent' || S.page.kind === 'left' : S.form);
  if (lists()) {
    if (S.runs !== null || S.runsAsking) return;
    S.runsAsking = true;
    Promise.resolve().then(() => (S.open && lists() ? loadRuns() : null)).finally(() => { S.runsAsking = false; });
  } else if (onGithub() && backupOn()) {
    if (S.lane !== null || S.laneAsking) return;
    S.laneAsking = true;
    getJson(BASE + '/item?id=backup').catch(() => null).then((j) => {
      S.laneAsking = false;
      S.lane = j || { ok: false, words: { simple: 'This could not be read just now.' } };
      if (onGithub()) { render(); landNow(); }
    });
  } else if (!pg) { /* the narrow first level needs nothing more */ } else if (pg.kind === 'item' && isOne(pg.key) && S.dmAsking !== pg.key) loadLine(pg.key).catch(() => {});
}
/** GitHub and your computers is on screen, with no step open over it. */
const onGithub = () => !!(S.open && !S.flow && S.page && S.page.kind === 'section' && LAYER_OF[S.page.section] === 'github');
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
  const on = !!(S.page && S.page.kind === 'section' && LAYER_OF[S.page.section] === 'github');
  if (!on) { S.ghAsked = false; return; }
  if (S.ghAsked || S.flow || !githubRows().length || (typeof document !== 'undefined' && document.hidden)) return;
  S.ghAsked = true;
  sendJson('POST', '/api/github-access/refresh', {}).then((j) => { if (j && j.ok === true) { takeGithub(j.rows); if (onGithub()) { render(); landNow(); } } }).catch(() => {});
}
async function loadRuns() {
  const j = await getJson(BASE + '/runs').catch(() => null);
  S.runs = j && Array.isArray(j.runs) ? j.runs : [];
  render();
}

/**
 * v4.19.0 (F5): BACK IS ONE BUTTON, the crumb's. Inside a flow it goes one step
 * back (`mod.back(st)` names the flow's own press for that, or null on its first
 * step); then out of the flow to the page it was opened from; then to the first level.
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
    // The agents' list is on the first level itself: Back goes there, unless one more was being connected from its own page.
    if (f.target.section !== 'connect' || f.target.item || f.connect) {
      if (f.target.item) { openItem(f.target.item); return; }
      showSection(f.target.section);
      return;
    }
  } else if (f && f.own && S.page && S.page.kind === 'item') {
    stopFlow(); S.card = null; render(); focusId('su-dh') || focusId('su-level-back');
    return;
  }
  toLevelOne();
}

/** The flow a card runs, from its item (or a calm line's own step). */
function cardTarget(key) {
  const m = setupLeftNow();
  if (key === 'instructions:all') {
    // v4.22.0: exactly the projects the card names; an optional update of another one is not carried along.
    const card = nextCard(m, { seen: S.seen ? [S.seen] : [] });
    return { section: 'agents-brain', item: null, flow: 'instructions-all', step: 1, args: card && card.key === key ? { only: card.items.map((i) => i.domain + '/' + i.project) } : {} };
  }
  // v4.18.0 (P8b): "Remove from this computer…" on an agent's item opens its preview in the same card.
  if (/^remove:/.test(key)) {
    const line = m.agents.find((l) => l.key === 'harness:' + key.slice(7));
    return line && line.removable ? { section: 'connect', item: line.key, flow: 'remove', step: 1, args: { harness: line.harness, label: line.title } } : null;
  }
  const it = itemOf(m, key);
  if (it) {
    // v4.17.1 (UI2): `card: true` — the flow draws the simple card (what changes, one verb), never its steps.
    if (it.kind === 'agent' && it.group === 'connect') return { section: 'connect', item: it.key, flow: 'harness', step: 1, args: { harness: it.harness, role: 'knowledge', auto: true, card: true } };
    if (it.kind === 'agent' && it.group === 'skills') return { section: 'connect', item: it.key, flow: 'skills', step: 1, args: { harness: it.harness, card: true } };
    if (it.kind === 'agent' && it.group === 'report') return null;
    if (it.kind === 'project' && it.group === 'copy') return { section: 'agents-brain', item: it.key, flow: 'folder', step: 1, args: { domain: it.domain, project: it.project }, need: { cls: 'copy' } };
    if (it.kind === 'project' && it.adds) return { section: 'agents-brain', item: it.key, flow: 'instructions', step: 1, args: { domain: it.domain, project: it.project, card: true } };
    if (it.kind === 'project') return { section: 'agents-brain', item: it.key, flow: 'instructions-all', step: 1, args: { domain: it.domain, project: it.project } };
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
  const it = itemOf(m, key);
  if (it && it.opens) { openPageNow(it.opens); return; }
  if (it && (it.kind === 'section' || it.kind === 'github')) { go(setupTarget(it.target)); return; }
  // A Team project without its GitHub token here: the step is on that project's own team page.
  if (it && it.group === 'team-token') { openLine('team:' + it.domain + '/' + it.project); return; }
  // What is left opens its first thing where it stands; another one has its own page.
  const first = !S.page || S.page.kind === 'left' ? nextCard(m, { seen: S.seen ? [S.seen] : [] }) : null;
  if (it && !(first && first.key === key) && !(S.page && S.page.key === key)) { S.backTo = rowId(key); openLine(key); return; }
  const t = cardTarget(key);
  if (t) startCardFlow(t, key, { own: !it && !(first && first.key === key) });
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
  // v4.20.0: every outcome stays where it happened, narrow too when that was What is left; the page is read again before a next step is offered.
  const stay = x.stay || S.form || fixed;
  S.settling = S.form || fixed;
  if (fixed) S.need.doneId = S.done[0].id;
  // v4.18.0 (P8b): a Remove's outcome stays on the agent's page (picture 03); every other card goes back to level 1.
  if (stay && S.page && S.page.kind === 'item') { S.card = null; S.view = null; }
  else { S.page = null; S.card = null; S.view = null; }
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
  const it = itemOf(setupLeftNow(), n.key);
  return it && (STEP_OF[it.group] || []).indexOf(n.flow) !== -1 ? it : null;
}
/** The need as its card draws it (level.js needCardHtml): the words it had where it was pressed, else the same need in Setup's own. */
function needView(line) {
  const n = S.need;
  if (!n || !S.page || S.page.key !== n.key) return null;
  const it = needItem(n);
  const name = line ? line.title : n.key.split(/[:/]/).pop();
  const own = { folder: n.cls === 'copy' ? 'The code folder of project ' + name + ' exists twice.' : name + ' has no folder on this computer yet.', instructions: name + ': its agent instructions', skills: name + ': its Curator skills' };
  const d = n.doneId ? S.done.find((x) => x.id === n.doneId) : null;
  const done = d && d.kind === 'ready' ? { id: d.id, text: d.text, undo: d.runIds.length > 0, ...(d.agent ? { proof: String(d.agent).replace(/^harness:/, '') } : {}) } : null;
  const settled = !done && needFlowOpen() && typeof S.flow.mod.settled === 'function' && S.flow.mod.settled(S.flow.st) === true;
  const unset = n.flow === 'folder' && n.cls !== 'copy' && !n.title;
  const ended = { folder: n.cls === 'copy' ? name + '’s folder is chosen. The other copy is not asked about again.' : name + '’s folder is set.', instructions: name + ': its agent instructions are up to date.', skills: name + ': its Curator skills are up to date.' };
  return { key: n.key, title: n.title || (it ? it.detail : '') || own[n.flow] || name + ': its connection', ended: done || n.flow !== 'folder' || n.cls !== 'copy' ? ended[n.flow] || name + ': this is settled.' : 'The question about the other copy of ' + name + ' is answered.', // B2 F14: Setup writes the instructions itself, so its preview says what happens, never the page's "copy the message".
    line: n.flow === 'instructions' ? '' : n.line, text: it && !n.title ? '' : it ? cardText(it) : '',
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
  const m = setupLeftNow();
  const checking = S.checking;
  const frame = (level, body) => '<div class="su-panel" data-su-level="' + level + '"><div class="su-scroll">' + levelHead(m, { checking, wide: S.form }) + '<div class="su-body">' + body + '</div></div></div>';
  if (!m.known) {
    const unread = unreadHtml(S.loading && !S.failed);
    return S.form ? widePanelHtml(m, { checking, title: 'Setup', hideTitle: true, bodyHtml: unread }) : frame(1, unread);
  }
  const place = placeNow();
  // A row's list opens when the panel lands in it, and a page starts at its top.
  const at = (S.form ? '' : S.page ? '2 ' : '1 ') + place.row;
  if (at !== S.row) { const g = groupOfRow(place.row); if (g) S.shut[g] = false; S.treeFocus = null; S.row = at; S.moved = true; }
  const tree = () => treeHtml(m, place, treeOpts());
  if (!S.form && !S.page) {
    const card = nextCard(m, { seen: S.seen ? [S.seen] : [] });
    const open = !!card && S.card === card.key;
    return frame(1, heldHtml(S.held) + levelOneHtml({ done: withTry(S.done), rest: restWords(m, card), sentUnknown: sentUnknownHtml(m.sentUnknown && m.sentUnknown.sentence), tree: tree(), recent: m.projects.length > 0 || m.agents.some((l) => l.connected || l.removed),
      card: card ? cardHtml(card, { id: 'su-card', here: hereName(), open, flowHtml: open ? flowNow() : undefined, flow: S.flow ? S.flow.id : '' }) : m.later.filter((i) => i.kind === 'sent').map((i) => sentCardHtml(i, { here: hereName() })).join('') }));
  }
  const p = pageNow(m, place);
  // An outcome stands at its own branch, and all of this visit's under What is left.
  const done = place.row === 'left' ? withTry(S.done) : withTry(doneLines()).filter((d) => !d.at || d.at === place.row);
  if (S.form) {
    return widePanelHtml(m, { checking, tree: tree(), title: p.title, sub: p.sub, sign: p.sign, row: place.row, menu: p.menu, door: p.door, held: S.held, done, bodyHtml: p.body, tech: p.tech });
  }
  return frame(2, crumbHtml(p.title, p.sign) + heldHtml(S.held) + doneLinesHtml(done) + p.body + endHtml(p.door, place.row, p.tech));
}

/** Does the box "See that it works" stand on this agent's page now (an outcome of this visit, or the need it came for)? */
const proofOn = (line) => withTry(doneLines()).some((d) => d.proof === line.harness && (!d.at || d.at === line.key));

/** "Change…" of the knowledge folder (v4.24.0): the picker at once; a refusal is said in its row; without a picker its step opens. */
async function changeFolder() {
  if (S.folder && S.folder.busy) return;
  S.folder = { busy: true }; render();
  const a = await askForFolder((url, body) => sendJson('POST', url, body));
  S.folder = null;
  if (a.kind === 'set') {
    S.done.unshift({ id: 'd' + (++doneSeq), text: folderSaid(a), kind: a.warning ? 'error' : 'ready', runIds: [], at: 'layer:start' });
    changed({ section: 'get-started', item: 'knowledge-folder' });
  } else if (a.backup || (a.kind === 'refused' && a.error.pro === '')) S.folder = { error: a.error, backup: a.backup };
  else if (a.kind === 'refused') {
    await go(setupTarget({ section: 'get-started', item: 'knowledge-folder', flow: 'knowledge-folder' }));
    if (S.flow && S.flow.id === 'knowledge-folder') S.flow.st.error = a.error;
  }
  render();
  focusId('su-folder-change') || focusId('su-folder-backup') || focusId('su-kfolder-path');
}

/** The open step's markup. */
function flowNow() {
  if (!S.flow) return undefined;
  try { return S.flow.mod.html(S.flow.st, ctxNow()); } catch (e) { try { console.error('[setup] flow render failed', e); } catch { /* */ } return liveLine('su-refusal', 'This step could not be drawn.', 'alert', ' data-never-pro'); }
}

/** This computer's name, or '' while nobody named it. */
const hereName = () => { const c = S.overview && S.overview.computer; return c && c.named !== false && c.name ? c.name : ''; };

/** The page the panel is on, the same in both forms: { title, sub, door, menu, body, tech }. */
function pageNow(m, place) {
  const pg = S.page || { kind: 'left' };
  const f = S.flow;
  const step = f && !f.auto && (!f.card || f.own) ? f : null;
  const line = m.projects.concat(m.agents).find((l) => l.key === place.row) || null;
  const item = line ? itemOf(m, line.key) : null;
  const need = needView(line);
  const card = { here: hereName(), open: S.card, flowHtml: S.card && f && !step ? flowNow() : undefined, flow: f ? f.id : '' };
  const door = place.kid && !line ? '' : line || !isOne(place.row) ? doorWords(place.row) : '';
  const page = (title, body, o) => Object.assign({ title, body, sub: '', door, menu: '' }, o);
  // A step under a project or an agent says whose it is: "billing-export · Project folder".
  if (step) {
    const title = step.id === 'remove' && line ? REMOVE_TEXT.title(line.title) : typeof step.mod.headOf === 'function' ? step.mod.headOf(step.st) : (line ? line.title + ' · ' : '') + (place.kid || flowTitle(step));
    const sub = typeof step.mod.subOf === 'function' ? step.mod.subOf(step.st) : '';
    // Wide has no crumb: Back stands beside the step's main button. Claude & ChatGPT's first step is its row's own page.
    const back = S.form && (step.id !== 'phone' || !!step.mod.back(step.st, ctxNow()));
    const html = needFlowOpen() && need ? needCardHtml(need, { flowHtml: flowNow(), flow: step.id }) : S.form ? wideFlowHtml(step.id, flowNow(), back) : stepFrame(step.id, flowNow());
    return page(title, S.form || pg.kind !== 'section' ? html : sectionPageHtml(pg.section, 'flow', html), { sub, ...(step.id === 'phone' ? { sign: placeSign('phone', { size: 18 }) } : {}), ...(S.form ? {} : { door: '' }) });
  }
  if (pg.kind === 'recent') return page(LEVEL_TEXT.recent, S.runs === null ? '<p class="su-card-s" aria-busy="true">Reading…</p>' : recentRowsHtml(S.runs, null, { all: true, find: S.filter.recent || '' }));
  if (pg.kind === 'left' || pg.kind === 'fixall') return page(TREE_WORDS.left, leftHtml(m, Object.assign(card, { settling: S.settling, done: S.done, seen: S.seen ? [S.seen] : [], runs: S.runs })));
  if (pg.kind === 'item' && pg.key === 'commit') {
    const it = m.items.find((i) => i.key === 'commit');
    return page(TREE_WORDS.commit, it ? cardHtml({ key: 'commit', items: [it], first: it, title: it.title, level: it.level, word: it.word, markKind: it.markKind, verb: 'Copy' }, { id: 'su-card-2', here: hereName() })
      : liveLine('su-card-s', 'Nothing waits here.', 'status', ' data-never-pro'));
  }
  if (pg.kind === 'item') {
    const ans = line && S.dm && S.dm.key === line.key ? S.dm.ans : null;
    const x = Object.assign(card, { os: osWordOf(S.overview), settling: S.settling, need, dm: ans ? drillModel(ans) : null });
    if (line && line.kind === 'project') {
      const orch = orchestrateLine(line.domain, line.project, { overview: S.overview, tasks: S.orch && S.orch.key === line.key ? S.orch.data : null });
      const people = !(item && item.group === 'team-token') && S.team && S.team.key === line.key ? teamLine(line.domain, line.project, S.team.data) : null;
      return page(line.title, projectHtml(line, item, Object.assign(x, { commit: commitOf(m, line.key), sent: sentOf(m, line.key), sentUnknown: sentUnknownOf(m, line.key), optional: [orch, people].filter(Boolean) })), { menu: menuFor('setup-name')(line.key, true), tech: techLines(x.dm) });
    }
    if (line) return page(nameBeside(line.title), agentHtml(line, item, Object.assign(x, { agent: (findItem(S.overview, line.key) || {}).item, proofHere: proofOn(line) })), { tech: techLines(x.dm), sign: placeSign(line.harness, { size: 18 }) });
    // An agent the overview does not list (never used here) is exactly what its "Connect" door is for.
    if (need && !/^project:/.test(pg.key)) return page(need.title, needCardHtml(need, card), { door: '' });
    // Not in this reading: while a newer one is on its way it may only be new; after it, it is gone.
    return page(/^harness:/.test(pg.key) ? labelOfHarness(pg.key.slice(8)) : pg.key.split('/').pop(), S.checking || again ? '<p class="su-card-s" aria-busy="true">Reading…</p>' : liveLine('su-card-s', 'That is no longer listed on this computer.', 'status', ' data-never-pro'), { door: '' });
  }
  const layer = LAYER_OF[pg.section];
  const body = layer === 'start' ? startHtml(m, S.overview, { keyWhere: S.keyWhere, folder: S.folder }) : layer === 'github' ? githubHtml(S.overview, { ans: S.lane, rows: githubRows() })
    : layer === 'team' ? teamHtml(m, S.overview) : pg.section === 'connect' ? connectHtml(m) : noProjectsHtml();
  return page(layer ? LAYER_TITLES[layer] : pg.section === 'connect' ? TREE_WORDS.connectTitle : LEVEL_TEXT.projects, sectionPageHtml(pg.section, 'list', saidHtml(S.view) + body), { tech: layer === 'github' ? tokenDetailsHtml(githubRows()) : '' });
}

/** This visit's outcome lines, less the one the need's own card says. */
const doneLines = () => (S.need && S.need.doneId && S.page && S.page.key === S.need.key ? S.done.filter((d) => d.id !== S.need.doneId || d.kind !== 'ready') : S.done);
/** v4.22.0 (C1 F4): "Codex connected" says what comes next until it has asked The Curator something (the overview's `tryIt`); then it is only connected. */
const withTry = (list) => list.map((d) => (d.agent && d.kind === 'ready' ? Object.assign({}, d, { proof: String(d.agent).replace(/^harness:/, '') }) : d));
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
  queueMicrotask(mountProofs);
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
  const typed = keepTyped(d);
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
  const show = S.moved && S.form ? el0(rowId(S.row)) : turned && S.flow && !S.form ? d.querySelector('.su-flow') : null;
  if (show && typeof show.scrollIntoView === 'function') show.scrollIntoView({ block: 'nearest' });
  // Another page of Setup comes in softly, as a tab's panel does.
  if (S.moved) softIn(S.form ? d.querySelector('.su-dw') : d.querySelector('.su-body'));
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
    case 'tree-away': S.away = el.getAttribute('aria-expanded') !== 'true'; S.treeFocus = 'away'; render(); return;
    case 'open-brain': pageDoor({ page: 'team', id: val }); return;
    case 'open-page': openBranchPage(val); return;
    case 'open-line': S.backTo = el.id || null; openLine(val); return;
    case 'card-open': openCard(val); return;
    case 'need-open': openNeed(); return;
    case 'agent-hide': askThen(() => setHidden(val, true, el), 'This step holds text you typed that is not saved. Hiding this agent loses it.'); return;
    case 'agent-show': setHidden(val, false, el); return;
    case 'agent-own-remove': removeOwn(val, el); return;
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
        if (S.page && isOne(S.page.key)) loadLine(S.page.key).catch(() => {}); else if (S.form) loadRuns().catch(() => {});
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
    case 'copy-sent': { const m = setupLeftNow(); const it = /^project:/.test(val) ? sentOf(m, val) : m.items.find((i) => i.kind === 'sent' && i.key === val) || null; copyPress(el, it && it.prompt ? it.prompt : ''); return; }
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
          notify(true); render(); focusId('su-commit-copy') || focusId('su-card-go') || focusId('su-dh') || focusId('su-title');
        });
      return;
    }
    case 'retry': refreshSetup({ pressed: true }).catch(() => {}); return;
    case 'rename-computer': {
      openComputerNameDrawer({ returnFocusTo: el.id, token: currentMountToken(), onSaved: () => { refreshSetup().catch(() => {}); } });
      return;
    }
    case 'open-backup': pageDoor({ page: 'backup' }); return;
    case 'folder-show': sendJson('POST', '/api/sync/folder/reveal', {}).catch(() => null).then((j) => { if (!j || j.ok !== true) { S.folder = { error: { simple: (j && j.error) || 'The folder could not be opened.' } }; render(); } }); return;
    // The overview never carries a whole path, so it is asked for at the press.
    case 'folder-copy': getJson('/api/config').catch(() => null).then((j) => copyPress(el, j && typeof j.domainsPath === 'string' ? j.domainsPath : '')); return;
    case 'folder-change': changeFolder(); return;
    case 'key-where': S.keyWhere = !S.keyWhere; render(); focusId('su-key-where'); return;
    case 'target': { const t = parseTarget(el); if (t) { if (!el.id) el.id = 'su-from-' + Math.random().toString(36).slice(2, 8); const to = setupTarget(t); if (to.need) S.need = needOfTarget(to); go(to); } return; }
    case 'agents-only':
      saveSetupState({ agentsOnly: !S.ui.agentsOnly }).then(() => refreshSetup({ pressed: true }));
      render();
      return;
    case 'copy-start': {
      const [dm, pj] = String(el.getAttribute('data-su-value') || '').split('/');
      copyPress(el, continuePrompt(dm, pj)).then((ok) => {
        S.done.unshift({ id: 'd' + (++doneSeq), text: ok ? 'Copied. Paste it into your agent harness: it reads the project and saves its first handoff.' : 'Could not copy here.', kind: ok ? 'ready' : 'error', runIds: [], at: 'project:' + dm + '/' + pj });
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
  if (e.key !== 'Escape' && treePress(e)) return;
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
    dock().querySelectorAll('.su-tree .su-tn').forEach((b) => { const t = b === next ? '0' : '-1'; b.setAttribute('tabindex', t); const more = b.parentNode.querySelector('.su-tn-menu button'); if (more && more.closest('li') === b.parentNode) more.setAttribute('tabindex', t); });
    next.focus({ preventScroll: false });
  };
  if (a.id === 'su-tree-find') { const r = rows.find((x) => /^project:/.test(x.key)); if (e.key !== 'ArrowDown' || !r) return false; e.preventDefault(); to(r.key); return true; }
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
  // v4.22.0: a press anywhere in the app changed something (shared/changed.js): read again at once, open or closed.
  document.addEventListener(CHANGED, () => { refreshSetup({ plan: true }).catch(() => {}); });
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
}

/** Tests: forget every state, as a fresh page would. */
export function __resetSetup() {
  stopFlow(); stopOverviewPoll();
  S.wide = false; S.aside = false; S.open = false; paintForm(); S.seen = ''; S.dm = null; S.dmAsking = null; S.shut = {}; S.treeFocus = null; S.row = null; S.chosen = null; S.arrival = null; S.settling = false; S.backing = false; S.need = null;
  S.open = false; S.overview = null; S.loading = false; S.failed = false; S.ui = { dismissed: false, agentsOnly: false };
  S.page = null; S.card = null; S.done = []; S.lane = null; S.laneAsking = false; S.land = null; S.away = false; S.orch = null; S.team = null; S.runs = null; S.backTo = null; S.held = null; S.plan = null; S.planAt = 0; S.checking = false;
  S.view = null; S.filter = {}; S.keyWhere = false; S.folder = null; S.returnFocusTo = null; S.scrollY = null;
  dropSent();
  subs.clear(); bound = false;
  if (askTimer) clearTimeout(askTimer); askTimer = null; asked = 0;
}
// planModel is re-exported for the e2e's own read of what the panel said; allItems for P1.
export { planModel, allItems };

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
import { panelHtml, liveLine, sectionBodyHtml } from './page.js';
import { patchInPlace } from '../../shared/morph.js';
import { writeClipboard, copyPress, markCopied, repaintCopied } from '../../shared/copy.js';
import { leftModel, railLeft } from './left.js';
import { levelHead, levelOneHtml, itemPageHtml, recentPageHtml, teamProjectOf, crumbHtml, heldHtml, doneLinesHtml, cardHtml, LEVEL_TEXT, esc as escL } from './level.js';
import { setupFigure, shouldAutoOpen, setupNeed, planModel, allItems, OVERVIEW_POLL_MS, overviewPollDelay, overviewAskAgain, overviewTickAllowed, orchestrateLine, teamLine } from './model.js';
import { setupTarget, itemGone, FALLBACK_WORDS } from './target.js';
import { drillModel, findItem } from './items.js';
import { TEAM_SETUP, SKILLS_BOTH_NOW, refusalWords as plainRefusal } from '../../shared/words.js';
import { FLOWS, pageDoorOf, PAGE_DOOR_FLOWS, LANE_CARD } from './flows/index.js';
import { connectHead, listProjects } from './flows/connect.js';
import { continuePrompt } from '../projects/model.js';

const BASE = '/api/setup/connect';
const LEGACY_DISMISS_KEY = 'curator-next-onboarding-dismissed-v1';
const DOCK_ID = 'setup-dock';
const DOCK_CLASS = 'setup-docked';
// A33 (v4.17.1): the panel's ONE width toggle. The choice lives on the server,
// this computer only (GET/POST /api/config/setup-dock → .curator-config.json
// `setupDock`, the ui-detail pattern), so the Electron window and a browser tab
// agree. A localStorage MIRROR paints the first frame (pro.js's pattern); its
// fail-safe is NORMAL. shell.css draws body.setup-wide (and draws no toggle
// below 1132 px).
const WIDE_CLASS = 'setup-wide';
const MOVING_CLASS = 'setup-moving';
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
  settled: new Set(), commit: null,
  checking: false, runs: null, facts: null, backTo: null, lastPressed: null,
  orch: null,                 // v4.18.0: {key, data} — a project page's Tasks answer (its Orchestrate line)
  team: null,                 // v4.19.0: {key, data} — how a project's page stands with other people (GET /api/team/…; local only)
  seen: '', entry: null,
  held: null,                 // v4.19.0 (F16/F18): the project whose unfinished work kept the panel where it is when a sidebar press asked for another
  wide: false, wideSeq: 0,    // A33: the panel is wide on this computer (server value, mirrored)
};
const SETTLED_KEY = 'curator-setup-team-settled-v1';
const COMMIT_KEY = 'curator-setup-commit-v1';
/** v4.17.1 (UI2, 03a → 03b): the project whose agent instructions were updated first here — after it, ONE card covers the rest. */
const SEEN_KEY = 'curator-setup-instructions-seen-v1';
function readWideMirror() { try { const ls = store(); return !!ls && ls.getItem(DOCK_PREF_MIRROR_KEY) === 'wide'; } catch { return false; } }
function writeWideMirror(on) { try { const ls = store(); if (ls) ls.setItem(DOCK_PREF_MIRROR_KEY, on ? 'wide' : 'normal'); } catch { /* cosmetic only */ } }
function paintWide() { if (typeof document !== 'undefined' && document.body) document.body.classList.toggle(WIDE_CLASS, S.open && S.wide); }
/** The server's answer wins over the mirror, unless a press came after this read began. */
async function readWide() {
  const my = ++S.wideSeq;
  try {
    const j = await getJson(DOCK_PREF_ROUTE);
    if (my !== S.wideSeq || !j || (j.setupDock !== 'wide' && j.setupDock !== 'normal')) return;
    const on = j.setupDock === 'wide';
    writeWideMirror(on);
    if (on !== S.wide) { S.wide = on; paintWide(); render(); }
  } catch { /* the mirror stands */ }
}
/** The toggle's press: the screen answers at once; the server records it. A refusal keeps
 *  this visit's width (nothing but the screen is at stake) and the next open re-reads it. */
let movingTimer = null;
/** The move's window: shell.css animates the width only under body.setup-moving (one --dur-dock, then gone). */
function markMoving() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.classList.add(MOVING_CLASS);
  if (movingTimer) clearTimeout(movingTimer);
  let ms = 200;
  try { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-dock')); if (Number.isFinite(v)) ms = v; } catch { /* the default */ }
  movingTimer = setTimeout(() => { movingTimer = null; document.body.classList.remove(MOVING_CLASS); }, ms + 60);
}
function setWide(on) {
  S.wideSeq++;
  S.wide = on === true;
  writeWideMirror(S.wide);
  markMoving();
  paintWide();
  render();
  sendJson('POST', DOCK_PREF_ROUTE, { setupDock: S.wide ? 'wide' : 'normal' }).catch(() => null);
}
function store() { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch { return null; } }
function loadLocal() {
  const ls = store();
  if (!ls) return;
  // The team choices live on the SERVER now (readTeamLeft below); an older
  // browser list is only read here to be sent there once (the migration).
  try { const a = JSON.parse(ls.getItem(SETTLED_KEY) || '[]'); if (Array.isArray(a)) for (const k of a) if (typeof k === 'string' && TEAM_KEY_RE.test(k)) S.settled.add(k); } catch { /* none */ }
  try { const c = JSON.parse(ls.getItem(COMMIT_KEY) || 'null'); S.commit = c && Array.isArray(c.projects) ? c : null; } catch { S.commit = null; }
  try { const v = ls.getItem(SEEN_KEY); S.seen = typeof v === 'string' ? v.slice(0, 120) : ''; } catch { S.seen = ''; }
}
function saveLocal() {
  const ls = store();
  if (!ls) return;
  try { if (S.commit) ls.setItem(COMMIT_KEY, JSON.stringify(S.commit)); else ls.removeItem(COMMIT_KEY); } catch { /* */ }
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

/** WHAT IS LEFT on this computer (views/setup/left.js) — the one answer the head, the rail and Home read. */
export function setupLeftNow() { return leftModel(S.overview, { plan: S.plan, settled: S.settled, commit: S.commit }); }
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
function notify() {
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
  // D3: the kept state stays on screen; only "Checking…" appears at the end of the head's sentence.
  if (S.overview && S.open && !S.checking) { S.checking = true; render(); }
  try {
    const j = await getJson(BASE + '/overview' + (S.ui.agentsOnly ? '?agentsOnly=1' : ''));
    if (my !== readSeq) return S.overview;
    if (j && j.ok !== false && Array.isArray(j.sections)) { S.overview = j; S.failed = false; } else if (!S.overview) S.failed = true;
  } catch { if (my === readSeq && !S.overview) S.failed = true; }
  S.loading = false;
  await refreshPlan(!!(o && o.plan)).catch(() => {});
  if (my === readSeq) S.checking = false;
  notify();
  if (S.open) render();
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
  const hasFolder = (S.overview && Array.isArray(S.overview.sections) ? S.overview.sections : []).some((sec) => sec && sec.id === 'agents-brain'
    && (sec.items || []).concat(sec.fold && sec.fold.items ? sec.fold.items : []).some((i) => i && i.folderSet === true));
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
    S.wide = readWideMirror();
    document.body.classList.add(DOCK_CLASS);
    paintWide();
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

/** Close the panel; focus goes back to the control that opened it; the page keeps its scroll. */
export function closeSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d || !S.open) return;
  const hadFocus = d.contains(document.activeElement);
  stopFlow();
  S.open = false; S.door = false; S.view = null;
  // The outcome lines live while Setup is open; after that, Undo is in Recent changes.
  S.page = null; S.card = null; S.done = []; S.facts = null;
  d.hidden = true;
  d.innerHTML = '';
  document.body.classList.remove(DOCK_CLASS);
  document.body.classList.remove(WIDE_CLASS);
  stopOverviewPoll();
  paintToggles();
  if (!S.ui.dismissed) saveSetupState({ dismissed: true });
  if (hadFocus || opts.focus === true) {
    const back = (S.returnFocusTo && document.getElementById(S.returnFocusTo)) || document.getElementById('rail-setup');
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
  if (S.scrollY !== null && typeof window !== 'undefined' && typeof window.scrollTo === 'function') { try { window.scrollTo(window.scrollX, S.scrollY); } catch { /* */ } }
}

/** The rail's press: one press opens, a second closes. */
export function toggleSetup(fromId) {
  if (S.open) closeSetup({ focus: true });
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
      open: S.open, flow: S.flow, hidden: !!(doc && doc.hidden),
      focused: doc && typeof doc.hasFocus === 'function' ? doc.hasFocus() : true, busy: !!inFlight,
    });
    if (allowed) {
      await refreshSetup().catch(() => {});
      const sig = overviewSig(S.overview);
      ovUnchanged = sig !== null && sig === ovLastSig ? ovUnchanged + 1 : 0;
      ovLastSig = sig;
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
  for (let x = f; x; x = x.parent) if (x.touched === true || (x.st && x.st.busy === true)) return true;
  const d = dock();
  const fields = d ? Array.from(d.querySelectorAll('.su-flow input[id], .su-flow textarea[id]')) : [];
  return fields.some((el) => {
    const type = String(el.type || el.getAttribute('type') || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio' || type === 'hidden') return false;
    return String(el.value || '') !== String(el.getAttribute('value') || '');
  });
}

/**
 * The project on the main page changed (memory.js fires VIEWED_PROJECT after
 * every way of choosing one: a sidebar press, the keyboard, a link, a new
 * project). The panel follows only from a project's own page, never over work
 * in progress, and never takes focus.
 */
function followProject() {
  const from = shownProject();
  if (!from) return;
  const v = viewedProject();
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

/** Inside the panel: a control's own target (the panel stays as it was opened). */
async function go(t) {
  if (!t || !t.section) { render(); return; }
  // v4.19.0: Work with other people is a page of its own (Back leads to its project).
  if (t.valid && isTeamFlow(t.flow)) { startFlow(t); return; }
  // v4.20.0: an agent that Setup does not list here (never used on this computer) has no card: its flow opens by itself.
  if (t.valid && /^harness:/.test(t.item || '') && FLOWS[t.flow] && S.overview && !setupLeftNow().agents.some((l) => l.key === t.item)) {
    S.page = { kind: 'section', section: t.section }; S.card = null; S.sectionOpen = t.section;
    startFlow(t); return;
  }
  // v4.17.1 (A31 "one landing"): an agent or a project → ITS card at level 2.
  if (t.valid && t.item && /^(project|harness):/.test(t.item) && !(t.flow && PAGE_DOOR_FLOWS.indexOf(t.flow) !== -1)) {
    await openLine(t.item);
    const m = setupLeftNow();
    const isLeft = m.items.some((i) => i.key === t.item);
    // A door that names a step the card does not offer by itself (a folder) opens it at once (D5).
    if (t.flow && (!isLeft || t.flow === 'folder') && FLOWS[t.flow]) startCardFlow(Object.assign({}, t, { args: Object.assign({}, t.args || {}) }), t.item);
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

function ctxNow() { return { pro: isPro(), overview: S.overview }; }

function startFlow(t, opts) {
  const mod = FLOWS[t.flow];
  if (!mod) return;
  const parent = opts && opts.returnTo && S.flow ? S.flow : null;
  if (!parent) stopFlow(); else if (parent.mod.stop) parent.mod.stop(parent.st);
  const st = mod.init(t, ctxNow());
  S.flow = { id: t.flow, mod, st, target: t, parent };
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
  return !!(d && a && a !== document.body && d.contains(a) && a.id !== 'su-title');
}

function focusFirstField(keepScroll) {
  const d = dock();
  const el = d ? d.querySelector('.su-flow input:not([type="hidden"]):not([disabled]), .su-flow .btn-primary:not([disabled])') : null;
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
  external: (url) => { if (/^https:\/\/github\.com\//.test(String(url || '')) && typeof window !== 'undefined') window.open(String(url), '_blank', 'noopener,noreferrer'); },
  page: (kind, args) => pageDoor(kind === 'backup' ? { page: 'backup' } : pageDoorOf(kind, args), null),
  // D10: the copy answers ON the pressed control (shared/copy.js).
  copy: async (text) => { const el = S.lastPressed; const ok = await writeClipboard(text); if (el) markCopied(el, ok); return ok; },
  done: (o) => { if (o && typeof o.seen === 'string' && o.seen) { S.seen = o.seen.slice(0, 120); saveLocal(); } finishCard(o || {}); },
  commit: (c) => { if (c && Array.isArray(c.projects) && c.projects.length) { S.commit = { count: c.count, projects: c.projects, prompt: c.prompt || '' }; saveLocal(); } },
  settle: (keys) => { const add = (Array.isArray(keys) ? keys : []).filter((k) => typeof k === 'string' && TEAM_KEY_RE.test(k)); for (const k of add) S.settled.add(k); saveTeamLeft(add); },
  download,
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
    if (el.value) out.fields.set(el.id, el.value);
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
    if (el && d.contains(el) && !el.value) el.value = v;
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
  S.page = null; S.card = null; S.view = null; S.facts = null;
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
  if (/^orchestrate:/.test(k)) {
    const [d, p] = k.slice(12).split('/');
    await go(setupTarget({ section: 'orchestrate', item: k, flow: 'orchestrate', args: { domain: d, project: p } }));
    return;
  }
  stopFlow();
  S.card = null; S.view = null; S.facts = null;
  if (k === 'recent') {
    S.page = { kind: 'recent' }; render(); focusId('su-level-back');
    const j = await getJson(BASE + '/runs').catch(() => null);
    S.runs = j && Array.isArray(j.runs) ? j.runs : [];
    render();
    return;
  }
  S.page = { kind: 'item', key: k };
  // Picture 09: an agent Setup cannot connect by itself — its entry is read now, so the copy press writes at once.
  if (/^harness:/.test(k) && !S.entry) {
    getJson('/api/mcp/claude-config').then((j) => { if (j && j.mcpServers && typeof j.mcpServers === 'object') S.entry = JSON.stringify({ mcpServers: j.mcpServers }, null, 2); }).catch(() => {});
  }
  render();
  // Another project's page starts at its top, so the panel names it at once.
  if (o && o.top === true) { const sc = dock() && dock().querySelector('.su-scroll'); if (sc) sc.scrollTop = 0; }
  if (!(o && o.focus === false)) focusId('su-card-2-go') || focusId('su-level-back');
  // v4.18.0: is this project eligible for orchestration (2 or more agents), and is it on? (its Optional line)
  if (/^project:/.test(k)) {
    const [d0, p0] = k.slice(8).split('/');
    getJson('/api/memory/' + encodeURIComponent(d0) + '/' + encodeURIComponent(p0) + '/tasks').then((j) => {
      if (!S.page || S.page.key !== k) return;
      S.orch = { key: k, data: j && typeof j === 'object' && j.ok !== false ? j : null };
      render();
    }).catch(() => {});
    getJson('/api/team/' + encodeURIComponent(d0) + '/' + encodeURIComponent(p0)).then((j) => {
      if (!S.page || S.page.key !== k) return;
      S.team = { key: k, data: j && j.ok === true ? j : null };
      render();
    }).catch(() => {});
  }
  // A project's own facts on this computer (folder, agents, latest handoff), from the drill-in.
  if (/^project:/.test(k)) {
    const j = await getJson(BASE + '/item?id=' + encodeURIComponent(k)).catch(() => null);
    if (!S.page || S.page.key !== k || !j || j.ok === false) return;
    const dm = drillModel(j, { pro: isPro() });
    S.facts = (dm.rows || []).filter((r) => r && r.title).slice(0, 6).map((r) => ({ kind: r.kind === 'needs-you' ? 'needs-you' : r.kind || 'ready', title: r.title, sub: r.sub || '', word: r.word === 'Done' ? 'Ready' : (r.word || (r.kind === 'ready' ? 'Ready' : '')) }));
    // ^ one word per state (C5, picture 04b): a ready fact says "Ready" like every Setup line, never "Done" beside it.
    render();
  }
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
  const step = f && typeof f.mod.back === 'function' ? f.mod.back(f.st) : null;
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
    if (it.kind === 'project' && it.adds) return { section: 'agents-brain', item: it.key, flow: 'instructions', step: 1, args: { domain: it.domain, project: it.project, card: true } };
    if (it.kind === 'project') return { section: 'agents-brain', item: it.key, flow: 'instructions-all', step: 1, args: { domain: it.domain, project: it.project } };
    if (it.kind === 'section') return null;
  }
  const line = m.projects.concat(m.agents).find((l) => l.key === key);
  if (line && line.kind === 'agent') return { section: 'connect', item: line.key, flow: 'harness', step: 1, args: { harness: line.harness, role: 'knowledge', auto: !line.manual, card: !line.manual } };
  if (line && line.kind === 'project') return { section: 'agents-brain', item: line.key, flow: 'folder', step: 1, args: { domain: line.domain, project: line.project } };
  return null;
}

/** Open a card's flow INSIDE the card (level 1's next card, or level 2's own card). */
function startCardFlow(t, key) {
  const mod = FLOWS[t.flow];
  if (!mod) return;
  stopFlow();
  const st = mod.init(t, ctxNow());
  S.flow = { id: t.flow, mod, st, target: t, parent: null, card: key };
  S.card = key;
  S.justClosed = false;
  render();
  focusFirstField() || focusId('su-title');
  if (typeof mod.load === 'function') Promise.resolve(mod.load(st, api)).then(() => { if (S.flow && S.flow.st === st) focusFirstField(true) || focusInDock() || focusId('su-title'); }).catch((e) => { try { console.error('[setup] card flow failed', e); } catch { /* */ } });
}

function openCard(key) {
  const m = setupLeftNow();
  const it = m.items.find((i) => i.key === key);
  if (it && it.kind === 'section') { openLine(key); return; }
  // A Team project without its GitHub token here: the step is on that project's own team page.
  if (it && it.group === 'team-token') { openLine('team:' + it.domain + '/' + it.project); return; }
  const t = cardTarget(key);
  if (t) startCardFlow(t, key);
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
    if (c === false) return { text: label + ' didn’t confirm the connection', runIds, kind: 'error', unconfirmed: unseen && results.every((x) => !x || x.outcome !== 'refused'), label };
    return { text: label + ' connected', runIds };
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
  stopFlow();
  S.justClosed = true;
  S.done.unshift({ id: 'd' + (++doneSeq), text: String(x.text || 'Done'), kind: x.kind === 'error' ? 'error' : 'ready', runIds: Array.isArray(x.runIds) ? x.runIds.filter(Boolean) : [] });
  // v4.18.0 (P8b): a Remove's outcome stays on the agent's page (picture 03); every other card goes back to level 1.
  if (x.stay && S.page && S.page.kind === 'item') { S.card = null; S.view = null; }
  else { S.page = null; S.card = null; S.view = null; S.facts = null; }
  render();
  if (x.stay) focusId('su-undo-d' + doneSeq) || focusId('su-level-back'); else focusId('su-card-go') || focusId('su-title');
  try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: { section: null, item: null, flow: null } })); } catch { /* */ }
  refreshSetup({ plan: true }).catch(() => {});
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
  if (!m.known) {
    return panelHtml(S.overview, { pro, loading: S.loading && !S.failed, open: S.sectionOpen, door: false, view: null, wide: S.wide });
  }
  if (!pg) {
    body = levelOneHtml(m, { seen: S.seen ? [S.seen] : [], done: S.done, open: S.card, flowHtml: S.card ? flowHtml() : undefined, flow: S.flow ? S.flow.id : '',
      sections: m.sections.concat([{ key: 'team-join', title: FLOWS['team-join'].title, sub: TEAM_SETUP.joinSub, word: '', markKind: 'off', dim: true }]), recent: true });
  } else if (pg.kind === 'item' && pg.key === 'commit') {
    const it = m.items.find((i) => i.key === 'commit');
    body = crumbHtml('Changes to commit') + doneLinesHtml(S.done) + (it ? cardHtml({ key: 'commit', items: [it], first: it, title: it.title, level: 'grey', word: it.word, markKind: 'info', verb: 'Copy' }, { id: 'su-card-2' })
      : liveLine('su-card-s', 'Nothing is waiting to be committed.', 'status', ' data-never-pro'));
  } else if (pg.kind === 'item') {
    const line = m.projects.concat(m.agents).find((l) => l.key === pg.key);
    const item = m.items.find((i) => i.key === pg.key) || null;
    // v4.18.0 (picture 02a): a project's page carries its Optional line, "Orchestrate this project".
    const orch = line && line.kind === 'project' ? orchestrateLine(line.domain, line.project, { overview: S.overview, tasks: S.orch && S.orch.key === line.key ? S.orch.data : null }) : null;
    const people = line && line.kind === 'project' && !(item && item.group === 'team-token') && S.team && S.team.key === line.key ? teamLine(line.domain, line.project, S.team.data) : null;
    body = line ? itemPageHtml(line, item, { os: osWordOf(S.overview), done: S.done, open: S.card, flowHtml: S.card ? flowHtml() : undefined, flow: S.flow ? S.flow.id : '', facts: S.facts, optional: [orch, people].filter(Boolean) })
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
    const own = fl && typeof fl.mod.titleOf === 'function' ? fl.mod.titleOf(fl.st) : fl && typeof fl.mod.title === 'string' ? fl.mod.title : '';
    body = crumbHtml(own || (line ? line.title : sec && typeof sec.title === 'string' && sec.title ? sec.title : 'Setup')) + sectionBodyHtml(S.overview, {
      pro, view: viewForRender(), filter: S.filter, foldOpen: S.foldOpen, keyWhere: S.keyWhere, agentsOnly: S.ui.agentsOnly, messaging: S.ui.messaging,
      connectHead: S.flow && S.flow.mod === FLOWS.connect ? connectHead(S.flow.st, pro) : null, firstQuestion: !S.firstNo && !backupOn(),
    }, pg.section);
  }
  return '<div class="su-panel" data-su-mode="' + (pro ? 'pro' : 'simple') + '" data-su-level="' + (pg ? 2 : 1) + '">' +
    '<div class="su-scroll">' + levelHead(m, { checking: S.checking, wide: S.wide }) + '<div class="su-body">' + heldHtml(S.held) + body + '</div></div>' +
    '<footer class="su-foot"><span class="su-foot-note">' + escL('Reopen it any time from Setup on the left.') + '</span></footer></div>';
}

/** A control that had focus but was disabled at the last paint (review m1). */
let pendingFocus = null;

function render() {
  const d = dock();
  if (!d || !S.open) return;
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
  if (live && live.classList && live.classList.contains('su-panel') && typeof document.createElement === 'function') {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const next = tpl.content.firstElementChild;
    try { patched = !!next && patchInPlace(live, next); } catch { patched = false; }
    if (!patched && next) d.replaceChildren(next);
  } else d.innerHTML = html;
  restoreTyped(d, typed);
  repaintCopied(d);
  const sc = d.querySelector('.su-scroll');
  if (sc) sc.scrollTop = top;
  pendingFocus = null;
  if (hadFocus || pending) {
    const el = keep ? document.getElementById(keep) : null;
    if (el && el.disabled) { pendingFocus = keep; const t = document.getElementById('su-title'); if (t) t.focus({ preventScroll: true }); }
    else if (el) { el.focus({ preventScroll: true }); if (caret && typeof el.setSelectionRange === 'function') { try { el.setSelectionRange(caret[0], caret[1]); } catch { /* */ } } }
    // A control with no id that the patch kept keeps its focus (the press rule).
    else if (!keep && active && active.isConnected && d.contains(active)) { if (document.activeElement !== active) active.focus({ preventScroll: true }); }
    else if (!(S.flow && focusFirstField(true))) { const t = document.getElementById('su-title'); if (t) t.focus({ preventScroll: true }); }
  }
}

function focusId(id) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el && typeof el.focus === 'function') { el.focus({ preventScroll: false }); return true; }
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
    case 'dismiss': closeSetup({ focus: true }); return;
    case 'wide': setWide(!S.wide); return;
    case 'open-line': S.backTo = el.id || null; openLine(val); return;
    case 'card-open': openCard(val); return;
    case 'level-back': goBack(); return;
    case 'fixall': {
      S.backTo = 'su-fixall';
      const m = setupLeftNow();
      stopFlow(); S.page = { kind: 'fixall' };
      startCardFlow({ section: 'agents-brain', item: null, flow: 'fix-all', step: 1, args: { items: m.fixAll, team: m.items.filter((i) => i.team).map((i) => i.title) } }, 'fixall');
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
    case 'copy-commit': copyPress(el, S.commit && S.commit.prompt ? S.commit.prompt : ''); return;
    // Picture 08: what happened, for us (content-free; composed by the server's overview).
    case 'copy-report': { const it = setupLeftNow().items.find((i) => i.key === val); copyPress(el, it && it.report ? it.report : ''); return; }
    // Picture 09: the entry to paste into the agent's own MCP settings (read when its card opened).
    case 'copy-entry': copyPress(el, S.entry || ''); return;
    case 'commit-done': S.commit = null; saveLocal(); notify(); render(); focusId('su-card-go') || focusId('su-title'); return;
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
    case 'target': { const t = parseTarget(el); if (t) { if (!el.id) el.id = 'su-from-' + Math.random().toString(36).slice(2, 8); go(setupTarget(t)); } return; }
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
    // F16: from here the flow holds the person's work (copying a card's prompt changes nothing).
    if (!(act === 'agent-go' && S.flow.card)) S.flow.touched = true;
    Promise.resolve(S.flow.mod.press(act, el, S.flow.st, apiFor(S.flow))).catch((err) => { try { console.error('[setup] press failed', err); } catch { /* */ } });
  }
}

function currentOpen() {
  const nx = S.overview && S.overview.next && typeof S.overview.next === 'object' ? S.overview.next.section : null;
  return nx;
}

function onInput(e) {
  const el = e.target;
  if (!el || !el.getAttribute) return;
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
  if (e.key !== 'Escape') return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.lb-menu')) return;
  e.preventDefault();
  closeSetup({ focus: true });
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
  document.addEventListener(OPEN_SETUP, (e) => { openSetupAt(e && e.detail ? e.detail : {}); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.open && S.flow && S.flow.mod.resume) S.flow.mod.resume(S.flow.st, api);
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
  S.open = false; S.overview = null; S.loading = false; S.failed = false; S.ui = { dismissed: false, agentsOnly: false, messaging: null };
  S.page = null; S.card = null; S.done = []; S.facts = null; S.orch = null; S.team = null; S.runs = null; S.backTo = null; S.held = null; S.plan = null; S.planAt = 0; S.checking = false;
  S.sectionOpen = null; S.door = false; S.view = null; S.filter = {}; S.foldOpen = {}; S.keyWhere = false; S.returnFocusTo = null; S.scrollY = null;
  subs.clear(); bound = false;
  if (askTimer) clearTimeout(askTimer); askTimer = null; asked = 0;
}
// planModel is re-exported for the e2e's own read of what the panel said; allItems for P1.
export { planModel, allItems };

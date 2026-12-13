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
import { requestProject } from '../memory.js';
import { loadUiState, durableStorage } from '../../shared/ui-state.js';
import { isPro, onProChange } from '../../shared/pro.js';
import { panelHtml, liveLine } from './page.js';
import { setupFigure, shouldAutoOpen, setupNeed, planModel, allItems } from './model.js';
import { setupTarget, itemGone, FALLBACK_WORDS } from './target.js';
import { drillModel, findItem } from './items.js';
import { FLOWS, pageDoorOf, PAGE_DOOR_FLOWS } from './flows/index.js';
import { connectHead, listProjects } from './flows/connect.js';
import { continuePrompt } from '../projects/model.js';

const BASE = '/api/setup/connect';
const LEGACY_DISMISS_KEY = 'curator-next-onboarding-dismissed-v1';
const DOCK_ID = 'setup-dock';
const DOCK_CLASS = 'setup-docked';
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
};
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
  for (const cb of Array.from(subs)) { try { cb(S.overview, f); } catch (e) { try { console.error('[setup] listener failed', e); } catch { /* */ } } }
}

let readSeq = 0;
// v4.17.1 (E5): SINGLE FLIGHT. A read asked while one is in flight is not a
// second request: it is ONE more read after the current one lands (so a
// caller that asks after a write still gets a reading made after it), and
// every caller in between shares that one.
let inFlight = null;
let again = null;
/** Read the overview again and repaint every surface that shows it. */
export function refreshSetup() {
  if (inFlight) {
    if (!again) again = inFlight.then(() => { again = null; return refreshSetup(); }, () => { again = null; return refreshSetup(); });
    return again;
  }
  inFlight = readOverviewOnce().finally(() => { inFlight = null; });
  return inFlight;
}
async function readOverviewOnce() {
  const my = ++readSeq;
  S.loading = !S.overview;
  try {
    const j = await getJson(BASE + '/overview' + (S.ui.agentsOnly ? '?agentsOnly=1' : ''));
    if (my !== readSeq) return S.overview;
    if (j && j.ok !== false && Array.isArray(j.sections)) { S.overview = j; S.failed = false; } else if (!S.overview) S.failed = true;
  } catch { if (my === readSeq && !S.overview) S.failed = true; }
  S.loading = false;
  notify();
  if (S.open) render();
  return S.overview;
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
    document.body.classList.add(DOCK_CLASS);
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
  d.hidden = true;
  d.innerHTML = '';
  document.body.classList.remove(DOCK_CLASS);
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
    await readSetupState();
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
// to 20 s). Pure timing in overviewPollDelay (model-free, tested).
export const OVERVIEW_POLL_MS = 20000;
export const OVERVIEW_POLL_SLOW_MS = 60000;
/** The next tick's delay from how many readings in a row changed nothing. Pure. */
export function overviewPollDelay(unchanged) { return unchanged >= 2 ? OVERVIEW_POLL_SLOW_MS : OVERVIEW_POLL_MS; }
/** May a tick read now? Pure over the page's state. */
export function overviewTickAllowed({ open, flow, hidden, focused, busy }) { return !!open && !flow && !hidden && focused !== false && !busy; }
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
export async function openSetupAt(raw) {
  const t = setupTarget(raw);
  const fromPage = !!(raw && typeof raw === 'object' && typeof raw.from === 'string');
  openSetup({ focus: true, from: t.from || undefined, door: fromPage ? true : undefined, section: t.section || undefined });
  if (!S.overview) await refreshSetup().catch(() => null);
  await go(t);
}

/** Inside the panel: a control's own target (the panel stays as it was opened). */
async function go(t) {
  if (!t || !t.section) { render(); return; }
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
    if (hit && hit.item.state === 'ready' && ['skills', 'instructions'].indexOf(t.flow) !== -1) {
      await openItem(t.item, { notice: FALLBACK_WORDS.done });
      return;
    }
    startFlow(t);
    return;
  }
  if (t.item) { await openItem(t.item); return; }
  stopFlow();
  S.view = { section: t.section, kind: 'list' };
  render();
  focusId('su-sec-' + t.section + '-h');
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
  S.sectionOpen = t.section;
  S.view = { section: t.section, kind: 'flow' };
  render();
  focusFirstField() || focusId('su-title');
  if (typeof mod.load === 'function') Promise.resolve(mod.load(st, api)).then(() => { if (S.flow && S.flow.st === st) focusFirstField() || focusInDock() || focusId('su-title'); }).catch((e) => { try { console.error('[setup] flow load failed', e); } catch { /* */ } });
}

function stopFlow() {
  let f = S.flow;
  while (f) { if (f.mod && typeof f.mod.stop === 'function') f.mod.stop(f.st); f = f.parent; }
  S.flow = null;
}

/** A flow finished: back to its parent flow (Add this computer), else the item with the outcome said in place. */
function finish(o) {
  const x = o || {};
  const f = S.flow;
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
  try { document.dispatchEvent(new CustomEvent(SETUP_CHANGED, { detail: d })); } catch { /* not in a browser */ }
  refreshSetup().catch(() => {});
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

async function copyText(text) {
  if (!text) return false;
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch { return false; }
  }
}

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
  focus: (id) => focusId(id),
  open: (raw, opts) => { const t = setupTarget(raw); if (t.valid && t.flow && FLOWS[t.flow]) startFlow(t, opts); else go(t); },
  page: (kind, args) => pageDoor(kind === 'backup' ? { page: 'backup' } : pageDoorOf(kind, args), null),
  copy: (text) => copyText(text),
  download,
  value: (id) => { const el = typeof document !== 'undefined' ? document.getElementById(id) : null; return el ? el.value : ''; },
  overview: () => S.overview,
  pro: () => isPro(),
  isCurrent: (st) => !!(S.open && S.flow && S.flow.st === st),
  hidden: () => typeof document !== 'undefined' && document.hidden,
};

// ── Items (A1) ─────────────────────────────────────────────────────────

async function openItem(id, o) {
  const opts = o || {};
  const hit = findItem(S.overview, id);
  const section = hit ? hit.section.id : (setupTarget({ item: id }).section || S.sectionOpen);
  stopFlow();
  S.sectionOpen = section;
  S.view = { section, kind: 'item', item: id, ans: null, outcome: opts.outcome || null, notice: opts.notice || null, idle: !!(hit && hit.item.group === 'idle') };
  render();
  focusId('su-back-list');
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
    case 'project': requestProject(door.domain, door.project); navigate('memory'); return;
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
      onCreated: (d, p) => { requestProject(d, p); navigate('memory'); changed({ section: 'agents-brain', item: 'project:' + d + '/' + p, flow: 'new-project' }); openItem('project:' + d + '/' + p); } });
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
    const parentWords = S.flow.parent ? 'Back to ' + (S.flow.parent.id === 'add-computer' ? 'Add this computer' : 'the last step') : null;
    return { section: v.section, kind: 'flow', flow: S.flow.id, flowHtml: html, backWords: parentWords || (S.flow.target.item ? backItemWords(S.flow.target.item) : null) };
  }
  if (v.kind === 'item') return Object.assign({}, v, { drill: v.ans ? drillModel(v.ans, { pro }) : { loading: true, rows: [], actions: [] }, outcome: v.outcome || (v.notice ? { kind: 'ready', text: v.notice } : null) });
  return v;
}
function backItemWords(id) {
  const hit = findItem(S.overview, id);
  const t = hit && hit.item && hit.item.title ? (hit.item.title.simple || '') : '';
  return t ? 'Back to ' + t : null;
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
  d.innerHTML = panelHtml(S.overview, {
    pro: isPro(), loading: S.loading && !S.failed, open: S.sectionOpen, door: S.door, view: viewForRender(),
    filter: S.filter, foldOpen: S.foldOpen, keyWhere: S.keyWhere, agentsOnly: S.ui.agentsOnly, messaging: S.ui.messaging,
    connectHead: cflow ? connectHead(cflow, isPro()) : null,
    firstQuestion: !S.firstNo && !backupOn(),
  });
  restoreTyped(d, typed);
  const sc = d.querySelector('.su-scroll');
  if (sc) sc.scrollTop = top;
  pendingFocus = null;
  if (hadFocus || pending) {
    const el = keep ? document.getElementById(keep) : null;
    if (el && el.disabled) { pendingFocus = keep; const t = document.getElementById('su-title'); if (t) t.focus({ preventScroll: true }); }
    else if (el) { el.focus({ preventScroll: true }); if (caret && typeof el.setSelectionRange === 'function') { try { el.setSelectionRange(caret[0], caret[1]); } catch { /* */ } } }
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
  switch (act) {
    case 'dismiss': closeSetup({ focus: true }); return;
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
    case 'back-to-list': { const sec = S.view ? S.view.section : S.sectionOpen; stopFlow(); S.view = { section: sec, kind: 'list' }; render(); focusId('su-sec-' + sec + '-h'); return; }
    case 'flow-close': {
      const f = S.flow;
      if (f && f.parent) { finish({}); return; }
      stopFlow();
      if (f && f.target.item) { openItem(f.target.item); return; }
      S.view = { section: f ? f.target.section : S.sectionOpen, kind: 'list' }; render(); return;
    }
    case 'agents-only':
      saveSetupState({ agentsOnly: !S.ui.agentsOnly }).then(() => refreshSetup());
      render();
      return;
    case 'copy-start': {
      const [dm, pj] = String(el.getAttribute('data-su-value') || '').split('/');
      copyText(continuePrompt(dm, pj)).then((ok) => {
        if (S.view) S.view.notice = ok ? 'Copied. Paste it into your agent harness: it reads the project and saves its first handoff.' : 'Could not copy here.';
        if (S.view && S.view.kind === 'item') S.view.outcome = { kind: ok ? 'ready' : 'waiting', text: S.view.notice };
        render();
      });
      return;
    }
    case 'first-no': S.firstNo = true; render(); focusId('su-sec-get-started-h'); return;
    case 'messaging': saveSetupState({ messaging: el.getAttribute('data-su-value') }); render(); return;
    default: break;
  }
  // Everything else belongs to the flow on screen.
  if (S.flow && el.closest('.su-flow')) {
    Promise.resolve(S.flow.mod.press(act, el, S.flow.st, api)).catch((err) => { try { console.error('[setup] press failed', err); } catch { /* */ } });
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
  if (sec) { S.filter[sec] = el.value; render(); }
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
  S.sectionOpen = null; S.door = false; S.view = null; S.filter = {}; S.foldOpen = {}; S.keyWhere = false; S.returnFocusTo = null; S.scrollY = null;
  subs.clear(); bound = false;
}
// planModel is re-exported for the e2e's own read of what the panel said; allItems for P1.
export { planModel, allItems };

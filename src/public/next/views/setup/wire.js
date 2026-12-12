// views/setup/wire.js — THE SETUP PANEL, live (package S4; contract §1–§2).
//
// SHELL-LEVEL, NOT VIEW-LEVEL: the panel survives navigate() — its job is to
// point at other places — so it is mounted once from app.js's boot() into the
// docked region `#setup-dock` (index.html) and is never closed by a view's
// teardown. It REPLACES views/onboarding.js (deleted in this release).
//
// NON-MODAL (contract §0, R7 kept): a labelled region, no scrim, no
// role="dialog", no aria-modal, no focus trap. The page beside it stays live
// (`body.setup-docked` reserves its width, shell.css). It never steals focus
// on the automatic path; a press that opens it moves focus to its title, and
// closing it hands focus back to the control that opened it (the rail's
// Setup entry by default) — never to <body>.
//
// ONE SOURCE (contract §1.3): `GET /api/setup/connect/overview` is read here
// and only here; the rail's Setup ring, the panel head and Home's chip are
// all painted from that one reading through `onSetupOverview`.
//
// WRITES: only through `/api/setup/connect/*` (the S2 routes' gate: Origin,
// body allow-list, single-use preview), and the person's own choices through
// `POST /api/config/ui-state {setup}`. Never a domain (views/domains.js is the
// one create path; Setup navigates there).

import { navigate, afterViewMount, requestDomainFold, ADD_SOURCES_FOLD, requestSettingsSection, currentMountToken } from '../../app.js';
import { requestProject, viewedProject } from '../memory.js';
import { loadUiState, durableStorage } from '../../shared/ui-state.js';
import { isPro, onProChange } from '../../shared/pro.js';
import { panelHtml } from './page.js';
import {
  setupFigure, shouldAutoOpen, overviewQuery, connectFault, planBody, harnessPick, pollDelay, checklistModel, planModel, outcomeModel,
} from './model.js';

const BASE = '/api/setup/connect';
const LEGACY_DISMISS_KEY = 'curator-next-onboarding-dismissed-v1';
const DOCK_ID = 'setup-dock';
const DOCK_CLASS = 'setup-docked';

const S = {
  open: false, overview: null, loading: false, failed: false,
  ui: { dismissed: false, agentsOnly: false, messaging: null },
  sectionOpen: null, showReady: false,
  keyWhere: false,           // Get started's "Where to get one" list, open (UX1 item 1)
  connect: null,             // the Connect flow (see freshConnect)
  returnFocusTo: null,
  copyTexts: {},
};
const subs = new Set();
let pollTimer = null;
let ovTimer = null;
let bound = false;

function freshConnect() {
  return { step: 1, harnesses: null, showOthers: false, harness: null, role: null, domain: null, project: null,
    projects: null, folder: null, invite: null, plan: null, planError: null, applyError: null, busy: false,
    outcome: null, runId: null, since: null, sinceMs: 0, checklist: null, undo: null, label: null, canBack: false, fault: null, copied: null, changed: null };
}

function dock() { return typeof document !== 'undefined' ? document.getElementById(DOCK_ID) : null; }

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  let j = null;
  try { j = await res.json(); } catch { j = null; }
  return j;
}
async function postJson(url, body) {
  // The S2 gate requires the page's own Origin; a same-origin fetch sends it.
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body || {}) });
  let j = null;
  try { j = await res.json(); } catch { j = null; }
  if (j && typeof j === 'object') return j;
  return { ok: false, words: { simple: 'The Curator did not answer. Nothing was changed.', pro: 'HTTP ' + res.status + ' with no JSON body.' } };
}

// ── The one reading ─────────────────────────────────────────────────────

/** The last overview (null until read). */
export function setupOverview() { return S.overview; }
/** The figure every surface paints (one source). */
export function setupFigureNow() { return setupFigure(S.overview); }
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
/** Read the overview again and repaint every surface that shows it. */
export async function refreshSetup() {
  const my = ++readSeq;
  S.loading = !S.overview;
  try {
    // v4.16.1: Agents' brain reports on the project the person is looking at
    // (Agents' brain › project); with none, the server takes the most recent.
    let viewed = null;
    try { viewed = viewedProject(); } catch { viewed = null; }
    const j = await getJson(BASE + '/overview' + overviewQuery({ agentsOnly: S.ui.agentsOnly, viewed }));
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
 * hand focus back to on close.
 */
export function openSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d) return;
  bindOnce();
  if (typeof opts.from === 'string' && opts.from) S.returnFocusTo = opts.from;
  else if (!S.returnFocusTo) S.returnFocusTo = 'rail-setup';
  if (typeof opts.section === 'string') S.sectionOpen = opts.section;
  if (!S.open) {
    S.open = true;
    d.hidden = false;
    document.body.classList.add(DOCK_CLASS);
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

/** Close the panel; focus goes back to the control that opened it. */
export function closeSetup(o) {
  const opts = o || {};
  const d = dock();
  if (!d || !S.open) return;
  const hadFocus = d.contains(document.activeElement);
  S.open = false;
  d.hidden = true;
  d.innerHTML = '';
  document.body.classList.remove(DOCK_CLASS);
  stopPoll();
  stopOverviewPoll();
  paintToggles();
  if (!S.ui.dismissed) saveSetupState({ dismissed: true });
  if (hadFocus || opts.focus === true) {
    const back = (S.returnFocusTo && document.getElementById(S.returnFocusTo)) || document.getElementById('rail-setup');
    if (back && typeof back.focus === 'function') back.focus();
  }
}

/** The rail's press: one press opens, a second closes (contract §C). */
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
 * Boot (app.js): read the person's choices and the overview, paint the rail
 * and Home, and open BY ITSELF only for a new person (O8, model.shouldAutoOpen).
 * Never throws (the boot guard in index.html must see boot() return).
 */
export async function initSetup() {
  try {
    bindOnce();
    await readSetupState();
    const [ov, legacy] = await Promise.all([refreshSetup(), legacyDismissed()]);
    if (!S.open && shouldAutoOpen({ dismissed: S.ui.dismissed, legacyDismissed: legacy, overview: ov })) openSetup({ focus: false });
  } catch (err) {
    try { console.error('[setup] first-run check failed', err); } catch { /* */ }
  }
}

function startOverviewPoll() {
  stopOverviewPoll();
  ovTimer = setInterval(() => { if (S.open) refreshSetup().catch(() => {}); }, 20000);
}
function stopOverviewPoll() { if (ovTimer) { clearInterval(ovTimer); ovTimer = null; } }

// ── Render ─────────────────────────────────────────────────────────────

function render() {
  const d = dock();
  if (!d || !S.open) return;
  const active = document.activeElement;
  const keep = active && d.contains(active) && active.id ? active.id : null;
  const scroller = d.querySelector('.su-scroll');
  const top = scroller ? scroller.scrollTop : 0;
  const domains = new Set(((S.connect && S.connect.projects) || []).map((p) => p.domain));
  d.classList.toggle('is-pro', isPro());
  d.innerHTML = panelHtml(S.overview, {
    pro: isPro(), loading: S.loading && !S.failed, open: S.sectionOpen, showReady: S.showReady, keyWhere: S.keyWhere,
    agentsOnly: S.ui.agentsOnly, messaging: S.ui.messaging, connect: S.connect, manyDomains: domains.size > 1,
  });
  const sc = d.querySelector('.su-scroll');
  if (sc) sc.scrollTop = top;
  if (keep) {
    const el = document.getElementById(keep);
    if (el) el.focus({ preventScroll: true });
    else { const t = document.getElementById('su-title'); if (t) t.focus({ preventScroll: true }); }
  }
}

// ── The Connect flow ───────────────────────────────────────────────────

async function ensureConnect() {
  if (!S.connect) S.connect = freshConnect();
  const c = S.connect;
  if (!c.harnesses) {
    const j = await getJson(BASE + '/harnesses').catch(() => null);
    c.harnesses = j && Array.isArray(j.harnesses) ? j.harnesses : [];
    if (!c.harness) c.harness = harnessPick(c.harnesses, null).chosen;
    render();
  }
}

async function loadProjects() {
  const c = S.connect;
  const j = await getJson('/api/memory/projects').catch(() => null);
  c.projects = j && Array.isArray(j.projects) ? j.projects.filter((p) => p && p.domain && p.project).map((p) => ({ domain: p.domain, project: p.project })) : [];
  if (!c.project) {
    const ab = S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((s) => s.id === 'agents-brain') : null;
    const pick = (ab && ab.project && c.projects.find((p) => p.domain === ab.project.domain && p.project === ab.project.project)) || c.projects[0];
    if (pick) { c.domain = pick.domain; c.project = pick.project; }
  }
  render();
  loadFolder();
}

async function loadFolder() {
  const c = S.connect;
  if (!c || !c.domain || !c.project) return;
  const d0 = c.domain, p0 = c.project;
  const j = await getJson('/api/setup/projects/' + encodeURIComponent(d0) + '/' + encodeURIComponent(p0)).catch(() => null);
  if (!S.connect || S.connect.domain !== d0 || S.connect.project !== p0) return;
  const r = j && j.repo && typeof j.repo.path === 'string' && j.repo.path && j.repo.exists !== false ? j.repo.path : '';
  c.folder = { name: r ? r.split(/[\\/]/).filter(Boolean).pop() : '', set: !!r };
  render();
}

async function newProject() {
  const c = S.connect;
  try {
    const { openNewProjectDrawer } = await import('../../shared/new-project.js');
    const doms = await getJson('/api/domains').catch(() => null);
    const domains = Array.isArray(doms) ? doms.map((x) => (typeof x === 'string' ? x : x && (x.slug || x.name))).filter(Boolean)
      : (doms && Array.isArray(doms.domains) ? doms.domains.map((x) => (typeof x === 'string' ? x : x && (x.slug || x.name))).filter(Boolean) : []);
    openNewProjectDrawer({ token: currentMountToken(), domains, domain: c.domain || domains[0], projects: c.projects || [], returnFocusTo: 'su-p-new',
      onCreated: (d, p) => { c.domain = d; c.project = p; c.folder = null; loadProjects(); refreshSetup().catch(() => {}); } });
  } catch (err) { try { console.error('[setup] new project failed', err); } catch { /* */ } }
}

function labelOf(id) {
  const h = (S.connect && S.connect.harnesses || []).find((x) => x.id === id);
  return h ? String(h.label).replace(/ \(chat\)$/, '') : id;
}

async function plan() {
  const c = S.connect;
  c.fault = connectFault(c);
  if (c.fault) { render(); return; }
  if (c.role === 'team' && !(c.invite && c.invite.result && c.invite.result.ok !== false)) {
    c.fault = 'Read the invite first, or choose Knowledge.';
    render(); return;
  }
  c.busy = true; c.planError = null; c.applyError = null; render();
  const j = await postJson(BASE + '/plan', planBody(c));
  c.busy = false;
  c.label = labelOf(c.harness);
  if (j && j.ok !== false) { c.plan = j; c.step = 2; c.canBack = true; S.copyTexts.prompt = (j.otherWays && j.otherWays.prompt) || ''; S.copyTexts.command = (j.otherWays && j.otherWays.command) || ''; }
  else { c.step = 2; c.plan = null; c.planError = (j && j.words && j.words.simple) ? j.words : { simple: 'The Curator could not work out what to change, so it changed nothing.' }; }
  render();
  focusId('su-connect') || focusId('su-check') || focusId('su-replan');
}

async function apply() {
  const c = S.connect;
  if (!c.plan || !c.plan.token || c.busy) return;
  c.busy = true; c.applyError = null; render();
  const j = await postJson(BASE + '/apply', { token: c.plan.token });
  c.busy = false;
  if (j && j.ok !== false) {
    c.outcome = j; c.runId = j.runId || null;
    // What THIS run changed, so Undo's outcome can say how its count compares (UX1 item 2).
    c.changed = outcomeModel(j, false).changed;
    c.since = j.writtenAt || new Date().toISOString(); c.sinceMs = Date.parse(c.since) || Date.now();
    c.step = 3; c.checklist = null; c.undo = null;
    render();
    focusId('su-title');
    pollChecklist(true);
    refreshSetup().catch(() => {});
  } else {
    c.applyError = (j && j.words && j.words.simple) ? j.words : { simple: 'Nothing was changed.' };
    render();
  }
}

function checklistUrl() {
  const c = S.connect;
  const role = c.role === 'team' ? 'knowledge' : c.role;
  let q = 'harness=' + encodeURIComponent(c.harness) + '&role=' + encodeURIComponent(role);
  if (role === 'build' && c.domain && c.project) q += '&domain=' + encodeURIComponent(c.domain) + '&project=' + encodeURIComponent(c.project);
  if (c.since) q += '&since=' + encodeURIComponent(c.since);
  return BASE + '/checklist?' + q;
}

async function pollChecklist(now) {
  stopPoll();
  const c = S.connect;
  if (!S.open || !c || c.step !== 3) return;
  const run = async () => {
    pollTimer = null;
    if (!S.open || !S.connect || S.connect.step !== 3) return;
    const j = await getJson(checklistUrl()).catch(() => null);
    if (!S.open || S.connect !== c || c.step !== 3) return;
    if (j && j.ok !== false) {
      const was = c.checklist ? checklistModel(c.checklist, c.label).proven : false;
      c.checklist = j;
      S.copyTexts.try = j.tryIt && j.tryIt.ask ? j.tryIt.ask : '';
      for (const r of j.rows || []) if (r && r.copyStep && r.copyStep.text) S.copyTexts['row:' + r.id] = r.copyStep.text;
      const m = checklistModel(j, c.label);
      if (m.proven && !was) refreshSetup().catch(() => {});
      render();
      if (m.allReady) return;
    }
    // Stop when the page is hidden; the visibility handler starts it again.
    if (typeof document !== 'undefined' && document.hidden) return;
    pollTimer = setTimeout(run, pollDelay(c.sinceMs || Date.now(), Date.now()));
  };
  if (now) run(); else pollTimer = setTimeout(run, pollDelay(c.sinceMs || Date.now(), Date.now()));
}
function stopPoll() { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } }

async function undoPlan() {
  const c = S.connect;
  if (!c || !c.runId) return;
  const j = await postJson(BASE + '/undo-plan', { runId: c.runId });
  c.undo = { preview: j };
  render();
  focusId('su-undo-go') || focusId('su-undo-keep');
}
async function undoGo() {
  const c = S.connect;
  const p = c && c.undo && c.undo.preview;
  if (!p || !p.token) return;
  const j = await postJson(BASE + '/undo', { token: p.token });
  c.undo = { result: j };
  if (j && j.ok !== false) { c.runId = null; c.outcome = null; }
  render();
  focusId('su-title');
  refreshSetup().catch(() => {});
  pollChecklist(true);
}

async function readInvite() {
  const c = S.connect;
  const input = document.getElementById('su-invite');
  const text = input ? input.value.trim() : '';
  c.invite = { text, result: null };
  if (!text) { c.invite.result = { ok: false, words: { simple: 'Paste the invite first.', pro: 'Empty invite.' } }; render(); return; }
  c.invite.result = await postJson(BASE + '/invite', { invite: text });
  render();
}

// ── Presses ────────────────────────────────────────────────────────────

function focusId(id) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el && typeof el.focus === 'function') { el.focus({ preventScroll: false }); return true; }
  return false;
}

async function copyText(key) {
  const text = S.copyTexts[key] || '';
  const c = S.connect;
  let ok = false;
  if (text) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
      } catch { ok = false; }
    }
  }
  if (c) c.copied = ok ? 'Copied. Paste it into ' + (c.label || 'your agent harness') + '.' : 'Could not copy here. Select the text in Other ways and copy it yourself.';
  render();
}

/**
 * The Claude app's skills (UX1 item 4): save each zip this install ships
 * (GET /api/setup/skills/:name.zip — the one download route, every platform),
 * then say where they go. A real link press per file, so the browser's own
 * download (and the Mac app's save) handles it.
 */
function downloadSkills(el) {
  const names = String(el.getAttribute('data-su-skills') || '').split(',').filter((n) => /^[a-z-]+$/.test(n));
  if (!names.length) return;
  for (const n of names) {
    const a = document.createElement('a');
    a.href = '/api/setup/skills/' + encodeURIComponent(n) + '.zip';
    a.setAttribute('download', n + '.zip');
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  const c = S.connect;
  const files = names.map((n) => n + '.zip').join(' and ');
  if (c) c.copied = 'Downloading ' + files + '. Then upload ' + (names.length === 1 ? 'it' : 'each one') + ' in the Claude app: Customize › Skills › Upload a skill.';
  render();
}

function go(kind, el) {
  const dm = el.getAttribute('data-su-domain') || '';
  const pj = el.getAttribute('data-su-project') || '';
  switch (kind) {
    case 'settings':
      requestSettingsSection('providers');
      navigate('settings');
      afterViewMount(() => { const t = document.getElementById('stt-tab-providers'); if (t) t.click(); });
      return;
    case 'domains':
      navigate('domains');
      afterViewMount(() => { const b = document.getElementById('dm-new-domain-btn'); if (b) b.click(); });
      return;
    case 'add':
      requestDomainFold(ADD_SOURCES_FOLD);
      navigate('domains');
      return;
    case 'ask': navigate('chat'); return;
    case 'team': navigate('shared'); return;
    case 'folder': requestProject(dm, pj, { needs: true, folder: true }); navigate('memory'); return;
    case 'project': requestProject(dm, pj); navigate('memory'); return;
    case 'connect': openConnect(); return;
    default: return;
  }
}

function openConnect() {
  S.sectionOpen = 'connect';
  if (!S.connect || S.connect.step === 0) S.connect = freshConnect();
  render();
  ensureConnect().catch(() => {});
}

function onPress(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-su-act]') : null;
  if (!el || !dock() || !dock().contains(el)) return;
  if (el.hasAttribute('disabled')) return;
  const act = el.getAttribute('data-su-act');
  const v = el.getAttribute('data-su-value');
  const c = S.connect;
  // A press inside the Connect flow pins that section open: when the
  // connection lands, the section moves into the "ready" line, and the
  // checklist the person is watching must not fold away under them.
  if (el.closest('[data-su-sec="connect"]') && act !== 'toggle') S.sectionOpen = 'connect';
  switch (act) {
    case 'dismiss': closeSetup({ focus: true }); return;
    case 'retry': refreshSetup().catch(() => {}); return;
    case 'key-where': S.keyWhere = !S.keyWhere; render(); focusId('su-key-where'); return;
    case 'download-skills': downloadSkills(el); return;
    case 'ready-line': S.showReady = !S.showReady; render(); return;
    case 'toggle': {
      const id = el.getAttribute('data-su-id');
      S.sectionOpen = S.sectionOpen === id || (S.sectionOpen === null && panelOpenId() === id) ? false : id;
      if (S.sectionOpen === 'connect') { if (!S.connect) S.connect = freshConnect(); const sec = connectSection(); if (sec && sec.state === 'ready' && S.connect.step === 1 && !S.connect.harness) S.connect.step = 0; ensureConnect().catch(() => {}); }
      render();
      return;
    }
    case 'go': go(el.getAttribute('data-su-go'), el); return;
    case 'agents-only':
      saveSetupState({ agentsOnly: !S.ui.agentsOnly }).then(() => refreshSetup());
      render();
      return;
    case 'messaging': saveSetupState({ messaging: v }); render(); return;
    case 'harness': if (c) { c.harness = v; c.fault = null; render(); } return;
    case 'others': if (c) { c.showOthers = true; render(); focusId('su-h-' + String((harnessPick(c.harnesses, c.harness).others[0] || {}).id || '').replace(/[^A-Za-z0-9_-]/g, '-')); } return;
    case 'role':
      if (c) {
        c.role = v; c.fault = null; render();
        if (v === 'build' && !c.projects) loadProjects().catch(() => {});
      }
      return;
    case 'project-pick': {
      if (!c) return;
      const [dm, pj] = String(v || '').split('/');
      if (!dm || !pj) return;
      c.domain = dm; c.project = pj; c.fault = null; c.folder = null;
      render(); loadFolder();
      return;
    }
    case 'new-project': newProject(); return;
    case 'invite': readInvite().catch(() => {}); return;
    case 'continue': plan().catch(() => {}); return;
    case 'back': if (c && (c.mode === 'update' || c.mode === 'skills')) { S.connect = null; render(); focusId('su-title'); return; }
      if (c) { c.step = 1; c.plan = null; c.planError = null; c.applyError = null; render(); focusId('su-continue'); } return;
    case 'apply': apply().catch(() => {}); return;
    case 'check': if (c) { c.step = 3; c.since = null; c.sinceMs = Date.now(); c.outcome = null; render(); pollChecklist(true); } return;
    case 'copy': copyText(el.getAttribute('data-su-copy') || ''); return;
    case 'another': S.connect = freshConnect(); render(); ensureConnect().catch(() => {}); focusId('su-title'); return;
    case 'undo-plan': undoPlan().catch(() => {}); return;
    case 'undo-go': undoGo().catch(() => {}); return;
    case 'undo-keep': if (c) { c.undo = null; render(); focusId('su-undo'); } return;
    default: return;
  }
}

function connectSection() {
  return S.overview && Array.isArray(S.overview.sections) ? S.overview.sections.find((s) => s.id === 'connect') : null;
}
function panelOpenId() {
  return S.overview && typeof S.overview.next === 'string' ? S.overview.next : null;
}

function onKey(e) {
  if (e.key !== 'Escape' || !S.open) return;
  const d = dock();
  if (!d || !d.contains(document.activeElement)) return;
  // A listbox menu inside the panel owns its own Escape.
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.lb-menu')) return;
  e.preventDefault();
  closeSetup({ focus: true });
}

/**
 * The one-press instructions update (§5.4, picture s5), from Agents' brain's
 * "Update ready" row: opens Setup on the update's preview (instructions only,
 * the project's harnesses), then the same Connect/Undo path.
 */
export function openInstructionsUpdate(o) {
  const x = o || {};
  if (!x.domain || !x.project) return;
  S.connect = freshConnect();
  Object.assign(S.connect, { mode: 'update', role: 'build', domain: x.domain, project: x.project,
    updateHarnesses: Array.isArray(x.harnesses) ? x.harnesses.filter(Boolean) : [], canBack: false });
  S.connect.harness = S.connect.updateHarnesses[0] || null;
  S.sectionOpen = 'connect';
  openSetup({ focus: true, from: x.from || null });
  ensureConnect().then(() => plan()).catch(() => {});
}

/**
 * v4.17.0 (owner rule A9, the door): "Update the skills" — wherever an older
 * shipped skill is shown (Agents' brain, Settings › Agents in Pro): opens
 * Setup on the skills update's preview for that harness (skills only), then
 * the same Connect/Undo path. Nothing is written before the press there.
 */
export function openSkillsUpdate(o) {
  const x = o || {};
  if (!x.harness) return;
  S.connect = freshConnect();
  // role 'knowledge' for the checklist after the press (no instruction rows);
  // planBody asks for both skills (mode 'skills').
  Object.assign(S.connect, { mode: 'skills', role: 'knowledge', harness: x.harness, canBack: false });
  S.sectionOpen = 'connect';
  openSetup({ focus: true, from: x.from || null });
  ensureConnect().then(() => plan()).catch(() => {});
}

function onDocPress(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-su-open]') : null;
  if (!el) return;
  const kind = el.getAttribute('data-su-open');
  if (kind === 'skills-update') {
    e.preventDefault();
    if (!el.id) el.id = 'su-skills-from';
    openSkillsUpdate({ harness: el.getAttribute('data-su-harness') || '', from: el.id });
    return;
  }
  if (kind !== 'update') return;
  e.preventDefault();
  if (!el.id) el.id = 'su-update-from';
  openInstructionsUpdate({ domain: el.getAttribute('data-su-domain') || '', project: el.getAttribute('data-su-project') || '',
    harnesses: String(el.getAttribute('data-su-harnesses') || '').split(',').filter(Boolean), from: el.id });
}

function bindOnce() {
  if (bound || typeof document === 'undefined') return;
  const d = dock();
  if (!d) return;
  bound = true;
  document.addEventListener('click', onDocPress);
  d.addEventListener('click', onPress);
  d.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.open && S.connect && S.connect.step === 3 && !pollTimer) pollChecklist(true);
  });
  onProChange(() => { if (S.open) render(); });
  // v4.16.1: a project chosen on Agents' brain (or leaving it) re-reads the
  // overview, so the section, the head and the rail speak for that project.
  let viewedTimer = null;
  document.addEventListener('curator:viewed-project', () => {
    if (viewedTimer) clearTimeout(viewedTimer);
    viewedTimer = setTimeout(() => { viewedTimer = null; refreshSetup().catch(() => {}); }, 250);
  });
  // When the Connect section opens by default (first not-ready section), load its harnesses.
  onSetupOverview(() => {
    if (!S.open) return;
    const openId = S.sectionOpen === null ? panelOpenId() : S.sectionOpen;
    if (openId === 'connect') {
      if (!S.connect) { const sec = connectSection(); S.connect = freshConnect(); if (sec && sec.state === 'ready') S.connect.step = 0; }
      if (!S.connect.harnesses) ensureConnect().catch(() => {});
    }
  });
}

/** Tests: forget every state, as a fresh page would. */
export function __resetSetup() {
  stopPoll(); stopOverviewPoll();
  S.open = false; S.overview = null; S.loading = false; S.failed = false; S.ui = { dismissed: false, agentsOnly: false, messaging: null };
  S.sectionOpen = null; S.showReady = false; S.keyWhere = false; S.connect = null; S.returnFocusTo = null; S.copyTexts = {};
  subs.clear(); bound = false;
}
// planModel is re-exported for the e2e's own read of what the panel said.
export { planModel };

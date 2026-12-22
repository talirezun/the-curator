// views/home.js — HOME, the rail's first place (B-18, owner-approved
// 2026-12-02; picture h1): "what needs me, anywhere?"
//
// It GATHERS and DRAWS; it decides nothing. The words and the aggregation are
// views/home/model.js's, the markup views/home/page.js's. Every read is a
// LOCAL one the app already answers elsewhere — nothing new over the network:
//   GET /api/domains/stats      (Your brain: pages, last addition, last Health scan)
//   GET /api/sharedbrain/list   (Team's brain: pages waiting, last pull; `enabled: false` = off)
//   GET /api/memory             (Agents' brain: the projects)
//   GET /api/setup/projects/:d/:p/last  (each project's KEPT reading on this
//                                computer — never the check itself)
//   GET /api/sync/status        (the backup's last run; local git only) —
//                               v4.12.1: through the ONE store
//                               (shared/sync-status.js), never its own fetch,
//                               so Home, the rail and Backup say one number
//   GET /api/config             (the knowledge folder, for the quiet line)
// They run in parallel. A revisit draws the last reading at once (cache
// first) and revalidates; every repaint after the first is a morph
// (patchMain). The rail's "◆ N" on Home is set from the same count.
//
// Each press goes to the place that owns the fix: a Send opens that Shared
// Brain's page with its priced confirm open (the confirm is the safety step,
// never skipped); Review… opens the domain; Open opens the project.

import {
  registerView, setMain, patchMain, setSidebar, isCurrentMount, navigate,
  requestDomain, setHomeNeedsCount, reportAsyncMountFailure, requestSettingsSection,
} from '../app.js';
import { isPro, onProChange, setPro } from '../shared/pro.js';
import * as HM from './home/model.js';
import { homePageHtml } from './home/page.js';
import { goToTeamBrain } from './shared.js';
import { startSyncRun, currentSyncRun } from '../shared/sync-run.js';
import { readSyncStatus, onSyncStatus, lastSyncStatus } from '../shared/sync-status.js';
import { requestProject, loadComputers, thisComputerLineHtml, wireThisComputerLineIn } from './memory.js';
import { fmtAgeSkew as fmtAge } from '../shared/format.js';
import { keptReadingNeeds, whoResumes, harnessState } from './projects/model.js';
import { drawerContent } from '../shared/drawer.js';
import { snoozedDrawerBody } from './home/page.js';
import { openReader, closeReader } from '../app.js';
import { showToast } from '../shared/toast.js';
import { requestBackupDrawer } from './sync.js';
import { onSetupOverview, setupOverview, setupLeftNow, setupTold, SETUP_CHANGED } from './setup/wire.js';
import { CHANGED } from '../shared/changed.js';
import { retirementChecked } from '../shared/model-retirement.js';
import { visibleTimeout } from '../shared/while-visible.js';
// v4.17.0 (A8): every Fix in Setup on Home is a door (views/projects/doors.js), opened by ONE listener.
import { wireSetupDoors } from './projects/door-wire.js';
// v4.18.0 (contract §8): the ONE authored motion — planned by the model, drawn here.
import { drawWires, playMotion, motionBusy, prefersReducedMotion } from './home/motion.js';
import { homeMap, mapEvents } from './home/map-model.js';
import { bindMap, playMapEvent } from './home/map-wire.js';
import { harnessItems } from './setup/left.js';

// ── v4.13.0 SNOOZE (N-8; CONTRACT §1.8) — this computer only ─────────────
// The rule (shared/needs-snooze-rule.js, P1's, pure) is loaded on demand: a
// build without it draws Home as before — nothing snoozable, nothing snoozed
// (the fail-safe direction: nothing ever leaves the list). The reading is
// GET /api/needs/snooze; a press is PUT / DELETE and then a fresh reading.
let snoozeRule = null;
let snoozeItems = null;
let snoozeReadAt = 0;
const SNOOZE_URL = '/api/needs/snooze';
function loadSnoozeRule() {
  if (snoozeRule) return Promise.resolve(snoozeRule);
  return import('../shared/needs-snooze-rule.js')
    .then((m) => (m && typeof m.isSnoozable === 'function' && typeof m.isSnoozed === 'function' ? (snoozeRule = m) : null))
    .catch(() => null);
}
/** GET /api/needs/snooze → items, or null when it cannot be read (then
 *  nothing is snoozed and "Not now" is not offered). */
export async function readNeedsSnooze() {
  try {
    const r = await fetch(SNOOZE_URL);
    const d = r.ok ? await r.json() : null;
    snoozeItems = d && d.ok === true && Array.isArray(d.items) ? d.items : null;
  } catch { snoozeItems = null; }
  snoozeReadAt = Date.now();
  return snoozeItems;
}
/** The last snooze reading (null = not read / not available). */
export function needsSnoozeItems() { return snoozeItems; }

/** Home's needs as counted: the snoozed ones out of the ◆ counts, still shown. */
function splitNeeds(data) {
  // v4.17.0 (s05b): the Setup overview's not-ready required sections are Home rows too (one source: wire.js).
  const hereName = data && data.computers && data.computers.thisComputer ? data.computers.thisComputer.name : '';
  return HM.applySnooze(HM.homeNeeds({ ...data, setup: setupOverview(), hereName }), { rule: snoozeRule, items: snoozeItems, now: Date.now() });
}

/** v4.17.1 (A31): Home's three levels — one answer with Setup's head and the rail. */
function levelsOf(data) {
  let left = null;
  try { left = setupLeftNow(); } catch { left = null; }
  return HM.homeLevels(splitNeeds(data).active, left);
}
/** The rail's Home badge: red + amber, in the worst level's colour. */
function paintBadge(data) {
  const lv = levelsOf(data);
  setHomeNeedsCount(lv.badge, lv.tone);
  return lv;
}

/** A need row that names a harness but not its reason word in the title (a
 *  first save not made yet) gets the harness's P7-4 word — the snooze key's
 *  reasonId — from the Projects page's own harnessState (ONE source). */
function withReason(r, reading) {
  if (!r || !r.tool || / · /.test(String(r.title || ''))) return r;
  try {
    const t = (reading && Array.isArray(reading.tools) ? reading.tools : []).find((x) => x && x.id === r.tool);
    const w = t ? harnessState(t, reading).word : null;
    return w ? { ...r, reason: w } : r;
  } catch { return r; }
}

/** PUT / DELETE one snooze, then a fresh reading and a repaint. A refusal is
 *  said (a toast) and nothing changes on the page. */
async function writeSnooze(method, body, token) {
  let ok = false;
  let d = null;
  try {
    const r = await fetch(SNOOZE_URL, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    try { d = await r.json(); } catch { d = null; }
    ok = r.ok && d && d.ok === true;
  } catch { ok = false; }
  if (!ok) showToast({ key: 'hm-snooze', tone: 'attention', title: method === 'PUT' ? 'Could not snooze this' : 'Could not bring it back', lines: [(d && d.error) || 'Nothing was changed.'] });
  await readNeedsSnooze();
  if (homeCache) paintBadge(homeCache);
  if (isCurrentMount(token)) paint(token);
  return ok;
}

/** Not now: snooze one row for 3 days. Focus lands on the next row's fix (or
 *  the snoozed line), never on the page body. */
async function snoozeRow(token, key) {
  if (!homeCache || !snoozeRule) return;
  const it = splitNeeds(homeCache).active.find((x) => x.key === key);
  if (!it || !it.snoozable) return;
  const fp = typeof snoozeRule.fingerprintOf === 'function' ? snoozeRule.fingerprintOf(HM.snoozeItemOf(it)) : '';
  await writeSnooze('PUT', { key: it.snoozeKey, fingerprint: fp }, token);
  const next = document.querySelector('.hm-need [data-hm-act]:not([data-hm-act="snooze"])') || document.getElementById('hm-snoozed-show');
  if (next && typeof next.focus === 'function') next.focus();
}

/** Show: the snoozed needs in the right-side drawer, each with Show again. */
function openSnoozedDrawer(token) {
  if (!homeCache) return;
  const split = splitNeeds(homeCache);
  if (!split.snoozed.length) { closeReader(); return; }
  const line = HM.snoozedLine(split);
  const epoch = openReader(drawerContent({
    kicker: 'Home · snoozed',
    title: line.words,
    line: 'Snoozed on this computer only',
    body: snoozedDrawerBody(split.snoozed, HM.fmtBackDay),
    returnFocusTo: 'hm-snoozed-show',
  }), token);
  if (epoch === -1) return;
  const root = document.getElementById('reader-root');
  if (!root) return;
  root.querySelectorAll('[data-hm-unsnooze]').forEach((b) => b.addEventListener('click', async () => {
    await writeSnooze('DELETE', { key: b.getAttribute('data-hm-unsnooze') }, token);
    openSnoozedDrawer(token);
  }));
}

/** The last reading, kept across mounts (memory only). */
let homeCache = null;
let myToken = 0;
let painted = false;
/** The cards whose "and N more" was pressed (this visit). */
const allRows = new Set();
let needsPolls = 0;

/** How many projects Home reads a kept reading for (the newest saves). */
export const HOME_PROJECT_CAP = 60;

const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(Object.assign(new Error('HTTP ' + r.status), { status: r.status }))));

function folderWord(p) {
  if (typeof p !== 'string' || !p) return '';
  if (/^\/(private\/)?(var\/folders|tmp)(\/|$)|\\AppData\\Local\\Temp(\\|$)/i.test(p)) return '';
  return p.replace(/^\/Users\/[^/]+/, '~').replace(/^\/home\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~');
}

/** v4.17.1 final gates (e2e-real-computer R1/C1): Setup's first reading, at most `ms`. Before it,
 *  Home cannot know which project needs are Setup's (one row per project or agent), and drew the
 *  per-harness rows ("Antigravity: its skills are not installed yet") for a moment, then swapped them. */
export const SETUP_WAIT_MS = 4000;
function setupReading(ms) {
  // v4.21.0: the whole first reading (overview + plan, as told to every surface), not the overview alone.
  if (setupTold()) return Promise.resolve(true);
  return new Promise((resolve) => {
    let off = () => {};
    const t = setTimeout(() => { off(); resolve(false); }, ms);
    off = onSetupOverview(() => { clearTimeout(t); off(); resolve(true); });
  });
}

/** Read everything Home shows, in parallel. Never throws: a part that could
 *  not be read is named in `missing` and adds nothing. */
export async function readHome({ changed = false } = {}) {
  const missing = [];
  // v4.12.0: who is working where (GET /api/presence), the computers' names
  // (GET /api/computers) and the background Health scan (C-7) — each local,
  // each optional: a server without them draws Home as before.
  const [stats, team, memory, sync, config, presence, background, computers, needsSummary, taskNeeds] = await Promise.all([
    getJson('/api/domains/stats').catch(() => { missing.push('you'); return null; }),
    getJson('/api/sharedbrain/list').then((d) => ({ enabled: d.enabled !== false, connections: Array.isArray(d.connections) ? d.connections : [] }))
      .catch(() => { missing.push('team'); return null; }),
    getJson('/api/memory').catch(() => { missing.push('agents'); return null; }),
    // v4.12.1 (F1): the ONE status reading (it repaints the rail too).
    readSyncStatus({ origin: 'home' }).then((r) => (r && r.ok && r.data ? r.data : null)).catch(() => null),
    getJson('/api/config').catch(() => null),
    getJson('/api/presence').catch(() => null),
    getJson('/api/health/background').catch(() => null),
    loadComputers(changed).catch(() => null),   // kept by the page: asked again when something changed here
    // M5: the server's background setup check per project (optional: a server without it → null).
    getJson('/api/memory/projects/needs-summary').catch(() => null),
    // v4.18.0 (contract §6, A1): the ONE needs route — orchestrated projects' ◆ task rows.
    getJson('/api/needs').catch(() => null),
    // v4.13.0 (N-8): the snooze reading and its rule — both optional.
    readNeedsSnooze(), loadSnoozeRule(),
    setupReading(SETUP_WAIT_MS),
    // v4.17.1 (item 5): the model-update banner sits ABOVE the view; drawn after Home it pushed
    // Home down ~115 px a moment after boot. Home's first paint waits for boot's check (≤ 1.5 s).
    retirementChecked(1500),
  ]);
  // Newest save first, as the server orders them (on the agent's clock: working-state.js listAllProjects).
  const list = memory && Array.isArray(memory.projects) ? memory.projects : [];
  const shown = list.slice(0, HOME_PROJECT_CAP);
  const summaryList = needsSummary && needsSummary.ok !== false && Array.isArray(needsSummary.projects) ? needsSummary.projects : [];
  const projects = await Promise.all(shown.map(async (p) => {
    let reading = null;
    let keptAt = null;
    try {
      const last = await getJson('/api/setup/projects/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project) + '/last');
      reading = last && last.ok && last.reading ? last.reading : null;
      keptAt = reading && typeof last.keptAt === 'string' ? last.keptAt : null;
    } catch { reading = null; }
    let needs = null;
    let needRows = null;
    let resumes = false;
    if (reading) {
      // Gate final #1: the SAME kept reading, counted by the SAME function the
      // Projects sidebar uses for a project that is not open — and since
      // v4.12.0 (C-3) only the needs of harnesses in use on this computer.
      const k = keptReadingNeeds(reading, keptAt, Date.now(), { hereName: computers && computers.ok === true && computers.thisComputer ? computers.thisComputer.name : null });
      needs = k.state === 'none' ? null : k.reasons;
      needRows = k.state === 'none' ? null : k.rows.map((r) => withReason(r, reading));
      try { resumes = whoResumes(reading).some((h) => h.kind === 'ready'); } catch { resumes = false; }
    }
    const inUse = reading && reading.projectUse && typeof reading.projectUse.inUse === 'boolean' ? reading.projectUse.inUse : undefined;
    // v4.17.0 (contract §3.3): a project never saved anywhere is "waiting for its first handoff", never a ◆ (the sidebar's rule too).
    const savedAnywhere = typeof p.scopeCount === 'number' ? p.scopeCount > 0 : undefined;
    return HM.mergeNeedsSummary({ domain: p.domain, project: p.project, writtenAt: p.writtenAt || null, lastWriteAt: p.lastWriteAt || null, needs, needRows, resumes, keptAt, inUse, savedAnywhere },
      summaryList.find((e) => e && e.domain === p.domain && (e.slug === p.project || e.project === p.project)));
  }));
  return {
    // v4.18.0 (contract §6, A1): GET /api/needs `rows` of kind "tasks" (one per orchestrated project).
    // v4.19.0: and the rows a Team project adds, as the server words them (the model draws each kind).
    taskNeeds: needRowsOf(taskNeeds),
    domains: stats && Array.isArray(stats.domains) ? stats.domains : [],
    // Gate final #4: the server's own short form ("~/Curator"); a temporary
    // folder is null and the line says "your knowledge folder", never a temp path.
    presence: presence && presence.ok === true ? presence : null,
    background: background && background.ok === true ? background : null,
    computers: computers && computers.ok === true ? computers : null,
    needsComputing: !!(needsSummary && needsSummary.computing === true),
    // v4.21.0: the map counts every project, not only the ones Home reads.
    projectCount: list.length,
    team, projects, sync, folder: config && typeof config.domainsPathShort === 'string' ? config.domainsPathShort : (config && 'domainsPathShort' in config ? '' : folderWord(config && config.domainsPath)), missing,
  };
}

/** GET /api/needs → its `rows` (`{ok, rows}`); none when it cannot be read. */
function needRowsOf(j) {
  return j && j.ok === true && Array.isArray(j.rows) ? j.rows.filter(Boolean) : [];
}

function modelOf(data) {
  const split = splitNeeds(data);
  const needs = split.active;
  const s = data.sync;
  const levels = levelsOf(data);
  const presence = HM.presenceModel(data.presence);
  return {
    pro: isPro(), loading: false, needs, levels, snoozed: HM.snoozedLine(split),
    presence,
    activity: HM.activityModel(data.presence),
    backupLink: HM.backupLinkModel(s),
    subline: thisComputerLineHtml(data.computers, 'hm', false),
    chip: HM.backupChip(s),
    cards: HM.homeCards({ ...data, snoozed: split.snoozed, left: (() => { try { return setupLeftNow(); } catch { return null; } })() }), sentence: levels.red.length ? HM.homeSentence({ ...data, needsCount: levels.badge, red: levels.red, quiet: true })
      // Presence unreadable: no map, so no Your backup box either; the backup time takes the sentence (said once).
      : (HM.aliveSentence(presence) || (presence ? HM.whereSentence(presence) : (HM.backupSentence(data.sync) || HM.whereSentence(presence)))),
    // v4.21.0: How your knowledge moves, from what Home already read (Setup's Connect items when read).
    map: homeMap(data, { harnessItems: (() => { try { const ov = setupOverview(); return ov ? harnessItems(ov) : null; } catch { return null; } })(),
      thisName: data.computers && data.computers.thisComputer ? data.computers.thisComputer.name : '' }),
    folder: data.folder, missing: data.missing, allRows,
  };
}

// ── v4.18.0 (contract §6, §8): Home ALIVE ─────────────────────────────────
// Every real event in GET /api/presence `events` plays ONCE per app session
// (its key is kept here); a repaint asked for while a token is in flight waits
// until it lands, so the morph never cuts it. Presence is re-read every 60 s (v4.22.0; 30 s before)
// while Home is the visible view, and never in the background.
const seenEvents = new Set();
let paintHeld = false;
export const PRESENCE_EVERY_MS = 60000;
let presenceTimer = null;

function mapEl() {
  const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  return root ? root.querySelector('.hm-presence .hm-pc-map:not(.hm-pc-wait)') : null;
}
function animate(token) {
  if (!homeCache || !isCurrentMount(token)) return;
  // v4.21.0: a backup that just ran lights its wire on the map ONCE (never with reduced motion).
  const root = document.getElementById('view-root');
  for (const ev of mapEvents(HM.presenceEvents(homeCache.presence))) {
    if (seenEvents.has(ev.key)) continue;
    seenEvents.add(ev.key);
    playMapEvent(root, ev.edge, prefersReducedMotion());
  }
  const m = HM.presenceModel(homeCache.presence);
  const plan = HM.motionPlan(m, { seen: seenEvents, reduced: prefersReducedMotion() });
  for (const step of plan) seenEvents.add(step.key);
  if (!plan.length) return;
  playMotion(mapEl(), plan).catch(() => {}).finally(() => {
    if (paintHeld && isCurrentMount(token)) { paintHeld = false; paint(token); }
  });
}
async function rereadPresence(token) {
  if (!homeCache || !isCurrentMount(token) || document.visibilityState !== 'visible') return;
  const p = await getJson('/api/presence').catch(() => null);
  if (!p || p.ok !== true || !homeCache || !isCurrentMount(token)) return;
  homeCache = { ...homeCache, presence: p };
  paintBadge(homeCache);
  paint(token);
  animate(token);
}
function startPresenceTick(token) {
  stopPresenceTick();
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  presenceTimer = setInterval(() => { rereadPresence(token).catch(() => {}); }, PRESENCE_EVERY_MS);
}
function stopPresenceTick() { if (presenceTimer) { clearInterval(presenceTimer); presenceTimer = null; } }
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (!myToken || !isCurrentMount(myToken) || !painted) return;
    if (document.visibilityState === 'visible') { startPresenceTick(myToken); rereadPresence(myToken).catch(() => {}); } else stopPresenceTick();
  });
}

function paint(token) {
  if (!isCurrentMount(token)) return;
  if (painted && motionBusy()) { paintHeld = true; return; }
  const m = homeCache ? modelOf(homeCache) : { pro: isPro(), loading: true, needs: [], cards: null };
  const html = homePageHtml(m);
  if (!painted) { setMain(html, token); painted = true; } else patchMain(html, token);
  bind(token);
  if (homeCache && m.levels) setHomeNeedsCount(m.levels.badge, m.levels.tone);
}

let cancelBg = null;   // the one waiting look-again (visibleTimeout: never asks while the window is hidden)
function stopBg() { if (cancelBg) { cancelBg(); cancelBg = null; } }
function lookAgain(token, ms, fn) {
  stopBg();
  cancelBg = visibleTimeout(() => { cancelBg = null; if (isCurrentMount(token)) fn(token).catch(() => {}); }, ms);
}
/** Fix round 1 (audit F3): NEWEST WINS on Home too — readHome took its status
 *  reading early and then waited on seven other reads; a reading that landed
 *  meanwhile (the rail's poll, a write or a run settling) is newer, and the
 *  store holds it. Home's copy is the store's whenever the store has one. */
function withNewestSync(data) {
  const ls = lastSyncStatus();
  return ls && ls.ok && ls.data && typeof ls.data.configured === 'boolean' ? { ...data, sync: ls.data } : data;
}

function refresh(token, o) {
  return readHome(o).then((data0) => {
    const data = withNewestSync(data0);
    homeCache = data;
    paintBadge(data);
    paint(token);
    animate(token);
    // C-7: while the background scan is reading (or has domains waiting),
    // Home looks again in 20 s, so "checking…" turns into the result.
    stopBg();
    const bg = data.background;
    // M5: the server is still checking the projects' setup; look again shortly.
    // v4.17.1 (E7): ask ONLY the needs answer while it computes (no git, no
    // other read); the whole of Home is read again once, when it is done.
    if (data.needsComputing === true && needsPolls < NEEDS_POLL_MAX && isCurrentMount(token)) {
      lookAgain(token, NEEDS_POLL_MS, waitNeeds);
    } else if (bg && (bg.running || (Number.isInteger(bg.waiting) && bg.waiting > 0)) && isCurrentMount(token)) {
      lookAgain(token, 20000, refresh);
    }
  });
}

/** How long a first boot waits for Home's reading before it draws the placeholder. */
export const HOME_WAIT_MS = 600;
/** v4.17.1 (E7): how often, and how many times, Home asks whether the needs check is done. */
export const NEEDS_POLL_MS = 4000;
export const NEEDS_POLL_MAX = 15;
async function waitNeeds(token) {
  needsPolls += 1;
  const j = await getJson('/api/memory/projects/needs-summary').catch(() => null);
  if (!isCurrentMount(token)) return;
  if (j && j.computing === true && needsPolls < NEEDS_POLL_MAX) {
    lookAgain(token, NEEDS_POLL_MS, waitNeeds);
    return;
  }
  await refresh(token);
}

function bind(token) {
  const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  if (!root) return;
  // v4.18.0: the wires are laid from the real boxes after every paint (a repaint clears the layer).
  try { drawWires(mapEl()); } catch { /* the picture stands without its wires */ }
  try { bindMap(root); } catch { /* the map stands without its wires */ }
  wireThisComputerLineIn(root, null, token);   // a new name is read by the one rule (shared/changed.js)
  root.querySelectorAll('[data-hm-act]').forEach((el) => {
    if (el.__hmBound) return;
    el.__hmBound = true;
    el.addEventListener('click', () => onAct(token, el));
    // A card row's name is a link drawn as text: Enter and Space press it (the map wires its own nodes).
    if (el.classList && el.classList.contains('hm-row-open')) {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    }
  });
}

function onAct(token, el) {
  const act = el.getAttribute('data-hm-act');
  switch (act) {
    case 'send': goToTeamBrain(el.getAttribute('data-hm-target') || '', { confirm: 'push' }); return;
    case 'review': requestDomain(el.getAttribute('data-hm-target') || ''); navigate('domains'); return;
    case 'open': requestProject(el.getAttribute('data-hm-domain') || '', el.getAttribute('data-hm-project') || ''); navigate('memory'); return;
    // v4.18.0 (contract §6): Review… opens the project's Tasks tab (id `now`), its Needs you in view, at the task.
    case 'tasks': requestProject(el.getAttribute('data-hm-domain') || '', el.getAttribute('data-hm-project') || '', { needs: true, tab: 'now', task: el.getAttribute('data-hm-task') || '',
      // v4.19.0: what a Team project's row names: the offered role of planning, or the change that is held back.
      plan: el.hasAttribute('data-hm-plan'), held: el.getAttribute('data-hm-held') || '' }); navigate('memory'); return;
    // C-14: the fix lives once, in Next session's needs home — it opens with that in view.
    case 'backup': navigate('sync'); return;
    // v4.13.0 (N-8): Not now · back in 3 days, and the snoozed drawer.
    case 'snooze': snoozeRow(token, el.getAttribute('data-hm-key') || '').catch(() => {}); return;
    case 'snoozed-show': openSnoozedDrawer(token); return;
    // §6-4: the ONE automatic-backup switch is in Backup › Connection.
    case 'auto-backup': requestBackupDrawer('auto'); navigate('sync'); return;
    // OQ-6 / E1 (fix round 2): Back up now starts the run in the shell (the
    // same runner the Backup page uses: its deletion question, its outcome)
    // and shows it on Backup, where it is said as it runs.
    case 'back-up-now':
      if (!currentSyncRun()) startSyncRun('sync').catch(() => {});
      navigate('sync');
      return;
    case 'place': {
      const b = el.getAttribute('data-hm-brain');
      navigate(b === 'you' ? 'domains' : b === 'team' ? 'shared' : 'memory');
      return;
    }
    // v4.21.0: the map's doors (one per node).
    case 'settings-folder': requestSettingsSection('folder'); navigate('settings'); return;
    case 'team-brain': goToTeamBrain(el.getAttribute('data-hm-target') || ''); return;
    case 'backup-connection': requestBackupDrawer('connection'); navigate('sync'); return;
    case 'show-presence': case 'show-people': {
      const root = document.getElementById('view-root');
      const id = el.getAttribute('data-hm-target');
      const at = root && ((id && root.querySelector('[data-pc-route="' + CSS.escape(id) + '"]')) || root.querySelector('.hm-presence'));
      if (at) { at.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); at.setAttribute('tabindex', '-1'); at.focus({ preventScroll: true }); }
      return;
    }
    case 'ask': navigate('chat'); return;
    case 'add': navigate('ingest'); return;
    case 'more': {
      const brain = el.getAttribute('data-hm-brain') || '';
      allRows.add(brain);
      paint(token);
      // Focus stays in the card: on the first row the press revealed.
      const next = document.querySelectorAll('.hm-card[data-brain="' + brain + '"] .hm-row-open')[3];
      if (next) next.focus();
      return;
    }
    case 'pro-on': setPro(true); return;
    case 'retry': refresh(token).catch((err) => reportAsyncMountFailure(token, err)); return;
    default: return;
  }
}

wireSetupDoors();
registerView('home', {
  // Home lists the three brains itself: no sidebar.
  noSidebar: true,
  onEnter(token) {
    myToken = token;
    painted = false; needsPolls = 0; allRows.clear();
    setSidebar('', token);
    // v4.17.1 final gates (e2e-home CLS 0.101): the placeholder cannot know the
    // picture's height (two computers and the backup link draw ~470 px where it
    // keeps 292), so on a first boot with nothing on screen yet Home waits a
    // moment for its reading and paints it whole; the placeholder appears only
    // when the reading is slow. A kept reading, or another view on screen, paints now.
    const empty = typeof document !== 'undefined' && !!document.getElementById('view-root') && !document.getElementById('view-root').firstElementChild;
    // v4.17.1 (item 5): nor before boot's model-update banner is decided (it sits above the view).
    if (!homeCache && empty) setTimeout(() => { retirementChecked(1500).then(() => { if (!painted && isCurrentMount(token)) paint(token); }); }, HOME_WAIT_MS);
    else paint(token);
    refresh(token).catch((err) => { painted = true; reportAsyncMountFailure(token, err); });
    startPresenceTick(token);
    return () => { painted = false; paintHeld = false; stopPresenceTick(); stopBg(); };
  },
});

// v4.12.1 (F1): a status reading someone else asked for (the rail's poll, a
// write settling, Back up now, the Backup page) repaints Home's chip and its
// "Your backup" line from the SAME reading the rail just drew.
function onHomeSyncStatus(r) {
  if (!r || r.origin === 'home' || !homeCache || !painted || !isCurrentMount(myToken)) return;
  if (!(r.ok && r.data)) return;
  homeCache = { ...homeCache, sync: r.data };
  // paint() sets the rail's count from the SAME split (snoozed needs left out).
  paint(myToken);
}
onSyncStatus(onHomeSyncStatus);

// The Setup release: a new Setup reading repaints the chip (one source).
// v4.17.0: a Setup section that becomes (not) ready is a Home row — and the rail's Home count — at once.
onSetupOverview(() => { if (homeCache) paintBadge(homeCache); if (homeCache && painted && isCurrentMount(myToken)) paint(myToken); });

if (typeof onProChange === 'function') {
  onProChange(() => { if (isCurrentMount(myToken) && painted) paint(myToken); });
}

// v4.17.0 review M2: a completed Setup step (`curator:setup-changed`, contract
// §3.8 "every page re-reads on it") re-reads Home — its rows and the rail's
// Home count — whether Home is on screen or not. ONE listener, the same read.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  for (const said of [SETUP_CHANGED, CHANGED]) document.addEventListener(said, () => { onSetupChanged().catch(() => {}); });
}
export async function onSetupChanged() {
  if (myToken && isCurrentMount(myToken)) { needsPolls = 0; await refresh(myToken, { changed: true }); return; }
  const data = withNewestSync(await readHome({ changed: true }));
  homeCache = data;
  paintBadge(data);
}

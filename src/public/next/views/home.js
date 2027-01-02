// views/home.js — HOME, the rail's first place (B-18; v4.23.0, the owner's pictures 1 and 2):
// what needs me, ask my brain, carry on where I was.
//
// It GATHERS and DRAWS; it decides nothing. The needs and their words are
// views/home/model.js's, the markup views/home/page.js's, "Carry on"
// views/home/carry.js's and the ask box's price views/home/ask-box.js's. Every
// read is a LOCAL one the app already answers — nothing new over the network,
// no git and no timer beyond the presence reading (PRESENCE_EVERY_MS):
//   GET /api/domains/stats, /api/sharedbrain/list, /api/memory and each
//   project's kept setup reading (the needs of the three brains);
//   GET /api/presence, /api/needs, /api/memory/projects/needs-summary;
//   GET /api/sync/status through the ONE store (shared/sync-status.js);
//   Default only: GET /api/config/api-keys (the ask box's price), and for
//   "Carry on" /api/chat, the conversations it names, the last project's
//   /tasks and /api/ingest/recent. These are read when Home opens and after a
//   change, never by the look-agains of a background check.
// They run in parallel. A revisit draws the last reading at once (cache
// first) and revalidates; every repaint after the first is a morph
// (patchMain). The rail's "◆ N" on Home is set from the same count.
//
// Pro is another page (views/home/work/page.js): this file gives it the needs
// as markup, this same reading (its two pictures are drawn from it: views/home/pictures/)
// and the presses, and reads nothing for it that only Default shows.

import {
  registerView, setMain, patchMain, setSidebar, isCurrentMount, navigate,
  requestDomain, requestDomainFold, ADD_SOURCES_FOLD, HEALTH_FOLD, requestChatScope, requestSettingsSection, setHomeNeedsCount, reportAsyncMountFailure,
} from '../app.js';
import { isPro, onProChange, proSaved } from '../shared/pro.js';
import * as HM from './home/model.js';
import { homePageHtml, askBarHtml, workHostHtml } from './home/page.js';
import { needsNearHtml, nearOf, syncNearUi, backUpInSight } from './home/needs-near.js';
import { carryCards, lastProject, newestAdded } from './home/carry.js';
import { ASK_KEYS, askButton, askDomain, keyedProviders } from './home/ask-box.js';
import { goToTeamBrain } from './shared.js';
import { startSyncRun, currentSyncRun, onSyncRunChange, lastSyncOutcome } from '../shared/sync-run.js';
import { requestBackupDrawer } from './sync.js';
import { readSyncStatus, onSyncStatus, lastSyncStatus } from '../shared/sync-status.js';
import { requestProject, requestStart, loadComputers } from './memory.js';
import { keptReadingNeeds, whoResumes, harnessState } from './projects/model.js';
import { renderAnswer } from '../shared/answer.js';
import { writeClipboard, markCopied, repaintCopied } from '../shared/copy.js';
import { backWords } from '../shared/pass-words.js';
import { showToast } from '../shared/toast.js';
import { homeBackupState, backupFoot } from './home/backup-state.js';
import { waitForQuestion } from '../shared/empty-ask.js';
import { firstShows, mountFirst } from './home/first/wire.js';
import { renderListboxHtml, mountListbox, isListboxOpen, closeAllListboxes } from '../shared/listbox.js';
import { onSetupOverview, setupOverview, setupLeftNow, setupTold, refreshSetup, SETUP_CHANGED } from './setup/wire.js';
import { harnessItems } from './setup/left.js';
import { CHANGED } from '../shared/changed.js';
import { keptStarts, markSeen, readStarts } from './start/client.js';
import { retirementChecked } from '../shared/model-retirement.js';
import { readAskModel } from '../shared/ask-model.js';
import { isTold, keep } from '../shared/model-notice.js';
import { withDatedPrices } from '../shared/answer-price.js';
import * as SNOOZE_RULE from '../shared/needs-snooze-rule.js';
import { putAwayItems, readPutAway, bringBack, PUT_AWAY } from '../shared/put-away.js';
import { visibleTimeout } from '../shared/while-visible.js';
import { createStillOrder } from '../shared/still-order.js';
// v4.17.0 (A8): every Fix in Setup on Home is a door (views/projects/doors.js), opened by ONE listener.
import { wireSetupDoors, openSetupAt } from './projects/door-wire.js';
import { pullCheckPath, openTaskPr } from './projects/tasks-wire.js';
import { createPullAsker } from './home/pull-asker.js';

/** Home's three levels, and what is put off: one answer with Setup's head, the rail and the widget (brain/glance.js). */
function levelsOf(data, split = isPro()) {
  let left = null;
  try { left = setupLeftNow(); } catch { left = null; }
  // v4.17.0 (s05b): the Setup overview's not-ready required sections are Home rows too (one source: wire.js).
  const hereName = data && data.computers && data.computers.thisComputer ? data.computers.thisComputer.name : '';
  const needs = HM.homeNeeds({ ...data, split, modelNeeds: (data.modelNeeds || []).filter((r) => r.kind !== 'rise' || !isTold(r)), setup: setupOverview(), hereName });
  return HM.homeLevels(needs, left, { rule: SNOOZE_RULE, items: putAwayItems(), now: Date.now() });
}
/** A matter that is over takes its Not now along, so that the same thing next time is a new row. Only after a whole reading. */
function forgetOver(data) {
  let left = null;
  try { left = setupLeftNow(); } catch { left = null; }
  const sure = !!left && left.known && !data.missing.length && !(data.needsComputing === true);
  const over = HM.overKeys(levelsOf(data), putAwayItems(), sure, levelsOf(data, !isPro()));
  if (over.length) bringBack(over).catch(() => {});
}
/** The rail's Home badge: red + amber, in the worst level's colour. */
function paintBadge(data) {
  const lv = levelsOf(data);
  setHomeNeedsCount(lv.badge, lv.tone);
  return lv;
}

/** Pro was switched before Home was read: the rail's number is the server's (app.js homeNumberAtStart), for the level it has saved. */
function railNumberAnew() {
  Promise.resolve().then(proSaved).then(() => getJson('/api/glance')).then((j) => { if (j && j.ok === true && !homeCache) setHomeNeedsCount(j.badge, j.tone); }).catch(() => {});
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

/** The last reading, kept across mounts (memory only). */
let homeCache = null;
let myToken = 0;
let painted = false;
let needsPolls = 0;
let owedLook = false;       // something happened before Home's first reading ended: one look right after it
let enteredAt;              // when Home was opened: what came since is news to its pictures (live-marks.js)

/** How many projects Home reads a kept reading for (the newest saves). */
export const HOME_PROJECT_CAP = 60;

const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(Object.assign(new Error('HTTP ' + r.status), { status: r.status }))));

/** An answer without its list is no answer: it is a reading that failed. */
const holds = (list) => (j) => (j && j.ok !== false && Array.isArray(j[list]) ? j : Promise.reject(new Error('no ' + list)));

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

const askQuery = () => { const m = readAskModel(); return m ? '?ask=' + encodeURIComponent(m.provider + '|' + m.id) : ''; };
/** Read everything Home shows, in parallel. Never throws: a part that could
 *  not be read is named in `missing`, and what the last reading knew of it stands (HM.keepKnown). */
export async function readHome({ changed = false, carry = !showsWork() } = {}) {
  const missing = []; const no = HM.readNo(); let rowsMark = '';
  const statsRead = getJson('/api/domains/stats').then(holds('domains')).catch(() => { missing.push('you'); return null; });
  const memoryRead = getJson('/api/memory').then(holds('projects')).catch(() => { missing.push('agents'); return null; });
  // Default's own part; without `carry` the last answer stands (kept beside the reading).
  const defaultRead = carry ? readDefaultPart(statsRead, memoryRead) : null;
  // v4.12.0: who is at work (GET /api/presence), the computers' names
  // (GET /api/computers) and the background Health scan (C-7) — each local,
  // each optional: a server without them draws Home as before.
  const [stats, team, memory, sync, config, presence, background, computers, needsSummary, taskNeeds, modelNeeds] = await Promise.all([
    statsRead,
    getJson('/api/sharedbrain/list').then((d) => (d.enabled === false ? d : holds('connections')(d))).then((d) => ({ enabled: d.enabled !== false, connections: Array.isArray(d.connections) ? d.connections : [] }))
      .catch(() => { missing.push('team'); return null; }),
    memoryRead,
    // v4.12.1 (F1): the ONE status reading (it repaints the rail too).
    readSyncStatus({ origin: 'home' }).then((r) => { const s = r && r.ok && r.data && typeof r.data.configured === 'boolean' && !r.data.error ? r.data : null; if (!s || s.needsUnknown === true) missing.push('backup'); return s; }).catch(() => { missing.push('backup'); return null; }),
    getJson('/api/config').catch(() => null),
    getJson('/api/presence').catch(() => null).then((p) => { if (!HM.presenceRead(p)) missing.push('presence'); return p; }),
    getJson('/api/health/background').catch(() => null),
    loadComputers(changed).catch(() => null),   // kept by the page: asked again when something changed here
    // M5: the server's background setup check per project (optional: a server without it → null).
    getJson('/api/memory/projects/needs-summary').then(holds('projects')).catch(() => null),
    // v4.18.0 (contract §6, A1): the ONE needs route — orchestrated projects' ◆ task rows.
    getJson('/api/needs').then(holds('rows')).then((j) => { rowsMark = j.mark || ''; return j.rows.filter(Boolean); }).catch(() => { missing.push('tasks'); return []; }),
    // v4.24.0: a model in use that is gone or gets dearer. Ask's own pick lives in this browser.
    getJson('/api/models/needs' + askQuery()).then(holds('rows')).then((j) => j.rows.filter(Boolean)).catch(() => { missing.push('models'); return []; }),
    readPutAway(), readStarts().then((r) => { if (!r.ok) missing.push('tasks'); }),
    // v4.26.1: "exists twice" ends when somebody removes a folder, and nothing tells that: a Home that shows it reads Setup again.
    setupReading(SETUP_WAIT_MS).then(() => { let twice = false; try { twice = (setupLeftNow().items || []).some((i) => i.group === 'copy'); } catch { twice = false; } return twice ? refreshSetup({ quiet: true }).catch(() => {}) : null; }),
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
    // The needs check of all projects, or this one's own reading, did not answer (a refusal of the name is an answer).
    let unread = !needsSummary || needsSummary.ok === false;
    try {
      const last = await getJson('/api/setup/projects/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project) + '/last');
      reading = last && last.ok && last.reading ? last.reading : null;
      keptAt = reading && typeof last.keptAt === 'string' ? last.keptAt : null;
    } catch (err) { reading = null; if (!err || !(err.status < 500)) unread = true; }
    if (unread && !missing.includes('agents')) missing.push('agents');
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
    return { ...HM.mergeNeedsSummary({ domain: p.domain, project: p.project, writtenAt: p.writtenAt || null, lastWriteAt: p.lastWriteAt || null, needs, needRows, resumes, keptAt, inUse, savedAnywhere },
      summaryList.find((e) => e && e.domain === p.domain && (e.slug === p.project || e.project === p.project))), unread };
  }));
  // What a look read later than this reading began stands: this one is older, however late it ends.
  return HM.keepKnown(HM.keepNewer({
    // v4.18.0 (contract §6, A1): GET /api/needs `rows` of kind "tasks" (one per orchestrated project).
    // v4.19.0: and the rows a Team project adds, as the server words them (the model draws each kind).
    taskNeeds,
    modelNeeds,
    starts: keptStarts(),
    domains: stats && Array.isArray(stats.domains) ? stats.domains : [],
    // Gate final #4: the server's own short form ("~/Curator"); a temporary
    // folder is null and the line says "your knowledge folder", never a temp path.
    presence: presence && presence.ok === true ? presence : null,
    background: background && background.ok === true ? background : null,
    computers: computers && computers.ok === true ? computers : null,
    needsComputing: !!(needsSummary && needsSummary.computing === true),
    projectCount: memory ? list.length : (homeCache && homeCache.projectCount) || 0,   // all of them, not only the ones read above
    own: defaultRead ? await defaultRead : (homeCache && homeCache.own) || null,
    team, projects: memory ? projects : null, sync, folder: config && typeof config.domainsPathShort === 'string' ? config.domainsPathShort : (config && 'domainsPathShort' in config ? '' : folderWord(config && config.domainsPath)), missing, rowsMark,
  }, homeCache, no), homeCache);
}

/** How many pages the conversation's last answer quotes: Ask's own numbering. null = not known. */
function citesOf(conversation) {
  const list = conversation && Array.isArray(conversation.messages) ? conversation.messages : [];
  const m = list.length ? list.slice().reverse().find((x) => x && x.role === 'assistant' && typeof x.content === 'string' && x.content) : null;
  if (!m) return null;
  const list1 = (v) => (Array.isArray(v) ? v : undefined);
  try {
    // The same reading views/chat.js draws its Sources from, so the numbers here are the numbers there.
    return renderAnswer(m.content, { titles: m.citationTitles && typeof m.citationTitles === 'object' ? m.citationTitles : null, citations: list1(m.citations) || [],
      pages: list1(m.citedPages) || list1(m.citedPagesNow), read: list1(m.readPaths), via: m.citedVia && typeof m.citedVia === 'object' ? m.citedVia : undefined }).sources.length;
  } catch { return null; }
}

/** How many domains with an addition on the same newest day are asked for their last source. */
const ADDED_SAME_DAY = 3;
/** What only Default Home shows: { keys, conversations, cites, tasks, added }. A part that cannot be read is left out. */
async function readDefaultPart(statsRead, memoryRead) {
  const e = encodeURIComponent;
  const none = () => null;
  const talks = getJson('/api/chat?limit=2').then((d) => (Array.isArray(d.conversations) ? d.conversations : []), () => []);
  const [keys, conversations, cites, tasks, added] = await Promise.all([
    getJson('/api/config/api-keys').then(withDatedPrices).catch(none),
    talks,
    talks.then((l) => Promise.all(l.map((c) => getJson('/api/chat/' + e(c.domain) + '/' + e(c.id)).then((d) => [c.id, citesOf(d)], none)))).then((l) => Object.fromEntries(l.filter(Boolean))),
    memoryRead.then((m) => { const p = lastProject(m && m.projects); return p ? getJson('/api/memory/' + e(p.domain) + '/' + e(p.project) + '/tasks').catch(none) : null; }),
    statsRead.then((d) => {
      const list = HM.yourDomains(d && d.domains).filter((x) => x.lastIngestDate);
      const day = (x) => String(x.lastIngestDate).slice(0, 10);
      return Promise.all(list.filter((x) => day(x) === day(list[0])).slice(0, ADDED_SAME_DAY)
        .map((x) => getJson('/api/ingest/recent?domain=' + e(x.slug)).then((r) => ({ domain: x.slug, row: (r.recent || [])[0] }), none)));
    }).then(newestAdded),
  ]);
  return { keys, conversations, cites, tasks, added };
}

/** What both pages show: the needs, what was not checked or not read, what is snoozed, and the backup's word. */
function needsOf(data) {
  let left = null;
  try { left = setupLeftNow(); } catch { left = null; }
  // Setup's first reading: under way, or told and empty (it could not be read).
  const noSetup = !left || !left.known;
  const levels = levelsOf(data);
  return { loading: false, levels, put: levels.put,
    unchecked: { ...HM.uncheckedSources({ ...data, left }), setup: noSetup }, missing: noSetup && setupTold() ? data.missing.concat('setup') : data.missing, known: noSetup ? data.known.filter((part) => part !== 'setup') : data.known,
    presence: HM.presenceModel(data.presence), note: HM.footNote(data.sync, HM.yourDomains(data.domains).length > 0), folder: data.folder };
}

function modelOf(data) {
  const m = needsOf(data);
  const brain = HM.yourDomains(data.domains);
  const o = data.own || {};
  const now = Date.now();
  const who = HM.backupPlace(data.presence, now);
  const missingBackup = Array.isArray(data.missing) && data.missing.includes('backup');
  const putAway = Array.isArray(m.put) ? m.put.map((x) => (x.putItem || HM.snoozeItemOf(x)).key) : [];
  const backup = homeBackupState({
    sync: data.sync,
    missing: missingBackup,
    who,
    cloud: data.presence && data.presence.cloud,
    live: currentSyncRun() ? { going: true } : null,
    outcome: lastSyncOutcome(),
    putAway,
    now,
  });
  return { ...m, note: backupFoot(backup, m.note), sentence: HM.homeLine(m.levels, m.presence, { cloud: HM.cloudAtWork(data.presence, now) }), ask: askModel(data, brain),
    carry: carryCards({ ...o, projects: data.projects, domains: data.domains, presence: m.presence }),
    hello: !data.missing.includes('you') && !brain.some((d) => d.pageCount > 0),
    first: firstShows(!data.missing.includes('you') && !brain.some((d) => d.pageCount > 0)) };
}

// ── The ask box ───────────────────────────────────────────────────────────
// The words typed stay across repaints (its section is `data-morph-owned`) and across a visit to
// another page (`draft`). Ask and Add a source go to the domain it shows.
let draft = '';
let pickedDomain = '';
const remembered = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

function askModel(data, brain = HM.yourDomains(data.domains)) {
  const keys = data.own && data.own.keys;
  // Without a key or a domain nothing can be asked: Setup's own row above says what is missing.
  if (!keys || !keyedProviders(keys).length || !brain.length) return null;
  const d = askDomain(brain, pickedDomain, remembered(ASK_KEYS.domain));
  return { draft, slug: d.slug, slot: d.identitySlot, name: d.displayName || d.slug, pages: d.pageCount, picker: brain.length > 1 ? renderListboxHtml(pickerCfg(brain, d.slug)) : '',
    // The model Ask is set to is gone: Ask waits for a choice, so no other model's price stands on the press.
    button: (data.modelNeeds || []).some((r) => r.kind === 'gone' && (r.job === 'ask' || r.both)) ? { label: 'Ask' } : askButton(keys, { provider: remembered(ASK_KEYS.provider), model: remembered(ASK_KEYS.model) }, d) };
}
/** The domain Pro's Map opens: the one Ask opens in. The map needs no key. */
function mapDomain() {
  const d = homeCache ? askDomain(HM.yourDomains(homeCache.domains), pickedDomain, remembered(ASK_KEYS.domain)) : null;
  return d ? { slug: d.slug, pages: d.pageCount } : null;
}
function pickerCfg(brain, slug) {
  return { id: 'hm-ask-domain', ariaLabel: 'Domain to ask', value: slug, options: brain.map((d) => ({ value: d.slug, label: d.displayName || d.slug })),
    onChange: (v) => { pickedDomain = v; syncAskBar(true); const t = document.getElementById('hm-ask-domain'); if (t) t.focus(); } };
}
let askPrice = null; // the price on the Ask button as drawn: Ask sends only at this price
let askShown = '';   // the lower line as drawn, so it is drawn again only when it changed
function syncAskBar(force) {
  const box = document.getElementById('hm-askbox');
  const bar = document.getElementById('hm-ask-bar');
  const a = box && homeCache ? askModel(homeCache) : null;
  if (!a || (!force && isListboxOpen())) return;
  const html = askBarHtml(a);
  if (!box.__hmAsk) {
    box.__hmAsk = true;
    askShown = html; askPrice = a.button.paid || null;
    const text = document.getElementById('hm-ask-text');
    text.addEventListener('input', () => { draft = text.value; });
    text.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); document.getElementById('hm-ask').click(); } });
  } else if (html !== askShown) {
    const at = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.id : '';
    askShown = html; askPrice = a.button.paid || null;
    bar.innerHTML = html;
    if (at) { const el = document.getElementById(at); if (el) el.focus({ preventScroll: true }); }
  }
  mountListbox(pickerCfg(HM.yourDomains(homeCache.domains), a.slug));
}
/** Ask: the question starts a new conversation on Ask, in the domain the box shows. Empty: the box itself. */
function askNow() {
  const text = document.getElementById('hm-ask-text');
  const a = homeCache ? askModel(homeCache) : null;
  if (!text || !a) { navigate('chat'); return; }
  const q = text.value.trim();
  if (!q) { waitForQuestion(text); return; }
  draft = '';
  requestChatScope(a.slug, { ask: q, price: askPrice });
  navigate('chat');
}
function addSource() {
  const a = homeCache ? askModel(homeCache) : null;
  if (!a) { navigate('ingest'); return; }
  requestDomain(a.slug); requestDomainFold(ADD_SOURCES_FOLD); navigate('domains');
}

// Presence (who is at work, and whether the computers are still kept in step) is read again every
// 60 s while Home is the visible view, and never in the background.
export const PRESENCE_EVERY_MS = 60000;
let presenceTimer = null;
async function rereadPresence(token) {
  if (!homeCache) owedLook = true;
  if (!homeCache || !isCurrentMount(token) || document.visibilityState !== 'visible') return;
  // v4.26.0: start lists too, so a list sent while Home stands open shows without leaving Home.
  const no = HM.readNo();
  const [p, sr] = await Promise.all([getJson('/api/presence').catch(() => null), readStarts()]);
  // v4.24.0: a save (made here or come in) may hold an agent's question: then what waits for the person is read again too, or
  // Home stayed silent while All projects and the project said "waits for your answer". Nothing saved: not asked.
  const saved = !!(p && p.ok === true && homeCache && HM.savesMark(p) !== HM.savesMark(homeCache.presence));
  // v4.26.0: and Backup's state, or its card said "All backed up" for up to a minute beside a handoff that waits (the rail hears it too).
  if (saved && showsWork()) readSyncStatus({ origin: 'saved' }).catch(() => {});
  // v4.27.0: an agent's small report (a cloud task asks, or is answered) is no save, and makes or ends a row all the same. Only the rows are asked for.
  const reported = !!(p && p.ok === true && homeCache && HM.reportsMark(p) !== HM.reportsMark(homeCache.presence));
  let rowsNo = 0;
  const j = saved || reported || HM.rowsBehind(p, homeCache)
    ? await ((rowsNo = HM.readNo()), getJson('/api/needs')).then((x) => (Array.isArray(x.rows) ? x : null)).catch(() => null) : null;
  if (!homeCache || !isCurrentMount(token)) return;
  // A reading that began later than this one and ended first stands.
  const rows = j && !(homeCache.rowsNo > rowsNo) ? j.rows.filter(Boolean) : null; const older = homeCache.presenceNo > no;
  const missing = homeCache.missing.filter((part) => (part !== 'presence' || older) && !(rows && part === 'tasks')).concat(older || HM.presenceRead(p) ? [] : ['presence']);
  homeCache = HM.keepKnown({ ...homeCache, ...(older ? {} : { presence: p && p.ok === true ? p : null, presenceNo: no }), ...(rows ? { taskNeeds: rows, rowsNo, rowsMark: j.mark || '' } : {}), ...(sr && sr.ok ? { starts: keptStarts() } : {}), missing }, homeCache);
  paintBadge(homeCache);
  paint(token, 'idle');
}
function startPresenceTick(token) {
  stopPresenceTick();
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  presenceTimer = setInterval(() => { rereadPresence(token).catch(() => {}); }, PRESENCE_EVERY_MS);
}
function stopPresenceTick() { if (presenceTimer) { clearInterval(presenceTimer); presenceTimer = null; } }
// Pro only: ask GitHub once per opening and once per coming back to the window for projects with a merge PR or cloud work.
const pulls = createPullAsker({
  ask: (domain, project) => fetch(pullCheckPath(domain, project), { method: 'POST', headers: { Accept: 'application/json' } }).then((r) => r.json()),
  readRows: () => { const rowsNo = HM.readNo(); return getJson('/api/needs').then((j) => { if (!Array.isArray(j.rows)) return null; pullsRead = { rowsNo, rowsMark: j.mark || '' }; return j.rows.filter(Boolean); }).catch(() => null); },
  rowsNow: () => (homeCache && Array.isArray(homeCache.taskNeeds) ? homeCache.taskNeeds : null),
  canAsk: () => Boolean(showsWork() && myToken && isCurrentMount(myToken) && homeCache && (typeof document === 'undefined' || document.visibilityState !== 'hidden')),
  onRows: async (rows) => {
    // The box "In the cloud" is read again with the rows, and both are drawn at once: they say the same thing.
    const read = pullsRead; const presenceNo = HM.readNo();
    const p = await getJson('/api/presence').catch(() => null);
    if (!homeCache || !myToken || !isCurrentMount(myToken)) return;
    const mine = !(homeCache.rowsNo > read.rowsNo);
    const missing = homeCache.missing.filter((part) => part !== 'tasks');
    homeCache = HM.keepKnown({ ...homeCache, ...(mine ? { taskNeeds: rows, ...read } : {}), ...(p && p.ok === true && !(homeCache.presenceNo > presenceNo) ? { presence: p, presenceNo } : {}), missing }, homeCache);
    paintBadge(homeCache);
    paint(myToken, pullsPressed ? undefined : 'idle');
  },
});
let pullsRead = { rowsNo: 0, rowsMark: '' };   // which reading the rows after GitHub's answer are
let pullsPressed = false;   // Check again was pressed: what GitHub answers now is the answer to that press

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (!myToken || !isCurrentMount(myToken) || !painted) return;
    if (document.visibilityState === 'visible') { pulls.again(); startPresenceTick(myToken); rereadPresence(myToken).catch(() => {}); pulls.look().catch(() => {}); } else stopPresenceTick();
  });
}

// ── Pro's page ────────────────────────────────────────────────────────────
// views/home/work/page.js draws the whole of it into the host; it is loaded the first time Pro's
// Home opens. A copy without it, or one that cannot be loaded, shows Default Home.
let workPage = null;
let workMissing = false;
let workOn = false;
function loadWork(token) {
  import('./home/work/page.js').then((m) => { workPage = m; }, (err) => { workMissing = true; console.error('[next] Pro Home could not be loaded', err); })
    .then(() => { if (!isCurrentMount(token) || !isPro()) return; if (workMissing) refresh(token).catch((err) => reportAsyncMountFailure(token, err)); else paint(token); });
}
function leaveWork() {
  if (!workOn) return;
  resetNearUi();
  if (workPage && typeof workPage.disposeWork === 'function') { try { workPage.disposeWork(); } catch (err) { console.error('[next] Pro Home did not close cleanly', err); } }
  workOn = false;
}
const showsWork = () => isPro() && !workMissing;
/** ctx.go(act, target) of Pro's page: the same places Home's own presses go to. */
function goFromWork(act, target) {
  const t = target || {};
  if (act === 'ask') navigate('chat');
  else if (act === 'add') navigate('ingest');
  else if (act === 'open') openProject(t);
  else if (act === 'last') { requestProject(t.domain, t.project, { panel: act, day: t.day, ...(t.stream && t.machine ? { stream: t.stream, machine: t.machine, at: t.at || '' } : {}) }); navigate('memory'); }
  // Agents' brain without a project asked for is All projects (Pro).
  else if (act === 'all') navigate('memory');
}
function openProject(t) { requestProject(t.domain || '', t.project || '', t.task ? { task: t.task } : undefined); navigate('memory'); }

/** Setup's rows of agents on this computer, null until it has answered. */
function setupsAgents() { const ov = setupOverview(); return ov ? harnessItems(ov) : null; }

const nearUi = { more: false, key: '', inPut: false };
function resetNearUi() { nearUi.more = false; nearUi.key = ''; nearUi.inPut = false; }

/** The order of Needs you: an answer that only landed (GitHub's, a server's, the clock's) moves no row while somebody is about to press one. */
const needsOrder = createStillOrder({ area: '.hn-card' });
/** `why` 'idle': nobody pressed for this drawing. The number in the rail is said at once (paintBadge), the rows follow. */
function paint(token, why) {
  if (!isCurrentMount(token)) return;
  const work = showsWork();
  const m = !homeCache ? { loading: true } : work ? needsOf(homeCache) : modelOf(homeCache);
  if (m.levels) {
    const { near, rest } = nearOf(m.levels, !work);   // as they are drawn, top to bottom
    const rows = near.concat(rest).map((x) => x.key).join('\n');
    const stand = needsOrder.held();
    const starts = (a, b) => !b || (a + '\n').startsWith(b + '\n');
    // Nothing stood there, or a row came under the last one, or only the last ones are over: none moves, so none waits.
    if (why === 'idle' && painted && stand && !starts(rows, stand) && !starts(stand, rows)) { if (needsOrder.take(rows, rows, () => paint(token, 'idle')) !== rows) return; }
    else { needsOrder.begin(); needsOrder.take(rows, rows); }
  }
  if (!work) leaveWork();
  if (!work && m && m.levels) syncNearUi(nearUi, m.levels, true);
  const html = work ? workHostHtml() : homePageHtml(m, nearUi);
  if (!painted) { setMain(html, token); painted = true; } else patchMain(html, token);
  if (work) {
    if (!workPage) loadWork(token);
    else {
      syncNearUi(nearUi, m && m.levels);
      workOn = true;
      workPage.renderWork(document.getElementById('hm-work'), {
        needsHtml: needsNearHtml(m, nearUi, { presence: m.presence, askerOf: HM.askerOf, fmtDay: HM.fmtBackDay }),
        backUpNear: backUpInSight(m && m.levels, nearUi),
        go: goFromWork, home: homeCache, map: mapDomain(), harnessItems: setupsAgents(), look: () => rereadPresence(token), begun: enteredAt,
        putAway: m && Array.isArray(m.put) ? m.put.map((x) => (x.putItem || HM.snoozeItemOf(x)).key) : [],
      });
    }
  }
  bind();
  if (m.first) mountFirst({ domains: HM.yourDomains(homeCache.domains), askable: !!m.ask, keys: homeCache.own && homeCache.own.keys });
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
  if (!ls) return data;
  if (ls.ok && ls.data && typeof ls.data.configured === 'boolean' && !ls.data.error) return withSync(data, ls.data);
  if (ls.data && ls.data.error) {
    const missing = Array.isArray(data.missing) && data.missing.includes('backup') ? data.missing : (Array.isArray(data.missing) ? data.missing : []).concat('backup');
    return HM.keepKnown({ ...data, sync: null, missing }, data);
  }
  return data;
}
/** A status reading that landed is Backup's part read (or, without its needs, still not). */
function withSync(data, sync) {
  const missing = data.missing.filter((part) => part !== 'backup').concat(sync.needsUnknown === true ? ['backup'] : []);
  return HM.keepKnown({ ...data, sync, missing }, data);
}

/**
 * How many saves wait at Claude & ChatGPT: the person's own server is asked once when Home opens and at Check again, AFTER Home is
 * drawn (it can be silent for seconds), never from a timer, and only where it is set up. A reading that began before the
 * answer has the older rows, so the answer goes over it (withAsked), or "7 wait" would vanish again.
 */
let asked = { at: -1, row: null, unknown: false };
let askSeq = 0, syncDone = 0, syncActive = !!currentSyncRun();
// Each ask is numbered at its start; a newer ask or a backup ending since drops the late answer (a backup repeats once).
onSyncRunChange(() => {
  const on = !!currentSyncRun();
  if (syncActive && !on) { syncDone += 1; asked = { at: -1, row: null, unknown: false }; }
  syncActive = on;
  if (homeCache && painted && isCurrentMount(myToken) && !showsWork()) paint(myToken);
});
const inCloud = (data) => !!(data && data.presence && data.presence.cloud && data.presence.cloud.setUp === true);
async function askCloud(token, retried = false, pressed = false) {
  if (!inCloud(homeCache) || !isCurrentMount(token)) return;
  const id = ++askSeq, b = syncDone;
  const j = await getJson('/api/needs?ask=1').catch(() => null);
  if (id !== askSeq || !isCurrentMount(token) || !inCloud(homeCache)) return;
  if (b !== syncDone) return retried ? undefined : askCloud(token, true, pressed);
  if (!j || j.ok !== true || (j.same === true && !asked.unknown)) return;   // Home has that number already
  asked = { at: j.same === true ? -1 : Date.now(), row: j.row || null, unknown: j.waiting === 'unknown' };
  homeCache = withAsked(homeCache, 0);
  paintBadge(homeCache); paint(token, pressed ? undefined : 'idle');
}
const withAsked = (data, began) => HM.keepKnown({ ...data, ...(asked.at >= began ? { taskNeeds: [asked.row, ...data.taskNeeds.filter((r) => r.key !== 'cloud:waits')].filter(Boolean) } : {}),
  missing: data.missing.filter((part) => part !== 'cloud').concat(asked.unknown && inCloud(data) ? ['cloud'] : []) }, data);

function refresh(token, o) {
  const began = Date.now();
  return readHome(o).then((d) => withAsked(d, began)).then((data0) => {
    const data = withNewestSync(data0);
    homeCache = data;
    paintBadge(data);
    paint(token, o && o.why);
    forgetOver(data);
    if (owedLook) { owedLook = false; rereadPresence(token).catch(() => {}); }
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
      lookAgain(token, 20000, again);
    }
  });
}

/** Home read again only because a background check ran: "Carry on" and the price stand as read. */
const again = (token) => refresh(token, { carry: false, why: 'idle' });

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
  await again(token);
}

/** Every press of Home, by ONE listener on the shell's stable #view-root: a row that is drawn again (also by
 *  Pro's page, which holds these needs at its side) needs no wiring of its own. */
function bind() {
  const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  if (!root) return;
  repaintCopied(root);   // a press that copied keeps its “Copied ✓” when the page is drawn again
  if (!showsWork()) syncAskBar(false);
  if (root.__hmPresses) return;
  root.__hmPresses = true;
  root.addEventListener('click', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-hm-act]') : null;
    if (el && isCurrentMount(myToken)) onAct(myToken, el);
  });
}

/** From the one picture to the other: "Who is working where", or one team's part of it. */
function showWho(route) {
  const root = document.getElementById('view-root');
  const at = (route && root.querySelector('[data-pc-route="' + CSS.escape(route) + '"]')) || root.querySelector('.hm-presence');
  if (!at) return;
  at.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  at.setAttribute('tabindex', '-1');
  at.focus({ preventScroll: true });
}

function onAct(token, el) {
  const act = el.getAttribute('data-hm-act');
  switch (act) {
    case 'send': goToTeamBrain(el.getAttribute('data-hm-target') || '', { confirm: 'push' }); return;
    case 'review': requestDomain(el.getAttribute('data-hm-target') || ''); requestDomainFold(HEALTH_FOLD); navigate('domains'); return;
    case 'open': openProject({ domain: el.getAttribute('data-hm-domain'), project: el.getAttribute('data-hm-project'), task: el.getAttribute('data-hm-task') }); return;
    // v4.18.0 (contract §6): Review… opens the project's Tasks tab (id `now`), its Needs you in view, at the task.
    case 'tasks': requestProject(el.getAttribute('data-hm-domain') || '', el.getAttribute('data-hm-project') || '', { needs: true, tab: 'now', task: el.getAttribute('data-hm-task') || '',
      // v4.19.0: what a Team project's row names: the offered role of planning, or the change that is held back.
      plan: el.hasAttribute('data-hm-plan'), held: el.getAttribute('data-hm-held') || '' }); navigate('memory'); return;
    case 'asks': {
      const domain = el.getAttribute('data-hm-domain') || '';
      const project = el.getAttribute('data-hm-project') || '';
      const task = el.getAttribute('data-hm-task') || '';
      const href = el.getAttribute('data-hm-href') || '';
      openTaskPr(href, domain && project && task ? { domain, project, task, asks: true } : null, () => {
        const rowsNo = HM.readNo();
        getJson('/api/needs').then((j) => {
          if (!Array.isArray(j.rows) || !homeCache || !myToken || !isCurrentMount(myToken) || homeCache.rowsNo > rowsNo) return;
          const missing = homeCache.missing.filter((part) => part !== 'tasks');
          homeCache = HM.keepKnown({ ...homeCache, taskNeeds: j.rows.filter(Boolean), rowsNo, rowsMark: j.mark || '', missing }, homeCache);
          paintBadge(homeCache);
          paint(myToken);
        }).catch(() => {});
      });
      return;
    }
    case 'pass-back': {
      const text = backWords({
        project: el.getAttribute('data-hm-project') || '',
        repository: el.getAttribute('data-hm-repo') || '',
        hasPlan: el.hasAttribute('data-hm-has-plan'),
      });
      writeClipboard(text).then((ok) => {
        markCopied(el, ok);
        if (!ok) {
          showToast({ key: 'hm-pass-back', tone: 'danger', title: 'Could not copy', lines: ['Select it by hand:', text] });
        }
      });
      return;
    }
    case 'look': import('./home/look.js').then((m) => m.openLook(token, el.id)).catch((err) => console.error('[next] Look could not be opened', err)); return;
    case 'last': goFromWork('last', { domain: el.getAttribute('data-hm-domain'), project: el.getAttribute('data-hm-project'), stream: el.getAttribute('data-hm-stream') || '', machine: el.getAttribute('data-hm-machine') || '', at: el.getAttribute('data-hm-at') || '' }); return;
    // An idea's row stays after Open: only Copy or Delete on its project's page ends it.
    case 'idea':
      openProject({ domain: el.getAttribute('data-hm-domain'), project: el.getAttribute('data-hm-project') }); return;
    case 'plan':
      fetch('/api/needs/seen', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: el.getAttribute('data-hm-target') }) }).catch(() => {});
      openProject({ domain: el.getAttribute('data-hm-domain'), project: el.getAttribute('data-hm-project') }); return;
    // C-14: the fix lives once, in Next session's needs home — it opens with that in view.
    case 'start': requestStart(el.getAttribute('data-hm-target')); navigate('memory'); return;
    case 'started': { const x = JSON.parse(el.getAttribute('data-hm-target') || '{}'); markSeen(x); openProject({ domain: x.brain, project: x.project }); return; }
    case 'backup': navigate('sync'); return;
    // A model in use: its line in Settings has the notice and its press. A price that rises is said once.
    case 'models': if (el.hasAttribute('data-hm-once')) keep(el.getAttribute('data-hm-once')); requestSettingsSection('model'); navigate('settings'); return;
    case 'needs-more': nearUi.more = !nearUi.more; paint(token); return;
    case 'need-open': {
      const k = el.getAttribute('data-hm-key') || '';
      const inPut = !!(el.closest && el.closest('.hn-put-item'));
      if (nearUi.key === k && nearUi.inPut === inPut) { nearUi.key = ''; nearUi.inPut = false; }
      else { nearUi.key = k; nearUi.inPut = inPut; }
      paint(token);
      return;
    }
    // OQ-6 / E1 (fix round 2): Back up now starts the run in the shell (the
    // same runner the Backup page uses: its deletion question, its outcome)
    // and shows it on Backup, where it is said as it runs.
    case 'back-up-now':
      if (!currentSyncRun()) startSyncRun('sync').catch(() => {});
      navigate('sync');
      return;
    // The places of Pro's pictures (views/home/pictures/): each opens the thing it draws.
    case 'place': navigate({ you: 'domains', team: 'shared' }[el.getAttribute('data-hm-brain')] || 'memory'); return;
    case 'setup-folder': openSetupAt({ section: 'get-started', item: 'knowledge-folder' }); return;
    case 'team-brain': goToTeamBrain(el.getAttribute('data-hm-target') || ''); return;
    case 'backup-connection': requestBackupDrawer(); navigate('sync'); return;
    case 'show-presence': case 'show-people': showWho(el.getAttribute('data-hm-target')); return;
    // From the picture: the run is seen there, so the page stays.
    case 'back-up-here': if (!currentSyncRun()) startSyncRun('sync').catch(() => {}); return;
    case 'ask': askNow(); return;
    case 'add': addSource(); return;
    // Carry on: the conversation itself, and the domain's Add tab with what was added.
    case 'conversation': requestChatScope(el.getAttribute('data-hm-target') || '', { conversation: el.getAttribute('data-hm-id') || '' }); navigate('chat'); return;
    case 'added': requestDomain(el.getAttribute('data-hm-target') || ''); requestDomainFold(ADD_SOURCES_FOLD); navigate('domains'); return;
    case 'retry': if (!setupLeftNow().known) refreshSetup({ pressed: true }).catch(() => {}); pulls.again(); refresh(token).then(() => { askCloud(token, false, true); pullsPressed = true; pulls.look().catch(() => {}).then(() => { pullsPressed = false; }); }).catch((err) => reportAsyncMountFailure(token, err)); return;
    default: return;
  }
}

wireSetupDoors();
registerView('home', {
  // Home lists the three brains itself: no sidebar.
  noSidebar: true,
  onEnter(token) {
    myToken = token;
    painted = false; needsPolls = 0; enteredAt = Date.now(); pulls.again();
    resetNearUi();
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
    refresh(token, { why: 'idle' }).then(() => { askCloud(token); pulls.look().catch(() => {}); }).catch((err) => { painted = true; reportAsyncMountFailure(token, err); });
    startPresenceTick(token);
    return () => { painted = false; needsOrder.end(); leaveWork(); closeAllListboxes(); stopPresenceTick(); stopBg(); };
  },
});

// v4.12.1 (F1): a status reading someone else asked for (the rail's poll, a
// write settling, Back up now, the Backup page) repaints Home's Backup rows
// from the SAME reading the rail just drew.
function onHomeSyncStatus(r) {
  if (!r || r.origin === 'home' || !homeCache || !painted || !isCurrentMount(myToken)) return;
  if (!(r.ok && r.data && !r.data.error)) {
    const wasMissing = Array.isArray(homeCache.missing) && homeCache.missing.includes('backup');
    if (wasMissing) return;
    const missing = (Array.isArray(homeCache.missing) ? homeCache.missing : []).concat('backup');
    homeCache = HM.keepKnown({ ...homeCache, sync: null, missing }, homeCache);
    paint(myToken);
    return;
  }
  homeCache = withSync(homeCache, r.data);
  // paint() sets the rail's count from the SAME split (snoozed needs left out).
  paint(myToken);
}
onSyncStatus(onHomeSyncStatus);

// v4.17.0: a Setup section that becomes (not) ready is a Home row — and the rail's Home count — at once.
// A reading the person's press asked for is part of that press: it is drawn at once, never held like an answer that only landed.
onSetupOverview((ov, figure, left, pressed) => { if (homeCache) paintBadge(homeCache); if (homeCache && painted && isCurrentMount(myToken)) paint(myToken, pressed ? undefined : 'idle'); });

if (typeof onProChange === 'function') {
  // The other page, at once from what is kept; then what only it shows is read.
  onProChange(() => {
    if (!isPro()) resetNearUi();
    else pulls.again();
    if (isCurrentMount(myToken) && painted) { paint(myToken); refresh(myToken).then(() => pulls.look()).catch(() => {}); }
    else if (homeCache) paintBadge(homeCache);
    else railNumberAnew();
  });
}

// v4.26.0: something was put away, or brought back: the rows and the number, from what is known.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener(PUT_AWAY, () => {
    if (!homeCache) return;
    paintBadge(homeCache);
    if (!isCurrentMount(myToken)) return;
    if (painted) paint(myToken);
  });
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

// views/home.js — HOME, the rail's first place (B-18, owner-approved
// 2026-12-02; picture h1): "what needs me, anywhere?"
//
// It GATHERS and DRAWS; it decides nothing. The words and the aggregation are
// views/home/model.js's, the markup views/home/page.js's. Every read is a
// LOCAL one the app already answers elsewhere — nothing new over the network:
//   GET /api/domains/stats      (Your brain: pages, last addition, last Health scan)
//   GET /api/sharedbrain/list   (Team's brain: pages waiting, last pull; 404 = off)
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
  requestDomain, setHomeNeedsCount, reportAsyncMountFailure,
} from '../app.js';
import { isPro, onProChange, setPro } from '../shared/pro.js';
import * as HM from './home/model.js';
import { homePageHtml } from './home/page.js';
import { goToTeamBrain } from './shared.js';
import { startSyncRun, currentSyncRun } from '../shared/sync-run.js';
import { readSyncStatus, onSyncStatus, lastSyncStatus } from '../shared/sync-status.js';
import { requestProject, loadComputers, thisComputerLineHtml, wireThisComputerLineIn } from './memory.js';
import { fmtAgeSkew as fmtAge } from '../shared/format.js';
import { keptReadingNeeds, whoResumes } from './projects/model.js';

/** The last reading, kept across mounts (memory only). */
let homeCache = null;
let myToken = 0;
let painted = false;

/** How many projects Home reads a kept reading for (the newest saves). */
export const HOME_PROJECT_CAP = 8;

const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(Object.assign(new Error('HTTP ' + r.status), { status: r.status }))));

function folderWord(p) {
  if (typeof p !== 'string' || !p) return '';
  if (/^\/(private\/)?(var\/folders|tmp)(\/|$)|\\AppData\\Local\\Temp(\\|$)/i.test(p)) return '';
  return p.replace(/^\/Users\/[^/]+/, '~').replace(/^\/home\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~');
}

/** Read everything Home shows, in parallel. Never throws: a part that could
 *  not be read is named in `missing` and adds nothing. */
export async function readHome() {
  const missing = [];
  // v4.12.0: who is working where (GET /api/presence), the computers' names
  // (GET /api/computers) and the background Health scan (C-7) — each local,
  // each optional: a server without them draws Home as before.
  const [stats, team, memory, sync, config, presence, background, computers] = await Promise.all([
    getJson('/api/domains/stats').catch(() => { missing.push('you'); return null; }),
    getJson('/api/sharedbrain/list').then((d) => ({ enabled: true, connections: Array.isArray(d.connections) ? d.connections : [] }))
      .catch((e) => (e && e.status === 404 ? { enabled: false, connections: [] } : (missing.push('team'), null))),
    getJson('/api/memory').catch(() => { missing.push('agents'); return null; }),
    // v4.12.1 (F1): the ONE status reading (it repaints the rail too).
    readSyncStatus({ origin: 'home' }).then((r) => (r && r.ok && r.data ? r.data : null)).catch(() => null),
    getJson('/api/config').catch(() => null),
    getJson('/api/presence').catch(() => null),
    getJson('/api/health/background').catch(() => null),
    loadComputers().catch(() => null),
  ]);
  const list = memory && Array.isArray(memory.projects) ? memory.projects.slice() : [];
  list.sort((a, b) => String(b.lastWriteAt || '').localeCompare(String(a.lastWriteAt || '')));
  const shown = list.slice(0, HOME_PROJECT_CAP);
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
      needRows = k.state === 'none' ? null : k.rows;
      try { resumes = whoResumes(reading).some((h) => h.kind === 'ready'); } catch { resumes = false; }
    }
    return { domain: p.domain, project: p.project, lastWriteAt: p.lastWriteAt || null, needs, needRows, resumes, keptAt };
  }));
  return {
    domains: stats && Array.isArray(stats.domains) ? stats.domains : [],
    // Gate final #4: the server's own short form ("~/Curator"); a temporary
    // folder is null and the line says "your knowledge folder", never a temp path.
    presence: presence && presence.ok === true ? presence : null,
    background: background && background.ok === true ? background : null,
    computers: computers && computers.ok === true ? computers : null,
    team, projects, sync, folder: config && typeof config.domainsPathShort === 'string' ? config.domainsPathShort : (config && 'domainsPathShort' in config ? '' : folderWord(config && config.domainsPath)), missing,
  };
}

function modelOf(data) {
  const needs = HM.homeNeeds(data);
  const s = data.sync;
  return {
    pro: isPro(), loading: false, needs,
    presence: HM.presenceModel(data.presence),
    activity: HM.activityModel(data.presence),
    // G2: one source with the header and the Backup page (never "backed up" above a change waiting).
    backupLine: s && s.configured === true ? (s.lastSync ? 'this computer: ' + HM.backupWords(s) : 'not backed up yet') : '',
    subline: thisComputerLineHtml(data.computers, 'hm', false),
    chip: HM.backupChip(s),
    cards: HM.homeCards(data), sentence: HM.homeSentence({ ...data, needsCount: needs.length }), flow: HM.homeFlow(data),
    folder: data.folder, missing: data.missing,
  };
}

function paint(token) {
  if (!isCurrentMount(token)) return;
  const m = homeCache ? modelOf(homeCache) : { pro: isPro(), loading: true, needs: [], cards: null };
  const html = homePageHtml(m);
  if (!painted) { setMain(html, token); painted = true; } else patchMain(html, token);
  bind(token);
  if (homeCache) setHomeNeedsCount(m.needs.length);
}

let bgTimer = null;
/** Fix round 1 (audit F3): NEWEST WINS on Home too — readHome took its status
 *  reading early and then waited on seven other reads; a reading that landed
 *  meanwhile (the rail's poll, a write or a run settling) is newer, and the
 *  store holds it. Home's copy is the store's whenever the store has one. */
function withNewestSync(data) {
  const ls = lastSyncStatus();
  return ls && ls.ok && ls.data && typeof ls.data.configured === 'boolean' ? { ...data, sync: ls.data } : data;
}

function refresh(token) {
  return readHome().then((data0) => {
    const data = withNewestSync(data0);
    homeCache = data;
    setHomeNeedsCount(HM.homeNeeds(data).length);
    paint(token);
    // C-7: while the background scan is reading (or has domains waiting),
    // Home looks again in 20 s, so "checking…" turns into the result.
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
    const bg = data.background;
    if (bg && (bg.running || (Number.isInteger(bg.waiting) && bg.waiting > 0)) && isCurrentMount(token)) {
      bgTimer = setTimeout(() => { bgTimer = null; if (isCurrentMount(token)) refresh(token).catch(() => {}); }, 20000);
    }
  });
}

function bind(token) {
  const root = typeof document !== 'undefined' ? document.getElementById('view-root') : null;
  if (!root) return;
  wireThisComputerLineIn(root, () => { loadComputers(true).then(() => refresh(token)).catch(() => {}); });
  root.querySelectorAll('[data-hm-act]').forEach((el) => {
    if (el.__hmBound) return;
    el.__hmBound = true;
    el.addEventListener('click', () => onAct(token, el));
  });
}

function onAct(token, el) {
  const act = el.getAttribute('data-hm-act');
  switch (act) {
    case 'send': goToTeamBrain(el.getAttribute('data-hm-target') || '', { confirm: 'push' }); return;
    case 'review': requestDomain(el.getAttribute('data-hm-target') || ''); navigate('domains'); return;
    case 'open': requestProject(el.getAttribute('data-hm-domain') || '', el.getAttribute('data-hm-project') || ''); navigate('memory'); return;
    // C-14: the fix lives once, in Next session's needs home — it opens with that in view.
    case 'fix-next': requestProject(el.getAttribute('data-hm-domain') || '', el.getAttribute('data-hm-project') || '', { needs: true }); navigate('memory'); return;
    case 'backup': navigate('sync'); return;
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
    case 'ask': navigate('chat'); return;
    case 'add': navigate('ingest'); return;
    case 'pro-on': setPro(true); return;
    case 'retry': refresh(token).catch((err) => reportAsyncMountFailure(token, err)); return;
    default: return;
  }
}

registerView('home', {
  // Home lists the three brains itself: no sidebar.
  noSidebar: true,
  onEnter(token) {
    myToken = token;
    painted = false;
    setSidebar('', token);
    paint(token);
    refresh(token).catch((err) => reportAsyncMountFailure(token, err));
    return () => { painted = false; if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; } };
  },
});

// v4.12.1 (F1): a status reading someone else asked for (the rail's poll, a
// write settling, Back up now, the Backup page) repaints Home's chip and its
// "Your backup" line from the SAME reading the rail just drew.
function onHomeSyncStatus(r) {
  if (!r || r.origin === 'home' || !homeCache || !painted || !isCurrentMount(myToken)) return;
  if (!(r.ok && r.data)) return;
  homeCache = { ...homeCache, sync: r.data };
  setHomeNeedsCount(HM.homeNeeds(homeCache).length);
  paint(myToken);
}
onSyncStatus(onHomeSyncStatus);

if (typeof onProChange === 'function') {
  onProChange(() => { if (isCurrentMount(myToken) && painted) paint(myToken); });
}

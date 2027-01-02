/**
 * /api/computers and /api/presence — v4.12.0 (C-1 · C-2 · C-4 · C-13).
 *
 *   GET /api/computers        this computer (name, the OS name as a local hint,
 *                             publish state) and every other computer known from
 *                             the computer files, backup trailers and saves.
 *   PUT /api/computers/this   { name } or { name: null } — this install's setting;
 *                             published at once only when Sync is configured and
 *                             no sync job runs (else at the next Back up now).
 *   GET /api/presence         Home's "Who is working where": this computer live
 *                             (usage log), other computers "as of" their last
 *                             backup, showing only what they saved. Cached 60 s.
 *
 * Local only; no network. Another computer's name is untrusted text: it is
 * validated on read (computers.js) and escaped by the views.
 */
import { cloudConnectorState } from '../brain/cloud-connector-state.js';
import { Router } from 'express';
import { newestArrival } from '../public/next/shared/as-of.js';
import { getDomainsDir, getComputerName, setComputerName, getSetupTools } from '../brain/config.js';
import {
  knownComputerFiles, namedComputers, readOwnComputerFile, resolveOwnName, defaultComputerName, osComputerName,
} from '../brain/computers.js';
import { groupComputers2, installIdOfMachine, isCloudMachine } from '../public/next/shared/machine-name.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';
import {
  inUseOf, projectUseByDomain, sessionsFromUsage, harnessOfSession, isChatAppClient, attributeSaves, presenceState,
  CLAUDE_APP_ROW, USED_WINDOW_MS, readRowOf, harnessOfClientApp,
} from '../brain/in-use.js';
import { connectedClaudeRows, saveNamesFrom } from '../brain/save-names.js';
import { keptAnswer } from '../brain/git-limit.js';
import { asksMark, liveMarks, stateMark } from '../brain/live-marks.js';
import { fmtAge } from '../public/next/shared/format.js';
import { readWorkersFile } from '../brain/workers-file.js';
import { loadLaneView } from '../brain/lane-read.js';
import { readThisComputerRoom } from '../brain/room.js';
import {
  pruneWorkers, workerState, countWorkers, mergePlans, ageRoom, cleanWorkerLink, workerLinkHost, parseIsoMs,
  passItemsOf, AT_FUTURE_MAX_MS, OPEN_HOME_TTL_MS,
} from '../brain/workers.js';
import { asksOf, passForHome } from '../brain/pass-check.js';

export const presenceRouter = Router();
const router = Router();

const PRESENCE_TTL_MS = 60 * 1000;
// Kept 60 s, and never across a write (git-limit.js keptAnswer). invalidatePresence() is for what arrives without a
// writing request: another person's update, a pull.
const presenceAnswer = keptAnswer(PRESENCE_TTL_MS);
const machinesAnswer = keptAnswer(PRESENCE_TTL_MS);
const seenAnswer = keptAnswer(PRESENCE_TTL_MS);
export function invalidatePresence() { for (const a of [presenceAnswer, machinesAnswer, seenAnswer]) a.forget(); }
/** TEST-ONLY: plant a cached presence answer / ask whether one is held. */
export function __setPresenceCacheForTest(value) { presenceAnswer.put(value); }
export function __presenceCacheHeld(now) { return !!presenceAnswer.peek(now); }

async function syncFacts() {
  const sync = await import('../brain/sync.js');
  let configured = false;
  let lastBackupAt = null;
  try {
    configured = sync.isConfigured();
    if (configured) {
      const st = await sync.getStatus();
      lastBackupAt = st && typeof st.lastSync === 'string' ? st.lastSync : null;
    }
  } catch { /* unknown */ }
  let trailers = { lastBackupAt: {} };
  if (configured) { try { trailers = await sync.readBackupTrailers(); } catch { /* none */ } }
  let checkedAt = null;
  try {
    const { readRemoteIncoming } = await import('../brain/tray-summary.js');
    const inc = readRemoteIncoming();
    checkedAt = inc ? inc.checkedAt || null : null;
  } catch { checkedAt = null; }
  let running = false;
  try { const { getSyncJob } = await import('../brain/sync-job.js'); running = !!getSyncJob().running; } catch { running = false; }
  return { configured, lastBackupAt, trailers, checkedAt, running, sync };
}

async function hereFacts() {
  const ws = await import('../brain/working-state.js');
  const own = ws.installId();
  let installs = [];
  // v4.12.1 (N-2): the ONE discovery (installs.js localInstallsHere) — the
  // same installs the Projects check and Back up now's siblings find.
  try { const { localInstallsHere } = await import('../brain/installs.js'); installs = await localInstallsHere(); } catch { installs = []; }
  const installIds = [...new Set([own, ...installs.map((x) => x.installId)].filter(Boolean))];
  let machineNow = null;
  try { machineNow = ws.machineId(); } catch { machineNow = null; }
  const machineIds = [...new Set([machineNow, ...installs.map((x) => x.machineId)].filter(Boolean))];
  return { own, installIds, machineIds };
}

const isCloudPairMachine = (machine) => isCloudMachine(machine) || (typeof machine === 'string' && machine.toLowerCase().startsWith('cloud-'));
const HANDOFF_FUTURE_MAX_MS = 60 * 1000;

/** Newest handoff timestamp (ms) of a listWorkingScopes pair, ignoring clock-ahead saves (> now + 60 s). PURE. */
export function lastHandoffAtOf(pair, now = Date.now()) {
  if (!pair || typeof pair !== 'object') return null;
  const maxAt = now + HANDOFF_FUTURE_MAX_MS;
  const times = Array.isArray(pair.saveTimes) ? pair.saveTimes : [];
  let lastHandoffAt = null;
  for (const t of times) {
    if (Number.isFinite(t) && t <= maxAt && (lastHandoffAt === null || t > lastHandoffAt)) lastHandoffAt = t;
  }
  if (lastHandoffAt === null && typeof pair.writtenAt === 'string') {
    const t = Date.parse(pair.writtenAt);
    if (Number.isFinite(t) && t <= maxAt) lastHandoffAt = t;
  }
  return lastHandoffAt;
}

/** Every save of every project (≤ 200 projects × the scope index), plus the
 *  writable non-cloud (domain, project, scope, machine) pairs with a handoff so
 *  presence reads workers.json inside the same walk (W5, no second walk). */
async function allSavesAndPairs(now = Date.now()) {
  const ws = await import('../brain/working-state.js');
  const { isDomainReadonly } = await import('../brain/files.js');
  let projects = [];
  try { const r = await ws.listAllProjects(); projects = (r && r.projects) || r || []; } catch { projects = []; }
  if (!Array.isArray(projects)) projects = [];
  const saves = [];
  const pairs = [];
  const seenPairs = new Set();
  const readonlyByDomain = new Map();
  const isReadonlyDomain = async (domain) => {
    if (typeof domain !== 'string' || !domain) return true;
    if (domain.toLowerCase().startsWith('shared-')) return true;
    if (readonlyByDomain.has(domain)) return readonlyByDomain.get(domain);
    let ro = false;
    try { ro = await isDomainReadonly(domain); } catch { ro = false; }
    readonlyByDomain.set(domain, ro);
    return ro;
  };
  const { normaliseHarness } = await import('../brain/harness-names.js');
  for (const p of projects.slice(0, 200)) {
    let idx;
    try { idx = await ws.listWorkingScopes(p.domain, { project: p.project, withSaveTimes: true }); } catch { continue; }
    const skipWorkers = await isReadonlyDomain(p.domain);
    for (const pair of (idx && idx.ok && idx.scopes) || []) {
      const times = Array.isArray(pair.saveTimes) ? pair.saveTimes : [];
      const hs = Array.isArray(pair.saveHarnesses) ? pair.saveHarnesses : [];
      const lastHandoffAt = lastHandoffAtOf(pair, now);
      if (!skipWorkers && pair && typeof pair.scope === 'string' && pair.scope
          && typeof pair.machine === 'string' && pair.machine && !isCloudPairMachine(pair.machine)) {
        const key = `${p.domain}\0${p.project}\0${pair.scope}\0${pair.machine}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          pairs.push({ domain: p.domain, project: p.project, scope: pair.scope, machine: pair.machine, lastHandoffAt });
        }
      }
      for (let i = 0; i < times.length; i++) {
        let h = null;
        try { const n = normaliseHarness(hs[i] ?? pair.harness ?? ''); h = n && n.id ? n.id : null; } catch { h = null; }
        if (!h || !Number.isFinite(times[i])) continue;
        saves.push({ at: times[i], harnessId: h, label: hs[i] || pair.harness || h, domain: p.domain, project: p.project, machine: pair.machine, scope: pair.scope });
      }
    }
  }
  return { saves, pairs };
}

async function allSaves() { return (await allSavesAndPairs()).saves; }

function groupsFor({ files, here, trailers, machinesSeen, hereName }) {
  const groups = groupComputers2({
    files, installIdsHere: here.installIds, machinesSeen: [...here.machineIds, ...machinesSeen],
    installIdsSeen: Object.keys((trailers && trailers.lastBackupAt) || {}),
  });
  return { groups, names: namedComputers(groups, { hereName }) };
}

async function computersPayload({ machinesSeen = [] } = {}) {
  const domainsDir = getDomainsDir();
  const [here, sf, osName] = await Promise.all([hereFacts(), syncFacts(), osComputerName()]);
  // F7: a computer with no name file here yet is named from the fetched copy.
  const ids = [...machinesSeen.map((m) => installIdOfMachine(m)), ...Object.keys((sf.trailers && sf.trailers.lastBackupAt) || {})]
    .filter((id) => id && !here.installIds.includes(id));
  const files = await knownComputerFiles(domainsDir, ids);
  let setting = null;
  try { setting = getComputerName(); } catch { setting = null; }
  const own = resolveOwnName({ setting, platform: process.platform, osName: osName || '' });
  const { groups, names } = groupsFor({ files, here, trailers: sf.trailers, machinesSeen, hereName: own.name });
  const mine = groups.find((g) => g.here) || { key: here.own ? 'install:' + here.own : 'host:this', installIds: here.installIds, machineIds: here.machineIds };
  let published;
  if (!here.own) published = { state: 'unavailable', updatedAt: null };
  else if (!sf.configured) published = { state: 'off', updatedAt: null };
  else {
    const f = await readOwnComputerFile(domainsDir, here.own);
    const d = f && f.data;
    published = d && d.name === own.name && d.nameSource === own.nameSource
      ? { state: 'current', updatedAt: d.updatedAt } : { state: 'waiting', updatedAt: d ? d.updatedAt : null };
  }
  const lastOf = (g) => {
    let best = null;
    let sha = null;
    for (const id of g.installIds) {
      const t = sf.trailers.lastBackupAt[id];
      if (t && (!best || Date.parse(t) > Date.parse(best))) { best = t; sha = (sf.trailers.lastBackupSha || {})[id] || null; }
    }
    return { at: best, sha };
  };
  // Fix round 2 (H1): what GitHub holds that is not here yet, by computer.
  let incoming = [];
  if (sf.configured) { try { incoming = await sf.sync.incomingStatePaths(); } catch { incoming = []; } }
  // F44: a handoff the fast lane already brought here does not wait (the setup check's own rule).
  if (incoming.length) {
    const full = (x) => [x.domain, 'state', ...x.segs].join('/');
    const here = await (await import('../brain/lane-arrived.js')).arrivedByLane(incoming.map(full));
    incoming = incoming.filter((x) => !here.has(full(x)));
  }
  // v4.18.0 (P14): how each other computer's facts arrive — the fast lane
  // (its copy's newest arrival here) or Backup — for the project page's
  // column header. Read-only; never throws (orchestration-view.js).
  let lane = null;
  let laneOf = () => ({ route: 'backup', laneAt: null });
  try {
    const ov = await import('../brain/orchestration-view.js');
    lane = await ov.laneFacts();
    laneOf = ov.laneFactForComputer;
  } catch { lane = null; }
  const others = [];
  for (const g of groups.filter((x) => !x.here && !x.cloud)) {   // Claude & ChatGPT is no computer: Backup and the project's page count these
    const n = names.get(g.key) || { name: UNNAMED_COMPUTER, named: false };
    const last = lastOf(g);
    const lf = laneOf(g.machineIds, lane);
    const platform = (g.files.find((f) => f.platform) || {}).platform || null;
    const isTheirs = (seg) => g.machineIds.includes(seg) || g.installIds.includes(installIdOfMachine(seg));
    // H2: the changes sent to GitHub since this computer's last backup commit (null: not known).
    let waitingForIt = null;
    if (sf.configured && last.sha) { try { waitingForIt = await sf.sync.changesWaitingFor(last.sha); } catch { waitingForIt = null; } }
    others.push({
      key: g.key, name: n.name, nameSource: (g.files.find((f) => f.nameSource === 'user') ? 'user' : (g.files.length ? 'default' : null)),
      platform, installIds: g.installIds, machineIds: g.machineIds, named: n.named,
      lastBackupAt: last.at, lastBackupKnown: !!last.at,
      route: lf.route, laneAt: lf.laneAt,
      waitingForIt,
      savesWaiting: sf.sync && typeof sf.sync.savesWaitingFrom === 'function' ? sf.sync.savesWaitingFrom(incoming, isTheirs) : [],
    });
  }
  others.sort((a, b) => (Date.parse(b.lastBackupAt || 0) || 0) - (Date.parse(a.lastBackupAt || 0) || 0));
  return {
    ok: true,
    thisComputer: {
      key: mine.key,
      name: own.name, nameSource: own.nameSource,
      osName: osName || null,
      defaultName: defaultComputerName({ platform: process.platform, osName: osName || '' }),
      platform: process.platform,
      installIds: mine.installIds, machineIds: mine.machineIds,
      publishable: !!here.own, reason: here.own ? null : 'no-install-id',
      published,
      lastBackupAt: sf.lastBackupAt,
    },
    others,
    backupsCheckedAt: sf.checkedAt,
    syncConfigured: sf.configured,
    _groups: groups, _names: names, _here: here, _sf: sf,
  };
}

const publicComputers = (p) => { const { _groups, _names, _here, _sf, ...rest } = p; return rest; };

// v4.12.1 (Q2): the machines the saves name, for GET /api/computers too — as
// /api/presence passes them — so a computer known ONLY from its saves (no
// computer file, no backup trailer yet) is listed and named, never dropped
// (Projects' Pro column read "Another computer" while Home said "Mac mini").
// Kept like presence.
function machinesSeenFromSaves() {
  return machinesAnswer.get(async () => {
    try { return [...new Set((await allSaves()).map((s) => s.machine).filter((m) => typeof m === 'string' && m))]; } catch { return []; }
  });
}

/** The GET /api/computers payload, for other routes (the Backup overview). */
/**
 * m1: how many PHYSICAL computers a list of machine ids stands for — the rule
 * the rest of the app groups by (installs of one disk are ONE computer; v4.12.1),
 * never one per install id. A machine in no group counts as its own. Never throws.
 */
export async function physicalComputerCount(machines) {
  const list = [...new Set((machines || []).filter((m) => typeof m === 'string' && m && !isCloudMachine(m)))];
  if (!list.length) return 0;
  try {
    const comp = await computersPayload({ machinesSeen: list });
    const keys = new Set();
    for (const m of list) {
      const g = comp._groups.find((x) => (x.machineIds || []).includes(m) || (x.installIds || []).includes(installIdOfMachine(m)));
      keys.add(g ? g.key : 'host:' + m);
    }
    return keys.size;
  } catch { return new Set(list.map((m) => { const i = installIdOfMachine(m); return i ? 'install:' + i : 'host:' + m; })).size; }
}

/**
 * v4.17.0 (A3, contract §3.1.1) — the computers BACKUP HAS SEEN: every
 * computer (installs of one disk are ONE computer, the app's grouping rule)
 * with a backup record in the backup repository — its trailer on a backup
 * commit, read from what presencePayload already reads (the local clone; no
 * network) — plus this computer once it has backed up. Read-only; never
 * throws: `{configured, count, computers: [{key, name, here, lastBackupAt}]}`.
 * Setup counts Backup once `count >= 2`, the SAME on every computer, and it
 * stays counted while the records exist.
 */
// Setup's overview is read often; the computers' grouping reads the clone (git, local): kept like presence.
export function backupComputersSeen() { return seenAnswer.get(readBackupComputersSeen); }
async function readBackupComputersSeen() {
  try {
    const comp = await computersPayload({ machinesSeen: [] });
    if (!comp.syncConfigured) return { configured: false, count: 0, computers: [] };
    return backupComputersFrom({ groups: comp._groups, names: comp._names, trailers: (comp._sf && comp._sf.trailers && comp._sf.trailers.lastBackupAt) || {}, thisComputer: comp.thisComputer });
  } catch { return { configured: false, count: 0, computers: [] }; }
}

/**
 * PURE (test-setup-overview-v2): the computers Backup has seen, from the
 * grouping (one physical computer per group), the backup trailers by install
 * id, and this computer's own last backup. A group with no record is not
 * counted; this computer counts once it has backed up.
 */
export function backupComputersFrom({ groups = [], names = new Map(), trailers = {}, thisComputer = {} } = {}) {
  const out = [];
  for (const g of groups) {
    let best = null;
    for (const id of g.installIds || []) { const t = trailers[id]; if (t && (!best || Date.parse(t) > Date.parse(best))) best = t; }
    if (g.here && !best && thisComputer.lastBackupAt) best = thisComputer.lastBackupAt;
    if (!best) continue;
    const n = g.here ? { name: thisComputer.name } : ((names && names.get(g.key)) || { name: UNNAMED_COMPUTER });
    out.push({ key: g.key, name: n.name || UNNAMED_COMPUTER, here: !!g.here, lastBackupAt: best });
  }
  out.sort((a, b) => (b.here ? 1 : 0) - (a.here ? 1 : 0) || (Date.parse(b.lastBackupAt) || 0) - (Date.parse(a.lastBackupAt) || 0));
  return { configured: true, count: out.length, computers: out };
}

export async function readComputers() { return publicComputers(await computersPayload({ machinesSeen: await machinesSeenFromSaves() })); }

router.get('/', async (req, res) => {
  try {
    res.json(await readComputers());
  } catch (err) {
    console.error('[computers]', err && err.message);
    res.status(500).json({ ok: false, code: 'computers-failed', error: 'The Curator could not read the computers.' });
  }
});

router.put('/this', async (req, res) => {
  const body = req.body || {};
  if (!Object.prototype.hasOwnProperty.call(body, 'name') || (body.name !== null && typeof body.name !== 'string')) {
    return res.status(400).json({ ok: false, code: 'invalid-name', error: 'A computer’s name is 1–40 characters, with no slashes or colons.' });
  }
  try {
    setComputerName(body.name === null || body.name.trim() === '' ? null : body.name);
  } catch (err) {
    if (err && err.code === 'invalid-name') return res.status(400).json({ ok: false, code: 'invalid-name', error: err.message });
    if (err && err.code === 'config_unreadable') return res.status(409).json({ ok: false, code: 'config_unreadable', error: err.message });
    return res.status(500).json({ ok: false, code: 'computers-failed', error: 'The name could not be saved.' });
  }
  let published = false;
  try {
    const sf = await syncFacts();
    if (sf.configured && !sf.running) {
      const r = await sf.sync.publishThisComputer({ syncConfigured: true, reason: 'rename' });
      published = !!(r && (r.written || r.reason === 'current'));
    }
  } catch { published = false; }
  invalidatePresence();
  try {
    const p = await readComputers();
    res.json({ ok: true, thisComputer: p.thisComputer, published });
  } catch {
    res.json({ ok: true, thisComputer: null, published });
  }
});

// ── Presence ─────────────────────────────────────────────────────────────

const HOUR = 3600 * 1000;

/** v4.13.0 (§1.2): the open bridges on this computer, or none when not read. */
async function openHere() {
  try {
    const { openBridges } = await import('../brain/mcp-bridge-status.js');
    const r = await openBridges();
    return r && r.checked ? r.bridges : [];
  } catch { return []; }
}

const newestOf = (list, ...more) => [...list, ...more].filter((x) => typeof x === 'string' && Number.isFinite(Date.parse(x))).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;

// Side-car map from cached base presence payload → raw workers/plans/otherRooms
// read during that 60 s pass. WeakMap keeps base payloads clean and byte-identical
// when no workers.json exists, while allowing send-time ageing and live room.
const workersRawByPayload = new WeakMap();

const WORKER_STATE_ORDER = {
  works: 0,
  started: 1,
  sent: 2,
  'last-heard': 3,
  'no-news': 4,
  finished: 5,
  failed: 6,
  stopped: 7,
  'task-merged': 8,
  'not-known': 9,
};

/**
 * One attempt to read `workers.json` per scope that has a handoff, using the
 * pairs already discovered by `allSavesAndPairs()` (no second walk). Returns
 * null when no valid `workers.json` exists anywhere.
 */
async function readWorkersForPairs({ pairs, comp, orchFacts, hereMachines, labelOf, now = Date.now() }) {
  const localPairs = pairs.filter((pair) => pair && !isCloudPairMachine(pair.machine));
  if (!localPairs.length) return null;
  let laneView = null;
  try { laneView = await loadLaneView(); } catch { laneView = null; }
  const ownMachine = comp._here && comp._here.machineIds && comp._here.machineIds[0] ? comp._here.machineIds[0] : null;

  const orchByKey = new Map();
  for (const p of (orchFacts && Array.isArray(orchFacts.projects) ? orchFacts.projects : [])) {
    if (p && p.domain && p.project) orchByKey.set(`${p.domain}\0${p.project}`, p);
  }

  const computerForMachine = (machine) => {
    if (hereMachines.has(machine)) {
      return { key: comp.thisComputer.key, name: comp.thisComputer.name, here: true, cloud: false };
    }
    const inst = installIdOfMachine(machine);
    const g = (comp._groups || []).find((x) => !x.here && ((x.machineIds || []).includes(machine) || (inst && (x.installIds || []).includes(inst))));
    if (!g) return { key: null, name: UNNAMED_COMPUTER, here: false, cloud: isCloudMachine(machine) };
    const n = (comp._names && comp._names.get(g.key)) || { name: UNNAMED_COMPUTER };
    return { key: g.key, name: n.name || UNNAMED_COMPUTER, here: false, cloud: !!g.cloud };
  };

  let foundAny = false;
  const entries = [];
  const plans = [];
  const otherRoomsByKey = new Map();

  const results = await Promise.all(localPairs.map(async (pair) => {
    try {
      const res = await readWorkersFile(pair.domain, {
        project: pair.project,
        scope: pair.scope,
        machine: pair.machine,
        view: laneView,
        ...(ownMachine ? { own: ownMachine } : {}),
      });
      return { pair, res };
    } catch {
      return { pair, res: null };
    }
  }));

  for (const { pair, res } of results) {
    if (!res || !res.ok || !res.present || !res.file) continue;
    foundAny = true;
    const cInfo = computerForMachine(pair.machine);
    const leadAgent = `${pair.scope}/${pair.machine}`;
    const orchProj = orchByKey.get(`${pair.domain}\0${pair.project}`) || null;

    for (const w of res.file.workers || []) {
      const evidence = {};
      let taskTitle = null;
      if (w.task && orchProj) {
        const taskObj = orchProj.board && Array.isArray(orchProj.board.tasks)
          ? orchProj.board.tasks.find((t) => t && t.id === w.task)
          : null;
        if (taskObj) {
          evidence.taskState = taskObj.state;
          const since = taskObj.since ?? (orchProj.orch && orchProj.orch.spec ? orchProj.orch.spec.saved : null);
          if (since !== null && since !== undefined) evidence.taskStateAt = since;
          if (typeof taskObj.title === 'string') {
            const oneLine = taskObj.title.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
            if (oneLine) taskTitle = oneLine.slice(0, 120);
          }
        }
        if (Array.isArray(orchProj.reports)) {
          let newestOtherMs = -Infinity;
          for (const r of orchProj.reports) {
            if (!r || r.agent === leadAgent) continue;
            const mentions = (Array.isArray(r.tasks) && r.tasks.some((k) => k && k.id === w.task))
              || (Array.isArray(r.reviews) && r.reviews.some((k) => k && k.id === w.task));
            if (!mentions) continue;
            const ms = typeof r.at === 'number' ? r.at : parseIsoMs(r.at);
            if (ms !== null && Number.isFinite(ms) && ms > newestOtherMs) newestOtherMs = ms;
          }
          if (Number.isFinite(newestOtherMs)) evidence.otherReportAt = newestOtherMs;
        }
      }
      entries.push({
        raw: w,
        domain: pair.domain,
        project: pair.project,
        lead: {
          scope: pair.scope,
          machine: pair.machine,
          computerKey: cInfo.key,
          computerName: cInfo.name,
          here: cInfo.here,
        },
        leadLastHandoffAt: Number.isFinite(pair.lastHandoffAt) ? pair.lastHandoffAt : null,
        harnessLabel: w.harness ? labelOf(w.harness) : 'an agent',
        taskTitle,
        evidence,
      });
    }

    for (const p of res.file.plans || []) {
      plans.push(p);
    }

    if (res.file.room && !cInfo.here && !cInfo.cloud && cInfo.key) {
      const atMs = parseIsoMs(res.file.room.at);
      if (atMs !== null && atMs <= now + AT_FUTURE_MAX_MS) {
        const prev = otherRoomsByKey.get(cInfo.key);
        const isFuture = atMs > now;
        const prevValid = prev && prev.atMs <= now;
        if (!prev || (!isFuture && (!prevValid || atMs > prev.atMs)) || (isFuture && !prevValid && atMs < prev.atMs)) {
          otherRoomsByKey.set(cInfo.key, { key: cInfo.key, name: cInfo.name, snapshot: res.file.room, atMs });
        }
      }
    }
  }

  if (!foundAny) return null;
  return {
    entries,
    plans,
    otherRooms: [...otherRoomsByKey.values()].map(({ key, name, snapshot }) => ({ key, name, snapshot })),
    labelOf,
  };
}

// A leader's handoff more than 60 s after a worker's end was told clears failed-helper display on Home
// (the same call that reports the failure may also save the handoff: that one does not clear it).
const HANDOFF_GRACE_MS = 60 * 1000;

/** A report with GitHub's word for whether an agent took the task (a claim is there) and since when. Pure. */
function asSeen(w, there, now) {
  const sinceMs = parseIsoMs(there.since);
  const since = sinceMs === null ? null : new Date(Math.min(sinceMs, now)).toISOString();
  if (there.taken === true) return w.taken ? w : { ...w, taken: since || w.started, ...(since && sinceMs > parseIsoMs(w.started) ? { started: since } : {}) };
  if (there.place === 'not-taken' && there.stopped === true) return w;   // stopped: the look does not say whether it was begun
  const { taken, ...rest } = w;
  return w.sent && !taken ? w : { ...rest, sent: w.sent || since || w.started };
}

/**
 * Compute send-time worker states/ages, merged plans, and live room (this
 * computer read outside the 60 s store; other computers aged at `now`).
 * Returns `base` untouched when no `workers.json` exists (byte-identical).
 */
function finalizePresence(base, now = Date.now(), { includeLinks = true } = {}) {
  if (!base || typeof base !== 'object') return base;
  const raw = workersRawByPayload.get(base);
  if (!raw) return base;

  const liveWorkers = new Set(pruneWorkers(raw.entries.map((e) => e.raw), now, { mode: 'home' }));
  for (const entry of raw.entries) {
    if (liveWorkers.has(entry.raw) || entry.raw.ended) continue;
    const otherMs = entry.evidence && entry.evidence.otherReportAt !== undefined
      ? (typeof entry.evidence.otherReportAt === 'number' ? entry.evidence.otherReportAt : parseIsoMs(entry.evidence.otherReportAt))
      : null;
    const startedMs = parseIsoMs(entry.raw.started);
    if (otherMs !== null && Number.isFinite(otherMs) && startedMs !== null
        && otherMs > startedMs && otherMs <= now && now - otherMs <= OPEN_HOME_TTL_MS) {
      liveWorkers.add(entry.raw);
    }
  }
  const items = [];
  const gone = [];
  const countInputs = [];
  const seenByProj = new Map();
  // What the last look at GitHub says of a project's tasks, as on the project's page and in Home's row. No request.
  const projectSeen = (domain, project) => {
    const k = `${domain}\0${project}`;
    if (seenByProj.has(k)) return seenByProj.get(k);
    const projEntries = [];
    const projTasks = [];
    for (const e of raw.entries) {
      if (e.domain !== domain || e.project !== project) continue;
      projEntries.push({ worker: e.raw, harnessLabel: e.harnessLabel, taskState: e.evidence ? e.evidence.taskState : undefined });
      if (e.raw.task && e.evidence && e.evidence.taskState) projTasks.push({ id: e.raw.task, state: e.evidence.taskState });
    }
    const passItems = passItemsOf(projEntries, now);
    const check = passForHome(domain, project, { items: passItems });
    const seen = {
      asks: new Set(asksOf(domain, project, { items: passItems, tasks: projTasks }).map((a) => a.id)),
      places: new Map([...(check.ended || []), ...check.tasks].map((t) => [t.id, t])),
    };
    seenByProj.set(k, seen);
    return seen;
  };
  for (const entry of raw.entries) {
    if (!liveWorkers.has(entry.raw)) continue;
    let w = entry.raw;
    const inCloud = !w.ended && w.where === 'cloud' && typeof w.task === 'string' && w.task !== '';
    const seen = inCloud ? projectSeen(entry.domain, entry.project) : null;
    const there = seen && typeof w.pass === 'boolean' ? seen.places.get(w.task) : null;
    if (there) {
      // GitHub showed it finished, closed or not out at all: it does not stand in "In the cloud", whatever the last report said.
      // `gone` names the ended ones, so that nobody is said to work on them on a computer either.
      if (there.place === 'back') gone.push({ task: w.task, domain: entry.domain, project: entry.project, how: there.closed === true ? 'closed' : 'finished' });
      if (there.place !== 'cloud' && there.place !== 'not-taken') continue;
      w = asSeen(w, there, now);
    }
    const st = workerState(w, now, entry.evidence);
    const where = typeof w.where === 'string' && w.where ? w.where : null;
    const place = where === 'cloud'
      ? 'cloud'
      : where === 'here'
        ? entry.lead.computerName
        : where;
    const link = includeLinks && w.link ? cleanWorkerLink(w.link) : null;
    const linkHost = link ? workerLinkHost(link) : null;
    const endedMs = w.ended && w.ended.at ? parseIsoMs(w.ended.at) : null;
    // An end told late counts from when it was told: the leader knew of it no earlier.
    const toldMs = endedMs === null ? null : Math.max(endedMs, parseIsoMs(w.ended.reported) ?? endedMs);
    const handedOff = toldMs !== null && Number.isFinite(entry.leadLastHandoffAt) && entry.leadLastHandoffAt - toldMs > HANDOFF_GRACE_MS;
    const asks = seen ? seen.asks.has(w.task) : false;
    items.push({
      id: w.id,
      domain: entry.domain,
      project: entry.project,
      lead: entry.lead,
      harness: w.harness || null,
      harnessLabel: entry.harnessLabel,
      model: w.model || null,
      where,
      place: st.placeUnknown ? null : place,
      placeUnknown: st.placeUnknown === true,
      task: w.task || null,
      ...(entry.taskTitle ? { taskTitle: entry.taskTitle } : {}),
      ...(link && linkHost ? { link, linkHost } : {}),
      state: st.state,
      started: w.started,
      heard: w.heard,
      ended: w.ended ? { at: w.ended.at, how: w.ended.how } : null,
      at: st.at || null,
      age: st.at ? fmtAge(st.at, now) : null,
      grey: st.grey === true,
      out: st.out === true,
      movement: st.movement,
      ...(typeof w.pass === 'boolean' ? { pass: w.pass } : {}),
      ...(w.sent ? { sent: w.sent } : {}),
      ...(w.taken ? { taken: w.taken } : {}),
      ...(asks ? { asks: true } : {}),
      ...(there && there.stopped === true && !asks && there.order !== true ? { held: true } : {}),
      ...(st.reason ? { reason: st.reason } : {}),
      ...(st.taskState ? { taskState: st.taskState } : {}),
      ...(handedOff ? { handedOff: true } : {}),
    });
    countInputs.push({ status: st, where: where === 'cloud' ? 'cloud' : (place || undefined) });
  }
  items.sort((a, b) => {
    const ra = WORKER_STATE_ORDER[a.state] ?? 10;
    const rb = WORKER_STATE_ORDER[b.state] ?? 10;
    if (ra !== rb) return ra - rb;
    return (Date.parse(b.at || b.started || 0) || 0) - (Date.parse(a.at || a.started || 0) || 0);
  });
  const counts = countWorkers(countInputs);

  const plans = mergePlans(raw.plans, now).map((p) => ({
    ...p,
    harnessLabel: raw.labelOf(p.harness),
  }));

  const hereRoom = {
    key: base.thisComputer ? base.thisComputer.key : null,
    name: base.thisComputer ? base.thisComputer.name : null,
    ...readThisComputerRoom({ nowMs: now }),
  };
  const otherRooms = raw.otherRooms.map((o) => ({
    key: o.key,
    name: o.name,
    ...ageRoom(o.snapshot, now),
  }));

  return {
    ...base,
    now: new Date(now).toISOString(),
    workers: {
      items,
      ...(gone.length ? { gone } : {}),
      counts,
      emptyLabel: 'No worker reported',
    },
    plans,
    room: {
      here: hereRoom,
      others: otherRooms,
    },
  };
}

async function readPresenceBase(now = Date.now()) {
  let records = [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    const u = await readUsageLinesUnion();
    records = (u && u.records) || [];
  } catch { records = []; }
  const sessions = sessionsFromUsage(records);
  const { saves, pairs } = await allSavesAndPairs(now);
  const machinesSeen = [...new Set(saves.map((s) => s.machine))];
  const comp = await computersPayload({ machinesSeen });
  const here = comp._here;
  const hereMachines = new Set(comp.thisComputer.machineIds);
  const savesHere = saves.filter((s) => hereMachines.has(s.machine));
  const addedTools = getSetupTools();
  const { harnessRowLabel } = await import('../brain/harness-names.js');
  const labelOf = (id) => harnessRowLabel(id) || id;
  // v4.13.0: open connections (§1.2), and each save from here credited to ONE
  // row (§6-2: a Claude Code save → the Claude app or Claude Code).
  const connectedRows = await connectedClaudeRows();
  // v4.21.0 (W4 gate fix): an open bridge's row by the same step as its sessions (only the Claude app connected → its Code tab).
  const openList = (await openHere()).map((b) => ({ ...b, harnessId: harnessOfClientApp(b.client, b.app, connectedRows) || b.harnessId }));
  const credited = attributeSaves(savesHere, { sessions, connected: connectedRows });
  // v4.19.1 (F38): a save has ONE name on every screen. A Claude row that stands here only for saves
  // (no session of the log says the app or the terminal) is named by its newest save, never by a guess.
  const { nameOf } = saveNamesFrom({ here: [...hereMachines], sessions, connected: connectedRows });
  const saveLabel = (s) => nameOf({ harness: s.label, at: s.at, machine: s.machine }, labelOf(s.harnessId));
  const seenHere = new Set([...sessions.map((s) => readRowOf(s, { connected: connectedRows })), ...openList.map((b) => b.harnessId)]);
  const rowLabel = (id, saves) => (seenHere.has(id) || !saves.length ? labelOf(id) : saveLabel(saves[0]));
  let reads = null;
  try { reads = await (await import('../brain/project-reads.js')).projectReadsHere({ sessions, connected: connectedRows }); } catch { reads = null; }
  const ids = new Set(addedTools);
  for (const s of sessions) { const h = harnessOfSession(s, savesHere, connectedRows); if (h) ids.add(h); }
  for (const s of credited) if (s.rowId) ids.add(s.rowId);
  for (const b of openList) if (b.harnessId) ids.add(b.harnessId);
  // The Claude app's CHAT: a sub-line of the Claude app's row, never its own
  // row and never a need (C-13; §1.4).
  const chatSession = sessions.filter((s) => isChatAppClient(s.client)).sort((a, b) => b.lastAt - a.lastAt)[0];
  const chat = chatSession && now - chatSession.lastAt <= USED_WINDOW_MS ? { lastUsedAt: new Date(chatSession.lastAt).toISOString() } : null;
  const hereRows = [];
  const idle = [];
  for (const id of ids) {
    const mine = credited.filter((s) => s.rowId === id).sort((a, b) => b.at - a.at);
    const u = inUseOf({ harnessId: id, now, sessions, savesHere: mine, savesHereAnyProject: savesHere, addedTools, openBridges: openList, connected: connectedRows });
    const lastSession = sessions.filter((s) => harnessOfSession(s, savesHere, connectedRows) === id).sort((a, b) => b.lastAt - a.lastAt)[0];
    // H8 (fix round 2): a harness in use on a project it has not SAVED from
    // here (Codex reading exhibit-site) still names that project — its call
    // says which (the usage log's `project`); the domain is the save's when known.
    // The project it LAST named (not the first it ever named in that session).
    const lastNamed = lastSession ? (lastSession.lastProject || lastSession.projects[lastSession.projects.length - 1]) : null;
    // v4.19.0: the call's own domain first: one name can be a project in two domains.
    const lastDomain = lastSession && lastSession.lastProject === lastNamed ? lastSession.lastDomain || null : null;
    const same = (s) => s.project === lastNamed && (!lastDomain || s.domain === lastDomain);
    const proj = lastSession && lastSession.projects.length
      ? (mine.find(same)
        || (saves.find(same) ? { domain: saves.find(same).domain, project: lastNamed } : { domain: lastDomain, project: lastNamed }))
      : (mine[0] || null);
    const savedHere = proj ? mine.find((s) => s.project === proj.project && s.domain === proj.domain) : null;
    const readAt = proj && proj.domain && reads ? reads.at(proj.domain, proj.project, id) : null;
    const extra = {
      // v4.18.0 (§6 amendment): the agent `<scope>/<machine>` of this chip's
      // newest save here, or null when it never saved here.
      agent: mine[0] && mine[0].scope ? `${mine[0].scope}/${mine[0].machine}` : null,
      state: presenceState(u), openNow: u.openNow, openSince: u.openSince,
      place: id === CLAUDE_APP_ROW ? 'Code tab' : null,
      chat: id === CLAUDE_APP_ROW ? chat : null,
      // F14: when it last read that project here (absent when it never did).
      ...(readAt ? { lastReadAt: readAt } : {}),
      // …and when it last saved it here (absent when it never did).
      ...(savedHere ? { lastSavedAt: new Date(savedHere.at).toISOString() } : {}),
    };
    if (u.inUse) {
      hereRows.push({ id, label: rowLabel(id, mine), kind: 'harness', inUseNow: u.inUseNow, lastUsedAt: u.lastUsedAt,
        project: proj ? { domain: proj.domain, project: proj.project } : null, inUse: true, why: u.why, ...extra });
    } else {
      idle.push({ id, label: labelOf(id), lastUsedAt: u.lastUsedAt, ...extra });
    }
  }
  // The chat used with no Claude app row anywhere (its Code tab never used
  // here, not added): the row is listed under Set up later CARRYING the chat
  // line — the chat is still never its own row and never a need.
  if (chat && !ids.has(CLAUDE_APP_ROW)) {
    idle.push({ id: CLAUDE_APP_ROW, label: labelOf(CLAUDE_APP_ROW), lastUsedAt: null, state: 'set-up-later', openNow: false, openSince: null, place: 'Code tab', chat });
  }
  // v4.18.0 (CONTRACT-v4180 §6): each chip's orchestration role and task.
  let orchFacts = { agents: new Map(), events: [], lane: null };
  let laneFactForComputer = () => ({ route: 'backup', laneAt: null });
  let harnessOfAgentId = () => null;
  let presenceOrchHook = null;
  // v4.27.0: a task of ANOTHER project than the one the row names: that project, and when this row last saved (and read)
  // it, so that a card never names one project beside the task of another. Absent when both are the same.
  const taskOnOf = (f, on, mine, id = null) => {
    if (!f || !f.task || !f.domain || !f.project || (on && on.domain === f.domain && on.project === f.project)) return {};
    const sv = mine.find((s) => s.domain === f.domain && s.project === f.project);
    const readAt = id && reads ? reads.at(f.domain, f.project, id) : null;
    return { taskOn: { domain: f.domain, project: f.project, ...(sv ? { lastSavedAt: new Date(sv.at).toISOString() } : {}), ...(readAt ? { lastReadAt: readAt } : {}) } };
  };
  let laneFactsIn = null;
  let people = [];
  let teams = [];
  try {
    const ov = await import('../brain/orchestration-view.js');
    const { harnessOfAgent } = await import('../brain/computers.js');
    orchFacts = await ov.presenceOrchestration(now);
    laneFactsIn = await ov.readLaneInput(orchFacts.lane);
    const shared = await ov.teamsOf(orchFacts.projects);
    people = ov.peopleFrom(shared);
    teams = ov.teamPlacesOf(shared);
    laneFactForComputer = ov.laneFactForComputer;
    harnessOfAgentId = (agent) => harnessOfAgent(agent).id;
    const chipFact = (harnessId, machines, project) => ov.agentForChip(orchFacts, { harnessId, machines, project }, harnessOfAgentId);
    for (const row of hereRows) {
      // The chip's own agent (its newest save here) first; else by harness.
      const own = row.agent && orchFacts.agents.get(row.agent);
      const f = own ? { agent: row.agent, ...own } : chipFact(row.id, comp.thisComputer.machineIds, row.project ? row.project.project : null);
      row.role = f && f.role ? f.role : null;
      row.task = f && f.task ? f.task : null;
      if (f && f.agent) row.agent = f.agent;
      Object.assign(row, taskOnOf(f, row.project, credited.filter((s) => s.rowId === row.id).sort((a, b) => b.at - a.at), row.id));
    }
    presenceOrchHook = chipFact;
  } catch { /* orchestration facts are optional; chips carry nulls */ }
  for (const row of hereRows) { if (!('role' in row)) { row.role = null; row.task = null; } }
  for (const row of idle) { if (!('agent' in row)) row.agent = null; }
  const rank = { 'in-use-now': 0, 'open-now': 1, used: 2, 'set-up-later': 3 };
  hereRows.sort((a, b) => (rank[a.state] - rank[b.state]) || Date.parse(b.lastUsedAt || 0) - Date.parse(a.lastUsedAt || 0));
  // Other computers: only what they saved.
  const others = [];
  for (const g of comp._groups.filter((x) => !x.here)) {
    const n = comp._names.get(g.key) || { name: UNNAMED_COMPUTER };
    // v4.18.0 (P14): each save credited to ONE row by the project page's rule
    // (setup-check.js creditedRowOf ← in-use.js rowOfSave; another computer's
    // save has no session here, so `connected` decides) — one answer on every screen.
    const theirs = attributeSaves(saves.filter((s) => g.machineIds.includes(s.machine)), { sessions: [], connected: connectedRows }).sort((a, b) => b.at - a.at);
    const newestPer = [];
    for (const s of theirs) { if (!newestPer.some((x) => x.rowId === s.rowId)) newestPer.push(s); if (newestPer.length >= 5) break; }
    const other = comp.others.find((o) => o.key === g.key);
    // v4.13.0 (§1.4): what that computer's OWN file said at its last backup
    // (seenAt, open, autoBackup — validated on read; never "live").
    const newestFile = (g.files || []).filter((f) => f && typeof f.seenAt === 'string')
      .sort((a, b) => Date.parse(b.seenAt) - Date.parse(a.seenAt))[0] || null;
    const anyFile = newestFile || (g.files || [])[0] || null;
    const backupAt = [other && other.lastBackupAt, newestFile && newestFile.seenAt]
      .filter((t) => typeof t === 'string' && Number.isFinite(Date.parse(t)))
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
    const lane = laneFactForComputer(g.machineIds, orchFacts.lane);
    // v4.18.0 (P14): "as of" is the NEWEST arrival (shared/as-of.js — the
    // project page's column rule): lane, newest save, backup.
    const saveAt = theirs[0] ? new Date(theirs[0].at).toISOString() : null;
    const arrival = newestArrival({ laneAt: lane.route === 'lane' ? lane.laneAt : null, saveAt, backupAt });
    const asOf = arrival ? arrival.at : null;
    others.push({
      key: g.key, name: n.name, ...(g.cloud ? { cloud: true } : {}), asOf, asOfKind: !arrival ? 'backup' : arrival.kind === 'save' ? 'saves' : arrival.kind,
      // v4.18.0 (§6): how this computer's facts arrive — Backup, or the fast lane.
      route: lane.route, laneAt: lane.laneAt,
      // v4.19.0 (F4, contract §9.1): when its newest change was SENT, and its backup: what shared/arrivals.js takes.
      sentAt: newestOf(lane.route === 'lane' ? g.machineIds.map((m) => ((orchFacts.lane && orchFacts.lane.machines[m]) || {}).sentAt) : [], saveAt),
      // P14 (owner, v4.18.0), the project page's own rule (as-of.js newestArrival): a save that is here came
      // with a backup, so that computer is never "as of its backup" with a time OLDER than its newest save.
      backupAt: (newestArrival({ saveAt, backupAt }) || {}).at || null,
      // what that time is: its newest save (told exactly) or its backup, so a screen never says "backup" over a save's time
      backupKind: (newestArrival({ saveAt, backupAt }) || {}).kind === 'save' ? 'save' : 'backup', named: n.named === true,
      open: newestFile && Array.isArray(newestFile.open) ? newestFile.open.map((h) => ({ harnessId: h, label: labelOf(h) })) : [],
      autoBackup: anyFile && typeof anyFile.autoBackup === 'boolean' ? anyFile.autoBackup : null,
      // Fix round 2 (H1): its newer saves on GitHub, not here yet (Back up now brings them in).
      savesWaiting: other && Array.isArray(other.savesWaiting) ? other.savesWaiting.length : 0,
      saves: newestPer.map((s) => {
        const agentId = s.scope ? `${s.scope}/${s.machine}` : null;
        const own = agentId && orchFacts.agents.get(agentId);
        const f = own ? { agent: agentId, ...own } : presenceOrchHook ? presenceOrchHook(s.harnessId, [s.machine], s.project) : null;
        // harnessId is the credited ROW (the chip Home draws); wroteAs the journal's harness.
        return { harnessId: s.rowId || s.harnessId, wroteAs: s.harnessId, label: saveLabel(s), at: new Date(s.at).toISOString(), domain: s.domain, project: s.project,
          agent: agentId,
          role: f && f.role ? f.role : null, task: f && f.task ? f.task : null,
          ...taskOnOf(f, s, theirs.filter((x) => x.rowId === s.rowId)) };
      }),
    });
  }
  // Pro's 24-hour strip.
  const from = now - 24 * HOUR;
  const sidHarness = new Map(sessions.map((s) => [s.sid, harnessOfSession(s, savesHere, connectedRows)]));
  const strips = new Map();
  for (const r of records) {
    if (!r || typeof r.tool !== 'string') continue;
    const at = Date.parse(r.ts);
    if (!Number.isFinite(at) || at < from || at > now) continue;
    const h = sidHarness.get(r.sid);
    if (!h) continue;
    if (!strips.has(h)) strips.set(h, new Array(24).fill(0));
    strips.get(h)[Math.min(23, Math.floor((at - from) / HOUR))]++;
  }
  const othersStrip = [];
  for (const g of comp._groups.filter((x) => !x.here)) {
    const recent = saves.filter((s) => g.machineIds.includes(s.machine) && s.at >= from);
    const byH = new Map();
    for (const s of recent) { if (!byH.has(s.harnessId)) byH.set(s.harnessId, []); byH.get(s.harnessId).push(new Date(s.at).toISOString()); }
    for (const [harnessId, list] of byH) othersStrip.push({ key: g.key, harnessId, saves: list.sort() });
  }
  let oldest = Infinity;
  for (const r of records) { const t = Date.parse(r && r.ts); if (Number.isFinite(t) && t < oldest) oldest = t; }
  // M6: every project a session here named, with ITS OWN use (never the
  // computer's): { domain, project, inUseNow, lastUsedAt, harnesses }.
  // v4.21.0 (W4 gate fix): one session-to-row step everywhere (connectedRows: only the Claude app → its Code tab).
  const projectUse = projectUseByDomain(sessions, { now, harnessOf: (s) => harnessOfSession(s, savesHere, connectedRows) });
  const projects = [...projectUse.values()].map((e) => {
    const sv = e.domain ? null : saves.find((x) => String(x.project).toLowerCase() === e.project.toLowerCase());
    return { domain: e.domain || (sv ? sv.domain : null), project: e.project, inUseNow: e.inUseNow, lastUsedAt: e.lastUsedAt, harnesses: e.harnesses };
  }).sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
  const workersRaw = await readWorkersForPairs({ pairs, comp, orchFacts, hereMachines, labelOf, now });
  const base = {
    ok: true,
    now: new Date(now).toISOString(),
    projects,
    thisComputer: { key: comp.thisComputer.key, name: comp.thisComputer.name, live: true },
    here: hereRows,
    hereIdle: idle.sort((a, b) => Date.parse(b.lastUsedAt || 0) - Date.parse(a.lastUsedAt || 0)),
    others,
    activity: { from: new Date(from).toISOString(), bucketMs: HOUR, here: [...strips].map(([id, buckets]) => ({ id, buckets })), others: othersStrip },
    logCovers: { from: Number.isFinite(oldest) ? new Date(oldest).toISOString() : null, full14d: Number.isFinite(oldest) && now - oldest >= USED_WINDOW_MS },
    // v4.18.0 (§6): what moved in the last 2 minutes (Home's one authored motion).
    events: keepMoved(
      orchFacts.events.map(({ kind, at, from, to, id }) => ({ kind, at, from, to, id }))
        .concat(backedUpEvent(comp.thisComputer && comp.thisComputer.lastBackupAt, now)),
      now,
    ),
    // v4.21.0: the cloud connector, from this computer's own record (brain/cloud-connector-state.js).
    cloud: await cloudState(),
    // v4.19.0 (F3, F4): the fast lane as shared/arrivals.js takes it, so "kept in step" and the
    // one door "Keep computers in step" are decided in one place.
    lane: { ...(laneFactsIn || { on: false, trouble: null, sentAt: null, checkedAt: null, arrivedAt: null, openSince: null, unread: true }), backupConnected: comp.syncConfigured === true },
    ...(people.length ? { people } : {}),
    // v4.19.0: Home's node per way to travel; absent without a Team project.
    ...(teams.length ? { teams } : {}),
  };
  if (workersRaw) workersRawByPayload.set(base, workersRaw);
  return base;
}

export async function presencePayload(now = Date.now()) {
  return finalizePresence(await readPresenceBase(now), now);
}

/** v4.21.0: a backup that ran in the last 2 minutes is ONE real event (Home's map plays it once). PURE. */
export const BACKED_UP_WINDOW_MS = 2 * 60 * 1000;
const MOVED_MAX = 50;
/** What moved in the last two minutes. Every reader gets all of it: a page plays each event once itself (its key). */
const moved = new Map();   // key → event
let movedDir = null;       // drop held events when the knowledge folder switches
function syncMovedDir() {
  const dir = getDomainsDir();
  if (dir !== movedDir) { moved.clear(); movedDir = dir; }
}
export function keepMoved(list, now = Date.now()) {
  syncMovedDir();
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e.kind !== 'string' || typeof e.at !== 'string' || !Number.isFinite(Date.parse(e.at))) continue;
    const ev = { kind: e.kind, at: e.at, from: e.from ?? null, to: e.to ?? null, id: e.id ?? null };
    moved.set([ev.kind, ev.at, ev.id, ev.from, ev.to].join('|'), ev);
  }
  return movedNow(now);
}
export function movedNow(now = Date.now()) {
  syncMovedDir();
  const live = [];
  for (const [k, ev] of moved) {
    const t = Date.parse(ev.at);
    if (!Number.isFinite(t) || now - t > BACKED_UP_WINDOW_MS) { moved.delete(k); continue; }
    live.push([k, ev, t]);
  }
  live.sort((a, b) => b[2] - a[2]);
  for (const [k] of live.slice(MOVED_MAX)) moved.delete(k);
  return live.slice(0, MOVED_MAX).map(([, ev]) => ({ ...ev }));
}
export function backedUpEvent(lastBackupAt, now = Date.now()) {
  const t = Date.parse(lastBackupAt || '');
  if (!Number.isFinite(t) || now - t > BACKED_UP_WINDOW_MS || t - now > 60 * 1000) return [];
  return [{ kind: 'backed-up', at: new Date(t).toISOString(), from: null, to: null, id: null }];
}
async function cloudState() {
  try { return await cloudConnectorState(); } catch { return { setUp: false }; }
}

let presenceAsks = '';   // the usage log's mark the kept answer was read at
/** An agent asked since (one stat, live-marks.js): the kept answer is from before it. While the same agents go on asking,
 *  an answer up to ASKS_KEPT_MS old is given again; another agent, or one on another project, is never answered from before. */
export const ASKS_KEPT_MS = 10_000;
let presenceWho = '';
function forgetIfAsked(now = Date.now()) {
  const m = asksMark();
  if (m === presenceAsks) return;
  const news = liveMarks({ now }); const who = news.who + news.state; const age = presenceAnswer.age(now);
  if (who === presenceWho && age !== null && age < ASKS_KEPT_MS) return;
  presenceAsks = m; presenceWho = who; presenceAnswer.forget();
}
/** `mark` (v4.27.0): which handoffs and reports this reading knows; GET /api/needs says the same of its rows, so Home sees when one of the two is behind. */
const readMarked = async (now) => { const mark = stateMark(); const base = await readPresenceBase(now); if (base && typeof base === 'object') base.mark = mark; return base; };
/** The presence answer, kept for 60 s: Home's route and the widget (brain/glance.js) read the same one. */
export async function presenceKept(now = Date.now()) {
  forgetIfAsked(now);
  const base = await presenceAnswer.get(() => readMarked(now), now);
  return finalizePresence(base, now);
}

/** Pass-tracked worker items per project, from the same kept presence answer (no second walk). */
export async function passWorkersKept(now = Date.now()) {
  forgetIfAsked(now);
  const base = await presenceAnswer.get(() => readMarked(now), now);
  const raw = base && typeof base === 'object' ? workersRawByPayload.get(base) : null;
  if (!raw || !Array.isArray(raw.entries) || !raw.entries.length) return [];
  const byProject = new Map();
  for (const entry of raw.entries) {
    if (!entry || !entry.domain || !entry.project) continue;
    const key = `${entry.domain}\0${entry.project}`;
    let grp = byProject.get(key);
    if (!grp) {
      grp = { domain: entry.domain, project: entry.project, entries: [] };
      byProject.set(key, grp);
    }
    grp.entries.push({
      worker: entry.raw,
      harnessLabel: entry.harnessLabel,
      taskState: entry.evidence ? entry.evidence.taskState : undefined,
    });
  }
  const out = [];
  for (const grp of byProject.values()) {
    const items = passItemsOf(grp.entries, now);
    if (items.length) out.push({ domain: grp.domain, project: grp.project, items });
  }
  return out;
}

// v4.24.0: did anything change since the last look? Stats and counters only (live-marks.js), every 5 s from a picture on screen.
presenceRouter.get('/marks', (req, res) => { res.json({ ok: true, ...liveMarks() }); });

presenceRouter.get('/', async (req, res) => {
  try {
    const now = Date.now();
    // Events stay for two minutes so a cached read by another route (glance, all-projects) does not swallow them; each page plays an event once by its key.
    forgetIfAsked(now);
    const had = presenceAnswer.peek(now);
    const base = had || await presenceAnswer.get(() => readMarked(now), now);
    res.json({ ...finalizePresence(base, now), events: movedNow(now) });
  } catch (err) {
    console.error('[presence]', err && err.message);
    res.status(500).json({ ok: false, code: 'presence-failed', error: 'The Curator could not read who is working where.' });
  }
});

export default router;

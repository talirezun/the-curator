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
import { Router } from 'express';
import { getDomainsDir, getComputerName, setComputerName, getSetupTools } from '../brain/config.js';
import {
  readComputerFiles, readOwnComputerFile, resolveOwnName, defaultComputerName, osComputerName,
} from '../brain/computers.js';
import { groupComputers2, computerNames, installIdOfMachine } from '../public/next/shared/machine-name.js';
import { inUseOf, sessionsFromUsage, harnessOfSession, isChatAppClient, USED_WINDOW_MS, IN_USE_NOW_MS } from '../brain/in-use.js';

export const presenceRouter = Router();
const router = Router();

let _presenceCache = { at: 0, value: null };
export function invalidatePresence() { _presenceCache = { at: 0, value: null }; _machinesCache = { at: 0, value: null }; }
/** TEST-ONLY: plant a cached presence answer / ask whether one is held. */
export function __setPresenceCacheForTest(value) { _presenceCache = { at: Date.now(), value }; }
export function __presenceCacheHeld() { return !!_presenceCache.value; }
const PRESENCE_TTL_MS = 60 * 1000;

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

/** Every save of every project (≤ 200 projects × the scope index), grouped. */
async function allSaves() {
  const ws = await import('../brain/working-state.js');
  let projects = [];
  try { const r = await ws.listAllProjects(); projects = (r && r.projects) || r || []; } catch { projects = []; }
  if (!Array.isArray(projects)) projects = [];
  const out = [];
  const { normaliseHarness } = await import('../brain/harness-names.js');
  for (const p of projects.slice(0, 200)) {
    let idx;
    try { idx = await ws.listWorkingScopes(p.domain, { project: p.project, withSaveTimes: true }); } catch { continue; }
    for (const pair of (idx && idx.ok && idx.scopes) || []) {
      const times = Array.isArray(pair.saveTimes) ? pair.saveTimes : [];
      const hs = Array.isArray(pair.saveHarnesses) ? pair.saveHarnesses : [];
      for (let i = 0; i < times.length; i++) {
        let h = null;
        try { const n = normaliseHarness(hs[i] ?? pair.harness ?? ''); h = n && n.id ? n.id : null; } catch { h = null; }
        if (!h || !Number.isFinite(times[i])) continue;
        out.push({ at: times[i], harnessId: h, label: hs[i] || pair.harness || h, domain: p.domain, project: p.project, machine: pair.machine });
      }
    }
  }
  return out;
}

function groupsFor({ files, here, trailers, machinesSeen, hereName }) {
  const groups = groupComputers2({
    files, installIdsHere: here.installIds, machinesSeen: [...here.machineIds, ...machinesSeen],
    installIdsSeen: Object.keys((trailers && trailers.lastBackupAt) || {}),
  });
  return { groups, names: computerNames(groups, { hereName }) };
}

async function computersPayload({ machinesSeen = [] } = {}) {
  const domainsDir = getDomainsDir();
  const [files, here, sf, osName] = await Promise.all([readComputerFiles(domainsDir), hereFacts(), syncFacts(), osComputerName()]);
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
  const others = [];
  for (const g of groups.filter((x) => !x.here)) {
    const n = names.get(g.key) || { name: 'A computer', named: false };
    const last = lastOf(g);
    const platform = (g.files.find((f) => f.platform) || {}).platform || null;
    const isTheirs = (seg) => g.machineIds.includes(seg) || g.installIds.includes(installIdOfMachine(seg));
    // H2: the changes sent to GitHub since this computer's last backup commit (null: not known).
    let waitingForIt = null;
    if (sf.configured && last.sha) { try { waitingForIt = await sf.sync.changesWaitingFor(last.sha); } catch { waitingForIt = null; } }
    others.push({
      key: g.key, name: n.name, nameSource: (g.files.find((f) => f.nameSource === 'user') ? 'user' : (g.files.length ? 'default' : null)),
      platform, installIds: g.installIds, machineIds: g.machineIds, named: n.named,
      lastBackupAt: last.at, lastBackupKnown: !!last.at,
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
// Cached 60 s like presence; invalidatePresence() forgets it.
let _machinesCache = { at: 0, value: null };
async function machinesSeenFromSaves() {
  if (_machinesCache.value && Date.now() - _machinesCache.at < PRESENCE_TTL_MS) return _machinesCache.value;
  let value = [];
  try { value = [...new Set((await allSaves()).map((s) => s.machine).filter((m) => typeof m === 'string' && m))]; } catch { value = []; }
  _machinesCache = { at: Date.now(), value };
  return value;
}

/** The GET /api/computers payload, for other routes (the Backup overview). */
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

export async function presencePayload(now = Date.now()) {
  let records = [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    const u = await readUsageLinesUnion();
    records = (u && u.records) || [];
  } catch { records = []; }
  const sessions = sessionsFromUsage(records);
  const saves = await allSaves();
  const machinesSeen = [...new Set(saves.map((s) => s.machine))];
  const comp = await computersPayload({ machinesSeen });
  const here = comp._here;
  const hereMachines = new Set(comp.thisComputer.machineIds);
  const savesHere = saves.filter((s) => hereMachines.has(s.machine));
  const addedTools = getSetupTools();
  const { normaliseHarness } = await import('../brain/harness-names.js');
  const labelOf = (id) => { try { const n = normaliseHarness(id); return (n && n.label) || id; } catch { return id; } };
  const ids = new Set(addedTools);
  for (const s of sessions) { const h = harnessOfSession(s, savesHere); if (h) ids.add(h); }
  for (const s of savesHere) ids.add(s.harnessId);
  const hereRows = [];
  const idle = [];
  for (const id of ids) {
    const mine = savesHere.filter((s) => s.harnessId === id).sort((a, b) => b.at - a.at);
    const u = inUseOf({ harnessId: id, now, sessions, savesHere: mine, savesHereAnyProject: savesHere, addedTools });
    const lastSession = sessions.filter((s) => harnessOfSession(s, savesHere) === id).sort((a, b) => b.lastAt - a.lastAt)[0];
    // H8 (fix round 2): a harness in use on a project it has not SAVED from
    // here (Codex reading exhibit-site) still names that project — its call
    // says which (the usage log's `project`); the domain is the save's when known.
    const proj = lastSession && lastSession.projects.length
      ? (mine.find((s) => lastSession.projects.includes(s.project))
        || (saves.find((s) => s.project === lastSession.projects[0]) ? { domain: saves.find((s) => s.project === lastSession.projects[0]).domain, project: lastSession.projects[0] } : { domain: null, project: lastSession.projects[0] }))
      : (mine[0] || null);
    if (u.inUse) {
      hereRows.push({ id, label: labelOf(id), kind: 'harness', inUseNow: u.inUseNow, lastUsedAt: u.lastUsedAt,
        project: proj ? { domain: proj.domain, project: proj.project } : null, inUse: true, why: u.why });
    } else {
      idle.push({ id, label: labelOf(id), lastUsedAt: u.lastUsedAt });
    }
  }
  // Chat apps (C-13): used within 14 days, their own row kind; never a harness.
  const chat = sessions.filter((s) => isChatAppClient(s.client)).sort((a, b) => b.lastAt - a.lastAt)[0];
  if (chat && now - chat.lastAt <= USED_WINDOW_MS) {
    hereRows.push({ id: chat.client, label: chat.client === 'claude-desktop' ? 'Claude app' : chat.client, kind: 'chat-app',
      inUseNow: now - chat.lastAt <= IN_USE_NOW_MS, lastUsedAt: new Date(chat.lastAt).toISOString(), project: null, inUse: true, why: 'used' });
  }
  hereRows.sort((a, b) => (b.inUseNow ? 1 : 0) - (a.inUseNow ? 1 : 0) || Date.parse(b.lastUsedAt || 0) - Date.parse(a.lastUsedAt || 0));
  // Other computers: only what they saved.
  const others = [];
  for (const g of comp._groups.filter((x) => !x.here)) {
    const n = comp._names.get(g.key) || { name: 'A computer' };
    const theirs = saves.filter((s) => g.machineIds.includes(s.machine)).sort((a, b) => b.at - a.at);
    const newestPer = [];
    for (const s of theirs) { if (!newestPer.some((x) => x.harnessId === s.harnessId)) newestPer.push(s); if (newestPer.length >= 5) break; }
    const other = comp.others.find((o) => o.key === g.key);
    const asOf = other && other.lastBackupAt ? other.lastBackupAt : (theirs[0] ? new Date(theirs[0].at).toISOString() : null);
    others.push({
      key: g.key, name: n.name, asOf, asOfKind: other && other.lastBackupAt ? 'backup' : 'saves',
      // Fix round 2 (H1): its newer saves on GitHub, not here yet (Back up now brings them in).
      savesWaiting: other && Array.isArray(other.savesWaiting) ? other.savesWaiting.length : 0,
      saves: newestPer.map((s) => ({ harnessId: s.harnessId, label: labelOf(s.harnessId), at: new Date(s.at).toISOString(), domain: s.domain, project: s.project })),
    });
  }
  // Pro's 24-hour strip.
  const from = now - 24 * HOUR;
  const sidHarness = new Map(sessions.map((s) => [s.sid, harnessOfSession(s, savesHere)]));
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
  return {
    ok: true,
    now: new Date(now).toISOString(),
    thisComputer: { key: comp.thisComputer.key, name: comp.thisComputer.name, live: true },
    here: hereRows,
    hereIdle: idle.sort((a, b) => Date.parse(b.lastUsedAt || 0) - Date.parse(a.lastUsedAt || 0)),
    others,
    activity: { from: new Date(from).toISOString(), bucketMs: HOUR, here: [...strips].map(([id, buckets]) => ({ id, buckets })), others: othersStrip },
    logCovers: { from: Number.isFinite(oldest) ? new Date(oldest).toISOString() : null, full14d: Number.isFinite(oldest) && now - oldest >= USED_WINDOW_MS },
  };
}

presenceRouter.get('/', async (req, res) => {
  try {
    const now = Date.now();
    if (_presenceCache.value && now - _presenceCache.at < PRESENCE_TTL_MS) return res.json(_presenceCache.value);
    const v = await presencePayload(now);
    _presenceCache = { at: now, value: v };
    res.json(v);
  } catch (err) {
    console.error('[presence]', err && err.message);
    res.status(500).json({ ok: false, code: 'presence-failed', error: 'The Curator could not read who is working where.' });
  }
});

export default router;

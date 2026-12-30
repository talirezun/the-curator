/**
 * src/brain/continue-agent.js: THE FACTS behind "Continue…" (v4.24.0). Read when the panel opens, never on a timer:
 * who saved this project last and where, which agents are in use on this computer, the project's folder here, and whether
 * a newer handoff waits on GitHub. It reads and never writes; every part that cannot be read is left out, not guessed.
 */
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { getProjectRepo } from './config.js';
import * as workingState from './working-state.js';
import { KNOWN_HARNESS_IDS, normaliseHarness } from './harness-names.js';
import { labOf } from './computers.js';
import { installIdOfMachine, isCloudMachine } from '../public/next/shared/machine-name.js';
import { PHONE_AND_WEB } from '../public/next/shared/words.js';
import { openable } from './agent-links.js';
import { notUsedIn } from './not-used.js';

const iso = (t) => { const x = typeof t === 'number' ? t : Date.parse(t || ''); return Number.isFinite(x) ? new Date(x).toISOString() : null; };
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const CLOUD_APPS = { claude: 'Claude', chatgpt: 'ChatGPT' };
export const OTHERS_WINDOW_MS = 2 * 60 * 60 * 1000;
const OTHERS_MAX = 5;
const SAME_SAVE_MS = 60 * 1000;

function sameAgent(a, b) {
  const sa = str(a).toLowerCase();
  const sb = str(b).toLowerCase();
  if (!sa || !sb) return false;
  if (sa === sb) return true;
  const ha = normaliseHarness(sa);
  const hb = normaliseHarness(sb);
  return !!(ha && hb && ha.id && ha.id === hb.id);
}

/** Who else saved in THIS project in the last 2 hours, from the presence answer already in hand. PURE. */
export function othersOf(p, domain, project, last, now = Date.now()) {
  if (!p || typeof p !== 'object' || !domain || !project) return [];
  const validAt = (v) => {
    if (typeof v !== 'string' || !v) return null;
    const ms = Date.parse(v);
    return Number.isFinite(ms) && ms <= now && now - ms <= OTHERS_WINDOW_MS ? ms : null;
  };
  const out = [];
  for (const person of Array.isArray(p.people) ? p.people : []) {
    if (!person || typeof person !== 'object' || person.confirmation === 'never') continue;
    const personName = str(person.name) || null;
    for (const s of Array.isArray(person.saves) ? person.saves : []) {
      if (!s || typeof s !== 'object' || s.domain !== domain || s.project !== project) continue;
      const ms = validAt(s.at);
      if (ms === null) continue;
      out.push({ person: personName, name: str(s.label) || str(s.harnessId), computer: null, here: false, at: new Date(ms).toISOString(), ms, cloud: false });
    }
  }
  for (const c of Array.isArray(p.others) ? p.others : []) {
    if (!c || typeof c !== 'object') continue;
    const comp = str(c.name) || null;
    const cloud = c.cloud === true || comp === PHONE_AND_WEB;
    for (const s of Array.isArray(c.saves) ? c.saves : []) {
      if (!s || typeof s !== 'object' || s.domain !== domain || s.project !== project) continue;
      const ms = validAt(s.at);
      if (ms === null) continue;
      out.push({ person: null, name: str(s.label) || str(s.harnessId), computer: comp, here: false, at: new Date(ms).toISOString(), ms, cloud });
    }
  }
  for (const r of Array.isArray(p.here) ? p.here : []) {
    if (!r || typeof r !== 'object' || r.state === 'chat') continue;
    if (!r.project || typeof r.project !== 'object' || r.project.project !== project || (r.project.domain && r.project.domain !== domain)) continue;
    const ms = validAt(r.lastSavedAt);
    if (ms === null) continue;
    out.push({ person: null, name: str(r.label) || str(r.id), computer: null, here: true, at: new Date(ms).toISOString(), ms, cloud: false });
  }
  const lastMs = last ? Date.parse(last.at || '') : NaN;
  const isLast = (e) => {
    if (!last || e.person || !Number.isFinite(lastMs) || Math.abs(e.ms - lastMs) > SAME_SAVE_MS) return false;
    if (e.cloud && last.here === false && last.computer === PHONE_AND_WEB) return sameAgent(e.name, last.name);
    const samePc = e.here ? last.here === true : last.here === false && (e.computer || '') === (last.computer || '');
    return samePc && sameAgent(e.name, last.name);
  };
  return out.filter((e) => !isLast(e))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, OTHERS_MAX)
    .map(({ person, name, computer, here, at }) => ({ person, name, computer, here, at }));
}

/** The newest save of the project, named as every screen names it; null before the first. */
async function lastOf(domain, project, here) {
  const idx = await workingState.listWorkingScopes(domain, { project, withSaveTimes: true });
  const pairs = (idx && idx.ok && idx.scopes) || [];
  const at = (p) => Math.max(0, Date.parse(p.writtenAt || '') || 0, ...(Array.isArray(p.saveTimes) ? p.saveTimes : []));
  const p = workingState.workFirst(pairs).slice().sort((a, b) => at(b) - at(a))[0];
  if (!p || !at(p)) return null;
  const agent = p.scope + '/' + p.machine;
  const h = normaliseHarness(p.harness || (isCloudMachine(p.machine) ? p.scope : '') || '');
  const cloud = isCloudMachine(p.machine) && h && Object.hasOwn(CLOUD_APPS, h.id) && CLOUD_APPS[h.id];
  const known = h && (KNOWN_HARNESS_IDS.includes(h.id) || cloud) ? h : null;   // a free name an agent typed is never repeated to another agent
  const n = (await (await import('./orchestration-view.js')).namesFor([{ agent, harness: p.harness, lastSaved: iso(at(p)) }])).get(agent) || {};
  const isHere = here.machineIds.includes(p.machine) || here.installIds.includes(installIdOfMachine(p.machine));
  return { name: known ? cloud || n.harnessLabel || h.label : null, lab: labOf({ harness: known ? h.id : null, model: p.model }), at: iso(at(p)), here: isHere, computer: isHere ? null : n.computer || null };
}

/** The other computers whose newer handoffs of THIS project GitHub holds and nobody brought in yet, by name.
 *  null: not known (GitHub could not be asked, or its last answer is too old). An empty list is an answer. */
async function waitingOf(domain, project, comp, now) {
  const { readRemoteIncoming, REMOTE_OBSERVATION_MAX_AGE_MS } = await import('./tray-summary.js');
  const { incomingMachine } = await import('./setup-check.js');
  if (comp.syncConfigured !== true || !(comp.others || []).length) return [];   // no other computer to wait for
  const inc = readRemoteIncoming(now);
  const last = Date.parse((comp.thisComputer && comp.thisComputer.lastBackupAt) || '');
  // A backup forgets the answer from before it: what GitHub had then is here.
  if (!inc) return Number.isFinite(last) && now - last < REMOTE_OBSERVATION_MAX_AGE_MS ? [] : null;
  if (!inc.ok) return null;
  if (Number.isFinite(last) && last > Date.parse(inc.checkedAt || '')) return [];   // read before the last backup: it is here by now
  const arrived = await (await import('./lane-arrived.js')).arrivedByLane(inc.files);
  const machines = [...new Set(inc.files.filter((f) => !arrived.has(f)).map((f) => incomingMachine(f, domain, project)).filter(Boolean))];
  const names = machines.map((m) => (isCloudMachine(m) ? PHONE_AND_WEB : ((comp.others || []).find((o) => (o.machineIds || []).includes(m) || (o.installIds || []).includes(installIdOfMachine(m))) || {}).name || ''));
  return [...new Set(names)];
}

/** @returns the panel's facts. `folderPath` stays on the server; the page gets the folder's own name. */
export async function continueFacts(domain, project, { now = Date.now(), presence = null, computers = null } = {}) {
  const routes = presence && computers ? null : await import('../routes/computers.js');
  const [p, comp] = await Promise.all([presence || routes.presenceKept(now), computers || routes.readComputers()]);
  const me = (comp && comp.thisComputer) || {};
  const here = { machineIds: me.machineIds || [], installIds: me.installIds || [] };
  const repo = getProjectRepo(domain, project);
  let folderPath = null;
  try { if (repo && statSync(repo).isDirectory()) folderPath = repo; } catch { folderPath = null; }
  const rows = ((p && p.here) || []).filter((r) => r && r.id && r.state !== 'chat');
  const opens = folderPath ? await openable(rows.map((r) => r.id)) : new Set();
  const away = (await notUsedIn(domain, project)).hidden;
  const [last, waiting] = await Promise.all([lastOf(domain, project, here).catch(() => undefined), waitingOf(domain, project, comp || {}, now).catch(() => null)]);
  const others = othersOf(p, domain, project, last || null, now);
  return {
    ok: true, domain, project, last: last || null, ...(last === undefined ? { lastUnread: true } : {}), waiting: waiting || [], ...(waiting ? {} : { waitingUnknown: true }),
    others,
    folder: folderPath ? path.basename(folderPath) : null, folderSet: !!repo, git: !!folderPath && existsSync(path.join(folderPath, '.git')), folderPath,
    agents: rows.map((r) => ({
      id: r.id, name: r.label, ...(away.has(r.id) ? { notUsed: true } : {}), lab: labOf({ harness: r.id }), live: r.inUseNow === true, usedAt: r.lastUsedAt || r.lastReadAt || r.lastSavedAt || null,
      onThis: !!(r.project && r.project.project === project && (!r.project.domain || r.project.domain === domain)), opens: opens.has(r.id),
    })),
  };
}

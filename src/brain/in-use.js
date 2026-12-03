/**
 * src/brain/in-use.js — v4.12.0 (C-3 · C-13): is an agent harness "in use" on
 * THIS computer? ONE pure function, no I/O. It decides what reads as ◆ (needs
 * you) and what goes to the quiet "Set up later" row — never what is hidden.
 *
 *   inUse = used here within 14 days (a tool call in the usage log)
 *        || saved THIS project from here within 30 days
 *        || added here through the app (setupTools)
 *   why   = the first true clause, in that order.
 *
 * Attribution of a usage-log session to a harness is DISPLAY ONLY: its
 * self-reported `client` label through CLIENT_TO_HARNESS; a session labelled
 * `other`/null takes the harness of a save made on this computer within ±2 s of
 * one of its save_working_state calls. `claude-desktop` is a chat app (C-13):
 * it never counts toward any harness. Nothing in mcp/ reads `client`
 * (test-mcp-usage.js §11).
 */

export const USED_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
export const SAVED_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const IN_USE_NOW_MS = 10 * 60 * 1000;
export const SAME_SESSION_SLACK_MS = 2000;

/**
 * Every canonical id mcp-clients.js can write → an adapter id
 * (harness-adapters.js), or { chatApp: true }. Cross-checked against the
 * module by test-in-use.js (a dumb control: every CLIENT_IDS entry is a key).
 */
export const CLIENT_TO_HARNESS = Object.freeze({
  'claude-code': 'claude-code',
  'claude-desktop': Object.freeze({ chatApp: true }),
  cline: 'cline',
  codex: 'codex',
  copilot: 'copilot-cli',
  cursor: 'cursor',
  dsh: 'dsh',
  'gemini-cli': 'gemini-cli',
  goose: 'goose',
  kilo: 'kilo',
  opencode: 'opencode',
  windsurf: 'windsurf',
  zed: 'zed',
});

export const SAVE_TOOL = 'save_working_state';

/** The adapter id a client label maps to, or null (unknown, other, or a chat app). */
export function harnessOfClient(client) {
  if (typeof client !== 'string') return null;
  const v = Object.prototype.hasOwnProperty.call(CLIENT_TO_HARNESS, client) ? CLIENT_TO_HARNESS[client] : null;
  return typeof v === 'string' ? v : null;
}
export function isChatAppClient(client) {
  const v = typeof client === 'string' && Object.prototype.hasOwnProperty.call(CLIENT_TO_HARNESS, client) ? CLIENT_TO_HARNESS[client] : null;
  return !!(v && typeof v === 'object' && v.chatApp);
}

/**
 * Raw usage-log records → sessions `{ sid, client, firstAt, lastAt, projects, saveAts }`
 * (ms). Pure. Tool lines carry {ts, tool, sid, project}; a session line {ev:'session', sid, client}.
 */
export function sessionsFromUsage(records) {
  const list = Array.isArray(records) ? records : (records && records.records) || [];
  const by = new Map();
  for (const r of list) {
    if (!r || typeof r !== 'object' || typeof r.sid !== 'string') continue;
    const at = Date.parse(r.ts);
    if (!Number.isFinite(at)) continue;
    let s = by.get(r.sid);
    if (!s) { s = { sid: r.sid, client: null, firstAt: at, lastAt: at, projects: new Set(), saveAts: [], calls: 0 }; by.set(r.sid, s); }
    if (r.ev === 'session') {
      if (typeof r.client === 'string' && r.client) s.client = r.client;
      continue;
    }
    if (typeof r.tool !== 'string') continue;
    s.calls++;
    if (at < s.firstAt) s.firstAt = at;
    if (at > s.lastAt) s.lastAt = at;
    if (typeof r.project === 'string' && r.project) s.projects.add(r.project);
    if (r.tool === SAVE_TOOL) s.saveAts.push(at);
  }
  return [...by.values()].filter((s) => s.calls > 0).map((s) => ({ ...s, projects: [...s.projects] }));
}

/** The harness a session is attributed to on this computer (display only), or null. */
export function harnessOfSession(session, savesHereAnyProject = []) {
  if (!session) return null;
  if (isChatAppClient(session.client)) return null;
  const direct = harnessOfClient(session.client);
  if (direct) return direct;
  // `other` / null: a save made here within ±2 s of one of its save calls names it.
  for (const t of session.saveAts || []) {
    for (const sv of savesHereAnyProject || []) {
      const at = typeof sv.at === 'number' ? sv.at : Date.parse(sv.at);
      if (Number.isFinite(at) && Math.abs(at - t) <= SAME_SESSION_SLACK_MS && typeof sv.harnessId === 'string' && sv.harnessId) return sv.harnessId;
    }
  }
  return null;
}

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/**
 * @returns {{ inUse, why, inUseNow, lastUsedAt, lastSavedAt }}
 */
export function inUseOf({ harnessId, project = null, now, sessions = [], savesHere = [], savesHereAnyProject = [], addedTools = [] } = {}) {
  const nowMs = typeof now === 'number' ? now : Date.now();
  let lastUsed = -Infinity;
  for (const s of sessions || []) {
    if (harnessOfSession(s, savesHereAnyProject) !== harnessId) continue;
    if (s.lastAt > lastUsed) lastUsed = s.lastAt;
  }
  let lastSaved = -Infinity;
  for (const sv of savesHere || []) {
    if (sv.harnessId !== harnessId) continue;
    const at = typeof sv.at === 'number' ? sv.at : Date.parse(sv.at);
    if (Number.isFinite(at) && at > lastSaved) lastSaved = at;
  }
  const used = Number.isFinite(lastUsed) && nowMs - lastUsed <= USED_WINDOW_MS;
  const saved = Number.isFinite(lastSaved) && nowMs - lastSaved <= SAVED_WINDOW_MS;
  const added = Array.isArray(addedTools) && addedTools.includes(harnessId);
  const why = used ? 'used' : saved ? 'saved' : added ? 'added' : null;
  return {
    inUse: why !== null,
    why,
    inUseNow: Number.isFinite(lastUsed) && nowMs - lastUsed <= IN_USE_NOW_MS,
    lastUsedAt: Number.isFinite(lastUsed) ? iso(lastUsed) : null,
    lastSavedAt: Number.isFinite(lastSaved) ? iso(lastSaved) : null,
  };
}

/** Saves from this project's scope index made by THIS computer's machine ids: [{at, harnessId}]. */
export function savesFromPairs(pairs, machineIds, normalise = (h) => h) {
  const mine = new Set(machineIds || []);
  const out = [];
  for (const p of pairs || []) {
    if (!p || !mine.has(p.machine)) continue;
    const times = Array.isArray(p.saveTimes) ? p.saveTimes : [];
    const hs = Array.isArray(p.saveHarnesses) ? p.saveHarnesses : [];
    for (let i = 0; i < times.length; i++) {
      const h = normalise(hs[i] ?? p.harness ?? null);
      if (typeof h === 'string' && h && Number.isFinite(times[i])) out.push({ at: times[i], harnessId: h });
    }
  }
  return out;
}

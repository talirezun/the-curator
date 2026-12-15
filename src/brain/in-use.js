/**
 * src/brain/in-use.js — v4.12.0 (C-3 · C-13): is an agent harness "in use" on
 * THIS computer? ONE pure function, no I/O. It decides what reads as ◆ (needs
 * you) and what goes to the quiet "Set up later" row — never what is hidden.
 *
 *   inUse = OPEN now (v4.13.0: its connection to The Curator is running here)
 *        || used here within 14 days (a tool call in the usage log)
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
 * v4.17.1 (owner A32, 2026-12-14): how long an agent harness whose my-curator
 * entry is NOT found stays quiet ("Connected · entry not found", never
 * counted). Only while it still calls The Curator: its LAST usage-log line on
 * this computer is within this window. After it, the harness is a Setup need,
 * "<Agent> lost its connection · Reconnect". (When the entry vanished is not
 * recorded anywhere, so "no call for 3 days" is the measurable form.) This
 * replaces the 14-day "used here" window FOR THIS STATE ONLY; USED_WINDOW_MS
 * keeps its other uses.
 */
export const ENTRY_QUIET_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The harness's last usage-log line on this computer (ms), or null, from
 * sessionStampsById's `{used, started}` (keyed by client label): every client
 * that maps to `harnessId`, and the id itself. Pure.
 */
export function lastCallMsOf(stamps, harnessId) {
  if (!stamps || typeof harnessId !== 'string') return null;
  const keys = new Set([harnessId]);
  for (const [client, h] of Object.entries(CLIENT_TO_HARNESS)) if (h === harnessId) keys.add(client);
  let best = 0;
  for (const k of keys) {
    for (const part of [stamps.used, stamps.started]) {
      const t = part && typeof part[k] === 'string' ? Date.parse(part[k]) : NaN;
      if (Number.isFinite(t) && t > best) best = t;
    }
  }
  return best > 0 ? best : null;
}

/**
 * THE ONE DECISION (A32): with its entry not found, does this harness still
 * call The Curator here (quiet), or has it lost its connection (a need)?
 * → true iff its last call is at most ENTRY_QUIET_MS old. Pure.
 */
export function stillCallsHere(lastCallMs, nowMs) {
  return Number.isFinite(lastCallMs) && lastCallMs > 0 && nowMs - lastCallMs <= ENTRY_QUIET_MS;
}

/**
 * A32: with its entry not found, has this harness LOST its connection here —
 * the Setup need "<Agent> lost its connection" · Reconnect? It called here
 * before, no longer within ENTRY_QUIET_MS, Setup can connect it by itself
 * (`automatic`, R1: a need is resolved by its button), and it is still
 * present here (its own settings file, or a call within USED_WINDOW_MS).
 * ONE predicate for Setup's overview and the project page. Pure.
 */
export function lostConnectionHere({ lastCallMs, nowMs, automatic, ownFileHere = false } = {}) {
  if (!Number.isFinite(lastCallMs) || lastCallMs <= 0 || automatic !== true) return false;
  if (stillCallsHere(lastCallMs, nowMs)) return false;
  return ownFileHere === true || nowMs - lastCallMs <= USED_WINDOW_MS;
}

/**
 * v4.19.0 (F17): THE PROOF that a harness reached The Curator on this computer,
 * one answer for Setup and the project page. A client label alone is not
 * enough: Antigravity's connection reports `other`, so the label stamps never
 * name it although it saves here. The newest of
 *   (a) its last line by client label (lastCallMsOf),
 *   (b) a session attributed to it (its client, its parent app, or a save made
 *       within the same seconds: harnessOfSession),
 *   (c) a save from this computer credited to it (attributeSaves) — a save IS
 *       a session.
 * → { lastAt, savedAt } (ms or null). Pure. A wider proof (a successful read of
 * a project) is one more clause here, and every caller follows.
 */
export function proofHereOf({ stamps = null, sessions = [], saves = [], connected = [] } = {}, harnessId) {
  let lastAt = lastCallMsOf(stamps, harnessId);
  let savedAt = null;
  const later = (a, b) => (Number.isFinite(b) && (a === null || b > a) ? b : a);
  for (const s of sessions || []) if (harnessOfSession(s, saves) === harnessId) lastAt = later(lastAt, s.lastAt);
  for (const sv of attributeSaves(saves, { sessions, connected })) {
    if (sv.rowId !== harnessId) continue;
    savedAt = later(savedAt, typeof sv.at === 'number' ? sv.at : Date.parse(sv.at));
  }
  return { lastAt: later(lastAt, savedAt), savedAt };
}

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
 * v4.13.0 (N-6): the Claude app's agent row. Its CHAT reports `claude-desktop`
 * as its client (a chat app, never a harness); its Code tab reports a name not
 * yet observed (`other`) from a bridge whose PARENT APP is the Claude app — so
 * `app: claude-desktop` with a non-chat client is this row.
 */
export const CLAUDE_APP_ROW = 'claude-desktop';
export const CLAUDE_CODE_ROW = 'claude-code';

/**
 * Steps 1–2 of the attribution order (CONTRACT §1.3), from a client label and
 * the bridge's parent `app` (both already allow-listed): (1) a canonical
 * client → its harness (the chat → null, never a harness); (2) the parent app
 * → its row (`claude-desktop` = the Claude app row); `other`/absent → null.
 */
export function harnessOfClientApp(client, app) {
  if (isChatAppClient(client)) return null;
  const direct = harnessOfClient(client);
  if (direct) return direct;
  if (typeof app === 'string' && app && app !== 'other') return app;
  return null;
}

/**
 * Raw usage-log records → sessions `{ sid, client, app, pid, firstAt, lastAt, projects, saveAts }`
 * (ms). Pure. Tool lines carry {ts, tool, sid, project}; a session line {ev:'session', sid, client, app}.
 */
export function sessionsFromUsage(records) {
  const list = Array.isArray(records) ? records : (records && records.records) || [];
  const by = new Map();
  for (const r of list) {
    if (!r || typeof r !== 'object' || typeof r.sid !== 'string') continue;
    const at = Date.parse(r.ts);
    if (!Number.isFinite(at)) continue;
    let s = by.get(r.sid);
    if (!s) { s = { sid: r.sid, client: null, app: null, pid: null, firstAt: at, lastAt: at, projects: new Set(), lastProject: null, saveAts: [], calls: 0 }; by.set(r.sid, s); }
    if (r.ev === 'session') {
      if (typeof r.client === 'string' && r.client) s.client = r.client;
      if (typeof r.app === 'string' && r.app) s.app = r.app;
      if (Number.isInteger(r.pid)) s.pid = r.pid;
      continue;
    }
    if (typeof r.tool !== 'string') continue;
    s.calls++;
    if (at < s.firstAt) s.firstAt = at;
    if (at > s.lastAt) s.lastAt = at;
    if (typeof r.project === 'string' && r.project) { s.projects.add(r.project); s.lastProject = r.project; }
    if (r.tool === SAVE_TOOL) s.saveAts.push(at);
  }
  return [...by.values()].filter((s) => s.calls > 0).map((s) => ({ ...s, projects: [...s.projects] }));
}

/**
 * The harness a session is attributed to on this computer (display only), or
 * null. THE ORDER (CONTRACT §1.3): (1) its canonical client; (2) its bridge's
 * parent app; (3) a save made here within ±2 s of one of its save calls.
 */
export function harnessOfSession(session, savesHereAnyProject = []) {
  if (!session) return null;
  if (isChatAppClient(session.client)) return null;
  const byClientOrApp = harnessOfClientApp(session.client, session.app);
  if (byClientOrApp) return byClientOrApp;
  // `other` / null and no app: a save made here within ±2 s of one of its save calls names it.
  for (const t of session.saveAts || []) {
    for (const sv of savesHereAnyProject || []) {
      const at = typeof sv.at === 'number' ? sv.at : Date.parse(sv.at);
      if (Number.isFinite(at) && Math.abs(at - t) <= SAME_SESSION_SLACK_MS && typeof sv.harnessId === 'string' && sv.harnessId) return sv.harnessId;
    }
  }
  return null;
}

/**
 * §6-2 (SETTLED): the ROW a save from THIS computer is credited to. Only a
 * save the journal names `claude-code` can belong to either Claude row (the
 * Claude app's Code tab and the Claude Code CLI both write `claude-code`);
 * every other save keeps its harness. For a `claude-code` save:
 *   (a) a session of this computer's log with a save call within ±2 s of it,
 *       attributed by client/app to one of the two rows → that row;
 *   (b) else the row whose bridge from this computer was seen most recently
 *       BEFORE the save (by client/app) → that row;
 *   (c) else the row that is connected here (both connected → the Claude app,
 *       the place the owner works; neither → Claude Code, the journal's word).
 * Never both. Pure; `connected` lists the row ids set up on this computer.
 */
export function rowOfSave(save, { sessions = [], connected = [] } = {}) {
  const h = save && typeof save.harnessId === 'string' ? save.harnessId : null;
  if (h !== CLAUDE_CODE_ROW) return h;
  const at = typeof save.at === 'number' ? save.at : Date.parse(save.at);
  const rows = new Set([CLAUDE_CODE_ROW, CLAUDE_APP_ROW]);
  if (Number.isFinite(at)) {
    for (const s of sessions || []) {
      const r = harnessOfClientApp(s.client, s.app);
      if (!rows.has(r)) continue;
      if ((s.saveAts || []).some((t) => Math.abs(t - at) <= SAME_SESSION_SLACK_MS)) return r;
    }
    let best = null;
    let bestAt = -Infinity;
    for (const s of sessions || []) {
      const r = harnessOfClientApp(s.client, s.app);
      if (!rows.has(r) || !Number.isFinite(s.firstAt) || s.firstAt > at) continue;
      if (s.firstAt > bestAt) { best = r; bestAt = s.firstAt; }
    }
    if (best) return best;
  }
  const c = new Set(Array.isArray(connected) ? connected : []);
  if (c.has(CLAUDE_APP_ROW)) return CLAUDE_APP_ROW;
  return CLAUDE_CODE_ROW;
}

/** `rowOfSave` over a list: each save gains `rowId` (its harnessId re-credited). */
export function attributeSaves(saves, opts = {}) {
  return (saves || []).map((sv) => ({ ...sv, rowId: rowOfSave(sv, opts) }));
}

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/**
 * M6: did this session name this project? A session's `projects` are the
 * project names its calls carried. With no project asked for, every session
 * counts (the per-computer reading); with one, only a session that named it.
 */
export function sessionTouchesProject(session, project) {
  if (project && typeof project === 'object') project = project.project;
  if (project === null || project === undefined || project === '') return true;
  const names = session && Array.isArray(session.projects) ? session.projects : [];
  return names.some((n) => String(n).toLowerCase() === String(project).toLowerCase());
}

/**
 * M6: "in use" PER PROJECT on this computer, derived from the sessions that
 * NAMED each project — never from the computer as a whole. Pure.
 *   → Map<projectName(lowercase), { project, lastUsedAt: ISO, inUseNow, harnesses: [{id, lastUsedAt, inUseNow}] }>
 * `inUseNow` is "a call on THIS project in the last IN_USE_NOW_MS"; the client
 * derives "now / used ‹age›" from `lastUsedAt` on its own age ticker.
 */
export function projectUseOf(sessions, { now, harnessOf = () => null } = {}) {
  const nowMs = typeof now === 'number' ? now : Date.now();
  const out = new Map();
  for (const s of sessions || []) {
    for (const name of (s && Array.isArray(s.projects) ? s.projects : [])) {
      const key = String(name).toLowerCase();
      let e = out.get(key);
      if (!e) { e = { project: name, lastAtMs: -Infinity, harnesses: new Map() }; out.set(key, e); }
      if (s.lastAt > e.lastAtMs) e.lastAtMs = s.lastAt;
      const h = harnessOf(s);
      if (h) { const prev = e.harnesses.get(h); if (prev === undefined || s.lastAt > prev) e.harnesses.set(h, s.lastAt); }
    }
  }
  const res = new Map();
  for (const [key, e] of out) {
    if (!Number.isFinite(e.lastAtMs)) continue;
    res.set(key, {
      project: e.project,
      lastUsedAt: iso(e.lastAtMs),
      inUseNow: nowMs - e.lastAtMs <= IN_USE_NOW_MS,
      harnesses: [...e.harnesses].map(([id, at]) => ({ id, lastUsedAt: iso(at), inUseNow: nowMs - at <= IN_USE_NOW_MS }))
        .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt)),
    });
  }
  return res;
}

/**
 * @param openBridges  the open-bridges reading's `bridges` ([{harnessId, startedAt}])
 * @returns {{ inUse, why, inUseNow, openNow, openSince, lastUsedAt, lastSavedAt }}
 *
 * v4.13.0 (owner's gate amendment to C-3): an OPEN connection counts as in
 * use. `why` = the first true clause in the order open → used → saved → added.
 * A save counts for the row it is credited to (`rowId` when present —
 * attributeSaves — else its harnessId).
 */
export function inUseOf({ harnessId, project = null, now, sessions = [], savesHere = [], savesHereAnyProject = [], addedTools = [], openBridges = [] } = {}) {
  const nowMs = typeof now === 'number' ? now : Date.now();
  let lastUsed = -Infinity;
  for (const s of sessions || []) {
    if (!sessionTouchesProject(s, project)) continue;
    if (harnessOfSession(s, savesHereAnyProject) !== harnessId) continue;
    if (s.lastAt > lastUsed) lastUsed = s.lastAt;
  }
  let lastSaved = -Infinity;
  for (const sv of savesHere || []) {
    const row = typeof sv.rowId === 'string' ? sv.rowId : sv.harnessId;
    if (row !== harnessId) continue;
    const at = typeof sv.at === 'number' ? sv.at : Date.parse(sv.at);
    if (Number.isFinite(at) && at > lastSaved) lastSaved = at;
  }
  let openSince = Infinity;
  for (const b of Array.isArray(openBridges) ? openBridges : []) {
    if (!b || b.harnessId !== harnessId) continue;
    const t = Date.parse(b.startedAt);
    openSince = Math.min(openSince, Number.isFinite(t) ? t : nowMs);
  }
  const openNow = Number.isFinite(openSince);
  const used = Number.isFinite(lastUsed) && nowMs - lastUsed <= USED_WINDOW_MS;
  const saved = Number.isFinite(lastSaved) && nowMs - lastSaved <= SAVED_WINDOW_MS;
  const added = Array.isArray(addedTools) && addedTools.includes(harnessId);
  const why = openNow ? 'open' : used ? 'used' : saved ? 'saved' : added ? 'added' : null;
  return {
    inUse: why !== null,
    why,
    inUseNow: Number.isFinite(lastUsed) && nowMs - lastUsed <= IN_USE_NOW_MS,
    openNow,
    openSince: openNow ? iso(openSince) : null,
    lastUsedAt: Number.isFinite(lastUsed) ? iso(lastUsed) : null,
    lastSavedAt: Number.isFinite(lastSaved) ? iso(lastSaved) : null,
  };
}

/**
 * The ONE display state of a harness on this computer (CONTRACT §1.3), from an
 * inUseOf answer: 'in-use-now' (a call in the last 10 min) › 'open-now' (its
 * connection is running) › 'used' (in use by the C-3 rule) › 'set-up-later'.
 */
export function presenceState(u) {
  if (!u) return 'set-up-later';
  if (u.inUseNow) return 'in-use-now';
  if (u.openNow) return 'open-now';
  if (u.inUse) return 'used';
  return 'set-up-later';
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

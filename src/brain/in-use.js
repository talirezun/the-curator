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

import { placeOfSave } from './save-place.js';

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
 * → true iff its last call is at most ENTRY_QUIET_MS old, or its connection is
 * open right now (an open connection is not lost, however long it was silent). Pure.
 */
export function stillCallsHere(lastCallMs, nowMs, openNow = false) {
  return openNow === true || (Number.isFinite(lastCallMs) && lastCallMs > 0 && nowMs - lastCallMs <= ENTRY_QUIET_MS);
}

/**
 * A32: with its entry not found, has this harness LOST its connection here —
 * the Setup need "<Agent> lost its connection" · Reconnect? It called here
 * before, no longer within ENTRY_QUIET_MS, Setup can connect it by itself
 * (`automatic`, R1: a need is resolved by its button), and it is still
 * present here (its own settings file, or a call within USED_WINDOW_MS).
 * ONE predicate for Setup's overview and the project page. Pure.
 */
/**
 * v4.21.0 (WP8 W4): are the calls and saves NAMED for this harness its own?
 * Claude Code in the TERMINAL and the Claude app's Code tab both call under
 * the name `claude-code` (the Code tab's bridge does not always name its
 * parent app). So such a call proves the TERMINAL's connection only while the
 * terminal has an entry of its own here (working or one that needs a fix):
 * without one, while the Claude app HAS one (`appHasEntry`), the terminal
 * cannot reach The Curator and the calls are the Code tab's. Every other
 * harness: always its own. ONE predicate for Setup's tree, Home and the
 * project page (never "Connected · entry not found" and never "lost its
 * connection" for a terminal that was never connected). Pure.
 * Gate fix (v4.21.0): with NO entry in either file, nothing says the Code tab
 * made them (a project's own entry or `--mcp-config` reaches either place),
 * so they stay the row's, under the rule every harness has (a recent save
 * from here proves it works, "entry not found in the files read").
 */
export function namedCallsAreItsOwn(harnessId, { hasEntry = false, appHasEntry = false } = {}) {
  return harnessId !== CLAUDE_CODE_ROW || hasEntry === true || appHasEntry !== true;
}

/**
 * v4.21.0 (gate fix): the Claude rows connected here (`connected`, ids) say
 * the Code tab is the ONLY Claude place that can call The Curator: the Claude
 * app has an entry, the terminal has none. Pure; anything else → false.
 */
export function codeTabOnly(connected) {
  const c = Array.isArray(connected) ? connected : connected instanceof Set ? [...connected] : [];
  return c.includes(CLAUDE_APP_ROW) && !c.includes(CLAUDE_CODE_ROW);
}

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
  for (const s of sessions || []) if (harnessOfSession(s, saves, connected) === harnessId) lastAt = later(lastAt, s.lastAt);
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
/** v4.19.0 (contract v4190 §10): the calls that READ a project (the two the session meter calls a read). */
export const READ_TOOLS = Object.freeze(['get_project_context', 'get_working_state']);
/** The app's own test run (mcp-usage.js VIA_SELF_TEST): it is nobody's use. */
const SELF_TEST = 'self-test';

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
 * v4.19.0 (§10): Claude Code INSIDE the Claude app is the app's Code tab, so
 * for that one client the parent app is asked first.
 */
export function harnessOfClientApp(client, app, connected = null) {
  if (isChatAppClient(client)) return null;
  if (client === CLAUDE_CODE_ROW && app === CLAUDE_APP_ROW) return CLAUDE_APP_ROW;
  // v4.21.0 (WP8 W4, gate fix): a `claude-code` call whose parent app is not
  // named, on a computer where ONLY the Claude app has an entry (the terminal
  // has none), can only be the Claude app's Code tab: credited to that row.
  // `connected` (the Claude rows connected here) is optional: without it, as before.
  if (client === CLAUDE_CODE_ROW && (!app || app === 'other') && codeTabOnly(connected)) return CLAUDE_APP_ROW;
  const direct = harnessOfClient(client);
  if (direct) return direct;
  if (typeof app === 'string' && app && app !== 'other') return app;
  return null;
}

/**
 * Raw usage-log records → sessions `{ sid, client, app, pid, firstAt, lastAt,
 * projects, lastProject, lastDomain, saveAts, calls, touches, proofs, mixed }` (ms). Pure.
 * Tool lines carry {ts, tool, domain, ok, sid, project, via}; a session line
 * {ev:'session', sid, client, app}.
 *
 * v4.19.0 (contract v4190 §10), three repairs: a call that FAILED or was
 * refused (`ok: false`) is not a use — the log names the project somebody asked
 * for even when the answer was no; the app's own test run is not a use; and the
 * `domain` is kept, so a project of the same name in another domain is another
 * project.
 *   touches  [{domain|null, project, at}]  the newest good call per project
 *   proofs   [{domain, project, at}]       the newest successful READ per project (`ok: true`, both names known).
 *            A save needs none: the project's own journal proves it, longer than the log does (attributeSaves).
 *   mixed    two different clients said they are this session: nobody is credited
 */
export function sessionsFromUsage(records) {
  const list = Array.isArray(records) ? records : (records && records.records) || [];
  const by = new Map();
  const newest = (map, domain, project, at) => {
    const k = `${String(domain || '').toLowerCase()}/${project.toLowerCase()}`;
    const e = map.get(k);
    if (!e || at > e.at) map.set(k, { domain: domain || null, project, at });
  };
  for (const r of list) {
    if (!r || typeof r !== 'object' || typeof r.sid !== 'string' || r.via === SELF_TEST) continue;
    const at = Date.parse(r.ts);
    if (!Number.isFinite(at)) continue;
    let s = by.get(r.sid);
    if (!s) { s = { sid: r.sid, client: null, app: null, pid: null, firstAt: at, lastAt: at, projects: new Set(), lastProject: null, lastDomain: null, saveAts: [], calls: 0, touches: new Map(), proofs: new Map(), mixed: false }; by.set(r.sid, s); }
    if (r.ev === 'session') {
      if (typeof r.client === 'string' && r.client) { if (s.client && s.client !== r.client) s.mixed = true; s.client = r.client; }
      if (typeof r.app === 'string' && r.app) s.app = r.app;
      if (Number.isInteger(r.pid)) s.pid = r.pid;
      continue;
    }
    if (typeof r.tool !== 'string' || r.ok === false) continue;
    s.calls++;
    if (at < s.firstAt) s.firstAt = at;
    if (at > s.lastAt) s.lastAt = at;
    if (typeof r.project === 'string' && r.project) {
      const domain = typeof r.domain === 'string' && r.domain ? r.domain : null;
      s.projects.add(r.project); s.lastProject = r.project; s.lastDomain = domain;
      newest(s.touches, domain, r.project, at);
      if (r.ok === true && domain && READ_TOOLS.includes(r.tool)) newest(s.proofs, domain, r.project, at);
    }
    if (r.tool === SAVE_TOOL && r.small !== true) s.saveAts.push(at);
  }
  return [...by.values()].filter((s) => s.calls > 0).map((s) => ({ ...s, projects: [...s.projects], touches: [...s.touches.values()], proofs: [...s.proofs.values()] }));
}

/**
 * v4.19.0 (contract v4190 §10): WHO IS CREDITED with reading a project here.
 * Stricter than harnessOfSession (which only labels): a wrong credit would say
 * "Can continue" of an agent harness that never read the project, so every
 * unclear case credits nobody. `connected` = the Claude rows connected here.
 */
export function readRowOf(session, { connected = [] } = {}) {
  if (!session || session.mixed === true || isChatAppClient(session.client)) return null;
  const { client, app } = session;
  if (client === CLAUDE_CODE_ROW) {
    if (app === CLAUDE_APP_ROW) return CLAUDE_APP_ROW;
    if (typeof app === 'string' && app) return CLAUDE_CODE_ROW;   // a parent was found, and it is not the Claude app
    const two = [CLAUDE_CODE_ROW, CLAUDE_APP_ROW].filter((id) => (connected || []).includes(id));
    return two.length === 1 ? two[0] : null;
  }
  const direct = harnessOfClient(client);
  if (direct) return direct;
  // `other`: its parent app names it (the Claude app's Code tab; Antigravity). No parent, or no client name at all: nobody.
  return client === 'other' && typeof app === 'string' && app && app !== 'other' ? app : null;
}

/**
 * The harness a session is attributed to on this computer (display only), or
 * null. THE ORDER (CONTRACT §1.3): (1) its canonical client; (2) its bridge's
 * parent app; (3) a save made here within ±2 s of one of its save calls.
 */
export function harnessOfSession(session, savesHereAnyProject = [], connected = null) {
  if (!session) return null;
  if (isChatAppClient(session.client)) return null;
  const byClientOrApp = harnessOfClientApp(session.client, session.app, connected);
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
  // v4.20.0: the save's own line says it, also for another computer's save.
  const place = save.place || placeOfSave(save);
  if (place) return place === 'app' ? CLAUDE_APP_ROW : CLAUDE_CODE_ROW;
  const at = typeof save.at === 'number' ? save.at : Date.parse(save.at);
  const rows = new Set([CLAUDE_CODE_ROW, CLAUDE_APP_ROW]);
  if (Number.isFinite(at)) {
    for (const s of sessions || []) {
      const r = harnessOfClientApp(s.client, s.app, connected);
      if (!rows.has(r)) continue;
      if ((s.saveAts || []).some((t) => Math.abs(t - at) <= SAME_SESSION_SLACK_MS)) return r;
    }
    let best = null;
    let bestAt = -Infinity;
    for (const s of sessions || []) {
      const r = harnessOfClientApp(s.client, s.app, connected);
      if (!rows.has(r) || !Number.isFinite(s.firstAt) || s.firstAt > at) continue;
      if (s.firstAt > bestAt) { best = r; bestAt = s.firstAt; }
    }
    if (best) return best;
  }
  const c = new Set(Array.isArray(connected) ? connected : []);
  if (c.has(CLAUDE_APP_ROW)) return CLAUDE_APP_ROW;
  return CLAUDE_CODE_ROW;
}

/**
 * v4.19.1 (F38): WHERE A CLAUDE SAVE CAME FROM, for its NAME (shared/agent-name.js), or null when
 * nothing says so. Stricter than rowOfSave, which must put every save on some row: here only what
 * the save's line keeps (`place`, v4.20.0, the only one another computer's save has), what
 * the save says itself ("Claude Code (desktop app)"), or a session of this computer's log with a
 * save call within ±2 s of it whose app is known. Two sessions that disagree say nothing. A save of
 * another computer has no session here. Pure.
 */
export function claudePlaceOf(save, { here = new Set(), sessions = [], connected = [] } = {}) {
  if (!save) return null;
  if (save.place === 'app') return CLAUDE_APP_ROW;
  if (save.place === 'terminal') return CLAUDE_CODE_ROW;
  const v = typeof save.variant === 'string' ? save.variant.toLowerCase() : '';
  if (/\b(desktop|code[ -]tab|claude app)\b/.test(v)) return CLAUDE_APP_ROW;
  if (/\b(terminal|cli|vs ?code|jetbrains)\b/.test(v)) return CLAUDE_CODE_ROW;
  const at = typeof save.at === 'number' ? save.at : Date.parse(save.at);
  if (!Number.isFinite(at) || !here.has(save.machine)) return null;
  const places = new Set();
  for (const s of sessions || []) {
    if (!(s.saveAts || []).some((t) => Math.abs(t - at) <= SAME_SESSION_SLACK_MS)) continue;
    const r = readRowOf(s, { connected });
    if (r === CLAUDE_APP_ROW || r === CLAUDE_CODE_ROW) places.add(r);
    else if (s.client === CLAUDE_CODE_ROW) return null;
  }
  return places.size === 1 ? [...places][0] : null;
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
 * v4.19.0: `{domain, project}` asks about that project in THAT domain; a call
 * whose domain the log does not know still counts for either.
 */
export function sessionTouchesProject(session, project) {
  if (project && typeof project === 'object') {
    const { domain } = project;
    if (domain && session && Array.isArray(session.touches)) {
      const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
      return session.touches.some((t) => same(t.project, project.project) && (!t.domain || same(t.domain, domain)));
    }
    project = project.project;
  }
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

/** When this session last used that project (ms): its own newest call there when the log says, else the session's last call. */
function lastAtOn(session, project) {
  if (project && typeof project === 'object' && project.domain && Array.isArray(session.touches) && session.touches.length) {
    const low = (x) => String(x).toLowerCase();
    const ats = session.touches.filter((t) => low(t.project) === low(project.project) && (!t.domain || low(t.domain) === low(project.domain))).map((t) => t.at);
    if (ats.length) return Math.max(...ats);
  }
  return session.lastAt;
}

/**
 * v4.19.0: projectUseOf, told apart BY DOMAIN: two projects of one name are
 * two projects. Pure. Map `<domain>/<project>` (lowercase; the domain is empty
 * when the log does not say it) → { domain|null, project, lastUsedAt, inUseNow, harnesses }.
 */
export function projectUseByDomain(sessions, { now, harnessOf = () => null } = {}) {
  const nowMs = typeof now === 'number' ? now : Date.now();
  const by = new Map();
  for (const s of sessions || []) {
    if (!s) continue;
    const touches = Array.isArray(s.touches) && s.touches.length ? s.touches : (Array.isArray(s.projects) ? s.projects : []).map((project) => ({ domain: null, project, at: s.lastAt }));
    const h = harnessOf(s);
    for (const t of touches) {
      const key = `${String(t.domain || '').toLowerCase()}/${String(t.project).toLowerCase()}`;
      let e = by.get(key);
      if (!e) { e = { domain: t.domain || null, project: t.project, at: -Infinity, harnesses: new Map() }; by.set(key, e); }
      if (t.at > e.at) e.at = t.at;
      if (h && !(e.harnesses.get(h) >= t.at)) e.harnesses.set(h, t.at);
    }
  }
  const out = new Map();
  for (const [key, e] of by) {
    if (!Number.isFinite(e.at)) continue;
    out.set(key, {
      domain: e.domain, project: e.project, lastUsedAt: iso(e.at), inUseNow: nowMs - e.at <= IN_USE_NOW_MS,
      harnesses: [...e.harnesses].map(([id, at]) => ({ id, lastUsedAt: iso(at), inUseNow: nowMs - at <= IN_USE_NOW_MS }))
        .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt)),
    });
  }
  return out;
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
export function inUseOf({ harnessId, project = null, now, sessions = [], savesHere = [], savesHereAnyProject = [], addedTools = [], openBridges = [], connected = null } = {}) {
  const nowMs = typeof now === 'number' ? now : Date.now();
  let lastUsed = -Infinity;
  for (const s of sessions || []) {
    if (!sessionTouchesProject(s, project)) continue;
    if (harnessOfSession(s, savesHereAnyProject, connected) !== harnessId) continue;
    const at = lastAtOn(s, project);
    if (at > lastUsed) lastUsed = at;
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

/**
 * F35 (v4.20.0): MAY THIS HARNESS BE HIDDEN on this computer? Only while nothing
 * would be hidden with it: no settings entry of its own, no open connection, no
 * task, and no use here in 14 days. The use is credited strictly (readRowOf,
 * rowOfSave): the label `claude-code` also comes from the Claude app's Code tab,
 * and that is not a use of Claude Code in the terminal. Pure. → null (yes) or why not.
 */
export function mayHide(harnessId, { hasEntry = false, openNow = false, assigned = false, sessions = [], saves = [], connected = [], now } = {}) {
  if (hasEntry) return 'connected';
  if (openNow) return 'open';
  if (assigned) return 'assigned';
  const recent = (at) => { const ms = typeof at === 'number' ? at : Date.parse(at); return Number.isFinite(ms) && now - ms <= USED_WINDOW_MS; };
  if ((sessions || []).some((s) => readRowOf(s, { connected }) === harnessId && recent(s.lastAt))) return 'used';
  if ((saves || []).some((s) => rowOfSave(s, { sessions, connected }) === harnessId && recent(s.at))) return 'used';
  return null;
}

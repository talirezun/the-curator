/**
 * src/brain/workers.js — pure rules for who works where and what is left of
 * each plan (v4.26.0, docs/architecture-workers.md).
 *
 * PURE: no fs, no network, no stdout/console, no timers, no hidden clock
 * (`nowMs` is always passed in). Reachable from both the app and `mcp/`.
 *
 * Reuses the store's existing leaf rules rather than copying them:
 *   - `neutraliseProtocol`, `CONTROL_KEEP_WS_RE`, `INVISIBLE_RE`, `cleanLine`
 *     from `./cloud-save-shape.js`
 *   - `normaliseHarness`, `KNOWN_HARNESS_IDS` from `./harness-names.js`
 *   - `TASK_ID_RE` from `./spec.js`
 *   - `cleanComputerName`, `COMPUTER_NAME_MAX` from `./computer-name-rule.js`
 *   - `IN_USE_NOW_MS` from `./in-use.js`
 */

import {
  INVISIBLE_RE,
  neutraliseProtocol,
  cleanLine,
} from './cloud-save-shape.js';
import { normaliseHarness, KNOWN_HARNESS_IDS } from './harness-names.js';
import { TASK_ID_RE } from './spec.js';
import { cleanComputerName, COMPUTER_NAME_MAX } from './computer-name-rule.js';
import { IN_USE_NOW_MS } from './in-use.js';

export const WORKERS_FORMAT = 1;
export const WORKERS_FILENAME = 'workers.json';

export const MAX_WORKERS_PER_CALL = 20;
export const MAX_PLANS_PER_CALL = 6;
export const MAX_WORKERS_IN_FILE = 40;
export const MAX_PLANS_IN_FILE = 6;
export const MAX_WORKERS_FILE_BYTES = 32 * 1024;

export const MAX_HARNESS_LABEL_CHARS = 40;
export const MAX_MODEL_CHARS = 64;
export const MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/@\[\]-]{0,63}$/;
export const MAX_PLAN_LABEL_CHARS = 40;
export const MAX_WHERE_CHARS = COMPUTER_NAME_MAX;

export const WORKER_ID_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;
export const WORKER_STATES = Object.freeze(['sent', 'started', 'working', 'finished', 'failed', 'stopped']);
export const WORKER_END_STATES = Object.freeze(['finished', 'failed', 'stopped']);

const WORKER_STATE_SET = new Set(WORKER_STATES);
const WORKER_END_SET = new Set(WORKER_END_STATES);
const KNOWN_HARNESS_SET = new Set(KNOWN_HARNESS_IDS);
const TASK_DONE_STATES = new Set(['merged', 'done', 'canceled']);

export const AT_PAST_MAX_MS = 7 * 24 * 60 * 60 * 1000;
export const AT_FUTURE_MAX_MS = 5 * 60 * 1000;
export const PLAN_FIVE_HOUR_RESET_MAX_MS = 6 * 60 * 60 * 1000;
export const PLAN_WEEK_RESET_MAX_MS = 8 * 24 * 60 * 60 * 1000;

export const LITTLE_WRITING_MS = 5 * 60 * 1000;
export const ENDED_TTL_MS = 24 * 60 * 60 * 1000;
export const OPEN_HOME_TTL_MS = 24 * 60 * 60 * 1000;
export const OPEN_LEAD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const WORKS_WINDOW_MS = IN_USE_NOW_MS;
export const LAST_HEARD_WINDOW_MS = 2 * 60 * 60 * 1000;

export const PLAN_FRESH_MS = 60 * 60 * 1000;
export const PLAN_FIVE_HOUR_TTL_MS = 5 * 60 * 60 * 1000;
export const PLAN_WEEK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const ROOM_FRESH_MS = 10 * 60 * 1000;
export const ROOM_AGED_MS = 2 * 60 * 60 * 1000;
export const ROOM_THRESHOLDS = Object.freeze({
  loadRoomPerCore: 0.7,
  loadFullPerCore: 1.2,
  memRoomPct: 15,
  memFullPct: 7,
});

/**
 * The ONE closed table of allowed worker links (§1).
 * Query and `#` are cut off; no userinfo, no port, https only.
 */
export const ALLOWED_LINK_HOSTS = Object.freeze([
  Object.freeze({
    host: 'claude.ai',
    pathRe: /^\/code\/session_[A-Za-z0-9]+$/,
  }),
]);

export const HANDOFF_CONTENT_FIELDS = Object.freeze([
  'now_state',
  'next_steps',
  'decisions',
  'traps',
  'open_questions',
  'observations',
  'tasks',
  'foundations_read',
  'foundationsRead',
]);

const UTF8_ENCODER = new TextEncoder();
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/;
const ANY_CTRL_RE = /[\u0000-\u001f\u007f-\u009f]/;
const MAX_LINK_RAW_CHARS = 2048;

function utf8Bytes(str) {
  return UTF8_ENCODER.encode(str).byteLength;
}

function isPlainRecord(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function own(obj, key) {
  return isPlainRecord(obj) && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function sliceCodePoints(str, maxChars) {
  const pts = Array.from(str);
  if (pts.length <= maxChars) return { text: str, truncated: false };
  return { text: pts.slice(0, maxChars).join('').trimEnd(), truncated: true };
}

/**
 * Clean a single-line label using the store's protocol/control/invisible
 * cleaner and line flattener, then cap by code points.
 */
function cleanLabel(raw, maxChars) {
  if (typeof raw !== 'string') return { text: null, truncated: false };
  const cleaned = cleanLine(neutraliseProtocol(raw));
  if (!cleaned) return { text: null, truncated: false };
  const { text, truncated } = sliceCodePoints(cleaned, maxChars);
  return { text: text || null, truncated };
}

/**
 * Strict ISO-8601 timestamp parser with calendar validation (rejects e.g.
 * `2026-02-30`, date-only strings, missing timezone, and prose).
 * Returns epoch ms or null.
 */
export function parseIsoMs(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 40) return null;
  const m = ISO_RE.exec(raw);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const min = Number(m[5]);
  const sec = Number(m[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) return null;
  if (m[8] !== 'Z') {
    const offH = Number(m[8].slice(1, 3));
    const offM = Number(m[8].slice(4, 6));
    if (offH > 23 || offM > 59) return null;
  }
  // Check calendar day rollover (e.g. Feb 30 -> Mar 2).
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function isoFromMs(ms) {
  return new Date(ms).toISOString();
}

function assertNowMs(nowMs) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    throw new TypeError('nowMs must be a finite number');
  }
}

/**
 * Validate and canonicalise a worker link against `ALLOWED_LINK_HOSTS` (§1).
 * Strips query and fragment. Returns canonical `https://<host><path>` or null.
 */
export function cleanWorkerLink(raw) {
  if (typeof raw !== 'string') return null;
  if (raw.length === 0 || raw.length > MAX_LINK_RAW_CHARS) return null;
  INVISIBLE_RE.lastIndex = 0;
  if (ANY_CTRL_RE.test(raw) || INVISIBLE_RE.test(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\\')) return null;

  // Inspect raw scheme + authority before `new URL()` normalises `:443`, `@`, or `..`.
  const schemeMatch = /^https:\/\/([^/?#]*)([^?#]*)/i.exec(trimmed);
  if (!schemeMatch) return null;
  const rawAuthority = schemeMatch[1];
  const rawPath = schemeMatch[2];
  if (!rawAuthority || rawAuthority.includes('@') || rawAuthority.includes(':')) return null;

  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  if (u.username !== '' || u.password !== '' || u.port !== '') return null;
  // Raw host must match parsed hostname (blocks trailing dot, spaces, punycode tricks).
  if (rawAuthority.toLowerCase() !== u.hostname) return null;
  // Raw pathname must match parsed pathname (blocks `/a/../code/session_1`, `/code/./session_1`).
  if (rawPath !== u.pathname) return null;

  for (const entry of ALLOWED_LINK_HOSTS) {
    if (u.hostname === entry.host && entry.pathRe.test(u.pathname)) {
      return `https://${entry.host}${u.pathname}`;
    }
  }
  return null;
}

/** Return the allowed host label for a validated worker link, or null. */
export function workerLinkHost(raw) {
  const clean = cleanWorkerLink(raw);
  if (!clean) return null;
  return new URL(clean).hostname;
}

function cleanHarnessForWorker(raw, notes, ctx) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    notes.push(`${ctx}: dropped harness (not text)`);
    return undefined;
  }
  const { text: pre } = cleanLabel(raw, MAX_MODEL_CHARS);
  if (!pre) {
    notes.push(`${ctx}: dropped harness (empty after cleaning)`);
    return undefined;
  }
  const n = normaliseHarness(pre);
  if (!n) {
    notes.push(`${ctx}: dropped harness (unusable)`);
    return undefined;
  }
  if (KNOWN_HARNESS_SET.has(n.id)) return n.id;
  const { text: unknownLabel, truncated } = sliceCodePoints(n.label, MAX_HARNESS_LABEL_CHARS);
  if (!unknownLabel) {
    notes.push(`${ctx}: dropped harness (empty after cleaning)`);
    return undefined;
  }
  if (truncated) notes.push(`${ctx}: harness label truncated to ${MAX_HARNESS_LABEL_CHARS} chars`);
  return unknownLabel;
}

function cleanWhere(raw, notes, ctx) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    notes.push(`${ctx}: dropped where (not text)`);
    return undefined;
  }
  const cleaned = cleanLine(neutraliseProtocol(raw));
  if (!cleaned) {
    notes.push(`${ctx}: dropped where (empty after cleaning)`);
    return undefined;
  }
  const low = cleaned.toLowerCase();
  if (low === 'here' || low === 'cloud') return low;
  const name = cleanComputerName(cleaned);
  if (!name) {
    notes.push(`${ctx}: dropped where (invalid place name)`);
    return undefined;
  }
  return name;
}

function cleanOptionalFields(entry, notes, ctx, { forFile = false } = {}) {
  const out = {};

  const harness = cleanHarnessForWorker(own(entry, 'harness'), notes, ctx);
  if (harness !== undefined) out.harness = harness;

  const rawModel = own(entry, 'model');
  if (rawModel !== undefined && rawModel !== null && rawModel !== '') {
    if (typeof rawModel !== 'string') {
      notes.push(`${ctx}: dropped model (not text)`);
    } else if (MODEL_ID_RE.test(rawModel)) {
      out.model = rawModel;
    } else {
      notes.push(`${ctx}: dropped model (must be a model id, 1 to ${MAX_MODEL_CHARS} chars)`);
    }
  }

  const where = cleanWhere(own(entry, 'where'), notes, ctx);
  if (where !== undefined) out.where = where;

  const rawTask = own(entry, 'task');
  if (rawTask !== undefined && rawTask !== null && rawTask !== '') {
    if (typeof rawTask !== 'string') {
      notes.push(`${ctx}: dropped task (not text)`);
    } else {
      const cleaned = cleanLine(neutraliseProtocol(rawTask));
      if (TASK_ID_RE.test(cleaned)) out.task = cleaned;
      else notes.push(`${ctx}: dropped task (must match T-001)`);
    }
  }

  const rawLink = own(entry, 'link');
  if (rawLink !== undefined && rawLink !== null && rawLink !== '') {
    const link = cleanWorkerLink(rawLink);
    if (link) out.link = link;
    else notes.push(`${ctx}: dropped link (not an allowed https link)`);
  }

  const rawPass = own(entry, 'pass');
  if (rawPass !== undefined && rawPass !== null) {
    if (typeof rawPass === 'boolean') out.pass = rawPass;
    else notes.push(`${ctx}: dropped pass (must be true or false)`);
  }

  if (!forFile) {
    const rawAsks = own(entry, 'asks');
    if (rawAsks !== undefined && rawAsks !== null) {
      if (typeof rawAsks === 'boolean') out.asks = rawAsks;
      else notes.push(`${ctx}: dropped asks (must be true or false)`);
    }
  }

  return out;
}

function cleanWorkerId(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = cleanLine(neutraliseProtocol(raw)).toLowerCase();
  return WORKER_ID_RE.test(cleaned) ? cleaned : null;
}

/**
 * Clean one incoming worker entry from `save_working_state.workers` (§1).
 * Returns `{ entry, notes }` where `entry` is null if dropped.
 */
export function cleanWorkerEntry(raw, nowMs, index = 0) {
  assertNowMs(nowMs);
  const notes = [];
  if (!isPlainRecord(raw)) {
    notes.push(`workers[${index}]: dropped (not an object)`);
    return { entry: null, notes };
  }

  const id = cleanWorkerId(own(raw, 'id'));
  if (!id) {
    notes.push(`workers[${index}]: dropped (invalid or missing id)`);
    return { entry: null, notes };
  }
  const ctx = `workers[${id}]`;

  const rawState = own(raw, 'state');
  const state = typeof rawState === 'string' ? cleanLine(neutraliseProtocol(rawState)).toLowerCase() : '';
  if (!WORKER_STATE_SET.has(state)) {
    notes.push(`${ctx}: dropped (invalid or missing state)`);
    return { entry: null, notes };
  }

  const optional = cleanOptionalFields(raw, notes, ctx);

  let at = isoFromMs(nowMs);
  const rawAt = own(raw, 'at');
  if (rawAt !== undefined && rawAt !== null && rawAt !== '') {
    const ms = parseIsoMs(rawAt);
    if (ms === null || ms < nowMs - AT_PAST_MAX_MS || ms > nowMs + AT_FUTURE_MAX_MS) {
      notes.push(`${ctx}: invalid or out-of-range at; used call time`);
    } else {
      at = isoFromMs(ms);
    }
  }

  return { entry: { id, state, ...optional, at }, notes };
}

/**
 * Clean one incoming plan entry from `save_working_state.plans` (§1).
 * Returns `{ entry, notes }` where `entry` is null if dropped.
 */
export function cleanPlanEntry(raw, nowMs, index = 0) {
  assertNowMs(nowMs);
  const notes = [];
  if (!isPlainRecord(raw)) {
    notes.push(`plans[${index}]: dropped (not an object)`);
    return { entry: null, notes };
  }

  const rawHarness = own(raw, 'harness');
  const preHarness = typeof rawHarness === 'string' ? cleanLabel(rawHarness, MAX_MODEL_CHARS).text : null;
  const norm = preHarness ? normaliseHarness(preHarness) : null;
  if (!norm || !KNOWN_HARNESS_SET.has(norm.id)) {
    notes.push(`plans[${index}]: dropped (unknown or missing harness)`);
    return { entry: null, notes };
  }
  const harness = norm.id;
  const ctx = `plans[${harness}]`;

  const out = { harness };

  const rawPlan = own(raw, 'plan');
  if (rawPlan !== undefined && rawPlan !== null && rawPlan !== '') {
    if (typeof rawPlan !== 'string') {
      notes.push(`${ctx}: dropped plan label (not text)`);
    } else {
      const { text, truncated } = cleanLabel(rawPlan, MAX_PLAN_LABEL_CHARS);
      if (!text) notes.push(`${ctx}: dropped plan label (empty after cleaning)`);
      else {
        out.plan = text;
        if (truncated) notes.push(`${ctx}: plan label truncated to ${MAX_PLAN_LABEL_CHARS} chars`);
      }
    }
  }

  for (const field of ['five_hour_left', 'week_left']) {
    const v = own(raw, field);
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100) {
      out[field] = v;
    } else {
      notes.push(`${ctx}: dropped ${field} (must be whole number 0 to 100)`);
    }
  }

  if (out.five_hour_left === undefined && out.week_left === undefined) {
    notes.push(`${ctx}: dropped (at least one percentage is required)`);
    return { entry: null, notes };
  }

  let readAtMs = nowMs;
  const rawReadAt = own(raw, 'read_at');
  if (rawReadAt !== undefined && rawReadAt !== null && rawReadAt !== '') {
    const ms = parseIsoMs(rawReadAt);
    if (ms === null || ms > nowMs || ms < nowMs - AT_PAST_MAX_MS) {
      notes.push(`${ctx}: invalid or out-of-range read_at; used call time`);
    } else {
      readAtMs = ms;
    }
  }

  const resetRules = [
    ['five_hour_reset', PLAN_FIVE_HOUR_RESET_MAX_MS, '6 hours'],
    ['week_reset', PLAN_WEEK_RESET_MAX_MS, '8 days'],
  ];
  for (const [field, maxAhead, label] of resetRules) {
    const v = own(raw, field);
    if (v === undefined || v === null || v === '') continue;
    const ms = parseIsoMs(v);
    if (ms !== null && ms > nowMs && ms <= readAtMs + maxAhead) {
      out[field] = isoFromMs(ms);
    } else {
      notes.push(`${ctx}: dropped ${field} (must be ISO time in the future, at most ${label} after read_at)`);
    }
  }

  out.read_at = isoFromMs(readAtMs);

  return { entry: out, notes };
}

/**
 * Clean a `room` snapshot object (used both on write and on read).
 * Returns cleaned room object or null if malformed.
 */
export function cleanRoomSnapshot(raw) {
  if (!isPlainRecord(raw)) return null;
  const atMs = parseIsoMs(own(raw, 'at'));
  if (atMs === null) return null;
  const cores = own(raw, 'cores');
  const memGB = own(raw, 'memGB');
  if (typeof cores !== 'number' || !Number.isInteger(cores) || cores < 1 || cores > 4096) return null;
  if (typeof memGB !== 'number' || !Number.isFinite(memGB) || memGB <= 0 || memGB > 1_000_000) return null;

  const out = { cores, memGB, at: isoFromMs(atMs) };

  const load = own(raw, 'load');
  if (load !== undefined && load !== null) {
    if (typeof load !== 'number' || !Number.isFinite(load) || load < 0 || load > 100_000) return null;
    out.load = load;
  }

  const memFreeGB = own(raw, 'memFreeGB');
  if (memFreeGB !== undefined && memFreeGB !== null) {
    if (typeof memFreeGB !== 'number' || !Number.isFinite(memFreeGB) || memFreeGB < 0 || memFreeGB > memGB) return null;
    out.memFreeGB = memFreeGB;
  }

  const platform = own(raw, 'platform');
  if (platform === 'darwin' || platform === 'win32' || platform === 'linux') out.platform = platform;

  const loadSource = own(raw, 'loadSource');
  if (loadSource === 'loadavg' || loadSource === 'cpus') out.loadSource = loadSource;

  return out;
}

/**
 * Validate a read `workers.json` (raw JSON string or parsed object) (§1, §2).
 * Every field is re-checked because the file can be hostile.
 * Returns:
 *   - `{ ok: true, file, notes }`
 *   - `{ ok: false, newer: true, v, error: 'written by a newer Curator' }`
 *   - `{ ok: false, damaged: true, error }`
 */
export function validateWorkersFile(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    if (utf8Bytes(rawInput) > MAX_WORKERS_FILE_BYTES) {
      return { ok: false, damaged: true, error: 'file exceeds 32 KB limit' };
    }
    try {
      obj = JSON.parse(rawInput);
    } catch {
      return { ok: false, damaged: true, error: 'invalid JSON' };
    }
  } else if (isPlainRecord(rawInput)) {
    try {
      if (utf8Bytes(JSON.stringify(rawInput)) > MAX_WORKERS_FILE_BYTES) {
        return { ok: false, damaged: true, error: 'file exceeds 32 KB limit' };
      }
    } catch {
      return { ok: false, damaged: true, error: 'unserialisable object' };
    }
  } else {
    return { ok: false, damaged: true, error: 'file root must be an object' };
  }

  if (!isPlainRecord(obj)) {
    return { ok: false, damaged: true, error: 'file root must be an object' };
  }

  const v = own(obj, 'v');
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    return { ok: false, damaged: true, error: 'invalid or missing version' };
  }
  if (v > WORKERS_FORMAT) {
    return { ok: false, newer: true, v, error: 'written by a newer Curator' };
  }

  const savedMs = parseIsoMs(own(obj, 'saved'));
  if (savedMs === null) {
    return { ok: false, damaged: true, error: 'invalid or missing saved timestamp' };
  }

  const rawWorkers = own(obj, 'workers');
  if (rawWorkers !== undefined && !Array.isArray(rawWorkers)) {
    return { ok: false, damaged: true, error: 'workers must be an array' };
  }
  const rawPlans = own(obj, 'plans');
  if (rawPlans !== undefined && !Array.isArray(rawPlans)) {
    return { ok: false, damaged: true, error: 'plans must be an array' };
  }

  const notes = [];
  const workerMap = new Map();
  for (let i = 0; i < (rawWorkers || []).length; i++) {
    const w = rawWorkers[i];
    if (!isPlainRecord(w)) {
      notes.push(`read workers[${i}]: dropped (not an object)`);
      continue;
    }
    const id = cleanWorkerId(own(w, 'id'));
    if (!id) {
      notes.push(`read workers[${i}]: dropped (invalid id)`);
      continue;
    }
    const ctx = `read workers[${id}]`;
    const startedMs = parseIsoMs(own(w, 'started'));
    if (startedMs === null) {
      notes.push(`${ctx}: dropped (invalid started timestamp)`);
      continue;
    }
    const rawHeard = own(w, 'heard');
    const heardMs = rawHeard !== undefined && rawHeard !== null ? parseIsoMs(rawHeard) : startedMs;
    if (heardMs === null) {
      notes.push(`${ctx}: dropped (invalid heard timestamp)`);
      continue;
    }
    const effectiveHeardMs = heardMs < startedMs ? startedMs : heardMs;

    let ended;
    const rawEnded = own(w, 'ended');
    if (rawEnded !== undefined && rawEnded !== null) {
      if (!isPlainRecord(rawEnded)) {
        notes.push(`${ctx}: dropped (invalid ended object)`);
        continue;
      }
      const endAtMs = parseIsoMs(own(rawEnded, 'at'));
      const how = typeof own(rawEnded, 'how') === 'string' ? own(rawEnded, 'how').trim().toLowerCase() : '';
      if (endAtMs === null || !WORKER_END_SET.has(how)) {
        notes.push(`${ctx}: dropped (invalid ended fields)`);
        continue;
      }
      ended = { at: isoFromMs(endAtMs), how };
      const reportedMs = parseIsoMs(own(rawEnded, 'reported'));
      if (reportedMs !== null && reportedMs > endAtMs) ended.reported = isoFromMs(reportedMs);
    }

    const optional = cleanOptionalFields(w, notes, ctx, { forFile: true });
    let sent;
    const rawSent = own(w, 'sent');
    if (rawSent !== undefined && rawSent !== null) {
      const sentMs = parseIsoMs(rawSent);
      if (sentMs !== null) sent = isoFromMs(sentMs);
      else notes.push(`${ctx}: dropped sent (invalid timestamp)`);
    }
    let taken;
    const rawTaken = own(w, 'taken');
    if (rawTaken !== undefined && rawTaken !== null) {
      if (!sent) {
        notes.push(`${ctx}: dropped taken (requires sent)`);
      } else {
        const takenMs = parseIsoMs(rawTaken);
        if (takenMs !== null) taken = isoFromMs(takenMs);
        else notes.push(`${ctx}: dropped taken (invalid timestamp)`);
      }
    }
    let asks;
    const rawAsks = own(w, 'asks');
    if (rawAsks !== undefined && rawAsks !== null) {
      const asksMs = parseIsoMs(rawAsks);
      if (asksMs !== null) {
        if (optional.where === 'cloud' && !ended) asks = isoFromMs(asksMs);
      } else {
        notes.push(`${ctx}: dropped asks (invalid timestamp)`);
      }
    }
    const rec = {
      id,
      ...optional,
      ...(sent ? { sent } : {}),
      ...(taken ? { taken } : {}),
      ...(asks ? { asks } : {}),
      started: isoFromMs(startedMs),
      heard: isoFromMs(effectiveHeardMs),
    };
    if (ended) rec.ended = ended;

    if (workerMap.has(id)) notes.push(`${ctx}: duplicate id replaced`);
    workerMap.set(id, rec);
  }

  let workers = [...workerMap.values()];
  workers = enforceWorkerCap(workers, notes);

  const planMap = new Map();
  for (let i = 0; i < (rawPlans || []).length; i++) {
    const p = rawPlans[i];
    if (!isPlainRecord(p)) {
      notes.push(`read plans[${i}]: dropped (not an object)`);
      continue;
    }
    const rawHarness = own(p, 'harness');
    const preHarness = typeof rawHarness === 'string' ? cleanLabel(rawHarness, MAX_MODEL_CHARS).text : null;
    const norm = preHarness ? normaliseHarness(preHarness) : null;
    if (!norm || !KNOWN_HARNESS_SET.has(norm.id)) {
      notes.push(`read plans[${i}]: dropped (unknown or missing harness)`);
      continue;
    }
    const harness = norm.id;
    const ctx = `read plans[${harness}]`;
    const readAtMs = parseIsoMs(own(p, 'read_at'));
    if (readAtMs === null) {
      notes.push(`${ctx}: dropped (invalid read_at)`);
      continue;
    }

    const rec = { harness };
    const rawPlan = own(p, 'plan');
    if (rawPlan !== undefined && rawPlan !== null && rawPlan !== '') {
      if (typeof rawPlan === 'string') {
        const { text } = cleanLabel(rawPlan, MAX_PLAN_LABEL_CHARS);
        if (text) rec.plan = text;
        else notes.push(`${ctx}: dropped plan label`);
      } else {
        notes.push(`${ctx}: dropped plan label (not text)`);
      }
    }

    for (const field of ['five_hour_left', 'week_left']) {
      const val = own(p, field);
      if (val === undefined || val === null) continue;
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 100) {
        rec[field] = val;
      } else {
        notes.push(`${ctx}: dropped ${field}`);
      }
    }
    if (rec.five_hour_left === undefined && rec.week_left === undefined) {
      notes.push(`${ctx}: dropped (no valid percentage)`);
      continue;
    }

    // On read, validate reset times relative to `read_at` so passed resets stay readable (§4).
    const resetRules = [
      ['five_hour_reset', PLAN_FIVE_HOUR_RESET_MAX_MS],
      ['week_reset', PLAN_WEEK_RESET_MAX_MS],
    ];
    for (const [field, maxAhead] of resetRules) {
      const val = own(p, field);
      if (val === undefined || val === null || val === '') continue;
      const ms = parseIsoMs(val);
      if (ms !== null && ms > readAtMs && ms <= readAtMs + maxAhead) {
        rec[field] = isoFromMs(ms);
      } else {
        notes.push(`${ctx}: dropped ${field}`);
      }
    }

    rec.read_at = isoFromMs(readAtMs);
    const key = planKey(rec);
    const prev = planMap.get(key);
    if (!prev || Date.parse(rec.read_at) >= Date.parse(prev.read_at)) {
      planMap.set(key, rec);
    }
  }

  let plans = [...planMap.values()];
  plans = enforcePlanCap(plans, notes);

  const file = {
    v: WORKERS_FORMAT,
    saved: isoFromMs(savedMs),
    workers,
    plans,
  };
  const rawRoom = own(obj, 'room');
  if (rawRoom !== undefined && rawRoom !== null) {
    const room = cleanRoomSnapshot(rawRoom);
    if (room) file.room = room;
    else notes.push('read room: dropped (invalid snapshot)');
  }

  return { ok: true, file, notes };
}

function planKey(p) {
  const plan = typeof p.plan === 'string' ? p.plan.toLowerCase() : '';
  return `${p.harness}\0${plan}`;
}

function workerLastSignMs(w) {
  const h = parseIsoMs(w.heard);
  const s = parseIsoMs(w.started);
  if (h !== null && s !== null) return Math.max(h, s);
  if (h !== null) return h;
  if (s !== null) return s;
  return 0;
}

/**
 * Eviction order (§1): ended ones go first (oldest end first), then the oldest
 * open ones without news.
 */
function pickEvictIndex(workers) {
  let bestIdx = -1;
  let bestEnded = false;
  let bestTime = Infinity;
  for (let i = 0; i < workers.length; i++) {
    const w = workers[i];
    const isEnded = Boolean(w.ended);
    const t = isEnded ? (parseIsoMs(w.ended.at) ?? workerLastSignMs(w)) : workerLastSignMs(w);
    if (bestIdx === -1) {
      bestIdx = i;
      bestEnded = isEnded;
      bestTime = t;
      continue;
    }
    if (isEnded && !bestEnded) {
      bestIdx = i;
      bestEnded = true;
      bestTime = t;
    } else if (isEnded === bestEnded && t < bestTime) {
      bestIdx = i;
      bestTime = t;
    }
  }
  return bestIdx;
}

function enforceWorkerCap(workers, notes) {
  const list = [...workers];
  while (list.length > MAX_WORKERS_IN_FILE) {
    const idx = pickEvictIndex(list);
    const [dropped] = list.splice(idx, 1);
    notes.push(`workers: dropped "${dropped.id}" over the ${MAX_WORKERS_IN_FILE}-worker file limit`);
  }
  return list;
}

function enforcePlanCap(plans, notes) {
  const list = [...plans];
  while (list.length > MAX_PLANS_IN_FILE) {
    let oldestIdx = 0;
    let oldestMs = parseIsoMs(list[0].read_at) ?? 0;
    for (let i = 1; i < list.length; i++) {
      const ms = parseIsoMs(list[i].read_at) ?? 0;
      if (ms < oldestMs) {
        oldestMs = ms;
        oldestIdx = i;
      }
    }
    const [dropped] = list.splice(oldestIdx, 1);
    notes.push(`plans: dropped "${dropped.harness}" over the ${MAX_PLANS_IN_FILE}-plan file limit`);
  }
  return list;
}

/**
 * Prune workers by age (§2).
 *   - `mode: 'home'` → ended > 24 h gone; open without news > 24 h gone.
 *   - `mode: 'lead'` → ended gone (lead gets open ones); open without news > 7 d gone.
 *   - `mode: 'file'` → ended > 24 h gone; open without news > 7 d gone.
 * Future timestamps are kept so §5 can classify them as `not-known`.
 */
export function pruneWorkers(workers, nowMs, { mode = 'home' } = {}) {
  assertNowMs(nowMs);
  if (!Array.isArray(workers)) return [];
  const openTtl = mode === 'home' ? OPEN_HOME_TTL_MS : OPEN_LEAD_TTL_MS;
  const out = [];
  for (const w of workers) {
    if (!isPlainRecord(w)) continue;
    if (w.ended) {
      if (mode === 'lead') continue;
      const endMs = parseIsoMs(w.ended.at);
      if (endMs === null) continue;
      if (nowMs - endMs > ENDED_TTL_MS) continue;
      out.push(w);
    } else {
      const lastMs = workerLastSignMs(w);
      if (nowMs - lastMs > openTtl) continue;
      out.push(w);
    }
  }
  return out;
}

/** Prune expired plan figures for file storage (§2, §4). */
export function prunePlansForFile(plans, nowMs) {
  assertNowMs(nowMs);
  if (!Array.isArray(plans)) return [];
  const out = [];
  for (const p of plans) {
    if (!isPlainRecord(p)) continue;
    const readMs = parseIsoMs(p.read_at);
    if (readMs === null) continue;
    const ageMs = nowMs - readMs;
    const next = { harness: p.harness };
    if (typeof p.plan === 'string' && p.plan) next.plan = p.plan;
    if (p.five_hour_left !== undefined && ageMs <= PLAN_FIVE_HOUR_TTL_MS) {
      next.five_hour_left = p.five_hour_left;
      if (p.five_hour_reset) next.five_hour_reset = p.five_hour_reset;
    }
    if (p.week_left !== undefined && ageMs <= PLAN_WEEK_TTL_MS) {
      next.week_left = p.week_left;
      if (p.week_reset) next.week_reset = p.week_reset;
    }
    if (next.five_hour_left === undefined && next.week_left === undefined) continue;
    next.read_at = p.read_at;
    out.push(next);
  }
  return out;
}

const MERGE_OPTIONAL_KEYS = ['harness', 'model', 'where', 'task', 'link', 'pass'];

function orderWorkerRecord(w) {
  const rec = { id: w.id };
  for (const k of MERGE_OPTIONAL_KEYS) if (w[k] !== undefined) rec[k] = w[k];
  if (w.sent !== undefined) rec.sent = w.sent;
  if (w.taken !== undefined) rec.taken = w.taken;
  if (w.asks !== undefined) rec.asks = w.asks;
  rec.started = w.started;
  rec.heard = w.heard;
  if (w.ended !== undefined) rec.ended = w.ended;
  return rec;
}

/** An end told later than it happened keeps when it was told (`reported`), so a handoff of that very call is not taken for a later one. */
export const ENDED_REPORTED_LATE_MS = 60 * 1000;
function endedRecord(entry, nowMs) {
  const rec = { at: entry.at, how: entry.state };
  const atMs = parseIsoMs(entry.at);
  if (atMs !== null && nowMs - atMs > ENDED_REPORTED_LATE_MS) rec.reported = isoFromMs(nowMs);
  return rec;
}

/**
 * Apply incoming `workers`, `plans`, and optional `room` changes to a parsed
 * file object (§1, §2). Pure; returns a new file object without mutating inputs.
 *
 * Returns:
 *   `{ write, file, workers_written: { started, updated, ended, open }, plans_written, notes }`
 */
export function applyWorkersUpdate(existingFile, input, nowMs) {
  assertNowMs(nowMs);
  const notes = [];
  const base = isPlainRecord(existingFile) ? existingFile : null;

  // Start from pruned copies of existing records.
  const workerMap = new Map();
  for (const w of pruneWorkers(base ? base.workers : [], nowMs, { mode: 'file' })) {
    workerMap.set(w.id, w.ended ? { ...w, ended: { ...w.ended } } : { ...w });
  }
  const planMap = new Map();
  for (const p of prunePlansForFile(base ? base.plans : [], nowMs)) {
    planMap.set(planKey(p), { ...p });
  }

  const counts = { started: 0, updated: 0, ended: 0, open: 0 };
  let plansWritten = 0;
  let changed = false;

  const rawWorkers = own(input, 'workers');
  if (rawWorkers !== undefined && rawWorkers !== null) {
    if (!Array.isArray(rawWorkers)) {
      notes.push('workers: dropped (must be a list)');
    } else {
      let slice = rawWorkers;
      if (rawWorkers.length > MAX_WORKERS_PER_CALL) {
        notes.push(`workers: dropped ${rawWorkers.length - MAX_WORKERS_PER_CALL} entry(s) over the ${MAX_WORKERS_PER_CALL}-per-call limit`);
        slice = rawWorkers.slice(0, MAX_WORKERS_PER_CALL);
      }
      for (let i = 0; i < slice.length; i++) {
        const { entry, notes: entryNotes } = cleanWorkerEntry(slice[i], nowMs, i);
        for (const n of entryNotes) notes.push(n);
        if (!entry) continue;

        const cur = workerMap.get(entry.id);
        const incMs = parseIsoMs(entry.at);

        if (!cur) {
          const rec = { id: entry.id };
          for (const k of MERGE_OPTIONAL_KEYS) {
            if (entry[k] !== undefined) rec[k] = entry[k];
            else if (k === 'where' && entry.state === 'sent') rec.where = 'cloud';
          }
          if (entry.state === 'sent') rec.sent = entry.at;
          else if (!WORKER_END_SET.has(entry.state) && entry.asks === true && rec.where === 'cloud') rec.asks = entry.at;
          rec.started = entry.at;
          rec.heard = entry.at;
          if (WORKER_END_SET.has(entry.state)) {
            rec.ended = endedRecord(entry, nowMs);
            counts.ended++;
          } else {
            counts.started++;
          }
          workerMap.set(entry.id, rec);
          changed = true;
          continue;
        }

        if (cur.ended && (entry.state === 'started' || entry.state === 'sent')) {
          // §1: `started` (or `sent`) for an id that has ended begins a new line.
          const rec = { id: entry.id };
          for (const k of MERGE_OPTIONAL_KEYS) {
            if (entry[k] !== undefined) rec[k] = entry[k];
            else if (k === 'where' && entry.state === 'sent') rec.where = 'cloud';
          }
          if (entry.state === 'sent') rec.sent = entry.at;
          else if (entry.asks === true && rec.where === 'cloud') rec.asks = entry.at;
          rec.started = entry.at;
          rec.heard = entry.at;
          workerMap.set(entry.id, rec);
          counts.started++;
          changed = true;
          continue;
        }

        let hasFieldChange = false;
        for (const k of MERGE_OPTIONAL_KEYS) {
          if (entry[k] !== undefined && entry[k] !== cur[k]) hasFieldChange = true;
        }

        if (cur.ended) {
          if (WORKER_END_SET.has(entry.state)) {
            const curEndMs = parseIsoMs(cur.ended.at) ?? 0;
            if (!hasFieldChange && entry.state === cur.ended.how && incMs <= curEndMs) continue;
            for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
            delete cur.asks;
            const curHeardMs = workerLastSignMs(cur);
            if (incMs > curHeardMs) cur.heard = entry.at;
            cur.ended = endedRecord(entry, nowMs);
            counts.ended++;
            changed = true;
          } else {
            notes.push(`workers[${entry.id}]: already ended; send state "started" to begin a new line`);
          }
          continue;
        }

        // Open existing worker.
        const lastHeardMs = workerLastSignMs(cur);
        if (entry.state === 'sent') {
          if (cur.where === 'cloud') {
            for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
            delete cur.asks;
            if (incMs > lastHeardMs) cur.heard = entry.at;
          } else {
            for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
            cur.where = entry.where ?? 'cloud';
            cur.sent = entry.at;
            cur.started = entry.at;
            const curHeardMs = parseIsoMs(cur.heard) ?? lastHeardMs;
            if (incMs > curHeardMs) cur.heard = entry.at;
            delete cur.taken;
            delete cur.asks;
            workerMap.set(entry.id, orderWorkerRecord(cur));
          }
          counts.updated++;
          changed = true;
          continue;
        }

        // Told only once it was taken: it worked here, and is in the cloud now. Its time here is not the time it was taken.
        if (entry.pass === true && entry.where === 'cloud' && cur.where !== 'cloud' && !WORKER_END_SET.has(entry.state)) {
          cur.sent = entry.at;
          delete cur.taken;
        }
        const needsTaken = Boolean(cur.sent && !cur.taken);
        const nextWhere = entry.where !== undefined ? entry.where : cur.where;
        const asksChanges = nextWhere !== 'cloud'
          ? cur.asks !== undefined
          : ((entry.asks === true && !cur.asks) || (entry.asks === false && cur.asks !== undefined));
        if (entry.state === 'working') {
          // §2 Little writing: `working` within 5 minutes of last `heard` with nothing else new writes nothing.
          if (!hasFieldChange && !needsTaken && !asksChanges && incMs - lastHeardMs <= LITTLE_WRITING_MS) {
            continue;
          }
          for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
          if (needsTaken) cur.taken = entry.at;
          if (nextWhere !== 'cloud' || entry.asks === false) delete cur.asks;
          else if (entry.asks === true && !cur.asks) cur.asks = entry.at;
          if (incMs > lastHeardMs) cur.heard = entry.at;
          if (needsTaken || asksChanges) workerMap.set(entry.id, orderWorkerRecord(cur));
          counts.updated++;
          changed = true;
          continue;
        }

        if (entry.state === 'started') {
          for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
          if (needsTaken) cur.taken = entry.at;
          if (nextWhere !== 'cloud' || entry.asks === false) delete cur.asks;
          else if (entry.asks === true && !cur.asks) cur.asks = entry.at;
          if (incMs > lastHeardMs) cur.heard = entry.at;
          if (needsTaken || asksChanges) workerMap.set(entry.id, orderWorkerRecord(cur));
          counts.updated++;
          changed = true;
          continue;
        }

        // End state on open worker.
        for (const k of MERGE_OPTIONAL_KEYS) if (entry[k] !== undefined) cur[k] = entry[k];
        delete cur.asks;
        if (incMs > lastHeardMs) cur.heard = entry.at;
        cur.ended = endedRecord(entry, nowMs);
        counts.ended++;
        changed = true;
      }
    }
  }

  const rawPlans = own(input, 'plans');
  if (rawPlans !== undefined && rawPlans !== null) {
    if (!Array.isArray(rawPlans)) {
      notes.push('plans: dropped (must be a list)');
    } else {
      let slice = rawPlans;
      if (rawPlans.length > MAX_PLANS_PER_CALL) {
        notes.push(`plans: dropped ${rawPlans.length - MAX_PLANS_PER_CALL} entry(s) over the ${MAX_PLANS_PER_CALL}-per-call limit`);
        slice = rawPlans.slice(0, MAX_PLANS_PER_CALL);
      }
      for (let i = 0; i < slice.length; i++) {
        const { entry, notes: entryNotes } = cleanPlanEntry(slice[i], nowMs, i);
        for (const n of entryNotes) notes.push(n);
        if (!entry) continue;
        const key = planKey(entry);
        const cur = planMap.get(key);
        if (cur && Date.parse(entry.read_at) < Date.parse(cur.read_at)) {
          notes.push(`plans[${entry.harness}]: ignored older read_at`);
          continue;
        }
        planMap.set(key, entry);
        plansWritten++;
        changed = true;
      }
    }
  }

  let room = base && base.room ? cleanRoomSnapshot(base.room) : null;
  const rawRoom = own(input, 'room');
  if (rawRoom !== undefined && rawRoom !== null) {
    const cleanedRoom = cleanRoomSnapshot(rawRoom);
    if (cleanedRoom && changed) {
      room = cleanedRoom;
    } else if (!cleanedRoom) {
      notes.push('room: dropped (invalid snapshot)');
    }
  }

  if (!changed) {
    const existingWorkers = base && Array.isArray(base.workers) ? base.workers : [];
    counts.open = existingWorkers.filter((w) => isPlainRecord(w) && !w.ended).length;
    return {
      write: false,
      file: base,
      workers_written: counts,
      plans_written: 0,
      notes,
    };
  }

  let workers = enforceWorkerCap([...workerMap.values()], notes);
  let plans = enforcePlanCap([...planMap.values()], notes);

  const buildFile = () => {
    const f = {
      v: WORKERS_FORMAT,
      saved: isoFromMs(nowMs),
      workers,
      plans,
    };
    if (room) f.room = room;
    return f;
  };

  let nextFile = buildFile();
  while (utf8Bytes(JSON.stringify(nextFile)) > MAX_WORKERS_FILE_BYTES) {
    if (workers.length > 0) {
      const idx = pickEvictIndex(workers);
      const [dropped] = workers.splice(idx, 1);
      notes.push(`workers: dropped "${dropped.id}" to stay within the 32 KB file limit`);
    } else if (plans.length > 0) {
      const [dropped] = plans.splice(0, 1);
      notes.push(`plans: dropped "${dropped.harness}" to stay within the 32 KB file limit`);
    } else {
      break;
    }
    nextFile = buildFile();
  }

  counts.open = workers.filter((w) => !w.ended).length;
  return {
    write: true,
    file: nextFile,
    workers_written: counts,
    plans_written: plansWritten,
    notes,
  };
}

/**
 * Classify whether a `save_working_state` call is a small report (§1):
 * empty/missing headline, no other handoff content field, and at least one
 * valid worker or plan entry.
 */
export function isSmallWorkersReport(args, { validWorkers = 0, validPlans = 0 } = {}) {
  if (!isPlainRecord(args)) return false;
  const h = own(args, 'headline');
  const headlineEmpty = h === undefined || h === null || (typeof h === 'string' && h.trim() === '');
  if (!headlineEmpty) return false;
  if (validWorkers + validPlans < 1) return false;
  for (const field of HANDOFF_CONTENT_FIELDS) {
    const v = own(args, field);
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    return false;
  }
  return true;
}

/**
 * Pure room words from figures (§4).
 *   - load < 0.7/core AND memFree >= 15%  → 'Room for more'
 *   - load > 1.2/core OR  memFree < 7%    → 'Full'
 *   - between                             → 'Busy'
 *   - Windows `loadavg` is always 0: never says 'Room for more' from a 0.
 *   - Without `memFreeGB`: load only. Without usable load: memory only.
 *   - Without either: null.
 */
export function roomWords(room) {
  if (!isPlainRecord(room)) return null;
  const cores = own(room, 'cores');
  const load = own(room, 'load');
  const memGB = own(room, 'memGB');
  const memFreeGB = own(room, 'memFreeGB');
  const platform = own(room, 'platform');
  const loadSource = own(room, 'loadSource');

  let hasLoad = typeof load === 'number' && Number.isFinite(load) && load >= 0
    && typeof cores === 'number' && Number.isFinite(cores) && cores > 0;
  // §4: Windows `loadavg` is always 0; never say "Room" from a 0.
  if (hasLoad && platform === 'win32' && loadSource !== 'cpus') hasLoad = false;
  if (hasLoad && load === 0 && loadSource !== 'cpus') hasLoad = false;

  const hasMem = typeof memFreeGB === 'number' && Number.isFinite(memFreeGB) && memFreeGB >= 0
    && typeof memGB === 'number' && Number.isFinite(memGB) && memGB > 0
    && memFreeGB <= memGB;

  if (!hasLoad && !hasMem) return null;

  const loadPerCore = hasLoad ? load / cores : null;
  const memPct = hasMem ? (memFreeGB / memGB) * 100 : null;

  const isFull = (hasLoad && loadPerCore > ROOM_THRESHOLDS.loadFullPerCore)
    || (hasMem && memPct < ROOM_THRESHOLDS.memFullPct);
  if (isFull) return 'Full';

  const loadRoom = !hasLoad || loadPerCore < ROOM_THRESHOLDS.loadRoomPerCore;
  const memRoom = !hasMem || memPct >= ROOM_THRESHOLDS.memRoomPct;
  if (loadRoom && memRoom) return 'Room for more';

  return 'Busy';
}

/**
 * Age a room snapshot against `nowMs` (§4).
 *   - <= 10 min: fresh, with `word` and full figures
 *   - <= 2 h:    aged, grey, `word: null`, figures + `asOf`
 *   - > 2 h or future/invalid: stale/not-known, `word: null`, only `cores` and `memGB`
 */
export function ageRoom(room, nowMs) {
  assertNowMs(nowMs);
  if (!isPlainRecord(room)) {
    return { state: 'not-known', word: null, grey: true, label: 'not known now', cores: null, memGB: null };
  }
  const cores = typeof own(room, 'cores') === 'number' && Number.isInteger(room.cores) && room.cores > 0 ? room.cores : null;
  const memGB = typeof own(room, 'memGB') === 'number' && Number.isFinite(room.memGB) && room.memGB > 0 ? room.memGB : null;
  const atMs = parseIsoMs(own(room, 'at'));
  if (atMs === null || atMs > nowMs) {
    return { state: 'not-known', word: null, grey: true, label: 'not known now', cores, memGB };
  }

  const ageMs = nowMs - atMs;
  const at = isoFromMs(atMs);
  if (ageMs <= ROOM_FRESH_MS) {
    const word = roomWords(room);
    return {
      state: word ? 'fresh' : 'not-known',
      word,
      grey: !word,
      ...(word ? {} : { label: 'not known now' }),
      load: own(room, 'load') ?? null,
      cores,
      memFreeGB: own(room, 'memFreeGB') ?? null,
      memGB,
      at,
    };
  }
  if (ageMs <= ROOM_AGED_MS) {
    return {
      state: 'aged',
      word: null,
      grey: true,
      asOf: at,
      load: own(room, 'load') ?? null,
      cores,
      memFreeGB: own(room, 'memFreeGB') ?? null,
      memGB,
      at,
    };
  }
  return {
    state: 'stale',
    word: null,
    grey: true,
    label: 'not known now',
    cores,
    memGB,
    at,
  };
}

/**
 * Age a single plan entry against `nowMs` (§4).
 * Returns null if all figures are gone or `read_at` is invalid/future.
 */
export function agePlan(plan, nowMs) {
  assertNowMs(nowMs);
  if (!isPlainRecord(plan)) return null;
  const readMs = parseIsoMs(own(plan, 'read_at'));
  if (readMs === null || readMs > nowMs) return null;
  const ageMs = nowMs - readMs;
  const grey = ageMs > PLAN_FRESH_MS;
  const readAt = isoFromMs(readMs);

  let fiveHour = null;
  if (typeof plan.five_hour_left === 'number' && Number.isInteger(plan.five_hour_left)
      && plan.five_hour_left >= 0 && plan.five_hour_left <= 100
      && ageMs <= PLAN_FIVE_HOUR_TTL_MS) {
    const resetMs = plan.five_hour_reset ? parseIsoMs(plan.five_hour_reset) : null;
    const resetPassed = resetMs !== null && nowMs >= resetMs;
    fiveHour = {
      left: resetPassed ? null : plan.five_hour_left,
      reset: resetMs !== null ? isoFromMs(resetMs) : null,
      resetPassed,
      grey,
      readAt,
    };
  }

  let week = null;
  if (typeof plan.week_left === 'number' && Number.isInteger(plan.week_left)
      && plan.week_left >= 0 && plan.week_left <= 100
      && ageMs <= PLAN_WEEK_TTL_MS) {
    const resetMs = plan.week_reset ? parseIsoMs(plan.week_reset) : null;
    const resetPassed = resetMs !== null && nowMs >= resetMs;
    week = {
      left: resetPassed ? null : plan.week_left,
      reset: resetMs !== null ? isoFromMs(resetMs) : null,
      resetPassed,
      grey,
      readAt,
    };
  }

  if (!fiveHour && !week) return null;
  return {
    harness: plan.harness,
    plan: typeof plan.plan === 'string' && plan.plan ? plan.plan : null,
    readAt,
    grey,
    five_hour: fiveHour,
    week,
  };
}

/**
 * Merge plan entries from several leads (§4): newest live `five_hour` and
 * newest live `week` per `(harness, plan)`, two plans of one harness stay
 * two lines, and each figure keeps its own `readAt` and `grey` state.
 */
export function mergePlans(plans, nowMs) {
  assertNowMs(nowMs);
  if (!Array.isArray(plans)) return [];
  const byKey = new Map();
  for (const p of plans) {
    if (!isPlainRecord(p) || typeof p.harness !== 'string') continue;
    const aged = agePlan(p, nowMs);
    if (!aged) continue;
    const ms = parseIsoMs(aged.readAt);
    if (ms === null) continue;
    const key = planKey(p);
    let acc = byKey.get(key);
    if (!acc) {
      acc = {
        harness: aged.harness,
        plan: aged.plan,
        planMs: ms,
        five_hour: null,
        fiveHourMs: -Infinity,
        week: null,
        weekMs: -Infinity,
      };
      byKey.set(key, acc);
    }
    if (aged.five_hour && ms >= acc.fiveHourMs) {
      acc.five_hour = aged.five_hour;
      acc.fiveHourMs = ms;
      if (ms >= acc.planMs) {
        acc.plan = aged.plan;
        acc.planMs = ms;
      }
    }
    if (aged.week && ms >= acc.weekMs) {
      acc.week = aged.week;
      acc.weekMs = ms;
      if (ms >= acc.planMs) {
        acc.plan = aged.plan;
        acc.planMs = ms;
      }
    }
  }
  const out = [];
  for (const acc of byKey.values()) {
    if (!acc.five_hour && !acc.week) continue;
    const newestMs = Math.max(acc.fiveHourMs, acc.weekMs);
    out.push({
      harness: acc.harness,
      plan: acc.plan,
      readAt: isoFromMs(newestMs),
      grey: nowMs - newestMs > PLAN_FRESH_MS,
      five_hour: acc.five_hour,
      week: acc.week,
    });
  }
  return out;
}

function toMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return parseIsoMs(v);
}

/**
 * Classify a worker's display state from its record and external evidence (§5).
 *
 * `evidence`:
 *   - `newer`: boolean — file was written by a newer Curator version
 *   - `taskState`: string — plan's state for `worker.task` (e.g. 'merged', 'done', 'canceled')
 *   - `taskStateAt`: ISO string or ms — when the plan reached that state
 *   - `otherReportAt`: ISO string or ms — a report on the same task from an agent other than the lead
 *
 * States: `'sent'`, `'started'`, `'works'`, `'last-heard'`, `'no-news'`,
 *         `'finished'`, `'failed'`, `'stopped'`, `'task-merged'`, `'not-known'`.
 * A record with `sent`, without `taken`, not ended and not task-merged answers
 * `'sent'` with `at: sent` for two hours after its last sign (then `'no-news'`),
 * whoever else wrote about the task: only `taken` makes it started or working.
 */
export function workerState(worker, nowMs, evidence = {}) {
  assertNowMs(nowMs);
  const ev = isPlainRecord(evidence) ? evidence : {};

  if (ev.newer === true) {
    return { state: 'not-known', reason: 'newer-format', movement: 'still', grey: true, out: false, working: false };
  }
  if (!isPlainRecord(worker)) {
    return { state: 'not-known', reason: 'invalid', movement: 'still', grey: true, out: false, working: false };
  }

  const startedMs = parseIsoMs(own(worker, 'started'));
  const rawHeard = own(worker, 'heard');
  const heardMs = rawHeard !== undefined && rawHeard !== null ? parseIsoMs(rawHeard) : startedMs;
  const rawEnded = own(worker, 'ended');
  const endAtMs = isPlainRecord(rawEnded) ? parseIsoMs(own(rawEnded, 'at')) : null;
  const endHow = isPlainRecord(rawEnded) && typeof own(rawEnded, 'how') === 'string'
    ? own(rawEnded, 'how').trim().toLowerCase() : null;

  if (startedMs === null || startedMs > nowMs
      || heardMs === null || heardMs > nowMs
      || (rawEnded !== undefined && rawEnded !== null && (endAtMs === null || endAtMs > nowMs || !WORKER_END_SET.has(endHow)))) {
    return { state: 'not-known', reason: 'future-time', movement: 'still', grey: true, out: false, working: false };
  }

  const placeUnknown = !own(worker, 'where');

  if (endHow) {
    return {
      state: endHow,
      at: isoFromMs(endAtMs),
      movement: 'once',
      grey: false,
      out: false,
      working: false,
      placeUnknown,
    };
  }

  const taskState = typeof ev.taskState === 'string' ? ev.taskState.trim().toLowerCase() : '';
  const taskStateMs = toMs(ev.taskStateAt);
  if (TASK_DONE_STATES.has(taskState) && taskStateMs !== null && taskStateMs > startedMs && taskStateMs <= nowMs) {
    return {
      state: 'task-merged',
      taskState,
      at: isoFromMs(taskStateMs),
      movement: 'still',
      grey: false,
      out: false,
      working: false,
      placeUnknown,
    };
  }

  if (placeUnknown) {
    return {
      state: 'not-known',
      reason: 'no-place',
      movement: 'still',
      grey: true,
      out: false,
      working: false,
      placeUnknown: true,
    };
  }

  const hasLeadSign = heardMs > startedMs;
  const otherMs = toMs(ev.otherReportAt);
  const hasOtherSign = otherMs !== null && otherMs > startedMs && otherMs <= nowMs;
  const hasLaterSign = hasLeadSign || hasOtherSign;

  let lastSignMs = startedMs;
  if (hasLeadSign && heardMs > lastSignMs) lastSignMs = heardMs;
  if (hasOtherSign && otherMs > lastSignMs) lastSignMs = otherMs;

  const ageMs = nowMs - lastSignMs;

  // Sent and no report that an agent took it: it lies there. Another agent's save that names the task (the builder
  // that paused it here) or `sent` said once more is no start, so nobody is said to work on it.
  const sentMs = parseIsoMs(own(worker, 'sent'));
  const rawTaken = own(worker, 'taken');
  const hasTaken = rawTaken !== undefined && rawTaken !== null && rawTaken !== '';
  if (sentMs !== null && !hasTaken) {
    if (ageMs <= LAST_HEARD_WINDOW_MS) {
      return {
        state: 'sent',
        at: isoFromMs(sentMs),
        movement: 'once',
        grey: false,
        out: true,
        working: false,
        placeUnknown: false,
      };
    }
    return {
      state: 'no-news',
      at: isoFromMs(lastSignMs),
      movement: 'still',
      grey: true,
      out: false,
      working: false,
      placeUnknown: false,
    };
  }

  if (!hasLaterSign) {
    if (ageMs <= LAST_HEARD_WINDOW_MS) {
      return {
        state: 'started',
        at: isoFromMs(startedMs),
        movement: 'once',
        grey: false,
        out: true,
        working: false,
        placeUnknown: false,
      };
    }
    return {
      state: 'no-news',
      at: isoFromMs(startedMs),
      movement: 'still',
      grey: true,
      out: false,
      working: false,
      placeUnknown: false,
    };
  }

  if (ageMs <= WORKS_WINDOW_MS) {
    return {
      state: 'works',
      at: isoFromMs(lastSignMs),
      movement: 'per-sign',
      grey: false,
      out: true,
      working: true,
      placeUnknown: false,
    };
  }

  if (ageMs <= LAST_HEARD_WINDOW_MS) {
    return {
      state: 'last-heard',
      at: isoFromMs(lastSignMs),
      movement: 'still',
      grey: false,
      out: true,
      working: false,
      placeUnknown: false,
    };
  }

  return {
    state: 'no-news',
    at: isoFromMs(lastSignMs),
    movement: 'still',
    grey: true,
    out: false,
    working: false,
    placeUnknown: false,
  };
}

/**
 * Count workers by §5's rule:
 *   - `active` (out) = started + works + last-heard, also broken down by `where`
 *   - `noNews` counted apart
 *   - `taskMerged`, `ended`, `notKnown` not counted as out
 */
export function countWorkers(items) {
  const byWhere = new Map();
  let active = 0;
  let noNews = 0;
  let ended = 0;
  let taskMerged = 0;
  let notKnown = 0;

  for (const item of items || []) {
    if (!isPlainRecord(item)) continue;
    const st = item.status || item;
    if (st.out === true) {
      active++;
      const where = item.worker && item.worker.where ? item.worker.where : item.where;
      if (typeof where === 'string' && where) {
        byWhere.set(where, (byWhere.get(where) || 0) + 1);
      }
    } else if (st.state === 'no-news') {
      noNews++;
    } else if (st.state === 'task-merged') {
      taskMerged++;
    } else if (WORKER_END_SET.has(st.state)) {
      ended++;
    } else {
      notKnown++;
    }
  }

  const outByWhere = Object.create(null);
  for (const [k, v] of byWhere) outByWhere[k] = v;

  return {
    active,
    noNews,
    ended,
    taskMerged,
    notKnown,
    byWhere: outByWhere,
  };
}

/**
 * Where a pass-tracked worker currently sits, or null if not tracked / finished.
 *   - ended: `'not-sent'` when it failed before an agent in the cloud took it (`pass: true` only),
 *            `'here'` when stopped outside the cloud, else `null`
 *   - open:  `'cloud'` when `where === 'cloud'`, else `'here'`
 */
export function passPlaceOf(w) {
  if (!isPlainRecord(w) || typeof w.pass !== 'boolean') return null;
  if (w.ended) {
    const how = isPlainRecord(w.ended) && typeof w.ended.how === 'string'
      ? w.ended.how.trim().toLowerCase()
      : '';
    if (how === 'failed' && !w.taken && w.pass === true) {
      const startedEqEnded = typeof w.started === 'string' && typeof w.ended.at === 'string'
        && (w.started === w.ended.at || (parseIsoMs(w.started) !== null && parseIsoMs(w.started) === parseIsoMs(w.ended.at)));
      // It worked here until then, or this is the first word about it: it never got out. Begun in the cloud and failed there is not this.
      if (w.sent || startedEqEnded || w.where !== 'cloud') return 'not-sent';
    }
    if (how === 'stopped' && w.where !== 'cloud') return 'here';
    return null;
  }
  return w.where === 'cloud' ? 'cloud' : 'here';
}

function passLatestMs(w) {
  const h = parseIsoMs(w.heard);
  const e = isPlainRecord(w.ended) ? parseIsoMs(w.ended.at) : null;
  const s = parseIsoMs(w.started);
  let best = -Infinity;
  if (h !== null && h > best) best = h;
  if (e !== null && e > best) best = e;
  if (best === -Infinity && s !== null) best = s;
  return best;
}

/**
 * Collapse pass-tracked worker entries to at most one item per task (or per
 * worker id when no task). Deduplicates before dropping `passPlaceOf === null`
 * so a newer `finished` or cloud-`stopped` record suppresses an older open one.
 */
export function passItemsOf(entries, nowMs) {
  assertNowMs(nowMs);
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const valid = [];
  for (const entry of entries) {
    if (!isPlainRecord(entry) || !isPlainRecord(entry.worker)) continue;
    if (typeof entry.worker.id !== 'string' || !entry.worker.id) continue;
    if (typeof entry.worker.pass !== 'boolean') continue;
    valid.push(entry);
  }
  if (!valid.length) return [];

  const liveSet = new Set(pruneWorkers(valid.map((e) => e.worker), nowMs, { mode: 'file' }));
  const byKey = new Map();
  for (const entry of valid) {
    if (!liveSet.has(entry.worker)) continue;
    const w = entry.worker;
    const key = w.task ? `task:${w.task}` : `id:${w.id}`;
    const latestMs = passLatestMs(w);
    const isEnded = Boolean(w.ended);
    const prev = byKey.get(key);
    if (!prev || latestMs > prev.latestMs || (latestMs === prev.latestMs && isEnded && !prev.isEnded)) {
      byKey.set(key, { entry, latestMs, isEnded });
    }
  }

  const items = [];
  for (const { entry } of byKey.values()) {
    const w = entry.worker;
    const taskState = typeof entry.taskState === 'string' ? entry.taskState.trim().toLowerCase() : '';
    if (TASK_DONE_STATES.has(taskState)) continue;
    const place = passPlaceOf(w);
    if (place === null) continue;
    items.push({
      id: w.id,
      task: w.task || null,
      harness: w.harness || null,
      label: entry.harnessLabel || null,
      place,
      sentAt: w.sent || null,
      takenAt: w.taken || (w.sent ? null : (place === 'cloud' ? w.started : null)),
      open: w.pass === true,
      ...(typeof w.asks === 'string' && w.asks ? { asksAt: w.asks } : {}),
    });
  }

  items.sort((a, b) => {
    const ta = a.task || '';
    const tb = b.task || '';
    if (ta !== tb) {
      if (!ta) return 1;
      if (!tb) return -1;
      return ta < tb ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return items;
}

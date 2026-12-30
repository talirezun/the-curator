/**
 * src/brain/spec.js — v4.18.0: the Spec (`SPEC.md`) of an orchestrated project,
 * and the one rule that decides a task's state on screen.
 *
 * PURE: no I/O, no clock, no imports. The app (routes/memory.js), the MCP
 * (save_spec, get_project_context) and the suites all read a Spec through this
 * one module, so they can never disagree about what a line means
 * (CONTRACT-v4180 §2.2, §2.4).
 *
 *   parseSpec(text)          → the front matter, Goal, Decisions and Tasks, and
 *                              every line that could not be read as a WARNING
 *                              (never dropped — rule 4)
 *   splitFrontMatter(text)   → { front, body } (the agent may send either)
 *   serialiseSpec(front, body) → the file's bytes: front matter the SERVER
 *                              writes (version, saved, orchestrator, agents),
 *                              then the agent's body verbatim
 *   taskBoard({...})         → each task's state, from the Spec line and the
 *                              assignee's newest report (§2.4)
 *
 * Nothing here writes to stdout (it is reachable from mcp/).
 */

export const SPEC_FILENAME = 'SPEC.md';
/** The format of one person's project (`curator-spec: 1`). */
export const SPEC_FORMAT = 1;
/**
 * v4.19.0 — the format of a Team project's Spec (`curator-spec: 2`): tasks may
 * name a person (`by: @login`), and the server's front matter carries `team`
 * (the number of the owner's record it was written under), `people`
 * (login=account number, so a renamed login never moves a task), `offers` (the
 * version each task was given to its person) and `earlier` (who had it before).
 * An older reader shows it as written by a newer version and never writes over it.
 */
export const SPEC_FORMAT_TEAM = 2;
export const SPEC_MAX_BYTES = 64 * 1024;
export const SPEC_MAX_TASKS = 200;
export const MAX_TASK_NOTE_CHARS = 200;
/** The six task states, wire values, in board order. */
export const TASK_STATES = Object.freeze(['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled']);
/**
 * What a worker may REPORT on its own save (`save_working_state` `tasks`).
 * `done` (v4.22.0): the work is finished. On disk and in a team copy it is
 * written `state: "in-review", done: true` (`reportWire`), so an app that does
 * not know it shows the task In review, never as still being worked on.
 */
export const REPORT_STATES = Object.freeze(['in-progress', 'in-review', 'done', 'blocked', 'released']);
export const reportWire = (r) => (r && r.state === 'done' ? { ...r, state: 'in-review', done: true } : r);
export const reportStateOf = (e) => (e.state === 'in-review' && e.done === true ? 'done' : e.state);
/**
 * v4.20.0 (F59): the RESULT of a review, reported by the agent the plan names
 * as `review:` on its own save's `tasks`: `{id, review, commit?, pr?, note?}`,
 * with no `state` of its own. It never moves the task.
 */
export const REVIEW_RESULTS = Object.freeze(['approved', 'changes-requested']);
const COMMIT_RE = /^[0-9a-f]{7,40}$/;
/** At most this many task reports on one save. */
export const MAX_TASK_REPORTS = 20;
export const KNOWN_TASK_KEYS = Object.freeze(['status', 'by', 'pr', 'needs', 'review', 'merge', 'note']);

const SEG = '[a-z0-9][a-z0-9._-]{0,63}';
/** An agent: `<scope>/<machine>`, the two path segments its state lives under. */
export const AGENT_RE = new RegExp(`^${SEG}/${SEG}$`, 'i');
export const TASK_ID_RE = /^T-\d{3,}$/;
const TASK_LINE_RE = /^- \[( |x)\] (T-\d{3,}) (.+?)(?: \| (.*))?$/;
const TASK_ID_ANY_RE = /\bT-\d{3,}\b/;
const PAIR_RE = /^([a-z][a-z0-9_-]*):[ \t]*(.*)$/i;

/** A person: `@login`, or `@#200` (the GitHub account number) when no login is known. */
export const PERSON_REF_RE = /^@(?:[a-z0-9][a-z0-9_-]{0,38}|#[1-9][0-9]{0,11})$/i;
/** In a PUBLISHED copy only: `<agent harness>@<computer>`, an agent of the copy's own author. Never a path. */
export const PUBLISHED_AGENT_RE = /^[a-z0-9][a-z0-9._-]{0,39}@[0-9a-f]{8}$/;

export function isAgent(s) {
  return typeof s === 'string' && AGENT_RE.test(s) && !s.split('/').some((p) => p.includes('..'));
}

/** Split leading `---` front matter from the body. `front` is null when absent. */
export function splitFrontMatter(text) {
  const t = typeof text === 'string' ? text.replace(/^﻿/, '') : '';
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(t);
  if (!m) return { front: null, frontText: null, body: t };
  const front = {};
  for (const line of m[1].split(/\r?\n/)) {
    const p = /^([A-Za-z][A-Za-z0-9_-]*):[ \t]*(.*?)[ \t]*$/.exec(line);
    if (p) front[p[1]] = p[2];
  }
  return { front, frontText: m[1], body: t.slice(m[0].length) };
}

const PERSON_ID_RE = /^[1-9][0-9]{0,11}$/;
/** Small clock-skew allowance when checking whether a merge time is in the future (matches work-history.js). */
export const MERGE_TIME_SKEW_MS = 5 * 60 * 1000;
const ISO_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/i;

/**
 * Validate a task's merge time: strict ISO-8601 date-time with timezone (no
 * calendar rollovers like Feb 30) or positive epoch ms, and never in the future
 * beyond `skewMs` when `now` is given. Returns canonical UTC ISO string or null.
 * Pure.
 */
export function validMergeTime(v, now = null, skewMs = MERGE_TIME_SKEW_MS) {
  let ms = NaN;
  if (typeof v === 'number') {
    ms = v;
  } else if (typeof v === 'string') {
    const s = v.trim();
    if (!s || s.length > 40) return null;
    const m = ISO_DATETIME_RE.exec(s);
    if (!m) return null;
    const yr = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
    const hr = Number(m[4]), mi = Number(m[5]), sc = Number(m[6]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31 || hr > 23 || mi > 59 || sc > 59) return null;
    const cal = new Date(Date.UTC(yr, mo - 1, da));
    if (cal.getUTCFullYear() !== yr || cal.getUTCMonth() !== mo - 1 || cal.getUTCDate() !== da) return null;
    if (m[9] && (Number(m[10]) > 23 || Number(m[11]) > 59)) return null;
    ms = Date.parse(s);
  } else {
    return null;
  }
  if (!Number.isFinite(ms) || ms <= 0) return null;
  if (Number.isFinite(now) && ms > now + skewMs) return null;
  return new Date(ms).toISOString();
}

/** `T-001=2026-12-10T08:00:00.000Z, T-002=…` → Map(id → canonical UTC ISO). Malformed or future entries are dropped. */
export function parseMergedMap(v, now = null) {
  const out = new Map();
  for (const part of String(v || '').split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const id = part.slice(0, eq).trim();
    const raw = part.slice(eq + 1).trim();
    if (!TASK_ID_RE.test(id) || out.size >= SPEC_MAX_TASKS || out.has(id)) continue;
    const iso = validMergeTime(raw, now);
    if (iso) out.set(id, iso);
  }
  return out;
}
/** `ben-demo=200, cara=300` → Map(lowercase login → id). */
export function parsePeopleMap(v) {
  const out = new Map();
  for (const part of String(v || '').split(',')) {
    const m = /^([a-z0-9][a-z0-9_-]{0,38})=([1-9][0-9]{0,11})$/i.exec(part.trim());
    if (m && out.size < 64 && !out.has(m[1].toLowerCase())) out.set(m[1].toLowerCase(), Number(m[2]));
  }
  return out;
}
/** `T-009=12, T-010r=13` → Map('T-009' | 'T-010r' → version). `r` marks a review. */
export function parseOffersMap(v) {
  const out = new Map();
  for (const part of String(v || '').split(',')) {
    const m = /^(T-\d{3,}r?)=(\d{1,9})$/.exec(part.trim());
    if (m && out.size < SPEC_MAX_TASKS * 2) out.set(m[1], Number(m[2]));
  }
  return out;
}
/** `T-009=300+100` → Map(id → [person ids], newest first). */
export function parseEarlierMap(v) {
  const out = new Map();
  for (const part of String(v || '').split(',')) {
    const m = /^(T-\d{3,})=([0-9+]{1,80})$/.exec(part.trim());
    if (!m || out.size >= SPEC_MAX_TASKS) continue;
    const ids = m[2].split('+').filter((x) => PERSON_ID_RE.test(x)).map(Number).slice(0, 5);
    if (ids.length) out.set(m[1], ids);
  }
  return out;
}
const mapLine = (m, join = (x) => x) => [...(m || new Map())].map(([k, v]) => `${k}=${join(v)}`).join(', ');

function agentList(v) {
  if (typeof v !== 'string' || !v.trim()) return [];
  return [...new Set(v.split(',').map((x) => x.trim()).filter(isAgent))];
}

/**
 * Parse a Spec. Never throws. `opts.requireFront` (the stored file) makes a
 * missing or newer front matter a defect; a body an agent sends to save_spec
 * may come without one (the server writes it).
 * `opts.team` (v4.19.0): read the assignees of a Team project (`@login`,
 * `@#200`, and a published copy's `<agent>@<computer>`). A `curator-spec: 2`
 * file turns it on by itself; without either, `@login` stays an unreadable line.
 *
 * @returns {{ ok, error?, newer?, front, title, goal, decisions, tasks, warnings, ids, taskLines, bytes }}
 *   tasks:    [{ id, title, checked, status, by, pr, needs, review, merge, note, extra, line }]
 *   warnings: [{ line, text, reason }]  — 1-based line numbers of the WHOLE text
 *   ids:      every task id the text names, readable or not (an unreadable line
 *             still holds its id: a task is never "removed" by a typo)
 */
export function parseSpec(text, opts = {}) {
  const raw = typeof text === 'string' ? text : '';
  const bytes = Buffer.byteLength(raw, 'utf8');
  const { front, frontText, body } = splitFrontMatter(raw);
  const out = {
    ok: true, front: null, title: null, goal: '', decisions: '', tasks: [], warnings: [], ids: [], taskLines: 0, bytes,
  };
  if (front) {
    const fmt = Number(front['curator-spec']);
    out.front = {
      format: Number.isInteger(fmt) ? fmt : null,
      project: typeof front.project === 'string' ? front.project.slice(0, 64) : null,
      version: /^\d+$/.test(front.version || '') ? Number(front.version) : null,
      orchestrator: isAgent(front.orchestrator) ? front.orchestrator : null,
      agents: agentList(front.agents),
      saved: typeof front.saved === 'string' && Number.isFinite(Date.parse(front.saved)) ? new Date(Date.parse(front.saved)).toISOString() : null,
    };
    // When each merged task was merged. Not enumerable: the head's own keys, and so every reply or record that
    // carries a parsed plan, stay byte for byte what they were (test-team-versions §1 pins them).
    Object.defineProperty(out.front, 'merged', { value: parseMergedMap(front.merged, Number.isFinite(opts.now) ? opts.now : null), enumerable: false });
    if (out.front.format === SPEC_FORMAT_TEAM) {
      out.front.team = /^\d{1,9}$/.test(front.team || '') ? Number(front.team) : null;
      out.front.people = parsePeopleMap(front.people);
      out.front.offers = parseOffersMap(front.offers);
      out.front.earlier = parseEarlierMap(front.earlier);
    }
    if (out.front.format === null) { out.ok = false; out.error = 'no-format'; }
    else if (out.front.format > SPEC_FORMAT_TEAM) { out.ok = false; out.newer = true; out.error = 'spec-newer'; }
  } else if (opts.requireFront) {
    out.ok = false; out.error = 'no-front-matter';
  }
  const team = opts.team === true || !!(out.front && out.front.format === SPEC_FORMAT_TEAM);
  const offset = frontText === null ? 0 : frontText.split(/\r?\n/).length + 2;
  const lines = body.split(/\r?\n/);
  let section = null;
  let goal = [], decisions = [];
  let last = null;
  const seenIds = new Set();
  const allIds = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1 + offset;
    const h1 = /^#[ \t]+(.+?)[ \t]*$/.exec(line);
    if (h1 && !out.title) { out.title = h1[1].replace(/^Spec:\s*/i, '').slice(0, 200); continue; }
    const h2 = /^##[ \t]+(.+?)[ \t]*$/.exec(line);
    if (h2) { section = h2[1].trim().toLowerCase(); last = null; continue; }
    if (section === 'goal') { goal.push(line); continue; }
    if (section === 'decisions') { decisions.push(line); continue; }
    if (section !== 'tasks') continue;
    if (!line.trim()) { last = null; continue; }
    if (/^[ \t]{2,}\S/.test(line) && last) {
      // An indented line under a task is that task's note (rule 4).
      const more = line.trim();
      const note = last.note ? `${last.note} ${more}` : more;
      if (note.length > MAX_TASK_NOTE_CHARS) {
        last.note = note.slice(0, MAX_TASK_NOTE_CHARS);
        out.warnings.push({ line: lineNo, text: line.slice(0, 300), reason: `the note of ${last.id} is over ${MAX_TASK_NOTE_CHARS} characters; the rest is not shown` });
      } else last.note = note;
      continue;
    }
    if (/^- \[/.test(line)) out.taskLines++;
    const idHit = TASK_ID_ANY_RE.exec(line);
    if (idHit) allIds.add(idHit[0]);
    const r = parseTaskLine(line, { team });
    if (!r.ok) {
      out.warnings.push({ line: lineNo, text: line.slice(0, 300), reason: r.reason });
      last = null;
      continue;
    }
    const t = r.task;
    if (seenIds.has(t.id)) {
      out.warnings.push({ line: lineNo, text: line.slice(0, 300), reason: `${t.id} is listed twice; the first line counts` });
      last = null;
      continue;
    }
    seenIds.add(t.id);
    t.line = lineNo;
    out.tasks.push(t);
    last = t;
  }
  out.goal = goal.join('\n').trim();
  out.decisions = decisions.join('\n').trim();
  out.ids = [...new Set([...out.tasks.map((t) => t.id), ...allIds])];
  return out;
}

/** One task line → { ok, task } | { ok:false, reason }. Pure. */
export function parseTaskLine(line, { team = false } = {}) {
  const m = TASK_LINE_RE.exec(String(line || ''));
  if (!m) return { ok: false, reason: 'not a task line: "- [ ] T-012 Title | status: …"' };
  const task = {
    id: m[2], title: m[3].trim().slice(0, 200), checked: m[1] === 'x',
    status: 'todo', by: null, pr: null, needs: [], review: null, merge: null, note: null, extra: {},
  };
  if (m[4] !== undefined) {
    for (const part of m[4].split(' | ')) {
      const p = PAIR_RE.exec(part.trim());
      if (!p) return { ok: false, reason: `"${part.trim().slice(0, 40)}" is not a key: value pair` };
      const key = p[1].toLowerCase();
      const val = p[2].trim();
      if (!KNOWN_TASK_KEYS.includes(key)) { task.extra[key] = val.slice(0, 200); continue; }
      if (key === 'status') {
        if (!TASK_STATES.includes(val)) return { ok: false, reason: `status "${val.slice(0, 30)}" is not one of ${TASK_STATES.join(', ')}${val === 'done' ? '; a finished task is `merged` in the Spec, also when there was nothing to merge' : ''}` };
        task.status = val;
      } else if (key === 'by' || key === 'review') {
        if (val === '-' || val === '') { task[key] = null; continue; }
        if (team && (PERSON_REF_RE.test(val) || PUBLISHED_AGENT_RE.test(val))) { task[key] = val; continue; }
        if (team && !isAgent(val)) return { ok: false, reason: `${key} "${val.slice(0, 60)}" is not @login, <scope>/<machine> or -` };
        if (!isAgent(val)) return { ok: false, reason: `${key} "${val.slice(0, 60)}" is not <scope>/<machine> or -` };
        task[key] = val;
      } else if (key === 'needs') {
        const ids = val.split(',').map((x) => x.trim()).filter(Boolean);
        if (!ids.every((x) => TASK_ID_RE.test(x))) return { ok: false, reason: `needs "${val.slice(0, 60)}" is not a list of task ids` };
        task.needs = [...new Set(ids)];
      } else if (key === 'merge') {
        if (val !== 'you' && val !== '') return { ok: false, reason: 'merge is "you" or absent' };
        task.merge = val === 'you' ? 'you' : null;
      } else if (key === 'pr') {
        task.pr = val ? val.slice(0, 300) : null;
      } else if (key === 'note') {
        if (val.length > MAX_TASK_NOTE_CHARS) return { ok: false, reason: `note is over ${MAX_TASK_NOTE_CHARS} characters` };
        task.note = val || null;
      }
    }
  }
  return { ok: true, task };
}

/**
 * The file's bytes: the server's front matter, then the agent's body (its own
 * front matter, if it sent one, is replaced). Key order fixed.
 */
export function serialiseSpec(front, body) {
  const f = front || {};
  // v4.19.0: `team` (an integer) makes it a Team project's Spec; without it
  // every byte is format 1's, as before.
  const team = Number.isInteger(f.team);
  const b = splitFrontMatter(typeof body === 'string' ? body : '').body.replace(/^\n+/, '');
  const bodyTail = b.endsWith('\n') ? b : `${b}\n`;
  const head = [
    '---',
    `curator-spec: ${team ? SPEC_FORMAT_TEAM : SPEC_FORMAT}`,
    `project: ${f.project || ''}`,
    `version: ${Number.isInteger(f.version) ? f.version : 0}`,
    `orchestrator: ${f.orchestrator || ''}`,
    `agents: ${(f.agents || []).join(', ')}`,
    `saved: ${f.saved || ''}`,
  ];
  const tail = [
    ...(team ? [
      `team: ${f.team}`,
      `people: ${mapLine(f.people)}`,
      `offers: ${mapLine(f.offers)}`,
      `earlier: ${mapLine(f.earlier, (v) => v.join('+'))}`,
    ] : []),
    '---',
  ];
  const baseText = `${[...head, ...tail].join('\n')}\n${bodyTail}`;
  const mergedEntries = f.merged instanceof Map
    ? [...f.merged.entries()]
    : f.merged && typeof f.merged === 'object' ? Object.entries(f.merged) : [];
  const validMerged = mergedEntries
    .filter(([k]) => TASK_ID_RE.test(k))
    .map(([k, v]) => [k, validMergeTime(v)])
    .filter(([, v]) => v);
  let mergedLine = '';
  if (validMerged.length) {
    // Keep the whole file within the reader cap (SPEC_MAX_BYTES + 4096); leave out the oldest times first.
    const avail = (SPEC_MAX_BYTES + 4096) - Buffer.byteLength(baseText, 'utf8');
    const byNewest = validMerged.slice().sort((x, y) => {
      const dt = Date.parse(y[1]) - Date.parse(x[1]);
      if (dt !== 0) return dt;
      return x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : 0;
    });
    const kept = [];
    let lineBytes = 9; // 'merged: ' (8) + '\n' (1)
    for (const pair of byNewest) {
      const entryBytes = Buffer.byteLength(`${pair[0]}=${pair[1]}`, 'utf8');
      const need = (kept.length ? 2 : 0) + entryBytes;
      if (lineBytes + need > avail) break;
      kept.push(pair);
      lineBytes += need;
    }
    if (kept.length) {
      mergedLine = kept
        .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
        .map(([k, v]) => `${k}=${v}`)
        .join(', ');
    }
  }
  if (!mergedLine) return baseText;
  return `${[...head, `merged: ${mergedLine}`, ...tail].join('\n')}\n${bodyTail}`;
}

/** A PR value → `{label, url}` (a GitHub URL keeps its number as the label). */
export function prOf(v, repoUrl = null) {
  if (typeof v !== 'string' || !v.trim()) return null;
  const s = v.trim();
  const url = /^https:\/\/[^\s]+$/.exec(s);
  if (url) {
    const n = /\/pull\/(\d+)/.exec(s);
    return { label: n ? `#${n[1]}` : s.slice(0, 60), url: s.slice(0, 300) };
  }
  const n = /^#?(\d+)$/.exec(s);
  if (n) return { label: `#${n[1]}`, url: repoUrl ? `${repoUrl.replace(/\/+$/, '')}/pull/${n[1]}` : null };
  return { label: s.slice(0, 60), url: null };
}

/**
 * Validate a worker's `tasks` (save_working_state). Returns the records kept,
 * the bullet lines for current.md's `## Tasks` section, and notes for what was
 * dropped (loss words: these really are not recorded).
 */
export function sanitiseTaskReports(raw, { label = 'tasks' } = {}) {
  const notes = [];
  if (raw === undefined || raw === null) return { records: [], items: [], notes, named: new Map() };
  if (!Array.isArray(raw)) {
    notes.push(`${label}: dropped 1 value that was not a list of {id, state}`);
    return { records: [], items: [], notes, named: new Map() };
  }
  const records = [];
  // v4.20.0: what each reviewer says it reviewed (`of`, the builder's report time it read), id → ms or null.
  // Kept apart from the records: only the store's resolution of it (stampReviews) is ever written.
  const named = new Map();
  let bad = 0;
  const seen = new Set();
  for (const e of raw) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) { bad++; continue; }
    const id = typeof e.id === 'string' ? e.id.trim() : '';
    const state = typeof e.state === 'string' ? e.state.trim() : (typeof e.status === 'string' ? e.status.trim() : '');
    const review = REVIEW_RESULTS.includes(typeof e.review === 'string' ? e.review.trim() : '') ? e.review.trim() : null;
    if (!TASK_ID_RE.test(id) || !(REPORT_STATES.includes(state) || (review && !state))) { bad++; continue; }
    if (seen.has(id)) { bad++; continue; }
    seen.add(id);
    const rec = { id, ...(state ? { state } : {}), ...(review ? { review } : {}) };
    if (review && typeof e.commit === 'string' && e.commit.trim()) {
      const c = e.commit.trim().toLowerCase();
      if (COMMIT_RE.test(c)) rec.commit = c; else notes.push(`${label}: ${id} commit dropped, it is not 7 to 40 hex characters`);
    }
    // `of: null` names something too: the builder had reported nothing when it was read.
    if (review && e.of === null) named.set(id, null);
    else if (review && e.of !== undefined && e.of !== '') {
      const ms = typeof e.of === 'string' ? Date.parse(e.of.trim()) : NaN;
      if (Number.isFinite(ms)) named.set(id, ms); else notes.push(`${label}: ${id} of dropped, it is not a time`);
    }
    if (typeof e.pr === 'string' && e.pr.trim()) rec.pr = e.pr.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300);
    if (typeof e.note === 'string' && e.note.trim()) {
      const note = Array.from(e.note.trim().replace(/[\u0000-\u001f\u007f]/g, ' '));
      rec.note = note.slice(0, MAX_TASK_NOTE_CHARS).join('').trimEnd();
      if (note.length > MAX_TASK_NOTE_CHARS) notes.push(`${label}: ${id} note truncated to ${MAX_TASK_NOTE_CHARS} chars (was ${note.length}); put the whole text in nowState or observations`);
    }
    records.push(rec);
  }
  if (bad) {
    notes.push(`${label}: dropped ${bad} entr${bad === 1 ? 'y' : 'ies'} — each is {id: "T-004", state: `
      + `${REPORT_STATES.map((s) => `"${s}"`).join('|')}} or, from its reviewer, {id, review: ${REVIEW_RESULTS.map((s) => `"${s}"`).join('|')}}, each id once`);
  }
  if (records.length > MAX_TASK_REPORTS) {
    const over = records.length - MAX_TASK_REPORTS;
    records.length = MAX_TASK_REPORTS;
    notes.push(`${label}: dropped ${over} entr${over === 1 ? 'y' : 'ies'} over the ${MAX_TASK_REPORTS}-task cap`);
  }
  const items = records.map((r) => [r.id, r.state, r.review && `review: ${r.review}`, r.commit && `commit ${r.commit}`, r.pr, r.note].filter(Boolean).join(' · '));
  for (const id of named.keys()) if (!records.some((r) => r.id === id)) named.delete(id);
  return { records, items, notes, named };
}

/** Journal `tasks` back to records (untrusted: another computer's file). */
export function readTaskReports(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const e of v.slice(0, MAX_TASK_REPORTS)) {
    if (!e || typeof e !== 'object') continue;
    if (typeof e.id !== 'string' || !TASK_ID_RE.test(e.id) || !REPORT_STATES.includes(e.state)) continue;
    const r = { id: e.id, state: reportStateOf(e) };
    if (typeof e.pr === 'string' && e.pr) r.pr = e.pr.slice(0, 300);
    if (typeof e.note === 'string' && e.note) r.note = e.note.slice(0, MAX_TASK_NOTE_CHARS);
    out.push(r);
  }
  return out;
}

/**
 * Journal `tasks` back to the review results in it (untrusted). `of` is what the
 * review was about, stamped by the store: the time of the builder's newest report
 * then, null when there was none, undefined when the store could not tell.
 */
export function readTaskReviews(v) {
  const out = [];
  for (const e of Array.isArray(v) ? v.slice(0, MAX_TASK_REPORTS) : []) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !TASK_ID_RE.test(e.id) || !REVIEW_RESULTS.includes(e.review)) continue;
    const ofMs = typeof e.of === 'string' ? Date.parse(e.of) : NaN;
    out.push({
      id: e.id, result: e.review, of: e.of === null ? null : Number.isFinite(ofMs) ? ofMs : undefined,
      ...(typeof e.commit === 'string' && COMMIT_RE.test(e.commit) ? { commit: e.commit } : {}),
      ...(typeof e.pr === 'string' && e.pr ? { pr: e.pr.slice(0, 300) } : {}),
      ...(typeof e.note === 'string' && e.note ? { note: e.note.slice(0, MAX_TASK_NOTE_CHARS) } : {}),
    });
  }
  return out;
}

/** The time (ms) of the assignee's newest report on a task, whatever the plan said since; null when none. */
export function newestBuildReport(reports, t) {
  let at = null;
  for (const r of Array.isArray(reports) ? reports : []) {
    if (!r || !t.by || r.agent !== t.by || !Number.isFinite(r.at) || !(r.tasks || []).some((x) => x && x.id === t.id)) continue;
    if (at === null || r.at > at) at = r.at;
  }
  return at;
}

/**
 * The review that counts for a task, or null (F59). Only the agent the plan
 * names NOW as `review:`, never the one who builds it; its newest result.
 * `outdated` when it does not cover what is there now: the builder reported
 * since (compared by that report's OWN time, never across two clocks), the
 * pull request is another one, or the task went back to work. Pure.
 */
function reviewOf(row, t, rs) {
  if (!t.review || t.review === t.by) return null;
  for (const r of rs) {
    if (r.agent !== t.review) continue;
    const v = (Array.isArray(r.reviews) ? r.reviews : []).find((x) => x && x.id === t.id);
    if (!v) continue;
    const label = (x) => { const p = prOf(x); return p ? p.label : null; };
    let outdated = v.of === undefined || v.of !== newestBuildReport(rs, t)
      || (!!v.pr && !!row.pr && label(v.pr) !== label(row.pr)) || !['in-review', 'merged'].includes(row.state);
    // A finished or given-back task never shows its review as outdated (orchestrator decision).
    if (row.state === 'merged' || row.state === 'canceled' || row.givenBackBy) outdated = false;
    return { result: v.result, agent: r.agent, at: r.at, outdated, ...(v.commit ? { commit: v.commit } : {}), ...(v.note ? { note: v.note } : {}) };
  }
  return null;
}

/**
 * THE RULE (§2.4), pure. Which state each task shows, and why.
 *
 * @param {object} p
 *   spec      parseSpec() result
 *   specSavedMs  the Spec's `saved` (ms) — a report counts only when newer
 *   newerThan(t) v4.19.0, Team projects only: the time a report on THIS task
 *             must be newer than (ms), instead of specSavedMs
 *   reports   [{ agent, at (ms), tasks: [{id, state, pr?, note?}], reviews?: readTaskReviews(), headline? }]
 *             every report of every agent, any order
 * @returns {{ tasks, counts, needsYou }}
 *   tasks[i]: { id, title, state, by, review, needs, after, merge, note, pr,
 *               since (ms|null), source: 'spec'|'report', givenBackBy,
 *               needsYou: 'blocked'|'merge'|null, otherReports: [{agent, state, at}],
 *               done?: true (its agent reported it finished; see settleDone),
 *               reviewed?: { result, agent, at, outdated, commit?, note? } (F59; never moves the task) }
 *   tasks[i].state is one of TASK_STATES, or 'done'.
 */
export function taskBoard({ spec, specSavedMs = null, reports = [], newerThan = null, now = Date.now() } = {}) {
  const tasks = [];
  const counts = Object.fromEntries([...TASK_STATES, 'done'].map((s) => [s, 0]));
  const needsYou = [];
  const list = (spec && Array.isArray(spec.tasks)) ? spec.tasks : [];
  const status = new Map(list.map((t) => [t.id, t.status]));
  const frontMerged = spec && spec.front && spec.front.merged instanceof Map ? spec.front.merged : null;
  const mergedAtFor = (id) => {
    const iso = frontMerged ? validMergeTime(frontMerged.get(id), now) : null;
    return iso ? Date.parse(iso) : null;
  };
  const rs = (Array.isArray(reports) ? reports : [])
    .filter((r) => r && typeof r.agent === 'string' && Number.isFinite(r.at) && Array.isArray(r.tasks))
    .sort((a, b) => b.at - a.at);
  for (const t of list) {
    const row = {
      id: t.id, title: t.title, state: t.status, by: t.by, review: t.review, needs: t.needs.slice(),
      after: [], merge: t.merge, note: t.note, pr: t.pr,
      since: t.status === 'merged' ? mergedAtFor(t.id) : (Number.isFinite(specSavedMs) ? specSavedMs : null),
      source: 'spec', givenBackBy: null, needsYou: null, otherReports: [],
    };
    const final = t.status === 'merged' || t.status === 'canceled';
    // Rule 3: the ASSIGNEE's newest report on this task, newer than the Spec.
    let mine = null;
    for (const r of rs) {
      const rec = r.tasks.find((x) => x && x.id === t.id);
      if (!rec) continue;
      if (r.agent !== t.by) {
        // Rule 4: never moves the task; Pro shows it as a note.
        if (row.otherReports.length < 5) row.otherReports.push({ agent: r.agent, state: rec.state, at: r.at });
        continue;
      }
      if (!mine) mine = { r, rec };
    }
    const bar = typeof newerThan === 'function' ? newerThan(t) : specSavedMs;
    if (!final && mine && (!Number.isFinite(bar) || mine.r.at > bar)) {
      const st = mine.rec.state;
      row.source = 'report';
      row.since = mine.r.at;
      if (st === 'released') { row.state = 'todo'; row.givenBackBy = t.by; }
      else if (st === 'done') { row.done = true; row.state = 'in-review'; }
      else row.state = st;
      if (mine.rec.pr) row.pr = mine.rec.pr;
      if (mine.rec.note) row.reportNote = mine.rec.note;
    }
    // Rule 6: waiting on another task is To do with "after …", never Blocked.
    if (row.state === 'todo') row.after = row.needs.filter((id) => status.get(id) !== 'merged' && status.get(id) !== 'canceled');
    // Rule 5 and the merge rule: what waits on the owner.
    if (row.state === 'blocked') row.needsYou = 'blocked';
    else if (row.state === 'in-review' && row.merge === 'you' && (!row.done || row.pr)) row.needsYou = 'merge';
    if (row.needsYou) needsYou.push(row.id);
    const reviewed = reviewOf(row, t, rs);
    if (reviewed) row.reviewed = reviewed;
    counts[row.state] = (counts[row.state] || 0) + 1;
    tasks.push(row);
  }
  return settleDone({ tasks, counts, needsYou });
}

/**
 * Finished work (v4.22.0). A task its agent reported `done` waits only for what
 * is really left: its pull request's merge, or the review the plan asks for.
 * Until then it is In review (with `done: true`); with nothing left it is
 * `done`, and what waited on it may start. Safe to run twice: a Team project
 * runs it again once it knows whose review counts.
 */
export function settleDone(board) {
  const ended = new Set();
  for (const row of board.tasks) {
    if (row.done && row.state === 'in-review' && !row.pr
      && (!row.review || row.review === row.by || (row.reviewed && row.reviewed.result === 'approved' && !row.reviewed.outdated))) {
      row.state = 'done';
      board.counts['in-review']--;
      board.counts.done++;
    }
    if (row.state === 'done') ended.add(row.id);
  }
  if (ended.size) for (const row of board.tasks) row.after = row.after.filter((id) => !ended.has(id));
  return board;
}

/** The ids the old Spec has that the new one lacks (save_spec `task-removed`). */
export function removedTaskIds(oldSpec, newSpec) {
  const keep = new Set((newSpec && newSpec.ids) || []);
  return ((oldSpec && oldSpec.ids) || []).filter((id) => !keep.has(id));
}

/** Task ids whose line differs between two parsed Specs (the journal's `changed`). */
export function changedTaskIds(oldSpec, newSpec) {
  const sig = (t) => JSON.stringify([t.title, t.status, t.by, t.pr, t.needs, t.review, t.merge, t.note]);
  const before = new Map(((oldSpec && oldSpec.tasks) || []).map((t) => [t.id, sig(t)]));
  const out = [];
  for (const t of (newSpec && newSpec.tasks) || []) if (before.get(t.id) !== sig(t)) out.push(t.id);
  return out;
}

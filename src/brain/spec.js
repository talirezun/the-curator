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
/** The format this release writes and reads (`curator-spec: 1`). */
export const SPEC_FORMAT = 1;
export const SPEC_MAX_BYTES = 64 * 1024;
export const SPEC_MAX_TASKS = 200;
export const MAX_TASK_NOTE_CHARS = 200;
/** The six task states, wire values, in board order. */
export const TASK_STATES = Object.freeze(['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled']);
/** What a worker may REPORT on its own save (`save_working_state` `tasks`). */
export const REPORT_STATES = Object.freeze(['in-progress', 'in-review', 'blocked', 'released']);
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

function agentList(v) {
  if (typeof v !== 'string' || !v.trim()) return [];
  return [...new Set(v.split(',').map((x) => x.trim()).filter(isAgent))];
}

/**
 * Parse a Spec. Never throws. `opts.requireFront` (the stored file) makes a
 * missing or newer front matter a defect; a body an agent sends to save_spec
 * may come without one (the server writes it).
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
    if (out.front.format === null) { out.ok = false; out.error = 'no-format'; }
    else if (out.front.format > SPEC_FORMAT) { out.ok = false; out.newer = true; out.error = 'spec-newer'; }
  } else if (opts.requireFront) {
    out.ok = false; out.error = 'no-front-matter';
  }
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
    const r = parseTaskLine(line);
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
export function parseTaskLine(line) {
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
        if (!TASK_STATES.includes(val)) return { ok: false, reason: `status "${val.slice(0, 30)}" is not one of ${TASK_STATES.join(', ')}` };
        task.status = val;
      } else if (key === 'by' || key === 'review') {
        if (val === '-' || val === '') { task[key] = null; continue; }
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
  const lines = [
    '---',
    `curator-spec: ${SPEC_FORMAT}`,
    `project: ${f.project || ''}`,
    `version: ${Number.isInteger(f.version) ? f.version : 0}`,
    `orchestrator: ${f.orchestrator || ''}`,
    `agents: ${(f.agents || []).join(', ')}`,
    `saved: ${f.saved || ''}`,
    '---',
  ];
  const b = splitFrontMatter(typeof body === 'string' ? body : '').body.replace(/^\n+/, '');
  return `${lines.join('\n')}\n${b.endsWith('\n') ? b : `${b}\n`}`;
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
  if (raw === undefined || raw === null) return { records: [], items: [], notes };
  if (!Array.isArray(raw)) {
    notes.push(`${label}: dropped 1 value that was not a list of {id, state}`);
    return { records: [], items: [], notes };
  }
  const records = [];
  let bad = 0;
  const seen = new Set();
  for (const e of raw) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) { bad++; continue; }
    const id = typeof e.id === 'string' ? e.id.trim() : '';
    const state = typeof e.state === 'string' ? e.state.trim() : (typeof e.status === 'string' ? e.status.trim() : '');
    if (!TASK_ID_RE.test(id) || !REPORT_STATES.includes(state)) { bad++; continue; }
    if (seen.has(id)) { bad++; continue; }
    seen.add(id);
    const rec = { id, state };
    if (typeof e.pr === 'string' && e.pr.trim()) rec.pr = e.pr.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300);
    if (typeof e.note === 'string' && e.note.trim()) rec.note = e.note.trim().replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_TASK_NOTE_CHARS);
    records.push(rec);
  }
  if (bad) {
    notes.push(`${label}: dropped ${bad} entr${bad === 1 ? 'y' : 'ies'} — each is {id: "T-004", state: `
      + `${REPORT_STATES.map((s) => `"${s}"`).join('|')}}, each id once`);
  }
  if (records.length > MAX_TASK_REPORTS) {
    const over = records.length - MAX_TASK_REPORTS;
    records.length = MAX_TASK_REPORTS;
    notes.push(`${label}: dropped ${over} entr${over === 1 ? 'y' : 'ies'} over the ${MAX_TASK_REPORTS}-task cap`);
  }
  const items = records.map((r) => [r.id, r.state, r.pr, r.note].filter(Boolean).join(' · '));
  return { records, items, notes };
}

/** Journal `tasks` back to records (untrusted: another computer's file). */
export function readTaskReports(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const e of v.slice(0, MAX_TASK_REPORTS)) {
    if (!e || typeof e !== 'object') continue;
    if (typeof e.id !== 'string' || !TASK_ID_RE.test(e.id) || !REPORT_STATES.includes(e.state)) continue;
    const r = { id: e.id, state: e.state };
    if (typeof e.pr === 'string' && e.pr) r.pr = e.pr.slice(0, 300);
    if (typeof e.note === 'string' && e.note) r.note = e.note.slice(0, MAX_TASK_NOTE_CHARS);
    out.push(r);
  }
  return out;
}

/**
 * THE RULE (§2.4), pure. Which state each task shows, and why.
 *
 * @param {object} p
 *   spec      parseSpec() result
 *   specSavedMs  the Spec's `saved` (ms) — a report counts only when newer
 *   reports   [{ agent, at (ms), tasks: [{id, state, pr?, note?}], headline? }]
 *             every report of every agent, any order
 * @returns {{ tasks, counts, needsYou }}
 *   tasks[i]: { id, title, state, by, review, needs, after, merge, note, pr,
 *               since (ms|null), source: 'spec'|'report', givenBackBy,
 *               needsYou: 'blocked'|'merge'|null, otherReports: [{agent, state, at}] }
 */
export function taskBoard({ spec, specSavedMs = null, reports = [] } = {}) {
  const tasks = [];
  const counts = Object.fromEntries(TASK_STATES.map((s) => [s, 0]));
  const needsYou = [];
  const list = (spec && Array.isArray(spec.tasks)) ? spec.tasks : [];
  const status = new Map(list.map((t) => [t.id, t.status]));
  const rs = (Array.isArray(reports) ? reports : [])
    .filter((r) => r && typeof r.agent === 'string' && Number.isFinite(r.at) && Array.isArray(r.tasks))
    .sort((a, b) => b.at - a.at);
  for (const t of list) {
    const row = {
      id: t.id, title: t.title, state: t.status, by: t.by, review: t.review, needs: t.needs.slice(),
      after: [], merge: t.merge, note: t.note, pr: t.pr, since: Number.isFinite(specSavedMs) ? specSavedMs : null,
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
    if (!final && mine && (!Number.isFinite(specSavedMs) || mine.r.at > specSavedMs)) {
      const st = mine.rec.state;
      row.source = 'report';
      row.since = mine.r.at;
      if (st === 'released') { row.state = 'todo'; row.givenBackBy = t.by; }
      else row.state = st;
      if (mine.rec.pr) row.pr = mine.rec.pr;
      if (mine.rec.note) row.reportNote = mine.rec.note;
    }
    // Rule 6: waiting on another task is To do with "after …", never Blocked.
    if (row.state === 'todo') row.after = row.needs.filter((id) => status.get(id) !== 'merged' && status.get(id) !== 'canceled');
    // Rule 5 and the merge rule: what waits on the owner.
    if (row.state === 'blocked') row.needsYou = 'blocked';
    else if (row.state === 'in-review' && row.merge === 'you') row.needsYou = 'merge';
    if (row.needsYou) needsYou.push(row.id);
    counts[row.state] = (counts[row.state] || 0) + 1;
    tasks.push(row);
  }
  return { tasks, counts, needsYou };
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

/**
 * Notes (handoffs), plans and questions that wait on the server, laid over the published answer of the project tools.
 * Until the next backup nothing of them is in what the owner's computer published. Pure: the published answer and what
 * waits in, the answer to show out.
 *
 * THREE MISTAKES ARE EXPENSIVE HERE:
 *   - A QUESTION THAT NOBODY SEES: an agent is stuck, and the person who could help reads "all is well". So questions are
 *     looked for in ALL notes of the project, whatever scope was asked for, and they stand first in the answer.
 *   - A PLAN THE OWNER HAS NOT READ, SHOWN AS IF IT WERE THEIRS. An agent follows its owner's brief like the owner. This
 *     one came from an agent, so its label stands before its text, in a field that is not called `brief` at the top.
 *   - AN ANSWER ABOUT ANOTHER PROJECT THAT IS CHANGED. When nothing is to be added, `result` itself goes back, the same
 *     object; and it is never written into, because the reader keeps it for the next question.
 *
 * WHY THE FIELDS STAND IN THIS ORDER: a model reads from the top, and what stands first is what it works from. The label
 * first, then questions, then what is newer than the backup, and only then the published answer, which is the older one.
 *
 * WHAT ONLY THE CALLER CAN KEEP:
 *   - `brains`, `projects`, `waiting` and the published answers belong to one moment;
 *   - `scopes` are the published answers of get_working_state for scopesToRead(). Left out, a question is gone for the
 *     reader as soon as a backup took its note from here, though nobody has answered it;
 *   - of two apps in one scope the computer at home keeps only the newer note as the current one. A question in the other
 *     one is seen as long as it waits here.
 */

import { CLOUD_LABEL, UNREAD_PLAN_LABEL, isCloudPlace } from '../../src/brain/cloud-brain.js';
import { cleanLine, neutraliseProtocol } from '../../src/brain/cloud-save-shape.js';
import { openQuestions } from './questions.js';

const HANDOFF = 'save_working_state';
const MAX_SCOPES = 12;                  // each is a file more to read, and a question has few milliseconds
const WHOLE = 3;
// Over the size limit of the tools the WHOLE answer is replaced by an error. These two keep it far below.
const MAX_HANDOFFS = 50;
const MAX_QUESTIONS = 100;

/** A Map: an app called `__proto__` would find something in an object. */
const APPS = new Map([['claude', 'Claude'], ['chatgpt', 'ChatGPT']]);
/** Refusals that only say "the backup does not have it". Any other (a wrong page, an argument not taken here) stays one. */
const NOT_PUBLISHED = ['unknown-domain', 'no-saved-state', 'unknown-scope'];
/** Of a note: the place is known, the model means nothing here, and the rest are the names of our own fields. */
const NOT_SHOWN = ['domain', 'project', 'scope', 'model', 'headline', 'from', 'at', 'save', 'more'];

const isText = (v) => typeof v === 'string';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const listOf = (v) => (Array.isArray(v) ? v : []);
const named = (v) => (isText(v) && v ? v : null);
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

const fromOf = (row) => APPS.get(row.app) || 'an app';
const scopeOf = (row) => cleanLine(row.scope, 200);

/** The fields of a note, or {} when its text is damaged: the note is still named then, with its scope, app and time. */
function bodyOf(row) {
  let body = null;
  try { body = JSON.parse(row.body, (_, v) => (isText(v) ? neutraliseProtocol(v) : v)); } catch { /* cut */ }
  return isObject(body) ? body : {};
}

// ── which published notes to open for questions ──────────────────────────────

/** ALL scopes, not only those an app wrote in: the answer can stand in a note from a computer. */
export function scopesToRead(list) {
  const rows = listOf(isObject(list) ? list.scopes : null).filter((s) => isObject(s) && named(s.scope));
  if (!rows.some((s) => isCloudPlace(s.machine))) return [];
  const time = (s) => Date.parse(s.writtenAt) || 0;
  return [...new Set(rows.sort((a, b) => time(b) - time(a)).map((s) => s.scope))].slice(0, MAX_SCOPES);
}

// ── questions ────────────────────────────────────────────────────────────────

/** The three signs the app writes in another way (working-state.js, R1, R2, R4b), read back. All others stay as they are. */
const readBack = (s) => s.replace(/&(?:lt|#58|#124);/g, (m) => (m === '&lt;' ? '<' : m === '&#58;' ? ':' : '|'));

/**
 * What can stand between a task's state and its note, in the order the app writes it (sanitiseTaskReports in spec.js), each
 * at most once: a second `#4` is already the note. The app writes the pull request as it was sent, with or without "PR".
 */
const BEFORE_NOTE = [/^review: [a-z-]+$/, /^commit [0-9a-f]{7,40}$/, /^(?:PR )?(?:#?\d+|https?(?:\[:\]|:)\/\/[^ ]+)$/i];
function taskOf(item) {
  const [id, state, ...rest] = item.split(' · ');
  for (const form of BEFORE_NOTE) if (rest.length && form.test(rest[0].trim())) rest.shift();
  return { id: id.trim(), state: (state || '').trim(), note: readBack(rest.join(' · ')) };
}

/**
 * A published note, from the app's own text. Line by line and with split(): one regular expression over the whole text can
 * be kept busy for seconds by a text made for it, and the text comes from an agent.
 */
function publishedNote(answer) {
  const current = isObject(answer) && isObject(answer.current) ? answer.current : {};
  if (!isText(current.text) || !isText(answer.scope)) return null;
  const note = { headline: '', decisions: [], tasks: [] };
  let from = null, headline = null, section = null;
  for (const line of current.text.split(/\r?\n/)) {
    if (line.startsWith('## ')) section = line.startsWith('## Firm decisions') ? 'decisions' : line.trimEnd() === '## Tasks' ? 'tasks' : '';
    else if (section === null) {   // the head: no text of a section can pretend to be it
      if (headline === null && line.startsWith('> ')) headline = readBack(line.slice(2));
      else if (from === null && line.startsWith('_Machine: ')) from = cleanLine((line.replace(/_$/, '').split(' · ').find((s) => s.startsWith('Harness: ')) || '').slice(9), 60);
    } else if (line.startsWith('- ')) {
      if (section === 'decisions') note.decisions.push(readBack(line.slice(2)));
      else if (section === 'tasks') note.tasks.push(taskOf(line.slice(2)));
    }
  }
  return { ...note, headline: headline || '', from: from || 'an app', scope: answer.scope, at: named(current.writtenAt) || current.savedAt };
}

function waitingNote(row) {
  const body = bodyOf(row);
  const tasks = [body.tasks ?? []].flat().filter(isObject).map((t) => ({ id: t.id, state: t.state ?? t.status, note: t.note }));   // the app takes `status` too
  return { headline: body.headline, decisions: body.decisions, tasks, from: fromOf(row), scope: scopeOf(row), at: row.at };
}

/**
 * Only an agent's newest note asks (questions.js). `agent` is scope AND app: with the scope alone, ChatGPT's note in the
 * scope `claude` would hide the question Claude is waiting for. Published first: of two notes of one moment the later in
 * the list counts, and until the next backup a note can stand in both.
 */
function questionsIn(rows, scopes) {
  const notes = [...listOf(scopes).map(publishedNote).filter(Boolean), ...rows.map(waitingNote)];
  const agents = notes.map((n) => `${n.scope}\n${n.from}`);
  return openQuestions(notes.map((n, i) => ({ agent: agents[i], app: n.from, at: n.at, headline: n.headline, decisions: n.decisions, tasks: n.tasks })), { max: MAX_QUESTIONS })
    .map((q) => ({ id: q.id, question: neutraliseProtocol(q.question), said: q.said, scope: q.agent.slice(0, q.agent.lastIndexOf('\n')), from: q.app, at: q.at }));
}

// ── the notes that wait ──────────────────────────────────────────────────────

/** The newest of each scope and app, newest first. Older ones of the same agent are replaced by it, as at home. */
function handoffsIn(rows, scope) {
  const newest = new Map();
  for (const row of rows) if (scope === null || scopeOf(row) === scope) newest.set(`${scopeOf(row)}\n${fromOf(row)}`, row);
  const list = [...newest.values()].sort((a, b) => b.n - a.n);
  const handoffs = list.slice(0, MAX_HANDOFFS).map((row, i) => {
    const body = bodyOf(row);
    const head = { scope: scopeOf(row), from: fromOf(row), at: row.at, save: row.n, headline: cleanLine(body.headline, 200) };
    return i < WHOLE ? { ...head, ...without(body, NOT_SHOWN) } : { ...head, more: `Ask again with scope "${head.scope}" to read it whole.` };
  });
  return { handoffs, left: list.length - handoffs.length };
}

// ── the tools ────────────────────────────────────────────────────────────────

const rowsOf = (waiting, key) => listOf(waiting(key)).filter((r) => isObject(r) && r.tool === HANDOFF);
const hasPlan = (b) => Boolean(b.unread) && named(b.brief) !== null;

function listProjects(result, domain, { open, projects, waiting }) {
  const asked = (d) => domain === null || d === domain;
  const known = isObject(result) && result.ok !== false;
  const isPublished = (b) => projects.some((p) => p.domain === b.slug && p.project === b.slug);
  const brains = open.filter((b) => asked(b.slug));
  const fresh = brains.filter((b) => !isPublished(b)).map((b) => ({ domain: b.slug, project: b.slug, from: fromOf(b), started_at: b.at, not_yet_at_home: true }));
  const since = brains.map((b) => ({ domain: b.slug, project: b.slug, handoffs: rowsOf(waiting, b.id).length, plan: hasPlan(b) }));
  const home = projects.filter((p) => asked(p.domain) && !open.some((b) => b.slug === p.domain));
  const notes = new Map([...new Set(home.map((p) => p.domain))].map((d) => [d, rowsOf(waiting, `home:${d}`)]));   // read once for each brain
  for (const p of home) since.push({ domain: p.domain, project: p.project, handoffs: notes.get(p.domain).filter((r) => r.project === p.project).length, plan: false });
  const newer = since.filter((s) => s.handoffs || s.plan);
  if (!fresh.length && (!newer.length || !known)) return result;
  const there = known ? listOf(result.projects) : [];
  const total = known && Number.isInteger(result.total) ? result.total : there.length;
  return { ...(known ? result : { ok: true }), projects: [...fresh, ...there], total: total + fresh.length, ...(newer.length ? { since_backup: newer } : {}) };
}

/** The project that is meant: `{ domain, project, brain, published }`, a refusal, or null when it is none of ours. */
function find(domain, project, { open, projects }) {
  if (domain === null && project === null) return null;
  const mine = open.filter((b) => (domain === null || b.slug === domain) && (project === null || b.slug === project));
  const home = projects.filter((p) => (domain === null || p.domain === domain) && p.project === (project ?? domain));
  const isMine = (p) => mine.some((b) => b.slug === p.domain && b.slug === p.project);
  const all = [...home.filter((p) => !isMine(p)).map((p) => ({ domain: p.domain, project: p.project, brain: null, published: true })),
    ...mine.map((b) => ({ domain: b.slug, project: b.slug, brain: b, published: home.some((p) => p.domain === b.slug) }))];
  if (all.length < 2) return all[0] || null;
  // Never a choice: an agent would work on the wrong project and not know it. Without one of ours the published answer
  // has said so already.
  if (!mine.length) return null;
  const refusal = { ok: false, reason: 'ambiguous-project', error: `Project '${project}' exists in ${all.map((p) => `'${p.domain}'`).join(' and ')}. Ask again with \`domain\`.` };
  return { refusal };
}

function showProject(tool, args, result, place, { waiting, scopes }) {
  const { domain, project, brain, published } = place;
  const refused = !isObject(result) || result.ok === false;
  if (refused && isObject(result) && !NOT_PUBLISHED.includes(result.reason)) return result;

  const rows = brain ? rowsOf(waiting, brain.id) : rowsOf(waiting, `home:${domain}`).filter((r) => r.project === project);
  const scope = named(args.scope) === 'latest' ? null : named(args.scope);
  const questions = tool === 'get_project_context' ? questionsIn(rows, scopes) : [];
  const { handoffs, left } = handoffsIn(rows, scope);
  const plan = brain && hasPlan(brain) ? { label: UNREAD_PLAN_LABEL, saved_at: brain.briefAt, text: neutraliseProtocol(brain.brief) } : null;
  // The project is in the backup and this scope is nowhere: that stays a refusal, or a mistyped scope would look empty.
  if (refused && published && !handoffs.length) return result;
  if (!brain && !questions.length && !handoffs.length) return result;

  const more = left ? ` ${left} older ones are not listed; ask with a scope to read them.` : '';
  const ours = {
    content_from_apps: CLOUD_LABEL,
    ...(questions.length ? { questions } : {}),
    ...(plan || handoffs.length ? { since_backup: { note: `Saved since the backup: newer than everything below, read it first.${more}`, ...(plan ? { brief: plan } : {}), handoffs } } : {}),
    // Also when the plan was read: whoever writes the next one has to name the time of the one it replaces.
    ...(brain && named(brain.briefAt) ? { brief_saved_at: brain.briefAt } : {}),
  };
  if (!refused) return { ...ours, ...without(result, Object.keys(ours)) };
  return { ...ours, ok: true, project, domain, ...(published ? { published_answer: cleanLine(result?.error, 400) } : { not_yet_at_home: true }) };
}

/**
 * The answer to show. `result`: the published answer or a refusal; `brains`: the gate's rows; `projects`: the published
 * ones; `waiting(key)`: the store, `key` a brain's id or `home:<domain>`; `scopes`: see the head.
 */
export function overlayProject(tool, args, result, { brains, projects, waiting, scopes = [] }) {
  const asked = isObject(args) ? args : {};
  const here = { open: listOf(brains).filter((b) => isObject(b) && b.open), projects: listOf(projects).filter(isObject), waiting, scopes };
  if (tool === 'list_projects') return listProjects(result, named(asked.domain), here);
  if (tool !== 'get_project_context' && tool !== 'get_working_state') return result;
  // An argument of a wrong kind is no missing one: `project: 7` with a domain would open the brain's own project.
  if ([asked.domain, asked.project].some((v) => v !== undefined && v !== null && !isText(v))) return result;
  const place = find(named(asked.domain), named(asked.project), here);
  if (!place) return result;
  return place.refusal || showProject(tool, asked, result, place, here);
}

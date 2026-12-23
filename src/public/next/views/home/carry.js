// views/home/carry.js — v4.23.0: "Carry on", Home's three ways back to where
// you were: the last conversation, the last project, the last source added.
// Without a project the second place is the conversation before. A place with
// nothing to show is not drawn, and nothing is guessed: a figure that could not
// be read is left out.
//
// PURE, and free of the page: views/home.js reads (GET /api/chat, /api/chat/:domain/:id,
// /api/memory/…/tasks, /api/ingest/recent) and hands the answers over.

import { fmtCount, fmtAgeSkew as fmtAge, withAge } from '../../shared/format.js';
import { savedAtOf, agentsOnProject } from './model.js';

const str = (v) => (typeof v === 'string' ? v : '');
/** Numbered pages drawn on one card; more are counted ("+3"). */
export const CITES_MAX = 5;

/** A project's plan as its bar: one part per task that counts, finished first. null without a plan. */
export function planParts(tasks) {
  const c = tasks && tasks.ok === true && tasks.on === true && tasks.counts ? tasks.counts : null;
  if (!c) return null;
  const n = (k) => (Number.isInteger(c[k]) ? c[k] : 0);
  const done = n('merged') + n('done');
  const parts = [['ready', done], ['needs-you', n('blocked')], ['waiting', n('in-review')], ['working', n('in-progress')], ['off', n('todo')]].filter(([, k]) => k > 0);
  const total = parts.reduce((t, [, k]) => t + k, 0);
  return total ? { parts, done, total } : null;
}

/** The pages a source wrote, by kind, from the paths its log entry lists. */
export function kindParts(pages) {
  const of = (dir) => (Array.isArray(pages) ? pages : []).filter((p) => str(p).startsWith(dir + '/')).length;
  return [['entity', of('entities')], ['concept', of('concepts')], ['summary', of('summaries')]].filter(([, k]) => k > 0);
}

/**
 * → [{ kind: 'conversation'|'project'|'added', title, foot, go, … }], at most three.
 *   o.conversations  GET /api/chat rows, newest first · o.cites  { [id]: pages its last answer quotes }
 *   o.projects       Home's projects, newest save first · o.tasks  the first one's GET …/tasks
 *   o.presence       presenceModel() · o.added  { domain, row } · o.domains  GET /api/domains/stats rows
 */
export function carryCards(o = {}) {
  const now = typeof o.now === 'number' ? o.now : Date.now();
  const domainOf = (slug) => (Array.isArray(o.domains) ? o.domains : []).find((d) => d && d.slug === slug) || null;
  const nameOf = (slug) => { const d = domainOf(slug); return d ? str(d.displayName) || slug : slug; };
  const talk = (c) => {
    const at = c.updatedAt || c.createdAt;
    return { kind: 'conversation', key: c.domain + '/' + c.id, title: str(c.title) || 'Conversation', foot: fmtAge(at, now) || '',
      cites: o.cites && Number.isInteger(o.cites[c.id]) ? o.cites[c.id] : null, slot: (domainOf(c.domain) || {}).identitySlot, go: { act: 'conversation', target: c.domain, id: c.id } };
  };
  const talks = (Array.isArray(o.conversations) ? o.conversations : []).filter((c) => c && str(c.id) && str(c.domain)).slice(0, 2);
  const p = lastProject(o.projects);
  const out = [];
  if (talks[0]) out.push(talk(talks[0]));
  if (p) {
    const plan = planParts(o.tasks);
    const busy = agentsOnProject(o.presence, p.project);
    const foot = [plan ? fmtCount(plan.done) + ' of ' + fmtCount(plan.total) + ' done' : withAge('saved', fmtAge(savedAtOf(p), now) || 'earlier'),
      busy ? fmtCount(busy) + (busy === 1 ? ' agent' : ' agents') + ' at work' : ''].filter(Boolean).join(' · ');
    out.push({ kind: 'project', key: p.domain + '/' + p.project, title: p.project, foot, plan, go: { act: 'open', domain: p.domain, project: p.project } });
  } else if (talks[1]) out.push(talk(talks[1]));
  const a = o.added && o.added.row && str(o.added.row.title) ? o.added : null;
  if (a) {
    const n = Number.isInteger(a.row.pagesWritten) ? a.row.pagesWritten : 0;
    out.push({ kind: 'added', key: a.domain, title: a.row.title, foot: nameOf(a.domain) + (n ? ' · ' + fmtCount(n) + (n === 1 ? ' page' : ' pages') : ''),
      kinds: kindParts(a.row.pages), go: { act: 'added', target: a.domain } });
  }
  return out;
}

/** The project saved last (the list is newest first); one that was never saved has nothing to carry on. */
export function lastProject(projects) {
  return (Array.isArray(projects) ? projects : []).find((x) => x && x.savedAnywhere !== false && savedAtOf(x)) || null;
}

/** The newest of several domains' last additions (each { domain, row }): by the minute where it is known, else by the day. */
export function newestAdded(list) {
  const at = (x) => Date.parse(x.row.finishedAt || '') || Date.parse(x.row.date || '') || 0;
  return (Array.isArray(list) ? list : []).filter((x) => x && x.row).sort((a, b) => at(b) - at(a))[0] || null;
}

// views/projects/timeline.js — THE WAY OF ONE FINISHED TASK, from the saves (v4.20.0). DOM-free: data in, steps out.

import { fmtAgeSkew } from '../../shared/format.js';
import { saveWho } from './model.js';
import { harnessHalf } from './tasks.js';
import { planWords } from './handoff-view.js';
import { reviewWords } from './panel.js';
import { shortAt } from './moments.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);

/**
 * THE WAY OF A FINISHED TASK, newest first, with the states' own marks (picture e-finished-task).
 *   o = { saves: every save the page has read, now, mergedAt: { at, from }, nameOf(ref) → an agent's or a person's name (planWords), until? (ms) }
 * → { steps: [{ kind, title, sub, when }], note }
 * Every save has its own sentence; a step that only repeats the one before it is no step of its own.
 * Another person's steps are only what travels: planned, their newest report, the merge.
 */
export function taskWay(t, o = {}) {
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const till = Number.isFinite(o.until) ? o.until : Infinity;
  const steps = [];
  const add = (at, kind, title, sub, rank = 0, who = '') => { const x = typeof at === 'number' ? at : Date.parse(at || ''); if (Number.isFinite(x) ? x <= till : true) steps.push({ at: Number.isFinite(x) ? x : null, kind, title, sub: str(sub), rank, who }); };
  const mine = arr(o.saves).filter((s) => s && arr(s.tasks).some((x) => x && x.id === t.id)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let planned = 0; const begun = new Set(); const reviewed = new Set(); let planMerged = false;
  for (const s of mine) for (const x of s.tasks.filter((y) => y && y.id === t.id)) {   // one save can report a task and the result of its review
    const who = saveWho(s);
    if (s.kind === 'spec') { if (planned && t.state === 'merged' && o.mergedAt && Date.parse(s.at) >= Date.parse(o.mergedAt.at || '')) continue;   // noting the merge is no step of its own
      const w = planWords(x.change, o.nameOf); const plan = Number.isInteger(s.version) ? 'Plan ' + s.version : '';
      if (w) add(s.at, w.kind, w.title, [plan, ...w.also].filter(Boolean).join(' · '));
      else add(s.at, planned ? 'state' : 'off', planned ? 'Changed in the plan' : s.version === 1 || !o.partial ? 'Planned' : 'In the plan', plan);
      if (x.change && x.change.state === 'merged') planMerged = true;
      planned++; continue; }
    const head = str(s.headline);
    if (x.review) {   // it covers what was there only when the builder reported nothing after it, and nothing else says it is outdated
      const later = mine.some((y) => y.kind !== 'spec' && Date.parse(y.at) > Date.parse(s.at) && y.tasks.some((z) => z && z.id === t.id && z.state));
      const w = reviewWords(who, x.review, !later && !(t.reviewed && t.reviewed.outdated !== false)); add(s.at, w.kind === 'changes' ? 'needs-you' : 'waiting', w.text, head); reviewed.add(Date.parse(s.at)); continue;
    }
    if (x.state === 'released') { add(s.at, 'off', who + ' gave it back', head); begun.delete(who); } else if (x.state === 'blocked') add(s.at, 'needs-you', who + ' asked', head);
    else if (x.state === 'done') add(s.at, 'ready', 'Finished it', head);
    else if (x.state === 'in-review') add(s.at, 'waiting', 'In review', head || (t.pr && t.pr.label ? 'pull request ' + t.pr.label : ''));
    else if (x.state) { add(s.at, 'state', who + (begun.has(who) ? ' saved' : ' started'), head, 0, who); begun.add(who); }
  }
  const tr = t.teamReport;
  const theirs = !!(t.person && !t.person.here);
  if (theirs && tr && tr.from) add(tr.saved, tr.state === 'in-review' ? 'waiting' : 'state', tr.state === 'in-review' ? 'In review' : t.person.name + ' saved', tr.note ? '“' + tr.note + '”' : [str(tr.from.agent), str(tr.from.computer)].filter(Boolean).join(' · '));
  const rv = t.reviewed;
  if (rv && !reviewed.has(Date.parse(rv.at || ''))) { const w = reviewWords(harnessHalf(rv.by) || 'The reviewer', rv.result, rv.outdated === false); add(rv.at, w.kind === 'changes' ? 'needs-you' : 'waiting', w.text, rv.note); }
  const m = o.mergedAt || {};
  if (t.state === 'merged') { if (m.from === 'github') add(m.at, 'ready', 'Merged on GitHub', '', 1); else if (m.at) add(m.at, 'ready', 'Merged', 'the time the plan first said it', 1); else if (!planMerged) steps.push({ at: Infinity, kind: 'ready', title: 'Merged', sub: 'the time was not kept yet', rank: 1 }); }
  steps.sort((a, b) => (b.at === null ? -1 : b.at) - (a.at === null ? -1 : a.at) || b.rank - a.rank);
  // Newest first: a step that says what the one before it said falls away, so the time is when it began.
  for (let i = steps.length - 2; i >= 0; i--) { const a = steps[i]; const b = steps[i + 1]; if (a.kind === b.kind && a.sub === b.sub && (a.title === b.title || (a.who && a.who === b.who && a.sub))) steps.splice(i, 1); }
  return { steps: steps.map(({ at, kind, title, sub }) => ({ kind, title, sub, when: Number.isFinite(at) ? shortAt(at, now) : '' })),
    note: theirs ? 'Other saves of this task stay on ' + t.person.name + '’s computer.' : o.partial ? 'Only the newest saves were read: there may be more.' : '' };
}
/** "2 days after it was planned", when both ends are known. */
export function tookWords(t, o = {}) {
  const first = arr(o.saves).filter((s) => s && s.kind === 'spec' && arr(s.tasks).some((x) => x && x.id === t.id)).map((s) => Date.parse(s.at)).sort((a, b) => a - b)[0];
  const end = o.mergedAt && Date.parse(o.mergedAt.at || '');
  if (!Number.isFinite(first) || !Number.isFinite(end) || end <= first) return '';
  return (fmtAgeSkew(first, end) || '').replace(/ ago$/, '').replace(/^just now$/, 'moments') + ' after it was planned';
}

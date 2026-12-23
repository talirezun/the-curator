// views/home/work/model.js — v4.23.0: the words and shapes of Pro's Home, over GET /api/work. PURE, DOM-free.
//
// The server counts (src/brain/work-history.js workView); this file only names: days, times, shades, sentences.

import { fmtCount } from '../../../shared/format.js';
import { monogram } from '../../projects/model.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const RANGES = Object.freeze([{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]);
/** Projects shown before "Show all". */
export const ROWS_FIRST = 12;
/** in-use.js IN_USE_NOW_MS: "in use now" is a call in the last ten minutes, judged again at every paint. */
export const IN_USE_MS = 10 * 60 * 1000;

const p2 = (n) => String(n).padStart(2, '0');
const arr = (v) => (Array.isArray(v) ? v : []);
/** The local day a 'YYYY-MM-DD' names. */
export function dateOf(day) { const [y, m, d] = String(day).split('-').map(Number); return new Date(y, m - 1, d); }
/** The local day of a moment. */
export function dayOf(ms) { const d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
/** 'YYYY-MM-DD' moved by whole days. */
export function dayPlus(day, by) { const d = dateOf(day); d.setDate(d.getDate() + by); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
/** "Tuesday 22 December" */
export function dayWords(day) { const d = dateOf(day); return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
export const timeWords = (iso) => { const d = new Date(iso); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
/** "Tue 22 Dec, 18:20" */
export function momentWords(iso) { const d = new Date(iso); return WEEKDAYS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ', ' + timeWords(iso); }
export const saves = (n) => fmtCount(n) + (n === 1 ? ' save' : ' saves');

/** The four shades: where each starts, and what the darkest one means. One box of a month is a whole day. */
export const SHADES = Object.freeze({
  day: { from: [1, 2, 4, 8], words: '1 to 8 or more saves in an hour' },
  week: { from: [1, 2, 4, 8], words: '1 to 8 or more saves in 2 hours' },
  month: { from: [1, 5, 10, 20], words: '1 to 20 or more saves in a day' },
});
export function shade(n, range) { return SHADES[range].from.filter((x) => n >= x).length; }
/** A box part: '' (nothing), its shade, and whether another hand made some ('part') or all of it ('all'). */
export function mark(b, range) { return b.n ? { shade: shade(b.n, range), other: b.o === b.n ? 'all' : b.o ? 'part' : '' } : null; }

/** The page's one sentence. */
export function sentence(d) {
  const when = d.range === 'day' ? 'on ' + dayWords(d.day) : d.range === 'week' ? 'in the last 7 days' : 'in the last 30 days';
  const a = d.agent ? arr(d.agents).find((x) => x.id === d.agent) : null;
  const c = d.computer ? arr(d.computers).find((x) => x.id === d.computer) : null;
  const who = (a ? ' by ' + a.name : '') + (c ? ' from ' + c.name : '');
  if (!d.totals.saves) return 'No saves' + who + ' ' + when;
  return saves(d.totals.saves) + who + ' on ' + fmtCount(d.totals.projects) + (d.totals.projects === 1 ? ' project ' : ' projects ') + when;
}

/** The heads over the boxes. Hours are only a scale; days are pressed. */
export function heads(d) {
  if (d.range === 'day') return Array.from({ length: 24 }, (x, h) => ({ label: h % 6 === 0 ? p2(h) + ':00' : '', day: null }));
  const total = arr(d.days).map((x, i) => d.rows.reduce((n, r) => n + r.boxes[i].n, 0));
  return d.days.map((day, i) => {
    const w = dateOf(day);
    return { day, label: d.range === 'week' ? WEEKDAYS[w.getDay()].slice(0, 3) : String(w.getDate()),
      rest: (d.range === 'week' ? ' ' + w.getDate() : '') + ' ' + MONTHS[w.getMonth()] + ', ' + saves(total[i]), week: w.getDay() === 1 || i === 0 };
  });
}

/** One project's row. `two`: the project's name stands in two domains here, so its domain is said. */
export function projectRow(r, d, now = Date.now()) {
  const two = d.rows.some((x) => x !== r && x.project === r.project);
  const main = r.by && r.by.agent ? r.by.agent + ' on ' + r.by.computer : '';
  const spoken = [];
  const boxes = r.boxes.map((b, i) => {
    const name = d.range === 'day' ? p2(i) + ':00' : dayWords(d.days[i]);
    if (b.n) spoken.push(name + ' ' + b.n + (b.o ? ' (' + (b.o === b.n ? 'all' : b.o) + ' by another agent or computer)' : ''));
    const tip = !b.n ? '' : name + ': ' + saves(b.n) + (b.o ? ', ' + (b.o === b.n ? (b.n === 1 ? 'not' : 'none') : b.o + ' not') + ' by ' + (main || 'the agent that saves here most') : '');
    return { tip, day: d.range === 'day' ? null : d.days[i], on: d.range !== 'day' && d.days[i] === d.day, parts: (b.parts || [b]).map((x) => mark(x, d.range)) };
  });
  const using = arr(r.now).filter((a) => now - Date.parse(a.at) <= IN_USE_MS).map((a) => ({ name: a.name, mono: monogram(a.id, a.name) }));
  return {
    key: r.domain + '/' + r.project, domain: r.domain, project: r.project, two,
    line: (r.saves ? saves(r.saves) : 'no save ' + (d.range === 'day' ? 'on this day' : 'in these days'))
      + (r.changes ? ' · changed\u00a0hands\u00a0' + fmtCount(r.changes) + '×' : ''),
    boxes, using, spoken: spoken.length ? 'Saves: ' + spoken.join(', ') : 'No saves',
  };
}

/**
 * The chosen day, ONE line per project (v4.24.0, owner 2026-12-23: a compact version that leads to Agents' brain): its
 * newest save of that day and how many there were. Every headline is under that project's Every save. The number is the
 * day's box, so a project is here even when the server's list of headlines was cut before it.
 */
export function dayLines(d) {
  const at = d.range === 'day' ? -1 : d.days.indexOf(d.day);
  return arr(d.rows).map((r) => {
    const n = at < 0 ? r.saves : r.boxes[at].n;
    const s = d.list.saves.find((x) => x.domain === r.domain && x.project === r.project) || null;
    const who = (s && s.agent) || 'An agent harness';
    return { n, domain: r.domain, project: r.project, two: d.rows.some((x) => x !== r && x.project === r.project), at: s ? s.at : '', time: s ? timeWords(s.at) : '', who, mono: monogram(s ? s.agentId : null, who),
      computer: s ? s.computer : '', other: !!(s && s.other),
      // A save of the plan is called Plan, as on the project's page.
      title: !s ? 'The last handoff' : s.plan !== null && s.plan !== undefined ? 'Plan' + (s.plan ? ' ' + s.plan : '') + String(s.headline || '').replace(/^Spec v\d+/, '') : s.headline || 'Saved without a headline' };
  }).filter((x) => x.n > 0).sort((a, b) => (b.at > a.at ? 1 : b.at < a.at ? -1 : 0));
}

/** What happened since the person last looked: [{ domain, project, time, mono, words, title }] from the answer's `since`. */
export function sinceLines(d, now = Date.now()) {
  return arr(d && d.since && d.since.rows).map((r) => {
    const who = r.agent || 'An agent harness';
    const title = r.plan !== null && r.plan !== undefined ? 'Plan' + (r.plan ? ' ' + r.plan : '') + String(r.headline || '').replace(/^Spec v\d+/, '') : r.headline || '';
    return { domain: r.domain, project: r.project, mono: monogram(r.agentId, who), title, time: dayOf(Date.parse(r.at)) === dayOf(now) ? timeWords(r.at) : momentWords(r.at),
      words: who + (r.here ? '' : ' on ' + r.computer) + (r.hands > 1 ? ' and ' + (r.hands === 2 ? 'one more' : (r.hands - 1) + ' more') : '') + ' · ' + saves(r.n) };
  });
}

/** What this page cannot know, said: [{ tone, title, line }]. */
export function limits(d) {
  const out = [];
  const names = (l) => l.slice(0, 3).map((p) => p.project).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
  if (arr(d.unread).length) out.push({ tone: 'attention', title: d.unread.length === 1 ? 'One project’s saves could not be read' : fmtCount(d.unread.length) + ' projects’ saves could not be read', line: names(d.unread) + (d.unread.length === 1 ? ' is' : ' are') + ' not counted here.' });
  const cut = arr(d.cut).filter((c) => d.range !== 'day' && Date.parse(c.from) > dateOf(d.days[0]).getTime() || (d.range === 'day' && Date.parse(c.from) > dateOf(d.day).getTime()));
  if (cut.length) out.push({ tone: 'info', title: 'The oldest of these days are not complete', line: cut.map((c) => 'Project ' + c.project + ' has so many saves that The Curator reads them only from ' + momentWords(c.from) + ' on.').join(' ') });
  if (arr(d.partial).length) out.push({ tone: 'info', title: 'Not every save is counted', line: names(d.partial) + (d.partial.length === 1 ? ' has' : ' have') + ' more agents and computers than The Curator reads here.' });
  if (d.ahead) out.push({ tone: 'info', title: saves(d.ahead) + (d.ahead === 1 ? ' is' : ' are') + ' dated later than now and not shown', line: 'The clock of the computer that saved was ahead.' });
  return out;
}

/** "Saves of Travel MacBook arrive with its backup. The newest here is from Mon 21 Dec, 18:20." '' when every save is this computer's. */
export function othersLine(d) {
  const l = arr(d.others);
  if (!l.length) return '';
  const said = l.slice(0, 3).map((c) => c.name + ', newest here ' + momentWords(c.newest)).join(' · ') + (l.length > 3 ? ' · and ' + (l.length - 3) + ' more' : '');
  return 'Other computers’ saves arrive with their backups: ' + said;
}

// views/home/work/model.js — v4.23.0: the words and shapes of Pro's Home, over GET /api/work. PURE, DOM-free.
//
// The server counts (src/brain/work-history.js workView); this file only names: days, times, shades, sentences.

import { fmtCount } from '../../../shared/format.js';
import { monogram } from '../../projects/model.js';
import { PHONE_AND_WEB, whereWords } from '../../../shared/words.js';
import { counted, handoffs } from '../../projects/day/model.js';

export { counted, handoffs };

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const RANGES = Object.freeze([{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]);
/** Projects shown at rest before the fold. */
export const ROWS_NEAR = 3;
/** Projects shown before "Show all". */
export const ROWS_FIRST = 12;
/** in-use.js IN_USE_NOW_MS: "in use now" is a call in the last ten minutes, judged again at every paint. */
export const IN_USE_MS = 10 * 60 * 1000;

/** Words for "new since you last looked" marks on Pro's Home. */
export const MARKS_WORDS = Object.freeze({
  newPrefix: 'New since you last looked: ',
  stopped: 'you stopped here',
  stoppedTitle: 'You last looked on ',
  stoppedSpoken: 'You last looked here',
});

const p2 = (n) => String(n).padStart(2, '0');
const arr = (v) => (Array.isArray(v) ? v : []);
const rowKey = (r) => r.domain + '/' + r.project;
const usingNow = (r, now) => arr(r && r.now).some((a) => now - Date.parse(a && a.at) <= IN_USE_MS);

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

/** The newest `last.at` of a row's bars ('' when none). Pure. */
export function newestOf(r) {
  let best = '';
  for (const b of arr(r && r.boxes)) {
    const list = b && (b.parts || b.bars) ? (b.parts || b.bars) : [b];
    for (const p of list) {
      const at = p && p.last && typeof p.last.at === 'string' ? p.last.at : '';
      if (at && at > best) best = at;
    }
  }
  return best;
}

/** Sort `d.rows`: in-use now first, then newest handoff first; with `order` (kept keys), known rows keep their places and new ones follow. Pure. */
export function nearFirst(d, order = null, now = Date.now()) {
  const rows = arr(d && d.rows).slice();
  const cmpFresh = (a, b) => {
    const ua = usingNow(a, now) ? 1 : 0;
    const ub = usingNow(b, now) ? 1 : 0;
    if (ua !== ub) return ub - ua;
    const na = newestOf(a);
    const nb = newestOf(b);
    if (na !== nb) return nb > na ? 1 : -1;
    return 0;
  };
  const kept = order ? [...order] : [];
  if (!kept.length) return rows.sort(cmpFresh);
  const pos = new Map();
  kept.forEach((k, i) => { if (!pos.has(k)) pos.set(k, i); });
  return rows.sort((a, b) => {
    const pa = pos.has(rowKey(a)) ? pos.get(rowKey(a)) : Infinity;
    const pb = pos.has(rowKey(b)) ? pos.get(rowKey(b)) : Infinity;
    if (pa !== pb) return pa - pb;
    return cmpFresh(a, b);
  });
}

/** The fold line under the first ROWS_NEAR projects: { label, names, alert? } or null when nothing is folded. Pure. */
export function moreLine(rows, d, fresh = '') {
  const list = arr(rows);
  const quiet = arr(d && d.quiet);
  const q = quiet.length;
  const others = d ? othersLine(d) : '';
  if (list.length) {
    const all = arr(d && d.rows).length ? arr(d.rows) : list;
    const nameOf = (r) => {
      const two = r.two || all.some((x) => x && x !== r && x.project === r.project && x.domain !== r.domain);
      return two && r.domain ? r.project + ' (domain ' + r.domain + ')' : r.project;
    };
    const label = fmtCount(list.length) + (list.length === 1 ? ' more project' : ' more projects');
    const hit = fresh ? list.find((r) => (r.key || rowKey(r)) === fresh) : null;
    if (hit) return { label, names: nameOf(hit) + ' has a new handoff', alert: true };
    const items = list.map((r) => ({ key: r.key || rowKey(r), name: nameOf(r) }));
    const tail = q ? 'and ' + fmtCount(q) + ' without a handoff' : '';
    const parts = items.map((x) => x.name);
    if (tail) parts.push(tail);
    return { label, names: parts.join(' · '), items, tail, alert: false };
  }
  if (q) return { label: fmtCount(q) + (q === 1 ? ' project' : ' projects') + ' without a handoff', names: quiet.join(' · '), alert: false };
  if (others) return { label: 'Other computers', names: others, alert: false };
  return null;
}

/** The four shades: where each starts, and what the darkest one means. One box of a month is a whole day. */
export const SHADES = Object.freeze({
  day: { from: [1, 2, 4, 8], words: '1 to 8 or more in an hour' },
  week: { from: [1, 2, 4, 8], words: '1 to 8 or more in 2 hours' },
  month: { from: [1, 5, 10, 20], words: '1 to 20 or more in a day' },
});
export function shade(n, range) { return SHADES[range].from.filter((x) => n >= x).length; }
/** What happened to a task in a bar, the graver first: [{ kind: a marker kind, words }]. */
export function marksIn(b) {
  const m = (b && b.marks) || {}; const ids = (l) => l.join(', ');
  return [m.blocked && { kind: 'needs-you', words: ids(m.blocked) + ' blocked: an agent asked' }, m.merged && { kind: 'ready', words: ids(m.merged) + ' merged' }, m.done && { kind: 'ready', words: ids(m.done) + ' done' }].filter(Boolean);
}

/** The words beside “Handoffs”: "78 on 2 projects in the last 7 days". Saves of the plan are counted apart. */
export function sentence(d) {
  const when = d.range === 'day' ? 'on ' + dayWords(d.day) : d.range === 'week' ? 'in the last 7 days' : 'in the last 30 days';
  const a = d.agent ? arr(d.agents).find((x) => x.id === d.agent) : null;
  const c = d.computer ? arr(d.computers).find((x) => x.id === d.computer) : null;
  const who = (a ? ' by ' + a.name : '') + (c ? ' from ' + c.name : '');
  if (!d.totals.saves && !d.totals.plans) return 'None' + who + ' ' + when;
  return (d.totals.saves || !d.totals.plans ? fmtCount(d.totals.saves) : '') + (d.totals.plans ? (d.totals.saves ? ' and ' : '') + fmtCount(d.totals.plans) + (d.totals.plans === 1 ? ' plan' : ' plans') : '') + who + ' on ' + fmtCount(d.totals.projects) + (d.totals.projects === 1 ? ' project ' : ' projects ') + when;
}

/** The heads over the boxes. Hours are only a scale; days are pressed. */
export function heads(d) {
  if (d.range === 'day') return Array.from({ length: 24 }, (x, h) => ({ label: h % 6 === 0 ? p2(h) + ':00' : '', day: null }));
  const total = arr(d.days).map((x, i) => d.rows.reduce((n, r) => [n[0] + r.boxes[i].n, n[1] + r.boxes[i].p], [0, 0]));
  return d.days.map((day, i) => {
    const w = dateOf(day);
    return { day, label: d.range === 'week' ? WEEKDAYS[w.getDay()].slice(0, 3) : String(w.getDate()),
      rest: (d.range === 'week' ? ' ' + w.getDate() : '') + ' ' + MONTHS[w.getMonth()] + ', ' + counted(...total[i]), week: w.getDay() === 1 || i === 0 };
  });
}

/** The time a bar stands for: "Wednesday 23 December, 16–18 h". */
function spanOf(d, day, at) {
  return dayWords(day) + (d.range === 'month' ? '' : d.range === 'day' ? ', ' + at + '–' + (at + 1) + ' h' : ', ' + at * 2 + '–' + (at * 2 + 2) + ' h');
}
const handWords = (h) => h.agent + (h.computer ? ' · ' + whereWords(h.computer, true) : '');
/** One bar: how it looks, what it says when one points at it, and the handoff a press opens. null: nothing here. */
function barOf(b, d, r, day, at) {
  if (!b.n && !b.p) return null;
  const who = arr(b.who); const marks = marksIn(b);
  const span = spanOf(d, day, at);
  return { shade: b.n ? shade(b.n, d.range) : 0, letters: b.hand ? monogram(b.hand.id, b.hand.name) : '', mark: marks.length ? marks[0].kind : '',
    day, last: b.last || {}, title: span + ' · ' + counted(b.n, b.p), who: who.map((h) => ({ mono: monogram(h.id, h.agent), words: handWords(h), name: h.computer === PHONE_AND_WEB ? h.agent + ' ' + whereWords(h.computer) : h.agent })), hands: b.hands || who.length, models: arr(b.models).join(', '), marks,
    top: arr(b.top).map((t) => ({ time: timeWords(t.at), title: t.headline || 'A handoff without a headline' })), more: Math.max(0, b.n - arr(b.top).length),
    spoken: span + ': ' + counted(b.n, b.p) + (who.length ? ', ' + who.map(handWords).join(', then ') : '') + (marks.length ? '. ' + marks.map((m) => m.words).join(', ') : '') + (arr(b.top).length ? '. Newest: ' + b.top[0].headline : '') };
}

/** One project's row. `two`: the project's name stands in two domains here, so its domain is said. */
export function projectRow(r, d, now = Date.now()) {
  const two = d.rows.some((x) => x !== r && x.project === r.project);
  const boxes = r.boxes.map((b, i) => {
    const day = d.range === 'day' ? d.day : d.days[i];
    return { day: d.range === 'day' ? null : day, on: d.range !== 'day' && day === d.day, tip: d.range === 'day' ? '' : dayWords(day) + ': ' + (b.n || b.p ? counted(b.n, b.p) : 'none'), bars: b.parts ? b.parts.map((x, k) => barOf(x, d, r, day, k)) : [barOf(b, d, r, day, i)] };
  });
  const using = arr(r.now).filter((a) => now - Date.parse(a.at) <= IN_USE_MS).map((a) => ({ name: a.name, mono: monogram(a.id, a.name) }));
  return {
    key: r.domain + '/' + r.project, domain: r.domain, project: r.project, two,
    line: (r.saves || r.plans ? counted(r.saves, r.plans) : 'no handoff ' + (d.range === 'day' ? 'on this day' : 'in these days'))
      + (r.changes ? ' · changed\u00a0hands\u00a0' + fmtCount(r.changes) + '×' : ''),
    boxes, using, next: typeof r.next === 'string' ? r.next : '',
  };
}
/** Letters nearer than this many bars would stand on each other. */
const LETTERS_APART = 3;
/** The letters over one box's bars, one text per bar. Hands that change within a few hours stand as one: "CA→AG". Pure. */
export function lettersOf(bars) {
  const out = bars.map((b) => (b && b.letters) || '');
  if (out.length < 2) return out;
  let at = -1; let last = -1; let first = '';
  // Never the same letters on both sides: the first hand, then the latest OTHER one; a change of computer alone says them once.
  out.forEach((l, i) => { if (!l) return; if (at >= 0 && i - last < LETTERS_APART) { if (l !== first) out[at] = first + '→' + l; out[i] = ''; } else { at = i; first = l; } last = i; });
  return out;
}
/** What the letters over the bars mean, the marks only when there is one: { agents: [{ mono, name }], merged, done, blocked } */
export function keyOf(rows) {
  const bars = rows.flatMap((r) => r.boxes.flatMap((b) => b.bars)).filter(Boolean);
  const agents = new Map();
  for (const b of bars) for (const w of b.who) if (!agents.has(w.mono)) agents.set(w.mono, w.name);
  const has = (re) => bars.some((b) => b.marks.some((m) => re.test(m.words)));
  return { agents: [...agents].map(([mono, name]) => ({ mono, name })), merged: has(/ merged$/), done: has(/ done$/), blocked: has(/ blocked/) };
}
/** "7 projects without a handoff this week", and their names. null when every project has a line, or a filter is on. */
export function quietLine(d) {
  const l = arr(d.quiet);
  return l.length ? { label: fmtCount(l.length) + (l.length === 1 ? ' project' : ' projects') + ' without a handoff ' + (d.range === 'day' ? 'that day' : d.range === 'week' ? 'this week' : 'this month'), names: l.join(', ') } : null;
}

/** A break of this long ends a stretch of work. */
export const PAUSE_MS = 90 * 60 * 1000;
/** So many headlines tell the chosen day, over all its projects; each project has at least one. */
export const STORY = 3;
/**
 * THE TELLING HEADLINES of one project's day (newest first in, newest first out): the last handoff; then every save in
 * which a task was merged, done or blocked; then the last one before each pause, the longest stretch of work first. Pure.
 */
export function telling(list, max) {
  const l = arr(list).slice().reverse();
  const hand = l.filter((s) => s.plan === null || s.plan === undefined);
  const out = [];
  const add = (s) => { if (s && out.length < max && !out.includes(s)) out.push(s); };
  add(hand[hand.length - 1] || l[l.length - 1]);
  for (const s of l.slice().reverse()) if (arr(s.marks).length) add(s);
  const ends = []; let from = 0;
  hand.forEach((s, i) => { const nx = hand[i + 1]; if (!nx || Date.parse(nx.at) - Date.parse(s.at) >= PAUSE_MS) { ends.push({ s, n: i - from + 1 }); from = i + 1; } });
  for (const e of ends.sort((a, b) => b.n - a.n || Date.parse(b.s.at) - Date.parse(a.s.at))) add(e.s);
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
const planTitle = (s) => 'Plan' + (s.plan ? ' ' + s.plan : '') + String(s.headline || '').replace(/^Spec v\d+/, '');
/**
 * The chosen day (v4.24.1): each project that saved, the newest first, with its telling headlines. The number is the
 * day's box, so a project is here even when the server's list of headlines was cut before it.
 *   [{ domain, project, two, n, p, rows: [{ at, time, mono, who, computer, title, stream, machine, plan, marks }] }]
 */
export function dayStory(d) {
  const at = d.range === 'day' ? -1 : d.days.indexOf(d.day);
  const of = arr(d.rows).map((r) => ({ r, n: at < 0 ? r.saves : r.boxes[at].n, p: at < 0 ? r.plans : r.boxes[at].p, list: d.list.saves.filter((x) => x.domain === r.domain && x.project === r.project) })).filter((x) => x.n + x.p > 0);
  of.sort((a, b) => { const x = (a.list[0] || {}).at || ''; const y = (b.list[0] || {}).at || ''; return y > x ? 1 : y < x ? -1 : 0; });
  const each = Math.max(1, Math.floor(STORY / Math.max(1, of.length)));
  return of.map(({ r, n, p, list }) => ({ n, p, domain: r.domain, project: r.project, two: d.rows.some((x) => x !== r && x.project === r.project),
    rows: telling(list, each).map((s) => ({ at: s.at, time: timeWords(s.at), who: s.agent || 'An agent harness', mono: monogram(s.agentId, s.agent || 'An agent harness'), computer: s.computer, stream: s.stream, machine: s.machine, plan: s.plan !== null && s.plan !== undefined,
      // A save of the plan is called Plan, as on the project's page.
      title: s.plan !== null && s.plan !== undefined ? planTitle(s) : s.headline || 'A handoff without a headline', marks: marksIn({ marks: Object.fromEntries(arr(s.marks).map((m) => [m.kind, m.ids])) }) })) }));
}

/** What happened since the person last looked: [{ domain, project, time, mono, words, title }] from the answer's `since`. */
export function sinceLines(d, now = Date.now()) {
  return arr(d && d.since && d.since.rows).filter((r) => r && typeof r === 'object' && typeof r.at === 'string' && Number.isFinite(Date.parse(r.at))).map((r) => {
    const who = r.agent || 'An agent harness';
    const title = r.plan !== null && r.plan !== undefined ? planTitle(r) : r.headline || '';
    return { domain: r.domain, project: r.project, mono: monogram(r.agentId, who), title, time: dayOf(Date.parse(r.at)) === dayOf(now) ? timeWords(r.at) : momentWords(r.at),
      words: who + (r.here ? '' : ' ' + whereWords(r.computer)) + (r.hands > 1 ? ' and ' + (r.hands === 2 ? 'one more' : (r.hands - 1) + ' more') : '') + ' · ' + (r.n === 1 ? 'saved once' : 'saved ' + fmtCount(r.n) + ' times') };
  });
}

/** Map 'domain/project' → one sentence for each project that moved since the person last looked. PURE. */
export function movedSince(d, now = Date.now()) {
  const out = new Map();
  for (const x of sinceLines(d, now)) {
    if (typeof x.domain !== 'string' || !x.domain || typeof x.project !== 'string' || !x.project) continue;
    const key = x.domain + '/' + x.project;
    if (out.has(key)) continue;
    out.set(key, MARKS_WORDS.newPrefix + x.words + ' · ' + x.time + (x.title ? ' · ' + x.title : ''));
  }
  return out;
}

/** Where to place the "you stopped here" bookmark in `stops` (oldest first): 0..stops.length-1 (before stops[i]), or -1. PURE. */
export function stoppedAt(d, stops) {
  const from = Date.parse((d && d.since && d.since.from) || '');
  if (!Number.isFinite(from) || !d || typeof d.day !== 'string' || !Array.isArray(stops) || !stops.length) return -1;
  const sinceDay = dayOf(from);
  if (d.day < sinceDay) return -1;
  const firstAfter = stops.findIndex((s) => {
    const t = Date.parse((s && (s.at || (s.rows && s.rows[0] && s.rows[0].at))) || '');
    return Number.isFinite(t) && t > from;
  });
  if (firstAfter < 0) return -1;
  if (d.day > sinceDay) return d.day === d.today ? 0 : -1;
  return firstAfter;
}

/** What this page cannot know, said: [{ tone, title, line }]. */
export function limits(d) {
  const out = [];
  const names = (l) => l.slice(0, 3).map((p) => p.project).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
  if (arr(d.unread).length) out.push({ tone: 'attention', title: d.unread.length === 1 ? 'One project’s saves could not be read' : fmtCount(d.unread.length) + ' projects’ saves could not be read', line: names(d.unread) + (d.unread.length === 1 ? ' is' : ' are') + ' not counted here.' });
  const cut = arr(d.cut).filter((c) => d.range !== 'day' && Date.parse(c.from) > dateOf(d.days[0]).getTime() || (d.range === 'day' && Date.parse(c.from) > dateOf(d.day).getTime()));
  if (cut.length) out.push({ tone: 'info', title: 'The oldest of these days are not complete', line: cut.map((c) => 'Project ' + c.project + ' has so many saves that The Curator reads them only from ' + momentWords(c.from) + ' on.').join(' ') });
  if (arr(d.partial).length) out.push({ tone: 'info', title: 'Not every save is counted', line: names(d.partial) + (d.partial.length === 1 ? ' has' : ' have') + ' more agents and computers than The Curator reads here.' });
  if (d.ahead) out.push({ tone: 'info', title: fmtCount(d.ahead) + (d.ahead === 1 ? ' save is' : ' saves are') + ' dated later than now and not shown', line: 'The clock of the computer that saved was ahead.' });
  return out;
}

/** "Other computers’ handoffs arrive with their backups: Travel MacBook, newest here Mon 21 Dec, 18:20." '' when every save is this computer's. */
export function othersLine(d) {
  const l = arr(d.others).filter((c) => c.name !== PHONE_AND_WEB);
  if (!l.length) return '';
  const said = l.slice(0, 3).map((c) => c.name + ', newest here ' + momentWords(c.newest)).join(' · ') + (l.length > 3 ? ' · and ' + (l.length - 3) + ' more' : '');
  return 'Other computers’ handoffs arrive with their backups: ' + said;
}

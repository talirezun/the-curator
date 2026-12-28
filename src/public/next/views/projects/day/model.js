// views/projects/day/model.js — THE DAY VIEW'S WORDS (v4.24.1): one project's handoffs, day by day. PURE, DOM-free.
//
// The server says which saves there are and where each text is from (src/brain/handoff-days.js); this file only names.

import { fmtCount, fmtSize } from '../../../shared/format.js';
import { CLAUDE_APP } from '../../../shared/agent-name.js';
import { whereWords } from '../../../shared/words.js';
import { CLAUDE_APP_PLACE } from '../model.js';
import { clockOf, dayHead, dayOf } from '../moments.js';

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Local noon of 'YYYY-MM-DD': a day no clock change can move. */
export const noonOf = (date) => { const [y, m, d] = String(date).split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const p2 = (n) => String(n).padStart(2, '0');
export const plusDays = (date, n) => { const d = new Date(noonOf(date)); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };

export const handoffs = (n) => fmtCount(n) + (n === 1 ? ' handoff' : ' handoffs');
const plans = (n) => fmtCount(n) + (n === 1 ? ' plan' : ' plans');
/** "15 handoffs", "15 handoffs and 2 plans", "2 plans" */
export const counted = (n, p) => (n || !p ? handoffs(n) : '') + (p ? (n ? ' and ' : '') + plans(p) : '');

/** A row's one name among all: the save itself. */
export const keyOf = (r) => (r ? [r.at, r.stream, r.machine, r.plan === null ? 'h' : 'p'].join('|') : '');

/** Where a text is from, said beside its headline. '' when there is nothing to say. */
export const FROM_WORDS = Object.freeze({ backup: 'from your backup', headline: 'only the headline was kept', deleted: 'deleted from the folder' });
export const fromWords = (r) => (!r ? '' : r.from === 'coming' ? 'its text comes with the next backup of ' + (r.computer || 'that computer') : FROM_WORDS[r.from] || '');
export const hasText = (r) => !!r && ['latest', 'previous', 'kept', 'backup'].includes(r.from);

/** "Plan 3", or the headline. */
export function titleOf(r) {
  if (r.plan !== null && r.plan !== undefined) return 'Plan' + (r.plan ? ' ' + r.plan : '') + str(r.headline).replace(/^Spec v\d+/, '');
  return str(r.headline) || 'A handoff without a headline';
}

/** "Today" · "Yesterday" · "Tuesday 22 December" (with its year when it is not this one). */
export const dayTitle = (date, now) => (date ? dayHead(noonOf(date), now) : 'Handoffs');
export const dayWords = (date, now) => dayOf(noonOf(date), now);

/** The line beside the day: "curator · 15 handoffs · Claude app · MacBook Pro". */
export function subLine(d) {
  const rows = arr(d.rows); const n = rows.filter((r) => r.plan === null).length;
  const who = [...new Set(rows.map((r) => r.agent + (r.computer ? ' · ' + whereWords(r.computer, true) : '')))];
  return [d.project, counted(n, rows.length - n), who.length === 1 ? who[0] : who.length ? who.length + ' agents and computers' : ''].filter(Boolean).join(' · ');
}

/**
 * THE STRIP OF DAYS: `count` days, the newest at the right; an old day stands in the middle. 'all': every day with a save.
 * → [{ date, label, n, plans, text, on, height (3 to 32 px, 0: nothing), part (0 to 100 %: how many have a text), title }]
 */
export function stripOf(d, count, now) {
  if (!d.day) return [];
  const by = new Map(arr(d.days).map((x) => [x.date, x]));
  const all = count === 'all'; const list = arr(d.days).map((x) => x.date);
  const back = Math.round((noonOf(d.today) - noonOf(d.day)) / 86400e3);
  const end = back >= count ? plusDays(d.day, Math.floor(count / 2)) : back < 0 ? d.day : d.today;   // back < 0: saved by a clock that was ahead
  const dates = all ? list : Array.from({ length: count }, (x, i) => plusDays(end, i + 1 - count));
  const max = Math.max(1, ...dates.map((x) => (by.get(x) || { n: 0 }).n));
  return dates.map((date, i) => {
    const x = by.get(date) || { n: 0, text: 0, plans: 0 };
    const day = new Date(noonOf(date)).getDate();
    const any = x.n + x.plans > 0;
    return { date, label: i === 0 || day === 1 || (all && date.slice(0, 7) !== dates[i - 1].slice(0, 7)) ? day + ' ' + MONTHS[new Date(noonOf(date)).getMonth()] : String(day), n: x.n, plans: x.plans, text: x.text, any, on: date === d.day,
      height: any ? Math.max(5, Math.round((x.n / max) * 32)) : 0, part: x.n ? Math.round((x.text / x.n) * 100) : 0,
      title: dayWords(date, now) + ': ' + (any ? counted(x.n, x.plans) + (x.n ? ', ' + (x.text === x.n ? 'all' : fmtCount(x.text)) + ' with text' : '') : 'none') };
  });
}
/** The three choices of how many days the strip shows, as the old list had them. */
export const RANGES = Object.freeze([{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: 'all', label: 'All' }]);
/** The sum of the days on the strip: "77 in the last 7 days = 61 in full + 16 headline only". `l` of stripOf. */
export function sumWords(l, range, today) {
  const sum = (k) => l.reduce((n, x) => n + x[k], 0); const n = sum('n'); const t = sum('text'); const p = sum('plans');
  const last = l.length ? l[l.length - 1].date : today;
  const days = range === 'all' ? 'in all' : 'in ' + (last >= today ? 'the last ' : 'these ') + l.length + ' days';
  return counted(n, p) + ' ' + days + (n ? ' = ' + fmtCount(t) + ' in full + ' + fmtCount(n - t) + ' headline only' : '');
}
/** Where a handoff was made, of which model, when and how large: one line. `size`: a Pro fact. */
export function whoLine(r, now, size) {
  return [r.agent, r.agent === CLAUDE_APP ? CLAUDE_APP_PLACE : '', whereWords(r.computer, true), r.here ? 'this computer' : '', r.model, whenOf(r, now), size && Number.isFinite(r.bytes) ? fmtSize(r.bytes) : ''].filter(Boolean).join(' · ');
}
/** The day with a save before (-1) or after (+1) this one, or null. */
export function dayBeside(d, by) {
  const dates = arr(d.days).map((x) => x.date);
  return dates[dates.indexOf(d.day) + by] || null;
}

/** The row to open: the one asked for (its time, computer and name; else its time and computer), else the day's first handoff. */
export function pickRow(rows, want) {
  const l = arr(rows); const w = want || {};
  const same = l.filter((r) => r.at === w.at && (!w.machine || r.machine === w.machine));
  return same.find((r) => r.stream === w.stream && r.plan === null) || same[0] || l.find((r) => r.plan === null) || l[0] || null;
}

/** "22 Dec, 10:11", and "today, 10:11". */
export function whenOf(r, now) {
  const t = new Date(r.at); const head = dayHead(r.at, now);
  return (head === 'Today' || head === 'Yesterday' ? head.toLowerCase() : t.getDate() + ' ' + MONTHS[t.getMonth()] + (t.getFullYear() === new Date(now).getFullYear() ? '' : ' ' + t.getFullYear())) + ', ' + clockOf(r.at);
}

/** A headline or a line cut at every place `q` stands: [{ text, hit }]. */
export function cutAt(text, q) {
  const s = String(text || ''); const w = str(q).toLowerCase(); const out = [];
  if (!w) return [{ text: s, hit: false }];
  const low = s.toLowerCase(); let at = 0;
  // A letter that grows when it is made small would shift the places: then nothing is marked.
  if (low.length !== s.length) return [{ text: s, hit: false }];
  for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, at)) { if (i > at) out.push({ text: s.slice(at, i), hit: false }); out.push({ text: s.slice(i, i + w.length), hit: true }); at = i + w.length; }
  if (at < s.length || !out.length) out.push({ text: s.slice(at), hit: false });
  return out;
}

/** Agents and computers that still save the old way: one plain line each. [] when none does. */
export function oldWayWords(d) {
  return arr(d.oldWay).map((a) => a + ' still saves the old way. Quit it and open it again, then its handoffs are kept in full too.')
    .concat(arr(d.oldComputers).map((c) => c + ' still saves the old way, which keeps only headlines. Update The Curator there; if it is up to date, quit its agent and open it again.'));
}
/** Beside "Show in Finder": what one may do there, true for the day on screen. `button`: that press is drawn (not on Linux). */
export function folderWords(d, button = true) {
  const from = new Set(arr(d.rows).map((r) => r.from));
  return from.has('kept') || !from.has('backup') ? 'Delete ' + (button ? 'there' : 'in the project’s folder “handoffs”') + ' what you no longer need. The headlines stay.' : 'These texts come from your backup’s history, not from this folder.';
}

/** What the view cannot know, said over the list: '' when nothing. */
export function limitWords(d) {
  if (d.backup === 'failed') return 'Your backup’s history could not be read just now, so its texts are missing here.';
  return d.partial ? 'This project has more saves than The Curator reads at once: the oldest are not here.' : '';
}

// views/projects/moments.js — A TIME AS A PERSON SAYS IT (v4.20.0). Pure: local time, no clock
// of its own. Nothing here guesses: a time that cannot be read is ''.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ms = (v) => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN);

/** Midnight of that day, here. */
export const dayStartOf = (v) => { const d = new Date(ms(v)); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** How many calendar days before `now` (0: today); negative for a day ahead. */
const daysBack = (v, now) => Math.round((dayStartOf(now) - dayStartOf(v)) / 86400e3);

/** "14:08" */
export function clockOf(v) {
  const t = ms(v);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
/** "Wednesday 13 January" (and the year when it is not this one). */
export function dayOf(v, now = Date.now()) {
  const t = ms(v);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() === new Date(now).getFullYear() ? '' : ' ' + d.getFullYear());
}
/** "Today" · "Yesterday" · "Tuesday 12 January" */
export function dayHead(v, now = Date.now()) {
  if (!Number.isFinite(ms(v))) return '';
  const n = daysBack(v, now);
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : dayOf(v, now);
}
/** "today at 14:08" · "yesterday at 14:08" · "Tuesday at 14:08" (this week) · "12 January at 14:08" */
export function atWords(v, now = Date.now()) {
  if (!Number.isFinite(ms(v))) return '';
  const n = daysBack(v, now);
  const day = n === 0 ? 'today' : n === 1 ? 'yesterday' : n > 1 && n < 7 ? DAYS[new Date(ms(v)).getDay()] : dayOf(v, now).replace(/^\S+ /, '');
  return day + ' at ' + clockOf(v);
}
/** "14:08" today, "Wed 14:08" in the last week, "12 Jan 14:08" before. */
export function shortAt(v, now = Date.now()) {
  const t = ms(v);
  if (!Number.isFinite(t)) return '';
  const n = daysBack(v, now);
  const d = new Date(t);
  return (n === 0 ? '' : n > 0 && n < 7 ? DAYS[d.getDay()].slice(0, 3) + ' ' : d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ' ') + clockOf(v);
}

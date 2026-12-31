/**
 * tray-glance.js — the widget's rows (v4.19.0, CONTRACT-v4190 §13).
 *
 * One reading (src/brain/glance.js) in, one flat list of rows out, for both
 * painters: the native menu (tray-menu.js) and the Windows popover
 * (tray-popover-model.js). Three answers in a fixed order, one level, every line
 * one press. It decides no facts: titles, details and places are the reading's;
 * here they are only cut to 3 and 5 rows, with how many more.
 *
 * PURE. No Electron, no I/O; main.js hands the icon its clock. The words are handed in
 * (src/public/next/shared/words.js, loaded by main.js), because this folder sits
 * at a different depth in the repository and in the packaged app.
 *
 * TEXT FROM OTHER PEOPLE (names, task titles) is one line of plain text, cut to a
 * length. It never becomes an id or a place: a press carries the row's own id.
 *
 * Row: { kind: 'header'|'row'|'statement'|'separator'|'quit', id?, mark?, label, detail?, target? }
 * Marks: need ◆ · done ✓ · work (ring, in use or in progress) · wait ● · off ○
 */

export const MAX_NEEDS = 3;
export const MAX_WORKING = 5;
export const MAX_PEOPLE = 3;
/** Characters. The popover wraps; a native menu is as wide as its widest row. */
export const MAX_LABEL_CHARS = 64;
export const MAX_DETAIL_CHARS = 96;

const HOME = Object.freeze({ view: 'home' });
const LANE_CARD = Object.freeze({ view: 'setup', section: 'backup', item: 'backup', flow: 'lane' });

/** One line, no control or direction characters, at most `max` characters. */
export function oneLine(text, max) {
  const s = String(text == null ? '' : text)
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max - 1).join('').trimEnd() + '…';
}

/** A detail that is too long keeps its first whole sentences; the place behind the press has the rest. */
export function shorten(text, max) {
  const s = oneLine(text, Infinity);
  if (Array.from(s).length <= max) return s;
  const head = s.slice(0, max + 1).match(/^.*[.!?](?=\s)/);
  return head ? head[0] : oneLine(s, max);
}

/** Windows cuts a tooltip here; the Mac would show more. */
export const MAX_TIP_CHARS = 127;

/** How long a local agent's last call counts as "at work" (matches NOW_MS in src/brain/glance.js). */
export const AT_WORK_MS = 10 * 60 * 1000;

/** Local agents currently at work at `now` (here === true, now === true, and within AT_WORK_MS). */
function atWorkEntries(reading, now) {
  if (!reading || reading.ok !== true) return [];
  const clock = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  return list(reading.working).filter((x) => {
    if (x.here !== true || x.now !== true) return false;
    const t = Date.parse(x.at || '');
    return Number.isFinite(t) && (clock - t) <= AT_WORK_MS;
  });
}

/**
 * Timestamp (ms epoch) when the newest "at work" entry gets older than AT_WORK_MS,
 * or null when no local agent is currently at work. Pure.
 */
export function workExpiresAt(reading, now = Date.now()) {
  const active = atWorkEntries(reading, now);
  if (!active.length) return null;
  let newest = -Infinity;
  for (const x of active) {
    const t = Date.parse(x.at || '');
    if (t > newest) newest = t;
  }
  return Number.isFinite(newest) ? newest + AT_WORK_MS : null;
}

/**
 * The icon: four states (idle, work, needs, both) and the tooltip that explains it.
 *   middle dot = an agent on this computer is at work (here && now && clock - at <= AT_WORK_MS)
 *   corner dot = something waits for you (`waits === true`, src/public/next/shared/waits-for-you.js)
 * Pure: pass the clock as `now`.
 */
export function dotOf(reading, words, now = Date.now()) {
  if (!reading || reading.ok !== true) return { state: 'idle', tip: 'The Curator' };
  const S = words && words.WIDGET_STATES;
  const waits = list(reading.needs).filter((x) => x.waits === true);
  const working = atWorkEntries(reading, now).length > 0;
  const needs = waits.length > 0;
  if (!working && !needs) return { state: 'idle', tip: S ? S.tipIdle : 'The Curator · quiet' };
  if (working && !needs) return { state: 'work', tip: S ? S.tipWork : 'The Curator · an agent is at work' };
  const tip = working ? S.tipBoth : S.tipWaits;
  const first = waits[0], more = waits.length - 1;
  const what = [first.title, first.detail].filter(Boolean).join(': ');
  return {
    state: working ? 'both' : 'needs',
    tip: tip(oneLine(what, MAX_TIP_CHARS - tip('', more).length), more),
  };
}

const list = (x) => (Array.isArray(x) ? x.filter((r) => r && typeof r === 'object') : []);
const ms = (x) => { const t = Date.parse(x || ''); return Number.isFinite(t) ? t : -Infinity; };
const newestFirst = (key) => (a, b) => ms(b[key]) - ms(a[key]);

/**
 * @param {object|null} reading  glance()'s answer; null or ok:false = not read
 * @param {{words: object, age: (iso: string) => (string|null), stale?: boolean, reading?: boolean}} o
 *   `stale` says when the reading was taken; `reading` a first one is on its way
 * @returns {{rows: object[]}}
 */
export function glanceRows(reading, o) {
  const { words, age } = o;
  const W = words.WIDGET_WORDS, S = words.WIDGET_STATES;
  const rows = [];
  let n = 0;
  const text = (label, detail) => ({ label: oneLine(label, MAX_LABEL_CHARS), detail: detail ? shorten(detail, MAX_DETAIL_CHARS) : null });
  const row = (id, mark, label, detail, target) => rows.push({ kind: 'row', id: id + ':' + n++, mark, ...text(label, detail), target: target || HOME });
  const header = (label) => rows.push({ kind: 'header', label });
  const statement = (label, mark = null) => rows.push({ kind: 'statement', mark, ...text(label) });
  const end = () => {
    if (o.stale && reading && reading.readAt) statement(S.readAgo(age(reading.keptFrom || reading.readAt)));
    else if (reading && reading.keptFrom) statement(S.partReadAgo(age(reading.keptFrom)));
    rows.push({ kind: 'separator' }, { kind: 'row', id: 'open', mark: null, label: W.open, detail: null, target: null }, { kind: 'quit', id: 'quit', label: W.quit });
    return { rows };
  };
  if (!reading || reading.ok !== true) {
    statement(o.reading ? S.reading : S.notRead);
    return end();
  }
  const missing = list((reading.missing || []).map((name) => ({ name }))).map((x) => x.name);

  // ── 1. Needs you ─────────────────────────────────────────────────────────
  const needs = list(reading.needs);
  // "Nothing needs you" is said only when every part was read and the projects were checked.
  const sure = !!(reading.setup && reading.setup.known === true) && missing.length === 0;
  if (needs.length) {
    header(W.needsHead);
    for (const x of needs.slice(0, MAX_NEEDS)) row('need', x.calm ? 'wait' : 'need', x.title, x.detail, x.target);
    const more = needs.length - MAX_NEEDS;
    if (more > 0) row('more-needs', null, W.moreInHome(more), null, HOME);
    if (!sure) row('see-needs', null, S.openForAll, null, HOME);
  } else if (sure) statement(W.nothingNeeds, 'done');
  else { header(W.needsHead); row('see-needs', 'off', S.openForNeeds, null, HOME); }

  // ── 2. Who is working where ──────────────────────────────────────────────
  const working = list(reading.working);
  header(W.workingHead);
  if (working.length) {
    for (const x of working.slice(0, MAX_WORKING)) {
      const what = x.task ? [x.task.id, x.task.title].filter(Boolean).join(' ') : (x.project ? words.projectPlain(x.project.project) : '');
      const lead = x.person || x.agent;
      const where = x.here ? S.thisComputer : (x.where || words.UNNAMED_COMPUTER);
      const detail = [x.person ? x.agent : null, where, x.here && x.now ? words.IN_USE_NOW : null].filter(Boolean).join(' · ');
      const busy = x.task ? x.task.kind === 'working' : x.now === true;
      row('work', busy ? 'work' : 'wait', [oneLine(lead, 32), what].filter(Boolean).join(' · '), detail, x.target);
    }
    const more = working.length - MAX_WORKING;
    if (more > 0) row('more-work', null, W.moreInHome(more), null, HOME);
  } else if (missing.includes('working')) row('work', 'off', S.notRead, null, HOME);
  else {
    const last = reading.lastWorking;
    const agent = last && (last.person ? words.possessive(last.person) + ' ' + last.agent : last.agent);
    row('work', 'off', W.noAgent, last && last.project ? W.lastWorking(agent, last.project.project, last.age) : null,
      last && last.project ? { view: 'projects', ...last.project } : HOME);
  }

  // ── 3. Last heard from ───────────────────────────────────────────────────
  if (reading.alone !== true) heardRows({ reading, working, words, age, header, row });
  return end();
}

/** One line for the connection, one for the people; nothing with one computer and no team. */
function heardRows({ reading, working, words, age, header, row }) {
  const W = words.WIDGET_WORDS, S = words.WIDGET_STATES;
  const heard = list(reading.heard);
  const conn = reading.connection || {};
  const computers = heard.filter((x) => x.kind === 'computer').sort(newestFirst('changeAt'));
  // A first copy GitHub has not confirmed has no time: nothing was heard from that person yet.
  const people = heard.filter((x) => x.kind === 'person' && x.age).sort(newestFirst('changeAt'));
  if (!computers.length && !people.length) return;
  header(W.heardHead);
  const placeOf = (hit) => {
    const w = hit && working.find((x) => x.project && (hit.kind === 'person' ? x.person === hit.name : x.who === 'computer' && x.where === hit.name));
    return w ? { view: 'projects', domain: w.project.domain, project: w.project.project } : HOME;
  };
  const phone = computers.find((x) => x.cloud), newest = computers.find((x) => !x.cloud);
  if (phone) row('heard', 'wait', W.laneOffTitle(phone.name), phone.words, placeOf(phone));
  if (newest) {
    if (conn.state === 'ok' && reading.inStep === true) {
      row('heard', 'done', W.connection, W.connectionDetail(age(conn.checkedAt), newest.age ? newest.name : null, newest.age), placeOf(newest));
    } else if (conn.state === 'off' || !conn.state) {
      row('heard', 'wait', W.laneOffTitle(newest.name), conn.door ? W.laneOffDetail(newest.age) : newest.words, conn.door ? LANE_CARD : placeOf(newest));
    } else row('heard', 'wait', S.yourComputers, conn.words, conn.state === 'stopped' ? HOME : placeOf(newest));
  }
  if (people.length) {
    // As many of the newest as fit beside "n more in Home": a name may be cut, the count never.
    let n = Math.min(people.length, MAX_PEOPLE), label = '';
    for (; n > 0; n--) {
      const more = people.length - n;
      label = W.peopleLine(people.slice(0, n).map((p) => ({ name: oneLine(p.name, 24), age: p.age }))) + (more ? ' · ' + W.moreInHome(more) : '');
      if (label.length <= MAX_LABEL_CHARS) break;
    }
    row('people', 'wait', label, W.peopleDetail, placeOf(people[0]));
  }
}

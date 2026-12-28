/**
 * src/brain/cloud-fold-check.js: which lines of a cloud save do NOT stand in the files the app made of it.
 *
 * WHAT DEPENDS ON THIS FILE. A save sent from a phone or a browser is kept on the server until the app has made pages or
 * a handoff of it. The app's writers sometimes leave a sentence out or cut a long item. The lines named here are kept
 * elsewhere, and then the server deletes its copy. A LINE THAT IS MISSING AND NOT NAMED IS LOST FOR GOOD; a line named
 * although it is there costs a little room. So every doubt here ends in "named": a wrong type, a field or a tool nobody
 * knows, a time that was not understood, an error in this file.
 *
 * A SECOND OPINION. It imports nothing, the app's rewriting least of all: it knows the written forms on its own and asks
 * of two lines whether the one in the file can be the one that was sent. Only in that direction: `<` sent and `&lt;` in
 * the file is the same line, `&lt;` sent and `<` in the file is not. If the app learns a new way to rewrite a line and
 * this file is not told, lines are named that are there, and nothing is lost.
 *
 * WHAT "THERE" MEANS. A line counts by its words, not by who put it there: one that stood on the page before, or that the
 * app writes itself, proves a sent line of the same words. In a handoff it has to stand in the section of its field: the
 * same words mean the opposite under "Traps" and under "Next steps".
 *
 * WHAT THE CALLER HAS TO DO. A page the app wrote to another path than the one sent (`concepts/x.md` to an `entities/x.md`
 * that was there) is handed over under the path AS SENT, or every line of it is named. The answer gives a page only its
 * number in the list: keep `additional_pages[i].path` beside its lines.
 *
 * Pure: no clock, no output, never throws. scripts/test-cloud-fold-check.js runs it against the app's real writers.
 */

const LINE_END = /\r\n?|\n/;
/** Line breaks inside an item, which the app turns into one space. */
const ITEM_BREAKS = /[\r\n\v\f\u0085\u2028\u2029]+/;
/** Signs nobody sees, which the app takes out of a handoff and a brief. */
const UNSEEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const CONTROLS = /[\u0000-\u001f\u007f]/g;
const FOLDERS = ['concepts/', 'entities/'];
const WRITTEN = new Map([['<', ['&lt;']], [':', ['&#58;', '[:]']], ['|', ['&#124;']]]);
const OBSERVED = /^(- .*) — observed (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)(?: — recheck: `([^`]*)`)?$/;

/** So many written forms of one line are compared; a text made to have thousands is named instead. */
const MAX_TRIES = 100;

// How the app's writers rewrite a line, by the kind of file. What a writer does not do proves nothing in its file.
const AS_IS = {};                      // a source's text, the log, a project's name
const WIKI = { links: true };          // pages and summaries: a link loses its folder
const STATE = { signs: true };         // handoffs and briefs: signs are written out, unseen ones are taken out
/** The headings of a handoff's sections (STATE_SECTIONS in working-state.js). In a text the app writes `\##` for `##`. */
const SECTIONS = new Map([
  ['now_state', 'Where things stand'], ['decisions', 'Firm decisions — do not re-litigate'], ['traps', 'Traps and dead ends'],
  ['next_steps', 'Next steps'], ['observations', 'Observations (point-in-time)'], ['open_questions', 'Open questions'], ['tasks', 'Tasks'],
]);

/** Addresses and switches, not texts. */
const NOT_TEXTS = new Set(['domain', 'scope', 'machine', 'base_saved_at', 'dry_run', 'model', 'harness', 'seen', 'replace', 'foundations_read', 'broken_link_policy']);

const isText = (v) => typeof v === 'string';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const absent = (v) => v === undefined || v === null;
const own = (o, key) => (isObject(o) && Object.hasOwn(o, key) ? o[key] : undefined);
const listOf = (v) => (absent(v) ? [] : Array.isArray(v) ? v : [v]);
const unseenOut = (t) => t.replace(UNSEEN, '');
const blank = (t) => unseenOut(t).trim() === '';
/** An item or a headline on one line, as the app flattens it. */
const flat = (t) => t.split(ITEM_BREAKS).map((l) => l.trim()).filter(Boolean).join(' ');

// ── Is it the same line? ─────────────────────────────────────────────────────

/** Two lines that can be the same have the same key. The key only finds candidates; `became` decides. */
function keyOf(line) {
  return unseenOut(line).trim()
    .replace(/&lt;/g, '<').replace(/&#58;|\[:\]/g, ':').replace(/&#124;/g, '|')
    .replace(/^(\s*(?:[->] )?\s*)\\(?=#)/, '$1')
    .replace(/\[\[(?:concepts\/|entities\/)+/g, '[[');
}

/** Can the app have written `there` for `sent`? Sign by sign, both without the spaces at their ends. */
function became(sent, there, how) {
  if (sent === there) return true;
  const start = /^(?:[->] )?\s*/.exec(sent)[0].length;
  let i = 0;
  let j = 0;
  while (i < sent.length || j < there.length) {
    if (how.signs && i === start && sent[i] === '#' && there[j] === '\\' && there[j + 1] === '#') { j++; continue; }
    if (how.links && i > 1 && sent[i - 1] === '[' && sent[i - 2] === '[') {
      const folder = FOLDERS.find((f) => sent.startsWith(f, i) && !there.startsWith(f, j));
      if (folder) {
        const end = sent.indexOf(']', i);
        if (end <= i + folder.length || sent[end + 1] !== ']') return false;
        i += folder.length;
        continue;
      }
    }
    if (i < sent.length && sent[i] === there[j]) { i++; j++; continue; }
    const form = how.signs && (WRITTEN.get(sent[i]) || []).find((w) => there.startsWith(w, j));
    if (!form) return false;
    i++;
    j += form.length;
  }
  return true;
}

/** The same, for a line as it was sent: with the signs nobody sees, or, where the app does that, with all of them out. */
function sameLine(sent, there, how) {
  const to = there.trim();
  return became(sent.trim(), to, how) || (how.signs === true && became(unseenOut(sent).trim(), to, how));
}

/** The lines of a file, to be asked `has(line)`. */
function linesOf(lines, how) {
  const byKey = new Map();
  for (const raw of lines) {
    const line = raw.trim();
    const key = keyOf(line);
    if (!byKey.has(key)) byKey.set(key, new Set());
    byKey.get(key).add(line);
  }
  return {
    lines,
    has(sent) {
      const candidates = byKey.get(keyOf(sent));
      if (!candidates) return false;
      if (candidates.has(sent.trim())) return true;
      let tries = 0;
      for (const there of candidates) {
        if (tries++ === MAX_TRIES) return false;
        if (sameLine(sent, there, how)) return true;
      }
      return false;
    },
  };
}

const split = (text) => (isText(text) ? text.split(LINE_END) : []);

/** Where the text begins after the front matter; 0 without one. */
function afterFrontMatter(lines, isStart) {
  if (!lines.length || !isStart(lines[0])) return 0;
  for (let i = 1; i < lines.length; i++) if (lines[i].trimEnd() === '---') return i + 1;
  return 0;
}
/** A page: `body` without its front matter, which proves no line of the text; `all` with it. */
function pageOf(text) {
  const lines = split(text);
  const start = afterFrontMatter(lines, (l) => l.trim() === '---');   // trim: also behind an editor's mark
  const all = linesOf(lines, WIKI);
  return { all, body: start ? linesOf(lines.slice(start), WIKI) : all };
}
/** A handoff: what stands before its first section, and each section by its heading. */
function handoffOf(text) {
  const parts = new Map([['', []]]);
  let part = parts.get('');
  for (const l of split(text)) {
    if (/^##\s/.test(l)) {
      const heading = l.slice(3).trimEnd();
      if (!parts.has(heading)) parts.set(heading, []);
      part = parts.get(heading);
    } else part.push(l);
  }
  const top = linesOf(parts.get(''), STATE);
  return { top, section: (field) => linesOf(parts.get(SECTIONS.get(field)) || [], STATE) };
}

// ── What is named ────────────────────────────────────────────────────────────

/** A value as text: a text as it was sent, anything else as JSON; if that fails, every text in it. */
function textOf(value) {
  if (isText(value)) return value;
  try {
    const json = JSON.stringify(value);
    if (isText(json)) return json;
  } catch { /* nested too deep, or a circle */ }
  const out = [];
  const seen = new Set();
  const stack = [value];
  while (stack.length) {
    const v = stack.pop();
    if (v === null || typeof v !== 'object') { try { out.push(String(v)); } catch { /* has no text */ } continue; }
    if (seen.has(v)) continue;
    seen.add(v);
    try { for (const k of Object.keys(v).reverse()) { stack.push(v[k]); if (!Array.isArray(v)) stack.push(k); } } catch { /* cannot be read */ }
  }
  return out.join('\n');
}

const whole = (field, value) => [{ field, line: 1, text: textOf(value) }];
/** A value nobody looks for in a file: named, unless there is nothing in it. */
const unknown = (field, value) => (absent(value) || (isText(value) && blank(value)) ? [] : whole(field, value));
/** A text that has to stand on one line. */
const oneLine = (field, value, stands) => {
  if (!isText(value)) return unknown(field, value);
  return blank(value) || stands(value) ? [] : whole(field, value);
};

const missing = (field, lines, from, to, file) => {
  const out = [];
  for (let i = from; i < to; i++) if (!blank(lines[i]) && !file.has(lines[i])) out.push({ field, line: i + 1, text: lines[i] });
  return out;
};
function lineByLine(field, value, file) {
  if (!isText(value)) return unknown(field, value);
  const lines = value.split(LINE_END);
  return missing(field, lines, 0, lines.length, file);
}
/**
 * The same for a page. The app drops some front matter on a page that exists, so its lines are looked for too, but in the
 * whole file: some of it is kept in a section of the text. Its two rulers are not a person's words.
 */
function pageByLine(field, value, page) {
  if (!isText(value)) return unknown(field, value);
  const lines = value.split(LINE_END);
  const start = afterFrontMatter(lines, (l) => l === '---');
  return [...missing(field, lines, 1, start - 1, page.all), ...missing(field, lines, start, lines.length, page.body)];
}

const items = (field, value, file) => listOf(value).flatMap((item, i) => oneLine(`${field}[${i}]`, item, (t) => file.has(`- ${flat(t)}`)));

/** Has the object a value under a name that is not in `names`? The app drops it without a word. */
const hasMore = (o, names) => Object.keys(o).some((k) => !names.includes(k) && unknown(k, o[k]).length > 0);

// ── compile_to_wiki ──────────────────────────────────────────────────────────

function titleStands(title, summary, log) {
  const t = title.trim();
  if (LINE_END.test(t)) return false;
  for (let n = 1; n <= 6; n++) if (summary.body.has(`${'#'.repeat(n)} ${t}`)) return true;
  return split(log).some((l) => {
    const m = /^## \[[^\]]*\][^|]*\|(.*)$/.exec(l);
    return m !== null && sameLine(t, m[1], AS_IS);
  });
}

function onePage(page, i, pages) {
  const field = `additional_pages[${i}]`;
  if (!isObject(page)) return unknown(field, page);
  const out = isText(page.path) ? [] : unknown(`${field}.path`, page.path);
  const file = pageOf(isText(page.path) ? own(pages, page.path) : undefined);
  out.push(...pageByLine(`${field}.content`, page.content, file));
  for (const k of Object.keys(page)) if (k !== 'path' && k !== 'content') out.push(...unknown(`${field}.${k}`, page[k]));
  return out;
}

// ── save_working_state ───────────────────────────────────────────────────────

/** A time that was sent, in milliseconds; NaN when it is none the app reads as it was meant. */
function timeOf(sent) {
  const m = isText(sent) && /^(\d{4})-(\d\d)-(\d\d)(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?$/.exec(sent);
  if (!m) return NaN;
  const daysInMonth = (Date.UTC(+m[1], +m[2], 1) - Date.UTC(+m[1], +m[2] - 1, 1)) / 86400000;
  return +m[3] <= daysInMonth ? Date.parse(sent) : NaN;
}

function observations(value, section) {
  const there = new Map();   // key → line → what is said of it, each once
  const known = new Set();
  for (const l of section.lines) {
    const line = l.trim();
    const m = OBSERVED.exec(line);
    if (!m || known.has(line)) continue;
    known.add(line);
    const key = keyOf(m[1]);
    if (!there.has(key)) there.set(key, new Map());
    const byLine = there.get(key);
    if (!byLine.has(m[1])) byLine.set(m[1], []);
    byLine.get(m[1]).push({ time: Date.parse(m[2]), recheck: m[3] });
  }
  return listOf(value).flatMap((entry, i) => {
    const field = `observations[${i}]`;
    if (absent(entry) || (isText(entry) && blank(entry))) return [];
    const o = isText(entry) ? { statement: entry } : entry;
    if (!isObject(o) || !isText(o.statement) || blank(o.statement)) return whole(field, entry);
    if (hasMore(o, ['statement', 'recheck', 'observedAt', 'observed_at'])) return whole(field, entry);
    const sent = `- ${flat(o.statement)}`;
    // The app puts the time of the save for one it cannot read: then what was sent is not there.
    const times = [o.observedAt, o.observed_at].filter((t) => !absent(t) && t !== '').map(timeOf);
    const found = [];
    let tries = 0;
    for (const [line, said] of there.get(keyOf(sent)) || []) {
      if (tries++ === MAX_TRIES) break;
      if (sameLine(sent, line, STATE)) for (const x of said) if (times.every((t) => t === x.time)) found.push(x);
    }
    if (!found.length) return whole(field, entry);
    return oneLine(`${field}.recheck`, o.recheck, (r) => {
      const command = flat(r).replace(/`/g, '').trim();
      return blank(command) || found.some((x) => isText(x.recheck) && sameLine(command, x.recheck, STATE));
    });
  });
}

function taskStands(t, section) {
  const names = ['id', 'state', 'status', 'review', 'commit', 'pr', 'note'];
  // `of` is a review's reference to another save, kept in the journal: a time is no person's words.
  if (!isObject(t) || hasMore(t, Number.isNaN(timeOf(t.of)) ? names : [...names, 'of']) || names.some((n) => !absent(t[n]) && !isText(t[n]))) return false;
  const [id, state, status, review, commit, pr, note] = names.map((n) => (t[n] || '').trim());
  if (!id || !(state || status || review) || (state && status && state !== status)) return false;
  const parts = [id, state || status, review && `review: ${review}`, commit && `commit ${commit.toLowerCase()}`, pr.replace(CONTROLS, ''), note.replace(CONTROLS, ' ')];
  return section.has(`- ${parts.filter(Boolean).join(' · ')}`);
}

function tasks(value, section) {
  const texts = new Map();   // id → the first task under it: the app drops a second one
  return listOf(value).flatMap((t, i) => {
    if (absent(t)) return [];
    const id = isObject(t) && isText(t.id) ? t.id.trim() : '';
    const text = textOf(t);
    if (!texts.has(id)) texts.set(id, text);
    return texts.get(id) === text && taskStands(t, section) ? [] : unknown(`tasks[${i}]`, t);
  });
}

// ── The tools ────────────────────────────────────────────────────────────────

/** For each tool its fields, in the order of the answer: field → (value, field) → what is left out. */
const TOOLS = new Map([
  ['compile_to_wiki', (files) => {
    const summary = pageOf(own(files, 'summary'));
    return [
      ['title', (v, f) => oneLine(f, v, (t) => titleStands(t, summary, own(files, 'log')))],
      ['summary_content', (v, f) => pageByLine(f, v, summary)],
      ['additional_pages', (v) => listOf(v).flatMap((p, i) => onePage(p, i, own(files, 'pages')))],
      ['source_text', (v, f) => lineByLine(f, v, linesOf(split(own(files, 'source')), AS_IS))],
    ];
  }],
  ['save_working_state', (files) => {
    const handoff = handoffOf(own(files, 'handoff'));
    const list = (v, f) => items(f, v, handoff.section(f));
    return [
      ['headline', (v, f) => oneLine(f, v, (t) => handoff.top.has(`> ${flat(t)}`))],
      ['now_state', (v, f) => lineByLine(f, v, handoff.section(f))],
      ['next_steps', list], ['decisions', list], ['traps', list], ['open_questions', list],
      ['observations', (v, f) => observations(v, handoff.section(f))],
      ['tasks', (v, f) => tasks(v, handoff.section(f))],
    ];
  }],
  ['start_project', (files) => [
    ['brief', (v, f) => lineByLine(f, v, linesOf(split(own(files, 'brief')), STATE))],
    ['project', (v, f) => oneLine(f, v, (t) => isText(own(files, 'name')) && sameLine(t, own(files, 'name'), AS_IS))],
  ]],
  ['save_project_brief', (files) => [
    ['text', (v, f) => lineByLine(f, v, linesOf(split(own(files, 'brief')), STATE))],
  ]],
]);

/**
 * @param {{ tool: string, args: object }} save  what was sent
 * @param {{ summary?: string, log?: string, source?: string, pages?: Object<string, string>, handoff?: string, brief?: string, name?: string }} files
 *   what the app made of it; a missing file proves nothing
 * @returns {Array<{ field: string, line: number, text: string }>} what does not stand there: `line` from 1 inside the
 *   field, `text` as it was sent
 */
export function linesLeftOut(save, files) {
  let args;
  try { args = isObject(save) ? save.args : undefined; } catch { args = undefined; }
  if (!isObject(args)) return unknown('args', args);
  let known = null;
  try { known = TOOLS.has(save.tool) ? TOOLS.get(save.tool)(files) : null; } catch { known = null; }
  const checks = new Map(known || []);
  const out = [];
  const add = (field, check) => {
    let value;
    let found;
    try { value = args[field]; found = check(value, field); } catch { found = whole(field, value); }
    for (const x of found) out.push(x);
  };
  for (const [field, check] of checks) if (Object.hasOwn(args, field)) add(field, check);
  for (const field of Object.keys(args)) {
    if (checks.has(field)) continue;
    // Of a tool nobody knows everything is named: what is an address there is not known either.
    if (known && (NOT_TEXTS.has(field) || field === 'project')) continue;
    add(field, (v, f) => unknown(f, v));
  }
  return out;
}

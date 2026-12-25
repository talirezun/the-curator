/**
 * src/brain/handoff-format.js — v4.24.1: THE DAY FILE, every handoff of one agent on one computer on one day, in full.
 * Pure; no I/O. docs/spec/working-state-v1.md §6c is the same in words.
 *
 *   <domain>/state/[<project>/]handoffs/2026-12-24_claude-code_my-mac-a1b2c3.md
 *
 *   # Handoffs of 24 December 2026 · Claude Code · my-mac-a1b2c3
 *
 *   <!-- handoff 2026-12-24T12:09:37.140Z -->
 *   # Working state — claude-code
 *   … that save's current.md …
 *
 * ONE WRITER PER FILE: the day is the saving computer's own, and its name stands in the file's. A person may read, edit
 * and delete these files, so a reader takes any line ending, a mark at the file's start, words before the first
 * separator and a cut last save. A line of a handoff that looks like the separator is written `&lt;!-- handoff …`: no
 * text can pass for another save.
 */
import { localDateStamp } from './local-date.js';

export const HANDOFFS_DIRNAME = 'handoffs';
const SEGMENT = '[a-z0-9][a-z0-9._-]*';
// No space in the name: v4.24.0's backup cannot finish a merge that stopped on a file whose name git puts in quotes.
// The agent's part holds no `_`, so the three parts are always told apart.
const NAME_RE = new RegExp(`^(\\d{4}-\\d{2}-\\d{2})_([a-z0-9][a-z0-9.-]*)_(${SEGMENT})\\.md$`, 'i');
const SEPARATOR_RE = /^<!-- handoff (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z) -->[ \t]*\r?$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The dot also as its two bytes: a day file is merged byte by byte (sync-records.js).
export const TITLE_RE = /^# Handoffs of \d{1,2} [A-Z][a-z]+ \d{4} (?:·|\u00c2\u00b7) .*$/;

/** { day, agent, machine } of a day file's name, or null: anything else in the folder is a person's. */
export function parseDayName(name) {
  const m = NAME_RE.exec(String(name || ''));
  return m ? { day: m[1], agent: m[2], machine: m[3] } : null;
}
/** The file a save belongs to: the local day of its time. `agent`, `machine`: safe segments. */
export const dayName = (savedAt, agent, machine) => `${localDateStamp(new Date(savedAt))}_${agent.replace(/_/g, '-')}_${machine}.md`;

/** `<domain>/state/[<project>/]handoffs/<day file>` → { domain, project: name|null, day, agent, machine } or null. */
export function dayFileOf(p) {
  const s = typeof p === 'string' ? p.split('/') : [];
  if ((s.length !== 4 && s.length !== 5) || s[1] !== 'state' || s[s.length - 2] !== HANDOFFS_DIRNAME || s.some((x) => !x || x === '.' || x === '..')) return null;
  const n = parseDayName(s[s.length - 1]);
  return n ? { domain: s[0], project: s.length === 5 ? s[2] : null, ...n } : null;
}

/** The first line of a new file. */
export function dayTitle(savedAt, label, machine) {
  const d = new Date(savedAt);
  return `# Handoffs of ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ${String(label || 'An agent').replace(/[\r\n]+/g, ' ')} · ${machine}\n`;
}
/** One save as it is appended. It begins with a line end: whatever stood last, its separator begins a line. */
export function daySave(savedAt, doc) {
  const text = String(doc).replace(/^<!-- handoff /gm, '&lt;!-- handoff ');
  return `\n<!-- handoff ${new Date(savedAt).toISOString()} -->\n${text}${text.endsWith('\n') ? '' : '\n'}`;
}

/** The text before the first save, then one block per save: { pre, blocks: [{ at (ms), raw }] }. `raw` holds the separator. */
export function splitDay(text) {
  const all = String(text || '');
  // An editor's mark at the file's start (also as its three bytes, sync-records.js) is no part of the first line.
  const mark = (/^(?:\ufeff|\u00ef\u00bb\u00bf)/.exec(all) || [''])[0];
  const pre = mark ? [mark] : []; const blocks = []; let cur = null;
  for (const raw of all.slice(mark.length).match(/[^\n]*\n|[^\n]+$/g) || []) {
    const m = SEPARATOR_RE.exec(raw.replace(/\n$/, ''));
    if (m) { cur = { at: Date.parse(m[1]), lines: [raw] }; blocks.push(cur); } else (cur ? cur.lines : pre).push(raw);
  }
  return { pre: pre.join(''), blocks: blocks.map((b) => ({ at: b.at, raw: b.lines.join('') })) };
}

/** Every save of a day file, in its order: [{ at (ms), text }]. */
export function savesOfDay(text) {
  const { pre, blocks } = splitDay(text);
  return blocks.map((b) => {
    const lines = b.raw.replace(/\r\n/g, '\n').split('\n').slice(1);
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    // Two processes that made the file in one moment: the title can stand after the first save, and none before it. With a
    // title in its place such a line is the handoff's own.
    if (!pre.trim() && lines.length && TITLE_RE.test(lines[lines.length - 1])) lines.pop();
    return { at: b.at, text: lines.join('\n') + '\n' };
  });
}
/** The same by time: Map<ms, text>. Of two texts of one time (a person's edits) the later in the file. */
export const readDay = (text) => new Map(savesOfDay(text).map((s) => [s.at, s.text]));

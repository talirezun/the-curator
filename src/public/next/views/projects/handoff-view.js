// views/projects/handoff-view.js — ONE HANDOFF, READ BY A PERSON (v4.19.1, F52;
// pictures 14-live-view-drawer-*). One set of parts for the drawer of a task, of the
// latest handoff and of a single save (with or without orchestration):
//
//   what you must do (amber, only when true) · who, where, when and the latest report
//   · Where it stands · What comes next · What to watch for · the handoff's other parts
//   · Its way so far · the whole handoff, word for word
//
// THE TEXT IS SORTED, NEVER REWRITTEN. The parts are the store's own headings
// (src/brain/working-state.js STATE_SECTIONS); a heading this file does not know keeps
// its own name and its own card. What only an agent needs (the documents it read with
// their hashes, the checks to repeat with their raw times, the Tasks section that
// repeats the state) is one fold, and the whole text is one press away, so nothing is lost.
//
// DOM-FREE. `md(text)` is the caller's Markdown (escape-first) and the only HTML that
// comes from a handoff; every other word is escaped by the kit.

import { drawerCard, drawerNote } from '../../shared/drawer.js';
import { codeWords, monoTile } from '../../shared/handoff.js';
import { linkButton } from '../../shared/button.js';
import { row } from '../../shared/row.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';

export const WHOLE_LABEL = 'The whole handoff, word for word';
export const PARTS_LABEL = 'Back to its parts';
/** A part longer than this is cut at a sentence or a paragraph; the rest is one press away. */
export const LONG_PART = 900;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const keyOf = (h) => String(h || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** heading → the part it is: its place, its name for a person, its icon. `agents`: only an agent needs it. */
const KNOWN = [
  { re: /^where things stand$/, id: 'stands', title: 'Where it stands', icon: 'page' },
  { re: /^next steps$/, id: 'next', title: 'What comes next', icon: 'handoff' },
  { re: /^traps( and dead ends)?$/, id: 'watch', title: 'What to watch for', icon: 'info' },
  { re: /^open questions?$/, id: 'questions', title: 'Open questions', icon: 'choice' },
  { re: /^firm decisions\b/, id: 'decisions', title: 'Decided', icon: 'lock' },
  { re: /^observations\b/, id: 'seen', title: 'Checked', icon: 'search' },
  { re: /^tasks$/, id: 'tasks', agents: true },
  { re: /^foundations read$/, id: 'read', agents: true },
];

/** The parts of a handoff's body, in its own order: [{ heading, body, id, title, icon, agents }]. A heading inside a code fence is text. */
export function handoffSections(markdown) {
  const out = []; let cur = { heading: '', body: '' }; let fence = '';
  for (const line of String(markdown || '').split('\n')) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = ''; }
    const h = !fence && !f ? /^##\s+(.+?)\s*$/.exec(line) : null;
    if (h) { out.push(cur); cur = { heading: h[1], body: '' }; } else cur.body += line + '\n';
  }
  out.push(cur);
  return out.filter((p) => p.heading || p.body.trim()).map((p) => {
    const k = p.heading ? KNOWN.find((x) => x.re.test(keyOf(p.heading))) : null;
    return { heading: p.heading, body: p.body.trim(), id: k ? k.id : '', title: k && k.title ? k.title : p.heading, icon: k && k.icon ? k.icon : 'page', agents: !!(k && k.agents) };
  });
}

/** An observation as a person reads it: the statement alone (its raw time and its recheck command are an agent's). */
export function plainObservations(body) {
  return String(body || '').split('\n').map((l) => l.replace(/ — observed \S+( — recheck: `[^`]*`)?\s*$/, '')).join('\n');
}

/** A long part: [what is shown, the rest]. Cut only between paragraphs, else after a sentence outside code marks. */
export function cutLong(body, max = LONG_PART) {
  const s = String(body || '');
  if (s.length <= max * 1.25 || /^\s*(`{3,}|~{3,})/m.test(s)) return [s, ''];
  const p = s.lastIndexOf('\n\n', max);
  if (p > max / 3) return [s.slice(0, p), s.slice(p + 2)];
  if (/\n/.test(s.trim())) {                       // a list or lines: between two lines
    const n = s.lastIndexOf('\n', max);
    if (n > max / 3 && /^\s*([-*+]|\d+[.)])\s/.test(s.slice(n + 1))) return [s.slice(0, n), s.slice(n + 1)];
  }
  const re = /[.!?]\s+(?=\S)/g; let m; let at = -1;
  while ((m = re.exec(s)) && m.index < max) if ((s.slice(0, m.index).match(/`/g) || []).length % 2 === 0) at = m.index + 1;
  return at > max / 3 ? [s.slice(0, at), s.slice(at).trim()] : [s, ''];
}

const prose = (html) => '<div class="kit-drawer-prose">' + html + '</div>';
function cutBody(body, md, key) {
  const [a, rest] = cutLong(body);
  return prose(md(a)) + (rest ? renderFoldRows(renderFoldRow({ key: 'prj-part-' + key, label: 'Show the rest', bodyHtml: prose(md(rest)) })) : '');
}

/** The cards of a handoff's text, and the fold "For agents". */
export function textCards(text, { md, forAgents, uncut } = {}) {
  const partBody = uncut === true ? (body) => prose(md(body)) : cutBody;   // `uncut`: the day view has the room for the whole text
  const list = handoffSections(text);
  const out = [];
  // Where it stands, next, watch for, questions, decided, then its own other parts, in that order.
  const order = ['stands', 'next', 'watch', 'questions', 'decisions'];
  const seen = list.filter((p) => p.id === 'seen').map((p) => plainObservations(p.body)).join('\n').trim();
  const lead = list.find((p) => !p.heading);
  const of = (id) => list.filter((p) => p.id === id);
  if (lead) out.push(drawerCard({ title: 'Where it stands', icon: 'page', bodyHtml: partBody(lead.body, md, 'lead') }));
  for (const id of order) {
    of(id).forEach((p, i) => { if (p.body) out.push(drawerCard({ title: p.title, icon: p.icon, bodyHtml: partBody(p.body, md, id + (i || '')) + (id === 'stands' && i === 0 && seen ? prose(md(seen)) : '') })); });
  }
  if (seen && !of('stands').length) out.push(drawerCard({ title: 'Checked', icon: 'search', bodyHtml: prose(md(seen)) }));
  list.filter((p) => p.heading && !p.id).forEach((p, i) => out.push(drawerCard({ title: p.title, icon: 'page', bodyHtml: partBody(p.body || '—', md, 'own' + i) })));
  const agents = list.filter((p) => p.agents || p.id === 'seen');
  if (agents.length || str(forAgents)) {
    out.push(renderFoldRows(renderFoldRow({ key: 'prj-for-agents', label: 'For agents', meta: agents.map((p) => p.heading).concat(str(forAgents) ? ['where its state comes from'] : []).join(' · '),
      bodyHtml: (str(forAgents) ? drawerNote(forAgents) : '') + agents.map((p) => prose(md('## ' + p.heading + '\n' + p.body))).join('') })));
  }
  return out.join('');
}

/**
 * THE DRAWER'S BODY.
 *   d = { need: {title, icon, say, sub}?, who, mono, where, when, say?, facts: [{icon, title, sub?}],
 *         text?, waiting?, error?, md, forAgents?, whole?,
 *         trail: [{ key, mono, title, when }], trailName?, note?, extraHtml?, endHtml? }
 */
export function handoffBody(d) {
  const md = typeof d.md === 'function' ? d.md : (t) => '<p>' + codeWords(t) + '</p>';
  const text = str(d.text);
  if (d.whole === true && text) {
    return '<p class="kit-drawer-end">' + linkButton({ label: PARTS_LABEL, attrs: { id: 'prj-handoff-parts', 'data-prj-act': 'handoff-whole' } }) + '</p>'
      + drawerCard({ brain: 'agents', mono: d.mono, title: d.who || 'An agent', rest: [d.where, d.when].filter(str).join(' · '), bodyHtml: prose(md(text)) });
  }
  const out = [];
  if (d.need) out.push(drawerCard({ need: true, title: d.need.title, icon: d.need.icon, bodyHtml: '<p class="kit-drawer-say">' + codeWords(d.need.say) + '</p>' + (str(d.need.sub) ? '<p>' + codeWords(d.need.sub) + '</p>' : '') }));
  if (str(d.who)) out.push(drawerCard({ brain: 'agents', mono: d.mono, title: d.who, rest: [d.where, d.when].filter(str).join(' · '), bodyHtml: str(d.say) ? '<p class="kit-drawer-say">' + codeWords(d.say) + '</p>' : '', rows: d.facts || [] }));
  if (d.extraHtml) out.push(d.extraHtml);
  if (text) out.push(textCards(text, { md, forAgents: d.forAgents }));
  else if (str(d.forAgents)) out.push(textCards('', { md, forAgents: d.forAgents }));
  if (d.waiting) out.push('<p class="prj-wait" aria-busy="true">Reading the handoff…</p>');
  if (str(d.note)) out.push(drawerNote(d.note));
  const trail = Array.isArray(d.trail) ? d.trail : [];
  if (trail.length) {
    out.push(drawerCard({ title: d.trailName || 'Its way so far', icon: 'clock', bodyHtml: '<ul class="kit-drawer-trail">' + trail.map((t) => '<li>' + monoTile(t.mono) + row({ id: 'older:' + t.key, title: t.title, meta: t.when, metaEnd: true, opens: true }) + '</li>').join('') + '</ul>' }));
  }
  if (d.endHtml) out.push(d.endHtml);
  if (text) out.push('<p class="kit-drawer-end">' + linkButton({ label: WHOLE_LABEL, attrs: { id: 'prj-handoff-whole', 'data-prj-act': 'handoff-whole' } }) + '</p>');
  return out.join('');
}

const IN_PLAN = { todo: ['off', 'Set back to to do in the plan'], 'in-progress': ['state', 'Set to in progress in the plan'], 'in-review': ['waiting', 'Set to in review in the plan'], merged: ['ready', 'Set to merged in the plan'], blocked: ['needs-you', 'Set to blocked in the plan'], canceled: ['off', 'Canceled in the plan'], done: ['ready', 'Set to done in the plan'] };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * WHAT A SAVE OF THE PLAN DID TO A TASK (`change` of GET …/saves), in plain words, the most important
 * first: the end of the task, who has it, who reviews it, another state, its pull request, its title.
 *   nameOf(ref) → the name of an agent or a person; "you" for this person
 * → { kind, title, also: [words] }, or null when the history does not know
 */
export function planWords(change, nameOf = (x) => x) {
  const c = change && typeof change === 'object' ? change : null;
  if (!c) return null;
  const given = c.by ? 'given to ' + nameOf(c.by) : '';
  const asked = c.review ? (nameOf(c.review) === 'you' ? 'You are' : cap(nameOf(c.review)) + ' is') + ' asked to review it' : '';
  const pull = c.pr ? (/^#?\d+$/.test(String(c.pr)) ? 'Pull request #' + String(c.pr).replace('#', '') : 'A pull request') + ' noted in the plan' : '';
  const state = IN_PLAN[c.state] || null;
  if (c.new) return { kind: 'off', title: 'Planned' + (given ? ', ' + given : ''), also: [c.state !== 'todo' && state ? state[1] : '', asked, pull].filter(Boolean) };
  const end = c.state === 'merged' || c.state === 'canceled';
  const all = [end ? state : null, 'by' in c ? ['off', given ? cap(given) : 'Given to nobody for now'] : null, 'review' in c ? ['waiting', asked || 'Nobody is asked to review it any more'] : null,
    state && !end ? state : null, 'pr' in c ? ['off', pull || 'Pull request taken out of the plan'] : null, c.title ? ['off', 'New title in the plan'] : null].filter(Boolean);
  return all.length ? { kind: all[0][0], title: all[0][1], also: all.slice(1).map((x) => x[1]) } : null;
}

/**
 * THE WAY OF ONE TASK, from the saves the page already has (GET …/saves: a save names the
 * tasks it reports, a save of the plan the tasks it changed). Newest first.
 *   o = { nameOf (planWords), skipAt (the save shown above), key(save) → press key, mono(save), when(save) }
 * → { trail: [{key, mono, title, when}], startedAt: ISO|null }
 * Started = the first report of the agent that has it now, since it was last given back.
 */
export function taskTrail(saves, t, o = {}) {
  const id = t && t.id;
  const mine = (Array.isArray(saves) ? saves : []).filter((s) => s && Array.isArray(s.tasks) && s.tasks.some((x) => x && x.id === id)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  let startedAt = null;
  for (const s of mine) {
    if (s.kind === 'spec' || s.stream + '/' + s.machine !== t.byAgent) continue;
    const st = s.tasks.find((x) => x.id === id).state;
    if (st === 'released') break;
    startedAt = s.at;
  }
  const inPlan = (s) => { const w = planWords((s.tasks.find((x) => x && x.id === id) || {}).change, o.nameOf); const n = Number.isInteger(s.version) ? 'plan ' + s.version : 'the plan'; return w ? w.title + ' · ' + n : 'Changed in ' + n; };
  const trail = mine.filter((s) => s.at !== o.skipAt).map((s) => ({ key: o.key(s), mono: o.mono(s), when: o.when(s),
    title: s.kind === 'spec' ? inPlan(s) : (s.tasks.find((x) => x.id === id).state === 'released' ? 'Given back: ' : s.tasks.find((x) => x.id === id).state === 'done' ? 'Finished: ' : '') + (str(s.headline) || 'A save without a headline') }));
  return { trail, startedAt };
}

// views/projects/team.js — A PROJECT SEVERAL PEOPLE WORK ON (v4.19.0, contract
// v4190 §1.3, §2.2, §7, Amendment O1; pictures 05, 06, 07a to 07c, 08c).
//
// DOM-FREE and PURE: the model and the markup of what a Team project adds to
// the Tasks tab, from the route's `team` (GET /api/memory/:d/:p/tasks, build/
// R-API.md §1 and §2). Without `team` nothing here runs, and the tab is as it was.
//
// ── ANOTHER PERSON'S TEXT ──────────────────────────────────────────────────
// A title, note, goal, report or handoff from the team is drawn AS TEXT
// (escaped, its line breaks kept; a handoff's body through shared/markdown.js by
// the caller), says whose it is, and is never joined into a sentence of ours
// except as a quotation. The accept drawer shows title, note and goal exactly
// as the route sent them: the hash of exactly those bytes goes back with the
// press (`data-offer-text`, read from what is drawn, team-wire.js).
//
// "Waiting for GitHub to confirm" is a fact beside the times, never a need.

import { button } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { notice } from '../../shared/notice.js';
import { markerShape } from '../../shared/status.js';
import { drawerGroup, drawerNote, drawerSection } from '../../shared/drawer.js';
import { wordDiff } from '../../shared/diff.js';
import { arrivals } from '../../shared/arrivals.js';
import { fmtAge } from '../../shared/format.js';
import { TEAM_TASKS, TEAM_PAGE, TEAM_SEAT, TEAM_WRONG_PERSON, TEAM_NO_ACCESS, WAITS_TO_ACCEPT, WAITS_FOR, REFUSAL_WORDS, personLabel, cleanName } from '../../shared/words.js';
import { optionButton } from '../setup/page.js';
import { projectTarget } from './doors.js';
import { TASK_STATES } from './tasks.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const half = (name) => { const s = str(name); const i = s.indexOf(' · '); return i === -1 ? s : s.slice(0, i); };
const HASH = /^[0-9a-f]{64}$/;

/** Still taking part: whoever left or was removed is named by nothing but their old tasks. */
const inProject = (p) => p && (p.state === 'joined' || p.state === 'newer' || p.state === 'waiting');

/** An offer's key on the page: one person may be asked to build one task and review another. */
export const offerKey = (a) => a.kind + ':' + a.task;

/** This person's own agents that may take a task, the one in use first. Never another person's. */
export function ownAgents(resp) {
  const rank = (a) => (a.presence === 'in-use-now' ? 0 : 1);
  return arr(resp && resp.orchestration && resp.orchestration.agents)
    .filter((a) => a && str(a.agent).includes('/') && a.role !== 'excluded')
    .sort((a, b) => rank(a) - rank(b) || (Date.parse(b.lastSaved || '') || 0) - (Date.parse(a.lastSaved || '') || 0));
}

/**
 * Everything the tab says about the team, or null without one.
 *   { label(name), sentence, asOf, waiting, offers, asked: Map, needs, notices }
 */
export function teamModel(resp, o = {}) {
  const T = resp && resp.team && typeof resp.team === 'object' ? resp.team : null;
  if (!T) return null;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const all = arr(T.people).filter((p) => p && str(p.name));
  const names = all.map((p) => p.name);
  const label = (name) => personLabel(name, names);
  const others = all.filter((p) => !p.here && inProject(p));
  const known = others.filter((p) => p.confirmation !== 'never');

  // Who plans (the header's one sentence).
  const pl = T.planner && T.planner.gone !== true ? T.planner : null;
  const orch = resp.orchestration && resp.orchestration.orchestrator;
  let sentence = TEAM_PAGE.nobodyPlans;
  if (pl && pl.here) {
    const agent = half(orch && orch.name) || str(pl.agent) || 'agent';
    sentence = known.length ? TEAM_TASKS.plansMine(agent, known.map((p) => label(p.name))) : TEAM_PAGE.nobodyYet(agent);
  } else if (pl) {
    sentence = TEAM_TASKS.plansTheirs(label(pl.name), str(pl.agent) || 'agent', known.filter((p) => p.person !== pl.person).map((p) => label(p.name)));
  }

  // "As of their last update: Ben 14 min ago · Cara 3 days ago", once, from the one answer every screen asks.
  const a = arrivals({ people: others.concat(arr(T.unconfirmed)), now }).others;
  const timed = a.filter((x) => x.changeAt !== null);
  const asOf = timed.length ? TEAM_TASKS.asOfLine(timed.map((x) => ({ label: label(x.name), age: x.age }))) : '';
  const slow = a.filter((x) => x.waiting);
  const waiting = slow.length ? TEAM_PAGE.waitingLine(slow.map((x) => (x.changeAt === null ? x.name : label(x.name)))) : '';

  const askedList = arr(T.asked).filter((x) => x && str(x.task) && HASH.test(String(x.text || '')));
  const asked = new Map(askedList.map((x) => [offerKey(x), x]));
  const offers = askedList.filter((x) => x.state === 'waiting');
  const asker = (x) => (x.from && str(x.from.name)) || str(T.owner) || 'Someone';

  // ── Needs you: what only this person can do. The words are the ones Home shows (needs-summary.js teamNeedsRows).
  const needs = offers.map((x) => ({
    id: x.task, dom: x.task + (x.kind === 'review' ? '-review' : ''), kind: 'offer', icon: 'choice', lead: true,
    reason: (x.kind === 'review' ? TEAM_TASKS.reviewAsked : TEAM_TASKS.askedTitle)(asker(x), x.task, x.title),
    detail: x.again ? TEAM_PAGE.askedAgain : TEAM_TASKS.askedDetail(x.from ? fmtAge(x.from.asOf, now) : null),
    fix: { label: TEAM_TASKS.readTask, act: 'team-offer', attrs: { 'data-offer': offerKey(x) } },
  }));
  const po = T.plannerOffer;
  if (po && po.toYou === true && po.declined !== true && Number.isInteger(po.number)) {
    needs.push({ id: 'plan', dom: 'team-plan', kind: 'plan', icon: 'choice', lead: true, reason: TEAM_PAGE.planAsked(T.owner),
      detail: pl ? TEAM_PAGE.planLine(label(pl.name)) : '', fix: { label: 'Answer…', act: 'team-plan', attrs: {} } });
  }
  for (const h of arr(T.held)) {
    if (!h || !str(h.id)) continue;
    needs.push({ id: 'held:' + h.id, dom: 'team-held-' + h.id, kind: 'held', icon: 'lock',
      reason: TEAM_WRONG_PERSON.title(h.by || 'Another account', h.name), detail: TEAM_WRONG_PERSON.detail(fmtAge(h.at, now), label(h.name)),
      fix: { label: TEAM_WRONG_PERSON.see, act: 'team-held', attrs: { 'data-held': h.id } } });
  }
  const c = T.connection || {};
  const noToken = c.reason === 'team-no-connection';
  if (c.state === 'stopped' && !(noToken && c.apart)) {
    const t = { ...projectTarget(o.domain, o.project), flow: 'team', step: 1, args: { domain: o.domain, project: o.project } };
    needs.push({ id: 'team-stopped', dom: 'team-stopped', kind: 'stopped', icon: 'team', reason: noToken ? TEAM_SEAT.needs(o.project) : TEAM_PAGE.stopped, detail: noToken ? '' : str(c.message),
      fix: { label: 'Fix in Setup', act: '', attrs: { 'data-setup-door': JSON.stringify(t) } } });
  }

  // ── Things to know, quiet. A sentence that names a person is built here, from its code.
  const notices = [];
  // What is shown here is what Backup brought; said once, quietly.
  if (noToken && c.apart) notices.push({ tone: 'info', title: TEAM_SEAT.apartLine(o.project) });
  if (c.reason === 'team-not-yet') notices.push({ tone: 'info', title: str(c.message) });
  if (c.waitingLong === true) notices.push({ tone: 'info', title: TEAM_PAGE.longWaitTitle, line: TEAM_PAGE.longWaitLine, actions: [{ label: TEAM_NO_ACCESS.tryAgain, attrs: { 'data-prj-act': 'team-check' } }] });
  for (const n of arr(T.noticeItems)) if (n && str(n.text)) notices.push({ tone: 'info', title: n.text });

  return { label, sentence, asOf, waiting, asked, offers, needs, notices, owner: str(T.owner), you: str(T.you), agents: ownAgents(resp),
    planner: pl, plannerOffer: po || null, moved: new Map(arr(T.moved).map((m) => [m.task, m])), people: all, now };
}

/**
 * Who has a task, in the line under its title (picture 05): person · agent
 * harness · computer; your own agents without a person; "waits for Cara Lund to
 * accept" while nobody has it. → { who, initials, agentId }
 */
export function whoLine(tm, t) {
  if (t.offeredTo) return { who: WAITS_TO_ACCEPT(t.offeredTo.here ? 'you' : t.offeredTo.name), initials: t.offeredTo.name };
  if (t.declinedBy) return { who: t.declinedBy.here ? TEAM_PAGE.youDeclined : TEAM_PAGE.declinedBy(t.declinedBy.name), initials: t.declinedBy.name };
  if (str(t.givenBackBy) && t.state === 'todo') return { who: t.person && t.person.here ? TEAM_PAGE.youGaveBack : TEAM_PAGE.gaveBack(half(t.givenBackBy)), initials: t.givenBackBy };
  const from = t.teamReport && t.teamReport.from;
  const ref = /^u\d+:([a-z0-9._-]+)@/.exec(str(t.byAgent));
  if (t.person && !t.person.here && !ref && from && str(from.agent)) {
    const p = tm.people.find((x) => x.person === t.person.person);
    const a = p && arr(p.agents).find((x) => x.label === from.agent);
    return { who: TEAM_TASKS.line(t.person.name, from.agent, from.computer), agentId: a ? a.id : null, initials: from.agent };
  }
  return { who: str(t.by), agentId: ref ? ref[1] : null, initials: t.person && !t.person.here ? t.person.name : '' };
}

/** "review: Ben Ito" · "review: your Codex" · '' */
export function reviewLine(t) {
  if (!str(t.review)) return '';
  const p = t.reviewPerson;
  if (p && !p.here) return TEAM_TASKS.reviewPerson(p.name);
  if (p && p.here) return t.reviewAnswer === 'waiting' ? TEAM_TASKS.reviewPerson('you') : TEAM_TASKS.reviewYours(half(t.review));
  return TEAM_TASKS.reviewPerson(t.review);
}

/** What else a task's line says in a Team project: who it waits for, where it went. */
export function teamExtras(tm, t) {
  const out = [];
  if (str(t.waitsFor) && !t.needsYou && cleanName(t.waitsFor) !== cleanName(tm.you)) out.push(WAITS_FOR(t.waitsFor));
  const m = tm.moved.get(t.id);
  if (m) out.push(TEAM_PAGE.movedTo(m.to, fmtAge(m.since, tm.now)));
  return out;
}

/** The one line of other people's times, under the state bar (picture 05). */
export function teamLineHtml(tm) {
  const parts = [];
  if (tm.asOf) parts.push('<span class="prj-team-line">' + icon('team', { size: 13 }) + '<span>' + esc(tm.asOf) + '</span></span>');
  if (tm.waiting) parts.push('<span class="prj-team-line" data-team-waiting="1">' + markerShape('waiting', 12) + '<span>' + esc(tm.waiting) + '</span></span>');
  return parts.length ? '<p class="prj-tasks-meta">' + parts.join('') + '</p>' : '';
}

/** The quiet notices of a Team project. */
export function teamNoticesHtml(tm) { return tm.notices.map((n) => notice(n)).join(''); }

// ═══════════════════════════════════════════════════════════════════════════
// THE TEXT A PERSON READS BEFORE ACCEPTING
// ═══════════════════════════════════════════════════════════════════════════

/** At most this much text is one "seen" piece: a long text is seen piece by piece, never by its first lines. */
const PIECE = 360;

/**
 * Another person's text exactly as it came: escaped, every line break and space
 * kept (`white-space: pre-wrap`), no Markdown (it would hide a link's target or
 * a comment that the agent gets). Every piece carries `data-seen`: the gate
 * opens only after each was on screen.
 */
export function exactText(text) {
  const s = String(text == null ? '' : text);
  const out = [];
  for (const line of s.split('\n')) {
    const bits = [];
    const chars = Array.from(line);
    for (let i = 0; i < Math.max(1, chars.length); i += PIECE) bits.push('<span' + (line.trim() ? ' data-seen="1"' : '') + '>' + esc(chars.slice(i, i + PIECE).join('')) + '</span>');
    out.push('<p>' + (line ? bits.join('') : '<br>') + '</p>');
  }
  return out.join('');
}

/** S-API §7: what was cleaned out of this text, in one plain sentence; '' when nothing was. */
export function removedSentence(removed) {
  const r = arr(removed);
  const h = r.includes('hidden-characters'); const g = r.includes('long-gaps');
  return h && g ? TEAM_PAGE.removedBoth : h ? TEAM_PAGE.removedHidden : g ? TEAM_PAGE.removedGaps : '';
}

const infoLine = (t, extra = '') => '<p class="prj-drawer-fact" data-never-pro' + extra + '>' + icon('info', { size: 14 }) + '<span>' + esc(t) + '</span></p>';

/** The quotation: the note, the goal, whose words and as of when. The offer's hash sits on the very block that shows the text. */
export function quoteHtml(tm, x) {
  const by = x.from
    ? TEAM_TASKS.writtenBy(tm.label(x.from.name), x.from.agent || 'agent', fmtAge(x.from.asOf, tm.now))
    : 'Written by your agent' + (tm.planner && str(tm.planner.agent) ? ' ' + tm.planner.agent : '');
  const gone = removedSentence(x.removed);
  return '<blockquote class="prj-quote" data-offer-text="' + esc(x.text) + '" data-offer-task="' + esc(x.task) + '" data-offer-kind="' + esc(x.kind) + '">'
    + '<div class="prj-quote-text">' + (str(x.note) ? exactText(x.note) : '<p class="prj-sub" data-seen="1">' + esc(TEAM_PAGE.noNote) + '</p>') + '</div>'
    + (str(x.goal) ? '<h3 class="prj-quote-h">' + esc(TEAM_PAGE.goalHead) + '</h3><div class="prj-quote-text">' + exactText(x.goal) + '</div>' : '')
    + '<footer>' + esc(by) + '</footer></blockquote>'
    + (gone ? infoLine(gone, ' data-offer-removed="1" data-seen="1"') : '');
}

/** Which of your agents (Setup's option list, one choice). */
export function agentPickHtml(agents, on, label, now) {
  return '<div class="su-pick" role="radiogroup" aria-label="' + esc(label) + '"><p class="su-ph">' + esc(label) + '</p>' + agents.map((a) => optionButton({
    cls: 'su-opt', radio: true, on: a.agent === on, id: 'prj-team-agent-' + a.agent.replace(/[^A-Za-z0-9_-]/g, '-'), extra: ' data-team-agent="' + esc(a.agent) + '"',
    inner: '<span class="su-radio" aria-hidden="true"></span><b>' + esc(a.name) + '</b><span>' + esc(a.presence === 'in-use-now' ? 'in use now' : a.lastSaved ? 'saved ' + (fmtAge(a.lastSaved, now) || 'earlier') : '') + '</span>',
  })).join('') + '</div>';
}

const noteHtml = (n) => '<div class="prj-team-lead">' + notice(n) + '</div>';
/** A refusal, in the route's words: what happened and the way forward; Pro adds the code. */
export function refusalHtml(words, pro) {
  if (!words) return '';
  return noteHtml({ tone: 'attention', title: (pro && words.pro) || words.simple || 'That did not work, so nothing was changed.', line: words.act || '' });
}
/** The live line a refused press answers in ("Read the text to its end first."). */
const SAY = '<p class="prj-team-say" id="prj-team-say" aria-live="polite"></p>';

/** Accept, closed until the text was seen: focusable, and a press on it answers (team-wire.js). */
const gated = (label, attrs, id) => ({ kind: 'primary', label, id, attrs: { 'aria-disabled': 'true', 'aria-describedby': 'prj-team-say', 'data-team-gated': '1', ...attrs } });

/**
 * THE ACCEPT DRAWER (07b). `st` = the desk's state: { agent, refusal, changed, busy, seenAll }.
 * → drawerContent's input, or null when nothing is asked under that key.
 */
export function offerDrawerParts(tm, key, st = {}, o = {}) {
  // The server's own newest text (a 409 `changed`) until the page has read it too.
  const x = tm && (st.fresh || tm.asked.get(key));
  if (!x) return null;
  const who = (x.from && str(x.from.name)) || tm.owner || 'Someone';
  const label = tm.label(who);
  const on = tm.agents.some((a) => a.agent === st.agent) ? st.agent : (tm.agents[0] || {}).agent || null;
  const back = x.state === 'declined' || x.state === 'given-back';
  const body = [];
  if (st.changed) body.push(noteHtml({ tone: 'attention', title: REFUSAL_WORDS.changed().simple, line: REFUSAL_WORDS.changed().act }));
  else if (st.refusal) body.push(refusalHtml(st.refusal, o.pro));
  else if (x.again) body.push(infoLine(TEAM_PAGE.askedAgain));
  body.push(quoteHtml(tm, x));
  const t = o.task;
  // The pull request of the QUESTION (it is in the hash that Accept sends back): after "the text changed" the task's own row is still the old one.
  const pr = x.pr !== undefined ? x.pr : t && t.pr;
  if (x.kind === 'review' && pr && str(pr.label)) {
    // A link only when the task's row gives one for this very pull request: the server does that on the project's own repository alone.
    const url = t && t.pr && t.pr.label === pr.label && /^https?:\/\//i.test(str(t.pr.url)) ? t.pr.url : '';
    body.push('<div data-seen="1">' + drawerGroup({ label: 'What to review', rows: [{ icon: 'git', title: 'Pull request ' + pr.label, sub: str(t && (t.who || t.by)),
      ...(url ? { action: { label: 'Open ' + pr.label, attrs: { 'data-prj-act': 'task-open-pr', 'data-task': x.task, 'data-href': url } } } : {}) }] }) + '</div>');
  }
  if (tm.agents.length) body.push(agentPickHtml(tm.agents, on, TEAM_TASKS.whichAgent, tm.now), infoLine(x.kind === 'review' ? TEAM_TASKS.reviewExplain(label) : TEAM_TASKS.acceptExplain(label)));
  else body.push(infoLine(TEAM_PAGE.noAgent));
  body.push(SAY);
  const data = { 'data-prj-act': 'team-answer', 'data-offer': key };
  const others = tm.offers.length;
  const end = [];
  if (!back) end.push({ kind: 'secondary', label: TEAM_TASKS.decline, id: 'prj-team-decline', attrs: { ...data, 'data-answer': 'declined' } });
  // Contract §2.2: several at once only after each of them was shown.
  if (!back && st.seenAll === true && others > 1 && tm.agents.length) end.push({ kind: 'secondary', label: TEAM_TASKS.acceptAll(others), id: 'prj-team-accept-all', attrs: { 'data-prj-act': 'team-answer-all', 'data-team-gated': '1', 'aria-disabled': 'true' } });
  if (tm.agents.length) end.push(gated(TEAM_TASKS.accept(x.task), { ...data, 'data-answer': 'accepted' }, 'prj-team-accept'));
  return {
    kicker: 'task', title: x.task + ' ' + x.title, marker: back ? { kind: 'off', word: 'To do' } : { kind: 'needs-you', word: 'Needs you' },
    line: back ? TEAM_PAGE.backWith(label) : x.kind === 'review' ? TEAM_PAGE.reviewHead(who) : TEAM_TASKS.drawerHead(who),
    body: body.join(''), footer: { end }, agent: on, text: x.text,
  };
}

/** A task somebody else offered that is gone by now: said, with nothing to press. */
export function offerGoneParts(key) {
  const w = REFUSAL_WORDS['not-offered']();
  return { kicker: 'task', title: String(key).replace(/^[a-z]+:/, ''), marker: { kind: 'off', word: 'To do' }, line: w.simple, body: drawerNote('Open Tasks to see what is open now.'), footer: { end: [] } };
}

/** The request to plan the tasks (contract §2.1): an offer, answered like a task. */
export function planDrawerParts(tm, st = {}, o = {}) {
  const po = tm && tm.plannerOffer;
  if (!po || po.toYou !== true || po.declined === true) return null;
  const on = tm.agents.some((a) => a.agent === st.agent) ? st.agent : (tm.agents[0] || {}).agent || null;
  const body = [];
  if (st.refusal) body.push(refusalHtml(st.refusal, o.pro));
  // B10: the choice of agent first, then what Accept does ("this agent" points at it). The text is still the one that must be seen.
  body.push(tm.agents.length ? agentPickHtml(tm.agents, on, TEAM_PAGE.planWhich, tm.now) : infoLine(TEAM_PAGE.noAgent));
  body.push('<div data-offer-text="plan:' + esc(po.number) + '">' + infoLine(TEAM_PAGE.planExplain, ' data-seen="1"') + '</div>', SAY);
  const data = { 'data-prj-act': 'team-plan-answer', 'data-plan': String(po.number) };
  return {
    kicker: 'who plans', title: TEAM_PAGE.planAsked(tm.owner), marker: { kind: 'needs-you', word: 'Needs you' }, line: tm.planner ? TEAM_PAGE.planLine(tm.label(tm.planner.name)) : '',
    body: body.join(''), agent: on, text: 'plan:' + po.number,
    footer: { end: [{ kind: 'secondary', label: TEAM_TASKS.decline, id: 'prj-team-decline', attrs: { ...data, 'data-answer': 'declined' } }]
      .concat(tm.agents.length ? [gated(TEAM_PAGE.planAccept, { ...data, 'data-answer': 'accepted' }, 'prj-team-accept')] : []) },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// A CHANGE BY THE WRONG PERSON (08c)
// ═══════════════════════════════════════════════════════════════════════════

/** A JSON value as plain lines, "computer · name: ThinkPad": a person compares words, not brackets. */
function flat(v, at, out) {
  // One entry of a list is named by its task where it has one ("T-009 · state: in-review").
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k !== 'task' || !at.includes(String(x))) flat(x, at.concat(!Array.isArray(v) ? k : x && typeof x.task === 'string' ? x.task : String(Number(k) + 1)), out); }
  else {
    // B3: a decision screen shows words, not codes: "T-009: In review", "T-009, note: …".
    const last = at[at.length - 1];
    const who = at.slice(0, -1).join(' · ');
    if (last === 'state' && at.length > 1 && typeof v === 'string' && Object.prototype.hasOwnProperty.call(TASK_STATES, v)) out.push(who + ': ' + TASK_STATES[v].word);
    else if (last === 'note' && at.length > 1) out.push(who + ', note: ' + String(v));
    else out.push((at.length ? at.join(' · ') + ': ' : '') + String(v));
  }
  return out;
}
/** A file's lines as they are compared: JSON (and one JSON value a line) flattened, anything else line by line. */
export function comparable(path, text) {
  if (text == null) return [];
  const s = String(text);
  try {
    if (/\.json$/.test(path)) return flat(JSON.parse(s), [], []);
    if (/\.jsonl$/.test(path)) return s.split('\n').filter((l) => l.trim()).map((l) => flat(JSON.parse(l), [], []).join(', '));
  } catch { /* not JSON after all: its lines as they are */ }
  return s.split('\n').filter((l) => l.trim());
}
/** Lines only one side has, in order; a repeated line counts as often as it stands. */
export function lineDiff(before, after) {
  const only = (a, b) => { const n = new Map(); for (const l of b) n.set(l, (n.get(l) || 0) + 1); return a.filter((l) => { const c = n.get(l) || 0; if (c) n.set(l, c - 1); return !c; }); };
  return { added: only(after, before).map((text) => ({ text })), missing: only(before, after).map((text) => ({ text })) };
}

/**
 * One file's comparison through shared/diff.js, every line shown (a decision is
 * never made over "and 4 more"). The gutter says whose line it is: the part's
 * own two words there speak of an instruction file, so they are replaced.
 */
export function heldFileHtml(f, own, change) {
  const d = lineDiff(comparable(f.path, f.before), comparable(f.path, f.after));
  const n = d.added.length + d.missing.length;
  const name = f.kind === 'handoff' ? TEAM_PAGE.handoffOf(f.task || '') : TEAM_PAGE.fileOf[f.kind] || f.path;
  const html = n ? wordDiff({ diff: d, max: n, label: name })
    .replaceAll('<span class="kit-diff-who">yours</span>', '<span class="kit-diff-who">' + esc(change) + '</span>')
    .replaceAll('<span class="kit-diff-who">current</span>', '<span class="kit-diff-who">' + esc(own) + '</span>') : '<p class="prj-sub">' + esc(TEAM_PAGE.sameWords) + '</p>';
  return drawerSection({ label: name, body: '<div class="prj-held" data-seen="1">' + html + '</div>' });
}

/** See what changed. `st` = { held: the route's answer | null, refusal, busy }. */
export function heldDrawerParts(tm, id, st = {}, o = {}) {
  const n = tm && tm.needs.find((x) => x.id === 'held:' + id);
  const h = st.held;
  if (!n && !h) return null;
  const body = [];
  if (st.refusal) body.push(refusalHtml(st.refusal, o.pro));
  if (!h && !st.refusal) body.push('<p class="prj-wait" aria-busy="true">Reading the change…</p>');
  const own = h ? TEAM_PAGE.theirOwn(tm.label(h.person)) : '';
  const changer = h && h.pushedBy ? (str(h.pushedBy.name) || str(h.pushedBy.login) || 'Another account') : '';
  if (h) {
    body.push('<div data-offer-text="held:' + esc(h.commit) + '" class="prj-held-all">' + arr(h.files).map((f) => heldFileHtml(f, own, TEAM_PAGE.theChange(tm.label(changer)))).join('') + '</div>');
    if (h.otherProjects === true) body.push(infoLine(TEAM_PAGE.moreProjects));
  }
  body.push(SAY);
  const data = { 'data-prj-act': 'team-held-answer', 'data-held': id, ...(h ? { 'data-commit': h.commit } : {}) };
  return {
    kicker: 'a change', title: n ? n.reason : TEAM_WRONG_PERSON.title(changer, h.person), marker: { kind: 'needs-you', word: 'Needs you' }, line: n ? n.detail : '',
    body: body.join(''), text: h ? 'held:' + h.commit : null,
    // Neither choice is the app's: both are secondary.
    footer: { end: h ? [{ kind: 'secondary', label: TEAM_WRONG_PERSON.use, id: 'prj-team-accept', attrs: { ...data, 'data-answer': 'use', 'data-team-gated': '1', 'aria-disabled': 'true', 'aria-describedby': 'prj-team-say' } },
      { kind: 'secondary', label: TEAM_WRONG_PERSON.keep, id: 'prj-team-decline', attrs: { ...data, 'data-answer': 'keep' } }] : [] },
  };
}

/**
 * What a Team project adds to a task's own drawer: the short handoff its last
 * person wrote for the next one, what they say about it, and "Give it back".
 *   `md(text)` = the caller's Markdown (escape-first).
 */
export function teamTaskExtras(tm, t, md) {
  const out = { body: '', end: [] };
  const h = t.teamHandoff;
  const part = (label, x, text) => drawerSection({ label, body: '<div class="prj-card prj-task-handoff"><div class="prj-save-text">' + (typeof md === 'function' ? md(text) : exactText(text)) + '</div>'
    + '<p class="prj-sub">' + esc(TEAM_TASKS.writtenBy(tm.label(x.from.name), x.from.agent || 'agent', fmtAge(x.saved || x.from.asOf, tm.now))) + '</p></div>' + (removedSentence(x.removed) ? infoLine(removedSentence(x.removed)) : '') });
  if (h && h.from && str(h.text)) out.body += part('Short handoff for the team', h, h.text);
  const r = t.teamReport;
  if (r && r.from && str(r.note)) out.body += part('What they say about it', r, r.note);
  for (const kind of ['build', 'review']) {
    const a = tm.asked.get(kind + ':' + t.id);
    if (a && a.state === 'accepted') out.end.push({ kind: 'secondary', label: TEAM_PAGE.giveBack(t.id), id: 'prj-team-back-' + kind, attrs: { 'data-prj-act': 'team-answer', 'data-offer': offerKey(a), 'data-answer': 'given-back', 'data-text': a.text } });
  }
  return out;
}

/**
 * DELETING A PROJECT THAT IS A LIVE TEAM PROJECT (R-API: 409 `team-live`): Leave
 * or Stop comes first, in Setup. For the one place that asks before a deletion
 * (views/domains.js, package U3).
 *   role 'owner' | 'member'  → { words, label, target }
 */
export function teamBeforeDelete(domain, project, role) {
  const owner = role === 'owner';
  return { words: owner ? TEAM_PAGE.stopFirst : TEAM_PAGE.leaveFirst, label: owner ? TEAM_PAGE.stopButton : TEAM_PAGE.leaveButton,
    target: { ...projectTarget(domain, project), flow: 'team-leave', step: 1, args: { domain, project } } };
}
/** The same as a card's line and its one press (a Setup door). */
export function teamBeforeDeleteHtml(domain, project, role) {
  const d = teamBeforeDelete(domain, project, role);
  return notice({ tone: 'attention', title: 'This project is shared with other people.', line: d.words }) + '<p class="prj-acts">' + button({ kind: 'secondary', size: 'sm', label: d.label, id: 'prj-team-first', attrs: { 'data-setup-door': JSON.stringify(d.target) } }) + '</p>';
}

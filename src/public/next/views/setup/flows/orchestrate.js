// views/setup/flows/orchestrate.js — "ORCHESTRATE THIS PROJECT" (v4.18.0,
// contract §1/§6/§7/§9; pictures 02a–02d, owner-approved 2026-12-14).
//
// Two steps, in Setup's existing Orchestrate section (pages show, Setup does:
// no page button, no drawer). It is reached by the project's own Setup line
// ("Orchestrate this project · Off ›") and by the project's own page in Setup.
//   1 Who plans    one press on an agent (harness · computer, its lab, in use
//                  now / last save), one row per real agent and computer
//                  (shared/agent-rows.js). The merge rule is said ONCE, here, where
//                  the person hands over the role (§9).
//   2 Who builds   the other agents of the project. Ticked at first: those that
//                  saved here in the last 14 days (firstOut); later: as saved. Where another computer's agents get their
//                  tasks from (kept in step, or Back up now). "Orchestrate ‹p›".
//   Done           the outcome + Undo (Setup's undo log, 30 days, this
//                  computer), the ONE next thing — Copy "continue" prompt — and
//                  where to turn it off.
// Already on: who plans and builds, Change who plans, Turn it off (files stay).
//
// Reads GET /api/memory/:d/:p/tasks (and GET /api/sync/lane for the note);
// writes ONLY POST /api/memory/:d/:p/orchestration (compare-and-swap with
// `expect`), which writes project.json's `orchestration` and nothing else.
// v4.26.0: that press sends a ticket and nothing else. The ticket (…/orchestration/ticket)
// is for exactly the choice on screen: asked for when the last button is drawn, and
// again when a tick changed it or the server refused it.
// The app never writes SPEC.md: the orchestrator does, when it is next asked
// to continue.

import { agentSign, nameBeside } from '../../../shared/agent-place.js';
import { icon } from '../../../shared/icons.js';
import { fmtAgeSkew } from '../../../shared/format.js';
import { button } from '../../../shared/button.js';
import { ORCHESTRATE_THIS_PROJECT, PHONE_AND_WEB, whereWords } from '../../../shared/words.js';
import { continuePrompt } from '../../projects/model.js';
import { copyButton } from '../level.js';
import { agentRows, canOrchestrate, namesOf, onComputer, rowOfAgent } from '../../../shared/agent-rows.js';
import { esc, railHtml, mainActs, outcomeHtml, refusalHtml, optionButton, saidLine, undoButton, undoHtml, undoPress } from './common.js';

export const STEPS = Object.freeze(['Who plans', 'Who builds']);
/** §9, said once, where the role is handed over. */
export const MERGE_RULE = 'It merges ordinary pull requests after an agent from another lab reviews them. Anything that touches money, security or your data waits for you.';
/** Why some are not ticked at first, said where the ticks stand. */
export const FIRST_RULE = 'Ticked are the agents that saved here in the last 14 days. Tick an older one if it should build too.';
export const COPY_CONTINUE = 'Copy “continue” prompt';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '-');
const harnessOf = (name) => { const s = str(name); const i = s.indexOf(' · '); return i === -1 ? s : s.slice(0, i); };
const computerOf = (a) => str(a && a.computer) || (str(a && a.name).split(' · ')[1] || '');
const rowLabel = (a) => (!onComputer(a) ? harnessOf(a.name || a.agent) + ' · ' + whereWords(PHONE_AND_WEB) : nameBeside(a.name || a.agent));
function andList(list) {
  const l = list.filter(Boolean);
  return l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
}
const tasksUrl = (d, p) => '/api/memory/' + encodeURIComponent(d) + '/' + encodeURIComponent(p) + '/tasks';
const orchUrl = (d, p) => '/api/memory/' + encodeURIComponent(d) + '/' + encodeURIComponent(p) + '/orchestration';

/** The project's agents from the Tasks answer (on: the roster; off: `agents`). Pure. */
export function agentsOf(data) {
  if (!data || typeof data !== 'object') return [];
  const list = data.on === true && data.orchestration ? arr(data.orchestration.agents) : arr(data.agents);
  return agentRows(list);
}

/** v4.24.1: the save names of agents this project does not use: on no list here, and left out when it is saved. Pure. */
const awayOf = (data) => arr(data && data.notUsed).filter((x) => typeof x === 'string');

/** Is this row left out? Only when every one of its save names is. Pure. */
export const isOut = (out, a) => namesOf(a).every((n) => out.has(n));

/**
 * WHO IS NOT TICKED when a project is orchestrated for the first time (v4.24.0): an agent that has not saved here
 * for 14 days. When that would leave nobody to build, the one that
 * saved last stays ticked. → the save names left out. Pure.
 */
const FRESH_MS = 14 * 24 * 60 * 60 * 1000;
const isFresh = (a, now) => a.presence === 'in-use-now' || now - (Date.parse(a.lastSaved || '') || 0) <= FRESH_MS;
export function firstOut(list, planner, now = Date.now()) {
  const others = list.filter((a) => !namesOf(a).includes(planner));
  const fresh = others.filter((a) => isFresh(a, now));
  const last = others.slice().sort((a, b) => (Date.parse(b.lastSaved || '') || 0) - (Date.parse(a.lastSaved || '') || 0)).slice(0, 1);
  const on = fresh.length ? fresh : last;
  return new Set(others.filter((a) => !on.includes(a)).flatMap(namesOf));
}
/** Who plans was changed before the first save: the first ticks follow, a tick the person set stays. */
function firstTicks(st) {
  const list = agentsOf(st.data);
  st.out = new Set([...firstOut(list, st.planner, st.now), ...awayOf(st.data)]);
  for (const [agent, on] of st.set) { const a = rowOfAgent(list, agent); if (a) for (const n of namesOf(a)) { if (on) st.out.delete(n); else st.out.add(n); } }
}

/** "Anthropic · in use now" / "Google · 14 min ago" — the agent's lab and when it was last at work. Pure. */
export function agentSub(a, now) {
  const when = a.presence === 'in-use-now' ? 'in use now' : str(a.lastSaved) ? fmtAgeSkew(a.lastSaved, now) || '' : '';
  return [str(a.lab), when].filter(Boolean).join(' · ');
}

/** The first choice of who plans: today's orchestrator, else an agent here in use now, else the first here, else the first. Pure. */
export function defaultPlanner(data) {
  const list = agentsOf(data);
  const cur = data && data.on === true && data.orchestration && data.orchestration.orchestrator ? data.orchestration.orchestrator.agent : null;
  if (cur && list.some((a) => a.agent === cur)) return cur;
  const can = list.filter(onComputer);
  const pick = can.find((a) => a.here && a.presence === 'in-use-now') || can.find((a) => a.here) || can[0];
  return pick ? pick.agent : null;
}

/** "Claude Code plans; Codex and OpenCode build; Antigravity checks." `checks`: the server's word for one that only checks. Pure. */
export function rolesSentence(planner, builders) {
  const p = harnessOf(planner && planner.name) || 'One agent';
  const say = (list, one, many) => { const n = [...new Set(list.map((b) => harnessOf(b.name)).filter(Boolean))]; return n.length ? '; ' + andList(n) + (n.length === 1 ? one : many) : ''; };
  return p + ' plans' + say(builders.filter((b) => b.checks !== true), ' builds', ' build') + say(builders.filter((b) => b.checks === true), ' checks', ' check') + '.';
}

/** Where another computer's builders get their tasks from (step 2's note). Pure. */
export function computersNote(builders, laneOn) {
  const pcs = builders.filter((b) => b && b.here === false && onComputer(b));
  const cloud = [...new Set(builders.filter((b) => b && !onComputer(b)).map((b) => harnessOf(b.name)).filter(Boolean))];
  const out = [];
  if (pcs.length) {
    const byPc = new Map();
    for (const b of pcs) { const pc = computerOf(b) || 'another computer'; if (!byPc.has(pc)) byPc.set(pc, []); byPc.get(pc).push(harnessOf(b.name)); }
    const parts = [...byPc].map(([pc, names]) => andList(names) + (names.length === 1 ? ' works' : ' work') + ' on the ' + pc);
    out.push(parts.join('; ') + '. ' + (laneOn ? 'Tasks reach them kept in step, within about 2 minutes, while The Curator is open on both computers.' : 'Tasks reach them through your backup: Back up now on both computers.'));
  }
  if (cloud.length) out.push(andList(cloud) + (cloud.length === 1 ? ' works' : ' work') + ' in the cloud. Tasks reach ' + (cloud.length === 1 ? 'it' : 'them') + ' at the next Back up now.');
  return out.join(' ');
}

/** What the last button would save, for what is on screen now. Pure. */
export function choiceOf(st, act) {
  const d = st.data;
  const version = d && d.on === true && d.orchestration && Number.isInteger(d.orchestration.version) ? d.orchestration.version : d && Number.isInteger(d.version) ? d.version : 0;
  return act === 'go' ? { on: true, orchestrator: st.planner, excluded: [...st.out].filter((x) => x !== st.planner), expect: version } : { on: false, expect: version };
}
/** The ticket for this choice: the one that is there or on its way, else asked for. → the server's answer, or null. */
function ticketFor(st, act) {
  const body = choiceOf(st, act); const key = JSON.stringify(body);
  if (st.ticket && st.ticket.key === key) return st.ticket.answer;
  // One after the other: a later ticket voids the earlier one, so the last choice has to be the last asked for.
  const mine = { key, answer: (st.ticket ? st.ticket.answer : Promise.resolve()).then(() => (st.ticket === mine ? st.api.post(orchUrl(st.domain, st.project) + '/ticket', body) : null)).catch(() => null) };
  st.ticket = mine;
  return mine.answer;
}
/** The last button is drawn: its ticket is fetched. A refusal is not said here, only at the press. */
function drawn(st, act) { if (st.api && !st.busy && (act !== 'go' || st.planner)) ticketFor(st, act); }

/** A refusal of the orchestration route → its words (contract §6: moved, config_unreadable, unknown-agent, readonly; v4.26.0: ticket_*). Pure. */
export function refusalWords(j) {
  const r = String((j && (j.code || j.reason)) || '');
  if (/^ticket_/.test(r) && typeof j.error === 'string') return { simple: j.error };
  if (j && j.words && (j.words.simple || typeof j.words === 'string')) return j.words;
  if (r === 'moved') return { simple: 'This changed on another window or computer a moment ago. Here is how it is now; choose again.' };
  if (r === 'config_unreadable') return { simple: 'This project’s settings file could not be read, so nothing was changed. Open the project’s Setup to see why.' };
  if (r === 'unknown-agent') return { simple: 'That agent is no longer on this project. Choose again.' };
  if (r === 'readonly') return { simple: 'The Curator is read-only here, so nothing was changed.' };
  return { simple: 'That could not be saved just now. Nothing was changed.' };
}

export const flow = {
  id: 'orchestrate',
  title: ORCHESTRATE_THIS_PROJECT,
  steps: STEPS,
  init(t) {
    const a = (t && t.args) || {};
    return { domain: a.domain || '', project: a.project || '', step: 1, data: null, lane: null, planner: null, out: new Set(), set: new Map(),
      busy: false, error: null, done: null, runId: null, undo: null, changing: false, now: Date.now(), api: null, ticket: null };
  },
  async load(st, api) {
    if (!st.domain || !st.project) return;
    st.api = api;
    const [d, lane] = await Promise.all([api.get(tasksUrl(st.domain, st.project)).catch(() => null), api.get('/api/sync/lane').catch(() => null)]);
    st.data = d && typeof d === 'object' && d.ok !== false ? d : { ok: false };
    st.lane = lane && typeof lane === 'object' && lane.ok !== false ? lane : null;
    if (!st.planner) st.planner = defaultPlanner(st.data);
    // As saved (every save name, so nothing that was ticked or left out changes by opening the page); the first time: firstOut.
    if (st.data.on === true && st.data.orchestration) {
      const list = agentsOf(st.data);
      const kept = Array.isArray(st.data.orchestration.excluded) ? st.data.orchestration.excluded : list.filter((a) => a.role === 'excluded').flatMap(namesOf);
      st.out = new Set([...kept.filter((x) => rowOfAgent(list, x)), ...awayOf(st.data)]);
    } else { st.now = Date.now(); firstTicks(st); }
    st.now = Date.now();
    api.render();
  },
  /** The one Back (the crumb's): the press that goes a step back, or null on the first step. */
  back(st, ctx) { return st.done ? null : st.step === 2 && !(ctx && ctx.wide) ? 'prev' : st.changing ? 'cancel-change' : null; },
  html(st, ctx) {
    const p = st.project || 'this project';
    if (!st.data) return '<p class="su-lead" aria-busy="true">Reading who works on ' + esc(p) + '…</p>';
    if (st.data.ok === false) return refusalHtml({ simple: 'Who works on ' + p + ' could not be read just now.' });
    const list = agentsOf(st.data);
    const planner = list.find((a) => a.agent === st.planner) || null;
    const builders = list.filter((a) => a.agent !== st.planner);
    const laneOn = !!(st.lane && st.lane.on === true);
    const err = st.error ? refusalHtml(st.error) : '';
    // ── Done (picture 02d) ──
    if (st.done) {
      const active = builders.filter((b) => !isOut(st.out, b));
      const away = active.filter((b) => b.here === false && onComputer(b)).map(computerOf).filter((x, i, a) => x && a.indexOf(x) === i);
      const cloud = active.filter((b) => !onComputer(b)).map((b) => harnessOf(b.name)).filter((x, i, a) => x && a.indexOf(x) === i);
      const where = planner && planner.here === false ? ' ' + whereWords(computerOf(planner)) : ' on this computer';
      const learn = [away.length ? 'Your ' + andList(away) + ' learns this at the next Back up now on both computers.' : '', cloud.length ? andList(cloud) + ' in the cloud ' + (cloud.length === 1 ? 'learns' : 'learn') + ' this at the next Back up now.' : ''].filter(Boolean).join(' ');
      return (ctx && ctx.wide ? '' : railHtml(ORCHESTRATE_THIS_PROJECT, STEPS, 2, true)) +
        (st.done === 'off'
          ? outcomeHtml('ready', p + ' is no longer orchestrated. The Spec and every handoff stay.') +
            (planner && planner.here === false ? saidLine(!onComputer(planner) ? 'It reaches the cloud at the next Back up now.' : 'It reaches ' + computerOf(planner) + ' at the next Back up now on both computers.') : '')
          : outcomeHtml('ready', p + ' is orchestrated. ' + rolesSentence(planner, active))) +
        undoHtml(st, p) + (undoButton(st) ? '<p class="su-acts">' + undoButton(st) + '</p>' : '') + err +
        (st.done === 'on'
          ? '<p class="su-line" data-never-pro>Next: say “continue” to ' + esc(harnessOf(planner && planner.name) || 'the orchestrator') + esc(where) + '. It writes the first tasks.</p>' +
            '<p class="su-acts su-acts-main">' + copyButton({ id: 'su-orch-continue', label: COPY_CONTINUE, kind: 'primary', attrs: { 'data-su-act': 'copy-continue' } }) + '</p>' +
            // Who plans is in project.json: only Backup carries it, also while the computers are kept in step (lane.js parseLanePath).
            '<p class="su-line" data-never-pro>' + esc((learn ? learn + ' ' : '') + 'To turn it off later, open this same Orchestrate line.') + '</p>'
          : '');
    }
    if (!canOrchestrate(list) && st.data.on !== true) {
      const has = !list.length ? 'no agent yet' : list.length === 1 ? 'one agent yet' : 'only agents in the cloud';
      return '<p class="su-line" data-never-pro>' + esc(p + ' has ' + has + '. Orchestration needs 2 or more agents on the project, one of them on a computer: connect another, then come back.') + '</p>';
    }
    // ── Already on, not changing ──
    if (st.data.on === true && !st.changing) {
      drawn(st, 'off');
      const orch = st.data.orchestration && st.data.orchestration.orchestrator ? list.find((a) => a.agent === st.data.orchestration.orchestrator.agent) || st.data.orchestration.orchestrator : null;
      const bs = list.filter((a) => (!orch || a.agent !== orch.agent) && !isOut(st.out, a));
      return outcomeHtml('ready', p + ' is orchestrated. ' + rolesSentence(orch, bs)) + err +
        '<p class="su-line" data-never-pro>A new agent on this project joins the builders by itself. Turning it off keeps the Spec and every handoff.</p>' +
        '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Change who plans', id: 'su-orch-change', attrs: { 'data-su-act': 'change' } }) +
        button({ kind: 'secondary', size: 'sm', label: st.busy ? 'Turning it off…' : 'Turn it off', id: 'su-orch-off', disabled: st.busy, attrs: { 'data-su-act': 'off' } }) + '</p>';
    }
    // ── Who plans (picture 02b) · who builds (picture 02c): the same two choices in both forms ──
    const cur = st.data.on === true && st.data.orchestration && st.data.orchestration.orchestrator ? st.data.orchestration.orchestrator.agent : null;
    const planners = list.filter((a) => onComputer(a) || (cur && namesOf(a).includes(cur)));
    const whoPlans = '<div class="su-pick" role="radiogroup" aria-label="Who plans"><p class="su-ph">Who plans · pick one</p>' +
        planners.map((a) => optionButton({ cls: 'su-opt', radio: true, on: a.agent === st.planner, id: 'su-orch-p-' + idOf(a.agent), act: 'plan', value: a.agent,
          inner: '<span class="su-radio" aria-hidden="true"></span><b>' + esc(rowLabel(a)) + agentSign(onComputer(a) ? a : { harness: 'phone' }) + '</b><span>' + esc(agentSub(a, st.now)) + '</span>' })).join('') + '</div>' +
        '<p class="su-line" data-never-pro>' + icon('info', { size: 14 }) + ' ' + esc(MERGE_RULE) + '</p>';
    const note = computersNote(builders.filter((b) => !isOut(st.out, b)), laneOn);
    const whoBuilds = '<div class="su-pick" role="group" aria-label="Who builds"><p class="su-ph">Who builds</p>' +
      builders.map((a) => '<label class="su-opt"><input type="checkbox" class="cur-check" id="su-orch-b-' + idOf(a.agent) + '" data-su-act="build" data-su-value="' + esc(a.agent) + '"' + (isOut(st.out, a) ? '' : ' checked') + '>' +
        '<b>' + esc(rowLabel(a)) + agentSign(onComputer(a) ? a : { harness: 'phone' }) + '</b><span>' + esc(agentSub(a, st.now)) + '</span></label>').join('') + '</div>' +
      (st.data.on !== true && builders.some((b) => isOut(st.out, b) && !isFresh(b, st.now)) ? '<p class="su-line" data-never-pro>' + esc(FIRST_RULE) + '</p>' : '') +
      (note ? '<p class="su-line" data-never-pro>' + icon('curator', { size: 14 }) + ' ' + esc(note) + '</p>' : '') +
      '<p class="su-line" data-never-pro>A new agent on this project joins the builders by itself.</p>';
    const go = mainActs({ label: st.busy ? 'Saving…' : 'Orchestrate ' + p, id: 'su-orch-go', disabled: st.busy || !planner, attrs: { 'data-su-act': 'go' } });
    if ((ctx && ctx.wide) || st.step !== 1) drawn(st, 'go');
    // v4.20.0: the wide Setup has room for both, so there is no step between them.
    if (ctx && ctx.wide) return '<div class="su-two"><div>' + whoPlans + '</div><div>' + whoBuilds + '</div></div>' + err + go;
    if (st.step === 1) {
      return railHtml(ORCHESTRATE_THIS_PROJECT, STEPS, 1, false) +
        '<p class="su-lead">One agent plans the tasks and reviews the work. The others build. You stay the one who decides.</p>' + whoPlans + err +
        mainActs({ label: 'Continue', id: 'su-orch-next', disabled: !planner, attrs: { 'data-su-act': 'next' } });
    }
    return railHtml(ORCHESTRATE_THIS_PROJECT, STEPS, 2, false) +
      '<p class="su-lead">' + esc('These agents take tasks from ' + (harnessOf(planner && planner.name) || 'the orchestrator') + '. Untick one to leave it out.') + '</p>' + whoBuilds + err + go;
  },
  async press(act, el, st, api) {
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : '';
    if (await undoPress(act, st, api, { section: 'orchestrate', item: 'orchestrate:' + st.domain + '/' + st.project, flow: 'orchestrate' })) {
      if (act === 'undo-go' && st.undo && st.undo.result && st.undo.result.ok !== false) { st.done = null; st.step = 1; st.data = null; await flow.load(st, api); }
      return;
    }
    const names = (x) => namesOf(rowOfAgent(agentsOf(st.data), x) || { agent: x });
    if (act === 'plan') {
      st.planner = v; st.error = null;
      if (st.data && st.data.on === true) for (const n of names(v)) st.out.delete(n); else firstTicks(st);
      api.render(); return;
    }
    if (act === 'build') { st.set.set(v, !!el.checked); for (const n of names(v)) { if (el.checked) st.out.delete(n); else st.out.add(n); } api.render(); return; }
    if (act === 'next') { if (st.planner) { st.step = 2; st.error = null; api.render(); api.focus('su-title'); } return; }
    if (act === 'prev') { st.step = 1; api.render(); return; }
    if (act === 'change') { st.changing = true; st.step = 1; api.render(); api.focus('su-orch-p-' + idOf(st.planner)); return; }
    if (act === 'cancel-change') { st.changing = false; api.render(); return; }
    if (act === 'copy-continue') { await api.copy(continuePrompt(st.domain, st.project)); return; }
    if (act !== 'go' && act !== 'off') return;
    if (st.busy) return;
    st.busy = true; st.error = null; api.render();
    st.api = api;
    let t = await ticketFor(st, act);
    // What came back when the button was drawn may be over by now (another window saved, the server was away): asked once more.
    if (!t || t.ok !== true) { st.ticket = null; t = await ticketFor(st, act); }
    const j = t && t.ok === true ? await api.post(orchUrl(st.domain, st.project), { ticket: t.ticket }).catch(() => null) : t;
    st.ticket = null; st.busy = false;   // used, or refused: the next drawing asks for a new one
    if (!j || j.ok !== true) {
      st.error = refusalWords(j);
      if (j && (j.code === 'moved' || j.reason === 'moved')) { st.data = null; await flow.load(st, api); }
      api.render();
      return;
    }
    st.runId = typeof j.runId === 'string' && j.runId ? j.runId : null;
    st.done = act === 'go' ? 'on' : 'off';
    st.changing = false;
    api.changed({ section: 'orchestrate', item: 'orchestrate:' + st.domain + '/' + st.project, flow: 'orchestrate' });
    api.render();
    api.focus('su-orch-continue') || api.focus('su-title');
  },
};

// views/setup/flows/orchestrate-start.js: ORCHESTRATE BEGINS WITH THE SITUATION (v4.24.0, the owner's decision 12).
//
// Three small pictures, one press: several agents on one computer · several computers · a team. Then only the steps that
// case needs:
//   one computer        who plans, who builds, among the agents of THIS computer
//   several computers   first that the computers exchange their work (said only while they do not), then the same two steps
//                       with every computer's agents
//   a team              Setup's own "Work with other people"
// The two steps, the save, the refusals, Done, Undo and "already on" are flows/orchestrate.js, unchanged; a project that
// is orchestrated opens there at once, so no plan and no choice of before is asked again.

import { flow as base, agentsOf } from './orchestrate.js';
import { canOrchestrate, onComputer } from '../../../shared/agent-rows.js';
import { PHONE_AND_WEB } from '../../../shared/words.js';
import { button } from '../../../shared/button.js';
import { esc, optionButton } from './common.js';

const pc = (x, y, w = 38) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="26" rx="4" class="os-pc"/><path d="M' + (x + w / 2 - 8) + ' ' + (y + 31) + 'h16" class="os-line"/>';
const dot = (x, y, plans) => '<circle cx="' + x + '" cy="' + y + '" r="4.5" class="' + (plans ? 'os-plans' : 'os-builds') + '"/>';
const head = (x) => '<circle cx="' + x + '" cy="15" r="6" class="os-pc"/><path d="M' + (x - 11) + ' 34c0-7 5-11 11-11s11 4 11 11" class="os-pc"/>';
const svg = (inner) => '<svg class="os-pic" viewBox="0 0 120 52" width="120" height="52" aria-hidden="true" focusable="false">' + inner + '</svg>';
export const PICTURES = Object.freeze({
  one: svg(pc(8, 10, 64) + '<path d="M27 23h26" class="os-line"/>' + dot(24, 23, true) + dot(40, 23) + dot(56, 23)),
  computers: svg(pc(8, 10) + pc(74, 10) + '<path d="M27 23h66" class="os-line"/>' + dot(27, 23, true) + dot(93, 23)),
  team: svg(head(26) + head(94) + '<path d="M26 44h68" class="os-line"/>' + dot(26, 44, true) + dot(94, 44)),
});
export const SITUATIONS = Object.freeze([
  { id: 'one', title: 'Several agents on this computer' },
  { id: 'computers', title: 'Several computers' },
  { id: 'team', title: 'A team' },
]);

const names = (l) => (l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
/** What is true for this project now, one line per situation. Facts only. Pure. */
export function situationFacts(data) {
  const all = agentsOf(data);
  const here = all.filter((a) => a.here !== false);
  const cloud = all.filter((a) => !onComputer(a));
  const pcs = [...new Set(all.filter((a) => a.here === false && onComputer(a)).map((a) => a.computer || String(a.name || '').split(' · ')[1] || '').filter((x) => x && x !== PHONE_AND_WEB))];
  const n = (k) => k + (k === 1 ? ' agent' : ' agents');
  return {
    one: { ok: canOrchestrate(here.concat(cloud)), line: here.length > 1 ? n(here.length) + ' of yours worked on it here' : here.length && cloud.length ? '1 agent here and ' + n(cloud.length) + ' in the cloud' : (here.length ? 'Only one agent' : 'No agent') + ' worked on it here so far' },
    computers: { ok: all.length > 1 && pcs.length > 0, line: pcs.length ? 'It was also worked on at ' + names(pcs.slice(0, 2)) + (pcs.length > 2 ? ' and ' + (pcs.length - 2) + ' more' : '') : 'No other computer has worked on it yet' },
    team: { ok: true, line: 'Other people with agents of their own' },
  };
}

const door = (label, target, id, kind = 'secondary') => button({ kind, size: 'sm', label, id, attrs: { 'data-setup-door': JSON.stringify(target) } });
const isOn = (st) => !!(st.data && st.data.on === true);
/** Do the computers exchange their work? null: could not be read. */
const inStep = (st) => (st.lane ? (st.lane.on === true ? 'lane' : 'backup') : null);

export const flow = {
  ...base,
  init(t) { return { ...base.init(t), situation: null, all: null }; },
  async load(st, api) {
    await base.load(st, { ...api, render: () => {} });
    st.all = st.data; flow.narrow(st);
    api.render();
  },
  /** One computer: the agents of the others are not asked about; the save leaves them out. */
  narrow(st) {
    if (isOn(st) || !st.all || !Array.isArray(st.all.agents)) return;
    st.data = st.situation === 'one' ? { ...st.all, agents: st.all.agents.filter((a) => a.here !== false || !onComputer(a)) } : st.all;
  },
  back(st, ctx) { return base.back(st, ctx) || (!st.done && !isOn(st) && st.situation ? 'situation' : null); },
  html(st, ctx) {
    if (!st.data || st.data.ok === false || isOn(st) || st.done) return base.html(st, ctx);
    const f = situationFacts(st.all);
    if (!st.situation) {
      return '<p class="su-lead">One agent plans, the others build. Where do yours work?</p><div class="os-pick">' + SITUATIONS.map((s) => optionButton({ cls: 'su-opt os-opt', id: 'su-orch-s-' + s.id, act: 'situation', value: s.id,
        inner: PICTURES[s.id] + '<b>' + esc(s.title) + '</b><span>' + esc(f[s.id].line) + '</span>' })).join('') + '</div>';
    }
    if (st.situation === 'one' && !f.one.ok) {
      return '<p class="su-line" data-never-pro>' + esc(f.one.line) + '. For one agent to plan and another to build, a second one is needed.</p><p class="su-acts">' + door('Connect another agent', { section: 'connect' }, 'su-orch-connect', 'primary') + '</p>';
    }
    if (st.situation === 'computers' && !f.computers.ok) {
      return '<p class="su-line" data-never-pro>' + esc(f.computers.line) + '. Set the other computer up first; it shows here as soon as an agent there has saved.</p><p class="su-acts">' + door('Add a computer', { section: 'backup', item: 'backup', flow: 'add-computer' }, 'su-orch-add', 'primary') + '</p>';
    }
    const how = st.situation === 'computers' && inStep(st) === 'backup'
      ? '<p class="su-line os-step" data-never-pro><span>Your computers exchange tasks at each Back up now. Kept in step, a task arrives within about 2 minutes.</span>' + door('Keep them in step', { section: 'backup', item: 'backup', flow: 'lane' }, 'su-orch-lane') + '</p>' : '';
    return how + base.html(st, ctx);
  },
  async press(act, el, st, api) {
    if (act === 'situation') {
      const v = el && el.getAttribute ? el.getAttribute('data-su-value') : null;
      if (v === 'team') { api.open({ section: 'agents-brain', item: 'project:' + st.domain + '/' + st.project, flow: 'team', args: { domain: st.domain, project: st.project } }); return; }
      st.situation = SITUATIONS.some((s) => s.id === v) ? v : null;
      st.step = 1; st.error = null; st.planner = null; st.set = new Map(); st.lane0 = st.lane;
      // The first ticks and who plans are the base's own, over the agents this situation has.
      flow.narrow(st);
      const data = st.data;
      await base.load(st, { ...api, render: () => {}, get: async (u) => (/\/tasks$/.test(u) ? data : st.lane0 || { ok: false }) });
      api.render(); if (st.situation) api.focus('su-title'); else api.focus('su-orch-s-one');
      return;
    }
    if (act === 'go' && st.situation === 'one') for (const a of (st.all && st.all.agents) || []) if (a.here === false && onComputer(a)) for (const n of a.names || [a.agent]) st.out.add(n);
    await base.press(act, el, st, api);
    if (act === 'go' && st.error) { st.all = st.data; flow.narrow(st); api.render(); }
    if (act === 'undo-go' && !st.done) { st.all = st.data; st.situation = null; api.render(); }
  },
};

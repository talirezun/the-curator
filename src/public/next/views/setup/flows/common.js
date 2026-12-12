// views/setup/flows/common.js — the parts every Setup flow draws (v4.17.0, F).
//
// PURE markup helpers, from the kit only: the steps rail (shared/viz.js
// stepsRail), the outcome line (`su-outcome` + a marker), choice cards
// (`su-card`, STYLE-AUDIT §3 F), the two directions of A6, a back link
// (`kit-link` with its own words, "‹ All projects"), the text field (`cn-field`).
//
// THE FLOW INTERFACE (every flows/*.js exports one `flow` object):
//   id        the flow id (target.js FLOW_IDS)
//   steps     the rail's labels (≤ 3) or null for a one-screen flow
//   init(target, ctx) → st          PURE: the flow's first state from a SetupTarget
//   load?(st, api) → Promise        reads the server (never writes)
//   html(st, ctx) → string          PURE: the flow's body (ctx = {pro, overview})
//   press(act, el, st, api) → *     a press inside the flow (data-su-act)
// `api` (views/setup/wire.js) = { get, post, put, del, render, changed, focus,
// finish, open, page, copy, value, pro, overview }. A flow never touches the
// DOM itself except through api.value(id) (the field it drew); a secret is
// read once at the press and never put in `st`.

import { button } from '../../../shared/button.js';
import { marker } from '../../../shared/status.js';
import { stepsRail } from '../../../shared/viz.js';

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const words = (w, pro) => (w && typeof w === 'object' ? String((pro ? w.pro : w.simple) || w.simple || '') : typeof w === 'string' ? w : '');

/** The steps rail for a flow of ≤ 3 steps; `step` 1..n; `done` turns the last one done. */
export function railHtml(label, steps, step, done) {
  if (!Array.isArray(steps) || steps.length < 2) return '';
  const n = Math.min(steps.length, Math.max(1, Number(step) || 1));
  const spec = steps.slice(0, 3).map((l, i) => ({ label: l, state: i + 1 < n || (done === true && i + 1 === n && n === steps.length) ? 'done' : i + 1 === n ? 'now' : 'todo' }));
  return '<div class="su-rail">' + stepsRail({ label, kind: spec.some((x) => x.state === 'now') ? 'wizard' : 'todo', steps: spec }) + '</div>';
}

/** "‹ All projects" — the one back form (s02, s06). */
export function backLink(label, act) {
  return '<p class="su-lead"><button type="button" class="kit-link" data-kit-link data-su-act="' + esc(act || 'flow-back') + '">‹ ' + esc(label) + '</button></p>';
}

/** An outcome, said in both layouts: a marker and the sentence. */
export function outcomeHtml(kind, text, proText, pro) {
  const k = kind === 'error' ? 'error' : kind === 'needs-you' ? 'needs-you' : kind === 'waiting' ? 'waiting' : 'ready';
  const word = k === 'error' ? 'Refused' : k === 'needs-you' ? 'Needs you' : k === 'waiting' ? 'Waiting' : 'Done';
  return '<p class="su-outcome" role="status" data-never-pro data-su-outcome="' + k + '">' + marker(k, { word, solo: true }) + '<span>' + esc(text) + '</span></p>' +
    (pro && proText && proText !== text ? '<p class="su-pro-detail">' + esc(proText) + '</p>' : '');
}

/** A refusal or failure line (both layouts; role=alert). */
export function refusalHtml(w, pro) {
  const simple = words(w, false);
  if (!simple) return '';
  const proT = pro ? words(w, true) : '';
  return '<p class="su-refusal" role="alert" data-never-pro>' + esc(simple) + '</p>' + (proT && proT !== simple ? '<p class="su-pro-detail">' + esc(proT) + '</p>' : '');
}

/** One choice card (a radio). */
export function choiceCard(o) {
  return '<button type="button" class="su-card' + (o.on ? ' is-on' : '') + '" role="radio" aria-checked="' + (o.on ? 'true' : 'false') + '" id="' + esc(o.id) + '"' +
    ' data-su-act="' + esc(o.act) + '" data-su-value="' + esc(o.value) + '"><span class="su-radio" aria-hidden="true"></span>' +
    '<span class="su-card-text"><b>' + esc(o.title) + '</b><span>' + esc(o.line) + '</span></span></button>';
}

/** A6 — the two directions, side by side in Simple and Pro. */
export const DIRECTIONS = Object.freeze({
  me: { title: 'Connect it for me', line: 'One press: a preview first, a copy of each file kept, Undo for 30 days.' },
  agent: { title: 'Let my agent do it', line: 'Copy one prompt into your agent harness. It runs The Curator’s own setup, shows you the preview, then applies it.' },
});
export function directionsHtml(dir, o) {
  const opts = o || {};
  const me = Object.assign({}, DIRECTIONS.me, opts.me || {});
  const agent = Object.assign({}, DIRECTIONS.agent, opts.agent || {});
  return '<div class="su-cards su-dirs" role="radiogroup" aria-label="Who does it">' +
    choiceCard({ id: 'su-dir-me', act: 'direction', value: 'me', on: dir !== 'agent', title: me.title, line: me.line }) +
    choiceCard({ id: 'su-dir-agent', act: 'direction', value: 'agent', on: dir === 'agent', title: agent.title, line: agent.line }) +
    '</div>';
}

/** The main presses: one primary, then a quiet Back. */
export function mainActs(primary, back) {
  return '<p class="su-acts su-acts-main">' + (primary ? button(Object.assign({ kind: 'primary' }, primary)) : '') +
    (back ? button({ kind: 'quiet', label: back.label || 'Back', id: back.id || 'su-back', attrs: { 'data-su-act': back.act || 'back' } }) : '') + '</p>';
}

/** A labelled text field (the kit's `cn-field`). Secrets: type password, never a value. */
export function fieldHtml(o) {
  const id = esc(o.id);
  return '<div class="cn-field"><label class="cn-label" for="' + id + '">' + esc(o.label) + '</label>' +
    '<input type="' + (o.secret ? 'password' : 'text') + '" class="cn-input' + (o.mono ? ' mono' : '') + '" id="' + id + '" spellcheck="false" autocomplete="off"' +
      (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + (o.secret ? '' : ' value="' + esc(o.value || '') + '"') +
      (o.error ? ' aria-invalid="true" aria-describedby="' + id + '-err"' : '') + (o.busy ? ' disabled' : '') + '>' +
    (o.error ? '<p class="cn-error" id="' + id + '-err" role="alert">' + esc(o.error) + '</p>' : '') +
    (o.hint ? '<p class="cn-hint">' + esc(o.hint) + '</p>' : '') + '</div>';
}

/** A server answer that is not this route's JSON (a route not built yet answers 404 HTML → null). */
export const missing = (j) => !j || typeof j !== 'object' || (j.ok !== true && !j.reason && !j.words && !j.error);

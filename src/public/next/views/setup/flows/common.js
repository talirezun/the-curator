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
import { liveLine, optionButton, choiceCard as pageChoiceCard } from '../page.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { undoModel, undoOutcomeLine } from '../model.js';
export { liveLine, optionButton };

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
  return '<p class="su-lead">' + optionButton({ cls: 'kit-link', act: act || 'flow-back', extra: ' data-kit-link', inner: '‹ ' + esc(label) }) + '</p>';
}

/** An outcome, said in both layouts: a marker and the sentence. */
export function outcomeHtml(kind, text, proText, pro) {
  const k = kind === 'error' ? 'error' : kind === 'needs-you' ? 'needs-you' : kind === 'waiting' ? 'waiting' : 'ready';
  const word = k === 'error' ? 'Refused' : k === 'needs-you' ? 'Needs you' : k === 'waiting' ? 'Waiting' : 'Done';
  return liveLine('su-outcome', marker(k, { word, solo: true }) + '<span>' + esc(text) + '</span>', 'status', ' data-never-pro data-su-outcome="' + k + '"') +
    (pro && proText && proText !== text ? '<p class="su-pro-detail">' + esc(proText) + '</p>' : '');
}

/** A refusal or failure line (both layouts; role=alert). */
export function refusalHtml(w, pro) {
  const simple = words(w, false);
  if (!simple) return '';
  const proT = pro ? words(w, true) : '';
  return liveLine('su-refusal', esc(simple), 'alert', ' data-never-pro') + (proT && proT !== simple ? '<p class="su-pro-detail">' + esc(proT) + '</p>' : '');
}

/** One choice card (a radio) — the panel's own (page.js). */
export const choiceCard = pageChoiceCard;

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
    (o.error ? liveLine('cn-error', esc(o.error), 'alert', ' id="' + id + '-err"') : '') +
    (o.hint ? '<p class="cn-hint">' + esc(o.hint) + '</p>' : '') + '</div>';
}

/** A server answer that is not this route's JSON (a route not built yet answers 404 HTML → null). */
/** A polite line the person just caused ("Copied. …"), both layouts. */
export function saidLine(text) { return text ? liveLine('su-line', esc(text), 'status', ' data-never-pro') : ''; }

export const missing = (j) => !j || typeof j !== 'object' || (j.ok !== true && !j.reason && !j.words && !j.error);

// ── UNDO (v4.17.0 review M4) ───────────────────────────────────────────────
// ONE Undo for every flow that writes through the installer (Connect, the
// skills, the instructions): the run's id is kept in `st.runId`; "Undo"
// previews (POST /undo-plan), "Undo these changes" puts it back (POST /undo),
// all-or-nothing, for 30 days. The flow's state holds `runId`, `undo` and
// (optionally) `changed`; `who` names the harness or the project.

/** The Undo part of a flow's last step: the button, the preview, or the result. */
export function undoHtml(st, pro, who) {
  const u = st && st.undo;
  if (u && u.preview) {
    const um = undoModel(u.preview, pro);
    return '<div class="su-undo"><p class="su-line" data-never-pro>' + esc(um.line) + '</p>' + (pro && um.proLine ? '<p class="su-pro-detail">' + esc(um.proLine) + '</p>' : '') +
      (um.rows.length ? drawerGroup({ label: 'Undo puts back', rows: um.rows }) : '') +
      '<p class="su-acts">' + (um.canUndo ? button({ kind: 'secondary', size: 'sm', label: 'Undo these changes', icon: 'undo', id: 'su-undo-go', attrs: { 'data-su-act': 'undo-go' } }) : '') +
      button({ kind: 'quiet', size: 'sm', label: 'Keep them', id: 'su-undo-keep', attrs: { 'data-su-act': 'undo-keep' } }) + '</p></div>';
  }
  if (u && u.result) {
    const om = undoOutcomeLine(u.result, who, Number.isInteger(st.changed) ? st.changed : undefined);
    return outcomeHtml(om.kind === 'error' ? 'error' : om.kind === 'needs-you' ? 'needs-you' : 'ready', om.line, om.proLine, pro);
  }
  return '';
}

/** Is the quiet "Undo" press offered now? */
export function canUndo(st) { return !!(st && st.runId) && !(st.undo && (st.undo.preview || st.undo.result)); }

/** The quiet "Undo" button (when offered), for the flow's own action line. */
export function undoButton(st) {
  return canUndo(st) ? button({ kind: 'quiet', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-undo', attrs: { 'data-su-act': 'undo-plan' } }) : '';
}

/**
 * The three Undo presses; returns true when `act` was one of them.
 * `changedDetail` is what `api.changed` says after a put-back.
 */
export async function undoPress(act, st, api, changedDetail) {
  if (act === 'undo-plan') {
    if (!st.runId) return true;
    st.undo = { preview: await api.post('/api/setup/connect/undo-plan', { runId: st.runId }).catch(() => null) || { ok: false } };
    api.render(); api.focus('su-undo-go') || api.focus('su-undo-keep'); return true;
  }
  if (act === 'undo-go') {
    const p = st.undo && st.undo.preview;
    if (!p || !p.token) return true;
    const j = await api.post('/api/setup/connect/undo', { token: p.token }).catch(() => null) || { ok: false };
    st.undo = { result: j };
    if (j.ok !== false) st.runId = null;
    api.changed(changedDetail || {});
    api.render(); api.focus('su-title'); return true;
  }
  if (act === 'undo-keep') { st.undo = null; api.render(); api.focus('su-undo'); return true; }
  return false;
}

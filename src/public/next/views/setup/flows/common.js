// views/setup/flows/common.js — the parts every Setup flow draws (v4.17.0, F).
//
// PURE markup helpers, from the kit only: the steps rail (shared/viz.js
// stepsRail), the outcome line (`su-outcome` + a marker), choice cards
// (`su-card`, STYLE-AUDIT §3 F), the two directions of A6, the text field (`cn-field`).
//
// THE FLOW INTERFACE (every flows/*.js exports one `flow` object):
//   id        the flow id (target.js FLOW_IDS)
//   steps     the rail's labels (≤ 3) or null for a one-screen flow
//   init(target, ctx) → st          PURE: the flow's first state from a SetupTarget
//   load?(st, api) → Promise        reads the server (never writes)
//   html(st, ctx) → string          PURE: the flow's body (ctx = {overview})
//   press(act, el, st, api) → *     a press inside the flow (data-su-act)
//   back?(st) → act|null            the press that goes one step back (the crumb's Back)
//   input?(el, st, api)             a field changed (never a secret into `st`)
//   idle?(st) → bool                nothing unfinished here: another project may take the panel
// `api` (views/setup/wire.js) = { get, post, put, del, render, changed, focus,
// finish, open, page, copy, value, overview }. A flow never touches the
// DOM itself except through api.value(id) (the field it drew); a secret is
// read once at the press and never put in `st`.

import { button } from '../../../shared/button.js';
import { techHtml, techText } from '../parts.js';
import { marker } from '../../../shared/status.js';
import { stepsRail } from '../../../shared/viz.js';
import { liveLine, optionButton, choiceCard as pageChoiceCard } from '../page.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { undoModel, undoOutcomeLine, splitWords } from '../model.js';
import { markerShape } from '../../../shared/status.js';
import { copyLabelHtml, copiedNow } from '../../../shared/copy.js';
import { renderErrorDetail } from '../../../shared/net.js';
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

/** An outcome, said in both layouts: a marker and the sentence. */
export function outcomeHtml(kind, text, proText) {
  const k = kind === 'error' ? 'error' : kind === 'needs-you' ? 'needs-you' : kind === 'waiting' ? 'waiting' : 'ready';
  const word = k === 'error' ? 'Refused' : k === 'needs-you' ? 'Needs you' : k === 'waiting' ? 'Waiting' : 'Done';
  return liveLine('su-outcome', marker(k, { word, solo: true }) + '<span>' + esc(text) + '</span>', 'status', ' data-never-pro data-su-outcome="' + k + '"') +
    techText(proText && proText !== text ? proText : '');
}

/**
 * What a press answers with (a refusal, a progress list): wire.js brings a NEW one into sight with the press under it, in
 * every form of the panel (v4.21.1): an outcome is never below the fold. With a value, a later change of its lines is the
 * same answer. The check of a pasted GitHub token carries it too (shared/github-step.js).
 */
export const TELL = ' data-su-tell';

/** A refusal or failure line (both layouts; role=alert). */
export function refusalHtml(w) {
  const simple = words(w, false);
  if (!simple) return '';
  const proT = words(w, true);
  // `detail` and `code` (a server's support line, v4.20.0): shown in Simple too, as everywhere in the app.
  return liveLine('su-refusal', esc(simple), 'alert', ' data-never-pro' + TELL) + techText(proT && proT !== simple ? proT : '') + (w && typeof w === 'object' && (w.detail || w.code) ? renderErrorDetail(w.detail, w.code) : '');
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

/**
 * THE ONE ACTION ROW of a Setup flow (v4.21.0, the action-row rule): one primary (on a confirm, the solid
 * destructive in its place), then `rest` (secondaries, then a destructive outline `Remove…` last: button
 * specs, or kit HTML such as a copyButton), then at most one quiet way out ("Not now"). It stands at the
 * content's left edge; the wide form puts Back last inside it (wide.js flowHtml). Back is the crumb's
 * button, never a second one here (v4.19.0, F5).
 */
export function mainActs(primary, back, rest) {
  const more = Array.isArray(rest) ? rest.filter(Boolean).map((b) => (typeof b === 'string' ? b : button(b))).join('') : '';
  return '<p class="su-acts su-acts-main">' + (primary ? button(Object.assign({ kind: 'primary' }, primary)) : '') + more +
    (back ? button({ kind: 'quiet', label: back.label, id: back.id, attrs: { 'data-su-act': back.act } }) : '') + '</p>';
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
export function saidLine(text, fallback) {
  // A copy that failed shows the text itself, to be selected and copied by hand.
  return (text ? liveLine('su-line', esc(text), 'status', ' data-never-pro') : '') + (fallback ? '<pre class="su-pre su-pre-prompt" tabindex="0">' + esc(fallback) + '</pre>' : '');
}

export const missing = (j) => !j || typeof j !== 'object' || (j.ok !== true && !j.reason && !j.words && !j.error);

// ── UNDO (v4.17.0 review M4) ───────────────────────────────────────────────
// ONE Undo for every flow that writes through the installer (Connect, the
// skills, the instructions): the run's id is kept in `st.runId`; "Undo"
// previews (POST /undo-plan), "Undo these changes" puts it back (POST /undo),
// all-or-nothing, for 30 days. The flow's state holds `runId`, `undo` and
// (optionally) `changed`; `who` names the harness or the project.

/** The Undo part of a flow's last step: the button, the preview, or the result. */
export function undoHtml(st, who) {
  const u = st && st.undo;
  if (u && u.preview) {
    const um = undoModel(u.preview);
    return '<div class="su-undo"><p class="su-line" data-never-pro>' + esc(um.line) + '</p>' + techText([um.proLine].concat(um.rows.map((r) => r.proText)).filter(Boolean).join(' · ')) +
      (um.rows.length ? drawerGroup({ label: 'Undo puts back', rows: um.rows }) : '') +
      '<p class="su-acts">' + (um.canUndo ? button({ kind: 'secondary', size: 'sm', label: 'Undo these changes', icon: 'undo', id: 'su-undo-go', attrs: { 'data-su-act': 'undo-go' } }) : '') +
      button({ kind: 'quiet', size: 'sm', label: 'Keep them', id: 'su-undo-keep', attrs: { 'data-su-act': 'undo-keep' } }) + '</p></div>';
  }
  if (u && u.result) {
    const om = undoOutcomeLine(u.result, who, Number.isInteger(st.changed) ? st.changed : undefined);
    return outcomeHtml(om.kind === 'error' ? 'error' : om.kind === 'needs-you' ? 'needs-you' : 'ready', om.line, om.proLine);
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

// ── THE SIMPLE CARD (v4.17.1, package UI2; A31 pictures 03a, 03b, 06a) ─────
// A card's verb ("Connect…", "Update…") opens THIS, in place: what changes —
// one sentence per file or part (Pro adds where it is) — one line saying the
// copy / Undo / commit facts, the ONE verb button, and "Let my agent do it"
// as one quiet link that copies the prompt. Never the steps rail, never the
// two directions, never a second screen. The flows keep their own calls
// underneath (plan → apply → the wire's outcome line with its Undo).

/** "OpenCode's settings — add My Curator" → "OpenCode's settings: add My Curator." Pure. */
export function sentenceOf(w) {
  const s = splitWords(w);
  const t = s.sub ? s.title + ': ' + s.sub : s.title;
  // A name keeps its own spelling (my-curator, curator-continuity): a hyphenated lowercase word is never capitalised.
  const u = t && !/^[a-z]+(?:-[a-z]+)+(?=[\s:.,)]|$)/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  return u && !/[.!?…]$/.test(u) ? u + '.' : u;
}

/** The two Curator skills, said in plain words once beside their names (v4.20.1): which is which. */
export const SKILL_GLOSS = Object.freeze({ 'my-curator': 'It lets your agent read and save in your brain.', 'curator-continuity': 'It carries a project’s working state from one session to the next.' });
const skillGloss = (text) => Object.keys(SKILL_GLOSS).filter((n) => new RegExp('(?:^|[^a-z-])' + n + '(?![a-z-])').test(String(text || ''))).map((n) => ' ' + SKILL_GLOSS[n]).join('');

/**
 * The installer plan's items as the card's lines. Pure.
 * → [{kind: 'update'|'needs-you'|'unknown'|'ready', text, path}]
 * What is written and what is not done here (never hidden); the paths are cardChangesHtml's fold.
 */
export function changeLines(plan) {
  const items = plan && Array.isArray(plan.items) ? plan.items : [];
  const kept = ['skills_newer_or_changed', 'skills_changed'];
  const unseen = ['location_unverified', 'location_not_writable', 'cli_not_found', 'cli_script_shim', 'platform_unsupported', 'cli_capability_missing', 'extension_unverified'];
  const out = [];
  for (const it of items) {
    if (!it) continue;
    const w = it.words || {};
    const path = String(it.display || (it.target && it.target.display) || it.fileName || '');
    if (it.action === 'add' || it.action === 'update') out.push({ kind: 'update', text: sentenceOf(w.simple) + (it.part === 'skills' ? skillGloss(w.simple) : ''), path });
    else if (it.action === 'refuse' && kept.indexOf(it.reason) === -1) out.push({ kind: unseen.indexOf(it.reason) !== -1 ? 'unknown' : 'needs-you', text: sentenceOf(w.simple) || 'Not done here.', path, refused: true, upload: it.reason === 'upload_only' });
  }
  return out.filter((l) => l.text);
}

// ── THE CLAUDE APP'S SKILLS, A PRESS PER FILE (v4.20.0, F33) ───────────────
// One press used to start both downloads at once, and in the Mac app only the first arrived. A page
// cannot see whether a file was saved, so each file has its own button, and both stay on the screen.
export const SKILL_FILES = ['my-curator', 'curator-continuity'];   // both, always (v4.19.0, F24)
export function skillButtons(names = SKILL_FILES) {
  return (Array.isArray(names) ? names : []).filter((n) => SKILL_FILES.includes(n)).map((n) => ({
    kind: 'secondary', size: 'sm', label: 'Download ' + n + '.zip', id: 'su-skill-' + n, attrs: { 'data-su-act': 'download-skills', 'data-su-skills': n } }));
}
/** The same buttons under a line of a list (a line has one action of its own at most). */
export function skillButtonsHtml(names) {
  const b = skillButtons(names);
  return b.length ? '<p class="su-acts">' + b.map(button).join('') + '</p>' : '';
}
/** The press: ONE file, and what to do with it. `only`: the files a card asks for, where its own steps already say how to upload (F34). */
export function downloadSkill(el, st, api, only) {
  const n = SKILL_FILES.find((x) => x === el.getAttribute('data-su-skills'));
  if (!n) return;
  api.download([{ href: '/api/setup/skills/' + n + '.zip', name: n + '.zip' }]);
  if (only) st.copied = 'Downloading ' + n + '.zip.' + (only.length > 1 ? ' The Claude app needs both files; press again for one that did not arrive.' : '');
  else st.copied = 'Downloading ' + n + '.zip. Upload it in the Claude app: Customize › Skills › Upload a skill. The Claude app needs both files; press again for one that did not arrive.';
  api.render(); api.focus('su-skill-' + n);
}

/**
 * The card's body. o = {
 *   loading, error (Words), lines, note,
 *   verb {label, id, act, busy, busyLabel}  the ONE press that writes (primary), or null
 *   agent {id, act}                         "Let my agent do it" (a quiet copy link), or null
 *   download [button options]               the Claude app's skills: skillButtons(), one a file, or null
 *   nothing                                  the sentence when nothing would change
 *   said, applyError
 * }
 */
export function cardChangesHtml(o) {
  const x = o || {};
  if (x.loading) return '<p class="su-card-s" aria-busy="true">Reading what changes…</p>';
  if (x.error) return refusalHtml(x.error);
  const lines = Array.isArray(x.lines) ? x.lines : [];
  const list = lines.length ? '<ul class="su-steps su-card-what">' + lines.map((l) => '<li>' + markerShape(l.kind || 'update', 14) + '<span>' + esc(l.text) + '</span></li>').join('') + '</ul>' +
    techHtml(lines.filter((l) => l.path).map((l) => '<p class="su-pro-detail"><code class="su-card-path">' + esc(l.path) + '</code></p>').join(''), 'Files it changes') : '';
  const nothing = !lines.some((l) => l.kind === 'update' || l.refused) && x.nothing ? '<p class="su-card-s" data-never-pro>' + esc(x.nothing) + '</p>' : '';
  const v = x.verb;
  const verb = v ? button({ kind: 'primary', label: v.busy ? (v.busyLabel || 'Working…') : v.label, id: v.id, disabled: !!v.busy, attrs: { 'data-su-act': v.act } }) : '';
  const dl = (Array.isArray(x.download) ? x.download : []).map(button).join('');
  const total = x.note || verb || dl ? '<div class="su-total">' + (x.note ? '<p data-never-pro>' + esc(x.note) + '</p>' : '') + dl + verb + '</div>' : '';
  const a = x.agent;
  const agent = a ? '<p class="su-card-alt">' + optionButton({ cls: 'kit-link', id: a.id, act: a.act || 'agent-go', extra: ' data-kit-link',
    inner: copyLabelHtml(AGENT_LINK, { state: copiedNow(a.id) }) }) + '<span>' + esc(AGENT_LINE) + '</span></p>' : '';
  return list + nothing + (x.applyError ? refusalHtml(x.applyError) : '') + total + saidLine(x.said, x.saidText) + agent;
}
export const AGENT_LINK = 'Let my agent do it';
export const AGENT_LINE = 'copies one prompt for your agent harness; it shows you the preview first';

// views/setup/page.js — THE SETUP PANEL's markup (package S4; pictures s1–s6).
//
// DOM-FREE: returns strings, so scripts/test-setup-panel-model.js renders it
// in Node in both layouts and runs the never-Pro-only guard over it.
//
// Built from the kit only: the drawer's CONTENT parts (drawerChecks,
// drawerGroup, drawerSection, drawerNote — contract F2: NOT the reader's
// modal frame), stepsRail, progressRingHtml, marker/markerShape, brainTile,
// renderFoldRow, button, renderListboxHtml. The `su-*` classes are this
// panel's own (views/setup/setup.css): the dock, a section card, a choice
// card, the picker rows, the Try-it box.
//
// NEVER PRO-ONLY: a refusal, the restart line, the backup/undo line, the
// repository line and every outcome carry `data-never-pro` (or a protected
// class) and are drawn in BOTH layouts; Pro adds paths, the Pro words and
// opens "Other ways".

import { button, iconButton, infoTip, linkButton } from '../../shared/button.js';
import { marker, markerShape } from '../../shared/status.js';
import { brainTile } from '../../shared/brains.js';
import { icon } from '../../shared/icons.js';
import { drawerChecks, drawerGroup, drawerSection, drawerNote } from '../../shared/drawer.js';
import { stepsRail } from '../../shared/viz.js';
import { progressRingHtml } from '../../shared/progress-ring.js';
import { renderFoldRow } from '../../shared/section.js';
import {
  SETUP_WORDS, ACT_WORDS, ROLES, panelModel, connectRail, harnessPick, planModel, checklistModel,
  outcomeModel, undoModel, undoOutcomeLine, rowKind, connectHead, FOUND_HEAD, FOUND_NOTE, OTHERS_LABEL, FOLDER_WHY,
} from './model.js';
import { API_KEY_WHOSE, API_KEY_WHERE, API_KEY_PROVIDERS, GLOSS_AGENT_HARNESS as SECTION_GLOSS_CONNECT } from '../../shared/words.js';

/** The Claude app's skills: one press that saves the zips (UX1 item 4). */
export const DOWNLOAD_SKILLS = 'Download the skills';
export const DOWNLOAD_SKILL = 'Download the skill';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');

const SETUP_WORDS_GLOSS_HARNESS = SECTION_GLOSS_CONNECT;
/** The skills a role needs (Knowledge: my-curator only). */
function skillNames(role) { return role === 'knowledge' ? ['my-curator'] : ['my-curator', 'curator-continuity']; }
/** The one press that saves the skill zips (wire.js downloads each). */
function downloadAction(names) {
  const list = (Array.isArray(names) ? names : []).filter((n) => /^[a-z-]+$/.test(n));
  return { kind: 'secondary', label: list.length === 1 ? DOWNLOAD_SKILL : DOWNLOAD_SKILLS, attrs: { 'data-su-act': 'download-skills', 'data-su-skills': list.join(',') } };
}

/** The head: the ring (one segment per counted section), the title, the next step. */
export function headHtml(m) {
  const f = m.fig;
  const ring = f.known && f.counted > 0
    ? progressRingHtml({ size: 52, stages: Array.from({ length: f.counted }, (_, i) => 'Section ' + (i + 1)), stage: f.ready, stageProgress: 0,
      complete: f.done, still: true, center: 'auto', tone: 'ok', className: 'su-ring' })
    : '<span class="su-ring su-ring-empty" aria-hidden="true"></span>';
  return '<header class="su-head">' + ring +
    // The framing ⓘ (carried over from the first-run panel: how The Curator fits together).
    '<div class="su-head-text"><div class="su-title-row"><h2 class="su-title" id="su-title" tabindex="-1">' + esc(m.title) + '</h2>' +
      infoTip({ id: 'su-frame-info', key: 'onboarding.frame' }) + '</div>' +
    '<p class="su-next" data-never-pro>' + esc(m.next) + '</p></div>' +
    iconButton({ icon: 'x', label: SETUP_WORDS.dismiss, attrs: { 'data-su-act': 'dismiss', 'data-su-close': '1' } }) +
  '</header>' +
  (m.dots.length ? '<div class="su-dots" aria-hidden="true">' + m.dots.map((k) => markerShape(k, 14)).join('') + '</div>' : '') +
  // Why M grew past the first run's three (UX1 item 7): said, never silent.
  (m.countNote ? '<p class="su-count-note" data-never-pro>' + esc(m.countNote) + '</p>' : '');
}

function sectionHead(sec, open, ctx) {
  // No section is numbered (UX1 item 8): a brain tile, or a neutral glyph tile.
  const tile = sec.brain ? brainTile(sec.brain) : '<span class="su-n" aria-hidden="true">' + icon(sec.icon || 'spark', { size: 14 }) + '</span>';
  // The Connect head follows the rows the person is looking at (UX1 item 2).
  const ch = sec.id === 'connect' && ctx ? connectHead(ctx.connect, ctx.pro) : null;
  const mk = ch ? marker(ch.kind, ch.count !== undefined ? { word: ch.word, count: ch.count, countFirst: true } : { word: ch.word }) : marker(sec.marker.kind, { word: sec.marker.word });
  return '<h3 class="su-sec-hh"><button type="button" class="su-sec-h" id="su-sec-' + idOf(sec.id) + '-h" aria-expanded="' + (open ? 'true' : 'false') + '"' +
    ' aria-controls="su-sec-' + idOf(sec.id) + '-b" data-su-act="toggle" data-su-id="' + esc(sec.id) + '"' + (ch ? ' data-su-head="flow"' : '') + '>' + tile +
    '<span class="su-t">' + esc(sec.title) + (sec.optional ? '<span class="su-optional"> · ' + SETUP_WORDS.optional + '</span>' : '') + '</span>' +
    (ch && ch.who ? '<span class="su-who" data-never-pro>' + esc(ch.who) + ' ·</span>' : '') + mk + '</button></h3>';
}

function itemsHtml(sec, pro) {
  const items = sec.items.filter((i) => i && i.words);
  if (!items.length) return '';
  // Setup's own state word is "To do" (UX1 item 7), for a screen reader too.
  const word = (i) => (rowKind(i.state) === 'needs-you' ? 'To do' : undefined);
  if (!pro) {
    return drawerChecks(items.map((i) => ({ kind: rowKind(i.state), label: String(i.words.simple || ''), unseen: i.state === 'unknown', word: word(i) })));
  }
  return drawerGroup({ label: 'What is true now', route: 'this computer', rows: items.map((i) => ({
    kind: rowKind(i.state), title: String(i.words.simple || ''), sub: String(i.words.pro || ''), unseen: i.state === 'unknown', word: word(i) })) });
}

/** The section's presses, from its not-ready items' `act`. The open section's first is the panel's ONE primary. */
function actsHtml(sec, primary, ctx) {
  const seen = new Set();
  const acts = [];
  for (const it of sec.items) {
    if (!it || !it.act || it.state === 'ready' || !ACT_WORDS[it.act.kind] || seen.has(it.act.kind)) continue;
    if (sec.id === 'get-started' && it.act.kind === 'settings' && ctx.agentsOnly) continue;
    seen.add(it.act.kind);
    acts.push(it.act);
  }
  if (sec.id === 'agents-brain' && sec.project) acts.push({ kind: 'project' });
  if (sec.id === 'team' && !acts.length && sec.state !== 'ready') acts.push({ kind: 'team' });
  if (!acts.length) return '';
  return '<p class="su-acts">' + acts.map((a, i) => button({
    kind: primary && i === 0 && a.kind !== 'project' ? 'primary' : 'secondary', size: 'sm',
    label: a.kind === 'project' ? 'Open the project' : ACT_WORDS[a.kind],
    id: 'su-act-' + idOf(sec.id) + '-' + a.kind,
    attrs: { 'data-su-act': 'go', 'data-su-go': a.kind, 'data-su-to': a.to || '', 'data-su-domain': sec.project ? sec.project.domain : '', 'data-su-project': sec.project ? sec.project.project : '' },
  })).join('') + '</p>';
}

function nowYouCan(sec, pro) {
  if (!sec.nowYouCan) return '';
  const w = sec.nowYouCan;
  return '<p class="su-now" data-never-pro>' + esc((pro ? w.pro : w.simple) || w.simple || '') + '</p>';
}

/** Get started's API key: whose it is, who bills, and where to get one (UX1 item 1). */
function keyWhereHtml(ctx) {
  const open = ctx.keyWhere === true;
  return '<p class="su-lead su-key-whose" data-never-pro>' + esc(API_KEY_WHOSE) + '</p>' +
    '<p class="su-acts su-key-where-row"><button type="button" class="kit-link su-key-where" id="su-key-where" data-su-act="key-where" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="su-key-list">' +
      esc(API_KEY_WHERE) + ' <span aria-hidden="true">›</span></button></p>' +
    '<ul class="su-key-list" id="su-key-list"' + (open ? '' : ' hidden') + '>' + API_KEY_PROVIDERS.map((p) =>
      '<li data-su-provider="' + esc(p.id) + '">' + linkButton({ label: p.name, href: p.href, external: true }) + '<span> · ' + esc(p.note) + '</span></li>').join('') +
      '<li class="su-key-then">Then paste it in Settings › AI model &amp; keys: <b>Add an API key</b> opens it.</li></ul>';
}

function glossHtml(text) {
  return text ? '<p class="su-gloss" data-su-gloss>' + esc(text) + '</p>' : '';
}

function genericBody(sec, open, ctx) {
  const pro = ctx.pro;
  const lead = sec.state !== 'ready' && sec.lead ? '<p class="su-lead">' + esc(sec.lead) + '</p>' : '';
  const keyItem = sec.id === 'get-started' && sec.items.some((i) => i && i.id === 'api-key' && i.state !== 'ready') && !ctx.agentsOnly;
  const gloss = sec.state !== 'ready' ? glossHtml(sec.gloss) : '';
  let extra = '';
  if (sec.id === 'get-started') {
    extra = '<p class="su-agents-only" data-never-pro><span>' + esc(ctx.agentsOnly ? SETUP_WORDS.agentsOnlyOn : SETUP_WORDS.agentsOnly) + '</span>' +
      button({ kind: 'secondary', size: 'sm', label: ctx.agentsOnly ? SETUP_WORDS.agentsOnlyUndo : SETUP_WORDS.agentsOnlyPress, id: 'su-agents-only',
        attrs: { 'data-su-act': 'agents-only', 'aria-pressed': ctx.agentsOnly ? 'true' : 'false' } }) + '</p>';
  }
  if (sec.id === 'messaging' && sec.state !== 'ready') {
    extra = '<div class="su-cards" role="radiogroup" aria-label="How your agents send messages">' +
      choiceCard({ id: 'su-msg-copy', act: 'messaging', value: 'copy', on: ctx.messaging === 'copy', title: 'Copy messages yourself', line: 'The app writes each message for you to copy.' }) +
      choiceCard({ id: 'su-msg-agentlink', act: 'messaging', value: 'agentlink', on: ctx.messaging === 'agentlink', title: 'Messages (AgentLink)', line: 'Set up AgentLink in its own app; your agents then message each other.' }) +
      '</div>';
  }
  // v4.16.1: what the project's folder is for, while it is not set (both layouts).
  const folderWhy = sec.id === 'agents-brain' && sec.items.some((i) => i && i.id === 'folder' && i.state !== 'ready')
    ? '<p class="su-gloss su-folder-why" data-never-pro>' + esc(FOLDER_WHY) + '</p>' : '';
  return lead + (keyItem ? keyWhereHtml(ctx) : '') + gloss + itemsHtml(sec, pro) + folderWhy + actsHtml(sec, open, ctx) + extra + nowYouCan(sec, pro);
}

function choiceCard(o) {
  return '<button type="button" class="su-card' + (o.on ? ' is-on' : '') + '" role="radio" aria-checked="' + (o.on ? 'true' : 'false') + '" id="' + o.id + '"' +
    ' data-su-act="' + o.act + '" data-su-value="' + esc(o.value) + '"><span class="su-radio" aria-hidden="true"></span>' +
    '<span class="su-card-text"><b>' + esc(o.title) + '</b><span>' + esc(o.line) + '</span></span></button>';
}

// ── Connect your AI agent ────────────────────────────────────────────────

function railHtml(step, done) {
  const steps = connectRail(step, done);
  // All three done: the wizard has no step "now", so the rail is the kit's
  // plain kind — three ✓, no "Step 3 of 3" left looking unfinished.
  return '<div class="su-rail">' + stepsRail({ label: 'Connect your AI agent', kind: steps.some((x) => x.state === 'now') ? 'wizard' : 'todo', steps }) + '</div>';
}

// The harness rows wear the SAME radio as the purposes (UX1 item 8): one way
// to say "chosen" in one form.
function pickRow(h, chosen) {
  return '<button type="button" class="su-opt' + (h.id === chosen ? ' is-on' : '') + '" role="radio" aria-checked="' + (h.id === chosen ? 'true' : 'false') + '"' +
    ' id="su-h-' + idOf(h.id) + '" data-su-act="harness" data-su-value="' + esc(h.id) + '"><span class="su-radio" aria-hidden="true"></span>' + icon('harness', { size: 16 }) +
    '<b>' + esc(h.label) + '</b>' + (h.word ? '<span>' + esc(h.word) + '</span>' : '') + '</button>';
}

function step1Html(c, ctx) {
  const pick = harnessPick(c.harnesses, c.harness);
  const others = c.showOthers || !pick.found.length;
  const list = '<div class="su-pick" role="radiogroup" aria-label="Which agent harness?">' +
    (pick.found.length ? '<p class="su-ph">' + esc(FOUND_HEAD) + '</p>' + (pick.note ? '<p class="su-ph-note">' + esc(FOUND_NOTE) + '</p>' : '') + pick.found.map((h) => pickRow(h, pick.chosen)).join('') : '') +
    (others ? (pick.found.length ? '<p class="su-ph">' + esc(OTHERS_LABEL) + '</p>' : '') + pick.others.map((h) => pickRow(h, pick.chosen)).join('')
      // A row that LOOKS pressable (UX1 item 5): the words of a press and a chevron.
      : '<button type="button" class="su-opt su-opt-more" id="su-h-others" data-su-act="others" aria-expanded="false">' + icon('more', { size: 16 }) +
        '<b>' + esc(OTHERS_LABEL) + '</b><span>' + esc(pick.othersLine) + '</span>' + icon('chev', { size: 14 }) + '</button>') +
    '</div>';
  const role = c.role || null;
  let build = '';
  if (role === 'build') {
    const projects = Array.isArray(c.projects) ? c.projects : [];
    const value = c.domain && c.project ? c.domain + '/' + c.project : '';
    const projRows = projects.map((p) => {
      const v = p.domain + '/' + p.project;
      const on = v === value;
      return '<button type="button" class="su-opt' + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" id="su-p-' + idOf(v) + '"' +
        ' data-su-act="project-pick" data-su-value="' + esc(v) + '">' + icon('project', { size: 16 }) + '<b>' + esc(p.project) + '</b>' + (ctx.manyDomains ? '<span>' + esc(p.domain) + '</span>' : '') + '</button>';
    }).join('') + '<button type="button" class="su-opt su-opt-more" id="su-p-new" data-su-act="new-project" aria-haspopup="dialog">' + icon('plus', { size: 16 }) + '<b>New project…</b></button>';
    const folder = c.folder && c.folder.name
      ? '<span class="su-chip">' + icon('project', { size: 14 }) + esc(c.folder.name) + '</span>'
      : '<span class="su-chip su-chip-off">' + esc(value ? 'Not set on this computer' : '—') + '</span>';
    build = '<div class="su-build">' +
      '<div class="su-pick su-pick-proj" role="radiogroup" aria-label="Project"><p class="su-ph">Project</p>' + (c.projects === null ? '<p class="su-lead su-pad" aria-busy="true">Reading your projects…</p>' : projRows) + '</div>' +
      (value ? '<div class="su-field"><span class="su-field-k">Folder</span>' + folder +
        button({ kind: 'quiet', size: 'sm', label: c.folder && c.folder.name ? 'Change…' : 'Set the folder…', id: 'su-folder', attrs: { 'data-su-act': 'go', 'data-su-go': 'folder', 'data-su-domain': c.domain, 'data-su-project': c.project } }) + '</div>' : '') +
      '</div>';
  }
  let team = '';
  if (role === 'team') {
    const r = c.invite && c.invite.result;
    team = '<div class="su-build"><label class="su-field-k" for="su-invite">Invite</label>' +
      '<div class="su-field"><input type="text" class="cur-input su-invite" id="su-invite" autocomplete="off" spellcheck="false" placeholder="Paste the invite here" value="' + esc((c.invite && c.invite.text) || '') + '">' +
      button({ kind: 'secondary', size: 'sm', label: 'Read the invite', id: 'su-invite-read', attrs: { 'data-su-act': 'invite' } }) + '</div>' +
      (r ? '<p class="' + (r.ok === false ? 'su-refusal' : 'su-now') + '" data-never-pro' + (r.ok === false ? ' role="alert"' : '') + '>' + esc((ctx.pro ? (r.words || {}).pro : (r.words || {}).simple) || '') + '</p>' +
        (r.ok !== false ? '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Open Team’s brain', id: 'su-invite-open', attrs: { 'data-su-act': 'go', 'data-su-go': 'team' } }) + '</p>' : '') : '') +
      '</div>';
  }
  const cards = '<div class="su-cards" role="radiogroup" aria-label="What for?">' + ROLES.map((r) =>
    choiceCard({ id: 'su-role-' + r.id, act: 'role', value: r.id, on: role === r.id, title: r.title, line: r.line }) +
    (r.id === 'build' ? build : r.id === 'team' ? team : '')).join('') + '</div>';
  const fault = c.fault ? '<p class="su-refusal" role="alert" data-never-pro>' + esc(c.fault) + '</p>' : '';
  return railHtml(1) +
    // "Agent harness" glossed on its first use in the flow (UX1 item 6).
    glossHtml(SETUP_WORDS_GLOSS_HARNESS) +
    drawerSection({ label: 'Which agent harness?', body: list }) +
    drawerSection({ label: 'What for?', body: cards }) +
    '<p class="su-agents-only su-quiet" data-never-pro><span>' + esc(ctx.agentsOnly ? SETUP_WORDS.agentsOnlyOn : SETUP_WORDS.agentsOnly) + '</span></p>' +
    fault +
    '<p class="su-acts su-acts-main">' + button({ kind: 'primary', label: c.busy ? 'Checking…' : 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'continue' }, disabled: !!c.busy }) +
      (c.canBack ? button({ kind: 'quiet', label: 'Back', id: 'su-back', attrs: { 'data-su-act': 'back' } }) : '') + '</p>';
}

function otherWays(pm, pro, open) {
  if (!pm.command && !pm.prompt) return '';
  return renderFoldRow({ key: 'su-other', open: open || pro, label: 'Other ways', meta: pro ? 'the command · the setup prompt' : null, hostClass: 'su-fold',
    bodyHtml: (pm.command ? '<p class="su-lead">In a terminal (preview first; add --yes to apply):</p><pre class="su-pre">' + esc(pm.command) + '</pre>' +
      button({ kind: 'secondary', size: 'sm', label: 'Copy the command', icon: 'copy', id: 'su-copy-command', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'command' } }) : '') +
      (pm.prompt ? '<p class="su-lead">Or let the agent harness do it, and draft the brief with you:</p>' +
        button({ kind: 'secondary', size: 'sm', label: 'Copy the setup prompt', icon: 'copy', id: 'su-copy-prompt', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'prompt' } }) +
        (pro ? '<pre class="su-pre su-pre-prompt">' + esc(pm.prompt) + '</pre>' : '') : '') });
}

function step2Html(c, ctx) {
  const pro = ctx.pro;
  const label = c.label || 'it';
  if (c.planError) {
    return railHtml(2) + '<p class="su-refusal" role="alert" data-never-pro>' + esc(c.planError.simple || c.planError) + '</p>' +
      (pro && c.planError.pro ? '<p class="su-pro-detail">' + esc(c.planError.pro) + '</p>' : '') +
      '<p class="su-acts su-acts-main">' + button({ kind: 'primary', label: 'Preview again', id: 'su-replan', attrs: { 'data-su-act': 'continue' } }) +
      button({ kind: 'quiet', label: 'Back', id: 'su-back', attrs: { 'data-su-act': 'back' } }) + '</p>';
  }
  const pm = planModel(c.plan, label, pro);
  const rows = pm.rows.map((r) => {
    const sub = pro && r.display && !r.refused ? (r.sub ? r.sub : r.display) : r.sub;
    const row = r.icon ? { icon: r.icon, title: r.title, sub } : { kind: r.kind, title: r.title, sub, unseen: r.unseen, word: r.word };
    if (r.refused) row.action = r.upload ? downloadAction(skillNames(c.role)) : { kind: 'secondary', label: 'Copy the setup prompt', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'prompt' } };
    return row;
  });
  const grp = rows.length ? drawerGroup({ label: 'On this computer', route: pm.os, rows }) : '';
  const adds = pm.adds.map((a, i) => renderFoldRow({ key: 'su-add-' + i, open: true, label: 'Added to ' + a.file, meta: 'the rest of the file is not touched', hostClass: 'su-fold',
    bodyHtml: '<pre class="su-pre">' + esc(a.text) + '</pre>' })).join('');
  const lines = (pm.backup ? '<p class="su-line su-backup-note" data-never-pro>' + esc(pm.backup) + '</p>' : '') +
    (pm.repo ? '<p class="su-line su-repo-note" data-never-pro>' + esc(pm.repo) + '</p>' : '') +
    (pm.restart ? '<p class="su-line su-restart-note" data-never-pro>' + esc(pm.restart) + '</p>' : '') +
    (pm.refused - pm.uploads > 0 ? '<p class="su-line su-refusal-note" data-never-pro>' + esc(pm.refused - pm.uploads === 1 ? 'One part is not done by The Curator here; the setup prompt does it.' : (pm.refused - pm.uploads) + ' parts are not done by The Curator here; the setup prompt does them.') + '</p>' : '') +
''; // the upload row says where the skills go, with its Download press
  const upd = c.mode === 'update';
  const sk = c.mode === 'skills';
  const go = pm.canConnect
    ? button({ kind: 'primary', label: c.busy ? (upd || sk ? 'Updating…' : 'Connecting…') : (upd ? 'Update ' + pm.writes + (pm.writes === 1 ? ' file' : ' files') : sk ? 'Update the skills' : 'Connect ' + label), id: 'su-connect', attrs: { 'data-su-act': 'apply' }, disabled: !!c.busy })
    : button({ kind: 'primary', label: 'Check it now', id: 'su-check', attrs: { 'data-su-act': 'check' } });
  const err = c.applyError ? '<p class="su-refusal" role="alert" data-never-pro>' + esc(c.applyError.simple || c.applyError) + '</p>' +
    (pro && c.applyError.pro ? '<p class="su-pro-detail">' + esc(c.applyError.pro) + '</p>' : '') : '';
  return (upd ? '<p class="su-lead">Update the agent instructions · ' + esc(c.project || '') + '</p>' : sk ? '<p class="su-lead">Update the skills · ' + esc(label) + '</p>' : railHtml(2)) +
    (upd && pm.writes ? '<p class="su-line" data-never-pro>Replaces The Curator’s section in ' + pm.writes + (pm.writes === 1 ? ' file' : ' files') + '. Your own text is not touched.</p>' : '') +
    // v4.17.0 (A9): what the skills update does, said in both layouts.
    (sk && pm.writes ? '<p class="su-line" data-never-pro>Puts this app’s copy of the skills in ' + esc(label) + '’s skills folder. Only a copy this app shipped is replaced; one that is newer, or that you changed, is left as it is.</p>' : '') +
    '<p class="su-plan-line" data-never-pro>' + esc(pm.nothing ? label + ' is already set up on this computer. Nothing would change.' : pm.line) + '</p>' +
    (pro && pm.proLine ? '<p class="su-pro-detail">' + esc(pm.proLine) + '</p>' : '') +
    grp + pm.glosses.map(glossHtml).join('') + lines + err +
    (c.copied ? '<p class="su-line" role="status" data-never-pro>' + esc(c.copied) + '</p>' : '') +
    '<p class="su-acts su-acts-main">' + go + button({ kind: 'quiet', label: 'Back', id: 'su-back', attrs: { 'data-su-act': 'back' } }) + '</p>' +
    adds + otherWays(pm, pro, pm.refused > 0);
}

function step3Html(c, ctx) {
  const pro = ctx.pro;
  const label = c.label || 'it';
  const out = c.outcome ? outcomeModel(c.outcome, pro, label) : null;
  const cm = checklistModel(c.checklist, label, pro);
  const outcome = out ? '<p class="su-outcome" role="status" data-never-pro data-su-outcome="' + out.kind + '">' + marker(out.kind === 'error' ? 'error' : out.kind === 'needs-you' ? 'needs-you' : 'ready', { word: out.kind === 'error' ? 'Refused' : out.kind === 'needs-you' ? 'To do' : 'Done', solo: true }) + '<span>' + esc(out.line) + '</span></p>' +
    (out.rows.length ? drawerGroup({ label: 'Not done', rows: out.rows.map((r) => ({ kind: r.kind, title: r.title, sub: r.sub, word: r.word,
      // The upload's press is the checklist's skills row below (one Download, not two).
      action: r.upload ? undefined : { kind: 'secondary', label: 'Copy the setup prompt', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'prompt' } } })) }) : '') : '';
  const rows = cm.rows.map((r) => ({ kind: r.kind, title: r.title, sub: r.sub, unseen: r.state === 'unknown', word: r.word,
    action: r.download ? downloadAction(r.download) : r.copy ? { kind: 'secondary', label: r.copy.label, attrs: { 'data-su-act': 'copy', 'data-su-copy': 'row:' + r.id } } : undefined }));
  const grp = rows.length ? drawerGroup({ label: label + ' on this computer', route: 'checks itself', rows })
    : '<p class="su-lead" aria-busy="true">Checking…</p>';
  const tryIt = cm.tryIt ? '<div class="su-try" data-never-pro>' + icon('spark', { size: 16 }) + '<p><b>Try it.</b> ' + esc(cm.tryIt.line) + '</p>' +
    button({ kind: 'secondary', size: 'sm', label: 'Copy', icon: 'copy', id: 'su-copy-try', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'try' } }) + '</div>' : '';
  const now = cm.nowYouCan ? '<p class="su-now" data-never-pro>' + esc(cm.nowYouCan) + '</p>' : '';
  const copied = c.copied ? '<p class="su-line" role="status" data-never-pro>' + esc(c.copied) + '</p>' : '';
  let undo = '';
  if (c.undo && c.undo.preview) {
    const um = undoModel(c.undo.preview, pro);
    undo = '<div class="su-undo"><p class="su-line" data-never-pro>' + esc(um.line) + '</p>' + (pro && um.proLine ? '<p class="su-pro-detail">' + esc(um.proLine) + '</p>' : '') +
      (um.rows.length ? drawerGroup({ label: 'Undo puts back', rows: um.rows }) : '') +
      '<p class="su-acts">' + (um.canUndo ? button({ kind: 'secondary', size: 'sm', label: 'Undo these changes', icon: 'undo', id: 'su-undo-go', attrs: { 'data-su-act': 'undo-go' } }) : '') +
      button({ kind: 'quiet', size: 'sm', label: 'Keep them', id: 'su-undo-keep', attrs: { 'data-su-act': 'undo-keep' } }) + '</p></div>';
  } else if (c.undo && c.undo.result) {
    const om = undoOutcomeLine(c.undo.result, label, Number.isInteger(c.changed) ? c.changed : undefined);
    undo = '<p class="su-outcome" role="status" data-never-pro>' + esc(om.line) + '</p>' + (pro && om.proLine ? '<p class="su-pro-detail">' + esc(om.proLine) + '</p>' : '');
  }
  const canUndo = !!c.runId && !(c.undo && (c.undo.preview || c.undo.result));
  return railHtml(3, cm.allReady) + outcome + grp + tryIt + now + copied + undo +
    '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Connect another agent harness', id: 'su-another', attrs: { 'data-su-act': 'another' } }) +
      (canUndo ? button({ kind: 'quiet', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-undo', attrs: { 'data-su-act': 'undo-plan' } }) : '') + '</p>';
}

function connectBody(sec, ctx) {
  const c = ctx.connect || {};
  const step = c.step || (sec.state === 'ready' ? 0 : 1);
  if (step === 1) return step1Html(c, ctx);
  if (step === 2) return step2Html(c, ctx);
  if (step === 3) return step3Html(c, ctx);
  return itemsHtml(sec, ctx.pro) + nowYouCan(sec, ctx.pro) +
    '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Connect another agent harness', id: 'su-another', attrs: { 'data-su-act': 'another' } }) + '</p>';
}

function sectionHtml(sec, open, ctx, quiet) {
  const body = open ? (sec.id === 'connect' ? connectBody(sec, ctx) : genericBody(sec, open, ctx)) : '';
  return '<section class="su-sec' + (quiet ? ' is-quiet' : '') + (open ? ' is-open' : '') + '" data-su-sec="' + esc(sec.id) + '" data-state="' + sec.marker.kind + '">' +
    sectionHead(sec, open, open ? ctx : null) +
    '<div class="su-sec-b" id="su-sec-' + idOf(sec.id) + '-b"' + (open ? '' : ' hidden') + '>' + body + '</div></section>';
}

/**
 * The whole panel. `ov` the overview answer (or null while reading / on a
 * failure), `ui` = { open, showReady, pro, agentsOnly, messaging, connect,
 * manyDomains, error }.
 */
export function panelHtml(ov, ui) {
  const u = ui || {};
  const pro = !!u.pro;
  const m = panelModel(ov, { open: u.open, showReady: u.showReady });
  const ctx = { pro, agentsOnly: u.agentsOnly === true || m.agentsOnly, messaging: u.messaging || null, connect: u.connect || null, manyDomains: !!u.manyDomains, keyWhere: u.keyWhere === true };
  let body;
  if (!m.known) {
    body = u.loading
      ? '<p class="su-lead" aria-busy="true">Reading what is set up…</p>'
      : '<p class="su-refusal" role="alert" data-never-pro>' + esc(SETUP_WORDS.unread) + '</p>' +
        '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: SETUP_WORDS.checkAgain, id: 'su-retry', attrs: { 'data-su-act': 'retry' } }) + '</p>';
  } else {
    const readyLine = m.readyLine
      ? '<button type="button" class="su-done" id="su-ready-line" data-su-act="ready-line" aria-expanded="' + (m.showReady ? 'true' : 'false') + '">' +
        markerShape('ready', 16) + '<b>' + m.readyLine.count + ' ready</b><span> · ' + esc(m.readyLine.names.join(' · ')) + '</span></button>'
      : '';
    const readySecs = m.showReady ? m.ready.map((s) => sectionHtml(s, m.open === s.id, ctx, false)).join('') : (m.ready.some((s) => s.id === m.open) ? sectionHtml(m.ready.find((s) => s.id === m.open), true, ctx, false) : '');
    const main = m.main.map((s) => sectionHtml(s, m.open === s.id, ctx, false)).join('');
    const more = m.more.length ? drawerSection({ label: SETUP_WORDS.more, body: m.more.map((s) => sectionHtml(s, m.open === s.id, ctx, true)).join('') }) : '';
    body = readyLine + readySecs + main + more + drawerNote(SETUP_WORDS.note);
  }
  return '<div class="su-panel" data-su-mode="' + (pro ? 'pro' : 'simple') + '">' +
    '<div class="su-scroll">' + headHtml(m) + '<div class="su-body">' + body + '</div></div>' +
    // ONE meaning with the × (UX1 item 8): both close; the footer says where it comes back from.
    '<footer class="su-foot"><span class="su-foot-note">' + esc(SETUP_WORDS.reopen) + '</span>' + button({ kind: 'quiet', label: SETUP_WORDS.dismiss, id: 'su-dismiss', attrs: { 'data-su-act': 'dismiss' } }) + '</footer>' +
  '</div>';
}

/** Home's chip: "Setup · 2 of 4 ready" (a press opens the panel). */
export function homeChipHtml(chip) {
  if (!chip) return '';
  return '<button type="button" class="su-home-chip" id="hm-setup-chip" data-hm-act="setup" aria-controls="setup-dock" data-never-pro>' +
    miniRingHtml({ counted: chip.counted, ready: chip.ready, size: 16, className: 'su-chip-ring' }) +
    (chip.need ? '<span class="su-chip-need" aria-hidden="true"></span>' : '') +
    '<span>' + esc(chip.title) + '</span></button>';
}

/**
 * A small segmented ring (one arc per counted section, filled when ready) for
 * the rail's Setup entry and Home's chip — the panel head's ring in miniature,
 * drawn here so no other stylesheet has to style the kit's `pring-` parts.
 * Decorative (aria-hidden): the caller says the figure in words.
 */
export function miniRingHtml(o) {
  const n = Math.max(1, Number(o && o.counted) || 1);
  const ready = Math.max(0, Math.min(n, Number(o && o.ready) || 0));
  const size = Number(o && o.size) || 24;
  const r = size / 2 - 2.5;
  const c = size / 2;
  const gap = n > 1 ? 0.35 : 0;
  const seg = (2 * Math.PI) / n;
  const arc = (i) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = -Math.PI / 2 + (i + 1) * seg - gap / 2;
    const p = (a) => (c + r * Math.cos(a)).toFixed(2) + ' ' + (c + r * Math.sin(a)).toFixed(2);
    if (n === 1) return '<circle cx="' + c + '" cy="' + c + '" r="' + r.toFixed(2) + '"/>';
    return '<path d="M' + p(a0) + ' A' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + p(a1) + '"/>';
  };
  let segs = '';
  for (let i = 0; i < n; i++) segs += '<g class="mini-ring-seg' + (i < ready ? ' is-done' : '') + '">' + arc(i) + '</g>';
  const cls = o && typeof o.className === 'string' && /^[\w -]*$/.test(o.className) ? ' ' + o.className : '';
  return '<svg class="mini-ring' + cls + '" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" fill="none" stroke-width="3" stroke-linecap="butt" aria-hidden="true" focusable="false">' + segs + '</svg>';
}

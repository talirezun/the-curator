// views/setup/flows/connect.js — CONNECT AN AGENT HARNESS (v4.17.0, F;
// contract §2 of v4.16 + owner A6 and A11).
//
// Three steps on the steps rail: 1 which agent harness and what for → 2 what
// will change, and WHO does it (A6: "Connect it for me" or "Let my agent do
// it", side by side in Simple and Pro) → 3 the same live checklist for both,
// green only when that harness's first real call (and, for a project, its
// first save) arrive. Undo for 30 days. Flow ids: `connect`, `harness`
// {harness} (starts at step 1 with it chosen) and `chat-app` (Your brain's
// door, "Connect an AI app": the Claude app, Knowledge).
//
// A11: four harnesses connect automatically (the Claude app incl. its Code
// tab / Claude Code, Antigravity, Codex, OpenCode); EVERY other one is ONE
// "Custom agent harness" path (flows/custom.js). A custom harness found on
// this computer (an existing Cursor entry) is listed as "Cursor (custom)".

import { button, linkButton } from '../../../shared/button.js';
import { marker } from '../../../shared/status.js';
import { icon } from '../../../shared/icons.js';
import { drawerGroup, drawerSection } from '../../../shared/drawer.js';
import { renderFoldRow } from '../../../shared/section.js';
import { GLOSS_AGENT_HARNESS, AI_APPS } from '../../../shared/words.js';
import { leftModel, PHONE_WORDS, LEFT_WORDS } from '../left.js';
import {
  ROLES, connectFault, planBody, planModel, checklistModel, outcomeModel, pollDelay, pollEnded, SETUP_WORDS,
} from '../model.js';
import { esc, railHtml, refusalHtml, choiceCard, directionsHtml, mainActs, saidLine, outcomeHtml, optionButton, undoHtml, undoButton, undoPress, cardChangesHtml, changeLines, skillButtons, skillButtonsHtml, downloadSkill } from './common.js';
import { blockedOf, blockedHtml } from './blocked.js';

export const CONNECT_STEPS = Object.freeze(['Which and what for', 'What changes', 'Checking']);
/** A11: the harnesses Setup connects by itself (the server's `automatic` wins once I's /harnesses carries it). */
export const AUTOMATIC = Object.freeze(['claude-desktop', 'claude-code', 'antigravity', 'codex', 'opencode']);
export const CUSTOM_ID = 'custom';
export const CUSTOM_LABEL = 'Custom agent harness';

const FOUND = Object.freeze({ running: 'running now', installed: 'installed', used: 'used here lately' });
const LIVE = Object.freeze({ inUseNow: 'connected · in use now', openNow: 'connected · open now' });
const liveOf = (h) => (h && Object.prototype.hasOwnProperty.call(LIVE, h.live) ? h.live : null);
const PHONE_ID = 'phone';
/** v4.21.1 (P11): opened from Your brain ("Use your brain in AI apps") the flow says "app"; from Agents' brain and Setup, "agent harness" (P6-D0). */
const appDoor = (st) => st.door === 'app';
/** The door goes along into the flows this one opens. */
const doorArg = (st) => (appDoor(st) ? { door: 'app' } : {});
const titleOfFlow = (st) => (appDoor(st) ? AI_APPS.connect : 'Connect your AI agent');
/**
 * v4.21.1 (P12): what a row of the list says, from the SAME line Setup's tree draws (`line`, left.js), never from
 * what the search for installed apps found. That is said only of an app the tree does not list. Pure.
 */
export function pickWord(h, line) {
  const live = liveOf(h);
  if (!line) return live ? LIVE[live] : FOUND[h.detected] || '';
  if (line.connected) return live ? LIVE[live] : 'connected';
  const w = line.lost ? LEFT_WORDS.lostLine : line.word;
  return w.charAt(0).toLowerCase() + w.slice(1);
}
const labelClean = (l) => String(l || '').replace(/ \(chat\)$/, '');

/**
 * The picker (A11): the automatic harnesses (found ones first, with what
 * "found" means), then ONE "Custom agent harness" row; a custom harness found
 * here is listed by name as "(custom)". `lines` = the agents' lines of Setup's
 * tree (leftModel(…).agents). Pure.
 */
export function pickList(list, chosen, lines) {
  const lineOf = (h) => (Array.isArray(lines) ? lines : []).find((l) => l && l.kind === 'agent' && l.harness === h.id);
  const rows = (Array.isArray(list) ? list : []).filter((h) => h && typeof h.id === 'string');
  const isAuto = (h) => (typeof h.automatic === 'boolean' ? h.automatic : AUTOMATIC.indexOf(h.id) !== -1);
  const auto = rows.filter((h) => h.id !== CUSTOM_ID && isAuto(h));
  const rank = (h) => (liveOf(h) === 'inUseNow' ? 0 : liveOf(h) === 'openNow' ? 1 : h.detected === 'running' ? 2 : h.detected === 'installed' ? 3 : h.detected === 'used' ? 4 : 9);
  auto.sort((a, b) => rank(a) - rank(b));
  const customFound = rows.filter((h) => h.id !== CUSTOM_ID && !isAuto(h) && (h.detected || liveOf(h)));
  const word = (h) => pickWord(h, lineOf(h));
  const pick = typeof chosen === 'string' && (rows.some((h) => h.id === chosen) || chosen === CUSTOM_ID) ? chosen
    : (auto.find((h) => rank(h) < 9) || auto[0] || { id: null }).id;
  return {
    auto: auto.map((h) => ({ id: h.id, label: labelClean(h.label), word: word(h), found: rank(h) < 9 })),
    custom: customFound.map((h) => ({ id: h.id, label: /\(custom\)$/.test(labelClean(h.label)) ? labelClean(h.label) : labelClean(h.label) + ' (custom)', word: word(h) })),
    chosen: pick,
    chosenLabel: pick === CUSTOM_ID ? CUSTOM_LABEL : pick ? labelClean((rows.find((h) => h.id === pick) || {}).label || pick) : null,
    isCustom: pick === CUSTOM_ID || customFound.some((h) => h.id === pick),
    extension: (rows.find((h) => h.id === 'claude-desktop') || {}).extension || null,
  };
}

function pickRow(h, chosen, ic) {
  return optionButton({ cls: 'su-opt', radio: true, on: h.id === chosen, id: 'su-h-' + String(h.id).replace(/[^A-Za-z0-9_-]/g, '-'), act: 'harness', value: h.id,
    inner: '<span class="su-radio" aria-hidden="true"></span>' + icon(ic || 'harness', { size: 16 }) + '<b>' + esc(h.label) + '</b>' + (h.word ? '<span>' + esc(h.word) + '</span>' : '') });
}

function step1(st, ctx) {
  const app = appDoor(st);
  const lines = leftModel(ctx.overview).agents;
  const pk = pickList(st.harnesses, st.harness, lines);
  const which = app ? AI_APPS.which : 'Which agent harness?';
  const phone = lines.find((l) => l.key === PHONE_ID);
  const list = '<div class="su-pick" role="radiogroup" aria-label="' + which + '">' +
    (st.harnesses === null ? '<p class="su-lead su-pad" aria-busy="true">' + (app ? 'Looking for apps on this computer…' : 'Looking for agent harnesses on this computer…') + '</p>'
      : pk.auto.map((h) => pickRow(h, pk.chosen)).join('') + pk.custom.map((h) => pickRow(h, pk.chosen)).join('') +
        // v4.21.1 (P11): from Your brain, Claude and ChatGPT on a phone and the web are a choice like any other.
        (app ? pickRow({ id: PHONE_ID, label: PHONE_WORDS.title, word: (phone && phone.connected ? 'connected · ' : '') + PHONE_WORDS.sub }, pk.chosen, 'phone') : '') +
        pickRow({ id: CUSTOM_ID, label: app ? 'Another app' : CUSTOM_LABEL, word: app ? 'by a prompt' : 'any other one, by a prompt' }, pk.chosen)) + '</div>';
  const role = st.role || null;
  let build = '';
  if (role === 'build') {
    const projects = Array.isArray(st.projects) ? st.projects : null;
    const value = st.domain && st.project ? st.domain + '/' + st.project : '';
    build = '<div class="su-build"><div class="su-pick su-pick-proj" role="radiogroup" aria-label="Project"><p class="su-ph">Project</p>' +
      (projects === null ? '<p class="su-lead su-pad" aria-busy="true">Reading your projects…</p>' : projects.map((p) => {
        const v = p.domain + '/' + p.project;
        const on = v === value;
        return optionButton({ cls: 'su-opt', radio: true, on, id: 'su-p-' + v.replace(/[^A-Za-z0-9_-]/g, '-'), act: 'project-pick', value: v,
          inner: '<span class="su-radio" aria-hidden="true"></span>' + icon('project', { size: 16 }) + '<b>' + esc(p.project) + '</b>' + (ctx.pro ? '<span>' + esc(p.domain) + '</span>' : '') });
      }).join('')) + '</div></div>';
  }
  let team = '';
  if (role === 'team') {
    const r = st.invite && st.invite.result;
    team = '<div class="su-build"><label class="su-field-k" for="su-invite">Invite</label>' +
      '<div class="su-field"><input type="text" class="cur-input su-invite" id="su-invite" autocomplete="off" spellcheck="false" placeholder="Paste the invite here" value="' + esc((st.invite && st.invite.text) || '') + '">' +
      button({ kind: 'secondary', size: 'sm', label: 'Read the invite', id: 'su-invite-read', attrs: { 'data-su-act': 'invite' } }) + '</div>' +
      (r ? (r.ok === false ? refusalHtml(r.words || { simple: 'The invite could not be read.' }, ctx.pro) : '<p class="su-now" data-never-pro>' + esc((ctx.pro ? (r.words || {}).pro : (r.words || {}).simple) || '') + '</p>') : '') +
      '</div>';
  }
  const cards = pk.isCustom ? '' : '<div class="su-cards" role="radiogroup" aria-label="What for?">' + ROLES.map((r) =>
    choiceCard({ id: 'su-role-' + r.id, act: 'role', value: r.id, on: role === r.id, title: r.title, line: app && r.id === 'knowledge' ? AI_APPS.knowledge : r.line }) + (r.id === 'build' ? build : r.id === 'team' ? team : '')).join('') + '</div>';
  const ask = (label, body) => '<div class="su-which">' + drawerSection({ label, body }) + '</div>';
  return railHtml(titleOfFlow(st), CONNECT_STEPS, 1) +
    (app ? '' : '<p class="su-gloss" data-su-gloss>' + esc(GLOSS_AGENT_HARNESS) + '</p>') +
    ask(which, list) +
    // v4.21.0 (WP5): Claude and ChatGPT on a phone and the web have their own row, Claude & ChatGPT (flows/phone.js).
    (app ? '' : '<p class="su-line su-phone-door">Claude or ChatGPT on your phone or the web? ' + linkButton({ label: 'Set up Claude & ChatGPT', id: 'su-phone-door', attrs: { 'data-su-act': 'phone' } }) + '</p>') +
    (cards ? ask('What for?', cards) : '<p class="su-line" data-never-pro>' + (app ? 'This app' : 'A custom agent harness') + ' is connected by a prompt you copy into it. Continue to get it.</p>') +
    (st.fault ? refusalHtml(st.fault, false) : '') +
    mainActs({ label: st.busy ? 'Checking…' : 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'continue' }, disabled: !!st.busy });
}

function step2(st, ctx) {
  const pro = ctx.pro;
  const label = st.label || 'it';
  if (st.planError) {
    return railHtml(titleOfFlow(st), CONNECT_STEPS, 2) + refusalHtml(st.planError, pro) +
      mainActs({ label: 'Preview again', id: 'su-replan', attrs: { 'data-su-act': 'continue' } });
  }
  const pm = planModel(st.plan, label, pro);
  // v4.21.1 (P14): Connect is withheld: the reason and the one thing to do stand where the button would be.
  const blocked = blockedOf(st.plan);
  const rows = pm.rows.map((r, i) => {
    const sub = pro && r.display && !r.refused ? (r.sub ? r.sub : r.display) : r.sub;
    const row = r.icon ? { icon: r.icon, title: r.title, sub } : { kind: r.kind, title: r.title, sub, unseen: r.unseen, word: r.word };
    if (r.refused && r.upload) row.extraHtml = skillButtonsHtml();
    else if (r.refused) row.action = { kind: 'secondary', label: 'Copy the setup prompt', id: 'su-copy-plan-' + i, attrs: { 'data-su-act': 'copy', 'data-su-copy': 'prompt' } };
    return row;
  }).filter((_, i) => !blocked || !/^mcp:/.test(pm.rows[i].id));
  const grp = rows.length ? drawerGroup({ label: blocked ? 'Once it is connected' : 'On this computer', route: pm.os, rows }) : '';
  const lines = (pm.backup ? '<p class="su-line su-backup-note" data-never-pro>' + esc(pm.backup) + '</p>' : '') +
    (pm.repo ? '<p class="su-line su-repo-note" data-never-pro>' + esc(pm.repo) + '</p>' : '') +
    (pm.restart ? '<p class="su-line su-restart-note" data-never-pro>' + esc(pm.restart) + '</p>' : '') +
    (pm.refused - pm.uploads > 0 ? '<p class="su-line su-refusal-note" data-never-pro>' + esc(pm.refused - pm.uploads === 1 ? 'One part is not done by The Curator here; Let my agent do it does it.' : (pm.refused - pm.uploads) + ' parts are not done by The Curator here; Let my agent do it does them.') + '</p>' : '');
  // A6: who does it. "Connect it for me" only where the installer can write here.
  const canMe = pm.canConnect;
  const dir = canMe ? (st.dir || 'me') : 'agent';
  const dirs = pm.prompt ? directionsHtml(dir, canMe ? {} : { me: { title: 'Connect it for me', line: pm.nothing ? 'Nothing would change: it is set up already.' : 'Not on this computer: The Curator cannot write this here.' } }) : '';
  const ext = st.harness === 'claude-desktop' && st.extension && st.extension.supported === true
    ? '<p class="su-line" data-never-pro>The Claude app can also take The Curator as a desktop extension, with no need to quit it.</p><p class="su-acts">' +
      button({ kind: 'secondary', size: 'sm', label: 'Use the desktop extension instead', id: 'su-ext', attrs: { 'data-su-act': 'extension' } }) + '</p>' : '';
  if (blocked) {
    return railHtml(titleOfFlow(st), CONNECT_STEPS, 2) + blockedHtml(blocked, { pro, busy: st.busy, same: st.same }) + saidLine(st.copied) + grp +
      pm.glosses.slice(1).map((g) => '<p class="su-gloss" data-su-gloss>' + esc(g) + '</p>').join('') + ext;
  }
  const primary = dir === 'agent'
    ? { label: 'Copy the prompt', icon: 'copy', id: 'su-copy-agent', attrs: { 'data-su-act': 'agent-go' } }
    : canMe ? { label: st.busy ? 'Connecting…' : 'Connect ' + label, id: 'su-connect', attrs: { 'data-su-act': 'apply' }, disabled: !!st.busy }
      : { label: 'Check it now', id: 'su-check', attrs: { 'data-su-act': 'check' } };
  const adds = pm.adds.map((a, i) => renderFoldRow({ key: 'su-add-' + i, open: true, label: 'Added to ' + a.file, meta: 'the rest of the file is not touched', hostClass: 'su-fold',
    bodyHtml: '<pre class="su-pre">' + esc(a.text) + '</pre>' })).join('');
  return railHtml(titleOfFlow(st), CONNECT_STEPS, 2) +
    '<p class="su-plan-line" data-never-pro>' + esc(pm.nothing ? label + ' is already set up on this computer. Nothing would change.' : pm.line) + '</p>' +
    (pro && pm.proLine ? '<p class="su-pro-detail">' + esc(pm.proLine) + '</p>' : '') +
    grp + pm.glosses.map((g) => '<p class="su-gloss" data-su-gloss>' + esc(appDoor(st) ? g.replace('the agent harness', 'the app') : g) + '</p>').join('') + lines + dirs + ext +
    (st.applyError ? refusalHtml(st.applyError, pro) : '') +
    saidLine(st.copied) +
    mainActs(primary) +
    (pro && pm.command ? '<pre class="su-pre">' + esc(pm.command) + '</pre>' : '') + (pro && dir === 'agent' && pm.prompt ? '<pre class="su-pre su-pre-prompt">' + esc(pm.prompt) + '</pre>' : '') + adds;
}

function step3(st, ctx) {
  const pro = ctx.pro;
  const label = st.label || 'it';
  const out = st.outcome ? outcomeModel(st.outcome, pro, label) : null;
  const cm = checklistModel(st.checklist, label, pro);
  const outcome = out ? outcomeHtml(out.kind === 'error' ? 'error' : out.kind === 'needs-you' ? 'needs-you' : 'ready', out.line) +
    (out.rows.length ? drawerGroup({ label: 'Not done', rows: out.rows.map((r, i) => ({ kind: r.kind, title: r.title, sub: r.sub, word: r.word,
      action: r.upload ? undefined : r.part === 'mcp' && st.harness === 'claude-desktop' ? { kind: 'secondary', label: SETUP_WORDS.checkAgain, id: 'su-check-again', attrs: { 'data-su-act': 'continue' } }
        : { kind: 'secondary', label: 'Copy the setup prompt', id: 'su-copy-out-' + i, attrs: { 'data-su-act': 'copy', 'data-su-copy': 'prompt' } } })) }) : '') : '';
  const agentLine = st.dir === 'agent' && !st.outcome ? '<p class="su-line" data-never-pro>Paste the prompt into ' + esc(label) + '. This list turns green when ' + esc(label) + ' first calls The Curator.</p>' : '';
  const rows = cm.rows.map((r) => ({ kind: r.kind, title: r.title, sub: r.sub, unseen: r.state === 'unknown', word: r.word,
    ...(r.download ? { extraHtml: skillButtonsHtml(r.download) } : {}),
    action: r.download ? undefined : r.copy ? { kind: 'secondary', label: r.copy.label, id: 'su-copy-row-' + String(r.id).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: { 'data-su-act': 'copy', 'data-su-copy': 'row:' + r.id } } : undefined }));
  const grp = rows.length ? drawerGroup({ label: label + ' on this computer', route: 'checks itself', rows }) : '<p class="su-lead"' + (st.pollEnded ? '' : ' aria-busy="true"') + '>' + (st.pollEnded ? 'Not seen yet.' : SETUP_WORDS.checking) + '</p>';
  const ended = st.pollEnded && !cm.allReady ? '<p class="su-line su-poll-ended" data-never-pro>Stopped checking after 10 minutes.</p><p class="su-acts">' +
    button({ kind: 'secondary', size: 'sm', label: SETUP_WORDS.checkAgain, id: 'su-poll-again', attrs: { 'data-su-act': 'poll-again' } }) + '</p>' : '';
  const tryIt = cm.tryIt ? '<div class="su-try" data-never-pro>' + icon('spark', { size: 16 }) + '<p><b>Try it.</b> ' + esc(cm.tryIt.line) + '</p>' +
    button({ kind: 'secondary', size: 'sm', label: 'Copy', icon: 'copy', id: 'su-copy-try', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'try' } }) + '</div>' : '';
  const undo = undoHtml(st, pro, label);
  return railHtml(titleOfFlow(st), CONNECT_STEPS, 3, cm.allReady) + outcome + agentLine + grp + ended + tryIt +
    (cm.nowYouCan ? '<p class="su-now" data-never-pro>' + esc(cm.nowYouCan) + '</p>' : '') +
    saidLine(st.copied) + undo +
    '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: appDoor(st) ? AI_APPS.another : 'Connect another agent harness', id: 'su-another', attrs: { 'data-su-act': 'another' } }) +
      undoButton(st) + '</p>';
}

/**
 * v4.17.1 (UI2, A31 03a): the card's own body — what changes (one sentence per
 * part, Pro adds where), the copy/Undo/restart line, ONE "Connect", and "Let
 * my agent do it" as one quiet link. The same plan and apply as step 2.
 */
export function cardBody(st, ctx) {
  const pro = !!(ctx && ctx.pro);
  const label = st.label || 'it';
  if (st.planError) return cardChangesHtml({ error: st.planError, pro });
  if (!st.plan) return cardChangesHtml({ loading: true });
  const pm = planModel(st.plan, label, pro);
  const blocked = blockedOf(st.plan);
  if (blocked) {
    const later = { items: st.plan.items.filter((it) => it && it.part !== 'mcp') };
    return blockedHtml(blocked, { pro, busy: st.busy, same: st.same, card: true }) + cardChangesHtml({ pro, lines: changeLines(later, pro), download: pm.uploads ? skillButtons() : null, said: st.copied });
  }
  return cardChangesHtml({
    pro, lines: changeLines(st.plan, pro),
    note: [pm.canConnect ? pm.backup : '', pm.canConnect ? pm.restart : ''].filter(Boolean).join(' '),
    nothing: pm.nothing ? label + ' is already set up on this computer. Nothing would change.' : '',
    verb: pm.canConnect ? { label: 'Connect', id: 'su-card-do', act: 'apply', busy: st.busy, busyLabel: 'Connecting…' } : null,
    download: pm.uploads ? skillButtons() : null,
    agent: pm.prompt && !pm.nothing ? { id: 'su-card-agent', act: 'agent-go' } : null,
    applyError: st.applyError, said: st.copied,
  });
}

/** The Connect head while step 3 is open (UX1 item 2): it follows the rows, never the server alone. */
export function connectHead(st, pro) {
  if (!st || st.step !== 3) return null;
  const who = st.label || '';
  if (st.undo && st.undo.result && st.undo.result.ok !== false) return { who, kind: 'off', word: 'Not connected' };
  if (!st.checklist) return { who, kind: 'working', word: 'Checking…' };
  const cm = checklistModel(st.checklist, who || 'it', pro);
  if (!cm.rows.length) return { who, kind: 'working', word: 'Checking…' };
  if (cm.left === 0) return { who, kind: 'ready', word: 'Connected' };
  return { who, kind: 'waiting', word: cm.left === 1 ? 'step left' : 'steps left', count: cm.left };
}

function checklistUrl(st) {
  const role = st.role === 'team' ? 'knowledge' : st.role || 'knowledge';
  let q = 'harness=' + encodeURIComponent(st.harness) + '&role=' + encodeURIComponent(role);
  if (role === 'build' && st.domain && st.project) q += '&domain=' + encodeURIComponent(st.domain) + '&project=' + encodeURIComponent(st.project);
  if (st.since) q += '&since=' + encodeURIComponent(st.since);
  return '/api/setup/connect/checklist?' + q;
}

const timers = new WeakMap();
function stopPoll(st) { const t = timers.get(st); if (t) { clearTimeout(t); timers.delete(st); } }

/** Poll the checklist (every 3 s, 15 s after 2 minutes) while step 3 is on screen. */
export function pollChecklist(st, api, now) {
  stopPoll(st);
  if (st.step !== 3 || !st.harness) return;
  const run = async () => {
    timers.delete(st);
    if (!api.isCurrent(st) || st.step !== 3) return;
    const j = await api.get(checklistUrl(st)).catch(() => null);
    if (!api.isCurrent(st) || st.step !== 3) return;
    if (j && j.ok !== false && Array.isArray(j.rows)) {
      const was = st.checklist ? checklistModel(st.checklist, st.label).proven : false;
      st.checklist = j;
      st.copyTexts.try = j.tryIt && j.tryIt.ask ? j.tryIt.ask : '';
      for (const r of j.rows) if (r && r.copyStep && r.copyStep.text) st.copyTexts['row:' + r.id] = r.copyStep.text;
      const m = checklistModel(j, st.label);
      if (m.proven && !was) api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: st.flowId || 'connect' });
      api.render();
      if (m.allReady) return;
    }
    if (api.hidden()) return;
    // E8: the poll ends after 10 minutes; the step says so and offers Check again.
    if (pollEnded(Math.max(st.pollFrom || 0, st.sinceMs || 0) || Date.now(), Date.now())) { st.pollEnded = true; api.render(); return; }
    timers.set(st, setTimeout(run, pollDelay(st.sinceMs || Date.now(), Date.now())));
  };
  st.pollEnded = false;
  if (now) run(); else timers.set(st, setTimeout(run, pollDelay(st.sinceMs || Date.now(), Date.now())));
}

function labelOf(st, id) {
  if (id === CUSTOM_ID) return CUSTOM_LABEL;
  const h = (st.harnesses || []).find((x) => x.id === id);
  return h ? labelClean(h.label) : id;
}

async function plan(st, api) {
  st.fault = connectFault(st);
  if (st.fault) { api.render(); return; }
  if (st.role === 'team' && !(st.invite && st.invite.result && st.invite.result.ok !== false)) { st.fault = 'Read the invite first, or choose Knowledge.'; api.render(); return; }
  const was = st.step === 2 && st.plan ? blockedOf(st.plan) : null;
  st.busy = true; st.planError = null; st.applyError = null; api.render();
  const j = await api.post('/api/setup/connect/plan', planBody(st)).catch(() => null);
  st.busy = false;
  st.label = labelOf(st, st.harness);
  st.step = 2; st.canBack = true;
  if (j && j.ok !== false) { st.plan = j; st.copyTexts.prompt = (j.otherWays && j.otherWays.prompt) || ''; st.copyTexts.command = (j.otherWays && j.otherWays.command) || ''; }
  else { st.plan = null; st.planError = j && j.words ? j.words : { simple: 'The Curator could not work out what to change, so it changed nothing.' }; }
  const now = blockedOf(st.plan);
  st.same = !!(was && now && was.code === now.code);
  if (now && now.next === 'hand' && !st.copyTexts.entry) {
    const e = await api.get('/api/mcp/claude-config').catch(() => null);
    if (e && e.mcpServers && typeof e.mcpServers === 'object') st.copyTexts.entry = JSON.stringify({ mcpServers: e.mcpServers }, null, 2);
  }
  api.render();
  api.focus('su-connect') || (now && (api.focus('su-check-again') || api.focus('su-connect-quit') || api.focus('su-copy-entry'))) || (was && api.focus('su-card-do')) || api.focus('su-copy-agent') || api.focus('su-check') || api.focus('su-replan');
}

async function apply(st, api) {
  if (!st.plan || !st.plan.token || st.busy) return;
  st.busy = true; st.applyError = null; api.render();
  const j = await api.post('/api/setup/connect/apply', { token: st.plan.token }).catch(() => null);
  st.busy = false;
  if (j && j.ok !== false) {
    st.outcome = j; st.runId = j.runId || null;
    st.changed = outcomeModel(j, false).changed;
    st.since = j.writtenAt || new Date().toISOString(); st.sinceMs = Date.parse(st.since) || Date.now();
    st.step = 3; st.checklist = null; st.undo = null;
    api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: st.flowId || 'connect' });
    if (st.card) return;   // the wire turned it into the outcome line (with Undo) and the next card
    api.render(); api.focus('su-title');
    pollChecklist(st, api, true);
  } else {
    st.applyError = j && j.words ? j.words : { simple: 'Nothing was changed.' };
    api.render();
  }
}

export const flow = {
  id: 'connect',
  steps: CONNECT_STEPS,
  init(t) {
    const a = t.args || {};
    const st = { flowId: t.flow || 'connect', step: 1, harnesses: null, harness: a.harness || null, role: a.role || null, domain: a.domain || null, project: a.project || null,
      projects: null, invite: null, plan: null, planError: null, applyError: null, busy: false, outcome: null, runId: null, since: null, sinceMs: 0,
      checklist: null, undo: null, label: null, canBack: false, fault: null, copied: null, changed: null, dir: 'me', extension: null, copyTexts: {} };
    if (t.flow === 'chat-app') { st.door = 'app'; st.harness = 'claude-desktop'; st.role = 'knowledge'; }
    if (t.flow === 'harness' && !st.role) st.role = a.domain && a.project ? 'build' : null;
    // v4.17.1 (A31, ≤3 presses): a card's "Connect…" knows the harness — straight to its preview.
    if (a.auto === true && st.harness) { st.auto = true; st.role = st.role || 'knowledge'; }
    // v4.17.1 (UI2): inside a card, the simple body (cardBody), never the steps.
    if (a.card === true && st.harness) { st.card = true; st.auto = true; st.role = st.role || 'knowledge'; }
    // A door at step 3 (the extension's "I pressed Install"): straight to the live checklist.
    if (t.step === 3 && st.harness) { st.step = 3; st.role = st.role || 'knowledge'; st.dir = 'agent'; st.since = new Date().toISOString(); st.sinceMs = Date.now(); }
    return st;
  },
  async load(st, api) {
    if (!st.harnesses) {
      const j = await api.get('/api/setup/connect/harnesses').catch(() => null);
      st.harnesses = j && Array.isArray(j.harnesses) ? j.harnesses : [];
      const pk = pickList(st.harnesses, st.harness);
      if (!st.harness) st.harness = pk.chosen;
      st.extension = pk.extension;
      st.label = st.label || (st.harness ? labelOf(st, st.harness) : null);
      api.render();
      if (st.step === 3) pollChecklist(st, api, true);
    }
    if (st.role === 'build' && !st.projects) await loadProjects(st, api);
    if (st.auto && st.step === 1 && !st.plan) { st.auto = false; await plan(st, api); }
  },
  /** The page's title in the narrow panel ('' = the section's own). */
  titleOf: (st) => (appDoor(st) ? AI_APPS.connect : ''),
  /** Nothing would change: the need this was opened from is over. */
  settled: (st) => !!st.plan && !st.outcome && planModel(st.plan, st.label || '', false).nothing,
  /** The one Back (the crumb's): the press that goes a step back, or null on the first step. */
  back(st) { return st.card || st.step !== 2 ? null : 'back'; },
  html(st, ctx) {
    if (st.card) return cardBody(st, ctx);
    if (st.step === 2) return step2(st, ctx);
    if (st.step === 3) return step3(st, ctx);
    return step1(st, ctx);
  },
  async press(act, el, st, api) {
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : null;
    switch (act) {
      case 'harness':
        if (v === PHONE_ID) { api.open({ section: 'connect', item: 'phone', flow: 'phone' }); return; }
        st.harness = v; st.fault = null;
        if (pickList(st.harnesses, v).isCustom) { api.open({ section: 'connect', flow: 'custom', args: { ...(v === CUSTOM_ID ? {} : { name: labelOf(st, v) }), ...doorArg(st) } }); return; }
        api.render(); return;
      case 'role': st.role = v; st.fault = null; api.render(); if (v === 'build' && !st.projects) loadProjects(st, api); return;
      case 'project-pick': { const [d, p] = String(v || '').split('/'); if (d && p) { st.domain = d; st.project = p; st.fault = null; api.render(); } return; }
      case 'invite': {
        const text = String(api.value('su-invite') || '').trim();
        st.invite = { text, result: null };
        st.invite.result = text ? await api.post('/api/setup/connect/invite', { invite: text }).catch(() => null) || { ok: false, words: { simple: 'The invite could not be read.' } }
          : { ok: false, words: { simple: 'Paste the invite first.', pro: 'Empty invite.' } };
        api.render(); return;
      }
      case 'phone': api.open({ section: 'connect', item: 'phone', flow: 'phone' }); return;
      case 'continue': if (pickList(st.harnesses, st.harness).isCustom) { api.open({ section: 'connect', flow: 'custom', args: doorArg(st) }); return; } await plan(st, api); return;
      case 'back': stopPoll(st); st.step = 1; st.plan = null; st.planError = null; st.applyError = null; st.copied = null; api.render(); api.focus('su-continue'); return;
      case 'direction': st.dir = v === 'agent' ? 'agent' : 'me'; api.render(); return;
      case 'apply': await apply(st, api); return;
      case 'agent-go': {
        const ok = await api.copy(st.copyTexts.prompt || '');
        st.copied = ok ? 'Copied. Paste it into ' + (st.label || 'your agent harness') + '.' : 'Could not copy here. Turn on Pro view to see the prompt and copy it yourself.';
        if (st.card) { api.render(); return; }
        // D10: the button says "Copied ✓" on itself first; then the checklist takes its place.
        const at = st.step;
        if (ok) await new Promise((r) => setTimeout(r, 2000));
        if (st.step !== at) return;   // the person moved on meanwhile
        if (ok) { st.step = 3; st.dir = 'agent'; st.since = new Date().toISOString(); st.sinceMs = Date.now(); st.checklist = null; api.render(); pollChecklist(st, api, true); return; }
        api.render(); return;
      }
      case 'check': st.step = 3; st.since = null; st.sinceMs = Date.now(); st.pollFrom = 0; st.outcome = null; api.render(); pollChecklist(st, api, true); return;
      case 'poll-again': st.pollFrom = Date.now(); st.pollEnded = false; api.render(); pollChecklist(st, api, true); return;
      case 'extension': api.open({ section: 'connect', item: 'harness:claude-desktop', flow: 'extension', args: doorArg(st) }); return;
      case 'copy': {
        const key = el.getAttribute('data-su-copy') || '';
        const ok = await api.copy(st.copyTexts[key] || '');
        st.copied = ok ? 'Copied. Paste it into ' + (st.label || 'your agent harness') + '.' : 'Could not copy here. Turn on Pro view to see the text and copy it yourself.';
        api.render(); return;
      }
      case 'download-skills': downloadSkill(el, st, api); return;
      case 'another': stopPoll(st); api.open({ section: 'connect', flow: appDoor(st) ? 'chat-app' : 'connect', args: {} }); return;
      case 'undo-plan': case 'undo-keep': await undoPress(act, st, api); return;
      case 'undo-go': {
        await undoPress(act, st, api, { section: 'connect', item: 'harness:' + st.harness, flow: 'undo' });
        if (!st.runId) st.outcome = null;
        api.render(); pollChecklist(st, api, true); return;
      }
      default: return;
    }
  },
  /** The wire stops the poll when the flow leaves the screen. */
  stop(st) { stopPoll(st); },
  resume(st, api) { if (st.step === 3) pollChecklist(st, api, true); },
};

/**
 * Every project on this computer, as {domain, project} — the ONE read Setup
 * makes for a project list (this flow and Setup's "New project"). The list
 * route is GET /api/memory; /api/memory/projects is a PROJECT named
 * "projects" (it answered 404 in the v4.17.0 gate).
 */
export const PROJECT_LIST_URL = '/api/memory';
export async function listProjects(get) {
  const j = await Promise.resolve().then(() => get(PROJECT_LIST_URL)).catch(() => null);
  return j && Array.isArray(j.projects) ? j.projects.filter((p) => p && p.domain && p.project).map((p) => ({ domain: p.domain, project: p.project })) : [];
}

async function loadProjects(st, api) {
  st.projects = await listProjects(api.get);
  if (!st.project && st.projects[0]) { st.domain = st.projects[0].domain; st.project = st.projects[0].project; }
  api.render();
}

// views/setup/flows/team-join.js — JOIN A TEAM PROJECT (v4.19.0, contract
// v4190 §1.3, §6; pictures 04a–04d).
//
// Two doors: the invite code somebody sent (Setup's own line; up to three
// steps), or a project found in a Shared Brain this computer is in already
// ({connection, key}; the last step only).
//   1 Invitation     read as it is pasted, also out of the whole message
//   2 GitHub token   team-parts.js; the ways forward when GitHub says no
//   3 What you share exactly what leaves this computer, and where the copy goes
// Joining starts no work. Undo for 30 days is the team's own route.
//
// Writes: POST /api/team/connect, /join, and /:domain/:project/undo.

import { button } from '../../../shared/button.js';
import { drawerCard, drawerCards } from '../../../shared/drawer.js';
import { notice } from '../../../shared/notice.js';
import { icon } from '../../../shared/icons.js';
import { CHECK_AGAIN } from '../../../shared/verbs.js';
import { TEAM_JOIN, TEAM_NO_ACCESS, TEAM_SETUP, TEAM_START, joinList } from '../../../shared/words.js';
import { esc, fieldHtml, mainActs, optionButton, outcomeHtml, railHtml } from './common.js';
import { stack, lead, line, note, acts, handoffRow, TOKEN_FIELD, str, arr, refusal, errorHtml, tokenStepHtml, checkPlace, sendToken, nameField, accountRow, sharedPress, followField } from './team-parts.js';

const CODE_RE = /sbi_[A-Za-z0-9_-]+/;
/** The invite code in what was pasted: the code alone, or the whole message around it. Pure. */
export function codeIn(text) { const m = CODE_RE.exec(String(text || '')); return m ? m[0] : ''; }
/** The Shared Brain an invite code WITHOUT a project is for (an invitation from before Team projects), or ''. Pure. */
export function brainOnlyInvite(code) {
  try {
    const bin = atob(String(code).slice(4).replace(/-/g, '+').replace(/_/g, '/'));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return o && typeof o === 'object' && typeof o.repo === 'string' && !o.team_project && typeof o.name === 'string' ? o.name.trim().slice(0, 80) : '';
  } catch { return ''; }
}

/** The agent harnesses connected on this computer, and its name (the overview's own facts). Pure. */
export function hereFacts(ov) {
  const s = ov && Array.isArray(ov.sections) ? ov.sections.find((x) => x && x.id === 'connect') : null;
  const names = arr(s && s.items).filter((i) => i && i.state === 'ready').map((i) => (i.title && i.title.simple) || '').filter(Boolean);
  return { agents: joinList(names) || 'Your agents', computer: (ov && ov.computer && str(ov.computer.name)) || 'this computer' };
}
const ref = (st) => (st.code ? { invite: st.code } : { key: st.key });
const took = (st) => !!(st.found && st.found.existing && st.found.existing === st.domain + '/' + st.found.slug);

async function preview(st, api, body) {
  const my = ++st.seq;
  st.busy = true; st.error = null; st.old = ''; api.render();
  const j = await api.post('/api/team/join/preview', body).catch(() => null);
  if (my !== st.seq) return false;
  st.busy = false;
  if (!j || j.ok !== true) {
    st.found = null;
    if (j && j.reason === 'invalid-key' && body.invite) st.old = brainOnlyInvite(body.invite);
    // Found in a Shared Brain a moment ago, and not there any more: there is no invite code to complete.
    const gone = !!(j && j.reason === 'invalid-key' && body.key);
    st.error = st.old ? null : gone ? { simple: TEAM_SETUP.notFound('') + ' ' + TEAM_SETUP.notFoundLine } : Object.assign(refusal(j), { reason: j && j.reason });
    api.render();
    return false;
  }
  st.found = j;
  if (j.connected) { st.connection = j.connected; st.connectedRepo = j.brain.repo; }
  if (!st.domain || arr(j.domains).indexOf(st.domain) === -1) st.domain = j.domain || '';
  api.render();
  return true;
}

function step1(st) {
  const f = st.found;
  return lead(TEAM_JOIN.pasteCode) + fieldHtml({ id: 'su-team-code', label: 'Invite code', value: st.typed }) +
    (f ? outcomeHtml('ready', TEAM_JOIN.found(f.project.name, f.brain.label).replace(/^✓ /, '')) : '') +
    (st.old ? notice({ tone: 'attention', title: TEAM_SETUP.brainInvite(st.old), line: TEAM_SETUP.brainInviteAct }) + acts(button({ kind: 'secondary', size: 'sm', label: TEAM_SETUP.openTeamBrain, id: 'su-team-brain', attrs: { 'data-su-act': 'team-brain' } })) : '') +
    errorHtml(st) + (f && f.joined ? notice({ tone: 'info', title: TEAM_SETUP.alreadyIn }) : note('info', TEAM_JOIN.emailNote)) +
    (f && f.joined ? openProject() : mainActs({ label: st.busy ? 'Reading…' : 'Continue', id: 'su-team-next', disabled: !!st.busy, attrs: { 'data-su-act': 'team-next' } }));
}
const openProject = () => '<p class="su-acts su-acts-main">' + button({ kind: 'primary', label: TEAM_SETUP.openProject, id: 'su-team-open', attrs: { 'data-su-act': 'team-open' } }) + '</p>';

function step3(st, ctx) {
  const f = st.found;
  if (!f) return st.error ? errorHtml(st) + mainActs({ label: TEAM_NO_ACCESS.tryAgain, id: 'su-team-again', attrs: { 'data-su-act': 'team-again' } }) : '<p class="su-lead" aria-busy="true">Reading the project…</p>';
  if (f.joined) return stack(notice({ tone: 'info', title: TEAM_SETUP.alreadyIn })) + openProject();
  const here = hereFacts(ctx && ctx.overview);
  // EVERYTHING that leaves, before the press (composeMember and composeTeamProject in src/brain/team-view.js); Simple and Pro alike.
  const goes = [{ icon: 'harness', title: TEAM_JOIN.agentTitle(here.agents, here.computer), sub: TEAM_JOIN.agentDetail },
    { icon: 'markdown', title: TEAM_JOIN.tasksTitle, sub: TEAM_JOIN.tasksDetail }, handoffRow(st.handoffs), accountRow(st), { icon: 'page', title: TEAM_JOIN.numbersTitle, sub: TEAM_JOIN.numbersDetail }];
  const stays = [{ icon: 'markdown', title: TEAM_JOIN.privateTitle }, { icon: 'domain', title: TEAM_JOIN.copyTitle, sub: st.domain ? TEAM_JOIN.copyDetail(st.domain) : TEAM_SETUP.noDomain,
    action: st.domain ? { kind: 'quiet', label: TEAM_JOIN.change, id: 'su-team-domain', attrs: { 'data-su-act': 'team-change', 'data-su-value': 'domain' } } : { kind: 'secondary', label: TEAM_SETUP.newDomain, id: 'su-team-new-domain', attrs: { 'data-su-act': 'team-new-domain' } } }];
  const pick = st.picking ? '<div class="su-pick" role="radiogroup" aria-label="' + esc(TEAM_SETUP.whichDomain) + '"><p class="su-ph">' + esc(TEAM_SETUP.whichDomain) + '</p>' +
    arr(f.domains).map((d) => optionButton({ cls: 'su-opt', radio: true, on: d === st.domain, id: 'su-team-d-' + d.replace(/[^A-Za-z0-9_-]/g, '-'), act: 'team-domain', value: d, inner: '<span class="su-radio" aria-hidden="true"></span>' + icon('domain', { size: 16 }) + '<b>' + esc(d) + '</b>' })).join('') + '</div>' : '';
  const same = took(st) ? '<div class="su-pick" role="group" aria-label="' + esc(TEAM_SETUP.sameName) + '"><p class="su-ph">' + esc(TEAM_SETUP.sameName) + '</p><label class="su-opt su-opt-stack"><input type="checkbox" class="cur-check" id="su-team-use" data-su-act="team-use"' + (st.useExisting ? ' checked' : '') + '>' +
    '<span class="su-opt-text"><b>' + esc(TEAM_SETUP.useIt) + '</b><span>' + esc(TEAM_SETUP.useItDetail) + '</span></span></label></div>' : '';
  const gone = f.seen === false ? notice({ tone: 'attention', title: TEAM_SETUP.notFound(f.project.name), line: TEAM_SETUP.notFoundLine }) + acts(button({ kind: 'secondary', size: 'sm', label: CHECK_AGAIN, id: 'su-team-again', attrs: { 'data-su-act': 'team-again' } })) : '';
  return stack((st.code ? '' : lead(TEAM_JOIN.found(f.project.name, f.brain.label).replace(/^✓ /, '') + '.')) + gone + drawerCards(drawerCard({ brain: 'team', title: TEAM_JOIN.goesHead, bodyHtml: nameField(st), rows: goes }) +
      drawerCard({ icon: 'lock', title: TEAM_JOIN.privateHead, rest: TEAM_JOIN.privateRest, rows: stays })) + pick + same + note('info', TEAM_START.trust()) + note('info', TEAM_JOIN.noWork) + errorHtml(st) +
    (st.domain ? mainActs({ label: st.busy ? 'Joining…' : TEAM_JOIN.button, id: 'su-team-go', disabled: !!st.busy, attrs: { 'data-su-act': 'team-go' } })
      : acts(button({ kind: 'secondary', size: 'sm', label: CHECK_AGAIN, id: 'su-team-recheck', attrs: { 'data-su-act': 'team-again' } }))));
}

export const flow = {
  id: 'team-join',
  title: TEAM_JOIN.title,
  init(t) {
    const a = (t && t.args) || {};
    const door = !!(a.connection && a.key);
    return { joining: true, step: door ? 3 : 1, connection: a.connection || null, key: door ? a.key : '', typed: '', code: '', found: null, old: '', place: null, blocked: null, login: null, connectedRepo: '',
      name: '', nameError: '', handoffs: true, domain: '', picking: false, useExisting: false, busy: false, error: null, done: null, undone: false, seq: 0 };
  },
  async load(st, api) { if (st.key && !st.found) await preview(st, api, { key: st.key, connection: st.connection }); },
  idle: (st) => !!st.done && !st.busy,
  back(st) { return st.done || st.key || st.step === 1 ? null : 'team-back'; },
  input(el, st, api) {
    if (followField(el, st, { 'su-team-name': 'name' })) return;
    if (!el || el.id !== 'su-team-code') return;
    st.typed = String(el.value || '');
    const code = codeIn(st.typed);
    if (code === st.code) return;
    st.code = code; st.found = null; st.error = null; st.old = ''; st.seq++;
    // Read as it is pasted; a half-typed code is not asked about (Continue says what is missing).
    if (code.length >= 40) preview(st, api, { invite: code }); else api.render();
  },
  html(st, ctx) {
    if (st.done) {
      const d = st.done;
      if (st.undone) return stack(outcomeHtml('ready', TEAM_SETUP.putBack));
      return (st.key ? '' : railHtml(TEAM_JOIN.title, TEAM_JOIN.steps, 3, true)) + stack(outcomeHtml('ready', TEAM_SETUP.joined) +
        (d.runId ? acts(button({ kind: 'secondary', size: 'sm', label: TEAM_START.undo, icon: 'undo', id: 'su-team-undo', disabled: !!st.busy, attrs: { 'data-su-act': 'team-undo' } })) : '') +
        errorHtml(st) + (d.waitsFor ? line(TEAM_SETUP.later) : '') + lead(TEAM_SETUP.joinedNext)) + openProject();
    }
    const rail = st.key ? '' : railHtml(TEAM_JOIN.title, TEAM_JOIN.steps, st.step, false);
    return rail + (st.step === 1 ? step1(st) : st.step === 2 ? tokenStepHtml(st) : step3(st, ctx));
  },
  async press(act, el, st, api) {
    if (sharedPress(act, el, st, api)) return;
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : '';
    if (act === 'team-brain') { api.page('sb-join', {}); return; }
    if (act === 'team-new-domain') { api.page('new-domain', {}); return; }
    if (act === 'team-back') { if (st.busy) return; st.error = null; st.step = st.step === 3 && st.place && !st.connection ? 2 : 1; api.render(); return; }
    if (act === 'team-share') { st.handoffs = !st.handoffs; api.render(); return; }
    if (act === 'team-change') { st.picking = !st.picking; api.render(); return; }
    if (act === 'team-domain') { st.domain = v; st.useExisting = false; st.error = null; api.render(); return; }
    if (act === 'team-use') { st.useExisting = !!el.checked; st.error = null; api.render(); return; }
    if (act === 'team-ask') { await api.copy(TEAM_NO_ACCESS.message(st.found ? st.found.project.name : '', st.blocked && st.blocked.login)); return; }
    if (act === 'team-open') {
      const at = st.done ? st.done : st.found && st.found.joined ? { domain: st.found.joined.split('/')[0], project: st.found.joined.split('/')[1] } : null;
      if (at) { api.page('project', { domain: at.domain, project: at.project }); api.open({ section: 'agents-brain', item: 'project:' + at.domain + '/' + at.project }); }
      return;
    }
    if (st.busy) return;
    if (act === 'team-again') { await preview(st, api, st.code ? { invite: st.code } : { key: st.key, connection: st.connection }); return; }
    if (act === 'team-next') {
      if (!st.found) {
        if (!st.code) { st.error = refusal({ reason: 'invalid-key' }); api.render(); api.focus('su-team-code'); return; }
        if (!(await preview(st, api, { invite: st.code }))) { api.focus('su-team-code'); return; }
      }
      if (st.found.joined) return;
      if (st.found.connected) {
        if (st.found.canWrite === false) { st.error = Object.assign(refusal({ reason: 'no-write' }), { replace: true }); api.render(); return; }
        st.step = 3; api.render(); api.focus('su-team-name'); return;
      }
      if (await checkPlace(st, api, st.found.brain.repo)) { st.step = 2; api.render(); api.focus(TOKEN_FIELD); } else api.focus('su-team-next');
      return;
    }
    if (act === 'team-token') {
      if (!(await sendToken(st, api, { invite: st.code }))) return;
      st.step = 3; st.found = null; api.render();
      api.refresh();
      await preview(st, api, { invite: st.code });
      api.focus('su-team-name');
      return;
    }
    if (act === 'team-undo' && st.done) {
      st.busy = true; st.error = null; api.render();
      const j = await api.post('/api/team/' + encodeURIComponent(st.done.domain) + '/' + encodeURIComponent(st.done.project) + '/undo', { runId: st.done.runId }).catch(() => null);
      st.busy = false;
      if (j && j.ok === true) { st.undone = true; api.changed({ section: 'agents-brain', item: 'project:' + st.done.domain + '/' + st.done.project, flow: 'team-join' }); } else st.error = refusal(j);
      api.render(); api.focus('su-level-back');
      return;
    }
    if (act !== 'team-go' || !st.found) return;
    st.nameError = str(st.name) ? '' : TEAM_SETUP.nameMissing;
    if (st.nameError) { api.render(); api.focus('su-team-name'); return; }
    if (took(st) && !st.useExisting) { st.error = { simple: TEAM_SETUP.useItFirst }; api.render(); api.focus('su-team-use'); return; }
    st.busy = true; st.error = null; api.render();
    const j = await api.post('/api/team/join', Object.assign(ref(st), { connection: st.connection, name: str(st.name), domain: st.domain, shareHandoffs: st.handoffs }, took(st) ? { useExisting: true } : {})).catch(() => null);
    st.busy = false;
    if (j && j.ok === true) {
      st.done = { domain: j.domain, project: j.project, runId: j.runId || null, waitsFor: j.waitsFor || null };
      api.changed({ section: 'agents-brain', item: 'project:' + j.domain + '/' + j.project, flow: 'team-join' });
      api.render(); api.focus('su-team-open');
      return;
    }
    if (j && j.reason === 'project-exists' && j.existing) { st.found.existing = j.existing; st.error = { simple: TEAM_SETUP.useItFirst }; } else if (j && j.reason === 'invalid-name') st.nameError = refusal(j).simple;
    else st.error = Object.assign(refusal(j), { reason: j && j.reason, replace: !!(j && /^(team-token-refused|team-no-access|no-write|team-no-connection|own-project)$/.test(j.reason)) });
    api.render(); api.focus(st.nameError ? 'su-team-name' : 'su-team-go');
  },
};

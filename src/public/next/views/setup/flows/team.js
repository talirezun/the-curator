// views/setup/flows/team.js — WORK WITH OTHER PEOPLE (v4.19.0, contract v4190
// §1.3, §6, §14; pictures 02–03c, 08a, 08b). One page of one project, opened
// by its Setup line.
//
// The project is yours alone → START. One step when a Shared Brain is there
// (who, what the team sees, Start); three at most without one: the place on
// GitHub, your GitHub token, what you share. Then the invitation.
// It is a Team project → HOW IT STANDS: the people, who plans, what the team
// sees (the short handoff's switch, the exact text), invite, leave or stop.
// Each decision is a small page with one press and the team's own Undo.
//
// Reads GET /api/team/options, /:d/:p, /invitation, /sent. Writes only the
// presses of /api/team (compare-and-swap with `expect`; a refusal `moved`
// reads again and says so). Nothing here writes a file, and no text of another
// person is drawn except as text.

import { button } from '../../../shared/button.js';
import { drawerCard, drawerCards, drawerFacts, drawerGroup } from '../../../shared/drawer.js';
import { moreInProLine } from '../../../shared/pro.js';
import { notice } from '../../../shared/notice.js';
import { renderFoldRow } from '../../../shared/section.js';
import { sentModel } from './team-sent.js';
import { fmtAge } from '../../../shared/format.js';
import { CHECK_AGAIN } from '../../../shared/verbs.js';
import { PERSON_AS_OF, WAITING_FOR_GITHUB, TEAM_JOIN, TEAM_LEAVE, TEAM_NO_ACCESS, TEAM_PLACE, TEAM_PROJECT, TEAM_REMOVE, TEAM_SEAT, TEAM_SENT, TEAM_SETUP, TEAM_START, TEAM_TOKEN_REASONS, personLabel, refusalWords, repoQ, teamTrouble } from '../../../shared/words.js';
import { copyButton } from '../level.js';
import { choiceCard, esc, fieldHtml, mainActs, optionButton, outcomeHtml, railHtml, refusalHtml } from './common.js';
import { stack, lead, line, note, acts, github, question, PRIVATE, handoffRow, TOKEN_FIELD, str, arr, refusal, errorHtml, replaceToken, tokenStepHtml, guestIn, checkPlace, sendToken, nameField, restRows, sharedPress, followField } from './team-parts.js';

const url = (st, rest) => '/api/team/' + encodeURIComponent(st.domain) + '/' + encodeURIComponent(st.project) + (rest ? '/' + rest : '');
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '-');
const harnessOf = (name) => str(name).split(' · ')[0];
const NEW = 'new';

// ── what is read ─────────────────────────────────────────────────────────

/** The others who take part now (their names as shown). Pure. */
export function othersOf(team) { return arr(team && team.people).filter((p) => p && !p.here && (p.state === 'joined' || p.state === 'newer' || p.state === 'waiting')); }
const namesOf = (team) => arr(team && team.people).map((p) => p && p.name).filter(Boolean);
const label = (team, name) => personLabel(name, namesOf(team));

async function read(st, api) {
  const j = await api.get(url(st)).catch(() => null);
  if (!j || j.ok !== true) { st.data = { ok: false }; st.error = refusal(j); return; }
  st.data = j;
  if (!j.on) {
    const o = await api.get('/api/team/options?domain=' + encodeURIComponent(st.domain) + '&project=' + encodeURIComponent(st.project)).catch(() => null);
    if (!o || o.ok !== true) { st.data = { ok: false }; st.error = refusal(o); return; }
    st.opts = o;
    const can = arr(o.brains).filter((b) => b.canWrite);
    if (!st.who || (st.who !== NEW && !can.some((b) => b.id === st.who))) st.who = can.length ? can[0].id : NEW;
    // The name the team knows: the Shared Brain's, else the one this project had before.
    const known = str(o.sees && o.sees.name) || str(j.team && j.team.you);
    if (!st.name) st.name = known;
    st.known = !!known;
    st.planner = o.planner || null;
  }
}
const version = (st) => (st.data && st.data.on ? st.data.version : st.opts ? st.opts.version : 0);

/** One press. A refusal is said; `moved` also reads how it stands now. → the answer, or null. */
async function send(st, api, rest, body) {
  st.busy = true; st.error = null; st.said = ''; api.render();
  const j = await api.post(rest === 'start' ? '/api/team/start' : url(st, rest), body).catch(() => null);
  st.busy = false;
  if (j && j.ok === true) { st.later = !!j.waitsFor; return j; }
  const say = Object.assign(refusal(j), { reason: j && j.reason, replace: !!(j && TEAM_TOKEN_REASONS.indexOf(j.reason) !== -1) });
  if (j && (j.reason === 'moved' || j.reason === 'team-exists')) await read(st, api);
  st.error = say;
  api.render();
  return null;
}
const changed = (st, api) => api.changed({ section: 'agents-brain', item: 'project:' + st.domain + '/' + st.project, flow: 'team' });

// ── parts ────────────────────────────────────────────────────────────────

const undoBtn = (st) => (st.runId ? acts(button({ kind: 'secondary', size: 'sm', label: TEAM_START.undo, icon: 'undo', id: 'su-team-undo', disabled: !!st.busy, attrs: { 'data-su-act': 'team-undo' } })) : '');
const later = (st) => (st.later ? line(TEAM_SETUP.later) : '');
const copyInvitation = (st) => (st.invitation && st.invitation.message
  ? copyButton({ id: 'su-team-copy', label: TEAM_START.copyInvitation, kind: 'primary', attrs: { 'data-su-act': 'team-copy' } })
  : button({ kind: 'secondary', label: CHECK_AGAIN, id: 'su-team-invite-again', attrs: { 'data-su-act': 'team-invite-again' } }));
const noInvite = (st) => (st.invitation && !st.invitation.message ? refusalHtml({ simple: TEAM_SETUP.noInvitation }, false) : '');

/** 02c, 02d: the two numbered cards. Without knowing whose the repository is, its own page of people serves both. */
function inviteCards(st) {
  const p = st.place || {};
  const knownKind = p.ownerKind === 'organization' || p.ownerKind === 'person';
  const org = p.ownerKind === 'organization';
  const repo = p.repo || (st.invitation && st.invitation.repo) || '';
  const settings = repo + '/settings/access';
  const how = org ? TEAM_START.orgNote(p.owner) : p.ownerKind === 'person' ? TEAM_START.personalNote(p.name) : '';
  const words = 'the repository’s settings';
  const at = org ? how.indexOf(words) : -1;
  const howHtml = at === -1 ? esc(how) : esc(how.slice(0, at)) + optionButton({ cls: 'kit-link', id: 'su-team-access', act: 'team-github', value: 'https://github.com/' + settings, extra: ' data-kit-link', inner: esc(words) }) + esc(how.slice(at + words.length));
  const card = (head, body) => '<section class="su-nextcard is-step" aria-label="' + esc(head) + '"><p class="su-card-t">' + esc(head) + '</p>' + body + '</section>';
  const s = (html) => '<p class="su-card-s">' + html + '</p>';
  // Never a guess: until GitHub says whose repository this is, card 1 waits; if it does not answer, it says so plainly.
  const one = knownKind
    ? card(TEAM_START.step1Head, s(esc(TEAM_START.step1Body)) + '<div class="su-card-acts">' +
      github(org ? TEAM_START.orgButton : TEAM_START.personalButton, org ? 'orgs/' + p.owner + '/people' : settings, 'su-team-people') + '</div>' + (howHtml ? s(howHtml) : ''))
    : st.placeFailed
      ? card(TEAM_START.step1Head, notice({ tone: 'attention', title: TEAM_START.placeFailedTitle, line: TEAM_START.placeFailedLine }) + '<div class="su-card-acts">' + button({ kind: 'secondary', size: 'sm', label: CHECK_AGAIN, id: 'su-team-place-again', attrs: { 'data-su-act': 'team-place-again' } }) + '</div>')
      : card(TEAM_START.step1Head, '<p class="su-card-s" aria-busy="true">' + esc(TEAM_START.placeAsking) + '</p>');
  return one +
    card(TEAM_START.step2Head, s(esc(TEAM_START.step2Body)) + noInvite(st) + '<div class="su-card-acts">' + copyInvitation(st) + '</div>');
}

// ── START ────────────────────────────────────────────────────────────────

const shareStep = (st) => (st.who === NEW ? 3 : 1);
function whoHtml(st, o) {
  const can = arr(o.brains).filter((b) => b.canWrite);
  if (!can.length) return '';
  const blocked = arr(o.brains).filter((b) => !b.canWrite);
  return question(TEAM_START.ask) + '<div class="su-cards" role="radiogroup" aria-label="' + esc(TEAM_START.ask) + '">' +
    can.map((b) => choiceCard({ id: 'su-team-who-' + idOf(b.id), act: 'team-who', value: b.id, on: st.who === b.id, title: TEAM_START.existingTitle, line: TEAM_START.existingDetail(b.label) + (can.filter((x) => x.label === b.label).length > 1 ? ' · ' + repoQ(b.repo) : '') })).join('') +
    choiceCard({ id: 'su-team-who-new', act: 'team-who', value: NEW, on: st.who === NEW, title: TEAM_START.newTitle, line: TEAM_START.newDetail.replace(/\.$/, '') }) + '</div>' +
    blocked.map((b) => line(TEAM_SETUP.readOnlyBrain(b.label))).join('');
}
/** Everything Start sends, before the press (composeMember and composeTeamProject in src/brain/team-view.js); Simple and Pro alike. */
function shareHtml(st, o) {
  const sees = o.sees || {};
  const ask = !st.known || st.naming;
  return drawerCards(
      drawerCard({ brain: 'team', icon: 'person', title: ask ? TEAM_SENT.you : TEAM_SETUP.you(st.name), rest: str(sees.computer), bodyHtml: ask ? nameField(st) : '',
        action: ask ? undefined : { kind: 'quiet', label: TEAM_JOIN.change, id: 'su-team-rename', attrs: { 'data-su-act': 'team-change', 'data-su-value': 'name' } },
        rows: [{ icon: 'harness', title: TEAM_START.seesAgents, sub: TEAM_JOIN.agentDetail }, { icon: 'handoff', title: TEAM_START.sees[1].title, sub: TEAM_START.sees[1].detail }, ...restRows(st)] }) +
      drawerCard({ brain: 'agents', title: TEAM_START.projectHead(st.project), rows: [{ icon: 'markdown', title: TEAM_START.sees[0].title, sub: TEAM_START.sees[0].detail },
        { icon: 'choice', title: TEAM_START.plannerTitle(harnessOf(st.planner.name)), sub: TEAM_START.plannerDetail }] })) + PRIVATE() +
    note('info', TEAM_START.trust({ newPeople: st.who === NEW })) + errorHtml(st) +
    mainActs({ label: st.busy ? 'Starting…' : TEAM_START.button, id: 'su-team-go', disabled: !!st.busy, attrs: { 'data-su-act': 'team-start' } });
}
function startHtml(st) {
  const o = st.opts;
  const before = st.said ? '' : st.data.state === 'removed' || st.data.state === 'stopped' ? note('info', st.data.state === 'removed' ? refusalWords('removed', { owner: st.data.team && st.data.team.owner }).simple : refusalWords('stopped').simple + ' ' + refusalWords('stopped').act) : '';
  const said = st.said ? outcomeHtml('ready', st.said) + later(st) : '';
  if (!st.planner) {
    return stack(said + before + lead(TEAM_START.intro) + notice({ tone: 'attention', title: TEAM_SETUP.noAgentTitle, line: TEAM_SETUP.noAgentLine }) + errorHtml(st) +
      acts(button({ kind: 'secondary', label: TEAM_SETUP.connectAgent, id: 'su-team-connect', attrs: { 'data-su-act': 'team-connect' } }) + button({ kind: 'secondary', label: CHECK_AGAIN, id: 'su-team-reread', disabled: !!st.busy, attrs: { 'data-su-act': 'team-reread' } })));
  }
  const rail = st.who === NEW ? railHtml(TEAM_PROJECT, TEAM_PLACE.steps, st.step, false) : '';
  if (st.who !== NEW) return stack(said + before + lead(TEAM_START.intro) + whoHtml(st, o) + shareHtml(st, o));
  if (st.step === 1) {
    const who = whoHtml(st, o);
    return (said || before || who ? stack(said + before + (who ? lead(TEAM_START.intro) + who : '')) : '') + rail + lead(TEAM_PLACE.repoWhat) + acts(github(TEAM_PLACE.createRepo, 'new', 'su-team-new-repo')) +
      fieldHtml({ id: 'su-team-repo', label: TEAM_PLACE.repoAddress, value: st.repo, hint: TEAM_SETUP.repoFiles, busy: st.busy }) + note('info', TEAM_PLACE.bestOrg) + errorHtml(st) +
      mainActs({ label: st.busy ? 'Checking…' : 'Continue', id: 'su-team-next', disabled: !!st.busy, attrs: { 'data-su-act': 'team-next' } });
  }
  return rail + (st.step === 2 ? tokenStepHtml(st) : stack(shareHtml(st, o)));
}
/** After Start the step "Give each person access on GitHub" is ALWAYS shown while nobody has joined: the flow cannot know whether a Shared Brain already holds other people, and a skipped step meant an invited person was refused (second review 7). */
function startedHtml(st) {
  const head = outcomeHtml('ready', TEAM_START.done) + undoBtn(st) + errorHtml(st) + later(st);
  return stack(st.newPeople ? head + inviteCards(st)
    : head + lead(TEAM_START.next) + noInvite(st) + '<p class="su-acts su-acts-main">' + copyInvitation(st) + '</p>' + line(TEAM_START.pasteIt));
}

// ── HOW IT STANDS ────────────────────────────────────────────────────────

function personRow(p, st) {
  const t = st.data.team;
  const asOf = p.confirmation === 'never' ? WAITING_FOR_GITHUB : PERSON_AS_OF(p.asOf ? fmtAge(p.asOf) : null) + (p.confirmation === 'waiting' ? ' · ' + WAITING_FOR_GITHUB : '');
  return { icon: 'person', title: p.name, sub: asOf + (p.owner ? ' · ' + TEAM_SETUP.started : ''),
    action: t.youAreOwner && p.confirmation !== 'never' ? { kind: 'destructive', label: 'Remove ' + label(t, p.name) + '…', id: 'su-team-rm-' + p.person, attrs: { 'data-su-act': 'team-page', 'data-su-value': 'remove:' + p.person } } : undefined };
}
/** Who plans the tasks, with your own agent by its name; an open request stands on its own line. */
function plannerRows(t, st) {
  const p = t.planner && !t.planner.gone ? t.planner : null;
  const o = t.youAreOwner ? t.plannerOffer : null;
  const mine = p && p.here ? str(st.planner && st.planner.name).split(' · ') : [];
  const open = !!o && !o.declined;
  const back = { kind: 'secondary', label: TEAM_SETUP.takeBack, id: 'su-team-plan-back', attrs: { 'data-su-act': 'team-plan-back' } };
  const change = { kind: 'quiet', label: TEAM_JOIN.change, id: 'su-team-plan', attrs: { 'data-su-act': 'team-page', 'data-su-value': 'planner' } };
  return [{ icon: 'choice', title: !p ? TEAM_SETUP.plansNobody : p.here ? TEAM_SENT.plansYours(mine[0] || p.agent) : TEAM_SENT.plans(p.name, p.agent), sub: (p && p.here ? mine[1] : p && p.computer) || '', action: t.youAreOwner && !open ? change : undefined },
    o ? { icon: 'person', title: open ? TEAM_SETUP.asked(o.name) : TEAM_SETUP.saidNo(o.name), action: open ? back : undefined } : null];
}
function troubleHtml(st) {
  const c = st.data.team.connection;
  const again = button({ kind: 'secondary', size: 'sm', label: st.busy ? 'Checking…' : TEAM_NO_ACCESS.tryAgain, id: 'su-team-try', disabled: !!st.busy, attrs: { 'data-su-act': 'team-check' } });
  if (c && c.state === 'stopped') {
    const own = c.secondWriter || c.reason === 'team-second-writer' ? button({ kind: 'secondary', size: 'sm', label: TEAM_SETUP.newNumber, id: 'su-team-restart', disabled: !!st.busy, attrs: { 'data-su-act': 'team-restart' } })
      : TEAM_TOKEN_REASONS.indexOf(c.reason) !== -1 && st.connection ? replaceToken() : '';
    return notice({ tone: 'attention', title: TEAM_SETUP.troubleTitle, line: teamTrouble(c.reason) }) + acts(again + own);
  }
  if (c && c.waitingLong) return notice({ tone: 'attention', title: TEAM_SETUP.longWait, line: TEAM_SETUP.longWaitLine }) + acts(again);
  return '';
}
function standsHtml(st) {
  const d = st.data;
  const t = d.team;
  const me = arr(t.people).find((p) => p.here) || { name: t.you, agents: [] };
  const others = othersOf(t).map((p) => personRow(p, st)).concat(arr(t.unconfirmed).map((u) => ({ icon: 'person', title: u.name, sub: WAITING_FOR_GITHUB })));
  const o = t.plannerOffer;
  // The request to plan is answered in ONE place, the project page's own drawer, which also says whose AI plan pays for it.
  const ask = o && o.toYou && !o.declined ? notice({ tone: 'attention', title: TEAM_SETUP.planToYou(t.owner), actions: [{ label: 'Answer…', attrs: { 'data-su-act': 'team-plan-door' } }] }) : '';
  const waiting = d.noticeItem ? note('info', d.notice || '') : '';
  const agents = arr(me.agents).map((a) => a.label).filter((x, i, l) => l.indexOf(x) === i).join(', ');
  return stack((st.said ? outcomeHtml('ready', st.said) + undoBtn(st) + later(st) : '') + errorHtml(st) + troubleHtml(st) + ask + waiting +
    arr(t.noticeItems).map((n) => note('info', n.text)).join('') + drawerCards(
      drawerCard({ brain: 'team', icon: 'person', title: TEAM_SETUP.you(me.name), rest: me.owner ? TEAM_SETUP.started : agents, rows: [handoffRow(d.shareHandoffs),
        { icon: 'markdown', title: TEAM_SETUP.exactTitle, action: { kind: 'secondary', label: TEAM_SETUP.read, id: 'su-team-sent', attrs: { 'data-su-act': 'team-page', 'data-su-value': 'sent' } } }] }) +
      drawerCard({ brain: 'agents', title: TEAM_START.projectHead(st.project), rows: plannerRows(t, st) }) +
      (others.length ? drawerCard({ brain: 'team', title: TEAM_SETUP.othersHead, rows: others,
        action: t.youAreOwner ? { kind: 'secondary', label: TEAM_START.inviteMore, icon: 'invite', id: 'su-team-invite', attrs: { 'data-su-act': 'team-page', 'data-su-value': 'invite' } } : undefined }) : '')) +
    (t.youAreOwner && !others.length && st.invitation ? lead(TEAM_SETUP.people(1) + '.') + inviteCards(st) : '') + PRIVATE() +
    acts(button({ kind: 'destructive', size: 'sm', label: t.youAreOwner ? TEAM_SETUP.stopButton : TEAM_LEAVE.button, asks: true, id: 'su-team-end', attrs: { 'data-su-act': 'team-page', 'data-su-value': t.youAreOwner ? 'stop' : 'leave' } })));
}

/** This computer has the Team project from Backup and no GitHub token for it: the one step that is missing, or "not on this computer". */
const noSeat = (st) => !!(st.data && st.data.on && st.data.team && st.data.team.connection && st.data.team.connection.reason === 'team-no-connection');
function seatHtml(st) {
  const apart = st.data.team.connection.apart === true;
  if (apart && !st.adding) return stack(lead(TEAM_SEAT.apartLine(st.project)) + errorHtml(st) + acts(button({ kind: 'secondary', size: 'sm', label: TEAM_SEAT.add, id: 'su-team-seat', attrs: { 'data-su-act': 'team-seat' } })));
  return stack(notice({ tone: 'attention', title: TEAM_SEAT.needs(st.project), line: TEAM_SEAT.who(st.data.team.login) }) + tokenStepHtml(st) +
    (apart ? '' : acts(button({ kind: 'quiet', label: TEAM_SEAT.apart, id: 'su-team-apart', disabled: !!st.busy, attrs: { 'data-su-act': 'team-apart' } }))));
}

/** One of the choices of who plans. */
const agentOption = (value, title, sub, on) => optionButton({ cls: 'su-opt', radio: true, on, id: 'su-team-a-' + idOf(value), act: 'team-agent', value,
  inner: '<span class="su-radio" aria-hidden="true"></span><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') });

/** Who plans now, as the list names them: one of your agents, or a person. '' when nobody does. */
function plannerNow(st) {
  const p = st.data.team.planner;
  return !p || p.gone ? '' : p.here ? (st.planner && st.planner.agent) || '' : 'person:' + p.person;
}
function plannerHtml(st) {
  const t = st.data.team;
  const others = othersOf(t).filter((p) => p.confirmation !== 'never' && p.state !== 'waiting');
  const now = plannerNow(st);
  const to = /^person:/.test(st.agent || '') ? others.find((p) => 'person:' + p.person === st.agent) : null;
  return stack('<div class="su-pick" role="radiogroup" aria-label="' + esc(TEAM_SETUP.planChoice) + '">' +
      arr(st.agents).map((a) => agentOption(a.agent, a.name, a.agent === now ? TEAM_SENT.now : '', st.agent === a.agent)).join('') +
      others.map((p) => agentOption('person:' + p.person, p.name, 'person:' + p.person === now ? [t.planner.agent, TEAM_SENT.now].filter(Boolean).join(' · ') : TEAM_SETUP.planOther, st.agent === 'person:' + p.person)).join('') + '</div>' + errorHtml(st) +
    mainActs({ label: st.busy ? 'Saving…' : to ? TEAM_SETUP.planAsk(to.name, namesOf(t)) : TEAM_SETUP.planLet, id: 'su-team-plan-go', disabled: !!st.busy || !st.agent || st.agent === now, attrs: { 'data-su-act': 'team-plan-go' } }));
}

/** What the team sees: every value that was sent, as a person reads it; the files themselves in Pro, behind one fold. */
function sentHtml(st, pro) {
  const s = st.sent;
  if (!s) return errorHtml(st) || '<p class="su-lead" aria-busy="true">Reading what was sent…</p>';
  const m = sentModel(s.files, st.data.team);
  return stack(lead(s.preview ? TEAM_SETUP.exactPreview : TEAM_SETUP.exactSent(fmtAge(s.sentAt))) + drawerCards(
      drawerCard({ brain: 'team', icon: 'person', title: m.you.title, rest: m.you.rest, rows: m.you.rows }) +
      (m.project.rows.length ? drawerCard({ brain: 'agents', title: TEAM_START.projectHead(m.project.name || st.project), rows: m.project.rows }) : '') +
      // Something the app has no words for yet is never only in Pro.
      (m.missing.length ? drawerCard({ title: TEAM_SENT.also, rows: m.missing.map((x) => ({ icon: 'page', title: x.where + ' · ' + x.field, sub: typeof x.value === 'string' ? x.value : JSON.stringify(x.value) })) }) : '')) +
    (m.numbers.length ? '<div class="su-nums">' + note('page', TEAM_SENT.numbersWhy) + (pro ? drawerFacts(m.numbers, { codes: true }) : moreInProLine(TEAM_SENT.numbersDoor)) + '</div>' : '') +
    (pro ? renderFoldRow({ key: 'su-sent-raw', label: TEAM_SENT.raw, hostClass: 'su-fold', bodyHtml: arr(s.files).map((f) => '<p class="su-group-h">' + esc(f.path) + '</p><pre class="su-pre" tabindex="0">' + esc(f.text) + '</pre>').join('') }) : ''));
}

/** The tasks of one person that are still open, from GET /api/memory/…/tasks. Pure. */
export function openTasksOf(tasks, personId) {
  return arr(tasks && tasks.tasks).filter((t) => t && ['in-progress', 'in-review', 'blocked', 'todo'].indexOf(t.state) !== -1 && (personId === null ? t.answer === 'accepted' : t.person && t.person.person === personId && !t.offeredTo)).map((t) => t.id);
}

function leaveHtml(st) {
  const t = st.data.team;
  const brain = t.brain ? t.brain.label : '';
  if (st.ended) {
    const broad = st.place && st.place.ownerKind === 'person';
    return stack(outcomeHtml('ready', TEAM_SETUP.left) + undoBtn(st) + errorHtml(st) + later(st) + (broad ? line(TEAM_SETUP.leftToken(brain)) + acts(github(TEAM_SETUP.leftTokenOpen, 'settings/tokens', 'su-team-tokens', { size: 'sm' })) : ''));
  }
  const own = label(t, t.owner);
  const mine = arr(st.open);
  return stack(drawerGroup({ label: 'What happens', rows: [
    { icon: 'undo', title: mine.length ? TEAM_LEAVE.givenTitle(own, mine.length) : TEAM_SETUP.noOpenTask, sub: mine.length ? TEAM_LEAVE.givenDetail(mine) : TEAM_SETUP.noOpenTaskDetail },
    { icon: 'project', title: TEAM_LEAVE.copyStaysTitle, sub: TEAM_LEAVE.copyStaysDetail }, { icon: 'team', title: TEAM_LEAVE.staysInTitle(brain), sub: TEAM_LEAVE.staysInDetail }] }) +
    '<div class="su-pick" role="group" aria-label="' + esc(TEAM_LEAVE.sentLabel) + '"><p class="su-ph">' + esc(TEAM_LEAVE.sentLabel.replace(/:$/, '')) + '</p><label class="su-opt"><input type="checkbox" class="cur-check" id="su-team-erase" data-su-act="team-erase"' + (st.erase ? ' checked' : '') + '>' +
      '<b>' + esc(TEAM_LEAVE.deleteSent.split(' · ')[0]) + '</b><span>' + esc(TEAM_LEAVE.deleteSent.split(' · ')[1]) + '</span></label></div>' + errorHtml(st) +
    mainActs({ label: st.busy ? 'Leaving…' : TEAM_LEAVE.button, id: 'su-team-leave', disabled: !!st.busy, attrs: { 'data-su-act': 'team-leave' } }));
}
function removeHtml(st) {
  const t = st.data.team;
  const p = st.person;
  const brain = t.brain ? t.brain.label : '';
  const l = p.label;
  const still = notice({ tone: 'attention', title: TEAM_REMOVE.stillRead(l), line: TEAM_REMOVE.stillReadBody(l, brain) });
  const list = acts(github(TEAM_REMOVE.openList, (st.data.repo || '') + '/settings/access', 'su-team-list', { size: 'sm' }));
  if (st.ended) return stack(outcomeHtml('ready', TEAM_SETUP.removed(p.name)) + undoBtn(st) + errorHtml(st) + later(st) + still + list);
  const open = arr(st.open);
  return stack(drawerGroup({ label: 'What happens', rows: [
    { icon: 'undo', title: open.length ? TEAM_REMOVE.comeBackTitle(l, open.length) : TEAM_SETUP.noOpenTaskOf(l), sub: open.length ? TEAM_REMOVE.comeBackDetail(l, open) : TEAM_SETUP.noOpenTaskDetail },
    { icon: 'x', title: TEAM_REMOVE.ignoredTitle(l), sub: TEAM_REMOVE.ignoredDetail }] }) + still + errorHtml(st) +
    '<p class="su-acts su-acts-main">' + button({ kind: 'destructive', label: st.busy ? 'Removing…' : 'Remove ' + l, id: 'su-team-remove', disabled: !!st.busy, attrs: { 'data-su-act': 'team-remove' } }) + '</p>' + list);
}
function stopHtml(st) {
  if (st.ended) return stack(outcomeHtml('ready', TEAM_SETUP.stopped) + undoBtn(st) + errorHtml(st) + later(st));
  return stack(drawerGroup({ label: 'What happens', rows: [{ icon: 'project', title: TEAM_SETUP.stopCopies, sub: TEAM_SETUP.stopCopiesDetail }, { icon: 'x', title: TEAM_SETUP.stopTasks, sub: TEAM_SETUP.stopTasksDetail },
    { icon: 'git', title: TEAM_SETUP.stopStays, sub: TEAM_SETUP.stopStaysDetail }] }) + errorHtml(st) +
    '<p class="su-acts su-acts-main">' + button({ kind: 'destructive', label: st.busy ? 'Stopping…' : TEAM_SETUP.stopButton, id: 'su-team-stop', disabled: !!st.busy, attrs: { 'data-su-act': 'team-stop' } }) + '</p>');
}

async function openPage(st, api, page) {
  const [name, id] = String(page || '').split(':');
  Object.assign(st, { page: name, ended: false, error: null, said: '', runId: null, later: false, open: null, sent: null });
  if (name === 'remove') {
    const p = arr(st.data.team.people).find((x) => String(x.person) === id);
    if (!p) { st.page = ''; api.render(); return; }
    st.person = { id: p.person, name: p.name, label: label(st.data.team, p.name) };
  }
  // The list opens on the one who plans now, so a person sees what they are changing.
  if (name === 'planner') st.agent = plannerNow(st);
  api.render(); api.focus('su-level-back');
  if (name === 'sent') {
    const j = await api.get(url(st, 'sent')).catch(() => null);
    if (j && j.ok === true) st.sent = j; else st.error = refusal(j);
  } else if (name === 'invite') { await readInvitation(st, api); } else if (name === 'leave' || name === 'remove') {
    const j = await api.get('/api/memory/' + encodeURIComponent(st.domain) + '/' + encodeURIComponent(st.project) + '/tasks').catch(() => null);
    st.open = openTasksOf(j, name === 'leave' ? null : st.person.id);
    if (name === 'leave') await whosePlace(st, api);
  } else return;
  api.render();
}
/** Whose repository it is (an organization's or a person's): a public fact GitHub answers without a token. Unknown stays unknown. */
async function whosePlace(st, api) {
  const repo = st.data && st.data.repo;
  if (!repo || (st.place && st.place.repo === repo && st.place.ownerKind)) return;
  const j = await api.post('/api/team/repository/check', { repo }).catch(() => null);
  const [owner, name] = repo.split('/');
  const known = !!(j && j.ok === true && (j.ownerKind === 'organization' || j.ownerKind === 'person'));
  st.place = known ? { repo, owner: j.owner, name: j.name, ownerKind: j.ownerKind } : { repo, owner, name, ownerKind: null };
  st.placeFailed = !known;
  st.older = guestIn(st.place, api);
}
async function readInvitation(st, api) {
  const j = await api.get(url(st, 'invitation')).catch(() => null);
  st.invitation = j && j.ok === true ? j : { message: null, repo: st.data && st.data.repo };
  await whosePlace(st, api);
}
async function readStands(st, api) {
  await read(st, api);
  if (!st.data.on) return;
  const t = st.data.team;
  st.connection = t.brain ? t.brain.id : null;
  const o = await api.get('/api/team/options?domain=' + encodeURIComponent(st.domain) + '&project=' + encodeURIComponent(st.project)).catch(() => null);
  st.agents = o && o.ok === true ? arr(o.agents) : [];
  st.planner = (o && o.ok === true && o.planner) || null;
  if (noSeat(st)) await whosePlace(st, api);
  else if (t.youAreOwner && !othersOf(t).length && !st.invitation) await readInvitation(st, api);
}

export const flow = {
  id: 'team',
  title: TEAM_START.title,
  titleOf(st) {
    if (st.page === 'leave') return TEAM_LEAVE.title;
    if (st.page === 'remove' && st.person) return TEAM_REMOVE.title(st.person.name);
    if (st.page === 'stop') return TEAM_SETUP.stopTitle;
    if (st.page === 'sent') return TEAM_START.seesHead;
    if (st.page === 'planner') return TEAM_SETUP.plansHead;
    if (st.page === 'invite') return TEAM_START.inviteMore;
    return TEAM_START.title;
  },
  init(t) {
    const a = (t && t.args) || {};
    return { domain: a.domain || '', project: a.project || '', data: null, opts: null, step: 1, who: '', repo: '', place: null, connectedRepo: '', connection: null, login: null, blocked: null,
      name: '', known: false, naming: false, nameError: '', planner: null, started: false, newPeople: false, invitation: null, page: '', ending: false, person: null, agent: '', agents: [], open: null, sent: null,
      ended: false, erase: false, runId: null, later: false, said: '', busy: false, error: null };
  },
  async load(st, api) { await readStands(st, api); api.render(); },
  /** Nothing typed or chosen is open: another project may take the panel. */
  idle: (st) => !st.busy && (st.started || st.ended || (!!st.data && st.data.on === true && !st.page && !noSeat(st))),
  back(st) { return st.page ? 'team-home' : !st.started && st.data && !st.data.on && st.step > 1 ? 'team-prev' : null; },
  input(el, st) { followField(el, st, { 'su-team-name': 'name', 'su-team-repo': 'repo' }); },
  html(st, ctx) {
    if (!st.data) return '<p class="su-lead" aria-busy="true">Reading the project…</p>';
    if (st.data.ok === false) return stack(errorHtml(st) + acts(button({ kind: 'secondary', label: CHECK_AGAIN, id: 'su-team-reread', attrs: { 'data-su-act': 'team-reread' } })));
    if (st.started) return startedHtml(st);
    if (st.page === 'leave') return leaveHtml(st);
    if (st.page === 'remove') return removeHtml(st);
    if (st.page === 'stop') return stopHtml(st);
    if (!st.page && noSeat(st)) return seatHtml(st);
    if (st.data.on) return st.page === 'planner' ? plannerHtml(st) : st.page === 'sent' ? sentHtml(st, !!(ctx && ctx.pro)) : st.page === 'invite' ? (st.invitation ? stack(inviteCards(st)) : '<p class="su-lead" aria-busy="true">Making the invitation…</p>') : standsHtml(st);
    // The door before deleting found no Team project: nothing to leave, and no offer to start one.
    if (st.ending) return stack(line(refusalWords('team-off').simple));
    if (st.data.state === 'newer' || st.data.state === 'unreadable') return refusalHtml(refusal({ reason: st.data.state === 'newer' ? 'team-newer' : 'config_unreadable' }), false);
    return startHtml(st);
  },
  async press(act, el, st, api) {
    if (sharedPress(act, el, st, api)) return;
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : '';
    if (act === 'team-copy') { await api.copy(st.invitation && st.invitation.message); return; }
    if (act === 'team-erase') { st.erase = !!el.checked; return; }
    if (act === 'team-agent') { st.agent = v; st.error = null; api.render(); return; }
    if (act === 'team-change') { st.naming = true; api.render(); api.focus('su-team-name'); return; }
    if (st.busy) return;
    if (act === 'team-who') { st.who = v; st.step = 1; st.error = null; api.render(); return; }
    if (act === 'team-prev') { st.error = null; st.step = st.step === 3 && st.connectedRepo !== (st.place && st.place.repo) ? 2 : 1; api.render(); return; }
    if (act === 'team-home') {
      const ended = st.ended;
      Object.assign(st, { page: '', ending: false, ended: false, error: null, said: '', runId: null, later: false });
      if (ended) { st.data = null; api.render(); await readStands(st, api); }
      api.render(); return;
    }
    if (act === 'team-reread') { st.error = null; await readStands(st, api); api.render(); return; }
    if (act === 'team-connect') { api.open({ section: 'connect', flow: 'connect', args: { role: 'build', domain: st.domain, project: st.project } }, { returnTo: true }); return; }
    if (act === 'team-plan-door') { api.page('project', { domain: st.domain, project: st.project, plan: true }); return; }
    if (act === 'team-page') { await openPage(st, api, v); return; }
    if (act === 'team-invite-again') { await readInvitation(st, api); api.render(); return; }
    if (act === 'team-next') {
      if (!str(st.repo)) { st.error = refusal({ reason: 'invalid-repo' }); api.render(); api.focus('su-team-repo'); return; }
      if (!(await checkPlace(st, api, str(st.repo)))) { api.focus('su-team-repo'); return; }
      // This computer is connected to that place already: no second GitHub token.
      const known = arr(st.opts.brains).find((b) => b.canWrite && b.repo.toLowerCase() === st.place.repo.toLowerCase());
      if (known) { st.connection = known.id; st.connectedRepo = st.place.repo; }
      st.step = st.connectedRepo === st.place.repo ? 3 : 2;
      api.render(); api.focus(st.step === 2 ? TOKEN_FIELD : 'su-team-go'); return;
    }
    if (act === 'team-place-again') { st.placeFailed = false; if (st.place) st.place.ownerKind = null; api.render(); await whosePlace(st, api); api.render(); return; }
    if (act === 'team-seat') { st.adding = true; api.render(); api.focus(TOKEN_FIELD); return; }
    if (act === 'team-token' && noSeat(st)) {
      if (!(await sendToken(st, api, { domain: st.domain, project: st.project }))) return;
      st.adding = false;
      await send(st, api, 'check', {});
      const trouble = st.error;
      await readStands(st, api);
      Object.assign(st, { said: TEAM_SEAT.now, error: trouble });
      changed(st, api); api.render(); api.focus('su-level-back');
      return;
    }
    if (act === 'team-token') { if (await sendToken(st, api)) { st.step = 3; api.render(); api.focus('su-team-name') || api.focus('su-team-go'); } return; }
    if (act === 'team-start') {
      st.nameError = str(st.name) ? '' : TEAM_SETUP.nameMissing;
      if (st.nameError) { st.naming = true; api.render(); api.focus('su-team-name'); return; }
      const conn = st.who === NEW ? st.connection : st.who;
      if (st.who !== NEW) st.connection = conn;
      const j = await send(st, api, 'start', { domain: st.domain, project: st.project, connection: conn, name: str(st.name), planner: st.planner.agent, expect: version(st) });
      if (!j) { if (st.error && st.error.reason === 'invalid-name') { st.nameError = st.error.simple; st.error = null; st.naming = true; api.render(); } api.focus(st.nameError ? 'su-team-name' : 'su-team-go'); return; }
      const brain = arr(st.opts.brains).find((b) => b.id === conn);
      Object.assign(st, { started: true, newPeople: true, runId: j.runId || null, placeFailed: false, invitation: { message: j.message || null, repo: st.who === NEW && st.place ? st.place.repo : brain && brain.repo } });
      st.data = Object.assign({}, st.data, { repo: st.invitation.repo });
      api.render(); api.focus('su-title');
      // Whose repository it is (an organization or a person) decides card 1: ask GitHub, show the waiting state meanwhile.
      await whosePlace(st, api);
      changed(st, api); api.render(); api.focus('su-team-copy') || api.focus('su-title');
      return;
    }
    const done = async (j, said) => { st.runId = j.runId || null; await readStands(st, api); st.said = said; changed(st, api); api.render(); };
    if (act === 'team-undo') {
      const j = await send(st, api, 'undo', { runId: st.runId });
      if (!j) return;
      Object.assign(st, { started: false, page: '', ended: false, runId: null, invitation: null, step: 1, who: '', naming: false, place: null, placeFailed: false });
      await done({}, TEAM_SETUP.putBack);
      api.focus('su-level-back');
      return;
    }
    if (!st.data || (!st.data.on && !st.started)) return;
    if (act === 'team-share') {
      const on = !st.data.shareHandoffs;
      const j = await send(st, api, 'share', { handoffs: on, expect: version(st) });
      if (j) { await done(j, on ? TEAM_SETUP.shareOn : TEAM_SETUP.shareOff); api.focus('su-team-share'); }
      return;
    }
    if (act === 'team-plan-back') { const j = await send(st, api, 'orchestrator', { person: null, expect: version(st) }); if (j) { await done(j, TEAM_SETUP.planBack); api.focus('su-team-plan'); } return; }
    if (act === 'team-plan-go') {
      const to = /^person:(\d+)$/.exec(st.agent || '');
      const me = arr(st.data.team.people).find((p) => p.here);
      const name = to ? (arr(st.data.team.people).find((p) => String(p.person) === to[1]) || {}).name : (arr(st.agents).find((a) => a.agent === st.agent) || {}).name;
      const j = await send(st, api, 'orchestrator', to ? { person: Number(to[1]), expect: version(st) } : { person: me && me.person, agent: st.agent, expect: version(st) });
      if (j) { st.page = ''; await done(j, to ? TEAM_SETUP.asked(name) : TEAM_SETUP.planNow(harnessOf(name))); api.focus('su-team-plan-back') || api.focus('su-team-plan'); }
      return;
    }
    if (act === 'team-apart') {
      if (await send(st, api, 'apart', {})) { await readStands(st, api); changed(st, api); api.render(); api.focus('su-team-seat'); }
      return;
    }
    if (act === 'team-check' || act === 'team-restart') {
      const j = await send(st, api, act === 'team-check' ? 'check' : 'restart', {});
      if (j) { await readStands(st, api); st.said = TEAM_SETUP.checked; changed(st, api); api.render(); api.focus('su-level-back'); }
      return;
    }
    const ends = { 'team-leave': ['leave', { deleteSent: st.erase === true }], 'team-remove': ['remove', { person: st.person && st.person.id }], 'team-stop': ['stop', {}] }[act];
    if (!ends) return;
    const j = await send(st, api, ends[0], Object.assign(ends[1], { expect: version(st) }));
    if (!j) { if (st.page && !st.data.on) st.page = ''; api.render(); return; }
    st.ended = true; st.runId = j.runId || null;
    changed(st, api); api.render(); api.focus('su-team-undo') || api.focus('su-level-back');
  },
};

/** Leave or Stop, by the person's role, opened at once (the door before a project or its domain is deleted). */
export const leaveFlow = Object.assign({}, flow, {
  id: 'team-leave',
  init(t) { return Object.assign(flow.init(t), { ending: true }); },
  async load(st, api) {
    await readStands(st, api);
    if (st.data.on) await openPage(st, api, st.data.team.youAreOwner ? 'stop' : 'leave');
    api.render();
  },
});

// views/setup/flows/team-parts.js — what starting a Team project and joining
// one share (v4.19.0, contract v4190 §1.3 and §14; pictures 02–04d).
//
// PURE markup from the kit, the two steps both flows have (the GitHub token,
// "GitHub does not let you in yet"), and the one press that sends the token.
//
// THE TOKEN: typed into a password field and sent once, by the press, from
// that field to POST /api/team/connect on this computer. It is never put in a
// flow's state, in markup, in a link or in a message. While GitHub has not let
// the person in, what they pasted stays in the field (GitHub shows a token only
// once); the field leaves the page the moment the token is accepted.

import { icon } from '../../../shared/icons.js';
import { button } from '../../../shared/button.js';
import { notice } from '../../../shared/notice.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { markerShape } from '../../../shared/status.js';
import { TEAM_PLACE, TEAM_JOIN, TEAM_NO_ACCESS, TEAM_SENT, TEAM_SETUP, TEAM_START, refusalWords } from '../../../shared/words.js';
import { copyButton } from '../level.js';
import { esc, fieldHtml, mainActs, refusalHtml } from './common.js';
import { stepsHtml, githubTokenUrl } from '../../../shared/github-step.js';
import { tokenField } from './github-token.js';

export const TOKEN_FIELD = 'su-team-token';
export const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const arr = (v) => (Array.isArray(v) ? v : []);

export const stack = (html) => '<div class="su-stack">' + html + '</div>';
export const lead = (t) => '<p class="su-lead">' + esc(t) + '</p>';
export const line = (t) => '<p class="su-line" data-never-pro>' + esc(t) + '</p>';
/** A fact with its leading mark: 'info' is the status shape, anything else an icon. */
export const note = (mark, t) => '<p class="su-line su-note" data-never-pro>' + (mark === 'info' ? markerShape('info', 14) : icon(mark, { size: 14 })) + '<span>' + esc(t) + '</span></p>';
export const acts = (html) => '<p class="su-acts">' + html + '</p>';
/** A button that opens a page on GitHub (the wire lets nothing else through). */
export const github = (label, path, id, o) => button(Object.assign({ kind: 'secondary', label, icon: 'ext', id, attrs: { 'data-su-act': 'team-github', 'data-su-value': 'https://github.com/' + path } }, o || {}));
export const question = (t) => '<p class="su-ph su-ask">' + esc(t) + '</p>';
/** The switch of the short handoffs, as one line of your card: what it is, or that they are not sent. */
export const handoffRow = (on) => ({ icon: 'handoff', title: on ? TEAM_JOIN.handoffTitle : TEAM_SENT.handoffsOff, sub: on ? TEAM_JOIN.handoffDetail : TEAM_SETUP.notSentNow,
  action: { kind: 'quiet', label: on ? TEAM_JOIN.dontSend : TEAM_SETUP.sendAgain, id: 'su-team-share', attrs: { 'data-su-act': 'team-share' } } });
export const PRIVATE = () => note('lock', TEAM_START.stays);

/** A refused answer as ONE sentence that says what happened and what to do. Pure. */
export function refusal(j) {
  const w = j && j.words && typeof j.words === 'object' && str(j.words.simple) ? j.words : refusalWords(j && typeof j.reason === 'string' ? j.reason : '');
  return { simple: [str(w.simple), str(w.act)].filter(Boolean).join(' ') };
}

/** Today's errors of a step: the sentence, then the one thing that solves it when the app knows it. */
export function errorHtml(st) {
  if (!st.error) return '';
  const fix = st.error.reason === 'team-not-private' && st.place ? acts(github(TEAM_SETUP.makePrivate, st.place.repo + '/settings', 'su-team-private', { size: 'sm' }))
    : st.error.replace && st.connection ? acts(replaceToken()) : '';
  return refusalHtml(st.error, false) + fix;
}
export const replaceToken = () => button({ kind: 'secondary', size: 'sm', label: TEAM_SETUP.replaceToken, id: 'su-team-replace', attrs: { 'data-su-act': 'team-replace' } });

/** Step 2 of both flows (03b, 03c), and 04c/04d when GitHub did not open the repository. */
export function tokenStepHtml(st) {
  const p = st.place || {};
  const person = p.ownerKind === 'person';
  const older = st.older === true;
  const url = githubTokenUrl({ use: 'sharedbrain', owner: p.owner || '', can: 'rw', older });
  const field = (label) => fieldHtml({ id: TOKEN_FIELD, label, secret: true, placeholder: older ? 'ghp_…' : 'github_pat_…', busy: st.busy });
  if (st.blocked && st.joining) {
    const rows = [{ icon: 'invite', title: TEAM_NO_ACCESS.accept.title, sub: TEAM_NO_ACCESS.accept.detail }, { icon: 'person', title: TEAM_NO_ACCESS.noEmail.title, sub: TEAM_NO_ACCESS.noEmail.detail }];
    const again = person ? null : TEAM_NO_ACCESS.alreadyAccepted(p.owner);
    if (again) rows.push({ icon: 'key', title: again.title, sub: again.detail, action: { kind: 'secondary', label: TEAM_PLACE.createToken, id: 'su-team-create', attrs: { 'data-su-act': 'team-github', 'data-su-value': url } } });
    const read = st.blocked.reason === 'no-write';
    const kept = person && !read && !st.error && !st.needToken;
    // Second review 13: while the token was refused, "Nothing is wrong on your computer" and "What to do" would contradict the refusal below: only the field and the error stand.
    const refused = !!(st.error && (st.error.reason === 'invalid-token' || st.error.reason === 'token-refused'));
    return stack((refused ? '' : notice({ tone: 'attention', title: read ? TEAM_NO_ACCESS.noWrite.split('. ')[0] + '.' : TEAM_NO_ACCESS.head, line: read ? TEAM_NO_ACCESS.noWrite.split('. ').slice(1).join('. ') : TEAM_NO_ACCESS.calm })) +
      (read || refused ? '' : drawerGroup({ label: 'What to do', rows })) +
      // B1: "kept" is true only while the token is in the field of this open panel (the server stores nothing GitHub refused): the field then stays, unseen,
      // so Try again works without typing. When the field is empty, or the token was refused, the field is drawn and the sentence is not.
      (kept ? line(TEAM_NO_ACCESS.tokenKept) + '<div hidden>' + field(TEAM_PLACE.pasteToken) + '</div>' : field(TEAM_PLACE.pasteToken)) + errorHtml(st) +
      '<p class="su-acts su-acts-main">' + button({ kind: 'primary', label: st.busy ? 'Checking…' : TEAM_NO_ACCESS.tryAgain, id: 'su-team-check', disabled: !!st.busy, attrs: { 'data-su-act': 'team-token' } }) +
        (st.blocked.login && !read ? copyButton({ id: 'su-team-ask', label: TEAM_NO_ACCESS.copyMessage, attrs: { 'data-su-act': 'team-ask' } }) : '') + '</p>' +
      (st.blocked.login && !read ? line(TEAM_NO_ACCESS.messageNote(st.blocked.login)) : ''));
  }
  const said = st.blocked ? notice({ tone: 'attention', title: st.blocked.reason === 'no-write' ? refusalWords('team-needs-write').simple.split('. ')[0] + '.' : TEAM_SETUP.notOpened,
    line: st.blocked.reason === 'no-write' ? refusalWords('team-needs-write').act : person ? TEAM_SETUP.notOpenedPerson(p.name) : TEAM_SETUP.notOpenedOrg(p.name, p.owner) }) : '';
  // v4.20.0 (F66): the one way a GitHub token is made (shared/github-step.js). It is checked at the press, with the place.
  return stack(lead(TEAM_PLACE.tokenWhat) + stepsHtml({ use: 'sharedbrain', owner: p.owner || '', can: 'rw', repos: p.name ? [p.name] : [], older, person, guest: true, createId: 'su-team-create',
    act: (n) => (n === 'create' ? { 'data-su-act': 'team-github', 'data-su-value': url } : { 'data-su-act': 'team-older' }), field: tokenField(TOKEN_FIELD, older, st.busy) }) + said + errorHtml(st) +
    mainActs({ label: st.busy ? 'Checking…' : TEAM_PLACE.checkContinue, id: 'su-team-check', disabled: !!st.busy, attrs: { 'data-su-act': 'team-token' } }));
}

/**
 * Somebody else's own account: GitHub has only its older kind of token for a guest there. Known only when a saved
 * token already says who the person is; else the step starts with the newer kind and quotes what GitHub then says.
 */
export function guestIn(place, api) {
  const s = ((api.overview() || {}).sections || []).find((x) => x && x.id === 'github');
  const me = arr(s && s.rows).map((r) => r && r.account).filter(Boolean).map((a) => a.toLowerCase());
  return !!place && place.ownerKind === 'person' && me.length > 0 && me.indexOf(String(place.owner).toLowerCase()) === -1;
}

/** Which kind of place the address is, so step 2 asks for the right GitHub token. → true when it is known. */
export async function checkPlace(st, api, repo) {
  st.busy = true; st.error = null; api.render();
  const j = await api.post('/api/team/repository/check', { repo }).catch(() => null);
  st.busy = false;
  if (!j || j.ok !== true) { st.error = Object.assign(refusal(j), { reason: j && j.reason }); api.render(); return false; }
  if (!st.place || st.place.repo !== j.repo) { st.blocked = null; st.login = null; }
  st.place = { repo: j.repo, owner: j.owner, name: j.name, ownerKind: j.ownerKind };
  st.older = guestIn(st.place, api);
  return true;
}

/** The press on step 2: the token goes from its field to this computer's server, once. → true when the place is connected. */
export async function sendToken(st, api, extra) {
  const token = str(api.value(TOKEN_FIELD));
  // B1: Try again with nothing in the field (the panel was closed, or the page reloaded): ask for the token, never send an empty one.
  if (!token && st.blocked && st.joining) { st.needToken = true; api.render(); api.focus(TOKEN_FIELD); return false; }
  st.needToken = false;
  st.busy = true; st.error = null; api.render();
  const j = await api.post('/api/team/connect', Object.assign({ repo: st.place.repo, name: str(st.name), token }, extra || {})).catch(() => null);
  st.busy = false;
  // Connected here before: that connection is the one to use.
  const id = j && (j.ok === true || (j.reason === 'already-connected' && !(extra && extra.project))) ? j.connection : null;
  if (id) { Object.assign(st, { connection: id, connectedRepo: st.place.repo, login: j.ok === true ? j.login || null : null, blocked: null, error: null }); return true; }
  if (j && (j.reason === 'no-access' || j.reason === 'no-write')) st.blocked = { reason: j.reason, login: typeof j.login === 'string' ? j.login : null };
  else st.error = Object.assign(refusal(j), { reason: j && j.reason });
  api.render();
  api.focus(j && (j.reason === 'invalid-token' || j.reason === 'token-refused') ? TOKEN_FIELD : 'su-team-check');
  return false;
}

/** "Your name, as the team sees it". */
export const nameField = (st) => fieldHtml({ id: 'su-team-name', label: TEAM_JOIN.nameLabel, value: st.name, error: st.nameError, busy: st.busy });
/** The GitHub account the token belongs to: the one fact that shows a token of another person. */
export const accountRow = (st) => (st.login ? { icon: 'key', title: TEAM_SETUP.account, sub: st.login, action: { kind: 'quiet', label: TEAM_JOIN.change, id: 'su-team-account', attrs: { 'data-su-act': 'team-change', 'data-su-value': 'account' } } } : null);

/** The last lines of "what goes to the team", for Start and Join alike: the GitHub account, the app's version, the numbers. */
export const restRows = (st) => [accountRow(st), { icon: 'page', title: TEAM_JOIN.numbersTitle(!!st.login), sub: TEAM_JOIN.numbersDetail }];

/** The presses both flows share. → true when `act` was one of them. */
export function sharedPress(act, el, st, api) {
  const v = el && el.getAttribute ? el.getAttribute('data-su-value') : '';
  if (act === 'team-github') { api.external(v); return true; }
  if (act === 'team-older') { st.older = true; api.clear(TOKEN_FIELD); api.render(); api.focus('su-team-create'); return true; }
  if (act === 'team-replace' || (act === 'team-change' && v === 'account')) { api.open({ section: 'team', flow: 'sb-token', args: { id: st.connection } }, { returnTo: true }); return true; }
  return false;
}
/** A typed name or address follows its field (never the GitHub token). */
export function followField(el, st, fields) {
  const k = el && el.id && Object.prototype.hasOwnProperty.call(fields, el.id) ? fields[el.id] : null;
  if (k) st[k] = String(el.value || '');
  return !!k;
}

// shared/github-step.js — THE ONE WAY A GITHUB TOKEN IS MADE AND ENTERED
// (v4.20.0, F66; pictures 20-github-access-*): open GitHub with the form filled
// in, pick the repositories there, paste the token here.
//
// PURE and DOM-free. Drawn by Setup › GitHub access, Connect Backup, the Shared
// Brain wizard and the Team steps, so the same thing looks and reads the same
// everywhere. The token itself is never here: the field is a password field,
// drawn without a value (scripts/test-github-access-step.js).
//
// THE ADDRESS OPENED ON GITHUB carries the owner, the permission, how long the
// token lasts and a fixed name. Never a repository, a project or a computer.

import { button, linkButton } from './button.js';
import { markerShape } from './status.js';
import { notice } from './notice.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * What a read token for code asks for on GitHub. Contents: Read-only opens the
 * files, the branches and one pull request by its number. The LIST of pull
 * requests with their labels needs Pull requests: Read-only as well (v4.27.0:
 * "is this task in the cloud?", src/brain/pass-check.js; GitHub's page
 * "Permissions required for fine-grained personal access tokens", read on
 * 30 December 2026). A token made before that goes on working for the rest, and
 * the check says that this right is missing.
 */
export const CODE_PERMISSIONS = Object.freeze({ contents: 'read', pull_requests: 'read' });
/** Claude & ChatGPT reads the Backup repository's files and nothing else. */
const PHONE_PERMISSIONS = Object.freeze({ contents: 'read' });
/** One year: inside the 366 days GitHub lets organizations allow by default. */
export const TOKEN_DAYS = 365;
const NAMES = Object.freeze({ backup: 'The Curator Backup', sharedbrain: 'The Curator Shared Brain', code: 'The Curator code', phone: 'The Curator Claude and ChatGPT' });
const OWNER_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;

/** The address of GitHub's own form. `use`: backup · sharedbrain · code; `older`: GitHub's classic kind. Pure. */
export function githubTokenUrl({ use = 'backup', owner = '', can = 'rw', older = false } = {}) {
  const name = NAMES[use] || NAMES.backup;
  if (older) return 'https://github.com/settings/tokens/new?' + new URLSearchParams({ description: name, scopes: 'repo' });
  // v4.21.0 (WP5): Claude & ChatGPT reads the Backup repository only (Contents: Read-only).
  const perms = use === 'code' ? CODE_PERMISSIONS : use === 'phone' ? PHONE_PERMISSIONS : { contents: can === 'r' ? 'read' : 'write' };
  return 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name, ...(OWNER_RE.test(owner) ? { target_name: owner } : {}), expires_in: String(TOKEN_DAYS), ...perms });
}

/** Does a paste look like a WHOLE token (the two lengths GitHub issues), or only like the start of one? Pure. */
export const isWholeToken = (v) => /^(?:github_pat_[A-Za-z0-9]{22}_[A-Za-z0-9]{59}|ghp_[A-Za-z0-9]{36})$/.test(String(v || '').trim());
export const looksLikeToken = (v) => /^(?:github_pat_[A-Za-z0-9_]{20,240}|ghp_[A-Za-z0-9]{20,100})$/.test(String(v || '').trim());

export const STEP_WORDS = Object.freeze({
  create: 'Create the token on GitHub', again: 'Create the token again', check: 'Check again', older: 'Then you need the older kind',
  guest: 'GitHub says “Cannot find the specified resource owner”?', before: 'It is checked with GitHub before it is saved, and never shown again.',
  checking: 'Checking with GitHub…', shape: 'That doesn’t look like a whole GitHub token. Copy it again on GitHub: it starts with github_pat_ or ghp_.',
});

// Each step has an id, so a paint that turns the first two into done ones keeps the field's own node (and what is in it).
const li = (n, title, html, done, id, at = 'su-gs') => '<li id="' + at + '-' + (id || n) + '" class="' + (done ? 'is-done' : '') + '"><span class="su-gs-n' + (done ? ' is-done' : '') + '">' + (done ? markerShape('ready', 22) : n) + '</span><p class="su-gs-t">' + esc(title) + '</p>' + (done ? '' : html) + '</li>';
const tick = (t) => '<span>' + markerShape('ready', 14) + esc(t) + '</span>';
const chips = (list) => '<ul class="su-gh-repos">' + list.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>';

/**
 * The steps. o = {
 *   use, owner, can        what the token is for (githubTokenUrl)
 *   repos                  the names to pick on GitHub
 *   older, whose, uses     GitHub's classic kind: the account the repository belongs to, and what The Curator uses it for
 *   guest                  offer the older kind (not when the owner is the person himself)
 *   past                   steps 1 and 2 are behind the person (a token is in the field)
 *   act                    (name) → the attributes of this surface's presses: create · older
 *   field                  the password field's HTML (drawn by the caller, without a value)
 *   at                     the start of the steps' ids, when two hosts can stand on one screen
 *   paste                  false: the steps on GitHub only; the host draws pasteHtml() under them and keeps its own field
 *   see, why               the result of the check (seeHtml) and the sentence under it
 * } Pure.
 */
export function stepsHtml(o) {
  const repos = o.repos || [];
  const many = repos.length > 1;
  const act = o.act || (() => ({}));
  const create = button({ kind: 'secondary', label: STEP_WORDS.create, icon: 'ext', id: o.createId, attrs: act('create') });
  const can = o.use === 'code' ? 'only reads: files and pull requests' : o.can === 'r' ? 'only reads' : 'reads and writes';
  const then = (lead) => '<p class="su-gs-then">' + lead + 'press <b>Generate token</b> and copy it.</p>';
  const out = [];
  if (o.older) {
    const one = repos.length === 1 ? repos[0] : 'these repositories';
    out.push(li(1, o.past ? 'Created on GitHub' : 'Open GitHub', notice({ tone: 'attention', title: 'This token opens everything your GitHub account can open.',
      line: (o.owner ? (many ? 'The repositories belong to ' : 'The repository ' + one + ' belongs to ') + (o.person ? 'the account ' : '') + o.owner + '. ' : '') + 'For a guest there, GitHub has only this older kind (“classic”). The Curator uses it for ' + one + ' only.' }) +
      '<p class="su-gs-create">' + create + '</p><p class="su-gs-in"><span>Filled in for you:</span>' + tick('reads and writes (“repo”)') + '</p>' + then('Choose an end date there, then '), o.past, 0, o.at));
  } else {
    out.push(li(1, o.past ? 'Created on GitHub' : 'Open GitHub', create + '<p class="su-gs-in"><span>Filled in for you:</span>' + (o.owner ? tick('owner ' + o.owner) : '') + tick(can) + tick('lasts one year') + '</p>' +
      (o.guest ? '<p class="su-gs-then">' + STEP_WORDS.guest + ' ' + linkButton({ label: STEP_WORDS.older, attrs: act('older') }) + '</p>' : ''), o.past, 0, o.at));
    out.push(li(2, o.past ? (many ? 'Repositories picked' : 'Repository picked') : many ? 'On GitHub, pick these repositories' : 'On GitHub, pick this repository',
      '<div class="su-gs-pick"><p><i aria-hidden="true"></i>Only select repositories</p>' + (repos.length ? chips(repos) : '') + '</div>' + then('Then '), o.past, 0, o.at));
  }
  if (o.paste === false) return '<ol class="su-gs">' + out.join('') + '</ol>';
  out.push(li(out.length + 1, 'Paste it here', (o.field || '') + (o.see || '<p class="su-gs-then">' + STEP_WORDS.before + '</p>') + (o.why ? '<p class="su-gs-why" data-never-pro>' + o.why + '</p>' : ''), false, 'paste', o.at));
  return '<ol class="su-gs">' + out.join('') + '</ol>';
}

/** The last step alone, for a host that redraws the ones before it while its field stays. Pure. */
export const pasteHtml = (n, html, at) => '<ol class="su-gs su-gs-last">' + li(n, 'Paste it here', html, false, 'paste', at) + '</ol>';

const line = (mk, html, right = '', cls = '') => '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + markerShape(mk, 16) + '<span>' + html + '</span>' + right + '</li>';
const small = (t) => (t ? '<small>' + esc(t) + '</small>' : '');
const listOf = (body, busy) => '<ul class="su-gs-see" data-never-pro data-su-tell' + (busy ? ' aria-busy="true"' : ' aria-live="polite"') + '>' + body + '</ul>';
/** While GitHub is asked. Pure. */
export const checkingHtml = () => listOf(line('working', STEP_WORDS.checking), true);

/**
 * What the check says, one line each, and whether the token may be saved. Pure.
 *   see  = POST /api/github-access/check's answer (or one of the same shape)
 *   o    = { name: 'Backup' | 'this Shared Brain' | …, kept: bool (an older token stays), had: Set of repositories the old one opened, org: bool|null, owner, life: html of the end line }
 * → { html, ok, why, again: 'create' | 'check' | null }
 */
export function seeHtml(see, o) {
  const x = o || {};
  const stays = x.kept ? 'Nothing was changed: ' + x.name + ' keeps the token it had.' : 'Nothing was saved.';
  if (!see || see.reached === false) return { ok: false, again: 'check', html: listOf(line('off', 'GitHub could not be reached')), why: esc(stays) + ' Check your internet connection, then check again.' };
  if (see.limited) return { ok: false, again: 'check', html: listOf(line('off', 'GitHub asks to wait a little')), why: esc(stays) + ' Check again in a few minutes.' };
  if (see.place) return { ok: true, again: null, html: listOf(line('info', 'Checked when you save', small(see.place))), why: '' };
  if (see.known === false) return { ok: false, again: 'create', html: listOf(line('error', 'GitHub doesn’t know this token', '', 'is-bad')), why: esc(stays) + ' Copy the whole token on GitHub. If it has ended, create a new one.' };
  const rows = see.repos || [];
  const bad = [];
  const out = [];
  let why = '';
  const name = (r) => '<b>' + esc(String(r.name).split('/').pop()) + '</b>';   // one owner in one step: its heading names it
  const unsure = rows.filter((r) => r.opens === null || (see.writes && r.opens === true && r.push === null));
  const shut = rows.filter((r) => r.opens === false);
  const lost = shut.filter((r) => !x.had || x.had.has(r.repo));
  const ro = see.writes ? rows.filter((r) => r.opens === true && r.push === false) : [];
  if (ro.length || shut.length || unsure.length) out.push(line('ready', 'GitHub knows this token', small(see.account ? 'account ' + see.account : '')));
  for (const r of rows) {
    if (r.opens === true) out.push(line('ready', 'Opens ' + name(r)));
    else if (r.opens === null) out.push(line('off', 'GitHub gave no clear answer about ' + name(r)));
    else { const hard = lost.includes(r) || shut.length === rows.length; out.push(line(hard ? 'error' : 'off', (hard ? 'It cannot open ' : 'Doesn’t open ') + name(r), small(hard ? '' : 'you can add it later'), hard ? 'is-bad' : 'is-off')); if (hard) bad.push(r); }
    if (r.opens === true && see.writes && r.push === null) out.push(line('off', 'GitHub gave no clear answer about writing there'));
    if (ro.includes(r)) { out.push(line('error', 'It cannot write there', small(x.needs || ''), 'is-bad')); bad.push(r); }
  }
  if (ro.length) why = 'The new one needs <b>Contents: Read and write</b>; the button below asks GitHub for it.';
  else if (bad.length) {
    why = (x.org === false ? '' : 'An owner of ' + esc(x.owner || 'the organization') + ' may have to approve it first; then check again. ') + 'Otherwise pick ' + bad.slice(0, 3).map(name).join(', ') + (bad.length > 3 ? ' and ' + (bad.length - 3) + ' more' : '') + ' on GitHub under “Only select repositories”.';
  } else if (unsure.length || see.enough !== true) why = 'Check again in a moment.';
  const ok = see.enough === true && !bad.length && !unsure.length;
  if (x.life && ok) out.push('<li>' + markerShape('ready', 16) + x.life + '</li>');
  return { ok, again: ok ? null : ro.length || bad.length ? 'create' : 'check', html: listOf(out.join('')), why: ok ? '' : esc(stays) + ' ' + why };
}

// ── The one door for "no token opens this repository" ─────────────────────
/** "owner/name" out of what a person typed (owner/repo, or GitHub's address), or null. Pure. */
export function repoTyped(text) {
  const m = /^(?:https?:\/\/(?:www\.)?github\.com\/|git@github\.com:)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(String(text || '').trim());
  return m && !/^\.{1,2}$/.test(m[2]) ? { owner: m[1], name: m[2] } : null;
}
/** The refusals a token answers (working-state.js's codes). */
const TOKEN_CODES = new Set(['no-token', 'unauthorised', 'remote-not-found']);
/** Setup › GitHub access at the row of that repository's owner; '' when no token would help. `id` takes the focus back. */
export function codeTokenDoor(code, remote, id) {
  const r = TOKEN_CODES.has(code) ? repoTyped(remote) : null;
  return r ? button({ kind: 'secondary', size: 'sm', label: code === 'no-token' ? 'Add it in Setup' : 'Open GitHub access', id,
    attrs: { 'data-setup-door': JSON.stringify({ section: 'github', flow: 'github-token', args: { row: 'code:' + r.owner.toLowerCase(), repo: r.owner + '/' + r.name } }) } }) : '';
}

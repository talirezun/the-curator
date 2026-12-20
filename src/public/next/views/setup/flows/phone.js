// views/setup/flows/phone.js — PHONE & WEB (v4.21.0, WP5; PROPOSAL §4 and the
// owner's amendments of 2026-12-20): Claude and ChatGPT on a phone and the web
// read the person's brain, through a small server on their OWN free Cloudflare
// account that reads the copy Backup keeps on GitHub.
//
// The agents' row `phone` opens this flow. Not set up: five steps on the steps
// rail (what it reads → a GitHub token that only reads → Cloudflare → add it to
// Claude or ChatGPT → checking). Set up: the row's page (the address with Copy,
// Show pairing code, Sign out every phone and web app, Update when one is
// available, Remove with one confirm that lists every effect).
//
// TOKENS. Both stay in their password fields and NOWHERE else: never in `st`,
// an address or the page; they are read at the press (api.value) and sent in a
// request's body. The GitHub token is the row "Phone & web" of GitHub access
// (the same check and save, POST /api/github-access/check and PUT
// /api/github-access/phone: one place per token). The Cloudflare token is used
// for one call and not kept: its field is emptied when the call has answered.
//
// Nothing is asked of the server until the person opens the row (POST
// /api/cloud/check), and there is no timer: while a deploy, update or removal
// is pending, its steps are read from GET /api/cloud/status for the progress
// line, and only then.

import { button, linkButton, infoTip } from '../../../shared/button.js';
import { markerShape, stateDoor } from '../../../shared/status.js';
import { stepsRail } from '../../../shared/viz.js';
import { fmtAge } from '../../../shared/format.js';
import { stepsHtml, seeHtml, checkingHtml, githubTokenUrl, STEP_WORDS } from '../../../shared/github-step.js';
import { dayOf } from '../github.js';
import { tokenField, lifeLine, readField, forget } from './github-token.js';
import { esc, refusalHtml, fieldHtml, outcomeHtml, liveLine } from './common.js';

export const PHONE_STEPS = Object.freeze(['What it reads', 'GitHub token', 'Cloudflare', 'Add to Claude', 'Checking']);
export const GH_FIELD = 'su-ph-gh-token';
export const CF_FIELD = 'su-ph-cf-token';
/** The server's name as Claude and ChatGPT show it (the server supplies it: cloud/worker, resource_name). */
export const SERVER_NAME = 'My Curator';

/** The only addresses this flow opens (wire.js api.external allows these hosts). */
export const LINKS = Object.freeze({
  claude: 'https://claude.ai/settings/connectors',
  chatgpt: 'https://chatgpt.com/',
  signup: 'https://dash.cloudflare.com/sign-up',
  workers: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages',
  githubTokens: 'https://github.com/settings/personal-access-tokens',
});
const CF_LINK_RE = /^https:\/\/dash\.cloudflare\.com\/profile\/api-tokens\?/;

export const PHONE_WORDS = Object.freeze({
  title: 'Phone & web',
  gloss: 'Phone & web lets Claude and ChatGPT on your phone and the web read your brain. Your own free Cloudflare account answers them. They can’t change anything.',
  noBackup: 'Phone & web reads the copy Backup keeps on GitHub. Connect Backup first.',
  notGitHub: 'Phone & web reads the copy Backup keeps on GitHub, and your Backup is not on GitHub.',
  notBackedUp: 'Phone & web reads the copy Backup keeps on GitHub. Back up once first, then come back.',
  openBackup: 'Open Backup',
  domainsLead: 'Your domains, all ticked. Untick the ones your phone must not read.',
  sharedNever: 'Shared Brain copies are never included.',
  noDomain: 'Tick at least one domain.',
  ghSaved: 'Saved in GitHub access as “Phone & web”',
  ghLead: 'A GitHub token that can only read your Backup repository. It is kept in GitHub access, row “Phone & web”.',
  cfLead: 'The Curator creates your server on your own free Cloudflare account. The Cloudflare token is used once and not kept.',
  cfSignup: 'No Cloudflare account?',
  cfSignupLink: 'Sign up free (email only)',
  cfSignupThen: ', then come back.',
  cfCreate: 'Create the Cloudflare token',
  cfShape: 'That doesn’t look like a Cloudflare token. Copy the whole Cloudflare token from Cloudflare’s page (the line under “Copy”) and paste it again.',
  cfLooks: 'It is checked with Cloudflare when you press Create my server, and never shown again.',
  deploy: 'Create my server',
  deploying: 'Creating your server…',
  account: 'Which Cloudflare account should your server live on?',
  claudeWhere: 'Settings › Connectors › Add custom connector',
  claudeHow: 'Paste the address as the Server URL. The name and the sign-in are filled in by your server. Press Add, then Connect.',
  chatgptWhere: 'Settings › Plugins › Add custom MCP server',
  chatgptHow: 'Paste the address as the Server URL, keep Authentication on OAuth, tick “I understand…”, then press Create as a plugin.',
  pairLead: 'A sign-in page from your own server asks for a pairing code. Type it there and press Allow.',
  pairShow: 'Show pairing code',
  pairNew: 'Show a new pairing code',
  pairLife: 'It works once, for 10 minutes.',
  unverified: 'Claude may say “This connector isn’t verified by Anthropic”. That is expected: the server is your own.',
  phoneToo: 'Once it is added on the web, it is on your phone too (the same account). No phone step is needed.',
  ask: 'Ask something, for example “Use My Curator: list my domains”, then check again.',
  done: 'Phone & web is connected.',
  signOut: 'Sign out every phone and web app',
  // v4.21.0: what the phone reads can change after set-up; the index is sent at once.
  readsLead: 'Your phone and the web read these domains:',
  changeDomains: 'Change domains',
  domainsSave: 'Save and send the index',
  domainsKeep: 'Keep as it is',
  domainsSent: 'Saved. Your phone now reads the domains ticked here.',
  update: 'Update',
  updateAvail: 'Update available',
  updateLead: 'A newer version of your server is in this copy of The Curator. Sending it needs a fresh Cloudflare token from the same filled-in page; the server keeps its keys.',
  remove: 'Remove Phone & web',
  removeAsk: 'Remove…',
  removeRest: 'Remove the rest',
  keep: 'Keep it',
});

const PERMS_DEFAULT = Object.freeze(['Workers Scripts · Edit', 'Workers KV Storage · Edit', 'Account Settings · Read']);
/** A token we may send to Cloudflare (cloud-deploy.js cfTokenShape, the same rule). Pure. */
export const cfShape = (v) => /^[A-Za-z0-9_-]{30,200}$/.test(String(v || '').trim());
/** "4821 7730". Pure. */
export const codeSpaced = (c) => (/^\d{8}$/.test(String(c)) ? String(c).slice(0, 4) + ' ' + String(c).slice(4) : '');
/** "10:42" on this computer's clock. Pure. */
export function hhmm(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
/** The zone this computer's clock is in, or null. */
export function timeZoneHere() { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return typeof z === 'string' && z ? z : null; } catch { return null; } }

/** What stands before step 1: null, or { words, act } (the one way on). Pure. */
export function beforeOf(status) {
  const b = status && status.before;
  if (!status || status.setUp === true || !b) return null;
  if (!b.backup) return { words: PHONE_WORDS.noBackup };
  if (!b.onGitHub) return { words: PHONE_WORDS.notGitHub };
  if (!b.backedUp) return { words: PHONE_WORDS.notBackedUp };
  return null;
}

/**
 * The checklist of step 5 and of the row's page. Pure.
 *   check = POST /api/cloud/check's answer (or null: not asked yet)
 * → [{ id, kind: 'ready'|'needs-you'|'waiting'|'error'|'working', words, sub }]
 * An update the person can do is the needs-you ◆ (the one status rule, shared/status.js).
 */
export function checksOf(check, busy) {
  if (busy || !check) return [{ id: 'server', kind: 'working', words: 'Asking your server…', sub: '' }];
  if (check.ok !== true) return [{ id: 'server', kind: 'error', words: check.words || 'Your server could not be reached just now.', sub: check.fix || '' }];
  return [
    check.updateAvailable ? { id: 'server', kind: 'needs-you', words: PHONE_WORDS.updateAvail, sub: 'Your server answers, with an older version.' }
      : { id: 'server', kind: 'ready', words: 'Your server answers', sub: check.version ? 'version ' + check.version : '' },
    check.asOf ? { id: 'index', kind: 'ready', words: 'Your index is there', sub: 'as of backup ' + hhmm(check.asOf) + (dayOf(check.asOf) ? ' on ' + dayOf(check.asOf) : '') }
      : { id: 'index', kind: 'waiting', words: 'Your index is not there yet', sub: 'It is sent after your next backup.' },
    check.lastAskedAt ? { id: 'asked', kind: 'ready', words: 'A question has arrived', sub: 'last asked ' + (fmtAge(check.lastAskedAt) || '') }
      : { id: 'asked', kind: 'waiting', words: 'No question has arrived yet', sub: PHONE_WORDS.ask },
  ];
}
const checksHtml = (rows) => '<ul class="su-steps su-ph-checks" aria-live="polite" data-never-pro>' + rows.map((r) => '<li>' + markerShape(r.kind, 16) + '<span><b>' + esc(r.words) + '</b>' + (r.sub ? ' · ' + esc(r.sub) : '') + '</span></li>').join('') + '</ul>';

/** The progress line of a running deploy, update or removal (cloud-deploy.js steps). Pure. */
export function progressHtml(steps) {
  const list = Array.isArray(steps) ? steps : [];
  if (!list.length) return '';
  const kind = (s) => (s.state === 'done' ? 'ready' : s.state === 'doing' ? 'working' : s.state === 'failed' ? 'error' : 'off');
  return '<ul class="su-steps su-ph-progress" aria-live="polite" data-never-pro>' + list.map((s) => '<li>' + markerShape(kind(s), 16) + '<span>' + esc(s.words || s.id) + '</span></li>').join('') + '</ul>';
}

// ── The small annotated pictures (the ⓘ of a token step) ────────────────
/** A drawn page: a title bar, filled rows (✓) and the buttons the person presses, numbered. Pure. */
function pagePicture(title, rows, presses) {
  const h = 34 + rows.length * 20 + 44;
  let y = 34;
  const r = rows.map((t) => { const out = '<text x="30" y="' + (y + 13) + '" class="su-ph-pic-t">' + esc(t) + '</text><path d="M14 ' + (y + 9) + 'l3 3 6-6" class="su-ph-pic-ok"/>'; y += 20; return out; }).join('');
  let x = 14;
  const b = presses.map((t, i) => { const w = 20 + t.length * 7.2; const out = '<rect x="' + x + '" y="' + (y + 10) + '" width="' + w + '" height="22" rx="5" class="su-ph-pic-btn"/><text x="' + (x + 9) + '" y="' + (y + 25) + '" class="su-ph-pic-bt">' + esc(t) + '</text>' +
    '<circle cx="' + (x + w) + '" cy="' + (y + 10) + '" r="8" class="su-ph-pic-n"/><text x="' + (x + w - 3) + '" y="' + (y + 14) + '" class="su-ph-pic-nt">' + (i + 1) + '</text>'; x += w + 22; return out; }).join('');
  return '<svg class="su-ph-pic" viewBox="0 0 380 ' + h + '" role="img" aria-label="' + esc(title + ': ' + rows.join(', ') + '. You press ' + presses.join(', then ')) + '">' +
    '<rect x="1" y="1" width="378" height="' + (h - 2) + '" rx="8" class="su-ph-pic-page"/><rect x="1" y="1" width="378" height="24" rx="8" class="su-ph-pic-bar"/><text x="12" y="17" class="su-ph-pic-h">' + esc(title) + '</text>' + r + b + '</svg>';
}
export function pictureTip(id, which, perms) {
  const pic = which === 'github'
    ? pagePicture('github.com · New fine-grained token', ['Token name: The Curator Phone and web', 'Expiration: 365 days', 'Contents: Read-only'], ['Generate token', 'Copy'])
    : pagePicture('dash.cloudflare.com · Create Custom Token', (perms && perms.length ? perms : PERMS_DEFAULT).concat(['Account Resources: All accounts']), ['Continue to summary', 'Create Token', 'Copy']);
  // The kit's ⓘ (shared/button.js infoTip): the words from shared/explainers.js, the drawing as its figure.
  return '<span class="su-ph-tip">' + (which === 'github' ? infoTip({ id, key: 'setup.phone-github-page', figure: pic }) : infoTip({ id, key: 'setup.phone-cloudflare-page', figure: pic })) + '</span>';
}

// ── The parts of the screen ──────────────────────────────────────────────
const rail = (n, done) => '<div class="su-rail">' + stepsRail({ label: PHONE_WORDS.title, kind: 'wizard', steps: PHONE_STEPS.map((l, i) => ({ label: l, state: i + 1 < n || (done && i + 1 === n) ? 'done' : i + 1 === n ? 'now' : 'todo' })) }) + '</div>';
const primary = (o) => '<div class="su-gs-end">' + button(Object.assign({ kind: 'primary' }, o)) + '</div>';
const act = (a, v) => ({ 'data-su-act': a, ...(v !== undefined ? { 'data-su-value': v } : {}) });
const tick = (t) => '<span>' + markerShape('ready', 14) + esc(t) + '</span>';
const ext = (label, which, id, kind = 'secondary') => button({ kind, size: 'sm', label, icon: 'ext', id, attrs: act('ph-open', which) });

/** Name and address, each with Copy (step 4 and the row's page). */
function addressHtml(address) {
  const row = (k, v, which) => '<div class="su-ph-addr"><span class="su-ph-k">' + esc(k) + '</span><code class="su-ph-v">' + esc(v) + '</code>' +
    button({ kind: 'secondary', size: 'sm', label: 'Copy', icon: 'copy', id: 'su-ph-copy-' + which, attrs: act('ph-copy', which) }) + '</div>';
  return '<div class="su-ph-addrs">' + row('Name', SERVER_NAME, 'name') + row('Address', address || '', 'address') + '</div>';
}
function codeHtml(st) {
  const c = st.code;
  if (c && c.ok === false) return refusalHtml({ simple: c.words + (c.fix ? ' ' + c.fix : '') });
  if (!c) return '';
  const until = c.expiresAt ? ' Until ' + hhmm(c.expiresAt) + '.' : '';
  return '<p class="su-ph-code" aria-live="polite" data-never-pro><span class="visually-hidden">Pairing code: </span>' + esc(codeSpaced(c.code)) + '</p><p class="su-gs-then">' + esc(PHONE_WORDS.pairLife + until) + '</p>';
}
const pairButton = (st) => button({ kind: 'secondary', size: 'sm', label: st.code && st.code.ok !== false ? PHONE_WORDS.pairNew : PHONE_WORDS.pairShow, id: 'su-ph-pair', disabled: st.codeBusy, attrs: act('ph-pair') });

/** The Cloudflare token's steps: open the filled-in page, what is filled in, what you do, paste. `verb` = the one primary. */
function cfStepsHtml(st, verb) {
  const s = st.status || {};
  const perms = Array.isArray(s.permissions) && s.permissions.length ? s.permissions : PERMS_DEFAULT;
  const busy = !!st.busy;
  const steps = '<ol class="su-gs">' +
    '<li id="su-ph-cf-1"><span class="su-gs-n">1</span><p class="su-gs-t">Open Cloudflare ' + pictureTip('su-ph-cf-pic', 'cloudflare', perms) + '</p>' +
      button({ kind: 'secondary', label: PHONE_WORDS.cfCreate, icon: 'ext', id: 'su-ph-cf-create', attrs: act('ph-open', 'cf-token') }) +
      '<p class="su-gs-in"><span>Filled in for you:</span>' + perms.map(tick).join('') + tick('name The Curator - Phone and web') + '</p>' +
      '<p class="su-gs-then">' + esc(PHONE_WORDS.cfSignup) + ' ' + linkButton({ label: PHONE_WORDS.cfSignupLink, id: 'su-ph-signup', attrs: act('ph-open', 'signup') }) + esc(PHONE_WORDS.cfSignupThen) + '</p></li>' +
    '<li id="su-ph-cf-2"><span class="su-gs-n">2</span><p class="su-gs-t">On Cloudflare, you do</p><p class="su-gs-then">Press <b>Continue to summary</b>, then <b>Create Token</b>, then <b>Copy</b>.</p></li>' +
    '<li id="su-ph-cf-3"><span class="su-gs-n">3</span><p class="su-gs-t">Paste it here</p>' +
      fieldHtml({ id: CF_FIELD, label: 'Cloudflare token', secret: true, busy, placeholder: 'Paste the Cloudflare token' }).replace('<label class="cn-label"', '<label class="visually-hidden"') +
      (st.cfShape === false ? liveLine('su-gs-why', esc(PHONE_WORDS.cfShape), 'alert', ' data-never-pro') : st.cfShape === true ? '<p class="su-gs-then">' + markerShape('ready', 14) + ' ' + esc(PHONE_WORDS.cfLooks) + '</p>' : '<p class="su-gs-then">' + esc(PHONE_WORDS.cfLooks) + '</p>') + '</li></ol>';
  const accounts = Array.isArray(st.accounts) && st.accounts.length ? '<div class="su-pick" role="radiogroup" aria-label="' + esc(PHONE_WORDS.account) + '"><p class="su-ph">' + esc(PHONE_WORDS.account) + '</p>' +
    st.accounts.map((a) => button({ kind: 'secondary', size: 'sm', label: (a.name || 'Account') + (st.account === a.id ? ' ✓' : ''), id: 'su-ph-acc-' + a.id, attrs: act('ph-account', a.id) })).join('') + '</div>' : '';
  return steps + accounts + progressHtml(st.steps) + (st.error ? '<div class="su-gs-err">' + refusalHtml(st.error, false) + '</div>' : '') +
    primary({ ...verb, disabled: busy || st.cfShape !== true || (Array.isArray(st.accounts) && st.accounts.length > 0 && !st.account) });
}

function domainPick(st) {
  const all = (st.status && st.status.domainsHere) || [];
  return '<div class="su-pick" role="group" aria-label="Your domains your phone may read">' + all.map((d) =>
    '<label class="su-opt"><input type="checkbox" class="cur-check" data-su-act="ph-domain" data-su-value="' + esc(d) + '"' + (st.domains.indexOf(d) !== -1 ? ' checked' : '') + '><b>' + esc(d) + '</b></label>').join('') + '</div>';
}

/** v4.21.0: the ticked domains, changed after set-up (the same list as step 1). */
function domainsEditHtml(st) {
  return '<p class="su-lead">' + esc(PHONE_WORDS.domainsLead) + '</p>' + domainPick(st) + '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.sharedNever) + '</p>' +
    (st.error ? refusalHtml(st.error, false) : '') +
    primary({ label: st.busy ? 'Sending…' : PHONE_WORDS.domainsSave, id: 'su-ph-domains-save', disabled: st.busy || !st.domains.length, attrs: act('ph-domains-save') }) +
    '<p class="su-acts">' + button({ kind: 'quiet', label: PHONE_WORDS.domainsKeep, id: 'su-ph-domains-keep', disabled: st.busy, attrs: act('ph-domains-keep') }) + '</p>';
}

function step1(st) {
  const list = domainPick(st);
  return '<p class="su-lead">' + esc(PHONE_WORDS.domainsLead) + '</p>' + list + '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.sharedNever) + '</p>' +
    (st.error ? refusalHtml(st.error, false) : '') + primary({ label: 'Continue', id: 'su-ph-next-1', disabled: !st.domains.length, attrs: act('ph-next') });
}

function ghSeen(st) {
  const r = st.gh.row || {};
  return seeHtml(st.gh.see, { name: 'Phone & web', kept: !!r.saved, had: new Set(), owner: r.owner, org: null, needs: '',
    life: st.gh.see && st.gh.see.reached !== false && !st.gh.see.limited ? lifeLine(st.gh.see.endsAt, st.gh.see.noEnd === true) : '' });
}
/** The read token is saved and works: step 2 says so and goes on. */
const ghWorks = (r) => !!(r && r.saved && !r.stopped && r.state !== 'refused' && r.state !== 'ended' && r.state !== 'no-access');
function step2(st) {
  const r = st.gh.row;
  if (!r) return '<p class="su-card-s" aria-busy="true">Reading GitHub access…</p>';
  if (ghWorks(r) && !st.gh.replace) {
    return '<p class="su-lead">' + esc(PHONE_WORDS.ghLead) + '</p><ul class="su-steps" data-never-pro><li>' + markerShape('ready', 16) + '<span><b>' + esc(PHONE_WORDS.ghSaved) + '</b>' +
      (r.endsAt ? ' · works until ' + esc(dayOf(r.endsAt)) : '') + '</span></li></ul>' + primary({ label: 'Continue', id: 'su-ph-next-2', attrs: act('ph-next') });
  }
  const g = st.gh;
  const see = g.see ? ghSeen(st) : null;
  const past = !!(g.see || g.checking);
  const repo = r.repos && r.repos[0] ? String(r.repos[0].name).split('/').pop() : '';
  const steps = stepsHtml({ use: 'phone', owner: r.owner || '', can: 'r', repos: repo ? [repo] : [], older: false, guest: false, past, at: 'su-ph-gs', createId: 'su-ph-gh-create',
    act: (n) => act('ph-gh-' + n), field: tokenField(GH_FIELD, false, g.busy), see: g.checking ? checkingHtml() : see ? see.html : '', why: g.shape ? STEP_WORDS.shape : see ? see.why : '' });
  return '<p class="su-lead">' + esc(PHONE_WORDS.ghLead) + ' ' + pictureTip('su-ph-gh-pic', 'github') + '</p>' + steps + (g.error ? '<div class="su-gs-err">' + refusalHtml(g.error, false) + '</div>' : '') +
    primary({ label: g.busy ? 'Saving…' : 'Save and continue', id: 'su-ph-gh-save', disabled: g.busy || !(see && see.ok), attrs: act('ph-gh-save') });
}

function step3(st) {
  return '<p class="su-lead">' + esc(PHONE_WORDS.cfLead) + '</p>' + cfStepsHtml(st, { label: st.busy ? PHONE_WORDS.deploying : PHONE_WORDS.deploy, id: 'su-ph-deploy', attrs: act('ph-deploy') });
}

function step4(st) {
  const address = (st.status && st.status.address) || st.address || '';
  return '<p class="su-lead">Your server is on your Cloudflare account. Add it to Claude, or to ChatGPT, on the web.</p>' + addressHtml(address) +
    '<ol class="su-gs su-ph-add">' +
      '<li><span class="su-gs-n">1</span><p class="su-gs-t">Claude</p>' + ext('Open claude.ai', 'claude', 'su-ph-open-claude') +
        '<p class="su-gs-then"><b>' + esc(PHONE_WORDS.claudeWhere) + '</b></p><p class="su-gs-then">' + esc(PHONE_WORDS.claudeHow) + '</p></li>' +
      '<li><span class="su-gs-n">2</span><p class="su-gs-t">Or ChatGPT</p>' + ext('Open chatgpt.com', 'chatgpt', 'su-ph-open-chatgpt') +
        '<p class="su-gs-then"><b>' + esc(PHONE_WORDS.chatgptWhere) + '</b></p><p class="su-gs-then">' + esc(PHONE_WORDS.chatgptHow) + '</p></li>' +
      '<li><span class="su-gs-n">3</span><p class="su-gs-t">Sign in with a pairing code</p><p class="su-gs-then">' + esc(PHONE_WORDS.pairLead) + '</p>' + pairButton(st) + codeHtml(st) + '</li>' +
    '</ol>' + (st.said ? liveLine('su-line', esc(st.said), 'status', ' data-never-pro') : '') + '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.unverified) + '</p><p class="su-line" data-never-pro>' + esc(PHONE_WORDS.phoneToo) + '</p>' +
    primary({ label: 'Continue', id: 'su-ph-next-4', attrs: act('ph-next') });
}

function step5(st) {
  const rows = checksOf(st.check, st.checking);
  const all = rows.every((r) => r.kind === 'ready');
  return '<p class="su-lead">The same checks as for every agent harness. Nothing here asks your server again until you press.</p>' + checksHtml(rows) +
    (all ? primary({ label: 'Done', id: 'su-ph-done', attrs: act('ph-done') }) : primary({ label: st.checking ? 'Checking…' : 'Check again', id: 'su-ph-check', disabled: st.checking, attrs: act('ph-check') }));
}

/** The row's page once it is set up. Pro adds facts, never controls. */
function connectedHtml(st, pro) {
  const s = st.status || {};
  if (st.page === 'remove') return removeHtml(st);
  if (st.page === 'domains') return domainsEditHtml(st);
  if (st.page === 'update') {
    return '<p class="su-lead">' + esc(PHONE_WORDS.updateLead) + '</p>' + cfStepsHtml(st, { label: st.busy ? 'Updating…' : 'Update my server', id: 'su-ph-update-go', attrs: act('ph-update-go') });
  }
  const c = st.check;
  const asOf = c && c.ok && c.asOf ? c.asOf : null;
  const head = 'Connected' + (asOf ? ' · as of backup ' + hhmm(asOf) : '') + (c && c.ok && c.lastAskedAt ? ' · last asked ' + (fmtAge(c.lastAskedAt) || '') : '');
  const upd = (c && c.ok && c.updateAvailable) || s.updateAvailable === true;
  const facts = pro ? '<p class="su-pro-detail">' + esc([s.worker, s.deployedVersion ? 'version ' + s.deployedVersion : '', s.deployedAt ? 'sent ' + dayOf(s.deployedAt) : '', Array.isArray(s.domains) ? 'domains: ' + s.domains.join(', ') : ''].filter(Boolean).join(' · ')) + '</p>' : '';
  return liveLine('su-outcome', markerShape(c && c.ok === false ? 'error' : 'ready', 16) + '<span>' + esc(head) + '</span>', 'status', ' data-never-pro') + facts +
    (c && c.ok === false ? refusalHtml({ simple: c.words + (c.fix ? ' ' + c.fix : '') }) : '') +
    // The one status rule (shared/status.js): something the person can do is the action chip, ◆ · Update · ›.
    (upd ? '<p class="su-line su-ph-upd" data-never-pro>' + stateDoor(markerShape('needs-you', 14), null, { word: PHONE_WORDS.updateAvail, about: 'your server', id: 'su-ph-update', attrs: { 'data-su-act': 'ph-update' }, act: 'send the new version' }) + '<span>Your server has an older version than this copy of The Curator.</span></p>' : '') +
    (Array.isArray(s.domains) && s.domains.length ? '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.readsLead + ' ' + s.domains.join(', ')) + '</p>' : '') +
    addressHtml(s.address) + '<p class="su-gs-then">' + esc(PHONE_WORDS.pairLead) + '</p><p class="su-acts">' + pairButton(st) + '</p>' + codeHtml(st) +
    (st.said ? liveLine('su-line', esc(st.said), 'status', ' data-never-pro') : '') + (st.error ? refusalHtml(st.error, false) : '') +
    '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: PHONE_WORDS.changeDomains, id: 'su-ph-domains', disabled: st.busy, attrs: act('ph-domains') }) +
    button({ kind: 'secondary', size: 'sm', label: PHONE_WORDS.signOut, id: 'su-ph-signout', disabled: st.busy, attrs: act('ph-signout') }) +
    button({ kind: 'quiet', size: 'sm', label: PHONE_WORDS.removeAsk, asks: true, id: 'su-ph-remove', attrs: act('ph-remove') }) + '</p>';
}

/** Every effect of Remove, said before it is pressed (and ticked after). Pure. */
export const REMOVE_EFFECTS = Object.freeze([
  { id: 'server', words: 'Your server on Cloudflare is deleted.' },
  { id: 'storage', words: 'Its sign-in storage is deleted.' },
  { id: 'branch', words: 'The hidden index branch on GitHub is deleted.' },
  { id: 'local', words: 'This computer forgot the server and its key.' },
  { id: 'token', words: 'This computer forgot the Phone & web GitHub token.' },
]);
const restButton = (st) => primary({ label: st.busy ? 'Removing…' : PHONE_WORDS.removeRest, id: 'su-ph-remove-rest', disabled: st.busy, attrs: act('ph-remove-rest') });
/** AUDIT421 I2: Remove deleted the server but not the index branch on GitHub; the row says so until it is finished. */
function removeLeftHtml(st) {
  const s = st.status || {};
  return liveLine('su-line', markerShape('needs-you', 14) + ' <span>' + esc(s.removeLeftWords || 'Phone & web is removed, but one part is left.') + '</span>', 'status', ' data-never-pro') +
    (st.error ? refusalHtml(st.error, false) : '') + restButton(st);
}
function removeHtml(st) {
  const r = st.removed;
  if (r) {
    const done = new Map((r.effects || []).map((e) => [e.id, e.done]));
    if (r.tokenGone !== undefined) done.set('token', r.tokenGone);
    return '<ul class="su-steps" data-never-pro>' + REMOVE_EFFECTS.map((e) => '<li>' + markerShape(done.get(e.id) ? 'ready' : 'error', 16) + '<span>' + esc(e.words) + '</span></li>').join('') + '</ul>' +
      '<p class="su-lead">Two things only you can do:</p><p class="su-acts">' + ext('Delete the GitHub token', 'github-tokens', 'su-ph-byhand-gh') + ext('Open claude.ai', 'claude', 'su-ph-byhand-claude') + '</p>' +
      (r.ok ? primary({ label: 'Done', id: 'su-ph-removed', attrs: act('ph-removed') }) : refusalHtml({ simple: (r.words || 'Some parts could not be removed yet.') + ' ' + (r.fix || '') }) +
        // AUDIT421 I2: the server is gone, only the index branch is left: no Cloudflare token is needed.
        (Array.isArray(r.left) && r.left.length ? restButton(st) : cfStepsHtml(st, { label: st.busy ? 'Removing…' : 'Remove again', id: 'su-ph-remove-go', attrs: act('ph-remove-go') })));
  }
  return '<p class="su-lead" data-never-pro>Remove takes Phone & web away. Claude and ChatGPT then read nothing.</p><ul class="su-steps" data-never-pro>' +
    REMOVE_EFFECTS.map((e) => '<li>' + markerShape('off', 16) + '<span>' + esc(e.words.replace(/ is deleted\.$/, ' will be deleted.').replace(/^This computer forgot/, 'This computer forgets')) + '</span></li>').join('') +
    '<li>' + markerShape('info', 16) + '<span>By hand, afterwards: delete the Phone & web GitHub token on GitHub, and remove “My Curator” from your connectors on claude.ai and ChatGPT.</span></li></ul>' +
    '<p class="su-gs-then">Deleting the server needs a fresh Cloudflare token from the same filled-in page.</p>' +
    cfStepsHtml(st, { kind: 'destructive', solid: true, inConfirm: true, label: st.busy ? 'Removing…' : PHONE_WORDS.remove, id: 'su-ph-remove-go', attrs: act('ph-remove-go') }) +
    '<p class="su-acts">' + button({ kind: 'quiet', label: PHONE_WORDS.keep, id: 'su-ph-keep', disabled: st.busy, attrs: act('ph-keep') }) + '</p>';
}

// ── The flow ─────────────────────────────────────────────────────────────
/** readField keeps its answer only while THIS flow is on screen: the token step's state is a part of the flow's. */
const ghApi = (st, api) => Object.assign({}, api, { isCurrent: () => api.isCurrent(st) });
const cfReset = (st) => { st.cfShape = null; st.accounts = null; st.account = null; st.steps = null; };

export const flow = {
  id: 'phone',
  steps: null,
  titleOf: () => PHONE_WORDS.title,
  headOf: () => PHONE_WORDS.title + ' · Claude and ChatGPT',
  init() {
    return { status: null, step: 1, domains: [], gh: { row: null, see: null, checking: false, shape: false, seq: 0, timer: null, busy: false, error: null, replace: false },
      cfShape: null, accounts: null, account: null, steps: null, busy: false, error: null, check: null, checking: false, code: null, codeBusy: false, page: null, removed: null, said: '', address: '', seq: 0 };
  },
  async load(st, api) {
    const j = await api.get('/api/cloud/status').catch(() => null);
    if (!api.isCurrent(st)) return;
    st.status = j && j.ok ? j : { ok: false };
    if (st.status.ok && !st.domains.length) st.domains = (st.status.domainsHere || []).slice();
    api.render();
    if (st.status.setUp) await this.ask(st, api);
  },
  /** Ask the server how it is (the person opened the row, or pressed Check again). */
  async ask(st, api) {
    st.checking = true; api.render();
    const c = await api.post('/api/cloud/check', {}).catch(() => null);
    if (!api.isCurrent(st)) return;
    st.checking = false; st.check = c || { ok: false, words: 'The Curator did not answer.', fix: 'Press again.' };
    api.render();
  },
  async github(st, api) {
    const j = await api.post('/api/github-access/refresh', { row: 'phone' }).catch(() => null);
    if (!api.isCurrent(st)) return;
    const row = j && j.ok && Array.isArray(j.rows) ? j.rows.find((r) => r.id === 'phone') : null;
    st.gh.row = row || { id: 'phone', kind: 'phone', saved: false, repos: [], owner: '' };
    api.render();
  },
  stop(st) { forget(st.gh); },
  idle(st) { return !st.busy && (!st.status || st.status.setUp === true) && st.page !== 'remove'; },
  back(st) { return st.page ? 'ph-keep' : st.status && !st.status.setUp && st.step > 1 && st.step < 4 && !st.busy ? 'ph-prev' : null; },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    if (!st.status) return '<p class="su-card-s" aria-busy="true">Reading…</p>';
    if (st.status.ok === false) return refusalHtml({ simple: 'Phone & web could not be read just now.' });
    if (st.page === 'remove' && st.removed) return removeHtml(st);
    if (!st.status.setUp && Array.isArray(st.status.removeLeft) && st.status.removeLeft.length) return removeLeftHtml(st);
    if (st.status.setUp && st.step !== 4 && st.step !== 5) return connectedHtml(st, pro);
    const before = beforeOf(st.status);
    const gloss = '<p class="su-gloss" data-su-gloss>' + esc(PHONE_WORDS.gloss) + '</p>';
    if (before) return gloss + liveLine('su-line', markerShape('needs-you', 14) + ' ' + esc(before.words), 'status', ' data-never-pro') + primary({ label: PHONE_WORDS.openBackup, id: 'su-ph-backup', attrs: act('ph-backup') });
    const body = st.step === 1 ? step1(st) : st.step === 2 ? step2(st) : st.step === 3 ? step3(st) : st.step === 4 ? step4(st) : step5(st);
    return rail(st.step) + (st.step === 1 ? gloss : '') + body;
  },
  input(el, st, api) {
    if (el.id === GH_FIELD && !st.gh.busy) { readField(el, st.gh, ghApi(st, api), (token) => api.post('/api/github-access/check', { row: 'phone', token })); return; }
    if (el.id === CF_FIELD) {
      const v = String(el.value || '').trim();
      const was = st.cfShape;
      st.cfShape = v ? cfShape(v) : null;
      if (was !== st.cfShape) api.render();
    }
  },
  async press(a, el, st, api) {
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : null;
    if (a === 'ph-open') {
      const s = st.status || {};
      const url = v === 'cf-token' ? (CF_LINK_RE.test(String(s.tokenLink || '')) ? s.tokenLink : null) : LINKS[v === 'github-tokens' ? 'githubTokens' : v] || null;
      if (url) api.external(url);
      return;
    }
    if (a === 'ph-copy') { await api.copy(v === 'name' ? SERVER_NAME : String((st.status && st.status.address) || st.address || '')); return; }
    if (a === 'ph-backup') { api.open({ section: 'backup' }); return; }
    if (a === 'ph-domain') {
      st.domains = el.checked ? Array.from(new Set(st.domains.concat([v]))) : st.domains.filter((d) => d !== v);
      st.error = st.domains.length ? null : { simple: PHONE_WORDS.noDomain };
      api.render(); api.focus(el.id || ''); return;
    }
    if (a === 'ph-domains') { st.domains = ((st.status && st.status.domains) || []).slice(); st.error = null; st.said = ''; st.page = 'domains'; api.render(); api.focus('su-title'); return; }
    if (a === 'ph-domains-keep') { st.error = null; st.page = null; api.render(); api.focus('su-ph-domains'); return; }
    if (a === 'ph-domains-save') {
      if (st.busy) return;
      if (!st.domains.length) { st.error = { simple: PHONE_WORDS.noDomain }; api.render(); return; }
      st.busy = true; st.error = null; api.render();
      const j = await api.put('/api/cloud/domains', { domains: st.domains.slice() }).catch(() => null);
      st.busy = false;
      if (!api.isCurrent(st)) return;
      if (!j || j.ok !== true) { st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer, so it is not known whether the change was saved.' }; api.render(); return; }
      const ci = j.cloudIndex;
      st.said = PHONE_WORDS.domainsSent + (ci && ci.ok === false && ci.line ? ' ' + ci.line : '');
      const s2 = await api.get('/api/cloud/status').catch(() => null);
      if (s2 && s2.ok) st.status = s2;
      st.page = null;
      api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
      api.render(); api.focus('su-ph-domains'); return;
    }
    if (a === 'ph-prev') { forget(st.gh); api.clear(GH_FIELD); api.clear(CF_FIELD); cfReset(st); st.error = null; st.step = Math.max(1, st.step - 1); api.render(); api.focus('su-title'); return; }
    if (a === 'ph-next') {
      if (st.step === 1 && !st.domains.length) { st.error = { simple: PHONE_WORDS.noDomain }; api.render(); return; }
      st.error = null; st.step += 1; api.render();
      if (st.step === 2) await this.github(st, api);
      if (st.step === 5) await this.ask(st, api);
      api.focus('su-title'); return;
    }
    // Step 2: the shared GitHub token step, for the row "Phone & web".
    if (a === 'ph-gh-create') { const r = st.gh.row || {}; api.external(githubTokenUrl({ use: 'phone', owner: r.owner || '', can: 'r' })); return; }
    if (a === 'ph-gh-check') { readField({ value: api.value(GH_FIELD) }, st.gh, ghApi(st, api), (token) => api.post('/api/github-access/check', { row: 'phone', token })); api.focus(GH_FIELD); return; }
    if (a === 'ph-gh-save') {
      const g = st.gh;
      if (g.busy || !(g.see && ghSeen(st).ok)) return;
      let token = String(api.value(GH_FIELD) || '').trim();
      api.clear(GH_FIELD); clearTimeout(g.timer); g.seq++;
      g.busy = true; g.error = null; api.render();
      const j = await api.put('/api/github-access/phone', { token }).catch(() => null);
      token = '';
      g.busy = false; g.see = null;
      if (!j || j.ok !== true) { if (j && j.see) g.see = j.see; else g.error = { simple: (j && j.error) || 'The Curator did not answer, so it is not known whether the GitHub token was saved.' }; api.render(); api.focus(GH_FIELD); return; }
      if (Array.isArray(j.rows)) api.github(j.rows);
      g.row = (j.rows || []).find((r) => r.id === 'phone') || g.row; g.replace = false;
      st.step = 3; api.render(); api.focus('su-title'); return;
    }
    // AUDIT421 I2: finish a Remove that left the index branch (no Cloudflare token).
    if (a === 'ph-remove-rest') {
      if (st.busy) return;
      st.busy = true; st.error = null; api.render();
      const j = await api.post('/api/cloud/remove', { token: '' }).catch(() => null);
      st.busy = false;
      if (!api.isCurrent(st)) return;
      if (j && (j.ok || j.code === 'remove-partial')) {
        st.page = 'remove';
        st.removed = { ok: j.ok === true, effects: j.effects || [], words: j.words, fix: j.fix, left: j.left };
        if (j.ok) { const d = await api.del('/api/github-access/phone').catch(() => null); st.removed.tokenGone = !!(d && d.ok); if (d && Array.isArray(d.rows)) api.github(d.rows); }
        const s = await api.get('/api/cloud/status').catch(() => null);
        if (s && s.ok) st.status = s;
        api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
      } else st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer. Nothing was changed.' };
      api.render(); api.focus(st.removed ? 'su-title' : 'su-ph-remove-rest'); return;
    }
    // Step 3 and Update / Remove: the Cloudflare token, used for ONE call.
    if (a === 'ph-account') { st.account = v; api.render(); api.focus('su-ph-acc-' + v); return; }
    if (a === 'ph-deploy' || a === 'ph-update-go' || a === 'ph-remove-go') {
      if (st.busy) return;
      let token = String(api.value(CF_FIELD) || '').trim();
      if (!cfShape(token)) { st.cfShape = false; api.render(); api.focus(CF_FIELD); return; }
      st.busy = true; st.error = null; st.steps = null; api.render();
      const seq = ++st.seq;
      // The progress line: read only while this call is pending (no timer of its own after it).
      const watch = async () => {
        while (st.busy && st.seq === seq && api.isCurrent(st)) {
          await new Promise((r) => setTimeout(r, 900));
          if (!st.busy || st.seq !== seq) break;
          const s = await api.get('/api/cloud/status').catch(() => null);
          if (st.busy && st.seq === seq && s && s.running && Array.isArray(s.running.steps)) { st.steps = s.running.steps; api.render(); }
        }
      };
      watch();
      const url = a === 'ph-deploy' ? '/api/cloud/deploy' : a === 'ph-update-go' ? '/api/cloud/update' : '/api/cloud/remove';
      const body = a === 'ph-deploy' ? { token, domains: st.domains.slice(), ...(st.account ? { account: st.account } : {}) } : { token };
      const j = await api.post(url, body).catch(() => null);
      token = '';
      st.busy = false; st.seq++;
      if (!api.isCurrent(st)) return;
      if (j && Array.isArray(j.steps)) st.steps = j.steps;
      if (a === 'ph-remove-go') {
        if (j && (j.ok || j.code === 'remove-partial')) {
          api.clear(CF_FIELD); cfReset(st);
          st.removed = { ok: j.ok === true, effects: j.effects || [], words: j.words, fix: j.fix, left: j.left };
          if (j.ok) { const d = await api.del('/api/github-access/phone').catch(() => null); st.removed.tokenGone = !!(d && d.ok); if (d && Array.isArray(d.rows)) api.github(d.rows); }
          api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
          api.render(); api.focus('su-title'); return;
        }
      } else if (j && j.ok) {
        api.clear(CF_FIELD); cfReset(st);
        if (a === 'ph-deploy') { st.address = j.address || ''; st.step = 4; } else { st.page = null; st.said = 'Your server is updated.'; }
        const s = await api.get('/api/cloud/status').catch(() => null);
        if (s && s.ok) st.status = s;
        api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
        if (a === 'ph-update-go') await this.ask(st, api);
        api.render(); api.focus('su-title'); return;
      } else if (j && a === 'ph-deploy' && (j.code === 'not-answering' || j.code === 'wrong-version') && j.address) {
        // The server was made and kept: it is set up; the address step says the rest, and Checking asks again.
        api.clear(CF_FIELD); cfReset(st); st.address = j.address; st.step = 4; st.said = j.words + ' ' + j.fix;
        const s = await api.get('/api/cloud/status').catch(() => null);
        if (s && s.ok) st.status = s;
        api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
        api.render(); api.focus('su-title'); return;
      }
      if (j && j.code === 'cf-choose-account' && Array.isArray(j.accounts)) st.accounts = j.accounts.slice(0, 20);
      st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer. Nothing was changed.' };
      api.render(); api.focus(j && j.code === 'cf-choose-account' ? 'su-ph-acc-' + ((st.accounts || [])[0] || {}).id : CF_FIELD); return;
    }
    // Step 4 and the row: a pairing code from the server, said in the person's own time zone.
    if (a === 'ph-pair') {
      if (st.codeBusy) return;
      st.codeBusy = true; api.render();
      const tz = timeZoneHere();
      const j = await api.post('/api/cloud/pairing-code', tz ? { timeZone: tz } : {}).catch(() => null);
      st.codeBusy = false;
      st.code = j && j.ok && /^\d{8}$/.test(String(j.code)) ? { ok: true, code: String(j.code), expiresAt: j.expiresAt || null } : { ok: false, words: (j && j.words) || 'No pairing code came back.', fix: (j && j.fix) || 'Press again.' };
      api.render(); api.focus('su-ph-pair'); return;
    }
    if (a === 'ph-check') { await this.ask(st, api); api.focus('su-ph-check') || api.focus('su-ph-done'); return; }
    if (a === 'ph-done') { api.finish({ section: 'connect', outcome: { kind: 'ready', text: PHONE_WORDS.done } }); return; }
    if (a === 'ph-signout') {
      if (st.busy) return;
      st.busy = true; st.error = null; st.said = ''; api.render();
      const j = await api.post('/api/cloud/sign-out-all', {}).catch(() => null);
      st.busy = false;
      if (j && j.ok) st.said = 'Every phone and web app is signed out' + (Number.isInteger(j.signedOut) ? ' (' + j.signedOut + ')' : '') + '. Each signs in again with a new pairing code.';
      else st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer.' };
      api.render(); api.focus('su-ph-signout'); return;
    }
    if (a === 'ph-update') { st.page = 'update'; st.error = null; cfReset(st); api.render(); api.focus('su-ph-cf-create'); return; }
    if (a === 'ph-remove') { st.page = 'remove'; st.removed = null; st.error = null; cfReset(st); api.render(); api.focus('su-ph-keep'); return; }
    if (a === 'ph-keep') { api.clear(CF_FIELD); cfReset(st); st.page = null; st.error = null; api.render(); api.focus(st.removed ? 'su-title' : 'su-ph-remove'); return; }
    if (a === 'ph-removed') { api.finish({ section: 'connect', outcome: { kind: 'ready', text: 'Phone & web is removed.' } }); }
  },
};

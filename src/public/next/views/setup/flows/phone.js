// views/setup/flows/phone.js — CLAUDE & CHATGPT "on your phone and the web"
// (v4.21.0, WP5; PROPOSAL §4 and the owner's amendments of 2026-12-20; named
// "Phone & web" until the WP8 design pass, W21): Claude and ChatGPT on a phone
// and the web read the person's brain, through a small server on their OWN free
// Cloudflare account that reads the copy Backup keeps on GitHub. The on-disk,
// route and API names stay `phone` / `/api/cloud`.
//
// THE ACTION-ROW RULE (v4.21.0, WP8 W3/W6/W7/W14/W17/W18/W20): every screen
// ends in ONE `mainActs` row at the content's left edge (primary, secondaries,
// a destructive outline last; the wide form adds Back inside it). A control
// that belongs to one numbered step stays inside that step.
//
// The agents' row `phone` opens this flow. Not set up: four steps on the steps
// rail (what it reads → a GitHub token that only reads → Cloudflare → add it to
// Claude or ChatGPT). Steps 3 and 4 are one live picture each (v4.22.0, owner
// 2026-12-22; shared/live-steps.js), and "Checking" is a part of the fourth. Set up: the row's page (the address with Copy,
// Show a code, Sign out every app, Update when one is available, Remove with
// one confirm that lists every effect).
//
// TOKENS. Both stay in their password fields and NOWHERE else: never in `st`,
// an address or the page; they are read at the press (api.value) and sent in a
// request's body. The GitHub token is the row "Claude & ChatGPT" of GitHub access
// (the same check and save, POST /api/github-access/check and PUT
// /api/github-access/phone: one place per token). The Cloudflare token's field is
// emptied when the call has answered; the server keeps it on this computer only
// with the tick "Keep it on this computer" (v4.24.0; cloud-deploy.js). The page
// never sees a kept token: `status.tokenKept` says only since when. With it an
// update is ONE press, shown as the same live picture as the set-up.
//
// Nothing is asked of the server until the person opens the row (POST
// /api/cloud/check), and there is no timer: while a deploy, update or removal
// is pending, its steps are read from GET /api/cloud/status for the picture or
// the progress line, and only then. While an app is being added, the server is
// asked when the person comes back to this window, or presses Check again.
//
// THE PICTURE FOLLOWS, IT NEVER LEADS: `st.live` holds the server's own steps
// (paced by shared/live-steps.js), `st.end` how the set-up ended. A panel closed
// meanwhile finds both again (status `running` and `last`).

import { button, linkButton, infoTip } from '../../../shared/button.js';
import { markerShape } from '../../../shared/status.js';
import { stepsRail } from '../../../shared/viz.js';
import { fmtAge } from '../../../shared/format.js';
import { notice } from '../../../shared/notice.js';
import { liveSteps, place, placeChoice, route, stack, pace, TRIP_MS } from '../../../shared/live-steps.js';
import { stepsHtml, seeHtml, checkingHtml, githubTokenUrl, STEP_WORDS } from '../../../shared/github-step.js';
import { dayOf } from '../github.js';
import { copyButton } from '../level.js';
import { techText, actOf } from '../parts.js';
import { tokenField, lifeLine, readField, forget } from './github-token.js';
import { esc, refusalHtml, fieldHtml, liveLine, mainActs, TELL } from './common.js';
import { askSaves, savesRowsHtml, pressSaves, needsRecheck, toolsHtml } from './phone-saves.js';
import { stopOf, STOP_CODES } from './phone-stop.js';

export const PHONE_STEPS = Object.freeze(['What it reads', 'GitHub token', 'Cloudflare', 'Add to an app']);
export const GH_FIELD = 'su-ph-gh-token';
export const CF_FIELD = 'su-ph-cf-token';
/** The server's name as Claude and ChatGPT show it (the server supplies it: cloud/worker, resource_name). */
export const SERVER_NAME = 'My Curator Cloud MCP';
/** The two apps of step 4: how each is added, with nothing said twice. */
export const APPS = Object.freeze({
  claude: Object.freeze({ name: 'Claude', open: 'Open claude.ai', path: 'Settings › Connectors › Add custom connector', paste: 'Paste the address',
    after: 'Leave the sign-in on <b>OAuth</b>. Press <b>Add</b>, then <b>Connect</b>. “Not verified by Anthropic” is expected: the server is your own.' }),
  chatgpt: Object.freeze({ name: 'ChatGPT', open: 'Open chatgpt.com', path: 'Settings › Plugins › Add custom MCP server', paste: 'Paste both',
    after: 'Leave the sign-in on <b>OAuth</b>. Tick <b>I understand…</b>, then press <b>Create as a plugin</b>.' }),
});
/** The names the two filled-in pages give a NEW token (shared/github-step.js NAMES.phone, cloud-deploy.js CF_TOKEN_NAME). */
export const GH_TOKEN_NAME = 'The Curator Claude and ChatGPT';
export const CF_TOKEN_NAME = 'The Curator - Claude and ChatGPT';

/** The only addresses this flow opens (wire.js api.external allows these hosts). */
export const LINKS = Object.freeze({
  claude: 'https://claude.ai/settings/connectors',
  chatgpt: 'https://chatgpt.com/',
  signup: 'https://dash.cloudflare.com/sign-up',
  workers: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages',
  githubTokens: 'https://github.com/settings/personal-access-tokens',
  cfTokens: 'https://dash.cloudflare.com/profile/api-tokens',
});
const CF_LINK_RE = /^https:\/\/dash\.cloudflare\.com\/profile\/api-tokens\?/;

export const PHONE_WORDS = Object.freeze({
  title: 'Claude & ChatGPT',
  sub: 'on your phone and the web',
  gloss: 'Claude and ChatGPT on your phone and the web read your brain, through a small server on your own free Cloudflare account. They save nothing until you switch it on here.',
  // What stands before step 1: one attention notice (title + line) and Open Backup (W3).
  noBackup: Object.freeze({ title: 'Backup is not connected yet.', line: 'Claude and ChatGPT read the copy Backup keeps on GitHub. Connect Backup first.' }),
  notGitHub: Object.freeze({ title: 'Your Backup is not on GitHub yet.', line: 'Claude and ChatGPT read the copy Backup keeps on GitHub. Put Backup on GitHub first, then come back.' }),
  notBackedUp: Object.freeze({ title: 'Nothing is backed up yet.', line: 'Claude and ChatGPT read the copy Backup keeps on GitHub. Back up once first, then come back.' }),
  openBackup: 'Open Backup',
  domainsLead: 'Your domains, all ticked. Untick the ones your phone must not read.',
  domainsEditLead: 'Choose the domains your phone may read.',
  sharedNever: 'Shared Brain copies are never included.',
  noDomain: 'Tick at least one domain.',
  ghSaved: 'Saved in GitHub access as “Claude & ChatGPT”',
  ghLead: 'A GitHub token that can only read your Backup repository. It is kept in GitHub access, row “Claude & ChatGPT”.',
  cfLead: 'The Curator creates your server on your own free Cloudflare account, with a Cloudflare token from you.',
  cfSignup: 'No Cloudflare account?',
  cfSignupLink: 'Sign up free (email only)',
  // C1 §3: a new account has no workers.dev address, and Cloudflare tells us only once we hold a token. So it is said first.
  cfWorkers: 'Never used Workers there?',
  cfWorkersLink: 'Open Workers & Pages',
  cfWorkersThen: ' once and choose your workers.dev name: your server’s address ends in it.',
  cfCreate: 'Create the Cloudflare token',
  cfShape: 'That doesn’t look like a Cloudflare token. Copy the whole Cloudflare token from Cloudflare’s page (the line under “Copy”) and paste it again.',
  // "…when you press <b>verb</b>, and never shown again." The verb is the page's own (W18).
  cfLooks: (verb) => 'It is checked with Cloudflare when you press <b>' + esc(verb) + '</b>, and never shown again.',
  deploy: 'Create my server',
  // Step 3, the picture (v4.22.0).
  picture: 'Creating your server',
  starting: 'Starting',
  // v4.24.0: the tick under the pasted token, and what it says while the picture stands there.
  keep: 'Keep it on this computer',
  keepLine: 'Then the next update is one press. Whoever steals it could change your server and other Workers in that Cloudflare account.',
  keepAdvice: 'Do you run other things in that Cloudflare account? Then create one of its own for The Curator.',
  once: (keep) => (keep ? 'Cloudflare token pasted. It stays on this computer, for updates in one press.' : 'Cloudflare token pasted. It is used once and not kept.'),
  slow: (n) => 'Cloudflare needs a minute or two for a new address. Asked ' + n + ' times.',
  // v4.23.0: the old server still answers after the new one was sent. Waiting, never a fault.
  switching: 'Cloudflare is still switching over to your new server. Nothing is wrong; it can take a few minutes.',
  notSwitched: 'Your new server was sent. Cloudflare has not switched over to it yet; nothing is wrong.',
  upToDate: 'Your server is up to date and answers',
  // The picture of an update (v4.24.0).
  updating: 'Updating your server',
  staysIn: 'Your apps stay signed in, and the address stays the same.',
  lostUpdate: 'The Curator did not answer, so it is not known whether your server was updated. Close Setup and open it again to see.',
  // "Updates": the kept token and the way out.
  updates: 'Updates',
  onePress: 'One press',
  keptHere: 'Cloudflare token kept on this computer',
  stopKeeping: 'Stop keeping it',
  stopLine: '<b>Stop keeping it</b> deletes it here at once, then opens Cloudflare’s page, where you delete the Cloudflare token itself.',
  stopped: 'The Cloudflare token is deleted from this computer. On Cloudflare’s page, delete “' + CF_TOKEN_NAME + '” too.',
  keepFailed: 'The Cloudflare token could not be kept on this computer, so the next update asks for one.',
  older: (kept) => 'Your older Cloudflare tokens are no longer needed. On Cloudflare’s page, delete ' + (kept ? 'every “' + CF_TOKEN_NAME + '” but the newest.' : 'each “' + CF_TOKEN_NAME + '”.'),
  openTokens: 'Open Cloudflare tokens',
  clean: 'Nothing was left on your Cloudflare account.',
  leftBehind: (w) => 'Not everything could be taken away again: in Cloudflare, delete what is named ' + w + '.',
  next: 'Next: add it to Claude or ChatGPT.',
  again: 'Check again',
  aFewMore: 'It can take a few more minutes. Then press “Check again”.',
  notYetUp: 'Your server does not answer yet.',
  aMinute: 'A new workers.dev address can take a minute or two. Press “Check again”.',
  noCopy: 'Your server answers, but GitHub does not have everything yet',
  sendAgain: 'Send it again',
  newToken: 'Create a new Cloudflare token',
  retry: 'Try again',
  lost: 'The Curator did not answer, so it is not known whether your server was created. Close Setup and open it again to see.',
  account: 'Which Cloudflare account should your server live on?',
  // Step 4, the picture: the two apps are the choice, and only the chosen one's steps are open.
  addPicture: 'Add your server to Claude or ChatGPT',
  choose: Object.freeze({ words: 'Choose one, or add both', more: 'Add it on the web. The phone app of the same account then has it too.' }),
  waitsFor: (app) => ({ words: 'Waiting for ' + app + ' to sign in', more: 'Come back here afterwards: The Curator then asks your server.' }),
  notYet: (app) => ({ words: app + ' has not signed in yet', more: 'Type the code on your server’s page and press Allow, then come back here.' }),
  isIn: (app) => ({ words: app + ' is signed in', more: 'Try it: “Use ' + SERVER_NAME + ': list my domains”.' }),
  hasAsked: (app) => ({ words: app + ' asked, and your server answered', more: 'It is on your phone too, in the same account.' }),
  notKnown: Object.freeze({ words: 'Which app has signed in is not known', more: 'Your server has an older version, which cannot say it. Your apps work all the same.' }),
  codeEnded: 'That code has ended or was used up.',
  later: 'Do this later',
  laterSaid: 'Your server is ready. Add it to Claude or ChatGPT here any time.',
  addApp: 'Add an app',
  apps: 'Apps',
  pairFor: (app) => 'Show a code for ' + app,
  pairShow: 'Show a code',
  pairNew: 'Show a new code',
  // W10, W13: the code box says who it is for, what to do, and that it works once.
  pairHow: 'Type it on your server’s sign-in page and press <b>Allow</b>.',
  pairOne: 'One code signs in one app.',
  pairLife: 'It works once, for 10 minutes.',
  done: 'Claude & ChatGPT is connected.',
  answers: 'Your server answers',
  // v4.25.0: it answers, but GitHub refuses the token it reads with (cloud-deploy.js serverStatus).
  noGitHub: 'Your server cannot read GitHub. Put the GitHub token in Setup › GitHub access.',
  signOut: 'Sign out every app',
  signInsClosed: 'Too many sign-ins were started today, so your server takes no new ones. Show a code to open them again; apps already signed in keep working.',
  // v4.21.0: what the phone reads can change after set-up; the index is sent at once.
  reads: 'Reads',
  readsLead: 'Your phone and the web read these domains:',
  changeDomains: 'Change',
  domainsSave: 'Save and send the index',
  domainsSent: 'Saved. Your phone now reads the domains ticked here.',
  update: 'Update',
  newer: 'Your server has a newer version',
  updateGo: 'Update my server',
  halfMinute: 'About half a minute. Your apps stay signed in.',
  needsToken: 'It needs a Cloudflare token from you. Your apps stay signed in.',
  elsewhere: (name) => 'Update it on ' + (name || 'the computer that keeps its Cloudflare token') + ' with one press, or paste a Cloudflare token here.',
  updateLead: (keep) => (keep ? 'One last time with a Cloudflare token. Afterwards an update is one press.' : 'This update needs a Cloudflare token, and so will the next one.'),
  // This computer has no key to the server: another one shows the codes. `move` = the way to change that.
  move: 'Show codes here instead',
  moveUpdate: 'Update also moves the codes to this computer.',
  moveLead: 'This gives your server a new key, for this computer. The other computer then shows no codes; signed-in apps stay signed in.',
  moveGo: 'Show codes here',
  moved: 'Pairing codes are shown on this computer now.',
  remove: 'Remove Claude & ChatGPT',
  removeAsk: 'Remove',
  removeLead: 'Remove takes your server away. Claude and ChatGPT then read nothing.',
  removeByHand: 'Afterwards, four things only you can do: delete the GitHub token and the Cloudflare token, and remove My Curator Cloud MCP from Claude and from ChatGPT. The next page has a button for each.',
  // W19: why a new Cloudflare token, said once, as a part of the steps.
  removeEyebrow: 'A Cloudflare token deletes the server',
  removeWhy: 'No Cloudflare token is kept on this computer. Deleting your server needs one from the same filled-in page.',
  removeRest: 'Remove the rest',
  removed: 'Claude & ChatGPT is removed.',
  byHand: 'Four things only you can do',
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

/** What stands before step 1: null, or { title, line } (an attention notice; Open Backup is the one way on). Pure. */
export function beforeOf(status) {
  const b = status && status.before;
  if (!status || status.setUp === true || !b) return null;
  if (!b.backup) return PHONE_WORDS.noBackup;
  if (!b.onGitHub) return PHONE_WORDS.notGitHub;
  if (!b.backedUp) return PHONE_WORDS.notBackedUp;
  return null;
}

/** The progress line of a running update or removal (cloud-deploy.js steps). Pure. */
export function progressHtml(steps) {
  const list = Array.isArray(steps) ? steps : [];
  if (!list.length) return '';
  const kind = (s) => (s.state === 'done' ? 'ready' : s.state === 'doing' ? 'working' : s.state === 'failed' ? 'error' : 'off');
  return '<ul class="su-steps su-ph-progress" aria-live="polite" data-never-pro' + TELL + '="progress">' + list.map((s) => '<li>' + markerShape(kind(s), 16) + '<span>' + esc(s.words || s.id) + (s.state === 'doing' && s.switching ? '<small>' + esc(PHONE_WORDS.switching) + '</small>' : '') + '</span></li>').join('') + '</ul>';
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
    ? pagePicture('github.com · New fine-grained token', ['Token name: ' + GH_TOKEN_NAME, 'Expiration: 365 days', 'Contents: Read-only'], ['Generate token', 'Copy'])
    : pagePicture('dash.cloudflare.com · Create Custom Token', (perms && perms.length ? perms : PERMS_DEFAULT).concat(['Account Resources: All accounts']), ['Continue to summary', 'Create Token', 'Copy']);
  // The kit's ⓘ (shared/button.js infoTip): the words from shared/explainers.js, the drawing as its figure.
  return '<span class="su-ph-tip">' + (which === 'github' ? infoTip({ id, key: 'setup.phone-github-page', figure: pic }) : infoTip({ id, key: 'setup.phone-cloudflare-page', figure: pic })) + '</span>';
}

// ── The parts of the screen ──────────────────────────────────────────────
/** The steps rail. */
const rail = (n) => '<div class="su-rail">' + stepsRail({ label: PHONE_WORDS.title, kind: 'wizard', steps: PHONE_STEPS.map((l, i) => ({ label: l, state: i + 1 < n ? 'done' : i + 1 === n ? 'now' : 'todo' })) }) + '</div>';
const act = (a, v) => ({ 'data-su-act': a, ...(v !== undefined ? { 'data-su-value': v } : {}) });
const tick = (t) => '<span>' + markerShape('ready', 14) + esc(t) + '</span>';
const ext = (label, which, id) => button({ kind: 'secondary', size: 'sm', label, icon: 'ext', id, attrs: act('ph-open', which) });
/** A control that belongs to one numbered step: inside that step, in the step's own row. */
const stepActs = (html) => '<p class="su-acts">' + html + '</p>';
const copyB = (which) => copyButton({ id: 'su-ph-copy-' + which, size: 'sm', label: 'Copy', attrs: act('ph-copy', which) });

/** One framed row: what, its value, its one control. `text`: the value is words, not an address. */
const kv = (k, v, control, text) => '<div class="su-ph-addr"><span class="su-ph-k">' + esc(k) + '</span>' + (text ? '<span class="su-ph-v su-ph-vt">' + v + '</span>' : '<code class="su-ph-v">' + esc(v) + '</code>') + control + '</div>';
/** The pairing code on the row's page: the code, its Copy, and one caption that says what to do and that it works once (W10, W13). */
function codeBox(st) {
  const c = st.code;
  if (!c) return '';
  if (c.ok === false) return codeRefused(c);
  return '<div class="su-ph-codebox" aria-live="polite" data-never-pro><p class="su-ph-code"><span class="visually-hidden">Pairing code: </span>' + esc(codeSpaced(c.code)) + '</p>' + copyB('code') +
    '<small>' + PHONE_WORDS.pairOne + ' ' + PHONE_WORDS.pairHow + ' ' + codeLife(c) + '</small></div>';
}
const codeRefused = (c) => refusalHtml({ simple: c.words + (c.fix ? ' ' + c.fix : '') });
const codeLife = (c) => (c.expiresAt ? 'It works once, until ' + esc(hhmm(c.expiresAt)) + '.' : esc(PHONE_WORDS.pairLife));
/** The code is for this app (step 4), or for any (the row's page: `which` ''). */
const codeHere = (st, which) => !!st.code && (st.code.for || '') === which;
const pairButton = (st, which, label) => button({ kind: 'secondary', size: 'sm', label: codeHere(st, which) && st.code.ok !== false ? PHONE_WORDS.pairNew : label,
  id: 'su-ph-pair' + (which ? '-' + which : ''), disabled: st.codeBusy, attrs: act('ph-pair', which) });

/** The person's answer to "may this computer keep it?": ticked unless they untick it (owner, 2026-12-23). */
const keepBox = (st) => '<label class="su-ph-keep"><input type="checkbox" class="cur-check" id="su-ph-keep-token" data-su-act="ph-keep-token"' + (st.keep ? ' checked' : '') + (st.busy ? ' disabled' : '') + '>' +
  '<span><b>' + esc(PHONE_WORDS.keep) + '</b><small>' + esc(PHONE_WORDS.keepLine) + '</small></span></label>';
/** Why the form is here although a token was kept: Cloudflare refused it. Said first, above the steps that repair it. */
const whyHtml = (st) => (st.why ? refusalHtml({ simple: st.why }) : '');

/** The Cloudflare token's steps: open the filled-in page, what is filled in, what you do, paste; then the row. `verb` = the one primary, `verb.name` its idle label, `verb.keeps` the tick; `first` = what must exist before the token (set-up only); `folded`: the picture stands in their place, so they have no row of their own. */
function cfStepsHtml(st, verb, why, first, folded) {
  const s = st.status || {};
  const perms = Array.isArray(s.permissions) && s.permissions.length ? s.permissions : PERMS_DEFAULT;
  const busy = !!st.busy;
  const looks = PHONE_WORDS.cfLooks(verb.name || verb.label);
  // No tick under the field (v4.21.1): only the token's SHAPE is known here; Cloudflare checks it at the press.
  const steps = '<ol class="su-gs">' +
    '<li id="su-ph-cf-1"><span class="su-gs-n">1</span><p class="su-gs-t">Open Cloudflare ' + pictureTip('su-ph-cf-pic', 'cloudflare', perms) + '</p>' + (first || '') +
      (why ? '<p class="su-gs-then">' + esc(why) + '</p>' : '') +
      stepActs(button({ kind: 'secondary', label: PHONE_WORDS.cfCreate, icon: 'ext', id: 'su-ph-cf-create', attrs: act('ph-open', 'cf-token') })) +
      '<p class="su-gs-in"><span>Filled in for you:</span>' + perms.map(tick).join('') + tick('name ' + CF_TOKEN_NAME) + '</p></li>' +
    '<li id="su-ph-cf-2"><span class="su-gs-n">2</span><p class="su-gs-t">On Cloudflare, you do</p><p class="su-gs-then">Press <b>Continue to summary</b>, then <b>Create Token</b>, then <b>Copy</b>.</p></li>' +
    '<li id="su-ph-cf-3"><span class="su-gs-n">3</span><p class="su-gs-t">Paste it here</p>' +
      fieldHtml({ id: CF_FIELD, label: 'Cloudflare token', secret: true, busy, placeholder: 'Paste the Cloudflare token' }).replace('<label class="cn-label"', '<label class="visually-hidden"') +
      (st.cfShape === false ? liveLine('su-gs-why', esc(PHONE_WORDS.cfShape), 'alert', ' data-never-pro') : '<p class="su-gs-then">' + looks + '</p>') + (verb.keeps ? keepBox(st) + (first ? '<p class="su-gs-then">' + esc(PHONE_WORDS.keepAdvice) + '</p>' : '') : '') + '</li></ol>';
  const accounts = Array.isArray(st.accounts) && st.accounts.length ? '<div class="su-pick" role="radiogroup" aria-label="' + esc(PHONE_WORDS.account) + '"><p class="su-ph">' + esc(PHONE_WORDS.account) + '</p>' +
    st.accounts.map((a) => button({ kind: 'secondary', size: 'sm', label: (a.name || 'Account') + (st.account === a.id ? ' ✓' : ''), id: 'su-ph-acc-' + a.id, attrs: act('ph-account', a.id) })).join('') + '</div>' : '';
  if (folded) return steps;
  const go = Object.assign({}, verb); delete go.name; delete go.keeps;
  return steps + accounts + progressHtml(st.steps) + (st.error ? refusalHtml(st.error, false) : '') +
    mainActs({ ...go, disabled: busy || st.cfShape !== true || (Array.isArray(st.accounts) && st.accounts.length > 0 && !st.account) });
}

function domainPick(st) {
  const all = (st.status && st.status.domainsHere) || [];
  return '<div class="su-pick" role="group" aria-label="Your domains your phone may read">' + all.map((d) =>
    '<label class="su-opt"><input type="checkbox" class="cur-check" data-su-act="ph-domain" data-su-value="' + esc(d) + '"' + (st.domains.indexOf(d) !== -1 ? ' checked' : '') + '><b>' + esc(d) + '</b></label>').join('') + '</div>';
}

/** v4.21.0: the ticked domains, changed after set-up (the same list as step 1). Back (the row's page) is the one way out. */
function domainsEditHtml(st) {
  return '<p class="su-lead">' + esc(PHONE_WORDS.domainsEditLead) + '</p>' + domainPick(st) + '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.sharedNever) + '</p>' +
    (st.error ? refusalHtml(st.error, false) : '') +
    mainActs({ label: st.busy ? 'Sending…' : PHONE_WORDS.domainsSave, id: 'su-ph-domains-save', disabled: st.busy || !st.domains.length, attrs: act('ph-domains-save') });
}

function step1(st) {
  const list = domainPick(st);
  return '<p class="su-lead">' + esc(PHONE_WORDS.domainsLead) + '</p>' + list + '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.sharedNever) + '</p>' +
    (st.error ? refusalHtml(st.error, false) : '') + mainActs({ label: 'Continue', id: 'su-ph-next-1', disabled: !st.domains.length, attrs: act('ph-next') });
}

function ghSeen(st) {
  const r = st.gh.row || {};
  return seeHtml(st.gh.see, { name: PHONE_WORDS.title, kept: !!r.saved, had: new Set(), owner: r.owner, org: null, needs: '',
    life: st.gh.see && st.gh.see.reached !== false && !st.gh.see.limited ? lifeLine(st.gh.see.endsAt, st.gh.see.noEnd === true) : '' });
}
/** The read token is saved and works: step 2 says so and goes on. */
const ghWorks = (r) => !!(r && r.saved && !r.stopped && r.state !== 'refused' && r.state !== 'ended' && r.state !== 'no-access');
function step2(st) {
  const r = st.gh.row;
  if (!r) return '<p class="su-card-s" aria-busy="true">Reading GitHub access…</p>';
  if (ghWorks(r) && !st.gh.replace) {
    return '<p class="su-lead">' + esc(PHONE_WORDS.ghLead) + '</p><ul class="su-steps" data-never-pro><li>' + markerShape('ready', 16) + '<span><b>' + esc(PHONE_WORDS.ghSaved) + '</b>' +
      (r.endsAt ? ' · works until ' + esc(dayOf(r.endsAt)) : '') + '</span></li></ul>' + mainActs({ label: 'Continue', id: 'su-ph-next-2', attrs: act('ph-next') });
  }
  const g = st.gh;
  const see = g.see ? ghSeen(st) : null;
  const past = !!(g.see || g.checking);
  const repo = r.repos && r.repos[0] ? String(r.repos[0].name).split('/').pop() : '';
  const steps = stepsHtml({ use: 'phone', owner: r.owner || '', can: 'r', repos: repo ? [repo] : [], older: false, guest: false, past, at: 'su-ph-gs', createId: 'su-ph-gh-create',
    act: (n) => act('ph-gh-' + n), field: tokenField(GH_FIELD, false, g.busy), see: g.checking ? checkingHtml() : see ? see.html : '', why: g.shape ? STEP_WORDS.shape : see ? see.why : '' });
  return '<p class="su-lead">' + esc(PHONE_WORDS.ghLead) + ' ' + pictureTip('su-ph-gh-pic', 'github') + '</p>' + steps + (g.error ? refusalHtml(g.error, false) : '') +
    mainActs({ label: g.busy ? 'Saving…' : 'Save and continue', id: 'su-ph-gh-save', disabled: g.busy || !(see && see.ok), attrs: act('ph-gh-save') });
}

/** What stands on the person's Cloudflare, from the top down (each is a step of cloud-deploy.js). */
const LAYERS = [['address', 'Address', 'globe'], ['secrets', 'Keys', 'key'], ['upload', 'Server', 'server'], ['storage', 'Sign-ins', 'storage']];
/** The sentence of each step while it runs. */
export const DOING = Object.freeze({ token: 'Cloudflare is checking the Cloudflare token', account: 'Finding your Cloudflare account', storage: 'Making room for sign-ins', upload: 'Sending your server to Cloudflare',
  secrets: 'Giving your server its keys', address: 'Switching on its address', check: 'Asking your server if it is there', index: 'Sending the copy your phone reads to GitHub' });
/** The same steps where they say something else in an update: the server stands, only its program is replaced. */
export const DOING_UPDATE = Object.freeze({ upload: 'Sending the new version to Cloudflare', secrets: 'Leaving its keys and your sign-ins as they are', check: 'Asking your server for its new version' });
const doing = (id, kind) => (kind === 'update' && DOING_UPDATE[id]) || DOING[id];
const KINDS = Object.freeze({ deploy: Object.keys(DOING), update: ['token', 'account', 'upload', 'secrets', 'check'] });
/** What travels while a step runs. */
const CARRY = { token: 'key', account: 'ask', storage: 'storage', upload: 'server', secrets: 'key', address: 'globe' };
/** Codes that a new Cloudflare token repairs. */
const TOKEN_CODES = ['cf-shape', 'cf-token-refused', 'cf-token-inactive', 'cf-permission', 'cf-no-account', 'cf-other-account'];

/** The line under the picture: { state, words, more }. Pure. */
export function liveLineOf(steps, end, kind = 'deploy') {
  const e = end || null;
  if (e && e.ok) return e.noGitHub ? { state: 'failed', words: PHONE_WORDS.noGitHub } : { state: 'done', words: PHONE_WORDS.answers, more: PHONE_WORDS.next };
  if (e && e.pending) return { state: 'still', words: e.words, more: e.fix };
  if (e) {
    const left = e.left && e.worker ? PHONE_WORDS.leftBehind(e.worker) : e.clean ? PHONE_WORDS.clean : '';
    return { state: 'failed', words: e.words, more: [e.fix, left].filter(Boolean).join(' ') };
  }
  // Between a step's end and what comes next its own sentence stays.
  const s = steps.find((x) => x.state === 'doing') || steps.filter((x) => x.state !== 'waiting').pop();
  if (!s) return { state: 'doing', words: PHONE_WORDS.starting + '…', more: kind === 'update' ? PHONE_WORDS.staysIn : '' };
  return { state: 'doing', words: doing(s.id, kind) + '…', more: s.id !== 'check' ? (kind === 'update' ? PHONE_WORDS.staysIn : '') : s.switching ? PHONE_WORDS.switching : s.tries > 1 ? PHONE_WORDS.slow(s.tries) : '' };
}
/** Step 3 while it works, and how it ended: this computer, your Cloudflare filling from the bottom up, your copy on GitHub. Pure. */
export function buildPicture(steps, end) {
  const of = (id) => steps.find((x) => x.id === id) || { state: 'waiting' };
  const is = (id) => of(id).state;
  const now = steps.find((x) => x.state === 'doing');
  const at = now ? now.id : '';
  const q = of('check');
  const run = at === 'check' ? (q.answered ? { icon: 'tick', how: 'back', n: q.tries } : q.asking ? { icon: 'ask', how: 'there', n: q.tries } : null) : CARRY[at] ? { icon: CARRY[at], how: 'going' } : null;
  const early = (state) => ['token', 'account'].some((id) => is(id) === state);
  const copy = is('index');
  return liveSteps({
    label: PHONE_WORDS.picture, attrs: TELL + '="live"',
    stage: place({ icon: 'computer', name: 'This computer', at: 'pc' }) +
      route({ id: 'su-ph-r1', dir: 'h', at: 'r1', state: is('check') === 'done' ? 'lit' : '', run }) +
      stack({ icon: 'cloud', name: 'Your Cloudflare', open: is('account') === 'done', state: early('failed') || is('check') === 'failed' ? 'bad' : early('doing') ? 'on' : '', layers: LAYERS.map(([id, name, ic]) => ({ icon: ic, name, state: is(id) })) }) +
      route({ id: 'su-ph-r2', dir: 'v', at: 'r2', state: copy === 'done' ? 'lit' : copy === 'waiting' ? 'dim' : '', run: copy === 'doing' ? { icon: 'page', how: 'going' } : null }) +
      place({ icon: 'git', name: 'GitHub', sub: 'your copy', at: 'gh', state: copy === 'waiting' ? 'dim' : copy === 'doing' ? 'on' : copy === 'failed' ? 'bad' : '' }) +
      route({ id: 'su-ph-r3', dir: 'h', at: 'r3', state: copy === 'done' ? 'lit' : 'dim' }),
    line: Object.assign({ id: 'su-ph-line' }, liveLineOf(steps, end)),
    steps: steps.map((s) => ({ words: DOING[s.id] || s.words || s.id, state: s.state })),
  });
}
/**
 * An update while it works, and where it stopped: the same places, but everything that stands there stays (address, keys,
 * sign-ins, the copy on GitHub) and only the server is made new. Pure.
 */
export function updatePicture(steps, end) {
  const of = (id) => steps.find((x) => x.id === id) || { state: 'waiting' };
  const at = (steps.find((x) => x.state === 'doing') || {}).id || '';
  const q = of('check');
  const run = at === 'check' ? (q.answered ? { icon: 'tick', how: 'back', n: q.tries } : q.asking ? { icon: 'ask', how: 'there', n: q.tries } : null) : at === 'upload' ? { icon: 'server', how: 'going' } : at === 'token' ? { icon: 'key', how: 'going' } : at === 'account' ? { icon: 'ask', how: 'going' } : null;
  const is = (id, states) => states.includes(of(id).state);
  const layer = { address: 'done', storage: 'done', secrets: is('secrets', ['doing', 'failed']) ? of('secrets').state : 'done', upload: of('upload').state };
  return liveSteps({
    label: PHONE_WORDS.updating, attrs: TELL + '="live"',
    stage: place({ icon: 'computer', name: 'This computer', at: 'pc' }) +
      route({ id: 'su-ph-r1', dir: 'h', at: 'r1', state: is('check', ['done']) ? 'lit' : '', run }) +
      stack({ icon: 'cloud', name: 'Your Cloudflare', open: true, state: ['token', 'account', 'check'].some((id) => is(id, ['failed'])) ? 'bad' : ['token', 'account'].includes(at) ? 'on' : '', layers: LAYERS.map(([id, name, ic]) => ({ icon: ic, name, state: layer[id] })) }) +
      route({ id: 'su-ph-r2', dir: 'v', at: 'r2', state: 'lit' }) + place({ icon: 'git', name: 'GitHub', sub: 'your copy', at: 'gh' }) + route({ id: 'su-ph-r3', dir: 'h', at: 'r3', state: 'lit' }),
    line: Object.assign({ id: 'su-ph-line' }, liveLineOf(steps, end, 'update')),
    steps: steps.map((s) => ({ words: doing(s.id, 'update') || s.words || s.id, state: s.state })),
  });
}
/** The one button under a picture that stands still. */
function endActs(st) {
  const e = st.end;
  if (e.ok) return mainActs({ label: 'Continue', id: 'su-ph-next-3', attrs: act('ph-next') });
  // The server stands; only the copy is missing. It can be sent again, and nobody is held here meanwhile.
  if (e.again === 'index') return mainActs({ label: PHONE_WORDS.sendAgain, id: 'su-ph-again', attrs: act('ph-send') }, null, [{ kind: 'secondary', label: 'Continue', id: 'su-ph-next-3', attrs: act('ph-next') }]);
  if (e.again === 'check') return mainActs({ label: PHONE_WORDS.again, id: 'su-ph-again', attrs: act('ph-again') });
  if (TOKEN_CODES.includes(e.code)) return mainActs({ label: PHONE_WORDS.newToken, id: 'su-ph-again', attrs: act('ph-form') });
  return mainActs({ label: PHONE_WORDS.retry, id: 'su-ph-again', attrs: act(st.kind === 'update' ? 'ph-update-go' : 'ph-deploy') }, null, e.code === 'cf-no-subdomain' ? [ext(PHONE_WORDS.cfWorkersLink, 'workers', 'su-ph-workers-2')] : []);
}

/**
 * Step 3. While it works the picture stands in place of the three form steps; they stay in the page, hidden, so the token
 * stays in its field (and nowhere else) for a second try.
 */
function step3(st) {
  const line = (words, label, id, which, then) => '<p class="su-gs-then">' + esc(words) + ' ' + linkButton({ label, id, attrs: act('ph-open', which) }) + esc(then) + '</p>';
  const first = line(PHONE_WORDS.cfSignup, PHONE_WORDS.cfSignupLink, 'su-ph-signup', 'signup', '.') +
    line(PHONE_WORDS.cfWorkers, PHONE_WORDS.cfWorkersLink, 'su-ph-workers', 'workers', PHONE_WORDS.cfWorkersThen);
  const on = !!st.live;
  const form = '<p class="su-lead">' + esc(PHONE_WORDS.cfLead) + '</p>' + cfStepsHtml(st, { name: PHONE_WORDS.deploy, label: PHONE_WORDS.deploy, id: 'su-ph-deploy', attrs: act('ph-deploy'), keeps: true }, '', first, on);
  return (on ? buildPicture(st.live, st.end) + (st.end ? endActs(st) : '<p class="kl-note">' + markerShape('ready', 14) + '<span>' + esc(PHONE_WORDS.once(st.keep)) + '</span></p>') : '') +
    '<div id="su-ph-form"' + (on ? ' hidden' : '') + '>' + form + '</div>';
}

// ── Step 4 ───────────────────────────────────────────────────────────────
/** One app: 'unknown' (an older server cannot say it) · 'none' · 'code' (a code is waiting for it) · 'in' · 'asked'. Pure. */
export function appState(st, id) {
  const c = st.check && st.check.ok === true ? st.check : null;
  const rec = c && c.apps ? c.apps[id] : null;
  if (rec) return rec.askedAt && Date.parse(rec.askedAt) >= Date.parse(rec.signedInAt) ? 'asked' : 'in';
  if (st.waitsFor === id) return 'code';
  return c && c.apps === null ? 'unknown' : 'none';
}
const APP_IDS = Object.keys(APPS);
const APP_SUB = { unknown: 'not known', none: 'not added', code: 'waiting for you', in: 'signed in', asked: 'signed in' };
/** The server was sent and Cloudflare has not switched over to it yet (cloud-deploy.js serverStatus). */
const isSwitching = (c) => !!c && (c.switching === true || c.code === 'switching');
const isIn = (s) => s === 'in' || s === 'asked';
const codeUp = (st) => !!(st.code && st.code.ok && codeHere(st, st.waitsFor || '') && !(st.code.expiresAt && Date.parse(st.code.expiresAt) <= Date.now()));

/** It answers, but cannot read GitHub: said in place of "all is well", with the door to where the token goes. */
const noGitHub = (st) => !!(st.check && st.check.ok && st.check.githubRefused);
const gitHubDoor = () => stepActs(button(actOf('su-ph-gh-access', 'Open GitHub access', { section: 'github', item: null, flow: 'github-token', step: 1, args: { row: 'phone' } })));

/** The line under the picture of step 4. Pure. */
export function addLineOf(st) {
  const c = st.check;
  if (c && c.ok === false) return { state: c.code === 'switching' ? 'still' : 'failed', words: c.words, more: c.fix || '' };
  if (noGitHub(st)) return { state: 'failed', words: PHONE_WORDS.noGitHub };
  const id = st.pick || st.latest;
  const s = id ? appState(st, id) : 'none';
  if (isIn(s)) return { state: 'done', ...(s === 'asked' && !st.move ? PHONE_WORDS.hasAsked(APPS[id].name) : PHONE_WORDS.isIn(APPS[id].name)) };
  if (s === 'code') return { state: 'waiting', ...(st.looked ? PHONE_WORDS.notYet(APPS[id].name) : PHONE_WORDS.waitsFor(APPS[id].name)) };
  return { state: 'waiting', ...(s === 'unknown' ? PHONE_WORDS.notKnown : PHONE_WORDS.choose) };
}
function addPicture(st) {
  const down = !!(st.check && st.check.ok === false && st.check.code !== 'switching'); const bad = down || noGitHub(st);
  const app = (id) => { const s = appState(st, id); return placeChoice({ icon: 'phone', name: APPS[id].name, sub: APP_SUB[s], mark: isIn(s) ? 'done' : '', id: 'su-ph-app-' + id, group: 'su-ph-app', on: st.pick === id, attrs: act('ph-app', id) }); };
  // Claude stands left of the server, ChatGPT right of it: "to the server" is the one way for the first and the other for the second.
  const way = (id) => { const m = st.move && st.move.app === id ? st.move : null;
    return route({ id: 'su-ph-r-' + id, dir: 'h', state: isIn(appState(st, id)) ? 'lit' : 'dim', run: m ? { icon: m.icon, how: (m.to === 'server') === (id === 'claude') ? 'there' : 'back', n: m.n } : null }); };
  return liveSteps({ label: PHONE_WORDS.addPicture, hub: true,
    stage: app('claude') + way('claude') + place({ icon: 'cloud', name: 'Your server', sub: down ? 'no answer' : 'answers', mark: bad ? 'failed' : 'done', state: bad ? 'bad' : '' }) + way('chatgpt') + app('chatgpt'),
    line: Object.assign({ id: 'su-ph-line' }, addLineOf(st)) });
}
/** The chosen app's three steps. */
function appSteps(st, id) {
  const a = APPS[id];
  const address = (st.status && st.status.address) || st.address || '';
  const li = (n, title, body) => '<li id="su-ph-add-' + n + '"><span class="su-gs-n">' + n + '</span><p class="su-gs-t">' + esc(title) + '</p>' + body + '</li>';
  const up = st.waitsFor === id && codeUp(st);
  const code = up
    ? '<div class="su-acts su-ph-inline" aria-live="polite" data-never-pro><p class="su-ph-code"><span class="visually-hidden">Pairing code: </span>' + esc(codeSpaced(st.code.code)) + '</p>' + copyB('code') + '</div><p class="su-gs-then">Then press <b>Allow</b>. ' + codeLife(st.code) + '</p>'
    : (st.waitsFor === id ? '<p class="su-gs-then" data-never-pro>' + esc(PHONE_WORDS.codeEnded) + '</p>' : '') +
      stepActs(button({ kind: 'secondary', size: 'sm', label: st.waitsFor === id ? PHONE_WORDS.pairNew : PHONE_WORDS.pairFor(a.name), id: 'su-ph-pair-' + id, disabled: st.codeBusy, attrs: act('ph-pair', id) })) +
      (st.code && st.code.ok === false && codeHere(st, id) ? codeRefused(st.code) : '');
  return '<ol class="su-gs su-ph-add">' + li(1, a.path, stepActs(button({ kind: 'secondary', size: 'sm', label: a.open, id: 'su-ph-open-' + id, attrs: act('ph-open', id) }))) +
    li(2, a.paste, '<div class="su-ph-addrs">' + (id === 'chatgpt' ? kv('Name', SERVER_NAME, copyB('name')) : '') + kv('Address', address, copyB('address')) + '</div><p class="su-gs-then">' + a.after + '</p>') +
    li(3, 'Type the code it asks for', code) + '</ol>';
}
function step4(st) {
  const states = APP_IDS.map((id) => appState(st, id));
  const done = states.some((s) => isIn(s) || s === 'unknown');
  const open = st.pick && !isIn(appState(st, st.pick)) ? st.pick : null;
  const closed = st.check && st.check.ok && st.check.signInsClosed === true && !codeUp(st);
  // Back to this window is what asks the server; a person who never left it (an app on another device) has the button.
  const check = st.waitsFor || (st.check && st.check.ok === false) ? [{ kind: 'secondary', label: PHONE_WORDS.again, id: 'su-ph-look', disabled: st.looking === 'pressed', attrs: act('ph-look') }] : [];
  const later = { label: done ? 'Done' : PHONE_WORDS.later, id: 'su-ph-done', attrs: act('ph-done') };
  return addPicture(st) + (noGitHub(st) ? gitHubDoor() : '') + (closed ? '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.signInsClosed) + '</p>' : '') + (open ? appSteps(st, open) : '') +
    (done ? mainActs(later, null, check) : mainActs(null, null, [Object.assign({ kind: 'secondary' }, later), ...check]));
}

/**
 * Update, and "Show codes here" (the same call). With a kept token there is nothing to fill in; without one the steps of the
 * Cloudflare token. While it works the picture stands in their place, and a pasted token stays in its hidden field for a second try.
 */
function updateHtml(st) {
  const go = st.moving ? PHONE_WORDS.moveGo : PHONE_WORDS.updateGo;
  const lead = '<p class="su-lead">' + esc(st.moving ? PHONE_WORDS.moveLead : PHONE_WORDS.updateLead(st.keep)) + '</p>';
  const verb = { name: go, label: go, id: 'su-ph-update-go', attrs: act('ph-update-go') };
  const picture = st.live ? updatePicture(st.live, st.end) + (st.end ? endActs(st) : '') : '';
  if (kept(st)) return picture || lead + (st.error ? refusalHtml(st.error, false) : '') + mainActs({ label: go, id: verb.id, attrs: verb.attrs });
  return picture + '<div id="su-ph-form"' + (picture ? ' hidden' : '') + '>' + whyHtml(st) + lead + cfStepsHtml(st, { ...verb, keeps: true }, '', '', !!picture) + '</div>';
}
/** Is a Cloudflare token kept on this computer (never the token itself)? */
const kept = (st) => !!(st.status && st.status.tokenKept) && !(st.page === 'remove' && st.mustPaste);
/** "Your server has a newer version": one card, one button. With a kept token the press IS the update. */
function newerCard(st, keyless, second) {
  const s = st.status || {};
  const line = kept(st) ? PHONE_WORDS.halfMinute : s.updatesOn ? PHONE_WORDS.elsewhere(s.updatesOnName) : PHONE_WORDS.needsToken;
  return '<div class="su-ph-new" data-never-pro><h4>' + esc(PHONE_WORDS.newer) + '</h4><p>' + esc(line + (keyless ? ' ' + PHONE_WORDS.moveUpdate : '')) + '</p>' +
    button({ kind: second ? 'secondary' : 'primary', label: PHONE_WORDS.updateGo, id: 'su-ph-update', disabled: st.busy, attrs: act(kept(st) ? 'ph-update-go' : 'ph-update') }) + '</div>';
}

/**
 * The row's page once it is set up (W17): the server line, ONE framed list (Address, Apps + Add an app, Reads + Change),
 * the code when asked, then ONE action row: [Show a code] [Sign out every app] [Remove…] (a destructive
 * outline, never `quiet`). Which app has signed in is the server's own answer (v4.22.0); an older one cannot say it.
 * The server's facts are in a fold.
 */
function connectedHtml(st) {
  const s = st.status || {};
  if (st.page === 'remove') return removeHtml(st);
  if (st.page === 'domains') return domainsEditHtml(st);
  if (st.page === 'update') return updateHtml(st);
  if (st.page === 'tools') return toolsHtml(st, stepActs(pairButton(st, '', PHONE_WORDS.pairShow)) + codeBox(st));
  const c = st.check;
  const asOf = c && c.ok && c.asOf ? c.asOf : null;
  const keyless = !st.checking && !!c && c.ok === false && (c.code === 'no-admin' || c.code === 'admin-refused');
  const sw = isSwitching(c);
  const lost = !!c && c.ok === false && !keyless && !sw && !st.checking;
  const cut = noGitHub(st) && !st.checking;
  const recheck = sw || lost || st.recheck || needsRecheck(st) ? { label: PHONE_WORDS.again, id: 'su-ph-recheck', disabled: st.checking, attrs: act('ph-recheck') } : null;
  const upd = (c && c.ok && c.updateAvailable) || s.updateAvailable === true;
  const move = keyless && !(upd || s.appOlder);
  const head = !c || st.checking ? 'Asking your server…' : sw ? PHONE_WORDS.notSwitched : keyless ? (upd ? c.words : c.words + ' ' + c.fix) : c.ok === false ? 'Your server did not answer' : cut ? PHONE_WORDS.noGitHub : (st.fresh ? PHONE_WORDS.upToDate : PHONE_WORDS.answers) + (asOf ? ' · as of backup ' + hhmm(asOf) : '') + (c.lastAskedAt ? ' · last asked ' + (fmtAge(c.lastAskedAt) || '') : '');
  const facts = techText([s.worker, s.deployedVersion ? 'version ' + s.deployedVersion : '', s.deployedAt ? 'sent ' + dayOf(s.deployedAt) : '', Array.isArray(s.domains) ? 'domains: ' + s.domains.join(', ') : ''].filter(Boolean).join(' · '));
  const reads = Array.isArray(s.domains) && s.domains.length
    ? kv(PHONE_WORDS.reads, '<span class="visually-hidden">' + esc(PHONE_WORDS.readsLead) + ' </span>' + esc(s.domains.join(' · ')), button({ kind: 'secondary', size: 'sm', label: PHONE_WORDS.changeDomains, id: 'su-ph-domains', disabled: st.busy, attrs: act('ph-domains') }), true) : '';
  // The four steps' picture is one press away; the name to type into ChatGPT stands there.
  const apps = c && c.ok && !st.checking ? kv(PHONE_WORDS.apps, c.apps ? APP_IDS.map((id) => APPS[id].name + ' ' + APP_SUB[appState(st, id)]).join(' · ') : 'not known', button({ kind: 'secondary', size: 'sm', label: PHONE_WORDS.addApp, id: 'su-ph-apps', attrs: act('ph-apps') }), true) : '';
  return liveLine('su-outcome', markerShape(!c || st.checking ? 'working' : sw ? 'waiting' : keyless ? 'info' : c.ok === false || cut ? 'error' : 'ready', 16) + '<span>' + esc(head) + '</span>', 'status', ' data-never-pro') + (cut ? gitHubDoor() : '') + facts +
    (lost ? refusalHtml({ simple: c.words + (c.fix ? ' ' + c.fix : '') }) : '') +
    // The approved picture (2026-12-23): a card with its one button, not a chip in a line.
    (upd ? newerCard(st, keyless, !!recheck) : '') +
    (c && c.ok && c.signInsClosed === true && !(st.code && st.code.ok) ? '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.signInsClosed) + '</p>' : '') +
    '<div class="su-ph-addrs">' + kv('Address', s.address || '', copyB('address')) + apps + savesRowsHtml(st, kv, { upd, lost, move }) + reads +
      (kept(st) ? kv(PHONE_WORDS.updates, '<b>' + esc(PHONE_WORDS.onePress) + '</b><small>' + esc(PHONE_WORDS.keptHere) + '</small>', button({ kind: 'secondary', size: 'sm', label: PHONE_WORDS.stopKeeping, id: 'su-ph-forget', disabled: st.busy, attrs: act('ph-forget') }), true) : '') + '</div>' +
    (kept(st) ? '<p class="su-line">' + PHONE_WORDS.stopLine + '</p>' : '') + codeBox(st) +
    (st.said ? liveLine('su-line', esc(st.said), 'status', ' data-never-pro') : '') +
    (st.older ? '<p class="su-line" data-never-pro>' + esc(PHONE_WORDS.older(kept(st))) + '</p>' + stepActs(ext(PHONE_WORDS.openTokens, 'cfTokens', 'su-ph-cf-tokens')) : '') + (st.error ? refusalHtml(st.error, false) : '') +
    mainActs(recheck, null, [
      // Without the key, a code and a sign-out can only be refused: the one repair stands there instead (never beside Update, which does it too).
      ...(keyless ? (move ? [{ kind: 'secondary', label: PHONE_WORDS.move, id: 'su-ph-move', attrs: act('ph-move') }] : []) : [
      { kind: 'secondary', label: codeHere(st, '') && st.code.ok !== false ? PHONE_WORDS.pairNew : PHONE_WORDS.pairShow, id: 'su-ph-pair', disabled: st.codeBusy, attrs: act('ph-pair', '') },
      { kind: 'secondary', label: PHONE_WORDS.signOut, id: 'su-ph-signout', disabled: st.busy, attrs: act('ph-signout') }]),
      { kind: 'destructive', label: PHONE_WORDS.removeAsk, asks: true, id: 'su-ph-remove', attrs: act('ph-remove') },
    ]);
}

/** Every effect of Remove, said before it is pressed (and ticked after). Pure. */
export const REMOVE_EFFECTS = Object.freeze([
  { id: 'server', words: 'Your server on Cloudflare is deleted.' },
  { id: 'storage', words: 'Its sign-in storage is deleted.' },
  { id: 'branch', words: 'The hidden index branch on GitHub is deleted.' },
  { id: 'local', words: 'This computer forgot the server and its keys.' },
  { id: 'token', words: 'This computer forgot the Claude & ChatGPT GitHub token.' },
]);
/** What only the person can do after a Remove: one row each, with the page that does it (W20: ChatGPT too). */
export const BY_HAND = Object.freeze([
  { id: 'github', app: 'GitHub', words: 'Delete the GitHub token “' + GH_TOKEN_NAME + '”.', open: 'Open GitHub tokens', link: 'github-tokens' },
  { id: 'cloudflare', app: 'Cloudflare', words: 'Delete each Cloudflare token “' + CF_TOKEN_NAME + '”.', open: PHONE_WORDS.openTokens, link: 'cfTokens' },
  { id: 'claude', app: 'Claude', words: 'Settings › Connectors › My Curator Cloud MCP (or the name you gave it) › Remove.', open: 'Open claude.ai', link: 'claude' },
  { id: 'chatgpt', app: 'ChatGPT', words: 'Settings › Plugins › My Curator Cloud MCP (or the name you gave it) › Remove.', open: 'Open chatgpt.com', link: 'chatgpt' },
]);
const restButton = (st) => mainActs({ label: st.busy ? 'Removing…' : PHONE_WORDS.removeRest, id: 'su-ph-remove-rest', disabled: st.busy, attrs: act('ph-remove-rest') });
/** AUDIT421 I2: Remove deleted the server but not the index branch on GitHub; the row says so until it is finished. */
function removeLeftHtml(st) {
  const s = st.status || {};
  return liveLine('su-line', markerShape('needs-you', 14) + ' <span>' + esc(s.removeLeftWords || 'Claude & ChatGPT is removed, but one part is left.') + '</span>', 'status', ' data-never-pro') +
    (st.error ? refusalHtml(st.error, false) : '') + restButton(st);
}
const removeAgain = (st) => progressHtml(st.steps) + (st.error ? refusalHtml(st.error, false) : '') + mainActs({ label: st.busy ? 'Removing…' : 'Remove again', id: 'su-ph-remove-go', disabled: st.busy, attrs: act('ph-remove-go') });
function removeHtml(st) {
  const r = st.removed;
  if (r) {
    const done = new Map((r.effects || []).map((e) => [e.id, e.done]));
    if (r.tokenGone !== undefined) done.set('token', r.tokenGone);
    return '<ul class="su-steps" data-never-pro>' + REMOVE_EFFECTS.map((e) => {
      const ok = !!done.get(e.id);
      const label = ok ? e.words : e.words.replace(/ is deleted\.$/, ' is not deleted yet.').replace(/^This computer forgot/, 'This computer still keeps');
      return '<li>' + markerShape(ok ? 'ready' : 'error', 16) + '<span>' + esc(label) + '</span></li>';
    }).join('') + '</ul>' +
      (r.ok ? '' : refusalHtml({ simple: (r.words || 'Some parts could not be removed yet.') + ' ' + (r.fix || '') })) +
      (r.said ? '<p class="su-line" data-never-pro>' + esc(r.said) + '</p>' : '') +
      '<h4 class="su-eyebrow">' + esc(PHONE_WORDS.byHand) + '</h4><div class="su-ph-addrs" data-never-pro>' +
        BY_HAND.map((h) => kv(h.app, esc(h.words), ext(h.open, h.link, 'su-ph-byhand-' + h.id), true)).join('') + '</div>' +
      (r.ok ? mainActs({ label: 'Done', id: 'su-ph-removed', attrs: act('ph-removed') })
        // AUDIT421 I2: the server is gone, only the index branch is left: no Cloudflare token is needed.
        : Array.isArray(r.left) && r.left.length ? restButton(st) : kept(st) ? removeAgain(st) : whyHtml(st) + cfStepsHtml(st, { name: 'Remove again', label: st.busy ? 'Removing…' : 'Remove again', id: 'su-ph-remove-go', attrs: act('ph-remove-go') }));
  }
  const head = '<p class="su-lead" data-never-pro>' + esc(PHONE_WORDS.removeLead) + '</p><ul class="su-steps" data-never-pro>' +
    REMOVE_EFFECTS.map((e) => '<li>' + markerShape('off', 16) + '<span>' + esc(e.words.replace(/ is deleted\.$/, ' will be deleted.').replace(/^This computer forgot/, 'This computer forgets')) + '</span></li>').join('') +
    '<li>' + markerShape('info', 16) + '<span>' + esc(PHONE_WORDS.removeByHand) + '</span></li></ul>';
  if (!st.saves) return head + '<p class="su-card-s" aria-busy="true">Asking your server whether saves wait…</p>';
  const stop = stopOf(st);
  if (stop && st.lose === null) return head + whyHtml(st) + (st.error ? refusalHtml(st.error, false) : '') + stop.html + (!kept(st) && st.stopSaid ? '<div hidden>' + cfStepsHtml(st, { name: PHONE_WORDS.remove, label: PHONE_WORDS.remove }, '', '', true) + '</div>' : '');
  const label = stop && st.lose !== null ? stop.label : PHONE_WORDS.remove;
  // The kept token does it: this page is the one question, and nothing has to be pasted.
  return head + (kept(st) ? progressHtml(st.steps) + (st.error ? refusalHtml(st.error, false) : '') + mainActs({ kind: 'destructive', solid: true, inConfirm: true, label: st.busy ? 'Removing…' : label, id: 'su-ph-remove-go', disabled: st.busy, attrs: act('ph-remove-go') })
    : '<h4 class="su-eyebrow">' + esc(PHONE_WORDS.removeEyebrow) + '</h4>' + whyHtml(st) +
      cfStepsHtml(st, { kind: 'destructive', solid: true, inConfirm: true, name: label, label: st.busy ? 'Removing…' : label, id: 'su-ph-remove-go', attrs: act('ph-remove-go') }, st.mustPaste ? '' : PHONE_WORDS.removeWhy));
}

// ── The flow ─────────────────────────────────────────────────────────────
/** readField keeps its answer only while THIS flow is on screen: the token step's state is a part of the flow's. */
const ghApi = (st, api) => Object.assign({}, api, { isCurrent: () => api.isCurrent(st) });
/** A set-up was started from this page and its end not shown yet (the panel was closed): load() shows it. */
let unseen = false;
/** What a press could not send to GitHub, as a sentence after its own, or ''. */
const notSent = (j) => (j && j.cloudIndex && j.cloudIndex.ok === false && j.cloudIndex.line ? ' ' + j.cloudIndex.line : '');
/** How long until the steps are read again: a server that is only being waited for is not read every second. */
const readGap = (steps, ms) => ((steps || []).some((s) => s.state === 'doing' && s.switching) ? 3000 : ms);
const dropCode = (st) => { clearTimeout(st.codeTimer); st.code = null; };
const cfReset = (st) => { st.cfShape = null; st.cfFor = null; st.accounts = null; st.account = null; st.steps = null; };
const wrongServer = (st) => !!(st.cfFor && st.cfFor !== (st.status && st.status.worker));
const words = (j) => [j.words, j.fix].filter(Boolean).join(' ');
const focusStop = (st, api) => {
  if (st.page !== 'remove' || st.removed || !st.saves) return;
  if (stopOf(st)) ['su-ph-stop-backup', 'su-ph-stop-again', 'su-ph-stop-key'].some((id) => api.focus(id));
  else api.focus(kept(st) ? 'su-ph-remove-go' : 'su-ph-cf-create');
};
const askRemove = (st, api) => new Promise((done) => {
    let p;
    api.clear(CF_FIELD); cfReset(st); st.error = null;
    st.saves = null; st.lose = null; st.stopSaid = false; api.render(); api.focus('su-title');
    askSaves(st, { ...api, get: (u) => (p = api.get(u)), render: () => { api.render(); focusStop(st, api); done(); } });
    Promise.resolve(p).catch(() => null).then(() => Promise.resolve()).then(done);
});

export const flow = {
  id: 'phone',
  steps: null,
  titleOf: () => PHONE_WORDS.title,
  headOf: () => PHONE_WORDS.title,
  subOf: () => PHONE_WORDS.sub,
  init() {
    return { status: null, step: 1, domains: [], gh: { row: null, see: null, checking: false, shape: false, seq: 0, timer: null, busy: false, error: null, replace: false },
      cfShape: null, cfFor: null, accounts: null, account: null, steps: null, busy: false, error: null, check: null, checking: false, code: null, codeBusy: false, page: null, removed: null, said: '', address: '', seq: 0,
      live: null, end: null, kind: 'deploy', keep: true, mustPaste: false, why: '', fresh: false, older: false, recheck: false, pick: 'claude', waitsFor: null, latest: null, move: null, moveN: 0, looked: false, looking: false, lookedAt: 0, onBack: null, codeTimer: null,
      saves: null, savesSeq: 0, savesBusy: null, savesNote: null, savesAsk: null, lose: null, stopSaid: false, tools: [] };
  },
  async load(st, api) {
    const j = await api.get('/api/cloud/status').catch(() => null);
    if (!api.isCurrent(st)) return;
    st.status = j && j.ok ? j : { ok: false };
    if (st.status.ok && !st.domains.length) st.domains = (st.status.domainsHere || []).slice();
    // A set-up that runs, or one whose end nobody saw because the panel was closed: its picture again.
    if (st.status.ok && ((st.status.running && st.status.running.kind === 'deploy') || (unseen && st.status.last))) {
      const over = !st.status.running;
      await this.follow(st, api, null);
      // It ended a while ago, not switched over yet: opening the page finds out, once.
      if (over && api.isCurrent(st) && st.end && st.end.pending) await this.goOn(st, api, 'check');
      return;
    }
    if (st.status.ok && st.status.running && st.status.running.kind === 'update') { await this.follow(st, api, null, 'update'); return; }
    api.render();
    if (st.status.setUp) await this.ask(st, api);
    // Set up, and no app has ever signed in or asked: the set-up goes on where it was left.
    const c = st.check;
    if (api.isCurrent(st) && c && c.ok && !c.switching && !c.githubRefused && c.apps && !c.apps.claude && !c.apps.chatgpt && !c.lastAskedAt && st.step === 1 && !st.page) { st.step = 4; api.render(); }
  },
  /**
   * While the server is made (step 3) or updated: read its steps, show them one after the other, then say how it ended.
   * `post`: the press's own answer (a promise), or null when another page or an earlier panel pressed.
   */
  async follow(st, api, post, kind = 'deploy') {
    st.busy = true; st.error = null; st.end = null; st.kind = kind; st.said = ''; st.why = ''; st.older = false; st.fresh = false;
    if (kind === 'deploy') { st.step = 3; unseen = true; } else st.page = 'update';
    st.live = KINDS[kind].map((id) => ({ id, state: 'waiting' }));
    api.render(); api.focus('su-ph-line');
    const seq = ++st.seq;
    const on = () => st.seq === seq && api.isCurrent(st);
    const p = pace({ show: (f) => { if (on()) { st.live = f; api.render(); } } });
    let out = null;
    let mine = post;
    if (post) post.then((j) => { if (j) out = j; else mine = null; });
    let gap = 120;
    let missed = 0;
    while (!out && on()) {
      await Promise.race([new Promise((r) => setTimeout(r, gap)), ...(mine ? [mine] : [])]);
      gap = 700;
      if (out || !on()) break;
      const s = await api.get('/api/cloud/status').catch(() => null);
      if (out || !on()) break;
      if (!s || !s.ok) { if (!mine && ++missed >= 3) out = { ok: false, lost: true, words: kind === 'deploy' ? PHONE_WORDS.lost : PHONE_WORDS.lostUpdate, fix: '' }; continue; }
      missed = 0;
      if (s.running && s.running.kind === kind) { p.push(s.running.steps); gap = readGap(s.running.steps, gap); }
      // An update that ended unseen: the server itself is asked how it is.
      else if (!mine) out = kind === 'update' ? { watched: true } : s.last || { ok: false, words: PHONE_WORDS.lost, fix: '' };
    }
    if (!on()) { p.stop(); return; }
    if (Array.isArray(out.steps)) p.push(out.steps);
    await p.done();
    if (!on()) return;
    if (kind === 'update') { await this.updated(st, api, out); return; }
    unseen = false;
    await this.ended(st, api, out);
  },
  /** How an update ended: on the row's page when it was sent, else where it stopped, with the way on. */
  async updated(st, api, out) {
    st.busy = false;
    if (out.watched || out.ok || out.code === 'not-answering') {
      // Sent: the token has done its work, whatever answers now. The row's page says which, and has Check again.
      const pasted = !!api.value(CF_FIELD);
      api.clear(CF_FIELD); cfReset(st); st.live = st.end = null; st.page = null;
      const good = out.ok === true && !out.pending;
      st.fresh = good && !st.moving;
      st.said = [good && st.moving ? PHONE_WORDS.moved : '', pasted && st.keep && out.tokenKept === false ? PHONE_WORDS.keepFailed : '', notSent(out).trim()].filter(Boolean).join(' ');
      st.older = pasted;
      const s = await api.get('/api/cloud/status').catch(() => null);
      if (!api.isCurrent(st)) return;
      if (s && s.ok) st.status = s;
      api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
      await this.ask(st, api);
      if (!api.isCurrent(st)) return;
      api.render(); api.focus('su-title'); return;
    }
    if (out.keptEnded || out.code === 'cf-none-kept') { await this.askForToken(st, api, out); return; }
    if (Array.isArray(out.steps) && out.steps.some((s) => s.state !== 'waiting')) {
      st.end = { code: out.code, words: out.words, fix: out.fix };
      api.render(); api.focus('su-ph-again'); return;
    }
    // Nothing was begun: the page as it was, with the reason above its button.
    st.live = null; st.error = { simple: words(out) };
    if (kept(st) && !st.moving) st.page = null;
    api.render(); api.focus(st.page ? (kept(st) ? 'su-ph-update-go' : CF_FIELD) : 'su-ph-update');
  },
  /** Cloudflare refused the token this computer kept, and it is deleted: the steps for a new one, in the same place, with the reason. */
  async askForToken(st, api, out) {
    api.clear(CF_FIELD); st.live = st.end = null; st.error = null; cfReset(st); st.why = words(out);
    if (!st.mustPaste) st.status = { ...st.status, tokenKept: null };
    const s = await api.get('/api/cloud/status').catch(() => null);
    if (!api.isCurrent(st)) return;
    if (s && s.ok) st.status = s;
    api.render();
    if (st.page === 'remove' && !st.removed && st.lose === null && stopOf(st)) focusStop(st, api); else api.focus('su-ph-cf-create');
  },
  async ended(st, api, out) {
    const began = Array.isArray(out.steps) && out.steps.some((s) => s.state !== 'waiting');
    st.busy = false;
    if (out.ok || out.address) {
      // The server stands, answering or not yet: the token has done its work.
      api.clear(CF_FIELD); cfReset(st); st.address = out.address || '';
      const s = await api.get('/api/cloud/status').catch(() => null);
      if (!api.isCurrent(st)) return;
      if (s && s.ok) st.status = s;
      st.check = null;
      const ci = out.cloudIndex;
      if (out.pending) st.live = st.live.map((x) => (x.id === 'check' ? { ...x, state: 'waiting', asking: false, answered: undefined } : x));
      st.end = out.pending ? { again: 'check', pending: true, words: out.words, fix: out.fix } : !out.ok ? { again: 'check', words: out.words, fix: out.fix } : ci && ci.ok === false ? { again: 'index', words: PHONE_WORDS.noCopy, fix: ci.line, noGitHub: out.githubRefused === true } : { ok: true, noGitHub: out.githubRefused === true };
      api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
    } else if (began && out.code !== 'cf-choose-account') {
      st.end = { code: out.code, words: out.words, fix: out.fix, clean: out.clean === true, left: out.left, worker: out.worker };
    } else {
      st.live = null;
      if (Array.isArray(out.accounts)) st.accounts = out.accounts.slice(0, 20);
      st.error = { simple: [out.words, out.fix].filter(Boolean).join(' ') };
      api.render(); api.focus(out.code === 'cf-choose-account' ? 'su-ph-acc-' + ((st.accounts || [])[0] || {}).id : CF_FIELD); return;
    }
    api.render(); api.focus(st.end.ok ? 'su-ph-next-3' : 'su-ph-again');
  },
  /** Under the picture: ask the server again, or send the copy again. Each is a real step, shown as one. */
  async goOn(st, api, from) {
    if (st.busy) return;
    const set = (id, o) => { st.live = st.live.map((s) => (s.id === id ? { ...s, answered: undefined, ...o } : s)); if (api.isCurrent(st)) api.render(); };
    const fail = (id, end) => { st.busy = false; st.end = end; set(id, { state: end.pending ? 'waiting' : 'failed', asking: false }); api.focus('su-ph-again'); };
    const trip = () => new Promise((r) => setTimeout(r, TRIP_MS));
    let refused = !!(st.end && st.end.noGitHub); st.busy = true; st.end = null;
    if (from === 'check') {
      const tries = ((st.live.find((s) => s.id === 'check') || {}).tries || 0) + 1;
      set('check', { state: 'doing', asking: true, tries }); api.focus('su-ph-line');
      const [c] = await Promise.all([api.post('/api/cloud/check', {}).catch(() => null), trip()]);
      if (!api.isCurrent(st)) return;
      if (isSwitching(c)) { fail('check', { again: 'check', pending: true, words: c.words || PHONE_WORDS.notSwitched, fix: c.fix || PHONE_WORDS.aFewMore }); return; }
      if (!c || c.ok !== true || c.updateAvailable) { fail('check', { again: 'check', words: (c && c.words) || PHONE_WORDS.notYetUp, fix: (c && c.fix) || PHONE_WORDS.aMinute }); return; }
      refused = c.githubRefused === true;
      set('check', { asking: false, answered: true });
      await trip();
      if (!api.isCurrent(st)) return;
      set('check', { state: 'done' });
    }
    set('index', { state: 'doing' }); api.focus('su-ph-line');
    const j = await api.put('/api/cloud/domains', { domains: ((st.status && st.status.domains) || st.domains).slice() }).catch(() => null);
    if (!api.isCurrent(st)) return;
    const ci = j && j.ok ? j.cloudIndex : { ok: false, line: (j && j.words) || 'The Curator did not answer.' };
    if (ci && ci.ok === false) { fail('index', { again: 'index', words: PHONE_WORDS.noCopy, fix: ci.line, noGitHub: refused }); return; }
    st.busy = false; st.end = { ok: true, noGitHub: refused }; set('index', { state: 'done' }); api.focus('su-ph-next-3');
  },
  /** Step 4: how is the server, and has the app signed in? Asked on a press, and when the person comes back to this window. */
  async look(st, api, pressed) {
    if (st.looking || (!pressed && Date.now() - st.lookedAt < 2000)) return;
    st.looking = pressed ? 'pressed' : 'quiet'; st.lookedAt = Date.now();
    if (pressed) api.render();
    const was = Object.fromEntries(APP_IDS.map((id) => [id, appState(st, id)]));
    const c = await api.post('/api/cloud/check', {}).catch(() => null);
    st.looking = false;
    if (!api.isCurrent(st) || st.step !== 4) return;
    st.check = c || { ok: false, words: 'The Curator did not answer.', fix: 'Press Check again.' };
    const moves = [];
    for (const id of APP_IDS) {
      const now = appState(st, id);
      if (!isIn(now)) continue;
      if (!isIn(was[id])) { moves.push({ app: id, icon: 'key', to: 'server' }); st.latest = id; if (st.pick === id) st.pick = null; }
      if (now === 'asked' && was[id] !== 'asked') moves.push({ app: id, icon: 'ask', to: 'server' }, { app: id, icon: 'tick', to: 'app' });
      if (st.waitsFor === id) { st.waitsFor = null; dropCode(st); }
    }
    st.looked = !!st.waitsFor;
    // The code was used up or ended, and the app is not in: it can no longer be typed.
    if (st.waitsFor && c && c.ok && c.codeActive === false) dropCode(st);
    // Only what this answer showed to be new travels.
    for (const m of moves) {
      st.move = { ...m, n: ++st.moveN }; api.render();
      await new Promise((r) => setTimeout(r, TRIP_MS));
      if (!api.isCurrent(st)) return;
    }
    st.move = null;
    this.listen(st, api);
    api.render();
  },
  /** Listen for the person's return only while something is awaited: a sign-in, or the first question. */
  listen(st, api) {
    const wants = st.step === 4 && (st.waitsFor || APP_IDS.some((id) => appState(st, id) === 'in'));
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    if (wants && !st.onBack) { st.onBack = () => { this.resume(st, api); }; window.addEventListener('focus', st.onBack); }
    if (!wants && st.onBack) { window.removeEventListener('focus', st.onBack); st.onBack = null; }
  },
  /** The window is in sight again (wire.js), or has the focus again. */
  resume(st, api) { if (st.onBack && api.isCurrent(st)) this.look(st, api, false); },
  /** Ask the server how it is (the person opened the row). */
  async ask(st, api) {
    st.checking = true; askSaves(st, api); api.render();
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
  stop(st) {
    forget(st.gh); dropCode(st); st.seq++; st.savesSeq++;
    if (st.onBack && typeof window !== 'undefined') { window.removeEventListener('focus', st.onBack); st.onBack = null; }
  },
  idle(st) { return !st.busy && (!st.status || st.status.setUp === true) && st.page !== 'remove'; },
  // ONE exit per screen: once removed, Done is the way out (W20); while Remove asks, Back is (W18: no "Keep it").
  back(st) { return st.removed || st.busy ? null : st.page === 'domains' ? 'ph-domains-keep' : st.page ? 'ph-keep' : st.status && st.status.setUp ? (st.step === 4 ? 'ph-up' : null) : st.step > 1 && st.step < 4 ? 'ph-prev' : null; },
  html(st, ctx) {
    
    if (!st.status) return '<p class="su-card-s" aria-busy="true">Reading…</p>';
    if (st.status.ok === false) return refusalHtml({ simple: 'Claude & ChatGPT could not be read just now.' });
    if (st.page === 'remove' && st.removed) return removeHtml(st);
    if (!st.status.setUp && Array.isArray(st.status.removeLeft) && st.status.removeLeft.length) return removeLeftHtml(st);
    if (st.live && st.kind === 'deploy') return rail(3) + step3(st);
    if (st.status.setUp && st.step !== 4) return connectedHtml(st);
    const before = beforeOf(st.status);
    const gloss = '<p class="su-gloss" data-su-gloss>' + esc(PHONE_WORDS.gloss) + '</p>';
    if (before) return gloss + notice({ tone: 'attention', title: before.title, line: before.line }) + mainActs({ label: PHONE_WORDS.openBackup, id: 'su-ph-backup', attrs: act('ph-backup') });
    const body = st.step === 1 ? step1(st) : st.step === 2 ? step2(st) : st.step === 3 ? step3(st) : step4(st);
    return rail(st.step) + (st.step === 1 ? gloss : '') + body;
  },
  input(el, st, api) {
    if (el.id === GH_FIELD && !st.gh.busy) { readField(el, st.gh, ghApi(st, api), (token) => api.post('/api/github-access/check', { row: 'phone', token })); return; }
    if (el.id === CF_FIELD) {
      const v = String(el.value || '').trim();
      const was = st.cfShape;
      st.cfShape = v ? cfShape(v) : null;
      st.cfFor = v && st.status && st.status.worker ? st.status.worker : null;
      if (was !== st.cfShape) api.render();
    }
  },
  async press(a, el, st, api) {
    if (await pressSaves(a, el, st, api)) return;
    const v = el && el.getAttribute ? el.getAttribute('data-su-value') : null;
    if (a === 'ph-open') {
      const s = st.status || {};
      const url = v === 'cf-token' ? (CF_LINK_RE.test(String(s.tokenLink || '')) ? s.tokenLink : null) : LINKS[v === 'github-tokens' ? 'githubTokens' : v] || null;
      if (url) api.external(url);
      return;
    }
    if (a === 'ph-copy') { await api.copy(v === 'name' ? SERVER_NAME : v === 'code' ? String((st.code && st.code.ok && st.code.code) || '') : String((st.status && st.status.address) || st.address || '')); return; }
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
      st.said = (notSent(j) ? 'Saved.' + notSent(j) : PHONE_WORDS.domainsSent);
      const s2 = await api.get('/api/cloud/status').catch(() => null);
      if (s2 && s2.ok) st.status = s2;
      st.page = null;
      api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
      api.render(); api.focus('su-ph-domains'); return;
    }
    if (a === 'ph-prev') { forget(st.gh); api.clear(GH_FIELD); api.clear(CF_FIELD); cfReset(st); st.live = st.end = null; st.error = null; st.step = Math.max(1, st.step - 1); api.render(); api.focus('su-title'); return; }
    if (a === 'ph-next') {
      if (st.step === 1 && !st.domains.length) { st.error = { simple: PHONE_WORDS.noDomain }; api.render(); return; }
      st.error = null; st.live = st.end = null; st.step += 1; api.render();
      if (st.step === 2) await this.github(st, api);
      api.focus('su-title');
      if (st.step === 4) await this.look(st, api, false);
      return;
    }
    // Step 2: the shared GitHub token step, for the row "Claude & ChatGPT".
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
        st.removed = { ok: j.ok === true, effects: j.effects || [], words: j.words, fix: j.fix, left: j.left, said: notSent(j).trim() };
        if (j.ok) { st.savesSeq++; st.saves = null; st.lose = null; st.stopSaid = false; const d = await api.del('/api/github-access/phone').catch(() => null); st.removed.tokenGone = !!(d && d.ok); if (d && Array.isArray(d.rows)) api.github(d.rows); }
        const s = await api.get('/api/cloud/status').catch(() => null);
        if (s && s.ok) st.status = s;
        api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
      } else st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer. Nothing was changed.' };
      api.render(); api.focus(st.removed ? 'su-title' : 'su-ph-remove-rest'); return;
    }
    // Step 3 and Update / Remove: the Cloudflare token, used for ONE call.
    if (a === 'ph-account') { st.account = v; api.render(); api.focus('su-ph-acc-' + v); return; }
    if (a === 'ph-keep-token') { st.keep = el.checked === true; api.render(); api.focus('su-ph-keep-token'); return; }
    if (a === 'ph-form') { api.clear(CF_FIELD); cfReset(st); st.live = st.end = null; api.render(); api.focus('su-ph-cf-create'); return; }
    if (a === 'ph-again' || a === 'ph-send') { await this.goOn(st, api, a === 'ph-again' ? 'check' : 'index'); return; }
    if (a === 'ph-deploy') {
      if (st.busy) return;
      let token = String(api.value(CF_FIELD) || '').trim();
      if (!cfShape(token)) { st.live = st.end = null; st.cfShape = token ? false : null; api.render(); api.focus(CF_FIELD); return; }
      const post = api.post('/api/cloud/deploy', { token, keep: st.keep, domains: st.domains.slice(), ...(st.account ? { account: st.account } : {}) }).catch(() => null);
      token = '';
      // Another window is making it already: its picture, not a refusal.
      await this.follow(st, api, post.then((j) => (j && j.code === 'busy' ? null : j)));
      return;
    }
    if (a === 'ph-update-go') {
      if (st.busy) return;
      const own = kept(st);
      let token = own ? '' : String(api.value(CF_FIELD) || '').trim();
      if (!own && !cfShape(token)) { st.live = st.end = null; st.cfShape = token ? false : null; api.render(); api.focus(CF_FIELD); return; }
      if (st.page !== 'update') st.moving = false;   // from the card
      const post = api.post('/api/cloud/update', own ? {} : { token, keep: st.keep }).catch(() => null);
      token = '';
      // Another window sends it already, or the answer was lost on the way: its steps are followed all the same.
      await this.follow(st, api, post.then((j) => (j && j.code === 'busy' ? null : j)), 'update');
      return;
    }
    if (a === 'ph-remove-go') {
      if (st.page !== 'remove' || st.busy || (!st.removed && st.lose === null && (!st.saves || stopOf(st)))) return;
      const own = kept(st);
      if (!own && wrongServer(st)) { api.clear(CF_FIELD); cfReset(st); api.render(); api.focus(CF_FIELD); return; }
      let token = own ? '' : String(api.value(CF_FIELD) || '').trim();
      if (!own && !cfShape(token)) { st.cfShape = false; api.render(); api.focus(CF_FIELD); return; }
      const hadLose = !st.removed && st.lose !== null;
      st.busy = true; st.error = null; st.why = ''; st.steps = null; api.render();
      const seq = ++st.seq;
      // The progress line: read only while this call is pending (no timer of its own after it).
      const watch = async () => {
        while (st.busy && st.seq === seq && api.isCurrent(st)) {
          await new Promise((r) => setTimeout(r, readGap(st.steps, 900)));
          if (!st.busy || st.seq !== seq) break;
          const s = await api.get('/api/cloud/status').catch(() => null);
          if (st.busy && st.seq === seq && s && s.running && Array.isArray(s.running.steps)) { st.steps = s.running.steps; api.render(); }
        }
      };
      watch();
      const j = await api.post('/api/cloud/remove', { ...(own ? {} : { token }), ...(st.lose === null ? {} : { lose: st.lose }) }).catch(() => null);
      token = '';
      st.busy = false; st.seq++;
      if (!api.isCurrent(st)) return;
      if (j && Array.isArray(j.steps)) st.steps = j.steps;
      if (j && (j.ok || j.code === 'remove-partial')) {
        api.clear(CF_FIELD); cfReset(st);
        st.removed = { ok: j.ok === true, effects: j.effects || [], words: j.words, fix: j.fix, left: j.left, said: notSent(j).trim() };
        if (j.keptEnded) st.status = { ...st.status, tokenKept: null };
        if (j.ok) { st.savesSeq++; st.saves = null; st.lose = null; st.stopSaid = false; const d = await api.del('/api/github-access/phone').catch(() => null); st.removed.tokenGone = !!(d && d.ok); if (d && Array.isArray(d.rows)) api.github(d.rows); }
        api.changed({ section: 'connect', item: 'phone', flow: 'phone' });
        api.render(); api.focus('su-title'); return;
      }
      if (j && STOP_CODES.has(j.code)) { st.savesSeq++; st.saves = j; st.lose = null; st.stopSaid = true; st.removed = null; api.render(); focusStop(st, api); return; }
      if (j && (j.keptEnded || j.code === 'cf-none-kept' || j.code === 'cf-paste-needed')) { st.mustPaste = j.code === 'cf-paste-needed'; if (hadLose) st.lose = null; await this.askForToken(st, api, j); return; }
      st.error = { simple: j && j.words ? words(j) : 'The Curator did not answer. Nothing was changed.' };
      if (hadLose) { st.lose = null; api.clear(CF_FIELD); cfReset(st); api.render(); focusStop(st, api); return; }
      api.render(); api.focus(own ? 'su-ph-remove-go' : CF_FIELD); return;
    }
    // v4.24.0: "Stop keeping it": gone here at once, then Cloudflare's page, where the token itself is deleted.
    if (a === 'ph-forget') {
      if (st.busy) return;
      st.busy = true; st.error = null; st.said = ''; st.older = false; api.render();
      const j = await api.post('/api/cloud/forget-token', {}).catch(() => null);
      const s = await api.get('/api/cloud/status').catch(() => null);
      st.busy = false;
      if (!api.isCurrent(st)) return;
      if (s && s.ok) st.status = s;
      if (j && j.ok) { st.said = PHONE_WORDS.stopped; api.external(LINKS.cfTokens); } else st.error = { simple: j && j.words ? words(j) : 'The Curator did not answer, so it is not known whether the Cloudflare token was deleted.' };
      api.render(); api.focus(j && j.ok ? 'su-title' : 'su-ph-forget'); return;
    }
    // Step 4 and the row: a pairing code from the server, said in the person's own time zone.
    // In step 4 it is for one app (`v`: claude or chatgpt) and opens under that app's step; one code at a time.
    if (a === 'ph-pair') {
      if (st.codeBusy) return;
      const forWhom = v === 'claude' || v === 'chatgpt' ? v : '';
      st.codeBusy = true; st.looked = false; api.render();
      const tz = timeZoneHere();
      const j = await api.post('/api/cloud/pairing-code', tz ? { timeZone: tz } : {}).catch(() => null);
      st.codeBusy = false;
      st.code = j && j.ok && /^\d{8}$/.test(String(j.code)) ? { ok: true, code: String(j.code), expiresAt: j.expiresAt || null, for: forWhom } : { ok: false, words: (j && j.words) || 'No pairing code came back.', fix: (j && j.fix) || 'Press again.', for: forWhom };
      if (forWhom && st.code.ok) {
        // Waiting for this app now: the person's return to this window asks the server. The code's end needs no asking.
        st.waitsFor = forWhom; this.listen(st, api);
        clearTimeout(st.codeTimer);
        const left = Date.parse(st.code.expiresAt || '') - Date.now();
        if (left > 0) { st.codeTimer = setTimeout(() => { if (api.isCurrent(st)) api.render(); }, left + 50); if (st.codeTimer.unref) st.codeTimer.unref(); }
      }
      api.render(); api.focus(forWhom ? (st.code.ok ? 'su-ph-copy-code' : 'su-ph-pair-' + forWhom) : 'su-ph-pair'); return;
    }
    if (a === 'ph-app') { st.pick = APPS[v] ? v : 'claude'; api.render(); api.focus('su-ph-app-' + st.pick); return; }
    if (a === 'ph-apps') { st.step = 4; st.said = ''; st.code = null; st.latest = null; st.pick = APP_IDS.find((id) => !isIn(appState(st, id))) || null; this.listen(st, api); api.render(); api.focus('su-title'); return; }
    if (a === 'ph-up') {
      st.step = 1; st.waitsFor = null; dropCode(st); this.listen(st, api); api.render(); api.focus('su-title');
      if (!st.check) await this.ask(st, api);
      else if (!st.saves) askSaves(st, api);
      return;
    }
    if (a === 'ph-recheck') {
      if (st.checking) return;
      const waited = isSwitching(st.check);
      st.said = ''; st.error = null; st.recheck = true;
      await this.ask(st, api);
      st.recheck = false;
      if (!api.isCurrent(st)) return;
      if (waited && st.check.ok && !isSwitching(st.check) && !st.check.updateAvailable) st.fresh = true;
      api.render(); api.focus('su-ph-recheck') || api.focus('su-title'); return;
    }
    if (a === 'ph-look') { await this.look(st, api, true); api.focus('su-ph-look') || api.focus('su-ph-done'); return; }
    if (a === 'ph-done') { api.finish({ section: 'connect', outcome: { kind: 'ready', text: APP_IDS.some((id) => isIn(appState(st, id))) ? PHONE_WORDS.done : PHONE_WORDS.laterSaid } }); return; }
    if (a === 'ph-signout') {
      if (st.busy) return;
      st.busy = true; st.error = null; st.said = ''; api.render();
      const j = await api.post('/api/cloud/sign-out-all', {}).catch(() => null);
      st.busy = false;
      if (j && j.ok && st.check && st.check.apps) st.check = { ...st.check, apps: { claude: null, chatgpt: null } };
      if (j && j.ok) st.said = 'Every app is signed out' + (Number.isInteger(j.signedOut) ? ' (' + j.signedOut + ')' : '') + '. Each signs in again with a new pairing code.';
      else st.error = { simple: j && j.words ? j.words + ' ' + (j.fix || '') : 'The Curator did not answer.' };
      api.render(); api.focus('su-ph-signout'); return;
    }
    if (a === 'ph-update' || a === 'ph-move') { st.page = 'update'; st.moving = a === 'ph-move'; st.said = ''; st.why = ''; st.older = false; st.error = null; api.clear(CF_FIELD); cfReset(st); api.render(); api.focus(kept(st) ? 'su-ph-update-go' : 'su-ph-cf-create'); return; }
    if (a === 'ph-stop-backup') { api.page('backup'); return; }
    if (a === 'ph-stop-again') { await askRemove(st, api); return; }
    if (a === 'ph-lose') {
      if (st.page !== 'remove' || st.busy || !st.saves) return;
      const stop = stopOf(st);
      if (!stop || stop.lose === null) return;
      st.lose = stop.lose; st.error = null;
      if (!kept(st) && wrongServer(st)) { api.clear(CF_FIELD); cfReset(st); api.render(); api.focus(CF_FIELD); return; }
      if (kept(st) || cfShape(api.value(CF_FIELD))) { await this.press('ph-remove-go', el, st, api); return; }
      api.render(); api.focus('su-ph-cf-create'); return;
    }
    if (a === 'ph-remove') { if (st.busy) return; st.page = 'remove'; st.mustPaste = false; st.moving = false; st.removed = null; st.error = null; st.why = ''; st.older = false; st.code = null; cfReset(st); await askRemove(st, api); return; }
    if (a === 'ph-keep') {
      if (st.busy) return;
      const from = st.removed ? 'su-title' : st.page === 'tools' ? 'su-ph-tools' : st.moving ? 'su-ph-move' : st.page === 'update' ? 'su-ph-update' : 'su-ph-remove';
      api.clear(CF_FIELD); cfReset(st); st.live = st.end = null; st.why = ''; st.page = null; st.error = null;
      if (st.stopSaid) { st.saves = null; askSaves(st, api); }
      st.stopSaid = false; api.render(); if (api.focus(from) === false) api.focus('su-title'); return;
    }
    if (a === 'ph-removed') { api.finish({ section: 'connect', outcome: { kind: 'ready', text: PHONE_WORDS.removed } }); }
  },
};

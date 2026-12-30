/**
 * src/brain/cloud-deploy.js — v4.21.0 (Phone & web): put this person's server
 * on THEIR free Cloudflare account, update it in place, and remove it.
 *
 * THE CLOUDFLARE TOKEN arrives as an argument, lives in this call's closure,
 * is sent only to api.cloudflare.com in an Authorization header, and is in no
 * log line, answer or error. It is kept only when the person ticked that
 * (`keep`), after Cloudflare accepted it, in a file of its own on this computer
 * (cloud-config.js keepCfToken); update and remove then need no other. A kept
 * token that Cloudflare REFUSES is deleted and the refusal says so; one that
 * could not be asked about (offline, busy, down) stays. Every
 * Cloudflare failure becomes a plain sentence and its fix (CF_WORDS), never
 * Cloudflare's own text.
 *
 * Deploy, in steps (each reported to `onStep`):
 *   token    is the token alive (user tokens: /user/tokens/verify)
 *   account  the account it reaches (one, or the person picks), and its
 *            workers.dev subdomain (we never choose that name for them)
 *   storage  the KV namespace the sign-in keeps its codes and grants in
 *   upload   cloud/dist/worker.mjs as an ES module, with its bindings, the
 *            compatibility date and flags of WORKER_CONTRACT
 *   secrets  the GitHub read token (GitHub access › Phone & web) and a new
 *            admin secret (kept here, 0600)
 *   address  the worker on workers.dev
 *   check    /mcp answers 401 with WWW-Authenticate (alive and signed-in only),
 *            and /admin/status names the version just uploaded (each asking is
 *            said: `tries`, and `asking` while the question is out). While the
 *            OLD version answers, Cloudflare is switching over: `switching`,
 *            for up to 4 minutes, and then `pending`, never an error (v4.23.0)
 *   index    the copy your phone reads goes to GitHub (`sendIndex`, the route's)
 * A failure before `check` takes away what this run created, with the same
 * token, and writes no settings: the account is left as it was found, and the
 * refusal says so (`clean: true`) only when Cloudflare confirmed it.
 *
 * Update: the same upload with `keep_bindings: ["secret_text"]` (the secrets
 * stay). With it ADMIN_KEY is set to this computer's key (a computer without a
 * working one makes one; before or after the upload: sendUpdate), so pairing codes are shown here (`adminOn`) and a key that was
 * taken away opens nothing again; ADMIN_SECRET is never replaced: the server
 * keeps the GitHub token sealed under it (v4.25.0). This computer's GitHub token is
 * sent only when GitHub refuses the server's.
 *
 * Remove (the kept token, or a fresh one): delete the worker (`force`, which also deletes any
 * Durable Object namespace it implements), delete the KV namespace, delete the
 * `curator-cloud` branch through Backup's git (laneGit: argv only, the
 * limiter, sanitized errors), forget the admin secret and what was published,
 * and write `on: false`. Before all of that no save may wait on the server
 * (savesWait). Each effect is reported done or not; the two things
 * only the person can do are returned as links.
 *
 * The admin channel (WP3's worker): POST <origin>/admin/<action> with
 * `Authorization: Bearer <admin secret>`; never a redirect followed, only to the
 * recorded `https://curator-xxxxxx.<sub>.workers.dev` origin.
 */
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { appPath } from './paths.js';
import { installId } from './working-state.js';
import {
  readCloudSettings, writeCloudSettings, writeCloudRemoved, readAdminSecret, makeAdminSecret, settleAdminSecret, clearAdminSecret,
  cfTokenShape, keepCfToken, readCfToken, cfTokenKept, clearCfToken, dropStaleCfToken,
  noteCloudRecording, keepSavesCount, savesCountKept, readPhoneToken, clearPublished, addressOf, cloudConfigUnreadable, markRemoveLeft, readRemoveLeft, clearRemoveLeft,
} from './cloud-config.js';

// ── The contract with WP3's worker (ONE constant; WP3 updates it when it lands) ──
//
// Until cloud/worker exists these are the values this package uploads with.
// WP3 must confirm each name against cloud/worker and bump `version` with every
// change of cloud/dist/worker.mjs: Setup shows "Update available" when the
// deployed version differs.
// Not for a change that no server can show: v4.26.0 added two names to the list of tools that are left out of it
// (NEVER_IN_CLOUD), which the build asks and the running server never reads. The version stays 6, nobody has to press Update.
export const WORKER_CONTRACT = Object.freeze({
  version: '6', // 6 (v4.25.0): it keeps saves (the three /admin/saves paths); 5 (v4.22.0): strangers cannot use up KV's writes, no 15-minute lock, the copy's age in words, figures looked up (tools.js); 3: index format 3 (CPUFIX; a version-2 server refuses it with "press Update"); 4: Claude & ChatGPT words, as-of line in search/fetch (W15)
  bundle: ['cloud', 'dist', 'worker.mjs'],
  mainModule: 'worker.mjs',
  compatibilityDate: '2026-12-01',
  // global_fetch_strictly_public: workers-oauth-provider's CIMD needs it (EXTERNAL.md §4).
  compatibilityFlags: Object.freeze(['nodejs_compat', 'global_fetch_strictly_public']),
  kvBinding: 'OAUTH_KV',
  // [{ binding, className }]; created by `migrations` on the first upload (SQLite-backed).
  // v4.21.0 (AUDIT421 I1): PairingGate counts pairing-code tries one call at a time (cloud/worker/state.js).
  durableObjects: Object.freeze([Object.freeze({ binding: 'PAIRING', className: 'PairingGate' })]),
  migrationTag: 'v1',
  secrets: Object.freeze({ githubToken: 'GITHUB_TOKEN', admin: 'ADMIN_SECRET', adminNow: 'ADMIN_KEY' }),   // adminNow: opens the admin channel in place of `admin`, once there is one
  plain: Object.freeze({ repo: 'BACKUP_REPO', branch: 'INDEX_BRANCH' }),
  indexBranch: 'curator-cloud',
  admin: Object.freeze({ status: '/admin/status', pairingCode: '/admin/pairing-code', signOutAll: '/admin/sign-out-all', githubToken: '/admin/github-token',
    savesRecording: '/admin/saves/recording', savesTake: '/admin/saves/take', savesCount: '/admin/saves/count' }),
});

/**
 * Is `v` (the version a server says, or the one recorded) older than this app's server? Never true for a
 * NEWER one: a computer still on an older Curator must not offer to send its older server over it.
 */
export function serverIsOlder(v) {
  const n = Number(v);
  return Number.isInteger(n) ? n < Number(WORKER_CONTRACT.version) : v !== WORKER_CONTRACT.version;
}

/** The other way round: this app is the older one, so nothing it could send belongs on that server. */
const appIsOlder = (v) => Number.isInteger(Number(v)) && Number(v) > Number(WORKER_CONTRACT.version);

export const CF_API = 'https://api.cloudflare.com/client/v4';

/**
 * The permissions the Cloudflare token needs, and the dashboard link that fills
 * them in (Cloudflare: "Create API token templates with URL", user tokens:
 * https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=…&accountId=*&zoneId=all&name=…).
 *   workers_scripts edit     upload, secrets, workers.dev, delete (Workers Scripts Write)
 *   workers_kv_storage edit  create and delete the sign-in storage (Workers KV Storage Write)
 *   account_settings read    list the account the token reaches
 */
export const CF_PERMISSIONS = Object.freeze([
  Object.freeze({ key: 'workers_scripts', type: 'edit', name: 'Workers Scripts · Edit' }),
  Object.freeze({ key: 'workers_kv_storage', type: 'edit', name: 'Workers KV Storage · Edit' }),
  Object.freeze({ key: 'account_settings', type: 'read', name: 'Account Settings · Read' }),
]);
export const CF_TOKEN_NAME = 'The Curator - Claude and ChatGPT';
export const CF_TOKEN_LINK = 'https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys='
  + encodeURIComponent(JSON.stringify(CF_PERMISSIONS.map(({ key, type }) => ({ key, type }))))
  + '&accountId=*&zoneId=all&name=' + encodeURIComponent(CF_TOKEN_NAME);
export const CF_TOKENS_LINK = 'https://dash.cloudflare.com/profile/api-tokens';
export const CF_SIGNUP_LINK = 'https://dash.cloudflare.com/sign-up';
export const CF_WORKERS_LINK = 'https://dash.cloudflare.com/?to=/:account/workers-and-pages';
export const GITHUB_TOKENS_LINK = 'https://github.com/settings/personal-access-tokens';
export const CLAUDE_CONNECTORS_LINK = 'https://claude.ai/settings/connectors';

/** Every refusal: the sentence and its fix. Never Cloudflare's own words, never a token. */
export const CF_WORDS = Object.freeze({
  'cf-shape': ['That doesn’t look like a Cloudflare token.', 'Copy the whole token from Cloudflare’s page (the line under “Copy”) and paste it again.'],
  'cf-none-kept': ['No Cloudflare token is kept on this computer.', 'Create one with “Create the Cloudflare token” and paste it here.'],
  'cf-record-moved': ['The saved record of your server names another Cloudflare account than the one this token was kept for.', 'If you moved your server yourself, press “Stop keeping it” and paste a new token.'],
  'cf-paste-needed': ['The Curator could not make sure that this press comes from your own user account.', 'So removing needs the Cloudflare token pasted, this once.'],
  'cf-token-refused': ['Cloudflare did not accept this token.', 'Create a new token with “Create the Cloudflare token”, copy all of it, and paste it here.'],
  'cf-token-inactive': ['This Cloudflare token is switched off or has ended.', 'Create a new token with “Create the Cloudflare token” and paste it here.'],
  'cf-permission': ['This Cloudflare token is missing a permission.', 'Create the token again: the link fills in all three permissions for you.'],
  'cf-no-account': ['This token reaches no Cloudflare account.', 'When you create the token, leave “Account Resources” on “All accounts”, then paste the new token.'],
  'cf-choose-account': ['This token reaches more than one Cloudflare account.', 'Choose the account your server should live on, then press again.'],
  'cf-other-account': ['This token is for another Cloudflare account than the one your server is on.', 'Sign in to the Cloudflare account that has your server, create the token there, and paste it.'],
  'cf-no-subdomain': ['Your Cloudflare account has no workers.dev address yet.', 'Open Workers & Pages in Cloudflare once and choose your workers.dev name, then come back and press again.'],
  'cf-busy': ['Cloudflare asked us to slow down.', 'Wait a minute and press again.'],
  'cf-down': ['Cloudflare had a problem on its side.', 'Try again in a few minutes.'],
  'cf-too-large': ['Cloudflare refused the server because it is too large for the free plan.', 'Update The Curator and try again.'],
  'cf-limit': ['Your Cloudflare account has reached a limit of the free plan.', 'In Cloudflare, delete a Worker or KV namespace you no longer use, then press again.'],
  'cf-refused': ['Cloudflare refused this step.', 'Press again. If it happens again, create a new token with “Create the Cloudflare token”.'],
  offline: ['Cloudflare could not be reached.', 'Check this computer’s internet connection and press again.'],
  'not-answering': ['Your server was created, but it does not answer yet.', 'A new workers.dev address can take a minute or two. Press “Check again”.'],
  'sent-silent': ['Your new server was sent, but it does not answer.', 'Check this computer’s internet connection, then press “Check again”.'],
  switching: ['Your new server was sent, and Cloudflare has not switched over to it yet.', 'Nothing is wrong: this can take a few more minutes. Then press “Check again”.'],
  'no-bundle': ['This copy of The Curator is incomplete: the server it should send is missing.', 'Download The Curator again from github.com/talirezun/the-curator/releases/latest and install it over this copy. Your pages, keys and settings stay. Then press again.'],
  'no-read-token': ['Claude & ChatGPT has no GitHub token yet.', 'Add it in step 2: “Create the token on GitHub”, then paste it.'],
  'read-token-unreadable': ['Your settings file could not be read, so the GitHub token could not be taken from it.', 'Fix the settings file, or move it out of the way, and try again.'],
  'no-backup': ['Claude and ChatGPT read the copy Backup keeps on GitHub.', 'Connect Backup first, back up once, then come back.'],
  'not-set-up': ['Claude & ChatGPT is not set up on any of your computers.', 'Set it up in Setup › Claude & ChatGPT.'],
  'already-set-up': ['Claude & ChatGPT is already set up.', 'Use “Update” to send a new version, or “Remove” first.'],
  'no-domains': ['No domain is ticked for your phone.', 'Tick at least one domain in step 1.'],
  'no-admin': ['Pairing codes are shown on the computer that set up Claude & ChatGPT.', 'Open The Curator there.'],
  'admin-refused': ['Pairing codes are shown on another of your computers now.', 'Open The Curator there.'],
  'app-older': ['Your server is newer than this copy of The Curator.', 'Update The Curator on this computer first.'],
  'admin-failed': ['Your server could not be reached just now.', 'Check this computer’s internet connection and press again.'],
  'backup-running': ['A backup is running now.', 'Wait until it has finished, then press again.'],
  config_unreadable: ['Your settings file could not be read, so nothing was saved: saving now would have erased everything in it.', 'Fix the file, or move it out of the way, and try again.'],
  'remove-partial': ['Some parts could not be removed yet.', 'Press “Remove” again: what is already gone is skipped.'],
  'remove-branch-left': ['Your server is deleted, but the hidden index branch on GitHub is not deleted yet.', 'Press “Remove the rest” when this computer is online and no Backup is running. No Cloudflare token is needed.'],
  'saves-no-key': ['This computer cannot see whether saves are waiting on your server: it has no key that the server accepts.', 'Do this on the computer that shows the pairing codes, or press “Update” here first: that gives this computer the key.'],
  'saves-older': ['Your server is from an earlier version and cannot keep saves yet.', 'Press “Update my server” first.'],
  'saves-names': ['Your server does not know the names of your brains yet.', 'Press Back up now, then switch it on.'],
  'saves-silent': ['Your server did not answer, so nobody can say how many saves are waiting there.', 'Check this computer’s internet connection and try again.'],
  'store-asleep': ['Your server has used up today’s free limit.', 'Nothing is lost. Try again after it wakes up.'],
  'saves-wait': ['Saves from Claude or ChatGPT are still waiting on your server, and nothing was deleted. Saving is off now, so no more come in.', 'Press Back up now, then press “Remove” again.'],
  'chatgpt-not-yet': ['ChatGPT can only read for now.', ''],
  busy: ['Claude & ChatGPT is already working on something.', 'Wait until it has finished.'],
  failed: ['Something went wrong, and nothing more is known.', 'Press again.'],
});
/** { ok: false, code, words, fix, ...extra } */
export function refusal(code, extra = {}) {
  const [words, fix] = CF_WORDS[code] || CF_WORDS.failed;
  return { ok: false, code: CF_WORDS[code] ? code : 'failed', words, fix, ...extra };
}

// ── Test seam ───────────────────────────────────────────────────────────

let _deps = null;
/** TEST-ONLY: { fetchImpl, sleep, git, backupRepo, backupRunning, bundle, apiBase }; null restores. */
export function __setCloudDeployForTest(d) { _deps = d || null; }
const dep = (k) => (_deps && _deps[k] !== undefined ? _deps[k] : null);
const fetchNow = (...a) => (dep('fetchImpl') || globalThis.fetch)(...a);
const sleep = (ms) => (dep('sleep') || ((t) => new Promise((r) => setTimeout(r, t))))(ms);
const apiBase = () => dep('apiBase') || CF_API;
const TIMEOUT_MS = 20000;

async function laneGitOf() { return dep('git') || (await import('./sync.js')).laneGit; }
/**
 * Backup's repository on github.com, `owner/repo`, or null. The ONE answer for Phone & web (status, deploy,
 * update, remove): sync.js backupGitHubRepo() reads the raw remote address, never the display form.
 */
export async function backupRepo() {
  if (dep('backupRepo')) return dep('backupRepo')();
  const p = await (await import('./sync.js')).backupGitHubRepo();
  return p ? `${p.owner}/${p.repo}` : null;
}
async function backupRunning() {
  if (dep('backupRunning')) return dep('backupRunning')();
  try { return (await (await import('./sync.js')).laneContext()).syncRunning === true; } catch { return false; }
}
/** The server file this copy of the app carries, or null. Exported for scripts/check-built-app.mjs, which reads it in the BUILT app. */
export function workerBundle() {
  if (dep('bundle') !== null) return dep('bundle');
  const file = appPath(...WORKER_CONTRACT.bundle);
  try { return existsSync(file) ? readFileSync(file) : null; } catch { return null; }
}

// ── Cloudflare ──────────────────────────────────────────────────────────

/** A token we may send (cloud-config.js holds the rule). */
export { cfTokenShape };

/**
 * One request to Cloudflare's API. → { status, body } (status 0: no answer).
 * Never throws, never follows a redirect, never returns a header.
 */
async function cf(token, method, pathname, { json, form } = {}) {
  const headers = { authorization: `Bearer ${token}` };
  let body;
  if (json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  try {
    const r = await fetchNow(apiBase() + pathname, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    let b = null;
    try { b = await r.json(); } catch { b = null; }
    return { status: r.status, body: b };
  } catch { return { status: 0, body: null }; }
}

/**
 * Does the program that stands on Cloudflare read ADMIN_KEY? Its own text says it: the settings may be a backup behind, and the
 * server tells its version only to who has its key. No answer, or anything else than a program: false.
 */
async function readsAdminKey(token, s) {
  try {
    const r = await fetchNow(`${apiBase()}/accounts/${s.accountId}/workers/scripts/${s.worker}`, { method: 'GET', headers: { authorization: `Bearer ${token}` }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    return r.status === 200 && (await r.text()).includes(WORKER_CONTRACT.secrets.adminNow);
  } catch { return false; }
}

const cfCodes = (r) => (r.body && Array.isArray(r.body.errors) ? r.body.errors.map((e) => Number(e && e.code)).filter(Number.isFinite) : []);
const succeeded = (r) => r.status >= 200 && r.status < 300 && r.body && r.body.success === true;

/** A failed Cloudflare answer → a refusal code. Pure over { status, body }. */
export function cfFailure(r) {
  const codes = cfCodes(r);
  if (r.status === 0) return 'offline';
  if (r.status === 429 || codes.includes(971)) return 'cf-busy';
  if (r.status >= 500) return 'cf-down';
  if (codes.some((c) => [6003, 6111, 9106, 9109, 1000].includes(c)) || r.status === 401) return 'cf-token-refused';
  if (codes.includes(10000) || codes.includes(9300) || r.status === 403) return 'cf-permission';
  if (codes.includes(10027) || r.status === 413) return 'cf-too-large';
  if (codes.some((c) => [10037, 10014, 10026].includes(c))) return 'cf-limit';
  return 'cf-refused';
}

/** A failed answer as a refusal. `vague`: Cloudflare named no reason of its own, so nothing is concluded about the token. */
const cfRefusal = (r) => refusal(cfFailure(r), cfCodes(r).length ? {} : { vague: true });

// ── The token this computer keeps ───────────────────────────────────────

/** What Cloudflare says of a token that will never work for this server again. */
const TOKEN_ENDED = new Set(['cf-token-refused', 'cf-token-inactive', 'cf-permission', 'cf-no-account', 'cf-other-account']);
const ended = (out) => !!out && out.ok !== true && TOKEN_ENDED.has(out.code) && !out.vague;

/** The settings name the computer that keeps a token. Only when it changed; a settings file that cannot be written loses nothing here. */
function noteUpdatesOn(kept) {
  try {
    const s = readCloudSettings();
    if (!s || !s.on) return;
    const me = installId();
    if (kept ? s.updatesOn !== me : s.updatesOn === me) writeCloudSettings({ ...s, updatesOn: kept ? me : null });
  } catch { /* the token's own file is what counts */ }
}
/** The person's answer to "Keep it on this computer", once the token has proved itself. → was it kept? */
function settleToken(worker, accountId, token, keep) {
  let kept = false;
  if (keep === true) { try { keepCfToken({ worker, accountId, token }); kept = true; } catch { kept = false; } }
  if (!kept) clearCfToken();
  return kept;
}
/**
 * Run with the pasted token, or with the kept one when none was pasted. `s`: the settings of the server.
 * A kept token Cloudflare refuses goes, and that is said. `mayUse`: a question asked before the kept one is used at all.
 */
async function withToken(s, pasted, fn, mayUse = null) {
  const own = pasted === null || pasted === undefined || pasted === '';
  const mine = own ? readCfToken(s.worker) : null;
  if (own && !mine) return refusal('cf-none-kept');
  // The account stands in a synced record: another computer, or a damaged file, must not aim or cost this token.
  if (own && mine.accountId !== s.accountId) return refusal('cf-record-moved');
  if (own && mayUse && !(await mayUse())) return refusal('cf-paste-needed');
  const token = own ? mine.token : pasted;
  if (!cfTokenShape(token)) return refusal('cf-shape');
  const { vague, tokenEnded, ...out } = await fn(token.trim(), own);
  if (!own) return out;
  if (!(tokenEnded || ended({ ...out, vague }))) {
    // Refused without a reason of Cloudflare's own (a proxy): nothing is said against a token that stays.
    return vague && TOKEN_ENDED.has(out.code) ? { ...out, ...refusal('cf-refused', { fix: 'Press again. If it happens again, press “Stop keeping it” and paste a new token.' }) } : out;
  }
  const gone = clearCfToken();
  noteUpdatesOn(false);
  return { ...out, keptEnded: true, words: out.words + (gone ? ' The copy kept on this computer is deleted.' : ' The copy kept on this computer could not be deleted.') };
}
/** "Stop keeping it". → { ok } ; ok only when the file is gone. */
export function forgetToken() {
  if (_running && !_running.st.free) return refusal('busy');
  if (!clearCfToken()) return refusal('failed', { words: 'The Cloudflare token could not be deleted from this computer.', fix: 'Delete it at Cloudflare: it then opens nothing.' });
  noteUpdatesOn(false);
  return { ok: true };
}

const STEPS = Object.freeze({
  deploy: ['token', 'account', 'storage', 'upload', 'secrets', 'address', 'check', 'index'],
  update: ['token', 'account', 'upload', 'secrets', 'check'],
  remove: ['token', 'account', 'server', 'storage', 'branch', 'local'],
});
export const STEP_WORDS = Object.freeze({
  token: 'Checking the Cloudflare token', account: 'Finding your account and workers.dev address', storage: 'Creating the sign-in storage',
  upload: 'Sending your server', secrets: 'Giving it its keys', address: 'Opening its address', check: 'Checking that it answers', index: 'Sending the copy your phone reads to GitHub',
  server: 'Deleting your server', branch: 'Deleting the index on GitHub', local: 'Forgetting it on this computer',
});

function stepper(kind, onStep) {
  const steps = STEPS[kind].map((id) => ({ id, words: STEP_WORDS[id], state: 'waiting' }));
  const set = (id, state, extra = {}) => {
    const s = steps.find((x) => x.id === id);
    if (s) Object.assign(s, { state }, extra);
    try { if (onStep) onStep(steps.map((x) => ({ ...x }))); } catch { /* a page's listener never breaks a deploy */ }
  };
  return { steps, set, view: () => steps.map((x) => ({ ...x })) };
}

/** Token alive, account, subdomain. → { ok, accountId, subdomain } | refusal */
async function reach(token, wantAccount, st) {
  st.set('token', 'doing');
  const v = await cf(token, 'GET', '/user/tokens/verify');
  if (succeeded(v) && v.body.result && v.body.result.status && v.body.result.status !== 'active') return refusal('cf-token-inactive');
  if (v.status === 0 || v.status === 429 || v.status >= 500) return refusal(cfFailure(v));
  // An account-owned token is not a user token: /user/tokens/verify refuses it, and /accounts decides.
  st.set('token', 'done');
  st.set('account', 'doing');
  const a = await cf(token, 'GET', '/accounts?per_page=50');
  if (!succeeded(a)) return cfRefusal(a);
  const accounts = (Array.isArray(a.body.result) ? a.body.result : []).filter((x) => x && /^[a-f0-9]{32}$/.test(String(x.id)))
    .map((x) => ({ id: x.id, name: typeof x.name === 'string' ? x.name.slice(0, 120) : '' }));
  if (!accounts.length) return refusal('cf-no-account');
  let account;
  if (wantAccount) {
    account = accounts.find((x) => x.id === wantAccount);
    if (!account) return refusal(st.mustMatch ? 'cf-other-account' : 'cf-choose-account', st.mustMatch ? {} : { accounts });
  } else if (accounts.length === 1) account = accounts[0];
  else return refusal('cf-choose-account', { accounts });
  const s = await cf(token, 'GET', `/accounts/${account.id}/workers/subdomain`);
  if (!succeeded(s)) {
    if (s.status === 404 || cfCodes(s).includes(10007)) return refusal('cf-no-subdomain', { link: CF_WORKERS_LINK });
    return cfRefusal(s);
  }
  const subdomain = s.body.result && typeof s.body.result.subdomain === 'string' ? s.body.result.subdomain.toLowerCase() : '';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain)) return refusal('cf-no-subdomain', { link: CF_WORKERS_LINK });
  st.set('account', 'done');
  return { ok: true, accountId: account.id, subdomain };
}

/** The multipart upload of the worker. `first`: send migrations; else keep the secrets. */
function uploadForm({ bundle, kvId, repo, migrateFrom, keepSecrets }) {
  const C = WORKER_CONTRACT;
  const bindings = [
    { type: 'kv_namespace', name: C.kvBinding, namespace_id: kvId },
    { type: 'plain_text', name: C.plain.repo, text: repo },
    { type: 'plain_text', name: C.plain.branch, text: C.indexBranch },
    ...C.durableObjects.map((d) => ({ type: 'durable_object_namespace', name: d.binding, class_name: d.className })),
  ];
  const metadata = {
    main_module: C.mainModule,
    compatibility_date: C.compatibilityDate,
    compatibility_flags: [...C.compatibilityFlags],
    bindings,
    observability: { enabled: false },   // "Server logs are off" (PROPOSAL §8)
    logpush: false,
    ...(keepSecrets ? { keep_bindings: ['secret_text'] } : {}),
  };
  if (C.migrationTag && C.durableObjects.length && migrateFrom !== C.migrationTag) {
    metadata.migrations = { ...(migrateFrom ? { old_tag: migrateFrom } : {}), new_tag: C.migrationTag, new_sqlite_classes: C.durableObjects.map((d) => d.className) };
  }
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append(C.mainModule, new Blob([bundle], { type: 'application/javascript+module' }), C.mainModule);
  return form;
}

const originOf = (s) => (s && s.address ? s.address.replace(/\/mcp$/, '') : null);

/**
 * How long the check waits (v4.23.0). After an accepted upload Cloudflare may let the OLD server answer for minutes:
 * that is waiting, not a fault. A NEW address that stays silent for QUIET_MS is told as broken.
 */
const WAIT_MS = 240000;
const QUIET_MS = 40000;
const PAUSES_MS = Object.freeze([3000, 4000, 5000, 6000, 8000, 10000, 15000, 20000]);

/**
 * One question. → 'right' (the version just sent) · 'old' (it answers, but not switched over: another version, or it does
 * not know the key just given to it) · 'silent' (no answer, or not our server's answer)
 */
async function askVersion(settings, secret, st) {
  let mcp = null;
  try {
    mcp = await fetchNow(originOf(settings) + '/mcp', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    });
  } catch { mcp = null; }
  // Without a sign-in it must refuse, and say where to sign in.
  if (!mcp || mcp.status !== 401 || !/^Bearer\b/i.test(String(mcp.headers.get('www-authenticate') || ''))) return 'silent';
  const a = await admin(settings, secret, 'status', null, 'GET');
  if (a.status === 401 || a.status === 403) return 'old';
  if (!a.ok || typeof a.body.version !== 'string') return 'silent';
  st.server = a.body;
  return a.body.version === WORKER_CONTRACT.version ? 'right' : 'old';
}

/**
 * Does the server that was just sent answer? `first`: its address is new. While it runs, `st.free` lets the presses
 * that only talk to the server through, and a Remove take over.
 * → { ok, version } | { ok, pending } (sent, Cloudflare has not switched over yet) | refusal 'not-answering'
 */
async function check(settings, secret, st, { first }) {
  const t0 = Date.now();
  let waited = 0;       // the clock may stand still (a test) or jump (the computer slept): the longer of the two counts
  let heardAt = null;
  let sawOld = !first;   // an update has an old server, heard or not
  let right = 0;
  st.free = true;
  try {
    for (let i = 0; ; i++) {
      st.set('check', 'doing', { tries: i + 1, asking: true });
      const says = await askVersion(settings, secret, st);
      if (!st.current()) return { ok: true, pending: true, gone: true };
      const at = Math.max(Date.now() - t0, waited);
      if (says !== 'silent') heardAt = at;
      if (says === 'old') sawOld = true;
      right = says === 'right' ? right + 1 : 0;
      // Both versions may answer in turn while Cloudflare switches: where there is an old one, one good answer is not enough.
      if (right >= (sawOld ? 2 : 1)) return { ok: true, version: WORKER_CONTRACT.version };
      const quiet = at - (heardAt === null ? 0 : heardAt);
      if (at >= WAIT_MS || (first && quiet >= QUIET_MS)) {
        if (quiet < QUIET_MS) return { ok: true, pending: true };
        return refusal('not-answering', first ? {} : { words: CF_WORDS['sent-silent'][0], fix: CF_WORDS['sent-silent'][1] });
      }
      st.set('check', 'doing', { asking: false, switching: !first || heardAt !== null });
      const pause = Math.max(1000, Math.min(right ? PAUSES_MS[0] : PAUSES_MS[Math.min(i, PAUSES_MS.length - 1)], WAIT_MS - at, first ? QUIET_MS - quiet : WAIT_MS));
      await sleep(pause);
      waited = at + pause;
      if (!st.current()) return { ok: true, pending: true, gone: true };
    }
  } finally { st.free = false; }
}
/** What a sent server that has not switched over yet is told as: no error. */
const pendingWords = () => ({ pending: true, words: CF_WORDS.switching[0], fix: CF_WORDS.switching[1] });

/** This app's version was sent within the hour: an older answer is Cloudflare switching over, not an update to offer. */
const SWITCH_MS = 3600000;
const sentJustNow = (s) => !!s && s.deployedVersion === WORKER_CONTRACT.version && !!s.deployedAt && Math.abs(Date.now() - Date.parse(s.deployedAt)) < SWITCH_MS;

/**
 * Does GitHub refuse the token the server reads with, or has it none? `body`: the server's status. A "no access" is asked
 * about once more before it is believed; silence, a limit or a fault of GitHub is no refusal. null: the server did not answer.
 */
async function tokenRefused(settings, secret, body) {
  if (!body) return null;
  const why = (b) => (b && b.github && b.github.reason) || '';
  let w = why(body);
  if (w === 'github-no-access') {
    await sleep(PAUSES_MS[0]);
    const again = await admin(settings, secret, 'status', null, 'GET');
    if (!again.ok) return null;
    w = why(again.body);
  }
  return ['github-no-access', 'github-token-ended', 'github-token-missing'].includes(w);
}

/**
 * The server accepted this computer's key. The GitHub token it was given stays (v4.25.0): this computer's may be the older
 * one, so it is sent only when GitHub refuses the server's (AUDIT421 M3: an older app's Update made that one unreadable).
 * → { sent: true | false | null (nothing to send), refused: the server still cannot read GitHub }
 */
async function keyAccepted(settings, mine, body = null) {
  const asked = body ? null : await admin(settings, mine.secret, 'status', null, 'GET');
  const refused = await tokenRefused(settings, mine.secret, asked ? asked.ok && asked.body : body);
  if (refused === null) return { sent: null, refused: false };   // not known: the key stays new, and the next answer settles both
  const gh = refused ? readPhoneToken() : { ok: false };
  const r = gh.ok ? await admin(settings, mine.secret, 'githubToken', { token: gh.token }) : null;
  if (!r || r.ok || r.status === 422) settleAdminSecret(mine);   // 422: the key opened it, the token did not please
  return { sent: r && r.ok, refused: refused && !(r && r.ok) };
}

/** One call on the admin channel. → { ok, status, body } ; never throws, never follows a redirect. */
async function admin(settings, secret, action, json, method = 'POST') {
  const origin = originOf(settings);
  const p = WORKER_CONTRACT.admin[action];
  if (!origin || !p || !/^https:\/\/curator-[a-f0-9]{6}\.[a-z0-9-]+\.workers\.dev$/.test(origin)) return { ok: false, status: 0, body: null };
  try {
    const r = await fetchNow(origin + p, {
      method, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { authorization: `Bearer ${secret}`, ...(json ? { 'content-type': 'application/json' } : {}) },
      ...(json ? { body: JSON.stringify(json) } : {}),
    });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { ok: r.status === 200 && !!body && typeof body === 'object', status: r.status, body };
  } catch { return { ok: false, status: 0, body: null }; }
}

// ── One at a time ───────────────────────────────────────────────────────

let _running = null;
/** How the last deploy ended, for a page that was closed meanwhile: its answer, never a token. In memory only. */
let _last = null;
/** What is running now, for the progress line: { kind, steps } | null. Never a token. */
export function runningJob() { return _running ? { kind: _running.kind, steps: _running.st.view() } : null; }
async function oneAtATime(kind, onStep, fn) {
  // While a sent server is only being asked whether it answers, a Remove takes over: the check sees it and ends.
  if (_running && !(kind === 'remove' && _running.st.free)) return refusal('busy');
  if (cloudConfigUnreadable()) return refusal('config_unreadable');
  const st = stepper(kind, onStep);
  const job = { kind, st };
  st.current = () => _running === job;
  _running = job;
  const end = (out) => { if (kind === 'deploy') _last = out; return out; };
  try {
    const out = await fn(st);
    const failed = st.steps.find((s) => s.state === 'doing');
    if (failed && !out.ok) st.set(failed.id, 'failed');
    return end({ ...out, steps: st.view() });
  } catch (err) {
    const doing = st.steps.find((s) => s.state === 'doing');
    if (doing) st.set(doing.id, 'failed');
    return end({ ...refusal(err && err.code === 'config_unreadable' ? 'config_unreadable' : 'failed'), steps: st.view() });
  } finally { if (_running === job) _running = null; }
}

// ── Deploy ──────────────────────────────────────────────────────────────

/**
 * Create the server. `cfToken` is used for this call, and kept on this computer only with `keep: true`.
 * `domains`: the ticked domains. `accountId`: when the token reaches several.
 * `sendIndex`: () => null (nothing to send) | { ok, line? }, the last step; the server stands also when it fails.
 * → { ok: true, address, worker, version, cloudIndex, steps } (`pending` + words, fix in place of `version`: Cloudflare has not switched over yet)
 *   | refusal (+ steps; + clean: true, nothing was left on the account; + left: what could not be taken away)
 */
export function deploy({ cfToken, keep = false, domains, accountId = null, onStep = null, sendIndex = null } = {}) {
  return oneAtATime('deploy', onStep, async (st) => {
    if (!cfTokenShape(cfToken)) return refusal('cf-shape');
    const token = cfToken.trim();
    const had = readCloudSettings();
    if (had && had.on) return refusal('already-set-up');
    const ticked = Array.isArray(domains) ? domains : [];
    if (!ticked.length) return refusal('no-domains');
    const repo = await backupRepo();
    if (!repo) return refusal('no-backup');
    const gh = readPhoneToken();
    if (!gh.ok) return refusal(gh.reason === 'unreadable' ? 'read-token-unreadable' : 'no-read-token');
    const bundle = workerBundle();
    if (!bundle || !bundle.length) return refusal('no-bundle');

    const where = await reach(token, accountId, st);
    if (!where.ok) { const { vague, ...no } = where; return { ...no, clean: true }; }
    const worker = 'curator-' + randomBytes(3).toString('hex');
    const made = { kvId: null, script: false };
    const undo = async () => {
      const left = [];
      if (made.script) { const r = await cf(token, 'DELETE', `/accounts/${where.accountId}/workers/scripts/${worker}?force=true`); if (!succeeded(r) && r.status !== 404) left.push('server'); }
      if (made.kvId) { const r = await cf(token, 'DELETE', `/accounts/${where.accountId}/storage/kv/namespaces/${made.kvId}`); if (!succeeded(r) && r.status !== 404) left.push('storage'); }
      if (made.secret) clearAdminSecret();
      return left;
    };
    // `r`: the answer that failed. Without one, or with a fault on Cloudflare's side, the step may still have landed: then "clean" is not said.
    const fail = async (r, unsure = false) => { const left = await undo(); return refusal(cfFailure(r), left.length ? { left, worker } : unsure ? {} : { clean: true }); };

    st.set('storage', 'doing');
    const kv = await cf(token, 'POST', `/accounts/${where.accountId}/storage/kv/namespaces`, { json: { title: `${worker}-signin` } });
    if (!succeeded(kv) || !kv.body.result || !/^[a-f0-9]{32}$/.test(String(kv.body.result.id))) return fail(kv, kv.status === 0 || kv.status >= 500 || succeeded(kv));
    made.kvId = kv.body.result.id;
    st.set('storage', 'done');

    st.set('upload', 'doing');
    const up = await cf(token, 'PUT', `/accounts/${where.accountId}/workers/scripts/${worker}`, { form: uploadForm({ bundle, kvId: made.kvId, repo, migrateFrom: null, keepSecrets: false }) });
    made.script = up.status !== 0;   // an upload without an answer may still have landed: try to take it away
    if (!succeeded(up)) return fail(up);
    st.set('upload', 'done');

    st.set('secrets', 'doing');
    const secret = makeAdminSecret(worker, { fresh: true });
    made.secret = true;
    for (const [name, text] of [[WORKER_CONTRACT.secrets.githubToken, gh.token], [WORKER_CONTRACT.secrets.admin, secret]]) {
      const r = await cf(token, 'PUT', `/accounts/${where.accountId}/workers/scripts/${worker}/secrets`, { json: { name, text, type: 'secret_text' } });
      if (!succeeded(r)) return fail(r);
    }
    st.set('secrets', 'done');

    st.set('address', 'doing');
    const sub = await cf(token, 'POST', `/accounts/${where.accountId}/workers/scripts/${worker}/subdomain`, { json: { enabled: true, previews_enabled: false } });
    if (!succeeded(sub)) return fail(sub);
    st.set('address', 'done');

    // From here the server exists and works: keep it, and say so.
    const tokenKept = settleToken(worker, where.accountId, token, keep);
    const own = writeCloudSettings({
      on: true, worker, subdomain: where.subdomain, accountId: where.accountId, kvId: made.kvId, domains: ticked,
      deployedAt: new Date().toISOString(), deployedVersion: WORKER_CONTRACT.version, migrationTag: WORKER_CONTRACT.migrationTag, adminOn: installId(), updatesOn: tokenKept ? installId() : null,
    }, { press: true });
    st.set('check', 'doing');
    const c = await check(own, secret, st, { first: true });
    if (!c.ok) return { ...c, address: own.address, worker, tokenKept };
    st.set('check', c.pending ? 'waiting' : 'done', { asking: false });
    if (c.gone) return { ok: true, ...pendingWords(), address: own.address, worker, tokenKept };
    if (!c.pending) settleAdminSecret({ worker, secret });
    const githubRefused = !c.pending && await tokenRefused(own, secret, st.server);

    st.set('index', 'doing');
    const cloudIndex = sendIndex ? await sendIndex() : null;
    st.set('index', cloudIndex && cloudIndex.ok === false ? 'failed' : 'done');
    return { ok: true, ...(c.pending ? pendingWords() : { version: c.version }), ...(githubRefused ? { githubRefused } : {}), address: own.address, worker, tokenKept, cloudIndex };
  });
}

// ── Update in place ─────────────────────────────────────────────────────

/**
 * Send this version of the server; the secrets stay. Without `cfToken` the one kept on this computer is used; `keep` answers for a pasted one.
 * → { ok, version, steps } | { ok, pending, words, fix, steps } | refusal ('not-answering': it was sent; `keptEnded`: the kept token is refused and deleted)
 */
export function update({ cfToken = null, keep = false, onStep = null } = {}) {
  return oneAtATime('update', onStep, (st) => {
    const s = readCloudSettings();
    if (!s || !s.on) return refusal('not-set-up');
    return withToken(s, cfToken, (token, own) => sendUpdate(st, s, token, own ? null : keep === true));
  });
}
/** `keep`: the person's answer for a pasted token, or null when the kept one is used (it simply stays). */
async function sendUpdate(st, s, token, keep) {
  const me = installId();
  const repo = await backupRepo();
  if (!repo) return refusal('no-backup');
  const bundle = workerBundle();
  if (!bundle || !bundle.length) return refusal('no-bundle');
  if (appIsOlder(s.deployedVersion)) return refusal('app-older');
  st.mustMatch = true;
  const where = await reach(token, s.accountId, st);
  if (!where.ok) return where;
  // Another computer may have taken the key over since: a key the server refuses is no key.
  let mine = readAdminSecret(s.worker);
  const heard = mine ? (await admin(s, mine.secret, 'status', null, 'GET')).status : 0;
  if ([401, 403].includes(heard)) mine = null;
  st.set('upload', 'doing');
  // Every update says whose key opens the admin channel: this computer's own that works, or a new one. A key taken away while
  // server 5 stood there (it does not know ADMIN_KEY) would open it again. Never in place of ADMIN_SECRET, which seals the GitHub token.
  const giveKey = async () => {
    const made = !mine;
    if (made) mine = { worker: s.worker, secret: makeAdminSecret(s.worker, { fresh: true }), fresh: true };
    const r = await cf(token, 'PUT', `/accounts/${s.accountId}/workers/scripts/${s.worker}/secrets`, { json: { name: WORKER_CONTRACT.secrets.adminNow, text: mine.secret, type: 'secret_text' } });
    if (succeeded(r)) return null;
    // Without an answer Cloudflare may have it: it stays here as a new one, and the next check or Update settles it.
    if (made && r.status !== 0 && r.status < 500) clearAdminSecret();
    return cfRefusal(r);
  };
  // BEFORE the upload when that takes the codes from nobody: this key opens the server already, or the server is older and does
  // not read ADMIN_KEY. Cut off between the two, no old key opens the new server. Else AFTER it: the server that stands reads
  // the key at once, and an upload that fails must leave the codes with the computer that shows them. Not known which one
  // stands: before it. That can cost another computer the codes until its next Update; the other way an old key could open.
  const keyFirst = heard === 200 || !(await readsAdminKey(token, s));
  const early = keyFirst ? await giveKey() : null;
  if (early) return early;
  const up = await cf(token, 'PUT', `/accounts/${s.accountId}/workers/scripts/${s.worker}`, { form: uploadForm({ bundle, kvId: s.kvId, repo, migrateFrom: s.migrationTag, keepSecrets: true }) });
  if (!succeeded(up)) return cfRefusal(up);
  const late = keyFirst ? null : await giveKey();
  if (late) return late;
  st.set('upload', 'done');
  const tokenKept = keep === null ? true : settleToken(s.worker, s.accountId, token, keep);
  if (keep !== null) noteUpdatesOn(tokenKept);
  st.set('secrets', 'done');
  // The ticks and the switch as they are now: he may have changed them while the server was being replaced.
  const now = readCloudSettings(), { domains, recording } = now?.on ? now : s;
  const own = writeCloudSettings({ ...s, domains, recording, subdomain: where.subdomain, deployedAt: new Date().toISOString(), deployedVersion: WORKER_CONTRACT.version, migrationTag: WORKER_CONTRACT.migrationTag || s.migrationTag, adminOn: me,
    updatesOn: tokenKept ? me : s.updatesOn === me ? null : s.updatesOn });
  st.set('check', 'doing');
  const c = await check(own, mine.secret, st, { first: false });
  if (!c.ok) return { ...c, tokenKept };
  st.set('check', c.pending ? 'waiting' : 'done', { asking: false });
  if (c.pending) return { ok: true, ...pendingWords(), address: own.address, tokenKept };   // a new key is settled by the first call it opens (adminHere)
  const { sent: tokenResent } = await keyAccepted(own, mine, st.server);
  return { ok: true, address: own.address, version: c.version, tokenKept, ...(tokenResent !== null ? { tokenResent } : {}) };
}

// ── Remove ──────────────────────────────────────────────────────────────

/**
 * Remove everything. → { ok, effects: [{ id, done, words }], byHand: [{ words, link }], steps }
 * `ok` only when every effect is done; a part not done can be removed again. `lose`: how many waiting saves he said yes to losing, or `'unknown'` when the count could not be known.
 */
export async function remove({ cfToken = null, mayUseKept = null, lose = null, onStep = null } = {}) {
  if (await backupRunning()) return refusal('backup-running');
  return oneAtATime('remove', onStep, (st) => {
    const s = readCloudSettings();
    // AUDIT421 I2: the server is gone but the branch was left: finish that, with no Cloudflare token.
    if ((!s || !s.on) && readRemoveLeft()) return finishRemoval(st);
    if (!s || !s.on) return refusal('not-set-up');
    return withToken(s, cfToken, (token) => removeAll(st, s, token, lose), mayUseKept);
  });
}
async function removeAll(st, s, token, lose) {
  st.mustMatch = true;
  const where = await reach(token, s.accountId, st);
  if (!where.ok) return where;
  if (await backupRunning()) return refusal('backup-running');
  const stop = await savesWait(s, token, lose);
  if (stop) return stop;
  if (await backupRunning()) return refusal('backup-running');
  const effects = [];
  const gone = (r) => succeeded(r) || r.status === 404 || cfCodes(r).includes(10007) || cfCodes(r).includes(10013);

  st.set('server', 'doing');
  const del = await cf(token, 'DELETE', `/accounts/${s.accountId}/workers/scripts/${s.worker}?force=true`);
  effects.push({ id: 'server', done: gone(del), words: 'Your server on Cloudflare is deleted.' });
  st.set('server', gone(del) ? 'done' : 'failed');

  st.set('storage', 'doing');
  const kv = s.kvId ? await cf(token, 'DELETE', `/accounts/${s.accountId}/storage/kv/namespaces/${s.kvId}`) : { status: 404, body: null };
  effects.push({ id: 'storage', done: gone(kv), words: 'Its sign-in storage is deleted.' });
  st.set('storage', gone(kv) ? 'done' : 'failed');

  st.set('branch', 'doing');
  const branch = await deleteIndexBranch();
  effects.push({ id: 'branch', done: branch.done, words: 'The hidden index branch on GitHub is deleted.', ...(branch.code ? { code: branch.code } : {}) });
  st.set('branch', branch.done ? 'done' : 'failed');

  st.set('local', 'doing');
  const serverGone = effects[0].done && effects[1].done;
  if (serverGone) {
    // Off everywhere now (no computer publishes again). What this computer published is
    // forgotten only with the branch; until then a note keeps Remove able to finish it.
    clearAdminSecret();
    clearCfToken();
    writeCloudRemoved();
    if (branch.done) { clearPublished(); clearRemoveLeft(); } else markRemoveLeft(['branch']);
  }
  effects.push({ id: 'local', done: serverGone, words: 'This computer forgot the server and its keys.' });
  st.set('local', serverGone ? 'done' : 'failed');

  const ok = effects.every((e) => e.done);
  return {
    ...(ok ? { ok: true } : serverGone ? refusal('remove-partial', { words: CF_WORDS['remove-branch-left'][0], fix: CF_WORDS['remove-branch-left'][1], left: ['branch'] }) : refusal('remove-partial')),
    effects, byHand: BY_HAND,
    ...(!serverGone && [del, kv].some((r) => !gone(r) && ended(cfRefusal(r))) ? { tokenEnded: true } : {}),   // withToken's, never sent
  };
}

const BY_HAND = Object.freeze([
  Object.freeze({ id: 'github-token', words: 'Delete the Claude & ChatGPT token on GitHub.', link: GITHUB_TOKENS_LINK }),
  Object.freeze({ id: 'cloudflare-token', words: 'Delete the Cloudflare tokens “' + CF_TOKEN_NAME + '”.', link: CF_TOKENS_LINK }),
  Object.freeze({ id: 'claude', words: 'Remove “My Curator Cloud MCP” from your connectors on claude.ai.', link: CLAUDE_CONNECTORS_LINK }),
  // WP8 W20: ChatGPT needs its plugin removed too.
  Object.freeze({ id: 'chatgpt', words: 'Remove “My Curator Cloud MCP” from your plugins on chatgpt.com.', link: 'https://chatgpt.com/' }),
]);

/** The rest of a Remove that deleted the server but not the index branch. */
async function finishRemoval(st) {
  for (const id of ['token', 'account', 'server', 'storage']) st.set(id, 'done');
  st.set('branch', 'doing');
  const branch = await deleteIndexBranch();
  st.set('branch', branch.done ? 'done' : 'failed');
  if (branch.done) { clearPublished(); clearRemoveLeft(); }
  st.set('local', 'done');
  const effects = [
    { id: 'server', done: true, words: 'Your server on Cloudflare is deleted.' },
    { id: 'storage', done: true, words: 'Its sign-in storage is deleted.' },
    { id: 'branch', done: branch.done, words: 'The hidden index branch on GitHub is deleted.', ...(branch.code ? { code: branch.code } : {}) },
    { id: 'local', done: true, words: 'This computer forgot the server and its keys.' },
  ];
  return {
    ...(branch.done ? { ok: true } : refusal('remove-partial', { words: CF_WORDS['remove-branch-left'][0], fix: CF_WORDS['remove-branch-left'][1], left: ['branch'] })),
    effects, byHand: BY_HAND,
  };
}

// ── What Claude and ChatGPT save ────────────────────────────────────────

/** One question after the other: an older answer that comes late would note the switch as it was before his press. */
let _turn = Promise.resolve();
const inTurn = (fn) => (_turn = _turn.then(fn, fn));
const isWhole = (n) => Number.isSafeInteger(n) && n >= 0;

/** Does another computer have the codes now? The ONE rule for Home (hearServer) and Back up now (cloud-backup.js): the server refuses the key that is here. Not right after an Update: the server before it may still answer, and refuses the new key. */
const isSwitching = (s, status) => sentJustNow(s) && ((status === 404 && !!s.recording) || ([401, 403].includes(status) && !!readAdminSecret(s.worker)?.fresh));
export const hasNoKeyHere = (s, status, body) => (status === 401 || (status === 403 && body !== null)) && !isSwitching(s, status);

/**
 * A question whose answer may be shown. → { ok, body, recording } | refusal. What is not known is said as not known, never as
 * 0 or "off". The switch is noted whenever this server says it: an older app may have dropped it from the settings.
 */
async function hearServer(s, action, json) {
  const { ok, status, body } = await askSaves(action, json);
  const b = body && typeof body === 'object' ? body : {}, on = b.server === s.worker && b.recording;
  const recording = on && typeof on.claude === 'boolean' && typeof on.chatgpt === 'boolean' ? { claude: on.claude, chatgpt: on.chatgpt } : null;
  if (recording) try { noteCloudRecording(recording, { waits: b.saves > 0 }); } catch { /* the next answer notes it */ }
  // Just sent: the server before it may still answer. It knows neither the key nor the saves the new one has (only one that recorded can have any).
  if (isSwitching(s, status)) return refusal('switching');
  if (hasNoKeyHere(s, status, body)) { keepSavesCount(null); return refusal('saves-no-key'); }   // another computer has the codes now: the number is no longer ours to say
  if (status === 404) return refusal('saves-older', sentJustNow(s) ? { words: CF_WORDS.switching[0], fix: CF_WORDS.switching[1] } : {});
  if (b.error === 'names-unknown') return refusal('saves-names');
  if (b.error === 'store-asleep') return refusal('store-asleep', { wakesAt: new Date((Math.floor(Date.now() / 864e5) + 1) * 864e5).toISOString() });
  if (!ok || b.ok !== true || !recording || (action === 'savesCount' && !isWhole(b.saves))) return refusal('saves-silent', { waiting: savesCountKept(s.worker)?.waiting ?? null });
  return { ok: true, body: b, recording };
}

/** How many saves wait. → { ok, waiting, bytes, oldest, recording, limitToday, heldBy, askedAt } | refusal. Kept ten minutes, unless `fresh`. */
export function savesState({ fresh = false } = {}) {
  return inTurn(async () => {
    const s = readCloudSettings();
    if (!s || !s.on) return refusal('not-set-up');
    const kept = fresh ? null : savesCountKept(s.worker);
    if (kept) return { ok: true, ...kept, recording: s.recording || kept.recording };
    const r = await hearServer(s, 'savesCount');
    if (!r.ok) return r;
    const { saves, bytes, oldest, limit_today: limit, heldBy } = r.body;
    keepSavesCount(s.worker, { waiting: saves, bytes: isWhole(bytes) ? bytes : null, oldest: Number.isFinite(Date.parse(oldest)) ? oldest : null, recording: r.recording,
      limitToday: ['claude', 'chatgpt'].filter((app) => Array.isArray(limit) && limit.includes(app)), heldBy: /^[0-9a-f]{4,16}$/.test(heldBy) && heldBy !== installId() ? heldBy : null });
    return { ok: true, ...savesCountKept(s.worker) };
  });
}

/** true since a real save from ChatGPT was seen to arrive (2026-12-28). false holds its switch back again, here and in Setup. */
export const CHATGPT_MAY_SAVE = true;
const chatgptMaySave = () => (dep('chatgptMaySave') !== null ? dep('chatgptMaySave') === true : CHATGPT_MAY_SAVE);

/** May Claude, may ChatGPT record? The server first; what it answers counts, not what was wished. → { ok, recording } | refusal */
export function setRecording({ claude, chatgpt } = {}) {
  return inTurn(async () => {
    if (_running) return refusal('busy');
    if (chatgpt === true && !chatgptMaySave()) return refusal('chatgpt-not-yet');
    const s = readCloudSettings();
    if (!s || !s.on) return refusal('not-set-up');
    const r = await hearServer(s, 'savesRecording', { recording: { ...(claude === undefined ? {} : { claude }), ...(chatgpt === undefined ? {} : { chatgpt }) } });
    keepSavesCount(null, { keepLast: true });
    return r.ok ? { ok: true, recording: r.recording } : r;
  });
}

/**
 * May the server be deleted? → null | the refusal. A SAVE THAT WAITS THERE STANDS NOWHERE ELSE: with the server it is lost for good.
 *   - Recording off before the count: else one that comes in between is deleted uncounted.
 *   - `lose` is null, a whole number (the count he was shown — no yes for more, nor for an unknown state), or `'unknown'` (only when the count could not be known; no yes for a known count).
 *   - Without a count (silent, switching, no key), only `lose === 'unknown'` goes on: a server that never answers again could not be removed. One asleep wakes by itself.
 *   - A computer without the key cannot ask, whatever version its settings name (they may be old): only `'unknown'` goes on.
 *   - Silent: Cloudflare is asked. Else a Remove that got half way, the server gone and its storage not, could never be finished.
 */
async function savesWait(s, token, lose) {
  const off = await inTurn(() => hearServer(s, 'savesRecording', { recording: { claude: false, chatgpt: false } }));
  if (off.code === 'saves-older') return null;   // from before saves were kept
  // An app that still records after "off" could save after the count.
  const r = !off.ok ? off : off.recording.claude || off.recording.chatgpt ? refusal('saves-silent', { waiting: null }) : await savesState({ fresh: true });
  if (r.ok) return r.waiting <= (isWhole(lose) ? lose : 0) ? null : refusal('saves-wait', { waiting: r.waiting, heldBy: r.heldBy });
  if (r.code === 'store-asleep') return r;
  if (lose === 'unknown') return null;
  if (!['saves-silent', 'switching'].includes(r.code)) return r;   // switching: right after an Update a deleted server looks the same
  const there = await cf(token, 'GET', `/accounts/${s.accountId}/workers/scripts/${s.worker}/subdomain`);
  return there.status === 404 || cfCodes(there).includes(10007) ? null : r;
}

/** `git push origin --delete curator-cloud` and the local refs, through Backup's git. → { done, code? } */
async function deleteIndexBranch() {
  const repo = await backupRepo();
  if (!repo) return { done: false, code: 'no-backup' };   // the branch is on Backup's repository: only a computer with Backup can delete it
  if (await backupRunning()) return { done: false, code: 'backup-running' };
  const git = await laneGitOf();
  const b = WORKER_CONTRACT.indexBranch;
  try {
    const r = await git(['push', '--no-verify', 'origin', '--delete', b], { okCodes: [1], timeout: 60000 });
    if (r && r.code === 1 && !/remote ref does not exist|unable to delete '[^']*': remote ref does not exist/i.test(String(r.stderr || ''))) return { done: false, code: 'admin-failed' };
  } catch { return { done: false, code: 'admin-failed' }; }
  // v4.21.0 (WP5, from WP2's report): this computer's own refs of the publisher too, so no old index object is kept from gc.
  for (const ref of [`refs/heads/${b}`, `refs/remotes/origin/${b}`, 'refs/curator-cloud/published', 'refs/curator-cloud/built', 'refs/curator-cloud/remote', 'refs/curator-cloud/proof']) {
    try { await git(['update-ref', '-d', ref], { okCodes: [1] }); } catch { /* a ref that is not there */ }
  }
  return { done: true };
}

// ── The admin channel, for the routes ───────────────────────────────────

async function adminHere(action, json, method) {
  if (_running && !_running.st.free) return refusal('busy');
  const s = readCloudSettings();
  if (!s || !s.on) return refusal('not-set-up');
  const mine = readAdminSecret(s.worker);
  if (!mine) return refusal('no-admin');
  const r = await admin(s, mine.secret, action, json, method);
  // A key just sent, refused by the server that still answers: Cloudflare is switching over, no other computer took it.
  if (r.status === 401 || (r.status === 403 && r.body !== null)) return refusal(mine.fresh && sentJustNow(s) ? 'switching' : 'admin-refused');
  if (!r.ok) return refusal('admin-failed');
  const asked = action === 'status' ? r.body : null;
  const githubRefused = mine.fresh ? (await keyAccepted(s, mine, asked)).refused : !!asked && await tokenRefused(s, mine.secret, asked);
  return { ok: true, body: r.body, githubRefused };
}

/** One question about the kept saves (cloud-backup.js), with this computer's key. → { ok, status, body }; 401 without a key. Never throws. */
export async function askSaves(action, json) {
  const s = readCloudSettings();
  const mine = s && s.on ? readAdminSecret(s.worker) : null;
  return mine ? admin(s, mine.secret, action, json) : { ok: false, status: 401, body: null };
}

/** An IANA time zone ("Europe/Ljubljana", "UTC"), or null. Pure. */
export function cleanTimeZone(z) {
  if (typeof z !== 'string' || z.length > 64 || !/^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(z)) return null;
  try { new Intl.DateTimeFormat('en', { timeZone: z }); return z; } catch { return null; }
}

/**
 * A pairing code from the server. `timeZone` (WP3): the zone its "as of backup HH:MM" is said in, sent with the request.
 * → { ok, code, expiresAt } | refusal
 */
export async function issuePairingCode({ timeZone = null } = {}) {
  const tz = cleanTimeZone(timeZone);
  const r = await adminHere('pairingCode', tz ? { timeZone: tz } : {});
  if (!r.ok) return r;
  const code = String(r.body.code || '');
  if (!/^\d{8}$/.test(code)) return refusal('admin-failed');
  return { ok: true, code, expiresAt: typeof r.body.expiresAt === 'string' ? r.body.expiresAt : null };
}

/** Sign out every app (Claude and ChatGPT, phone and web). → { ok, signedOut } | refusal */
export async function signOutAll() {
  const r = await adminHere('signOutAll', {});
  return r.ok ? { ok: true, signedOut: Number.isSafeInteger(r.body.signedOut) ? r.body.signedOut : null } : r;
}

/**
 * Ask the server how it is (a person opened the row).
 * → { ok, version, switching?, githubRefused?, asOf, lastAskedAt, updateAvailable, signInsClosed, codeActive, apps } | refusal
 * `switching`: the version sent within the hour is not the one that answered: nothing to update, only to wait for.
 * `githubRefused`: it answers, but GitHub refuses the token it reads with, or it has none.
 * `apps`: { claude: { signedInAt, askedAt } | null, chatgpt: … }, or null: an older server cannot say it.
 */
export async function serverStatus() {
  const r = await adminHere('status', null, 'GET');
  if (!r.ok) return r;
  const b = r.body;
  const iso = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? x : null);
  const app = (x) => (x && iso(x.signedInAt) ? { signedInAt: x.signedInAt, askedAt: iso(x.askedAt) } : null);
  const switching = typeof b.version === 'string' && b.version !== WORKER_CONTRACT.version && sentJustNow(readCloudSettings());
  return { ok: true, version: typeof b.version === 'string' ? b.version.slice(0, 40) : null, ...(switching ? { switching: true } : {}), ...(r.githubRefused ? { githubRefused: true } : {}), asOf: iso(b.asOf), lastAskedAt: iso(b.lastAskedAt),
    updateAvailable: typeof b.version === 'string' && !switching && serverIsOlder(b.version),
    // Version 5 and newer say it; an older server does not know the word.
    signInsClosed: !!(b.pairing && b.pairing.signInsClosed === true),
    codeActive: b.pairing && typeof b.pairing.active === 'boolean' ? b.pairing.active : null,
    apps: b.apps && typeof b.apps === 'object' ? { claude: app(b.apps.claude), chatgpt: app(b.apps.chatgpt) } : null };
}

/** GitHub access saved a new Phone & web token: send it to the server (no Cloudflare token needed). → { ok } | refusal */
export async function sendReadToken() {
  const gh = readPhoneToken();
  if (!gh.ok) return refusal(gh.reason === 'unreadable' ? 'read-token-unreadable' : 'no-read-token');
  const r = await adminHere('githubToken', { token: gh.token });
  return r.ok ? { ok: true } : r;
}

/** The row's local answer: no request, no secret. */
export function cloudStatus() {
  dropStaleCfToken();
  const s = readCloudSettings();
  if (!s || !s.on) {
    const left = readRemoveLeft();
    // v4.22.0: a first set-up is not "set up" until its server stands, and its steps are read here all the same.
    return { setUp: false, running: runningJob(), last: _last, tokenLink: CF_TOKEN_LINK, signUpLink: CF_SIGNUP_LINK, permissions: CF_PERMISSIONS.map((p) => p.name),
      // AUDIT421 I2: Remove deleted the server but not the index branch; the row says so and offers to finish.
      ...(left ? { removeLeft: left, removeLeftWords: CF_WORDS['remove-branch-left'][0] } : {}) };
  }
  const mine = readAdminSecret(s.worker);
  return {
    setUp: true, address: s.address, worker: s.worker, domains: s.domains, deployedAt: s.deployedAt, deployedVersion: s.deployedVersion,
    updateAvailable: serverIsOlder(s.deployedVersion), appOlder: appIsOlder(s.deployedVersion), adminHere: !!mine, setUpOn: s.adminOn,
    // Only that one is kept and since when; `updatesOn`: another computer of the person keeps one.
    tokenKept: cfTokenKept(s.worker), updatesOn: s.updatesOn && s.updatesOn !== installId() ? s.updatesOn : null,
    recorded: !!s.recording, chatgptMaySave: chatgptMaySave(),
    tokenLink: CF_TOKEN_LINK, permissions: CF_PERMISSIONS.map((p) => p.name),
    running: runningJob(), last: _last,
  };
}

export const __testing = { addressOf, cfFailure, uploadForm, STEPS };

/**
 * src/routes/cloud.js — v4.21.0 (Phone & web), at /api/cloud.
 *
 *   GET  /status        the row's local answer and, while one runs, its steps. Asks nobody, holds no secret
 *   POST /deploy        { token, keep?, domains: [..], account? }  create the server
 *   POST /update        { token?, keep? }                   send this version; the secrets stay
 *   POST /remove        { token?, lose? }                   delete the server, its storage and the index branch; `lose`: so many waiting saves may go, or 'unknown'
 *     without `token` the Cloudflare token kept on this computer is used; `keep: true` keeps the one sent (v4.24.0)
 *   POST /forget-token  {}   delete the kept Cloudflare token from this computer
 *   POST /check         {}   ask the server how it is (a person opened the row)
 *   POST /pairing-code  { timeZone? }   a pairing code, from the server (admin channel)
 *   POST /sign-out-all  {}   sign out every phone and web app (admin channel)
 *   POST /read-token    {}   send the Phone & web GitHub token saved in GitHub access to the server
 *   GET  /saves         ?fresh=1   how many saves of Claude and ChatGPT wait on the server, and which app may record
 *   PUT  /recording     { claude?, chatgpt? }   may this app record: true or false
 *   PUT  /domains       { domains: [..] }   change the ticked domains; the index is sent at once (v4.21.0)
 *   A set-up's last step sends the index too (`index`), so the server has something to read without a Backup.
 *
 * A TOKEN COMES IN BY A BODY AND NEVER GOES OUT: no answer, log line or error
 * holds it. Every request that does something needs the Origin of the app's own
 * page (Setup's gate); a GET is same-site only. Nothing is saved while a
 * settings file cannot be read (409 config_unreadable), and nothing runs during
 * an update of the app or a write (the write registry).
 */
import express from 'express';
import { gate, sameSiteOnly } from './setup-connect.js';
import { hasActiveWrites, isUpdateInProgress, conflictResponse } from '../brain/write-registry.js';
import { cloudConfigUnreadable, setCloudDomains, readCloudSettings } from '../brain/cloud-config.js';
import { sendAfterPress } from '../brain/cloud-publish.js';
import { fromThisUser } from '../brain/same-user.js';
import { runSyncJob } from '../brain/sync-job.js';
import { backupFacts } from './setup-overview.js';
import { listDomains } from '../brain/files.js';
import { getDomainsDir, hasPhoneToken } from '../brain/config.js';
import { readComputerFiles } from '../brain/computers.js';
import { backupRepo, deploy, update, remove, cloudStatus, serverStatus, issuePairingCode, signOutAll, sendReadToken, refusal, cleanTimeZone, forgetToken, savesState, setRecording } from '../brain/cloud-deploy.js';

const router = express.Router();

const STATUS = {
  bad_request: 400, 'cf-shape': 400, 'no-domains': 400,
  config_unreadable: 409, busy: 409, 'already-set-up': 409, 'not-set-up': 409, 'no-backup': 409, 'no-read-token': 409, 'read-token-unreadable': 409,
  'no-admin': 409, 'app-older': 409, 'backup-running': 409, 'cf-choose-account': 409, 'cf-no-subdomain': 409, 'cf-no-account': 409, 'cf-other-account': 409,
  'cf-none-kept': 409, 'cf-record-moved': 409, 'cf-paste-needed': 403,
  'cf-token-refused': 422, 'cf-token-inactive': 422, 'cf-permission': 422, 'remove-partial': 207,
  'cf-busy': 503, 'cf-down': 502, offline: 502, 'admin-failed': 502, 'admin-refused': 502, 'not-answering': 504, switching: 503,
  'saves-no-key': 409, 'saves-older': 409, 'saves-names': 409, 'saves-wait': 409, 'chatgpt-not-yet': 409, 'saves-silent': 504, 'store-asleep': 503,
  'cf-too-large': 422, 'cf-limit': 422, 'cf-refused': 502, 'no-bundle': 500, failed: 500,
};
const send = (res, out) => {
  if (out && out.ok) return res.json(out);
  const o = out && out.code ? out : refusal('failed');
  return res.status(STATUS[o.code] || 400).json(o);
};
const bad = (res) => res.status(400).json({ ok: false, code: 'bad_request', words: 'That request was not understood, so nothing was changed.', fix: '' });

/** Exactly the named keys; `?` optional. Types are checked by the caller. */
function bodyOf(req, names) {
  const b = req.body === undefined ? {} : req.body;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const all = names.map((n) => n.replace('?', ''));
  if (Object.keys(b).some((k) => !all.includes(k))) return null;
  return names.every((n) => n.endsWith('?') || Object.hasOwn(b, n)) ? b : null;
}
// An unexpected failure is never sent: its text could in principle carry the token.
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch(() => { if (!res.headersSent) send(res, refusal('failed')); });
const noWrites = (what) => (req, res, next) => {
  if (!isUpdateInProgress() && !hasActiveWrites()) return next();
  const { status, body } = conflictResponse(what);
  return res.status(status).json(body);
};
const readable = (_req, res, next) => (cloudConfigUnreadable() ? send(res, refusal('config_unreadable')) : next());
const tokenOf = (b) => (typeof b.token === 'string' ? b.token : null);
/** The optional pair of a body: a token that is text, a `keep` that is a yes or no. */
const tokenOk = (b) => (b.token === undefined || typeof b.token === 'string') && (b.keep === undefined || typeof b.keep === 'boolean');

/** The name of another computer of the person, from its own small file, or null. */
async function computerNamed(id) {
  if (!id) return null;
  try { return ((await readComputerFiles(getDomainsDir())).find((c) => c.id === id) || {}).name || null; } catch { return null; }
}

// v4.21.0 (WP5): what Setup's Phone & web step needs before it starts: Backup on GitHub and backed up once, the read
// token saved (yes/no, never the token), and the domains that may be ticked (never a Shared Brain copy). Files only.
router.get('/status', sameSiteOnly, wrap(async (_req, res) => {
  const bk = await backupFacts();
  // The raw remote, never bk.repoUrl: that is the display form (`github.com/owner/repo`), which no remote parser reads.
  const onGitHub = !!(bk.configured && (await backupRepo()));
  let domains = [];
  try { domains = (await listDomains()).filter((d) => typeof d === 'string' && !d.startsWith('shared-')); } catch { domains = []; }
  const now = cloudStatus();
  res.json({ ok: true, ...now, ...(now.updatesOn ? { updatesOnName: await computerNamed(now.updatesOn) } : {}), before: { backup: bk.configured === true, onGitHub, backedUp: !!bk.lastBackupAt, lastBackupAt: bk.lastBackupAt || null }, readToken: hasPhoneToken(), domainsHere: domains });
}));

router.post('/deploy', gate, readable, noWrites('set up Claude & ChatGPT'), wrap(async (req, res) => {
  const b = bodyOf(req, ['token', 'domains', 'account?', 'keep?']);
  if (!b || tokenOf(b) === null || !tokenOk(b) || !Array.isArray(b.domains) || b.domains.length > 500 || !b.domains.every((d) => typeof d === 'string')
    || (b.account !== undefined && !(typeof b.account === 'string' && /^[a-f0-9]{32}$/.test(b.account)))) return bad(res);
  send(res, await deploy({ cfToken: b.token, keep: b.keep === true, domains: b.domains, accountId: b.account || null, sendIndex: sendIndexNow }));
}));

/**
 * v4.21.0: send the index now, from a press (set-up, Save domains), inside Backup's one-at-a-time gate, when it is behind.
 * v4.22.0: and this computer's settings, alone, so every other computer's backup keeps the phone's copy fresh
 * (cloud-publish.js sendAfterPress). → its answer, or a line when a Backup runs
 * (then the next Back up now sends it). Never throws.
 */
async function sendIndexNow(opts) {
  try { return await runSyncJob('cloud-index', () => sendAfterPress(opts), { record: false }); } catch (err) {
    return err && err.code === 'sync_running' ? { ok: false, code: 'backup-running', line: 'A Backup is running; the index goes with your next Back up now.' } : { ok: false, code: 'build-failed', line: 'Claude & ChatGPT index not updated. Press Back up now to send it.' };
  }
}

router.put('/domains', gate, readable, noWrites('change what Claude & ChatGPT reads'), wrap(async (req, res) => {
  const b = bodyOf(req, ['domains']);
  if (!b || !Array.isArray(b.domains) || b.domains.length > 500 || !b.domains.every((d) => typeof d === 'string')) return bad(res);
  let here = [];
  try { here = (await listDomains()).filter((d) => typeof d === 'string' && !d.startsWith('shared-')); } catch { here = []; }
  const ticked = [...new Set(b.domains)].filter((d) => here.includes(d));
  if (!ticked.length) return send(res, refusal('no-domains'));
  const s = readCloudSettings();
  if (!s || !s.on) return send(res, refusal('not-set-up'));
  setCloudDomains(ticked);
  res.json({ ok: true, domains: ticked, cloudIndex: await sendIndexNow() });
}));

/** The computer that took the waiting saves, by its name too. */
const withHolder = async (out) => (out.heldBy ? { ...out, heldByName: await computerNamed(out.heldBy) } : out);
router.get('/saves', sameSiteOnly, wrap(async (req, res) => send(res, await withHolder(await savesState({ fresh: req.query.fresh === '1' })))));

router.put('/recording', gate, readable, noWrites('change what Claude & ChatGPT may record'), wrap(async (req, res) => {
  const b = bodyOf(req, ['claude?', 'chatgpt?']);
  if (!b || !Object.keys(b).length || !Object.values(b).every((v) => typeof v === 'boolean')) return bad(res);
  const out = await setRecording(b);
  // The other computers and the server's list of projects depend on it.
  if (out.ok) out.cloudIndex = await sendIndexNow({ opened: Object.values(b).includes(true) });
  send(res, out);
}));

router.post('/update', gate, readable, noWrites('update Claude & ChatGPT'), wrap(async (req, res) => {
  const b = bodyOf(req, ['token?', 'keep?']);
  if (!b || !tokenOk(b)) return bad(res);
  const out = await update({ cfToken: tokenOf(b), keep: b.keep === true });
  if (out.ok) out.cloudIndex = await sendIndexNow();
  send(res, out);
}));

router.post('/remove', gate, readable, noWrites('remove Claude & ChatGPT'), wrap(async (req, res) => {
  const b = bodyOf(req, ['token?', 'lose?']);
  if (!b || !tokenOk(b) || (b.lose !== undefined && b.lose !== 'unknown' && !(Number.isSafeInteger(b.lose) && b.lose >= 0))) return bad(res);
  const out = await withHolder(await remove({ cfToken: tokenOf(b), lose: b.lose ?? null, mayUseKept: () => fromThisUser(req) }));
  // Off here: the other computers hear it now, so none of them sends the index again.
  if (out.effects && out.effects.some((e) => e.id === 'local' && e.done)) out.cloudIndex = await sendIndexNow();
  // A partial removal still lists what was done and what is left.
  if (!out.ok && out.code === 'remove-partial') return res.status(207).json(out);
  send(res, out);
}));

// v4.24.0: possible at any time, also while a settings file cannot be read: it only deletes.
router.post('/forget-token', gate, wrap(async (req, res) => (bodyOf(req, []) ? send(res, forgetToken()) : bad(res))));

const empty = (req) => { const b = bodyOf(req, []); return !!b; };
router.post('/check', gate, wrap(async (req, res) => (empty(req) ? send(res, await serverStatus()) : bad(res))));
// v4.21.0 (WP5): the page sends its time zone, so the server says "as of backup HH:MM" in the person's own time.
router.post('/pairing-code', gate, readable, wrap(async (req, res) => {
  const b = bodyOf(req, ['timeZone?']);
  if (!b || (b.timeZone !== undefined && cleanTimeZone(b.timeZone) === null)) return bad(res);
  send(res, await issuePairingCode({ timeZone: b.timeZone || null }));
}));
router.post('/sign-out-all', gate, readable, wrap(async (req, res) => (empty(req) ? send(res, await signOutAll()) : bad(res))));
router.post('/read-token', gate, readable, wrap(async (req, res) => (empty(req) ? send(res, await sendReadToken()) : bad(res))));

export default router;

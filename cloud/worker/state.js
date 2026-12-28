/**
 * What the Worker keeps between calls: its KV namespace (OAUTH_KV, shared with
 * workers-oauth-provider, whose keys never start with "curator:"), and the
 * pairing code in the Durable Object PairingGate (below):
 *
 *   curator:cfg    { epoch, timeZone, token: {iv, data} | absent, tokenSetAt }
 *   curator:asked  { at }   the time of the last question, kept by versions 1 to 4; read, never written (v4.22.0)
 *
 *   curator:saves  '1' while an app may record (v4.25.0). Read only when the kept saves do not answer: to a person who has
 *                  not switched recording on nothing is missing then, and nothing may be said about it
 *
 *   PairingGate    'pair': { salt, hash, issuedAt, expiresAt }
 *                  'pages': { <hash of a sign-in page's handle>: { at, tries } }
 *                  'opens': { day, n }   sign-ins started today, by anyone
 *                  'apps': { askedAt, signedOutAt, claude: { signedInAt, askedAt }, chatgpt: { .. } }
 *
 * WHICH APP, AND WHEN (v4.22.0). Times only: no question, no answer, nothing
 * about the person. The app is told by the address its sign-in was handed to
 * (claude.ai, chatgpt.com), never by a name it gives itself. A sign-in is one
 * write in the object; a question at most one a minute per app and isolate, and
 * NO KV write (it was up to 144 a day of KV's 1,000). "Signed in" means the
 * sign-in was handed over: nobody tells the server when the person removes the
 * connector in the app. "Sign out every app" clears it. An app signed in before
 * this version is found by the address its grant in KV carries.
 *
 * THE PAIRING CODE. Eight digits, issued by the desktop through the admin
 * channel, valid 10 minutes, used once. Only its salted SHA-256 is stored and
 * it is compared in constant time. FIVE WRONG TRIES END THE SIGN-IN PAGE THEY WERE
 * TYPED ON, never the code (v4.22.0): a stranger who knows the address has their
 * own page, so they cannot use up the owner's code. A page counts only when this
 * server made it (open() below), and at most MAX_OPENS_A_DAY are made per code,
 * so a code of 100,000,000 meets at most some 150 guesses. A new code gives every
 * page its five tries back. Nothing is locked (the 15-minute lock went).
 * The tries are counted in one Durable Object that takes one call at
 * a time, so guesses sent at the same moment are counted exactly: five, never
 * more (test-cloud-worker: 500 parallel guesses).
 *
 * SIGN-INS STARTED (v4.22.0). /register and the sign-in page are open to anyone
 * who knows the address, and each costs KV writes; the free plan has 1,000 a day
 * and an app's hourly refresh needs one. So the object counts them, per UTC day
 * (KV's own day), and above MAX_OPENS_A_DAY index.js answers 429 before the
 * sign-in library writes. A new pairing code starts the count again: only the
 * owner can ask for one, so retries never lock the owner out.
 *
 * THE GITHUB TOKEN. The deploy may set it as the Worker secret GITHUB_TOKEN;
 * a replacement sent later through the admin channel is kept here, encrypted
 * with AES-GCM under a key derived from ADMIN_SECRET (so a copy of the KV alone
 * does not reveal it), and wins over the secret. Since v4.25.0 a computer that
 * takes the codes over gets a key of its own (ADMIN_KEY, index.js) and
 * ADMIN_SECRET stays as it was: replaced, it left this token unreadable.
 *
 * SIGN OUT EVERY APP. `epoch` is written into every grant's props when the
 * person signs in; a call whose grant carries an older epoch is refused, and
 * the grants are revoked too.
 */

import { DurableObject } from 'cloudflare:workers';
import { eightDigits, randomHex, sha256Hex, sameSecret } from './util.js';
import { openRecords } from './records.js';

export const PAIR_TTL_MS = 10 * 60 * 1000;
export const MAX_TRIES = 5;
export const MAX_OPENS_A_DAY = 30;
const PAGE_TTL_MS = 15 * 60 * 1000;   // longer than the library keeps a page's request (10 minutes)
const ASKED_EVERY_MS = 60 * 1000;

const K_CFG = 'curator:cfg';
const K_PAIR = 'curator:pair';
const K_ASKED = 'curator:asked';
const K_SAVES = 'curator:saves';

async function getJson(kv, key) {
  const v = await kv.get(key);
  if (v === null || v === undefined) return null;
  try { return JSON.parse(v); } catch { return null; }
}

export async function readConfig(env) {
  const c = await getJson(env.OAUTH_KV, K_CFG);
  return { epoch: 1, timeZone: null, ...(c || {}) };
}
export async function writeConfig(env, cfg) {
  await env.OAUTH_KV.put(K_CFG, JSON.stringify(cfg));
}

// ── the GitHub token, encrypted under ADMIN_SECRET ───────────────────────────

let keyMemo = { secret: null, key: null };
async function tokenKey(adminSecret) {
  if (keyMemo.secret === adminSecret && keyMemo.key) return keyMemo.key;
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(adminSecret), 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('my-curator-cloud'), info: new TextEncoder().encode('github token') },
    raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
  keyMemo = { secret: adminSecret, key };
  return key;
}
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function sealToken(env, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(env.ADMIN_SECRET), new TextEncoder().encode(token)));
  return { iv: b64(iv), data: b64(data) };
}

/** The token to read GitHub with: the one sent through the admin channel, else the deploy's secret. */
export async function githubToken(env, cfg) {
  if (cfg && cfg.token && typeof env.ADMIN_SECRET === 'string') {
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(cfg.token.iv) }, await tokenKey(env.ADMIN_SECRET), unb64(cfg.token.data));
      return { token: new TextDecoder().decode(plain), source: 'admin' };
    } catch { /* an ADMIN_SECRET that an app before v4.25.0 replaced: fall back to the secret */ }
  }
  return typeof env.GITHUB_TOKEN === 'string' && env.GITHUB_TOKEN ? { token: env.GITHUB_TOKEN, source: 'secret' } : { token: null, source: null };
}

// ── the pairing code ─────────────────────────────────────────────────────────
//
// v4.21.0 (AUDIT421 I1): the code lives in ONE Durable Object, PairingGate,
// never in KV. KV has no transaction: guesses sent at the same moment each read
// `tries: 0` before the first write lands, and 499 of 500 parallel guesses were
// all tested. The object takes its calls ONE AT A TIME (its own queue: a call
// waits for the one before it, across every await, also crypto's), so the
// count is exact: at most five wrong guesses per code, anywhere.

/** The record kept in the object's storage under 'pair'. Pure helpers below work on it. */
async function issueRecord(now) {
  const code = eightDigits();
  const salt = randomHex(16);
  return { code, rec: { salt, hash: await sha256Hex(`${salt}:${code}`), issuedAt: now, expiresAt: now + PAIR_TTL_MS } };
}
function stateOf(rec, now) {
  if (!rec || !rec.hash) return { active: false };   // no hash: burnt or locked by an older version
  if (now >= rec.expiresAt) return { active: false, expired: true };
  return { active: true, expiresAt: new Date(rec.expiresAt).toISOString() };
}

const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
const opensToday = (rec, now) => (rec && rec.day === dayOf(now) ? rec.n : 0);

/**
 * The Durable Object (binding PAIRING, class PairingGate; cloud-deploy.js
 * WORKER_CONTRACT.durableObjects). One instance, by name, holds the code.
 */
export class PairingGate extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.queue = Promise.resolve();
  }
  /** Run `fn` after every call before it has finished (one at a time). */
  serial(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }
  issue(now = Date.now()) {
    return this.serial(async () => {
      const { code, rec } = await issueRecord(now);
      await this.ctx.storage.put('pair', rec);
      await this.ctx.storage.delete('opens');
      const pages = await this.pages(now);
      for (const p of Object.values(pages)) p.tries = 0;
      await this.ctx.storage.put('pages', pages);
      return { code, expiresAt: new Date(rec.expiresAt).toISOString() };
    });
  }
  state(now = Date.now()) {
    return this.serial(async () => ({
      ...stateOf(await this.ctx.storage.get('pair'), now),
      signInsClosed: opensToday(await this.ctx.storage.get('opens'), now) >= MAX_OPENS_A_DAY,
    }));
  }
  /** Someone starts a sign-in: true, or false when today's number is used up (then nothing is written). */
  open(now = Date.now()) {
    return this.serial(async () => {
      const n = opensToday(await this.ctx.storage.get('opens'), now);
      if (n >= MAX_OPENS_A_DAY) return false;
      await this.ctx.storage.put('opens', { day: dayOf(now), n: n + 1 });
      return true;
    });
  }
  /** The sign-in pages still open. */
  async pages(now) {
    return Object.fromEntries(Object.entries(await this.ctx.storage.get('pages') || {}).filter(([, p]) => now - p.at < PAGE_TTL_MS));
  }
  /** This server made a sign-in page. */
  page(id, now = Date.now()) {
    return this.serial(async () => {
      await this.ctx.storage.put('pages', { ...(await this.pages(now)), [id]: { at: now, tries: 0 } });
      return true;
    });
  }
  check(typed, id, now = Date.now()) {
    return this.serial(async () => {
      const rec = await this.ctx.storage.get('pair');
      const st = stateOf(rec, now);
      if (!st.active) return { ok: false, reason: st.expired ? 'expired' : 'no-code' };
      const pages = await this.pages(now);
      const page = Object.hasOwn(pages, id) ? pages[id] : null;
      if (!page) return { ok: false, reason: 'no-page' };
      if (page.tries >= MAX_TRIES) return { ok: false, reason: 'burnt' };
      const clean = typeof typed === 'string' ? typed.replace(/[\s-]/g, '') : '';
      const good = /^\d{8}$/.test(clean) && await sameSecret(await sha256Hex(`${rec.salt}:${clean}`), rec.hash);
      if (good) {
        await this.ctx.storage.delete('pair');
        return { ok: true };
      }
      page.tries += 1;
      await this.ctx.storage.put('pages', pages);
      return page.tries >= MAX_TRIES ? { ok: false, reason: 'burnt' } : { ok: false, reason: 'wrong', triesLeft: MAX_TRIES - page.tries };
    });
  }
  drop() {
    return this.serial(async () => { await this.ctx.storage.delete('pair'); return true; });
  }
  /** Note a time: `what` is 'signedInAt' or 'askedAt'; `app` 'claude' | 'chatgpt' | '' (another app: only the last question). */
  note(app, what, now = Date.now()) {
    return this.serial(async () => {
      const at = new Date(now).toISOString();
      const rec = await this.ctx.storage.get('apps') || {};
      if (what === 'askedAt') rec.askedAt = at;
      if (APPS.includes(app)) rec[app] = what === 'signedInAt' ? { signedInAt: at } : { ...rec[app], askedAt: at };
      await this.ctx.storage.put('apps', rec);
      return true;
    });
  }
  apps() { return this.serial(async () => await this.ctx.storage.get('apps') || {}); }
  /** Every app was signed out: only the time of the last question stays. */
  signedOut(now = Date.now()) {
    return this.serial(async () => {
      const { askedAt } = await this.ctx.storage.get('apps') || {};
      await this.ctx.storage.put('apps', { ...(askedAt ? { askedAt } : {}), signedOutAt: new Date(now).toISOString() });
      return true;
    });
  }
  /**
   * The kept saves (records.js). Only the object named `saves` is ever asked for them (askSaves), so the one with the
   * pairing code never gets their tables. No queue and no `async`: nothing in there waits, so no call can come between.
   */
  records(server, what, asked) {
    if (!this.kept) this.kept = openRecords(this.ctx.storage);
    return this.kept(server, what, asked);
  }
}

const gate = (env) => env.PAIRING.get(env.PAIRING.idFromName('pairing'));

export async function issuePairingCode(env, now = Date.now()) { return gate(env).issue(now); }

/** What the sign-in page and the status may say about the code (never the code). */
export async function pairingState(env, now = Date.now()) { return gate(env).state(now); }

/**
 * Check a typed code. Returns { ok: true } once (the code is then used up), or
 * { ok: false, reason: 'no-code' | 'expired' | 'no-page' | 'burnt' | 'wrong', triesLeft? }. `handle`: the page's own.
 */
export async function checkPairingCode(env, typed, handle, now = Date.now()) { return gate(env).check(String(typed), await sha256Hex(`page:${handle}`), now); }
export async function notePage(env, handle) { await gate(env).page(await sha256Hex(`page:${handle}`)); }

/** Count one started sign-in; false: today's number is used up. */
export async function openSignIn(env, now = Date.now()) { return gate(env).open(now); }

/** Forget the code (sign out every app). */
export async function dropPairingCode(env) { await gate(env).drop(); }

// ── what Claude and ChatGPT saved here ───────────────────────────────────────

/** Ask the kept saves. Throws when they do not answer; what it throws is never for a reader. */
export async function askSaves(env, server, what, asked = {}) { return env.PAIRING.get(env.PAIRING.idFromName('saves')).records(server, what, asked); }
/** Does any app record? Kept beside the store, for the time when the store cannot say it. Written only when it changes. */
export async function savesOn(env) { return await env.OAUTH_KV.get(K_SAVES) !== null; }
export async function noteSavesOn(env, on) {
  if (on === await savesOn(env)) return;
  await (on ? env.OAUTH_KV.put(K_SAVES, '1') : env.OAUTH_KV.delete(K_SAVES));
}

// ── which app signed in, and the last question ───────────────────────────────

export const APPS = Object.freeze(['claude', 'chatgpt']);
const APP_HOSTS = { 'claude.ai': 'claude', 'claude.com': 'claude', 'chatgpt.com': 'chatgpt', 'chat.openai.com': 'chatgpt' };
/** The app a sign-in is handed to, by its address: 'claude' | 'chatgpt' | '' (another app). Pure. */
export function appOf(redirectUri) {
  try { const u = new URL(String(redirectUri)); return u.protocol === 'https:' ? APP_HOSTS[u.hostname] || '' : ''; } catch { return ''; }
}

export async function noteSignedIn(env, app) { await gate(env).note(app, 'signedInAt'); askedMemo.delete(app); }
export async function forgetApps(env) { await gate(env).signedOut(); askedMemo.clear(); }

const askedMemo = new Map();
/** Record the time of a question, at most once a minute per app and isolate. No KV write. */
export async function noteAsked(env, app = '', now = Date.now()) {
  if (now - (askedMemo.get(app) || 0) < ASKED_EVERY_MS) return;
  askedMemo.set(app, now);
  await gate(env).note(app, 'askedAt', now);
}
/**
 * → { lastAskedAt, apps: { claude: { signedInAt, askedAt } | null, chatgpt: … } }.
 * `listGrants`: the library's list, read only for an app the object does not know (signed in before version 5).
 */
export async function appsState(env, listGrants) {
  const rec = await gate(env).apps();
  const apps = {};
  for (const a of APPS) apps[a] = rec[a] && rec[a].signedInAt ? { signedInAt: rec[a].signedInAt, askedAt: rec[a].askedAt || null } : null;
  if (APPS.some((a) => !apps[a])) {
    const since = rec.signedOutAt ? Date.parse(rec.signedOutAt) : 0;
    for (const g of (await listGrants()).items) {
      const a = appOf(g.redirectUri);
      const at = Number(g.createdAt) * 1000;
      if (!a || (rec[a] && rec[a].signedInAt) || !(at > since)) continue;
      if (!apps[a] || Date.parse(apps[a].signedInAt) < at) apps[a] = { signedInAt: new Date(at).toISOString(), askedAt: rec[a] ? rec[a].askedAt || null : null };
    }
  }
  const old = rec.askedAt ? null : await getJson(env.OAUTH_KV, K_ASKED);
  return { lastAskedAt: rec.askedAt || (old && typeof old.at === 'string' ? old.at : null), apps };
}
export function __resetAskedMemo() { askedMemo.clear(); }

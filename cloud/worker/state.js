/**
 * What the Worker keeps between calls: its KV namespace (OAUTH_KV, shared with
 * workers-oauth-provider, whose keys never start with "curator:"), and the
 * pairing code in the Durable Object PairingGate (below):
 *
 *   curator:cfg    { epoch, timeZone, token: {iv, data} | absent, tokenSetAt }
 *   curator:asked  { at }   the time of the last question, nothing else
 *
 *   PairingGate    'pair': { salt, hash, issuedAt, expiresAt, tries } (a burnt code keeps only expiresAt and tries)
 *                  'opens': { day, n }   sign-ins started today, by anyone
 *
 * THE PAIRING CODE. Eight digits, issued by the desktop through the admin
 * channel, valid 10 minutes, used once. Only its salted SHA-256 is stored and
 * it is compared in constant time. Five wrong tries burn the code; nothing is
 * locked, because a burnt code can no longer be guessed and only the owner, who
 * holds the admin secret, can make a new one (v4.22.0: the 15-minute lock went).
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
 * does not reveal it), and wins over the secret.
 *
 * SIGN OUT EVERY APP. `epoch` is written into every grant's props when the
 * person signs in; a call whose grant carries an older epoch is refused, and
 * the grants are revoked too.
 */

import { DurableObject } from 'cloudflare:workers';
import { eightDigits, randomHex, sha256Hex, sameSecret } from './util.js';

export const PAIR_TTL_MS = 10 * 60 * 1000;
export const MAX_TRIES = 5;
export const MAX_OPENS_A_DAY = 30;
const ASKED_EVERY_MS = 10 * 60 * 1000;

const K_CFG = 'curator:cfg';
const K_PAIR = 'curator:pair';
const K_ASKED = 'curator:asked';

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
    } catch { /* a changed ADMIN_SECRET: fall back to the secret */ }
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
  return { code, rec: { salt, hash: await sha256Hex(`${salt}:${code}`), issuedAt: now, expiresAt: now + PAIR_TTL_MS, tries: 0 } };
}
function stateOf(rec, now) {
  if (!rec) return { active: false };
  // Burnt: five wrong tries. Said until the code would have ended (a version-4 record has no expiresAt).
  if (!rec.hash) return { active: false, burnt: now < rec.expiresAt };
  if (now >= rec.expiresAt) return { active: false, expired: true };
  return { active: true, expiresAt: new Date(rec.expiresAt).toISOString(), triesLeft: MAX_TRIES - (rec.tries || 0) };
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
  check(typed, now = Date.now()) {
    return this.serial(async () => {
      const rec = await this.ctx.storage.get('pair');
      const st = stateOf(rec, now);
      if (!st.active) return { ok: false, reason: st.burnt ? 'burnt' : st.expired ? 'expired' : 'no-code' };
      const clean = typeof typed === 'string' ? typed.replace(/[\s-]/g, '') : '';
      const good = /^\d{8}$/.test(clean) && await sameSecret(await sha256Hex(`${rec.salt}:${clean}`), rec.hash);
      if (good) {
        await this.ctx.storage.delete('pair');
        return { ok: true };
      }
      const tries = (rec.tries || 0) + 1;
      if (tries >= MAX_TRIES) {
        // Burn the code: without its hash nothing can match it any more.
        await this.ctx.storage.put('pair', { expiresAt: rec.expiresAt, tries });
        return { ok: false, reason: 'burnt' };
      }
      await this.ctx.storage.put('pair', { ...rec, tries });
      return { ok: false, reason: 'wrong', triesLeft: MAX_TRIES - tries };
    });
  }
  drop() {
    return this.serial(async () => { await this.ctx.storage.delete('pair'); return true; });
  }
}

const gate = (env) => env.PAIRING.get(env.PAIRING.idFromName('pairing'));

export async function issuePairingCode(env, now = Date.now()) { return gate(env).issue(now); }

/** What the sign-in page and the status may say about the code (never the code). */
export async function pairingState(env, now = Date.now()) { return gate(env).state(now); }

/**
 * Check a typed code. Returns { ok: true } once (the code is then used up), or
 * { ok: false, reason: 'no-code' | 'expired' | 'burnt' | 'wrong', triesLeft? }.
 */
export async function checkPairingCode(env, typed, now = Date.now()) { return gate(env).check(String(typed), now); }

/** Count one started sign-in; false: today's number is used up. */
export async function openSignIn(env, now = Date.now()) { return gate(env).open(now); }

/** Forget the code (sign out every app). */
export async function dropPairingCode(env) { await gate(env).drop(); }

// ── the last question ────────────────────────────────────────────────────────

let askedMemo = 0;
/** Record the time of a question, at most every 10 minutes per isolate (KV allows 1,000 writes a day). */
export async function noteAsked(env, now = Date.now()) {
  if (now - askedMemo < ASKED_EVERY_MS) return;
  askedMemo = now;
  await env.OAUTH_KV.put(K_ASKED, JSON.stringify({ at: new Date(now).toISOString() }));
}
export async function lastAsked(env) {
  const v = await getJson(env.OAUTH_KV, K_ASKED);
  return v && typeof v.at === 'string' ? v.at : null;
}
export function __resetAskedMemo() { askedMemo = 0; }

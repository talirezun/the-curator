/**
 * What the Worker keeps between calls, all in its one KV namespace (OAUTH_KV,
 * shared with workers-oauth-provider, whose keys never start with "curator:").
 *
 *   curator:cfg    { epoch, timeZone, token: {iv, data} | absent, tokenSetAt }
 *   curator:pair   { salt, hash, issuedAt, expiresAt, tries, lockedUntil }
 *   curator:asked  { at }   the time of the last question, nothing else
 *
 * THE PAIRING CODE. Eight digits, issued by the desktop through the admin
 * channel, valid 10 minutes, used once. Only its salted SHA-256 is stored and
 * it is compared in constant time. Five wrong tries burn the code and lock the
 * sign-in page for 15 minutes; a new code from the desktop (the owner, holding
 * the admin secret) lifts the lock, because the burnt code can no longer be
 * guessed. KV is eventually consistent across Cloudflare locations, so two
 * guesses at the same moment from two continents could both be counted from
 * the same number of tries; the bound is then a few more than five guesses
 * against 100,000,000 codes in a 10-minute window, stated in the report.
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

import { eightDigits, randomHex, sha256Hex, sameSecret } from './util.js';

export const PAIR_TTL_MS = 10 * 60 * 1000;
export const LOCK_MS = 15 * 60 * 1000;
export const MAX_TRIES = 5;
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

export async function issuePairingCode(env, now = Date.now()) {
  const code = eightDigits();
  const salt = randomHex(16);
  const rec = { salt, hash: await sha256Hex(`${salt}:${code}`), issuedAt: now, expiresAt: now + PAIR_TTL_MS, tries: 0, lockedUntil: 0 };
  await env.OAUTH_KV.put(K_PAIR, JSON.stringify(rec));
  return { code, expiresAt: new Date(rec.expiresAt).toISOString() };
}

/** What the sign-in page and the status may say about the code (never the code). */
export async function pairingState(env, now = Date.now()) {
  const rec = await getJson(env.OAUTH_KV, K_PAIR);
  if (!rec) return { active: false, locked: false };
  if (rec.lockedUntil && now < rec.lockedUntil) return { active: false, locked: true, lockedUntil: new Date(rec.lockedUntil).toISOString() };
  if (!rec.hash || now >= rec.expiresAt) return { active: false, locked: false, expired: !!rec.hash };
  return { active: true, locked: false, expiresAt: new Date(rec.expiresAt).toISOString(), triesLeft: MAX_TRIES - (rec.tries || 0) };
}

/**
 * Check a typed code. Returns { ok: true } once (the code is then used up), or
 * { ok: false, reason: 'no-code' | 'expired' | 'locked' | 'wrong', triesLeft? }.
 */
export async function checkPairingCode(env, typed, now = Date.now()) {
  const rec = await getJson(env.OAUTH_KV, K_PAIR);
  if (!rec) return { ok: false, reason: 'no-code' };
  if (rec.lockedUntil && now < rec.lockedUntil) return { ok: false, reason: 'locked' };
  if (!rec.hash) return { ok: false, reason: 'no-code' };
  if (now >= rec.expiresAt) return { ok: false, reason: 'expired' };
  const clean = typeof typed === 'string' ? typed.replace(/[\s-]/g, '') : '';
  const good = /^\d{8}$/.test(clean) && await sameSecret(await sha256Hex(`${rec.salt}:${clean}`), rec.hash);
  if (good) {
    await env.OAUTH_KV.delete(K_PAIR);
    return { ok: true };
  }
  const tries = (rec.tries || 0) + 1;
  if (tries >= MAX_TRIES) {
    // Burn the code and lock: the page refuses every code for 15 minutes.
    await env.OAUTH_KV.put(K_PAIR, JSON.stringify({ lockedUntil: now + LOCK_MS, tries }), { expirationTtl: Math.ceil(LOCK_MS / 1000) + 60 });
    return { ok: false, reason: 'locked' };
  }
  await env.OAUTH_KV.put(K_PAIR, JSON.stringify({ ...rec, tries }));
  return { ok: false, reason: 'wrong', triesLeft: MAX_TRIES - tries };
}

/** Forget the code (sign out every app). */
export async function dropPairingCode(env) { await env.OAUTH_KV.delete(K_PAIR); }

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

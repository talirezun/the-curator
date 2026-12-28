/**
 * /api/needs/snooze — v4.13.0 (N-8, CONTRACT §1.8): "Not now · back in 3 days".
 *
 *   GET    → { ok, now, items:[{ key, until, fingerprint, snoozedAt }] }  (expired pruned on read)
 *   PUT    { key, fingerprint } → { ok, item }
 *   DELETE { key }              → { ok }
 *
 * THIS COMPUTER ONLY: one file in the user-data folder (paths.js
 * getNeedsSnoozePath), never under domains/, never synced. The rule is
 * shared/needs-snooze-rule.js — the SAME module the views use — so the server
 * refuses exactly what a view must never offer: 400 `not-snoozable` for a
 * Backup need (`backup:*`), a Team's brain send (`team:*`), a failure, a
 * refusal, a cost, or any key outside the grammar; 400 `invalid-body`; at most
 * SNOOZE_MAX_ITEMS live entries (409 `too-many`).
 *
 * A snooze hides nothing: the need stays listed as "N snoozed · back ‹day›";
 * it only leaves the ◆ counts. A file that cannot be read reads as no snoozes
 * (every need shows), and is replaced by the next write.
 */
import { Router } from 'express';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getNeedsSnoozePath } from '../brain/paths.js';
import { writeFileAtomic } from '../brain/atomic-write.js';
import { widgetSignal } from '../brain/widget-signal.js';
import { SNOOZE_MS, SNOOZE_MAX_ITEMS, isSnoozable, isFingerprint } from '../public/next/shared/needs-snooze-rule.js';

const router = Router();
const MAX_FILE_BYTES = 256 * 1024;

let clock = () => Date.now();
/** TEST-ONLY: a clock seam (ms), or null to restore. */
export function __setNeedsClockForTest(fn) { clock = typeof fn === 'function' ? fn : () => Date.now(); }

function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  if (!isSnoozable(e.key) || !isFingerprint(e.fingerprint)) return null;
  const until = Date.parse(e.until);
  const at = Date.parse(e.snoozedAt);
  if (!Number.isFinite(until) || !Number.isFinite(at)) return null;
  // A hand-edited "until" far in the future is held to the rule's 3 days.
  const capped = Math.min(until, at + SNOOZE_MS);
  return { key: e.key, until: new Date(capped).toISOString(), fingerprint: e.fingerprint, snoozedAt: new Date(at).toISOString() };
}

/** The live entries (expired ones dropped). Never throws. */
export async function readSnoozes(now = clock()) {
  let data = null;
  try {
    const text = await readFile(getNeedsSnoozePath(), 'utf8');
    if (text.length <= MAX_FILE_BYTES) data = JSON.parse(text);
  } catch { data = null; }
  const list = data && Array.isArray(data.items) ? data.items : [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const e = cleanEntry(raw);
    if (!e || seen.has(e.key) || Date.parse(e.until) <= now) continue;
    seen.add(e.key);
    out.push(e);
  }
  return out.slice(0, SNOOZE_MAX_ITEMS);
}

async function writeSnoozes(items) {
  const file = getNeedsSnoozePath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(file, JSON.stringify({ v: 1, items }, null, 2) + '\n', 'utf8');
}

const bad = (res, code, error, status = 400) => res.status(status).json({ ok: false, code, error });

// v4.18.0 (CONTRACT-v4180 §6): GET /api/needs — the ◆ rows orchestration
// adds to Home's Needs you: one per orchestrated project whose tasks wait on
// the owner (Blocked, or In review with `merge: you`). Read-only.
// v4.19.0: and what a Team project adds (`offer`, `held-back`, `not-sent`,
// `team-stopped`: needs-summary.js teamNeedsRows). Without one, as before.
// `?ask=1`: only how many saves wait on the person's own server, which is asked (cloud-home.js readWaiting): `row`, `waiting: 'unknown'` or `same`.
router.get('/', async (req, res) => {
  try {
    if (req.query.ask === '1') return res.json({ ok: true, ...await (await import('../brain/cloud-home.js')).readWaiting() });
    const { readNeedsRows } = await import('../brain/needs-summary.js');
    res.json({ ok: true, rows: await readNeedsRows() });
    widgetSignal('home');   // the menu-bar widget's dot follows what Home just read
  } catch {
    res.status(500).json({ ok: false, code: 'needs-failed', error: 'The Curator could not read what needs you.' });
  }
});

/** { at } or { plan }: what of Claude & ChatGPT he has seen, on this computer. */
router.put('/seen', async (req, res) => {
  try {
    return Object.keys(req.body || {}).length === 1 && await (await import('../brain/cloud-home.js')).noteSeen(req.body) ? res.json({ ok: true }) : bad(res, 'invalid-body', 'Send { at } or { plan }.');
  } catch { return bad(res, 'seen-failed', 'This could not be noted.', 500); }
});

router.get('/snooze', async (req, res) => {
  const now = clock();
  try {
    res.json({ ok: true, now: new Date(now).toISOString(), items: await readSnoozes(now) });
  } catch {
    res.status(500).json({ ok: false, code: 'snooze-failed', error: 'The snoozed needs could not be read.' });
  }
});

router.put('/snooze', async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad(res, 'invalid-body', 'Send { key, fingerprint }.');
  const extra = Object.keys(body).filter((k) => k !== 'key' && k !== 'fingerprint');
  if (extra.length || typeof body.key !== 'string' || !isFingerprint(body.fingerprint)) return bad(res, 'invalid-body', 'Send { key, fingerprint }.');
  if (!isSnoozable(body.key)) return bad(res, 'not-snoozable', 'This one can’t wait — it needs you now.');
  const now = clock();
  try {
    const items = (await readSnoozes(now)).filter((e) => e.key !== body.key);
    if (items.length >= SNOOZE_MAX_ITEMS) return bad(res, 'too-many', 'Too many needs are snoozed on this computer.', 409);
    const item = { key: body.key, until: new Date(now + SNOOZE_MS).toISOString(), fingerprint: body.fingerprint, snoozedAt: new Date(now).toISOString() };
    items.push(item);
    await writeSnoozes(items);
    res.json({ ok: true, item });
  } catch {
    res.status(500).json({ ok: false, code: 'snooze-failed', error: 'The snooze could not be saved.' });
  }
});

router.delete('/snooze', async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.key !== 'string' || Object.keys(body).some((k) => k !== 'key')) {
    return bad(res, 'invalid-body', 'Send { key }.');
  }
  try {
    const items = await readSnoozes();
    const next = items.filter((e) => e.key !== body.key);
    if (next.length !== items.length) await writeSnoozes(next);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false, code: 'snooze-failed', error: 'The snooze could not be removed.' });
  }
});

export default router;

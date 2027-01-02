/**
 * /api/needs/snooze — v4.13.0 (N-8, CONTRACT §1.8): what this person put away.
 *
 *   GET    → { ok, now, items:[{ key, until, fingerprint, snoozedAt, n? }], oks:[{ key, fingerprint, ok:true, at }] }
 *   PUT    { key, fingerprint, n? }        Not now: until = one day for a serious key, three for another
 *   PUT    { key, fingerprint, ok: true }  OK (v4.26.0): that very happening, for good
 *   DELETE { key }                         back at once
 *
 * THIS COMPUTER ONLY: one file in the user-data folder (paths.js getNeedsSnoozePath), never under domains/, never
 * synced; so both hold after a restart. The rule is shared/needs-snooze-rule.js — the SAME module the views use — so
 * the server refuses exactly what a view must never offer: 400 `not-snoozable` for a key outside the grammar, 400
 * `never-for-good` for an OK on anything but the closed list of things that happened; 400 `invalid-body`; at most
 * SNOOZE_MAX_ITEMS live entries (409 `too-many`); of the OKs the newest OK_MAX_ITEMS are kept.
 *
 * Not now hides nothing: a small line says it, and a serious one stays in the ◆ counts. Nothing starts by it and
 * nothing is spent. A file that cannot be read reads as empty (every need shows), and is replaced by the next write.
 */
import { Router } from 'express';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { gate } from './setup-connect.js';
import { getNeedsSnoozePath } from '../brain/paths.js';
import { writeFileAtomic } from '../brain/atomic-write.js';
import { onBackupWorked } from '../brain/sync-job.js';
import { widgetSignal } from '../brain/widget-signal.js';
import { SNOOZE_MAX_ITEMS, OK_MAX_ITEMS, tooFar, isSnoozable, isOkKey, snoozeMs, isFingerprint } from '../public/next/shared/needs-snooze-rule.js';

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
  // A hand-edited "until" far in the future is held to the rule's one or three days.
  const capped = Math.min(until, at + snoozeMs(e.key));
  return { key: e.key, until: new Date(capped).toISOString(), fingerprint: e.fingerprint, snoozedAt: new Date(at).toISOString(), ...(isCount(e.n) ? { n: e.n } : {}) };
}
const isCount = (n) => Number.isInteger(n) && n >= 0;
function cleanOk(e) {
  const at = e && typeof e === 'object' && e.ok === true && isOkKey(e.key) && isFingerprint(e.fingerprint) ? Date.parse(e.at) : NaN;
  return Number.isFinite(at) ? { key: e.key, fingerprint: e.fingerprint, ok: true, at: new Date(at).toISOString() } : null;
}

async function readFileItems() {
  let data = null;
  try {
    const text = await readFile(getNeedsSnoozePath(), 'utf8');
    if (text.length <= MAX_FILE_BYTES) data = JSON.parse(text);
  } catch { data = null; }
  return data && typeof data === 'object' ? data : {};
}
/** One entry per key: the first of a list. */
function firstPerKey(list, clean) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map(clean).filter((e) => e && !seen.has(e.key) && seen.add(e.key));
}
/** The live entries (expired ones dropped). Never throws. */
export async function readSnoozes(now = clock(), data = null) {
  return firstPerKey((data || await readFileItems()).items, cleanEntry).filter((e) => Date.parse(e.until) > now && !tooFar(e.key, Date.parse(e.until), now)).slice(0, SNOOZE_MAX_ITEMS);
}
async function readBoth(now) {
  const data = await readFileItems();
  return { items: await readSnoozes(now, data), oks: firstPerKey(data.oks, cleanOk).slice(0, OK_MAX_ITEMS) };
}

async function writeBoth({ items, oks }) {
  const file = getNeedsSnoozePath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(file, JSON.stringify({ v: 1, items, oks }, null, 2) + '\n', 'utf8');
}
/** One write at a time: two quick presses must not lose one another. */
let turn = Promise.resolve();
function change(fn) {
  const run = turn.then(async () => { const all = await readBoth(clock()); const next = await fn(all); if (next) await writeBoth({ ...all, ...next }); });
  turn = run.catch(() => {});
  return run;
}

/** A backup worked: what was put off about the backup before it is over (a secret or a folder in it is not). */
const ENDED_BY_A_BACKUP = /^backup:(?:last-run-failed|merge-stopped|never-backed-up|stale-changes|token-refused)$/;
onBackupWorked(() => change(({ items }) => (items.some((e) => ENDED_BY_A_BACKUP.test(e.key)) ? { items: items.filter((e) => !ENDED_BY_A_BACKUP.test(e.key)) } : null)));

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
    const mark = (await import('../brain/live-marks.js')).stateMark();   // before the reading: what comes during it is not promised (routes/computers.js)
    res.json({ ok: true, rows: await readNeedsRows(), mark });
    widgetSignal('home');   // the menu-bar widget's dot follows what Home just read
  } catch {
    res.status(500).json({ ok: false, code: 'needs-failed', error: 'The Curator could not read what needs you.' });
  }
});

/** { at }, { plan } or { copied: key }: what of Claude & ChatGPT he has seen, on this computer. */
router.put('/seen', async (req, res) => {
  try {
    return Object.keys(req.body || {}).length === 1 && await (await import('../brain/cloud-home.js')).noteSeen(req.body) ? res.json({ ok: true }) : bad(res, 'invalid-body', 'Send { at }, { plan } or { copied }.');
  } catch { return bad(res, 'seen-failed', 'This could not be noted.', 500); }
});

const SEG_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const TASK_ID_RE = /^T-\d{3,9}$/;
/** { domain, project, task } or { domain, project, task, asks: true }: note that this person opened a merge pull request or a waiting question on this computer. */
router.put('/opened', gate, async (req, res) => {
  const body = req.body;
  const say = 'Send { domain, project, task } or { domain, project, task, asks: true }.';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad(res, 'invalid-body', say);
  const keys = Object.keys(body);
  const isAsk = Object.prototype.hasOwnProperty.call(body, 'asks');
  const wantKeys = isAsk ? ['domain', 'project', 'task', 'asks'] : ['domain', 'project', 'task'];
  if (keys.length !== wantKeys.length || keys.some((k) => !wantKeys.includes(k))) return bad(res, 'invalid-body', say);
  if (isAsk && body.asks !== true) return bad(res, 'invalid-body', say);
  if (typeof body.domain !== 'string' || !SEG_RE.test(body.domain)
    || typeof body.project !== 'string' || !SEG_RE.test(body.project)
    || typeof body.task !== 'string' || !TASK_ID_RE.test(body.task)) return bad(res, 'invalid-body', say);
  try {
    const ws = await import('../brain/working-state.js');
    if (!ws.isSafeSegment(body.domain) || !ws.isSafeSegment(body.project)) return bad(res, 'invalid-body', say);
    const { signOf, noteOpened } = await import('../brain/pull-opened.js');
    const now = clock();
    if (isAsk) {
      const { questionsNow } = await import('../brain/needs-summary.js');
      const list = await questionsNow(body.domain, body.project, now);
      const hit = list.find((x) => x && x.id === body.task);
      if (!hit) return res.json({ ok: true, noted: false });
      await noteOpened(body.domain, body.project, 'ask:' + hit.id, {
        pr: hit.pr ? String(hit.pr) : '',
        head: hit.q || null,
        review: '',
        clash: false,
        closed: false,
      }, now);
      res.json({ ok: true, noted: true });
      widgetSignal('home', { press: true });
      return;
    }
    const { readPulls, withPulls, pullNumberOf } = await import('../brain/pull-seen.js');
    const kept = readPulls(now);
    const tb = withPulls(await ws.readTaskBoard(body.domain, body.project), body.domain, body.project, kept, now);
    const t = tb && tb.board && Array.isArray(tb.board.tasks) ? tb.board.tasks.find((x) => x && x.id === body.task) : null;
    if (!t || t.needsYou !== 'merge') return res.json({ ok: true, noted: false });
    const entry = kept.get(`${body.domain}/${body.project}`);
    const fact = entry ? entry.pulls.get(pullNumberOf(t.pr, entry.repo)) || null : null;
    const keptHead = fact && typeof fact.head === 'string' ? fact.head : null;
    await noteOpened(body.domain, body.project, t.id, signOf(t, keptHead), now);
    res.json({ ok: true, noted: true });
    widgetSignal('home', { press: true });
  } catch {
    return bad(res, 'opened-failed', 'This could not be noted.', 500);
  }
});

router.get('/snooze', async (req, res) => {
  const now = clock();
  try {
    res.json({ ok: true, now: new Date(now).toISOString(), ...await readBoth(now) });
  } catch {
    res.status(500).json({ ok: false, code: 'snooze-failed', error: 'The snoozed needs could not be read.' });
  }
});

router.put('/snooze', async (req, res) => {
  const body = req.body;
  const say = 'Send { key, fingerprint }.';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad(res, 'invalid-body', say);
  const extra = Object.keys(body).filter((k) => !['key', 'fingerprint', 'n', 'ok'].includes(k));
  if (extra.length || typeof body.key !== 'string' || !isFingerprint(body.fingerprint)
    || (body.n !== undefined && !isCount(body.n)) || (body.ok !== undefined && body.ok !== true)) return bad(res, 'invalid-body', say);
  if (body.ok && !isOkKey(body.key)) return bad(res, 'never-for-good', 'This one cannot be put away for good.');
  if (!body.ok && !isSnoozable(body.key)) return bad(res, 'not-snoozable', 'This one can’t wait — it needs you now.');
  const now = clock();
  const at = new Date(now).toISOString();
  const item = body.ok ? { key: body.key, fingerprint: body.fingerprint, ok: true, at }
    : { key: body.key, until: new Date(now + snoozeMs(body.key)).toISOString(), fingerprint: body.fingerprint, snoozedAt: at, ...(isCount(body.n) ? { n: body.n } : {}) };
  let full = false;
  try {
    await change(({ items, oks }) => {
      if (body.ok) return { oks: [item, ...oks.filter((e) => e.key !== body.key)].slice(0, OK_MAX_ITEMS) };
      const rest = items.filter((e) => e.key !== body.key);
      full = rest.length >= SNOOZE_MAX_ITEMS;
      return full ? null : { items: [...rest, item] };
    });
    if (full) return bad(res, 'too-many', 'Too many needs are snoozed on this computer.', 409);
    res.json({ ok: true, item });
    widgetSignal('home', { press: true });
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
    await change(({ items }) => (items.some((e) => e.key === body.key) ? { items: items.filter((e) => e.key !== body.key) } : null));
    res.json({ ok: true });
    widgetSignal('home', { press: true });
  } catch {
    res.status(500).json({ ok: false, code: 'snooze-failed', error: 'The snooze could not be removed.' });
  }
});

export default router;

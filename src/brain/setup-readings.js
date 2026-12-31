/**
 * src/brain/setup-readings.js — A PROJECT'S LAST-KNOWN SETUP READING (P7-12 /
 * S3, Projects round 3, owner-approved 2026-12-02).
 *
 * The Projects page draws cached data first, then revalidates quietly. In the
 * app's memory that was already so within one session; after a relaunch every
 * project started from "Checking this computer…" while the setup check ran.
 * This keeps the last GOOD reading of each project on THIS computer, so the
 * page can draw it at once — marked "checking…" — and the fresh check then
 * replaces it.
 *
 * IT IS A CACHE, NOT A RECORD:
 *   · one JSON file per project at paths.js getSetupReadingsDir(), outside
 *     `domains/` (Personal Sync's work-tree) — never synced, never in the wiki;
 *   · written only by the setup route after a check it answered, read only by
 *     its `/last` twin; never a write into another tool's files or a project
 *     repository (D6);
 *   · the instruction blocks' word-level difference (`diff`, the owner's own
 *     file text) is NOT kept: only what the page draws before the check
 *     answers (no diff, no evidence). The drawers open on the fresh
 *     reading;
 *   · forgotten when its project is deleted, and pruned at 30 days;
 *   · WRITTEN ONLY WHEN THE RESULT CHANGED (v4.19.0: each is about 26 KB, and every
 *     page load and every needs run wrote all of them again). The check that
 *     found the same result still counts: its TIME is kept in memory at once,
 *     and on disk in a small `<name>.at` beside the reading, at most every
 *     TIME_WRITE_EVERY_MS. So a running app always says the true time; after a
 *     relaunch it can say up to 15 minutes too OLD, never too new. The `.at`
 *     carries the reading's hash and is ignored beside any other reading, and
 *     age (30 days, and the page's own 24 hours) is measured from the newest of
 *     these times, so an unchanged result never expires while it is checked.
 *     When GitHub was last asked (`incomingCheckedAt`) is such a time too: what
 *     the answer WAS is the result, so a new check that found the same is not one;
 *   · written 0600, atomically. Lost or unreadable, the page waits for the
 *     check, as it did before. A reading older than 30 days is not served.
 */

import { createHash } from 'crypto';
import { readFile, mkdir, rm, readdir } from 'fs/promises';
import path from 'path';
import { getSetupReadingsDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { folderGone } from './copy-folders.js';

/** 2 (v4.20.0, F60, F44): a reading kept before could say "another copy" of one folder, or ask for a backup nobody needs; it is not drawn again. */
const FORMAT = 2;
export const SETUP_READING_MAX_AGE_MS = 30 * 86400000;
/** How far behind the truth the time on DISK may be while the result stays the same. */
export const TIME_WRITE_EVERY_MS = 15 * 60000;
const PRUNE_EVERY_MS = 60 * 60000;
let _prunedAt = -Infinity;
/** file → { hash, keptAt, checkedAt }: the newest check of THIS process that found the result on disk. */
const _times = new Map();
/** TEST-ONLY: what a relaunch does. */
export function __forgetSetupTimesForTest() { _times.clear(); _prunedAt = -Infinity; }

function fileFor(domain, project) {
  const name = createHash('sha256').update(String(domain) + '\n' + String(project)).digest('hex').slice(0, 32);
  return path.join(getSetupReadingsDir(), name + '.json');
}

/**
 * The reading without the owner's file text (audit m4): every `diff`, every
 * `evidence` (its lines quote the file: "added “…”", "changed “a” to “b”"),
 * and a to-fix item's `missing` words, at any depth. What is kept is the
 * states, the names and the paths the page draws before the check answers.
 */
export const DROPPED_KEYS = Object.freeze(['diff', 'evidence']);
export function contentFree(payload) {
  return JSON.parse(JSON.stringify(payload, (k, v) => (DROPPED_KEYS.includes(k) || (k === 'missing' && Array.isArray(v) && v.every((x) => typeof x === 'string')) ? undefined : v)));
}

const timeFile = (file) => file.replace(/\.json$/, '.at');
/** When GitHub was asked: the same time in every `sync` of a reading. Asked or never asked stays part of the result. */
const GITHUB_TIME = 'incomingCheckedAt';
/** The result without the two times that differ between two checks that found the same thing. */
function hashOf(reading) {
  const { checkedAt: _drop, ...rest } = reading;
  return createHash('sha256').update(JSON.stringify(rest, (k, v) => (k === GITHUB_TIME && typeof v === 'string' ? 'asked' : v))).digest('hex');
}
/** `reading` with the times of the newest check that found the same result. */
function withTimes(reading, t) {
  const r = typeof t.githubAt === 'string'
    ? JSON.parse(JSON.stringify(reading, (k, v) => (k === GITHUB_TIME && typeof v === 'string' ? t.githubAt : v))) : reading;
  return typeof t.checkedAt === 'string' ? { ...r, checkedAt: t.checkedAt } : r;
}
const later = (a, b) => (b && Number.isFinite(Date.parse(b.keptAt)) && !(Date.parse(b.keptAt) <= Date.parse(a.keptAt)) ? b : a);
/** The reading in `file` with its newest time, or null. `diskAt` is the newest time on disk. */
async function readKept(file) {
  const f = JSON.parse(await readFile(file, 'utf8'));
  if (!f || typeof f !== 'object' || !f.reading || typeof f.reading !== 'object') return null;
  const hash = hashOf(f.reading);
  let t = { keptAt: f.keptAt, checkedAt: f.reading.checkedAt };
  try {
    const at = JSON.parse(await readFile(timeFile(file), 'utf8'));
    if (at && at.hash === hash) t = later(t, at);
  } catch { /* none, or unreadable: the reading's own time stands */ }
  const diskAt = t.keptAt;
  const mem = _times.get(file);
  if (mem && mem.hash === hash) t = later(t, mem);
  return { body: f, hash, keptAt: t.keptAt, diskAt, reading: withTimes(f.reading, t) };
}
async function remove(file) {
  _times.delete(file);
  await rm(timeFile(file), { force: true }).catch(() => {});
  await rm(file, { force: true });
}

/** Forget a project's kept reading (its project was deleted). Never throws. */
export async function forgetSetupReading(domain, project) {
  try { await remove(fileFor(domain, project)); return true; } catch { return false; }
}

/** Remove kept readings older than the limit (called when one is kept). Never throws. */
export async function pruneSetupReadings(now = Date.now()) {
  let names = [];
  try { names = await readdir(getSetupReadingsDir()); } catch { return 0; }
  let n = 0;
  for (const name of names) {
    if (!/^[0-9a-f]{32}\.json$/.test(name)) continue;
    const f = path.join(getSetupReadingsDir(), name);
    try {
      const kept = await readKept(f);
      const at = kept ? Date.parse(kept.keptAt) : NaN;
      if (!Number.isFinite(at) || now - at > SETUP_READING_MAX_AGE_MS) { await remove(f); n++; }
    } catch { try { await remove(f); n++; } catch { /* leave it */ } }
  }
  return n;
}

/** Keep a reading (best effort: a failure here never fails the check). */
export async function keepSetupReading(domain, project, payload, now = Date.now()) {
  if (!payload || payload.ok !== true) return false;
  try {
    const file = fileFor(domain, project);
    const reading = contentFree(payload);
    const hash = hashOf(reading);
    const keptAt = new Date(now).toISOString();
    const githubAt = reading.sync && reading.sync[GITHUB_TIME];
    const time = { hash, keptAt, checkedAt: reading.checkedAt, ...(typeof githubAt === 'string' ? { githubAt } : {}) };
    // Compared with what is on DISK, never with what this process last wrote: another copy of the
    // app, or a person, may have changed or removed it.
    let kept = null;
    try { kept = await readKept(file); } catch { kept = null; }
    const b = kept && kept.body;
    const behind = b ? now - Date.parse(kept.diskAt) : NaN;
    // (behind < 0: the clock was set back. Written whole, so a time in the future never stands.)
    if (b && kept.hash === hash && b.format === FORMAT && b.domain === domain && b.project === project && behind >= 0) {
      _times.set(file, time);
      if (behind >= TIME_WRITE_EVERY_MS) {
        await writeFileAtomic(timeFile(file), JSON.stringify(time) + '\n', { encoding: 'utf8', mode: 0o600 });
      }
    } else {
      await mkdir(getSetupReadingsDir(), { recursive: true, mode: 0o700 });
      const body = { format: FORMAT, domain, project, keptAt, reading };
      await rm(timeFile(file), { force: true });
      await writeFileAtomic(file, JSON.stringify(body) + '\n', { encoding: 'utf8', mode: 0o600 });
      _times.set(file, time);
    }
    if (now - _prunedAt >= PRUNE_EVERY_MS) { _prunedAt = now; pruneSetupReadings(now).catch(() => {}); }
    return true;
  } catch { return false; }
}

/** The last kept reading, or null (none, unreadable, another pair's, too old). */
export async function lastSetupReading(domain, project, now = Date.now()) {
  try {
    const k = await readKept(fileFor(domain, project));
    const f = k && k.body;
    if (!f || f.format !== FORMAT || f.domain !== domain || f.project !== project || f.reading.ok !== true) return null;
    const at = Date.parse(k.keptAt);
    if (!Number.isFinite(at) || now - at > SETUP_READING_MAX_AGE_MS) return null;
    let reading = k.reading;
    if (reading.repo && typeof reading.repo.path === 'string' && reading.repo.path && folderGone(reading.repo.path)) {
      reading = { ...reading, repo: { ...reading.repo, exists: false }, otherCopies: [] };
    } else if (Array.isArray(reading.otherCopies) && reading.otherCopies.length) {
      const copies = reading.otherCopies.filter((c) => !(c && typeof c.path === 'string' && c.path && folderGone(c.path)));
      if (copies.length !== reading.otherCopies.length) reading = { ...reading, otherCopies: copies };
    }
    return { keptAt: k.keptAt, reading };
  } catch { return null; }
}

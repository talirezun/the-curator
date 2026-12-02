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
 *     answers. The drawers open on the fresh reading;
 *   · written 0600, atomically. Lost or unreadable, the page waits for the
 *     check, as it did before. A reading older than 30 days is not served.
 */

import { createHash } from 'crypto';
import { readFile, mkdir } from 'fs/promises';
import path from 'path';
import { getSetupReadingsDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';

const FORMAT = 1;
export const SETUP_READING_MAX_AGE_MS = 30 * 86400000;

function fileFor(domain, project) {
  const name = createHash('sha256').update(String(domain) + '\n' + String(project)).digest('hex').slice(0, 32);
  return path.join(getSetupReadingsDir(), name + '.json');
}

/** The reading without the owner's file text (every `diff`, at any depth). */
export function contentFree(payload) {
  return JSON.parse(JSON.stringify(payload, (k, v) => (k === 'diff' || k === 'missing' && Array.isArray(v) && v.every((x) => typeof x === 'string') ? undefined : v)));
}

/** Keep a reading (best effort: a failure here never fails the check). */
export async function keepSetupReading(domain, project, payload) {
  if (!payload || payload.ok !== true) return false;
  try {
    await mkdir(getSetupReadingsDir(), { recursive: true, mode: 0o700 });
    const body = { format: FORMAT, domain, project, keptAt: new Date().toISOString(), reading: contentFree(payload) };
    await writeFileAtomic(fileFor(domain, project), JSON.stringify(body) + '\n', { encoding: 'utf8', mode: 0o600 });
    return true;
  } catch { return false; }
}

/** The last kept reading, or null (none, unreadable, another pair's, too old). */
export async function lastSetupReading(domain, project, now = Date.now()) {
  let raw;
  try { raw = await readFile(fileFor(domain, project), 'utf8'); } catch { return null; }
  try {
    const f = JSON.parse(raw);
    if (!f || f.format !== FORMAT || f.domain !== domain || f.project !== project || !f.reading || f.reading.ok !== true) return null;
    const at = Date.parse(f.keptAt);
    if (!Number.isFinite(at) || now - at > SETUP_READING_MAX_AGE_MS) return null;
    return { keptAt: f.keptAt, reading: f.reading };
  } catch { return null; }
}

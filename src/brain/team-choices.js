/**
 * src/brain/team-choices.js — v4.17.1 (owner: "Leave it as it is" settles it
 * for good).
 *
 * A project shared with a team (its repository's owner is not the person's
 * Backup owner) is LEFT by default and asked once on Setup's card. The answer
 * "Leave it as it is" settles that project ON THIS COMPUTER: it was kept in the
 * browser's localStorage only, so a fresh browser profile (or the desktop app
 * after a reinstall) asked again. Now it is kept HERE:
 *
 *   · per computer, in the app's user-data folder (paths.js
 *     getTeamChoicesPath), OUTSIDE domains/ and never synced — a choice about
 *     a project's files on this computer, like a snooze;
 *   · ONE writer (this module), written atomically (writeFileAtomic: temp +
 *     rename), and only ADDED to: a key once settled stays settled;
 *   · CLOSED shape: {v: 1, left: ["domain/project", …]}; a key is a domain and
 *     a project slug (the same shape the instructions route accepts), at most
 *     MAX_KEYS; anything else on disk reads as absent, never trusted;
 *   · the browser's old localStorage list is sent once on first read
 *     (views/setup/wire.js) and merged here — the migration.
 *
 * Never throws from a read; never writes to stdout.
 */
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getTeamChoicesPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';

export const MAX_KEYS = 500;
const KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}$/i;

/** Is `k` a "domain/project" key this store accepts? Pure. */
export function isTeamKey(k) { return typeof k === 'string' && KEY_RE.test(k); }

/** The settled keys on this computer (sorted). A missing or damaged file → []. */
export function readTeamLeft() {
  try {
    const j = JSON.parse(readFileSync(getTeamChoicesPath(), 'utf8'));
    if (!j || j.v !== 1 || !Array.isArray(j.left)) return [];
    return [...new Set(j.left.filter(isTeamKey))].sort().slice(0, MAX_KEYS);
  } catch { return []; }
}

let _chain = Promise.resolve();
/**
 * Add `keys` (settled with "Leave it as it is"). Unusable keys are refused and
 * named; nothing is ever removed. Serialised in this process (one writer).
 * → {left, refused}
 */
export function addTeamLeft(keys) {
  const run = async () => {
    const asked = Array.isArray(keys) ? keys : [];
    const refused = asked.filter((k) => !isTeamKey(k)).map((k) => String(k).slice(0, 80));
    const before = readTeamLeft();
    const next = [...new Set([...before, ...asked.filter(isTeamKey)])].sort();
    if (next.length > MAX_KEYS) return { left: before, refused: refused.concat(['too_many']) };
    if (next.length !== before.length) {
      const file = getTeamChoicesPath();
      await mkdir(path.dirname(file), { recursive: true });
      await writeFileAtomic(file, JSON.stringify({ v: 1, left: next }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    }
    return { left: next, refused };
  };
  const p = _chain.then(run, run);
  _chain = p.catch(() => {});
  return p;
}

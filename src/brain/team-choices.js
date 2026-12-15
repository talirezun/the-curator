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
 *   · CLOSED shape: {v: 1, left: ["domain/project", …], apart?: [the same]}; a key is a domain and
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

function readChoices() {
  try {
    const j = JSON.parse(readFileSync(getTeamChoicesPath(), 'utf8'));
    const list = (v) => (j && j.v === 1 && Array.isArray(v) ? [...new Set(v.filter(isTeamKey))].sort().slice(0, MAX_KEYS) : []);
    return { left: list(j && j.left), apart: list(j && j.apart) };
  } catch { return { left: [], apart: [] }; }
}
async function writeChoices(c) {
  const file = getTeamChoicesPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(file, JSON.stringify({ v: 1, left: c.left, ...(c.apart.length ? { apart: c.apart } : {}) }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}
/** The settled keys on this computer (sorted). A missing or damaged file → []. */
export function readTeamLeft() { return readChoices().left; }
/** v4.19.0: the Team projects this computer does not take part in ("Not on this computer"), by the same kind of key. */
export function readTeamApart() { return readChoices().apart; }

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
    const choices = readChoices();
    const before = choices.left;
    const next = [...new Set([...before, ...asked.filter(isTeamKey)])].sort();
    if (next.length > MAX_KEYS) return { left: before, refused: refused.concat(['too_many']) };
    if (next.length !== before.length) await writeChoices({ ...choices, left: next });
    return { left: next, refused };
  };
  const p = _chain.then(run, run);
  _chain = p.catch(() => {});
  return p;
}
/** Set or take back "Not on this computer" for one Team project; a GitHub token added here takes it back. → true when it stands as asked. */
export function setTeamApart(key, on) {
  const run = async () => {
    if (!isTeamKey(key)) return false;
    const choices = readChoices();
    if (choices.apart.includes(key) === !!on) return true;
    const next = on ? [...choices.apart, key].sort() : choices.apart.filter((k) => k !== key);
    if (next.length > MAX_KEYS) return false;
    await writeChoices({ ...choices, apart: next });
    return true;
  };
  const p = _chain.then(run, run);
  _chain = p.catch(() => {});
  return p;
}

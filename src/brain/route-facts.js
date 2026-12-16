/**
 * src/brain/route-facts.js — v4.17.0 (package B, contract §3.6).
 *
 * READ-ONLY facts for the route marks (Item.route / DetailRow.route) and the
 * "How it travels" view (GET /api/setup/connect/travel). Facts only: the
 * words a row shows come from shared/route.js routeOf(); the travel view's
 * few sentences are composed here once.
 *
 *   · `moved` comes ONLY from a real event (the last finished Backup run in
 *     this process); no event → null → no motion.
 *   · The fast lane (v4.18.0): `laneFact({at, from})` is the fact for a
 *     handoff read from another computer's lane copy — working-state.js
 *     readWorkingState's `current.via === 'lane'` and `current.lane`
 *     ({from, sentAt, checkedAt}) carry its inputs.
 *   · No network, no write. The app answering IS "live".
 */
import { fmtAge, fmtCount } from '../public/next/shared/format.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';

export const CARRIES = Object.freeze({
  curator: Object.freeze(['brief', 'foundations', 'pages', 'handoffs']),
  git: Object.freeze(['CLAUDE.md', 'AGENTS.md', '.curator-project']),
  here: Object.freeze(['connection', 'skills', 'folder', 'API key']),
});

/** Another computer counts as "closed for a while" after this long without a backup. */
export const QUIET_MS = 24 * 60 * 60 * 1000;

const str = (v) => (typeof v === 'string' && v ? v : '');
const W = (simple, pro) => ({ simple, pro: pro === undefined ? simple : pro });
const isoOrNull = (v) => (str(v) && Number.isFinite(Date.parse(v)) ? v : null);

/** A thing that travels by Backup (a domain, the backup itself). */
export function backupFact({ configured, lastBackupAt = null, from = null } = {}) {
  if (!configured) return { route: 'here', via: null, at: null, from: null, state: 'ok', detail: {} };
  return { route: 'curator', via: 'backup', at: isoOrNull(lastBackupAt), from: str(from) || null, state: 'ok', detail: {} };
}

/** A save kept by The Curator on this computer (a handoff, the brief). */
export function localFact(at) {
  return { route: 'curator', via: 'local', at: isoOrNull(at), from: null, state: 'ok', detail: {} };
}

/**
 * v4.18.0: a handoff kept in step by the fast lane — `from` is the sending
 * computer's NAME (resolve the machine id to a name first), `at` its send time.
 */
export function laneFact({ at = null, from = null } = {}) {
  return { route: 'curator', via: 'lane', at: isoOrNull(at), from: str(from) || null, state: 'ok', detail: {} };
}

/** Something that never leaves this computer (a connection, skills, the folder, the API key). */
export function hereFact(at = null, file = null) {
  return { route: 'here', via: null, at: isoOrNull(at), from: null, state: 'ok', detail: str(file) ? { file } : {} };
}

/**
 * The last finished Backup run of this process → `moved` ({at, what}) or
 * null. Only a run that really moved files counts. Pure.
 *   last  sync-job.js getSyncJob().last
 */
export function movedFromJob(last) {
  if (!last || last.state !== 'done' || !isoOrNull(last.finishedAt)) return null;
  const r = last.result && typeof last.result === 'object' ? last.result : {};
  // A pull: {pulled, filesChanged}; a push: {pushed, filesChanged}; a
  // two-way backup: {pullResult, pushResult} (sync.js).
  const pl = r.pullResult && typeof r.pullResult === 'object' ? r.pullResult : (r.pulled ? r : null);
  const ps = r.pushResult && typeof r.pushResult === 'object' ? r.pushResult : (r.pushed ? r : null);
  const inN = pl && pl.pulled && Number.isInteger(pl.filesChanged) ? pl.filesChanged : 0;
  const outN = ps && ps.pushed && Number.isInteger(ps.filesChanged) ? ps.filesChanged : 0;
  if (inN > 0) {
    const w = fmtCount(inN) + (inN === 1 ? ' file came in from GitHub' : ' files came in from GitHub');
    return { at: last.finishedAt, what: W(w) };
  }
  if (outN > 0) {
    const w = fmtCount(outN) + (outN === 1 ? ' file went to GitHub' : ' files went to GitHub');
    return { at: last.finishedAt, what: W(w) };
  }
  return null;
}

/**
 * The travel payload (contract §3.6). Pure.
 *   hereName   this computer's name
 *   backup     { configured, lastBackupAt, tokenRefused, computers: [{name, here, lastBackupAt}] }
 *   moved      movedFromJob(...) or null
 *   git        null (no project, or no folder here) or { state: RouteFact.state } for the project
 *   lane       v4.19.0 (F12): null, or { connection } — arrivals().connection while the fast lane is ON.
 *              The Curator's lane is then TWO: what is kept in step, and what Backup carries,
 *              each with its own time. `null` (off): one lane, as before.
 *   now        ms
 */
export function travelPayload({ hereName = '', backup = {}, moved = null, git = null, lane = null, now = Date.now() } = {}) {
  const b = backup && typeof backup === 'object' ? backup : {};
  const configured = b.configured === true;
  const others = (Array.isArray(b.computers) ? b.computers : []).filter((c) => c && !c.here && isoOrNull(c.lastBackupAt))
    .map((c) => ({ name: str(c.name) || UNNAMED_COMPUTER, asOf: c.lastBackupAt, via: 'backup' }));
  const broken = configured && b.tokenRefused === true;
  const curator = {
    route: 'curator', through: 'GitHub', carries: [...CARRIES.curator],
    state: !configured ? 'off' : broken ? 'broken' : 'ok',
    moved: configured && !broken ? moved || null : null,
  };
  if (broken) {
    curator.fix = { section: 'backup', item: 'backup', flow: 'backup-token', step: 1, args: {} };
    curator.words = W('GitHub token refused · Fix in Setup', 'GitHub refused the saved GitHub token for Backup · Fix in Setup');
  }
  if (!configured) curator.words = W('Backup is not connected · nothing travels between computers yet');
  const conn = configured && lane && lane.connection && lane.connection.state !== 'off' ? lane.connection : null;
  const lastAge = configured && isoOrNull(b.lastBackupAt) ? fmtAge(b.lastBackupAt, now) : null;
  const inStep = conn ? {
    route: 'curator', id: 'lane', title: W('Kept in step'), through: 'GitHub', carries: ['handoffs', 'Tasks'],
    state: conn.state === 'stopped' ? 'broken' : 'ok', connection: conn.state, moved: null, words: W(conn.words),
    ...(conn.state === 'stopped' ? { fix: { section: 'backup', item: 'backup', flow: 'lane', step: 1, args: {} } } : {}),
  } : null;
  if (conn) {
    Object.assign(curator, { id: 'backup', title: W('Backup'), carries: CARRIES.curator.filter((x) => x !== 'handoffs') });
    if (!curator.words) curator.words = W(lastAge ? 'last backup ' + lastAge : 'not backed up yet');
  }
  const gitState = git && typeof git.state === 'string' ? git.state : 'ok';
  const lanes = [
    ...(inStep ? [inStep] : []),
    curator,
    { route: 'git', through: 'git pull', carries: [...CARRIES.git], state: gitState, moved: null },
    { route: 'here', carries: [...CARRIES.here], state: 'ok', moved: null },
  ];
  // The header never speaks for Backup alone while the fast lane is on (F12): it says the connection's own words.
  const header = !configured
    ? W('not between computers yet', 'Backup is not connected · each computer keeps its own')
    : conn ? W(conn.words)
    : W('by Backup only', 'by Backup only' + (lastAge ? ' · last backup ' + lastAge : ' · not backed up yet'));
  // Honest liveness: the app carries changes only while it is open; a computer
  // quiet for more than a day is named with its last backup.
  const quiet = others.filter((o) => now - Date.parse(o.asOf) > QUIET_MS)
    .map((o) => o.name + ' was last seen ' + (fmtAge(o.asOf, now) || 'a while ago') + '.');
  const note = ['The Curator carries changes while it is open.', ...quiet].join(' ');
  return {
    ok: true,
    here: { name: str(hereName) || 'This computer', live: true },
    others,
    lanes,
    header,
    appClosedNote: W(note),
    lane: null,   // RESERVED for the fast lane; always null in v4.17.0
  };
}

/**
 * src/brain/live-marks.js — v4.24.0. Did anything change on THIS computer since the last look?
 *
 * Pro's live pictures ask every 5 s while they are on screen (public/next/shared/live-marks.js), so an agent that
 * asks or saves, a task that changes and a backup that runs are seen within seconds. An answer is three words, to be
 * compared and never read:
 *   asks    the usage log's size and time (one stat for each log this app reads): an agent called the MCP
 *   writes  the write epoch (git-limit.js): a change in the knowledge folder, a press in the app, a sync job.
 *           Where the folder cannot be watched (Linux) an agent's save is seen by its call, so `asks` is part of it
 *   job     a backup or the phone's copy started or ended
 * and which part of the first two is NEWS to a picture (the rest may wait half a minute, live-marks.js on the page):
 *   who     another set of agents is in use: one began, went to another project, or has been quiet for ten minutes
 *   state   something in a domain's `state/` changed (a handoff, a task, a brief), or an agent called a save
 * `stateAgo` (v4.27.0) is no word to compare: how many ms ago `state` last changed, or null. A page that only just opened
 * has no earlier word; by this it knows whether a report came while it was reading.
 * At rest NO file is opened; when a usage log grew, only what is new in it is read (at most 64 KB, once per look). No
 * process is started, nothing is written here. Whoever asks makes the existing readings itself.
 */
import { statSync, openSync, readSync, closeSync } from 'fs';
import { createHash } from 'crypto';
import { candidateUsageLogPaths } from './mcp-usage.js';
import { IN_USE_NOW_MS } from './in-use.js';
import { writeEpoch, stateEpoch, stateChangedAt } from './git-limit.js';
import { watchKnowledgeFolder } from './sync.js';
import { syncJobMark, getSyncJob } from './sync-job.js';

const stat = (p) => { try { const s = statSync(p); return `${s.size}.${Math.round(s.mtimeMs)}`; } catch { return '-'; } };

const SENDS = new Set(['sync', 'push']);
export function asksMark() { try { return candidateUsageLogPaths().map(stat).join('|'); } catch { return '-'; } }

/** At most this much of a log is read in one look; more than that at once is an old log seen for the first time, or a burst. */
export const TAIL_BYTES = 64 * 1024;
const logs = new Map();   // path → { mark, at } : read up to this byte
const lastAsk = new Map();   // session + project → ms of its last call
let saves = 0; let savedAt = null;   // how many saves were called since the app started, and when the newest was
function readNew(p) {
  let st; try { st = statSync(p); } catch { return; }
  const mark = `${st.size}.${st.mtimeMs}`; const had = logs.get(p);
  if (had && had.mark === mark) return;
  // Smaller than before: the log was rotated, and this is a new one.
  const from = Math.max(had && had.at <= st.size ? had.at : 0, st.size - TAIL_BYTES);
  const buf = Buffer.alloc(st.size - from); let n = 0; let fd = null;
  try { fd = openSync(p, 'r'); n = readSync(fd, buf, 0, buf.length, from); } catch { return; } finally { if (fd !== null) closeSync(fd); }
  const end = buf.lastIndexOf(10, n - 1) + 1;   // half a line is read again with its rest
  logs.set(p, { mark, at: from + end });
  for (const line of buf.toString('utf8', 0, end).split('\n')) {
    let x; try { x = JSON.parse(line); } catch { continue; }
    if (!x || typeof x.tool !== 'string' || x.via === 'self-test') continue;
    const at = Date.parse(x.ts); if (!Number.isFinite(at)) continue;
    const key = x.sid + (x.project ? '|' + x.domain + '/' + x.project : '');   // going through the domains is no news
    lastAsk.set(key, Math.max(at, lastAsk.get(key) || 0));
    if (x.tool.startsWith('save_')) { if (had) saves++; savedAt = Math.max(at, savedAt || 0); }
  }
}
/** The two words of news. `now` for the suite. */
function newsMarks(now) {
  try { for (const p of candidateUsageLogPaths()) readNew(p); } catch { /* unread: `asks` still says that something was asked */ }
  for (const [k, at] of lastAsk) if (now - at > IN_USE_NOW_MS) lastAsk.delete(k);
  return { who: createHash('sha1').update([...lastAsk.keys()].sort().join('\n')).digest('hex').slice(0, 12), state: `${stateEpoch()}.${saves}` };
}

/** `running`: the backup that goes now, as GET /api/sync/job gives it, or null. `sentAt`: when the last backup a
 *  person started had sent what it had (it may have come and gone between two looks), or null. Never throws. */
export function liveMarks({ watched = watchKnowledgeFolder, now = Date.now() } = {}) {
  const asks = asksMark();
  let seen = false; try { seen = watched() === true; } catch { seen = false; }
  const { running, last } = getSyncJob();
  const news = newsMarks(now); const changedAt = Math.max(stateChangedAt() || 0, savedAt || 0);
  return { asks, writes: String(writeEpoch()) + (seen ? '' : '+' + asks), job: syncJobMark(), ...news, stateAgo: changedAt ? Math.max(0, now - changedAt) : null, running, sentAt: last && last.state === 'done' && SENDS.has(last.kind) ? last.finishedAt : null };
}

/** The word of `state` alone, for an answer to say which handoffs and reports it knows: taken BEFORE its reading begins. Never throws. */
export const stateMark = () => newsMarks(Date.now()).state;

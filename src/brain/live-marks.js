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
 * NO file is opened, no process is started, nothing is kept or written here. Whoever asks makes the existing
 * readings itself, and only when a word is another one than before.
 */
import { statSync } from 'fs';
import { candidateUsageLogPaths } from './mcp-usage.js';
import { writeEpoch } from './git-limit.js';
import { watchKnowledgeFolder } from './sync.js';
import { syncJobMark, getSyncJob } from './sync-job.js';

const stat = (p) => { try { const s = statSync(p); return `${s.size}.${Math.round(s.mtimeMs)}`; } catch { return '-'; } };

const SENDS = new Set(['sync', 'push']);
export function asksMark() { try { return candidateUsageLogPaths().map(stat).join('|'); } catch { return '-'; } }

/** `running`: the backup that goes now, as GET /api/sync/job gives it, or null. `sentAt`: when the last backup a
 *  person started had sent what it had (it may have come and gone between two looks), or null. Never throws. */
export function liveMarks({ watched = watchKnowledgeFolder } = {}) {
  const asks = asksMark();
  let seen = false; try { seen = watched() === true; } catch { seen = false; }
  const { running, last } = getSyncJob();
  return { asks, writes: String(writeEpoch()) + (seen ? '' : '+' + asks), job: syncJobMark(), running, sentAt: last && last.state === 'done' && SENDS.has(last.kind) ? last.finishedAt : null };
}

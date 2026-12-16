/**
 * src/brain/quiet-tick.js — v4.19.0. A background timer that looks again only when something changed.
 *
 * Two jobs look for work once a minute: the free Health scan (health-background.js) and the map's
 * layouts (constellation-jobs.js). Each look reads the state of every page of every domain, and nearly
 * every look of a day finds nothing. After a look that found NOTHING, the timer does not look again while
 *   · the knowledge folder is watched (macOS, Windows — sync.js's one watcher), and
 *   · the write epoch is the same: no change in the folder, no writing request, no sync job (git-limit.js),
 *     and nobody asked (`asked()`),
 * for at most MAX_SKIP_MS, which bounds what none of them sees (a back-off that ended). Where the folder
 * cannot be watched (Linux) every tick looks, as before. A look that found or did anything is always
 * followed by another. The jobs' own `tick()` is unchanged; only the timer goes through here.
 */
import { writeEpoch } from './git-limit.js';
import { watchKnowledgeFolder } from './sync.js';

export const MAX_SKIP_MS = 15 * 60 * 1000;

export function quietTick(tick, { asked = () => false, watched = watchKnowledgeFolder, epoch = writeEpoch, now = () => Date.now() } = {}) {
  let nothing = null;   // { epoch, at } of a look that found nothing
  return async () => {
    const isWatched = watched() === true;
    if (nothing && isWatched && epoch() === nothing.epoch && !asked() && now() - nothing.at < MAX_SKIP_MS) return { why: 'unchanged' };
    const before = epoch();   // a change made while it looks is a change it may have missed
    nothing = null;
    const r = await tick();
    if (isWatched && r && r.why === 'nothing') nothing = { epoch: before, at: now() };
    return r;
  };
}

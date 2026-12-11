/**
 * Setup installer — the public interface (S2's routes and CLI import this).
 * See S1-INTERFACE.md in the release's handoff folder and plan.js's header.
 */
export { planSetup, publicPlan, publicItem, partsForRole, skillsForRole, ROLES, PARTS, defaultLocations } from './plan.js';
export { applySetup, executeSetup, planUndo, executeUndo, listRuns, pruneSetupBackups } from './execute.js';
export { acquireLock, withSetupLock, LOCK_STALE_MS } from './lock.js';
export { REASONS, reasonWords, BACKUP_WORDS, BACKUP_WORDS_CLAUDE_CODE_UPDATE, REPO_WORDS, RESTART } from './words.js';
export { readRuns } from './runs.js';
export { RUN_ID_RE, UNDO_DAYS, defaultIO } from './common.js';
export { repoPlaceRefusal, HARNESS_CONFIG_DIRS } from './section-write.js';

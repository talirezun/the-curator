/**
 * Setup installer — the public interface (S2's routes and CLI import this).
 * See S1-INTERFACE.md in the release's handoff folder and plan.js's header.
 */
export { planSetup, planRemove, REMOVABLE_HARNESSES, publicPlan, publicItem, partsForRole, skillsForRole, ROLES, PARTS, defaultLocations } from './plan.js';
export { applySetup, applyRemove, applyExtension, applyItems, executeSetup, planUndo, executeUndo, listRuns, pruneSetupBackups } from './execute.js';
export { acquireLock, withSetupLock, LOCK_STALE_MS } from './lock.js';
export { REASONS, reasonWords, BACKUP_WORDS, BACKUP_WORDS_CLAUDE_CODE_UPDATE, REPO_WORDS, RESTART } from './words.js';
export { readRuns, APPLY_KINDS, removedHarnesses } from './runs.js';
export { scanInstructions, conflictsOf, remoteOnlyNames, WARN_WORDS, SCAN_FILES, WRITABLE_FILES } from './instructions-scan.js';
export { resolveExcludeTarget, EXCLUDE_NAMES, EXCLUDE_HEAD } from './exclude-write.js';
export { planExtension, extensionInstalled, extensionFilePath, EXTENSION_UNDO_WORDS } from './mcpb.js';
export { chooseCapableBin, helpSupports } from './bin-capability.js';
export { RUN_ID_RE, UNDO_DAYS, defaultIO } from './common.js';
export { repoPlaceRefusal, HARNESS_CONFIG_DIRS } from './section-write.js';

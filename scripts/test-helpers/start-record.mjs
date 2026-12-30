/** v4.26.0: an invented start list and its record, as the press writes them. Shared by the two suites of start-record.js. */
import { listHash } from '../../src/brain/start-list.js';

export const makeList = (over = {}) => ({
  brain: 'yoga-studio', newBrain: true, project: 'yoga-booking', folder: 'yoga-booking', repository: true,
  goal: 'A page where people book a yoga class.', plans: 'claude-code', builds: ['codex'], checks: ['antigravity'],
  limits: { atOnce: 2, plannerMayStart: ['antigravity'] }, tasks: [{ title: 'Show the classes', by: 'codex' }], leftForYou: [], ...over,
});
export const onRecord = (by, over = {}, list = makeList()) => ({
  v: 1, version: 1, state: 'on', hash: listHash(list), by, at: '2026-12-28T20:00:00.000Z', run: 'a1b2c3d4e5f6', list, ...over,
});
/** The same record after Undo: a version more, and without the list. */
export const offRecord = (on, over = {}) => { const { list, ...r } = on; return { ...r, version: on.version + 1, state: 'off', at: '2026-12-28T21:00:00.000Z', ...over }; };
export const orch = (machine, over = {}) => ({ v: 1, on: true, orchestrator: { scope: 'claude-code', machine }, excluded: [], since: '2026-12-28T20:00:00.000Z', by: machine, version: 1, ...over });

// views/setup/flows/index.js — every flow Setup hosts, by id (v4.17.0, F).
// ONLY views/setup/ imports a flow module (test-setup-flow-imports.js): every
// other page opens a flow through the door, openSetupAt({...}).
import { flow as folder } from './folder.js';
import { flow as knowledgeFolder } from './knowledge-folder.js';
import { flow as connect } from './connect.js';
import { flow as skills } from './skills.js';
import { flow as instructions } from './instructions.js';
import { flow as custom } from './custom.js';
import { flow as extension } from './extension.js';
import { flow as addComputer, anotherFlow } from './add-computer.js';
import { flow as backupConnect } from './backup-connect.js';
import { flow as undo } from './undo.js';
import { flow as instructionsAll } from './instructions-all.js';
import { flow as fixAll } from './fix-all.js';
import { flow as orchestrate } from './orchestrate-start.js';
import { flow as prepare } from './prepare.js';
import { flow as remove } from './remove.js';
import { flow as lane } from './lane.js';
import { flow as team, leaveFlow as teamLeave } from './team.js';
import { flow as teamJoin } from './team-join.js';
import { flow as githubToken } from './github-token.js';
import { flow as phone } from './phone.js';
export { LANE_CARD } from './add-computer.js';
import { pageDoorOf, PAGE_DOOR_FLOWS } from './page-door.js';

/** flow id → its module (connect hosts `connect`, `harness` and `chat-app`). */
export const FLOWS = Object.freeze({
  folder, 'knowledge-folder': knowledgeFolder, connect, harness: connect, 'chat-app': connect, skills, instructions, custom, extension,
  'add-computer': addComputer, 'another-computer': anotherFlow, 'backup-connect': backupConnect, undo,
  // v4.17.1 (package UI): the agent instructions card and Fix everything.
  'instructions-all': instructionsAll, 'fix-all': fixAll,
  // v4.18.0 (contract §7): Orchestrate this project (who plans, who builds).
  orchestrate,
  // v4.24.0: a project's folder prepared in one press.
  prepare,
  // v4.18.0 (P8b): Remove from this computer (the agent's item, level 2).
  remove,
  // v4.18.0: "Keep your computers in step" turned on again from Backup (the consent card).
  lane,
  // v4.19.0 (contract v4190): Work with other people, and Join a Team project.
  team, 'team-join': teamJoin, 'team-leave': teamLeave,
  // v4.20.0 (F66): one GitHub token, entered in one way.
  'github-token': githubToken,
  // v4.21.0 (WP5): Phone & web (the agents' row `phone`).
  phone,
});
export { pageDoorOf, PAGE_DOOR_FLOWS };

/**
 * Setup installer — every sentence the installer says about a change or a
 * refusal, in ONE table (contract §3.8). Two layouts, one data model: `simple`
 * composes the answer for a person, `pro` adds the file and method. A refusal
 * is never Pro-only: both layouts carry the reason and the way forward.
 *
 * Words are the glossary's (docs/glossary.md): agent harness, MCP server,
 * Setup, computer, Undo. The legacy per-file codes of `mcp-install.js` keep
 * their sentences (`reasonText`), so one code never has two meanings.
 *
 * Nothing here is model-read; the prompt and the instruction block live
 * elsewhere (agent-instructions.js, setup-prompt.js).
 */
import { reasonText } from '../mcp-install.js';

/** Every refusal code the installer can answer with → [simple, pro]. `‹h›` = harness, `‹f›` = file shown. */
export const REASONS = Object.freeze({
  // where
  location_unverified: ['The Curator has not checked where ‹h› keeps this on ‹os› yet, so it will not write there. The setup prompt does this part.', '‹f›: no verified location for ‹h› on ‹os› (location_unverified). The setup prompt does this part.'],
  outside_home: ['This file is outside your user folder, so The Curator will not write it.', '‹f› is outside your user folder (outside_home).'],
  no_home: ['The Curator could not find your user folder, so it changes nothing.', 'No home folder (no_home).'],
  not_detected: ['‹h› was not found on this computer, so The Curator will not create its settings file.', '‹h› not found on this computer; ‹f› is not created (not_detected).'],
  launcher_missing: ['The launcher ‹h› would start is missing, so nothing was written.', 'Launcher missing (launcher_missing).'],
  // Windows: which Claude app settings file is live (mcp-install.js resolveWinClaude)
  config_not_found: ['The Claude app has no settings file on this computer yet. Open the Claude app once, sign in, quit it fully, then check again.', 'Claude app settings not found (config_not_found).'],
  config_ambiguous: ['The Claude app has more than one settings file, and The Curator cannot tell which one it reads.', 'More than one live Claude app settings file (config_ambiguous).'],
  config_unverified: ['The Claude app keeps its settings in a place The Curator has not checked yet.', 'Unverified Claude app settings location (config_unverified).'],
  config_unconfirmed: ['The Curator cannot be sure which settings file this Claude app reads.', 'Claude app settings file not confirmed (config_unconfirmed).'],
  config_relocated: ['Claude Code is set to keep its settings in a custom folder (CLAUDE_CONFIG_DIR). The Curator has not checked how that folder is laid out, so it will not write there. The setup prompt does this part.', 'CLAUDE_CONFIG_DIR is set: Claude Code\'s state file is relocated and not verified (config_relocated). The setup prompt does this part.'],
  config_moving: ['The Claude app is moving its data right now. Open it, wait a minute, then check again.', 'Claude app data move in progress (config_moving).'],
  appdata_unknown: ['The Curator could not find your AppData folders, so it changes nothing.', 'No %APPDATA% / %LOCALAPPDATA% (appdata_unknown).'],
  app_running: ['Quit the Claude app fully (right-click its icon in the tray, beside the clock, then Quit), then connect again.', '‹f›: the Claude app is running (app_running).'],
  // reading a file exactly
  symlink: ['This file, or a folder on the way to it, is a link — The Curator does not write through links.', `‹f› ${reasonText('symlink')}`],
  not_regular: ['This is not a regular file, so The Curator leaves it alone.', `‹f› ${reasonText('not_regular')}`],
  unopenable: ['The file could not be opened, so nothing was changed.', `‹f› ${reasonText('unopenable')}`],
  too_large: ['The file is larger than The Curator will change.', `‹f› ${reasonText('too_large')}`],
  invalid_json: ['The settings file is not valid JSON, so nothing was changed.', '‹f› is not valid JSON (invalid_json).'],
  jsonc: ['The settings file has comments, and changing it would delete them.', `‹f› ${reasonText('jsonc')} (jsonc)`],
  not_object: ['The settings file has an unexpected shape, so nothing was changed.', `‹f› ${reasonText('not_object')}`],
  servers_not_object: ['The settings file has an unexpected shape, so nothing was changed.', `‹f› ${reasonText('servers_not_object')}`],
  duplicate_key: ['The settings file names the same key twice; changing it would drop one.', `‹f› ${reasonText('duplicate_key')} (duplicate_key)`],
  number_precision: ['The settings file holds a number that would change if it were rewritten.', `‹f› ${reasonText('lossy_number')} (number_precision)`],
  read_only: ['The file is marked read-only, and The Curator will not change that.', `‹f› ${reasonText('read_only')}`],
  // writing
  structure_changed: ['The change would have touched more than The Curator\'s own entry, so it was not made.', '‹f›: more than the my-curator entry would change (structure_changed).'],
  config_changed: ['The file changed after the preview. Nothing was written — check again.', '‹f› changed since the preview (config_changed).'],
  file_locked: ['Another program has the file open. Nothing was written — close it and try again.', '‹f› is locked by another program (file_locked).'],
  write_failed: ['The file could not be written. The original is unchanged.', '‹f›: write failed (write_failed).'],
  write_unverified: ['The file did not read back as written. A copy of the original was kept.', '‹f›: read-back differs (write_unverified).'],
  backup_failed: ['A copy of the file could not be kept first, so nothing was written.', '‹f›: backup failed (backup_failed).'],
  // toml
  toml_has_entry: ['Codex\'s settings already name My Curator in a way The Curator did not write, so it does not edit them by hand. Use the setup prompt.', '‹f› already mentions my-curator (toml_has_entry); only the vendor command or the prompt may change it.'],
  toml_unreadable: ['Codex\'s settings file could not be read safely, so nothing was added.', '‹f› is not plain UTF-8 TOML The Curator can append to (toml_unreadable).'],
  toml_shape_conflict: ['Codex\'s settings define their MCP servers in a form a new section could break, so nothing was added.', '‹f› defines mcp_servers inline or as dotted keys (toml_shape_conflict).'],
  // vendor command
  cli_not_found: ['‹h›\'s own command was not found on this computer.', 'The ‹h› command was not found on PATH (cli_not_found).'],
  cli_script_shim: ['‹h›\'s command on this computer is a script The Curator will not run.', 'The ‹h› command is a script shim, not an executable (cli_script_shim).'],
  cli_failed: ['‹h›\'s own command did not finish. Its settings are as they were.', '‹h› command exited with an error; ‹f› reads as before (cli_failed).'],
  cli_timeout: ['‹h›\'s own command took too long and was stopped. Its settings are as they were.', '‹h› command timed out; ‹f› reads as before (cli_timeout).'],
  // Audit F2: what a failed vendor update LEFT, read back from the file.
  cli_partial: ['‹h›\'s own command removed the old My Curator entry, then could not add the new one, so ‹h› is not connected to My Curator now. Undo puts its settings back as they were.', '‹f›: the remove ran, the add failed; the entry is gone (cli_partial). Undo restores the copy taken first.'],
  cli_partial_manual: ['Claude Code\'s own command removed the old My Curator entry, then could not add the new one, so Claude Code is not connected to My Curator now. To add it again, run this in a terminal: ‹c›', '‹f›: the remove ran, the add failed; the entry is gone (cli_partial). ~/.claude.json is never restored by file: run ‹c›'],
  cli_changed: ['‹h›\'s own command failed after changing its settings. A copy from before was kept; Undo puts it back.', '‹f› changed although the command failed (cli_changed). Undo restores the copy taken first.'],
  cli_changed_manual: ['Claude Code\'s own command failed after changing its settings. The Curator does not put Claude Code\'s settings file back; check My Curator with: claude mcp list', '‹f› changed although the command failed (cli_changed). ~/.claude.json is never restored by file.'],
  entry_has_own_keys: ['Your My Curator entry in ‹h›\'s settings has settings of your own (‹k›). ‹h›\'s own command would drop them, so The Curator leaves the entry as it is. The setup prompt does this part and keeps them.', '‹f›: the existing my-curator entry has keys a remove-then-add would drop: ‹k› (entry_has_own_keys).'],
  // v4.17.1 (A2): never "done" unless the harness itself sees it.
  not_seen: ['The Curator wrote ‹h›\'s settings, but ‹h› does not show My Curator yet, so it is not connected. Undo puts its settings back as they were.', '‹f›: written, but ‹h›\'s own reading of its settings does not name the planned my-curator entry (not_seen).'],
  cli_unverified_result: ['‹h›\'s command ran, but its settings do not show the entry The Curator asked for. A copy of the file from before was kept.', '‹f›: entry after the vendor command is not the planned one (cli_unverified_result).'],
  // skills
  // v4.17.0 (owner rule A9): a copy that matches no version this app knows may be NEWER than this app — never downgraded without a confirm.
  skills_changed: ['Your copy of this skill is newer than this app, or has your own changes, so The Curator leaves it as it is. Replacing it would put back this app’s older copy.', '‹f› matches no version this app shipped: newer than this app, or edited (skills_changed). Only an explicit Replace my copy puts this app’s older copy there; yours is kept for Undo.'],
  // v4.17.0 (contract §3.5.2/§3.9): the code's new name; skills_changed stays for runs recorded before.
  skills_newer_or_changed: ['Your copy of this skill is newer than this app, or has your own changes, so The Curator leaves it as it is. Replacing it would put back this app’s older copy.', '‹f› matches no version this app shipped: newer than this app, or edited (skills_newer_or_changed). Only an explicit Replace my copy puts this app’s copy there; yours is kept for Undo.'],
  skills_source_missing: ['This copy of The Curator has no skills folder to copy from.', 'No skills/ folder in this install (skills_source_missing).'],
  // v4.15.1 (cold gate, UX1 item 4): where the skills come from and where they go; no code word on screen.
  upload_only: ['The Claude app takes skills only as an upload: download the skills, then upload each one in the Claude app under Customize › Skills › Upload a skill.', 'The Claude app\'s chat keeps skills in your Claude account, not on this computer: download the skill zips, then upload each under Customize › Skills › Upload a skill (or Plugins › Add › Upload plugin).'],
  // instructions
  // v4.17.1: working-state text The Curator never wrote (or an earlier section with a word changed): the person's own.
  block_custom: ['This is your own working-state section, not one The Curator wrote, so it stays as it is. You can choose to replace it with The Curator\'s short section.', '‹f›: custom working-state text (block_custom): left unless the person chooses to replace it.'],
  // v4.17.1 (B2): a link to another instruction file in the same folder — nothing to do to the link.
  via_link: ['This file is a link to another instruction file in the same folder, so it gets the same section through that file. The link stays as it is.', '‹f›: symbolic link to an instruction file in the same folder (via_link): read through its target, never written.'],
  plan_changed: ['What would change is no longer what you were shown. Nothing was written — preview again.', 'The plan differs from the one that was previewed (plan_changed). Nothing was written.'],
  block_edited: ['You changed The Curator\'s section in this file, so it is not replaced. Copy the new text instead.', '‹f›: the section differs from every known version (block_edited).'],
  block_twice: ['This file has The Curator\'s section twice, so it is not changed.', '‹f› holds two sections (block_twice).'],
  block_wrong_project: ['The section in this file names another project, so it is not changed.', '‹f› names another project (block_wrong_project).'],
  // v4.18.0 (P11): the guard — an update that would change text outside the section (beyond the kept words the preview listed) is never written.
  outside_changed: ['The update would change text outside The Curator\'s section in this file, so nothing was written. Your file stays as it is.', '‹f›: the update would change text outside the section beyond the listed additions (outside_changed). Nothing was written.'],
  block_cap: ['‹h› reads only the start of this file, and the section would end past that, so it is not written.', '‹f›: the section would end past ‹h›\'s cap (block_cap).'],
  marker_wrong_project: ['This folder\'s .curator-project names another project, so nothing here is changed.', '‹f› names another project (marker_wrong_project).'],
  project_not_set: ['Choose the project first.', 'No project given (project_not_set).'],
  repo_not_set: ['Choose the project\'s folder on this computer first.', 'No project folder set (repo_not_set).'],
  // v4.17.1 (A11): not a failure — the flow asks for the folder, or leaves the instruction file out.
  folder_needed: ['This project has no folder on this computer yet. Choose its folder to add The Curator\'s note to its instruction file, or connect without it.', 'No recorded project folder on this computer: the instruction-file part waits for a folder (folder_needed).'],
  repo_missing: ['The project\'s folder is not on this computer.', 'The project folder is missing (repo_missing).'],
  repo_knowledge_folder: ['This folder is your knowledge folder, or inside it. The Curator does not put agent instructions there. Choose the project\'s own folder (where its code or files live).', 'The project folder is, or sits inside, the knowledge folder (repo_knowledge_folder). Choose the project\'s own folder.'],
  repo_odd_path: ['This folder is written in a form Windows reads as another folder (a \\\\?\\ or \\\\.\\ prefix, or a name ending in a dot or a space). Choose it again from the folder picker.', 'The project folder uses a device prefix or a segment ending in a dot or space (repo_odd_path). Choose it again, written normally.'],
  repo_is_home: ['This is your user folder, or a folder that holds it. Choose the project\'s own folder instead.', 'The project folder is home or holds home (repo_is_home). Choose the project\'s own folder.'],
  repo_harness_folder: ['This folder holds an agent harness\'s own settings (like .claude or .codex). Choose the project\'s own folder instead.', 'The project folder is, or is inside, an agent harness\'s settings folder under home (repo_harness_folder). Choose the project\'s own folder.'],
  unreadable_text: ['This file is not plain text The Curator can change.', '‹f› is not UTF-8 text (unreadable_text).'],
  no_instruction_file: ['‹h› reads no instruction file The Curator writes.', '‹h›: no instruction file (no_instruction_file).'],
  // v4.17.0 (contract §3.9): the vendor binary by capability, the exclude file, the extension
  cli_capability_missing: ['No copy of ‹h›\'s own command on this computer can add My Curator the way The Curator needs, so it does not run one. Let my agent do it does this part.', 'No ‹h› binary whose `mcp add --help` lists every flag The Curator passes and a command (cli_capability_missing). Use the setup prompt.'],
  tracked_cannot_hide: ['This file is already part of the project\'s repository, so it cannot be kept on this computer only.', '‹f› is tracked by git; .git/info/exclude cannot hide a tracked file (tracked_cannot_hide).'],
  exclude_outside_git: ['The Curator could not find this repository\'s own ignore file in a place it may write, so it changes nothing there.', 'git rev-parse --git-path info/exclude resolves outside the repository\'s common git folder, or into a worktree\'s private folder (exclude_outside_git).'],
  not_a_git_repo: ['This folder is not a git repository, so there is nothing to keep out of one. The file stays on this computer anyway.', 'The project folder is not inside a git work tree (not_a_git_repo).'],
  exclude_changed: ['The repository\'s ignore file changed after the preview, or a file was not created as planned. Nothing was added to it — preview again.', '‹f› differs from the preview, or a planned name was not created in this run (exclude_changed).'],
  extension_unverified: ['The Claude app extension is not switched on for this computer yet. Connect the Claude app with its settings entry instead.', 'The per-computer Claude Desktop Extension is off for this OS until the owner\'s tests pass (extension_unverified).'],
  extension_build_failed: ['The Claude app extension could not be made, so nothing was changed.', 'Building my-curator.mcpb failed (extension_build_failed).'],
  claude_app_missing: ['The Claude app was not found on this computer.', 'No Claude app installation found (claude_app_missing).'],
  claude_app_running: ['Quit the Claude app first (⌘Q, or the tray icon › Quit), not just its window. Setup continues once it has quit.', 'The Claude app is running; its settings file is read only at launch and may be rewritten on quit (claude_app_running).'],
  // v4.17.0 (audit I F-3): a file the repository's remote has is never created here.
  file_on_remote: ['Your project\'s repository already has this file, but this copy does not yet. Update it with git pull first; The Curator does not create a second one.', '‹f› exists at the remote-tracking branch (as of the last fetch) but not in this working tree; creating it here would block the next git pull (file_on_remote).'],
  instruction_rule_conflict: ['The file you chose changes which file another agent harness reads. Confirm the warning to go ahead.', 'A chosen file triggers a precedence warning that was not confirmed (instruction_rule_conflict).'],
  // harness has no writer here
  no_writer: ['The Curator cannot connect ‹h› by itself. The setup prompt does it.', '‹h›: manual only (no_writer).'],
  // runs and undo
  busy: ['Another Setup change is running on this computer. Try again in a moment.', 'Setup lock held (busy).'],
  changed_since: ['This file changed after The Curator wrote it, so Undo does not put it back.', '‹f› changed since the run (changed_since).'],
  undo_expired: ['Undo is kept for 30 days; this change is older.', 'Run older than 30 days (undo_expired).'],
  already_undone: ['This change was already undone.', 'Run already undone (already_undone).'],
  run_not_found: ['That change is not in this computer\'s list.', 'No such run (run_not_found).'],
  backup_missing: ['The copy kept for Undo is gone.', '‹f›: backup missing (backup_missing).'],
  backup_mismatch: ['The copy kept for Undo has changed, so it is not used.', '‹f›: backup changed (backup_mismatch).'],
  run_interrupted: ['The Curator was closed while it was changing ‹f›, so it cannot tell whether that change finished. Undo puts nothing back; check ‹f› yourself.', '‹f›: the run was interrupted during this item (run_interrupted); the copy taken first is in the run\'s backup folder.'],
  nothing_to_undo: ['This change was stopped before it changed anything, so there is nothing to put back.', 'Interrupted run with no completed change (nothing_to_undo).'],
  record_failed: ['The Curator could not keep a record of this change for Undo, so it changed nothing.', 'The run log could not be written (record_failed); nothing was written.'],
  undo_manual: ['This change was made by ‹h›\'s own command and cannot be put back here. Remove the entry in ‹h›.', '‹f›: vendor update, no safe undo (undo_manual).'],
  // v4.18.0 (P8b): Remove from this computer — Connect's reverse.
  // Kept parts of a Remove (not refusals: said in the preview, never written).
  skills_upload: ['Skills you uploaded to the Claude app stay. Remove them in the Claude app: Customize › Skills.', 'The Claude app’s skills are held by your Claude account, not on this computer (skills_upload).'],
  skills_shared: ['The Curator skills stay: another agent harness connected here reads them too.', '‹f›: kept, also read by another connected agent harness (skills_shared).'],
  skills_edited: ['Your copy of this skill stays: it is not a copy The Curator shipped.', '‹f›: kept, matches no shipped version (skills_edited).'],
  remove_own_keys: ['Your My Curator entry in ‹h›\'s settings has settings of your own (‹k›). Undo could not put them back after ‹h›\'s own command removed it, so The Curator leaves the entry as it is. Remove it in ‹h› yourself.', '‹f›: the my-curator entry has keys a re-add would not restore: ‹k› (remove_own_keys).'],
  also_read_entry: ['‹h› also reads ‹f›, which The Curator does not change. Delete the my-curator entry there yourself.', '‹f› is an also-read file (write: false) that names my-curator (also_read_entry).'],
  cli_remove_unverified: ['‹h›\'s own remove command is not verified, so The Curator does not run it.', 'No verified `mcp remove` for ‹h› (cli_remove_unverified).'],
  toml_remove_by_hand: ['Codex\'s settings name My Curator in a form The Curator does not cut out by itself, so it changes nothing there. Delete these lines in ‹f› yourself.', '‹f›: the my-curator table is not one contiguous block of command/args/env only, or my-curator is named elsewhere (toml_shape_conflict on remove).'],
  remove_by_hand: ['The Curator cannot take My Curator out of ‹h›\'s settings here. Remove it in ‹h› yourself: ‹c›', '‹f›: no writer for the remove here; by hand: ‹c›'],
});

/** A code's two sentences with the placeholders filled. Unknown codes say so plainly. */
export function reasonWords(code, { harness = 'the agent harness', file = 'the file', os = 'this computer', keys = null, cmd = null } = {}) {
  // v4.16.1: an unknown code is words in Simple (no code word on screen); Pro keeps the code.
  const pair = REASONS[code] || ['This part was not done.', `Not done (${code}).`];
  const k = Array.isArray(keys) && keys.length ? keys.map((x) => (x === '*' ? 'an entry The Curator cannot read' : x)).join(', ') : 'its own keys';
  const fill = (s) => s.split('‹h›').join(harness).split('‹f›').join(file).split('‹os›').join(os).split('‹k›').join(k).split('‹c›').join(cmd || 'the setup prompt');
  return { simple: fill(pair[0]), pro: fill(pair[1]) };
}

/** The OS as a person says it. */
export function osWord(platform) {
  return platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : platform === 'linux' ? 'Linux' : platform;
}

/**
 * Restart, said (contract §3.7). `documented` is true only where the vendor
 * says it; the others use the safe default ("Restart it").
 */
export const RESTART = Object.freeze({
  'claude-desktop': { words: 'Quit the Claude app fully, then open it.', documented: true },
  'claude-code': { words: 'Start a new Claude Code session.', documented: true },
  codex: { words: 'Restart Codex (the app: its Restart button; the terminal: a new session).', documented: true },
  antigravity: { words: 'Restart Antigravity (or run /mcp in its terminal).', documented: true },
  opencode: { words: 'Restart OpenCode.', documented: false },
  cursor: { words: 'Restart Cursor.', documented: false },
});
export function restartFor(harness, label) {
  return RESTART[harness] || { words: `Restart ${label || 'it'}.`, documented: false };
}

/** The never-Pro-only lines under a preview (contract §2 step 2). */
export const BACKUP_WORDS = 'A copy of each file is kept first. Undo puts them back, for 30 days.';
/**
 * Audit F2: Claude Code's settings (~/.claude.json) change only through its own
 * command and are never put back by file, so an UPDATE there is not undone by
 * Undo. The preview says so instead of promising it.
 */
export const BACKUP_WORDS_CLAUDE_CODE_UPDATE = 'A copy of each file is kept first. Undo puts them back, for 30 days, except Claude Code\'s settings: Claude Code\'s own command changes those, and Undo cannot change them back.';
export const REPO_WORDS = 'The Curator changes the file; it does not commit it.';
/** v4.17.0 (A13): the outcome of an instruction-file write says how it reaches the other computers. */
export const REPO_SHARE_WORDS = 'The Curator changes the file; it does not commit it. Commit and push it to share it with your other computers.';
export const REPO_KEEP_LOCAL_WORDS = 'The Curator changes the file and keeps it on this computer only: it is not committed and does not reach your other computers. If the repository later gets a file of the same name, git may replace this one when you pull, switch branches or clean.';

/** One change, as a row (contract §2 step 2). */
export function itemWords(part, action, { harness, file, skills, repoName, fileName, reason = null, linkTo = null, leadTo = null }) {
  const verb = action === 'update' ? 'update' : action === 'none' ? 'already there' : 'add';
  if (part === 'mcp') {
    const s = action === 'none' ? `${harness}'s settings — My Curator already there` : `${harness}'s settings — ${verb} My Curator, The Curator's MCP server`;
    return { simple: s, pro: `${file} — ${action === 'none' ? 'my-curator entry already as planned' : `${verb} the my-curator entry`}` };
  }
  if (part === 'exclude') {
    const s = action === 'none' ? `Keep on this computer only — already listed in ${repoName}'s ignore file` : `Keep on this computer only — add them to ${repoName}'s own ignore file (never committed)`;
    return { simple: s, pro: `${file} — ${action === 'none' ? 'patterns already present' : 'append one marked block'}` };
  }
  if (part === 'skills') {
    const s = action === 'none' ? `Skills — ${skills} already there` : `Skills — ${verb} ${skills}`;
    return { simple: s, pro: `${file} — ${action === 'none' ? 'already the shipped version' : `${verb} (copy of the shipped skill)`}` };
  }
  if (part === 'marker') {
    const s = action === 'none' ? `The project line in .curator-project — already there` : `The project line in .curator-project — ${verb}`;
    return { simple: s, pro: `${file} — ${action === 'none' ? 'names this project' : `${verb} the project line`}` };
  }
  // v4.17.1 (B2): a link to another instruction file — nothing to do to it.
  if (part === 'instructions' && action === 'none' && reason === 'via_link') {
    return { simple: `${fileName} in ${repoName} — a link to ${linkTo}, so it gets the same section through ${linkTo}`, pro: `${file} — symbolic link to ${linkTo} in the same folder (via_link): left as it is, read through its target` };
  }
  // v4.17.1 (B1, A30): the person's own working-state text — not a need.
  if (part === 'instructions' && action === 'none' && reason === 'block_custom') {
    return { simple: `${fileName} in ${repoName} — your own working-state text already points the agent at The Curator; it stays as it is`, pro: `${file} — custom working-state text (block_custom): left as it is, nothing to do` };
  }
  if (part === 'instructions' && leadTo) {
    return action === 'none'
      ? { simple: `${fileName} in ${repoName} — already points to ${leadTo}`, pro: `${file} — already points to ${leadTo} (@${leadTo})` }
      : { simple: `${fileName} in ${repoName} — add one line that points to ${leadTo}`, pro: `${file} — add @${leadTo} (points to ${leadTo})` };
  }
  const s = action === 'none' ? `${fileName} in ${repoName} — The Curator's section is current` : `${fileName} in ${repoName} — ${action === 'update' ? 'replace' : 'add'} The Curator's section`;
  return { simple: s, pro: `${file} — ${action === 'none' ? 'section current' : action === 'update' ? 'replace the section (a known earlier version)' : 'add the section'}` };
}

/**
 * Audit F7: an undo that STOPPED part way, said in both layouts — what was put
 * back, what was not and why, and what to do. The app's result and the CLI
 * say this one sentence.
 */
export function partialUndoWords(results, planned = []) {
  const back = (results || []).filter((r) => r && r.outcome !== 'refused');
  const stop = (results || []).find((r) => r && r.outcome === 'refused') || null;
  const notRun = (planned || []).slice((results || []).length).map((u) => u.display || u.id);
  const name = (r) => r.display || r.id;
  const why = stop && stop.words ? stop.words.simple : '';
  const simple = [
    'Undo stopped part way.',
    back.length ? `Put back: ${back.map(name).join(', ')}.` : 'Nothing was put back.',
    stop ? `Not put back: ${[name(stop), ...notRun].join(', ')}. ${why}` : '',
    back.length ? 'Undo this change again to put back the rest; what is already back stays as it is.' : '',
  ].filter(Boolean).join(' ');
  const pro = `Undo incomplete: ${back.length} put back (${back.map((r) => `${name(r)} ${r.outcome}`).join(', ') || 'none'}); stopped at ${stop ? `${name(stop)} (${stop.reason})` : '?'}; not run: ${notRun.join(', ') || 'none'}.`;
  return { simple, pro };
}

/**
 * v4.18.0 (P8b): the words of a Remove preview's rows (Simple and Pro, one
 * data model). `kind`: 'mcp' | 'others' | 'skills-remove' | 'skills-shared' |
 * 'skills-edited' | 'skills-upload'.
 */
export function removeWords(kind, { harness, file = '', others = [], readers = [], skill = '', folder = '' } = {}) {
  const list = (a) => (a.length <= 1 ? a.join('') : a.length === 2 ? `${a[0]} and ${a[1]}` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  if (kind === 'mcp') return { simple: `${harness}\u2019s settings: The Curator\u2019s entry comes out`, pro: `${file} \u2014 remove the my-curator entry` };
  if (kind === 'others') {
    const n = others.length;
    const s = n === 1 ? `Your other server there stays: ${others[0]}` : `Your other ${n} servers there stay: ${list(others.slice(0, 4))}${n > 4 ? ' and more' : ''}`;
    return { simple: s, pro: `${file} \u2014 ${others.join(', ')} unchanged` };
  }
  if (kind === 'skills-remove') return { simple: `The Curator skills come out: ${skill}`, pro: `${folder} \u2014 remove (a shipped copy)` };
  if (kind === 'skills-shared') return { simple: `The Curator skills stay: ${list(readers)} ${readers.length === 1 ? 'reads' : 'read'} them too`, pro: `${folder} \u2014 kept: also read by ${readers.join(', ')}` };
  if (kind === 'skills-edited') return { simple: `Your ${skill} skill stays: it is not a copy The Curator shipped`, pro: `${folder} \u2014 kept: matches no shipped version` };
  if (kind === 'skills-upload') return { simple: 'Skills you uploaded to the Claude app stay. Remove them in the Claude app: Customize \u203a Skills', pro: 'The Claude app\u2019s skills are held by your Claude account, not on this computer: Customize \u203a Skills' };
  return { simple: '', pro: '' };
}

/** v4.18.0 (P8b): the note under a Remove preview (both layouts). */
export const REMOVE_NOTE = 'This computer only: your other computers, your brain and your projects are not changed. Undo puts it back for 30 days.';

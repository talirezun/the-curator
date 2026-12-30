#!/usr/bin/env node
/**
 * build-error-catalogue.mjs: writes the published error catalogue.
 *
 *   node scripts/build-error-catalogue.mjs           rewrite both pages
 *   node scripts/build-error-catalogue.mjs --check   exit 1 if either is out of date
 *
 * Two pages carry it, each between the markers
 *   <!-- error-catalogue:begin --> … <!-- error-catalogue:end -->
 * and nothing outside the markers is touched:
 *   docs/errors.md               people: code · the exact sentence · what it means · what to do
 *   llm-docs/curator-errors.md   the website assistant: code · what it means · what to do (compact)
 *
 * WHY GENERATED. A person searches the page for the code under their error
 * ("code: sync-token-rejected") or for the words they see. A sentence copied
 * by hand drifts the first time the code changes, and then the page tells a
 * person something the app no longer says. So "what you see" is never typed
 * here: it is produced by calling the SAME functions the app calls:
 *   · USER_MESSAGES / SURFACE_MESSAGES (src/public/next/shared/user-errors.js)
 *   · describeSyncError (src/brain/sync.js), driven with a git text that the
 *     classifier maps to each code (the run throws if a text maps elsewhere)
 *   · REPLACE_TOKEN_MESSAGES (src/brain/sync.js), the Replace token refusals.
 *   · SHAREDBRAIN_TOKEN_MESSAGES (src/brain/sharedbrain-token.js), Shared
 *     Brain's Replace token refusals.
 * Only "what it means" and "what to do" are written by hand, below, keyed by
 * code. The run THROWS when a catalogue code (CATALOGUE_CODES) has no entry
 * here or an entry names a code the app does not have, so the page lists
 * every code exactly once. scripts/test-error-catalogue.js holds it to that.
 *
 * Importing sync.js reads no user data and starts no git: describeSyncError
 * is string matching, and the Replace token sentences are a frozen object.
 */

import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import {
  USER_MESSAGES, SURFACE_MESSAGES, CATALOGUE_CODES,
} from '../src/public/next/shared/user-errors.js';
import { describeSyncError, REPLACE_TOKEN_MESSAGES, gitMissingMessage, renameClashMessage, mergeRefusedMessage, keepFailedMessage, MERGE_NOT_PUT_BACK, STOPPED_PART_WAY, START_NOTES_UNREADABLE } from '../src/brain/sync.js';
import { BACKUP_RUNS } from '../src/brain/cloud-look.js';
import { SHAREDBRAIN_TOKEN_MESSAGES } from '../src/brain/sharedbrain-token.js';
import { deletionGuardMessage } from '../src/brain/sync-deletions.js';
import { FOLDER_ACCESS_MESSAGES } from '../src/brain/folder-access.js';
import { WIN32_UPDATE_FAILURES, WIN32_INSTALL_OUTCOMES } from '../desktop/lib/update-plan-win32.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOCS_PAGE = path.join(ROOT, 'docs', 'errors.md');
export const LLM_PAGE = path.join(ROOT, 'llm-docs', 'curator-errors.md');
export const BEGIN = '<!-- error-catalogue:begin -->';
export const END = '<!-- error-catalogue:end -->';

// What a placeholder in a sentence reads as on the page. In the app the
// bracket is filled in: "Anthropic", "index.md", "GitHub".
export const PLACEHOLDERS = Object.freeze({
  provider: '[AI provider]',
  name: '[file name]',
  service: '[service]',
  repo: '[repository]',
  folder: '[folder]',
  segment: '[name]',
  length: '[number]',
});

// ── Sync: a git text per code, as git prints it (sync.js's comments record
// the measured texts). describeSyncError must map each to its code. ────────
const SYNC_TRIGGERS = {
  'sync-token-rejected': "fatal: could not read Password for 'https://***@github.com': terminal prompts disabled",
  'sync-token-no-access': 'fatal: unable to access: The requested URL returned error: 403',
  'sync-repo-not-found': 'remote: Repository not found.',
  'sync-offline': 'fatal: Could not resolve host: github.com',
  'sync-remote-ahead': '! [rejected] main -> main (non-fast-forward)',
  'sync-busy-retry': "error: cannot lock ref 'refs/remotes/origin/main'",
  'sync-held-back-collision': 'error: Your local changes to the following files would be overwritten by merge',
  'sync-nested-repo': "error: 'notes/' does not have a commit checked out",
  'sync-git-missing': '/bin/sh: git: command not found',
  'sync-index-locked': "fatal: Unable to create '/Users/you/notes/.knowledge-git/index.lock': File exists.",
  'sync-failed': 'an error text The Curator does not recognise',
};
// sync-merge-conflict has two sentences, one per situation.
const MERGE_CONFLICT_TRIGGERS = [
  'error: The following untracked working tree files would be overwritten by merge',
  'Automatic merge failed; fix conflicts and then commit the result.',
];

// ── PLATFORM VARIANTS (Windows app, 2026-11-20) ──────────────────────────
// Some sentences differ by platform or install form. The page lists them all,
// each from the app's OWN function called with that platform spelled out, so
// the page is the same whichever machine builds it (the build used to read
// this machine's platform for sync-git-missing, so a Windows run would have
// rewritten the page). The first entry is the unlabelled one (what most
// people see); the rest are labelled by where they appear.
//
// HOOK for the other Windows packages: a sentence that has a Windows wording
// is added HERE, as {label, text: () => <the app's own function>(…)}. Never a
// sentence typed out in this file: the page must say what the app says.
export const PLATFORM_SENTENCES = {
  // files-not-allowed: the Mac sentence, then Windows (Controlled folder
  // access). `ctx` is the page's placeholder context ([file name]).
  'files-not-allowed': [
    { label: '', text: (ctx) => USER_MESSAGES['files-not-allowed']({ ...(ctx || {}), platform: 'darwin' }) },
    { label: 'On Windows', text: (ctx) => USER_MESSAGES['files-not-allowed']({ ...(ctx || {}), platform: 'win32' }) },
  ],
  'sync-git-missing': [
    { label: '', text: () => gitMissingMessage({ platform: 'darwin' }) },
    { label: 'In the Windows app', text: () => gitMissingMessage({ platform: 'win32', isBundle: true }) },
    { label: 'On Windows, in the browser install or a checkout', text: () => gitMissingMessage({ platform: 'win32', isBundle: false }) },
  ],
};

// The deletion guard's sentence (v4.2.1), with its numbers as placeholders.
const DELETION_EXAMPLE = (direction) => ({ direction, count: '[number]', pages: '[number]', byDomain: [{ domain: '[domain]', count: '[number]' }] });
const DELETION_SENTENCES = {
  'sync-deletions-need-confirm': () => deletionGuardMessage(DELETION_EXAMPLE('out')),
  'sync-pull-deletions-need-confirm': () => deletionGuardMessage(DELETION_EXAMPLE('in')),
};

// The settle step's refusals (v4.20.0), from sync.js's own sentence functions.
const SETTLE_SENTENCES = {
  'sync-rename-clash': () => [{ label: '', text: renameClashMessage({ from: '[project]', there: '[name on the other computer]', here: '[name on this computer]' }) }],
  'sync-merge-refused': () => [
    { label: '', text: mergeRefusedMessage(['[file name]']) },
    { label: 'When this computer’s copy of a file cannot be kept', text: keepFailedMessage('[file name]') },
    { label: 'When a stopped backup cannot be put back', text: MERGE_NOT_PUT_BACK },
    { label: 'When a stop left saves from Claude & ChatGPT half made', text: STOPPED_PART_WAY },
    { label: 'When another program makes such saves at this moment', text: BACKUP_RUNS.error },
  ],
  'sync-start-unreadable': () => [{ label: '', text: START_NOTES_UNREADABLE }],
};

// GitHub's own refusal of a push names its cause; the text behind each is what git prints.
const REFUSED = (why, before = '') => syncSentence('sync-push-refused', before + '\n ! [remote rejected] main -> main (' + why + ')');
SETTLE_SENTENCES['sync-push-refused'] = () => [
  { label: '', text: REFUSED('pre-receive hook declined') },
  { label: 'When a rule of the repository does not allow it', text: REFUSED('protected branch hook declined', 'remote: error: GH006: Protected branch update failed for refs/heads/main.') },
  { label: 'When a file is too large', text: REFUSED('pre-receive hook declined', 'remote: error: GH001: Large files detected.') },
  { label: 'When GitHub finds a key or password', text: REFUSED('push declined due to repository rule violations', 'remote: - Push cannot contain secrets') },
  { label: 'When the token lacks a right', text: REFUSED('refusing to allow a Personal Access Token to create or update workflow `.github/workflows/a.yml` without `workflow` scope') },
  { label: 'Any other reason', text: REFUSED('internal error') },
];

function syncSentence(code, text, opts) {
  const d = describeSyncError(new Error(text), opts);
  if (d.code !== code) throw new Error(`build-error-catalogue: the text for ${code} now maps to ${d.code}; update SYNC_TRIGGERS`);
  return d.error;
}

/**
 * Every sentence a person can see for `code`: [{label, text}], the first with
 * no label (what most people see), the rest labelled by where they appear.
 */
export function sentencesFor(code) {
  const P = PLACEHOLDERS;
  const ctx = { provider: P.provider, name: P.name, service: P.service };
  if (Object.prototype.hasOwnProperty.call(PLATFORM_SENTENCES, code)) {
    // The sync trigger must still map to this code (the classifier is what
    // makes the app show these words at all).
    if (Object.prototype.hasOwnProperty.call(SYNC_TRIGGERS, code)) syncSentence(code, SYNC_TRIGGERS[code]);
    return PLATFORM_SENTENCES[code].map((v) => ({ label: v.label, text: v.text(ctx) }));
  }
  if (Object.prototype.hasOwnProperty.call(FOLDER_ACCESS_MESSAGES, code)) {
    const fctx = code === 'folder-drive-root' ? { name: 'D:\\', drive: 'D:\\' } : { name: P.folder, segment: P.segment, length: P.length };
    const out = [{ label: '', text: FOLDER_ACCESS_MESSAGES[code](fctx) }];
    if (code === 'folder-protected-by-windows') out.push({ label: 'In a OneDrive folder, it adds', text: FOLDER_ACCESS_MESSAGES[code]({ ...fctx, oneDrive: true }).slice(out[0].text.length).trim() });
    return out;
  }
  if (Object.prototype.hasOwnProperty.call(USER_MESSAGES, code)) {
    const out = [{ label: '', text: USER_MESSAGES[code](ctx) }];
    if (code === 'git-other') out.push({ label: 'On the Backup page', text: USER_MESSAGES[code]({ ...ctx, area: 'sync' }) });
    if (code === 'ai-too-long') {
      for (const [surface, label] of [['ingest', 'When ingesting'], ['chat', 'In chat'], ['compile', 'In Compile to Wiki']]) {
        out.push({ label, text: USER_MESSAGES[code]({ ...ctx, surface }) });
      }
    }
    const admin = SURFACE_MESSAGES.sharedbrain && SURFACE_MESSAGES.sharedbrain.admin;
    if (admin && admin[code]) out.push({ label: 'On an admin’s screen', text: admin[code](ctx) });
    return out;
  }
  if (Object.prototype.hasOwnProperty.call(DELETION_SENTENCES, code)) {
    return [{ label: '', text: DELETION_SENTENCES[code]() }];
  }
  if (Object.prototype.hasOwnProperty.call(SETTLE_SENTENCES, code)) return SETTLE_SENTENCES[code]();
  if (Object.prototype.hasOwnProperty.call(REPLACE_TOKEN_MESSAGES, code)) {
    const v = REPLACE_TOKEN_MESSAGES[code];
    return [{ label: '', text: typeof v === 'function' ? v(P.repo) : v }];
  }
  if (Object.prototype.hasOwnProperty.call(SHAREDBRAIN_TOKEN_MESSAGES, code)) {
    const v = SHAREDBRAIN_TOKEN_MESSAGES[code];
    return [{ label: '', text: typeof v === 'function' ? v(P.repo) : v }];
  }
  if (code === 'sync-merge-conflict') {
    return MERGE_CONFLICT_TRIGGERS.map((t, i) => ({ label: i ? 'Or, for a conflict inside a page' : '', text: syncSentence(code, t) }));
  }
  if (Object.prototype.hasOwnProperty.call(SYNC_TRIGGERS, code)) {
    const out = [{ label: '', text: syncSentence(code, SYNC_TRIGGERS[code]) }];
    if (code === 'sync-token-rejected') {
      out.push({ label: 'On the Connect form', text: syncSentence(code, SYNC_TRIGGERS[code], { context: 'connect' }) });
      out.push({ label: 'In the notice shown on another page', text: syncSentence(code, SYNC_TRIGGERS[code], { context: 'elsewhere' }) });
    }
    if (code === 'sync-failed') {
      out.push({ label: 'When disconnecting', text: syncSentence(code, SYNC_TRIGGERS[code], { context: 'disconnect' }) });
    }
    return out;
  }
  throw new Error(`build-error-catalogue: no source for the sentence of ${code}`);
}

// ── The hand-written half: where, what it means, what to do. ────────────────
// `section` groups the page. Keep `means` and `todo` short: the assistant's
// copy carries them on every answer it gives.
export const SECTIONS = [
  ['sync', 'Backup', 'Messages on the Backup page and on its Connect form.'],
  ['token', 'Backup: replacing the GitHub token', 'Messages in Setup › GitHub access when you give the row Backup a new GitHub token. In every case but one (sync-token-save-partial), Backup keeps the GitHub token it had.'],
  ['ai', 'AI providers and keys', 'Messages from Add a source, Ask, Save to wiki, Wiki health’s AI help and Verify AI connection, when the AI provider (Anthropic, Gemini or OpenRouter) refuses or fails.'],
  ['files', 'Files and folders', 'Messages when this computer will not let The Curator read or save a file in your knowledge folder.'],
  ['winfolders', 'Choosing a folder on Windows', 'Messages on Windows when you choose, type or create a folder: Setup › Start, Domains › Use existing folder, and a new domain. In each case nothing was changed, except folder-path-long, which is a warning: the folder was accepted.'],
  ['sharedbrain', 'Shared Brain', 'Messages when GitHub refuses or fails a Shared Brain request.'],
  ['sbtoken', 'Shared Brain: replacing the GitHub token', 'Messages in Setup › GitHub access when you give a Shared Brain’s row a new GitHub token. In each case the Shared Brain keeps the GitHub token it had.'],
  ['network', 'Internet connection', 'Messages when The Curator cannot reach a service other than your AI provider.'],
  ['app', 'The Curator itself', 'Messages about the app, not about your knowledge: it is not running, an old version is still running, or something went wrong inside it.'],
];

export const ENTRIES = {
  // ── Sync ──
  'sync-token-rejected': { section: 'sync',
    means: 'GitHub did not accept the GitHub token saved for Backup. It has usually expired or been deleted. Your files stay on this computer.',
    todo: 'Replace it in Setup › GitHub access, row Backup. While you connect Backup, check the GitHub token and press Connect again.' },
  'sync-token-no-access': { section: 'sync',
    means: 'GitHub knows the GitHub token, but it is not allowed to write to this repository.',
    todo: 'Give the GitHub token Contents: Read and write on the repository (fine-grained) or the repo scope (classic), then save it in Setup › GitHub access, row Backup.' },
  'sync-repo-not-found': { section: 'sync',
    means: 'GitHub has no repository at that address, or the GitHub token cannot see it.',
    todo: 'Open the address in your browser to check it exists, and that the GitHub token has access to it.' },
  'sync-offline': { section: 'sync',
    means: 'The Curator could not reach GitHub.',
    todo: 'Check the internet connection. Some networks block git; try another one.' },
  'sync-remote-ahead': { section: 'sync',
    means: 'GitHub has changes this computer does not have yet, so sending this computer’s folder was refused.',
    todo: 'Press Back up now, which brings in GitHub’s changes first, then back up again.' },
  'sync-push-refused': { section: 'sync',
    means: 'GitHub refused the changes; the sentence says why. Nothing was lost.',
    todo: 'Settle it on GitHub, then press Try again.' },
  'sync-merge-conflict': { section: 'sync',
    means: 'GitHub’s changes would overwrite files here, or the same lines changed in both places. Backup stopped.',
    todo: 'Copy your knowledge folder somewhere safe, then follow the Backup guide’s merge-conflict steps, or ask for help.' },
  'sync-busy-retry': { section: 'sync',
    means: 'Another backup check ran at the same moment. Nothing was changed.',
    todo: 'Wait a moment, then try again.' },
  'sync-held-back-collision': { section: 'sync',
    means: 'A file Backup does not send (one that looks like a secret) was changed here and on GitHub. Nothing was replaced.',
    todo: 'See What Backup does not back up on the Backup page, move that file out of your knowledge folder, then back up again.' },
  'sync-nested-repo': { section: 'sync',
    means: 'A folder inside your knowledge folder has its own git history, so Backup cannot back it up.',
    todo: 'Back up again. The Curator leaves that folder out and names it on the Backup page.' },
  'sync-git-missing': { section: 'sync',
    means: 'Git, which Backup uses, is not installed or not found.',
    todo: 'On a Mac, run `xcode-select --install` in Terminal, then try again. In the Windows app, run the latest Windows installer again (your knowledge folder and settings are kept). In the Windows browser install, install Git for Windows or run the one-line installer again, then restart The Curator.' },
  'sync-index-locked': { section: 'sync',
    means: 'A stopped backup left git’s lock file behind.',
    todo: 'If no other backup is running, delete index.lock in the hidden .knowledge-git folder in The Curator’s data folder, then back up again.' },
  'sync-deletions-need-confirm': { section: 'sync',
    means: 'This backup would delete over 5 files, a whole domain or over 10% from GitHub. Nothing was changed.',
    todo: 'On the Backup page: Show the pages, then Cancel or Delete them.' },
  'sync-pull-deletions-need-confirm': { section: 'sync',
    means: 'Getting GitHub’s copy would delete that many pages here. Nothing was changed.',
    todo: 'Cancel keeps them. To send this computer’s folder again: Disconnect, connect with Merge.' },
  'sync-rename-clash': { section: 'sync',
    means: 'A project got a different new name on each computer. Nothing changed.',
    todo: 'Give it the other computer’s name here, then Back up now.' },
  'sync-merge-refused': { section: 'sync',
    means: 'Backup cannot combine or copy a file. Nothing was sent.',
    todo: 'Rename, move or free space as it says, then Back up now. Not put back: ask for help.' },
  'sync-start-unreadable': { section: 'sync',
    means: 'The Curator cannot read its notes about a start that is half made, so it sends nothing. Nothing changed.',
    todo: 'Make the folder .start in The Curator’s data folder readable again, then Back up now.' },
  'sync-failed': { section: 'sync',
    means: 'Backup stopped for an unrecognised reason. Part of the run may have finished.',
    todo: 'Try again in a minute. If it repeats, send the Technical detail line to support.' },
  'git-other': { section: 'sync',
    means: 'A git step The Curator runs failed in a way it does not recognise.',
    todo: 'Try again. If it fails the same way, send the Technical detail line to support.' },
  'sync-token-missing': { section: 'token',
    means: 'Check and save was pressed with the GitHub token field empty.',
    todo: 'Paste the new token, then press Check and save.' },
  'sync-not-configured': { section: 'token',
    means: 'Backup is not connected on this computer, so there is no GitHub token to replace.',
    todo: 'Connect a repository on the Backup page first.' },
  'sync-token-invalid': { section: 'token',
    means: 'What was pasted does not look like a GitHub token. Nothing was changed.',
    todo: 'Copy the whole token from GitHub again (ghp_… or github_pat_…).' },
  'sync-config-unreadable': { section: 'token',
    means: 'The Curator could not read which repository Backup uses, so it could not check the GitHub token. Nothing was changed.',
    todo: 'Choose Disconnect in “···”, then connect again with the new token. Your files stay as they are.' },
  'sync-new-token-rejected': { section: 'token',
    means: 'GitHub did not accept the new token. Backup keeps the token it had.',
    todo: 'Check that you copied all of it and that it has not expired, then try again.' },
  'sync-new-token-no-access': { section: 'token',
    means: 'The new token is valid but cannot open Backup’s repository. Nothing was changed.',
    todo: 'Give the token that repository with Contents: Read and write (fine-grained) or the repo scope (classic).' },
  'sync-new-token-org-blocked': { section: 'token',
    means: 'GitHub accepted the new token, but the organisation owning the repository keeps it out: single sign-on not authorised for it, or a fine-grained token awaiting an owner’s approval. Nothing was changed.',
    todo: 'Single sign-on: on GitHub’s token page press Configure SSO and authorise it. Fine-grained: ask an organisation owner to approve it. Then try again.' },
  'sync-token-check-redirected': { section: 'token',
    means: 'GitHub answered the check with a redirect The Curator does not follow. The GitHub token went nowhere else. Nothing was changed.',
    todo: 'Check the repository still exists on GitHub, then try again. If it repeats, send the Technical detail line to support.' },
  'sync-new-token-read-only': { section: 'token',
    means: 'GitHub says the new token can read the repository but not write to it, so Backup could not send changes. Nothing was changed.',
    todo: 'Create a GitHub token with Contents: Read and write on that repository (fine-grained) or the repo scope (classic), then try again.' },
  'sync-token-check-rate-limited': { section: 'token',
    means: 'GitHub is limiting requests, so it did not answer the check of the new token. Nothing was changed.',
    todo: 'Wait a few minutes, then try again.' },
  'sync-token-check-offline': { section: 'token',
    means: 'The Curator could not reach GitHub to check the new token. Nothing was changed.',
    todo: 'Check the internet connection, then try again.' },
  'sync-token-check-failed': { section: 'token',
    means: 'The new token could not be checked, for another reason. Nothing was changed.',
    todo: 'Try again in a minute. If it repeats, send the Technical detail line to support.' },
  'sync-token-save-failed': { section: 'token',
    means: 'GitHub accepted the new token, but The Curator could not save it, and put back what it had started to change. Backup keeps the token it had.',
    todo: 'Try again. If it repeats, send the Technical detail line to support.' },
  'sync-token-save-partial': { section: 'token',
    means: 'The new token was saved in the backup history folder but not in Backup’s settings file, and putting the old one back failed. Until both match, Backup may fail.',
    todo: 'Save the same new token once more in Setup › GitHub access, row Backup. If that fails too, send the Technical detail line to support.' },

  // ── AI providers and keys ──
  'ai-key-rejected': { section: 'ai',
    means: 'The provider refused the API key: it is wrong, deleted or expired. The request was not charged.',
    todo: 'Settings › AI model & keys › Change (the button reads Add key when no key is saved in Settings). Verify AI connection, on the same page, checks it.' },
  'ai-no-credit': { section: 'ai',
    means: 'The provider account has no credit left. The request was not charged.',
    todo: 'Add credit on the provider’s website, or switch provider in Settings › AI model & keys.' },
  'ai-rate-limited': { section: 'ai',
    means: 'The provider is limiting how many requests the account may make (a free tier’s quota, for example).',
    todo: 'Wait a minute and try again, or switch provider in Settings › AI model & keys.' },
  'ai-overloaded': { section: 'ai',
    means: 'The provider is having problems on its side.',
    todo: 'Wait a few minutes, then try again.' },
  'ai-unreachable': { section: 'ai',
    means: 'The Curator could not connect to the provider.',
    todo: 'Check the internet connection (and any VPN or firewall), then try again.' },
  'ai-timeout': { section: 'ai',
    means: 'The provider took too long to answer. It may still bill the request.',
    todo: 'Try again in a few minutes.' },
  'ai-model-unavailable': { section: 'ai',
    means: 'The provider says the chosen model is not available.',
    todo: 'Pick another model in Settings › AI model & keys.' },
  'ai-too-long': { section: 'ai',
    means: 'The text is more than the model can read at once. The request was not charged.',
    todo: 'Pick a model that reads more. When adding a source, split it into smaller files; in Ask, press New conversation; in Save to wiki, save with a model that reads more.' },
  'ai-bad-answer': { section: 'ai',
    means: 'The model answered, but not in a form The Curator could read. That answer is charged.',
    todo: 'Try again; if it repeats, pick a different model.' },
  'ai-provider-error': { section: 'ai',
    means: 'The provider could not complete the request, for another reason.',
    todo: 'Try again in a few minutes, or pick a different model or provider.' },

  // ── Files and folders ──
  'files-not-allowed': { section: 'files',
    means: 'This computer refused access to a file: the folder is read-only, or macOS privacy settings block The Curator.',
    todo: 'Allow The Curator in System Settings › Privacy & Security › Files and Folders, or make the folder writable.' },
  'files-disk-full': { section: 'files',
    means: 'The disk is full.',
    todo: 'Free some space, then try again.' },
  'files-missing': { section: 'files',
    means: 'A file or folder is not where The Curator expects it: moved, renamed, deleted, or not yet downloaded from iCloud or Dropbox.',
    todo: 'Check it is there. If you moved the knowledge folder, choose its new place in Setup › Start.' },
  'files-exists': { section: 'files',
    means: 'Something with that name is already there.',
    todo: 'Choose another name, or move the existing one first.' },
  'files-busy': { section: 'files',
    means: 'A file is in use or still downloading from cloud storage.',
    todo: 'Wait a moment, then try again.' },
  'files-name-too-long': { section: 'files',
    means: 'A file name is longer than this computer allows.',
    todo: 'Use a shorter name.' },
  'files-read-only-disk': { section: 'files',
    means: 'The disk is read-only.',
    todo: 'Choose a knowledge folder on a writable disk in Setup › Start.' },
  'files-wrong-kind': { section: 'files',
    means: 'A folder was expected and a file found, or the other way round, usually after a rename outside The Curator.',
    todo: 'Check the name in the message, then try again.' },

  // ── Choosing a folder on Windows (src/brain/folder-access.js) ──
  'folder-protected-by-windows': { section: 'winfolders',
    means: 'Controlled folder access blocked a save in Documents, Desktop, Pictures, Music or Videos.',
    todo: 'Choose another folder, or allow The Curator in Windows Security.' },
  'folder-not-writable': { section: 'winfolders',
    means: 'The folder is read-only or belongs to someone else.',
    todo: 'Choose a folder you can change.' },
  'folder-cloud-busy': { section: 'winfolders',
    means: 'OneDrive is syncing the folder.',
    todo: 'Wait until it is up to date.' },
  'folder-busy': { section: 'winfolders',
    means: 'Another program has the folder open.',
    todo: 'Close it or wait, then try again.' },
  'folder-cloud-unavailable': { section: 'winfolders',
    means: 'OneDrive is not running or not signed in.',
    todo: 'Start OneDrive, or keep the folder on this device.' },
  'folder-network-unreachable': { section: 'winfolders',
    means: 'The network folder cannot be reached.',
    todo: 'Check the network and the share.' },
  'folder-path-too-long': { section: 'winfolders',
    means: 'The path is too long for Windows.',
    todo: 'Choose a folder nearer the top of the drive.' },
  'folder-drive-root': { section: 'winfolders',
    means: 'A whole drive was chosen, not a folder.',
    todo: 'Create a folder on it and choose that.' },
  'folder-reserved-name': { section: 'winfolders',
    means: 'A name Windows reserves (CON, NUL…) or ending in a dot or space.',
    todo: 'Rename the folder or choose another.' },
  'folder-device-path': { section: 'winfolders',
    means: 'A device path was typed, not a folder.',
    todo: 'Type a path starting with a drive letter.' },
  'folder-inside-app': { section: 'winfolders',
    means: 'The folder is inside the program folder, which updates replace.',
    todo: 'Choose a folder outside it.' },
  'folder-path-long': { section: 'winfolders',
    means: 'A warning: accepted, but the long path can break some Windows programs.',
    todo: 'Move the folder nearer the top of the drive if a page will not open.' },

  // ── Shared Brain ──
  'github-token-rejected': { section: 'sharedbrain',
    means: 'GitHub did not accept the GitHub token this computer uses for this Shared Brain. It has usually expired or been deleted.',
    todo: 'Replace it in Setup › GitHub access, at that Shared Brain’s row (an admin’s, and a member’s, needs Contents: Read and write). Fix in Setup beside the message opens it. You stay a member, and an admin keeps their admin code.' },
  'github-not-found': { section: 'sharedbrain',
    means: 'GitHub cannot find the Shared Brain’s repository, or the GitHub token cannot see it.',
    todo: 'A member asks whoever invited them to check access; an admin checks the repository and the GitHub token on GitHub. If the GitHub token needs changing, replace it in Setup › GitHub access.' },
  'github-busy': { section: 'sharedbrain',
    means: 'GitHub is limiting requests from this GitHub token for now.',
    todo: 'Wait a few minutes, then try again.' },
  'github-unavailable': { section: 'sharedbrain',
    means: 'GitHub is having problems on its side.',
    todo: 'Wait a few minutes, then try again.' },

  // ── Shared Brain: replacing the token ──
  'sharedbrain-token-missing': { section: 'sbtoken',
    means: 'Check and save was pressed with an empty field.',
    todo: 'Paste the new token, then press Check and save.' },
  'sharedbrain-token-invalid': { section: 'sbtoken',
    means: 'What was pasted is not shaped like a GitHub token (often only part of it, or extra text).',
    todo: 'Copy the whole token from GitHub and paste it again.' },
  'sharedbrain-token-not-github': { section: 'sbtoken',
    means: 'This Shared Brain is kept in a folder, not on GitHub, so it has no GitHub token.',
    todo: 'Nothing to do.' },
  'sharedbrain-new-token-rejected': { section: 'sbtoken',
    means: 'GitHub did not accept the new token: it is incomplete, expired or deleted.',
    todo: 'Copy the token again, check its expiry date on GitHub, and try again.' },
  'sharedbrain-new-token-no-access': { section: 'sbtoken',
    means: 'GitHub knows the GitHub token, but it cannot open this Shared Brain’s repository.',
    todo: 'Give the token the repository with Contents: Read and write (fine-grained) or the repo scope (classic). A member also checks they accepted the GitHub invitation.' },
  'sharedbrain-new-token-read-only': { section: 'sbtoken',
    means: 'The new token can read the repository but not write to it, and this connection sends pages (a member’s or an admin’s).',
    todo: 'Give the token Contents: Read and write on the repository, then try again.' },
  'sharedbrain-token-check-rate-limited': { section: 'sbtoken',
    means: 'GitHub is limiting requests from this token, so it could not be checked.',
    todo: 'Wait a few minutes, then try again.' },
  'sharedbrain-token-check-offline': { section: 'sbtoken',
    means: 'The Curator could not reach GitHub to check the new token.',
    todo: 'Check the internet connection, then try again.' },
  'sharedbrain-token-check-failed': { section: 'sbtoken',
    means: 'GitHub answered in a way The Curator did not expect, so the GitHub token was not checked.',
    todo: 'Try again in a minute. If it keeps happening, send the Technical detail line to support.' },
  'sharedbrain-token-save-failed': { section: 'sbtoken',
    means: 'The new token works, but saving it on this computer failed.',
    todo: 'Try again. If it keeps happening, send the Technical detail line to support.' },

  // ── Internet ──
  'network-unreachable': { section: 'network',
    means: 'The Curator could not reach a service it needed (for example GitHub or the update check).',
    todo: 'Check the internet connection, then try again.' },
  'network-certificate': { section: 'network',
    means: 'The service’s security certificate could not be checked, often because of a company network, VPN or security software.',
    todo: 'Try another network.' },

  // ── The Curator itself ──
  'server-unreachable': { section: 'app',
    means: 'The page could not reach The Curator: it is restarting, was closed, or the computer slept.',
    todo: 'Wait a few seconds and try again. If it does not come back, quit The Curator and open it again.' },
  'server-outdated': { section: 'app',
    means: 'The Curator was updated, but the old version is still running.',
    todo: 'Quit The Curator and open it again.' },
  'api-route-missing': { section: 'app',
    means: 'The page asked for something the running version does not have, usually because an older version is still running.',
    todo: 'Quit The Curator and open it again.' },
  'request-failed': { section: 'app',
    means: 'A request came back with no usable answer.',
    todo: 'Try again. If it keeps failing, use Run the check in Settings › General.' },
  'request-too-large': { section: 'app',
    means: 'More was sent in one go than The Curator accepts (50 MB).',
    todo: 'Try a smaller selection.' },
  'request-malformed': { section: 'app',
    means: 'The Curator received a request it could not read.',
    todo: 'Reload the page, then try again.' },
  'internal-error': { section: 'app',
    means: 'Something went wrong inside The Curator (a bug).',
    todo: 'Try again. If it keeps happening, send the Technical detail line to support.' },
};

// ── Updating the Windows app: messages with NO code ─────────────────────────
// The Windows updater's own sentences (desktop/lib/update-plan-win32.js):
// WIN32_UPDATE_FAILURES, shown in Settings › Check for updates when an update
// cannot be prepared or installed, and WIN32_INSTALL_OUTCOMES, shown by the
// update helper (and once more by the app when it next opens) when the
// installer did not finish. They are NOT catalogue codes: the update route
// sends them with a `reason` for the screen's branching, never as a `code`,
// so no "(code: …)" line ever names them and isCatalogueCode stays false for
// them. So they get their own table, keyed by situation, with no code
// column; "What you see" comes from the app's own tables, "When" and "What to
// do" are written here. The run THROWS when a key has no entry or an entry
// names a key the app does not have.
export const UPDATE_ENTRIES = {
  // WIN32_UPDATE_FAILURES
  'no-asset-for-arch': { when: 'The newest release has no Windows installer for this PC', todo: 'Download it from the releases page.' },
  'download-cancelled': { when: 'You cancelled the update', todo: 'Nothing to do; check for updates again when you want it.' },
  'install-dir-not-writable': { when: 'The program folder cannot be written to', todo: 'Run the installer from the releases page, or ask whoever manages the PC.' },
  'internal-error': { when: 'Preparing the update failed for an unexpected reason', todo: 'Try again, or download the update from the releases page.' },
  'not-installed-copy': { when: 'This copy was not set up with the installer', todo: 'Install The Curator with the installer from the releases page.' },
  'install-per-machine': { when: 'The Curator is installed for every user of the PC', todo: 'Run the installer as an administrator, or ask whoever manages the PC.' },
  'install-path-unsupported': { when: 'The Curator runs from a network folder or an unusual place', todo: 'Install it on this PC with the installer from the releases page.' },
  'digest-missing': { when: 'GitHub published no checksum for the download', todo: 'Download the installer from the releases page.' },
  'installer-check-failed': { when: 'The downloaded installer could not be checked', todo: 'Try again, or download the installer from the releases page.' },
  'helper-unavailable': { when: 'Windows (usually a policy on a managed PC) would not run the update’s last step', todo: 'Download the installer from the releases page and run it.' },
  'in-use-by-ai-app': { when: 'An agent harness such as Claude Desktop is connected to The Curator', todo: 'Quit that app and choose Install update again, or choose Close the connection and update.' },
  'in-use-other': { when: 'Another copy of The Curator is running', todo: 'Quit the other copy, then choose Install update again.' },
  // WIN32_INSTALL_OUTCOMES
  'exe-in-use': { when: 'After an update: an agent harness was still using The Curator', todo: 'Quit that app, open The Curator and choose Install update again.' },
  'app-did-not-quit': { when: 'After an update: The Curator did not close in time', todo: 'Quit The Curator, open it again and choose Install update.' },
  'installer-changed': { when: 'After an update: the installer changed after it was checked', todo: 'Check for updates again.' },
  'installer-failed': { when: 'After an update: the installer did not finish', todo: 'Run the installer again (the helper offers to), or download it. Your knowledge folder, API keys and settings are safe.' },
  'installer-timeout': { when: 'After an update: the installer took too long', todo: 'If The Curator does not open, run the installer again. Your knowledge folder, API keys and settings are safe.' },
  'not-updated': { when: 'After an update: The Curator is still on the previous version', todo: 'Check for updates again, or download the installer.' },
};
const UPDATE_SOURCES = { ...WIN32_UPDATE_FAILURES, ...WIN32_INSTALL_OUTCOMES };
const UPDATES_TITLE = 'Updating the Windows app';
const LLM_UPDATES_ANSWER = 'They carry no code; each says what happened and the next step. Most often: an agent harness such as Claude Desktop, or another copy of The Curator, is using the app, so quit it and choose Install update again (or choose Close the connection and update); otherwise run the installer from the releases page. An update never touches notes, keys or settings: they live outside the program folder. Every message: https://github.com/talirezun/the-curator/blob/main/docs/errors.md#updating-the-windows-app';
const UPDATES_INTRO = 'Messages in the Windows app when an update cannot be prepared or installed (Settings › General › Check for updates, and Help › Check for Updates), and the ones shown after the installer ran. They carry no code: each says what happened and what to do. Your knowledge folder, API keys and settings are kept outside the program folder, so an update never touches them.';

// ── Checks ──────────────────────────────────────────────────────────────────
export function catalogueProblems() {
  const problems = [];
  for (const k of Object.keys(UPDATE_SOURCES)) {
    if (!UPDATE_ENTRIES[k]) problems.push(`no update entry for ${k}`);
  }
  for (const [k, e] of Object.entries(UPDATE_ENTRIES)) {
    if (!Object.prototype.hasOwnProperty.call(UPDATE_SOURCES, k)) problems.push(`update entry for ${k}, which the Windows updater does not have`);
    if (!e.when || !e.todo) problems.push(`${k}: when and todo are both required`);
  }
  const sectionIds = new Set(SECTIONS.map((s) => s[0]));
  for (const code of CATALOGUE_CODES) {
    if (!ENTRIES[code]) problems.push(`no entry for catalogue code ${code}`);
  }
  for (const [code, e] of Object.entries(ENTRIES)) {
    if (!CATALOGUE_CODES.includes(code)) problems.push(`entry for ${code}, which is not a catalogue code`);
    if (!sectionIds.has(e.section)) problems.push(`${code}: unknown section ${e.section}`);
    if (!e.means || !e.todo) problems.push(`${code}: means and todo are both required`);
  }
  return problems;
}

// ── Rendering ───────────────────────────────────────────────────────────────
function cell(s) { return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' '); }

function seenCell(code) {
  return sentencesFor(code).map((s, i) => (i === 0 ? cell(s.text) : `<br><br>*${s.label}:* ${cell(s.text)}`)).join('');
}

/** Codes in page order: by section, then in the order ENTRIES lists them. */
export function codesInOrder() {
  const out = [];
  for (const [id] of SECTIONS) {
    for (const code of Object.keys(ENTRIES)) if (ENTRIES[code].section === id && CATALOGUE_CODES.includes(code)) out.push(code);
  }
  return out;
}

export function renderDocsRegion() {
  const lines = [BEGIN, '<!-- Generated by scripts/build-error-catalogue.mjs from the app\'s own sentences. Do not edit by hand: run `node scripts/build-error-catalogue.mjs`. -->', ''];
  for (const [id, title, intro] of SECTIONS) {
    lines.push(`## ${title}`, '', intro, '');
    lines.push('| Code | What you see | What it means | What to do |', '|---|---|---|---|');
    for (const code of codesInOrder()) {
      const e = ENTRIES[code];
      if (e.section !== id) continue;
      lines.push(`| \`${code}\` | ${seenCell(code)} | ${cell(e.means)} | ${cell(e.todo)} |`);
    }
    lines.push('');
  }
  lines.push(`## ${UPDATES_TITLE}`, '', UPDATES_INTRO, '');
  lines.push('| When | What you see |', '|---|---|');
  for (const [k, e] of Object.entries(UPDATE_ENTRIES)) lines.push(`| ${cell(e.when)} | ${cell(UPDATE_SOURCES[k])} |`);
  lines.push('');
  lines.push(END);
  return lines.join('\n');
}

const LLM_HEADINGS = {
  sync: 'What do the Backup error codes mean?',
  token: 'What do the error codes mean when I replace the GitHub token for Backup?',
  ai: 'What do the AI provider error codes mean?',
  files: 'What do the file and folder error codes mean?',
  winfolders: 'What do the Windows folder error codes mean?',
  sharedbrain: 'What do the Shared Brain error codes mean?',
  sbtoken: 'What do the error codes mean when I replace the GitHub token for a Shared Brain?',
  network: 'What do the internet connection error codes mean?',
  app: 'What do the error codes about The Curator itself mean?',
};

export function renderLlmRegion() {
  const lines = [BEGIN, ''];
  for (const [id] of SECTIONS) {
    lines.push(`## ${LLM_HEADINGS[id]}`, '', '| Code | What it means | What to do |', '|---|---|---|');
    for (const code of codesInOrder()) {
      const e = ENTRIES[code];
      if (e.section !== id) continue;
      lines.push(`| ${code} | ${cell(e.means)} | ${cell(e.todo)} |`);
    }
    lines.push('');
  }
  // One paragraph, not the table: the assistant's copy is budgeted
  // (scripts/test-public-knowledge.js), and the full list is one link away.
  lines.push('## What do the Windows app\'s update messages mean?', '', LLM_UPDATES_ANSWER, '');
  lines.push(END);
  return lines.join('\n');
}

/** Replace the marked region of `text` with `region`; throws without exactly one pair of markers. */
export function spliceRegion(text, region) {
  const b = text.indexOf(BEGIN);
  const e = text.indexOf(END);
  if (b < 0 || e < 0 || e < b || text.indexOf(BEGIN, b + 1) >= 0 || text.indexOf(END, e + 1) >= 0) {
    throw new Error('build-error-catalogue: the page needs exactly one begin and one end marker');
  }
  return text.slice(0, b) + region + text.slice(e + END.length);
}

/** {docs, llm}: the page texts as they should be. */
export function expectedPages() {
  const problems = catalogueProblems();
  if (problems.length) throw new Error('build-error-catalogue: ' + problems.join('; '));
  return {
    docs: spliceRegion(readFileSync(DOCS_PAGE, 'utf8'), renderDocsRegion()),
    llm: spliceRegion(readFileSync(LLM_PAGE, 'utf8'), renderLlmRegion()),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const check = process.argv.includes('--check');
  const want = expectedPages();
  const stale = [];
  for (const [file, text] of [[DOCS_PAGE, want.docs], [LLM_PAGE, want.llm]]) {
    if (readFileSync(file, 'utf8') === text) continue;
    stale.push(path.relative(ROOT, file));
    if (!check) writeFileSync(file, text);
  }
  if (check) {
    if (stale.length) { console.error('Out of date: ' + stale.join(', ') + '. Run node scripts/build-error-catalogue.mjs'); process.exit(1); }
    console.log('The error catalogue is up to date.');
  } else {
    console.log(stale.length ? 'Rewrote: ' + stale.join(', ') : 'Already up to date.');
  }
}

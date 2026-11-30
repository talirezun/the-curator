// views/sync/model.js — the Sync page's WORDS and FIGURES, as plain data
// (phase 5 of the Simple/Pro redesign, CONTRACT-sync-v480).
//
// PURE and DOM-free: every function takes readings (GET /api/sync/status,
// /remote-status, /pending, the domain list, the Shared Brain summary) and
// returns strings and plain objects. views/sync/page.js draws them from the
// kit; views/sync.js gathers the readings and wires the presses.
// scripts/test-sync-page.js runs this in plain Node.
//
// ── HONESTY RULES THIS FILE KEEPS ───────────────────────────────────────────
//   · A count that could not be taken is SAID so, never drawn as 0: the local
//     count (changesCount null → "could not be counted") and the incoming one
//     (behindFiles null → "could not be checked") — the v3.9.0 ring rule.
//   · "Last synced" is the RECORDED time of the last good exchange (v3.72.1);
//     null is "no sync recorded yet on this computer", never "never".
//   · The incoming count is as of its check, and says when ("checked 4
//     minutes ago"): it is a cached reading, not a live one.

import { fmtCount, fmtAge } from '../../shared/format.js';

/** The tab strip's id prefix (`synt-tab-now`, `synt-panel-now`). */
export const SYNC_TABS_ID = 'synt';

/** Simple draws one panel and no strip; Pro adds Changes and Connection. */
export const SYNC_TAB_ITEMS = Object.freeze([
  Object.freeze({ id: 'now', label: 'Now' }),
  Object.freeze({ id: 'changes', label: 'Changes', pro: true }),
  Object.freeze({ id: 'connection', label: 'Connection', pro: true }),
]);

/** The one quiet line under the panel in Simple (proposal (c)1 and (c)9). */
export const MORE_IN_PRO_LINE = 'More in Pro: Push only and Pull only, changes by domain, the list of files.';

/** Said beside the actions in both modes: the app cannot undo a sync (v3.71.1). */
export const SYNC_UNDO_NOTE = 'The Curator has no revert control. A git client pointed at your knowledge folder can undo a sync.';
/** Where the two connection actions live, said under the undo note. */
export const MENU_NOTE = 'Replace token and Disconnect are in “···”.';

/** One sentence per Pro tab. Explanation only. */
export const TAB_LEDES = Object.freeze({
  changes: 'What the next sync sends and brings in, by domain and by file.',
  connection: 'The repository this folder is backed up to, and how.',
});

/** The token fact: true, and all the app knows (GitHub sends no expiry to it). */
export const TOKEN_FACT = 'Saved on this computer. GitHub does not tell The Curator when it expires.';

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const files = (k) => fmtCount(k) + ' file' + (k === 1 ? '' : 's');

/** "https://github.com/you/repo(.git)" → "github.com/you/repo". PURE. */
export function repoShown(url) {
  if (typeof url !== 'string' || !url.trim()) return 'your GitHub repository';
  let s = url.trim().replace(/^[a-z]+:\/\//i, '').replace(/^[^@/]+@/, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  if (/^git@/i.test(url.trim())) s = url.trim().replace(/^git@/i, '').replace(':', '/').replace(/\.git$/i, '');
  return s || 'your GitHub repository';
}

/** The local count: files here whose current version is not on GitHub. */
export function upCount(status) { return n(status && status.changesCount); }
/** Of those, the ones already in a commit that was never pushed. */
export function inCommitsCount(status) {
  const all = upCount(status);
  const unc = n(status && status.uncommittedCount);
  if (all === null || unc === null) return null;
  return Math.max(0, all - unc);
}
/**
 * The incoming count, or null when it could not be checked (or has not been
 * read yet: `remote` null). Never 0 for "unknown".
 */
export function downCount(remote) {
  if (!remote || remote.remoteChecked !== true) return null;
  return n(remote.behindFiles);
}

/** "2 hours ago" / "just now" from an ISO stamp; null when there is none. */
export function ageOf(iso, now) {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return fmtAge(t, now);
}

/**
 * THE ONE STATUS SENTENCE.
 *   "Backed up to github.com/you/knowledge-backup. Last synced 2 hours ago.
 *    22 changes here are not on GitHub yet; 3 on GitHub are not here yet."
 */
export function statusSentence({ status, remote, remoteLoading }, now) {
  const s = status || {};
  const parts = ['Backed up to ' + repoShown(s.repoUrl) + '.'];
  const age = ageOf(s.lastSync, now);
  parts.push(age ? 'Last synced ' + age + '.' : 'No sync recorded yet on this computer.');
  const up = upCount(s);
  const down = downCount(remote);
  const upWords = up === null
    ? 'The changes here could not be counted'
    : up === 0 ? 'Everything here is on GitHub'
      : fmtCount(up) + (up === 1 ? ' change here is' : ' changes here are') + ' not on GitHub yet';
  let downWords;
  if (down !== null) {
    downWords = down === 0 ? 'nothing new on GitHub' : fmtCount(down) + ' on GitHub ' + (down === 1 ? 'is' : 'are') + ' not here yet';
  } else if (!remote) {
    // Not read yet: said as such, never as a failure (phase 5 e2e).
    downWords = remoteLoading ? 'checking GitHub for changes' : 'GitHub not checked yet';
  } else {
    downWords = 'GitHub could not be checked for changes';
  }
  parts.push(upWords + '; ' + downWords + '.');
  return parts.join(' ');
}

/**
 * The files changed here that Sync never sends (a credential-shaped name, a
 * plugin settings file holding a key): NOT in any count — one rule for the
 * sentence, Up, Pro's Up and By domain — but said (sync fix round, audit 5).
 */
export function heldBackCount(status) { return n(status && status.heldBack); }
export function heldBackWords(k) {
  return k ? fmtCount(k) + (k === 1 ? ' file looks like a key or password, so Sync never sends it' : ' files look like keys or passwords, so Sync never sends them') : '';
}

/** The Up row. */
export function upRow(status) {
  const up = upCount(status);
  const committed = inCommitsCount(status);
  const held = heldBackCount(status);
  let meta;
  if (up === null) meta = 'The files changed here could not be counted';
  else if (up === 0) meta = 'Nothing changed here since the last sync';
  else meta = files(up) + ' changed here since the last sync' + (committed ? ' (' + fmtCount(committed) + ' in commits not yet pushed)' : '');
  if (up !== null && held) meta += ' · ' + heldBackWords(held);
  return {
    id: 'up', title: 'Up · this computer → GitHub', meta,
    status: up === null ? { kind: 'unknown' } : up === 0 ? { kind: 'ready' } : { kind: 'needs-you', count: up, label: 'to send' },
  };
}

/** The Down row. `remote` null + `loading` = not read yet. */
export function downRow(remote, loading, now) {
  const down = downCount(remote);
  const checked = remote && ageOf(remote.checkedAt, now);
  let meta;
  if (down === null) {
    if (!remote) meta = loading ? 'Checking GitHub…' : 'Not checked yet';
    else meta = 'Could not be checked' + (remote && typeof remote.remoteError === 'string' && remote.remoteError ? ': ' + remote.remoteError : '') + (checked ? ' · tried ' + checked : '');
  } else if (down === 0) {
    meta = 'Nothing new on GitHub' + (checked ? ' · checked ' + checked : '');
  } else {
    meta = files(down) + ' changed on another computer' + (checked ? ' · checked ' + checked : '');
  }
  return {
    id: 'down', title: 'Down · GitHub → this computer', meta,
    // Zero, checked: "Nothing new" (screen review 1), never a bare "Ready".
    status: down === null ? { kind: 'unknown' } : down === 0 ? { kind: 'ready', label: 'Nothing new' } : { kind: 'needs-you', count: down, label: 'to bring in' },
  };
}

/** The Shared Brain row: separate from this backup; its lines come from sync.js's sharedBrainRowLines. */
export function sharedBrainRow(lines) {
  const list = Array.isArray(lines) ? lines.filter((l) => typeof l === 'string' && l) : [];
  return { id: 'shared', title: 'Shared Brain', meta: 'Separate from this backup — ' + (list.length ? list.join(' · ') : 'nothing to report') };
}

/** Pro's figure strip: Not on GitHub · In commits · Not here yet · Last synced · Domains. */
export function syncTiles({ status, remote, domains }, now) {
  const up = upCount(status);
  const committed = inCommitsCount(status);
  const down = downCount(remote);
  const checked = remote && ageOf(remote.checkedAt, now);
  const last = ageOf(status && status.lastSync, now);
  const nd = Array.isArray(domains) ? domains.length : null;
  return [
    { label: 'Not on GitHub', value: up === null ? 'unknown' : fmtCount(up), sub: 'files changed here' },
    { label: 'In commits', value: committed === null ? 'unknown' : fmtCount(committed), sub: 'committed, not pushed' },
    { label: 'Not here yet', value: down === null ? 'unknown' : fmtCount(down), sub: down === null ? 'could not be checked' : 'on GitHub' + (checked ? ' · checked ' + checked : '') },
    { label: 'Last synced', value: last || 'not recorded', sub: 'from this computer' },
    { label: 'Domains', value: nd === null ? 'unknown' : fmtCount(nd), sub: 'in this backup' },
  ];
}

/** The top folder a pending path belongs to, as a reader names it. */
export function domainWord(d) { return d ? d : 'top level'; }

/**
 * By domain: one row per domain in the folder or in either list, Up and Down.
 * Down is null for every row when the incoming count is unknown.
 */
export function byDomainRows({ domains, pending, remote }) {
  const up = (pending && pending.up && pending.up.byDomain) || {};
  const downKnown = downCount(remote) !== null || (pending && pending.down && typeof pending.down.total === 'number');
  const down = (pending && pending.down && pending.down.byDomain) || (remote && remote.byDomain) || {};
  const names = new Set();
  for (const d of Array.isArray(domains) ? domains : []) if (typeof d === 'string') names.add(d);
  for (const d of Object.keys(up)) names.add(d);
  for (const d of Object.keys(down)) names.add(d);
  return [...names].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b))).map((d) => ({
    domain: d,
    up: pending && pending.up ? (up[d] || 0) : null,
    down: downKnown ? (down[d] || 0) : null,
  }));
}

/** The words of a change kind. */
export const CHANGE_WORDS = Object.freeze({ new: 'new', changed: 'changed', deleted: 'deleted', renamed: 'renamed' });

/** How many files the Files table shows before Show all. */
export const FILES_WINDOW = 50;

/**
 * The Files table's rows for a direction, filtered, windowed.
 *   → { rows: [{path, change, domain}], shown, matched, total, truncated, more }
 */
export function fileRows({ pending, dir, filter, all }) {
  const side = pending && pending[dir === 'down' ? 'down' : 'up'];
  const list = side && Array.isArray(side.files) ? side.files : [];
  const q = typeof filter === 'string' ? filter.trim().toLowerCase() : '';
  const matched = q ? list.filter((f) => String(f.path).toLowerCase().includes(q)) : list;
  const shownList = all ? matched : matched.slice(0, FILES_WINDOW);
  return {
    rows: shownList.map((f) => ({ path: f.path, change: CHANGE_WORDS[f.change] || 'changed', domain: domainWord(f.domain) })),
    shown: shownList.length,
    matched: matched.length,
    listed: list.length,
    total: side && typeof side.total === 'number' ? side.total : null,
    truncated: !!(side && side.truncated),
    // Down: counted, never named (a credential-shaped name on GitHub).
    unnamed: side && typeof side.unnamed === 'number' ? side.unnamed : 0,
    // Up: never sent, never counted, said.
    heldBack: dir === 'down' ? 0 : (side && typeof side.heldBack === 'number' ? side.heldBack : (pending && typeof pending.heldBack === 'number' ? pending.heldBack : 0)),
    more: matched.length - shownList.length,
  };
}

/** "Showing 4 of 22" and why a list is shorter than its count. */
export function filesShownLine(fr, filter) {
  if (!fr) return '';
  const q = typeof filter === 'string' && filter.trim();
  if (q) return 'Showing ' + fmtCount(fr.shown) + ' of ' + fmtCount(fr.matched) + ' matching “' + q + '”';
  const of = fr.total !== null ? fr.total : fr.listed;
  let s = 'Showing ' + fmtCount(fr.shown) + ' of ' + fmtCount(of);
  if (fr.truncated) s += ' · the list stops at ' + fmtCount(fr.listed) + ' files; the counts are complete';
  if (fr.unnamed) s += ' · ' + fmtCount(fr.unnamed) + (fr.unnamed === 1 ? ' file has a name that looks like a key or password, so it is counted but not named' : ' files have names that look like keys or passwords, so they are counted but not named');
  if (fr.heldBack) s += ' · not counted: ' + heldBackWords(fr.heldBack);
  return s;
}

/**
 * Split an error or outcome sentence into a short title and the rest, so a
 * notice's title is its first sentence and nothing is dropped. PURE.
 */
export function splitFirstSentence(text) {
  const t = typeof text === 'string' ? text.trim() : '';
  const m = /^([\s\S]+?[.!?])\s+([\s\S]+)$/.exec(t);
  return m ? { title: m[1], line: m[2] } : { title: t, line: '' };
}

/** The error contract's support line: "<detail> (code: x)", or the code alone. */
export function supportLine(detail, code) {
  const d = typeof detail === 'string' && detail.trim() ? detail.trim() : '';
  const c = typeof code === 'string' && code.trim() ? code.trim() : '';
  if (d && c) return d + ' (code: ' + c + ')';
  return d || (c ? 'code: ' + c : '');
}

/** The not-connected header sentence. */
export const NOT_CONNECTED_SENTENCE = 'Not connected. Back up your knowledge folder to a private GitHub repository.';
/** The header sentence when the status could not be read (audit M1). */
export const STATUS_UNREAD_SENTENCE = 'The sync status could not be read.';

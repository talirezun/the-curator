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

import { fmtCount, fmtAgeSkew, fmtSize, withAge } from '../../shared/format.js';
import { AUTO_BACKUP } from '../../shared/words.js';
import { tokenLine } from '../setup/github.js';
import { FIX_IN_SETUP } from '../projects/doors.js';
import { SEE_WHICH_FILES, SHOW_IN_FINDER, SHOW_IN_EXPLORER, COPY_THE_LIST, FIX_GARBLED_NAMES, SAVES_WAITING, SENT_SINCE_LAST_BACKUP } from '../../shared/verbs.js';

/** The tab strip's id prefix (`synt-tab-now`, `synt-panel-now`). */
export const SYNC_TABS_ID = 'synt';

/** Simple draws one panel and no strip; Pro adds Changes and Connection. */
export const SYNC_TAB_ITEMS = Object.freeze([
  Object.freeze({ id: 'now', label: 'Now' }),
  Object.freeze({ id: 'changes', label: 'Changes', pro: true }),
  Object.freeze({ id: 'connection', label: 'Connection', pro: true }),
]);

/** The one quiet line under the panel in Simple (proposal (c)1 and (c)9). */
export const MORE_IN_PRO_LINE = 'More in Pro: Send only and Get only, changes by domain, the list of files.';

/** Said beside the actions in both modes: the app cannot undo a sync (v3.71.1). */
export const SYNC_UNDO_NOTE = 'The Curator has no revert control. A git client pointed at your knowledge folder can undo a backup.';
/** Where the two connection actions live, said under the undo note. */
export const MENU_NOTE = 'Disconnect is in “···”.';

/** One sentence per Pro tab. Explanation only. */
export const TAB_LEDES = Object.freeze({
  changes: 'What the next backup sends and brings in, by domain and by file.',
  connection: 'The repository this folder is backed up to, and how.',
});

/** The token in one line: "works · 8 months left · on this computer only" (v4.20.0). PURE. */
export const tokenFact = (f, now) => tokenLine({ state: f && f.token, endsAt: f && f.tokenEndsAt }, now);
/** Its one place: Setup › GitHub access, at Backup's row. */
export const TOKEN_DOOR = Object.freeze({ section: 'github', flow: 'github-token', args: Object.freeze({ row: 'backup' }) });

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
  // Never "dated ahead" (D1): a time ahead of now — another computer's
  // clock — reads "just now".
  return fmtAgeSkew(t, now);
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
  parts.push(age ? 'Last backed up ' + age + '.' : 'No backup recorded yet on this computer.');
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
  return k ? fmtCount(k) + (k === 1 ? ' file looks like a key or password, so Backup never sends it' : ' files look like keys or passwords, so Backup never sends them') : '';
}

/** The Up row. */
export function upRow(status) {
  const up = upCount(status);
  const committed = inCommitsCount(status);
  const held = heldBackCount(status);
  let meta;
  if (up === null) meta = 'The files changed here could not be counted';
  else if (up === 0) meta = 'Nothing changed here since the last backup';
  else meta = files(up) + ' changed here since the last backup' + (committed ? ' (' + fmtCount(committed) + ' in commits not yet pushed)' : '');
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
    { label: 'Last backed up', value: last || 'not recorded', sub: 'from this computer' },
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
export const STATUS_UNREAD_SENTENCE = 'The Backup status could not be read.';

// ═══════════════════════════════════════════════════════════════════════════
//  v4.12.0 "computers" — THE BACKUP PAGE (C-9 · C-10 · C-11 · C-12)
// ═══════════════════════════════════════════════════════════════════════════
// Question: "Is everything safe, on every computer?" Simple: the headline →
// the glance (This computer ⇄ GitHub ⇄ each other computer) → the needs →
// three rows (Changes only when there are changes · the original files ·
// Connection) → drawers. Pro adds the tabs Now · Changes · Connection, each
// only when it holds something. Readings: GET /api/sync/overview (the page's
// one read), /api/sync/originals, /api/computers; until they answer, the
// facts fall back to /api/sync/status and /remote-status (never a guess: a
// count that is not there is null and said so).
//
// THE HEADLINE RULE (C-11): never "Everything is backed up" while original
// files are only on this computer — "Your wiki is backed up. 97 original
// files (412 MB) are only on this computer." Only a MEASURED zero of
// originals may say everything.

// The page's words (CONTRACT §9): the new verbs come from shared/verbs.js,
// ONE place for each word; DISCONNECT is this page's own.
export const BACKUP_VERBS = Object.freeze({
  SEE_WHICH_FILES,
  SHOW_IN_FINDER,
  SHOW_IN_EXPLORER,
  COPY_THE_LIST,
  DISCONNECT: 'Disconnect…',
});
export { FIX_GARBLED_NAMES };

/** A change here not on GitHub for this long is a need (C-10; mirrors backup-needs.js STALE_MS). */
export const STALE_DAYS = 3;
const STALE_MS = STALE_DAYS * 24 * 60 * 60 * 1000;
const plural = (k, one, many) => fmtCount(k) + ' ' + (k === 1 ? one : many);

/**
 * The page's facts, one object, from whatever readings have landed. PURE.
 *   r = { status, remote, overview, originals, computers }
 */
export function backupFacts(r) {
  const x = r || {};
  const st = x.status || {};
  const ov = x.overview && x.overview.ok !== false && x.overview.configured === true ? x.overview : null;
  const tc = (ov && ov.thisComputer) || {};
  const comp = x.computers && x.computers.ok !== false ? x.computers : null;
  const og = x.originals && x.originals.ok !== false ? x.originals : null;
  const rem = (ov && ov.remote) || null;
  // v4.12.1 (owner F1): the count is the STATUS reading's — the one the rail
  // and Home draw (shared/sync-status.js) — whenever it has one; the
  // overview's own copy only before it lands. One fact, one number.
  const pending = st.configured === true && upCount(st) !== null ? upCount(st) : ov ? n(tc.pending) : upCount(st);
  const incoming = rem ? n(rem.incoming) : downCount(x.remote);
  const needs = Array.isArray(ov && ov.needs) ? ov.needs : Array.isArray(st.needs) ? st.needs : [];
  let originals = null;
  if (ov && ov.headline && ov.headline.originals && n(ov.headline.originals.count) !== null) {
    originals = { count: ov.headline.originals.count, bytes: n(ov.headline.originals.bytes) };
  } else if (og && n(og.count) !== null) {
    originals = { count: og.count, bytes: n(og.bytes) };
  }
  const thisName = (typeof tc.name === 'string' && tc.name) || (comp && comp.thisComputer && comp.thisComputer.name) || null;
  const others = Array.isArray(ov && ov.others) ? ov.others : Array.isArray(comp && comp.others) ? comp.others : [];
  const tok = ov && ov.token && typeof ov.token.state === 'string' ? ov.token.state : 'unknown';
  return {
    configured: st.configured === true || (ov ? true : false),
    pending,
    pendingDomains: Array.isArray(tc.pendingDomains) ? tc.pendingDomains.filter((d) => d && typeof d.domain === 'string' && n(d.count) !== null) : [],
    oldestPendingAt: typeof tc.oldestPendingAt === 'string' ? tc.oldestPendingAt : null,
    lastBackupAt: (typeof tc.lastBackupAt === 'string' && tc.lastBackupAt) || (typeof st.lastSync === 'string' && st.lastSync) || null,
    thisName,
    thisKey: (typeof tc.key === 'string' && tc.key) || (comp && comp.thisComputer && comp.thisComputer.key) || null,
    incoming,
    incomingCheckedAt: (rem && rem.incomingCheckedAt) || (x.remote && x.remote.checkedAt) || null,
    incomingFrom: rem && Array.isArray(rem.incomingFrom) ? rem.incomingFrom.filter((k) => typeof k === 'string') : [],
    repo: (rem && typeof rem.repo === 'string' && rem.repo) || repoShown(st.repoUrl),
    branch: (rem && typeof rem.branch === 'string' && rem.branch) || 'main',
    remoteDomains: rem ? n(rem.domains) : null,
    remoteFiles: rem ? n(rem.files) : null,
    remotePrivate: rem && typeof rem.private === 'boolean' ? rem.private : null,
    others: others.filter((o) => o && typeof o.name === 'string' && o.name),
    token: tok === 'works' || tok === 'refused' ? tok : 'unknown',
    tokenEndsAt: ov && ov.token && typeof ov.token.endsAt === 'string' ? ov.token.endsAt : null,
    tokenCheckedAt: ov && ov.token && typeof ov.token.checkedAt === 'string' ? ov.token.checkedAt : null,
    needs: needs.filter((d) => d && typeof d.id === 'string'),
    // Fix round 3 (R6): the needs could not be read (the server failed
    // closed) — "can't check now", never a green "Backed up" (Home's rule).
    needsUnknown: ov ? ov.needsUnknown === true : st.needsUnknown === true,
    // C-11 / P7-10: Back up now is the primary only when there is something
    // to send or a need. The server decides (`primary`); before it answers,
    // the same rule over what is known.
    primary: ov ? (ov.primary === 'back-up-now' ? 'back-up-now' : null)
      : ((pending !== null && pending > 0) || needs.length ? 'back-up-now' : null),
    originals,
    // The server's one answer to "is the wiki backed up?" (pending 0, no
    // need, nothing held back); null before /overview answers (audit F2).
    wikiBackedUp: ov && ov.headline && typeof ov.headline.wikiBackedUp === 'boolean' ? ov.headline.wikiBackedUp : null,
    folder: (typeof st.workTreeShown === 'string' && st.workTreeShown) || (typeof st.workTree === 'string' && st.workTree) || null,
    report: ov && ov.report ? ov.report : null,
    // Files Sync never sends (a credential-shaped name): said, never counted.
    heldBack: heldBackCount(st),
  };
}

/** A pending change here is stale (◆) only from the server's need, never guessed here. */
function staleNeed(f) { return f.needs.find((d) => d.id === 'stale-changes') || null; }

/**
 * THE HEADLINE. → { lead, rest } ("Your wiki is backed up." + "97 original
 * files (412 MB) are only on this computer."). PURE.
 */
export function backupHeadline(f) {
  if (!f || f.pending === null) return { lead: 'The changes here could not be counted.', rest: '' };
  if (f.pending > 0) {
    return { lead: plural(f.pending, 'change', 'changes'), rest: (f.pending === 1 ? 'on this computer is' : 'on this computer are') + ' not backed up.' };
  }
  if (!f.lastBackupAt) return { lead: 'Not backed up yet.', rest: 'Back up now sends this computer’s wiki to GitHub.' };
  // NEVER "backed up" above a need or a held-back file (audit F2): the
  // headline says the first need in its own words; the server's
  // wikiBackedUp === false wins over a pending of 0.
  const needs = Array.isArray(f.needs) ? f.needs : [];
  if (needs.length) {
    const first = needItems(f)[0];
    return { lead: 'Backup needs you.', rest: first ? first.reason.replace(/\.?$/, '.') : '' };
  }
  // Fix round 3 (R6): the needs could not be read — never "backed up".
  if (f.needsUnknown) return { lead: 'Can’t check the backup now.', rest: '' };
  if (f.heldBack) {
    return { lead: plural(f.heldBack, 'file is', 'files are') + ' not backed up.',
      rest: (f.heldBack === 1 ? 'It looks like a key or password, so it is never sent.' : 'They look like keys or passwords, so they are never sent.') };
  }
  if (f.wikiBackedUp === false) return { lead: 'Not everything is backed up.', rest: '' };
  const o = f.originals;
  // Only a MEASURED zero of originals may say everything (C-11).
  if (o && o.count === 0) return { lead: 'Everything is backed up.', rest: '' };
  if (o && o.count > 0) {
    return {
      lead: 'Your knowledge is backed up.',
      rest: plural(o.count, 'original file', 'original files') + (o.bytes !== null ? ' (' + fmtSize(o.bytes) + ')' : '')
        + (o.count === 1 ? ' is' : ' are') + ' only on this computer.',
    };
  }
  return { lead: 'Your knowledge is backed up.', rest: '' };
}

/** The other computer a key names, or null. */
function otherByKey(f, key) { return f.others.find((o) => o.key === key) || null; }

/** The names that sent the incoming changes ("MacBook Pro"), or ''. */
export function incomingFromWords(f) {
  const names = f.incomingFrom.map((k) => otherByKey(f, k)).filter(Boolean).map((o) => o.name);
  if (!names.length) return '';
  return names.length <= 2 ? names.join(' and ') : names.slice(0, 2).join(', ') + ' and ' + (names.length - 2) + ' more';
}

/**
 * THE GLANCE: this computer ⇄ GitHub ⇄ each other computer. PURE.
 * Each node: { id, name, tag?, mark: {kind, word}, sub }; each edge:
 * { up?, down?, top?, bottom?, tone: 'need'|'wait'|'done'|'unknown' }.
 */
export function glanceModel(f, now, { pro = false } = {}) {
  const stale = !!staleNeed(f);
  const last = ageOf(f.lastBackupAt, now);
  const nDom = f.pendingDomains.length;
  let thisMark;
  let thisSub;
  if (f.pending === null) { thisMark = { kind: 'unknown', word: 'Changes not counted' }; thisSub = 'its changes could not be counted'; }
  else if (f.pending > 0) {
    thisMark = { kind: stale ? 'needs-you' : 'waiting', word: plural(f.pending, 'change', 'changes') + ' waiting' };
    thisSub = (last ? withAge('last backup', last) : 'no backup yet') + (nDom ? ' · in ' + plural(nDom, 'domain', 'domains') : '');
  } else if (!f.lastBackupAt) { thisMark = { kind: 'off', word: 'Not backed up yet' }; thisSub = 'nothing from here is on GitHub yet'; }
  // R6 (fix round 2): beside a need (or a held-back file) the node says
  // "Last backup ‹age›" — Home's one wording — never a green "Backed up".
  else if (f.needs.length || f.heldBack) { thisMark = { kind: 'waiting', word: withAge('Last backup', last) }; thisSub = 'nothing changed since'; }
  // Fix round 3 (R6): the needs could not be read — Home's words, a neutral
  // unknown mark, never a green "Backed up".
  else if (f.needsUnknown) { thisMark = { kind: 'unknown', word: withAge('Last backup', last) }; thisSub = 'can’t check now'; }
  else { thisMark = { kind: 'ready', word: withAge('Backed up', last) }; thisSub = 'nothing changed since'; }
  if (f.heldBack) thisSub += ' · ' + heldBackWords(f.heldBack);
  const ghBits = [];
  if (f.remoteDomains !== null) ghBits.push(plural(f.remoteDomains, 'domain', 'domains'));
  // H6 (fix round 2): GitHub's FILE count is Pro's (it jumps by more than the
  // changes sent, so beside "15 changes" it read as a second unit).
  if (f.remoteFiles !== null && pro) ghBits.push(plural(f.remoteFiles, 'file', 'files'));
  if (f.remotePrivate === true) ghBits.push('private');
  const thisName = f.thisName || 'This computer';
  const others = f.others.map((o) => {
    const known = o.lastBackupKnown !== false && typeof o.lastBackupAt === 'string';
    const age = known ? ageOf(o.lastBackupAt, now) : null;
    const old = known && Number.isFinite(Date.parse(o.lastBackupAt)) && now - Date.parse(o.lastBackupAt) >= STALE_MS;
    const fromIt = f.incomingFrom.indexOf(o.key) !== -1;
    // Fix round 2 (H2), reworded in fix round 3: the link GitHub → that
    // computer says what was SENT since its newest backup commit ("16 sent
    // since MacBook Pro's last backup"). Never "waiting for it": a backup
    // that only RECEIVES makes no commit, so it may already have them. H3:
    // what comes HERE from it is the Mac mini link's "↓ N to bring in" —
    // never repeated on this side. An unchecked GitHub (incoming null) says
    // "not checked": "nothing waiting" never comes from an unfetched ref.
    const forIt = Number.isInteger(o.waitingForIt) ? o.waitingForIt : null;
    let bottom;
    if (f.incoming === null) bottom = 'not checked';
    else if (!known || forIt === null) bottom = 'not known here';
    else if (forIt > 0) bottom = SENT_SINCE_LAST_BACKUP(fmtCount(forIt), o.name);
    else bottom = 'nothing waiting';
    // Say each fact once: its last backup is on its node ("Backed up 20 min
    // ago"), so the link carries only what waits for it (or '' — no label).
    const top = '';
    return {
      id: o.key || o.name,
      name: o.name,
      // H2: another computer's own changes are not known here, so its state
      // is NEUTRAL (● waiting), never a green ✓. An old backup is a STATE
      // (C-10): ○, never ◆.
      mark: known ? { kind: old ? 'off' : 'waiting', word: withAge('Backed up', age) } : { kind: 'unknown', word: 'Last backup not known here' },
      sub: 'its own changes: not known here',
      saves: Number.isInteger(o.savesWaiting) && o.savesWaiting > 0 ? SAVES_WAITING(o.savesWaiting) : '',
      edge: { top, bottom, tone: f.incoming === null ? 'unknown' : forIt > 0 ? 'wait' : fromIt && f.incoming > 0 ? 'wait' : known && forIt === 0 ? 'done' : 'unknown' },
    };
  });
  return {
    thisNode: { id: 'this', name: thisName, tag: 'this computer', mark: thisMark, sub: thisSub },
    edge: {
      up: f.pending === null ? '↑ not counted' : '↑ ' + fmtCount(f.pending) + ' to send',
      down: f.incoming === null ? '↓ not checked' : '↓ ' + fmtCount(f.incoming) + ' to bring in',
      tone: f.pending === null ? 'unknown' : stale ? 'need' : f.pending > 0 ? 'wait' : 'done',
    },
    github: { id: 'github', name: 'GitHub', repo: f.repo, sub: ghBits.join(' · ') },
    others,
  };
}

/**
 * THE NEEDS, only from the server's `needs` (C-10). → [{ id, reason, detail,
 * fix: { act, label } }]. A need this page does not know is still SHOWN
 * (never-hide), with the report as its fix.
 */
export function needItems(f) {
  const from = incomingFromWords(f);
  return f.needs.map((d) => {
    const days = Number.isInteger(d.days) ? d.days : null;
    const count = Number.isInteger(d.count) ? d.count : f.pending;
    switch (d.id) {
      case 'stale-changes':
        // D5: says what it counts — the OLDEST change waiting, not the last
        // backup (the node beside it says that).
        return { id: d.id, icon: 'sync', reason: plural(count || 0, 'change', 'changes') + ' not backed up' + (days !== null ? ' · the oldest is ' + plural(days, 'day', 'days') + ' old' : ''),
          detail: 'a lost or broken disk would lose them' + (f.incoming > 0 && from ? ' · Back up now also brings in ' + fmtCount(f.incoming) + ' from ' + from : ''),
          fix: { act: 'back-up-now', label: 'Back up now' } };
      case 'never-backed-up':
        return { id: d.id, icon: 'sync', reason: 'Not backed up yet', detail: 'nothing from this computer is on GitHub yet', fix: { act: 'back-up-now', label: 'Back up now' } };
      case 'token-refused':
        return { id: d.id, icon: 'key', reason: 'GitHub refused the saved GitHub token', detail: 'nothing can be backed up until it is replaced', fix: { act: 'setup', label: FIX_IN_SETUP, door: TOKEN_DOOR } };
      case 'last-run-failed': {
        const tokenCode = d.code === 'sync-token-rejected' || d.code === 'sync-token-no-access';
        return { id: d.id, icon: 'sync', reason: 'The last backup failed', detail: tokenCode ? 'GitHub did not accept the saved GitHub token' : 'nothing from here reached GitHub',
          fix: tokenCode ? { act: 'setup', label: FIX_IN_SETUP, door: TOKEN_DOOR } : { act: 'back-up-now', label: 'Back up now' } };
      }
      case 'merge-stopped':
        return { id: d.id, icon: 'sync', reason: 'A backup stopped halfway', detail: 'Back up now finishes it', fix: { act: 'back-up-now', label: 'Back up now' } };
      case 'secret-in-repo':
        return { id: d.id, icon: 'key', reason: 'A key or password is in the backup', detail: 'it is on GitHub; see which file and what to do', fix: { act: 'open-report', label: 'See which file' } };
      case 'nested-repo':
        return { id: d.id, icon: 'domain', reason: 'A folder is not backed up', detail: 'it has its own git history, so Back up now cannot copy it', fix: { act: 'open-report', label: 'See which folder' } };
      default:
        return { id: d.id, icon: 'choice', reason: 'Backup needs you', detail: 'see what is not backed up', fix: { act: 'open-report', label: 'See what' } };
    }
  });
}

/** Does a need's fix already carry Back up now? Then the header holds no second one (one primary). */
export function needsHoldBackUp(items) { return (items || []).some((it) => it.fix && it.fix.act === 'back-up-now'); }

/** How Back up now is drawn in the header: 'primary' | 'secondary' | 'none' (a need's row holds it). */
export function backUpNowPlace(f, items) {
  if (needsHoldBackUp(items)) return 'none';
  if (items && items.length) return 'secondary';
  return f.primary === 'back-up-now' ? 'primary' : 'secondary';
}

/** The token's state, as a mark. */
export function tokenMark(f, now) {
  const checked = ageOf(f.tokenCheckedAt, now);
  if (f.token === 'works') return { kind: 'ready', word: 'GitHub token works', when: checked ? 'checked ' + checked : '' };
  if (f.token === 'refused') return { kind: 'error', word: 'GitHub token refused', when: checked ? 'checked ' + checked : '' };
  return { kind: 'unknown', word: 'GitHub token not checked yet', when: '' };
}

/**
 * THE ROWS (Simple; Pro's Now). Changes only when there are changes; the
 * original files when there are any; Connection always.
 */
export function backupRows(f, now, { pro = false, auto = null } = {}) {
  const rows = [];
  if (f.pending !== null && f.pending > 0) {
    const from = incomingFromWords(f);
    const doms = f.pendingDomains;
    rows.push({
      id: 'changes', icon: 'sync',
      title: plural(f.pending, 'change', 'changes') + ' here' + (f.incoming > 0 ? ' · ' + fmtCount(f.incoming) + (from ? ' from ' + from : ' from GitHub') + ' to bring in' : ''),
      meta: doms.length ? domainCountsWords(doms) : 'the files changed here since the last backup',
      opens: true,
    });
  }
  const o = f.originals;
  if (o && o.count > 0) {
    rows.push({
      id: 'originals', icon: 'source',
      title: plural(o.count, 'original file', 'original files') + (o.count === 1 ? ' is' : ' are') + ' only on this computer',
      // H9 (fix round 2): the row's plain verdict — where they are and what a
      // lost disk means — beside ○ Not in the backup · See which files.
      meta: (o.bytes !== null ? fmtSize(o.bytes) + ' · ' : '') + 'only on ' + (f.thisName || 'this computer') + ' · a lost disk loses them · the full text kept from them is backed up',
      wrapMeta: true,
      mark: { kind: 'off', word: 'Not in the backup' },
      link: BACKUP_VERBS.SEE_WHICH_FILES,
      opens: true,
    });
  }
  // Fix round 1 (cold gate 3): automatic backup is said on the page itself —
  // its own row (On / Off / Paused, the one line), opening the switch.
  if (auto && typeof auto.enabled === 'boolean') {
    rows.push({
      id: 'auto', icon: 'clock',
      title: 'Automatic backup',
      meta: auto.sub,
      // Re-audit F6: a pause's reason is a sentence a person needs — said in full.
      wrapMeta: !!auto.why,
      mark: auto.paused ? { kind: 'needs-you', word: 'Paused' } : auto.enabled ? { kind: 'ready', word: 'On' } : { kind: 'off', word: 'Off' },
      opens: true,
    });
  }
  const t = tokenMark(f, now);
  rows.push({
    id: 'connection', icon: 'key', mono: f.repo,
    title: 'Connected to ' + f.repo,
    // G4: no git words in Simple — the branch is a Pro fact (the drawer's).
    // H4 (fix round 2): never a raw path in Simple — the folder is "your
    // knowledge folder" (the drawer's Show in Finder opens it); Pro says the path.
    meta: pro && f.folder ? 'this folder: ' + f.folder : 'your knowledge folder · your private copy on GitHub',
    mark: { kind: t.kind, word: t.word },
    opens: true,
  });
  return rows;
}

/** A row's shown name: the display name the server sent, never a bare slug when one is known (D4). */
export function domainShown(d) {
  if (d && typeof d.name === 'string' && d.name) return d.name;
  if (d && d.domain === '') return 'files at the top of the folder';
  return d && typeof d.domain === 'string' ? d.domain : '';
}

/**
 * "in 3 domains · Early Computing 9 · Night Sky 3 · Reading 2" — at most
 * three named, the rest said as "and N more" (G5). PURE.
 */
export function domainCountsWords(doms) {
  const list = (doms || []).filter((d) => d && d.domain !== '.curator');
  // R6 (fix round 2): only real domains count in "in N domains"; another
  // folder (no CLAUDE.md) is said as a folder.
  const named = list.filter((d) => d.domain !== '' && d.isDomain !== false);
  const folders = list.filter((d) => d.domain !== '' && d.isDomain === false);
  const loose = list.find((d) => d.domain === '');
  const shown = list.slice(0, 3).map((d) => domainShown(d) + ' ' + fmtCount(d.count));
  const more = list.length - shown.length;
  return (named.length ? 'in ' + plural(named.length, 'domain', 'domains') : 'outside any domain')
    + (folders.length && named.length ? ' and ' + plural(folders.length, 'other folder', 'other folders') : '')
    + (loose && named.length ? ' and the top of the folder' : '')
    + ' · ' + shown.join(' · ') + (more > 0 ? ' · and ' + fmtCount(more) + ' more' : '');
}

/** Pro's tabs, each only when it holds something (C-11). Now is always first. */
export function backupTabItems(f) {
  const items = [{ id: 'now', label: 'Now' }];
  const up = f.pending;
  const down = f.incoming;
  if ((up !== null && up > 0) || (down !== null && down > 0)) {
    items.push({ id: 'changes', label: 'Changes ↑' + fmtCount(up || 0) + ' ↓' + (down === null ? '?' : fmtCount(down)), pro: true });
  }
  items.push({ id: 'connection', label: 'Connection', pro: true });
  return items;
}

/** The original-files drawer (b4). `originals` = GET /api/sync/originals. PURE. */
export function originalsDrawerModel(og, { thisName = null } = {}) {
  const o = og && og.ok !== false ? og : null;
  if (!o || n(o.count) === null) return null;
  const domains = (Array.isArray(o.domains) ? o.domains : []).filter((d) => d && typeof d.domain === 'string');
  const win = o.platform === 'win32';
  const TM = {
    'no-disk': { kind: 'off', word: 'Time Machine: no backup disk is set up on this computer' },
    'included': { kind: 'ready', word: 'Time Machine includes this folder' },
    'excluded': { kind: 'off', word: 'Time Machine leaves this folder out' },
  };
  return {
    // H9 (fix round 2): the drawer opens on ONE plain verdict.
    verdict: 'Only on ' + (thisName || 'this computer') + ' — a lost disk loses them.',
    line: plural(o.count, 'file', 'files') + (n(o.bytes) !== null ? ' · ' + fmtSize(o.bytes) : '') + ' · in ' + plural(domains.length, 'domain', 'domains'),
    domains: domains.map((d) => ({ domain: d.domain, name: domainShown(d), meta: plural(n(d.count) || 0, 'file', 'files') + (n(d.bytes) !== null ? ' · ' + fmtSize(d.bytes) : ''), revealable: d.revealable === true })),
    revealWord: win ? BACKUP_VERBS.SHOW_IN_EXPLORER : BACKUP_VERBS.SHOW_IN_FINDER,
    // `null` says nothing (Windows, Linux, tmutil missing or slow) — C-9.
    timeMachine: Object.prototype.hasOwnProperty.call(TM, o.timeMachine) ? TM[o.timeMachine] : null,
    list: typeof o.list === 'string' ? o.list : '',
    listTruncated: o.listTruncated === true,
    garbled: o.garbled && Number.isInteger(o.garbled.count) && o.garbled.count > 0 ? o.garbled.count : 0,
    keepCopyWords: 'Copy the files to a cloud folder or an external disk' + (win ? '.' : ', or set up Time Machine.')
      // Only when a domain's folder can be opened from here (revealable).
      + (domains.some((d) => d.revealable === true) ? ' ' + (win ? BACKUP_VERBS.SHOW_IN_EXPLORER : BACKUP_VERBS.SHOW_IN_FINDER) + ' opens each domain’s folder of original files.' : ''),
    whyWords: 'The wiki pages made from them ARE backed up, and so is the full text kept from each one. The originals are left out because they can be large; GitHub refuses a file over 100 MB.',
  };
}

/** The skip words of a garbled-name preview item (CONTRACT §8). */
export const GARBLED_SKIP_WORDS = Object.freeze({
  'target-exists': 'a file with the right name is already there',
  'read-only': 'a read-only copy of a Shared Brain',
  'not-a-file': 'not a plain file',
  'domain-busy': 'that domain is being written to',
  'name-has-edge-space': 'its name starts or ends with a space, so rename it by hand',
  'missing': 'the file is no longer there',
  // R4 (fix round 2): raw/ is a link to another folder — never renamed through.
  'raw-is-link': 'this domain’s folder of original files is a link to another place, so its names are left as they are',
});

/** The fix preview (GET /api/raw-names/preview). PURE. */
export function garbledPreviewModel(p) {
  if (!p || p.ok === false || !Array.isArray(p.items)) return null;
  const items = p.items.filter((it) => it && typeof it.from === 'string' && typeof it.to === 'string').map((it) => ({
    domain: typeof it.domain === 'string' ? it.domain : '',
    from: it.from, to: it.to,
    summaries: Array.isArray(it.summaries) ? it.summaries.length : 0,
    mentioned: Number.isInteger(it.mentionedInText) ? it.mentionedInText : 0,
    // A skip code this page does not know is never shown raw (audit L6).
    skip: it.skip ? (Object.prototype.hasOwnProperty.call(GARBLED_SKIP_WORDS, it.skip) ? GARBLED_SKIP_WORDS[it.skip] : 'it could not be checked') : null,
  }));
  const fixable = Number.isInteger(p.fixable) ? p.fixable : items.filter((i) => !i.skip).length;
  return { items, fixable, basis: typeof p.basis === 'string' ? p.basis : '' };
}

/** The outcome of POST /api/raw-names/fix, in words (never Pro-only). */
export function garbledOutcomeWords(res) {
  if (!res || res.ok !== true) return null;
  const fixed = Number.isInteger(res.fixed) ? res.fixed : 0;
  const skipped = Array.isArray(res.skipped) ? res.skipped.length : 0;
  // A domain that failed is SAID beside what was fixed (audit F5): its names
  // were put back, nothing there was renamed.
  const failed = Array.isArray(res.failed) ? res.failed.filter((f) => f && typeof f.domain === 'string') : [];
  const failedNames = failed.map((f) => (typeof f.name === 'string' && f.name) || f.domain);
  // R2 (fix round 2): "nothing there was renamed" only when every failed
  // domain's names were put back (`putBack` true); otherwise some names there
  // may be half-renamed, and the outcome says to check again.
  const allBack = failed.every((f) => f.putBack !== false);
  const failedLine = failed.length
    ? 'The names in ' + (failedNames.length <= 2 ? failedNames.join(' and ') : failedNames.slice(0, 2).join(', ') + ' and ' + (failedNames.length - 2) + ' more')
      + ' could not be fixed' + (failed.length === 1 && failed[0].error ? ' (' + String(failed[0].error).replace(/\.$/, '') + ')' : '')
      + (allBack ? '; nothing there was renamed. ' : '; some names there may be half-renamed — check again before you fix them. ')
    : '';
  return {
    title: 'Fixed ' + plural(fixed, 'file name', 'file names') + '.',
    tone: failed.length ? 'attention' : 'info',
    line: failedLine
      + (skipped ? (skipped === 1 ? '1 file was left as it was. ' : plural(skipped, 'file', 'files') + ' were left as they were. ') : '')
      + (fixed > 0 ? 'Undo it for 30 days in Wiki health › Recent changes, until a later change in that domain (a new upload counts). ' : '')
      + 'Fixes the names on this computer; your other computers fix their own.',
  };
}

/** The connection drawer's facts (b5). The branch is a Pro fact (G4: no git words in Simple). PURE. */
export function connectionFacts(f, { pro = false } = {}) {
  const names = [f.thisName].concat(f.others.map((o) => o.name)).filter(Boolean);
  return [
    { k: 'Repository', v: 'github.com/' + f.repo.replace(/^github\.com\//, '') },
    ...(pro ? [{ k: 'Branch', v: f.branch }] : []),
    // H4: Simple names no path and no "not recorded yet" — your knowledge
    // folder, which the drawer's Show in Finder opens; Pro says the path.
    { k: 'This folder', v: pro ? (f.folder || 'not recorded yet — the next backup records it') + ' · can’t change while connected' : 'your knowledge folder · can’t change while connected' },
    ...(names.length ? [{ k: 'Your computers', v: names.join(' · ') }] : []),
  ];
}

/**
 * v4.13.0 (N-5, CONTRACT §1.7, §6-4 / §6-8) — THE AUTOMATIC-BACKUP SWITCH, in
 * ONE place: this drawer (Simple and Pro). Off by default, this computer only,
 * sends only. `a` is GET/PUT /api/sync/auto's answer, else the status
 * reading's `auto` ({enabled, lastAt, lastOutcome}). null when neither says
 * (an older server: no switch is drawn rather than a guessed one).
 * A refused automatic backup is a QUIET state here ("paused · Back up now to
 * decide"); it is never a need of its own (§6-8: only the existing C-10 rules).
 */
export const AUTO_BACKUP_WORDS = Object.freeze({
  title: AUTO_BACKUP,
  off: 'Off on this computer — every backup is a press of Back up now',
  paused: 'Automatic backup paused · Back up now to decide',
  failed: 'The last automatic backup failed · Back up now to see why',
  sent: 'Last automatic backup sent changes',
  nothing: 'Last automatic backup: nothing to send',
  busy: 'Skipped while The Curator was busy · tries again in 15 min',
  waitingFirst: 'On · the first automatic backup is within 15 min',
});
const AUTO_LAST = Object.freeze({ 'needs-you-deletions': 'paused', 'waiting-for-back-up-now': 'paused', failed: 'failed', sent: 'sent', nothing: 'nothing', 'skipped-busy': 'busy' });
export function autoBackupModel(a, now = Date.now()) {
  if (!a || typeof a !== 'object' || typeof a.enabled !== 'boolean') return null;
  const last = a.last && typeof a.last === 'object' ? a.last : (a.lastOutcome ? { at: a.lastAt || null, outcome: a.lastOutcome } : null);
  // The server's `paused` (P1: auto-backup.js — a deletion question, GitHub
  // ahead, a refused token) is the authority: it holds until Back up now is
  // pressed, whatever the last outcome reads (a refused token records
  // 'failed' and is still a pause).
  const kind = typeof a.paused === 'string' && a.paused ? 'paused' : last && AUTO_LAST[last.outcome] ? AUTO_LAST[last.outcome] : null;
  const age = last && last.at ? fmtAgeSkew(last.at, now) : '';
  let sub = AUTO_BACKUP_WORDS.off;
  if (a.enabled) sub = kind ? AUTO_BACKUP_WORDS[kind] + (age && (kind === 'sent' || kind === 'nothing') ? ' · ' + age : '') : AUTO_BACKUP_WORDS.waitingFirst;
  // A5 (never-hide): a pause says WHY in Simple — the refusal's own sentence.
  const why = kind === 'paused' && typeof a.pausedWhy === 'string' && a.pausedWhy.trim() ? a.pausedWhy.trim() : '';
  if (a.enabled && why) sub = 'Automatic backup paused — ' + why;
  return { enabled: a.enabled, sub, paused: a.enabled && (kind === 'paused' || kind === 'failed'), why };
}

/**
 * Re-audit F6 (an outcome is never hidden): when Back up now renamed the
 * backup's branch to main (sync.js healLegacyBranch: `healedBranch` on the
 * result, the pull half's or the push half's), the outcome says so in one
 * plain line after its own sentence.
 */
export const HEALED_WORDS = 'Your backup’s branch was renamed to main so it can send again.';
export function withHealedLine(text, data) {
  const d = data && typeof data === 'object' ? data : {};
  const healed = d.healedBranch || (d.pullResult && d.pullResult.healedBranch) || (d.pushResult && d.pushResult.healedBranch);
  const t = String(text || '');
  return healed && !t.includes(HEALED_WORDS) ? (t ? t + ' ' : '') + HEALED_WORDS : t;
}

// views/home/model.js — HOME: what needs me, anywhere (B-18, owner-approved
// 2026-12-02; acceptance picture h1).
//
// A READ-ONLY AGGREGATION of what the app already has on this computer —
// nothing here fetches, and nothing it is given came from a network read:
//   · Your brain    GET /api/domains/stats: each domain's page count, last
//                   addition and its LAST Health scan (health-summary.js: an
//                   issue count, `stale` when the wiki changed after it).
//   · Team's brain  GET /api/sharedbrain/list: pages waiting to send (a local
//                   mtime count) and the last pull's time.
//   · Agents' brain GET /api/memory (the projects) and each project's KEPT
//                   setup reading on this computer (/api/setup/…/last): the
//                   view runs the Projects page's own needsItems/whoResumes
//                   over it and hands this file the result.
//
// DOM-FREE: scripts/test-home.js runs it in plain Node.
//
// ── THE RULES (each pinned by the suite) ────────────────────────────────────
//   · ONE list, each row tagged with its brain, ONE button per row; the FIRST
//     row's button is the view's one primary (priced when it is a Send).
//   · A count is never invented: a domain never scanned, a project with no
//     kept reading, a pending count that could not be taken — none of them is
//     a need, and none is "fine" either (each card says "not checked").
//   · A Shared Brain copy that is behind is a state, never a need (B-24): no
//     pull ever reaches Needs you, and Home never says "In sync".
//   · Read-only Shared Brain mirrors (`shared-*`) are not Your brain domains.

import { homeStartRows } from '../start/model.js';
import { fmtCount, fmtAgeSkew as fmtAge, withAge } from '../../shared/format.js';
import { BACK_UP_NOW } from '../../shared/verbs.js';
import { arrivals } from '../../shared/arrivals.js';
import { backDay } from '../../shared/put-away.js';
import { isSerious, keyId, cantItem, backupItem, askItem, mergeItem, copyItem, teamStoppedItem, passItem, notSentItem, SERIOUS_REASONS, SNOOZABLE_REASONS } from '../../shared/needs-snooze-rule.js';
import { NOT_CHECKED, ORDER_CHANGED, STOPPED, stoppedDetail } from '../../shared/pass-view.js';
import { TASK_STATES, HOME_WORDS, UNNAMED_COMPUTER, KEEP_COMPUTERS_IN_STEP, HOME_U3, CLOUD_NEEDS, IDEA_WORDS, MERGE_CHECK_WORDS, projectRow } from '../../shared/words.js';
import * as TM from '../team/model.js';
import { projectMark, needClass, countsHere, isStaleIncoming, SETUP_OWNED_CLASSES } from '../../shared/project-mark.js';
import { projectTarget, setupSectionNeeds, FIX_IN_SETUP, hasSetupFlow } from '../projects/doors.js';
import { sectionMarker } from '../setup/model.js';
import { faceOf } from '../setup/left.js';
import { atWords, shortAt } from '../projects/moments.js';
import { BACKS_UP, needBacksUp, BACKUP_NEED_TITLES, BACKUP_NEED_DETAIL, backupNeedTitle, isAutoPaused } from './backup-state.js';

export { BACKUP_NEED_TITLES, backupNeedTitle };

/** A need Setup has no step for: Home's press opens the project (its row says what to copy). */
export const OPEN_THE_PROJECT = 'Open the project';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');

/** The brain order everywhere (B-26). */
export const HOME_BRAINS = Object.freeze(['you', 'team', 'agents']);
export const BRAIN_NAMES = Object.freeze({ you: 'Your brain', team: 'Team’s brain', agents: 'Agents’ brain', backup: 'Backup', setup: 'Setup' });
/** What Home reads its needs from, as it names one that could not be read. */
const PARTS = Object.freeze({ you: BRAIN_NAMES.you, team: BRAIN_NAMES.team, agents: BRAIN_NAMES.agents, tasks: 'your agents’ questions and tasks', backup: BRAIN_NAMES.backup, presence: 'your computers’ connection', models: 'your AI models', setup: BRAIN_NAMES.setup, cloud: CLOUD_NEEDS.unread });
const listed = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);

/** GET /api/presence answered, the fast lane's state with it: "Keep your computers in step" (laneNeedRows) comes from there. PURE. */
export const presenceRead = (p) => !!p && p.ok === true && !(p.lane && p.lane.unread === true);

/** When each agent here and on the other computers last saved, and its task's state: changed = something was saved or came in. PURE. */
export function savesMark(p) {
  const arr = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
  const one = (x) => [x.at || x.lastSavedAt || '', x.agent || x.id || x.harnessId || '', x.task && x.task.id, x.task && x.task.state];
  return p ? JSON.stringify([arr(p.here).concat(arr(p.hereIdle)).map(one), arr(p.others).map((c) => arr(c.saves).map(one))]) : '';
}

/**
 * v4.27.0: what the agents report of their workers, as far as it can make or end a row in Needs you: which task, how it stands, whether
 * it waits for an answer. Such a report is no handoff, so savesMark() does not change with it. Its ages are left out. PURE.
 */
export function reportsMark(p) {
  const w = p && p.workers;
  const arr = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
  return w ? JSON.stringify([arr(w.items).map((x) => [x.id || '', x.domain || '', x.project || '', x.task || '', x.state || '', x.where || '', x.asks === true, x.pass === true, x.sent || '', x.taken || '', !!x.ended].join('\n')).sort(), arr(w.gone).map((x) => [x.task || '', x.project || '', x.how || ''])]) : '';
}

/** v4.27.0: Home's readings overlap (a page's reading of everything beside a quick look at who works), so each has a number, taken when it begins. */
let readings = 0;
export const readNo = () => { readings += 1; return readings; };
/** The whole reading `data` that began as number `no`, with what a later one already brought into `cache`: the later one stands. PURE. */
export function keepNewer(data, cache, no) {
  const who = !!cache && cache.presenceNo > no && !!cache.presence; const rows = !!cache && cache.rowsNo > no;
  // Rows that were not read, or are put back to the last ones (a start list could not be read), are of no known state: the next look reads them.
  const mark = data.missing.includes('tasks') ? 'unread' : data.rowsMark;
  return { ...data, rowsMark: mark, presenceNo: who ? cache.presenceNo : no, rowsNo: rows ? cache.rowsNo : no,
    ...(who ? { presence: cache.presence } : {}), ...(rows ? { taskNeeds: cache.taskNeeds, rowsMark: cache.rowsMark } : {}),
    missing: data.missing.filter((part) => !(who && part === 'presence') && !(rows && part === 'tasks')) };
}
/** The server says by one word (`mark`) which state of the handoffs and reports an answer knows. Another word than the rows': they are behind, or ahead. PURE. */
export const rowsBehind = (p, cache) => !!(p && p.mark && cache && cache.rowsMark && p.mark !== cache.rowsMark);

/**
 * A part that could not be read must not hide what an earlier reading knew (the widget's rule, desktop/lib/tray-reader.js
 * keepKnown): what it said stands, and unreadLine() says so. `next.missing` names the parts; a project whose own reading
 * failed is `unread`; `projects` is null when the list itself was not read. `known` = the parts read at least once. PURE.
 */
export function keepKnown(next, last) {
  const missing = next.missing;
  const gone = (part) => missing.includes(part);
  const known = Object.keys(PARTS).filter((part) => part !== 'cloud' && (!gone(part) || (last && last.known.includes(part))));   // of a number that is unknown nothing stands from before
  const out = { ...next, known };
  if (last) {
    if (gone('you')) out.domains = last.domains;
    if (gone('team')) out.team = last.team;
    if (gone('tasks')) out.taskNeeds = last.taskNeeds;
    if (gone('models')) out.modelNeeds = last.modelNeeds;
    if (gone('backup')) out.sync = next.sync ? { ...next.sync, needs: (last.sync && last.sync.needs) || [] } : last.sync;
    if (gone('presence')) out.presence = next.presence ? { ...next.presence, lane: (last.presence && last.presence.lane) || next.presence.lane } : last.presence;
  }
  const before = (p) => (last ? last.projects : []).find((x) => x.domain === p.domain && x.project === p.project);
  out.projects = !next.projects ? (last ? last.projects : [])
    : next.projects.map(({ unread, ...p }) => { const was = unread ? before(p) : null; return was ? { ...was, writtenAt: p.writtenAt, lastWriteAt: p.lastWriteAt, savedAnywhere: p.savedAnywhere } : p; });
  return out;
}

/** What could not be read, and what of it stands from before. '' when everything was read. PURE. */
export function unreadLine(missing, known = []) {
  const all = Object.keys(PARTS).filter((part) => (missing || []).includes(part));
  if (!all.length) return '';
  const kept = all.filter((part) => known.includes(part));
  const said = listed(all.map((part) => PARTS[part])).replace(/^./, (c) => c.toUpperCase()) + ' could not be read just now';
  if (!kept.length) return said + ', so this list may miss something.';
  return said + '. What you see of ' + (kept.length === all.length ? 'that' : listed(kept.map((part) => PARTS[part]))) + ' may be from an earlier reading.';
}

/** Your brain's domains: not the read-only mirrors, newest addition first. */
export function yourDomains(domains) {
  return (Array.isArray(domains) ? domains : [])
    .filter((d) => d && typeof d.slug === 'string' && d.readonly !== true && !d.slug.startsWith('shared-'))
    .slice()
    .sort((a, b) => String(b.lastIngestDate || '').localeCompare(String(a.lastIngestDate || '')) || String(a.slug).localeCompare(String(b.slug)));
}

/**
 * A domain's health, as far as THIS computer's last scan says (fix round A,
 * audit M2 / gate #9). ◆ counts CHOICES — the rows of Health's "Your choices"
 * (B-5/B-6, picture h1 "3 choices wait"), the same figure as the domain
 * header, the Health tab and the sidebar — never the raw issue total. Free
 * repairs are never a need: alone they are a neutral "N free repairs".
 * "Healthy" only when the last scan found no choice and no free repair AND
 * the wiki has not changed since. A summary kept before choices were recorded
 * (`choices` absent) is "not checked", never a guess.
 */
export function domainHealth(d) {
  const h = d && d.health && typeof d.health === 'object' ? d.health : null;
  const at = h && h.scannedAt ? h.scannedAt : null;
  if (!h || num(h.choices) === null || h.choices < 0) return { kind: 'unknown', count: null, word: 'not checked', stale: false };
  const stale = h.stale === true;
  const free = num(h.free) !== null && h.free > 0 ? Math.floor(h.free) : 0;
  if (h.choices > 0) return { kind: 'needs-you', count: Math.floor(h.choices), free, word: fmtCount(h.choices), stale, at };
  if (stale) return { kind: 'unknown', count: 0, free, word: 'checked before the last change', stale: true, at };
  if (free > 0) return { kind: 'off', count: 0, free, word: fmtCount(free) + (free === 1 ? ' free repair' : ' free repairs'), stale: false, at };
  return { kind: 'ready', count: 0, free: 0, word: 'healthy', stale: false, at };
}

/** How old a kept Agents' brain reading may be and still be drawn as a state
 *  (fix round A, audit M6): older, the row reads "Open to check". */
export { KEPT_READING_FRESH_MS } from '../projects/model.js';
import { KEPT_READING_FRESH_MS, monogram } from '../projects/model.js';

/** A project's kept reading as Home may say it: fresh, or too old to say. */
export function projectReading(p, now = Date.now()) {
  const at = p && typeof p.keptAt === 'string' ? Date.parse(p.keptAt) : NaN;
  const needs = Array.isArray(p && p.needs) ? p.needs : null;
  if (needs === null) return { state: 'none', age: null };
  if (!Number.isFinite(at)) return { state: 'old', age: null };
  return { state: now - at > KEPT_READING_FRESH_MS ? 'old' : 'fresh', age: fmtAge(p.keptAt, now) || null };
}

/**
 * AUDIT M5: Home's Agents' brain needs no longer depend on having opened the
 * project page. The server keeps a background setup check per listed project
 * (GET /api/memory/projects/needs-summary, cached, never blocks). When it is
 * NEWER than the kept reading (or there is none), the project takes ITS needs:
 *   p        { domain, project, needs, needRows, resumes, keptAt, … }
 *   entry    { domain, slug, needs: [{ key, snoozeKey, title, tool, reason, kind, computerName, computer, live, use }], checkedAt }
 * → the project, with needs / needRows / keptAt from the summary and
 *   `resumes: null` (the summary does not say it). PURE; no entry or an older one → p unchanged.
 */
// The background run and the reading it keeps are stamped milliseconds apart (audit F5): within this
// tolerance they are the SAME check, and the kept reading (which also knows `resumes`) wins.
export const SAME_CHECK_MS = 5000;

export function mergeNeedsSummary(p, entry) {
  if (!p || !entry || !Array.isArray(entry.needs)) return p;
  const at = Date.parse(entry.checkedAt);
  if (!Number.isFinite(at)) return p;
  const kept = typeof p.keptAt === 'string' ? Date.parse(p.keptAt) : NaN;
  if (Array.isArray(p.needs) && Number.isFinite(kept) && kept >= at - SAME_CHECK_MS) return p;
  const rows = entry.needs.filter((n) => n && str(n.title)).map((n) => ({
    title: n.title, use: str(n.use) ? n.use : '', tool: n.tool || null, kind: n.kind || null, needId: n.needId || null,
    computerName: n.computerName || null, computer: n.computer || null, live: n.live === true, reason: str(n.reason) ? n.reason : undefined,
    snoozeKey: typeof n.snoozeKey === 'string' ? n.snoozeKey : null, fromSummary: true,
    ...(n.folders ? { folders: n.folders } : {}),
  }));
  return { ...p, needs: rows.map((r) => r.title), needRows: rows, resumes: null, keptAt: entry.checkedAt,
    ...(typeof entry.inUse === 'boolean' ? { inUse: entry.inUse } : {}),
    ...(typeof entry.knowledgeOnly === 'boolean' ? { knowledgeOnly: entry.knowledgeOnly } : {}) };
}

/**
 * v4.22.0 (B2 F2): WHEN A PROJECT WAS SAVED: the agent's own time (`writtenAt`). `lastWriteAt` is when the file reached
 * this disk, so after a Backup every handoff it brought read "saved just now"; it is used only when a save carries no time. PURE.
 */
export function savedAtOf(p) {
  if (!p) return null;
  return Number.isFinite(Date.parse(p.writtenAt || '')) ? p.writtenAt : (p.lastWriteAt || null);
}

/** "in use on this computer now" / "used 3 h ago on this computer" from THIS project's own use (presence.projects). PURE. */
export function useOfProject(presence, domain, project, tool, now = Date.now()) {
  const list = presence && Array.isArray(presence.projects) ? presence.projects : [];
  const e = list.find((x) => x && x.project === project && (x.domain === domain || x.domain === null || x.domain === undefined));
  if (!e) return null;
  const h = tool && Array.isArray(e.harnesses) ? e.harnesses.find((x) => x && x.id === tool) : null;
  const src = h || (tool ? null : e);
  if (!src) return null;
  if (src.inUseNow === true) return { live: true, use: 'in use on this computer now' };
  const age = typeof src.lastUsedAt === 'string' ? fmtAge(src.lastUsedAt, now) : '';
  return age ? { live: false, use: withAge('used', age) + ' on this computer' } : { live: false, use: '' };
}

/**
 * THE NEEDS-YOU LIST. Inputs (all optional; a missing part adds nothing):
 *   o.domains   GET /api/domains/stats rows
 *   o.team      { enabled, connections } (GET /list) or null
 *   o.projects  [{ domain, project, needs: [reason, …] | null, resumes, lastWriteAt }]
 *   o.now
 * Each item: { key, brain, title, detail, fix: { kind, label, paid?, target }, primary }
 * Order: Team's sends first (they are the priced, act-now rows), then Your
 * brain's health, then Agents' brain — the picture's order.
 */
export function homeNeeds(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const out = [];
  const nameOf = (slug) => {
    const d = (Array.isArray(o.domains) ? o.domains : []).find((x) => x && x.slug === slug);
    return d && str(d.displayName) ? d.displayName : slug;
  };
  const team = o.team && o.team.enabled === true && Array.isArray(o.team.connections) ? o.team.connections : [];
  for (const c of team) {
    const s = TM.sendState(c, now);
    if (s.kind !== 'needs-you') continue;
    const from = (Array.isArray(c.local_domains) ? c.local_domains : []).map(nameOf);
    out.push({
      key: 'team:' + c.id, brain: 'team',
      title: fmtCount(s.count) + (s.count === 1 ? ' page is ready to send to ' : ' pages are ready to send to ') + (str(c.label) ? 'the Shared Brain ' + str(c.label) : 'a Shared Brain'),
      detail: (from.length ? 'from ' + from.join(', ') + ' · ' : '') + TM.SEND_REASON,
      fix: { kind: 'send', label: 'Send ' + fmtCount(s.count), paid: TM.sendPaid(c), target: c.id },
    });
  }
  for (const d of yourDomains(o.domains)) {
    const h = domainHealth(d);
    if (h.kind !== 'needs-you') continue;
    out.push({
      key: 'you:' + d.slug, brain: 'you',
      // v4.13.0 (N-8, CONTRACT §1.8): the snooze key's grammar; the title
      // carries the count, so a changed count comes back early (fingerprint).
      snoozeKey: 'you:' + d.slug + ':health-choices',
      snoozeCount: h.count,
      short: (str(d.displayName) || d.slug) + ' · ' + fmtCount(h.count) + (h.count === 1 ? ' choice' : ' choices'),
      name: str(d.displayName) || d.slug, choices: h.count,
      title: fmtCount(h.count) + (h.count === 1 ? ' choice waits in ' : ' choices wait in ') + (str(d.displayName) || d.slug),
      detail: 'Health · checked ' + (fmtAge(h.at, now) || 'earlier') + (h.stale ? ', before the wiki last changed' : ''),
      fix: { kind: 'review', label: 'Review…', target: d.slug },
    });
  }
  // C-3 (owner, 2026-12-03): ONE ROW PER NEED, exactly needsItems' items of
  // harnesses IN USE on this computer (h1 "Codex · Instructions old") — the
  // same count as the project's needs home, its sidebar ◆ and the rail.
  // H8 / E1 (fix round 2): a need that Back up now answers — another
  // computer's newer notes waiting on GitHub — is NOT a project row on Home:
  // it joins the ONE Backup row below, whose press is Back up now (OQ-6).
  // Next session still lists it (with its own Back up now).
  // F45: COMPUTERS, by key, never one per project: two projects of one computer are one computer.
  const incomingNames = new Map();   // computer key → its name
  // v4.12.1 fix round 1 (audit F2): another computer's newer notes waiting on
  // GitHub are a PROJECT's fact (the setup check's to-fix item), never a
  // Backup need (C-10) — the row is tagged Agents' brain with the project's
  // name and keeps its Back up now press (H8's point was the press).
  const incomingRows = [];
  for (const p of Array.isArray(o.projects) ? o.projects : []) {
    const rows = countedNeedRows(p, o.sync, now, o.hereName);
    if (!rows || !rows.length) continue;
    const r = projectReading(p, now);
    const copyFolders = [];
    for (const row of rows) {
      if (row && typeof row.needId === 'string' && /^copy:/.test(row.needId) && row.folders) {
        const rs = row.folders.repo && str(row.folders.repo.show);
        const cs = row.folders.copy && str(row.folders.copy.show);
        if (rs && !copyFolders.includes(rs)) copyFolders.push(rs);
        if (cs && !copyFolders.includes(cs)) copyFolders.push(cs);
      }
    }
    let copyAdded = false;
    rows.forEach((row, i) => {
      if (row.kind === 'sync-incoming') {
        // A backup that ran AFTER this reading brought in everything the
        // reading knew about: the row would be false (audit F2 b).
        if (row.stale) return;
        const who = str(row.computerName) ? row.computerName : UNNAMED_COMPUTER;
        const key = str(row.computer) ? row.computer : who;
        const had = incomingNames.get(key);
        if (had === undefined || (had.startsWith(UNNAMED_COMPUTER) && !who.startsWith(UNNAMED_COMPUTER))) incomingNames.set(key, who);
        incomingRows.push({ who, p, r, i });
        return;
      }
      const isCopy = typeof row.needId === 'string' && /^copy:/.test(row.needId);
      if (isCopy) {
        if (copyAdded) return;
        copyAdded = true;
      }
      const reason = reasonOfRow(row);
      // M6: "in use now" / "used …" come from THIS project's own use in the live
      // presence reading, never from a reading kept for up to a day.
      const own = row.tool ? useOfProject(o.presence, p.domain, p.project, row.tool, now) : null;
      const rowLive = own ? own.live : row.live === true;
      const rowUse = own ? own.use : (row.use || '');
      const title = isCopy ? 'The code folder of project ' + p.project + ' exists twice' : row.title;
      out.push({
        key: 'agents:' + p.domain + '/' + p.project + ':' + i, brain: 'agents',
        // v4.13.0 (N-8): `agents:<domain>/<project>:<harnessId>:<reasonId>` —
        // only a row that names its harness and its P7-4 reason word has one;
        // the rule (shared/needs-snooze-rule.js) decides if it is snoozable.
        snoozeKey: row.snoozeKey !== undefined ? row.snoozeKey : (row.tool && reason ? 'agents:' + p.domain + '/' + p.project + ':' + row.tool + ':' + reasonId(reason) : null),
        snoozeWord: reason || undefined,
        short: title,
        title,
        needId: row.needId || null,
        ...(isCopy ? { copy: { project: p.project, folders: copyFolders }, item: copyItem(p.domain, p.project) } : {}),
        // v4.17.1 final gates (e2e-real-computer R1/C1): the class this row was judged by, kept, so
        // Setup's ownership (ownedBySetup) reads the SAME class — "Antigravity: its skills are not
        // installed yet" carries its class only in the source row, and stayed on Home as a second,
        // dead row beside Setup's own "Antigravity" row.
        cls: needClass(row),
        detail: [str(p.project), rowUse, r.age ? 'checked ' + r.age : ''].filter(Boolean).join(' · '),
        live: rowLive,
        // v4.17.0 (A8, s05b): ONE "Fix in Setup", at the flow that fixes this need.
        // v4.17.0 review M1: a need Setup has NO step for (a save under another
        // name, the project mark) opens the project, whose row carries the
        // message to copy — never a door into a Setup screen that cannot fix it.
        fix: hasSetupFlow(needClass(row))
          ? { kind: 'door', label: FIX_IN_SETUP, door: projectTarget(p.domain, p.project, needClass(row), { harness: row.tool || undefined }), target: { domain: p.domain, project: p.project } }
          : { kind: 'open', label: OPEN_THE_PROJECT, target: { domain: p.domain, project: p.project } },
      });
    });
  }
  // v4.14.2 (say once): several projects with the SAME project-level need
  // (the folder is not set) are ONE row that counts them; one project keeps
  // its own row. The count stays per project (`count`), so the header, the
  // rail, the Agents' brain card and the sidebar's ◆ marks all say one number.
  const folderRows = out.filter((x) => x.brain === 'agents' && x.needId === 'folder');
  if (folderRows.length >= 2) {
    const m = /\bon (.+?)\.?$/.exec(str(folderRows[0].title));
    const where = m ? m[1] : 'this computer';
    const at = out.indexOf(folderRows[0]);
    const names = folderRows.map((x) => x.fix.target.project);
    const group = {
      key: 'agents:folders', brain: 'agents', needId: 'folders', count: folderRows.length,
      short: fmtCount(folderRows.length) + ' projects have no folder',
      title: fmtCount(folderRows.length) + ' projects have no folder on ' + where,
      detail: 'So The Curator can’t check their instruction files there · ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + fmtCount(names.length - 3) : ''),
      // v4.17.0 (A8): one door into Setup › Agents' brain, where each project's folder is set.
      fix: { kind: 'door', label: FIX_IN_SETUP, door: { section: 'agents-brain' }, target: folderRows.map((x) => ({ domain: x.fix.target.domain, project: x.fix.target.project })) },
    };
    const rest = out.filter((x) => !folderRows.includes(x));
    rest.splice(Math.min(at, rest.length), 0, group);
    out.length = 0; out.push(...rest);
  }
  // OQ-6 (recommended): a Backup need joins Home's list — ONE row per need
  // from GET /api/sync/status `needs` (C-10: needs only; incoming changes,
  // another computer's old backup and the originals are states, never here).
  const bneeds = o.sync && Array.isArray(o.sync.needs) ? o.sync.needs.filter((x) => x && str(x.id)) : [];
  // v4.19.0 (F7, contract §11.4): ONE computer with a name is named; more than one, or one nobody
  // named yet, is counted ("2 computers saved newer handoffs"), never listed by a name that says nothing.
  const incomingFrom = [...incomingNames.values()];
  const oneNamed = incomingFrom.length === 1 && !incomingFrom[0].startsWith(UNNAMED_COMPUTER) ? incomingFrom[0] : '';
  const theirNotes = !incomingFrom.length ? '' : oneNamed ? oneNamed + '’s newer handoffs' : HOME_U3.newerFrom(incomingFrom.length);
  let folded = false;
  bneeds.forEach((n) => {
    // Only a need Back up now itself answers carries Back up now; the rest
    // (a refused token, a secret in the repository) open Backup.
    const backs = needBacksUp(n);
    const fold = backs && theirNotes && !folded;
    if (fold) folded = true;
    out.push({
      key: 'backup:' + n.id, brain: 'backup',
      title: backupNeedTitle(n),
      put: (({ key, ...x }) => x)(backupItem(n)),
      detail: [BACKUP_NEED_DETAIL[n.id] || '', fold ? 'Back up now also brings in ' + theirNotes : ''].filter(Boolean).join(' · '),
      // v4.20.0: a refused token is replaced in one place, Setup › GitHub access.
      fix: backs ? { kind: 'back-up-now', label: BACK_UP_NOW } : n.id === 'token-refused' ? { kind: 'door', label: FIX_IN_SETUP, door: { section: 'github', flow: 'github-token', args: { row: 'backup' } } } : { kind: 'backup', label: 'Open Backup' },
    });
  });
  // No Backup need, but notes wait on GitHub: one row per project, tagged
  // Agents' brain with the project's name (fix round 1, audit F2 — RETIRED:
  // v4.12.0 H8's ONE "backup:incoming" row tagged Backup).
  // v4.17.0 (SIMPLIFY #5): ONE Back up now on the screen — several projects
  // waiting on another computer's handoffs are ONE row that names them.
  if (theirNotes && !folded && incomingRows.length) {
    const x = incomingRows[0];
    const projects = [];
    for (const y of incomingRows) if (!projects.includes(y.p.project)) projects.push(y.p.project);
    out.push({
      key: incomingRows.length === 1 ? 'agents:' + x.p.domain + '/' + x.p.project + ':incoming:' + x.i : 'agents:incoming', brain: 'agents',
      title: oneNamed ? oneNamed + ' saved newer handoffs' : HOME_WORDS.newerSavedTitle(incomingFrom.length),
      detail: HOME_WORDS.newerSavedDetail(projects.length > 3 ? projects.slice(0, 3).concat(fmtCount(projects.length - 3) + ' more') : projects),
      fix: { kind: 'back-up-now', label: BACK_UP_NOW },
    });
  }
  out.push(...laneNeedRows(o.presence, now), ...modelNeedRows(o.modelNeeds));
  // v4.18.0 (contract §6 needs, §7): ONE row per orchestrated project with ◆ tasks;
  // v4.19.0: then what a Team project adds (GET /api/needs), drawn exactly as the server words it.
  out.push(...taskNeedRows(o.taskNeeds, { split: o.split === true, now }), ...askNeedRows(o.taskNeeds, { now }), ...stuckNeedRows(o.taskNeeds), ...passNeedRows(o.taskNeeds, { split: o.split === true, now }), ...teamNeedRows(o.taskNeeds));
  // ONE Back up now on the page: a row that has it already says what else it fetches.
  const cloud = cloudNeedRows(o.taskNeeds, { nameOf, now }); const backUp = out.find((x) => x.fix.kind === 'back-up-now');
  const waiting = backUp && cloud.find((x) => x.fix.kind === 'back-up-now');
  if (waiting) backUp.detail = [backUp.detail, CLOUD_NEEDS.alsoFetches(waiting.waiting)].filter(Boolean).join(' · ');
  out.push(...cloud.filter((x) => x !== waiting));
  out.push(...homeStartRows(o.starts, now));   // v4.26.0: a start list that waits for a yes
  // v4.17.0 (storyboard s05b, SIMPLIFY #1): NO Setup chip on Home — a
  // required Setup section that is not ready is an ordinary Needs-you row with
  // ONE "Fix in Setup". Agents' brain and Backup are not repeated here: their
  // needs are already rows of their own above (one door per need).
  out.unshift(...setupNeedRows(o.setup));
  // v4.22.0 (C1 F8): an agent that asks you something waits for you: its row stands first.
  out.sort((a, b) => (a.question === b.question ? 0 : a.question ? -1 : 1));
  // E1: the first non-calm row's press is the view's one primary — a Backup row
  // that holds Back up now leads when it is the only kind of need.
  const firstIdx = out.findIndex((it) => !it.calm && !it.pass);
  return out.map((it, i) => ({ ...it, primary: i === firstIdx }));
}

/**
 * v4.24.0 (owner, decision 29): the models in use, as GET /api/models/needs words them. A model that is gone and a
 * raised price that waits for a yes stay until they are answered (work has stopped). A price that rises on a day is
 * said once: its press opens Settings and remembers it (`once`, home.js), so it stands under "When you have time". PURE.
 */
export function modelNeedRows(rows) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && str(r.key) && str(r.title)).map((r) => ({
    key: r.key, brain: 'models', title: r.title, short: r.title, detail: str(r.detail), ...(r.kind === 'rise' ? { later: true } : {}),
    fix: { kind: 'models', label: r.kind === 'gone' ? 'Choose a model' : 'Look at it', target: r.job, ...(r.kind === 'rise' ? { once: r.key } : {}) },
  }));
}

/** Why a task waits on you → its words on the project's ONE row ("T-007 waits for your merge"). */
export const TASK_NEED_WORDS = Object.freeze({
  merge: (id) => id + ' waits for your merge',
  review: (id) => id + ' waits for your review',
  blocked: (id) => id + ' asks you a question',
});
export const REVIEW = 'Review…';
/** A question as far as one row shows it; the task's page has all of it. */
export const QUESTION_MAX = 160;
const cutQuestion = (q) => (q.length > QUESTION_MAX ? q.slice(0, QUESTION_MAX - 1).trimEnd() + '…' : q);
const CHECK_STATES = new Set(['passed', 'asks', 'changed', 'none']);
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
function checkOf(raw) {
  const state = raw && typeof raw === 'object' && CHECK_STATES.has(raw.state) ? raw.state : 'none';
  const by = state !== 'none' && raw && typeof raw.by === 'string' && raw.by.trim() ? raw.by.trim() : '';
  const words = state === 'passed' ? MERGE_CHECK_WORDS.passed(by)
    : state === 'asks' ? MERGE_CHECK_WORDS.asks(by)
      : state === 'changed' ? MERGE_CHECK_WORDS.changed
        : MERGE_CHECK_WORDS.none;
  return { state, by, words };
}
/**
 * v4.18.0 (contract §6 `kind: "tasks"`, A1): GET /api/needs `rows` → Home
 * rows, ONE per project when `split` is false, or in Pro (`split: true`) one
 * row for a project's questions and one row per merge task with its check and
 * clash state. A row that names no project, or a project twice, is dropped
 * (the first wins). PURE.
 */
export function taskNeedRows(rows, { split = false, now = Date.now() } = {}) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.kind !== 'tasks') continue;
    const t = r.fix && r.fix.target && typeof r.fix.target === 'object' ? r.fix.target : {};
    const domain = str(r.domain) || str(t.domain);
    const project = str(r.project) || str(t.project) || str(r.title);
    if (!domain || !project || seen.has(domain + '/' + project)) continue;
    seen.add(domain + '/' + project);
    const named = (Array.isArray(r.tasks) ? r.tasks : []).filter((x) => x && TASK_ID_RE.test(str(x.id)) && TASK_NEED_WORDS[x.why]);
    const lastExtra = r.open === 'last' && str(t.stream) && str(t.machine) ? { stream: t.stream, machine: t.machine, ...(str(t.at) ? { at: t.at } : {}) } : {};
    const fixKind = r.open === 'last' ? 'last' : 'tasks';
    const itemOfMerge = (x) => mergeItem(domain, project, { id: x.id, title: str(x.title), clash: x.clash === true, closed: x.closed === true, check: checkOf(x.check).state });
    if (split) {
      const asks = named.filter((x) => x.why === 'blocked');
      const merges = named.filter((x) => x.why === 'merge');
      const others = named.filter((x) => x.why !== 'blocked' && x.why !== 'merge');
      if (asks.length || others.length || !merges.length) {
        const qNamed = asks.concat(others);
        const words = qNamed.map((x, i) => (i === 0 && x.why === 'blocked' && str(x.question) ? x.id + ' asks: “' + cutQuestion(x.question) + '”' : TASK_NEED_WORDS[x.why](x.id)));
        const detail = words.length ? words.slice(0, 3).join(' · ') + (words.length > 3 ? ' · +' + fmtCount(words.length - 3) : '') : str(r.detail);
        const task = asks[0] ? asks[0].id : (TASK_ID_RE.test(str(t.task)) ? t.task : (qNamed[0] ? qNamed[0].id : ''));
        out.push({
          key: 'tasks:' + domain + '/' + project, brain: 'agents', cls: 'tasks', level: 'amber',
          title: HOME_WORDS.needsProject(project), short: project, detail,
          ...(asks.length ? { question: true, asking: asks.map((x) => ({ id: x.id, q: str(x.question) })), waits: [] } : {}),
          ...(asks.length && str(asks[0].question) ? { ask: { id: asks[0].id, q: cutQuestion(asks[0].question), also: words.slice(1, 3).join(' · ') + (words.length > 3 ? ' · +' + fmtCount(words.length - 3) : ''), ...(asks[0].asker && str(asks[0].asker.label) ? { asker: asks[0].asker } : {}) } } : {}),
          fix: { kind: fixKind, label: REVIEW, target: { domain, project, task, ...lastExtra } },
        });
      }
      for (const x of merges) {
        const clash = x.clash === true;
        const closed = x.closed === true;
        const base = typeof x.base === 'string' && BRANCH_RE.test(x.base) ? x.base : '';
        const openedAt = x.opened && typeof x.opened.at === 'string' ? x.opened.at : '';
        const calm = !clash && !closed && !!openedAt;
        const news = x.news === true;
        const extra = clash ? ' · ' + MERGE_CHECK_WORDS.clashDetail : closed ? ' · ' + MERGE_CHECK_WORDS.closedDetail : '';
        const detail = calm
          ? project + ' · Opened ' + (fmtAge(openedAt, now) || 'earlier') + ', waiting for your merge'
          : news
            ? project + ' · New changes since you opened it' + extra
            : project + extra;
        out.push({
          key: 'tasks:' + domain + '/' + project + ':' + x.id, brain: 'agents', cls: 'tasks', level: 'amber', merge: true,
          ...(clash ? { clash: true } : {}),
          ...(x.pr === true ? { pr: true } : {}),
          ...(calm ? { calm: true } : {}),
          item: itemOfMerge(x),
          title: clash ? MERGE_CHECK_WORDS.clashTitle(x.id, base) : TASK_NEED_WORDS.merge(x.id),
          short: project, project,
          detail,
          check: checkOf(x.check),
          fix: { kind: fixKind, label: clash ? OPEN_THE_PROJECT : REVIEW, target: { domain, project, task: x.id, ...lastExtra } },
        });
      }
      continue;
    }
    // v4.22.0 (C1 F8): a question comes first, in its own words (quoted: they are the agent's).
    const asks = named.filter((x) => x.why === 'blocked');
    const merges = named.filter((x) => x.why === 'merge');
    const others = named.filter((x) => x.why !== 'blocked' && x.why !== 'merge');
    const parts = merges.map((x) => ({
      ...itemOfMerge(x),
      ...(x.opened && typeof x.opened.at === 'string' && x.clash !== true && x.closed !== true ? { calm: { at: x.opened.at } } : {}),
      ...(x.news === true ? { news: true } : {}),
    }));
    const words = asks.concat(named.filter((x) => x.why !== 'blocked'))
      .map((x, i) => (i === 0 && x.why === 'blocked' && str(x.question) ? x.id + ' asks: “' + cutQuestion(x.question) + '”' : TASK_NEED_WORDS[x.why](x.id)));
    const baseDetail = words.length ? words.slice(0, 3).join(' · ') + (words.length > 3 ? ' · +' + fmtCount(words.length - 3) : '') : str(r.detail);
    const mergesOnly = merges.length > 0 && asks.length === 0 && others.length === 0;
    const allCalm = mergesOnly && parts.every((p) => p.calm);
    const anyNews = mergesOnly && !allCalm && parts.some((p) => p.news);
    let detail = baseDetail;
    if (allCalm) {
      const newestAt = parts.map((p) => p.calm.at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
      detail = 'Opened ' + (fmtAge(newestAt, now) || 'earlier') + ', waiting for your merge';
    } else if (anyNews) {
      detail = 'New changes since you opened it · ' + baseDetail;
    }
    const task = TASK_ID_RE.test(str(t.task)) ? t.task : (named[0] ? named[0].id : '');
    out.push({
      key: 'tasks:' + domain + '/' + project, brain: 'agents', cls: 'tasks', level: 'amber',
      title: HOME_WORDS.needsProject(project), short: project, detail,
      ...(allCalm ? { calm: true } : {}),
      ...(mergesOnly ? { parts } : parts.length ? { keeps: parts } : {}),
      ...(asks.length ? { question: true, asking: asks.map((x) => ({ id: x.id, q: str(x.question) })), waits: named.filter((x) => x.why !== 'blocked').map((x) => x.id) } : {}),
      // v4.23.0: the same question in its parts, for a row that shows it large; `also` = what else waits there.
      ...(asks.length && str(asks[0].question) ? { ask: { id: asks[0].id, q: cutQuestion(asks[0].question), also: words.slice(1, 3).join(' · ') + (words.length > 3 ? ' · +' + fmtCount(words.length - 3) : ''), ...(asks[0].asker && str(asks[0].asker.label) ? { asker: asks[0].asker } : {}) } } : {}),
      fix: { kind: fixKind, label: REVIEW, target: { domain, project, task, ...lastExtra } },   // `last`: nobody orchestrates there, so the Tasks have no such row
    });
  }
  return out;
}

/**
 * v4.27.0: GET /api/needs rows of kind 'asks' (a cloud task waiting for the owner's answer) → Home rows.
 * Drop without domain, project or a /^T-\d{3,9}$/ task; a key twice: first wins. Same in Pro and Simple. PURE.
 */
export function askNeedRows(rows, { now = Date.now() } = {}) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.kind !== 'asks') continue;
    const domain = str(r.domain).trim();
    const project = str(r.project).trim();
    const task = str(r.task).trim();
    if (!domain || !project || !/^T-\d{3,9}$/.test(task)) continue;
    const key = str(r.key).trim() || 'asks:' + domain + '/' + project + ':' + task;
    if (seen.has(key)) continue;
    seen.add(key);
    const q = typeof r.q === 'string' ? r.q : '';
    const openedAt = r.opened && typeof r.opened === 'object' && typeof r.opened.at === 'string' && r.opened.at.trim() ? r.opened.at.trim() : '';
    const calm = !!openedAt;
    const news = !calm && r.news === true;
    const when = typeof r.since === 'string' && r.since && Number.isFinite(Date.parse(r.since)) ? shortAt(r.since, now) : '';
    const detail = calm
      ? project + ' · Opened ' + (fmtAge(openedAt, now) || 'earlier') + ', waiting for your answer'
      : news
        ? project + ' · Asked something new since you opened it'
        : when
          ? project + ' · since ' + when
          : project;
    const rawUrl = typeof r.url === 'string' ? r.url : (r.fix && r.fix.target && typeof r.fix.target.url === 'string' ? r.fix.target.url : '');
    const url = rawUrl.startsWith('https://github.com/') ? rawUrl : null;
    const pr = Number.isInteger(r.pr) && r.pr > 0 ? r.pr : null;
    const label = (r.fix && str(r.fix.label).trim()) || (pr ? 'Open #' + pr : 'Open on GitHub');
    const fix = url
      ? { kind: 'asks', label, target: { domain, project, task, url } }
      : { kind: 'tasks', label: REVIEW, target: { domain, project, task } };
    out.push({
      key,
      brain: 'agents',
      cls: 'asks',
      level: 'amber',
      question: true,
      short: project,
      project,
      title: task + ' waits for your answer',
      detail,
      ...(calm ? { calm: true } : {}),
      item: askItem(domain, project, task, q),
      fix,
    });
  }
  return out;
}

/** v4.27.0: GET /api/needs rows of kind 'stuck' (a cloud task whose check did not come, or whose order no longer matches; or a project whose cloud agents are stopped) → Home rows: the project page's row and its Not now. PURE. */
export function stuckNeedRows(rows) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.kind !== 'stuck' || (r.what !== 'unchecked' && r.what !== 'order' && r.what !== 'stopped')) continue;
    const domain = str(r.domain).trim(), project = str(r.project).trim(), all = r.what === 'stopped', task = all ? 'stop' : str(r.task).trim();
    const key = 'stuck:' + domain + '/' + project + ':' + task;
    if (!domain || !project || (!all && !/^T-\d{3,9}$/.test(task)) || out.has(key)) continue;
    const order = r.what === 'order';
    out.set(key, { key, brain: 'agents', cls: 'stuck', level: 'amber', short: project, project, ...(order ? { order: true } : {}),
      title: all ? STOPPED : task + (order ? ' was not taken' : ' was not checked'), detail: project + ' · ' + (all ? stoppedDetail(r.pr) : order ? ORDER_CHANGED : NOT_CHECKED),
      item: notSentItem(domain, project, task, all ? 'stopped' : order ? 'order' : 'not-checked'),
      fix: { kind: 'tasks', label: REVIEW, target: { domain, project, ...(all ? {} : { task }) } } });
  }
  return [...out.values()];
}

/**
 * v4.27.0: GET /api/needs rows of kind 'pass' → Home rows, one per project (first wins).
 * Drop rows without domain, project or an integer count >= 1. PURE.
 */
export function passNeedRows(rows, { split = false, now } = {}) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || r.kind !== 'pass') continue;
    const domain = str(r.domain);
    const project = str(r.project);
    const count = Number.isInteger(r.count) && r.count >= 1 ? r.count : 0;
    if (!domain || !project || !count || seen.has(domain + '/' + project)) continue;
    seen.add(domain + '/' + project);
    // The server's own words: after a look at GitHub they are the project page's.
    const words = str(r.words) || (count === 1 ? '1 task is in the cloud' : fmtCount(count) + ' tasks are in the cloud');
    const when = typeof r.since === 'string' && r.since && Number.isFinite(Date.parse(r.since)) ? shortAt(r.since, now) : '';
    const title = split ? words : HOME_WORDS.needsProject(project);
    const detail = split
      ? [project, when && 'since ' + when].filter(Boolean).join(' · ')
      : words + (when ? ' since ' + when : '');
    const repository = typeof r.repository === 'string' ? r.repository : '';
    out.push({
      key: str(r.key) || 'pass:' + domain + '/' + project,
      brain: 'agents',
      cls: 'pass',
      level: 'amber',
      pass: true,
      short: project,
      project,
      item: passItem(domain, project, words),
      title,
      detail,
      fix: {
        kind: 'pass-back',
        label: 'Bring it back',
        target: { domain, project, repository, hasPlan: r.hasPlan === true },
      },
    });
  }
  return out;
}

/** What Claude and ChatGPT saved (brain/cloud-home.js cloudRows) → Home rows. An unread plan is seen in Look: beside "came" it is no second row. PURE. */
export function cloudNeedRows(rows, o) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && r.kind === 'cloud'); const came = list.some((r) => r.key === 'cloud:came'); const W = CLOUD_NEEDS;
  const draw = (r) => {
    if (r.key === 'cloud:waits') return r.heldByName ? [W.waits(r.waiting), W.held(r.heldByName) + '. ' + W.heldLine, { kind: 'backup', label: 'Open Backup' }] : [W.waits(r.waiting), W.waitsLine, { kind: 'back-up-now', label: BACK_UP_NOW }];
    if (r.key === 'cloud:came') return [W.came(r), [listed(r.domains.slice(0, 3).map(o.nameOf).concat(r.domains.length > 3 ? fmtCount(r.domains.length - 3) + ' more' : [])), atWords(r.at, o.now)].filter(Boolean).join(' · '), { kind: 'look', label: W.look }];
    if (r.key.startsWith('cloud:idea:')) return [IDEA_WORDS.rowTitle(r.ideas), [r.project, r.headline].filter(Boolean).join(' · '), { kind: 'idea', label: 'Open', target: { domain: r.domain, project: r.project } }];
    if (r.key.startsWith('cloud:unread:')) return came ? null : [W.planUnread(o.nameOf(r.domain)), W.planUnreadLine, { kind: 'look', label: W.look }];
    const ready = r.canOrchestrate !== false;
    return [W.plan(r.project), ready ? W.planLine(r) : W.planWaitLine(r), { kind: 'plan', label: ready ? W.orchestrate : W.openProject, target: { domain: r.domain, project: r.project, sha: r.sha } }];
  };
  return list.flatMap((r) => { const d = draw(r); return d ? [{ key: r.key, brain: 'cloud', level: 'amber', title: d[0], short: d[0], detail: d[1], fix: d[2], ...(r.waiting ? { waiting: r.waiting } : {}) }] : []; });
}

/** The kinds a Team project adds to GET /api/needs (brain/needs-summary.js teamNeedsRows). */
export const TEAM_NEED_KINDS = Object.freeze(['offer', 'held-back', 'not-sent', 'team-stopped']);
/**
 * v4.19.0: those rows → Home rows. `title`, `detail` and the button's word are
 * FINAL: nothing here rewords them, and `key` stays the server's (the widget
 * reads the same one). A row that names no place to go is dropped. PURE.
 */
export function teamNeedRows(rows) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !TEAM_NEED_KINDS.includes(r.kind) || !str(r.key) || !str(r.title) || out.some((x) => x.key === r.key)) continue;
    const f = r.fix && typeof r.fix === 'object' ? r.fix : {};
    const t = f.target && typeof f.target === 'object' ? f.target : null;
    if (!t || !str(f.label)) continue;
    out.push({ key: r.key, brain: 'agents', cls: r.kind, level: 'amber', title: r.title, short: r.title, detail: str(r.detail),
      domain: str(r.domain), project: str(r.project), ...(r.reason ? { teamReason: str(r.reason) } : {}), ...(r.from ? { from: r.from } : {}),
      fix: f.kind === 'door' ? { kind: 'door', label: f.label, door: t, target: t } : { kind: 'page', label: f.label, target: t } });
  }
  return out;
}

/**
 * v4.19.0 (contract §9.1): the fast lane is on and STOPPED. The connection's
 * own node carries no ◆; this is its one row, with the one press that mends it
 * (the lane's card in Setup). Home and the widget both get it here. PURE.
 */
export function laneNeedRows(presence, now = Date.now()) {
  const c = presence && presence.lane ? arrivals({ lane: presence.lane, now }).connection : null;
  if (!c || c.state !== 'stopped') return [];
  const door = { section: 'backup', item: 'backup', flow: 'lane' };
  return [{ key: 'backup:lane', brain: 'backup', title: KEEP_COMPUTERS_IN_STEP, short: KEEP_COMPUTERS_IN_STEP, detail: c.words,
    fix: { kind: 'door', label: FIX_IN_SETUP, door, target: door } }];
}

/** An agent nobody heard from for this long is no longer said to work (the pictures' rule too). */
export const QUIET_MS = 2 * 60 * 60 * 1000;
/** Reported agents at work in the cloud, for Simple's sentence: the ones Pro's picture calls "started …", without loading it. PURE. */
export function cloudAtWork(presence, now = Date.now()) {
  const items = presence && presence.workers && Array.isArray(presence.workers.items) ? presence.workers.items : [];
  return items.filter((w) => {
    if (!w || !str(w.id) || w.asks === true || w.held === true || (w.where !== 'cloud' && w.place !== 'cloud') || w.ended || !['started', 'works', 'last-heard'].includes(str(w.state))) return false;
    const signs = [w.started, w.heard, w.at].map((t) => Date.parse(t || '')).filter(Number.isFinite);
    return !signs.length || now - Math.max(...signs) < QUIET_MS;
  }).length;
}
/** How this computer's connection and backup stand, for Simple's last line: what Pro's picture says of them (whoModel), without loading it. PURE. */
export function backupPlace(presence, now = Date.now()) {
  if (!presence || presence.ok !== true) return null;
  return { connection: arrivals({ lane: presence.lane, now, computers: (Array.isArray(presence.others) ? presence.others : []).filter((c) => c && str(c.name)) }).connection,
    backupConnected: !!(presence.lane && presence.lane.backupConnected === true) };
}

/**
 * v4.17.0 (contract §3.3): a project's need rows AS COUNTED — the ONE answer
 * of shared/project-mark.js (the sidebar, the project header and Setup ask it
 * too): null when the project is not counted (not checked here, a reading
 * older than a day, waiting for its first handoff); otherwise its rows minus
 * an older skill (A9), the folder of a knowledge-only project (v4.14.2) and
 * every this-computer need of a project not in use here (the idle rule).
 * A kept "newer handoffs" item (Back up now's) rides along. Snoozes are
 * applied by applySnooze. Home's rows and its Agents' brain card both count
 * THIS. PURE.
 */
export function countedNeedRows(p, sync, now = Date.now(), hereName = '') {
  const rows0 = projectNeedRows(p, sync, { keepStale: true });
  const mk = projectMark({ domain: p.domain, project: p.project, needRows: rows0.filter((x) => x.kind !== 'sync-incoming'),
    checkedAt: p.keptAt, inUse: p.inUse, knowledgeOnly: p.knowledgeOnly === true, savedAnywhere: p.savedAnywhere }, { now, hereName: hereName || '' });
  if (mk.kind === 'open-to-check' || mk.kind === 'unknown' || mk.kind === 'waiting' || projectReading(p, now).state !== 'fresh') return null;
  return rows0.filter((x) => {
    if (x.kind === 'sync-incoming') return true;
    // ONE rule with projectMark (shared/project-mark.js countsHere): A9, v4.14.2, the idle rule.
    return countsHere(needClass(x), { inUse: p.inUse, knowledgeOnly: p.knowledgeOnly === true });
  });
}

/**
 * v4.17.0 owner decision M8 (2026-12-13; s05b): Setup's not-ready required
 * sections are ONE quiet row on Home — "Setup: N steps left", ONE "Fix in
 * Setup" at Setup's next section — never one row per section. It is a ◆
 * (counted once, in the rail's Home count too) only when a section that was
 * STARTED is not ready; a fresh install (nothing started) reads "Not yet",
 * never ◆. PURE. Returns [] or [row].
 */
export const SETUP_ROW_KEY = 'setup';
const SETUP_ROW_SECTIONS = Object.freeze(['get-started', 'your-brain', 'team', 'connect']);
export function setupNeedRows(ov) {
  if (!ov || ov.v !== 2 || !Array.isArray(ov.sections)) return [];
  // Agents' brain's projects and Backup's needs are rows of their own (one door per need).
  const left = ov.sections.filter((sec) => setupSectionNeeds(sec) && SETUP_ROW_SECTIONS.includes(sec.id));
  if (!left.length) return [];
  const started = left.some((sec) => sectionMarker(sec).kind === 'needs-you');
  const nextSec = (ov.next && left.find((x) => x && x.id === ov.next.section)) || left[0];
  const n = left.length;
  const nextWord = 'Next: ' + (nextSec && str(nextSec.title) ? nextSec.title : 'Setup');
  return [{
    key: SETUP_ROW_KEY, brain: 'setup', quiet: !started,
    title: 'Setup: ' + fmtCount(n) + (n === 1 ? ' step left' : ' steps left'),
    detail: (started ? '' : 'Not yet · ') + nextWord,
    fix: { kind: 'door', label: FIX_IN_SETUP, door: { section: nextSec.id, ...(ov.next && ov.next.section === nextSec.id && str(ov.next.item) ? { item: ov.next.item } : {}) } },
  }];
}

/**
 * Fix round 2 (re-audit R1): a project's need rows from its kept reading, the
 * ONE list Home's Needs you rows, the rail's Home count and the Agents' brain
 * card all count. A "sync-incoming" item (another computer's newer notes) is
 * STALE when this computer's last backup ran after the reading was kept: that
 * backup brought in everything the reading knew about (audit F2 b). Stale
 * items are dropped, or kept marked `stale` with { keepStale: true }. PURE.
 */
export function projectNeedRows(p, sync, o = {}) {
  const rows = Array.isArray(p && p.needRows) ? p.needRows.filter((r) => r && str(r.title))
    : (Array.isArray(p && p.needs) ? p.needs.filter((x) => typeof x === 'string' && x).map((x) => ({ title: x, use: '' })) : []);
  // ONE rule with projectMark and the needs-summary (shared/project-mark.js isStaleIncoming).
  const last = sync && sync.configured === true && typeof sync.lastSync === 'string' ? sync.lastSync : null;
  const marked = rows.map((r) => (isStaleIncoming(r, p && p.keptAt, last) ? { ...r, stale: true } : r));
  return o.keepStale ? marked : marked.filter((r) => !r.stale);
}

/** ONE count: what the header, the rail, the sentence and the band's badge say.
 *  A grouped row stands for `count` projects (its own), every other row for one. PURE. */
export function needsCount(list) {
  // M8: the quiet Setup row ("Not yet") and calm opened rows are said, never counted as a ◆.
  return (Array.isArray(list) ? list : []).reduce((n, it) => n + (it && (it.quiet === true || it.calm === true) ? 0 : it && Number.isInteger(it.count) && it.count > 0 ? it.count : 1), 0);
}


/** A need row's P7-4 reason word: its own `reason` (home.js adds it from the
 *  harness's state), else the word after "‹Harness› · " in its title. */
export function reasonOfRow(row) {
  if (row && str(row.reason)) return row.reason;
  const t = row && str(row.title) ? row.title : '';
  const i = t.lastIndexOf(' · ');
  return row && row.tool && i > 0 ? t.slice(i + 3) : '';
}
/** "Instructions old" → "instructions-old" (the key’s reasonId). */
export function reasonId(word) {
  return String(word || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// ═══════════════════════════════════════════════════════════════════════════
// NOT NOW (v4.13.0 N-8; v4.26.0, the owner's rule: every warning can be put away)
// ═══════════════════════════════════════════════════════════════════════════
// THIS COMPUTER ONLY. The rule is shared/needs-snooze-rule.js (the server refuses the same keys). Home is given it with
// the reading as { rule, items }: without either nothing is put off and nothing offers it.

const knownReason = (k) => { const r = String(k || '').split(':').pop(); return SERIOUS_REASONS.includes(r) || SNOOZABLE_REASONS.includes(r); };
/**
 * A row as the rule knows it: { key, count?, word?, detail?, n? }. The key names the matter, the words what about it.
 * Never an age or a "checked …" line (they would bring a row back at every reading). The project page keys the same
 * matters the same way (views/memory.js), Backup too (views/sync.js). PURE.
 */
export function snoozeItemOf(it) {
  if (str(it.snoozeKey) && (it.brain === 'you' || knownReason(it.snoozeKey))) {
    const o = { key: it.snoozeKey };
    if (Number.isFinite(it.snoozeCount)) o.count = it.snoozeCount;
    if (typeof it.snoozeWord === 'string' && it.snoozeWord) o.word = it.snoozeWord;
    return o;
  }
  const key = str(it.key);
  if (key === 'left:github:backup' && it.stopped === true) return backupItem({ id: 'token-refused' });
  if (/^backup:/.test(key) && it.put) return { key, ...it.put };
  if (/^left:(harness:)/.test(key) && it.level === 'red') return cantItem(key.slice('left:harness:'.length), it.detail);
  // A question: an agent stands still. One alone has the project page's own key; several, or a merge beside it, are one row here.
  if (it.question && it.asking) {
    const p = it.fix.target, one = it.asking.length === 1 && !it.waits.length ? it.asking[0] : null;
    return one ? askItem(p.domain, p.project, one.id, one.q) : { key: 'asks:' + keyId(p.domain + '/' + p.project), word: it.asking.map((x) => x.id + ' ' + x.q).join('\n'), detail: it.waits.join(' ') };
  }
  // A split merge row (Pro): ONE key and fingerprint with its project's page (mergeItem).
  if (it.item && str(it.item.key)) return it.item;
  if (it.merge) {
    const p = (it.fix && it.fix.target) || {};
    const own = p.domain && p.project && p.task
      ? 'tasks:' + keyId(p.domain + '/' + p.project + ':' + p.task)
      : (/^tasks:[A-Za-z0-9._/@#+:-]{1,170}$/.test(key) ? key : 'tasks:' + keyId(key));
    const word = [str(it.title), it.check && str(it.check.words)].filter(Boolean).join(' · ');
    return { key: own, word, ...(str(it.detail) ? { detail: str(it.detail) } : {}) };
  }
  if (it.cls === 'team-stopped') return teamStoppedItem(it.domain, it.project, it.teamReason, it.detail);
  const t = it.fix && it.fix.target;
  // An agent's row has only its place in the list as its key: what it is about names it here.
  const own = it.brain === 'agents' && /:(incoming:)?\d+$/.test(key) && t && t.project ? 'need:' + keyId(t.domain + '/' + t.project + ':' + (str(it.cls) && it.cls !== 'other' ? it.cls : keyId(it.title)))
    : key === 'agents:incoming' && it.projects ? key : /^[a-z-]+(:[A-Za-z0-9._/@#+:-]{1,170})?$/.test(key) ? key : key.split(':')[0] + ':' + keyId(key);
  // What the second line says is part of the matter, except where it only tells a time.
  const says = /^(left|models|tasks|agents|not-sent|backup):?/.test(own) && !/ago\b/.test(str(it.detail)) ? str(it.detail) : '';
  return { key: own, word: str(it.title), ...(says ? { detail: says } : {}) };
}
export const fmtBackDay = backDay;

/**
 * What is put off now, and what is not. PURE.
 *   rows; o.rule { isSnoozable(key), isSnoozed(item, entry, now) } or null; o.items GET /api/needs/snooze `items` (null = not read)
 * → { active: [...] (each `snoozable`; the first is the one primary), snoozed: [...] (each with `until`) }
 */
export function applySnooze(needs, o = {}) {
  const list = Array.isArray(needs) ? needs : [];
  const rule = o.rule && typeof o.rule.isSnoozable === 'function' && typeof o.rule.isSnoozed === 'function' ? o.rule : null;
  const items = Array.isArray(o.items) ? o.items : null;
  const now = num(o.now) !== null ? o.now : Date.now();
  const active = [];
  const snoozed = [];
  for (const it of list) {
    if (Array.isArray(it.parts) && it.parts.length) {
      const ok = !!(rule && items && it.quiet !== true && it.parts.every((pt) => pt && rule.isSnoozable(pt.key)));
      const said = ok ? { snoozable: true, putItem: it.parts[0], putParts: it.parts } : { snoozable: false };
      if (ok) {
        const matched = it.parts.map((pt) => {
          const e = items.find((x) => x && x.key === pt.key);
          return e && rule.isSnoozed(pt, e, now) ? e : null;
        });
        if (matched.every(Boolean)) {
          const soonest = matched.map((e) => e.until).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
          snoozed.push({ ...it, ...said, serious: it.parts.some((pt) => isSerious(pt.key)), until: soonest, primary: false });
          continue;
        }
        const openedParts = it.parts.filter((pt) => pt.calm);
        if (openedParts.length && it.parts.every((pt, idx) => matched[idx] || pt.calm)) {
          const newestAt = openedParts.map((pt) => pt.calm.at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
          const detail = 'Opened ' + (fmtAge(newestAt, now) || 'earlier') + ', waiting for your merge';
          active.push({ ...it, ...said, calm: true, detail });
          continue;
        }
      }
      active.push({ ...it, ...said });
      continue;
    }
    // A row that only says "Not yet" is not a warning; its press is Setup's.
    const item = rule && items && it.quiet !== true ? snoozeItemOf(it) : null;
    const ok = !!item && rule.isSnoozable(item.key);
    const entry = ok ? items.find((x) => x && x.key === item.key) : null;
    const said = ok ? { snoozable: true, putItem: item } : { snoozable: false };
    if (entry && rule.isSnoozed(item, entry, now)) snoozed.push({ ...it, ...said, serious: isSerious(item.key), until: entry.until, primary: false });
    else active.push({ ...it, ...said });
  }
  const firstIdx = active.findIndex((it) => !it.calm && !it.pass);
  return { active: active.map((it, i) => ({ ...it, primary: i === firstIdx })), snoozed };
}

/** The keys a row stands for: all its parts where it has parts (one row per project), and the parts it only keeps. */
const rowKeys = (x) => {
  if (!x) return [];
  const parts = [x.putParts, x.parts].find((l) => Array.isArray(l) && l.length);
  const own = parts ? parts.map((p) => p.key) : [(x.putItem || snoozeItemOf(x)).key];
  return own.concat((Array.isArray(x.keeps) ? x.keeps : []).map((p) => p.key)).filter(Boolean);
};
const levelKeys = (lv) => (!lv ? [] : Array.isArray(lv) ? lv.flatMap(rowKeys) : ['red', 'amber', 'grey', 'put'].flatMap((k) => (lv[k] || []).flatMap(rowKeys)));
/**
 * The keys whose matter is over: put off, and not among the rows any more. Only for a whole reading (`sure`): the same
 * thing happening again later is then a new row, not one still put off. Backup's needs are left alone (a backup that worked
 * ends their Not now at the server), but for a secret or a folder that is gone: the next one is another. A question put
 * off on its project's page (`asks:‹project›:‹task›`) has no row of its own here, so it is left too. When `other` holds
 * the other level's wording (`split` flipped) of the same reading, a task/ask key present in either wording stays. PURE.
 */
export function overKeys(levels, items, sure, other) {
  if (!sure || !Array.isArray(items)) return [];
  const have = new Set(levelKeys(levels));
  const also = new Set(levelKeys(other));
  const sbRefused = [...have].some((k) => /^left:github:sb:/.test(k));
  return items.map((e) => e.key).filter((k) => /^(?:(?:cant|left|models|cloud|tasks|need|refused|team|offer|held-back|not-sent|team-stopped):|asks:[^:]+$|backup:(?:secret-in-repo|nested-repo)$)/.test(k) && !have.has(k) && !(/^(?:tasks|asks?):/.test(k) && also.has(k)) && k !== 'cloud:waits' && !(sbRefused && /^refused:/.test(k)));   // how many wait is asked beside the reading
}

/** Backup need titles, BACKS_UP and isAutoPaused live in views/home/backup-state.js (re-exported above). */

/**
 * How many of each brain's sources The Curator could not say anything about: a domain never
 * scanned or changed since its scan, a project with no fresh reading here, a Shared Brain whose
 * waiting pages could not be counted. The clear line names them ("2 domains not checked yet"), so
 * Home never reads as a clearance of something nobody looked at. A source that needs you is a row
 * of the list, so it is not counted here. → { you, team, agents }. PURE.
 */
export function uncheckedSources(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const L = o.left && o.left.known ? o.left : null;
  const waits = new Set(taskNeedRows(o.taskNeeds).map((x) => x.fix.target.domain + '/' + x.fix.target.project)
    .concat(askNeedRows(o.taskNeeds).concat(stuckNeedRows(o.taskNeeds)).map((x) => x.fix.target.domain + '/' + x.fix.target.project))
    .concat(teamNeedRows(o.taskNeeds).map((x) => x.domain + '/' + x.project)));
  return {
    // A domain the background scan is reading now has no answer yet either (C-7).
    you: yourDomains(o.domains).filter((d) => { const k = domainHealth(d).kind; return k === 'unknown' || (k === 'off' && !!o.background && o.background.running === d.slug); }).length,
    team: (o.team && o.team.enabled === true && Array.isArray(o.team.connections) ? o.team.connections : []).filter((c) => TM.sendState(c, now).kind === 'unknown').length,
    agents: (Array.isArray(o.projects) ? o.projects : []).filter((p) => {
      const key = p.domain + '/' + p.project;
      if (waits.has(key) || p.savedAnywhere === false) return false;
      // Setup's answer knows the project: its word decides (one answer with the sidebar and Setup).
      const line = L ? L.projects.find((l) => l.key === 'project:' + key) : null;
      if (line) { const f = faceOf(line); return line.markKind === 'unknown' && f.markKind !== 'error' && f.markKind !== 'needs-you'; }
      const read = Array.isArray(p.needs) || Array.isArray(p.needRows);
      return !read || projectReading(p, now).state === 'old';
    }).length,
  };
}

/**
 * Reaudit N1 — HOME'S CLEAR LINE, the needs list's own line when it is empty
 * (v4.12.0 screen note C4: said in the needs place, naming what was not
 * checked). "✓ Nothing needs you right now" ONLY when every source was read;
 * when any is unknown, a neutral "○ Nothing needs you · 4 domains not checked
 * yet" — not checked is neither a need nor a clearance. `counts` is
 * uncheckedSources' result, `setup: true` while Setup's first reading is under way.
 * v4.23.0: with a part that could not be read (`missing`, named by unreadLine
 * right under this line) it says only that: nothing is cleared.
 */
const UNCHECKED_NOUN = Object.freeze({ you: ['domain', 'domains'], team: ['Shared Brain', 'Shared Brains'], agents: ['project', 'projects'] });
export function homeClearLine(counts, missing) {
  if (Array.isArray(missing) && missing.length) return { kind: 'unknown', word: 'Not everything was checked', unchecked: missing.length };
  const per = HOME_BRAINS.map((b) => [b, counts && Number.isInteger(counts[b]) ? counts[b] : 0]).filter(([, k]) => k > 0);
  const n = per.reduce((t, [, k]) => t + k, 0);
  const setup = !!counts && counts.setup === true;
  if (!n && !setup) return { kind: 'ready', word: 'Nothing needs you right now', unchecked: 0 };
  const parts = per.map(([b, k]) => fmtCount(k) + ' ' + (UNCHECKED_NOUN[b] || ['source', 'sources'])[k === 1 ? 0 : 1]).concat(setup ? [BRAIN_NAMES.setup] : []);
  return { kind: 'unknown', word: 'Nothing needs you · ' + listed(parts) + ' not checked yet', unchecked: n + (setup ? 1 : 0) };
}

/**
 * The foot's one word about the backup, in both modes: a brain that exists only here, and an
 * automatic backup that stopped to ask you (never a need of its own, so it is said here). Anything
 * else is Backup's and the rail's. A status that could not be read says nothing. PURE.
 */
export function footNote(s, hasBrain) {
  if (!s) return null;
  if (s.configured === false) return hasBrain ? { kind: 'only-here', words: 'only on this computer', press: 'Back up…' } : null;
  if (s.configured !== true) return null;
  return isAutoPaused(s) ? { kind: 'auto-paused', words: 'automatic backup paused', press: 'Open Backup' } : null;
}

/**
 * The line under "Home". When an agent can't work it says so and how much more waits ("An agent
 * can’t work. Seven more things need you."), counted from the levels the page lists. Else who is at
 * work, from a real task (aliveSentence). Else nothing: what works stays quiet. PURE.
 */
export function homeLine(levels, m, o) {
  const red = levels ? needsCount(levels.red) : 0;
  if (red) {
    const more = Math.max(0, (levels.badge || 0) - red);
    return (red === 1 ? LEVEL_TITLES.red : numberWord(red) + ' agents can’t work') + '.'
      + (more ? ' ' + numberWord(more) + (more === 1 ? ' more thing needs you.' : ' more things need you.') : '');
  }
  const alive = aliveSentence(m);
  if (!alive) return '';
  const cloud = o && Number.isInteger(o.cloud) && o.cloud > 0 ? o.cloud : 0;
  return alive + (cloud ? ', ' + fmtCount(cloud) + ' in the cloud' : '') + '.';
}

// ═══════════════════════════════════════════════════════════════════════════
// WHO IS AT WORK (GET /api/presence, local and read-only)
// ═══════════════════════════════════════════════════════════════════════════
// Home says it in one sentence and names the agent that asks you something; the
// widget (brain/glance.js) lists it. "in use now" = it called The Curator from
// this computer within 10 min; "open now" = its connection runs here. The
// Claude app is one row (N-6): its chat is never an agent of its own. Another
// computer or person is only what it saved, never live (N-5).

/** v4.21.0 (scale): at most this many agents of this computer are listed. */
export const PRESENCE_ROWS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

const PRESENCE_STATES = new Set(['in-use-now', 'open-now', 'used', 'set-up-later']);
/** One row's state: the server's `state` when it sent one, else derived the
 *  same way from the v4.12 fields — in use now › open now › used. */
export function presenceStateOf(h) {
  if (h && PRESENCE_STATES.has(h.state)) return h.state;
  if (h && h.inUseNow === true) return 'in-use-now';
  if (h && h.openNow === true) return 'open-now';
  return 'used';
}
const STATE_RANK = { 'in-use-now': 0, 'open-now': 1, used: 2, 'set-up-later': 3, chat: 4 };
const isOpen = (h) => !!h && (h.openNow === true || h.state === 'open-now' || h.state === 'in-use-now');

/** Who is at work, here and as far as the saves of others say. null when presence was not read. PURE. */
export function presenceModel(p, o = {}) {
  if (!p || p.ok !== true) return null;
  // This clock, never the answer's own `now`: the answer is kept, and its ages would stand still with it.
  const now = num(o.now) !== null ? o.now : Date.now();
  const all = (Array.isArray(p.here) ? p.here : []).filter((h) => h && str(h.id) && str(h.label));
  // N-6: a chat-app entry beside a harness row of the same app is that row's chat, not a second one.
  const here = all.filter((h) => !(h.kind === 'chat-app' && all.some((x) => x !== h && x.id === h.id && x.kind !== 'chat-app')));
  const idleIn = (Array.isArray(p.hereIdle) ? p.hereIdle : []).filter((h) => h && str(h.label));
  const chatOnly = (h) => !isOpen(h) && h.id === 'claude-desktop' && h.chat && str(h.chat.lastUsedAt);
  const rows = here.filter((h) => presenceStateOf(h) !== 'set-up-later' || isOpen(h) || chatOnly(h)).concat(idleIn.filter((h) => isOpen(h) || chatOnly(h)));
  const chips = rows.map((h) => {
    const chat = h.kind === 'chat-app' || !!chatOnly(h);
    const st = presenceStateOf(h);
    const state = chat ? 'chat' : (st === 'set-up-later' || (st === 'used' && h.openNow === true) ? 'open-now' : st);
    return {
      id: h.id, label: h.label, chat, state, live: state === 'in-use-now', open: state === 'open-now',
      agent: str(h.agent), task: chat ? null : taskLineOf(h.task), mono: monogram(h.id, h.label),
      // Open rows by when they opened, the rest by their last call.
      at: (state === 'open-now' && Date.parse(h.openSince)) || Date.parse(h.lastUsedAt) || 0,
    };
  }).sort((a, b) => ((STATE_RANK[a.state] ?? 5) - (STATE_RANK[b.state] ?? 5)) || (b.at - a.at))
    // Listed only while it is active: in use now, open now, on a task, or used in the last 24 h.
    .filter((c) => c.live || c.open || !!c.task || (c.at > 0 && now - c.at <= DAY_MS)).slice(0, PRESENCE_ROWS);
  const others = (Array.isArray(p.others) ? p.others : []).filter((c) => c && str(c.name)).map((c) => {
    const open = (Array.isArray(c.open) ? c.open : []).filter((x) => x && str(x.harnessId));
    const saves = (Array.isArray(c.saves) ? c.saves : []).filter((s) => s && str(s.label) && str(s.at));
    // One row per harness: what was open at that backup, and its newest save (the newest that names a task).
    const ids = [...new Set(open.map((x) => x.harnessId).concat(saves.map((s) => s.harnessId)))];
    return { key: c.key, name: c.name, saves: ids.map((id) => {
      const mine = saves.filter((s) => s.harnessId === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const sv = mine[0] || null;
      const o1 = open.find((x) => x.harnessId === id);
      const tk = mine.find((s) => s.task && typeof s.task === 'object');
      const label = (sv && sv.label) || (o1 && str(o1.label) ? o1.label : id);
      return { agent: str((tk || sv || {}).agent), id, label, mono: monogram(id, label), task: tk ? taskLineOf(tk.task) : null, at: sv ? sv.at : '' };
    }) };
  });
  // Amendment O1: a person GitHub never confirmed is a name, and nothing they saved is shown.
  const people = (Array.isArray(p.people) ? p.people : []).filter((x) => x && str(x.name)).map((x) => ({
    key: 'person:' + String(x.person), name: x.name, known: x.confirmation !== 'never',
    saves: x.confirmation === 'never' ? [] : (Array.isArray(x.saves) ? x.saves : []).filter((s) => s && str(s.label) && str(s.at)).map((s) => (
      { agent: '', id: str(s.harnessId), label: s.label, mono: monogram(s.harnessId, s.label), task: taskLineOf(s.task), at: s.at, project: str(s.project) })),
  }));
  const tasks = chips.concat(...others.concat(people).map((c) => c.saves)).filter((c) => c.task);
  for (const c of tasks) if (sentUntaken(p, c.task)) c.task = { ...c.task, untaken: true };
  return { thisComputer: p.thisComputer && str(p.thisComputer.name) ? p.thisComputer.name : 'This computer', chips, others, people, hasTasks: tasks.length > 0 };
}

// ── The task an agent is on (contract v4180 §6) ─────────────────────────────
/** A task state (wire value) → its marker kind and its ONE word (contract §1.1). */
export const TASK_MARK = Object.freeze({
  'todo': Object.freeze(['off', TASK_STATES[0]]),
  'in-progress': Object.freeze(['working', TASK_STATES[1]]),
  'in-review': Object.freeze(['waiting', TASK_STATES[2]]),
  'merged': Object.freeze(['ready', TASK_STATES[3]]),
  'blocked': Object.freeze(['needs-you', TASK_STATES[4]]),
  'canceled': Object.freeze(['off', TASK_STATES[5]]),
  'done': Object.freeze(['ready', TASK_STATES[6]]),
});
export const TASK_ID_RE = /^T-\d{3,}$/;
/** Blocked always waits on you (§2.4 rule 5): the line says so. */
export const ASKS_YOU = 'asks you';

/** presence's `task` → the chip's task line, or null when it is not a task the Spec could hold. PURE. */
export function taskLineOf(t) {
  if (!t || typeof t !== 'object' || !TASK_ID_RE.test(str(t.id)) || !TASK_MARK[t.state]) return null;
  const [kind, word] = TASK_MARK[t.state];
  const movedAt = str(t.movedAt) && Number.isFinite(Date.parse(t.movedAt)) ? str(t.movedAt) : '';
  return { id: t.id, title: str(t.title).slice(0, 120), state: t.state, kind,
    // A reviewer's line reads "reviewing ‹title›" only when the server says it reviews it.
    verb: t.as === 'review' && t.state === 'in-review' ? 'reviewing' : '',
    // v4.19.0: in a Team project somebody else plans (`from` = whose words the task is), so its question is theirs.
    word: t.state === 'blocked' && !t.from && t.asks !== 'planner' ? word + ' · ' + ASKS_YOU : word, project: str(t.project),
    ...(movedAt ? { movedAt } : {}) };
}

/** The task ended in the cloud by GitHub's word, and no agent here has said so yet: `finished` or `closed`, else ''. PURE. */
export function goneInCloud(p, task) {
  const hit = (p && p.workers && Array.isArray(p.workers.gone) ? p.workers.gone : []).find((g) => g && g.task === task.id && g.project === task.project);
  return hit ? (hit.how === 'closed' ? 'closed' : 'finished') : '';
}
/** v4.27.0: the task lies in the cloud and no agent there has taken it yet, or it waits for your answer: nobody is said to work on it. PURE. */
export function sentUntaken(p, task) {
  if (goneInCloud(p, task)) return true;
  const items = p && p.workers && Array.isArray(p.workers.items) ? p.workers.items : [];
  return items.some((w) => w && !w.ended && w.task === task.id && w.project === task.project
    && (w.where === 'cloud' || w.place === 'cloud')
    && (w.asks === true || (w.pass === true && w.sent && !w.taken)));
}

const numberWord = (n) => (n >= 0 && n <= 10 ? NUMBER_WORDS[n] : fmtCount(n));
const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/**
 * Home's sentence while orchestration is on — "Four agents are working on
 * project ticket-search" — counted from the agents the presence reading names
 * with a task (every computer). Null when no agent is on a task. PURE.
 */
export function aliveSentence(m) {
  if (!m) return null;
  // v4.19.0 (picture 09): with other people, the people are counted: you, and everyone whose agents saved there.
  const shared = new Map();
  for (const x of m.people || []) for (const s of x.saves) if (s.project) shared.set(s.project, (shared.get(s.project) || new Set()).add(x.key));
  if (shared.size) {
    const k = new Set([...shared.values()].flatMap((x) => [...x])).size + 1;
    return HOME_U3.peopleWork(numberWord(k), [...shared.keys()]);
  }
  if (!m.hasTasks) return null;
  const by = new Map();
  for (const r of m.chips.concat(...m.others.map((c) => c.saves))) {
    if (!r.task || r.task.untaken) continue;
    const proj = r.task.project || '';
    if (!by.has(proj)) by.set(proj, new Set());
    by.get(proj).add(r.agent || r.id + '@' + (m.chips.includes(r) ? 'here' : 'there'));
  }
  const all = new Set([...by.values()].flatMap((x) => [...x]));
  const n = all.size;
  if (!n) return null;
  const projects = [...by.keys()].filter(Boolean);
  const where = projects.length ? ' on ' + HOME_U3.onProjects(projects) : '';
  return numberWord(n) + (n === 1 ? ' agent is working' : ' agents are working') + where;
}

/** Agents with a task of one project, on every computer (the count aliveSentence says). PURE. */
export function agentsOnProject(m, project) {
  if (!m || !project) return 0;
  const seen = new Set();
  for (const r of m.chips) if (r.task && !r.task.untaken && r.task.project === project) seen.add(r.agent || r.id + '@here');
  for (const c of m.others) for (const r of c.saves) if (r.task && !r.task.untaken && r.task.project === project) seen.add(r.agent || r.id + '@' + c.key);
  return seen.size;
}

/**
 * Who asks, for a need row that holds an agent's question: the row's own `ask`
 * ({ id, q, also }) with the agent, its tile and the task's title where the
 * presence reading names that task. What nobody told us is left out. PURE.
 */
export function askerOf(row, m) {
  const t = row && row.fix && row.fix.target ? row.fix.target : {};
  const on = (r, where) => (r.task && r.task.id === row.ask.id && r.task.project === t.project ? { label: r.label, mono: r.mono, title: r.task.title, where } : null);
  // The server knows whose report or plan asks; presence only says who is on the task (the last resort).
  const a = row && row.ask && row.ask.asker;
  if (a) return { label: a.label, mono: monogram(a.id, a.label), title: str(a.title), where: str(a.where) };
  if (!m || !row || !row.ask) return null;
  for (const r of m.chips) { const x = on(r, ''); if (x) return x; }
  for (const c of m.others.concat(m.people)) for (const r of c.saves) { const x = on(r, c.name); if (x) return x; }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.17.1 (package UI; owner approval A31, findings C1–C6, R5) — THREE LEVELS
// ═══════════════════════════════════════════════════════════════════════════
// Home shows ONE row per project or agent that Setup can fix, from the SAME
// answer as Setup's head and the rail (views/setup/left.js), in three levels:
// red "An agent can't work", amber "Needs you", grey "When you have time".
// A project's setup rows that came from the needs-summary (one per harness
// per file) are dropped here: their project's ONE row stands for them (C1).
// What Setup does not do stays as it was (a Team send, a Backup need, newer
// handoffs waiting, a save under another name), amber; Health reviews are
// grey and never counted in Setup's figure (R5).

export const LEVEL_TITLES = Object.freeze({ red: 'An agent can’t work', amber: 'Needs you', grey: 'When you have time' });

function ownedBySetup(it, left) {
  if (!it) return false;
  // v4.20.0 (F66): a token GitHub refused is one of Setup's own items (GitHub access), so it is one row here.
  const listed = (re) => left.items.some((i) => re.test(i.key));
  if (it.key === 'backup:token-refused') return listed(/^github:backup$/);
  if (it.teamReason === 'team-token-refused') return listed(/^github:sb:/);
  if (it.key === SETUP_ROW_KEY || it.brain === 'setup' || it.key === 'agents:folders') return true;
  // v4.19.0: a computer without the GitHub token of a Team project is one of Setup's own items (setup/left.js).
  if (it.teamReason === 'team-no-connection') return true;
  if (it.brain !== 'agents' || it.fix && it.fix.kind === 'back-up-now') return false;
  return SETUP_OWNED_CLASSES.includes(typeof it.cls === 'string' && it.cls ? it.cls : needClass({ needId: it.needId || '', title: it.title, reason: it.snoozeWord }));
}

/** A Setup item → its Home row (one door: the item's own card in Setup). PURE. */
export function leftRow(item) {
  const door = item.kind === 'github' ? item.target : item.kind === 'section' ? { section: item.section }
    // Changes to commit: one project's are on its own page; several share one card (What is left, B6).
    : item.kind === 'commit' ? (item.projects.length === 1 ? projectTarget(item.projects[0].domain, item.projects[0].project) : { section: 'agents-brain', left: 'commit' })
      : { section: item.kind === 'agent' ? 'connect' : 'agents-brain', item: item.key };
  const copy = item.group === 'copy' && str(item.project || item.title) ? { project: str(item.project || item.title), folders: Array.isArray(item.folders) ? item.folders.slice() : [] } : null;
  return {
    key: 'left:' + item.key, brain: item.kind === 'section' || item.kind === 'github' ? 'setup' : 'agents', level: item.level, setup: true, ...(item.stopped === true ? { stopped: true } : {}),
    ...(copy ? { copy, item: copyItem(item.domain, item.project || item.title) } : {}),
    // second review 16: a project is named as one ("Project engine-sim"), as the sidebar and the needs list already do
    title: item.kind === 'project' && str(item.title) ? projectRow(item.title) : item.title, detail: item.detail, short: item.kind === 'project' && str(item.title) ? projectRow(item.title) : item.title,
    fix: { kind: 'door', label: FIX_IN_SETUP, door },
  };
}

/**
 * Home's rows in three levels. `needs` = homeNeeds(…); `left` = views/setup/left.js leftModel(…); `off` = { rule, items, now }
 * (what is put off, applySnooze). → { red, amber, grey, put, badge, tone, setupRows }
 * `badge` (the ONE number: Home, the rail, the widget, the menu bar) counts red + amber, and those put off that are
 * serious, while they last; `tone` is 'error' when an agent can't work. `setupRows` = the red and amber rows that open
 * Setup, counted as listed; it must equal left.count (test-setup-left.js). PURE.
 */
export function homeLevels(needs, left, off = null) {
  const out = { red: [], amber: [], grey: [] };
  const L = left && left.known ? left : null;
  for (const it of Array.isArray(needs) ? needs : []) {
    if (L && ownedBySetup(it, L)) continue;
    if (it.brain === 'you' && it.fix && it.fix.kind === 'review') {
      out.grey.push({ ...it, level: 'grey', title: 'Your brain · ' + (it.name || it.short || ''), detail: fmtCount(it.choices || 0) + ((it.choices || 0) === 1 ? ' choice waits' : ' choices wait') + ' in Health', primary: false });
      continue;
    }
    const lv = it.later ? 'grey' : 'amber';
    out[lv].push({ ...it, level: lv, primary: false });
  }
  // What a project's GitHub was asked about (`sent`) stands in Setup only, as a grey card (owner, 2026-12-28). A folder without a remote and a Team project (`commit`) are rows here, as before.
  if (L) for (const item of L.items) if (item.kind !== 'sent') out[item.level].push(leftRow(item));
  // An agent's question first (v4.22.0); then Setup's items in Setup's own order; then the rest; calm rows last.
  const rank = (x) => (x.calm ? 3 : x.question ? 0 : x.setup || x.cls === 'stuck' ? 1 : 2);
  for (const k of ['amber', 'grey']) out[k].sort((a, b) => rank(a) - rank(b));
  const setupRows = out.red.concat(out.amber).filter((r) => r.setup).length;
  const put = [];
  if (off) {
    for (const k of ['red', 'amber', 'grey']) { const s = applySnooze(out[k], off); out[k] = s.active.map((x) => ({ ...x, primary: false })); put.push(...s.snoozed.map((x) => ({ ...x, level: k }))); }
    out.amber.sort((a, b) => Number(!!a.calm) - Number(!!b.calm));
  }
  const counted = put.filter((x) => x.serious && x.level !== 'grey');
  const badge = needsCount(out.red) + needsCount(out.amber) + needsCount(counted);
  return { ...out, put, badge, tone: out.red.length || counted.some((x) => x.level === 'red') ? 'error' : badge ? 'needs-you' : null, setupRows };
}

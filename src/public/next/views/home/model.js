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

import { fmtCount, fmtAgeSkew as fmtAge, withAge } from '../../shared/format.js';
import { BACK_UP_NOW } from '../../shared/verbs.js';
import { arrivals } from '../../shared/arrivals.js';
import { NOT_NOW, SNOOZED, OPEN_NOW, IN_USE_NOW, USED, SET_UP_LATER, ORCHESTRATOR, TASK_STATES, HOME_WORDS, UNNAMED_COMPUTER, KEEP_COMPUTERS_IN_STEP,
  brainRow, HOME_U3, WAITING_FOR_GITHUB, projectRow } from '../../shared/words.js';
import * as TM from '../team/model.js';
import { projectMark, needClass, countsHere, isStaleIncoming, SETUP_OWNED_CLASSES } from '../../shared/project-mark.js';
import { projectTarget, setupSectionNeeds, FIX_IN_SETUP, hasSetupFlow, statusTarget } from '../projects/doors.js';
import { sectionMarker } from '../setup/model.js';
import { faceOf } from '../setup/left.js';

/** A need Setup has no step for: Home's press opens the project (its row says what to copy). */
export const OPEN_THE_PROJECT = 'Open the project';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');

/** The brain order everywhere (B-26). */
export const HOME_BRAINS = Object.freeze(['you', 'team', 'agents']);
export const BRAIN_NAMES = Object.freeze({ you: 'Your brain', team: 'Team’s brain', agents: 'Agents’ brain', backup: 'Backup', setup: 'Setup' });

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
      const reason = reasonOfRow(row);
      // M6: "in use now" / "used …" come from THIS project's own use in the live
      // presence reading, never from a reading kept for up to a day.
      const own = row.tool ? useOfProject(o.presence, p.domain, p.project, row.tool, now) : null;
      const rowLive = own ? own.live : row.live === true;
      const rowUse = own ? own.use : (row.use || '');
      out.push({
        key: 'agents:' + p.domain + '/' + p.project + ':' + i, brain: 'agents',
        // v4.13.0 (N-8): `agents:<domain>/<project>:<harnessId>:<reasonId>` —
        // only a row that names its harness and its P7-4 reason word has one;
        // the rule (shared/needs-snooze-rule.js) decides if it is snoozable.
        snoozeKey: row.snoozeKey !== undefined ? row.snoozeKey : (row.tool && reason ? 'agents:' + p.domain + '/' + p.project + ':' + row.tool + ':' + reasonId(reason) : null),
        snoozeWord: reason || undefined,
        short: row.title,
        title: row.title,
        needId: row.needId || null,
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
    const backs = BACKS_UP.has(n.id) && !(n.id === 'last-run-failed' && /token/.test(str(n.code)));
    const fold = backs && theirNotes && !folded;
    if (fold) folded = true;
    out.push({
      key: 'backup:' + n.id, brain: 'backup',
      title: backupNeedTitle(n),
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
  out.push(...laneNeedRows(o.presence, now));
  // v4.18.0 (contract §6 needs, §7): ONE row per orchestrated project with ◆ tasks;
  // v4.19.0: then what a Team project adds (GET /api/needs), drawn exactly as the server words it.
  out.push(...taskNeedRows(o.taskNeeds), ...teamNeedRows(o.taskNeeds));
  // v4.17.0 (storyboard s05b, SIMPLIFY #1): NO Setup chip on Home — a
  // required Setup section that is not ready is an ordinary Needs-you row with
  // ONE "Fix in Setup". Agents' brain and Backup are not repeated here: their
  // needs are already rows of their own above (one door per need).
  out.unshift(...setupNeedRows(o.setup));
  // v4.22.0 (C1 F8): an agent that asks you something waits for you: its row stands first.
  out.sort((a, b) => (a.question === b.question ? 0 : a.question ? -1 : 1));
  // E1: the first row's press is the view's one primary — a Backup row
  // that holds Back up now leads when it is the only kind of need.
  return out.map((it, i) => ({ ...it, primary: i === 0 }));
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
/**
 * v4.18.0 (contract §6 `kind: "tasks"`, A1): GET /api/needs `rows` → Home
 * rows, ONE per project, never per task; its press opens the project's Tasks
 * tab (id `now`) at the first task named. A row that names no project, or a
 * project twice, is dropped (the first wins). PURE.
 */
export function taskNeedRows(rows) {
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
    // v4.22.0 (C1 F8): a question comes first, in its own words (quoted: they are the agent's).
    const asks = named.filter((x) => x.why === 'blocked');
    const words = asks.concat(named.filter((x) => x.why !== 'blocked'))
      .map((x, i) => (i === 0 && x.why === 'blocked' && str(x.question) ? x.id + ' asks: “' + cutQuestion(x.question) + '”' : TASK_NEED_WORDS[x.why](x.id)));
    const detail = words.length ? words.slice(0, 3).join(' · ') + (words.length > 3 ? ' · +' + fmtCount(words.length - 3) : '') : str(r.detail);
    const task = TASK_ID_RE.test(str(t.task)) ? t.task : (named[0] ? named[0].id : '');
    out.push({
      key: 'tasks:' + domain + '/' + project, brain: 'agents', cls: 'tasks', level: 'amber',
      title: HOME_WORDS.needsProject(project), short: project, detail, ...(asks.length ? { question: true } : {}),
      fix: { kind: 'tasks', label: REVIEW, target: { domain, project, task } },
    });
  }
  return out;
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
  // M8: the quiet Setup row ("Not yet") is said, never counted as a ◆.
  return (Array.isArray(list) ? list : []).reduce((n, it) => n + (it && it.quiet === true ? 0 : it && Number.isInteger(it.count) && it.count > 0 ? it.count : 1), 0);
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
// v4.13.0 — SNOOZE ("Not now · back in 3 days", N-8; CONTRACT §1.8, §6-3)
// ═══════════════════════════════════════════════════════════════════════════
// THIS COMPUTER ONLY. The rule is shared/needs-snooze-rule.js (P1's, pure; the
// server refuses the same keys). Home is given it as `rule` so this file stays
// importable without it: no rule, or no snooze reading → nothing is snoozable
// and nothing is snoozed (the fail-safe direction: nothing leaves the list).
//
// BELT AND BRACES: only a Your-brain or Agents'-brain row can ever carry a
// snooze key here. A Backup need, a Team's send (a cost), a failure or a
// refusal is never offered "Not now", whatever a rule says.
const SNOOZE_BRAINS = new Set(['you', 'agents']);

/** What the rule's fingerprint is taken over — ONE item shape with P1's rule
 *  (shared/needs-snooze-rule.js fingerprintOf: { key, count?, word? }) and the
 *  world fixture: a Health need's choice COUNT, a harness need's P7-4 reason
 *  WORD. Never an age or a "checked …" line (that would bring a need back
 *  every time it is re-read), never the title (a domain renamed is the same
 *  need). The domain page keys its grey line the same way (views/domains.js). */
export function snoozeItemOf(it) {
  const o = { key: it.snoozeKey };
  if (Number.isFinite(it.snoozeCount)) o.count = it.snoozeCount;
  if (typeof it.snoozeWord === 'string' && it.snoozeWord) o.word = it.snoozeWord;
  return o;
}

/** "Tue 8 Dec" (the snoozed line's day). */
export function fmtBackDay(iso) {
  const t = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return W[d.getDay()] + ' ' + d.getDate() + ' ' + M[d.getMonth()];
}

/**
 * Split Home's needs into what counts and what is snoozed. PURE.
 *   needs  homeNeeds()'s list
 *   o.rule  { isSnoozable(key), isSnoozed(item, entry, now) } or null
 *   o.items GET /api/needs/snooze `items` (null = not read: nothing snoozed)
 * → { active: [...] (each `snoozable`; the first is the one primary),
 *     snoozed: [...] (each with `until`), back: the earliest `until` | null }
 * The ◆ counts are `needsCount(active)` (Home's band, the rail, the sentence): a grouped row counts its N.
 */
export function applySnooze(needs, o = {}) {
  const list = Array.isArray(needs) ? needs : [];
  const rule = o.rule && typeof o.rule.isSnoozable === 'function' && typeof o.rule.isSnoozed === 'function' ? o.rule : null;
  const items = Array.isArray(o.items) ? o.items : null;
  const now = num(o.now) !== null ? o.now : Date.now();
  const can = (it) => !!(rule && items && SNOOZE_BRAINS.has(it.brain) && str(it.snoozeKey) && rule.isSnoozable(it.snoozeKey));
  const active = [];
  const snoozed = [];
  for (const it of list) {
    const ok = can(it);
    const entry = ok ? items.find((x) => x && x.key === it.snoozeKey) : null;
    if (entry && rule.isSnoozed(snoozeItemOf(it), entry, now)) snoozed.push({ ...it, snoozable: true, until: entry.until, primary: false });
    else active.push({ ...it, snoozable: ok });
  }
  const back = snoozed.map((x) => Date.parse(x.until)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  return { active: active.map((it, i) => ({ ...it, primary: i === 0 })), snoozed, back: Number.isFinite(back) ? new Date(back).toISOString() : null };
}

/** The quiet line under Needs you: "2 snoozed · back Tue 8 Dec" + what they
 *  are (the first two, then "+N"). null when nothing is snoozed. PURE. */
export function snoozedLine(split) {
  const s = split && Array.isArray(split.snoozed) ? split.snoozed : [];
  if (!s.length) return null;
  const names = s.slice(0, 2).map((x) => str(x.short) || x.title);
  return { count: s.length, words: SNOOZED(fmtCount(s.length), fmtBackDay(split.back) || 'later'),
    what: names.join(' · ') + (s.length > 2 ? ' · +' + fmtCount(s.length - 2) : '') };
}

export { NOT_NOW };

/** The Backup needs Back up now itself answers (C-10; views/sync/model.js needItems). */
const BACKS_UP = new Set(['stale-changes', 'never-backed-up', 'merge-stopped', 'last-run-failed']);

/** C-10's needs, in a person's words (the row's title). */
export function backupNeedTitle(n) {
  const id = n && n.id;
  if (id === 'stale-changes') {
    const c = num(n.count); const d = num(n.days);
    // D5: the same words as Backup's need — it counts the OLDEST change.
    return (c === null ? 'Changes' : fmtCount(c) + (c === 1 ? ' change' : ' changes')) + ' not backed up' + (d === null ? '' : ' · the oldest is ' + fmtCount(d) + (d === 1 ? ' day' : ' days') + ' old');
  }
  return BACKUP_NEED_TITLES[id] || 'Your backup needs you';
}
export const BACKUP_NEED_TITLES = Object.freeze({
  'never-backed-up': 'This computer has never backed up',
  'last-run-failed': 'The last backup failed',
  'token-refused': 'GitHub refused the saved GitHub token for Backup',
  'merge-stopped': 'A backup stopped part-way',
  'secret-in-repo': 'A secret is in your backup',
  'nested-repo': 'A folder with its own git history isn’t backed up',
});
const BACKUP_NEED_DETAIL = Object.freeze({
  'never-backed-up': 'connected, nothing sent yet',
  'last-run-failed': 'nothing is moving until it is fixed',
  'token-refused': 'nothing is moving until it is replaced',
  'merge-stopped': 'nothing is moving until it finishes',
  'stale-changes': 'a lost disk would lose them',
  'secret-in-repo': 'see what was held back',
  'nested-repo': 'see which folder',
});

/** The three cards (≤ 3 rows each, the rest counted). */
export function homeCards(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const domains = yourDomains(o.domains);
  // C-7: the free background Health scan is reading this domain now — said
  // "checking…" (GET /api/health/background `running`), never a spinner
  // without it; the kept result replaces it when the scan lands.
  const reading = o.background && str(o.background.running) ? o.background.running : null;
  // v4.13.0 (N-8): a need snoozed on Home leaves the cards' ◆ too — said in
  // grey ("snoozed"), never hidden. `o.snoozed` is applySnooze's `snoozed`.
  const snz = new Set((Array.isArray(o.snoozed) ? o.snoozed : []).map((x) => x && x.key).filter(Boolean));
  const you = domains.map((d) => {
    const h0 = domainHealth(d);
    const h = h0.kind === 'needs-you' && snz.has('you:' + d.slug) ? { ...h0, kind: 'off', word: fmtCount(h0.count) + (h0.count === 1 ? ' choice' : ' choices') + ' · snoozed' } : h0;
    const pages = num(d.pageCount);
    if (reading === d.slug && h.kind !== 'needs-you' && h.kind !== 'ready') {
      return { key: d.slug, title: str(d.displayName) || d.slug,
        sub: pages === null ? '' : fmtCount(pages) + (pages === 1 ? ' page' : ' pages'), kind: 'working', word: 'checking…' };
    }
    return {
      key: d.slug, title: str(d.displayName) || d.slug,
      sub: (pages === null ? '' : fmtCount(pages) + (pages === 1 ? ' page' : ' pages')) + (d.lastIngestDate ? ' · ' + (fmtAge(d.lastIngestDate, now) || '') : ''),
      kind: h.kind,
      word: h.kind === 'needs-you' ? fmtCount(h.count) : h.kind === 'ready' ? 'Healthy'
        : h.kind === 'off' ? h.word : h.stale ? 'Checked before a change' : 'Not checked',
      label: h.kind === 'needs-you' ? fmtCount(h.count) + (h.count === 1 ? ' choice waits' : ' choices wait') : undefined,
    };
  });
  const teamOn = o.team && o.team.enabled === true;
  const conns = teamOn && Array.isArray(o.team.connections) ? o.team.connections : [];
  const team = conns.map((c) => {
    // v4.19.0 (picture 09): a Shared Brain your Team project lives in says which project that is.
    const uses = ((o.presence && Array.isArray(o.presence.teams)) ? o.presence.teams : []).filter((t) => t && t.brain && t.brain.id === c.id).map((t) => t.project);
    const s = TM.sendState(c, now);
    const p = TM.pullState(c, now);
    const role = c && c.read_only === true ? 'reads only' : (c && c.has_admin_token === true ? 'admin' : 'member');
    const from = (Array.isArray(c.local_domains) ? c.local_domains : []).map((slug) => {
      const d = (Array.isArray(o.domains) ? o.domains : []).find((x) => x && x.slug === slug);
      return d && str(d.displayName) ? d.displayName : slug;
    });
    return {
      key: c.id, title: str(c.label) || '(unnamed)',
      sub: uses.length ? HOME_U3.usedBy(uses) : role + (from.length && role !== 'reads only' ? ' · from ' + from.join(', ') : ''),
      kind: s.kind === 'needs-you' ? 'needs-you' : p.kind,
      word: s.kind === 'needs-you' ? s.text : p.text,
    };
  });
  const agents = (Array.isArray(o.projects) ? o.projects : []).map((p) => {
    // Fix round 2 (re-audit R1): ONE count — the card counts the same list the
    // Needs you rows are made from (projectNeedRows: a kept "newer notes" item
    // a later backup already brought in is not a step).
    // v4.17.0: the SAME rows Needs you lists (countedNeedRows, projectMark's answer); a stale "newer
    // handoffs" item a later backup brought in is not a step (projectNeedRows' rule, kept).
    const counted = Array.isArray(p.needs) || Array.isArray(p.needRows) ? countedNeedRows(p, o.sync, now, o.hereName) : null;
    const waiting = p.savedAnywhere === false;
    const all = counted ? counted.filter((x) => !x.stale).length : (Array.isArray(p.needs) || Array.isArray(p.needRows)) ? 0 : null;
    const pre = 'agents:' + p.domain + '/' + p.project + ':';
    const snoozedHere = [...snz].filter((k) => k.startsWith(pre)).length;
    const needs = all === null ? null : Math.max(0, all - snoozedHere);
    const r = projectReading(p, now);
    const at = savedAtOf(p);
    const saved = at ? withAge('saved', fmtAge(at, now) || '') : 'no save yet';
    // A kept reading says its age; past a day it is neutral "Open to check" —
    // never a ◆ and never "Resumes" from an old check (audit M6).
    const old = r.state === 'old';
    return {
      key: p.domain + '/' + p.project, title: str(p.project), count: needs, firstNeed: needs > 0 && counted && counted[0] ? needClass(counted.find((x) => !x.stale) || counted[0]) : null,
      sub: saved + (r.age ? ' · checked ' + r.age : ''),
      kind: waiting ? 'off' : needs === null ? 'unknown' : old ? 'unknown' : needs > 0 ? 'needs-you' : snoozedHere > 0 ? 'off' : p.resumes === true ? 'ready' : 'off',
      word: waiting ? 'Waiting for its first handoff' : needs === null ? 'Not checked here' : old ? 'Open to check' : needs > 0 ? 'Needs you' : snoozedHere > 0 ? fmtCount(snoozedHere) + ' snoozed' : p.resumes === null ? 'Nothing needs you' : p.resumes ? 'Can continue' : 'No harness can continue',
      target: { domain: p.domain, project: p.project },
    };
  }).map((row) => {
    // v4.17.1 (C3, C5): when Setup's answer knows the project, the card says Setup's ONE word
    // for it (Ready / Update available / Needs you / Folder not set / Not committed yet / Not pushed yet), never "N need a step".
    const L = o.left && o.left.known ? o.left : null;
    const line = L ? L.projects.find((l) => l.key === 'project:' + row.key) : null;
    if (!line || row.word === 'Waiting for its first handoff') {
      // v4.19.1 (F47): before Setup has answered, the word leads where the project's own first counted need does.
      const first = row.kind === 'needs-you' ? row.firstNeed : null;
      return first ? { ...row, door: statusTarget(row.target.domain, row.target.project, { word: row.word, needClass: first }) } : row;
    }
    // v4.20.0: with the need only the project's page can answer (left.js faceOf): never a green mark beside it.
    const face = faceOf(line);
    const kind = face.markKind === 'error' || face.markKind === 'needs-you' ? 'needs-you' : line.markKind === 'ready' ? 'ready' : line.markKind === 'update' ? 'update' : line.markKind === 'info' ? 'info' : line.markKind === 'unknown' ? 'unknown' : 'off';
    return { ...row, kind, word: face.word, door: face.word !== line.word ? null : statusTarget(row.target.domain, row.target.project, line) };
  }).map((row) => {
    // v4.18.0: a project whose Tasks wait on you says Needs you on its card too (Needs you lists it).
    const tn = taskNeedRows(o.taskNeeds).find((x) => x.fix.target.domain + '/' + x.fix.target.project === row.key)
      || teamNeedRows(o.taskNeeds).find((x) => x.domain + '/' + x.project === row.key);
    // Its fix is on the project's own page (a task, a role, a held change), never in Setup: the word goes there.
    return tn ? { ...row, kind: 'needs-you', word: 'Needs you', door: tn.fix.kind === 'door' ? tn.fix.door : null, page: tn.fix.kind === 'door' ? null : tn.fix.target } : row;
  });
  const cap = (rows) => ({ rows: rows.slice(0, 3), rest: rows.slice(3), more: Math.max(0, rows.length - 3) });
  // Reaudit N1: how many of each card's sources (ALL of them, not only the
  // three drawn) the app could not say anything about — a domain never
  // scanned or scanned before a change, a project with no fresh reading, a
  // send count that could not be taken. Home's clear line counts them.
  const teamUnknown = conns.filter((c) => TM.sendState(c, now).kind === 'unknown').length;
  return {
    you: { ...cap(you), unchecked: you.filter((r) => r.kind === 'unknown' || r.kind === 'working').length, empty: 'No domain yet' },
    team: { ...cap(team), unchecked: teamUnknown, empty: 'You’re in no Shared Brain yet' },  // screen note C5: the approved empty words, on or off
    agents: { ...cap(agents), unchecked: agents.filter((r) => r.kind === 'unknown').length, empty: 'No project yet' },
  };
}

/**
 * Reaudit N1 — HOME'S CLEAR LINE, the needs list's own line when it is empty
 * (v4.12.0 screen note C4: said in the needs place, naming what was not
 * checked). "✓ Nothing needs you right now" ONLY when every source was read;
 * when any is unknown, a neutral "○ Nothing needs you · 4 domains not checked
 * yet" — not checked is neither a need nor a clearance. `cards` is homeCards'
 * result.
 */
const UNCHECKED_NOUN = Object.freeze({ you: ['domain', 'domains'], team: ['Shared Brain', 'Shared Brains'], agents: ['project', 'projects'] });
export function homeClearLine(cards) {
  const per = HOME_BRAINS.map((b) => [b, cards && cards[b] && Number.isInteger(cards[b].unchecked) ? cards[b].unchecked : 0]).filter(([, k]) => k > 0);
  const n = per.reduce((t, [, k]) => t + k, 0);
  if (!n) return { kind: 'ready', word: 'Nothing needs you right now', unchecked: 0 };
  const parts = per.map(([b, k]) => fmtCount(k) + ' ' + (UNCHECKED_NOUN[b] || ['source', 'sources'])[k === 1 ? 0 : 1]);
  const list = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  return { kind: 'unknown', word: 'Nothing needs you · ' + list + ' not checked yet', unchecked: n };
}

/**
 * The backup in a few words, from GET /api/sync/status — the SAME reading the
 * Backup page draws (G2). "backed up 3 hr ago" ONLY when nothing waits and
 * nothing needs you; otherwise "last backup 3 hr ago · 15 changes waiting".
 * null when Sync is not connected. PURE.
 */
export function backupWords(s, now = Date.now()) {
  if (!s || s.configured !== true) return null;
  if (!s.lastSync) return 'not backed up yet';
  const age = fmtAge(s.lastSync, now) || 'earlier';
  const pending = num(s.changesCount);
  const needs = num(s.needsCount) !== null ? s.needsCount : (Array.isArray(s.needs) ? s.needs.length : 0);
  const held = num(s.heldBack) || 0;
  // R6 (fix round 2): the needs could not be read — "can't check now", never "backed up".
  if (s.needsUnknown === true) return withAge('last backup', age) + ' · can’t check now';
  if (pending !== null && pending > 0) return withAge('last backup', age) + ' · ' + fmtCount(pending) + (pending === 1 ? ' change waiting' : ' changes waiting');
  if (needs > 0 || held > 0 || pending === null) return withAge('last backup', age);
  return withAge('backed up', age);
}

/**
 * v4.12.1 (owner F1, approved 2026-12-05) — HOME'S BACKUP CHIP, at the top
 * beside the header line: "● N changes not backed up · Back up now". The
 * count is the SAME reading the rail and the Backup page draw (one store,
 * shared/sync-status.js). Grey ● (the kit's waiting mark) while changes wait
 * and nothing is wrong; ◆ only when the backup has a real need (C-10) — and
 * then the need itself is a row in Needs you (OQ-6 unchanged). null at 0,
 * when Sync is not connected, or when the count is not known. PURE.
 */
export function backupChip(s, now = Date.now()) {
  if (!s || s.configured !== true) return null;
  const pending = num(s.changesCount);
  if (pending === null || pending <= 0) return null;
  const needs = num(s.needsCount) !== null ? s.needsCount : (Array.isArray(s.needs) ? s.needs.length : 0);
  // m1: "20 changes since your last backup, 2 hr ago" (one fact, its age with it).
  const age = s.lastSync ? fmtAge(s.lastSync, now) : '';
  return { count: pending, kind: needs > 0 ? 'needs-you' : 'waiting',
    words: fmtCount(pending) + (pending === 1 ? ' change' : ' changes') + (s.lastSync ? ' since your last backup' + (age ? ', ' + age : '') : ' not backed up yet'),
    auto: autoBackupWords(s) };
}

/**
 * v4.13.0 (N-5, CONTRACT §1.7): automatic backup on THIS computer, from the
 * ONE status reading's `auto` (GET /api/sync/status). '' when the server does
 * not say (an older server): never a guess. The words link to the one switch
 * (Backup › Connection, §6-4). PURE.
 */
export const AUTO_WORDS = Object.freeze({
  off: 'automatic backup is off on this computer',
  on: 'backs up automatically every 15 min',
  paused: 'automatic backup paused · Back up now to decide',
});
const AUTO_PAUSED = new Set(['needs-you-deletions', 'waiting-for-back-up-now']);
export function autoBackupWords(s) {
  const a = s && s.auto && typeof s.auto === 'object' ? s.auto : null;
  if (!a || typeof a.enabled !== 'boolean') return '';
  if (!a.enabled) return AUTO_WORDS.off;
  // The server's `paused` is the authority (a refused token records 'failed'
  // and is still a pause); the last outcome is the fallback for its words.
  if (typeof a.paused === 'string' && a.paused) return AUTO_WORDS.paused;
  return AUTO_PAUSED.has(a.lastOutcome) ? AUTO_WORDS.paused : AUTO_WORDS.on;
}

/** The header's one sentence: the knowledge is yours, and the backup. The
 *  folder's path is NOT here (gate #9): the quiet line at the foot carries
 *  it, once. The count is NOT here either: the band head and the rail say it. */
export function homeSentence(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const bits = [];
  // h1 (v4.12.0): "2 things need you · backed up 12 min ago" — the count
  // leads when there is one; with none, the knowledge is yours.
  const n = num(o.needsCount);
  // v4.17.1 (A31, picture 01b): an agent that can't work is said by name first.
  const red = Array.isArray(o.red) ? o.red : [];
  if (red.length) {
    const names = red.map((r) => r && r.title).filter(Boolean);
    bits.push((names.length <= 2 ? names.join(' and ') : names.length + ' agents') + ' can’t work right now');
  } else bits.push(n !== null && n > 0 ? fmtCount(n) + (n === 1 ? ' thing needs you' : ' things need you') : 'Plain markdown, yours');
  const s = o.sync;
  // v4.12.1 (F1): the pending count is the backup chip's beside this line
  // (backupChip) — said once, so the sentence keeps only the last backup.
  // Fix round 1 (cold gate 4, m1): with changes waiting the CHIP says the whole fact —
  // "N changes since your last backup, ‹age›" — so the sentence says nothing of the
  // backup (never "last backup just now" beside "N not backed up").
  // v4.19.0 (C2): `quiet` = the Your backup box says the time, so it is said once.
  if (s && s.configured === true && s.lastSync) { if (o.quiet !== true && !backupChip(s, now)) bits.push(backupWords(s, now)); }
  else if (s && s.configured === true) bits.push('backup set up, not run yet');
  else if (s && s.configured === false) bits.push('no backup set up');
  return bits.join(' · ');
}


// ═══════════════════════════════════════════════════════════════════════════
// "WHO IS WORKING WHERE" (v4.12.0 h1/h2, C-4 · C-13; v4.13.0 m1, N-4 · N-5 · N-6)
// ═══════════════════════════════════════════════════════════════════════════
// From GET /api/presence (local, read-only). Words, ONE meaning each
// (shared/words.js):
//   "in use now"   it called The Curator from this computer within 10 min
//   "open now"     its connection to The Curator runs here, not asking yet
//   "used ‹age›"   its last call from this computer
//   "Set up later" in no way in use here (C-3; never one that is open now)
// The Claude app is ONE row (N-6): its Code tab is the agent harness ("Code
// tab" is its place); its chat is a quiet sub-line, never a row of its own
// and never a need. Another computer is "as of its backup ‹age›" — never
// live (N-5): what was open at that backup and what it saved.

export const PRESENCE_WORDS = Object.freeze({
  head: 'Who is working where',
  honesty: 'We only know what it saved — not its setup',
  thisComputer: 'this computer',
  live: 'live',
  chatLine: 'its chat: last searched your brain',
  setUpLater: SET_UP_LATER + ' here: ',
  autoThere: 'Backs up automatically every 15 min while The Curator is open there',
  openAtBackup: 'open at that backup',
  noSaveThere: 'No save from there yet.',
});

/** The legend under the picture: each live word once, with what it means. */
export const PRESENCE_LEGEND = Object.freeze([
  Object.freeze({ state: 'in-use-now', word: IN_USE_NOW, means: 'asked The Curator in the last 10 min' }),
  Object.freeze({ state: 'open-now', word: OPEN_NOW, means: 'connected, not asking yet' }),
  // v4.15.1 (cold gate): a real example, never the template "‹age›" on screen.
  Object.freeze({ state: 'used', word: USED + ' 3 days ago', means: 'when it last asked (an example)' }),
]);

/** v4.21.0 (scale): Who is working where's caps — harness rows here and computer boxes. */
export const PRESENCE_CAPS = Object.freeze({ rows: 4, computers: 2 });
const DAY_MS = 24 * 60 * 60 * 1000;

const PRESENCE_STATES = new Set(['in-use-now', 'open-now', 'used', 'set-up-later']);
/** One row's display state: the server's `state` (CONTRACT §1.3
 *  presenceState) when it sent one, else derived the same way from the
 *  v4.12 fields — in use now › open now › used. */
export function presenceStateOf(h) {
  if (h && PRESENCE_STATES.has(h.state)) return h.state;
  if (h && h.inUseNow === true) return 'in-use-now';
  if (h && h.openNow === true) return 'open-now';
  return 'used';
}
const STATE_RANK = { 'in-use-now': 0, 'open-now': 1, used: 2, 'set-up-later': 3, chat: 4 };
const isOpen = (h) => !!h && (h.openNow === true || h.state === 'open-now' || h.state === 'in-use-now');

/** One computer on this side: its rows, the live ones first; the ones set up
 *  later folded into one quiet line. */
export function presenceModel(p, o = {}) {
  if (!p || p.ok !== true) return null;
  // This clock, never the answer's own `now`: the answer is kept (a minute by the server, longer by Home), and its ages would stand still with it.
  const now = num(o.now) !== null ? o.now : Date.now();
  const all = (Array.isArray(p.here) ? p.here : []).filter((h) => h && str(h.id) && str(h.label));
  // N-6: the Claude app is shown ONCE. A v4.12-shaped chat-app entry beside a
  // harness row of the same app becomes that row's chat sub-line.
  const chatOf = new Map();
  for (const h of all) if (h.kind === 'chat-app' && all.some((x) => x !== h && x.id === h.id && x.kind !== 'chat-app')) chatOf.set(h.id, h.lastUsedAt || null);
  const here = all.filter((h) => !(h.kind === 'chat-app' && chatOf.has(h.id)));
  const idleIn = (Array.isArray(p.hereIdle) ? p.hereIdle : []).filter((h) => h && str(h.label));
  // N-4 gate amendment: a harness open now is in use — never under "Set up later".
  // Fix round 1 (cold gate 8): the Claude app whose chat was used here lately is
  // never "Set up later" — it is a quiet row, "its chat only" (never a need).
  const chatOnly = (h) => !isOpen(h) && h.id === 'claude-desktop' && h.chat && str(h.chat.lastUsedAt);
  const rows = here.filter((h) => presenceStateOf(h) !== 'set-up-later' || isOpen(h) || chatOnly(h)).concat(idleIn.filter((h) => isOpen(h) || chatOnly(h)));
  const later = idleIn.filter((h) => !isOpen(h) && !chatOnly(h)).concat(here.filter((h) => presenceStateOf(h) === 'set-up-later' && !isOpen(h) && !chatOnly(h)));
  const allChips = rows.map((h) => {
    const only = chatOnly(h);
    const chat = h.kind === 'chat-app' || only;
    const st = presenceStateOf(h);
    const state = chat ? 'chat' : (st === 'set-up-later' || (st === 'used' && h.openNow === true) ? 'open-now' : st);
    const age = str(h.lastUsedAt) ? fmtAge(h.lastUsedAt, now) : null;
    const proj = h.project && str(h.project.project) ? h.project.project : '';
    const chatAt = h.chat && str(h.chat.lastUsedAt) ? h.chat.lastUsedAt : (chatOf.has(h.id) ? chatOf.get(h.id) : (chat ? h.lastUsedAt : null));
    const chatAge = str(chatAt) ? fmtAge(chatAt, now) : null;
    const task = chat ? null : taskLineOf(h.task);
    // v4.19.0 (§10): the NEWER of its last save and its last read of the project here; a missing save is
    // never said. With a task the task line is what it is on (picture 09); a read as old as "used" is "used".
    const saved = Date.parse(h.lastSavedAt || '') || 0;
    const read = Date.parse(h.lastReadAt || '') || 0;
    const proofAge = saved || read ? fmtAge(saved >= read ? h.lastSavedAt : h.lastReadAt, now) : '';
    const save = task || !proofAge || (saved < read && state === 'used' && proofAge === age) ? '' : withAge(saved >= read ? 'last save' : 'last read', proofAge);
    return {
      id: h.id, label: h.label, chat, state, live: state === 'in-use-now', open: state === 'open-now',
      // v4.18.0 (contract §6, §7): the agent (`<scope>/<machine>`), the ONE Orchestrator tag, its task.
      agent: str(h.agent), orch: !chat && h.role === 'orchestrator', task,
      mono: monogram(h.id, h.label),
      line: only ? 'its chat only' : chat ? '' : [str(h.place) ? h.place : '', proj || (state === 'in-use-now' ? 'not on a project' : ''), save].filter(Boolean).join(' · '),
      sub: chatAge ? PRESENCE_WORDS.chatLine + ' ' + chatAge : '',
      used: state === 'used' && age ? withAge(USED, age) : '',
      // Open rows by when they opened, the rest by their last call.
      at: (state === 'open-now' && Date.parse(h.openSince)) || Date.parse(h.lastUsedAt) || 0,
    };
  }).sort((a, b) => ((STATE_RANK[a.state] ?? 5) - (STATE_RANK[b.state] ?? 5)) || (b.at - a.at));
  // v4.21.0 (scale): a row only while it is active (in use now, open now, on a task, or used in the
  // last 24 h), at most PRESENCE_CAPS.rows; the rest are ONE line, "+N more, used earlier".
  const activeRow = (c) => c.live || c.open || !!c.task || (c.at > 0 && now - c.at <= DAY_MS);
  const chips = allChips.filter(activeRow).slice(0, PRESENCE_CAPS.rows);
  const foldedCount = allChips.length - chips.length;
  const folded = allChips.filter((c) => !chips.includes(c));
  // Each folded harness is named once, on this line (N-6: the Claude app is named ONCE on this computer).
  const moreLine = foldedCount ? '+' + fmtCount(foldedCount) + (folded.every((c) => !activeRow(c)) ? ' more, used earlier · ' : ' more · ') + folded.map((c) => c.label).join(', ') : '';
  const idleLine = later.length ? PRESENCE_WORDS.setUpLater
    // N-6 + P1 (routes/computers.js): the Claude app whose Code tab is not
    // used here is listed under Set up later CARRYING its chat line — the
    // chat is still never a row of its own and never a need.
    + later.map((h) => h.label + (str(h.lastUsedAt) ? ' · ' + withAge(USED, fmtAge(h.lastUsedAt, now) || 'earlier') : '')
      + (h.chat && str(h.chat.lastUsedAt) ? ' (' + PRESENCE_WORDS.chatLine + ' ' + (fmtAge(h.chat.lastUsedAt, now) || 'earlier') + ')' : '')).join(' · ') : '';
  // v4.19.0 (contract §9.1): ONE answer to how the connection stands and when each computer and person
  // was last heard from: shared/arrivals.js, over the presence answer's own fields (the widget asks it too).
  const computers = (Array.isArray(p.others) ? p.others : []).filter((c) => c && str(c.name));
  const folk = (Array.isArray(p.people) ? p.people : []).filter((x) => x && str(x.name));
  const heard = arrivals({ lane: p.lane, now,
    computers: computers.map((c) => ({ name: c.name, sentAt: c.sentAt || null, backupAt: c.backupAt || null, backupKind: c.backupKind || null })),
    people: folk.map(({ name, asOf, confirmation }) => ({ name, asOf, confirmation })) });
  const conn = heard.connection;
  const laneOn = conn.state !== 'off';
  const others = computers.map((c, i) => {
    const open = (Array.isArray(c.open) ? c.open : []).filter((x) => x && str(x.harnessId));
    const saves = (Array.isArray(c.saves) ? c.saves : []).filter((s) => s && str(s.label) && str(s.at));
    // One row per harness: what was open at that backup, and its newest save.
    const ids = [];
    for (const x of open) if (!ids.includes(x.harnessId)) ids.push(x.harnessId);
    for (const s of saves) if (!ids.includes(s.harnessId)) ids.push(s.harnessId);
    const rowsThere = ids.map((id) => {
      const o1 = open.find((x) => x.harnessId === id);
      // v4.18.0 (§6): per save, its agent, role and task — the newest save that names a task.
      const mine = saves.filter((s) => s.harnessId === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const sv = mine[0] || null;
      const label = (sv && sv.label) || (o1 && str(o1.label) ? o1.label : id);
      const tk = mine.find((s) => s.task && typeof s.task === 'object');
      const task = tk ? taskLineOf(tk.task) : null;
      return {
        agent: str((tk || sv || {}).agent), id, orch: mine.some((s) => s.role === 'orchestrator'), task,
        label, mono: monogram(id, label), open: !!o1, at: sv ? sv.at : '',
        // "Open at that backup" belongs to a head that says its backup's time.
        line: [o1 && (!laneOn || !sv) ? PRESENCE_WORDS.openAtBackup : '', sv ? savedLine(sv, task, heard.others[i].age, now) : ''].filter(Boolean).join(' · '),
      };
    });
    return {
      key: c.key, name: c.name, lane: conn.state === 'ok' || conn.state === 'quiet', asOf: heard.others[i].words,
      hint: c.name.startsWith(UNNAMED_COMPUTER) ? sentence(HOME_WORDS.unnamedHint) : '',
      auto: c.autoBackup === true ? PRESENCE_WORDS.autoThere : '',
      saves: rowsThere,
    };
  });
  const people = folk.map((x, i) => {
    const h = heard.others[computers.length + i];
    const known = x.confirmation !== 'never';   // Amendment O1: the name, and nothing else
    return {
      key: 'person:' + String(x.person), name: h.name, known, asOf: h.words,
      // v4.19.0 (C3): the name alone is not enough; Setup's words (shared/words.js WAITING_FOR_GITHUB) say why.
      hint: known ? '' : WAITING_FOR_GITHUB,
      saves: !known ? [] : (Array.isArray(x.saves) ? x.saves : []).filter((s) => s && str(s.label) && str(s.at)).map((s) => {
        const task = taskLineOf(s.task);
        return { agent: '', id: str(s.harnessId), label: s.label, mono: monogram(s.harnessId, s.label), orch: s.role === 'orchestrator', task, at: s.at,
          domain: str(s.domain), project: str(s.project),
          line: [str(s.computer), savedLine(s, task, h.age, now)].filter(Boolean).join(' · ') };
      }),
    };
  });
  const tc = p.thisComputer && str(p.thisComputer.name) ? p.thisComputer.name : 'This computer';
  const tasks = chips.concat(...others.concat(people).map((c) => c.saves)).filter((c) => c.task);
  return { thisComputer: tc, chips, folded, moreLine, idleLine, idleCount: later.length, others, people,
    connection: conn, backupConnected: !!(p.lane && p.lane.backupConnected === true), teamRoutes: teamRoutes(people, p.teams, now),
    // The legend explains a task line with a REAL one, and "kept in step" only while it is said.
    lane: conn.state === 'ok' || conn.state === 'quiet', hasTasks: tasks.length > 0, legendTask: tasks.length ? tasks[0].task : null,
    events: presenceEvents(p, now),
    logNote: p.logCovers && p.logCovers.full14d === false ? 'The log here covers less than 14 days; “used” says only what it holds.' : '',
    activity: p.activity || null, now };
}

const sentence = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : '');
/** A save elsewhere: its project, and its own age only when the head does not already say that age (never twice). */
function savedLine(sv, task, headAge, now) {
  const age = fmtAge(sv.at, now) || 'earlier';
  return [str(sv.project), task || age === headAge ? '' : withAge('last save', age)].filter(Boolean).join(' · ') || withAge('last save', age);
}

/**
 * v4.19.0 (picture 09): the ways a team's work travels, ONE per Shared Brain,
 * each beside the people whose changes come by it. `teams` = the
 * presence answer's: [{ domain, project, brain, repo, checkedAt }].
 * A person belongs to the way of their newest save; one nobody can place stays
 * with the first. [] without other people. PURE.
 */
export function teamRoutes(people, teams, now = Date.now()) {
  const list = (Array.isArray(teams) ? teams : []).filter((t) => t && str(t.project));
  const by = new Map();
  const routeOf = (t) => {
    const key = t ? (t.brain && str(t.brain.id)) || str(t.repo) || 'team' : 'team';
    if (!by.has(key)) by.set(key, { key, known: !!t, title: brainRow(t && t.brain ? t.brain.label : ''), repo: t ? str(t.repo) : '', checked: '', people: [] });
    return by.get(key);
  };
  for (const x of people) {
    const t = x.saves.map((s) => list.find((y) => y.domain === s.domain && y.project === s.project)).find(Boolean) || list[0] || null;
    const route = routeOf(t);
    if (t && str(t.checkedAt) && !route.checked) route.checked = HOME_WORDS.teamBoxChecked(fmtAge(t.checkedAt, now));
    route.people.push(x);
  }
  return [...by.values()];
}

// ── v4.18.0 ALIVE (contract §6 presence, §7 Home, §8 motion) ───────────────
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
/** The Orchestrator tag's ONE word (shared/words.js). */
export const ORCHESTRATOR_TAG = ORCHESTRATOR;

/** presence's `task` → the chip's task line, or null when it is not a task the Spec could hold. PURE. */
export function taskLineOf(t) {
  if (!t || typeof t !== 'object' || !TASK_ID_RE.test(str(t.id)) || !TASK_MARK[t.state]) return null;
  const [kind, word] = TASK_MARK[t.state];
  return { id: t.id, title: str(t.title).slice(0, 120), state: t.state, kind,
    // A reviewer's line reads "reviewing ‹title›" only when the server says it reviews it.
    verb: t.as === 'review' && t.state === 'in-review' ? 'reviewing' : '',
    // v4.19.0: in a Team project somebody else plans (`from` = whose words the task is), so its question is theirs.
    word: t.state === 'blocked' && !t.from ? word + ' · ' + ASKS_YOU : word, project: str(t.project) };
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/**
 * v4.18.0 (picture 01): the sentence above the map while orchestration is on —
 * "Four agents are working on ticket-search" — counted from the agents the
 * presence reading draws with a task (every computer). Null when no agent is
 * on a task (orchestration off): Home keeps its sentence. PURE.
 */
export function aliveSentence(m) {
  if (!m) return null;
  // v4.19.0 (picture 09): with other people, the people are counted: you, and everyone whose agents saved there.
  const shared = new Map();
  for (const x of m.people || []) for (const s of x.saves) if (s.project) shared.set(s.project, (shared.get(s.project) || new Set()).add(x.key));
  if (shared.size) {
    const k = new Set([...shared.values()].flatMap((x) => [...x])).size + 1;
    return HOME_U3.peopleWork(k <= 10 ? NUMBER_WORDS[k] : fmtCount(k), [...shared.keys()]);
  }
  if (!m.hasTasks) return null;
  const by = new Map();
  for (const r of m.chips.concat(...m.others.map((c) => c.saves))) {
    if (!r.task) continue;
    const proj = r.task.project || '';
    if (!by.has(proj)) by.set(proj, new Set());
    by.get(proj).add(r.agent || r.id + '@' + (m.chips.includes(r) ? 'here' : 'there'));
  }
  const all = new Set([...by.values()].flatMap((x) => [...x]));
  const n = all.size;
  if (!n) return null;
  const projects = [...by.keys()].filter(Boolean);
  const where = projects.length ? ' on ' + HOME_U3.onProjects(projects) : '';
  return (n <= 10 ? NUMBER_WORDS[n] : fmtCount(n)) + (n === 1 ? ' agent is working' : ' agents are working') + where;
}

/** The sentence when presence cannot be read: only the backup time (no box to carry it); null with none to say or a chip saying it. PURE. */
export function backupSentence(s, now = Date.now()) {
  if (!s || s.configured !== true || !s.lastSync || backupChip(s, now)) return null;
  return backupWords(s, now);
}

/**
 * v4.19.0 (owner C2, picture 01): Home's first sentence says where the agents are:
 * "Two agents here, two on your other computers". It counts the agents the map draws (the ones
 * that asked or saved), never says one is working (that is `aliveSentence`, from a real task), and
 * carries neither the needs-you count (the band head and the rail) nor the backup time (the
 * Your backup box). Null while Home has no presence reading to count. PURE.
 */
export function whereSentence(m) {
  const W = HOME_U3.where;
  if (!m) return W.unknown;
  const num1 = (k) => (k <= 10 ? NUMBER_WORDS[k] : fmtCount(k));
  const here = m.chips.filter((c) => !c.chat).length;
  const there = m.others.reduce((n, c) => n + c.saves.length, 0);
  const c = m.others.length;
  const parts = [];
  parts.push(here ? W.here(num1(here), here) : (c ? W.noHere : W.none));
  if (c) parts.push(there ? W.there(num1(there).toLowerCase(), c) : W.notThere(c));
  let t = parts.join(', ');
  if (m.people.length) t += ', ' + W.people(num1(m.people.length).toLowerCase());
  return t;
}

/** The window an event may still be drawn in (contract §6: the last 2 minutes). */
export const EVENT_WINDOW_MS = 2 * 60 * 1000;
const EVENT_KINDS = new Set(['arrived', 'task-moved', 'backed-up']);
/** presence's `events` → the real ones inside the window, oldest first. Never invented. PURE. */
export function presenceEvents(p, now = Date.now()) {
  const list = p && Array.isArray(p.events) ? p.events : [];
  return list.filter((e) => e && EVENT_KINDS.has(e.kind) && str(e.at) && Number.isFinite(Date.parse(e.at))
      && now - Date.parse(e.at) <= EVENT_WINDOW_MS && Date.parse(e.at) - now <= 60 * 1000
      && (e.kind === 'arrived' || e.kind === 'backed-up' || (TASK_ID_RE.test(str(e.id)) && str(e.from) && str(e.to))))
    .map((e) => ({ key: [e.kind, e.at, str(e.id), str(e.from), str(e.to)].join('|'), kind: e.kind, at: e.at, id: TASK_ID_RE.test(str(e.id)) ? e.id : '', from: str(e.from), to: str(e.to) }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Where an agent is drawn: 'here' or another computer's key, and its row, or null. PURE. */
export function agentPlace(m, agent) {
  if (!m || !str(agent)) return null;
  const exact = m.chips.find((c) => c.agent && c.agent === agent);
  if (exact) return { where: 'here', agent, row: exact };
  for (const c of m.others) {
    const r = c.saves.find((s) => s.agent && s.agent === agent);
    if (r) return { where: c.key, agent, row: r };
  }
  // v4.19.0: another person's agent is "u200:codex@1a2b3c4d"; its place is that person's node.
  const who = /^u(\d+)(:|$)/.exec(agent);
  const x = who ? (m.people || []).find((q) => q.key === 'person:' + who[1] && q.known) : null;
  return x ? { where: x.key, agent: '', row: null } : null;
}

/** The most tokens one reading may send along the lane; the rest land as text. */
export const MOTION_CAP = 3;
/**
 * THE ONE AUTHORED MOTION (§8), planned. Each REAL event not seen before →
 * one step: `travel` (a token along the wire, 900 ms, once) or, under reduced
 * motion, `update` (the receiver's line fades in, 200 ms — no token, no
 * offset-path). No event → no step: nothing here runs on a timer. `seen` is
 * the set of event keys already played (kept by the view for the session). PURE.
 */
export function motionPlan(m, o = {}) {
  if (!m || !Array.isArray(m.events)) return [];
  const seen = o.seen instanceof Set ? o.seen : new Set();
  // v4.21.0: a backup that ran is the map's event (map-model.js mapEvents), never a token here.
  const fresh = m.events.filter((e) => !seen.has(e.key) && e.kind !== 'backed-up');
  return fresh.map((e, i) => {
    const from = agentPlace(m, e.from);
    const to = agentPlace(m, e.to);
    const arrivedFrom = e.kind === 'arrived' ? (from ? from.where : /^u\d/.test(e.from) ? null : (m.others.find((c) => c.lane) || {}).key || null) : null;
    const travel = o.reduced !== true && i >= fresh.length - MOTION_CAP && (e.kind === 'arrived' ? !!(from || arrivedFrom) : !!(from && to));
    return {
      key: e.key, kind: travel ? 'travel' : 'update', event: e.kind, id: e.id,
      from: from ? { where: from.where, agent: from.agent } : (arrivedFrom ? { where: arrivedFrom, agent: '' } : null),
      to: to ? { where: to.where, agent: to.agent } : (e.kind === 'arrived' ? { where: 'here', agent: '' } : null),
      // Crossing computers goes through your backup (the lane); within one computer it does not.
      lane: !!(from || arrivedFrom) && (to ? to.where : 'here') !== (from ? from.where : arrivedFrom),
      fresh: arrivedFrom && arrivedFrom !== 'here' ? arrivedFrom : (from && from.where !== 'here' ? from.where : null),
    };
  });
}

/** Where your backup is, for its node between the computers. What waits from here is the
 *  backup chip's; how the connection stands is arrivals()' (v4.19.0: each said once). */
export function backupLinkModel(s) {
  if (!s || s.configured !== true) return null;
  const m = /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i.exec(str(s.repoUrl));
  // v4.19.0 (C2): the last backup's time lives HERE once (the sentence above no longer says it); with changes
  // waiting the chip beside the header says the whole fact, so this box stays silent then.
  return { where: m ? 'GitHub · ' + m[1] : 'GitHub', when: backupChip(s) ? '' : (backupWords(s) || '') };
}

/** Pro's 24-hour strip (h2): this computer from its own log (calls per hour
 *  per harness), other computers from their saves only. */
export function activityModel(p, o = {}) {
  const a = p && p.activity;
  if (!a || !Array.isArray(a.here)) return null;
  const labelOf = (id) => {
    const h = (Array.isArray(p.here) ? p.here : []).concat(Array.isArray(p.hereIdle) ? p.hereIdle : []).find((x) => x && x.id === id);
    return h && str(h.label) ? h.label : id;
  };
  const now = num(o.now) !== null ? o.now : Date.now();
  const here = a.here.filter((r) => r && Array.isArray(r.buckets) && r.buckets.some((n) => n > 0)).map((r) => ({
    id: r.id, label: labelOf(r.id), buckets: r.buckets.map((n) => (Number.isInteger(n) && n >= 0 ? n : null)),
  }));
  const others = (Array.isArray(a.others) ? a.others : []).map((r) => {
    const c = (Array.isArray(p.others) ? p.others : []).find((x) => x && x.key === r.key);
    const saves = (Array.isArray(r.saves) ? r.saves : []).filter(str);
    const newest = saves.slice().sort().pop();
    return { key: r.key, computer: c ? c.name : '', harnessId: r.harnessId, label: labelOf(r.harnessId),
      count: saves.length, line: newest ? withAge('saved', fmtAge(newest, now) || 'earlier') : '' };
  }).filter((r) => r.count > 0);
  return { here, others };
}

/**
 * The Setup release (contract §1): Home's quiet "Setup · N of M ready" chip,
 * shown until every counted section is ready. The SAME reading and figure as
 * the Setup panel's head and the rail's ring (views/setup/model.js homeChip) —
 * Home never counts sections on its own.
 */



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
  return {
    key: 'left:' + item.key, brain: item.kind === 'section' || item.kind === 'github' ? 'setup' : 'agents', level: item.level, setup: true,
    // second review 16: a project is named as one ("Project engine-sim"), as the sidebar and the needs list already do
    title: item.kind === 'project' && str(item.title) ? projectRow(item.title) : item.title, detail: item.detail, short: item.kind === 'project' && str(item.title) ? projectRow(item.title) : item.title,
    fix: { kind: 'door', label: FIX_IN_SETUP, door },
  };
}

/**
 * Home's rows in three levels. `active` = applySnooze(homeNeeds(…)).active;
 * `left` = views/setup/left.js leftModel(…). → { red, amber, grey, badge, tone, setupRows }
 * `badge` (the rail's Home figure) counts red + amber; `tone` is 'error' when
 * an agent can't work. `setupRows` = the red and amber rows that open Setup, counted
 * as listed; it must equal left.count (test-setup-left.js). PURE.
 */
export function homeLevels(active, left) {
  const out = { red: [], amber: [], grey: [] };
  const L = left && left.known ? left : null;
  for (const it of Array.isArray(active) ? active : []) {
    if (L && ownedBySetup(it, L)) continue;
    if (it.brain === 'you' && it.fix && it.fix.kind === 'review') {
      out.grey.push({ ...it, level: 'grey', title: 'Your brain · ' + (it.name || it.short || ''), detail: fmtCount(it.choices || 0) + ((it.choices || 0) === 1 ? ' choice waits' : ' choices wait') + ' in Health', primary: false });
      continue;
    }
    out.amber.push({ ...it, level: 'amber', primary: false });
  }
  if (L) for (const item of L.items) out[item.level].push(leftRow(item));
  // An agent's question first (v4.22.0); then Setup's items in Setup's own order; then the rest.
  const rank = (x) => (x.question ? 0 : x.setup ? 1 : 2);
  for (const k of ['amber', 'grey']) out[k].sort((a, b) => rank(a) - rank(b));
  const badge = needsCount(out.red) + needsCount(out.amber);
  return { ...out, badge, tone: out.red.length ? 'error' : badge ? 'needs-you' : null, setupRows: out.red.concat(out.amber).filter((r) => r.setup).length };
}

/**
 * Setup's read side — v4.17.0 package B (contract §3.1–§3.4, §3.6).
 *
 *   GET    /api/setup/connect/overview   v2: about THIS computer (sections · items · fold)
 *   POST   /api/setup/connect/hide       {harness, hidden}: an agent harness the person does not use on this computer (F35)
 *   GET    /api/setup/connect/item       one item's drill-in rows
 *   GET    /api/setup/connect/travel     "How it travels" facts
 *
 * Mounted in server.js at /api/setup/connect BEFORE the installer's router
 * (Phase 0). Every GET here can reveal paths in Pro words, so each is
 * `sameSiteOnly`; the one write goes through the installer's `gate` (Origin
 * required). Content-free: no page text, no file contents, no secret.
 *
 * The test seams are setup-connect's (`__setSetupDeps`), read through `dep`:
 *   usage, sessions, now, projects, projectUse, machineRows, presence (as v4.16)
 *   computer {name, named, platform} · backup {configured, lastBackupAt,
 *   autoBackup, repoUrl, tokenRefused, computers:[{name, here, lastBackupAt}]} ·
 *   needs (a needs-summary read() answer) · snoozes (entries) · sharedBrains ·
 *   gitFacts ((repo, files) → gitFacts answer) · syncJob (getSyncJob().last).
 *
 * `connectWrittenAt` stays importable from here (the installer's checklist
 * route imports it).
 */
import { shellKeyWhy } from '../brain/shell-keys.js';
import express from 'express';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  getApiKeys, getProjectRepo, getDomainsDir, getAutoBackup,
  getHiddenHarnesses, setHarnessHidden, getSetupCustomTools,
} from '../brain/config.js';
import { listDomains, getDomainStats, listConversations } from '../brain/files.js';
import { accessRows } from '../brain/github-access.js';
import * as workingState from '../brain/working-state.js';
import { listHarnesses } from '../brain/harness-adapters.js';
import { LOCATIONS as HARNESS_LOCATIONS } from '../brain/harness-locations.js';
import { APP_ONLY_WORD, ENTRY_NOT_FOUND_WORD } from '../public/next/shared/status.js';
import { tildeUnder, assignedToolIds, STATES, setupDisplay, oldSectionStops, claudeSectionElsewhere, inspectInstructionFile, instructionLinkTo, skillsAnswer, skillsNeedNow, CLAUDE_APP_SKILLS_WORDS, CLAUDE_APP_REUPLOAD_HINT } from '../brain/setup-check.js';
import { TEMPLATE } from '../public/next/shared/agent-instructions.js';
import { getSharedBrains } from '../brain/sharedbrain-config.js';
import { readRuns, removedHarnesses } from '../brain/setup-install/runs.js';
import { projectUseByDomain, sessionsFromUsage, harnessOfSession, USED_WINDOW_MS, ENTRY_QUIET_MS, lastCallMsOf, stillCallsHere, lostConnectionHere, proofHereOf, namedCallsAreItsOwn, harnessOfClientApp, savesFromPairs, mayHide, CLAUDE_APP_ROW, CLAUDE_CODE_ROW } from '../brain/in-use.js';
import { normaliseHarness, harnessRowLabel } from '../brain/harness-names.js';
import { sharedNeedsSummary } from '../brain/needs-summary.js';
import { nameStanding } from '../brain/project-names.js';
import { backupFact, localFact, hereFact, travelPayload, movedFromJob } from '../brain/route-facts.js';
import { gitFacts as realGitFacts, fileRouteFact } from '../brain/git-facts.js';
import { projectMark, needClass, countsHere } from '../public/next/shared/project-mark.js';
import { getSyncJob } from '../brain/sync-job.js';
import { fmtAge, fmtAgeSkew, fmtCount } from '../public/next/shared/format.js';
import { LANE_TROUBLE, CLAUDE_APP_NO_COPY_WORDS, CLAUDE_APP_NO_COPY_SHORT, CLAUDE_APP_NO_COPY_WORD, UNNAMED_COMPUTER, READY_WORDS } from '../public/next/shared/words.js';
import { arrivals } from '../public/next/shared/arrivals.js';
import { laneInput, laneFacts, teamSeats } from '../brain/orchestration-view.js';
import { agentRows, canOrchestrate, onComputer } from '../public/next/shared/agent-rows.js';
import { isNotUsed } from '../public/next/shared/not-used.js';
import { notUsedIn } from '../brain/not-used.js';
import { sessionStampsById } from './mcp-install.js';
import { dep, target, machineRowsFor, badRequest, fail, gate, sameSiteOnly, ROUTE_REASONS, isAutomatic, appVersionNow, testAppsDirs } from './setup-connect.js';
import { placesHere } from '../brain/harness-detect.js';
import { checkSentProjects } from '../brain/remote-instructions.js';
import { readsOf, fileFor, SCAN_FILES } from '../brain/setup-install/instructions-scan.js';

/** This computer's platform (the seam `platform` in tests). */
const platformNow = () => dep('platform') || process.platform;

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────
// The shapes (contract §3.1)
// ─────────────────────────────────────────────────────────────────────────

export const OVERVIEW_VERSION = 2;
/** The sections every person sets up; a Shared Brain is a choice. */
export const COUNTED = Object.freeze(['get-started', 'your-brain', 'connect', 'agents-brain']);
/** Main sections, fixed order (rail order). */
export const SECTION_ORDER = Object.freeze(['get-started', 'your-brain', 'team', 'connect', 'agents-brain']);
/** "More, when you need it", after the unchosen goal sections. */
export const MORE_ORDER = Object.freeze(['backup', 'github', 'messaging', 'orchestrate']);
/** At most this many in-use project rows; the rest are one action. */
export const AGENTS_ITEM_CAP = 8;
/** The idle fold lists at most this many (the Pro table's cap). */
export const IDLE_CAP = 20;
/** Backup is counted once Backup has seen this many computers (A3). */
export const BACKUP_COUNTED_AT = 2;

const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
export const SLUG_PATTERN = SLUG_RE;
const W = (simple, pro) => ({ simple, pro: pro === undefined ? simple : pro });
const str = (v) => (typeof v === 'string' && v ? v : '');
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);

/** A SetupTarget (§3.8): the frontend never builds one. */
export const tgt = (section, item = null, flow = null, args = {}) => ({ section, item, flow, step: 1, args });

/** One Item (§3.1). Every field present; `group` only on projects. */
export function mkItem({ id, kind, state, title, summary, mark = null, route = null, use = null, act = null, group }) {
  const t = typeof title === 'string' ? W(title) : title;
  const s = typeof summary === 'string' ? W(summary) : summary;
  return { id, kind, state, title: t, summary: s, mark, route, use, act, ...(group ? { group } : {}) };
}
/** One Section (§3.1); `place`/`counted` are decided by placeSections. */
export function mkSection(id, title, o = {}) {
  return { id, title, place: 'more', counted: false, state: 'off', summary: W(''), items: [], actions: [], nowYouCan: null, ...o };
}
const action = (id, simple, target) => ({ id, words: W(simple), target });

// ─────────────────────────────────────────────────────────────────────────
// Pure rules (each mutation-tested in test-setup-overview-v2.js)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Decide `place` and `counted` of every section and their order. Pure.
 *   backupCount  computers Backup has seen (A3)
 * v4.22.0: the same for everybody (COUNTED); "What you came for", which chose
 * them, had no door any more and is gone. Backup: main + counted iff Backup has
 * seen ≥ 2 computers, else More; messaging, orchestrate: More, never counted.
 * An uncounted section that is not ready is `off` (never a To do nobody chose).
 */
export function placeSections(sections, { backupCount = 0 } = {}) {
  const by = new Map(sections.map((s) => [s.id, s]));
  const main = [];
  const more = [];
  for (const id of SECTION_ORDER) {
    const s = by.get(id);
    if (!s) continue;
    const counted = COUNTED.includes(id);
    (counted ? main : more).push({ ...s, place: counted ? 'main' : 'more', counted });
  }
  const backup = by.get('backup');
  if (backup) {
    const counted = backupCount >= BACKUP_COUNTED_AT;
    (counted ? main : more).push({ ...backup, place: counted ? 'main' : 'more', counted });
  }
  for (const id of MORE_ORDER.filter((x) => x !== 'backup')) {
    const s = by.get(id);
    if (s) more.push({ ...s, place: 'more', counted: false });
  }
  return [...main, ...more].map((s) => (!s.counted && (s.state === 'needs-you' || s.state === 'checking') ? { ...s, state: 'off' } : s));
}

/** The head's numbers: ONLY main ∧ counted sections. Pure. */
export function overviewCounts(sections) {
  const counted = sections.filter((s) => s.place === 'main' && s.counted);
  const ready = counted.filter((s) => s.state === 'ready');
  const nextSec = counted.find((s) => s.state !== 'ready') || null;
  let next = null;
  if (nextSec) {
    const all = [...(nextSec.items || [])];
    const it = all.find((i) => i.state === 'needs-you') || all.find((i) => i.state === 'waiting' || i.state === 'checking') || null;
    next = { section: nextSec.id, item: it ? it.id : null };
  }
  return { counted: counted.length, ready: ready.length, next };
}

const FLOW_ACT = Object.freeze({
  folder: 'Set the folder…', instructions: 'Update the instruction file…', skills: 'Add the skills…', connect: 'Connect…',
});

// ─────────────────────────────────────────────────────────────────────────
// v4.17.1 (package UI, C1/C3/C4, A31): read-model shaping for "what is left"
// (views/setup/left.js). Each project item carries its COUNTED needs as
// classes (one row per project is drawn from them, never one per harness per
// file); each harness item says whether its last connect FAILED, its skills'
// standing and whether Setup can connect it here by itself. Pure helpers.
// ─────────────────────────────────────────────────────────────────────────

/** A needs-summary entry's rows → the counted needs as {cls, tool, reason}. Pure. */
export function countedNeedsOf(entry, { inUse = true, knowledgeOnly = false } = {}) {
  const rows = entry && Array.isArray(entry.needs) ? entry.needs : null;
  if (!rows) return null;
  const copyFolders = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object' || !(typeof r.needId === 'string' && /^copy:/.test(r.needId)) || !r.folders) continue;
    const repoShow = r.folders.repo && typeof r.folders.repo.show === 'string' ? r.folders.repo.show : '';
    const copyShow = r.folders.copy && typeof r.folders.copy.show === 'string' ? r.folders.copy.show : '';
    if (repoShow && !copyFolders.includes(repoShow)) copyFolders.push(repoShow);
    if (copyShow && !copyFolders.includes(copyShow)) copyFolders.push(copyShow);
  }
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const cls = needClass(r);
    if (!countsHere(cls, { inUse, knowledgeOnly })) continue;
    out.push({
      cls,
      tool: typeof r.tool === 'string' && SLUG_RE.test(r.tool) ? r.tool : null,
      reason: typeof r.reason === 'string' ? r.reason : null,
      ...(cls === 'copy' && copyFolders.length ? { folders: copyFolders } : {}),
    });
  }
  return out;
}

/** Harnesses connected or used on this computer (from connectFacts items). */
function activeHarnessesOf(items) {
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && /^harness:/.test(String(i.id || '')) && i.failed !== true
      && (i.state === 'ready' || i.state === 'waiting' || i.entry === 'not-found' || !!i.use))
    .map((i) => String(i.id).slice(8));
}

/** v4.26.1: the same set for one project, for the plan (setup-connect.js harnessesHereNow), so it always covers this page's warning. */
export async function harnessesActiveHere(domain, project) {
  const now = Date.now();
  const facts = await projectFacts({ now, entries: [] });
  return activeHarnessesOf((await connectFacts(machineRowsFor(target().home, getProjectRepo(domain, project) || ''), now, savesOf(facts), new Set(), facts)).items);
}

/**
 * Missing instruction files for a project folder on this computer, by the same
 * reading that makes the plan (instructions-scan.js readsOf / fileFor).
 * Returns [{ cls: 'instructions', tool, file, absent }].
 */
function missingInstructionsFor(repo, { domain, project, domainNeeded = false, harnessesHere = [] }) {
  if (!repo || !harnessesHere.length) return [];
  try { if (!statSync(repo).isDirectory()) return []; } catch { return []; }
  const present = new Set();
  const byName = {};
  for (const name of SCAN_FILES) {
    const full = path.join(repo, name);
    let isFile = false;
    try { isFile = statSync(full).isFile(); } catch { isFile = false; }
    if (!isFile) continue;
    present.add(name);
    try {
      const ins = inspectInstructionFile(full, { domain, project, template: TEMPLATE, domainNeeded, followImports: name === 'CLAUDE.md' });
      byName[name] = { present: true, ok: !!(ins.hasBlock && !ins.wrongProject) };
    } catch {
      byName[name] = { present: true, ok: false };
    }
  }
  const elsewhere = !(byName['CLAUDE.md'] && byName['CLAUDE.md'].ok) && !!claudeSectionElsewhere(repo, { domain, project, template: TEMPLATE, domainNeeded });
  const out = [];
  for (const h of harnessesHere) {
    if (elsewhere && fileFor(h) === 'CLAUDE.md') continue;   // Claude Code gets it from its other file
    const reads = readsOf(h, present);
    if (reads.some((n) => byName[n] && byName[n].ok)) continue;
    const file = fileFor(h);
    out.push({ cls: 'instructions', tool: h, file, absent: !present.has(file) });
  }
  return out;
}

/** A project item with its counted needs (`needs`: null = not checked) and its folder fact. Pure. */
export function withNeeds(item, entry, { inUse, knowledgeOnly, folderSet, teamToken, instructionsMissing } = {}) {
  // v4.19.0: a Team project that Backup brought to a computer without the GitHub token: 'missing', or 'apart' (not on this computer).
  if (teamToken) item.teamToken = teamToken;
  if (entry && entry.checking === true) item.checking = true;   // v4.22.0: a press here waits for its check (needs-summary.js)
  item.needs = countedNeedsOf(entry, { inUse: inUse !== false, knowledgeOnly: knowledgeOnly === true });
  if (Array.isArray(instructionsMissing) && instructionsMissing.length) item.instructionsMissing = instructionsMissing;
  // F19: a counted need of this class IS an old section that can stop an agent (one that still works is never listed).
  if (item.needs && item.needs.some((n) => n.cls === 'instructions-old')) { item.stops = true; item.stopsWords = W('An old Curator section can stop an agent from working here'); }
  item.folderSet = folderSet === true ? true : folderSet === false ? false : null;
  item.knowledgeOnly = knowledgeOnly === true;
  // v4.21.0 (F1): the Curator files Setup changed in its folder that git says are not committed, or not pushed (setup-commit.js).
  const c = entry && entry.commit;
  if (c && Array.isArray(c.files) && c.files.length && item.folderSet !== false) item.commit = { folder: typeof c.folder === 'string' ? c.folder : '', files: c.files.filter((f) => typeof f === 'string'), ...(Array.isArray(c.push) && c.push.length ? { push: c.push.filter((f) => typeof f === 'string') } : {}), ...(c.local === true ? { local: true } : {}), ...(c.ask === true ? { ask: true } : {}) };
  return item;
}

/**
 * Did the LAST connect of this harness on this computer fail (A13; picture 08)?
 * The newest apply run with an MCP item for it: failed when that item was
 * refused or the harness did not see My Curator (`not_seen`). A refused run
 * that was undone is not counted (nothing was tried that stands); an UNSEEN
 * one stays the last connect even after its change was put back — that is
 * what picture 08 says ("we took our change back out"). Never throws.
 * → {failed, how: 'unconfirmed'|'refused'|null, undone, at, reason, pro}
 */
export function lastConnect(harnessId, rows = null) {
  const none = { failed: false, how: null, undone: false, at: null, reason: null, pro: '' };
  let list = rows;
  if (!list) { try { list = readRuns().rows; } catch { return none; } }
  const undone = new Set(list.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  let last = null;
  for (const r of list) {
    if (r.kind !== 'apply') continue;
    const it = (r.items || []).find((x) => x && x.part === 'mcp' && x.harness === harnessId && !/:stray$/.test(String(x.id || '')));
    if (!it) continue;
    const unseen = it.reason === 'not_seen' || it.seen === false;
    if (undone.has(r.runId) && !unseen) continue;
    const at = Date.parse(r.at);
    if (!last || (Number.isFinite(at) && at >= last.at)) last = { at: Number.isFinite(at) ? at : 0, it, runId: r.runId, unseen };
  }
  if (!last) return none;
  const refused = last.it.outcome === 'refused';
  if (!refused && !last.unseen) return none;
  const pro = String((last.it.words && last.it.words.pro) || '');
  return { failed: true, how: last.unseen && !refused ? 'unconfirmed' : 'refused', undone: undone.has(last.runId), at: last.at ? new Date(last.at).toISOString() : null, reason: last.it.reason || null, pro };
}
export function lastConnectFailed(harnessId, rows = null) { return lastConnect(harnessId, rows).failed; }

/**
 * "Copy what happened" (picture 08): what The Curator tried and saw, for the
 * person to send us. Content-free: no file content, no knowledge, no key —
 * the app version, the OS, the agent, when, the reason code and the
 * installer's own technical line (its paths are shown under ~). Pure.
 */
export function failureReport({ label, harness, platform, version, f }) {
  const x = f || {};
  return [
    'The Curator ' + (version || '?') + ' · ' + (platform || '?'),
    'Agent: ' + (label || harness) + ' (' + harness + ')',
    'Connect at: ' + (x.at || 'unknown'),
    'What The Curator did: added its entry to the agent\'s settings, then asked the agent to show the settings it reads.',
    'What it saw: ' + (x.how === 'unconfirmed' ? 'the entry was not in them' : 'the change was refused') + (x.reason ? ' (' + x.reason + ')' : ''),
    x.pro ? 'Detail: ' + x.pro : '',
    'Change put back: ' + (x.undone ? 'yes, nothing was left behind' : 'no, the entry is still there (Undo in Setup › Recent changes)'),
  ].filter(Boolean).join('\n');
}

/** A harness row's skills: setup-check.js `skillsAnswer`, the one answer every screen gives (F24). null without a row. Pure. */
export function skillsAnswerOf(r) {
  if (!r) return null;
  const sk = r.skills || {};
  return sk.answer || skillsAnswer(r.id === 'claude-desktop' && sk.source !== 'claude-account' ? { state: STATES.CANT } : sk);
}

/**
 * The Agents' brain section from facts. Pure.
 *   projects  [{domain, project, inUse: true|false|null, savedAnywhere, knowledgeOnly,
 *              lastUsedAt, lastWriteAt, use: Words|null, entry: needs-summary entry|null}]
 *   o         { now, hereName, snoozed, computing, chosen }
 */
export function agentsSection(projects, { now = Date.now(), hereName = '', snoozed = [], computing = false, first = false } = {}) {
  const list = (Array.isArray(projects) ? projects : []).filter((p) => p && SLUG_RE.test(p.domain || '') && SLUG_RE.test(p.project || ''));
  const t = (v) => { const n = Date.parse(v || ''); return Number.isFinite(n) ? n : -Infinity; };
  const rows = list.map((p) => {
    // A project never saved anywhere is listed in use (the first-run walk).
    const inUse = p.savedAnywhere === false ? true : p.inUse === true;
    const e = p.entry && typeof p.entry === 'object' ? p.entry : null;
    const mark = projectMark({
      domain: p.domain, project: p.project, needs: e && Array.isArray(e.needs) ? e.needs : null,
      checkedAt: e ? e.checkedAt : null, inUse, savedAnywhere: p.savedAnywhere !== false, knowledgeOnly: p.knowledgeOnly === true, readHereAt: p.readHereAt,
    }, { snoozed, now, hereName });
    const id = `project:${p.domain}/${p.project}`;
    const checking = inUse && (mark.kind === 'unknown' || mark.kind === 'open-to-check');
    let state;
    if (!inUse) state = 'off';
    else if (mark.kind === 'needs') state = 'needs-you';
    else if (mark.kind === 'waiting') state = 'waiting';
    else if (checking) state = 'checking';
    else state = 'ready';
    let act = null;
    if (inUse && mark.kind === 'needs') {
      const f = mark.first;
      if (f && f.flow) {
        const args = { domain: p.domain, project: p.project };
        act = { words: W(FLOW_ACT[f.flow] || 'Fix in Setup…'), target: tgt('agents-brain', id, f.flow, args) };
      } else {
        act = { words: W('Open the project'), target: tgt('agents-brain', id, null, {}), href: `#/agents/${p.domain}/${p.project}` };
      }
    } else if (inUse && mark.kind === 'waiting') {
      act = { words: W('Copy the start prompt'), target: tgt('agents-brain', id, null, { domain: p.domain, project: p.project }), copy: 'start-prompt' };
    } else if (!inUse) {
      act = { words: W('Open the project'), target: tgt('agents-brain', id, null, {}), href: `#/agents/${p.domain}/${p.project}` };
    }
    let summary;
    if (!inUse) summary = W('Not in use here · nothing needed');
    else if (checking) summary = W(computing ? 'Checking…' : mark.word.simple, mark.word.pro);
    else if (mark.kind === 'needs' && mark.first) summary = W(mark.word.simple + ' · first: ' + mark.first.words.simple, mark.word.pro + ' · first: ' + mark.first.words.pro);
    else if (mark.kind === 'ready' && p.use) summary = W('Can continue · ' + p.use.simple, mark.word.pro + ' · ' + p.use.pro);
    else summary = mark.word;
    return {
      sortNeed: state === 'needs-you' || state === 'waiting' || state === 'checking' ? 1 : 0,
      lastAt: Math.max(t(p.lastUsedAt), t(p.lastWriteAt)),
      item: withNeeds(mkItem({
        id, kind: 'project', state,
        title: W(p.project, p.project + ' · ' + p.domain), summary, mark, route: null,
        use: p.use || null, act, group: inUse ? 'in-use' : 'idle',
      }), e, { inUse, knowledgeOnly: p.knowledgeOnly === true, folderSet: p.folderSet, teamToken: p.teamToken, instructionsMissing: p.instructionsMissing }),
    };
  });
  const inUse = rows.filter((r) => r.item.group === 'in-use').sort((a, b) => (b.sortNeed - a.sortNeed) || (b.lastAt - a.lastAt));
  const idle = rows.filter((r) => r.item.group === 'idle').sort((a, b) => b.lastAt - a.lastAt);
  const shown = inUse.slice(0, AGENTS_ITEM_CAP).map((r) => r.item);
  const extra = inUse.length - shown.length;
  // v4.20.0: what the two caps leave out of the rows still belongs to the person: Setup lists every project.
  const rest = inUse.slice(AGENTS_ITEM_CAP).concat(idle.slice(IDLE_CAP)).map((r) => r.item);
  // "Needs you" counts ONLY projects that need a step (projectMark kind
  // `needs`). A project waiting for its first handoff is NOT needs-you
  // (storyboard / A-rules): it keeps the section from ready (the one
  // exception to "the first handoff does not gate"), said as Waiting.
  const todo = inUse.filter((r) => r.item.state === 'needs-you').length;
  const waiting = inUse.filter((r) => r.item.state === 'waiting').length;
  const isChecking = inUse.some((r) => r.item.state === 'checking');
  let state;
  if (!rows.length) state = 'needs-you';
  else if (todo > 0) state = 'needs-you';
  else if (isChecking) state = 'checking';
  else if (waiting > 0) state = 'waiting';
  else state = 'ready';
  let summary;
  if (!rows.length) summary = W('No projects yet');
  else if (!inUse.length) summary = W('No project in use here · ' + plural(rows.length, 'project', 'projects') + ' in your brain');
  else {
    const base = plural(inUse.length, 'project', 'projects') + ' in use here';
    const tail = (todo ? ' · ' + plural(todo, 'project needs you', 'projects need you') : isChecking ? ' · checking…' : '') +
      (waiting ? ' · ' + plural(waiting, 'project waits for its first handoff', 'projects wait for their first handoff') : '');
    summary = W(base + tail, base + ' (' + inUse.slice(0, 4).map((r) => r.item.id.slice(8)).join(', ') + (inUse.length > 4 ? ', …' : '') + ')' + tail + ' · ' + fmtCount(rows.length) + ' listed');
  }
  const actions = [action('new-project', 'New project', tgt('agents-brain', null, 'new-project', {}))];
  if (extra > 0) actions.push({ ...action('more-in-use', 'and ' + fmtCount(extra) + ' more in use · Open Agents’ brain', tgt('agents-brain', null, null, {})), href: '#/agents' });
  const sec = mkSection('agents-brain', 'Agents\' brain', {
    state, summary, items: shown, actions,
    nowYouCan: state === 'ready' && inUse.length ? W('Now any of your agent harnesses can continue these projects.', 'Handoffs and briefs exist.') : null,
  });
  if (idle.length) {
    const names = idle.slice(0, 4).map((r) => r.item.id.slice(8)).join(', ') + (idle.length > 4 ? ', …' : '');
    const w = plural(idle.length, 'more project', 'more projects') + ', not in use here · nothing needed';
    sec.fold = { count: idle.length, words: W(w, w.replace(', not in use here', ', not in use here (' + names + ')')), items: idle.slice(0, IDLE_CAP).map((r) => r.item) };
  }
  if (rest.length) sec.rest = rest;
  // The order of the projects list (the facts come in the order GET /api/memory answers), for Setup's tree.
  sec.order = rows.map((r) => r.item.id);
  // The first check since the app started is still going: what it will find is not known, so nothing says "nothing left"
  // yet. Only that one: it covers a limited number of projects, and one it leaves out is said as not checked, for good.
  if (first && isChecking) sec.firstCheck = true;
  return sec;
}

// ─────────────────────────────────────────────────────────────────────────
// Facts (each read once per request; never throws)
// ─────────────────────────────────────────────────────────────────────────

/** This computer's agent sessions from the usage log (the seam `sessions` in tests). Never throws. */
export async function sessionsOfThisComputer() {
  const seamed = dep('sessions');
  if (seamed !== undefined) return Array.isArray(seamed) ? seamed : [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    return sessionsFromUsage(await readUsageLinesUnion());
  } catch { return []; }
}

/** The harnesses whose connection is open on this computer now (mcp-bridge-status openBridges, kept 15 s). Never throws. */
async function openHarnessesHere(connected = null) {
  const seamed = dep('open');
  if (seamed !== undefined) return new Set(seamed);
  if (dep('sessions') !== undefined) return new Set();   // a suite's world: the real process list is never read
  try {
    const { openBridges } = await import('../brain/mcp-bridge-status.js');
    const r = await openBridges();
    // v4.21.0 (W4 gate fix): an open bridge's row by the same step as its sessions.
    return new Set(r && r.checked ? r.bridges.map((b) => harnessOfClientApp(b.client, b.app, connected) || b.harnessId).filter(Boolean) : []);
  } catch { return new Set(); }
}

export async function machineIdsHere() {
  let ids = [];
  try {
    const { localInstallsHere, machineFacts } = await import('../brain/installs.js');
    ids = machineFacts(await localInstallsHere()).ids || [];
  } catch { ids = []; }
  try { const own = workingState.machineId(); if (own && !ids.includes(own)) ids.push(own); } catch { /* none */ }
  return ids;
}

async function pairsOf(domain, project) {
  try {
    const idx = await workingState.listWorkingScopes(domain, { project, withSaveTimes: true });
    return idx && idx.ok && Array.isArray(idx.scopes) ? idx.scopes : [];
  } catch { return []; }
}

/**
 * Is this project in use on THIS computer, by its own evidence only (the
 * v4.14.2 rule, routes/setup.js attachInUse — the SAME function Home and the
 * project page use): a call that named it within 14 days, or a save of it
 * from this computer within 30 days, credited to a listed harness.
 * true / false; null when it could not be read. Never throws.
 */
export async function projectInUseHere(domain, project, { sessions, pairs, now, machineIds = null }) {
  const seamed = dep('projectUse');
  if (seamed !== undefined) return typeof seamed === 'function' ? seamed(domain, project) : !!(seamed && seamed[`${domain}/${project}`]);
  try {
    const ids = Array.isArray(machineIds) ? machineIds : await machineIdsHere();
    const { attachInUse } = await import('./setup.js');
    const result = { tools: [...new Set([...listHarnesses(), 'claude-desktop', 'claude-code'])].map((id) => ({ id })), toFix: [] };
    await attachInUse({ domain, project, pairs, machineIds: ids, result, facts: { sessions: sessions || [], open: [], connected: [] }, now });
    return !!(result.projectUse && result.projectUse.inUse);
  } catch { return null; }
}

/** Every listed project's in-use verdict (the needs-summary's order). Map `domain/project` → bool. */
export async function projectsInUseHere(rows) {
  const out = new Map();
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && str(r.domain) && str(r.project));
  if (!list.length) return out;
  const sessions = await sessionsOfThisComputer();
  const ids = await machineIdsHere();
  const now = dep('now') ? dep('now') : Date.now();
  for (const r of list) {
    const v = await projectInUseHere(r.domain, r.project, { sessions, pairs: await pairsOf(r.domain, r.project), now, machineIds: ids });
    out.set(`${r.domain}/${r.project}`, v === true);
  }
  return out;
}

/**
 * When Setup last wrote this harness's my-curator entry on this computer (the
 * newest apply run, not undone, that wrote an `mcp` item for it), as epoch ms,
 * else null. "Connected" is the same fact in the overview and the checklist
 * (contract §3.7): after a Connect run, only a session AFTER this time counts;
 * a harness connected before Setup (no such run) counts on any session.
 */
export function connectWrittenAt(harnessId) {
  let rows;
  try { rows = readRuns().rows; } catch { return null; }
  const undone = new Set(rows.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  let best = null;
  for (const r of rows) {
    if (r.kind !== 'apply' || undone.has(r.runId)) continue;
    const wrote = (r.items || []).some((it) => it && it.part === 'mcp' && it.harness === harnessId && (it.outcome === 'written' || it.outcome === 'created'));
    const at = Date.parse(r.at);
    if (wrote && Number.isFinite(at) && (best === null || at > best)) best = at;
  }
  return best;
}

export async function agentLinkSeen(rows) {
  let looked = false;
  for (const r of rows) {
    for (const f of r.files || []) {
      if (!f || !f.present || !f.file) continue;
      try {
        const st = statSync(f.file);
        if (!st.isFile() || st.size > 4 * 1024 * 1024) continue;
        looked = true;
        if (/agentlink/i.test(readFileSync(f.file, 'utf8'))) return true;
      } catch { /* unreadable → not looked */ }
    }
  }
  return looked ? false : null;
}

/** {name, named, platform} — the name the project page shows ("This computer: Mac mini"). */
export async function computerFacts() {
  const seamed = dep('computer');
  if (seamed !== undefined) return { name: str(seamed && seamed.name) || 'This computer', named: !!(seamed && seamed.named), platform: (seamed && seamed.platform) || process.platform };
  try {
    const C = await import('../brain/computers.js');
    const { getComputerName } = await import('../brain/config.js');
    let setting = null;
    try { setting = getComputerName(); } catch { setting = null; }
    let osName = '';
    try { osName = (await C.osComputerName()) || ''; } catch { osName = ''; }
    const own = C.resolveOwnName({ setting, platform: process.platform, osName });
    return { name: own.name || 'This computer', named: own.nameSource === 'user', platform: process.platform };
  } catch { return { name: 'This computer', named: false, platform: process.platform }; }
}

/** "ana/brain" out of the repository's address, or ''. */
export function repoName(url) {
  const m = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(String(url || ''));
  return m ? m[1] : '';
}
/** The computers Backup has seen, as a screen needs them. */
const computersFact = (bk) => (bk.computers || []).map((c) => ({ name: str(c.name) || UNNAMED_COMPUTER, here: !!c.here, lastBackupAt: c.lastBackupAt || null }));

/** Backup's facts (content-free; the repository URL is Pro words only). Never throws. */
export async function backupFacts() {
  const seamed = dep('backup');
  if (seamed !== undefined) {
    const b = seamed || {};
    const computers = Array.isArray(b.computers) ? b.computers : [];
    return { configured: b.configured === true, lastBackupAt: b.lastBackupAt || null, autoBackup: b.autoBackup === true, repoUrl: b.repoUrl || null, tokenRefused: b.tokenRefused === true, tokenRefusedAt: b.tokenRefusedAt || null, overdue: b.overdue === true, computers, count: computers.filter((c) => c && c.lastBackupAt).length };
  }
  try {
    const sync = await import('../brain/sync.js');
    if (!sync.isConfigured()) return { configured: false, lastBackupAt: null, autoBackup: false, repoUrl: null, tokenRefused: false, computers: [], count: 0 };
    let st = null;
    try { st = await sync.getStatus(); } catch { st = null; }
    const { backupComputersSeen } = await import('./computers.js');
    const seen = await backupComputersSeen();
    const needs = st && Array.isArray(st.needs) ? st.needs : [];
    const job = getSyncJob().last;
    return {
      configured: true, lastBackupAt: st && typeof st.lastSync === 'string' ? st.lastSync : null,
      autoBackup: getAutoBackup(), repoUrl: st && typeof st.repoUrl === 'string' ? st.repoUrl : null,
      tokenRefused: needs.some((n) => n && n.id === 'token-refused'), tokenRefusedAt: job && job.state === 'failed' ? job.finishedAt || null : null, computers: seen.computers, count: seen.count,
      // The Backup page asks for a Back up now: old changes, a failed run, one that stopped part-way (backup-needs.js).
      overdue: needs.some((n) => n && ['stale-changes', 'last-run-failed', 'merge-stopped'].includes(n.id)),
    };
  } catch { return { configured: false, lastBackupAt: null, autoBackup: false, repoUrl: null, tokenRefused: false, computers: [], count: 0 }; }
}

/**
 * v4.21.0 (WP5): Phone & web, as the agents' row says it. Files only, never a request, never a secret.
 * → { setUp, asOfBackup, updateAvailable }
 */
export async function phoneFacts() {
  const seamed = dep('phone');
  if (seamed !== undefined) return seamed || { setUp: false, asOfBackup: null, updateAvailable: false };
  try {
    const { cloudNodeState, dropStaleCfToken, readRemoveLeft } = await import('../brain/cloud-config.js');
    const n = cloudNodeState();
    // AUDIT421 I2: a Remove that left the index branch on GitHub is said on the row until it is finished.
    // What cloudStatus() does and says when it is off, without its file (cloud-deploy.js), which only a server needs.
    if (!n.setUp) { dropStaleCfToken(); return { setUp: false, asOfBackup: null, updateAvailable: false, ...(readRemoveLeft() ? { removeLeft: true } : {}) }; }
    const { cloudStatus } = await import('../brain/cloud-deploy.js');
    return { setUp: true, asOfBackup: n.asOfBackup || null, updateAvailable: cloudStatus().updateAvailable === true };
  } catch { return { setUp: false, asOfBackup: null, updateAvailable: false }; }
}

/** The rows of GitHub access (src/brain/github-access.js), local. [] when they cannot be read: the overview never fails for it. */
async function githubRowsNow(bk, listed = null) {
  const seamed = dep('githubAccess');
  if (seamed !== undefined) return Array.isArray(seamed) ? seamed : [];
  try { return await accessRows({ backup: bk, listed }); } catch { return []; }
}

async function snoozeEntries(now) {
  const seamed = dep('snoozes');
  if (seamed !== undefined) return Array.isArray(seamed) ? seamed : [];
  try { const { readSnoozes } = await import('./needs.js'); return await readSnoozes(now); } catch { return []; }
}

/** `peek`: what is kept, without starting a check (the widget's reading, which writes nothing). */
function needsReading(peek = false) {
  const seamed = dep('needs');
  if (seamed !== undefined) return seamed && Array.isArray(seamed.projects) ? seamed : { ok: true, computing: false, projects: [] };
  try { return peek ? sharedNeedsSummary().peek() : sharedNeedsSummary().read(); } catch { return { ok: true, computing: false, projects: [] }; }
}

/**
 * v4.26.1: every project's row, read ONCE for one overview. Four parts of it (Agents' brain, its Team seats, GitHub access,
 * Orchestrate) each walked every project's folders again: with Setup open, every minute. Never kept past the request.
 * Null in a seamed test or when it cannot be read: each part then reads for itself, as before.
 */
async function listedOnce() {
  if (dep('projects') !== undefined) return null;
  try { const r = await workingState.listAllProjects(); return r && r.ok !== false && Array.isArray(r.projects) ? r.projects : null; } catch { return null; }
}

async function listProjectsRows(listed = null) {
  try {
    const lp = dep('projects') !== undefined ? dep('projects') : listed ? { projects: listed } : await workingState.listAllProjects();
    return lp && lp.ok !== false && Array.isArray(lp.projects) ? lp.projects.filter((p) => p && str(p.domain) && str(p.project)) : [];
  } catch { return []; }
}

const labelOfHarness = harnessRowLabel;

function useWordsOf(useBy, domain, project, now) {
  // A call that named no domain counts for the name (older lines of the log).
  const u = useBy && (useBy.get(`${domain}/${project}`.toLowerCase()) || useBy.get(`/${String(project).toLowerCase()}`));
  if (!u || !u.lastUsedAt) return null;
  const h = Array.isArray(u.harnesses) && u.harnesses[0] ? u.harnesses[0].id : null;
  const age = u.inUseNow ? 'now' : (fmtAge(u.lastUsedAt, now) || 'earlier');
  return { words: W((h ? labelOfHarness(h) + ', ' : '') + age), lastUsedAt: u.lastUsedAt };
}

/** A save's harness name → its adapter id, or null. */
const harnessIdOf = (h) => { try { const n = normaliseHarness(h); return n && n.id ? n.id : null; } catch { return null; } };

/** v4.19.0 (F17): every save made from THIS computer, over projectFacts' rows (read once, shared with Connect). */
const savesOf = (facts) => (Array.isArray(facts) ? facts : []).flatMap((f) => (f && f.saves) || []);

/** The proof reader for one request (in-use.js proofHereOf): harness id → {lastAt, savedAt}. */
function proofReader(rows, { stamps, sessions, saves }) {
  const connected = (rows || []).filter((r) => r && (r.id === CLAUDE_APP_ROW || r.id === CLAUDE_CODE_ROW) && r.bridge && r.bridge.state === STATES.OK).map((r) => r.id);
  return (id) => proofHereOf({ stamps, sessions, saves, connected }, id);
}

/**
 * v4.19.0 (F17): has this harness reached The Curator here, for a reader that
 * has no project facts at hand (the Connect checklist)? → ms or null. One
 * project's saves only; never throws.
 */
export async function lastProofHere(harnessId, { domain = null, project = null, stamps = null, connected = null } = {}) {
  try {
    const saves = domain && project ? savesFromPairs(await pairsOf(domain, project), await machineIdsHere(), harnessIdOf) : [];
    // v4.21.0 (W4 gate fix): the Claude rows connected here decide whose an unnamed claude-code session is.
    const conn = Array.isArray(connected) ? connected : connectedClaudeRows(machineRowsFor(target().home, ''));
    return proofHereOf({ stamps, sessions: await sessionsOfThisComputer(), saves, connected: conn }, harnessId).lastAt;
  } catch { return lastCallMsOf(stamps, harnessId); }
}

/** v4.19.0 (F14): when an agent harness last read each project here. Null when it cannot be told. */
async function readsHere(sessions) {
  try { return await (await import('../brain/project-reads.js')).projectReadsHere({ sessions }); } catch { return null; }
}

/** The projects with every fact Agents' brain needs (also used by /item). */
async function projectFacts({ now, entries, machineRows = null, listed = null }) {
  const rows = await listProjectsRows(listed);
  if (!rows.length) return [];
  const sessions = await sessionsOfThisComputer();
  const ids = await machineIdsHere();
  const reads = await readsHere(sessions);
  const seats = dep('teamSeats') || await teamSeats(listed);
  // v4.21.0 (W4 gate fix): the same session-to-row step as Setup and the project page — with only the Claude app
  // connected here, an unnamed claude-code session is the Claude app's (in-use.js codeTabOnly), never the terminal's.
  const connected = connectedClaudeRows(Array.isArray(machineRows) ? machineRows : machineRowsFor(target().home, ''));
  const useBy = projectUseByDomain(sessions, { now, harnessOf: (s) => { try { return harnessOfSession(s, [], connected); } catch { return null; } } });
  const out = [];
  for (const r of rows) {
    const pairs = await pairsOf(r.domain, r.project);
    const savedAnywhere = !!(r.lastWriteAt || r.writtenAt) || pairs.some((p) => Date.parse(p && (p.writtenAt || p.lastWriteAt)));
    const knowledgeOnly = (() => { try { return workingState.isDefaultProject(r.domain, r.project); } catch { return false; } })();
    const inUse = savedAnywhere ? await projectInUseHere(r.domain, r.project, { sessions, pairs, now, machineIds: ids }) : true;
    const u = useWordsOf(useBy, r.domain, r.project, now);
    const entry = entries.find((e) => e && e.domain === r.domain && (e.slug === r.project || e.project === r.project)) || null;
    out.push({
      domain: r.domain, project: r.project, inUse, savedAnywhere, knowledgeOnly, pairs, folderSet: folderSetOf(r.domain, r.project), teamToken: seats.get(r.domain + '/' + r.project) || null,
      saves: savesFromPairs(pairs, ids, harnessIdOf),
      lastUsedAt: u ? u.lastUsedAt : null, lastWriteAt: r.lastWriteAt || null, use: u ? u.words : null, entry,
      readHereAt: reads ? reads.newest(r.domain, r.project) : null,
      readBy: reads ? MANUAL_LISTED.filter((h) => reads.at(r.domain, r.project, h)) : [],
    });
  }
  return out;
}

const connectedClaudeRows = (rows) => (rows || []).filter((r) => r && (r.id === CLAUDE_APP_ROW || r.id === CLAUDE_CODE_ROW) && r.bridge && r.bridge.state === STATES.OK).map((r) => r.id);
const hiddenSetting = () => { try { return dep('hidden') || getHiddenHarnesses(); } catch { return []; } };
/** The harnesses a planner gave a task to, on any project. */
async function assignedHere(projects) {
  const out = new Set();
  for (const p of projects || []) { try { for (const id of assignedToolIds(await workingState.readOrchestration(p.domain, p.project))) out.add(id); } catch { /* none */ } }
  return out;
}
/** Why this harness may not be hidden here now, or null. One answer for the press and for both readers. */
async function hideRefusal(id, rows, now) {
  const r = (rows || []).find((x) => x && x.id === id);
  const projects = await projectFacts({ now, entries: [], machineRows: rows });
  return mayHide(id, {
    hasEntry: !!(r && r.bridge && (r.bridge.state === STATES.OK || r.bridge.state === STATES.FIX)), openNow: (await openHarnessesHere(connectedClaudeRows(rows))).has(id),
    assigned: (await assignedHere(projects)).has(id), sessions: await sessionsOfThisComputer(), saves: savesOf(projects), connected: connectedClaudeRows(rows), now,
  });
}

/**
 * Connect's rows: every harness with a my-curator entry here, or used here.
 * `saves` = savesOf(projectFacts): a save from this computer is proof of a session.
 */
async function connectFacts(rows, now, saves = [], readBy = new Set(), projects = []) {
  const stamps = dep('usage') || await sessionStampsById();
  const proofOf = proofReader(rows, { stamps, sessions: await sessionsOfThisComputer(), saves });
  let openSet = null;
  const openHere = async () => openSet || (openSet = await openHarnessesHere(connectedClaudeRows(rows)));
  const items = [];
  // F35 (v4.20.0): the ones the person hid, said apart and never as items, so no list, count or word can show them.
  const hidden = [];
  const hiddenIds = hiddenSetting();
  const assigned = hiddenIds.length ? await assignedHere(projects) : new Set();
  const usage = await sessionsOfThisComputer();
  const claudeRows = connectedClaudeRows(rows);
  let proven = null;
  let connected = 0;
  const ids = new Set();
  // v4.18.0 (P8b): the harnesses removed from THIS computer (Setup › Remove; the runs log, never synced).
  let removedSet = new Set();
  try { removedSet = dep('removed') instanceof Set ? dep('removed') : removedHarnesses(); } catch { removedSet = new Set(); }
  for (const r of rows) {
    const bridgeOk = r.bridge && r.bridge.state === STATES.OK;
    const entryBroken = !!(r.bridge && r.bridge.state === STATES.FIX);
    // v4.21.0 (WP8 W4): the terminal's calls are its own only with an entry of its own (in-use.js namedCallsAreItsOwn).
    const ownCalls = namedCallsAreItsOwn(r.id, { hasEntry: bridgeOk || entryBroken,
      appHasEntry: !!(r.bridge && r.bridge.appOnly === true) || rows.some((x) => x && x.id === CLAUDE_APP_ROW && x.bridge && x.bridge.state === STATES.OK) });
    const seenAt = ownCalls ? lastCallMsOf(stamps, r.id) : null;
    // On this computer: connected, an entry that needs fixing, files or
    // skills of its own here, or used here within 14 days. (The login-shell
    // detection of /harnesses is NOT run on this polled read.)
    // v4.17.0 review M5: PRESENCE IS THE HARNESS ITSELF — its own settings
    // file, an entry (working or broken), or a session here. Never skills
    // alone (~/.claude/skills is read by several harnesses) and never a file
    // it only reads also. A harness Setup cannot connect by itself (custom
    // group) is listed only when it is actually connected or used here.
    const ownFileHere = (r.files || []).some((f) => f && f.present === true && f.via === 'own');
    // v4.19.0 (F17): calls without a name of their own (Antigravity's) are proven by its save from here; the project page asks the same.
    const proof = ownCalls ? proofOf(r.id) : { lastAt: null, savedAt: null };
    // …and an open connection proves itself (the project page says "open now"). Asked only where it decides: no entry, no call for 3 days.
    const quietCall = stillCallsHere(proof.lastAt, now);
    const openNow = ownCalls && !quietCall && !bridgeOk && (await openHere()).has(r.id);
    const callsHere = stillCallsHere(proof.lastAt, now, openNow);
    const usedHere = callsHere || !!(seenAt && now - seenAt <= USED_WINDOW_MS);
    // v4.17.1 (owner A32): its entry not found here — quiet ONLY while it
    // still calls The Curator (in-use.js stillCallsHere, 3 days); after that
    // it LOST its connection: a need whose Reconnect opens its Connect flow.
    const noEntry = !bridgeOk && !entryBroken;
    // v4.18.0 (P8b): removed here and still no entry — the quiet not-connected line, never a need.
    const removedHere = noEntry && removedSet.has(r.id);
    // v4.19.1 (F36): named only in the Claude app's file, whoever calls from there: the project page's word, decided in the same order.
    const appOnly = noEntry && !removedHere && r.bridge && r.bridge.appOnly === true;
    const entryQuiet = noEntry && !removedHere && !appOnly && callsHere;
    if (!bridgeOk && !entryBroken && !ownFileHere && !usedHere && !removedHere) continue;
    // v4.18.0 (P7): Claude Code in the TERMINAL, not connected and never used on
    // this computer, is not a "when you have time" row (the never-used rule, P5):
    // people who use Claude Code in the Claude app's Code tab are not asked to set up a CLI they never run.
    if (r.id === 'claude-code' && !bridgeOk && !entryBroken && !seenAt && !callsHere && !removedHere) continue;
    if (!SLUG_RE.test(r.id || '')) continue;
    // v4.17.1 (A31, picture 09): a harness installed here that Setup cannot
    // connect by itself is LISTED (quiet, never counted), so its card can say why.
    const manual = !isAutomatic(r.id, platformNow());
    // A32 + R1: a need only where Setup can reconnect it by itself (a manual one stays a quiet line).
    const lost = noEntry && !removedHere && !appOnly && !callsHere && lostConnectionHere({ lastCallMs: seenAt, nowMs: now, automatic: !manual, ownFileHere });
    // Only the five harnesses Setup knows by name (never the custom group, review M5).
    if (!bridgeOk && !entryBroken && !usedHere && !removedHere && manual && !(ownFileHere && MANUAL_LISTED.includes(r.id))) continue;
    ids.add(r.id);
    // v4.18.0 (P7): the terminal Claude Code is named apart from the Claude app's Code tab.
    const label = labelOfHarness(r.id, r.label);
    const skills = skillsAnswerOf(r);
    const wroteAt = connectWrittenAt(r.id);
    // v4.19.0 (F17): the same proof as the project page's "can continue": a session
    // here since Setup last wrote the entry, or a save from here (unless the last
    // connect failed: then only what came after it counts).
    const { since: seenSince, seen: sessionSeen, untried } = seenSinceConnect(r.id, proof);
    // One of two still works; none is said (the Claude app's, and a folder nobody could read, are not known to be missing).
    const skillsOk = skills.status !== 'missing';
    const ready = bridgeOk && sessionSeen && skillsOk;
    if (bridgeOk) connected++;
    if (ready && !proven) proven = { id: r.id, label };
    const id = `harness:${r.id}`;
    let state; let summary;
    // Pro's facts, each once and in words: never the harness's id beside its name, never a code.
    const sessionWords = proof.savedAt !== null && proof.savedAt === proof.lastAt ? 'it saved here' : 'a session was seen here';
    const skillsWords = skills.status === 'not-checked' ? 'skills not checked here' : skills.status === 'part' || skills.status === 'missing' ? skills.word.toLowerCase() : 'skills found';
    // A harness found but never connected or used is "Not yet" (off), never
    // ◆: nothing needs you for a harness you do not use (A-rules).
    if (removedHere) { state = 'off'; summary = W('Not connected here', 'Removed from this computer in Setup'); }
    else if (appOnly) { state = 'off'; summary = W(APP_ONLY_WORD, 'Its own settings have no entry for The Curator; the entry in the Claude app’s file serves only the Claude app'); }
    else if (entryQuiet) { state = 'waiting'; summary = W(ENTRY_NOT_FOUND_WORD, openNow ? 'No settings entry found · its connection is open now' : `No settings entry found · it last called The Curator ${fmtAge(proof.lastAt, now) || 'earlier'}`); }
    else if (lost) { state = 'needs-you'; summary = W(label + ' lost its connection', `No settings entry found · no call for ${ENTRY_QUIET_DAYS} days`); }
    else if (!bridgeOk && !entryBroken) { state = 'off'; summary = W('Found on this computer · not connected', 'Its settings file has no entry for The Curator'); }
    else if (!bridgeOk) { state = 'needs-you'; summary = W('Found on this computer · its entry needs a fix', 'Its settings entry for The Curator needs a fix'); }
    else if (ready) { state = 'ready'; summary = W('Connected · settings entry', `Settings entry found · ${sessionWords} · ${skillsWords}`); }
    else if (sessionSeen) { state = 'waiting'; summary = W('Connected · ' + skills.word.toLowerCase(), `Settings entry found · ${sessionWords} · ${skillsWords}`); }
    else { state = 'waiting'; summary = W('Waiting for it to start My Curator', 'Settings entry found · no session here yet'); }
    items.push(mkItem({
      id, kind: 'harness', state, title: W(label, r.id), summary,
      route: hereFact(wroteAt ? new Date(wroteAt).toISOString() : null),
      use: proof.lastAt ? W(fmtAge(proof.lastAt, now) || 'earlier') : null,
      act: state === 'ready' || entryQuiet || removedHere || (manual && !bridgeOk && !entryBroken && !usedHere) ? null : { words: W(lost ? 'Reconnect' : 'Connect ' + label), target: tgt('connect', id, 'harness', { harness: r.id }) },
    }));
    harnessExtras(items[items.length - 1], r, { entryBroken, manual: manual && !bridgeOk, working: bridgeOk && seenSince, onProject: proof.savedAt !== null || readBy.has(r.id) });
    if (bridgeOk && untried) items[items.length - 1].tryIt = tryWords(r.id, label);
    if (bridgeOk && Array.isArray(r.bridge.strays)) items[items.length - 1].strays = r.bridge.strays.map((s) => s.text);
    // A32: the entry-not-found facts, said once here and only read by views/setup/left.js.
    if (entryQuiet) items[items.length - 1].entry = 'not-found';
    if (appOnly) items[items.length - 1].entry = 'app-only';
    if (lost) items[items.length - 1].lost = true;
    // v4.18.0 (P8b): removed here → quiet (views/setup/left.js reads `removed`); otherwise, can Setup take it out?
    if (removedHere) Object.assign(items[items.length - 1], { removed: true, failed: false, failure: undefined, skills: null });
    else items[items.length - 1].removable = !manual && (bridgeOk || entryBroken);
    const may = { hasEntry: bridgeOk || entryBroken, sessions: usage, saves, connected: claudeRows, now, assigned: assigned.has(r.id) };
    if (mayHide(r.id, may) === null && !(await openHere()).has(r.id)) {
      if (hiddenIds.includes(r.id)) { items.pop(); hidden.push({ harness: r.id, title: label }); } else items[items.length - 1].canHide = true;
    }
  }
  return { items, proven, connected, hidden };
}

/** Connect's Pro summary: each harness by its name and how it stands. */
const CONNECT_STATE = Object.freeze({ ready: 'connected', waiting: 'waiting', 'needs-you': 'needs you', off: 'not connected' });
const connectWords = (items) => items.map((i) => i.title.simple + ' ' + (CONNECT_STATE[i.state] || 'not known')).join(' · ');

const ENTRY_QUIET_DAYS = Math.round(ENTRY_QUIET_MS / 86400000);

/** The harnesses a quiet "can't be connected automatically yet" line may name (picture 09). */
const MANUAL_LISTED = Object.freeze(['claude-code', 'claude-desktop', 'codex', 'antigravity', 'opencode']);

/**
 * v4.22.0 (C1 F4): connected by Setup and not one call or save since: how to restart it and what to ask, or null. It goes by
 * itself at its first call, the proof every harness is judged by (`sessionSeen`). The words of its restart are its own row's.
 */
function tryWords(id, label) {
  const r = HARNESS_LOCATIONS[id] && HARNESS_LOCATIONS[id].restart;
  const restart = (r && str(r.words) ? r.words : `Restart ${label}.`).replace(/\.$/, '');
  return { restart, text: `${restart}. Then ask it: “list my domains”.` };
}
/**
 * Has this harness reached The Curator here? The ONE rule for the list and the item. `since`: after Setup last wrote its
 * entry; `seen`: that, or a save from here (F17); `untried`: Setup wrote it and nothing came after (a running app still holds
 * its old settings, whatever it saved before), or it was never heard from at all.
 */
function seenSinceConnect(id, proof) {
  const wroteAt = connectWrittenAt(id);
  const since = !!proof.lastAt && (wroteAt === null || proof.lastAt > wroteAt);
  const seen = since || (proof.savedAt !== null && lastConnect(id).failed !== true);
  return { since, seen, untried: wroteAt === null ? !seen : !since };
}

/** v4.17.1 (package UI): what "left" needs to know about one harness item. */
function harnessExtras(item, r, { entryBroken = false, manual = false, working = false, onProject = false } = {}) {
  let appVersion = null;
  try { appVersion = appVersionNow(); } catch { appVersion = null; }
  // v4.17.1 (picture 08): a connect the agent did not confirm, and what happened, for "Copy what happened".
  // A harness that works now (its entry read and a session seen) is never "Failed".
  const lc = working ? { failed: false } : lastConnect(r.id);
  item.failed = entryBroken || lc.failed === true;
  if (item.failed) {
    item.failure = entryBroken ? { how: 'entry', undone: false, report: '' }
      : { how: lc.how, undone: lc.undone === true, report: failureReport({ label: labelOfHarness(r.id, r.label), harness: r.id, platform: platformNow(), version: appVersion, f: lc }) };
  }
  // F24: the one answer; amber only for an agent that has read or saved a project here.
  const skills = skillsAnswerOf(r);
  item.skills = skills.status;
  item.skillsWord = skills.word;
  item.skillsMissing = skills.missing;
  item.skillsOlder = skills.older.map((x) => (typeof x === 'string' ? x : x && x.skill)).filter(Boolean);
  item.skillsNeeded = skillsNeedNow(skills, onProject);
  item.manual = manual === true;
  // v4.17.1 (picture 07b, Pro): where its settings live, which instruction file it reads.
  const files = Array.isArray(r.files) ? r.files : [];
  const own = files.filter((f) => f && f.via === 'own');
  const pick = own.find((f) => f.named) || own.find((f) => f.present) || own[0] || null;
  item.settingsFile = pick && typeof pick.display === 'string' ? pick.display : null;
  item.reads = r.id === 'claude-desktop' ? null : r.id === 'claude-code' ? 'CLAUDE.md' : 'AGENTS.md';
  return item;
}

/** Is this project's folder recorded on this computer? true/false; null unreadable. */
function folderSetOf(domain, project) {
  try { return !!getProjectRepo(domain, project); } catch { return null; }
}

// ─────────────────────────────────────────────────────────────────────────
// GET /overview (v2)
// ─────────────────────────────────────────────────────────────────────────

export async function buildOverview({ agentsOnly = false, peek = false } = {}) {
  const now = dep('now') ? dep('now') : Date.now();
  const { home } = target();
  const computer = await computerFacts();
  const domains = (await listDomains().catch(() => [])).filter((d) => SLUG_RE.test(d));
  const bk = await backupFacts();
  const listed = await listedOnce();

  // Get started
  const keys = getApiKeys();
  // M8 (owner, 2026-12-13): a key in `.env` (older installs) counts as set —
  // the app uses it (config.js getProviderKey falls back to it). Seam `envKey`.
  const envKey = dep('envKey') !== undefined ? dep('envKey') === true
    : !!(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENROUTER_API_KEY);
  const hasKey = !!(keys.geminiApiKey || keys.anthropicApiKey || keys.openrouterApiKey) || envKey;
  // Whose keys: names only, never a part of one.
  const keyNames = [['Gemini', keys.geminiApiKey], ['Anthropic', keys.anthropicApiKey], ['OpenRouter', keys.openrouterApiKey]].filter(([, k]) => !!k).map(([n]) => n);
  const keyOk = hasKey || agentsOnly;
  let folderOk = false;
  try { folderOk = existsSync(getDomainsDir()); } catch { folderOk = false; }
  const gsTodo = (keyOk ? 0 : 1) + (folderOk ? 0 : 1);
  // Said only inside the person's own folder ("~/Documents/…"): this answer never carries a whole path.
  let folderPlace = '';
  try { folderPlace = folderOk ? tildeUnder(home, getDomainsDir()) : ''; if (!folderPlace.startsWith('~')) folderPlace = ''; } catch { folderPlace = ''; }
  const sGet = mkSection('get-started', 'Get started', {
    state: gsTodo ? 'needs-you' : 'ready',
    summary: gsTodo ? W(plural(gsTodo, 'step needs you', 'steps need you')) : W('Ready', (hasKey ? 'API key set' : 'Agents only: no API key') + ' · knowledge folder chosen'),
    items: [
      mkItem({ id: 'api-key', kind: 'api-key', state: hasKey ? 'ready' : agentsOnly ? 'off' : 'needs-you', title: 'API key',
        summary: hasKey ? W('API key set', 'A key is stored on this computer') : agentsOnly ? W('Not needed for agents only', 'Agents only: no key needed') : W('Add an API key', 'No key stored'),
        route: hasKey ? hereFact() : null, act: hasKey ? null : { words: W('Add an API key…'), target: tgt('get-started', 'api-key', 'api-key', {}) } }),
      mkItem({ id: 'knowledge-folder', kind: 'knowledge-folder', state: folderOk ? 'ready' : 'needs-you', title: 'Knowledge folder',
        summary: folderOk ? W('Chosen', 'Knowledge folder chosen on this computer') : W('Choose your knowledge folder'),
        act: folderOk ? null : { words: W('Choose the folder…'), target: tgt('get-started', 'knowledge-folder', 'knowledge-folder', {}) } }),
    ],
    nowYouCan: !gsTodo ? W('Now you can add sources to your brain.', 'Add sources.') : null,
  });

  // v4.24.0: the key that worked yesterday stood only in the environment: the card that asks says so.
  Object.assign(sGet.items[0], { names: keyNames, ...(!keyOk && shellKeyWhy() ? { why: shellKeyWhy() } : {}) });
  Object.assign(sGet.items[1], { place: folderPlace });

  // Your brain: every domain on this computer.
  let pages = 0;
  let conversations = 0;   // only whether there is one: the first domain that has any ends the reading of whole chats
  const domItems = [];
  for (const d of domains) {
    let n = null;
    try { const st = await getDomainStats(d); n = Number(st && st.pageCount) || 0; pages += n; } catch { n = null; }
    if (!conversations) try { const c = await listConversations(d); conversations += Array.isArray(c) ? c.length : 0; } catch { /* unknown */ }
    domItems.push(mkItem({
      id: `domain:${d}`, kind: 'domain', state: n ? 'ready' : 'needs-you', title: d,
      summary: n === null ? W('Pages not counted') : n ? W(plural(n, 'page', 'pages'), plural(n, 'page', 'pages') + (bk.configured ? ' · backed up' : ' · not backed up')) : W('No pages yet · add a source'),
      route: bk.configured ? backupFact({ configured: true, lastBackupAt: bk.lastBackupAt }) : null,
      act: { words: W(n ? 'Open the domain' : 'Add a source…'), target: n ? tgt('your-brain', `domain:${d}`, null, {}) : tgt('your-brain', `domain:${d}`, 'first-source', { domain: d }) },
    }));
  }
  // M8 (owner, 2026-12-13): pages make a working brain — people who ask
  // through their agent harness never open an in-app conversation. Asking
  // here is offered, never a need.
  const brainReady = pages > 0;
  const askItem = domains.length && pages > 0 && !conversations
    ? [mkItem({ id: 'ask', kind: 'ask', state: 'off', title: 'Ask your brain', summary: W('Ask your brain a question', 'No conversation yet'), act: { words: W('Ask…'), target: tgt('your-brain', 'ask', null, {}) } })] : [];
  const sBrain = mkSection('your-brain', 'Your brain', {
    state: brainReady ? 'ready' : 'needs-you',
    summary: !domains.length ? W('No domain yet') : W(plural(domains.length, 'domain', 'domains'), plural(domains.length, 'domain', 'domains') + ' · ' + domains.slice(0, 6).join(', ') + (domains.length > 6 ? ', …' : '')),
    items: [...askItem, ...domItems],
    actions: [action('new-domain', 'New domain', tgt('your-brain', null, 'new-domain', {})),
      // v4.21.1 (P13): nothing here yet, and it may be on GitHub from another computer.
      ...(!domains.length && !bk.configured ? [action('from-github', 'Get it from GitHub', tgt('backup', 'backup', 'add-computer', {}))] : [])],
    nowYouCan: brainReady ? W('Now you can ask your brain and see the pages it read on the Map.', 'Ask, and open the Map.') : null,
  });

  // Team's brain: every Shared Brain this computer is in.
  let conns = [];
  try { conns = dep('sharedBrains') !== undefined ? (dep('sharedBrains') || []) : getSharedBrains(); } catch { conns = []; }
  conns = conns.filter((c) => c && SLUG_RE.test(String(c.id || '')));
  // v4.20.0 (F66): every GitHub token here, from the kept answers: this reading never asks GitHub.
  const github = await githubRowsNow(bk, listed);
  const sbItems = conns.map((c) => {
    const refused = c.token_refused === true || c.tokenRefused === true || github.some((r) => r.id === 'sb:' + c.id && r.stopped);
    const last = c.last_pull_at || c.last_push_at || null;
    return mkItem({
      id: `sharedbrain:${c.id}`, kind: 'sharedbrain', state: refused ? 'needs-you' : 'ready', title: str(c.label) || 'Shared Brain',
      summary: refused ? W('GitHub token refused · Fix in Setup') : W(c.read_only === true ? 'Reads only' : 'Member', (c.read_only === true ? 'reads only' : c.has_admin_token === true || (typeof c.admin_token === 'string' && c.admin_token) ? 'admin' : 'member') + (last ? ' · last update ' + (fmtAge(last, now) || 'earlier') : '')),
      route: last ? { route: 'curator', via: 'backup', at: last, from: null, state: 'ok', detail: {} } : null,
      act: refused ? { words: W('Replace the GitHub token…'), target: tgt('team', `sharedbrain:${c.id}`, 'sb-token', { id: c.id }) } : { words: W('Open'), target: tgt('team', `sharedbrain:${c.id}`, null, {}) },
    });
  });
  const sTeam = mkSection('team', 'Team\'s brain', {
    state: !conns.length ? 'needs-you' : sbItems.some((i) => i.state === 'needs-you') ? 'needs-you' : 'ready',
    summary: !conns.length ? W('Not a member of a Shared Brain yet') : W(plural(conns.length, 'Shared Brain', 'Shared Brains')),
    items: sbItems,
    ...(sbItems.some((i) => i.state === 'needs-you') ? { tokenRefused: true } : {}),
    actions: [action('sb-join', 'Join a team', tgt('team', null, 'sb-join', {})), action('sb-start', 'Start a Shared Brain', tgt('team', null, 'sb-start', {}))],
    nowYouCan: conns.length && !sbItems.some((i) => i.state === 'needs-you') ? W('Now you can send pages to your Shared Brain and get updates.', 'Send and get updates.') : null,
  });

  // Connect your AI agent
  const rows = machineRowsFor(home, '');
  // The projects first: their saves from this computer prove a harness's session (F17).
  const reading = needsReading(peek);
  const entries = Array.isArray(reading.projects) ? reading.projects : [];
  const projects = await projectFacts({ now, entries, machineRows: rows, listed });
  const cf = await connectFacts(rows, now, savesOf(projects), new Set(projects.flatMap((p) => p.readBy || [])), projects);
  // M8 (owner, 2026-12-13): an agent that already talks to The Curator here
  // (a session in this computer's usage log) means agents are connected —
  // "no agent connected" alone is never ◆ for someone whose agents work.
  const agentsWork = !cf.proven && (await sessionsOfThisComputer()).length > 0;
  const sConnect = mkSection('connect', 'Connect your AI agent', {
    state: cf.proven || agentsWork ? 'ready' : 'needs-you',
    summary: agentsWork ? W('Your agents already use The Curator here', 'a session in this computer’s usage log; ' + (connectWords(cf.items) || 'no settings entry read'))
      : !cf.items.length ? W('None found yet') : cf.proven ? W(fmtCount(cf.items.filter((i) => i.state === 'ready').length) + ' connected', connectWords(cf.items)) : W('Not connected yet', connectWords(cf.items)),
    items: cf.items, hidden: cf.hidden,
    // Agent harnesses the person named here themself; Setup only takes one off the list (PUT /api/setup/tools).
    own: getSetupCustomTools(),
    // v4.21.0 (WP5): the agents' row "Phone & web" (views/setup/left.js phoneLine). Files only.
    phone: await phoneFacts(),
    actions: [action('connect', 'Connect an agent harness', tgt('connect', null, 'connect', {}))],
    nowYouCan: cf.proven ? W(`Now you can ask ${cf.proven.label} what your brain knows.`, `${cf.proven.id} reads your brain.`) : null,
  });

  // Agents' brain: projects on this computer (ONE rule with Home / sidebar / page).
  const activeHarnesses = activeHarnessesOf(cf.items);
  if (activeHarnesses.length) {
    let ambig = null;
    try { ambig = await workingState.ambiguousProjectNames(); } catch { ambig = null; }
    for (const p of projects) {
      if (p.knowledgeOnly || p.folderSet !== true) continue;
      const repo = getProjectRepo(p.domain, p.project);
      if (!repo) continue;
      const away = (await notUsedIn(p.domain, p.project)).hidden;
      const here = activeHarnesses.filter((h) => !away.has(h));
      const miss = missingInstructionsFor(repo, { domain: p.domain, project: p.project, domainNeeded: !!ambig && ((ambig.get(p.project) || []).length > 1), harnessesHere: here });
      if (miss.length) p.instructionsMissing = miss;
    }
  }
  const snoozed = await snoozeEntries(now);
  const sAgents = agentsSection(projects, { now, hereName: computer.name, snoozed, computing: reading.computing === true, first: reading.first === true });

  // Backup (A3)
  const sBackup = mkSection('backup', 'Backup', {
    ...(bk.configured && bk.tokenRefused ? { tokenRefused: true } : {}),
    state: !bk.configured ? 'off' : bk.tokenRefused ? 'needs-you' : bk.lastBackupAt ? 'ready' : 'needs-you',
    summary: !bk.configured ? W('Not connected') : bk.tokenRefused ? W('GitHub token refused · Fix in Setup')
      : bk.lastBackupAt ? W('Backed up · ' + (bk.count >= 2 ? plural(bk.count, 'computer', 'computers') : 'this computer'), (bk.repoUrl || 'Backup') + ' · ' + plural(Math.max(bk.count, 1), 'computer', 'computers')) : W('Not backed up yet'),
    items: [mkItem({
      id: 'backup', kind: 'backup', state: !bk.configured ? 'off' : bk.tokenRefused || !bk.lastBackupAt ? 'needs-you' : 'ready', title: 'Backup',
      summary: !bk.configured ? W('Not connected', 'Backup is not connected on this computer')
        : bk.lastBackupAt ? W('Last backup ' + (fmtAge(bk.lastBackupAt, now) || 'earlier'), 'Last backup ' + (fmtAge(bk.lastBackupAt, now) || 'earlier') + (bk.autoBackup ? ' · automatic' : ' · by hand')) : W('Not backed up yet'),
      route: bk.configured ? backupFact({ configured: true, lastBackupAt: bk.lastBackupAt }) : null,
      act: !bk.configured ? { words: W('Connect Backup…'), target: tgt('backup', 'backup', 'backup-connect', {}) }
        : bk.tokenRefused ? { words: W('Replace the GitHub token…'), target: tgt('backup', 'backup', 'backup-token', {}) }
          : { words: W('Add this computer'), target: tgt('backup', 'backup', 'add-computer', {}) },
    })],
  });

  // The computers' drawing (v4.22.0): what Backup knows, with this reading; nothing more is asked for it.
  sBackup.items[0].facts = { repo: repoName(bk.repoUrl), lastBackupAt: bk.lastBackupAt || null, auto: bk.autoBackup === true, ...(bk.overdue ? { overdue: true } : {}), computers: computersFact(bk) };

  // Messaging (optional): never counted.
  const al = await agentLinkSeen(rows);
  const sMsg = mkSection('messaging', 'Messaging', {
    state: al === true ? 'ready' : 'off',
    summary: W(al === true ? 'Messages (AgentLink) connected' : 'Not set up'),
    items: [mkItem({ id: 'messages', kind: 'messages', state: al === true ? 'ready' : 'off', title: 'Messages',
      summary: al === true ? W('Messages (AgentLink) are connected', 'agentlink entry found') : al === false ? W('Not set up', 'agentlink entry not found') : W('Not checked', 'No agent harness file could be read') })],
    nowYouCan: al === true ? W('Now your agents can message each other\'s agents.', 'AgentLink entry present.') : null,
  });
  // v4.18.0 (CONTRACT-v4180 §6): one item per ELIGIBLE project (2 or more
  // agents), off or ready. Optional: never counted, never a Home row.
  const orchRows = await orchestrationRows(listed);
  sTeam.teams = teamsOf(orchRows);
  if (sTeam.teams.length && sTeam.state === 'needs-you' && !sTeam.tokenRefused) sTeam.state = 'ready';
  const orchItems = await orchestrateItems(orchRows);
  const orchOn = orchItems.filter((i) => i.state === 'ready').length;
  const sOrch = mkSection('orchestrate', 'Orchestrate', {
    state: orchOn ? 'ready' : 'off',
    summary: !orchItems.length ? W('No project has two agents yet', 'no project with 2 or more agents')
      : orchOn ? W(plural(orchOn, 'project orchestrated', 'projects orchestrated')) : W('Not turned on', plural(orchItems.length, 'project could be orchestrated', 'projects could be orchestrated')),
    items: orchItems,
  });

  // GitHub access is always a branch (owner, 2026-12-18): a person with no token yet adds the first one here, and
  // nothing else in the app has a token field. Never counted (placeSections); a token that needs something is (left.js).
  const sGithub = [mkSection('github', 'GitHub access', { state: github.length ? 'ready' : 'off',
    summary: github.length ? W(plural(github.filter((r) => r.saved).length, 'token', 'tokens')) : W('No GitHub token yet'), rows: github })];

  const sections = placeSections([sGet, sBrain, sTeam, sConnect, sAgents, sBackup, ...sGithub, sMsg, sOrch], { backupCount: bk.count });
  const head = overviewCounts(sections);
  // B amendment (§3.1): `shown` is a v4.16 compatibility field (= place is
  // "main"), kept for one release so v4.16 readers keep one count; v2
  // readers use `place`.
  for (const s of sections) s.shown = s.place === 'main';
  return {
    ok: true, v: OVERVIEW_VERSION, computer,
    // Where each agent harness lives here (its sign, v4.24.0): folder lookups only.
    places: placesHere({ home, deps: { appsDirs: testAppsDirs(home) || undefined } }),
    counted: head.counted, ready: head.ready, next: head.next,
    agentsOnly, keptAt: null, stale: false, sections,
  };
}

/** Every project that is orchestrated, shared, or could be: ONE reading for the two lists below. [] when it fails. */
async function orchestrationRows(listed = null) {
  try { return await (await import('../brain/orchestration-view.js')).orchestrationOverview({ withBoards: false, listed }); } catch { return []; }
}
/**
 * v4.22.0 (B2 F9): the Team projects of this computer and who else is in each: [{ domain, project, people }].
 * A person GitHub has not confirmed is not named (O1). Pure.
 */
export function teamsOf(rows) {
  return (rows || []).filter((r) => r && r.team).map((r) => ({ domain: r.domain, project: r.project,
    people: (r.team.people || []).filter((p) => p && !p.here && (p.state === 'joined' || p.state === 'newer') && p.verified === true && p.shown).map((p) => p.shown) }));
}

/**
 * v4.18.0 — the Orchestrate section's items: one per project with 2 or more
 * agents, `orchestrate:<domain>/<project>`, state off|ready. Read-only; a
 * failure lists none (never a guess). Summary: "4 agents use this project"
 * (off) or "Claude Code plans · 3 agents build" (on).
 */
export async function orchestrateItems(all = null) {
  // v4.26.0: started on two computers with two lists. Nothing is in force there, so he has to find it here, whoever saved so far.
  const clash = (r) => !r.on && !!r.orch && r.orch.error === 'start-conflict';
  const rows = (all || await orchestrationRows()).filter((r) => r.on || r.eligible || clash(r));
  if (!rows.length) return [];
  let view;
  try { view = await import('../brain/orchestration-view.js'); } catch { return []; }
  const out = [];
  for (const r of rows) {
    const id = `orchestrate:${r.domain}/${r.project}`;
    let summary;
    let names = new Map();
    try { names = await view.namesFor(r.agents); } catch { /* keep */ }
    // v4.24.0: one row per real agent and computer; a project whose many save names are one agent has nothing to orchestrate.
    const away = (await notUsedIn(r.domain, r.project)).hidden;
    const rows = agentRows(r.agents.map((a) => ({ ...a, ...(names.get(a.agent) || {}) })), r.on ? r.orch : null).filter((a) => !isNotUsed(away, a));
    if (!r.on && !clash(r) && !canOrchestrate(rows)) continue;
    const workers = rows.filter((a) => a.role === 'worker').length;
    if (r.on) {
      let lead = 'The orchestrator';
      { const n = names.get(r.orch.orchestrator); if (n) lead = n.harnessLabel; }
      summary = W(`${lead} plans · ${plural(workers, 'agent builds', 'agents build')}`, `orchestrator ${r.orch.orchestrator} · ${workers} worker(s) · version ${r.orch.version}`);
    } else if (clash(r)) {
      summary = W(r.orch.notice);
    } else {
      // v4.19.0 (F17): an agent is a harness ON a computer, so the agents of every computer are
      // counted here, beside a page that counts the harnesses on THIS one — the words say so.
      const pcs = new Set(rows.filter(onComputer).map((a) => a.computer || a.machine)).size;
      summary = W(`${plural(rows.length, 'agent uses', 'agents use')} this project` + (pcs > 1 ? `, on ${fmtCount(pcs)} computers` : ''));
    }
    out.push(mkItem({
      id, kind: 'orchestrate', state: r.on ? 'ready' : 'off', title: W(r.project, r.project + ' · ' + r.domain), summary,
      act: { words: W(r.on ? 'Change…' : 'Orchestrate this project…'), target: tgt('orchestrate', id, 'orchestrate', { domain: r.domain, project: r.project }) },
    }));
  }
  return out;
}

// v4.17.1 (E5, package CPU): SINGLE FLIGHT — requests that arrive while an
// overview is being built share that build (the shell, Home and the panel all
// read it at page load). Never a kept answer: a request that arrives after a
// build finished gets a new one (its parts keep their own correct caches).
const _overviewFlying = new Map();
function overviewSingleFlight(agentsOnly) {
  const k = agentsOnly ? 'a' : 'all';
  if (_overviewFlying.has(k)) return _overviewFlying.get(k).then((v) => structuredClone(v));
  const p = buildOverview({ agentsOnly }).finally(() => { _overviewFlying.delete(k); });
  _overviewFlying.set(k, p);
  return p;
}

router.get('/overview', sameSiteOnly, async (req, res) => {
  // v4.17.0: `project` is REMOVED (Setup is about this computer, never "the
  // project on screen") — refused, so an old caller learns it at once.
  const extra = Object.keys(req.query).filter((k) => k !== 'agentsOnly');
  if (extra.length) return badRequest(res, { error: extra.includes('project') ? 'project is no longer accepted: Setup reports on every project on this computer.' : `Unexpected field: ${extra[0]}.` });
  const agentsOnly = req.query.agentsOnly === '1' || req.query.agentsOnly === 'true';
  try {
    res.json(await overviewSingleFlight(agentsOnly));
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// POST /hide (F35): "I don't use this one" for one agent harness, this computer
// ─────────────────────────────────────────────────────────────────────────

export const HIDE_WORDS = Object.freeze({
  connected: W('It is connected on this computer. Remove it from The Curator first.', 'it has a settings entry here (hide_connected)'),
  open: W('It is using The Curator right now, so it stays in the list.', 'its connection is open (hide_open)'),
  assigned: W('It has a task on one of your projects, so it stays in the list.', 'the plan names it (hide_assigned)'),
  used: W('It used The Curator here in the last 14 days, so it stays in the list.', 'a credited call or save (hide_used)'),
});

router.post('/hide', gate, async (req, res) => {
  const b = req.body;
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => k !== 'harness' && k !== 'hidden') || typeof b.hidden !== 'boolean' || !SLUG_RE.test(String(b.harness || ''))) {
    return badRequest(res, { error: 'Send {harness, hidden}.' });
  }
  try {
    if (b.hidden) {
      const { home } = target();
      const rows = machineRowsFor(home, '');
      if (!rows.some((r) => r && r.id === b.harness)) return badRequest(res, { error: 'That agent harness is not known here.' });
      const why = await hideRefusal(b.harness, rows, Date.now());
      if (why) return res.status(409).json({ ok: false, reason: 'hide_' + why, words: HIDE_WORDS[why] });
    }
    setHarnessHidden(b.harness, b.hidden);
    res.json({ ok: true, harness: b.harness, hidden: b.hidden });
  } catch (e) {
    if (e && e.code === 'config_unreadable') return res.status(409).json({ ok: false, reason: 'config_unreadable', words: W('Your settings file could not be read, so nothing was saved.', e.message) });
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /item?id= (§3.4)
// ─────────────────────────────────────────────────────────────────────────

const FIXED_ITEMS = new Set(['backup', 'api-key', 'knowledge-folder', 'first-source', 'ask', 'messages', 'coming']);

/** Parse an item id by the §3.1 grammar → {kind, …} or null. Pure. */
export function parseItemId(id) {
  if (typeof id !== 'string' || !id || id.length > 220) return null;
  if (FIXED_ITEMS.has(id)) return { kind: id === 'messages' ? 'messages' : id };
  let m = /^domain:([^/:]+)$/.exec(id);
  if (m) return SLUG_RE.test(m[1]) ? { kind: 'domain', slug: m[1] } : null;
  m = /^sharedbrain:([^/:]+)$/.exec(id);
  if (m) return SLUG_RE.test(m[1]) ? { kind: 'sharedbrain', connectionId: m[1] } : null;
  m = /^project:([^/:]+)\/([^/:]+)$/.exec(id);
  if (m) return SLUG_RE.test(m[1]) && SLUG_RE.test(m[2]) ? { kind: 'project', domain: m[1], project: m[2] } : null;
  m = /^harness:(custom:)?([^/:]+)$/.exec(id);
  if (m) return SLUG_RE.test(m[2]) ? { kind: 'harness', harnessId: m[2], custom: !!m[1] } : null;
  // v4.18.0 — Setup › Orchestrate's items.
  m = /^orchestrate:([^/:]+)\/([^/:]+)$/.exec(id);
  if (m) return SLUG_RE.test(m[1]) && SLUG_RE.test(m[2]) ? { kind: 'orchestrate', domain: m[1], project: m[2] } : null;
  return null;
}

/** An age that stands alone under its row's title ("Last backup" · "2 hr ago"): said once, shared/format.js's words. */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sentenceAge = (t, now = Date.now()) => { const a = fmtAge(t, now) || 'earlier'; return a.charAt(0).toUpperCase() + a.slice(1); };

/** One DetailRow (§3.4). */
export function mkRow({ id, state, words, sub, route = null, act = null, facts, never_pro }) {
  return { id, state, words, ...(sub ? { sub } : {}), route, act, ...(facts ? { facts } : {}), ...(never_pro ? { never_pro: true } : {}) };
}

const gone = (res, words) => res.json({ ok: false, reason: 'item_gone', words });
const ITEM_GONE = Object.freeze({
  project: W('That project is no longer listed.', 'No such project on this computer (item_gone).'),
  domain: W('That domain is no longer on this computer.', 'No such domain (item_gone).'),
  sharedbrain: W('That Shared Brain is no longer connected here.', 'No such connection (item_gone).'),
  harness: W('That agent harness is no longer on this computer.', 'No such harness here (item_gone).'),
  other: W('That item is no longer listed.', 'No such item (item_gone).'),
});

async function projectItem(p, now) {
  const rows = await listProjectsRows();
  const row = rows.find((r) => r.domain === p.domain && r.project === p.project);
  if (!row) return null;
  const computer = await computerFacts();
  const reading = needsReading();
  const entries = Array.isArray(reading.projects) ? reading.projects : [];
  const facts = await projectFacts({ now, entries: entries.filter((e) => e && e.domain === p.domain && (e.slug === p.project || e.project === p.project)) });
  const f = facts.find((x) => x.domain === p.domain && x.project === p.project);
  const id = `project:${p.domain}/${p.project}`;
  const repo = getProjectRepo(p.domain, p.project);
  const out = [];
  // folder (this computer only)
  if (!f.knowledgeOnly) {
    out.push(mkRow({
      id: 'folder', state: repo ? 'ready' : f.inUse ? 'needs-you' : 'off',
      words: repo ? W('Project folder set', 'Folder recorded on this computer') : f.inUse ? W('Choose the project’s folder', 'No folder recorded on this computer') : W('Set up later · the project’s folder', 'No folder recorded on this computer; this project is not in use here'),
      sub: repo ? null : W('An agent harness here uses this project when it reads its instruction file there.'),
      route: hereFact(),
      act: repo ? null : { words: W('Set the folder…'), target: tgt('agents-brain', id, 'folder', { domain: p.domain, project: p.project }) },
      facts: { knowledgeOnly: false, inUse: f.inUse === true, ...(repo ? { display: setupDisplay(target().home, repo, target().platform) } : {}) },
    }));
  }
  const { home } = target();
  const cf = await connectFacts(machineRowsFor(home, repo || ''), now, savesOf(facts), new Set(), facts);
  const away = (await notUsedIn(p.domain, p.project)).hidden;
  // instruction files (route = git with WHEN)
  if (repo) {
    let domainNeeded = false;
    try { domainNeeded = ((await workingState.ambiguousProjectNames()).get(p.project) || []).length > 1; } catch { domainNeeded = false; }
    const activeHarnesses = activeHarnessesOf(cf.items).filter((h) => !away.has(h));
    const missing = missingInstructionsFor(repo, { domain: p.domain, project: p.project, domainNeeded, harnessesHere: activeHarnesses });
    // F19: the same verdict as the sidebar's: the section can stop an agent AND the project's own check counts it.
    const counted = countedNeedsOf(f.entry, { inUse: f.inUse !== false, knowledgeOnly: f.knowledgeOnly });
    const gf = dep('gitFacts') ? await dep('gitFacts')(repo, ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) : await realGitFacts(repo, ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);
    for (const name of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) {
      const ff = gf && gf.ok && gf.files ? gf.files[name] : null;
      const present = ff ? ff.present : (() => { try { return statSync(path.join(repo, name)).isFile(); } catch { return false; } })();
      if (!present) {
        if (missing.some((m) => m.file === name && m.absent)) {
          out.push(mkRow({
            id: `file:${name}`, state: 'needs-you',
            words: W('Missing'),
            route: null,
            act: { words: W('Update…'), target: tgt('agents-brain', id, 'instructions', { domain: p.domain, project: p.project }) },
          }));
        }
        continue;
      }
      let block = 'none';
      let linkTo = null;
      let importedName = null;
      let stops = null;
      let oldName = '';
      try {
        // v4.18.0 (P9): the ONE classifier's word (classifySection, through
        // analyseInstructionText): current · older (an earlier section the app
        // wrote) · own (the person's: nothing to do) · problem.
        const ins = inspectInstructionFile(path.join(repo, name), { domain: p.domain, project: p.project, template: TEMPLATE, domainNeeded, followImports: name === 'CLAUDE.md' });
        importedName = ins.importedName || null;
        stops = counted === null || counted.some((n) => n.cls === 'instructions-old') ? oldSectionStops(ins, importedName || name) : null;
        // The imported file may itself be a link: that says nothing about CLAUDE.md, whose row this is.
        linkTo = importedName ? null : ins.linkTo || null;
        block = !ins.hasBlock ? 'none' : ins.current ? 'current' : ins.updateReady ? 'older' : ins.blockState === 'custom' ? 'own' : 'problem';
        // v4.21.0 (F4, F7): a section naming this project's own earlier name is an update (agents still find it);
        // one naming a project gone from this computer is said as gone. The project page says the same (setup-check.js).
        if (block === 'problem' && ins.wrongProject && ins.namesProject) {
          const st = nameStanding(p.domain, p.project, ins.namesProject);
          if (st === 'former') { block = 'old-name'; oldName = String(ins.namesProject).split('/').pop(); } else if (st === 'gone') { block = 'gone'; oldName = String(ins.namesProject); }
        }
      } catch { block = 'unreadable'; }
      // A link to another instruction file in this folder is ONE file: said on its target's row.
      if (linkTo) continue;
      // AGENTS.md has its own row below, which says the need. Anything else imported (GEMINI.md is read-only
      // there, a link has no row) keeps this row, which then names the file: a real need is never dropped.
      if (importedName === 'AGENTS.md' && block !== 'current' && block !== 'own' && !instructionLinkTo(path.join(repo, importedName))) continue;
      const inImport = importedName && block !== 'current' && block !== 'own' ? ` (in ${importedName})` : '';
      const routeName = importedName || name;
      const routeGf = importedName && !(gf && gf.ok && gf.files && gf.files[importedName])
        ? (dep('gitFacts') ? await dep('gitFacts')(repo, [importedName]) : await realGitFacts(repo, [importedName])) : gf;
      const links = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'].filter((n) => n !== name && (() => { try { return instructionLinkTo(path.join(repo, n)) === name; } catch { return false; } })());
      const alsoAs = links.length ? ` (${links.join(', ')} ${links.length > 1 ? 'link' : 'links'} to it)` : '';
      if (name === 'GEMINI.md') {
        if (block === 'none' || block === 'unreadable') continue;
        out.push(mkRow({ id: 'file:GEMINI.md', state: 'info', words: W('Has a Curator section', 'Has ' + (block === 'current' ? 'the current' : 'an earlier') + ' Curator section (read-only)'),
          sub: W('The Curator never edits this file. An old section can stop Antigravity answering.', 'Remove the section by hand'), route: fileRouteFact(gf, name) }));
        continue;
      }
      // The row's title IS the file's name: the words never say it again.
      const say = (words) => W(words + inImport + alsoAs);
      out.push(mkRow({
        // A13: a current block is Done; an older one is a quiet "Update available" (never ◆);
        // the person's own section is nothing to do (no chip, no press: P9).
        id: `file:${name}`, state: block === 'current' ? 'ready' : (block === 'older' && !stops) || block === 'old-name' ? 'update' : block === 'own' ? 'info' : 'needs-you',
        words: block === 'current' ? say('Curator section up to date')
          : block === 'old-name' ? say('Its Curator section still says the old name (' + oldName + ') · agents still find it')
          : block === 'gone' ? say('Its Curator section names a project that is gone (' + oldName + ')')
          : stops ? say(stops === 'domain' ? 'An earlier Curator section · it names no domain, so an agent’s calls are refused' : 'An earlier Curator section · it can stop Antigravity answering')
          : block === 'older' ? say('An earlier Curator section · still works')
            : block === 'own' ? say('Your own working-state section · left as it is')
              : block === 'problem' ? say('Its Curator section names another project or appears twice')
                : say('No Curator section'),
        route: fileRouteFact(routeGf, routeName),
        // Setup writes only CLAUDE.md and AGENTS.md, never through a link: a section in an imported file that has no row of its own is named here, with no press that leads nowhere.
        ...(inImport ? { sub: W('The Curator never edits this file', 'Change the section by hand') } : {}),
        act: block === 'current' || block === 'own' || importedName ? null : { words: W(block === 'older' || block === 'old-name' || block === 'gone' ? 'Update…' : block === 'problem' ? 'Open…' : 'Add the section…'), target: tgt('agents-brain', id, 'instructions', { domain: p.domain, project: p.project }) },
      }));
    }
  }
  // agent harnesses on this computer
  for (const h of cf.items) {
    if (away.has(String(h.id).replace(/^harness:/, ''))) continue;
    out.push(mkRow({ id: h.id, state: h.state, words: W(h.title.simple + ' · ' + h.summary.simple, h.summary.pro), route: h.route, act: h.act }));
  }
  // first handoff (route The Curator)
  const lastSave = f.pairs.map((x) => x && (x.writtenAt || x.lastWriteAt)).filter((v) => Number.isFinite(Date.parse(v))).sort().pop() || f.lastWriteAt || null;
  out.push(mkRow({
    // v4.19.0 (F14): reading is enough; a save comes when there is something to hand over.
    id: 'first-handoff', state: f.savedAnywhere || f.readHereAt ? 'ready' : 'waiting',
    words: f.savedAnywhere ? W('First handoff saved') : f.readHereAt ? W(cap(READY_WORDS.readAgo(fmtAge(f.readHereAt, now)))) : W('Waiting for its first handoff'),
    route: f.savedAnywhere ? localFact(lastSave) : null,
    act: f.savedAnywhere || f.readHereAt ? null : { words: W('Copy the start prompt'), target: tgt('agents-brain', id, null, { domain: p.domain, project: p.project }), copy: 'start-prompt' },
  }));
  // brief (info only, never a need)
  let brief = false;
  try { const b = await workingState.readProjectBrief(p.domain, p.project); brief = !!(b && b.ok && b.present && String(b.text || '').trim()); } catch { brief = false; }
  out.push(mkRow({ id: 'brief', state: 'info', words: brief ? W('A brief is saved', 'brief present') : W('No brief yet (optional)', 'no brief') }));
  const mark = sAgentsMark(f, now, computer.name, await snoozeEntries(now));
  return {
    ok: true, id, kind: 'project', title: W(p.project, p.project + ' · ' + p.domain), mark,
    rows: out, actions: [{ id: 'open-page', words: W('Open the page'), href: `#/agents/${p.domain}/${p.project}` }],
    checkedAt: f.entry ? f.entry.checkedAt || null : null,
  };
}

function sAgentsMark(f, now, hereName, snoozed) {
  const e = f.entry;
  return projectMark({ domain: f.domain, project: f.project, needs: e && Array.isArray(e.needs) ? e.needs : null, checkedAt: e ? e.checkedAt : null, inUse: f.savedAnywhere === false ? true : f.inUse === true, savedAnywhere: f.savedAnywhere !== false, knowledgeOnly: f.knowledgeOnly, readHereAt: f.readHereAt }, { snoozed, now, hereName });
}

/**
 * v4.18.0 (P15): the Claude app's skills row in its Setup item — the SAME
 * server fact and words as the project page (setup-check.js
 * claudeAppSkillsState over its local copy of your Claude account's skills):
 * "Up to date" · "Update available · still works" + the re-upload hint ·
 * "Changed" · "can't check here". Never a need; never a folder path.
 */
export function claudeAppSkillsRow(r) {
  const sk = (r && r.skills) || {};
  const per = (sk.accountCopy && Array.isArray(sk.accountCopy.skills) ? sk.accountCopy.skills : []).map((x) => x.skill + ': ' + x.status + (x.to ? ' (' + (x.from === x.to ? x.to : x.from + '–' + x.to) + ')' : '')).join(' · ');
  // v4.19.0: the versions, said as on the project page ("v4.17.1 in your account · v4.18.0 available", v4.21.0).
  const vers = sk.have ? sk.have + ' in your account' + (sk.here ? ' · ' + sk.here + ' available' : '') : '';
  if (sk.source !== 'claude-account') {
    return mkRow({ id: 'skills', state: 'unknown', words: W(CLAUDE_APP_NO_COPY_WORD, sk.unverified ? 'in your Claude account; its place on this system is unverified' : 'in your Claude account'), sub: W(CLAUDE_APP_NO_COPY_SHORT, CLAUDE_APP_NO_COPY_WORDS), route: hereFact() });
  }
  const ans = skillsAnswerOf({ id: 'claude-desktop', skills: sk });
  // One of the two in the account (F24): the same words as everywhere, and the same way forward, an upload.
  if (ans.status === 'part') {
    return mkRow({ id: 'skills', state: 'update', words: W(ans.word, ans.word + ' · missing: ' + ans.missing.join(', ')), sub: W(CLAUDE_APP_REUPLOAD_HINT), route: hereFact() });
  }
  if (sk.state === STATES.OPTIONAL) {
    return mkRow({ id: 'skills', state: 'update', words: W(CLAUDE_APP_SKILLS_WORDS.older, CLAUDE_APP_SKILLS_WORDS.older + ' · ' + (vers || per)), sub: W(CLAUDE_APP_REUPLOAD_HINT), route: hereFact() });
  }
  const changed = sk.word === CLAUDE_APP_SKILLS_WORDS.changed;
  return mkRow({ id: 'skills', state: 'ready', words: W((changed ? CLAUDE_APP_SKILLS_WORDS.changed : CLAUDE_APP_SKILLS_WORDS.current), (changed ? CLAUDE_APP_SKILLS_WORDS.changed + ' (changed, or newer than this app — left as it is)' : CLAUDE_APP_SKILLS_WORDS.current) + (per ? ' · ' + per : '')), route: hereFact() });
}

export async function harnessItem(p, now) {
  const { home } = target();
  const rows = machineRowsFor(home, '');
  const r = rows.find((x) => x && x.id === p.harnessId);
  const stamps = dep('usage') || await sessionStampsById();
  // v4.19.0 (F17): the same proof as the lists — a save from this computer is a call.
  const projects = await projectFacts({ now, entries: [], machineRows: rows });
  const proof = proofReader(rows, { stamps, sessions: await sessionsOfThisComputer(), saves: savesOf(projects) })(p.harnessId);
  const lastCall = proof.lastAt;
  const skills = skillsAnswerOf(r || { id: p.harnessId });
  const short = skills.status === 'part' || skills.status === 'missing';
  if (!r && !lastCall) return null;
  const bridgeOk = !!(r && r.bridge && r.bridge.state === STATES.OK);
  const label = labelOfHarness(p.harnessId, r && r.label);
  const termAppOnly = p.harnessId === 'claude-code' && !bridgeOk && !!(r && r.bridge && r.bridge.appOnly === true);
  const id = `harness:${p.custom ? 'custom:' : ''}${p.harnessId}`;
  const wroteAt = connectWrittenAt(p.harnessId);
  let runs = [];
  try {
    const all = readRuns().rows;
    const undone = new Set(all.filter((x) => x.kind === 'undo' && x.complete === true).map((x) => x.undoes));
    runs = all.filter((x) => x.kind === 'apply' && (x.items || []).some((it) => it && it.harness === p.harnessId))
      .map((x) => ({ runId: x.runId, at: x.at, undoable: !undone.has(x.runId) && now - (Date.parse(x.at) || 0) <= 30 * 24 * 3600 * 1000 }));
  } catch { runs = []; }
  const where = bridgeOk ? 'settings' : 'none';
  const rowsOut = [
    mkRow({ id: 'mcp', state: bridgeOk ? 'ready' : 'needs-you', words: bridgeOk ? W('Connected · settings entry', `The Curator’s entry is in ${label}’s settings`) : W(`${label} is not connected`, 'No entry for The Curator in its settings'),
      route: hereFact(wroteAt ? new Date(wroteAt).toISOString() : null, r && r.bridge && r.bridge.display ? r.bridge.display : null),
      act: bridgeOk ? null : { words: W('Connect ' + label), target: tgt('connect', id, 'harness', { harness: p.harnessId }) },
      // `extension` is the installer's reading (package I); null here until it is wired.
      facts: { where, settings: bridgeOk, extension: p.harnessId === 'claude-desktop' ? null : false } }),
    p.harnessId === 'claude-desktop' ? claudeAppSkillsRow(r)
      : mkRow({ id: 'skills', state: short ? (skillsNeedNow(skills, proof.savedAt !== null || projects.some((x) => (x.readBy || []).includes(p.harnessId))) ? 'needs-you' : 'update')
        : skills.status === 'older' ? 'update' : skills.status === 'not-checked' ? 'unknown' : 'ready',
      words: W(skills.word, skills.word + (skills.missing.length ? ' · missing: ' + skills.missing.join(', ') : '')),
      route: hereFact(), act: short || skills.status === 'older' ? { words: W(skills.status === 'part' ? 'Add the missing skill…' : short ? 'Add the skills…' : 'Update the skills…'), target: tgt('connect', id, 'skills', { harness: p.harnessId }) } : null }),
    // v4.21.0 (owner: "Last call 4 days ago" beside "No entry"): the Claude app's Code tab calls under the SAME
    // name as the terminal (`claude-code`). With no entry of the terminal's own, such a call is never shown as
    // the terminal's proof (no ✓): it says whose name it carried and why that does not mean the terminal.
    termAppOnly && lastCall
      ? mkRow({ id: 'last-call', state: 'off', words: W('A call named Claude Code, ' + (fmtAge(lastCall, now) || 'earlier'), 'The Claude app’s Code tab calls under the same name; the terminal has no entry of its own') })
      : bridgeOk && seenSinceConnect(p.harnessId, proof).untried
        ? mkRow({ id: 'last-call', state: 'waiting', words: W('Not tried since it was connected'), sub: W(tryWords(p.harnessId, label).text) })
        : mkRow({ id: 'last-call', state: lastCall ? 'ready' : 'off', words: lastCall ? W(sentenceAge(lastCall, now)) : W('No call from it yet') }),
    ...(bridgeOk && Array.isArray(r.bridge.strays) ? r.bridge.strays : []).map((s, i) => mkRow({ id: 'other-file-' + (i + 1), state: 'info', words: W('Another of its settings files has an old entry'), sub: W(s.text) })),
    mkRow({ id: 'last-save', state: 'off', words: W('Its saves show on each project’s page') }),
    // v4.17.0 review M4: the newest change Undo can still put back gets ONE
    // "Undo the last change…" (the undo flow: preview, then put back).
    mkRow({ id: 'runs', state: runs.length ? 'ready' : 'off', words: runs.length ? W(plural(runs.length, 'change by Setup', 'changes by Setup'), runs.map((x) => x.runId).join(', ')) : W('No change by Setup'), facts: { runs },
      act: (() => { const last = runs.filter((x) => x.undoable).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]; return last ? { words: W('Undo the last change…'), target: tgt('connect', id, 'undo', { runId: last.runId, harness: p.harnessId }) } : null; })() }),
  ];
  const actions = bridgeOk ? [] : [{ id: 'connect', words: W('Connect ' + label), href: null, target: tgt('connect', id, 'harness', { harness: p.harnessId }) }];
  return { ok: true, id, kind: 'harness', title: W(label, p.harnessId), rows: rowsOut, actions, checkedAt: new Date(now).toISOString() };
}

async function domainItem(p, now) {
  const domains = await listDomains().catch(() => []);
  if (!domains.includes(p.slug)) return null;
  let pagesN = null;
  try { const st = await getDomainStats(p.slug); pagesN = Number(st && st.pageCount) || 0; } catch { pagesN = null; }
  const bk = await backupFacts();
  const rows = await listProjectsRows();
  const projects = rows.filter((r) => r.domain === p.slug).length;
  let sources = null;
  try { const { readdirSync } = await import('node:fs'); sources = readdirSync(path.join(getDomainsDir(), p.slug, 'raw')).filter((n) => !n.startsWith('.')).length; } catch { sources = null; }
  return {
    ok: true, id: `domain:${p.slug}`, kind: 'domain', title: W(p.slug),
    rows: [
      mkRow({ id: 'pages', state: pagesN ? 'ready' : 'needs-you', words: pagesN === null ? W('Pages not counted') : W(plural(pagesN, 'page', 'pages')) }),
      mkRow({ id: 'folder', state: 'ready', words: W('In your knowledge folder', `${p.slug}/ in the knowledge folder`), route: bk.configured ? backupFact({ configured: true, lastBackupAt: bk.lastBackupAt }) : hereFact() }),
      mkRow({ id: 'backup', state: bk.configured ? 'ready' : 'off', words: bk.configured ? W(bk.lastBackupAt ? 'Backed up ' + (fmtAge(bk.lastBackupAt, now) || 'earlier') : 'Not backed up yet') : W('Not backed up · Backup is not connected'), route: bk.configured ? backupFact({ configured: true, lastBackupAt: bk.lastBackupAt }) : null }),
      mkRow({ id: 'sources', state: sources ? 'ready' : 'needs-you', words: sources === null ? W('No source added yet') : W(plural(sources, 'source', 'sources')), act: sources ? null : { words: W('Add a source…'), target: tgt('your-brain', `domain:${p.slug}`, 'first-source', { domain: p.slug }) } }),
      mkRow({ id: 'projects', state: projects ? 'ready' : 'off', words: W(projects ? plural(projects, 'project', 'projects') : 'No project in this domain') }),
    ],
    actions: [{ id: 'open-page', words: W('Open the page'), href: `#/domains/${p.slug}` }],
    checkedAt: new Date(now).toISOString(),
  };
}

async function sharedBrainItem(p) {
  let conns = [];
  try { conns = dep('sharedBrains') !== undefined ? (dep('sharedBrains') || []) : getSharedBrains(); } catch { conns = []; }
  const c = conns.find((x) => x && String(x.id) === p.connectionId);
  if (!c) return null;
  const refused = c.token_refused === true || c.tokenRefused === true || (await githubRowsNow(await backupFacts())).some((r) => r.id === 'sb:' + c.id && r.stopped);
  const last = c.last_pull_at || c.last_push_at || null;
  const id = `sharedbrain:${c.id}`;
  const shares = Array.isArray(c.local_domains) ? c.local_domains.filter((d) => SLUG_RE.test(d)) : [];
  return {
    ok: true, id, kind: 'sharedbrain', title: W(str(c.label) || 'Shared Brain'),
    rows: [
      mkRow({ id: 'members', state: 'ready', words: W(c.read_only === true ? 'You read this Shared Brain' : 'You are a member', c.has_admin_token === true ? 'admin' : c.read_only === true ? 'reads only' : 'member') }),
      mkRow({ id: 'last-update', state: last ? 'ready' : 'off', words: last ? W(sentenceAge(last)) : W('No update yet'), route: last ? { route: 'curator', via: 'backup', at: last, from: null, state: 'ok', detail: {} } : null }),
      mkRow({ id: 'token', state: refused ? 'needs-you' : 'ready', words: refused ? W('GitHub refused the saved GitHub token for this Shared Brain') : W('GitHub token saved'), act: refused ? { words: W('Replace the GitHub token…'), target: tgt('team', id, 'sb-token', { id: c.id }) } : null, never_pro: refused }),
      mkRow({ id: 'shares', state: shares.length ? 'ready' : 'off', words: shares.length ? W('Shares ' + shares.join(', ')) : W('Shares no domain') }),
      mkRow({ id: 'send-get', state: 'off', words: W('Send and get updates on Team’s brain') }),
    ],
    actions: [{ id: 'open-page', words: W('Open the page'), href: `#/team/${c.id}` }],
    checkedAt: new Date().toISOString(),
  };
}

/**
 * v4.18.0 — THE FAST LANE'S ONE SWITCH in Setup (Backup item): "Keep your
 * computers in step" · On | Off. On → a quiet "Turn off" (POST /api/sync/lane
 * {on:false}, the existing route; one press, reversible). Off → "Turn on…",
 * which opens the `lane` flow: the SAME consent card as Add this computer
 * (LANE_CARD), never a silent switch-on. No other lane control exists (G1).
 * Only with Backup connected (the route refuses on:true without it).
 */
export async function laneSwitchRow(bk, now = Date.now()) {
  if (!bk || !bk.configured) return null;
  let st = dep('laneStatus');
  if (st === undefined) {
    try { const { laneContractStatus } = await import('../brain/lane.js'); st = await laneContractStatus(); } catch { st = null; }
  }
  if (!st || typeof st.on !== 'boolean') return null;
  const on = st.on === true;
  const conn = on ? arrivals({ lane: laneInput(st, dep('laneFacts') || await laneFacts()), now }).connection : null;
  // v4.18.0 audit M4: a lane that is ON but not running says so, in both
  // layouts, with plain words and the one press that resolves it — never a
  // ✓ "within about 2 minutes" over a stopped lane, never a code in Simple.
  const trouble = conn && conn.state === 'stopped' ? laneTrouble({ ...st, state: conn.trouble }) : null;
  if (trouble) {
    return mkRow({ id: 'lane', state: 'needs-you', words: W(trouble.simple, trouble.simple + (st.detail && typeof st.detail.why === 'string' && st.detail.why && !trouble.simple.includes(st.detail.why) ? ' ' + st.detail.why : '')),
      act: { words: W(trouble.act), target: tgt('backup', 'backup', 'lane', {}) }, never_pro: true });
  }
  // v4.19.0 (F4): ✓ only when a check worked lately AND something has arrived; before that it is
  // on and waiting, in the words every other screen uses (shared/arrivals.js). Never a code.
  const times = conn && conn.state === 'ok' && st.lastSent ? ' · sent ' + (fmtAge(st.lastSent, now) || 'earlier') : '';
  return mkRow({ id: 'lane', state: !on ? 'off' : conn.state === 'ok' ? 'ready' : 'waiting',
    words: on ? W(cap(conn.words), cap(conn.words) + times) : W('Handoffs and Tasks travel with Back up now'),
    ...(on ? { sub: W('Handoffs and Tasks reach your other computers within about 2 minutes'), facts: { connection: conn.state } } : {}),
    act: on ? { words: W('Turn off'), lane: 'off' } : { words: W('Turn on…'), target: tgt('backup', 'backup', 'lane', {}) } });
}

/**
 * The stopped lane's plain sentence and its fix (audit M4). The lane flow
 * carries the press: Check and restart (an identity conflict with one writer,
 * audit M5) or Try again (every other stop: a refused token, no network, an
 * old git). Words only — the state code stays in Pro.
 */
export function laneTrouble(st) {
  const t = LANE_TROUBLE[st.state] || LANE_TROUBLE.refused;
  const why = st.detail && typeof st.detail.why === 'string' && st.state !== 'identity-conflict' && st.state !== 'git-too-old' ? st.detail.why : '';
  return { simple: why ? t.simple + ' ' + why : t.simple, act: t.act };
}

async function backupItem(now) {
  const bk = await backupFacts();
  const lane = await laneSwitchRow(bk, now);
  const computers = computersFact(bk);
  return {
    ok: true, id: 'backup', kind: 'backup', title: W('Backup'),
    rows: [
      mkRow({ id: 'repository', state: bk.configured ? 'ready' : 'off', words: bk.configured ? W('Connected to a GitHub repository', bk.repoUrl || 'GitHub repository') : W('Not connected'), act: bk.configured ? null : { words: W('Connect Backup…'), target: tgt('backup', 'backup', 'backup-connect', {}) } }),
      mkRow({ id: 'last-backup', state: !bk.configured ? 'off' : bk.lastBackupAt ? 'ready' : 'needs-you', words: bk.lastBackupAt ? W(sentenceAge(bk.lastBackupAt, now)) : W('Not backed up yet'), route: bk.configured ? backupFact({ configured: true, lastBackupAt: bk.lastBackupAt }) : null }),
      mkRow({ id: 'automatic', state: bk.autoBackup ? 'ready' : 'off', words: W(bk.autoBackup ? 'Automatic backup is on' : 'Automatic backup is off') }),
      ...(lane ? [lane] : []),
      mkRow({ id: 'computers', state: computers.length ? 'ready' : 'off', words: computers.length ? W(plural(computers.length, 'computer', 'computers') + ' seen by Backup', computers.map((c) => c.name + (c.here ? ' (this one)' : ' · as of its backup ' + (fmtAgeSkew(c.lastBackupAt, now) || 'not known'))).join(' · ')) : W('No computer has backed up yet'), facts: { computers } }),
      // F6: offered only while Backup knows one computer.
      ...(computers.length > 1 ? [] : [mkRow({ id: 'add-computer', state: 'off', words: W('Using The Curator on another computer too?'), act: { words: W('Add this computer'), target: tgt('backup', 'backup', 'add-computer', {}) } })]),
    ],
    actions: [{ id: 'open-page', words: W('Open the page'), href: '#/sync' }],
    checkedAt: new Date(now).toISOString(),
  };
}

router.get('/item', sameSiteOnly, async (req, res) => {
  const extra = Object.keys(req.query).filter((k) => k !== 'id');
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  const p = parseItemId(req.query.id);
  if (!p) return badRequest(res, { error: 'id is not an item id.' });
  const now = dep('now') ? dep('now') : Date.now();
  try {
    let out = null;
    if (p.kind === 'project') out = await projectItem(p, now);
    else if (p.kind === 'harness') out = await harnessItem(p, now);
    else if (p.kind === 'domain') out = await domainItem(p, now);
    else if (p.kind === 'sharedbrain') out = await sharedBrainItem(p);
    else if (p.kind === 'backup') out = await backupItem(now);
    else {
      // A fixed item (api-key, knowledge-folder, …): its row from the overview.
      const ov = await buildOverview({});
      for (const s of ov.sections) {
        const it = (s.items || []).find((i) => i.id === req.query.id);
        if (it) { out = { ok: true, id: it.id, kind: it.kind, title: it.title, rows: [mkRow({ id: it.id, state: it.state, words: it.summary, route: it.route, act: it.act })], actions: [], checkedAt: new Date(now).toISOString() }; break; }
      }
    }
    if (!out) return gone(res, ITEM_GONE[p.kind] || ITEM_GONE.other);
    res.json(out);
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// GET /travel?project=<domain>/<project> (§3.6)
// ─────────────────────────────────────────────────────────────────────────

/**
 * v4.18.0 — THE FAST-LANE SEAM for How it travels: the lane's contract state
 * on this computer (GET /api/sync/lane's `on`/`state`) and, per other
 * computer NAME, when its copy last arrived here by the lane. Read-only;
 * `{on: false, state: 'off', byName: {}}` when the lane is off or unreadable.
 */
export async function laneTravelSeam() {
  const off = { on: false, state: 'off', byName: {}, changeAt: {}, input: null };
  if (dep('laneTravel') !== undefined) return dep('laneTravel');
  try {
    const { laneContractStatus } = await import('../brain/lane.js');
    const st = await laneContractStatus();
    if (!st || !st.on) return { ...off, state: st && typeof st.state === 'string' ? st.state : 'off' };
    const { laneFacts, namesFor } = await import('../brain/orchestration-view.js');
    const lf = await laneFacts();
    const machines = Object.keys(lf.machines || {});
    const names = machines.length ? await namesFor(machines.map((m) => ({ agent: `lane/${m}` }))) : new Map();
    const byName = {};
    const changeAt = {};   // when that computer last SENT a change, beside when it arrived here
    for (const m of machines) {
      const n = names.get(`lane/${m}`);
      const at = lf.machines[m].receivedAt || lf.machines[m].sentAt;
      if (!n || n.here || !at) continue;
      if (!byName[n.computer] || Date.parse(at) > Date.parse(byName[n.computer])) byName[n.computer] = at;
      const sent = lf.machines[m].sentAt;
      if (sent && (!changeAt[n.computer] || Date.parse(sent) > Date.parse(changeAt[n.computer]))) changeAt[n.computer] = sent;
    }
    return { on: true, state: st.state, byName, changeAt, input: laneInput(st, lf) };
  } catch { return off; }
}

/** `lane: {on, state}`, and per other computer `via` ('lane'|'backup') and `laneAt`. Pure. */
export function withLaneTravel(payload, lane) {
  const l = lane && typeof lane === 'object' ? lane : { on: false, state: 'off', byName: {} };
  const by = l.byName && typeof l.byName === 'object' ? l.byName : {};
  return {
    ...payload,
    others: (payload.others || []).map((o) => {
      const at = l.on && typeof by[o.name] === 'string' ? by[o.name] : null;
      const change = l.on && l.changeAt && typeof l.changeAt[o.name] === 'string' ? l.changeAt[o.name] : null;
      return { ...o, via: at ? 'lane' : (o.via || 'backup'), laneAt: at, ...(change ? { changeAt: change } : {}) };
    }),
    lane: { on: l.on === true, state: typeof l.state === 'string' ? l.state : 'off', ...(l.connection ? { connection: l.connection } : {}) },
  };
}

router.get('/travel', sameSiteOnly, async (req, res) => {
  const extra = Object.keys(req.query).filter((k) => k !== 'project');
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  let proj = null;
  if (req.query.project !== undefined) {
    const m = typeof req.query.project === 'string' ? /^([^/]+)\/([^/]+)$/.exec(req.query.project) : null;
    if (!m || !SLUG_RE.test(m[1]) || !SLUG_RE.test(m[2])) return badRequest(res, { error: 'project must be domain/project.' });
    proj = { domain: m[1], project: m[2] };
  }
  const now = dep('now') ? dep('now') : Date.now();
  try {
    const computer = await computerFacts();
    const bk = await backupFacts();
    let last = null;
    if (dep('syncJob') !== undefined) last = dep('syncJob');
    else { try { const { getSyncJob } = await import('../brain/sync-job.js'); last = getSyncJob().last; } catch { last = null; } }
    let git = null;
    if (proj) {
      const repo = getProjectRepo(proj.domain, proj.project);
      if (repo) {
        const gf = dep('gitFacts') ? await dep('gitFacts')(repo, ['CLAUDE.md', 'AGENTS.md']) : await realGitFacts(repo, ['CLAUDE.md', 'AGENTS.md']);
        const order = ['behind', 'uncommitted', 'unpushed', 'untracked', 'ok', 'unknown'];
        const present = ['CLAUDE.md', 'AGENTS.md'].filter((n) => gf && gf.ok && gf.files && gf.files[n] && gf.files[n].present).map((n) => fileRouteFact(gf, n).state);
        git = { state: present.length ? order.find((x) => present.includes(x)) : 'ok' };
      }
    }
    const lane = await laneTravelSeam();
    if (lane.on && lane.input) lane.connection = arrivals({ lane: lane.input, now }).connection;
    res.json(withLaneTravel(travelPayload({ hereName: computer.name, backup: bk, moved: movedFromJob(last), git, lane: lane.connection ? { connection: lane.connection } : null, now }), lane));
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

router.get('/sent', sameSiteOnly, async (req, res) => {
  if (Object.keys(req.query).length) return badRequest(res, { error: 'This route takes no parameters.' });
  try {
    const reading = needsReading();
    const entries = Array.isArray(reading.projects) ? reading.projects : [];
    const seen = new Set();
    const candidates = [];
    for (const e of entries) {
      if (!e || !e.commit || !Array.isArray(e.commit.files) || !e.commit.files.length) continue;
      const domain = str(e.domain);
      const project = str(e.slug || e.project);
      if (!domain || !project || !SLUG_RE.test(domain) || !SLUG_RE.test(project)) continue;
      const key = `${domain}/${project}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ domain, project });
    }
    // Nobody looks any more (Setup closed, the page left): the asking stops with it.
    let gone = false;
    res.on('close', () => { gone = true; });
    const projects = await checkSentProjects(candidates, { now: dep('now') ? dep('now') : Date.now(), stop: () => gone });
    res.json({ ok: true, projects });
  } catch {
    res.json({ ok: true, projects: [] });
  }
});

export { ROUTE_REASONS };
export default router;

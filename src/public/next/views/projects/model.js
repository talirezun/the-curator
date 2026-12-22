// views/projects/model.js — WHAT the Projects page says, decided once (phase 2
// of the Simple/Pro redesign, 2026-11-27; CONTRACT-projects-v2).
//
// DOM-FREE AND PURE: an offline suite imports this file in plain Node
// (scripts/test-projects-page.js) and drives every decision with data. The
// view (views/memory.js) owns the state, the requests and the listeners; this
// module turns the data it already fetched into plain models; page.js turns
// the models into kit markup.
//
// ── ONE MODEL, TWO LAYOUTS (owner decision D1) ─────────────────────────────
// Every function here is mode-free: Simple and Pro are drawn from the SAME
// models, so a warning, a status, a count or an action can never exist in
// one mode only. Where Pro shows more it shows more COLUMNS of the same rows.
//
// ── THE STATUS VOCABULARY IS CLOSED (D9) ───────────────────────────────────
// A harness's state is one of shared/status.js's kinds. The mapping from
// views/setup-step.js's `harnessRowModel` (the v4.2.0 source of truth, kept):
//   fix        → needs-you   "Needs you"
//   not-here   → off         "Not connected"  (saved elsewhere, not set up here)
//   steps      → off when it is not connected here yet, else needs-you
//   ready      → ready       "Ready"
// A check that has not answered yet is `working`; one that failed with no
// earlier reading is `unknown`.

import { fmtAgeSkew as fmtAge, fmtCount, fmtPages, fmtSize, fmtTokens, clockAheadNote, withAge } from '../../shared/format.js';
import { SAVES_WAITING, FIX_IT_IN_HANDOFFS } from '../../shared/verbs.js';
import { HANDOFFS_WEEK, OLDER_HANDOFFS, EVERY_SAVE, OPEN_NOW, LATEST_HANDOFF, AS_OF_BACKUP, CLAUDE_APP_NO_COPY_WORDS, CLAUDE_APP_NO_COPY_WORD, CLAUDE_APP_NO_COPY_ROW, READY_WORDS, UNNAMED_COMPUTER, SKILLS_WORDS, SKILLS_PART_WORDS } from '../../shared/words.js';
import { newestArrival, asOfWords, lastChangeWords } from '../../shared/as-of.js';
import { CLAUDE_APP } from '../../shared/agent-name.js';
// v4.6.0 (P5-D12): a to-fix line says the server's Simple twin while Pro is off.
import { isPro } from '../../shared/pro.js';
import { noEntryState, HIDDEN_HERE_WORD } from '../../shared/status.js';
// v4.11 (harness setup, D1/D10): the plain "Runs in …" line.
import { runsInWords } from '../../shared/harness-pick.js';
import { fixKey } from './page.js';
import { doorFix, harnessConnectTarget, stateFix } from './doors.js';
import {
  harnessRowModel, toolGuideSteps, toolParts, physicalOf, removableOf, machineNamesOf, fixListOf,
  guideStepReason, nextGuideStep, guideTally, stepKeyOfItem, firstTaskPrompt, itemTitle, routeWords,
  otherComputersOf, hooksWord, ownSaveHereAt, itemsHere, isElsewhereItem, agentKindOf, effectiveFile, skillsFolderOf,
  repoCandidatesOf,
  connectionProvenHere, entryNotFoundReason, connectionLostHere, LOST_WORD, lostReason,
  skillsUpdateOf, skillsNewerOf, skillsUpdateAttrs, skillsUpdateLineOf, claudeAppSkillsSentence, skillsVersionWords, SKILLS_UPDATE_WORD, SKILLS_UPDATE_LINE, SKILLS_NEWER_LINE,
  firstSaveOnlyNeverUsed, notOnProject, notHereYet, quietHere, NOT_USED_HERE_WORD, projectProof, proofTimes,
} from '../setup-step.js';

// The instruction file an agent reads (moved to setup-step.js so the folder
// sheet and the card name the same file); re-exported for this module's callers.
export { effectiveFile };

const isStr = (v) => typeof v === 'string' && v.length > 0;
/** A why, as a sentence: capital first, a full stop last (an ⓘ reads as prose). */
/** A step's why CODE, in a person's words (never the code on screen). */
const WHY_CANT = Object.freeze({ 'no-folder': 'This project’s folder is not set on this computer, so its instruction file cannot be read here' });
const sentenceCase = (w) => { const t = String(w || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.') : ''; };
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : (many || one + 's'));

// ── small text helpers ────────────────────────────────────────────────────

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#039;': "'", '&nbsp;': ' ' };
/** Markup → its visible text (setup-step.js builds some lines as HTML). */
export function plainText(html) {
  return String(html == null ? '' : html)
    .replace(/<span class="visually-hidden">[\s\S]*?<\/span>/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|#039|nbsp);/g, (m) => ENT[m] || m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** "A. B. C." → ["A.", "B. C."] — the first sentence and the rest. */
export function firstSentence(text) {
  const t = String(text || '').trim();
  const m = /^(.+?[.!?])(\s+)(\S[\s\S]*)$/.exec(t);
  return m ? [m[1], m[3]] : [t, ''];
}

/**
 * A notice title of at most 12 words (the kit's rule) and the rest of the
 * sentence for its line — NOTHING is dropped: a longer first sentence is cut
 * at a clause break (" (", ";", ",", " — ") inside the first 12 words, else
 * after word 12, and what follows leads the line.
 */
export function noticeTitle(text, max = 12) {
  const [first, after] = firstSentence(text);
  const w = first.split(/\s+/).filter(Boolean);
  if (w.length <= max) return [first, after];
  const head = w.slice(0, max).join(' ');
  const cut = Math.max(head.lastIndexOf(' ('), head.lastIndexOf('; '), head.lastIndexOf(', '), head.lastIndexOf(' — '));
  const at = cut > 20 ? cut : head.length;
  const title = first.slice(0, at).replace(/[,;(—\s]+$/, '') + '.';
  const rest0 = first.slice(at).replace(/^[\s,;—]+/, '').replace(/^\((.*)\)\.?$/, '$1.');
  // The line reads as its own sentence: "not its own name…" → "Not its own name…".
  const rest = rest0 ? rest0.charAt(0).toUpperCase() + rest0.slice(1) : rest0;
  return [title, [rest, after].filter(Boolean).join(' ')];
}

/**
 * Every <button> in a piece of setup-step.js markup, as kit action specs
 * ({label, attrs}): its words and its data-* attributes, which are what the
 * view's delegated listeners (`bindSetup`) key on. Links (a skill .zip) are
 * not buttons and are left out — the harness's reader still offers them.
 */
export function buttonSpecs(html) {
  const out = [];
  const re = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const attrs = {};
    m[1].replace(/\s(data-[a-z0-9-]+)="([^"]*)"/g, (_, k, v) => { attrs[k] = plainText(v); return ''; });
    const label = plainText(m[2]);
    if (label && Object.keys(attrs).length) out.push({ label, attrs });
  }
  return out;
}

// ── the clock ─────────────────────────────────────────────────────────────

/**
 * A save row's clock in seconds, or null — the same order as memory.js's
 * `effectiveSave` (the agent's own `writtenAt` first, then the file's time).
 * The view passes `effectiveSave` itself as `secondsOf`; this default exists
 * so the suite can drive the model without the view.
 */
export function saveSeconds(row, now = Date.now()) {
  if (!row || typeof row !== 'object') return null;
  const secs = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const stamp = (s) => {
    const t = isStr(s) ? Date.parse(s) : NaN;
    return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 1000)) : null;
  };
  const w = stamp(row.writtenAt) ?? secs(row.writtenAgeSeconds);
  if (w !== null) return w;
  return stamp(row.savedAt || row.arrivedAt || row.lastWriteAt || null) ?? secs(row.ageSeconds);
}

/** The newest (scope, machine) pair in a project read's scope list, or null. */
export function newestScope(scopes, secondsOf = saveSeconds) {
  let best = null; let bestAge = null;
  for (const s of (Array.isArray(scopes) ? scopes : [])) {
    if (!s) continue;
    const age = secondsOf(s);
    if (age === null) continue;
    if (bestAge === null || age < bestAge) { best = s; bestAge = age; }
  }
  return best;
}

// ── harnesses (the Agents tab, and the header's sentence) ─────────────────

/** The harness's label, never empty. */
const labelOf = (t) => (t && (isStr(t.label) ? t.label : t.id)) || 'agent';

/**
 * ONE ROW'S MODEL for a harness: the kit chip kind, one plain meta line, one
 * action spec and the id that opens its setup steps. Built on
 * `harnessRowModel` (v4.2.0), so the count a row says is the count its
 * reader opens on (guideTally).
 */
export function harnessRow(t, data, o = {}) {
  const m = harnessRowModel(t, data);
  const { steps } = toolGuideSteps(t, data);
  const connected = !!(steps[0] && steps[0].state === 'done');
  // ONE mapping for the card, the row, Pro's table and the reader (audit M1).
  // v4.15.0 (v4.14.2 re-audit LOW 2): a harness whose only step left is the folder
  // of a project not in use here is not a need — the row asks the same function
  // the pick, the grid and the state line ask (folderOnlyOnIdleProject).
  const rawKind = agentKindOf(m.status, connected);
  const idleFolder = rawKind === 'needs-you' && folderOnlyOnIdleProject(t, data);
  // v4.18.0 (P5): a harness that has never saved this project (on any
  // computer) is not on it — off, not a need, whatever steps it has left.
  const notUsedHere = rawKind === 'needs-you' && !idleFolder && notOnProject(t, data);
  // v4.18.0 (P12): saved on another computer only, and a part is missing here — a quiet line, not a need.
  const elsewhereOnly = rawKind === 'needs-you' && !idleFolder && !notUsedHere && notHereYet(t, data);
  const kind = idleFolder || notUsedHere || elsewhereOnly ? 'off' : rawKind;
  const fixLines = Number.isInteger(m.fixLines) ? m.fixLines : 0;
  const lines = (m.lines || []).slice(fixLines).map(plainText).filter(Boolean);
  // REVIEW item 1 (v4.3.0 fix round): a row whose to-fix lines are said IN
  // FULL in the notices under the list carries a SHORT reason, never the
  // notice's sentence again — and no fix button of its own: the notice holds
  // the fix, so it appears once (the whole row still opens its steps).
  const first = itemsHere(t, data)[0] || null;
  // v4.6.0 (owner P-2): EVERY row that is not ready says WHY, first, in a
  // short phrase from the step that is next ("Has not saved from this
  // computer yet"), never only a count ("1 step left") the reader has to open
  // to understand. The guide's own "Next: …" clause is then not said twice.
  const next = nextGuideStep(steps);
  // Agents setup (2026-11-30): with the machine word and the other computer
  // ("Has not saved from this Mac yet — it last saved 2 months ago on
  // travel-air") — the same function the card and Pro's Reason column use.
  const reason = guideStepReason(next, t, { word: o.machineWord, data });
  // The row leads with the reason its reader leads with (final round 2): the
  // to-fix line of the step the reader opens on, when one names it.
  const lead = fixLines
    ? (itemsHere(t, data).find((f) => next && stepKeyOfItem(f) === next.key) || first)
    : null;
  // Agents setup: a reason that already says where and when it last saved
  // ("— it last saved 2 months ago on travel-air") is not followed by the
  // same save again; a harness saved elsewhere and not connected here
  // ('not-here') leads with its reason too (final round 2: every row that is
  // not ready says why).
  const said = / — it last saved /.test(reason);
  const rest = (l) => (said ? l.replace(/^saved [^·]*?(?: on [^·]*)?(?: · |$)/, '') : l);
  const meta = (fixLines
    ? [shortReason(lead) || (lead !== first ? reason : '') || firstSentence(plainText(m.lines[0]))[0]].concat(lines)
    : (m.status === 'steps' || m.status === 'not-here'
      ? [reason || (m.status === 'not-here' ? 'Not set up on this computer yet' : m.word)]
        .concat(lines.map((l) => rest(l.replace(/^Next: [^·]*·\s*/, ''))).filter(Boolean))
      : lines)).join(' · ');
  let action = fixLines ? null : (buttonSpecs(m.action)[0] || null);
  if (!action && !fixLines && m.status !== 'ready' && m.status !== 'start') {
    action = { label: 'Open its steps', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id } };
  }
  return {
    id: t.id,
    label: labelOf(t),
    kind,
    idleFolder,
    notUsedHere,
    elsewhereOnly,
    status: m.status,
    word: m.word,
    meta,
    action,
    connected,
    removable: removableOf(t).ok,
    targetId: 'mem-setup-tool-' + t.id,
    // C-3 (v4.12.0): the ONE in-use rule (toolInUse: false only when the
    // server says so) — the header's resumes sentence reads it like the grid.
    inUse: toolInUse(t) !== false,
  };
}

/**
 * A to-fix item's SHORT reason for its harness row (review item 1: "Its
 * instructions are out of date, so it may skip saving"). By the item's kind,
 * the server's closed set (src/brain/setup-check.js); '' for one it does not
 * know (the row then says the notice's first sentence).
 */
export function shortReason(f) {
  const k = String((f && f.kind) || '');
  if (k === 'bridge' || k === 'bridge-file') return 'Its connection to The Curator needs a fix';
  if (k === 'skills') return f && f.word === SKILLS_WORDS.part ? SKILLS_PART_WORDS.row : f && f.reason === 'missing' ? 'Its skills are not installed' : 'Its skills are out of date';
  if (k === 'block-missing') return 'Its instructions don’t mention this project yet';
  if (k === 'block-outdated') return f && f.reason === 'blocks-antigravity'
    ? 'This older section can stop Antigravity from reaching its models'
    : f && f.reason === 'domain-missing'
    ? 'Its instructions don’t name the domain, so its calls are refused'
    : 'Its instructions are out of date, so it may skip saving';
  if (k === 'block-wrong') return 'Its instructions point at another project';
  if (k === 'block-cap') return 'Its instruction file is too long to be read in full';
  if (k === 'wrong-scope') return 'It saved under another name';
  return '';
}

/**
 * THE REPOSITORY PROMPT, as a kit notice (review item 2): OPTIONAL — a
 * student's project has no code. `cands` is setup-step.js repoCandidatesOf,
 * `files` its repoCheckedFiles, `machine` "Mac" / "PC" / "computer". Null
 * when the folder is set.
 */
export function repoNotice(data, cands, files, machine) {
  if (!data || data.repo) return null;
  const word = machine || 'computer';
  const c = Array.isArray(cands) ? cands : [];
  const line = 'Then Check again can read ' + (files || 'its instruction files') + ' there. A project without code can skip this.';
  const title = 'If this project has a folder on this ' + word + ', set it.';
  if (c.length === 1) {
    return { tone: 'info', title, line: 'Found: ' + c[0].display + '. ' + line,
      actions: [{ label: 'Use this folder', attrs: { 'data-setup-act': 'use-repo', 'data-path': c[0].path }, primary: true },
        { label: 'Choose another folder', attrs: { 'data-setup-act': 'choose-repo' } }] };
  }
  if (c.length > 1) {
    return { tone: 'info', title, line: fmtCount(c.length) + ' folders look like it. ' + line,
      actions: [{ label: 'Choose a folder', attrs: { 'data-setup-act': 'choose-repo' } }] };
  }
  return { tone: 'info', title, line, actions: [{ label: 'Set the folder', attrs: { 'data-setup-act': 'choose-repo' } }] };
}

/** Every harness on the project's list, as rows. Empty array when none. */
export function harnessRows(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  return tools.map((t) => harnessRow(t, data, o));
}

/**
 * EVERY TO-FIX LINE AS A KIT NOTICE (both modes — a warning never folds).
 * Title: the line's own first sentence; line: the rest plus its detail;
 * actions: its first fix and, when it names a harness, "Open its steps".
 */
export function toFixNotices(data, pro, o = {}) {
  const tools = ((data && data.tools) || []).filter(Boolean);
  // v4.18.0 (P5/P12): no notice for a harness that is not a need here
  // (quietHere). Each notice carries `index`, its to-fix line's index
  // (needHeadline reads `fix:<i>`), so a dropped line moves no other.
  const toFix = Array.isArray(data && data.toFix)
    ? data.toFix.map((f) => {
      if (!f || !isStr(f.tool)) return f;
      const t = tools.find((x) => x.id === f.tool);
      // Another computer's line stays a neutral notice (never ◆, o.rest).
      return notOnProject(t, data) || (notHereYet(t, data) && !isElsewhereItem(f)) ? null : f;
    })
    : [];
  // v4.6.0 (P5-D12): Simple says the server's plain twin (simpleText /
  // simpleDetail, src/brain/setup-check.js item()); Pro keeps the technical
  // words. An older server sends no twin, and its own words are said.
  const simple = !(pro === undefined ? isPro() : !!pro);
  // A FIX APPEARS ONCE (owner decision, 2026-11-30; v4.3.0's rule kept):
  // where the agent's checklist card is drawn (Simple), a to-fix item that
  // belongs to one of its four lines is fixed ON THAT LINE — the notice says
  // what is wrong and points to the line, with no second copy of the button.
  // `o.lines` = the cards are drawn (default: Simple, where they are).
  const lines = o.lines === undefined ? simple : !!o.lines;
  const cards = new Map();
  const lineOf = (f, t) => {
    const key = { mcp: 'connect', skills: 'skills', block: 'instructions', save: 'save' }[stepKeyOfItem(f)];
    if (!lines || !t || !key || isElsewhereItem(f)) return null;
    if (!cards.has(t.id)) cards.set(t.id, agentChecklist(t, data, { machineWord: o.machineWord, simple: true }));
    const it = cards.get(t.id).items.find((x) => x.key === key);
    // Only a line that carries a press takes the fix; otherwise it stays here.
    return it && (it.action || (Array.isArray(it.actions) && it.actions.length)) ? it : null;
  };
  return toFix.map((f, index) => {
    if (!f) return null;
    // The server's to-fix text is PLAIN text (setup-step.js escapes it when it
    // draws it): never run it through plainText, which would eat a harness
    // label such as "<my agent>" (audit minor).
    const flat = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    let text0 = flat(simple && isStr(f.simpleText) ? f.simpleText : f.text);
    // v4.17.0 (SIMPLIFY #13): one computer, ONE name — its recorded name, never
    // the raw machine id the server's sentence may carry ("travel-macbook-7b2e20").
    if (f.kind === 'sync-incoming' && isStr(f.computerName) && text0.indexOf(f.computerName) === 0) {
      const known = computerLabel(f.machine, o.names || null, null);
      const said = known || (simple ? UNNAMED_COMPUTER : f.computerName);
      text0 = said + text0.slice(f.computerName.length);
    }
    // Fix round B (gate #2): a row's TITLE is never a file path. When the
    // technical first sentence names one (Pro), the title is the plain twin's
    // first sentence and the technical sentence leads the line (nothing hidden).
    let [title, rest] = noticeTitle(text0);
    if (hasPath(title) && isStr(f.simpleText) && !hasPath(noticeTitle(flat(f.simpleText))[0])) {
      title = noticeTitle(flat(f.simpleText))[0];
      rest = text0;
    }
    // Still a path (the twin names one too): the folder by its last name in
    // the title; Pro's line keeps the full sentence.
    if (hasPath(title)) {
      const full = title;
      title = shortenPaths(title);
      if (!simple && rest.indexOf(full) === -1) rest = [full, rest].filter(Boolean).join(' ');
    }
    const detail = flat(simple && isStr(f.simpleDetail) ? f.simpleDetail : f.detail);
    const t = isStr(f.tool) ? tools.find((x) => x && x.id === f.tool) : null;
    // `fixes[]`, or v3.78.0's singular `fix` (setup-step.js fixListOf).
    // Fix round B (gate #2): a message for the agent harness, when the server
    // offers one, is THE fix — never a shell or git command for the owner.
    const fixes0 = fixListOf(f);
    const fixes = fixes0.filter((fx) => fx && fx.kind === 'copy-message').concat(fixes0.filter((fx) => !(fx && fx.kind === 'copy-message')));
    const actions = [];
    // Fix round B (gate #4): this computer's wrong-place save → Copy the fix message.
    const wp = wrongPlaceAction(f, t);
    if (wp) actions.push(wp);
    // The fix buttons setup-step.js would draw for this line (its own words).
    for (const fx of fixes) {
      if (actions.length) break;
      const spec = fixSpec(fx, t, data && data.repo, simple);
      if (spec) actions.push(spec);
    }
    if (t) actions.push({ label: 'Open its steps', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id } });
    const on = lineOf(f, t);
    return {
      tone: 'attention',
      title: title || 'Something needs a fix',
      // v4.11.2 (gate F5): the fix message's row says where it goes, as its one line.
      line: wp && !on ? 'Paste it into ' + labelOf(t) + ' — it asks it to save under its own name.'
        : [rest, detail, on ? 'Its fix is on ' + labelOf(t) + '’s checklist, on the “' + on.title + '” line.' : ''].filter(Boolean).join(' '),
      actions: on ? [] : actions.slice(0, 2),
      tool: t ? t.id : null,
      kind: isStr(f.kind) ? f.kind : null,
      // Another computer's save under another name (v4.9.0 M4): that
      // computer's matter, never this computer's needs-you item (F6).
      elsewhere: isElsewhereItem(f),
      pointsTo: on ? { tool: t.id, line: on.key } : null,
      index,
    };
  }).filter(Boolean);
}

/**
 * EVERY FIX KIND THE SERVER SENDS (src/brain/setup-check.js `FIX.*`), plus
 * v3.78.0's names, → a kit action (audit M3). The candidate knew 'choose-repo'
 * — not a server kind — and missed change-repo, recheck, reveal,
 * download-skill and skills, so those lines lost their only fix in Simple.
 * scripts/test-projects-page.js cross-checks every `FIX.*` constructor here.
 * Returns null only for an entry that cannot be acted on (no command, no path).
 */
export const FIX_KINDS = Object.freeze(['copy-block', 'copy-marker', 'copy-command', 'copy-snippet', 'sync', 'settings',
  'change-repo', 'choose-folder', 'choose-repo', 'recheck', 'reveal', 'download-skill', 'skills', 'copy-message']);

/** A sentence that names a file path ("~/code/x", "/var/folders/…", "x/.curator-project"). */
export function hasPath(s) {
  return /(^|[\s(“"'])(~?\/|[A-Za-z]:\\)[^\s]*[\/\\]|[^\s]+\/\.[a-z][\w.-]*/.test(String(s || ''));
}
/** Every path in a sentence said by its last name ("~/code/exhibit-site" → "exhibit-site"). */
export function shortenPaths(s) {
  return String(s || '').replace(/(^|[\s(“"'])((?:~?\/|[A-Za-z]:\\)[^\s,;:)”"']*|[^\s,;:)”"'(“]+\/\.[A-Za-z][\w.-]*)/g, (m, pre, p) => {
    const parts = p.replace(/[.]+$/, '').split(/[\/\\]+/).filter(Boolean);
    const dot = p.endsWith('.') ? '.' : '';
    return pre + (parts.length ? parts[parts.length - 1] : p) + dot;
  });
}
const SKILL_HREF = /^\/api\/setup\/skills\/[a-z0-9-]+\.zip$/;
const SKILL_NAME = /^[a-z0-9-]+$/;
export function fixSpec(fx, t, repo, simple) {
  if (!fx || typeof fx !== 'object') return null;
  const tool = t ? { 'data-tool': t.id } : {};
  // v4.6.0 (P5-D12): Simple presses say the server's simpleLabel.
  const said = simple === true && isStr(fx.simpleLabel) ? fx.simpleLabel : fx.label;
  const label = (d) => (isStr(said) && !/^Open Tools on this /.test(said) ? said : d);
  switch (fx.kind) {
    // P7-14: one name everywhere, Copy the instructions.
    case 'copy-block': return { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } };
    // Fix round B (gate #2/#4): a composed message for the agent harness.
    case 'copy-message': return isStr(fx.message)
      ? { label: isStr(fx.label) ? fx.label : 'Copy a message for your agent harness', attrs: { 'data-setup-act': 'copy-message', 'data-message': fx.message } }
      : null;
    case 'copy-marker': return { label: label(simple === true ? 'Copy the project line' : 'Copy marker line'), attrs: { 'data-setup-act': 'copy-marker' } };
    case 'copy-command': return isStr(fx.command)
      ? { label: label('Copy command'), attrs: { 'data-setup-act': 'copy-command', 'data-cmd': fx.command, 'data-cwd': isStr(fx.cwdDisplay) ? fx.cwdDisplay : '' } }
      : null;
    case 'copy-snippet': {
      const id = isStr(fx.tool) ? fx.tool : (t ? t.id : null);
      return id ? { label: label(simple === true ? 'Copy the setup text' : 'Copy MCP entry'), attrs: { 'data-setup-act': 'copy-snippet', 'data-tool': id } } : null;
    }
    case 'sync': return { label: 'Back up now', attrs: { 'data-setup-act': 'sync' } };
    case 'settings': return { label: label('Open Settings › Agents'), attrs: { 'data-setup-act': 'settings' } };
    // The server's kind is change-repo (a folder is recorded, or wrong);
    // v3.78.0 said choose-folder; the candidate's own word was choose-repo.
    case 'change-repo': return { label: label('Change folder'), attrs: { 'data-setup-act': 'change-repo' } };
    case 'choose-folder':
    case 'choose-repo': return { label: label('Set the folder'), attrs: { 'data-setup-act': 'choose-repo' } };
    case 'recheck': return { label: fx.label === 'Re-check' ? 'Check again' : label('Check again'), attrs: { 'data-setup-act': 'check' } };
    case 'reveal': {
      if (isStr(fx.path)) return { label: label('Reveal ' + fx.path.split(/[\\/]/).pop()), attrs: { 'data-setup-act': 'reveal', 'data-path': fx.path } };
      const name = isStr(fx.reveal) ? fx.reveal : null;
      if (name && repo && isStr(repo.path)) {
        return { label: label('Reveal ' + name), attrs: { 'data-setup-act': 'reveal', 'data-path': repo.path.replace(/\/+$/, '') + '/' + name } };
      }
      return null;
    }
    case 'download-skill': {
      const href = isStr(fx.href) && SKILL_HREF.test(fx.href) ? fx.href
        : (isStr(fx.skill) && SKILL_NAME.test(fx.skill) ? '/api/setup/skills/' + fx.skill + '.zip' : null);
      if (!href) return null;
      const name = href.split('/').pop().replace(/\.zip$/, '');
      const word = !isStr(fx.label) || /^Download .*\.zip$/.test(fx.label) ? 'Get the new ' + name + ' skill (.zip)' : fx.label;
      return { label: word, attrs: { 'data-setup-act': 'download', 'data-href': href } };
    }
    // v3.78.0's one "skills" fix: the settings door (the downloads are in the steps).
    case 'skills': return { label: label('Open Settings › Agents'), attrs: { 'data-setup-act': 'settings', ...tool } };
    default: return null;
  }
}

/** How many harnesses want something from the owner (the header's sentence). */
export function harnessesNeedingYou(rows) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.kind !== 'ready');
}

/** The names a payload uses for THIS computer (its install names). */
export function thisComputerNames(data) {
  const names = new Set();
  for (const g of physicalOf(data)) {
    if (!g.thisComputer) continue;
    for (const i of g.installs) {
      if (isStr(i.primary)) names.add(i.primary);
      for (const a of i.aliases || []) if (isStr(a)) names.add(a);
    }
  }
  return names;
}

// ── the header ────────────────────────────────────────────────────────────

/**
 * THE ONE STATUS SENTENCE, from real state only. `machineWord` is "Mac" / "PC"
 * / "computer"; `machineName(raw)` turns a raw machine id into its display
 * name. Returns '' when nothing has been read.
 *
 * ONE MEANING OF "RESUMES" (S2, audit 2026-12-01): it is a state of an agent
 * harness on a computer where all four checks hold — or the only one left
 * can't be checked and an own-name save proves it, setup-step.js
 * provenSaveAt, owner 2026-12-02 — (agentKind's `ready`, the
 * SAME rows "Who resumes from it" and the grid's cell are drawn from). A note
 * never "resumes": it is "the newest note". So the sentence composes from
 * the harness rows:
 *   some ready here  "Claude Code and Codex resume from Claude Code’s note,
 *                     8 min ago, on this Mac. Antigravity won’t until one
 *                     step from you."
 *   none ready here  "The newest note is Claude Code’s, 1 hr ago, on this Mac.
 *                     No agent harness on this Mac is ready to resume from it
 *                     yet: 2 need a step from you."
 *   not checked yet  "The newest note is Claude Code’s, 1 hr ago, on this Mac."
 *                     (no claim about who resumes)
 */
export function statusSentence(o) {
  const opts = o || {};
  const read = opts.read;
  if (!read) return '';
  const scopes = Array.isArray(read.scopes) ? read.scopes : [];
  const newest = newestScope(scopes, opts.secondsOf || saveSeconds);
  const rows = Array.isArray(opts.harnessRows) ? opts.harnessRows : null;
  const word = opts.machineWord || 'computer';
  const parts = [];
  if (!newest) {
    // Round 3 (mockup j): the state, short; the rail says the steps.
    parts.push('No save yet.');
    return parts.join(' ');
  }
  const secs = (opts.secondsOf || saveSeconds)(newest);
  const here = opts.thisNames instanceof Set && isStr(newest.machine) ? opts.thisNames.has(newest.machine) : null;
  const n = noteWhoWhenWhere(newest, {
    seconds: secs === null ? undefined : secs,
    here: here === true,
    machineWord: word,
    where: here === true ? '' : isStr(newest.machine) ? (typeof opts.machineName === 'function' ? opts.machineName(newest.machine) : newest.machine) : '',
  });
  // Round 3: the note's own computer is said only when it is ANOTHER one.
  const tail = (n.age ? ', ' + n.age : '') + (n.where && here !== true ? ', ' + n.where : '') + '.';
  if (!rows) {
    parts.push('The newest handoff is ' + n.who + '’s' + tail);
  } else {
    // v4.12.0 (screen note C1): the SAME in-use rule as the grid (C-3) — a
    // harness the grid sets aside as "Set up later" is never named as
    // resuming here.
    const ready = rows.filter((r) => r && r.kind === 'ready' && r.inUse !== false);
    if (ready.length) {
      // Gate final #20: one harness resuming from its OWN note says so
      // ("Claude Code resumes from its own note"), never its name twice.
      const own = ready.length === 1 && ready[0].label === n.who;
      parts.push(namesList(ready.map((r) => r.label)) + ' can continue from ' + (own ? 'its' : n.who + '’s') + ' handoff' + (n.age ? ' of ' + n.age : '') + (n.where && here !== true ? ', ' + n.where : '') + '.');
      // Round 3 (mockups a, b): ONE line; who needs a step is said by the ◆ count,
      // the picks and the rows, never a second sentence here.
    } else {
      parts.push('The newest handoff is ' + n.who + '’s' + tail);
      parts.push('No agent harness on this ' + word + ' can continue from it yet.');
    }
  }
  if (opts.readonly) parts.push('This is a read-only copy of a Shared Brain.');
  return parts.join(' ');
}

/** "A", "A and B", "A, B and C". */
function namesList(names) {
  const l = names.filter(isStr);
  return l.length <= 1 ? (l[0] || '') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
}

/** The "continue" prompt the Now tab copies (one short instruction). */
export function continuePrompt(domain, project) {
  return 'Load the project context for "' + String(project || '') + '" in the "' + String(domain || '')
    + '" domain from The Curator (get_project_context), read the latest handoff, and continue where the last agent left off.';
}

// ── the Now tab ───────────────────────────────────────────────────────────

/**
 * Split a handoff document into its title and body, by the store's own
 * preamble rule (memory.js splitHandoffPreamble is passed in so the two can
 * never disagree).
 */
export function handoffParts(text, split) {
  const s = typeof split === 'function' ? split(String(text || '')) : { headline: '', body: String(text || '') };
  return { title: s.headline || '', body: s.body || '' };
}

/**
 * THE NOW TAB'S WARNINGS, as kit notice specs. Every warning today's Memory
 * step and handoff reader showed is here, in both modes (D1 never-hide).
 *
 * `f` carries facts memory.js already computes:
 *   readonly, staleWrite, lastSaveKind, lastSaveNote, sharedHandoffs:[{scope, who}],
 *   elsewhere:{machine, scope, age}|null, newer:{scope, machine, age}|null,
 *   unlisted:{count, machines, reason}|null, truncated, sanitised
 */
export function nowNotices(f) {
  const o = f || {};
  const out = [];
  if (o.readonly) {
    out.push({ tone: 'info', title: 'This is a read-only copy of a Shared Brain.',
      line: 'What you read here can have been written by someone else on your group.' });
  }
  if (o.staleWrite) {
    out.push({ tone: 'attention', title: 'An agent saved here since you opened this page.',
      line: 'What is shown may not be the latest.', actions: [{ label: 'Reload', attrs: { 'data-prj-act': 'reload' } }] });
  }
  // v4.16.1: the red "did not survive" banner ONLY for a real loss of the
  // handoff's content (saveLoss), quoting the notes that report it — never a
  // normalisation note ("noted": nothing lost), never a shortened label.
  const loss = saveLoss(o.lastSaveKind, o.lastSaveNotes, o.lastSaveNote);
  if (loss.kind === 'lost') {
    out.push({ tone: 'error', title: 'Part of the last handoff did not survive the save.',
      line: 'Content was dropped or cut short before it was written. Ask the agent to save it again.'
        + (loss.notes.length ? ' ' + loss.notes.join(' · ') : '') });
  } else if (loss.kind === 'receipt') {
    out.push({ tone: 'info', title: 'The last handoff was saved in full.',
      line: (loss.receipts === 1 ? '1 entry' : loss.receipts + ' entries') + ' in its list of foundations read '
        + (loss.receipts === 1 ? 'was' : 'were') + ' not kept, so the next agent reads '
        + (loss.receipts === 1 ? 'that foundation' : 'those foundations') + ' whole.'
        + (loss.notes.length ? ' The summary or a label was also shortened (nothing in the handoff was lost). ' + loss.notes.join(' · ') : '') });
  } else if (loss.kind === 'clipped') {
    out.push({ tone: 'info', title: 'The last handoff’s summary or a label was shortened.',
      line: 'Nothing in the handoff was lost. It clears on the next save that fits.'
        + (loss.notes.length ? ' ' + loss.notes.join(' · ') : '') });
  } else if (loss.kind === 'replaced') {
    out.push({ tone: 'info', title: 'The last save replaced a larger handoff.',
      line: 'Nothing the agent sent was lost, but the longer document it overwrote cannot be recovered.'
        + (o.lastSaveNote ? ' ' + o.lastSaveNote : '') });
  }
  for (const s of (Array.isArray(o.sharedHandoffs) ? o.sharedHandoffs : []).slice(0, 3)) {
    out.push({ tone: 'error', title: 'Two agents are writing the same handoff.',
      line: (s.who ? s.who + ' have both' : 'They have both') + ' saved into ' + s.scope
        + ', and a save overwrites. Give each agent its own handoff; Every save keeps both trails.' });
  }
  if (o.elsewhere) {
    out.push({ tone: 'attention', title: o.elsewhere.machine + ' saved after this computer.',
      line: o.elsewhere.scope + ', ' + (o.elsewhere.age || 'unknown age') + '. Back up now before you continue, or that work waits there.',
      actions: [{ label: 'Back up now', attrs: { 'data-setup-act': 'sync' } }] });
  }
  if (o.newer) {
    out.push({ tone: 'info', title: 'There is newer state in this project.',
      line: o.newer.scope + (o.newer.machine ? ' on ' + o.newer.machine : '') + ' — ' + (o.newer.age || 'unknown age') + '.' });
  }
  if (o.unlisted) {
    out.push({ tone: 'attention', title: 'Some state here is on disk but is not being read.',
      line: o.unlisted.reason || '' });
  }
  if (o.truncated) {
    out.push({ tone: 'attention', title: 'This handoff is longer than the state budget.',
      line: 'The tail is not shown. The file is complete up to that budget; nothing below it was written.' });
  }
  if (o.sanitised) {
    out.push({ tone: 'info', title: 'Protocol-shaped text in this handoff was neutralised on read.',
      line: 'The words are unchanged; only their markup is.' });
  }
  return out;
}

// The store's note fields that describe the SAVE, not the handoff's content
// (working-state.js METADATA_SAVE_NOTE_FIELDS: the headline and who wrote it),
// and the reading receipt `foundationsRead` (which documents the agent had
// read): a loss there costs the next session a re-read, never content.
const LABEL_NOTE_FIELDS = new Set(['headline', 'harness', 'model', 'scope']);
const RECEIPT_NOTE_FIELDS = new Set(['foundationsRead']);
const noteField = (n) => { const m = /^([A-Za-z][A-Za-z0-9]*):/.exec(n); return m ? m[1] : null; };

/**
 * v4.16.1 — WHAT THE LAST SAVE LOST, from the store's verdict (`lastSaveKind`,
 * classifySaveNotes) and its notes. Pure.
 *   'lost'      the handoff's CONTENT was dropped or cut short: a loss note on a
 *               body field, or on no recognised field (the store's fail-safe),
 *               or a `trimmed` verdict whose notes are not here to read
 *   'receipt'   the store said `trimmed` only because entries of the
 *               foundations-read receipt were dropped; the handoff is complete
 *   'clipped' · 'replaced' · 'noted' · 'complete' · null — the store's own word
 * → {kind, notes: the loss notes to quote, receipts: entries dropped}
 * `notes` is the persisted array; `firstNote` the older one-note string.
 */
export function saveLoss(kind, notes, firstNote) {
  const list = (Array.isArray(notes) ? notes : (isStr(firstNote) ? [firstNote] : []))
    .map((n) => String(n == null ? '' : n).trim()).filter(Boolean);
  const losses = list.filter((n) => LOSS_NOTE_RE.test(n));
  if (kind !== 'trimmed') return { kind: kind || null, notes: kind === 'clipped' ? losses : [], receipts: 0 };
  if (!losses.length) return { kind: 'lost', notes: list, receipts: 0 };
  const content = losses.filter((n) => { const f = noteField(n); return !(f && (LABEL_NOTE_FIELDS.has(f) || RECEIPT_NOTE_FIELDS.has(f))); });
  if (content.length) return { kind: 'lost', notes: content, receipts: 0 };
  const rec = losses.filter((n) => RECEIPT_NOTE_FIELDS.has(noteField(n)));
  if (!rec.length) return { kind: 'clipped', notes: losses, receipts: 0 };
  // "dropped N entry/entries" (a bad entry) or "N item(s) omitted over the
  // state size budget" (the budget trim): both count N.
  const receipts = rec.reduce((a, n) => { const m = /\bdropped (\d+)/.exec(n) || /\b(\d+) items?(?:\(s\))? omitted\b/i.exec(n); return a + (m ? Number(m[1]) : 1); }, 0);
  // A clipped label (the headline) beside the receipt trim is still said:
  // `notes` carries those label notes, never the receipt's own.
  return { kind: 'receipt', notes: losses.filter((n) => !RECEIPT_NOTE_FIELDS.has(noteField(n))), receipts };
}

/**
 * v4.16.1 — the quiet Pro line for a save the store NORMALISED (`noted`: a
 * value filled in and disclosed, nothing lost). '' in Simple and for every
 * other verdict: a noted save is never a warning.
 */
export function savedNotedLine(kind, notes, pro) {
  if (!pro || kind !== 'noted') return '';
  // v4.18.0 (P13): at most ONE quiet line — the first note, and how many more.
  const list = (Array.isArray(notes) ? notes : []).map((n) => String(n == null ? '' : n).trim()).filter(Boolean);
  if (!list.length) return '';
  const one = journalNotes([list[0]]);
  return list.length > 1 ? one + ' (and ' + (list.length - 1) + ' more)' : one;
}

/** The newest row's identity of WHAT was saved (a new save moves it). */
export function newestSig(s) {
  if (!s || typeof s !== 'object') return '';
  return [s.scope, s.machine || '', s.writtenAt || '', s.savedAt || '', s.lastWriteAt || '',
    Number.isInteger(s.bytes) ? s.bytes : '', s.headline || ''].join('|');
}

/**
 * WHICH READ THE NOW CARD SHOWS, and whether it must fetch one (audit B1).
 *
 * The Now card always shows the NEWEST pair; the reader's open pair
 * (`open`, memory.js's state.detail) can be any pair. `kept` is the newest
 * pair's own read ({key, d, sig}) remembered apart from the open one. When
 * the newest pair is neither the open one nor the kept one — a new
 * work-stream, another computer's pair after a sync, a second agent's first
 * save — the card FETCHES it; it never waits for a read nobody asked for
 * (the v4.3.0 candidate stuck on "Reading the note…"). A kept read whose
 * pair has saved again is shown while the newer one is fetched.
 *
 * Returns { detail, keep, fetch }: the read to draw (or null), the kept
 * record to store (or null = unchanged), the pair to fetch (or null).
 */
export function nowCardRead(o) {
  const x = o || {};
  const newest = x.newest;
  if (!newest) return { detail: null, keep: null, fetch: null };
  const same = (d) => !!(d && d.scope === newest.scope && (d.machine || null) === (newest.machine || null));
  const sig = newestSig(newest);
  const want = { scope: newest.scope, machine: newest.machine || null, sig };
  const k = x.kept;
  // The open pair IS the newest. Drawn and kept at first; once that pair
  // saves AGAIN (its signature moved), the kept read is drawn while the newer
  // one is fetched — the open read is never refreshed by a revalidation (a
  // document is never swapped under a reader), so drawing it would leave the
  // card on the old note for good (fix round p7, e2e R4).
  if (same(x.open)) {
    if (k && k.key === x.key && same(k.d)) return { detail: k.d, keep: null, fetch: k.sig === sig ? null : want };
    return { detail: x.open, keep: { key: x.key, d: x.open, sig }, fetch: null };
  }
  if (k && k.key === x.key && same(k.d)) return { detail: k.d, keep: null, fetch: k.sig === sig ? null : want };
  return { detail: null, keep: null, fetch: want };
}

// The store's note vocabulary (working-state.js bans loss words from any note
// that is not a loss), read the way the MCP's notes_meaning reads it.
const LOSS_NOTE_RE = /\b(dropped|omitted|truncated|rejected|discarded|lost)\b/i;
const REPLACED_NOTE_RE = /\boverwrote\b/i;
/**
 * A journal entry's notes (`rejections`, the persisted name), LABELLED BY
 * WHAT HAPPENED (audit minor: the candidate dropped them). Three outcomes,
 * because the store produces three: a real loss; a deliberate replace of a
 * larger handoff; a normalisation (a value filled in and disclosed — nothing
 * lost). The third label never uses a loss word. '' when there are none.
 */
export function journalNotes(rejections, kind = null) {
  const notes = (Array.isArray(rejections) ? rejections : []).map((n) => String(n == null ? '' : n).trim()).filter(Boolean);
  if (!notes.length) return '';
  // v4.16.1b: given the store's verdict, the label follows saveLoss — the same
  // answer the banner and the badges give — so a save the banner calls "saved
  // in full" is never labelled "dropped or truncated" beside it.
  if (kind) {
    const loss = saveLoss(kind, notes);
    const byKind = loss.kind === 'receipt' ? 'The handoff was saved in full; entries of its list of foundations read were not kept: '
      : loss.kind === 'clipped' ? 'A summary or label was shortened (nothing in the handoff was lost): '
        : null;
    if (byKind) return byKind + notes.join(' · ');
  }
  const label = notes.some((n) => LOSS_NOTE_RE.test(n)) ? 'Some content was dropped or truncated: '
    : notes.some((n) => REPLACED_NOTE_RE.test(n)) ? 'This save replaced a larger handoff: '
      : 'How this save was normalised (the content itself was stored in full): ';
  return label + notes.join(' · ');
}

/** The handoff card's footer facts: harness · computer · age (plain). */
export function handoffFooter(o) {
  const x = o || {};
  return [x.harness, x.computer, x.age].filter(isStr).join(' · ');
}

/**
 * "Earlier notes": the next few saved copies after the one on the card,
 * newest first. `order` is memory.js's workStreamOrder (passed in).
 */
export function earlierNotes(scopes, shown, o = {}) {
  const list = (Array.isArray(scopes) ? scopes : []).filter(Boolean)
    .filter((s) => !(shown && s.scope === shown.scope && (s.machine || null) === (shown.machine || null)));
  const secs = o.secondsOf || saveSeconds;
  list.sort((a, b) => {
    const x = secs(a); const y = secs(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y;
  });
  const limit = Number.isInteger(o.limit) ? o.limit : 4;
  return list.slice(0, limit).map((s) => {
    const sec = secs(s);
    return {
      scope: s.scope,
      machine: s.machine || null,
      title: (isStr(s.headline) && s.headline) || s.scope,
      meta: [(isStr(s.harnessLabel) && s.harnessLabel) || (isStr(s.harness) && s.harness) || null,
        typeof o.machineName === 'function' && isStr(s.machine) ? o.machineName(s.machine) : (s.machine || null),
        sec === null ? null : fmtAge(Date.now() - sec * 1000)].filter(Boolean).join(' · '),
    };
  });
}

/**
 * THE CONNECT CHECKLIST (until the first save) — the ONLY numbering on the
 * page. Four steps; a step is done from real readings only.
 */
export function connectChecklist(o) {
  const x = o || {};
  const rows = Array.isArray(x.harnessRows) ? x.harnessRows : [];
  const tools = ((x.setup && x.setup.tools) || []).filter(Boolean);
  const connected = rows.some((r) => r.connected);
  const told = tools.some((t) => toolParts(t).block.state === 'ok');
  return [
    { key: 'create', title: 'Create the project', line: '', done: true, pre: true },
    { key: 'connect', title: 'Connect an agent harness',
      line: 'Pick Claude Code, Cursor, Codex… The Curator sets it up for you where it can; otherwise it shows exactly what to paste.',
      done: connected, action: connected ? null : { label: 'Connect', attrs: { 'data-prj-act': 'connect' }, primary: true } },
    { key: 'tell', title: 'Tell it about this project',
      line: 'One paste into your project’s instruction file.',
      done: told, action: told ? null : { label: 'Copy agent instructions', attrs: { 'data-setup-act': 'copy-block' } } },
    { key: 'save', title: 'Open your agent harness and say “save where we are”',
      // v4.19.0 (§10): read here and nothing saved yet — said quietly, never as a fault.
      line: x.setup && isStr(x.setup.readHereAt) ? READY_WORDS.noSaveHere : 'The first handoff appears here.', done: false },
  ];
}

// ── the Starting kit tab ─────────────────────────────────────────────────

/** The read-first vocabulary on screen (on-disk values unchanged). */
export const START_WORDS = Object.freeze({
  'read-first': 'Always read',
  'on-request': 'When needed',
  'not-at-start': 'Hidden',
});

/**
 * THE MEASUREMENT'S OWN NOTES (the session-start route's `notes`: later
 * replies that could not be read, an unreadable reading budget, a manifest
 * that could not be read, a bounded measurement). audit M1: v4.2.2's Simple
 * showed them; they are kit notices on the Starting kit tab in BOTH modes.
 */
export function routeNoteNotices(notes) {
  const list = (Array.isArray(notes) ? notes : []).filter(isStr);
  if (!list.length) return [];
  // ONE notice, the notes verbatim and in order — the same words the Pro
  // reader's monitor says (it joins them the same way), so nothing is
  // re-worded on the way.
  return [{ tone: 'attention', title: list.length === 1 ? 'About this measurement.' : 'About this measurement (' + list.length + ' points).', line: list.join(' ') }];
}

// ── the History tab (Pro) ─────────────────────────────────────────────────

/** One row per saved copy (work-stream × computer), the store's own unit. */
export function historyRows(scopes, o = {}) {
  const secs = o.secondsOf || saveSeconds;
  return (Array.isArray(scopes) ? scopes : []).filter(Boolean).map((s, i) => {
    const sec = secs(s);
    const harness = (isStr(s.harnessLabel) && s.harnessLabel) || (isStr(s.harness) && s.harness) || '';
    return {
      id: 'note:' + encodeURIComponent(s.scope || '') + ':' + encodeURIComponent(s.machine || ''),
      scope: s.scope,
      machine: s.machine || null,
      harness,
      model: isStr(s.model) ? s.model : '',
      headline: isStr(s.headline) ? s.headline : '',
      bytes: Number.isInteger(s.bytes) && s.bytes >= 0 ? s.bytes : null,
      seconds: sec,
      when: sec === null ? 'unknown' : fmtAge(Date.now() - sec * 1000),
      computer: typeof o.machineName === 'function' && isStr(s.machine) ? o.machineName(s.machine) : (s.machine || ''),
    };
  });
}

/** History filtered by a search text and a harness ('' = all). */
export function filterHistory(rows, q, harness) {
  const needle = String(q || '').trim().toLowerCase();
  return (Array.isArray(rows) ? rows : []).filter((r) => (!harness || r.harness === harness)
    && (!needle || [r.scope, r.harness, r.model, r.headline, r.computer].join(' ').toLowerCase().includes(needle)));
}

/**
 * The agent connections summary in plain words (History's figure row).
 * ABSENT IS NOT ZERO: with no usage log on this computer the count is not
 * "0 agent connections" (a reading) but "not logged" (no reading), the
 * route's own `logPresent` arm.
 */
export function connectionsSummary(capture) {
  const c = capture && capture.data ? capture.data : capture;
  if (c && c.logPresent === false) return 'not logged — there is no usage log on this computer yet';
  const t = c && c.totals;
  if (!t || !Number.isInteger(t.sessions)) return null;
  const parts = [plural(t.sessions, 'agent connection')];
  if (Number.isInteger(t.read)) parts.push(fmtCount(t.read) + ' read this project at the start');
  if (Number.isInteger(t.saved)) parts.push(fmtCount(t.saved) + ' saved before stopping');
  if (Number.isInteger(t.readNoSave) && t.readNoSave > 0) parts.push(fmtCount(t.readNoSave) + ' read and did not save');
  return parts.join(' · ');
}

/**
 * SAVES ARRIVED, NO CONNECTION WAS LOGGED (the route's `noSessionsButSaves`):
 * a kit notice for the Agents tab, both modes. The route only says it when a
 * log exists AND a save in the window cannot be accounted for, so it never
 * blames a bridge that was never asked. Null when there is nothing to say.
 */
export function connectionNotice(capture) {
  const c = capture && capture.data ? capture.data : capture;
  if (!c || c.noSessionsButSaves !== true) return null;
  return {
    tone: 'attention',
    title: 'An agent saved here, but no connection was logged.',
    line: 'The save came through an MCP server that logs nothing here. Restart the app that launched it (usually the Claude app), then the count starts again.',
  };
}

// ── the Agents tab (Pro): one row per harness per computer ────────────────

const PART_WORDS = { ok: 'yes', fix: 'needs a fix', 'cant-check': 'can’t check here', 'not-checked': 'not checked', unmeasured: 'set up, not tested', none: 'no' };

/** A part cell's word on this computer. */
export function partWord(cell) {
  if (!cell) return 'unknown';
  if (cell.state === 'ok') return isStr(cell.word) ? cell.word : 'yes';
  if (cell.word === CLAUDE_APP_NO_COPY_WORD) return CLAUDE_APP_NO_COPY_WORD.toLowerCase();
  return PART_WORDS[cell.state] || (isStr(cell.word) ? cell.word : 'unknown');
}

/**
 * THE PRO TABLE (Agents setup, decision 4): one row per agent per computer,
 * a COMPUTER ON EVERY ROW, and a Reason column. The checks (connected,
 * skills, instructions, hooks) are read on THIS computer only. On another
 * computer the app cannot read the files (B2 deferred, decision 7): a cell
 * says what a save there PROVES — "worked ‹age› (its last save)" for the
 * connection, and for the instructions only when the save went under the
 * agent's own name — and "unknown" for the rest; never "done". The v4.3.0
 * "Per harness" view is RETIRED: it put another computer's newest save
 * beside this computer's checks (the owner read it as this Mac having saved).
 * `savesByTool` (the capture route's 7-day counts) is per harness.
 */
export function agentMatrix(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const word = o.machineWord || 'computer';
  const saves7 = new Map();
  for (const s of ((o.savesByTool && o.savesByTool.tools) || [])) if (s && isStr(s.id)) saves7.set(s.id, s.events);
  const rows = [];
  for (const t of tools) {
    const parts = toolParts(t);
    const h = harnessRow(t, data, o);
    // THIS computer's own newest save (v4.6.0 final round 2, ownSaveHereAt):
    // `t.saved` is the newest save ANYWHERE.
    const savedHere = ownSaveHereAt(t, data);
    rows.push({
      id: 'tool:' + t.id + ':here',
      tool: t.id,
      harness: labelOf(t),
      computer: o.hereName || 'this ' + word,
      kind: h.kind,
      reason: h.kind === 'ready' ? '—' : agentReason(t, data, o),
      connected: partWord(parts.mcp),
      skills: partWord(parts.skills),
      instructions: partWord(parts.block),
      hooks: hooksWord(t),
      lastSave: savedHere,
      saves7: Number.isInteger(saves7.get(t.id)) ? saves7.get(t.id) : null,
      removable: h.removable,
      // Set it up for me, from Pro's table too (audit minor 8).
      connectable: !(parts.mcp.state === 'ok') && parts.mcp.state !== 'cant-check',
      here: true,
    });
    const groups = physicalOf(data);
    for (const c of otherComputersOf(t, data)) {
      const gi = groups.findIndex((g) => !g.thisComputer && g.name === c.name);
      const worked = withAge('worked', fmtAge(c.at)) + ' (its last save)';
      rows.push({
        id: 'tool:' + t.id + ':c' + gi,
        tool: t.id,
        harness: labelOf(t),
        computer: c.name,
        kind: 'unknown',
        reason: !c.own && c.scope ? 'Its last save there went under “' + c.scope + '”' : 'Can’t read another computer’s files',
        connected: worked,
        skills: 'unknown',
        instructions: c.own ? worked : 'unknown',
        hooks: 'unknown',
        lastSave: c.at,
        saves7: null,
        removable: false,
        here: false,
      });
    }
  }
  return rows;
}

/** The table's two views: every computer, or this computer only. */
export const AGENT_VIEWS = Object.freeze(['all', 'here']);
export function agentMatrixView(rows, view) {
  return view === 'here' ? (Array.isArray(rows) ? rows : []).filter((r) => r && r.here) : (Array.isArray(rows) ? rows : []);
}

// ── the Computers tab (Pro) ───────────────────────────────────────────────

/** Computers and installs, plainly. */
export function computerRows(data) {
  return physicalOf(data).map((g, i) => ({
    id: 'c' + i,
    index: i,
    name: g.name + (g.thisComputer ? ' (this computer)' : ''),
    installs: g.installs.map((x) => x.display + (x.kind ? ' · ' + (x.kind === 'app' ? 'app' : 'from source') : '')).join(', '),
    harnesses: g.tools.join(', '),
    curator: g.curator || '',
    lastSave: g.at,
    waiting: g.waiting,
  }));
}

/** The three travel routes, said once (Computers tab). */
export const TRAVEL_ROUTES = Object.freeze([
  { what: 'Handoffs, the brief, documents and the wiki', how: 'Back up now' },
  { what: 'The instruction file and .curator-project', how: 'your project’s git' },
  { what: 'The agent connection, skills and hooks', how: 'set up on each computer' },
]);

// ── Pro's tile strip ──────────────────────────────────────────────────────

/**
 * THE SIX TILES (Pro), as shared/overview.js cards. Pure: the view gathers
 * the facts, this decides the words, so scripts/test-next-overview-kit.js
 * renders the same cards through the real `renderOverview`.
 *
 *   f = { lastSave: {age, who, computer}|null, agents: {count, needYou}|null,
 *         saves7: n|null, documents: {count, readFirst, manifestError?, manifestNewer?}, knowledge: {pages|null,
 *         domains}, kit: {tokens, share}|null }
 *
 * A figure not yet read is '…' (it is coming); one that cannot be had is '—'
 * (no usage log) — never 0, which would be a reading.
 */
export function projectTiles(f) {
  const x = f || {};
  const ls = x.lastSave;
  const ag = x.agents;
  const docs = x.documents || { count: 0, readFirst: 0 };
  const kn = x.knowledge || { pages: null, domains: 0 };
  const nd = Number.isInteger(kn.domains) ? kn.domains : 0;
  return [
    { label: 'Last save', value: ls && isStr(ls.age) ? ls.age : 'none yet',
      sub: ls ? [ls.who, ls.computer].filter(isStr).join(' · ') || undefined : undefined },
    { label: 'Agents', value: ag ? fmtCount(ag.count) : '…',
      sub: ag ? (ag.needYou ? fmtCount(ag.needYou) + (ag.needYou === 1 ? ' needs you' : ' need you') : 'none need you') : undefined },
    { label: 'Saves', value: x.saves7 === 'not-logged' ? 'not logged' : x.saves7 === 'unreadable' ? 'could not be read' : Number.isInteger(x.saves7) ? fmtCount(x.saves7) : '…', sub: 'last 7 days' },
    docs.manifestError
      ? { label: 'Foundations', value: docs.manifestNewer ? 'newer version' : 'manifest unreadable', sub: docs.manifestNewer ? 'update The Curator' : undefined }
      : { label: 'Foundations', value: fmtCount(docs.count || 0), sub: fmtCount(docs.readFirst || 0) + ' always read' },
    { label: 'Knowledge', value: Number.isInteger(kn.pages) ? fmtPages(kn.pages) : '…', sub: nd === 1 ? '1 domain' : fmtCount(nd) + ' domains' },
    { label: 'What they read', value: x.kit && Number.isFinite(x.kit.tokens) ? fmtTokens(x.kit.tokens) + ' tokens' : '…',
      sub: x.kit && isStr(x.kit.share) ? x.kit.share : undefined },
  ];
}

// ── the sidebar ───────────────────────────────────────────────────────────

/** A sidebar row's meta: "<harness> · <age>", Pro adds the work-stream count. */
export function sidebarFigure(p, ageWords, pro) {
  const harness = (p && isStr(p.harnessLabel) && p.harnessLabel) || (p && isStr(p.harness) && p.harness) || '';
  const n = p && Number.isInteger(p.distinctScopeCount) ? p.distinctScopeCount
    : (p && Number.isInteger(p.scopeCount) ? p.scopeCount : null);
  return [harness || null, pro && n !== null ? plural(n, 'work-stream') : null].filter(Boolean).join(' · ');
}

/** Sizes on this page, one formatter (kit rule). */
export const size = (b) => (Number.isFinite(b) && b >= 0 ? fmtSize(b) : '—');

// ── the Agents tab: the checklist (Agents setup, 2026-11-30) ──────────────
//
// PROPOSAL-agents-setup.md (owner-approved, all ten decisions as
// recommended): an agent works with a project on a computer only when it is
// CONNECTED (its own settings, this computer only), KNOWS HOW TO USE THE
// CURATOR (its skills, this computer only) and KNOWS THIS PROJECT (the
// instruction file in the project's folder, carried by the project's git) —
// and its first save from this computer is the PROOF (decision 3: the fourth
// line, never numbered with the three). One card per agent, built on
// toolGuideSteps (same states, same tally as the row and the reader).

const LEFT = ['todo', 'fix', 'wait'];

/** A to-fix item → its item's action spec (the notice's own first fix). */
/**
 * Fix round B (gate #4) — THE WRONG-PLACE FIX: THIS computer's save under
 * another name is fixed by a composed message to that harness (save under
 * your own name; update the instructions if they are old), never by "Copy
 * the instructions" alone. The glue composes the text (wrongPlaceMessage)
 * from the same instructions Copy the instructions copies (P7-14).
 */
export const COPY_FIX_MESSAGE = 'Copy the fix message';
export function wrongPlaceAction(f, t) {
  if (!f || f.kind !== 'wrong-scope' || !t || isElsewhereItem(f)) return null;
  const file = isStr(f.file) ? f.file : (effectiveFile(t) || '');
  return { label: COPY_FIX_MESSAGE, attrs: { 'data-setup-act': 'copy-fix-message', 'data-tool': t.id, 'data-label': labelOf(t),
    'data-scope': isStr(f.scope) ? f.scope : '', 'data-file': file, 'data-current': f.blockCurrent === true ? '1' : '' } };
}

/** The message itself (pure): to the harness, in plain steps, then the current instructions. */
export function wrongPlaceMessage(o = {}) {
  const id = isStr(o.id) ? o.id : 'your-own-name';
  const label = isStr(o.label) ? o.label : 'the agent harness';
  const file = isStr(o.file) ? o.file : '';
  const steps = [
    'Your last save for this project went under ' + (isStr(o.scope) ? '“' + o.scope + '”' : 'another name') + ', not under your own name. From now on, call save_working_state with scope "' + id + '" and harness "' + id + '" — never another agent harness\'s name, and never "main".',
  ];
  if (file && !o.current) {
    steps.push('Update The Curator instructions in ' + file + ': replace the old Curator section (the paragraphs that begin “' + BLOCK_LEAD_WORDS + '”) with the instructions below, keep every line outside it exactly as it is, keep the block at the very top, then commit ' + file + ' with the message “Update The Curator instructions” and push it.');
  }
  steps.push('Save once now under "' + id + '", so The Curator can see it worked.');
  return 'Please fix where you save your Curator handoffs for this project (you are ' + label + ').\n\n'
    + steps.map((s, i) => (i + 1) + '. ' + s).join('\n') + '\n'
    + (isStr(o.instructions) ? '\nThe current instructions:\n\n' + String(o.instructions).trim() + '\n' : '');
}

function fixActionOf(f, t, data, simple) {
  const wp = wrongPlaceAction(f, t);
  if (wp) return wp;
  for (const fx of fixListOf(f)) {
    const spec = fixSpec(fx, t, data && data.repo, simple);
    if (spec) return spec;
  }
  return null;
}

/** The instructions pair (decision 1): always Copy the instructions + Show the file. */
export function instructionsPair(fileName) {
  return [
    { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } },
    { label: 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': fileName } },
  ];
}

/** "committed and pushed" — a file's git words, '' when none was read. */
export function gitPhrase(g) {
  if (!g || typeof g !== 'object') return '';
  if (g.repo === false || g.gitRepo === false) return 'not in a git repository';
  if (g.committed === false) return 'not committed yet';
  if (g.committed !== true) return '';
  return g.pushed === false ? 'committed, not pushed yet' : g.pushed === true ? 'committed and pushed' : 'committed';
}

/** The same facts in the instructions drawer's words (gate #15): "saved in
 *  the project", never git's "committed". */
export function savedPhrase(g) {
  if (!g || typeof g !== 'object') return '';
  if (g.repo === false || g.gitRepo === false) return 'not in a git repository';
  if (g.committed === false) return 'not saved in the project yet';
  if (g.committed !== true) return '';
  return g.pushed === false ? 'saved in the project, not sent to GitHub yet' : 'saved in the project';
}

/** THE ROW'S REASON (one function for the card, the row and Pro's table). */
export function agentReason(t, data, o = {}) {
  const word = o.machineWord || 'computer';
  const { steps } = toolGuideSteps(t, data);
  // The reason is the TINTED line's (the guide's next step): a to-fix item of
  // that step says it in its short words; another step's fix is on its own
  // line and in its notice. A fix that belongs to no step leads.
  // THIS computer's items only: another computer's save under another name
  // is that computer's (audit M4) and never this computer's reason.
  const mine = itemsHere(t, data);
  const nx = nextGuideStep(steps);
  const first = (nx ? mine.find((f) => stepKeyOfItem(f) === nx.key) : null) || mine.find((f) => !stepKeyOfItem(f)) || (nx ? null : mine[0]) || null;
  if (first) {
    const r = (shortReason(first) || firstSentence(isStr(first.simpleText) ? first.simpleText : String(first.text || ''))[0] || '').trim();
    return r && !/[.!?]$/.test(r) ? r + '.' : r;
  }
  const next = nextGuideStep(steps);
  if (next) return guideStepReason(next, t, { word, data }) + '.';
  const proof = projectProof(t, data);
  const tally = guideTally(steps);
  return [proof.state === 'ready' ? READY_WORDS.nothingToFix : proof.by === 'read' ? 'It ' + READY_WORDS.readAgo(fmtAge(proof.at)) + '.' : proof.at ? 'Saved ' + fmtAge(proof.at) + ' from this ' + word + '.' : '',
    tally.cantWords ? tally.cantWords.charAt(0).toUpperCase() + tally.cantWords.slice(1) + '.' : ''].filter(Boolean).join(' ');
}

/**
 * ONE AGENT'S CHECKLIST (Simple's card): the chip, the reason, and four items
 * — each with where it lives, its route, a plain reason and ONE action; the
 * instructions item carries its fixed pair. `o` = {machineWord, simple}.
 * A Ready agent folds (decision 10): `ticks` + Copy the instructions.
 */
export function agentChecklist(t, data, o = {}) {
  const word = o.machineWord || 'computer';
  const simple = o.simple !== false;
  const label = labelOf(t);
  const h = harnessRow(t, data, o);
  const { steps } = toolGuideSteps(t, data);
  const by = Object.fromEntries(steps.map((x) => [x.key, x]));
  const items4 = itemsHere(t, data);
  const itemOf = (key) => items4.find((f) => stepKeyOfItem(f) === key) || null;
  const repo = data && data.repo && isStr(data.repo.path) && data.repo.exists !== false ? data.repo : null;
  const repoWord = repo ? (repo.display || repo.path) : null;
  const file = effectiveFile(t);
  const fileRec = ((t.block && t.block.files) || []).find((f) => f && f.name === file) || null;
  const next = nextGuideStep(steps);
  const route = (key) => ({ key, word: routeWords(key, simple, word) });
  const plainOf = (x) => plainText(x && x.html).replace(/^Skills are short instruction packs[^.]*\.[^.]*\.\s*/, '');
  const fixWords = (f) => (simple && isStr(f.simpleText) ? f.simpleText : String(f.text || '')).replace(/\s+/g, ' ').trim();
  const items = [];

  // 1 · Connected to The Curator
  {
    const x = by.mcp;
    const f = itemOf('mcp');
    const target = t.mcpTarget && isStr(t.mcpTarget.display) ? t.mcpTarget : null;
    let reason; let action = null; let provenUnknown = false;
    if (x.state === 'done') {
      reason = label + ' can reach your handoffs from this ' + word + '.';
      if (target && isStr(target.file)) action = { label: 'Show the entry', attrs: { 'data-setup-act': 'reveal', 'data-path': target.file } };
    } else if (x.state === 'fix' && f) {
      reason = fixWords(f);
      action = fixActionOf(f, t, data, simple);
    } else if (x.state === 'cant') {
      reason = 'The Curator can’t read ' + label + '’s settings here.';
    } else if (connectionProvenHere(t) && !isAppOnly(t)) {
      // Audit A3 (T1): proven connected here — say so, offer no set-up as if it were not.
      reason = entryNotFoundReason(word) + '.';
      provenUnknown = true;
    } else if (connectionLostHere(t)) {
      // A32: it lost its connection — Setup's words and its ONE door (Setup › Connect › this harness).
      reason = lostReason(word) + '.';
      action = doorFix(harnessConnectTarget(t.id));
    } else {
      reason = label + '’s settings on this ' + word + ' don’t name The Curator yet. Connect shows the change first — or the text to paste.';
      action = { label: 'Connect', attrs: { 'data-prj-act': 'connect-tool', 'data-tool': t.id }, primary: next === x };
    }
    items.push({ key: 'connect', title: itemTitle('mcp', simple, word),
      where: simple ? label + '’s settings on this ' + word : (target ? target.display : label + '’s MCP settings'),
      route: route('this-computer'), state: provenUnknown ? 'cant' : x.state, ...(provenUnknown ? { provenUnknown: true } : {}),
      // Audit M4: a settings file that is not there is never named as the one that starts The Curator.
      ...(x.state === 'done' && target && (target.exists === false || (t.bridge && t.bridge.info === 'bridge-proven-by-save')) ? { provenBySave: true } : {}),
      reason, action });
  }
  // 2 · Knows how to use The Curator
  {
    const x = by.skills;
    const f = itemOf('skills');
    const tree = t.skillsTarget && isStr(t.skillsTarget.path) ? t.skillsTarget.path : null;
    const ev = (Array.isArray(t.evidence) ? t.evidence : []).find((e) => e && e.heading === 'Skills' && isStr(e.reveal));
    let reason; let action = null;
    const up = skillsUpdateOf(t);
    if (x.state === 'done' && up.optional) {
      // v4.17.0 (owner rule A9): an older shipped copy works — done, never ◆;
      // the update is quiet, and ONE press where the installer can write.
      reason = claudeAppSkillsSentence(t) || 'Both skills are installed and work. ' + skillsUpdateLineOf(t);
      action = up.canUpdate ? { label: 'Update the skills', attrs: skillsUpdateAttrs(t) }
        : { label: 'Get the skills', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'data-step': 'skills' } };
    } else if (x.state === 'done') {
      reason = claudeAppSkillsSentence(t) || (skillsNewerOf(t).length ? 'Both skills are installed. ' + SKILLS_NEWER_LINE : 'Both skills are installed and current.');
      if (ev) action = { label: 'Show the folder', attrs: { 'data-setup-act': 'reveal', 'data-path': ev.reveal } };
    } else if (x.state === 'fix' && f) {
      reason = fixWords(f);
      // Two skills to download are two presses: the line opens the step that
      // holds both (audit minor 9), never one download for two skills.
      action = fixListOf(f).filter((fx) => fx && fx.kind === 'download-skill').length > 1
        ? { label: 'Get the skills', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'data-step': 'skills' } }
        : fixActionOf(f, t, data, simple);
    } else if (x.state === 'cant') {
      // The line's state already says "can't check here" (audit minor 5: it was said twice).
      reason = t.id === 'claude-desktop' && t.skillsTarget && t.skillsTarget.accountHeld ? CLAUDE_APP_NO_COPY_WORDS
        : t.skillsTarget && t.skillsTarget.accountHeld ? label + ' keeps skills in your Claude account, which The Curator can’t read.' : 'The Curator did not read ' + label + '’s skills folder on this ' + word + '.';
      action = { label: 'Get the skills', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'data-step': 'skills' } };
    } else if (x.state === 'skip') {
      reason = label + ' has no skills support. The instructions carry what it needs.';
    } else if (x.state === 'optional') {
      reason = 'Whether ' + label + ' reads skills is not known. The instructions carry what it needs.';
      action = { label: 'Get the skills', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'data-step': 'skills' } };
    } else {
      reason = 'The two skills are not in ' + label + '’s skills folder yet.';
      action = { label: 'Get the skills', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'data-step': 'skills' }, primary: next === x };
    }
    const held = !!(t.skillsTarget && t.skillsTarget.accountHeld);
    items.push({ key: 'skills', title: itemTitle('skills', simple, word),
      // v4.18.0 (P15): the Claude app's skills are its Claude account's (a local copy here), never ~/.claude/skills (Claude Code's).
      where: t.id === 'claude-desktop' ? '2 skills, in your Claude account'
        : held ? (simple ? '2 skills, in your Claude account or ' + label + '’s skills folder' : 'Claude account · ' + (skillsFolderOf(t) || tree || 'skills'))
        : simple ? '2 skills, in ' + label + '’s skills folder' : (skillsFolderOf(t) || tree || 'skills'),
      route: route('this-computer'), state: x.state, reason, action });
  }
  // 3 · Knows this project — THE PAIR, always (decision 1)
  {
    const x = by.block;
    const f = itemOf('block');
    const g = fileRec ? gitPhrase(fileRec.git) : '';
    let reason;
    const nothing = ' Nothing to paste into ' + label + ' itself — it reads ' + file + ' from the folder you open.';
    if (x.state === 'done') {
      // Fix round minor 1: "current, with your edits, at the top of …" —
      // one comma between the parts, never two.
      reason = 'The instructions are current' + (fileRec && fileRec.edited === true ? ', with your edits' : '')
        + (fileRec && fileRec.atTop ? ', at the top of ' : (fileRec && fileRec.edited === true ? ', in ' : ' in ')) + file + (g ? ', ' + g : '') + '.' + nothing;
    } else if (x.state === 'fix' && f && repo && fileRec && fileRec.present === false) {
      // The file is not there at all: the card says so (audit minor 6), as
      // the project's instructions card does ("not in the folder yet").
      reason = file + ' is not in ' + repoWord + ' yet, so ' + label + ' doesn’t know this project. Create it with the instructions at the very top, then commit and push.';
    } else if (x.state === 'fix' && f) {
      reason = fixWords(f) + ' Paste the instructions at the very top of ' + file + ', then commit and push.';
    } else if (x.state === 'wait') {
      reason = 'Set this project’s folder so its instructions can be checked. ' + label + ' reads ' + file + ' from the folder you open.';
    } else if (x.state === 'cant' && x.why === 'no-folder') {
      // Resumes, proven by its save (owner, 2026-12-02): said honestly —
      // can't check here, never done; the folder is the project's one item.
      // The line's state word already says "Can’t check here." (R7): the
      // reason starts with what to do.
      reason = 'Set this project’s folder to check it. ' + label + ' reads ' + file + ' from the folder you open; its own save from this ' + word + ' shows it found this project.';
    } else if (x.state === 'optional') {
      reason = label + ' reads no instruction file The Curator knows. Paste the instructions into its own rules, or skip this.';
    } else if (fileRec && fileRec.present === false) {
      reason = file + ' is not in ' + (repoWord || 'the project’s folder') + ' yet. Create it with the instructions at the very top, then commit and push.';
    } else {
      reason = file + ' doesn’t mention this project yet. Paste the instructions at its very top, then commit and push.';
    }
    items.push({ key: 'instructions', title: itemTitle('block', simple, word),
      where: file + (repoWord ? ' in ' + repoWord : ', in the project’s folder'),
      route: route('project-git'), state: x.state, ...(x.why === 'no-folder' ? { noFolder: true } : {}), reason, pair: 'instructions', actions: instructionsPair(file) });
  }
  // 4 · Has saved from this computer — the proof (decision 3)
  {
    const x = by.save;
    const f = itemOf('save');
    const connected = by.mcp.state === 'done' || items.some((i) => i.key === 'connect' && i.provenUnknown);
    let reason;
    let action = { label: 'Copy the first message', attrs: { 'data-setup-act': 'copy-first-task', 'data-tool': t.id, 'data-prompt': firstTaskPrompt(data) }, primary: next === x };
    if (x.state === 'done') {
      // THIS computer's own read or save (v4.6.0 final round 2; v4.19.0 §10), not the newest anywhere.
      const p = proofTimes(t, data);
      reason = p.by === 'read' ? 'It ' + READY_WORDS.readAgo(fmtAge(p.at)) + '.' + (ownSaveHereAt(t, data) ? '' : ' ' + READY_WORDS.noSaveHere) : 'Saved ' + fmtAge(p.at) + ' from this ' + word + '.';
      action = null;
    } else if (x.state === 'fix' && f) {
      reason = fixWords(f);
      action = fixActionOf(f, t, data, simple) || action;
    } else if (!connected) {
      reason = 'After it is connected: open ' + (repoWord || 'the project’s folder') + ' in ' + label + ' and give it a task.';
    } else {
      // Where it last saved is the card's reason, said once.
      reason = READY_WORDS.sayContinueLong;
    }
    items.push({ key: 'save', title: itemTitle('save', simple, word), where: 'its handoff, in your knowledge folder', proof: true,
      route: route('personal-sync'), state: x.state, reason, action });
  }
  // The ONE tinted line: the user's next step (the guide's first left step).
  const nextKey = next ? { mcp: 'connect', skills: 'skills', block: 'instructions', save: 'save' }[next.key] : null;
  for (const it of items) if (it.key === nextKey && LEFT.includes(it.state)) it.next = true;
  const ready = h.kind === 'ready';
  // Resumes, proven by its save (owner, 2026-12-02): a Ready card with a
  // line that can't be checked because the folder is not set does NOT fold
  // (decision 10's fold is for a card with nothing to say): its lines are
  // drawn, so "Can't check here. Set this project's folder…" is on screen
  // with its pair (Show the file opens the set-the-folder prompt).
  const fold = ready && !items.some((it) => it.noFolder);
  const tickWord = (it) => ({
    connect: 'Connected', skills: 'Skills', instructions: 'Knows this project · ' + file, save: itemTitle('save', false, word),
  }[it.key]);
  return {
    id: t.id,
    cardId: 'prj-agent-' + t.id.replace(/[^A-Za-z0-9_-]/g, '-'),
    label,
    kind: h.kind,
    // The row's reason (one function), as a sentence; a Ready agent says
    // when it saved here and what can't be checked.
    // ONE function for the card, the row and Pro's Reason column (proposal
    // §2), so the never-hide check can compare Pro's cell with this line.
    reason: agentReason(t, data, o),
    ready,
    items,
    // decision 10: a Ready agent folds to one line of ticks + Copy the instructions.
    ticks: fold ? items.map((it) => ({ state: it.state, label: tickWord(it) + (it.state === 'cant' ? ' · ' + (it.key === 'skills' && t.id === 'claude-desktop' ? CLAUDE_APP_NO_COPY_WORD.toLowerCase() : 'can’t check here') : '') })) : null,
    foldAction: fold ? { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } } : null,
    open: { label: ready ? 'Open its checklist ›' : 'Details ›', attrs: { 'data-setup-act': 'tool-open', 'data-tool': t.id, 'aria-label': 'Open ' + label + '’s checklist' } },
    targetId: 'mem-setup-tool-' + t.id,
  };
}

/**
 * THE PROJECT'S INSTRUCTIONS CARD (decision 5, both modes): which files in the
 * project's folder hold the instructions, which agents read each, their state
 * and whether they are committed and pushed. The one place that says the
 * instructions live in the project's files, not in the agent.
 */
export function instructionsCard(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const repo = data && data.repo && isStr(data.repo.path) && data.repo.exists !== false ? data.repo : null;
  const where = repo ? (repo.display || repo.path) : null;
  const files = new Map();
  for (const t of tools) {
    const name = effectiveFile(t);
    const rec = ((t.block && t.block.files) || []).find((f) => f && f.name === name) || null;
    if (!files.has(name)) files.set(name, { name, rec, readers: [] });
    files.get(name).readers.push(labelOf(t));
  }
  const rows = [...files.values()].map((f) => {
    const r = f.rec;
    let kind; let word;
    if (!repo || !r) { kind = 'unknown'; word = 'not checked'; }
    else if (!r.present) { kind = 'needs-you'; word = 'not in the folder yet'; }
    else if (!r.hasBlock) { kind = 'needs-you'; word = 'doesn’t mention this project'; }
    else if (r.wrongProject) { kind = 'needs-you'; word = 'names another project'; }
    else if (!r.current) { kind = 'needs-you'; word = r.diff && r.diff.domainMissing && r.diff.missingWords === 0 ? 'doesn’t name the domain' : 'older instructions'; }
    else { kind = 'ready'; word = (r.edited === true ? 'current, with your edits' : 'current') + (r.atTop ? ' · at the top' : ''); }
    const g = r ? gitPhrase(r.git) : '';
    return { id: 'file:' + f.name, name: f.name, kind, meta: [word, 'read by ' + f.readers.join(', '), g].filter(Boolean).join(' · ') };
  }).sort((a, b) => a.name.localeCompare(b.name));
  // Show the file(s) opens a file that IS in the folder (audit minor 6), else the first name.
  const there = [...files.values()].filter((f) => f.rec && f.rec.present).map((f) => f.name).sort((a, b) => a.localeCompare(b));
  const first = there[0] || (rows[0] ? rows[0].name : 'AGENTS.md');
  return {
    title: 'This project’s agent instructions',
    line: repo
      ? 'Your agents read them from files in the project’s folder, ' + where + ' — not from the agent app’s own settings. They reach your other computers with the project’s git.'
      : 'Your agents read them from a file in the project’s folder — not from the agent app’s own settings. Set the folder, and The Curator can check them.',
    rows: repo ? rows : [],
    actions: [
      { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } },
      repo ? { label: rows.length > 1 ? 'Show the files' : 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': first } }
        : { label: 'Set the folder', attrs: { 'data-setup-act': 'choose-repo' } },
    ],
    machineWord: o.machineWord || 'computer',
  };
}

/** "What does not travel" — one notice, both modes (proposal §4). */
export const NOT_TRAVEL_NOTICE = Object.freeze({
  tone: 'info',
  title: 'What does not travel between your computers.',
  line: 'The connection, the skills, the hooks, where the project’s folder is, your keys and app settings. Set them up once on each computer — the instructions and your handoffs follow by themselves (git pull, Back up now).',
});

/**
 * PER COMPUTER, PER AGENT (Pro's Computers grid; Simple says the other
 * computer in the reader): what is done here, what a save proves there, and
 * what travels. Nothing about another computer is read from its files — The
 * Curator cannot (B2 deferred, decision 7): only what a save proves.
 */
export function agentByComputer(t, data, o = {}) {
  const word = o.machineWord || 'computer';
  const parts = toolParts(t);
  const repo = data && data.repo && isStr(data.repo.path) && data.repo.exists !== false ? data.repo : null;
  const proof = proofTimes(t, data);
  const others = otherComputersOf(t, data);
  const here = {
    connection: partWord(parts.mcp),
    skills: partWord(parts.skills),
    instructions: partWord(parts.block),
    saved: proof.at ? (proof.by === 'read' ? 'read ' : 'saved ') + fmtAge(proof.at) : 'not yet',
    folder: repo ? (repo.display || repo.path) : 'not set',
  };
  const cols = others.map((c) => ({
    name: c.name,
    connection: withAge('worked', fmtAge(c.at)) + ' (its last save)',
    skills: 'unknown',
    instructions: c.own ? withAge('worked', fmtAge(c.at)) + ' (its last save)' : 'unknown',
    saved: fmtAge(c.at) + (c.own ? '' : ' under “' + (c.scope || 'another name') + '”'),
    folder: 'unknown',
  }));
  return {
    tool: t.id,
    label: labelOf(t),
    hereName: 'this ' + word,
    rows: [
      { key: 'connection', what: 'Connection', here: here.connection, others: cols.map((c) => c.connection), travels: 'no — set up on each' },
      { key: 'skills', what: 'Skills', here: here.skills, others: cols.map((c) => c.skills), travels: 'no — set up on each' },
      { key: 'instructions', what: 'Instructions', here: here.instructions, others: cols.map((c) => c.instructions), travels: 'yes — git pull' },
      { key: 'saved', what: 'Last read or save', here: here.saved, others: cols.map((c) => c.saved), travels: 'the handoff — Back up now' },
      { key: 'folder', what: 'Project folder', here: here.folder, others: cols.map((c) => c.folder), travels: 'no — set on each' },
    ],
    computers: cols.map((c) => c.name),
  };
}

/**
 * ANOTHER COPY OF THIS PROJECT ON THIS COMPUTER (decision 8, B3): one notice
 * per copy, BOTH modes, on the Agents tab (the folder sheet says the same) —
 * an agent opened in the other copy reads ITS instruction file, which may be
 * behind. `behind` is the copy's count behind its own remote as of its last
 * fetch (local refs only, never a fetch); said only when known.
 */
export function copyNotices(data, o = {}) {
  const word = o.machineWord || 'computer';
  const project = isStr(data && data.project) ? data.project : 'this project';
  const repo = data && data.repo && isStr(data.repo.path) && data.repo.exists !== false ? data.repo : null;
  return (Array.isArray(data && data.otherCopies) ? data.otherCopies : []).filter((c) => c && isStr(c.path)).slice(0, 3).map((c) => ({
    tone: 'attention',
    title: 'Another copy of ' + project + ' is on this ' + word + '.',
    // WHY it is a copy, in the server's words (audit minor 2: a copy found by
    // its git origin has no .curator-project, so "names this project too"
    // was false); "behind" only when git said a number above 0.
    line: (isStr(c.display) ? c.display : c.path) + ' — ' + (isStr(c.whyText) ? c.whyText : 'Its .curator-project names this project too.')
      + (Number.isInteger(c.behind) && c.behind > 0 ? ' It is ' + plural(c.behind, 'commit') + ' behind its remote, as of its last fetch.' : '')
      + ' An agent opened there reads that copy’s instructions.' + (repo ? ' Open ' + (repo.display || repo.path) + ' instead, or set the other one as this project’s folder.' : ''),
    actions: [{ label: 'Use the other one', attrs: { 'data-setup-act': 'use-repo', 'data-path': c.path } }],
  }));
}

// ═══════════════════════════════════════════════════════════════════════════
// RELEASE 6.1 — "YOUR AGENTS' BRAIN" ON KIT V2 (phase 6; owner-approved
// round 2, mockups v2/02 and v2/03; P6-D0 "agent harness" everywhere)
// ═══════════════════════════════════════════════════════════════════════════
//
// What the rebuilt page draws, decided once and mode-free: the RELAY (every
// save in the window, per computer), WHO RESUMES (this computer's readiness
// per harness), the READINESS GRID (harness × computer — another computer
// only what a save proves), the NEEDS-YOU items (one per problem, reason
// first, exactly one fix), the harness rows and the note's sections.

/** Two-letter monograms for the harnesses the app knows; others derive one. */
export const HARNESS_MONOGRAMS = Object.freeze({
  // E3 (fix round 2): the Claude app is "CA" — the app's name, everywhere.
  'claude-code': 'CC', 'claude-desktop': 'CA', codex: 'CX', antigravity: 'AG', cursor: 'CU', opencode: 'OC',
  'gemini-cli': 'GE', windsurf: 'WS', 'deepseek-harness': 'DS', copilot: 'CP', cline: 'CL', zed: 'ZD',
});
/** A harness's monogram (1–3 letters, what the relay prints in a node). */
export function monogram(id, label) {
  if (String(label || '').startsWith(CLAUDE_APP)) return HARNESS_MONOGRAMS['claude-desktop'];   // its Code tab saves as claude-code
  if (isStr(id) && HARNESS_MONOGRAMS[id]) return HARNESS_MONOGRAMS[id];
  const words = String(label || id || '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const w = words[0] || 'AH';
  return w.slice(0, 2).toUpperCase();
}

const DAY = 86400000;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * THE RELAY'S DATA (capture route `relay`: every save in the window, journal
 * tails). `o` = { machineName(raw) → display, isHere(raw) → bool, machineWord, now }.
 *
 *   lanes    one per COMPUTER, by display name (two spellings of one
 *            computer share a name, so they share a lane); this computer first.
 *   saves    every save; a save under ANOTHER name (`wrongScope`, judged by
 *            the server per save with the Saved check's rule) is drawn off the
 *            line with an amber ◆ — EXCEPT the newest save of all: the next
 *            session opens the newest note whatever its name, so
 *            drawing it outside the chain would be false (its needs-you row
 *            still says it went under another name).
 *   partial  a journal read only from its tail, or the cap: "at least".
 * Returns null when there is no save to draw.
 */
export function relayModel(relay, o = {}) {
  const r = relay && Array.isArray(relay.saves) ? relay : null;
  if (!r || !r.saves.length) return null;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const nameOf = typeof o.machineName === 'function' ? o.machineName : (x) => x;
  const here = typeof o.isHere === 'function' ? o.isHere : () => false;
  const word = o.machineWord || 'computer';
  const list = r.saves.filter((s) => s && isStr(s.machine) && Number.isFinite(Date.parse(s.at)))
    .map((s) => ({ ...s, ms: Date.parse(s.at) }))
    .sort((a, b) => b.ms - a.ms);
  if (!list.length) return null;
  const laneId = (s) => (here(s.machine) ? 'here' : 'm:' + String(nameOf(s.machine) || s.machine));
  const lanes = [];
  const seen = new Set();
  const hereLane = list.some((s) => here(s.machine));
  // v4.12.0 (n2): lanes named by the computer's friendly name — "Mac mini"
  // over "this computer" — when GET /api/computers answered (`o.hereName`).
  if (hereLane) { lanes.push(isStr(o.hereName) ? { id: 'here', name: o.hereName, sub: 'this computer' } : { id: 'here', name: 'This ' + word }); seen.add('here'); }
  for (const s of list) {
    const id = laneId(s);
    if (seen.has(id)) continue;
    seen.add(id);
    lanes.push({ id, name: String(nameOf(s.machine) || s.machine) });
  }
  // Fix round 2 (H1): another computer with a newer save on GitHub, not here
  // yet, says so under its lane's name ("1 newer save waiting"); one with no
  // save in the window gets its lane for it. `o.waiting` = [{name, count}].
  for (const w of Array.isArray(o.waiting) ? o.waiting : []) {
    if (!w || !isStr(w.name) || !(w.count > 0)) continue;
    const sub = w.count === 1 ? '1 newer handoff waiting' : fmtCount(w.count) + ' newer handoffs waiting';
    const ln = lanes.find((l) => l.id === 'm:' + w.name);
    if (ln) { ln.sub = sub; ln.waiting = w.count; } else lanes.push({ id: 'm:' + w.name, name: w.name, sub, waiting: w.count });
  }
  const newest = list[0];
  // Amber is needs-you ONLY (P6-V6): a save under another name is drawn off
  // the line only while it is still that harness's NEWEST save (the Saved
  // check's own judgement, the one the needs-you band says). An older one,
  // since followed by a save under its own name, needs nothing: it sits on
  // the line like any other save.
  const newestOfTool = new Map();
  for (const s of list) if (isStr(s.tool) && !newestOfTool.has(s.tool)) newestOfTool.set(s.tool, s);
  const saves = list.slice().reverse().map((s) => {
    const name = isStr(s.label) ? s.label : (isStr(s.tool) ? s.tool : 'An agent harness');
    const outside = s.wrongScope === true && s !== newest && newestOfTool.get(s.tool) === s;
    return {
      lane: laneId(s),
      at: s.ms,
      harness: monogram(s.tool, name),
      harnessName: name,
      ...(outside ? { outside: true, note: 'handoffs of “' + s.scope + '”' } : {}),
    };
  });
  const since = Date.parse(r.since);
  const oldest = list[list.length - 1].ms;
  const from = Math.min(Number.isFinite(since) ? since : oldest, oldest);
  // Two notes under saves close in time would print over each other: the
  // note is kept on the first of a crowd (every outside save still carries
  // its amber mark, and the text alternative names each one).
  let lastNoted = -Infinity;
  const span = Math.max(1, now - from);
  for (const s of saves) {
    if (!s.outside) continue;
    if ((s.at - lastNoted) / span < 0.16) delete s.note;
    else lastNoted = s.at;
  }
  const days = Number.isInteger(r.windowDays) ? r.windowDays : 7;
  const inWindow = Number.isFinite(since) && oldest >= since;
  const ticks = [];
  if (inWindow || now - from <= (days + 1) * DAY) {
    // Inside the window: a weekday mark per day.
    const d0 = new Date(from);
    let t = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1).getTime();
    while (t < now - DAY / 4 && ticks.length < 8) {
      ticks.push({ at: t, label: WEEKDAY[new Date(t).getDay()] });
      t += DAY;
    }
  } else {
    // m1 (audit 2026-12-01): an idle project's newest save is older than the
    // window, so the line spans weeks — weekday names one day apart printed
    // over each other, and named days weeks ago wrongly. Only the save's own
    // date is marked (and "now").
    const d = new Date(from);
    ticks.push({ at: from, label: d.getDate() + ' ' + MONTH[d.getMonth()] });
  }
  ticks.push({ at: now, label: 'now' });
  return {
    label: inWindow ? 'The relay · last ' + days + ' days' : 'The relay · the newest save',
    lanes,
    saves,
    from,
    now,
    ticks,
    next: { label: 'next agent' },
    partial: r.partial === true,
    newest: { harness: isStr(newest.label) ? newest.label : (newest.tool || 'An agent harness'), at: newest.at,
      machine: newest.machine, here: here(newest.machine), wrongScope: newest.wrongScope === true, scope: newest.scope },
    outside: saves.filter((s) => s.outside).length,
  };
}

/** A harness's kind → the word its marker says on this page. */
export function kindWord(kind, connected) {
  if (kind === 'ready') return 'Can continue';
  if (kind === 'needs-you') return 'Needs you';
  if (kind === 'off') return connected ? 'Not set up' : 'Not connected';
  if (kind === 'working') return 'Checking…';
  if (kind === 'error') return 'Failed';
  return 'Unknown';
}

/**
 * WHO RESUMES FROM IT — on THIS computer (the only one whose setup the app can
 * read): one line per harness, its kind from harnessRow (agentKindOf — the
 * same function as the card, the grid's cell, the row and the drawer).
 */
export function whoResumes(data, o = {}) {
  return harnessRows(data, o).map((h) => ({ id: h.id, name: h.label, kind: h.kind, word: kindWord(h.kind, h.connected) }));
}

const PIP_OF = { done: 'done', fix: 'needs-you', todo: 'off', start: 'off', wait: 'unknown', cant: 'unknown', optional: 'unknown', skip: 'unknown', unknown: 'unknown' };
const STEP_PIP = { mcp: 'connected', skills: 'skills', block: 'project', save: 'saved' };

/**
 * THIS COMPUTER'S CELL for one harness, from the guide's four steps. The
 * cell's derived state (viz.js cellState) agrees with agentKind: the step
 * the user is on is marked needs-you when the harness needs a step from you
 * (v4.19.0 §10: a missing first save is never one).
 */
/**
 * v4.14.2: a harness whose ONLY step left is the project's folder, on a project
 * that is not in use here (data.projectUse.inUse === false), is not a need — the
 * same rule itemInUse applies to the folder item. harnessState, hereCell and
 * with them the Connect drawer's line and the grid all ask this ONE function.
 */
// v4.17.1 (B7): the rule lives in setup-step.js (agentKind asks it too, so every view agrees).
export { firstSaveOnlyNeverUsed, notOnProject, notHereYet, quietHere, NOT_USED_HERE_WORD, projectProof };

export function folderOnlyOnIdleProject(t, data) {
  if (!data || data.repo || !data.projectUse || data.projectUse.inUse !== false) return false;
  const { steps } = toolGuideSteps(t, data);
  const nx = nextGuideStep(steps);
  if (!(nx && nx.key === 'block' && (nx.state === 'wait' || nx.why === 'no-folder'))) return false;
  const mine = itemsHere(t, data);
  const f = mine.find((x) => stepKeyOfItem(x) === nx.key) || mine.find((x) => reasonWordOfItem(x)) || null;
  return !(f && reasonWordOfItem(f));
}

export function hereCell(t, data) {
  const { steps } = toolGuideSteps(t, data);
  const cell = { connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'off' };
  for (const st of steps) {
    const k = STEP_PIP[st && st.key];
    if (k) cell[k] = PIP_OF[st.state] || 'unknown';
  }
  let kind = agentKindOf(harnessRowModel(t, data).status, !!(steps[0] && steps[0].state === 'done'));
  if (kind === 'needs-you' && (folderOnlyOnIdleProject(t, data) || quietHere(t, data))) kind = 'off';
  if (kind === 'needs-you' && !Object.values(cell).includes('needs-you')) {
    const nx = nextGuideStep(steps);
    const k = nx ? STEP_PIP[nx.key] : null;
    if (k) cell[k] = 'needs-you';
    else {
      const first = ['connected', 'skills', 'project', 'saved'].find((x) => cell[x] !== 'done');
      if (first) cell[first] = 'needs-you';
    }
  }
  if (kind === 'off' && cell.saved === 'done' && !Object.values(cell).includes('off')) cell.connected = 'off';
  // v4.18.0 (P5): no ◆ pip for a harness that is not on this project.
  if (quietHere(t, data)) for (const k of Object.keys(cell)) if (cell[k] === 'needs-you') cell[k] = 'off';
  return cell;
}

/**
 * THE READINESS GRID'S DATA (P6-V12). THIS computer: the four pips read
 * here. ANOTHER computer: only what a save from there PROVES (the part's
 * truth rule): a save there → connected; under the harness's own name →
 * knows this project and saved (the proof); under another name → that save
 * needs you; skills are never known there; no save there → no cell ("—").
 * Returns null before the setup check answers or with no harness.
 */
export function gridModel(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  if (!tools.length) return null;
  const word = o.machineWord || 'computer';
  const groups = physicalOf(data);
  const computers = [{ id: 'here', name: 'This ' + word, here: true }];
  const others = groups.filter((g) => !g.thisComputer);
  others.forEach((g, i) => computers.push({ id: 'c' + i, name: g.name, here: false }));
  const cells = {};
  for (const t of tools) {
    cells[t.id] = { here: hereCell(t, data) };
    const oc = otherComputersOf(t, data);
    others.forEach((g, i) => {
      const c = oc.find((x) => x.name === g.name);
      cells[t.id]['c' + i] = c
        // A save there under another name is that computer's matter (F6):
        // neutral "Saved ‹age› under “main”", never amber (R5, re-audit).
        ? (c.own ? { connected: 'done', skills: 'unknown', project: 'done', saved: 'done', at: c.at }
          : { connected: 'done', skills: 'unknown', project: 'unknown', saved: 'off', under: c.scope || '', at: c.at })
        : null;
    });
  }
  return {
    label: 'Can continue · agent harness × computer',
    computers,
    harnesses: tools.map((t) => ({ id: t.id, name: labelOf(t) })),
    cells,
  };
}

/**
 * ONE ROW PER AGENT HARNESS (the Agent harnesses tab): reason first (the
 * same agentReason as the drawer's checklist), then where it saved; one
 * marker; at most ONE button — "Set it up for me…" for a harness not yet
 * connected here (its fix is not in the needs-you band, which holds only
 * what needs you); a harness that needs you carries none, because its fix
 * is the band's (a fix appears once). The chevron opens its drawer.
 */
export function harnessListRows(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const word = o.machineWord || 'computer';
  return tools.map((t) => {
    const h = harnessRow(t, data, o);
    const proof = proofTimes(t, data);
    const where = [];
    if (proof.at) where.push((o.hereName || 'this ' + word) + ' · ' + (proof.by === 'read' ? READY_WORDS.readShort : READY_WORDS.savedAgo)(fmtAge(proof.at)));
    const reason = h.kind === 'ready' ? '' : agentReason(t, data, o);
    // m3 (audit 2026-12-01): a reason that already says where and when it
    // last saved ("— it last saved 2 months ago on travel-air") is not
    // followed by the same save again (v4.9.0's harnessRow rule, `said`).
    const said = / — it last saved /.test(reason);
    for (const c of otherComputersOf(t, data)) {
      if (said && reason.includes(' on ' + c.name)) continue;
      where.push(c.name + ' · ' + withAge('saved', fmtAge(c.at)) + (c.own ? '' : ' under “' + c.scope + '”'));
    }
    const parts = toolParts(t);
    // Audit A3 (T1): the row's kind and word are harnessState's — ONE word per
    // harness — and a connection proven here is never offered a set-up.
    const st = harnessState(t, data, o);
    const connectable = h.kind === 'off' && st.kind === 'off' && parts.mcp.state !== 'ok' && parts.mcp.state !== 'cant-check';
    return {
      id: 'harness:' + t.id,
      tool: t.id,
      title: h.label,
      meta: [reason, where.join(' · ')].filter(Boolean).join(' — ') || (h.kind === 'ready' ? 'Ready on this ' + word : ''),
      kind: st.kind === 'unknown' ? 'unknown' : h.kind,
      word: st.kind === 'unknown' || st.start === true ? st.word : kindWord(h.kind, h.connected),
      reason,
      // v4.17.0 (A8): connecting is Setup's — a pick has no "Connect…" of its
      // own; its row opens the harness's drawer, whose ONE door is Setup.
      action: null,
      targetId: 'mem-setup-tool-' + t.id,
      removable: h.removable,
    };
  });
}

/** The project's instructions as ONE row (the v4.9.0 card's summary): its
 *  files and route, Copy the instructions on the row, the files in its drawer. */
export function instructionsRow(data, o = {}) {
  const ic = instructionsCard(data, o);
  if (!ic) return null;
  const files = (ic.rows || []).map((r) => r.name).filter(isStr);
  const needs = (ic.rows || []).some((r) => r.kind === 'needs-you');
  return {
    id: 'instructions',
    title: 'This project’s instructions',
    meta: (files.length ? files.join(' · ') + ' · ' : '') + 'carried by the project’s git',
    kind: needs ? 'needs-you' : (ic.rows || []).length && (ic.rows || []).every((r) => r.kind === 'ready') ? 'ready' : 'unknown',
    action: { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } },
    targetId: 'prj-agents-instructions',
    card: ic,
  };
}


/** How old a KEPT setup reading may be and still be drawn as a state (fix
 *  round A, audit M6): older, it says "Open to check" and raises no ◆. */
export const KEPT_READING_FRESH_MS = 24 * 60 * 60 * 1000;

/**
 * Gate final #1 (Home vs Projects) — ONE reading of a project's KEPT setup
 * check, for every surface that draws a project it has not just checked:
 * Home's Agents' brain row and needs list, and the Projects sidebar's row
 * for a project that is not open. `{ state: 'none' | 'old' | 'fresh', count,
 * reasons }`: no reading → none (no count, never a guess); a reading older
 * than a day → old (no ◆); else its needs-you items, counted as Simple counts
 * them. Never throws.
 */
export function keptReadingNeeds(reading, keptAt, now = Date.now(), o = {}) {
  if (!reading || typeof reading !== 'object') return { state: 'none', count: null, reasons: [], rows: [] };
  let items;
  try { items = needsItems(reading, { pro: false, machineWord: 'computer', hereName: o.hereName }); } catch { return { state: 'none', count: null, reasons: [], rows: [] }; }
  const at = typeof keptAt === 'string' ? Date.parse(keptAt) : (typeof keptAt === 'number' ? keptAt : NaN);
  const fresh = Number.isFinite(at) && now - at <= KEPT_READING_FRESH_MS;
  return { state: fresh ? 'fresh' : 'old', count: items.length, reasons: items.map((it) => it.reason), rows: items.map((it) => needHeadline(it, reading, now)) };
}

/**
 * h1 — ONE need as Home says it: "Codex · Instructions old" (the harness and
 * its P7-4 reason word) with "in use on this computer now" / "used ‹age›" —
 * or the item's own sentence when it names no harness (the folder, another
 * copy). Same item, same count: Home's rows ARE needsItems' items.
 */
export function needHeadline(it, data, now = Date.now()) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const t = it && it.tool ? tools.find((x) => x.id === it.tool) : null;
  const m = /^fix:(\d+)$/.exec(String((it && it.id) || ''));
  const toFix = Array.isArray(data && data.toFix) ? data.toFix.filter(Boolean) : [];
  const f = m ? toFix[Number(m[1])] : null;
  const word = f ? reasonWordOfItem(f) : null;
  const use = t && t.use && typeof t.use === 'object' ? t.use : null;
  const live = !!(use && use.inUseNow === true);
  return {
    title: t && word ? labelOf(t) + ' · ' + word : (it && it.reason) || '',
    needId: it && isStr(it.id) ? it.id : null,
    tool: t ? t.id : null,
    // Fix round 2 (H8/E1): Home folds a backup-driven need into its Backup row.
    kind: f && isStr(f.kind) ? f.kind : null,
    computerName: f && isStr(f.computerName) ? f.computerName : null,
    // F45: WHICH computer, by its key: a name can differ between two projects, or be nobody's yet.
    computer: f && isStr(f.computer) ? f.computer : null,
    live,
    use: live ? 'in use on this computer now' : useWords(use, now) ? useWords(use, now) + ' on this computer' : '',
  };
}

/**
 * THE NEEDS-YOU ITEMS (band 3): ONE PER PROBLEM, reason first, exactly ONE
 * fix. Built from the SAME to-fix lines the v4.9.0 notices said (every
 * warning keeps its words — never-hide), another copy of the project, the
 * project's folder when it is not set (v4.19.0 §10: never a missing first
 * save), plus the page's own (`o.extra`, e.g. the read-first documents over
 * budget).
 *   · A line with no press of its own gets "Open its steps" (its drawer); a
 *     line with neither stays a notice on its tab (`o.rest` collects it).
 *   · ANOTHER COMPUTER'S line (a save there under another name) is never a
 *     needs-you item of THIS computer (F6, v4.9.0 M4): it is a neutral notice
 *     (`o.rest`), and it never takes the place of this computer's own item.
 *   · THE FOLDER IS ONE PROBLEM (S3): with no folder set, ONE item "This
 *     project's folder is not set on this ‹Mac›." — never a copy per harness.
 *   · A detail never repeats its reason.
 * Each item names the harnesses it is about (`tools`), so every harness that
 * needs you is named by an item, and no item names one that does not.
 */
function allNeedsItems(data, o = {}) {
  const out = [];
  const word = o.machineWord || 'computer';
  const pro = !!o.pro;
  const rest = Array.isArray(o.rest) ? o.rest : [];
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const named = new Set();
  const push = (it) => {
    const detail = detailBeyond(it.reason, it.detail);
    out.push({ ...it, detail, tools: it.tools || [] });
    for (const id of it.tools || []) named.add(id);
  };
  if (data) {
    const ns = toFixNotices(data, pro, { lines: false, machineWord: word, names: o.names || null });
    ns.forEach((n) => {
      const i = Number.isInteger(n.index) ? n.index : 0;
      if (n.elsewhere) { rest.push(n); return; }
      const t = n.tool ? tools.find((x) => x.id === n.tool) : null;
      const first = (n.actions || []).find((a) => !(a.attrs && a.attrs['data-setup-act'] === 'tool-open')) || null;
      const fix = first || (t ? { label: 'Open its steps', attrs: { 'data-prj-act': 'harness-open', 'data-tool': t.id } } : null);
      if (!fix) { rest.push(n); return; }
      push({ id: 'fix:' + i, icon: n.kind === 'wrong-scope' ? 'handoff' : 'harness', reason: n.title, detail: n.line, fix, tool: n.tool || null, tools: n.tool ? [n.tool] : [] });
    });
    copyNotices(data, { machineWord: word }).forEach((n, i) => {
      push({ id: 'copy:' + i, icon: 'project', reason: n.title, detail: n.line, fix: n.actions[0], tool: null, tools: [] });
    });
    const folderless = [];
    const saves = [];
    for (const t of tools) {
      if (named.has(t.id)) continue;
      const h = harnessRow(t, data, o);
      if (h.kind !== 'needs-you') continue;
      const card = agentChecklist(t, data, { machineWord: word, simple: !pro });
      const line = card.items.find((x) => x.next) || card.items.find((x) => x.action) || null;
      // The folder is not set: the project's problem, said once below.
      if (!data.repo && line && line.key === 'instructions' && line.state === 'wait') { folderless.push(t.id); continue; }
      // The line's own press — the instructions line's is its pair's first,
      // Copy the instructions — else its drawer.
      const own = line && (line.action || (Array.isArray(line.actions) && line.actions[0])) || null;
      const fix = own ? { label: own.label, attrs: own.attrs }
        : { label: 'Open its steps', attrs: { 'data-prj-act': 'harness-open', 'data-tool': t.id } };
      saves.push({ id: 'save:' + t.id, icon: 'harness', // Gate 9: lowercase after the colon ("Antigravity: its skills…").
      reason: h.label + ': ' + card.reason.replace(/\.$/, '').replace(/^(?!The Curator|GitHub|Claude|AGENTS|CLAUDE)([A-Z])(?=[a-z])/, (c) => c.toLowerCase()), detail: line ? line.reason : '', fix, tool: t.id, tools: [t.id] });
    }
    // Resumes, proven by its save (owner, 2026-12-02): a harness that
    // resumes although its instructions can't be checked (the folder is not
    // set) names no item — but the folder is still the project's ONE
    // needs-you item, so it is said even when no harness needs you for it,
    // and whatever a harness's next step is (R4, re-audit: one named by a
    // to-fix line of its own still waits on the folder for its instructions).
    const unchecked = data.repo ? [] : tools.filter((t) => toolGuideSteps(t, data).steps.some((x) => x.key === 'block' && (x.state === 'wait' || x.why === 'no-folder')));
    if (folderless.length || unchecked.length) {
      const cands = repoCandidatesOf(data);
      const files = [];
      for (const t of tools) { const f = effectiveFile(t); if (isStr(f) && !files.includes(f)) files.push(f); }
      // E4 (fix round 2): the computer by its friendly name ("on Mac mini") when known.
      push({ id: 'folder', icon: 'project', reason: 'This project’s folder is not set ' + (isStr(o.hereName) && o.hereName ? 'on ' + o.hereName : 'on this ' + word) + '.',
        detail: 'So The Curator can’t check ' + (files.length ? namesList(files) : 'its instruction files') + ' there.'
          + (cands.length === 1 ? ' Found: ' + cands[0].display + '.' : ''),
        fix: cands.length === 1
          ? { label: 'Use ' + cands[0].display, attrs: { 'data-setup-act': 'use-repo', 'data-path': cands[0].path } }
          : { label: 'Set the folder…', attrs: { 'data-setup-act': 'choose-repo' } },
        tool: null, tools: folderless });
    }
    saves.forEach(push);
  }
  for (const x of Array.isArray(o.extra) ? o.extra : []) if (x && isStr(x.reason) && x.fix) push(x);
  return out;
}

// Fix round B (gate #2): a press appears ONCE per view. A later row whose
// fix is the same press as an earlier row's (two harnesses that both need
// Copy the instructions) opens its own harness's steps instead. Run on each
// list AFTER the in-use split, so a not-in-use row never takes a press from
// a row that is shown as a need.
function onePressEach(list) {
  const seen = new Set();
  return list.map((it0) => {
    const it = { ...it0 };
    const k = fixKey(it.fix);
    if (k && seen.has(k) && it.tool) it.fix = { label: 'Open its steps', attrs: { 'data-prj-act': 'harness-open', 'data-tool': it.tool } };
    else if (k) seen.add(k);
    return it;
  });
}

/**
 * C-3 (owner, 2026-12-03) — IS THIS HARNESS IN USE ON THIS COMPUTER? The
 * server decides (`tools[i].use.inUse`, src/brain/in-use.js: used within
 * 14 days, saved this project here within 30, or added here through the
 * app); this only reads it. `null` when the payload carries no verdict (an
 * older server or a kept reading from before v4.12.0): the item is then
 * treated as in use, as it was before — never a need silently demoted on
 * data the app does not have.
 */
export function toolInUse(t) {
  const u = t && t.use;
  return u && typeof u === 'object' && typeof u.inUse === 'boolean' ? u.inUse : null;
}

/** An item is in use when it names no harness (a project-level need: the
 *  folder, another copy, the page's own) or when ANY harness it names is. */
export function itemInUse(it, data) {
  // v4.14.2: the project's FOLDER is a need only for a project in use on this
  // computer (C-3, by this project's own evidence: a call naming it in 14 days,
  // a save of it from here in 30, or added here) — an open connection counts
  // on every project, so it is not evidence here. `projectUse` is the server's
  // (setup.js attachInUse); absent (an older reading) = the per-harness rule below.
  if (it && it.id === 'folder' && data && data.projectUse && typeof data.projectUse.inUse === 'boolean') return data.projectUse.inUse;
  // (no projectUse — a reading kept by v4.14.1 or older: the per-harness rule below, as before)
  const ids = Array.isArray(it && it.tools) ? it.tools.filter(isStr) : [];
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  // v4.18.0 (P5): a folder item naming no harness (none is on this project yet)
  // follows every harness listed, as the per-harness rule always did.
  if (!ids.length && it && it.id === 'folder' && tools.length) return tools.some((t) => toolInUse(t) !== false);
  if (!ids.length) return true;
  return ids.some((id) => toolInUse(tools.find((t) => t.id === id)) !== false);
}

/**
 * THE ONE COUNT (C-3). The needs-you items of harnesses IN USE on this
 * computer — Home's list, the rail's Home ◆, the project sidebar's ◆, the
 * header's "N need a step" and Next session's needs home all count THIS and
 * nothing else. Its exact complement is setUpLaterItems (same `o`): no item
 * is in both, none in neither (scripts/test-in-use-count.js).
 */
export function needsItems(data, o = {}) {
  // The folder item names only the harnesses in use here: a project in use
  // does not make its idle harnesses need you (v4.14.2).
  const inUseOnly = (it) => {
    if (it.id !== 'folder' || !Array.isArray(it.tools)) return it;
    const ts = ((data && data.tools) || []);
    return { ...it, tools: it.tools.filter((id) => toolInUse(ts.find((t) => t && t.id === id)) !== false) };
  };
  return onePressEach(allNeedsItems(data, o).filter((it) => itemInUse(it, data)).map(inUseOnly));
}

/**
 * SET UP LATER (C-3): the same problems of harnesses NOT in use here —
 * never hidden (never-hide), never a ◆, never on Home or a badge. Each
 * carries "I use it" (`PUT /api/setup/tools`), which brings its ◆ back.
 */
export function setUpLaterItems(data, o = {}) {
  return onePressEach(allNeedsItems(data, o).filter((it) => !itemInUse(it, data)));
}


/**
 * NEXT SESSION'S ORDER of the harnesses that need you (v4.11.1, B): the ids
 * in the order needsItems names them — the order of Projects › Next
 * session's needs-you band, so the Connect drawer lists them the same way
 * (one order, never a second). Pass the same `o` the band passes.
 */
export function needOrderIds(data, o = {}) {
  const ids = [];
  for (const it of needsItems(data, o)) for (const id of it.tools || []) if (isStr(id) && !ids.includes(id)) ids.push(id);
  return ids;
}

/** Each harness on this project → its state on this computer (harnessState): the Connect drawer's markers. */
export function harnessStates(data, o = {}) {
  const out = new Map();
  for (const t of ((data && data.tools) || [])) if (t && isStr(t.id)) out.set(t.id, harnessState(t, data, o));
  return out;
}

/**
 * The Connect an agent harness drawer's STATE LINE (v4.11.1, B; picture c2):
 * a marker and one line from the same states the list draws.
 */
export function connectStateLine(data, o = {}) {
  const st = [...harnessStates(data, o).values()];
  const need = st.filter((x) => x.kind === 'needs-you').length;
  const ready = st.filter((x) => x.kind === 'ready').length;
  if (!st.length) return { marker: { kind: 'off', word: 'Not yet' }, line: 'No agent harness on this project yet' };
  const res = ready ? ready + ' can continue' : '';
  if (need) return { marker: { kind: 'needs-you', word: 'Needs you' }, line: [need + (need === 1 ? ' needs you' : ' need you'), res].filter(Boolean).join(' · ') };
  // v4.11.2 (gate F5): the line says it ("2 resume"); the word is for a screen reader.
  if (ready) return { marker: { kind: 'ready', word: 'Can continue', solo: true }, line: res };
  // v4.15.0 (v4.14.2 re-audit LOW 1): a harness that is connected here but waits only
  // for the folder of a project not in use here IS set up — "None set up" would be untrue.
  const idle = st.filter((x) => x.kind === 'off' && x.word === 'Folder not set').length;
  const word = o.machineWord || 'computer';
  if (idle) {
    const rest = st.length - idle;
    const parts = [idle === 1 ? '1 is connected, waiting for the project’s folder' : idle + ' are connected, waiting for the project’s folder'];
    if (rest) parts.push(rest + ' not set up on this ' + word + ' yet');
    return { marker: { kind: 'off', word: 'Not yet' }, line: parts.join(' · ') };
  }
  return { marker: { kind: 'off', word: 'Not yet' }, line: 'None set up on this ' + word + ' yet' };
}

/** A needs-you item's detail without the sentences that only repeat its reason. */
export function detailBeyond(reason, detail) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[“”"’'‘]/g, '').replace(/[.!?\s]+$/, '').replace(/\s+/g, ' ').trim();
  const r = norm(reason);
  let d = String(detail || '').replace(/\s+/g, ' ').trim();
  while (d) {
    const [first, after] = firstSentence(d);
    const f = norm(first);
    if (!f || !r.includes(f)) break;
    d = after.trim();
  }
  return d;
}

/**
 * Fix round B (gate #3) — THE INSTRUCTIONS DRAWER'S LINE, counted truthfully
 * by state: "1 old · 1 missing", "2 current" — never "0 of 2 current" when a
 * file is missing rather than old.
 */
export function instructionsCountLine(files) {
  const order = ['current', 'old', 'missing', 'no instructions', 'another project', 'not checked'];
  const by = new Map();
  for (const f of Array.isArray(files) ? files : []) {
    const w = f && f.kind === 'ready' ? 'current' : String((f && f.word) || 'not checked').replace(/ · still works$/, ''); // a count only counts; the row says "still works"
    by.set(w, (by.get(w) || 0) + 1);
  }
  // Second review 14: every file in ONE state that is not "current" and the head already names it ("No instructions"):
  // "2 no instructions" said it twice. Say where instead.
  if (by.size === 1 && !by.has('current')) { const n = [...by.values()][0]; return n === 1 ? 'in this file' : n === 2 ? 'in both files' : 'in all ' + fmtCount(n) + ' files'; }
  return [...by.entries()].sort((a, b) => (order.indexOf(a[0]) + 99 * (order.indexOf(a[0]) < 0)) - (order.indexOf(b[0]) + 99 * (order.indexOf(b[0]) < 0)))
    .map(([w, n]) => fmtCount(n) + ' ' + w).join(' · ');
}

/** The newest note's harness, age and computer, as the sentence says them. */
export function noteWhoWhenWhere(newest, o = {}) {
  if (!newest) return null;
  const who = (isStr(newest.harnessLabel) && newest.harnessLabel) || (isStr(newest.harness) && newest.harness) || 'an agent harness';
  const age = Number.isFinite(o.seconds) ? fmtAge(Date.now() - o.seconds * 1000) : null;
  const where = o.here === true ? 'on this ' + (o.machineWord || 'computer') : isStr(o.where) ? 'on ' + o.where : '';
  return { who, age, where };
}

/**
 * THE NOTE'S SECTIONS (Now, P6-V11): the readable note in two columns —
 * "Where things stand" on the left, "Next steps" and "Open questions" on the
 * right — and every other part folded as "N more parts". Split on the
 * store's own `## ` headings; a note without them is one column. Pure.
 */
export const NOTE_MAIN = Object.freeze(['where things stand']);
export const NOTE_SIDE = Object.freeze(['next steps', 'open questions', 'open question']);
export function noteSections(markdown) {
  const text = String(markdown || '');
  const parts = [];
  let lead = '';
  let cur = null;
  for (const line of text.split('\n')) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) { cur = { heading: m[1], body: '' }; parts.push(cur); continue; }
    if (cur) cur.body += line + '\n'; else lead += line + '\n';
  }
  const key = (p) => p.heading.toLowerCase().replace(/[^a-z ]+/g, '').trim();
  const main = parts.filter((p) => NOTE_MAIN.includes(key(p)));
  const side = parts.filter((p) => NOTE_SIDE.includes(key(p)));
  const more = parts.filter((p) => !main.includes(p) && !side.includes(p));
  if (!main.length && !side.length) return { lead: '', main: [{ heading: '', body: text }], side: [], more: [] };
  return { lead: lead.trim(), main, side, more };
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUND 3 (P7, owner-approved 2026-12-02): Next session · Agent harnesses ·
// What they read. The words and states below are decided ONCE here; page.js
// draws them; views/memory.js gathers the state.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * P7-4 — THE REASON WORD of a to-fix item, by its kind (the server's closed
 * set, src/brain/setup-check.js). The EFFECT, never the cause ("Saves under
 * another name"; "under “main”" is the detail line). Every HARNESS-level kind
 * has a word from shared/status.js NEEDS_REASONS. The PROJECT-level kinds
 * that name no harness (the project line's git state, a newer note waiting
 * in Sync) draw no marker on a pick or a cell: their row in "Before your next
 * session" says the full sentence, so they map to null here.
 */
export const REASON_OF_KIND = Object.freeze({
  bridge: 'Not connected',
  'bridge-file': 'Not connected',
  // v4.17.0 (owner rule A9): the server's only skills to-fix is a MISSING
  // skill; an older shipped copy is an optional update, never ◆ ("Skills old" retired).
  skills: 'No skills',
  'block-missing': 'No instructions',
  'block-wrong': 'Wrong project',
  'block-cap': 'Instructions cut off',
  'block-outdated': 'Instructions old',
  // The Setup release (contract §5.3, O6): an EARLIER shipped block reads
  // "Update available" — optional, never ◆, never a need, so no reason word.
  'block-update-ready': null,
  'wrong-scope': 'Saves under another name',
  'repo-missing': 'Folder not set',
  'marker-missing': 'No instructions',
  'marker-wrong': 'No instructions',
  'marker-uncommitted': null,
  // v4.21.0 (F4): the project's own earlier name in its folder: an optional update (agents still find it), never a need.
  'block-old-name': null,
  'marker-old-name': null,
  'marker-unpushed': null,
  'sync-incoming': null,
});
export function reasonWordOfItem(f) {
  const k = String((f && f.kind) || '');
  // v4.19.0 (F24): the word is the server's one answer (setup-check.js skillsAnswer), carried by the item; never worked out here.
  if (k === 'skills') return f && isStr(f.word) && f.word ? f.word : SKILLS_WORDS.missing;
  return Object.prototype.hasOwnProperty.call(REASON_OF_KIND, k) ? REASON_OF_KIND[k] : null;
}

/** The step a harness is on → its reason word, when no to-fix item names one. */
const STEP_REASON = Object.freeze({ mcp: 'Not connected', skills: 'No skills', block: 'No instructions' });

/**
 * ONE harness's state on THIS computer, said as a marker: { kind, word }.
 *   ready     → Resumes (the "Resumes, proven by its save" rule: harnessRow's
 *               kind, from setup-step.js agentKindOf — ONE place)
 *   needs-you → a reason word (the to-fix item of the step it is on, else the
 *               step's own word; the folder not set → Folder not set)
 *   off       → Ready to start (v4.19.0 §10: nothing missing, not read or
 *               saved here yet) / Not connected / Not set up
 *   unknown   → Connected · entry not found (v4.13.0, owner T1): no settings
 *               entry found, but the connection is PROVEN here
 *               (connectionProvenHere) — never "Not connected", never ◆
 */
export function harnessState(t, data, o = {}) {
  const h = harnessRow(t, data, o);
  if (h.kind === 'ready') return { kind: 'ready', word: 'Can continue' };
  // v4.17.1 (owner A32): no entry found and no call for 3 days — it LOST its
  // connection: the need Setup shows, in its words, with its door (Setup ›
  // Connect › this harness). On every project, like Setup (per computer).
  // v4.18.0 (P5): not on this project comes first — no connection or skills notice for it here.
  if (h.notUsedHere || (connectionLostHere(t) && notOnProject(t, data))) return { kind: 'off', word: NOT_USED_HERE_WORD };
  if (t && t.hiddenHere === true) return { kind: 'off', word: HIDDEN_HERE_WORD };
  if (h.status === 'start') return { kind: 'off', word: READY_WORDS.state, start: true };
  // Used on another computer only, and a part is missing here: that part's word, never ◆ (P12).
  if (h.elsewhereOnly) {
    const nx = nextGuideStep(toolGuideSteps(t, data).steps);
    return { kind: 'off', word: nx && nx.key === 'block' && (nx.state === 'wait' || nx.why === 'no-folder') ? 'Folder not set' : nx && nx.key === 'mcp' ? 'Not connected' : 'Not set up' };
  }
  if (connectionLostHere(t)) return { kind: 'needs-you', word: LOST_WORD, lost: true };
  if (h.idleFolder) return { kind: 'off', word: 'Folder not set' };
  if (h.kind === 'off') {
    // v4.19.1 (F36): without an entry of its own, the word is the ONE answer Setup's line gives too.
    const ne = h.connected ? null : noEntryState({ appOnly: isAppOnly(t), calls: connectionProvenHere(t) });
    return ne || { kind: 'off', word: h.connected ? 'Not set up' : 'Not connected' };
  }
  if (h.kind !== 'needs-you') return { kind: h.kind, word: undefined };
  const { steps } = toolGuideSteps(t, data);
  const nx = nextGuideStep(steps);
  const mine = itemsHere(t, data);
  const f = (nx ? mine.find((x) => stepKeyOfItem(x) === nx.key) : null) || mine.find((x) => reasonWordOfItem(x)) || null;
  const w = f ? reasonWordOfItem(f) : null;
  if (w) return { kind: 'needs-you', word: w };
  if (nx && nx.key === 'block' && (nx.state === 'wait' || nx.why === 'no-folder')) return { kind: 'needs-you', word: 'Folder not set' };
  const sa = nx && nx.key === 'skills' && t && t.skills && t.skills.answer && isStr(t.skills.answer.word) ? t.skills.answer.word : null;
  return { kind: 'needs-you', word: sa || (nx && STEP_REASON[nx.key]) || 'Needs you' };
}

/**
 * v4.19.1 (F47): where a harness's state word leads in Setup: the step it is
 * on, at exactly this harness. null for a plain fact, and for a harness that
 * is not on this project (nothing here waits for it). Pure.
 */
export function harnessDoor(t, data, st, part) {
  if (!t || !st || !st.word || notOnProject(t, data)) return null;
  const nx = part ? null : nextGuideStep(toolGuideSteps(t, data).steps);
  return stateFix(st.word, { domain: data && data.domain, project: data && data.project, harness: t.id, part: part || (nx ? { mcp: 'connect', skills: 'skills', block: 'instructions' }[nx.key] : null) });
}

/**
 * v4.21.0 (owner H4, orchestrator decision 1): THE SAME FIX NEVER TWICE. When a
 * harness's next step is its skills or its instruction file, and that folder or
 * file has its own row under "Instructions and skills", the fix (the action chip)
 * lives ONLY on that row: the harness's row keeps its state mark and reason word,
 * with no chip and no repeated sentence. Pure.
 */
export function fixLivesOnThing(t, data) {
  if (!t) return false;
  const nx = nextGuideStep(toolGuideSteps(t, data).steps);
  const key = nx && nx.key;
  if (key === 'skills') return t.id === 'claude-desktop' || isStr(skillsFolderOf(t)) || !!(t.skillsTarget && isStr(t.skillsTarget.path));
  // Its instruction file has a row — or, with no folder set, the one "Project folder" row does (Set folder lives there).
  if (key === 'block') return isStr(effectiveFile(t));
  return false;
}

/** T1: connectionProvenHere lives in setup-step.js (ONE test, re-exported here). */
export { connectionProvenHere };

/** Is this harness connected only through the Claude app's file (setup-check `appOnly`)? */
export function isAppOnly(t) {
  const b = t && ((t.parts && t.parts.mcp) || t.bridge);
  return !!(b && typeof b === 'object' && (b.appOnly === true || ['not connected in the terminal', 'connected in the Claude app only'].includes(b.word)));
}

/**
 * v4.19.0 (contract §10, pictures 12 to 12c): the ONE line under a harness that
 * lacks nothing here — the newer of "read the project 5 min ago" and "saved
 * 20 min ago", or what starts it. '' when a part is missing. Pure.
 */
export function proofLine(t, data, now = Date.now()) {
  const p = projectProof(t, data);
  if (p.state === 'ready') return READY_WORDS.sayContinue;
  if (p.state !== 'can-continue' || !p.at) return '';
  return (p.by === 'read' ? READY_WORDS.readShort : READY_WORDS.savedAgo)(fmtAge(p.at, now));
}

/** "12 min ago" → "12 min" (a cell's figure; the column says what it is). */
const shortAge = (at) => String(fmtAge(at) || '').replace(/ ago$/, '');

/**
 * WHO PICKS IT UP ON THIS COMPUTER (P7-1, the handoff picture's right half):
 * one pick per agent harness, its state from harnessState (the same words as
 * the steps table's last column and the drawer); Pro adds its last save
 * from here. A harness not connected here carries a quiet "Connect…".
 */
export function harnessPicks(data, o = {}) {
  // C-3: "Picks it up on this computer" lists the harnesses IN USE here; a
  // harness not in use is said once, on Agent harnesses' Set up later.
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id) && toolInUse(t) !== false);
  return tools.map((t) => {
    const st = harnessState(t, data, o);
    const use = t.use && typeof t.use === 'object' ? t.use : null;
    return {
      id: t.id,
      mono: monogram(t.id, rowLabelOf(t)),
      name: rowLabelOf(t),
      // v4.13.0 (m3): the same presence word in both modes — "open now",
      // "used ‹age›"; "in use now" is the live mark (one meaning per word).
      sub: (use && use.inUseNow === true) ? '' : proofLine(t, data) || presenceWord(use, Date.now()),
      kind: st.kind,
      word: st.word,
      door: harnessDoor(t, data, st),
      tip: st.tip || null,
      // ONE live word (one meaning per word): "in use now" only from the
      // server's inUseNow — a tool call within 10 minutes on this computer.
      live: !!(use && use.inUseNow === true),
      // v4.17.0 (A8): connecting is Setup's — a pick has no "Connect…" of its
      // own; its row opens the harness's drawer, whose ONE door is Setup.
      action: null,
      openId: 'harness:' + t.id,
      targetId: 'prj-pick-' + t.id.replace(/[^A-Za-z0-9_-]/g, '-'),
    };
  });
}

/** P7-7 — the steps table's four checks: the columns ARE the legend. */
export const STEP_COLUMNS = Object.freeze([
  Object.freeze({ id: 'connected', label: 'Connected', sub: 'its settings file' }),
  Object.freeze({ id: 'curator', label: 'Knows The Curator', sub: 'skills folder' }),
  Object.freeze({ id: 'project', label: 'Knows this project', sub: 'its instruction file' }),
  Object.freeze({ id: 'saved', label: 'Last read or save', sub: 'of this project, here' }),
]);

/**
 * v4.21.0 (owner H4, design B): the TABLE shows only what belongs to a harness —
 * its connection and its last read or save here (other computers join as columns).
 * Its skills folder and its instruction file are said ONCE, on their own rows under
 * "Instructions and skills" (agentsPanel), never again in a column per harness.
 * The drawer keeps all four checks (STEP_COLUMNS).
 */
export const TABLE_COLUMNS = Object.freeze(STEP_COLUMNS.filter((c) => c.id === 'connected' || c.id === 'saved'));

/**
 * v4.21.0 (owner H4): an instruction file's state as a MARKER — the same words as a
 * skills folder ("Up to date" for a fact that holds), never "current". The table's
 * file words (fileWord) stay for Setup and the drawer. Pure.
 *   f = { kind, word } from instructionFiles → { kind, word, note }
 */
export function fileMark(f) {
  const w = String((f && f.word) || '').toLowerCase();
  const k = f && f.kind;
  if (w === 'folder not set') return { kind: k === 'needs-you' ? 'needs-you' : 'off', word: 'Folder not set', note: '' };
  if (k === 'ready') return w === 'your own instructions' ? { kind: 'ready', word: 'Changed', note: 'your own instructions' }
    : { kind: 'ready', word: 'Up to date', note: /your edits/.test(w) ? 'with your edits' : '' };
  if (k === 'update') return { kind: 'update', word: 'Update available', note: 'still works' };
  if (k === 'needs-you') return { kind: 'needs-you', word: w === 'old' ? 'Instructions old' : w === 'another project' ? 'Wrong project' : 'No instructions', note: w === 'missing' ? 'the file is missing' : '' };
  if (k === 'off') return { kind: 'off', word: 'Not yet', note: '' };
  return { kind: 'unknown', word: 'Not checked here', note: '' };
}

/** An instruction file's word (current · current + your edits · old · …). */
export function fileWord(rec) {
  if (!rec) return { kind: 'unknown', word: 'not checked' };
  if (!rec.present) return { kind: 'needs-you', word: 'missing' };
  if (!rec.hasBlock) return { kind: 'needs-you', word: 'no instructions' };
  if (rec.wrongProject) return { kind: 'needs-you', word: 'another project' };
  // v4.18.0 (P9, one classifier — setup-check.js classifySection — every surface
  // takes its word): the person's own section is nothing to do; an earlier
  // section the app wrote is the quiet "Update available · still works" (A9/A30), never ◆.
  if (rec.blockState === 'custom') return { kind: 'ready', word: 'your own instructions' };
  if (!rec.current && rec.updateReady === true) return { kind: 'update', word: SKILLS_UPDATE_WORD };
  if (!rec.current) return { kind: 'needs-you', word: 'old' };
  return { kind: 'ready', word: rec.edited === true ? 'current + your edits' : 'current' };
}

/**
 * ONE ROW of the steps table for a harness on THIS computer: each check from
 * the guide's own step (setup-step.js toolGuideSteps — the steps the drawer
 * and the checklist read), the outcome from harnessState.
 *   cell { kind, text?, line?, unseen? } — a needs-you cell says the reason
 *   in a word ("old", "another name"); a check that can't be read here is the
 *   static can't-be-seen glyph, never the loading arc.
 */
export function stepsRow(t, data, o = {}) {
  const { steps } = toolGuideSteps(t, data);
  const by = Object.fromEntries(steps.map((x) => [x.key, x]));
  const mine = itemsHere(t, data);
  const itemOf = (key) => mine.find((f) => stepKeyOfItem(f) === key) || null;
  const st = harnessState(t, data, o);
  // v4.12.1 fix round 1 (audit F8): EVERY "can't check here" cell is a marker
  // + ⓘ with its why — not only the skills column (N-7).
  const whyTip = (x, col, more) => ({ id: 'prj-st-why-' + String(t.id).replace(/[^A-Za-z0-9_-]/g, '-') + (col === 'curator' ? '' : '-' + col),
    text: [sentenceCase(WHY_CANT[x.why] || (x.why && !/^[a-z]+(-[a-z]+)+$/.test(x.why) ? x.why : 'not readable from here')), more || ''].filter(Boolean).join(' ') });
  const cellOf = (x, f, ok, extra = {}, col = '') => {
    if (x && x.state === 'cant' && col && !extra.tip) extra = { ...extra, tip: whyTip(x, col) };
    if (!x) return { kind: 'unknown', text: 'unknown' };
    if (x.state === 'done') return { kind: 'ready', ...ok };
    if (x.state === 'fix') return { kind: 'needs-you', text: f ? String(reasonWordOfItem(f) || 'needs a fix').toLowerCase() : 'needs a fix', ...extra };
    if (x.state === 'cant' || x.state === 'optional' || x.state === 'skip') return { kind: 'unknown', unseen: x.state === 'cant', text: x.state === 'skip' ? 'not used' : x.state === 'optional' ? 'not known' : 'can’t check here', ...extra };
    if (x.state === 'wait') return { kind: st.kind === 'needs-you' && st.word === 'Folder not set' ? 'needs-you' : 'off', text: 'folder not set', ...extra };
    return { kind: 'off', text: 'not yet', ...extra };
  };
  const file = effectiveFile(t);
  const rec = ((t.block && t.block.files) || []).find((f) => f && f.name === file) || null;
  const fw = fileWord(rec);
  const sf = itemOf('save');
  const proof = proofTimes(t, data);
  const cells = {
    connected: cellOf(by.mcp, itemOf('mcp'), {}, {}, 'connected'),
    // H10 (fix round 2): "can't check here" says why — and, when the harness
    // resumes anyway, why that still holds (resuming needs its save from
    // here, its connection and current instructions, not a readable skills
    // folder), so Pro's table never reads as contradicting Simple's ✓ Resumes.
    // v4.12.1 (N-7, owner 2026-12-05): the why is the cell's ⓘ, never prose
    // in the cell — the marker says "can’t check here", the ⓘ the sentence.
    curator: by.skills && by.skills.state === 'cant'
      ? cellOf(by.skills, itemOf('skills'), {}, { ...(t.id === 'claude-desktop' && t.skillsTarget && t.skillsTarget.accountHeld ? { text: CLAUDE_APP_NO_COPY_WORD.toLowerCase() } : {}), tip: { id: 'prj-st-why-' + String(t.id).replace(/[^A-Za-z0-9_-]/g, '-'),
        text: [sentenceCase(by.skills.why || 'not readable from here'), st.kind === 'ready' ? 'It can still continue: it ' + (proof.by === 'read' ? 'read the project' : 'saved from') + ' here.' : ''].filter(Boolean).join(' ') } })
      // v4.17.0 (A9): an older shipped copy is a ✓ with the quiet line, in both layouts.
      // v4.19.0: ONE marker and one wording for it on every surface — the quiet ↑ "Update available", the versions under it.
      : skillsUpdateOf(t).optional && by.skills && by.skills.state === 'done' ? { kind: 'update', text: 'Update available', ...(skillsVersionWords(t) ? { line: skillsVersionWords(t) } : {}) }
      : cellOf(by.skills, itemOf('skills'), {}, {}, 'curator'),
    project: by.block && by.block.state === 'fix' && rec
      ? { kind: 'needs-you', text: fw.kind === 'needs-you' ? fw.word : 'needs a fix', line: file }
      : cellOf(by.block, itemOf('block'), { line: file + (fw.kind === 'ready' ? ' · ' + fw.word : '') }, { line: file }, 'project'),
    saved: by.save && by.save.state === 'fix' && sf
      ? { kind: 'needs-you', text: 'another name', line: [isStr(sf.at) ? shortAge(sf.at) + ' ago' : '', isStr(sf.scope) ? 'under “' + sf.scope + '”' : ''].filter(Boolean).join(', ') }
      : by.save && by.save.state === 'done' && proof.at ? { kind: 'ready', text: shortAge(proof.at), line: proof.by === 'read' ? 'read' : 'saved' }
        : cellOf(by.save, sf, {}, {}, 'saved'),
  };
  // T1: a connection proven here with no entry found — the Connected cell
  // says so with its ⓘ, never "not yet" (its marker the same grey unknown).
  if (st.tip === 'projects.entry-not-found' && cells.connected.kind !== 'ready' && cells.connected.kind !== 'needs-you') {
    cells.connected = { kind: 'unknown', text: 'entry not found', tip: { id: 'prj-st-enf-' + String(t.id).replace(/[^A-Za-z0-9_-]/g, '-'), key: 'projects.entry-not-found' } };
  }
  if (t && t.hiddenHere === true) cells.connected = { kind: 'off', text: HIDDEN_HERE_WORD };
  // F36: the same word as everywhere for a harness named only in the Claude app's file.
  if (isAppOnly(t) && cells.connected.kind === 'off') cells.connected = { kind: 'off', text: st.kind === 'off' && st.word !== NOT_USED_HERE_WORD ? st.word : noEntryState({ appOnly: true }).word };
  // The step it is on carries the amber (as hereCell did for the grid): a
  // harness that needs you never shows its outcome amber over grey cells.
  if (st.kind === 'needs-you' && !Object.values(cells).some((c) => c.kind === 'needs-you')) {
    const nx = nextGuideStep(steps);
    const col = nx ? { mcp: 'connected', skills: 'curator', block: 'project' }[nx.key] : null;
    if (col) cells[col] = { ...cells[col], kind: 'needs-you', unseen: false, text: String(st.word || 'needs you').toLowerCase() };
  }
  // v4.17.0 (Pro's table INSTEAD of the grid): a harness not in use here is
  // never ◆ in Pro either — the grid's C-3 rule ("Set up later", grey).
  if (toolInUse(t) === false) {
    for (const k of Object.keys(cells)) if (cells[k] && cells[k].kind === 'needs-you') cells[k] = { ...cells[k], kind: 'off' };
    const end = st.kind === 'needs-you' ? { kind: 'off', word: st.word === 'Folder not set' ? 'Folder not set' : 'Not set up' } : st;
    return withDoors({ id: 'harness:' + t.id, tool: t.id, name: labelOf(t), cells, end }, t, data);
  }
  // v4.18.0 (P10, owner: never the same information twice): the row already
  // shows every fact the harness reader holds and carries its own Fix in Setup,
  // so it opens nothing and draws no ›. "Who can continue" keeps the reader.
  return withDoors({ id: 'harness:' + t.id, tool: t.id, name: labelOf(t), cells, end: st }, t, data);
}

/** v4.19.1 (F47): each check of a row, and its outcome, that has a fix in Setup carries its door there (an optional update also on a harness that is not on this project). */
const PART_OF_COLUMN = Object.freeze({ connected: 'connect', curator: 'skills', project: 'instructions' });
function withDoors(row, t, data) {
  const key = 'prj-st-door-' + String(t.id).replace(/[^A-Za-z0-9_-]/g, '-');
  const off = notOnProject(t, data);
  for (const [col, part] of Object.entries(PART_OF_COLUMN)) {
    const c = row.cells[col];
    if (!c || !['needs-you', 'off', 'update'].includes(c.kind) || (off && c.kind !== 'update')) continue;
    const door = stateFix(c.text, { domain: data && data.domain, project: data && data.project, harness: t.id, part });
    if (door) row.cells[col] = { ...c, door, doorId: key + '-' + col };
  }
  const door = fixLivesOnThing(t, data) ? null : harnessDoor(t, data, row.end);
  return door ? { ...row, end: { ...row.end, door, doorId: key + '-end' } } : row;
}

/**
 * A harness's surfaces (the setup payload's `surfaces`, v4.11) with Pro's
 * "found here" readings merged in from `found` (the install status's
 * per-surface detection). Never invents a surface; unknown stays unknown.
 */
export function surfacesOf(t, found) {
  const list = Array.isArray(t && t.surfaces) ? t.surfaces.filter((s) => s && isStr(s.label)) : [];
  const det = found && t && found[t.id] && typeof found[t.id] === 'object' ? found[t.id] : null;
  return list.map((s) => ({ ...s, detected: det && Object.prototype.hasOwnProperty.call(det, s.id) ? det[s.id] : (s.detected === true ? true : null) }));
}

/**
 * THE STEPS TABLE'S MODEL (P7-7): this computer's rows; ANOTHER COMPUTER is
 * a ROW in Simple (`computers`, below the table: what its last save proved,
 * "Setup can't be seen from here") and a COLUMN in Pro (each harness's last
 * save there: "2 days", "never saved there"). The same facts in both modes.
 */
/**
 * v4.21.0 (owner picture 23): the row's sub line keeps its facts (where it
 * saved, what it gets) but never repeats the state the row's outcome already
 * says: a part that holds the outcome's word, or, for a harness named only in
 * the Claude app's file, the sentence about that other connection. Pure.
 */
export function oneStatusSentence(meta, row, t) {
  const endWord = String((row && row.end && row.end.word) || '').trim().toLowerCase();
  const keep = (x) => {
    const l = x.toLowerCase();
    if (endWord && l.includes(endWord)) return false;
    return !(isAppOnly(t) && /claude app/.test(l) && /connect/.test(l));
  };
  return String(meta || '').split(' — ').map((seg) => seg.split(' · ').map((x) => x.trim()).filter((x) => x && keep(x)).join(' · ')).filter(Boolean).join(' — ');
}

export function stepsTableModel(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const groups = physicalOf(data).filter((g) => !g.thisComputer);
  const listRows = harnessListRows(data, o);
  const rows = tools.map((t) => {
    const r = stepsRow(t, data, o);
    // The row's sub line: its reason and where it saved (harnessListRows'
    // meta, the v4.10.0 words) — both modes, so a save on another computer
    // is said in words in Simple too.
    const lr = listRows.find((x) => x.tool === t.id);
    // v4.11 (D1, D10): where it runs, in plain words after the reason —
    // Simple the confirmed places; Pro every place, marking the ones found
    // on this computer (`o.found`: {toolId: {surfaceId: true|false|null}},
    // from the install status; absent, Pro marks none).
    // v4.21.0 (H4): a fix that lives on its file or folder row is not said again here.
    r.sub = [lr && lr.kind !== 'ready' && !fixLivesOnThing(t, data) ? oneStatusSentence(lr.meta, r, t) : '', runsInWords(surfacesOf(t, o.found), { pro: !!o.pro })].filter(Boolean).join(' · ');
    // v4.21.0 (owner picture 23): the row says its state ONCE, in "Can continue here": a check cell whose word
    // is the outcome's own keeps its mark (and the word for a screen reader), never the same words again.
    const endWord = String((r.end && r.end.word) || '').trim().toLowerCase();
    for (const [k, c] of Object.entries(r.cells || {})) if (c && endWord && String(c.text || '').trim().toLowerCase() === endWord) r.cells[k] = { ...c, text: undefined };
    r.others = otherComputersOf(t, data);
    return r;
  });
  // v4.12.1 (N-7, owner 2026-12-05): Pro no longer adds a column per other
  // computer — the grid above says each computer's state by name, once.
  // RETIRED (named): "Pro: the other computer is a fifth column, named".
  const columns = TABLE_COLUMNS.map((c) => ({ ...c }));
  // v4.21.0 (H4): a row carries only the cells its table shows (the skills and file checks live on their own rows).
  const shown = new Set(columns.map((c) => c.id));
  for (const r of rows) r.cells = Object.fromEntries(Object.entries(r.cells || {}).filter(([k]) => shown.has(k)));
  const computers = groups.map((g) => {
    let best = null;
    for (const i of g.installs || []) for (const s of i.saves || []) if (s && isStr(s.at) && (!best || Date.parse(s.at) > Date.parse(best.at))) best = s;
    const tool = best ? tools.find((t) => t.id === best.tool) : null;
    const who = best ? (tool ? labelOf(tool) : (isStr(best.tool) ? best.tool : 'an agent harness')) : '';
    return { name: friendlyGroupName(g, o.names), line: best ? withAge('last save', fmtAge(best.at)) + ', by ' + who : 'no save from there yet' };
  });
  return { columns, rows: rows.map(({ others, ...r }) => r), computers };
}

/**
 * THE PROJECT'S INSTRUCTION FILES as chips and as the instructions drawer's
 * lines (P7-8): one per file, the harnesses that read it, its word
 * ("current + your edits" — never "old" for an edited block), and the
 * bounded difference the check computed (setup-check.js `diff`).
 */
export function instructionFiles(data) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const repo = data && data.repo && isStr(data.repo.path) && data.repo.exists !== false ? data.repo : null;
  const files = new Map();
  for (const t of tools) {
    const name = effectiveFile(t);
    if (!isStr(name)) continue;
    const rec = ((t.block && t.block.files) || []).find((f) => f && f.name === name) || null;
    if (!files.has(name)) files.set(name, { name, rec, readers: [] });
    files.get(name).readers.push(labelOf(t));
  }
  // v4.18.0 (P9): a link to another instruction file in the same folder is
  // ONE file — its readers join the target's (lumina: AGENTS.md → CLAUDE.md).
  for (const [name, f] of [...files.entries()]) {
    const to = f.rec && isStr(f.rec.linkTo) ? f.rec.linkTo : null;
    if (!to || to === name) continue;
    const target = files.get(to);
    if (target) { for (const r of f.readers) if (!target.readers.includes(r)) target.readers.push(r); target.links = (target.links || []).concat(name); }
    else files.set(to, { name: to, rec: { ...f.rec, name: to, linkTo: undefined }, readers: f.readers.slice(), links: [name] });
    files.delete(name);
  }
  return [...files.values()].map((f) => {
    const w = repo ? fileWord(f.rec) : { kind: 'off', word: 'folder not set' };
    return { name: f.name, kind: w.kind, word: w.word, readers: f.readers, ...(f.links ? { links: f.links } : {}), diff: f.rec && f.rec.diff ? f.rec.diff : null,
      edited: !!(f.rec && f.rec.edited === true), present: !!(f.rec && f.rec.present), git: f.rec ? savedPhrase(f.rec.git) : '' };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * THE SKILLS FOLDERS ON THIS COMPUTER (Pro, mockup d2): one row per folder,
 * the harnesses that read it, its state ("Up to date", "Works · update
 * available · still works", "No skills", …; v4.17.0: "Skills old" retired). One
 * folder can serve several agent harnesses.
 */
export function skillsFolders(data) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id));
  const by = new Map();
  // v4.18.0 (P15): the Claude app's skills are ITS OWN row — the skills of your
  // Claude account (a local copy), never "~/.claude/skills · read by Claude app"
  // (that folder is Claude Code (terminal)'s). Never the same thing twice.
  const app = tools.find((t) => t.id === 'claude-desktop') || null;
  const appRow0 = app ? claudeAppSkillsRow(app) : null;
  const appRow = appRow0 ? { ...appRow0, door: stateFix(appRow0.word, { domain: data && data.domain, project: data && data.project, harness: app.id, part: 'skills' }) } : null;
  for (const t of tools) {
    if (t === app) continue;
    const folder = skillsFolderOf(t) || (t.skillsTarget && isStr(t.skillsTarget.path) ? t.skillsTarget.path : null);
    if (!isStr(folder)) continue;
    const p = toolParts(t).skills;
    const mine = itemsHere(t, data).find((f) => f.kind === 'skills') || null;
    // v4.17.0 (A9): an older shipped copy WORKS (✓, the quiet update said in
    // the row's meta); a copy newer than this app works too.
    const up = skillsUpdateOf(t);
    const st = p.state === 'ok' ? { kind: 'ready', word: skillsNewerOf(t).length ? 'Works' : 'Up to date', ...(skillsNewerOf(t).length ? { note: 'newer than this app, or changed by you' } : {}) }
      : up.optional ? { kind: 'update', word: 'Update available', ...(skillsVersionWords(t) ? { note: skillsVersionWords(t) } : {}) }
      : mine ? { kind: 'needs-you', word: reasonWordOfItem(mine) }
        // v4.17.1 (A14): Claude Code on macOS gets its skills from its plugin — say WHERE, never a bare "Unknown".
        // v4.21.0 (owner H4): the folder is on THIS computer, so the word is "Not checked here", never "Can’t be seen from here" (another computer's word).
        : p.state === 'cant-check' && t.id === 'claude-code' ? { kind: 'unknown', word: 'Not checked here', note: 'Claude Code gets its skills from its plugin' }
        : p.state === 'cant-check' ? { kind: 'unknown', word: 'Not checked here' } : { kind: 'off', word: 'Not set up' };
    if (!by.has(folder)) by.set(folder, { id: folder.replace(/[^A-Za-z0-9_-]+/g, '-'), folder, readers: [], st, of: t.id });
    const rec = by.get(folder);
    rec.readers.push(labelOf(t));
    // The folder's state is its worst reader's (needs-you wins).
    if (st.kind === 'needs-you' || (rec.st.kind === 'ready' && st.kind !== 'ready')) { rec.st = st; rec.of = t.id; }
  }
  return (appRow ? [appRow] : []).concat([...by.values()].map((r) => ({ id: r.id, folder: r.folder, meta: 'read by ' + r.readers.join(', ') + (r.st.note ? ' · ' + r.st.note : ''), kind: r.st.kind, word: r.st.word, tool: null,
    // v4.19.1 (F31): the folder's word opens Setup at the skills of the agent harness it is about.
    door: stateFix(r.st.word, { domain: data && data.domain, project: data && data.project, harness: r.of, part: 'skills' }) })));
}

/**
 * v4.18.0 (P15) — THE CLAUDE APP'S OWN SKILLS ROW (Pro), from the server's
 * judgement of its local copy of your Claude account's skills (setup-check.js
 * claudeAccountSkillsCopy, by content): "Up to date" · "Update available"
 * (still works, with the one-line re-upload hint) · "Changed" (never
 * downgraded) · with no local copy, "Unknown" (can't check here, as before).
 * Never a folder path: the copy's folder name holds account ids. Pure.
 */
export const CLAUDE_APP_SKILLS_TITLE = 'Claude app’s own skills';
export const CLAUDE_APP_SKILLS_FROM = 'from your Claude account, a local copy';
export function claudeAppSkillsRow(t) {
  const sk = t && t.skills && typeof t.skills === 'object' ? t.skills : {};
  const base = { id: 'claude-app-skills', folder: CLAUDE_APP_SKILLS_TITLE, tool: null };
  if (sk.source === 'claude-account') {
    // The re-upload instruction is NOT in this row's meta (it was cut off): it is said in full where the person acts, the Claude app's skills step.
    if (sk.state === 'optional') return { ...base, kind: 'update', word: 'Update available', meta: skillsVersionWords(t) || 'in your Claude account' };
    if (sk.word === 'Changed') return { ...base, kind: 'ready', word: 'Changed', meta: CLAUDE_APP_SKILLS_FROM + ' · changed, or newer than this app — left as it is' };
    return { ...base, kind: 'ready', word: 'Up to date', meta: CLAUDE_APP_SKILLS_FROM };
  }
  return { ...base, kind: 'unknown', word: CLAUDE_APP_NO_COPY_WORD, meta: sk.unverified ? 'in your Claude account · its place on this system is not checked yet' : CLAUDE_APP_NO_COPY_ROW };
}

/** A checklist line's state → the marker kind its drawer line draws. */
export function lineKind(it) {
  if (!it) return 'unknown';
  if (it.state === 'done') return 'ready';
  if (it.state === 'fix' || it.next) return 'needs-you';
  if (it.state === 'cant' || it.state === 'optional' || it.state === 'skip') return 'unknown';
  return 'off';
}

/**
 * ONE AGENT HARNESS'S DRAWER, AS A MODEL (P7-13, mockup e1): the four checks
 * as STATUS (no line) when it resumes, or the to-do RAIL when a step is left
 * (P7-15); then one group per thing with its route label and ONE action per
 * line — built on the v4.9.0 checklist (agentChecklist), so the drawer, the
 * steps table and the pick say the same words. The instruction line carries
 * the check's word-level difference (`diff`) for page.js to fold.
 *   o = { machineWord, pro }
 */
export function harnessDrawerModel(t, data, o = {}) {
  const word = o.machineWord || 'computer';
  const pro = !!o.pro;
  const card = agentChecklist(t, data, { machineWord: word, simple: !pro });
  const st = harnessState(t, data, { machineWord: word });
  const idleHere = folderOnlyOnIdleProject(t, data);
  const sr = stepsRow(t, data, { machineWord: word });
  const by = Object.fromEntries(card.items.map((it) => [it.key, it]));
  const file = effectiveFile(t) || 'AGENTS.md';
  const rec = ((t.block && t.block.files) || []).find((f) => f && f.name === file) || null;
  const lineFor = (it, title, sub, extra = {}) => {
    // The folder not set: the line's one action is to set it (the
    // instructions cannot be checked until it is).
    const a = (it.state === 'wait' || it.noFolder) ? { label: 'Set the folder…', attrs: { 'data-setup-act': 'choose-repo' } }
      : it.action || (Array.isArray(it.actions) && it.actions[0]) || null;
    // v4.15.0 (re-audit LOW 2): the drawer's lines follow the harness's own state —
    // the folder of an idle project is not a need, so its line is not "Needs you".
    const kind = idleHere && lineKind(it) === 'needs-you' ? 'off' : lineKind(it);
    return { kind, unseen: it.state === 'cant' && !it.noFolder, title, sub: pro ? sub : plainSteps(sub),
      action: kind === 'ready' || !a ? undefined : { label: a.attrs && a.attrs['data-setup-act'] === 'copy-block' ? 'Copy the instructions' : a.label, attrs: a.attrs }, ...extra };
  };
  const target = t.mcpTarget && isStr(t.mcpTarget.display) ? t.mcpTarget.display : by.connect.where;
  const fileState = rec ? (rec.current ? (rec.edited ? 'current + your edits' : 'current') : rec.present ? (rec.hasBlock ? 'old instructions' : 'no instructions') : 'missing') : 'not checked';
  const groups = [
    { label: 'Connection', route: 'this computer only', rows: [by.connect.provenBySave
      ? lineFor(by.connect, 'Connected, proven by its save', 'Its settings file was not found here; a save from this ' + word + ' shows it reaches The Curator')
      : by.connect.provenUnknown
        ? lineFor(by.connect, 'Its settings file', 'not found here, so The Curator can’t confirm how it connects')
        : lineFor(by.connect, 'Its settings file', [target, by.connect.state === 'done' ? 'starts this copy of The Curator' : by.connect.reason].filter(Boolean).join(' · '))] },
    // v4.19.0: the Claude app's skills belong to the Claude account — never "this computer only", never "unreadable"; what was found here, or that no copy is here.
    (t.id === 'claude-desktop' && t.skillsTarget && t.skillsTarget.accountHeld)
      ? { label: 'Skills', route: 'your Claude account', rows: [lineFor(by.skills, 'Its skills, in your Claude account',
        t.skills && t.skills.source === 'claude-account'
          ? (skillsUpdateOf(t).optional ? ['Update available', skillsVersionWords(t), skillsUpdateLineOf(t)].filter(Boolean).join(' · ') : skillsNewerOf(t).length ? 'changed, or newer than this app — left as it is' : 'up to date')
          : CLAUDE_APP_NO_COPY_WORD + '. ' + by.skills.reason)] }
      : { label: 'Skills', route: 'this computer only', rows: [lineFor(by.skills, 'Its skills folder', [by.skills.where, by.skills.state === 'done' ? 'up to date' : by.skills.reason].filter(Boolean).join(' · '))] },
    { label: 'Instructions', route: 'the project’s git', rows: [lineFor(by.instructions, file + ' · ' + fileState,
      by.instructions.state === 'done' && rec && rec.edited ? 'The Curator’s part is current; your edits are kept' : by.instructions.reason,
      rec && rec.diff ? { diff: rec.current ? { ...rec.diff, missing: [] } : rec.diff, diffLabel: rec.current ? 'Your edits' : 'What changed', diffKey: 'prj-diff-' + t.id, diffOld: !rec.current } : {})] },
    { label: 'Last read or save', route: 'this computer', rows: [lineFor(by.save,
      by.save.state === 'done' ? by.save.reason.replace(/\.$/, '') : by.save.state === 'fix' ? 'Saved under another name' : 'Not read or saved here yet',
      by.save.state === 'done' ? '' : by.save.reason)] },
  ];
  const checks = [
    { kind: sr.cells.connected.kind, label: 'Connected', unseen: sr.cells.connected.unseen },
    { kind: sr.cells.curator.kind, label: 'Knows The Curator', unseen: sr.cells.curator.unseen },
    { kind: sr.cells.project.kind, label: 'Knows this project', unseen: sr.cells.project.unseen },
    { kind: sr.cells.saved.kind, label: 'Last read or save', unseen: sr.cells.saved.unseen },
  ];
  // V-1 (a): the step you are on is `now` (a ring), never ◆; ONE at most —
  // the first step to fix, else the next one.
  // v4.18.0 (P12): a fact this computer can't check (cant / skip / optional) is
  // NEUTRAL on the rail (the dashed ring, 'unseen'): never numbered, never `now`.
  const unseenStep = (it) => it.state === 'cant' || it.state === 'skip' || it.state === 'optional';
  const nowIx = idleHere ? -1 : (() => { const f = card.items.findIndex((it) => it.state === 'fix'); return f !== -1 ? f : card.items.findIndex((it) => it.next && !unseenStep(it)); })();
  const rail = card.items.map((it, i) => ({ label: it.title, state: it.state === 'done' ? 'done' : i === nowIx ? 'now' : unseenStep(it) ? 'unseen' : 'todo' }));
  const others = otherComputersOf(t, data).map((c) => ({ name: c.name,
    line: (c.own ? 'saved ' : 'its last save went under “' + c.scope + '”, ') + fmtAge(c.at) + (c.own ? ' — that proves it was connected and knew this project there.' : ' — connected there; it does not know this project’s name yet.')
      // R1 (fix round 2): a drawer says WHY a time reads "just now" or "time not known".
      + (clockAheadNote(c.at) ? ' (' + clockAheadNote(c.at) + ')' : '') }));
  // v4.19.0 (pictures 12b, 12c): nothing is missing → what is in place, ONE
  // sentence, and the press that opens it. No checks, no rail, no "to do".
  const proof = projectProof(t, data);
  const start = proof.state === 'ready';
  const inPlace = proof.state === 'missing' || st.kind === 'needs-you' ? null : inPlaceModel({ t, data, by, rec, file, groups, proof, pro });
  const model = {
    id: t.id, label: card.label, file, pro, inPlace,
    kind: st.kind, word: st.word,
    // The drawer's ONE line beside its marker: where, and why (the card's reason).
    line: inPlace ? (start ? READY_WORDS.nothingToFix : 'It ' + (proof.by === 'read' ? READY_WORDS.readAgo(fmtAge(proof.at)) : proofLine(t, data)) + '.') : 'this ' + word + (st.kind === 'ready' ? ''
      : st.tip === 'projects.entry-not-found' ? ' · ' + entryNotFoundReason(word)
        : ' · ' + (card.reason || '')),
    tip: st.tip || null,
    reason: card.reason,
    // Resumes → STATUS (no line), even with a line that can't be checked
    // (the folder): a to-do rail only when a step is left (P7-15).
    ready: st.kind === 'ready',
    checks, rail, groups, others,
    openIn: { tool: t.id, label: card.label },
  };
  return nameThisComputer(model, o.hereName);
}

/**
 * "Already done" (pictures 12b, 12c): Connection, the instructions and — only
 * when it says something, or in Pro — the skills, from the drawer's own rows.
 * What could not be read here stands apart (`unchecked`), never as done.
 * `note` is the one quiet sentence; `start` makes the open press the primary.
 */
function inPlaceModel({ t, data, by, rec, file, groups, proof, pro }) {
  const rowOf = (label) => (groups.find((g) => g.label === label) || { rows: [] }).rows[0];
  const conn = rowOf('Connection'); const skills = rowOf('Skills'); const instr = rowOf('Instructions');
  const fw = fileWord(rec);
  const plain = by.connect.state === 'done' && !by.connect.provenBySave;
  const rows = [{ ...conn, title: 'Connection', sub: plain && !pro ? 'Connected on this computer' : [plain ? '' : conn.title, conn.sub].filter(Boolean).join(' · '), action: pro ? conn.action : undefined }];
  if (pro || by.skills.state !== 'done' || skillsUpdateOf(t).optional) rows.push({ ...skills, title: 'Skills', action: pro ? skills.action : undefined, ...(by.skills.state === 'done' && skillsUpdateOf(t).optional ? { kind: 'update', sub: skillsUpdateLineOf(t) } : {}) });
  rows.push(by.instructions.state === 'done'
    ? { ...instr, title: 'Agent instructions', action: undefined, kind: fw.kind === 'update' ? 'update' : instr.kind,
      sub: (fw.kind === 'update' ? fw.word : fw.word === 'current + your edits' ? 'Up to date, with your edits,' : fw.word === 'your own instructions' ? 'Your own instructions' : 'Up to date') + ' in ' + file }
    : { ...instr, title: 'Agent instructions', action: undefined });
  const seen = (r) => r.kind === 'ready' || r.kind === 'update';
  return { rows: rows.filter(seen), unchecked: rows.filter((r) => !seen(r)), start: proof.state === 'ready',
    note: proof.state === 'ready' ? READY_WORDS.sayContinueLong : proof.by === 'read' && !ownSaveHereAt(t, data) ? READY_WORDS.noSaveHere : '' };
}

/**
 * Audit m4: one name per thing. The page header and the grid say "Mac mini";
 * a drawer line must not say "this Mac" for the same computer. Replaces
 * "this Mac|PC|computer" in the model's text fields with the computer's name
 * ("Has saved from this Mac" → "Has saved from Mac mini"). With no name, unchanged.
 */
export function nameThisComputer(model, name) {
  const n = isStr(name) ? name.trim() : '';
  if (!n) return model;
  const fix = (v) => (typeof v === 'string' ? v.replace(/\bthis (?:Mac|PC|computer)\b/g, n) : v);
  const walk = (v) => {
    if (typeof v === 'string') return fix(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v)) out[k] = (k === 'attrs' || k === 'id' || k === 'tool' || k === 'diff' || k === 'route') ? v[k] : walk(v[k]);
      return out;
    }
    return v;
  };
  return walk(model);
}

/** ≈ words from ≈ tokens (Simple says words: no token arithmetic, P7). */
export const wordsOfTokens = (tokens) => Math.round((tokens * 0.75) / 10) * 10;

/** The first sentence every Curator instruction block has carried (setup-check.js BLOCK_LEAD's start). */
export const BLOCK_LEAD_WORDS = 'This repository\'s working state lives in The Curator';

/**
 * P7-14 — THE MESSAGE FOR YOUR AGENT HARNESS: it asks the harness to replace
 * the OLD Curator part of the file with the instructions it carries, to KEEP
 * every line the owner wrote, and to save the change to the project (commit
 * and push). The app never writes the file (D6): the harness does, in the
 * owner's own session.
 */
export function updateInstructionsMessage(file, instructions) {
  const f = isStr(file) ? file : 'the instruction file';
  return 'Please update The Curator instructions in ' + f + ' in this project.\n\n'
    + '1. In ' + f + ', find the old Curator section: the paragraphs that begin “' + BLOCK_LEAD_WORDS + '” and mention get_project_context and save_working_state. Replace ALL of that part with the instructions below, including any old tool names or an old scope such as scope "main" inside it.\n'
    + '2. Keep every line OUTSIDE that part exactly as it is — those lines are mine.\n'
    + '3. Keep The Curator instructions at the very top of ' + f + '.\n'
    + '4. Save the change to the project: commit ' + f + ' with the message “Update The Curator instructions” and push it.\n\n'
    + 'The current instructions:\n\n' + String(instructions || '').trim() + '\n';
}

/**
 * P7-10 — ONE PRIMARY PER VIEW, BY STATE:
 *   'step'      before a first save: the pending step's own button
 *   'fix'       something needs you: the first row's fix
 *   'continue'  nothing needs you: Copy "continue" prompt
 * Connect an agent harness is always secondary.
 */
export function primaryByState(o) {
  if (!o || !o.hasSave) return 'step';
  if (Number.isInteger(o.needs) && o.needs > 0) return 'fix';
  return 'continue';
}

/**
 * THE NEEDS-YOU ROW'S TITLE (P7-3): the effect, with the harness's name
 * ("Codex reads old instructions"); the server's full sentence becomes the
 * detail. An item that names no harness keeps its own title (null here).
 */
export function needTitle(kind, label, f) {
  const n = isStr(label) ? label : 'An agent harness';
  switch (kind) {
    case 'bridge': case 'bridge-file': return n + ' isn’t connected to The Curator';
    case 'skills': return f && f.word === SKILLS_WORDS.part ? SKILLS_PART_WORDS.title(n) : n + ' has no Curator skills';
    case 'block-missing': return n + ' doesn’t know this project';
    case 'block-wrong': return n + ' opens another project';
    case 'block-outdated': return f && f.reason === 'blocks-antigravity' ? n + ' can’t reach its models until you update its instructions' : f && f.reason === 'domain-missing' ? n + ' can’t tell which domain this project is in' : n + ' reads old instructions';
    case 'block-cap': return n + ' can’t read its instructions in full';
    case 'wrong-scope': return n + ' saves under another name, so it starts blank';
    default: return null;
  }
}

/** Simple's words for a developer step (gate #4): "commit and push" → "save the change to the project". */
export function plainSteps(text) {
  return String(text == null ? '' : text)
    .replace(/[;,]? then commit and push( it)?/gi, ', then save the change to the project')
    .replace(/\bcommit and push( it)?\b/gi, 'save the change to the project')
    .replace(/\bgit pull\b/g, 'get the latest from the project');
}

/**
 * WHERE A NEEDS-YOU ROW'S › GOES. The instructions drawer (which holds
 * Change folder) for the instruction file, the folder, and — REAUDIT minor 3,
 * v4.11.1 — a folder whose .curator-project names another project; else the
 * harness's own drawer; else nothing (the row has no ›).
 *   f = the server's to-fix item (null for the page's own items)
 *   t = its harness, or null; id = the item's id ('folder', 'fix:N', …)
 */
export function needOpens(f, t, id) {
  const k = String((f && f.kind) || '');
  if (/^block-/.test(k) || k === 'marker-wrong' || id === 'folder') return { id: 'instructions', label: 'Open this project’s instructions' };
  if (t) return { id: 'harness:' + t.id, label: 'Open ' + (t.label || t.id) + '’s steps' };
  return null;
}

/**
 * THE NEEDS-YOU ROW'S ONE SHORT LINE (audit M5, mockups b and h): where, and
 * the one thing to do — never the server's paragraph, "commit and push" or
 * "Missing from it" (those are in the drawer the row's › opens). An item the
 * page does not know a short line for keeps its first sentence, in plain
 * steps. `f` = the server's to-fix item (null for the page's own items).
 */
export function needShortLine(f, fallback) {
  const k = String((f && f.kind) || '');
  const file = f && isStr(f.file) ? f.file : 'the instruction file';
  const age = f && isStr(f.at) ? String(fmtAge(f.at) || '') : '';
  switch (k) {
    case 'block-outdated': return 'in ' + file + (f && f.reason === 'blocks-antigravity' ? ' · update the Curator section: the old one can stop Antigravity answering' : ' · replace the old Curator section, keep your own lines');
    case 'block-missing': return (f && f.absent ? file + ' is not in the folder yet' : 'in ' + file) + ' · add the instructions at the top';
    case 'block-wrong': return 'in ' + file + ' · it names another project; use this one’s instructions';
    case 'block-cap': return 'in ' + file + ' · move the instructions to the top';
    // REAUDIT minor 3 (v4.11.1): the app cannot tell whether the marker or the
    // folder setting is wrong, so the line says both — and never prints the
    // marker's own text (any 200 characters from a file).
    case 'marker-wrong': return 'names another project, or this is the wrong folder';
    case 'wrong-scope': return 'its save' + (age ? ' ' + age : '') + ' went under “' + String((f && f.scope) || '?') + '” · one message fixes it';
    case 'skills': return (f && isStr(f.folderDisplay) ? 'in ' + f.folderDisplay + ' · ' : '') + (f && f.word === SKILLS_WORDS.part ? SKILLS_PART_WORDS.line : f && f.reason === 'missing' ? 'get the skills' : 'get the new skills');
    case 'bridge': case 'bridge-file': return 'its settings on this computer · set it up';
    default: return plainSteps(firstSentence(String(fallback || ''))[0] || '');
  }
}

/**
 * THE LATEST NOTE AS A COMPACT CARD (P7-1): ONE line of "Where things
 * stand", counts as tags, and the parts for the drawer. Pure.
 */
export function noteCardModel(markdown) {
  const parts = noteSections(markdown);
  const all = parts.main.concat(parts.side, parts.more);
  const key = (p) => String(p.heading || '').toLowerCase().replace(/[^a-z ]+/g, '').trim();
  const items = (body) => String(body || '').split('\n').filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l)).length;
  const plain = (s) => String(s || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*_>#]/g, '').replace(/\s+/g, ' ').trim();
  const stand = parts.main[0] ? parts.main[0].body : (parts.lead || (all[0] ? all[0].body : ''));
  const counts = [];
  const steps = all.find((p) => key(p) === 'next steps');
  const qs = all.find((p) => key(p) === 'open questions' || key(p) === 'open question');
  const ns = steps ? items(steps.body) : 0;
  const nq = qs ? items(qs.body) : 0;
  if (ns) counts.push(fmtCount(ns) + ' next step' + (ns === 1 ? '' : 's'));
  if (nq) counts.push(fmtCount(nq) + ' open question' + (nq === 1 ? '' : 's'));
  const rest = all.filter((p) => p !== steps && p !== qs && !parts.main.includes(p) && p.heading).length;
  if (rest) counts.push(fmtCount(rest) + ' more part' + (rest === 1 ? '' : 's'));
  // Gate #6: a raw field label ("BODY", "Summary:") never leads the line.
  let line = plain(stand).replace(/^\s*(?:BODY\s+|(?:[Bb]ody|[Ss]ummary|[Hh]eadline|[Nn]ote|[Tt]ext)\s*[:—–-]\s+)/, '');
  // G9: a sentence that points "below" or "above" points at nothing on a
  // card — it is dropped, and the card says the first next step itself.
  line = line.split(/(?<=[.!?])\s+/).filter((x) => !/\b(below|above)\b/i.test(x)).join(' ').trim();
  const firstStep = steps ? String(steps.body || '').split('\n').map((l) => l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/)).filter(Boolean).map((m) => plain(m[1]))[0] : '';
  if (firstStep) line = (line ? line + ' · ' : '') + 'Next: ' + firstStep;
  return { line: line.slice(0, 240), counts, lead: parts.lead, parts: all.filter((p) => p.heading || String(p.body || '').trim()) };
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.12.0 "computers" (C-1 … C-14, owner-approved 2026-12-03; pictures a1,
// a2, n1, n2, n3). Words, one meaning each (design-principles §6):
//   "in use now" — a tool call from THIS computer within 10 min (inUseNow)
//   "used …"     — a call (the usage log)        · never said for a save
//   "saved …"    — a save (the journal)          · never said for a call
// Another computer says only what its saves prove ("setup not known here").
// ═══════════════════════════════════════════════════════════════════════════

/** The live and honesty words (CONTRACT §9; shared/verbs.js holds A's
 *  copies — the same strings, so every page reads one meaning). */
export const WORDS = Object.freeze({
  inUseNow: 'in use now',
  setupNotKnown: 'setup not known here',
  othersHonesty: 'For other computers we only know what they saved — not their setup.',
  // v4.13.0 (N-5): ONE name with Home — words.js AS_OF_BACKUP, "as of its backup ‹age›".
  asOfBackup: (age) => AS_OF_BACKUP(age),
  backupNotKnown: 'its last backup isn’t known here yet',
  setUpLater: 'Set up later',
  iUseIt: 'I use it',
  fixInNext: FIX_IT_IN_HANDOFFS,
  openNow: OPEN_NOW,
  noSaveThere: READY_WORDS.noSaveThere,
});

const INSTALL_TAIL = /-([0-9a-f]{4,16})$/;

/**
 * C-1 · C-2 — THE COMPUTERS' NAMES, from GET /api/computers (§1.6). Returns
 * `{ here, byMachine: Map(machineId → c), byInstall: Map(installId → c),
 *    others }` (c = {key, name, here, lastBackupAt, lastBackupKnown}), or
 * null when the route has not answered (the page then names computers as it
 * did before: the host part). A name is UNTRUSTED text from another
 * computer: the page only ever escapes it.
 */
export function computerNameMap(resp) {
  if (!resp || resp.ok !== true || !resp.thisComputer) return null;
  const byMachine = new Map();
  const byInstall = new Map();
  const put = (c, here) => {
    if (!c || !isStr(c.name)) return null;
    const v = { key: isStr(c.key) ? c.key : '', name: c.name, here, lastBackupAt: isStr(c.lastBackupAt) ? c.lastBackupAt : null,
      lastBackupKnown: here ? true : c.lastBackupKnown === true,
      // v4.18.0 (P14): its copy's newest arrival by the fast lane, when the lane is on here.
      laneAt: !here && c.route === 'lane' && isStr(c.laneAt) && Number.isFinite(Date.parse(c.laneAt)) ? c.laneAt : null,
      sentAt: !here && isStr(c.sentAt) ? c.sentAt : null };
    for (const m of Array.isArray(c.machineIds) ? c.machineIds : []) if (isStr(m)) byMachine.set(m, v);
    for (const i of Array.isArray(c.installIds) ? c.installIds : []) if (isStr(i)) byInstall.set(i, v);
    return v;
  };
  const here = put(resp.thisComputer, true);
  const others = (Array.isArray(resp.others) ? resp.others : []).map((c) => put(c, false)).filter(Boolean);
  return here ? { here, byMachine, byInstall, others } : null;
}

/** One machine folder's computer (`sams-mac-mini-7b2c90` → {name: 'Mac mini', …}), or null. */
export function computerOfMachine(machineId, names) {
  if (!names || !isStr(machineId)) return null;
  const m = names.byMachine.get(machineId);
  if (m) return m;
  const t = INSTALL_TAIL.exec(machineId);
  return t ? names.byInstall.get(t[1]) || null : null;
}

/** THE SAME COMPUTER under its friendly name (relay lanes, rows, columns):
 *  "Mac mini · this computer" when `hereSuffix`; `fallback` when unknown. */
export function computerLabel(machineId, names, fallback, o = {}) {
  const c = computerOfMachine(machineId, names);
  if (!c) return fallback;
  return c.here && o.hereSuffix ? c.name + ' · this computer' : c.name;
}

/** H5 (fix round 2): a group's name on screen — its friendly name (C-1), or
 *  "Unnamed computer" (v4.19.0, F7); NEVER the raw host part ("sams-macbook-pro"). */
export function friendlyGroupName(g, names) {
  const c = computerOfGroup(g, names);
  if (c && isStr(c.name)) return c.name;
  // v4.17.0 (SIMPLIFY #13, one computer, one name): the setup reading's own
  // name for the group (setup-check.js resolveComputers — the same rule and
  // computer files as GET /api/computers) when that list has not named it yet.
  if (g && isStr(g.name) && g.name.trim()) return g.name;
  return g && g.thisComputer ? 'This computer' : UNNAMED_COMPUTER;
}

/** A setup group (setup-step.js physicalOf) → its computer, by any install. */
export function computerOfGroup(g, names) {
  if (!g || !names) return null;
  if (g.thisComputer) return names.here;
  for (const i of g.installs || []) {
    const c = computerOfMachine(i.primary, names);
    if (c) return c;
  }
  return computerOfMachine(g.id, names);
}

/** "used 3 days ago" / "saved 2 h ago" / '' — the quiet word under a cell.
 *  A call says "used", a save says "saved"; never the other (one meaning). */
export function useWords(use, now = Date.now()) {
  if (!use || typeof use !== 'object') return '';
  if (isStr(use.lastUsedAt)) return 'used ' + (fmtAge(use.lastUsedAt, now) || 'earlier');
  if (isStr(use.lastSavedAt)) return 'saved ' + (fmtAge(use.lastSavedAt, now) || 'earlier');
  return '';
}

/**
 * v4.18.0 (P14) — WHEN ANOTHER COMPUTER'S FACTS CAME IN, for its column's
 * header: the NEWEST thing that arrived from it — the fast lane's arrival
 * when the lane is on here, its newest save here (it arrived with a backup),
 * its computers-file backup time — never an older backup time while a newer
 * save is here (the Mac mini said "as of its backup 23 hr ago" over a save
 * from 2 min ago). `g` a physicalOf group, `c` its computer (names map).
 * → `{at, kind: 'lane'|'save'|'backup'}` or null. Pure.
 */
export function otherAsOf(g, c) {
  // v4.19.0 (contract §9.1): kept in step, a computer says when its newest CHANGE
  // was made there ("last change 9 min ago"), never when the copy arrived here.
  if (c && isStr(c.laneAt)) {
    const at = [g && g.at, c.sentAt].filter((x) => isStr(x) && Number.isFinite(Date.parse(x))).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    return { at: at || c.laneAt, kind: 'lane' };
  }
  return newestArrival({
    laneAt: null,
    saveAt: g && isStr(g.at) ? g.at : null,
    backupAt: c && c.lastBackupKnown && isStr(c.lastBackupAt) ? c.lastBackupAt : null,
  });
}

/**
 * a1 / a2 — THE GRID: agent harness × computer (C-14). This computer first,
 * then each other computer "as of its last backup, ‹age›". A cell is ONE
 * marker + one word + a quiet "used …" / "in use now":
 *   this computer, in use       Resumes · ‹reason word› (◆, with the link
 *                                "Fix it in Next session ›") · Not connected
 *   this computer, NOT in use   "Set up later" (· its reason word) — no ◆
 *   another computer            "Saved ‹age›" + "setup not known here" when
 *                                its save proves it · "No save there" else
 * A chat app never enters (C-13). Returns null before the check answers.
 */
export function harnessGrid(data, o = {}) {
  const tools = ((data && data.tools) || []).filter((t) => t && isStr(t.id) && t.kind !== 'chat-app' && (t.id !== 'claude-desktop' || isCodeTabRow(t)));
  if (!tools.length) return null;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const names = o.names || null;
  const word = o.machineWord || 'computer';
  const others = physicalOf(data).filter((g) => !g.thisComputer);
  const computers = [{ id: 'here', name: names && names.here ? names.here.name : 'This ' + word, here: true, sub: 'this computer' }];
  others.forEach((g, i) => {
    const c = computerOfGroup(g, names);
    const a = otherAsOf(g, c);
    const age = a ? fmtAge(a.at, now) || 'earlier' : '';
    const sub = !a ? (c ? WORDS.backupNotKnown : '') : a.kind === 'lane' ? lastChangeWords(age) : asOfWords(a.kind, age);
    computers.push({ id: 'c' + i, name: c ? c.name : UNNAMED_COMPUTER, here: false, sub,
      // v4.17.0 (r1): when its facts came in, for the column's route mark (v4.18.0 P14: the newest arrival).
      asOf: a ? a.at : null, asOfKind: a ? a.kind : null });
  });
  const rows = tools.map((t) => {
    const inUse = toolInUse(t);
    const st = harnessState(t, data, o);
    const use = t.use && typeof t.use === 'object' ? t.use : null;
    const live = !!(use && use.inUseNow === true);
    const quiet = live ? '' : proofLine(t, data, now) || presenceWord(use, now);
    let here;
    if (inUse === false) {
      here = { kind: 'off', text: WORDS.setUpLater + (st.kind === 'needs-you' && st.word ? ' · ' + st.word : ''), later: true, quiet, live: false };
    } else if (st.kind === 'needs-you') {
      here = { kind: 'needs-you', text: st.word || 'Needs you', quiet, live };
    } else {
      here = { kind: st.kind, text: st.word || kindWord(st.kind, true), quiet, live, tip: st.tip || null };
    }
    here.door = fixLivesOnThing(t, data) ? null : harnessDoor(t, data, st);
    const cells = { here };
    const oc = otherComputersOf(t, data);
    others.forEach((g, i) => {
      const c = oc.find((x) => x.name === g.name);
      // H1: a newer save of THIS harness from that computer is on GitHub,
      // not here yet — said on its cell (the scope is the harness's own, C-6).
      const waitingHere = Array.isArray(g.waitingScopes) && g.waitingScopes.includes(t.id);
      if (waitingHere) {
        // Each fact once: the word says the save it knows, the quiet line the newer one waiting.
        cells['c' + i] = { kind: 'waiting', text: c ? 'Saved ' + (fmtAge(c.at, now) || 'earlier') : 'No save here yet', quiet: SAVES_WAITING(1), waiting: true, at: c ? c.at : null };
        return;
      }
      cells['c' + i] = !c ? { kind: 'off', text: WORDS.noSaveThere, quiet: '' }
        // v4.19.0 (§10): there only a save proves it, and a save does.
        : c.own ? { kind: 'ready', text: READY_WORDS.canContinue, quiet: READY_WORDS.savedAgo(fmtAge(c.at, now)), at: c.at }
          // Screen note C2 (v4.12.0): no scope name in Simple — "under
          // another name"; Pro (and the session drawer) name the scope.
          : { kind: 'off', text: 'Saved ' + (fmtAge(c.at, now) || 'earlier') + (o.pro === true && isStr(c.scope) ? ' under the name “' + c.scope + '”' : ' under another name'), quiet: WORDS.setupNotKnown, at: c.at };
    });
    return { id: t.id, name: rowLabelOf(t), sub: isStr(t.place) ? t.place : '', mono: monogram(t.id, rowLabelOf(t)), later: inUse === false, cells,
      lastUsed: use && isStr(use.lastUsedAt) ? 'used ' + (fmtAge(use.lastUsedAt, now) || 'earlier') : '' };
  });
  // In use first, then Set up later (a2 draws a divider there).
  rows.sort((a, b) => (a.later === b.later ? 0 : a.later ? 1 : -1));
  // N-6: with the Claude app's row and no Claude Code row (shown only when
  // its own setup is found or it was used here), one quiet line says so.
  const codeNotHere = tools.some(isCodeTabRow) && !tools.some((t) => t.id === 'claude-code');
  return { computers, rows, honesty: WORDS.othersHonesty, codeNotHere };
}

// ═══════════════════════════════════════════════════════════════════════════
// v4.13.0 — HANDOFFS (N-9 · N-10 · N-11, m3 m4 m5) and the Claude app row (N-6)
// Words, one meaning each: a SAVE is one write (a dot); a HANDOFF is what a
// save leaves for the next agent; the LATEST handoff of each agent harness on
// each computer is kept in full, an older save keeps only its headline.
// ═══════════════════════════════════════════════════════════════════════════

/** N-6: the Claude app's agent surface (its Code tab) is a grid row; its chat never is. */
export function isCodeTabRow(t) {
  return !!t && t.id === 'claude-desktop' && t.kind !== 'chat-app' && (t.place === 'Code tab' || t.agentSurface === 'code-tab');
}

/** A row's name: "Claude app" for the Code-tab row, else the harness's label. */
export function rowLabelOf(t) {
  return isCodeTabRow(t) ? CLAUDE_APP : labelOf(t);
}

/**
 * ONE PRESENCE WORD under a harness (CONTRACT §1.3 presenceState): "in use
 * now" is the live mark (drawn by the caller, '' here); "open now" while its
 * connection runs; else "used ‹age›" / "saved ‹age›" (useWords). '' when none.
 */
export function presenceWord(use, now = Date.now()) {
  if (!use || typeof use !== 'object') return '';
  if (use.inUseNow === true || use.state === 'in-use-now') return '';
  if (use.state === 'open-now' || use.openNow === true) return OPEN_NOW;
  return useWords(use, now);
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n) => (n < 10 ? '0' : '') + n;
/** "Mon 30 Nov, 14:20" (this computer's clock). '' for no time. */
export function fullDate(at) {
  const t = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()] + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
/** Saves per local day from `from` to `now` ([{date:'YYYY-MM-DD', count}]). */
export function perDayOf(saves, from, now) {
  const out = [];
  for (let t = dayStart(from); t <= now; t += DAY) {
    const d = new Date(t);
    out.push({ date: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()), count: 0, t });
  }
  for (const s of saves) { const k = dayStart(Date.parse(s.at)); const b = out.find((x) => x.t === k); if (b) b.count++; }
  return out.map(({ date, count }) => ({ date, count }));
}
/** "Mon 30 Nov" */
export function dayLabel(at) {
  const t = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()];
}
const dayStart = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/** The ranges Pro offers (N-10): 7 d · 30 d · All. Simple is 7 days. */
export const HANDOFF_RANGES = Object.freeze([
  { days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 'all', label: 'All' },
]);
export function rangeLabel(days) {
  return days === 'all' ? 'Handoffs · all' : days === 7 || !days ? HANDOFFS_WEEK : 'Handoffs · last ' + days + ' days';
}

/**
 * ONE NAME PER SAVE (v4.19.1, F38): the server's `label`, the same on every
 * screen (shared/agent-name.js). A save the Claude app made is from its Code
 * tab (its chat saves no handoff), said after the name.
 */
export const CLAUDE_APP_PLACE = 'Code tab';
export function savePlace(s) { return s && s.rowId === 'claude-desktop' && s.label === CLAUDE_APP ? CLAUDE_APP_PLACE : ''; }
export function saveWho(s) {
  if (!s) return 'An agent harness';
  return isStr(s.label) ? s.label : isStr(s.harnessId) ? s.harnessId : 'An agent harness';
}

/** The saves reply's sanity: a §1.9 shape, else null. */
export function savesOf(resp) {
  return resp && resp.ok === true && Array.isArray(resp.saves) ? resp : null;
}

/**
 * THE TIMELINE (m3 Simple, m4 Pro): the relay's lanes and dots from the saves
 * window (CONTRACT §1.9). Simple: one lane per computer; Pro: one per agent
 * harness × computer (density, same format). Saves of ONE harness on ONE
 * lane on ONE day are one dot ("6 saves"); every dot carries a press key.
 *   o = { pro, machineName(raw), isHere(raw), hereName, machineWord,
 *         computerSub(raw) → string, now }
 * Returns null when the window holds no save.
 */
export function handoffsTimeline(resp, o = {}) {
  const r = savesOf(resp);
  if (!r) return null;
  const now = Number.isFinite(o.now) ? o.now : (Number.isFinite(Date.parse(r.now)) ? Date.parse(r.now) : Date.now());
  const nameOf = typeof o.machineName === 'function' ? o.machineName : (x) => x;
  const here = typeof o.isHere === 'function' ? o.isHere : () => false;
  const word = o.machineWord || 'computer';
  const list = r.saves.filter((s) => s && isStr(s.machine) && Number.isFinite(Date.parse(s.at)))
    .map((s) => ({ ...s, ms: Math.min(Date.parse(s.at), now) }))
    .sort((a, b) => b.ms - a.ms);
  if (!list.length) return null;
  const days = r.window && (r.window.days === 'all' || Number.isInteger(r.window.days)) ? r.window.days : 7;
  const wFrom = r.window && Number.isFinite(Date.parse(r.window.from)) ? Date.parse(r.window.from) : null;
  const oldest = list[list.length - 1].ms;
  const from = Math.min(wFrom !== null ? wFrom : oldest, oldest);
  const compId = (s) => (here(s.machine) ? 'here' : 'm:' + String(nameOf(s.machine) || s.machine));
  const compName = (s) => (here(s.machine) ? (isStr(o.hereName) ? o.hereName : 'This ' + word) : String(nameOf(s.machine) || s.machine));
  const compSub = (s) => (here(s.machine) ? 'this computer' : typeof o.computerSub === 'function' ? (o.computerSub(s.machine) || '') : '');
  const laneOf = (s) => (o.pro ? compId(s) + '|' + saveWho(s) : compId(s));   // one name, one lane
  const lanes = [];
  const seen = new Map();
  // This computer first, then each lane by its newest save.
  const ordered = list.slice().sort((a, b) => (here(b.machine) - here(a.machine)) || (b.ms - a.ms));
  for (const s of ordered) {
    const id = laneOf(s);
    if (seen.has(id)) continue;
    seen.set(id, lanes.length);
    // Pro names the harness under the computer; a newer save waiting on GitHub is still said (H1).
    const cs = compSub(s);
    lanes.push({ id, name: compName(s), sub: o.pro ? saveWho(s) + (savePlace(s) ? ' · ' + CLAUDE_APP_PLACE : '') + (/waiting/.test(cs) ? ' · ' + cs : '') : cs });
  }
  // Bundles: one per lane × day × harness, newest first inside.
  const bundles = new Map();
  for (const s of list) {
    const k = laneOf(s) + '|' + dayStart(s.ms) + '|' + saveWho(s);
    if (!bundles.has(k)) bundles.set(k, []);
    bundles.get(k).push(s);
  }
  const byKey = new Map();
  const saves = [];
  let i = 0;
  for (const group of bundles.values()) {
    const top = group[0];
    const key = 'b' + (i++);
    const who = saveWho(top);
    byKey.set(key, { key, lane: laneOf(top), laneName: compName(top), day: dayLabel(top.ms), saves: group });
    saves.push({ lane: laneOf(top), at: top.ms, harness: monogram(top.harnessId, who), harnessName: who,
      key, saveCount: group.length, caption: group.length > 1 ? fmtCount(group.length) + ' saves' : '', title: isStr(top.headline) ? top.headline : '' });
  }
  saves.sort((a, b) => a.at - b.at);
  // Day marks: "Sun 29" each day for a week; one a week for a month; one a month beyond.
  const ticks = [];
  const span = now - from;
  const step = span <= 9 * DAY ? 1 : span <= 45 * DAY ? 7 : 30;
  let t = dayStart(from) + DAY;
  while (t < now - DAY / 4 && ticks.length < 12) {
    const d = new Date(t);
    ticks.push({ at: t, label: step === 30 ? MO[d.getMonth()] + ' ' + d.getFullYear() : WD[d.getDay()] + ' ' + d.getDate() });
    t = step === 30 ? new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() : t + step * DAY;
  }
  ticks.push({ at: now, label: 'now' });
  const computers = new Set(list.map((s) => compId(s))).size;
  const harnesses = new Set(list.map(saveWho)).size;
  const total = Number.isInteger(r.totals && r.totals.windowSaves) ? r.totals.windowSaves : list.length;
  const lb = r.partial === true ? 'at least ' : '';
  const aside = o.pro
    ? [lb + plural(total, 'save'), plural(harnesses, 'agent harness', 'agent harnesses'), plural(computers, 'computer')].join(' · ')
    // Cold gate 9: Simple says the same counts as Pro (its date range first).
    : [dayLabel(from) + ' – ' + dayLabel(now), lb + plural(total, 'save'), plural(harnesses, 'agent harness', 'agent harnesses'), plural(computers, 'computer')].join(' · ');
  const perDay = Array.isArray(r.perDay) && r.perDay.length && r.perDay.length <= 31
    ? r.perDay.map((d) => ({ label: dayLabel(Date.parse(d.date + 'T12:00:00')).replace(/ \w+$/, ''), n: Number.isInteger(d.count) ? d.count : 0 }))
    : null;
  return { days, label: rangeLabel(days), lanes, saves, byKey, from, now, ticks, aside, perDay, partial: r.partial === true,
    latestKey: saves.length ? saves[saves.length - 1].key : null };
}

/**
 * ONE SAVE IN THE DRAWER (m5, N-11). `pick` = the save shown, `bundle` = its
 * dot's saves (newest first), `one` = GET …/handoff's reply (null while out).
 *   o = { machineName(raw), isHere(raw), hereName }
 */
export function saveDrawerModel(pick, bundle, one, o = {}) {
  const s = pick || {};
  const here = typeof o.isHere === 'function' && isStr(s.machine) ? !!o.isHere(s.machine) : false;
  const comp = here ? (isStr(o.hereName) ? o.hereName : 'This computer') + ' · this computer'
    : (typeof o.machineName === 'function' && isStr(s.machine) ? o.machineName(s.machine) : s.machine) || UNNAMED_COMPUTER;
  const kept = (one && one.ok === true && isStr(one.kept) ? one.kept : s.kept) === 'full' ? 'full' : 'headline';
  const list = Array.isArray(bundle) ? bundle : [s];
  const idx = list.indexOf(s);
  const same = list.length > 1;
  const saved = fullDate(s.at) + (same ? ' · ' + (idx === 0 ? 'the last' : 'one') + ' of ' + fmtCount(list.length) + ' saves that day' : '');
  const more = [];
  if (savePlace(s)) more.push({ icon: 'harness', title: savePlace(s), sub: 'where it ran' });
  // Cold gate 7: no bytes in Simple — the size is a Pro fact.
  if (o.pro && Number.isFinite(s.bytes)) more.push({ icon: 'page', title: 'Size ' + fmtSize(s.bytes) });
  const headline = isStr(s.headline) ? s.headline : (one && isStr(one.headline) ? one.headline : '');
  return {
    title: headline || 'A save by ' + saveWho(s),
    kept,
    // v4.22.0: the one before the latest is kept too (previous.md), and is never called the latest.
    keptWord: kept !== 'full' ? 'Older handoff · only its headline is kept'
      : one && one.previous === true ? 'The handoff before the latest · kept in full' : LATEST_HANDOFF + ' · kept in full',
    who: saveWho(s), mono: monogram(s.harnessId, saveWho(s)), where: comp, when: fmtAge(s.at, Number.isFinite(o.now) ? o.now : Date.now()) || '', savedWords: 'saved ' + saved, more, pro: o.pro === true,
    text: kept === 'full' && one && one.ok === true && typeof one.text === 'string' ? one.text : null,
    waiting: kept === 'full' && !one,
    error: one && one.ok !== true ? (one.error || 'This save could not be read.') : '',
    replacedBy: one && one.replacedBy && isStr(one.replacedBy.headline) ? one.replacedBy.headline + ' · ' + fullDate(one.replacedBy.at) : '',
    bundle: same ? { label: 'The ' + fmtCount(list.length) + ' saves, ' + dayLabel(s.at), rows: list.map((x, i) => ({
      i, time: fullDate(x.at).replace(/^.*, /, ''), headline: isStr(x.headline) ? x.headline : saveWho(x), current: x === s })) } : null,
    keptNote: 'The full text is kept for the latest handoff of each agent harness on each computer, and for the one before it. An older save keeps only its headline, who, where and when.',
  };
}

/**
 * OLDER HANDOFFS (N-10): the latest handoff of earlier work, grouped by
 * agent harness (old names grouped for display only; the name itself in Pro).
 *   resp = the saves reply (its `streams`); o = { pro, machineName, isHere, hereName, now }
 */
export function olderHandoffsModel(resp, o = {}) {
  const r = savesOf(resp);
  const streams = r && Array.isArray(r.streams) ? r.streams.filter((x) => x && x.role === 'older' && isStr(x.stream)) : [];
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const groups = new Map();
  // §1.9's streams carry no label: a stream is named by its saves' label for
  // that harness (never the bare id, "claude-code" — integration finding k4).
  const labelOf = new Map((Array.isArray(r && r.saves) ? r.saves : []).filter((v) => v && isStr(v.harnessId) && isStr(v.label)).map((v) => [v.harnessId, v.label]));
  for (const x of streams.slice().sort((a, b) => (Date.parse(b.latestAt) || 0) - (Date.parse(a.latestAt) || 0))) {
    const who = saveWho(isStr(x.label) ? x : { ...x, label: labelOf.get(x.harnessId) });
    if (!groups.has(who)) groups.set(who, []);
    const here = typeof o.isHere === 'function' && isStr(x.machine) ? !!o.isHere(x.machine) : false;
    const comp = here ? (isStr(o.hereName) ? o.hereName : 'this computer') : (typeof o.machineName === 'function' && isStr(x.machine) ? o.machineName(x.machine) : x.machine || '');
    groups.get(who).push({
      stream: x.stream, machine: x.machine || null, at: x.latestAt,
      title: isStr(x.headline) ? x.headline : who,
      meta: [comp, isStr(x.latestAt) ? 'saved ' + (fmtAge(x.latestAt, now) || 'earlier') : '', Number.isInteger(x.saves) ? plural(x.saves, 'save') : ''].filter(Boolean).join(' · '),
      // Pro only: the name it was saved under, when it is not the harness's own.
      name: o.pro && x.stream !== x.harnessId && x.stream !== x.rowId ? 'saved under the name “' + x.stream + '”' : '',
    });
  }
  return { total: streams.length, groups: [...groups].map(([who, rows]) => ({ who, rows })) };
}

/** "the latest handoff of earlier work · kept in full · Claude app 41 · Antigravity 3" */
export function olderLine(m) {
  if (!m || !m.total) return '';
  return ['the latest handoff of earlier work · kept in full'].concat(m.groups.map((g) => g.who + ' ' + fmtCount(g.rows.length))).join(' · ');
}

/**
 * "Every save" total, for ONE window (audit m1). Pro keeps the arithmetic:
 * "9 saves in the last 7 days = 6 handoffs kept in full (…) + 3 replaced (headline only) · 2 computers".
 * Simple says the same counts as a sentence, no equation:
 * "9 saves in the last 7 days · 6 can be opened in full · 2 computers".
 *   o = { pro, days }   (days: 7 | 30 | 'all' — the window the timeline shows)
 */
export function everySaveSum(totals, o = {}) {
  const t = totals || {};
  if (!Number.isInteger(t.saves)) return '';
  const when = o.days === 'all' ? ' in all' : o.days === 30 ? ' in the last 30 days' : o.days === 7 || o.days === undefined ? ' in the last 7 days' : ' in the last ' + o.days + ' days';
  const comp = Number.isInteger(t.computers) ? ' · ' + plural(t.computers, 'computer') : '';
  if (o.pro === false) {
    return plural(t.saves, 'save') + when + (Number.isInteger(t.kept) ? ' · ' + fmtCount(t.kept) + ' can be opened in full' : '') + comp;
  }
  const bits = [plural(t.saves, 'save') + when];
  if (Number.isInteger(t.kept)) {
    bits.push('= ' + plural(t.kept, 'handoff') + ' kept in full'
      + (Number.isInteger(t.latest) && Number.isInteger(t.older) ? ' (' + fmtCount(t.latest) + ' latest + ' + fmtCount(t.older) + ' older)' : ''));
    if (Number.isInteger(t.replaced)) bits.push('+ ' + fmtCount(t.replaced) + ' replaced (headline only)');
  }
  return bits.join(' ') + comp;
}

/**
 * shared/project-mark.js — v4.17.0 (package B). Contract §3.3. PURE: no DOM,
 * no fetch, no I/O.
 *
 * ONE answer to "where does this project stand on this computer" for four
 * callers — Home's Needs-you/Agents' brain card (`home/model.js`), the
 * sidebar ◆ (`projects/model.js`), the project header and Setup — so they
 * can never disagree (test-project-mark.js, test-in-use-count.js).
 *
 * @typedef {{simple: string, pro: string}} Words
 * @typedef {{needId: string, words: Words, flow: ('folder'|'instructions'|'skills'|'connect'|null)}} FirstNeed
 * @typedef {Object} ProjectMark
 * @property {'needs'|'ready'|'waiting'|'unknown'|'open-to-check'} kind
 * @property {number} count      unsnoozed needs; 0 unless kind === 'needs'
 * @property {number} snoozed
 * @property {Words} word        "N need a step" · "Can continue" · "Waiting for its first handoff" · "Not checked here" · "Open to check"
 * @property {Words} setupWord   what Setup's marker says for the same kind ("Needs you" for needs; "To do" retired, v4.17.0)
 * @property {{count: number, needClass: string}} [page]  kind 'needs' only: the needs that make the project "Needs you" whatever Setup's line says (raisesProject)
 * @property {FirstNeed|null} first  the first need that HAS a Setup flow; a need without one → flow: null
 *
 * ── The input (B amendment, §3.3) ────────────────────────────────────────
 * `p.needRows` (preferred) or `p.needs`: the needs-summary entry's rows, as
 * /api/memory/projects/needs-summary serves them —
 *   { needId, reason?, tool?, kind?, snoozeKey?, title? }
 * `needId` is either a CLASS id (below) or the project page's own item id
 * ('folder', 'fix:N', 'copy:N', 'save:<harness>'); `needClass` maps both to
 * one class. A plain string is a reason word or a title. `needs: null` (or
 * no rows and no checkedAt) means "not checked here".
 *
 * Need classes: folder · instructions · instructions-old · skills ·
 * skills-old · connect · sync-incoming · wrong-scope · first-save · copy · commit ·
 * other. "skills-old" is NEVER counted (A9). A folder need is not counted for
 * a knowledge-only project (v4.14.2), and no THIS-COMPUTER need (folder, skills,
 * connect, first save) is counted for a project not in use here (v4.17.0, the
 * storyboard's idle rule) — `countsHere`, shared with Home.
 *
 * The snooze key of a row is its own `snoozeKey`, else
 * `agents:<domain>/<project>:<tool>:<reasonId>` (needs-snooze-rule.js
 * harnessNeedKey). `snoozed` is either the set of keys snoozed NOW (strings),
 * or GET /api/needs/snooze's entries ({key, until, fingerprint}), which are
 * checked here with the rule's own isSnoozed (fingerprint over key + reason word).
 *
 * Skills older than the app are NEVER a need (A9): this function never counts "Skills old".
 */
import { isSnoozable, isSnoozed, countsWhilePutAway, harnessNeedKey, REASON_ID_OF_WORD } from './needs-snooze-rule.js';
import { fmtCount } from './format.js';
import { rowName } from './agent-name.js';

/** A reading older than this is "Open to check", never a ◆ (Home's M6 rule). */
export const OPEN_TO_CHECK_MS = 24 * 60 * 60 * 1000;

export const NEED_CLASSES = Object.freeze(['folder', 'instructions', 'instructions-old', 'skills', 'skills-old',
  'connect', 'sync-incoming', 'wrong-scope', 'first-save', 'copy', 'commit', 'other']);

/** The Setup flow that fixes each class; a class not here has none (→ "Open the project"). */
export const FLOW_OF_CLASS = Object.freeze({
  folder: 'folder', instructions: 'instructions', 'instructions-old': 'instructions', skills: 'skills', connect: 'connect', copy: 'folder',
});

/**
 * The need classes Setup owns (one row per project or agent: views/setup/left.js): the ones Setup can fix, so they count in "N left"
 * on the rail, in Setup's head and on Home, and the sidebar, the tree and the project's page wear the same mark (v4.20.1: another
 * copy is one of them; its fix is the folder step, "which one is the folder"; v4.21.1: changes to commit or push, whose request is on the project's page in Setup). Every other need is the page's own.
 */
export const SETUP_OWNED_CLASSES = Object.freeze(['folder', 'instructions', 'instructions-old', 'skills', 'skills-old', 'connect', 'first-save', 'copy', 'commit']);

/**
 * Does a need of this class make its project "Needs you" whatever Setup's line
 * says? Every need Setup does not own, and `instructions-old`: the server lists
 * that one only for a section that no longer works (an earlier section that
 * still works is an optional update, never a need: A9). ONE rule for the
 * sidebar's word and the Handoffs tab's colour.
 */
/**
 * v4.19.0 (contract §10): `first-save` is RETIRED. A project that was read here
 * (`p.readHereAt`) is "Can continue" with no save; "no save yet" is never a need.
 * projectMark() skips these classes; the constants stay until the Setup views
 * stop using them (listed in W-API.md for removal).
 */
export const RETIRED_NEED_CLASSES = Object.freeze(['first-save']);

export const raisesProject = (cls) => cls === 'instructions-old' || !SETUP_OWNED_CLASSES.includes(cls);

/**
 * v4.17.0 (storyboard idle rule, integration): the classes that are a setup step
 * on THIS computer only — its folder here, the skills here, a harness connected
 * here, a first save from here. A project NOT in use on this computer shows a
 * FACT (its last handoff), never a ◆ or a status word for one of these: Setup
 * says "Not in use here · nothing needed" for it, and every surface agrees.
 * A need real for EVERY computer (newer handoffs waiting in the backup, the
 * project's instruction file in its repository, a save under another name,
 * another copy) still counts.
 */
export const THIS_COMPUTER_CLASSES = Object.freeze(['folder', 'skills', 'connect', 'first-save']);

/**
 * Does a need of this class count for this project here? Pure, total. The ONE
 * rule projectMark and Home's countedNeedRows share: never "Skills old" (A9);
 * never a folder for a knowledge-only project (v4.14.2); never a this-computer
 * class for a project not in use here.
 */
export function countsHere(cls, p) {
  if (cls === 'skills-old') return false;
  const q = p && typeof p === 'object' ? p : {};
  if (cls === 'folder' && q.knowledgeOnly === true) return false;
  if (q.inUse === false && THIS_COMPUTER_CLASSES.includes(cls)) return false;
  return true;
}

/**
 * v4.17.0 gate (bug 5): "Another computer saved newer handoffs" read BEFORE
 * the last backup is stale — that backup brought them in. ONE rule for every
 * surface (Home's projectNeedRows, projectMark, the needs-summary's answer):
 * a sync-incoming row of a reading checked before `lastSyncAt` is not a need.
 * Pure, total; unknown times → not stale (never hide on a guess).
 */
export function isStaleIncoming(row, checkedAt, lastSyncAt) {
  if (!row || typeof row !== 'object' || row.kind !== 'sync-incoming') return false;
  const t = (v) => (typeof v === 'string' ? Date.parse(v) : Number.isFinite(v) ? v : NaN);
  const last = t(lastSyncAt);
  const kept = t(checkedAt);
  return Number.isFinite(last) && Number.isFinite(kept) && last > kept;
}

/** The P7-4 reason word → its class. */
const CLASS_OF_REASON = Object.freeze({
  'Folder not set': 'folder',
  'No instructions': 'instructions', 'Instructions cut off': 'instructions',
  'Instructions old': 'instructions-old',
  'No skills': 'skills', '1 of 2 skills': 'skills', 'Skills old': 'skills-old',
  'Not connected': 'connect', 'Not connected here': 'connect',
  'Saves under another name': 'wrong-scope', 'Wrong project': 'wrong-scope',
  'No save yet': 'first-save',
});

const str = (v) => (typeof v === 'string' && v ? v : '');
const labelOf = (id) => (id === 'claude-desktop' ? 'the ' : '') + rowName(str(id));

/** One row (object or string) → its class. Pure, total. */
export function needClass(row) {
  if (typeof row === 'string') return CLASS_OF_REASON[row] || 'other';
  if (!row || typeof row !== 'object') return 'other';
  const id = str(row.needId);
  if (NEED_CLASSES.includes(id) && id !== 'other') return id;
  if (row.kind === 'sync-incoming') return 'sync-incoming';
  // v4.22.0 (C1 F5): "this folder isn't marked as this project yet" is written by Setup's instructions step. Without a class
  // Setup said Ready while the page said Needs you, and each sent the person to the other.
  if (row.kind === 'marker-missing') return 'instructions';
  if (id === 'folder') return 'folder';
  const byReason = CLASS_OF_REASON[str(row.reason)];
  if (byReason) return byReason;
  // "Codex · Instructions old": the word after the last " · " of the title.
  const t = str(row.title);
  const i = t.lastIndexOf(' · ');
  if (i > 0 && CLASS_OF_REASON[t.slice(i + 3)]) return CLASS_OF_REASON[t.slice(i + 3)];
  if (/^copy:/.test(id)) return 'copy';
  return 'other';
}

/** The project's need rows, as objects; null when the project was not checked. Pure. */
export function needRowsOf(p) {
  const src = p && Array.isArray(p.needRows) ? p.needRows : p && Array.isArray(p.needs) ? p.needs : null;
  if (src === null) return null;
  return src.filter((r) => (typeof r === 'string' && r) || (r && typeof r === 'object'))
    .map((r) => (typeof r === 'string' ? { reason: CLASS_OF_REASON[r] ? r : undefined, title: r } : r));
}

/** A row's snooze key (its own, else the grammar's), or null. Pure. */
export function snoozeKeyOf(p, row) {
  if (row && typeof row.snoozeKey === 'string' && row.snoozeKey) return row.snoozeKey;
  if (!row || !str(row.tool) || !p || !str(p.domain) || !str(p.project)) return null;
  const word = str(row.reason);
  const reasonId = REASON_ID_OF_WORD[word] || (NEED_CLASSES.includes(row.needId) ? row.needId : null);
  return reasonId ? harnessNeedKey(p.domain, p.project, row.tool, reasonId) : null;
}

function snoozedTest(snoozed, now) {
  if (snoozed instanceof Set) return (key) => snoozed.has(key) && isSnoozable(key);
  const list = Array.isArray(snoozed) ? snoozed : [];
  const keys = new Set(list.filter((x) => typeof x === 'string'));
  const entries = list.filter((x) => x && typeof x === 'object' && typeof x.key === 'string');
  return (key, row) => {
    if (!key || !isSnoozable(key)) return false;
    if (keys.has(key)) return true;
    const e = entries.find((x) => x.key === key);
    if (!e) return false;
    const item = { key };
    if (str(row && row.reason)) item.word = row.reason;
    return isSnoozed(item, e, now);
  };
}

/** The words for the first need, by class. */
function firstWords(cls, row, hereName) {
  const here = str(hereName) ? 'on ' + hereName : 'on this computer';
  const h = row && str(row.tool) ? labelOf(row.tool) : '';
  switch (cls) {
    case 'folder': return 'its folder ' + here;
    case 'instructions': return 'its instruction file';
    case 'instructions-old': return 'an update for its instruction file';
    case 'skills': return h ? 'the skills for ' + h : 'the skills';
    case 'connect': return h ? 'connect ' + h + ' here' : 'connect an agent harness here';
    case 'sync-incoming': return 'changes waiting from another computer';
    case 'wrong-scope': return 'a save under another name';
    case 'first-save': return 'its first save ' + here;
    case 'copy': return 'another copy of the project';
    case 'commit': return 'its note for your agents, to send';
    default: return str(row && row.title) ? row.title.charAt(0).toLowerCase() + row.title.slice(1) : 'a step';
  }
}

const W = (simple, pro) => ({ simple, pro: pro === undefined ? simple : pro });

/**
 * @param {{domain: string, project: string, needs?: any, needRows?: Array<Object>,
 *          checkedAt: (string|null), inUse: boolean, savedAnywhere: boolean, knowledgeOnly: boolean}} p
 * @param {{snoozed?: (Set<string>|Array<string|Object>), now?: number, hereName?: string, lastSyncAt?: (string|number|null)}} [o]
 *   `lastSyncAt`: this computer's last backup — a "newer handoffs" row read before it is not counted (isStaleIncoming).
 * @returns {ProjectMark}
 */
export function projectMark(p, { snoozed = new Set(), now = Date.now(), hereName = '', lastSyncAt = null } = {}) {
  const q = p && typeof p === 'object' ? p : {};
  const mark = (kind, word, extra = {}) => ({
    kind, count: 0, snoozed: 0, word, setupWord: kind === 'needs' ? W('Needs you') : W(word.simple), first: null, ...extra,
  });
  // A project never saved anywhere: the first-run walk (DESIGN §4).
  // v4.19.0 (§10): read here and never saved is not "waiting": it can continue.
  const readHere = typeof q.readHereAt === 'string' ? Number.isFinite(Date.parse(q.readHereAt)) : Number.isFinite(q.readHereAt);
  if (q.savedAnywhere === false && !readHere) return mark('waiting', W('Waiting for its first handoff'));
  const rows = needRowsOf(q);
  const at = typeof q.checkedAt === 'string' ? Date.parse(q.checkedAt) : (Number.isFinite(q.checkedAt) ? q.checkedAt : NaN);
  if (rows === null || !Number.isFinite(at)) return mark('unknown', W('Not checked here'));
  if (now - at > OPEN_TO_CHECK_MS) return mark('open-to-check', W('Open to check'));
  const isSnz = snoozedTest(snoozed, now);
  let count = 0;
  let nSnoozed = 0;
  let firstFlow = null;
  let firstAny = null;
  let page = null;
  for (const row of rows) {
    if (isStaleIncoming(row, q.checkedAt, lastSyncAt)) continue;   // a later backup brought them in
    const cls = needClass(row);
    if (cls === 'commit' && row && row.ask === true) continue;
    if (RETIRED_NEED_CLASSES.includes(cls)) continue;   // v4.19.0 (§10): no such row
    if (!countsHere(cls, q)) continue;   // A9 · v4.14.2 · the idle rule (THIS_COMPUTER_CLASSES)
    // v4.26.0: a serious one that was put off stays in the number while it lasts.
    if (isSnz(snoozeKeyOf(q, row), row)) { nSnoozed++; if (!countsWhilePutAway(snoozeKeyOf(q, row))) continue; }
    count++;
    if (raisesProject(cls)) page = { count: (page ? page.count : 0) + 1, needClass: page ? page.needClass : cls };
    const flow = FLOW_OF_CLASS[cls] || null;
    const words = W(firstWords(cls, row, hereName));
    const needId = cls === 'other' && str(row.needId) ? row.needId : cls;
    if (flow && !firstFlow) firstFlow = { needId, words, flow };
    if (!firstAny) firstAny = { needId, words, flow };
  }
  const tail = nSnoozed ? ' · ' + fmtCount(nSnoozed) + ' snoozed' : '';
  if (count > 0) {
    // v4.17.1 (C3/C5): ONE word per state — "Needs you"; the count is `count`, never "N need a step".
    const w = 'Needs you';
    return mark('needs', W(w, w + tail), { count, snoozed: nSnoozed, first: firstFlow || firstAny, ...(page ? { page } : {}) });
  }
  return mark('ready', W('Can continue', 'Can continue' + tail), { snoozed: nSnoozed });
}
